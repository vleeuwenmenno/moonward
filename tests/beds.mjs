// Garden beds in both directions, in headless Chromium: the smallest base, turning, refusing, saving, crops, light, water, phone.
// node tests/beds.mjs [screenshot folder]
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
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const bed = i => ev(`const r=W.ITEMS['p${i}'];return [r.x,r.y,r.w,r.h]`);
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// the whole life of a crop: plant, water, let it grow, harvest
const crop = async (i, finger) => {
  const r = [], see = () => ev(`const p=S.plots[${i}];return [p.c,p.m>0,S.bag.lettuce||0]`);
  await press('p' + i, finger); r.push(await see());
  await press('p' + i, finger); r.push(await see());
  await ev(`const p=S.plots[${i}];for(let n=0;n<400&&p.g<1;n++){S.power=20;S.air=S.bar=1;S.t=60;p.m=1;M.sim(1);}`);
  await press('p' + i, finger); r.push(await see());
  return r;
};
const LIFE = [['lettuce', false, 0], ['lettuce', true, 0], [null, false, 1]];
// out through the airlock and back in
const trip = () => ev(`const P=M.P,k=gm.LK,home=W.inCell(),go=(x,y)=>{P.queue=[];P.cur=null;P.path=[];M.addTask({k:'go',x,y});for(let i=0;i<1800&&(P.cur||P.queue.length||P.lock);i++){S.power=20;M.update(1/30);gm.oxy=90;}return Math.hypot(P.x-x,P.y-y)<20;};return [go(k.ex+k.dx*50,k.ey+k.dy*50),W.indoors(P.x,P.y),go(...home),W.indoors(P.x,P.y)]`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the first bed in the smallest base ----
  for (const [z, size] of [['E', [16, 24]], ['W', [16, 24]], ['N', [24, 16]], ['S', [24, 16]]]) {
    await farm([[6, 4]], [6, 4, z], `S.bag={bed:1,wtank:1}`);
    await ev(`I.startPlace('bed')`);
    ok(`airlock ${z}: the first bed finds a place in one empty room`, await ev(`return [gm.arr,gm.arrD?.ok,S.off.p0||0,W.ITEMS.p0.w,W.ITEMS.p0.h]`), [true, true, 0, ...size]);
    if (!await ev(`return gm.arr`)) continue;
    await click('[data-mv="1"]'); await ev(`I.startPlace('wtank')`);
    ok(`airlock ${z}: and the water tank fits beside it`, await ev(`return [gm.arr,gm.arrD?.ok]`), [true, true]);
    await click('[data-mv="1"]'); await ev(`S.tankw.wtank=12`);
    ok(`airlock ${z}: plant, water and harvest`, await crop(0), LIFE);
    ok(`airlock ${z}: out and in again`, await trip(), [true, false, true, true]);
    await shot('bed-lock-' + z);
    await farm([[6, 4]], [6, 4, z], `S.bag={bed:1,wtank:1}`);
    await ev(`I.startPlace('wtank');I.endMove(true);I.startPlace('bed')`);
    ok(`airlock ${z}: also with the tank first`, await ev(`return [gm.arr,gm.arrD?.ok,W.crowded('p0')]`), [true, true, false]);
  }

  // ---- turning ----
  await farm([[6, 4], [7, 4], [8, 4]], [6, 4, 'W'], `S.bag={bed:2,wtank:1}`); await look(X0 + 84, Y0 + 28);
  await ev(`I.startPlace('bed')`); const flat = await bed(0);
  ok('with room enough a new bed lies as it always did', flat.slice(2), [24, 16]);
  await ev(`I.dragItem(${X0 + 84},${Y0 + 28})`); const mid0 = await bed(0);
  ok('the line at the top says how to turn it', await ev(`return document.querySelector('#goal').textContent.includes('R turns it')`));
  await key('r'); ok('R turns a new bed around its middle', await bed(0), [mid0[0] + 4, mid0[1] - 4, 16, 24]);
  await click('[data-mv="turn"]'); ok('the button turns it back to the same spot', await bed(0), mid0);
  await key('R'); await key('Enter');
  ok('and it is set up turned', await ev(`return [gm.arr,S.pos.p0,S.bag.bed]`), [false, [mid0[0] + 4, mid0[1] - 4, 1], 1]);
  await ev(`I.startPlace('bed')`); const auto = await bed(1); await key('r'); await click('[data-mv="0"]');
  ok('✕ gives a new bed back, whichever way it was turned', await ev(`return [gm.arr,S.bag.bed,S.off.p1,S.plots.length]`), [false, 1, 1, 12]);
  ok('and the next time it comes out the same', await ev(`I.startPlace('bed');const r=W.ITEMS.p1,a=[r.x,r.y,r.w,r.h];I.endMove(false);return a`), auto);

  // a bed with a crop
  const planted = `Object.assign(S.plots[0],{c:'potato',g:.4,m:.7,h:.8,l:0,d:0,dry:3,dark:2,w:0});const was=JSON.stringify(S.plots);`;
  await ev(`${planted}window.__was=was;gm.paused=true;U.openMenu('p0');I.startMove('p0');`); // paused before the first frame: a running game waters and wears the crop between two calls
  const old = await bed(0); await click('[data-mv="turn"]'); await click('[data-mv="1"]');
  ok('a planted bed turns with its crop, water, health and switches', await ev(`return [S.pos.p0.length,W.ITEMS.p0.w,JSON.stringify(S.plots)===window.__was]`), [2, 24, true]);
  await ev(`I.startMove('p0')`); await click('[data-mv="turn"]'); await ev(`I.dragItem(${X0 + 140},${Y0 + 30})`); await click('[data-mv="0"]');
  ok('✕ puts it back exactly', [await bed(0), await ev(`return [S.pos.p0,JSON.stringify(S.plots)===window.__was]`)], [mid0, [mid0.slice(0, 2), true]]);
  await ev(`gm.paused=false`);

  // where it does not fit
  await farm([[6, 4]], [6, 4, 'E'], `S.bag={bed:1};I.startPlace('bed')`); const tall = await bed(0);
  await look(X0 + 28, Y0 + 28); await key('r');
  ok('turned the wrong way it is red', await ev(`return gm.arrD.ok`), false); await shot('bed-no-room');
  await click('[data-mv="1"]'); ok('and ✓ does not accept it', await ev(`return [gm.arr,W.ITEMS.p0.w]`), [true, 24]);
  await key('r'); ok('back again it is fine', [await bed(0), await ev(`return gm.arrD.ok`)], [tall, true]);
  await click('[data-mv="1"]');
  await ev(`I.startMove('p0')`); await key('r'); await click('[data-mv="0"]'); ok('✕ after a turn that does not fit', [await bed(0), await ev(`return S.pos.p0`)], [tall, [...tall.slice(0, 2), 1]]);
  ok('the same for a bed against another thing, a belt and a wall', await ev(`const r=W.ITEMS.p0;S.off={...S.off};const at=(x,y,t)=>{W.setTurn(r,t);r.x=${X0}+x;r.y=${Y0}+y;return W.fits('p0');};const a=[at(8,8,1),at(8,24,1),at(8,28,1),at(4,8,1)];S.objs=[{id:9,k:'chest',x:${X0 + 8},y:${Y0 + 32},w:14,h:12,items:{}}];W.relayout();a.push(at(8,8,1),at(8,8,0));S.objs=[];S.belts={[W.tileKey(${X0 + 12},${Y0 + 28})]:0};a.push(at(8,8,1));S.belts={};W.applyPos();W.relayout();return a`), [true, true, false, false, true, false, false].map((v, i) => i === 3 ? false : v));
  ok('a turned bed that would shut the way through a tube is refused, a flat one leaves a path', await ev(`S.rooms=[[6,4],[7,4,'tube'],[8,4]];S.lock=[6,4,'W'];S.lockOff=0;W.relayout();const r=W.ITEMS.p0,at=t=>{W.setTurn(r,t);r.x=${X0 + 56 + 16};r.y=${Y0 + 16};return W.fits('p0');};delete S.off.cot;W.ITEMS.cot.x=${X0 + 112 + 16};W.ITEMS.cot.y=${Y0 + 16};const a=[at(0),at(1)];S.off.cot=1;W.applyPos();W.relayout();return a`), [true, false]);
  ok('only a bed turns: a move of the tank has no such button', await (async () => { await farm([[6, 4], [7, 4]], [6, 4, 'W'], `S.bag={wtank:1};I.startPlace('wtank')`); await key('r'); return ev(`const r=[!!document.querySelector('[data-mv="turn"]'),W.ITEMS.wtank.w,W.ITEMS.wtank.h];I.endMove(false);return r`); })(), [false, 14, 16]);
  // R while the mouse button is still down, and the dev window that places several
  await farm([[6, 4], [7, 4]], [6, 4, 'W'], `S.bag={bed:1};I.startPlace('bed')`); await look(X0 + 56, Y0 + 28);
  { const b = await bed(0), p = await spot(b[0] + 12, b[1] + 8), q = await spot(X0 + 60, Y0 + 28); await mouse('mousePressed', p); await mouse('mouseMoved', q); await key('r'); await mouse('mouseMoved', { x: q.x + 1, y: q.y }); const held = await bed(0); await mouse('mouseReleased', q);
    ok('R turns a bed that is being dragged, and it stays under the mouse', [held, await ev(`return gm.arrD.ok`)], [[X0 + 52, Y0 + 16, 16, 24], true]); await click('[data-mv="0"]'); }
  ok('the dev window places several beds, turned ones too', await ev(`const V2=await import('/js/dev.js');S.bag={bed:1};I.placeAt('bed',${X0 + 30},${Y0 + 28});const one=gm.arrD.id;gm.arrD.dev={k:'bed',left:2};I.turnNew();I.dragItem(${X0 + 48},${Y0 + 28});const a=[gm.arrD.ok];I.endMove(true);a.push(S.pos[one].length,gm.arr,gm.arrD?.id!==one,W.item(gm.arrD.id).w,gm.arrD?.ok);I.endMove(false);return a`), [true, 3, true, true, 24, true]);
  // picked up and set down again
  await farm([[6, 4], [7, 4]], [6, 4, 'W'], `S.bag={bed:1};I.startPlace('bed');I.dragItem(${X0 + 84},${Y0 + 28});I.turnNew();I.endMove(true)`);
  ok('picking up a turned bed gives one bed, and it lies flat again next time', await ev(`U.deconstruct('p0');const a=[S.bag.bed,S.off.p0];I.startPlace('bed');a.push(W.item(gm.arrD.id).w,gm.arrD.ok,S.bag.bed);I.endMove(true);return a`), [1, 1, 24, true, 0]);

  // ---- saving ----
  await farm([[6, 4], [7, 4]], [6, 4, 'W'], `S.bag={bed:2};I.startPlace('bed');I.dragItem(${X0 + 84},${Y0 + 28});I.turnNew();I.endMove(true);I.startPlace('bed');I.endMove(true)`);
  const a0 = await bed(0), a1 = await bed(1), again = `gm.S=V.merge(JSON.parse(JSON.stringify(S)));M.resetActors();`;
  ok('a turned and a flat bed come back from a save', await ev(`${again}return ['p0','p1'].map(k=>{const r=W.ITEMS[k];return [r.x,r.y,r.w,r.h];})`), [a0, a1]);
  await ev(`I.startMove('p0');I.turnNew();I.dragItem(${X0 + 30},${Y0 + 30});V.save()`);
  await load(); ok('closing the game during a move leaves the bed as it was', await (async () => { await ev(`document.querySelector('[data-m="load:1"],[data-m="go:1"],[data-m^="continue"],[data-m="play:1"]').click()`); await sleep(200); return bed(0); })(), a0);
  ok('and the other one', await bed(1), a1);
  await zoom(2);
  ok('another farm does not take over the turn of this one', await ev(`const mine=gm.S,f=V.fresh();gm.S=f;M.resetActors();const a=[W.ITEMS.p0.w,W.ITEMS.p0.h];gm.S=mine;M.resetActors();return [...a,W.ITEMS.p0.w]`), [24, 16, 16]);
  ok('older v7 farms load as they were, and a wrong turn is dropped', await ev(`const pos={p0:[400,320],p1:[400,340,1],p2:[1,2,0],p3:[1,2,7],p4:[1,2,'1'],p5:[1,2,null],p6:[1,2,1,9],p7:[1,2,true],lab:[3,4,1],melt:[5,6],pad:[328,144]};return V.merge({...JSON.parse(JSON.stringify(gm.S)),pos}).pos`), { p0: [400, 320], p1: [400, 340, 1], p2: [1, 2], p3: [1, 2], p4: [1, 2], p5: [1, 2], p6: [1, 2, 1], p7: [1, 2], lab: [3, 4], melt: [5, 6], pad: [328, 144] });

  // ---- light, water and signs around the middle ----
  await farm([[6, 4], [7, 4, 'green']], [6, 4, 'W'], `S.off.p0=0;delete S.off.p0;`);
  ok('a turned bed is in the greenhouse when its middle is', await ev(`const r=W.ITEMS.p0,at=(x,y,t)=>{W.setTurn(r,t);r.x=x;r.y=y;return D.inGreen(0);},e=${X0 + 56};return [at(e-12,330,0),at(e-13,330,0),at(e-8,322,1),at(e-9,322,1)]`), [true, false, true, false]);
  ok('and it grows 50% faster there by day', await ev(`const r=W.ITEMS.p0,p=S.plots[0],grow=(x,t)=>{W.setTurn(r,t);r.x=x;r.y=320;Object.assign(p,{c:'lettuce',g:0,m:1,h:1});S.air=S.bar=1;S.power=20;S.t=60;M.sim(1);return p.g;},a=grow(${X0 + 12},1),b=grow(${X0 + 70},1);return [Math.round(b/a*100),grow(${X0 + 70},0)===b,grow(${X0 + 12},0)===a]`), [150, true, true]);
  ok('turning does not change which tank waters it', await ev(`const w=await import('/js/water.js'),r=W.ITEMS.p0;delete S.off.wtank;S.objs=[{id:5,k:'wtank',x:${X0 + 90},y:${Y0 + 10},w:14,h:16,e:0,dust:0}];W.ITEMS.wtank.x=${X0 + 10};W.ITEMS.wtank.y=${Y0 + 30};S.tankw={wtank:6,g5:6};W.relayout();const bad=[];for(let x=${X0 + 8};x<${X0 + 80};x+=4)for(let y=${Y0 + 12};y<${Y0 + 28};y+=4){W.setTurn(r,0);r.x=x;r.y=y;const a=w.supplyAt(0)[0],b=w.supplyNear(x,y)[0];W.setTurn(r,1);r.x=x+4;r.y=y-4;if(a!==b||w.supplyAt(0)[0]!==a)bad.push([x,y]);}return bad`), []);
  ok('you can press every part of a turned bed, and nothing beside it', await ev(`S.off.wtank=1;S.objs=[];const r=W.ITEMS.p0;W.setTurn(r,1);r.x=${X0 + 20};r.y=${Y0 + 16};W.relayout();const at=(x,y)=>I.pick(r.x+x,r.y+y)?.k||null;return [at(1,1),at(15,1),at(1,23),at(15,23),at(8,12),at(23,8),at(-8,12),I.itemAt(r.x+8,r.y+22)]`), ['plot', 'plot', 'plot', 'plot', 'plot', null, null, 'p0']);

  await farm([[6, 4], [7, 4]], [6, 4, 'W'], `delete S.off.p0`); await look(X0 + 56, Y0 + 28);
  for (const [name, turn, want] of [['flat', 0, [12, 6, 12, -6]], ['turned', 1, [8, 10, 8, -6]]])
    ok(`a crop that withers in a ${name} bed puffs and says so at its middle`, await ev(`const r=W.ITEMS.p0;W.setTurn(r,${turn});r.x=${X0 + 40};r.y=${Y0 + 16};document.querySelectorAll('.float').forEach(e=>e.remove());gm.parts=[];Object.assign(S.plots[0],{c:'lettuce',g:.5,m:0,h:.0001,x:null,dry:99,dark:0});M.tend(0,.05);
      const puff=gm.parts.filter(p=>p.c==='#8a6a3f'),e=[...document.querySelectorAll('.float')].find(q=>q.textContent==='Lettuce withered'),round=v=>Math.round(v*10)/10;
      return [S.plots[0].x,puff.length,puff.every(p=>p.x===puff[0].x&&p.y===puff[0].y),puff[0].x-r.x,puff[0].y-r.y,round(parseFloat(e.style.left)/100*gm.VW+gm.camX-r.x),round(parseFloat(e.style.top)/100*gm.VH+gm.camY-r.y)]`), ['lettuce', 10, true, ...want]);

  // ---- how it looks: every stage, flat and turned ----
  const beds = `S.rooms=[[6,4],[7,4],[8,4],[6,5],[7,5],[8,5]];S.lock=[6,4,'W'];W.relayout();S.up.beds=8;const put=(i,x,y,t,o)=>{delete S.off['p'+i];S.pos['p'+i]=t?[x,y,1]:[x,y];S.plots[i]={c:null,g:0,m:0,h:1,...o};};
    put(0,${X0 + 12},${Y0 + 56},0,{});put(1,${X0 + 44},${Y0 + 12},0,{c:'lettuce',g:.4,m:1});put(2,${X0 + 76},${Y0 + 12},0,{c:'potato',g:1,m:1});put(3,${X0 + 108},${Y0 + 12},0,{c:'strawberry',g:.8,m:0,h:.6});put(4,${X0 + 140},${Y0 + 12},0,{x:'lettuce'});
    put(5,${X0 + 16},${Y0 + 78},1,{m:1});put(6,${X0 + 48},${Y0 + 56},1,{c:'lettuce',g:.4,m:1});put(7,${X0 + 80},${Y0 + 56},1,{c:'potato',g:1,m:1});put(8,${X0 + 112},${Y0 + 56},1,{c:'strawberry',g:.8,m:0,h:.6});put(9,${X0 + 144},${Y0 + 56},1,{x:'lettuce'});put(10,${X0 + 136},${Y0 + 84},0,{c:'lettuce',g:1,m:1});W.applyPos();W.relayout();M.P.x=${X0 + 36};M.P.y=${Y0 + 94};`;
  await farm([[6, 4]], [6, 4, 'W'], beds); await zoom(3); await look(X0 + 84, Y0 + 44); await sleep(250); await shot('beds-day');
  await ev(`S.t=D.DAY+240;S.power=20;S.core=20`); await sleep(250); await shot('beds-night');
  await ev(`gm.paused=true;S.power=0;S.core=0;gm.lampsOff=true;gm.pace=0`); await sleep(250); await ev(`(await import('/js/render.js')).draw()`); await shot('beds-dark'); await ev(`gm.paused=false;S.power=S.core=20;gm.lampsOff=false`);
  ok('a flat bed is drawn as before, and a turned one stays inside its own frame', await ev(`const R=await import('/js/render.js'),C=await import('/js/core.js'),box=i=>{const r=W.ITEMS['p'+i],c=C.cv.getContext('2d'),seen=[],f=c.fillRect;c.fillRect=function(x,y,w,h){seen.push([x-r.x,y-r.y,x+w-r.x,y+h-r.y]);};try{R.drawPlot(i);}finally{c.fillRect=f;}return [Math.min(...seen.map(s=>s[0])),Math.min(...seen.map(s=>s[1])),Math.max(...seen.map(s=>s[2])),Math.max(...seen.map(s=>s[3]))];};return [box(0),box(5)]`), [[-1, -1, 25, 18], [-1, -1, 17, 26]]);

  // ---- help ----
  ok('the Field Guide tells how to turn a bed, with a mouse and with a finger', await ev(`const G=await import('/js/guide.js'),H=await import('/js/handbook.js'),t=G.LES?.find(l=>l[0]==='crops')?.[4]||'',h=H.topics?.()?.find?.(p=>p.t==='How crops grow')?.h||'';const o=[];for(const v of [false,true]){gm.touchy=v;o.push(G.how(t).includes(v?'↻':'press R'));}gm.touchy=false;U.panel('help');const q=document.querySelector('#helpq');q.value='turn bed';q.dispatchEvent(new Event('input'));U.hud();o.push(/turn/i.test(document.querySelector('#helpinfo').textContent));q.value='';U.panel(null);return o`), [true, true, true]);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await farm([[6, 4]], [6, 4, 'E'], `gm.touchy=true;S.bag={bed:1,wtank:1}`); await zoom(1.6); await ev(`I.startPlace('bed')`); await sleep(150); await shot('phone-new');
  ok('phone: a new bed with buttons that are big enough', await ev(`return [gm.arrD.ok,W.ITEMS.p0.h,[...document.querySelectorAll('#ctx button')].map(b=>b.textContent).join(''),[...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth;}),document.querySelector('#goal').textContent.includes('↻ turns it')]`), [true, 24, '✕↻✓', true, true]);
  await tap('[data-mv="turn"]'); ok('phone: ↻ turns it', await ev(`return [W.ITEMS.p0.w,gm.arrD.ok]`), [24, false]); await tap('[data-mv="turn"]'); await tap('[data-mv="1"]');
  await ev(`I.startPlace('wtank');I.endMove(true);S.tankw.wtank=12`);
  ok('phone: plant, water and harvest with a finger', await crop(0, true), LIFE);
  await press('p0', true); await ev(`U.openMenu('p0')`); await tap('[data-move="p0"]'); await ev(`run(5,()=>gm.arr)`); const q0 = await bed(0);
  { const p = await spot(q0[0] + 8, q0[1] + 12), q = await spot(q0[0] + 8, q0[1] + 20); await touch('touchStart', p); await touch('touchMove', q); await sleep(300); await touch('touchEnd'); await sleep(80); }
  ok('phone: a planted bed that is turned can be dragged with a finger', [(await bed(0)).slice(2), await ev(`return S.plots[0].c`)], [[16, 24], 'lettuce']); await shot('phone-move');
  await tap('[data-mv="0"]'); ok('phone: ✕ puts it back', await bed(0), q0);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
