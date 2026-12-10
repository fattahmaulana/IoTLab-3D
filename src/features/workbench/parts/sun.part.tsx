import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelProps, PartDef } from '@/features/simulation/types';
import { Box, Cyl, M } from './shared';
import { clearWritten, sceneLink, sky, writeInput } from './scene';

/** Siang & malam berganti terus; tingkat cahayanya dibaca semua sensor cahaya (LDR) di meja. */
const DAY = 24; // detik per satu hari
const sunMat = new THREE.MeshStandardMaterial({ color: '#ffc83d', emissive: '#ffb000', emissiveIntensity: 1, toneMapped: false });
const SUN = new THREE.Color('#ffc83d');
const MOON = new THREE.Color('#c9d1e3');

export const lightAt = (t: number) => Math.round(50 + 50 * Math.cos((t / DAY) * Math.PI * 2));

function Model({ props }: ModelProps) {
  const t = useRef(0);
  const last = useRef(0);
  const label = useRef<HTMLSpanElement>(null);
  const disc = useRef<THREE.Mesh>(null);
  useEffect(() => () => { clearWritten('light'); sky.daylight = null; }, []);
  useFrame((_, dt) => {
    if (props.paused !== 'ya') t.current += Math.min(dt, 0.05);
    const light = lightAt(t.current);
    sky.daylight = light / 100;
    sunMat.color.copy(MOON).lerp(SUN, light / 100);
    sunMat.emissiveIntensity = (light / 100) * 1.2;
    if (disc.current) disc.current.position.y = 2.2 + (light / 100) * 0.8;
    if (label.current) label.current.textContent = `${light >= 50 ? '☀ Siang' : '☾ Malam'} · cahaya ${light}%`;
    last.current += dt;
    if (last.current < 0.2) return;
    last.current = 0;
    for (const c of sceneLink.comps()) if (c.type === 'ldr') writeInput(c.id, 'light', light);
  });
  return (
    <group>
      <Box p={[0, 0.08, 0]} s={[1.4, 0.16, 1.4]} m={M.darkPlastic} round={0.3} />
      <Cyl p={[0, 1.3, 0]} r={0.06} h={2.4} m={M.metal} />
      <mesh ref={disc} position={[0, 2.6, 0]} material={sunMat} castShadow>
        <sphereGeometry args={[0.55, 40, 28]} />
      </mesh>
      <Html position={[0, 0.5, 0.9]} center pointerEvents="none" zIndexRange={[9, 0]}>
        <span ref={label} className="whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[11px] font-semibold text-background shadow" />
      </Html>
    </group>
  );
}

const sun: PartDef = {
  type: 'sun',
  name: 'Siang & Malam',
  category: 'prop',
  description: 'Matahari dan bulan bergantian setiap 24 detik. Semua sensor cahaya (LDR) di meja membaca terangnya.',
  keywords: ['matahari', 'bulan', 'siang', 'malam', 'cahaya', 'sun', 'skenario'],
  pins: [],
  size: [1.6, 3.4, 1.6],
  defaultProps: { paused: 'tidak' },
  controls: [{ key: 'paused', label: 'Hentikan waktu', kind: 'select', options: [{ value: 'tidak', label: 'Tidak' }, { value: 'ya', label: 'Ya' }] }],
  Model,
};

export default sun;
