import { useEffect, useRef, useState } from 'react';
import { Eraser, Terminal } from 'lucide-react';
import { useSimStore } from '@/features/simulation/store';
import { Button } from '@/features/ui/components/button';
import { Switch } from '@/features/ui/components/switch';
import { cn } from '@/lib/utils';

export function SerialPanel() {
  const lines = useSimStore((s) => s.serial);
  const clear = useSimStore((s) => s.clearSerial);
  const [follow, setFollow] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [lines, follow]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-1.5">
        <label className="flex items-center gap-2 text-xs"><Switch checked={follow} onCheckedChange={setFollow} aria-label="Gulir otomatis" /> Gulir otomatis</label>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={clear}><Eraser /> Bersihkan</Button>
      </div>
      <div ref={box} className="min-h-0 flex-1 overflow-auto bg-card p-3 font-mono text-xs leading-relaxed" role="log" aria-live="polite" aria-label="Serial Monitor" data-testid="serial-log">
        {lines.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <Terminal className="h-6 w-6" />
            <p className="font-sans text-sm">Belum ada pesan.</p>
            <p className="font-sans text-xs">Tulis <code className="rounded bg-muted px-1">Serial.println("Halo")</code> lalu tekan Jalankan.</p>
          </div>
        ) : (
          lines.map((l, i) => (
            <div key={i} data-no-translate={l.kind === 'info' || l.kind === 'warn' ? undefined : ''} className={cn('whitespace-pre-wrap break-words', l.kind === 'warn' && 'text-warning-foreground', l.kind === 'info' && 'text-muted-foreground')}>
              {l.text || ' '}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
