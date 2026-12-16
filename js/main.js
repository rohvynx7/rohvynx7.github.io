// Entry point: header nav, theme toggle, footer, hash router (native back/forward, same tab).
import { NAME, SECTIONS } from './config.js';
import { getSettings, getEntries, getHome } from './content.js';
import { NavItems, Links, allLinks, Home, SectionPage, EntryPage, NotFound, Status, HomeSkeleton, SectionSkeleton, EntrySkeleton } from './components.js';
import { Boat } from './engrave.js';
import { setRail } from './rail.js';
import { h, newestFirst, store } from './dom.js';
import { backend } from './backend.js';
import { Subscribe } from './subscribe.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Theme
const themeBtn = document.getElementById('theme');
const paintTheme = () => {
  const dark = root.dataset.theme === 'dark';
  themeBtn.setAttribute('title', `Switch to ${dark ? 'light' : 'dark'}`);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#000000' : '#ffffff'; // the phone's browser bar
};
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
  root.dataset.change = 'theme';
  const t = document.startViewTransition(setTheme);
  t.finished.finally(() => { delete root.dataset.change; });
  try {
    await t.ready;
    root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 750, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
  } catch {}
});
paintTheme();

// Header: slim and quiet once scrolled.
// The margin gives back the height the slim header loses, so the page never changes length while scrolling
// (otherwise near the bottom it loops: shrink -> scroll position clamps below 40 -> grow -> shrink).
const bar = document.querySelector('.bar');
const paintBar = () => {
  const on = scrollY > 40;
  if (on === bar.classList.contains('scrolled')) return;
  const before = bar.getBoundingClientRect().height;
  bar.classList.toggle('scrolled', on);
  bar.style.marginBottom = on ? `${before - bar.getBoundingClientRect().height}px` : '';
};
addEventListener('scroll', paintBar, { passive: true });
paintBar();

document.getElementById('water').append(Boat(40));
document.querySelector('.skip').addEventListener('click', (ev) => { ev.preventDefault(); main.focus(); }); // the address bar belongs to the router

// Settings -> enabled sections (disabled ones are hidden everywhere)
let settings = null;
const known = store.get('sections'); // from the last visit, so the menu is there at once
let enabled = known ? SECTIONS.filter((x) => known.includes(x.id)) : [];
const lists = new Map();   // section id -> entries (kept, so revisiting a page is instant)
let homeData;              // undefined = not loaded yet, null = no home.json

async function loadSettings() {
  if (settings) return;
  try { settings = await getSettings(); } catch { return; }
  enabled = SECTIONS.filter((x) => settings && settings[x.id] && settings[x.id].enabled === true);
  store.set('sections', enabled.map((x) => x.id));
  loadAll(); // warm everything in the background
}
const loadSection = async (x) => { if (!lists.has(x.id)) lists.set(x.id, await getEntries(x.id, settings)); };
const paintFoot = () => document.getElementById('foot').replaceChildren(...Links(allLinks(homeData)));
const loadHomeData = async () => { if (homeData === undefined) { homeData = await getHome(); paintFoot(); } };
const loadAll = () => Promise.allSettled([loadHomeData(), ...enabled.map(loadSection)]);
paintFoot();
if (backend) document.getElementById('signup').append(Subscribe(backend));

// On phones the menu slides sideways; it fades out on the side that has more.
const menu = nav.parentElement;
const paintEdges = () => { menu.classList.toggle('before', menu.scrollLeft > 4); menu.classList.toggle('after', menu.scrollLeft + menu.clientWidth < menu.scrollWidth - 4); };
menu.addEventListener('scroll', paintEdges, { passive: true });
new ResizeObserver(paintEdges).observe(menu);

const paintNav = (activeId) => {
  nav.replaceChildren(...NavItems([{ id: '', label: 'Home', href: '#/' }, ...enabled.map((x) => ({ id: x.id, label: x.label, href: `#/${x.id}` })),
    ...(store.get('github-key') || activeId === 'write' ? [{ id: 'write', label: 'Write', href: '#/write' }] : [])], activeId));
  const on = nav.querySelector('[aria-current]');
  if (on) menu.scrollLeft = on.offsetLeft - menu.clientWidth / 2 + on.offsetWidth / 2;
  paintEdges();
};

// Build a page from loaded data. Returns null if something it needs hasn't loaded yet (last = make do with what there is).
function build(id, slug, params, last) {
  if (!settings) return null;
  if (!id) {
    const there = enabled.filter((x) => lists.has(x.id));
    if (!last && (homeData === undefined || there.length < enabled.length)) return null;
    const index = there.map((x) => { const l = lists.get(x.id), top = [...l].sort(newestFirst)[0]; return { id: x.id, label: x.label, noun: x.noun, empty: x.empty, count: l.length, latest: top && top.title }; });
    let latest = null; // newest dated entry across all enabled sections
    for (const sec of there) for (const e of lists.get(sec.id)) if (e.date && (!latest || String(e.date) > String(latest.date))) latest = { title: e.title, date: e.date, href: `#/${sec.id}/${encodeURIComponent(e.slug)}` };
    return { view: Home(homeData, index, latest), title: NAME };
  }
  const section = enabled.find((x) => x.id === id);
  if (!section) return { view: NotFound(), title: NAME };
  if (!lists.has(id)) return null;
  const entries = lists.get(id);
  if (!slug) return { view: SectionPage(section, entries, params), title: `${section.label} — ${NAME}` };
  const entry = entries.find((e) => e.slug === slug);
  return entry ? { view: EntryPage(section, entry, entries), title: `${entry.title} — ${NAME}` } : { view: NotFound(), title: NAME };
}

const parse = (hash) => {
  const [path, query = ''] = hash.replace(/^#/, '').split('?');
  const [, id = '', a, b] = path.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  return { id, slug: a, extra: b, params: new URLSearchParams(query) };
};

// Opening an entry: its small moon grows into the big one, and the title follows (and back again).
function swap(view, from, to, land) {
  const put = () => { main.replaceChildren(view); land(); };
  const slug = to.id === from.id && (to.slug || from.slug), opening = slug && to.slug && !from.slug, closing = slug && from.slug && !to.slug;
  if (calm || !document.startViewTransition || !(opening || closing)) { put(); return; }
  const tag = (on) => {
    const row = main.querySelector(`[data-slug="${CSS.escape(slug)}"]`);
    for (const [sel, name] of [['.ball', 'moon'], ['.title', 'title']]) { const el = row && row.querySelector(sel); if (el) el.style.viewTransitionName = on ? name : ''; }
  };
  root.dataset.change = 'page';
  if (opening) tag(true);
  const t = document.startViewTransition(() => { put(); if (closing) tag(true); });
  t.finished.finally(() => { tag(false); delete root.dataset.change; });
}

// Links start at the top of the new page; back and forward return to where you were.
const spots = new Map();
let here = { id: null }, hereHash = null, clicked = false;
document.addEventListener('click', (ev) => { const a = ev.target.closest('a[href^="#/"]'); if (a) clicked = true; }, true);
addEventListener('scroll', () => { spots.set(hereHash, scrollY); }, { passive: true });

// Routing: #/  |  #/<section>  |  #/<section>/<slug>  |  #/write  |  #/write/<section>/<slug>
let current = 0;
async function render() {
  const run = ++current;
  const from = here, to = parse(location.hash), { id, slug, params } = to;
  const restore = !clicked && spots.get(location.hash);
  clicked = false; here = to; hereHash = location.hash;
  main.dataset.view = id || 'home';
  paintNav(id);
  setRail(id);
  const land = () => { window.scrollTo(0, restore || 0); if (from.id !== null) main.focus({ preventScroll: true }); };

  if (id === 'write') {
    main.replaceChildren(Status('Opening the editor'));
    const [{ WritePage } = {}] = await Promise.all([import('./write.js').catch(() => {}), loadSettings()]);
    if (run !== current) return;
    if (!WritePage) { main.replaceChildren(Status("The editor didn't load. Check your connection and reload.")); return; }
    paintNav(id);
    const sections = enabled.length ? enabled : SECTIONS;
    await Promise.allSettled(sections.map(loadSection));
    if (run !== current) return;
    document.title = `Write — ${NAME}`;
    const desk = await WritePage({ sections, lists, section: slug, slug: to.extra, saved: (sid, list) => { lists.set(sid, list); paintNav('write'); } });
    if (run !== current) return;
    main.replaceChildren(desk);
    land();
    return;
  }

  let built = build(id, slug, params);
  if (!built) {
    // Not loaded yet: show a silhouette of the page, then swap in the real thing.
    const section = SECTIONS.find((x) => x.id === id);
    main.replaceChildren(!id ? HomeSkeleton() : slug ? EntrySkeleton(section) : SectionSkeleton(section));
    window.scrollTo(0, 0);
    await loadSettings();
    if (run !== current) return;
    const wanted = enabled.find((x) => x.id === id);
    if (settings && (wanted || !id)) { await (id ? loadSection(wanted) : loadAll()).catch(() => {}); if (run !== current) return; }
    paintNav(id);
    built = build(id, slug, params, true);
    if (!built) { main.replaceChildren(h('div', { class: 'page' }, Status("The content didn't load. Check your connection and reload."))); return; }
    document.title = built.title;
    main.replaceChildren(built.view);
    if (restore) window.scrollTo(0, restore);
    return;
  }
  document.title = built.title;
  swap(built.view, from, to, land);
}
addEventListener('hashchange', render);
render();
