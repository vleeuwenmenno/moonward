// Everything for the garden together, in headless Chromium: plant food on a growing shelf and a water tray, with the Shared grow light, the Water saver and the Water recycler on two joined tanks.
// Time, water and energy of whole harvests, what comes back, separate tanks, low power, blackouts, the melter, being away, saving, studying, the forecast, more recyclers, a full one, and a real generator. Each part has a test of its own too.
// node tests/fed-garden.mjs [screenshot folder]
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
const click = async sel => { const p = await at(sel); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(60); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const thing = (id, k, x, y, w, h, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,${more}});S.nid=Math.max(S.nid,${id + 1});`;
// Two joined tanks (wtank and g50) and a recycler (g20) in the west room; a shelf (g6) and a tray (g3) in the east one, both in reach of the light (g9). Drip irrigation and the Water saver are installed.
// Paused: only the test makes time pass
const garden = (more = '') => farm([[6, 4], [7, 4]], [6, 4, 'W'], `gm.paused=true;S.off.p0=1;delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();
  ${thing(6, 'gshelf', X0 + 60, Y0 + 40, 24, 8, 'plot:{c:null,g:0,m:0}')}${thing(3, 'watertray', X0 + 72, Y0 + 8, 24, 16, 'plot:{c:null,g:0,m:0}')}${thing(9, 'glight', X0 + 88, Y0 + 28, 8, 8)}${thing(50, 'wtank', X0 + 12, Y0 + 34, 14, 16)}${thing(20, 'wrecycle', X0 + 32, Y0 + 32, 16, 16)}
  S.pipes=[['wtank','g50'],['wtank','g20']];S.tankw={wtank:9,g50:9};S.up.drip=S.up.drip2=1;for(const k of ['potato','strawberry','herbs','tomato'])S.up[k]=S.tech[k]=1;Object.assign(S.tech,{drip:1,drip2:1,glight:1,gshelf:1,watertray:1,compost:1,wrecycle:1});S.res=null;S.les={};W.relayout();${more}`);
const near = (a, b, by) => Math.abs(a - b) <= by;
// calm(): full power, and exactly 1 bar. sum(): all water there is, in the tanks and in the recycler. set(): what is there. put(): a plant in place i, with plant food when f is 1.
// go(s): time passes and stops when stop() says so; it counts seconds, what plants took (took) and the energy of lamps, pumps and recycler, as it was really used
const KIT = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),C=await import('/js/recycler.js'),r=(v,n=4)=>+v.toFixed(n),G=id=>W.obj('g'+id);
const calm=(p=20)=>{S.power=S.core=p;gm.cut=p===0;S.air=S.bar=S.setbar=1;gm.genOn=false;},wet=()=>H.waterIn(W.tanks()),pend=()=>r(G(20)?.pend||0),sum=()=>wet()+C.recyclers().reduce((a,o)=>a+(o.pend||0),0);
const set=({light=1,saver=1,rec=1})=>{S.objs=S.objs.filter(o=>o.k!=='glight'&&o.k!=='wrecycle');if(light)S.objs.push({id:9,k:'glight',big:0,x:${X0 + 88},y:${Y0 + 28},w:8,h:8,e:0,dust:0});if(rec)S.objs.push({id:20,k:'wrecycle',big:0,x:${X0 + 32},y:${Y0 + 32},w:16,h:16,e:0,dust:0});S.up.drip2=saver;W.relayout();};
const clear=()=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:0});},put=(i,c,f,o={})=>Object.assign(Q.spot(i).p,{c,d:1,g:0,m:0,...f?{f:1}:{},...o});
const go=(s,{t=D.DAY+180,p=20,dt=.05,stop,each}={})=>{const a={s:0,took:0,refills:0,lamp:0,pump:0,rec:0},P=Q.spots();gm.away=true;for(let c=0;c<Math.round(s/dt)&&!(stop&&stop());c++){if(t!==null)S.t=t;calm(p);const m=P.map(q=>q.p.m),n=H.refillWater();M.sim(dt);
  P.forEach((q,j)=>{if(q.p.m>m[j]){a.refills++;a.took+=n*Q.manyOf(q.t);}});a.s+=dt;a.lamp+=(gm.draws.lamps||0)*dt;a.pump+=(gm.draws.drip||0)*dt;a.rec+=(gm.draws.recycle||0)*dt;each&&each();}gm.away=false;return a;};
const ripe=i=>()=>Q.spot(i).p.g>=1;
// one whole harvest in place i, and then the time that the recycler still needs
const harvest=(i,c,f,w={},o={})=>{set(w);clear();put(i,c,f);S.up.tank=2;S.tankw={wtank:20,g50:20};W.relayout();const a=go(2000,{...o,stop:ripe(i)}),fed=Q.spot(i).p.f??0;clear();const b=go(60,{...o,stop:()=>!pend()});a.rec+=b.rec;a.net=40-sum();a.level=S.tankw.wtank===S.tankw.g50;a.fed=fed;S.up.tank=0;return a;};`;
const PLACES = [['g6', 'shelf', 2], ['g3', 'tray', 1]], CROPS = ['lettuce', 'herbs', 'tomato'], ALL = [0, 1, 2, 3, 4, 5, 6, 7].map(n => ({ light: n & 1, saver: n >> 1 & 1, rec: n >> 2 }));
const TIME = { shelf: { lettuce: 67.5, herbs: 120, tomato: 360 }, tray: { lettuce: 36, herbs: 96, tomato: 192 } };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- whole harvests, with every combination of light, saver and recycler ----
  await garden();
  ok('herbs in a water tray take 96 s, and 76.8 s with plant food', await ev(`${KIT}return [0,1].map(f=>r(harvest('g3','herbs',f).s,2))`), [96, 76.8]);
  ok('herbs on a growing shelf take 120 s, and 96 s with plant food', await ev(`${KIT}return [0,1].map(f=>r(harvest('g6','herbs',f).s,2))`), [120, 96]);
  for (const [id, name, n] of PLACES) {
    const R = await ev(`${KIT}return ${JSON.stringify(CROPS)}.map(c=>${JSON.stringify(ALL)}.map(w=>[0,1].map(f=>harvest('${id}',c,f,w))))`);
    const bad = f => CROPS.flatMap((c, i) => ALL.flatMap((w, j) => f(R[i][j][0], R[i][j][1], w, c, R[i]) ? [] : [[c, w, ...R[i][j]]]));
    ok(`${name}: light, saver and recycler never change the time, plant food makes it 80%`, bad((a, b, w, c) => near(a.s, TIME[name][c], .06) && near(b.s, TIME[name][c] * .8, .06) && !a.fed && b.fed === 1), []);
    ok(`${name}: ${n} water a refill, ${n * .75} with the saver, as many refills with plant food as without`, bad((a, b, w) => a.refills === b.refills && [a, b].every(x => near(x.took, x.refills * n * (w.saver ? .75 : 1), 1e-9))), []);
    ok(`${name}: the recycler gives back 40% of exactly that, and the joined tanks stay level`, bad((a, b, w) => [a, b].every(x => near(x.net, x.took * (w.rec ? .6 : 1), 1e-6) && x.level)), []);
    ok(`${name}: that takes 2 s at 2 kW for each water, with and without plant food`, bad((a, b, w) => [a, b].every(x => near(x.rec, w.rec ? x.took * 4 / 60 : 0, 1e-4))), []);
    ok(`${name}: lamp and pump use the same energy for a harvest, and near the light 60% of the lamp`, bad((a, b, w, c, l) => near(b.lamp / a.lamp, 1, .003) && near(b.pump / a.pump, 1, .003) && near(a.lamp / l[0][0].lamp, w.light ? .6 : 1, .001)), []);
  }
  ok('in kW, without and with plant food: a tray 5.25 lamp and 0.75 pump, then a quarter more; the light takes 40% off the lamp only', await ev(`${KIT}return [['g3',0],['g3',1],['g6',0],['g6',1]].map(([i,f])=>[0,1].map(light=>{set({light});clear();put(i,'lettuce',f,{m:1});S.t=D.DAY+180;calm();M.sim(.05);return [gm.wants.lamps,gm.wants.drip].map(v=>r(v*60));}))`), [[[5.25, .75], [3.15, .75]], [[6.5625, .9375], [3.9375, .9375]], [[5.6, .8], [3.36, .8]], [[7, 1], [4.2, 1]]]);

  // ---- tanks ----
  await garden();
  ok('both at once on joined tanks: 1.5 and 0.75 taken, 0.9 comes back in 4.5 s, always level', await ev(`${KIT}clear();put('g6','herbs',1);put('g3','herbs',1);let level=true;const each=()=>{level&&=S.tankw.wtank===S.tankw.g50;},a=go(.05,{each}),x=[r(a.took),r(wet()),pend()],b=go(4.4,{each}),y=pend()>0;go(.1,{each});return [...x,y,r(wet()),pend(),level]`), [2.25, 15.75, .9, true, 16.65, 0, true]);
  await garden(`S.pipes=[['g50','g20']];W.relayout();`);
  ok('separate tanks: only what the shelf takes from the tank with the recycler comes back', await ev(`${KIT}clear();put('g6','herbs',1);put('g3','herbs',1);go(.05);const a=[r(S.tankw.wtank),r(S.tankw.g50),pend()];go(5);return [...a,r(S.tankw.wtank),r(S.tankw.g50),pend()]`), [8.25, 7.5, .6, 8.25, 8.1, 0]);
  ok('watering by hand: 2 for a shelf and 1 for a tray also with the saver, and 40% of that back', await ev(`${KIT}return [['g6',2],['g3',1]].map(([i,n])=>{clear();S.pipes=[['wtank','g50'],['wtank','g20']];S.tankw={wtank:9,g50:9};W.relayout();const p=put(i,'herbs',1,{d:0,m:.2});calm();M.finish({k:'plot',i,seed:null});const a=r(18-wet());go(5);return [a,r(18-wet()),p.f];})`), [[2, 1.2, 1], [1, .6, 1]]);
  ok('with too little water nothing is taken, caught or lost, and the plant food stays', await ev(`${KIT}clear();S.tankw={wtank:.3,g50:.3};put('g6','herbs',1);put('g3','herbs',1);const a=go(5);return [a.took,r(wet()),pend(),Q.spot('g6').p.f,Q.spot('g3').p.f]`), [0, .6, 0, 1, 1]);

  // ---- more recyclers, and one that is full. Every way of watering goes through waterPlants(), which catches 40% once and shares it ----
  const second = `${thing(21, 'wrecycle', X0 + 32, Y0 + 8, 16, 16)}S.pipes.push(['g50','g21']);W.relayout();`;
  await garden(second); ok('two recyclers share the 40% of both, and give it back in half the time for the same energy', await ev(`${KIT}clear();put('g6','herbs',1);put('g3','herbs',1);const a=go(.05),x=[r(a.took),pend(),r(G(21).pend??0)],b=go(2.15),y=pend()>0,c=go(.1);return [...x,y,r(wet()),pend(),G(21).pend??0,Math.abs(a.rec+b.rec+c.rec-2.25*4/60)<1e-4]`), [2.25, .45, .45, true, 16.65, 0, 0, true]);
  ok('whole harvests side by side: never more than 40%, with one or two', await (async () => { const l = []; for (const more of ['', second]) { await garden(more); l.push(await ev(`${KIT}clear();S.up.tank=2;S.tankw={wtank:20,g50:20};W.relayout();put('g6','tomato',1);put('g3','tomato',1);const a=go(500,{stop:()=>['g6','g3'].every(i=>ripe(i)())});clear();go(60);const v=[r(a.s,1),r(a.took),r(40-sum())];S.up.tank=0;return v`)); } return l; })(), Array(2).fill([288, 9, 5.4]));
  await garden(); ok('a full recycler keeps 8, says that water is lost, and plants and plant food notice nothing', await ev(`${KIT}clear();S.tankw={wtank:9,g50:9};G(20).pend=7.6;put('g6','herbs',1);put('g3','herbs',1);const before=C.fullText(G(20)),a=go(.05),x=[before,r(a.took),C.fullText(G(20)),['g6','g3'].map(i=>[Q.spot(i).p.m>.9,Q.spot(i).p.f]),r(wet()),pend()];go(45);return [...x,C.fullText(G(20)),pend(),C.recyclerFit(G(20))]`), ['', 2.25, 'Full, new water is lost', [[true, 1], [true, 1]], 15.76, 8, 'Was full, lost water', 0, { units: 1, plants: 3, need: 1 }]);

  // ---- pressure: a real generator with a tank of its own (g50, further from the plants) holds the base at 1 bar, also from a start just below it. A dry plant that is a hair short of ripe is then ripe, without one more refill ----
  await garden(`delete S.off.o2gen;S.pos.o2gen=[${X0 + 10},${Y0 + 8}];S.pos.wtank=[${X0 + 38},${Y0 + 14}];W.applyPos();S.pipes=[['wtank','g20'],['g50','o2gen']];W.relayout();`);
  const air = (i, c, o) => ev(`${KIT}set({});clear();put('${i}','${c}',${o.f ?? 1});S.tankw={wtank:12,g50:12};S.up.tank=2;W.relayout();S.setbar=${o.set ?? 1};S.bar=S.air=${o.start ?? .9999};gm.genOn=${!o.cold};const p=Q.spot('${i}').p,w0=S.tankw.wtank;let n=0,m=0,low=9,high=0,ran=0;
    for(;p.g<1&&n<40000;n++){S.t=D.DAY+180;S.power=S.core=20;gm.cut=false;S.tankw.g50=12;const was=p.m;M.sim(.05);if(p.m>was)m++;low=Math.min(low,S.bar);high=Math.max(high,S.bar);ran+=gm.genOn;}const s=n*.05;clear();for(let j=0;j<400;j++){S.power=S.core=20;S.tankw.g50=12;M.sim(.05);}const v=[m,r(w0-S.tankw.wtank-pend(),3),r(s,1),high<=1&&ran>0,low];S.up.tank=0;return v`);
  const RIPE = [['g3', 'herbs', 2, .9, 76.8], ['g6', 'herbs', 2, 1.8, 96], ['g3', 'tomato', 4, 1.8, 153.6], ['g6', 'tomato', 4, 3.6, 288]];
  for (const [name, o] of [['running', {}], ['from a cold start', { start: .99993, cold: 1 }]]) { const l = []; for (const [i, c] of RIPE) l.push(await air(i, c, o)); ok(`a generator ${name}: the same refills, 40% back, 80% of the time`, l.map((v, i) => [v[0], v[1], near(v[2], RIPE[i][4], .6), v[3], v[4] > .999]), RIPE.map(v => [v[2], v[3], true, true, true])); }
  ok('at 0.9 bar it takes a refill more, with and without plant food', [(await air('g3', 'herbs', { set: .9, start: .9 }))[0], (await air('g3', 'herbs', { set: .9, start: .9, f: 0 }))[0]], [3, 3]);

  // ---- power ----
  await garden();
  ok('low power: slower, for the same water and energy', await ev(`${KIT}return ['g6','g3'].map(i=>{const a=harvest(i,'herbs',1),b=harvest(i,'herbs',1,{},{p:4});return [b.s>2*a.s,b.refills===a.refills,Math.abs(b.net-a.net)<1e-6,...['lamp','pump','rec'].map(k=>Math.abs(b[k]/a[k]-1)<.005)];})`), Array(2).fill(Array(6).fill(true)));
  ok('a blackout halfway stops everything and takes no plant food; after it the harvest needs what was left', await ev(`${KIT}return ['g6','g3'].map(i=>{const whole=harvest(i,'herbs',1);clear();S.tankw={wtank:9,g50:9};put(i,'herbs',1);const p=Q.spot(i).p,a=go(1),before=[p.g,p.m,p.f,wet(),pend()];const dark=go(90,{p:0}),same=JSON.stringify(before)===JSON.stringify([p.g,p.m,p.f,wet(),pend()]);p.m=0;const dry=go(30,{p:0});p.m=before[1];
    const b=go(500,{stop:ripe(i)});clear();go(10);return [before[4]>0,same,dark.took+dry.took+dark.rec+dark.lamp+dark.pump,Math.abs(a.s+b.s-whole.s)<.06,Math.abs(18-sum()-whole.net)<1e-6];})`), Array(2).fill([true, true, 0, true, true]));

  // ---- the melter on the same tanks ----
  await garden(`delete S.off.melt;S.pipes.push(['wtank','melt']);W.relayout();S.tankw={wtank:12,g50:12};S.ice=6;`);
  ok('melter and recycler share the room in the tanks: a night of harvests loses no water and the tanks never overflow', await ev(`${KIT}clear();S.melt=.99;let took=0,off=0,over=0;const each=()=>{over=Math.max(over,wet()-24);};
    for(let n=0;n<3;n++){for(const i of ['g6','g3'])put(i,'herbs',1);const i0=S.ice,s0=sum(),a=go(100,{each});took+=a.took;off=Math.max(off,Math.abs(sum()-(s0-a.took*.6+2*(i0-S.ice))));}clear();go(60,{each});return [took,off<1e-6,over<1e-6,S.ice<6&&S.ice>=0,pend(),wet()>22]`), [13.5, true, true, true, 0, true]);
  ok('in full tanks both wait, use nothing and keep what they have', await ev(`${KIT}clear();S.tankw={wtank:12,g50:12};S.ice=2;S.melt=.5;G(20).pend=.6;const a=go(30);return [a.rec,gm.wants.melt,S.ice,r(S.melt),pend(),r(wet())]`), [0, 0, 2, .5, .6, 24]);

  // ---- away ----
  const away = (t, s, off) => garden().then(() => ev(`${KIT}clear();put('g6','herbs',1);put('g3','herbs',1);S.t=${t};calm();if(${off})M.catchUp(${s});else{gm.away=true;for(let i=0;i<${s}*20;i++)M.sim(.05);gm.away=false;}return ['g6','g3'].map(i=>{const p=Q.spot(i).p;return [p.c,r(p.g,2),p.f];}).concat([[r(wet(),3),pend()],r(S.power,1)])`));
  // the power may differ a little: in steps of a second a lamp starts a moment after each refill
  const day = [await away(60, 110, false), await away(60, 110, true)], night = [await away('D.DAY+90', 60, false), await away('D.DAY+90', 60, true)];
  ok('away by day: two harvests ripe and still fed, for 2.7 water in total', day[1].slice(0, 3), [['herbs', 1, 1], ['herbs', 1, 1], [15.3, 0]]);
  ok('the same as playing, by day and by night', [day, night].map(([a, b]) => [0, 1].every(i => a[i][0] === b[i][0] && near(a[i][1], b[i][1], .02) && a[i][2] === b[i][2]) && near(a[2][0], b[2][0], 1e-3) && a[2][1] === b[2][1] && near(a[3], b[3], .5) && a[3] < 16), [true, true]);
  await garden(); ok('away without power nothing grows, runs or gets lost', await ev(`${KIT}clear();put('g6','herbs',1,{g:.4});put('g3','herbs',1,{g:.4});G(20).pend=.6;S.t=D.DAY+90;calm(0);M.catchUp(60);return [...['g6','g3'].flatMap(i=>{const p=Q.spot(i).p;return [p.g,p.f];}),pend(),wet()]`), [.4, 1, .4, 1, .6, 18]);

  // ---- saving ----
  await garden(`S.tankw={wtank:12,g50:12};`);
  const kept = `['g6','g3'].map(i=>{const q=Q.spot(i);return [q.p.c,q.p.f,q.p.n,Q.manyOf(q.t),q.t.fed,q.t.auto??0,Q.lightsOver(q).length];}).concat([pend(),S.tankw,S.pipes,S.up.drip2,S.v])`;
  await ev(`${KIT}clear();put('g6','herbs',1,{g:.2,m:.9,n:2});put('g3','herbs',1,{g:.2,m:.9,n:2});G(20).pend=.6`); const was = await ev(`${KIT}return ${kept}`); await reload();
  ok('a reload keeps plant food, light, saver, pipes and the water in the recycler, in a v7 save', [await ev(`gm.paused=true;${KIT}return ${kept}`), was[2], was[6]], [was, .6, 7]);
  ok('and halfway a harvest the rest goes on the same after a save', await ev(`${KIT}const part=save=>{S.objs.find(o=>o.id===20).pend=0;clear();S.tankw={wtank:9,g50:9};put('g6','herbs',1);put('g3','herbs',1);let a=go(1);if(save){const d=V.merge(JSON.parse(JSON.stringify(S)));S.objs=d.objs;S.tankw=d.tankw;S.pipes=d.pipes;W.relayout();}const b=go(500,{stop:()=>['g6','g3'].every(i=>ripe(i)())});clear();go(10);return [r(a.s+b.s,2),r(a.took+b.took),r(18-sum())];};return [part(0),part(1)]`), Array(2).fill([96, 4.5, 2.7]));

  // ---- research ----
  ok('Composting and the Water recycler do not need each other', await ev(`const up=k=>[k,...D.TECH[k][3].flatMap(up)];return [up('compost').includes('wrecycle'),up('wrecycle').includes('compost')]`), [false, false]);
  const lab = (more = '') => garden(`S.objs=S.objs.filter(o=>o.k!=='wrecycle');S.pipes=[['wtank','g50']];delete S.tech.wrecycle;S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 30},${Y0 + 8}];S.up.aicomp=1;S.aiSide='right';W.applyPos();W.relayout();S.tech.computing=1;S.bag={sci2:4,sci3:4};${more}`);
  await lab(); ok('the Water recycler is studied while fed plants grow: both take their normal time', await ev(`${KIT}const B=await import('/js/bench.js');clear();put('g6','herbs',1);put('g3','herbs',1);B.startProject('wrecycle');const need=B.labSecs(),kw=B.labKW(),p=Q.spot('g3').p;let done=0,grown=0,t=0;const known=D.known('wrecycle');go(200,{each:()=>{t+=.05;if(!S.res&&!done)done=t;if(p.g>=1&&!grown)grown=t;}});return [known,Math.abs(done-need)<.1,kw,r(grown,2),S.tech.wrecycle,D.known('wrecycle')]`), [false, true, 30, 76.8, 1, true]);
  await lab(`${thing(20, 'wrecycle', X0 + 32, Y0 + 32, 16, 16)}S.pipes.push(['wtank','g20']);W.relayout();`);
  const plan = await ev(`${KIT}const B=await import('/js/bench.js');clear();put('g6','herbs',1,{m:1});put('g3','herbs',1,{m:1});G(20).pend=.8;B.startProject('wrecycle');S.res.t=10*B.labRate('wrecycle');S.t=D.DAY+90;calm();M.sim(.05);calm();const f=M.forecast();let off=null,done=null;for(let t=0;t<300&&(done===null||off===null);t+=.05){M.sim(.05);if(off===null&&gm.pace<.99)off=t;if(!S.res&&done===null)done=t;}return [f.off,off,f.lab,done]`);
  ok('the forecast counts study, lamps, pumps and recycler together, and comes true', [near(plan[0], plan[1], 4), near(plan[2], plan[3], 2), near(plan[3], 10, .2), plan[1] > 15], Array(4).fill(true));

  // ---- the forecast without a study ----
  await garden();
  ok('it counts a quarter more recycling with plant food, and none without a recycler', await ev(`${KIT}const f=n=>{clear();put('g6','herbs',n,{m:1});put('g3','herbs',n,{m:1});return C.recycleLoad().map(l=>l.flow);},[a,...more]=f(0),[b]=f(1);set({rec:0});return [more.length,r(b/a),a>0,C.recycleLoad()]`), [0, 1.25, true, []]);
  const cast = f => garden().then(() => ev(`${KIT}clear();put('g6','tomato',${f},{m:1});put('g3','tomato',${f},{m:1});S.t=D.DAY+100;calm();M.sim(.05);calm();const c=M.forecast().off;let t=0;for(;gm.pace>=.99&&t<400;t+=.25)M.sim(.25);return [c,t]`)), [c0, c1] = [await cast(0), await cast(1)];
  ok('and tells when the power runs low, sooner with plant food', [c1[0] < c0[0], near(...c0, 6), near(...c1, 6)], [true, true, true]);
  await garden(`gm.paused=false;S.t=D.DAY+180;for(const o of S.objs)if(o.plot)Object.assign(o.plot,{c:'herbs',g:.7,m:1,f:1});W.obj('g20').pend=4;gm.panned=true;gm.camX=${X0 + 56}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2`); await sleep(300); await shot('fed-garden');
  ok('no errors in the console', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
