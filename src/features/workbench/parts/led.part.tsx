import { useMemo } from 'react';
import * as THREE from 'three';
import type { PartDef } from '@/features/simulation/types';
import { Glow, Lead } from './shared';

export const LED_COLORS: Record<string, { hex: string; glow: string; vf: number; label: string }> = {
  red: { hex: '#ff3b30', glow: '#ff2a1a', vf: 1.8, label: 'Merah' },
  green: { hex: '#30d158', glow: '#2bff5a', vf: 2.1, label: 'Hijau' },
  yellow: { hex: '#ffcc00', glow: '#ffd21a', vf: 2.0, label: 'Kuning' },
  blue: { hex: '#2f7bff', glow: '#3d8bff', vf: 2.8, label: 'Biru' },
};

const domeGeo = new THREE.SphereGeometry(0.25, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
const bodyGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.6, 40);
const rimGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.08, 40);
const BODY_Y = 0.55;

function Model({ props, state }: { props: Record<string, unknown>; state: Record<string, unknown> }) {
  const col = LED_COLORS[String(props.color)] ?? LED_COLORS.red;
  const b = Number(state.brightness ?? 0);
  const burned = !!state.burned;
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: col.hex, transparent: true, opacity: 0.82, roughness: 0.15 }),
    [col.hex],
  );
  mat.color.set(burned ? '#3a2a22' : col.hex);
  mat.emissive.set(col.glow);
  mat.emissiveIntensity = burned ? 0 : b * 3.2;
  mat.toneMapped = b < 0.05;
  return (
    <group>
      <mesh geometry={bodyGeo} material={mat} position={[0, BODY_Y + 0.3, 0]} castShadow />
      <mesh geometry={domeGeo} material={mat} position={[0, BODY_Y + 0.6, 0]} castShadow />
      <mesh geometry={rimGeo} material={mat} position={[0, BODY_Y + 0.04, 0]} castShadow />
      {/* Anoda (+) lebih panjang, ditekuk; katoda (−) di sisi rata */}
      <Lead a={[0.1, BODY_Y, 0]} b={[0.1, 0.25, 0]} />
      <Lead a={[0.1, 0.25, 0]} b={[0.45, 0.12, 0]} />
      <Lead a={[-0.1, BODY_Y, 0]} b={[-0.1, 0.25, 0]} />
      <Lead a={[-0.1, 0.25, 0]} b={[-0.45, 0.12, 0]} />
      <Glow color={col.glow} intensity={burned ? 0 : b} size={2.2} position={[0, BODY_Y + 0.6, 0]} />
      {burned && (
        <mesh position={[0, BODY_Y + 1.05, 0]}>
          <sphereGeometry args={[0.18, 10, 8]} />
          <meshStandardMaterial color="#555" transparent opacity={0.35} />
        </mesh>
      )}
    </group>
  );
}

const led: PartDef = {
  type: 'led',
  name: 'LED',
  category: 'output',
  description: 'Lampu kecil. Kaki panjang (+) ke pin, kaki pendek (−) ke GND. Wajib pakai resistor!',
  keywords: ['lampu', 'light', 'diode'],
  plugs: true,
  pins: [
    { id: 'A', label: 'Anoda (+)', role: 'digital', desc: 'Kaki panjang (+). Sambungkan ke GPIO ESP32 lewat resistor.', pos: [0.45, 0.12, 0] },
    { id: 'K', label: 'Katoda (−)', role: 'gnd', desc: 'Kaki pendek (−). Sambungkan ke GND.', pos: [-0.45, 0.12, 0] },
  ],
  size: [1.1, 1.5, 0.7],
  defaultProps: { color: 'red' },
  controls: [
    { key: 'color', label: 'Warna', kind: 'select', options: Object.entries(LED_COLORS).map(([value, c]) => ({ value, label: c.label })) },
  ],
  evaluate: (c) => {
    const col = LED_COLORS[String(c.props.color)] ?? LED_COLORS.red;
    if (c.burned) {
      return {
        state: { on: false, brightness: 0, burned: true },
        diagnostics: [{
          id: `burn:${c.id}`, level: 'error', compId: c.id,
          title: `${c.label} terbakar 🔥`,
          message: 'LED dialiri arus langsung tanpa resistor. Arusnya terlalu besar sehingga LED rusak (di dunia nyata bisa panas dan putus).',
          tip: 'Pasang resistor 220Ω seri dengan LED, lalu tekan Reset untuk mengganti LED.',
        }],
      };
    }
    const A = c.net('A'), K = c.net('K');
    if (!A || !K || A.v === null || K.v === null) return { state: { on: false, brightness: 0 } };
    const diff = A.v - K.v;
    if (diff <= -col.vf) {
      return {
        state: { on: false, brightness: 0, reversed: true },
        diagnostics: [{
          id: `rev:${c.id}`, level: 'warning', compId: c.id,
          title: `${c.label} terbalik`,
          message: 'LED hanya bisa dialiri arus satu arah: dari kaki panjang (anoda +) ke kaki pendek (katoda −). Sekarang arahnya terbalik, jadi LED tidak menyala.',
          tip: 'Tukar kedua kabel LED: anoda (+) ke arah pin/3V3, katoda (−) ke GND.',
        }],
      };
    }
    if (diff < col.vf) return { state: { on: false, brightness: 0 } };
    if (A.strong && K.strong) {
      return {
        state: { on: false, brightness: 0, burned: true },
        burnNow: true,
        diagnostics: [{
          id: `burn:${c.id}`, level: 'error', compId: c.id,
          title: `${c.label} terbakar 🔥`,
          message: 'LED disambung langsung ke sumber tegangan tanpa resistor. Tanpa penghambat, arus melonjak dan LED rusak.',
          tip: 'Selalu pasang resistor 220Ω–1kΩ seri dengan LED. Tekan Reset setelah memperbaiki rangkaian.',
        }],
      };
    }
    const brightness = Math.min(1, A.duty * (A.internalPull ? 0.12 : 1));
    return { state: { on: brightness > 0.02, brightness }, active: brightness > 0.02 };
  },
  Model,
};

export default led;
