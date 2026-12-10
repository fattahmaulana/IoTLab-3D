import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Lead, M, anyWired, hasPower, isGround, powerCheck } from './shared';

function Model({ props }: ModelProps) {
  const knob = useRef<THREE.Group>(null);
  // Putaran knob 270° seperti potensiometer asli.
  const target = (-(Number(props.pct) / 100) * 270 + 135) * (Math.PI / 180);
  useFrame((_, dt) => {
    if (knob.current) knob.current.rotation.y += (target - knob.current.rotation.y) * Math.min(1, dt * 12);
  });
  return (
    <group>
      <Box p={[0, 0.35, 0]} s={[1.0, 0.5, 1.0]} m={M.terminal} />
      <Cyl p={[0, 0.7, 0]} r={0.3} h={0.2} m={M.metal} />
      <group ref={knob} position={[0, 1.0, 0]}>
        <Cyl p={[0, 0, 0]} r={0.42} h={0.42} m={M.darkPlastic} />
        <Box p={[0, 0.215, -0.22]} s={[0.07, 0.02, 0.36]} m={M.white} />
      </group>
      {[-0.5, 0, 0.5].map((x) => <Lead key={x} a={[x * 0.6, 0.12, 0.45]} b={[x, 0.12, 0.8]} r={0.04} />)}
    </group>
  );
}

const potentiometer: PartDef = {
  type: 'potentiometer',
  name: 'Potensiometer',
  category: 'input',
  description: 'Knob putar. Menghasilkan tegangan 0–3,3V yang dibaca analogRead sebagai 0–4095.',
  keywords: ['knob', 'pot', 'variabel', 'putar'],
  plugs: true,
  pins: [
    { id: 'VCC', label: 'VCC', role: 'power', desc: 'Ke 3V3.', pos: [-0.5, 0.12, 0.8] },
    { id: 'SIG', label: 'Sinyal', role: 'analog', desc: 'Kaki tengah: ke GPIO analog 32–39 (misal D34).', pos: [0, 0.12, 0.8] },
    { id: 'GND', label: 'GND', role: 'gnd', desc: 'Ke GND.', pos: [0.5, 0.12, 0.8] },
  ],
  size: [1.2, 1.3, 1.9],
  defaultProps: { pct: 50 },
  controls: [{ key: 'pct', label: 'Putaran knob', kind: 'slider', min: 0, max: 100, step: 1, unit: '%' }],
  drivers: (c) => {
    const V = c.net('VCC'), N = c.net('GND');
    if (!hasPower(V) || !isGround(N)) return [];
    return [{ pin: 'SIG', v: V!.v! * (Number(c.props.pct) / 100), ohms: 5000 }];
  },
  evaluate: (c) => {
    const pct = Number(c.props.pct);
    if (!anyWired(c, ['VCC', 'SIG', 'GND'])) return { state: { pct, ok: false } };
    const power = powerCheck(c, 'VCC', 'GND', 'Potensiometer');
    return { state: { pct, ok: power.ok }, diagnostics: power.diag ? [power.diag] : [], active: power.ok };
  },
  Model,
};

export default potentiometer;
