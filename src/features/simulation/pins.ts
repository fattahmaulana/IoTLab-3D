/** Pemetaan nama pin header Arduino ke nomor pin program (A0..A5 = 14..19, seperti Arduino asli). */
export function mcuPinNumber(pinId: string): number | null {
  const d = /^D(\d+)$/.exec(pinId);
  if (d) return Number(d[1]);
  const a = /^A([0-5])$/.exec(pinId);
  if (a) return 14 + Number(a[1]);
  return null;
}

export function mcuPinName(n: number): string {
  return n >= 14 && n <= 19 ? `A${n - 14}` : `D${n}`;
}

export const pinKey = (compId: string, pin: string) => `${compId}:${pin}`;

export function splitPinKey(key: string): [string, string] {
  const i = key.lastIndexOf(':');
  return [key.slice(0, i), key.slice(i + 1)];
}
