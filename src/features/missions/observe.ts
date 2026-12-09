import type { PlacedComponent, SimResult } from '@/features/simulation/types';

/** Rekaman perilaku rangkaian selama satu kali program berjalan; dipakai untuk mengecek misi. */
export interface Observations {
  litColors: string[];
  colorOrder: string[];
  ledToggles: number;
  pwmSeen: boolean;
  burnedAny: boolean;
  pressedLit: boolean;
  releasedDark: boolean;
  servoMin: number;
  servoMax: number;
  ultrasonicOk: boolean;
  analogSensorOk: boolean;
  motorForward: boolean;
  motorTurnOrBack: boolean;
  buzzerOn: boolean;
  serialNumbers: number;
  lastLedOn: boolean;
}

export const emptyObservations = (): Observations => ({
  litColors: [], colorOrder: [], ledToggles: 0, pwmSeen: false, burnedAny: false,
  pressedLit: false, releasedDark: false, servoMin: 999, servoMax: -1, ultrasonicOk: false,
  analogSensorOk: false, motorForward: false, motorTurnOrBack: false, buzzerOn: false, serialNumbers: 0, lastLedOn: false,
});

export function observe(o: Observations, r: SimResult, comps: PlacedComponent[]): Observations {
  const n = { ...o };
  const of = (type: string) => comps.filter((c) => c.type === type);
  const leds = of('led');
  const lit = leds.filter((c) => r.states[c.id]?.on);
  const anyOn = lit.length > 0;
  if (anyOn !== o.lastLedOn) n.ledToggles = o.ledToggles + 1;
  n.lastLedOn = anyOn;
  for (const c of lit) {
    const color = String(c.props.color ?? 'red');
    if (!n.litColors.includes(color)) n.litColors = [...n.litColors, color];
    if (lit.length === 1 && n.colorOrder[n.colorOrder.length - 1] !== color) n.colorOrder = [...n.colorOrder, color].slice(-12);
    const b = Number(r.states[c.id]?.brightness ?? 0);
    if (b > 0.1 && b < 0.9) n.pwmSeen = true;
  }
  if (leds.some((c) => r.states[c.id]?.burned)) n.burnedAny = true;

  const buttons = of('button');
  if (buttons.length && leds.length) {
    const pressed = buttons.some((b) => r.states[b.id]?.pressed);
    if (pressed && anyOn) n.pressedLit = true;
    if (!pressed && !anyOn && n.pressedLit) n.releasedDark = true;
  }
  for (const s of of('servo')) {
    if (!r.states[s.id]?.ok) continue;
    const a = Number(r.states[s.id].angle);
    n.servoMin = Math.min(n.servoMin, a);
    n.servoMax = Math.max(n.servoMax, a);
  }
  if (of('ultrasonic').some((c) => r.states[c.id]?.ok)) n.ultrasonicOk = true;
  if ([...of('potentiometer'), ...of('ldr')].some((c) => r.states[c.id]?.ok)) n.analogSensorOk = true;
  for (const m of of('l298n')) {
    const a = Number(r.states[m.id]?.a ?? 0), b = Number(r.states[m.id]?.b ?? 0);
    if (a > 0 && b > 0) n.motorForward = true;
    if ((a < 0 && b < 0) || a * b < 0) n.motorTurnOrBack = true;
  }
  if (of('buzzer').some((c) => r.states[c.id]?.on)) n.buzzerOn = true;
  return n;
}

export function observeSerial(o: Observations, text: string): Observations {
  const nums = text.match(/\d+/g)?.length ?? 0;
  return nums ? { ...o, serialNumbers: o.serialNumbers + nums } : o;
}
