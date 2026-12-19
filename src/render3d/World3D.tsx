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
import { layoutRow, type Row } from './layout';
import { GhostSign, LabelOverlay, UnitTag } from './scenes/Expansion';

interface View { pos: THREE.Vector3; target: THREE.Vector3; minD: number; maxD: number; maxPolar: number }

function homeView(f: Facility, aspect: number, wide: boolean): View {
  const [W, H, D] = lvl(f.kind, f.level).dims;
  // portrait phones need the camera further back; with neighbours (or an expansion plot) step back a little so they peek in
  const narrow = Math.max(1, 1.25 / Math.max(0.3, aspect)) * (wide ? 1.3 : 1);
  if (f.kind === 'aquarium') {
    const dist = Math.max(W * 1.15, 0.7) * narrow;
    return { pos: new THREE.Vector3(0, H * 0.65, D / 2 + dist), target: new THREE.Vector3(0, H * 0.45, 0), minD: 0.12, maxD: dist * 2.6, maxPolar: Math.PI * 0.62 };
  }
  const dist = Math.max(W, D) * 1.05 * Math.sqrt(narrow);
  return { pos: new THREE.Vector3(0, H + dist * 0.75, D / 2 + dist * 0.55), target: new THREE.Vector3(0, H * 0.4, 0), minD: 0.25, maxD: dist * 3, maxPolar: Math.PI * 0.42 };
}

/** Orbit camera with bounds, smooth reset and "inspect" (follow the selected fish). */
function CameraRig({ facility, span, wide }: { facility: Facility; span: number; wide: boolean }) {
  const controls = useRef<OrbitImpl>(null!);
  const { camera, size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const settings = useGame((s) => s.settings);
  const selected = useGame((s) => s.selectedFish);
  const camReset = useGame((s) => s.camReset);
  const view = useMemo(() => homeView(facility, aspect, wide), [facility.kind, facility.level, aspect > 1, wide]); // eslint-disable-line react-hooks/exhaustive-deps
  const anim = useRef<{ t: number; fromP: THREE.Vector3; fromT: THREE.Vector3 } | null>(null);

  const startReset = () => { anim.current = { t: 0, fromP: camera.position.clone(), fromT: controls.current?.target.clone() ?? view.target.clone() }; };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; camera.position.copy(view.pos); controls.current?.target.copy(view.target); controls.current?.update(); }
    else startReset(); // moving to a neighbouring aquarium/pond: glide instead of jumping
  }, [facility.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!first.current) startReset(); }, [camReset, view]); // eslint-disable-line react-hooks/exhaustive-deps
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
      minDistance={view.minD} maxDistance={Math.max(view.maxD, span * 0.9)} maxPolarAngle={view.maxPolar}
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

/**
 * Every aquarium (or pond) stands in one row. Instead of flying the camera along the row, the whole row slides so
 * the focused one sits at the origin; camera bounds, lights and "inspect" then work exactly as for a single tank.
 */
function Row3D({ row, focus, kind, children }: { row: Row; focus: string; kind: Facility['kind']; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  const slot = row.slots.find((s) => s.id === focus) ?? row.slots[0];
  const target = useMemo(() => new THREE.Vector3(-(slot?.x ?? 0), kind === 'pond' ? -(row.maxH - (slot?.H ?? row.maxH)) : 0, 0), [slot?.x, slot?.H, row.maxH, kind]);
  const placed = useRef(false);
  useFrame((_, dt) => {
    const g = ref.current; if (!g) return;
    if (!placed.current) { g.position.copy(target); placed.current = true; return; }
    g.position.lerp(target, Math.min(1, dt * 4));
  });
  return <group ref={ref}>{children}</group>;
}

export function World3D({ facility, facilities, fish }: { facility: Facility; facilities: Facility[]; fish: Fish[] }) {
  const row = useMemo(() => layoutRow(facility.kind, facilities), [facility.kind, facilities.map((f) => `${f.id}:${f.level}`).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const quality = useGame((s) => s.settings.quality);
  const selectFish = useGame((s) => s.selectFish);
  const setFacility = useGame((s) => s.setFacility);
  const q = QUALITY[quality];
  const labels = [
    ...facilities.filter((f) => f.id !== facility.id).map((f) => ({ id: `unit:${f.id}`, node: <UnitTag name={f.name} onSelect={() => setFacility(f.kind, f.id)} /> })),
    ...(row.ghost ? [{ id: 'ghost', node: <GhostSign kind={facility.kind} /> }] : [])
  ];
  const [dprScale, setDprScale] = useState(1);
  const dpr: [number, number] = [q.dpr[0] * dprScale, q.dpr[1] * dprScale];
  const bg = facility.kind === 'aquarium' ? '#d8cbb6' : '#a8d4f0';
  return (
    <>
    <Canvas key={quality} shadows={q.shadows} dpr={dpr} gl={{ antialias: q.antialias, powerPreference: 'high-performance' }}
      camera={{ fov: 45, near: 0.01, far: 200, position: [0, 0.5, 1.5] }} onPointerMissed={() => selectFish(null)}
      style={{ touchAction: 'none' }}>
      <color attach="background" args={[bg]} />
      {facility.kind === 'aquarium' && <fog attach="fog" args={[bg, 5, 16]} />}
      <PerformanceMonitor onDecline={() => setDprScale((s) => Math.max(0.6, s - 0.15))} onIncline={() => setDprScale((s) => Math.min(1, s + 0.1))} />
      <Lights kind={facility.kind} shadows={q.shadows} mapSize={q.shadowMap} />
      <Row3D row={row} focus={facility.id} kind={facility.kind}>
        {facility.kind === 'aquarium'
          ? <AquariumScene facilities={facilities} focusId={facility.id} fish={fish} q={q} row={row} />
          : <PondScene facilities={facilities} focusId={facility.id} fish={fish} q={q} row={row} />}
      </Row3D>
      <CameraRig facility={facility} span={row.maxX - row.minX} wide={row.slots.length > 1 || !!row.ghost} />
    </Canvas>
    <LabelOverlay items={labels} />
    </>
  );
}
