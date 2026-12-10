import { useRef } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Diagnostic, ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Lead, M, anyWired, powerCheck } from './shared';
import { US_FRONT, claimed } from './scene';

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
/** Kerucut pancaran ±15° (HC-SR04): puncak di muka sensor, membuka ke −z sejauh 1 satuan (diskalakan). */
const coneGeo = new THREE.ConeGeometry(1, 1, 40, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2);
const SPREAD = Math.tan(THREE.MathUtils.degToRad(15));
const ACCENT = new THREE.Color('#3d4bff');
const IDLE = new THREE.Color('#9aa3b5');

/**
 * Pancaran suara: gelombang merambat sampai benda terdekat (atau memudar bila tak ada pantulan).
 * Saat ada gema, kerucut dan gelombang berwarna aksen dan panjangnya = jarak terukur.
 */
function Beam({ distance }: { distance: number }) {
  const g = useRef<THREE.Group>(null);
  const cone = useRef<THREE.Mesh>(null);
  const len = useRef(8);
  const mats = useRef<THREE.MeshBasicMaterial[]>([]);
  const coneMat = useRef<THREE.MeshBasicMaterial>(null);
  const hit = distance < 400;
  useFrame(({ clock }, dt) => {
    const want = hit ? THREE.MathUtils.clamp(distance, 0.3, 14) : 8; // dibatasi agar tidak keluar meja
    len.current += (want - len.current) * Math.min(1, dt * 10);
    const L = len.current;
    cone.current?.scale.set(L * SPREAD, L * SPREAD, L);
    if (coneMat.current) { coneMat.current.color.copy(hit ? ACCENT : IDLE); coneMat.current.opacity = hit ? 0.16 : 0.06; }
    g.current?.children.forEach((m, i) => {
      const t = (clock.elapsedTime * 1.2 + i / WAVES) % 1;
      m.position.z = -t * L;
      m.scale.setScalar(0.6 + t * L * SPREAD * 1.4);
      const mat = mats.current[i];
      if (mat) { mat.color.copy(hit ? ACCENT : IDLE); mat.opacity = (hit ? 0.85 : 0.5) * (1 - t); }
    });
  });
  return (
    <group position={[0, PCB_Y, -US_FRONT]}>
      <mesh ref={cone} geometry={coneGeo} userData={{ noOutline: true }} raycast={() => null}>
        <meshBasicMaterial ref={coneMat} transparent depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <group ref={g}>
        {Array.from({ length: WAVES }, (_, i) => (
          <mesh key={i} geometry={waveGeo} rotation={[-Math.PI / 2, 0, 0]} userData={{ noOutline: true }} raycast={() => null}>
            <meshBasicMaterial ref={(m) => { if (m) mats.current[i] = m; }} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Model({ id, state }: ModelProps) {
  const d = Number(state.distance ?? 400);
  // Jaraknya diisi sensor yang terpasang di robot arena: pancaran digambar di robot, bukan di sini.
  const onRobot = !!id && claimed.has(id);
  return (
    <group>
      <Box p={[0, PCB_Y, 0]} s={[4.5, 2.0, 0.16]} m={M.bluePcb} />
      <Transducer x={-1.3} />
      <Transducer x={1.3} />
      <Box p={[0, PCB_Y + 0.75, -0.14]} s={[0.9, 0.3, 0.14]} m={M.metal} />
      <Box p={[0, PCB_Y - 0.1, 0.12]} s={[0.9, 0.5, 0.1]} m={M.black} />
      <Box p={[0, 0.42, 0]} s={[1.1, 0.25, 0.25]} m={M.black} />
      {[-0.381, -0.127, 0.127, 0.381].map((x) => <Lead key={x} a={[x, 0.45, 0]} b={[x, 0.12, 0]} r={0.035} />)}
      {state.ok ? (
        <>
          {!onRobot && <Beam distance={d} />}
          <Html position={[0, PCB_Y + 1.5, 0]} center pointerEvents="none" zIndexRange={[9, 0]}>
            <span className={`rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums shadow ${d < 400 ? 'bg-[#3d4bff] text-white' : 'bg-card text-muted-foreground'}`}>
              {`${d < 400 ? d : '> 400'} cm${onRobot ? ' · di robot' : ''}`}
            </span>
          </Html>
        </>
      ) : null}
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
