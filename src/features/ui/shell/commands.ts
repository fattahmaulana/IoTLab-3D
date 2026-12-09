import { useSimStore } from '@/features/simulation/store';
import { useProjectStore } from '@/features/workbench/store';
import { parts } from '@/features/workbench/parts';
import { templates } from '@/features/workbench/templates';
import { useUiStore } from '@/features/ui/store';
import { toast } from 'sonner';

export interface Command {
  id: string;
  label: string;
  group: 'Simulasi' | 'Proyek' | 'Tambah komponen' | 'Template' | 'Tampilan';
  shortcut?: string;
  run(): void;
}

export function runOrStop() {
  const s = useSimStore.getState();
  if (s.status === 'running' || s.status === 'paused') s.stop();
  else s.run();
}

export function loadTemplate(id: string) {
  const t = templates.find((x) => x.id === id);
  if (!t) return;
  useSimStore.getState().reset();
  useProjectStore.getState().loadProject(t.project);
  useUiStore.getState().set({ dialog: null });
  toast.success(`Template "${t.title}" dimuat`, { description: 'Tekan Jalankan untuk mencobanya. Ctrl+Z untuk membatalkan.' });
}

export function buildCommands(): Command[] {
  const ui = useUiStore.getState();
  const pj = useProjectStore.getState();
  const sim = useSimStore.getState();
  return [
    { id: 'run', label: 'Jalankan / hentikan program', group: 'Simulasi', shortcut: 'Ctrl+Enter', run: runOrStop },
    { id: 'pause', label: 'Jeda / lanjutkan', group: 'Simulasi', shortcut: 'Ctrl+P', run: () => sim.togglePause() },
    { id: 'reset', label: 'Reset simulasi (ganti LED terbakar)', group: 'Simulasi', run: () => sim.reset() },
    { id: 'flow', label: 'Tampilkan/sembunyikan aliran arus', group: 'Simulasi', run: () => sim.set({ showFlow: !sim.showFlow }) },
    ...[0.5, 1, 2, 4].map((v) => ({ id: `speed${v}`, label: `Kecepatan simulasi ${v}x`, group: 'Simulasi' as const, run: () => sim.setSpeed(v) })),
    { id: 'undo', label: 'Urungkan', group: 'Proyek', shortcut: 'Ctrl+Z', run: () => pj.undo() },
    { id: 'redo', label: 'Ulangi', group: 'Proyek', shortcut: 'Ctrl+Shift+Z', run: () => pj.redo() },
    { id: 'templates', label: 'Buka daftar template', group: 'Proyek', run: () => ui.set({ dialog: 'templates' }) },
    { id: 'clear-serial', label: 'Bersihkan Serial Monitor', group: 'Proyek', run: () => sim.clearSerial() },
    ...templates.map((t) => ({ id: `tpl-${t.id}`, label: `Template: ${t.title}`, group: 'Template' as const, run: () => loadTemplate(t.id) })),
    ...parts.map((p) => ({ id: `add-${p.type}`, label: `Tambah ${p.name}`, group: 'Tambah komponen' as const, run: () => pj.addComponent(p.type) })),
    { id: 'theme', label: 'Ganti tema terang/gelap', group: 'Tampilan', run: () => ui.toggleTheme() },
    { id: 'world', label: 'Buka Dunia 3D', group: 'Tampilan', run: () => ui.set({ centerTab: 'world' }) },
    { id: 'bench', label: 'Buka Meja Kerja', group: 'Tampilan', run: () => ui.set({ centerTab: 'bench' }) },
    { id: 'camera', label: 'Reset kamera meja kerja', group: 'Tampilan', run: () => window.dispatchEvent(new Event('iotlab:camera-reset')) },
    { id: 'help', label: 'Bantuan & daftar shortcut', group: 'Tampilan', shortcut: '?', run: () => ui.set({ dialog: 'help' }) },
    { id: 'tour', label: 'Tur singkat (onboarding)', group: 'Tampilan', run: () => ui.set({ dialog: 'onboarding' }) },
    ...(['low', 'medium', 'high'] as const).map((q) => ({ id: `q-${q}`, label: `Kualitas 3D: ${{ low: 'Rendah', medium: 'Sedang', high: 'Tinggi' }[q]}`, group: 'Tampilan' as const, run: () => ui.set({ quality: q }) })),
  ];
}
