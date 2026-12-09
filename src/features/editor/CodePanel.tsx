import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, BookOpen, ClipboardPaste, Replace, X } from 'lucide-react';
import { useSimStore } from '@/features/simulation/store';
import { Button } from '@/features/ui/components/button';
import { ScrollArea } from '@/features/ui/components/scroll-area';
import { CodeEditor, editorApi } from './CodeEditor';
import { snippets } from './snippets';

export function ErrorCard() {
  const error = useSimStore((s) => s.error);
  const set = useSimStore((s) => s.set);
  return (
    <AnimatePresence>
      {error && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          role="alert"
          className="m-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm"
          data-testid="error-card"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-destructive">{error.title}</p>
              <p className="mt-0.5 text-foreground/90">{error.message}</p>
              {error.tip && <p className="mt-1 text-xs text-muted-foreground">💡 {error.tip}</p>}
            </div>
            <button className="rounded p-0.5 text-muted-foreground hover:text-foreground" aria-label="Tutup pesan" onClick={() => set({ error: null })}>
              <X className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Snippets({ onClose }: { onClose(): void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <p className="text-sm font-semibold">Contoh kode siap pakai</p>
        <Button size="sm" variant="ghost" onClick={onClose}>Kembali ke kode</Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="grid gap-2 p-3">
          {snippets.map((s) => (
            <li key={s.id} className="rounded-lg border bg-card p-3">
              <p className="text-sm font-semibold">{s.title}</p>
              <p className="text-xs text-muted-foreground">{s.desc}</p>
              <pre className="mt-2 max-h-28 overflow-hidden rounded bg-muted p-2 font-mono text-[11px] leading-snug text-muted-foreground">{s.code.split('\n').slice(0, 6).join('\n')}…</pre>
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => { onClose(); setTimeout(() => editorApi.replace(s.code)); }}><Replace /> Pakai kode ini</Button>
                <Button size="sm" variant="outline" onClick={() => { onClose(); setTimeout(() => editorApi.insert(s.code)); }}><ClipboardPaste /> Sisipkan</Button>
              </div>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
}

export function CodePanel() {
  const [showSnippets, setShowSnippets] = useState(false);
  return (
    <div className="flex h-full flex-col">
      {showSnippets ? (
        <Snippets onClose={() => setShowSnippets(false)} />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
            <p className="text-xs text-muted-foreground">JavaScript gaya Arduino · <kbd className="font-mono">Ctrl+Space</kbd> saran</p>
            <Button size="sm" variant="outline" onClick={() => setShowSnippets(true)}><BookOpen /> Contoh</Button>
          </div>
          <ErrorCard />
          <div className="min-h-0 flex-1"><CodeEditor /></div>
        </>
      )}
    </div>
  );
}
