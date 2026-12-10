import { useEffect, useState } from 'react';
import { AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import { session, useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import { Switch } from '@/features/ui/components/switch';
import { useUiStore, type Quality } from '@/features/ui/store';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';

const DOT = { idle: 'bg-muted-foreground', running: 'bg-success animate-pulse', paused: 'bg-warning', error: 'bg-destructive' };

export function StatusBar() {
  const t = useT();
  const status = useSimStore((s) => s.status);
  const diags = useSimStore((s) => s.result.diagnostics);
  const showFlow = useSimStore((s) => s.showFlow);
  const muted = useSimStore((s) => s.muted);
  const setSim = useSimStore((s) => s.set);
  const counts = useProjectStore((s) => `${s.project.components.length} komponen · ${s.project.wires.length} kabel`);
  const quality = useUiStore((s) => s.quality);
  const lang = useUiStore((s) => s.lang);
  const set = useUiStore((s) => s.set);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setMs(session.controller.simTime), 250);
    return () => clearInterval(id);
  }, []);
  const errors = diags.filter((d) => d.level === 'error').length;
  const warns = diags.length - errors;

  return (
    <footer className="flex h-8 shrink-0 items-center gap-3 border-t bg-card px-3 font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground" aria-label="Status">
      <span className="flex items-center gap-1.5 font-medium text-foreground" role="status" data-testid="sim-status" data-status={status}>
        <span className={cn('h-2 w-2 rounded-full', DOT[status])} />{t(`status.${status}`)}
      </span>
      {status !== 'idle' && <span className="hidden font-mono tabular-nums sm:inline">{(ms / 1000).toFixed(1)} s</span>}
      <span className="hidden md:inline">{counts}</span>
      {diags.length > 0 && (
        <button className={cn('flex items-center gap-1 rounded px-1 hover:bg-accent', errors ? 'text-destructive' : 'text-warning-foreground')} onClick={() => set({ rightTab: 'status', rightOpen: true })} data-testid="diag-count">
          <AlertTriangle className="h-3.5 w-3.5" /> {errors ? `${errors} masalah` : ''}{errors && warns ? ', ' : ''}{warns ? `${warns} peringatan` : ''}
        </button>
      )}
      <div className="flex-1" />
      <label className="flex items-center gap-1.5">
        <Switch checked={showFlow} onCheckedChange={(v) => setSim({ showFlow: v })} className="scale-75" aria-label={t('status.flow')} /> <span className="hidden sm:inline">{t('status.flow')}</span>
      </label>
      <button className="flex items-center gap-1 rounded px-1 hover:bg-accent" onClick={() => setSim({ muted: !muted })} aria-pressed={muted} aria-label={t('status.sound')}>
        {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>
      <label className="flex items-center gap-1">
        <span className="hidden sm:inline">{t('status.quality')}</span>
        <select value={quality} onChange={(e) => set({ quality: e.target.value as Quality })} className="rounded bg-transparent outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" aria-label={t('status.quality')}>
          {(['low', 'medium', 'high'] as const).map((q) => <option key={q} value={q}>{t(`quality.${q}`)}</option>)}
        </select>
      </label>
      <select value={lang} onChange={(e) => set({ lang: e.target.value as 'id' | 'en' })} className="rounded bg-transparent outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" aria-label="Bahasa / Language">
        <option value="id">ID</option>
        <option value="en">EN</option>
      </select>
    </footer>
  );
}
