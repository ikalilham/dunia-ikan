import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import type { Facility, Fish } from '../core/types';
import { lvl } from '../core/catalog/facilities';
import { useGame } from '../state/gameStore';
import { QUALITY } from './quality';
import { AquariumScene } from './scenes/AquariumScene';
import { PondScene } from './scenes/PondScene';
import { fishPositions } from './fish/FishSchool';

interface View { pos: THREE.Vector3; target: THREE.Vector3; minD: number; maxD: number; maxPolar: number }

function homeView(f: Facility, aspect: number): View {
  const [W, H, D] = lvl(f.kind, f.level).dims;
  const narrow = Math.max(1, 1.25 / Math.max(0.3, aspect)); // portrait phones need the camera further back
  if (f.kind === 'aquarium') {
    const dist = Math.max(W * 1.15, 0.7) * narrow;
    return { pos: new THREE.Vector3(0, H * 0.65, D / 2 + dist), target: new THREE.Vector3(0, H * 0.45, 0), minD: 0.12, maxD: dist * 2.6, maxPolar: Math.PI * 0.62 };
  }
  const dist = Math.max(W, D) * 1.05 * Math.sqrt(narrow);
  return { pos: new THREE.Vector3(0, H + dist * 0.75, D / 2 + dist * 0.55), target: new THREE.Vector3(0, H * 0.4, 0), minD: 0.25, maxD: dist * 3, maxPolar: Math.PI * 0.42 };
}

/** Orbit camera with bounds, smooth reset and "inspect" (follow the selected fish). */
function CameraRig({ facility }: { facility: Facility }) {
  const controls = useRef<OrbitImpl>(null!);
  const { camera, size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const settings = useGame((s) => s.settings);
  const selected = useGame((s) => s.selectedFish);
  const camReset = useGame((s) => s.camReset);
  const view = useMemo(() => homeView(facility, aspect), [facility.kind, facility.level, aspect > 1]); // eslint-disable-line react-hooks/exhaustive-deps
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);

  const startReset = () => { anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.current?.target.clone() ?? view.target.clone() }; };
  useEffect(() => { camera.position.copy(view.pos); controls.current?.target.copy(view.target); controls.current?.update(); }, [facility.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { startReset(); }, [camReset, view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!selected) return; anim.current = null; }, [selected]);

  useFrame((_, dt) => {
    const c = controls.current; if (!c) return;
    if (anim.current) {
      const a = anim.current; a.t = Math.min(1, a.t + dt * 1.6); const k = 1 - Math.pow(1 - a.t, 3);
      camera.position.lerpVectors(a.fromP, view.pos, k); c.target.lerpVectors(a.fromT, view.target, k);
      if (a.t >= 1) anim.current = null;
    } else if (selected) {
      const p = fishPositions.get(selected);
      if (p) {
        const delta = p.clone().sub(c.target).multiplyScalar(Math.min(1, dt * 3));
        c.target.add(delta); camera.position.add(delta);
        // dolly in until the fish fills a good part of the view
        const want = facility.kind === 'aquarium' ? 0.45 : 0.9;
        const off = camera.position.clone().sub(c.target); const len = off.length();
        if (len > want) camera.position.copy(c.target).add(off.multiplyScalar(1 - Math.min(1, dt * 1.5) * (1 - want / len)));
      }
    }
    c.update();
  });

  return (
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} enablePan={false}
      minDistance={view.minD} maxDistance={view.maxD} maxPolarAngle={view.maxPolar}
      rotateSpeed={0.6 * settings.cameraSpeed} zoomSpeed={(settings.invertZoom ? -1 : 1) * 0.8 * settings.cameraSpeed} />
  );
}

function Lights({ kind, shadows, mapSize }: { kind: Facility['kind']; shadows: boolean; mapSize: number }) {
  if (kind === 'aquarium') return (
    <>
      <hemisphereLight args={['#fff6e8', '#6b5240', 0.7]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[1.5, 3, 2]} intensity={1.4} castShadow={shadows} shadow-mapSize={[mapSize, mapSize]} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} />
    </>
  );
  return (
    <>
      <hemisphereLight args={['#cfe8ff', '#4f7a3a', 0.8]} />
      <directionalLight position={[8, 6, 4]} intensity={2.2} color="#fff3dc" castShadow={shadows} shadow-mapSize={[mapSize, mapSize]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={6} shadow-camera-bottom={-6} />
    </>
  );
}

export function World3D({ facility, fish }: { facility: Facility; fish: Fish[] }) {
  const quality = useGame((s) => s.settings.quality);
  const selectFish = useGame((s) => s.selectFish);
  const q = QUALITY[quality];
  const [dprScale, setDprScale] = useState(1);
  const dpr: [number, number] = [q.dpr[0] * dprScale, q.dpr[1] * dprScale];
  const bg = facility.kind === 'aquarium' ? '#d8cbb6' : '#a8d4f0';
  return (
    <Canvas key={quality} shadows={q.shadows} dpr={dpr} gl={{ antialias: q.antialias, powerPreference: 'high-performance' }}
      camera={{ fov: 45, near: 0.01, far: 200, position: [0, 0.5, 1.5] }} onPointerMissed={() => selectFish(null)}
      style={{ touchAction: 'none' }}>
      <color attach="background" args={[bg]} />
      {facility.kind === 'aquarium' && <fog attach="fog" args={[bg, 4, 12]} />}
      <PerformanceMonitor onDecline={() => setDprScale((s) => Math.max(0.6, s - 0.15))} onIncline={() => setDprScale((s) => Math.min(1, s + 0.1))} />
      <Lights kind={facility.kind} shadows={q.shadows} mapSize={q.shadowMap} />
      {facility.kind === 'aquarium' ? <AquariumScene facility={facility} fish={fish} q={q} /> : <PondScene facility={facility} fish={fish} q={q} />}
      <CameraRig facility={facility} />
    </Canvas>
  );
}
