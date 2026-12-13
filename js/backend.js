// Where likes and comments are kept. Live: Firestore over plain HTTPS (no SDK), protected by backend/firestore.rules.
// On localhost without a Firebase project: this browser only, so the pages can be tried out. Otherwise null, and the UI hides itself.
import { FIREBASE, OWNER_UID, IS_LOCAL } from './config.js';
import { slugify, store } from './dom.js';

export const MAX_PER_ENTRY = 10; // comments one visitor may leave on one entry (also enforced by the rules)
export const entryId = (section, slug) => `${section}--${slugify(slug)}`;

// --- This browser only ---
const preview = () => {
  const all = () => store.get('preview-social', { likes: {}, comments: {} });
  const edit = (fn) => { const d = all(); fn(d); store.set('preview-social', d); };
  return {
    preview: true,
    uid: () => 'you', isOwner: () => false,
    liked: (id) => !!all().likes[id],
    likes: async () => new Map(Object.entries(all().likes)),
    likesOf: async (id) => all().likes[id] || 0,
    like: async (id, on) => edit((d) => { if (on) d.likes[id] = 1; else delete d.likes[id]; }),
    comments: async (id) => all().comments[id] || [],
    post: async (id, { name, text, reply }) => {
      const c = { id: `you-${Date.now()}`, uid: 'you', name, text, reply, at: Date.now() };
      edit((d) => { (d.comments[id] = d.comments[id] || []).push(c); });
      return c;
    },
    remove: async (id, cid) => edit((d) => { d.comments[id] = (d.comments[id] || []).filter((c) => c.id !== cid && c.reply !== cid); }),
  };
};

// --- Firestore ---
const firestore = ({ projectId, apiKey }) => {
  const ROOT = `projects/${projectId}/databases/(default)/documents`;
  const API = `https://firestore.googleapis.com/v1/${ROOT}`;
  const key = `key=${encodeURIComponent(apiKey)}`;

  const request = async (url, init) => {
    let res;
    try { res = await fetch(url, init); } catch { throw Object.assign(new Error('offline'), { code: 'OFFLINE' }); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = data.error || {}; throw Object.assign(new Error(e.message || String(res.status)), { status: res.status, code: e.status || e.message }); }
    return data;
  };
  const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // A visitor is an anonymous id, created on their first like or comment and kept in this browser. No name, no email.
  let self = null; // the same, for browsers that block storage
  const who = () => store.get('visitor') || self;
  let session = null, pending = null;
  const keep = (uid, refresh, token, seconds) => { self = { uid, refresh }; store.set('visitor', self); session = { token, until: Date.now() + (seconds - 120) * 1000 }; return token; };
  const signIn = async () => {
    const me = who();
    if (me) {
      try {
        const r = await request(`https://securetoken.googleapis.com/v1/token?${key}`, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: me.refresh }) });
        return keep(r.user_id, r.refresh_token, r.id_token, +r.expires_in);
      } catch (e) { if (e.status !== 400) throw e; } // the id no longer exists: make a new one
    }
    const r = await request(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?${key}`, json({ returnSecureToken: true }));
    return keep(r.localId, r.refreshToken, r.idToken, +r.expiresIn);
  };
  const token = () => (session && Date.now() < session.until ? Promise.resolve(session.token) : (pending = pending || signIn().finally(() => { pending = null; })));
  const commit = async (writes) => {
    const auth = `Bearer ${await token()}`, post = json({ writes });
    return request(`${API}:commit`, { ...post, headers: { ...post.headers, Authorization: auth } });
  };

  let counts = null;
  const liked = () => new Set(store.get('liked', []));
  const remember = (id, on) => { const l = liked(); if (on) l.add(id); else l.delete(id); store.set('liked', [...l]); };
  const exists = async (doc) => {
    try { await request(`https://firestore.googleapis.com/v1/${doc}`, { headers: { Authorization: `Bearer ${await token()}` } }); return true; }
    catch (e) { if (e.status === 404) return false; throw e; }
  };
  const now = [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }];
  const str = (v) => ({ stringValue: v });
  const read = (doc) => { const f = doc.fields || {}; return { id: doc.name.split('/').pop(), uid: f.uid?.stringValue, name: f.name?.stringValue || '', text: f.text?.stringValue || '', reply: f.reply?.stringValue || null, at: Date.parse(f.at?.timestampValue || doc.createTime) }; };

  return {
    uid: () => who()?.uid || null,
    isOwner: () => !!OWNER_UID && who()?.uid === OWNER_UID,
    ownerSignIn: async (email, password) => {
      const r = await request(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?${key}`, json({ email, password, returnSecureToken: true }));
      keep(r.localId, r.refreshToken, r.idToken, +r.expiresIn);
      return r.localId === OWNER_UID;
    },
    signOut: () => { self = session = null; store.set('visitor', null); },

    liked: (id) => liked().has(id),
    likes: () => (counts = counts || request(`${API}/entries?pageSize=300&${key}`)
      .then((r) => new Map((r.documents || []).map((d) => [d.name.split('/').pop(), +(d.fields?.likes?.integerValue || 0)])))
      .catch((e) => { counts = null; throw e; })),
    // One entry's number costs one read; the list above costs one read per liked entry.
    likesOf: (id) => (counts ? counts.then((all) => all.get(id) || 0) : request(`${API}:batchGet?${key}`, json({ documents: [`${ROOT}/entries/${id}`] })).then(([r]) => +(r.found?.fields?.likes?.integerValue || 0))),
    // The like and the counter change together or not at all; the rules refuse one without the other.
    // Gives false when the database already had it that way: an earlier try arrived and only its answer got lost.
    like: async (id, on) => {
      await token();
      const entry = `${ROOT}/entries/${id}`, doc = `${entry}/likes/${who().uid}`;
      const counter = { update: { name: entry, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: [{ fieldPath: 'likes', increment: { integerValue: on ? '1' : '-1' } }] };
      const row = on ? { update: { name: doc, fields: {} }, updateTransforms: now, currentDocument: { exists: false } } : { delete: doc, currentDocument: { exists: true } };
      remember(id, on); // before sending, so closing the page halfway doesn't forget it
      try {
        await commit([row, counter]);
        if (counts) counts.then((all) => all.set(id, Math.max(0, (all.get(id) || 0) + (on ? 1 : -1))), () => {});
        return true;
      } catch (e) {
        counts = null;
        if (e.code !== 'OFFLINE' && await exists(doc).catch(() => !on) === on) return false;
        remember(id, !on);
        throw e;
      }
    },

    comments: async (id) => ((await request(`${API}/entries/${id}/comments?pageSize=300&orderBy=at&${key}`)).documents || []).map(read),
    post: async (id, { name, text, reply }, existing = []) => {
      await token();
      const uid = who().uid, taken = new Set(existing.map((c) => c.id));
      const n = Array.from({ length: MAX_PER_ENTRY }, (_, i) => i).find((i) => !taken.has(`${uid}-${i}`));
      if (n == null) throw Object.assign(new Error('limit'), { code: 'LIMIT' });
      const doc = `${ROOT}/entries/${id}/comments/${uid}-${n}`;
      const r = await commit([{ update: { name: doc, fields: { uid: str(uid), name: str(name), text: str(text), ...(reply ? { reply: str(reply) } : {}) } }, updateTransforms: now, currentDocument: { exists: false } }]);
      return { id: `${uid}-${n}`, uid, name, text, reply: reply || null, at: Date.parse(r.commitTime) || Date.now() };
    },
    remove: (id, cid) => commit([{ delete: `${ROOT}/entries/${id}/comments/${cid}` }]),
  };
};

export const backend = FIREBASE.projectId && FIREBASE.apiKey ? firestore(FIREBASE) : IS_LOCAL ? preview() : null;

// What went wrong, in words a visitor can act on.
export const explain = (e) => ({
  OFFLINE: 'No connection. Check your internet and try again.',
  LIMIT: `That's ${MAX_PER_ENTRY} comments from you on this entry, which is the limit.`,
  PERMISSION_DENIED: "That wasn't accepted. Reload the page and try again.",
  RESOURCE_EXHAUSTED: 'Too many people are here today. Try again tomorrow.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries from your network. Wait a while and try again.',
}[e && e.code] || "That didn't go through. Try again in a moment.");
