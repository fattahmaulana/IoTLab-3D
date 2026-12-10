import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlacedComponent, Props } from '@/features/simulation/types';
import { Box } from './shared';

/**
 * Jembatan ke toko proyek/simulasi, diisi WorkbenchCanvas saat dimuat.
 * (Diimpor langsung akan membuat impor melingkar: toko → daftar komponen → properti ini → toko.)
 */
export const sceneLink = {
  comps: (): PlacedComponent[] => [],
  states: (): Record<string, Record<string, unknown>> => ({}),
  setInput: (_id: string, _patch: Props) => {},
  clearInputs: (_ids: string[]) => {},
};

/**
 * Properti skenario di meja kerja (pengganti Dunia 3D): mobil di jalan, kotak penghalang, matahari.
 * Benda penghalang mendaftarkan posisinya setiap frame; SceneSensors membaca jaraknya untuk sensor ultrasonik.
 */
export interface Obstacle { x: number; z: number; dx: number; dz: number; halfLen: number; halfWid: number }
export const obstacles = new Map<string, Obstacle>();
/** Sensor ultrasonik yang jaraknya diisi properti lain (mis. robot di arena), dilewati SceneSensors. */
export const claimed = new Set<string>();
/** Terang siang 0–1 dari properti Siang & Malam (null = tidak ada): meredupkan cahaya adegan. */
export const sky = { daylight: null as number | null };
/** Jarak dari pusat modul ke muka transduser HC-SR04 (sensor mengukur dari sini). */
export const US_FRONT = 1.2;

const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const fwd = new THREE.Vector3();
/** Daftarkan posisi dunia sebuah objek (penghalang berbentuk kotak, panjang di sumbu x lokal). */
export function registerObstacle(o: THREE.Object3D, halfLen: number, halfWid: number) {
  o.getWorldPosition(v);
  o.getWorldQuaternion(q);
  fwd.set(1, 0, 0).applyQuaternion(q);
  obstacles.set(o.uuid, { x: v.x, z: v.z, dx: fwd.x, dz: fwd.z, halfLen, halfWid });
}
export function useObstacle(halfLen: number, halfWid: number) {
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    const id = ref.current?.uuid;
    return () => { if (id) obstacles.delete(id); };
  }, []);
  useFrame(() => { if (ref.current) registerObstacle(ref.current, halfLen, halfWid); });
  return ref;
}

/** Jarak (cm) dari sensor di (sx, sz) menghadap (fx, fz) ke penghalang terdekat di depannya; 400 = tidak ada gema. */
export function sonarDistance(sx: number, sz: number, fx: number, fz: number, list: Iterable<Obstacle>) {
  const px = -fz, pz = fx; // arah samping
  let best = 400;
  for (const o of list) {
    const rx = o.x - sx, rz = o.z - sz;
    const ahead = rx * fx + rz * fz;
    const side = rx * px + rz * pz;
    const extAhead = Math.abs(o.halfLen * (o.dx * fx + o.dz * fz)) + Math.abs(o.halfWid * (-o.dz * fx + o.dx * fz));
    const extSide = Math.abs(o.halfLen * (o.dx * px + o.dz * pz)) + Math.abs(o.halfWid * (-o.dz * px + o.dx * pz));
    // Pancaran HC-SR04 melebar ±15°: makin jauh, makin lebar yang terlihat.
    if (ahead - extAhead > 0 && Math.abs(side) < extSide + 0.4 + ahead * 0.27) best = Math.min(best, ahead - extAhead);
  }
  return Math.round(THREE.MathUtils.clamp(best, 2, 400));
}

/** Menulis nilai sensor (maks. 10× per detik, hanya bila berubah) dan membersihkannya saat properti dihapus. */
const written = new Map<string, number>();
export function writeInput(id: string, key: string, value: number) {
  const k = `${id}.${key}`;
  if (written.get(k) === value) return;
  written.set(k, value);
  sceneLink.setInput(id, { [key]: value });
}
export function clearWritten(prefixKey: string) {
  const ids = [...written.keys()].filter((k) => k.endsWith(`.${prefixKey}`)).map((k) => k.split('.')[0]);
  ids.forEach((id) => written.delete(`${id}.${prefixKey}`));
  if (ids.length) sceneLink.clearInputs(ids);
}

/** Membaca penghalang untuk semua sensor ultrasonik di meja (hanya bila ada properti penghalang). */
export function SceneSensors() {
  const t = useRef(0);
  const had = useRef(false);
  useFrame((_, dt) => {
    t.current += dt;
    if (t.current < 0.1) return;
    t.current = 0;
    if (!obstacles.size) {
      if (had.current) { had.current = false; clearWritten('distance'); }
      return;
    }
    had.current = true;
    for (const c of sceneLink.comps()) {
      if (c.type !== 'ultrasonic' || claimed.has(c.id)) continue;
      const a = (c.rot * Math.PI) / 2; // sensor menghadap −z lokal
      const fx = -Math.sin(a), fz = -Math.cos(a);
      writeInput(c.id, 'distance', sonarDistance(c.x + fx * US_FRONT, c.z + fz * US_FRONT, fx, fz, obstacles.values()));
    }
  });
  return null;
}

// ── Model mobil (menghadap +x, panjang 4,2 pada skala 1) ──
const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 40);
const tire = new THREE.MeshStandardMaterial({ color: '#1c1c1f', roughness: 0.9 });
const rim = new THREE.MeshStandardMaterial({ color: '#d4d6da', metalness: 0.85, roughness: 0.3 });
const glass = new THREE.MeshStandardMaterial({ color: '#202428', metalness: 0.3, roughness: 0.1 });
const lightMat = new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffe9a6', emissiveIntensity: 1.2, toneMapped: false });
const tailMat = new THREE.MeshStandardMaterial({ color: '#a11', emissive: '#f22', emissiveIntensity: 0.6 });

function Wheel({ position, r, w, spin }: { position: [number, number, number]; r: number; w: number; spin: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current) ref.current.rotation.y = spin.current; });
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <group ref={ref}>
        <mesh geometry={wheelGeo} material={tire} scale={[r, w, r]} castShadow />
        <mesh geometry={wheelGeo} material={rim} scale={[r * 0.55, w * 1.02, r * 0.55]} userData={{ noOutline: true }} />
      </group>
    </group>
  );
}

export function Car({ body, spin, tail = tailMat }: { body: THREE.Material; spin: React.MutableRefObject<number>; tail?: THREE.Material }) {
  return (
    <group>
      <Box p={[0, 0.62, 0]} s={[4.2, 0.62, 1.8]} m={body} round={0.3} />
      <Box p={[-0.25, 1.15, 0]} s={[2.2, 0.55, 1.6]} m={body} round={0.3} />
      <Box p={[-0.25, 1.16, 0]} s={[2.26, 0.4, 1.64]} m={glass} outline={false} round={0.3} />
      {[0.6, -0.6].map((z) => <Box key={z} p={[2.11, 0.68, z]} s={[0.04, 0.16, 0.36]} m={lightMat} outline={false} round={0} />)}
      {[0.62, -0.62].map((z) => <Box key={z} p={[-2.11, 0.7, z]} s={[0.04, 0.14, 0.3]} m={tail} outline={false} round={0} />)}
      {[[1.35, 0.92], [1.35, -0.92], [-1.35, 0.92], [-1.35, -0.92]].map(([x, z], i) => (
        <Wheel key={i} position={[x, 0.38, z]} r={0.38} w={0.26} spin={spin} />
      ))}
    </group>
  );
}
