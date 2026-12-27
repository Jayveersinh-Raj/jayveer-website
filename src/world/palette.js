import { Color, Vector3 } from 'three';
import { clamp, lerp } from './lib.js';

// One mood per chapter. Everything between chapters is blended.
const P = [
  // Before dawn, Gujarat
  { top: '#142750', mid: '#9c5468', hor: '#ffa04d', sun: '#fff0c4', sunDir: [0.3, 0.1, -1], sunI: 1, disc: 1, neb: 0, hemiS: '#ffc9a0', hemiG: '#4a3550', hemiI: 1.7, dir: '#ffb070', dirI: 1.9, near: 50, far: 250, stars: 0.45, deep: '#1c3a63', shine: '#ffb56b' },
  // Kite morning
  { top: '#1b6a9a', mid: '#69abb4', hor: '#ffcb80', sun: '#fffbe6', sunDir: [0.2, 0.24, -1], sunI: 1, disc: 1.1, neb: 0, hemiS: '#ffe9c4', hemiG: '#8a5a3a', hemiI: 2.1, dir: '#ffdca0', dirI: 2.4, near: 70, far: 290, stars: 0, deep: '#14708f', shine: '#ffe9b8' },
  // Innopolis, blue hour
  { top: '#081833', mid: '#1f4d74', hor: '#93c4d4', sun: '#f2fbff', sunDir: [0.12, 0.5, -1], sunI: 0.85, disc: 0.42, neb: 0, hemiS: '#a8d2ee', hemiG: '#4a6488', hemiI: 1.9, dir: '#e6f3ff', dirI: 1.3, near: 40, far: 235, stars: 0.8, deep: '#4f8fb0', shine: '#e8fbff' },
  // Canyon of voices, last light
  { top: '#170c1c', mid: '#5b1f30', hor: '#d8633a', sun: '#ffd28a', sunDir: [0, 0.03, -1], sunI: 0.95, disc: 0.9, neb: 0, hemiS: '#ffa07a', hemiG: '#4a1c30', hemiI: 1.7, dir: '#ff9a5c', dirI: 1.7, near: 45, far: 215, stars: 0.5, deep: '#3c1626', shine: '#ff9d5a' },
  // Forest of models, night
  { top: '#031116', mid: '#0a3034', hor: '#23705f', sun: '#e4fff2', sunDir: [0.3, 0.46, -1], sunI: 0.7, disc: 0.5, neb: 0, hemiS: '#6fd0b0', hemiG: '#0c2a2c', hemiI: 1.35, dir: '#a8ffe0', dirI: 0.7, near: 26, far: 170, stars: 0.75, deep: '#06272c', shine: '#6fe8c0' },
  // Akash Ganga
  { top: '#020309', mid: '#050a1b', hor: '#101c3a', sun: '#ffe6b8', sunDir: [0.5, 0.6, -1], sunI: 0.1, disc: 0, neb: 1, hemiS: '#8fa8d8', hemiG: '#1a1c34', hemiI: 1.4, dir: '#ffe2b0', dirI: 1.6, near: 160, far: 640, stars: 1, deep: '#0a1430', shine: '#ffe0a0' },
  // Night sky, for the constellations
  { top: '#030617', mid: '#081230', hor: '#17335a', sun: '#dfe9ff', sunDir: [0.5, 0.6, -1], sunI: 0.05, disc: 0, neb: 0.5, hemiS: '#8fa8d8', hemiG: '#1a1c34', hemiI: 1.3, dir: '#cfe0ff', dirI: 1.3, near: 160, far: 640, stars: 0.8, deep: '#0a1430', shine: '#ffe0a0' },
  // Sunrise at the banyan
  { top: '#2f83ad', mid: '#93c9c8', hor: '#ffd79a', sun: '#fffdf0', sunDir: [0.14, 0.2, -1], sunI: 1, disc: 1.15, neb: 0, hemiS: '#fff0d4', hemiG: '#7a6a50', hemiI: 2.2, dir: '#ffe0a8', dirI: 2.3, near: 130, far: 620, stars: 0, deep: '#2a86a0', shine: '#fff0c0' },
];
const COL = ['top', 'mid', 'hor', 'sun', 'hemiS', 'hemiG', 'dir', 'deep', 'shine'];
const NUM = ['sunI', 'disc', 'neb', 'hemiI', 'dirI', 'near', 'far', 'stars'];
for (const p of P) {
  for (const c of COL) p[c] = new Color(p[c]);
  p.sunDir = new Vector3(...p.sunDir).normalize();
}

const out = { sunDir: new Vector3() };
for (const c of COL) out[c] = new Color();

// Hold each mood through the middle of its chapter, then blend across the seam.
export function mood(t) {
  const x = clamp(t - 0.5, 0, P.length - 1), i = Math.min(Math.floor(x), P.length - 2);
  let k = clamp((x - i - 0.24) / 0.52);
  k = k * k * (3 - 2 * k);
  const a = P[i], b = P[i + 1];
  for (const c of COL) out[c].lerpColors(a[c], b[c], k);
  for (const c of NUM) out[c] = lerp(a[c], b[c], k);
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, k).normalize();
  return out;
}
