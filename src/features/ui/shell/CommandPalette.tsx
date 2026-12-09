import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/features/ui/components/dialog';
import { useUiStore } from '@/features/ui/store';
import { cn } from '@/lib/utils';
import { buildCommands } from './commands';

export function CommandPalette() {
  const open = useUiStore((s) => s.dialog === 'commands');
  const set = useUiStore((s) => s.set);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => buildCommands(), [open]);
  const list = all.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  const close = () => { set({ dialog: null }); setQ(''); setIdx(0); };
  const exec = (i: number) => { const c = list[i]; if (!c) return; close(); c.run(); };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="top-[20%] max-w-lg translate-y-0 gap-0 p-0" hideClose aria-describedby={undefined}>
        <DialogTitle className="sr-only">Palet perintah</DialogTitle>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setIdx(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(list.length - 1, i + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
              if (e.key === 'Enter') { e.preventDefault(); exec(idx); }
            }}
            placeholder="Ketik perintah… (mis. “jalankan”, “led”, “tema”)"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            role="combobox"
            aria-expanded
            aria-controls="cmd-list"
            aria-activedescendant={list[idx] ? `cmd-${list[idx].id}` : undefined}
          />
        </div>
        <ul id="cmd-list" role="listbox" className="max-h-80 overflow-auto p-1.5">
          {list.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Tidak ada perintah yang cocok.</li>}
          {list.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === idx}
              onMouseMove={() => setIdx(i)}
              onClick={() => exec(i)}
              className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm', i === idx && 'bg-accent text-accent-foreground')}
            >
              <span className="w-28 shrink-0 text-[11px] text-muted-foreground">{c.group}</span>
              <span className="flex-1">{c.label}</span>
              {c.shortcut && <kbd className="rounded border bg-muted px-1.5 font-mono text-[10px]">{c.shortcut}</kbd>}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
