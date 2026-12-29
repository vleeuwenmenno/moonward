// The Shared grow light and the Water saver at the same time, in headless Chromium: all crops in all soils at night with real coverage and joined tanks, the edge, low tanks, being away, forecast, saving, tree, menus and search, by mouse and finger. A growing shelf, with two plants in one place, gets both as well.
// node tests/savings.mjs [screenshot folder]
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
// a yes to clearing a plant only counts when the question has been there for a moment (ASKED in ui.js)
const PAUSE = 450, read = sel => /crop(Yes|Ripe)/.test(sel) && sleep(PAUSE);
const click = async (sel, o) => { await read(sel); const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { await read(sel); const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// the ground ignores presses for a moment after an answer about clearing
const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8] };
const thing = (id, k, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},e:0,dust:0,${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const plant = (id, k, x, y, crop, turned) => thing(id, k, x, y, `w:${SIZES[k][turned ? 1 : 0]},h:${SIZES[k][turned ? 0 : 1]},plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}`);
const LX = X0 + 88, LY = Y0 + 28, light = (id, x = LX, y = LY) => thing(id, 'glight', x, y, 'w:8,h:8');
// two joined tanks in the west room; in the east one a garden bed (p0), a slim planter (g3), a pot (g4), a deep bed (g5) and one light (g9) that reaches them all. Both projects are done and the Water saver is installed
const garden = (crop = {}, more = '') => farm([[6, 4], [7, 4]], [6, 4, 'W'], `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, crop)}${plant(4, 'pot', X0 + 100, Y0 + 40, crop.c === 'potato' ? {} : crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, crop)}${light(9)}${thing(50, 'wtank', X0 + 12, Y0 + 34, 'w:14,h:16')}S.pipes=[['wtank','g50']];S.tankw={wtank:9,g50:9};W.relayout();S.up.drip=S.up.drip2=1;for(const k of ['potato','strawberry','herbs','carrot','tomato','grapes'])S.up[k]=S.tech[k]=1;Object.assign(S.tech,{drip:1,drip2:1,glight:1});Object.assign(S.les,{drip2:1,glight:1});S.res=null;Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});${more}`);

// the same room with only two growing shelves, a flat one (g6) and a turned one (g7), both in reach of the light
const shelves = (crop = {}, more = '') => garden({}, `S.objs=S.objs.filter(o=>!['slim','pot','deepbed'].includes(o.k));S.off.p0=1;W.relayout();${plant(6, 'gshelf', X0 + 32, Y0 + 40, crop)}${plant(7, 'gshelf', X0 + 36, Y0 + 10, crop, 1)}S.up.gshelf=0;S.tech.gshelf=1;S.les.gshelf=1;${more}`);

// what both do together. set(light, saver) switches them on and off; grow() takes one plant from seed to harvest at night with drip irrigation, everything else empty and off
const BOTH = `const Q=await import('/js/plots.js'),H=await import('/js/water.js');
const set=(l,s)=>{S.objs=S.objs.filter(o=>o.k!=='glight');if(l)S.objs.push({id:9,k:'glight',big:0,x:${LX},y:${LY},w:8,h:8,e:0,dust:0});if(s)S.up.drip2=1;else delete S.up.drip2;W.relayout();};
const calm=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;};
const grow=(i,k,s,l,v,t=D.DAY+180)=>{set(l,v);for(const q of Q.spots()){Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});delete q.p.s;}if(s)Q.spot(i).p.s=1;const p=Q.spot(i).p,over=Q.lightsOver(Q.spot(i)).length;p.c=k;let used=0,refills=0,lamp=0,pipe=0,n=0,uneven=0;S.tankw={wtank:12,g50:12};
for(;p.g<1&&n<9000;n++){S.t=t;calm();if(S.tankw.wtank<6)S.tankw={wtank:12,g50:12};const w=H.waterIn(W.tanks()),m=p.m;M.sim(.125);used+=w-H.waterIn(W.tanks());if(p.m>m)refills++;lamp+=(gm.wants.lamps||0)*.125;pipe+=(gm.wants.drip||0)*.125;if(Math.abs(S.tankw.wtank-S.tankw.g50)>1e-9)uneven++;}
return {over,s:n/8,refills,h:p.h??1,pipe,lamp,used,uneven};};`;
// eight crops in every soil where they fit: [place, crop, support]
const CASES = ['lettuce', 'potato', 'strawberry', 'herbs', 'carrot', 'tomato', 'grapes', 'wheat'].flatMap(k => [0, 'g3', 'g5', 'g4'].filter(i => i !== 'g4' || !['potato', 'carrot', 'grapes'].includes(k)).map(i => [i, k, k === 'grapes' || k === 'tomato' && i === 'g3' ? 1 : 0]));
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by, two = v => Math.round(v * 100) / 100;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- all crops, all soils, at night: neither, the light, the saver, both ----
  await garden();
  const all = await ev(`${BOTH}return ${JSON.stringify(CASES)}.map(([i,k,s])=>[[0,0],[1,0],[0,1],[1,1]].map(([l,v])=>grow(i,k,s,l,v)))`), bad = f => CASES.filter((c, n) => !f(...all[n])).map(c => c.join(' '));
  ok('all 29 crops and places were grown at night, and the light really reached each of them', [CASES.length, bad((a, l, w, b) => [a, l, w, b].every(r => r.refills > 0 && r.lamp > 0 && r.s < 1100) && !a.over && !w.over && l.over === 1 && b.over === 1)], [29, []]);
  ok('time, number of refills, health and drip power are the same in all four', bad((a, ...o) => o.every(r => ['s', 'refills', 'h', 'pipe'].every(k => r[k] === a[k]))), []);
  ok('the lamps take 60% with the light, whether or not there is a Water saver', bad((a, l, w, b) => near(l.lamp, a.lamp * .6) && w.lamp === a.lamp && b.lamp === l.lamp), []);
  ok('a refill takes 1 water or 0.75, whether or not there is a light', bad((a, l, w, b) => near(a.used, a.refills) && near(l.used, l.refills) && near(w.used, w.refills * .75) && near(b.used, b.refills * .75)), []);
  ok('the joined tanks stayed level all the time', bad((...r) => r.every(x => !x.uneven)), []);
  ok('a potato in a bed: 5.04 kWh and 1.5 water instead of 8.4 kWh and 2 water, in 120 s', all[CASES.findIndex(c => c[0] === 0 && c[1] === 'potato')].map((r, i) => [near(r.lamp, [8.4, 5.04][i % 2], .02), two(r.used), Math.round(r.s)]), [[true, 2, 120], [true, 2, 120], [true, 1.5, 120], [true, 1.5, 120]]);
  ok('by day the lamps are off and only water is saved', await ev(`${BOTH}return [[0,0],[1,1]].map(([l,v])=>{const r=grow(0,'potato',0,l,v,60);return [r.s,r.lamp,r.used];})`).then(([a, b]) => [a[0] === b[0], a[1], b[1], a[2], b[2]]), [true, 0, 0, 2, 1.5]);

  // ---- nothing stacks, and each has its own reach ----
  await garden(); ok('three lights and a second saver in the backpack save no more', await ev(`${BOTH}const a=grow(0,'potato',0,1,1);set(1,1);${light(11, LX, LY + 8)}${light(12, LX - 12, LY)}const s2=set;const n=Q.lightsOver(Q.spot(0)).length;S.bag={drip2:1};I.startPlace('drip2');const q=()=>{S.t=D.DAY+180;calm();S.tankw={wtank:9,g50:9};Object.assign(Q.emptyPlot(S.plots[0]),{c:'potato',d:1,l:1,m:0});for(const s of Q.spots())if(s.i!==0)Object.assign(Q.emptyPlot(s.p),{d:0});M.sim(.05);M.sim(.05);return [Math.round(gm.wants.lamps*6000)/100,H.waterIn(W.tanks())];};return [n,S.bag.drip2,...q()]`), [3, 1, 2.52, 17.25]);
  ok('60 units away both help, at 61 only the Water saver does', await ev(`${BOTH}return [60,61].map(d=>{set(1,1);const r=W.item('p0'),o=W.obj('g9');o.x=r.x+r.w/2+d-4;o.y=r.y+r.h/2-4;for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{d:0});Object.assign(S.plots[0],{c:'potato',d:1,l:1});S.tankw={wtank:9,g50:9};S.t=D.DAY+180;calm();M.sim(.05);M.sim(.05);return [Math.round(gm.wants.lamps*6000)/100,H.waterIn(W.tanks())];})`), [[2.52, 17.25], [4.2, 17.25]]);
  await garden({ c: 'lettuce', g: 0, m: 0 }); ok('four plants at once: 0.75 water each from the joined tanks, and 60% of 13.3 kW', await ev(`S.t=D.DAY+180;S.power=S.core=20;M.sim(.05);const w={...S.tankw};M.sim(.05);return [w,Math.round(gm.wants.lamps*6000)/100]`), [{ wtank: 7.5, g50: 7.5 }, 7.98]);
  await garden({ c: 'lettuce', g: 0, m: 0 }, `S.tankw={wtank:.8,g50:.8}`); ok('with 1.6 water in the joined tanks two of them drink, and only their lamps burn', await ev(`const Q=await import('/js/plots.js');S.t=D.DAY+180;S.power=S.core=20;M.sim(.05);M.sim(.05);const wet=Q.spots().filter(q=>q.p.m>0);return [wet.length,+S.tankw.wtank.toFixed(6),+S.tankw.g50.toFixed(6),Math.abs(gm.wants.lamps-wet.reduce((a,q)=>a+.07*.6/Q.slowOf(q.t,'lettuce'),0))<1e-9]`), [2, .05, .05, true]);
  await garden({ c: 'lettuce', g: 0, m: 0 }, `S.pipes=[];S.tankw={wtank:.5,g50:.5};W.relayout()`); ok('without a pipe the same leftovers water nothing, and no lamp burns', await ev(`S.t=D.DAY+180;S.power=S.core=20;M.sim(.05);M.sim(.05);return [S.tankw,gm.wants.lamps]`), [{ wtank: .5, g50: .5 }, 0]);
  await garden(); ok('a soil that is added later gets both savings by itself', await ev(`${BOTH}Q.SOIL.later={slow:.75,rise:0,name:'later'};Q.PLANTERS.push('later');W.obj('g5').k='later';const r=[[0,0],[1,1]].map(([l,v])=>grow('g5','lettuce',0,l,v));W.obj('g5').k='deepbed';Q.PLANTERS.pop();delete Q.SOIL.later;return [r[0].s===r[1].s,r[1].refills===r[0].refills,Math.round(r[1].lamp/r[0].lamp*1e6)/1e6,Math.round(r[1].used/r[0].used*1e6)/1e6]`), [true, true, .6, .75]);

  // ---- away and forecast ----
  const away = (l, v) => garden().then(() => ev(`${BOTH}set(${l},${v});Object.assign(S.plots[0],{c:'potato',g:0,m:0,l:1,d:1});S.objs.push({id:60,k:'bat',big:0,x:400,y:400,w:14,h:12,e:0,dust:0});S.wires=[['base','g60']];W.relayout();S.t=D.DAY+120;calm();S.power=40;const dark=D.daylight(D.DAY+120)+D.daylight(D.DAY+245);M.catchUp(125);return [dark,S.plots[0].g,+S.power.toFixed(6),H.waterIn(W.tanks()),S.tankw.wtank===S.tankw.g50]`));
  const [n0, nl, nw, nb] = [await away(0, 0), await away(1, 0), await away(0, 1), await away(1, 1)];
  ok('away for a night: a ripe potato in all four, with 3.36 kWh and a quarter of two refills saved, each by its own part', [[n0, nl, nw, nb].map(r => [r[0], r[1], r[4]]), near(nl[2] - n0[2], 3.36, .1), nw[2] === n0[2], nb[2] === nl[2], [n0, nl, nw, nb].map(r => r[3])], [Array(4).fill([0, 1, true]), true, true, true, [16, 16, 16.5, 16.5]]);
  const cast = (l, v) => garden({ c: 'grapes', g: 0, m: 1, s: 1 }, `W.obj('g4').plot.c=null;W.obj('g4').plot.s=undefined`).then(() => ev(`${BOTH}set(${l},${v});S.t=D.DAY+100;calm();M.sim(.05);S.power=S.core=20;const f=M.forecast();let t=0;for(;gm.pace>=.99&&t<400;t+=.25)M.sim(.25);return [f.off,t]`));
  const [f0, fl, fw, fb] = [await cast(0, 0), await cast(1, 0), await cast(0, 1), await cast(1, 1)];
  ok('the forecast looks at the light and not at the saver, and comes true', [fw[0] === f0[0], fb[0] === fl[0], fl[0] > f0[0], [f0, fl, fw, fb].every(([f, t]) => Math.abs(f - t) <= 6)], [true, true, true, true]);

  // ---- a growing shelf: two plants, one plot ----
  await shelves();
  const SHELF = ['lettuce', 'strawberry', 'herbs', 'tomato'].flatMap(k => ['g6', 'g7'].map(i => [i, k])), grown = await ev(`${BOTH}return ${JSON.stringify(SHELF)}.map(([i,k])=>[[0,0],[1,0],[0,1],[1,1]].map(([l,v])=>grow(i,k,0,l,v)))`), off = f => SHELF.filter((c, n) => !f(...grown[n])).map(c => c.join(' '));
  ok('every crop that fits a growing shelf was grown on a flat and a turned one, and the light reached it', [await ev(`const Q=await import('/js/plots.js');return D.KEYS.filter(k=>!Q.cropWhy(Q.SOIL.gshelf,k)).sort()`), off((a, l, w, b) => [a, l, w, b].every(r => r.refills > 0 && r.lamp > 0 && r.s < 1100) && !a.over && !w.over && l.over === 1 && b.over === 1)], [['herbs', 'lettuce', 'strawberry', 'tomato', 'wheat'], []]);
  ok('time, number of refills, health and drip power are the same in all four', off((a, ...o) => o.every(r => ['s', 'refills', 'h', 'pipe'].every(k => r[k] === a[k]))), []);
  ok('the lamps of both plants take 60% with the light', off((a, l, w, b) => near(l.lamp, a.lamp * .6) && w.lamp === a.lamp && b.lamp === l.lamp), []);
  ok('a refill is 2 water, or 1.5 with the Water saver, and joined tanks stay level', off((a, l, w, b) => [a, l].every(r => near(r.used, r.refills * 2)) && [w, b].every(r => near(r.used, r.refills * 1.5)) && [a, l, w, b].every(r => !r.uneven)), []);
  ok('lettuce: 3.78 kWh and 1.5 water instead of 6.3 kWh and 2 water', grown[0].map((r, i) => [near(r.lamp, [6.3, 3.78][i % 2], .02), two(r.used)]), [[true, 2], [true, 2], [true, 1.5], [true, 1.5]]);
  ok('60 units away both help, at 61 only the Water saver does', await ev(`${BOTH}return [60,61].map(d=>{set(1,1);const r=W.item('g6'),o=W.obj('g9');o.x=r.x+r.w/2+d-4;o.y=r.y+r.h/2-4;for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{d:0});Object.assign(W.obj('g6').plot,{c:'tomato',d:1,l:1});S.tankw={wtank:9,g50:9};S.t=D.DAY+180;calm();M.sim(.05);M.sim(.05);return [Math.round(gm.wants.lamps*6000)/100,H.waterIn(W.tanks())];})`), [[3.36, 16.5], [5.6, 16.5]]);
  // one step of drip irrigation on the flat shelf only: [did it get water, what is left in both tanks]
  const DRINK = `${BOTH}const drink=(tanks,saver=1,o={})=>{set(1,saver);for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{d:0});const p=W.obj('g6').plot;Object.assign(p,{c:'lettuce',g:.1,m:0,h:1,d:1,l:1});S.tankw={...tanks};S.t=D.DAY+180;calm();if(o.dark){S.power=0;gm.cut=true;}M.sim(.05);return [p.m>0,+S.tankw.wtank.toFixed(6),+S.tankw.g50.toFixed(6)];};`;
  ok('joined tanks: 1.5 together is enough with the saver, a drop less is not, and without it that takes 2', await ev(`${DRINK}return [drink({wtank:.75,g50:.75}),drink({wtank:.74,g50:.75}),drink({wtank:.75,g50:.75},0),drink({wtank:1,g50:1},0)]`), [[true, 0, 0], [false, .74, .75], [false, .75, .75], [true, 0, 0]]);
  await ev(`S.pipes=[];W.relayout()`);
  ok('separate tanks are not added up, and one with too little for both plants is passed over', await ev(`${DRINK}S.tankw={wtank:9,g50:9};const near=(set(1,1),H.supplyAt('g6')[0]),far=near==='g50'?'wtank':'g50',a=drink({wtank:1.4,g50:1.4}),b=drink({[near]:1.4,[far]:5});return [a,b[0],S.tankw[near],S.tankw[far]]`), [[false, 1.4, 1.4], true, 1.4, 3.5]);
  await shelves({ c: 'lettuce', g: .1, m: .2 }, `S.pipes=[];S.tankw={wtank:1.9,g50:0};W.relayout()`);
  const pour = () => ev(`M.addTask({k:'plot',i:'g6'});run(20,()=>!M.P.cur&&!M.P.queue.length);return [S.tankw.wtank,W.obj('g6').plot.m>.9]`), little = await ev(`S.up.drip=0`).then(pour); await ev(`S.tankw={wtank:5,g50:0}`); ok('watering by hand still takes 2, and less than that waters nothing', [little, await pour()], [[1.9, false], [3, true]]);
  await shelves(); ok('a blackout takes no water and burns no lamp; with power back both plants drink once', await ev(`${DRINK}S.objs=S.objs.filter(o=>o.k!=='solar');const a=drink({wtank:5,g50:5},1,{dark:1}),q=W.obj('g6').plot,g=q.g,off=gm.lampsOff;calm();M.sim(.05);return [a,off,g,q.m>0,H.waterIn(W.tanks())]`), [[false, 5, 5], true, .1, true, 8.5]);
  await shelves(); ok('a blackout halfway holds the plants and their water', await ev(`${DRINK}drink({wtank:5,g50:5});const p=W.obj('g6').plot,was=[p.g,p.m,H.waterIn(W.tanks())];for(let i=0;i<40;i++){S.t=D.DAY+180;S.power=0;gm.cut=true;S.air=S.bar=1;M.sim(.05);}return JSON.stringify([p.g,p.m,H.waterIn(W.tanks())])===JSON.stringify(was)`));
  const gone = (v, water, crop = 'tomato') => shelves().then(() => ev(`${BOTH}set(1,${v});W.obj('g7').plot.d=0;Object.assign(W.obj('g6').plot,{c:'${crop}',g:0,m:0,l:1,d:1});S.t=30;calm();S.tankw={wtank:${water / 2},g50:${water / 2}};S.bag={};M.catchUp(300);const p=W.obj('g6').plot;return [+H.waterIn(W.tanks()).toFixed(6),+p.g.toFixed(1),p.m,S.tankw.wtank===S.tankw.g50,S.bag.${crop}||0]`));
  ok('away on 5 water: two refills and 1 left, or three and .5 left with the saver', [await gone(0, 5), await gone(1, 5)], [[1, .5, 0, true, 0], [.5, .8, 0, true, 0]]);
  ok('away for longer than lettuce needs: ripe after one refill, and nothing is poured on ripe plants', [await gone(0, 9, 'lettuce'), await gone(1, 9, 'lettuce')].map(r => [r[0], r[1], r[4]]), [[7, 1, 0], [7.5, 1, 0]]);
  for (const k of ['lettuce', 'strawberry', 'herbs', 'tomato']) { // one free place for a crop that needs two
    await shelves({ c: k, g: 1, m: 0 }, `S.bag={iron:24,${k}:7}`);
    ok(`${k}: a backpack with room for one takes nothing, and neither do the ripe plants; with room for two both come`, await ev(`const p=W.obj('g6').plot,pick=()=>{S.power=20;S.t=D.DAY+180;M.addTask({k:'plot',i:'g6'});run(8,()=>!M.P.cur&&!M.P.queue.length);};pick();const H=await import('/js/water.js'),a=[S.bag.${k},p.c,p.g,H.waterIn(W.tanks())];S.bag.${k}=6;W.obj('g7').plot.d=0;pick();return [a,S.bag.${k},p.n??0]`), [[7, k, 1, 18], 8, k === 'lettuce' ? 0 : 1]);
  }
  const shelfCast = (l, v) => shelves({ c: 'tomato', g: 0, m: 1 }).then(() => ev(`${BOTH}set(${l},${v});S.t=D.DAY+100;calm();M.sim(.05);S.power=S.core=20;const f=M.forecast();let t=0;for(;gm.pace>=.99&&t<400;t+=.25)M.sim(.25);return [f.off,t]`)), casts = []; for (const c of [[0, 0], [1, 0], [0, 1], [1, 1]]) casts.push(await shelfCast(...c));
  ok('the forecast counts both plants, looks at the light and not at the saver, and comes true', [casts[2][0] === casts[0][0], casts[3][0] === casts[1][0], casts[1][0] > casts[0][0], casts.every(([f, t]) => Math.abs(f - t) <= 6)], [true, true, true, true]);
  await shelves({ c: 'tomato', g: .4, m: .5, n: 2 }); await reload();
  ok('a reload keeps the shelves, the light over them and the saver', await ev(`const Q=await import('/js/plots.js'),H=await import('/js/water.js');return [S.v,['g6','g7'].map(i=>[W.obj(i).plot.c,W.obj(i).plot.n,Q.lightsOver(Q.spot(i)).length]),Q.lightInfo('g9').plants,S.up.drip2,H.refillWater()*Q.manyOf(Q.SOIL.gshelf)]`), [7, [['tomato', 2, 1], ['tomato', 2, 1]], 4, 1, 1.5]);

  // ---- saving ----
  await garden({ c: 'lettuce', g: .2, m: .5 }); await reload();
  ok('a reload keeps both, the pipe and the crops, in a v7 save', await ev(`const Q=await import('/js/plots.js'),H=await import('/js/water.js');return [S.v,S.up.drip2,H.refillWater(),Q.lightInfo('g9').plants,S.pipes,S.tankw.wtank===S.tankw.g50,H.waterIn(W.tanks())>14]`), [7, 1, .75, 4, [['wtank', 'g50']], true, true]);

  // ---- the research tree ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `gm.touchy=${finger};S.up.lab=1;delete S.off.lab;S.off.wtank=1;S.pipes=[];S.objs=[];S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;W.applyPos();W.relayout();S.tech={beds:1,potato:1};S.up.drip2=0;S.les={};S.bag={sci1:6,sci2:6};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech')`);
    ok(`${who}: both stand in the Tier 2 column of Farming without covering another project`, await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);const b=[...document.querySelectorAll('.tn')].map(e=>[e.dataset.t,e.getBoundingClientRect()]),over=(a,c)=>a.left<c.right-.5&&c.left<a.right-.5&&a.top<c.bottom-.5&&c.top<a.bottom-.5;return [['glight','drip2'].map(k=>D.TECH[k].slice(0,2).join()),b.filter(([k,r])=>['glight','drip2'].includes(k)&&b.some(([o,q])=>o!==k&&over(r,q))).length,b.filter(([k])=>['glight','drip2'].includes(k)).length]`), [['Farming,2', 'Farming,2'], 0, 2]);
    await shot(`savings-tree-${who}`); const got = [];
    for (const id of ['glight', 'drip2']) {
      if (id === 'drip2') await ev(`S.tech.drip=1;U.hud()`);
      await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="${id}"]').click();U.hud()`); await sleep(80); await hit('#techinfo .go');
      got.push(await ev(`const a=S.res?.id;for(let i=0;S.res&&i<9999;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [a,S.tech['${id}'],S.bag.sci1]`));
    }
    ok('both can be studied, one after the other, for 3 and 3 packs each', got, [['glight', 1, 3], ['drip2', 1, 0]]); await ev(`U.panel(null)`);
  }

  // ---- menus and search ----
  for (const [w, h, finger] of [[1440, 900, false], [390, 844, true], [320, 568, true], [844, 390, true]]) {
    await screen(w, h, finger); await zoom(finger ? 1.6 : 2); const size = `${w} by ${h}`, says = async () => { await ev('U.hud()'); return (await text('#cstat')).replace(/ /g, ''); };
    const fits = () => ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`);
    // the longest menu there is: a supported tomato that bears again and needs help
    await garden({ c: 'tomato', g: .4, m: .9, s: 1, n: 3, h: .8 }, `delete W.obj('g4').plot.s;gm.touchy=${finger};S.t=D.DAY+180`); const seen = [];
    for (const id of ['p0', 'g3', 'g4', 'g5']) { await menu(id, finger); const t = await says(); seen.push(t.includes('SharedlightLampuses40%less') && t.includes('Watersaver0.75waterarefill') && await fits()); if (id === 'p0') await shot(`savings-menu-${w}`); await settle(); await ev(`U.hideCtx()`); await sleep(PAUSE); }
    ok(`${size}: every covered bed and planter shows both lines, and its menu fits`, seen, [true, true, true, true]);
    await menu('p0', finger); await (finger ? tap : click)('#ctx [data-sw^="lamp:"]'); ok('its buttons are still within reach', await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length);return S.plots[0].l!==undefined&&S.plots[0].l!==1`)); await ev(`U.hideCtx()`); await sleep(PAUSE);
    await menu('g9', finger); const t = await says(); ok('the menu of the light counts plants only, not water', [t.includes('Plantsinreach4'), /water/i.test(t), await fits()], [true, false, true]); await ev(`U.hideCtx()`); await sleep(PAUSE);
    await shelves({ c: 'tomato', g: .4, m: .9, n: 3, h: .8 }, `gm.touchy=${finger};S.t=D.DAY+180;gm.lampsOff=false`); const rows = [];
    for (const id of ['g6', 'g7']) { await menu(id, finger); const a = await says(), fit = await fits(); if (id === 'g6') await shot(`savings-shelf-${w}`); await ev(`S.tankw={wtank:.7,g50:.7}`); const b = await says(), c = await ev(`S.tankw={wtank:9,g50:9};gm.lampsOff=true;U.hud();const t=document.querySelector('#cstat').innerText.replace(/\\s+/g,'');gm.lampsOff=false;return t`); rows.push([a.includes('Plants2,caredforasone') && a.includes('SharedlightLampuses40%less') && a.includes('Watersaver1.5waterarefill'), b.includes('WatersaverNotenoughwater'), c.includes('WatersaverNopower'), fit]); await settle(); await ev(`U.hideCtx()`); await sleep(PAUSE); }
    ok(`${size}: the menu of a flat and a turned shelf counts both plants, says why there is no water, and fits`, rows, [[true, true, true, true], [true, true, true, true]]);
    await menu('g9', finger); ok('the light counts both plants of both shelves', [(await says()).includes('Plantsinreach4'), await fits()], [true, true]); await ev(`U.hideCtx()`); await sleep(PAUSE);
    await ev(`U.panel('power')`); await ev(`U.hud()`); ok('the power window has lamps of 6.7 kW and drip irrigation of 1.6 kW', await ev(`S.power=S.core=20;gm.cut=false;M.sim(.05);U.hud();return [Math.round(gm.draws.lamps*600)/10,Math.round(gm.draws.drip*600)/10,document.querySelector('#pinfo').innerText.includes('with Water saver')]`), [6.7, 1.6, true]); await ev(`U.panel(null)`);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    const find = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));U.hud();return [...document.querySelectorAll('.fgrow')].slice(0,4).map(r=>r.dataset.x.slice(8))`);
    const all3 = (l, k) => ['les:', 'rec:', 'tech:'].every(p => l.includes(p + k)); ok('search finds lesson, recipe and project of each, and one word for both leads to the right one', [all3(await find('shared grow light'), 'glight'), all3(await find('water saver'), 'drip2'), (await find('save water')).some(i => i.endsWith(':drip2')), (await find('shared light')).some(i => i.endsWith(':glight'))], [true, true, true, true]); await shot(`savings-search-${w}`);
    await ev(`const e=document.querySelector('#helpq');e.value='';e.dispatchEvent(new Event('input'));U.panel(null)`);
  }
  // an empty shelf has the longest menu of an empty place: the price of two seeds, what fits, the light and the Water saver
  for (const [w, h, finger] of [[1440, 900, false], [390, 844, true], [320, 568, true], [844, 390, true], [568, 320, true]]) {
    await screen(w, h, finger); await zoom(finger ? 1.6 : 2); const got = [];
    for (const [seed, cr] of [['lettuce', 200], ['lettuce', 3], ['tomato', 20]]) for (const id of ['g6', 'g7']) {
      await shelves({}, `gm.touchy=${finger};S.seed='${seed}';S.cr=${cr}`); await menu(id, finger); const t = await text('#cstat');
      got.push([t.match(/Seeds (.*?) Crops take/)?.[1], t.includes('Shared light Lamp uses 40% less'), t.includes('Water saver 1.5 water a refill'), await ev(`const r=document.querySelector('#ctx').getBoundingClientRect(),q=document.querySelector('#cstat');return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&q.scrollWidth<=q.clientWidth+1`)]);
      if (id === 'g6') await shot(`savings-empty-shelf-${w}-${seed}-${cr}`); await ev(`U.hideCtx()`); await sleep(PAUSE);
    }
    ok(`${w} by ${h}: the menu of an empty shelf shows the price of two seeds, the light and the Water saver, and fits`, got, ['2 × Lettuce, costs 4 coins', '2 × Lettuce, free', '2 × Tomato, needs 30 coins'].flatMap(p => [[p, true, true, true], [p, true, true, true]]));
  }
  ok('the Field Guide says what a refill on a shelf takes', await ev(`const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat(),f=i=>l.find(e=>e.id===i).h;return [f('les:drip2').includes('1.5 at once instead of 2'),f('rec:drip2').includes('On a growing shelf it is 1.5 instead of 2'),f('how:Water and ice').includes('On a growing shelf 2, or 1.5')]`), [true, true, true]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
