import { ArrowRight } from 'lucide-react';
import { Badge } from '@/features/ui/components/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/features/ui/components/dialog';
import { useUiStore } from '@/features/ui/store';
import { emptyProject, templates } from '@/features/workbench/templates';
import { useProjectStore } from '@/features/workbench/store';
import { useSimStore } from '@/features/simulation/store';
import { loadTemplate } from './commands';

const TONE = { Pemula: 'success', Menengah: 'warning', Mahir: 'destructive' } as const;

export function TemplatesDialog() {
  const open = useUiStore((s) => s.dialog === 'templates');
  const set = useUiStore((s) => s.set);
  return (
    <Dialog open={open} onOpenChange={(o) => set({ dialog: o ? 'templates' : null })}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Template proyek</DialogTitle>
          <DialogDescription>Satu klik: komponen, kabel, dan kode langsung siap. Tekan Jalankan untuk mencobanya.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2 sm:grid-cols-2">
          {templates.map((t) => (
            <li key={t.id}>
              <button onClick={() => loadTemplate(t.id)} className="group flex h-full w-full flex-col items-start gap-1 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/60 hover:bg-accent/50" data-testid={`tpl-${t.id}`}>
                <span className="flex w-full items-center gap-2"><span className="font-serif text-xl leading-tight">{t.title}</span><Badge variant={TONE[t.level]} className="ml-auto">{t.level}</Badge></span>
                <span className="text-xs text-muted-foreground">{t.description}</span>
                <span className="mt-auto flex items-center gap-1 pt-1 text-xs font-medium text-primary">Muat <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></span>
              </button>
            </li>
          ))}
          <li>
            <button onClick={() => { useSimStore.getState().reset(); useProjectStore.getState().loadProject(emptyProject()); set({ dialog: null }); }} className="flex h-full w-full flex-col items-start gap-1 rounded-lg border border-dashed p-3 text-left hover:bg-accent/50">
              <span className="font-serif text-xl leading-tight">Proyek kosong</span>
              <span className="text-xs text-muted-foreground">Mulai dari ESP32 saja.</span>
            </button>
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
