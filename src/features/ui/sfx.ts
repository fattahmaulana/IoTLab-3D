import { useGameStore } from '@/features/missions/store';
import { useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';

// Efek suara disintesis langsung dengan WebAudio: tanpa berkas audio, ukuran bundle tetap kecil.
let ctx: AudioContext | null = null;

function audio() {
  if (useSimStore.getState().muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'sine', gain = 0.07, to?: number) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  pop: () => tone(520, 0, 0.09, 'sine', 0.05, 820),
  wire: () => { tone(900, 0, 0.04, 'triangle', 0.05); tone(1350, 0.05, 0.06, 'triangle', 0.05); },
  remove: () => tone(320, 0, 0.14, 'sine', 0.06, 140),
  run: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.12, 'triangle', 0.05)),
  stop: () => tone(620, 0, 0.14, 'triangle', 0.05, 310),
  success: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, i === 3 ? 0.4 : 0.14, 'triangle', 0.06)),
  error: () => { tone(196, 0, 0.12, 'square', 0.03); tone(165, 0.13, 0.16, 'square', 0.03); },
};

/** Bunyikan efek saat keadaan aplikasi berubah; dipanggil sekali dari App. Mengembalikan fungsi pelepas. */
export function installSfx() {
  const offProject = useProjectStore.subscribe((s, prev) => {
    if (s.loadTick !== prev.loadTick) return; // perakitan template memakai bunyi "pop" per komponen
    const p = s.project, q = prev.project;
    if (p.wires.length > q.wires.length) sfx.wire();
    else if (p.components.length < q.components.length || p.wires.length < q.wires.length) sfx.remove();
  });
  const offSim = useSimStore.subscribe((s, prev) => {
    if (s.error && s.error !== prev.error) sfx.error();
    else if (s.status === 'running' && prev.status === 'idle') sfx.run();
    else if (s.status === 'idle' && prev.status !== 'idle' && !s.error) sfx.stop();
  });
  const offGame = useGameStore.subscribe((s, prev) => { if (s.points > prev.points) sfx.success(); });
  return () => { offProject(); offSim(); offGame(); };
}
