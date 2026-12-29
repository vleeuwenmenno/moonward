// The Water tray, in headless Chromium: its project and the glass it needs, printing, placing and turning, time, water and power against a garden bed, its own pump with and without drip irrigation and Water saver, low tanks, blackout, what does not fit, watering by hand, moving, saves, being away, forecast, words and pictures, by mouse and finger.
// node tests/tray.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';
import { DAY } from '../game/js/time.js';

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
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// the ground ignores presses for a moment after an answer about clearing
const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await settle();
  await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const RUN = `const Q=await import('/js/plots.js'),go=(sec,o={})=>{for(let n=0;n<sec*4;n++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=S.setbar=o.air??1;gm.genOn=false;if(o.water!==0)for(const s of Q.spots())if(s.p.m<=0)s.p.m=1;M.sim(.25);}gm.cut=false;},ripe=(p,o)=>{let n=0;for(;p.g<1&&n<9000;n+=.25)go(.25,o);return Math.round(n);};`;
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };
const SIZES = { slim: [24, 8], pot: [8, 8], watertray: [24, 16] };
const box = id => ev(`const r=W.item('${id}');return [r.x,r.y,r.w,r.h]`);
// a garden bed, a tray that lies flat (g3) and a turned one (g5) in the east room, a full water tank in the west one, and the astronaut between them. No drip irrigation
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};${plant(3, 'watertray', X0 + 60, Y0 + 34, 0, crop)}${plant(5, 'watertray', X0 + 92, Y0 + 8, 1, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 29}});delete S.up.drip2;for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1,herbs:1,drip:1,grinder:1,watertray:1};S.seed='lettuce';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const WET = `Math.round(Object.values(S.tankw).reduce((a,b)=>a+b,0)*100)/100`;
const two = async (width, height, finger) => { await screen(width, height, finger); await zoom(finger ? 1.6 : 2); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- the project and the recipe ----
  ok('4 iron plates, 2 copper ingots and 2 glass, as big as a garden bed, one a slot', await ev(`return [D.RECIPES.find(r=>r[0]==='watertray')[3],D.SIZE.watertray,D.dim('watertray'),D.maxN('watertray','bag'),D.canPlace('watertray'),D.STK.watertray]`), [[{ ironbar: 4, copperbar: 2, glass: 2 }], [24, 16], [1, 1], 1, true, 1]);
  ok('Farming, Tier 2, 5 field and 5 tech packs, after Drip irrigation and the Grinder, on the basic bench', await ev(`const B=await import('/js/bench.js');return [D.TECH.watertray[0],D.TECH.watertray[1],D.costOf('watertray'),D.TECH.watertray[3],D.TECH.watertray[5],B.needsAI('watertray')]`), ['Farming', 2, { sci1: 5, sci2: 5 }, ['drip', 'grinder'], 'Water tray', false]);
  ok('who knows it can make glass: everything on the way needs Tier 2 at most, and the grinder can be printed', await ev(`const way=new Set(),go=k=>{if(!way.has(k)){way.add(k);D.TECH[k][3].forEach(go);}};go('watertray');S.tech=Object.fromEntries([...way].map(k=>[k,1]));return [[...way].every(k=>D.TECH[k][1]<3),D.known('grinder'),D.known('furnace'),D.FROM.glass[0],Object.keys(D.STEPS.glass),D.known('watertray')]`), [true, true, true, 'quartz', ['grinder', 'furnace'], true]);
  ok('optional: only the project Water recycler asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('watertray')),D.RECIPES.filter(r=>r[3].some(c=>c.watertray)).length,G.MI.filter(m=>/tray/i.test(m.map(String).join())).length]`), [['wrecycle'], 0, 0]);
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `gm.touchy=${finger};S.objs=[];S.off.p0=1;S.res=null;S.les={};S.tech={beds:1,potato:1,drip:1};S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 66},${Y0 + 12}];W.applyPos();W.relayout();S.bag={sci1:5,sci2:5};S.mat={ironbar:4,copperbar:2,glass:2};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    const choose = () => ev(`gm.tsel='watertray';const R=await import('/js/tree.js');R.closePop();R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});document.querySelector('.tn[data-t="watertray"]').click()`);
    await choose(); ok(`${who}: locked without the Grinder`, await ev(`return document.querySelector('#techinfo .go').disabled`)); await ev(`S.tech.grinder=1;U.hud()`); await choose(); await sleep(80); await shot(`tree-${who}`);
    ok(`${who}: known only after the study, which takes the packs once`, [await ev(`return D.known('watertray')`), (await hit('#techinfo .go'), await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<50*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,D.known('watertray'),S.les.watertray]`))], [false, ['watertray', 0, 0, true, 2]]);
    await ev(`S.bag={};Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 34},path:[],queue:[],cur:null});gm.st='base';U.panel('craft')`); await hit('[data-x="pick:watertray"]'); await shot(`print-${who}`); await hit('[data-craft="watertray"]');
    ok(`${who}: the base printer makes one of exactly that`, await ev(`for(let i=0;i<400&&S.job;i++){S.power=20;M.sim(.1);}const r=[S.out.watertray,['ironbar','copperbar','glass'].map(k=>S.mat[k]||0)];U.xfer('out','bag','watertray',1);U.panel(null);return [...r,S.bag.watertray]`), [1, [0, 0, 0], 1]);
    await hit('#bbuild'); await hit('[data-place="watertray"]'); const flat = await box('new'); await sleep(80); await shot(`ghost-${who}`); await hit('[data-mv="turn"]'); const turned = await box('new'); await hit('[data-mv="turn"]');
    ok(`${who}: Build finds a place, and ↻ turns it around its middle`, [flat.slice(2), turned, await box('new'), await ev(`return gm.arrD.ok`)], [[24, 16], [flat[0] + 4, flat[1] - 4, 16, 24], flat, true]);
    await hit('[data-mv="0"]'); ok('✕ costs nothing', await ev(`return [S.bag.watertray,S.objs.length,gm.arr]`), [1, 0, false]);
    await ev(`I.startPlace('watertray')`); await hit('[data-mv="1"]'); await done(); ok('✓ puts it down with one empty place', await ev(`const o=S.objs[0];return [S.bag.watertray,o.k,o.w,o.h,o.plot]`), [0, 'watertray', 24, 16, { c: null, g: 0, m: 0 }]);
  }

  // ---- played by hand ----
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'finger' : 'mouse';
    for (const [k, cost] of [['lettuce', 2], ['strawberry', 12], ['herbs', 6], ['tomato', 15]]) for (const id of ['g3', 'g5']) {
      await garden({}, `gm.touchy=${finger};S.seed='${k}'`); await press(id, finger);
      const r = [await ev(`M.sim(.05);return [W.obj('${id}').plot.c,200-S.cr,W.obj('${id}').plot.m>.9,Math.round(12-${WET})]`)];
      await ev(`${RUN}ripe(W.obj('${id}').plot)`); await press(id, finger); r.push(await ev(`return [S.bag.${k},S.st.harvest,W.obj('${id}').plot.c,W.obj('${id}').plot.n??0]`));
      const stays = k !== 'lettuce'; ok(`${who}, ${k}, ${id === 'g3' ? 'flat' : 'turned'}: planted, watered by itself, one to harvest`, r, [[k, cost, true, 1], [1, 1, stays ? k : null, stays ? 1 : 0]]);
    }
  }
  await two(1440, 900, false);

  // ---- what does not fit ----
  const plantAs = k => ev(`const p=W.obj('g3').plot;S.cr=200;S.seed='${k}';M.addTask({k:'plot',i:'g3',seed:'${k}'});run(12,()=>!M.P.cur&&!M.P.queue.length);return [p.c,S.cr]`);
  await garden(); ok('roots and grapes are refused for no coins', [await plantAs('potato'), await plantAs('carrot'), await plantAs('grapes')], Array(3).fill([null, 200]));
  ok('and the reason is plain', await ev(`const Q=await import('/js/plots.js');return ['potato','carrot','grapes'].map(k=>Q.cropWhy(Q.SOIL.watertray,k))`), ['Potato needs deeper soil than a water tray', 'Carrot needs deeper soil than a water tray', 'Grapes do not fit in a water tray']);
  await garden({}, `S.bag={support:1}`); await menu('g3'); ok('no Add support in its menu, and it is refused', await ev(`const a=document.querySelectorAll('#ctx [data-cmd^="prop"]').length;U.hideCtx();U.use('g3','propUp');return [a,W.obj('g3').plot.s??0,S.bag.support,[...document.querySelectorAll('.float')].some(e=>e.textContent==='A water tray cannot hold a plant support')]`), [0, 0, 1, true]);

  // ---- time, water and power against a garden bed with drip irrigation ----
  await garden();
  const cost = `const Q=await import('/js/plots.js');const cost=(i,k,t,o={})=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});const q=Q.spot(i);q.p.c=k;if(o.n)q.p.n=o.n;S.up.drip=o.drip??(i===0?1:0);S.up.drip2=o.saver?1:0;let lamp=0,pipe=0,used=0,c=0;const dt=o.dt??.125;for(;q.p.g<1&&c<30000;c++){S.t=t;S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;S.tankw={wtank:12};M.sim(dt);used+=12-S.tankw.wtank;lamp+=(gm.wants.lamps||0)*dt;pipe+=(gm.wants.drip||0)*dt;}S.up.drip=S.up.drip2=0;return [Math.round(c*dt*10)/10,Math.round(used*100)/100,Math.round(lamp*100)/100,Math.round(pipe*100)/100];};`;
  for (const [k, bed, tray, next] of [['lettuce', 45, 36], ['strawberry', 280, 224, 288], ['tomato', 240, 192, 192], ['herbs', 120, 96, 96]]) {
    const [a, b, c] = await ev(`${cost}return [cost(0,'${k}',D.DAY+180),cost('g3','${k}',D.DAY+180),cost('g5','${k}',D.DAY+180,{drip:1,saver:1})]`), near = (x, y) => Math.abs(x - y) <= .03 + y * .01;
    ok(`${k}: ${tray} s instead of ${bed}`, [a[0], b[0], c[0]].map(Math.round), [bed, tray, tray]);
    ok('for the same water, lamp and pump power, and a quarter less water with the saver', [b[1] === a[1], near(b[2], a[2]), near(b[3], a[3]), near(c[1], a[1] * .75), near(c[2], a[2]), near(c[3], a[3])], Array(6).fill(true));
    if (next) ok(`the next ones come after ${next} s`, Math.round(await ev(`${cost}return cost('g3','${k}',60,{n:1})[0]`)), next);
  }
  ok('the same number of refills at every step size', await ev(`${cost}gm.away=true;try{return [1/60,.05,.1,.25,1/3,.5,1].map(dt=>cost('g3','tomato',60,{dt})[1]);}finally{gm.away=false;}`), Array(7).fill(4));
  const load0 = `const Q=await import('/js/plots.js'),kw=(i,k,o={})=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});Object.assign(Q.spot(i).p,{c:k,g:k?.1:0,m:1,...o});S.t=D.DAY+180;S.power=S.core=20;gm.cut=false;M.sim(.05);return [gm.wants.lamps,gm.wants.drip].map(v=>Math.round(v*6000)/100);};`;
  ok('lamp and pump in kW: 5.25 and 0.75, whatever grows; empty only the pump, switched off nothing', await ev(`${load0}return [kw('g3','tomato'),kw('g3','herbs'),kw('g3',null),kw('g3',null,{d:0}),kw('g3','tomato',{l:0,d:0})]`), [[5.25, .75], [5.25, .75], [0, .75], [0, 0], [0, 0]]);
  ok('a bed beside it uses what it always did, and gets no water without drip irrigation', await ev(`${load0}S.up.drip=0;const a=kw(0,'tomato');S.plots[0].m=0;const w=${WET};S.power=20;M.sim(.05);const dry=[S.plots[0].m,${WET}===w];S.up.drip=1;return [a,dry,kw(0,'tomato')]`), [[4.2, 0], [0, true], [4.2, .6]]);
  await garden({}, `S.up.drip=0;S.objs.push({id:9,k:'glight',big:0,x:${X0 + 84},y:${Y0 + 44},w:8,h:8,e:0,dust:0});W.relayout()`);
  ok('a shared grow light takes 40% off its lamp and nothing off the pump', await ev(`${load0}return kw('g3','lettuce')`), [3.15, .75]);
  await garden(); ok('the forecast counts the pump, also without drip irrigation', await ev(`const Q=await import('/js/plots.js'),f=d=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{d});S.up.drip=0;S.t=D.DAY+40;S.power=S.core=20;gm.cut=false;M.sim(.05);S.power=20;return M.forecast().off;};const on=f(1),off=f(0);return [on!==null,off===null||off>on]`), [true, true]);
  ok('glass makes it half as fast again by day only', await ev(`${RUN}S.rooms[1]=[7,4,'green'];W.relayout();const p=W.obj('g3').plot,one=t=>{Object.assign(p,{c:'tomato',g:0,m:1,h:1,l:1});go(19.2,{t});return Math.round(p.g*100);};return [one(60),one(D.DAY+180)]`), [15, 10]);

  // ---- tanks, power and switches ----
  // the game itself stands still, so only the step pours
  const still = (crop, more = '') => garden({ g: .1, m: 0, c: 'lettuce', ...crop }, `gm.paused=true;W.obj('g5').plot.c=null;${more}`);
  const TANKS = `S.objs.push({id:50,k:'wtank',big:0,x:${X0 + 30},y:${Y0 + 14},w:14,h:16,e:0,dust:0});S.nid=60;W.relayout();`, step = more => ev(`Object.assign(W.obj('g3').plot,{m:0});S.t=60;${more};S.air=S.bar=1;gm.genOn=false;M.sim(.25);return [Math.round(S.tankw.wtank*100)/100,S.tankw.g50??null,W.obj('g3').plot.m>.9]`);
  await still({}, `S.tankw={wtank:.9}`);
  ok('it waits for a whole refill, and a saver needs less', [await step(`S.power=20`), await step(`S.power=20;S.up.drip=S.up.drip2=1`)], [[.9, null, false], [.15, null, true]]);
  await still({}, `${TANKS}S.tankw={wtank:.5,g50:.5}`); const apart = await step(`S.power=20`); ok('two tanks with half a refill each only count once a pipe joins them', [apart, await step(`S.power=20;S.pipes=[['wtank','g50']];W.relayout()`)], [[.5, .5, false], [0, 0, true]]);
  await still(); ok('no power, no pump, no water taken', await step(`S.power=S.core=0;gm.cut=true;S.t=D.DAY+180`), [12, null, false]);
  ok('but by hand it can still be watered', await ev(`S.air=1;M.addTask({k:'plot',i:'g3'});for(let i=0;i<240&&(M.P.cur||M.P.queue.length);i++){S.power=S.core=0;gm.cut=true;M.update(.05);}return [${WET},S.st.water,W.obj('g3').plot.m>.9]`), [11, 1, true]);
  await still({ d: 0 }); ok('switched off it takes nothing', await step(`S.power=20`), [12, null, false]);
  await still({ d: 2 }); ok('on Sun it waits for the day', [await step(`S.power=20;S.t=D.DAY+180`), await step(`S.power=20`)], [[12, null, false], [11, null, true]]);
  await still({ g: 1 }); ok('a ripe plant takes no water', await step(`S.power=20`), [12, null, false]);
  await still(); ok('short of power it takes longer in the dark, for the same single refill', await ev(`const one=low=>{const p=W.obj('g3').plot;Object.assign(p,{c:'lettuce',g:0,m:0,h:1});S.tankw.wtank=12;let n=0;for(;p.g<1&&n<9000;n++){S.t=D.DAY+180;S.air=S.bar=1;gm.genOn=false;S.power=low?7:20;S.core=20;gm.cut=false;M.sim(.05);}return [p.g,${WET},n];},a=one(0),b=one(1);return [a.slice(0,2),b.slice(0,2),b[2]>a[2]*1.2]`), [[1, 11], [1, 11], true]);
  await ev(`gm.paused=false`);
  await garden({ c: 'lettuce', g: .4, m: 0, h: 1, d: 0 }); await ev(`${RUN}go(260,{water:0})`); ok('left dry it withers like any plant, and one press clears it', [(await plot('g3')).x, (await press('g3'), await ev(`const p=W.obj('g3').plot;return [p.c,p.x,S.cr]`))], ['lettuce', [null, null, 200]]);

  // ---- the menu ----
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse', stat = async more => { await ev(`U.hideCtx();${more}`); await menu('g3', finger); return text('#cstat'); };
    await garden({ c: 'tomato', g: .5, m: .5 }, `gm.touchy=${finger}`); const r = [await stat('')]; await shot(`menu-${who}`); r.push(await stat(`S.up.drip=S.up.drip2=1`), await stat(`S.tankw.wtank=.5`), await stat(`S.tankw.wtank=12;S.power=S.core=0;gm.cut=gm.lampsOff=true`), await stat(`S.power=S.core=20;gm.cut=gm.lampsOff=false;S.up.drip=S.up.drip2=0;W.obj('g3').plot.d=2;S.t=D.DAY+180`), await stat(`S.t=60;W.obj('g3').plot.d=0`));
    ok(`${who}: the menu says how the pump is doing`, r.map(t => t.match(/Waters itself (1 water a refill|0\.75 water a refill|Not enough water|No power|Waits for the sun|Switched off)/)?.[1]), ['1 water a refill', '0.75 water a refill', 'Not enough water', 'No power', 'Waits for the sun', 'Switched off']);
    ok('and offers no support', r[0].includes('support'), false);
    ok('with a switch of its own', await ev(`return document.querySelector('#ctx [data-sw="drip:g3"]').title.startsWith('Self-watering: ')`)); await hit('#ctx [data-sw="drip:g3"]'); await done(); ok('that works', (await plot('g3')).d !== 0);
    await garden({}, `gm.touchy=${finger}`); await menu('g3', finger); const t = await text('#cstat'); await shot(`menu-empty-${who}`); ok(`${who}: empty it says what fits and how fast`, [t.includes('0.8x as long'), t.includes('Lettuce, Strawberry, Herbs, Tomato'), /Potato|Carrot|Grapes/.test(t)], [true, true, false]); await ev(`U.hideCtx()`);
  }
  await two(1440, 900, false);
  await garden(); ok('the power window has a line for it', await ev(`M.sim(.05);U.panel('power');U.hud();const t=document.querySelector('#pinfo').innerText;U.panel(null);return [t.includes('Water trays'),t.includes('Drip irrigation')]`), [true, false]);

  // ---- moving, turning and picking up ----
  await garden({ c: 'strawberry', g: .4, m: .7, n: 2, l: 0, d: 2 }, `S.objs=S.objs.filter(o=>o.id===3);S.off.p0=1;W.relayout();gm.paused=true`); const from = await box('g3'), state = `const p=W.obj('g3').plot;return [p.c,p.g,p.m,p.n,p.l,p.d]`, crop = await ev(state);
  await ev(`I.startMove('g3');I.dragItem(${X0 + 84},${Y0 + 28});I.turnNew();U.placeCtx('g3')`); await click('[data-mv="0"]'); ok('✕ on a move puts it back as it was', [await box('g3'), await ev(state)], [from, crop]);
  await ev(`I.startMove('g3');I.dragItem(${X0 + 84},${Y0 + 28});I.turnNew();U.placeCtx('g3')`); await click('[data-mv="1"]'); ok('✓ moves and turns it with plant, harvests and switches', [(await box('g3')).slice(2), await ev(state)], [[16, 24], crop]); await ev(`gm.paused=false`);
  await ev(`S.bag={};U.use('g3','take')`); ok('no pick up while something grows', await ev(`return [!!W.obj('g3'),S.bag.watertray||0]`), [true, 0]);
  await garden({}, `S.bag={iron:32}`); await ev(`U.use('g3','take')`); const full = await ev(`return [!!W.obj('g3'),S.bag.watertray||0]`); await ev(`S.bag={};U.use('g3','take')`); ok('empty it goes to the backpack, when there is room', [full, await ev(`return [!!W.obj('g3'),S.bag.watertray]`)], [[true, 0], [false, 1]]);
  await garden({ c: 'lettuce', g: 1, m: 1 }, `S.bag={iron:32}`); await press('g3'); ok('a full backpack leaves the harvest on the plant', await ev(`return [W.obj('g3').plot.c,W.obj('g3').plot.g,S.bag.lettuce||0]`), ['lettuce', 1, 0]);
  ok('running out of air does not cost the tray you carry, and it takes no cable', await ev(`return [D.keeps('watertray'),W.plugs({k:'watertray'})]`), [true, false]);
  await garden(); ok('not on another bed, a wall or outside', await ev(`const t=(x,y)=>W.fitsOut({k:'watertray',x,y,w:24,h:16});return [t(${X0 + 60},${Y0 + 12}),t(${X0 - 8},${Y0 + 20}),t(${X0 + 300},${Y0 + 20})]`), [false, false, false]);
  ok('nor where it would lock the astronaut in', await (async () => { await farm([[6, 4], [7, 4, 'tube', 0], [8, 4]], WALL, `Object.assign(M.P,{x:${X0 + 140},y:${Y0 + 28}})`); return ev(`let bad=0;for(const [w,h] of [[24,16],[16,24]])for(let x=${X0 + 40};x<${X0 + 104};x+=4)for(let y=${Y0 + 8};y<${Y0 + 40};y+=4){const r={k:'watertray',x,y,w,h};if(W.fitsOut(r)){S.objs=[{id:9,...r}];W.rebuild();if(!W.meOK())bad++;S.objs=[];W.rebuild();}}return bad`); })(), 0);
  await farm([[5, 4], [6, 4, 'tube'], [7, 4]], [5, 4, 'W'], `S.bag={watertray:1};Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 28}});M.addTask({k:'build',kind:'watertray',x:${X0 + 20},y:${Y0 + 16},w:16,h:24,i:'q'})`); await done(); ok('a build that waits is checked on arrival, and keeps the tray when it does not fit', await ev(`return [S.bag.watertray,S.objs.length]`), [1, 0]);
  await farm(ROOMS, WALL, `S.bag={watertray:1};Object.assign(M.P,{x:${X0 - 60},y:${Y0 + 28},suit:4})`); ok('outside there is no ghost', await ev(`I.startPlace('watertray');return [!!gm.arr,S.bag.watertray]`), [false, 1]);

  // ---- saves and being away ----
  await garden({ c: 'strawberry', g: .5, m: .5, n: 3, l: 2, d: 0 }, `S.bag={watertray:1};S.t=60`); await reload();
  ok('a reload keeps both trays, their plants and the one you carry, in save format 7', await ev(`return [S.v,...[3,5].map(i=>{const o=W.obj('g'+i),p=o.plot;return [o.k,o.w,o.h,p.c,p.n,p.l,p.d];}),S.bag.watertray,D.known('watertray')]`), [7, ['watertray', 24, 16, 'strawberry', 3, 2, 0], ['watertray', 16, 24, 'strawberry', 3, 2, 0], 1, true]);
  ok('a damaged one is repaired without inventing anything', await ev(`const f=V.fresh(),mk=(id,plot,w=24,h=16)=>({id,k:'watertray',x:0,y:id*40,w,h,plot});f.objs=[mk(3,{c:'tomato',g:5,m:-1,s:1,n:1.5}),mk(4,[]),mk(5,{c:'nope',g:1},9,30)];const g=V.merge(JSON.parse(JSON.stringify(f)));return g.objs.map(o=>[o.w,o.h,o.plot.c,o.plot.g,o.plot.m,o.plot.s??0,o.plot.n??0])`), [[24, 16, 'tomato', 1, 0, 0, 0], [24, 16, null, 0, 0, 0, 0], [16, 24, null, 0, 0, 0, 0]]);
  ok('a farm from before loads unchanged and does not know it yet', await ev(`const f=V.fresh();f.tech={beds:1,potato:1,drip:1,grinder:1};f.up={potato:1,drip:1};f.nid=5;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}}];const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),a=JSON.parse(t);return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),!!g.tech.watertray]`).then(([l, t]) => [l.filter(k => k !== 'fixes'), t]), [[], false]);
  const away = tank => garden({ c: 'tomato', g: 0, m: 0 }, `S.up.drip=0;S.t=20;S.off.p0=1;W.obj('g5').plot.c=null;S.tankw={wtank:${tank}}`);
  await away(12); ok('away it waters itself until the plant is ripe, once', await ev(`M.catchUp(300);const p=W.obj('g3').plot;return [p.g,p.c,Math.round(12-${WET}),S.bag.tomato||0]`), [1, 'tomato', 4, 0]);
  await away(2); ok('or until the tank is empty, and nothing withers', await ev(`M.catchUp(300);const p=W.obj('g3').plot;return [${WET},p.c,Math.round(p.g*100)]`), [0, 'tomato', 50]);

  // ---- words ----
  const hint = k => ev(`return (await import('/js/plots.js')).fitHint('${k}')`), about = k => ev(`U.hud();return document.querySelector('#seeds [data-seed="${k}"]').title`);
  await garden(); ok('the seeds say what a tray does with them', [await hint('potato'), await hint('carrot'), await hint('grapes'), await hint('lettuce'), await hint('herbs'), (await about('lettuce')).includes('A fifth faster in a water tray'), (await about('potato')).includes('water tray')], ['No pot or tray', 'No pot or tray', 'Needs support', '', 'Good in pots', true, false]);
  await garden({}, `S.tech.gshelf=1`); ok('and with a growing shelf too all three are named', [await hint('potato'), await hint('carrot')], Array(2).fill('No pot/shelf/tray'));
  await garden({}, `S.tech.gshelf=1;S.tech.watertray=0;S.objs=[];W.relayout()`); ok('only what the player can have', await hint('potato'), 'No pot or shelf');
  for (const [w, h] of [[320, 568], [568, 320], [390, 844], [667, 375]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true;S.tech.gshelf=1;S.objs.push({id:7,k:'gshelf',big:0,x:${X0 + 60},y:${Y0 + 26},w:24,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});W.relayout()`); await sleep(60); await tap('[data-seeds]'); await shot(`hint-${w}`);
    ok(`${w}x${h}: that hint and the prices of a shelf fit, on one line where the screen is low`, await ev(`return [...document.querySelectorAll('#tray button')].flatMap(b=>{const r=b.getBoundingClientRect(),e=b.querySelector('em'),deep=['potato','carrot'].includes(b.dataset.seed);return r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||deep&&e.innerText!=='No pot/shelf/tray'||e&&e.offsetHeight>(deep&&innerWidth<360?27:16)||!!b.querySelector('.forshelf')===(deep||['grapes','apple'].includes(b.dataset.seed))?[b.dataset.seed]:[];})`), []);
    await ev(`(await import('/js/seed-bar.js')).closeSeeds()`);
  }
  await two(1440, 900, false);
  await garden({}, `S.objs=[];S.tech.watertray=0;W.relayout()`); ok('and nothing about it before the project', [await hint('potato'), (await about('lettuce')).includes('tray')], ['Not in pots', false]);
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [568, 320], [667, 375]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true`); await sleep(60); const list = await ev(`return !!document.querySelector('#seeds [data-seeds]')`); if (list) await tap('[data-seeds]'); await shot(`tray-${w}`);
    if (list) ok(`${w}x${h}: nothing in the seed list is cut off or too small`, await ev(`return [...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect(),e=b.querySelector('em');return r.width<44||r.height<44||r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||e&&e.offsetHeight>parseFloat(getComputedStyle(e).fontSize)*1.9;}).map(b=>b.dataset.seed)`), []);
    await ev(`(await import('/js/seed-bar.js')).closeSeeds()`); await zoom(1.6); await menu('g3', true); await shot(`menu-${w}`); ok('the menu of an empty one fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`)); await ev(`U.hideCtx()`);
  }
  for (const [who, w, h, finger] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
    await screen(w, h, finger); await garden(); await ev(`U.panel('help')`); const read = async id => { await ev(`(await import('/js/field-guide.js')).guideCmd('open:${id}');U.hud()`); await sleep(40); return text('#helppage'); };
    const pages = {}; for (const id of ['rec:watertray', 'les:watertray', 'tech:watertray', 'rec:drip', 'rec:drip2', 'crop:potato', 'crop:grapes', 'crop:lettuce', 'crop:herbs', 'crop:tomato', 'how:What uses power', 'how:Water and ice', 'how:How crops grow']) { pages[id] = await read(id); if (id.endsWith('tray')) await shot(`guide-${id.replace(':', '-')}-${who}`); }
    const want = { 'rec:watertray': ['0.8 times as long', '750 W day and night', 'lasts 48 min', '0.75 with the Water saver', 'grow lamp uses 5.25 kW', 'both use 25% more and a refill lasts 38.4 min'], 'les:watertray': ['pump uses 750 W', 'grow lamp 5.25 kW', 'both then use 25% more', 'also without drip irrigation', 'Potatoes, carrots, grapes and plant supports do not fit'], 'tech:watertray': ['Tier 2', 'needs the Grinder'], 'rec:drip': ['uses 750 W, or 25% more while plant food works'], 'rec:drip2': ['A water tray takes 0.75 too'], 'crop:potato': ['So is a water tray'], 'crop:grapes': ['not in a water tray'], 'crop:lettuce': ['about 36 min'], 'crop:herbs': ['about 1 h 36 min, then every 1 h 36 min'], 'crop:tomato': ['about 3 h 12 min'], 'how:What uses power': ['water tray 5.25 kW, or 25% more with plant food', '750 W for its own pump', 'empty. 25% more while plant food works'], 'how:Water and ice': ['Waters itself: 1 water a refill'], 'how:How crops grow': ['One plant, 24 by 16 steps, 0.8 times as long'] };
    ok(`${who}, Field Guide: every page about it is right`, Object.entries(want).flatMap(([id, l]) => l.filter(t => !pages[id].includes(t)).map(t => id + ': ' + t)), []); ok('without stray code', Object.values(pages).some(t => /undefined|NaN|[{}|]/.test(t)), false);
    ok('a search for it finds it first', await ev(`const r=[];for(const w of ['water tray','hydroponics']){U.panel(null);U.panel('help');document.querySelector('#helpback')?.offsetParent&&document.querySelector('#helpback').click();const q=document.querySelector('#helpq');q.value=w;q.dispatchEvent(new Event('input'));U.hud();r.push(document.querySelector('#helplist [data-x^="fg:open:"]').dataset.x);}U.panel(null);return [/watertray$/.test(r[0]),r[1]]`), [true, 'fg:open:how:How crops grow']);
  }

  // ---- pictures ----
  await two(1440, 900, false); await garden();
  ok('every stage of every crop that fits has its own picture, flat and turned, with and without water', await ev(`const H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),o=W.obj('g3'),seen=new Set();gm.clock=0;let n=0,skip=0;for(const [w,h] of [[24,16],[16,24]])for(const m of [0,1])for(const k of ['lettuce','strawberry','herbs','tomato'])for(const g of [.1,.4,.7,1]){Object.assign(o,{w,h,plot:{c:k,g,m,h:1}});const s=[],draw=c.drawImage;c.fillRect=(...a)=>s.push([c.fillStyle,...a]);c.drawImage=(...a)=>s.push(['img',a[1],a[2]]);try{R.drawObj(o);}finally{delete c.fillRect;delete c.drawImage;}n++;if(k!=='lettuce'&&g===.1){skip++;continue;}seen.add(JSON.stringify(s));}return seen.size===n-skip`));
  ok('the ghost stays on its ground, and the plant stands where the tray is open', await ev(`const Q=await import('/js/plots.js'),A=await import('/js/farm-art.js');let out=0;for(const [w,h] of [[24,16],[16,24]]){const o={k:'watertray',x:100,y:100,w,h};Q.paintPlanter(o,(x,y,a,b)=>{if(x<100||x+a>100+w||y<100||y+b>101+h)out++;});if(JSON.stringify(A.paintWaterTray(o,()=>{}))!==JSON.stringify(Q.growSpots(o)))out++;}return out`), 0);
  for (const [who, w, h, finger, z] of [['desktop', 1440, 900, false, 4], ['phone', 390, 844, true, 2.4]]) for (const [name, m, t] of [['wet', 1, 60], ['dry', 0, 60], ['night', 1, DAY + 180]]) {
    await screen(w, h, finger); await garden({ c: 'tomato', g: .7, m, d: m }, `S.t=${t};Object.assign(W.obj('g5').plot,{c:'lettuce',g:1});Object.assign(S.plots[0],{c:'strawberry',g:.7,m:1});gm.paused=true;gm.panned=true`); await zoom(z); await ev(`gm.camX=${X0 + 78}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2`); await sleep(250); await shot(`room-${name}-${who}`); await ev(`gm.paused=false`);
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
