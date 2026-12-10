import { memo, useState } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { PinDef, PinRole } from '@/features/simulation/types';

export const PIN_COLORS: Record<PinRole, string> = {
  power: '#ef4444',
  gnd: '#18181b',
  digital: '#3b82f6',
  analog: '#eab308',
  passive: '#a1a1aa',
};

const geo = new THREE.SphereGeometry(0.055, 12, 8);
// Area klik tak terlihat yang lebih besar dari titik pin, agar mudah diklik meski titiknya kecil.
const hitGeo = new THREE.SphereGeometry(0.16, 8, 6);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
const ringGeo = new THREE.TorusGeometry(0.16, 0.025, 8, 24);
const mats = Object.fromEntries(
  Object.entries(PIN_COLORS).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.1, emissive: c, emissiveIntensity: k === 'gnd' ? 0 : 0.25 })]),
) as Record<PinRole, THREE.MeshStandardMaterial>;
const ringMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', toneMapped: false });

interface Props {
  pin: PinDef;
  pinKey: string;
  isStart: boolean;
  wiring: boolean;
  onPick(key: string): void;
}

export const PinMarker = memo(function PinMarker({ pin, pinKey, isStart, wiring, onPick }: Props) {
  const [hover, setHover] = useState(false);
  const scale = hover ? 2.6 : wiring ? 1.6 : 1;
  return (
    <group position={pin.pos}>
      <mesh geometry={geo} material={mats[pin.role]} scale={scale} userData={{ noOutline: true }} raycast={() => null} />
      <mesh
        geometry={hitGeo}
        material={hitMat}
        userData={{ noOutline: true }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'crosshair'; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onPick(pinKey); }}
      />
      {isStart && <mesh geometry={ringGeo} material={ringMat} rotation={[Math.PI / 2, 0, 0]} />}
      {hover && (
        <Html position={[0, 0.35, 0]} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
          <div className="w-max max-w-[220px] -translate-y-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-lg">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="inline-block h-2 w-2 rounded-full ring-1 ring-border" style={{ background: PIN_COLORS[pin.role] }} />
              {pin.label}
            </div>
            <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{pin.desc}</div>
          </div>
        </Html>
      )}
    </group>
  );
});
