// The writing desk: #/write for something new, #/write/<section>/<slug> to edit. Anyone may open it; only the owner's key can publish.
import { Body } from './body.js';
import { Stamp } from './components.js';
import { assetURL, normalise, rememberEntries } from './content.js';
import { getKey, setKey, testKey, readEntries, saveEntries, NEW_KEY } from './github.js';
import { backend, explain } from './backend.js';
import { CONTENT_REPO } from './config.js';
import { h, ext, slugify, store, tagsOf, today } from './dom.js';

if (!document.querySelector('link[href*="write.css"]')) await new Promise((ready) => document.head.append(h('link', { rel: 'stylesheet', href: 'css/write.css?v=3', onload: ready, onerror: ready })));

const FORMATTING = [
  ['**bold** *italic* ~~no~~', 'Bold, italic, crossed out'],
  ['## Heading', 'A heading'],
  ['- one\n- two', 'A list. Use 1. and 2. for numbers'],
  ['> words', 'A quote'],
  ['[words](https://...)', 'A link. Alone on a line, it becomes a button'],
  ['https://youtu.be/...', 'Alone on a line, a video player'],
  ['![caption](picture)', 'A picture. This line is added for you; type the caption between the [ ]. Pictures on neighbouring lines sit side by side'],
  ['```\ncode\n```', 'Code'],
  ['---', 'A wave between two parts'],
];
const TEMPLATE = ['## What I did', '## What broke', "## What's next"].join('\n\n\n\n');
const PICTURE = /!\[[^\]]*\]\(([^\s)]+)\)/g;
const LONGEST = 1800; // pictures are scaled down to this many pixels
const FIELDS = ['section', 'title', 'date', 'tags', 'body'];

// Pictures wait in the browser's own database until they are published (localStorage is too small for them).
const open = () => new Promise((ok, no) => { const r = indexedDB.open('writing-desk', 1); r.onupgradeneeded = () => r.result.createObjectStore('pictures'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const shelf = async (mode, act) => {
  const db = await open();
  try { return await new Promise((ok, no) => { const t = db.transaction('pictures', mode), r = act(t.objectStore('pictures')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); }
  finally { db.close(); }
};

// Any picture the browser can read -> a small one with no camera or location data in it.
async function shrink(file) {
  let map;
  try { map = await createImageBitmap(file); } catch { throw new Error(`This browser can't open ${file.name} as a picture. Save it as JPG or PNG and add it again.`); }
  const called = (w, t, type) => `${Math.random().toString(36).slice(2, 7)}-${w}x${t}.${type}`;
  if (file.type === 'image/gif') { // left alone, so it keeps moving
    if (file.size > 8e6) throw new Error(`${file.name} is over 8 MB. Make the GIF shorter, or put it on YouTube and paste the link.`);
    return { name: called(map.width, map.height, 'gif'), blob: file };
  }
  const k = Math.min(1, LONGEST / Math.max(map.width, map.height)), c = h('canvas', { width: Math.max(1, Math.round(map.width * k)), height: Math.max(1, Math.round(map.height * k)) }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(map, 0, 0, c.width, c.height);
  const save = (type) => new Promise((ok) => c.toBlob(ok, type, 0.86));
  let blob = await save('image/webp');
  if (!blob || blob.type !== 'image/webp') blob = await save('image/jpeg'); // Safari can't write WebP
  return { name: called(c.width, c.height, blob.type === 'image/webp' ? 'webp' : 'jpg'), blob };
}

// Where an entry sits in the file. Slugs can be left out there, so they are worked out the way the site does it.
const placeOf = (list, slug) => { const hit = normalise(list.map((e, at) => ({ ...e, at }))).find((e) => e.slug === slug); return hit ? hit.at : -1; };

export async function WritePage({ sections, lists, section: sid, slug, saved }) {
  if (slug && getKey() && lists.has(sid)) await readEntries(sid).then((now) => lists.set(sid, normalise(now))).catch(() => {}); // edit the newest version
  const old = slug ? (lists.get(sid) || []).find((e) => e.slug === slug) : null;
  if (slug && !old) return h('div', { class: 'page split' }, h('h1', {}, 'Not found'), h('p', { class: 'empty' }, 'That entry no longer exists. ', h('a', { href: '#/write' }, 'Write a new one')));

  const spot = old ? `draft:${sid}/${slug}` : 'draft:new';
  const start = old ? { section: sid, title: old.title, date: old.date || '', tags: tagsOf(old).map(([, t]) => t).join(', '), body: old.body || old.content || '' }
    : { section: sections.some((x) => x.id === sid) ? sid : sections[0].id, title: '', date: today(), tags: '', body: '' };
  const kept = store.get(spot), pics = new Map(); // pics: name -> { blob, url }, not uploaded yet

  // --- Fields ---
  const where = h('select', { id: 'w-section', disabled: !!old }, sections.map((x) => h('option', { value: x.id }, x.label)));
  const date = h('input', { id: 'w-date', type: 'date' });
  const title = h('textarea', { class: 'w-title', rows: 1, maxlength: 120, placeholder: 'Title', 'aria-label': 'Title', autocomplete: 'off' }); // a textarea, so long titles wrap
  const tags = h('input', { id: 'w-tags', type: 'text', placeholder: 'roblox, game dev', autocomplete: 'off' });
  const ideas = h('p', { class: 'ideas' });
  const body = h('textarea', { class: 'w-body', 'aria-label': 'Text', placeholder: 'What happened? Paste or drop pictures anywhere in here.' });
  const note = h('p', { class: 'hint', role: 'status' }), problem = h('p', { class: 'error', role: 'alert' });
  const go = h('button', { class: 'button', type: 'button' }, old ? 'Save changes' : 'Publish');
  const inputs = { section: where, title, date, tags, body };
  const values = () => Object.fromEntries(FIELDS.map((k) => [k, inputs[k].value]));
  const fill = (v) => { for (const k of FIELDS) inputs[k].value = v[k]; };
  const same = (a, b) => FIELDS.every((k) => a[k] === b[k]);
  const tagList = () => tagsOf({ tags: tags.value.split(',').map((t) => t.trim().replace(/^#/, '')) }).map(([, t]) => t);

  // --- Preview: drawn by the same code as the real page. Only blocks that changed are replaced, so videos and pictures don't blink. ---
  const heading = h('h1'), stamp = h('div'), page = Body('');
  const preview = h('section', { class: 'preview entry', 'aria-label': 'Preview' }, heading, stamp, page);
  const resolve = (name) => (pics.has(name) ? pics.get(name).url : assetURL(name));
  const draw = () => {
    const v = values(), list = tagList();
    heading.textContent = v.title || 'Title';
    heading.classList.toggle('faint', !v.title);
    stamp.replaceChildren(Stamp({ id: v.section }, { date: v.date, tags: list }, 100));
    const next = [...Body(v.body, resolve).children];
    next.forEach((el, i) => { const was = page.children[i]; if (!was) page.append(el); else if (!was.isEqualNode(el)) was.replaceWith(el); });
    while (page.children.length > next.length) page.lastElementChild.remove();
    template.hidden = v.section !== 'devlogs';
    const used = new Set(list.map((t) => t.toLowerCase())), seen = new Map(); // tags from earlier entries, most used first
    for (const e of lists.get(v.section) || []) for (const [k, t] of tagsOf(e)) if (!used.has(k)) seen.set(k, { t, n: (seen.get(k) || { n: 0 }).n + 1 });
    ideas.replaceChildren(...[...seen.values()].sort((a, b) => b.n - a.n).slice(0, 8).map(({ t }) => h('button', { type: 'button', class: 'tag', onclick: () => { tags.value = [...tagList(), t].join(', '); changed(); } }, `#${t}`)));
  };
  const grow = () => { if (CSS.supports('field-sizing', 'content')) return; const y = scrollY; for (const el of [title, body]) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 1}px`; } window.scrollTo(0, y); };
  let timer = 0;
  const keep = () => {
    clearTimeout(timer);
    const v = values(), clean = same(v, start);
    drop.hidden = clean;
    note.textContent = store.set(spot, clean ? null : v) ? (clean ? '' : 'Draft saved on this device') : "This browser won't keep drafts. Publish before closing the tab.";
  };
  const changed = () => { grow(); problem.textContent = ''; clearTimeout(timer); timer = setTimeout(() => { draw(); keep(); }, 160); };

  // --- Typing help ---
  const type = (text) => { body.focus(); if (!document.execCommand('insertText', false, text)) { body.setRangeText(text, body.selectionStart, body.selectionEnd, 'end'); changed(); } }; // execCommand keeps undo working
  const lineStart = (at) => (at ? body.value.lastIndexOf('\n', at - 1) + 1 : 0);
  const around = (a, b, hint) => { const { selectionStart: s, selectionEnd: e } = body, words = body.value.slice(s, e) || hint; type(a + words + b); body.setSelectionRange(s + a.length, s + a.length + words.length); };
  const link = () => { const { selectionStart: s, selectionEnd: e } = body, words = body.value.slice(s, e) || 'words'; type(`[${words}](https://)`); body.setSelectionRange(s + words.length + 11, s + words.length + 11); };
  const lines = (mark) => { // puts the mark before every chosen line, or takes it away again
    const s = lineStart(body.selectionStart), n = body.value.indexOf('\n', body.selectionEnd), e = n < 0 ? body.value.length : n;
    const rows = body.value.slice(s, e).split('\n'), off = rows.every((r) => r.startsWith(mark));
    body.focus(); body.setSelectionRange(s, e);
    type(rows.map((r) => (off ? r.slice(mark.length) : mark + r)).join('\n'));
  };
  body.addEventListener('keydown', (ev) => {
    const mod = ev.ctrlKey || ev.metaKey, act = mod && !ev.shiftKey && !ev.altKey && { b: () => around('**', '**', 'bold'), i: () => around('*', '*', 'italic'), k: link }[ev.key.toLowerCase()];
    if (act) { ev.preventDefault(); act(); return; }
    if (ev.key !== 'Enter' || ev.isComposing || mod || ev.shiftKey || body.selectionStart !== body.selectionEnd) return;
    const s = body.selectionStart, from = lineStart(s), m = /^(- |> |(\d{1,3})\. )(.*)$/.exec(body.value.slice(from, s));
    if (!m) return;
    ev.preventDefault(); // Enter carries a list on; Enter on an empty item ends it
    if (m[3].trim()) type(`\n${m[2] ? `${+m[2] + 1}. ` : m[1]}`); else { body.setSelectionRange(from, s); type('\n'); }
  });
  title.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); body.focus(); } });
  title.addEventListener('input', () => { if (title.value.includes('\n')) title.value = title.value.replace(/\s*\n\s*/g, ' '); }); // pasted line breaks

  // --- Pictures ---
  const picker = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  async function addPictures(files) {
    if (!files.length) return;
    problem.textContent = ''; note.textContent = files.length > 1 ? `Adding ${files.length} pictures` : 'Adding the picture';
    const added = [], failed = [];
    for (const f of files) {
      try {
        const p = await shrink(f);
        pics.set(p.name, { blob: p.blob, url: URL.createObjectURL(p.blob) });
        await shelf('readwrite', (s) => s.put(p.blob, p.name)).catch(() => {});
        added.push(p.name);
      } catch (e) { failed.push(e.message); }
    }
    note.textContent = '';
    if (added.length) {
      const at = body.selectionStart, before = body.value.slice(0, at), after = body.value.slice(body.selectionEnd);
      const gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
      type(`${gap}${added.map((n) => `![](${n})`).join('\n')}${after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'}`);
      body.setSelectionRange(at + gap.length + 2, at + gap.length + 2); // ready to type the first caption
    }
    problem.textContent = failed.join(' ');
  }
  picker.addEventListener('change', () => { addPictures([...picker.files]); picker.value = ''; });
  body.addEventListener('paste', (ev) => { const f = [...ev.clipboardData.files]; if (f.length) { ev.preventDefault(); addPictures(f); } });

  const tool = (label, act, hint) => h('button', { type: 'button', title: hint, onclick: act }, label);
  const template = tool('Template', () => { const at = body.selectionStart + TEMPLATE.indexOf('\n') + 2; type(TEMPLATE); body.setSelectionRange(at, at); }, "Three headings: what I did, what broke, what's next");
  const tools = h('div', { class: 'w-tools', role: 'group', 'aria-label': 'Formatting' },
    tool('Add pictures', () => picker.click(), 'You can also paste or drop them'), tool('Bold', () => around('**', '**', 'bold'), 'Ctrl+B'), tool('Italic', () => around('*', '*', 'italic'), 'Ctrl+I'),
    tool('Heading', () => lines('## ')), tool('List', () => lines('- ')), tool('Quote', () => lines('> ')), tool('Link', link, 'Ctrl+K'), template);

  // --- Publishing ---
  const sendMail = h('input', { type: 'checkbox', checked: true }), mailBox = h('label', { class: 'w-mail', hidden: true }, sendMail, ' Email subscribers'); // shown only to the author
  const done = h('div', { class: 'w-done', hidden: true, tabindex: '-1' });
  const finish = (sec, list, words, open, to) => {
    rememberEntries(sec.id, list); saved(sec.id, normalise(list));
    clearTimeout(timer); store.set(spot, null);
    for (const n of pics.keys()) shelf('readwrite', (s) => s.delete(n)).catch(() => {});
    done.replaceChildren(h('h1', {}, words), h('p', {}, 'Other people will see it within about five minutes.'),
      h('p', { class: 'acts' }, h('a', { class: 'button', href: to }, open), h('a', { class: 'quiet', href: '#/write', onclick: () => { if (location.hash === '#/write') dispatchEvent(new HashChangeEvent('hashchange')); } }, 'Write something new')));
    desk.classList.add('finished'); done.hidden = false;
    window.scrollTo(0, 0); done.focus({ preventScroll: true });
  };
  // Emails subscribers about a brand-new entry. If it fails, the entry is still published and the reason is shown here.
  const announce = async (sec, name, slug) => {
    const line = h('p', { class: 'hint', role: 'status' }, 'Emailing subscribers...');
    done.append(line);
    try {
      const r = await backend.notify({ section: sec.id, title: name, slug });
      line.textContent = !r.total ? 'No subscribers yet, so no emails went out.' : `Emailed ${r.sent} of ${r.total} subscribers.${r.failed ? ` ${r.failed} didn't get it.` : ''}`;
    } catch (e) { line.textContent = `The entry is published, but the emails didn't go out: ${e.message}`; }
  };
  // Runs a save with the buttons locked; asks for the key first if this device has none.
  const work = async (label, act) => {
    if (!getKey()) { connect(() => work(label, act)); return; }
    const was = go.textContent;
    problem.textContent = ''; go.textContent = label; go.disabled = true; if (remove) remove.disabled = true;
    try { await act(); } catch (e) { problem.textContent = e.message; note.textContent = ''; if (e.status === 401) { setKey(null); device(); } }
    go.textContent = was; go.disabled = false; if (remove) remove.disabled = false;
  };
  go.addEventListener('click', () => {
    keep();
    const v = values(), sec = sections.find((x) => x.id === v.section), name = v.title.trim();
    problem.textContent = !name ? 'Give it a title first.' : !v.body.trim() ? 'Write something first.' : '';
    if (problem.textContent) { show('write'); (name ? body : title).focus(); return; }
    work(old ? 'Saving' : 'Publishing', async () => {
      const base = old ? old.slug : slugify(name) || `entry-${v.date || today()}`;
      const fresh = [...new Set([...v.body.matchAll(PICTURE)].map((m) => m[1]))].filter((n) => pics.has(n)), path = (n) => `images/${sec.id}/${base}-${n}`;
      const entry = { slug: base, title: name, date: v.date, tags: tagList(), body: v.body.replace(PICTURE, (all, n) => (pics.has(n) ? all.replace(`(${n})`, `(${path(n)})`) : all)).trim() };
      const list = await saveEntries(sec.id, (now) => {
        const at = old ? placeOf(now, old.slug) : -1;
        if (at >= 0) { const { content, ...rest } = now[at]; return now.map((e, i) => (i === at ? { ...rest, ...entry } : e)); }
        const taken = new Set(normalise(now).map((e) => e.slug));
        for (let n = 2; taken.has(entry.slug); n++) entry.slug = `${base}-${n}`;
        const next = now.findIndex((e) => String((e && e.date) || '') <= v.date), i = next < 0 ? now.length : next; // newest first
        return [...now.slice(0, i), entry, ...now.slice(i)];
      }, { pictures: fresh.map((n) => ({ path: path(n), blob: pics.get(n).blob })), message: `${sec.label}: ${old ? 'edit' : 'add'} "${name}"`, progress: (t) => { note.textContent = t; } });
      finish(sec, list, old ? 'Saved' : 'Published', 'Open it', `#/${sec.id}/${encodeURIComponent(entry.slug)}`);
      if (!old && !mailBox.hidden && sendMail.checked) await announce(sec, name, entry.slug);
    });
  });

  let armed = 0;
  const remove = old && h('button', { class: 'quiet', type: 'button', onclick: () => {
    const rest = () => { clearTimeout(armed); armed = 0; remove.textContent = 'Delete this entry'; };
    if (!armed) { remove.textContent = 'Delete it for good?'; armed = setTimeout(rest, 4000); return; }
    rest();
    work('Deleting', async () => {
      const sec = sections.find((x) => x.id === sid);
      const list = await saveEntries(sid, (now) => { const at = placeOf(now, old.slug); return now.filter((_, i) => i !== at); }, { message: `${sec.label}: delete "${old.title}"` });
      finish(sec, list, 'Deleted', `Back to ${sec.label}`, `#/${sid}`);
    });
  } }, 'Delete this entry');

  // --- The key (once per device) ---
  function connect(then) {
    const field = h('input', { type: 'password', id: 'w-key', autocomplete: 'off', spellcheck: 'false', placeholder: 'github_pat_...' }), wrong = h('p', { class: 'error', role: 'alert' });
    const ok = h('button', { class: 'button', type: 'submit' }, 'Connect');
    const form = h('form', {}, h('h2', { id: 'w-connect-title' }, 'Connect GitHub'),
      h('p', {}, `Your entries live in your ${CONTENT_REPO.name} repository, so publishing needs a key from your GitHub account. You do this once per device.`),
      h('ol', {}, h('li', {}, h('a', { href: NEW_KEY, ...ext }, 'Open the key page on GitHub'), '. Most of it is filled in already.'),
        h('li', {}, 'Under Repository access, choose "Only select repositories" and pick ', h('strong', {}, CONTENT_REPO.name), '.'),
        h('li', {}, 'Press Generate token, copy the key and paste it here.')),
      h('div', { class: 'w-field' }, h('label', { for: 'w-key' }, 'Key'), field), wrong,
      h('p', { class: 'hint' }, `The key stays in this browser and only opens ${CONTENT_REPO.name}. Don't connect on a computer other people use.`),
      h('div', { class: 'send' }, ok, h('button', { class: 'quiet', type: 'button', onclick: () => box.close() }, 'Not now')));
    const box = h('dialog', { class: 'w-connect', 'aria-labelledby': 'w-connect-title' }, form);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const k = field.value.trim();
      if (!k) { wrong.textContent = 'Paste the key first.'; field.focus(); return; }
      ok.disabled = true; ok.textContent = 'Checking'; wrong.textContent = '';
      try { await testKey(k); setKey(k); device(); box.close(); if (then) then(); }
      catch (e) { wrong.textContent = e.message; ok.disabled = false; ok.textContent = 'Connect'; }
    });
    box.addEventListener('close', () => box.remove());
    document.body.append(box); box.showModal(); field.focus();
  }

  // --- What this device is allowed to do ---
  const status = h('div', { class: 'device' });
  const device = () => {
    const btn = (label, act) => h('button', { class: 'quiet', type: 'button', onclick: act }, label);
    const rows = [getKey() ? ['GitHub is connected, so you can publish from this device.', btn('Disconnect', () => { setKey(null); device(); })]
      : ["GitHub isn't connected on this device yet.", btn('Connect', () => connect())]];
    if (backend && backend.ownerSignIn) {
      if (backend.isOwner()) rows.push(["You're signed in as the author: your comments carry the badge, and you can delete anyone's.", btn('Sign out', () => { backend.signOut(); device(); })]);
      else {
        const mail = h('input', { type: 'email', placeholder: 'Email', 'aria-label': 'Email', autocomplete: 'username' }), pass = h('input', { type: 'password', placeholder: 'Password', 'aria-label': 'Password', autocomplete: 'current-password' }), wrong = h('span', { class: 'error', role: 'alert' });
        rows.push(['Sign in to comment as the author, delete comments and email subscribers about new entries.', h('form', { class: 'owner', novalidate: true, onsubmit: async (ev) => {
          ev.preventDefault(); wrong.textContent = '';
          try { if (await backend.ownerSignIn(mail.value.trim(), pass.value)) device(); else { backend.signOut(); wrong.textContent = "That account isn't the author."; } }
          catch (e) { wrong.textContent = e.status === 400 ? 'Wrong email or password.' : explain(e); }
        } }, mail, pass, h('button', { class: 'quiet', type: 'submit' }, 'Sign in'), wrong)]);
      }
    }
    mailBox.hidden = !!old || !(backend && backend.isOwner && backend.isOwner());
    status.replaceChildren(...rows.map(([words, act]) => h('div', {}, h('span', {}, words), act)));
  };

  // --- Page ---
  const field = (text, el) => h('div', { class: 'w-field' }, h('label', { for: el.id }, text), el);
  const form = h('div', { class: 'w-form' }, title,
    h('div', { class: 'w-row' }, field('Section', where), field('Date', date), field('Tags, separated by commas', tags)), ideas, tools, picker, body,
    h('details', { class: 'w-help' }, h('summary', {}, 'Formatting'), h('dl', {}, FORMATTING.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b))))));
  const tabs = h('div', { class: 'w-tabs', role: 'group', 'aria-label': 'View' });
  const drop = h('button', { class: 'quiet', type: 'button', onclick: () => { fill(start); changed(); } }, old ? 'Undo my changes' : 'Clear draft');
  const desk = h('div', { class: 'desk' }, h('div', { class: 'w-top' }, h('p', {}, old ? `Editing "${old.title}"` : 'New entry'), tabs),
    form, h('div', { class: 'pane' }, preview), h('div', { class: 'w-end' }, go, mailBox, problem, note, h('span', { class: 'w-more' }, drop, remove)), done, status);
  const show = (v) => { desk.dataset.show = v; for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.v === v); };
  tabs.append(...['Write', 'Preview'].map((t) => h('button', { type: 'button', 'data-v': t.toLowerCase(), onclick: () => show(t.toLowerCase()) }, t)));
  show('write');

  form.addEventListener('input', changed);
  desk.addEventListener('dragover', (ev) => { if ([...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); desk.classList.add('over'); } });
  desk.addEventListener('dragleave', (ev) => { if (!desk.contains(ev.relatedTarget)) desk.classList.remove('over'); });
  desk.addEventListener('drop', (ev) => { desk.classList.remove('over'); if (ev.dataTransfer.files.length) { ev.preventDefault(); addPictures([...ev.dataTransfer.files]); } });
  desk.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') ev.preventDefault(); }); // already saved

  fill({ ...start, ...kept });
  drop.hidden = same(values(), start);
  device(); draw();
  requestAnimationFrame(grow);
  // Pictures from an unfinished draft
  Promise.all([...body.value.matchAll(PICTURE)].map(async ([, n]) => {
    const blob = n.includes('/') ? null : await shelf('readonly', (s) => s.get(n)).catch(() => null);
    if (blob) pics.set(n, { blob, url: URL.createObjectURL(blob) });
  })).then(() => { if (pics.size) draw(); });
  return desk;
}
