/**
 * All sounds are synthesised at runtime into WAV data URIs and played through
 * Howler — no audio files to download.
 */
import { Howl, Howler } from 'howler';

const SR = 22050;

type Buf = Float32Array;

function make(seconds: number): Buf {
  return new Float32Array(Math.floor(SR * seconds));
}

let seed = 1234567;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const noise = () => rnd() * 2 - 1;

function env(t: number, a: number, d: number) {
  if (t < a) return t / a;
  return Math.exp(-(t - a) / d);
}

/** One-pole low-pass in place. */
function lowpass(b: Buf, cutoff: number) {
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / SR;
  const alpha = dt / (rc + dt);
  let y = 0;
  for (let i = 0; i < b.length; i++) {
    y += alpha * (b[i] - y);
    b[i] = y;
  }
}

function mixInto(dst: Buf, src: Buf, gain = 1, offset = 0) {
  const o = Math.floor(offset * SR);
  for (let i = 0; i < src.length && i + o < dst.length; i++) dst[i + o] += src[i] * gain;
}

function normalize(b: Buf, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  if (m > 0) for (let i = 0; i < b.length; i++) b[i] = (b[i] / m) * peak;
  return b;
}

function tone(seconds: number, f0: number, f1: number, a: number, d: number, shape: 'sine' | 'saw' | 'square' = 'sine'): Buf {
  const b = make(seconds);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const f = f0 * Math.pow(f1 / f0, t / seconds);
    ph += (2 * Math.PI * f) / SR;
    let s: number;
    if (shape === 'sine') s = Math.sin(ph);
    else if (shape === 'saw') s = ((ph / Math.PI) % 2) - 1;
    else s = Math.sin(ph) > 0 ? 1 : -1;
    b[i] = s * env(t, a, d);
  }
  return b;
}

function noiseBurst(seconds: number, a: number, d: number, cutoff: number): Buf {
  const b = make(seconds);
  for (let i = 0; i < b.length; i++) b[i] = noise() * env(i / SR, a, d);
  lowpass(b, cutoff);
  return b;
}

function encodeWav(b: Buf): string {
  const len = b.length;
  const buf = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + len * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SR, true);
  v.setUint32(28, SR * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, b[i])) * 32767, true);
  let bin = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(bin);
}

// ---------------------------------------------------------------------------
// Sound recipes
// ---------------------------------------------------------------------------

const recipes: Record<string, () => Buf> = {
  select() {
    const b = tone(0.12, 900, 1300, 0.002, 0.04);
    mixInto(b, noiseBurst(0.05, 0.001, 0.01, 4000), 0.3);
    return normalize(b, 0.35);
  },
  move() {
    const b = tone(0.35, 140, 55, 0.003, 0.08);
    mixInto(b, noiseBurst(0.2, 0.001, 0.03, 1800), 0.8);
    mixInto(b, tone(0.15, 420, 300, 0.001, 0.03), 0.15);
    return normalize(b, 0.7);
  },
  capture() {
    const b = make(1.6);
    mixInto(b, tone(1.2, 95, 28, 0.004, 0.35), 1.0);
    mixInto(b, noiseBurst(1.0, 0.002, 0.18, 2500), 0.9);
    for (let k = 0; k < 14; k++) {
      const f = 1800 + rnd() * 4200;
      mixInto(b, tone(0.4, f, f * 0.92, 0.001, 0.05 + rnd() * 0.08), 0.12, 0.03 + rnd() * 0.35);
    }
    return normalize(b, 0.95);
  },
  check() {
    const b = make(1.6);
    const horn = (f: number, g: number) => {
      const t = make(1.5);
      let ph = 0;
      for (let i = 0; i < t.length; i++) {
        const s = i / SR;
        const vib = 1 + 0.008 * Math.sin(2 * Math.PI * 5.5 * s);
        ph += (2 * Math.PI * f * vib) / SR;
        const a = Math.min(1, s / 0.12) * Math.min(1, (1.5 - s) / 0.4);
        t[i] = (((ph / Math.PI) % 2) - 1) * a;
      }
      lowpass(t, 900);
      lowpass(t, 1400);
      mixInto(b, t, g);
    };
    horn(146.8, 1);
    horn(220, 0.6);
    horn(293.6, 0.25);
    return normalize(b, 0.75);
  },
  card() {
    const b = make(1.0);
    const sw = make(0.6);
    for (let i = 0; i < sw.length; i++) sw[i] = noise() * Math.sin((Math.PI * i) / sw.length);
    lowpass(sw, 2200);
    mixInto(b, sw, 0.7);
    [880, 1318, 1760].forEach((f, k) => mixInto(b, tone(0.6, f, f, 0.005, 0.18), 0.25, 0.18 + k * 0.06));
    return normalize(b, 0.6);
  },
  draw() {
    const b = make(0.5);
    const sw = make(0.3);
    for (let i = 0; i < sw.length; i++) sw[i] = noise() * Math.sin((Math.PI * i) / sw.length);
    lowpass(sw, 3500);
    mixInto(b, sw, 0.6);
    mixInto(b, tone(0.3, 660, 990, 0.005, 0.08), 0.3, 0.12);
    return normalize(b, 0.45);
  },
  magic() {
    const b = make(2.0);
    const notes = [523, 659, 784, 1046, 1318, 1568];
    notes.forEach((f, k) => {
      const t = tone(1.4, f, f * 1.01, 0.01, 0.4);
      for (let i = 0; i < t.length; i++) t[i] *= 0.6 + 0.4 * Math.sin((2 * Math.PI * 9 * i) / SR);
      mixInto(b, t, 0.3, k * 0.07);
    });
    mixInto(b, tone(1.8, 110, 220, 0.3, 0.6, 'saw'), 0.08);
    return normalize(b, 0.7);
  },
  fire() {
    const b = make(2.2);
    const roar = noiseBurst(2.2, 0.15, 0.7, 700);
    mixInto(b, roar, 1);
    mixInto(b, tone(1.5, 70, 35, 0.05, 0.5), 0.6);
    for (let k = 0; k < 40; k++) mixInto(b, noiseBurst(0.03, 0.001, 0.006, 6000), 0.4, rnd() * 2.0);
    return normalize(b, 0.9);
  },
  freeze() {
    const b = make(2.0);
    const wind = noiseBurst(2.0, 0.4, 0.8, 1800);
    mixInto(b, wind, 0.5);
    for (let k = 0; k < 22; k++) {
      const f = 2500 + rnd() * 3500;
      mixInto(b, tone(0.5, f, f, 0.001, 0.12), 0.18, rnd() * 1.4);
    }
    mixInto(b, tone(1.6, 1760, 880, 0.01, 0.6), 0.15);
    return normalize(b, 0.7);
  },
  portal() {
    const b = make(1.6);
    const t = tone(1.4, 180, 1400, 0.05, 0.6);
    for (let i = 0; i < t.length; i++) t[i] *= 0.5 + 0.5 * Math.sin((2 * Math.PI * 14 * i) / SR);
    mixInto(b, t, 0.6);
    mixInto(b, noiseBurst(1.2, 0.3, 0.3, 3000), 0.35);
    mixInto(b, tone(0.6, 90, 40, 0.002, 0.2), 0.6, 0.9);
    return normalize(b, 0.75);
  },
  summon() {
    const b = make(2.6);
    [110, 164.8, 220, 277.2].forEach((f) => {
      const t = make(2.4);
      let ph = 0;
      for (let i = 0; i < t.length; i++) {
        const s = i / SR;
        ph += (2 * Math.PI * f) / SR;
        t[i] = (((ph / Math.PI) % 2) - 1) * Math.min(1, s / 0.8) * Math.exp(-Math.max(0, s - 1.2) / 0.5);
      }
      lowpass(t, 700);
      mixInto(b, t, 0.4);
    });
    mixInto(b, tone(1.0, 60, 30, 0.01, 0.4), 0.8, 1.0);
    return normalize(b, 0.8);
  },
  shield() {
    const b = make(1.6);
    [523, 1307, 2093, 2711].forEach((f, k) => mixInto(b, tone(1.5, f, f, 0.002, 0.5 - k * 0.08), 0.35 / (k + 1)));
    mixInto(b, noiseBurst(0.08, 0.001, 0.02, 5000), 0.4);
    return normalize(b, 0.65);
  },
  coin() {
    const b = make(0.5);
    mixInto(b, tone(0.3, 2637, 2637, 0.001, 0.06), 0.5);
    mixInto(b, tone(0.3, 3951, 3951, 0.001, 0.05), 0.3);
    mixInto(b, tone(0.3, 3136, 3136, 0.001, 0.06), 0.4, 0.09);
    return normalize(b, 0.35);
  },
  deny() {
    const b = tone(0.25, 140, 110, 0.005, 0.08, 'square');
    lowpass(b, 800);
    return normalize(b, 0.35);
  },
  vanish() {
    const b = make(1.0);
    const t = tone(0.9, 900, 200, 0.02, 0.3);
    mixInto(b, t, 0.5);
    mixInto(b, noiseBurst(0.9, 0.05, 0.3, 2500), 0.4);
    return normalize(b, 0.5);
  },
  thunder() {
    const b = make(3.5);
    mixInto(b, noiseBurst(3.5, 0.02, 1.0, 260), 1);
    mixInto(b, noiseBurst(0.6, 0.005, 0.15, 900), 0.5);
    return normalize(b, 0.55);
  },
  victory() {
    const b = make(3.5);
    const chord = [261.6, 329.6, 392, 523.2];
    chord.forEach((f, k) => {
      const t = make(3.0);
      let ph = 0;
      for (let i = 0; i < t.length; i++) {
        const s = i / SR;
        ph += (2 * Math.PI * f) / SR;
        t[i] = (((ph / Math.PI) % 2) - 1) * Math.min(1, s / 0.05) * Math.exp(-s / 1.4);
      }
      lowpass(t, 1600);
      mixInto(b, t, 0.35, k * 0.18);
    });
    mixInto(b, tone(2.5, 65.4, 65.4, 0.01, 1.0), 0.5, 0.55);
    return normalize(b, 0.85);
  },
  defeat() {
    const b = make(3.5);
    [220, 207.6, 174.6, 146.8].forEach((f, k) => {
      const t = tone(1.2, f, f * 0.98, 0.05, 0.5, 'saw');
      lowpass(t, 700);
      mixInto(b, t, 0.4, k * 0.55);
    });
    return normalize(b, 0.75);
  },
  ambient() {
    // Seamless 12s loop: wind + distant war drums.
    const len = 12;
    const b = make(len);
    const w = make(len);
    for (let i = 0; i < w.length; i++) w[i] = noise();
    lowpass(w, 380);
    lowpass(w, 500);
    for (let i = 0; i < w.length; i++) {
      const s = i / SR;
      const m = 0.55 + 0.25 * Math.sin((2 * Math.PI * s) / len) + 0.2 * Math.sin((2 * Math.PI * 3 * s) / len + 1);
      b[i] += w[i] * m * 2.2;
    }
    const drum = () => {
      const t = tone(0.9, 75, 42, 0.004, 0.22);
      mixInto(t, noiseBurst(0.3, 0.001, 0.05, 400), 0.4);
      return t;
    };
    const hits = [0.5, 1.25, 2.0, 4.5, 5.25, 6.0, 6.4, 8.5, 9.25, 10.0];
    hits.forEach((h, k) => mixInto(b, drum(), k % 3 === 2 ? 0.25 : 0.38, h));
    // crossfade end into start for a seamless loop
    const fade = Math.floor(SR * 0.5);
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      b[i] = b[i] * a + b[b.length - fade + i] * (1 - a);
    }
    return normalize(b.subarray(0, b.length - fade) as Buf, 0.5);
  },
  realm() {
    // Seamless 14s loop for the open world: wind over grass and a few birds. No drums.
    const len = 14;
    const b = make(len);
    const w = make(len);
    for (let i = 0; i < w.length; i++) w[i] = noise();
    lowpass(w, 620);
    lowpass(w, 900);
    for (let i = 0; i < w.length; i++) {
      const s = i / SR;
      const m = 0.5 + 0.3 * Math.sin((2 * Math.PI * s) / len) + 0.2 * Math.sin((2 * Math.PI * 2 * s) / len + 2);
      b[i] += w[i] * m * 1.6;
    }
    const chirp = (f: number, n: number) => {
      const t = make(0.12 * n + 0.1);
      for (let k = 0; k < n; k++) mixInto(t, tone(0.09, f * (1 + 0.08 * k), f * 1.35, 0.01, 0.03), 0.6, k * 0.12);
      return t;
    };
    const calls: [number, number, number][] = [[1.2, 2900, 3], [3.4, 3600, 2], [5.9, 2500, 4], [8.1, 3300, 2], [9.0, 3900, 3], [11.6, 2700, 3]];
    calls.forEach(([at, f, n]) => mixInto(b, chirp(f, n), 0.1, at));
    const fade = Math.floor(SR * 0.5);
    for (let i = 0; i < fade; i++) {
      const a = i / fade;
      b[i] = b[i] * a + b[b.length - fade + i] * (1 - a);
    }
    return normalize(b.subarray(0, b.length - fade) as Buf, 0.42);
  },
};

export type SoundName = keyof typeof recipes;

/** Which bed of sound plays under the screen: war drums for the board, wind and birds for the realm. */
export type Ambience = 'battle' | 'world' | 'quiet';

const LOOPS = ['ambient', 'realm'];
const howls: Partial<Record<string, Howl>> = {};
let drumsHowl: Howl | null = null;
let realmHowl: Howl | null = null;
let ready = false;
let ambience: Ambience = 'battle';
let muted = false;

function loop(h: Howl | null, to: number, ms: number) {
  // act only on a loaded loop (Howler's pre-load queue would replay stale fades); onload re-applies the wish
  if (!h || h.state() !== 'loaded') return;
  try {
    if (to > 0 && !h.playing()) {
      h.volume(0);
      h.play();
    }
    if (h.playing()) h.fade(h.volume(), to, ms);
  } catch {
    /* audio is never worth a crash */
  }
}

function applyAmbience(ms: number) {
  loop(drumsHowl, ambience === 'battle' ? 0.45 : ambience === 'quiet' ? 0.2 : 0, ms);
  loop(realmHowl, ambience === 'world' ? 0.5 : 0, ms);
}

/** Safe to call on every user gesture: everything is built exactly once, so loops can never stack. */
export function initAudio() {
  if (ready) return;
  ready = true;
  for (const name of Object.keys(recipes)) {
    if (LOOPS.includes(name)) continue;
    try {
      howls[name] = new Howl({ src: [encodeWav(recipes[name]())], format: ['wav'], volume: 0.8 });
    } catch (e) {
      console.warn('sound failed', name, e);
    }
  }
  try {
    const settle = (h: Howl, wanted: () => boolean) => () => {
      if (!wanted() && h.volume() < 0.01) h.pause(); // a silent loop should not keep decoding
    };
    drumsHowl = new Howl({ src: [encodeWav(recipes.ambient())], format: ['wav'], loop: true, volume: 0, onload: () => applyAmbience(4000) });
    drumsHowl.on('fade', settle(drumsHowl, () => ambience !== 'world'));
    realmHowl = new Howl({ src: [encodeWav(recipes.realm())], format: ['wav'], loop: true, volume: 0, onload: () => applyAmbience(4000) });
    realmHowl.on('fade', settle(realmHowl, () => ambience === 'world'));
  } catch (e) {
    console.warn('ambient failed', e);
  }
  Howler.mute(muted);
  applyAmbience(4000);
}

/** Cross-fade the background bed. Before audio is unlocked this only records the wish. */
export function setAmbience(mode: Ambience) {
  if (mode === ambience) return;
  ambience = mode;
  if (ready) applyAmbience(1800);
}

export function play(name: SoundName, volume = 1, rate = 1) {
  if (LOOPS.includes(name)) return;
  const h = howls[name];
  if (!h) return;
  const id = h.play();
  h.volume(0.8 * volume, id);
  if (rate !== 1) h.rate(rate, id);
}

export function setMuted(m: boolean) {
  muted = m;
  Howler.mute(m);
}

/** Test hook: which loops are sounding. */
export function audioStatus() {
  return { ready, ambience, muted, drums: !!drumsHowl?.playing(), realm: !!realmHowl?.playing(), volumes: [drumsHowl?.volume() ?? 0, realmHowl?.volume() ?? 0] };
}
