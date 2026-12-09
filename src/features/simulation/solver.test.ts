import { describe, expect, it } from 'vitest';
import { solve } from './solver';
import type { McuPin, McuState, PlacedComponent, Props, Wire } from './types';
import { resistorBands } from '@/features/workbench/parts/resistor.part';

const comp = (id: string, type: string, props: Props = {}): PlacedComponent => ({ id, type, x: 0, z: 0, rot: 0, props });
const wires = (...pairs: [string, string][]): Wire[] => pairs.map(([from, to], i) => ({ id: `w${i}`, from, to, color: '#000' }));
const out = (value: 0 | 1, extra: Partial<McuPin> = {}): McuPin => ({ mode: 'OUTPUT', value, duty: value, tone: 0, servo: null, ...extra });
const mode = (m: McuPin['mode']): McuPin => ({ mode: m, value: 0, duty: 0, tone: 0, servo: null });

const uno = comp('uno', 'arduino');
const run = (components: PlacedComponent[], w: Wire[], mcu: McuState = {}, inputs: Record<string, Props> = {}, burned: string[] = []) =>
  solve({ components, wires: w, mcu, inputs, burned });
const errors = (r: ReturnType<typeof solve>) => r.diagnostics.filter((d) => d.level === 'error');

describe('LED', () => {
  const parts = [uno, comp('r1', 'resistor', { ohms: 220 }), comp('led1', 'led')];
  const ok = wires(['uno:D13', 'r1:1'], ['r1:2', 'led1:A'], ['led1:K', 'uno:GND']);

  it('menyala dengan resistor saat pin HIGH', () => {
    const r = run(parts, ok, { 13: out(1) });
    expect(r.states.led1.on).toBe(true);
    expect(r.states.led1.brightness).toBeCloseTo(1);
    expect(errors(r)).toHaveLength(0);
  });

  it('mati saat pin LOW', () => {
    const r = run(parts, ok, { 13: out(0) });
    expect(r.states.led1.on).toBe(false);
  });

  it('resistor di sisi katoda juga bekerja', () => {
    const r = run(parts, wires(['uno:D13', 'led1:A'], ['led1:K', 'r1:1'], ['r1:2', 'uno:GND']), { 13: out(1) });
    expect(r.states.led1.on).toBe(true);
    expect(r.newlyBurned).toHaveLength(0);
  });

  it('kecerahan mengikuti PWM (analogWrite)', () => {
    const r = run(parts, ok, { 13: out(1, { duty: 0.25 }) });
    expect(r.states.led1.brightness).toBeCloseTo(0.25);
  });

  it('terbakar tanpa resistor dan tetap terbakar sampai reset', () => {
    const p = [uno, comp('led1', 'led')];
    const w = wires(['uno:D13', 'led1:A'], ['led1:K', 'uno:GND']);
    const r = run(p, w, { 13: out(1) });
    expect(r.newlyBurned).toEqual(['led1']);
    expect(errors(r)[0].title).toMatch(/terbakar/);
    const after = run(p, w, { 13: out(0) }, {}, ['led1']);
    expect(after.states.led1.burned).toBe(true);
    expect(after.states.led1.on).toBe(false);
  });

  it('polaritas terbalik memberi peringatan', () => {
    const r = run(parts, wires(['uno:D13', 'r1:1'], ['r1:2', 'led1:K'], ['led1:A', 'uno:GND']), { 13: out(1) });
    expect(r.states.led1.on).toBe(false);
    expect(r.diagnostics.some((d) => /terbalik/.test(d.title))).toBe(true);
  });

  it('LED redup bila lupa pinMode OUTPUT (pull-up internal)', () => {
    const r = run(parts, ok, { 13: mode('INPUT_PULLUP') });
    expect(r.states.led1.brightness).toBeGreaterThan(0);
    expect(r.states.led1.brightness).toBeLessThan(0.2);
  });
});

describe('Korsleting', () => {
  it('5V langsung ke GND', () => {
    const r = run([uno], wires(['uno:5V', 'uno:GND']));
    expect(errors(r).some((d) => d.title === 'Korsleting!')).toBe(true);
  });

  it('pin OUTPUT HIGH langsung ke GND', () => {
    const r = run([uno], wires(['uno:D8', 'uno:GND2']), { 8: out(1) });
    expect(errors(r)[0].message).toMatch(/D8/);
  });

  it('tombol yang menyambung 5V ke GND saat ditekan', () => {
    const p = [uno, comp('b', 'button')];
    const w = wires(['uno:5V', 'b:1'], ['b:2', 'uno:GND']);
    expect(errors(run(p, w))).toHaveLength(0);
    expect(errors(run(p, w, {}, { b: { pressed: true } }))).toHaveLength(1);
  });
});

describe('Input digital', () => {
  const p = [uno, comp('b', 'button'), comp('r', 'resistor', { ohms: 10000 })];

  it('INPUT_PULLUP: HIGH saat lepas, LOW saat ditekan', () => {
    const w = wires(['uno:D2', 'b:1'], ['b:2', 'uno:GND']);
    const mcu = { 2: mode('INPUT_PULLUP') };
    expect(run(p, w, mcu).readings.digital[2]).toBe(1);
    expect(run(p, w, mcu, { b: { pressed: true } }).readings.digital[2]).toBe(0);
  });

  it('INPUT + pull-down eksternal: LOW saat lepas, HIGH saat ditekan', () => {
    const w = wires(['uno:5V', 'b:1'], ['b:2', 'uno:D2'], ['uno:D2', 'r:1'], ['r:2', 'uno:GND']);
    const mcu = { 2: mode('INPUT') };
    const released = run(p, w, mcu);
    expect(released.readings.digital[2]).toBe(0);
    expect(released.diagnostics.some((d) => /mengambang/.test(d.title))).toBe(false);
    expect(run(p, w, mcu, { b: { pressed: true } }).readings.digital[2]).toBe(1);
  });

  it('pin INPUT tanpa pull-down terdeteksi mengambang', () => {
    const w = wires(['uno:5V', 'b:1'], ['b:2', 'uno:D2']);
    const r = run(p, w, { 2: mode('INPUT') });
    expect(r.diagnostics.some((d) => /mengambang/.test(d.title))).toBe(true);
  });
});

describe('Sensor analog', () => {
  it('potensiometer menghasilkan 0..1023 sesuai putaran', () => {
    const p = [uno, comp('pot', 'potentiometer')];
    const w = wires(['pot:VCC', 'uno:5V'], ['pot:GND', 'uno:GND'], ['pot:SIG', 'uno:A0']);
    expect(run(p, w, {}, { pot: { pct: 0 } }).readings.analog[14]).toBe(0);
    expect(run(p, w, {}, { pot: { pct: 50 } }).readings.analog[14]).toBe(512);
    expect(run(p, w, {}, { pot: { pct: 100 } }).readings.analog[14]).toBe(1023);
  });

  it('potensiometer tanpa GND tidak memberi nilai dan memberi penjelasan', () => {
    const p = [uno, comp('pot', 'potentiometer', { pct: 100 })];
    const r = run(p, wires(['pot:VCC', 'uno:5V'], ['pot:SIG', 'uno:A0']));
    expect(r.diagnostics.some((d) => /belum dapat daya/.test(d.title))).toBe(true);
    expect(r.nets[r.pinNet['uno:A0']].v).toBeNull();
  });

  it('LDR mengikuti tingkat cahaya, VCC/GND tertukar terdeteksi', () => {
    const p = [uno, comp('l', 'ldr', { light: 25 })];
    expect(run(p, wires(['l:VCC', 'uno:5V'], ['l:GND', 'uno:GND'], ['l:AO', 'uno:A1'])).readings.analog[15]).toBe(256);
    const swapped = run(p, wires(['l:VCC', 'uno:GND'], ['l:GND', 'uno:5V'], ['l:AO', 'uno:A1']));
    expect(swapped.diagnostics.some((d) => /tertukar/.test(d.title))).toBe(true);
  });
});

describe('Ultrasonik', () => {
  const p = [uno, comp('us', 'ultrasonic', { distance: 42 })];
  it('mengembalikan jarak bila terhubung benar', () => {
    const r = run(p, wires(['us:VCC', 'uno:5V'], ['us:GND', 'uno:GND'], ['us:TRIG', 'uno:D7'], ['us:ECHO', 'uno:D6']));
    expect(r.readings.ultrasonic['7:6']).toBe(42);
    expect(errors(r)).toHaveLength(0);
  });
  it('tanpa daya: tidak ada jarak dan ada penjelasan', () => {
    const r = run(p, wires(['us:TRIG', 'uno:D7'], ['us:ECHO', 'uno:D6']));
    expect(r.readings.ultrasonic['7:6']).toBeUndefined();
    expect(r.diagnostics.some((d) => /daya/.test(d.title))).toBe(true);
  });
});

describe('Servo', () => {
  const p = [uno, comp('s', 'servo')];
  const w = wires(['s:VCC', 'uno:5V'], ['s:GND', 'uno:GND'], ['s:SIG', 'uno:D9']);
  it('mengikuti sudut dari program', () => {
    const r = run(p, w, { 9: out(1, { servo: 135 }) });
    expect(r.states.s.angle).toBe(135);
    expect(r.states.s.ok).toBe(true);
  });
  it('tanpa sinyal memberi peringatan', () => {
    const r = run(p, w.slice(0, 2));
    expect(r.diagnostics.some((d) => /tanpa sinyal/.test(d.title))).toBe(true);
  });
});

describe('Driver motor & buzzer', () => {
  it('L298N: arah motor dari IN1..IN4, butuh GND bersama', () => {
    const p = [uno, comp('m', 'l298n')];
    const ins = wires(['m:IN1', 'uno:D5'], ['m:IN2', 'uno:D6'], ['m:IN3', 'uno:D10'], ['m:IN4', 'uno:D11']);
    const mcu = { 5: out(1), 6: out(0), 10: out(0), 11: out(1) };
    const noGnd = run(p, ins, mcu);
    expect(noGnd.diagnostics.some((d) => /common ground/.test(d.title))).toBe(true);
    const r = run(p, [...ins, ...wires(['m:GND', 'uno:GND'])], mcu);
    expect(r.states.m.a).toBe(1);
    expect(r.states.m.b).toBe(-1);
  });

  it('buzzer berbunyi dengan frekuensi tone()', () => {
    const p = [uno, comp('bz', 'buzzer')];
    const r = run(p, wires(['bz:+', 'uno:D8'], ['bz:-', 'uno:GND']), { 8: out(1, { tone: 440, duty: 0.5 }) });
    expect(r.states.bz).toMatchObject({ on: true, freq: 440 });
  });
});

describe('Resistor', () => {
  it('pita warna benar', () => {
    expect(resistorBands(220).names).toEqual(['merah', 'merah', 'cokelat', 'emas']);
    expect(resistorBands(330).names).toEqual(['oranye', 'oranye', 'cokelat', 'emas']);
    expect(resistorBands(1000).names).toEqual(['cokelat', 'hitam', 'merah', 'emas']);
    expect(resistorBands(10000).names).toEqual(['cokelat', 'hitam', 'oranye', 'emas']);
  });
});
