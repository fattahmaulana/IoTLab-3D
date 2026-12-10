import { Html, Line } from '@react-three/drei';
import { splitPinKey } from '@/features/simulation/pins';
import type { PlacedComponent, Wire } from '@/features/simulation/types';
import { getPart } from './parts';
import { LED_COLORS } from './parts/led.part';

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

/** Kartu keterangan bergaris putus-putus yang menunjuk komponen, seperti buku panduan bergambar. */
export function Callouts({ comps, wires }: { comps: PlacedComponent[]; wires: Wire[] }) {
  return (
    <>
      {comps.map((c, i) => {
        const def = getPart(c.type);
        if (!def || def.category === 'passive') return null;
        const len = Math.hypot(c.x, c.z);
        const [dx, dz] = len > 1 ? [c.x / len, c.z / len] : [-0.6, -0.8];
        const anchor: [number, number, number] = [c.x, def.size[1] + 0.1, c.z];
        const label: [number, number, number] = [c.x + dx * 1.3, def.size[1] + 2.4 + (i % 2) * 1.1, c.z + dz * 1.3];
        const sub = c.type === 'esp32' ? 'Wi-Fi + Bluetooth · 3,3V' : boardPins(c, comps, wires) || 'belum tersambung';
        const title = c.type === 'led' ? `LED ${LED_COLORS[String(c.props.color ?? 'red')]?.label ?? ''}` : def.name;
        return (
          <group key={c.id}>
            <Line points={[anchor, label]} color="#f59e0b" lineWidth={1.4} dashed dashSize={0.18} gapSize={0.14} transparent opacity={0.9} />
            <mesh position={anchor} userData={{ noOutline: true }}>
              <sphereGeometry args={[0.09, 12, 8]} />
              <meshBasicMaterial color="#f59e0b" toneMapped={false} />
            </mesh>
            <Html position={label} center pointerEvents="none" zIndexRange={[10, 0]}>
              <div className="whitespace-nowrap rounded-lg border border-border/60 bg-card/90 px-2.5 py-1.5 text-card-foreground shadow-lg backdrop-blur">
                <p className="text-[11px] font-bold uppercase tracking-wide">{title}</p>
                <p className="font-mono text-[10px] text-muted-foreground">{sub}</p>
              </div>
            </Html>
          </group>
        );
      })}
    </>
  );
}
