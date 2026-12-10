import type { Category, PartDef } from '@/features/simulation/types';

// Menambah komponen baru = menambah satu file `*.part.tsx` di folder ini (dimuat otomatis).
const modules = import.meta.glob<{ default: PartDef }>('./*.part.tsx', { eager: true });

const ORDER: Category[] = ['board', 'output', 'passive', 'input', 'sensor', 'actuator', 'prop'];

export const parts: PartDef[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));

const byType = new Map(parts.map((p) => [p.type, p]));

export const getPart = (type: string): PartDef | undefined => byType.get(type);

export const CATEGORY_LABEL: Record<Category, string> = {
  board: 'Papan',
  output: 'Output',
  passive: 'Pasif',
  input: 'Input',
  sensor: 'Sensor',
  actuator: 'Penggerak',
  prop: 'Skenario',
};
