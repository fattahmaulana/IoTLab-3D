import { Suspense, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { CameraRig, worldRig } from '@/features/workbench/CameraRig';
import { CameraToolbar } from '@/features/workbench/WorkbenchCanvas';
import * as THREE from 'three';
import { Camera, ImageDown, Info, RotateCcw } from 'lucide-react';
import type { WorldId } from '@/features/simulation/types';
import { useGameStore } from '@/features/missions/store';
import { useProjectStore } from '@/features/workbench/store';
import { dprFor, IllustrationStyle, SceneLights } from '@/features/workbench/SceneBase';
import { Button } from '@/features/ui/components/button';
import { Slider } from '@/features/ui/components/slider';
import { Switch } from '@/features/ui/components/switch';
import { Tip } from '@/features/ui/components/tooltip';
import { useUiStore } from '@/features/ui/store';
import { ScreenshotBridge } from './common';
import { GateWorld } from './GateWorld';
import { HomeWorld } from './HomeWorld';
import { RobotWorld } from './RobotWorld';
import { TrafficWorld } from './TrafficWorld';
import { useWorldUi } from './store';

export const WORLDS: { id: WorldId; title: string; needs: string; cams: string[] }[] = [
  { id: 'gate', title: 'Palang Parkir', needs: 'Servo → lengan palang · LED merah/hijau → lampu · Ultrasonik ← jarak mobil', cams: ['Bebas', 'Atas', 'Dekat'] },
  { id: 'robot', title: 'Mobil Robot', needs: 'L298N IN1/IN2 → roda kiri, IN3/IN4 → roda kanan · Ultrasonik ← jarak depan', cams: ['Bebas', 'Atas', 'Ikuti'] },
  { id: 'home', title: 'Rumah Pintar', needs: 'Modul LDR ← cahaya luar · LED ke-1 → ruang tamu, LED ke-2 → kamar (PWM didukung)', cams: ['Bebas', 'Atas', 'Dalam'] },
  { id: 'traffic', title: 'Lampu Lalu Lintas', needs: 'LED merah/kuning/hijau → tiang lampu · mobil berhenti saat lampu tidak hijau', cams: ['Bebas', 'Atas', 'Jalan'] },
];

function WorldScene({ world, cam }: { world: WorldId; cam: 0 | 1 | 2 }) {
  switch (world) {
    case 'gate': return <GateWorld cam={cam} />;
    case 'robot': return <RobotWorld cam={cam} />;
    case 'home': return <HomeWorld cam={cam} />;
    case 'traffic': return <TrafficWorld cam={cam} />;
  }
}

function Controls({ world }: { world: WorldId }) {
  const ui = useWorldUi();
  if (world === 'gate') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-medium">
          <Switch checked={ui.gateAuto} onCheckedChange={(v) => ui.set({ gateAuto: v })} aria-label="Mobil otomatis" /> Otomatis
        </label>
        {!ui.gateAuto && (
          <div className="flex w-48 items-center gap-2 text-xs">
            <span className="shrink-0">Posisi mobil</span>
            <Slider value={[ui.gatePos]} min={0} max={100} step={1} onValueChange={([v]) => ui.set({ gatePos: v })} thumbLabel="Posisi mobil" />
          </div>
        )}
      </div>
    );
  }
  if (world === 'home') {
    return (
      <div className="flex w-64 items-center gap-2 text-xs">
        <span className="shrink-0">☀️ Siang</span>
        <Slider value={[ui.night]} min={0} max={100} step={1} onValueChange={([v]) => ui.set({ night: v })} thumbLabel="Waktu siang ke malam" />
        <span className="shrink-0">Malam 🌙</span>
      </div>
    );
  }
  return null;
}

/** Seret untuk menggeser kamera dunia (tidak ada objek yang diseret di Dunia 3D). */
function dragPan(e: PointerEvent) {
  let x = e.clientX, y = e.clientY;
  const move = (ev: PointerEvent) => { worldRig.panPixels(ev.clientX - x, ev.clientY - y); x = ev.clientX; y = ev.clientY; };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

export function WorldView() {
  const world = useProjectStore((s) => s.project.world);
  const setWorld = useProjectStore((s) => s.setWorld);
  const quality = useUiStore((s) => s.quality);
  const { cam, resetTick, readout, set } = useWorldUi();
  const meta = WORLDS.find((w) => w.id === world)!;

  useEffect(() => { useGameStore.getState().visitWorld(world); }, [world]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b bg-card/60 px-3 py-2">
        <div role="radiogroup" aria-label="Pilih skenario" className="flex flex-wrap gap-1">
          {WORLDS.map((w) => (
            <Button key={w.id} role="radio" aria-checked={w.id === world} size="sm" variant={w.id === world ? 'secondary' : 'ghost'} onClick={() => setWorld(w.id)}>
              {w.title}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Controls world={world} />
          <Tip label="Reset skenario"><Button size="iconSm" variant="ghost" aria-label="Reset skenario" onClick={() => set({ resetTick: resetTick + 1 })}><RotateCcw /></Button></Tip>
          <Tip label={`Kamera: ${meta.cams[cam]}`}>
            <Button size="sm" variant="ghost" aria-label="Ganti kamera" onClick={() => set({ cam: ((cam + 1) % 3) as 0 | 1 | 2 })}><Camera /> {meta.cams[cam]}</Button>
          </Tip>
          <Tip label="Simpan screenshot"><Button size="iconSm" variant="ghost" aria-label="Simpan screenshot" onClick={() => window.dispatchEvent(new Event('iotlab:screenshot'))}><ImageDown /></Button></Tip>
        </div>
      </div>
      <div className="relative min-h-0 flex-1" onWheel={(e) => worldRig.zoomBy(Math.exp(-e.deltaY * 0.0012))} onPointerDown={(e) => { if (e.button === 0) dragPan(e.nativeEvent); }}>
        <Canvas
          key={world}
          shadows={quality !== 'low'}
          dpr={dprFor(quality)}
          orthographic
          camera={{ position: [100, 115, 100], zoom: 20, near: 1, far: 900 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, preserveDrawingBuffer: true }}
          data-testid="world-canvas"
        >
          <color attach="background" args={['#a9d2f5']} />
          <Suspense fallback={null}>
            {world !== 'home' && <SceneLights quality={quality} contact={false} />}
            <WorldScene world={world} cam={cam} />
            <IllustrationStyle quality={quality} />
          </Suspense>
          <CameraRig rig={worldRig} />
          <ScreenshotBridge name={world} />
        </Canvas>
        <div className="absolute bottom-3 right-3 z-20">
          <CameraToolbar rig={worldRig} onHome={() => window.dispatchEvent(new Event('iotlab:world-home'))} />
        </div>
        <div className="pointer-events-none absolute bottom-3 left-3 right-56 flex flex-col items-start gap-1.5">
          {readout && <div className="rounded-md bg-background/85 px-2.5 py-1 font-mono text-xs shadow-sm backdrop-blur" aria-live="polite" data-testid="world-readout">{readout}</div>}
          <div className="flex items-start gap-1.5 rounded-md bg-background/85 px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" /> {meta.needs}
          </div>
        </div>
      </div>
    </div>
  );
}
