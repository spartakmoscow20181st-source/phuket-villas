/* Ядро: шифрование, подписи, общая синхронизация через публичные релеи (протокол Nostr), жеребьёвка.
   На релеях лежат только зашифрованные данные: ключ группы есть лишь внутри личных ссылок. */
(function (G) {
'use strict';
const te = new TextEncoder(), td = new TextDecoder();
const subtle = G.crypto.subtle;
const rnd = n => G.crypto.getRandomValues(new Uint8Array(n));
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g) || [], h => parseInt(h, 16));
const b64 = b => { let s = ''; b = new Uint8Array(b); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const sha = async b => new Uint8Array(await subtle.digest('SHA-256', b));

/* ---- AES-GCM ---- */
const aes = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(raw, obj) {
  const iv = rnd(12), k = await aes(raw);
  return b64(cat(iv, new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj))))));
}
async function open(raw, s) {
  const b = unb64(s), k = await aes(raw);
  return JSON.parse(td.decode(await subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12))));
}
async function stretch(pass, salt, iterations) {
  const k = await subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations }, k, 256));
}

/* ---- Личный ключ «кому дарю»: закрытая часть заперта пин-кодом ---- */
const EC = { name: 'ECDH', namedCurve: 'P-256' };
const PIN_ITER = 400000;
async function newBox() {
  const kp = await subtle.generateKey(EC, true, ['deriveBits']);
  return { pub: b64(await subtle.exportKey('raw', kp.publicKey)), priv: b64(await subtle.exportKey('pkcs8', kp.privateKey)) };
}
const lockPriv = async (priv, pin, id) => { const s = b64(rnd(12)); return { s, c: await seal(await stretch(pin, 'pin:' + id + ':' + s, PIN_ITER), priv) }; };
const unlockPriv = async (w, pin, id) => open(await stretch(pin, 'pin:' + id + ':' + w.s, PIN_ITER), w.c);
async function ecdhKey(privB64, pubB64, label) {
  const priv = await subtle.importKey('pkcs8', unb64(privB64), EC, false, ['deriveBits']);
  const pub = await subtle.importKey('raw', unb64(pubB64), EC, false, []);
  return sha(cat(new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256)), te.encode(label)));
}

/* ---- Жеребьёвка: все допустимые расклады перечисляются, один выбирается честным случаем ---- */
function layouts(ids, ban) {
  const out = [], bad = new Set(ban.flatMap(([a, b]) => [a + '>' + b, b + '>' + a]));
  (function go(i, left, acc) {
    if (i === ids.length) { out.push(acc); return; }
    for (const r of left) if (r !== ids[i] && !bad.has(ids[i] + '>' + r)) go(i + 1, left.filter(x => x !== r), { ...acc, [ids[i]]: r });
  })(0, ids, {});
  return out;
}
function randInt(n) { const lim = Math.floor(4294967296 / n) * n; let x; do { x = G.crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= lim); return x % n; }
async function makeDraw(ids, ban, pubs, round) {
  const all = layouts(ids, ban), pick = all[randInt(all.length)], e = await newBox(), boxes = {};
  for (const id of ids) boxes[id] = await seal(await ecdhKey(e.priv, pubs[id], 'draw' + round + id), ids.indexOf(pick[id]));
  return { round, eph: e.pub, boxes, keys: Object.fromEntries(ids.map(i => [i, pubs[i].slice(-12)])) };
}
async function readDraw(draw, id, priv, ids) { return ids[await open(await ecdhKey(priv, draw.eph, 'draw' + draw.round + id), draw.boxes[id])]; }

/* ---- secp256k1 / BIP-340: подпись событий ---- */
const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const Gp = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
const m = (a, p = P) => { const r = a % p; return r < 0n ? r + p : r; };
const inv = (a, p) => { let [x, y, u, v] = [m(a, p), p, 1n, 0n]; while (y) { const q = x / y; [x, y] = [y, x - q * y]; [u, v] = [v, u - q * v]; } return m(u, p); };
const dbl = ([X, Y, Z]) => { const A = m(X * X), B = m(Y * Y), C = m(B * B), D = m(2n * (m((X + B) ** 2n) - A - C)), E = 3n * A, x = m(E * E - 2n * D); return [x, m(E * (D - x) - 8n * C), m(2n * Y * Z)]; };
const add = (a, b) => {
  if (!a[2]) return b; if (!b[2]) return a;
  const z1 = m(a[2] * a[2]), z2 = m(b[2] * b[2]), u1 = m(a[0] * z2), u2 = m(b[0] * z1), s1 = m(a[1] * b[2] * z2), s2 = m(b[1] * a[2] * z1);
  if (u1 === u2) return s1 === s2 ? dbl(a) : [0n, 1n, 0n];
  const h = m(u2 - u1), r = m(s2 - s1), h2 = m(h * h), h3 = m(h * h2), v = m(u1 * h2), x = m(r * r - h3 - 2n * v);
  return [x, m(r * (v - x) - s1 * h3), m(h * a[2] * b[2])];
};
const mulG = k => { let r = [0n, 1n, 0n], q = [...Gp, 1n]; while (k) { if (k & 1n) r = add(r, q); q = dbl(q); k >>= 1n; } const z = inv(r[2], P), z2 = m(z * z); return [m(r[0] * z2), m(r[1] * z2 * z)]; };
const n2b = n => unhex(n.toString(16).padStart(64, '0')), b2n = b => BigInt('0x' + hex(b));
const tag = async (t, ...a) => { const h = await sha(te.encode(t)); return sha(cat(h, h, ...a)); };
const pubOf = sk => hex(n2b(mulG(b2n(unhex(sk)))[0]));
async function schnorr(msg, sk, aux = rnd(32)) {
  const d0 = b2n(unhex(sk)), p = mulG(d0), d = p[1] & 1n ? N - d0 : d0, px = n2b(p[0]);
  const t = n2b(d ^ b2n(await tag('BIP0340/aux', aux)));
  const k0 = m(b2n(await tag('BIP0340/nonce', t, px, msg)), N), r = mulG(k0), k = r[1] & 1n ? N - k0 : k0, rx = n2b(r[0]);
  const e = m(b2n(await tag('BIP0340/challenge', rx, px, msg)), N);
  return hex(cat(rx, n2b(m(k + e * d, N))));
}
const KIND = 30078;
async function mkEvent(sk, pubkey, d, content, created_at) {
  const ev = { pubkey, created_at, kind: KIND, tags: [['d', d]], content };
  const id = await sha(te.encode(JSON.stringify([0, pubkey, created_at, KIND, ev.tags, content])));
  return { id: hex(id), ...ev, sig: await schnorr(id, sk) };
}

/* ---- Релеи: пишем во все, читаем самое свежее, отставшим досылаем копию ---- */
class Pool {
  constructor(urls, filter, onEvent, onState) {
    this.urls = urls; this.filter = filter; this.onEvent = onEvent; this.onState = onState;
    this.latest = new Map(); this.r = new Map(urls.map(u => [u, { u, ok: false, eose: false, has: new Map(), wait: 1500, acks: new Map() }]));
    urls.forEach(u => this.connect(u));
  }
  key(ev) { return ev.pubkey + '|' + ((ev.tags.find(t => t[0] === 'd') || [])[1] || ''); }
  connect(u) {
    const r = this.r.get(u); if (this.dead) return;
    let s; try { s = new WebSocket(u); } catch (_) { return; }
    r.s = s; r.eose = false; r.has.clear();
    const guard = setTimeout(() => { if (s.readyState === 0) s.close(); }, 9000);
    s.onopen = () => { clearTimeout(guard); r.ok = true; r.wait = 1500; s.send(JSON.stringify(['REQ', 'snt', this.filter])); this.onState(); };
    s.onmessage = e => {
      let a; try { a = JSON.parse(e.data); } catch (_) { return; }
      if (a[0] === 'EVENT') { const ev = a[2]; if (!ev || !this.filter.authors.includes(ev.pubkey)) return; r.has.set(this.key(ev), ev.id); this.take(ev); }
      else if (a[0] === 'EOSE') { r.eose = true; this.heal(r); this.onState(); }
      else if (a[0] === 'OK') { const f = r.acks.get(a[1]); if (f) { r.acks.delete(a[1]); f(!!a[2]); } }
      else if (a[0] === 'CLOSED') { r.eose = true; this.onState(); }
    };
    s.onclose = () => { clearTimeout(guard); if (r.s !== s) return; r.ok = false; for (const f of r.acks.values()) f(false); r.acks.clear(); this.onState(); if (!this.dead) { r.t = setTimeout(() => this.connect(u), r.wait); r.wait = Math.min(r.wait * 2, 60000); } };
  }
  take(ev) {
    const k = this.key(ev), c = this.latest.get(k);
    if (c && (c.created_at > ev.created_at || (c.created_at === ev.created_at && c.id <= ev.id))) return false;
    this.latest.set(k, ev); this.onEvent(ev, k); return true;
  }
  heal(r) { for (const [k, ev] of this.latest) if (r.has.get(k) !== ev.id) this.send(r, ev); }
  send(r, ev) {
    return new Promise(res => {
      if (!r.s || r.s.readyState !== 1) return res(false);
      const t = setTimeout(() => { r.acks.delete(ev.id); res(false); }, 8000);
      r.acks.set(ev.id, ok => { clearTimeout(t); if (ok) r.has.set(this.key(ev), ev.id); res(ok); });
      r.s.send(JSON.stringify(['EVENT', ev]));
    });
  }
  async publish(ev) { this.take(ev); const a = await Promise.all([...this.r.values()].map(r => this.send(r, ev))); return a.filter(Boolean).length; }
  wake() { for (const [u, r] of this.r) if (!r.s || r.s.readyState > 1) { clearTimeout(r.t); r.wait = 1500; this.connect(u); } }
  get online() { return [...this.r.values()].filter(r => r.ok).length; }
  get loaded() { return [...this.r.values()].filter(r => r.ok && r.eose).length; }
  close() { this.dead = true; for (const r of this.r.values()) { clearTimeout(r.t); if (r.s) r.s.close(); } }
}
G.Core = { rnd, hex, unhex, b64, unb64, seal, open, stretch, newBox, lockPriv, unlockPriv, layouts, makeDraw, readDraw, randInt, pubOf, schnorr, mkEvent, Pool };
})(globalThis);
