/**
 * Verifikasi end-to-end di Chromium headless (WebGL via SwiftShader).
 * Pakai: node e2e/run.mjs [url]   (default: build mandiri dist-single/index.html)
 * Setiap template dimuat lewat UI, dijalankan, perilakunya dicek, lalu di-screenshot.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = process.argv[2] ?? pathToFileURL(resolve('dist-single/index.html')).href;
const SHOTS = 'e2e/screenshots';
mkdirSync(SHOTS, { recursive: true });
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let browser;

const results = [];
const consoleErrors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const openPages = new Set();
async function newPage({ width = 1280, height = 800, theme = 'light', onboarded = true } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  openPages.add(page);
  page.on('close', () => openPages.delete(page));
  await page.addInitScript(({ theme, onboarded }) => {
    if (sessionStorage.getItem('init')) return;
    sessionStorage.setItem('init', '1');
    localStorage.clear();
    if (onboarded) localStorage.setItem('iotlab.game', JSON.stringify({ onboarded: true }));
    localStorage.setItem('iotlab.prefs', JSON.stringify({ theme, quality: 'medium', lang: 'id' }));
  }, { theme, onboarded });
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__IOTLAB__);
  await page.waitForSelector('[data-testid="bench-canvas"] canvas', { timeout: 20000 });
  return page;
}

async function test(name, fn) {
  const t0 = Date.now();
  // Browser baru per test: proses GPU SwiftShader bisa macet setelah banyak konteks WebGL.
  browser = await launch();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`✓ ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`✗ ${name}\n   ${e.message}`);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const states = (page) => page.evaluate(() => window.__IOTLAB__.sim.getState().result.states);

async function loadTemplate(page, id) {
  await page.click('[data-testid="open-templates"]');
  await page.click(`[data-testid="tpl-${id}"]`);
  await page.waitForTimeout(300);
}
async function run(page) {
  await page.evaluate(() => { window.__runId0 = window.__IOTLAB__.sim.getState().runId; });
  await page.click('[data-testid="run-button"]');
  // Program yang langsung error bisa melewati status "running" sebelum sempat diamati.
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().runId > window.__runId0);
}
async function setSpeed(page, v) { await page.selectOption('#speed', String(v)); }
/** Ambil sampel keadaan selama ms; kembalikan array state. */
async function sample(page, ms, every = 100) {
  return page.evaluate(async ({ ms, every }) => {
    const out = [];
    const end = performance.now() + ms;
    while (performance.now() < end) {
      out.push(JSON.parse(JSON.stringify(window.__IOTLAB__.sim.getState().result.states)));
      await new Promise((r) => setTimeout(r, every));
    }
    return out;
  }, { ms, every });
}

// ---------- Template ----------
await test('Template 1: LED berkedip', async () => {
  const page = await newPage();
  await loadTemplate(page, 'blink');
  await run(page);
  const s = await sample(page, 3000);
  const seq = s.map((x) => !!x.led1.on);
  const toggles = seq.filter((v, i) => i && v !== seq[i - 1]).length;
  assert(toggles >= 2, `LED tidak berkedip (toggle=${toggles})`);
  assert(s.some((x) => x.esp.led2 > 0.5), 'LED biru di papan (GPIO 2) tidak ikut menyala');
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.led1.on);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/t1-blink.png` });
  await page.close();
});

await test('Template 2: Tombol menyalakan LED', async () => {
  const page = await newPage();
  await loadTemplate(page, 'button');
  await run(page);
  await page.waitForTimeout(400);
  assert(!(await states(page)).led1.on, 'LED menyala sebelum tombol ditekan');
  await page.evaluate(() => window.__IOTLAB__.project.getState().select({ kind: 'comp', id: 'btn1' }));
  await page.click('[data-testid="tab-props"]');
  const btn = page.locator('[data-testid="press-button"]');
  await btn.dispatchEvent('pointerdown');
  await page.waitForTimeout(400);
  assert((await states(page)).led1.on, 'LED tidak menyala saat tombol ditekan');
  await page.screenshot({ path: `${SHOTS}/t2-button.png` });
  await btn.dispatchEvent('pointerup');
  await page.waitForTimeout(400);
  assert(!(await states(page)).led1.on, 'LED tetap menyala setelah tombol dilepas');
  await page.close();
});

await test('Template 3: Lampu lalu lintas + mobil di jalan', async () => {
  const page = await newPage();
  await loadTemplate(page, 'traffic');
  await setSpeed(page, 4);
  await run(page);
  // Kuning hanya 250 ms pada 4x: ambil dua siklus penuh agar tidak terlewat saat mesin lambat.
  const s = await sample(page, 8000, 50);
  for (const id of ['ledM', 'ledK', 'ledH']) assert(s.some((x) => x[id].on), `${id} tidak pernah menyala`);
  assert(s.every((x) => ['ledM', 'ledK', 'ledH'].filter((id) => x[id].on).length <= 1), 'lebih dari satu lampu menyala bersamaan');
  await page.screenshot({ path: `${SHOTS}/t3-traffic-road.png` });
  await page.close();
});

await test('Template 4: Palang pintu otomatis end-to-end (breadboard, kode, servo, lampu, mobil, sensor)', async () => {
  const page = await newPage();
  await loadTemplate(page, 'gate');
  await setSpeed(page, 2);
  await run(page);
  await page.waitForTimeout(400);
  const closed = await states(page);
  assert(closed.sv1.angle === 0 && closed.ledM.on && !closed.ledH.on, 'awal: palang harus tertutup & lampu merah (LED lewat breadboard)');
  // Mobil di jalan datang → sensor membaca mobil → palang terbuka.
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.sv1.angle === 90, null, { timeout: 45000 });
  const open = await states(page);
  assert(open.ledH.on && !open.ledM.on, 'saat terbuka lampu hijau harus menyala');
  const d = await page.evaluate(() => window.__IOTLAB__.sim.getState().inputsView.us1?.distance);
  assert(d !== undefined && d < 30, `jarak sensor dari mobil tidak terisi (${d})`);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/t4-gate-open.png` });
  // Mobil lewat → palang menutup lagi.
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.sv1.angle === 0, null, { timeout: 45000 });
  await page.close();
});

await test('Template 5: Robot penghindar di arena (motor ikut L298N, sensor di robot)', async () => {
  const page = await newPage();
  await loadTemplate(page, 'robot');
  await setSpeed(page, 2);
  await run(page);
  await page.waitForFunction(() => { const d = window.__IOTLAB__.sim.getState().result.states.drv; return d && d.a > 0 && d.b > 0; }, null, { timeout: 15000 })
    .catch(() => { throw new Error('robot tidak pernah maju'); });
  // Robot berjalan sampai sensornya melihat dinding/kotak < 25 cm, lalu mundur/belok.
  await page.waitForFunction(() => { const d = window.__IOTLAB__.sim.getState().result.states.drv; return d && (d.a < 0 || d.b < 0); }, null, { timeout: 120000 })
    .catch(() => { throw new Error('robot tidak pernah menghindar (mundur/belok)'); });
  await page.screenshot({ path: `${SHOTS}/t5-robot-arena.png` });
  await page.close();
});

await test('Template 6: Lampu pintar + siang & malam', async () => {
  const page = await newPage();
  await loadTemplate(page, 'smartlamp');
  await run(page);
  // Matahari mulai di siang hari (cahaya 100%) → LDR terang → lampu redup.
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.led1.brightness < 0.1, null, { timeout: 15000 })
    .catch(() => { throw new Error('siang: lampu harus redup/mati'); });
  // Hentikan waktu, lalu paksa gelap: lampu harus terang.
  await page.evaluate(() => { window.__IOTLAB__.project.getState().setProp('sun1', 'paused', 'ya'); });
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__IOTLAB__.sim.getState().setInput('ldr1', { light: 3 }));
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.led1.brightness > 0.8, null, { timeout: 10000 })
    .catch(() => { throw new Error('malam: lampu harus terang'); });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/t6-smartlamp-night.png` });
  await page.close();
});

// ---------- Ketahanan & pesan kesalahan ----------
await test('Kode macet dihentikan watchdog, halaman tetap responsif', async () => {
  const page = await newPage();
  await page.evaluate(() => window.__IOTLAB__.project.getState().setCode('function setup() {}\nfunction loop() {\n  while (true) { }\n}\n'));
  await run(page);
  const t0 = Date.now();
  const v = await page.evaluate(() => 1 + 1);
  assert(v === 2 && Date.now() - t0 < 500, 'halaman membeku');
  await page.waitForSelector('[data-testid="error-card"]', { timeout: 6000 });
  const txt = await page.textContent('[data-testid="error-card"]');
  assert(/macet/.test(txt), `pesan watchdog tidak muncul: ${txt}`);
  await page.screenshot({ path: `${SHOTS}/x-watchdog.png` });
  await page.close();
});

await test('Error kode berbahasa Indonesia + fetch diblokir', async () => {
  const page = await newPage();
  await page.evaluate(() => window.__IOTLAB__.project.getState().setCode('function setup() {\n  pinMode(13, OUTPUT);\n  digitalwrite(13, HIGH);\n}\nfunction loop() {}\n'));
  await run(page);
  await page.waitForSelector('[data-testid="error-card"]');
  const txt = await page.textContent('[data-testid="error-card"]');
  assert(/belum dibuat, cek ejaan/.test(txt) && /digitalWrite/.test(txt) && /baris 3/.test(txt), `pesan tidak ramah: ${txt}`);
  await page.screenshot({ path: `${SHOTS}/x-error.png` });
  await page.evaluate(() => window.__IOTLAB__.project.getState().setCode('function setup() { fetch("https://example.com"); }\nfunction loop() {}\n'));
  await run(page);
  await page.waitForFunction(() => /diblokir/.test(window.__IOTLAB__.sim.getState().error?.message ?? ''), null, { timeout: 4000 });
  await page.close();
});

await test('Kesalahan rangkaian: LED tanpa resistor terbakar + penjelasan', async () => {
  const page = await newPage();
  await loadTemplate(page, 'blink');
  await page.evaluate(() => {
    const p = window.__IOTLAB__.project.getState();
    p.removeComponent('r1');
    p.clickPin('esp:G2');
    p.clickPin('led1:A');
  });
  await run(page);
  await page.waitForFunction(() => window.__IOTLAB__.sim.getState().result.states.led1.burned, null, { timeout: 4000 });
  await page.click('[data-testid="tab-status"]');
  const txt = await page.textContent('[data-testid="diag-list"]');
  assert(/terbakar/.test(txt) && /resistor/.test(txt), 'penjelasan LED terbakar tidak muncul');
  await page.screenshot({ path: `${SHOTS}/x-burned.png` });
  await page.click('[data-testid="reset-button"]');
  await page.waitForTimeout(200);
  assert(!(await states(page)).led1.burned, 'Reset tidak memulihkan LED');
  await page.close();
});

await test('Misi 1: siswa baru membuat LED menyala (< 3 menit) dan dapat poin', async () => {
  const page = await newPage({ onboarded: false });
  await page.waitForSelector('[data-testid="onboarding"]');
  await page.screenshot({ path: `${SHOTS}/m0-onboarding.png` });
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Mulai belajar!' }).click();
  const t0 = Date.now();
  await page.click('[data-testid="mission-m1-led"]');
  await page.click('[data-testid="start-mission"]');
  await page.evaluate(() => {
    const p = window.__IOTLAB__.project.getState();
    p.clickPin('esp:G2'); p.clickPin('r1:1');
    p.clickPin('r1:2'); p.clickPin('led1:A');
    p.clickPin('led1:K'); p.clickPin('esp:GND');
  });
  await run(page);
  await page.waitForFunction(() => window.__IOTLAB__.game.getState().completed.includes('m1-led'), null, { timeout: 5000 });
  assert(Date.now() - t0 < 180000, 'lebih dari 3 menit');
  await page.getByRole('button', { name: 'Semua misi' }).click();
  const pts = await page.textContent('[data-testid="points"]');
  assert(/100/.test(pts), `poin tidak bertambah: ${pts}`);
  await page.screenshot({ path: `${SHOTS}/m1-complete.png` });
  await page.close();
});

await test('Hapus lewat toolbar pilihan + Bersihkan meja', async () => {
  const page = await newPage();
  const count = () => page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length);
  const n0 = await count();
  await page.evaluate(() => { const s = window.__IOTLAB__.project.getState(); s.select({ kind: 'comp', id: s.project.components.find((c) => c.type === 'led').id }); });
  await page.click('[data-testid="delete-selected"]');
  assert((await count()) === n0 - 1, 'tombol Hapus tidak menghapus');
  await page.click('text=Bersihkan');
  const types = await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.map((c) => c.type));
  assert(types.length === 1 && types[0] === 'esp32', 'Bersihkan harus menyisakan ESP32 saja: ' + types);
  await page.close();
});

await test('Undo/redo dan simpan otomatis', async () => {
  const page = await newPage();
  const n0 = await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length);
  await page.click('[data-testid="add-buzzer"]');
  await page.click('[data-testid="bench-canvas"]', { position: { x: 120, y: 420 } });
  await page.keyboard.press('Escape');
  assert((await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length)) === n0 + 1, 'komponen tidak bertambah');
  await page.keyboard.press('Control+z');
  assert((await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length)) === n0, 'undo gagal');
  await page.keyboard.press('Control+Shift+z');
  assert((await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length)) === n0 + 1, 'redo gagal');
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForFunction(() => !!window.__IOTLAB__);
  assert((await page.evaluate(() => window.__IOTLAB__.project.getState().project.components.length)) === n0 + 1, 'tidak tersimpan otomatis');
  await page.close();
});

// ---------- Tampilan ----------
for (const [width, theme] of [[1280, 'light'], [1280, 'dark'], [768, 'light'], [768, 'dark'], [390, 'light']]) {
  await test(`Tata letak ${width}px tema ${theme}: tanpa elemen terpotong`, async () => {
    const page = await newPage({ width, height: width < 500 ? 844 : 800, theme });
    await page.waitForTimeout(1500);
    const info = await page.evaluate(() => {
      const vw = window.innerWidth;
      const over = [...document.querySelectorAll('header button, header select, footer button, footer select, [role="tablist"] button')]
        .filter((el) => el.offsetParent !== null)
        .filter((el) => { const r = el.getBoundingClientRect(); return r.right > vw + 1 || r.left < -1; })
        .map((el) => el.getAttribute('aria-label') || el.textContent);
      return { scroll: document.documentElement.scrollWidth, vw, over };
    });
    assert(info.scroll <= info.vw, `overflow horizontal: ${info.scroll} > ${info.vw}`);
    assert(info.over.length === 0, `terpotong: ${info.over.join(', ')}`);
    await page.screenshot({ path: `${SHOTS}/layout-${width}-${theme}.png` });
    await page.close();
  });
}

const failed = results.filter((r) => !r.ok);
const uniqueErrors = [...new Set(consoleErrors)];
console.log(`\n${results.length - failed.length}/${results.length} lulus · console error: ${uniqueErrors.length}`);
uniqueErrors.forEach((e) => console.log('  console:', e.slice(0, 300)));
process.exit(failed.length || uniqueErrors.length ? 1 : 0);
