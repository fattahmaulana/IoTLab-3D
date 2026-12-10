import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Car, CameraPreset, Lamp, useWorldLink, type CamMode } from './common';
import { useWorldUi } from './store';

// Skala: 1 satuan = 1 m.
const PRESETS: [number, number, number][] = [[-13, 9, 10], [0.1, 34, 0.1], [-14, 2.2, 5.5]];
const STOP_X = -5.5;
const CAR_LEN = 4.2;
const COLORS = ['#e85d2a', '#2f6fd6', '#f2c230', '#3fb37f'];
const START = -40, END = 40;

const asphalt = new THREE.MeshStandardMaterial({ color: '#3d4048', roughness: 0.9 });
const paint = new THREE.MeshStandardMaterial({ color: '#f2f2f2' });

function Roads() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[120, 120]} /><meshStandardMaterial color="#7fae5a" roughness={1} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} material={asphalt} receiveShadow><planeGeometry args={[100, 8]} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[0, 0.011, 0]} material={asphalt} receiveShadow><planeGeometry args={[100, 8]} /></mesh>
      {Array.from({ length: 16 }, (_, i) => -48 + i * 6).filter((x) => Math.abs(x) > 5).map((x) => (
        <group key={x}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.02, 0]} material={paint}><planeGeometry args={[2.5, 0.15]} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, x]} material={paint}><planeGeometry args={[0.15, 2.5]} /></mesh>
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[STOP_X + 0.3, 0.02, 2]} material={paint}><planeGeometry args={[0.4, 4]} /></mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-4.5 + 0, 0.021, -3.3 + i * 1.3]} material={paint}><planeGeometry args={[1.5, 0.6]} /></mesh>
      ))}
      {[[-18, -18], [18, -18], [-18, 18], [18, 18]].map(([x, z], i) => (
        <mesh key={i} position={[x, (5 + i) / 2, z]} castShadow receiveShadow><roundedBoxGeometry args={[10, 5 + i, 10, 4, 0.6]} /><meshStandardMaterial color={['#d9cbb8', '#b8c6d9', '#d9b8c0', '#c4d9b8'][i]} /></mesh>
      ))}
    </group>
  );
}

function Pole({ red, yellow, green }: { red: number; yellow: number; green: number }) {
  return (
    <group position={[STOP_X, 0, 4.8]}>
      <mesh position={[0, 2, 0]} castShadow><cylinderGeometry args={[0.1, 0.12, 4, 12]} /><meshStandardMaterial color="#555b66" metalness={0.6} roughness={0.4} /></mesh>
      <mesh position={[0, 4.4, 0]} castShadow><roundedBoxGeometry args={[0.55, 1.6, 0.5, 4, 0.09]} /><meshStandardMaterial color="#1f2125" /></mesh>
      <Lamp color="#ff2a1a" level={red} position={[-0.27, 4.9, 0]} radius={0.17} intensity={6} />
      <Lamp color="#ffc21a" level={yellow} position={[-0.27, 4.4, 0]} radius={0.17} intensity={6} />
      <Lamp color="#2bff5a" level={green} position={[-0.27, 3.9, 0]} radius={0.17} intensity={6} />
    </group>
  );
}

export function TrafficWorld({ cam }: { cam: CamMode }) {
  const link = useWorldLink();
  const red = link.ledByColor('red');
  const yellow = link.ledByColor('yellow');
  const green = link.ledByColor('green');
  const cars = useRef<(THREE.Group | null)[]>([]);
  const xs = useRef([-12, -22, -32]);
  const spins = [useRef(0), useRef(0), useRef(0)];
  const lastReset = useRef(useWorldUi.getState().resetTick);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05) * Math.min(2, link.speed);
    const ui = useWorldUi.getState();
    if (ui.resetTick !== lastReset.current) { lastReset.current = ui.resetTick; xs.current = [-12, -22, -32]; }
    // Berhenti jika merah/kuning (atau tidak ada lampu menyala) dan belum melewati garis.
    const mustStop = !(green > 0.05);
    const order = xs.current.map((x, i) => ({ x, i })).sort((a, b) => b.x - a.x);
    order.forEach(({ i }, k) => {
      const x = xs.current[i];
      let next = x + dt * 7;
      const front = x + CAR_LEN / 2;
      if (mustStop && front <= STOP_X && next + CAR_LEN / 2 > STOP_X) next = STOP_X - CAR_LEN / 2;
      if (k > 0) {
        const ahead = xs.current[order[k - 1].i];
        if (ahead > x) next = Math.min(next, ahead - CAR_LEN - 1.2);
      }
      next = Math.max(x, next);
      spins[i].current -= (next - x) / 0.38;
      xs.current[i] = next > END ? START - k * 2 : next;
      const g = cars.current[i];
      if (g) g.position.x = xs.current[i];
    });
    const state = red > 0.05 ? 'MERAH: mobil berhenti' : yellow > 0.05 ? 'KUNING: bersiap berhenti' : green > 0.05 ? 'HIJAU: mobil jalan' : 'Semua lampu mati';
    useWorldUi.setState({ readout: `Lampu: ${state}` });
  });

  return (
    <group>
      <CameraPreset mode={cam} presets={PRESETS} />
      <Roads />
      <Pole red={red} yellow={yellow} green={green} />
      {xs.current.map((x, i) => (
        <group key={i} ref={(el) => (cars.current[i] = el)} position={[x, 0, 2]}>
          <Car color={COLORS[i]} spin={spins[i]} />
        </group>
      ))}
    </group>
  );
}
