import { getPart } from './parts';
import { splitPinKey } from '@/features/simulation/pins';
import type { PinRole, PlacedComponent } from '@/features/simulation/types';

export const WIRE_COLORS = [
  { hex: '#e5484d', label: 'Merah' },
  { hex: '#1f1f23', label: 'Hitam' },
  { hex: '#3e63dd', label: 'Biru' },
  { hex: '#f5d90a', label: 'Kuning' },
  { hex: '#30a46c', label: 'Hijau' },
  { hex: '#f76b15', label: 'Oranye' },
  { hex: '#8e4ec6', label: 'Ungu' },
  { hex: '#eeeeee', label: 'Putih' },
];
const SIGNAL = ['#3e63dd', '#f5d90a', '#30a46c', '#f76b15', '#8e4ec6', '#eeeeee'];

export function pinRole(components: PlacedComponent[], key: string): PinRole | undefined {
  const [cid, pid] = splitPinKey(key);
  const c = components.find((x) => x.id === cid);
  return c ? getPart(c.type)?.pins.find((p) => p.id === pid)?.role : undefined;
}

/** Merah untuk daya, hitam untuk GND, warna lain bergiliran untuk sinyal. */
export function autoWireColor(components: PlacedComponent[], from: string, to: string, index: number) {
  const roles = [pinRole(components, from), pinRole(components, to)];
  if (roles.includes('gnd')) return '#1f1f23';
  if (roles.includes('power')) return '#e5484d';
  return SIGNAL[index % SIGNAL.length];
}
