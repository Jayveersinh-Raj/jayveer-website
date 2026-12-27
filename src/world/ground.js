import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, Mesh, Points, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { FOG_GLSL, LIT, NOISE_GLSL, U, clamp, fbm, noise, rng, smooth } from './lib.js';
import { EDGE, groundY, liftY, riverHalf, riverX, zones } from './path.js';

export function makeSky() {
  const u = {
    top: { value: new Color() }, mid: { value: new Color() }, hor: { value: new Color() },
    sun: { value: new Color() }, sunDir: { value: new Vector3(0, 0.1, -1) }, sunI: { value: 1 }, disc: { value: 1 }, neb: { value: 0 },
  };
  const sky = new Mesh(new SphereGeometry(900, 32, 20), new ShaderMaterial({
    uniforms: u, side: BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform vec3 top, mid, hor, sun, sunDir; uniform float sunI, disc, neb;
      ${NOISE_GLSL}
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vD); float y = d.y;
        vec3 c = mix(hor, mid, smoothstep(-.02, .26, y));
        c = mix(c, top, smoothstep(.16, .72, y));
        float a = max(dot(d, sunDir), 0.);
        c += sun * sunI * (pow(a, 6.) * .12 + pow(a, 60.) * .28);
        float edge = 1. - .0023 * disc * disc;
        if (disc > .02) c = mix(c, sun, sunI * smoothstep(edge, edge + .0004 * disc, a));
        if (neb > .01) {
          vec2 q = vec2(atan(d.x, -d.z) * 2.2, y * 3.4);
          float n = vn(q * 1.3 + vn(q * 2.7) * 1.2), m = vn(q * 3.1 + 5.);
          float fine = .55 + .45 * vn(q * 9.);
          c += neb * fine * (vec3(.008, .035, .075) * smoothstep(.3, .95, n) + vec3(.045, .02, .008) * smoothstep(.55, 1., m * .6 + n * .5));
        }
        c += (h(gl_FragCoord.xy) - .5) / 160.;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;

  const r = rng(7), N = 3200, pos = new Float32Array(N * 3), a = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const y = r() * 1.5 - 0.5, th = r() * Math.PI * 2, q = Math.sqrt(1 - clamp(y * y));
    pos.set([Math.cos(th) * q * 860, y * 860, Math.sin(th) * q * 860], i * 3);
    a.set([Math.pow(r(), 6) * 3.6 + 1.5, r()], i * 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('a', new BufferAttribute(a, 2));
  const su = { uTime: U.uTime, k: { value: 1 }, px: { value: 1 } };
  const stars = new Points(g, new ShaderMaterial({
    uniforms: su, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec2 a; uniform float uTime, k, px; varying float vA; varying float vH;
      void main(){
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = a.x * px; vH = a.y;
        vA = k * (.55 + .45 * sin(uTime * (1. + a.y * 2.) + a.y * 40.)) * smoothstep(40. - k * 500., 260. - k * 260., position.y);
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying float vH;
      void main(){ float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(mix(vec3(1., .85, .65), vec3(.75, .88, 1.), vH), vA * smoothstep(.5, .1, d)); }`,
  }));
  stars.renderOrder = -9;
  stars.frustumCulled = false;
  return { sky, stars, u, su };
}

const C = (h) => new Color(h);
const FIELD = [C('#c08a3a'), C('#7f9440'), C('#a96a34'), C('#5f8443'), C('#d6a94e')];
const SAND = C('#dcae72'), SNOW = C('#e4eef6'), SNOW2 = C('#a9c4dc');
const MOSS = C('#1d4c3c'), MOSS2 = C('#0f302c'), MUD = C('#3a3a2c');
const ROCK = [C('#4c1f2a'), C('#7b2f2c'), C('#a5472f'), C('#c8683a'), C('#8a372e')];

export function makeTerrain(small) {
  // Finer near the water, coarser toward the hills. One flat colour per facet.
  const cols = small ? 64 : 92, step = small ? 4 : 3, from = -100, per = 55;
  const rows = Math.ceil((EDGE + 30 - from) / step), stride = cols + 1;
  const V = new Float32Array((rows + 1) * stride * 3);
  for (let j = 0; j <= rows; j++) {
    const s0 = from + j * step;
    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1, jit = noise(i * 7.3, j * 5.1) - 0.5, s = s0 + jit * step * 0.7;
      const x = riverX(s0) + Math.sign(u) * Math.pow(Math.abs(u), 1.7) * 170 + jit * 0.8;
      V.set([x, groundY(x, s), -s], (j * stride + i) * 3);
    }
  }
  const c = new Color(), c2 = new Color(), chunks = [];
  const shade = (x, y, s) => {
    const [g, ic, v, f] = zones(s), d = Math.abs(x - riverX(s)) - riverHalf(s);
    const n = fbm(x * 0.05, s * 0.05), shore = 1 - smooth(1, 7, d), fleck = 0.94 + noise(x * 1.7, s * 1.7) * 0.12;
    c.setRGB(0, 0, 0);
    if (g > 0) {
      const cell = FIELD[Math.floor(noise(Math.floor(x / 15) * 3.7, Math.floor(s / 19) * 5.3) * 4.99)];
      c.add(c2.copy(cell).lerp(SAND, Math.max(shore, smooth(16, 34, y) * 0.5)).multiplyScalar(g * (0.8 + n * 0.45)));
    }
    if (ic > 0) c.add(c2.copy(SNOW).lerp(SNOW2, clamp(n * 1.3 - 0.35 + shore * 0.3)).multiplyScalar(ic));
    if (v > 0) c.add(c2.copy(ROCK[Math.abs(Math.floor(y / 3.4 + n * 1.5)) % 5]).multiplyScalar(v * (0.95 + n * 0.5)));
    if (f > 0) c.add(c2.copy(MOSS2).lerp(MOSS, clamp(n * 1.6 - 0.3)).lerp(MUD, shore * 0.5).multiplyScalar(f));
    c.multiplyScalar(fleck);
  };
  for (let r0 = 0; r0 < rows; r0 += per) {
    const rn = Math.min(per, rows - r0), count = rn * cols * 6, pos = new Float32Array(count * 3), col = new Uint8Array(count * 3);
    let w = 0;
    const face = (a, b, d) => {
      const m = [a * 3, b * 3, d * 3];
      shade((V[m[0]] + V[m[1]] + V[m[2]]) / 3, (V[m[0] + 1] + V[m[1] + 1] + V[m[2] + 1]) / 3, -(V[m[0] + 2] + V[m[1] + 2] + V[m[2] + 2]) / 3);
      for (const k of m) {
        pos[w] = V[k]; pos[w + 1] = V[k + 1]; pos[w + 2] = V[k + 2];
        col[w] = Math.min(255, c.r * 255); col[w + 1] = Math.min(255, c.g * 255); col[w + 2] = Math.min(255, c.b * 255);
        w += 3;
      }
    };
    for (let j = r0; j < r0 + rn; j++) {
      for (let i = 0; i < cols; i++) {
        const p = j * stride + i, q = p + 1, p2 = p + stride, q2 = p2 + 1;
        if ((i + j) % 2) { face(p, q, p2); face(q, q2, p2); } else { face(p, q, q2); face(p, q2, p2); }
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('color', new BufferAttribute(col, 3, true));
    chunks.push(new Mesh(geo, LIT));
  }
  return chunks;
}

export function makeRiver() {
  const from = -100, to = 950, step = 3, n = (to - from) / step, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const s = from + i * step, x = riverX(s), y = -0.7 + liftY(s) * 0.9;
    pos.push(x - 14, y, -s, x + 14, y, -s);
    uv.push(-14, s, 14, s);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  const u = {
    ...U, deep: { value: new Color() }, shine: { value: new Color() }, hor: { value: new Color() }, mid: { value: new Color() },
  };
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms: u, transparent: true,
    vertexShader: /* glsl */`
      varying vec2 vU; varying vec3 vW; varying float vD;
      void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz;
        vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */`
      varying vec2 vU; varying vec3 vW; varying float vD;
      uniform float uTime; uniform vec3 deep, shine, hor, mid;
      ${FOG_GLSL}${NOISE_GLSL}
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1. - max(V.y, 0.), 3.);
        float ice = smoothstep(284., 306., vU.y) * (1. - smoothstep(480., 506., vU.y));

        vec2 p = vec2(vU.x * .34, vU.y * .085 + uTime * .22);
        float n = vn(p * 1.6 + vn(p * 2.3 - uTime * .1) * 1.3);
        float band = smoothstep(.56, .62, n) * .5 + smoothstep(.7, .74, n) * .5;
        vec3 c = mix(deep, mix(mid, hor, fres), .25 + fres * .65);
        c += shine * band * (.1 + fres * .34);
        vec2 sp = vec2(vU.x * 4., vU.y * 2. + uTime * 1.3);
        float spark = step(.982, h21(floor(sp))) * smoothstep(.5, .1, length(fract(sp) - .5)) * smoothstep(160., 60., vD) * smoothstep(12., 34., vD);
        c += shine * spark * .8;

        if (ice > 0.) {
          vec2 q = vU * vec2(.22, .16), iq = floor(q), fq = fract(q); float a = 9., b = 9.;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(float(x), float(y));
            vec2 r = o + vec2(h21(iq + o), h21(iq + o + 31.)) - fq;
            float d = dot(r, r);
            if (d < a) { b = a; a = d; } else if (d < b) b = d;
          }
          float crack = 1. - smoothstep(0., .055, sqrt(b) - sqrt(a));
          vec3 icec = mix(vec3(.18, .44, .58), vec3(.62, .82, .9), fres * .7 + vn(vU * .3) * .3) + crack * .35;
          c = mix(c, icec, ice);
        }
        c = mix(c, uFogColor, fogAmt(vD));
        gl_FragColor = vec4(c, 1. - smoothstep(905., 946., vU.y));
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return { mesh, u };
}
