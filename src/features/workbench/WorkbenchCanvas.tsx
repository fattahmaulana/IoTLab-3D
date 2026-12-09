import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Cable, MousePointerClick } from 'lucide-react';
import { useSimStore } from '@/features/simulation/store';
import type { Props } from '@/features/simulation/types';
import { useUiStore } from '@/features/ui/store';
import { getPart } from './parts';
import { PartNode } from './PartNode';
import { WireMesh } from './WireMesh';
import { dprFor, SceneLights } from './SceneBase';
import { pinPosByKey } from './geometry';
import { useProjectStore } from './store';

const HOME_CAM = new THREE.Vector3(1.5, 14, 13.5);
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** Titik di meja (y=0) di bawah koordinat layar; dipakai untuk drag-and-drop dari pustaka. */
export const tableHit: { current: ((x: number, y: number) => THREE.Vector3 | null) | null } = { current: null };

function Bridge() {
  const { camera, gl, controls } = useThree();
  useEffect(() => {
    const ray = new THREE.Raycaster();
    tableHit.current = (cx, cy) => {
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      return ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    const reset = () => {
      camera.position.copy(HOME_CAM);
      const c = controls as unknown as { target: THREE.Vector3; update(): void } | null;
      c?.target.set(0, 0, 0);
      c?.update();
    };
    window.addEventListener('iotlab:camera-reset', reset);
    return () => { tableHit.current = null; window.removeEventListener('iotlab:camera-reset', reset); };
  }, [camera, gl, controls]);
  return null;
}

function Table({ dark, onClick }: { dark: boolean; onClick(): void }) {
  return (
    <group>
      <mesh
        position={[0, -0.6, 0]}
        receiveShadow
        onClick={(e) => { if (e.delta < 5) onClick(); }}
        onPointerMove={(e) => { previewTarget.copy(e.point); }}
      >
        <boxGeometry args={[84, 1.2, 56]} />
        <meshStandardMaterial color={dark ? '#23252e' : '#e6e8ee'} roughness={0.85} />
      </mesh>
      <Grid
        position={[0, 0.006, 0]}
        args={[82, 54]}
        cellSize={1}
        cellThickness={0.6}
        cellColor={dark ? '#30323d' : '#d2d5de'}
        sectionSize={5}
        sectionThickness={1}
        sectionColor={dark ? '#41445a' : '#b9bdcc'}
        fadeDistance={110}
        fadeStrength={1.2}
      />
    </group>
  );
}

const previewTarget = new THREE.Vector3();

function WirePreview({ start }: { start: THREE.Vector3 | null }) {
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    return new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#7c7cf5', dashSize: 0.3, gapSize: 0.2, toneMapped: false }));
  }, []);
  useEffect(() => () => line.geometry.dispose(), [line]);
  useFrame(() => {
    if (!start) return;
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, start.x, start.y, start.z);
    pos.setXYZ(1, previewTarget.x, previewTarget.y + 0.2, previewTarget.z);
    pos.needsUpdate = true;
    line.computeLineDistances();
  });
  if (!start) return null;
  return <primitive object={line} />;
}

function Scene() {
  const quality = useUiStore((s) => s.quality);
  const dark = useUiStore((s) => s.theme === 'dark');
  const project = useProjectStore((s) => s.project);
  const selected = useProjectStore((s) => s.selected);
  const wireStart = useProjectStore((s) => s.wireStart);
  const dragging = useProjectStore((s) => s.dragging);
  const result = useSimStore((s) => s.result);
  const showFlow = useSimStore((s) => s.showFlow);
  const inputs = useSimStore((s) => s.inputsView);
  const actions = useProjectStore.getState();

  const onSelect = useCallback((id: string) => actions.select({ kind: 'comp', id }), [actions]);
  const onSelectWire = useCallback((id: string) => actions.select({ kind: 'wire', id }), [actions]);
  const onInteract = useCallback((id: string, patch: Props) => useSimStore.getState().setInput(id, patch), []);
  const active = useMemo(() => new Set(result.activeNets), [result.activeNets]);
  const startPos = useMemo(() => (wireStart ? pinPosByKey(project.components, wireStart) : null), [wireStart, project.components]);

  return (
    <>
      <color attach="background" args={[dark ? '#14151b' : '#eef0f5']} />
      <fog attach="fog" args={[dark ? '#14151b' : '#eef0f5', 70, 140]} />
      <SceneLights quality={quality} />
      <Table dark={dark} onClick={() => (wireStart ? actions.cancelWire() : actions.select(null))} />
      {project.components.map((c) => {
        const def = getPart(c.type);
        if (!def) return null;
        return (
          <PartNode
            key={c.id}
            comp={c}
            def={def}
            props={{ ...def.defaultProps, ...c.props, ...inputs[c.id] }}
            state={result.states[c.id] ?? {}}
            selected={selected?.kind === 'comp' && selected.id === c.id}
            wireStart={wireStart}
            onSelect={onSelect}
            onMove={actions.moveComponent}
            onDrag={actions.setDragging}
            onPin={actions.clickPin}
            onInteract={onInteract}
          />
        );
      })}
      {project.wires.map((w) => {
        const a = pinPosByKey(project.components, w.from);
        const b = pinPosByKey(project.components, w.to);
        if (!a || !b) return null;
        return (
          <WireMesh
            key={w.id}
            wire={w}
            a={a}
            b={b}
            selected={selected?.kind === 'wire' && selected.id === w.id}
            flowing={showFlow && active.has(result.pinNet[w.from])}
            onSelect={onSelectWire}
          />
        );
      })}
      <WirePreview start={startPos} />
      <OrbitControls makeDefault enabled={!dragging} enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={95} />
      <Bridge />
    </>
  );
}

export function WorkbenchCanvas() {
  const quality = useUiStore((s) => s.quality);
  const wireStart = useProjectStore((s) => s.wireStart);
  const empty = useProjectStore((s) => s.project.components.length === 0);
  const wrap = useRef<HTMLDivElement>(null);

  const onDrop = (e: React.DragEvent) => {
    const type = e.dataTransfer.getData('application/x-iotlab-part');
    if (!type) return;
    e.preventDefault();
    const p = tableHit.current?.(e.clientX, e.clientY);
    useProjectStore.getState().addComponent(type, p?.x, p?.z);
  };

  return (
    <div
      ref={wrap}
      className="relative h-full w-full"
      onDragOver={(e) => { if (e.dataTransfer.types.includes('application/x-iotlab-part')) e.preventDefault(); }}
      onDrop={onDrop}
      role="application"
      aria-label="Meja kerja 3D. Seret untuk memutar kamera, scroll untuk zoom, klik pin untuk membuat kabel."
    >
      <Canvas
        shadows={quality === 'high'}
        dpr={dprFor(quality)}
        camera={{ position: HOME_CAM.toArray(), fov: 38, near: 0.1, far: 400 }}
        gl={{ antialias: quality !== 'low', toneMapping: THREE.ACESFilmicToneMapping, powerPreference: 'high-performance' }}
        data-testid="bench-canvas"
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
      {wireStart && (
        <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background/90 px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur" role="status">
          <Cable className="h-3.5 w-3.5 text-primary" /> Klik pin tujuan untuk menyambung kabel · <kbd className="rounded bg-muted px-1 font-mono">Esc</kbd> batal
        </div>
      )}
      {empty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-xl border bg-background/90 px-5 py-4 text-center shadow-sm backdrop-blur">
            <MousePointerClick className="mx-auto mb-2 h-6 w-6 text-primary" />
            <p className="text-sm font-semibold">Meja masih kosong</p>
            <p className="text-xs text-muted-foreground">Klik atau seret komponen dari panel kiri, atau pilih template.</p>
          </div>
        </div>
      )}
    </div>
  );
}
