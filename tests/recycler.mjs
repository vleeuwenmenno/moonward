// The Water recycler, in headless Chromium: project, print, place and pipe by mouse and finger, what comes back for which water, joined, separate and full tanks, more than one, power, being away, moving, saving and words.
// node tests/recycler.mjs [screenshot folder]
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
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
// a garden bed, a deep bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut between them. crop also says whether there is a support (s: 1)
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 40, 0, crop.c === 'grapes' || crop.s ? {} : crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});S.up.potato=S.up.strawberry=S.up.herbs=S.up.carrot=S.up.tomato=S.up.grapes=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1};S.seed='tomato';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// a recycler, or a second tank, as it stands in a save
const rec = (id, x, y, pend) => `S.objs.push({id:${id},k:'wrecycle',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${pend ? `,pend:${pend}` : ''}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const tank = (id, x, y) => `S.objs.push({id:${id},k:'wtank',big:0,x:${x},y:${y},w:14,h:16,e:0,dust:0});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const R1 = rec(20, X0 + 32, Y0 + 32), R2 = rec(21, X0 + 8, Y0 + 32), T2 = tank(50, X0 + 32, Y0 + 14), PIPE = `S.pipes=[['wtank','g20']];W.relayout();`;
// hand(i): water place i by hand. go(s, dt): time passes, with power as it was at the start. sum: all water there is, wherever it is
const KIT = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),C=await import('/js/recycler.js'),G=id=>W.obj('g'+id),r3=v=>+v.toFixed(6),calm=(p=20)=>{S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  hand=(i,c='lettuce')=>{const p=Q.spot(i).p;Object.assign(p,{c,g:.1,m:.2,h:1});M.finish({k:'plot',i,seed:null});return p.m;},sum=()=>r3(H.waterIn(W.tanks())+S.water+(S.recw||0)+C.recyclers().reduce((a,o)=>a+(o.pend||0),0)),
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=(gm.draws.recycle||0)*dt;}return r3(kwh);},bare=()=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{d:1,l:1});},pend=id=>r3(G(id).pend||0),lvl=k=>r3(S.tankw[k]);calm();`;
const field = (more = '') => garden({}, `${R1}${PIPE}S.tankw={wtank:6};gm.paused=true;${more}`); // paused: only the test makes time pass

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project and recipe ----
  ok('Tier 3 after Water tray, 4 tech and 4 advanced packs', await ev(`const t=D.TECH.wrecycle;return [t[0],t[1],t[3],D.costOf('wrecycle'),t[5]]`), ['Farming', 3, ['watertray'], { sci2: 4, sci3: 4 }, 'Water recycler']);
  ok('4 iron plates, 2 glass and 2 titanium alloy, 16 by 16', await ev(`return [D.RECIPES.find(r=>r[0]==='wrecycle')[3],D.SIZE.wrecycle,D.known('wrecycle')]`), [[{ ironbar: 4, glass: 2, talloy: 2 }], [16, 16], false]);
  ok('optional: no mission, recipe or project asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('wrecycle')),D.RECIPES.filter(r=>r[3].some(c=>c.wrecycle)).length,G.MI.filter(m=>/recycler/i.test(m.map(String).join())).length]`), [[], 0, 0]);
  ok('it has a picture', await ev(`return D.SPR.wrecycle.length===8&&D.ic('wrecycle').includes('data:image')`));

  // ---- research, print, place and pipe, the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `gm.touchy=${finger};S.tech={beds:1,potato:1,computing:1};S.res=null;S.les={};S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];S.up.aicomp=1;S.aiSide='right';W.applyPos();W.relayout();S.bag={sci2:4,sci3:4};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech')`);
    await ev(`gm.tsel='wrecycle';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="wrecycle"]').click()`); await sleep(80);
    ok(`${who}: it waits for the project before it`, await ev(`U.doX('res:wrecycle');return [document.querySelector('#techinfo .go').disabled,S.res,S.bag.sci3]`), [true, null, 4]);
    await ev(`for(const k of D.TECH.wrecycle[3])S.tech[k]=1;U.hud()`); await sleep(50); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok('4 and 4 packs finish it', await ev(`const a=[S.res?.id,S.bag.sci2||0,S.bag.sci3||0];for(let i=0;i<60*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.tech.wrecycle,D.known('wrecycle'),S.les.wrecycle]`), ['wrecycle', 0, 0, 1, true, 2]);
    await garden({}, `gm.touchy=${finger};S.tech={beds:1,wrecycle:1};S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 34},${Y0 + 8}];W.applyPos();W.relayout();S.mat={ironbar:4,glass:2,talloy:2};S.job=null;S.out={};Object.assign(M.P,{x:W.PRINT.x+10,y:W.PRINT.y+20});U.panel('craft')`);
    await hit('[data-x="pick:wrecycle"]'); await shot(`print-${who}`); await hit('[data-craft="wrecycle"]');
    ok(`${who}: printing takes the materials`, await ev(`for(let i=0;i<9*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.wrecycle,Object.values(S.mat).reduce((a,b)=>a+b,0)]`), [1, 0]);
    await ev(`S.out={};S.bag={wrecycle:1,pipe:2};U.panel(null);S.tankw={wtank:6}`); await hit('#bbuild'); await hit('[data-place="wrecycle"]'); await shot(`place-${who}`);
    ok('the ghost starts on a free spot inside', await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+8,gm.NEW.y+8)]`), [true, true, true]);
    await hit('[data-mv="1"]'); const id = await ev(`run(20,()=>S.objs.some(o=>o.k==='wrecycle'));return 'g'+S.objs.find(o=>o.k==='wrecycle').id`);
    ok('it is built, needs no cable and says what is missing', await ev(`const o=W.obj('${id}'),C=await import('/js/recycler.js');return [S.bag.wrecycle||0,gm.LINK.has('${id}'),W.plugs(o),C.recyclerState(o)]`), [0, true, false, 'Needs a pipe to a water tank']);
    await hit('#bbuild'); await hit('[data-pipe]');
    const on = async i => { await ev(`const r=W.item('${i}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2`); await sleep(60); const p = await spot(...await ev(`const r=W.item('${i}');return [r.x+r.w/2,r.y+r.h/2]`)); if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
    await on(id); await on('wtank'); await ev(`run(20,()=>S.pipes.length)`); ok(`${who}: Pipe joins it to the tank`, await ev(`return [S.pipes.map(p=>[...p].sort()),S.bag.pipe]`), [[[id, 'wtank'].sort()], 1]);
    await ev(`gm.wire=null;document.querySelectorAll('.float').forEach(e=>e.remove());U.hud()`); await on(id); ok('a press on it says how it is doing', await ev(`run(20,()=>[...document.querySelectorAll('.float')].some(e=>/Waits/.test(e.textContent)));return [...document.querySelectorAll('.float')].some(e=>e.textContent==='Waits until plants get water')`));
    await menu(id, finger); const says = async () => { await ev('U.hud()'); return text('#cstat'); };
    const idle = await says(); await ev(`W.obj('${id}').pend=2`); const busy = await says(); await shot(`menu-${who}`);
    ok(`${who}: the menu shows status, power and water`, [/Waits until plants get water/.test(idle), /0 kW/.test(idle), /Recycling/.test(busy), /2 kW/.test(busy), /2 water/.test(busy), /6\/12/.test(busy)], [true, true, true, true, true, true]);
    ok('and fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`));
    ok('the tank says what it is piped to', await ev(`return U.statsOf('wtank').rows.find(r=>r[0]==='Piped to')[1]`), 'Water recycler');
    await ev(`U.hideCtx();S.les.wrecycle=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='water recycler';q.dispatchEvent(new Event('input'));U.hud()`); ok(`${who}, Field Guide: search finds lesson, recipe and project`, await ev(`return [...document.querySelectorAll('.fgrow')].slice(0,3).map(e=>e.dataset.x.slice(8)).sort()`), ['les:wrecycle', 'rec:wrecycle', 'tech:wrecycle']);
    await hit('[data-x="fg:open:les:wrecycle"]'); await shot(`guide-${who}`); const lesson = await text('#helppage'); ok('the lesson is written for this device', [lesson.includes(finger ? 'Press and hold' : 'Right-click'), lesson.includes('40%'), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]);
    ok('recipe and topics give the same numbers', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ');return [f('rec:wrecycle').includes('0.4 for a plant that took 1, or 0.3'),f('rec:wrecycle').includes('2 s and 2 kW'),f('how:What uses power').includes('2 kW while it gives water back'),f('how:Water and ice').includes('Gives back 40%'),/undefined|NaN/.test(f('rec:wrecycle'))]`), [true, true, true, true, false]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- how much comes back, and for what ----
  await field();
  ok('a plant watered by hand: 0.4 comes back in 2 seconds for 2 kW', await ev(`${KIT}const m=hand(0),a=[m,lvl('wtank'),pend(20)],e=go(1);const b=[lvl('wtank'),pend(20)],f=go(1.05);return [a,e,b,lvl('wtank'),pend(20),Math.abs(e+f-4/60)<1e-5]`), [[1, 5, .4], +(2 / 60).toFixed(6), [5.2, .2], 5.4, 0, true]);
  ok('after that it uses nothing and returns nothing', await ev(`${KIT}bare();const w=lvl('wtank'),e=go(60);return [e,lvl('wtank')-w,'recycle' in gm.wants]`), [0, 0, false]);
  const drips = (saver, i) => ev(`${KIT}bare();S.up.drip=1;S.up.drip2=${saver};S.tankw={wtank:6};delete G(20).pend;Object.assign(Q.spot(${i}).p,{c:'lettuce',g:.1,m:0,h:1});calm();M.sim(.05);const a=[r3(6-lvl('wtank')),pend(20)];go(5);S.up.drip=S.up.drip2=0;return [...a,lvl('wtank'),pend(20)]`);
  ok('drip irrigation 1, with the Water saver 0.75', [await drips(0, 0), await drips(1, 0)], [[1, .4, 5.4, 0], [.75, .3, 5.55, 0]]);
  await ev(`S.objs.push({id:6,k:'gshelf',big:0,x:${X0 + 60},y:${Y0 + 28},w:24,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});W.relayout()`);
  ok('a growing shelf counts both plants', [await drips(0, "'g6'"), await drips(1, "'g6'"), await ev(`${KIT}S.tankw={wtank:6};hand('g6');return [lvl('wtank'),pend(20)]`)], [[2, .8, 4.8, 0], [1.5, .6, 5.1, 0], [4, .8]]);
  ok('water for oxygen, melted ice and filling a tank do not count', await ev(`${KIT}bare();delete G(20).pend;S.tankw={wtank:9};delete S.off.o2gen;delete S.off.melt;S.pos.o2gen=[${X0 + 34},${Y0 + 14}];W.applyPos();S.pipes=[['wtank','g20'],['wtank','o2gen'],['wtank','melt']];W.relayout();for(let i=0;i<400;i++){S.t=60;S.power=S.core=20;S.bar=S.air=.6;M.sim(.05);}const a=9-lvl('wtank');S.ice=1;go(6);return [a>.5,S.ice,pend(20),'recycle' in gm.wants]`), [true, 0, 0, false]);
  await field(`S.objs.push({id:7,k:'watertray',big:0,x:${X0 + 60},y:${Y0 + 28},w:24,h:16,e:0,dust:0,plot:{c:'lettuce',g:.1,m:0,h:1}});W.relayout();S.up.drip=0;`);
  ok('a water tray that waters itself counts too, also in the forecast', await ev(`${KIT}S.tankw={wtank:6};calm();const f=C.recycleAhead()>0;M.sim(.05);const a=[lvl('wtank'),pend(20)];go(5);return [f,...a,lvl('wtank'),pend(20)]`), [true, 5, .4, 5.4, 0]);
  await field();
  ok('a refused watering gives nothing', await ev(`${KIT}S.tankw={wtank:.5};const m=hand(0);go(3);return [m,lvl('wtank'),pend(20)]`), [.2, .5, 0]);
  await field(`S.pipes=[];W.relayout()`);
  ok('without a pipe it does nothing', await ev(`${KIT}hand(0);const e=go(5);return [e,lvl('wtank'),pend(20),C.recyclerState(G(20))]`), [0, 5, 0, 'Needs a pipe to a water tank']);

  // ---- joined and separate tanks, more recyclers, full tanks ----
  await field(`${T2}S.tankw={wtank:0,g50:6};`);
  ok('water from a tank that is not joined does not count', await ev(`${KIT}hand(0);const e=go(5);return [e,lvl('wtank'),lvl('g50'),pend(20)]`), [0, 0, 5, 0]);
  ok('joined tanks do, and stay level', await ev(`${KIT}S.pipes.push(['wtank','g50']);S.tankw={wtank:3,g50:3};W.relayout();hand(0);go(5);return [lvl('wtank'),lvl('g50'),pend(20)]`), [2.7, 2.7, 0]);
  ok('pipes through the recycler join two tanks as well', await ev(`${KIT}S.pipes=[['wtank','g20'],['g50','g20']];S.tankw={wtank:3,g50:3};W.relayout();hand(0);go(5);return [lvl('wtank'),lvl('g50')]`), [2.7, 2.7]);
  await field(R2 + `S.pipes.push(['wtank','g21']);W.relayout();`);
  ok('two on the same tank still give back 40% once', await ev(`${KIT}hand(0);const a=[pend(20),pend(21),C.recyclerState(G(21))],e=go(5);return [...a,lvl('wtank'),e]`), [.4, 0, 'Not needed, another one does this', 5.4, +(4 / 60).toFixed(6)]);
  await field(T2 + R2 + `S.pipes.push(['g50','g21']);S.tankw={wtank:0,g50:6};W.relayout();`);
  ok('each on its own tank works for that tank alone', await ev(`${KIT}hand(0);const a=[pend(20),pend(21)];go(5);return [...a,lvl('wtank'),lvl('g50')]`), [0, .4, 0, 5.4]);
  await field();
  ok('a full tank takes nothing, costs nothing and loses nothing', await ev(`${KIT}hand(0);S.tankw={wtank:12};const e=go(30),a=[e,lvl('wtank'),pend(20),C.recyclerState(G(20))];S.tankw={wtank:11.9};const f=go(5);return [...a,lvl('wtank'),pend(20),f]`), [0, 12, .4, 'Waits for room in the tank', 12, .3, +(1 / 60).toFixed(6)]);
  await field(R2 + `S.pipes.push(['wtank','g21']);S.tankw={wtank:11.9};W.obj('g20').pend=W.obj('g21').pend=.4;W.relayout();`);
  ok('two with water left share the last room', await ev(`${KIT}const s=sum(),e=go(5);return [lvl('wtank'),r3(sum()-s),e]`), [12, 0, +(1 / 60).toFixed(6)]);
  await field();
  ok('it holds 8 at most', await ev(`${KIT}S.up.tank=2;S.tankw={wtank:40};for(let i=0;i<25;i++)hand(0);const a=pend(20);S.up.tank=0;S.tankw={wtank:6};return a`), 8);
  await field(`delete S.off.melt;S.pipes.push(['wtank','melt']);W.relayout();S.tankw={wtank:9.995};S.ice=1;W.obj('g20').pend=.4;`);
  ok('the melter waits for room that the recycler took: no water is lost', await ev(`${KIT}S.melt=.99;const s=sum();go(1);const a=[S.ice,r3(sum()-s)];go(10);const b=[S.ice,r3(sum()-s)];S.tankw.wtank-=1;go(10);return [a,b,S.ice,r3(sum()-s+1)]`), [[1, 0], [1, 0], 0, 2]);

  // ---- power ----
  await field();
  ok('a blackout stops it halfway, and power finishes it', await ev(`${KIT}hand(0);go(1);const a=[lvl('wtank'),pend(20)],e=go(30,.05,0),b=[lvl('wtank'),pend(20),e,C.recyclerState(G(20))];go(3);return [a,b,lvl('wtank'),pend(20)]`), [[5.2, .2], [5.2, .2, 0, 'No power'], 5.4, 0]);
  ok('watering without power catches nothing, also not later', await ev(`${KIT}bare();S.tankw={wtank:6};calm(0);hand(0);const a=pend(20);go(5);return [a,lvl('wtank')]`), [0, 5]);
  ok('low power: slower, for the same energy', await ev(`${KIT}bare();S.tankw={wtank:6};calm();hand(0);let e=0,t=0,slow=1;for(;G(20).pend&&t<400;t+=.05){S.t=600;S.power=S.core=4;M.sim(.05);slow=Math.min(slow,gm.pace);e+=(gm.draws.recycle||0)*.05;}return [slow<.5&&slow>0,t>4,lvl('wtank'),Math.abs(e-4/60)<1e-4]`), [true, true, 5.4, true]);
  ok('the forecast counts water that waits', await ev(`${KIT}bare();S.objs=S.objs.filter(o=>!['solar','rtg'].includes(o.k));W.relayout();const f=p=>{if(p)G(20).pend=p;else delete G(20).pend;S.tankw={wtank:1};S.t=460;S.power=S.core=7.5;M.sim(.05);S.power=S.core=7.5;return M.forecast().off;},a=f(0),b=f(8);delete G(20).pend;return b>0&&(a===null||a>b+30)`));
  ok('and the watering that drip irrigation will do', await ev(`${KIT}bare();S.up.drip=1;S.tankw={wtank:9};Object.assign(S.plots[0],{c:'lettuce',g:.1,m:.5});const a=C.recycleAhead(),d=()=>r3(a*60);const x=d();S.up.drip=0;return [x,r3(C.recycleAhead())]`), [+(2 / 60 * 2).toFixed(6), 0]);

  // ---- offline the same as live ----
  const grow = (dt, away) => field(`S.up.drip=1;S.up.drip2=1;S.tankw={wtank:9};`).then(() => ev(`${KIT}bare();for(const q of Q.spots())Object.assign(q.p,{c:q.i==='g4'?'herbs':'potato',g:0,m:0,h:1});if(Q.spot('g4'))Q.emptyPlot(Q.spot('g4').p);const step=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;};S.t=30;step();if(${away}){M.catchUp(110);}else for(let i=0;i<110/${dt};i++){step();M.sim(${dt});}return [sum(),pend(20),lvl('wtank')]`));
  const [fine, off] = [await grow(.05), await grow(1, true)];
  ok('being away returns the same water as playing', [fine, off], [[6.3, 0, 6.3], [6.3, 0, 6.3]]);
  await field();
  ok('and one step of a second costs as much as twenty short ones', await ev(`${KIT}const f=dt=>{S.tankw={wtank:6};G(20).pend=.5;return [go(4,dt),lvl('wtank'),pend(20)];};return [f(.05),f(1)]`), [[+(5 / 60).toFixed(6), 6.5, 0], [+(5 / 60).toFixed(6), 6.5, 0]]);
  ok('away without power nothing comes back', await ev(`${KIT}bare();S.objs=S.objs.filter(o=>o.k!=='solar');W.relayout();S.tankw={wtank:6};G(20).pend=.4;S.power=S.core=0;gm.cut=true;S.t=400;M.catchUp(60);return [lvl('wtank'),pend(20)]`), [6, .4]);

  // ---- moving, taking away and saving keep every drop ----
  await field(T2);
  ok('moving it keeps water and pipes', await ev(`${KIT}hand(0);const s=sum();I.startMove('g20');G(20).x+=0;G(20).y-=4;gm.arrD.ok=true;I.endMove(true);const a=[pend(20),S.pipes.length,r3(sum()-s)];go(3);return [a,r3(sum()-s),pend(20)]`), [[.4, 1, 0], 0, 0]);
  ok('taking pipes off and putting them on another tank neither', await ev(`${KIT}bare();S.tankw={wtank:9,g50:0};hand(0);const s=sum();S.pipes=[];W.relink();const e=go(5),a=[e,pend(20)];S.pipes=[['g50','g20']];W.relink();go(5);return [a,r3(sum()-s),pend(20)]`), [[0, .4], 0, 0]);
  ok('a picked up tank leaves the water in the recycler', await ev(`${KIT}bare();G(20).pend=.4;const s=sum();S.bag={};U.use('g50','take');return [!!G(50),pend(20),r3(sum()-s)]`), [false, .4, 0]);
  await field();
  ok('picked up, its water waits for the next one, and it comes back once', await ev(`${KIT}hand(0);const s=sum();S.bag={};U.use('g20','take');const a=[!!G(20),S.bag.wrecycle,S.bag.pipe,S.recw,r3(sum()-s)];go(10);const b=lvl('wtank');M.finish({k:'build',kind:'wrecycle',x:${X0 + 32},y:${Y0 + 32},w:16,h:16,i:'x'});const o=S.objs.at(-1);return [a,b,o.k,o.pend,S.recw,r3(sum()-s)]`), [[false, 1, 1, .4, 0], 5, 'wrecycle', .4, null, 0]);
  ok('a full backpack refuses and changes nothing', await ev(`${KIT}const o=S.objs.at(-1),n=D.bagCap();S.bag={};for(const k of ['iron','silicon','copper','quartz','titanium','uranium','ironbar','copperbar','wafer','glass','qsand','tipow','talloy','upow','uenr','pellet'].slice(0,n))S.bag[k]=1;U.use('g'+o.id,'take');return [S.objs.includes(o),o.pend,S.recw]`), [true, .4, null]);
  await field(`S.tankw={wtank:12};W.obj('g20').pend=.4;S.recw=1.5;S.tech.wrecycle=1`); await reload();
  ok('a reload keeps it, its pipe and its water', await ev(`const o=W.obj('g20');return [S.v,o.pend,S.recw,S.pipes,S.tankw.wtank]`), [7, .4, 1.5, [['wtank', 'g20']], 12]);
  ok('odd numbers in a save are put right', await ev(`const f=V.fresh();f.objs=[{id:1,k:'wrecycle',x:0,y:0,w:9,h:1,pend:-3},{id:2,k:'wrecycle',x:0,y:0,w:16,h:16,pend:99},{id:3,k:'wrecycle',x:0,y:0,w:16,h:16,pend:'x'}];f.recw=-1;const g=V.merge(JSON.parse(JSON.stringify(f)));return [g.objs.map(o=>[o.w,o.h,o.pend??0]),'recw' in g]`), [[[16, 16, 0], [16, 16, 8], [16, 16, 0]], false]);
  ok('a v7 farm from before loads unchanged', await ev(`const f=V.fresh();f.up={drip:1};f.tech={beds:1,potato:1,drip:1};f.tankw={wtank:9};const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),a=JSON.parse(t);return [V.VERSION,Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),g.fixes.length]`), [7, [], 0]);
  ok('it does not fit outside', await ev(`return W.fitsOut({k:'wrecycle',x:${X0 - 90},y:${Y0 + 16},w:16,h:16})`), false);
  await field(`W.obj('g20').pend=2`); await ev(`S.power=S.core=20;gm.camX=${X0 + 28}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;gm.panned=true`); await sleep(300); await shot('working');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
