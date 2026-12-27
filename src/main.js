const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

const body = document.body;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const chapters = $$('.chapter'), projects = $$('.project'), LAST = chapters.length - 1;
const IDS = chapters.map((c) => c.id), PROJECTS = IDS.indexOf('projects'), SKILLS = IDS.indexOf('skills');
const groups = $$('.constellation'), stars = groups.map((g) => [...g.querySelectorAll('li')]);
let world = null, flat = false, vh = innerHeight, boxes = [], stops = [], t = 0;

// ------------------------------------------------ scroll position -> story time
function measureLayout() {
  vh = innerHeight;
  const y = scrollY;
  boxes = chapters.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top + y, h: r.height, panel: el.querySelector('.panel') }; });
  stops = projects.map((el) => { const r = el.getBoundingClientRect(); return r.top + y + r.height / 2; });
  // Panels taller than a short screen pin by their bottom edge, so nothing is cut off.
  boxes.forEach(({ panel }) => { if (panel) panel.style.top = flat ? '' : `${Math.min(0, vh - panel.offsetHeight)}px`; });
  read();
}

const line = $('#route-line'), seedDot = $('#route-seed'), routeLen = line.getTotalLength(), links = $$('.route a');
let shown = -1, skyTop = 0;

function read() {
  const mid = scrollY + vh / 2;
  let i = 0;
  while (i < LAST && mid >= boxes[i + 1].top) i++;
  const b = boxes[i];
  // First and last chapters lose half a screen: there is nothing to scroll beyond them.
  const p = i === 0 ? scrollY / (b.h - vh / 2) : i === LAST ? (mid - b.top) / (b.h - vh / 2) : (mid - b.top) / b.h;
  t = i + clamp(p);

  // The skills chapter holds one night sky still while its constellations change.
  let group = -1;
  if (i === SKILLS) {
    const into = (mid - b.top) / vh, left = (b.top + b.h - mid) / vh, pin = clamp((scrollY - b.top) / (b.h - vh));
    const open = Math.min(groups.length - 1, Math.floor(pin * groups.length));
    if (into > 0.42 && left > 0.42) group = open;
    t = i + (into < 0.5 ? into * 0.6 : left < 0.5 ? 1 - left * 0.6 : 0.3 + 0.4 * pin);
    // Where the pinned panel really is: on short windows it sits partly above the screen.
    skyTop = Math.min(Math.max(b.top - scrollY, parseFloat(b.panel.style.top) || 0), b.top + b.h - b.panel.offsetHeight - scrollY);
    groups.forEach((g, k) => { g.classList.toggle('on', k === open); g.querySelector('button').setAttribute('aria-current', k === open); });
  }

  let tree = -1;
  if (i === PROJECTS && mid > stops[0] - vh * 0.5) tree = stops.reduce((best, s, k) => (Math.abs(s - mid) < Math.abs(stops[best] - mid) ? k : best), 0);

  if (!flat) {
    boxes.forEach((c, k) => {
      if (!c.panel || Math.abs(k - i) > 1) return;
      const a = k === 0 ? 1 - smooth(0.34, 0.8, scrollY / (c.h - vh / 2)) : smooth(0.2, 0.53, (mid - c.top) / vh) * smooth(0.18, 0.5, (c.top + c.h - mid) / vh);
      c.panel.style.opacity = a.toFixed(3);
      c.panel.style.pointerEvents = a < 0.4 ? 'none' : '';
    });
  }
  if (i !== shown) {
    shown = i;
    body.dataset.chapter = i;
    links.forEach((l, k) => (k === i ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
  }
  const at = line.getPointAtLength(clamp(p > 0.5 && i < LAST ? i + (p - 0.5) : i === LAST ? LAST : i, 0, LAST) / LAST * routeLen);
  seedDot.setAttribute('cx', at.x); seedDot.setAttribute('cy', at.y);
  world?.go(reduced ? (i === PROJECTS ? t : i + (i === LAST ? 0.95 : i ? 0.5 : 0.2)) : t, tree, group);
}

const groupAt = (k) => boxes[SKILLS].top + (boxes[SKILLS].h - vh) * ((k + 0.5) / groups.length);
function restAt(i) {
  const b = boxes[i];
  if (i === 0) return 0;
  if (i === PROJECTS) return b.top - vh * 0.1;
  if (i === SKILLS) return groupAt(0);
  if (i === LAST) return b.top + b.h - vh;
  return b.top + b.h / 2 - vh / 2;
}
const goTo = (y) => scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || flat) return;
  const i = IDS.indexOf(a.hash.slice(1));
  if (i < 0) return;
  e.preventDefault();
  short.close();
  history.replaceState(null, '', a.hash);
  goTo(restAt(i));
  if (a.classList.contains('skip') || a.id === 'short-contact') $('#form input').focus({ preventScroll: true });
});
// Tabbing to something hidden brings its chapter into view.
document.addEventListener('focusin', (e) => {
  const panel = e.target.closest?.('.panel');
  if (panel && !flat && +panel.style.opacity < 0.5 && e.target.matches(':focus-visible')) goTo(restAt(chapters.indexOf(panel.parentElement)));
});

let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; read(); }); } }, { passive: true });
addEventListener('resize', measureLayout);

// ------------------------------------------------ skills
groups.forEach((g, k) => g.querySelector('button').addEventListener('click', () => { if (!flat) goTo(groupAt(k)); }));
$('#short-skills').append(...groups.map((g, k) => {
  const li = document.createElement('li'), name = document.createElement('span'), list = document.createElement('div');
  name.textContent = g.querySelector('button').textContent;
  list.textContent = stars[k].map((s) => s.textContent).join(', ');
  li.append(name, list);
  return li;
}));
// The world reports where each star is on screen; its label follows.
function follow(group, alpha, xy) {
  if (group < 0 || innerWidth <= 860) return;
  stars[group][0].parentElement.style.opacity = alpha.toFixed(3);
  stars[group].forEach((el, i) => { el.style.transform = `translate3d(${xy[i][0].toFixed(1)}px, ${(xy[i][1] - skyTop).toFixed(1)}px, 0)`; });
}

// ------------------------------------------------ short version, motion, form
const short = $('#short');
$('#open-short').addEventListener('click', () => { short.showModal(); world?.pause(true); });
short.addEventListener('close', () => world?.pause(false));
short.addEventListener('click', (e) => { if (e.target === short) short.close(); });

const motion = $('#motion');
let still = reduced;
const label = () => { motion.textContent = still ? 'Play motion' : 'Pause motion'; motion.setAttribute('aria-pressed', still); };
motion.addEventListener('click', () => { still = !still; label(); world?.freeze(still); });
label();

$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, out = $('#sent'), btn = form.querySelector('button');
  btn.disabled = true; out.textContent = 'Sending…';
  try {
    const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(r.status);
    form.reset(); out.textContent = 'Sent. Thank you, I’ll write back.';
  } catch {
    out.textContent = 'That didn’t send. Try again, or message me on LinkedIn.';
  }
  btn.disabled = false;
});

// ------------------------------------------------ touching the world
const KEY = 'jr-grove', count = $('#count');
const grove = { load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }, save(l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode */ } } };
function tell(n, extra = '') { count.textContent = n ? `${n} ${n === 1 ? 'tree' : 'trees'} in your grove${extra}` : ''; }
function plant(point) {
  const done = world?.plant(point);
  if (!done) { if (!point) tell(world.trees().length, '. It’s full!'); return; }
  const list = world.trees();
  grove.save(list); tell(list.length);
}
$('#plant').addEventListener('click', () => plant());
$('#measure').addEventListener('click', () => world?.measure());

const solid = 'a,button,input,textarea,label,dialog,h1,h2,h3,p,li,dl';
let over = null;
addEventListener('pointermove', (e) => {
  world?.pointer(e.clientX, e.clientY);
  if (e.pointerType === 'touch' || over) return;
  over = requestAnimationFrame(() => { over = null; body.style.cursor = world?.pick && !e.target.closest?.(solid) && world.pick(e.clientX, e.clientY) ? 'pointer' : ''; });
}, { passive: true });
addEventListener('click', (e) => {
  if (!world || e.target.closest(solid)) return;
  const hit = world.pick(e.clientX, e.clientY);
  if (!hit) return;
  if (hit.kind === 'tree') goTo(stops[hit.index] - vh / 2);
  if (hit.kind === 'measure') world.measure();
  if (hit.kind === 'ground') plant(hit.point);
});

// ------------------------------------------------ start
measureLayout();
document.fonts?.ready.then(measureLayout);
// A link straight to a chapter should land where that chapter settles.
function landOnHash() {
  measureLayout();
  const i = IDS.indexOf(location.hash.slice(1));
  if (i > 0 && !flat) requestAnimationFrame(() => scrollTo({ top: restAt(i), behavior: 'instant' }));
}
addEventListener('load', landOnHash);
addEventListener('hashchange', landOnHash);

function plain() {
  flat = true;
  body.classList.add('flat');
  $$('.panel').forEach((p) => p.removeAttribute('style'));
  measureLayout();
}
async function boot() {
  if (new URLSearchParams(location.search).has('plain')) return plain();
  try {
    const { createWorld } = await import('./world/index.js');
    // The letters in the canyon are drawn with the page font.
    await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1200))]);
    world = await createWorld({
      canvas: $('#world'), reduced, groups: stars.map((s) => s.length), onStars: follow,
      onReady: (w) => { world = w; body.classList.add('ready'); read(); },
    });
    const saved = grove.load();
    if (saved.length) { world.restore(saved); tell(saved.length); }
    if (still) world.freeze(true);
    read();
    if (import.meta.env.DEV) window.__world = world;
  } catch (err) {
    console.warn('3D is unavailable, showing the plain page.', err);
    plain();
  }
}
// Let the words paint first; the world follows a moment later.
requestAnimationFrame(() => setTimeout(boot, 0));
