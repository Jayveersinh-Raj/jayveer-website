import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, Points, Quaternion, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { FOG_GLSL, LIT, U, damp, lerp, merge, paint, rng, scatter } from './lib.js';
import { TREE_S, groundY, riverHalf, riverX } from './path.js';
import { GLOW_FRAG, pineGeo, roundTreeGeo } from './lands.js';

export const TREE_COLORS = ['#ffb437', '#5fe3d0', '#b6f06a', '#ff6a45', '#ffeecb', '#7cc4ff'];
const UP = new Vector3(0, 1, 0);

export function treeSpot(i) {
  const s = TREE_S(i), side = i % 2 ? -1 : 1, x = riverX(s) + side * 18.5;
  return new Vector3(x, groundY(x, s) - 0.4, -s);
}

export function makeForest(small) {
  const g = new Group(), r = rng(6);
  const spots = TREE_COLORS.map((_, i) => treeSpot(i));
  const clear = (x, z) => spots.every((p) => Math.hypot(p.x - x, p.z - z) > 11);

  const bank = (o, min, max) => {
    const s = lerp(700, 915, r()), side = r() < 0.5 ? -1 : 1, x = riverX(s) + side * (riverHalf(s) + lerp(min, max, r()));
    if (!clear(x, -s)) return false;
    o.position.set(x, groundY(x, s) - 0.4, -s);
    o.rotation.y = r() * 6.3;
    return true;
  };
  g.add(scatter(pineGeo(r, '#14463f'), small ? 170 : 320, (o) => {
    if (!bank(o, 8, 92)) return false;
    o.scale.set(1, 1.2, 1).multiplyScalar(lerp(1.5, 3.6, r()));
  }));
  g.add(scatter(roundTreeGeo(r, '#20302c', '#1c5a48'), small ? 80 : 150, (o) => {
    if (!bank(o, 6, 60)) return false;
    o.scale.setScalar(lerp(1.1, 2.4, r()));
  }));

  // Six trees whose crowns are small neural networks: layers for whorls, weights for twigs.
  const act = { value: TREE_COLORS.map(() => 0) };
  const trunks = [], edges = [], nodes = [];
  spots.forEach((p, ti) => {
    const q = rng(900 + ti), bend = (q() - 0.5) * 1.6, col = new Color(TREE_COLORS[ti]);
    const T = [[0, -0.5, 0], [bend * 0.5, 2.6, 0.3], [bend, 5.4, -0.2], [bend * 0.8, 7.8, 0]].map((v) => new Vector3(...v));
    for (let i = 0; i < 3; i++) {
      const a = T[i], b = T[i + 1], d = b.clone().sub(a), len = d.length();
      const c = new CylinderGeometry([0.62, 0.45, 0.3][i], [1.05, 0.62, 0.45][i], len * 1.04, 6).translate(0, len / 2, 0);
      c.applyMatrix4(new Matrix4().compose(a, new Quaternion().setFromUnitVectors(UP, d.normalize()), new Vector3(1, 1, 1)));
      trunks.push(paint(c.translate(p.x, p.y, p.z), '#3b4a3d', 0.06, q));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.3 + q();
      const root = new CylinderGeometry(0.06, 0.34, 2.4, 4).translate(0, 0.9, 0).rotateZ(-1.25).rotateY(a).translate(p.x, p.y + 0.55, p.z);
      trunks.push(paint(root, '#33423a', 0.05, q));
    }
    const top = T[3], shape = [[3, 9.6, 2.2], [6, 11.8, 4.9], [9, 14.2, 6.5], [7, 16.8, 5], [4, 18.8, 2.6], [1, 20.2, 0]];
    const layers = shape.map(([n, y, R], li) => Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2 + li * 0.7 + (q() - 0.5) * 0.4, rr = R * lerp(0.84, 1.14, q());
      return new Vector3(top.x + Math.cos(a) * rr, y + (q() - 0.5) * 1.1, top.z + Math.sin(a) * rr);
    }));
    const add = (a, b, l, w) => edges.push({ a: a.clone().add(p), b: b.clone().add(p), l, w, ti, col, rnd: q() });
    layers[0].forEach((v) => add(top, v, 0, 0.17));
    for (let l = 0; l < layers.length - 1; l++) {
      layers[l + 1].forEach((b) => {
        [...layers[l]].sort((m, n) => m.distanceTo(b) - n.distanceTo(b)).slice(0, l === 0 ? 2 : 3).forEach((a, k) => add(a, b, l + 1, (k ? 0.045 : 0.09) * (1.3 - l * 0.12)));
      });
    }
    layers.forEach((L, l) => L.forEach((v) => nodes.push({ p: v.clone().add(p), l, ti, col, rnd: q(), s: lerp(0.8, 1.35, q()) })));
  });
  g.add(new Mesh(merge(trunks), LIT));

  const eg = new CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0);
  const em = new InstancedMesh(eg, new ShaderMaterial({
    uniforms: { ...U, act },
    vertexShader: /* glsl */`attribute vec3 aC; attribute vec3 aI; uniform float act[6]; varying float vT, vL, vR, vK, vD; varying vec3 vC;
      void main(){ vT = uv.y; vL = aI.x; vR = aI.y; vK = act[int(aI.z + .5)]; vC = aC;
        vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */`uniform float uTime; varying float vT, vL, vR, vK, vD; varying vec3 vC; ${FOG_GLSL}
      void main(){
        // A forward pass: pulses climb layer by layer.
        float ph = fract(uTime * (.22 + vK * .2) + vR * .16) * 8.; float w = exp(-pow((vL + vT - ph) * 1.5, 2.) * 1.6);
        vec3 c = vC * (.16 + vK * .34) + mix(vC, vec3(1.), .35) * w * (.5 + vK * 1.2);
        gl_FragColor = vec4(mix(c, uFogColor, fogAmt(vD)), 1.);
        #include <colorspace_fragment>
      }`,
  }), edges.length);
  const aC = new Float32Array(edges.length * 3), aI = new Float32Array(edges.length * 3), M = new Matrix4(), Q = new Quaternion(), D = new Vector3();
  edges.forEach((e, i) => {
    D.copy(e.b).sub(e.a);
    const len = D.length();
    M.compose(e.a, Q.setFromUnitVectors(UP, D.normalize()), new Vector3(e.w, len, e.w));
    em.setMatrixAt(i, M);
    e.col.toArray(aC, i * 3);
    aI.set([e.l, e.rnd, e.ti], i * 3);
  });
  eg.setAttribute('aC', new InstancedBufferAttribute(aC, 3));
  eg.setAttribute('aI', new InstancedBufferAttribute(aI, 3));
  em.frustumCulled = false;
  g.add(em);

  const np = new Float32Array(nodes.length * 3), nc = new Float32Array(nodes.length * 3), ni = new Float32Array(nodes.length * 4);
  nodes.forEach((n, i) => { n.p.toArray(np, i * 3); n.col.toArray(nc, i * 3); ni.set([n.l, n.rnd, n.ti, n.s], i * 4); });
  const ng = new BufferGeometry();
  ng.setAttribute('position', new BufferAttribute(np, 3));
  ng.setAttribute('aC', new BufferAttribute(nc, 3));
  ng.setAttribute('aI', new BufferAttribute(ni, 4));
  const np2 = new Points(ng, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH, act }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute vec3 aC; attribute vec4 aI; uniform float uTime, uH, act[6]; varying vec3 vC; varying float vA;
      void main(){ float k = act[int(aI.z + .5)]; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m;
        float ph = fract(uTime * (.22 + k * .2) + aI.y * .1) * 8.; float w = exp(-pow((aI.x + 1. - ph) * 1.3, 2.));
        gl_PointSize = aI.w * (1.9 + k * 1.1 + w * 1.4) * uH / -m.z; vC = mix(aC, vec3(1.), .2 + w * .3); vA = (.5 + k * .4 + w * .35) * smoothstep(150., 60., -m.z); }`,
    fragmentShader: GLOW_FRAG,
  }));
  np2.frustumCulled = false;
  np2.renderOrder = 3;
  g.add(np2);

  const FN = small ? 150 : 320, fp = new Float32Array(FN * 3), fa = new Float32Array(FN);
  for (let i = 0; i < FN; i++) {
    const s = lerp(690, 915, r()), x = riverX(s) + (r() - 0.5) * 62;
    fp.set([x, Math.max(groundY(x, s), 0) + 0.8 + r() * r() * 11, -s], i * 3);
    fa[i] = r();
  }
  const fg = new BufferGeometry();
  fg.setAttribute('position', new BufferAttribute(fp, 3));
  fg.setAttribute('a', new BufferAttribute(fa, 1));
  const flies = new Points(fg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute float a; uniform float uTime, uH; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime * .5 + a * 60.) * 2.2, sin(uTime * .8 + a * 90.) * .9, cos(uTime * .4 + a * 70.) * 2.2);
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = min(.75 * uH / -m.z, 40.);
        vC = vec3(.86, 1., .42); vA = pow(.5 + .5 * sin(uTime * (1. + a) + a * 50.), 2.) * smoothstep(100., 40., -m.z) * smoothstep(3., 9., -m.z); }`,
    fragmentShader: GLOW_FRAG,
  }));
  flies.frustumCulled = false;
  flies.renderOrder = 3;
  g.add(flies);

  // Invisible targets so each tree can be clicked.
  const hits = spots.map((p, i) => {
    const m = new Mesh(new SphereGeometry(8.2, 8, 6), new MeshBasicMaterial({ visible: false }));
    m.position.set(p.x, p.y + 13.5, p.z);
    m.userData.tree = i;
    g.add(m);
    return m;
  });

  return {
    group: g, hits, spots,
    update(time, dt, active) { for (let i = 0; i < 6; i++) act.value[i] = damp(act.value[i], i === active ? 1 : 0, 4, dt); },
  };
}
