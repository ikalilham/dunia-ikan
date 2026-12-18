// Procedural 3D fish models. Each species gets a recognisable silhouette, fins, eyes and colour pattern
// generated in code (no external assets). A species may later set model.glb to load a GLTF instead.
import * as THREE from 'three';
import type { Species } from '../../core/types';

interface ShapeSpec { h: number; w: number; peak: number; fat: number; tail: number; dorsal: 'none' | 'tri' | 'long' | 'rear' | 'tall' | 'sail'; anal: 'small' | 'long' | 'tall'; pattern: 'solid' | 'spots' | 'stripes' | 'mottled' | 'metal' | 'calico'; snout?: number }

const SHAPES: Record<Species['model']['shape'], ShapeSpec> = {
  goldfish:  { h: 0.62, w: 0.46, peak: 0.55, fat: 0.8, tail: 0.6, dorsal: 'tri', anal: 'small', pattern: 'calico' },
  ranchu:    { h: 0.72, w: 0.6, peak: 0.55, fat: 0.6, tail: 0.5, dorsal: 'none', anal: 'small', pattern: 'calico' },
  slender:   { h: 0.32, w: 0.24, peak: 0.6, fat: 1, tail: 0.5, dorsal: 'tri', anal: 'small', pattern: 'solid' },
  koi:       { h: 0.3, w: 0.26, peak: 0.6, fat: 0.95, tail: 0.32, dorsal: 'long', anal: 'small', pattern: 'spots' },
  guppy:     { h: 0.28, w: 0.18, peak: 0.65, fat: 1, tail: 0.55, dorsal: 'tri', anal: 'small', pattern: 'solid' },
  betta:     { h: 0.3, w: 0.2, peak: 0.6, fat: 1, tail: 0.75, dorsal: 'sail', anal: 'long', pattern: 'solid' },
  angel:     { h: 0.75, w: 0.12, peak: 0.6, fat: 0.7, tail: 0.45, dorsal: 'tall', anal: 'tall', pattern: 'stripes' },
  disc:      { h: 0.95, w: 0.14, peak: 0.5, fat: 0.45, tail: 0.18, dorsal: 'long', anal: 'long', pattern: 'stripes' },
  arowana:   { h: 0.22, w: 0.13, peak: 0.6, fat: 1.2, tail: 0.25, dorsal: 'rear', anal: 'long', pattern: 'metal' },
  cichlid:   { h: 0.45, w: 0.24, peak: 0.6, fat: 0.85, tail: 0.28, dorsal: 'long', anal: 'small', pattern: 'stripes' },
  piranha:   { h: 0.66, w: 0.24, peak: 0.55, fat: 0.7, tail: 0.28, dorsal: 'tri', anal: 'small', pattern: 'metal' },
  gar:       { h: 0.12, w: 0.11, peak: 0.45, fat: 1.6, tail: 0.18, dorsal: 'rear', anal: 'small', pattern: 'mottled', snout: 0.22 },
  snakehead: { h: 0.17, w: 0.15, peak: 0.6, fat: 1.5, tail: 0.18, dorsal: 'long', anal: 'long', pattern: 'mottled' }
};

function hash(str: string) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
function noise3(x: number, y: number, z: number, seed: number) {
  // cheap smooth-ish noise from sines (deterministic per seed)
  return (Math.sin(x * 7.1 + seed * 13) * Math.sin(y * 9.3 + seed * 7) * Math.sin(z * 8.7 + seed * 3) + Math.sin(x * 3.3 - y * 4.1 + seed * 5) * 0.5) / 1.5;
}

export interface FishRig {
  root: THREE.Group;       // position/orientation set by behaviour
  body: THREE.Group;       // scaled by size
  tail: THREE.Object3D;
  pecs: THREE.Object3D[];
  bodyMat: THREE.MeshStandardMaterial;
  finMat: THREE.MeshStandardMaterial;
  uniforms: { uTime: { value: number }; uAmp: { value: number }; uFreq: { value: number } };
  dispose(): void;
}

/** Fin from a list of 2D points (x along body, y up). */
function finGeo(pts: [number, number][]) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  return new THREE.ShapeGeometry(s, 4);
}
function curvedFin(a: [number, number], ctrl: [number, number], b: [number, number], back: [number, number]) {
  const s = new THREE.Shape(); s.moveTo(a[0], a[1]); s.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]); s.quadraticCurveTo(back[0], back[1], a[0], a[1]);
  return new THREE.ShapeGeometry(s, 8);
}

function tailGeo(kind: Species['model']['tail'], len: number, h: number): THREE.BufferGeometry[] {
  const L = len, H = h;
  switch (kind) {
    case 'fork': return [finGeo([[0, 0.06], [-L * 0.55, H * 0.5], [-L, H * 0.75], [-L * 0.6, 0.02], [-L, -H * 0.75], [-L * 0.55, -H * 0.5], [0, -0.06]])];
    case 'lyre': return [finGeo([[0, 0.05], [-L * 0.5, H * 0.45], [-L * 1.3, H * 1.0], [-L * 0.55, 0], [-L * 1.3, -H * 1.0], [-L * 0.5, -H * 0.45], [0, -0.05]])];
    case 'round': { const s = new THREE.Shape(); s.moveTo(0, 0.05); s.quadraticCurveTo(-L * 0.4, H * 0.7, -L, H * 0.35); s.quadraticCurveTo(-L * 1.15, 0, -L, -H * 0.35); s.quadraticCurveTo(-L * 0.4, -H * 0.7, 0, -0.05); return [new THREE.ShapeGeometry(s, 10)]; }
    case 'delta': return [finGeo([[0, 0.04], [-L, H * 0.9], [-L * 1.05, 0], [-L, -H * 0.9], [0, -0.04]])];
    case 'veil': { const s = new THREE.Shape(); s.moveTo(0, 0.05); s.bezierCurveTo(-L * 0.3, H * 0.9, -L * 0.9, H * 1.1, -L * 1.2, H * 0.2); s.bezierCurveTo(-L * 1.0, -H * 0.4, -L * 0.6, -H * 1.3, 0, -0.05); return [new THREE.ShapeGeometry(s, 12)]; }
    case 'double':
    case 'fan':
    default: {
      const lobe = () => { const s = new THREE.Shape(); s.moveTo(0, 0.04); s.bezierCurveTo(-L * 0.3, H * 0.5, -L * 0.8, H * 1.0, -L * 1.05, H * 0.75); s.bezierCurveTo(-L * 0.8, H * 0.35, -L * 0.75, 0.05, -L * 0.55, 0); s.bezierCurveTo(-L * 0.75, -0.05, -L * 0.8, -H * 0.35, -L * 1.05, -H * 0.75); s.bezierCurveTo(-L * 0.8, -H * 1.0, -L * 0.3, -H * 0.5, 0, -0.04); return new THREE.ShapeGeometry(s, 10); };
      return kind === 'double' ? [lobe(), lobe()] : [lobe()];
    }
  }
}

export function buildFish(sp: Species, fishId: string, colorVariant: number, detail = 24): FishRig {
  const S = SHAPES[sp.model.shape];
  const seed = hash(fishId);
  const cols = sp.model.colors.map((c) => new THREE.Color(c));
  const base = cols[colorVariant % cols.length];
  const second = cols[(colorVariant + 1) % cols.length];
  const third = cols[(colorVariant + 2) % cols.length];

  // ---- body: lathe along Y then rotated so the nose points +X ----
  const pts: THREE.Vector2[] = [];
  const N = Math.max(12, detail);
  for (let i = 0; i <= N; i++) {
    const t = i / N; // 0 tail .. 1 nose
    const k = Math.pow(Math.sin(Math.PI * Math.pow(t, Math.log(0.5) / Math.log(S.peak))), S.fat);
    const r = Math.max(0.018, (S.h / 2) * k + (t < 0.12 ? 0.03 * (1 - t / 0.12) : 0));
    pts.push(new THREE.Vector2(r * (t === 1 ? 0.0001 : 1), t - 0.5));
  }
  const geo = new THREE.LatheGeometry(pts, Math.max(12, detail));
  geo.rotateZ(-Math.PI / 2);
  geo.scale(1, 1, S.w / S.h);
  // vertex colours: dorsal dark, belly light + pattern
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colArr = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  const belly = base.clone().lerp(new THREE.Color('#ffffff'), sp.model.shape === 'arowana' ? 0.5 : 0.35);
  const back = base.clone().multiplyScalar(0.75);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const v = THREE.MathUtils.clamp(0.5 + y / S.h, 0, 1);
    tmp.copy(belly).lerp(back, v);
    const n = noise3(x, y, z, seed);
    switch (S.pattern) {
      case 'spots': if (n > 0.15) tmp.copy(second); else if (n < -0.55 && cols.length > 2) tmp.copy(third); break;
      case 'calico': if (cols.length > 1 && n > 0.35 + seed * 0.2) tmp.copy(second).lerp(back, 0.2); break;
      case 'stripes': if (Math.sin(x * 34 + seed * 6) > 0.55) tmp.lerp(second, 0.75); break;
      case 'mottled': if (n > 0.1) tmp.lerp(second, 0.8); else if (n < -0.4) tmp.lerp(third, 0.5); break;
      case 'metal': { const sc = Math.sin(x * 70) * Math.sin(y * 70 + z * 70); tmp.lerp(second, 0.25 + 0.25 * sc); if (sp.model.shape === 'piranha' && y < -0.05) tmp.lerp(second, 0.8); break; }
    }
    if (S.pattern === 'stripes' && sp.id === 'peacock_bass' && y < -0.08) tmp.lerp(third, 0.6);
    colArr[i * 3] = tmp.r; colArr[i * 3 + 1] = tmp.g; colArr[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));

  const uniforms = { uTime: { value: 0 }, uAmp: { value: 0.06 }, uFreq: { value: 6 } };
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: S.pattern === 'metal' ? 0.25 : 0.45, metalness: S.pattern === 'metal' ? 0.45 : 0.08 });
  bodyMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'uniform float uTime; uniform float uAmp; uniform float uFreq;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n float bend = pow(clamp(0.5 - transformed.x, 0.0, 1.0), 2.0);\n transformed.z += sin(uTime * uFreq - transformed.x * 5.0) * uAmp * bend;');
  };
  const finColor = base.clone().lerp(second, 0.3).lerp(new THREE.Color('#ffffff'), 0.15);
  const finMat = new THREE.MeshStandardMaterial({ color: finColor, transparent: true, opacity: sp.model.tail === 'veil' || sp.family === 'goldfish' ? 0.72 : 0.88, side: THREE.DoubleSide, roughness: 0.6, depthWrite: false });

  const body = new THREE.Group();
  const bodyMesh = new THREE.Mesh(geo, bodyMat); bodyMesh.castShadow = true; body.add(bodyMesh);

  // ---- tail ----
  const tail = new THREE.Group(); tail.position.set(-0.48, 0, 0);
  const tg = tailGeo(sp.model.tail, S.tail, Math.max(0.22, S.h * 0.8));
  tg.forEach((g, i) => { const m = new THREE.Mesh(g, finMat); if (tg.length === 2) m.rotation.x = (i ? 1 : -1) * 0.45 + Math.PI / 2 * 0; if (tg.length === 2) m.rotation.y = (i ? 1 : -1) * 0.35; tail.add(m); });
  body.add(tail);

  // ---- dorsal / anal ----
  const H2 = S.h / 2;
  const addFin = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, finMat); body.add(m); return m; };
  if (S.dorsal === 'tri') addFin(curvedFin([-0.22, H2 * 0.85], [-0.05, H2 * 2.1], [0.12, H2 * 0.95], [-0.05, H2 * 1.0]));
  if (S.dorsal === 'long') addFin(curvedFin([-0.42, H2 * 0.5], [-0.1, H2 * 1.75], [0.2, H2 * 0.85], [-0.1, H2 * 0.95]));
  if (S.dorsal === 'rear') addFin(curvedFin([-0.48, H2 * 0.5], [-0.38, H2 * 2.2], [-0.2, H2 * 0.85], [-0.33, H2 * 0.9]));
  if (S.dorsal === 'tall') addFin(finGeo([[-0.25, H2 * 0.8], [-0.35, H2 * 2.6], [0.1, H2 * 0.95]]));
  if (S.dorsal === 'sail') addFin(curvedFin([-0.4, H2 * 0.7], [-0.25, H2 * 3.0], [0.1, H2 * 0.95], [-0.2, H2 * 1.1]));
  if (S.anal === 'small') addFin(curvedFin([-0.3, -H2 * 0.75], [-0.25, -H2 * 1.6], [-0.1, -H2 * 0.9], [-0.2, -H2 * 0.95]));
  if (S.anal === 'long') addFin(curvedFin([-0.45, -H2 * 0.55], [-0.2, -H2 * 1.9], [0.05, -H2 * 0.9], [-0.2, -H2 * 1.0]));
  if (S.anal === 'tall') addFin(finGeo([[-0.25, -H2 * 0.8], [-0.35, -H2 * 2.6], [0.05, -H2 * 0.9]]));

  // ---- pectoral fins ----
  const pecs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(0.16, -H2 * 0.35, side * (S.w / 2) * 0.85);
    const m = new THREE.Mesh(curvedFin([0, 0], [-0.08, -0.06], [-0.16, -0.02], [-0.08, 0.02]), finMat);
    m.rotation.x = side * -1.1; p.add(m); body.add(p); pecs.push(p);
  }

  // ---- head features ----
  const eyeR = sp.id === 'telescope' ? 0.06 : 0.035 + (S.h < 0.25 ? -0.008 : 0);
  const eyeX = 0.32 - (S.snout ?? 0) * 0.5, eyeY = H2 * 0.25, eyeZ = (S.w / 2) * (sp.id === 'telescope' ? 1.1 : 0.62);
  const white = new THREE.MeshStandardMaterial({ color: sp.id === 'telescope' ? base : '#f4f4f0', roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.1, metalness: 0.3 });
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 12, 10), white); e.position.set(eyeX, eyeY, side * eyeZ); body.add(e);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.62, 10, 8), black); pu.position.set(eyeX + eyeR * 0.25, eyeY, side * (eyeZ + eyeR * 0.55)); body.add(pu);
  }
  if (sp.id === 'oranda' || sp.id === 'lionhead') {
    const wenMat = new THREE.MeshStandardMaterial({ color: sp.id === 'oranda' ? '#e8401c' : base.clone().lerp(new THREE.Color('#ff3a1a'), 0.5), roughness: 0.8 });
    for (let i = 0; i < (sp.id === 'lionhead' ? 14 : 9); i++) {
      const a = (i / 9) * Math.PI * 2, r = 0.05 + (i % 3) * 0.015;
      const b = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), wenMat);
      b.position.set(0.3 + Math.cos(a) * 0.04, H2 * 0.75 + Math.abs(Math.sin(a)) * 0.04, Math.sin(a) * S.w * 0.35); body.add(b);
    }
  }
  if (S.snout) {
    const sn = new THREE.Mesh(new THREE.ConeGeometry(S.h * 0.32, S.snout, 8), bodyMat); sn.rotation.z = -Math.PI / 2; sn.position.set(0.5 + S.snout / 2 - 0.02, 0, 0); body.add(sn);
  }
  if (sp.model.shape === 'koi' || sp.model.shape === 'arowana') {
    const bm = new THREE.MeshStandardMaterial({ color: finColor });
    for (const side of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.08, 4), bm); b.position.set(0.5, -H2 * 0.3, side * 0.03); b.rotation.z = 0.9; body.add(b); }
  }
  if (sp.id === 'piranha') {
    const tm = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    for (let i = 0; i < 5; i++) { const tth = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.025, 4), tm); tth.position.set(0.46 - i * 0.012, -H2 * 0.12, (i - 2) * 0.018); body.add(tth); }
  }

  const root = new THREE.Group(); root.add(body);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; } });

  return {
    root, body, tail, pecs, bodyMat, finMat, uniforms,
    dispose() { root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); } }); bodyMat.dispose(); finMat.dispose(); white.dispose(); black.dispose(); }
  };
}
