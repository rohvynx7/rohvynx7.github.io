// Small DOM helpers and reusable page components.
import { GITHUB } from './config.js';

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
export const Status = (msg) => h('p', { class: 'status' }, msg);

export function NavItems(items, activeId) {
  return items.map((i) => h('li', {}, h('a', { href: i.href, 'aria-current': i.id === activeId ? 'page' : null }, i.label)));
}

const ext = { target: '_blank', rel: 'noopener' };
// **text** in home.json prose becomes a highlighted span.
const rich = (str) => String(str).split(/\*\*(.+?)\*\*/g).map((t, i) => (i % 2 ? h('span', { class: 'hl' }, t) : t));

// Home: hero (name, role, tagline) -> about -> index of enabled sections. Optional parts render only when real data exists.
export function Home(home, index = []) {
  const d = home || {};
  const about = [].concat(d.about || []).filter(Boolean);
  const stack = (d.stack || []).filter((g) => g && g.label && g.items && g.items.length);
  const links = [{ label: 'GitHub', url: GITHUB }, ...((d.links || []).filter((l) => l && l.url && l.label))];
  return h('div', { class: 'home' },
    h('section', { class: 'hero' }, h('div', { class: 'hero-text' },
      d.role ? h('p', { class: 'role' }, d.role) : null,
      h('h1', {}, h('span', {}, 'Rohit'), h('span', { class: 'out' }, 'Karki')),
      d.tagline ? h('p', { class: 'tagline' }, d.tagline) : null,
      h('p', { class: 'links' }, links.map((l) => h('a', { href: l.url, ...ext }, l.label)))),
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

export function SectionPage(section, entries) {
  return h('div', { class: 'page' },
    Back('#/', 'Home'),
    h('h2', {}, section.label),
    entries.length
      ? h('ul', { class: 'entries' }, entries.map((e) =>
          h('li', {}, h('a', { href: `#/${section.id}/${encodeURIComponent(e.slug)}` },
            h('span', { class: 'title' }, e.title),
            e.summary ? h('span', { class: 'sub' }, e.summary) : null))))
      : Empty(section.empty));
}

export function EntryPage(section, entry) {
  const body = entry.body || entry.content || '';
  return h('article', { class: 'page' },
    Back(`#/${section.id}`, section.label),
    h('h2', {}, entry.title),
    entry.date ? h('p', { class: 'meta' }, entry.date) : null,
    h('div', { class: 'body' }, String(body).split(/\n{2,}/).filter(Boolean).map((p) => h('p', {}, p))),
    entry.url ? h('p', {}, h('a', { href: entry.url, target: '_blank', rel: 'noopener' }, entry.url)) : null);
}

export const NotFound = () => h('div', { class: 'page' }, Back('#/', 'Home'), h('h2', {}, 'Not found'), Empty('Nothing here.'));
