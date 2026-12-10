import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, M } from './shared';
import { claimed, sceneLink, writeInput } from './scene';

/**
 * Arena robot miniatur (skala 1:5, 1 satuan = 5 cm nyata). Robot penggerak diferensial:
 * motor kiri/kanan mengikuti keluaran driver L298N (a, b = −1…1), sensor ultrasonik di depan robot
 * mengisi jarak untuk HC-SR04 di rangkaian. Fisika: v = (vKiri + vKanan)/2, ω = (vKiri − vKanan)/lebar roda.
 */
export const SCALE = 5; // cm nyata per satuan
const AW = 12, AD = 8; // setengah ukuran arena (satuan)
const V_MAX = 3.2; // satuan/detik pada daya penuh (±16 cm/s nyata)
const TRACK = 2.4; // jarak antar roda
const R = 1.5; // radius tabrakan robot
const NOSE = 1.7; // posisi sensor dari pusat robot

export interface Box2 { x: number; z: number; w: number; d: number }
export const OBSTACLES: Box2[] = [
  { x: 4, z: -3, w: 2.4, d: 2.4 },
  { x: -5, z: 3.5, w: 3, d: 1.6 },
  { x: -2, z: -5, w: 1.6, d: 2.6 },
  { x: 7.5, z: 4, w: 2, d: 2 },
];
const WALLS: Box2[] = [
  { x: 0, z: -AD - 0.2, w: AW * 2 + 0.8, d: 0.4 },
  { x: 0, z: AD + 0.2, w: AW * 2 + 0.8, d: 0.4 },
  { x: -AW - 0.2, z: 0, w: 0.4, d: AD * 2 },
  { x: AW + 0.2, z: 0, w: 0.4, d: AD * 2 },
];
const ALL = [...OBSTACLES, ...WALLS];

/** Jarak sinar (metode slab) dari (ox, oz) searah (dx, dz) ke kotak terdekat; Infinity bila tidak kena. */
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
    const cx = THREE.MathUtils.clamp(x, b.x - b.w / 2, b.x + b.w / 2);
    const cz = THREE.MathUtils.clamp(z, b.z - b.d / 2, b.z + b.d / 2);
    return (x - cx) ** 2 + (z - cz) ** 2 < R * R;
  });
}

/** Jarak terbaca sensor (cm nyata): pancaran ±15° diwakili 3 sinar, diambil yang terdekat. */
export function sonarCm(x: number, z: number, h: number) {
  let best = Infinity;
  for (const da of [-0.22, 0, 0.22]) {
    const dx = Math.cos(h + da), dz = Math.sin(h + da);
    best = Math.min(best, rayDistance(x + Math.cos(h) * NOSE, z + Math.sin(h) * NOSE, dx, dz));
  }
  return Math.round(THREE.MathUtils.clamp(best * SCALE, 2, 400));
}

/** Satu langkah gerak diferensial; robot tidak menembus dinding/kotak (berhenti, tetap bisa berputar). */
export function stepRobot(s: { x: number; z: number; h: number }, a: number, b: number, dt: number) {
  const vl = a * V_MAX, vr = b * V_MAX;
  const v = (vl + vr) / 2;
  const h = s.h + ((vl - vr) / TRACK) * dt;
  const x = s.x + Math.cos(h) * v * dt, z = s.z + Math.sin(h) * v * dt;
  return collides(x, z) ? { x: s.x, z: s.z, h, bumped: v !== 0 } : { x, z, h, bumped: false };
}

const floor = new THREE.MeshStandardMaterial({ color: '#f1f1ef', roughness: 0.95 });
const wall = new THREE.MeshStandardMaterial({ color: '#fafafa', roughness: 0.7 });
const accent = new THREE.MeshStandardMaterial({ color: '#3d4bff', roughness: 0.5 });
const acrylic = new THREE.MeshStandardMaterial({ color: '#1d1f24', roughness: 0.35 });
const motorMat = new THREE.MeshStandardMaterial({ color: '#f3c613', roughness: 0.6 });
const tire = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 });
const beamMat = new THREE.MeshBasicMaterial({ color: '#3d4bff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const coneGeo = new THREE.ConeGeometry(1, 1, 32, 1, true).translate(0, -0.5, 0).rotateZ(Math.PI / 2);
const SPREAD = Math.tan(THREE.MathUtils.degToRad(15));

function Wheel({ z, spin }: { z: number; spin: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current) ref.current.rotation.y = spin.current; });
  return (
    <group position={[-0.3, 0.6, z]} rotation={[Math.PI / 2, 0, 0]}>
      <group ref={ref}>
        <Cyl p={[0, 0, 0]} r={0.6} h={0.4} m={tire} />
        <Box p={[0.3, 0, 0]} s={[0.25, 0.42, 0.1]} m={motorMat} outline={false} round={0} />
      </group>
    </group>
  );
}

function Model({ props }: ModelProps) {
  const robot = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  const label = useRef<HTMLSpanElement>(null);
  const pose = useRef({ x: -9, z: -5.5, h: 0.25 });
  const spinL = useRef(0), spinR = useRef(0);
  const usId = useRef<string | null>(null);
  const t = useRef(0);
  useEffect(() => () => { if (usId.current) claimed.delete(usId.current); }, []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const comps = sceneLink.comps();
    const states = sceneLink.states();
    const drv = comps.find((c) => c.type === 'l298n');
    const us = comps.find((c) => c.type === 'ultrasonic');
    if (us && usId.current !== us.id) { if (usId.current) claimed.delete(usId.current); usId.current = us.id; claimed.add(us.id); }
    const a = Number(drv ? states[drv.id]?.a ?? 0 : 0), b = Number(drv ? states[drv.id]?.b ?? 0 : 0);
    const next = stepRobot(pose.current, a, b, dt);
    pose.current = { x: next.x, z: next.z, h: next.h };
    if (!next.bumped) { spinL.current -= a * V_MAX * dt / 0.6; spinR.current -= b * V_MAX * dt / 0.6; }
    const cm = sonarCm(next.x, next.z, next.h);
    if (robot.current) {
      robot.current.position.set(next.x, 0.1, next.z);
      robot.current.rotation.y = -next.h;
    }
    const len = Math.min(cm, 400) / SCALE;
    beam.current?.scale.set(Math.min(len, 10), Math.min(len, 10) * SPREAD, Math.min(len, 10) * SPREAD);
    if (label.current) label.current.textContent = `Sensor ${cm >= 400 ? '> 400' : cm} cm`;
    t.current += dt;
    if (t.current >= 0.1 && us) { t.current = 0; writeInput(us.id, 'distance', cm); }
  });
  return (
    <group>
      <Box p={[0, 0.05, 0]} s={[AW * 2 + 0.8, 0.1, AD * 2 + 0.8]} m={floor} round={0.2} />
      {WALLS.map((w, i) => <Box key={`w${i}`} p={[w.x, 0.5, w.z]} s={[w.w, 0.8, w.d]} m={wall} round={0.1} />)}
      {OBSTACLES.map((o, i) => <Box key={`o${i}`} p={[o.x, 0.9, o.z]} s={[o.w, 1.6, o.d]} m={i === 0 ? accent : wall} round={0.08} />)}
      <group ref={robot}>
        {/* Robot menghadap +x: pelat akrilik, 2 motor kuning + roda, roda kastor, HC-SR04 mini di depan */}
        <Box p={[0, 0.75, 0]} s={[3.2, 0.12, 2.2]} m={acrylic} round={0.3} />
        <Box p={[0.2, 1.05, 0]} s={[1.3, 0.45, 0.8]} m={M.darkPlastic} round={0.2} />
        <Wheel z={1.3} spin={spinL} />
        <Wheel z={-1.3} spin={spinR} />
        <Cyl p={[1.2, 0.3, 0]} r={0.28} h={0.25} m={M.metal} />
        <Box p={[1.55, 1.1, 0]} s={[0.12, 0.55, 1.4]} m={M.bluePcb} round={0} />
        {[-0.38, 0.38].map((z) => <Cyl key={z} p={[1.68, 1.1, z]} r={0.22} h={0.2} m={M.metal} rot={[0, 0, Math.PI / 2]} />)}
        <mesh ref={beam} geometry={coneGeo} material={beamMat} position={[NOSE, 1.1, 0]} userData={{ noOutline: true }} raycast={() => null} />
        <Html position={[0, 2.4, 0]} center pointerEvents="none" zIndexRange={[9, 0]}>
          <span ref={label} className="whitespace-nowrap rounded-sm bg-foreground px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-background shadow" />
        </Html>
      </group>
      <Html position={[-AW + 2, 0.6, AD + 1]} center pointerEvents="none" zIndexRange={[8, 0]}>
        <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{String(props.label ?? 'Arena · skala 1:5')}</span>
      </Html>
    </group>
  );
}

const arena: PartDef = {
  type: 'arena',
  name: 'Arena Robot',
  category: 'prop',
  description: 'Robot mobil miniatur (skala 1:5) yang benar-benar berjalan: motor kiri/kanan mengikuti driver L298N, sensor di hidungnya mengisi jarak HC-SR04. Jarak dalam cm nyata.',
  keywords: ['robot', 'arena', 'mobil robot', 'penghindar', 'l298n', 'skenario'],
  pins: [],
  size: [AW * 2 + 0.8, 1.8, AD * 2 + 0.8],
  defaultProps: {},
  Model,
};

export default arena;
