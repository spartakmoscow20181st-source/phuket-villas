(function () {
'use strict';
const C = Core, $ = (s, r = document) => r.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k, d) { try { const v = localStorage.getItem('snt-' + k); return v ? JSON.parse(v) : d; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('snt-' + k, JSON.stringify(v)); } catch (_) {} }, del(k) { try { localStorage.removeItem('snt-' + k); } catch (_) {} } };
const uid = () => C.hex(C.rnd(5)), rub = n => Number(n).toLocaleString('ru-RU') + ' ₽';
const plural = (n, a) => a[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2];
const MIN = 2000, MAX = 2500, LIMIT = 40, BUDGET = '<span class="nw">2 000–2 500 ₽</span>';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let box = null, priv = null, pool = null, docs = {}, draw = null, target = null, stash = [];
let tab = 'wish', editId = null, dirty = false, saveT = 0, saving = false, bootAt = 0, screen = '', shuffling = false, lastSaved = null;
let idea = { who: 'me', theme: '', own: '', list: [], used: new Set() };

/* ---------- картинки ---------- */
const CAP = (() => { let d = ''; const n = 21; for (let i = 0; i < n; i++) { const a = k => 2 * Math.PI * (i + k) / n, p = (k, q) => `${(50 + q * Math.cos(a(k))).toFixed(1)} ${(50 + q * Math.sin(a(k))).toFixed(1)}`; if (!i) d += 'M' + p(0, 44); d += `Q${p(.5, 52)} ${p(1, 44)}`; } return d + 'Z'; })();
const cap = (p, cls = '', st = '') => `<svg class="cap ${cls}" style="${st}" viewBox="0 0 100 100" aria-hidden="true"><path d="${CAP}" fill="${p.col}" stroke="#0B1F4B" stroke-width="4"/><circle cx="50" cy="50" r="33" fill="#fff" stroke="#0B1F4B" stroke-width="3"/><text x="50" y="64.5" text-anchor="middle" font-family="Display,Arial Black,sans-serif" font-weight="900" font-size="40" fill="${p.col}">${esc(p.n[0])}</text></svg>`;
const bigCap = (inner, col) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${CAP}" fill="${col}" stroke="#0B1F4B" stroke-width="2.4"/><circle cx="50" cy="50" r="38" fill="#fff" stroke="#0B1F4B" stroke-width="1.6"/>${inner}</svg>`;
const I = {
  wish: '<path d="M4 6h10M4 12h7M4 18h6"/><path d="M17 20l-3.3-3.2a2 2 0 0 1 2.9-2.8l.4.4.4-.4a2 2 0 0 1 2.9 2.8z"/>', give: '<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M2.5 9h19M12 9v11M12 9C8 9 6.5 7.500 7 5.500S11 4 12 9c1-5 4.500-5.500 5-3.500S16 9 12 9"/>',
  idea: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5.9 1.100 1 2.100h5c.1-1 .4-1.600 1-2.100A6 6 0 0 0 12 3z"/>', ppl: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
  star: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>', pen: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500"/>', bin: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5"/>', go: '<path d="M9 5l7 7-7 7"/>', mix: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c1.800 0 3.200-1.300 4.400-3M21 7h-3c-1.800 0-3.200 1.300-4.400 3M18 4l3 3-3 3M18 14l3 3-3 3"/>', plus: '<path d="M12 5v14M5 12h14"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const person = id => box.people.find(p => p.id === id), me = () => person(box.me), mine = () => docs[box.me];
const isAdmin = () => box.me === box.admin;
const badge = '<img class="badge" src="img/emblem.svg" width="640" height="640" alt="Эмблема: Дед Мороз в плавках на пляже с кружкой пива">';

/* ---------- окна и сообщения ---------- */
let toastT; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); };
function ask(title, text, yes, no = 'Отмена', danger) {
  return new Promise(res => { const d = $('#dlg');
    d.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn w" data-v="0">${esc(no)}</button><button class="btn ${danger ? 'r' : ''}" data-v="1">${esc(yes)}</button></div>`;
    d.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { d.close(b.dataset.v); } }; d.onclose = () => res(d.returnValue === '1'); d.returnValue = '0'; d.showModal(); });
}
async function copy(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch (_) { const d = $('#dlg'); d.innerHTML = `<h2>Скопируй вручную</h2><textarea readonly>${esc(t)}</textarea><div class="row"><button class="btn" data-v="0">Готово</button></div>`; d.onclick = e => e.target.closest('[data-v]') && d.close(); d.onclose = null; d.showModal(); $('textarea', d).select(); } }

/* ---------- вход ---------- */
const norm = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
async function tryCode(code) {
  const k = await C.stretch(norm(code), CFG.salt, CFG.iter);
  for (const b of CFG.boxes) { try { return await C.open(k, b); } catch (_) {} }
  return null;
}
const gate = html => { app.innerHTML = `<div class="gate"><div class="sky"><div class="rays"></div><div class="wrap">${badge}</div></div><div class="side"><div class="sheet">${html}</div></div></div>`; };
function gateCode(err = '') {
  screen = 'code';
  gate(`<h1>Тайный Санта на Пхукете</h1><p>Подарки едут на пляж. Открой свою личную ссылку или введи код из неё.</p>
    <form id="fc"><label class="f" for="code">Твой код</label><input class="code" type="text" id="code" placeholder="ABCD-EFGH-JKLM" autocomplete="off" autocapitalize="characters" spellcheck="false">
    <p class="err" role="alert">${esc(err)}</p><button class="btn full" style="margin-top:10px">Войти</button></form>
    <p class="sm mute">Нет кода? Попроси его у того, кто прислал ссылку на сайт.</p>`);
  $('#fc').onsubmit = async e => { e.preventDefault(); const b = $('#fc button'), v = $('#code').value; if (norm(v).length < 12) { $('.err').textContent = 'В коде 12 букв и цифр.'; return; } b.disabled = true; b.textContent = 'Проверяю…'; const x = await tryCode(v); x ? enter(x) : gateCode('Такой код не подходит. Проверь, что он скопирован целиком.'); };
}
function gateWait(slow) {
  if (screen === 'wait' && !slow) return; screen = 'wait';
  gate(`<h1>Привет, ${esc(me().n)}!</h1><p role="status">${slow ? 'Связь пока не установилась. Проверь интернет: я продолжаю пробовать. Если включён VPN, попробуй переключить его.' : 'Достаю твой кабинет…'}</p><button class="lnk" id="out">Войти с другим кодом</button>`);
  $('#out').onclick = logout;
}
const pinField = (id, l) => `<label class="f" for="${id}">${l}</label><input class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" id="${id}" autocomplete="off">`;
function gateNewPin(reset) {
  screen = 'newpin';
  gate(`<h1>${reset ? 'Новый пин-код' : `Привет, ${esc(me().n)}!`}</h1><p>Придумай пин из 4–8 цифр. Он прячет имя того, кому ты даришь: без него не подсмотрит даже тот, кто прислал тебе ссылку.</p>
    <form id="fp">${pinField('p1', 'Пин-код')}${pinField('p2', 'Ещё раз')}<p class="err" role="alert"></p><button class="btn full" style="margin-top:10px">${reset ? 'Сохранить' : 'Открыть кабинет'}</button></form>`);
  $('#fp').onsubmit = async e => { e.preventDefault(); const a = $('#p1').value, b = $('#p2').value, er = $('.err');
    if (!/^\d{4,8}$/.test(a)) { er.textContent = 'Нужно от 4 до 8 цифр.'; return; } if (a !== b) { er.textContent = 'Пин-коды не совпали.'; return; }
    const bt = $('#fp button'); bt.disabled = true; bt.textContent = 'Секунду…';
    const k = await C.newBox(), lock = await C.lockPriv(k.priv, a, box.me), old = mine() || { v: 1, wish: '', no: '', size: '', tags: [], items: [], ready: 0 };
    docs[box.me] = { ...old, pub: k.pub, lock, stash: '' }; priv = k.priv; stash = []; target = null; session(); await save(true); open(); };
}
function gatePin() {
  if (screen === 'pin') return; screen = 'pin';
  gate(`<h1>Это ты, ${esc(me().n)}?</h1><p>Введи свой пин-код, чтобы открыть кабинет на этом устройстве.</p>
    <form id="fp">${pinField('p1', 'Пин-код')}<p class="err" role="alert"></p><button class="btn full" style="margin-top:10px">Открыть</button></form><button class="lnk" id="fgt">Не помню пин</button>`);
  $('#fp').onsubmit = async e => { e.preventDefault(); const b = $('#fp button'); b.disabled = true; b.textContent = 'Проверяю…';
    try { priv = await C.unlockPriv(mine().lock, $('#p1').value, box.me); session(); await readStash(); open(); } catch (_) { b.disabled = false; b.textContent = 'Открыть'; $('.err').textContent = 'Пин не подошёл. Попробуй ещё раз.'; $('#p1').value = ''; $('#p1').focus(); } };
  $('#fgt').onclick = async () => { if (await ask('Сбросить пин?', 'Вишлист останется. Но если жеребьёвка уже была, твой результат больше не прочитать: её придётся перемешать заново для всех.', 'Сбросить', 'Отмена', true)) gateNewPin(true); };
}
const session = () => ls.set('ses', { box, priv, pub: priv ? mine().pub : null });
function logout() { if (pool) pool.close(); ['ses', 'ev', 'seen'].forEach(ls.del); location.href = location.pathname; }

/* ---------- синхронизация ---------- */
async function enter(b, p, pub) {
  box = b; priv = p || null; docs = {}; draw = null; bootAt = Date.now();
  const g = C.unb64(box.g);
  let chain = Promise.resolve();
  const onEvent = (ev, k) => { chain = chain.then(() => take(ev, g)).catch(() => {}); };
  ls.set('ses', { box, priv, pub: pub || null });
  gateWait();
  pool = new C.Pool(CFG.relays, { kinds: [30078], authors: box.people.map(x => x.pk), '#d': ['p', 'd'] }, onEvent, () => { net(); decide(); });
  for (const ev of ls.get('ev', [])) pool.take(ev);
  await chain; decide();
  const iv = setInterval(() => { if (screen === 'app') return clearInterval(iv); decide(); }, 1000);
}
async function take(ev, g) {
  const who = box.people.find(p => p.pk === ev.pubkey), d = ev.tags[0][1]; if (!who) return;
  let data; try { data = await C.open(g, ev.content); } catch (_) { return; }
  ls.set('ev', [...pool.latest.values()]);
  if (d === 'p') {
    if (who.id === box.me) {
      if (dirty || ev.id === lastSaved) return;
      const s = ls.get('ses', {}); docs[box.me] = data;
      if (priv && s.pub && s.pub !== data.pub) { priv = null; target = null; session(); screen = ''; decide(); return; }
      if (priv) await readStash();
    } else docs[who.id] = data;
  } else if (d === 'd' && who.id === box.admin) { draw = data; target = null; await readTarget(); }
  if (screen === 'app' && !shuffling) softRender(); else decide();
}
function decide() {
  if (!box || screen === 'app' || screen === 'newpin') return;
  if (mine()) { priv ? open() : gatePin(); return; }
  const n = pool.loaded, t = Date.now() - bootAt;
  if (n >= 4 || (n >= 2 && t > 6000)) gateNewPin(); else gateWait(t > 12000);
}
async function readTarget() { target = null; if (draw && priv) { try { target = await C.readDraw(draw, box.me, priv, box.people.map(p => p.id)); } catch (_) {} } }
const stashKey = async () => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('stash' + priv)));
async function readStash() { stash = []; try { if (mine().stash) stash = await C.open(await stashKey(), mine().stash); } catch (_) {} }
async function putStash() { mine().stash = stash.length ? await C.seal(await stashKey(), stash) : ''; touch(); }
async function open() { screen = 'app'; await readTarget(); render(); }

async function send(d, data) {
  const k = me().pk + '|' + d, last = pool.latest.get(k), now = Math.floor(Date.now() / 1000);
  const ev = await C.mkEvent(box.sk, me().pk, d, await C.seal(C.unb64(box.g), data), Math.max(now, last ? last.created_at + 1 : 0));
  if (d === 'p') lastSaved = ev.id;
  const n = await pool.publish(ev); ls.set('ev', [...pool.latest.values()]); return n;
}
function touch() { dirty = true; net(); clearTimeout(saveT); saveT = setTimeout(save, 700); }
async function save(force) {
  if (saving) { clearTimeout(saveT); saveT = setTimeout(save, 400); return; }
  if (!dirty && force !== true) return;
  saving = true; dirty = false; let n = 0;
  try { n = await send('p', mine()); } finally { saving = false; }
  offline = !n; net();
}
let offline = false;
function net() {
  const e = $('#net'); if (!e) return;
  e.textContent = dirty || saving ? 'Сохраняю…' : offline || !pool.online ? 'Нет связи. Правки лежат на этом устройстве и уйдут, когда она появится.' : 'Всё сохранено';
  if (offline && pool.online && !dirty && !saving) { offline = false; e.textContent = 'Всё сохранено'; }
}

/* ---------- каркас ---------- */
const daysToNY = () => { const n = new Date(), y = n.getMonth() ? n.getFullYear() + 1 : n.getFullYear(); return Math.max(0, Math.round((Date.UTC(y, 0, 1) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5)); };
const TABS = [['wish', 'Вишлист'], ['give', 'Кому дарю'], ['idea', 'Идеи'], ['ppl', 'Компания']];
function render() {
  const d = daysToNY();
  app.innerHTML = `<header class="sky top" style="--rx:12%"><div class="rays"></div><div class="wrap">${badge}<div><h1>Тайный Санта</h1><p class="sub">${d > 60 || !d ? 'С Новым годом!' : `${d} ${plural(d, ['день', 'дня', 'дней'])} до Нового года`}</p></div>
    <button class="who" data-a="acc" aria-label="Мой профиль: ${esc(me().n)}">${cap(me())}<span>${esc(me().n)}</span></button></div></header>
    <div class="wrap"><nav class="tabs" aria-label="Разделы">${TABS.map(([k, n]) => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>${n}</button>`).join('')}</nav>
    <main id="view"></main><p class="net" id="net" role="status"></p></div>`;
  view(); net();
}
function view() { $('#view').innerHTML = { wish: vWish, give: vGive, idea: vIdea, ppl: vPpl }[tab](); }
function softRender() { const a = document.activeElement; if (a && a.closest('#view') && /INPUT|TEXTAREA/.test(a.tagName)) { if (tab === 'wish') drawItems(); return; } if (tab === 'wish' && editId) return; view(); }

/* ---------- мой вишлист ---------- */
const MP = { ozon: 'Ozon', wb: 'WB', ym: 'Маркет', web: 'Ссылка' };
const picUrl = it => it.mp === 'wb' && it.b ? wbBase(it.nm, it.b) + '/images/c246x328/1.webp' : '';
function itemHTML(it, own) {
  const p = picUrl(it), pr = it.price ? `<p class="pr">${rub(it.price)} <span>${it.price > MAX ? `выше бюджета на ${rub(it.price - MAX)}` : 'в бюджете'}</span></p>` : '';
  return `<li class="it" data-id="${it.id}"><div class="m"><div class="pic">${p ? `<img src="${p}" alt="" loading="lazy">` : it.mp ? MP[it.mp] : ic('give')}</div>
    <div class="tx"><b>${esc(it.t || 'Без названия')}</b>${it.hot && !own ? '<p class="pr">Очень хочется</p>' : ''}${pr}${it.note ? `<p class="nt">${esc(it.note)}</p>` : ''}</div></div>
    ${own || it.url ? `<div class="ac">${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">Открыть${it.mp && it.mp !== 'web' ? ' на ' + MP[it.mp] : ''}</a>` : '<span class="sp"></span>'}
    ${own ? `<button class="ib ${it.hot ? 'hot' : ''}" data-a="hot" aria-pressed="${!!it.hot}" aria-label="Очень хочу" title="Очень хочу">${ic('star')}</button><button class="ib" data-a="edit" aria-label="Изменить" title="Изменить">${ic('pen')}</button><button class="ib" data-a="del" aria-label="Удалить" title="Удалить">${ic('bin')}</button>` : ''}</div>` : ''}
    ${own && editId === it.id ? `<form class="ed" data-f="item"><label class="f">Название<input type="text" name="t" maxlength="140" value="${esc(it.t)}"></label><div class="two"><label class="f">Цена, ₽<input type="text" name="price" inputmode="numeric" maxlength="8" placeholder="2 300" value="${it.price || ''}"></label><label class="f">Размер, цвет<input type="text" name="note" maxlength="160" value="${esc(it.note || '')}"></label></div><button class="btn s" style="margin-top:12px">Готово</button></form>` : ''}</li>`;
}
const sorted = a => [...a].sort((x, y) => (y.hot ? 1 : 0) - (x.hot ? 1 : 0));
const itemsHTML = () => mine().items.length ? `<ul class="items">${mine().items.map(i => itemHTML(i, true)).join('')}</ul>` : '<div class="empty"><b>Пока пусто</b><p class="sm">Вставь первую ссылку. Трёх-пяти вариантов хватит, чтобы Санте было из чего выбрать.</p></div>';
const drawItems = () => { const l = $('#items'); if (l && !editId) l.innerHTML = itemsHTML(); };
function vWish() {
  const m = mine();
  return `<div class="cols"><section class="card"><h2>Мой вишлист</h2><p class="mute sm">Бюджет подарка ${BUDGET}</p>
    <form data-f="add"><label class="f" for="add">Ссылка с Ozon или WB <small>или просто название</small></label><textarea id="add" style="min-height:62px" placeholder="Вставь ссылку или весь текст из «Поделиться»"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn">${ic('plus')}Добавить</button><button type="button" class="btn w" data-a="paste">Из буфера</button></div></form><div id="items">${itemsHTML()}</div></section>
    <section class="card"><h2>Подсказки для Санты</h2><p class="mute sm">Это увидят все, а тот, кто дарит тебе, прочитает внимательнее остальных.</p>
    <label class="f" for="w1">Чего хочется</label><textarea id="w1" data-k="wish" maxlength="1500" placeholder="Например: что-то для дома, люблю кофе и настолки">${esc(m.wish)}</textarea>
    <label class="f" for="w2">Лучше не дарить</label><textarea id="w2" data-k="no" maxlength="600" style="min-height:64px" placeholder="Например: сладкое, кружки, парфюм">${esc(m.no)}</textarea>
    <label class="f" for="w3">Размеры</label><input type="text" id="w3" data-k="size" maxlength="160" placeholder="Футболка M, обувь 42" value="${esc(m.size)}">
    <p class="f" style="font-weight:700;margin-top:14px" id="tl">Что мне близко</p><div class="chips" role="group" aria-labelledby="tl">${IDEAS.map(t => `<button class="chip" data-tag="${t.id}" aria-pressed="${m.tags.includes(t.id)}">${t.n}</button>`).join('')}</div></section></div>`;
}

/* ссылки маркетплейсов */
const wbBase = (nm, b) => `https://basket-${String(b).padStart(2, '0')}.wbbasket.ru/vol${Math.floor(nm / 1e5)}/part${Math.floor(nm / 1e3)}/${nm}`;
const WBV = [143, 287, 431, 719, 1007, 1061, 1115, 1169, 1313, 1601, 1655, 1919, 2045, 2189, 2405, 2621, 2837, 3053, 3269, 3485, 3701, 3917, 4133, 4349, 4565, 4877, 5189, 5501, 5813, 6125, 6437, 6749, 7061, 7373, 7685, 7997, 8309, 8741, 9173, 9605];
const loads = u => new Promise(r => { const i = new Image(), t = setTimeout(() => { i.src = ''; r(false); }, 6000); i.onload = () => { clearTimeout(t); r(i.naturalWidth > 1); }; i.onerror = () => { clearTimeout(t); r(false); }; i.src = u; });
async function wbFind(nm) {
  let g = WBV.findIndex(v => Math.floor(nm / 1e5) <= v) + 1 || WBV.length; const order = [g]; for (let d = 1; d < 60; d++) { if (g + d <= 70) order.push(g + d); if (g - d > 0) order.push(g - d); }
  for (let i = 0; i < order.length; i += 6) { const part = order.slice(i, i + 6), r = await Promise.all(part.map(b => loads(wbBase(nm, b) + '/images/c246x328/1.webp'))), k = r.indexOf(true); if (k > -1) return part[k]; }
  return 0;
}
async function wbFill(it) {
  const b = await wbFind(it.nm); if (!b) return false; it.b = b;
  try { const r = await fetch(wbBase(it.nm, b) + '/info/ru/card.json', { referrerPolicy: 'no-referrer' }); const j = await r.json(); if (j.imt_name && (!it.t || it.auto)) { it.t = String(j.imt_name).slice(0, 140); delete it.auto; } } catch (_) {}
  return true;
}
/* ozon прячет карточку от сторонних сайтов, зато название есть в самом адресе: nabor-ostryh-sousov-123 */
function fromSlug(s) {
  const two = [['shch', 'щ'], ['sch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['yu', 'ю'], ['ya', 'я'], ['yo', 'ё']], one = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', c: 'ц', j: 'й' };
  const w = s.split('-').filter(Boolean).map(x => {
    if (/\d|w|q|x|ee|oo|ck|th|ph|^(usb|led|pro|max|mini|smart|apple|samsung|xiaomi|sony|jbl|lego|nike|adidas)$/.test(x)) return x;
    let o = '', i = 0; while (i < x.length) { const m = two.find(([k]) => x.startsWith(k, i)); if (m) { o += m[1]; i += m[0].length; continue; } const c = x[i]; o += c === 'y' ? (/[аеёиоуыэюя]$/.test(o) ? 'й' : 'ы') : one[c] || c; i++; } return o.replace(/ыы$/, 'ый').replace(/ый$|ыи$/, 'ый');
  }).join(' ');
  return (w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 140);
}
function parse(text) {
  text = text.trim(); const re = /(?:https?:\/\/)?(?:[\w-]+\.)+[a-zа-я]{2,}(?:\/[^\s<>"]*)/gi, urls = text.match(re) || [];
  if (!urls.length) return text ? [{ id: uid(), t: text.replace(/\s+/g, ' ').slice(0, 140), url: '', mp: '' }] : [];
  let rest = text; urls.forEach(u => { rest = rest.replace(u, ' '); }); rest = rest.replace(/(смотри|посмотри|зацени|нашёл|нашел|нашла)[^.:!]*[.:!]/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,.:;—–-]+|[\s,.:;—–-]+$/g, '');
  return urls.slice(0, 10).map(raw => {
    let u; try { u = new URL(/^https?:/i.test(raw) ? raw : 'https://' + raw); } catch (_) { return null; } if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.replace(/^(www|m)\./, ''), it = { id: uid(), t: urls.length === 1 ? rest.slice(0, 140) : '', url: u.href, mp: 'web' }; let m;
    if (/(^|\.)(wildberries\.[a-z]+|wb\.ru)$/.test(h)) { it.mp = 'wb'; m = u.pathname.match(/catalog\/(\d{4,12})/) || u.pathname.match(/\/(\d{5,12})(?:\/|$)/); if (m) { it.nm = +m[1]; it.url = `https://www.wildberries.ru/catalog/${m[1]}/detail.aspx`; if (!it.t) { it.t = 'Товар с WB №' + m[1]; it.auto = 1; } } else if (!it.t) it.t = 'Товар с WB'; }
    else if (/(^|\.)ozon\.[a-z]+$/.test(h)) { it.mp = 'ozon'; m = u.pathname.match(/product\/(?:([a-z0-9_-]*?)-)?(\d{5,})/i); if (m) { it.url = `https://www.ozon.ru/product/${m[1] ? m[1] + '-' : ''}${m[2]}/`; if (!it.t && m[1]) it.t = fromSlug(m[1].toLowerCase()); } if (!it.t) it.t = 'Товар с Ozon'; }
    else if (/(^|\.)market\.yandex\.ru$/.test(h)) { it.mp = 'ym'; if (!it.t) it.t = 'Товар с Маркета'; }
    else if (!it.t) it.t = h;
    return it;
  }).filter(Boolean);
}
async function addText(text) {
  const got = parse(text); if (!got.length) { toast('Вставь ссылку или напиши название'); return; }
  const m = mine(); if (m.items.length + got.length > LIMIT) { toast('В вишлисте уже максимум: ' + LIMIT); return; }
  const fresh = got.filter(x => !x.url || !m.items.some(y => y.url === x.url)); if (!fresh.length) { toast('Это уже есть в вишлисте'); return; }
  m.items.unshift(...fresh); editId = fresh.length === 1 ? fresh[0].id : null; $('#add').value = ''; $('#items').innerHTML = itemsHTML(); touch();
  toast(fresh.length > 1 ? `Добавлено: ${fresh.length}` : 'Добавлено. Впиши цену, так Санте проще');
  for (const f of fresh) if (f.nm) wbFill(f).then(ok => { if (!ok) return; const it = mine().items.find(x => x.id === f.id); if (!it) return; it.b = f.b; if (f.t && (it.auto || it === f)) { it.t = f.t; delete it.auto; } touch(); if (tab !== 'wish') return;
    const li = $(`.it[data-id="${f.id}"]`); if (!li) return; $('.pic', li).innerHTML = `<img src="${picUrl(it)}" alt="">`; $('.tx b', li).textContent = it.t; const inp = $('[name=t]', li); if (inp && /^Товар с WB/.test(inp.value)) inp.value = it.t; });
}

/* ---------- кому дарю ---------- */
const joined = () => box.people.filter(p => docs[p.id] && docs[p.id].pub), stale = () => draw ? box.people.filter(p => docs[p.id] && docs[p.id].pub.slice(-12) !== draw.keys[p.id]) : [];
const seen = () => draw && ls.get('seen', 0) === draw.eph;
function profHTML(id) {
  const d = docs[id], p = person(id); if (!d) return `<p class="mute">${esc(p.n)} ещё не ${p.x === 'f' ? 'заходила' : 'заходил'} на сайт.</p>`;
  const tags = IDEAS.filter(t => (d.tags || []).includes(t.id)).map(t => t.n), dl = [['Чего хочется', d.wish], ['Лучше не дарить', d.no], ['Размеры', d.size], ['Близкие темы', tags.join(', ')]].filter(x => x[1]);
  return `${dl.length ? `<dl class="prof">${dl.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}${d.items.length ? `<ul class="items">${sorted(d.items).map(i => itemHTML(i, false)).join('')}</ul>` : `<div class="empty">${dl.length ? 'Ссылок пока нет, ориентируйся на подсказки.' : 'Вишлист пока пустой. Загляни позже или возьми идею из генератора.'}</div>`}`;
}
const caps = () => `<div class="ring" id="ring">${box.people.map(p => cap(p, docs[p.id] && docs[p.id].pub ? '' : 'off')).join('')}</div>`;
const mixBtn = t => `<button class="btn r" data-a="mix">${ic('mix')}${t}</button>`;
function vGive() {
  const j = joined(), wait = box.people.filter(p => !j.includes(p));
  if (!draw) return `<section class="card draw"><h2>${wait.length ? `В сборе ${j.length} из 5` : 'Все в сборе'}</h2>${caps()}<p>${wait.length ? `Ждём: ${wait.map(p => esc(p.n)).join(', ')}. Каждому нужно один раз открыть свою ссылку и придумать пин.` : isAdmin() ? 'Можно мешать. Результат увидит только тот, кто дарит.' : `Скоро ${esc(person(box.admin).n)} перемешает крышки, и здесь появится имя.`}</p>
    ${isAdmin() ? `<p style="margin-top:16px"><button class="btn r" data-a="mix" ${wait.length ? 'disabled' : ''}>${ic('mix')}Перемешать</button></p>` : ''}</section>${vRules()}`;
  if (!target) return `<section class="card draw"><h2>Нужно перемешать заново</h2>${caps()}<p>Пин-код сбросили уже после жеребьёвки, и старый результат не открыть. ${isAdmin() ? 'Перемешай ещё раз: имена поменяются у всех.' : `Попроси ${esc(person(box.admin).gen)} перемешать ещё раз.`}</p>${isAdmin() ? `<p style="margin-top:16px">${mixBtn('Перемешать заново')}</p>` : ''}</section>`;
  const t = person(target), on = seen(), rdy = mine().ready === draw.eph;
  return `<div class="cols ${on ? '' : 'one'}"><div class="stack"><section class="card draw"><h2 id="dh">${on ? `Ты даришь ${esc(t.dat)}` : 'Имя под крышкой'}</h2>
    <button class="flip ${on ? 'on' : ''}" data-a="flip" aria-label="${on ? 'Спрятать имя' : 'Открыть крышку и узнать имя'}"><span class="in"><span class="f"><img src="img/emblem.svg" alt=""></span><span class="bk">${on ? backCap(t) : ''}</span></span></button>
    <p id="dp">${on ? 'Нажми на крышку, чтобы спрятать имя от соседей.' : 'Убедись, что никто не смотрит в экран, и нажми.'}</p></section>
    ${on ? `<section class="card"><h2>${rdy ? 'Подарок готов' : 'Подарок уже есть?'}</h2><p class="sm mute">Остальные увидят только отметку «подарок готов». Кому и что, останется тайной.</p><p style="margin-top:12px"><button class="btn ${rdy ? 'w' : ''}" data-a="ready">${rdy ? 'Ещё не готов' : 'Отметить: подарок готов'}</button></p></section>
    ${stash.length ? `<section class="card"><h2>Отложенные идеи</h2><p class="sm mute">Видишь только ты.</p><ul class="ppl">${stash.map((s, i) => `<li style="padding:10px 0"><div class="row" style="flex-wrap:nowrap"><b style="flex:1;font-size:17px">${esc(s.t)}</b><button class="ib" data-a="unstash" data-i="${i}" aria-label="Убрать">${ic('bin')}</button></div><div class="row">${shops(s.q)}</div></li>`).join('')}</ul></section>` : ''}` : ''}
    ${isAdmin() ? `<section class="card"><h2>Жеребьёвка № ${draw.round}</h2><p class="sm">${stale().length ? `Пин после неё сбросили: ${stale().map(p => esc(p.n)).join(', ')}. Им нужна новая.` : 'Если перемешать ещё раз, имена сменятся у всех. Предупреди тех, кто уже купил подарок.'}</p><p style="margin-top:12px"><button class="btn w" data-a="mix">${ic('mix')}Перемешать заново</button></p></section>` : ''}</div>
    ${on ? `<section class="card"><h2>Вишлист ${esc(t.gen)}</h2>${profHTML(target)}<p style="margin-top:16px"><button class="btn" data-a="foridea">${ic('idea')}Придумать подарок</button></p></section>` : ''}</div>`;
}
const backCap = t => bigCap(`<text x="50" y="${t.n.length > 5 ? 54 : 55}" text-anchor="middle" font-family="Display,Arial Black,sans-serif" font-weight="900" font-size="${t.n.length > 5 ? 12.5 : 17}" fill="${t.col}">${esc(t.n)}</text>`, t.col);
async function flip() {
  const b = $('.flip'); if (!target) return;
  if (seen()) { ls.set('seen', 0); view(); return; }
  $('.bk', b).innerHTML = backCap(person(target)); b.offsetWidth; b.classList.add('on'); ls.set('seen', draw.eph);
  setTimeout(() => { if (tab === 'give') { const y = scrollY; view(); scrollTo(0, y); const h = $('#dh'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); h.style.outline = 'none'; h.style.boxShadow = 'none'; } } }, calm ? 0 : 850);
}
async function mix() {
  const j = joined(); if (j.length < box.people.length) { toast('Сначала должны зайти все пятеро'); return; }
  if (draw && !await ask('Перемешать заново?', 'Имена сменятся у всех пятерых. Если кто-то уже купил подарок, он может достаться не тому.', 'Перемешать', 'Не надо', true)) return;
  shuffling = true; tab = 'give';
  try {
    if (!calm) await shuffleShow();
    const ids = box.people.map(p => p.id), nd = await C.makeDraw(ids, box.ban, Object.fromEntries(ids.map(i => [i, docs[i].pub])), (draw ? draw.round : 0) + 1);
    const n = await send('d', nd); draw = nd; await readTarget(); shuffling = false; ls.set('seen', 0); render(); scrollTo(0, 0);
    toast(n ? 'Готово! Напиши всем, что можно смотреть' : 'Перемешал, но связи нет. Не закрывай страницу, пока она не появится');
  } finally { shuffling = false; }
}
async function shuffleShow() {
  $('#view').innerHTML = `<section class="card draw"><h2>Мешаю крышки…</h2><div class="ring go">${box.people.map((p, i) => cap(p, '', `--x:${i - 2}`)).join('')}</div><p>Сам результат никто не увидит, даже ${esc(me().n)}.</p></section>`; scrollTo(0, 0);
  const el = [...document.querySelectorAll('.ring.go .cap')]; let pos = [0, 1, 2, 3, 4];
  for (let k = 0; k < 9; k++) { await new Promise(r => setTimeout(r, 270)); const a = C.randInt(5), b = (a + 1 + C.randInt(4)) % 5; [pos[a], pos[b]] = [pos[b], pos[a]]; el.forEach((e, i) => e.style.setProperty('--x', pos[i] - 2)); }
  await new Promise(r => setTimeout(r, 350));
}

/* ---------- идеи ---------- */
const shops = q => { const e = encodeURIComponent(q); return `<a class="btn w s" href="https://www.ozon.ru/search/?text=${e}&currency_price=${MIN}.000%3B${MAX}.000" target="_blank" rel="noopener noreferrer">На Ozon</a><a class="btn w s" href="https://www.wildberries.ru/catalog/0/search.aspx?search=${e}&priceU=${MIN}00%3B${MAX}00" target="_blank" rel="noopener noreferrer">На WB</a>`; };
const canTarget = () => target && seen();
function vIdea() {
  const t = canTarget() ? person(target) : null; if (!t) idea.who = 'me';
  const tg = t && idea.who !== 'me' ? (docs[target] || {}).tags || [] : mine().tags, ord = [...IDEAS].sort((a, b) => tg.includes(b.id) - tg.includes(a.id));
  return `<section class="card"><h2>Генератор подарков</h2><p class="mute sm">Выбери тему или напиши свою. Поиск в магазинах сразу открывается с ценой ${BUDGET}.</p>
    ${t ? `<div class="chips" role="group" aria-label="Для кого"><button class="chip" data-who="me" aria-pressed="${idea.who === 'me'}">Себе в вишлист</button><button class="chip" data-who="to" aria-pressed="${idea.who === 'to'}">Подарок для ${esc(t.gen)}</button></div>` : ''}
    <form data-f="own"><label class="f" for="own">Своя тема</label><input type="text" id="own" maxlength="50" placeholder="Футбол, котики, космос, Япония…" value="${esc(idea.own)}"></form>
    <p style="font-weight:700;margin-top:14px" id="tt">Готовые темы</p><div class="chips" role="group" aria-labelledby="tt">${ord.map(x => `<button class="chip" data-theme="${x.id}" aria-pressed="${idea.theme === x.id}">${x.n}</button>`).join('')}</div>
    <p style="margin-top:16px"><button class="btn" data-a="spin">${ic('mix')}${idea.list.length ? 'Ещё варианты' : 'Придумать'}</button></p></section>
    <div class="ideas" id="ideas" aria-live="polite">${ideasHTML()}</div>`;
}
const BAG = { 'б': 'Везти в багаже', 'р': 'Везти в ручной клади' };
const ideasHTML = () => idea.list.map((x, n) => `<article class="card idea" style="--n:${n}"><h3>${esc(x.t)}</h3><p>${esc(x.why)}</p>${x.bag ? `<p class="bag">${BAG[x.bag]}</p>` : ''}<div class="row">${shops(x.q)}<button class="btn s" data-a="keep" data-i="${n}" ${x.kept ? 'disabled' : ''}>${x.kept ? 'Сохранено' : idea.who === 'me' ? 'Хочу такое' : 'Отложить'}</button></div></article>`).join('');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = C.randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function spin() {
  const own = ($('#own') ? $('#own').value : idea.own).trim().replace(/\s+/g, ' '); idea.own = own; let src;
  const mk = (a, t) => ({ t: a[0], q: a[1], why: a[2], bag: a[3] });
  if (own) {
    const low = own.toLowerCase(), words = low.split(' ').filter(w => w.length > 2), hit = IDEAS.find(t => t.k.split(' ').some(k => words.some(w => w.slice(0, 4) === k.slice(0, 4) && Math.abs(w.length - k.length) < 4)));
    src = FORMATS.map(f => ({ t: f[0].replace('{t}', own), q: f[1].replace('{t}', own), why: f[2] })); if (hit) src = [...src, ...hit.i.map(a => mk(a))];
  } else { const tg = idea.who === 'me' ? mine().tags : (docs[target] || {}).tags || [], pick = idea.theme ? IDEAS.filter(t => t.id === idea.theme) : tg.length ? IDEAS.filter(t => tg.includes(t.id)) : IDEAS; src = pick.flatMap(t => t.i.map(a => mk(a))); }
  let free = src.filter(x => !idea.used.has(x.q)); if (free.length < 3) { src.forEach(x => idea.used.delete(x.q)); const cur = new Set(idea.list.map(x => x.q)); free = src.filter(x => !cur.has(x.q)); if (free.length < 3) free = src; }
  idea.list = shuffle(free).slice(0, 3); idea.list.forEach(x => idea.used.add(x.q)); view();
  const el = $('#ideas'); if (el.getBoundingClientRect().top > innerHeight - 160) el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

/* ---------- компания ---------- */
const vRules = () => `<section class="card"><h2>Правила</h2><ul class="rules"><li>Подарок стоит ${BUDGET}.</li><li>Каждый дарит одному и получает от одного.</li><li>Пары друг другу не выпадают: ${box.ban.map(([a, b]) => `${esc(person(a).n)} и ${esc(person(b).n)}`).join(', ')}.</li><li>Дарим на Пхукете. Подарок летит в чемодане, так что большое и хрупкое не берём.</li><li>Заказывай заранее: перед праздниками доставка замедляется.</li></ul></section>`;
function status(p) { const d = docs[p.id]; if (!d || !d.pub) return p.x === 'f' ? 'ещё не заходила' : 'ещё не заходил'; const n = d.items.length, a = [n ? `${n} ${plural(n, ['желание', 'желания', 'желаний'])}` : d.wish ? 'есть подсказки' : 'вишлист пуст']; if (draw && d.ready === draw.eph) a.push('подарок готов'); return a.join(' · '); }
function vPpl() {
  const r = draw ? box.people.filter(p => docs[p.id] && docs[p.id].ready === draw.eph).length : 0;
  return `<div class="cols"><section class="card"><h2>Компания</h2>${draw ? `<p class="mute sm">Подарков готово: ${r} из 5</p>` : ''}<ul class="ppl">${box.people.map(p => `<li><button class="p" data-a="prof" data-p="${p.id}">${cap(p)}<span><b>${esc(p.n)}${p.id === box.me ? ' (ты)' : ''}</b><span class="sm mute">${status(p)}</span></span>${ic('go')}</button></li>`).join('')}</ul></section>
    <div class="stack">${vRules()}${box.codes ? `<section class="card"><h2>Ссылки для друзей</h2><p class="sm mute">Каждому своя. Отправляй в личку, не в общий чат.</p><div class="chips">${box.people.filter(p => p.id !== box.me).map(p => `<button class="chip" data-a="link" data-p="${p.id}">Ссылка для ${esc(p.gen)}</button>`).join('')}</div></section>` : ''}</div></div>`;
}
const linkOf = id => `${location.origin}${location.pathname}#${box.codes[id]}`;
function showProf(id) { const d = $('#dlg'), p = person(id); d.innerHTML = `<div class="row" style="margin:0 0 4px;flex-wrap:nowrap">${cap(p)}<h2 style="margin:0">${esc(p.n)}</h2></div>${profHTML(id)}<div class="row"><button class="btn" data-v="0">Закрыть</button></div>`; d.onclick = e => { if (e.target.closest('[data-v]') || e.target === d) d.close(); }; d.onclose = null; d.showModal(); d.scrollTop = 0; }
function account() {
  const d = $('#dlg'); d.innerHTML = `<div class="row" style="margin:0 0 8px;flex-wrap:nowrap">${cap(me())}<h2 style="margin:0">${esc(me().n)}</h2></div><p class="sm">Кабинет открыт на этом устройстве. На другом понадобятся твоя ссылка и пин.</p>
    <form id="np">${pinField('n1', 'Новый пин-код')}<p class="err" role="alert"></p><button class="btn w full" style="margin-top:8px">Сменить пин</button></form><div class="row"><button class="btn w" data-x="out">Выйти</button><button class="btn" data-v="0">Закрыть</button></div>`;
  d.onclose = null;
  d.onclick = async e => { if (e.target.closest('[data-v]') || e.target === d) d.close(); if (e.target.closest('[data-x]')) { d.close(); if (dirty) await save(true); if (await ask('Выйти на этом устройстве?', 'Чтобы вернуться, понадобятся личная ссылка и пин.', 'Выйти')) logout(); } };
  $('#np').onsubmit = async e => { e.preventDefault(); const v = $('#n1').value; if (!/^\d{4,8}$/.test(v)) { $('.err', d).textContent = 'Нужно от 4 до 8 цифр.'; return; } mine().lock = await C.lockPriv(priv, v, box.me); touch(); d.close(); toast('Пин изменён'); };
  d.showModal();
}

/* ---------- события ---------- */
app.addEventListener('click', async e => {
  if (screen !== 'app') return; const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.tab) { if (tab === 'wish') closeEdit(); tab = s.tab; render(); scrollTo(0, 0); return; }
  if (s.tag) { const t = mine().tags, i = t.indexOf(s.tag); i < 0 ? t.push(s.tag) : t.splice(i, 1); b.setAttribute('aria-pressed', i < 0); touch(); return; }
  if (s.theme) { idea.theme = idea.theme === s.theme ? '' : s.theme; $('#own').value = idea.own = ''; spin(); return; }
  if (s.who) { idea.who = s.who; idea.list = []; view(); return; }
  const li = b.closest('.it'), it = li && mine().items.find(x => x.id === li.dataset.id);
  switch (s.a) {
    case 'acc': account(); break;
    case 'paste': try { const t = await navigator.clipboard.readText(); t.trim() ? addText(t) : toast('В буфере пусто'); } catch (_) { $('#add').focus(); toast('Браузер не пустил в буфер. Вставь вручную'); } break;
    case 'hot': it.hot = !it.hot; b.classList.toggle('hot', it.hot); b.setAttribute('aria-pressed', it.hot); touch(); break;
    case 'edit': { const was = editId; closeEdit(); editId = was === it.id ? null : it.id; $('#items').innerHTML = itemsHTML(); break; }
    case 'del': if (await ask('Удалить из вишлиста?', it.t, 'Удалить', 'Оставить', true)) { mine().items = mine().items.filter(x => x.id !== it.id); if (editId === it.id) editId = null; $('#items').innerHTML = itemsHTML(); touch(); } break;
    case 'mix': mix(); break;
    case 'flip': flip(); break;
    case 'ready': mine().ready = mine().ready === draw.eph ? 0 : draw.eph; touch(); view(); break;
    case 'foridea': tab = 'idea'; idea.who = 'to'; idea.list = []; render(); scrollTo(0, 0); break;
    case 'spin': spin(); break;
    case 'keep': { const x = idea.list[+s.i]; if (idea.who === 'me') { if (mine().items.length >= LIMIT) { toast('В вишлисте уже максимум'); break; } mine().items.unshift({ id: uid(), t: x.t, url: '', mp: '', note: x.why }); touch(); toast('Добавлено в твой вишлист'); } else { stash.unshift({ t: x.t, q: x.q }); await putStash(); toast('Отложено в «Кому дарю»'); } x.kept = true; $('#ideas').innerHTML = ideasHTML(); break; }
    case 'unstash': stash.splice(+s.i, 1); await putStash(); view(); break;
    case 'prof': showProf(s.p); break;
    case 'link': copy(linkOf(s.p), `Ссылка для ${person(s.p).gen} скопирована`); break;
  }
});
function closeEdit() { const f = $('form.ed'); if (f) grab(f); editId = null; }
function grab(f) { const it = mine().items.find(x => x.id === f.closest('.it').dataset.id); if (!it) return; const t = f.t.value.trim(); if (t && t !== it.t) { it.t = t; delete it.auto; } it.price = +f.price.value.replace(/[^\d]/g, '') || 0; it.note = f.note.value.trim(); }
app.addEventListener('submit', e => {
  const f = e.target.dataset.f; if (!f) return; e.preventDefault();
  if (f === 'add') { closeEdit(); addText($('#add').value); } else if (f === 'item') { closeEdit(); $('#items').innerHTML = itemsHTML(); touch(); } else if (f === 'own') { idea.theme = ''; spin(); }
});
app.addEventListener('input', e => { const t = e.target; if (screen !== 'app') return; if (t.dataset.k) { mine()[t.dataset.k] = t.value; touch(); } else if (t.form && t.form.dataset.f === 'item') { grab(t.form); touch(); } else if (t.id === 'own') { idea.own = t.value; if (idea.theme) { idea.theme = ''; document.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', false)); } } });
app.addEventListener('keydown', e => { if (e.target.id === 'add' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closeEdit(); addText(e.target.value); } });
app.addEventListener('paste', e => { if (e.target.id === 'add' && !e.target.value) { const t = (e.clipboardData || { getData: () => '' }).getData('text'); if (/https?:\/\//.test(t)) { e.preventDefault(); closeEdit(); addText(t); } } });
app.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.pic')) e.target.replaceWith('WB'); }, true);
document.addEventListener('visibilitychange', () => { if (!pool) return; if (document.hidden) { if (dirty) save(); } else pool.wake(); });
addEventListener('online', () => pool && pool.wake());
addEventListener('beforeunload', e => { if (dirty || saving) e.preventDefault(); });
addEventListener('hashchange', () => { if (norm(location.hash).length >= 12) location.reload(); });

/* ---------- старт ---------- */
(async () => {
  if (!crypto.subtle) { gate('<h1>Нужен обычный браузер</h1><p>Открой ссылку в Safari или Chrome.</p>'); return; }
  const h = norm(location.hash), s = ls.get('ses', null);
  if (h.length >= 12) {
    history.replaceState(null, '', location.pathname); gate('<h1>Тайный Санта на Пхукете</h1><p role="status">Проверяю ссылку…</p>');
    const b = await tryCode(h);
    if (b) { if (s && s.box && s.box.me === b.me && s.box.g === b.g) return enter(b, s.priv, s.pub); ['ev', 'seen'].forEach(ls.del); return enter(b); }
    if (!s) return gateCode('Ссылка не подошла. Попробуй ввести код вручную.');
  }
  if (s && s.box) return enter(s.box, s.priv, s.pub);
  gateCode();
})();
})();
