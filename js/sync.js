// Sync with <person>/szafa.json in a private GitHub repository, through the GitHub REST API and a
// fine-grained token. Each push is a commit, so the repository keeps the history.
// It follows js/sync.js of Przepisy (github.com/gchrupala/przepisy): parsePerson must give the same
// folder name in all the apps that share the repository. No DOM here, so test/sync.test.mjs can run it.
const API = 'https://api.github.com';

// kind: auth, forbidden, notFound, public, conflict, network, newer (written by a later Szafa), stopped, bad
export class SyncError extends Error { constructor(kind, status = 0) { super(kind); this.kind = kind; this.status = status; } }
const KIND = { 401: 'auth', 403: 'forbidden', 404: 'notFound', 409: 'conflict', 422: 'conflict' };

/** "https://github.com/owner/name(.git)" or "owner/name" -> "owner/name", else null. */
export function parseRepo(input) {
  const s = String(input ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '').replace(/\.git$/i, '');
  return /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
}
/** A person's name -> their folder: lower case, letters and digits of any script, the rest as single hyphens. */
export function parsePerson(input) {
  return String(input ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '') || null;
}
export const syncPath = person => `${person}/szafa.json`;

export function toBase64(text) { const b = new TextEncoder().encode(text); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }
export function fromBase64(b64) { return new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\s/g, '')), c => c.charCodeAt(0))); }

// ---------------------------------------------------------------- the document
// { szafa: 2, designs: [{ id, at, design }], people: [{ id, at, value: { name, av, worn, pose, tuck } }], gone: { id: at } }
// people are the avatars. `at` is the time of the last change. Version 1 had one avatar (`avatar`) and its outfit (`look`).
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), isAt = v => typeof v === 'number' && Number.isFinite(v);
export const emptyDoc = () => ({ szafa: 2, designs: [], people: [], gone: {} });
export function parseDoc(d) {
  if (isObj(d) && d.szafa > 2) throw new SyncError('newer');
  if (!isObj(d) || ![1, 2].includes(d.szafa) || !Array.isArray(d.designs)) return null;
  const out = emptyDoc();
  out.designs = d.designs.filter(x => isObj(x) && typeof x.id === 'string' && isAt(x.at) && isObj(x.design) && typeof x.design.cut === 'string' && x.design.id === x.id).map(({ id, at, design }) => ({ id, at, design }));
  for (const [id, at] of Object.entries(isObj(d.gone) ? d.gone : {})) if (isAt(at)) out.gone[id] = at;
  if (d.szafa === 1) { const av = isObj(d.avatar?.value) ? d.avatar : null, look = isObj(d.look?.value) ? d.look : null; if (av || look) out.people.push({ id: 'first', at: Math.max(...[av?.at, look?.at].filter(isAt), 1), value: { name: 'My avatar', ...look?.value, ...(av && { av: av.value }) } }); }
  else out.people = (Array.isArray(d.people) ? d.people : []).filter(x => isObj(x) && typeof x.id === 'string' && isAt(x.at) && isObj(x.value)).map(({ id, at, value }) => ({ id, at, value }));
  return out;
}
/** The later change wins, one design or avatar at a time; on a tie, the file in the repository. */
export function mergeDocs(local, remote) {
  const a = local, b = remote ?? emptyDoc(), out = emptyDoc();
  for (const g of [a.gone, b.gone]) for (const [id, at] of Object.entries(g)) out.gone[id] = Math.max(out.gone[id] ?? 0, at);
  for (const k of ['designs', 'people']) {
    const all = new Map(); for (const d of [...b[k], ...a[k]]) if (!(all.get(d.id)?.at >= d.at)) all.set(d.id, d);
    for (const d of all.values()) if (!(out.gone[d.id] >= d.at)) { out[k].push(d); delete out.gone[d.id]; }
  }
  const byId = (x, y) => x.id < y.id ? -1 : 1; out.designs.sort((x, y) => y.at - x.at || byId(x, y)); out.people.sort((x, y) => (y.id === 'first') - (x.id === 'first') || byId(x, y)); // ids begin with the time they were made
  return out;
}
/** JSON with sorted keys, to compare documents. */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(x => stableJson(x === undefined ? null : x)).join(',')}]`;
  if (isObj(v)) return `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

// ---------------------------------------------------------------- GitHub
export function gitHubRemote({ repo, token, path, fetch: get = (...a) => globalThis.fetch(...a) }) {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const url = `${API}/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  // no-store: a cached answer would bring an old sha right after a push
  const call = async (u, o = {}) => { let r; try { r = await get(u, { cache: 'no-store', ...o, headers: { ...headers, ...o.headers } }); } catch { throw new SyncError('network'); } return r; };
  const fail = r => { throw new SyncError(KIND[r.status] ?? 'bad', r.status); };
  return {
    /** The repository must be reachable with the token, and private. */
    async checkRepo() { const r = await call(`${API}/repos/${repo}`); if (!r.ok) fail(r); if (!(await r.json()).private) throw new SyncError('public'); },
    async pull() {
      const r = await call(url); if (r.status === 404) return null; if (!r.ok) fail(r);
      const meta = await r.json(); let text = meta.content ? fromBase64(meta.content) : null;
      if (text === null) { const raw = await call(`${API}/repos/${repo}/git/blobs/${meta.sha}`, { headers: { Accept: 'application/vnd.github.raw+json' } }); if (!raw.ok) fail(raw); text = await raw.text(); } // over 1 MB
      try { return { doc: JSON.parse(text), sha: meta.sha }; } catch { throw new SyncError('bad'); }
    },
    async push(doc, sha, message) {
      const r = await call(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, content: toBase64(JSON.stringify(doc, null, 1) + '\n'), ...(sha && { sha }) }) }); if (!r.ok) fail(r);
    },
  };
}
/** Pull, merge, apply here, and push if the file differs. Starts again if the file changed meanwhile. */
export async function syncOnce({ remote, getLocal, apply, now = Date.now() }) {
  for (let attempt = 1; ; attempt++) {
    const pulled = await remote.pull(), theirs = pulled ? parseDoc(pulled.doc) : null; if (pulled && !theirs) throw new SyncError('bad');
    const merged = mergeDocs(getLocal(), theirs); apply(merged);
    if (theirs && stableJson(merged) === stableJson(theirs)) return { pushed: false };
    try { await remote.push(merged, pulled?.sha, `Szafa: ${new Date(now).toISOString()}`); return { pushed: true }; } catch (e) { if (e.kind !== 'conflict' || attempt >= 3) throw e; }
  }
}
