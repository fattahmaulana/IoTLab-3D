import * as THREE from 'three';
import { splitPinKey } from '@/features/simulation/pins';
import type { PinDef, PlacedComponent } from '@/features/simulation/types';
import { getPart } from './parts';
import { liftOf } from './parts/breadboard.part';

const UP = new THREE.Vector3(0, 1, 0);

export function pinWorld(c: PlacedComponent, pin: PinDef) {
  return new THREE.Vector3(...pin.pos).applyAxisAngle(UP, (c.rot * Math.PI) / 2).add(new THREE.Vector3(c.x, 0, c.z));
}

export function pinPosByKey(components: PlacedComponent[], key: string) {
  const [cid, pid] = splitPinKey(key);
  const c = components.find((x) => x.id === cid);
  const pin = c && getPart(c.type)?.pins.find((p) => p.id === pid);
  return c && pin ? pinWorld(c, pin).setY(pin.pos[1] + liftOf(c, components, getPart)) : null;
}

/** Kabel melengkung natural: naik dari pin, melengkung di atas, sedikit kendur di tengah. */
export function wireCurve(a: THREE.Vector3, b: THREE.Vector3, seed: number) {
  const d = a.distanceTo(b);
  const top = Math.max(a.y, b.y) + 0.5 + d * 0.1;
  const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(((seed % 7) - 3) * 0.08);
  const at = (t: number, y: number) => a.clone().lerp(b, t).setY(y).add(side.clone().multiplyScalar(Math.sin(t * Math.PI)));
  return new THREE.CatmullRomCurve3([
    a.clone(),
    a.clone().setY(a.y + 0.35),
    at(0.25, top),
    at(0.5, top - 0.12 - d * 0.015),
    at(0.75, top),
    b.clone().setY(b.y + 0.35),
    b.clone(),
  ], false, 'centripetal');
}

export const hashString = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
