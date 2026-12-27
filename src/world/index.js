import {
  DirectionalLight, Fog, HemisphereLight, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { U, clamp, damp, smooth, track } from './lib.js';
import { ISLAND_S, ORBITAL_S, SKY_Y, liftY, riverX } from './path.js';
import { mood } from './palette.js';
import { makeRiver, makeSky, makeTerrain } from './ground.js';
import { makeAurora, makeGujarat, makeInnopolis, makeSnow } from './lands.js';
import { makeVoices } from './voices.js';
import { makeForest } from './forest.js';
import { makeCosmos } from './cosmos.js';
import { makeHome } from './home.js';
import { makeSeed } from './seed.js';
import { makeStars } from './stars.js';

// Camera: [story time, distance, x off river, height, look ahead, look x, look height]
const cam = track([
  [0.0, -58, 1.5, 4.6, 80, 0, 11],
  [0.6, -24, 0.5, 6, 80, 0, 11],
  [1.0, 34, -1, 7.5, 75, 0, 14],
  [1.5, 104, -2, 9, 70, 0, 19],
  [2.0, 226, 0, 13, 65, 2, 10],
  [2.5, 326, -4, 9.5, 74, 21, 9],
  [3.0, 470, -1, 9, 60, 0, 9],
  [3.5, 574, 0, 8.6, 50, 0, 9.6],
  [4.0, 672, 0, 8, 46, 0, 9],
  [4.2, 698, 0, 7.4, 42, 0, 11],
  [4.927, 846, 0, 7.4, 42, 0, 11],
  [5.0, 866, 0, 8, 60, 0, 12],
  [5.5, 1082, -3, 11, 50, 0, 13],
  [6.0, 1140, -20, 13, 70, 0, 22],
  [6.3, 1150, -22, 14, 70, 0, 34],
  [6.7, 1160, -22, 14, 70, 0, 34],
  [7.0, 1178, -22, 9, 90, 0, 6],
  [7.25, 1218, -20, 1, 90, 0, 4],
  [7.6, 1254, -8, 19, 78, 0, 8],
  [8.0, 1262, -2, 24, 70, 0, 7],
]);
const tick = () => new Promise((r) => setTimeout(r, 0));

export async function createWorld({ canvas, reduced = false, groups = [], onStars, onReady }) {
  const small = Math.min(innerWidth, innerHeight) < 640 || (navigator.hardwareConcurrency || 8) <= 4;
  const renderer = new WebGLRenderer({ canvas, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
  const scene = new Scene(), camera = new PerspectiveCamera(52, 1, 0.5, 1900);
  scene.fog = new Fog('#000', 60, 240);
  U.uFogColor.value = scene.fog.color;
  const hemi = new HemisphereLight(), sun = new DirectionalLight();
  scene.add(hemi, sun, sun.target);

  const sky = makeSky(), river = makeRiver(), seed = makeSeed(), stars = makeStars(groups);
  const aurora = makeAurora(), snow = makeSnow(small);
  scene.add(sky.sky, sky.stars, aurora.group, river.mesh, seed.group, seed.trail, snow.mesh, stars.group, ...makeTerrain(small));

  // Each land only exists on the GPU's to-do list while you are near it.
  const lands = {};
  const RANGE = { gujarat: [-1, 2.55], innopolis: [1.45, 3.35], voices: [2.55, 4.3], forest: [3.3, 5.35], cosmos: [4.55, 8.1], home: [5.2, 8.1] };
  const add = (name, land) => { lands[name] = land; land.group.visible = false; scene.add(land.group); };
  add('gujarat', makeGujarat(small));

  let W = 1, H = 1, dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75);
  let sized = '';
  function resize() {
    // The canvas is as tall as the largest viewport, so a hiding address bar changes nothing.
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, key = `${w}x${h}@${dpr}`;
    if (key === sized) return;
    sized = key; W = w; H = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < H ? 64 : 52;
    // Slide the scene out from under the text: right on wide screens, up on tall ones.
    if (W > 860) camera.setViewOffset(W, H, -W * 0.17, 0, W, H);
    else camera.setViewOffset(W, H, 0, H * 0.17, W, H);
    camera.updateProjectionMatrix();
    U.uH.value = (H * dpr * 0.5) * camera.projectionMatrix.elements[5];
    sky.su.px.value = dpr;
    dirty = true;
  }

  let target = 0, t = 0, tree = -1, group = -1, time = 0, dirty = true, awake = 0, paused = false, frozen = reduced, running = false, last = 0;
  const pointer = new Vector2(), soft = new Vector2(), look = new Vector3(), pos = new Vector3(), v = new Vector3(), seedAt = new Vector3();
  const focus = new Vector3(), fwd = new Vector3(), side = new Vector3(), up = new Vector3();
  let focusW = 0;

  function place(dt) {
    const [s, cx, cy, ahead, lx, ly] = cam(t);
    soft.x = damp(soft.x, pointer.x, 3, dt); soft.y = damp(soft.y, pointer.y, 3, dt);
    pos.set(riverX(s) * 0.9 + cx + soft.x * 1.6, liftY(s) + cy - soft.y * 0.9, -s);
    look.set(riverX(s + ahead) + lx, liftY(s + ahead) + ly, -(s + ahead));

    // Turn toward whatever the chapter is about.
    let w = 0;
    if (lands.forest && t > 4.02 && t < 5) {
      const p = lands.forest.spots[clamp(tree, 0, 5)];
      v.set(p.x, p.y + 12, p.z);
      w = smooth(4.04, 4.2, t) * smooth(5, 4.93, t) * (tree >= 0 ? 0.86 : 0);
    } else if (t > 5) {
      v.set(riverX(ORBITAL_S), liftY(ORBITAL_S) + 13, -ORBITAL_S);
      w = smooth(5.12, 5.4, t) * smooth(5.86, 5.62, t);
      const h = smooth(6.95, 7.3, t);
      if (h > 0) { v.set(0, SKY_Y + 9, -ISLAND_S); w = h; }
    }
    if (w > 0) focus.lerp(v, focusW < 0.01 ? 1 : 1 - Math.exp(-3.2 * dt));
    focusW = damp(focusW, w, 5, dt);
    if (focusW > 0.001) look.lerp(focus, focusW);
    camera.position.copy(pos);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  function frame(dt) {
    const snap = reduced ? 10 : dt; // reduced motion: arrive, don't travel
    t = reduced ? target : damp(t, target, 3.4, dt);
    if (!frozen) time += dt;
    U.uTime.value = time;
    place(snap);

    const m = mood(t), f = scene.fog;
    f.color.copy(m.hor); f.near = m.near; f.far = m.far;
    U.uFogNear.value = m.near; U.uFogFar.value = m.far;
    for (const k of ['top', 'mid', 'hor', 'sun']) sky.u[k].value.copy(m[k]);
    sky.u.sunDir.value.copy(m.sunDir); sky.u.sunI.value = m.sunI; sky.u.disc.value = m.disc; sky.u.neb.value = m.neb;
    sky.su.k.value = m.stars; sky.stars.visible = m.stars > 0.01;
    for (const k of ['deep', 'shine', 'hor', 'mid']) river.u[k].value.copy(m[k]);
    hemi.color.copy(m.hemiS); hemi.groundColor.copy(m.hemiG); hemi.intensity = m.hemiI;
    sun.color.copy(m.dir); sun.intensity = m.dirI;
    sun.target.position.copy(camera.position);
    sun.position.set(camera.position.x + 60, camera.position.y + 70, camera.position.z + 42);
    sky.sky.position.copy(camera.position); sky.stars.position.copy(camera.position);
    aurora.k.value = smooth(1.75, 2.2, t) * smooth(3.15, 2.8, t);
    aurora.group.visible = aurora.k.value > 0.01; aurora.group.position.set(camera.position.x, 0, camera.position.z);
    snow.k.value = smooth(1.85, 2.15, t) * smooth(3.05, 2.85, t); snow.mesh.visible = snow.k.value > 0.01;

    for (const name in lands) {
      const on = t > RANGE[name][0] && t < RANGE[name][1];
      lands[name].group.visible = on;
      if (!on) continue;
      if (name === 'gujarat') lands[name].update(time, soft.x);
      else if (name === 'forest') lands[name].update(time, snap, t > 4.05 && t < 4.99 ? tree : -1);
      else lands[name].update(time, dt);
    }

    // The seed flies ahead, circles what matters, then goes to ground and grows.
    const land = smooth(7.12, 7.42, t), high = smooth(6, 6.25, t) * smooth(6.95, 6.75, t);
    camera.getWorldDirection(fwd); side.crossVectors(fwd, camera.up).normalize(); up.crossVectors(side, fwd);
    seedAt.copy(camera.position).addScaledVector(fwd, 15)
      .addScaledVector(side, Math.sin(time * 0.6) * 1.8 + soft.x * 2.4 + (t > 5 && t < 6 ? 2.6 : 0) - (W > 860 ? high * 6.4 : 0))
      .addScaledVector(up, -2.7 + Math.sin(time * 1.15) * 0.6 - soft.y * 1.3 - (t > 5 && t < 6 ? 1.2 : 0) - (W > 860 ? high * 2 : 0));
    if (land > 0) {
      const a = (1 - land) * 5, R = (1 - land) * 12;
      v.set(Math.cos(a) * R, SKY_Y + 2.2 + (1 - land) * 13, -ISLAND_S + 4 + Math.sin(a) * R);
      seedAt.lerp(v, land);
    }
    const grow = reduced ? (t > 7.3 ? 1 : 0) : smooth(7.4, 7.74, t);
    if (lands.home) lands.home.grow(grow);
    seed.update(time, snap, seedAt, 1 - smooth(0.02, 0.2, grow));

    const sky2 = stars.update(snap, group, group < 0 ? 0 : 1, camera, W, H, soft);
    onStars?.(group, sky2.alpha, sky2.xy);

    renderer.render(scene, camera);
  }

  // Pick a sharpness this GPU can hold: time a few real frames, then size to fit.
  const probe = new Uint8Array(4), gl = renderer.getContext();
  const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
  function calibrate(budget = 12) {
    // The best of several: the first few run while the GPU is still waking up.
    let ms = Infinity;
    for (let i = 0; i < 7; i++) {
      const from = performance.now();
      frame(0); finish();
      ms = Math.min(ms, performance.now() - from);
    }
    if (ms > budget) { dpr = Math.max(Math.min(1, dpr), dpr * Math.sqrt(budget / ms)); resize(); }
    return ms;
  }
  // Then keep watch. A step down has to earn its place: if frames don't get faster,
  // something else is setting the pace (battery saver, a 30 Hz screen), so put it back.
  let times = [], before = 0, held = false;
  function adapt(ms) {
    if (held || times.push(ms) < 50) return;
    const mid = times.sort((a, b) => a - b)[25];
    times = [];
    if (before) {
      if (mid > before.mid * 0.88) { dpr = before.dpr; held = true; resize(); frame(0); }
      before = 0;
    } else if (mid > 22 && dpr > 0.8) { before = { mid, dpr }; dpr = Math.max(0.8, dpr * 0.8); resize(); frame(0); }
  }
  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    const ms = now - last; last = now;
    if (paused || document.hidden) return;
    if (frozen && !dirty && now > awake && Math.abs(target - t) < 0.0004) return;
    dirty = false;
    frame(Math.min(ms, 100) / 1000);
    if (ms < 250) adapt(ms);
  }

  const ray = new Raycaster();
  function pick(x, y) {
    ray.setFromCamera(v2.set((x / W) * 2 - 1, -(y / H) * 2 + 1), camera);
    if (lands.forest && t > 4.05 && t < 5) { const h = ray.intersectObjects(lands.forest.hits)[0]; if (h) return { kind: 'tree', index: h.object.userData.tree }; }
    if (lands.cosmos && t > 5.2 && t < 5.85) { if (ray.intersectObject(lands.cosmos.target)[0]) return { kind: 'measure' }; }
    if (lands.home && t > 7.5) { const h = ray.intersectObject(lands.home.island)[0]; if (h && h.face.normal.y > 0.4) return { kind: 'ground', point: h.point }; }
    return null;
  }
  const v2 = new Vector2();

  const api = {
    go(next, treeIndex, groupIndex = -1) {
      if (next !== target || treeIndex !== tree || groupIndex !== group) awake = Math.max(awake, performance.now() + 1500);
      target = next; tree = treeIndex; group = groupIndex; dirty = true;
    },
    pointer(x, y) { if (!reduced) { pointer.set((x / W) * 2 - 1, (y / H) * 2 - 1); } },
    pick,
    measure() { lands.cosmos?.measure(); awake = performance.now() + 5000; },
    plant(p) { awake = performance.now() + 1500; return lands.home?.plant(p); },
    restore: (list) => list.forEach(([x, z, k]) => lands.home.put(x, z, k)),
    trees: () => (lands.home?.trees || []).map((q) => [+q.x.toFixed(1), +q.z.toFixed(1), q.kind]),
    pause(p) { paused = p; dirty = true; },
    freeze(f) { frozen = f; dirty = true; },
    info: () => ({ t, dpr, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    step(dt = 0.016, n = 1) { for (let i = 0; i < n; i++) frame(dt); },
  };

  resize();
  addEventListener('resize', resize);
  target = t = 0;
  running = true;
  frame(0.016);
  const cost = calibrate();
  onReady?.(api);
  requestAnimationFrame((n) => { last = n; loop(n); });

  // Grow the rest between frames so the first view is never held up.
  for (const [name, make] of [['innopolis', makeInnopolis], ['voices', makeVoices], ['forest', makeForest], ['cosmos', makeCosmos], ['home', makeHome]]) {
    await tick();
    const land = make(small);
    add(name, land);
    land.group.visible = true;
    await renderer.compileAsync(land.group, camera, scene).catch(() => {});
    dirty = true;
  }

  if (import.meta.env.DEV) Object.assign(api, { scene, renderer, camera, lands, finish, cost, calibrate });
  return api;
}
