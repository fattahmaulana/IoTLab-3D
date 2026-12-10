import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Diagnostic, ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Lead, M, anyWired, powerCheck } from './shared';

const meshMat = new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: 0.9, metalness: 0.2 });
const PCB_Y = 1.45;

function Transducer({ x }: { x: number }) {
  return (
    <group position={[x, PCB_Y, -0.08]}>
      <Cyl p={[0, 0, -0.6]} r={0.8} h={1.1} m={M.metal} rot={[Math.PI / 2, 0, 0]} />
      <Cyl p={[0, 0, -1.16]} r={0.68} h={0.02} m={meshMat} rot={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

const waveGeo = new THREE.TorusGeometry(0.7, 0.04, 10, 64, Math.PI);
const WAVES = 3;

/** Gelombang suara yang bergerak menjauh dari sensor saat aktif. */
function Waves() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    g.current?.children.forEach((m, i) => {
      const t = (clock.elapsedTime * 0.8 + i / WAVES) % 1;
      m.position.z = -1.3 - t * 3;
      m.scale.setScalar(0.8 + t * 1.6);
      ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    });
  });
  return (
    <group ref={g} position={[0, PCB_Y, 0]}>
      {Array.from({ length: WAVES }, (_, i) => (
        <mesh key={i} geometry={waveGeo} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial color="#5ec8ff" transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Model({ state }: ModelProps) {
  return (
    <group>
      <Box p={[0, PCB_Y, 0]} s={[4.5, 2.0, 0.16]} m={M.bluePcb} />
      <Transducer x={-1.3} />
      <Transducer x={1.3} />
      <Box p={[0, PCB_Y + 0.75, -0.14]} s={[0.9, 0.3, 0.14]} m={M.metal} />
      <Box p={[0, PCB_Y - 0.1, 0.12]} s={[0.9, 0.5, 0.1]} m={M.black} />
      <Box p={[0, 0.42, 0]} s={[1.1, 0.25, 0.25]} m={M.black} />
      {[-0.381, -0.127, 0.127, 0.381].map((x) => <Lead key={x} a={[x, 0.45, 0]} b={[x, 0.12, 0]} r={0.035} />)}
      {state.ok ? <Waves /> : null}
    </group>
  );
}

const ultrasonic: PartDef = {
  type: 'ultrasonic',
  name: 'Ultrasonik HC-SR04',
  category: 'sensor',
  description: 'Mengukur jarak dengan gelombang suara (2–400 cm). Baca dengan ultrasonicCm(trig, echo).',
  keywords: ['jarak', 'sonar', 'hcsr04', 'distance'],
  pins: [
    { id: 'VCC', label: 'VCC', role: 'power', desc: 'Ke VIN (5V).', pos: [-0.381, 0.12, 0] },
    { id: 'TRIG', label: 'Trig', role: 'digital', desc: 'Pemicu: ESP32 mengirim "ping" lewat pin ini.', pos: [-0.127, 0.12, 0] },
    { id: 'ECHO', label: 'Echo', role: 'digital', desc: 'Gema: sensor membalas lewat pin ini. Lamanya = jarak.', pos: [0.127, 0.12, 0] },
    { id: 'GND', label: 'GND', role: 'gnd', desc: 'Ke GND.', pos: [0.381, 0.12, 0] },
  ],
  size: [4.6, 2.6, 2.6],
  defaultProps: { distance: 100 },
  controls: [{ key: 'distance', label: 'Jarak benda', kind: 'slider', min: 2, max: 400, step: 1, unit: 'cm' }],
  evaluate: (c) => {
    const distance = Math.min(400, Math.max(2, Number(c.props.distance)));
    if (!anyWired(c, ['VCC', 'TRIG', 'ECHO', 'GND'])) return { state: { distance, ok: false } };
    const power = powerCheck(c, 'VCC', 'GND', 'Sensor ultrasonik');
    const trig = c.mcuPins('TRIG')[0];
    const echo = c.mcuPins('ECHO')[0];
    const diagnostics: Diagnostic[] = [];
    if (!power.ok) diagnostics.push(power.diag!);
    else if (trig === undefined || echo === undefined) {
      diagnostics.push({
        id: `us:${c.id}`, level: 'warning', compId: c.id,
        title: `${c.label}: Trig/Echo belum lengkap`,
        message: `Pin ${[trig === undefined && 'Trig', echo === undefined && 'Echo'].filter(Boolean).join(' dan ')} belum tersambung ke GPIO ESP32.`,
        tip: 'Sambungkan Trig dan Echo ke dua pin digital berbeda, lalu pakai ultrasonicCm(trig, echo) di kode.',
      });
    }
    const ok = power.ok && trig !== undefined && echo !== undefined;
    return { state: { distance, ok, ultrasonic: ok ? { [`${trig}:${echo}`]: distance } : undefined }, diagnostics, active: ok };
  },
  Model,
};

export default ultrasonic;
