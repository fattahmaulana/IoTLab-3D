import type { ComponentType } from 'react';

export type PropValue = number | string | boolean;
export type Props = Record<string, PropValue>;

/** power = sumber/penerima daya (3,3V/5V), gnd = ground, digital/analog = sinyal, passive = kaki komponen pasif. */
export type PinRole = 'power' | 'gnd' | 'digital' | 'analog' | 'passive';

export interface PinDef {
  id: string;
  label: string;
  role: PinRole;
  desc: string;
  /** Posisi lokal (cm) relatif pusat komponen, sebelum rotasi. */
  pos: [number, number, number];
}

export type PropControl =
  | { key: string; label: string; kind: 'slider'; min: number; max: number; step: number; unit?: string }
  | { key: string; label: string; kind: 'select'; options: { value: string | number; label: string }[] }
  | { key: string; label: string; kind: 'press' };

export type PinMode = 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';

export interface McuPin {
  mode: PinMode;
  value: 0 | 1;
  /** 0..1, 1 = HIGH penuh. analogWrite menghasilkan nilai di antaranya (PWM). */
  duty: number;
  tone: number;
  servo: number | null;
}

/** Kunci = nomor GPIO ESP32. */
export type McuState = Record<number, McuPin>;

export interface NetInfo {
  id: number;
  v: number | null;
  strong: boolean;
  duty: number;
  tone: number;
  servo: number | null;
  internalPull: boolean;
  short: boolean;
}

export interface Driver {
  pin: string;
  v: number;
  /** Tanpa ohms = sumber kuat (langsung). Dengan ohms = tarikan lemah lewat hambatan. */
  ohms?: number;
  duty?: number;
  tone?: number;
  servo?: number | null;
  internal?: boolean;
  label?: string;
}

export interface Link {
  a: string;
  b: string;
  ohms: number;
}

export type DiagLevel = 'error' | 'warning' | 'info';

export interface Diagnostic {
  id: string;
  level: DiagLevel;
  title: string;
  message: string;
  tip?: string;
  compId?: string;
}

export interface PartCtx {
  id: string;
  props: Props;
  mcu: McuState;
  /** Info net untuk pin komponen ini; undefined bila pin tidak tersambung ke apa pun. */
  net(pin: string): NetInfo | undefined;
  /** Apakah pin ini disambung kabel ke komponen lain. */
  wired(pin: string): boolean;
  /** Nomor GPIO yang berada di net yang sama dengan pin ini. */
  mcuPins(pin: string): number[];
  burned: boolean;
  prev?: Record<string, unknown>;
  label: string;
}

export interface Evaluation {
  state: Record<string, unknown>;
  diagnostics?: Diagnostic[];
  /** Komponen sedang dialiri arus (untuk visual partikel). */
  active?: boolean;
  burnNow?: boolean;
}

export interface ModelProps {
  /** Id komponen di proyek (mis. untuk properti skenario yang mengisi sensor ini). */
  id?: string;
  props: Props;
  state: Record<string, unknown>;
  selected: boolean;
  /** Interaksi langsung di 3D (mis. menekan tombol) mengirim nilai input sementara. */
  interact?: (patch: Props) => void;
}

export type Category = 'board' | 'output' | 'input' | 'sensor' | 'actuator' | 'passive' | 'prop';

export interface PartDef {
  type: string;
  name: string;
  category: Category;
  description: string;
  keywords?: string[];
  pins: PinDef[];
  /** Ukuran kotak pembatas [lebar x, tinggi y, dalam z] dalam cm. */
  size: [number, number, number];
  defaultProps: Props;
  controls?: PropControl[];
  shorts?(c: PartCtx): [string, string][];
  links?(c: PartCtx): Link[];
  drivers?(c: PartCtx): Driver[];
  evaluate?(c: PartCtx): Evaluation;
  /** true = hitung ulang di setiap perubahan pin (komponen yang mengingat urutan, mis. stepper). */
  stepwise?: boolean;
  /** Berkaki: bila ditaruh di breadboard, kakinya tertancap ke lubang terdekat. */
  plugs?: boolean;
  /** Banyak pin rapat (breadboard): pin dipilih dari titik terdekat, tanpa penanda per pin. */
  pinPicker?: boolean;
  Model: ComponentType<ModelProps>;
}

export interface PlacedComponent {
  id: string;
  type: string;
  x: number;
  z: number;
  /** Rotasi dalam kelipatan 90 derajat (0..3). */
  rot: number;
  props: Props;
}

export interface Wire {
  id: string;
  from: string; // "compId:pinId"
  to: string;
  color: string;
}

export interface Project {
  version: 1;
  name: string;
  components: PlacedComponent[];
  wires: Wire[];
  code: string;
}


export interface SimResult {
  pinNet: Record<string, number>;
  nets: Record<number, NetInfo>;
  states: Record<string, Record<string, unknown>>;
  diagnostics: Diagnostic[];
  newlyBurned: string[];
  activeNets: number[];
  readings: Readings;
}

export interface Readings {
  digital: Record<number, 0 | 1>;
  analog: Record<number, number>;
  /** Kunci "trig:echo" → jarak cm. */
  ultrasonic: Record<string, number>;
}
