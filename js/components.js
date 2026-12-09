// Small DOM helpers and reusable page components.
import { GITHUB, LINK_INKS } from './config.js';

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
}

export const Back = (href, text) => h('a', { class: 'back', href }, `← ${text}`);
export const Empty = (msg) => h('p', { class: 'empty' }, msg);
// Placeholders shown while content loads: same shape as the real page, so nothing jumps.
const bar = (w, cls = '') => h('span', { class: `sk ${cls}`.trim(), style: `width:${w}` });
export const HomeSkeleton = () => h('div', { class: 'home', 'aria-busy': 'true' },
  h('section', { class: 'hero' }, h('div', { class: 'hero-text' },
    bar('7rem', 'role'),
    h('h1', {}, h('span', {}, 'Rohit'), h('span', { class: 'out' }, 'Karki')),
    bar('min(18rem,70%)', 'tag'),
    h('p', { class: 'links' }, h('a', { href: GITHUB, ...ext }, 'GitHub')))),
  h('section', { class: 'about' }, bar('4rem'), h('div', { class: 'prose' }, bar('100%', 'line'), bar('92%', 'line'), bar('60%', 'line'))));
export const SectionSkeleton = (section) => h('div', { class: 'page', 'aria-busy': 'true' },
  h('h2', {}, section ? section.label : ''),
  h('div', { class: 'toolbar' }, h('span', { class: 'search' })),
  h('ul', { class: 'entries' }, [0, 1, 2].map(() => h('li', { class: 'skrow' }, bar('5rem'), h('span', {}, bar('55%', 'line'), bar('80%', 'line'))))));
export const EntrySkeleton = (section) => h('div', { class: 'page', 'aria-busy': 'true' },
  section ? Back(`#/${section.id}`, section.label) : null, bar('70%', 'title-sk'), bar('6rem'),
  h('div', { class: 'body' }, bar('100%', 'line'), bar('96%', 'line'), bar('84%', 'line')));
export const Status = (msg) => h('p', { class: 'status' }, msg);

export function NavItems(items, activeId) {
  return items.map((i) => h('li', {}, h('a', { href: i.href, 'aria-current': i.id === activeId ? 'page' : null }, i.label)));
}

const ext = { target: '_blank', rel: 'noopener' };
// **text** in home.json prose becomes a highlighted span.
const rich = (str) => String(str).split(/\*\*(.+?)\*\*/g).map((t, i) => (i % 2 ? h('span', { class: 'hl' }, t) : t));

// Home: hero (name, role, tagline) -> about -> index of enabled sections. Optional parts render only when real data exists.
export function Home(home, index = [], latest = null) {
  const d = home || {};
  const about = [].concat(d.about || []).filter(Boolean);
  const stack = (d.stack || []).filter((g) => g && g.label && g.items && g.items.length);
  const links = [{ label: 'GitHub', url: GITHUB }, ...((d.links || []).filter((l) => l && l.url && l.label))];
  return h('div', { class: 'home' },
    h('section', { class: 'hero' }, h('div', { class: 'hero-text' },
      d.role ? h('p', { class: 'role' }, d.role) : null,
      h('h1', {}, h('span', {}, 'Rohit'), h('span', { class: 'out' }, 'Karki')),
      d.tagline ? h('p', { class: 'tagline' }, d.tagline) : null,
      h('p', { class: 'links' }, links.map((l) => h('a', { href: l.url, ...ext }, l.label))),
      latest ? h('p', { class: 'latest-line' }, h('span', {}, `Latest in ${latest.section}`), h('a', { href: latest.href }, latest.title), h('span', {}, prettyDate(latest.date))) : null),
      stack.length ? h('dl', { class: 'stack' }, stack.flatMap((g) => [h('dt', {}, g.label), h('dd', {}, [].concat(g.items || []).join(', '))])) : null),
    about.length ? h('section', { class: 'about', id: 'about' },
      h('h2', { class: 'label' }, h('span', {}, '01'), 'About'),
      h('div', { class: 'prose' }, about.map((p) => h('p', {}, rich(p))))) : null,
    index.length ? h('section', { class: 'index' },
      h('h2', { class: 'label' }, h('span', {}, about.length ? '02' : '01'), "What's here"),
      h('ul', {}, index.map((i) => h('li', {}, h('a', { href: `#/${i.id}` },
        h('span', { class: 'name' }, i.label),
        h('span', { class: 'latest' }, i.latest || i.empty),
        h('span', { class: 'count' }, String(i.count).padStart(2, '0'))))))) : null);
}

// Unique tags of an entry (case-insensitive), trimmed.
const tagsOf = (e) => {
  const seen = new Map();
  for (const t of [].concat(e.tags || [])) { const k = String(t).trim(); if (k && !seen.has(k.toLowerCase())) seen.set(k.toLowerCase(), k); }
  return [...seen.entries()];
};

const TOP_TAGS = 8;
const tagHref = (section, label) => `#/${section.id}?tag=${encodeURIComponent(label.toLowerCase())}`;
// First few words of an entry's own text (no separate summary field).
const excerpt = (e, n = 22) => {
  const w = String(e.body || e.content || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').split(/\s+/).filter(Boolean);
  return w.length ? w.slice(0, n).join(' ') + (w.length > n ? '…' : '') : '';
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateParts = (d) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(d || '')); return m ? { y: m[1], m: m[2], d: m[3] } : null; };
const prettyDate = (d) => { const p = dateParts(d); return p ? [p.d, MONTHS[+p.m - 1], p.y].filter(Boolean).join(' ') : String(d || ''); };
const sortNewest = (a, b) => String(b.date || '').localeCompare(String(a.date || ''));
const Chip = (label, n) => h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false' }, label, n != null ? h('span', {}, String(n)) : null);

const SORTS = { new: ['Newest first', sortNewest], old: ['Oldest first', (a, b) => sortNewest(b, a)], az: ['Title A to Z', (a, b) => String(a.title).localeCompare(String(b.title))] };
const ROW_TAGS = 3;

// Section list: one toolbar row (search, sort, filters). Filters (year, month, tags) open in a panel and are built from the entries.
export function SectionPage(section, entries, params = new URLSearchParams()) {
  const page = (...kids) => h('div', { class: 'page' }, h('h2', {}, section.label), ...kids);
  if (!entries.length) return page(Empty(section.empty));

  const items = entries.map((e) => {
    const tags = tagsOf(e);
    return { e, dp: dateParts(e.date), keys: tags.map(([k]) => k), tags: tags.map(([, v]) => v),
      hay: [e.title, e.body, e.content, ...tags.map(([, v]) => v)].filter(Boolean).join(' ').toLowerCase() };
  });
  const tally = (get) => { const m = new Map(); for (const it of items) for (const k of [].concat(get(it))) if (k) m.set(k, (m.get(k) || 0) + 1); return m; };
  const tagCounts = new Map();
  for (const it of items) it.keys.forEach((k, i) => { const c = tagCounts.get(k) || { label: it.tags[i], n: 0 }; c.n++; tagCounts.set(k, c); });
  const tagList = [...tagCounts.entries()].sort((x, y) => y[1].n - x[1].n || x[1].label.localeCompare(y[1].label));
  const years = [...tally((it) => it.dp && it.dp.y)].sort((x, y) => y[0].localeCompare(x[0]));

  const st = { q: '', tags: new Set(params.getAll('tag').map((t) => t.toLowerCase()).filter((t) => tagCounts.has(t))), year: null, month: null, all: false, find: '', sort: 'new' };
  const input = h('input', { class: 'search', type: 'search', placeholder: `Search ${section.label.toLowerCase()}`, 'aria-label': `Search ${section.label}`, autocomplete: 'off', spellcheck: 'false' });
  const sortBtn = h('button', { class: 'sort', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': 'Sort' });
  const sortMenu = h('ul', { class: 'menu', role: 'listbox', 'aria-label': 'Sort', hidden: 'hidden' }, Object.entries(SORTS).map(([k, [label]]) => h('li', { role: 'option', tabindex: '-1', 'data-k': k }, label)));
  const sort = h('div', { class: 'sortbox' }, sortBtn, sortMenu);
  const fbtn = h('button', { class: 'fbtn', type: 'button', 'aria-expanded': String(!!params.getAll('tag').length) });
  const yearRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by year' });
  const monthRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by month' });
  const tagRow = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by tag' });
  const tagChips = new Map(tagList.map(([k, c]) => [k, Chip(c.label, c.n)]));
  const more = h('button', { class: 'more', type: 'button' });
  const find = h('input', { class: 'find', type: 'search', placeholder: 'Find a tag', 'aria-label': 'Find a tag', autocomplete: 'off', spellcheck: 'false' });
  const frow = (label, ...kids) => h('div', { class: 'frow' }, h('span', { class: 'flabel' }, label), h('div', { class: 'fbody' }, ...kids));
  const yearBlock = frow('Year', yearRow), monthBlock = frow('Month', monthRow), tagBlock = frow('Tag', find, tagRow, more);
  const panel = h('div', { class: 'panel', hidden: st.tags.size ? null : 'hidden' }, yearBlock, monthBlock, tagBlock);
  const count = h('span', { 'aria-live': 'polite' });
  const clear = h('button', { class: 'clear', type: 'button' }, 'Clear filters');
  const status = h('p', { class: 'status-row', hidden: 'hidden' }, count, clear);
  const list = h('ul', { class: 'entries' });

  const matches = (it) => {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    return words.every((w) => it.hay.includes(w)) && [...st.tags].every((k) => it.keys.includes(k))
      && (!st.year || (it.dp && it.dp.y === st.year)) && (!st.month || (it.dp && it.dp.m === st.month));
  };
  const mark = (el, on) => { el.setAttribute('aria-pressed', on); el.classList.toggle('on', on); return el; };

  const paintFilters = () => {
    yearBlock.hidden = !years.length;
    yearRow.replaceChildren(...years.map(([y, n]) => { const c = mark(Chip(y, n), st.year === y); c.onclick = () => { st.year = st.year === y ? null : y; st.month = null; paint(); }; return c; }));
    const months = st.year ? [...tally((it) => it.dp && it.dp.y === st.year && it.dp.m)].sort((x, y) => x[0].localeCompare(y[0])) : [];
    monthBlock.hidden = !months.length;
    monthRow.replaceChildren(...months.map(([m, n]) => { const c = mark(Chip(MONTHS[+m - 1], n), st.month === m); c.onclick = () => { st.month = st.month === m ? null : m; paint(); }; return c; }));
    tagBlock.hidden = !tagList.length;
    const fnd = st.find.trim().toLowerCase();
    const shown = tagList.filter(([k, c], i) => st.all ? (!fnd || c.label.toLowerCase().includes(fnd)) : (i < TOP_TAGS || st.tags.has(k)));
    for (const [k, el] of tagChips) { const on = st.tags.has(k); mark(el, on); el.onclick = () => { on ? st.tags.delete(k) : st.tags.add(k); paint(); }; }
    tagRow.classList.toggle('scroll', st.all);
    tagRow.replaceChildren(...(shown.length ? shown.map(([k]) => tagChips.get(k)) : [h('span', { class: 'flabel' }, 'No tag matches.')]));
    more.hidden = tagList.length <= TOP_TAGS;
    more.textContent = st.all ? 'Show fewer' : `All tags (${tagList.length})`;
    find.hidden = !st.all;
  };

  const paint = () => {
    const hits = items.filter(matches).sort((x, y) => SORTS[st.sort][1](x.e, y.e));
    const byDate = st.sort !== 'az'; // same-day entries sit together only when ordered by date
    const sameAsPrev = (i) => byDate && i > 0 && hits[i].e.date && hits[i].e.date === hits[i - 1].e.date;
    list.replaceChildren(...hits.map(({ e, tags }, i) => h('li', { class: [sameAsPrev(i) ? 'same' : '', byDate && hits[i + 1] && e.date && hits[i + 1].e.date === e.date ? 'joined' : ''].join(' ').trim() || null },
      h('span', { class: 'date' }, sameAsPrev(i) ? '' : prettyDate(e.date)),
      h('span', { class: 'main' },
        h('a', { class: 'title', href: `#/${section.id}/${encodeURIComponent(e.slug)}` }, e.title),
        excerpt(e) ? h('span', { class: 'sub' }, excerpt(e)) : null),
      tags.length ? h('span', { class: 'pills' }, tags.slice(0, ROW_TAGS).map((t) => h('a', { href: tagHref(section, t), title: `Show all with ${t}` }, t)), tags.length > ROW_TAGS ? h('span', { class: 'rest' }, `+${tags.length - ROW_TAGS}`) : null) : null)));
    const n = st.tags.size + (st.year ? 1 : 0) + (st.month ? 1 : 0);
    const q = st.q.trim();
    const on = q || n;
    if (!hits.length) list.replaceChildren(h('li', { class: 'none' }, q && n ? 'Nothing matches this search and these filters.' : q ? 'Nothing matches that search. Try fewer words.' : 'No entries match these filters.'));
    clear.textContent = q && n ? 'Clear all' : q ? 'Clear search' : 'Clear filters';
    fbtn.textContent = n ? `Filters (${n})` : 'Filters';
    status.hidden = !on;
    count.textContent = `${hits.length} of ${items.length}`;
    paintFilters();
  };
  input.addEventListener('input', () => { st.q = input.value; paint(); });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { input.value = ''; st.q = ''; paint(); } });
  const closeMenu = () => { sortMenu.hidden = true; sortBtn.setAttribute('aria-expanded', 'false'); };
  const paintSort = () => { sortBtn.textContent = SORTS[st.sort][0]; for (const li of sortMenu.children) li.setAttribute('aria-selected', li.dataset.k === st.sort); };
  sortBtn.addEventListener('click', () => { const open = sortMenu.hidden; sortMenu.hidden = !open; sortBtn.setAttribute('aria-expanded', open); if (open) sortMenu.querySelector('[aria-selected="true"]').focus(); });
  sortMenu.addEventListener('click', (ev) => { const li = ev.target.closest('li'); if (!li) return; st.sort = li.dataset.k; closeMenu(); sortBtn.focus(); paintSort(); paint(); });
  sortMenu.addEventListener('keydown', (ev) => {
    const lis = [...sortMenu.children], i = lis.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') { ev.preventDefault(); lis[(i + 1) % lis.length].focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); lis[(i + lis.length - 1) % lis.length].focus(); }
    else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); document.activeElement.click(); }
    else if (ev.key === 'Escape') { closeMenu(); sortBtn.focus(); }
    else if (ev.key === 'Tab') closeMenu();
  });
  document.addEventListener('click', (ev) => { if (!sort.contains(ev.target)) closeMenu(); });
  paintSort();
  fbtn.addEventListener('click', () => { panel.hidden = !panel.hidden; fbtn.setAttribute('aria-expanded', !panel.hidden); });
  find.addEventListener('input', () => { st.find = find.value; paintFilters(); });
  more.addEventListener('click', () => { st.all = !st.all; st.find = ''; find.value = ''; paintFilters(); if (st.all) find.focus(); });
  clear.addEventListener('click', () => { input.value = ''; st.q = ''; st.tags.clear(); st.year = st.month = null; st.all = false; st.find = ''; find.value = ''; paint(); input.focus(); });
  paint();

  return page(h('div', { class: 'tools' }, h('div', { class: 'toolbar' }, input, sort, fbtn), panel, status), list);
}

// --- Entry body: paragraphs, clickable links, YouTube links shown as players ---
const YT = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?:[?&#]\S*)?$/;
const URL_RE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s<]+/g; // [label](url) or a bare link

const Player = (id) => h('div', { class: 'video' }, h('iframe', {
  src: `https://www.youtube-nocookie.com/embed/${id}`, title: 'YouTube video', loading: 'lazy', allowfullscreen: '',
  allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin' }));

// A link; if its site has a brand colour (config.js), hovering floods the letters with ink from where the pointer entered.
const inkFor = (href) => { try { const host = new URL(href).hostname.replace(/^www\./, ''); const k = Object.keys(LINK_INKS).find((d) => host === d || host.endsWith(`.${d}`)); return k && LINK_INKS[k]; } catch { return null; } };
function Link(href, label) {
  const ink = inkFor(href);
  const a = h('a', { href, target: '_blank', rel: 'noopener' }, label);
  if (!ink) return a;
  a.className = 'ink-link';
  a.style.setProperty('--ink', ink === 'fg' ? 'var(--fg)' : ink);
  const aim = (ev) => { // where the ink starts from / retreats to
    const r = a.getBoundingClientRect();
    a.style.setProperty('--ox', `${ev && ev.clientX != null ? ev.clientX - r.left : r.width / 2}px`);
    a.style.setProperty('--oy', `${ev && ev.clientY != null ? ev.clientY - r.top : r.height / 2}px`);
    a.style.setProperty('--d', `${Math.hypot(r.width, r.height) + 24}px`);
  };
  a.addEventListener('pointerenter', (ev) => { aim(ev); a.classList.add('on'); });
  a.addEventListener('pointerleave', (ev) => { aim(ev); a.classList.remove('on'); });
  a.addEventListener('focus', () => { aim(); a.classList.add('on'); });
  a.addEventListener('blur', () => { aim(); a.classList.remove('on'); });
  return a;
}

// Text with links turned into anchors (trailing punctuation stays outside the link).
function linkify(text) {
  const out = []; let last = 0, m;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text))) {
    out.push(text.slice(last, m.index));
    if (m[1]) { out.push(Link(m[2], m[1])); last = m.index + m[0].length; }
    else {
      const url = m[0].replace(/[.,;:!?)\]'"]+$/, '');
      out.push(Link(url, url.replace(/^https?:\/\/(www\.)?/, '')));
      last = m.index + url.length;
    }
    URL_RE.lastIndex = last;
  }
  out.push(text.slice(last));
  return out;
}

function Body(text) {
  const blocks = [];
  for (const para of String(text).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)) {
    let lines = [];
    const flush = () => { if (lines.length) { blocks.push(h('p', {}, lines.flatMap((l, i) => (i ? [h('br'), ...linkify(l)] : linkify(l))))); lines = []; } };
    for (const line of para.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const yt = YT.exec(line);
      if (yt) { flush(); blocks.push(Player(yt[1])); } else lines.push(line);
    }
    flush();
  }
  return h('div', { class: 'body' }, blocks);
}

export function EntryPage(section, entry, all = []) {
  const body = entry.body || entry.content || '';
  const sorted = [...all].sort(sortNewest);
  const i = sorted.findIndex((e) => e.slug === entry.slug);
  const newer = i > 0 ? sorted[i - 1] : null, older = i >= 0 && i < sorted.length - 1 ? sorted[i + 1] : null;
  const hop = (e, label, cls) => e ? h('a', { class: cls, href: `#/${section.id}/${encodeURIComponent(e.slug)}` }, h('span', {}, label), h('strong', {}, e.title)) : h('span');
  return h('article', { class: 'page entry' },
    Back(`#/${section.id}`, section.label),
    h('h2', {}, entry.title),
    h('div', { class: 'byline' },
      entry.date ? h('span', { class: 'meta' }, prettyDate(entry.date)) : null,
      tagsOf(entry).length ? h('span', { class: 'pills' }, tagsOf(entry).map(([, t]) => h('a', { href: tagHref(section, t), title: `Show all with ${t}` }, t))) : null),
    Body(body),
    entry.url ? h('p', { class: 'ext' }, h('a', { href: entry.url, target: '_blank', rel: 'noopener' }, entry.url.replace(/^https?:\/\/(www\.)?/, ''))) : null,
    newer || older ? h('nav', { class: 'hops', 'aria-label': 'More entries' }, hop(newer, 'Newer', 'prev'), hop(older, 'Older', 'next')) : null);
}

export const NotFound = () => h('div', { class: 'page' }, h('h2', {}, 'Not found'), Empty('Nothing here.'));
