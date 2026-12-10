import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid } from '@react-three/drei';
import * as THREE from 'three';
import { Brush, Cable, Copy, Focus, Minus, MousePointerClick, Plus, RotateCcw, RotateCw, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { PART_ICONS } from '@/features/ui/partIcons';
import { prefersReducedMotion } from '@/lib/utils';
import { sfx } from '@/features/ui/sfx';
import { useSimStore } from '@/features/simulation/store';
import type { Props } from '@/features/simulation/types';
import { useUiStore } from '@/features/ui/store';
import { getPart } from './parts';
import { liftOf } from './parts/breadboard.part';
import { SceneSensors, sceneLink } from './parts/scene';

// Properti skenario (mobil, kotak, matahari) membaca/menulis keadaan lewat jembatan ini.
sceneLink.comps = () => useProjectStore.getState().project.components;
sceneLink.states = () => useSimStore.getState().result.states as Record<string, Record<string, unknown>>;
sceneLink.setInput = (id, patch) => useSimStore.getState().setInput(id, patch);
sceneLink.clearInputs = (ids) => useSimStore.getState().clearInputs(ids);
import { PartNode } from './PartNode';
import { WireMesh } from './WireMesh';
import { dprFor, IllustrationStyle, SceneLights } from './SceneBase';
import { Callouts } from './Callouts';
import { pinPosByKey } from './geometry';
import { useProjectStore } from './store';
import { CameraRig, camRig, type Rig } from './CameraRig';

const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/** Titik di meja (y=0) di bawah koordinat layar; dipakai untuk drag-and-drop dari pustaka. */
export const tableHit: { current: ((x: number, y: number) => THREE.Vector3 | null) | null } = { current: null };

function Bridge() {
  const { camera, gl, size } = useThree();
  useEffect(() => {
    const ray = new THREE.Raycaster();
    tableHit.current = (cx, cy) => {
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      return ray.ray.intersectPlane(plane, new THREE.Vector3());
    };
    // Bingkai kamera ke semua komponen, dengan efek zoom masuk.
    const reset = () => {
      const comps = useProjectStore.getState().project.components;
      const xs = comps.map((c) => c.x), zs = comps.map((c) => c.z);
      const cx = comps.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
      const cz = comps.length ? (Math.min(...zs) + Math.max(...zs)) / 2 : 0;
      const span = comps.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) : 0;
      const el = gl.domElement;
      camRig.fit(cx, cz, span, el.clientWidth || size.width, el.clientHeight || size.height);
    };
    reset();
    const off = useProjectStore.subscribe((s, prev) => { if (s.loadTick !== prev.loadTick) reset(); });
    window.addEventListener('iotlab:camera-reset', reset);
    return () => { tableHit.current = null; off(); window.removeEventListener('iotlab:camera-reset', reset); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl]);
  return null;
}

/** Geser kamera dengan menyeret meja (bagian kosong). */
function startPan(e: { clientX: number; clientY: number; pointerId: number }) {
  let x = e.clientX, y = e.clientY;
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    camRig.panPixels(ev.clientX - x, ev.clientY - y);
    x = ev.clientX; y = ev.clientY;
    document.body.style.cursor = 'grabbing';
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    document.body.style.cursor = '';
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function Table({ dark, onClick }: { dark: boolean; onClick(p: THREE.Vector3): void }) {
  return (
    <group>
      <mesh
        position={[0, -0.6, 0]}
        receiveShadow
        onPointerDown={(e) => { if (e.button === 0 && !useProjectStore.getState().placing) startPan(e.nativeEvent); }}
        onClick={(e) => { if (e.delta < 5) onClick(e.point); }}
        onPointerMove={(e) => { previewTarget.copy(e.point); }}
        userData={{ noOutline: true }}
      >
        <boxGeometry args={[240, 1.2, 240]} />
        {/* Tanpa pencahayaan: warna meja rata persis seperti ilustrasi, tidak jadi abu-abu karena lampu. */}
        <meshBasicMaterial color={dark ? '#0a0a0a' : '#fafafa'} toneMapped={false} />
      </mesh>
      <Grid
        position={[0, 0.006, 0]}
        args={[82, 54]}
        cellSize={1}
        cellThickness={0.6}
        cellColor={dark ? '#191919' : '#e8e8e8'}
        sectionSize={5}
        sectionThickness={1}
        sectionColor={dark ? '#262626' : '#d6d6d6'}
        fadeDistance={110}
        fadeStrength={1.2}
      />
    </group>
  );
}

const previewTarget = new THREE.Vector3();
const ghostMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.35, depthWrite: false });
const ghostGeo = new THREE.BoxGeometry(1, 1, 1);

/** Bayangan komponen yang akan ditaruh, mengikuti kursor di meja. */
function PlacingGhost() {
  const placing = useProjectStore((s) => s.placing);
  const ref = useRef<THREE.Mesh>(null);
  const def = placing ? getPart(placing) : undefined;
  useFrame(() => { ref.current?.position.set(Math.round(previewTarget.x * 2) / 2, (def?.size[1] ?? 1) / 2, Math.round(previewTarget.z * 2) / 2); });
  if (!def) return null;
  return <mesh ref={ref} geometry={ghostGeo} material={ghostMat} scale={def.size} raycast={() => null} userData={{ noOutline: true }} />;
}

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
      <color attach="background" args={[dark ? '#0a0a0a' : '#fafafa']} />
      <SceneLights quality={quality} contact={false} />
      <IllustrationStyle quality={quality} />
      <Table
        dark={dark}
        onClick={(p) => {
          const { placing } = useProjectStore.getState();
          if (placing) { actions.addComponent(placing, p.x, p.z); actions.setPlacing(null); sfx.pop(); }
          else if (wireStart) actions.cancelWire();
          else actions.select(null);
        }}
      />
      <PlacingGhost />
      <SceneSensors />
      {project.components.map((c, i) => {
        const def = getPart(c.type);
        if (!def) return null;
        return (
          <PartNode
            key={`${loadTick}:${c.id}`}
            comp={c}
            lift={liftOf(c, project.components, getPart)}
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
      {callouts && !dragging && !wireStart && <Callouts comps={project.components} />}
      <CameraRig />
      <Bridge />
    </>
  );
}

function clearBench() {
  const st = useProjectStore.getState();
  const keep = st.project.components.filter((c) => c.type === 'esp32');
  if (keep.length === st.project.components.length && !st.project.wires.length) return;
  st.loadProject({ ...st.project, components: keep, wires: [] });
  toast('Meja dibersihkan', { description: 'Ctrl+Z untuk membatalkan.' });
}

const barBtn = 'flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors';

/** Aksi untuk komponen/kabel terpilih, selalu terlihat di atas meja: jelas cara memutar, menggandakan, dan menghapus. */
function SelectionBar({ comp }: { comp?: { id: string; type: string } }) {
  const a = useProjectStore.getState();
  const def = comp && getPart(comp.type);
  const Icon = (comp && PART_ICONS[comp.type]) || Cable;
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border bg-background/95 p-1 shadow-lg backdrop-blur" role="toolbar" aria-label="Aksi terpilih" data-testid="selection-bar">
      <span className="flex items-center gap-1.5 pl-2 pr-1 text-xs font-semibold"><Icon className="h-3.5 w-3.5 text-primary" />{def?.name ?? 'Kabel'}</span>
      {comp && (
        <>
          <button type="button" className={`${barBtn} hover:bg-accent`} onClick={() => a.rotate(comp.id)} title="Putar 90° (R)"><RotateCw className="h-3.5 w-3.5" /> Putar</button>
          <button type="button" className={`${barBtn} hover:bg-accent`} onClick={() => a.duplicate(comp.id)} title="Duplikat (Ctrl+D)"><Copy className="h-3.5 w-3.5" /> Duplikat</button>
        </>
      )}
      <button type="button" className={`${barBtn} bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground`} onClick={() => a.removeSelected()} title="Hapus (Delete)" data-testid="delete-selected">
        <Trash2 className="h-3.5 w-3.5" /> Hapus
      </button>
    </div>
  );
}

/** Tombol kamera (putar, zoom, bingkai). */
export function CameraToolbar({ rig, onHome }: { rig: Rig; onHome(): void }) {
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-full border bg-background/90 p-1 shadow-md backdrop-blur" role="toolbar" aria-label="Kamera">
      {([
        [RotateCcw, 'Putar kiri (Q)', () => rig.rotate(-1)],
        [RotateCw, 'Putar kanan (E)', () => rig.rotate(1)],
        [Minus, 'Perkecil', () => rig.zoomBy(1 / 1.3)],
        [Plus, 'Perbesar', () => rig.zoomBy(1.3)],
        [Focus, 'Bingkai semua', onHome],
      ] as const).map(([Icon, label, fn]) => (
        <button key={label} type="button" onClick={fn} aria-label={label} title={label} className="grid h-8 w-8 place-items-center rounded-full transition-colors hover:bg-accent hover:text-primary">
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}

export function WorkbenchCanvas() {
  const quality = useUiStore((s) => s.quality);
  const wireStart = useProjectStore((s) => s.wireStart);
  const empty = useProjectStore((s) => s.project.components.length === 0);
  const wrap = useRef<HTMLDivElement>(null);
  const [callouts, setCallouts] = useState(true);
  const selected = useProjectStore((s) => s.selected);
  const selComp = useProjectStore((s) => (s.selected?.kind === 'comp' ? s.project.components.find((c) => c.id === s.selected?.id) : undefined));
  const placing = useProjectStore((s) => s.placing);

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
      aria-label="Meja kerja 3D. Seret meja atau WASD untuk menggeser, Q dan E untuk memutar, gulir untuk zoom, klik pin untuk membuat kabel."
      onWheel={(e) => camRig.zoomBy(Math.exp(-e.deltaY * 0.0012))}
    >
      <Canvas
        shadows={quality === 'high'}
        dpr={dprFor(quality)}
        orthographic
        camera={{ position: [100, 115, 100], zoom: 30, near: 1, far: 900 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, powerPreference: 'high-performance' }}
        data-testid="bench-canvas"
      >
        <Suspense fallback={null}>
          <Scene callouts={callouts} />
        </Suspense>
      </Canvas>
      <div className="absolute right-3 top-3 z-20 flex gap-1.5">
      <button
        type="button"
        onClick={clearBench}
        title="Hapus semua komponen kecuali ESP32"
        className="flex items-center gap-1.5 rounded-full border bg-background/85 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <Brush className="h-3.5 w-3.5" /> Bersihkan
      </button>
      <button
        type="button"
        onClick={() => setCallouts((v) => !v)}
        aria-pressed={callouts}
        className="flex items-center gap-1.5 rounded-full border bg-background/85 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition-colors hover:bg-accent aria-pressed:text-primary"
      >
        <Tag className="h-3.5 w-3.5" /> Label
      </button>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5">
        {selected && !placing && !wireStart ? (
          <SelectionBar comp={selComp} />
        ) : (
          <p className="hidden rounded-full bg-foreground/85 px-3 py-1 text-[11px] font-semibold text-background sm:block">
            Seret atau WASD untuk menggeser · Q / E untuk memutar · Gulir untuk zoom
          </p>
        )}
        <CameraToolbar rig={camRig} onHome={() => window.dispatchEvent(new Event('iotlab:camera-reset'))} />
      </div>
      {placing && (
        <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background/90 px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur" role="status">
          <MousePointerClick className="h-3.5 w-3.5 text-primary" /> Klik meja untuk menaruh {getPart(placing)?.name} · <kbd className="rounded bg-muted px-1 font-mono">Esc</kbd> batal
        </div>
      )}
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
