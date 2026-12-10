import { Bot, Car, CircleDot, Disc3, Grid3x3, Package, SunMoon, Cog, Cpu, Gauge, Lightbulb, Radar, RotateCw, Sun, Volume2, Waves, type LucideIcon } from 'lucide-react';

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
  breadboard: Grid3x3,
  road: Car,
  box: Package,
  sun: SunMoon,
  arena: Bot,
};
