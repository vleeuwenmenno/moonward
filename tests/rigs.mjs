// Ore rig checks in headless Chromium: placing, digging, power, meteors, time away, a full ore line and placing by hand.
// node tests/rigs.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    const body = readFileSync(f);
    r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'text/plain', 'cache-control': 'no-store' }).end(body);
  } catch { r.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, profile = mkdtempSync(join(tmpdir(), 'moonfarm-'));
const browser = spawn('chromium', ['--headless=new', '--mute-audio', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
// silent, and never left running: also not after Ctrl+C, a timeout or a crash
process.on('exit', () => browser.kill('SIGKILL'));
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));
const port = await new Promise((r, x) => { let s = ''; browser.on('error', x); browser.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)\/devtools/); if (m) r(m[1]); }); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let n = 0, failed = 0; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async code => {
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base with the shelter far away; rooms span tiles 45..65 (x) and 38..44 (y), floor 46..64 by 39..43
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.mined={};S.wait={};S.fallen={};S.cleared={};S.map=7;gm.rocks=[];gm.menuId=null;const T=await import('/js/terrain.js');W.genWorld();S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // a natural patch of ore k away from the start, with a rig beside it, a cable and a belt running away from it
  const rig = (k, o = '') => `W.relayout();const n0=W.findOre(700,560,n=>n.k==='${k}'&&n.a&&(n.y>480||n.x>560),6),ar=T.area(n0.a);let r=null;M.P.x=n0.x+90;M.P.y=n0.y+90;
    for(let i=0;i<400&&!r;i++){const a=i*.7,d=20+i*.3,x=Math.round((n0.x+Math.cos(a)*d)/8)*8,y=Math.round((n0.y+Math.sin(a)*d)/8)*8,q={k:'orerig',x,y,w:16,h:16};if(W.fitsOut(q)&&W.rigPatch(q)?.id===ar.id&&!W.solids().some(b=>x<b.x+b.w&&x+80>b.x&&y<b.y+b.h&&y+8>b.y))r=obj(500,'orerig',x,y,{${o}});}
    const tx=(r.x+16)/8,ty=r.y/8,L=[0,1,2,3,4,5,6].map(i=>(tx+i)+','+ty);belt(L,0);
    // poles from the base to the rig
    const [px,py]=W.wallPoint(r.x+8,r.y+8),hops=Math.ceil(Math.hypot(r.x+8-px,r.y+8-py)/80),WI=[];let prev='base';for(let i=1;i<hops;i++){obj(700+i,'pole',Math.round(px+(r.x+8-px)*i/hops-3),Math.round(py+(r.y+8-py)*i/hops-3));WI.push([prev,'g'+(700+i)]);prev='g'+(700+i);}WI.push([prev,'g500']);S.wires=WI.slice();W.relayout();
    const left=()=>M.patchLeft(ar),lie=()=>Object.keys(S.bits).length,takeAll=()=>{let n=0;for(const k of L.slice(-1))if(S.bits[k]?.p>=1){n++;delete S.bits[k];}return n;},work=s=>{let n=0;for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);n+=takeAll();}return n;},sky=s=>{for(let i=0;i<s*20;i++){S.power=20;gm.oxy=D.airMax();M.update(.05);}};`;

  const view = `gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2;`;

  // data
  ok('research, recipe and names', await base(`S.tech={hatch:1};const a=D.known('orerig');S.tech.orerig=1;return [a,D.known('orerig'),D.ITEMN.orerig,!!D.SPR.orerig,D.RGRP.some(g=>g[1].includes('orerig')),D.maxN('orerig','bag')]`), [false, true, 'Ore rig', true, true, 1]);

  // placing
  ok('it finds the patch beside it', await base(rig('iron') + `return [W.rigPatch(r).k,W.rigOn(ar.id)===r,ar.ids.includes(W.rigNode(r))]`), ['iron', true, true]);
  ok('not on an ore, not without a patch, not on belts', await base(rig('iron') + `S.objs=S.objs.filter(o=>o.id===900);S.wires=[];W.relayout();S.belts={};const f=(x,y)=>W.fitsOut({k:'orerig',x,y,w:16,h:16}),n=T.node(ar.ids[0]),a=f(n.x,n.y),b=f(r.x,r.y);belt([(r.x/8)+','+(r.y/8)],0);const c=f(r.x,r.y);let far=null;for(let i=0;i<4000&&!far;i++){const x=520+(i%60)*16,y=500+(i/60|0)*16;if(!T.nodesIn({x:x-110,y:y-110,w:236,h:236}).length)far=[f(x,y)];}return [a,b,c,far?.[0]??'no empty ground']`), [false, true, false, false]);
  ok('not indoors', await base(`return W.fitsOut({k:'orerig',x:400,y:328,w:16,h:16})`), false);
  ok('uranium is left alone', await base(`const n=W.findOre(700,560,n=>n.k==='uranium',30);if(!n)return 'none found';const o={k:'orerig',x:n.x+24,y:n.y,w:16,h:16},p=W.rigPatch(o);return !p||p.k!=='uranium'`));
  ok('it works all five other ores', await base(`const out=[];for(const k of D.RIGORE){const n=W.findOre(700,560,n=>n.k===k&&n.a,20);out.push(n?W.rigPatch({k:'orerig',x:n.x+20,y:n.y,w:16,h:16})?.k===k:'none');}return out`), [true, true, true, true, true]);

  // digging
  ok('one ore every 6 seconds, onto the belt', await base(rig('iron') + `const a=left(),got=work(63);return [Math.abs(a-left()-10)<=1,got+lie()+(r.buf||0)===a-left(),Object.values(S.bits).every(b=>b.k==='iron')]`), [true, true, true]);
  ok('it empties the whole patch, then waits', await base(rig('copper') + `const a=left();let got=0;for(let i=0;i<60&&left();i++)got+=work(20);got+=work(10);const w=S.wait[ar.id];return [a>ar.ids.length,left(),got===a,w>0&&w<=120,M.rigsDigging().length,/waiting for a meteor/.test(M.rigState(r))]`), [true, 0, true, true, 0, true]);
  ok('4 kW while digging, nothing while waiting', await base(rig('iron') + `M.sim(.05);const a=gm.wants.miner*60;for(const i of ar.ids)S.mined[i]=[0];M.sim(.05);return [Math.round(a*100)/100,gm.wants.miner||0]`), [4, 0]);
  ok('no cable, no power: it stands still and says so', await base(rig('iron') + `const a=left();S.wires=[];W.relayout();work(20);const x=[left()===a,M.rigState(r)];S.wires=WI.slice();W.relayout();S.t=D.DAY+140;for(let i=0;i<400;i++){S.power=0;gm.cut=true;M.sim(.05);}return [...x,left()===a,M.rigState(r)]`), [true, 'needs a cable', true, 'no power']);
  ok('a full or missing belt stops it, nothing is lost', await base(rig('iron') + `const a=left();for(let i=0;i<6000;i++){S.power=20;M.sim(.05);}const n=lie(),x=[a-left()===n+r.buf,M.rigState(r)];S.belts={};S.bits={};const b=left();work(30);return [...x,b-left(),M.rigState(r)]`), [true, 'belt is full', 0, 'needs a belt']);
  ok('on the shelter network it works too', await base(rig('iron') + `S.objs.push({id:901,k:'rtg2',x:r.x+60,y:r.y+60,w:24,h:16,e:0,dust:0});Object.assign(S.objs.find(o=>o.k==='shelter'),{x:r.x+20,y:r.y+50});S.wires=[['g900','g500'],['g900','g901']];W.relayout();const a=left();let k=0;for(let i=0;i<30*20;i++){for(const o of S.objs)if(o.k==='shelter')o.e=20;M.sim(.05);}return [gm.LINK.has('g500'),a-left()>=1]`), [false, true]);
  ok('two rigs share one patch', await base(rig('iron') + `let q=null;for(let i=0;i<400&&!q;i++){const a=i*.7,d=20+i*.3,x=Math.round((n0.x+Math.cos(a)*d)/8)*8,y=Math.round((n0.y+Math.sin(a)*d)/8)*8,c={k:'orerig',x,y,w:16,h:16};if(W.fitsOut(c)&&W.rigPatch(c)?.id===ar.id)q=obj(501,'orerig',x,y);}belt([(q.x/8-1)+','+(q.y/8)],2);S.wires.push(['g500','g501']);W.relayout();const a=left();M.sim(.05);const p=gm.wants.miner*60;work(13);return [a-left()>=4,Math.round(p)]`), [true, 8]);

  // meteors
  ok('the meteor comes back within reach of the rig, clear of belts', await base(rig('silicon') + `const bad=[];for(let t=0;t<12;t++){for(const i of ar.ids)S.mined[i]=[0];W.spent(ar.id);if(!(S.wait[ar.id]<=120)){bad.push('wait '+S.wait[ar.id]);break;}S.wait[ar.id]=.1;sky(6);if(!left())bad.push('empty');if(W.rigPatch(r)?.id!==ar.id)bad.push('lost');for(const i of ar.ids){const n=T.node(i);if(Math.hypot(n.x+8-r.x-8,n.y+6-r.y-8)>D.RIGR+16)bad.push('far');if(L.some(k=>{const [u,v]=k.split(',').map(Number);return n.x<u*8+8&&n.x+16>u*8&&n.y<v*8+8&&n.y+12>v*8;}))bad.push('belt');if(n.x<r.x+16&&n.x+16>r.x&&n.y<r.y+16&&n.y+12>r.y)bad.push('rig');}}return bad`), []);
  ok('without a rig a patch still takes its time', await base(rig('iron') + `S.objs=S.objs.filter(o=>o.id===900);S.wires=[];W.relayout();const l=[];for(let t=0;t<30;t++){S.wait={};for(const i of ar.ids)S.mined[i]=[0];W.spent(ar.id);l.push(S.wait[ar.id]);}return [Math.min(...l)>=90,Math.max(...l)>120]`), [true, true]);
  ok('a rig put beside an empty patch shortens the wait', await base(rig('iron') + `for(const i of ar.ids)S.mined[i]=[0];S.wait[ar.id]=400;W.rigPatch(r);return S.wait[ar.id]`), 120);
  ok('ores cleared for good stay away', await base(rig('iron') + `W.rigPatch(r);const [gone,...rest]=ar.ids;W.clearNode(T.node(gone));for(const i of rest)S.mined[i]=[0];W.spent(ar.id);S.wait[ar.id]=.1;sky(6);const a=T.node(gone).dead&&left()>0&&!S.objs.some(()=>W.rigNode(r)===gone);for(const i of rest)W.clearNode(T.node(i));return [a,W.rigPatch(r),M.rigState(r),S.wait[ar.id]??null]`), [true, null, 'no ore here any more, move it', null]);

  // found in review
  ok('two rigs and one ore left: no crash, no extra ore', await base(rig('iron') + `const q=obj(501,'orerig',r.x,r.y+16);q.a=ar.id;q.at=q.x+','+q.y;S.wires.push(['g500','g501']);W.relayout();ar.ids.forEach((i,j)=>S.mined[i]=[j?0:1]);r.t=q.t=5.99;const got=work(8);return [got+lie()+(r.buf||0)+(q.buf||0),left(),M.rigsDigging().length]`), [1, 0, 0]);
  ok('a cancelled move keeps the patch', await base(rig('iron') + `M.sim(.05);const at=[r.x,r.y];r.a='1,1,0';const other=r.a;I.startMove('g500');r.x+=200;W.rigPatch(r);I.endMove(false);return [r.a===other,r.x===at[0],W.rigPatch(r)?.id===other]`), [true, true, true]);
  ok('something built while the meteor falls: no ore lands on it', await base(rig('iron') + `const bad=[];for(let t=0;t<8;t++){for(const i of ar.ids)S.mined[i]=[0];S.wait[ar.id]=.01;gm.rocks=[];W.meteors(.05);const q=gm.rocks[0],mine=[];if(!q){bad.push('none');break;}for(const p of q.to){const k=Math.floor((p[0]+8)/8)+','+Math.floor((p[1]+6)/8);if(S.belts[k]===undefined){S.belts[k]=0;mine.push(k);}}for(let i=0;i<40;i++)W.meteors(.05);for(const i of ar.ids){const n=T.node(i);if(M.leftOf(n)>0&&W.beltsIn({x:n.x,y:n.y,w:16,h:12}))bad.push('belt');}if(!left())bad.push('empty');for(const k of mine)delete S.belts[k];}return bad`), []);
  ok('after many meteors the ores never overlap', await base(rig('iron') + `const bad=[];for(let t=0;t<40;t++){for(const i of ar.ids)S.mined[i]=[0];S.wait[ar.id]=.5;W.meteorsAway(1);const l=ar.ids.map(T.node).filter(n=>M.leftOf(n)>0);if(!l.length)bad.push('empty');l.forEach((n,i)=>l.slice(i+1).forEach(m=>{if(Math.abs(n.x-m.x)<16&&Math.abs(n.y-m.y)<12)bad.push([n.x,n.y,m.x,m.y]);}));}return bad`), []);
  ok('near the landing site the ores come back too, never on the lander', await base(`const n=W.findOre(520,140,n=>n.a,2),a=T.area(n.a),was=a.ids.map(i=>[T.node(i).x,T.node(i).y]),r=obj(500,'orerig',500,190);r.a=a.id;r.at='500,190';W.relayout();const bad=[];for(let t=0;t<20;t++){for(const i of a.ids)S.mined[i]=[0];S.wait[a.id]=.5;W.meteorsAway(1);if(!M.patchLeft(a))bad.push('empty');for(const i of a.ids){const n=T.node(i);if(M.leftOf(n)>0&&n.x<W.HULL.x+W.HULL.w&&n.x+16>W.HULL.x&&n.y<W.HULL.y+W.HULL.h&&n.y+12>W.HULL.y)bad.push('lander');}}a.ids.forEach((i,j)=>[T.node(i).x,T.node(i).y]=was[j]);return bad`), []);
  ok('a meteor that was falling when you left comes down', await base(rig('iron') + `for(const i of ar.ids)S.mined[i]=[0];S.wait[ar.id]=.01;W.meteors(.05);const a=gm.rocks.length;M.catchUp(30);return [a,gm.rocks.length,left()>0,S.wait[ar.id]??null]`), [1, 0, true, null]);
  ok('picking up a rig gives the ore in it too', await base(rig('iron') + `S.belts={};work(8);const b=r.buf;S.bag={};U.use('g500','take');return [b,S.bag.orerig,S.bag.iron]`), [1, 1, 1]);
  ok('a belt that points into the rig is no use, and the menu says so', await base(rig('iron') + `S.belts={};belt([tx+','+ty],2);work(8);return [lie(),r.buf,M.rigState(r)]`), [0, 1, 'needs a plain belt that leads away']);
  const slow = await base(rig('iron') + `S.belts={};S.bits={};const l=[];for(let i=0;i<20;i++)l.push(obj(600+i,'orerig',r.x,r.y,{buf:1,item:'iron',a:ar.id,at:r.x+','+r.y}));for(let y=0;y<10;y++)for(let x=0;x<40;x++){const k=(tx+x)+','+(ty+y);S.belts[k]=0;S.bits[k]={k:'iron',p:1};}const t=performance.now();for(let i=0;i<600;i++)B.beltStep(1,[]);return (performance.now()-t)/600*28.8`);
  console.log('     8 hours away, 20 waiting rigs beside 400 full belts, s:', slow.toFixed(1)); ok('waiting rigs do not make coming back slow', slow < 12);

  // away and saved
  ok('while the game is closed it digs on, and meteors refill it', await base(rig('iron') + `const c=obj(502,'chest',368,326,{items:{}});let got=0;S.objs.push({id:901,k:'rtg2',x:300,y:330,w:24,h:16,e:0,dust:0});S.wires.push(['base','g901']);W.relayout();const a=left();for(let i=0;i<120;i++){M.catchUp(60);for(const k of L)if(S.bits[k]){got++;delete S.bits[k];}}return [got>a,gm.rocks.length]`), [true, 0]);
  ok('saved and loaded: the same patch, no new fields needed', await base(rig('iron') + `W.rigPatch(r);const m=V.merge(JSON.parse(JSON.stringify(S))),o=m.objs.find(o=>o.k==='orerig');return [o.a===ar.id,o.x===r.x]`), [true, true]);

  // two real rigs whose ore lines are merged, taken in through a wall pass, sorted and made into parts
  ok('mixed ore line: two rigs, one belt, sorted to a furnace, a grinder and chests', await base(`const far=[...T.region(1,0).nodes].filter(n=>n.a),ids=[...new Set(far.map(n=>n.a))].slice(0,2),as=ids.map(T.area),was=[as.map(a=>a.k),far.map(n=>[n,n.x,n.y,n.k,n.dead])];
    as.forEach((a,i)=>{a.k=['iron','quartz'][i];a.ids.forEach((id,j)=>{const n=T.node(id);n.k=a.k;n.dead=false;n.x=602+(j%3)*20;n.y=(i?372:290)+(j/3|0)*20;});});
    const r1=obj(500,'orerig',568,312),r2=obj(501,'orerig',568,352),f=obj(20,'xfurnace',440,304),g=obj(21,'xgrinder',440,344),c1=obj(22,'chest',384,304,{items:{}}),c2=obj(23,'chest',384,344,{items:{}});
    S.wires=[['base','g500'],['base','g501']];W.relayout();
    belt(['70,39'],1);belt(['70,40'],1);belt(['70,44','70,43','70,42'],3);hat('70,41','merge',2);belt(['69,41','68,41','67,41','66,41'],2);hat('65,41','wpass',2);belt(['64,41','63,41','62,41','61,41'],2);hat('60,41','sort',2);S.hat['60,41'].r=[{m:'rest'},{m:'off'},{m:'items',l:['iron']}];
    belt(['60,40'],3);belt(['60,39'],2);belt(['59,39','58,39'],2);hat('57,39','hin',2);belt(['60,42','60,43'],1);belt(['60,44'],2);belt(['59,44','58,44'],2);hat('57,44','hin',2);
    hat('54,39','hout',2);belt(['53,39','52,39','51,39'],2);hat('50,39','hin',2);hat('54,44','hout',2);belt(['53,44','52,44','51,44'],2);hat('50,44','hin',2);
    const nets=[W.rigPatch(r1)?.k,W.rigPatch(r2)?.k],a0=as.map(M.patchLeft);sim(180);const used=as.map((a,i)=>a0[i]-M.patchLeft(a)),out=[nets,Object.keys(c1.items),Object.keys(c2.items),c1.items.ironbar>=5,c2.items.qsand>=5];
    ${view}U.hud();`+`const res=[...out,used.every(n=>n>=10)];window.UNDO=()=>{was[0].forEach((k,i)=>as[i].k=k);for(const [n,x,y,k,d] of was[1])Object.assign(n,{x,y,k,dead:d});};return res`), [['iron', 'quartz'], ['ironbar'], ['qsand'], true, true, true]);
  await sleep(150); await shot('rigs-line'); await ev(`UNDO()`);

  // by hand
  const near = `const n0=W.findOre(700,560,n=>n.k==='iron'&&n.a&&(n.y>480||n.x>560),6);M.P.x=n0.x+8;M.P.y=n0.y+22;S.bag={orerig:1};S.power=20;gm.oxy=D.airMax();gm.panned=true;gm.camX=n0.x-gm.VW/2;gm.camY=n0.y-gm.VH/2;W.relayout();`;
  await base(near + `U.panel('build')`); await sleep(100); await click('[data-place="orerig"]'); await sleep(150); await shot('rig-ghost');
  ok('PC: Build puts the ghost on a good spot beside the patch', await ev(`const W=await import('/js/world.js');return [gm.arrD?.ok,W.rigPatch(gm.NEW)?.k]`), [true, 'iron']);
  await click('[data-mv="1"]'); await ev(`run(30,()=>S.objs.some(o=>o.k==='orerig'))`);
  ok('PC: it is built', await ev(`return [S.objs.some(o=>o.k==='orerig'),S.bag.orerig||0]`), [true, 0]);
  await ev(`U.panel(null);U.openMenu('g'+S.objs.find(o=>o.k==='orerig').id)`); await sleep(120); await shot('rig-menu');
  ok('PC: its menu tells the state and the patch', await ev(`const t=document.querySelector('#ctx').textContent;return [/needs a cable/i.test(t),/Iron ore/.test(t),/Left in the patch/.test(t)]`), [true, true, true]);
  ok('it can be picked up again', await ev(`const o=S.objs.find(o=>o.k==='orerig');U.use('g'+o.id,'take');run(20,()=>!S.objs.includes(o));return [S.objs.some(o=>o.k==='orerig'),S.bag.orerig]`), [false, 1]);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await ev(`gm.touchy=true;U.hud()`); await sleep(200);
  await base(near + `U.panel('build')`); await sleep(100); await tap('[data-place="orerig"]'); await sleep(150); await shot('rig-phone'); await tap('[data-mv="1"]'); await ev(`run(30,()=>S.objs.some(o=>o.k==='orerig'))`);
  ok('phone: tapping places it too', await ev(`return S.objs.some(o=>o.k==='orerig')`));

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
