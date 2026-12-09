// Self-check for edge-functions/api/guestbook.js against an in-memory KV. Run: node scripts/test_guestbook.mjs
import assert from 'node:assert/strict';

const data = new Map();
globalThis.guestbook_kv = {
  async get(key, opt) {
    const v = data.get(key);
    if (v == null) return null;
    return (opt === 'json' || opt?.type === 'json') ? JSON.parse(v) : v;
  },
  async put(key, value) { assert.match(key, /^[A-Za-z0-9_]+$/, 'KV keys: letters, digits, underscore only'); data.set(key, value); },
  async delete(key) { data.delete(key); },
  async list({ prefix = '', limit = 256, cursor } = {}) {
    const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
    const start = cursor ? keys.indexOf(cursor) : 0;
    const page = keys.slice(start, start + limit);
    const next = keys[start + limit];
    return { complete: !next, cursor: next || null, keys: page.map((key) => ({ key })) };
  },
};

const api = await import('../edge-functions/api/guestbook.js');
const env = { ADMIN_TOKEN: 'secret-token', IP_SALT: 'salt' };
const URL_ = 'https://band.example/api/guestbook';
const req = (method, { body, query = '', ip = '1.1.1.1', token } = {}) =>
  new Request(URL_ + query, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const call = async (fn, r) => { const res = await fn({ request: r, env, params: {} }); return [res.status, await res.json()]; };

// post and validation
let [s, b] = await call(api.onRequestPost, req('POST', { body: { nick: '小鹿', content: '第一条\n\n\n\n换行' } }));
assert.equal(s, 201); assert.equal(b.item.content, '第一条\n\n换行'); assert.equal(b.item.ip, undefined, 'ip hash never leaves the API');
const first = b.item.id;
[s] = await call(api.onRequestPost, req('POST', { body: { nick: '', content: 'x' }, ip: '2.2.2.2' })); assert.equal(s, 400);
[s] = await call(api.onRequestPost, req('POST', { body: { nick: 'a', content: '字'.repeat(501) }, ip: '2.2.2.2' })); assert.equal(s, 400);
[s] = await call(api.onRequestPost, req('POST', { body: { nick: 'a'.repeat(21), content: 'x' }, ip: '2.2.2.2' })); assert.equal(s, 400);
[s, b] = await call(api.onRequestPost, req('POST', { body: { nick: 'bot', content: 'spam', website: 'http://x' }, ip: '3.3.3.3' }));
assert.equal(s, 200); assert.equal(b.item, null);

// rate limit: 3 per minute per IP, others unaffected
await call(api.onRequestPost, req('POST', { body: { nick: '小鹿', content: '2' } }));
await new Promise((r) => setTimeout(r, 2)); // ids are time-ordered
await call(api.onRequestPost, req('POST', { body: { nick: '小鹿', content: '3' } }));
[s] = await call(api.onRequestPost, req('POST', { body: { nick: '小鹿', content: '4' } })); assert.equal(s, 429);
await new Promise((r) => setTimeout(r, 2));
[s] = await call(api.onRequestPost, req('POST', { body: { nick: '别人', content: 'hi' }, ip: '4.4.4.4' })); assert.equal(s, 201);

// list: newest first, no spam, no rate-limit keys
[s, b] = await call(api.onRequestGet, req('GET'));
assert.equal(s, 200); assert.equal(b.items.length, 4); assert.equal(b.items[0].nick, '别人'); assert.equal(b.items.at(-1).id, first);
assert.ok(b.items.every((i) => !('ip' in i)));

// admin: wrong token rejected, reply set and cleared, delete
[s] = await call(api.onRequestDelete, req('DELETE', { query: `?id=${first}`, token: 'nope' })); assert.equal(s, 401);
[s] = await call(api.onRequestPatch, req('PATCH', { body: { check: true } })); assert.equal(s, 401);
[s] = await call(api.onRequestPatch, req('PATCH', { body: { check: true }, token: 'secret-token' })); assert.equal(s, 200);
[s, b] = await call(api.onRequestPatch, req('PATCH', { body: { id: first, reply: '谢谢！' }, token: 'secret-token' }));
assert.equal(s, 200); assert.equal(b.item.reply.content, '谢谢！');
[s, b] = await call(api.onRequestPatch, req('PATCH', { body: { id: first, reply: '' }, token: 'secret-token' })); assert.equal(b.item.reply, null);
[s] = await call(api.onRequestPatch, req('PATCH', { body: { id: 'm_bad', reply: 'x' }, token: 'secret-token' })); assert.equal(s, 400);
[s] = await call(api.onRequestDelete, req('DELETE', { query: `?id=${first}`, token: 'secret-token' })); assert.equal(s, 200);
[, b] = await call(api.onRequestGet, req('GET')); assert.equal(b.items.length, 3);

// no ADMIN_TOKEN configured -> admin always refused
const r = await api.onRequestDelete({ request: req('DELETE', { query: `?id=${b.items[0].id}`, token: '' }), env: {} });
assert.equal(r.status, 401);

console.log('guestbook API: all checks passed');
