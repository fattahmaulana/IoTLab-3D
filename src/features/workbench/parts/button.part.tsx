import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, Lead, M } from './shared';

function Model({ state, interact }: ModelProps) {
  const cap = useRef<THREE.Group>(null);
  const pressed = !!state.pressed;
  useFrame((_, dt) => {
    if (!cap.current) return;
    const target = pressed ? -0.1 : 0;
    cap.current.position.y += (target - cap.current.position.y) * Math.min(1, dt * 25);
  });
  const press = (down: boolean) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    interact?.({ pressed: down });
  };
  return (
    <group>
      <Box p={[0, 0.3, 0]} s={[1.2, 0.36, 1.2]} m={M.black} />
      <Box p={[0, 0.5, 0]} s={[1.22, 0.04, 1.22]} m={M.metal} />
      {[[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]].map(([x, z], i) => (
        <Cyl key={i} p={[x, 0.53, z]} r={0.08} h={0.03} m={M.darkPlastic} />
      ))}
      <group ref={cap}>
        <Cyl p={[0, 0.66, 0]} r={0.34} h={0.3} m={M.terminal} />
        <mesh
          position={[0, 0.66, 0]}
          scale={[0.5, 0.4, 0.5]}
          onPointerDown={press(true)}
          onPointerUp={press(false)}
          onPointerLeave={() => pressed && interact?.({ pressed: false })}
        >
          <cylinderGeometry args={[1, 1, 1, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
      <Lead a={[-0.6, 0.15, 0]} b={[-0.75, 0.12, 0]} r={0.04} />
      <Lead a={[0.6, 0.15, 0]} b={[0.75, 0.12, 0]} r={0.04} />
    </group>
  );
}

const button: PartDef = {
  type: 'button',
  name: 'Tombol',
  category: 'input',
  description: 'Saklar tekan. Saat ditekan, kedua kakinya tersambung. Klik tutup birunya atau tombol "Tekan".',
  keywords: ['push button', 'saklar', 'switch', 'tekan'],
  plugs: true,
  pins: [
    { id: '1', label: 'Kaki 1', role: 'passive', desc: 'Tersambung ke kaki 2 hanya saat tombol ditekan.', pos: [-0.75, 0.12, 0] },
    { id: '2', label: 'Kaki 2', role: 'passive', desc: 'Tersambung ke kaki 1 hanya saat tombol ditekan.', pos: [0.75, 0.12, 0] },
  ],
  size: [1.6, 0.9, 1.3],
  defaultProps: { pressed: false },
  controls: [{ key: 'pressed', label: 'Tahan untuk menekan', kind: 'press' }],
  shorts: (c) => (c.props.pressed ? [['1', '2']] : []),
  evaluate: (c) => ({ state: { pressed: !!c.props.pressed }, active: !!c.props.pressed }),
  Model,
};

export default button;
