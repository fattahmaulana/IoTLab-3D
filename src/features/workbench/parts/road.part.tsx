import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ModelProps, PartDef, PlacedComponent } from '@/features/simulation/types';
import { Box } from './shared';
import { Car, sceneLink, useObstacle } from './scene';
import { BOOM, stepServo } from './servo.part';

/**
 * Jalan dengan mobil yang terus lewat. Gerak mobil memakai fisika sederhana:
 * percepatan terbatas, dan pengereman dihitung dari jarak henti (v² = 2·a·s) supaya berhenti halus tepat di garis.
 * - Mode "palang": mobil mengerem di depan palang servo (lengan "palang parkir") selama palang belum cukup terangkat.
 * - Mode "lampu": berhenti saat LED merah/kuning menyala — kecuali sudah terlalu dekat untuk berhenti aman
 *   (zona dilema lampu kuning), maka mobil terus melaju seperti pengemudi sungguhan.
 */
const L = 16;
const ROAD_W = 3.2;
const CAR_S = 0.75;
const HALF = 2.1 * CAR_S;
const V_MAX = 4; // satuan/detik
const ACCEL = 2.5; // percepatan saat menambah laju
const BRAKE_OK = 2.2; // mulai mengerem bila perlambatan yang dibutuhkan sudah sebesar ini
const BRAKE_HARD = 5; // lebih dari ini = tidak sempat berhenti aman (zona dilema)
const LINE_X = 0.1; // garis henti mode lampu (koordinat lokal jalan)

const asphalt = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.9 });
const paint = new THREE.MeshBasicMaterial({ color: '#f2f2f2' });

type Comps = ReturnType<typeof sceneLink.comps>;
type States = ReturnType<typeof sceneLink.states>;

/** Lampu lalu lintas: berhenti bila ada LED merah/kuning yang menyala. */
export function redLight(comps: Comps, states: States) {
  return comps.some((c) => c.type === 'led' && ['red', 'yellow'].includes(String(c.props.color ?? 'red')) && !!states[c.id]?.on);
}

/** Titik poros palang di meja (x, z) dari posisi dan putaran servo. */
export function boomPivot(sv: PlacedComponent): [number, number] {
  const a = (sv.rot * Math.PI) / 2;
  const [px, , pz] = BOOM.pivot;
  return [sv.x + px * Math.cos(a) + pz * Math.sin(a), sv.z - px * Math.sin(a) + pz * Math.cos(a)];
}

/**
 * Satu langkah gerak mobil (diuji terpisah). stopAt = posisi pusat mobil tempat berhenti, atau null bila jalan bebas.
 * mustStop = true untuk palang (tidak boleh diterobos), false untuk lampu (boleh lanjut di zona dilema).
 */
export function stepCar(x: number, v: number, dt: number, stopAt: number | null, mustStop: boolean) {
  let a = ACCEL;
  const dist = stopAt === null ? Infinity : stopAt - x;
  let hold = false;
  if (dist >= -0.01 && dist !== Infinity) {
    const need = (v * v) / (2 * Math.max(dist, 1e-3));
    if (mustStop || need <= BRAKE_HARD) {
      hold = true;
      if (need >= BRAKE_OK || dist < 0.05) a = -need;
    }
  }
  let nv = THREE.MathUtils.clamp(v + a * dt, 0, V_MAX);
  let nx = x + nv * dt;
  if (hold && nx > stopAt!) { nx = Math.max(x, stopAt!); nv = 0; }
  return { x: nx, v: nv, a: (nv - v) / Math.max(dt, 1e-6) };
}

const tmp = new THREE.Vector3();

function Model({ props }: ModelProps) {
  const root = useRef<THREE.Group>(null);
  const car = useObstacle(HALF, 0.9 * CAR_S);
  const body = useRef<THREE.Group>(null);
  const x = useRef(-L / 2 - HALF);
  const v = useRef(V_MAX);
  const spin = useRef(0);
  const gate = useRef(new Map<string, number>());
  const paintMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8572a', roughness: 0.35, metalness: 0.2 }), []);
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: '#a11', emissive: '#f22', emissiveIntensity: 0.4 }), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const comps = sceneLink.comps();
    const states = sceneLink.states();
    let stopAt: number | null = null;
    let mustStop = false;
    if (props.mode === 'lampu') {
      if (redLight(comps, states)) stopAt = LINE_X - 0.25 - HALF;
    } else if (root.current) {
      // Palang terdekat yang melintang di jalan ini; sudutnya bergerak dengan kecepatan servo yang sama dengan modelnya.
      for (const sv of comps) {
        if (sv.type !== 'servo' || sv.props.arm !== 'palang') continue;
        const want = Number(states[sv.id]?.angle ?? 0);
        const deg = stepServo(gate.current.get(sv.id) ?? want, want, dt);
        gate.current.set(sv.id, deg);
        const [px, pz] = boomPivot(sv);
        root.current.worldToLocal(tmp.set(px, 0, pz));
        if (Math.abs(tmp.z) > ROAD_W / 2 + 1.2 || deg >= BOOM.clearDeg) continue;
        const at = tmp.x - 0.45 - HALF; // bemper depan berhenti sedikit sebelum palang
        if (at > x.current - 0.01 && (stopAt === null || at < stopAt)) { stopAt = at; mustStop = true; }
      }
    }
    const s = stepCar(x.current, v.current, dt, stopAt, mustStop);
    if (s.x > L / 2 + HALF) { s.x = -L / 2 - HALF; s.v = V_MAX; }
    spin.current -= (s.x - x.current) / (0.38 * CAR_S);
    x.current = s.x;
    v.current = s.v;
    tail.emissiveIntensity = s.a < -0.5 ? 2.2 : 0.4; // lampu rem menyala saat mengerem
    if (car.current) {
      car.current.position.x = s.x;
      // Muncul/hilang halus di ujung jalan.
      car.current.scale.setScalar(CAR_S * THREE.MathUtils.clamp((L / 2 + HALF - Math.abs(s.x)) / 1.2, 0.001, 1));
    }
    // Badan mobil sedikit menunduk saat mengerem dan mendongak saat menambah laju (perpindahan beban).
    if (body.current) body.current.rotation.z += (THREE.MathUtils.clamp(s.a * 0.012, -0.06, 0.04) - body.current.rotation.z) * Math.min(1, dt * 8);
  });
  return (
    <group ref={root}>
      <Box p={[0, 0.05, 0]} s={[L, 0.1, ROAD_W]} m={asphalt} round={0.3} />
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, 0.102, sz * (ROAD_W / 2 - 0.22)]} rotation={[-Math.PI / 2, 0, 0]} material={paint} userData={{ noOutline: true }}>
          <planeGeometry args={[L - 0.4, 0.07]} />
        </mesh>
      ))}
      {props.mode === 'lampu' && (
        <mesh position={[LINE_X, 0.103, 0]} rotation={[-Math.PI / 2, 0, 0]} material={paint} userData={{ noOutline: true }}>
          <planeGeometry args={[0.2, ROAD_W - 0.5]} />
        </mesh>
      )}
      <group ref={car} scale={CAR_S}>
        <group ref={body} position={[0, 0.1 / CAR_S, 0]}><Car body={paintMat} spin={spin} tail={tail} /></group>
      </group>
    </group>
  );
}

const road: PartDef = {
  type: 'road',
  name: 'Jalan & Mobil',
  category: 'prop',
  description: 'Mobil yang terus lewat dengan gerak nyata (mempercepat, mengerem halus). Berhenti di depan palang servo yang belum terangkat, atau di garis putih saat lampu merah/kuning. Sensor ultrasonik di sampingnya bisa mendeteksinya.',
  keywords: ['mobil', 'jalan', 'car', 'road', 'skenario', 'palang', 'lalu lintas'],
  pins: [],
  size: [L, 1.4, ROAD_W],
  defaultProps: { mode: 'palang' },
  controls: [{
    key: 'mode', label: 'Mobil berhenti saat', kind: 'select',
    options: [{ value: 'palang', label: 'palang servo tertutup' }, { value: 'lampu', label: 'LED merah/kuning menyala' }],
  }],
  Model,
};

export default road;
