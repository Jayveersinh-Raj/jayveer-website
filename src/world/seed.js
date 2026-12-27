import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial, Points,
  ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { U } from './lib.js';
import { GLOW_FRAG } from './lands.js';

// A winged seed, the kind that spins as it falls. It leads; the camera follows.
export function makeSeed() {
  const g = new Group(), body = new Group();
  body.add(new Mesh(new SphereGeometry(0.17, 8, 7).scale(1, 1.35, 1), new MeshBasicMaterial({ color: '#fff3cf' })));
  const wing = new BufferGeometry();
  wing.setAttribute('position', new BufferAttribute(new Float32Array([
    0, 0.12, 0, 0.62, 0.62, 0.16, 0.34, 0.86, -0.05, 0, 0.12, 0, 0.92, 0.92, 0.1, 0.62, 0.62, 0.16, 0.34, 0.86, -0.05, 0.62, 0.62, 0.16, 0.92, 0.92, 0.1,
  ]), 3));
  const wm = new MeshBasicMaterial({ color: '#ffc861', side: DoubleSide, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 2; i++) { const w = new Mesh(wing, wm); w.rotation.y = i * Math.PI; w.scale.setScalar(0.78); body.add(w); }
  g.add(body);

  const N = 90, p = new Float32Array(N * 3), a = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = i / N;
  const tg = new BufferGeometry();
  tg.setAttribute('position', new BufferAttribute(p, 3).setUsage(DynamicDrawUsage));
  tg.setAttribute('a', new BufferAttribute(a, 1));
  const fade = { value: 1 };
  const trail = new Points(tg, new ShaderMaterial({
    uniforms: { uTime: U.uTime, uH: U.uH, fade }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */`attribute float a; uniform float uTime, uH, fade; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position + a * vec3(sin(a * 40. + uTime), cos(a * 33. + uTime * 1.3), sin(a * 27.)) * .3;
        vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; float head = step(a, .001);
        gl_PointSize = min(mix(mix(.75, .1, a), 4.2 + sin(uTime * 3.) * .3, head) * uH / max(-m.z, .5), 260.);
        vC = mix(vec3(1., .66, .24), vec3(1., .46, .2), a); vA = mix(pow(1. - a, 1.6) * .6, .62, head) * fade; }`,
    fragmentShader: GLOW_FRAG,
  }));
  trail.frustumCulled = false;
  trail.renderOrder = 6;

  const pos = new Vector3();
  let first = true, acc = 0;
  return {
    group: g, trail, pos,
    update(time, dt, target, size) {
      if (first) { pos.copy(target); for (let i = 0; i < N; i++) pos.toArray(p, i * 3); first = false; }
      pos.lerp(target, 1 - Math.exp(-7 * dt));
      g.position.copy(pos);
      g.scale.setScalar(Math.max(0.001, size));
      g.visible = size > 0.01;
      fade.value = size;
      body.rotation.set(Math.sin(time * 1.1) * 0.25, time * 5, Math.cos(time * 0.9) * 0.25);
      acc += dt;
      if (acc > 0.012) { acc = 0; p.copyWithin(3, 0, (N - 1) * 3); }
      pos.toArray(p, 0);
      tg.attributes.position.needsUpdate = true;
    },
  };
}
