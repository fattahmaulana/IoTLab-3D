import { mcuPinName, mcuPinNumber } from '@/features/simulation/pins';
import type { Diagnostic, Driver, PartDef, PinDef } from '@/features/simulation/types';
import { Box, Cyl, Glow, M, useCanvasTexture } from './shared';
import * as THREE from 'three';

const W = 6.86, D = 5.34, T = 0.16, BASE = 0.3;
const TOP = BASE + T;
const HDR_H = 0.85;
const PIN_Y = TOP + HDR_H + 0.02;
const ZT = -D / 2 + 0.22; // header digital (atas)
const ZB = D / 2 - 0.22; // header daya/analog (bawah)
const P = 0.254;

const digitalX = (n: number) => (n <= 7 ? 3.2 - n * P : 3.2 - 7 * P - 0.414 - (n - 8) * P);
const topPins: [string, string, number][] = [
  ['AREF', 'AREF', digitalX(13) - 2 * P],
  ['GND', 'GND', digitalX(13) - P],
  ...Array.from({ length: 12 }, (_, i) => {
    const n = i + 2;
    return [`D${n}`, `${[3, 5, 6, 9, 10, 11].includes(n) ? '~' : ''}${n}`, digitalX(n)] as [string, string, number];
  }),
];
const aX = (i: number) => 3.2 - (5 - i) * P;
const bottomPins: [string, string, number][] = [
  ['3V3', '3.3V', aX(0) - 0.414 - 4 * P],
  ['5V', '5V', aX(0) - 0.414 - 3 * P],
  ['GND2', 'GND', aX(0) - 0.414 - 2 * P],
  ['GND3', 'GND', aX(0) - 0.414 - P],
  ['VIN', 'Vin', aX(0) - 0.414],
  ...Array.from({ length: 6 }, (_, i) => [`A${i}`, `A${i}`, aX(i)] as [string, string, number]),
];

function describe(id: string): Pick<PinDef, 'role' | 'desc'> {
  if (id.startsWith('GND')) return { role: 'gnd', desc: 'Ground (0V), kutub negatif. Semua GND tersambung di dalam papan.' };
  if (id === '5V') return { role: 'power', desc: 'Sumber listrik 5V untuk sensor dan modul.' };
  if (id === '3V3') return { role: 'power', desc: 'Sumber listrik 3,3V (arus kecil).' };
  if (id === 'VIN') return { role: 'power', desc: 'Tegangan masuk dari colokan DC (≈5V saat pakai USB).' };
  if (id === 'AREF') return { role: 'analog', desc: 'Referensi tegangan analog (biasanya dibiarkan kosong).' };
  if (id.startsWith('A')) return { role: 'analog', desc: `Pin analog ${id}: membaca tegangan 0–5V sebagai angka 0–1023 dengan analogRead(${id}).` };
  const n = Number(id.slice(1));
  const pwm = [3, 5, 6, 9, 10, 11].includes(n);
  return { role: 'digital', desc: `Pin digital ${n}: HIGH (5V) atau LOW (0V).${pwm ? ' Tanda ~ berarti bisa analogWrite (PWM).' : ''}${n === 13 ? ' Terhubung ke LED "L" di papan.' : ''}` };
}

const pins: PinDef[] = [
  ...topPins.map(([id, label, x]) => ({ id, label, ...describe(id), pos: [x, PIN_Y, ZT] as [number, number, number] })),
  ...bottomPins.map(([id, label, x]) => ({ id, label, ...describe(id), pos: [x, PIN_Y, ZB] as [number, number, number] })),
];

const GND_PINS = ['GND', 'GND2', 'GND3'];

function Header({ x0, x1, z }: { x0: number; x1: number; z: number }) {
  const n = Math.round((x1 - x0) / P) + 1;
  return (
    <group>
      <Box p={[(x0 + x1) / 2, TOP + HDR_H / 2, z]} s={[x1 - x0 + P, HDR_H, 0.25]} m={M.black} />
      {Array.from({ length: n }, (_, i) => (
        <Box key={i} p={[x0 + i * P, TOP + HDR_H + 0.001, z]} s={[0.09, 0.002, 0.09]} m={M.darkPlastic} />
      ))}
    </group>
  );
}

function Silkscreen() {
  const tex = useCanvasTexture(1372, 1068, (g) => {
    const sx = 1372 / W, sz = 1068 / D;
    const X = (x: number) => (x + W / 2) * sx;
    const Z = (z: number) => (z + D / 2) * sz;
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '600 26px Inter, sans-serif';
    for (const [, label, x] of topPins) g.fillText(label, X(x), Z(ZT) + 58);
    for (const [, label, x] of bottomPins) g.fillText(label, X(x), Z(ZB) - 40);
    g.font = '700 34px Inter, sans-serif';
    g.fillText('DIGITAL (PWM ~)', X(1.4), Z(ZT) + 110);
    g.fillText('POWER', X(0.6), Z(ZB) - 90);
    g.fillText('ANALOG IN', X(2.55), Z(ZB) - 90);
    g.font = '800 120px Inter, sans-serif';
    g.fillText('UNO', X(1.3), Z(-0.45));
    g.font = '600 30px Inter, sans-serif';
    g.fillText('IoTLab', X(1.3), Z(-1.15));
    g.fillText('L', X(-0.62), Z(-1.68) + 10);
    g.fillText('ON', X(2.6), Z(-1.18) + 10);
    g.lineWidth = 3;
    g.strokeRect(6, 6, 1360, 1056);
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP + 0.002, 0]}>
      <planeGeometry args={[W, D]} />
      <meshStandardMaterial map={tex} transparent roughness={0.6} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

const ledOnMat = new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: '#ff8a00', emissiveIntensity: 3, toneMapped: false });
const ledOffMat = new THREE.MeshStandardMaterial({ color: '#d6a46a', roughness: 0.3 });
const pwrMat = new THREE.MeshStandardMaterial({ color: '#7dff8a', emissive: '#22ff44', emissiveIntensity: 2.4, toneMapped: false });

function Model({ state }: { state: Record<string, unknown> }) {
  const l = Number(state.led13 ?? 0);
  return (
    <group>
      <Box p={[0, BASE + T / 2, 0]} s={[W, T, D]} m={M.teal} />
      {[[-2.9, -2.1], [-2.9, 2.1], [2.95, -2.1], [2.95, 2.1]].map(([x, z], i) => (
        <group key={i}>
          <Cyl p={[x, BASE / 2, z]} r={0.16} h={BASE} m={M.gold} seg8 />
          <Cyl p={[x, TOP + 0.001, z]} r={0.18} h={0.004} m={M.gold} />
        </group>
      ))}
      <Silkscreen />
      {/* USB-B dan jack DC */}
      <Box p={[-W / 2 + 0.55, TOP + 0.55, -1.25]} s={[1.65, 1.1, 1.2]} m={M.metal} />
      <Box p={[-W / 2 - 0.27, TOP + 0.55, -1.25]} s={[0.02, 0.75, 0.85]} m={M.darkPlastic} />
      <Box p={[-W / 2 + 0.6, TOP + 0.55, 1.95]} s={[1.45, 1.1, 0.9]} m={M.black} />
      <Cyl p={[-W / 2 - 0.13, TOP + 0.55, 1.95]} r={0.3} h={0.02} m={M.darkPlastic} rot={[0, 0, Math.PI / 2]} />
      {/* Header */}
      <Header x0={topPins[0][2] - 2 * P} x1={digitalX(8)} z={ZT} />
      <Header x0={digitalX(7)} x1={3.2} z={ZT} />
      <Header x0={bottomPins[0][2] - 3 * P} x1={bottomPins[4][2]} z={ZB} />
      <Header x0={aX(0)} x1={aX(5)} z={ZB} />
      {/* Chip ATmega328P */}
      <Box p={[1.15, TOP + 0.22, 1.05]} s={[3.5, 0.36, 0.75]} m={M.black} />
      {Array.from({ length: 14 }, (_, i) => (
        <group key={i}>
          <Box p={[1.15 - 1.65 + i * P, TOP + 0.12, 1.05 - 0.42]} s={[0.06, 0.2, 0.1]} m={M.tin} />
          <Box p={[1.15 - 1.65 + i * P, TOP + 0.12, 1.05 + 0.42]} s={[0.06, 0.2, 0.1]} m={M.tin} />
        </group>
      ))}
      <Cyl p={[-0.4, TOP + 0.405, 1.05]} r={0.08} h={0.01} m={M.darkPlastic} />
      {/* Kristal, kapasitor, chip USB, tombol reset */}
      <Box p={[-1.0, TOP + 0.18, -0.05]} s={[0.95, 0.36, 0.42]} m={M.metal} />
      <Cyl p={[-1.9, TOP + 0.3, 0.9]} r={0.32} h={0.6} m={M.metal} />
      <Cyl p={[-1.9, TOP + 0.3, 1.65]} r={0.32} h={0.6} m={M.metal} />
      <Box p={[-1.7, TOP + 0.06, -1.25]} s={[0.7, 0.12, 0.7]} m={M.black} />
      <Box p={[-2.85, TOP + 0.15, -2.15]} s={[0.6, 0.3, 0.6]} m={M.metal} />
      <Cyl p={[-2.85, TOP + 0.33, -2.15]} r={0.17} h={0.08} m={M.redPcb} />
      {/* LED L (pin 13) dan ON */}
      <Box p={[-0.62, TOP + 0.05, -1.55]} s={[0.2, 0.1, 0.12]} m={l > 0.05 ? ledOnMat : ledOffMat} />
      <Glow color="#ff9a1a" intensity={l} size={1.1} position={[-0.62, TOP + 0.2, -1.55]} />
      <Box p={[2.6, TOP + 0.05, -1.05]} s={[0.2, 0.1, 0.12]} m={pwrMat} />
      <Glow color="#33ff55" intensity={0.5} size={0.7} position={[2.6, TOP + 0.2, -1.05]} />
    </group>
  );
}

const arduino: PartDef = {
  type: 'arduino',
  name: 'Arduino Uno',
  category: 'board',
  description: 'Otak rangkaian. Menjalankan kodemu dan mengatur pin digital/analog.',
  keywords: ['mikrokontroler', 'board', 'uno', 'papan'],
  pins,
  size: [W, 1.4, D],
  defaultProps: {},
  shorts: () => [['GND', 'GND2'], ['GND', 'GND3']],
  drivers: (c) => {
    const out: Driver[] = [
      { pin: '5V', v: 5, label: 'Arduino 5V' },
      { pin: '3V3', v: 3.3, label: 'Arduino 3.3V' },
      { pin: 'VIN', v: 5, label: 'Arduino VIN' },
      ...GND_PINS.map((pin) => ({ pin, v: 0, label: 'Arduino GND' })),
    ];
    for (const p of pins) {
      const n = mcuPinNumber(p.id);
      const s = n === null ? undefined : c.mcu[n];
      if (!s || n === null) continue;
      const label = `pin ${mcuPinName(n)}`;
      if (s.mode === 'OUTPUT') {
        const high = s.servo !== null || s.tone > 0 || s.duty > 0;
        const duty = s.servo !== null ? 1 : s.tone > 0 ? 0.5 : s.duty;
        out.push({ pin: p.id, v: high ? 5 : 0, duty, tone: s.tone, servo: s.servo, label: `${label} (OUTPUT ${high ? 'HIGH' : 'LOW'})` });
      } else if (s.mode === 'INPUT_PULLUP') {
        out.push({ pin: p.id, v: 5, ohms: 35000, internal: true, label });
      }
    }
    return out;
  },
  evaluate: (c) => {
    const diagnostics: Diagnostic[] = [];
    for (const p of pins) {
      const n = mcuPinNumber(p.id);
      if (n === null || c.mcu[n]?.mode !== 'INPUT') continue;
      if (c.net(p.id)?.v == null) {
        diagnostics.push({
          id: `float:${c.id}:${n}`,
          level: 'warning',
          title: `Pin ${mcuPinName(n)} mengambang`,
          message: `Pin ${mcuPinName(n)} diatur INPUT tapi tidak tersambung ke 5V atau GND, jadi nilainya acak (kadang HIGH, kadang LOW).`,
          tip: `Tambahkan resistor 10kΩ dari pin ${mcuPinName(n)} ke GND (pull-down), atau pakai pinMode(${n}, INPUT_PULLUP).`,
          compId: c.id,
        });
      }
    }
    const s13 = c.mcu[13];
    const led13 = s13?.mode === 'OUTPUT' ? s13.duty : s13?.mode === 'INPUT_PULLUP' ? 0.08 : 0;
    return { state: { led13, power: true }, diagnostics };
  },
  Model,
};

export default arduino;
