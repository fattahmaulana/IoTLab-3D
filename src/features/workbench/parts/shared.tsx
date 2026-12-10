import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Diagnostic, NetInfo, PartCtx } from '@/features/simulation/types';

/** Material dibagi antar komponen agar hemat memori GPU. Gaya "clay": doff, sedikit metalik. */
export const M = {
  black: new THREE.MeshStandardMaterial({ color: '#26282e', roughness: 0.55 }),
  darkPlastic: new THREE.MeshStandardMaterial({ color: '#34363e', roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 0.55 }),
  metal: new THREE.MeshStandardMaterial({ color: '#d5d9df', roughness: 0.28, metalness: 0.85 }),
  tin: new THREE.MeshStandardMaterial({ color: '#c3c8cf', roughness: 0.4, metalness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: '#e0b64f', roughness: 0.35, metalness: 0.8 }),
  teal: new THREE.MeshStandardMaterial({ color: '#1b8a8f', roughness: 0.65 }),
  bluePcb: new THREE.MeshStandardMaterial({ color: '#2a5bc4', roughness: 0.6 }),
  redPcb: new THREE.MeshStandardMaterial({ color: '#d2453c', roughness: 0.6 }),
  terminal: new THREE.MeshStandardMaterial({ color: '#3d7ee8', roughness: 0.5 }),
  servoBlue: new THREE.MeshStandardMaterial({ color: '#3567dc', roughness: 0.45, transparent: true, opacity: 0.92 }),
  beige: new THREE.MeshStandardMaterial({ color: '#e2cfa3', roughness: 0.7 }),
};

/**
 * Garis tepi gaya ilustrasi (lihat IllustrationStyle): satu material bersama yang menebalkan sisi belakang mesh di ruang layar.
 * Jauh lebih ringan dari post-processing; dimatikan di kualitas Rendah lewat OUTLINE.visible.
 */
export const OUTLINE = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { thickness: { value: 1.6 }, size: { value: new THREE.Vector2(1280, 800) }, color: { value: new THREE.Color('#0b0c10') } },
  vertexShader: `
    uniform float thickness; uniform vec2 size;
    void main() {
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec4 cn = projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0);
      vec2 dir = length(cn.xy) > 1e-5 ? normalize(cn.xy) : vec2(0.0);
      clip.xy += dir * thickness / size * clip.w * 2.0;
      gl_Position = clip;
    }`,
  fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0); }',
});

const outlineCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Geometri dengan normal halus (sudut digabung) agar garis tepi tidak bercelah di pojok. */
export function outlineGeo(g: THREE.BufferGeometry) {
  let o = outlineCache.get(g);
  if (!o) {
    const c = g.clone();
    c.deleteAttribute('normal');
    c.deleteAttribute('uv');
    const merged = mergeVertices(c, 1e-4);
    merged.computeVertexNormals();
    outlineCache.set(g, merged);
    g.addEventListener('dispose', () => merged.dispose());
    o = merged;
  }
  return o;
}

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 48),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  sphere: new THREE.SphereGeometry(1, 40, 28),
};

type V3 = [number, number, number];

const rounded = new Map<string, THREE.BufferGeometry>();
/** Kotak bersudut membulat per ukuran (di-cache): pinggiran menangkap cahaya sehingga tampak bergradasi. */
function roundedBox(s: V3, round: number) {
  const key = `${s.join(',')}:${round}`;
  let g = rounded.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(s[0], s[1], s[2], 5, Math.min(...s) * round);
    rounded.set(key, g);
  }
  return g;
}

/** `round` = besar lengkungan sudut relatif sisi terpendek (0 = kotak tajam). Kotak sangat kecil tetap tajam agar ringan. */
export function Box({ p, s, m, r, outline = true, round = 0.22 }: { p: V3; s: V3; m: THREE.Material; r?: V3; outline?: boolean; round?: number }) {
  if (round > 0 && Math.min(...s) >= 0.08) {
    return <mesh geometry={roundedBox(s, round)} material={m} position={p} rotation={r} castShadow receiveShadow userData={{ noOutline: !outline }} />;
  }
  return <mesh geometry={G.box} material={m} position={p} scale={s} rotation={r} castShadow receiveShadow userData={{ noOutline: !outline }} />;
}

export function Cyl({ p, r = 1, h, m, rot, seg8, outline = true }: { p: V3; r?: number; h: number; m: THREE.Material; rot?: V3; seg8?: boolean; outline?: boolean }) {
  return <mesh geometry={seg8 ? G.cyl8 : G.cyl} material={m} position={p} scale={[r, h, r]} rotation={rot} castShadow userData={{ noOutline: !outline }} />;
}

/** Kaki logam lurus dari titik a ke titik b (tanpa garis tepi agar tetap ramping). */
export function Lead({ a, b, r = 0.025, m = M.tin }: { a: V3; b: V3; r?: number; m?: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    return { pos: va.add(vb).multiplyScalar(0.5), quat: q, len: dir.length() };
  }, [a, b]);
  return <mesh geometry={G.cyl8} material={m} position={pos} quaternion={quat} scale={[r, len, r]} castShadow userData={{ noOutline: true }} />;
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

// Ambang logika ESP32 (3,3V): di atas ~1,6V terbaca HIGH.
export const isHigh = (n?: NetInfo) => !!n && n.v !== null && n.v >= 1.6;
export const isGround = (n?: NetInfo) => !!n && n.v !== null && n.v < 0.5;
export const hasPower = (n?: NetInfo, min = 3) => !!n && n.v !== null && n.v >= min;

export function anyWired(c: PartCtx, pins: string[]) {
  return pins.some((p) => c.wired(p));
}

/** Cek daya sensor: VCC harus 3,3V atau 5V dan GND harus 0V. */
export function powerCheck(c: PartCtx, vcc: string, gnd: string, what: string): { ok: boolean; diag?: Diagnostic } {
  const V = c.net(vcc);
  const N = c.net(gnd);
  if (hasPower(V) && isGround(N)) return { ok: true };
  const swapped = isGround(V) && hasPower(N);
  const missing = [!hasPower(V) && `${vcc} belum ke 3V3/VIN`, !isGround(N) && `${gnd} belum ke GND`].filter(Boolean).join(', ');
  return {
    ok: false,
    diag: {
      id: `power:${c.id}`,
      level: 'error',
      title: swapped ? `${c.label}: VCC dan GND tertukar` : `${c.label} belum dapat daya`,
      message: swapped
        ? `Kabel ${vcc} tersambung ke GND dan ${gnd} ke sumber listrik. ${what} tidak akan bekerja dan bisa rusak.`
        : `${what} butuh listrik untuk bekerja (${missing}).`,
      tip: `Sambungkan ${vcc} ke pin 3V3 (atau VIN untuk modul 5V) dan ${gnd} ke pin GND ESP32.`,
      compId: c.id,
    },
  };
}
