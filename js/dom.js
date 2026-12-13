// Small DOM, date and text helpers used everywhere.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}
export const ext = { target: '_blank', rel: 'noopener' };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m) => MONTHS[+m - 1];
export const dateParts = (d) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(d || '')); return m ? { y: m[1], m: m[2], d: m[3] } : null; };
export const dayMonth = (d) => { const p = dateParts(d); return p ? [p.d && +p.d, monthName(p.m)].filter(Boolean).join(' ') : String(d || ''); };
export const prettyDate = (d) => { const p = dateParts(d); return p ? `${dayMonth(d)} ${p.y}` : String(d || ''); };
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const newestFirst = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
export function ago(ms) {
  const sec = (ms - Date.now()) / 1000;
  if (sec > -60) return 'just now';
  for (const [unit, size, until] of [['minute', 60, 3600], ['hour', 3600, 86400], ['day', 86400, 604800]]) if (sec > -until) return rtf.format(Math.round(sec / size), unit);
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export const slugify = (t) => String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
export const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// localStorage that never throws (private windows, blocked storage).
export const store = {
  get(key, fallback = null) { try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; } },
  set(key, value) { try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
};

// Unique tags of an entry (case-insensitive): [[key, label], ...]
export const tagsOf = (e) => {
  const seen = new Map();
  for (const t of [].concat(e.tags || [])) { const k = String(t).trim(); if (k && !seen.has(k.toLowerCase())) seen.set(k.toLowerCase(), k); }
  return [...seen.entries()];
};
