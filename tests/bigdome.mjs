// The large glass dome in headless Chromium: research, printing, placing with a mouse and a finger, walls and pockets, walking, picking up, growth, saving, damaged saves, pictures, help.
// node tests/bigdome.mjs [screenshot folder]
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
  const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length === 1 ? k : undefined }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };

  // the four rooms of a dome whose north west quarter is at x, y; and its middle, which is what the mouse holds
  const dome = (x, y, floor) => [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b], i) => floor ? [a, b, 'bigdome', i, floor] : i ? [a, b, 'bigdome', i] : [a, b, 'bigdome']);
  const heart = (x, y) => [24 + 56 * (x + 1), 80 + 56 * (y + 1)];
  // can a dome stand at x, y? Second value: what the player is told when it cannot
  const fitsAt = (x, y) => `(()=>{const r={k:'bigdome',shape:'bigdome',turn:0,x:${24 + 56 * x},y:${80 + 56 * y},w:112,h:112},n=JSON.stringify(S.rooms),f=W.fitsRoom(r),why=W.lockWhy(()=>W.fitsRoom(r));if(JSON.stringify(S.rooms)!==n||gm.RM.size!==S.rooms.length)throw Error('the check left something behind');return why?[f,why]:[f];})()`;
  const dragTo = async ([x, y], from) => { const a = await spot(...from), b = await spot(x, y); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(60); };
  const ghostAt = () => ev(`return [(gm.NEW.x-24)/56,(gm.NEW.y-80)/56,gm.arrD.ok]`);
  const ghostMid = () => ev(`return [gm.NEW.x+56,gm.NEW.y+56]`);
  const rooms = () => ev(`return S.rooms`);

  // ---- research and printing ----
  await farm([[6, 4]]);
  ok('it needs Greenhouse, Round rooms and Drip irrigation, and costs 8 of both higher science packs', await ev(`return [D.TECH.bigdome.slice(0,4),['green','shapes','drip'].every(k=>D.TECH[k])]`), [['Farming', 3, 8, ['green', 'shapes', 'drip']], true]);
  ok('only the Farm rover and the Orchard, and nothing you can print, ask for it', await ev(`return [Object.entries(D.TECH).filter(([k,t])=>(t[3]||[]).includes('bigdome')).map(([k])=>k).sort(),D.RECIPES.filter(r=>r[3].some(c=>c.bigdome)).length]`), [['apple', 'farmcart'], 0]);
  ok('without the project it cannot be printed', await ev(`S.tech={green:1,shapes:1,drip:1};const a=D.known('bigdome');S.tech.bigdome=1;return [a,D.known('bigdome')]`), [false, true]);
  ok('printing takes 16 iron, 16 wafers, 8 glass and 4 alloy, and gives one', await ev(`delete S.off.print;S.up.printer=1;S.power=20;gm.st='base';S.mat={ironbar:17,wafer:16,glass:8,talloy:4};S.out={};W.relayout();M.craft('bigdome',1);for(let i=0;i<6000&&S.job;i++){S.power=20;M.sim(.05);}return [S.out,${some('S.mat')},D.maxN('bigdome','bag')]`), [{ bigdome: 1 }, { ironbar: 1 }, 1]);

  // ---- placing with a mouse ----
  const start = [[6, 4], [7, 4, 'tube']], ready = `S.tech.green=S.tech.bigdome=1;S.bag={bigdome:1};P.x=24+56*6+28;P.y=80+56*4+28;`;
  await farm(start, ready); await look(...mid(8, 4)); await ev(`U.panel('build');U.hud()`);
  await click('[data-place="bigdome"]'); ok('the Build menu gives a ghost at a place where it fits', await ev(`return [gm.NEW.k,gm.NEW.w,gm.NEW.h,gm.arrD.ok,!!document.querySelector('#ctx .shapes'),!!document.querySelector('#ctx [data-mv="turn"]')]`), ['bigdome', 112, 112, true, false, false]);
  await look(...mid(8, 4)); await dragTo(heart(8, 3), await ghostMid()); ok('the mouse holds it by its middle', await ghostAt(), [8, 3, true]);
  await sleep(150); await shot('bigdome-ghost');
  await dragTo(heart(10, 4), await ghostMid()); ok('away from the base it does not fit', await ghostAt(), [10, 4, false]);
  ok('and the hint asks for two by two squares', await ev(`return (await import('/js/rooms-ui.js')).roomHint()`), 'It needs two by two empty squares, against the base.');
  await dragTo(heart(6, 4), await ghostMid()); ok('over the base neither', await ghostAt(), [6, 4, false]); await sleep(150); await shot('bigdome-ghost-bad');
  await click('[data-mv="0"]'); ok('✕ puts it back and changes nothing', await ev(`return [S.rooms,S.bag.bigdome,!!gm.arr,M.P.queue.length]`), [start, 1, false, 0]);
  await ev(`U.panel(null);I.startPlace('bigdome')`); await look(...mid(8, 4)); await dragTo(heart(8, 4), await ghostMid()); await key('Escape'); ok('Escape too, and opens the pause menu as ever', await ev(`return [S.rooms,S.bag.bigdome,!!gm.arr]`), [start, 1, false]); await key('Escape');
  await ev(`I.startPlace('bigdome')`); await look(...mid(8, 4)); await dragTo(heart(8, 4), await ghostMid()); await click('[data-mv="1"]'); await ev(`run(60,()=>S.rooms.length>2)`);
  ok('✓ builds all four parts for one piece', await ev(`return [S.rooms,S.bag.bigdome||0]`), [[...start, ...dome(8, 4)], 0]);

  // ---- while it waits to be built, the ground may change ----
  const queued = `M.addTask({k:'build',kind:'bigdome',shape:'bigdome',turn:0,x:${24 + 56 * 8},y:${80 + 56 * 4},w:112,h:112,ox:0,oy:0});`;
  await farm(start, ready + queued + `S.objs.push({id:950,k:'solar',x:24+56*9+20,y:80+56*5+20,w:26,h:16,e:0,dust:0});W.relayout();`);
  ok('a dome that no longer fits is not built, and stays in the backpack', await ev(`run(60,()=>!M.P.cur&&!M.P.queue.length);return [S.rooms,S.bag.bigdome,S.objs.length]`), [start, 1, 2]);
  await farm(start, ready + queued + queued); ok('two orders for one dome build one', await ev(`run(60,()=>!M.P.cur&&!M.P.queue.length);return [S.rooms.length,S.bag.bigdome||0]`), [6, 0]);

  // ---- what may not be under it ----
  const block = async (name, more, want = [false]) => { await farm(start, ready + more + 'W.relayout();'); ok(name, await ev(`return ${fitsAt(8, 4)}`), want); };
  await block('free ground against the base is fine', '', [true]);
  for (const [i, [x, y]] of [[8, 4], [9, 4], [9, 5], [8, 5]].entries()) await block(`a solar panel under part ${i + 1} is in the way`, `S.objs.push({id:950,k:'solar',x:${24 + 56 * x + 15},y:${80 + 56 * y + 15},w:26,h:16,e:0,dust:0});`);
  await block('also in the corner outside the glass', `S.objs.push({id:950,k:'solar',x:${24 + 56 * 9 + 34},y:${80 + 56 * 5 + 42},w:26,h:16,e:0,dust:0});`);
  await block('a belt', `S.belts['${Math.floor((24 + 56 * 9 + 20) / 8)},${Math.floor((80 + 56 * 5 + 20) / 8)}']=0;`);
  await block('a salvage crate', `S.salv=[{id:951,x:${24 + 56 * 9 + 20},y:${80 + 56 * 5 + 20},w:14,h:10,items:{ironbar:3}}];`);
  await block('a parked buggy', `S.buggy={x:${24 + 56 * 9 + 20},y:${80 + 56 * 5 + 30},dir:0,a:0,e:5,flat:0,items:{}};`); await ev(`S.buggy=null`);
  await block('the landing pad', `S.up.pad=1;S.pos.pad=[${24 + 56 * 9},${80 + 56 * 5}];W.applyPos();`); await ev(`S.up.pad=0;delete S.pos.pad;W.applyPos()`);
  await block('a room on one of the four squares', `S.rooms.push([8,3],[8,4]);`);
  await farm([[6, 4], [7, 4, 'tube', 1]], ready); ok('a tube that is closed on that side gives no way in', await ev(`return ${fitsAt(8, 4)}`), [false]);
  await farm([[6, 4], [7, 4, 'tube'], [7, 5]], ready); ok('in a crowded corner the ghost still finds a place, and it is really free', await ev(`I.startPlace('bigdome');const r=[gm.arrD.ok,W.fitsRoom(gm.NEW)];I.endMove(false);return r`), [true, true]);

  // ---- nobody and nothing gets closed off ----
  // a horseshoe of rooms, open to the east, with a yard of two squares inside. Without the room at 9,3 you could still slip out along the corner of the dome
  const shoe = [[6, 4], [7, 3], [6, 3], [8, 3], [9, 3], [7, 5], [6, 5], [8, 5]], yard = mid(7, 4);
  await farm(shoe, ready + `P.x=${yard[0]};P.y=${yard[1]};P.suit=4;`);
  ok('someone in a yard is not walled in', await ev(`return ${fitsAt(9, 4)}`), [false, 'This would close off the ground beside it']);
  await ev(`I.startPlace('bigdome');I.dragItem(${heart(9, 4)})`); ok('the hint says why', await ev(`return [gm.arrD.ok,(await import('/js/rooms-ui.js')).roomHint()]`), [false, 'This would close off the ground beside it.']); await ev(`I.endMove(false)`);
  await farm(shoe, ready + `S.salv=[{id:951,x:${yard[0] - 7},y:${yard[1] - 5},w:14,h:10,items:{ironbar:3}}];`); ok('a crate there stays reachable', await ev(`return ${fitsAt(9, 4)}`), [false, 'This would close off the ground beside it']);
  await farm(shoe, ready + `S.lock=[6,4,'E'];W.relayout();`); ok('and so does the airlock', (await ev(`return ${fitsAt(9, 4)}`))[0], false);
  await farm(shoe.filter(r => r[0] !== 9), ready + `P.x=${yard[0]};P.y=${yard[1]};P.suit=4;`); ok('where a way out is left along the round corner it may stand', await ev(`return ${fitsAt(9, 4)}`), [true]);
  await farm(shoe, ready); ok('an empty yard may be closed', await ev(`return ${fitsAt(9, 4)}`), [true]);
  await farm(start, ready + `P.x=${heart(8, 4)[0]};P.y=${heart(8, 4)[1]};P.suit=4;` + queued);
  ok('building it where you stand leaves you on ground you can walk on', await ev(`run(60,()=>S.rooms.length>2);const P=M.P;return [S.rooms.length,!!W.solidAt(P.x,P.y),W.indoors(P.x,P.y)||W.atLarge(P.x,P.y)]`), [6, false, true]);

  // ---- walking ----
  const town = [[6, 4], [7, 4, 'tube'], ...dome(8, 4), [8, 3, 'tube', 1], [10, 5, 'green'], [9, 6, 'dome'], ...dome(8, 1), [7, 5]];
  await farm(town);
  for (const [name, p] of [['north west part', [500, 344]], ['north east part', [564, 344]], ['south east part', [564, 384]], ['south west part', [500, 384]], ['very middle', heart(8, 4)], ['greenhouse on its east side', mid(10, 5)], ['round room below it', mid(9, 6)], ['second dome above it', heart(8, 1)], ['room beside it', mid(7, 5)], ['first room', mid(6, 4)]])
    ok(`you walk to the ${name} without touching a wall or leaving the base`, await go(...p), [true, 0, 0]);
  await look(...heart(8, 3)); await sleep(200); await shot('bigdome-town');
  ok('there are no walls between the parts: a bed, a grow light and a belt stand across the middle', await ev(`${R}const [x,y]=${JSON.stringify(heart(8, 4))};let n=0;S.bag={belt:30};for(let i=-3;i<4;i++)if(I.beltOK(Math.floor(x/8+i)+','+Math.floor(y/8)))n++;return [R.boxOnFloor({x:x-16,y:y-12,w:32,h:24}),W.fitsIn({k:'pot',x:x-4,y:y-4,w:8,h:8}),n]`), [true, true, 7]);
  ok('the corners outside the glass are open ground', await ev(`return [[8,4,3,3],[9,4,53,3],[9,5,53,53],[8,5,3,53]].map(([x,y,u,v])=>W.indoors(24+56*x+u,80+56*y+v))`), [false, false, false, false]);
  for (const [x, y, s] of [[8, 4, 'N'], [9, 4, 'N'], [9, 4, 'E'], [9, 5, 'E'], [9, 5, 'S'], [8, 5, 'S'], [8, 5, 'W']]) {
    await farm([[6, 4], [7, 4, 'tube'], ...dome(8, 4)]);
    ok(`an airlock and a window hang on ${s} of ${x},${y}, and you go out and in`, await ev(`const w=W.outer(${JSON.stringify([x, y, s])}),f=W.fitsLock(${JSON.stringify([x, y, s])});S.lock=${JSON.stringify([x, y, s])};W.relayout();const P=M.P;P.x=${heart(8, 4)[0]};P.y=${heart(8, 4)[1]};P.suit=0;const k=gm.LK,go=(x,y)=>{P.queue=[];P.cur=null;P.path=[];M.addTask({k:'go',x,y});for(let i=0;i<1800&&(P.cur||P.queue.length||P.lock);i++){S.power=20;S.air=S.bar=1;M.update(1/30);gm.oxy=90;}return Math.hypot(P.x-x,P.y-y)<20;};return [w,f,go(k.ex+k.dx*60,k.ey+k.dy*60),P.suit,go(${heart(8, 4)}),P.suit]`), [true, true, true, 4, true, 0]);
  }
  ok('nothing hangs on the open sides inside', await ev(`S.lockOff=1;return [W.outer([8,4,'E']),W.outer([8,4,'S']),W.fitsLock([9,5,'N'])]`), [false, false, false]);

  // ---- growing ----
  ok('beds and planters grow 50% faster by day anywhere inside', await ev(`${R}S.lockOff=0;S.lock=[6,4,'W'];S.off.p0=0;delete S.off.p0;W.relayout();const p=S.plots[0],r=W.ITEMS.p0,grow=(x,y,t)=>{r.x=x-r.w/2;r.y=y-r.h/2;Object.assign(p,{c:'lettuce',g:0,m:1,h:1,l:1});S.air=S.bar=1;S.power=20;S.t=t;M.sim(1);return p.g;};const c=${JSON.stringify(heart(8, 4))},a=grow(${mid(6, 4)},60),n=grow(${mid(6, 4)},D.DAY+180);return [[-20,-20],[20,-20],[20,20],[-20,20],[0,0]].map(([u,v])=>[Math.round(grow(c[0]+u,c[1]+v,60)/a*100),Math.round(grow(c[0]+u,c[1]+v,D.DAY+180)/n*100)])`), Array(5).fill([150, 100]));

  // ---- a place for something that has to stand in one dome ----
  await farm([[6, 4], [7, 4, 'tube'], ...dome(8, 4), ...dome(10, 4), [8, 6, 'gdome']]);
  ok('wholeInDome() gives the dome that holds a box as a whole', await ev(`${R}const [x,y]=${JSON.stringify(heart(8, 4))},b=(u,v,w=24,h=24)=>R.wholeInDome({x:u-w/2,y:v-h/2,w,h});return [b(x,y),b(x-25,y),b(x+112,y),b(x+56,y),b(x+34,y+34),b(x,y+44),b(...${JSON.stringify(mid(8, 6))}),b(...${JSON.stringify(mid(6, 4))}),b(0,0)]`), [[8, 4], [8, 4], [10, 4], null, null, null, null, null, null]);
  ok('and never where the floor ends', await ev(`${R}const [x,y]=${JSON.stringify(heart(8, 4))};let bad=0,n=0;for(let u=-56;u<=32;u+=4)for(let v=-56;v<=32;v+=4){const r={x:x+u,y:y+v,w:24,h:24};if(R.wholeInDome(r)){n++;for(let i=0;i<24;i++)for(let j=0;j<24;j++)if(R.depth(r.x+i,r.y+j)<6.4){bad++;i=j=99;}}}return [n>60,bad]`), [true, 0]);

  // ---- picking up ----
  const D8 = [[6, 4], [7, 4, 'tube'], ...dome(8, 4)], parts = [[8, 4], [9, 4], [9, 5], [8, 5]], c8 = heart(8, 4);
  await farm(D8); ok('every part answers as the same dome', await ev(`return ${JSON.stringify(parts)}.map(([x,y])=>[W.roomId(x,y),I.itemAt(24+56*x+28,80+56*y+28)])`), Array(4).fill(['room:8,4', 'room:8,4']));
  for (const [x, y] of parts) {
    await farm(D8, `S.bag={};P.x=${mid(6, 4)[0]};P.y=${mid(6, 4)[1]};`); ok(`picking it up at ${x},${y} takes the whole dome and gives one back`, await ev(`const w=U.deconWhy('room:${x},${y}');U.deconstruct('room:${x},${y}');run(60,()=>S.rooms.length<3);return [w||'',S.rooms,S.bag.bigdome,W.indoors(M.P.x,M.P.y)]`), ['', D8.slice(0, 2), 1, true]);
  }
  const stuck = async (name, more, want, id = '9,5') => { await farm(D8, more + 'W.relayout();'); ok(name, await ev(`const n=JSON.stringify(S.rooms),w=U.deconWhy('room:${id}');return [w,n===JSON.stringify(S.rooms)]`), [want, true]); };
  for (const [x, y] of parts) await stuck(`not with a pot in ${x},${y}`, `S.objs.push({id:960,k:'pot',x:${c8[0] + (x - 8.5) * 40 - 4},y:${c8[1] + (y - 4.5) * 40 - 4},w:8,h:8,plot:{c:null,g:0,m:0,h:1}});`, 'Move any chests, planters, grow lights, farm machines or beacons out of this room first', '8,4');
  await stuck('not with a window on another part', `S.wall=[{id:961,k:'window',at:[9,4,'N']}];`, 'Take the wall items off this room first', '8,5');
  await stuck('not with the airlock on another part', `S.lock=[9,5,'E'];`, 'Move the airlock off this room first', '8,4');
  await stuck('not with a belt inside', `S.belts['${Math.floor(c8[0] / 8)},${Math.floor(c8[1] / 8)}']=0;`, 'Pick up the belts and hatches in this room first', '8,4');
  await stuck('not with a water tank inside, joined by a pipe', `for(const [k,x] of [['wtank',-30],['o2gen',10]]){delete S.off[k];S.up[k]=1;W.ITEMS[k].x=${c8[0]}+x;W.ITEMS[k].y=${c8[1] - 10};}S.pipes=[['wtank','o2gen']];`, 'Empty this room first', '8,5');
  await farm([...D8, [10, 5]]); ok('not when it holds the base together', await ev(`return U.deconWhy('room:8,4')`), 'That would split the base');
  await farm(D8, `P.x=${c8[0]};P.y=${c8[1]};S.bag={};`); await look(...c8); { const p = await spot(c8[0] + 24, c8[1] + 24); await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); await sleep(120); }
  ok('a right-click on its floor opens the menu of the whole dome', await ev(`return [gm.menuId,/dome/i.test(document.querySelector('#ctx').textContent),/1\\.2 kW/.test(document.querySelector('#ctx').textContent)]`), ['room:8,4', true, true]); await shot('bigdome-menu');
  await ev(`U.hideCtx();U.deconstruct('room:8,4');run(60,()=>S.rooms.length<3)`); ok('someone inside ends up in the base', await ev(`return [S.rooms.length,W.indoors(M.P.x,M.P.y),!!W.solidAt(M.P.x,M.P.y)]`), [2, true, false]);
  await farm(D8, `S.bag={};const k=['ironbar','copperbar','wafer','glass','talloy','ice','potato','lettuce','strawberry','carrot'];S.bag=Object.fromEntries(k.map(q=>[q,999]));P.x=${mid(6, 4)[0]};P.y=${mid(6, 4)[1]};`);
  ok('a full backpack leaves it standing', await ev(`const w=U.deconWhy('room:9,4');U.deconstruct('room:9,4');return [w,S.rooms.length,S.bag.bigdome||0]`), ['Free 4 backpack slots first', 6, 0]);

  // ---- air, cables, floors ----
  ok('it takes as much power as four rooms', await ev(`const use=l=>{S.rooms=l;S.lockOff=0;W.relayout();S.air=S.bar=1;S.power=20;return D.lifeUse();};const a=use([[6,4]]),b=use([[6,4],[7,4]]),c=use([[6,4],...${JSON.stringify(dome(7, 4))}]);return Math.abs(c-a-4*(b-a))<1e-9&&c>a`), true);
  await farm(D8); ok('a cable reaches the glass, not the corner of the square', await ev(`const {nearEdge}=await import('/js/rooms.js'),p=nearEdge(9,5,24+56*10+10,80+56*6+10),d=Math.hypot(p[0]-${c8[0]},p[1]-${c8[1]});return d>50&&d<56`), true);
  ok('the reach drawn for a cable follows it', await ev(`const {rangeBoxes}=await import('/js/rooms.js');return S.rooms.slice(2).flatMap(rangeBoxes).every(([l,t,r,b])=>[[l,t],[r,t],[l,b],[r,b]].every(([x,y])=>Math.hypot(x-${c8[0]},y-${c8[1]})<=56))`), true);

  // ---- saving ----
  const keep = [[6, 4], [7, 4, 'tube'], ...dome(8, 4, 'moss'), ...dome(10, 4)];
  await farm(keep, `S.bag={bigdome:1};`);
  ok('a save keeps the dome, its floor and a loose one, twice over, without a repair', await ev(`const n=V.merge(JSON.parse(JSON.stringify(V.merge(JSON.parse(JSON.stringify(S))))));return [n.rooms,n.bag.bigdome,n.fixes]`), [keep, 1, []]);
  const heal = async (name, l, want, note, more = '') => { await farm([[6, 4]]); ok('damaged: ' + name, await ev(`const d=JSON.parse(JSON.stringify(S));d.rooms=${JSON.stringify(l)};${more}const a=V.merge(d),b=V.merge(JSON.parse(JSON.stringify(a)));return [a.rooms,a.fixes.filter(t=>/dome/.test(t)),JSON.stringify(a.rooms)===JSON.stringify(b.rooms),b.fixes]`), [want, note, true, []]); };
  const b0 = [[6, 4], [7, 4, 'tube']], d0 = dome(8, 4), WHOLE = ['A large glass dome missed a part and is whole again.'];
  for (let i = 0; i < 4; i++) { const l = d0.filter((_, j) => j !== i); await heal(`part ${i + 1} is missing`, [...b0, ...l], [...b0, ...l, d0[i]], WHOLE); }
  await heal('a turn is lost', [...b0, d0[0], [9, 4, 'bigdome', 'x'], d0[2], d0[3]], [...b0, ...d0], []);
  await heal('all turns are lost', [...b0, ...d0.map(([x, y, k]) => [x, y, k, 9])], [...b0, ...d0], []);
  await heal('two domes side by side lose their turns', [...b0, ...dome(8, 4).map(([x, y, k]) => [x, y, k, 9]), ...dome(10, 4)], [...b0, ...dome(8, 4), ...dome(10, 4)], []);
  await heal('the parts have different floors', [...b0, [8, 4, 'bigdome', 0, 'moss'], [9, 4, 'bigdome', 1, 'oak'], d0[2], d0[3]], [...b0, ...dome(8, 4, 'moss')], []);
  await heal('a room stands where a part should be', [...b0, d0[0], d0[1], [9, 5], d0[3]], [...b0, [8, 4, 'green'], [9, 4, 'green'], [9, 5], [8, 5, 'green']], ['A large glass dome could not be repaired. What was left of it is now 3 greenhouse rooms.']);
  await heal('something stands where a part should be', [...b0, d0[0], d0[1], d0[3]], [...b0, [8, 4, 'green'], [9, 4, 'green'], [8, 5, 'green']], ['A large glass dome could not be repaired. What was left of it is now 3 greenhouse rooms.'], `d.objs.push({id:950,k:'solar',x:${24 + 56 * 9 + 10},y:${80 + 56 * 5 + 10},w:26,h:16,e:0,dust:0});`);
  await heal('the landing pad has no place and a part is missing', [...b0, d0[0], d0[1], d0[2]], [...b0, ...d0], WHOLE, `d.up.pad=1;d.pos.pad=7;`);
  await heal('a part is there twice', [...b0, ...d0, d0[1]], [...b0, ...d0], []);

  // ---- pictures ----
  const plants = `S.up.beds=8;const put=(i,x,y,o)=>{delete S.off['p'+i];S.pos['p'+i]=[x,y];S.plots[i]={c:null,g:0,m:0,h:1,...o};};put(0,${c8[0] - 32},${c8[1] - 28},{c:'lettuce',g:1,m:1});put(1,${c8[0] + 8},${c8[1] - 28},{c:'potato',g:.7,m:1});put(2,${c8[0] - 32},${c8[1] + 8},{c:'strawberry',g:1,m:1});W.applyPos();W.relayout();`;
  await farm(town, `S.t=100;${plants}`); await look(...heart(8, 4)); await zoom(3); await sleep(300); await shot('bigdome-day');
  await ev(`S.t=D.DAY+240;S.power=S.core=20`); await sleep(300); await shot('bigdome-night');
  ok('without power daylight comes in through the glass', await ev(`gm.paused=true;S.t=100;S.power=0;gm.lampsOff=true;(await import('/js/render.js')).draw();const a=(c,x,y)=>c.getContext('2d').getImageData(x-gm.BQ.x,y-gm.BQ.y,1,1).data[3],r=[[${c8}],[${c8[0] - 24},${c8[1] - 24}],[${mid(6, 4)}]].map(([x,y])=>[a(gm.darkLit,x,y)>0,a(gm.darkWin,x,y)>0]);return r`), [[true, false], [true, false], [false, true]]);
  await sleep(100); await shot('bigdome-dark'); await ev(`gm.paused=false;gm.lampsOff=false;S.power=20`); await zoom(2);
  ok('it is on the map', await ev(`U.panel('map');U.hud();return document.querySelector('#map')?.classList.contains('on')??true`), true); await sleep(200); await shot('bigdome-map'); await ev(`U.panel(null);for(let i=0;i<600&&gm.mapOn;i++)await new Promise(requestAnimationFrame)`); // presses count again once the map is back at the game

  // ---- floors ----
  await farm(D8, `P.x=${c8[0]};P.y=${c8[1]};`); await look(...c8);
  { const p = await spot(c8[0] + 24, c8[1] + 24); await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); await sleep(120); }
  await click('#ctx [data-floors]'); await click('#ctx [data-floor="oak"]'); ok('a floor is laid in the whole dome', await rooms(), [...D8.slice(0, 2), ...dome(8, 4, 'oak')]); await shot('bigdome-floor'); await ev(`U.hideCtx()`);

  // ---- help ----
  ok('the lesson appears with the project, for a mouse and a finger', await ev(`const G=await import('/js/guide.js'),l=G.LES.find(l=>l[0]==='bigdome'),r=[];for(const v of [false,true]){gm.touchy=v;const t=G.how(l[4]);r.push(t.includes(v?'press and hold':'right-click')&&!/[{}|]/.test(t));}gm.touchy=false;return [l[2],...r]`), ['bigdome', true, true]);
  await ev(`U.panel('help')`);
  { const l = await ev(`const e=document.querySelector('#helpq');e.value='large glass dome';e.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8))`);
    ok('the Field Guide finds it: lesson, recipe, research and explanations', ['les:bigdome', 'rec:bigdome', 'tech:bigdome', 'how:Rooms, tubes and floors', 'how:How crops grow'].filter(i => !l.includes(i)), []); }
  await ev(`(await import('/js/field-guide.js')).guideCmd('open:les:bigdome');U.hud()`); await sleep(100); await shot('bigdome-guide'); await ev(`document.querySelector('#helpq').value='';U.panel(null)`);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await farm(start, `gm.touchy=true;${ready}`); await sleep(300); await ev(`U.panel('build');U.hud()`); await sleep(100); await shot('bigdome-phone-build'); await tap('[data-place="bigdome"]');
  const swipe = async (from, to) => { const a = await spot(...from), b = await spot(...to), t = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] }); await t('touchStart', a); for (let i = 1; i < 5; i++) await t('touchMove', { x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 }); await t('touchEnd'); await sleep(120); };
  const g0 = await ghostMid(), want = (await ghostAt())[1] === 4 ? 3 : 4; await zoom(.8); await look((g0[0] + heart(8, want)[0]) / 2, (g0[1] + heart(8, want)[1]) / 2); await swipe(g0, heart(8, want)); ok('a finger slides it', await ghostAt(), [8, want, true]);
  await ev(`U.placeCtx('new')`); ok('✕ and ✓ fit on a phone', await ev(`return [...document.querySelectorAll('#ctx button')].filter(b=>b.offsetParent).every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44;})`)); await shot('bigdome-phone-ghost');
  await tap('[data-mv="0"]'); ok('✕ with a finger changes nothing', await ev(`return [S.rooms,S.bag.bigdome]`), [start, 1]);
  await ev(`I.startPlace('bigdome')`); await look(...await ghostMid()); await tap('[data-mv="1"]'); await ev(`run(60,()=>S.rooms.length>2)`); ok('and ✓ builds it', await ev(`return [S.rooms.length,S.bag.bigdome||0]`), [6, 0]); await sleep(200); await shot('bigdome-phone');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
