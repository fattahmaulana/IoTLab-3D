import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraPreset, Lamp, useSensorWriter, useWorldLink, type CamMode } from './common';
import { useWorldUi } from './store';

// Skala: 1 satuan = 1 m.
const PRESETS: [number, number, number][] = [[9, 9, 11], [0.1, 16, 0.1], [-2, 3.5, 7]];
const wall = new THREE.MeshStandardMaterial({ color: '#f0ebe3', roughness: 0.9 });
const floor = new THREE.MeshStandardMaterial({ color: '#b98b5e', roughness: 0.7 });
const glass = new THREE.MeshStandardMaterial({ color: '#a8cff0', transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2 });
const fabric = new THREE.MeshStandardMaterial({ color: '#5266c9', roughness: 0.95 });
const wood = new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.6 });
const bedMat = new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.9 });

type V3 = [number, number, number];
const B = ({ p, s, m }: { p: V3; s: V3; m: THREE.Material }) => (
  <mesh material={m} position={p} castShadow receiveShadow><roundedBoxGeometry args={[...s, 4, Math.min(...s) * 0.18]} /></mesh>
);

/** Dinding dengan lubang jendela, disusun dari balok. */
function WindowWall({ p, len, rotY = 0 }: { p: V3; len: number; rotY?: number }) {
  const H = 2.6, T = 0.15, WW = 1.4, WH = 1.1, SILL = 0.9;
  const side = (len - WW) / 2;
  return (
    <group position={p} rotation={[0, rotY, 0]}>
      <B p={[-(WW + side) / 2, H / 2, 0]} s={[side, H, T]} m={wall} />
      <B p={[(WW + side) / 2, H / 2, 0]} s={[side, H, T]} m={wall} />
      <B p={[0, SILL / 2, 0]} s={[WW, SILL, T]} m={wall} />
      <B p={[0, (H + SILL + WH) / 2, 0]} s={[WW, H - SILL - WH, T]} m={wall} />
      <mesh material={glass} position={[0, SILL + WH / 2, 0]}><boxGeometry args={[WW, WH, 0.03]} /></mesh>
    </group>
  );
}

function House({ lamp1, lamp2 }: { lamp1: number; lamp2: number }) {
  return (
    <group>
      <B p={[0, 0.05, 0]} s={[8.3, 0.1, 6.3]} m={floor} />
      <WindowWall p={[-2, 0, -3]} len={4} />
      <WindowWall p={[2, 0, -3]} len={4} />
      <WindowWall p={[-4, 0, 0]} len={6} rotY={Math.PI / 2} />
      <WindowWall p={[4, 0, 0]} len={6} rotY={Math.PI / 2} />
      {/* Dinding depan rendah agar isi rumah terlihat */}
      <B p={[0, 0.4, 3]} s={[8, 0.8, 0.15]} m={wall} />
      <B p={[0, 1.3, 0]} s={[0.15, 2.6, 6]} m={wall} />
      {/* Ruang tamu: sofa & meja */}
      <B p={[-2, 0.35, -2.2]} s={[2.4, 0.5, 0.9]} m={fabric} />
      <B p={[-2, 0.75, -2.6]} s={[2.4, 0.5, 0.2]} m={fabric} />
      <B p={[-2, 0.3, -0.7]} s={[1.4, 0.08, 0.8]} m={wood} />
      {/* Kamar: tempat tidur */}
      <B p={[2, 0.3, -1.6]} s={[1.6, 0.4, 2.2]} m={wood} />
      <B p={[2, 0.55, -1.5]} s={[1.5, 0.15, 2.0]} m={bedMat} />
      {/* Lampu gantung */}
      {[[-2, lamp1], [2, lamp2]].map(([x, lv]) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 2.45, 0]}><cylinderGeometry args={[0.01, 0.01, 0.3]} /><meshStandardMaterial color="#333" /></mesh>
          <mesh position={[0, 2.25, 0]}><coneGeometry args={[0.3, 0.25, 20, 1, true]} /><meshStandardMaterial color="#2b2b2b" side={THREE.DoubleSide} /></mesh>
          <Lamp color="#ffd58a" level={lv} position={[0, 2.15, 0]} radius={0.11} intensity={18} />
        </group>
      ))}
      {/* Sensor cahaya di atap */}
      <mesh position={[3.6, 2.7, -2.6]}><roundedBoxGeometry args={[0.3, 0.1, 0.2, 4, 0.018]} /><meshStandardMaterial color="#1d4fa3" /></mesh>
      <mesh position={[3.6, 2.78, -2.6]}><cylinderGeometry args={[0.05, 0.05, 0.04, 12]} /><meshStandardMaterial color="#e0773a" /></mesh>
    </group>
  );
}

function Sky({ night }: { night: number }) {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const day = useMemo(() => new THREE.Color('#8fc7ff'), []);
  const dusk = useMemo(() => new THREE.Color('#f29a5c'), []);
  const dark = useMemo(() => new THREE.Color('#0b1026'), []);
  useFrame(() => {
    const n = night / 100;
    const c = n < 0.5 ? day.clone().lerp(dusk, n * 2) : dusk.clone().lerp(dark, (n - 0.5) * 2);
    scene.background = c;
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.lerp(2.6, 0.02, n);
      sun.current.position.set(10 - n * 16, THREE.MathUtils.lerp(14, 2, n), 6);
    }
    if (hemi.current) hemi.current.intensity = THREE.MathUtils.lerp(0.9, 0.08, n);
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#445', 0.9]} />
      <directionalLight ref={sun} castShadow position={[10, 14, 6]} shadow-mapSize={[1024, 1024]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-0.0005} />
    </>
  );
}

export function HomeWorld({ cam }: { cam: CamMode }) {
  const link = useWorldLink();
  const write = useSensorWriter();
  const night = useWorldUi((s) => s.night);
  const ldr = link.first('ldr');
  const l1 = link.ledLevel(link.leds[0]);
  const l2 = link.leds[1] ? link.ledLevel(link.leds[1]) : l1;

  useFrame((_, dt) => {
    const light = Math.round(100 - night);
    write(dt, ldr?.id, 'light', light);
    useWorldUi.setState({ readout: `Cahaya luar: ${light}% · Lampu ruang tamu ${Math.round(l1 * 100)}% · kamar ${Math.round(l2 * 100)}%` });
  });

  return (
    <group>
      <CameraPreset mode={cam} presets={PRESETS} />
      <Sky night={night} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#6f9e4f" roughness={1} /></mesh>
      <House lamp1={l1} lamp2={l2} />
      {[[-7, -5], [7, -6], [-8, 4], [8, 5]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.8, 0]} castShadow><cylinderGeometry args={[0.15, 0.2, 1.6, 32]} /><meshStandardMaterial color="#7a5232" /></mesh>
          <mesh position={[0, 2.2, 0]} castShadow><icosahedronGeometry args={[1.1, 1]} /><meshStandardMaterial color="#3f8f3f" flatShading /></mesh>
        </group>
      ))}
    </group>
  );
}
