import { getPart } from '@/features/workbench/parts';
import { plugLinks } from '@/features/workbench/parts/breadboard.part';
import { ADC, VCC, mcuPinNumber, pinKey } from './pins';
import type {
  Diagnostic, Driver, McuState, NetInfo, PartCtx, PartDef, PlacedComponent, Props, Readings, SimResult, Wire,
} from './types';

export interface SolveInput {
  components: PlacedComponent[];
  wires: Wire[];
  mcu: McuState;
  /** Nilai sementara dari UI/properti skenario (tombol ditekan, jarak sensor) yang menimpa props. */
  inputs?: Record<string, Props>;
  burned?: Iterable<string>;
  prev?: SimResult;
}

class UnionFind {
  private parent: number[] = [];
  add() { this.parent.push(this.parent.length); return this.parent.length - 1; }
  find(i: number): number {
    while (this.parent[i] !== i) { this.parent[i] = this.parent[this.parent[i]]; i = this.parent[i]; }
    return i;
  }
  union(a: number, b: number) { this.parent[this.find(a)] = this.find(b); }
}

const emptyNet = (id: number): NetInfo => ({
  id, v: null, strong: false, duty: 0, tone: 0, servo: null, internalPull: false, short: false,
});

export function labelComponents(components: PlacedComponent[]): Record<string, string> {
  const total: Record<string, number> = {};
  const seen: Record<string, number> = {};
  for (const c of components) total[c.type] = (total[c.type] ?? 0) + 1;
  const out: Record<string, string> = {};
  for (const c of components) {
    const def = getPart(c.type);
    if (!def) continue;
    seen[c.type] = (seen[c.type] ?? 0) + 1;
    out[c.id] = total[c.type] > 1 ? `${def.name} ${seen[c.type]}` : def.name;
  }
  return out;
}

export function solve(input: SolveInput): SimResult {
  const comps = input.components
    .map((c) => ({ c, def: getPart(c.type) }))
    .filter((x): x is { c: PlacedComponent; def: PartDef } => !!x.def);
  const labels = labelComponents(input.components);
  const burned = new Set(input.burned ?? []);
  const props: Record<string, Props> = {};
  for (const { c, def } of comps) props[c.id] = { ...def.defaultProps, ...c.props, ...(input.inputs?.[c.id] ?? {}) };

  // 1) Satukan pin menjadi net: kabel + sambungan internal komponen.
  const uf = new UnionFind();
  const index = new Map<string, number>();
  for (const { c, def } of comps) for (const p of def.pins) index.set(pinKey(c.id, p.id), uf.add());
  const wired = new Set<string>();
  for (const w of input.wires) {
    const a = index.get(w.from);
    const b = index.get(w.to);
    if (a === undefined || b === undefined) continue;
    uf.union(a, b);
    wired.add(w.from).add(w.to);
  }
  // Kaki komponen yang tertancap di breadboard tersambung ke lubangnya, tanpa kabel.
  for (const [from, to] of plugLinks(input.components, getPart)) {
    const a = index.get(from);
    const b = index.get(to);
    if (a === undefined || b === undefined) continue;
    uf.union(a, b);
    wired.add(from).add(to);
  }

  let nets: Record<number, NetInfo> = {};
  const pinNet: Record<string, number> = {};
  const netOf = (key: string) => pinNet[key];
  const mcuByNet = new Map<number, number[]>();

  const ctxFor = (c: PlacedComponent): PartCtx => ({
    id: c.id,
    props: props[c.id],
    mcu: input.mcu,
    label: labels[c.id] ?? c.type,
    burned: burned.has(c.id),
    prev: input.prev?.states[c.id],
    net: (pin) => {
      const n = netOf(pinKey(c.id, pin));
      return n === undefined ? undefined : nets[n];
    },
    wired: (pin) => wired.has(pinKey(c.id, pin)),
    mcuPins: (pin) => mcuByNet.get(netOf(pinKey(c.id, pin))) ?? [],
  });

  for (const { c, def } of comps) {
    for (const [a, b] of def.shorts?.(ctxFor(c)) ?? []) {
      const ia = index.get(pinKey(c.id, a));
      const ib = index.get(pinKey(c.id, b));
      if (ia !== undefined && ib !== undefined) uf.union(ia, ib);
    }
  }

  const rootToNet = new Map<number, number>();
  for (const [key, i] of index) {
    const r = uf.find(i);
    if (!rootToNet.has(r)) rootToNet.set(r, rootToNet.size);
    pinNet[key] = rootToNet.get(r)!;
  }
  const netCount = rootToNet.size;
  for (const { c, def } of comps) {
    if (c.type !== 'esp32') continue;
    for (const p of def.pins) {
      const n = mcuPinNumber(p.id);
      if (n === null) continue;
      const net = pinNet[pinKey(c.id, p.id)];
      mcuByNet.set(net, [...(mcuByNet.get(net) ?? []), n]);
    }
  }

  // 2) Hambatan (resistor, potensiometer) menghubungkan net tanpa menyatukannya.
  const adj: { n: number; g: number }[][] = Array.from({ length: netCount }, () => []);
  const resistiveNets = new Map<number, Set<number>>();
  for (const { c, def } of comps) {
    for (const l of def.links?.(ctxFor(c)) ?? []) {
      const na = netOf(pinKey(c.id, l.a));
      const nb = netOf(pinKey(c.id, l.b));
      if (na === nb) continue;
      const g = 1 / Math.max(l.ohms, 1);
      adj[na].push({ n: nb, g });
      adj[nb].push({ n: na, g });
      for (const [x, y] of [[na, nb], [nb, na]]) {
        if (!resistiveNets.has(x)) resistiveNets.set(x, new Set());
        resistiveNets.get(x)!.add(y);
      }
    }
  }

  // 3) Hitung tegangan. Beberapa putaran karena sensor (potensiometer, LDR) bergantung pada daya dari ESP32.
  let drivers: { net: number; d: Driver }[] = [];
  for (let pass = 0; pass < 3; pass++) {
    drivers = [];
    for (const { c, def } of comps) {
      for (const d of def.drivers?.(ctxFor(c)) ?? []) {
        const n = netOf(pinKey(c.id, d.pin));
        if (n !== undefined) drivers.push({ net: n, d: { ...d, label: d.label ?? `${labels[c.id]} ${d.pin}` } });
      }
    }
    nets = resolveNets(netCount, drivers, adj);
  }

  // 4) Evaluasi tiap komponen.
  const states: Record<string, Record<string, unknown>> = {};
  const diagnostics: Diagnostic[] = [];
  const newlyBurned: string[] = [];
  const active = new Set<number>();
  const readings: Readings = { digital: {}, analog: {}, ultrasonic: {} };
  for (const { c, def } of comps) {
    const ev = def.evaluate?.(ctxFor(c));
    if (!ev) { states[c.id] = {}; continue; }
    states[c.id] = ev.state;
    if (ev.diagnostics) diagnostics.push(...ev.diagnostics);
    if (ev.burnNow && !burned.has(c.id)) newlyBurned.push(c.id);
    const us = ev.state.ultrasonic as Record<string, number> | undefined;
    if (us) Object.assign(readings.ultrasonic, us);
    if (ev.active) {
      for (const p of def.pins) {
        const n = netOf(pinKey(c.id, p.id));
        if (!wired.has(pinKey(c.id, p.id))) continue;
        active.add(n);
        for (const m of resistiveNets.get(n) ?? []) active.add(m);
      }
    }
  }

  diagnostics.push(...shortDiagnostics(nets, drivers));
  fillReadings(readings, comps, pinNet, nets);

  return { pinNet, nets, states, diagnostics, newlyBurned, activeNets: [...active], readings };
}

function resolveNets(count: number, drivers: { net: number; d: Driver }[], adj: { n: number; g: number }[][]) {
  const nets: Record<number, NetInfo> = {};
  const strong: Driver[][] = Array.from({ length: count }, () => []);
  const weak: Driver[][] = Array.from({ length: count }, () => []);
  for (const { net, d } of drivers) (d.ohms ? weak : strong)[net].push(d);

  for (let n = 0; n < count; n++) {
    const info = emptyNet(n);
    const s = strong[n];
    if (s.length) {
      const vs = s.map((d) => d.v);
      info.strong = true;
      if (Math.max(...vs) - Math.min(...vs) > 0.5) {
        info.short = true;
        info.v = 0;
      } else {
        info.v = vs[0];
        info.duty = Math.max(...s.map((d) => d.duty ?? (d.v > 2.5 ? 1 : 0)));
        info.tone = Math.max(...s.map((d) => d.tone ?? 0));
        info.servo = s.find((d) => d.servo != null)?.servo ?? null;
      }
    }
    nets[n] = info;
  }

  // Net tanpa sumber langsung: tegangan = rata-rata tertimbang tetangga lewat hambatan (Gauss-Seidel).
  const unknown = [...Array(count).keys()].filter((n) => !nets[n].strong);
  for (let iter = 0; iter < 200; iter++) {
    let changed = false;
    for (const n of unknown) {
      let sg = 0, sv = 0, duty = 0, tone = 0, anyHigh = false, allInternal = true;
      let servo: number | null = null;
      const add = (g: number, v: number, d: number, t: number, internal: boolean, sv2: number | null) => {
        sg += g; sv += g * v;
        if (v > 2.5) { anyHigh = true; duty = Math.max(duty, d); allInternal &&= internal; }
        tone = Math.max(tone, t);
        if (sv2 != null) servo = sv2;
      };
      for (const d of weak[n]) add(1 / d.ohms!, d.v, d.duty ?? 1, d.tone ?? 0, !!d.internal, d.servo ?? null);
      for (const { n: o, g } of adj[n]) {
        const other = nets[o];
        if (other.v !== null) add(g, other.v, other.duty, other.tone, other.internalPull, other.servo);
      }
      if (sg === 0) continue;
      const v = sv / sg;
      const info = nets[n];
      if (info.v === null || Math.abs(info.v - v) > 1e-6) changed = true;
      info.v = v;
      info.duty = anyHigh ? duty : 0;
      info.tone = tone;
      info.servo = servo;
      info.internalPull = anyHigh && allInternal;
    }
    if (!changed) break;
  }
  return nets;
}

function shortDiagnostics(nets: Record<number, NetInfo>, drivers: { net: number; d: Driver }[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const info of Object.values(nets)) {
    if (!info.short) continue;
    const parts = drivers.filter((x) => x.net === info.id && !x.d.ohms).map((x) => `${x.d.label} (${x.d.v}V)`);
    out.push({
      id: `short:${info.id}`,
      level: 'error',
      title: 'Korsleting!',
      message: `Sumber tegangan berbeda tersambung langsung: ${[...new Set(parts)].join(' ↔ ')}. Arus mengalir sangat besar tanpa hambatan.`,
      tip: 'Lepas kabel yang menyambung 3V3/VIN/pin HIGH langsung ke GND. Selalu lewatkan arus melalui komponen (LED + resistor, dll).',
    });
  }
  return out;
}

function fillReadings(
  r: Readings,
  comps: { c: PlacedComponent; def: PartDef }[],
  pinNet: Record<string, number>,
  nets: Record<number, NetInfo>,
) {
  const board = comps.find((x) => x.c.type === 'esp32');
  if (!board) return;
  for (const p of board.def.pins) {
    const n = mcuPinNumber(p.id);
    if (n === null) continue;
    const v = nets[pinNet[pinKey(board.c.id, p.id)]].v;
    // Pin mengambang membaca nilai acak, seperti papan sungguhan.
    r.digital[n] = v === null ? (Math.random() < 0.5 ? 0 : 1) : v >= VCC / 2 ? 1 : 0;
    // ADC 12-bit ESP32: 0–3,3V menjadi 0–4095.
    if (ADC.includes(n)) r.analog[n] = v === null ? 1200 + Math.floor(Math.random() * 1600) : Math.round(Math.min(VCC, Math.max(0, v)) / VCC * 4095);
  }
}
