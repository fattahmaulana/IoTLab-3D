import { afterEach, describe, expect, it } from 'vitest';
import { SimSession } from '@/features/simulation/session';
import { spawnInProcess } from '@/features/simulation/runtime/controller';
import { getPart } from './parts';
import { splitPinKey } from '@/features/simulation/pins';
import { templates } from './templates';
import { advance } from './parts/stepper.part';
import type { SimResult } from '@/features/simulation/types';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tpl = (id: string) => templates.find((t) => t.id === id)!.project;

let active: SimSession | null = null;
afterEach(() => active?.reset());

function start(id: string, inputs: Record<string, Record<string, number | boolean>> = {}) {
  const p = tpl(id);
  const results: SimResult[] = [];
  const serial: string[] = [];
  const errors: unknown[] = [];
  const s = new SimSession(() => p, {
    onResult: (r) => results.push(r),
    onSerial: (t) => serial.push(t),
    onWarn: () => {},
    onError: (e) => errors.push(e),
    onStatus: () => {},
  }, spawnInProcess);
  for (const [k, v] of Object.entries(inputs)) s.setInput(k, v);
  s.controller.setSpeed(4);
  const err = s.start(p.code);
  expect(err).toBeNull();
  active = s;
  return { s, results, serial, errors };
}

describe('Template valid', () => {
  for (const t of templates) {
    it(`${t.title}: semua kabel menuju pin yang ada & tanpa error rangkaian`, () => {
      const comps = new Map(t.project.components.map((c) => [c.id, c]));
      for (const w of t.project.wires) {
        for (const key of [w.from, w.to]) {
          const [cid, pid] = splitPinKey(key);
          const c = comps.get(cid);
          expect(c, key).toBeDefined();
          expect(getPart(c!.type)!.pins.some((p) => p.id === pid), key).toBe(true);
        }
      }
      const s = new SimSession(() => t.project, { onResult() {}, onSerial() {}, onWarn() {}, onError() {}, onStatus() {} }, spawnInProcess);
      expect(s.result.diagnostics.filter((d) => d.level === 'error')).toEqual([]);
    });
  }
});

describe('Template berjalan', () => {
  it('LED berkedip: menyala dan mati bergantian', async () => {
    const { s, results, errors } = start('blink');
    await sleep(1300);
    const seq = results.map((r) => r.states.led1.on);
    const toggles = seq.filter((v, i) => i > 0 && v !== seq[i - 1]).length;
    expect(errors).toEqual([]);
    expect(toggles).toBeGreaterThanOrEqual(3);
    expect(s.burned.size).toBe(0);
  });

  it('Tombol: LED mengikuti tombol', async () => {
    const { s } = start('button');
    await sleep(150);
    expect(s.result.states.led1.on).toBe(false);
    s.setInput('btn1', { pressed: true });
    await sleep(150);
    expect(s.result.states.led1.on).toBe(true);
    s.setInput('btn1', { pressed: false });
    await sleep(150);
    expect(s.result.states.led1.on).toBe(false);
  });

  it('Lampu lalu lintas: merah, hijau, kuning bergantian (satu per satu)', async () => {
    const { results, serial } = start('traffic');
    await sleep(2200);
    const lit = new Set<string>();
    for (const r of results) {
      const on = ['ledM', 'ledK', 'ledH'].filter((id) => r.states[id].on);
      expect(on.length).toBeLessThanOrEqual(1);
      on.forEach((x) => lit.add(x));
    }
    expect([...lit].sort()).toEqual(['ledH', 'ledK', 'ledM']);
    expect(serial.join('')).toMatch(/Merah/);
  });

  it('Palang pintu: buka saat mobil dekat, tetap terbuka sampai mobil lewat, lalu tutup', async () => {
    const { s } = start('gate', { us1: { distance: 200 } });
    await sleep(300);
    expect(s.result.states.sv1.angle).toBe(0);
    expect(s.result.states.ledM.on).toBe(true);
    expect(s.result.states.ledH.on).toBe(false);
    s.setInput('us1', { distance: 12 });
    await sleep(300);
    expect(s.result.states.sv1.angle).toBe(90);
    expect(s.result.states.ledH.on).toBe(true);
    expect(s.result.states.ledM.on).toBe(false);
    s.setInput('us1', { distance: 250 });
    await sleep(200); // kecepatan 4x: ±0,8 detik simulasi
    expect(s.result.states.sv1.angle).toBe(90); // masih menunggu mobil lewat (tahan 2 detik)
    await sleep(800);
    expect(s.result.states.sv1.angle).toBe(0);
  });

  it('Robot: maju saat bebas, mundur/belok saat ada halangan', async () => {
    const { s, results } = start('robot', { us1: { distance: 150 } });
    await sleep(200);
    expect(s.result.states.drv).toMatchObject({ a: 1, b: 1 });
    s.setInput('us1', { distance: 10 });
    await sleep(300);
    expect(results.some((r) => r.states.drv.a === -1 && r.states.drv.b === -1)).toBe(true);
    await sleep(300);
    expect(results.some((r) => r.states.drv.a === 1 && r.states.drv.b === -1)).toBe(true);
  });

  it('Lampu pintar: gelap = lampu terang, terang = lampu redup', async () => {
    const { s } = start('smartlamp', { ldr1: { light: 0 } });
    await sleep(250);
    expect(s.result.states.led1.brightness).toBeGreaterThan(0.95);
    s.setInput('ldr1', { light: 100 });
    await sleep(250);
    expect(s.result.states.led1.on).toBe(false);
    s.setInput('ldr1', { light: 50 });
    await sleep(250);
    const b = Number(s.result.states.led1.brightness);
    expect(b).toBeGreaterThan(0.3);
    expect(b).toBeLessThan(0.7);
  });
});

describe('Motor stepper', () => {
  it('urutan kumparan menentukan arah; lompatan berlawanan diabaikan', () => {
    expect(advance(10, 0, 1)).toBe(11);
    expect(advance(10, 0, 7)).toBe(9);
    expect(advance(10, 1, 3)).toBe(12); // dua kumparan (full step) = 2 setengah langkah
    expect(advance(10, 0, 4)).toBe(10);
    expect(advance(10, -1, 2)).toBe(10);
  });
  it('template: setiap langkah terhitung, maju searah tanpa loncat', async () => {
    const { s, results, errors } = start('stepper');
    await sleep(600);
    const pos = results.map((r) => Number(r.states.st1.pos));
    expect(errors).toEqual([]);
    expect(pos[pos.length - 1]).toBeGreaterThan(20);
    // Fase awal maju: posisi tidak pernah mundur (langkah yang terlewat akan terbaca mundur).
    pos.slice(1).forEach((p, i) => expect(p - pos[i]).toBeGreaterThanOrEqual(0));
    expect(s.result.states.st1.ok).toBe(true);
  });
});

describe('Runtime', () => {
  it('error runtime diterjemahkan ke bahasa Indonesia dengan nomor baris', async () => {
    const errors: { title: string; line?: number }[] = [];
    const p = { ...tpl('blink'), code: 'function setup() {\n  pinMode(13, OUTPUT);\n  digitalwrite(13, HIGH);\n}\nfunction loop() {}' };
    const s = new SimSession(() => p, { onResult() {}, onSerial() {}, onWarn() {}, onError: (e) => errors.push(e), onStatus() {} }, spawnInProcess);
    s.start(p.code);
    await sleep(100);
    expect(errors[0].title).toMatch(/digitalwrite/);
    expect(errors[0].line).toBe(3);
    s.reset();
  });

  it('jeda menghentikan waktu, lanjut meneruskan', async () => {
    const { s, results } = start('blink');
    await sleep(100);
    s.controller.pause();
    const n = results.length;
    await sleep(700);
    expect(results.length).toBe(n);
    s.controller.resume();
    await sleep(700);
    expect(results.length).toBeGreaterThan(n);
  });
});

describe('Keamanan runtime', () => {
  it('fetch diblokir dengan pesan jelas', async () => {
    const errors: { message: string }[] = [];
    const p = { ...tpl('blink'), code: 'function setup() { fetch("https://example.com"); }\nfunction loop() {}' };
    const s = new SimSession(() => p, { onResult() {}, onSerial() {}, onWarn() {}, onError: (e) => errors.push(e), onStatus() {} }, spawnInProcess);
    s.start(p.code);
    await sleep(100);
    expect(errors[0].message).toMatch(/diblokir/);
    s.reset();
  });
});

describe('Aturan pin ESP32', () => {
  it('GPIO 34 tidak bisa OUTPUT, dengan penjelasan', async () => {
    const errors: { message: string }[] = [];
    const p = { ...tpl('blink'), code: 'function setup() { pinMode(34, OUTPUT); }\nfunction loop() {}' };
    const s = new SimSession(() => p, { onResult() {}, onSerial() {}, onWarn() {}, onError: (e) => errors.push(e), onStatus() {} }, spawnInProcess);
    s.start(p.code);
    await sleep(100);
    expect(errors[0].message).toMatch(/hanya bisa INPUT/);
    s.reset();
  });
});
