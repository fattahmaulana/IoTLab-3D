import { useEffect, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, defaultHighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type Completion, type CompletionContext } from '@codemirror/autocomplete';
import { javascript, localCompletionSource } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { lintGutter, setDiagnostics } from '@codemirror/lint';
import { searchKeymap } from '@codemirror/search';
import { useProjectStore } from '@/features/workbench/store';
import { useSimStore } from '@/features/simulation/store';
import { useUiStore } from '@/features/ui/store';

const API: Completion[] = [
  ['pinMode(pin, OUTPUT)', 'Atur pin sebagai OUTPUT, INPUT, atau INPUT_PULLUP'],
  ['digitalWrite(pin, HIGH)', 'Beri pin 5V (HIGH) atau 0V (LOW)'],
  ['digitalRead(pin)', 'Baca pin: HIGH (1) atau LOW (0)'],
  ['analogWrite(pin, nilai)', 'PWM 0–255 di pin ~ (3, 5, 6, 9, 10, 11)'],
  ['analogRead(A0)', 'Baca tegangan pin analog: 0–1023'],
  ['delay(ms)', 'Tunggu sekian milidetik (1000 = 1 detik)'],
  ['millis()', 'Waktu sejak program mulai (milidetik)'],
  ['tone(pin, frekuensi)', 'Bunyikan buzzer dengan nada (Hz)'],
  ['noTone(pin)', 'Hentikan nada'],
  ['map(x, dariMin, dariMax, keMin, keMax)', 'Ubah rentang angka, mis. 0–1023 → 0–255'],
  ['constrain(x, min, max)', 'Batasi angka di antara min dan max'],
  ['random(min, max)', 'Angka acak'],
  ['ultrasonicCm(trig, echo)', 'Jarak dari sensor HC-SR04 (cm)'],
  ['Serial.begin(9600)', 'Mulai Serial Monitor'],
  ['Serial.println(teks)', 'Tulis teks + baris baru ke Serial Monitor'],
  ['Serial.print(teks)', 'Tulis teks ke Serial Monitor'],
  ['new Servo()', 'Buat objek servo, lalu .attach(pin) dan .write(sudut)'],
].map(([label, info]) => ({ label: label.replace(/\(.*$/, ''), apply: label, detail: label.includes('(') ? label.slice(label.indexOf('(')) : '', info, type: 'function' }));

const CONSTS: Completion[] = ['HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map((label) => ({ label, type: 'constant' }));
const SNIPS: Completion[] = [
  { label: 'setup', type: 'keyword', apply: 'function setup() {\n  \n}', info: 'Berjalan sekali saat mulai' },
  { label: 'loop', type: 'keyword', apply: 'function loop() {\n  \n}', info: 'Diulang terus-menerus' },
  { label: 'if', type: 'keyword', apply: 'if () {\n  \n}', info: 'Jika kondisi benar…' },
  { label: 'for', type: 'keyword', apply: 'for (let i = 0; i < 10; i++) {\n  \n}', info: 'Perulangan' },
];

function apiSource(ctx: CompletionContext) {
  const word = ctx.matchBefore(/[\w.]*/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  return { from: word.from, options: [...API, ...CONSTS, ...SNIPS], validFor: /^[\w.]*$/ };
}

const lightTheme = EditorView.theme({
  '&': { backgroundColor: 'hsl(var(--background))', color: 'hsl(var(--foreground))' },
  '.cm-gutters': { backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--muted-foreground))', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'hsl(var(--accent) / 0.5)' },
  '.cm-activeLineGutter': { backgroundColor: 'hsl(var(--accent))' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'hsl(var(--primary) / 0.2)' },
});

/** Akses imperatif untuk panel contoh kode. */
export const editorApi: { view: EditorView | null; insert(text: string): void; replace(text: string): void } = {
  view: null,
  insert(text) {
    const v = this.view;
    if (!v) return;
    const { from, to } = v.state.selection.main;
    v.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
    v.focus();
  },
  replace(text) {
    const v = this.view;
    if (!v) return;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
    v.focus();
  },
};

export function CodeEditor() {
  const host = useRef<HTMLDivElement>(null);
  const themeComp = useRef(new Compartment());
  const theme = useUiStore((s) => s.theme);
  const code = useProjectStore((s) => s.project.code);
  const error = useSimStore((s) => s.error);

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: useProjectStore.getState().project.code,
        extensions: [
          lineNumbers(), highlightActiveLineGutter(), history(), drawSelection(), dropCursor(), indentOnInput(),
          bracketMatching(), closeBrackets(), highlightActiveLine(), lintGutter(),
          javascript(),
          autocompletion({ override: [apiSource, localCompletionSource] }),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, ...searchKeymap, indentWithTab]),
          themeComp.current.of(useUiStore.getState().theme === 'dark' ? oneDark : [lightTheme, syntaxHighlighting(defaultHighlightStyle)]),
          EditorView.updateListener.of((u) => { if (u.docChanged) useProjectStore.getState().setCode(u.state.doc.toString()); }),
          EditorView.contentAttributes.of({ 'aria-label': 'Editor kode program. Tekan Esc lalu Tab untuk keluar dari editor.' }),
        ],
      }),
    });
    editorApi.view = view;
    return () => { view.destroy(); editorApi.view = null; };
  }, []);

  useEffect(() => {
    editorApi.view?.dispatch({ effects: themeComp.current.reconfigure(theme === 'dark' ? oneDark : [lightTheme, syntaxHighlighting(defaultHighlightStyle)]) });
  }, [theme]);

  // Kode diganti dari luar (template, misi) → perbarui isi editor.
  useEffect(() => {
    const v = editorApi.view;
    if (v && v.state.doc.toString() !== code) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: code } });
  }, [code]);

  useEffect(() => {
    const v = editorApi.view;
    if (!v) return;
    if (!error?.line || error.line > v.state.doc.lines) {
      v.dispatch(setDiagnostics(v.state, []));
      return;
    }
    const line = v.state.doc.line(error.line);
    v.dispatch(setDiagnostics(v.state, [{ from: line.from, to: Math.max(line.from, line.to), severity: 'error', message: `${error.title}\n${error.tip ?? ''}` }]));
  }, [error]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" data-testid="code-editor" />;
}
