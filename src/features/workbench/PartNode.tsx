import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { pinKey } from '@/features/simulation/pins';
import { Html } from '@react-three/drei';
import type { PartDef, PinDef, PlacedComponent, Props } from '@/features/simulation/types';
import { PinMarker } from './PinMarker';
import { camRig } from './CameraRig';

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const selMat = new THREE.LineBasicMaterial({ color: '#3d4bff', toneMapped: false });
// Bayangan lembut (blur) di bawah komponen: tekstur kotak kabur, jauh lebih ringan dari bayangan real-time.
const shadowTex = (() => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  g.shadowColor = 'rgba(0,0,0,1)';
  g.shadowBlur = 22;
  g.shadowOffsetX = 200; // gambar kotak di luar kanvas, hanya bayangannya yang tampak
  g.fillRect(28 - 200, 28, 72, 72);
  return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.MeshBasicMaterial({ color: '#2a1d0e', map: shadowTex, transparent: true, opacity: 0.26, depthWrite: false });
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const hoverMat = new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.5, toneMapped: false });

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
  /** Detik sebelum komponen "jatuh" ke meja saat dirakit; null = langsung di tempat. */
  dropDelay: number | null;
  onLand?(): void;
  /** Tinggi duduk (mis. di atas breadboard). */
  lift: number;
}

// Naik sedikit melewati target lalu kembali: kesan "mendarat" yang hidup.
const easeOutBack = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;

export const PartNode = memo(function PartNode({ comp, def, state, props, selected, wireStart, onSelect, onMove, onDrag, onPin, onInteract, dropDelay, onLand, lift }: Props3D) {
  const drag = useRef<{ dx: number; dz: number; sx: number; sz: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState(false);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const [w, h, d] = def.size;
  const body = useRef<THREE.Group>(null);
  const t = useRef(dropDelay === null ? 1 : -dropDelay);
  useFrame((_, dt) => {
    if (t.current >= 1 || !body.current) return;
    t.current = Math.min(1, t.current + dt / 0.55);
    const k = Math.max(0, t.current);
    const e = easeOutBack(k);
    body.current.visible = t.current > 0;
    body.current.position.y = (1 - e) * 4;
    body.current.scale.setScalar(0.55 + 0.45 * Math.min(1.08, e));
    if (t.current >= 1) onLand?.();
  });

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(comp.id);
    if (!e.ray.intersectPlane(plane, hit)) return;
    drag.current = { dx: comp.x - hit.x, dz: comp.z - hit.z, sx: hit.x, sz: hit.z, moved: false };
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    onDrag(true);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current || !e.ray.intersectPlane(plane, hit)) return;
    if (Math.hypot(hit.x - drag.current.sx, hit.z - drag.current.sz) > 0.15) drag.current.moved = true;
    if (!drag.current.moved) return;
    onMove(comp.id, THREE.MathUtils.clamp(hit.x + drag.current.dx, -40, 40), THREE.MathUtils.clamp(hit.z + drag.current.dz, -26, 26));
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    if (!drag.current.moved && !def.pinPicker) camRig.focus(comp.x, comp.z, Math.max(w, d)); // klik (bukan seret): zoom ke komponen
    drag.current = null;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    onDrag(false);
  };
  const interact = useCallback((patch: Props) => onInteract(comp.id, patch), [comp.id, onInteract]);

  return (
    <group position={[comp.x, lift, comp.z]} rotation={[0, (comp.rot * Math.PI) / 2, 0]}>
      <mesh geometry={shadowGeo} material={shadowMat} position={[0.25, 0.015, 0.3]} scale={[w * 1.55 + 0.4, 1, d * 1.55 + 0.4]} raycast={() => null} userData={{ noOutline: true }} />
      <group ref={body} visible={dropDelay === null}>
      <group
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        // Klik tidak boleh tembus ke meja: meja akan membatalkan pilihan.
        onClick={(e) => e.stopPropagation()}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      >
        <def.Model id={comp.id} props={props} state={state} selected={selected} interact={interact} />
        {def.pinPicker && <PinPicker comp={comp} def={def} wireStart={wireStart} onPick={onPin} />}
      </group>
      {(selected || hover) && (
        <lineSegments geometry={boxGeo} material={selected ? selMat : hoverMat} position={[0, h / 2, 0]} scale={[w + 0.3, h + 0.2, d + 0.3]} />
      )}
      {!def.pinPicker && def.pins.map((p) => {
        const key = pinKey(comp.id, p.id);
        return <PinMarker key={p.id} pin={p} pinKey={key} isStart={wireStart === key} wiring={!!wireStart} onPick={onPin} />;
      })}
      </group>
    </group>
  );
});

const pickGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const pickMat = new THREE.MeshBasicMaterial({ visible: false });
const dotGeo = new THREE.SphereGeometry(0.09, 16, 12);
const dotMat = new THREE.MeshBasicMaterial({ color: '#3d4bff', toneMapped: false });

/** Pemilih lubang untuk komponen berpin rapat (breadboard): satu bidang tak terlihat, lubang terdekat disorot. */
function PinPicker({ comp, def, wireStart, onPick }: { comp: PlacedComponent; def: PartDef; wireStart: string | null; onPick(key: string): void }) {
  const ref = useRef<THREE.Group>(null);
  const [hover, setHover] = useState<PinDef | null>(null);
  const top = def.pins[0].pos[1];
  const nearest = (point: THREE.Vector3) => {
    const p = ref.current!.worldToLocal(point.clone());
    let best: PinDef | null = null;
    let bd = 0.25;
    for (const pin of def.pins) {
      const dd = Math.hypot(pin.pos[0] - p.x, pin.pos[2] - p.z);
      if (dd < bd) { bd = dd; best = pin; }
    }
    return best;
  };
  const start = wireStart?.startsWith(`${comp.id}:`) ? def.pins.find((p) => `${comp.id}:${p.id}` === wireStart) : undefined;
  return (
    <group ref={ref}>
      <mesh
        geometry={pickGeo}
        material={pickMat}
        position={[0, top + 0.01, 0]}
        scale={[def.size[0], 1, def.size[2]]}
        userData={{ noOutline: true }}
        onPointerMove={(e) => { const h = nearest(e.point); setHover((o) => (o === h ? o : h)); document.body.style.cursor = h ? 'crosshair' : 'grab'; }}
        onPointerOut={() => setHover(null)}
        onClick={(e) => {
          if (e.delta > 4) return;
          const h = nearest(e.point);
          if (!h) return;
          e.stopPropagation();
          onPick(pinKey(comp.id, h.id));
        }}
      />
      {[hover, start].map((p, i) => p && (
        <mesh key={i} geometry={dotGeo} material={dotMat} position={p.pos} raycast={() => null} userData={{ noOutline: true }} />
      ))}
      {hover && (
        <Html position={[hover.pos[0], top + 0.4, hover.pos[2]]} center zIndexRange={[40, 0]} style={{ pointerEvents: 'none' }}>
          <div className="w-max max-w-[220px] -translate-y-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-lg">
            <div className="text-xs font-semibold">{hover.label}</div>
            <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{hover.desc}</div>
          </div>
        </Html>
      )}
    </group>
  );
}
