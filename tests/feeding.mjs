// Plant food on places with more than one plant or a pump of their own, in headless Chromium: a growing shelf takes 2 at once or nothing, a water tray 1. Time, water, lamp and pump power for a harvest,
// also with a Shared grow light, the Water saver and glass, by hand, away, after a reload, in the forecast, and by mouse and finger.
// node tests/feeding.mjs [screenshot folder]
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
const SIZES = { gshelf: [24, 8], watertray: [24, 16] };
const thing = (id, k, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},e:0,dust:0,${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const plant = (id, k, x, y, crop, turned) => thing(id, k, x, y, `w:${SIZES[k][turned ? 1 : 0]},h:${SIZES[k][turned ? 0 : 1]},plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}`);
const LX = X0 + 88, LY = Y0 + 28, light = (id, x = LX, y = LY) => thing(id, 'glight', x, y, 'w:8,h:8');
// two joined tanks in the west room; in the east one a flat shelf (g6), a turned one (g7), a flat tray (g3) and a turned one (g5), all in reach of the light (g9). Drip irrigation is installed, the Water saver is not
const garden = (crop = {}, more = '') => farm([[6, 4], [7, 4]], [6, 4, 'W'], `S.off.p0=1;delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();${plant(6, 'gshelf', X0 + 60, Y0 + 40, crop)}${plant(7, 'gshelf', X0 + 60, Y0 + 10, crop, 1)}${plant(3, 'watertray', X0 + 72, Y0 + 8, crop)}${plant(5, 'watertray', X0 + 92, Y0 + 28, crop, 1)}${light(9)}${thing(50, 'wtank', X0 + 12, Y0 + 34, 'w:14,h:16')}S.pipes=[['wtank','g50']];S.tankw={wtank:9,g50:9};W.relayout();S.up.drip=1;S.up.drip2=0;for(const k of ['potato','strawberry','herbs','tomato'])S.up[k]=S.tech[k]=1;Object.assign(S.tech,{drip:1,glight:1,gshelf:1,watertray:1,compost:1});S.les={};S.res=null;Object.assign(S.st,{plant:0,water:0,harvest:0});Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});document.querySelectorAll('.float').forEach(e=>e.remove());gm.paused=false;${more}`);
const PLACES = [['g6', 'flat shelf', 2], ['g7', 'turned shelf', 2], ['g3', 'flat tray', 1], ['g5', 'turned tray', 1]], CROPS = ['lettuce', 'strawberry', 'herbs', 'tomato'];
const near = (a, b, by) => Math.abs(a - b) <= by, done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// calm() keeps power and air up; set(light, saver) switches those on and off; grow() takes one place from seed to harvest while everything else is empty and off, at exactly 1 bar: away the pressure does not leak within a step
const GROW = `const Q=await import('/js/plots.js'),H=await import('/js/water.js');
const calm=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;},wet=()=>H.waterIn(W.tanks());
const set=(l,s)=>{S.objs=S.objs.filter(o=>o.k!=='glight');if(l)S.objs.push({id:9,k:'glight',big:0,x:${LX},y:${LY},w:8,h:8,e:0,dust:0});S.up.drip2=s?1:0;W.relayout();};
const only=(i,o)=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});return Object.assign(Q.spot(i).p,o);};
const grow=(i,k,f,l,v,t=D.DAY+180,n=0,dt=.05)=>{set(l,v);const p=only(i,{c:k});if(f)p.f=1;if(n)p.n=n;let used=0,refills=0,lamp=0,pipe=0,c=0;gm.away=true;
for(;p.g<1&&c<20000;c++){S.t=t;calm();if(S.tankw.wtank<6)S.tankw={wtank:12,g50:12};const w=wet(),m=p.m;M.sim(dt);used+=w-wet();if(p.m>m)refills++;lamp+=(gm.wants.lamps||0)*dt;pipe+=(gm.wants.drip||0)*dt;}
gm.away=false;return {s:c*dt,refills,used,lamp,pipe,f:p.f??0,h:p.h??1};};`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the soil keeps what it is ----
  await garden({ c: 'lettuce', g: .3, m: 1, f: 1 });
  ok('plant food for each plant: 2 on a shelf, 1 everywhere else', await ev(`const Q=await import('/js/plots.js');return Object.keys(Q.SOIL).map(k=>[k,Q.foodFor(Q.SOIL[k])===Q.manyOf(Q.SOIL[k])&&Q.foodFor(Q.SOIL[k])])`), [['bed', 1], ['slim', 1], ['pot', 1], ['deepbed', 1], ['treebed', 1], ['gshelf', 2], ['watertray', 1]]);
  ok('a soil with plant food only gets fed, and stays the same object', await ev(`const Q=await import('/js/plots.js');return ['g6','g3'].map(i=>{const q=Q.spot(i),k=W.obj(i).k;return [JSON.stringify(q.t)===JSON.stringify({...Q.SOIL[k],fed:Q.FED}),q.t===Q.spots().find(s=>s.i===i).t,Q.manyOf(q.t),Q.selfWaters(q)];})`), [[true, true, 2, true], [true, true, 1, true]]);

  // ---- given by hand ----
  for (const [w, h, finger] of [[1440, 900, false], [390, 844, true], [320, 568, true], [844, 390, true]]) {
    await screen(w, h, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, size = `${w} by ${h}`;
    for (const [id, name, n] of PLACES) {
      await garden({ c: 'tomato', g: .3, m: 1, n: 2, h: .8 }, `gm.touchy=${finger};S.bag={plantfood:${n + 1}}`);
      await menu(id, finger); const b = await ev(`const e=document.querySelector('#ctx [data-cmd="cropFeed"]'),r=e.getBoundingClientRect(),c=document.querySelector('#ctx').getBoundingClientRect();return [e.title.startsWith('Give ${n} plant food')&&e.innerText.replace(/\\s+/g,' ').trim()==='Plant food${n > 1 ? ' ×' + n : ''}'&&e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1,r.width>=40&&r.height>=40,c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight]`);
      if (id === 'g6') await shot(`feed-menu-${w}`); await hit('#ctx [data-cmd="cropFeed"]'); await done(); await sleep(450); await menu(id, finger);
      ok(`${size}, ${name}: its button fits, says what it costs, takes ${n} at once and goes away`, [b, await ev(`const p=W.obj('${id}').plot;return [p.f,S.bag.plantfood,S.objs.filter(o=>o.plot?.f).length,document.querySelectorAll('#ctx [data-cmd="cropFeed"]').length]`), (await text('#cstat')).includes('Plant food A fifth less time')], [[true, true, true], [1, 1, 1, 0], true]);
      if (id === 'g6') await shot(`fed-menu-${w}`); await ev(`U.hideCtx()`); await sleep(450);
    }
    await garden({ c: 'tomato', g: .3, m: 1 }, `gm.touchy=${finger};S.bag={plantfood:1}`); await menu('g6', finger); await hit('#ctx [data-cmd="cropFeed"]'); await done();
    ok(`${size}: with 1 a shelf gets nothing and says why`, [await ev(`return [W.obj('g6').plot.f??0,S.bag.plantfood]`), (await floats()).includes('These plants need 2 plant food')], [[0, 1], true]);
    // four quick presses on the button
    await garden({ c: 'tomato', g: .3, m: 1 }, `gm.touchy=${finger};S.bag={plantfood:8}`); await menu('g6', finger); const p = await at('#ctx [data-cmd="cropFeed"]');
    for (let i = 0; i < 4; i++) { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); }
    await done(); ok(`${size}: four quick presses still take 2`, await ev(`return [W.obj('g6').plot.f,S.bag.plantfood,S.cr]`), [1, 6, 200]); await sleep(450);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ c: 'tomato', g: .3, m: 1 }, `S.bag={plantfood:2}`); ok('exactly 2 is enough, and used up', await ev(`U.use('g6','cropFeed');U.use('g7','cropFeed');return [W.obj('g6').plot.f,W.obj('g7').plot.f??0,S.bag.plantfood||0]`), [1, 0, 0]);
  await garden({ c: 'lettuce', g: 1, m: 1 }, `S.bag={plantfood:4}`); ok('not on ripe plants', await ev(`U.use('g6','cropFeed');U.use('g3','cropFeed');return [W.obj('g6').plot.f??0,W.obj('g3').plot.f??0,S.bag.plantfood]`), [0, 0, 4]);

  // ---- a whole harvest: time, water and energy ----
  await garden();
  for (const [id, name, n] of PLACES) {
    const r = await ev(`${GROW}return ${JSON.stringify(CROPS)}.map(k=>[[0,0],[1,0],[0,1],[1,1]].map(([l,v])=>[grow('${id}',k,0,l,v),grow('${id}',k,1,l,v)]))`), bad = f => CROPS.filter((k, i) => !r[i].every(([a, b], j) => f(a, b, j)));
    ok(`${name}: every crop takes 80% of the time, with and without a light and the saver`, bad((a, b) => a.s > 30 && near(b.s / a.s, .8, .003) && b.f === 1 && b.h === a.h), []);
    ok(`${name}: the same refills and water, ${n} or ${n * .75} each time`, bad((a, b, j) => a.refills === b.refills && near(b.used, a.used, 1e-6) && near(b.used, b.refills * n * (j > 1 ? .75 : 1), 1e-6)), []);
    ok(`${name}: the same lamp and pump energy, and 60% of it for the lamp in reach of the light`, CROPS.filter((k, i) => !r[i].every(([a, b], j) => a.lamp > 0 && a.pipe > 0 && near(b.lamp / a.lamp, 1, .01) && near(b.pipe / a.pipe, 1, .01) && near(b.lamp / r[i][0][1].lamp, j % 2 ? .6 : 1, .001))), []);
  }
  ok('the same number of refills with plant food at every step size', await ev(`${GROW}return ['g6','g3'].map(i=>['herbs','tomato'].map(k=>[...new Set([1/60,.05,.1,.25,1/3,.5,1].map(dt=>[0,1].map(f=>grow(i,k,f,0,0,D.DAY+180,0,dt).refills).join()))]))`), Array(2).fill([['2,2'], ['4,4']]));
  const KW = `${GROW}const kw=(i,k,f,l=0)=>{set(l,0);const p=only(i,{c:k,g:.1,m:1});if(f)p.f=1;S.t=D.DAY+180;calm();M.sim(.05);return [gm.wants.lamps,gm.wants.drip].map(v=>Math.round(v*60*1e4)/1e4);};`;
  ok('in kW: more at a time, both plants counted', await ev(`${KW}return [kw('g6','lettuce',0),kw('g6','lettuce',1),kw('g6','lettuce',1,1),kw('g6','herbs',1),kw('g3','lettuce',0),kw('g3','lettuce',1),kw('g3','herbs',1)]`), [[5.6, .8], [7, 1], [4.2, 1], [10.5, 1.5], [5.25, .75], [6.5625, .9375], [6.5625, .9375]]);

  // ---- tray, plant food and glass ----
  await garden({}, `S.rooms[1]=[7,4,'green'];W.relayout()`);
  ok('a water tray with plant food under glass: .8 x .8 / 1.5 by day, and no bonus of glass at night', await ev(`${GROW}return [['lettuce',45],['strawberry',280],['herbs',120],['tomato',240]].map(([k,s])=>[60,D.DAY+180].map(t=>Math.round(grow('g3',k,1,0,0,t).s/s*1000)/1000))`).then(l => l.map(([d, n]) => [near(d, .4267, .003), near(n, .64, .003)])), Array(4).fill([true, true]));
  ok('a shelf under glass by day: 1.5 x .8 / 1.5', await ev(`${GROW}return Math.round(grow('g6','tomato',1,0,0,60).s)`), 192);
  ok('at night with the same water as without plant food, and by day glass saves as much as ever', await ev(`${GROW}return [[0,D.DAY+180],[1,D.DAY+180],[0,60],[1,60]].map(([f,t])=>[grow('g3','tomato',f,0,0,t).used,grow('g6','tomato',f,0,1,t).used].map(v=>Math.round(v*100)/100))`), [[4, 6], [4, 6], [3, 4.5], [3, 4.5]]);

  // ---- one harvest ----
  for (const [id, name, n] of PLACES) {
    await garden({}, `S.bag={plantfood:${2 * n}}`);
    ok(`${name}: strawberries use it up at the harvest, and the next ones need new plant food`, await ev(`${GROW}set(0,0);only('${id}',{c:'strawberry',g:.999,m:1});U.use('${id}','cropFeed');const p=W.obj('${id}').plot,a=[p.f,S.bag.plantfood];for(let i=0;i<60&&p.g<1;i++){S.t=60;calm();M.sim(.05);}M.addTask({k:'plot',i:'${id}'});run(9,()=>!M.P.cur&&!M.P.queue.length);a.push(S.bag.strawberry,p.c,p.f??0,p.n,p.g<.1);U.use('${id}','cropFeed');return [...a,p.f,S.bag.plantfood]`), [1, n, n, 'strawberry', 0, 1, true, 1, 0]);
  }
  await garden(); ok('without it the next strawberries take the normal time again', await ev(`${GROW}return [grow('g6','strawberry',1,0,0,60,1).s,grow('g6','strawberry',0,0,0,60,1).s,grow('g3','strawberry',1,0,0,60,1).s].map(Math.round)`), [432, 540, 230]);
  await garden({ c: 'lettuce', g: 1, m: 1, f: 1 }, `S.bag={iron:24,lettuce:7}`); ok('one free place takes nothing of a shelf; with two both come and the plant food is gone', await ev(`const p=W.obj('g6').plot,go=()=>{M.addTask({k:'plot',i:'g6'});run(9,()=>!M.P.cur&&!M.P.queue.length);};go();const a=[S.bag.lettuce,p.c,p.f];S.bag.lettuce=6;go();return [...a,S.bag.lettuce,p.c,p.f??0]`), [7, 'lettuce', 1, 8, null, 0]);
  await garden({ c: 'lettuce', g: .4, m: 1, f: 1 }); await menu('g6'); await click('#ctx [data-cmd="cropAsk"]'); await click('#ctx [data-cmd="cropYes"]'); await done(); ok('Clear takes it from both plants', await ev(`const p=W.obj('g6').plot;return [p.c,p.f??0,S.bag.plantfood||0]`), [null, 0, 0]);
  await garden({ c: 'lettuce', g: .3, m: 0, h: .01, f: 1 }, `S.tankw={wtank:0,g50:0}`); ok('and so does withering', await ev(`${GROW}for(let i=0;i<2400;i++){S.t=60;calm();M.sim(.05);}return ['g6','g3'].map(i=>[W.obj(i).plot.x,W.obj(i).plot.f??0])`), [['lettuce', 0], ['lettuce', 0]]);

  // ---- water, pump and blackouts ----
  const step = `${GROW}const step=(tanks,dark)=>{const p=W.obj('g6').plot,q=W.obj('g3').plot;p.m=q.m=0;S.tankw={...tanks};S.t=D.DAY+180;calm();if(dark){S.power=S.core=0;gm.cut=true;}M.sim(.05);return [p.m>0,q.m>0,p.f,q.f,+wet().toFixed(6)];};set(0,0);for(const i of ['g7','g5'])Q.emptyPlot(W.obj(i).plot);`;
  await garden({ c: 'lettuce', g: .3, m: 1, f: 1 }, `gm.paused=true`);
  ok('a blackout pours nothing and keeps the plant food', await ev(`${step}return step({wtank:5,g50:5},1)`), [false, false, 1, 1, 10]);
  ok('then a shelf takes 2 and a tray 1, or 1.5 and .75 with the Water saver', await ev(`${step}const a=step({wtank:5,g50:5});set(0,1);return [a,step({wtank:5,g50:5})]`), [[true, true, 1, 1, 7], [true, true, 1, 1, 7.75]]);
  ok('water for one plant waters the tray and not the shelf', await ev(`${step}return step({wtank:.7,g50:.7})`), [false, true, 1, 1, .4]);
  ok('a tray pumps without drip irrigation, a shelf then waits', await ev(`${step}S.up.drip=0;return step({wtank:5,g50:5})`), [false, true, 1, 1, 9]);
  await garden({ c: 'lettuce', g: .3, m: .1, f: 1 }, `S.up.drip=0;W.obj('g3').plot.d=0;W.obj('g5').plot.d=0`); ok('by hand a shelf takes 2 water', await ev(`${GROW}const w=wet();M.addTask({k:'plot',i:'g6'});run(9,()=>!M.P.cur&&!M.P.queue.length);return [Math.round((w-wet())*100)/100,W.obj('g6').plot.m>.9,W.obj('g6').plot.f]`), [2, true, 1]);

  // ---- away, saving and the forecast ----
  await garden(); ok('away for 20 s: a quarter more growth on both', await ev(`${GROW}set(0,0);const away=(i,f)=>{const p=only(i,{c:'tomato',m:1});if(f)p.f=1;S.t=60;calm();M.catchUp(20);return p.g;};return ['g6','g3'].map(i=>Math.round(away(i,1)/away(i,0)*100)/100)`), [1.25, 1.25]);
  await garden(); ok('away for a night: ripe, still fed until the harvest, with the water of one harvest', await ev(`${GROW}set(1,1);const p=only('g6',{c:'tomato',f:1});S.tankw={wtank:9,g50:9};S.t=20;calm();M.catchUp(299);return [p.g,p.c,p.f,Math.round((18-wet())*100)/100]`), [1, 'tomato', 1, 6]);
  await garden({ c: 'tomato', g: .4, m: .5, n: 2, f: 1 }, `S.bag={plantfood:3}`); await reload();
  ok('a reload keeps it on both plants, in a v7 save', await ev(`const Q=await import('/js/plots.js');return [S.v,...['g6','g7','g3','g5'].map(i=>{const q=Q.spot(i);return [q.p.c,q.p.f,q.p.n,Q.manyOf(q.t),q.t.fed,!!q.t.auto];}),S.bag.plantfood]`), [7, ['tomato', 1, 2, 2, .8, false], ['tomato', 1, 2, 2, .8, false], ['tomato', 1, 2, 1, .8, true], ['tomato', 1, 2, 1, .8, true], 3]);
  ok('a wrong value in a save is no plant food', await ev(`return [2,true,'1',null].map(f=>{const d=JSON.parse(JSON.stringify(S));for(const o of d.objs)if(o.plot)o.plot.f=f;return V.merge(d).objs.filter(o=>o.plot&&'f' in o.plot).length;})`), [0, 0, 0, 0]);
  const cast = f => garden({ c: 'tomato', g: 0, m: 1, ...f ? { f: 1 } : {} }).then(() => ev(`${GROW}set(0,0);S.t=D.DAY+100;calm();M.sim(.05);S.power=S.core=20;const c=M.forecast().off;let t=0;for(;gm.pace>=.99&&t<400;t+=.25)M.sim(.25);return [c,t]`)), [c0, c1] = [await cast(0), await cast(1)];
  ok('the forecast counts the faster lamps and pumps, and comes true', [c1[0] < c0[0], near(...c0, 6), near(...c1, 6)], [true, true, true]);

  // ---- words and pictures ----
  ok('the Field Guide says that a shelf needs 2', await ev(`const G=await import('/js/guide.js'),b=G.helpBook(),l=(Array.isArray(b)?b:Object.values(b)).flat(3).filter(p=>p&&p.id);return ['les:compost','how:Compost and plant food'].map(i=>/growing shelf/.test(l.find(p=>p.id===i)?.h))`), [true, true]);
  await garden({ c: 'tomato', g: .7, m: 1, f: 1 }, `gm.panned=true;gm.camX=${X0 + 84}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2`); await sleep(150); await shot('fed-world');
  ok('no errors in the console', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
