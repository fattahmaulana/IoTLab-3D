import { describe, expect, it } from 'vitest';
import { collides, rayDistance } from './robotPhysics';

describe('fisika robot', () => {
  it('sinar mengukur jarak ke dinding arena', () => {
    expect(rayDistance(15, 12, 1, 0.0001)).toBeCloseTo(5, 1);
  });
  it('sinar mengenai rintangan terdekat', () => {
    // rintangan di (6,-2) lebar 2.5 → sisi kiri x = 4.75
    expect(rayDistance(0, -2, 1, 0.0001)).toBeCloseTo(4.75, 2);
  });
  it('mendeteksi tabrakan dengan rintangan dan tidak di tempat kosong', () => {
    expect(collides(6, -2)).toBe(true);
    expect(collides(-14, -10)).toBe(false);
  });
});
