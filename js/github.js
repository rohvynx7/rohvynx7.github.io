// Publishing: one commit to the content repository, made with the owner's own GitHub key (kept in this browser only).
import { CONTENT_REPO } from './config.js';
import { store } from './dom.js';

const { owner, name, branch } = CONTENT_REPO;
const API = `https://api.github.com/repos/${owner}/${name}`;
export const getKey = () => store.get('github-key');
export const setKey = (k) => store.set('github-key', k);
// GitHub's own page with everything filled in except the repository, which has to be picked by hand.
export const NEW_KEY = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'My website', description: `Lets my website publish to ${name}`, target_name: owner, expires_in: 366, contents: 'write' })}`;

async function call(path, { method = 'GET', body, raw, key = getKey() } = {}) {
  const fail = (words, status) => Object.assign(new Error(words), { status });
  let res;
  try {
    res = await fetch(`${API}${path}`, { method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: `Bearer ${key}`, 'X-GitHub-Api-Version': '2022-11-28' } });
  } catch { throw fail('No connection. Your draft is safe on this device.', 0); }
  if (res.ok) return raw ? res.text() : res.json();
  const said = (await res.json().catch(() => ({}))).message || res.status;
  if (res.status === 401) throw fail('GitHub says this key is wrong or has expired. Make a new one and connect again.', 401);
  if (/rate limit/i.test(said)) throw fail('GitHub wants a short break. Try again in a few minutes; your draft is safe.', res.status);
  if (method !== 'GET' && (res.status === 403 || res.status === 404)) throw fail(`This key can't write to ${name}. Make a new one: pick the ${name} repository, with Contents set to Read and write.`, 403);
  throw fail(`GitHub couldn't do that (${said}). Your draft is safe on this device.`, res.status);
}

// Proves the key can write by storing a loose scrap of data that belongs to no file. Nothing in the repository changes.
export const testKey = (key) => call('/git/blobs', { method: 'POST', key, body: { content: 'key check', encoding: 'utf-8' } });

const fileOf = (section) => `${section}/${section}.json`;
const listIn = (data) => (Array.isArray(data) ? data : (data && data.entries) || []);
async function read(section, ref) {
  const text = await call(`/contents/${fileOf(section)}?ref=${ref}`, { raw: true }).catch((e) => { if (e.status === 404) return ''; throw e; });
  return text.trim() ? JSON.parse(text) : [];
}
// Straight from GitHub, without the five-minute delay of the public copy.
export const readEntries = async (section) => listIn(await read(section, branch));

const base64 = async (blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };

// change(list) -> new list. Pictures and text land together in a single commit, on top of whatever is newest.
export async function saveEntries(section, change, { pictures = [], message, progress = () => {} }) {
  const shas = [];
  for (const p of pictures) {
    progress(pictures.length > 1 ? `Uploading picture ${shas.length + 1} of ${pictures.length}` : 'Uploading the picture');
    shas.push((await call('/git/blobs', { method: 'POST', body: { content: await base64(p.blob), encoding: 'base64' } })).sha);
  }
  progress('Saving');
  for (let tries = 0; ; tries++) {
    const head = (await call(`/git/ref/heads/${branch}`)).object.sha;
    const base = (await call(`/git/commits/${head}`)).tree.sha;
    const data = await read(section, head), list = change(listIn(data));
    const text = `${JSON.stringify(Array.isArray(data) ? list : { ...data, entries: list }, null, 2)}\n`;
    const made = await call('/git/trees', { method: 'POST', body: { base_tree: base, tree: [
      { path: fileOf(section), mode: '100644', type: 'blob', content: text },
      ...pictures.map((p, i) => ({ path: p.path, mode: '100644', type: 'blob', sha: shas[i] }))] } });
    const commit = await call('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [head] } });
    try { await call(`/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: commit.sha, force: false } }); return list; }
    catch (e) { if (e.status !== 422 || tries > 1) throw e; } // something else was saved meanwhile: redo on top of it
  }
}
