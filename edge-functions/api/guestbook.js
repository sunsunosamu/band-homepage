// 鹿茸猫鸡留言板 API (EdgeOne Makers Edge Function), served at /api/guestbook.
//
// Storage: the KV namespace bound to this project under the variable name `guestbook_kv`.
//   m_<13-digit inverse time>_<rand>  one message, JSON. Inverse time makes list() return newest first.
//   rl_<ip hash>                       recent post times of one visitor, for the rate limit.
// Env: ADMIN_TOKEN (band's admin password, required for delete/reply), IP_SALT (any random string).
//
//   GET    /api/guestbook[?cursor=]          -> { items, cursor }           anyone
//   POST   /api/guestbook  {nick, content}   -> { item }                    anyone (rate limited)
//   PATCH  /api/guestbook  {id, reply}       -> { item }    band reply ("" removes it)   admin
//   DELETE /api/guestbook?id=                -> { ok }                      admin
//   OPTIONS? not needed: the page and the API share one origin.

const PAGE = 24;
const NICK_MAX = 20;
const CONTENT_MAX = 500;
const REPLY_MAX = 500;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 3;
const ID_RE = /^m_\d{13}_[a-z0-9]{6}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (status, error) => json({ error }, status);

// KV is a global named after its binding; resolve lazily so a missing binding is a clear 500, not a crash.
function kv() {
  // eslint-disable-next-line no-undef
  const ns = typeof guestbook_kv !== 'undefined' ? guestbook_kv : globalThis.guestbook_kv;
  if (!ns) throw new Error('KV namespace guestbook_kv is not bound to this project');
  return ns;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Compare digests, not raw strings, so the check takes the same time whatever the guess.
async function isAdmin(request, env) {
  const want = env && env.ADMIN_TOKEN;
  if (!want) return false;
  const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!got) return false;
  const [a, b] = await Promise.all([sha256Hex(got), sha256Hex(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// The docs do not name the client-IP field; try EdgeOne's request.eo first, then the usual headers.
function clientIp(request) {
  const eo = request.eo || {};
  return (
    eo.clientIp ||
    request.headers.get('eo-connecting-ip') ||
    (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

// Trim, drop control characters except newlines, collapse runs of blank lines.
function clean(text, max, { multiline }) {
  let s = String(text ?? '').replace(/\r\n?/g, '\n');
  s = s.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, '');
  if (multiline) s = s.replace(/\n{3,}/g, '\n\n');
  s = s.trim();
  return [...s].length > max ? null : s;
}

function newId(now) {
  const inv = String(9_999_999_999_999 - now).padStart(13, '0');
  const rand = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  return `m_${inv}_${rand}`;
}

// What visitors see: never the IP hash.
const publicItem = ({ id, nick, content, created, reply }) => ({ id, nick, content, created, reply: reply || null });

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const cursor = url.searchParams.get('cursor') || undefined;
  const store = kv();
  const page = await store.list({ prefix: 'm_', limit: PAGE, cursor });
  const values = await Promise.all(page.keys.map(({ key }) => store.get(key, { type: 'json' })));
  const items = values.filter(Boolean).map(publicItem);
  return json({ items, cursor: page.complete ? null : page.cursor });
}

export async function onRequestPost({ request, env }) {
  const body = await readJson(request);
  if (!body) return fail(400, '请求格式不对');
  if (body.website) return json({ item: null }); // honeypot: bots fill every field; pretend it worked

  const nick = clean(body.nick, NICK_MAX, { multiline: false });
  const content = clean(body.content, CONTENT_MAX, { multiline: true });
  if (!nick) return fail(400, `昵称要填，最多 ${NICK_MAX} 个字`);
  if (!content) return fail(400, `留言不能是空的，最多 ${CONTENT_MAX} 个字`);

  const store = kv();
  const now = Date.now();
  const ipHash = (await sha256Hex(`${(env && env.IP_SALT) || ''}|${clientIp(request)}`)).slice(0, 32);
  const rlKey = `rl_${ipHash}`;
  const recent = ((await store.get(rlKey, { type: 'json' })) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) return fail(429, '留言太快了，歇一分钟再写');

  const item = { id: newId(now), nick, content, created: now, reply: null, ip: ipHash };
  await store.put(item.id, JSON.stringify(item));
  await store.put(rlKey, JSON.stringify([...recent, now]));
  return json({ item: publicItem(item) }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!(await isAdmin(request, env))) return fail(401, '口令不对');
  const body = await readJson(request);
  if (!body) return fail(400, '请求格式不对');
  if (body.check) return json({ ok: true }); // the page's "is this password right?" probe
  if (!ID_RE.test(body.id || '')) return fail(400, '留言 id 不对');

  const store = kv();
  const item = await store.get(body.id, { type: 'json' });
  if (!item) return fail(404, '这条留言不存在');
  const reply = clean(body.reply, REPLY_MAX, { multiline: true });
  if (reply === null) return fail(400, `回复最多 ${REPLY_MAX} 个字`);
  item.reply = reply ? { content: reply, created: Date.now() } : null;
  await store.put(item.id, JSON.stringify(item));
  return json({ item: publicItem(item) });
}

export async function onRequestDelete({ request, env }) {
  if (!(await isAdmin(request, env))) return fail(401, '口令不对');
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID_RE.test(id)) return fail(400, '留言 id 不对');
  await kv().delete(id);
  return json({ ok: true });
}
