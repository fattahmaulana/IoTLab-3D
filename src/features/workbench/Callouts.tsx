import { Html, Line } from '@react-three/drei';
import type { PlacedComponent } from '@/features/simulation/types';
import { useSimStore } from '@/features/simulation/store';
import { getPart } from './parts';
import { LED_COLORS } from './parts/led.part';
import { useProjectStore } from './store';

/**
 * Pin ESP32 yang tersambung ke komponen ini, mis. "D2, GND" — lewat kabel maupun lubang breadboard (memakai jaringan
 * hasil solver). Ikut juga satu komponen pasif di tengah (LED → resistor → D25).
 */
function boardPins(c: PlacedComponent, comps: PlacedComponent[], pinNet: Record<string, number>) {
  const board = comps.find((x) => x.type === 'esp32');
  const def = board && getPart(board.type);
  if (!board || !def) return '';
  const netsOf = (x: PlacedComponent) => (getPart(x.type)?.pins ?? []).map((p) => pinNet[`${x.id}:${p.id}`]).filter((n) => n !== undefined);
  const nets = new Set(netsOf(c));
  for (const x of comps) {
    if (getPart(x.type)?.category !== 'passive' || x.id === c.id) continue;
    const own = netsOf(x);
    if (own.some((n) => nets.has(n))) own.forEach((n) => nets.add(n));
  }
  const labels = new Set<string>();
  for (const p of def.pins) if (nets.has(pinNet[`${board.id}:${p.id}`])) labels.add(p.label);
  return [...labels].join(', ');
}

const ACCENT = '#3d4bff';
const LINE = '#8a8f98';
const MAX = 6; // lebih dari ini label saling menumpuk dan justru membingungkan

/** Label pil bertitik warna yang menunjuk komponen (gaya buku panduan); yang dipilih membuka kartu penjelasan. */
export function Callouts({ comps }: { comps: PlacedComponent[] }) {
  const pinNet = useSimStore((s) => s.result.pinNet);
  const sel = useProjectStore((s) => (s.selected?.kind === 'comp' ? s.selected.id : null));
  // Papan + komponen yang sudah tersambung ke ESP32; sejenis digabung jadi satu label agar tidak menumpuk.
  const groups = new Map<string, { cs: PlacedComponent[]; pins: string[] }>();
  for (const c of comps) {
    const def = getPart(c.type);
    if (!def || def.category === 'passive') continue;
    const always = def.category === 'board' || c.id === sel;
    const pins = c.type === 'esp32' || def.category === 'prop' ? '' : boardPins(c, comps, pinNet);
    if (!always && !pins) continue;
    const g = groups.get(c.type) ?? { cs: [], pins: [] };
    g.cs.push(c);
    if (pins) g.pins.push(pins);
    groups.set(c.type, g);
  }
  const hasSel = (g: { cs: PlacedComponent[] }) => Number(g.cs.some((c) => c.id === sel));
  const items = [...groups.values()].sort((a, b) => hasSel(b) - hasSel(a)).slice(0, MAX);
  if (!items.length) return null;
  const mid = (cs: PlacedComponent[]) => [cs.reduce((a, c) => a + c.x, 0) / cs.length, cs.reduce((a, c) => a + c.z, 0) / cs.length];
  const [cx, cz] = mid(items.flatMap((g) => g.cs));
  return (
    <>
      {items.map(({ cs, pins }, i) => {
        const c = cs.find((m) => m.id === sel) ?? cs[0];
        const def = getPart(c.type)!;
        const [gx, gz] = mid(cs);
        const ox = gx - cx, oz = gz - cz;
        const len = Math.hypot(ox, oz);
        const [dx, dz] = len > 0.5 ? [ox / len, oz / len] : [-0.7, -0.7];
        const label: [number, number, number] = [gx + dx * 1.1, def.size[1] + 2.2 + (i % 3) * 1.0, gz + dz * 1.1];
        const name = c.type === 'led' && cs.length === 1 ? `LED ${LED_COLORS[String(c.props.color ?? 'red')]?.label ?? ''}` : def.name;
        const title = cs.length > 1 ? `${cs.length}× ${def.name}` : name;
        const open = cs.some((m) => m.id === sel);
        const color = open ? ACCENT : LINE;
        return (
          <group key={c.id}>
            {cs.map((m) => {
              const anchor: [number, number, number] = [m.x, def.size[1] + 0.1, m.z];
              return (
                <group key={m.id}>
                  <Line points={[anchor, label]} color={color} lineWidth={1} dashed dashSize={0.12} gapSize={0.1} />
                  <mesh position={anchor} userData={{ noOutline: true }} raycast={() => null}>
                    <sphereGeometry args={[0.09, 12, 8]} />
                    <meshBasicMaterial color={color} toneMapped={false} />
                  </mesh>
                </group>
              );
            })}
            <Html position={label} center pointerEvents="none" zIndexRange={[open ? 12 : 10, 0]}>
              {open ? (
                <div className="w-[240px] rounded-md border bg-card/95 p-3 text-card-foreground shadow-[0_10px_30px_-14px_rgba(0,0,0,0.4)] backdrop-blur" data-testid="callout-card">
                  <p className="label-mono flex items-center gap-1.5 text-muted-foreground">
                    <span className="h-2 w-2" style={{ background: color }} />
                    {c.type.toUpperCase()}
                  </p>
                  <p className="mt-1 font-serif text-xl leading-tight">{title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{def.description}</p>
                  {pins.length > 0 && <p className="label-mono mt-2 text-foreground/80">{pins.join(' · ')}</p>}
                </div>
              ) : (
                <div className="label-mono flex w-max items-center gap-1.5 rounded-sm bg-card/85 px-1.5 py-0.5 text-card-foreground backdrop-blur">
                  <span className="h-1.5 w-1.5" style={{ background: color }} />
                  {title}{pins.length > 0 && <span className="text-muted-foreground"> · {pins[0].split(', ').slice(0, 2).join(', ')}</span>}
                </div>
              )}
            </Html>
          </group>
        );
      })}
    </>
  );
}
