// Landing pad checks in headless Chromium: placing, moving, picking up, the rocket and rover at the new place, and where you wake up.
// node tests/pad.mjs [screenshot folder]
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
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false;S.map=1001;M.resetActors()`);
  // an empty 3-room base; the shelter is on the left
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>200&&n.y<600&&n.x>150&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // a base with an airlock, the lander gone; the astronaut stands outside, west of it
  const out = `delete S.off.cot;S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.cr=200;S.up.pad=0;delete S.off.pad;S.rocket='gone';S.rkt=0;S.crate=0;S.hold={};S.pad=0;S.go=0;S.buy=null;S.flying=0;gm.RK={s:'idle',t:0};delete S.pos.pad;W.applyPos();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';W.relayout();Object.assign(M.P,{x:260,y:400,suit:4});`;
  const padOn = (x, y) => `S.up.pad=1;S.rocket='pad';S.pos.pad=[${x},${y}];W.applyPos();W.relayout();`;
  const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
  const free = `[232,456]`;

  // placing
  await base(out + `S.bag={pad:1};gm.panned=true;gm.camX=M.P.x-gm.VW/2;gm.camY=M.P.y-gm.VH/2;U.panel('build');U.hud()`);
  await click('[data-place="pad"]');
  ok('a click shows a ghost on a free spot', await ev(`return [gm.arr,gm.NEW&&gm.NEW.k,gm.arrD.ok,S.up.pad,S.bag.pad,gm.NEW.x%8,gm.NEW.y%8]`), [true, 'pad', true, 0, 1, 0, 0]);
  ok('the ghost shows no cable range', await ev(`return (await import('/js/world.js')).plugs(gm.NEW)`), false);
  await sleep(150); await shot('pad-ghost');
  await click('[data-mv="0"]');
  ok('cancel keeps it in the backpack', await ev(`return [gm.arr,gm.NEW,S.bag.pad,S.up.pad]`), [false, null, 1, 0]);
  await ev(`gm.panned=true;gm.camX=M.P.x-gm.VW/2;gm.camY=300;U.panel('build');U.hud()`);
  { const a = await at('[data-place="pad"]'), b = await spot(276, 480); await mouse('mousePressed', a); await mouse('mouseMoved', { x: a.x, y: a.y - 40 }); await mouse('mouseMoved', b); await mouse('mouseMoved', { x: b.x + 1, y: b.y }); await mouse('mouseReleased', b); await sleep(80); }
  ok('dragging it from Build puts the ghost under the pointer', await ev(`return [gm.arr,gm.NEW&&gm.NEW.k,gm.NEW&&Math.abs(gm.NEW.x+44-276)<9&&Math.abs(gm.NEW.y+24-480)<9]`), [true, 'pad', true]);
  await click('[data-mv="1"]');
  ok('the astronaut walks over and builds it, and a rocket is called', await ev(`const at=[gm.arrD,M.P.queue.concat(M.P.cur||[]).length];run(20,()=>S.up.pad);const W=await import('/js/world.js');return [at[1],S.up.pad,S.bag.pad,S.rocket,S.pos.pad.join()===[W.PADZ.x,W.PADZ.y].join()]`), [1, 1, 0, 'order', true]);
  ok('the rocket lands on it', await ev(`run(14);const R=await import('/js/render.js');return S.rocket`), 'pad');
  await look(276, 470); await sleep(200); await shot('pad-built');
  ok('there can be only one', await ev(`S.bag.pad=1;I.startPlace('pad');return [gm.arr,S.bag.pad]`), [false, 1]);

  // where it fits
  ok('it does not fit on rooms, the airlock, the lander or panels', await base(out + `const f=(x,y)=>W.fitsOut({k:'pad',x,y,w:88,h:48});obj(5,'solar',250,470);S.rocket='lander';return [f(360,310),f(264,320),f(80,152),f(232,456),f(232,520),f(328,144)]`), [false, false, false, false, true, true]);
  ok('nothing else fits on the pad: panel, room, belt', await base(out + padOn(232, 456) + `return [W.fitsOut({k:'solar',x:260,y:470,w:25,h:16}),W.fitsOut({k:'solar',x:340,y:150,w:25,h:16}),I.beltOK(W.tileKey(260,470)),I.beltOK(W.tileKey(360,160))]`), [false, true, false, true]);
  ok('it does not close off the airlock', await base(out + `let bad=0;for(let x=200;x<340;x+=8)for(let y=260;y<420;y+=8)if(W.fitsOut({k:'pad',x,y,w:88,h:48})){S.pos.pad=[x,y];S.up.pad=1;W.applyPos();W.relayout();if(!W.reachOK())bad++;S.up.pad=0;W.relayout();}return bad`), 0);

  // moving
  await base(out + padOn(328, 144) + `S.crate='boots';W.relayout();M.P.x=300;M.P.y=190;gm.panned=true;gm.camX=330-gm.VW/2;gm.camY=190-gm.VH/2;U.hud()`);
  { const p = await spot(362, 168); await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); await sleep(80); }
  ok('right-click opens its menu', await ev(`return [gm.menuId,!!document.querySelector('[data-move="pad"]'),document.querySelector('#cstat').textContent.includes('On the pad')]`), ['pad', true, true]);
  await shot('pad-menu');
  await ev(`I.startMove('pad')`);
  { const a = await spot(372, 168), b = await spot(300, 250); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(100); }
  ok('dragging moves everything along: deck, button, crate, rocket', await ev(`const W=await import('/js/world.js'),d=[W.PADZ.x-328,W.PADZ.y-144];return [gm.arrD.ok,d[0]!==0&&d[0]%8===0,d[1]!==0&&d[1]%8===0,W.BTN.x-350-d[0],W.BTN.y-178-d[1],W.CRATE.x-330-d[0],W.rocketRect().x-364-d[0]]`), [true, true, true, 0, 0, 0, 0]);
  await shot('pad-moving');
  await click('[data-mv="0"]');
  ok('cancel puts it back', await ev(`const W=await import('/js/world.js');return [W.PADZ.x,W.PADZ.y]`), [328, 144]);
  ok('confirm keeps it, and a save and reload too', await ev(`const W=await import('/js/world.js');I.startMove('pad');gm.arrD.ox=gm.arrD.oy=0;I.dragItem(232,456);const mid=JSON.parse(JSON.stringify(S)).pos.pad;I.endMove(true);const kept=JSON.stringify(S);W.PADZ.x=0;W.applyPos();return [mid,JSON.parse(kept).pos.pad,W.PADZ.x,W.PADZ.y,W.solidAt(280,470),W.solidAt(380,160)]`), [[328, 144], [232, 456], 232, 456, 1, 0]);
  ok('you can walk to the crate there', await ev(`M.addTask({k:'crate'});run(30,()=>!S.crate);return [S.crate,S.bag.boots,Math.hypot(M.P.x-240,M.P.y-470)<40]`), [0, 1, true]);

  // trading at the new place
  ok('the deck loads crops, the rocket takes you aboard', await base(out + padOn(232, 456) + `const p=(x,y)=>{const t=I.pick(x,y);return t&&[t.k,t.i||'']};return [p(284,430),p(272,478),p(332,140),p(380,130)]`), [['ent', 'ship'], ['pad', ''], null, null]);
  ok('loading, launching and landing all work', await ev(`S.bag={lettuce:2};M.addTask({k:'pad'});run(20,()=>S.pad);const v=S.pad;S.go=1;run(2.5);const up=gm.RK.s,part=gm.smoke.length?Math.abs(gm.smoke[0].x-332)<120:true,why=I.padBusy();run(20);return [v>0,up,part,why!=='',gm.RK.s,S.cr===200+v]`), [true, 'up', true, true, 'idle', true]);
  ok('a launch with you aboard lets you out first', await base(out + padOn(232, 456) + `M.addTask({k:'ent',i:'ship'});S.bag={lettuce:1};run(20,()=>M.P.in);const a=M.P.in,n=S.hold.lettuce;S.go=1;run(3);return [a,n,M.P.in,gm.RK.s]`), ['ship', 1, null, 'up']);
  await look(276, 440); await sleep(150); await shot('pad-launch');
  ok('moving is refused while the rocket is away', await ev(`I.startMove('pad');return gm.arr`), false);
  ok('the rover finds the new place', await base(out + padOn(232, 456) + `S.up.rover=1;S.auto=0;const V2=M.V;Object.assign(V2,{x:300,y:420,path:[],job:null,load:2,cargo:6,wait:0,h:{lettuce:2}});run(30,()=>S.pad);const d=Math.hypot(V2.x-286,V2.y-470);S.up.rover=0;return [S.pad,d<50]`), [6, true]);

  // picking up
  ok('picking up waits for an empty hold and crate', await base(out + padOn(232, 456) + `S.hold={lettuce:1};const a=U.deconWhy('pad');S.hold={};S.crate='boots';const b=U.deconWhy('pad');S.crate=0;U.deconstruct('pad');return [a!=='',b!=='',S.up.pad,S.bag.pad,S.rocket,W.solidAt(280,470)]`), [true, true, 0, 1, 'gone', 0]);
  ok('and it can be built again somewhere else', await ev(`const W=await import('/js/world.js');I.startPlace('pad');gm.arrD.ox=gm.arrD.oy=0;I.dragItem(200,520);I.endMove(true);run(25,()=>S.up.pad);return [S.up.pad,W.PADZ.x,W.PADZ.y,S.rocket]`), [1, 200, 520, 'order']);
  ok('with the lander still there no rocket is called', await base(out + `S.rocket='lander';S.bag={pad:1};I.startPlace('pad');gm.arrD.ox=gm.arrD.oy=0;I.dragItem(232,456);I.endMove(true);run(25,()=>S.up.pad);return [S.up.pad,S.rocket]`), [1, 'lander']);

  // waking up
  const die = more => base(out + more + `W.relayout();S.cr=200;gm.oxy=0;gm.fade=7.9;M.P.x=420;M.P.y=460;for(let i=0;i<20&&gm.started;i++)M.update(.05);const t=document.querySelector('#modal').textContent,r=[M.P.in,W.indoors(M.P.x,M.P.y),M.P.suit],near=(x,y)=>Math.hypot(M.P.x-x,M.P.y-y)<30;`);
  ok('a bed in a base with air comes first, even with a shelter', await die(`S.pos.cot=[372,320];W.applyPos();W.relayout();` + ``).then(() => ev(`const W=await import('/js/world.js');return [M.P.in,W.inRoom(M.P.x,M.P.y),Math.hypot(M.P.x-385,M.P.y-314)<30,document.querySelector('#modal').textContent.includes('own bed')]`)), [null, true, true, true]);
  await sleep(100); await shot('wake-bed');
  const wake = (more, text) => die(more).then(() => ev(`const W=await import('/js/world.js');return [M.P.in,W.inRoom(M.P.x,M.P.y),M.P.suit,document.querySelector('#modal').textContent.includes(${JSON.stringify(text)}),gm.oxy>80]`));
  ok('no bed: the shelter', await wake(`S.off.cot=1;`, 'in the shelter'), ['pod', false, 0, true, true]);
  ok('a bed without air: also the shelter', await wake(`S.air=S.bar=0;`, 'in the shelter'), ['pod', false, 0, true, true]);
  ok('no shelter: the lander', await wake(`S.off.cot=1;S.objs=[];S.rocket='lander';`, 'in the lander'), ['ship', false, 0, true, true]);
  ok('no lander: the rocket on the pad', await wake(`S.off.cot=1;S.objs=[];` + padOn(232, 456), 'in your rocket'), ['ship', false, 0, true, true]);
  await sleep(100); await shot('wake-pad');
  ok('the rocket is away: beside the pad', await wake(`S.off.cot=1;S.objs=[];` + padOn(232, 456) + `gm.RK={s:'away',t:0};`, 'beside the landing pad'), [null, false, 4, true, true]);
  ok('nothing at all: the base floor', await wake(`S.off.cot=1;S.objs=[];`, 'floor of your base'), [null, true, 0, true, true]);
  ok('only a base without air: the bed, with a warning', await wake(`S.objs=[];S.air=S.bar=0;`, 'no air either'), [null, true, 4, true, true]);

  // phone
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(out + padOn(232, 456) + `gm.panned=true;gm.camX=276-gm.VW/2;gm.camY=470-gm.VH/2;M.P.y=440;U.hud()`);
  { const p = await spot(266, 476); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await sleep(600); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(80); }
  ok('phone: press and hold opens the pad menu', await ev(`return gm.menuId`), 'pad');
  await shot('pad-phone');
  await tap('[data-move="pad"]'); await ev(`run(10,()=>gm.arr)`); await sleep(80);
  ok('phone: Move works', await ev(`return [gm.arr,gm.arrD&&gm.arrD.id]`), [true, 'pad']);
  await tap('[data-mv="1"]');
  ok('phone: confirm', await ev(`return gm.arr`), false);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
