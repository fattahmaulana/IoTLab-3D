import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/features/ui/components/dialog';
import { useUiStore } from '@/features/ui/store';
import { PIN_COLORS } from '@/features/workbench/PinMarker';

export const SHORTCUTS: [string, string][] = [
  ['Ctrl + Enter', 'Jalankan / hentikan program'],
  ['Ctrl + P', 'Jeda / lanjutkan'],
  ['Ctrl + Z', 'Urungkan'],
  ['Ctrl + Shift + Z / Ctrl + Y', 'Ulangi'],
  ['Delete / Backspace', 'Hapus komponen atau kabel terpilih'],
  ['R', 'Putar komponen terpilih 90°'],
  ['Ctrl + D', 'Duplikat komponen terpilih'],
  ['Esc', 'Batal membuat kabel / batal memilih'],
  ['Ctrl + K', 'Palet perintah'],
  ['?', 'Bantuan ini'],
  ['Seret meja / W A S D / panah', 'Geser kamera'],
  ['Q / E', 'Putar kamera 90°'],
  ['Gulir mouse / tombol + −', 'Zoom'],
];

export function HelpDialog() {
  const open = useUiStore((s) => s.dialog === 'help');
  const set = useUiStore((s) => s.set);
  return (
    <Dialog open={open} onOpenChange={(o) => set({ dialog: o ? 'help' : null })}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Bantuan & shortcut</DialogTitle>
          <DialogDescription>Semua bisa dilakukan dengan mouse, sentuhan, atau keyboard.</DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
          <tbody>
            {SHORTCUTS.map(([k, v]) => (
              <tr key={k} className="border-b last:border-0">
                <td className="py-1.5 pr-4"><kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">{k}</kbd></td>
                <td className="py-1.5">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <p className="mb-1.5 text-sm font-semibold">Warna pin</p>
          <div className="flex flex-wrap gap-3 text-xs">
            {[['power', '3V3 / VIN / daya'], ['gnd', 'GND'], ['digital', 'Digital'], ['analog', 'Analog'], ['passive', 'Kaki pasif']].map(([r, l]) => (
              <span key={r} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full ring-1 ring-border" style={{ background: PIN_COLORS[r as keyof typeof PIN_COLORS] }} />{l}</span>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
