import { useUiStore } from '@/features/ui/store';
import { translateText } from './en-ui';

export { translateText };

/**
 * Terjemahan tampilan ke Bahasa Inggris di tingkat DOM: setiap teks dan atribut (title, aria-label, placeholder)
 * yang cocok dengan kamus diganti, dan dikembalikan saat bahasa dipindah ke Indonesia.
 * Kode program di editor dan keluaran Serial tidak disentuh (ditandai .cm-content / [data-no-translate]).
 * shortcut: kamus frasa utuh + pola; teks baru yang belum ada di kamus tetap Indonesia — tambahkan ke en-ui.ts.
 */
const ATTRS = ['title', 'aria-label', 'placeholder'] as const;
const SKIP = '.cm-content, .cm-gutters, [data-no-translate], script, style, textarea';

const textOrig = new WeakMap<Text, { src: string; out: string }>();
const attrOrig = new WeakMap<Element, Map<string, { src: string; out: string }>>();
const touchedText = new Set<WeakRef<Text>>();
const touchedEl = new Set<WeakRef<Element>>();

function doText(n: Text) {
  if (n.parentElement?.closest(SKIP)) return;
  const prev = textOrig.get(n);
  const cur = n.nodeValue ?? '';
  if (prev && cur === prev.out) return; // sudah diterjemahkan
  const out = translateText(cur);
  if (out === null) { textOrig.delete(n); return; }
  textOrig.set(n, { src: cur, out });
  touchedText.add(new WeakRef(n));
  n.nodeValue = out;
}

function doAttrs(el: Element) {
  if (el.parentElement?.closest(SKIP)) return; // atribut elemen yang dilewati sendiri (mis. aria-label editor) tetap diterjemahkan
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur === null) continue;
    const map = attrOrig.get(el) ?? new Map();
    if (map.get(a)?.out === cur) continue;
    const out = translateText(cur);
    if (out === null) continue;
    map.set(a, { src: cur, out });
    attrOrig.set(el, map);
    touchedEl.add(new WeakRef(el));
    el.setAttribute(a, out);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  doAttrs(el);
  if (el.matches(SKIP)) return;
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      if (n.nodeType !== Node.ELEMENT_NODE || !(n as Element).matches(SKIP)) return NodeFilter.FILTER_ACCEPT;
      doAttrs(n as Element);
      return NodeFilter.FILTER_REJECT;
    },
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else doAttrs(n as Element);
  }
}

function restore() {
  for (const r of touchedText) {
    const n = r.deref();
    const o = n && textOrig.get(n);
    if (n && o && n.nodeValue === o.out) n.nodeValue = o.src;
    if (n) textOrig.delete(n);
  }
  for (const r of touchedEl) {
    const el = r.deref();
    const map = el && attrOrig.get(el);
    if (el && map) for (const [a, o] of map) if (el.getAttribute(a) === o.out) el.setAttribute(a, o.src);
    if (el) attrOrig.delete(el);
  }
  touchedText.clear();
  touchedEl.clear();
}

/** Pasang sekali di awal aplikasi; mengikuti pilihan bahasa di toko UI. */
export function installDomTranslator() {
  let observer: MutationObserver | null = null;
  const apply = (lang: string) => {
    document.documentElement.lang = lang;
    if (lang === 'en' && !observer) {
      observer = new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'characterData') doText(r.target as Text);
          else if (r.type === 'attributes') doAttrs(r.target as Element);
          else r.addedNodes.forEach(walk);
        }
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
      walk(document.body);
    } else if (lang !== 'en' && observer) {
      observer.disconnect();
      observer = null;
      restore();
    }
  };
  apply(useUiStore.getState().lang);
  return useUiStore.subscribe((s, p) => { if (s.lang !== p.lang) apply(s.lang); });
}
