import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useProjectStore } from '@/features/workbench/store';
import { Badge } from '@/features/ui/components/badge';
import { mcuPinName } from './pins';
import { labelComponents } from './solver';
import { session, useSimStore } from './store';
import type { Diagnostic } from './types';

const ICON = { error: AlertOctagon, warning: AlertTriangle, info: Info };
const TONE = { error: 'border-destructive/40 bg-destructive/10', warning: 'border-warning/50 bg-warning/10', info: 'border-border bg-card' };

export function DiagnosticCard({ d }: { d: Diagnostic }) {
  const Icon = ICON[d.level];
  const select = useProjectStore((s) => s.select);
  return (
    <li className={`rounded-lg border p-3 ${TONE[d.level]}`}>
      <div className="flex items-start gap-2">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${d.level === 'error' ? 'text-destructive' : d.level === 'warning' ? 'text-warning-foreground' : ''}`} />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{d.title}</p>
          <p className="mt-0.5 text-foreground/90">{d.message}</p>
          {d.tip && <p className="mt-1 text-xs text-muted-foreground">💡 {d.tip}</p>}
          {d.compId && <button className="mt-1 text-xs font-medium text-primary underline-offset-2 hover:underline" onClick={() => select({ kind: 'comp', id: d.compId! })}>Tunjukkan komponen</button>}
        </div>
      </div>
    </li>
  );
}

export function StatusPanel() {
  const result = useSimStore((s) => s.result);
  const status = useSimStore((s) => s.status);
  const comps = useProjectStore((s) => s.project.components);
  const labels = labelComponents(comps);
  const pins = session.controller.pins;
  const order = { error: 0, warning: 1, info: 2 };
  const uno = comps.find((c) => c.type === 'arduino');
  // Hanya pin analog yang benar-benar mendapat tegangan (pin mengambang nilainya acak).
  const analog = Object.entries(result.readings.analog).filter(([n]) => result.nets[result.pinNet[`${uno?.id}:${mcuPinName(Number(n))}`]]?.v != null);
  const diags = [...result.diagnostics].sort((a, b) => order[a.level] - order[b.level]);

  return (
    <div className="space-y-5 p-4">
      <section aria-labelledby="diag-h">
        <h3 id="diag-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pemeriksaan rangkaian</h3>
        {diags.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-3 text-sm" data-testid="diag-ok">
            <CheckCircle2 className="h-4 w-4 text-success" /> Tidak ada masalah terdeteksi.
          </div>
        ) : (
          <ul className="space-y-2" data-testid="diag-list">{diags.map((d) => <DiagnosticCard key={d.id} d={d} />)}</ul>
        )}
      </section>
      <section aria-labelledby="live-h">
        <h3 id="live-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Komponen (live)</h3>
        <table className="w-full text-xs">
          <tbody>
            {comps.filter((c) => c.type !== 'resistor').map((c) => {
              const s = result.states[c.id] ?? {};
              const entries = Object.entries(s).filter(([k, v]) => k !== 'ultrasonic' && v !== undefined);
              return (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="py-1.5 pr-2 font-medium">{labels[c.id]}</td>
                  <td className="py-1.5 font-mono text-muted-foreground">
                    {entries.map(([k, v]) => `${k}=${typeof v === 'number' ? Math.round(v * 100) / 100 : String(v)}`).join('  ') || '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section aria-labelledby="pins-h">
        <h3 id="pins-h" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pin Arduino</h3>
        {Object.keys(pins).length === 0 ? (
          <p className="text-xs text-muted-foreground">{status === 'running' ? 'Program belum mengatur pin apa pun.' : 'Jalankan program untuk melihat nilai pin.'}</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(pins).map(([n, p]) => {
              const num = Number(n);
              const read = result.readings.digital[num];
              const label = p.servo !== null ? `servo ${p.servo}°` : p.tone ? `${p.tone}Hz` : p.mode === 'OUTPUT' ? (p.duty > 0 && p.duty < 1 ? `PWM ${Math.round(p.duty * 255)}` : p.value ? 'HIGH' : 'LOW') : `baca ${read ? 'HIGH' : 'LOW'}`;
              return <Badge key={n} variant={p.mode === 'OUTPUT' && (p.value || p.duty) ? 'default' : 'secondary'} className="font-mono">{mcuPinName(num)} {p.mode === 'INPUT_PULLUP' ? 'PULLUP' : p.mode} · {label}</Badge>;
            })}
          </div>
        )}
        {analog.length > 0 && (
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            {analog.map(([n, v]) => `${mcuPinName(Number(n))}=${v}`).join('  ')}
          </p>
        )}
      </section>
    </div>
  );
}
