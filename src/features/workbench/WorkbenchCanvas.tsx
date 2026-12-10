import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Cable, MousePointerClick, Tag } from 'lucide-react';
import { prefersReducedMotion } from '@/lib/utils';
import { sfx } from '@/features/ui/sfx';
import { useSimStore } from '@/features/simulation/store';
import type { Props } from '@/features/simulation/types';
import { useUiStore } from '@/features/ui/store';
import { getPart } from './parts';
import { PartNode } from './PartNode';
import { WireMesh } from './WireMesh';
import { dprFor, IllustrationStyle, SceneLights } from './SceneBase';
import { Callouts } from './Callouts';
import { pinPosByKey } from './geometry';
import { useProjectStore } from './store';

// Sudut tiga-perempat (mirip isometrik) agar papan dan kabel terlihat seperti ilustrasi.
const HOME_CAM = new THREE.Vector3(7, 11, 11);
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
    // Bingkai kamera ke semua komponen: titik tengah + jarak sesuai lebar rangkaian.
    const reset = () => {
      const comps = useProjectStore.getState().project.components;
      const xs = comps.map((c) => c.x), zs = comps.map((c) => c.z);
      const cx = comps.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
      const cz = comps.length ? (Math.min(...zs) + Math.max(...zs)) / 2 : 0;
      const span = comps.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) : 0;
      const aspect = (camera as THREE.PerspectiveCamera).aspect || 1.5;
      const k = Math.max(1, (span + 7) / 12) * Math.max(1, 1.3 / aspect);
      camera.position.set(cx + HOME_CAM.x * k, HOME_CAM.y * k, cz + HOME_CAM.z * k);
      const c = controls as unknown as { target: THREE.Vector3; update(): void } | null;
      c?.target.set(cx, 0, cz);
      c?.update();
    };
    reset();
    const off = useProjectStore.subscribe((s, prev) => { if (s.loadTick !== prev.loadTick) reset(); });
    window.addEventListener('iotlab:camera-reset', reset);
    return () => { tableHit.current = null; off(); window.removeEventListener('iotlab:camera-reset', reset); };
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
        <meshStandardMaterial color={dark ? '#16181e' : '#e6e8ee'} roughness={0.9} />
      </mesh>
      <Grid
        position={[0, 0.006, 0]}
        args={[82, 54]}
        cellSize={1}
        cellThickness={0.6}
        cellColor={dark ? '#23262f' : '#d2d5de'}
        sectionSize={5}
        sectionThickness={1}
        sectionColor={dark ? '#343947' : '#b9bdcc'}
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
    return new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#f59e0b', dashSize: 0.3, gapSize: 0.2, toneMapped: false }));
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

function Scene({ callouts }: { callouts: boolean }) {
  const quality = useUiStore((s) => s.quality);
  const dark = useUiStore((s) => s.theme === 'dark');
  const project = useProjectStore((s) => s.project);
  const selected = useProjectStore((s) => s.selected);
  const wireStart = useProjectStore((s) => s.wireStart);
  const dragging = useProjectStore((s) => s.dragging);
  const result = useSimStore((s) => s.result);
  const showFlow = useSimStore((s) => s.showFlow);
  const inputs = useSimStore((s) => s.inputsView);
  const loadTick = useProjectStore((s) => s.loadTick);
  // Komponen "jatuh" bergantian saat proyek dimuat; komponen baru jatuh sendiri.
  const load = useRef({ tick: 0, at: 0 });
  if (load.current.tick !== loadTick) load.current = { tick: loadTick, at: performance.now() };
  const motion = !prefersReducedMotion();
  const assembling = motion && performance.now() - load.current.at < 400;
  const n = project.components.length;
  const actions = useProjectStore.getState();

  const onSelect = useCallback((id: string) => actions.select({ kind: 'comp', id }), [actions]);
  const onSelectWire = useCallback((id: string) => actions.select({ kind: 'wire', id }), [actions]);
  const onInteract = useCallback((id: string, patch: Props) => useSimStore.getState().setInput(id, patch), []);
  const active = useMemo(() => new Set(result.activeNets), [result.activeNets]);
  const startPos = useMemo(() => (wireStart ? pinPosByKey(project.components, wireStart) : null), [wireStart, project.components]);

  return (
    <>
      <color attach="background" args={[dark ? '#0c0d11' : '#eef0f5']} />
      <fog attach="fog" args={[dark ? '#0c0d11' : '#eef0f5', 60, 130]} />
      <SceneLights quality={quality} />
      <IllustrationStyle quality={quality} />
      <Table dark={dark} onClick={() => (wireStart ? actions.cancelWire() : actions.select(null))} />
      {project.components.map((c, i) => {
        const def = getPart(c.type);
        if (!def) return null;
        return (
          <PartNode
            key={`${loadTick}:${c.id}`}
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
            dropDelay={motion ? (assembling ? i * 0.12 : 0) : null}
            onLand={sfx.pop}
          />
        );
      })}
      {project.wires.map((w, j) => {
        const a = pinPosByKey(project.components, w.from);
        const b = pinPosByKey(project.components, w.to);
        if (!a || !b) return null;
        return (
          <WireMesh
            key={`${loadTick}:${w.id}`}
            wire={w}
            a={a}
            b={b}
            selected={selected?.kind === 'wire' && selected.id === w.id}
            flowing={showFlow && active.has(result.pinNet[w.from])}
            onSelect={onSelectWire}
            drawDelay={motion ? (assembling ? n * 0.12 + 0.35 + j * 0.09 : 0) : null}
          />
        );
      })}
      <WirePreview start={startPos} />
      {callouts && !dragging && !wireStart && <Callouts comps={project.components} wires={project.wires} />}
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
  const [callouts, setCallouts] = useState(true);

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
          <Scene callouts={callouts} />
        </Suspense>
      </Canvas>
      <button
        type="button"
        onClick={() => setCallouts((v) => !v)}
        aria-pressed={callouts}
        className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full border bg-background/85 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition-colors hover:bg-accent aria-pressed:text-primary"
      >
        <Tag className="h-3.5 w-3.5" /> Label
      </button>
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
