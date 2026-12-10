import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Wire } from '@/features/simulation/types';
import { hashString, wireCurve } from './geometry';
import { OUTLINE, outlineGeo } from './parts/shared';

const tipGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.3, 16);
const housingGeo = new THREE.BoxGeometry(0.2, 0.42, 0.2);
const tipMat = new THREE.MeshStandardMaterial({ color: '#d7d9de', metalness: 1, roughness: 0.25 });
const housingMat = new THREE.MeshStandardMaterial({ color: '#202024', roughness: 0.6 });
const dotGeo = new THREE.SphereGeometry(0.07, 16, 12);
const dotMat = new THREE.MeshBasicMaterial({ color: '#fff7a8', toneMapped: false });
const DOTS = 4;
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

interface Props {
  wire: Wire;
  a: THREE.Vector3;
  b: THREE.Vector3;
  selected: boolean;
  flowing: boolean;
  /** Detik sebelum animasi "kabel tergambar" dimulai; null = langsung utuh. */
  drawDelay: number | null;
  onSelect(id: string): void;
}

function End({ p }: { p: THREE.Vector3 }) {
  return (
    <group position={p}>
      <mesh geometry={tipGeo} material={tipMat} position={[0, 0.12, 0]} />
      <mesh geometry={housingGeo} material={housingMat} position={[0, 0.45, 0]} castShadow />
    </group>
  );
}

export const WireMesh = memo(function WireMesh({ wire, a, b, selected, flowing, drawDelay, onSelect }: Props) {
  const [hover, setHover] = useState(false);
  // Hanya dibangun ulang bila ujung kabel benar-benar berpindah.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const curve = useMemo(() => wireCurve(a, b, hashString(wire.id)), [a.x, a.y, a.z, b.x, b.y, b.z, wire.id]);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 64, 0.055, 12, false), [curve]);
  const hitGeo = useMemo(() => new THREE.TubeGeometry(curve, 24, 0.16, 6, false), [curve]);
  useEffect(() => () => { geo.dispose(); hitGeo.dispose(); }, [geo, hitGeo]);
  const line = useMemo(() => outlineGeo(geo), [geo]);
  const dots = useRef<THREE.Group>(null);
  const draw = useRef(drawDelay === null ? 1 : -drawDelay);
  const ends = useRef<THREE.Group>(null);

  useFrame(({ clock }, dt) => {
    if (draw.current < 1) {
      draw.current = Math.min(1, draw.current + dt / 0.45);
      const k = Math.max(0, draw.current);
      const eased = 1 - (1 - k) ** 3;
      geo.setDrawRange(0, Math.floor((geo.index?.count ?? 0) * eased / 3) * 3);
      line.setDrawRange(0, Math.floor((line.index?.count ?? 0) * eased / 3) * 3);
      if (ends.current) ends.current.visible = k > 0;
    } else if (geo.drawRange.count !== Infinity) {
      geo.setDrawRange(0, Infinity);
      line.setDrawRange(0, Infinity);
    }
    if (!dots.current || !flowing) return;
    const t = clock.elapsedTime * 0.35;
    dots.current.children.forEach((m, i) => m.position.copy(curve.getPointAt((t + i / DOTS) % 1)));
  });

  return (
    <group>
      <mesh geometry={geo} castShadow userData={{ noOutline: true }}>
        <mesh geometry={line} material={OUTLINE} raycast={() => null} userData={{ isOutline: true }} />
        <meshStandardMaterial
          color={wire.color}
          roughness={0.45}
          emissive={selected ? '#f59e0b' : hover ? '#555' : '#000'}
          emissiveIntensity={selected ? 0.8 : 0.4}
        />
      </mesh>
      <mesh
        geometry={hitGeo}
        material={hitMat}
        onClick={(e) => { e.stopPropagation(); onSelect(wire.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      />
      <group ref={ends} visible={draw.current > 0}>
        <End p={a} />
        <End p={b} />
      </group>
      {flowing && (
        <group ref={dots}>
          {Array.from({ length: DOTS }, (_, i) => <mesh key={i} geometry={dotGeo} material={dotMat} />)}
        </group>
      )}
    </group>
  );
});
