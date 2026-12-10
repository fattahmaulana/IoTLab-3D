import { create } from 'zustand';
import { toast } from 'sonner';
import { parseProject } from '@/features/simulation/schema';
import { splitPinKey } from '@/features/simulation/pins';
import type { PlacedComponent, Project, PropValue } from '@/features/simulation/types';
import { storage, uid } from '@/lib/utils';
import { getPart } from './parts';
import { plugged, snapToBoard } from './parts/breadboard.part';
import { cloneProject, templates } from './templates';
import { autoWireColor } from './wireColor';

export type Selection = { kind: 'comp' | 'wire'; id: string } | null;

const SAVE_KEY = 'iotlab.project.v2'; // v2: papan ESP32 (proyek Arduino v1 tidak dimuat)
const HISTORY_LIMIT = 100;
export const GRID = 0.5;
export const snap = (v: number) => Math.round(v / GRID) * GRID;

interface ProjectState {
  project: Project;
  /** Bertambah setiap proyek dimuat; memicu animasi perakitan ulang. */
  loadTick: number;
  past: Project[];
  future: Project[];
  selected: Selection;
  wireStart: string | null;
  dragging: boolean;
  /** Jenis komponen yang sedang ditaruh: bayangannya mengikuti kursor sampai meja diklik. */
  placing: string | null;
  setPlacing(type: string | null): void;
  /** Snapshot sebelum aksi beruntun (geser, slider) agar jadi satu langkah undo. */
  pending: { key: string; snap: Project } | null;
  commit(fn: (p: Project) => Project, mergeKey?: string): void;
  addComponent(type: string, x?: number, z?: number): string | null;
  moveComponent(id: string, x: number, z: number): void;
  setDragging(d: boolean): void;
  rotate(id: string): void;
  duplicate(id: string): void;
  removeSelected(): void;
  removeComponent(id: string): void;
  clickPin(key: string): void;
  cancelWire(): void;
  removeWire(id: string): void;
  setWireColor(id: string, color: string): void;
  setProp(id: string, key: string, value: PropValue): void;
  setCode(code: string): void;
  setName(name: string): void;
  loadProject(p: Project): void;
  select(s: Selection): void;
  undo(): void;
  redo(): void;
}

function initialProject(): Project {
  return parseProject(storage.get<unknown>(SAVE_KEY, null)) ?? cloneProject(templates[0].project);
}

/** Cari tempat kosong di meja agar komponen baru tidak menumpuk. */
function freeSpot(components: PlacedComponent[], w: number, d: number): [number, number] {
  const taken = components.map((c) => {
    const def = getPart(c.type);
    const [sw, , sd] = def?.size ?? [2, 1, 2];
    const swap = c.rot % 2 === 1;
    return { x: c.x, z: c.z, w: (swap ? sd : sw) / 2 + 0.6, d: (swap ? sw : sd) / 2 + 0.6 };
  });
  for (let r = 0; r < 40; r++) {
    for (let a = 0; a < Math.max(1, r * 6); a++) {
      const ang = (a / Math.max(1, r * 6)) * Math.PI * 2;
      const x = snap(Math.cos(ang) * r * 1.5 + 6);
      const z = snap(Math.sin(ang) * r * 1.5 - 5);
      if (Math.abs(x) > 36 || Math.abs(z) > 22) continue;
      if (taken.every((t) => Math.abs(t.x - x) > t.w + w / 2 || Math.abs(t.z - z) > t.d + d / 2)) return [x, z];
    }
  }
  return [6, -5];
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: initialProject(),
  loadTick: 1,
  past: [],
  future: [],
  selected: null,
  wireStart: null,
  dragging: false,
  placing: null,

  setPlacing(placing) {
    set({ placing, wireStart: null });
  },
  pending: null,

  commit(fn, mergeKey) {
    const { project, past, pending } = get();
    const next = fn(project);
    if (next === project) return;
    if (mergeKey && pending?.key === mergeKey) {
      set({ project: next, future: [] });
      return;
    }
    set({
      project: next,
      past: [...past.slice(-HISTORY_LIMIT + 1), project],
      future: [],
      pending: mergeKey ? { key: mergeKey, snap: project } : null,
    });
  },

  addComponent(type, x, z) {
    const def = getPart(type);
    if (!def) return null;
    const { project } = get();
    if (type === 'esp32' && project.components.some((c) => c.type === 'esp32')) {
      toast.info('Satu proyek cukup satu ESP32', { description: 'Program hanya berjalan di satu papan.' });
      return null;
    }
    const id = `${type.slice(0, 3)}${uid('')}`.slice(0, 14);
    const [fx, fz] = x === undefined || z === undefined
      ? freeSpot(project.components, def.size[0], def.size[2])
      : snapToBoard(project.components, { id, type, x, z, rot: 0, props: {} }, x, z, getPart) ?? [snap(x), snap(z)];
    get().commit((p) => ({ ...p, components: [...p.components, { id, type, x: fx, z: fz, rot: 0, props: { ...def.defaultProps } }] }));
    set({ selected: { kind: 'comp', id } });
    return id;
  },

  moveComponent(id, x, z) {
    get().commit((p) => {
      const me = p.components.find((c) => c.id === id);
      if (!me) return p;
      // Komponen berkaki menempel ke lubang breadboard; breadboard membawa komponen yang tertancap di atasnya.
      const [nx, nz] = snapToBoard(p.components, me, x, z, getPart) ?? [snap(x), snap(z)];
      const riders = me.type === 'breadboard' ? new Set(plugged(p.components, me, getPart).map((c) => c.id)) : new Set<string>();
      const dx = nx - me.x, dz = nz - me.z;
      return {
        ...p,
        components: p.components.map((c) => (c.id === id ? { ...c, x: nx, z: nz } : riders.has(c.id) ? { ...c, x: c.x + dx, z: c.z + dz } : c)),
      };
    }, `move:${id}`);
  },

  setDragging(d) {
    set({ dragging: d, ...(d ? {} : { pending: null }) });
  },

  rotate(id) {
    get().commit((p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, rot: (c.rot + 1) % 4 } : c)) }));
  },

  duplicate(id) {
    const c = get().project.components.find((x) => x.id === id);
    if (!c) return;
    const nid = get().addComponent(c.type, c.x + 2, c.z + 2);
    if (nid) get().commit((p) => ({ ...p, components: p.components.map((x) => (x.id === nid ? { ...x, rot: c.rot, props: { ...c.props } } : x)) }), `dup:${nid}`);
  },

  removeComponent(id) {
    get().commit((p) => ({
      ...p,
      components: p.components.filter((c) => c.id !== id),
      wires: p.wires.filter((w) => splitPinKey(w.from)[0] !== id && splitPinKey(w.to)[0] !== id),
    }));
    set({ selected: null });
  },

  removeSelected() {
    const s = get().selected;
    if (!s) return;
    if (s.kind === 'comp') get().removeComponent(s.id);
    else get().removeWire(s.id);
  },

  clickPin(key) {
    const { wireStart, project } = get();
    if (!wireStart) {
      set({ wireStart: key, selected: null });
      return;
    }
    if (wireStart === key) {
      set({ wireStart: null });
      return;
    }
    const exists = project.wires.some((w) => (w.from === wireStart && w.to === key) || (w.from === key && w.to === wireStart));
    if (!exists) {
      const id = uid('w');
      get().commit((p) => ({ ...p, wires: [...p.wires, { id, from: wireStart, to: key, color: autoWireColor(p.components, wireStart, key, p.wires.length) }] }));
      set({ selected: { kind: 'wire', id } });
    }
    set({ wireStart: null });
  },

  cancelWire() {
    set({ wireStart: null });
  },

  removeWire(id) {
    get().commit((p) => ({ ...p, wires: p.wires.filter((w) => w.id !== id) }));
    set({ selected: null });
  },

  setWireColor(id, color) {
    get().commit((p) => ({ ...p, wires: p.wires.map((w) => (w.id === id ? { ...w, color } : w)) }));
  },

  setProp(id, key, value) {
    get().commit(
      (p) => ({ ...p, components: p.components.map((c) => (c.id === id ? { ...c, props: { ...c.props, [key]: value } } : c)) }),
      `prop:${id}:${key}`,
    );
  },

  // Kode punya undo sendiri di editor, jadi tidak masuk riwayat rangkaian.
  setCode(code) {
    set((s) => ({ project: { ...s.project, code } }));
  },

  setName(name) {
    set((s) => ({ project: { ...s.project, name: name.slice(0, 80) } }));
  },

  loadProject(p) {
    const { project, past, loadTick } = get();
    set({ project: cloneProject(p), past: [...past, project], future: [], selected: null, wireStart: null, pending: null, loadTick: loadTick + 1 });
  },

  select(selected) {
    set({ selected, pending: null });
  },

  undo() {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: { ...past[past.length - 1], code: project.code }, past: past.slice(0, -1), future: [project, ...future], selected: null, pending: null });
  },

  redo() {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: { ...future[0], code: project.code }, past: [...past, project], future: future.slice(1), selected: null, pending: null });
  },
}));

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let warned = false;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  if (!storage.set(SAVE_KEY, useProjectStore.getState().project) && !warned) {
    warned = true;
    toast.warning('Proyek tidak bisa disimpan otomatis', { description: 'Penyimpanan browser penuh atau diblokir.' });
  }
}
useProjectStore.subscribe((s, prev) => {
  if (s.project === prev.project) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
});
// Tab ditutup/dimuat ulang sebelum jeda 400 ms selesai: simpan sekarang agar perubahan terakhir tidak hilang.
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (saveTimer !== undefined) saveNow(); });
