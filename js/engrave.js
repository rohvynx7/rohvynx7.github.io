// Everything drawn as carved lines, like the home page moon: real moon phases for dates, a planet for each commenter, the like heart.
// One idea throughout: a line's thickness is its brightness.
const NS = 'http://www.w3.org/2000/svg';
export const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids);
  return el;
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// A sphere of radius 50 as bowed lines. bright(x, y, z) -> 0..1 for each point (x right, y up, z towards you).
// dark = bright areas get more ink (white on black); light = bright areas get less (black on white).
function globe({ lines, tilt = 20, bow = 0.22, bright }) {
  const a = (tilt * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const steps = Math.max(8, Math.round(lines * 1.3));
  const out = { dark: '', light: '' };
  // Groove edges: straight at the limb, bulging towards the viewer in the middle. Each line fills part of the space between two edges.
  const edge = (u, i) => {
    const v = Math.sin(((i / lines) * 2 - 1) * 1.42), rise = 1 - u * u - v * v;
    return rise > 0 ? v + bow * Math.sqrt(rise * (1 - v * v)) : v;
  };
  for (let i = 0; i < lines; i++) {
    const mid = Math.sin((((i + 0.5) / lines) * 2 - 1) * 1.42), half = Math.sqrt(1 - mid * mid);
    const up = { dark: [], light: [] }, down = { dark: [], light: [] };
    for (let j = 0; j <= steps; j++) {
      const u = -Math.cos((j / steps) * Math.PI) * half, lo = edge(u, i), hi = Math.max(lo, edge(u, i + 1)), v = (lo + hi) / 2;
      const x = u * cos + v * sin, y = v * cos - u * sin;
      const b = clamp(bright(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))));
      const px = (u * 50).toFixed(1), py = -v * 50;
      for (const [mode, t] of [['dark', 0.1 + 0.8 * b], ['light', 0.84 - 0.74 * b]]) {
        const w = (t * (hi - lo) * 50) / 2;
        up[mode].push(`${px} ${(py - w).toFixed(2)}`); down[mode].unshift(`${px} ${(py + w).toFixed(2)}`);
      }
    }
    for (const m of ['dark', 'light']) out[m] += `M${up[m].join('L')}L${down[m].join('L')}Z`;
  }
  return { ...out, tilt };
}

let clipId = 0;
const ball = ({ dark, light, tilt }, size, extra = []) => {
  const id = `c${clipId++}`;
  return s('svg', { class: 'ball', viewBox: '-52 -52 104 104', width: size, height: size, 'aria-hidden': 'true' },
    s('clipPath', { id }, s('circle', { r: 50 })),
    s('g', { 'clip-path': `url(#${id})` }, s('g', { transform: `rotate(${tilt})` },
      s('path', { class: 'on-dark', d: dark }), s('path', { class: 'on-light', d: light }))),
    ...extra);
};

// --- The moon on a given date (Meeus, low precision: right to well within an hour or so) ---
const rad = Math.PI / 180;
// Angle between sun and moon seen from earth: 0 new, 90 first quarter, 180 full, 270 last quarter.
const elongation = (ms) => {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const D = (297.8501921 + 445267.1114034 * T) * rad, M = (357.5291092 + 35999.0502909 * T) * rad, N = (134.9633964 + 477198.8675055 * T) * rad;
  const e = D / rad + 6.289 * Math.sin(N) - 2.1 * Math.sin(M) + 1.274 * Math.sin(2 * D - N) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * N) + 0.11 * Math.sin(D);
  return ((e % 360) + 360) % 360;
};
export function phaseOn(date) {
  const day = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(day)) return null;
  const a = elongation(day), b = elongation(day + 86400000), angle = elongation(day + 43200000);
  const passes = (t) => (((t - a) % 360) + 360) % 360 < (((b - a) % 360) + 360) % 360;
  const name = passes(0) ? 'New moon' : passes(90) ? 'First quarter' : passes(180) ? 'Full moon' : passes(270) ? 'Last quarter'
    : angle < 90 ? 'Waxing crescent' : angle < 180 ? 'Waxing gibbous' : angle < 270 ? 'Waning gibbous' : 'Waning crescent';
  return { angle, name, lit: (1 - Math.cos(angle * rad)) / 2 };
}

// The dark seas on the moon's near side, roughly where they really are: x, y, radius, depth.
const SEAS = [[-0.28, 0.52, 0.32, 0.55], [0.28, 0.45, 0.2, 0.5], [0.45, 0.14, 0.24, 0.6], [-0.66, 0.2, 0.34, 0.5], [-0.3, -0.34, 0.24, 0.45],
  [-0.6, -0.4, 0.13, 0.5], [0.76, 0.29, 0.11, 0.55], [0.68, -0.06, 0.17, 0.4], [0.5, -0.27, 0.11, 0.4], [-0.02, 0.22, 0.14, 0.3]];
const albedo = (x, y) => {
  let v = 1;
  for (const [a, b, r, d] of SEAS) v -= d * smooth(r * 1.25, r * 0.45, Math.hypot(x - a, (y - b) * 1.08));
  const tycho = Math.hypot(x + 0.1, y + 0.67), ray = Math.abs(Math.sin(Math.atan2(y + 0.67, x + 0.1) * 5 + 1)) ** 6;
  v += 0.25 * ray * smooth(0.9, 0.08, tycho) - 0.45 * smooth(0.05, 0.02, tycho);
  return clamp(v, 0.2, 1);
};
const made = new Map(); // same phase and size = same drawing
export function Moon(date, size = 44) {
  const p = phaseOn(date);
  if (!p) return null;
  const lines = Math.round(clamp(size / 4.6, 7, 34)), step = size > 80 ? 1 : 6, angle = Math.round(p.angle / step) * step;
  const key = `${angle}/${lines}`;
  if (!made.has(key)) {
    const lx = Math.sin(angle * rad), lz = -Math.cos(angle * rad);
    made.set(key, globe({ lines, bright: (x, y, z) => smooth(-0.02, 0.3, x * lx + z * lz) * (size > 80 ? albedo(x, y) : 0.45 + 0.55 * albedo(x, y)) }));
  }
  return ball(made.get(key), size, [s('circle', { class: 'limb', r: 50.5, fill: 'none' })]);
}

// --- A planet grown from a name: the same name always gets the same one ---
const seeded = (str) => { let a = 2166136261; for (const ch of str) a = Math.imul(a ^ ch.codePointAt(0), 16777619); return () => { a = Math.imul(a ^ (a >>> 15), 2246822507); a = Math.imul(a ^ (a >>> 13), 3266489909); return ((a ^= a >>> 16) >>> 0) / 4294967296; }; };
export function Planet(name, size = 44) {
  const r = seeded(String(name).trim().toLowerCase() || '?');
  const tilt = r() * 70 - 35, bands = 2 + r() * 7, shift = r() * 6, swirl = r() * 2.4, storm = [r() - 0.5, r() - 0.5, 0.12 + r() * 0.2], ringed = r() < 0.38, depth = 0.25 + r() * 0.45;
  const bright = (x, y, z) => {
    const band = 1 - depth * (0.5 + 0.5 * Math.sin(y * bands * 2 + shift + swirl * Math.sin(x * 2.2 + shift)));
    const spot = 1 - 0.7 * smooth(storm[2], storm[2] * 0.6, Math.hypot(x - storm[0], (y - storm[1]) * 1.6));
    return smooth(-0.25, 0.75, -0.5 * x + 0.45 * y + 0.72 * z) * band * spot;
  };
  const el = ball(globe({ lines: Math.round(clamp(size / 4.4, 7, 22)), tilt, bow: 0.3, bright }), size);
  if (ringed) {
    el.firstElementChild.nextElementSibling.setAttribute('transform', 'scale(.72)');
    const ring = (d) => s('path', { class: 'ring', d, fill: 'none', transform: `rotate(${tilt - 14})` });
    el.append(ring('M-36 -3.5A50 11 0 1 0 36 -3.5'), ring('M-38 2A43 8 0 0 0 38 2'));
  }
  return el;
}

// --- The like heart: carved lines that thicken from the bottom up when liked ---
export function Heart(size = 26) {
  const id = `c${clipId++}`, d = 'M0 42C-30 20 -46 4 -46 -15C-46 -32 -33 -42 -20 -42C-11 -42 -4 -37 0 -29C4 -37 11 -42 20 -42C33 -42 46 -32 46 -15C46 4 30 20 0 42Z';
  const n = 8, rows = Array.from({ length: n }, (_, i) => s('path', { d: `M-50 ${(-37 + i * 10.6).toFixed(1)}Q0 ${(-31 + i * 10.6).toFixed(1)} 50 ${(-37 + i * 10.6).toFixed(1)}`, style: `--i:${n - 1 - i}` }));
  return s('svg', { class: 'heart', viewBox: '-52 -50 104 100', width: size, height: size, 'aria-hidden': 'true' },
    s('clipPath', { id }, s('path', { d })), s('g', { 'clip-path': `url(#${id})`, fill: 'none' }, ...rows), s('path', { class: 'edge', d, fill: 'none' }));
}

// The paper boat from the home page.
export const Boat = (size = 22) => s('svg', { class: 'boat', viewBox: '-28 -26 56 38', width: size, height: (size * 38) / 56, 'aria-hidden': 'true' },
  s('path', { d: 'M-26 0H26L13 10H-13ZM-13 0L0 -24L13 0M0 -24V0' }));
