import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Diagnostic, ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Glow, M, anyWired, isHigh, powerCheck } from './shared';

/**
 * Motor stepper 28BYJ-48 + papan driver ULN2003 (satu modul, seperti paket kit pemula).
 * Motor bergerak satu langkah tiap pola kumparan berganti ke tetangganya; urutan menentukan arah.
 */
const IN = ['IN1', 'IN2', 'IN3', 'IN4'];
// Urutan setengah langkah (half-step): bit A B C D.
const PHASES = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001'];
export const HALF_STEPS_PER_REV = 4096; // 64 langkah × gigi 1:64

/** Hitung posisi baru dari pola kumparan sebelumnya & sekarang. Lompatan 4 (berlawanan) tidak jelas arahnya → diabaikan. */
export function advance(pos: number, prevPhase: number, phase: number) {
  if (phase < 0 || prevPhase < 0) return pos;
  const d = (phase - prevPhase + 8) % 8;
  return d === 0 || d === 4 ? pos : d < 4 ? pos + d : pos - (8 - d);
}

const pcb = new THREE.MeshStandardMaterial({ color: '#1f6f45', roughness: 0.45, metalness: 0.1 });
const capBlue = new THREE.MeshStandardMaterial({ color: '#2f63d6', roughness: 0.4 });
const brass = new THREE.MeshStandardMaterial({ color: '#d9b25a', roughness: 0.3, metalness: 0.85 });
const ledOff = new THREE.MeshStandardMaterial({ color: '#7a2a2a', roughness: 0.3 });
const ledOn = new THREE.MeshStandardMaterial({ color: '#ff5a4d', emissive: '#ff3b2f', emissiveIntensity: 2.2, toneMapped: false });
const flag = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 });
const WIRE_COLORS = ['#3b82f6', '#ec4899', '#facc15', '#f97316', '#ef4444'];
const wireMats = WIRE_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));

const MOTOR_X = 1.55;
const PIN_X = -2.55;
const PIN_Y = 0.62;
const pinZ = (i: number) => -0.75 + i * 0.3;

function Ribbon() {
  const geos = useMemo(
    () =>
      WIRE_COLORS.map((_, i) => {
        const z = -0.24 + i * 0.12;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(MOTOR_X - 0.2, 0.55, 0.95 + z * 0.3),
          new THREE.Vector3(MOTOR_X - 0.5, 0.3, 1.45 + z * 0.2),
          new THREE.Vector3(-0.2, 0.25, 1.45 + z),
          new THREE.Vector3(-0.55, 0.32, 0.85 + z),
        ]);
        return new THREE.TubeGeometry(curve, 40, 0.045, 10, false);
      }),
    [],
  );
  return <>{geos.map((g, i) => <mesh key={i} geometry={g} material={wireMats[i]} castShadow />)}</>;
}

function Model({ state }: ModelProps) {
  const shaft = useRef<THREE.Group>(null);
  const coils = String(state.coils ?? '0000');
  const target = (Number(state.pos ?? 0) / HALF_STEPS_PER_REV) * Math.PI * 2;
  useFrame((_, dt) => {
    // Searah jarum jam dilihat dari atas = sudut negatif di three.js.
    if (shaft.current) shaft.current.rotation.y += (-target - shaft.current.rotation.y) * Math.min(1, dt * 14);
  });
  return (
    <group>
      {/* Papan driver ULN2003 */}
      <Box p={[-1.45, 0.3, 0]} s={[2.5, 0.12, 2.1]} m={pcb} round={0.3} />
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <Cyl key={`${sx}${sz}`} p={[-1.45 + sx * 1.05, 0.1, sz * 0.85]} r={0.09} h={0.2} m={M.metal} />))}
      <Box p={[-1.45, 0.46, -0.35]} s={[1.0, 0.2, 0.42]} m={M.black} />
      {/* Header pin IN1–IN4, GND, VCC */}
      <Box p={[PIN_X + 0.05, 0.47, 0]} s={[0.25, 0.22, 1.9]} m={M.black} round={0.12} />
      {IN.concat('GND', 'VCC').map((_, i) => <Box key={i} p={[PIN_X + 0.05, PIN_Y - 0.06, pinZ(i)]} s={[0.06, 0.32, 0.06]} m={M.gold} outline={false} />)}
      {/* LED A–D: menyala mengikuti kumparan yang aktif */}
      {[0, 1, 2, 3].map((i) => {
        const on = coils[i] === '1';
        const p: [number, number, number] = [-0.95, 0.42, 0.05 + i * 0.26];
        return (
          <group key={i}>
            <Cyl p={p} r={0.08} h={0.12} m={on ? ledOn : ledOff} outline={false} />
            {on && <Glow color="#ff4a3d" intensity={0.9} size={0.9} position={[p[0], p[1] + 0.12, p[2]]} />}
          </group>
        );
      })}
      <Box p={[-0.5, 0.42, 0.85]} s={[0.35, 0.25, 0.7]} m={M.white} round={0.15} />
      <Ribbon />
      {/* Motor 28BYJ-48 */}
      <Box p={[MOTOR_X, 1.0, 0]} s={[3.1, 0.1, 0.7]} m={M.metal} round={0.4} />
      {[-1, 1].map((s) => <Cyl key={s} p={[MOTOR_X + s * 1.35, 1.06, 0]} r={0.13} h={0.02} m={M.black} outline={false} />)}
      <Cyl p={[MOTOR_X, 0.55, 0]} r={1.05} h={0.95} m={M.metal} />
      <Cyl p={[MOTOR_X, 1.06, 0]} r={0.98} h={0.1} m={M.metal} />
      <Box p={[MOTOR_X, 0.55, 1.0]} s={[0.9, 0.8, 0.35]} m={capBlue} round={0.25} />
      <Cyl p={[MOTOR_X, 1.17, -0.32]} r={0.36} h={0.14} m={M.metal} />
      <group ref={shaft} position={[MOTOR_X, 1.3, -0.32]}>
        <Cyl p={[0, 0.12, 0]} r={0.1} h={0.36} m={brass} />
        {/* Penunjuk oranye pada poros: membuat putaran mudah dilihat */}
        <Cyl p={[0, 0.3, 0]} r={0.2} h={0.06} m={flag} />
        <Box p={[0, 0.3, -0.5]} s={[0.16, 0.06, 0.9]} m={flag} round={0.3} />
      </group>
    </group>
  );
}

const stepper: PartDef = {
  type: 'stepper',
  name: 'Motor Stepper 28BYJ-48',
  category: 'actuator',
  description: 'Motor yang berputar langkah demi langkah (4096 setengah langkah = 1 putaran). Nyalakan IN1–IN4 bergantian.',
  keywords: ['stepper', 'motor', 'uln2003', '28byj', 'langkah', 'putar'],
  pins: [
    ...IN.map((id, i) => ({ id, label: id, role: 'digital' as const, desc: `Kumparan ${'ABCD'[i]}: HIGH = kumparan ${'ABCD'[i]} menyala (LED ${'ABCD'[i]} di driver ikut menyala).`, pos: [PIN_X, PIN_Y, pinZ(i)] as [number, number, number] })),
    { id: 'GND', label: 'GND (−)', role: 'gnd', desc: 'Ke GND ESP32.', pos: [PIN_X, PIN_Y, pinZ(4)] },
    { id: 'VCC', label: 'VCC (+)', role: 'power', desc: 'Ke VIN (5V). Motor ini butuh 5V, bukan 3V3.', pos: [PIN_X, PIN_Y, pinZ(5)] },
  ],
  size: [5.6, 2, 3.4],
  defaultProps: {},
  stepwise: true,
  evaluate: (c) => {
    const prevPos = Number(c.prev?.pos ?? 0);
    const prevPhase = Number(c.prev?.phase ?? -1);
    if (!anyWired(c, [...IN, 'VCC', 'GND'])) return { state: { pos: prevPos, phase: -1, coils: '0000', ok: false } };
    const diagnostics: Diagnostic[] = [];
    const power = powerCheck(c, 'VCC', 'GND', 'Motor stepper');
    if (!power.ok) diagnostics.push(power.diag!);
    else if ((c.net('VCC')?.v ?? 0) < 4.5) {
      diagnostics.push({
        id: `v5:${c.id}`, level: 'warning', compId: c.id,
        title: `${c.label} kekurangan tegangan`,
        message: 'Motor 28BYJ-48 dibuat untuk 5V. Dengan 3,3V putarannya lemah dan bisa tersendat.',
        tip: 'Pindahkan kabel VCC driver ke pin VIN (5V) ESP32.',
      });
    }
    const coils = power.ok ? IN.map((p) => (isHigh(c.net(p)) ? '1' : '0')).join('') : '0000';
    const phase = PHASES.indexOf(coils);
    const pos = power.ok ? advance(prevPos, prevPhase, phase) : prevPos;
    return { state: { pos, phase: phase >= 0 ? phase : prevPhase, coils, ok: power.ok }, diagnostics, active: coils !== '0000' };
  },
  Model,
};

export default stepper;
