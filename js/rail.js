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
const TIP_FOR = { '': 'dot', devlogs: 'pencil', projects: 'cross', renders: 'vertex', research: 'ring', writings: 'nib', write: 'nib' };
const TOP = 104, END = 14; // clear of the header, so a tall tip never touches it
let tipName = 'dot', ink, tip, hit, railH = 0, railTick = false;
const px = (y) => 22 + 1.1 * Math.sin(y * 0.045) + 0.7 * Math.sin(y * 0.13 + 1); // slightly hand-drawn line
const buildRail = () => {
  railH = innerHeight;
  let d = '';
  for (let y = TOP; y <= railH - END; y += 5) d += `${d ? 'L' : 'M'}${px(y).toFixed(1)} ${y} `;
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
  const p = Math.min(1, Math.max(0, spring.pos)), y = TOP + Math.min(1.012, Math.max(-0.012, spring.pos)) * (railH - TOP - END);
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
const railTo = (ev) => { spring.snap = true; scrollTo(0, Math.min(1, Math.max(0, (ev.clientY - TOP) / (innerHeight - TOP - END))) * (document.documentElement.scrollHeight - innerHeight)); };
rail.addEventListener('pointerdown', (ev) => { if (ev.target.className !== 'hit') return; ev.target.setPointerCapture(ev.pointerId); railTo(ev); });
rail.addEventListener('pointermove', (ev) => { if (ev.target.className === 'hit' && ev.target.hasPointerCapture(ev.pointerId)) railTo(ev); });
export const setRail = (id) => { const t = TIP_FOR[id] || 'dot'; if (t !== tipName || !ink) { tipName = t; buildRail(); } queueRail(); };
