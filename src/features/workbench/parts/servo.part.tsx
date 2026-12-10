import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Diagnostic, ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, M, anyWired, powerCheck } from './shared';

const brown = new THREE.MeshStandardMaterial({ color: '#6b3b1f', roughness: 0.5 });
const red = new THREE.MeshStandardMaterial({ color: '#d1342f', roughness: 0.5 });
const orange = new THREE.MeshStandardMaterial({ color: '#f08a1c', roughness: 0.5 });
const CONN_X = 3.4;

function Cable({ z, m }: { z: number; m: THREE.Material }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.15, 0.5, z * 0.4),
      new THREE.Vector3(1.9, 0.35, z * 0.6 + 0.15),
      new THREE.Vector3(2.7, 0.15, z),
      new THREE.Vector3(CONN_X - 0.35, 0.15, z),
    ]);
    return new THREE.TubeGeometry(curve, 20, 0.05, 6, false);
  }, [z]);
  return <mesh geometry={geo} material={m} castShadow />;
}

function Model({ state }: ModelProps) {
  const horn = useRef<THREE.Group>(null);
  const target = THREE.MathUtils.degToRad(Number(state.angle ?? 90) - 90);
  useFrame((_, dt) => {
    // Servo SG90 berputar ±0.1 s/60°; kita animasikan mendekati itu.
    if (horn.current) horn.current.rotation.y += (target - horn.current.rotation.y) * Math.min(1, dt * 10);
  });
  return (
    <group>
      <Box p={[0, 1.1, 0]} s={[2.3, 2.2, 1.2]} m={M.servoBlue} />
      <Box p={[0, 1.6, 0]} s={[3.2, 0.15, 1.2]} m={M.servoBlue} />
      <Cyl p={[-1.4, 1.69, 0]} r={0.12} h={0.02} m={M.darkPlastic} />
      <Cyl p={[1.4, 1.69, 0]} r={0.12} h={0.02} m={M.darkPlastic} />
      <Cyl p={[-0.55, 2.3, 0]} r={0.55} h={0.2} m={M.servoBlue} />
      <Cyl p={[-0.55, 2.45, 0]} r={0.2} h={0.15} m={M.white} />
      <group ref={horn} position={[-0.55, 2.6, 0]}>
        <Cyl p={[0, 0, 0]} r={0.28} h={0.12} m={M.white} />
        <Box p={[0, 0, -0.85]} s={[0.36, 0.12, 1.7]} m={M.white} />
        <Cyl p={[0, 0, -1.7]} r={0.18} h={0.12} m={M.white} />
        {[0.5, 0.9, 1.3].map((d) => <Cyl key={d} p={[0, 0.062, -d]} r={0.05} h={0.01} m={M.darkPlastic} />)}
      </group>
      <Cable z={-0.254} m={brown} />
      <Cable z={0} m={red} />
      <Cable z={0.254} m={orange} />
      <Box p={[CONN_X - 0.2, 0.15, 0]} s={[0.4, 0.25, 0.8]} m={M.black} />
    </group>
  );
}

const servo: PartDef = {
  type: 'servo',
  name: 'Servo SG90',
  category: 'actuator',
  description: 'Motor yang bisa diatur sudutnya (0–180°). Pakai Servo s; s.attach(pin); s.write(sudut).',
  keywords: ['motor', 'sudut', 'palang', 'servo'],
  pins: [
    { id: 'GND', label: 'GND (cokelat)', role: 'gnd', desc: 'Kabel cokelat: ke GND.', pos: [CONN_X, 0.15, -0.254] },
    { id: 'VCC', label: 'VCC (merah)', role: 'power', desc: 'Kabel merah: ke VIN (5V).', pos: [CONN_X, 0.15, 0] },
    { id: 'SIG', label: 'Sinyal (oranye)', role: 'digital', desc: 'Kabel oranye: ke pin yang dipakai servo.attach(pin).', pos: [CONN_X, 0.15, 0.254] },
  ],
  size: [4.2, 3, 3.6],
  defaultProps: {},
  evaluate: (c) => {
    const sig = c.net('SIG');
    const signal = sig?.servo ?? null;
    const power = powerCheck(c, 'VCC', 'GND', 'Servo');
    const prevAngle = Number(c.prev?.angle ?? 90);
    const diagnostics: Diagnostic[] = [];
    if (!anyWired(c, ['GND', 'VCC', 'SIG'])) return { state: { angle: prevAngle, ok: false } };
    if (!power.ok) diagnostics.push(power.diag!);
    else if (signal === null) {
      diagnostics.push({
        id: `nosig:${c.id}`, level: 'warning', compId: c.id,
        title: `${c.label} tanpa sinyal`,
        message: 'Servo sudah dapat daya, tapi kabel sinyalnya (oranye) belum menerima perintah sudut.',
        tip: 'Sambungkan SIG ke GPIO ESP32 (mis. D13) dan di kode tulis: servo.attach(13); servo.write(90);',
      });
    }
    const ok = power.ok && signal !== null;
    return { state: { angle: ok ? signal : prevAngle, ok }, diagnostics, active: ok };
  },
  Model,
};

export default servo;
