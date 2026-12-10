import * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Glow, Lead, M, anyWired, hasPower, isGround, powerCheck } from './shared';

const ldrFace = new THREE.MeshStandardMaterial({ color: '#e0773a', roughness: 0.35 });
const squiggle = new THREE.MeshStandardMaterial({ color: '#7a3b12', roughness: 0.6 });

function Model({ props, state }: ModelProps) {
  const light = Number(props.light) / 100;
  return (
    <group>
      <Box p={[0, 0.25, 0]} s={[3.0, 0.14, 1.4]} m={M.bluePcb} />
      {/* Kepala LDR */}
      <Cyl p={[-1.05, 0.55, 0]} r={0.27} h={0.12} m={ldrFace} />
      {[-0.12, -0.04, 0.04, 0.12].map((z) => <Box key={z} p={[-1.05, 0.615, z]} s={[0.34, 0.01, 0.025]} m={squiggle} />)}
      <Lead a={[-0.95, 0.5, 0]} b={[-0.95, 0.3, 0]} />
      <Lead a={[-1.15, 0.5, 0]} b={[-1.15, 0.3, 0]} />
      {/* Komparator + trimpot + LED daya */}
      <Box p={[0.1, 0.4, 0.2]} s={[0.5, 0.16, 0.4]} m={M.black} />
      <Box p={[0.1, 0.45, -0.35]} s={[0.4, 0.3, 0.4]} m={M.terminal} />
      <Box p={[0.75, 0.36, -0.45]} s={[0.12, 0.08, 0.1]} m={M.white} />
      <Glow color="#ff3030" intensity={state.ok ? 0.5 : 0} size={0.6} position={[0.75, 0.45, -0.45]} />
      <Box p={[1.2, 0.5, 0]} s={[0.25, 0.4, 0.8]} m={M.black} />
      {[-0.254, 0, 0.254].map((z) => <Lead key={z} a={[1.2, 0.5, z]} b={[1.5, 0.12, z]} r={0.035} />)}
      {/* Indikator tingkat cahaya di atas modul */}
      <Glow color="#fff3b0" intensity={light * 0.6} size={1.4} position={[-1.05, 1.1, 0]} />
    </group>
  );
}

const ldr: PartDef = {
  type: 'ldr',
  name: 'Modul LDR',
  category: 'sensor',
  description: 'Sensor cahaya. Makin terang, makin besar nilai analogRead (0–4095).',
  keywords: ['cahaya', 'light', 'sensor', 'fotoresistor'],
  pins: [
    { id: 'VCC', label: 'VCC', role: 'power', desc: 'Ke 3V3 agar nilai pas dengan pin ESP32.', pos: [1.5, 0.12, -0.254] },
    { id: 'GND', label: 'GND', role: 'gnd', desc: 'Ke GND.', pos: [1.5, 0.12, 0] },
    { id: 'AO', label: 'AO', role: 'analog', desc: 'Keluaran analog: ke GPIO 32–39 (misal D34).', pos: [1.5, 0.12, 0.254] },
  ],
  size: [3.4, 0.9, 1.5],
  defaultProps: { light: 70 },
  controls: [{ key: 'light', label: 'Tingkat cahaya', kind: 'slider', min: 0, max: 100, step: 1, unit: '%' }],
  drivers: (c) => {
    const V = c.net('VCC'), N = c.net('GND');
    if (!hasPower(V) || !isGround(N)) return [];
    return [{ pin: 'AO', v: V!.v! * (Number(c.props.light) / 100), ohms: 1000 }];
  },
  evaluate: (c) => {
    const light = Number(c.props.light);
    if (!anyWired(c, ['VCC', 'GND', 'AO'])) return { state: { light, ok: false } };
    const power = powerCheck(c, 'VCC', 'GND', 'Sensor cahaya');
    return { state: { light, ok: power.ok }, diagnostics: power.diag ? [power.diag] : [], active: power.ok };
  },
  Model,
};

export default ldr;
