// Fetches settings and section content from the my-content repository.
import { CONTENT_BASE, CONTENT_MIRROR } from './config.js';
import { slugify, store } from './dom.js';

const cache = new Map();
let blocked = false; // the main address doesn't answer here: use the backup for everything from now on

// Asks the main address; if that fails (blocked, or too many visitors from one network), or says nothing for 3.5 seconds, the backup is asked too and the first answer wins.
function grab(path) {
  const from = (base) => fetch(`${base}/${path}`, { cache: 'no-cache' });
  if (!CONTENT_MIRROR) return from(CONTENT_BASE);
  if (blocked) return from(CONTENT_MIRROR);
  const first = from(CONTENT_BASE).then((res) => { if (res.ok || res.status === 404) return res; throw new Error(res.status); });
  const late = new Promise((go) => { const t = setTimeout(go, 3500); first.then(() => clearTimeout(t), go); });
  return Promise.any([first, late.then(() => from(CONTENT_MIRROR)).then((res) => { blocked = true; return res; })]);
}

async function getJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, grab(path)
      .then(async (res) => {
        if (res.status === 404) return null; // no such file yet => no data
        if (!res.ok) throw new Error(`${res.status} ${path}`);
        const text = (await res.text()).trim();
        return text ? JSON.parse(text) : null; // empty file => no data
      })
      .catch((e) => { cache.delete(path); throw e; }));
  }
  return cache.get(path);
}

export const getSettings = () => getJSON('settings.json');

// Home content: home.json -> { role, tagline, about (string | string[]), links: [{ label, url }] }. Missing = null.
export const getHome = () => getJSON('home.json').catch(() => null);

// Pictures in entries: a full https address, or a path inside my-content. Anything else is refused.
export const assetURL = (src) => (/^https?:\/\//i.test(src) ? src : /^[a-z][a-z0-9+.-]*:|^\/\/|\.\./i.test(src) ? null : `${blocked ? CONTENT_MIRROR : CONTENT_BASE}/${src.replace(/^\.?\/+/, '')}`);

export const normalise = (list) => {
  const used = new Set();
  return list.filter((e) => e && e.title).map((e) => {
    const base = String(e.slug || e.id || slugify(e.title) || 'entry');
    let slug = base, n = 2;
    while (used.has(slug)) slug = `${base}-${n++}`;
    used.add(slug);
    return { ...e, slug };
  });
};

// GitHub serves the old file for up to five minutes after a change. The author sees their own edit straight away.
const FRESH = 10 * 60 * 1000;
export const rememberEntries = (section, list) => { store.set(`fresh:${section}`, { at: Date.now(), list }); };

// Section index convention: <section>/<section>.json -> array (or { entries: [] }).
// Entry fields used: slug|id, title, date, tags, body|content, url.
export async function getEntries(section, settings) {
  const fresh = store.get(`fresh:${section}`);
  if (fresh && Date.now() - fresh.at < FRESH) return normalise(fresh.list);
  if (fresh) store.set(`fresh:${section}`, null);
  const data = await getJSON(`${section}/${section}.json`); // throws when the connection fails, so that never looks like an empty section
  let list = Array.isArray(data) ? data : (data && data.entries) || [];
  // Projects may also come from settings.projects.repositories.
  if (section === 'projects' && !list.length) {
    list = ((settings && settings.projects && settings.projects.repositories) || []).map((r) =>
      typeof r === 'string' ? { slug: r.split('/').pop(), title: r.split('/').pop(), url: r.includes('/') ? `https://github.com/${r}` : undefined } : r);
  }
  return normalise(list);
}
