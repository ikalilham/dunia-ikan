import type { Settings } from '../core/types';

export interface QualityPreset { dpr: [number, number]; shadows: boolean; shadowMap: number; antialias: boolean; bubbles: number; plants: number; pebbles: number; fishDetail: number; envDetail: number }

export const QUALITY: Record<Settings['quality'], QualityPreset> = {
  low:    { dpr: [0.75, 1], shadows: false, shadowMap: 512, antialias: false, bubbles: 20, plants: 4, pebbles: 40, fishDetail: 16, envDetail: 0 },
  medium: { dpr: [1, 1.5], shadows: false, shadowMap: 1024, antialias: true, bubbles: 50, plants: 7, pebbles: 120, fishDetail: 24, envDetail: 1 },
  high:   { dpr: [1, 2], shadows: true, shadowMap: 1024, antialias: true, bubbles: 90, plants: 10, pebbles: 220, fishDetail: 32, envDetail: 2 },
  ultra:  { dpr: [1.5, 2], shadows: true, shadowMap: 2048, antialias: true, bubbles: 150, plants: 14, pebbles: 400, fishDetail: 40, envDetail: 3 }
};

/** Pick a sensible default for this device on first run. */
export function detectQuality(): Settings['quality'] {
  if (typeof navigator === 'undefined') return 'medium';
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile) return cores >= 8 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}
