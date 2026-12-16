// Supabase Edge Function "notify-subscribers". Two jobs:
//   POST  (the owner, signed in on the Write page): emails every subscriber about a new entry.
//   GET   ?token=...  (the unsubscribe link at the bottom of each email): removes that subscriber.
// Setup: backend/README.md ("Emails to subscribers"). Paste this whole file into the Supabase function editor.
// Turn OFF "Enforce JWT verification": the owner is checked in the code below instead.
// Secrets: BREVO_API_KEY, SENDER_EMAIL (optional: SENDER_NAME). SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

const OWNER_UID = 'a639247a-c7e9-407c-8d6e-bb5e0cb505b5'; // same id as js/config.js and backend/supabase.sql
const SITE = 'https://rohvynx7.github.io/';
const SITE_NAME = 'Rohit Karki';
const LOGO = `${SITE}icon.png`; // PNG on purpose: Gmail and Outlook don't show SVG pictures in email
const ALLOWED_ORIGINS = ['https://rohvynx7.github.io', 'http://localhost:8765'];
const BATCH = 10; // emails sent at the same time
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The line in the email, per section. "see " is added in front, so renders read "see I made Cactuss".
const SECTIONS = {
  devlogs: (t) => `${t} I made`,
  renders: (t) => `I made ${t}`,
  projects: (t) => `I made ${t}`,
  research: (t) => `I wrote ${t}`,
  writings: (t) => `I wrote ${t}`,
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The email for one subscriber. Exported so it can be checked without sending anything.
export function renderEmail({ section, title, slug, unsubscribe }) {
  const line = SECTIONS[section](title);
  const post = `${SITE}#/${section}/${encodeURIComponent(slug)}`;
  const subject = `see ${line}`;
  const text = `see ${line}\n\nHave a look: ${post}\n\nVisit the site: ${SITE}\n\nUnsubscribe: ${unsubscribe}\n`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#f3f3f1;font-family:Arial,Helvetica,sans-serif;color:#121212">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px 28px">
<tr><td>
<img src="${esc(LOGO)}" width="48" alt="${esc(SITE_NAME)}" style="display:block;width:48px;height:auto;border:0">
<p style="margin:12px 0 32px;font-size:16px;font-weight:bold">${esc(SITE_NAME)}</p>
<p style="margin:0 0 28px;font-size:24px;line-height:1.3">see ${esc(line)}</p>
<p style="margin:0 0 36px"><a href="${esc(post)}" style="display:inline-block;padding:12px 24px;background:#d4360a;color:#ffffff;border-radius:24px;text-decoration:none;font-weight:bold">Have a look</a></p>
<p style="margin:0;font-size:14px"><a href="${esc(SITE)}" style="color:#d4360a">Visit the site</a></p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#777777">You get this because you asked for new posts. <a href="${esc(unsubscribe)}" style="color:#777777">Unsubscribe</a></p>
</td></tr></table>
</body></html>`;
  return { subject, text, html };
}

const config = () => {
  const get = (k) => Deno.env.get(k) || '';
  return { url: get('SUPABASE_URL'), anonKey: get('SUPABASE_ANON_KEY'), serviceKey: get('SUPABASE_SERVICE_ROLE_KEY'), brevoKey: get('BREVO_API_KEY'), senderEmail: get('SENDER_EMAIL'), senderName: get('SENDER_NAME') || SITE_NAME };
};

const cors = (req) => {
  const origin = req.headers.get('origin');
  return { 'access-control-allow-origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0], vary: 'origin', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
};
const json = (req, status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors(req), 'content-type': 'application/json' } });
const plain = (req, status, words) => new Response(words, { status, headers: { ...cors(req), 'content-type': 'text/plain; charset=utf-8' } });

// Calls the database with the service key (bypasses the row rules; used only here, never sent to the browser).
const db = (env, path, init = {}) => fetch(`${env.url}/rest/v1/${path}`, { ...init, headers: { apikey: env.serviceKey, authorization: `Bearer ${env.serviceKey}`, ...(init.headers || {}) } });

async function everyone(env) {
  const all = [];
  for (let offset = 0; ; offset += 1000) { // the database returns at most 1000 rows per request
    const res = await db(env, `subscribers?select=email,token&order=at.asc,id.asc&limit=1000&offset=${offset}`);
    if (!res.ok) throw new Error(`Could not read the subscriber list (${res.status}).`);
    const rows = await res.json();
    all.push(...rows);
    if (rows.length < 1000) return all;
  }
}

// Is the person calling the owner? Asks Supabase who the token belongs to.
async function isOwner(env, req) {
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return false;
  const res = await fetch(`${env.url}/auth/v1/user`, { headers: { apikey: env.anonKey, authorization: `Bearer ${jwt}` } });
  if (!res.ok) return false;
  const user = await res.json().catch(() => null);
  return !!user && user.id === OWNER_UID;
}

async function sendOne(env, to, mail) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { name: env.senderName, email: env.senderEmail }, to: [{ email: to }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}`);
}

export async function handle(req, env = config()) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  try {
    if (req.method === 'GET') { // unsubscribe
      const token = new URL(req.url).searchParams.get('token') || '';
      if (!UUID.test(token)) return plain(req, 400, "This unsubscribe link isn't valid.");
      const res = await db(env, `subscribers?token=eq.${token}`, { method: 'DELETE', headers: { prefer: 'return=representation' } });
      if (!res.ok) throw new Error('Could not unsubscribe. Try again later.');
      const gone = (await res.json()).length > 0;
      return plain(req, 200, gone ? "You're unsubscribed. You won't get more emails." : "You're already unsubscribed.");
    }

    if (req.method !== 'POST') return json(req, 405, { error: 'Method not allowed.' });
    if (!env.brevoKey || !env.senderEmail) return json(req, 500, { error: 'Emails are not set up yet: add the BREVO_API_KEY and SENDER_EMAIL secrets.' });
    if (!(await isOwner(env, req))) return json(req, 403, { error: 'Only the author can send this.' });

    const body = await req.json().catch(() => null);
    const section = body && body.section;
    const title = typeof (body && body.title) === 'string' ? body.title.trim() : '';
    const slug = body && body.slug;
    if (typeof section !== 'string' || !Object.hasOwn(SECTIONS, section)) return json(req, 400, { error: 'Unknown section.' });
    if (!title || title.length > 120) return json(req, 400, { error: 'The title is missing or too long.' });
    if (typeof slug !== 'string' || !/^[a-z0-9-]{1,100}$/.test(slug)) return json(req, 400, { error: 'The link name is not valid.' });

    const list = await everyone(env);
    const self = `${env.url}/functions/v1/notify-subscribers`;
    let sent = 0;
    for (let i = 0; i < list.length; i += BATCH) {
      const results = await Promise.allSettled(list.slice(i, i + BATCH).map((s) =>
        sendOne(env, s.email, renderEmail({ section, title, slug, unsubscribe: `${self}?token=${s.token}` }))));
      sent += results.filter((r) => r.status === 'fulfilled').length;
    }
    return json(req, 200, { total: list.length, sent, failed: list.length - sent });
  } catch (e) {
    return req.method === 'GET' ? plain(req, 500, 'Something went wrong. Try again later.') : json(req, 500, { error: e.message || 'Something went wrong.' });
  }
}

if (typeof Deno !== 'undefined') Deno.serve((req) => handle(req));
