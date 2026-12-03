/** Procedurally generated canvas textures (no image downloads needed). */
import * as THREE from 'three';

function makeNoise(seed: number) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  let s = seed;
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad = (h: number, x: number, y: number) => {
    const u = h & 1 ? x : -x;
    const v = h & 2 ? y : -y;
    return u + v;
  };
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x: number, y: number) => {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const a = perm[X] + Y;
    const b = perm[X + 1] + Y;
    const l1 = grad(perm[a], x, y) + u * (grad(perm[b], x - 1, y) - grad(perm[a], x, y));
    const l2 = grad(perm[a + 1], x, y - 1) + u * (grad(perm[b + 1], x - 1, y - 1) - grad(perm[a + 1], x, y - 1));
    return l1 + v * (l2 - l1);
  };
}

function fbm(n: (x: number, y: number) => number, x: number, y: number, oct = 4) {
  let a = 0.5;
  let f = 1;
  let sum = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * n(x * f, y * f);
    a *= 0.5;
    f *= 2;
  }
  return sum;
}

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function toTexture(c: HTMLCanvasElement, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const cache = new Map<string, THREE.Texture>();
function cached(key: string, fn: () => THREE.Texture) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key)!;
}

type RGB = [number, number, number];

function marble(size: number, seed: number, base: RGB, vein: RGB, veinStrength: number, scale: number) {
  const c = canvas(size);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const n = makeNoise(seed);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * scale;
      const ny = (y / size) * scale;
      const t = fbm(n, nx, ny, 5);
      const v = Math.abs(Math.sin((nx + ny * 0.6) * 3 + t * 6));
      const veinAmt = Math.pow(1 - v, 8) * veinStrength;
      const cloud = 0.88 + fbm(n, nx * 2 + 9, ny * 2 + 3, 3) * 0.25;
      const i = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, (base[k] * cloud) * (1 - veinAmt) + vein[k] * veinAmt));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export const lightMarble = () =>
  cached('lm', () => toTexture(marble(256, 11, [222, 208, 182], [120, 104, 90], 0.85, 3)));
export const darkMarble = () =>
  cached('dm', () => toTexture(marble(256, 29, [46, 34, 38], [150, 52, 46], 0.8, 3)));

export const stoneTex = () =>
  cached('stone', () => {
    const size = 512;
    const c = canvas(size);
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const n = makeNoise(77);
    const tiles = 8;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tx = (x / size) * tiles;
        const ty = (y / size) * tiles;
        const row = Math.floor(ty);
        const ox = tx + (row % 2) * 0.5;
        const fx = ox - Math.floor(ox);
        const fy = ty - row;
        const edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const grout = edge < 0.035 ? 0.45 : edge < 0.07 ? 0.75 : 1;
        const tileTint = 0.85 + 0.15 * n(Math.floor(ox) * 3.1, row * 7.7);
        const grain = 0.8 + fbm(n, tx * 3, ty * 3, 4) * 0.35;
        const v = 92 * grout * tileTint * grain;
        const i = (y * size + x) * 4;
        img.data[i] = v * 1.02;
        img.data[i + 1] = v * 0.95;
        img.data[i + 2] = v * 0.92;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c, 1);
  });

export const groundTex = () =>
  cached('ground', () => {
    const size = 512;
    const c = canvas(size);
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const n = makeNoise(5);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (x / size) * 8;
        const ny = (y / size) * 8;
        const t = fbm(n, nx, ny, 6);
        const cracks = Math.pow(1 - Math.abs(n(nx * 1.5 + 4, ny * 1.5)), 14);
        const v = 34 + t * 30 - cracks * 18;
        const i = (y * size + x) * 4;
        img.data[i] = v * 1.05;
        img.data[i + 1] = v * 0.9;
        img.data[i + 2] = v * 0.85;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c, 24);
  });

/** Soft radial dot for particles. */
export const softDot = () =>
  cached('dot', () => {
    const c = canvas(64);
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    return t;
  });

/** Square highlight: glowing rounded border + soft fill. */
export const glowSquare = () =>
  cached('glowsq', () => {
    const s = 128;
    const c = canvas(s);
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.1, s / 2, s / 2, s * 0.72);
    g.addColorStop(0, 'rgba(255,255,255,0.28)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0.1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 7;
    ctx.shadowColor = 'white';
    ctx.shadowBlur = 12;
    const r = 18;
    const m = 10;
    ctx.beginPath();
    ctx.roundRect(m, m, s - 2 * m, s - 2 * m, r);
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  });

export const dotMarker = () =>
  cached('dotmark', () => {
    const s = 128;
    const c = canvas(s);
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,1)');
    g.addColorStop(0.36, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(60,30,0,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.29, 0, Math.PI * 2);
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  });

/** Arcane rune circle used by summons and portals. */
export const runeCircle = () =>
  cached('rune', () => {
    const s = 512;
    const c = canvas(s);
    const ctx = c.getContext('2d')!;
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = 'white';
    ctx.fillStyle = 'white';
    ctx.shadowColor = 'white';
    ctx.shadowBlur = 16;
    const ring = (r: number, w: number) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    ring(240, 6);
    ring(222, 2);
    ring(150, 4);
    ring(138, 2);
    // runes between rings
    ctx.font = 'bold 30px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const glyphs = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillText(glyphs[i % glyphs.length], 0, -186);
      ctx.restore();
    }
    // star
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * 138;
      const y = Math.sin(a) * 138;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return new THREE.CanvasTexture(c);
  });

export function labelTex(text: string) {
  return cached('lbl' + text, () => {
    const c = canvas(64);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = 'rgba(232, 196, 120, 0.95)';
    ctx.font = '600 40px Cinzel, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText(text, 32, 34);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export function bannerTex(side: 'w' | 'b') {
  return cached('banner' + side, () => {
    const w = 256;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    const base = side === 'w' ? ['#7a1414', '#4a0a0a'] : ['#16161c', '#060608'];
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, base[0]);
    g.addColorStop(1, base[1]);
    ctx.fillStyle = g;
    // swallowtail banner
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(w / 2, h - 70);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    const trim = side === 'w' ? '#e6b84a' : '#b0202a';
    ctx.strokeStyle = trim;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, w - 44, 160);
    ctx.save();
    ctx.translate(w / 2, 230);
    ctx.fillStyle = trim;
    ctx.strokeStyle = trim;
    ctx.shadowColor = trim;
    ctx.shadowBlur = 10;
    if (side === 'w') {
      // radiant sun
      for (let i = 0; i < 16; i++) {
        ctx.save();
        ctx.rotate((i / 16) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(-8, -46);
        ctx.lineTo(0, i % 2 ? -78 : -95);
        ctx.lineTo(8, -46);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a1414';
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trim;
      ctx.font = 'bold 40px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♔', 0, 3);
    } else {
      // burning eye within thorns
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 80, 40, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 10; i++) {
        ctx.save();
        ctx.rotate((i / 10) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(-5, -60);
        ctx.lineTo(0, -100);
        ctx.lineTo(5, -60);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}
