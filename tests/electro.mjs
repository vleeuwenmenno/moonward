// Electrolysis and stored oxygen, in headless Chromium: project, print, place, pipe and set by mouse and finger, amounts that never get lost, water that is kept for plants and air, spare power, full, blocked, shared and mixed outlets, letting hydrogen out, the oxygen vent before the generator, the forecast, time away, frame rates, saving, damaged saves, words, windows and pictures.
// node tests/electro.mjs [screenshot folder]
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
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], electrolyser: [24, 16], gvent: [12, 10], wtank: [14, 16], solar: [25, 16], bat: [16, 14] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
// The set-up of nearly every test: water tank 10, electrolyser 1, hydrogen in tank 2, oxygen in tank 3 and vent 4. Paused: only the test makes time pass
const PIPES = [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g3:io', 'g4:in']];
const things = ({ el = {}, h2, o2, vent = {} } = {}) => dev(10, 'wtank', 8, 14) + dev(1, 'electrolyser', 30, 12, { on: 1, mode: 'always', ...el }) + dev(2, 'gtank', 60, 14, h2 ? { gas: h2 } : {}) + dev(3, 'gtank', 78, 14, o2 ? { gas: o2 } : {}) + (vent ? dev(4, 'gvent', 96, 18, vent) : '');
const plant = (o = {}) => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=1;gm.paused=true;S.up.tank=0;S.les={};${things(o)}${o.more || ''}S.pipes=${JSON.stringify(o.pipes || [['g10', 'g1']])};S.gasPipes=${JSON.stringify(o.gas || PIPES.filter(l => o.vent !== null || !l[1].startsWith('g4')))};W.relayout();S.tankw={g10:${o.water ?? 12}};`);
// all: every unit there is. left(): the water. go(s, dt, p): time passes with p kWh stored all the time; go.kwh is what the electrolyser used
const KIT = `const G=await import('/js/gas.js'),E=await import('/js/electro.js'),A=await import('/js/water.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6),mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),
  all=()=>{const m={};for(const q of [...S.objs,...S.gasKept])for(const k in q.gas||{})m[k]=(m[k]||0)+q.gas[k];return mix(m);},left=()=>r6(A.waterIn(['g10'])),state=()=>E.splitState(o(1)),
  calm=(p=20)=>{S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=(gm.draws.electrolyser||0)*dt;}return r6(kwh);};`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project, recipes and words ----
  ok('Tier 2, after Gas engineering, 6 field and 6 tech packs', await ev(`const t=D.TECH.electro;return [t[0],t[1],t[3],D.costOf('electro'),t[5]]`), ['Industry', 2, ['gas'], { sci1: 6, sci2: 6 }, 'Electrolysis']);
  ok('every table knows both machines, and they wait for the project', await ev(`return ['electrolyser','gvent'].filter(k=>!(D.ITEMN[k]&&D.INFO[k]&&D.SPR[k]?.length===8&&D.SPR[k].every(l=>l.length===8)&&D.STK[k]&&D.RGRP.find(g=>g[0]==='Gas')[1].includes(k)&&D.gatesOf(k).join()==='electro'&&!D.known(k)&&D.SIZE[k]&&D.PART[k]&&D.canPlace(k)))`), []);
  ok('they are made of early materials only', await ev(`return [...new Set(D.RECIPES.filter(r=>['electrolyser','gvent'].includes(r[0])).flatMap(r=>Object.keys(r[3][0])))].sort()`), ['copperbar', 'ironbar', 'wafer']);
  ok('no mission asks for it, and Gas mixing and Fuel cells come after it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('electro')),D.RECIPES.filter(r=>r[3].some(c=>c.electrolyser||c.gvent)).length,G.MI.filter(m=>/electro/i.test(m.map(String).join())).length]`), [['gasmix', 'fuelcell'], 0, 0]);
  ok('the topic, recipes and power list give the numbers of the game', await gas(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' '),t=f('how:Electrolysis and stored oxygen');return [t.includes(E.SPLIT.h2+' units of hydrogen and '+E.SPLIT.o2+' of oxygen'),t.replace(/\\s+/g,' ').includes('8 kW , 1 water in 30 min'),t.includes('Keep your oxygen generator'),f('how:What uses power').replace(/\\s+/g,' ').includes('Up to 8 kW , only while it splits water'),f('rec:electrolyser').includes('Uses 8 kW at full speed'),f('rec:gvent').includes('Uses no power'),l.some(e=>/undefined|NaN/.test(e.h)&&/electroly/i.test(e.h)),l.some(e=>/makes gas yet/.test(e.h))]`), [true, true, true, true, true, true, false, false]);

  // ---- placed, piped and set the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop', T = `gm.touchy=${finger};`;
    await farm(ROOMS, WALL, `${T}S.res=null;S.les={};S.tech.gas=1;S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];W.applyPos();W.relayout();S.bag={sci1:6,sci2:6};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech')`);
    await ev(`gm.tsel='electro';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="electro"]').click()`); await sleep(80); await shot(`e-tree-${who}`); await hit('#techinfo .go');
    ok(`${who}: the project is studied`, await ev(`const a=S.res?.id;for(let i=0;i<120*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [a,S.tech.electro,D.known('electrolyser'),D.known('gvent'),S.les.electro]`), ['electro', 1, true, true, 2]);
    await farm(ROOMS, WALL, `${T}S.tech.gas=S.tech.electro=1;S.up.tank=0;${dev(10, 'wtank', 8, 14)}${dev(2, 'gtank', 60, 14)}${dev(3, 'gtank', 78, 14)}W.relayout();S.tankw={g10:12};S.bag={electrolyser:1,gvent:1,gpipe:3,pipe:2}`);
    for (const [k, x, y] of [['electrolyser', 30, 12], ['gvent', 96, 18]]) {
      await hit('#bbuild'); await hit(`[data-place="${k}"]`);
      ok(`${who}: the ghost of ${k} starts on a free spot inside`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, true]);
      await ev(`Object.assign(gm.NEW,{x:${X0 + x},y:${Y0 + y}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='${k}'))`);
    }
    const ids = await ev(`return Object.fromEntries(S.objs.map(o=>[o.k,o.id]))`), E1 = ids.electrolyser, V1 = ids.gvent;
    ok(`${who}: both stand, need no cable, and the electrolyser is off`, await gas(`return [${E1},${V1}].map(i=>[gm.LINK.has('g'+i),W.plugs(o(i)),!!o(i).on]).concat([[E.splitState(o(${E1})),E.ventState(o(${V1}))]])`), [[true, false, false], [true, false, false], ['Needs a water pipe to a water tank', 'Needs a gas pipe to an oxygen tank']]);
    const look = async (x, y) => { await ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;gm.ptr=null`); await sleep(60); await press(await spot(x, y), finger); };
    const open = async id => { const [x, y] = await ev(`const r=W.obj('g${id}');return [r.x+r.w/2,r.y+r.h/2]`); await ev(`gm.wire=null;U.panel(null)`); await look(x, y); await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); };
    const port = async id => { const [x, y] = await ev(`const G=await import('/js/gas.js');return G.portAt('${id}')`); await look(x + 1, y + 1); };
    await open(E1); await shot(`e-new-${who}`); await hit('[data-x="gasWater"]');
    ok(`${who}: Connect at Water takes a water pipe in hand`, await ev(`return [gm.wire,document.querySelector('#goal').textContent]`), [{ a: 'g' + E1, pipe: 1 }, 'Now ' + (finger ? 'tap' : 'click') + ' what the pipe should go to.']);
    await look(X0 + 15, Y0 + 20); await ev(`run(30,()=>S.pipes.length>0)`); ok(`${who}: and joins the water tank`, await ev(`return [S.pipes,S.bag.pipe]`), [[['g' + E1, 'g10']], 1]);
    for (const [p, q] of [['h2', 2], ['o2', 3]]) { await open(E1); await hit(`[data-x="gasAdd:${p}"]`); await port(`g${q}:io`); await ev(`run(30,()=>S.gasPipes.some(l=>l[1]==='g${q}:io'))`); }
    await open(V1); await hit('[data-x="gasAdd:in"]'); await port('g3:io'); await ev(`run(30,()=>S.gasPipes.length>2)`);
    ok(`${who}: every outlet has its own tank and the vent its oxygen`, await ev(`return [S.gasPipes,S.bag.gpipe||0]`), [[[`g${E1}:h2`, 'g2:io'], [`g${E1}:o2`, 'g3:io'], [`g${V1}:in`, 'g3:io']], 0]);
    await open(E1); await hit('[data-x="gasFlip"]'); for (const v of ['keep:75', 'fill:80', 'let:1', 'mode:always']) await hit(`[data-x="gasSet:${v}"]`);
    ok(`${who}: the window switches and sets it`, await gas(`const q=o(${E1});return [q.on,q.keep,q.fill,q.let,q.mode,document.querySelectorAll('#machine [aria-pressed="true"]').length,!!document.querySelector('[data-x="gasSet:fill:80"]')]`), [1, 75, 80, 1, 'always', 4, false]);
    ok(`${who}: and it runs`, await gas(`go(30);U.hud();const t=document.querySelector('#machine').innerText.replace(/\\s+/g,' ');return [Math.round(has(2).h2),Math.round(left()),/Splitting water 8 kW/.test(t),/Hydrogen 16 units\\/h 8% full 8 of 100 units\\./.test(t),/1[01][.\\d]*\\/12, and it leaves 9/.test(t),/undefined|NaN/.test(t)]`), [8, 11, true, true, true, false]);
    await shot(`e-run-${who}`); await hit('[data-x="gasSet:let:0"]'); ok('Stop takes the release back', await gas(`return o(${E1}).let??null`), null);
    await open(V1); await hit('[data-x="gasSet:keep:50"]'); ok(`${who}: the vent keeps what you choose and has no switch`, await gas(`const t=document.querySelector('#machine').innerText.replace(/\\s+/g,' ');return [o(${V1}).keep,!!document.querySelector('#machine [data-x="gasFlip"]'),/Oxygen in store/.test(t),/50 units now/.test(t)]`), [50, false, true, true]); await shot(`e-vent-${who}`);
    // its menu
    await ev(`U.panel(null);gm.panned=true;const r=W.item('g${E1}');gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); const p = await spot(...await ev(`const r=W.item('g${E1}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120);
    const menu = await text('#ctx'); await shot(`e-menu-${who}`); ok(`${who}: the menu shows its state and switches it`, [/^Electrolyser Splitting water/.test(menu), /When it runs always/.test(menu), /Hydrogen \d+% full, hydrogen/.test(menu), /Water 1[01][.\d]*\/12/.test(menu), /Switch off/.test(menu), /Unpipe gas Unpipe water|Unpipe water Unpipe gas/.test(menu)], [true, true, true, true, true, true]);
    await hit('#ctx [data-cmd="gasFlip"]'); await ev(`run(60,()=>!W.obj('g${E1}').on)`); ok('Switch off works from the menu', await gas(`return [!!o(${E1}).on,E.splitState(o(${E1}))]`), [false, 'Switched off']);
    ok('picking it up gives both kinds of pipe back', await gas(`const m=all();U.use('g${E1}','take');return [S.pipes.length,S.gasPipes.length,S.bag.electrolyser,S.bag.pipe,S.bag.gpipe,JSON.stringify(m)===JSON.stringify(all())]`), [0, 1, 1, 2, 2, true]);
    await ev(`U.hideCtx();S.les.electro=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='electrolyser';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:les:electro"]'); await shot(`e-guide-${who}`); const lesson = await text('#helppage');
    ok(`${who}: the lesson is written for this device`, [lesson.includes(finger ? 'Tap it and switch it on' : 'Click it and switch it on'), /Keep the generator/.test(lesson), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- amounts ----
  await plant({ vent: null });
  ok('1 water and 4 kWh become 8 hydrogen and 4 oxygen', await gas(`const k=go(60);return [k,left(),has(2),has(3)]`), [8, 10, { h2: 16 }, { o2: 8 }]);
  ok('it stops at the water it leaves, exactly, and says why', await gas(`go(400);return [left(),all(),state(),go(10)]`), [6, { h2: 48, o2: 24 }, 'Leaves the last water for plants and air', 0]);
  ok('plants, the generator and the melter are not held back by it', await gas(`A.addWater(['g10'],-5);go(20);const a=left();A.addWater(['g10'],2);go(20);return [a,left(),state()]`), [1, 3, 'Leaves the last water for plants and air']);
  for (const keep of [25, 75]) { await plant({ vent: null, el: { keep } }); ok(`it can leave ${keep}%`, await gas(`go(400);return left()`), 12 * keep / 100); }
  await plant({ vent: null, more: dev(11, 'wtank', 114, 14), pipes: [['g10', 'g1'], ['g10', 'g11']] });
  ok('joined water tanks count as one, also for what it leaves', await gas(`S.tankw={g10:12,g11:12};go(500);return r6(A.waterIn(['g10','g11']))`), 12);
  await plant({ vent: null, h2: { h2: 96 } });
  ok('a full hydrogen tank stops both, and nothing is lost', await gas(`go(60);return [left(),has(2),has(3),state(),E.splitBlocked(o(1)),go(10)]`), [11.5, { h2: 100 }, { o2: 2 }, 'The hydrogen tank is full', 'H', 0]);
  await gas(`U.panel(null);gm.xmId=1;U.panel('machine');U.hud()`); await shot('e-full'); await ev(`U.panel(null)`);
  ok('letting hydrogen out goes on with oxygen and counts what is lost', await gas(`o(1).let=1;go(60);return [left(),has(2),has(3),r6(o(1).gone),state()]`), [9.5, { h2: 100 }, { o2: 10 }, 16, 'Splitting water']);
  await plant({ vent: null, o2: { o2: 98 }, el: { let: 1 } });
  ok('a full oxygen tank stops it, also when hydrogen may go', await gas(`go(60);return [left(),has(2),has(3),state(),E.splitBlocked(o(1)),o(1).gone??0]`), [11.5, { h2: 4 }, { o2: 100 }, 'The oxygen tank is full', 'O', 0]);
  await plant({ vent: null, gas: [['g1:o2', 'g3:io']] });
  ok('an outlet without a tank waits, unless hydrogen may go', await gas(`go(5);const a=[state(),left()];o(1).let=1;go(30);return [...a,left(),r6(o(1).gone),has(3)]`), ['Hydrogen outlet needs a gas tank', 12, 11, 8, { o2: 4 }]);
  await plant({ vent: null, gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g2:io', 'g3:io']] });
  ok('outlets that share pipes make nothing, also with release on', await gas(`go(10);o(1).let=1;go(10);return [state(),left(),all()]`), ['Hydrogen and oxygen would meet in the same pipes', 12, {}]);
  await plant({ vent: null, h2: { co2: 20 } }); ok('a tank with another gas is left alone', await gas(`go(10);return [state(),left(),all()]`), ['The tanks for hydrogen hold carbon dioxide', 12, { co2: 20 }]);
  await plant({ vent: null, pipes: [] }); ok('without a water pipe it waits', await gas(`go(10);return [state(),all()]`), ['Needs a water pipe to a water tank', {}]);
  await plant({ vent: null, more: dev(5, 'gvalve', 114, 20), gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g2:io', 'g5:a'], ['g5:b', 'g3:io']] });
  ok('a valve between the outlets warns before there is any gas, and opening it stops the machine', await gas(`const a=[state(),G.turnMix(o(5))?.text];G.setGas(o(5),1);go(5);const b=[state(),all()];G.setGas(o(5),0);go(30);return [...a,...b,all()]`), ['Starting', 'hydrogen with oxygen', 'Hydrogen and oxygen would meet in the same pipes', {}, { h2: 8, o2: 4 }]);
  await plant({ vent: null, gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io']], more: 'S.bag={gpipe:1};' });
  ok('a pipe from one outlet to the other asks for a second press', await gas(`gm.wire={a:'g2:io',gas:1};document.querySelectorAll('.float').forEach(e=>e.remove());I.act(...G.portAt('g3:io'));const a=[M.P.queue.length,[...document.querySelectorAll('.float')].some(e=>/^Mixes hydrogen with oxygen/.test(e.textContent))];gm.wire=null;return a`), [0, true]);
  // ---- what the mixing check knows about its outlets, before there is any gas and while it is still off ----
  const OFF = { vent: null, el: { on: undefined } };
  await plant({ ...OFF, gas: [['g1:h2', 'g2:io']], o2: { o2: 20 } });
  ok('an outlet on a tank with another gas asks, on its own gas or an empty tank it does not', await gas(`const t=(a,b)=>G.joinMix(a,b)?.text??null,l=[t('g1:h2','g3:io'),t('g1:o2','g3:io'),t('g1:o2','g2:io'),t('g1:h2','g1:o2')];delete o(3).gas;return [...l,t('g1:o2','g3:io'),all()]`), ['hydrogen with oxygen', null, 'hydrogen with oxygen', 'hydrogen with oxygen', null, {}]);
  await plant({ ...OFF, more: dev(5, 'gpump', 114, 18), gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g2:io', 'g5:in'], ['g5:out', 'g3:io']] });
  ok('a pump from the one side to the other opens its window with the warning and stays off', await gas(`const F=await import('/js/gas-ui.js');F.flipGas(o(5));U.hud();const a=[!!o(5).on,gm.xmId,document.querySelector('#machine .gasnote')?.textContent.includes('mixes hydrogen with oxygen')];F.gasCmd('gasFlip');return [...a,!!o(5).on]`), [false, 5, true, true]); await ev(`U.panel(null)`);
  await plant({ ...OFF, more: dev(5, 'gpump', 114, 18, { on: 1 }) + dev(6, 'gtank', 96, 14) + 'S.bag={gpipe:1};', gas: [['g1:o2', 'g3:io'], ['g6:io', 'g5:in'], ['g5:out', 'g3:io']] });
  ok('an outlet on an empty tank asks when a running pump brings its gas to the other one', await gas(`const m=G.joinMix('g1:h2','g6:io');return [m?.text,[...m?.ok||[]],G.joinMix('g1:h2','g2:io')]`), ['hydrogen with oxygen', [[3, ['h2', 'o2']], ['g1:o2', ['h2', 'o2']]], null]);
  ok('and the pipe is only laid by who agreed to that', await gas(`const m=G.joinMix('g1:h2','g6:io'),lay=ok=>{M.P.cur=null;M.P.queue=[{k:'gpipe',a:'g1:h2',b:'g6:io',ok}];gm.paused=false;run(30,()=>!M.P.queue.length&&!M.P.cur);gm.paused=true;return S.gasPipes.length;};return [lay(undefined),lay(m.ok)]`), [3, 4]);
  await plant({ ...OFF, more: dev(5, 'gpump', 114, 18) + dev(6, 'gtank', 134, 14), gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g2:io', 'g5:in'], ['g5:out', 'g6:io']] });
  ok('pumping hydrogen on to an empty tank asks nothing', await gas(`return G.turnMix(o(5))`), null);
  const two = dev(5, 'electrolyser', 120, 14, { on: 1, mode: 'always' });
  await plant({ vent: null, more: two, pipes: [['g10', 'g1'], ['g10', 'g5']], gas: [['g1:h2', 'g2:io'], ['g1:o2', 'g3:io'], ['g5:h2', 'g2:io'], ['g5:o2', 'g3:io']] });
  ok('two on the same tanks share them and go over no edge', await gas(`const k=go(400,1);return [k,left(),all(),!G.sameNet('g1:h2','g1:o2')]`), [24, 6, { h2: 48, o2: 24 }, true]);

  // ---- the same at every frame rate and in big steps ----
  const rates = []; for (const dt of ['1/60', '1/144', 'i%3?.011:.043', '1']) { await plant({ vent: null, h2: { h2: 70 } }); rates.push(await gas(`let t=0,k=0;for(let i=0;t<90;i++){const dt=Math.min(${dt},90-t);calm();M.sim(dt);k+=(gm.draws.electrolyser||0)*dt;t+=dt;}return {k,w:left(),...all()}`)); }
  ok('60 and 144 pictures a second, uneven ones and steps of a second end the same', rates.every(r => near(r, { k: 12, w: 9, h2: 94, o2: 12 }, 1e-4)), true); if (!rates.every(r => near(r, { k: 12, w: 9, h2: 94, o2: 12 }, 1e-4))) console.log(JSON.stringify(rates));
  await plant({ vent: null }); ok('on low power it is slower and costs as much for the same gas', await gas(`let k=0;for(let i=0;i<1200;i++){S.t=60;S.power=S.core=9.5;gm.cut=false;gm.pace=1;M.sim(.05);k+=(gm.draws.electrolyser||0)*.05;}return [r6(k/(12-left())),left()<12]`), [4, true]);
  await plant({ vent: null }); ok('without power it makes nothing', await gas(`const k=go(20,.05,0);calm(0);return [k,left(),state()]`), [0, 12, 'No power']);

  // ---- when it runs ----
  const sunny = (el, extra = '', n = 3) => plant({ vent: null, water: 48, el, more: [...Array(n)].map((_, i) => dev(20 + i, 'solar', 8 + i * 30, 76)).join('') + dev(30, 'bat', 120, 76) + `S.up.tank=2;S.wires=[['base','g20'],['base','g30']${n > 1 ? ",['g20','g21']" : ''}${n > 2 ? ",['g21','g22']" : ''}];${extra}` });
  // a whole day with real power. Every second: what is stored, what the machine used
  const day = (from = 30) => gas(`S.t=${from};gm.cut=false;gm.lampsOff=false;gm.pace=1;S.core=10;S.power=10;o(30).e=0;S.air=S.bar=S.setbar=1;const cap=D.powerCap(),l=[];let k=0,flips=0,was=null,low=99;for(let i=0;i<D.CYCLE*20;i++){S.air=S.bar=1;gm.genOn=false;for(const g of [2,3])delete o(g).gas;S.tankw.g10=48;M.sim(.05);const u=gm.draws.electrolyser||0;k+=u*.05;const on=u>1e-9;if(was!==null&&on!==was)flips++;was=on;low=Math.min(low,S.power);if(i%20===19)l.push(+S.power.toFixed(5));}return {cap,l,k,flips,low}`);
  await sunny({ on: undefined }); const off = await day(); await sunny({ mode: undefined }); const spare = await day();
  ok('on spare power the batteries stand every second as if it was not there', [off.k, spare.k > 1, off.l.every((v, i) => Math.abs(v - spare.l[i]) < 1e-3)], [0, true, true]);
  ok('it does not flicker at dawn, dusk or a full battery', spare.flips <= 4, true); console.log(`     spare power: ${spare.k.toFixed(1)} kWh a day with 3 panels, ${spare.flips} switches, battery ${spare.cap} kWh`);
  await sunny({ mode: undefined, fill: 60 }); const sixty = await day();
  ok('with 60% it starts sooner and never takes the battery below that', [sixty.k >= spare.k, sixty.l.every((v, i) => v >= Math.min(off.l[i], off.cap * .6) - 1e-3)], [true, true]);
  ok('60% does not flicker either', sixty.flips <= 4, true);
  await sunny({ mode: undefined }, '', 1); ok('without anything left over it says so', await gas(`S.t=D.DAY+40;S.core=S.power=20;o(30).e=0;M.sim(.05);const a=state();S.t=60;S.core=S.power=5;o(30).e=0;M.sim(.05);return [a,state(),left()]`), ['Waits for spare power', 'Waits: the batteries fill first', 48]);
  await sunny({ mode: 'day' }); const byDay = await day(); await sunny({ mode: 'always' }); const always = await day();
  ok('by day it uses more, always the most, and neither empties the battery', [byDay.k > spare.k, always.k >= byDay.k, byDay.low >= 8, always.flips <= 40], [true, true, true, true]); console.log(`     by day ${byDay.k.toFixed(1)} kWh, always ${always.k.toFixed(1)} kWh, lowest ${byDay.low.toFixed(1)} and ${always.low.toFixed(1)}, ${always.flips} switches`);
  await plant({ vent: null }); ok('below 9 kWh it stops and goes on from 13', await gas(`const a=[];for(const p of [15,10,8.9,10,12.9,13.1,10]){go(.1,.05,p);a.push(state()==='Splitting water');}return a`), [true, true, false, false, false, true, true]);
  await plant({ vent: null, el: { mode: 'day' } }); ok('by day it waits for the sun', await gas(`go(1);const a=state();S.t=D.DAY+200;S.power=S.core=20;M.sim(.05);return [a,state()]`), ['Splitting water', 'Waits for daylight']);

  // ---- the oxygen vent ----
  const GEN = `delete S.off.o2gen;S.pos.o2gen=[${X0 + 136},${Y0 + 14}];W.applyPos();`, withGen = (o = {}) => plant({ ...o, el: { on: undefined }, more: GEN + (o.more || ''), pipes: [['g10', 'g1'], ['g10', 'o2gen']] });
  const breathe = (s, dt = .05, pw = 20) => `let gen=0,kwh=0;for(let i=0;i<${s}/${dt};i++){S.t=60;S.power=S.core=${pw};gm.cut=${pw === 0};M.sim(${dt});gen+=gm.genOn?1:0;kwh+=(gm.draws.o2||0)*${dt};}`;
  await withGen({ o2: { o2: 60 } });
  ok('it holds the pressure from the store, the generator rests and uses no water', await gas(`calm();${breathe(300)}return [r6(S.bar),gen,left(),+has(3).o2.toFixed(2),E.ventState(o(4))]`), [1, 0, 12, 56.4, 'Holding the pressure']);
  await withGen({ o2: { o2: 60 } });
  ok('it fills an empty base, unit for bar and room, and every room gets air', await gas(`calm();S.bar=S.air=0;let leak=0;for(let i=0;i<60;i++){S.t=60;S.power=S.core=20;const b=S.bar,n=has(3).o2;M.sim(.05);leak+=b+(n-has(3).o2)/3-S.bar;}return [r6(S.bar+leak),r6((60-has(3).o2)/3),r6(S.air),gm.genOn]`).then(r => [near(r[0], r[1], 1e-4), r[2] >= .99, r[3]]), [true, true, false]);
  await withGen({ o2: { o2: .5 } });
  ok('when the store is empty the generator takes over by itself, and air stays good', await gas(`calm();let low=9;for(let i=0;i<6000;i++){S.t=60;S.power=S.core=20;M.sim(.05);low=Math.min(low,S.bar);}return [low>.94,left()<12,has(3),E.ventState(o(4))]`), [true, true, {}, 'No oxygen left, the generator takes over']);
  await withGen({ o2: { o2: 60 } }); ok('a blackout does not stop it', await gas(`calm(0);${breathe(120, .05, 0)}return [r6(S.bar),gen,has(3).o2<60]`), [1, 0, true]);
  await withGen({ o2: { o2: 60, h2: 20 } }); ok('mixed gas never goes into the base', await gas(`calm();${breathe(200)}return [has(3),gen>0,E.ventState(o(4))]`), [{ h2: 20, o2: 60 }, true, 'Waits for pure oxygen: there is oxygen and hydrogen']);
  await withGen({ o2: { h2: 60 } }); ok('hydrogen alone neither', await gas(`calm();${breathe(50)}return has(3)`), { h2: 60 });
  await withGen({ o2: { o2: 60 }, gas: [['g3:io', 'g5:a'], ['g5:b', 'g4:in']], more: dev(5, 'gvalve', 114, 34) });
  ok('a closed valve keeps the store shut', await gas(`calm();${breathe(20)}const a=[has(3),E.ventState(o(4))];G.setGas(o(5),1);${breathe(20).replace('let gen=0,kwh=0', 'gen=kwh=0')}return [...a,has(3).o2<60]`), [{ o2: 60 }, 'No gas tank on its pipe', true]);
  await plant({ o2: { o2: 60 }, el: { on: undefined } }); ok('it needs neither an electrolyser nor a generator', await gas(`S.objs=S.objs.filter(q=>q.id!==1);S.pipes=[];S.gasPipes=S.gasPipes.filter(l=>!l.some(p=>p.startsWith('g1:')));W.relayout();calm();${breathe(60)}return [r6(S.bar),+has(3).o2.toFixed(2)]`), [1, 59.28]);
  const drain = (k = {}) => plant({ o2: { o2: 90 }, vent: k, el: { on: undefined }, more: dev(5, 'gpump', 114, 34, { on: 1 }) + dev(6, 'gtank', 136, 14), gas: [['g3:io', 'g4:in'], ['g3:io', 'g5:in'], ['g5:out', 'g6:io']] });
  await drain(); ok('a pump leaves the part that is kept for the air, and says so', await gas(`go(60);const h=has(3).o2;return [h>24&&h<=25,G.pumpState(o(5)),r6(h+has(6).o2)>89]`), [true, 'The rest is kept for the air in your base', true]);
  await drain({ keep: 75 }); ok('75% as well', await gas(`go(60);const h=has(3).o2;return h>74&&h<=75`), true);
  ok('other machines neither, only the vent', await gas(`const h=has(3).o2;return [r6(G.takeOnly('g3:io','o2',50)),mix(G.takeGas('g3:io',50)),r6(G.takeOnly('g3:io','o2',1,true))]`), [0, {}, 1]);
  await plant({ o2: { o2: 60 } }); ok('its window and the air window say how long it lasts', await gas(`go(1);U.panel('atmo');U.hud();const a=document.querySelector('#atmo').innerText.replace(/\\s+/g,' ');U.panel(null);return [/Stored oxygen holds the pressure/.test(a),/Stored oxygen Goes first, the generator after it \\d+ (day|h)/.test(a)]`), [true, true]);
  // split again into the air: what goes round costs more than the generator
  ok('water through the electrolyser gives less air for more power than the generator', await gas(`return [E.SPLIT.o2<.24*20,E.SPLIT.kw/60/E.SPLIT.water>D.O2KW/60*20]`), [true, true]);

  // plants, the melter and the generator all at the same tank: what is left is theirs, and the electrolyser takes only what is above its part
  await plant({ vent: null, water: 12, more: GEN + `delete S.off.melt;S.pos.melt=[${X0 + 60},${Y0 + 34}];S.up.drip=1;S.ice=2;S.bar=S.air=.3;` + `S.objs.push({id:40,k:'slim',big:0,x:${X0 + 128},y:${Y0 + 40},w:24,h:8,e:0,dust:0,plot:{c:'lettuce',g:.1,m:.2,l:1,d:1}});S.nid=41;W.applyPos();`, pipes: [['g10', 'g1'], ['g10', 'o2gen'], ['g10', 'melt']] });
  const shared = await gas(`let bad=0,min=12,made=0,air=0,ice=S.ice,drank=0,m=o(40).plot.m;for(let i=0;i<20*300;i++){S.t=60;S.power=S.core=20;gm.cut=false;const b=left();const h=has(2).h2||0;M.sim(.05);const n=(has(2).h2||0)-h;if(n>1e-6&&b<6-1e-6&&S.ice===ice)bad++;ice=S.ice;made+=n;min=Math.min(min,left());if(gm.genOn)air++;if(o(40).plot.m>m+.1)drank++;m=o(40).plot.m;}return [bad,min<6,made>8,air>0,drank>0,S.ice,S.bar>.9]`);
  ok('plants, melter and generator at the same tank: it only takes what is above its part, and they go on below it', shared, [0, true, true, true, true, 0, true]);

  // ---- the forecast ----
  // in a night this long the base itself empties the battery; on spare power the electrolyser must not make that come sooner
  const said = [];
  for (const [name, el] of [['without', { on: undefined }], ['always', { mode: 'always' }], ['by day', { mode: 'day' }], ['spare power', { mode: undefined }]]) {
    await plant({ vent: null, el, water: 48, more: dev(30, 'bat', 120, 76) + `S.up.tank=2;S.wires=[['base','g30']];` });
    const r = await gas(`S.t=30;S.core=20;o(30).e=0;S.power=20;gm.cut=false;M.sim(.05);const f=M.forecast();let off=null;for(let t=0;t<D.CYCLE&&off===null;t+=.05){S.air=S.bar=1;M.sim(.05);if(gm.pace<.99)off=t;}return [f.off,off]`);
    ok(`the forecast knows it: ${name}`, r[0] !== null && Math.abs(r[0] - r[1]) < 20); said.push(r[0]); console.log(`     ${name}: forecast ${r[0]}, played ${r[1] === null ? null : r[1].toFixed(0)}`);
  }
  ok('and on spare power it is as long as without the machine', said[3], said[0]);
  const dusk = async o2 => { await withGen({ o2 }); return gas(`S.t=D.DAY+40;S.core=S.power=12;gm.cut=false;M.sim(.05);return M.forecast().off`); }, bare = await dusk(), full = await dusk({ o2: 100 });
  ok('stored oxygen saves the power of the generator, also in the forecast', bare !== null && (full === null || full > bare + 30), true); console.log(`     from 12 kWh at night: ${bare} s without, ${full} s with 100 oxygen`);
  await plant({ vent: null }); ok('the forecast changes nothing', await gas(`go(2);const a=JSON.stringify(S);M.forecast();return a===JSON.stringify(S)`), true);

  // ---- away ----
  const trip = async how => { await sunny({ mode: undefined, let: 1 }); return gas(`S.t=30;S.core=S.power=10;S.air=S.bar=1;gm.cut=false;${how}return {w:left(),p:r6(S.power),gone:r6(o(1).gone||0),...all()}`); };
  const away = await trip(`M.catchUp(8*3600);`), slow = await trip(`gm.away=true;for(let i=0;i<8*3600;i++)M.sim(1);gm.away=false;`);
  ok('eight hours away are eight hours of steps of a second', near(away, slow, .05), true); if (!near(away, slow, .05)) console.log(JSON.stringify([away, slow]));
  ok('nothing is lost on the way: water, both gases and what was let out', near({ h: away.h2 + away.gone, o: away.o2 }, { h: (48 - away.w) * 8, o: (48 - away.w) * 4 }, 1e-3), true); console.log(`     8 hours: ${(48 - away.w).toFixed(1)} water, ${away.h2} hydrogen, ${away.o2} oxygen, ${away.gone} let out`);
  await plant({ o2: { o2: 60 }, el: { on: undefined } }); ok('stored oxygen waits while you are away, like the air', await gas(`calm();M.catchUp(8*3600);return [has(3),S.bar]`), [{ o2: 60 }, 1]);
  await plant({ water: 3, h2: { h2: 30 } }); ok('away it leaves the same water', await gas(`calm();M.catchUp(3600);return [left(),has(2)]`), [3, { h2: 30 }]);

  // ---- saving ----
  await plant({ el: { mode: 'day', fill: 80, keep: 75, let: 1, gone: 7.5 }, o2: { o2: 20.5 }, h2: { h2: 9 }, vent: { keep: 50 }, more: 'gm.paused=false;' }); await ev(`gm.paused=true`);
  const keepS = `const q=o(1),v=o(4);return [q.on,q.mode,q.fill,q.keep,q.let,q.gone,v.keep,has(2),has(3),S.pipes,S.gasPipes,left()]`, before = await gas(keepS); await ev(`gm.paused=true`); await reload(); await ev(`gm.paused=true`);
  const after = await gas(keepS); ok('saving and opening again keeps settings, gas, water and pipes', [near(after[7], before[7], .5), near(after[8], before[8], .5), isDeepStrictEqual(after.filter((_, i) => ![5, 7, 8, 11].includes(i)), before.filter((_, i) => ![5, 7, 8, 11].includes(i)))], [true, true, true]);
  for (const f of ['v187', 'v206', 'v219']) ok(`a farm from ${f} opens and runs, with none of it`, await gas(`const d=${readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8')};const s=V.merge(d.objs?d:d.save||d);return [s.v,s.objs.filter(G.isGasDev).length,s.objs.length===(d.objs||d.save.objs).length]`), [7, 0, true]);
  ok('damaged settings are put right', await gas(`const s=JSON.parse(JSON.stringify(S)),t=(id,k,m)=>({id,k,x:400,y:320,w:3,h:3,...m});s.objs=[t(1,'electrolyser',{on:'x',mode:'constructor',fill:7,keep:-1,let:'yes',low:3,gone:'9',gas:{h2:5}}),t(2,'gvent',{on:1,keep:99}),t(3,'electrolyser',{mode:'day',fill:60,keep:25,gone:4})];s.gasPipes=[['g1:h2','g2:in'],['g1:nope','g2:in']];const m=V.merge(s);return [m.objs.map(q=>[q.w,q.h,q.on??0,q.mode??null,q.fill??null,q.keep??null,q.let??0,q.low??0,q.gone??0,q.gas??null]),m.gasPipes]`),
    [[[24, 16, 1, null, null, null, 1, 1, 0, null], [12, 10, 0, null, null, null, 0, 0, 0, null], [24, 16, 0, 'day', 60, 25, 0, 0, 4, null]], [['g1:h2', 'g2:in']]]);

  // ---- the windows at the sizes of tests/field-guide.mjs ----
  const tight = [];
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await screen(w, h, !!phone); await plant({ h2: { h2: 100 }, o2: { o2: 40 }, el: { mode: undefined, let: 1, gone: 12345 } });
    for (const id of [1, 4]) { const bad = await gas(`gm.xmId=${id};U.panel('machine');U.hud();const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button')].filter(e=>e.offsetParent),q=b.map(e=>e.getBoundingClientRect()),cross=q.some((x,i)=>q.some((y,j)=>i<j&&x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)),small=b.filter((e,i)=>!e.classList.contains('close')&&(q[i].height<43.5||q[i].width<43.5)).map(e=>e.textContent),wide=[p,...p.querySelectorAll('button,.gassides>div,.item,.gaswater')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className||e.textContent);return [r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1,cross,small,wide]`); if (bad[0] || bad[1] || bad[2].length || bad[3].length) tight.push([w, h, id, bad]); if (w === 320 || w === 844) await shot(`e-window-${w}-${id}`); }
  }
  ok('both windows fit every screen, with buttons for a finger', tight, []); await screen(1440, 900, false); await zoom(3);

  // ---- in the world ----
  await plant({ o2: { o2: 30 }, h2: { h2: 50 } }); await gas(`go(1);gm.panned=true;gm.camX=${X0 + 62}-gm.VW/2;gm.camY=${Y0 + 24}-gm.VH/2;Object.assign(M.P,{x:${X0 + 150},y:${Y0 + 40}});U.panel(null)`); await sleep(200); await shot('e-world-run');
  // the vent shows what it does: oxygen flows, at rest above the setting, nothing to give, and at rest as a ghost
  const drawn = id => `(()=>{const l=[];Y.drawGas(${id},(...a)=>l.push(a));return JSON.stringify(l);})()`, looks = [];
  for (const [tanks, bar] of [[{ o2: { o2: 30 } }, .8], [{ o2: { o2: 30 } }, 1.2], [{}, 1], [{ o2: { h2: 30 } }, 1]]) { await plant({ ...tanks, el: { on: 0 } }); looks.push(await gas(`const Y=await import('/js/gas-ui.js');calm();S.bar=${bar};M.sim(.05);gm.clock=1;return [E.ventBlocked(o(4)),${drawn('o(4)')}]`)); }
  ok('the vent shows whether it works, rests or has no oxygen', [looks.map(l => l[0]), new Set(looks.map(l => l[1])).size, looks[2][1] === looks[3][1], await gas(`const Y=await import('/js/gas-ui.js');return ${drawn("{...o(4),id:0}")}`) === looks[1][1]], [[false, false, true, true], 3, true, true]);
  ok('both draw in every state', await gas(`const T=await import('/js/gas-art.js');let n=0;const R=()=>{n++;};for(const powered of [true,false])for(const running of [true,false])for(const blocked of ['','H','O']){T.paintGas(R,'electrolyser',{x:0,y:0,w:24,h:19},{powered,running,blocked,phase:3.3});T.paintGas(R,'vent',{x:0,y:0,w:12,h:15},{running,blocked,phase:3.3});}return n>100`), true);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
