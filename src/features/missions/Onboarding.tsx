import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Cable, Code2, Cpu, Globe2, Rocket } from 'lucide-react';
import { Button } from '@/features/ui/components/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/features/ui/components/dialog';
import { useUiStore } from '@/features/ui/store';
import { prefersReducedMotion } from '@/lib/utils';
import { useGameStore } from './store';

const STEPS = [
  { icon: Cpu, title: 'Selamat datang di IoTLab 3D!', body: 'Di sini kamu merangkai komponen elektronik sungguhan dalam 3D, menulis kode, lalu melihat hasilnya bergerak. Tidak ada yang bisa rusak — bereksperimenlah!' },
  { icon: Cable, title: '1. Rangkai', body: 'Ambil komponen dari panel kiri. Klik bola kecil (pin) lalu klik pin lain untuk membuat kabel. Merah = daya (3V3/VIN), hitam = GND, biru = digital, kuning = analog. Seret meja atau WASD untuk menggeser, Q/E untuk memutar, gulir untuk zoom.' },
  { icon: Code2, title: '2. Tulis kode', body: 'Tab Kode di kanan berisi program. setup() berjalan sekali, loop() diulang terus. Bingung? Klik "Contoh" untuk kode siap pakai.' },
  { icon: Rocket, title: '3. Jalankan', body: 'Tekan tombol Jalankan (atau Ctrl+Enter). LED menyala, servo berputar, dan Serial Monitor menampilkan pesan. Kalau ada yang salah, IoTLab menjelaskan sebabnya.' },
  { icon: Globe2, title: '4. Mainkan skenarionya', body: 'Muat template seperti Palang Pintu atau Lampu Lalu Lintas: mobil, kotak, dan matahari di meja ikut bereaksi pada rangkaianmu. Mulai dari Misi 1 di panel kiri!' },
];

export function Onboarding() {
  const open = useUiStore((s) => s.dialog === 'onboarding');
  const set = useUiStore((s) => s.set);
  const [i, setI] = useState(0);
  const finish = () => {
    useGameStore.getState().finishOnboarding();
    set({ dialog: null, leftTab: 'missions' });
    setI(0);
  };
  const step = STEPS[i];
  const reduce = prefersReducedMotion();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && finish()}>
      <DialogContent className="max-w-md" data-testid="onboarding">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={reduce ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -16 }} transition={{ duration: 0.18 }} className="space-y-3">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-primary text-primary-foreground"><step.icon className="h-6 w-6" /></div>
            <DialogTitle>{step.title}</DialogTitle>
            <DialogDescription className="text-[15px] leading-relaxed text-foreground/85">{step.body}</DialogDescription>
          </motion.div>
        </AnimatePresence>
        <div className="flex items-center justify-between pt-2">
          <div className="flex gap-1.5" aria-label={`Langkah ${i + 1} dari ${STEPS.length}`}>
            {STEPS.map((_, k) => <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30'}`} />)}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={finish}>Lewati</Button>
            {i < STEPS.length - 1 ? (
              <Button size="sm" onClick={() => setI(i + 1)} autoFocus>Lanjut</Button>
            ) : (
              <Button size="sm" onClick={finish} autoFocus>Mulai belajar!</Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
