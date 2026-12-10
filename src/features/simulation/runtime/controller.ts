import type { McuPin, McuState, Readings } from '../types';
import { runtimeCore, workerSource } from './core';
import { friendlyRuntimeError, type FriendlyError } from './errors';
import { transformCode } from './transform';

export interface WorkerLike {
  postMessage(msg: unknown): void;
  terminate(): void;
  onmessage: ((e: { data: any }) => void) | null;
}

export type RunStatus = 'idle' | 'running' | 'paused' | 'error';

export interface ControllerEvents {
  /** `between` = keadaan antara sejak pembaruan terakhir (urut), untuk komponen yang mengingat urutan pin. */
  onPins(mcu: McuState, between?: McuState[]): void;
  onSerial(text: string): void;
  onWarn(text: string): void;
  onError(err: FriendlyError): void;
  onStatus(status: RunStatus): void;
}

export const WATCHDOG_MS = 2000;

/** Worker sungguhan dari Blob (browser). */
export function spawnBlobWorker(): WorkerLike {
  const url = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' }));
  const w = new Worker(url);
  URL.revokeObjectURL(url);
  return w as unknown as WorkerLike;
}

/** Runtime di thread yang sama — dipakai test Node (tanpa Worker). */
export function spawnInProcess(): WorkerLike {
  let alive = true;
  const w: WorkerLike = {
    onmessage: null,
    postMessage: (msg) => handle(msg),
    terminate: () => { alive = false; handle({ type: 'stop' }); },
  };
  const handle = runtimeCore((m) => { if (alive) setTimeout(() => alive && w.onmessage?.({ data: m }), 0); });
  return w;
}

export class SimController {
  private worker: WorkerLike | null = null;
  private mcu: McuState = {};
  private lastHb = 0;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private lastInputs = '';
  private pinFlush: ReturnType<typeof setTimeout> | null = null;
  private between: McuState[] = [];
  status: RunStatus = 'idle';
  speed = 1;
  simTime = 0;

  constructor(private events: ControllerEvents, private spawn: () => WorkerLike = spawnBlobWorker) {}

  /** Mengembalikan error ramah jika kode tidak valid, tanpa menjalankan apa pun. */
  start(src: string, readings: Readings): FriendlyError | null {
    this.stop();
    const t = transformCode(src);
    if ('error' in t) {
      this.setStatus('error');
      this.events.onError(t.error);
      return t.error;
    }
    this.mcu = {};
    this.events.onPins(this.mcu);
    const w = this.spawn();
    this.worker = w;
    w.onmessage = (e) => this.handle(e.data);
    this.lastInputs = JSON.stringify(readings);
    w.postMessage({ type: 'start', code: t.code, speed: this.speed, inputs: readings });
    this.lastHb = Date.now();
    this.watchdog = setInterval(() => this.checkWatchdog(), 250);
    this.setStatus('running');
    return null;
  }

  pause() {
    if (this.status !== 'running') return;
    this.worker?.postMessage({ type: 'pause' });
    this.setStatus('paused');
  }

  resume() {
    if (this.status !== 'paused') return;
    this.worker?.postMessage({ type: 'resume' });
    this.lastHb = Date.now();
    this.setStatus('running');
  }

  stop() {
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    if (this.worker) {
      this.worker.postMessage({ type: 'stop' });
      this.worker.terminate();
      this.worker = null;
    }
    this.mcu = {};
    this.simTime = 0;
    if (this.status !== 'error') this.setStatus('idle');
  }

  setSpeed(speed: number) {
    this.speed = speed;
    this.worker?.postMessage({ type: 'speed', speed });
  }

  /** Kirim nilai sensor/tombol terbaru ke program (hanya bila berubah). */
  setReadings(r: Readings) {
    const s = JSON.stringify(r);
    if (!this.worker || s === this.lastInputs) return;
    this.lastInputs = s;
    this.worker.postMessage({ type: 'inputs', inputs: r });
  }

  private setStatus(s: RunStatus) {
    this.status = s;
    this.events.onStatus(s);
  }

  private checkWatchdog() {
    if (this.status !== 'running') { this.lastHb = Date.now(); return; }
    if (Date.now() - this.lastHb <= WATCHDOG_MS) return;
    this.worker?.terminate();
    this.worker = null;
    this.stop();
    this.setStatus('error');
    this.events.onError({
      title: 'Program macet dan dihentikan',
      message: 'Kodemu berjalan lebih dari 2 detik tanpa jeda (misalnya while(true) tanpa delay). Halaman tetap aman.',
      tip: 'Tambahkan delay(10) di dalam perulangan while/for, atau pindahkan pengecekan ke dalam loop().',
    });
  }

  private handle(m: any) {
    switch (m.type) {
      case 'hb':
        this.lastHb = Date.now();
        this.simTime = m.t;
        break;
      case 'pin':
        if (this.pinFlush && this.between.length < 4096) this.between.push(this.mcu);
        this.mcu = { ...this.mcu, [m.pin]: m.state as McuPin };
        // Gabungkan perubahan pin yang beruntun menjadi satu pembaruan per frame (keadaan antara tetap diteruskan).
        if (!this.pinFlush) {
          this.pinFlush = setTimeout(() => {
            this.pinFlush = null;
            const between = this.between;
            this.between = [];
            this.events.onPins(this.mcu, between);
          }, 0);
        }
        break;
      case 'serial':
        this.events.onSerial(m.text);
        break;
      case 'warn':
        this.events.onWarn(m.text);
        break;
      case 'error':
        this.stop();
        this.setStatus('error');
        this.events.onError(friendlyRuntimeError(m.name, m.message, m.line));
        break;
    }
  }

  get pins() {
    return this.mcu;
  }
}
