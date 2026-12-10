import { useMemo } from 'react';
import * as THREE from 'three';
import type { PartDef, PinDef, PlacedComponent } from '@/features/simulation/types';
import { Box } from './shared';

/**
 * Breadboard (papan proyek) setengah ukuran: 24 kolom × baris a–j + 2 pasang jalur daya.
 * Lima lubang satu kolom (a–e / f–j) tersambung di bawah; jalur + dan − membentang sepanjang papan.
 * Komponen berkaki (LED, resistor, tombol…) yang ditaruh di atasnya otomatis tertancap ke lubang terdekat.
 */
export const PITCH = 0.45;
const COLS = 24;
export const BB_TOP = 0.45;
const W = COLS * PITCH + 0.6;
const D = 17 * PITCH + 0.5;
const ROWS: [string, number][] = [['a', -5], ['b', -4], ['c', -3], ['d', -2], ['e', -1], ['f', 1], ['g', 2], ['h', 3], ['i', 4], ['j', 5]];
const RAILS: [string, number, '+' | '−', string][] = [['TP', -8, '+', 'atas'], ['TN', -7, '−', 'atas'], ['BN', 7, '−', 'bawah'], ['BP', 8, '+', 'bawah']];
const colX = (c: number) => (c - (COLS + 1) / 2) * PITCH;

const pins: PinDef[] = [];
for (let c = 1; c <= COLS; c++) {
  for (const [r, zi] of ROWS) {
    pins.push({ id: `${r}${c}`, label: `Lubang ${r}${c}`, role: 'passive', desc: `Tersambung dengan lubang ${zi < 0 ? 'a–e' : 'f–j'} di kolom ${c} (satu jalur pendek di bawahnya).`, pos: [colX(c), BB_TOP, zi * PITCH] });
  }
  for (const [id, zi, sign, side] of RAILS) {
    pins.push({ id: `${id}${c}`, label: `Jalur ${sign} ${side} (${c})`, role: sign === '+' ? 'power' : 'gnd', desc: `Jalur daya ${sign} ${side}: semua lubang di baris ini tersambung sepanjang papan.`, pos: [colX(c), BB_TOP, zi * PITCH] });
  }
}

const shorts: [string, string][] = [];
for (let c = 1; c <= COLS; c++) {
  for (let i = 1; i < 5; i++) {
    shorts.push([`${ROWS[i - 1][0]}${c}`, `${ROWS[i][0]}${c}`], [`${ROWS[i + 4][0]}${c}`, `${ROWS[i + 5][0]}${c}`]);
  }
  if (c > 1) for (const [id] of RAILS) shorts.push([`${id}${c - 1}`, `${id}${c}`]);
}

// ── Geometri tancap: dipakai solver (sambungan), toko (posisi menempel) dan kanvas (ketinggian). ──
const rotate = (x: number, z: number, rot: number): [number, number] => {
  const a = (rot * Math.PI) / 2;
  return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
};
const toLocal = (b: PlacedComponent, x: number, z: number) => rotate(x - b.x, z - b.z, -b.rot);

/** Breadboard di bawah titik meja (x, z), bila ada. */
export function boardUnder(comps: PlacedComponent[], x: number, z: number) {
  return comps.find((b) => {
    if (b.type !== 'breadboard') return false;
    const [lx, lz] = toLocal(b, x, z);
    return Math.abs(lx) < W / 2 && Math.abs(lz) < D / 2;
  });
}

/** Lubang terdekat dari titik meja; null bila terlalu jauh (di luar pola lubang). */
function holeAt(b: PlacedComponent, x: number, z: number, maxD = PITCH * 0.5) {
  const [lx, lz] = toLocal(b, x, z);
  let best: PinDef | null = null;
  let bd = maxD;
  // shortcut: pencarian linear 336 lubang; cukup cepat untuk satu papan per beberapa kaki komponen.
  for (const p of pins) {
    const d = Math.hypot(p.pos[0] - lx, p.pos[2] - lz);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

const plugs = (c: PlacedComponent, getDef: (t: string) => PartDef | undefined) => !!getDef(c.type)?.plugs;

/** Ketinggian komponen: duduk di atas breadboard bila tertancap. */
export function liftOf(c: PlacedComponent, comps: PlacedComponent[], getDef: (t: string) => PartDef | undefined) {
  return plugs(c, getDef) && boardUnder(comps, c.x, c.z) ? BB_TOP : 0;
}

/** Pasangan [kaki komponen, lubang] untuk setiap kaki yang tertancap. */
export function plugLinks(comps: PlacedComponent[], getDef: (t: string) => PartDef | undefined): [string, string][] {
  const out: [string, string][] = [];
  for (const c of comps) {
    if (!plugs(c, getDef)) continue;
    const b = boardUnder(comps, c.x, c.z);
    if (!b) continue;
    for (const p of getDef(c.type)!.pins) {
      const [px, pz] = rotate(p.pos[0], p.pos[2], c.rot);
      const h = holeAt(b, c.x + px, c.z + pz);
      if (h) out.push([`${c.id}:${p.id}`, `${b.id}:${h.id}`]);
    }
  }
  return out;
}

/** Geser posisi agar kaki pertama tepat di lubang (seperti ditancapkan). */
export function snapToBoard(comps: PlacedComponent[], c: PlacedComponent, x: number, z: number, getDef: (t: string) => PartDef | undefined): [number, number] | null {
  const def = getDef(c.type);
  if (!def?.plugs) return null;
  const b = boardUnder(comps.filter((o) => o.id !== c.id), x, z);
  if (!b) return null;
  const [ox, oz] = rotate(def.pins[0].pos[0], def.pins[0].pos[2], c.rot);
  const h = holeAt(b, x + ox, z + oz, Infinity); // menempel ke lubang terdekat, termasuk bila dijatuhkan di parit tengah
  if (!h) return null;
  const [hx, hz] = rotate(h.pos[0], h.pos[2], b.rot);
  return [b.x + hx - ox, b.z + hz - oz];
}

/** Komponen yang sedang tertancap di papan ini (ikut berpindah saat papan digeser). */
export function plugged(comps: PlacedComponent[], b: PlacedComponent, getDef: (t: string) => PartDef | undefined) {
  return comps.filter((c) => c.id !== b.id && plugs(c, getDef) && boardUnder([b], c.x, c.z));
}

// ── Model ──
const body = new THREE.MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.55 });
const holeMat = new THREE.MeshStandardMaterial({ color: '#2c2c2e', roughness: 0.9 });
const red = new THREE.MeshBasicMaterial({ color: '#e5484d' });
const blue = new THREE.MeshBasicMaterial({ color: '#3e63dd' });
const holeGeo = new THREE.BoxGeometry(0.13, 0.02, 0.13);

function Holes() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(holeGeo, holeMat, pins.length);
    const o = new THREE.Object3D();
    pins.forEach((p, i) => {
      o.position.set(p.pos[0], BB_TOP + 0.002, p.pos[2]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.userData.noOutline = true;
    return m;
  }, []);
  return <primitive object={mesh} />;
}

function Model() {
  const lineW = COLS * PITCH;
  return (
    <group>
      <Box p={[0, BB_TOP / 2, 0]} s={[W, BB_TOP, D]} m={body} round={0.12} />
      {/* Parit tengah: memisahkan baris a–e dan f–j */}
      <Box p={[0, BB_TOP - 0.02, 0]} s={[lineW + 0.2, 0.06, PITCH * 0.9]} m={holeMat} outline={false} round={0} />
      {/* Garis warna jalur daya: merah = +, biru = − */}
      {[[-8.65, red], [-6.35, blue], [6.35, blue], [8.65, red]].map(([zi, m], i) => (
        <mesh key={i} position={[0, BB_TOP + 0.003, (zi as number) * PITCH]} rotation={[-Math.PI / 2, 0, 0]} material={m as THREE.Material} userData={{ noOutline: true }}>
          <planeGeometry args={[lineW, 0.05]} />
        </mesh>
      ))}
      <Holes />
    </group>
  );
}

const breadboard: PartDef = {
  type: 'breadboard',
  name: 'Breadboard',
  category: 'board',
  description: 'Papan tancap tanpa solder. Lima lubang satu kolom tersambung di bawah; jalur + dan − membentang sepanjang papan. Taruh LED/resistor di atasnya: kakinya langsung tertancap.',
  keywords: ['breadboard', 'papan', 'tancap', 'project board', 'protoboard'],
  pins,
  pinPicker: true,
  size: [W, BB_TOP, D],
  defaultProps: {},
  shorts: () => shorts,
  Model,
};

export default breadboard;
