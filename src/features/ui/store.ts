import { create } from 'zustand';
import { storage } from '@/lib/utils';
import type { Lang } from '@/i18n';

export type Theme = 'light' | 'dark';
export type Quality = 'low' | 'medium' | 'high';
export type RightTab = 'code' | 'props' | 'serial' | 'connections' | 'status';
export type CenterTab = 'bench' | 'world';
export type LeftTab = 'parts' | 'missions';

interface Prefs { theme: Theme; quality: Quality; lang: Lang }

const systemDark = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
const prefs = storage.get<Partial<Prefs>>('iotlab.prefs', {});

interface UiState extends Prefs {
  rightTab: RightTab;
  centerTab: CenterTab;
  leftTab: LeftTab;
  leftOpen: boolean;
  rightOpen: boolean;
  dialog: null | 'commands' | 'help' | 'templates' | 'onboarding';
  set(patch: Partial<UiState>): void;
  toggleTheme(): void;
}

export const useUiStore = create<UiState>((set, get) => ({
  theme: prefs.theme ?? (systemDark ? 'dark' : 'light'),
  quality: prefs.quality ?? 'medium',
  lang: prefs.lang ?? 'id',
  rightTab: 'code',
  centerTab: 'bench',
  leftTab: 'parts',
  leftOpen: true,
  rightOpen: true,
  dialog: null,
  set: (patch) => set(patch),
  toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
}));

useUiStore.subscribe((s) => {
  storage.set('iotlab.prefs', { theme: s.theme, quality: s.quality, lang: s.lang });
  document.documentElement.classList.toggle('dark', s.theme === 'dark');
});
document.documentElement.classList.toggle('dark', useUiStore.getState().theme === 'dark');
