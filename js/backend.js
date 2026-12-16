// Where likes and comments are kept. Live: Supabase over plain HTTPS (no SDK), protected by the row rules in backend/supabase.sql.
// On localhost without a Supabase project: this browser only, so the pages can be tried out. Otherwise null, and the UI hides itself.
import { SUPABASE, OWNER_UID, IS_LOCAL } from './config.js';
import { slugify, store } from './dom.js';

export const MAX_PER_ENTRY = 10; // comments one visitor may leave on one entry (also enforced by the database)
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
    subscribe: async () => true,
    remove: async (id, cid) => edit((d) => { d.comments[id] = (d.comments[id] || []).filter((c) => c.id !== cid && c.reply !== cid); }),
  };
};

// --- Supabase ---
const supabase = ({ url, anonKey }) => {
  const base = url.replace(/\/+$/, '');
  const request = async (path, { body, headers, method } = {}) => {
    let res;
    try { res = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: { apikey: anonKey, 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw Object.assign(new Error('offline'), { code: 'OFFLINE' }); }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data && (data.message || data.msg || data.error_description)) || String(res.status);
      const code = msg === 'LIMIT' ? 'LIMIT' : res.status === 429 ? 'RESOURCE_EXHAUSTED' : res.status === 401 || res.status === 403 ? 'PERMISSION_DENIED' : msg;
      throw Object.assign(new Error(msg), { status: res.status, code, pg: data && data.code });
    }
    return data;
  };
  const rest = async (path, opts = {}) => request(`/rest/v1/${path}`, { ...opts, headers: { Authorization: `Bearer ${opts.auth || anonKey}`, ...opts.headers } });

  // A visitor is an anonymous id, created on their first like or comment and kept in this browser. No name, no email.
  let self = null; // the same, for browsers that block storage
  const who = () => store.get('visitor') || self;
  let session = null, pending = null;
  const keep = (r) => { self = { uid: r.user.id, refresh: r.refresh_token }; store.set('visitor', self); session = { token: r.access_token, until: Date.now() + (r.expires_in - 120) * 1000 }; return r.access_token; };
  const signIn = async () => {
    const me = who();
    if (me) {
      try { return keep(await request('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: me.refresh } })); }
      catch (e) { if (e.status !== 400 && e.status !== 401) throw e; } // the id no longer exists: make a new one
    }
    return keep(await request('/auth/v1/signup', { body: {} }));
  };
  const token = () => (session && Date.now() < session.until ? Promise.resolve(session.token) : (pending = pending || signIn().finally(() => { pending = null; })));

  let counts = null;
  const liked = () => new Set(store.get('liked', []));
  const remember = (id, on) => { const l = liked(); if (on) l.add(id); else l.delete(id); store.set('liked', [...l]); };
  const read = (r) => ({ id: r.id, uid: r.uid, name: r.name, text: r.text, reply: r.reply || null, at: Date.parse(r.at) });

  return {
    uid: () => who()?.uid || null,
    isOwner: () => !!OWNER_UID && who()?.uid === OWNER_UID,
    ownerSignIn: async (email, password) => {
      const r = await request('/auth/v1/token?grant_type=password', { body: { email, password } });
      keep(r);
      return r.user.id === OWNER_UID;
    },
    signOut: () => { self = session = null; store.set('visitor', null); },

    liked: (id) => liked().has(id),
    likes: () => (counts = counts || rest('entry_likes?select=entry,likes&limit=1000')
      .then((rows) => new Map(rows.map((r) => [r.entry, r.likes])))
      .catch((e) => { counts = null; throw e; })),
    likesOf: (id) => (counts ? counts.then((all) => all.get(id) || 0) : rest(`entry_likes?select=likes&entry=eq.${encodeURIComponent(id)}`).then((rows) => rows[0]?.likes || 0)),
    // Gives false when the database already had it that way: an earlier try arrived and only its answer got lost.
    like: async (id, on) => {
      const auth = await token(), visitor = who().uid;
      remember(id, on); // before sending, so closing the page halfway doesn't forget it
      try {
        let changed = true;
        if (on) {
          try { await rest('likes', { auth, body: { entry: id }, headers: { Prefer: 'return=minimal' } }); }
          catch (e) { if (e.pg !== '23505') throw e; changed = false; }
        } else {
          changed = (await rest(`likes?entry=eq.${encodeURIComponent(id)}&visitor=eq.${visitor}`, { auth, method: 'DELETE', headers: { Prefer: 'return=representation' } })).length > 0;
        }
        if (changed && counts) counts.then((all) => all.set(id, Math.max(0, (all.get(id) || 0) + (on ? 1 : -1))), () => {});
        return changed;
      } catch (e) { counts = null; remember(id, !on); throw e; }
    },

    comments: async (id) => (await rest(`comments?select=id,uid,name,text,reply,at&entry=eq.${encodeURIComponent(id)}&order=at&limit=300`)).map(read),
    post: async (id, { name, text, reply }) => {
      const auth = await token();
      const [row] = await rest('comments', { auth, body: { entry: id, name, text, ...(reply ? { reply } : {}) }, headers: { Prefer: 'return=representation' } });
      return read(row);
    },
    // Gives false when the address is already on the list.
    subscribe: async (email) => {
      try { await rest('subscribers', { body: { email }, headers: { Prefer: 'return=minimal' } }); }
      catch (e) { if (e.pg !== '23505') throw e; return false; }
      return true;
    },
    // Owner only: emails subscribers about a new entry (backend/notify-subscribers.js). Resolves { total, sent, failed }.
    notify: async (body) => {
      const auth = await token();
      let res;
      try { res = await fetch(`${base}/functions/v1/notify-subscribers`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
      catch { throw Object.assign(new Error('No connection.'), { code: 'OFFLINE' }); }
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && data.error) || `Failed (${res.status})`);
      return data;
    },
    remove: async (id, cid) => { await rest(`comments?id=eq.${encodeURIComponent(cid)}`, { auth: await token(), method: 'DELETE' }); },
  };
};

export const backend = SUPABASE.url && SUPABASE.anonKey ? supabase(SUPABASE) : IS_LOCAL ? preview() : null;

// What went wrong, in words a visitor can act on.
export const explain = (e) => ({
  OFFLINE: 'No connection. Check your internet and try again.',
  LIMIT: `That's ${MAX_PER_ENTRY} comments from you on this entry, which is the limit.`,
  PERMISSION_DENIED: "That wasn't accepted. Reload the page and try again.",
  RESOURCE_EXHAUSTED: 'Too many people are here today. Try again tomorrow.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries from your network. Wait a while and try again.',
}[e && e.code] || "That didn't go through. Try again in a moment.");
