// Page views: home, section lists, single entries, loading placeholders.
import { GITHUB } from './config.js';
import { Sky } from './sky.js';
import { Moon, Boat, phaseOn } from './engrave.js';
import { Body, plain, firstPicture } from './body.js';
import { LikeButton, ShareButton, Comments, paintLikes } from './social.js';
import { h, ext, dateParts, dayMonth, prettyDate, monthName, newestFirst, plural, store, tagsOf, today } from './dom.js';

const href = (section, slug) => `#/${section.id}/${encodeURIComponent(slug)}`;
const tagHref = (section, label) => `#/${section.id}?tag=${encodeURIComponent(label.toLowerCase())}`;
export const Links = (links) => links.map((l) => h('a', { href: l.url, ...(/^https?:/.test(l.url) ? ext : {}) }, l.label));
export const allLinks = (home) => [{ label: 'GitHub', url: GITHUB }, ...(((home && home.links) || []).filter((l) => l && l.url && l.label))];
export const Status = (msg) => h('p', { class: 'status' }, msg);
export const NotFound = () => h('div', { class: 'page split' }, h('h1', {}, 'Not found'), h('p', { class: 'empty' }, 'Nothing here. ', h('a', { href: '#/' }, 'Go home')));

export const NavItems = (items, activeId) => items.map((i) => h('li', {}, h('a', { href: i.href, 'aria-current': i.id === activeId ? 'page' : null }, i.label)));

// --- Placeholders while content loads: same shape as the real page, so nothing jumps ---
const bar = (w, cls = '') => h('span', { class: `sk ${cls}`.trim(), style: `width:${w}` });
const Name = () => h('h1', {}, h('span', {}, 'Rohit'), ' ', h('span', { class: 'out' }, 'Karki'));
export const HomeSkeleton = () => h('div', { class: 'home', 'aria-busy': 'true' },
  h('section', { class: 'hero' }, h('div', { class: 'plate' }, h('div', { class: 'hero-text' }, Name(), bar('11rem', 'tag'), bar('min(21rem,80%)', 'tag'))), h('div', { class: 'caption' }, bar('12rem'))));
export const SectionSkeleton = (section) => h('div', { class: 'page', 'aria-busy': 'true' },
  h('div', { class: 'split head' }, h('h1', {}, section ? section.label : ''), h('div', { class: 'tools' }, h('div', { class: 'toolbar' }, h('span', { class: 'search' })))),
  h('ul', { class: 'entries' }, [0, 1, 2].map(() => h('li', { class: 'row split' }, h('div', { class: 'when' }, bar('3rem', 'disc'), bar('6rem')), h('div', {}, bar('45%', 'line'), bar('90%'), bar('60%'))))));
export const EntrySkeleton = (section) => h('div', { class: 'page split entry', 'aria-busy': 'true' },
  section ? h('a', { class: 'back', href: `#/${section.id}` }, section.label) : h('span'), h('div', {}, bar('70%', 'title-sk')),
  h('div', { class: 'side' }, bar('10.5rem', 'disc')), h('div', { class: 'body' }, bar('100%', 'line'), bar('96%', 'line'), bar('62%', 'line')));

// --- Home ---
// **text** in home.json prose becomes a highlighted span.
const rich = (str) => String(str).split(/\*\*(.+?)\*\*/g).map((t, i) => (i % 2 ? h('span', { class: 'hl' }, t) : t));

// Hero (name over the artwork, caption underneath) -> about -> what's here. Optional parts render only when real data exists.
export function Home(home, index = [], latest = null) {
  const d = home || {};
  const about = [].concat(d.about || []).filter(Boolean);
  const stack = (d.stack || []).filter((g) => g && g.label && g.items && g.items.length);
  const plate = h('div', { class: 'plate' }, h('div', { class: 'hero-text' }, Name(),
    d.role ? h('p', { class: 'role' }, d.role) : null, d.tagline ? h('p', { class: 'tagline' }, d.tagline) : null));
  plate.prepend(Sky(plate));
  return h('div', { class: 'home' },
    h('section', { class: 'hero' }, plate,
      h('div', { class: 'caption' }, h('p', { class: 'links' }, Links(allLinks(d))),
        latest ? h('p', { class: 'latest' }, h('span', {}, 'Latest'), h('a', { href: latest.href }, latest.title), h('span', {}, dayMonth(latest.date))) : null)),
    about.length || stack.length ? h('section', { class: 'split part', id: 'about' }, h('h2', {}, 'About'),
      h('div', {}, about.length ? h('div', { class: 'prose' }, about.map((p) => h('p', {}, rich(p)))) : null,
        stack.length ? h('dl', { class: 'stack' }, stack.map((g) => h('div', {}, h('dt', {}, g.label), h('dd', {}, [].concat(g.items).join(', '))))) : null)) : null,
    index.length ? h('section', { class: 'split part' }, h('h2', {}, "What's here"),
      h('ul', { class: 'index' }, index.map((i) => h('li', { class: i.count ? null : 'none' }, h('a', { href: `#/${i.id}` },
        h('span', { class: 'name' }, i.label), h('span', { class: 'newest' }, i.latest || i.empty), i.count ? h('span', { class: 'count' }, plural(i.count, i.noun)) : null))))) : null);
}

// --- Lists ---
const year = (d) => (dateParts(d) || {}).y;
const When = (date, size) => (dateParts(date) ? h('div', { class: 'when' }, Moon(date, size),
  h('time', { datetime: date }, h('span', {}, dayMonth(date)), ' ', h('span', { class: 'y' }, year(date)))) : h('div', { class: 'when' }));
const Tags = (section, tags) => tags.map((t) => h('a', { class: 'tag', href: tagHref(section, t) }, `#${t}`));

function Row(section, { e, tags }, same, joined) {
  const pic = firstPicture(e.body || e.content), words = plain(e.body || e.content).split(' ').slice(0, 44).join(' ');
  return h('li', { class: `row split${same ? ' same' : ''}${joined ? ' joined' : ''}`, 'data-slug': e.slug },
    same ? h('div', { class: 'when' }) : When(e.date, 48),
    h('div', { class: `what${pic && pic.src ? ' pictured' : ''}` },
      h('div', {}, h('h2', {}, h('a', { class: 'title', href: href(section, e.slug) }, e.title)),
        words ? h('p', { class: 'sub' }, words) : null,
        h('p', { class: 'meta' }, Tags(section, tags), h('span', { class: 'likes', 'data-likes': e.slug }))),
      pic && pic.src ? h('img', { class: 'thumb', src: pic.src, alt: '', loading: 'lazy', decoding: 'async' }) : null));
}

// Picture wall for sections with gallery: true. Entries without a picture keep a plain tile.
const Tile = (section, { e }) => {
  const pic = firstPicture(e.body || e.content);
  return h('li', { class: 'tile', 'data-slug': e.slug }, h('a', { href: href(section, e.slug) },
    pic && pic.src ? h('img', { src: pic.src, alt: '', loading: 'lazy', decoding: 'async', width: pic.w, height: pic.h }) : h('div', { class: 'blank' }, Moon(e.date, 120)),
    h('span', { class: 'title' }, e.title), h('span', { class: 'date' }, prettyDate(e.date))));
};

// A month as its real moons. Days with an entry are bright and open it; the boat sits on today.
function MonthSky(section, entries) {
  const byDay = new Map();
  for (const e of entries) { const p = dateParts(e.date); if (p && p.d) { const k = `${p.y}-${p.m}-${p.d}`; byDay.set(k, [...(byDay.get(k) || []), e]); } }
  if (!byDay.size) return null;
  const days = [...byDay.keys()].sort(), now = today(), num = (k) => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1;
  const first = num(days[0]), last = Math.max(num(days[days.length - 1]), num(now));
  let at = num(days[days.length - 1]);
  const title = h('h2'), strip = h('ol', { class: 'moons' }), says = h('p', { class: 'says', 'aria-live': 'polite' });
  const step = (n, label) => h('button', { type: 'button', class: 'step', 'aria-label': label, onclick: () => { at += n; paint(); } }, n < 0 ? '←' : '→');
  const back = step(-1, 'Month before'), next = step(1, 'Month after');
  const paint = () => {
    const y = Math.floor(at / 12), m = String((at % 12) + 1).padStart(2, '0'), total = new Date(Date.UTC(y, at % 12 + 1, 0)).getUTCDate();
    const logged = days.filter((k) => num(k) === at).reduce((n, k) => n + byDay.get(k).length, 0);
    const rest = logged ? `${plural(logged, section.noun)} this month. Pick a ringed moon to read ${logged === 1 ? 'it' : 'one'}.` : `Nothing logged in ${monthName(m)}.`;
    title.textContent = `${monthName(m)} ${y}`;
    back.disabled = at <= first; next.disabled = at >= last;
    says.textContent = rest;
    strip.style.setProperty('--days', total);
    strip.replaceChildren(...Array.from({ length: total }, (_, i) => {
      const key = `${y}-${m}-${String(i + 1).padStart(2, '0')}`, list = byDay.get(key);
      const inner = [Moon(key, 30), h('span', {}, String(i + 1)), key === now ? Boat() : null];
      if (!list) return h('li', { class: key === now ? 'now' : null, 'aria-hidden': key === now ? null : 'true', title: key === now ? 'Today' : null }, inner);
      const line = `${dayMonth(key)}, ${phaseOn(key).name.toLowerCase()}: ${list.map((e) => e.title).join(' / ')}`;
      const tell = () => { says.textContent = line; }, hush = () => { says.textContent = rest; };
      return h('li', { class: `has${key === now ? ' now' : ''}` }, h('a', { href: href(section, list[0].slug), 'aria-label': line, onpointerenter: tell, onfocus: tell, onpointerleave: hush, onblur: hush }, inner));
    }));
    requestAnimationFrame(() => { const mark = strip.querySelector('.now') || [...strip.querySelectorAll('.has')].pop(); if (mark) strip.scrollLeft = mark.offsetLeft - strip.clientWidth + mark.offsetWidth * 2; }); // narrow screens: today near the right, the days before it in view
  };
  paint();
  return h('section', { class: 'month', 'aria-label': `${section.label} by day` }, strip, h('div', { class: 'split' }, h('div', { class: 'month-name' }, title, first === last ? null : [back, next]), says));
}

const Chip = (label, n) => h('button', { class: 'chip', type: 'button', 'aria-pressed': 'false' }, label, n != null ? h('span', {}, String(n)) : null);
const SORTS = { new: ['Newest first', newestFirst], old: ['Oldest first', (a, b) => newestFirst(b, a)], az: ['Title A to Z', (a, b) => String(a.title).localeCompare(String(b.title))] };
const TOP_TAGS = 8;

// Section list: search, sort and filters on one line. Filters (year, month, tags) open in a panel and are built from the entries.
export function SectionPage(section, entries, params = new URLSearchParams()) {
  const title = h('h1', {}, section.label);
  if (!entries.length) return h('div', { class: 'page split' }, title, h('p', { class: 'empty' }, section.empty, store.get('github-key') ? [' ', h('a', { href: `#/write/${section.id}` }, 'Write the first one')] : null));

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
  const sortBtn = h('button', { class: 'sort', type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const sortMenu = h('ul', { class: 'menu', role: 'listbox', 'aria-label': 'Sort', hidden: true }, Object.entries(SORTS).map(([k, [label]]) => h('li', { role: 'option', tabindex: '-1', 'data-k': k }, label)));
  const sort = h('div', { class: 'sortbox' }, sortBtn, sortMenu);
  const fbtn = h('button', { class: 'fbtn', type: 'button', 'aria-expanded': String(!!st.tags.size) });
  const group = (label) => h('div', { class: 'chips', role: 'group', 'aria-label': label });
  const yearRow = group('Filter by year'), monthRow = group('Filter by month'), tagRow = group('Filter by tag');
  const tagChips = new Map(tagList.map(([k, c]) => [k, Chip(c.label, c.n)]));
  const more = h('button', { class: 'more', type: 'button' });
  const find = h('input', { class: 'find', type: 'search', placeholder: 'Find a tag', 'aria-label': 'Find a tag', autocomplete: 'off', spellcheck: 'false' });
  const frow = (label, ...kids) => h('div', { class: 'frow' }, h('span', { class: 'flabel' }, label), h('div', { class: 'fbody' }, ...kids));
  const yearBlock = frow('Year', yearRow), monthBlock = frow('Month', monthRow), tagBlock = frow('Tag', find, tagRow, more);
  const panel = h('div', { class: 'panel', hidden: !st.tags.size }, yearBlock, monthBlock, tagBlock);
  const count = h('span', { 'aria-live': 'polite' });
  const clear = h('button', { class: 'clear', type: 'button' }, 'Clear filters');
  const status = h('p', { class: 'status-row', hidden: true }, count, clear);
  const list = h('ul', { class: section.gallery ? 'wall' : 'entries' });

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
    monthRow.replaceChildren(...months.map(([m, n]) => { const c = mark(Chip(monthName(m), n), st.month === m); c.onclick = () => { st.month = st.month === m ? null : m; paint(); }; return c; }));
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
    const byDate = st.sort !== 'az'; // same-day entries share one moon, but only when ordered by date
    const twin = (i, j) => byDate && hits[j] && hits[i].e.date && hits[i].e.date === hits[j].e.date;
    list.replaceChildren(...hits.map((it, i) => (section.gallery ? Tile(section, it) : Row(section, it, i > 0 && twin(i, i - 1), twin(i, i + 1)))));
    const n = st.tags.size + (st.year ? 1 : 0) + (st.month ? 1 : 0);
    const q = st.q.trim();
    if (!hits.length) list.replaceChildren(h('li', { class: 'none' }, q && n ? 'Nothing matches this search and these filters.' : q ? 'Nothing matches that search. Try fewer words.' : 'No entries match these filters.'));
    clear.textContent = q && n ? 'Clear all' : q ? 'Clear search' : 'Clear filters';
    fbtn.textContent = n ? `Filters (${n})` : 'Filters';
    status.hidden = !(q || n);
    count.textContent = `${hits.length} of ${items.length}`;
    paintFilters();
    paintLikes(list, section.id);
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
  sort.addEventListener('focusout', (ev) => { if (!sort.contains(ev.relatedTarget)) closeMenu(); });
  paintSort();
  fbtn.addEventListener('click', () => { panel.hidden = !panel.hidden; fbtn.setAttribute('aria-expanded', !panel.hidden); });
  find.addEventListener('input', () => { st.find = find.value; paintFilters(); });
  more.addEventListener('click', () => { st.all = !st.all; st.find = ''; find.value = ''; paintFilters(); if (st.all) find.focus(); });
  clear.addEventListener('click', () => { input.value = ''; st.q = ''; st.tags.clear(); st.year = st.month = null; st.all = false; st.find = ''; find.value = ''; paint(); input.focus(); });
  paint();

  return h('div', { class: 'page' },
    h('div', { class: 'split head' }, title, h('div', { class: 'tools' }, h('div', { class: 'toolbar' }, input, sort, fbtn), panel, status)),
    section.calendar ? MonthSky(section, entries) : null, list);
}

// --- One entry ---
// The moon, date and tags. The editor's preview uses this and Body too, so it always matches the real page.
export const Stamp = (section, entry, size = 168) => {
  const p = dateParts(entry.date) && phaseOn(entry.date), tags = tagsOf(entry).map(([, t]) => t);
  return h('div', { class: 'stamp' }, p ? Moon(entry.date, size) : null,
    h('div', {}, entry.date ? h('p', { class: 'date' }, h('time', { datetime: entry.date }, prettyDate(entry.date)), p ? h('span', {}, p.name) : null) : null,
      tags.length ? h('p', { class: 'meta' }, Tags(section, tags)) : null));
};

export function EntryPage(section, entry, all = []) {
  const sorted = [...all].sort(newestFirst), i = sorted.findIndex((e) => e.slug === entry.slug);
  const newer = i > 0 ? sorted[i - 1] : null, older = i >= 0 ? sorted[i + 1] : null;
  const hop = (e, label) => (e ? h('a', { href: href(section, e.slug) }, h('span', {}, label), h('strong', {}, e.title)) : null);
  return h('article', { class: 'page split entry' },
    h('a', { class: 'back', href: `#/${section.id}` }, section.label), h('h1', {}, entry.title),
    h('div', { class: 'side' }, Stamp(section, entry),
      h('div', { class: 'acts' }, LikeButton(section.id, entry.slug), ShareButton(entry.title), store.get('github-key') ? h('a', { class: 'quiet', href: `#/write/${section.id}/${encodeURIComponent(entry.slug)}` }, 'Edit') : null)),
    Body(entry.body || entry.content),
    entry.url ? h('p', { class: 'visit' }, h('a', { class: 'button', href: entry.url, ...ext }, `Visit ${entry.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}`)) : null,
    Comments(section.id, entry.slug),
    newer || older ? h('nav', { class: 'hops', 'aria-label': 'More entries' }, hop(newer, 'Newer'), hop(older, 'Older')) : null);
}
