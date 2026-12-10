import { useRef } from 'react';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Quality } from '@/features/ui/store';
import { OUTLINE, outlineGeo } from './parts/shared';
import { sky } from './parts/scene';

const SKIP_GEO = new Set(['PlaneGeometry', 'ShapeGeometry', 'RingGeometry', 'CircleGeometry']);
const sphere = new THREE.Sphere();

/** Pasang garis tepi pada mesh padat baru. */
export function outlineScene(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.isOutline || m.userData.noOutline) return;
    const prev = m.userData.outline as THREE.Mesh | undefined;
    if (prev) {
      if (prev.userData.src !== m.geometry) { prev.geometry = outlineGeo(m.geometry); prev.userData.src = m.geometry; }
      return;
    }
    const mat = m.material as THREE.Material;
    if (Array.isArray(m.material) || mat.transparent || (mat as THREE.ShaderMaterial).isShaderMaterial || SKIP_GEO.has(m.geometry.type)) return;
    if ((m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.geometry.attributes.position) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    sphere.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
    if (sphere.radius < 0.05) return; // pin dan kaki kecil tidak perlu garis
    const line = new THREE.Mesh(outlineGeo(m.geometry), OUTLINE);
    m.userData.outline = line;
    line.userData.isOutline = true;
    line.userData.src = m.geometry;
    line.raycast = () => {};
    m.add(line);
  });
}

/**
 * Gaya ilustrasi: garis tepi gelap otomatis untuk semua mesh padat (komponen, dunia, kabel),
 * diperiksa berkala agar objek yang baru muncul ikut bergaris. Mati di kualitas Rendah.
 */
export function IllustrationStyle({ quality }: { quality: Quality }) {
  const last = useRef(-1);
  OUTLINE.visible = quality !== 'low';
  useFrame(({ scene, size, clock }) => {
    OUTLINE.uniforms.size.value.set(size.width, size.height);
    if (quality === 'low' || clock.elapsedTime - last.current < 0.4) return;
    last.current = clock.elapsedTime;
    outlineScene(scene);
  });
  return null;
}

/** Pencahayaan key + fill, environment map prosedural (tanpa unduhan), bayangan lembut. */
export function SceneLights({ quality, shadowScale = 80, contact = true }: { quality: Quality; shadowScale?: number; contact?: boolean }) {
  const shadows = quality === 'high';
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const night = useRef(0);
  // Siang & malam: bila ada properti matahari, cahaya adegan ikut meredup (malam kebiruan) sehingga LED tampak jelas.
  useFrame(({ scene }, dt) => {
    const want = sky.daylight === null ? 0 : 1 - sky.daylight;
    night.current += (want - night.current) * Math.min(1, dt * 4);
    const n = night.current;
    if (hemi.current) { hemi.current.intensity = 0.85 * (1 - 0.75 * n); hemi.current.color.setRGB(1 - 0.35 * n, 1 - 0.25 * n, 1); }
    if (key.current) key.current.intensity = 1.6 * (1 - 0.85 * n);
    scene.environmentIntensity = 1 - 0.7 * n;
  });
  return (
    <>
      {/* Gaya ilustrasi isometrik: cahaya netral dari atas-depan → atas paling terang, sisi kiri sedang, sisi kanan paling gelap. */}
      <hemisphereLight ref={hemi} args={['#ffffff', '#8c8c8c', 0.85]} />
      <directionalLight
        ref={key}
        position={[-4, 30, 16]}
        intensity={1.6}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-radius={5}
      />
      <directionalLight position={[-18, 10, 4]} intensity={0.35} />
      <Environment resolution={quality === 'low' ? 32 : 128} frames={1}>
        <Lightformer form="rect" intensity={1.6} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-14, 4, -6]} rotation-y={Math.PI / 2} scale={[20, 6, 1]} />
        <Lightformer form="rect" intensity={0.9} position={[14, 4, 6]} rotation-y={-Math.PI / 2} scale={[20, 6, 1]} />
        <Lightformer form="ring" intensity={1.5} position={[0, 4, 16]} scale={6} />
      </Environment>
      {/* ContactShadows merender ulang seluruh scene tiap frame: hanya di kualitas Tinggi agar tidak lag. */}
      {contact && quality === 'high' && (
        <ContactShadows position={[0, 0.012, 0]} scale={shadowScale} far={6} blur={2.2} opacity={0.5} resolution={quality === 'high' ? 1024 : 512} />
      )}
    </>
  );
}

export function dprFor(q: Quality): [number, number] {
  return q === 'low' ? [1, 1] : q === 'medium' ? [1, 1.5] : [1, 2];
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
