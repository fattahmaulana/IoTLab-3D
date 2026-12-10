import { CircleDot, Disc3, Cog, Cpu, Gauge, Lightbulb, Radar, RotateCw, Sun, Volume2, Waves, type LucideIcon } from 'lucide-react';

export const PART_ICONS: Record<string, LucideIcon> = {
  esp32: Cpu,
  led: Lightbulb,
  resistor: Waves,
  button: CircleDot,
  buzzer: Volume2,
  servo: RotateCw,
  ultrasonic: Radar,
  potentiometer: Gauge,
  ldr: Sun,
  l298n: Cog,
  stepper: Disc3,
};
