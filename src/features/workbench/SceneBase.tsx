import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import type { Quality } from '@/features/ui/store';

/** Pencahayaan key + fill, environment map prosedural (tanpa unduhan), bayangan lembut. */
export function SceneLights({ quality, shadowScale = 80, contact = true }: { quality: Quality; shadowScale?: number; contact?: boolean }) {
  const shadows = quality === 'high';
  return (
    <>
      <hemisphereLight args={['#ffffff', '#9aa0b4', 0.55]} />
      <directionalLight
        position={[14, 28, 12]}
        intensity={1.7}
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
      <directionalLight position={[-18, 14, -10]} intensity={0.55} color="#cfd8ff" />
      <Environment resolution={quality === 'low' ? 32 : 128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[24, 24, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-14, 4, -6]} rotation-y={Math.PI / 2} scale={[20, 6, 1]} color="#dfe6ff" />
        <Lightformer form="rect" intensity={0.9} position={[14, 4, 6]} rotation-y={-Math.PI / 2} scale={[20, 6, 1]} color="#fff1df" />
        <Lightformer form="ring" intensity={1.5} position={[0, 4, 16]} scale={6} />
      </Environment>
      {contact && quality !== 'low' && (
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
