import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Cyl, Lead, M, isGround, isHigh } from './shared';

function Model({ state }: ModelProps) {
  const ring = useRef<THREE.Mesh>(null);
  const on = !!state.on;
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const t = (clock.elapsedTime * 2.5) % 1;
    ring.current.visible = on;
    ring.current.scale.setScalar(0.6 + t * 1.2);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t);
  });
  return (
    <group>
      <Cyl p={[0, 0.62, 0]} r={0.6} h={0.95} m={M.black} />
      <Cyl p={[0, 1.1, 0]} r={0.12} h={0.02} m={M.darkPlastic} />
      <Cyl p={[0.32, 1.1, -0.32]} r={0.07} h={0.01} m={M.white} />
      <mesh ref={ring} position={[0, 1.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.55, 0.6, 32]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <Lead a={[0.25, 0.15, 0.2]} b={[0.45, 0.12, 0.8]} />
      <Lead a={[-0.25, 0.15, 0.2]} b={[-0.45, 0.12, 0.8]} />
    </group>
  );
}

const buzzer: PartDef = {
  type: 'buzzer',
  name: 'Buzzer',
  category: 'output',
  description: 'Pengeras bunyi kecil. Pakai tone(pin, frekuensi) untuk nada, atau digitalWrite HIGH untuk bunyi bip.',
  keywords: ['suara', 'bunyi', 'speaker', 'alarm'],
  plugs: true,
  pins: [
    { id: '+', label: 'Plus (+)', role: 'digital', desc: 'Sambungkan ke GPIO ESP32 (sinyal bunyi).', pos: [0.45, 0.12, 0.8] },
    { id: '-', label: 'Minus (−)', role: 'gnd', desc: 'Sambungkan ke GND.', pos: [-0.45, 0.12, 0.8] },
  ],
  size: [1.3, 1.2, 1.8],
  defaultProps: {},
  evaluate: (c) => {
    const P = c.net('+'), N = c.net('-');
    if (isHigh(P) && isGround(N)) return { state: { on: true, freq: P!.tone || 2000 }, active: true };
    if (isGround(P) && isHigh(N)) {
      return {
        state: { on: false, freq: 0 },
        diagnostics: [{ id: `rev:${c.id}`, level: 'warning', compId: c.id, title: `${c.label} terbalik`, message: 'Kaki + buzzer tersambung ke GND dan kaki − ke sinyal.', tip: 'Tukar kabel: + ke pin Arduino, − ke GND.' }],
      };
    }
    return { state: { on: false, freq: 0 } };
  },
  Model,
};

export default buzzer;
