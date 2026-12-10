import { describe, expect, it } from 'vitest';
import { getPart } from './parts';
import { plugLinks, snapToBoard } from './parts/breadboard.part';
import { sonarDistance } from './parts/scene';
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
