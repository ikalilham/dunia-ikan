import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { FacilityKind } from '../../core/types';
import { AddFacility } from '../../ui/components/AddFacility';
import { useT } from '../../ui/components/common';

/**
 * Screen positions of 3D label anchors, written every frame inside the Canvas and read by <LabelOverlay>
 * (plain DOM outside the Canvas, so labels never fight the 3D renderer's React tree).
 */
const screen = new Map<string, { x: number; y: number; on: boolean }>();

export function LabelAnchor({ id, y }: { id: string; y: number }) {
  const ref = useRef<THREE.Group>(null!);
  const { camera, size } = useThree();
  const v = useRef(new THREE.Vector3()).current;
  useFrame(() => {
    if (!ref.current) return;
    ref.current.getWorldPosition(v);
    const behind = v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) < 0;
    v.project(camera);
    // behind the camera the projection flips: push it far off to the side it really is on (the overlay pins it to that edge)
    const sx = behind ? (v.x > 0 ? -1e4 : 1e4) : (v.x + 1) / 2 * size.width;
    screen.set(id, { x: sx, y: behind ? size.height / 2 : (1 - v.y) / 2 * size.height, on: true });
  });
  useEffect(() => () => { screen.delete(id); }, [id]);
  return <group ref={ref} position={[0, y, 0]} />;
}

export function LabelOverlay({ items }: { items: { id: string; node: ReactNode }[] }) {
  const els = useRef(new Map<string, HTMLDivElement>());
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const W = layer.current?.clientWidth ?? 0, H = layer.current?.clientHeight ?? 0;
      const stack = { left: 0, right: 0 };
      for (const [id, el] of els.current) {
        const p = screen.get(id);
        if (!p || !p.on) { el.style.visibility = 'hidden'; continue; }
        el.style.visibility = 'visible';
        // a neighbour off to the side stays pinned to the screen edge with an arrow, so it can always be reached
        const m = Math.min(90, W * 0.18);
        const side = p.x < m ? 'left' : p.x > W - m ? 'right' : '';
        const x = Math.max(m, Math.min(W - m, p.x));
        // pinned tags on the same edge stack downwards instead of overlapping
        const y = side ? H * 0.42 + (stack[side]++) * 64 : Math.max(24, Math.min(H - 24, p.y));
        el.dataset.edge = side;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="label-layer" ref={layer}>
      {items.map((it) => (
        <div key={it.id} className="label-pin" style={{ visibility: 'hidden' }}
          ref={(el) => { if (el) els.current.set(it.id, el); else els.current.delete(it.id); }}>{it.node}</div>
      ))}
    </div>
  );
}

/** Name tag above a neighbouring aquarium/pond; tapping it moves the camera there. */
export function UnitTag({ name, onSelect }: { name: string; onSelect: () => void }) {
  return <button className="unit-label" data-testid="unit-label" onClick={onSelect}>{name}</button>;
}

/** Sign on the empty expansion plot next to the last aquarium/pond. */
export function GhostSign({ kind }: { kind: FacilityKind }) {
  const { t } = useT();
  return (
    <div className="ghost-label" data-testid={`ghost-${kind}`}>
      <span>{t(kind === 'pond' ? 'expand_pond' : 'expand_aquarium')}</span>
      <AddFacility kind={kind} compact />
    </div>
  );
}
