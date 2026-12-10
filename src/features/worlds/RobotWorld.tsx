import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraPreset, Wheel, useSensorWriter, useWorldLink, type CamMode } from './common';
import { useWorldUi } from './store';

// Skala: 1 satuan = 10 cm. Arena 4 m × 3 m.
import { AW, AD } from './robotPhysics';
const W = 1.4; // jarak antar roda
const VMAX = 3.5;
const PRESETS: [number, number, number][] = [[0, 26, 22], [0, 38, 0.1], [0, 26, 22]];

import { OBSTACLES, WALLS, collides, rayDistance } from './robotPhysics';

const wallMat = new THREE.MeshStandardMaterial({ color: '#c9ccd6', roughness: 0.8 });
const obsMats = ['#e8913a', '#4f8be8', '#e85d75', '#3fb37f', '#a46be8'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));

function Robot({ spinL, spinR, bump }: { spinL: React.MutableRefObject<number>; spinR: React.MutableRefObject<number>; bump: React.MutableRefObject<number> }) {
  const flash = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => { if (flash.current) flash.current.emissiveIntensity = bump.current * 3; });
  return (
    <group>
      <mesh position={[0, 0.55, 0]} castShadow><roundedBoxGeometry args={[2.0, 0.15, 1.3, 4, 0.027]} /><meshStandardMaterial color="#b3262b" roughness={0.5} /></mesh>
      <mesh position={[0.1, 0.72, 0]} castShadow><roundedBoxGeometry args={[0.7, 0.18, 0.55, 4, 0.032]} /><meshStandardMaterial color="#0f7d86" /></mesh>
      <mesh position={[-0.55, 0.78, 0]} castShadow><roundedBoxGeometry args={[0.6, 0.3, 0.9, 4, 0.054]} /><meshStandardMaterial color="#222" /></mesh>
      {/* Sensor ultrasonik di depan */}
      <group position={[1.02, 0.75, 0]}>
        <mesh><roundedBoxGeometry args={[0.05, 0.22, 0.5, 4, 0.009]} /><meshStandardMaterial color="#1d4fa3" /></mesh>
        <mesh position={[0.08, 0, 0.13]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.08, 0.08, 0.12, 14]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.3} /></mesh>
        <mesh position={[0.08, 0, -0.13]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.08, 0.08, 0.12, 14]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.3} /></mesh>
      </group>
      <mesh position={[0, 0.66, 0]}><roundedBoxGeometry args={[2.04, 0.04, 1.34, 4, 0.007]} /><meshStandardMaterial ref={flash} color="#b3262b" emissive="#ff4444" emissiveIntensity={0} transparent opacity={0.4} /></mesh>
      <Wheel position={[0.45, 0.33, 0.8]} r={0.33} w={0.2} spin={spinR} />
      <Wheel position={[0.45, 0.33, -0.8]} r={0.33} w={0.2} spin={spinL} />
      <mesh position={[-0.75, 0.12, 0]}><sphereGeometry args={[0.12, 12, 8]} /><meshStandardMaterial color="#888" metalness={0.8} /></mesh>
    </group>
  );
}

function FollowCam({ target, enabled }: { target: React.RefObject<THREE.Group>; enabled: boolean }) {
  const { camera, controls } = useThree();
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (!enabled || !target.current) return;
    const g = target.current;
    const back = new THREE.Vector3(-6, 4.5, 0).applyQuaternion(g.quaternion).add(g.position);
    camera.position.lerp(back, Math.min(1, dt * 3));
    tmp.copy(g.position).setY(0.8);
    const c = controls as unknown as { target: THREE.Vector3; update(): void } | null;
    if (c) { c.target.lerp(tmp, Math.min(1, dt * 5)); c.update(); } else camera.lookAt(tmp);
  });
  return null;
}

export function RobotWorld({ cam }: { cam: CamMode }) {
  const link = useWorldLink();
  const write = useSensorWriter();
  const g = useRef<THREE.Group>(null);
  const pose = useRef({ x: -14, z: -10, th: 0.5 });
  const spinL = useRef(0), spinR = useRef(0), bump = useRef(0);
  const ray = useRef<THREE.Mesh>(null);
  const lastReset = useRef(useWorldUi.getState().resetTick);
  const drv = link.first('l298n');
  const us = link.first('ultrasonic');
  const a = drv ? Number(link.states[drv.id]?.a ?? 0) : 0;
  const b = drv ? Number(link.states[drv.id]?.b ?? 0) : 0;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1) * Math.min(2, link.speed);
    const p = pose.current;
    const ui = useWorldUi.getState();
    if (ui.resetTick !== lastReset.current) { lastReset.current = ui.resetTick; Object.assign(p, { x: -14, z: -10, th: 0.5 }); }
    const vl = a * VMAX, vr = b * VMAX;
    const v = (vl + vr) / 2;
    const th = p.th + ((vl - vr) / W) * dt;
    const nx = p.x + Math.cos(th) * v * dt;
    const nz = p.z + Math.sin(th) * v * dt;
    p.th = th;
    if (!collides(nx, nz)) { p.x = nx; p.z = nz; } else bump.current = 1;
    bump.current = Math.max(0, bump.current - dt * 2);
    spinL.current -= (vl * dt) / 0.33;
    spinR.current -= (vr * dt) / 0.33;
    if (g.current) { g.current.position.set(p.x, 0, p.z); g.current.rotation.y = -p.th; }

    const fx = Math.cos(p.th), fz = Math.sin(p.th);
    // HC-SR04 punya sudut pancar ±15°, jadi ambil jarak terdekat dari beberapa sinar.
    const dist = Math.min(...[-0.26, -0.13, 0, 0.13, 0.26].map((da) => rayDistance(p.x + fx * 1.1, p.z + fz * 1.1, Math.cos(p.th + da), Math.sin(p.th + da))));
    const cm = Math.round(THREE.MathUtils.clamp(dist * 10, 2, 400));
    write(rawDt, us?.id, 'distance', cm);
    if (ray.current) {
      const len = Math.min(dist, 40);
      ray.current.scale.set(1, len, 1);
      ray.current.position.set(1.1 + len / 2, 0.75, 0);
    }
    useWorldUi.setState({ readout: `Jarak depan: ${cm >= 400 ? '>400' : cm} cm · Motor kiri ${Math.round(a * 100)}% · kanan ${Math.round(b * 100)}%${bump.current > 0.5 ? ' · 💥 Tabrakan!' : ''}` });
  });

  return (
    <group>
      <CameraPreset mode={cam} presets={PRESETS} />
      <FollowCam target={g} enabled={cam === 2} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[AW * 2, AD * 2]} /><meshStandardMaterial color="#dfe3ea" roughness={0.9} /></mesh>
      <gridHelper args={[AW * 2, 20, '#b8bfcc', '#cdd2dc']} position={[0, 0.01, 0]} scale={[1, 1, AD / AW]} />
      {WALLS.map((w, i) => (
        <mesh key={`w${i}`} material={wallMat} position={[w.x, 0.6, w.z]} castShadow receiveShadow><roundedBoxGeometry args={[w.w, 1.2, w.d, 4, Math.min(w.w, 1.2, w.d) * 0.15]} /></mesh>
      ))}
      {OBSTACLES.map((o, i) => (
        <mesh key={`o${i}`} material={obsMats[i % obsMats.length]} position={[o.x, 0.9, o.z]} castShadow receiveShadow><roundedBoxGeometry args={[o.w, 1.8, o.d, 4, Math.min(o.w, o.d) * 0.12]} /></mesh>
      ))}
      <group ref={g}>
        <Robot spinL={spinL} spinR={spinR} bump={bump} />
        <mesh ref={ray} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 1, 6]} />
          <meshBasicMaterial color="#5b9bff" transparent opacity={us && link.states[us.id]?.ok ? 0.6 : 0} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
