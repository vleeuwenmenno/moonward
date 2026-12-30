// Glass corridors and round greenhouses in headless Chromium: research, printing, placing, walking, airlock, growth, planters, removing, saving, pictures, help, phone.
// node tests/glass.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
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
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false;S.map=1001;M.resetActors()`);
  // an empty 3-room base; the shelter is on the left
  const base = more => ev(`const B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>200&&n.y<600&&n.x>150&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // a base with an airlock, the lander gone; the astronaut stands outside, west of it
  const out = `delete S.off.cot;S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.cr=200;S.up.pad=0;delete S.off.pad;S.rocket='gone';S.rkt=0;S.crate=0;S.hold={};S.pad=0;S.go=0;S.buy=null;S.flying=0;delete S.flight;gm.RK={s:'idle',t:0};delete S.pos.pad;W.applyPos();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';W.relayout();Object.assign(M.P,{x:260,y:400,suit:4});`;
  const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
  const R = `const R=await import('/js/rooms.js'),F=await import('/js/floors.js'),UI=await import('/js/rooms-ui.js'),P=M.P;`;
  // open ground everywhere around the base, an airlock on the west side of the first room, and these rooms
  const farm = (rooms, more = '') => base(out + `${R}for(let x=-2;x<4;x++)for(let y=-2;y<4;y++)(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>n.dead=true);S.off.cot=1;S.tech.tube=S.tech.shapes=S.tech.floors=1;delete S.floor;S.objs=S.objs.slice(0,1);S.rooms=${JSON.stringify(rooms)};S.air=S.bar=1;W.relayout();Object.assign(P,{x:24+56*6+28,y:80+56*4+28,suit:0});${more}`);
  const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
  const mid = (x, y) => [24 + 56 * x + 28, 80 + 56 * y + 28];
  const go = (x, y, s = 60) => ev(`const P=M.P;P.queue=[];P.cur=null;P.path=[];let bad=0,out=0;M.addTask({k:'go',x:${x},y:${y}});for(let i=0;i<${s}*30&&(P.cur||P.queue.length);i++){M.update(1/30);gm.oxy=90;if(W.solidAt(P.x,P.y))bad++;if(!W.indoors(P.x,P.y))out++;}return [Math.hypot(P.x-${x},P.y-${y})<14,bad,out]`);

  const PAIRS = [['gtube', 'tube'], ['gbend', 'bend'], ['garc', 'arc'], ['gtee', 'tee'], ['gcross', 'cross'], ['gdome', 'dome']];
  const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };

  // ---- research and printing ----
  await farm([[6, 4]]);
  ok('a glass corridor needs Greenhouse and Tubes', await ev(`const l=[{},{green:1},{tube:1},{green:1,tube:1}],r=l.map(t=>{S.tech=t;return D.known('gtube');});return r`), [false, false, false, true]);
  ok('a round greenhouse needs Greenhouse to print and Round rooms to choose', await ev(`${R}const l=[{},{shapes:1},{green:1},{green:1,shapes:1}];return l.map(t=>{S.tech=t;return [D.known('green'),R.shapesFor('green').includes('gdome')];})`), [[false, false], [false, true], [true, false], [true, true]]);
  ok('ordinary parts keep their projects and shapes', await ev(`${R}S.tech={};const a=['room','tube','green','window'].map(D.known);S.tech={tube:1};a.push(D.known('tube'));S.tech.shapes=1;return [a,R.shapesFor('room'),R.shapesFor('tube')]`), [[true, false, false, false, true], ['room', 'soft', 'half', 'dome'], ['tube', 'bend', 'arc', 'tee', 'cross']]);
  ok('the Field Guide names only the projects that are missing', await ev(`const see=t=>{S.tech=t;U.panel(null);U.panel('help');const q=document.querySelector('#helpq');q.value='glass corridor';q.dispatchEvent(new Event('input'));U.hud();document.querySelector('[data-x="fg:open:rec:gtube"]')?.click();return document.querySelector('#helppage .fghero em')?.textContent;};const r=[see({}),see({green:1}),see({green:1,tube:1})];document.querySelector('#helpq').value='';U.panel(null);return r`), ['Needs Greenhouse and Tubes', 'Needs Tubes', 'Missing']);
  ok('a print gives two pieces', await ev(`S.tech={green:1,tube:1};delete S.off.print;S.up.printer=1;S.power=20;gm.st='base';S.mat={ironbar:3,wafer:5};S.out={};W.relayout();M.craft('gtube',1);for(let i=0;i<400&&S.job;i++){S.power=20;M.sim(.05);}return [S.out,${some('S.mat')},D.maxN('gtube','bag')]`), [{ gtube: 2 }, {}, 8]);
  ok('every item table knows it', await ev(`return [D.ITEMN.gtube,D.PART.gtube,D.TAG.gtube||null,!!D.SPR.gtube,!!D.INFO.gtube,D.SIZE.gtube,D.RGRP.some(g=>g[1].includes('gtube')),D.canPlace('gtube'),D.unreleased('gtube')]`), ['Glass corridor', 'Glass corridor', null, true, true, [56, 56], true, true, false]);

  // ---- the same ground as the plain pieces ----
  ok('every glass piece covers the ground of its plain version, whatever is beside it', await ev(`${R}const bad=[];for(const [a,b] of ${JSON.stringify(PAIRS)})for(let t=0;t<R.KINDS[a].turns;t++)for(let m=0;m<16;m++)for(const n of ['cross','gcross','room']){const at=k=>R.shapeOf([0,0,k,t],i=>m>>i&1?[0,0,n]:null),x=at(a),y=at(b);if(x.g.join()!==y.g.join()||x.c.join()!==y.c.join())bad.push([a,t,m,n]);for(let i=0;i<56;i+=5)for(let j=0;j<56;j+=5)if(R.shapeDepth(x,i,j)!==R.shapeDepth(y,i,j))bad.push([a,t,m,'depth']);}return [bad,${JSON.stringify(PAIRS)}.every(([a,b])=>R.KINDS[a].turns===R.KINDS[b].turns&&R.KINDS[a].sides===R.KINDS[b].sides)]`), [[], true]);

  // ---- placing ----
  await farm([[6, 4]], `S.tech.green=1;S.bag={gtube:8,green:1};`);
  await ev(`I.startPlace('gtube')`); await look(...mid(7, 4)); await ev(`I.dragItem(...${JSON.stringify(mid(7, 4))})`);
  ok('the ghost has five shapes and starts turned to the base', await ev(`return [gm.NEW.shape,gm.NEW.turn,gm.arrD.ok,document.querySelectorAll('#ctx [data-shape]').length]`), ['gtube', 0, true, 5]);
  await sleep(150); await shot('glass-ghost'); await key('r'); ok('R turns it away from the room', await ev(`return [gm.NEW.turn,gm.arrD.ok]`), [1, false]);
  await sleep(150); await shot('glass-ghost-bad'); await key('r'); await click('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>1)`);
  ok('it is built from one piece', await ev(`return [S.rooms,S.bag.gtube]`), [[[6, 4], [7, 4, 'gtube']], 7]);
  await ev(`I.startPlace('gtube')`); await look(...mid(8, 4)); await ev(`I.dragItem(...${JSON.stringify(mid(8, 4))})`); await key('s'); ok('S goes to the corner', await ev(`return [gm.NEW.shape,gm.arrD.ok]`), ['gbend', true]);
  await click('[data-shape="gcross"]'); await click('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>2)`);
  await ev(`I.startPlace('green')`); await look(...mid(9, 4)); await ev(`I.dragItem(...${JSON.stringify(mid(9, 4))})`); await click('[data-shape="gdome"]'); await sleep(150); await shot('glass-ghost-round'); await click('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>3)`);
  ok('a round greenhouse comes from a Greenhouse room', await ev(`return [S.rooms.slice(2),S.bag.green]`), [[[8, 4, 'gcross'], [9, 4, 'gdome']], 0]);

  // ---- walking, air and airlocks ----
  const all = [[6, 4], [7, 4, 'gtube'], [8, 4, 'garc', 1], [8, 5, 'gtee', 3], [9, 5, 'gdome'], [8, 6, 'tube', 1], [8, 7, 'gbend', 3], [9, 7, 'gcross'], [10, 7, 'green'], [9, 8, 'dome']];
  await farm(all);
  for (const [x, y] of [[9, 5], [8, 7], [9, 8], [10, 7], [6, 4]]) ok(`you walk to ${x},${y} without leaving the base or touching a wall`, await go(...mid(x, y)), [true, 0, 0]);
  for (const [name, l, x, y] of [['the closed end of a glass corridor', [9, 7, 'N'], 9, 7], ['its side', [7, 4, 'N'], 7, 4], ['a round greenhouse', [9, 5, 'E'], 9, 5]])
    ok(`an airlock on ${name}: out and in again`, await (async () => {
      await farm(all, `S.lockOff=1;W.relayout();const fit=W.fitsLock(${JSON.stringify(l)});S.lock=${JSON.stringify(l)};S.lockOff=0;W.relayout();P.x=${mid(x, y)[0]};P.y=${mid(x, y)[1]};window.__fit=fit;`);
      const walk = await ev(`const P=M.P,k=gm.LK,go=(x,y)=>{P.queue=[];P.cur=null;P.path=[];M.addTask({k:'go',x,y});for(let i=0;i<1800&&(P.cur||P.queue.length||P.lock);i++){S.power=20;S.air=S.bar=1;M.update(1/30);gm.oxy=90;}return Math.hypot(P.x-x,P.y-y)<20;};const a=go(k.ex+k.dx*60,k.ey+k.dy*60),s=P.suit,b=go(${mid(x, y)});return [window.__fit,a,s,b,P.suit]`);
      await look(...mid(x, y)); await sleep(150); await shot('glass-lock-' + l.join('')); return walk;
    })(), [true, true, 4, true, 0]);
  await farm(all); ok('none on the outside of a round glass bend', await ev(`S.lockOff=1;return [W.fitsLock([8,4,'N']),W.fitsLock([8,4,'E'])]`), [false, false]);
  ok('windows hang on glass walls, and a belt runs through', await ev(`S.lockOff=0;let n=0;const y=Math.floor((80+56*4+28)/8);S.bag={belt:9};for(let x=Math.floor((24+56*7)/8);x<Math.floor((24+56*8)/8);x++)if(I.beltOK(x+','+y))n++;return [W.outer([7,4,'N']),W.outer([9,5,'E']),W.wallRect('window',[7,4,'N']).y-80-56*4,n]`), [true, true, 8, 7]);

  // ---- growing: the middle of the bed decides ----
  const rate = `const p=S.plots[0],r=W.ITEMS.p0,grow=(x,y,t,turn)=>{W.setTurn(r,turn||0);r.x=x-r.w/2;r.y=y-r.h/2;Object.assign(p,{c:'lettuce',g:0,m:1,h:1,l:1});S.air=S.bar=1;S.power=20;S.t=t;M.sim(1);return p.g;},m=(a,b)=>[24+56*a+28,80+56*b+28];delete S.off.p0;W.relayout();const base=grow(...m(6,4),60),dark=grow(...m(6,4),D.DAY+180);`;
  await farm([...all, [7, 3], [6, 3, 'soft']]);
  ok('beds grow 50% faster by day in every glass part and the square greenhouse, not in plain rooms or tubes, and not at night', await ev(`${rate}return S.rooms.map(([x,y,k])=>[k||'room',Math.round(grow(...m(x,y),60)/base*100),Math.round(grow(...m(x,y),D.DAY+180)/dark*100)])`),
    [['room', 100, 100], ['gtube', 150, 100], ['garc', 150, 100], ['gtee', 150, 100], ['gdome', 150, 100], ['tube', 100, 100], ['gbend', 150, 100], ['gcross', 150, 100], ['green', 150, 100], ['dome', 100, 100], ['room', 100, 100], ['soft', 100, 100]]);
  ok('on the edge the middle counts, for flat and turned beds', await ev(`${rate}const e=24+56*7,y=80+56*4+28;return [0,1].flatMap(t=>[grow(e,y,60,t)/base>1.4,grow(e-1,y,60,t)/base>1.4])`), [true, false, true, false]);
  ok('any point can be asked, also without a room', await ev(`return [D.greenAt(24+56*7+28,80+56*4+28),D.greenAt(24+56*6+28,80+56*4+28),D.greenAt(0,0)]`), [true, false, false]);
  await farm([[6, 4], [7, 4, 'gtube'], [8, 4, 'gdome']], `delete S.off.cot;W.ITEMS.cot.x=24+56*8+20;W.ITEMS.cot.y=80+56*4+26;`);
  ok('a bed fits in a glass corridor with a path beside it, and in a round greenhouse', await ev(`S.off.p0=0;delete S.off.p0;W.relayout();const r=W.ITEMS.p0,at=(x,y,t)=>{W.setTurn(r,t);r.x=x;r.y=y;return W.fits('p0');},X=24+56*7,Y=80+56*4;return [at(X+16,Y+16,0),at(X+16,Y+16,1)]`), [true, false]);
  ok('in a round one too', await ev(`S.off.cot=1;W.relayout();const r=W.ITEMS.p0,X=24+56*8,Y=80+56*4;const out=[0,1].map(t=>{W.setTurn(r,t);r.x=X+28-r.w/2;r.y=Y+12;return W.fits('p0');});W.applyPos();return out`), [true, true]);

  // ---- planters: the same rules as for a bed, each at its own pace ----
  const PL = [['slim', 24, 8], ['slim', 8, 24], ['pot', 8, 8]], planter = (id, k, x, y, w, h, crop = {}) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
  // growth in one second of a crop whose middle is at x, y, against a bed in a plain room: 100 is the same
  const pace = `const p=S.plots[0],r=W.ITEMS.p0,crop={c:'lettuce',g:0,m:1,h:1,l:1},tick=(q,t)=>{S.air=S.bar=1;S.power=20;S.t=t;S.objs.forEach(o=>o.plot&&(o.plot.c=null));Object.assign(q,crop);M.sim(1);return q.g;},m=(a,b)=>[24+56*a+28,80+56*b+28],bed={};delete S.off.p0;W.relayout();[r.x,r.y]=[m(6,4)[0]-12,m(6,4)[1]-8];for(const t of [60,D.DAY+180])bed[t]=tick(p,t);p.c=null;S.off.p0=1;
    const o={id:77,k:'pot',big:0,e:0,dust:0,plot:{c:null,g:0,m:0}};S.objs.push(o);const grow=(k,w,h,x,y,t)=>{Object.assign(o,{k,w,h,x:x-w/2,y:y-h/2});return Math.round(tick(o.plot,t)/bed[t]*100);};`;
  await farm([...all, [7, 3], [6, 3, 'soft']]);
  ok('planters and pots grow 50% faster by day in every glass part and the square greenhouse, and only there', await ev(`${pace}return S.rooms.map(([x,y,k])=>[k||'room',...${JSON.stringify(PL)}.map(([k,w,h])=>grow(k,w,h,...m(x,y),60))])`),
    [['room', 0], ['gtube', 1], ['garc', 1], ['gtee', 1], ['gdome', 1], ['tube', 0], ['gbend', 1], ['gcross', 1], ['green', 1], ['dome', 0], ['room', 0], ['soft', 0]].map(([k, g]) => [k, ...(g ? [100, 100, 75] : [67, 67, 50])]));
  ok('at night glass gives them nothing extra', await ev(`${pace}return [...new Set(S.rooms.flatMap(([x,y])=>${JSON.stringify(PL)}.map(([k,w,h])=>k+' '+grow(k,w,h,...m(x,y),D.DAY+180))))]`), ['slim 67', 'pot 50']);
  ok('on a seam the middle of the planter counts, from the side and from above', await ev(`${pace}const X=24+56*7,Y=80+56*4+28,E=80+56*6,H=24+56*8+28;return ${JSON.stringify(PL)}.map(([k,w,h])=>[grow(k,w,h,X,Y,60),grow(k,w,h,X-1,Y,60),grow(k,w,h,H,E-1,60),grow(k,w,h,H,E,60),grow(k,w,h,X,Y,D.DAY+180),grow(k,w,h,X-1,Y,D.DAY+180)])`), [[100, 67, 100, 67, 67, 67], [100, 67, 100, 67, 67, 67], [75, 50, 75, 50, 50, 50]]);

  // a corridor and a round greenhouse with planters, built, used and walked through as a player does
  const press = async id => { const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`); await look(x, y); const p = await spot(x, y); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`); };
  const GX = 24 + 56 * 7, GY = 80 + 56 * 4, two = [[6, 4], [7, 4, 'gtube'], [8, 4, 'gdome'], [9, 4]];
  await farm(two, `delete S.off.wtank;S.pos.wtank=[${GX - 40},${GY + 12}];W.applyPos();S.tankw={wtank:12};S.seed='lettuce';S.bag={slim:1,pot:1};W.relayout();`);
  for (const [k, x, y] of [['slim', GX + 28, GY + 20], ['pot', GX + 84, GY + 20]]) { await ev(`Object.assign(M.P,{x:${x},y:${GY + 28},path:[],queue:[],cur:null})`); await ev(`I.startPlace('${k}')`); await look(x, y); await ev(`I.dragItem(${x},${y});U.placeCtx('new')`); await click('[data-mv="1"]'); await ev(`run(20,()=>!M.P.cur&&!M.P.queue.length)`); }
  ok('Build puts a slim planter in a glass corridor and a pot in a round greenhouse', await ev(`return S.objs.filter(o=>o.plot).map(o=>[o.k,gm.KM.get(Math.floor((o.x+o.w/2-24)/56)+','+Math.floor((o.y+o.h/2-80)/56)),D.inGreen('g'+o.id)])`), [['slim', 'gtube', true], ['pot', 'gdome', true]]);
  for (const [k, slow] of [['slim', 1.5], ['pot', 2]]) {
    const id = await ev(`return 'g'+S.objs.find(o=>o.k==='${k}').id`), see = () => ev(`const p=W.obj('${id}').plot;return [p.c,p.m>0]`), r = []; await ev(`S.bag={};W.obj('${id}').plot.c=null`);
    await press(id); r.push(await see()); await press(id); r.push(await see());
    const t = await ev(`const p=W.obj('${id}').plot;p.g=0;let n=0;for(;p.g<1&&n<4000;n++){S.power=20;S.air=S.bar=1;S.t=60;p.m=1;M.sim(.25);}return n/4/D.CROPS.lettuce.time`); await press(id); r.push([...await see(), await ev(`return S.bag.lettuce`)]);
    ok(`mouse: plant, water and harvest in the ${k}, ready ${slow} / 1.5 times as fast as a bed in a plain room`, [r, Math.abs(t - slow / 1.5) < .02], [[['lettuce', false], ['lettuce', true], [null, false, 1]], true]);
  }
  const full = Array.from({ length: 14 }, (_, i) => planter(100 + i, 'pot', GX + i % 7 * 8, GY + 16 + (i > 6 ? 16 : 0), 8, 8, { c: 'lettuce', g: .2, m: 1 })).join('');
  await farm(two, `S.off.p0=1;const bad=[];for(let i=0;i<14;i++)if(!W.fitsOut({k:'pot',x:${GX}+i%7*8,y:${GY + 16}+(i>6?16:0),w:8,h:8}))bad.push(i);window.__bad=bad;${full}`);
  ok('fourteen pots line a glass corridor', await ev(`return [window.__bad,S.objs.filter(o=>o.plot).every(o=>D.inGreen('g'+o.id))]`), [[], true]);
  ok('and you still walk through it, both ways', [await go(...mid(9, 4)), await go(...mid(6, 4))], [[true, 0, 0], [true, 0, 0]]);
  ok('a planter that would shut off another one is refused, beside the wall it is fine', await ev(`S.objs=S.objs.filter(o=>!o.plot);${planter(90, 'pot', GX + 80, GY + 24, 8, 8)}const at=(x,y,w,h)=>W.fitsOut({k:'slim',x:${GX}+x,y:${GY}+y,w,h});return [at(24,16,8,24),at(16,16,24,8),at(16,32,24,8)]`), [false, true, true]);
  ok('without glass or planters getting in the way of cables: neither takes one', await ev(`return [W.plugs({k:'gtube',x:0,y:0,w:56,h:56}),W.plugs(W.obj('g90')),W.plugs({k:'solar',x:0,y:0,w:25,h:16})]`), [false, false, true]);

  await farm(two, `S.off.p0=1;${planter(90, 'slim', GX + 16, GY + 16, 24, 8, { c: 'potato', g: .4, m: .7, h: .9, l: 0 })}${planter(91, 'slim', GX - 4, GY + 16, 8, 24, { c: 'lettuce', g: .3, m: 1 })}${planter(92, 'pot', GX + 80, GY + 20, 8, 8, { c: 'strawberry', g: .2, m: 1 })}${planter(93, 'pot', GX - 8, GY + 8, 8, 8)}`);
  ok('a save keeps glass, planters, crops and which of them grow faster, twice over', await ev(`const see=()=>JSON.stringify([gm.S.rooms,gm.S.objs.filter(o=>o.plot),[90,91,92,93].map(i=>D.inGreen('g'+i))]),a=see(),n=V.merge(JSON.parse(JSON.stringify(V.merge(JSON.parse(JSON.stringify(S))))));gm.S=n;M.resetActors();return [see()===a,[90,91,92,93].map(i=>D.inGreen('g'+i)),n.fixes.length]`), [true, [true, true, true, false], 0]);
  ok('away by day the greenhouse bonus counts too, at night it does not', await ev(`const o=W.obj('g92').plot,go=(k,t,s)=>{gm.S.rooms[2][2]=k;W.relayout();Object.assign(o,{c:'strawberry',g:0,m:1,h:1});gm.S.t=t;gm.S.power=20;gm.S.air=gm.S.bar=1;M.catchUp(s);return o.g;};const r=[60,D.DAY+180].map(t=>Math.round(go('gdome',t,20)/go('dome',t,20)*100));gm.S.rooms[2][2]='gdome';W.relayout();return r`), [150, 100]);

  // ---- picking up ----
  await farm([[6, 4], [7, 4, 'gtube'], [8, 4, 'gdome']]);
  ok('names, and a piece that holds the base together stays', await ev(`${R}return [S.rooms.map(R.roomName),U.nameOf('room:7,4'),U.deconWhy('room:7,4')]`), [['Base room', 'Straight glass corridor', 'Round greenhouse'], 'glass corridor', 'That would split the base']);
  ok('you get back a Greenhouse room and a Glass corridor', await ev(`S.bag={};U.deconstruct('room:8,4');const a=${some('S.bag')};S.bag={};U.deconstruct('room:7,4');return [a,${some('S.bag')},S.rooms.length]`), [{ green: 1 }, { gtube: 1 }, 1]);
  await farm([[6, 4], [7, 4, 'gtube']], `S.pos.p0=[24+56*7+16,80+56*4+16];delete S.off.p0;W.applyPos();W.relayout();`);
  ok('not while a bed stands in it', await ev(`return U.deconWhy('room:7,4')`), 'Empty this room first');

  // ---- saving ----
  await farm(all, `S.rooms[4].push(0,'moss');S.pos.p0=[24+56*9+16,80+56*5+20];delete S.off.p0;S.bag={gtube:3};S.plots[0]={...S.plots[0],c:'lettuce',g:.3,m:1};W.applyPos();W.relayout();`);
  ok('a save keeps shapes, turns, floors, beds and loose pieces, twice over', await ev(`const n=V.merge(JSON.parse(JSON.stringify(V.merge(JSON.parse(JSON.stringify(S))))));const a=[JSON.stringify(n.rooms)===JSON.stringify(S.rooms),n.bag.gtube,n.pos.p0];gm.S=n;M.resetActors();return [...a,D.inGreen(0),gm.KM.get('9,5')]`), [true, 3, [544, 380], true, 'gdome']);
  ok('older farms load as they were, and a lost turn is put right', await ev(`return V.merge({...JSON.parse(JSON.stringify(gm.S)),rooms:[[6,4],[7,4,'green'],[8,4,'tube',0,'oak'],[7,3,'gtube',7,'lava'],[9,4,'gdome',2]]}).rooms`), [[6, 4], [7, 4, 'green'], [8, 4, 'tube', 0, 'oak'], [7, 3, 'gtube', 1], [9, 4, 'gdome']]);

  // ---- pictures ----
  ok('glass pieces look different from the plain ones, in the menu and in the base', await ev(`${R}const A=await import('/js/base-art.js');return ${JSON.stringify(PAIRS)}.filter(([a,b])=>A.shapePic(a)===A.shapePic(b)).length`), 0);
  ok('the floor can be changed, and the foot of the wall stays green', await ev(`${R}S.rooms=[[6,4],[7,4,'gtube',0,'steel'],[8,4,'gdome',0,'stars']];W.relayout();const px=(x,y)=>[...W.baseC.getContext('2d').getImageData(x-gm.BQ.x,y-gm.BQ.y,1,1).data],Y=80+56*4,a=px(24+56*7+28,Y+13),b=px(24+56*8+28,Y+5);return [F.floorOf([0,0,'gtube']),F.floorOf([0,0,'gdome']),F.floorOf(S.rooms[1]),a[1]>a[0]&&a[1]>a[2],b[1]>b[0]&&b[1]>b[2],D.greenAt(24+56*7+28,Y+28)]`), ['garden', 'garden', 'steel', true, true, true]);
  const show = [[5, 7, 'gdome'], [6, 7, 'gtube'], [7, 7, 'gcross'], [7, 6, 'garc'], [8, 6, 'gtube'], [9, 6, 'gdome', 0, 'moss'], [8, 7, 'green'], [9, 7], [7, 8, 'gtee', 2], [6, 8, 'gbend', 0], [8, 8, 'tube'], [9, 8, 'dome'], [10, 7, 'gtube', 0, 'oak']].map(([x, y, ...r]) => [x, y + 3, ...r]);
  await farm(show, `S.lock=[5,10,'W'];S.lockOff=0;S.up.beds=8;S.t=100;const put=(i,x,y,o)=>{delete S.off['p'+i];S.pos['p'+i]=[x,y];S.plots[i]={c:null,g:0,m:0,h:1,...o};};put(0,24+56*5+16,80+56*10+16,{c:'lettuce',g:1,m:1});put(1,24+56*6+16,80+56*10+16,{c:'potato',g:.7,m:1});put(2,24+56*8+16,80+56*9+16,{c:'strawberry',g:1,m:1});W.applyPos();W.relayout();P.x=24+56*7+28;P.y=80+56*10+30;`);
  await look(...mid(8, 10)); await sleep(300); await shot('glass-day'); await look(...mid(7, 9)); await zoom(3); await sleep(300); await shot('glass-close'); await zoom(2); await look(...mid(8, 10));
  await ev(`S.t=D.DAY+240;S.power=S.core=20`); await sleep(300); await shot('glass-night');
  await ev(`gm.paused=true;S.t=100;S.power=0;gm.lampsOff=true`); await sleep(100); await ev(`(await import('/js/render.js')).draw()`); await shot('glass-dark');
  ok('without power daylight still comes in through glass', await ev(`const a=(c,x,y)=>c.getContext('2d').getImageData(24+56*x+28-gm.BQ.x,80+56*y+28-gm.BQ.y,1,1).data[3];return [[6,10],[5,10],[9,10],[8,11]].map(([x,y])=>[a(gm.darkLit,x,y)>0,a(gm.darkWin,x,y)>0])`), [[true, false], [true, false], [false, true], [false, true]]);
  await ev(`gm.paused=false;gm.lampsOff=false;S.power=20`);

  const mix = [[5, 10], [6, 10, 'gtube'], [7, 10, 'gdome'], [8, 10, 'gtube'], [9, 10, 'green']], MX = 24 + 56 * 5, MY = 80 + 56 * 10, C = ['lettuce', 'strawberry', 'potato'];
  const row = [...Array.from({ length: 14 }, (_, i) => planter(200 + i, 'pot', MX + 56 + i % 7 * 8, MY + 16 + (i > 6 ? 16 : 0), 8, 8, { c: C[i % 2], g: i % 4 / 3, m: i % 3 ? 1 : 0, h: i === 9 ? .5 : 1 })), planter(220, 'slim', MX + 128, MY + 12, 24, 8, { c: 'potato', g: 1, m: 1 }), planter(221, 'pot', MX + 136, MY + 36, 8, 8, { c: 'lettuce', g: .8, m: 0 }), planter(222, 'slim', MX + 176, MY + 16, 24, 8, { c: 'strawberry', g: .8, m: 0 }), planter(223, 'slim', MX + 240, MY + 12, 8, 24, { c: 'strawberry', g: 1, m: 1 }), planter(224, 'pot', MX + 256, MY + 36, 8, 8, { c: 'lettuce', g: .5, m: 0 })].join('');
  const scene = `S.lock=[5,10,'W'];S.lockOff=0;S.t=100;${row}W.relayout();P.x=${MX + 40};P.y=${MY + 30};`;
  await farm(mix, scene); await zoom(3); await look(MX + 140, MY + 20); await sleep(300); await shot('glass-planters-day'); await ev(`S.t=D.DAY+240;S.power=S.core=20`); await sleep(300); await shot('glass-planters-night'); await zoom(2);

  // ---- help ----
  ok('the lesson appears when it can be used, for a mouse and a finger', await ev(`const G=await import('/js/guide.js'),l=G.LES.find(l=>l[0]==='glass'),r=[];S.tech={};r.push(!!l[5]());S.tech={green:1};r.push(!!l[5]());S.tech={green:1,tube:1};r.push(!!l[5]());for(const v of [false,true]){gm.touchy=v;const t=G.how(l[4]);r.push(t.includes(v?'↻ turns':'press S')&&!/[{}|]/.test(t));}gm.touchy=false;return r`), [false, false, true, true, true]);
  // the rows of the list itself: the text above it repeats what was typed, so that proves nothing
  const guideRows = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8))`);
  await ev(`U.panel('help')`);
  for (const [q, ids] of [['round greenhouse', ['les:glass', 'rec:green', 'tech:green', 'tech:shapes', 'how:Rooms, tubes and floors', 'how:How crops grow']], ['glass corridor', ['les:glass', 'rec:gtube', 'tech:green', 'tech:tube', 'how:Rooms, tubes and floors', 'how:How crops grow']]]) {
    const l = await guideRows(q); ok(`the Field Guide finds "${q}": the lesson first, with its recipe, research and explanation`, [l[0], ids.filter(i => !l.includes(i))], ['les:glass', []]);
  }
  ok('their lesson links to the glass corridor, the greenhouse and the garden bed', await ev(`(await import('/js/field-guide.js')).guideCmd('open:les:glass');const l=[...document.querySelectorAll('#helppage [data-x^="fg:go:"]')].map(b=>b.dataset.x.slice(6));document.querySelector('#helpq').value='';U.panel(null);return ['rec:gtube','rec:green','rec:beds','rec:cot'].map(i=>l.includes(i))`), [true, true, true, false]);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await farm([[6, 8], [7, 8, 'gtube']], `gm.touchy=true;S.tech.green=1;S.lock=[6,8,'W'];W.relayout();S.t=100;P.x=24+56*7+20;P.y=80+56*8+28;S.bag={gtube:2,green:1};`); await sleep(300);
  await ev(`I.startPlace('gtube');I.dragItem(...${JSON.stringify(mid(8, 8))})`); await look(...mid(8, 8)); await ev(`U.placeCtx('new')`); await tap('[data-shape="gtee"]'); const t0 = await ev(`return gm.NEW.turn`); await tap('[data-mv="turn"]');
  ok('on a phone the shape and the turn are buttons that fit', await ev(`return [gm.NEW.shape,(gm.NEW.turn-${t0}+4)%4,[...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44;})]`), ['gtee', 1, true]);
  await sleep(200); await shot('glass-phone-ghost'); await tap('[data-mv="turn"]'); await tap('[data-mv="turn"]'); await tap('[data-mv="turn"]'); await tap('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>2)`); ok('and it is built', await ev(`return S.rooms.at(-1)[2]`), 'gtee');
  await ev(`I.startPlace('green');I.dragItem(...${JSON.stringify(mid(8, 9))})`); await look(...mid(8, 9)); await ev(`U.placeCtx('new')`); await tap('[data-shape="gdome"]'); await sleep(200); await shot('glass-phone-round');
  if (await ev(`return gm.arrD.ok`)) { await tap('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>3)`); }
  ok('a round greenhouse with a finger', await ev(`return S.rooms.at(-1)[2]`), 'gdome');
  await ev(`U.panel('build');U.hud()`); await sleep(150); await shot('glass-phone-build'); await ev(`U.panel(null)`);
  await farm(mix, `gm.touchy=true;${scene}`); await zoom(1.8); await look(MX + 84, MY + 10); await sleep(300); await shot('glass-phone-planters');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
