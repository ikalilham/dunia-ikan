// Visual swimming behaviour (runs every frame on the client). It reads the authoritative fish data
// (hunger, stress, health, energy, size) but never changes it: game state lives in core/ and on the server.
import * as THREE from 'three';
import type { Fish, Species } from '../../core/types';

export interface Tank { w: number; h: number; d: number }   // water box: x∈[-w/2,w/2], y∈[0,h], z∈[-d/2,d/2]
export interface FoodBit { id: number; pos: THREE.Vector3; vel: THREE.Vector3; kind: 'pellet' | 'meat'; target: 'ornamental' | 'predator' | 'all'; life: number; eaten: boolean }

export type Mode = 'wander' | 'food' | 'rest' | 'flee' | 'hunt' | 'school';

export class FishAgent {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  target = new THREE.Vector3();
  mode: Mode = 'wander';
  modeTime = 0;
  phase = Math.random() * 10;
  yaw = 0; pitch = 0; roll = 0;
  constructor(public fish: Fish, public sp: Species, tank: Tank) {
    const s = this.len();
    this.pos.set((Math.random() - 0.5) * (tank.w - s * 2), tank.h * (0.3 + Math.random() * 0.4), (Math.random() - 0.5) * (tank.d - s * 2));
    this.pickWander(tank);
  }
  len() { return this.fish.sizeCm / 100; }
  pickWander(t: Tank) {
    const m = Math.min(this.len() * 0.8, t.w / 4);
    const depth = THREE.MathUtils.clamp(this.sp.swim.depth + (Math.random() - 0.5) * 0.5, 0.08, 0.92);
    this.target.set((Math.random() - 0.5) * (t.w - m * 2), depth * t.h, (Math.random() - 0.5) * (t.d - m * 2));
    this.modeTime = 2 + Math.random() * 5 * (1.2 - this.sp.swim.wander);
  }

  update(dt: number, t: Tank, food: FoodBit[], all: FishAgent[], onEat: (b: FoodBit) => void) {
    const f = this.fish, sw = this.sp.swim, L = this.len();
    const eatsCat = this.sp.category;
    this.modeTime -= dt;
    const scaleSpeed = sw.speed * (0.7 + Math.min(2, f.sizeCm / 25));
    let speed = scaleSpeed;

    // food has priority when hungry enough
    let bestFood: FoodBit | null = null, bd = Infinity;
    if (f.hunger > 8) for (const b of food) {
      if (b.eaten || (b.target !== 'all' && b.target !== eatsCat)) continue;
      const d = b.pos.distanceToSquared(this.pos); if (d < bd) { bd = d; bestFood = b; }
    }
    // threats: hungry predators that could eat me
    let threat: FishAgent | null = null;
    for (const o of all) {
      if (o === this || o.sp.preyRatio <= 0 || o.fish.hunger < 45) continue;
      if (f.sizeCm < o.sp.preyRatio * o.fish.sizeCm && o.pos.distanceTo(this.pos) < Math.max(0.25, o.len() * 3)) { threat = o; break; }
    }

    if (threat) {
      this.mode = 'flee';
      this.target.copy(this.pos).addScaledVector(this.pos.clone().sub(threat.pos).normalize(), 0.4);
      speed *= 2.4;
    } else if (bestFood) {
      this.mode = 'food'; this.target.copy(bestFood.pos); speed *= 1.9;
      if (Math.sqrt(bd) < Math.max(0.02, L * 0.35)) { bestFood.eaten = true; onEat(bestFood); }
    } else if (this.sp.preyRatio > 0 && f.hunger > 70) {
      // visual hunting: stalk the nearest possible prey
      const prey = all.find((o) => o !== this && o.sp.id !== this.sp.id && o.fish.sizeCm < this.sp.preyRatio * f.sizeCm);
      if (prey) { this.mode = 'hunt'; this.target.copy(prey.pos); speed *= 1.5; } else if (this.modeTime <= 0) { this.mode = 'wander'; this.pickWander(t); }
    } else if (this.modeTime <= 0) {
      const tired = f.energy < 35 || f.sick;
      if (tired || Math.random() < sw.rest * 0.5) {
        this.mode = 'rest';
        this.target.set(this.pos.x + (Math.random() - 0.5) * 0.1, Math.max(L * 0.4, 0.03) + (this.sp.swim.depth > 0.7 ? t.h * 0.75 : 0), this.pos.z + (Math.random() - 0.5) * 0.1);
        this.modeTime = 3 + Math.random() * 6;
      } else { this.mode = 'wander'; this.pickWander(t); }
    }
    if (this.mode === 'rest') speed *= 0.25;
    if (f.sick) speed *= 0.6;

    // schooling: drift toward same-species neighbours
    const desired = this.target.clone().sub(this.pos);
    const dist = desired.length();
    desired.normalize().multiplyScalar(speed * Math.min(1, dist / Math.max(0.05, L)));
    if (sw.school > 0 && this.mode === 'wander') {
      const c = new THREE.Vector3(); let n = 0;
      for (const o of all) if (o !== this && o.sp.id === this.sp.id && o.pos.distanceTo(this.pos) < 0.5) { c.add(o.pos); n++; }
      if (n) desired.addScaledVector(c.divideScalar(n).sub(this.pos), sw.school * 0.4);
    }
    // stress: erratic darting
    if (f.stress > 60) desired.add(new THREE.Vector3(Math.sin(this.phase * 3.1), Math.sin(this.phase * 2.3) * 0.4, Math.cos(this.phase * 2.7)).multiplyScalar(scaleSpeed * 0.8 * (f.stress / 100)));
    // separation
    for (const o of all) {
      if (o === this) continue;
      const d = this.pos.distanceTo(o.pos), min = (L + o.len()) * 0.45;
      if (d < min && d > 1e-4) desired.addScaledVector(this.pos.clone().sub(o.pos).normalize(), scaleSpeed * (1 - d / min) * 2);
    }
    // walls: steer away before hitting them
    const m = Math.max(L * 0.6, 0.02);
    const push = (p: number, lo: number, hi: number) => (p < lo + m * 2 ? (lo + m * 2 - p) / m : p > hi - m * 2 ? -(p - (hi - m * 2)) / m : 0);
    desired.x += push(this.pos.x, -t.w / 2, t.w / 2) * scaleSpeed;
    desired.y += push(this.pos.y, 0, t.h) * scaleSpeed;
    desired.z += push(this.pos.z, -t.d / 2, t.d / 2) * scaleSpeed;

    const turn = sw.turn * (this.mode === 'flee' ? 2 : 1);
    this.vel.lerp(desired, Math.min(1, turn * dt));
    if (this.vel.y > 0 && this.pos.y > t.h - m) this.vel.y *= 0.5;
    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -t.w / 2 + m, t.w / 2 - m);
    this.pos.y = THREE.MathUtils.clamp(this.pos.y, m * 0.5, t.h - m * 0.5);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -t.d / 2 + m, t.d / 2 - m);

    // orientation: face along velocity, smooth
    const hv = Math.hypot(this.vel.x, this.vel.z);
    if (hv > 0.004) {
      const targetYaw = Math.atan2(-this.vel.z, this.vel.x);
      let dy = targetYaw - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * Math.min(1, dt * 4);
    }
    const tp = THREE.MathUtils.clamp(Math.atan2(this.vel.y, hv + 0.02), -0.6, 0.6);
    this.pitch += (tp - this.pitch) * Math.min(1, dt * 3);
    this.roll += ((f.sick ? 0.5 : 0) - this.roll) * Math.min(1, dt);
    this.phase += dt * (2 + this.vel.length() / Math.max(0.02, L) * 1.5);
  }
}
