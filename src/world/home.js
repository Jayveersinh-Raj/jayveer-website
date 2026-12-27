import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, DynamicDrawUsage, Group, IcosahedronGeometry,
  InstancedMesh, Mesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3,
} from 'three';
import { FOG_GLSL, LIT, NOISE_GLSL, U, clamp, lerp, limb, merge, noise, paint, rng, scatter, smooth } from './lib.js';
import { ISLAND_S, SKY_Y } from './path.js';
import { palmGeo, pineGeo, roundTreeGeo } from './lands.js';

const RADIUS = 40;
const POOL = { x: 0, z: 27, r: 9 };

const topY = (x, z) => {
  const d = Math.hypot(x, z) / RADIUS, pool = Math.hypot((x - POOL.x) / 1.5, z - POOL.z);
  return noise(x * 0.09 + 9, z * 0.09) * 2.2 + (1 - d) * 2.6 - 2.4 * smooth(0.86, 1.02, d) - 2.7 * (1 - smooth(POOL.r - 3.5, POOL.r + 2, pool));
};

function islandGeo(R, seed, detail) {
  const seg = detail, rings = 13, pos = [], col = [], idx = [], c = new Color(), G1 = new Color('#7fae4c'), G2 = new Color('#4f8a45'), SAND = new Color('#e2c188'), E = new Color('#9a6540'), K = new Color('#6b4a46');
  const push = (x, y, z, k) => { pos.push(x, y, z); col.push(k.r, k.g, k.b); };
  const total = rings + 9;
  for (let j = 0; j <= total; j++) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, edge = 1 + (noise(Math.cos(a) * 2.2 + seed, Math.sin(a) * 2.2 + seed) - 0.5) * 0.34;
      if (j <= rings) {
        const q = j / rings, x = Math.cos(a) * R * q * edge, z = Math.sin(a) * R * q * edge, k = RADIUS / R;
        const y = R === RADIUS ? topY(x, z) : topY(x * k, z * k + 60) * 0.5;
        const n = noise(x * 0.16 + seed, z * 0.16);
        c.copy(G1).lerp(G2, n);
        if (R === RADIUS) c.lerp(SAND, clamp(1 - (Math.hypot((x - POOL.x) / 1.5, z - POOL.z) - POOL.r + 1) / 4));
        push(x, y, z, c);
      } else {
        const q = (j - rings) / 9, w = Math.pow(1 - q, 0.72) * edge * (0.9 + noise(i * 1.7, j * 2.3 + seed) * 0.26), y = -R * 0.86 * q - 1.6 - noise(i * 2.1 + seed, j) * R * 0.12;
        c.copy(E).lerp(K, clamp(q * 1.6 + (noise(i, j) - 0.5) * 0.4));
        push(Math.cos(a) * R * w, y, Math.sin(a) * R * w, c);
      }
      if (j < total) {
        const p = j * seg + i, q2 = j * seg + ((i + 1) % seg);
        idx.push(p, q2, p + seg, q2, q2 + seg, p + seg);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function makeHome(small) {
  const g = new Group(), r = rng(1);
  g.position.set(0, SKY_Y - 1, -ISLAND_S);

  const island = new Mesh(islandGeo(RADIUS, 3, small ? 44 : 64), LIT);
  island.userData.ground = true;
  g.add(island);

  const waterU = { ...U, fall: { value: 0 } };
  const waterMat = (fall) => new ShaderMaterial({
    uniforms: { ...waterU, fall: { value: fall } }, transparent: true, side: DoubleSide, depthWrite: !fall,
    vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
    fragmentShader: /* glsl */`uniform float uTime, fall; varying vec2 vU; varying float vD; ${FOG_GLSL}${NOISE_GLSL}
      void main(){ vec2 p = fall > .5 ? vec2(vU.x * 7., vU.y * 5. + uTime * 1.7) : vU * 9. + uTime * .16;
        float n = vn(p + vn(p * 1.7) * .8); float b = smoothstep(.55, .62, n);
        vec3 c = mix(vec3(.13, .46, .58), vec3(.95, .93, .82), b * (.2 + fall * .35) + fall * .22);
        float a = fall > .5 ? smoothstep(0., .5, vU.y) * smoothstep(0., .16, vU.x) * smoothstep(1., .84, vU.x) * .85 : .93;
        gl_FragColor = vec4(mix(c, uFogColor, fogAmt(vD)), a);
        #include <colorspace_fragment>
      }`,
  });
  const pool = new Mesh(new CircleGeometry(POOL.r - 0.2, 30).rotateX(-Math.PI / 2).scale(1.5, 1, 1), waterMat(0));
  pool.position.set(POOL.x, 0.05, POOL.z);
  g.add(pool);
  const lip = new Mesh(new PlaneGeometry(15, 7).rotateX(-Math.PI / 2), waterMat(0));
  lip.position.set(1, 0.04, 35.2);
  g.add(lip);
  for (const [x, w, h] of [[-3, 9, 46], [7, 5, 34]]) {
    const fall = new Mesh(new PlaneGeometry(w, h, 1, 1).translate(0, -h / 2, 0), waterMat(1));
    fall.position.set(x, 0.05, 38.6 - Math.abs(x) * 0.12);
    fall.renderOrder = 3;
    g.add(fall);
  }

  // The banyan. Kabirvad, one of the great ones, stands on an island in the Narmada.
  const banyan = new Group();
  const wood = [], BARK = '#7d5f49', crown = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283, k = 0.9 + r() * 0.5;
    wood.push(limb(new Vector3(Math.cos(a) * 2.5 * k, -1.4, Math.sin(a) * 2.5 * k), new Vector3(Math.cos(a + 0.5) * 1.1, 8.5, Math.sin(a + 0.5) * 1.1), 1.15, 0.85, i % 2 ? BARK : '#6b4f3e', r));
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283 + r() * 0.4, R = lerp(12, 17, r()), y0 = 7 + r() * 2;
    const p0 = new Vector3(Math.cos(a), y0, Math.sin(a)), p1 = new Vector3(Math.cos(a) * R * 0.45, y0 + 3.2, Math.sin(a) * R * 0.45), p2 = new Vector3(Math.cos(a + 0.12) * R, y0 + 4.6 + r() * 1.4, Math.sin(a + 0.12) * R);
    wood.push(limb(p0, p1, 0.95, 0.62, BARK, r), limb(p1, p2, 0.62, 0.28, BARK, r));
    crown.push([p2.x, p2.y + 1.2, p2.z, lerp(3.6, 5, r())], [p1.x * 1.4, p1.y + 3.6, p1.z * 1.4, lerp(4, 5.4, r())]);
    for (const q of [0.5, 0.78, 1]) {
      if (r() < 0.2) continue;
      const m = p1.clone().lerp(p2, q), foot = new Vector3(m.x + (r() - 0.5), 0.4, m.z + (r() - 0.5)), w = lerp(0.09, 0.3, r());
      wood.push(limb(foot, m, w * 1.25, w, '#8f7156', r, 5));
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, R = Math.sqrt(r()) * 12;
    crown.push([Math.cos(a) * R, 17.5 - R * 0.24 + r() * 2.4, Math.sin(a) * R, lerp(3.8, 5.6, r())]);
  }
  banyan.add(new Mesh(merge(wood), LIT));
  const leaf = paint(new IcosahedronGeometry(1, 1).scale(1, 0.72, 1), '#ffffff', 0.1, r);
  const crownMesh = new InstancedMesh(leaf, LIT, crown.length), o = new Object3D(), cc = new Color();
  crownMesh.frustumCulled = false;
  crown.forEach(([, y], i) => crownMesh.setColorAt(i, cc.set(['#5f9a45', '#4a8541', '#7bb04e', '#8fbf55'][i % 4]).offsetHSL(0, 0, (y - 15) * 0.008)));
  banyan.add(crownMesh);
  banyan.position.set(0, topY(0, -4) - 0.6, -4);
  g.add(banyan);
  let grown = -1;
  function grow(k) {
    if (Math.abs(k - grown) < 0.0005) return;
    grown = k;
    const w = smooth(0, 0.7, k);
    banyan.visible = k > 0.002;
    banyan.scale.set(lerp(0.15, 1, w), Math.max(0.01, w), lerp(0.15, 1, w));
    crown.forEach(([x, y, z, s], i) => {
      const q = clamp((k - 0.3 - (i / crown.length) * 0.32) / 0.38), b = q <= 0 ? 0.0001 : 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2;
      o.position.set(x, y, z); o.rotation.set(0, i * 1.7, 0); o.scale.setScalar(Math.max(0.0001, s * b)); o.updateMatrix();
      crownMesh.setMatrixAt(i, o.matrix);
    });
    crownMesh.instanceMatrix.needsUpdate = true;
  }
  grow(0);

  // Neighbours in the sky, and the cloud sea underneath.
  for (const [x, y, z, R, s] of [[-92, -6, -70, 15, 5], [98, 14, -96, 19, 8], [66, -20, 6, 8, 2], [-60, 22, -170, 13, 11]]) {
    const isl = new Mesh(islandGeo(R, s, 22), LIT);
    isl.position.set(x, y, z);
    g.add(isl);
    const t = scatter(roundTreeGeo(r), 7, (q) => { const a = r() * 6.3, d = r() * R * 0.62; q.position.set(x + Math.cos(a) * d, y + 0.8, z + Math.sin(a) * d); q.scale.setScalar(lerp(0.9, 1.7, r())); });
    g.add(t);
  }
  const puff = merge([[0, 0, 0, 1], [1.2, -0.16, 0.2, 0.74], [-1.15, -0.2, -0.1, 0.8], [0.3, 0.1, 0.9, 0.62]].map(([x, y, z, s]) => paint(new IcosahedronGeometry(s, 1).scale(1.25, 0.62, 1).translate(x, y, z), '#ffffff', 0.02, r)));
  const clouds = scatter(puff, small ? 60 : 120, (q) => {
    const a = r() * 6.283, d = lerp(40, 420, Math.sqrt(r()));
    q.position.set(Math.cos(a) * d, lerp(-62, -40, r()) - d * 0.03, Math.sin(a) * d - 60);
    if (q.position.z > 40 && Math.abs(q.position.x) < 190) return false; // keep the way in clear
    q.rotation.y = r() * 6.3;
    q.scale.setScalar(lerp(9, 27, r()));
    return ['#ffffff', '#ffeedd', '#ffdcc4'][Math.floor(r() * 3)];
  });
  g.add(clouds);

  // Visitors' trees.
  const CAP = 160, kinds = [roundTreeGeo(rng(11)), pineGeo(rng(12), '#3f7d5a'), palmGeo(rng(13)).scale(0.62, 0.62, 0.62), roundTreeGeo(rng(14), '#6b4a34', '#e8924a')];
  const beds = kinds.map((k) => { const m = new InstancedMesh(k, LIT, CAP); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(DynamicDrawUsage); g.add(m); return m; });
  const trees = [];
  const free = (x, z, gap) => {
    const d = Math.hypot(x, z);
    return d < RADIUS * 0.86 && Math.hypot(x, z + 4) > 5.5 && Math.hypot((x - POOL.x) / 1.5, z - POOL.z) > POOL.r + 0.5 && trees.every((t) => Math.hypot(t.x - x, t.z - z) > gap);
  };
  function put(x, z, kind, age = 0) {
    if (trees.length >= CAP) return false;
    const mesh = beds[kind], t = { x, z, kind, i: mesh.count++, age, rot: (x * 13.7 + z * 7.1) % 6.3, s: 0.85 + noise(x * 3, z * 3) * 0.6 };
    trees.push(t);
    pose(t);
    return true;
  }
  function pose(t) {
    const q = clamp(t.age / 0.9), b = 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2;
    o.position.set(t.x, topY(t.x, t.z) - 0.15, t.z); o.rotation.set(0, t.rot, 0); o.scale.setScalar(Math.max(0.001, t.s * b)); o.updateMatrix();
    beds[t.kind].setMatrixAt(t.i, o.matrix);
    beds[t.kind].instanceMatrix.needsUpdate = true;
  }

  const local = new Vector3();
  return {
    group: g, island, grow, trees,
    put: (x, z, kind) => put(x, z, kind, 9),
    // Plant at a world point, or anywhere sensible when no point is given.
    plant(world) {
      let x, z;
      if (world) {
        local.copy(world).sub(g.position); x = local.x; z = local.z;
        if (!free(x, z, 1.1)) return null;
      } else {
        for (let i = 0; i < 60; i++) {
          const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * RADIUS * 0.84;
          x = Math.cos(a) * d; z = Math.sin(a) * d;
          if (z > -8 && free(x, z, 3)) break;
          x = undefined;
        }
        if (x === undefined) return null;
      }
      const kind = Math.floor(Math.random() * kinds.length);
      return put(x, z, kind) ? { x, z, kind, at: new Vector3(x, topY(x, z), z).add(g.position) } : null;
    },
    update(time, dt) {
      for (const t of trees) if (t.age < 1) { t.age += dt; pose(t); }
      clouds.position.x = Math.sin(time * 0.02) * 12;
    },
  };
}
