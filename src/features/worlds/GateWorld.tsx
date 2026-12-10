import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Car, CameraPreset, Lamp, useSensorWriter, useWorldLink } from './common';
import { useWorldUi } from './store';

// Skala diorama: 1 satuan = 10 cm. Mobil mainan ±26 cm.
const CAR_SCALE = 0.62;
const HALF = 2.1 * CAR_SCALE;
const SENSOR_X = -0.4;
const START_X = -45;
const END_X = 30;
const PRESETS: [number, number, number][] = [[-14, 11, 16], [0, 30, 0.1], [-9, 3, 6]];

const stripeRed = new THREE.MeshStandardMaterial({ color: '#d92d2d', roughness: 0.4 });
const stripeWhite = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.4 });
const postMat = new THREE.MeshStandardMaterial({ color: '#f2c230', roughness: 0.5 });

function Barrier({ angleRef }: { angleRef: React.MutableRefObject<number> }) {
  const arm = useRef<THREE.Group>(null);
  useFrame(() => {
    if (arm.current) arm.current.rotation.x = -THREE.MathUtils.degToRad(angleRef.current);
  });
  return (
    <group position={[0, 0, -2.4]}>
      <mesh material={postMat} position={[0, 0.45, 0]} castShadow><roundedBoxGeometry args={[0.45, 0.9, 0.45, 4, 0.081]} /></mesh>
      <mesh material={stripeWhite} position={[0, 0.92, 0]}><cylinderGeometry args={[0.16, 0.16, 0.08, 32]} /></mesh>
      <group ref={arm} position={[0, 0.72, 0.28]}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} material={i % 2 ? stripeWhite : stripeRed} position={[0, 0, 0.25 + i * 0.55]} castShadow>
            <roundedBoxGeometry args={[0.12, 0.16, 0.55, 4, 0.022]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Scenery() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[140, 80]} /><meshStandardMaterial color="#5f9c48" roughness={1} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-8, 0.01, 0]} receiveShadow><planeGeometry args={[100, 4]} /><meshStandardMaterial color="#3d4048" roughness={0.9} /></mesh>
      {Array.from({ length: 20 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-55 + i * 5, 0.02, 0]}><planeGeometry args={[2, 0.12]} /><meshStandardMaterial color="#f2f2f2" /></mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.6, 0.02, 0]}><planeGeometry args={[0.25, 4]} /><meshStandardMaterial color="#f5f5f5" /></mesh>
      {/* Pos jaga */}
      <group position={[3, 0, -4.5]}>
        <mesh position={[0, 1.2, 0]} castShadow receiveShadow><roundedBoxGeometry args={[3, 2.4, 2.2, 4, 0.396]} /><meshStandardMaterial color="#e9e4da" /></mesh>
        <mesh position={[0, 2.5, 0]} castShadow><roundedBoxGeometry args={[3.4, 0.2, 2.6, 4, 0.036]} /><meshStandardMaterial color="#5b6170" /></mesh>
        <mesh position={[0, 1.4, 1.11]}><roundedBoxGeometry args={[1.8, 0.9, 0.02, 4, 0.004]} /><meshStandardMaterial color="#9fc4e8" metalness={0.3} roughness={0.05} /></mesh>
      </group>
      {[[-20, -6], [-30, 6], [12, 7], [18, -7], [-40, -7]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 1, 0]} castShadow><cylinderGeometry args={[0.2, 0.28, 2, 32]} /><meshStandardMaterial color="#7a5232" /></mesh>
          {/* Tajuk pohon dari tiga bola halus, bukan bentuk low-poly bersegi */}
          {([[0, 2.9, 0, 1.35], [0.75, 2.45, 0.3, 0.95], [-0.7, 2.5, -0.25, 1.0]] as const).map(([x, y, z, r], k) => (
            <mesh key={k} position={[x, y, z]} castShadow><sphereGeometry args={[r, 32, 24]} /><meshStandardMaterial color={k ? '#4f9e47' : '#3f8f3f'} roughness={0.8} /></mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function GateWorld({ cam }: { cam: 0 | 1 | 2 }) {
  const link = useWorldLink();
  const write = useSensorWriter();
  const car = useRef<THREE.Group>(null);
  const spin = useRef(0);
  const x = useRef(START_X);
  const angle = useRef(0);
  const beam = useRef<THREE.Mesh>(null);
  const resetTick = useWorldUi((s) => s.resetTick);
  const lastReset = useRef(resetTick);
  const servo = link.first('servo');
  const us = link.first('ultrasonic');
  const servoAngle = servo ? Number(link.states[servo.id]?.angle ?? 0) : 0;
  const usOk = us ? !!link.states[us.id]?.ok : false;

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const ui = useWorldUi.getState();
    if (lastReset.current !== ui.resetTick) { lastReset.current = ui.resetTick; x.current = START_X; }
    angle.current += (servoAngle - angle.current) * Math.min(1, dt * 6);
    const prev = x.current;
    if (ui.gateAuto) {
      const open = angle.current > 70;
      const stopAt = SENSOR_X - 0.15 - HALF;
      let next = x.current + dt * 6 * Math.min(2, link.speed);
      if (!open && x.current <= stopAt && next > stopAt) next = stopAt;
      x.current = next > END_X ? START_X : next;
    } else {
      x.current = START_X + (ui.gatePos / 100) * (END_X - START_X);
    }
    spin.current += (x.current - prev) / (0.38 * CAR_SCALE);
    if (car.current) car.current.position.x = x.current;

    const front = x.current + HALF;
    const rear = x.current - HALF;
    let cm = 400;
    if (front < SENSOR_X) cm = (SENSOR_X - front) * 10;
    else if (rear < SENSOR_X + 0.6) cm = 3;
    cm = Math.round(THREE.MathUtils.clamp(cm, 2, 400));
    write(dt, us?.id, 'distance', cm);
    if (beam.current) beam.current.visible = usOk && cm < 400;
    const blocked = angle.current < 45 && front > -0.1 && rear < 0.1;
    useWorldUi.setState({ readout: `Jarak terbaca: ${cm >= 400 ? '>400' : cm} cm · Palang ${Math.round(angle.current)}°${blocked ? ' · ⚠ Mobil menabrak palang!' : ''}` });
  });

  return (
    <group>
      <CameraPreset mode={cam} presets={PRESETS} />
      <Scenery />
      <Barrier angleRef={angle} />
      {/* Sensor ultrasonik di tiang, menghadap mobil datang */}
      <group position={[SENSOR_X, 0.6, -1.9]}>
        <mesh><roundedBoxGeometry args={[0.2, 0.25, 0.5, 4, 0.036]} /><meshStandardMaterial color="#1d4fa3" /></mesh>
        <mesh position={[-0.12, 0, -0.13]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.08, 0.08, 0.1, 32]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.3} /></mesh>
        <mesh position={[-0.12, 0, 0.13]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.08, 0.08, 0.1, 32]} /><meshStandardMaterial color="#c9ccd2" metalness={1} roughness={0.3} /></mesh>
        <mesh ref={beam} position={[-2.2, 0, 1.0]} rotation={[0, 0.42, Math.PI / 2]}>
          <coneGeometry args={[0.6, 4.4, 20, 1, true]} />
          <meshBasicMaterial color="#5b9bff" transparent opacity={0.08} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
      <mesh position={[SENSOR_X, 0.25, -1.9]}><roundedBoxGeometry args={[0.12, 0.5, 0.12, 4, 0.022]} /><meshStandardMaterial color="#888" /></mesh>
      {/* Lampu merah / hijau di pos */}
      <group position={[1.2, 0, -2.6]}>
        <mesh position={[0, 0.9, 0]} castShadow><roundedBoxGeometry args={[0.14, 1.8, 0.14, 4, 0.025]} /><meshStandardMaterial color="#555" /></mesh>
        <mesh position={[0, 2.0, 0]} castShadow><roundedBoxGeometry args={[0.5, 1.0, 0.4, 4, 0.072]} /><meshStandardMaterial color="#222" /></mesh>
        <Lamp color="#ff3030" level={link.ledByColor('red')} position={[0, 2.22, 0.2]} radius={0.16} />
        <Lamp color="#2bff5a" level={link.ledByColor('green')} position={[0, 1.8, 0.2]} radius={0.16} />
      </group>
      <group ref={car} position={[START_X, 0, 0.2]}>
        <Car color="#e85d2a" scale={CAR_SCALE} spin={spin} />
      </group>
    </group>
  );
}
