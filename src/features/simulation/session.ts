import { SimController, type RunStatus, type WorkerLike, spawnBlobWorker } from './runtime/controller';
import type { FriendlyError } from './runtime/errors';
import { solve } from './solver';
import type { McuState, PlacedComponent, Props, SimResult, Wire } from './types';
import { getPart } from '@/features/workbench/parts';

export interface SessionEvents {
  onResult(r: SimResult): void;
  onSerial(text: string): void;
  onWarn(text: string): void;
  onError(err: FriendlyError): void;
  onStatus(s: RunStatus): void;
}

/**
 * Menyatukan rangkaian + program: setiap perubahan pin dari program atau input dari UI
 * memicu perhitungan ulang rangkaian, lalu hasil bacaan sensor dikirim balik ke program.
 * Tidak bergantung pada React sehingga bisa dites langsung.
 */
export class SimSession {
  readonly controller: SimController;
  result: SimResult;
  burned = new Set<string>();
  inputs: Record<string, Props> = {};

  constructor(
    private circuit: () => { components: PlacedComponent[]; wires: Wire[] },
    private events: SessionEvents,
    spawn: () => WorkerLike = spawnBlobWorker,
  ) {
    this.controller = new SimController(
      {
        onPins: (_, between) => this.recompute(between),
        onSerial: (t) => events.onSerial(t),
        onWarn: (t) => events.onWarn(t),
        onError: (e) => events.onError(e),
        onStatus: (s) => {
          // Program berhenti/error → pin kembali netral, rangkaian dihitung ulang.
          if (s === 'idle' || s === 'error') queueMicrotask(() => this.recompute());
          events.onStatus(s);
        },
      },
      spawn,
    );
    this.result = this.compute();
  }

  private compute(mcu = this.controller.pins): SimResult {
    const { components, wires } = this.circuit();
    return solve({ components, wires, mcu, inputs: this.inputs, burned: this.burned, prev: this.result });
  }

  recompute(between: McuState[] = []) {
    // Komponen yang menghitung urutan (stepper) harus melihat setiap keadaan antara, bukan hanya yang terakhir.
    if (between.length && this.circuit().components.some((c) => getPart(c.type)?.stepwise)) {
      for (const mcu of between) this.result = this.compute(mcu);
    }
    let r = this.compute();
    if (r.newlyBurned.length) {
      r.newlyBurned.forEach((id) => this.burned.add(id));
      this.result = r;
      r = this.compute();
    }
    this.result = r;
    this.controller.setReadings(r.readings);
    this.events.onResult(r);
    return r;
  }

  start(code: string) {
    this.recompute();
    return this.controller.start(code, this.result.readings);
  }

  setInput(compId: string, patch: Props) {
    this.inputs = { ...this.inputs, [compId]: { ...this.inputs[compId], ...patch } };
    this.recompute();
  }

  /** Reset: hentikan program, pulihkan LED yang terbakar. */
  reset() {
    this.controller.stop();
    this.burned.clear();
    this.recompute();
  }
}
