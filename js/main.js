// Entry point: header nav, theme toggle, hash router (native back/forward, same tab).
import { NAME, SECTIONS } from './config.js';
import { getSettings, getEntries, getHome } from './content.js';
import { NavItems, Home, SectionPage, EntryPage, NotFound, Status } from './components.js';

const main = document.getElementById('main');
const nav = document.getElementById('nav');
const root = document.documentElement;

// Theme
const themeBtn = document.getElementById('theme');
const paintTheme = () => themeBtn.setAttribute('title', `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'}`);
themeBtn.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', root.dataset.theme);
  paintTheme();
});
paintTheme();

// Header: slim and quiet once scrolled
const bar = document.querySelector('.bar');
const paintBar = () => bar.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', paintBar, { passive: true });
paintBar();

// Settings -> enabled sections (disabled ones are hidden everywhere)
let settings = null;
let enabled = [];
async function loadSettings() {
  if (settings) return;
  try { settings = await getSettings(); } catch { return; }
  enabled = SECTIONS.filter((s) => settings && settings[s.id] && settings[s.id].enabled === true);
}

const paintNav = (activeId) => nav.replaceChildren(...NavItems(
  [{ id: '', label: 'Home', href: '#/' }, ...enabled.map((s) => ({ id: s.id, label: s.label, href: `#/${s.id}` }))],
  activeId));

// Routing: #/  |  #/<section>  |  #/<section>/<slug>
let current = 0;
async function render() {
  const run = ++current;
  const [, id = '', slug] = location.hash.replace(/^#/, '').split('/');
  main.dataset.view = id ? 'page' : 'home';
  paintNav(id);
  window.scrollTo(0, 0);

  if (!id) { document.title = NAME; main.replaceChildren(Home()); } // name shows instantly; rest fills in below
  else main.replaceChildren(Status('Loading...'));

  await loadSettings();
  if (run !== current) return;
  paintNav(id);
  if (!id) {
    const [home, ...lists] = await Promise.all([getHome(), ...enabled.map((s) => getEntries(s.id, settings))]);
    if (run !== current) return;
    const index = enabled.map((s, i) => ({ id: s.id, label: s.label, empty: s.empty, count: lists[i].length, latest: lists[i][0] && lists[i][0].title }));
    main.replaceChildren(Home(home, index));
    return;
  }

  if (!settings) { main.replaceChildren(Status('Could not load site settings.')); return; }
  const section = enabled.find((s) => s.id === id);
  let view = NotFound(), title = NAME;
  if (section) {
    const entries = await getEntries(section.id, settings);
    if (run !== current) return;
    title = `${section.label} — ${NAME}`;
    if (!slug) view = SectionPage(section, entries);
    else {
      const entry = entries.find((e) => e.slug === decodeURIComponent(slug));
      if (entry) { view = EntryPage(section, entry); title = `${entry.title} — ${NAME}`; }
    }
  }
  document.title = title;
  main.replaceChildren(view);
}
addEventListener('hashchange', render);
render();
