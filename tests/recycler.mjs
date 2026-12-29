// The Water recycler, in headless Chromium: project, print, place and pipe by mouse and finger, what comes back for which water, joined, separate and full tanks, more than one, big farms with 30, 36 and 60 water trays, quick harvests in glass with plant food, watering early by hand, speed, power, being away, moving, saving and words, and all of it together with the Breeding table.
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
    await menu(id, finger); const says = more => ev(`${more}U.hud();return document.querySelector('#cstat').innerText.replace(/\\s+/g,' ')`); // in one go, because the game goes on between two calls
    const idle = await says(''), busy = await says(`W.obj('${id}').pend=2;`); await shot(`menu-${who}`);
    ok(`${who}: the menu shows status, power and water`, [/Waits until plants get water/.test(idle), /0 W/.test(idle), /Recycling/.test(busy), /2 kW/.test(busy), /2\/8 water/.test(busy), /6\/12/.test(busy), /Up to 40%/.test(busy), /Recyclers 1, advice: 1/.test(busy)], [true, true, true, true, true, true, true, true]);
    ok('and fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`));
    ok('the tank says what it is piped to', await ev(`return U.statsOf('wtank').rows.find(r=>r[0]==='Piped to')[1]`), 'Water recycler');
    await ev(`U.hideCtx();S.les.wrecycle=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='water recycler';q.dispatchEvent(new Event('input'));U.hud()`); ok(`${who}, Field Guide: search finds lesson, recipe and project`, await ev(`return [...document.querySelectorAll('.fgrow')].slice(0,3).map(e=>e.dataset.x.slice(8)).sort()`), ['les:wrecycle', 'rec:wrecycle', 'tech:wrecycle']);
    await hit('[data-x="fg:open:les:wrecycle"]'); await shot(`guide-${who}`); const lesson = await text('#helppage'); ok('the lesson is written for this device', [lesson.includes(finger ? 'Press and hold' : 'Right-click'), /up to 40%.*about 10 plants.*pipe another recycler to the same tanks.*Without power it catches nothing/.test(lesson)&&!/enough/.test(lesson), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]);
    ok('recipe and topics give the same numbers', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').replace(/ ([,.])/g,'$1');return [f('rec:wrecycle').includes('0.4 for a plant that took 1, or 0.3'),f('rec:wrecycle').includes('2 min and 2 kW'),f('how:What uses power').includes('2 kW each while it gives water back'),f('how:Water and ice').includes('Gives back up to 40% of what plants take. Count on one for about 10 plants'),/undefined|NaN/.test(f('rec:wrecycle')),f('rec:wrecycle').includes('Count on one for about 10 plants, or 13 when a pump waters them with the Water saver; by hand every plant takes 1'),f('rec:wrecycle').includes('no number is always enough')&&!/20 plants/.test(f('rec:wrecycle')+f('how:Water and ice')),D.INFO.wrecycle.includes('up to 40%'),D.TECH.wrecycle[4].includes('up to 40%'),D.RECIPES.find(r=>r[0]==='wrecycle')[2].includes('about 10 plants')]`), [true, true, true, true, false, true, true, true, true, true]);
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
  ok('a water tray that waters itself counts too, also in the forecast', await ev(`${KIT}S.tankw={wtank:6};calm();const f=C.recycleLoad()[0].flow>0;M.sim(.05);const a=[lvl('wtank'),pend(20)];go(5);return [f,...a,lvl('wtank'),pend(20)]`), [true, 5, .4, 5.4, 0]);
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
  ok('two on the same tank share it: 40% once, in half the time, for the same power', await ev(`${KIT}hand(0);const a=[pend(20),pend(21),C.recyclerState(G(21))],e=go(1.05);return [...a,lvl('wtank'),pend(20),pend(21),e]`), [.2, .2, 'Recycling', 5.4, 0, 0, +(4 / 60).toFixed(6)]);
  ok('the emptiest one goes first, and one that is full passes the rest on', await ev(`${KIT}const f=(a,b)=>{S.tankw={wtank:6};G(20).pend=a;G(21).pend=b;hand(0);return [pend(20),pend(21),lvl('wtank')];};return [f(1,.5),f(.5,.6),f(8,7.9),f(7.9,7.9)]`), [[1, .9, 5], [.75, .75, 5], [8, 8, 5], [8, 8, 5]]);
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
  ok('low power: slower, for the same energy', await ev(`${KIT}bare();S.tankw={wtank:6};calm();hand(0);let e=0,t=0,slow=1;for(;G(20).pend&&t<400;t+=.05){S.t=D.DAY+240;S.power=S.core=7;M.sim(.05);slow=Math.min(slow,gm.pace);e+=(gm.draws.recycle||0)*.05;}return [slow<.5&&slow>0,t>4,lvl('wtank'),Math.abs(e-4/60)<1e-4]`), [true, true, 5.4, true]);
  ok('the forecast counts water that waits', await ev(`${KIT}bare();S.objs=S.objs.filter(o=>!['solar','rtg'].includes(o.k));W.relayout();const f=p=>{if(p)G(20).pend=p;else delete G(20).pend;S.tankw={wtank:1};S.t=D.DAY+100;S.power=S.core=10.5;M.sim(.05);S.power=S.core=10.5;return M.forecast().off;},a=f(0),b=f(8);delete G(20).pend;return b>0&&(a===null||a>b+30)`));
  ok('and the watering that drip irrigation will do', await ev(`${KIT}bare();S.up.drip=1;S.tankw={wtank:9};Object.assign(S.plots[0],{c:'lettuce',g:.1,m:.5});const a=r3(C.recycleLoad()[0].flow);S.up.drip=0;return [a,C.recycleLoad()[0].flow]`), [+(2 / 60).toFixed(6), 0]);

  // ---- big farms ----
  // n water trays with lettuce in ten rooms; these recyclers on four joined tanks of 48 in the last room
  const fleet = (n, units, more = '') => farm(Array.from({ length: 11 }, (_, i) => [6 + i % 6, 4 + (i / 6 | 0)]), WALL, `delete S.off.wtank;S.pos.wtank=[${X0 + 56 * 4 + 8},${Y0 + 56 + 14}];W.applyPos();S.up.tank=2;S.up.drip2=0;
    for(let i=0;i<3;i++)S.objs.push({id:50+i,k:'wtank',big:0,x:${X0 + 56 * 4 + 24}+i*16,y:${Y0 + 56 + 14},w:14,h:16,e:0,dust:0});for(let i=0;i<${units};i++)S.objs.push({id:20+i,k:'wrecycle',big:0,x:${X0 + 56 * 4 + 8}+i*18,y:${Y0 + 56 + 32},w:16,h:16,e:0,dust:0});
    for(let i=0;i<${n};i++)S.objs.push({id:100+i,k:'watertray',big:0,x:${X0}+(i%5)*56+(i/5|0)%2*26,y:${Y0}+(i/30|0)*56+((i/10|0)%3)*17,w:24,h:16,e:0,dust:0,plot:{c:'lettuce',g:.1,m:0,h:1}});
    S.nid=200;S.pipes=[['wtank','g50'],['g50','g51'],['g51','g52']];for(let i=0;i<${units};i++)S.pipes.push([['wtank','g50','g51','g52'][i%4],'g'+(20+i)]);S.tankw={wtank:40,g50:40,g51:40,g52:40};gm.paused=true;W.relayout();${more}`);
  // work(s, dt): time passes while the plants never ripen and the tanks never run dry or full. took counts from the plants, back from the tanks, so neither trusts the recycler
  const WORK = `${KIT}const work=(s,dt,p=20)=>{const l=S.objs.filter(o=>o.k==='watertray'),all=W.tanks();let took=0,put=0,kwh=0,most=0;const w0=H.waterIn(all);for(let i=0;i<Math.round(s/dt);i++){calm(p);for(const o of l){if(o.plot.g>.8)o.plot.g=.1;o.was=o.plot.m;}
    const w=H.waterIn(all);if(w<60){H.addWater(all,80);put+=80;}else if(w>150){H.addWater(all,-60);put-=60;}M.sim(dt);for(const o of l){if(o.plot.m>o.was)took+=H.drink({t:Q.SOIL[o.k],p:o.plot},true);delete o.was;}kwh+=(gm.draws.recycle||0)*dt;most=Math.max(most,Math.round((gm.draws.recycle||0)*60));}
    return {took,back:H.waterIn(all)-w0-put+took,wait:C.recyclers().reduce((a,o)=>a+(o.pend||0),0),kwh,most};},part=r=>+((r.back+r.wait)/r.took).toFixed(6);`;
  await fleet(30, 2);
  ok('30 trays that drink at once: two recyclers catch all 12, one only 8', [await ev(`${WORK}const r=work(.05,.05);return [r.took,r3(r.wait),pend(20),pend(21)]`), await fleet(30, 1).then(() => ev(`${WORK}const r=work(.05,.05);return [r.took,r3(r.wait)]`))], [[30, 12, 6, 6], [30, 8]]);
  await fleet(30, 2); ok('and all 12 are back in 30 seconds, at 0.2 a second each', await ev(`${WORK}work(.05,.05);const r=work(15,.05),s=work(15.1,.05);return [r3(r.back),r3(s.back),s.wait,r.most]`), [6, 6, 0, 4]);
  const shares = [];
  for (const trays of [36, 60]) for (const saver of [0, 1]) for (const mixed of [0, 1]) for (const dt of [.05, 1]) {
    const units = Math.ceil(trays / 20), res = [];
    for (const u of [1, units, units + 3]) { await fleet(trays, u, `S.up.drip2=${saver};${mixed ? `S.objs.filter(o=>o.k==='watertray').forEach((o,i)=>o.plot.m=(i*37%${trays})/${trays});` : ''}`); res.push(await ev(`${WORK}const r=work(600,${dt});return [part(r),Math.abs(r.kwh-r.back/.2*2/60)<1e-6,r.took>${trays * (saver ? 7 : 10)},r.most]`)); }
    shares.push([trays, saver, mixed, dt, ...res.map(r => r[0])]);
    ok(`${trays} trays for 10 minutes, ${mixed ? 'in turn' : 'at once'}, saver ${saver ? 'on' : 'off'}, steps of ${dt} s: ${units} give back 40%, ${units + 3} no more, one less`, [res[1][0], res[2][0], res[0][0] < .4 - 1e-3 || saver && mixed && trays === 36 && res[0][0] <= .4, res.map(r => r[1] && r[2]), res[1][3] <= units * 2], [.4, .4, true, [true, true, true], true]);
  }
  console.log('     part that comes back [trays, saver, in turn, step, with 1, enough, 3 more]:', JSON.stringify(shares));
  // plants that take water sooner. Nothing resets growth here: ripe plants are really harvested (reap) and planted again (plantAt) in the next step, with plant food when f is 1. early: a player who waters every plant by hand each so many seconds.
  // day: the sun stays up, or night follows it. took counts from the plants, back from the tanks
  const CYCLES = `${KIT}const cycles=(s,dt,{crop,f=0,early=0,day=1})=>{const l=S.objs.filter(o=>o.plot),all=W.tanks();for(const o of l){Q.emptyPlot(o.plot);M.plantAt('g'+o.id,crop);if(f)o.plot.f=1;}let took=0,put=0,crops=0,lost=0,hands=0;const w0=H.waterIn(all),T0=S.t;S.t=60;
    for(let i=0;i<Math.round(s/dt);i++){const t=S.t;calm();S.t=day?60:t;for(const o of l){if(o.plot.g>=1){M.reap('g'+o.id);S.cr=1e4;S.seed=crop;if(!o.plot.c)M.plantAt('g'+o.id,crop);if(f)o.plot.f=1;crops++;}}
      const w=H.waterIn(all);if(w<60){H.addWater(all,80);put+=80;}else if(w>150){H.addWater(all,-60);put-=60;}
      if(early&&i&&i%Math.round(early/dt)===0)for(const o of l)if(o.plot.g<1){const x=H.waterIn(all);M.finish({k:'plot',i:'g'+o.id,seed:null});took+=x-H.waterIn(all);hands++;}
      for(const o of l)o.was=o.plot.m;M.sim(dt);for(const o of l){if(o.plot.m>o.was)took+=H.drink({t:Q.SOIL[o.k],p:o.plot},true);delete o.was;}if(C.recyclers().some(o=>/lost/.test(C.fullText(o))))lost=1;}
    const back=H.waterIn(all)-w0-put+took,wait=C.recyclers().reduce((a,o)=>a+(o.pend||0),0);return {part:+((back+wait)/took).toFixed(4),crops:crops/l.length,took,lost,hands,need:C.recyclerFit(G(20)).need};};`;
  const PLANTS = (kind, glass, saver) => `S.cr=1e4;S.up.drip=1;S.up.drip2=${saver};S.up.potato=S.up.carrot=1;S.objs.forEach(o=>{if(o.plot)o.k='${kind}';});${glass ? `S.rooms.forEach(r=>r[2]='green');` : ''}W.relayout();`;
  ok('the rooms of the next checks are glass', await fleet(1, 1, PLANTS('watertray', 1, 0)).then(() => ev(`return D.inGreen('g100')`)));
  const fast = [];
  for (const [kind, crop, glass, saver, day] of [['watertray', 'lettuce', 1, 0, 1], ['watertray', 'lettuce', 1, 0, 0], ['watertray', 'lettuce', 1, 1, 1], ['watertray', 'lettuce', 0, 0, 1], ['deepbed', 'potato', 0, 0, 1], ['deepbed', 'carrot', 1, 1, 0]]) {
    const per = saver ? 13 : 10, res = [];
    for (const [n, u] of [[per, 1], [2 * per, 2], [2 * per, 1]]) { await fleet(n, u, PLANTS(kind, glass, saver)); res.push(await ev(`${CYCLES}return cycles(${day ? 720 : 'D.CYCLE'},.05,{crop:'${crop}',f:1,day:${day}})`)); }
    fast.push([kind, crop, glass, saver, day, ...res.map(r => r.part)]);
    ok(`${crop} with plant food in a ${kind}${glass ? ' in glass' : ''}, harvested and planted again for 12 minutes, saver ${saver ? 'on' : 'off'}${day ? '' : ', with a night'}: ${per} plants for each recycler lose almost nothing`, [res.map(r => r.need), res[0].part >= .38 && res[0].part <= .4, res[1].part >= .38 && res[1].part <= .4, res[2].part < res[1].part, res[2].lost, res[0].crops >= 5], [[1, 2, 2], true, true, true, 1, true]);
  }
  console.log('     part that comes back [planter, crop, glass, saver, day only, one for each 10 (13), two for 20 (26), one for 20 (26)]:', JSON.stringify(fast));
  await fleet(20, 1, PLANTS('watertray', 1, 0)); ok('20 fed trays in glass on one recycler: far less than 40%, in steps of a second too', await ev(`${CYCLES}return cycles(720,1,{crop:'lettuce',f:1}).part<.3`));
  const early = []; for (const [n, s] of [[10, 30], [10, 10]]) { await fleet(n, 1, PLANTS('watertray', 0, 1)); early.push(await ev(`${CYCLES}return cycles(720,.05,{crop:'lettuce',early:${s}})`)); }
  console.log('     10 trays that a player also waters by hand every 30 and every 10 seconds:', JSON.stringify(early));
  ok('watering early by hand takes 1 each time, also with the Water saver: every 30 s one recycler loses a little, every 10 s more than half, and it says it was full', [early[0].part > .35 && early[0].part < .4, early[0].hands > 100, early[1].part < .2, early[1].lost], [true, true, true, 1]);
  ok('the Water saver only counts for plants that a pump waters', await fleet(13, 1, PLANTS('watertray', 0, 1)).then(() => ev(`${KIT}const a=C.recyclerFit(G(20)).need;S.objs.forEach(o=>{if(o.plot)o.plot.d=0;});return [a,C.recyclerFit(G(20)).need]`)), [1, 2]);
  await ev(`S.up.drip2=0`);
  // ---- together with the Breeding table, the Water saver, plant food and glass ----
  // every soil by hand and by a pump at levels 0, 1 and 3: what leaves the tank, and 40% of exactly that comes back, for one plant and for the two on a shelf. The numbers are written out here, so nothing asks drink()
  const soils = { bed: 0, slim: 'g3', pot: 'g4', deepbed: 'g5', gshelf: 'g6', watertray: 'g7' };
  await field(`S.objs.push({id:6,k:'gshelf',big:0,x:${X0 + 60},y:${Y0 + 28},w:24,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}},{id:7,k:'watertray',big:0,x:${X0 + 84},y:${Y0 + 26},w:24,h:16,e:0,dust:0,plot:{c:null,g:0,m:0}});W.relayout();`);
  for (const [soil, id] of Object.entries(soils)) {
    const many = soil === 'gshelf' ? 2 : 1, want = [], got = [];
    for (const [level, left] of [[0, 1], [1, .92], [3, .76]]) for (const [how, saver] of [['hand', 0], ['hand', 1], ['pump', 0], ['pump', 1]]) for (const fed of [0, 1]) {
      const took = +(many * left * (how === 'pump' && saver ? .75 : 1)).toFixed(2), i = JSON.stringify(id);
      want.push([took, +(took * .4).toFixed(6), +(6 - took * .6).toFixed(6), 0, 1]);
      got.push(await ev(`${KIT}bare();S.st.water=0;S.breed=${level ? `{lettuce:{water:${level},fast:${level}}}` : '{}'};S.up.drip2=${saver};S.up.drip=${how === 'pump' ? 1 : 0};S.tankw={wtank:6};delete G(20).pend;const p=Q.spot(${i}).p;Object.assign(p,{c:'lettuce',g:.1,m:0,h:1${fed ? ',f:1' : ''}});calm();
        if(${how === 'pump'})M.sim(.05);else{S.up.drip=0;p.d=0;M.finish({k:'plot',i:${i},seed:null});}const a=[r3(6-lvl('wtank')),pend(20)],m=p.m>.99?1:0;p.d=0;go(6);return [...a,lvl('wtank'),pend(20),m]`));
    }
    ok(`${soil}: levels 0, 1 and 3, by hand and by a pump, with and without the Water saver and plant food: 40% of what really left the tank, once`, got, want);
  }
  ok('too little for the smaller amount: nothing is taken or given back, by hand and by a pump, and just enough works', await ev(`${KIT}const l=[];S.breed={lettuce:{water:3}};for(const [i,n] of [[0,1],['g6',2],['g7',1]])for(const pump of [0,1])for(const less of [.01,0]){bare();S.up.drip=S.up.drip2=pump;const need=n*(pump?.57:.76);S.tankw={wtank:need-less};delete G(20).pend;const p=Q.spot(i).p;Object.assign(p,{c:'lettuce',g:.1,m:0,h:1,d:pump});calm();if(pump)M.sim(.05);else M.finish({k:'plot',i,seed:null});l.push([p.m>.99,Math.abs(lvl('wtank')-(less?need-less:0))<1e-6,Math.abs(pend(20)-(less?0:need*.4))<1e-6]);}return l`), Array(6).fill([[false, true, true], [true, true, true]]).flat());
  ok('and a press goes through the whole task: walked to, poured and given back once', await ev(`${KIT}bare();S.up.drip=S.up.drip2=0;S.breed={lettuce:{water:3}};S.tankw={wtank:6};S.st.water=0;delete G(20).pend;Object.assign(Q.spot('g6').p,{c:'lettuce',g:.1,m:.2,h:1});M.addTask({k:'plot',i:'g6'});for(let i=0;i<400&&(M.P.cur||M.P.queue.length);i++){calm();M.update(.05);}go(8);return [S.st.water,lvl('wtank'),pend(20)]`), [1, 6 - 1.52 * .6, 0].map(v => +v.toFixed(6)));
  // 60 for the minute that soil lasts, 0.4 comes back at 0.2 a second. 1.5 for a shelf, 0.8 for a tray and for plant food, 0.85 for three levels of faster growth
  ok('the forecast expects the real amount at the real pace', await ev(`${KIT}const f=(i,v,food)=>{bare();S.up.drip=1;S.up.drip2=v;S.tankw={wtank:9};delete G(20).pend;Object.assign(Q.spot(i).p,{c:'lettuce',g:.1,m:.5,h:1,...food?{f:1}:{}});return +C.recycleLoad()[0].flow.toFixed(5);},l=[];for(const b of [{},{fast:1,water:1},{fast:3,water:3}]){S.breed={lettuce:b};l.push([f(0,0,0),f('g6',1,0),f('g7',1,1)]);}return l`),
    [[1, 1, 1], [.92, .92, .95], [.76, .76, .85]].map(([water, saved, fast]) => [water / fast, Math.round(1.5 * saved * 100) / 100 / 1.5 / fast, Math.round(.75 * saved * 100) / 100 / .64 / fast].map(v => +(v / 60 * 2).toFixed(5))));
  ok('what was bred into another crop changes nothing in the forecast', await ev(`${KIT}bare();S.up.drip=1;S.up.drip2=0;S.breed={potato:{fast:3,water:3}};S.tankw={wtank:9};Object.assign(Q.spot(0).p,{c:'lettuce',g:.1,m:.5});const a=r3(C.recycleLoad()[0].flow);S.up.drip=0;S.breed={};return a`), +(2 / 60).toFixed(6));
  for (const level of [1, 3]) for (const dt of [.05, 1]) {
    const breed = `S.breed={lettuce:{fast:${level},water:${level}}};`;
    await fleet(10, 1, PLANTS('watertray', 1, 1) + breed); const tray = await ev(`${CYCLES}return cycles(600,${dt},{crop:'lettuce',f:1})`);
    await fleet(10, 2, PLANTS('gshelf', 1, 0) + breed + `S.objs.forEach(o=>{if(o.plot)o.h=8;});W.relayout();`); const shelf = await ev(`${CYCLES}return cycles(600,${dt},{crop:'lettuce',f:1})`);
    ok(`level ${level}, fed lettuce in glass, harvested and planted again, steps of ${dt} s: trays with the Water saver and shelves without get back 40%, never more`, [tray, shelf].map(r => [r.part >= .38 && r.part <= .4, r.crops >= 5]), [[true, true], [true, true]]);
  }
  ok('the advice goes by what crops take now, by hand and by a pump', await fleet(13, 1, PLANTS('watertray', 0, 0) + 'S.breed={};').then(() => ev(`${KIT}const f=b=>{S.breed=b;return C.recyclerFit(G(20)).need;},a=[f({}),f({lettuce:{water:3}})];S.objs.forEach(o=>{if(o.plot)o.plot.d=0;});S.up.drip2=1;return [...a,f({}),f({lettuce:{water:3}}),f({lettuce:{fast:3}})]`)), [2, 1, 2, 1, 2]);
  // the two kinds of breeding apart, at full power: faster growth asks for more recyclers and less water for fewer, and what comes back is never more than 40% of what was taken
  const kinds = [];
  for (const [breed, n, need] of [['{fast:3}', 10, 2], ['{fast:3}', 20, 3], ['{water:3}', 10, 1], ['{water:3}', 13, 1], ['{fast:3,water:3}', 10, 1]]) for (const dt of [.05, 1]) {
    const res = []; for (const u of [need, need - 1].filter(Boolean)) { await fleet(n, u, PLANTS('watertray', 1, 0) + `S.breed={lettuce:${breed}};`); res.push(await ev(`${CYCLES}return {...cycles(720,${dt},{crop:'lettuce',f:1}),pace:gm.pace,text:C.fitText(C.recyclerFit(G(20)))}`)); }
    kinds.push([breed, n, dt, ...res.map(r => r.part)]);
    ok(`${n} fed trays in glass with ${breed}, harvested and planted again, steps of ${dt} s: the advice is ${need} and that is enough${need > 1 ? ', one less is not' : ''}`, [res.map(r => [r.need, r.pace]), res[0].text, res[0].part >= .38 && res[0].part <= .4, res[0].crops >= 20, res[1] ? [res[1].part < res[0].part, res[1].lost, res[1].text] : 0], [res.map(() => [need, 1]), `${need}, advice: ${need}`, true, true, need > 1 ? [true, 1, `${need - 1}, add 1 more`] : 0]);
  }
  console.log('     part that comes back [breeding, trays, step, with the advice, with one less]:', JSON.stringify(kinds)); await ev(`S.breed={}`);
  const asks = []; for (const n of [10, 20]) { await fleet(n, 1, PLANTS('watertray', 1, 0)); asks.push(await ev(`${KIT}for(const o of S.objs)if(o.plot)o.plot.f=1;return [{},{lettuce:{fast:3}},{lettuce:{water:3}},{lettuce:{fast:3,water:3}},{potato:{fast:3}}].map(b=>{S.breed=b;return C.recyclerFit(G(20)).need;})`)); }
  ok('10 and 20 fed trays in glass without the Water saver, with nothing bred, faster growth, less water, both, and faster growth of another crop', asks, [[1, 2, 1, 1, 1], [2, 3, 2, 2, 2]]);
  await fleet(8, 1, PLANTS('watertray', 1, 0) + `S.breed={lettuce:{fast:3},apple:{fast:3}};for(let i=0;i<2;i++)S.objs.push({id:120+i,k:'treebed',big:0,x:${X0}+i*56,y:${Y0 + 56}+4,w:24,h:24,e:0,dust:0,plot:{c:'apple',g:i,m:.5,h:1}});W.relayout();`);
  ok('apple trees outside a large glass dome do not count, growing or ripe, also when apples grow faster', await ev(`${KIT}return [Q.spots().filter(q=>q.p.c==='apple').map(q=>[Q.atHome(q),!!H.supplyAt(q,1)]),C.recyclerFit(G(20))]`), [[[false, true], [false, true]], { units: 1, plants: 8, need: 1 }]);
  await ev(`S.breed={}`);
  { const l = []; for (const breed of ['{}', '{lettuce:{fast:3,water:3}}']) { await fleet(36, 2, `S.breed=${breed};S.objs.push({id:80,k:'bat',big:1,x:${X0 - 60},y:${Y0},w:16,h:16,e:0,dust:0});S.wires=[['g80','base']];S.objs.forEach((o,i)=>{if(o.plot){o.plot.m=(i*37%36)/36;o.plot.l=0;}});W.relayout();`);
      l.push(await ev(`${WORK}work(100,.05);const full=()=>{S.t=60;S.power=110;W.sync();gm.cut=false;};full();M.sim(.05);full();const f=M.forecast().off;let t=0;for(;gm.pace>=.99&&t<690;t+=.05){S.air=S.bar=S.setbar=1;gm.genOn=false;for(const o of S.objs)if(o.plot?.g>.8)o.plot.g=.1;M.sim(.05);}return [f,t]`)); }
    console.log('     forecast and real, before and after breeding:', JSON.stringify(l)); ok('the power forecast of a big farm still comes true with improved crops', l.map(([f, t]) => Math.abs(f - t) <= 4), [true, true]); }
  { const farmed = away => field(`S.up.drip=S.up.drip2=1;S.breed={potato:{fast:3,water:3},herbs:{fast:1,water:1}};S.tankw={wtank:9};`).then(() => ev(`${KIT}bare();Object.assign(Q.spot(0).p,{c:'potato',g:0,m:0,h:1});Object.assign(Q.spot('g3').p,{c:'herbs',g:0,m:0,h:1});S.t=30;const step=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;};step();const first=H.drink(Q.spot(0),true)+H.drink(Q.spot('g3'),true);if(${away})M.catchUp(40);else for(let i=0;i<800;i++){step();M.sim(.05);}return [r3(first),lvl('wtank'),pend(20)]`)), want = [1.26, +(9 - 1.26 * .6).toFixed(6), 0];
    ok('40 seconds away give back the same as 40 seconds at home', [await farmed(false), await farmed(true)], [want, want]); }
  await field(`S.breed={};S.recw=2.5;S.sowLeft={lettuce:2};S.objs=S.objs.filter(o=>!o.plot);W.relayout();`);
  ok('a new recycler gets the water that waits and a new sower the crops that were left, each its own', await ev(`for(const [kind,x] of [['sower',${X0 + 60}],['wrecycle',${X0 + 84}]]){S.bag={[kind]:1};M.finish({k:'build',kind,x,y:${Y0 + 30},w:16,h:16,i:'x'});}const [s,r]=S.objs.slice(-2);return [s.k,s.left,s.pend??0,r.k,r.pend,r.left??0,'recw' in S,'sowLeft' in S]`), ['sower', { lettuce: 2 }, 0, 'wrecycle', 2.5, 0, false, false]);
  await ev(`S.breed={};S.up.drip=S.up.drip2=0;delete S.recw;delete S.sowLeft`);

  // the melter and fed plants on the same tanks: the ice, the plants and the recyclers move every drop exactly once
  await fleet(20, 2, `S.objs.forEach(o=>{if(o.plot)o.plot.f=1;});delete S.off.melt;S.pos.melt=[${X0 + 56 * 4 + 44},${Y0 + 56 + 32}];W.applyPos();S.pipes.push(['g52','melt']);S.tankw={wtank:10,g50:10,g51:10,g52:10};W.relayout();`);
  ok('a melter that works all the time takes nothing from the 40% while the tanks have room', await ev(`${KIT}const l=S.objs.filter(o=>o.plot),s=sum();let took=0;S.ice=70;S.melt=0;for(let i=0;i<270*20;i++){calm();for(const o of l){if(o.plot.g>.8)o.plot.g=.1;o.was=o.plot.m;}M.sim(.05);for(const o of l){if(o.plot.m>o.was)took++;delete o.was;}}return [took>=140,S.ice<=4,H.waterIn(W.tanks())<192,r3(sum()-s-(70-S.ice)*2+took*.6)]`), [true, true, true, 0]);
  await fleet(60, 3, `S.up.drip2=1;`);
  ok('60 trays, low power, a blackout and power again: never more than 40%, and nothing caught in the dark', await ev(`${WORK}const a=work(100,.05),w=H.waterIn(W.tanks())+a.wait,b=work(60,.05,0),c=work(100,.05);return [part(a),b.took,r3(b.back),b.kwh,r3(H.waterIn(W.tanks())+c.wait)>0,(c.back+c.wait-b.wait)/c.took<=.4+1e-9]`), [.4, 0, 0, 0, true, true]);
  await fleet(36, 2, `W.obj('g51').x=W.obj('g52').x=${X0 + 24};S.pipes=[['wtank','g50'],['g51','g52'],['wtank','g20'],['g51','g21']];W.relayout();`);
  ok('two separate groups of tanks each get back 40% of their own water', await ev(`${WORK}const a=['wtank','g50'],b=['g51','g52'],f=l=>H.waterIn(l),x=f(a),y=f(b);calm();M.sim(.05);const u=x-f(a),v=y-f(b);return [r3(u+v),u>0&&v>0,r3(pend(20)-Math.min(8,u*.4)),r3(pend(21)-Math.min(8,v*.4))]`), [36, true, 0, 0]);
  await fleet(60, 3); ok('new pipes, a pick up, a new place and a reload keep every drop', await ev(`${WORK}calm();M.sim(.05);const s=sum();S.pipes=S.pipes.filter(p=>!p.includes('g20'));W.relink();go(5);S.pipes.push(['g21','g20']);W.relink();const a=r3(C.recyclers().reduce((x,o)=>x+o.pend,0)+H.waterIn(W.tanks()));go(5);S.bag={};U.use('g21','take');go(5);const b=r3(sum()-s),n=S.recw;S.objs=S.objs.filter(o=>o.k!=='watertray');W.relayout();M.finish({k:'build',kind:'wrecycle',x:${X0 + 56 * 4 + 26},y:${Y0 + 56 + 32},w:16,h:16,i:'x'});const o=S.objs.at(-1);W.relayout();gm.S=V.merge(JSON.parse(JSON.stringify(S)));const T=gm.S,t=Object.values(T.tankw).reduce((x,y)=>x+y,0)+T.objs.reduce((x,y)=>x+(y.pend||0),0)+(T.recw||0);W.relayout();return [r3(a-s),b,n>0,o.k,r3(t-s)]`), [0, 0, true, 'wrecycle', 0]);
  await fleet(30, 2, `delete S.off.melt;S.pos.melt=[${X0 + 56 * 4 + 40},${Y0 + 56 + 32}];W.applyPos();S.pipes.push(['g52','melt']);S.tankw={wtank:47.9,g50:47.9,g51:47.9,g52:47.9};S.objs.forEach(o=>{if(o.k==='watertray')o.plot.m=.5;});G=0;W.relayout();`.replace('G=0;', ''));
  ok('melted ice and two recyclers share the last room, and the ice waits', await ev(`${WORK}G(20).pend=G(21).pend=3;S.ice=2;S.melt=0;const s=sum();go(10);const a=[r3(sum()-s),S.ice,r3(H.waterIn(W.tanks())),r3(pend(20)+pend(21))];S.objs.forEach(o=>{if(o.k==='watertray'){o.plot.m=0;}});const t=sum();go(12);return [...a,S.ice,r3(sum()-t-(2-S.ice)*2)]`), [0, 2, 192, 5.6, 0, -19.6]);
  ok('the forecast of a big farm counts every recycler, and comes true', await (async () => { const l = []; for (const u of [0, 1, 2, 5]) { await fleet(36, u, `S.objs.push({id:80,k:'bat',big:1,x:${X0 - 60},y:${Y0},w:16,h:16,e:0,dust:0});S.wires=[['g80','base']];S.objs.forEach((o,i)=>{if(o.plot){o.plot.m=(i*37%36)/36;o.plot.l=0;}});W.relayout();`); l.push(await ev(`${WORK}work(100,.05);const full=()=>{S.t=60;S.power=110;W.sync();gm.cut=false;};full();M.sim(.05);full();const f=M.forecast().off;let t=0;for(;gm.pace>=.99&&t<690;t+=.05){S.air=S.bar=S.setbar=1;gm.genOn=false;for(const o of S.objs)if(o.plot?.g>.8)o.plot.g=.1;M.sim(.05);}return [f,t]`)); } return [l.every(([f, t]) => Math.abs(f - t) <= 4), l[1][0] < l[0][0], l[2][0] < l[1][0], Math.abs(l[3][0] - l[2][0]) <= 2, l]; })().then(r => { console.log('     forecast and real, without and with 1, 2 and 5:', JSON.stringify(r.pop())); return r; }), [true, true, true, true]);
  // the menu says when to add one, by mouse and by finger
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); await fleet(36, 1, `gm.touchy=${finger};Object.assign(M.P,{x:${X0 + 56 * 4 + 46},y:${Y0 + 56 + 44}});`);
    await ev(`W.obj('g20').pend=8;gm.paused=false`); await menu('g20', finger); await ev('U.hud()'); const one = await text('#cstat'); await shot(`add-${finger ? 'phone' : 'desktop'}`);
    await ev(`S.objs.push({id:21,k:'wrecycle',big:0,x:${X0 + 56 * 4 + 28},y:${Y0 + 56 + 32},w:16,h:16,e:0,dust:0});W.relayout();U.hud()`); const loose = await text('#cstat');
    await ev(`S.pipes.push(['g20','g21']);W.relayout();U.hud()`); const two = await text('#cstat'); await ev(`S.up.drip2=1;S.objs=S.objs.filter(o=>o.id<126);W.relayout();U.hud()`);
    ok(`${finger ? 'phone' : 'desktop'}: 36 plants ask for four, and a new one has to be piped`, [one, loose, two].map(t => t.match(/Plants here 36 Recyclers (\d, (add \d more|advice: \d))/)?.[1]), ['1, add 3 more', '1, add 3 more', '2, add 2 more']);
    ok('nothing is cut off', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return [r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,[...document.querySelectorAll('#cstat *')].some(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth)]`), [true, false]);
    ok('26 plants with the Water saver ask for two', await ev(`return (await import('/js/recycler.js')).recyclerFit(W.obj('g20'))`), { units: 2, plants: 26, need: 2 });
    // more water than fits: the menu says so at that moment and for a minute after it, and not without a loss
    await fleet(10, 1, `gm.touchy=${finger};Object.assign(M.P,{x:${X0 + 56 * 4 + 46},y:${Y0 + 56 + 44}});S.objs.forEach(o=>{if(o.plot)o.plot.m=1;});`); await ev(`gm.paused=false;U.hideCtx()`); await sleep(200); await menu('g20', finger); await ev(`gm.paused=true`);
    const LOOK = `const look=()=>{U.hud();return document.querySelector('#cstat').innerText.replace(/\\s+/g,' ');};`;
    const warn = await ev(`${KIT}${LOOK}const s=['wtank','g50','g51','g52'],o=G(20);o.pend=7.2;const l=[look()];C.waterPlants(s,2);l.push(look());delete o.pend;C.waterPlants(s,19);l.push(look());C.waterPlants(s,3);l.push(look());go(5);l.push(look());return l;`); await shot(`full-${finger ? 'phone' : 'desktop'}`);
    const later = await ev(`${LOOK}gm.clock+=61;return look()`);
    ok('10 plants: one recycler is the advice, and a full buffer warns, and after a loss for a minute more', [warn.every(t => /Plants here 10 Recyclers 1, advice: 1/.test(t)), ...[...warn, later].map(t => t.match(/Buffer (Full, new water is lost|Was full, lost water)/)?.[1] || '')], [true, '', 'Full, new water is lost', '', 'Full, new water is lost', 'Was full, lost water', '']);
    ok('the warning fits too', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`));
    await fleet(36, 2);
    ok('the tank counts them', await ev(`U.hideCtx();return U.statsOf('wtank').rows.find(r=>r[0]==='Piped to')[1]`), '2 water recyclers');
  }
  await screen(1440, 900, false); await zoom(2);
  // ---- water of one that was picked up is shown ----
  for (const finger of [false, true]) {
    const who = finger ? 'phone' : 'desktop'; await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); 
    const open = async id => { for (let i = 0; i < 5; i++) { await ev(`U.hideCtx()`); await menu(id, finger); if (await ev(`return !!document.querySelector('#cstat')&&gm.menuId==='${id}'`)) return; await sleep(200); } }; // a new screen size closes menus for a moment
    await field(`delete S.recw;gm.touchy=${finger};gm.paused=false;S.up.tank=0;${R2}S.tech.wrecycle=1;S.pipes.push(['wtank','g21']);S.tankw={wtank:12};W.obj('g20').pend=3.25;W.obj('g21').pend=8;S.objs=S.objs.filter(o=>!o.plot);W.obj('g21').x=${X0 + 84};W.relayout();`); // away from the airlock, or nothing else fits
    await open('g20'); await ev(`U.hud()`); const none = await text('#cstat'); await (finger ? tap : click)('#ctx [data-cmd="take"]'); await ev(`run(20,()=>!W.obj('g20'))`);
    ok(`${who}: a pick up says how much water waits`, [none.includes('Kept for next'), await ev(`return [S.recw,!!W.obj('g20'),[...document.querySelectorAll('.float')].some(e=>e.textContent==='3.25 water waits for the next one you place')]`)], [false, [3.25, false, true]]);
    await open('g21'); await ev(`U.hud()`); await shot(`kept-${who}`); ok('the menu of another one shows it', (await text('#cstat')).includes('Kept for next 3.25 water')); await ev(`U.hideCtx()`);
    ok('and so do the recipe page and the tip in the backpack', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat();U.panel('inv');U.hud();const q=S.inv.find(e=>e.k==='wrecycle'),c=document.querySelector('.panel.on [data-cell="bag,'+q.x+','+q.y+'"]');U.itemTip({target:c,clientX:0,clientY:0});const tip=document.querySelector('#itip').textContent;U.panel(null);U.itemTip(null);return [l.find(e=>e.id==='rec:wrecycle').h.includes('Now 3.25 water is waiting.'),tip.includes('It will start with the 3.25 water that was picked up.')]`), [true, true]);
    const hit = finger ? tap : click; await hit('#bbuild'); await hit('[data-place="wrecycle"]'); await ev(`U.hud()`); await shot(`placing-${who}`); ok('and the hint while placing it', (await text('#goal')).includes('3.25 water is waiting for it.'));
    await hit('[data-mv="1"]'); ok('the next one has it, once', await ev(`run(20,()=>S.objs.filter(o=>o.k==='wrecycle').length>1);const o=S.objs.at(-1);return [o.k,o.pend,'recw' in S,U.statsOf('g21').rows.some(r=>r[0]==='Kept for next')]`), ['wrecycle', 3.25, false, false]);
  }
  await screen(1440, 900, false); await zoom(2);
  // speed: eight hours away, and a frame. The best of three, because other work on the computer only makes it slower
  const best = async (u, code) => { let b = Infinity; for (let i = 0; i < 3; i++) { await fleet(60, u); b = Math.min(b, await ev(`${WORK}${code}`)); } return b; };
  const HOURS = `const t0=performance.now();work(28800,1);return (performance.now()-t0)/1000`, FRAME = `const Z=await import('/js/render.js');gm.paused=false;gm.panned=true;gm.camX=${X0 + 56 * 4 + 28}-gm.VW/2;gm.camY=${Y0 + 56 + 28}-gm.VH/2;C.recyclers().forEach(o=>o.pend=8);const l=[];for(let i=0;i<600;i++){const t=performance.now();calm();M.sim(1/60);Z.drawPipes();for(const o of C.recyclers())Z.drawObj(o);l.push(performance.now()-t);}gm.paused=true;l.sort((a,b)=>a-b);return l[300]`;
  const [h0, h3, f0, f8] = [await best(0, HOURS), await best(3, HOURS), await best(0, FRAME), await best(8, FRAME)];
  console.log(`     eight hours with 60 trays: ${h0.toFixed(2)} s, with three recyclers ${h3.toFixed(2)} s. A frame: ${f0.toFixed(2)} ms, with eight ${f8.toFixed(2)} ms`);
  ok('recyclers add little to coming back and to a frame', [h3 < h0 * 1.25 + .3, f8 - f0 < 1], [true, true]);
  const live = +(process.env.LIVE_HOURS || 1); // LIVE_HOURS=8 plays all of it in small steps, which takes longer
  ok(`eight hours in steps of a second and ${live} live, with 60 trays: 40% all the time`, [await fleet(60, 3).then(() => ev(`${WORK}return part(work(28800,1))`)), await fleet(60, 3).then(() => ev(`${WORK}return part(work(${live * 3600},.05))`))], [.4, .4]);
  await fleet(60, 3); ok('eight hours away in one go: no more than 40%, and it is quick', await ev(`${WORK}S.power=S.core=20;S.objs.push({id:90,k:'rtg',big:1,x:${X0},y:${Y0 + 200},w:16,h:16,e:0,dust:0});const s=sum(),t0=performance.now();M.catchUp(28800);const sec=(performance.now()-t0)/1000;return [sum()<=s&&sum()>=0,C.recyclers().every(o=>!(o.pend>8)),sec<20]`), [true, true, true]);
  await ev(`S.up.tank=S.up.drip2=0;delete S.recw`);

  // ---- offline the same as live ----
  const grow = (dt, away) => field(`S.up.drip=1;S.up.drip2=1;S.tankw={wtank:9};`).then(() => ev(`${KIT}bare();for(const q of Q.spots())Object.assign(q.p,{c:q.i==='g4'?'herbs':'potato',g:0,m:0,h:1});if(Q.spot('g4'))Q.emptyPlot(Q.spot('g4').p);const step=()=>{S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;};S.t=30;step();if(${away}){M.catchUp(110);}else for(let i=0;i<110/${dt};i++){step();M.sim(${dt});}return [sum(),pend(20),lvl('wtank')]`));
  const [fine, off] = [await grow(.05), await grow(1, true)];
  ok('being away returns the same water as playing', [fine, off], [[6.3, 0, 6.3], [6.3, 0, 6.3]]);
  await field();
  ok('and one step of a second costs as much as twenty short ones', await ev(`${KIT}const f=dt=>{S.tankw={wtank:6};G(20).pend=.5;return [go(4,dt),lvl('wtank'),pend(20)];};return [f(.05),f(1)]`), [[+(5 / 60).toFixed(6), 6.5, 0], [+(5 / 60).toFixed(6), 6.5, 0]]);
  ok('away without power nothing comes back', await ev(`${KIT}bare();S.objs=S.objs.filter(o=>o.k!=='solar');W.relayout();S.tankw={wtank:6};G(20).pend=.4;S.power=S.core=0;gm.cut=true;S.t=D.DAY+40;M.catchUp(60);return [lvl('wtank'),pend(20)]`), [6, .4]);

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
