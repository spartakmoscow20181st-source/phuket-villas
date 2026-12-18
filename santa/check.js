const $o=document.getElementById('o'),L=(...a)=>$o.textContent+=a.join(' ')+' | ';const esc=x=>x;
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

(async()=>{const C=Core,g=C.rnd(32),ks=[0,1].map(()=>C.hex(C.rnd(32))),pk=ks.map(C.pubOf);const f={kinds:[30078],authors:pk,'#d':['p','d']};
const wait=(fn,ms)=>new Promise(r=>{const t=Date.now(),i=setInterval(()=>{if(fn()||Date.now()-t>ms){clearInterval(i);r(Date.now()-t)}},50)});
const mk=()=>{const got=new Map();const p=new C.Pool(CFG.relays,f,(e,k)=>{got.set(k,e)},()=>{});p.got=got;return p};
const A=mk(),B=mk();await wait(()=>A.loaded>=6&&B.loaded>=6,9000);L('loaded',A.loaded,B.loaded);
const now=Math.floor(Date.now()/1000);
let e=await C.mkEvent(ks[0],pk[0],'p',await C.seal(g,{n:1,pad:'ж'.repeat(12000)}),now);let n=await A.publish(e);let t=await wait(()=>B.got.get(pk[0]+'|p'),5000);L('big saved on',n,'live after',t,(await C.open(g,B.got.get(pk[0]+'|p').content)).n);
for(let i=1;i<=6;i++){e=await C.mkEvent(ks[0],pk[0],'p',await C.seal(g,{n:1+i}),now+i);n=await A.publish(e)}L('6 quick edits, last saved on',n);
await wait(()=>B.got.get(pk[0]+'|p').id===e.id,5000);L('B has',(await C.open(g,B.got.get(pk[0]+'|p').content)).n);
const e2=await C.mkEvent(ks[1],pk[1],'d',await C.seal(g,{d:1}),now);L('draw saved on',await B.publish(e2));
A.close();B.close();const D=mk();t=await wait(()=>D.loaded>=4,9000);L('fresh device',t+'ms',(await C.open(g,D.got.get(pk[0]+'|p').content)).n,(await C.open(g,D.got.get(pk[1]+'|d').content)).d);
L('per relay',[...D.r.values()].map(r=>r.u.slice(6)+':'+(r.has.get(pk[0]+'|p')===e.id)+(r.has.has(pk[1]+'|d')?'+':'-')).join(' '));
for(const nm of [16056074,211695539,154612345,300000111,420000123,560001234,700012345]){const it={nm,t:'',auto:1},s=Date.now(),ok=await wbFill(it);L('wb',nm,ok,'b'+(it.b||'-'),it.t,(Date.now()-s)+'ms')}
L('DONE')})();
