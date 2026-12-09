import { create } from 'zustand';
import type { CamMode } from './common';

interface WorldUi {
  cam: CamMode;
  resetTick: number;
  gateAuto: boolean;
  /** 0..100 posisi mobil di jalan (mode manual). */
  gatePos: number;
  /** 0 = siang terik, 100 = tengah malam. */
  night: number;
  /** Informasi singkat yang ditampilkan di layar (jarak terbaca, dll). */
  readout: string;
  set(p: Partial<WorldUi>): void;
}

export const useWorldUi = create<WorldUi>((set) => ({
  cam: 0,
  resetTick: 0,
  gateAuto: true,
  gatePos: 20,
  night: 20,
  readout: '',
  set: (p) => set(p),
}));
