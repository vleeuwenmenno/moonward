// The Shared grow light, in headless Chromium: the optional project, its recipe, placing, reach, power, forecast, being away, saving and words, by mouse and finger.
// node tests/light.mjs [screenshot folder]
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
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the project and the recipe ----
  ok('the project: Tier 2 after Potatoes, 3 field and 3 tech packs', await ev(`const t=D.TECH.glight;return [t[0],t[1],t[3],D.costOf('glight'),t[5]]`), ['Farming', 2, ['potato'], { sci1: 3, sci2: 3 }, 'Shared grow light']);
  ok('it is optional: only the Growing shelf comes after it, and no recipe or mission asks for it', await ev(`const G=await import('/js/guide.js'),done={};for(let i=0;i<99;i++)for(const k in D.TECH)if(k!=='glight'&&D.TECH[k][3].every(n=>done[n]))done[k]=1;return [Object.keys(D.TECH).filter(k=>!done[k]),Object.keys(D.GATE).filter(k=>D.gatesOf(k).includes('glight')),D.RECIPES.filter(r=>r[3].some(c=>c.glight)).length,G.MI.filter(m=>/glight|grow light/i.test(m.map(String).join())).length]`), [['glight', 'gshelf'], [], 0, 0]);
  ok('every item table knows it, and it takes no cable', await ev(`return [D.PART.glight,D.TAG.glight,!!D.SPR.glight,!!D.INFO.glight,D.SIZE.glight,D.maxN('glight','bag'),D.canPlace('glight'),D.canStore('glight'),D.keeps('glight'),W.plugs({k:'glight'})]`), ['Shared grow light', 'Grow light', true, true, [8, 8], 1, true, true, true, false]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await farm(ROOMS, WALL, `S.tech={beds:1};S.res=null;S.les={};S.up.lab=1;delete S.off.lab;delete S.up.aicomp;W.applyPos();W.relayout();for(let y=${Y0 + 8};y<${Y0 + 40}&&!S.pos.lab;y+=2)for(let x=${X0 + 8};x<${X0 + 76}&&!S.pos.lab;x+=2){W.LAB.x=x;W.LAB.y=y;if(W.fits('lab'))S.pos.lab=[x,y];}W.applyPos();W.relayout();S.bag={sci1:4,sci2:4};Object.assign(M.P,{x:W.LAB.x+44,y:W.LAB.y-4});U.panel('tech')`);
    const choose = () => ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="glight"]').click();U.hud()`);
    await choose(); await sleep(80); ok(`${who}: locked before Potatoes`, await ev(`return [document.querySelector('#techinfo .go').disabled,D.known('glight')]`), [true, false]);
    await ev(`S.tech.potato=1;U.hud()`); await sleep(50); await shot(`tree-${who}`);
    await hit('#techinfo .go'); ok('Research takes 3 packs of each kind, on the basic bench', await ev(`return [S.res.id,S.bag.sci1,S.bag.sci2]`), ['glight', 1, 1]);
    ok('then the recipe is there', await ev(`for(let n=0;S.res&&n<9999;n++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [S.tech.glight,D.known('glight')]`), [1, true]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false);
  ok('it prints for exactly 2 iron plates, 2 copper ingots and 3 wafers', await ev(`S.up.printer=1;delete S.off.print;S.mat={ironbar:2,copperbar:2,wafer:3};S.job=null;gm.st='base';W.relayout();M.craft('glight');for(let i=0;i<200;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.glight,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing, moving and picking up ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,glight:1};S.bag={glight:1};S.les={};U.panel('build')`); await hit('#build [data-place="glight"]');
    ok(`${who}: Build finds a free place`, await ev(`return [gm.NEW?.k,gm.arrD?.ok]`), ['glight', true]);
    await hit('[data-mv="0"]'); ok('✕ keeps it in the backpack', await ev(`return [S.objs.length,S.bag.glight,gm.arr]`), [0, 1, false]);
    await ev(`I.startPlace('glight')`); await hit('[data-mv="1"]'); await done(); ok('✓ sets it up', await ev(`return [S.objs.map(o=>[o.k,o.w,o.h]),S.bag.glight,!!S.les.glight]`), [[['glight', 8, 8]], 0, true]);
    const id = await ev(`return 'g'+S.objs[0].id`); await menu(id, finger); await shot(`menu-${who}`); await hit('#ctx [data-cmd="take"]'); ok('Pick up gives it back', await ev(`return [S.objs.length,S.bag.glight]`), [0, 1]);
    await sleep(PAUSE);
  }
  await screen(1440, 900, false); await zoom(2);
  const light = (id, x, y) => `S.objs.push({id:${id},k:'glight',big:0,x:${x},y:${y},w:8,h:8,e:0,dust:0});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
  // a garden bed, a slim planter, a deep bed and a pot in the east room, and one light between them
  const LX = X0 + 88, LY = Y0 + 28, garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 32},${Y0 + 8}];W.applyPos();S.tankw={wtank:12};S.up.potato=1;S.tech={beds:1,potato:1,carrot:1,glight:1};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}${plant(4, 'pot', X0 + 96, Y0 + 40, 0, crop.c === 'potato' ? {} : crop)}${light(9, LX, LY)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});${more}`);
  await garden(); ok('not on a bed, a planter, another light, a wall, a belt or outside', await ev(`S.belts[W.tileKey(${X0 + 24},${Y0 + 40})]=0;const t=(x,y)=>W.fitsOut({k:'glight',x,y,w:8,h:8});return [t(${X0 + 64},${Y0 + 12}),t(${X0 + 64},${Y0 + 40}),t(${LX},${LY + 4}),t(${X0},${Y0 + 20}),t(${X0 + 24},${Y0 + 40}),t(${X0 + 300},${Y0 + 20}),t(${X0 + 36},${Y0 + 40})]`), [false, false, false, false, false, false, true]);
  ok('nor where it would lock the astronaut in', await (async () => { await farm([[6, 4], [7, 4, 'tube', 0], [8, 4]], WALL, `Object.assign(M.P,{x:${X0 + 140},y:${Y0 + 28}})`); return ev(`let bad=0;for(let x=${X0 + 56};x<${X0 + 104};x+=4)for(let y=${Y0 + 8};y<${Y0 + 40};y+=4){const r={k:'glight',x,y,w:8,h:8};if(W.fitsOut(r)){S.objs=[{id:9,...r}];W.rebuild();if(!W.meOK())bad++;S.objs=[];W.rebuild();}}return bad`); })(), 0);
  await garden(); ok('a room with one in it cannot be taken away', await ev(`S.off.p0=1;S.objs=S.objs.filter(o=>o.k==='glight');S.worn.pack2=1;const t=U.deconWhy('room:7,4');delete S.worn.pack2;return t`), 'Move any chests, planters, grow lights, farm machines or beacons out of this room first');
  ok('a full backpack refuses to pick it up', await ev(`S.bag={iron:32};U.use('g9','take');return !!W.obj('g9')`));
  await garden({ c: 'lettuce', g: 1, m: 1 }); for (const [id, name] of [['g4', 'pot'], ['p0', 'garden bed']]) { await ev(`W.obj('g9').x=${id === 'g4' ? X0 + 88 : X0 + 72};W.obj('g9').y=${id === 'g4' ? Y0 + 40 : Y0 + 24};W.relayout()`); await press(id); ok(`a light right beside a ${name} does not take its press`, await ev(`return (await import('/js/plots.js')).spot('${id}').p.c`), null); }

  // ---- reach ----
  ok('60 units from middle to middle is in reach, 61 is not, in every direction and for every size', await ev(`const Q=await import('/js/plots.js'),l={x:0,y:0,w:8,h:8},at=(w,h,dx,dy)=>Q.lightCovers(l,{x:4+dx-w/2,y:4+dy-h/2,w,h});return [Q.LIGHT_R,[[24,16],[16,24],[24,8],[8,8]].map(([w,h])=>[at(w,h,60,0),at(w,h,-60,0),at(w,h,0,60),at(w,h,36,48),at(w,h,61,0),at(w,h,0,-61),at(w,h,43,43)])]`), [60, Array(4).fill([true, true, true, true, false, false, false])]);

  // ---- power, time and water ----
  const cost = `const Q=await import('/js/plots.js');const cost=(i,k,t,o={})=>{const q=()=>Q.spot(i);for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{l:0,d:0});Object.assign(q().p,{c:k,l:o.l??1,d:1});S.up.drip=o.drip||0;S.tankw={wtank:12};let lamp=0,pipe=0,used=0,n=0;for(;q().p.g<1&&n<(o.max??32000);n++){S.t=t;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;const p=q().p;if(!o.drip&&p.m<=0)p.m=1;const m=p.m;M.sim(1/32);if(!o.drip)used+=m-p.m;lamp+=(o.real?gm.draws:gm.wants).lamps/32;pipe+=(gm.wants.drip||0)/32;}gm.cut=false;return [Math.round(n/32),o.drip?Math.round(12-S.tankw.wtank):Math.round(used*10)/10,Math.round(lamp*100)/100,Math.round(pipe*10)/10];};const off=()=>{S.objs=S.objs.filter(o=>o.k!=='glight');W.relayout();},on=(x=${LX},y=${LY})=>{const id=S.nid++;S.objs.push({id,k:'glight',big:0,x,y,w:8,h:8,e:0,dust:0});W.relayout();return 'g'+id;};`;
  await garden(); const three = `[0,'g3','g5'].map(i=>cost(i,'potato',D.DAY+180))`;
  ok('a potato in bed, slim planter and deep bed: 5.04 kWh of lamp light instead of 8.4, in the same time and for the same water', await ev(`${cost}const a=${three};off();return [a,${three}]`), [[[120, 2, 5.04, 0], [180, 2, 5.04, 0], [90, 2, 5.04, 0]], [[120, 2, 8.4, 0], [180, 2, 8.4, 0], [90, 2, 8.4, 0]]]);
  await garden(); ok('lights never add up: two or three over one plant save as much as one', await ev(`${cost}on(${LX},${LY + 8});on(${LX - 12},${LY});return cost(0,'potato',D.DAY+180)`), [120, 2, 5.04, 0]);
  await garden(); ok('at the very edge in the farm: 60 saves, 61 does not', await ev(`${cost}const r=W.item('p0'),o=W.obj('g9'),go=d=>{o.x=r.x+r.w/2+d-4;o.y=r.y+r.h/2-4;return cost(0,'potato',D.DAY+180)[2];};return [go(60),go(61),go(60)]`), [5.04, 8.4, 5.04]);
  await garden(); ok('a support, herbs in a pot and roots keep their own pace', await ev(`${cost}S.plots[0].s=1;return [cost(0,'tomato',D.DAY+180),cost('g4','herbs',D.DAY+180)].map(a=>[a[0],a[2]])`), [[192, 10.08], [120, 5.04]]);
  ok('by day the lamps are off, so nothing changes', await ev(`${cost}const a=cost(0,'potato',60);off();return [a,cost(0,'potato',60)]`), Array(2).fill([120, 2, 0, 0]));
  await garden(); ok('drip irrigation uses the same water and power', await ev(`${cost}const a=cost(0,'potato',D.DAY+180,{drip:1});off();const b=cost(0,'potato',D.DAY+180,{drip:1});return [a.toSpliced(2,1),b.toSpliced(2,1),a[2].toFixed(1),b[2].toFixed(1)]`).then(r => [isDeepStrictEqual(r[0], r[1]), r[2], r[3]]), [true, '5.0', '8.4']);
  await garden(); ok('a lamp that is off stays off, and its plant does not grow at night', await ev(`${cost}const r=cost(0,'potato',D.DAY+180,{l:0,max:1600});return [r[2],S.plots[0].g]`), [0, 0]);
  ok('Sun only does not burn at night either', await ev(`${cost}const r=cost(0,'potato',D.DAY+180,{l:2,max:1600});return [r[2],S.plots[0].g]`), [0, 0]);
  await garden(); ok('without power nothing burns or grows, light or not', await ev(`${cost}const r=cost(0,'potato',D.DAY+180,{power:0,real:1,max:1600});return [r[2],S.plots[0].g]`), [0, 0]);
  await garden({ c: 'potato', g: 0, m: 1 }); ok('at dusk it saves the same share of a weaker lamp', await ev(`const kw=()=>{S.t=D.DAY;S.power=S.core=20;gm.cut=false;M.sim(.01);return gm.wants.lamps;},a=kw();S.objs=S.objs.filter(o=>o.k!=='glight');W.relayout();return Math.round(a/kw()*1000)/1000`), .6);

  // ---- the forecast reads the same numbers ----
  await garden({ c: 'potato', g: .1, m: 1, l: 1 });
  const F = `const off=kw=>{S.t=D.DAY+100;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;return M.forecast(kw?{t:9999,kw}:undefined).off;},bare=()=>{for(const s of Q.spots())Q.emptyPlot(s.p);};const Q=await import('/js/plots.js');`;
  ok('it counts 60% of the lamps: 4.2, 2.8 and 5.6 kW become 7.56 together', await ev(`${F}const a=off(),kw=Math.round(gm.wants.lamps*6000)/100;bare();const b=off(7.56);return [kw,a===b,a>0]`), [7.56, true, true]);
  await garden({ c: 'potato', g: .1, m: 1, l: 1 }); ok('without the light the power runs out sooner, as for 12.6 kW', await ev(`${F}const a=off();S.objs=S.objs.filter(o=>o.k!=='glight');W.relayout();const b=off();bare();return [b<a,b===off(12.6)]`), [true, true]);

  // ---- a growing shelf: two plants in one place, and one lamp use for both ----
  // a flat shelf (g3) and a turned one (g5), with none, one or two lights that reach both
  const shelves = (lit, crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.wtank;S.pos.wtank=[${X0 + 32},${Y0 + 8}];W.applyPos();S.tankw={wtank:12};for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,glight:1,gshelf:1};${plant(3, 'gshelf', X0 + 60, Y0 + 40, 0, crop)}${plant(5, 'gshelf', X0 + 92, Y0 + 8, 1, crop)}${lit > 0 ? light(9, X0 + 76, Y0 + 24) : ''}${lit > 1 ? light(10, X0 + 76, Y0 + 12) : ''}Object.assign(M.P,{x:${X0 + 68},y:${Y0 + 32}});${more}`);
  // starting dry, a shelf takes 2 water every 90 s (60 s for herbs); for the tomato a fifth refill falls in the last moment before it is ripe
  for (const [k, secs, full, less, water, pipe] of [['tomato', 360, 5.6, 3.36, 8, 4.8], ['herbs', 120, 8.4, 5.04, 4, 2.4]]) for (const lit of [0, 1, 2]) {
    const kw = lit ? less : full, name = `${k} on a shelf with ${lit} light${lit === 1 ? '' : 's'}`;
    await shelves(lit); ok(`${name}: ${kw} kW for both plants together, flat and turned`, await ev(`const Q=await import('/js/plots.js');return ['g3','g5'].map(i=>{for(const s of Q.spots())Q.emptyPlot(s.p);Object.assign(Q.spot(i).p,{c:'${k}',g:.1,m:1,l:1});S.t=D.DAY+180;S.power=S.core=20;gm.cut=false;M.sim(.01);return Math.round(gm.wants.lamps*6000)/100;})`), [kw, kw]);
    await ev(`S.up.drip=0`); ok('the forecast counts the same', await ev(`${F}for(const s of Q.spots())Q.emptyPlot(s.p);Object.assign(Q.spot('g3').p,{c:'${k}',g:0,m:1,l:1});const a=off();bare();return [a>0,a===off(${kw})]`), [true, true]);
    await shelves(lit); ok(`and a harvest takes ${secs} s, ${water} water and the same drip power`, await ev(`${cost}const r=['g3','g5'].map(i=>cost(i,'${k}',D.DAY+180,{drip:1}));return r.map(a=>[a[0],a[1],Math.abs(a[2]-${kw * secs / 60})<.05,a[3]])`), Array(2).fill([secs, water, true, pipe]));
  }
  await shelves(2, { c: 'tomato', g: .1, m: 1, l: 1 }, `S.t=D.DAY+180;${plant(4, 'pot', X0 + 96, Y0 + 40)}`); ok('the menu of a light counts both plants of every shelf, and two lights claim no more than one', await ev(`const L=await import('/js/plots.js');return ['g9','g10'].map(i=>{const n=L.lightInfo(i);return [n.places,n.plants,n.shared,Math.round(n.kw*100)/100];})`), [[5, 4, 4, 4.48], [5, 4, 4, 0]]);
  ok('an empty shelf has room for two', await ev(`const L=await import('/js/plots.js');L.emptyPlot(W.obj('g5').plot);const n=L.lightInfo('g9');return [n.places-n.plants,n.plants,U.statsOf('g9').rows.map(r=>r.join(': '))]`), [3, 2, ['Plants in reach: 2', 'Empty places in reach: 3', 'Also near another light: 2', 'Saves now: 2.2 kW']]);
  ok('the menu of a shelf says both that it holds two and that it is covered', await ev(`return U.statsOf('g3').rows.filter(r=>['Plants','Shared light'].includes(r[0]))`), [['Plants', '2, cared for as one'], ['Shared light', 'Lamp uses 40% less']]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await shelves(0, { c: 'tomato', g: .1, m: 0, l: 1 }, `gm.touchy=${finger};S.bag={glight:1};S.t=D.DAY+180`); await ev(`I.startPlace('glight');I.dragItem(${X0 + 76},${Y0 + 24});U.placeCtx('new')`);
    ok(`${who}: the ghost of a light marks both shelves whole and saves nothing yet`, await ev(`const R=await import('/js/render.js'),c=document.querySelector('#c').getContext('2d'),fill=c.fillRect,l=[];c.fillRect=function(x,y,w,h){if(this.fillStyle==='#ffe1f6'&&w===3)l.push([x,y]);return fill.call(this,x,y,w,h);};try{R.lightPreview(gm.NEW,true);}finally{delete c.fillRect;}M.sim(.01);return [gm.arrD.ok,['g3','g5'].map(i=>{const r=W.obj(i);return [[0,0],[r.w-3,0],[0,r.h-1],[r.w-3,r.h-1]].every(([x,y])=>l.some(p=>p[0]===r.x+x&&p[1]===r.y+y));}),l.length]`), [true, [true, true], 8]); await shot(`shelf-preview-${who}`);
    await hit('[data-mv="1"]'); await done(); await press('g3', finger); ok('once it stands, one press waters both plants for 2', await ev(`return [S.objs.filter(o=>o.k==='glight').length,Math.round((12-S.tankw.wtank)*100)/100,W.obj('g3').plot.m>.9]`), [1, 2, true]);
    await ev(`Object.assign(W.obj('g3').plot,{g:1,m:1});S.bag={iron:24,tomato:7}`); await press('g3', finger); const full = await ev(`return [S.bag.tomato,W.obj('g3').plot.g]`); await ev(`S.bag.tomato=6`); await press('g3', finger); ok('and one press harvests both, only with room for 2', [full, await ev(`return [S.bag.tomato,W.obj('g3').plot.g<1]`)], [[7, 1], [8, true]]); await sleep(PAUSE);
  }
  await screen(1440, 900, false); await zoom(2);
  await shelves(1, { c: 'tomato', g: .5, m: .5, l: 1 }); await reload(); ok('a reload keeps shelves, plants and light together', await ev(`S.t=D.DAY+180;S.power=S.core=20;gm.cut=false;M.sim(.01);return [['g3','g5'].map(i=>[W.obj(i).k,W.obj(i).plot.c]),(await import('/js/plots.js')).lightInfo('g9').plants,Math.round(gm.wants.lamps*6000)/100]`), [Array(2).fill(['gshelf', 'tomato']), 4, 6.72]);
  for (const [lit, used] of [[0, 5.6], [1, 3.36]]) { await shelves(lit, { c: 'tomato', g: 0, m: 1, l: 1 }, 'gm.paused=true;'); ok(`away for 30 s with ${lit} light${lit ? '' : 's'}: two shelves take ${used} kWh`, await ev(`S.t=D.DAY+140;S.power=S.core=20;gm.cut=false;M.catchUp(30);gm.paused=false;return [Math.round((20-S.power)*100)/100,Math.round(W.obj('g3').plot.g*1000)]`), [used, 83]); }

  // ---- moving ----
  await garden({ c: 'potato', g: .1, m: 1, l: 1 }); const lamps = `S.t=D.DAY+180;S.power=S.core=20;gm.cut=false;M.sim(.01);return Math.round(gm.wants.lamps*6000)/100;`;
  ok('while it is moved it works from its old place, ✕ keeps it there, and a save too', await ev(`const kw=()=>{${lamps}},a=kw();I.startMove('g9');I.dragItem(${X0 + 8},${Y0 + 8});const b=kw();V.save();const s=JSON.parse(localStorage.moonfarm_1).objs.find(o=>o.id===9);I.endMove(false);return [a,b,kw(),[s.x,s.y],[W.obj('g9').x,W.obj('g9').y]]`), [7.56, 7.56, 7.56, [LX, LY], [LX, LY]]);
  ok('put down out of reach it saves nothing any more, and back again it does', await ev(`const kw=()=>{${lamps}},to=(x,y)=>{I.startMove('g9');I.dragItem(x,y);const good=gm.arrD.ok;I.endMove(true);return [good,kw()];};return [to(${X0 + 8},${Y0 + 8}),to(${LX},${LY})]`), [[true, 12.6], [true, 7.56]]);
  ok('a place that is taken is refused', await ev(`I.startMove('g9');I.dragItem(${X0 + 72},${Y0 + 16});const good=gm.arrD.ok;I.endMove(true);const still=gm.arr;I.endMove(false);return [good,still,W.obj('g9').x]`), [false, true, LX]);
  ok('a bed that is moved into reach gets it when it stands there', await ev(`const kw=()=>{${lamps}};for(const o of S.objs)if(o.plot)Object.assign(o.plot,{c:null});S.pos.p0=[${X0 + 8},${Y0 + 28}];W.applyPos();W.relayout();const a=kw();I.startMove('p0');I.dragItem(${X0 + 60},${Y0 + 8});const b=kw(),good=gm.arrD.ok;I.endMove(true);return [a,b,good,kw()]`), [4.2, 4.2, true, 2.52]);

  // ---- saving and being away ----
  await garden({ c: 'potato', g: .5, m: .5 }, `S.bag={glight:1}`); await reload();
  ok('a reload keeps light, project and backpack, in a v7 save', await ev(`const o=S.objs.find(o=>o.k==='glight');return [S.v,o.x,o.y,o.w,o.h,S.bag.glight,S.tech.glight,(await import('/js/plots.js')).lightInfo('g9').places]`), [7, LX, LY, 8, 8, 1, 1, 4]);
  ok('a farm from before loads unchanged, and a damaged light gets its size back', await ev(`const f=V.fresh();f.tech={beds:1,potato:1};f.nid=4;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}}];const t=JSON.stringify(f),a=JSON.parse(t),g=V.merge(JSON.parse(t));f.objs=[{id:3,k:'glight',x:0,y:0,w:99}];return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),V.merge(JSON.parse(JSON.stringify(f))).objs.map(o=>[o.w,o.h])]`), [[], [[8, 8]]]);
  // the game stands still between the setup and the measurement, or the plants already grow in a frame or two. 30 s at night on the core alone: 3 lamps of 12.6 or 7.56 kW together
  const away = has => garden({ c: 'potato', g: 0, m: 1 }, `gm.paused=true;S.t=D.DAY+140;${has ? '' : `S.objs=S.objs.filter(o=>o.k!=='glight');W.relayout();`}`).then(() => ev(`S.t=D.DAY+140;S.power=S.core=20;gm.cut=false;M.catchUp(30);gm.paused=false;return [Math.round((20-S.power)*100)/100,Math.round(S.plots[0].g*100)]`));
  ok('away at night: 3.78 instead of 6.3 kWh, and the plants grow as much', [await away(true), await away(false)], [[3.78, 25], [6.3, 25]]);

  // ---- words ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({ c: 'potato', g: .1, m: 1 }, `S.t=D.DAY+180;S.les.glight=2;Object.assign(W.obj('g4').plot,{c:null});W.obj('g5').plot.l=0;`); const row = `const row=t=>[...document.querySelectorAll('#cstat div')].map(d=>[...d.children].map(c=>c.textContent)).filter(r=>r.length===2).find(r=>r[0]===t)?.[1];`;
    await menu('g9', finger); await ev(`S.power=20;run(.2)`); await shot(`cover-${who}`);
    ok(`${who}: its menu counts the plants and says what it saves now, without the lamp that is off`, await ev(`${row}return [row('Plants in reach'),row('Empty places in reach'),row('Saves now'),row('Also near another light')??null]`), ['3', '1', '2.8 kW', null]);
    ok('nothing by day, nothing without power', await ev(`const L=await import('/js/plots.js');S.t=100;const a=L.lightInfo('g9').kw;S.t=D.DAY+180;gm.lampsOff=true;const b=L.lightInfo('g9').kw;gm.lampsOff=false;return [a,b]`), [0, 0]);
    ok('two lights together claim no more than one', await ev(`const L=await import('/js/plots.js');${light(10, X0 + 76, Y0 + 28)}const r=['g9','g10'].map(i=>L.lightInfo(i));S.objs.pop();W.relayout();return [r.map(i=>i.shared),r.map(i=>Math.round(i.kw*100)/100)]`), [[3, 3], [2.8, 0]]);
    ok('the menu fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return [r.left>=0,r.right<=innerWidth,r.top>=0,r.bottom<=innerHeight]`), Array(4).fill(true));
    await ev(`U.hideCtx()`); await menu('p0', finger); ok('and that of a plant says that it is covered', await ev(`${row}return row('Shared light')`), 'Lamp uses 40% less'); await shot(`plant-${who}`); await ev(`U.hideCtx()`);
    ok('a plant out of reach says nothing about it', await ev(`W.obj('g9').x=${X0 - 200};const t=U.statsOf('p0').rows.map(r=>r[0]);W.obj('g9').x=${LX};return t.includes('Shared light')`), false);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='shared grow light';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:rec:glight"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok('Field Guide: the recipe explains reach, saving and overlap', [t.includes('within 60 steps'), t.includes('40% less power'), t.includes('5 kWh'), t.includes('add nothing'), /undefined|NaN|[{}|]/.test(t), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:glight"]')`)], [true, true, true, true, false, true]);
    await hit('#helppage [data-x="fg:go:les:glight"]'); ok('its lesson opens and counts as read', [(await text('#helppage')).includes(finger ? 'Press and hold the light' : 'Right-click the light'), await ev(`return S.les.glight`)], [true, 1]); await ev(`U.panel(null)`);
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
