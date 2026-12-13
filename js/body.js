// Entry text -> page. The short list of what can be written is in js/write.js (Formatting).
import { LINK_INKS } from './config.js';
import { assetURL } from './content.js';
import { h, ext } from './dom.js';

const YT = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?:[?&#]\S*)?$/;
const IMG = /^!\[([^\]]*)\]\(([^\s)]+)\)$/;
const LONE_LINK = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/;
const BULLET = /^[-*•]\s+(.+)/, NUMBER = /^\d{1,3}[.)]\s+(.+)/, QUOTE = /^>\s?(.*)/, HEADING = /^(#{1,3})\s+(.+)/, RULE = /^(?:-{3,}|\*{3,})$/, FENCE = /^```/;

const Player = (id) => h('div', { class: 'video' }, h('iframe', {
  src: `https://www.youtube-nocookie.com/embed/${id}`, title: 'YouTube video', loading: 'lazy', allowfullscreen: true,
  allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin' }));

// A link; if its site has a brand colour (config.js), hovering floods the letters with ink from where the pointer entered.
const inkFor = (href) => { try { const host = new URL(href).hostname.replace(/^www\./, ''); const k = Object.keys(LINK_INKS).find((d) => host === d || host.endsWith(`.${d}`)); return k && LINK_INKS[k]; } catch { return null; } };
function Link(href, label) {
  const ink = inkFor(href);
  const a = h('a', { href, ...ext }, label);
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

// Inside a line: `code`, [label](url), bare links, **bold**, *italic* or _italic_, ~~struck~~. The earliest one wins.
const INLINE = [
  [/`([^`]+)`/, (m) => h('code', {}, m[1])],
  [/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/, (m) => Link(m[2], inline(m[1]))],
  [/https?:\/\/[^\s<]+/, (m) => { m[0] = m[0].replace(/[.,;:!?)\]'"*_]+$/, ''); return Link(m[0], m[0].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')); }], // trailing punctuation stays outside
  [/\*\*(\S|\S.*?\S)\*\*/, (m) => h('strong', {}, inline(m[1]))],
  [/(^|[^\w*])\*([^\s*]|[^\s*][^*]*[^\s*])\*(?![\w*])/, (m) => [m[1], h('em', {}, inline(m[2]))]],
  [/(^|[^\w_])_([^\s_]|[^\s_][^_]*[^\s_])_(?![\w_])/, (m) => [m[1], h('em', {}, inline(m[2]))]],
  [/~~(\S|\S.*?\S)~~/, (m) => h('s', {}, inline(m[1]))],
];
function inline(text) {
  const out = [];
  let rest = String(text);
  while (rest) {
    let hit = null, make = null;
    for (const [re, fn] of INLINE) { const m = re.exec(rest); if (m && (!hit || m.index < hit.index)) { hit = m; make = fn; } }
    if (!hit) { out.push(rest); break; }
    const node = make(hit);
    out.push(rest.slice(0, hit.index), node);
    rest = rest.slice(hit.index + hit[0].length);
  }
  return out;
}
const withBreaks = (lines) => lines.flatMap((l, i) => (i ? [h('br'), ...inline(l)] : inline(l)));

// Pictures. Several on neighbouring lines share a row, all at the same height. The size in the file name (-1600x900.webp) reserves the space.
function Shots(items, resolve) {
  const many = items.length > 1;
  return h('div', { class: many ? 'shots many' : 'shots' }, items.map(([caption, name]) => {
    const src = resolve(name), size = /-(\d{2,5})x(\d{2,5})\.\w+$/.exec(name);
    const fig = h('figure');
    const share = (w, t) => { if (many && w && t) fig.style.setProperty('--r', (w / t).toFixed(3)); };
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', width: size && size[1], height: size && size[2] });
    const fail = () => { fig.className = 'broken'; fig.replaceChildren(h('figcaption', {}, `This picture didn't load: ${caption || name}`)); };
    if (size) share(+size[1], +size[2]); else img.addEventListener('load', () => share(img.naturalWidth, img.naturalHeight));
    img.addEventListener('error', fail);
    fig.append(h('a', { class: 'zoom', href: src || '#', 'data-caption': caption, 'aria-label': `View larger: ${caption || 'picture'}` }, img));
    if (caption) fig.append(h('figcaption', {}, inline(caption)));
    if (!src) fail();
    return fig;
  }));
}

// Full-screen picture viewer: arrow keys or buttons move through every picture in the entry, Esc closes.
function view(links, at) {
  const img = h('img', { alt: '' }), cap = h('p'), count = h('span');
  const show = (i) => {
    at = (i + links.length) % links.length;
    img.src = links[at].href; img.alt = links[at].dataset.caption || 'Picture';
    cap.textContent = links[at].dataset.caption || '';
    count.textContent = links.length > 1 ? `${at + 1} of ${links.length}` : '';
  };
  const btn = (label, fn) => h('button', { type: 'button', onclick: fn }, label);
  const box = h('dialog', { class: 'viewer', 'aria-label': 'Picture viewer' },
    img, h('div', { class: 'viewer-bar' }, cap, count, links.length > 1 ? [btn('Previous', () => show(at - 1)), btn('Next', () => show(at + 1))] : null, btn('Close', () => box.close())));
  box.addEventListener('click', (ev) => { if (ev.target === box || ev.target === img) box.close(); });
  box.addEventListener('keydown', (ev) => { if (links.length > 1 && ev.key === 'ArrowRight') show(at + 1); else if (links.length > 1 && ev.key === 'ArrowLeft') show(at - 1); });
  box.addEventListener('close', () => box.remove());
  show(at);
  document.body.append(box);
  box.showModal();
}

// resolve: picture name -> address (the editor passes its own, for pictures that aren't uploaded yet)
export function Body(text, resolve = assetURL) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.trimEnd());
  const out = [];
  let para = [];
  const flush = () => {
    if (!para.length) return;
    const lone = para.length === 1 && LONE_LINK.exec(para[0]); // a link on its own becomes a button
    out.push(lone ? h('p', {}, h('a', { class: 'button', href: lone[2], ...ext }, lone[1])) : h('p', {}, withBreaks(para)));
    para = [];
  };
  const run = (i, re) => { const got = []; let m; while (i < lines.length && (m = re.exec(lines[i].trim()))) { got.push(m); i++; } return got; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    let m;
    if (!line) flush();
    else if (FENCE.test(line)) {
      flush();
      const code = [];
      while (++i < lines.length && !FENCE.test(lines[i].trim())) code.push(lines[i]);
      out.push(h('pre', { tabindex: 0 }, h('code', {}, code.join('\n'))));
    } else if ((m = HEADING.exec(line))) { flush(); out.push(h(m[1].length === 3 ? 'h3' : 'h2', {}, inline(m[2]))); }
    else if (RULE.test(line)) { flush(); out.push(h('hr')); }
    else if ((m = YT.exec(line))) { flush(); out.push(Player(m[1])); }
    else {
      const kind = [[IMG, (g) => Shots(g.map((x) => [x[1].trim(), x[2]]), resolve)],
        [QUOTE, (g) => h('blockquote', {}, h('p', {}, withBreaks(g.map((x) => x[1]))))],
        [BULLET, (g) => h('ul', {}, g.map((x) => h('li', {}, inline(x[1]))))],
        [NUMBER, (g) => h('ol', { start: parseInt(g[0][0], 10) }, g.map((x) => h('li', {}, inline(x[1]))))]].find(([re]) => re.test(line));
      if (!kind) { para.push(line); continue; }
      flush();
      const got = run(i, kind[0]);
      out.push(kind[1](got));
      i += got.length - 1;
    }
  }
  flush();
  const root = h('div', { class: 'body' }, out);
  root.addEventListener('click', (ev) => {
    const a = ev.target.closest('a.zoom');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    const all = [...root.querySelectorAll('a.zoom')];
    view(all, all.indexOf(a));
  });
  return root;
}

// The entry's own words with all formatting removed (for lists and search).
export const plain = (text) => String(text || '').replace(/```[\s\S]*?(```|$)/g, ' ').split('\n')
  .filter((l) => !IMG.test(l.trim()) && !YT.test(l.trim()) && !LONE_LINK.test(l.trim()) && !RULE.test(l.trim()))
  .map((l) => l.trim().replace(/^(#{1,3}|>|[-*•]|\d{1,3}[.)])\s+/, '')).join(' ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/\*\*|~~|`/g, '').replace(/(^|[^\w*])\*([^*\n]+)\*/g, '$1$2').replace(/\s+/g, ' ').trim();

export const firstPicture = (text) => {
  for (const l of String(text || '').split('\n')) { const m = IMG.exec(l.trim()); if (m) { const size = /-(\d{2,5})x(\d{2,5})\.\w+$/.exec(m[2]); return { name: m[2], src: assetURL(m[2]), caption: m[1], w: size && +size[1], h: size && +size[2] }; } }
  return null;
};
