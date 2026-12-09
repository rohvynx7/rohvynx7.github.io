// Entry point: header nav, theme toggle, hash router (native back/forward, same tab).
import { NAME, SECTIONS } from './config.js';
import { getSettings, getEntries, getHome } from './content.js';
import { NavItems, Home, SectionPage, EntryPage, NotFound, Status, HomeSkeleton, SectionSkeleton, EntrySkeleton } from './components.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const root = document.documentElement;

// Theme
const themeBtn = document.getElementById('theme');
const paintTheme = () => themeBtn.setAttribute('title', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'}`);
const setTheme = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  paintTheme();
};
// The new theme grows out of the button as a circle (browsers without View Transitions switch instantly).
themeBtn.addEventListener('click', async () => {
  if (!document.startViewTransition) { setTheme(); return; }
  const r = themeBtn.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const t = document.startViewTransition(setTheme);
  try {
    await t.ready;
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
  } catch {}
});
paintTheme();

// Custom scrollbar: a hand-drawn line draws itself down the right edge as you scroll, ending in a tip that
// changes per page (pencil for DevLogs, and so on). Click or drag the right edge to scroll.
const rail = document.getElementById('rail');
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const TIPS = { // drawn with the tip point at (0,0)
  pencil: () => sv('g', { transform: 'rotate(-32)', 'data-lean': -32 },
    sv('path', { d: 'M0 0 L-3 -8 L3 -8 Z', fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }),
    sv('rect', { x: -3, y: -26, width: 6, height: 18, fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.1 }),
    sv('rect', { x: -3, y: -30, width: 6, height: 4, fill: 'var(--muted)', stroke: 'currentColor', 'stroke-width': 1.1 }),
    sv('path', { d: 'M0 0 L-0.9 -2.6 L0.9 -2.6 Z', fill: 'currentColor' })),
  nib: () => sv('g', { transform: 'rotate(-28)', 'data-lean': -28 },
    sv('path', { d: 'M0 0 L-3.2 -9 L0 -11 L3.2 -9 Z', fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }),
    sv('path', { d: 'M0 -3 V-9', stroke: 'currentColor', 'stroke-width': 0.8 }),
    sv('rect', { x: -3, y: -28, width: 6, height: 17, rx: 2, fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.1 })),
  vertex: () => sv('rect', { x: -3.5, y: -3.5, width: 7, height: 7, fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.3 }),
  ring: () => sv('circle', { r: 5, fill: 'var(--bg)', stroke: 'currentColor', 'stroke-width': 1.2 }),
  cross: () => sv('path', { d: 'M-5 0H5M0 -5V5', stroke: 'currentColor', 'stroke-width': 1.3 }),
  dot: () => sv('circle', { r: 3, fill: 'currentColor' }),
};
const TIP_FOR = { '': 'dot', devlogs: 'pencil', projects: 'cross', renders: 'vertex', research: 'ring', writings: 'nib' };
let tipName = 'dot', ink, tip, hit, railH = 0, railTick = false;
const px = (y) => 22 + 1.1 * Math.sin(y * 0.045) + 0.7 * Math.sin(y * 0.13 + 1); // slightly hand-drawn line
const buildRail = () => {
  railH = innerHeight;
  let d = '';
  for (let y = 12; y <= railH - 12; y += 5) d += `${d ? 'L' : 'M'}${px(y).toFixed(1)} ${y} `;
  ink = sv('path', { class: 'ink', d, fill: 'none', 'stroke-width': tipName === 'pencil' ? 1.6 : 1.3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
  tip = sv('g', { class: 'tip' }, TIPS[tipName]());
  hit = hit || Object.assign(document.createElement('div'), { className: 'hit' });
  spring.snap = true;
  rail.replaceChildren(sv('svg', {}, sv('path', { class: 'guide', d, fill: 'none', 'stroke-width': 1, 'stroke-dasharray': '1 5' }), ink, tip), hit);
  paintRail();
};
// The pencil chases the scroll position on a spring: it lags behind, catches up, slightly overshoots, then settles.
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring = { pos: 0, vel: 0, target: 0, running: false, last: 0, snap: true };
const K = 34, C = 5.6; // loose spring (damping ratio ~0.4): clear lag, a real overshoot, a couple of wobbles
const drawRail = () => {
  const p = Math.min(1, Math.max(0, spring.pos)), y = 12 + Math.min(1.012, Math.max(-0.012, spring.pos)) * (railH - 24);
  ink.setAttribute('stroke-dashoffset', 1 - p);
  const sway = Math.max(-9, Math.min(9, -spring.vel * 26)); // the tip swings sideways as it's dragged
  tip.setAttribute('transform', `translate(${(px(y) + (tip.firstElementChild.dataset.lean ? sway : 0)).toFixed(1)} ${y.toFixed(1)}) scale(${tip.firstElementChild.dataset.lean ? 1.3 : 1})`);
  const lean = tip.firstElementChild && tip.firstElementChild.dataset.lean;
  if (lean) tip.firstElementChild.setAttribute('transform', `rotate(${(+lean + Math.max(-26, Math.min(26, spring.vel * 100))).toFixed(1)})`);
};
const stepRail = (now) => {
  const dt = Math.min(0.033, (now - spring.last) / 1000 || 0.016); spring.last = now;
  spring.vel += (K * (spring.target - spring.pos) - C * spring.vel) * dt;
  spring.pos += spring.vel * dt;
  if (Math.abs(spring.target - spring.pos) < 0.0004 && Math.abs(spring.vel) < 0.004) { spring.pos = spring.target; spring.vel = 0; spring.running = false; }
  drawRail();
  if (spring.running) requestAnimationFrame(stepRail);
};
const paintRail = () => {
  railTick = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  rail.hidden = max <= 1;
  if (rail.hidden || !ink) return;
  spring.target = Math.min(1, Math.max(0, scrollY / max));
  if (spring.snap || calmMotion) { spring.pos = spring.target; spring.vel = 0; spring.snap = false; drawRail(); return; }
  if (!spring.running) { spring.running = true; spring.last = performance.now(); requestAnimationFrame(stepRail); }
};
const queueRail = () => { if (!railTick) { railTick = true; requestAnimationFrame(paintRail); } };
addEventListener('scroll', queueRail, { passive: true });
addEventListener('resize', () => { buildRail(); });
new ResizeObserver(queueRail).observe(document.body);
const railTo = (ev) => { spring.snap = true; scrollTo(0, Math.min(1, Math.max(0, (ev.clientY - 12) / (innerHeight - 24))) * (document.documentElement.scrollHeight - innerHeight)); };
rail.addEventListener('pointerdown', (ev) => { if (ev.target.className !== 'hit') return; ev.target.setPointerCapture(ev.pointerId); railTo(ev); });
rail.addEventListener('pointermove', (ev) => { if (ev.target.className === 'hit' && ev.target.hasPointerCapture(ev.pointerId)) railTo(ev); });
const setRail = (id) => { const t = TIP_FOR[id] || 'dot'; if (t !== tipName || !ink) { tipName = t; buildRail(); } queueRail(); };

// Header: slim and quiet once scrolled
const bar = document.querySelector('.bar');
const paintBar = () => bar.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', paintBar, { passive: true });
paintBar();

// Settings -> enabled sections (disabled ones are hidden everywhere)
let settings = null;
let enabled = [];
const lists = new Map();   // section id -> entries (kept, so revisiting a page is instant)
let homeData;              // undefined = not loaded yet, null = no home.json

async function loadSettings() {
  if (settings) return;
  try { settings = await getSettings(); } catch { return; }
  enabled = SECTIONS.filter((s) => settings && settings[s.id] && settings[s.id].enabled === true);
  loadAll(); // warm everything in the background
}
const loadSection = async (s) => { if (!lists.has(s.id)) lists.set(s.id, await getEntries(s.id, settings)); };
const loadHomeData = async () => { if (homeData === undefined) homeData = await getHome(); };
const loadAll = () => Promise.all([loadHomeData(), ...enabled.map(loadSection)]);

const paintNav = (activeId) => nav.replaceChildren(...NavItems(
  [{ id: '', label: 'Home', href: '#/' }, ...enabled.map((s) => ({ id: s.id, label: s.label, href: `#/${s.id}` }))],
  activeId));

// Build a page from loaded data. Returns null if something it needs hasn't loaded yet.
function build(id, slug, params) {
  if (!settings) return null;
  if (!id) {
    if (homeData === undefined || enabled.some((s) => !lists.has(s.id))) return null;
    const index = enabled.map((s) => { const l = lists.get(s.id); return { id: s.id, label: s.label, empty: s.empty, count: l.length, latest: l[0] && l[0].title }; });
    let latest = null; // newest dated entry across all enabled sections
    for (const sec of enabled) for (const e of lists.get(sec.id)) if (e.date && (!latest || String(e.date) > String(latest.date))) latest = { section: sec.label, title: e.title, date: e.date, href: `#/${sec.id}/${encodeURIComponent(e.slug)}` };
    return { view: Home(homeData, index, latest), title: NAME };
  }
  const section = enabled.find((s) => s.id === id);
  if (!section) return { view: NotFound(), title: NAME };
  if (!lists.has(id)) return null;
  const entries = lists.get(id);
  if (!slug) return { view: SectionPage(section, entries, params), title: `${section.label} — ${NAME}` };
  const entry = entries.find((e) => e.slug === decodeURIComponent(slug));
  return entry ? { view: EntryPage(section, entry, entries), title: `${entry.title} — ${NAME}` } : { view: NotFound(), title: NAME };
}

// Routing: #/  |  #/<section>  |  #/<section>/<slug>
let current = 0;
async function render() {
  const run = ++current;
  const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  const [, id = '', slug] = path.split('/');
  const params = new URLSearchParams(query);
  main.dataset.view = id ? 'page' : 'home';
  paintNav(id);
  window.scrollTo(0, 0);
  setRail(id);

  let built = build(id, slug, params);
  if (!built) {
    // Not loaded yet: show a silhouette of the page, then swap in the real thing.
    const known = SECTIONS.find((s) => s.id === id);
    main.replaceChildren(!id ? HomeSkeleton() : slug ? EntrySkeleton(known) : SectionSkeleton(known));
    await loadSettings();
    if (run !== current) return;
    if (settings) { await (id ? loadSection(enabled.find((s) => s.id === id) || { id }) : loadAll()).catch(() => {}); if (run !== current) return; }
    paintNav(id);
    built = build(id, slug, params);
  }
  if (!built) { main.replaceChildren(Status('Could not load site settings.')); return; }
  document.title = built.title;
  main.replaceChildren(built.view);
}
addEventListener('hashchange', render);
render();
