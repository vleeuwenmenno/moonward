// Slim planters and plant pots, in headless Chromium: research, printing, placing, turning, crops, water, light, signs, saving, being away, phone.
// node tests/planters.mjs [screenshot folder]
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

// how far 'press' goes for a planter: g followed by its number
const plant = (id, k, x, y, turned, crop = {}) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${k === 'pot' ? 8 : turned ? 8 : 24},h:${k === 'pot' ? 8 : turned ? 24 : 8},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const box = id => ev(`const r=W.item('${id}');return r&&[r.x,r.y,r.w,r.h]`);
// the whole life of a crop in a planter
const life = async (id, finger) => {
  const r = [], see = () => ev(`const p=W.obj('${id}').plot;return [p.c,p.m>0,S.bag.lettuce||0]`);
  await press(id, finger); r.push(await see());
  await press(id, finger); r.push(await see());
  await ev(`const p=W.obj('${id}').plot;for(let n=0;n<400&&p.g<1;n++){S.power=20;S.air=S.bar=1;S.t=60;p.m=1;M.sim(1);}`);
  await press(id, finger); r.push(await see());
  return r;
};
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- research and printing ----
  await farm(ROOMS, WALL);
  ok('they come with Garden beds, and the first bed stays free', await ev(`const K=()=>['beds','slim','pot'].map(D.known),r=[];S.tech={};for(let i=0;i<4;i++)S.off['p'+i]=1;r.push(K());delete S.off.p0;r.push(K());S.tech={beds:1};r.push(K());return r`), [[true, false, false], [false, false, false], [true, true, true]]);
  await ev(`S.tech={beds:1};S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 10},${Y0 + 12}];W.applyPos();W.relayout();S.mat={ironbar:5};S.bag={};Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 34}});U.panel('craft')`);
  for (const k of ['slim', 'pot']) { await click(`[data-x="pick:${k}"]`); await click(`[data-craft="${k}"]`); await ev(`for(let i=0;i<400&&S.job;i++){S.power=20;M.sim(.1);}`); }
  ok('the base printer makes both, from iron plates only', await ev(`return [S.out.slim,S.out.pot,S.mat.ironbar||0]`), [1, 1, 0]);
  ok('they go from the printer to the backpack like anything else', await ev(`for(const k of ['slim','pot'])U.xfer('out','bag',k,1);U.panel(null);return [S.bag.slim,S.bag.pot,D.maxN('pot','bag'),D.BOX.chest.ok('pot')||D.canStore('pot')]`), [1, 1, 1, true]);

  // ---- placing with the mouse ----
  await click('#bbuild'); await click('[data-place="slim"]');
  ok('Build shows the ghost of a slim planter in a free place', await ev(`return [gm.arr,gm.arrD.ok,gm.NEW.w,gm.NEW.h,S.bag.slim]`), [true, true, 24, 8, 1]);
  ok('the line at the top says how to turn it', await ev(`return document.querySelector('#goal').textContent.includes('R turns it')`));
  await ev(`I.dragItem(${X0 + 84},${Y0 + 28})`); const flat = await box('new'); await key('r');
  ok('R turns it around its middle', await box('new'), [flat[0] + 8, flat[1] - 8, 8, 24]); await click('[data-mv="turn"]'); ok('the button turns it back', await box('new'), flat);
  await click('[data-mv="0"]'); ok('✕ costs nothing', await ev(`return [gm.arr,gm.NEW,S.bag.slim,S.objs.length]`), [false, null, 1, 0]);
  await ev(`I.startPlace('slim');I.dragItem(${X0 + 84},${Y0 + 28})`); await key('r'); await click('[data-mv="1"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`);
  ok('✓ and the astronaut puts it down, turned', await ev(`const o=S.objs[0];return [o.k,o.w,o.h,o.plot,S.bag.slim]`), ['slim', 8, 24, { c: null, g: 0, m: 0 }, 0]);
  await ev(`I.startPlace('pot')`); ok('a pot has no way to turn', await ev(`const a=[!!document.querySelector('[data-mv="turn"]'),gm.arrD.ok];I.turnNew();return [...a,gm.NEW.w,gm.NEW.h,document.querySelector('#goal').textContent.includes('turns')]`), [false, true, 8, 8, false]);
  await click('[data-mv="1"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`); ok('and is put down too', await ev(`return [S.objs.length,S.objs[1].k,S.bag.pot]`), [2, 'pot', 0]);

  // ---- small and narrow places ----
  for (const z of ['E', 'W', 'N', 'S']) {
    await farm([[6, 4]], [6, 4, z], `delete S.off.p0;S.off.p0=1;S.bag={bed:1,wtank:1,slim:1,pot:1};I.startPlace('bed');I.endMove(true);I.startPlace('wtank');I.endMove(true)`);
    ok(`airlock ${z}: a pot still fits beside the first bed and the tank`, await ev(`I.startPlace('pot');const a=[gm.arr,gm.arrD.ok];I.endMove(false);return a`), [true, true]);
  }
  for (const [name, kind, turn, size] of [['west to east', 'tube', 0, [24, 8]], ['north to south', 'tube', 1, [8, 24]]]) {
    const rooms = turn ? [[6, 3], [6, 4, kind, turn], [6, 5]] : [[5, 4], [6, 4, kind, turn], [7, 4]];
    await farm(rooms, turn ? [6, 3, 'N'] : [5, 4, 'W'], `Object.assign(M.P,{x:${X0 + 28},y:${Y0 + 28}});S.bag={slim:2,bed:1};`);
    ok(`a slim planter leaves a way through a tube ${name}, on either side`, await ev(`const w=${size[0]},h=${size[1]},l=[];for(let x=${X0};x<=${X0 + 56 - size[0]};x+=4)for(let y=${Y0};y<=${Y0 + 56 - size[1]};y+=4)if(W.fitsOut({k:'slim',x,y,w,h}))l.push(${turn ? 'x' : 'y'});return new Set(l).size>1`), true);
    await ev(`Object.assign(M.P,{x:${turn ? X0 + 28 : X0 - 28},y:${turn ? Y0 - 28 : Y0 + 28}})`);
    ok('from the airlock side one may go across it, but not when it would shut off something behind it', await ev(`const w=${size[1]},h=${size[0]},any=()=>{for(let x=${X0};x<=${X0 + 56 - size[1]};x+=4)for(let y=${Y0};y<=${Y0 + 56 - size[0]};y+=4)if(W.fitsOut({k:'slim',x,y,w,h}))return true;return false;};const empty=any();${plant(9, 'pot', ...(turn ? [X0 + 24, Y0 + 80] : [X0 + 80, Y0 + 24]))}const r=[empty,any()];S.objs=[];W.relayout();return r`), [true, false]);
    ok('Build finds a place there by itself', await ev(`I.startPlace('slim');const a=gm.arrD.ok;I.endMove(false);return a`));
  }
  // ---- never locked in ----
  // walks out through the airlock from where the astronaut stands, and puts them back
  const leave = () => ev(`const P=M.P,s=[P.x,P.y];M.addTask({k:'go',x:gm.LK.ex+gm.LK.dx*50,y:gm.LK.ey+gm.LK.dy*50});for(let i=0;i<2400&&(P.cur||P.queue.length||P.lock);i++){S.power=20;S.air=S.bar=1;gm.oxy=90;M.update(1/30);}const out=!W.indoors(P.x,P.y);Object.assign(P,{x:s[0],y:s[1],suit:0,lock:null,path:[],queue:[],cur:null});return out`);
  const said = async sel => { await ev(`document.querySelectorAll('.float').forEach(e=>e.remove())`); await click(sel); return ev(`return [...document.querySelectorAll('.float')].map(e=>e.textContent)`); };
  const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`), LOCKED = 'This would lock you in';
  // presses Build and ✓ until there is no free place left, and says how many were put down and whether the way out stayed open
  const fill = async (k, n, free) => { for (let i = 0; i < n; i++) { await click('#bbuild'); await click(`[data-place="${k}"]`); if (!await ev('return gm.arrD.ok')) { await click('[data-mv="0"]'); return [i, true]; } await click('[data-mv="1"]'); await done(); if (await ev(`return S.objs.length`) !== i + 1 || !await free()) return [i + 1, false]; } return [n, true]; };
  for (const [name, rooms, atLeast] of [['two rooms', ROOMS, 6], ['one room', [[6, 4]], 3], ['a round greenhouse', [[6, 4], [7, 4, 'gdome']], 6], ['a room behind a glass corridor', [[5, 4], [6, 4, 'gtube'], [7, 4]], 6]]) for (const k of ['pot', 'slim']) {
    await farm(rooms, [...rooms[0], 'W'], `S.bag={${k}:8}`); const [n, open] = await fill(k, 8, leave);
    ok(`${name}: Build and ✓ again and again with a ${k} never locks you in`, [n >= atLeast, open], [true, true]);
  }
  await farm(ROOMS, WALL, `S.lockOff=1;W.relayout();S.bag={pot:8}`);
  ok('nor in a base without an airlock', await fill('pot', 8, () => ev(`const P=M.P,s=[P.x,P.y],[x,y]=W.inCell();M.addTask({k:'go',x,y});for(let i=0;i<900&&(P.cur||P.queue.length);i++){S.power=20;M.update(1/30);}const d=Math.hypot(P.x-x,P.y-y);Object.assign(P,{x:s[0],y:s[1],path:[],queue:[],cur:null});return d<12`)), [8, true]);

  for (const glass of ['', 'g']) for (const turn of [0, 1]) for (const lockOff of [0, 1]) {
    const rooms = turn ? [[6, 3], [6, 4, glass + 'tube', 1], [6, 5]] : [[5, 4], [6, 4, glass + 'tube'], [7, 4]], name = `${glass ? 'glass' : 'plain'} tube ${turn ? 'north to south' : 'west to east'}${lockOff ? ', no airlock' : ''}`;
    const put = (along, across, w, h) => turn ? [X0 + across, Y0 + along, h, w] : [X0 + along, Y0 + across, w, h];
    await farm(rooms, turn ? [6, 3, 'N'] : [5, 4, 'W'], `S.lockOff=${lockOff};delete S.off.p0;W.relayout();`);
    const see = side => ev(`Object.assign(M.P,{x:${turn ? X0 + 28 : X0 + 28 + side * 56},y:${turn ? Y0 + 28 + side * 56 : Y0 + 28}});S.objs=[];const why=[],b=W.ITEMS.p0,bed=(x,y,w,h)=>{Object.assign(b,{x,y,w,h});why.push(W.lockWhy(()=>W.fits('p0')));const f=W.fits('p0');S.off.p0=1;W.rebuild();return f;},fit=(k,x,y,w,h)=>{const t=()=>W.fitsOut({k,x,y,w,h});why.push(W.lockWhy(t));return t();};
      const r=[bed(...${JSON.stringify(put(20, 16, 16, 24))})];delete S.off.p0;Object.assign(b,{x:${X0 + (turn ? 0 : -44)},y:${Y0 + (turn ? -44 : 0)}});S.off.p0=1;W.relayout();r.push(fit('slim',...${JSON.stringify(put(24, 16, 8, 24))}),fit('slim',...${JSON.stringify(put(16, 16, 24, 8))}));
      ${plant(3, 'pot', ...put(24, 16, 8, 8))}${plant(4, 'pot', ...put(24, 24, 8, 8))}r.push(fit('pot',...${JSON.stringify(put(24, 32, 8, 8))}));S.objs=[];delete S.off.p0;W.relayout();return [r,why]`);
    ok(`${name}: a turned bed, a slim planter or a third pot across it is fine from the near side`, await see(-1), [[true, true, true, true], ['', '', '', '']]);
    ok('and refused from the far side, where one along the wall is fine', await see(1), [[false, false, true, false], [LOCKED, LOCKED, '', LOCKED]]);
  }

  const TUBE = [[5, 4], [6, 4, 'gtube'], [7, 4]], TW = [5, 4, 'W'], far = `Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 28}});`;
  await farm(TUBE, TW, `${far}S.bag={slim:1,bed:1}`);
  await ev(`I.startPlace('slim');gm.arrD.ox=gm.NEW.w/2;gm.arrD.oy=gm.NEW.h/2;I.dragItem(${X0 + 28},${Y0 + 28});U.placeCtx('new')`); if (await ev(`return gm.NEW.w`) !== 8) await key('r');
  ok('✓ says why, keeps the ghost and costs nothing', [await box('new'), await said('[data-mv="1"]'), await ev(`return [gm.arr,S.bag.slim,S.objs.length]`)], [[X0 + 24, Y0 + 16, 8, 24], [LOCKED], [true, 1, 0]]);
  await shot('planters-locked'); await key('r'); await click('[data-mv="1"]'); await done(); ok('turned along the corridor it is built, and you still get out', [await ev(`return [S.bag.slim,S.objs.length]`), await leave()], [[0, 1], true]);
  await ev(`S.objs=[];W.relayout();${far}I.startPlace('bed');const r=W.ITEMS.p0;W.setTurn(r,1);r.x=r.y=0;gm.arrD.ox=8;gm.arrD.oy=12;I.dragItem(${X0 + 28},${Y0 + 28});U.placeCtx('p0')`);
  ok('a turned bed across it gets the same answer', [await box('p0'), await said('[data-mv="1"]'), await ev(`return gm.arr`)], [[X0 + 20, Y0 + 16, 16, 24], [LOCKED], true]);
  await click('[data-mv="0"]'); ok('and ✕ gives it back', await ev(`return [S.bag.bed,!!S.off.p0]`), [1, true]);
  await farm(TUBE, TW, `S.bag={slim:1};Object.assign(M.P,{x:${X0 + 44},y:${Y0 + 28}});document.querySelectorAll('.float').forEach(e=>e.remove());M.addTask({k:'build',kind:'slim',x:${X0 + 24},y:${Y0 + 16},w:8,h:24,i:'q'})`); await done();
  ok('a waiting build is checked again on arrival, and the planter stays in the backpack', await ev(`return [S.bag.slim,S.objs.length,[...document.querySelectorAll('.float')].map(e=>e.textContent)]`), [1, 0, [LOCKED]]);
  ok('outside, in the airlock or in a vehicle there is nothing to lock in', await ev(`const P=M.P,t=()=>W.fitsOut({k:'slim',x:${X0 + 24},y:${Y0 + 16},w:8,h:24}),r=[t()];P.in='buggy';r.push(t());P.in=null;P.x=gm.LK.ex-50;r.push(t());P.x=gm.LK.ex-10;r.push(W.inLock(P.x,P.y),t());return r`), [false, true, true, true, true]);
  const onto = x => ev(`S.objs=[];W.relayout();S.bag={slim:1};Object.assign(M.P,{x:${X0} + ${x},y:${Y0 + 28}});const ok=W.fitsOut({k:'slim',x:${X0 + 24},y:${Y0 + 16},w:8,h:24});M.addTask({k:'build',kind:'slim',x:${X0 + 24},y:${Y0 + 16},w:8,h:24,i:'q'});run(12,()=>!M.P.cur&&!M.P.queue.length);return [ok,S.objs.length,M.P.x<${X0 + 24}]`);
  ok('someone standing right there is pushed to the airlock side, or it is refused', [await onto(25), await onto(31)], [[true, 1, true], [false, 0, false]]);
  await farm(TUBE, TW, `${far}${plant(3, 'slim', X0 + 16, Y0 + 24, 0, { c: 'potato', g: .4, m: 1 })}I.startMove('g3')`);
  ok('turning or moving one across it is refused too', [await ev(`I.turnNew();return [W.item('g3').w,gm.arrD.ok]`), await said('[data-mv="1"]')], [[8, false], [LOCKED]]); await click('[data-mv="0"]');
  await farm(TUBE, TW, `S.wall=[{id:50,k:'window',at:[5,4,'N']},{id:51,k:'window',at:[5,4,'S']}];S.nid=60;W.relayout();I.startMove('w50');I.dragItem(${X0 - 28},${Y0 + 56});gm.arrD.ok=false;U.placeCtx('w50')`);
  ok('a window without room still says so', await said('[data-mv="1"]'), ['No room there']); await click('[data-mv="0"]');

  // farms from before this check can have someone locked in, with things growing in what is in the way
  const grown = { c: 'potato', g: .4, m: 1, h: .9 }, trapped = async objs => { await farm(TUBE, TW, `S.up.potato=1;${objs}${far}V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); await ev(`document.querySelector('#modal').style.display='none'`); return [await ev(`return M.P.x>${X0 + 56}`), await leave()]; };
  const menu = async (id, cmd) => { await ev(`U.openMenu('${id}')`); const t = await said(cmd); await done(); return [...t, ...await ev(`return [...document.querySelectorAll('.float')].map(e=>e.textContent)`)]; };
  ok('locked in by a slim planter, after a reload', await trapped(plant(3, 'slim', X0 + 24, Y0 + 16, 1, grown)), [true, false]);
  ok('it cannot be picked up while something grows, but that names Move', (await menu('g3', '#ctx [data-cmd="take"]')).includes('Harvest or clear this planter first, or use Move'));
  await ev(`S.bag={pot:1};I.startPlace('pot')`); ok('something new waits until the way is open, and says so', [await said('[data-mv="1"]'), await ev(`return S.bag.pot`)], [['You are locked in. Use Move on something in the way'], 1]); await click('[data-mv="0"]');
  await menu('g3', '[data-move="g3"]'); await click('[data-mv="turn"]'); await click('[data-mv="1"]');
  ok('Move and ↻ open the way and keep the crop', [await box('g3'), await ev(`const p=W.obj('g3').plot;return [p.c,p.g>=.4]`), await leave()], [[X0 + 16, Y0 + 24, 24, 8], ['potato', true], true]);
  ok('locked in by a row of pots, after a reload', await trapped([16, 24, 32].map((y, i) => plant(3 + i, 'pot', X0 + 24, Y0 + y, 0, { ...grown, c: 'lettuce' })).join('') + plant(6, 'pot', X0 + 16, Y0 + 16)), [true, false]);
  await menu('g3', '[data-move="g3"]'); await look(X0 + 28, Y0 + 28); await ev(`gm.arrD.ox=gm.arrD.oy=4;I.dragItem(${X0 - 20},${Y0 + 16});U.placeCtx('g3')`); await click('[data-mv="1"]');
  ok('a first move that does not open the way yet is allowed', [await box('g3'), await ev(`return gm.arr`), await leave()], [[X0 - 24, Y0 + 12, 8, 8], false, false]);
  await menu('g4', '[data-move="g4"]'); await ev(`gm.arrD.ox=gm.arrD.oy=4;I.dragItem(${X0 - 20},${Y0 + 40});U.placeCtx('g4')`); await click('[data-mv="1"]');
  ok('the second one does, and the crops are all there', [await leave(), await ev(`return S.objs.map(o=>o.plot.c)`)], [true, ['lettuce', 'lettuce', 'lettuce', null]]);

  await farm(ROOMS, WALL, `S.bag={slim:1,pot:1}`);
  ok('never outside, in a wall, on a belt or on something else', await ev(`const at=(k,x,y)=>W.fitsOut({k,x,y,w:k==='pot'?8:24,h:8}),r=[at('pot',${X0 + 68},${Y0 + 20}),at('pot',${X0 - 60},${Y0 + 20}),at('pot',${X0},${Y0 + 20}),at('slim',${X0 + 28},${Y0 - 4})];S.belts={[W.tileKey(${X0 + 69},${Y0 + 21})]:0};r.push(at('pot',${X0 + 68},${Y0 + 20}));S.belts={};${plant(3, 'pot', X0 + 68, Y0 + 20)}r.push(at('slim',${X0 + 60},${Y0 + 20}));return r`), [true, false, false, false, false, false]);
  ok('from outside it says to go in', await ev(`M.P.x=${X0 - 90};document.querySelectorAll('.float').forEach(e=>e.remove());I.startPlace('pot');return [gm.arr,[...document.querySelectorAll('.float')].some(e=>/inside/.test(e.textContent))||/inside/.test(gm.sayTx)]`), [false, true]);

  // ---- growing by hand ----
  await farm(ROOMS, WALL, `delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};${plant(3, 'slim', X0 + 60, Y0 + 12)}${plant(4, 'pot', X0 + 60, Y0 + 36)}${plant(5, 'pot', X0 + 68, Y0 + 36)}${plant(6, 'slim', X0 + 92, Y0 + 20, 1)}`);
  for (const [id, name] of [['g3', 'slim planter'], ['g6', 'turned slim planter'], ['g4', 'pot']]) { await ev(`S.bag={}`); ok(`mouse: plant, water and harvest in a ${name}`, await life(id), LIFE); }
  ok('pots side by side are each picked where you point, and so is the plant above it', await ev(`const k=(x,y)=>I.pick(${X0 + 60}+x,${Y0 + 36}+y)?.i;return [k(1,4),k(7,4),k(9,4),k(15,4),k(4,-4),k(12,-4),I.itemAt(${X0 + 69},${Y0 + 40})]`), ['g4', 'g4', 'g5', 'g5', 'g4', 'g5', 'g5']);
  await ev(`S.bag={};S.up.potato=S.up.strawberry=1;S.seed='potato';S.cr=100`); await press('g4'); await press('g3');
  ok('potatoes do not go in a pot and cost nothing there, a slim planter takes them', await ev(`return [W.obj('g4').plot.c,W.obj('g3').plot.c,S.cr]`), [null, 'potato', 95]);
  { const p = await spot(X0 + 64, Y0 + 40); await ev(`gm.panned=true`); await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await sleep(40); ok('and pointing at the pot says why', await ev(`return document.querySelector('#tip').textContent`), 'Potato needs deeper soil than a pot'); }
  ok('strawberries go in both', await ev(`S.seed='strawberry';W.obj('g3').plot.c=null;return [M.plantAt('g4','strawberry'),M.plantAt('g3','strawberry')]`), [true, true]);

  // ---- the same crop costs the same everywhere, it only takes longer ----
  await farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 76},${Y0 + 24}];W.applyPos();delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();${plant(3, 'slim', X0 + 60, Y0 + 12)}${plant(4, 'pot', X0 + 60, Y0 + 40)}`);
  const cost = `const cost=(i,t,drip)=>{const P=await0,q=P.spot(i),o={};for(const s of P.spots())Object.assign(s.p,{c:null,g:0,m:0,h:1,x:null,l:1,d:s.i===q.i?1:0});q.p.c='potato';S.up.drip=drip;S.tankw={wtank:12};let lamp=0,dripE=0,n=0;for(;q.p.g<1&&n<4000;n++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;if(!drip&&q.p.m<=0){q.p.m=1;o.w=(o.w||0)+1;}M.sim(.25);lamp+=(gm.wants.lamps||0)*.25;dripE+=(gm.wants.drip||0)*.25;}return {s:Math.round(n/4),w:drip?0:o.w,lamp:Math.round(lamp*10)/10,drip:Math.round(dripE*10)/10};};`;
  const night = await ev(`const await0=await import('/js/plots.js');${cost}return [0,'g3','g4'].map(i=>cost(i,D.DAY+180,0))`);
  ok('hand care in the dark: 1, 1.5 and 2 times as long, with the same water and light', night, [{ s: 120, w: 2, lamp: 8.4, drip: 0 }, { s: 180, w: 2, lamp: 8.4, drip: 0 }, { s: 240, w: 2, lamp: 8.4, drip: 0 }]);
  ok('and drip irrigation costs the same per crop as well', await ev(`const await0=await import('/js/plots.js');${cost}return [0,'g3','g4'].map(i=>cost(i,60,1)).map(c=>[c.s,c.drip])`), [[120, 1.2], [180, 1.2], [240, 1.2]]);
  ok('drip irrigation takes water from the nearest tank and can be switched off for each planter', await ev(`S.up.drip=1;S.t=60;S.power=20;const go=d=>{S.tankw={wtank:12};Object.assign(W.obj('g4').plot,{c:'lettuce',g:0,m:0,d});for(const i of ['g3'])W.obj(i).plot.c=null;S.plots[0].c=null;S.power=20;S.bar=S.air=1;M.sim(.1);return [Math.round(S.tankw.wtank),W.obj('g4').plot.m>0];};return [go(1),go(0)]`), [[11, true], [12, false]]);
  ok('without a lamp or power nothing grows at night, and the forecast knows the lamps', await ev(`S.up.drip=0;S.t=D.DAY+180;const p=W.obj('g3').plot,go=(l,off)=>{Object.assign(p,{c:'lettuce',g:0,m:1,l});S.power=off?0:20;S.core=S.power;gm.cut=!!off;S.air=S.bar=1;M.sim(.5);return p.g>0;};const r=[go(1),go(0),go(1,1)];S.power=S.core=20;gm.cut=false;return r`), [true, false, false]);
  ok('a greenhouse helps them by day', await ev(`S.t=60;const p=W.obj('g3').plot,go=()=>{Object.assign(p,{c:'lettuce',g:0,m:1,l:1});S.air=S.bar=1;S.power=20;M.sim(1);return p.g;};const a=go();S.rooms[1][2]='green';W.relayout();const b=go();S.rooms[1].length=2;W.relayout();return Math.round(b/a*100)`), 150);

  // ---- withering ----
  ok('without water they wither after a minute of thirst, are lost, and can be cleared', await ev(`const p=W.obj('g4').plot;Object.assign(p,{c:'strawberry',g:.5,m:0,h:1,dry:0,dark:0,x:null});const r=[];S.t=60;const go=n=>{for(let i=0;i<n*4;i++){S.t=60;S.power=20;S.air=S.bar=1;M.sim(.25);}};go(50);r.push(p.h,p.w);go(30);r.push(p.h<1,p.w);const T=M.trouble(p);go(200);r.push(p.c,p.x,T);return r`), [1, 0, true, 1, null, 'strawberry', ['water']]);
  await press('g4'); ok('a click clears it', await ev(`const p=W.obj('g4').plot;return [p.c,p.x]`), [null, null]);
  ok('no air hurts at once, and the planter recovers when it is back', await ev(`const p=W.obj('g3').plot;Object.assign(p,{c:'lettuce',g:.1,m:1,h:1,dry:0,dark:0});S.bar=S.air=.2;S.setbar=0;for(let i=0;i<40;i++)M.tend('g3',.25);const low=p.h;S.bar=S.air=1;S.setbar=1;for(let i=0;i<200;i++)M.tend('g3',.25);return [low<1,p.h]`), [true, 1]);

  // ---- signs: every one readable, and clear about which plant it means ----
  const dry = { c: 'lettuce', g: .8, m: 0 }, signs = `const Q=await import('/js/render.js'),H=await import('/js/core.js');S.power=20;S.air=S.bar=1;S.t=60;const l=Q.signs(),hits=l.flatMap((a,i)=>l.slice(i+1).filter(b=>H.over(a.box,b.box)).map(b=>[a.i,b.i])),own=l.filter(s=>s.small).every(s=>s.box.x>=s.r.x&&s.box.y>=s.r.y&&s.box.x+s.box.w<=s.r.x+s.r.w&&s.box.y+s.box.h<=s.r.y+s.r.h);`;
  const pots = (n, x, y, from, step = 8) => Array.from({ length: n }, (_, i) => plant(from + i, 'pot', x + i % 4 * step, y + (i >> 2) * 8, 0, dry)).join('');
  await farm(ROOMS, WALL, plant(3, 'pot', X0 + 28, Y0 + 28, 0, dry) + plant(4, 'slim', X0 + 72, Y0 + 28, 0, dry));
  ok('a planter on its own has the same sign as a bed', await ev(`${signs}return [l.map(s=>s.small),l.map(s=>s.box.w),hits]`), [[false, false], [14, 14], []]);
  await farm(ROOMS, WALL, pots(8, X0 + 12, Y0 + 20, 3) + plant(20, 'slim', X0 + 64, Y0 + 12, 1, dry) + plant(21, 'slim', X0 + 72, Y0 + 12, 1, dry) + plant(22, 'slim', X0 + 84, Y0 + 32, 0, dry) + plant(23, 'slim', X0 + 84, Y0 + 40, 0, dry));
  ok('side by side each has a small mark on its own front, and none overlap', await ev(`${signs}return [l.length,l.every(s=>s.small),own,hits]`), [12, true, true, []]);
  await farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 24},${Y0 + 32}];W.applyPos();Object.assign(S.plots[0],${JSON.stringify(dry)});` + plant(3, 'pot', X0 + 60, Y0 + 32, 0, dry));
  ok('a bed keeps its large sign', await ev(`${signs}return l.map(s=>[s.i,s.small])`), [[0, false], ['g3', false]]);
  await ev(plant(4, 'pot', X0 + 32, Y0 + 20, 0, dry)); ok('unless that would cover a pot that needs help', await ev(`${signs}return [l.map(s=>[s.i,s.small]),own,hits]`), [[['g3', false], [0, true], ['g4', true]], true, []]);
  ok('a healthy neighbour has no mark, and nothing is said about an empty one', await ev(`W.obj('g4').plot.m=1;W.obj('g3').plot.c=null;${signs}return l.map(s=>s.i)`), [0]);
  await farm(ROOMS, WALL, pots(4, X0 + 12, Y0 + 24, 3) + `for(const o of S.objs)Object.assign(o.plot,{h:.5,l:0});`);
  ok('a small mark stays inside its own pot, and shows each trouble in turn', await ev(`const Q=await import('/js/render.js'),H=await import('/js/core.js'),c=H.cv.getContext('2d'),f=c.fillRect,seen=new Set(),K=['water','bulb'];S.t=D.DAY+180;S.air=S.bar=1;S.objs=S.objs.slice(0,2);let out=0;const l=Q.signs();for(const t of [.5,2.5]){gm.clock=t;const px=new Map();c.fillRect=function(x,y,w,h){if(!S.objs.some(o=>x>=o.x&&y>=o.y&&x+w<=o.x+8&&y+h<=o.y+8))out++;for(let i=0;i<w;i++)for(let j=0;j<h;j++)px.set((x+i)+','+(y+j),c.fillStyle);};try{Q.plotSigns();}finally{delete c.fillRect;}seen.add([...px].sort().join());}return [l.map(s=>s.w),out,seen.size]`), [[['water', 'bulb'], ['water', 'bulb']], 0, 2]);

  // ---- moving, picking up, menu ----
  await farm(ROOMS, WALL, `${plant(3, 'slim', X0 + 60, Y0 + 20, 0, { c: 'potato', g: .4, m: .7, h: .8, l: 0, d: 2 })}${plant(4, 'pot', X0 + 60, Y0 + 40)}Object.assign(M.P,{x:${X0 + 72},y:${Y0 + 28}})`);
  await ev(`window.__was=JSON.stringify(W.obj('g3').plot);U.openMenu('g3')`); await click('[data-move="g3"]'); await ev(`run(5,()=>gm.arr)`); await key('r'); await click('[data-mv="turn"]'); await click('[data-mv="turn"]'); await click('[data-mv="1"]');
  ok('a planted planter is turned from its menu and keeps its crop and switches', await ev(`const o=W.obj('g3');return [o.w,o.h,JSON.parse(window.__was).c===o.plot.c,o.plot.l,o.plot.d]`), [8, 24, true, 0, 2]);
  const was = await box('g3'); await ev(`I.startMove('g3');I.turnNew();I.dragItem(${X0 + 84},${Y0 + 40});V.save()`);
  ok('a save during a move keeps the old place', await ev(`const o=JSON.parse(localStorage.moonfarm_1).objs.find(o=>o.id===3);return [o.x,o.y,o.w,o.h]`), was);
  await click('[data-mv="0"]'); ok('✕ puts it back exactly', await box('g3'), was);
  ok('no pick up while something grows', await ev(`U.use('g3','take');const a=S.objs.length;Object.assign(W.obj('g3').plot,{c:null,x:'potato'});U.use('g3','take');return [a,S.objs.length,S.bag.slim||0]`), [2, 2, 0]);
  ok('empty ones go back in the backpack', await ev(`W.obj('g3').plot.x=null;U.use('g3','take');U.use('g4','take');return [S.objs.length,S.bag.slim,S.bag.pot]`), [0, 1, 1]);
  await ev(`${plant(4, 'pot', X0 + 60, Y0 + 28)}S.up.drip=1;U.openMenu('g4')`);
  ok('the menu tells what a pot is for', await ev(`return [document.querySelector('#cstat').textContent,[...document.querySelectorAll('#ctx [data-sw]')].map(b=>b.dataset.sw)]`), ['PotNothing plantedCrops take2x as longFitsLettuce, Strawberry, Herbs, Tomato, Wheat'.replace('Pot', 'Plant pot'), ['lamp:g4', 'drip:g4']]);
  await click('[data-sw="lamp:g4"]'); await ev(`run(3)`); ok('and switches its lamp', await ev(`return W.obj('g4').plot.l`), 2);
  ok('it takes no cable or belt, and is no grid of its own', await ev(`U.hideCtx();const o=W.obj('g4');return [W.plugs(o),W.nodeAt(o.x+4,o.y+4),gm.NETS.length,I.beltOK(W.tileKey(o.x+4,o.y+4))]`), [false, 'base', 0, false]);
  ok('a room with a planter in it cannot be taken away', await ev(`S.worn.pack2=1;return U.deconWhy('room:7,4')`), 'Move any chests, planters, grow lights, farm machines or beacons out of this room first');
  ok('passing out does not cost you planters', await ev(`return [D.keeps('slim'),D.keeps('pot'),D.keeps('chest')]`), [true, true, false]);

  // ---- saving and being away ----
  await farm(ROOMS, WALL, `${plant(3, 'slim', X0 + 60, Y0 + 12, 1, { c: 'potato', g: .4, m: .7, h: .8, l: 0 })}${plant(4, 'pot', X0 + 72, Y0 + 40, 0, { x: 'lettuce' })}V.save()`);
  const saved = await ev(`return JSON.stringify([S.objs,S.plots])`);
  await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100);
  ok('planters and crops come back from a save', await ev(`const [a,b]=JSON.parse(${JSON.stringify(saved)}),o=S.objs;return [o.map(q=>[q.k,q.x,q.y,q.w,q.h,q.plot.c,q.plot.x||null,q.plot.l??1]),S.plots.length,o[0].plot.g>=.4]`), [[['slim', X0 + 60, Y0 + 12, 8, 24, 'potato', null, 0], ['pot', X0 + 72, Y0 + 40, 8, 8, null, 'lettuce', 1]], 12, true]);
  await zoom(2);
  ok('a farm from before planters loads unchanged', await ev(`const f=V.fresh();f.plots[2]={c:'potato',g:.3,m:.2,h:.9,l:2};f.pos={p2:[400,320,1]};const t=JSON.stringify(f);const g=V.merge(JSON.parse(t));return JSON.stringify({...g})===t&&g.fixes.length===0`));
  ok('a list in the place of a crop becomes an empty place, and what is planted there is kept by the next save', await ev(`const f=V.fresh();f.objs=['slim','pot','deepbed'].map((k,i)=>({id:i+1,k,x:1,y:2,w:8,h:8,plot:[]}));f.plots[0]=[];f.plots[1]=null;const again=s=>V.merge(JSON.parse(JSON.stringify(s))),all=s=>[...s.objs.map(o=>o.plot),s.plots[0],s.plots[1]],m=again(f),was=all(m).map(p=>[p.c,p.g,p.m]);for(const p of all(m))Object.assign(p,{c:'lettuce',g:.5,m:1});return [was,all(again(m)).map(p=>[p.c,p.g,p.m])]`), [Array(5).fill([null, 0, 0]), Array(5).fill(['lettuce', .5, 1])]);
  ok('a damaged planter stays, without the damage', await ev(`const f=V.fresh();f.objs=[{id:1,k:'pot',x:1,y:2,w:99,h:3},{id:2,k:'slim',x:1,y:2,w:8,h:24,plot:{c:'__proto__',g:'x',m:9,l:7}},{id:3,k:'slim',x:0,y:0,w:24,h:8,plot:{c:'lettuce',g:.5,m:null,h:-3}}];return V.merge(JSON.parse(JSON.stringify(f))).objs.map(o=>[o.w,o.h,o.plot])`), [[8, 8, { c: null, g: 0, m: 0 }], [8, 24, { c: null, g: 0, m: 1 }], [24, 8, { c: 'lettuce', g: .5, m: 0, h: 0 }]]);
  await farm(ROOMS, WALL, `delete S.off.p0;${plant(3, 'slim', X0 + 60, Y0 + 12, 0, { c: 'lettuce', g: 0, m: 1 })}${plant(4, 'pot', X0 + 60, Y0 + 40, 0, { c: 'lettuce', g: 0, m: 1 })}${plant(5, 'pot', X0 + 80, Y0 + 40)}`);
  ok('away: they grow at their own pace, do not wither, and are reported', await ev(`S.t=10;const l=M.catchUp(300),a=W.obj('g3').plot,b=W.obj('g4').plot;return [a.g,b.g,a.h??1,l.filter(t=>/bed|planter/.test(t))]`), [1, 1, 1, ['2 planters are ready to harvest.', '2 beds and planters are empty.']]);
  ok('away: a dry one waits', await ev(`Object.assign(W.obj('g4').plot,{c:'strawberry',g:0,m:1,h:1});S.t=10;const l=M.catchUp(300),p=W.obj('g4').plot;return [p.c,p.g<1,p.m,l.includes('1 planter is waiting for water.')]`), ['strawberry', true, 0, true]);
  { const t = await ev(`S.objs=[];for(let i=0;i<120;i++)S.objs.push({id:100+i,k:'pot',big:0,x:${X0}+i%12*8,y:${Y0}+(i/12|0)*8,w:8,h:8,e:0,dust:0,plot:{c:'strawberry',g:0,m:1}});W.relink();const go=()=>{S.t=10;for(const o of S.objs)Object.assign(o.plot,{g:0,m:1});const a=performance.now();M.catchUp(28800);return performance.now()-a;};return go()`); console.log(`     eight hours away with 120 pots: ${(t / 1000).toFixed(2)} s`); ok('many planters stay quick to catch up', t < 4000); }

  // ---- help ----
  // the rows of the list itself: the text above it repeats what was typed, so that proves nothing
  const guideRows = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8))`);
  const lacks = async (q, ids) => { const l = await guideRows(q); return ids.filter(i => !l.includes(i)); };
  await ev(`U.panel('help')`);
  for (const [q, top, ids] of [['slim planter', 'rec:slim', ['les:planters', 'tech:beds', 'how:How crops grow', 'rec:drip']], ['plant pot', 'rec:pot', ['les:planters', 'tech:beds', 'how:How crops grow', 'crop:potato']], ['corridor planter', 'rec:slim', ['les:planters', 'les:glass', 'rec:gtube', 'how:How crops grow']]])
    ok(`the Field Guide finds "${q}": its recipe first, with the lesson, research and explanation`, [(await guideRows(q))[0], await lacks(q, ids)], [top, []]);
  ok('nothing is found for a word that is on no page', await guideRows('qqqqzz'), []);
  await guideRows(''); await click('[data-x="fg:cat:Recipes"]'); ok('both are among the recipes that need iron plates', await lacks('iron plate', ['rec:slim', 'rec:pot']), []); await click('[data-x="fg:cat:All"]'); await guideRows('');
  const onPage = id => ev(`(await import('/js/field-guide.js')).guideCmd('open:${id}');const p=document.querySelector('#helppage');return {text:p.textContent,links:[...p.querySelectorAll('[data-x^="fg:go:"]')].map(b=>b.dataset.x.slice(6))}`);
  { const p = await onPage('crop:potato'); ok('the potato page says where it grows and that a pot is too shallow, and links to the garden bed', [p.text.includes('Grows in a garden bed or a slim planter. A pot is too shallow.'), /{|\|/.test(p.text), p.text.includes('a bed or planter to plant'), p.links.includes('rec:beds'), p.links.includes('rec:cot')], [true, false, true, true, false]); }
  ok('only roots say that a pot is too shallow, and every crop but grapes and apples fits the others', await ev(`const L=await import('/js/plots.js'),F=await import('/js/field-guide.js'),deep=D.KEYS.filter(k=>L.cropWhy(L.SOIL.pot,k)&&!D.CROPS[k].vine&&!D.CROPS[k].tree),said=D.KEYS.filter(k=>{F.guideCmd('open:crop:'+k);return document.querySelector('#helppage').textContent.includes('A pot is too shallow');});return [deep,said,D.KEYS.filter(k=>L.cropWhy(L.SOIL.slim,k)||L.cropWhy(L.SOIL.bed,k)||L.cropWhy(L.SOIL.deepbed,k))]`), [['potato', 'carrot'], ['potato', 'carrot'], ['grapes', 'apple']]);
  { const l = (await onPage('les:planters')).links; ok('their lesson links to both, to the garden bed and not to the bed to sleep in', [...['rec:slim', 'rec:pot', 'rec:beds', 'rec:cot'].map(i => l.includes(i))], [true, true, true, false]); }
  await ev(`U.panel(null)`); await ev(`U.panel('missions');I.startMove('p0')`); ok('moving a bed closes the Missions window', await ev(`return [gm.arr,U.isOn('missions')]`), [true, false]); await ev(`I.endMove(false)`);

  // ---- how it looks: every stage, flat, turned and in pots ----
  const Y1 = Y0 + 112;
  const show = () => { const st = [{}, { c: 'lettuce', g: .1, m: 1 }, { c: 'lettuce', g: 1, m: 1 }, { c: 'potato', g: .7, m: 1 }, { c: 'potato', g: 1, m: 1 }, { c: 'strawberry', g: .8, m: 0, h: .6 }, { c: 'strawberry', g: 1, m: 1 }, { x: 'lettuce' }]; let n = 10, s = '';
    st.forEach((c, i) => { s += plant(n++, 'slim', X0 + 12 + i % 4 * 34, Y1 + 14 + (i >> 2) * 20, 0, c) + plant(n++, 'slim', X0 + 14 + i * 16, Y1 + 56, 1, c); if (c.c !== 'potato') s += plant(n++, 'pot', X0 + 14 + i * 16, Y1 + 92, 0, c); }); return s; };
  await farm([[6, 6], [7, 6], [8, 6], [6, 7], [7, 7], [8, 7]], [6, 6, 'W'], show() + `delete S.off.p0;S.pos.p0=[${X0 + 136},${Y1 + 88}];Object.assign(S.plots[0],{c:'lettuce',g:1,m:1});W.applyPos();W.relayout();Object.assign(M.P,{x:${X0 + 150},y:${Y1 + 24}});gm.paused=true`); await zoom(3.4); await look(X0 + 84, Y1 + 40); await sleep(250); await shot('planters-day');
  await ev(`gm.paused=false;S.t=D.DAY+240;S.power=S.core=20`); await sleep(200); await ev(`gm.paused=true`); await shot('planters-night'); await ev(`gm.paused=false`);
  await farm([[5, 6], [6, 6, 'tube', 0], [7, 6]], [5, 6, 'W'], `S.bag={slim:1};${plant(3, 'slim', X0 + 16, Y1 + 16, 0, { c: 'strawberry', g: 1, m: 1 })}${plant(4, 'pot', X0 + 64, Y1 + 12, 0, { c: 'lettuce', g: 1, m: 1 })}Object.assign(M.P,{x:${X0 + 28},y:${Y1 + 36}});I.startPlace('slim')`); await zoom(3); await look(X0 + 28, Y1 + 28); await ev(`U.placeCtx('new')`); await sleep(150); await shot('planters-tube'); await ev(`I.endMove(false)`);
  await ev(`S.bag={slim:1,pot:1};U.panel('build')`); await sleep(80); await shot('build'); await ev(`U.panel(null)`);

  const S1 = Y0 + 56 * 6, thirsty = { c: 'strawberry', g: .8, m: 0, h: .8 }, crowd = pots(8, X0 + 12, S1 + 24, 3) + plant(20, 'slim', X0 + 64, S1 + 16, 1, thirsty) + plant(21, 'slim', X0 + 72, S1 + 16, 1, dry) + plant(22, 'pot', X0 + 96, S1 + 28, 0, dry) + plant(23, 'slim', X0 + 124, S1 + 28, 0, dry);
  await farm([[6, 10], [7, 10], [8, 10]], [6, 10, 'W'], crowd + `Object.assign(M.P,{x:${X0 + 50},y:${S1 + 44}})`); await zoom(3.4); await look(X0 + 84, S1); await sleep(250); await shot('planters-signs');
  await ev(`S.t=D.DAY+240;S.power=S.core=0;gm.cut=true;gm.paused=false`); await sleep(200); await shot('planters-signs-dark'); await ev(`S.power=S.core=20;gm.cut=false`);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await farm([[6, 6]], [6, 6, 'E'], `gm.touchy=true;S.bag={slim:1,pot:1,wtank:1};I.startPlace('wtank');I.endMove(true);S.tankw={wtank:12}`); await zoom(1.6);
  await tap('#bbuild'); await tap('[data-place="slim"]'); await sleep(100); await shot('phone-new');
  ok('phone: buttons to turn, cancel and confirm that are big enough', await ev(`return [gm.arrD.ok,[...document.querySelectorAll('#ctx button')].map(b=>b.textContent).join(''),[...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth;}),document.querySelector('#goal').textContent.includes('↻ turns it')]`), [true, '✕↻✓', true, true]);
  const before = await box('new'); await tap('[data-mv="turn"]'); ok('phone: ↻ turns it', (await box('new')).slice(2), before.slice(2).reverse()); await tap('[data-mv="turn"]'); await tap('[data-mv="1"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`);
  await ev(`I.startPlace('pot')`); await sleep(80); await tap('[data-mv="1"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`);
  const ids = await ev(`return S.objs.map(o=>'g'+o.id)`);
  for (const id of ids) { await ev(`S.bag={}`); ok(`phone: plant, water and harvest in ${id === ids[0] ? 'a slim planter' : 'a pot'} with a finger`, await life(id, true), LIFE); }
  await ev(`for(const o of S.objs)Object.assign(o.plot,{c:'lettuce',g:.8,m:0,h:.7})`); await look(X0 + 28, Y0 + 140); await sleep(150); await shot('phone-planters');
  await ev(`U.openMenu('${ids[1]}')`); await sleep(80); await shot('phone-menu');
  await farm([[6, 10], [7, 10], [8, 10]], [6, 10, 'W'], `gm.touchy=true;` + crowd + `Object.assign(M.P,{x:${X0 + 50},y:${S1 + 44}})`); await zoom(1.6); await look(X0 + 40, S1); await sleep(200); await shot('phone-signs');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
