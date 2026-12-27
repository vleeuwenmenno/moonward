// The Orchard, in headless Chromium: the project, printing, where a tree bed may stand, planting, growing, harvesting three apples at once, moving, clearing, saves, being away, power, words and pictures, by mouse and finger.
// node tests/orchard.mjs [screenshot folder]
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
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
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
  const out = `delete S.off.cot;S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.cr=200;S.up.pad=0;delete S.off.pad;S.rocket='gone';S.rkt=0;S.crate=0;S.hold={};S.pad=0;S.go=0;S.buy=null;S.flying=0;gm.RK={s:'idle',t:0};delete S.pos.pad;W.applyPos();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';W.relayout();Object.assign(M.P,{x:260,y:400,suit:4});`;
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
  const dragTo = async ([x, y], from) => { const a = await spot(...from), b = await spot(x, y); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(60); };
  const D8 = [[6, 4], [7, 4, 'tube'], ...dome(8, 4)], c8 = heart(8, 4), C = [c8[0] - 12, c8[1] - 12];
  const bed = (x, y, crop = {}, id = 960) => `S.objs.push({id:${id},k:'treebed',big:0,x:${x},y:${y},w:24,h:24,e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});`;
  // a dome with a tree bed in its middle, a full water tank in the first room, everything known, and the astronaut below the bed
  const orchard = (crop = {}, more = '', rooms = D8) => farm(rooms, `S.tech={...S.tech,beds:1,bigdome:1,apple:1};S.up.apple=1;S.up.drip=S.up.drip2=0;S.seed='apple';S.sw={lamps:1,melt:1,drip:1};delete S.off.wtank;S.pos.wtank=[${24 + 56 * 6 + 12},${80 + 56 * 4 + 6}];W.applyPos();S.tankw={wtank:12};S.st={...S.st,plant:0,harvest:0,sold:0};S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));document.querySelectorAll('.float').forEach(e=>e.remove());${bed(...C, crop)}P.x=${c8[0]};P.y=${c8[1] + 26};${more}W.relayout();U.hud();`);
  const tree = () => ev(`return {...W.obj('g960').plot}`);
  const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
  const at4 = () => ev(`const o=gm.arrD.id==='new'?gm.NEW:W.obj(gm.arrD.id);return [o.x+12,o.y+12]`);
  const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
  const press = async finger => { await settle(); await look(...c8); const p = await spot(...c8); if (finger) { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(40); await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`); };
  const menu = async finger => { await settle(); await look(...c8); const p = await spot(...c8); if (finger) { await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await sleep(560); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120); };
  // it stands still before it lets go: after a fling the browser swallows the next tap
  const swipe = async ([x, y], from) => { const a = await spot(...from), b = await spot(x, y), t = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] }); await t('touchStart', a); for (let i = 1; i < 5; i++) await t('touchMove', { x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 }); await sleep(150); await t('touchEnd'); await sleep(120); };
  // seconds until ripe, with the clock, the power and the air held still. water: refill by hand when dry
  const GROW = `const Q=await import('/js/plots.js'),p=W.obj('g960').plot,ripe=(o={})=>{let n=0;for(;p.g<1&&n<4000;n+=.25){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=S.setbar=1;gm.genOn=false;if(o.water!==0&&p.m<=0)p.m=1;M.sim(.25);}gm.cut=false;return Math.round(n);};`;

  // ---- the numbers and the project ----
  await farm([[6, 4]]);
  ok('Tier 3 after the Large glass dome, 6 tech and 6 advanced packs', await ev(`return [D.TECH.apple[0],D.TECH.apple[1],D.TECH.apple[3],D.costOf('apple'),D.recipeName('apple'),D.gatesOf('treebed')]`), ['Farming', 3, ['bigdome'], { sci2: 6, sci3: 6 }, 'Orchard', ['apple']]);
  ok('a seed costs 60, three apples sell for 28 each, 900 s and then every 480 s', await ev(`const c=D.CROPS.apple;return [c.cost,c.sell,c.time,c.again,c.yield,D.sellOf('apple'),D.sellOf('nothing')]`), [60, 28, 900, 480, 3, 28, 0]);
  ok('optional: no other project, recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('apple')),D.RECIPES.filter(r=>r[3].some(c=>c.apple||c.treebed)).length,G.MI.filter(m=>/apple|orchard|tree bed/i.test(m.map(String).join())).length]`), [[], 0, 0]);
  ok('it has key 9 and leaves 8 free, and wheat before or after it gets nothing else', await ev(`const B=await import('/js/seed-bar.js'),K=D.KEYS,a=[B.seedKey('apple'),K.some(k=>B.seedKey(k)==='8')];const i=K.indexOf('apple');D.CROPS.wheat={n:'Wheat',cost:3,sell:14,time:150};K.splice(i,0,'wheat');a.push(B.seedKey('wheat'),B.seedKey('apple'));K.splice(i,1);D.CROPS.next={n:'Next',cost:1,sell:1,time:9};K.push('next');a.push(B.seedKey('next'));K.pop();delete D.CROPS.next;delete D.CROPS.wheat;return a`), ['9', false, '8', '9', '0']);
  ok('the study gives the seed and the bed', await ev(`S.up.apple=0;S.tech.bigdome=1;delete S.tech.apple;const a=[D.known('treebed'),D.owns('apple')];S.res={id:'apple',t:.01};for(let i=0;i<20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [...a,D.known('treebed'),D.owns('apple')]`), [false, false, true, true]);
  ok('a bed is printed from 8 iron, 4 copper and 2 glass, and gives one', await ev(`delete S.off.print;S.up.printer=1;S.power=20;gm.st='base';S.mat={ironbar:9,copperbar:4,glass:2};S.out={};W.relayout();M.craft('treebed',1);for(let i=0;i<6000&&S.job;i++){S.power=20;M.sim(.05);}return [S.out,${some('S.mat')},D.maxN('treebed','bag'),D.dim('treebed')]`), [{ treebed: 1 }, { ironbar: 1 }, 1, [1, 1]]);

  // ---- where it may stand ----
  const ready = `S.tech.apple=1;S.up.apple=1;S.bag={treebed:1};`;
  await farm([[6, 4], [7, 4, 'green'], [7, 3, 'dome']], ready); ok('without a large dome nothing starts, also with a greenhouse', await ev(`I.startPlace('treebed');return [!!gm.arr,S.bag.treebed]`), [false, 1]); ok('and the reason is given', (await floats()).at(-1), 'A tree bed needs a large glass dome. Build one first');
  const TWO = [...D8, ...dome(10, 4)];
  await farm(TWO, ready); await ev(`U.panel('build');U.hud()`); await click('[data-place="treebed"]');
  ok('from another room the ghost already stands in the nearest dome, and cannot be turned', await ev(`const R=await import('/js/rooms.js');return [R.wholeInDome(gm.NEW),gm.arrD.ok,!!document.querySelector('#ctx [data-mv="turn"]'),gm.NEW.w,gm.NEW.h]`), [[8, 4], true, false, 24, 24]);
  const put = async (name, x, y, want) => { const g = await at4(); await look((g[0] + x) / 2, (g[1] + y) / 2); await dragTo([x, y], g); ok(name, [await at4(), await ev(`return gm.arrD.ok`)], [[x, y], want]); };
  await put('the middle of the dome is fine', ...c8, true); await sleep(100); await shot('orchard-ghost');
  await put('a room is not', ...mid(6, 4), false); ok('the hint and the refusal say why', [await ev(`U.hud();return document.querySelector('#goal').textContent`), (await click('[data-mv="1"]'), (await floats()).at(-1)), await ev(`return !!gm.arr`)], ['A tree bed has to stand inside one large glass dome.', 'A tree bed has to stand inside one large glass dome', true]);
  await put('the middle of the seam between two domes is not', c8[0] + 56, c8[1], false);
  await put('against the glass is not', c8[0] + 36, c8[1] - 32, false); await put('the second dome is', ...heart(10, 4), true);
  await click('[data-mv="0"]'); ok('✕ changes nothing', await ev(`return [S.bag.treebed,S.objs.length,!!gm.arr]`), [1, 1, false]);
  ok('everywhere it fits, it stands as a whole in one dome, and there are many such places', await ev(`const R=await import('/js/rooms.js');let n=0,bad=0;for(let x=${c8[0] - 180};x<${c8[0] + 180};x+=4)for(let y=${c8[1] - 80};y<${c8[1] + 80};y+=4){const r={k:'treebed',x,y,w:24,h:24};if(W.fitsOut(r)){n++;if(!R.wholeInDome(r))bad++;}}return [n>80,bad]`), [true, 0]);
  await farm(TWO, ready + `S.objs.push({id:950,k:'deepbed',x:${C[0]},y:${C[1]},w:24,h:16,plot:{c:null,g:0,m:0}});W.relayout();`); ok('a taken place is refused as for any planter', await ev(`return [W.fitsOut({k:'treebed',x:${C[0] + 8},y:${C[1] + 8},w:24,h:24}),W.fitsOut({k:'treebed',x:${C[0]},y:${C[1] - 24},w:24,h:24})]`), [false, true]);
  await farm(D8, ready); await ev(`I.startPlace('treebed')`); await put('back to the middle', ...c8, true); await click('[data-mv="1"]'); await ev(`run(20,()=>S.objs.length>1)`); ok('✓ puts it down with one empty place', await ev(`const o=S.objs[1];return [S.bag.treebed,o.k,o.x,o.y,o.w,o.h,o.plot]`), [0, 'treebed', ...C, 24, 24, { c: null, g: 0, m: 0 }]);
  await farm(D8, ready + `M.addTask({k:'build',kind:'treebed',x:${C[0]},y:${C[1]},w:24,h:24,i:'t'});S.rooms=S.rooms.map(r=>r[2]==='bigdome'?[r[0],r[1],'green']:r);W.relayout();`); ok('a dome that is gone before it is built stops it, and the bed stays in the backpack', [await ev(`run(20,()=>!M.P.cur&&!M.P.queue.length);return [S.bag.treebed,S.objs.length]`), (await floats()).at(-1)], [[1, 1], 'A tree bed has to stand inside one large glass dome']);

  // ---- what grows where ----
  await orchard({}, `S.seed='lettuce';`); await press(); ok('no ordinary crop grows in it, and nothing is paid', [(await tree()).c, await ev(`return S.cr`), (await floats()).at(-1)], [null, 200, 'Only an apple tree grows in a tree bed']);
  ok('for every soil and crop: a tree only in a tree bed, and nothing else in it', await ev(`const Q=await import('/js/plots.js');const bad=[];for(const [s,t] of Object.entries(Q.SOIL))for(const k of D.KEYS){const no=!!Q.cropWhy({...t,held:1},k);if(k==='apple'?no!==(s!=='treebed'):s==='treebed'&&!no)bad.push(s+k);}return bad`), []);
  ok('plantAt refuses it too, whoever asks', await ev(`S.off.p0=0;delete S.off.p0;S.cr=500;return [M.plantAt(0,'apple'),M.plantAt('g960','carrot'),S.cr]`), [false, false, 500]);
  ok('no plant support goes on it', await ev(`S.bag.support=1;S.tech.tomato=1;U.use('g960','propUp');const a=[S.bag.support,W.obj('g960').plot.s||0];U.openMenu('g960');return [...a,!!document.querySelector('#ctx [data-cmd="propUp"]')]`), [1, 0, false]); await ev(`U.hideCtx()`);
  await orchard({}, `S.cr=59;`); await press(); ok('a price is never paid in part', [(await tree()).c, await ev(`return S.cr`)], [null, 59]);

  // ---- one tree, three apples ----
  await orchard(); await press(); ok('one press plants one tree for 60', [(await tree()).c, await ev(`return [200-S.cr,S.st.plant]`)], ['apple', [60, 1]]);
  await press(); ok('one water, not three', await ev(`return [Math.round(12-S.tankw.wtank),W.obj('g960').plot.m>.9]`), [1, true]);
  for (const [name, o, first, next] of [['by day in the dome', { t: 60 }, 600, 320], ['at night under its lamp', { t: 540 }, 900, 480]]) {
    await orchard({ c: 'apple', g: 0, m: 1 }); ok(`${name}: ${first} s, then every ${next} s`, await ev(GROW + `const a=ripe(${JSON.stringify(o)});M.reap('g960');return [a,ripe(${JSON.stringify(o)})]`), [first, next]);
  }
  await orchard({ c: 'apple', g: 1, m: .4 }, `S.bag={ironbar:D.fitN('ironbar')};S.bag.ironbar-=8;S.bag.apple=6;`);
  ok('with room for two the tree keeps all three', [await ev(`return D.fitN('apple')`), (await press(), await ev(`return [S.bag.apple,W.obj('g960').plot.g,S.st.harvest]`)), (await floats()).at(-1)], [2, [6, 1, 0], 'Make room in your backpack for 3']);
  await ev(`S.bag.apple=5`); await press(); { const t = await tree(); ok('with room for three it gives three at once, stays, and keeps its water', [await ev(`return [S.bag.apple,S.st.harvest]`), t.c, t.n, t.g < .01, t.m > .38 && t.m <= .4, (await floats()).at(-1)], [[8, 3], 'apple', 1, true, true, '+3 Apples']); }
  ok('the rocket pays 28 for each, and gives it back when they are taken out', await ev(`S.pad=0;S.st.sold=0;U.xfer('bag','hold','apple',8);const a=[S.pad,S.st.sold];U.xfer('hold','bag','apple',3);return [...a,S.pad,S.st.sold]`), [224, 8, 140, 5]);
  await orchard({ c: 'apple', g: 1, m: 1 }); const hover = async () => { await look(...c8); const p = await spot(...c8); await mouse('mouseMoved', { x: p.x + 3, y: p.y }, { button: 'none', buttons: 0 }); await mouse('mouseMoved', p, { button: 'none', buttons: 0 }); await sleep(60); return ev(`return document.querySelector('#tip').textContent`); };
  ok('pointing at it tells what you get', [await hover(), await ev(`W.obj('g960').plot={c:null,g:0,m:0}`).then(hover)], ['Harvest 3 × apples', 'Plant apples, costs 60']);

  // ---- water, lamp and drip irrigation ----
  await orchard({ c: 'apple', g: 0, m: 0 }, `S.up.drip=1;`); ok('drip irrigation gives one water at a time: 15 for the first harvest, 8 for the next', await ev(GROW + `const round=()=>{S.tankw.wtank=12;let used=0,was=12;for(let n=0;p.g<1&&n<4000;n++){S.t=540;S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;M.sim(.25);used+=was-S.tankw.wtank;was=S.tankw.wtank=12;}return Math.round(used);};Object.assign(p,{g:0,m:0});const a=round();M.reap('g960');p.m=0;return [a,round()]`), [15, 8]);
  await orchard({ c: 'apple', g: .5, m: 1 }, `S.up.drip=1;S.t=540;`); ok('the lamp and the drip take as much as for one plant in a bed, and a shared light helps', await ev(`const Q=await import('/js/plots.js'),q=Q.spot('g960'),a=[Q.lampUse(q)*60,Q.useOf(q.t,'apple'),Q.manyOf(q.t),Q.yieldOf(q.t,'apple')];S.objs.push({id:961,k:'glight',x:${C[0] + 28},y:${C[1]},w:8,h:8});return [...a,Q.lampUse(q)*60].map(v=>+v.toFixed(3))`), [4.2, 1, 1, 3, 2.52]);
  ok('without power it rests at night and grows by day', await ev(GROW + `S.objs.pop();const step=t=>{const g=p.g;for(let i=0;i<40;i++){S.t=t;S.power=S.core=0;gm.cut=true;S.air=S.bar=1;p.m=1;M.sim(.25);}gm.cut=false;return p.g>g;};return [step(540),step(60)]`), [false, true]);
  await orchard({ c: 'apple', g: .5, m: 1 }, `W.obj('g960').plot.l=0;`); ok('its lamp switch works', await ev(`const p=W.obj('g960').plot,g=p.g;for(let i=0;i<20;i++){S.t=540;S.power=20;S.air=1;M.sim(.25);}return p.g===g`));
  await orchard({ c: 'apple', g: .5, m: 0, h: 1 }); ok('a young tree withers without water, one that has borne only waits', await ev(`const p=W.obj('g960').plot,dry=()=>{for(let i=0;i<4000&&p.c;i++){S.t=60;S.power=20;S.air=S.bar=1;M.sim(.25);}return [p.c,p.x];};const a=dry();Object.assign(p,{c:'apple',x:null,g:.5,m:0,h:1,n:2,w:0,dry:0,dark:0});return [a,dry()]`), [[null, 'apple'], ['apple', null]]);
  await orchard({ c: null, x: 'apple' }); await press(); ok('a withered tree is cleared with one press', [(await tree()).x, (await floats()).at(-1)], [null, 'Bed cleared']);

  // ---- away ----
  await orchard({ c: 'apple', g: 0, m: 1 }, `S.up.drip=1;S.up.tank=2;S.tankw.wtank=48;S.objs.push({id:970,k:'rtg',big:1,x:372,y:272,w:24,h:16,e:0,dust:0});S.wires=[['base','g970']];S.t=0;W.relayout();`);
  ok('being away grows it as at home: ripe once, and it waits for you', await ev(`const p=W.obj('g960').plot,l=M.catchUp(1800);return [p.c,p.g,p.n||0,S.st.harvest,S.bag.apple||0,l.some(t=>t==='1 bed is ready to harvest.')]`), ['apple', 1, 0, 0, 0, true]);

  // ---- moving, taking and clearing ----
  const drop = { c: 'apple', g: .5, m: .7, n: 2, h: 1 };
  await orchard(drop); await look(...c8); await ev(`I.startMove('g960')`); await look(c8[0] - 50, c8[1]); await dragTo(mid(6, 4), c8); ok('a bed with a tree cannot go into another room', await ev(`return gm.arrD.ok`), false);
  ok('while it is held there the tree goes on growing where it stood, and a save keeps that place', await ev(`const p=W.obj('g960').plot,g=p.g;S.t=60;M.sim(1);V.save();const {slotRaw}=V,o=JSON.parse(slotRaw(gm.slot)).objs.find(o=>o.id===960);return [p.g>g,o.x,o.y]`), [true, ...C]);
  await click('[data-mv="1"]'); ok('✓ is refused there', await ev(`return !!gm.arr`), true); await click('[data-mv="0"]'); ok('✕ puts it back with its tree', await ev(`const o=W.obj('g960');return [o.x,o.y,o.w,o.h,o.plot.c,o.plot.n]`), [...C, 24, 24, 'apple', 2]);
  await ev(`I.startMove('g960')`); await look(...c8); await dragTo([c8[0] - 16, c8[1] - 12], c8); await click('[data-mv="1"]'); ok('inside the dome it moves, tree and all', await ev(`const o=W.obj('g960');return [!!gm.arr,o.x,o.y,o.plot.c,o.plot.n,o.plot.m>.6]`), [false, C[0] - 16, C[1] - 12, 'apple', 2, true]);
  ok('with a tree in it, it cannot be picked up, and neither can the dome', [await ev(`U.use('g960','take');return [!!W.obj('g960'),S.bag.treebed||0,U.deconWhy('room:8,4')]`), (await floats()).at(-1)], [[true, 0, 'Move any chests, planters, grow lights, farm machines or beacons out of this room first'], 'Harvest or clear this bed first, or use Move']);
  ok('empty it comes back as one item, also when the dome was lost', await ev(`W.obj('g960').plot={c:null,g:0,m:0};U.use('g960','take');return [!!W.obj('g960'),S.bag.treebed]`), [false, 1]);
  await orchard({ c: 'apple', g: 1, m: 1, n: 1 }); await menu(); await click('[data-cmd="cropAsk"]'); await sleep(450); ok('clearing asks first and warns for all three apples', await ev(`return document.querySelector('#ctx .ask').textContent`), 'Clear this apple tree? You get nothing back.The 3 ripe apples will be lost too. Harvest them first to keep them.'); await shot('orchard-clear');
  await click('[data-cmd="cropNo"]'); ok('Cancel keeps it', (await tree()).c, 'apple'); await menu(); await click('[data-cmd="cropAsk"]'); await sleep(450); await click('[data-cmd="cropRipe"]'); await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`); ok('and yes takes it out for nothing', [(await tree()).c, await ev(`return [S.bag.apple||0,S.cr]`)], [null, [0, 200]]);

  // ---- saves ----
  await orchard(drop, `S.hold={apple:2};S.bag={apple:3,treebed:1};`);
  ok('a save keeps bed, tree and apples, without a repair', await ev(`const n=V.merge(JSON.parse(JSON.stringify(V.merge(JSON.parse(JSON.stringify(S)))))),o=n.objs.find(o=>o.id===960);return [o.x,o.y,JSON.stringify(o.plot)===JSON.stringify(W.obj('g960').plot),o.plot.c,o.plot.n,n.bag,n.hold,n.seed,'astray' in o,n.fixes,n.v]`), [...C, true, 'apple', 2, { apple: 3, treebed: 1 }, { apple: 2 }, 'apple', false, [], 7]);
  await orchard({}, `S.objs=S.objs.filter(o=>o.k!=='treebed');delete S.up.apple;delete S.tech.apple;S.seed='grapes';S.plots[0]={c:'grapes',g:.4,m:.5,s:1,n:3};`);
  ok('a v7 farm from before the orchard opens as it was', await ev(`const n=V.merge(JSON.parse(JSON.stringify(S)));return [n.plots[0],n.seed,n.fixes,n.rooms.length]`), [{ c: 'grapes', g: .4, m: .5, s: 1, n: 3 }, 'grapes', [], 6]);
  const heal = (name, more, look, want) => orchard(drop).then(() => ev(`const d=JSON.parse(JSON.stringify(S)),o=d.objs.find(o=>o.id===960);${more}const a=V.merge(d),b=V.merge(JSON.parse(JSON.stringify(a))),t=a.objs.find(o=>o.id===960);return [${look},b.fixes]`)).then(r => ok('damaged: ' + name, r, [...want, []]));
  await heal('lettuce in a tree bed is taken out, the bed stays', `o.plot.c='lettuce';`, `t.plot.c,t.plot.n??0,a.fixes`, [null, 0, []]);
  await heal('a tree in a garden bed, a pot and a deep bed is taken out, also a withered one', `d.plots[0]={c:'apple',g:1,m:1,n:4};d.plots[1]={c:null,x:'apple',g:0,m:0};d.objs.push({id:971,k:'pot',x:350,y:340,w:8,h:8,plot:{c:'apple',g:.4,m:1}},{id:972,k:'deepbed',x:360,y:310,w:24,h:16,plot:{c:'apple',g:.4,m:1}});`, `[a.plots[0].c,a.plots[0].n??0,a.plots[1].x,...a.objs.filter(o=>o.id>970).map(o=>o.plot.c)],a.fixes`, [[null, 0, null, null, null], []]);
  await heal('a wrong size, support and numbers', `o.w=7;o.h=90;o.plot.s=1;o.plot.g=9;o.plot.m='x';`, `[t.w,t.h,t.plot.s??0,t.plot.g,t.plot.m]`, [[24, 24, 0, 1, 0]]);
  const WAITS = 'A tree bed does not stand inside a large glass dome. Its tree waits until you move the bed into one.';
  await heal('a bed outside the dome stays, and is told once', `o.x=350;o.y=320;`, `[t.x,t.y,t.plot.c,t.astray],a.fixes`, [[350, 320, 'apple', 1], [WAITS]]);
  await heal('a dome that lost a part for good leaves its tree', `d.rooms=d.rooms.map(r=>r[0]===9&&r[1]===5?[9,5]:r);`, `[t.plot.c,t.plot.n,t.astray],a.fixes.includes(${JSON.stringify(WAITS)}),a.fixes.length`, [['apple', 2, 1], true, 2]);
  await heal('a dome that is mended keeps the bed at home', `d.rooms=d.rooms.filter(r=>r[0]!==9||r[1]!==5);`, `[t.plot.c,t.astray??0],a.fixes.includes(${JSON.stringify(WAITS)})`, [['apple', 0], false]);
  await orchard({ c: 'apple', g: .5, m: 0, h: 1 }, `S.up.drip=1;S.rooms=S.rooms.map(r=>r[2]==='bigdome'?[r[0],r[1],'green']:r);`);
  ok('outside a dome a tree waits: no growth, no water, no lamp, and it does not wither', await ev(`const p=W.obj('g960').plot,run2=t=>{for(let i=0;i<2000;i++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;M.sim(.25);}};run2(60);run2(540);return [p.c,p.g,p.h??1,S.tankw.wtank,gm.wants.lamps]`), ['apple', .5, 1, 12, 0]);
  ok('its menu and the pointer say so', [await hover(), await ev(`return U.statsOf('g960').rows.find(r=>r[0]==='Waits')`)], ['Apples, 50% grown, no water, waits for a large glass dome', ['Waits', 'Move it into a large glass dome']]);
  await ev(`W.obj('g960').plot={c:null,g:0,m:0};S.seed='apple'`); ok('and nothing new can be planted there', await ev(`const Q=await import('/js/plots.js');return Q.plantWhy(Q.spot('g960'),'apple')`), 'Move this tree bed into a large glass dome first');

  // ---- pictures ----
  const stages = [[null, {}], ['sapling', { c: 'apple', g: .1 }], ['leaf', { c: 'apple', g: .4 }], ['blossom', { c: 'apple', g: .8 }], ['ripe', { c: 'apple', g: 1 }], ['bare', { c: 'apple', g: .1, n: 1 }], ['leaf', { c: 'apple', g: .5, n: 1 }], ['blossom', { c: 'apple', g: .9, n: 1 }], ['withered', { c: null, x: 'apple' }]];
  ok('every moment has its picture', await ev(`const Q=await import('/js/plots.js');return ${JSON.stringify(stages.map(s => s[1]))}.map(p=>Q.treeStage(p)??null)`), stages.map(s => s[0]));
  await orchard(stages[4][1], `S.t=100;${bed(C[0] - 28, C[1] - 12, { ...stages[2][1], m: 1 }, 961)}${bed(C[0] + 28, C[1] - 12, { ...stages[3][1], m: 1 }, 962)}`); await look(...c8); await zoom(3); await sleep(300); await shot('orchard-day'); await ev(`S.t=600;S.power=S.core=20`); await sleep(300); await shot('orchard-night'); await zoom(2);
  ok('the icons of the project, the bed and the apple are the drawn ones', await ev(`const A=(await import('/js/orchard-art.js')).orchardSprites,R=await import('/js/tree.js');return [D.SPR.treebed===A.treebed,D.SPR.apple===A.apple,R.techIcon('apple')===D.ic('orchard')]`), [true, true, true]);

  // ---- help ----
  ok('the lesson suits a mouse and a finger', await ev(`const G=await import('/js/guide.js'),l=G.LES.find(l=>l[0]==='orchard'),r=[];for(const v of [false,true]){gm.touchy=v;const t=G.how(l[4]);r.push(t.includes(v?'press and hold':'right-click')&&t.includes('press 9')===!v&&!/[{}|]/.test(t));}gm.touchy=false;return r`), [true, true]);
  await ev(`U.panel('help')`);
  { const l = await ev(`const e=document.querySelector('#helpq');e.value='apple';e.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8))`); ok('the Field Guide finds it', ['les:orchard', 'crop:apple', 'rec:treebed', 'tech:apple', 'how:How crops grow'].filter(i => !l.includes(i)), []); }
  ok('the page of the crop tells the harvest and the price', await ev(`(await import('/js/field-guide.js')).guideCmd('open:crop:apple');U.hud();return document.querySelector('#helppage').textContent.includes('gives 3 at a time that sell for 28 coins each')`)); await sleep(100); await shot('orchard-guide'); await ev(`document.querySelector('#helpq').value='';U.panel(null)`);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await farm(D8, `gm.touchy=true;${ready}S.seed='apple';delete S.off.wtank;S.pos.wtank=[${24 + 56 * 6 + 12},${80 + 56 * 4 + 6}];W.applyPos();S.tankw={wtank:12};W.relayout();S.nid=960;`); await zoom(1.2); await ev(`U.panel('build');U.hud()`); await tap('[data-place="treebed"]');
  { const g = await at4(); await look((g[0] + c8[0]) / 2, (g[1] + c8[1]) / 2); await swipe(c8, g); ok('finger: it slides to the middle', [await at4(), await ev(`return gm.arrD.ok`)], [c8, true]); }
  await ev(`U.placeCtx('new')`); await sleep(100); await shot('orchard-phone-ghost'); await tap('[data-mv="1"]'); await ev(`run(20,()=>S.objs.length>1)`); ok('finger: ✓ builds it', await ev(`return [S.bag.treebed,W.obj('g960').k]`), [0, 'treebed']);
  await press(true); ok('finger: a tap plants', [(await tree()).c, await ev(`return S.cr`)], ['apple', 140]); await press(true); ok('finger: a tap waters', (await tree()).m > .9);
  await ev(`W.obj('g960').plot.g=1;document.querySelectorAll('.float').forEach(e=>e.remove())`); await press(true); ok('finger: a tap picks three', await ev(`return S.bag.apple`), 3);
  await menu(true); await shot('orchard-phone-menu'); await tap('[data-cmd="cropAsk"]'); await sleep(450); await tap('[data-cmd="cropYes"]'); await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`); ok('finger: press and hold, Clear', (await tree()).c, null);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
