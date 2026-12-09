// Fetches settings and section content from the my-content repository.
import { CONTENT_BASE } from './config.js';

const cache = new Map();

async function getJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(`${CONTENT_BASE}/${path}`, { cache: 'no-cache' })
      .then(async (res) => {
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

// Section index convention: <section>/<section>.json -> array (or { entries: [] }).
// Entry fields used: slug|id, title, date, summary, body|content, url.
export async function getEntries(section, settings) {
  let list = [];
  try {
    const data = await getJSON(`${section}/${section}.json`);
    list = Array.isArray(data) ? data : (data && data.entries) || [];
  } catch { list = []; } // missing index == no content yet
  // Projects may also come from settings.projects.repositories.
  if (section === 'projects' && !list.length) {
    list = ((settings && settings.projects && settings.projects.repositories) || []).map((r) =>
      typeof r === 'string' ? { slug: r.split('/').pop(), title: r.split('/').pop(), url: r.includes('/') ? `https://github.com/${r}` : undefined } : r);
  }
  return list
    .map((e, i) => ({ ...e, slug: String(e.slug || e.id || i) }))
    .filter((e) => e.title);
}
