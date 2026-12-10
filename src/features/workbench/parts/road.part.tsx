import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box } from './shared';
import { Car, sceneLink, useObstacle } from './scene';

/**
 * Jalan dengan mobil mainan yang terus lewat (pengganti Dunia 3D).
 * Mode "palang": berhenti di garis selama palang servo tertutup. Mode "lampu": berhenti saat LED merah/kuning menyala.
 */
const L = 16;
const ROAD_W = 3.2;
const CAR_S = 0.75;
const HALF = 2.1 * CAR_S;
const STOP_AT = -0.35 - HALF; // bagian depan mobil berhenti tepat sebelum garis henti (x = 0)

const asphalt = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.9 });
const paint = new THREE.MeshBasicMaterial({ color: '#f2f2f2' });

/** Lampu lalu lintas: berhenti bila ada LED merah/kuning yang menyala. */
export function redLight(comps: ReturnType<typeof sceneLink.comps>, states: ReturnType<typeof sceneLink.states>) {
  return comps.some((c) => c.type === 'led' && ['red', 'yellow'].includes(String(c.props.color ?? 'red')) && !!states[c.id]?.on);
}

function Model({ props }: ModelProps) {
  const car = useObstacle(HALF, 0.9 * CAR_S);
  const x = useRef(-L / 2);
  const spin = useRef(0);
  const gate = useRef(0);
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8572a', roughness: 0.35, metalness: 0.2 }), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const comps = sceneLink.comps();
    const states = sceneLink.states();
    // Palang dianggap terbuka mengikuti kecepatan putar servo (±150°/s), bukan seketika: mobil terlihat menunggu.
    const sv = comps.find((c) => c.type === 'servo' && c.props.arm === 'palang');
    const want = sv ? Number(states[sv.id]?.angle ?? 0) : 0;
    gate.current += THREE.MathUtils.clamp(want - gate.current, -150 * dt, 150 * dt);
    const stop = props.mode === 'lampu' ? redLight(comps, states) : !!sv && gate.current < 70;
    const prev = x.current;
    let next = prev + dt * 5;
    if (stop && prev <= STOP_AT + 0.001 && next > STOP_AT) next = STOP_AT;
    if (next > L / 2 + HALF) next = -L / 2 - HALF;
    x.current = next;
    spin.current -= (next - prev) / (0.38 * CAR_S);
    if (car.current) {
      car.current.position.x = next;
      // Muncul/hilang halus di ujung jalan.
      car.current.scale.setScalar(CAR_S * THREE.MathUtils.clamp((L / 2 + HALF - Math.abs(next)) / 1.2, 0.001, 1));
    }
  });
  return (
    <group>
      <Box p={[0, 0.05, 0]} s={[L, 0.1, ROAD_W]} m={asphalt} round={0.3} />
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, 0.102, sz * (ROAD_W / 2 - 0.22)]} rotation={[-Math.PI / 2, 0, 0]} material={paint} userData={{ noOutline: true }}>
          <planeGeometry args={[L - 0.4, 0.07]} />
        </mesh>
      ))}
      {/* Garis henti */}
      <mesh position={[0.1, 0.103, 0]} rotation={[-Math.PI / 2, 0, 0]} material={paint} userData={{ noOutline: true }}>
        <planeGeometry args={[0.2, ROAD_W - 0.5]} />
      </mesh>
      <group ref={car} scale={CAR_S}>
        <group position={[0, 0.1 / CAR_S, 0]}><Car body={body} spin={spin} /></group>
      </group>
    </group>
  );
}

const road: PartDef = {
  type: 'road',
  name: 'Jalan & Mobil',
  category: 'prop',
  description: 'Mobil mainan yang terus lewat. Berhenti di garis putih saat palang servo tertutup atau saat lampu merah/kuning menyala. Sensor ultrasonik di dekatnya bisa mendeteksinya.',
  keywords: ['mobil', 'jalan', 'car', 'road', 'skenario', 'palang', 'lalu lintas'],
  pins: [],
  size: [L, 1.4, ROAD_W],
  defaultProps: { mode: 'palang' },
  controls: [{
    key: 'mode', label: 'Mobil berhenti saat', kind: 'select',
    options: [{ value: 'palang', label: 'palang servo tertutup' }, { value: 'lampu', label: 'LED merah/kuning menyala' }],
  }],
  Model,
};

export default road;
