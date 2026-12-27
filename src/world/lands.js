import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PlaneGeometry, Points, ShaderMaterial, Vector3,
} from 'three';
import { LIT, U, lerp, limb, merge, paint, rng, scatter } from './lib.js';
import { groundY, riverHalf, riverX } from './path.js';

export const GLOW_FRAG = /* glsl */`
  varying vec3 vC; varying float vA;
  void main(){ float d = length(gl_PointCoord - .5) * 2.; float g = pow(max(1. - d, 0.), 2.2);
    gl_FragColor = vec4(vC * (g + smoothstep(.3, .0, d) * .8), vA * g);
    #include <colorspace_fragment>
  }`;

export function palmGeo(r) {
  const parts = [], P = [[0, -0.2], [0.12, 2.2], [0.42, 4.6], [0.95, 7]].map(([x, y]) => new Vector3(x, y, 0));
  for (let i = 0; i < 3; i++) parts.push(limb(P[i], P[i + 1], 0.25 - i * 0.04, 0.21 - i * 0.04, '#8a6340', r, 5));
  // Fronds rise, fold along a spine, then droop.
  const S = [[0, 0, 0.1], [0.9, 0.62, 0.46], [1.9, 0.66, 0.5], [2.8, 0.1, 0.34], [3.4, -0.75, 0]];
  for (let i = 0; i < 10; i++) {
    const q = [], k = i % 2 ? 0.86 : 1.06, lift = i % 2 ? 0.34 : 0;
    for (let j = 0; j < 4; j++) {
      const [d0, y0, w0] = S[j], [d1, y1, w1] = S[j + 1];
      for (const m of [1, -1]) {
        const a = [d0, y0 + d0 * lift * 0.5, 0], b = [d1, y1 + d1 * lift * 0.5, 0];
        const c = [d1 - 0.2, b[1] - w1 * 0.55, w1 * m], e = [d0 - 0.2, a[1] - w0 * 0.55, w0 * m];
        q.push(...a, ...b, ...c, ...a, ...c, ...e, ...a, ...c, ...b, ...a, ...e, ...c);
      }
    }
    const f = new BufferGeometry();
    f.setAttribute('position', new BufferAttribute(new Float32Array(q), 3));
    f.computeVertexNormals();
    f.scale(k, k, k).rotateY((i / 10) * Math.PI * 2 + (i % 2) * 0.2).translate(0.95, 6.95, 0);
    parts.push(paint(f, i % 2 ? '#6f9a3e' : '#8bb34c', 0.07, r));
  }
  return merge(parts);
}
export function roundTreeGeo(r, trunk = '#6b4a34', leaf = '#5b8a3e') {
  const parts = [paint(new CylinderGeometry(0.22, 0.36, 2.4, 5).translate(0, 1.1, 0), trunk, 0.04, r)];
  for (const [x, y, z, s] of [[0, 3.6, 0, 1.75], [1.15, 3, 0.4, 1.15], [-1, 3.1, -0.5, 1.25], [0.1, 3, 1.1, 1]]) {
    parts.push(paint(new IcosahedronGeometry(s, 0).rotateY(x * 3).scale(1, 0.84, 1).translate(x, y, z), leaf, 0.08, r));
  }
  return merge(parts);
}
export function pineGeo(r, leaf, tip) {
  const parts = [paint(new CylinderGeometry(0.16, 0.26, 1.4, 5).translate(0, 0.6, 0), '#4a3a34', 0.03, r)];
  for (let i = 0; i < 3; i++) {
    parts.push(paint(new ConeGeometry(1.75 - i * 0.45, 2.3, 7).rotateY(i).translate(0, 2 + i * 1.35, 0), leaf, 0.06, r));
    if (tip) parts.push(paint(new ConeGeometry(1.2 - i * 0.32, 1.5, 7).rotateY(i).translate(0, 2.44 + i * 1.35, 0), tip, 0.03, r));
  }
  return merge(parts);
}

// ---------------------------------------------------------------- Gujarat
export function makeGujarat(small) {
  const g = new Group(), r = rng(42);
  const onBank = (o, s, min, max, side = r() < 0.5 ? -1 : 1) => {
    const x = riverX(s) + side * (riverHalf(s) + lerp(min, max, r()));
    o.position.set(x, groundY(x, s) - 0.25, -s);
  };

  g.add(scatter(palmGeo(r), small ? 44 : 80, (o) => {
    onBank(o, lerp(-40, 285, r()), 4, 48);
    o.rotation.set((r() - 0.5) * 0.16, r() * 6.3, (r() - 0.5) * 0.16);
    o.scale.setScalar(lerp(0.8, 1.45, r()));
  }));
  g.add(scatter(roundTreeGeo(r), small ? 90 : 170, (o) => {
    onBank(o, lerp(-60, 285, r()), 8, 100);
    o.rotation.y = r() * 6.3;
    o.scale.setScalar(lerp(0.8, 1.9, r()));
    return ['#ffffff', '#e8ffd0', '#ffe9b0'][Math.floor(r() * 3)];
  }));

  const house = merge([
    paint(new BoxGeometry(5, 3.6, 4.4).translate(0, 1.6, 0), '#f4e6d0', 0.02, r),
    paint(new BoxGeometry(5.4, 0.35, 4.8).translate(0, 3.5, 0), '#b5623c'),
    paint(new BoxGeometry(2.4, 1.7, 2.6).translate(-0.9, 4.4, 0), '#ead2b0', 0.02, r),
    paint(new BoxGeometry(2.7, 0.25, 2.9).translate(-0.9, 5.3, 0), '#b5623c'),
    paint(new BoxGeometry(0.95, 1.9, 0.1).translate(0.8, 0.9, 2.23), '#2f5e74'),
    paint(new BoxGeometry(0.8, 0.8, 0.1).translate(-1.2, 1.9, 2.23), '#5b3a2c'),
    paint(new BoxGeometry(0.1, 0.8, 0.8).translate(2.52, 1.9, 0), '#5b3a2c'),
  ]);
  g.add(scatter(house, 34, (o, i) => {
    onBank(o, 92 + i * 5.4 + r() * 4, 7, 34);
    o.position.y -= 0.35;
    o.rotation.y = (r() - 0.5) * 1.4;
    o.scale.setScalar(lerp(0.8, 1.2, r()));
    return ['#ffffff', '#ffe0b8', '#cfe6ea', '#ffd0bd'][Math.floor(r() * 4)];
  }));

  // A small river temple: tiers narrowing to a flag.
  const tiers = [paint(new BoxGeometry(9, 1.2, 9).translate(0, 0.4, 0), '#c99a68', 0.03, r), paint(new BoxGeometry(6.4, 4, 6.4).translate(0, 3, 0), '#dcae7a', 0.03, r)];
  for (let i = 0; i < 7; i++) tiers.push(paint(new CylinderGeometry(3.1 - i * 0.42, 3.5 - i * 0.42, 1.35, 8).rotateY(i % 2 ? 0.39 : 0).translate(0, 5.6 + i * 1.25, 0), i % 2 ? '#cf9b63' : '#e2b782', 0.02, r));
  tiers.push(paint(new CylinderGeometry(0.06, 0.06, 3.4, 4).translate(0, 15, 0), '#6b3a2a'));
  tiers.push(paint(new ConeGeometry(0.65, 2.1, 3).scale(1, 1, 0.08).rotateZ(-Math.PI / 2).translate(1.05, 16, 0), '#e4572e'));
  g.add(scatter(merge(tiers), 3, (o, i) => {
    const s = [58, 176, 246][i], x = riverX(s) + [23, -27, 27][i];
    o.position.set(x, groundY(x, s) - 0.5, -s);
    o.scale.setScalar([1, 1.2, 1][i]);
  }));

  // Kites, every one on its own string.
  const kv = [[0, 1.15, 0], [0.86, 0.2, 0], [0, -1.05, 0], [-0.86, 0.2, 0], [0, 0.2, 0.16]];
  const tri = [[0, 4, 1, 1], [1, 4, 2, 0.74], [2, 4, 3, 1], [3, 4, 0, 0.74]], kp = [], kc = [];
  for (const [a, b, c, v] of tri) for (const q of [a, b, c]) { kp.push(...kv[q]); kc.push(v, v, v); }
  kp.push(0, -1, 0, 0.3, -1.6, 0, -0.3, -1.6, 0); kc.push(1, 1, 1, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9);
  const kg = new BufferGeometry();
  kg.setAttribute('position', new BufferAttribute(new Float32Array(kp), 3));
  kg.setAttribute('color', new BufferAttribute(new Float32Array(kc), 3));
  kg.computeVertexNormals();
  const N = small ? 46 : 84, SEG = 6;
  const kites = new InstancedMesh(kg, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: '#5a4636', flatShading: true }), N);
  const tints = ['#ff4d3a', '#ffb21e', '#ffffff', '#e8367c', '#1fa3a3', '#ff7a1e', '#2f64c8', '#8fce3c'].map((c) => new Color(c));
  const K = [];
  for (let i = 0; i < N; i++) {
    const s = lerp(96, 335, r()), dx = (r() - 0.5) * 96, y = lerp(15, 46, r()) + Math.abs(dx) * 0.12;
    const x = riverX(s) + dx, ax = x + (r() - 0.5) * 26, as = Math.min(s - 6 - r() * 16, 290);
    const side = Math.sign(ax - riverX(as)) || 1;
    const bx = Math.abs(ax - riverX(as)) < 13 ? riverX(as) + side * 15 : ax;
    K.push({ x, y, s, bx, by: groundY(bx, as) + 1.6, bs: as, ph: r() * 6.3, sp: lerp(0.5, 1.1, r()), sc: lerp(1.1, 2.3, r()) });
    kites.setColorAt(i, tints[Math.floor(r() * tints.length)]);
  }
  kites.frustumCulled = false;
  kites.instanceMatrix.setUsage(DynamicDrawUsage);
  const lp = new Float32Array(N * SEG * 6), lg = new BufferGeometry();
  lg.setAttribute('position', new BufferAttribute(lp, 3).setUsage(DynamicDrawUsage));
  const strings = new LineSegments(lg, new LineBasicMaterial({ color: '#fff3da', transparent: true, opacity: 0.4 }));
  strings.frustumCulled = false;
  strings.renderOrder = 2;
  g.add(kites, strings);

  // Diyas: clay lamps set afloat before sunrise.
  const DN = small ? 34 : 60, D = [];
  const bowl = merge([
    paint(new CylinderGeometry(0.52, 0.26, 0.3, 7), '#b5532c', 0.04, r),
    paint(new ConeGeometry(0.13, 0.42, 5).translate(0, 0.34, 0), '#fff0b0'),
  ]);
  const diyas = new InstancedMesh(bowl, new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#7a3410' }), DN);
  diyas.frustumCulled = false;
  diyas.instanceMatrix.setUsage(DynamicDrawUsage);
  const fp = new Float32Array(DN * 3), fg = new BufferGeometry();
  fg.setAttribute('position', new BufferAttribute(fp, 3).setUsage(DynamicDrawUsage));
  const flames = new Points(fg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`uniform float uTime, uH; varying vec3 vC; varying float vA;
      void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m;
        float f = .8 + .2 * sin(uTime * 7. + position.x * 9.); gl_PointSize = 3.4 * f * uH / -m.z;
        vC = vec3(1., .55, .16); vA = .85 * f * smoothstep(210., 80., -m.z); }`,
    fragmentShader: GLOW_FRAG,
  }));
  flames.frustumCulled = false;
  flames.renderOrder = 3;
  for (let i = 0; i < DN; i++) D.push({ s: r() * 330, o: (r() - 0.5) * 12, ph: r() * 6.3, v: lerp(0.8, 1.5, r()) });
  g.add(diyas, flames);

  const o = new Object3D();
  function update(time, px) {
    for (let i = 0; i < N; i++) {
      const k = K[i], w = time * k.sp + k.ph;
      const x = k.x + Math.sin(w * 0.7) * 3.4 + px * 2.5, y = k.y + Math.sin(w * 1.1) * 1.5 + Math.cos(w * 0.43) * 1.1;
      o.position.set(x, y, -k.s);
      o.rotation.set(-0.45 + Math.sin(w * 1.3) * 0.14, Math.sin(w * 0.5) * 0.5, Math.cos(w * 0.7) * 0.42 - px * 0.2);
      o.scale.setScalar(k.sc);
      o.updateMatrix();
      kites.setMatrixAt(i, o.matrix);
      let lx = k.bx, ly = k.by, lz = -k.bs;
      for (let j = 1; j <= SEG; j++) {
        const q = j / SEG, sag = Math.sin(q * Math.PI) * -3.2, at = (i * SEG + j - 1) * 6;
        const nx = lerp(k.bx, x, q), ny = lerp(k.by, y, q) + sag, nz = lerp(-k.bs, -k.s, q);
        lp[at] = lx; lp[at + 1] = ly; lp[at + 2] = lz; lp[at + 3] = nx; lp[at + 4] = ny; lp[at + 5] = nz;
        lx = nx; ly = ny; lz = nz;
      }
    }
    kites.instanceMatrix.needsUpdate = true;
    lg.attributes.position.needsUpdate = true;
    for (let i = 0; i < DN; i++) {
      const d = D[i], s = ((d.s + time * d.v) % 330) - 60, x = riverX(s) + d.o + Math.sin(time * 0.4 + d.ph) * 0.5;
      const y = -0.52 + Math.sin(time * 1.2 + d.ph) * 0.05;
      o.position.set(x, y, -s); o.rotation.set(0, d.ph + time * 0.15, 0); o.scale.setScalar(1);
      o.updateMatrix(); diyas.setMatrixAt(i, o.matrix);
      fp[i * 3] = x; fp[i * 3 + 1] = y + 0.5; fp[i * 3 + 2] = -s;
    }
    diyas.instanceMatrix.needsUpdate = true;
    fg.attributes.position.needsUpdate = true;
  }
  return { group: g, update };
}

// ---------------------------------------------------------------- Innopolis
export function makeInnopolis(small) {
  const g = new Group(), r = rng(2021);
  const inTown = (x, s) => s > 366 && s < 452 && x > riverX(s) + 14 && x < riverX(s) + 78;
  const place = (o, min, max) => {
    const s = lerp(286, 508, r()), side = r() < 0.5 ? -1 : 1, x = riverX(s) + side * (riverHalf(s) + lerp(min, max, r() * r()));
    if (inTown(x, s) && r() < 0.86) return false;
    o.position.set(x, groundY(x, s) - 0.3, -s);
    o.rotation.y = r() * 6.3;
    return true;
  };
  g.add(scatter(pineGeo(r, '#3d6b70', '#e9f3fa'), small ? 170 : 340, (o) => {
    if (!place(o, 5, 105)) return false;
    o.scale.setScalar(lerp(0.9, 2.3, r()));
    return r() < 0.3 ? '#d5e8f0' : '#ffffff';
  }));

  // Birches: the trees every Russian winter seems to be drawn with.
  const birch = [paint(new CylinderGeometry(0.09, 0.2, 8, 5).translate(0, 3.8, 0), '#f1efe8', 0.05, r)];
  for (let i = 0; i < 5; i++) birch.push(paint(new CylinderGeometry(0.215 - i * 0.02, 0.215 - i * 0.02, 0.16, 5).translate(0, 1 + i * 1.25, 0), '#3a3a40'));
  for (let i = 0; i < 9; i++) birch.push(paint(new CylinderGeometry(0.02, 0.06, 2.2, 3).translate(0, 1, 0).rotateZ(0.8).rotateY(i * 2.4).translate(0, 3.6 + i * 0.45, 0), '#c9ccd2'));
  g.add(scatter(merge(birch), small ? 40 : 90, (o) => {
    if (!place(o, 4, 34)) return false;
    o.scale.setScalar(lerp(0.8, 1.4, r()));
  }));

  // The town: a ring, a slanted campus block and towers with the lights on.
  const solid = [], lit = [], WARM = ['#ffd27a', '#ffbe5c', '#ffe6b0'];
  const win = (w, h, x, y, z, ry, cx, cz) => {
    const p = new PlaneGeometry(w, h).translate(x, y, z).rotateY(ry).translate(cx, 0, cz);
    lit.push(paint(p, WARM[Math.floor(r() * 3)]));
  };
  const block = (cx, cz, w, h, d, ry, color) => {
    const base = groundY(cx, -cz) - 3;
    solid.push(paint(new BoxGeometry(w, h + 3, d).translate(0, base + (h + 3) / 2, 0).rotateY(ry).translate(cx, 0, cz), color, 0.02, r));
    solid.push(paint(new BoxGeometry(w + 0.4, 0.5, d + 0.4).translate(0, base + h + 3.2, 0).rotateY(ry).translate(cx, 0, cz), '#eef5fa'));
    for (let y = base + 4.6; y < base + h + 2.2; y += 1.7) {
      for (let x = -w / 2 + 1; x < w / 2 - 0.4; x += 1.5) if (r() < 0.58) win(0.8, 0.95, x, y, d / 2 + 0.04, ry, cx, cz);
      for (let x = -d / 2 + 1; x < d / 2 - 0.4; x += 1.5) if (r() < 0.5) win(0.8, 0.95, x, y, w / 2 + 0.04, ry - Math.PI / 2, cx, cz);
    }
  };
  const at = (s, dx) => [riverX(s) + dx, -s];
  const [rx, rz] = at(412, 38), ringY = groundY(rx, 412) + 1, seg = 26, R = 13;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, bx = rx + Math.sin(a) * R, bz = rz + Math.cos(a) * R;
    solid.push(paint(new BoxGeometry(3.4, 8, 4).translate(0, ringY - 0.5, 0).rotateY(a).translate(bx, 0, bz), '#7f9db4', 0.02, r));
    solid.push(paint(new BoxGeometry(3.6, 0.5, 4.4).translate(0, ringY + 3.7, 0).rotateY(a).translate(bx, 0, bz), '#f2f8fc'));
    for (const y of [0.4, 2.2]) if (r() < 0.86) win(2.5, 0.95, 0, ringY + y, 2.04, a, bx, bz);
  }
  for (const [s, dx, w, h, d, ry, c] of [
    [384, 33, 7, 17, 7, 0.3, '#6d8aa4'], [396, 60, 8, 25, 8, 0.1, '#5c7a96'], [440, 34, 7, 21, 7, -0.2, '#6d8aa4'],
    [432, 62, 9, 30, 8, 0.2, '#54718e'], [376, 52, 10, 8, 7, 0.5, '#8aa6ba'], [448, 50, 13, 9, 7, 0, '#8aa6ba'],
  ]) { const [x, z] = at(s, dx); block(x, z, w, h, d, ry, c); }
  g.add(new Mesh(merge(solid), LIT));
  const lights = new Mesh(merge(lit), new MeshBasicMaterial({ vertexColors: true }));
  g.add(lights);

  return { group: g, update() {} };
}

export function makeSnow(small) {
  const N = small ? 900 : 1900, r = rng(3), p = new Float32Array(N * 3), a = new Float32Array(N);
  for (let i = 0; i < N; i++) { p.set([r() * 90, r() * 44, r() * 90], i * 3); a[i] = r(); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setAttribute('a', new BufferAttribute(a, 1));
  const k = { value: 0 };
  const m = new Points(g, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH, k }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`attribute float a; uniform float uTime, uH, k; varying float vA;
      void main(){ vec3 box = vec3(90., 44., 90.);
        vec3 q = position + vec3(sin(uTime * .5 + a * 20.) * 1.6 + uTime * .9, -uTime * (1.6 + a * 1.8), 0.);
        q = mod(q - cameraPosition, box) - box * .5 + cameraPosition;
        vec4 m = viewMatrix * vec4(q, 1.); gl_Position = projectionMatrix * m;
        gl_PointSize = min((.1 + a * .16) * uH / max(-m.z, .1), 26.); vA = k * smoothstep(48., 20., -m.z) * smoothstep(1., 4., -m.z); }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(.93, .97, 1., vA * smoothstep(.5, .12, d) * .9); }',
  }));
  m.frustumCulled = false;
  m.renderOrder = 5;
  return { mesh: m, k };
}

export function makeAurora() {
  const g = new Group(), k = { value: 0 };
  for (let i = 0; i < 3; i++) {
    const m = new Mesh(new PlaneGeometry(620, 150, 70, 1), new ShaderMaterial({
      uniforms: { uTime: U.uTime, k, o: { value: i * 11.3 } },
      transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, side: DoubleSide,
      vertexShader: /* glsl */`uniform float uTime, o; varying vec2 vU; varying float vX;
        void main(){ vU = uv; vec3 p = position; vX = p.x;
          p.z += sin(p.x * .013 + uTime * .16 + o) * 46. + sin(p.x * .031 - uTime * .11 + o) * 16.;
          p.y += sin(p.x * .009 + uTime * .1 + o) * 20.; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */`uniform float uTime, k, o; varying vec2 vU; varying float vX;
        void main(){
          float ray = .55 + .45 * sin(vX * .16 + sin(vX * .05 + uTime * .5 + o) * 3.) * sin(vX * .071 - uTime * .32);
          float v = smoothstep(0., .1, vU.y) * pow(1. - vU.y, 2.2);
          float e = smoothstep(0., .22, vU.x) * smoothstep(1., .78, vU.x);
          vec3 c = mix(vec3(.16, .95, .56), vec3(.24, .5, .95), smoothstep(.1, .75, vU.y));
          gl_FragColor = vec4(c, v * ray * e * k * .62); }`,
    }));
    m.position.set((i - 1) * 90, 165 + i * 34, -430 - i * 60);
    m.renderOrder = -8;
    m.frustumCulled = false;
    g.add(m);
  }
  return { group: g, k };
}
