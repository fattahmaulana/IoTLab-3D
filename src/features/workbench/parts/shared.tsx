import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Diagnostic, NetInfo, PartCtx } from '@/features/simulation/types';

/** Material dibagi antar komponen agar hemat memori GPU. */
export const M = {
  black: new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.55 }),
  darkPlastic: new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.45 }),
  white: new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.4 }),
  metal: new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.28, metalness: 1 }),
  tin: new THREE.MeshStandardMaterial({ color: '#b8bcc4', roughness: 0.35, metalness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d8b25a', roughness: 0.3, metalness: 1 }),
  teal: new THREE.MeshStandardMaterial({ color: '#0f7d86', roughness: 0.55 }),
  bluePcb: new THREE.MeshStandardMaterial({ color: '#1d4fa3', roughness: 0.5 }),
  redPcb: new THREE.MeshStandardMaterial({ color: '#b3262b', roughness: 0.5 }),
  terminal: new THREE.MeshStandardMaterial({ color: '#2f6fd6', roughness: 0.4 }),
  servoBlue: new THREE.MeshStandardMaterial({ color: '#2c5fcf', roughness: 0.35, transparent: true, opacity: 0.88 }),
  beige: new THREE.MeshStandardMaterial({ color: '#d9c49a', roughness: 0.6 }),
};

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  sphere: new THREE.SphereGeometry(1, 24, 16),
};

type V3 = [number, number, number];

export function Box({ p, s, m, r }: { p: V3; s: V3; m: THREE.Material; r?: V3 }) {
  return <mesh geometry={G.box} material={m} position={p} scale={s} rotation={r} castShadow receiveShadow />;
}

export function Cyl({ p, r = 1, h, m, rot, seg8 }: { p: V3; r?: number; h: number; m: THREE.Material; rot?: V3; seg8?: boolean }) {
  return <mesh geometry={seg8 ? G.cyl8 : G.cyl} material={m} position={p} scale={[r, h, r]} rotation={rot} castShadow />;
}

/** Kaki logam lurus dari titik a ke titik b. */
export function Lead({ a, b, r = 0.025, m = M.tin }: { a: V3; b: V3; r?: number; m?: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { pos: va.add(vb).multiplyScalar(0.5), quat: q, len: dir.length() };
  }, [a, b]);
  return <mesh geometry={G.cyl8} material={m} position={pos} quaternion={quat} scale={[r, len, r]} castShadow />;
}

let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** "Bloom hemat": sprite aditif di sekitar sumber cahaya, jauh lebih ringan dari post-processing. */
export function Glow({ color, intensity, size = 1.6, position }: { color: string; intensity: number; size?: number; position: V3 }) {
  if (intensity <= 0.01) return null;
  return (
    <sprite position={position} scale={[size * (0.6 + intensity * 0.6), size * (0.6 + intensity * 0.6), 1]}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={Math.min(1, intensity)} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/** Teks cetak (silkscreen) dari canvas; memakai font halaman yang sudah di-bundle. */
export function useCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, deps: unknown[]) {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Menggerakkan nilai secara halus menuju target setiap frame. */
export function useSmoothed(target: number, speed = 8) {
  const ref = useRef(target);
  useFrame((_, dt) => {
    ref.current += (target - ref.current) * Math.min(1, dt * speed);
  });
  return ref;
}

// ---- Bantuan logika simulasi bersama ----

export const isHigh = (n?: NetInfo) => !!n && n.v !== null && n.v >= 2.5;
export const isGround = (n?: NetInfo) => !!n && n.v !== null && n.v < 0.5;
export const hasPower = (n?: NetInfo, min = 3) => !!n && n.v !== null && n.v >= min;

export function anyWired(c: PartCtx, pins: string[]) {
  return pins.some((p) => c.wired(p));
}

/** Cek daya sensor: VCC harus ~5V (atau 3.3V) dan GND harus 0V. */
export function powerCheck(c: PartCtx, vcc: string, gnd: string, what: string): { ok: boolean; diag?: Diagnostic } {
  const V = c.net(vcc);
  const N = c.net(gnd);
  if (hasPower(V) && isGround(N)) return { ok: true };
  const swapped = isGround(V) && hasPower(N);
  const missing = [!hasPower(V) && `${vcc} belum ke 5V`, !isGround(N) && `${gnd} belum ke GND`].filter(Boolean).join(', ');
  return {
    ok: false,
    diag: {
      id: `power:${c.id}`,
      level: 'error',
      title: swapped ? `${c.label}: VCC dan GND tertukar` : `${c.label} belum dapat daya`,
      message: swapped
        ? `Kabel ${vcc} tersambung ke GND dan ${gnd} ke 5V. ${what} tidak akan bekerja dan bisa rusak.`
        : `${what} butuh listrik untuk bekerja (${missing}).`,
      tip: `Sambungkan ${vcc} ke pin 5V Arduino dan ${gnd} ke pin GND Arduino.`,
      compId: c.id,
    },
  };
}
