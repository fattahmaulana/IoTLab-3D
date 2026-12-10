import { Copy, MousePointer2, RotateCw, Trash2 } from 'lucide-react';
import { splitPinKey } from '@/features/simulation/pins';
import { labelComponents } from '@/features/simulation/solver';
import { useSimStore } from '@/features/simulation/store';
import type { PartDef, PlacedComponent, PropControl } from '@/features/simulation/types';
import { Button } from '@/features/ui/components/button';
import { Slider } from '@/features/ui/components/slider';
import { PART_ICONS } from '@/features/ui/partIcons';
import { cn } from '@/lib/utils';
import { getPart } from './parts';
import { useProjectStore } from './store';
import { WIRE_COLORS } from './wireColor';

function Control({ c, comp, def }: { c: PropControl; comp: PlacedComponent; def: PartDef }) {
  const setProp = useProjectStore((s) => s.setProp);
  const override = useSimStore((s) => s.inputsView[comp.id]?.[c.key]);
  const setInput = useSimStore((s) => s.setInput);
  const value = comp.props[c.key] ?? def.defaultProps[c.key];
  const id = `prop-${comp.id}-${c.key}`;
  if (c.kind === 'press') {
    const press = (down: boolean) => setInput(comp.id, { [c.key]: down });
    return (
      <Button
        className="w-full select-none"
        variant={override ? 'default' : 'outline'}
        onPointerDown={() => press(true)}
        onPointerUp={() => press(false)}
        onPointerLeave={() => override && press(false)}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(true); } }}
        onKeyUp={() => press(false)}
        aria-pressed={!!override}
        data-testid="press-button"
      >
        {override ? 'Sedang ditekan…' : c.label}
      </Button>
    );
  }
  if (c.kind === 'select') {
    return (
      <div className="space-y-1">
        <label htmlFor={id} className="text-xs font-medium">{c.label}</label>
        <select id={id} value={String(value)} onChange={(e) => setProp(comp.id, c.key, typeof c.options[0].value === 'number' ? Number(e.target.value) : e.target.value)} className="h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring">
          {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
  }
  const shown = override !== undefined ? Number(override) : Number(value);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-xs">
        <label htmlFor={id} className="font-medium">{c.label}</label>
        <span className="font-mono tabular-nums text-muted-foreground">{shown}{c.unit ? ` ${c.unit}` : ''}</span>
      </div>
      <Slider id={id} value={[shown]} min={c.min} max={c.max} step={c.step} disabled={override !== undefined} onValueChange={([v]) => setProp(comp.id, c.key, v)} thumbLabel={c.label} />
      {override !== undefined && <p className="text-[11px] text-muted-foreground">Dikendalikan oleh properti skenario (mobil, kotak, atau matahari).</p>}
    </div>
  );
}

function stateLine(type: string, s: Record<string, unknown>): string {
  switch (type) {
    case 'led': return s.burned ? 'Terbakar 🔥 (tekan Reset)' : s.on ? `Menyala ${Math.round(Number(s.brightness) * 100)}%` : 'Mati';
    case 'servo': return `Sudut ${Math.round(Number(s.angle ?? 90))}°${s.ok ? '' : ' (belum bergerak)'}`;
    case 'buzzer': return s.on ? `Berbunyi ${s.freq} Hz` : 'Diam';
    case 'button': return s.pressed ? 'Ditekan' : 'Dilepas';
    case 'ultrasonic': return s.ok ? `Terhubung · ${s.distance} cm` : 'Belum terhubung lengkap';
    case 'potentiometer': case 'ldr': return s.ok ? 'Terhubung & dapat daya' : 'Belum dapat daya';
    case 'l298n': return `Motor kiri ${Math.round(Number(s.a ?? 0) * 100)}% · kanan ${Math.round(Number(s.b ?? 0) * 100)}%`;
    case 'resistor': return `${s.ohms} Ω`;
    case 'esp32': return `LED biru (GPIO 2) ${Number(s.led2) > 0.05 ? 'menyala' : 'mati'}`;
    default: return '';
  }
}

export function PropertiesPanel() {
  const selected = useProjectStore((s) => s.selected);
  const project = useProjectStore((s) => s.project);
  const { rotate, duplicate, removeSelected, setWireColor } = useProjectStore.getState();
  const states = useSimStore((s) => s.result.states);
  const labels = labelComponents(project.components);

  if (!selected) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <MousePointer2 className="h-6 w-6 text-muted-foreground" />
        <p className="text-sm font-medium">Belum ada yang dipilih</p>
        <p className="text-xs text-muted-foreground">Klik komponen atau kabel di meja untuk melihat dan mengubah propertinya.</p>
      </div>
    );
  }

  if (selected.kind === 'wire') {
    const w = project.wires.find((x) => x.id === selected.id);
    if (!w) return null;
    const name = (key: string) => {
      const [cid, pid] = splitPinKey(key);
      const comp = project.components.find((c) => c.id === cid);
      const pin = comp && getPart(comp.type)?.pins.find((p) => p.id === pid);
      return `${labels[cid] ?? cid} · ${pin?.label ?? pid}`;
    };
    return (
      <div className="space-y-4 p-4">
        <div>
          <p className="font-serif text-2xl leading-tight">Kabel</p>
          <p className="mt-1 text-xs text-muted-foreground">{name(w.from)} ↔ {name(w.to)}</p>
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-medium">Warna kabel</legend>
          <div className="flex flex-wrap gap-2">
            {WIRE_COLORS.map((c) => (
              <button key={c.hex} onClick={() => setWireColor(w.id, c.hex)} aria-label={c.label} aria-pressed={w.color === c.hex}
                className={cn('h-7 w-7 rounded-full border-2 ring-offset-2 ring-offset-background transition-transform hover:scale-110', w.color === c.hex ? 'ring-2 ring-primary' : '')}
                style={{ background: c.hex }} />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Kebiasaan baik: merah untuk 3V3/VIN, hitam untuk GND.</p>
        </fieldset>
        <Button variant="destructive" size="sm" onClick={removeSelected}><Trash2 /> Hapus kabel</Button>
      </div>
    );
  }

  const comp = project.components.find((c) => c.id === selected.id);
  const def = comp && getPart(comp.type);
  if (!comp || !def) return null;
  const Icon = PART_ICONS[def.type];
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">{Icon && <Icon className="h-5 w-5" />}</span>
        <div>
          <p className="font-serif text-2xl leading-tight">{labels[comp.id]}</p>
          <p className="text-xs text-muted-foreground">{def.description}</p>
        </div>
      </div>
      <div className="rounded-md bg-muted px-3 py-2 text-xs" aria-live="polite">
        <span className="font-medium">Status: </span>{stateLine(def.type, states[comp.id] ?? {}) || '—'}
      </div>
      {def.controls?.map((c) => <Control key={c.key} c={c} comp={comp} def={def} />)}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => rotate(comp.id)}><RotateCw /> Putar <kbd className="text-[10px] opacity-60">R</kbd></Button>
        <Button size="sm" variant="outline" onClick={() => duplicate(comp.id)}><Copy /> Duplikat</Button>
        <Button size="sm" variant="destructive" onClick={removeSelected}><Trash2 /> Hapus</Button>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer font-medium">Daftar pin ({def.pins.length})</summary>
        <ul className="mt-2 space-y-1">
          {def.pins.map((p) => <li key={p.id}><span className="font-mono font-semibold">{p.label}</span> — <span className="text-muted-foreground">{p.desc}</span></li>)}
        </ul>
      </details>
    </div>
  );
}
