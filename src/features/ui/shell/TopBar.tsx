import { Command, HelpCircle, LayoutTemplate, Moon, Pause, PanelLeft, PanelRight, Play, Redo2, RotateCcw, Square, Sun, Undo2 } from 'lucide-react';
import { SPEEDS, useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import { Button } from '@/features/ui/components/button';
import { Tip } from '@/features/ui/components/tooltip';
import { useUiStore } from '@/features/ui/store';
import { useT } from '@/i18n';
import { runOrStop } from './commands';

export function TopBar({ onToggleLeft, onToggleRight, compact }: { onToggleLeft(): void; onToggleRight(): void; compact: boolean }) {
  const t = useT();
  const name = useProjectStore((s) => s.project.name);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const { undo, redo, setName } = useProjectStore.getState();
  const status = useSimStore((s) => s.status);
  const speed = useSimStore((s) => s.speed);
  const { togglePause, reset, setSpeed } = useSimStore.getState();
  const theme = useUiStore((s) => s.theme);
  const set = useUiStore((s) => s.set);
  const active = status === 'running' || status === 'paused';

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-background px-2 sm:gap-1.5">
      {!compact && (
        <Tip label={t('top.toggleLeft')}><Button variant="ghost" size="iconSm" onClick={onToggleLeft} aria-label={t('top.toggleLeft')}><PanelLeft /></Button></Tip>
      )}
      <div className="flex items-center gap-2 pr-1">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden><path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" fill="var(--accent-blue)" /><path d="M12 12 21 7.5M12 12v9.5M12 12 3 7.5" stroke="#fff" strokeOpacity=".55" strokeWidth="1" fill="none" /></svg>
        <span className="hidden font-serif text-[22px] leading-none tracking-tight lg:inline">{t('app.name')}</span>
      </div>
      <label className="hidden min-w-0 md:block">
        <span className="sr-only">{t('top.projectName')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-40 rounded-md border border-transparent bg-transparent px-2 text-sm font-medium outline-none hover:border-input focus-visible:border-input focus-visible:ring-2 focus-visible:ring-ring xl:w-56" />
      </label>
      <Button variant="outline" size="sm" onClick={() => set({ dialog: 'templates' })} data-testid="open-templates"><LayoutTemplate /> <span className="hidden sm:inline">{t('top.templates')}</span></Button>
      {!compact && (
        <div className="flex items-center">
          <Tip label={t('top.undo')} shortcut="Ctrl+Z"><Button variant="ghost" size="iconSm" onClick={undo} disabled={!canUndo} aria-label={t('top.undo')}><Undo2 /></Button></Tip>
          <Tip label={t('top.redo')} shortcut="Ctrl+Shift+Z"><Button variant="ghost" size="iconSm" onClick={redo} disabled={!canRedo} aria-label={t('top.redo')}><Redo2 /></Button></Tip>
        </div>
      )}
      <div className="flex-1" />
      <div className="flex items-center gap-1 rounded-lg border bg-card p-0.5">
        <Tip label={active ? t('top.stop') : t('top.run')} shortcut="Ctrl+Enter">
          <Button size="sm" variant={active ? 'destructive' : 'success'} onClick={runOrStop} data-testid="run-button" className="min-w-[6.5rem]">
            {active ? <Square /> : <Play />} {active ? t('top.stop') : t('top.run')}
          </Button>
        </Tip>
        <Tip label={status === 'paused' ? t('top.resume') : t('top.pause')} shortcut="Ctrl+P">
          <Button size="iconSm" variant="ghost" onClick={togglePause} disabled={!active} aria-label={status === 'paused' ? t('top.resume') : t('top.pause')} aria-pressed={status === 'paused'} data-testid="pause-button">
            {status === 'paused' ? <Play /> : <Pause />}
          </Button>
        </Tip>
        <Tip label={t('top.reset')}><Button size="iconSm" variant="ghost" onClick={reset} aria-label={t('top.reset')} data-testid="reset-button"><RotateCcw /></Button></Tip>
        <label className="sr-only" htmlFor="speed">{t('top.speed')}</label>
        <select id="speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 rounded-md bg-transparent px-1 text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring" title={t('top.speed')}>
          {SPEEDS.map((s) => <option key={s} value={s}>{s}x</option>)}
        </select>
      </div>
      <div className="flex-1" />
      <Tip label={t('top.commands')} shortcut="Ctrl+K"><Button variant="ghost" size="iconSm" onClick={() => set({ dialog: 'commands' })} aria-label={t('top.commands')} className="hidden sm:inline-flex"><Command /></Button></Tip>
      <Tip label={t('top.help')} shortcut="?"><Button variant="ghost" size="iconSm" onClick={() => set({ dialog: 'help' })} aria-label={t('top.help')}><HelpCircle /></Button></Tip>
      <Tip label={t('top.theme')}><Button variant="ghost" size="iconSm" onClick={() => useUiStore.getState().toggleTheme()} aria-label={t('top.theme')} data-testid="theme-toggle">{theme === 'dark' ? <Sun /> : <Moon />}</Button></Tip>
      {!compact && (
        <Tip label={t('top.toggleRight')}><Button variant="ghost" size="iconSm" onClick={onToggleRight} aria-label={t('top.toggleRight')}><PanelRight /></Button></Tip>
      )}
    </header>
  );
}
