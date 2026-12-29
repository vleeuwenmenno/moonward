// The fuel cell, in headless Chromium: project, building, piping and setting it by mouse and finger, what it makes of its gas, the four modes over a day and a night, live and away, no flicker, a blackout, waiting and why, a closed loop that always runs down, the forecast, saving, words, windows and pictures.
// node tests/fuel-cell.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';
import { gasFarm, saveCode } from './fixtures/gas-farm.mjs';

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
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

const ROOMS = [[6, 4], [7, 4], [8, 4]], WALL = [6, 4, 'S'];
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], electrolyser: [24, 16], fuelcell: [24, 16], gvent: [12, 10], wtank: [14, 16], solar: [25, 16], bat: [16, 14], wrecycle: [16, 16], xfurnace: [18, 14] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const PIPES = [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io']];
// The set-up of nearly every test: fuel cell 1, hydrogen in tank 2, oxygen in tank 3, water tank 10 and battery 30 (with the base 80 kWh). load: that many furnaces that never run out, 1.5 kW each; the rooms take .9. Paused: only the test makes time pass
const plant = ({ cell = {}, h = 100, o = 100, water = 0, load = 0, suns = 0, more = '', gasPipes = PIPES, pipes = [['g10', 'g1']] } = {}) => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.fuelcell=1;gm.paused=true;S.up.tank=2;S.up.brush=1;S.les={};${dev(1, 'fuelcell', 30, 12, { on: 1, mode: 'always', ...cell })}${dev(2, 'gtank', 60, 14, h ? { gas: { h2: h } } : {})}${dev(3, 'gtank', 78, 14, o ? { gas: { o2: o } } : {})}${dev(10, 'wtank', 8, 14)}${dev(30, 'bat', 120, 76)}
  ${[...Array(suns)].map((_, i) => dev(20 + i, 'solar', 8 + i * 30, 76)).join('')}${[...Array(load)].map((_, i) => dev(40 + i, 'xfurnace', 4 + i * 20, 36, { inv: { iron: 1e6 }, out: {}, prog: 0 })).join('')}${more}S.wires=[['base','g30'],...${JSON.stringify([...Array(suns)].map((_, i) => [i ? 'g' + (19 + i) : 'base', 'g' + (20 + i)]))}];S.pipes=${JSON.stringify(pipes)};S.gasPipes=${JSON.stringify(gasPipes)};W.relayout();S.tankw={g10:${water}};`);
// charge(p): p kWh in the base and its battery. go(s, dt): time passes; gives the kWh the fuel cells made. The air is held, so nothing depends on it
const KIT = `const G=await import('/js/gas.js'),C=await import('/js/fuel-cell.js'),E=await import('/js/electro.js'),A=await import('/js/water.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),h2=()=>o(2).gas?.h2||0,o2=()=>o(3).gas?.o2||0,left=()=>A.waterIn(['g10']),state=()=>C.cellState(o(1)),
  charge=p=>{const c=D.powerCap();S.power=p;S.core=p*20/c;for(const q of S.objs)if(q.k==='bat')q.e=p*D.capOf(q)/c;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;},
  step=(dt=.05)=>{S.air=S.bar=S.setbar=1;M.sim(dt);},go=(s,dt=.05,f)=>{let kwh=0;for(let i=0,n=Math.round(s/dt);i<n;i++){f?.(i);step(dt);kwh+=gm.cellNow*dt;}return kwh;},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
// the same shape, with every number within 6 of what it should be: while a window is used, time goes on by itself
const about = (got, want, e = 6) => typeof want === 'number' && typeof got === 'number' && Math.abs(got - want) <= e ? want : want && typeof want === 'object' && got && typeof got === 'object' && Object.keys(got).join() === Object.keys(want).join() ? Array.isArray(want) ? want.map((w, i) => about(got[i], w, e)) : Object.fromEntries(Object.keys(want).map(k => [k, about(got[k], want[k], e)])) : got;
const like = (name, got, want) => ok(name, about(got, want), want);
try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project, recipe and words ----
  ok('Tier 3, after Electrolysis', await ev(`const t=D.TECH.fuelcell;return [t[0],t[1],t[3],D.costOf('fuelcell'),t[5]]`), ['Power', 3, ['electro'], { sci2: 5, sci3: 5 }, 'Fuel cells']);
  ok('every table knows it, under Power, and it waits for the project', await ev(`const k='fuelcell';return [!!(D.ITEMN[k]&&D.INFO[k]&&D.PART[k]&&D.SIZE[k]&&D.canPlace(k)&&D.STK[k]),D.SPR[k].length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c])),D.ONE.includes(k),D.buildCat(k),D.gatesOf(k),D.known(k)]`), [true, true, true, 'Power', ['fuelcell'], false]);
  ok('nothing needs it: no project, recipe or mission, and no advanced material goes into it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('fuelcell')),D.RECIPES.filter(r=>r[3].some(c=>c.fuelcell)).length,G.MI.filter(m=>/fuel cell/i.test(m.map(String).join())).length,Object.keys(D.RECIPES.find(r=>r[0]==='fuelcell')[3][0]).filter(k=>D.MIXES[k])]`), [[], 0, 0, []]);
  ok('65% of the power and 90% of the water come back, and an emergency is just above the slow level', await gas(`const N=await import('/js/units.js'),c=C.CELL,s=E.SPLIT;return [c.h2===s.h2,c.o2===s.o2,r6(c.kwh/(s.kw/60/s.water)),c.water,c.low-N.RESERVE.slow]`), [true, true, .65, .9, 1]);
  ok('the Field Guide gives the numbers of the game', await gas(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').replace(/ ([,.])/g,'$1'),t=f('how:Fuel cells');return [/12 kW from 36.9 units.h 18.5 units.h/.test(t),/2.6 kWh and 0.9 water. Making that gas took 4 kWh and 1 water/.test(t),/less than 10 kWh is stored. Machines slow down below 9 kWh/.test(t),f('how:What uses power').includes('Fuel cell Nothing'),f('rec:fuelcell').includes('Makes up to 12 kW'),l.filter(e=>/undefined|NaN/.test(e.h)&&/fuel cell/i.test(e.h)).map(e=>e.id)]`), [true, true, true, true, true, []]);

  // ---- built, piped and set the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    const look = async (x, y) => { await ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;gm.ptr=null`); await sleep(60); await press(await spot(x, y), finger); };
    const open = async id => { const [x, y] = await ev(`const r=W.obj('g${id}');return [r.x+r.w/2,r.y+r.h/2]`); await ev(`gm.wire=null;U.panel(null)`); await look(x, y); await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); };
    await farm(ROOMS, WALL, `gm.touchy=${finger};S.tech.gas=S.tech.electro=S.tech.fuelcell=1;S.les={};S.up.tank=0;${dev(10, 'wtank', 8, 14)}${dev(2, 'gtank', 70, 14, { gas: { h2: 90 } })}${dev(3, 'gtank', 90, 14, { gas: { o2: 60 } })}W.relayout();S.tankw={g10:2};S.bag={fuelcell:1,gpipe:2,pipe:1}`);
    await hit('#bbuild'); await hit('[data-place="fuelcell"]'); await shot(`c-ghost-${who}`);
    ok(`${who}: the ghost starts on a free spot inside`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, true]);
    await ev(`Object.assign(gm.NEW,{x:${X0 + 34},y:${Y0 + 12}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='fuelcell'))`);
    const c = await ev(`return S.objs.find(o=>o.k==='fuelcell').id`);
    ok(`${who}: it stands, needs no cable, is off and says what it needs`, await gas(`const q=o(${c});return [gm.LINK.has('g${c}'),W.plugs(q),!!q.on,C.cellMode(q),C.cellState(q)]`), [true, false, false, 'emergency', 'Needs a water pipe to a water tank']);
    await open(c); await hit('[data-x="gasWater"]'); await look(X0 + 15, Y0 + 20); await ev(`run(30,()=>S.pipes.length>0)`);
    for (const [p, q] of [['h2', 2], ['o2', 3]]) { await open(c); await hit(`[data-x="gasAdd:${p}"]`); const [x, y] = await gas(`return G.portAt('g${q}:io')`); await look(x + .5, y + .5); await ev(`run(30,()=>S.gasPipes.some(l=>l[1]==='g${q}:io'))`); }
    ok(`${who}: water and both gases are piped`, await ev(`return [S.pipes,S.gasPipes]`), [[[`g${c}`, 'g10']], [[`g${c}:h2`, 'g2:io'], [`g${c}:o2`, 'g3:io']]]);
    await open(c); for (const x of ['mode:keep', 'level:75']) await hit(`[data-x="gasSet:${x}"]`); await hit('[data-x="gasFlip"]'); await ev(`S.t=D.DAY+200;S.power=S.core=8;run(5)`); await sleep(100); await shot(`c-run-${who}`);
    ok(`${who}: the window sets it and shows what it does`, await gas(`const q=o(${c}),t=document.querySelector('#machine').innerText.replace(/\\s+/g,' '),b=[...document.querySelectorAll('#machine button')].filter(e=>e.offsetParent&&(e.offsetHeight<44));return [q.on,q.mode,q.level,/Making power 12 kW/.test(t),/fills the batteries to 15 kWh/.test(t),/Its gas is good for [\\d.]+ kWh/.test(t),/undefined|NaN/.test(t),b.filter(e=>/gasSet|gasFlip/.test(e.dataset.x)).length]`), [1, 'keep', 75, true, true, true, false, 0]);
    await ev(`U.panel(null);U.panel('power');U.hud()`); ok(`${who}: the power window counts it as coming in`, await ev(`const t=document.querySelector('#pinfo').innerText.replace(/\\s+/g,' ');return [/Coming in Fuel cell 1 running on hydrogen and oxygen/.test(t),/Solar panels/.test(t)]`), [true, false]); await shot(`c-power-${who}`);
    await ev(`U.panel(null);gm.panned=true;const r=W.item('g${c}');gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); const p = await spot(...await ev(`const r=W.item('g${c}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120);
    const menu = await text('#ctx'); await shot(`c-menu-${who}`); ok(`${who}: the menu shows its state and switches it`, [/^Fuel cell/.test(menu), /When it runs keeps 75%/.test(menu), /Gas for [\d.]+ kWh/.test(menu), /Switch off/.test(menu), /undefined|NaN/.test(menu)], [true, true, true, true, false]);
    await hit('#ctx [data-cmd="gasFlip"]'); await ev(`run(60,()=>!W.obj('g${c}').on)`); ok('Switch off works from the menu', await gas(`step();return [!!o(${c}).on,state.call&&C.cellState(o(${c})),gm.cellNow]`), [false, 'Switched off', 0]);
    ok('picking it up gives both kinds of pipe back and keeps the gas', await gas(`const a=[h2(),o2()];U.use('g${c}','take');return [S.pipes.length,S.gasPipes.length,S.bag.fuelcell,S.bag.pipe,S.bag.gpipe,a[0]===h2()&&a[1]===o2()]`), [0, 0, 1, 1, 2, true]);
    await ev(`U.hideCtx();S.les.fuelcell=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='fuel cell';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:les:fuelcell"]'); await shot(`c-guide-${who}`); const lesson = await text('#helppage');
    ok(`${who}: the lesson is written for this device`, [lesson.includes(finger ? 'Tap it, choose' : 'Click it, choose'), /undefined|NaN|[{}|]/.test(lesson)], [true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- amounts ----
  const NIGHT = `S.t=D.DAY+100;`;
  await plant({ load: 4 });
  ok('8 hydrogen and 4 oxygen become 2.6 kWh and 0.9 water', await gas(`${NIGHT}charge(40);const k=go(120),n=(100-h2())/8;return [r6(k/n),r6((100-o2())/n),r6(left()/n),k>1]`), [2.6, 4, .9, true]);
  ok('it makes what is needed and leaves the batteries as they are', await gas(`return [r6(S.power),r6(gm.cellNow-gm.useNow),r6(gm.net),state()]`), [40, 0, 0, 'Making power']);
  ok('at full batteries, with sun enough, it rests and uses nothing', await gas(`S.objs.find(q=>q.id===30).e=0;S.t=D.DAY/2;S.objs=S.objs.filter(q=>q.k!=='xfurnace');S.objs.push({id:50,k:'rtg',big:1,x:${X0 + 60},y:${Y0 + 76},w:20,h:16,e:0,dust:0});S.wires.push(['g30','g50']);W.relayout();charge(30);const a=[h2(),o2(),left()];go(60);return [a[0]===h2()&&a[1]===o2()&&a[2]===left(),state(),gm.cellNow]`), [true, 'Ready, enough power comes in', 0]);
  await plant({ cell: { mode: 'keep', level: 75 } });
  ok('never more than 12 kW', await gas(`${NIGHT}charge(20);const k=go(60);return r6(k)`), 12);
  await plant({ load: 6, cell: { mode: 'always' }, more: dev(11, 'fuelcell', 100, 12, { on: 1, mode: 'always' }), gasPipes: [...PIPES, ['g11:h2', 'g2:io'], ['g11:o2', 'g3:io']], pipes: [['g10', 'g1'], ['g10', 'g11']] });
  ok('two on the same tanks share the load and lose nothing', await gas(`${NIGHT}charge(40);const k=go(150),n=(100-h2())/8;return [r6(k-n*2.6),r6(left()-n*.9),r6(S.power),r6(gm.net)]`), [0, 0, 40, 0]);

  // ---- waiting, and why ----
  await plant({ load: 2, h: 8, o: 4 }); ok('to the last bit, and it says which gas is gone', await gas(`${NIGHT}charge(40);const k=go(120);return [r6(k),has(2),has(3),r6(left()),state(),C.cellBlocked(o(1))]`), [2.6, {}, {}, .9, 'The hydrogen inlet is empty', 'H']);
  await plant({ load: 2, water: 47.1 }); ok('when the water tank is full it stops, exactly, and says so', await gas(`${NIGHT}charge(40);const k=go(120);return [r6(k),r6(left()),r6(h2()),state(),C.cellBlocked(o(1))]`), [2.6, 48, 92, 'The water tank is full. It needs room for the water it makes', 'W']);
  ok('and goes on by itself when there is room', await gas(`A.addWater(['g10'],-10);step();return state()`), 'Making power');
  await plant({ load: 2, water: 47.9, more: dev(12, 'wrecycle', 100, 12, { pend: 40 }), pipes: [['g10', 'g1'], ['g10', 'g12']] });
  ok('on the last bit of room, next to a Water recycler, its sign and picture stand still', await gas(`${NIGHT}charge(40);go(20);const l=new Set();for(let i=0;i<400;i++){A.addWater(['g10'],-.002);step();l.add(state()+C.cellWorks(o(1))+C.cellBlocked(o(1)));}return [...l]`), ['Making powertrue']);
  const why = async (name, o, want) => { await plant({ load: 2, ...o }); ok(name, await gas(`${NIGHT}charge(40);const a=h2()+o2();go(5);return [state(),r6(a-h2()-o2()),gm.cellNow]`), [want, 0, 0]); };
  await why('no water pipe', { pipes: [] }, 'Needs a water pipe to a water tank');
  await why('no pipe at an inlet', { gasPipes: PIPES.slice(0, 1) }, 'Needs a gas pipe on the oxygen inlet');
  await why('both inlets on one tank', { gasPipes: [['g1:h2', 'g2:io'], ['g1:o2', 'g2:io']] }, 'Both inlets are one network. Give each gas its own tank');
  await why('the gases the wrong way round', { gasPipes: [['g1:h2', 'g3:io'], ['g1:o2', 'g2:io']] }, 'There is oxygen at the hydrogen inlet. Filter it out first');
  await plant({ load: 2, o: 30, more: dev(4, 'gvent', 100, 18, { keep: 25 }), gasPipes: [...PIPES, ['g3:io', 'g4:in']] });
  ok('it leaves the oxygen that a vent keeps for the air', await gas(`${NIGHT}charge(60);let low=99;for(let i=0;i<4000;i++){step();if(gm.cellNow>0)low=Math.min(low,o2());}return [r6(low)>=25&&low<25.01,state()]`), [true, 'The rest of the oxygen is kept for the air in your base']);
  await plant({ load: 2, more: dev(12, 'wrecycle', 100, 12), pipes: [['g10', 'g1'], ['g10', 'g12']] }); ok('a Water recycler gives nothing back for its water', await gas(`${NIGHT}charge(40);const k=go(100);return [o(12).pend??0,r6(left()-k/2.6*.9)]`), [0, 0]);

  // ---- a blackout ----
  for (const mode of ['always', 'night', 'emergency', 'keep']) {
    await plant({ load: 2, cell: { mode } });
    ok(`${mode}: starts with nothing stored and brings everything back`, await gas(`${NIGHT}charge(0);step();const a=[gm.cellNow>0,S.power>0];go(60);return [...a,gm.lampsOff,r6(gm.pace),S.power>5.99,r6(gm.net)>=0]`), [true, true, false, 1, true, true]);
  }
  ok('the airlock takes from what is kept, and that is filled up again', await gas(`o(1).mode='always';charge(6);S.power-=1;S.core-=.25;go(30);return S.power>5.99&&S.power<6.01`), true);
  await plant({ load: 4, h: 400, o: 200, more: [...Array(7)].map((_, i) => dev(60 + i, 'xfurnace', i < 4 ? 84 + i * 20 : i * 19 + 20, i < 4 ? 36 : 14, { inv: { iron: 1e6 }, out: {}, prog: 0 })).join('') }); ok('with more asked than it can make, machines slow down and nothing comes from nowhere', await gas(`${NIGHT}charge(12);let bad=0;for(let i=0;i<6000;i++){const p=S.power;step();if(Math.abs(S.power-p-(gm.cellNow-gm.useNow)*.05)>1e-9)bad++;}return [bad,S.power>6&&S.power<9,gm.pace>.5&&gm.pace<1,r6(gm.cellNow*60)]`), [0, true, true, 12]);

  // ---- no flicker, and the level of each mode ----
  const steady = (from, s, dt = .05) => gas(`${NIGHT}charge(${from});let flips=0,was=null,low=99,high=0;go(${s},${dt},()=>{});for(let i=0;i<${s}/${dt};i++){step(${dt});const on=gm.cellNow>1e-9;if(was!==null&&on!==was)flips++;was=on;low=Math.min(low,S.power);high=Math.max(high,S.power);}return {flips,low:r6(low),high:r6(high),on:was,pace:gm.pace}`);
  for (const dt of [1 / 60, .05, 1]) {
    await plant({ load: 3, cell: { mode: 'emergency' } }); ok(`emergency: holds 10 kWh without a flicker, in steps of ${dt.toFixed(3)}`, await steady(10.5, 60, dt), { flips: 0, low: 10, high: 10, on: true, pace: 1 });
    await plant({ load: 3, cell: { mode: 'keep', level: 25 } }); ok(`keep 25%: holds 20 of 80 kWh from above and below, in steps of ${dt.toFixed(3)}`, [await steady(20.5, 60, dt), await steady(15, 60, dt)], Array(2).fill({ flips: 0, low: 20, high: 20, on: true, pace: 1 }));
  }
  await plant({ load: 3, cell: { mode: 'emergency' } }); ok('emergency: with more stored it does nothing', await gas(`${NIGHT}charge(30);go(20);return [gm.cellNow,h2(),state()]`), [0, 100, 'Ready, waits until 10 kWh is stored']);
  await plant({ load: 3, cell: { mode: 'night' } }); ok('at night: rests by day, also below 10 kWh', await gas(`S.t=D.DAY/2;charge(9);go(5);const a=[gm.cellNow,state()];${NIGHT}step();return [...a,gm.cellNow>0]`), [0, 'Ready, waits for the night', true]);

  // ---- a whole day and night, live and away ----
  // big tanks so that nothing runs dry; what is stored follows what is made and used, less the 5% that the battery (60 of the 80 kWh) loses while charging
  const cycle = async (mode, dt, away) => {
    await plant({ load: mode === 'emergency' ? 4 : 2, suns: 2, cell: { mode } });
    return gas(`const B=G.GASDEV.gtank,was=B.cap;B.cap=1e5;try{o(2).gas={h2:5e4};o(3).gas={o2:5e4};W.relayout();S.t=10;charge(${mode === 'emergency' ? 14 : 30});gm.away=${away};let made=0,flips=0,on=null,low=99,bad=0,air=0,slow=0,t=0;
      for(let i=0;t<D.CYCLE-1e-9;i++){const dt=Math.min(${dt},D.CYCLE-t);S.tankw.g10=0;const p=S.power;S.air=S.bar=S.setbar=1;M.sim(dt);made+=gm.cellNow*dt;const n=gm.cellNow>1e-9;if(on!==null&&n!==on)flips++;on=n;low=Math.min(low,S.power);if(gm.pace<.999)slow+=dt;if(S.power<D.powerCap()-1e-9&&Math.abs(S.power-p-(gm.genNow-gm.useNow)*dt*(gm.genNow>gm.useNow?80/(20+60/.95):1))>1e-6)bad++;t+=dt;}
      return {made,power:S.power,h:(5e4-h2())/8*2.6,o:(5e4-o2())/4*2.6,flips,low,bad,slow}}finally{B.cap=was;gm.away=false;}`);
  };
  for (const mode of ['always', 'night', 'emergency', 'keep']) {
    const [live, slow, uneven, away] = [await cycle(mode, .1, false), await cycle(mode, 1, false), await cycle(mode, 'i%3?.031:.17', false), await cycle(mode, 1, true)];
    ok(`${mode}: gas and power add up over a day and a night`, [live, slow, uneven, away].map(r => [near(r.made, r.h, 1e-4), near(r.made, r.o, 1e-4), r.bad, r.slow]), Array(4).fill([true, true, 0, 0]));
    ok(`${mode}: the same in small, uneven and big steps`, [slow, uneven].every(r => near(r.made, live.made, .1) && near(r.power, live.power, .1)), true);
    ok(`${mode}: it did its part, live and away`, live.made > 2 && away.made > 2);
    ok(`${mode}: it switches a few times a day and no more`, [live, slow, uneven, away].every(r => r.flips <= 4), true);
    console.log(`     ${mode}: live ${live.made.toFixed(1)} kWh, away ${away.made.toFixed(1)}, lowest ${live.low.toFixed(1)}, ${live.flips} switches`);
  }

  // ---- round and round ----
  // What the gas is still good for and what is stored, together. Without another source it can only go down, in every step, for every setting of both machines
  const loop = [];
  for (const mode of ['always', 'night', 'emergency', 'keep']) for (const split of ['surplus', 'day', 'always']) for (const dt of [1 / 144, .05, 1]) {
    await plant({ h: 60, o: 30, water: 20, cell: { mode, level: 75 }, more: dev(5, 'electrolyser', 100, 12, { on: 1, mode: split, fill: 60, keep: 25 }), gasPipes: [...PIPES, ['g5:h2', 'g2:io'], ['g5:o2', 'g3:io']], pipes: [['g10', 'g1'], ['g10', 'g5']] });
    loop.push(await gas(`const worth=()=>S.power+Math.min(h2()/8,o2()/4)*2.6;gm.away=true;S.t=${split === 'day' ? 'D.DAY/2-150' : 'D.DAY+100'};charge(${mode === 'keep' ? 50 : 30});const from=worth(),wet=left()+h2()/8;let up=0,w=from,n=${dt < .01 ? 3000 : dt < 1 ? 4000 : 300};for(let i=0;i<n;i++){M.sim(${dt});const q=worth();if(q>w+1e-9)up++;w=q;}gm.away=false;return ['${mode} ${split} ${dt.toFixed(3)}',up,w<=from+1e-9,left()+h2()/8<=wet+1e-9,${dt < 1 || split === 'surplus' || split === 'day' && mode === 'night'}||w<from-1]`));
  }
  ok('electrolyser and fuel cell together always run down, for every setting and frame rate', loop.filter(l => l[1] || !l[2] || !l[3] || !l[4]), []); ok('all 36 were tried', loop.length, 36);
  await plant({ h: 60, o: 30, water: 30, load: 1, cell: { mode: 'keep', level: 75 }, more: dev(5, 'electrolyser', 100, 12, { on: 1, mode: 'always', keep: 25 }), gasPipes: [...PIPES, ['g5:h2', 'g2:io'], ['g5:o2', 'g3:io']], pipes: [['g10', 'g1'], ['g10', 'g5']] });
  ok('with a furnace on it the whole farm ends without power', await gas(`gm.away=true;${NIGHT}charge(60);const l=[];for(let i=0;i<4000;i++)M.sim(1);gm.away=false;return [S.power<6.1,gm.cellNow,Math.min(h2(),o2())<.01]`).then(r => [r[0], r[1], r[2]]), [true, 0, true]);
  await plant({ h: 0, o: 0, water: 30, suns: 3, cell: { mode: 'keep', level: 75 }, more: dev(5, 'electrolyser', 100, 12, { on: 1, fill: 60, keep: 25 }), gasPipes: [...PIPES, ['g5:h2', 'g2:io'], ['g5:o2', 'g3:io']], pipes: [['g10', 'g1'], ['g10', 'g5']] });
  ok('spare power first fills the batteries to what a fuel cell keeps', await gas(`S.t=D.DAY/2-60;charge(50);step();const a=[E.splitState(o(5)),gm.cellNow];go(60);return [...a,S.power>=59.9,E.splitState(o(5)),gm.cellNow]`), ['Waits: the batteries fill first', 0, true, 'Splitting water', 0]);

  // ---- the forecast ----
  const told = async (name, o, from, start = NIGHT) => {
    await plant(o); const r = await gas(`${start}charge(${from});step();const f=M.forecast();let off=null;for(let t=0;t<D.CYCLE&&off===null;t+=.1){step(.1);if(gm.pace<.99)off=t;}return [f.off,off]`);
    ok(`the forecast: ${name}`, r[0] === null ? r[1] === null : r[1] !== null && Math.abs(r[0] - r[1]) < 6); console.log(`     ${name}: forecast ${r[0]}, played ${r[1]?.toFixed(0) ?? null}`); return r;
  };
  await told('without gas', { load: 3, h: 0, o: 0 }, 20);
  for (const mode of ['always', 'night', 'emergency', 'keep']) await told(`${mode}, until the gas is gone`, { load: 3, h: 60, o: 30, cell: { mode } }, 25);
  await told('until the water tank is full', { load: 4, water: 45, cell: { mode: 'emergency' } }, 25);
  const round = on => ({ load: 4, suns: 3, h: 0, o: 0, water: 30, cell: { mode: 'emergency', on }, more: dev(5, 'electrolyser', 100, 12, { on: 1, keep: 25 }), gasPipes: [...PIPES, ['g5:h2', 'g2:io'], ['g5:o2', 'g3:io']], pipes: [['g10', 'g1'], ['g10', 'g5']] });
  const without = await told('gas made by day, with the fuel cell off', round(0), 70, 'S.t=D.DAY/2;'), withIt = await told('gas made by day and burned at night', round(1), 70, 'S.t=D.DAY/2;');
  ok('the gas of the day carries the night, and the forecast knows', [without[0] !== null, withIt[0] === null || withIt[0] > without[0] + 60], [true, true]);
  await plant({ load: 2 }); ok('and it changes nothing', await gas(`${NIGHT}charge(40);go(2);const a=JSON.stringify(S);M.forecast();return a===JSON.stringify(S)`));

  // ---- saving ----
  await plant({ load: 2, cell: { mode: 'keep', level: 75 } }); await gas(`${NIGHT}charge(30);go(20);`); const mine = `[o(1).on,o(1).mode,o(1).level,r6(h2()),r6(o2()),S.v]`, was = await gas(`return ${mine}`); await reload(); await ev(`gm.paused=true`);
  const back = await gas(`const q=${mine};step();return [q,gm.cellNow>0]`); ok('it is the same after saving and loading, in format 7', [back[0].map((v, i) => typeof v === 'number' && i > 2 && i < 5 ? near(v, was[i], 3) : v === was[i]), back[1], was[5]], [Array(6).fill(true), true, 7]);
  await plant(); ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S));Object.assign(s.objs[0],{mode:'toString',level:33,on:'yes',gas:{h2:5},w:3});const q=V.merge(s).objs.find(q=>q.id===1);return [q.mode??null,q.level??null,q.on,q.gas??null,q.w]`), [null, null, 1, null, 24]);
  for (const f of ['v219', 'v276']) ok(`a farm from ${f} opens with nothing changed`, await ev(`const d=${JSON.stringify(JSON.parse(readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8')))},s=V.merge(JSON.parse(JSON.stringify(d)));return [s.v,s.objs.length===d.objs.length,s.objs.some(o=>o.k==='fuelcell')]`), [7, true, false]);

  // ---- windows and pictures ----
  const tight = [];
  for (const [w, h, name] of [[1440, 900, 'wide'], [390, 844, 'tall'], [740, 360, 'low'], [320, 568, 'small']]) {
    await screen(w, h, w < 1000); await plant({ load: 2, h: 70, o: 40, water: 12, cell: { mode: 'keep' }, more: `gm.touchy=${w < 1000};S.bag={gpipe:2,pipe:1};` });
    tight.push(...await gas(`${NIGHT}charge(20);go(2);win(1);const m=document.querySelector('#machine'),r=m.getBoundingClientRect(),l=[];if(m.scrollWidth>m.clientWidth+1)l.push('${name} scrolls sideways');for(const b of m.querySelectorAll('button,.meter')){const q=b.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))l.push('${name} '+b.textContent);if(b.scrollWidth>b.clientWidth+1)l.push('${name} cut off '+b.textContent);if(/gasSet|gasFlip|gasWater|gasAdd|gasCut/.test(b.dataset.x)&&(q.height<43.9||q.width<43.9))l.push('${name} small '+b.textContent+' '+q.height);}return l;`));
    await shot(`c-window-${name}`);
  }
  ok('its window fits on every screen, with buttons of 44', tight, []);
  await screen(1440, 900, false); await zoom(3); await ev(`gm.touchy=false`);
  const rows = [[{ on: undefined }, {}], [{ mode: 'night' }, {}], [{}, {}], [{}, { h: 1 }], [{}, { w: 1 }]];
  await plant({ load: 2, more: rows.map(([c, s], i) => dev(100 + i, 'fuelcell', 4 + i * 30, 36, { on: 1, mode: 'always', ...c })).join('') + `S.objs=S.objs.filter(q=>q.k!=='xfurnace'&&q.id!==1);` + dev(110, 'wtank', 150, 8) + dev(111, 'gtank', 110, 10), pipes: [100, 101, 102, 103].map(i => ['g10', 'g' + i]).concat([['g110', 'g104']]), gasPipes: [100, 101, 102, 103, 104].flatMap(i => [[`g${i}:h2`, i === 103 ? 'g111:io' : 'g2:io'], [`g${i}:o2`, 'g3:io']]) });
  await gas(`S.t=D.DAY/2;S.tankw={g10:5,g110:48};charge(40);go(1);U.panel(null);gm.panned=true;gm.camX=${X0 + 84}-gm.VW/2;gm.camY=${Y0 + 30}-gm.VH/2;`); await sleep(200); await shot('c-states');
  ok('each state has its own sign', await gas(`return [100,101,102,103,104].map(i=>[!!o(i).on,C.cellWorks(o(i)),C.cellBlocked(o(i))])`), [[false, false, ''], [true, false, ''], [true, true, ''], [true, false, 'H'], [true, false, 'W']]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
