import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Diagnostic, ModelProps, NetInfo, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Lead, M, anyWired, isGround, isHigh } from './shared';

const IN = ['IN1', 'IN2', 'IN3', 'IN4'];

function MotorDisc({ x, speed }: { x: number; speed: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.x += speed * dt * 12;
  });
  return (
    <group ref={ref} position={[x, 0.9, 0]}>
      <Cyl p={[0, 0, 0]} r={0.5} h={0.15} m={M.darkPlastic} rot={[0, 0, Math.PI / 2]} />
      <Box p={[0, 0, 0.3]} s={[0.17, 0.12, 0.35]} m={M.metal} />
    </group>
  );
}

function Model({ state }: ModelProps) {
  return (
    <group>
      <Box p={[0, 0.3, 0]} s={[4.3, 0.16, 4.3]} m={M.redPcb} />
      {/* Heatsink bersirip */}
      <Box p={[0, 0.7, -0.6]} s={[2.4, 0.6, 1.6]} m={M.black} />
      {Array.from({ length: 9 }, (_, i) => <Box key={i} p={[-1.1 + i * 0.275, 1.45, -0.6]} s={[0.07, 1.0, 1.6]} m={M.black} />)}
      {/* Terminal motor kiri & kanan */}
      <Box p={[-1.9, 0.75, 0.4]} s={[0.6, 0.75, 1.0]} m={M.terminal} />
      <Box p={[1.9, 0.75, 0.4]} s={[0.6, 0.75, 1.0]} m={M.terminal} />
      <MotorDisc x={-2.6} speed={Number(state.a ?? 0)} />
      <MotorDisc x={2.6} speed={Number(state.b ?? 0)} />
      {/* Terminal daya 12V GND 5V */}
      <Box p={[-1.1, 0.75, 1.7]} s={[1.5, 0.75, 0.7]} m={M.terminal} />
      {[-1.6, -1.1, -0.6].map((x) => <Cyl key={x} p={[x, 1.14, 1.7]} r={0.14} h={0.04} m={M.metal} />)}
      {/* Header IN1..IN4 */}
      <Box p={[0.8, 0.55, 1.9]} s={[1.3, 0.35, 0.25]} m={M.black} />
      {[0.42, 0.67, 0.93, 1.18].map((x) => <Lead key={x} a={[x, 0.75, 1.9]} b={[x, 1.0, 1.9]} r={0.03} m={M.gold} />)}
      <Box p={[0.3, 0.4, 0.6]} s={[0.4, 0.18, 0.5]} m={M.black} />
      <Cyl p={[1.3, 0.75, 0.7]} r={0.35} h={0.7} m={M.metal} />
    </group>
  );
}

function motor(a?: NetInfo, b?: NetInfo) {
  const ha = isHigh(a), hb = isHigh(b);
  if (ha && !hb) return a!.duty;
  if (hb && !ha) return -b!.duty;
  return 0;
}

const l298n: PartDef = {
  type: 'l298n',
  name: 'Driver Motor L298N',
  category: 'actuator',
  description: 'Penguat untuk 2 motor DC. IN1/IN2 mengatur motor kiri, IN3/IN4 motor kanan. Baterai motor 12V disimulasikan.',
  keywords: ['motor', 'driver', 'robot', 'h-bridge', 'roda'],
  pins: [
    { id: '12V', label: '12V', role: 'power', desc: 'Masukan baterai motor. Di simulasi baterai sudah terpasang, boleh dibiarkan kosong.', pos: [-1.6, 1.18, 1.7] },
    { id: 'GND', label: 'GND', role: 'gnd', desc: 'WAJIB disambung ke GND Arduino (ground bersama).', pos: [-1.1, 1.18, 1.7] },
    { id: '5V', label: '5V', role: 'power', desc: 'Keluaran 5V dari regulator modul (opsional).', pos: [-0.6, 1.18, 1.7] },
    ...IN.map((id, i) => ({
      id, label: id, role: 'digital' as const,
      desc: `${i < 2 ? 'Motor kiri' : 'Motor kanan'}: ${i % 2 === 0 ? 'HIGH = maju' : 'HIGH = mundur'}. Bisa analogWrite untuk kecepatan.`,
      pos: [[0.42, 0.67, 0.93, 1.18][i], 1.02, 1.9] as [number, number, number],
    })),
  ],
  size: [5.6, 2.2, 4.4],
  defaultProps: {},
  evaluate: (c) => {
    const diagnostics: Diagnostic[] = [];
    const inWired = anyWired(c, IN);
    const gndOk = isGround(c.net('GND'));
    if (inWired && !gndOk) {
      diagnostics.push({
        id: `cg:${c.id}`, level: 'error', compId: c.id,
        title: 'GND tidak bersama (common ground)',
        message: 'Driver motor punya baterai sendiri. Agar sinyal HIGH/LOW dari Arduino bisa "dimengerti", GND keduanya harus disatukan.',
        tip: 'Sambungkan pin GND driver motor ke pin GND Arduino.',
      });
    }
    const a = gndOk ? motor(c.net('IN1'), c.net('IN2')) : 0;
    const b = gndOk ? motor(c.net('IN3'), c.net('IN4')) : 0;
    return { state: { a, b, ok: gndOk && inWired }, diagnostics, active: a !== 0 || b !== 0 };
  },
  Model,
};

export default l298n;
