// All sound is synthesised with the Web Audio API: no audio files, no licensing issues.
type Sfx = 'click' | 'select' | 'feed' | 'buy' | 'achievement' | 'error' | 'bubble' | 'splash';

let ctx: AudioContext | null = null;
let sfxGain: GainNode, musicGain: GainNode, ambGain: GainNode;
let vol = { sound: 0.7, music: 0.4 };
let ambienceOn = false, musicTimer: number | null = null, ambientKind: 'aquarium' | 'pond' | 'none' = 'none';
let ambFilter: BiquadFilterNode | null = null;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
  try { ctx = new AudioContext(); } catch { return null; }
  sfxGain = ctx.createGain(); musicGain = ctx.createGain(); ambGain = ctx.createGain();
  sfxGain.connect(ctx.destination); musicGain.connect(ctx.destination); ambGain.connect(ctx.destination);
  applyVolumes();
  return ctx;
}
function applyVolumes() {
  if (!ctx) return;
  sfxGain.gain.value = vol.sound * 0.5;
  ambGain.gain.value = vol.sound * 0.25;
  musicGain.gain.value = vol.music * 0.18;
}
export function setVolumes(sound: number, music: number) { vol = { sound, music }; applyVolumes(); }

function tone(f: number, d: number, type: OscillatorType = 'sine', v = 0.3, f2?: number, at = 0, out?: AudioNode) {
  const c = ensure(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out ?? sfxGain); o.start(t); o.stop(t + d + 0.05);
}

export function sfx(name: Sfx) {
  if (!ensure()) return;
  switch (name) {
    case 'click': tone(660, 0.06, 'triangle', 0.15); break;
    case 'select': tone(520, 0.08, 'sine', 0.2, 780); break;
    case 'feed': for (let i = 0; i < 4; i++) tone(300 + Math.random() * 200, 0.12, 'sine', 0.2, 900 + Math.random() * 400, i * 0.07); break;
    case 'bubble': tone(400 + Math.random() * 400, 0.1, 'sine', 0.12, 1200); break;
    case 'splash': noiseBurst(0.35, 1800); break;
    case 'buy': [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.22, undefined, i * 0.08)); break;
    case 'achievement': [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'square', 0.12, undefined, i * 0.1)); break;
    case 'error': tone(220, 0.2, 'sawtooth', 0.12, 140); break;
  }
}

function noiseBurst(d: number, freq: number) {
  const c = ensure(); if (!c) return;
  const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const s = c.createBufferSource(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  s.buffer = b; s.connect(f).connect(sfxGain); s.start();
}

/** Underwater ambience (filtered brown noise + random bubbles) and a soft generative music pad. Start from a user gesture. */
export function startAmbience() {
  const c = ensure(); if (!c || ambienceOn) return;
  ambienceOn = true;
  const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
  ambFilter = c.createBiquadFilter(); ambFilter.type = 'lowpass'; ambFilter.frequency.value = 500;
  const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.value = 0.08; lfoG.gain.value = 180;
  lfo.connect(lfoG).connect(ambFilter.frequency); lfo.start();
  src.connect(ambFilter).connect(ambGain); src.start();
  const bubbles = () => { if (ambientKind !== 'none' && Math.random() < 0.6) tone(300 + Math.random() * 500, 0.08, 'sine', 0.05, 900 + Math.random() * 600, 0, ambGain); setTimeout(bubbles, 300 + Math.random() * 1500); };
  bubbles();
  // music: slow pentatonic pad
  const scale = [196, 220, 262, 294, 330, 392, 440];
  const play = () => {
    if (vol.music > 0.01) {
      const root = scale[Math.floor(Math.random() * 3)];
      [1, 1.5, 2].forEach((m, i) => tone(root * m, 4.5, 'sine', 0.25, undefined, i * 0.2, musicGain));
      tone(scale[Math.floor(Math.random() * scale.length)] * 2, 1.5, 'triangle', 0.12, undefined, 1.5, musicGain);
    }
    musicTimer = window.setTimeout(play, 4200);
  };
  play();
}
export function setAmbientScene(k: 'aquarium' | 'pond' | 'none') {
  ambientKind = k;
  if (ambFilter && ctx) ambFilter.frequency.setTargetAtTime(k === 'pond' ? 900 : k === 'aquarium' ? 450 : 250, ctx.currentTime, 0.5);
}
export const stopMusic = () => { if (musicTimer) clearTimeout(musicTimer); };
