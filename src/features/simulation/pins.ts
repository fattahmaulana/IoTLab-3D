/** Pin GPIO ESP32 DevKit V1 (30 pin) yang bisa dipakai program. Id pin di papan: `G<nomor>`. */
export const GPIO = [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39];
/** GPIO 34–39 hanya bisa membaca (tanpa OUTPUT dan tanpa pull-up internal). */
export const INPUT_ONLY = [34, 35, 36, 39];
/** Pin yang punya ADC (analogRead 0–4095). */
export const ADC = [2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39];
/** Tegangan logika ESP32. */
export const VCC = 3.3;

export function mcuPinNumber(pinId: string): number | null {
  const g = /^G(\d+)$/.exec(pinId);
  return g ? Number(g[1]) : null;
}

export function mcuPinName(n: number): string {
  return `GPIO${n}`;
}

export const pinKey = (compId: string, pin: string) => `${compId}:${pin}`;

export function splitPinKey(key: string): [string, string] {
  const i = key.lastIndexOf(':');
  return [key.slice(0, i), key.slice(i + 1)];
}
