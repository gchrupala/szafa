// node --test
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { emptyDoc, fromBase64, gitHubRemote, mergeDocs, parseDoc, parsePerson, parseRepo, stableJson, SyncError, syncOnce, syncPath, toBase64 } from '../js/sync.js';
const who = (id, at, name = id) => ({ id, at, value: { name } }), des = (id, at, name = id) => ({ id, at, design: { id, cut: 'tee', name } }), doc = (o = {}) => ({ ...emptyDoc(), ...o }), ids = d => d.designs.map(x => x.id);
const fake = () => ({ doc: null, n: 0, async pull() { return this.doc && { doc: structuredClone(this.doc), sha: 's' + this.n }; }, async push(d, sha) { if (sha !== (this.doc ? 's' + this.n : undefined)) throw new SyncError('conflict'); this.n++; this.doc = structuredClone(d); } });
const device = d => ({ d, sync(remote) { return syncOnce({ remote, getLocal: () => this.d, apply: m => { this.d = m; } }); } });

test('names, folders, base64', () => {
  assert.equal(parseRepo(' https://github.com/o/app-data.git/ '), 'o/app-data'); assert.equal(parseRepo('app-data'), null);
  assert.equal(parsePerson(' Żółta  Łódź! '), 'żółta-łódź'); assert.equal(parsePerson(' - / '), null); assert.equal(parsePerson('../x'), 'x');
  assert.equal(syncPath('ola'), 'ola/szafa.json'); assert.equal(fromBase64(toBase64('Żółw 🦔')), 'Żółw 🦔');
});
test('designs from two devices are joined, and nothing is pushed twice', async () => {
  const r = fake(), a = device(doc({ designs: [des('a', 1)] })), b = device(doc({ designs: [des('b', 2)] }));
  await a.sync(r); await b.sync(r); await a.sync(r); assert.deepEqual(ids(a.d), ['b', 'a']); assert.equal(stableJson(a.d), stableJson(b.d));
  assert.deepEqual(await b.sync(r), { pushed: false }); assert.equal(r.n, 2);
});
test('the later change wins', () => {
  const m = mergeDocs(doc({ designs: [des('a', 5, 'new')], people: [who('p', 1, 'old'), who('q', 1)] }), doc({ designs: [des('a', 3, 'old')], people: [who('p', 2, 'new')] }));
  assert.equal(m.designs[0].design.name, 'new'); assert.deepEqual(m.people.map(p => p.value.name), ['new', 'q']);
});
test('a file with one avatar becomes a file with several', () => {
  const d = parseDoc({ szafa: 1, designs: [], gone: {}, avatar: { at: 4, value: { height: 150 } }, look: { at: 6, value: { worn: [], pose: 'wave' } } });
  assert.deepEqual(d.people, [{ id: 'first', at: 6, value: { name: 'My avatar', worn: [], pose: 'wave', av: { height: 150 } } }]); assert.deepEqual(parseDoc({ szafa: 1, designs: [] }).people, []);
});
test('a thrown-away design stays away, unless it was saved again later', () => {
  assert.deepEqual(ids(mergeDocs(doc({ gone: { a: 5 } }), doc({ designs: [des('a', 3)] }))), []);
  const m = mergeDocs(doc({ gone: { a: 5 } }), doc({ designs: [des('a', 8)] })); assert.deepEqual(ids(m), ['a']); assert.deepEqual(m.gone, {});
});
test('losing a race merges again', async () => {
  const r = fake(), a = device(doc({ designs: [des('a', 1)] })), push = r.push; let once = true;
  r.push = function (d, s) { if (once) { once = false; this.doc = doc({ designs: [des('x', 2)] }); this.n = 7; } return push.call(this, d, s); };
  await a.sync(r); assert.deepEqual(ids(r.doc), ['x', 'a']);
});
test('foreign, damaged and newer files are left alone', async () => {
  for (const [bad, kind] of [[{ items: [] }, 'bad'], [{ szafa: 3, designs: [] }, 'newer']]) { const r = fake(); r.doc = bad; await assert.rejects(device(doc()).sync(r), e => e.kind === kind); assert.equal(r.n, 0); }
  assert.deepEqual(ids(parseDoc({ szafa: 1, designs: [null, { id: 'q' }, des('ok', 1)] })), ['ok']);
});
test('GitHub: errors, private only, large files, sha', async () => {
  const q = [], calls = [], r = gitHubRemote({ repo: 'o/r', token: 't', path: 'łoś/szafa.json', fetch: async (u, o) => { calls.push([u, o]); const [status, body] = q.shift(); return { ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) }; } });
  q.push([200, { private: false }]); await assert.rejects(r.checkRepo(), e => e.kind === 'public'); q.push([401, {}]); await assert.rejects(r.checkRepo(), e => e.kind === 'auth');
  q.push([404, {}]); assert.equal(await r.pull(), null); assert.match(calls.at(-1)[0], /contents\/%C5%82o%C5%9B\/szafa\.json$/);
  q.push([200, { sha: 'big', content: '' }], [200, { szafa: 1 }]); assert.deepEqual(await r.pull(), { doc: { szafa: 1 }, sha: 'big' }); assert.match(calls.at(-1)[0], /git\/blobs\/big$/);
  q.push([200, {}]); await r.push(doc(), 'old', 'm'); const b = JSON.parse(calls.at(-1)[1].body); assert.equal(b.sha, 'old'); assert.equal(JSON.parse(fromBase64(b.content)).szafa, 2);
});
