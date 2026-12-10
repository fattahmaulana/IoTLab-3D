import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box } from './shared';
import { useObstacle } from './scene';

/** Kotak kardus penghalang untuk sensor ultrasonik. Bisa diam (seret sendiri) atau maju-mundur otomatis. */
const S = 1.6;
const kraft = new THREE.MeshStandardMaterial({ color: '#c99a62', roughness: 0.85 });
const tape = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.6 });

function Model({ props }: ModelProps) {
  const ref = useObstacle(S / 2, S / 2);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    if (props.move !== 'bolak') { ref.current.position.x = 0; return; }
    t.current += Math.min(dt, 0.05);
    ref.current.position.x = Math.sin(t.current * 0.5) * 6; // ±6 cm: mendekat lalu menjauh dari sensor
  });
  return (
    <group ref={ref}>
      <Box p={[0, S / 2, 0]} s={[S, S, S]} m={kraft} round={0.06} />
      <Box p={[0, S + 0.005, 0]} s={[S + 0.01, 0.02, 0.34]} m={tape} outline={false} round={0} />
    </group>
  );
}

const box: PartDef = {
  type: 'box',
  name: 'Kotak Penghalang',
  category: 'prop',
  description: 'Benda untuk diukur sensor ultrasonik. Seret mendekat/menjauh, atau pilih "maju-mundur" agar bergerak sendiri.',
  keywords: ['kotak', 'penghalang', 'halangan', 'box', 'obstacle', 'skenario'],
  pins: [],
  size: [S, S, S],
  defaultProps: { move: 'diam' },
  controls: [{ key: 'move', label: 'Gerakan', kind: 'select', options: [{ value: 'diam', label: 'Diam' }, { value: 'bolak', label: 'Maju-mundur' }] }],
  Model,
};

export default box;
