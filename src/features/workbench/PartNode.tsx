import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { pinKey } from '@/features/simulation/pins';
import type { PartDef, PlacedComponent, Props } from '@/features/simulation/types';
import { PinMarker } from './PinMarker';

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const selMat = new THREE.LineBasicMaterial({ color: '#7c7cf5', toneMapped: false });
const hoverMat = new THREE.LineBasicMaterial({ color: '#a5a6f6', transparent: true, opacity: 0.5, toneMapped: false });

interface Props3D {
  comp: PlacedComponent;
  def: PartDef;
  state: Record<string, unknown>;
  props: Props;
  selected: boolean;
  wireStart: string | null;
  onSelect(id: string): void;
  onMove(id: string, x: number, z: number): void;
  onDrag(d: boolean): void;
  onPin(key: string): void;
  onInteract(id: string, patch: Props): void;
}

export const PartNode = memo(function PartNode({ comp, def, state, props, selected, wireStart, onSelect, onMove, onDrag, onPin, onInteract }: Props3D) {
  const drag = useRef<{ dx: number; dz: number } | null>(null);
  const [hover, setHover] = useState(false);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const [w, h, d] = def.size;

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(comp.id);
    if (!e.ray.intersectPlane(plane, hit)) return;
    drag.current = { dx: comp.x - hit.x, dz: comp.z - hit.z };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    onDrag(true);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current || !e.ray.intersectPlane(plane, hit)) return;
    onMove(comp.id, THREE.MathUtils.clamp(hit.x + drag.current.dx, -40, 40), THREE.MathUtils.clamp(hit.z + drag.current.dz, -26, 26));
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    onDrag(false);
  };
  const interact = useCallback((patch: Props) => onInteract(comp.id, patch), [comp.id, onInteract]);

  return (
    <group position={[comp.x, 0, comp.z]} rotation={[0, (comp.rot * Math.PI) / 2, 0]}>
      <group
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      >
        <def.Model props={props} state={state} selected={selected} interact={interact} />
      </group>
      {(selected || hover) && (
        <lineSegments geometry={boxGeo} material={selected ? selMat : hoverMat} position={[0, h / 2, 0]} scale={[w + 0.3, h + 0.2, d + 0.3]} />
      )}
      {def.pins.map((p) => {
        const key = pinKey(comp.id, p.id);
        return <PinMarker key={p.id} pin={p} pinKey={key} isStart={wireStart === key} wiring={!!wireStart} onPick={onPin} />;
      })}
    </group>
  );
});
