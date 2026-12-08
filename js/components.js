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

export const Home = () => h('div', { class: 'home' },
  h('h1', {}, h('span', {}, 'Rohit'), h('span', { class: 'out' }, 'Karki')),
  h('a', { class: 'gh', href: GITHUB, target: '_blank', rel: 'noopener' }, 'github.com/rohvynx7'));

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
