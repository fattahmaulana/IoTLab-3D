import { Cable, Trash2 } from 'lucide-react';
import { splitPinKey } from '@/features/simulation/pins';
import { labelComponents } from '@/features/simulation/solver';
import { useSimStore } from '@/features/simulation/store';
import { Button } from '@/features/ui/components/button';
import { getPart } from './parts';
import { useProjectStore } from './store';

export function ConnectionsPanel() {
  const project = useProjectStore((s) => s.project);
  const select = useProjectStore((s) => s.select);
  const removeWire = useProjectStore((s) => s.removeWire);
  const result = useSimStore((s) => s.result);
  const labels = labelComponents(project.components);
  const name = (key: string) => {
    const [cid, pid] = splitPinKey(key);
    const comp = project.components.find((c) => c.id === cid);
    const pin = comp && getPart(comp.type)?.pins.find((p) => p.id === pid);
    return `${labels[cid] ?? cid} ${pin?.label ?? pid}`;
  };

  if (!project.wires.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <Cable className="h-6 w-6 text-muted-foreground" />
        <p className="text-sm font-medium">Belum ada kabel</p>
        <p className="text-xs text-muted-foreground">Klik sebuah pin (bola kecil berwarna), lalu klik pin lain untuk menyambungkannya.</p>
      </div>
    );
  }

  // Kelompokkan pin yang tersambung menjadi "jalur" (net) agar mudah dibaca.
  const groups = new Map<number, Set<string>>();
  for (const w of project.wires) {
    for (const k of [w.from, w.to]) {
      const n = result.pinNet[k];
      if (n === undefined) continue;
      if (!groups.has(n)) groups.set(n, new Set());
      groups.get(n)!.add(k);
    }
  }
  const describeNet = (n: number) => {
    const v = result.nets[n]?.v;
    return v === null || v === undefined ? 'tidak bertegangan' : `${v.toFixed(1)} V`;
  };

  return (
    <div className="space-y-5 p-4 text-sm">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jalur listrik</h3>
        <ol className="space-y-2">
          {[...groups.entries()].map(([n, keys], i) => (
            <li key={n} className="rounded-lg border bg-card p-2.5">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-semibold">Jalur {i + 1}</span>
                <span className="font-mono text-muted-foreground">{describeNet(n)}</span>
              </div>
              <p className="text-xs leading-relaxed">{[...keys].map(name).join(' ⟷ ')}</p>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Kabel ({project.wires.length})</h3>
        <ul className="space-y-1">
          {project.wires.map((w) => (
            <li key={w.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-accent">
              <span className="h-3 w-3 shrink-0 rounded-full border" style={{ background: w.color }} aria-hidden />
              <button className="min-w-0 flex-1 truncate text-left text-xs" onClick={() => select({ kind: 'wire', id: w.id })}>{name(w.from)} → {name(w.to)}</button>
              <Button size="iconSm" variant="ghost" aria-label="Hapus kabel" onClick={() => removeWire(w.id)}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
