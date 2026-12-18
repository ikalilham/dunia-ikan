import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import type { Facility, Fish } from '../../core/types';
import { lvl } from '../../core/catalog/facilities';
import { ITEM_BY_ID } from '../../core/catalog/items';
import type { QualityPreset } from '../quality';
import { FishSchool } from '../fish/FishSchool';
import type { Tank } from '../fish/agent';
import { AirStone, Bubbles, Caustics, FilterBox, Lantern, LilyPads, Murk, Plant, Rock, Waterfall, hash, rng, waterLook } from './props';

export function pondTank(f: Facility): Tank { const [w, h, d] = lvl('pond', f.level).dims; return { w, h: h * 0.88, d }; }

function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Path(); const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}

export function PondScene({ facility, fish, q }: { facility: Facility; fish: Fish[]; q: QualityPreset }) {
  const [W, H, D] = lvl('pond', facility.level).dims;
  const tank = useMemo(() => pondTank(facility), [facility.level]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = waterLook(facility.waterQuality, facility.cleanliness);
  const seed = hash(facility.id);

  const ground = useMemo(() => {
    const shape = new THREE.Shape(); shape.moveTo(-15, -15); shape.lineTo(15, -15); shape.lineTo(15, 15); shape.lineTo(-15, 15); shape.lineTo(-15, -15);
    shape.holes.push(roundedRect(W, D, 0.25));
    const g = new THREE.ShapeGeometry(shape, 12); g.rotateX(-Math.PI / 2); return g;
  }, [W, D]);

  // stone rim
  const rim = useMemo(() => {
    const r = rng(seed); const per = 2 * (W + D); const n = Math.round(per / 0.12);
    const m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), n);
    const dm = new THREE.Object3D(); const cols = ['#9a948a', '#857f76', '#aca59a', '#77726a'].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      let t = (i / n) * per, x: number, z: number;
      if (t < W) { x = -W / 2 + t; z = -D / 2; } else if ((t -= W) < D) { x = W / 2; z = -D / 2 + t; } else if ((t -= D) < W) { x = W / 2 - t; z = D / 2; } else { t -= W; x = -W / 2; z = D / 2 - t; }
      // pull corners in to follow the rounded hole
      const cx = Math.sign(x) * Math.max(0, Math.abs(x) - (W / 2 - 0.25)), cz = Math.sign(z) * Math.max(0, Math.abs(z) - (D / 2 - 0.25));
      if (cx && cz) { const k = 0.25 / Math.hypot(cx, cz); x = Math.sign(x) * (W / 2 - 0.25) + cx * k; z = Math.sign(z) * (D / 2 - 0.25) + cz * k; }
      const out = 0.06;
      dm.position.set(x + Math.sign(x) * out * (Math.abs(x) > W / 2 - 0.3 ? 1 : 0), H + 0.02, z + Math.sign(z) * out * (Math.abs(z) > D / 2 - 0.3 ? 1 : 0));
      dm.scale.set(0.9 + r() * 0.6, 0.45 + r() * 0.3, 0.8 + r() * 0.5); dm.rotation.set(r(), r() * 6, r()); dm.updateMatrix();
      m.setMatrixAt(i, dm.matrix); m.setColorAt(i, cols[i % cols.length]);
    }
    m.castShadow = true; m.receiveShadow = true; return m;
  }, [W, D, H, seed]);

  const filters = facility.equipment.filter((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'filter');
  const aerators = facility.equipment.filter((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'aerator');
  const airPts = aerators.filter((a) => a.on).map((_, i) => new THREE.Vector3(-W * 0.25 + i * 0.3, 0.03, D * 0.1));
  const filterPts = filters.filter((a) => a.on).map((_, i) => new THREE.Vector3(W / 2 - 0.2, tank.h * 0.6, -D / 2 + 0.2 + i * 0.3));

  const decor = facility.decorations.map((id, i) => ({ id, i, model: ITEM_BY_ID[id]?.decor?.model ?? '' }));
  const grassTufts = useMemo(() => {
    const r = rng(seed + 9); return Array.from({ length: 6 + q.plants }, () => { const a = r() * Math.PI * 2, rad = Math.max(W, D) * (0.65 + r() * 0.6); return [Math.cos(a) * rad, Math.sin(a) * rad * 0.8] as [number, number]; });
  }, [W, D, q.plants, seed]);

  return (
    <group>
      <Sky distance={4500} sunPosition={[4, 3, 2]} turbidity={6} rayleigh={1.2} mieCoefficient={0.006} mieDirectionalG={0.8} />
      <mesh geometry={ground} position={[0, H, 0]} receiveShadow><meshStandardMaterial color="#6fae4f" roughness={1} /></mesh>
      <primitive object={rim} />
      {/* pond basin */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[W, D]} /><meshStandardMaterial color="#7d7458" roughness={1} /></mesh>
      <PondWalls W={W} H={H} D={D} />
      <Caustics w={W} d={D} strength={0.18 + (1 - look.dirt) * 0.2} />
      {Array.from({ length: 5 }, (_, i) => { const r = rng(seed + i * 5); return <group key={i} position={[(r() - 0.5) * W * 0.85, 0.005, (r() - 0.5) * D * 0.85]}><Rock size={0.04 + r() * 0.05} seed={seed + i} color="#8a8273" /></group>; })}
      {Array.from({ length: Math.ceil(q.plants / 2) }, (_, i) => { const r = rng(seed + i * 17); return <group key={'p' + i} position={[(r() > 0.5 ? 1 : -1) * W * (0.3 + r() * 0.15), 0, (r() - 0.5) * D * 0.8]}><Plant seed={seed + i} height={0.35} color="#4d8f3c" /></group>; })}
      {/* decorations */}
      {decor.map(({ id, i, model }) => {
        const r = rng(seed + i * 31);
        if (model === 'lily') return <group key={id + i} position={[(r() - 0.5) * W * 0.6, tank.h, (r() - 0.5) * D * 0.6]}><LilyPads seed={seed + i} spread={Math.min(W, D) * 0.4} /></group>;
        if (model === 'lantern') return <group key={id + i} position={[(i % 2 ? 1 : -1) * (W / 2 + 0.4), H, D / 2 + 0.3 - r() * 0.4]}><Lantern /></group>;
        if (model === 'waterfall') return <group key={id + i} position={[-W * 0.2, tank.h, -D / 2 + 0.05]}><Waterfall height={H - tank.h + 0.3} /></group>;
        if (model === 'rock') return <group key={id + i} position={[(r() - 0.5) * W * 0.7, 0.01, (r() - 0.5) * D * 0.7]} scale={2}><Rock size={0.06} seed={seed + i} /></group>;
        if (model === 'plant') return <group key={id + i} position={[(r() - 0.5) * W * 0.7, 0, (r() - 0.5) * D * 0.7]}><Plant seed={seed + i} height={0.4} /></group>;
        return null;
      })}
      {/* equipment on the rim */}
      {filters.map((e, i) => (
        <group key={e.id} position={[W / 2 + 0.35, H + 0.08, -D / 2 + 0.3 + i * 0.35]} scale={2}>
          <FilterBox on={e.on} tier={['filter_basic', 'filter_advanced', 'filter_external', 'filter_premium'].indexOf(e.itemId)} />
        </group>
      ))}
      {filters.some((f) => f.on) && <Outflow x={W / 2 - 0.02} y={H} z={-D / 2 + 0.3} top={tank.h} />}
      {aerators.map((e, i) => <group key={e.id} position={[-W * 0.25 + i * 0.3, 0.02, D * 0.1]} scale={2}><AirStone /></group>)}
      <Bubbles emitters={[...airPts, ...filterPts]} top={tank.h - 0.03} count={q.bubbles} />
      <Murk w={W} h={tank.h} d={D} amount={Math.min(1, facility.waste / 100 + (100 - facility.cleanliness) / 200)} />
      {/* garden */}
      {grassTufts.map(([x, z], i) => <group key={'g' + i} position={[x, H, z]}><Plant seed={i + 99} height={0.3} color="#5d9a40" /></group>)}
      <Bushes W={W} D={D} H={H} seed={seed} />

      <FishSchool facilityId={facility.id} tank={tank} fish={fish} detail={q.fishDetail} />
      <WaterSurface W={W} D={D} y={tank.h} color={look.color} dirt={look.dirt} />
      <mesh position={[0, tank.h / 2, 0]} renderOrder={2}>
        <boxGeometry args={[W, tank.h, D]} />
        <meshStandardMaterial color={look.color} transparent opacity={look.opacity * 0.7} depthWrite={false} side={THREE.BackSide} />
      </mesh>
    </group>
  );
}

function PondWalls({ W, H, D }: { W: number; H: number; D: number }) {
  const m = <meshStandardMaterial color="#5a564b" roughness={1} side={THREE.DoubleSide} />;
  return (
    <group>
      <mesh position={[0, H / 2, -D / 2]}><planeGeometry args={[W, H]} />{m}</mesh>
      <mesh position={[0, H / 2, D / 2]} rotation={[0, Math.PI, 0]}><planeGeometry args={[W, H]} />{m}</mesh>
      <mesh position={[-W / 2, H / 2, 0]} rotation={[0, Math.PI / 2, 0]}><planeGeometry args={[D, H]} />{m}</mesh>
      <mesh position={[W / 2, H / 2, 0]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[D, H]} />{m}</mesh>
    </group>
  );
}

function Bushes({ W, D, H, seed }: { W: number; D: number; H: number; seed: number }) {
  const r = rng(seed + 77);
  return (
    <group>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + r() * 0.3, rad = Math.max(W, D) * 1.2 + r() * 1.5;
        const s = 0.3 + r() * 0.4;
        return <mesh key={i} position={[Math.cos(a) * rad, H + s * 0.6, Math.sin(a) * rad]} castShadow><icosahedronGeometry args={[s, 1]} /><meshStandardMaterial color={i % 2 ? '#3f7d35' : '#4f8f3c'} roughness={1} flatShading /></mesh>;
      })}
    </group>
  );
}

function Outflow({ x, y, z, top }: { x: number; y: number; z: number; top: number }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((s) => { const m = ref.current.material as THREE.MeshBasicMaterial; m.opacity = 0.45 + Math.sin(s.clock.elapsedTime * 8) * 0.1; });
  return (
    <group>
      <mesh position={[x + 0.05, y + 0.02, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.025, 0.025, 0.2, 10]} /><meshStandardMaterial color="#333" /></mesh>
      <mesh ref={ref} position={[x - 0.02, (y + top) / 2, z]}><cylinderGeometry args={[0.02, 0.03, y - top + 0.02, 8, 1, true]} /><meshBasicMaterial color="#e6f6ff" transparent opacity={0.5} depthWrite={false} /></mesh>
    </group>
  );
}

/** Pond surface: animated ripples, fresnel reflection of the sky and sun glints. */
function WaterSurface({ W, D, y, color, dirt }: { W: number; D: number; y: number; color: THREE.Color; dirt: number }) {
  const mat = useRef<THREE.ShaderMaterial>(null!);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uDirt: { value: 0 } }), []);
  uniforms.uColor.value.copy(color); uniforms.uDirt.value = dirt;
  useFrame((s) => { uniforms.uTime.value = s.clock.elapsedTime; });
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <planeGeometry args={[W, D, 1, 1]} />
      <shaderMaterial ref={mat} transparent depthWrite={false} uniforms={uniforms}
        vertexShader="varying vec2 vUv; varying vec3 vWorld; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }"
        fragmentShader={`uniform float uTime; uniform vec3 uColor; uniform float uDirt; varying vec2 vUv; varying vec3 vWorld;
          float n(vec2 p){ return sin(p.x)*sin(p.y); }
          void main(){
            vec2 p = vWorld.xz*9.0;
            float h = n(p + uTime*vec2(0.6,0.4)) + 0.5*n(p*1.9 - uTime*vec2(0.3,0.7)) + 0.25*n(p*3.7 + uTime);
            vec3 nrm = normalize(vec3(dFdx(h)*2.5, 1.0, dFdy(h)*2.5));
            vec3 V = normalize(cameraPosition - vWorld);
            float fres = pow(1.0 - max(dot(nrm, V), 0.0), 3.0);
            vec3 L = normalize(vec3(4.0,3.0,2.0));
            float spec = pow(max(dot(reflect(-L, nrm), V), 0.0), 120.0);
            vec3 sky = vec3(0.62,0.8,0.95);
            vec3 col = mix(uColor, sky, 0.25 + fres*0.6) + spec*1.4;
            float a = mix(0.18, 0.75, uDirt) + fres*0.45;
            gl_FragColor = vec4(col, clamp(a,0.0,0.92));
          }`} />
    </mesh>
  );
}
