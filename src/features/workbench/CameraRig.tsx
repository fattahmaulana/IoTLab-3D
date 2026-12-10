import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Kamera isometrik seperti buku panduan bergambar: tidak bisa "jungkir balik".
 * Geser (seret meja / WASD / panah), putar 90° (Q / E), zoom (gulir / tombol). Semua bergerak halus.
 */
const ELEV = Math.atan(1 / Math.SQRT2); // sudut isometrik sejati (35,26°)
const DIST = 200; // jauh di belakang: kamera ortografis tidak memotong benda di sisi dekat
const MIN_ZOOM = 12, MAX_ZOOM = 140;

/** Satu rig per kanvas: meja kerja dan Dunia 3D punya posisi kamera sendiri-sendiri. */
const createRig = () => ({
  target: new THREE.Vector3(),
  az: Math.PI / 4,
  zoom: 45,
  cur: { target: new THREE.Vector3(), az: Math.PI / 4, zoom: 30 },
  keys: new Set<string>(),
  view: { w: 800, h: 600 },
  rotate(dir: 1 | -1) { this.az += (dir * Math.PI) / 2; },
  zoomBy(f: number) { this.zoom = THREE.MathUtils.clamp(this.zoom * f, MIN_ZOOM, MAX_ZOOM); },
  /** Geser target sejauh piksel layar (dx, dy) pada zoom sekarang. */
  panPixels(dx: number, dy: number) {
    const z = this.cur.zoom;
    const right = new THREE.Vector3(Math.cos(this.cur.az), 0, -Math.sin(this.cur.az));
    const fwd = new THREE.Vector3(-Math.sin(this.cur.az), 0, -Math.cos(this.cur.az));
    this.target.addScaledVector(right, -dx / z).addScaledVector(fwd, dy / z / Math.sin(ELEV));
  },
  /** Zoom halus ke satu komponen agar bentuknya terlihat jelas (tidak memperkecil jika sudah lebih dekat). */
  focus(x: number, z: number, size: number) {
    this.target.set(x, 0, z);
    const fz = Math.min(this.view.w, this.view.h * 1.4) / (size * 2.4 + 2.5);
    this.zoom = THREE.MathUtils.clamp(Math.max(this.zoom, fz), MIN_ZOOM, 110);
  },
  /** Bingkai area (cx, cz, lebar) dengan efek zoom masuk. */
  fit(cx: number, cz: number, span: number, w: number, h: number, intro = true) {
    this.target.set(cx, 0, cz);
    this.zoom = THREE.MathUtils.clamp(Math.min(w, h * 1.4) / (span * Math.SQRT2 + 4.5), MIN_ZOOM, MAX_ZOOM); // isometrik: lebar tampak ≈ √2 × lebar asli
    if (intro) this.cur.zoom = this.zoom * 0.72;
  },
});
export type Rig = ReturnType<typeof createRig>;
export const camRig = createRig();
export const worldRig = createRig();

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
};
const PAN_KEYS: Record<string, [number, number]> = {
  w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};

export function CameraRig({ rig = camRig }: { rig?: Rig }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const size = useThree((s) => s.size);
  useEffect(() => { rig.view = { w: size.width, h: size.height }; }, [size, rig]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'q' && !e.repeat) rig.rotate(-1);
      else if (k === 'e' && !e.repeat) rig.rotate(1);
      else if (k in PAN_KEYS) { rig.keys.add(k); e.preventDefault(); }
      else return;
      invalidate();
    };
    const up = (e: KeyboardEvent) => rig.keys.delete(e.key.toLowerCase());
    const blur = () => rig.keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [invalidate, rig]);

  useFrame((_, dt) => {
    const c = rig.cur;
    for (const k of rig.keys) {
      const [x, y] = PAN_KEYS[k];
      rig.panPixels(-x * 600 * dt, y * 600 * dt);
    }
    const t = 1 - Math.exp(-dt * 9); // redaman: cepat di awal, halus di akhir
    c.az += (rig.az - c.az) * t;
    c.zoom += (rig.zoom - c.zoom) * t;
    c.target.lerp(rig.target, t);
    camera.position.set(
      c.target.x + Math.sin(c.az) * Math.cos(ELEV) * DIST,
      Math.sin(ELEV) * DIST,
      c.target.z + Math.cos(c.az) * Math.cos(ELEV) * DIST,
    );
    camera.lookAt(c.target);
    if (camera.zoom !== c.zoom) { camera.zoom = c.zoom; camera.updateProjectionMatrix(); }
  });
  return null;
}
