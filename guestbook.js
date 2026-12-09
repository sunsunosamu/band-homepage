// 鹿茸猫鸡留言板: the sticky-note pad and wall. API: /api/guestbook (edge-functions/api/guestbook.js).
// Admin: open the page with #admin, enter the band's password; each note then gets 回复 / 删除.

const API = '/api/guestbook';
const form = document.getElementById('gb-form');
const wall = document.getElementById('gb-wall');
const title = document.getElementById('gb-title');
const note = document.getElementById('guestbook-note');
const more = document.getElementById('gb-more');
const status = document.getElementById('gb-status');
const count = document.getElementById('gb-count');
const send = form.querySelector('button[type=submit]');

let cursor = null;
let shown = 0;
let token = sessionStorage.getItem('gb-admin') || '';

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text; // always text, never HTML: visitors cannot inject markup
  return n;
};

function ago(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} 天前`;
  const d = new Date(ms);
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

function time(ms) {
  const t = el('time', 'gb-note__time', ago(ms));
  t.dateTime = new Date(ms).toISOString();
  return t;
}

async function api(method, { body, query = '' } = {}) {
  const res = await fetch(API + query, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || '出错了，稍后再试');
  return data;
}

function renderNote(item) {
  const li = el('li', 'gb-note');
  li.dataset.id = item.id;
  const head = el('p', 'gb-note__head');
  head.append(el('strong', 'gb-note__nick', item.nick), time(item.created));
  li.append(head, el('p', 'gb-note__text', item.content));
  if (item.reply) {
    const r = el('div', 'gb-note__reply');
    const rh = el('p', 'gb-note__head');
    rh.append(el('strong', 'gb-note__nick', '鹿茸猫鸡'), el('span', 'gb-note__tag', '乐队'), time(item.reply.created));
    r.append(rh, el('p', 'gb-note__text', item.reply.content));
    li.append(r);
  }
  if (token) li.append(adminBar(item));
  return li;
}

function adminBar(item) {
  const bar = el('div', 'gb-note__admin');
  const reply = el('button', '', item.reply ? '改回复' : '回复');
  const del = el('button', '', '删除');
  reply.type = del.type = 'button';
  reply.addEventListener('click', async () => {
    const text = prompt('以「鹿茸猫鸡」回复（清空就是删掉回复）：', item.reply ? item.reply.content : '');
    if (text === null) return;
    try {
      const { item: updated } = await api('PATCH', { body: { id: item.id, reply: text } });
      wall.querySelector(`[data-id="${item.id}"]`).replaceWith(renderNote(updated));
    } catch (e) { alert(e.message); }
  });
  del.addEventListener('click', async () => {
    if (!confirm(`删掉「${item.nick}」的这条留言？删了找不回来。`)) return;
    try {
      await api('DELETE', { query: `?id=${encodeURIComponent(item.id)}` });
      wall.querySelector(`[data-id="${item.id}"]`).remove();
      setTitle(--shown);
    } catch (e) { alert(e.message); }
  });
  bar.append(reply, del);
  return bar;
}

function setTitle(n) {
  title.hidden = n === 0;
  title.textContent = cursor ? `最近 ${n} 张便利贴` : `墙上有 ${n} 张便利贴`;
  note.hidden = n !== 0;
  if (n === 0) note.textContent = '还没有人留言，来贴第一张吧。';
}

async function load() {
  more.disabled = true;
  try {
    const { items, cursor: next } = await api('GET', { query: cursor ? `?cursor=${encodeURIComponent(cursor)}` : '' });
    cursor = next;
    items.forEach((item) => wall.append(renderNote(item)));
    shown += items.length;
    setTitle(shown);
    more.hidden = !cursor;
  } catch (e) {
    note.hidden = false;
    note.textContent = '留言板暂时连不上，请稍后刷新再试。';
  } finally {
    more.disabled = false;
  }
}

// the pad
const nickInput = form.elements.nick;
const textInput = form.elements.content;
nickInput.value = localStorage.getItem('gb-nick') || '';
const updateCount = () => { count.textContent = `${[...textInput.value].length}/500`; };
textInput.addEventListener('input', updateCount);

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nick = nickInput.value.trim();
  const content = textInput.value.trim();
  if (!nick) { status.textContent = '先写个昵称'; nickInput.focus(); return; }
  if (!content) { status.textContent = '留言还是空的'; textInput.focus(); return; }
  send.disabled = true;
  status.textContent = '正在贴……';
  try {
    const { item } = await api('POST', { body: { nick, content, website: form.elements.website.value } });
    localStorage.setItem('gb-nick', nick);
    textInput.value = '';
    updateCount();
    status.textContent = '贴好了！';
    if (item) {
      const li = renderNote(item);
      li.classList.add('is-new');
      wall.prepend(li);
      setTitle(++shown);
    }
  } catch (e) {
    status.textContent = e.message;
  } finally {
    send.disabled = false;
  }
});

more.addEventListener('click', load);

// admin mode: #admin asks once per browser tab; a wrong password is forgotten
async function enterAdmin() {
  if (location.hash !== '#admin' || token) return;
  const t = prompt('乐队管理口令：');
  if (!t) return;
  token = t;
  try {
    await api('PATCH', { body: { check: true } });
    sessionStorage.setItem('gb-admin', t);
    wall.replaceChildren();
    cursor = null; shown = 0;
    await load();
  } catch {
    token = '';
    alert('口令不对');
  }
}

await load();
enterAdmin();
window.addEventListener('hashchange', enterAdmin);
