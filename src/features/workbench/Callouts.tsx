import { Html, Line } from '@react-three/drei';
import { splitPinKey } from '@/features/simulation/pins';
import type { PlacedComponent, Wire } from '@/features/simulation/types';
import { getPart } from './parts';
import { LED_COLORS } from './parts/led.part';
import { PART_ICONS } from '@/features/ui/partIcons';

/** Pin ESP32 mana saja yang tersambung ke komponen ini, mis. "D2 · GND". */
function boardPins(c: PlacedComponent, comps: PlacedComponent[], wires: Wire[]) {
  const board = comps.find((x) => x.type === 'esp32');
  const def = board && getPart(board.type);
  if (!board || !def) return '';
  const ends = wires.map((w) => [splitPinKey(w.from), splitPinKey(w.to)] as const);
  // Ikuti juga satu komponen pasif di tengah (LED → resistor → D25).
  const passive = new Set(comps.filter((x) => getPart(x.type)?.category === 'passive').map((x) => x.id));
  const near = new Set([c.id]);
  for (const [[ca], [cb]] of ends) {
    if (ca === c.id && passive.has(cb)) near.add(cb);
    if (cb === c.id && passive.has(ca)) near.add(ca);
  }
  const labels = new Set<string>();
  for (const [[ca, pa], [cb, pb]] of ends) {
    const pin = ca === board.id && near.has(cb) ? pa : cb === board.id && near.has(ca) ? pb : null;
    if (pin) labels.add(def.pins.find((p) => p.id === pin)?.label ?? pin);
  }
  return [...labels].join(' · ');
}

const COLORS = ['#a855f7', '#f59e0b', '#f97316', '#3b82f6', '#14b8a6'];
const MAX = 5; // lebih dari ini kartu saling menumpuk dan justru membingungkan

/** Kartu keterangan bergaris putus-putus yang menunjuk komponen, seperti buku panduan bergambar. */
export function Callouts({ comps, wires }: { comps: PlacedComponent[]; wires: Wire[] }) {
  // Hanya papan + komponen yang sudah tersambung ke papan; komponen sejenis digabung jadi satu kartu agar tidak menumpuk.
  const groups = new Map<string, { cs: PlacedComponent[]; pins: string[] }>();
  for (const c of comps) {
    const def = getPart(c.type);
    if (!def || def.category === 'passive') continue;
    const pins = c.type === 'esp32' ? '' : boardPins(c, comps, wires);
    if (c.type !== 'esp32' && !pins) continue;
    const g = groups.get(c.type) ?? { cs: [], pins: [] };
    g.cs.push(c);
    if (pins) g.pins.push(pins);
    groups.set(c.type, g);
  }
  const items = [...groups.values()].slice(0, MAX);
  if (!items.length) return null;
  const mid = (cs: PlacedComponent[]) => [cs.reduce((a, c) => a + c.x, 0) / cs.length, cs.reduce((a, c) => a + c.z, 0) / cs.length];
  const [cx, cz] = mid(items.flatMap((g) => g.cs));
  return (
    <>
      {items.map(({ cs, pins }, i) => {
        const c = cs[0];
        const def = getPart(c.type)!;
        const color = COLORS[i % COLORS.length];
        const [gx, gz] = mid(cs);
        const ox = gx - cx, oz = gz - cz;
        const len = Math.hypot(ox, oz);
        const [dx, dz] = len > 0.5 ? [ox / len, oz / len] : [-0.7, -0.7];
        const label: [number, number, number] = [gx + dx * 1.1, def.size[1] + 2.4 + (i % 3) * 1.1, gz + dz * 1.1];
        const title = cs.length > 1 ? `${cs.length} ${def.name}` : c.type === 'led' ? `LED ${LED_COLORS[String(c.props.color ?? 'red')]?.label ?? ''}` : def.name;
        const Icon = PART_ICONS[c.type];
        const sub = c.type === 'esp32' ? 'Wi-Fi + Bluetooth · 3,3V' : pins.join(' | ');
        return (
          <group key={c.id}>
            {cs.map((m) => {
              const anchor: [number, number, number] = [m.x, def.size[1] + 0.1, m.z];
              return (
                <group key={m.id}>
                  <Line points={[anchor, label]} color={color} lineWidth={1.6} dashed dashSize={0.16} gapSize={0.12} />
                  <mesh position={anchor} userData={{ noOutline: true }} raycast={() => null}>
                    <sphereGeometry args={[0.1, 12, 8]} />
                    <meshBasicMaterial color={color} toneMapped={false} />
                  </mesh>
                </group>
              );
            })}
            <Html position={label} center pointerEvents="none" zIndexRange={[10, 0]}>
              <div className="flex w-max max-w-[200px] gap-2 rounded-xl border border-border/70 bg-card/95 px-2.5 py-2 text-card-foreground shadow-[0_6px_20px_-8px_rgba(0,0,0,0.35)]">
                {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color }} />}
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-extrabold uppercase tracking-wide">{title}</p>
                  <p className="font-mono text-[10px] leading-snug text-muted-foreground">{sub}</p>
                </div>
              </div>
            </Html>
          </group>
        );
      })}
    </>
  );
}
