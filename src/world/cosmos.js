import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, Points, RingGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { LIT, NOISE_GLSL, U, clamp, damp, lerp, paint, rng, scatter } from './lib.js';
import { EDGE, ORBITAL_S, PATH_GLSL, liftY, riverX } from './path.js';
import { GLOW_FRAG } from './lands.js';

// Points drawn from real hydrogen densities |psi|^2, by rejection sampling.
const ORBITALS = [
  { R: 12, f: (r, c) => r * r * Math.exp(-r) * c * c }, // 2p z
  { R: 22, f: (r, c) => { const k = 3 * c * c - 1; return r ** 4 * Math.exp((-2 * r) / 3) * k * k; } }, // 3d z2
  { R: 22, f: (r, c, ph) => { const s = 1 - c * c, k = Math.sin(2 * ph); return r ** 4 * Math.exp((-2 * r) / 3) * s * s * k * k; } }, // 3d xy
];
function sample({ R, f }, n, r, scale) {
  const out = new Float32Array(n * 3);
  let max = 0;
  for (let i = 0; i < 3000; i++) max = Math.max(max, f(r() * R, r() * 2 - 1, r() * 6.283));
  for (let i = 0; i < n;) {
    const x = (r() * 2 - 1) * R, y = (r() * 2 - 1) * R, z = (r() * 2 - 1) * R, d = Math.hypot(x, y, z);
    if (d > R || d < 1e-3) continue;
    if (r() * max < f(d, y / d, Math.atan2(z, x))) { out.set([x * scale, y * scale, z * scale], i * 3); i++; }
  }
  return out;
}

export function makeCosmos(small) {
  const g = new Group(), r = rng(1925);

  // The river goes on without its bed: Akash Ganga.
  const N = small ? 4200 : 9000, a = new Float32Array(N * 4), gauss = () => (r() + r() + r() - 1.5) / 1.5;
  for (let i = 0; i < N; i++) a.set([r() * 440, gauss(), gauss(), r()], i * 4);
  const sg = new BufferGeometry();
  sg.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));
  sg.setAttribute('a', new BufferAttribute(a, 4));
  const stream = new Points(sg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute vec4 a; uniform float uTime, uH; varying vec3 vC; varying float vA; ${PATH_GLSL}
      void main(){
        float s = 880. + mod(a.x + uTime * (4. + a.w * 5.), 440.);
        float w = mix(9., 16., smoothstep(900., 1060., s)) * mix(1., .34, smoothstep(1210., 1312., s));
        float swirl = s * .035 + a.w * 1.5;
        vec2 o = vec2(a.y * w, a.z * w * .34 + sin(swirl) * 1.4);
        vec4 m = viewMatrix * vec4(riverX(s) + o.x, liftY(s) - 1. + o.y, -s, 1.);
        gl_Position = projectionMatrix * m;
        float big = step(.972, fract(a.w * 91.7));
        gl_PointSize = clamp((.24 + big * 1.15 + a.w * .16) * uH / max(-m.z, .1), 1., 34.);
        vC = mix(mix(vec3(1., .72, .32), vec3(1., .95, .86), smoothstep(0., .45, a.w)), vec3(.4, .86, .95), smoothstep(.62, 1., a.w));
        vA = smoothstep(880., 925., s) * smoothstep(1320., 1296., s) * (.45 + .55 * sin(uTime * 1.5 + a.w * 80.) * .5 + .2) * smoothstep(2., 9., -m.z);
      }`,
    fragmentShader: GLOW_FRAG,
  }));
  stream.frustumCulled = false;
  stream.renderOrder = 3;
  g.add(stream);

  const from = 892, to = 1318, n = 110, pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(from, to, i / n), w = lerp(17, 27, clamp((s - 900) / 120)) * lerp(1, 0.32, clamp((s - 1200) / 115));
    pos.push(riverX(s) - w, liftY(s) - 2, -s, riverX(s) + w, liftY(s) - 2, -s);
    uv.push(-1, s, 1, s);
    if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const mg = new BufferGeometry();
  mg.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  mg.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  mg.setIndex(idx);
  const milk = new Mesh(mg, new ShaderMaterial({
    uniforms: { uTime: U.uTime }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`uniform float uTime; varying vec2 vU; ${NOISE_GLSL}
      void main(){ vec2 p = vec2(vU.x * 2.6, vU.y * .045 - uTime * .12);
        float k = vn(p * 2. + vn(p * 3.) * 1.4), f = vn(p * 6. + 9.);
        float e = pow(1. - vU.x * vU.x, 2.) * smoothstep(892., 940., vU.y) * smoothstep(1318., 1290., vU.y);
        vec3 c = mix(vec3(.06, .2, .42), vec3(.95, .6, .28), smoothstep(.35, .85, k)) + vec3(.5, .8, .9) * smoothstep(.72, .95, f) * .35;
        gl_FragColor = vec4(c * 1.25, e * (.2 + k * .5)); }`,
  }));
  milk.frustumCulled = false;
  milk.renderOrder = 2;
  g.add(milk);

  // Riverbank that broke off with it.
  g.add(scatter(paint(new IcosahedronGeometry(1, 0), '#4c6a62', 0.12, r), small ? 40 : 80, (o) => {
    const s = lerp(EDGE - 4, EDGE + 105, r() * r()), side = r() < 0.5 ? -1 : 1;
    o.position.set(riverX(s) + side * lerp(21, 70, r()), liftY(s) + lerp(-30, 6, r()), -s);
    o.rotation.set(r() * 6, r() * 6, r() * 6);
    o.scale.set(lerp(0.6, 3.6, r()), lerp(0.5, 2.4, r()), lerp(0.6, 3.6, r()));
  }));

  // Planets
  const planets = [];
  for (const [s, dx, dy, R, c, c2] of [[1075, -74, 34, 15, '#d98a4e', '#8a4a34'], [1190, 92, 26, 9, '#4fa39a', '#2a5d6c'], [1150, -46, -34, 5, '#e8d9b8', '#a88f6a']]) {
    const geo = paint(new IcosahedronGeometry(R, 3), c, 0.03, r), p = geo.attributes.position, q = geo.attributes.color, A = new Color(c), B = new Color(c2), X = new Color();
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / R;
      X.copy(A).lerp(B, clamp(Math.sin(y * 11 + Math.sin(p.getX(i) / R * 2) * 0.7) * 0.5 + 0.5));
      for (let k = 0; k < 3; k++) q.setXYZ(i + k, X.r, X.g, X.b);
    }
    const m = new Mesh(geo, LIT);
    m.position.set(dx, liftY(s) + dy, -s);
    m.rotation.z = 0.35;
    if (R === 15) {
      const ring = new Mesh(new RingGeometry(R * 1.45, R * 2.1, 56), new MeshBasicMaterial({ color: '#e0b27c', side: DoubleSide, transparent: true, opacity: 0.42 }));
      ring.rotation.x = Math.PI / 2 - 0.12;
      m.add(ring);
    }
    planets.push(m);
    g.add(m);
  }

  // The electron cloud.
  const M = small ? 2600 : 4600, [A, B, C] = [sample(ORBITALS[0], M, r, 2.3), sample(ORBITALS[1], M, r, 1.15), sample(ORBITALS[2], M, r, 1.15)];
  const og = new BufferGeometry(), rnd = new Float32Array(M);
  for (let i = 0; i < M; i++) rnd[i] = r();
  og.setAttribute('position', new BufferAttribute(A, 3));
  og.setAttribute('pB', new BufferAttribute(B, 3));
  og.setAttribute('pC', new BufferAttribute(C, 3));
  og.setAttribute('a', new BufferAttribute(rnd, 1));
  const ou = { uTime: U.uTime, uH: U.uH, w: { value: new Vector3(1, 0, 0) }, hit: { value: new Vector3() }, col: { value: 0 } };
  const cloud = new Points(og, new ShaderMaterial({
    uniforms: ou, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute vec3 pB, pC; attribute float a; uniform float uTime, uH, col; uniform vec3 w, hit; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position * w.x + pB * w.y + pC * w.z; p += vec3(sin(uTime + a * 60.), cos(uTime * 1.2 + a * 80.), sin(uTime * .8 + a * 40.)) * .22;
        float k = smoothstep(a * .5, a * .5 + .5, col); p = mix(p, hit, k);
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m;
        gl_PointSize = (.36 + a * .34 + k * .25) * uH / -m.z;
        // Colour is the sign of the wavefunction, so each lobe reads on its own.
        float c1 = position.y, c2 = 3. * pB.y * pB.y - dot(pB, pB), c3 = pC.x * pC.z;
        float ph = step(0., c1) * w.x + step(0., c2) * w.y + step(0., c3) * w.z;
        vC = mix(mix(vec3(.16, .72, .92), vec3(1., .6, .16), ph), vec3(1., .95, .8), k); vA = mix(.78, .2, k); }`,
    fragmentShader: GLOW_FRAG,
  }));
  cloud.position.set(riverX(ORBITAL_S), liftY(ORBITAL_S) + 13, -ORBITAL_S);
  cloud.renderOrder = 4;
  const target = new Mesh(new SphereGeometry(15, 10, 8), new MeshBasicMaterial({ visible: false }));
  target.position.copy(cloud.position);
  target.userData.measure = true;
  g.add(cloud, target);

  let shape = 0, collapse = 0, held = 0;
  return {
    group: g, target,
    // Pick where the electron turns up; the cloud then reforms as the next orbital.
    measure() {
      if (held > 0) return;
      const i = Math.floor(Math.random() * M) * 3, src = [A, B, C][shape];
      ou.hit.value.set(src[i], src[i + 1], src[i + 2]);
      held = 1.7;
    },
    update(time, dt) {
      if (held > 0) {
        held -= dt;
        if (held <= 0) shape = (shape + 1) % 3;
      }
      collapse = damp(collapse, held > 0 ? 1 : 0, held > 0 ? 6 : 2.4, dt);
      ou.col.value = collapse;
      const w = ou.w.value;
      w.x = damp(w.x, shape === 0 ? 1 : 0, 3, dt); w.y = damp(w.y, shape === 1 ? 1 : 0, 3, dt); w.z = damp(w.z, shape === 2 ? 1 : 0, 3, dt);
      cloud.rotation.y = time * 0.16;
      cloud.rotation.x = Math.sin(time * 0.13) * 0.32;
      planets.forEach((p, i) => { p.rotation.y = time * (0.05 + i * 0.02); });
    },
  };
}
