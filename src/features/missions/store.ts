import { create } from 'zustand';
import { toast } from 'sonner';
import { useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import type { WorldId } from '@/features/simulation/types';
import { storage } from '@/lib/utils';
import { missions, type Level } from './missions';
import { emptyObservations, observe, observeSerial, type Observations } from './observe';

export const BADGES: Record<string, { title: string; desc: string; icon: string }> = {
  'first-light': { title: 'Cahaya Pertama', desc: 'Menyalakan LED pertama.', icon: '💡' },
  'three-missions': { title: 'Perakit Andal', desc: 'Menyelesaikan 3 misi.', icon: '🔧' },
  'beginner': { title: 'Lulus Pemula', desc: 'Semua misi Pemula selesai.', icon: '🎓' },
  'safe-tech': { title: 'Teknisi Aman', desc: 'Menyelesaikan misi tanpa LED terbakar.', icon: '🛡️' },
  'explorer': { title: 'Penjelajah Dunia', desc: 'Membuka keempat Dunia 3D.', icon: '🌍' },
  'streak3': { title: 'Rajin 3 Hari', desc: 'Belajar 3 hari berturut-turut.', icon: '🔥' },
  'master': { title: 'Insinyur Muda', desc: 'Semua misi selesai.', icon: '🏆' },
};

export const POINTS_PER_LEVEL = 250;
export const levelOf = (points: number) => 1 + Math.floor(points / POINTS_PER_LEVEL);

interface Saved {
  points: number;
  completed: string[];
  badges: string[];
  streak: number;
  lastDay: string;
  worlds: WorldId[];
  onboarded: boolean;
}

interface GameState extends Saved {
  activeId: string | null;
  obs: Observations;
  justCompleted: string | null;
  start(id: string, loadStarter: boolean): void;
  visitWorld(w: WorldId): void;
  finishOnboarding(): void;
  set(p: Partial<GameState>): void;
}

const KEY = 'iotlab.game';
const today = () => new Date().toLocaleDateString('sv');
const yesterday = () => new Date(Date.now() - 86400000).toLocaleDateString('sv');

function loadSaved(): Saved {
  const s = storage.get<Partial<Saved>>(KEY, {});
  const base: Saved = { points: 0, completed: [], badges: [], streak: 0, lastDay: '', worlds: [], onboarded: false, ...s };
  // Streak harian: lanjut bila kemarin aktif, mulai lagi dari 1 bila terputus. Tidak ada hukuman lain.
  if (base.lastDay !== today()) {
    base.streak = base.lastDay === yesterday() ? base.streak + 1 : 1;
    base.lastDay = today();
  }
  return base;
}

function earnedBadges(s: Saved, safeRun: boolean, completedNow?: string): string[] {
  const b = new Set(s.badges);
  const done = new Set(s.completed);
  if (done.has('m1-led')) b.add('first-light');
  if (done.size >= 3) b.add('three-missions');
  const all = (lvl?: Level) => missions.filter((m) => !lvl || m.level === lvl).every((m) => done.has(m.id));
  if (all('Pemula')) b.add('beginner');
  if (all()) b.add('master');
  if (completedNow && safeRun) b.add('safe-tech');
  if (s.worlds.length >= 4) b.add('explorer');
  if (s.streak >= 3) b.add('streak3');
  return [...b];
}

export const useGameStore = create<GameState>((set, get) => ({
  ...loadSaved(),
  activeId: null,
  obs: emptyObservations(),
  justCompleted: null,
  start(id, loadStarter) {
    const m = missions.find((x) => x.id === id);
    if (!m) return;
    if (loadStarter && m.starter) {
      useSimStore.getState().reset();
      useProjectStore.getState().loadProject(m.starter());
    }
    set({ activeId: id, obs: emptyObservations(), justCompleted: null });
  },
  visitWorld(w) {
    if (get().worlds.includes(w)) return;
    const worlds = [...get().worlds, w];
    set({ worlds, badges: earnedBadges({ ...get(), worlds }, false) });
  },
  finishOnboarding() {
    set({ onboarded: true });
  },
  set: (p) => set(p),
}));

useGameStore.setState((s) => ({ badges: earnedBadges(s, false) }));

useGameStore.subscribe((s) => {
  const { points, completed, badges, streak, lastDay, worlds, onboarded } = s;
  storage.set(KEY, { points, completed, badges, streak, lastDay, worlds, onboarded });
});

function tryComplete() {
  const g = useGameStore.getState();
  const m = missions.find((x) => x.id === g.activeId);
  if (!m || g.completed.includes(m.id) || !m.check(g.obs)) return;
  const completed = [...g.completed, m.id];
  const points = g.points + m.points;
  const before = new Set(g.badges);
  const badges = earnedBadges({ ...g, completed, points }, !g.obs.burnedAny, m.id);
  useGameStore.setState({ completed, points, badges, justCompleted: m.id });
  toast.success(`Misi selesai: ${m.title}`, { description: `+${m.points} poin. Kerja bagus!` });
  for (const b of badges.filter((x) => !before.has(x))) toast(`${BADGES[b].icon} Lencana baru: ${BADGES[b].title}`, { description: BADGES[b].desc });
}

// Pelacak: rekam perilaku rangkaian selama program berjalan.
useSimStore.subscribe((s, prev) => {
  if (s.runId !== prev.runId) useGameStore.setState({ obs: emptyObservations() });
  if (s.status !== 'running') return;
  if (s.result !== prev.result) {
    const comps = useProjectStore.getState().project.components;
    useGameStore.setState((g) => ({ obs: observe(g.obs, s.result, comps) }));
  }
  if (s.serial !== prev.serial && s.serial.length) {
    const last = s.serial[s.serial.length - 1];
    if (last.kind === 'out') useGameStore.setState((g) => ({ obs: observeSerial(g.obs, last.text) }));
  }
  tryComplete();
});
