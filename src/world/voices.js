import {
  AdditiveBlending, CanvasTexture, CircleGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, Object3D, PlaneGeometry,
  ShaderMaterial, TorusGeometry,
} from 'three';
import { FOG_GLSL, LIT, U, lerp, noise, paint, rng } from './lib.js';
import { GATE, PATH_GLSL, riverX } from './path.js';

// English goes in. Everyone else's alphabets come out.
const LATIN = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const WORLD = [...'અકગજહઆ', ...'अकमहज्ञ'.replace(/्/g, ''), ...'অকগম', ...'ਅਕਗ', ...'ଅକମ', ...'அகமழ', ...'అకమ', ...'ಅಕಮ', ...'അകമ', ...'අකම',
  ...'กขรม', ...'ກຂມ', ...'ကခမ', ...'កខម', ...'አለመሰ', ...'აბგდ', ...'ԱԲԳԴ', ...'ΩΨΦΔ', ...'ЖЯЩДФ', ...'שאבג', ...'عغشضه', ...'あのゆ', ...'アネム', ...'한말글', ...'语言愛心森', ...'ßØŁŞÑĐ'];
const GRID = 12;

function atlas() {
  const size = 1024, cell = size / GRID, cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, size, size);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const all = [...LATIN, ...WORLD].slice(0, GRID * GRID);
  all.forEach((ch, i) => {
    c.font = `600 ${cell * 0.6}px "Anek Gujarati Variable", "Nirmala UI", "Noto Sans", system-ui, sans-serif`;
    const m = c.measureText(ch), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const x = (i % GRID + 0.5) * cell, y = (Math.floor(i / GRID) + 0.5) * cell;
    c.fillText(ch, x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y + m.actualBoundingBoxAscent - h / 2);
  });
  const t = new CanvasTexture(cv);
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
  return { t, count: all.length };
}

export function makeVoices(small) {
  const g = new Group(), r = rng(100);

  for (const [s, R, tube, tilt] of [[534, 21, 5, 0.12], [668, 23, 5.5, -0.1]]) {
    const geo = new TorusGeometry(R, tube, 7, 22, Math.PI), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = noise(p.getX(i) * 0.3 + s, p.getY(i) * 0.3) - 0.5;
      p.setXYZ(i, p.getX(i) * (1 + n * 0.16), p.getY(i) * (1 + n * 0.22), p.getZ(i) * 1.3 + n * 4);
    }
    const arch = new Mesh(paint(geo, '#93402f', 0.09, r), LIT);
    arch.position.set(riverX(s), -3, -s);
    arch.rotation.y = tilt;
    g.add(arch);
  }

  // The gate: one hundred petals, each lit in turn.
  const gate = new Group(), GY = 9.6, R = 11.4;
  const petal = new ConeGeometry(0.34, 2.5, 4).scale(1, 1, 0.4).translate(0, 1.1, 0);
  const pm = new ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`varying float vI; varying float vY; varying float vD;
      void main(){ vI = float(gl_InstanceID); vY = position.y; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */`uniform float uTime; varying float vI; varying float vY; varying float vD; ${FOG_GLSL}
      void main(){ float w = pow(.5 + .5 * sin(vI * .1885 - uTime * 1.6), 5.);
        vec3 c = mix(vec3(.5, .13, .06), vec3(1., .66, .2), .3 + w * .7) * (1. + w * .7) + vY * .06;
        gl_FragColor = vec4(mix(c, uFogColor, fogAmt(vD) * .6), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const petals = new InstancedMesh(petal, pm, 100), o = new Object3D();
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2;
    o.position.set(Math.sin(a) * R, Math.cos(a) * R, 0);
    o.rotation.set(0, 0, -a);
    o.scale.setScalar(i % 5 ? 0.85 : 1.35);
    o.updateMatrix();
    petals.setMatrixAt(i, o.matrix);
  }
  const ring = new Mesh(new TorusGeometry(R, 0.2, 5, 80), pm.clone());
  ring.material.uniforms = U;
  ring.material.vertexShader = 'varying float vI; varying float vY; varying float vD; void main(){ vI = atan(position.x, position.y) * 15.9; vY = 2.; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }';
  const film = new Mesh(new CircleGeometry(R - 0.1, 48), new ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`uniform float uTime; varying vec2 vP;
      void main(){ float d = length(vP) / 11.4; float w = sin(d * 34. - uTime * 2.4 + sin(atan(vP.y, vP.x) * 6.) * .8);
        gl_FragColor = vec4(1., .58, .2, (smoothstep(.72, 1., w) * .13 + pow(d, 7.) * .4)); }`,
  }));
  gate.add(petals, ring, film);
  gate.position.set(riverX(GATE), GY, -GATE);
  g.add(gate);

  // Letters drifting with the current.
  const { t, count } = atlas(), N = small ? 110 : 190;
  const geo = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(1, 1);
  geo.index = quad.index; geo.attributes.position = quad.attributes.position; geo.attributes.uv = quad.attributes.uv;
  const A = new Float32Array(N * 4), B = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, q = Math.sqrt(r());
    A.set([r() * 158, Math.cos(a) * q, Math.sin(a) * q, r()], i * 4);
    B.set([Math.floor(r() * 26), 26 + (i % (count - 26)), r() < 0.24 ? 1 : 0, lerp(1.3, 2.5, r())], i * 4);
  }
  geo.setAttribute('A', new InstancedBufferAttribute(A, 4));
  geo.setAttribute('B', new InstancedBufferAttribute(B, 4));
  geo.instanceCount = N;
  const glyphs = new Mesh(geo, new ShaderMaterial({
    uniforms: { ...U, map: { value: t }, gold: { value: new Color('#ffc154') }, pale: { value: new Color('#ffe9d2') }, bad: { value: new Color('#ff2a1a') } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 A, B; uniform float uTime; varying vec2 vU; varying vec2 vQ; varying float vD, vK, vBad, vA, vHit; ${PATH_GLSL}
      void main(){
        float s = 540. + mod(A.x + uTime * (2.6 + A.w * 1.6), 158.);
        float past = smoothstep(${GATE - 1}., ${GATE + 5}., s), bad = B.z;
        // Everything funnels through the ring, then opens out again.
        float gap = abs(s - ${GATE}.), spread = mix(6.6, 11.5, smoothstep(4., 42., gap));
        vec3 c = vec3(riverX(s) + A.y * spread, 9.6 + A.z * spread * .78 + sin(uTime * .8 + A.w * 30.) * .5, -s);
        c.xy += bad * (1. - past) * vec2(sin(uTime * 9. + A.w * 50.), cos(uTime * 11. + A.w * 40.)) * .13;
        float hit = bad * smoothstep(${GATE - 9}., ${GATE - 2}., s);
        float size = B.w * (1. + past * .35) * smoothstep(540., 552., s) * smoothstep(698., 684., s) * (1. - smoothstep(.55, 1., hit)) * (1. + hit * .7);
        float idx = past > .5 ? B.y : B.x;
        vec2 cell = vec2(mod(idx, ${GRID}.), floor(idx / ${GRID}.));
        vU = (cell + vec2(uv.x, 1. - uv.y)) / ${GRID}.; vU.y = 1. - vU.y; vQ = uv - .5;
        vec4 m = viewMatrix * vec4(c, 1.); float tilt = sin(uTime * .6 + A.w * 20.) * .22; vec2 p = position.xy * size;
        m.xy += mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p;
        vD = -m.z; vK = past; vBad = bad; vHit = hit; vA = smoothstep(7., 20., vD); gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 gold, pale, bad; varying vec2 vU; varying vec2 vQ; varying float vD, vK, vBad, vA, vHit; ${FOG_GLSL}
      void main(){
        float g = smoothstep(.25, .7, texture2D(map, vU).r);
        vec3 c = mix(mix(pale, gold, vK), bad, vBad) * (1. + vHit * 1.5);
        float halo = pow(max(1. - length(vQ) * 2., 0.), 2.) * mix(.16, .42, max(vK, vBad));
        float a = max(g, halo) * vA * (1. - fogAmt(vD) * .85);
        if (a < .01) discard;
        gl_FragColor = vec4(c * mix(.9, 1.15, g), a);
        #include <colorspace_fragment>
      }`,
  }));
  glyphs.frustumCulled = false;
  glyphs.renderOrder = 4;
  g.add(glyphs);

  return { group: g, update(time) { gate.rotation.z = time * 0.05; } };
}
