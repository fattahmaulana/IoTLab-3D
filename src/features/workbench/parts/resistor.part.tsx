import * as THREE from 'three';
import type { PartDef } from '@/features/simulation/types';
import { Lead, M } from './shared';

const BAND_HEX = ['#111111', '#7a4a1f', '#d12a2a', '#f07c1a', '#f4d21a', '#2e9e3a', '#2a5bd1', '#7d3bc2', '#8a8a8a', '#f5f5f5'];
const BAND_NAME = ['hitam', 'cokelat', 'merah', 'oranye', 'kuning', 'hijau', 'biru', 'ungu', 'abu-abu', 'putih'];

/** Pita warna 4-band: digit 1, digit 2, pengali, toleransi (emas 5%). */
export function resistorBands(ohms: number): { hex: string[]; names: string[] } {
  const exp = Math.max(0, Math.floor(Math.log10(ohms)) - 1);
  const sig = Math.round(ohms / 10 ** exp);
  const d = [Math.floor(sig / 10) % 10, sig % 10, exp];
  return { hex: [...d.map((i) => BAND_HEX[i]), '#c9a227'], names: [...d.map((i) => BAND_NAME[i]), 'emas'] };
}

export const formatOhms = (o: number) => (o >= 1000 ? `${o / 1000}kΩ` : `${o}Ω`);

const bodyGeo = new THREE.CapsuleGeometry(0.12, 0.42, 10, 28);
const bandGeo = new THREE.CylinderGeometry(0.128, 0.128, 0.05, 36);
const bandMats = new Map<string, THREE.Material>();
const bandMat = (hex: string) => {
  if (!bandMats.has(hex)) bandMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, metalness: hex === '#c9a227' ? 0.6 : 0 }));
  return bandMats.get(hex)!;
};
const Y = 0.32;

function Model({ props }: { props: Record<string, unknown> }) {
  const { hex } = resistorBands(Number(props.ohms));
  return (
    <group>
      <mesh geometry={bodyGeo} material={M.beige} rotation={[0, 0, Math.PI / 2]} position={[0, Y, 0]} castShadow />
      {hex.map((h, i) => (
        <mesh key={i} geometry={bandGeo} material={bandMat(h)} rotation={[0, 0, Math.PI / 2]} position={[-0.2 + i * 0.12 + (i === 3 ? 0.06 : 0), Y, 0]} />
      ))}
      <Lead a={[-0.33, Y, 0]} b={[-0.55, Y, 0]} />
      <Lead a={[-0.55, Y, 0]} b={[-0.9, 0.12, 0]} />
      <Lead a={[0.33, Y, 0]} b={[0.55, Y, 0]} />
      <Lead a={[0.55, Y, 0]} b={[0.9, 0.12, 0]} />
    </group>
  );
}

const resistor: PartDef = {
  type: 'resistor',
  name: 'Resistor',
  category: 'passive',
  description: 'Penghambat arus. Melindungi LED agar tidak terbakar. Pita warna menunjukkan nilainya.',
  keywords: ['hambatan', 'ohm', 'pull-down', 'pull-up'],
  plugs: true,
  pins: [
    { id: '1', label: 'Kaki 1', role: 'passive', desc: 'Resistor tidak punya arah, kaki mana saja boleh.', pos: [-0.9, 0.12, 0] },
    { id: '2', label: 'Kaki 2', role: 'passive', desc: 'Resistor tidak punya arah, kaki mana saja boleh.', pos: [0.9, 0.12, 0] },
  ],
  size: [1.9, 0.6, 0.4],
  defaultProps: { ohms: 220 },
  controls: [
    { key: 'ohms', label: 'Nilai hambatan', kind: 'select', options: [220, 330, 1000, 10000].map((v) => ({ value: v, label: formatOhms(v) })) },
  ],
  links: (c) => [{ a: '1', b: '2', ohms: Number(c.props.ohms) || 220 }],
  evaluate: (c) => ({ state: { ohms: Number(c.props.ohms) } }),
  Model,
};

export default resistor;
