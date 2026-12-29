// Breeding, in headless Chromium: the project, what one step costs, growing time and water in every soil, by hand and by itself, at home and away, the forecast, the window with quick presses, moving and picking up the table, saving, and damaged saves.
// node tests/breeding.mjs [screenshot folder]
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
const PAUSE = 450, read = sel => /(crop(Yes|Ripe)|breedYes)/.test(sel) && sleep(PAUSE);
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
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8], watertray: [24, 16] };
const thing = (id, k, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},e:0,dust:0,${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const plant = (id, k, x, y, crop, turned) => thing(id, k, x, y, `w:${SIZES[k][turned ? 1 : 0]},h:${SIZES[k][turned ? 0 : 1]},plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}`);
const LX = X0 + 88, LY = Y0 + 28, light = (id, x = LX, y = LY) => thing(id, 'glight', x, y, 'w:8,h:8');
const T = [X0 + 32, Y0 + 24];
// two joined tanks and the Breeding table (g20) in the west room; in the east one a garden bed (p0), a slim planter (g1), a pot (g2), a deep bed (g4), a growing shelf (g6) and a water tray (g3), with a shared light (g9) if asked. The player stands by the table
const garden = (crop = {}, more = '') => farm([[6, 4], [7, 4]], [6, 4, 'W'], `delete S.off.p0;S.pos.p0=[${X0 + 56},${Y0 + 2}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(1, 'slim', X0 + 56, Y0 + 40, crop)}${plant(2, 'pot', X0 + 84, Y0 + 40, crop)}${plant(4, 'deepbed', X0 + 84, Y0 + 2, crop)}${plant(6, 'gshelf', X0 + 56, Y0 + 28, crop)}${plant(3, 'watertray', X0 + 84, Y0 + 22, crop)}${thing(50, 'wtank', X0 + 12, Y0 + 34, 'w:14,h:16')}${thing(20, 'breeder', T[0], T[1], 'w:16,h:16')}S.pipes=[['wtank','g50']];S.tankw={wtank:9,g50:9};W.relayout();S.up.drip=S.up.drip2=0;for(const k of D.KEYS)S.up[k]=S.tech[k]=1;Object.assign(S.tech,{glight:1,gshelf:1,watertray:1,compost:1,collectSeeds:1,breeding:1});S.breed={};gm.breedAsk=gm.breedPick=null;S.les={};S.res=null;Object.assign(S.st,{plant:0,water:0,harvest:0});Object.assign(M.P,{x:${X0 + 40},y:${Y0 + 46}});document.querySelectorAll('.float').forEach(e=>e.remove());gm.paused=false;${more}`);
const SOILS = [0, 'g1', 'g2', 'g4', 'g6', 'g3'];
const near = (a, b, by) => Math.abs(a - b) <= by, done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const LIB = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),B=await import('/js/breeding.js');const calm=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;},wet=()=>H.waterIn(W.tanks());
// grows one plant at night with drip irrigation, everything else empty: seconds, refills, water, and kWh of the lamp and of the irrigation
const grow=(i,k,{f=0,l=0,v=0,t=D.DAY+180,n=0,dt=.05}={})=>{S.objs=S.objs.filter(o=>o.k!=='glight');if(l)S.objs.push({id:9,k:'glight',big:0,x:${LX - 12},y:${LY - 6},w:8,h:8});S.up.drip=1;S.up.drip2=v;W.relayout();for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});const p=Object.assign(Q.spot(i).p,{c:k});if(f)p.f=1;if(n)p.n=n;let used=0,refills=0,lamp=0,pipe=0,c=0;gm.away=true;
for(;p.g<1&&c<20000;c++){S.t=t;calm();if(S.tankw.wtank<6)S.tankw={wtank:12,g50:12};const w=wet(),m=p.m;M.sim(dt);used+=w-wet();if(p.m>m)refills++;lamp+=(gm.wants.lamps||0)*dt;pipe+=(gm.wants.drip||0)*dt;}
gm.away=false;return {s:c*dt,refills,used,lamp,pipe};};`;
const count = sel => ev(`return document.querySelectorAll(${JSON.stringify(sel)}).length`);
const lv = code => ev(LIB + code);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---------- the project and the table ----------
  ok('Tier 3, 6 advanced and 6 tech packs, after Collect seeds and Composting', await ev(`const N=await import('/js/bench.js');return [D.TECH.breeding.slice(0,4),D.costOf('breeding'),N.needsAI('breeding'),D.gatesOf('breeder')]`), [['Farming', 3, 6, ['collectSeeds', 'compost']], { sci2: 6, sci3: 6 }, true, ['breeding']]);
  ok('nothing else needs it: no recipe, project or mission', await ev(`const G=await import('/js/guide.js');return [D.RECIPES.some(r=>r[3].some(c=>c.breeder)),Object.values(D.TECH).some(t=>t[3].includes('breeding')),G.MI.some(m=>/breed/i.test(JSON.stringify(m)))]`), [false, false, false]);
  await garden();
  ok('indoors, no cable, 4 iron plates, 2 copper ingots and 2 glass, and every item table knows it', await ev(`const o=W.obj('g20');return [D.RECIPES.find(r=>r[0]==='breeder')[3],D.SIZE.breeder,W.fitsOut({k:'breeder',x:0,y:320,w:16,h:16}),W.plugs(o),D.maxN('breeder','x'),D.canPlace('breeder'),D.keeps('breeder'),['breeder','breeding','seedSpeed','seedWater'].map(k=>D.SPR[k]?.length),D.PART.breeder,D.ITEMN.breeder,!!D.INFO.breeder]`), [[{ ironbar: 4, copperbar: 2, glass: 2 }], [16, 16], false, false, 1, true, true, [8, 8, 8, 8], 'Breeding table', 'Breeding table', true]);

  await ev(`const r=W.obj('g20');gm.panned=true;gm.camX=r.x+30-gm.VW/2;gm.camY=r.y+8-gm.VH/2;M.P.x=r.x+44;`); await zoom(4); await sleep(300); await shot('farm'); await zoom(2);

  // ---------- the price ----------
  ok('exactly 8 crops and 2 plant food, and nothing else', await lv(`S.bag={lettuce:9,plantfood:3,potato:8,seedLettuce:8};S.cr=77;const r=B.breed('lettuce','fast');return [r,S.bag,S.cr,S.breed]`), [true, { lettuce: 1, plantfood: 1, potato: 8, seedLettuce: 8 }, 77, { lettuce: { fast: 1 } }]);
  ok('too little of either: nothing changes', await lv(`S.breed={};const r=[];for(const bag of [{lettuce:7,plantfood:9},{lettuce:9,plantfood:1},{seedLettuce:64,plantfood:9},{potato:9,plantfood:9},{}]){S.bag={...bag};r.push(B.breed('lettuce','water'),JSON.stringify(S.bag)===JSON.stringify(bag));}return [r.filter((_,i)=>!(i%2)).some(Boolean),r.filter((_,i)=>i%2).every(Boolean),S.breed]`), [false, true, {}]);
  ok('three steps of each and not one more', await lv(`S.breed={};S.bag={potato:64,plantfood:20};const r=[];for(const k of ['fast','water'])for(let i=0;i<5;i++)r.push(+B.breed('potato',k));return [r.join(''),S.breed,S.bag,B.breed('potato','taste'),B.breed('toString','fast'),B.fastPart('potato'),B.waterPart('potato'),B.fastPart('lettuce'),B.fastPart(null)]`), ['1110011100', { potato: { fast: 3, water: 3 } }, { potato: 16, plantfood: 8 }, false, false, .85, .76, 1, 1]);

  // ---------- time, water and power in every soil ----------
  for (const i of SOILS) {
    const soil = i === 0 ? 'bed' : await ev(`return W.obj('${i}').k`);
    await garden(); const [a, b, c, d] = await lv(`const r=[grow(${JSON.stringify(i)},'lettuce')];for(const x of [{fast:1},{fast:3},{fast:3,water:3}]){S.breed={lettuce:x};r.push(grow(${JSON.stringify(i)},'lettuce'));}return r`);
    ok(`${soil}: 5% and 15% less time, the same energy and water`, [near(b.s / a.s, .95, .004), near(c.s / a.s, .85, .004), near(c.lamp / a.lamp, 1, .004), near(c.pipe / a.pipe, 1, .01), near(c.used, a.used, 1e-6), c.refills === a.refills], Array(6).fill(true));
    ok(`${soil}: and 24% less water with the same number of refills`, [near(d.used / a.used, .76, 1e-6), d.refills === a.refills, near(d.s, c.s, 1e-6)], [true, true, true]);
  }
  await garden();
  ok('it adds up with plant food, the shared light, the Water saver, daylight and the next harvest', await lv(`const o=[{f:1},{l:1},{v:1},{t:60},{n:1}],k='tomato',go=()=>o.map(x=>grow('g3',k,x));const a=go();S.breed={tomato:{fast:2,water:1}};const b=go();return b.map((x,i)=>[Math.abs(x.s/a[i].s-.9)<.004,Math.abs(x.used/a[i].used-.92)<1e-6,i===3||Math.abs(x.lamp/a[i].lamp-1)<.004])`), Array(5).fill([true, true, true]));
  ok('another crop notices nothing', await lv(`S.breed={potato:{fast:3,water:3}};const a=grow(0,'lettuce');S.breed={};const b=grow(0,'lettuce');return JSON.stringify(a)===JSON.stringify(b)`));

  // ---------- by hand, and a nearly empty tank ----------
  for (const [i, many] of [[0, 1], ['g6', 2]]) {
    await garden({ c: 'lettuce', g: .2, m: .1 }, `S.breed={lettuce:{water:2}};S.tankw={wtank:3,g50:3};`);
    ok(`by hand ${many} plant${many > 1 ? 's' : ''} take 16% less water`, await lv(`M.addTask({k:'plot',i:${JSON.stringify(i)}});run(12,()=>!M.P.cur&&!M.P.queue.length);return [+(6-wet()).toFixed(6),S.st.water,Q.spot(${JSON.stringify(i)}).p.m>.9]`), [.84 * many, 1, true]);
  }
  ok('a tank with just enough waters a plant, one with less does not, and nothing is taken then', await lv(`S.breed={lettuce:{water:1}};S.up.drip2=0;const r=[];for(const n of [.92,.91]){S.tankw={wtank:n/2,g50:n/2};r.push(H.refill(0),+wet().toFixed(6));}S.up.drip2=1;S.tankw={wtank:1,g50:1};r.push(H.refill('g6'),+wet().toFixed(6));return r`), [true, 0, false, .91, true, .62]);

  // ---------- at home, away, without power, and the forecast ----------
  const day = (how, more = '') => garden({}, `S.up.drip=1;S.breed={lettuce:{fast:2,water:3},strawberry:{fast:3,water:1}};S.tankw={wtank:12,g50:12};S.t=30;S.power=S.core=20;S.objs.push({id:30,k:'rtg',big:1,x:560,y:420,w:24,h:16,e:0,dust:0},{id:31,k:'rtg',big:1,x:590,y:420,w:24,h:16,e:0,dust:0});S.wires.push(['base','g30'],['base','g31']);W.relayout();for(const [i,k] of [[0,'lettuce'],[1,'strawberry'],[2,'lettuce'],[3,'strawberry'],[4,'lettuce'],[5,'lettuce']])Object.assign(i?S.objs[i-1].plot:S.plots[0],{c:k,g:0,m:1});${more}`).then(() => lv(`${how};return [S.plots[0],...S.objs.filter(o=>o.plot).map(o=>o.plot)].map(p=>p.g).concat(wet())`));
  const home = await day(`gm.away=true;for(let i=0;i<800;i++)M.sim(.05);gm.away=false`), away = await day(`M.catchUp(40)`);
  ok('40 seconds away grow and drink as much as 40 seconds at home', [home.every((v, i) => near(v, away[i], .03)), home[0] > .5], [true, true]);
  const dark = await day(`S.t=D.DAY+180;gm.away=true;for(let i=0;i<400;i++){S.power=S.core=0;S.wires=[];M.sim(.05);}gm.away=false`, `S.objs=S.objs.filter(o=>o.k!=='rtg');S.wires=[];W.relayout();`);
  ok('a blackout stops them like any plant, and nothing drinks', [dark.slice(0, 6).every(g => g < .01), dark[6]], [true, 24]);
  await garden({ c: 'lettuce', g: .2, m: 1 });
  ok('lamps and irrigation take 1/0.85 as much while it grows, and the forecast sees it', await lv(`S.up.drip=1;S.t=D.DAY+180;const at=()=>{calm();M.sim(.0001);return [gm.wants.lamps,gm.wants.drip]};const a=at(),fa=M.forecast();S.breed={lettuce:{fast:3}};const b=at(),fb=M.forecast();const end=f=>f.off??f.empty??JSON.stringify(f);return [b.map((v,i)=>Math.abs(v/a[i]-1/.85)<1e-6),JSON.stringify(fa)!==JSON.stringify(fb)]`), [[true, true], true]);

  // ---------- the window ----------
  const bag = `S.bag={lettuce:20,plantfood:6,iron:8,copper:8};S.inv=[];`, pay = () => ev(`return [S.bag.lettuce,S.bag.plantfood,S.cr,S.breed]`);
  for (const [w, h, finger] of [[1440, 900, false], [390, 844, true], [320, 568, true], [844, 390, true]]) {
    await screen(w, h, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, size = `${w} by ${h}`;
    const quick = async (p, n, gap = 60) => { for (let i = 0; i < n; i++) { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(gap); } };
    await garden({}, `gm.touchy=${finger};${bag}`);
    // opened as a player does, with a full backpack
    { await ev(`const r=W.obj('g20');gm.panned=true;gm.camX=r.x+8-gm.VW/2;gm.camY=r.y+8-gm.VH/2;`); await quick(await spot(T[0] + 8, T[1] + 8), 1); await done(); await sleep(100); }
    ok(`${size}: a press on the table opens it, also with a full backpack`, [await ev(`return [U.isOn('machine'),D.bagCells()>=D.bagCap()]`), await text('#mtitle')], [[true, true], 'Breeding table #20']);
    await shot(`table-${w}`);
    await hit('[data-x="breedAsk:fast"]');
    ok('Improve asks and takes nothing yet', [await pay(), (await text('.bask')).startsWith('Use 8 lettuce and 2 plant food? Lettuce will then always need 5% less time.')], [[20, 6, 200, {}], true]); await shot(`ask-${w}`);
    ok('the question and its buttons fit', await ev(`const p=document.querySelector('#machine').getBoundingClientRect();return [...document.querySelectorAll('.bask button,.breed button')].map(b=>b.getBoundingClientRect()).every(r=>r.width>=44&&r.height>=43&&r.left>=p.left&&r.right<=p.right)&&document.querySelector('#machine').scrollWidth<=document.querySelector('#machine').clientWidth`));
    await hit('[data-x="breedNo"]'); ok('Cancel takes nothing', await pay(), [20, 6, 200, {}]);
    // a yes right after the question does nothing, and quick presses never add up to one
    await hit('[data-x="breedAsk:fast"]'); await ev(`U.doX('breedNo');U.doX('breedAsk:fast');U.doX('breedYes')`); ok('a yes at once does nothing', await pay(), [20, 6, 200, {}]);
    const yes = await at('[data-x="breedYes"]'); await ev(`U.doX('breedNo');U.doX('breedAsk:fast')`); await quick(yes, 6, 100); ok('six quick presses are no yes', await pay(), [20, 6, 200, {}]);
    await sleep(500); await quick(yes, 4, 50); ok('after a moment four quick presses are one yes: one step, paid once', await pay(), [12, 4, 200, { lettuce: { fast: 1 } }]);
    await sleep(500); await hit('[data-x="breedAsk:water"]'); await hit('[data-x="breedYes"]'); ok('and one step of the other kind', await pay(), [4, 2, 200, { lettuce: { fast: 1, water: 1 } }]);
    ok('it shows the levels', (await text('#minv')).includes('Now 5% less time. Next: 10% less time') && (await text('#minv')).includes('Now 8% less water. Next: 16% less water')); await shot(`done-${w}`);
    await hit('[data-x="breedAsk:fast"]'); ok('with too little it asks nothing and says why', [await count('.bask'), await text('.bsay'), (await pay()).slice(0, 2)], [0, 'You need 8 lettuce, and have 4', [4, 2]]);
    await ev(`S.breed.lettuce={fast:3,water:3};S.bag.lettuce=20;U.hud()`); ok('at the top there is nothing left to press', [await count('[data-x^="breedAsk"]'), (await text('#mout')).trim()], [0, 'Lettuce cannot get any better.']);
    // the question goes away with its crop, its goods and its window
    await ev(`S.breed={};${bag}S.bag.potato=9;U.doX('breedAsk:fast');U.doX('breedCrop:potato');U.hud()`); ok('another crop takes the question away', [await count('.bask'), await ev(`return gm.breedPick`)], [0, 'potato']);
    await ev(`U.doX('breedCrop:lettuce');U.doX('breedAsk:fast');S.bag.plantfood=1;U.hud()`); ok('so does spending the plant food', await count('.bask'), 0);
    await ev(`S.bag.plantfood=4;U.doX('breedAsk:fast');M.P.x+=70;run(.2)`); ok('walking away closes the window, and then a yes does nothing', [await ev(`return U.isOn('machine')`), await ev(`await new Promise(r=>setTimeout(r,450));U.doX('breedYes');return S.breed`)], [false, {}]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({}, `S.bag={lettuce:8,plantfood:2};S.power=S.core=0;gm.lampsOff=true;gm.cut=true;gm.xmId=20;U.panel('machine');`);
  ok('the table works in a blackout and uses no power', await lv(`U.doX('breedAsk:water');await new Promise(r=>setTimeout(r,450));U.doX('breedYes');return [S.breed,S.bag]`), [{ lettuce: { water: 1 } }, { lettuce: 0, plantfood: 0 }]);
  await garden({}, `S.bag={lettuce:8,plantfood:2};gm.xmId=20;U.panel('machine');U.doX('breedAsk:fast');`);
  ok('by keyboard one Enter on the yes is enough', await ev(`await new Promise(r=>setTimeout(r,450));document.querySelector('[data-x="breedYes"]').click();return S.breed`), { lettuce: { fast: 1 } });

  // ---------- moving, picking up, saving ----------
  await garden({ c: 'lettuce', g: .5, m: 1 }, `S.breed={lettuce:{fast:2}};gm.xmId=20;U.panel('machine');`);
  ok('picked up it closes its window and keeps every level, and a new one shows them', await ev(`U.use('g20','take');const a=[!!W.obj('g20'),S.bag.breeder,U.isOn('machine'),JSON.stringify(S.breed)];S.objs.push({id:21,k:'breeder',x:${T[0]},y:${T[1]},w:16,h:16});W.relayout();gm.xmId=21;U.panel('machine');U.hud();return [...a,document.querySelectorAll('.pips i.on').length]`), [false, 1, false, '{"lettuce":{"fast":2}}', 2]);
  await garden({}, `S.bag={lettuce:8,potato:8,iron:8,copper:8};S.inv=[];`);
  ok('with a full backpack it stays where it is', await ev(`U.use('g20','take');return [!!W.obj('g20'),S.bag.breeder||0]`), [true, 0]);
  await garden({}, `S.breed={lettuce:{water:2}};S.objs=S.objs.filter(o=>o.id===20);S.pipes=[];S.off.p0=S.off.wtank=1;W.relayout();`);
  ok('moving it changes nothing else', await ev(`I.startMove('g20');for(const [x,y] of [[8,-8],[0,-8],[0,8],[8,8],[0,-16],[0,16],[8,16]]){I.dragItem(${T[0]}+x,${T[1]}+y);if(gm.arrD.ok&&(W.item('g20').x!==gm.arrD.x||W.item('g20').y!==gm.arrD.y))break;}const a=gm.arrD.ok,x=W.item('g20').x-${T[0]},y=W.item('g20').y-${T[1]};I.endMove(true);run(6,()=>!M.P.cur&&!M.P.queue.length);const o=W.obj('g20');return [a,!!(x||y),o.x-${T[0]}===x&&o.y-${T[1]}===y,S.breed]`), [true, true, true, { lettuce: { water: 2 } }]);
  await garden({ c: 'lettuce', g: .5, m: 1 }, `S.breed={lettuce:{fast:2,water:3},grapes:{water:1}};`); await reload();
  ok('a reload keeps the levels, the table and the save format', await lv(`return [S.breed,W.obj('g20')?.k,S.v,Q.cropTime('lettuce'),+Q.slowOf(Q.SOIL.bed,'lettuce').toFixed(6)]`), [{ lettuce: { fast: 2, water: 3 }, grapes: { water: 1 } }, 'breeder', 7, await ev(`return +(D.CROPS.lettuce.time*.9).toFixed(1)+' min'`), .9]);
  ok('damaged levels are repaired, older farms start without', await ev(`const c=b=>{const d=JSON.parse(JSON.stringify(S));if(b===undefined)delete d.breed;else d.breed=b;const s=V.merge(d);return [s.breed,s.v]};return [undefined,null,7,'x',[1],{lettuce:7,potato:null,carrot:[3]},{lettuce:{fast:9,water:-2,taste:3},potato:{fast:1.9,water:'3'},unicorn:{fast:3},herbs:{fast:null,water:0},carrot:{water:1e99}}].map(c)`), [...Array(6).fill([{}, 7]), [{ lettuce: { fast: 3 }, potato: { fast: 1 }, carrot: { water: 3 } }, 7]]);
  ok('names of an object are no crop, and a damaged table gets its size back', await ev(`const d=JSON.parse(JSON.stringify(S));d.breed=JSON.parse('{"__proto__":{"fast":3},"constructor":{"fast":3},"lettuce":{"__proto__":{"fast":3}}}');Object.assign(d.objs.find(o=>o.k==='breeder'),{w:-4,h:'x'});const s=V.merge(d),o=s.objs.find(o=>o.k==='breeder');return [s.breed,o.w,o.h]`), [{}, 16, 16]);
  ok('a new farm has nothing improved', await ev(`return V.fresh().breed`), {});

  // ---------- what the player reads ----------
  await garden({ c: 'lettuce', g: .5, m: 1 }, `S.breed={lettuce:{fast:1,water:2}};S.up.drip=S.up.drip2=1;`);
  ok('the menu of a plant shows it, with the water of one refill', await ev(`const r=i=>Object.fromEntries(U.statsOf(i).rows.filter(Boolean));return [r('p0').Bred,r('p0')['Water saver'],r('g6')['Water saver'],r('g3')['Waters itself']]`), ['5% less time, 16% less water', '0.63 water a refill', '1.26 water a refill', '0.63 water a refill']);
  ok('and so do the menu of the table and the seed bar', await ev(`return [U.statsOf('g20').rows,document.querySelector('#seeds [data-seed="lettuce"]')?.title.includes('grows in '+(+(D.CROPS.lettuce.time*.95).toFixed(1))+' min')]`), [[['Uses', 'No power'], ['Improved crops', 'Lettuce']], true]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await ev(`gm.touchy=${finger};U.panel('help')`);
    for (const [id, words] of [['rec:breeder', ['8 of the crop', 'never coins']], ['tech:breeding', ['Tier 3']], ['les:breeding', [finger ? 'Tap it' : 'Click it']], ['how:Breeding crops', ['5%, 10%, 15% less time', '8%, 16%, 24% less water']], ['crop:lettuce', ['5% less time, 16% less water']]]) {
      await ev(`U.doX(${JSON.stringify('fg:open:' + id)},1);U.hud()`); const t = await text('#helppage'); ok(`${finger ? 'phone' : 'desktop'}: ${id}`, [words.filter(x => !t.includes(x)), /undefined|NaN|[{}|]/.test(t)], [[], false]); if (id.startsWith('how')) await shot('guide-' + (finger ? 'phone' : 'desktop'));
    }
    await ev(`U.panel(null)`);
  }
  const base = () => ev(`const H=await import('/js/handbook.js');return JSON.stringify(H.topics().filter(t=>/What uses power|Water and ice/.test(t.t)))+H.fact('gshelf')+H.fact('drip')`), before = await (ev(`S.breed={}`), base()); await ev(`S.breed={herbs:{fast:3},lettuce:{fast:3},potato:{fast:3},carrot:{fast:3}}`);
  ok('tables about the soils do not change with it', await base() === before);
} catch (e) { failed++; console.log('FAIL', e.stack || e.message); await shot('failure'); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
