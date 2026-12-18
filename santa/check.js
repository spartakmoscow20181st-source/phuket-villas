(async()=>{const $o=document.getElementById('o'),L=(...a)=>$o.textContent+=a.join(' ')+' | ',C=Core,sk='7c1f0b6e5d4a39281706f5e4d3c2b1a09f8e7d6c5b4a392817060504030201ab',pk=C.pubOf(sk),g=new Uint8Array(32).fill(7);
const w=new URLSearchParams(location.search).get('w');const p=new C.Pool(CFG.relays,{kinds:[30078],authors:[pk],'#d':['p']},()=>{},()=>{});p.heal=()=>{};
await new Promise(r=>setTimeout(r,7000));L('online',p.online,'loaded',p.loaded);
for(const r of p.r.values()){const id=r.has.get(pk+'|p'),e=p.latest.get(pk+'|p');L(r.u.slice(6),id?(e&&e.id===id?'fresh':'old'):'none')}
const e=p.latest.get(pk+'|p');if(e)L('age s',Math.floor(Date.now()/1000)-e.created_at,JSON.stringify(await C.open(g,e.content)).slice(0,40));
if(w)L('saved on',await p.publish(await C.mkEvent(sk,pk,'p',await C.seal(g,{w,pad:'ж'.repeat(3000)}),Math.floor(Date.now()/1000))));L('DONE')})();
