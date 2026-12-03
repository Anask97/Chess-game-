/**
 * Wordless army sounds, synthesised at runtime (no audio files).
 * A "voice" is a jittery glottal sawtooth pushed through vowel formants; an
 * army is a dozen or more of them, detuned and scattered in time.
 */
import { Howl } from 'howler';

const SR = 22050;
type Buf = Float32Array;

let seed = 987654321;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const rr = (a: number, b: number) => a + rnd() * (b - a);
const make = (seconds: number): Buf => new Float32Array(Math.floor(SR * seconds));

function mixInto(dst: Buf, src: Buf, gain = 1, offset = 0) {
  const o = Math.max(0, Math.floor(offset * SR));
  const n = Math.min(src.length, dst.length - o);
  for (let i = 0; i < n; i++) dst[i + o] += src[i] * gain;
}

function normalize(b: Buf, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
  if (m > 0) for (let i = 0; i < b.length; i++) b[i] = (b[i] / m) * peak;
  return b;
}

function lowpass(b: Buf, cutoff: number) {
  const dt = 1 / SR;
  const alpha = dt / (1 / (2 * Math.PI * cutoff) + dt);
  let y = 0;
  for (let i = 0; i < b.length; i++) {
    y += alpha * (b[i] - y);
    b[i] = y;
  }
  return b;
}

function highpass(b: Buf, cutoff: number) {
  const dt = 1 / SR;
  const rc = 1 / (2 * Math.PI * cutoff);
  const alpha = rc / (rc + dt);
  let y = 0;
  let px = 0;
  for (let i = 0; i < b.length; i++) {
    y = alpha * (y + b[i] - px);
    px = b[i];
    b[i] = y;
  }
  return b;
}

/** Constant-peak band-pass biquad; adds the filtered signal into `out`. */
function bandInto(out: Buf, src: Buf, freq: number, q: number, gain: number) {
  const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR;
  const alpha = Math.sin(w) / (2 * q);
  const b0 = alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w);
  const a2 = 1 - alpha;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    const y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    out[i] += y * gain;
  }
}

type Vowel = [number, number, number];
const V: Record<string, Vowel> = {
  a: [730, 1090, 2440],
  u: [320, 870, 2250],
  o: [520, 880, 2400],
  uh: [620, 1190, 2390],
  e: [530, 1840, 2480],
  ae: [660, 1720, 2410],
  ee: [300, 2200, 2900],
};

interface Syl {
  vowel: Vowel;
  /** Second vowel to glide into (diphthong) */
  to?: Vowel;
  dur: number;
  f0: number;
  f1: number;
  attack: number;
  release: number;
  breath?: number;
  rough?: number;
}

/** One human-ish voiced syllable. */
function syllable(s: Syl): Buf {
  const n = Math.floor(SR * s.dur);
  const src = new Float32Array(n);
  let ph = rnd() * 6.28;
  let drift = 0;
  const vibF = rr(4.5, 6.5);
  const rough = s.rough ?? 0.15;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const sec = i / SR;
    drift += (rnd() - 0.5) * 0.004;
    drift *= 0.999;
    const f = s.f0 * Math.pow(s.f1 / s.f0, t) * (1 + 0.012 * Math.sin(6.283 * vibF * sec) + drift);
    ph += (6.283 * f) / SR;
    const saw = ((ph / Math.PI) % 2) - 1;
    // glottal-ish pulse: saw with a soft squared edge plus breath noise and growl
    let x = saw * 0.7 + saw * saw * saw * 0.3;
    x *= 1 + rough * Math.sin(ph * 0.5 + 1.3);
    x += (rnd() * 2 - 1) * (s.breath ?? 0.12);
    const a = Math.min(1, sec / s.attack) * Math.min(1, (s.dur - sec) / s.release);
    src[i] = x * a;
  }
  const out = new Float32Array(n);
  if (s.to) {
    // crude diphthong: crossfade two formant sets
    const a = new Float32Array(n);
    const b = new Float32Array(n);
    bandInto(a, src, s.vowel[0], 7, 1);
    bandInto(a, src, s.vowel[1], 9, 0.6);
    bandInto(a, src, s.vowel[2], 10, 0.22);
    bandInto(b, src, s.to[0], 7, 1);
    bandInto(b, src, s.to[1], 9, 0.6);
    bandInto(b, src, s.to[2], 10, 0.22);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      out[i] = a[i] * (1 - k) + b[i] * k;
    }
  } else {
    bandInto(out, src, s.vowel[0], 7, 1);
    bandInto(out, src, s.vowel[1], 9, 0.6);
    bandInto(out, src, s.vowel[2], 10, 0.22);
  }
  for (let i = 0; i < n; i++) out[i] += src[i] * 0.05;
  return out;
}

function noise(seconds: number, shape: (t: number) => number, lo: number, hi: number): Buf {
  const b = make(seconds);
  for (let i = 0; i < b.length; i++) b[i] = (rnd() * 2 - 1) * shape(i / b.length);
  lowpass(b, hi);
  highpass(b, lo);
  return b;
}

/** Consonant puff ("H", "R") in front of a shout. */
function puff(dur: number, hi = 2600): Buf {
  return noise(dur, (t) => Math.sin(Math.PI * t), 500, hi);
}

function thud(f = 70, len = 0.4): Buf {
  const b = make(len);
  let ph = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    ph += (6.283 * f * Math.exp(-t * 9)) / SR + (6.283 * 30) / SR;
    b[i] = Math.sin(ph) * Math.exp(-t * 14) + (rnd() * 2 - 1) * Math.exp(-t * 60) * 0.5;
  }
  return lowpass(b, 900);
}

function clang(f: number): Buf {
  const b = make(0.5);
  const parts = [1, 2.76, 5.4, 8.93];
  const phs = [0, 0, 0, 0];
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      phs[k] += (6.283 * f * parts[k]) / SR;
      s += (Math.sin(phs[k]) * Math.exp(-t * (8 + k * 6))) / (k + 1);
    }
    b[i] = s + (rnd() * 2 - 1) * Math.exp(-t * 120) * 0.8;
  }
  return b;
}

/** Brassy horn note: saw whose filter opens with the swell. */
function hornNote(f: number, len: number, swell = 0.5): Buf {
  const b = make(len);
  let ph = 0;
  let y = 0;
  let y2 = 0;
  for (let i = 0; i < b.length; i++) {
    const t = i / SR;
    const a = Math.min(1, Math.pow(t / swell, 1.5)) * Math.min(1, (len - t) / 0.45);
    const bend = t < 0.12 ? 0.94 + 0.5 * t : 1;
    ph += (6.283 * f * bend * (1 + 0.006 * Math.sin(6.283 * 5.2 * t))) / SR;
    const saw = ((ph / Math.PI) % 2) - 1;
    const cutoff = 250 + a * a * 2100;
    const alpha = 1 / (1 + SR / (6.283 * cutoff));
    y += alpha * (saw - y);
    y2 += alpha * (y - y2);
    b[i] = (y2 + (rnd() * 2 - 1) * 0.015 * a) * a;
  }
  return b;
}

// ---------------------------------------------------------------- recipes

const recipes = {
  /** Many throats: "HUH! ... HOO-RAH!" */
  warcry(): Buf {
    const b = make(2.6);
    const N = 18;
    for (let v = 0; v < N; v++) {
      const base = rr(95, 165) * (v % 6 === 0 ? 1.5 : 1);
      const off = rr(0, 0.07);
      const g = rr(0.6, 1);
      // HUH!
      mixInto(b, puff(0.07), 0.25 * g, 0.02 + off);
      mixInto(b, syllable({ vowel: V.uh, dur: rr(0.2, 0.28), f0: base * 1.15, f1: base * 0.85, attack: 0.012, release: 0.1, rough: 0.35 }), g, 0.05 + off);
      // HOO-
      const o2 = 0.62 + rr(0, 0.09);
      mixInto(b, puff(0.06), 0.2 * g, o2 - 0.03);
      mixInto(b, syllable({ vowel: V.u, dur: rr(0.26, 0.34), f0: base, f1: base * 1.1, attack: 0.03, release: 0.08, rough: 0.2 }), g * 0.9, o2);
      // -RAH!
      const o3 = o2 + 0.3 + rr(0, 0.05);
      mixInto(b, syllable({ vowel: V.uh, to: V.a, dur: rr(0.75, 1.15), f0: base * 1.3, f1: base * 0.9, attack: 0.03, release: rr(0.3, 0.5), rough: 0.35, breath: 0.2 }), g * 1.1, o3);
    }
    mixInto(b, noise(2.6, (t) => (t > 0.3 ? Math.sin(Math.PI * (t - 0.3) / 0.7) : 0), 300, 2400), 0.35);
    mixInto(b, thud(60, 0.5), 2.2, 0.04);
    mixInto(b, thud(55, 0.5), 2.2, 0.92);
    return normalize(b, 0.9);
  },

  /** Rising roar of a happy host. */
  cheer(): Buf {
    const len = 2.8;
    const b = make(len);
    for (let v = 0; v < 20; v++) {
      const base = rr(120, 240) * (v % 4 === 0 ? 1.5 : 1);
      const off = rr(0, 0.5);
      const dur = rr(0.9, 1.9);
      const vow = v % 3 === 0 ? V.e : V.a;
      mixInto(b, syllable({ vowel: vow, to: v % 2 ? V.ae : V.a, dur, f0: base, f1: base * rr(1.15, 1.5), attack: 0.12, release: dur * 0.5, breath: 0.25, rough: 0.2 }), rr(0.5, 1), off);
      if (v % 5 === 0) mixInto(b, syllable({ vowel: V.ee, dur: 0.5, f0: base * 2, f1: base * 2.6, attack: 0.05, release: 0.3, breath: 0.2 }), 0.35, off + rr(0.6, 1.2));
    }
    const roar = noise(len, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7) * (0.75 + 0.25 * Math.sin(t * 40)), 400, 3200);
    mixInto(b, roar, 0.9);
    for (let k = 0; k < 5; k++) mixInto(b, clang(rr(900, 1500)), 0.12, rr(0.2, 1.6));
    return normalize(b, 0.85);
  },

  /** Dismay: a falling "ohhh". */
  groan(): Buf {
    const b = make(2.0);
    for (let v = 0; v < 14; v++) {
      const base = rr(110, 190);
      const dur = rr(0.9, 1.5);
      mixInto(b, syllable({ vowel: V.o, to: V.u, dur, f0: base * 1.12, f1: base * 0.72, attack: 0.1, release: dur * 0.6, breath: 0.22, rough: 0.12 }), rr(0.5, 1), rr(0, 0.28));
    }
    mixInto(b, noise(2.0, (t) => Math.sin(Math.PI * t) * (1 - t), 200, 1200), 0.5);
    return normalize(lowpass(b, 2600), 0.7);
  },

  /** Harsh laughter and booing from the horde. */
  jeer(): Buf {
    const b = make(2.4);
    for (let v = 0; v < 13; v++) {
      const base = rr(70, 120);
      let t = rr(0, 0.3);
      const n = 3 + Math.floor(rnd() * 3);
      const gap = rr(0.17, 0.24);
      for (let k = 0; k < n; k++) {
        mixInto(b, puff(0.05, 1800), 0.25, t - 0.03);
        mixInto(b, syllable({ vowel: V.ae, dur: gap * 0.75, f0: base * (1.25 - k * 0.06), f1: base * (0.95 - k * 0.05), attack: 0.015, release: 0.07, rough: 0.6, breath: 0.25 }), rr(0.5, 1), t);
        t += gap;
      }
    }
    for (let v = 0; v < 6; v++) {
      const base = rr(75, 110);
      mixInto(b, syllable({ vowel: V.u, dur: rr(1.2, 1.7), f0: base * 1.1, f1: base * 0.8, attack: 0.15, release: 0.6, rough: 0.5 }), 0.6, rr(0.3, 0.6));
    }
    return normalize(lowpass(b, 2200), 0.75);
  },

  /** A column on the march: scattered boots in step. */
  march(): Buf {
    const b = make(2.6);
    for (let step = 0; step < 6; step++) {
      const t0 = 0.08 + step * 0.4;
      for (let k = 0; k < 14; k++) mixInto(b, thud(rr(55, 95), 0.3), rr(0.4, 1), t0 + rr(0, 0.05));
      for (let k = 0; k < 4; k++) mixInto(b, clang(rr(1400, 2600)), 0.03, t0 + rr(0, 0.08));
      mixInto(b, noise(0.12, (t) => 1 - t, 800, 4000), 0.25, t0);
    }
    const fade = make(2.6);
    for (let i = 0; i < fade.length; i++) fade[i] = b[i] * Math.min(1, (2.6 - i / SR) / 0.8);
    return normalize(fade, 0.8);
  },

  /** War horn: two brazen notes swelling a fifth apart. */
  horn(): Buf {
    const b = make(3.0);
    mixInto(b, hornNote(98, 2.9, 0.7), 1);
    mixInto(b, hornNote(98.6, 2.9, 0.8), 0.7);
    mixInto(b, hornNote(147, 2.2, 0.6), 0.75, 0.7);
    mixInto(b, hornNote(196, 2.0, 0.5), 0.3, 0.9);
    // slapback from the hills
    const echo = make(3.0);
    mixInto(echo, b, 0.22, 0.31);
    lowpass(echo, 700);
    mixInto(b, echo, 1);
    return normalize(b, 0.8);
  },

  /** Spears beaten on shields, three times, then a bark. */
  shields(): Buf {
    const b = make(2.0);
    for (let beat = 0; beat < 4; beat++) {
      const t0 = 0.05 + beat * 0.36;
      for (let k = 0; k < 14; k++) {
        const o = t0 + rr(0, 0.045);
        mixInto(b, thud(rr(120, 190), 0.18), rr(0.4, 0.9), o);
        mixInto(b, clang(rr(500, 950)), rr(0.05, 0.14), o);
      }
    }
    for (let v = 0; v < 12; v++) {
      const base = rr(100, 160);
      mixInto(b, puff(0.06), 0.2, 1.42 + rr(0, 0.05));
      mixInto(b, syllable({ vowel: V.uh, dur: rr(0.22, 0.3), f0: base * 1.2, f1: base * 0.85, attack: 0.012, release: 0.12, rough: 0.35 }), rr(0.5, 0.9), 1.45 + rr(0, 0.06));
    }
    return normalize(b, 0.8);
  },

  /** Steel on steel: a flurry of blows. */
  clash(): Buf {
    const b = make(1.0);
    for (let k = 0; k < 6; k++) mixInto(b, clang(rr(700, 1900)), rr(0.4, 1), k === 0 ? 0 : rr(0.03, 0.4));
    mixInto(b, noise(0.25, (t) => 1 - t, 1500, 6000), 0.4);
    return normalize(b, 0.6);
  },

  /** Cavalry at the gallop. */
  hooves(): Buf {
    const b = make(1.5);
    for (let g = 0; g < 4; g++) {
      const t0 = 0.03 + g * 0.34;
      [0, 0.07, 0.14, 0.2].forEach((o, k) => {
        mixInto(b, thud(rr(90, 130), 0.14), k === 3 ? 1 : 0.7, t0 + o);
        mixInto(b, noise(0.03, (t) => 1 - t, 1200, 5000), 0.3, t0 + o);
      });
    }
    return normalize(b, 0.6);
  },
} satisfies Record<string, () => Buf>;

export type CrowdSound = keyof typeof recipes;
export const CROWD_SOUNDS = Object.keys(recipes) as CrowdSound[];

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

const howls: Partial<Record<CrowdSound, Howl | null>> = {};

function build(kind: CrowdSound): Howl | null {
  if (kind in howls) return howls[kind] ?? null;
  let h: Howl | null = null;
  try {
    h = new Howl({ src: [encodeWav(recipes[kind]())], format: ['wav'], volume: 0.7 });
  } catch (e) {
    console.warn('crowd sound failed', kind, e);
  }
  howls[kind] = h;
  return h;
}

let warming = false;
/** Synthesise everything in the background, one sound per idle slice, so the first shout is instant. */
export function warmCrowd() {
  if (warming) return;
  warming = true;
  const todo = CROWD_SOUNDS.filter((k) => !(k in howls));
  const step = () => {
    const k = todo.shift();
    if (!k) return;
    build(k);
    setTimeout(step, 60);
  };
  setTimeout(step, 200);
}

/** Raw synthesised samples, for tests. */
export function crowdSamples(kind: CrowdSound): Float32Array {
  return recipes[kind]();
}

export function playCrowd(kind: CrowdSound, volume = 1) {
  try {
    const h = build(kind);
    if (!h) return;
    const id = h.play();
    h.volume(Math.max(0, Math.min(1, 0.7 * volume)), id);
    h.rate(0.94 + Math.random() * 0.12, id);
  } catch {
    /* audio is a luxury; never break the battle for it */
  }
}
