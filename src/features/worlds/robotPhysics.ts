// Fisika sederhana robot (tanpa React/Three agar bisa dites).
export const AW = 20, AD = 15; // setengah ukuran arena, 1 satuan = 10 cm
const R = 1.05; // radius tabrakan robot

export interface Box2 { x: number; z: number; w: number; d: number }
export const OBSTACLES: Box2[] = [
  { x: 6, z: -2, w: 2.5, d: 2.5 },
  { x: -7, z: 5, w: 3, d: 1.5 },
  { x: -4, z: -7, w: 1.6, d: 3.5 },
  { x: 11, z: 8, w: 2, d: 2 },
  { x: 0, z: 9, w: 5, d: 1.2 },
];
export const WALLS: Box2[] = [
  { x: 0, z: -AD - 0.5, w: AW * 2 + 2, d: 1 },
  { x: 0, z: AD + 0.5, w: AW * 2 + 2, d: 1 },
  { x: -AW - 0.5, z: 0, w: 1, d: AD * 2 + 2 },
  { x: AW + 0.5, z: 0, w: 1, d: AD * 2 + 2 },
];
export const ALL = [...OBSTACLES, ...WALLS];

/** Jarak sinar (slab method) dari titik o arah d ke kotak terdekat. */
export function rayDistance(ox: number, oz: number, dx: number, dz: number, boxes: Box2[] = ALL) {
  let best = Infinity;
  for (const b of boxes) {
    const t1x = (b.x - b.w / 2 - ox) / dx, t2x = (b.x + b.w / 2 - ox) / dx;
    const t1z = (b.z - b.d / 2 - oz) / dz, t2z = (b.z + b.d / 2 - oz) / dz;
    const tmin = Math.max(Math.min(t1x, t2x), Math.min(t1z, t2z));
    const tmax = Math.min(Math.max(t1x, t2x), Math.max(t1z, t2z));
    if (tmax >= Math.max(tmin, 0) && tmin < best) best = Math.max(tmin, 0);
  }
  return best;
}

export function collides(x: number, z: number, boxes: Box2[] = ALL) {
  return boxes.some((b) => {
    const cx = clamp(x, b.x - b.w / 2, b.x + b.w / 2);
    const cz = clamp(z, b.z - b.d / 2, b.z + b.d / 2);
    return (x - cx) ** 2 + (z - cz) ** 2 < R * R;
  });
}


const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
