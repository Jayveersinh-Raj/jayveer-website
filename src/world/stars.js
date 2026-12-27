import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, LineSegments, Points, ShaderMaterial, Vector3,
} from 'three';
import { U, clamp, damp, rng, smooth } from './lib.js';
import { GLOW_FRAG } from './lands.js';

const MAX = 24, DEPTH = 40;

// Where each star of a constellation sits, in pixels. On wide screens every star gets a
// row of its own, so labels can never collide; on phones they fill the sky above the text.
function layout(count, seed, W, H, wide) {
  const r = rng(700 + seed * 31), out = [];
  const x0 = wide ? Math.max(W * 0.46, 520) : W * 0.12, x1 = wide ? Math.max(x0 + 60, W - 330) : W * 0.88;
  const short = H < 660, y0 = wide ? (short ? 78 : 112) : 84, y1 = wide ? H - (short ? 28 : 64) : H * 0.4, row = (y1 - y0) / Math.max(1, count - 1);
  let side = r() < 0.5;
  for (let i = 0; i < count; i++) {
    const q = side ? r() * 0.4 : 0.55 + r() * 0.45;
    if (r() < 0.82) side = !side;
    out.push([x0 + (x1 - x0) * q, y0 + row * i + (r() - 0.5) * row * (wide ? (row > 32 ? 0.24 : 0) : 0.9)]);
  }
  return out;
}

// Join the stars by the shortest set of lines that reaches them all, plus one to close a shape.
function join(p) {
  const n = p.length, inTree = [0], left = p.map((_, i) => i).slice(1), edges = [];
  const d = (a, b) => Math.hypot(p[a][0] - p[b][0], (p[a][1] - p[b][1]) * 1.25);
  while (left.length) {
    let best = [Infinity];
    for (const a of inTree) for (const b of left) { const k = d(a, b); if (k < best[0]) best = [k, a, b]; }
    edges.push([best[1], best[2]]);
    inTree.push(best[2]);
    left.splice(left.indexOf(best[2]), 1);
  }
  if (n > 5) {
    let best = [Infinity];
    for (let a = 0; a < n; a++) for (let b = a + 2; b < n; b++) {
      if (edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
      const k = d(a, b);
      if (k < best[0]) best = [k, a, b];
    }
    if (best[1] !== undefined) edges.push([best[1], best[2]]);
  }
  return edges;
}

export function makeStars(counts) {
  const g = new Group(), r = rng(88);
  const at = Array.from({ length: MAX }, () => new Vector3((r() - 0.5) * 70, (r() - 0.5) * 40, -DEPTH));
  const to = at.map((v) => v.clone()), size = new Float32Array(MAX), want = new Float32Array(MAX), depth = at.map(() => DEPTH + (r() - 0.5) * 9);

  const pos = new Float32Array(MAX * 3), pg = new BufferGeometry();
  pg.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
  pg.setAttribute('size', new BufferAttribute(size, 1).setUsage(DynamicDrawUsage));
  const k = { value: 0 }, link = { value: 0 };
  const points = new Points(pg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH, k }, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute float size; uniform float uTime, uH, k; varying vec3 vC; varying float vA;
      void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m;
        float tw = .86 + .14 * sin(uTime * 2.2 + float(gl_VertexID) * 2.7);
        gl_PointSize = size * tw * 3.1 * uH / max(-m.z, 1.); vC = mix(vec3(1., .7, .3), vec3(1., .93, .78), fract(float(gl_VertexID) * .37)); vA = k * min(size, 1.); }`,
    fragmentShader: GLOW_FRAG,
  }));
  const lp = new Float32Array(MAX * 6), lt = new Float32Array(MAX * 2), lg = new BufferGeometry();
  lg.setAttribute('position', new BufferAttribute(lp, 3).setUsage(DynamicDrawUsage));
  for (let i = 0; i < MAX; i++) { lt[i * 2] = 0; lt[i * 2 + 1] = 1; }
  lg.setAttribute('e', new BufferAttribute(lt, 1));
  const lines = new LineSegments(lg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, k, link }, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: 'attribute float e; varying float vE; varying float vI; void main(){ vE = e; vI = float(gl_VertexID / 2); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`uniform float uTime, k, link; varying float vE; varying float vI;
      void main(){ float drawn = step(vE, link * 1.4 - .02); float run = exp(-pow((vE - fract(uTime * .22 + vI * .17) * 1.6 + .3) * 6., 2.));
        gl_FragColor = vec4(mix(vec3(.45, .62, .9), vec3(1., .82, .5), run), k * drawn * (.34 + run * .6)); }`,
  }));
  points.renderOrder = 7; lines.renderOrder = 6;
  points.frustumCulled = lines.frustumCulled = false;
  g.add(lines, points);

  const v = new Vector3(), xy = Array.from({ length: MAX }, () => [0, 0]);
  let shown = -1, key = '', edges = [], ready = 0;

  return {
    group: g,
    // Returns the pixel position of every star in the current constellation, and how settled it is.
    update(dt, group, weight, camera, W, H, soft) {
      k.value = damp(k.value, weight, 5, dt);
      g.visible = k.value > 0.004;
      if (group < 0) group = shown; // fading out: keep the last one in place
      if (!g.visible || group < 0) return { alpha: 0, xy };
      const n = counts[group], id = `${group}|${W}x${H}`;
      if (id !== key) {
        const p = layout(n, group, W, H, W > 860);
        for (let i = 0; i < MAX; i++) {
          want[i] = i < n ? (i < 3 ? 1.35 : 0.95) : 0;
          if (i >= n) continue;
          // Pixel to view space, at this star's own depth, so the pattern has real parallax.
          v.set((p[i][0] / W) * 2 - 1, 1 - (p[i][1] / H) * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse);
          to[i].copy(v).multiplyScalar(-depth[i] / v.z);
        }
        edges = join(p);
        if (group !== shown) { link.value = 0; ready = 0; shown = group; }
        key = id;
      }
      ready += dt;
      for (let i = 0; i < MAX; i++) {
        at[i].lerp(to[i], 1 - Math.exp(-(3.4 + (i % 5) * 0.5) * dt));
        size[i] = damp(size[i], want[i], 5, dt);
        at[i].toArray(pos, i * 3);
      }
      link.value = damp(link.value, ready > 0.5 ? 1 : 0, 2.6, dt);
      lp.fill(0);
      edges.forEach(([a, b], i) => { at[a].toArray(lp, i * 6); at[b].toArray(lp, i * 6 + 3); });
      pg.attributes.position.needsUpdate = pg.attributes.size.needsUpdate = lg.attributes.position.needsUpdate = true;

      g.position.copy(camera.position);
      g.quaternion.copy(camera.quaternion);
      g.rotateY(-soft.x * 0.022).rotateX(-soft.y * 0.016);
      g.updateMatrixWorld();
      for (let i = 0; i < n; i++) {
        v.copy(at[i]).applyMatrix4(g.matrixWorld).project(camera);
        xy[i][0] = (v.x * 0.5 + 0.5) * W;
        xy[i][1] = (0.5 - v.y * 0.5) * H;
      }
      return { alpha: k.value * smooth(0.25, 0.8, clamp(ready)), xy };
    },
  };
}
