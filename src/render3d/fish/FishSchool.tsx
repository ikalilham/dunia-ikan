import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Fish } from '../../core/types';
import { SPECIES_BY_ID } from '../../core/catalog/species';
import { ITEM_BY_ID } from '../../core/catalog/items';
import { useGame } from '../../state/gameStore';
import { buildFish, type FishRig } from './fishModel';
import { FishAgent, type FoodBit, type Tank } from './agent';
import { sfx } from '../../audio/sound';

interface Entry { rig: FishRig; agent: FishAgent }
export const fishPositions = new Map<string, THREE.Vector3>(); // read by the camera rig for "inspect"

export function FishSchool({ facilityId, tank, fish, detail, interactive = true }: { facilityId: string; tank: Tank; fish: Fish[]; detail: number; interactive?: boolean }) {
  const group = useRef<THREE.Group>(null!);
  const entries = useRef(new Map<string, Entry>());
  const food = useRef<FoodBit[]>([]);
  const foodMesh = useRef<THREE.InstancedMesh>(null!);
  const lastFx = useRef(0);
  const selectFish = useGame((s) => s.selectFish);
  const selected = useGame((s) => s.selectedFish);
  const fx = useGame((s) => s.fx);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // create / update / remove rigs when the fish list changes
  useEffect(() => {
    const map = entries.current;
    const ids = new Set(fish.map((f) => f.id));
    for (const [id, e] of map) if (!ids.has(id)) { group.current.remove(e.rig.root); e.rig.dispose(); map.delete(id); fishPositions.delete(id); }
    for (const f of fish) {
      const sp = SPECIES_BY_ID[f.speciesId]; if (!sp) continue;
      let e = map.get(f.id);
      if (!e) {
        const rig = buildFish(sp, f.id, f.colorVariant, detail);
        rig.root.userData.fishId = f.id;
        const agent = new FishAgent(f, sp, tank);
        group.current.add(rig.root);
        e = { rig, agent }; map.set(f.id, e);
      }
      e.agent.fish = f;
      const s = f.sizeCm / 100;
      e.rig.body.scale.setScalar(s);
    }
  }, [fish, tank, detail]);

  useEffect(() => () => { for (const e of entries.current.values()) e.rig.dispose(); entries.current.clear(); }, []);

  // spawn food particles for new feed events
  useEffect(() => {
    for (const ev of fx) {
      if (ev.id <= lastFx.current) continue;
      lastFx.current = ev.id;
      if (ev.facilityId !== facilityId || ev.type !== 'feed') continue;
      const it = ev.itemId ? ITEM_BY_ID[ev.itemId] : null;
      const target = it?.food?.target ?? 'ornamental';
      const n = target === 'predator' ? 6 : 14;
      for (let i = 0; i < n; i++) {
        food.current.push({ id: Math.random(), kind: target === 'predator' ? 'meat' : 'pellet', target,
          pos: new THREE.Vector3((Math.random() - 0.5) * tank.w * 0.5, tank.h - 0.005, (Math.random() - 0.5) * tank.d * 0.5),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.02, -0.015 - Math.random() * 0.02, (Math.random() - 0.5) * 0.02), life: 25, eaten: false });
      }
      sfx('splash');
    }
  }, [fx, facilityId, tank]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const agents = [...entries.current.values()].map((e) => e.agent);
    // food physics
    const fb = food.current;
    for (const b of fb) {
      b.life -= dt;
      if (b.pos.y > 0.006) { b.pos.addScaledVector(b.vel, dt); b.vel.y = Math.max(b.vel.y - 0.002 * dt, -0.04); b.vel.x *= 0.99; b.vel.z *= 0.99; }
    }
    food.current = fb.filter((b) => !b.eaten && b.life > 0);
    // fish
    for (const e of entries.current.values()) {
      const a = e.agent;
      a.update(dt, tank, food.current, agents, () => { if (Math.random() < 0.3) sfx('bubble'); });
      const r = e.rig.root;
      r.position.copy(a.pos);
      r.rotation.set(a.roll, a.yaw, a.pitch, 'YXZ');
      const speed = a.vel.length() / Math.max(0.01, a.len());
      e.rig.uniforms.uTime.value = a.phase;
      e.rig.uniforms.uFreq.value = 1;
      e.rig.uniforms.uAmp.value = 0.04 + Math.min(0.08, speed * 0.02);
      e.rig.tail.rotation.y = Math.sin(a.phase - 1.2) * (0.25 + Math.min(0.35, speed * 0.08));
      e.rig.pecs.forEach((p, i) => (p.rotation.y = Math.sin(a.phase * 1.7 + i * Math.PI) * 0.4));
      const sel = a.fish.id === selected;
      e.rig.bodyMat.emissive.setRGB(sel ? 0.25 + 0.15 * Math.sin(state.clock.elapsedTime * 5) : 0, sel ? 0.2 : 0, sel ? 0.05 : 0);
      if (interactive) fishPositions.set(a.fish.id, a.pos);
    }
    // food instances
    const m = foodMesh.current; if (!m) return;
    const list = food.current; m.count = Math.min(list.length, 200);
    for (let i = 0; i < m.count; i++) {
      const b = list[i]; dummy.position.copy(b.pos); dummy.scale.setScalar(b.kind === 'meat' ? 1.8 : 1); dummy.rotation.set(i, i * 2, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, new THREE.Color(b.kind === 'meat' ? '#f08a7a' : '#8a4a1f'));
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    let o: THREE.Object3D | null = e.object;
    while (o && !o.userData.fishId) o = o.parent;
    if (o) selectFish(o.userData.fishId as string);
  };

  return (
    <group>
      <group ref={group} onClick={interactive ? onClick : undefined}
        onPointerOver={interactive ? () => (document.body.style.cursor = 'pointer') : undefined} onPointerOut={interactive ? () => (document.body.style.cursor = '') : undefined} />
      <instancedMesh ref={foodMesh} args={[undefined, undefined, 200]} frustumCulled={false}>
        <sphereGeometry args={[0.004, 6, 4]} />
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
    </group>
  );
}
