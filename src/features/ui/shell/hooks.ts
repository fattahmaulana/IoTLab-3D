import { useEffect, useState } from 'react';
import { useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import { useUiStore } from '@/features/ui/store';
import { runOrStop } from './commands';

export function useMediaQuery(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

const isTyping = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (e.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName));
};

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const ui = useUiStore.getState();
      const pj = useProjectStore.getState();
      if (mod && k === 'k') { e.preventDefault(); ui.set({ dialog: ui.dialog === 'commands' ? null : 'commands' }); return; }
      if (mod && k === 'enter') { e.preventDefault(); runOrStop(); return; }
      if (mod && k === 'p') { e.preventDefault(); useSimStore.getState().togglePause(); return; }
      if (ui.dialog || isTyping(e.target)) return;
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); pj.undo(); return; }
      if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) { e.preventDefault(); pj.redo(); return; }
      if (mod && k === 'd' && pj.selected?.kind === 'comp') { e.preventDefault(); pj.duplicate(pj.selected.id); return; }
      if (mod || e.altKey) return;
      if (k === 'delete' || k === 'backspace') { if (pj.selected) { e.preventDefault(); pj.removeSelected(); } return; }
      if (k === 'r' && pj.selected?.kind === 'comp') { pj.rotate(pj.selected.id); return; }
      if (k === 'escape') { if (pj.placing) pj.setPlacing(null); else if (pj.wireStart) pj.cancelWire(); else pj.select(null); return; }
      if (e.key === '?') ui.set({ dialog: 'help' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Bunyi buzzer dengan WebAudio: satu osilator per buzzer yang aktif. */
export function useBuzzerAudio() {
  useEffect(() => {
    let ctx: AudioContext | null = null;
    const voices = new Map<string, { o: OscillatorNode; g: GainNode }>();
    const stop = (id: string) => {
      const v = voices.get(id);
      if (!v || !ctx) return;
      v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
      v.o.stop(ctx.currentTime + 0.05);
      voices.delete(id);
    };
    const unsub = useSimStore.subscribe((s) => {
      const want = new Map<string, number>();
      if (!s.muted && s.status === 'running') {
        for (const c of useProjectStore.getState().project.components) {
          const st = s.result.states[c.id];
          if (c.type === 'buzzer' && st?.on) want.set(c.id, Number(st.freq));
        }
      }
      for (const id of [...voices.keys()]) if (!want.has(id)) stop(id);
      if (!want.size) return;
      try {
        ctx ??= new AudioContext();
      } catch {
        return;
      }
      for (const [id, f] of want) {
        const v = voices.get(id);
        if (v) { v.o.frequency.setTargetAtTime(f, ctx.currentTime, 0.005); continue; }
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = f;
        g.gain.value = 0.04;
        o.connect(g).connect(ctx.destination);
        o.start();
        voices.set(id, { o, g });
      }
    });
    return () => { unsub(); [...voices.keys()].forEach(stop); ctx?.close(); };
  }, []);
}
