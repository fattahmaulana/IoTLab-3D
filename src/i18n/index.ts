import { useUiStore } from '@/features/ui/store';
import { en } from './en';
import { id, type I18nKey } from './id';

export type Lang = 'id' | 'en';
const dicts: Record<Lang, Partial<Record<I18nKey, string>>> = { id, en };

/** Terjemahan sederhana: bahasa aktif, jatuh ke Bahasa Indonesia bila kunci belum diterjemahkan. */
export function translate(lang: Lang, key: I18nKey) {
  return dicts[lang][key] ?? id[key];
}

export function useT() {
  const lang = useUiStore((s) => s.lang);
  return (key: I18nKey) => translate(lang, key);
}
