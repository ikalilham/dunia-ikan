import { useMemo } from 'react';
import * as THREE from 'three';
import type { Facility, Fish } from '../../core/types';
import { lvl } from '../../core/catalog/facilities';
import { ITEM_BY_ID } from '../../core/catalog/items';
import type { QualityPreset } from '../quality';
import { FishSchool } from '../fish/FishSchool';
import type { Tank } from '../fish/agent';
import { AirStone, Bubbles, Caustics, DecorModel, FilterBox, Heater, Murk, Rock, hash, rng, waterLook } from './props';
import type { Row } from '../layout';
import { useGame } from '../../state/gameStore';
import { LabelAnchor } from './Expansion';

export function aquariumTank(f: Facility): Tank { const [w, h, d] = lvl('aquarium', f.level).dims; return { w, h: h * 0.92, d }; }

/** The room with every aquarium the player owns standing side by side, plus an empty cabinet where the next one can go. */
export function AquariumScene({ facilities, focusId, fish, q, row }: { facilities: Facility[]; focusId: string; fish: Fish[]; q: QualityPreset; row: Row }) {
  const setFacility = useGame((s) => s.setFacility);
  const span = row.maxX - row.minX, mid = (row.maxX + row.minX) / 2;
  return (
    <group>
      {/* room */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[mid, -0.8, 0]} receiveShadow><planeGeometry args={[span + 12, 12]} /><meshStandardMaterial color="#b88c63" roughness={0.85} /></mesh>
      <mesh position={[mid, 0.7, -row.maxD / 2 - 0.6]} receiveShadow><planeGeometry args={[span + 12, 3.2]} /><meshStandardMaterial color="#e9e1d3" roughness={1} /></mesh>
      {row.slots.map((slot) => {
        const f = facilities.find((x) => x.id === slot.id); if (!f) return null;
        const focused = f.id === focusId;
        return (
          <group key={f.id} position={[slot.x, 0, 0]} onClick={focused ? undefined : (e) => { e.stopPropagation(); setFacility('aquarium', f.id); }}>
            <AquariumUnit facility={f} fish={fish.filter((p) => p.facilityId === f.id)} q={q} focused={focused} />
            <LabelAnchor id={`unit:${f.id}`} y={slot.H + 0.12} />
          </group>
        );
      })}
      {row.ghost && <group position={[row.ghost.x, 0, 0]}><EmptyCabinet W={row.ghost.W} H={row.ghost.H} D={row.ghost.D} /></group>}
    </group>
  );
}

/** Where the next aquarium goes: an empty cabinet with a dashed outline of the tank and a sign. */
function EmptyCabinet({ W, H, D }: { W: number; H: number; D: number }) {
  return (
    <group>
      <mesh position={[0, -0.41, 0]} castShadow receiveShadow><boxGeometry args={[W + 0.1, 0.78, D + 0.1]} /><meshStandardMaterial color="#4a3426" roughness={0.6} /></mesh>
      <mesh position={[0, H / 2, 0]}><boxGeometry args={[W, H, D]} /><meshStandardMaterial color="#cfe9f2" transparent opacity={0.08} depthWrite={false} /></mesh>
      <lineSegments position={[0, H / 2, 0]} ref={(l: THREE.LineSegments | null) => { l?.computeLineDistances(); }}><edgesGeometry args={[new THREE.BoxGeometry(W, H, D)]} /><lineDashedMaterial color="#ffffff" dashSize={0.04} gapSize={0.03} transparent opacity={0.7} /></lineSegments>
      <LabelAnchor id="ghost" y={H * 0.55} />
    </group>
  );
}

function AquariumUnit({ facility, fish, q, focused }: { facility: Facility; fish: Fish[]; q: QualityPreset; focused: boolean }) {
  const [W, H, D] = lvl('aquarium', facility.level).dims;
  const tank = useMemo(() => aquariumTank(facility), [facility.level]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = waterLook(facility.waterQuality, facility.cleanliness);
  const glassT = 0.006;
  const seed = hash(facility.id);

  // pebbles on the sand
  const pebbles = useMemo(() => {
    const r = rng(seed); const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.9 }), q.pebbles);
    const d = new THREE.Object3D(); const cols = ['#d8c7a6', '#b9a27f', '#e8dcc4', '#8d7b62', '#c9b48e'].map((c) => new THREE.Color(c));
    for (let i = 0; i < q.pebbles; i++) {
      d.position.set((r() - 0.5) * (W - 0.03), 0.016, (r() - 0.5) * (D - 0.03)); d.scale.set(0.6 + r(), 0.4 + r() * 0.4, 0.6 + r()); d.rotation.y = r() * 6; d.updateMatrix();
      m.setMatrixAt(i, d.matrix); m.setColorAt(i, cols[i % cols.length]);
    }
    m.receiveShadow = true; return m;
  }, [W, D, q.pebbles, seed]);

  // equipment positions
  const filters = facility.equipment.filter((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'filter');
  const aerators = facility.equipment.filter((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'aerator');
  const heater = facility.equipment.find((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'heater');
  const airPts = aerators.filter((a) => a.on).map((_, i) => new THREE.Vector3(-W * 0.3 + i * 0.12, 0.03, -D / 2 + 0.05));
  const filterPts = filters.filter((a) => a.on).map((_, i) => new THREE.Vector3(W / 2 - 0.08 - i * 0.16, H * 0.55, -D / 2 + 0.04));

  return (
    <group>
      {/* cabinet */}
      <mesh position={[0, -0.41, 0]} castShadow receiveShadow><boxGeometry args={[W + 0.1, 0.78, D + 0.1]} /><meshStandardMaterial color="#4a3426" roughness={0.6} /></mesh>
      <mesh position={[0, -0.41, D / 2 + 0.051]}><planeGeometry args={[W, 0.68]} /><meshStandardMaterial color="#5c4130" roughness={0.5} /></mesh>
      <mesh position={[0, -0.015, 0]} receiveShadow><boxGeometry args={[W + 0.04, 0.03, D + 0.04]} /><meshStandardMaterial color="#1d1d1f" roughness={0.4} /></mesh>
      {/* background panel inside the back glass */}
      <mesh position={[0, H / 2, -D / 2 - glassT - 0.001]}><planeGeometry args={[W, H]} /><meshStandardMaterial color="#1f4d5a" roughness={1} /></mesh>
      {/* sand */}
      <mesh position={[0, 0.008, 0]} receiveShadow><boxGeometry args={[W, 0.016, D]} /><meshStandardMaterial color="#d9c49b" roughness={1} /></mesh>
      <primitive object={pebbles} />
      <Caustics w={W} d={D} strength={0.25 + (1 - look.dirt) * 0.25} />
      {/* fixed hardscape */}
      <group position={[-W * 0.38, 0.016, -D * 0.25]}><Rock size={0.05} seed={seed + 1} color="#7d756b" /></group>
      {/* decorations */}
      {facility.decorations.map((id, i) => {
        const it = ITEM_BY_ID[id]; if (!it?.decor) return null;
        const r = rng(seed + i * 13);
        const x = (((i * 0.37 + 0.15) % 1) - 0.5) * (W - 0.15);
        const z = -D * 0.18 + (r() - 0.5) * D * 0.35;
        return <group key={i} position={[x, 0.016, z]} rotation={[0, (r() - 0.5) * 1.2, 0]}><DecorModel model={it.decor.model} seed={seed + i} /></group>;
      })}
      {/* equipment */}
      {filters.map((e, i) => (
        <group key={e.id} position={[W / 2 - 0.08 - i * 0.16, H - 0.02, -D / 2 - 0.04]}>
          <FilterBox on={e.on} tier={['filter_basic', 'filter_advanced', 'filter_external', 'filter_premium'].indexOf(e.itemId)} />
          <mesh position={[0, -0.12, 0.05]}><cylinderGeometry args={[0.006, 0.006, 0.22, 8]} /><meshStandardMaterial color="#222" transparent opacity={0.6} /></mesh>
        </group>
      ))}
      {aerators.map((e, i) => (
        <group key={e.id} position={[-W * 0.3 + i * 0.12, 0.026, -D / 2 + 0.05]}><AirStone /></group>
      ))}
      {heater && <group position={[-W / 2 + 0.03, H * 0.55, -D / 2 + 0.02]}><Heater on={heater.on} chiller={heater.itemId === 'chiller'} /></group>}
      <Bubbles emitters={[...airPts, ...filterPts]} top={tank.h - 0.04} count={q.bubbles} />
      <Murk w={W} h={tank.h} d={D} amount={Math.min(1, facility.waste / 100 + (100 - facility.cleanliness) / 200)} />

      {/* fish */}
      <FishSchool facilityId={facility.id} tank={tank} fish={fish} detail={focused ? q.fishDetail : Math.min(16, q.fishDetail)} interactive={focused} />

      {/* water volume and surface */}
      <mesh position={[0, tank.h / 2, 0]} renderOrder={2}>
        <boxGeometry args={[W - 0.002, tank.h, D - 0.002]} />
        <meshStandardMaterial color={look.color} transparent opacity={look.opacity} depthWrite={false} roughness={0.1} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, tank.h, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[W, D]} />
        <meshPhysicalMaterial color={look.color} transparent opacity={0.35} roughness={0.05} metalness={0.1} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* glass with green algae tint when dirty */}
      <Glass W={W} H={H} D={D} t={glassT} algae={Math.max(0, (60 - facility.cleanliness) / 60)} />
      {/* rim and lid light */}
      <mesh position={[0, H + 0.01, 0]}><boxGeometry args={[W + 0.02, 0.02, D + 0.02]} /><meshStandardMaterial color="#1d1d1f" transparent opacity={0.9} /></mesh>
      <mesh position={[0, H + 0.025, 0]}><boxGeometry args={[W * 0.9, 0.012, D * 0.4]} /><meshStandardMaterial color="#222" emissive="#bfe8ff" emissiveIntensity={0.25 * Math.min(1.5, facility.lightHours / 8)} /></mesh>
      {focused && facility.lightHours > 0 && <pointLight position={[0, H - 0.02, 0]} intensity={0.6 * Math.min(1.5, facility.lightHours / 8)} distance={H * 3} color="#d9f2ff" />}
    </group>
  );
}

function Glass({ W, H, D, t, algae }: { W: number; H: number; D: number; t: number; algae: number }) {
  const col = new THREE.Color('#dff3f7').lerp(new THREE.Color('#6f9a3a'), algae * 0.8);
  const mat = <meshPhysicalMaterial color={col} transparent opacity={0.12 + algae * 0.25} roughness={0.05} metalness={0} depthWrite={false} />;
  return (
    <group renderOrder={4}>
      <mesh position={[0, H / 2, D / 2 + t / 2]}><boxGeometry args={[W + 2 * t, H, t]} />{mat}</mesh>
      <mesh position={[0, H / 2, -D / 2 - t / 2]}><boxGeometry args={[W + 2 * t, H, t]} />{mat}</mesh>
      <mesh position={[W / 2 + t / 2, H / 2, 0]}><boxGeometry args={[t, H, D]} />{mat}</mesh>
      <mesh position={[-W / 2 - t / 2, H / 2, 0]}><boxGeometry args={[t, H, D]} />{mat}</mesh>
      {/* silicone edges */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (W / 2 + t / 2), H / 2, sz * (D / 2 + t / 2)]}><boxGeometry args={[t * 1.4, H, t * 1.4]} /><meshStandardMaterial color="#20262a" transparent opacity={0.7} /></mesh>
      ))}
    </group>
  );
}
