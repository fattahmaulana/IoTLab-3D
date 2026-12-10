import { worldRig } from '@/features/workbench/CameraRig';
import { useEffect, useMemo, useRef, useState } from 'react';
import { extend, useFrame, useThree, type Object3DNode } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import type { PlacedComponent } from '@/features/simulation/types';

export type CamMode = 0 | 1 | 2;

// <roundedBoxGeometry args={[w, h, d, segmen, radius]} />: kotak bersudut membulat untuk semua bangunan dunia.
extend({ RoundedBoxGeometry });
declare module '@react-three/fiber' {
  interface ThreeElements {
    roundedBoxGeometry: Object3DNode<RoundedBoxGeometry, typeof RoundedBoxGeometry>;
  }
}

/** Menghubungkan dunia 3D dengan rangkaian siswa: membaca keadaan komponen, menulis nilai sensor. */
export function useWorldLink() {
  const comps = useProjectStore((s) => s.project.components);
  const states = useSimStore((s) => s.result.states);
  const speed = useSimStore((s) => s.speed);
  const running = useSimStore((s) => s.status === 'running');
  return useMemo(() => {
    const first = (type: string) => comps.find((c) => c.type === type);
    const leds = comps.filter((c) => c.type === 'led');
    const ledLevel = (c?: PlacedComponent) => (c ? Number(states[c.id]?.brightness ?? 0) : 0);
    const ledByColor = (color: string) => Math.max(0, ...leds.filter((c) => (c.props.color ?? 'red') === color).map(ledLevel));
    return { comps, states, first, leds, ledLevel, ledByColor, speed, running };
  }, [comps, states, speed, running]);
}

/** Menulis nilai sensor ke simulasi maksimal 10x per detik dan hanya bila berubah. */
export function useSensorWriter() {
  const last = useRef<Record<string, number>>({});
  const t = useRef(0);
  const touched = useRef(new Set<string>());
  useEffect(() => () => useSimStore.getState().clearInputs([...touched.current]), []);
  return (dt: number, id: string | undefined, key: string, value: number, minDelta = 1) => {
    if (!id) return;
    t.current += dt;
    const k = `${id}.${key}`;
    if (t.current < 0.1 && last.current[k] !== undefined) return;
    if (last.current[k] !== undefined && Math.abs(last.current[k] - value) < minDelta) return;
    t.current = 0;
    last.current[k] = value;
    touched.current.add(id);
    useSimStore.getState().setInput(id, { [key]: value });
  };
}

/** Preset kamera → rig isometrik: arah pandang (diputar ke kelipatan 90° terdekat) dan zoom dari jarak preset. */
export function CameraPreset({ mode, presets }: { mode: CamMode; presets: [number, number, number][] }) {
  const size = useThree((s) => s.size);
  const [home, setHome] = useState(0);
  useEffect(() => {
    const h = () => setHome((n) => n + 1);
    window.addEventListener('iotlab:world-home', h);
    return () => window.removeEventListener('iotlab:world-home', h);
  }, []);
  useEffect(() => {
    const [x, y, z] = presets[mode % presets.length];
    const quarter = Math.round((Math.atan2(x, z) - Math.PI / 4) / (Math.PI / 2));
    worldRig.az = Math.PI / 4 + quarter * (Math.PI / 2);
    worldRig.target.set(0, 0, 0);
    worldRig.zoom = Math.min(size.width, size.height * 1.4) / (Math.hypot(x, y, z) * 0.75);
    worldRig.cur.zoom = worldRig.zoom * 0.75; // efek zoom masuk saat berganti kamera/skenario
  }, [mode, presets, size, home]);
  return null;
}

const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 40);
const tire = new THREE.MeshStandardMaterial({ color: '#1c1c1f', roughness: 0.9 });
const rim = new THREE.MeshStandardMaterial({ color: '#c8ccd4', metalness: 0.9, roughness: 0.3 });
const glass = new THREE.MeshStandardMaterial({ color: '#9fc4e8', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.75 });
const lightMat = new THREE.MeshStandardMaterial({ color: '#fff8d6', emissive: '#ffe9a6', emissiveIntensity: 1.5, toneMapped: false });
const tailMat = new THREE.MeshStandardMaterial({ color: '#a11', emissive: '#f22', emissiveIntensity: 0.8 });

export function Wheel({ position, r, w, spin }: { position: [number, number, number]; r: number; w: number; spin?: React.MutableRefObject<number> }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current && spin) ref.current.rotation.y = spin.current; });
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      <group ref={ref}>
        <mesh geometry={wheelGeo} material={tire} scale={[r, w, r]} castShadow />
        <mesh geometry={wheelGeo} material={rim} scale={[r * 0.55, w * 1.02, r * 0.55]} />
        <mesh material={rim} position={[r * 0.3, 0, 0]} scale={[r * 0.25, w * 1.04, r * 0.12]}><boxGeometry /></mesh>
      </group>
    </group>
  );
}

/** Mobil prosedural (menghadap +x). Panjang ±4.2 satuan pada skala 1. */
export function Car({ color = '#2f6fd6', scale = 1, spin }: { color?: string; scale?: number; spin?: React.MutableRefObject<number> }) {
  const body = useMemo(() => new THREE.MeshPhysicalMaterial({ color, metalness: 0.4, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }), [color]);
  useEffect(() => () => body.dispose(), [body]);
  return (
    <group scale={scale}>
      <mesh material={body} position={[0, 0.62, 0]} castShadow><roundedBoxGeometry args={[4.2, 0.62, 1.8, 4, 0.112]} /></mesh>
      <mesh material={body} position={[-0.25, 1.15, 0]} castShadow><roundedBoxGeometry args={[2.2, 0.55, 1.6, 4, 0.099]} /></mesh>
      <mesh material={glass} position={[-0.25, 1.15, 0]}><roundedBoxGeometry args={[2.25, 0.45, 1.62, 4, 0.081]} /></mesh>
      <mesh material={lightMat} position={[2.11, 0.68, 0.6]}><roundedBoxGeometry args={[0.04, 0.16, 0.36, 4, 0.007]} /></mesh>
      <mesh material={lightMat} position={[2.11, 0.68, -0.6]}><roundedBoxGeometry args={[0.04, 0.16, 0.36, 4, 0.007]} /></mesh>
      <mesh material={tailMat} position={[-2.11, 0.7, 0.62]}><roundedBoxGeometry args={[0.04, 0.14, 0.3, 4, 0.007]} /></mesh>
      <mesh material={tailMat} position={[-2.11, 0.7, -0.62]}><roundedBoxGeometry args={[0.04, 0.14, 0.3, 4, 0.007]} /></mesh>
      {[[1.35, 0.92], [1.35, -0.92], [-1.35, 0.92], [-1.35, -0.92]].map(([x, z], i) => (
        <Wheel key={i} position={[x, 0.38, z]} r={0.38} w={0.26} spin={spin} />
      ))}
    </group>
  );
}

/** Lampu bulat yang menyala sesuai kecerahan LED, plus cahaya titik. */
export function Lamp({ color, level, position, radius = 0.25, light = true, intensity = 4 }: { color: string; level: number; position: [number, number, number]; radius?: number; light?: boolean; intensity?: number }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#333', roughness: 0.3 }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  mat.color.set(level > 0.02 ? color : '#2a2a2e');
  mat.emissive.set(color);
  mat.emissiveIntensity = level * 4;
  mat.toneMapped = level < 0.02;
  return (
    <group position={position}>
      <mesh material={mat}><sphereGeometry args={[radius, 32, 24]} /></mesh>
      {light && <pointLight color={color} intensity={level * intensity} distance={radius * 30} decay={2} />}
    </group>
  );
}

/** Memasang aksi screenshot dari canvas dunia (window event agar tombol di luar Canvas bisa memicunya). */
export function ScreenshotBridge({ name }: { name: string }) {
  const { gl } = useThree();
  useEffect(() => {
    const shot = () => {
      const a = document.createElement('a');
      a.href = gl.domElement.toDataURL('image/png');
      a.download = `iotlab-${name}-${Date.now()}.png`;
      a.click();
    };
    window.addEventListener('iotlab:screenshot', shot);
    return () => window.removeEventListener('iotlab:screenshot', shot);
  }, [gl, name]);
  return null;
}
