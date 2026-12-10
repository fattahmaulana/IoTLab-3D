import { INPUT_ONLY, VCC, mcuPinName, mcuPinNumber } from '@/features/simulation/pins';
import type { Diagnostic, Driver, PartDef, PinDef } from '@/features/simulation/types';
import { Box, Cyl, Glow, M, useCanvasTexture } from './shared';
import * as THREE from 'three';

// ESP32 DevKit V1 (30 pin), skala 1 unit = 10 mm. USB di kiri (−X), antena di kanan (+X).
const W = 5.15, D = 2.85, T = 0.16, BASE = 0.3;
const TOP = BASE + T;
const HDR_H = 0.26;
const PIN_LEN = 0.5; // kaki header jantan yang mencuat ke atas, seperti papan asli
const PIN_Y = TOP + HDR_H + PIN_LEN;
const P = 0.254;
const ROW_Z = 1.143; // jarak antar baris 0,9"
const pinX = (i: number) => 1.306 - i * P; // i = 0 di ujung antena

// Urutan pin persis seperti papan asli (dari ujung antena ke ujung USB).
const TOP_ROW = ['EN', 'VP', 'VN', 'D34', 'D35', 'D32', 'D33', 'D25', 'D26', 'D27', 'D14', 'D12', 'D13', 'GND', 'VIN'];
const BOTTOM_ROW = ['D23', 'D22', 'TX0', 'RX0', 'D21', 'D19', 'D18', 'D5', 'TX2', 'RX2', 'D4', 'D2', 'D15', 'GND', '3V3'];
const GPIO_OF: Record<string, number> = { VP: 36, VN: 39, TX2: 17, RX2: 16 };

function pinId(label: string, bottom: boolean) {
  if (label === 'GND') return bottom ? 'GND2' : 'GND';
  if (label in GPIO_OF) return `G${GPIO_OF[label]}`;
  const d = /^D(\d+)$/.exec(label);
  return d ? `G${d[1]}` : label;
}

function describe(id: string): Pick<PinDef, 'role' | 'desc'> {
  if (id.startsWith('GND')) return { role: 'gnd', desc: 'Ground (0V), kutub negatif. Kedua GND tersambung di dalam papan.' };
  if (id === '3V3') return { role: 'power', desc: 'Sumber listrik 3,3V untuk sensor dan modul kecil.' };
  if (id === 'VIN') return { role: 'power', desc: 'Listrik 5V dari kabel USB. Untuk servo, sensor ultrasonik, dan modul 5V.' };
  if (id === 'EN') return { role: 'power', desc: 'Reset papan. Biarkan kosong.' };
  if (id === 'TX0' || id === 'RX0') return { role: 'digital', desc: 'Dipakai Serial (USB) untuk mengirim kode dan Serial Monitor. Jangan disambung.' };
  const n = mcuPinNumber(id)!;
  const only = INPUT_ONLY.includes(n);
  return {
    role: only || n === 32 || n === 33 ? 'analog' : 'digital',
    desc: only
      ? `GPIO ${n}: hanya bisa membaca (INPUT). Cocok untuk sensor analog: analogRead(${n}) memberi 0–4095.`
      : `GPIO ${n}: HIGH (3,3V) atau LOW (0V), bisa analogWrite (PWM).${n === 2 ? ' Terhubung ke LED biru di papan.' : ''}`,
  };
}

const rows = [...TOP_ROW.map((l, i) => ({ l, i, z: -ROW_Z, bottom: false })), ...BOTTOM_ROW.map((l, i) => ({ l, i, z: ROW_Z, bottom: true }))];
const pins: PinDef[] = rows.map(({ l, i, z, bottom }) => {
  const id = pinId(l, bottom);
  return { id, label: l, ...describe(id), pos: [pinX(i), PIN_Y, z] as [number, number, number] };
});

const pinMat = new THREE.MeshStandardMaterial({ color: '#e0b64f', roughness: 0.3, metalness: 1 });

function Header({ z }: { z: number }) {
  return (
    <group>
      <Box p={[pinX(7), TOP + HDR_H / 2, z]} s={[15 * P, HDR_H, 0.25]} m={M.black} round={0.12} />
      {Array.from({ length: 15 }, (_, i) => (
        <Box key={i} p={[pinX(i), TOP + HDR_H + PIN_LEN / 2, z]} s={[0.065, PIN_LEN, 0.065]} m={pinMat} outline={false} />
      ))}
    </group>
  );
}

function Silkscreen() {
  const tex = useCanvasTexture(1030, 570, (g) => {
    const sx = 1030 / W, sz = 570 / D;
    const X = (x: number) => (x + W / 2) * sx;
    const Z = (z: number) => (z + D / 2) * sz;
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = '700 15px Lexend, sans-serif';
    TOP_ROW.forEach((l, i) => g.fillText(l, X(pinX(i)), Z(-ROW_Z) + 42));
    BOTTOM_ROW.forEach((l, i) => g.fillText(l, X(pinX(i)), Z(ROW_Z) - 30));
    g.font = '600 15px Lexend, sans-serif';
    g.fillText('EN', X(-2.1), Z(-0.75));
    g.fillText('BOOT', X(-2.1), Z(0.98));
    g.fillText('PWR', X(-1.62), Z(-0.28));
    g.fillText('D2', X(-1.62), Z(0.36));
    g.lineWidth = 2;
    g.strokeRect(4, 4, 1022, 562);
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP + 0.002, 0]}>
      <planeGeometry args={[W, D]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

/** Tutup logam modul dengan tulisan, plus jalur antena zig-zag. */
function ModuleTop() {
  const tex = useCanvasTexture(512, 300, (g) => {
    g.fillStyle = '#c4c8cf';
    g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#5b616b';
    g.textAlign = 'center';
    g.font = '700 64px Lexend, sans-serif';
    g.fillText('ESP32', 256, 140);
    g.font = '600 30px Lexend, sans-serif';
    g.fillText('Wi-Fi · Bluetooth', 256, 200);
    g.strokeStyle = '#a3a8b0';
    g.lineWidth = 6;
    g.strokeRect(10, 10, 492, 280);
  }, []);
  const ant = useCanvasTexture(256, 340, (g) => {
    g.fillStyle = '#16233a';
    g.fillRect(0, 0, 256, 340);
    g.strokeStyle = '#d9b45a';
    g.lineWidth = 12;
    g.beginPath();
    let y = 30;
    g.moveTo(40, y);
    for (let i = 0; i < 6; i++) { g.lineTo(216, y); y += 25; g.lineTo(216, y); g.lineTo(40, y); y += 25; g.lineTo(40, y); }
    g.stroke();
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.79, TOP + 0.43, 0]}>
        <planeGeometry args={[1.72, 1.56]} />
        <meshStandardMaterial map={tex} roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, -Math.PI / 2]} position={[2.12, TOP + 0.09, 0]}>
        <planeGeometry args={[1.6, 0.72]} />
        <meshStandardMaterial map={ant} roughness={0.6} />
      </mesh>
    </group>
  );
}

const pcbMat = new THREE.MeshStandardMaterial({ color: '#1e222b', roughness: 0.42, metalness: 0.15 });
const smdTan = new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.5 });
const modulePcbMat = new THREE.MeshStandardMaterial({ color: '#16233a', roughness: 0.6 });
const blueOn = new THREE.MeshStandardMaterial({ color: '#8cc0ff', emissive: '#2f7bff', emissiveIntensity: 3, toneMapped: false });
const blueOff = new THREE.MeshStandardMaterial({ color: '#6d86b0', roughness: 0.3 });
const redOn = new THREE.MeshStandardMaterial({ color: '#ff8a80', emissive: '#ff2a1a', emissiveIntensity: 2.2, toneMapped: false });

function Model({ state }: { state: Record<string, unknown> }) {
  const l = Number(state.led2 ?? 0);
  return (
    <group>
      <Box p={[0, BASE + T / 2, 0]} s={[W, T, D]} m={pcbMat} round={0.45} />
      {/* kaki-kaki penyangga (seperti pin di bawah papan) */}
      {[[-2.3, -1.15], [-2.3, 1.15], [2.3, -1.15], [2.3, 1.15]].map(([x, z], i) => (
        <Cyl key={i} p={[x, BASE / 2, z]} r={0.1} h={BASE} m={M.gold} seg8 outline={false} />
      ))}
      <Silkscreen />
      <Header z={-ROW_Z} />
      <Header z={ROW_Z} />
      {/* Modul ESP32: PCB modul, tutup logam, area antena */}
      <Box p={[1.25, TOP + 0.04, 0]} s={[2.55, 0.08, 1.8]} m={modulePcbMat} />
      <Box p={[0.79, TOP + 0.25, 0]} s={[1.75, 0.34, 1.6]} m={M.metal} round={0.15} />
      <ModuleTop />
      {/* USB, tombol EN/BOOT, regulator, chip USB-serial */}
      {/* USB-C: logam berbentuk kapsul */}
      <Box p={[-2.45, TOP + 0.17, 0]} s={[0.8, 0.32, 0.9]} m={M.metal} round={0.5} />
      <Box p={[-2.86, TOP + 0.17, 0]} s={[0.02, 0.14, 0.6]} m={M.black} outline={false} />
      {/* Komponen SMD kecil: resistor, kapasitor, dioda */}
      {[[-1.35, -0.75], [-1.2, 0.75], [-0.55, 0.78], [-0.55, -0.78], [-0.35, 0.3], [-1.95, -0.12], [-1.95, 0.12]].map(([x, z], i) => (
        <Box key={i} p={[x, TOP + 0.04, z]} s={[0.2, 0.08, 0.11]} m={i % 3 === 0 ? smdTan : M.black} outline={false} />
      ))}
      {[-0.58, 0.58].map((z) => (
        <group key={z}>
          <Box p={[-2.1, TOP + 0.1, z]} s={[0.42, 0.2, 0.3]} m={M.metal} />
          <Cyl p={[-2.1, TOP + 0.24, z]} r={0.1} h={0.1} m={M.black} />
        </group>
      ))}
      <Box p={[-1.05, TOP + 0.09, 0.4]} s={[0.65, 0.18, 0.35]} m={M.black} />
      <Box p={[-1.05, TOP + 0.06, -0.35]} s={[0.5, 0.12, 0.5]} m={M.black} />
      {/* LED daya (merah) dan LED biru GPIO2 */}
      <Box p={[-1.62, TOP + 0.04, -0.45]} s={[0.16, 0.08, 0.1]} m={redOn} outline={false} />
      <Glow color="#ff3322" intensity={0.45} size={0.6} position={[-1.62, TOP + 0.15, -0.45]} />
      <Box p={[-1.62, TOP + 0.04, 0.2]} s={[0.16, 0.08, 0.1]} m={l > 0.05 ? blueOn : blueOff} outline={false} />
      <Glow color="#3d8bff" intensity={l} size={1.2} position={[-1.62, TOP + 0.18, 0.2]} />
    </group>
  );
}

const GND_PINS = ['GND', 'GND2'];

const esp32: PartDef = {
  type: 'esp32',
  name: 'ESP32 DevKit',
  category: 'board',
  description: 'Otak rangkaian dengan Wi-Fi dan Bluetooth. Menjalankan kodemu dan mengatur pin GPIO (3,3V).',
  keywords: ['mikrokontroler', 'board', 'esp32', 'papan', 'wifi', 'devkit'],
  pins,
  size: [W, 1.2, D],
  defaultProps: {},
  shorts: () => [['GND', 'GND2']],
  drivers: (c) => {
    const out: Driver[] = [
      { pin: '3V3', v: VCC, label: 'ESP32 3V3' },
      { pin: 'VIN', v: 5, label: 'ESP32 VIN (5V USB)' },
      ...GND_PINS.map((pin) => ({ pin, v: 0, label: 'ESP32 GND' })),
    ];
    for (const p of pins) {
      const n = mcuPinNumber(p.id);
      const s = n === null ? undefined : c.mcu[n];
      if (!s || n === null) continue;
      const label = `pin ${mcuPinName(n)}`;
      if (s.mode === 'OUTPUT') {
        const high = s.servo !== null || s.tone > 0 || s.duty > 0;
        const duty = s.servo !== null ? 1 : s.tone > 0 ? 0.5 : s.duty;
        out.push({ pin: p.id, v: high ? VCC : 0, duty, tone: s.tone, servo: s.servo, label: `${label} (OUTPUT ${high ? 'HIGH' : 'LOW'})` });
      } else if (s.mode === 'INPUT_PULLUP') {
        out.push({ pin: p.id, v: VCC, ohms: 45000, internal: true, label });
      }
    }
    return out;
  },
  evaluate: (c) => {
    const diagnostics: Diagnostic[] = [];
    for (const p of pins) {
      const n = mcuPinNumber(p.id);
      if (n === null) continue;
      const net = c.net(p.id);
      if (net?.v != null && net.v > 3.6 && c.mcu[n]?.mode !== 'OUTPUT') {
        diagnostics.push({
          id: `5v:${c.id}:${n}`, level: 'warning', compId: c.id,
          title: `GPIO ${n} menerima 5V`,
          message: `Pin GPIO ${n} tersambung ke 5V. Pin ESP32 hanya tahan 3,3V; di papan asli pin ini bisa rusak.`,
          tip: 'Pakai pin 3V3 sebagai sumber listrik untuk sensor yang dibaca ESP32, bukan VIN.',
        });
      }
      if (c.mcu[n]?.mode !== 'INPUT' || net?.v != null) continue;
      diagnostics.push({
        id: `float:${c.id}:${n}`,
        level: 'warning',
        title: `GPIO ${n} mengambang`,
        message: `GPIO ${n} diatur INPUT tapi tidak tersambung ke 3V3 atau GND, jadi nilainya acak (kadang HIGH, kadang LOW).`,
        tip: INPUT_ONLY.includes(n)
          ? `GPIO ${n} tidak punya pull-up di dalam. Tambahkan resistor 10kΩ dari GPIO ${n} ke 3V3 atau GND.`
          : `Tambahkan resistor 10kΩ dari GPIO ${n} ke GND (pull-down), atau pakai pinMode(${n}, INPUT_PULLUP).`,
        compId: c.id,
      });
    }
    const s2 = c.mcu[2];
    const led2 = s2?.mode === 'OUTPUT' ? s2.duty : s2?.mode === 'INPUT_PULLUP' ? 0.08 : 0;
    return { state: { led2, power: true }, diagnostics };
  },
  Model,
};

export default esp32;
