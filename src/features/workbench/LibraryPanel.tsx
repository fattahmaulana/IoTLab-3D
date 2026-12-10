import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Category } from '@/features/simulation/types';
import { ScrollArea } from '@/features/ui/components/scroll-area';
import { PART_ICONS } from '@/features/ui/partIcons';
import { useT } from '@/i18n';
import { cn } from '@/lib/utils';
import { CATEGORY_LABEL, parts } from './parts';
import { useProjectStore } from './store';

export function LibraryPanel() {
  const t = useT();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const add = useProjectStore((s) => s.addComponent);
  const placing = useProjectStore((s) => s.placing);
  const setPlacing = useProjectStore((s) => s.setPlacing);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return parts.filter((p) => (cat === 'all' || p.category === cat) && (!s || [p.name, p.description, ...(p.keywords ?? [])].join(' ').toLowerCase().includes(s)));
  }, [q, cat]);
  const cats = ['all', ...new Set(parts.map((p) => p.category))] as (Category | 'all')[];

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 p-3 pb-2">
        <label className="relative block">
          <span className="sr-only">{t('left.search')}</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('left.search')}
            className="h-8 w-full rounded-md border bg-background pl-8 pr-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="part-search"
          />
        </label>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Kategori">
          {cats.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className={cn('rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors', cat === c ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}
            >
              {c === 'all' ? 'Semua' : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="grid gap-1.5 px-3 pb-3" aria-label="Daftar komponen">
          {list.map((p) => {
            const Icon = PART_ICONS[p.type] ?? Search;
            return (
              <li key={p.type}>
                <button
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData('application/x-iotlab-part', p.type); e.dataTransfer.effectAllowed = 'copy'; }}
                  // Mouse/sentuh: pilih lalu klik meja untuk menaruh satu. Keyboard (detail 0): langsung ditaruh.
                  onClick={(e) => (e.detail === 0 ? add(p.type) : setPlacing(placing === p.type ? null : p.type))}
                  aria-pressed={placing === p.type}
                  className="group flex w-full items-start gap-2.5 rounded-lg border bg-card p-2 text-left transition-all hover:border-primary/50 hover:bg-accent/50 hover:shadow-sm active:scale-[0.99] aria-pressed:border-primary aria-pressed:bg-accent"
                  data-testid={`add-${p.type}`}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-tight">{p.name}</span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{p.description}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {list.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">Tidak ada komponen “{q}”.</li>}
        </ul>
      </ScrollArea>
      <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">Klik komponen, lalu klik meja untuk menaruh. Esc untuk batal.</p>
    </div>
  );
}
