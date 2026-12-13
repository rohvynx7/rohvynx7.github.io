// Like button, share button and comments. Everything people type is shown as plain text, never as HTML.
import { OWNER_UID } from './config.js';
import { backend, explain, entryId } from './backend.js';
import { Heart, Planet } from './engrave.js';
import { h, ago, prettyDate, store } from './dom.js';

export function LikeButton(section, slug) {
  if (!backend) return null;
  const id = entryId(section, slug), count = h('span', { class: 'n' }), word = h('span'), note = h('p', { class: 'note', role: 'status' });
  const btn = h('button', { class: 'like', type: 'button' }, Heart(30), word, count);
  let have = backend.liked(id), want = have, total = null, busy = false;
  const paint = () => {
    const n = total == null ? 0 : Math.max(0, total + (want ? 1 : 0) - (have ? 1 : 0));
    btn.setAttribute('aria-pressed', want);
    word.textContent = want ? 'Liked' : 'Like';
    count.textContent = n || '';
  };
  btn.addEventListener('click', async () => {
    want = !want; note.textContent = ''; paint();
    if (busy) return; // the loop below picks up the latest wish
    busy = true;
    try {
      while (have !== want) {
        const w = want;
        if (await backend.like(id, w) === false) total = await backend.likesOf(id).catch(() => total); // it was already so: ask for the real number
        else if (total != null) total += w ? 1 : -1;
        have = w;
      }
    } catch (e) { want = have; note.textContent = explain(e); }
    busy = false; paint();
  });
  backend.likesOf(id).then((n) => { total = Math.max(n, have ? 1 : 0); paint(); }).catch(() => {});
  paint();
  return h('div', { class: 'like-box' }, btn, note);
}

// Fills in "3 likes" next to each row of a list once the numbers arrive.
export function paintLikes(root, section) {
  if (!backend) return;
  backend.likes().then((all) => {
    for (const el of root.querySelectorAll('[data-likes]')) {
      const n = all.get(entryId(section, el.dataset.likes)) || 0;
      if (n) el.replaceChildren(Heart(15), String(n), h('span', { class: 'sr' }, n === 1 ? ' like' : ' likes'));
    }
  }).catch(() => {});
}

export function ShareButton(title) {
  const btn = h('button', { class: 'quiet', type: 'button' }, 'Share');
  btn.addEventListener('click', async () => {
    const url = location.href;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title, url }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(url); btn.textContent = 'Link copied'; } catch { btn.textContent = 'Copy the address bar'; }
    setTimeout(() => { btn.textContent = 'Share'; }, 2200);
  });
  return btn;
}

const NAME_MAX = 40, TEXT_MAX = 1000;

function Form({ submit, cancel, label = 'Post comment' }) {
  const face = h('div', { class: 'face' });
  const name = h('input', { type: 'text', name: 'name', maxlength: NAME_MAX, required: true, autocomplete: 'nickname', value: store.get('name', '') });
  const text = h('textarea', { name: 'text', rows: 3, maxlength: TEXT_MAX, required: true });
  const left = h('span', { class: 'left' }), error = h('p', { class: 'error', role: 'alert' });
  const send = h('button', { class: 'button', type: 'submit' }, label);
  const draw = () => face.replaceChildren(Planet(name.value, 44));
  const fit = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight + 2}px`; const n = TEXT_MAX - text.value.length; left.textContent = n < 150 ? `${n} characters left` : ''; };
  name.addEventListener('input', draw);
  text.addEventListener('input', fit);
  const form = h('form', { class: 'say', novalidate: true }, face, h('div', { class: 'fields' },
    h('label', {}, h('span', {}, 'Name'), name),
    h('label', {}, h('span', {}, 'Comment'), text), left, error,
    h('div', { class: 'send' }, send, cancel ? h('button', { class: 'quiet', type: 'button', onclick: cancel }, 'Cancel') : h('p', { class: 'hint' }, 'No account needed. Your name draws your planet.'))));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const n = name.value.trim(), t = text.value.trim();
    error.textContent = !n ? 'Add a name first. Anything works.' : !t ? 'Write something first.' : '';
    if (error.textContent) { (n ? text : name).focus(); return; }
    send.disabled = true; send.textContent = 'Posting';
    try { await submit({ name: n, text: t }); store.set('name', n); text.value = ''; fit(); }
    catch (e) { error.textContent = explain(e); }
    send.disabled = false; send.textContent = label;
  });
  text.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) form.requestSubmit(); });
  draw();
  return { form, focus: () => (name.value ? text : name).focus() };
}

export function Comments(section, slug) {
  if (!backend) return null;
  const id = entryId(section, slug);
  const heading = h('h2', {}, 'Comments'), body = h('div', { class: 'thread' }, h('p', { class: 'hint' }, 'Loading comments'));
  let all = [];

  const add = async (values) => { const c = await backend.post(id, values, all); all.push(c); paint(); const el = body.querySelector(`[data-id="${CSS.escape(c.id)}"]`); if (el) { el.classList.add('fresh'); el.scrollIntoView({ block: 'nearest' }); } };

  const One = (c, replies = []) => {
    const mine = c.uid === backend.uid(), author = !!OWNER_UID && c.uid === OWNER_UID;
    const slot = h('div'), error = h('p', { class: 'error', role: 'alert' });
    const reply = h('button', { class: 'quiet', type: 'button' }, 'Reply');
    reply.addEventListener('click', () => {
      const f = Form({ label: 'Post reply', cancel: () => { slot.replaceChildren(); reply.focus(); }, submit: (v) => add({ ...v, reply: c.reply || c.id }) });
      slot.replaceChildren(f.form); f.focus();
    });
    const del = h('button', { class: 'quiet', type: 'button' }, 'Delete');
    let armed = null;
    del.addEventListener('click', async () => {
      if (!armed) { del.textContent = 'Delete for good?'; armed = setTimeout(() => { armed = null; del.textContent = 'Delete'; }, 3500); return; }
      clearTimeout(armed); armed = null; del.disabled = true;
      try { await backend.remove(id, c.id); all = all.filter((x) => x.id !== c.id); paint(); }
      catch (e) { error.textContent = explain(e); del.disabled = false; del.textContent = 'Delete'; }
    });
    return h('li', { 'data-id': c.id },
      h('div', { class: 'face' }, Planet(c.name, 44)),
      h('div', { class: 'words' },
        h('p', { class: 'by' }, h('strong', {}, c.name), author ? h('span', { class: 'author' }, 'Author') : null, h('time', { datetime: new Date(c.at).toISOString(), title: prettyDate(new Date(c.at).toISOString()) }, ago(c.at))),
        h('p', { class: 'text' }, c.text),
        h('p', { class: 'acts' }, reply, mine || backend.isOwner() ? del : null), error, slot,
        replies.length ? h('ol', {}, replies.map((r) => One(r))) : null));
  };

  const paint = () => {
    const ids = new Set(all.map((c) => c.id));
    const top = all.filter((c) => !c.reply || !ids.has(c.reply)), under = (c) => all.filter((r) => r.reply === c.id);
    heading.replaceChildren('Comments', all.length ? h('span', { class: 'n' }, String(all.length)) : '');
    body.replaceChildren(top.length ? h('ol', {}, top.map((c) => One(c, under(c)))) : h('p', { class: 'hint' }, 'No comments yet. Say something.'));
  };
  const load = async () => {
    try { all = await backend.comments(id); paint(); }
    catch (e) { body.replaceChildren(h('p', { class: 'hint' }, `Comments didn't load. ${explain(e)} `, h('button', { class: 'quiet', type: 'button', onclick: load }, 'Try again'))); }
  };
  load();
  return h('section', { class: 'comments', 'aria-label': 'Comments' }, heading,
    backend.preview ? h('p', { class: 'local-note' }, 'Test mode: likes and comments stay in this browser until the live database is connected.') : null,
    Form({ submit: add }).form, body);
}
