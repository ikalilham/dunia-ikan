// Procedural decorations, equipment and effects shared by the aquarium and pond scenes.
// Everything is built from Three.js primitives: no external model files are required.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Equipment } from '../../core/types';
import { ITEM_BY_ID } from '../../core/catalog/items';

/** Small deterministic PRNG so decorations look the same every visit. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}
export const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---------------------------------------------------------------- decorations
export function Rock({ size = 0.08, seed = 1, color = '#8d8478' }: { size?: number; seed?: number; color?: string }) {
  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(size, 1); const r = rng(seed); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.75 + r() * 0.45; p.setXYZ(i, p.getX(i) * k * 1.2, Math.max(-size * 0.2, p.getY(i) * k * 0.7), p.getZ(i) * k); }
    g.computeVertexNormals(); return g;
  }, [size, seed]);
  return <mesh geometry={geo} castShadow receiveShadow><meshStandardMaterial color={color} roughness={0.95} flatShading /></mesh>;
}

export function RockPile({ scale = 1, seed = 1 }: { scale?: number; seed?: number }) {
  const r = rng(seed);
  const rocks = Array.from({ length: 4 }, (_, i) => ({ p: [(r() - 0.5) * 0.12 * scale, 0.01, (r() - 0.5) * 0.08 * scale] as [number, number, number], s: (0.03 + r() * 0.04) * scale, c: ['#8d8478', '#6f6a63', '#a39a8c', '#7c7266'][i] }));
  return <group>{rocks.map((k, i) => <group key={i} position={k.p}><Rock size={k.s} seed={seed * 7 + i} color={k.c} /></group>)}</group>;
}

/** Swaying aquatic plant: a bunch of ribbon leaves bent by a vertex shader. */
export function Plant({ height = 0.25, seed = 1, color = '#3f9a4a' }: { height?: number; seed?: number; color?: string }) {
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 });
    const u = { uTime: { value: 0 } };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = u.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float h = max(0.0, position.y);
         transformed.x += sin(uTime * 1.3 + h * 9.0 + instanceMatrix[3].x * 20.0) * h * h * 1.6;
         transformed.z += cos(uTime * 1.1 + h * 7.0 + instanceMatrix[3].z * 20.0) * h * h * 0.9;`);
    };
    (m as unknown as { u: typeof u }).u = u; return m;
  }, [color]);
  const ref = useRef<THREE.InstancedMesh>(null!);
  const n = 9;
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.018, height, 1, 8); g.translate(0, height / 2, 0);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / height; p.setX(i, p.getX(i) * (1 - y * 0.85)); }
    g.computeVertexNormals(); return g;
  }, [height]);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return; const r = rng(seed); const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { d.position.set((r() - 0.5) * 0.06, 0, (r() - 0.5) * 0.06); d.rotation.set((r() - 0.5) * 0.3, r() * Math.PI, (r() - 0.5) * 0.3); d.scale.setScalar(0.6 + r() * 0.6); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.instanceMatrix.needsUpdate = true;
  }, [seed, geo]);
  useFrame((s) => { (mat as unknown as { u: { uTime: { value: number } } }).u.uTime.value = s.clock.elapsedTime; });
  return <instancedMesh ref={ref} args={[geo, mat, n]} castShadow />;
}

export function Driftwood({ seed = 1 }: { seed?: number }) {
  const r = rng(seed);
  const branches = Array.from({ length: 4 }, () => ({ rot: [(r() - 0.5) * 0.6, r() * Math.PI, 0.6 + r() * 0.7] as [number, number, number], len: 0.12 + r() * 0.12 }));
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2.3]} position={[0, 0.025, 0]} castShadow><cylinderGeometry args={[0.012, 0.022, 0.26, 7]} /><meshStandardMaterial color="#6b4a2f" roughness={1} /></mesh>
      {branches.map((b, i) => (
        <mesh key={i} rotation={b.rot} position={[(i - 1.5) * 0.04, 0.04, 0]} castShadow>
          <cylinderGeometry args={[0.004, 0.009, b.len, 5]} /><meshStandardMaterial color="#5a3d26" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

export function Castle() {
  const stone = <meshStandardMaterial color="#c9b79c" roughness={0.9} />;
  const roof = <meshStandardMaterial color="#9c4b3b" roughness={0.7} />;
  const tower = (x: number, z: number, h: number) => (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow><cylinderGeometry args={[0.022, 0.025, h, 10]} />{stone}</mesh>
      <mesh position={[0, h + 0.02, 0]} castShadow><coneGeometry args={[0.03, 0.045, 10]} />{roof}</mesh>
    </group>
  );
  return (
    <group>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow><boxGeometry args={[0.1, 0.08, 0.06]} />{stone}</mesh>
      <mesh position={[0, 0.025, 0.031]}><boxGeometry args={[0.03, 0.045, 0.004]} /><meshStandardMaterial color="#2a2018" /></mesh>
      {tower(-0.055, 0, 0.12)}{tower(0.055, 0, 0.1)}{tower(0, -0.02, 0.15)}
    </group>
  );
}

export function LilyPads({ seed = 1, spread = 0.4 }: { seed?: number; spread?: number }) {
  const r = rng(seed);
  const pads = Array.from({ length: 5 }, () => ({ x: (r() - 0.5) * spread, z: (r() - 0.5) * spread, s: 0.06 + r() * 0.06, rot: r() * Math.PI * 2, flower: r() < 0.4 }));
  const ref = useRef<THREE.Group>(null!);
  useFrame((s) => { if (ref.current) ref.current.rotation.y = Math.sin(s.clock.elapsedTime * 0.1 + seed) * 0.15; });
  return (
    <group ref={ref}>
      {pads.map((p, i) => (
        <group key={i} position={[p.x, 0.003, p.z]} rotation={[0, p.rot, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[p.s, 20, 0.3, Math.PI * 2 - 0.3]} /><meshStandardMaterial color="#3d8a3a" roughness={0.6} side={THREE.DoubleSide} /></mesh>
          {p.flower && <mesh position={[p.s * 0.2, 0.02, 0]}><coneGeometry args={[0.025, 0.035, 8, 1, true]} /><meshStandardMaterial color="#f4a6c4" side={THREE.DoubleSide} /></mesh>}
        </group>
      ))}
    </group>
  );
}

export function Lantern() {
  const m = <meshStandardMaterial color="#9a958c" roughness={0.95} />;
  return (
    <group>
      <mesh position={[0, 0.05, 0]} castShadow>{m}<cylinderGeometry args={[0.07, 0.09, 0.1, 6]} /></mesh>
      <mesh position={[0, 0.22, 0]} castShadow>{m}<cylinderGeometry args={[0.035, 0.04, 0.26, 6]} /></mesh>
      <mesh position={[0, 0.39, 0]} castShadow>{m}<boxGeometry args={[0.14, 0.1, 0.14]} /></mesh>
      <mesh position={[0, 0.39, 0]}><boxGeometry args={[0.1, 0.06, 0.15]} /><meshStandardMaterial color="#ffd27a" emissive="#ffb84a" emissiveIntensity={1.4} /></mesh>
      <mesh position={[0, 0.48, 0]} castShadow>{m}<coneGeometry args={[0.15, 0.09, 6]} /></mesh>
    </group>
  );
}

/** Rock stack with a falling water sheet and splash ring. Height is the drop to the water surface. */
export function Waterfall({ height = 0.45 }: { height?: number }) {
  const sheet = useRef<THREE.ShaderMaterial>(null!);
  useFrame((s) => { if (sheet.current) sheet.current.uniforms.uTime.value = s.clock.elapsedTime; });
  const r = rng(42);
  return (
    <group>
      {Array.from({ length: 7 }, (_, i) => (
        <group key={i} position={[(r() - 0.5) * 0.3, height * (i / 7) * 0.9, -0.12 - r() * 0.1]}><Rock size={0.09 + r() * 0.05} seed={i + 3} color={i % 2 ? '#77706a' : '#8b8278'} /></group>
      ))}
      <mesh position={[0, height / 2 + 0.02, 0.0]}>
        <planeGeometry args={[0.16, height + 0.04, 1, 16]} />
        <shaderMaterial ref={sheet} transparent depthWrite={false} uniforms={{ uTime: { value: 0 } }}
          vertexShader="varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z += (1.0-uv.y)*(1.0-uv.y)*0.08; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);} "
          fragmentShader="uniform float uTime; varying vec2 vUv; void main(){ float s = sin(vUv.x*40.0 + sin(vUv.x*13.0)*2.0)*0.5+0.5; float f = fract(vUv.y*3.0 + uTime*1.8 + s*0.3); float a = (0.35 + 0.4*smoothstep(0.6,1.0,f)) * smoothstep(0.0,0.15,vUv.x) * smoothstep(1.0,0.85,vUv.x); gl_FragColor = vec4(mix(vec3(0.75,0.9,1.0), vec3(1.0), f*0.6), a);} " />
      </mesh>
      <Splash />
    </group>
  );
}
function Splash() {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((s) => { const t = (s.clock.elapsedTime * 0.8) % 1; ref.current.scale.setScalar(0.5 + t); (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - t); });
  return <mesh ref={ref} position={[0, 0.004, 0.08]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.06, 0.08, 24]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} /></mesh>;
}

export function DecorModel({ model, seed }: { model: string; seed: number }) {
  switch (model) {
    case 'rock': return <RockPile seed={seed} />;
    case 'plant': return <group><Plant seed={seed} /><group position={[0.03, 0, 0.02]}><Plant seed={seed + 1} height={0.18} color="#58b05a" /></group></group>;
    case 'wood': return <Driftwood seed={seed} />;
    case 'castle': return <Castle />;
    case 'lantern': return <Lantern />;
    default: return null;
  }
}

// ---------------------------------------------------------------- equipment
export function equipVisual(e: Equipment) { return ITEM_BY_ID[e.itemId]?.equip?.type ?? 'filter'; }

export function FilterBox({ on, tier }: { on: boolean; tier: number }) {
  const col = ['#2f3640', '#344a5e', '#2a3a2f', '#3b2f4a'][Math.min(3, tier)];
  return (
    <group>
      <mesh castShadow><boxGeometry args={[0.1 + tier * 0.02, 0.12 + tier * 0.02, 0.06]} /><meshStandardMaterial color={col} roughness={0.5} metalness={0.2} /></mesh>
      <mesh position={[0, 0.02, 0.031]}><circleGeometry args={[0.008, 12]} /><meshBasicMaterial color={on ? '#41e07a' : '#5a1f1f'} /></mesh>
    </group>
  );
}
export function Heater({ on, chiller }: { on: boolean; chiller?: boolean }) {
  return (
    <group>
      <mesh castShadow><cylinderGeometry args={[0.009, 0.009, 0.22, 10]} /><meshPhysicalMaterial color="#d8eef5" transparent opacity={0.6} roughness={0.1} /></mesh>
      <mesh position={[0, -0.02, 0]}><cylinderGeometry args={[0.005, 0.005, 0.15, 8]} /><meshStandardMaterial color={chiller ? '#5ac8ff' : '#ff7a3a'} emissive={on ? (chiller ? '#2a8cff' : '#ff4a1a') : '#000'} emissiveIntensity={on ? 1.2 : 0} /></mesh>
      <mesh position={[0, 0.12, 0]}><cylinderGeometry args={[0.012, 0.012, 0.03, 10]} /><meshStandardMaterial color="#222" /></mesh>
    </group>
  );
}
export function AirStone() {
  return <mesh castShadow><cylinderGeometry args={[0.014, 0.016, 0.02, 12]} /><meshStandardMaterial color="#7a7f86" roughness={1} /></mesh>;
}

/** Rising bubble streams from the given emitter points (in local space). */
export function Bubbles({ emitters, top, count }: { emitters: THREE.Vector3[]; top: number; count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const data = useMemo(() => Array.from({ length: count }, (_, i) => ({ e: i % Math.max(1, emitters.length), y: Math.random() * top, ph: Math.random() * 6, sp: 0.08 + Math.random() * 0.08, s: 0.5 + Math.random() })), [count, emitters.length, top]);
  const d = useMemo(() => new THREE.Object3D(), []);
  useFrame((st, dt) => {
    const m = ref.current; if (!m) return;
    if (!emitters.length) { m.count = 0; return; }
    m.count = count;
    data.forEach((b, i) => {
      b.y += b.sp * Math.min(dt, 0.05); if (b.y > top) { b.y = 0; b.e = Math.floor(Math.random() * emitters.length); }
      const o = emitters[b.e % emitters.length];
      d.position.set(o.x + Math.sin(st.clock.elapsedTime * 3 + b.ph) * 0.006, o.y + b.y, o.z + Math.cos(st.clock.elapsedTime * 2.5 + b.ph) * 0.006);
      d.scale.setScalar(b.s * (0.6 + b.y / top)); d.updateMatrix(); m.setMatrixAt(i, d.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[0.0035, 8, 6]} />
      <meshPhysicalMaterial color="#ffffff" transparent opacity={0.55} roughness={0} metalness={0} />
    </instancedMesh>
  );
}

/** Floating dirt particles; amount follows waste/cleanliness. */
export function Murk({ w, h, d, amount }: { w: number; h: number; d: number; amount: number }) {
  const n = Math.round(amount * 160);
  const ref = useRef<THREE.InstancedMesh>(null!);
  const pts = useMemo(() => Array.from({ length: 160 }, () => new THREE.Vector3((Math.random() - 0.5) * w, Math.random() * h, (Math.random() - 0.5) * d)), [w, h, d]);
  const dm = useMemo(() => new THREE.Object3D(), []);
  useFrame((s) => {
    const m = ref.current; if (!m) return; m.count = n;
    for (let i = 0; i < n; i++) { const p = pts[i]; dm.position.set(p.x + Math.sin(s.clock.elapsedTime * 0.2 + i) * 0.02, p.y + Math.sin(s.clock.elapsedTime * 0.3 + i * 2) * 0.01, p.z); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); }
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, 160]} frustumCulled={false}><sphereGeometry args={[0.002, 4, 3]} /><meshBasicMaterial color="#6d6a3a" transparent opacity={0.6} /></instancedMesh>;
}

/** Animated caustic light pattern projected on the floor (additive). */
export function Caustics({ w, d, strength = 0.35 }: { w: number; d: number; strength?: number }) {
  const ref = useRef<THREE.ShaderMaterial>(null!);
  useFrame((s) => { if (ref.current) ref.current.uniforms.uTime.value = s.clock.elapsedTime; });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
      <planeGeometry args={[w, d]} />
      <shaderMaterial ref={ref} transparent depthWrite={false} blending={THREE.AdditiveBlending}
        uniforms={{ uTime: { value: 0 }, uStr: { value: strength }, uScale: { value: new THREE.Vector2(w, d) } }}
        vertexShader="varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} "
        fragmentShader={`uniform float uTime; uniform float uStr; uniform vec2 uScale; varying vec2 vUv;
          float c(vec2 p){ vec2 i=p; float s=0.0; for(int n=0;n<3;n++){ float t=uTime*0.35*(1.0-(3.5/float(n+1))); i=p+vec2(cos(t-i.x)+sin(t+i.y), sin(t-i.y)+cos(t+i.x)); s+=1.0/length(vec2(p.x/(sin(i.x+t)/0.008), p.y/(cos(i.y+t)/0.008))); } s/=3.0; return pow(abs(1.17-pow(s,1.4)),8.0); }
          void main(){ vec2 p = vUv*uScale*14.0; float v = clamp(c(mod(p,6.2831)-6.2831/2.0),0.0,1.0); float edge = smoothstep(0.0,0.08,vUv.x)*smoothstep(1.0,0.92,vUv.x)*smoothstep(0.0,0.08,vUv.y)*smoothstep(1.0,0.92,vUv.y); gl_FragColor=vec4(vec3(0.7,0.9,1.0)*v*uStr*edge,1.0);} `} />
    </mesh>
  );
}

/** Water colour from water condition: clear blue when healthy, greener and murkier when dirty. */
export function waterLook(quality: number, cleanliness: number) {
  const dirt = THREE.MathUtils.clamp(1 - (quality * 0.5 + cleanliness * 0.5) / 100, 0, 1);
  const color = new THREE.Color('#8fd3ee').lerp(new THREE.Color('#6f8a3c'), dirt);
  return { color, opacity: 0.12 + dirt * 0.38, dirt };
}
