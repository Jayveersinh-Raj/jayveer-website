import { Vector3 } from 'three';
import { fbm, noise, smooth, lerp } from './lib.js';

// Distance along the river is "s"; the world runs toward -z.
export const GATE = 622;
export const TREE_S = (i) => 728 + i * 30;
export const EDGE = 925;
export const LIFT = [905, 1190];
export const SKY_Y = 200;
export const ORBITAL_S = 1128;
export const ISLAND_S = 1332;

export const riverX = (s) => (1 - smooth(900, 1060, s)) * (15 * Math.sin(s * 0.0175) + 8 * Math.sin(s * 0.041 + 1.3));
export const liftY = (s) => SKY_Y * smooth(LIFT[0], LIFT[1], s);
export const pathPoint = (s, out = new Vector3()) => out.set(riverX(s), liftY(s), -s);

// The same curve for shaders. Keep in step with the two functions above.
export const PATH_GLSL = /* glsl */`
float riverX(float s){ return (1. - smoothstep(900., 1060., s)) * (15. * sin(s * .0175) + 8. * sin(s * .041 + 1.3)); }
float liftY(float s){ return ${SKY_Y.toFixed(1)} * smoothstep(${LIFT[0].toFixed(1)}, ${LIFT[1].toFixed(1)}, s); }
`;

// How much each land owns a given stretch of river: [gujarat, innopolis, voices, forest]
export function zones(s) {
  const a = smooth(268, 306, s), b = smooth(486, 520, s), c = smooth(676, 712, s);
  return [1 - a, a * (1 - b), b * (1 - c), c];
}

export const riverHalf = (s) => 8.2 + 1.4 * Math.sin(s * 0.05);

export function groundY(x, s) {
  const d = Math.abs(x - riverX(s)), w = riverHalf(s);
  const [g, i, v, f] = zones(s);
  const bank = smooth(w - 2, w + 5, d);
  const far = smooth(w + 6, 105, d);
  const n = fbm(x * 0.021 + 40, s * 0.021);
  let h = -2.4 + bank * (2.7 + noise(x * 0.12, s * 0.12) * 0.9);
  h += far * (g * (2 + n * 26) + i * (4 + n * 36) + f * (4 + n * 30));
  if (v > 0) {
    const wall = smooth(w + 5, w + 20, d + n * 14 - 7);
    const raw = wall * (30 + n * 34 + noise(x * 0.055, s * 0.055) * 20) + far * 12;
    h += v * lerp(raw, Math.round(raw / 6.5) * 6.5, 0.72);
  }
  h -= 150 * smooth(EDGE - 14, EDGE + 26, s + (n - 0.5) * 26);
  return h;
}
