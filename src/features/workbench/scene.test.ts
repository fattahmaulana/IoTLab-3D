import { describe, expect, it } from 'vitest';
import { getPart } from './parts';
import { plugLinks, snapToBoard } from './parts/breadboard.part';
import { sonarDistance } from './parts/scene';
import { stepCar } from './parts/road.part';
import { sonarCm, stepRobot } from './parts/arena.part';
import { templates } from './templates';

describe('Breadboard', () => {
  it('kaki LED dan resistor template tertancap ke lubang', () => {
    const blink = templates.find((t) => t.id === 'blink')!.project;
    expect(Object.fromEntries(plugLinks(blink.components, getPart))).toEqual({
      'r1:1': 'bb:b3', 'r1:2': 'bb:b7', 'led1:A': 'bb:d7', 'led1:K': 'bb:d9',
    });
  });
  it('menempel ke lubang saat ditaruh di papan, bebas di luar papan', () => {
    const bb = { id: 'bb', type: 'breadboard', x: 0, z: 0, rot: 0, props: {} };
    const led = { id: 'l', type: 'led', x: 0, z: 0, rot: 0, props: {} };
    const [x, z] = snapToBoard([bb], led, 0.1, 0.1, getPart)!; // dijatuhkan di parit tengah
    expect(plugLinks([bb, { ...led, x, z }], getPart)).toHaveLength(2);
    expect(snapToBoard([bb], led, 30, 30, getPart)).toBeNull();
  });
});

describe('Sensor ultrasonik membaca benda', () => {
  const car = { x: 0, z: -5, dx: 1, dz: 0, halfLen: 1.5, halfWid: 0.7 };
  it('benda di depan terukur, di samping/belakang tidak', () => {
    expect(sonarDistance(0, 0, 0, -1, [car])).toBe(4);
    expect(sonarDistance(10, 0, 0, -1, [car])).toBe(400);
    expect(sonarDistance(0, 0, 0, 1, [car])).toBe(400);
  });
});

describe('Fisika mobil di jalan', () => {
  const drive = (x: number, v: number, stopAt: number | null, must: boolean, secs: number) => {
    let s = { x, v, a: 0 };
    let minA = 0;
    for (let t = 0; t < secs; t += 1 / 60) { s = stepCar(s.x, s.v, 1 / 60, stopAt, must); minA = Math.min(minA, s.a); }
    return { ...s, minA };
  };
  it('mengerem halus dan berhenti tepat di titik henti, tidak melewatinya', () => {
    const r = drive(-10, 4, 0, true, 6);
    expect(r.v).toBe(0);
    expect(r.x).toBeLessThanOrEqual(0);
    expect(r.x).toBeGreaterThan(-0.2);
    expect(r.minA).toBeGreaterThan(-6); // tidak mengerem mendadak
  });
  it('lampu kuning terlalu dekat: terus melaju (zona dilema), palang: tetap berhenti', () => {
    expect(drive(-0.5, 4, 0, false, 1).x).toBeGreaterThan(1);
    expect(drive(-0.5, 4, 0, true, 1).x).toBeLessThanOrEqual(0);
  });
  it('jalan bebas: melaju sampai kecepatan maksimum', () => {
    expect(drive(0, 0, null, false, 3).v).toBe(4);
  });
});

describe('Robot di arena', () => {
  it('tidak menembus dinding dan sensor membaca dinding di depan', () => {
    let s = { x: 9, z: 0, h: 0 }; // menghadap dinding kanan (x = 12)
    expect(sonarCm(s.x, s.z, s.h)).toBeLessThan(25);
    for (let i = 0; i < 120; i++) s = stepRobot(s, 1, 1, 1 / 30);
    expect(s.x).toBeLessThan(12 - 1.4);
  });
  it('putar di tempat: posisi tetap, arah berubah', () => {
    const s = stepRobot({ x: 0, z: 0, h: 0 }, 1, -1, 0.1);
    expect(s.x).toBeCloseTo(0);
    expect(s.h).not.toBe(0);
  });
});
