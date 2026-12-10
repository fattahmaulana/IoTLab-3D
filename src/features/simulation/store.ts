import { create } from 'zustand';
import { toast } from 'sonner';
import { useProjectStore } from '@/features/workbench/store';
import type { RunStatus } from './runtime/controller';
import type { FriendlyError } from './runtime/errors';
import { SimSession } from './session';
import type { Props, SimResult } from './types';

export const SPEEDS = [0.5, 1, 2, 4] as const;
const MAX_SERIAL = 400;

export interface SerialLine { text: string; kind: 'out' | 'warn' | 'info' }

interface SimState {
  status: RunStatus;
  speed: number;
  result: SimResult;
  serial: SerialLine[];
  error: FriendlyError | null;
  showFlow: boolean;
  muted: boolean;
  /** Bertambah setiap kali program dijalankan ulang; dipakai pelacak misi. */
  runId: number;
  /** Input sementara (tombol ditekan, nilai dari properti skenario) — menimpa props komponen. */
  inputsView: Record<string, Props>;
  run(): void;
  stop(): void;
  togglePause(): void;
  reset(): void;
  setSpeed(s: number): void;
  setInput(compId: string, patch: Props): void;
  clearInputs(compIds: string[]): void;
  clearSerial(): void;
  set(patch: Partial<SimState>): void;
}

const circuit = () => {
  const { components, wires } = useProjectStore.getState().project;
  return { components, wires };
};

let partial = '';
function appendSerial(lines: SerialLine[], text: string, kind: SerialLine['kind']): SerialLine[] {
  if (kind !== 'out') return [...lines, { text, kind }].slice(-MAX_SERIAL);
  const parts = (partial + text).split('\n');
  partial = parts.pop() ?? '';
  return [...lines, ...parts.map((t) => ({ text: t, kind }))].slice(-MAX_SERIAL);
}

export const session = new SimSession(circuit, {
  onResult: (result) => useSimStore.setState({ result }),
  onSerial: (text) => useSimStore.setState((s) => ({ serial: appendSerial(s.serial, text, 'out') })),
  onWarn: (text) => {
    useSimStore.setState((s) => ({ serial: appendSerial(s.serial, `⚠ ${text}`, 'warn') }));
    toast.warning(text);
  },
  onError: (error) => useSimStore.setState({ error }),
  onStatus: (status) => useSimStore.setState({ status }),
});

export const useSimStore = create<SimState>((set, get) => ({
  status: 'idle',
  speed: 1,
  result: session.result,
  serial: [],
  error: null,
  showFlow: true,
  muted: false,
  runId: 0,
  inputsView: {},
  run() {
    partial = '';
    set({ error: null, serial: [{ text: '▶ Program dimulai', kind: 'info' }], runId: get().runId + 1 });
    session.controller.setSpeed(get().speed);
    session.start(useProjectStore.getState().project.code);
  },
  stop() {
    session.controller.stop();
    session.recompute();
    set((s) => ({ serial: [...s.serial, { text: '■ Program dihentikan', kind: 'info' }] }));
  },
  togglePause() {
    const c = session.controller;
    if (c.status === 'running') c.pause();
    else if (c.status === 'paused') c.resume();
  },
  reset() {
    session.reset();
    set({ error: null, status: 'idle' });
  },
  setSpeed(speed) {
    session.controller.setSpeed(speed);
    set({ speed });
  },
  setInput(compId, patch) {
    session.setInput(compId, patch);
    set({ inputsView: session.inputs });
  },
  clearInputs(ids) {
    const next = { ...session.inputs };
    ids.forEach((id) => delete next[id]);
    session.inputs = next;
    session.recompute();
    set({ inputsView: next });
  },
  clearSerial() {
    set({ serial: [] });
  },
  set: (patch) => set(patch),
}));

// Rangkaian berubah → hitung ulang langsung (juga saat program tidak berjalan).
// Posisi/rotasi tidak mengubah listrik: menggeser komponen tidak perlu menghitung ulang rangkaian (mencegah lag saat drag).
const circuitKey = (cs: { id: string; type: string; props: unknown }[]) => JSON.stringify(cs.map((c) => [c.id, c.type, c.props]));
useProjectStore.subscribe((s, prev) => {
  if (s.project.wires !== prev.project.wires) return session.recompute();
  if (s.project.components !== prev.project.components && circuitKey(s.project.components) !== circuitKey(prev.project.components)) session.recompute();
});
