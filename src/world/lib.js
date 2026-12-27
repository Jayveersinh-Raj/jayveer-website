import {
  BufferAttribute, Color, CylinderGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

// The whole world is grown from one number, so everybody sees the same valley.
export function rng(seed = 42) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash(xi, yi), hash(xi + 1, yi), fx),
    lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), fx),
    fy,
  );
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

// Uniforms shared by every custom shader.
export const U = {
  uTime: { value: 0 },
  uH: { value: 400 },
  uFogColor: { value: new Color() },
  uFogNear: { value: 60 },
  uFogFar: { value: 240 },
};

export const FOG_GLSL = /* glsl */`
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
float fogAmt(float d){ return smoothstep(uFogNear, uFogFar, d); }
`;
export const NOISE_GLSL = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
`;

// One lit material for the whole world keeps shader compiles and state changes low.
export const LIT = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

const tmpC = new Color();
export function paint(geo, color, vary = 0, rand = Math.random) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    tmpC.set(color);
    if (vary) tmpC.offsetHSL((rand() - 0.5) * vary * 0.25, 0, (rand() - 0.5) * vary);
    for (let k = 0; k < 3; k++) tmpC.toArray(arr, (i + k) * 3);
  }
  g.setAttribute('color', new BufferAttribute(arr, 3));
  g.computeVertexNormals();
  return g;
}
export const merge = (list) => mergeGeometries(list, false);

const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);
// A tapered branch from a to b.
export function limb(a, b, r0, r1, color, rand, sides = 6) {
  const d = b.clone().sub(a), len = d.length();
  const c = new CylinderGeometry(r1, r0, len * 1.05, sides).translate(0, len / 2, 0);
  c.applyMatrix4(new Matrix4().compose(a, new Quaternion().setFromUnitVectors(UP, d.normalize()), ONE));
  return paint(c, color, 0.07, rand);
}

const dummy = new Object3D();
export function scatter(geo, count, place, material = LIT) {
  const mesh = new InstancedMesh(geo, material, count);
  let n = 0;
  for (let i = 0; i < count; i++) {
    dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    const tint = place(dummy, i);
    if (tint === false) continue;
    dummy.updateMatrix();
    mesh.setMatrixAt(n, dummy.matrix);
    if (tint) mesh.setColorAt(n, tmpC.set(tint));
    n++;
  }
  mesh.count = n;
  mesh.computeBoundingSphere();
  return mesh;
}

// Monotone cubic through keyframes [t, a, b, c...]: eases without overshooting.
export function track(keys) {
  const n = keys.length, m = keys[0].length - 1;
  const tan = keys.map(() => new Array(m).fill(0));
  for (let c = 0; c < m; c++) {
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][c + 1] - keys[i][c + 1]) / (keys[i + 1][0] - keys[i][0]));
    for (let i = 0; i < n; i++) {
      if (i === 0) tan[i][c] = d[0];
      else if (i === n - 1) tan[i][c] = d[n - 2];
      else tan[i][c] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
    }
  }
  const out = new Array(m);
  return (tRaw) => {
    const t = clamp(tRaw, keys[0][0], keys[n - 1][0]);
    let i = 0;
    while (i < n - 2 && t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], k = (t - keys[i][0]) / h, k2 = k * k, k3 = k2 * k;
    for (let c = 0; c < m; c++) {
      out[c] = (2 * k3 - 3 * k2 + 1) * keys[i][c + 1] + (k3 - 2 * k2 + k) * h * tan[i][c]
        + (-2 * k3 + 3 * k2) * keys[i + 1][c + 1] + (k3 - k2) * h * tan[i + 1][c];
    }
    return out;
  };
}
