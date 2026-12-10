/* eslint-disable @typescript-eslint/no-this-alias */
/**
 * Inti runtime yang berjalan di dalam Web Worker.
 * PENTING: fungsi ini di-`toString()` dan dimasukkan ke Blob, jadi tidak boleh memakai import
 * atau variabel dari luar fungsinya.
 */
export type Post = (msg: any) => void;

export function runtimeCore(post: Post) {
  // Disalin dari pins.ts karena fungsi ini dijalankan terpisah di Worker.
  const GPIO = [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39];
  const INPUT_ONLY = [34, 35, 36, 39];
  const ADC = [2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39];
  const STOP = { stop: true };
  let speed = 1;
  let paused = false;
  let stopped = false;
  let simBase = 0;
  let realBase = performance.now();
  let waiters: (() => void)[] = [];
  let inputs: { digital: Record<number, number>; analog: Record<number, number>; ultrasonic: Record<string, number> } = { digital: {}, analog: {}, ultrasonic: {} };
  const pins: Record<number, { mode: string; value: number; duty: number; tone: number; servo: number | null }> = {};
  const warned: Record<string, boolean> = {};
  let serialBuf = '';
  let lastYield = performance.now();

  const now = () => (paused ? simBase : simBase + (performance.now() - realBase) * speed);
  const rebase = () => { simBase = now(); realBase = performance.now(); };
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const fail = (message: string) => { const e = new Error(message); e.name = 'IoTError'; return e; };
  const warnOnce = (key: string, text: string) => { if (!warned[key]) { warned[key] = true; post({ type: 'warn', text }); } };

  const flush = () => { if (serialBuf) { post({ type: 'serial', text: serialBuf }); serialBuf = ''; } };
  const hb = setInterval(() => { flush(); post({ type: 'hb', t: Math.floor(now()) }); }, 200);

  function pinNum(p: unknown, fn: string) {
    const n = Number(p);
    if (n === 1 || n === 3) throw fail(`${fn}: GPIO ${n} dipakai Serial (USB) untuk Serial Monitor. Pilih pin lain, misalnya 4, 5, 18, atau 23.`);
    if (!GPIO.includes(n)) throw fail(`${fn}: GPIO ${String(p)} tidak ada di ESP32 DevKit. Pakai nomor yang tertulis di papan, misalnya 2, 4, 5, 13, 18, 23, 25–27, 32–35.`);
    return n;
  }
  function setPin(n: number, patch: Partial<(typeof pins)[number]>) {
    const cur = pins[n] ?? { mode: 'INPUT', value: 0, duty: 0, tone: 0, servo: null };
    const next = { ...cur, ...patch };
    if (JSON.stringify(cur) === JSON.stringify(next) && pins[n]) return;
    pins[n] = next;
    post({ type: 'pin', pin: n, state: next });
  }
  async function checkpoint() {
    if (stopped) throw STOP;
    while (paused) {
      await new Promise<void>((r) => waiters.push(r));
      if (stopped) throw STOP;
    }
  }
  async function delay(ms: unknown) {
    const target = now() + Math.max(0, Number(ms) || 0);
    lastYield = performance.now();
    for (;;) {
      await checkpoint();
      const remain = target - now();
      if (remain <= 0) break;
      await sleep(Math.min(remain / speed, 40));
    }
  }

  const api: Record<string, unknown> = {
    HIGH: 1, LOW: 0, OUTPUT: 'OUTPUT', INPUT: 'INPUT', INPUT_PULLUP: 'INPUT_PULLUP', LED_BUILTIN: 2,
    pinMode(p: unknown, mode: unknown) {
      const n = pinNum(p, 'pinMode');
      if (mode !== 'OUTPUT' && mode !== 'INPUT' && mode !== 'INPUT_PULLUP') throw fail('pinMode: mode harus OUTPUT, INPUT, atau INPUT_PULLUP.');
      if (INPUT_ONLY.includes(n) && mode !== 'INPUT') {
        throw fail(`pinMode: GPIO ${n} hanya bisa INPUT (GPIO 34–39 tidak bisa OUTPUT dan tidak punya pull-up). Pakai pin lain, misalnya 4, 5, atau 23.`);
      }
      setPin(n, { mode: mode as string, ...(mode !== 'OUTPUT' ? { value: 0, duty: 0 } : {}) });
    },
    digitalWrite(p: unknown, v: unknown) {
      const n = pinNum(p, 'digitalWrite');
      const val = v ? 1 : 0;
      if (pins[n]?.mode !== 'OUTPUT') {
        warnOnce(`pm${n}`, `Pin ${n} belum diatur pinMode(${n}, OUTPUT), jadi hanya menyala redup. Tambahkan di setup().`);
        setPin(n, { mode: val ? 'INPUT_PULLUP' : 'INPUT' });
        return;
      }
      setPin(n, { value: val, duty: val, tone: 0 });
    },
    digitalRead(p: unknown) {
      const n = pinNum(p, 'digitalRead');
      if (pins[n]?.mode === 'OUTPUT') return pins[n].value;
      return inputs.digital[n] ?? 0;
    },
    analogWrite(p: unknown, v: unknown) {
      const n = pinNum(p, 'analogWrite');
      const x = Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
      if (INPUT_ONLY.includes(n)) throw fail(`analogWrite: GPIO ${n} hanya bisa INPUT. Pakai pin keluaran, misalnya 4, 5, atau 23.`);
      setPin(n, { mode: 'OUTPUT', value: x >= 128 ? 1 : 0, duty: x / 255, tone: 0 });
    },
    analogRead(p: unknown) {
      const n = Number(p);
      if (!ADC.includes(n)) throw fail(`analogRead: GPIO ${String(p)} tidak bisa membaca analog. Pakai GPIO 32, 33, 34, 35, 36, atau 39.`);
      return inputs.analog[n] ?? 0;
    },
    delay,
    delayMicroseconds: (us: unknown) => delay((Number(us) || 0) / 1000),
    millis: () => Math.floor(now()),
    micros: () => Math.floor(now() * 1000),
    tone(p: unknown, freq: unknown, dur?: unknown) {
      const n = pinNum(p, 'tone');
      const f = Math.max(31, Math.min(20000, Number(freq) || 0));
      setPin(n, { mode: 'OUTPUT', tone: f, value: 1, duty: 0.5 });
      if (dur !== undefined) {
        setTimeout(() => { if (pins[n]?.tone === f) setPin(n, { tone: 0, value: 0, duty: 0 }); }, (Number(dur) || 0) / speed);
      }
    },
    noTone(p: unknown) { setPin(pinNum(p, 'noTone'), { tone: 0, value: 0, duty: 0 }); },
    map: (x: number, a: number, b: number, c: number, d: number) => (b === a ? c : Math.trunc(((x - a) * (d - c)) / (b - a) + c)),
    constrain: (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
    random: (a: number, b?: number) => (b === undefined ? Math.floor(Math.random() * a) : Math.floor(a + Math.random() * (b - a))),
    abs: Math.abs, min: Math.min, max: Math.max,
    ultrasonicCm(trig: unknown, echo: unknown) {
      const t = pinNum(trig, 'ultrasonicCm'), e = pinNum(echo, 'ultrasonicCm');
      const d = inputs.ultrasonic[`${t}:${e}`];
      if (d === undefined) warnOnce(`us${t}:${e}`, `ultrasonicCm(${t}, ${e}) mengembalikan 0: sensor belum tersambung benar ke pin ${t} (Trig) dan ${e} (Echo).`);
      return d === undefined ? 0 : Math.round(d);
    },
    Serial: {
      begin() { /* baud diabaikan di simulasi */ },
      print(x: unknown = '') { serialBuf += String(x); if (serialBuf.length > 4000) flush(); },
      println(x: unknown = '') { serialBuf += `${String(x)}\n`; if (serialBuf.length > 4000) flush(); },
    },
    Servo: function Servo(this: any) {
      const self = this;
      self.pin = -1;
      self.angle = 90;
      self.attach = (p: unknown) => { self.pin = pinNum(p, 'servo.attach'); setPin(self.pin, { mode: 'OUTPUT', servo: self.angle }); };
      self.write = (a: unknown) => {
        self.angle = Math.max(0, Math.min(180, Math.round(Number(a) || 0)));
        if (self.pin < 0) throw fail('servo.write dipanggil sebelum servo.attach(pin).');
        setPin(self.pin, { servo: self.angle });
      };
      self.read = () => self.angle;
      self.detach = () => { if (self.pin >= 0) setPin(self.pin, { servo: null }); };
    },
  };

  function lineFromStack(stack: string | undefined, base: number) {
    const m = /<anonymous>:(\d+):\d+/.exec(stack ?? '') ?? /Function:(\d+):\d+/.exec(stack ?? '');
    return m ? Number(m[1]) - base + 1 : undefined;
  }

  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  // Parameter tambahan menutupi akses langsung ke lingkungan worker.
  const SHADOW = ['self', 'globalThis', 'postMessage', 'close', 'onmessage', 'fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts'];
  let baseLine = 3;
  try { new AsyncFunction('throw new Error()')().catch((e: Error) => { baseLine = lineFromStack(e.stack, 1) ?? 3; }); } catch { /* abaikan */ }

  async function run(code: string) {
    const names = Object.keys(api);
    let prog: { setup: () => Promise<void>; loop: () => Promise<void> };
    try {
      const fn = new AsyncFunction(...names, ...SHADOW, `${code}\n;return { setup, loop };`);
      const NET = ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts'];
      const blocked = (k: string) => () => { throw fail(`${k} diblokir: program simulasi tidak boleh mengakses internet atau file.`); };
      prog = await fn(...names.map((k) => api[k]), ...SHADOW.map((k) => (NET.includes(k) ? blocked(k) : undefined)));
      post({ type: 'status', status: 'setup' });
      await prog.setup();
      post({ type: 'status', status: 'loop' });
      for (;;) {
        await prog.loop();
        await checkpoint();
        if (performance.now() - lastYield > 8) {
          lastYield = performance.now();
          await sleep(0);
        }
      }
    } catch (e) {
      if (e === STOP) return;
      const err = e as Error;
      flush();
      post({ type: 'error', name: err?.name ?? 'Error', message: err?.message ?? String(e), line: lineFromStack(err?.stack, baseLine) });
    }
  }

  return function onMessage(msg: any) {
    switch (msg.type) {
      case 'start':
        speed = msg.speed ?? 1;
        if (msg.inputs) inputs = msg.inputs;
        run(msg.code);
        break;
      case 'inputs':
        inputs = msg.inputs;
        break;
      case 'speed':
        rebase();
        speed = msg.speed;
        break;
      case 'pause':
        if (!paused) { simBase = now(); paused = true; }
        break;
      case 'resume':
        if (paused) { realBase = performance.now(); paused = false; const w = waiters; waiters = []; w.forEach((r) => r()); }
        break;
      case 'stop': {
        stopped = true;
        clearInterval(hb);
        const w = waiters; waiters = []; w.forEach((r) => r());
        break;
      }
    }
  };
}

/** Kode Worker lengkap: memblokir akses jaringan lalu menjalankan runtimeCore. */
export function workerSource() {
  return `
const __blocked = ['fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts', 'EventSource', 'WebTransport', 'indexedDB', 'caches', 'Request', 'BroadcastChannel'];
const __post = self.postMessage.bind(self);
for (let o = self; o; o = Object.getPrototypeOf(o)) {
  for (const k of __blocked) {
    try {
      Object.defineProperty(o, k, { configurable: false, writable: false, value: function () { throw new Error(k + ' diblokir: program simulasi tidak boleh mengakses internet atau file.'); } });
    } catch (e) {}
  }
}
const __handle = (${runtimeCore.toString()})(__post);
self.onmessage = (e) => __handle(e.data);
`;
}
