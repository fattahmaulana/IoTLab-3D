import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Flame, HelpCircle, Play, Star, Trophy } from 'lucide-react';
import { Badge } from '@/features/ui/components/badge';
import { Button } from '@/features/ui/components/button';
import { Progress } from '@/features/ui/components/progress';
import { ScrollArea } from '@/features/ui/components/scroll-area';
import { cn } from '@/lib/utils';
import { missions, type Level } from './missions';
import { BADGES, POINTS_PER_LEVEL, levelOf, useGameStore } from './store';

const LEVEL_TONE: Record<Level, 'success' | 'warning' | 'destructive'> = { Pemula: 'success', Menengah: 'warning', Mahir: 'destructive' };

function Stats() {
  const { points, streak, badges, completed } = useGameStore();
  const lvl = levelOf(points);
  const into = points % POINTS_PER_LEVEL;
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-1.5 font-semibold"><Star className="h-4 w-4 text-primary" /> Level {lvl}</span>
        <span className="font-mono text-xs text-muted-foreground" data-testid="points">{points} poin</span>
      </div>
      <Progress value={(into / POINTS_PER_LEVEL) * 100} aria-label={`Kemajuan ke level ${lvl + 1}`} />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{POINTS_PER_LEVEL - into} poin lagi ke level {lvl + 1}</span>
        <span className="flex items-center gap-1" title="Hari belajar berturut-turut"><Flame className="h-3.5 w-3.5 text-orange-500" /> {streak} hari</span>
      </div>
      <div className="flex items-center gap-1 pt-1 text-xs">
        <Trophy className="h-3.5 w-3.5" /> {completed.length}/{missions.length} misi
        <span className="ml-auto flex gap-0.5" aria-label={`${badges.length} lencana`}>
          {Object.entries(BADGES).map(([id, b]) => (
            <span key={id} title={`${b.title}: ${b.desc}`} className={cn('text-base', !badges.includes(id) && 'opacity-20 grayscale')} aria-hidden>{b.icon}</span>
          ))}
        </span>
      </div>
    </div>
  );
}

function Detail({ id, onBack }: { id: string; onBack(): void }) {
  const m = missions.find((x) => x.id === id)!;
  const { activeId, completed, start } = useGameStore();
  const [why, setWhy] = useState(false);
  const active = activeId === id;
  const done = completed.includes(id);
  return (
    <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="space-y-3 p-3">
      <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft /> Semua misi</Button>
      <div>
        <div className="mb-1 flex items-center gap-2"><Badge variant={LEVEL_TONE[m.level]}>{m.level}</Badge><span className="text-xs text-muted-foreground">+{m.points} poin</span></div>
        <h3 className="font-semibold">{m.title}</h3>
        <p className="text-sm text-muted-foreground">{m.goal}</p>
      </div>
      {done ? (
        <div className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-2.5 text-sm"><CheckCircle2 className="h-4 w-4 text-success" /> Selesai! Kamu bisa mengulangnya kapan saja.</div>
      ) : active ? (
        <div className="rounded-lg border border-primary/40 bg-accent p-2.5 text-xs text-accent-foreground" role="status">Misi aktif. Jalankan program — misi dicek otomatis.</div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {m.starter && <Button size="sm" onClick={() => start(id, true)} data-testid="start-mission"><Play /> Mulai misi</Button>}
        <Button size="sm" variant={m.starter ? 'outline' : 'default'} onClick={() => start(id, false)}>{m.starter ? 'Pakai rangkaianku' : 'Aktifkan misi'}</Button>
      </div>
      <ol className="space-y-2">
        {m.steps.map((s, i) => (
          <li key={i} className="flex gap-2 text-sm"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{i + 1}</span><span>{s}</span></li>
        ))}
      </ol>
      <Button size="sm" variant="secondary" className="w-full" onClick={() => setWhy(!why)} aria-expanded={why}><HelpCircle /> Kenapa begitu?</Button>
      {why && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-2 rounded-lg bg-muted p-3 text-sm">
          {m.why.map((w, i) => <p key={i}>{w}</p>)}
        </motion.div>
      )}
    </motion.div>
  );
}

export function MissionsPanel() {
  const [open, setOpen] = useState<string | null>(null);
  const { completed, activeId } = useGameStore();
  return (
    <ScrollArea className="h-full">
      {open ? (
        <Detail id={open} onBack={() => setOpen(null)} />
      ) : (
        <div className="space-y-3 p-3">
          <Stats />
          {(['Pemula', 'Menengah', 'Mahir'] as Level[]).map((lvl) => (
            <section key={lvl}>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{lvl}</h3>
              <ul className="space-y-1.5">
                {missions.filter((m) => m.level === lvl).map((m) => (
                  <li key={m.id}>
                    <button onClick={() => setOpen(m.id)} className={cn('flex w-full items-center gap-2 rounded-lg border bg-card p-2.5 text-left text-sm transition-colors hover:bg-accent/60', activeId === m.id && 'border-primary')} data-testid={`mission-${m.id}`}>
                      {completed.includes(m.id) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : <span className="h-4 w-4 shrink-0 rounded-full border-2" />}
                      <span className="min-w-0 flex-1 truncate font-medium">{m.title}</span>
                      {activeId === m.id && <Badge>Aktif</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ScrollArea>
  );
}
