// Mixing and filtering gases, in headless Chromium: project, filter, mixer, reserved tanks and emptying by mouse and finger, any mixture taken apart to the last bit, the blend and its range, reasons for waiting, refused pipes, what the mixing question asks, random farms that lose nothing, frame rates, time away, the forecast, saving, damaged and older saves, words, windows and pictures.
// node tests/gas-mix.mjs [screenshot folder]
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
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gmixer: [24, 16], electrolyser: [24, 16], gvent: [12, 10] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const lab = (things, pipes = [], more = '') => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.gasmix=1;gm.paused=true;S.les={};${things}S.gasPipes=${JSON.stringify(pipes)};W.relayout();${more}`); // paused: only the test makes time pass
const T = (id, x, gas, more = {}) => dev(id, 'gtank', x, 14, { ...(gas ? { gas } : {}), ...more }), FI = (id, x, take, more = { on: 1 }) => dev(id, 'gfilter', x, 18, { take, ...more });
// has(id): what a tank holds. all: every unit there is. parts: the same in units of hydrogen and oxygen together, which a mixer keeps. go(s, dt, p): time passes with p kWh stored all the time; go gives what filters and mixers used
const KIT = `const G=await import('/js/gas.js'),X=await import('/js/gas-mix.js'),F=await import('/js/gas-ui.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),
  all=()=>{const m={};for(const q of [...S.objs,...S.gasKept])for(const k in q.gas||{})m[k]=(m[k]||0)+q.gas[k];return mix(m);},
  calm=(p=20)=>{S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=((gm.draws.gfilter||0)+(gm.draws.gmixer||0))*dt;}return r6(kwh);},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};calm();`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
// the same shape, with every number within 6 of what it should be: while a window is used, time goes on by itself
const about = (got, want, e = 6) => typeof want === 'number' && typeof got === 'number' && Math.abs(got - want) <= e ? want : want && typeof want === 'object' && got && typeof got === 'object' && Object.keys(got).join() === Object.keys(want).join() ? Array.isArray(want) ? want.map((w, i) => about(got[i], w, e)) : Object.fromEntries(Object.keys(want).map(k => [k, about(got[k], want[k], e)])) : got;
const like = (name, got, want) => ok(name, about(got, want), want);
// a mixture in tank 1, a filter for each of these gases to tanks 3, 5 and so on
const sieve = (m, ...takes) => [T(1, 8, m) + takes.map((k, i) => FI(2 + i * 2, 30 + i * 40, k) + T(3 + i * 2, 50 + i * 40)).join(''), takes.flatMap((k, i) => [['g1:io', `g${2 + i * 2}:in`], [`g${2 + i * 2}:out`, `g${3 + i * 2}:io`]])];
// mixer 4 with tanks 1 (hydrogen inlet), 2 (oxygen inlet) and 3 (fuel)
const blender = (a, b, c, more = { on: 1 }) => [T(1, 8, a) + T(2, 26, b) + dev(4, 'gmixer', 44, 12, more) + T(3, 74, c), [['g1:io', 'g4:h2'], ['g2:io', 'g4:o2'], ['g4:fuel', 'g3:io']]];

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project, recipes and words ----
  ok('Tier 3, after Electrolysis', await ev(`const t=D.TECH.gasmix;return [t[0],t[1],t[3],D.costOf('gasmix'),t[5]]`), ['Industry', 3, ['electro'], { sci2: 5, sci3: 5 }, 'Gas mixing']);
  ok('every table knows both machines, and they wait for the project', await ev(`return ['gfilter','gmixer'].filter(k=>!(D.ITEMN[k]&&D.INFO[k]&&D.SPR[k]?.length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c]))&&D.STK[k]&&D.ONE.includes(k)&&D.RGRP.find(g=>g[0]==='Gas')[1].includes(k)&&D.gatesOf(k).join()==='gasmix'&&!D.known(k)&&D.SIZE[k]&&D.PART[k]&&D.canPlace(k)))`), []);
  ok('no mission asks for it, and only the gas furnace comes after it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('gasmix')),D.RECIPES.filter(r=>r[3].some(c=>c.gfilter||c.gmixer)).length,G.MI.filter(m=>/filter|mixer/i.test(m.map(String).join())&&/gas/i.test(m.map(String).join())).length]`), [['gasfurnace'], 0, 0]);
  ok('the topic, recipes and power list give the numbers of the game', await gas(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').replace(/ ([,.])/g,'$1'),t=f('how:Mixing and filtering gases');return [t.includes('1 unit/min, 3 kW'),t.includes('Makes fuel mixture, 2 units/min, from as many'),t.includes('55% to 80% hydrogen is good enough'),t.includes('takes 8 from the hydrogen inlet and 4 from the oxygen inlet'),f('how:What uses power').includes('3 kW, only while it filters'),f('rec:gfilter').includes('Uses 3 kW'),f('rec:gmixer').includes('55% to 80% hydrogen'),l.some(e=>/undefined|NaN/.test(e.h)&&/gas/i.test(e.h)),l.some(e=>/separates them again yet/.test(e.h))]`), [true, true, true, true, true, true, true, false, false]);

  // ---- built, piped and set the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop', B = `gm.touchy=${finger};`;
    const look = async (x, y) => { await ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;gm.ptr=null`); await sleep(60); await press(await spot(x, y), finger); };
    const open = async id => { const [x, y] = await ev(`const r=W.obj('g${id}');return [r.x+r.w/2,r.y+r.h/2]`); await ev(`gm.wire=null;U.panel(null)`); await look(x, y); await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); };
    const port = async id => { const [x, y] = await ev(`const G=await import('/js/gas.js');return G.portAt('${id}')`); await look(x + .5, y + .5); };
    const pipe = async (id, p, to) => { const n = await ev(`return S.gasPipes.length`); await open(id); await hit(`[data-x="gasAdd:${p}"]`); await port(to); await ev(`run(30,()=>S.gasPipes.length>${n})`); };
    await farm(ROOMS, WALL, `${B}S.tech.gas=S.tech.electro=S.tech.gasmix=1;S.les={};${T(1, 50, { h2: 60, o2: 30 })}${T(3, 90)}${T(6, 140)}W.relayout();S.bag={gfilter:1,gmixer:1,gpipe:6}`);
    for (const [k, x, y] of [['gfilter', 69, 18], ['gmixer', 110, 12]]) {
      await hit('#bbuild'); await hit(`[data-place="${k}"]`); await shot(`m-ghost-${k}-${who}`);
      ok(`${who}: the ghost of ${k} starts on a free spot inside`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, true]);
      await ev(`Object.assign(gm.NEW,{x:${X0 + x},y:${Y0 + y}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='${k}'))`);
    }
    const { gfilter: f, gmixer: m } = await ev(`return Object.fromEntries(S.objs.map(o=>[o.k,o.id]))`);
    ok(`${who}: both stand, need no cable, are off and say what they need`, await gas(`return [${f},${m}].map(i=>[gm.LINK.has('g'+i),W.plugs(o(i)),!!o(i).on]).concat([[G.pumpState(o(${f})),X.mixState(o(${m}))]])`), [[true, false, false], [true, false, false], ['Needs a gas pipe on the inlet', 'Needs a gas pipe on the hydrogen inlet']]);
    await pipe(f, 'in', 'g1:io'); await pipe(f, 'out', 'g3:io');
    ok(`${who}: the filter is piped by its ports`, await ev(`return S.gasPipes`), [[`g${f}:in`, 'g1:io'], [`g${f}:out`, 'g3:io']]);
    await open(f); await hit('[data-x="gasSet:take:o2"]'); await hit('[data-x="gasFlip"]'); await gas(`go(10)`); await ev(`U.hud()`); await sleep(120); await shot(`m-filter-${who}`);
    like(`${who}: the filter takes the oxygen you chose`, await gas(`const t=win(${f});return [o(${f}).take,has(1),has(3),/Filtering\\s+3 kW/.test(t),/undefined|NaN/.test(t)]`), ['o2', { h2: 60, o2: 20 }, { o2: 10 }, true, false]);
    await gas(`go(30)`); ok(`${who}: and stops by itself with two clean tanks`, await gas(`return [has(1),has(3),G.pumpState(o(${f}))]`), [{ h2: 60 }, { o2: 30 }, 'No oxygen left at the inlet']);
    await pipe(m, 'h2', 'g1:io'); await pipe(m, 'o2', 'g3:io'); await pipe(m, 'fuel', 'g6:io');
    await open(m); await hit('[data-x="gasFlip"]'); await gas(`go(15)`); await ev(`U.hud()`); await sleep(120); await shot(`m-mixer-${who}`);
    like(`${who}: the mixer makes fuel mixture from both`, await gas(`const t=win(${m});return [has(1),has(3),has(6),/Mixing\\s+2 kW/.test(t),/In range: 67% hydrogen\\. Fuel needs 55% to 80%/.test(t),/8 : 4/.test(t),/undefined|NaN/.test(t)]`), [{ h2: 40 }, { o2: 20 }, { fuel: 30 }, true, true, true, false]);
    for (let i = 0; i < 2; i++) await hit('.gasdial button:first-of-type');
    like(`${who}: turned too far it waits and says which way to turn`, await gas(`go(5);return [o(${m}).dial,X.mixState(o(${m})),has(6)]`), [6, 'Too little hydrogen: 50%, and it needs 55% to 80%. Turn the dial to the hydrogen inlet', { fuel: 30 }]);
    await ev(`U.hud()`); await shot(`m-range-${who}`); await hit('.gasdial button:last-of-type'); ok(`${who}: one step back is in range again`, await gas(`return [o(${m}).dial,X.mixState(o(${m}))]`), [7, 'Mixing']); await hit(`[data-x="gasSet:dial:8"]`);
    // reserving and emptying
    await open(6); await hit('[data-x="gasSet:only:fuel"]'); ok(`${who}: a tank is reserved in its window`, await gas(`return [o(6).only,/It refuses everything else/.test(win(6))]`), ['fuel', true]); await shot(`m-tank-${who}`);
    await hit('[data-x="gasSet:only:h2"]'); ok(`${who}: but not for a gas it does not hold`, await gas(`return [o(6).only,/It holds fuel mixture\\. Take that out first/.test(document.querySelector('#machine').innerText)]`), ['fuel', true]);
    await hit('[data-x="gasEmpty:ask"]'); like(`${who}: emptying asks first`, await gas(`return [has(6),/Let out 3\\d(\\.\\d)? units of fuel mixture\\? It is gone for good\\./.test(document.querySelector('#machine').innerText)]`), [{ fuel: 30 }, true]); await shot(`m-empty-${who}`);
    await hit('[data-x="gasEmpty:no"]'); await hit('[data-x="gasEmpty:ask"]'); await hit('[data-x="gasEmpty:yes"]'); ok(`${who}: and then the gas is gone and nothing else is`, await gas(`const m=all();return [(m.fuel||0)<4,m.h2>30&&m.o2>14,o(6).only,S.cr]`), [true, true, 'fuel', 200]);
    // the menu and the lesson
    await ev(`U.panel(null);gm.panned=true;const r=W.item('g${m}');gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); const p = await spot(...await ev(`const r=W.item('g${m}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120);
    const menu = await text('#ctx'); await shot(`m-menu-${who}`); ok(`${who}: the menu shows its state and switches it`, [/^Gas mixer/.test(menu), /Blend 67% hydrogen, dial 8 : 4/.test(menu), /Switch off/.test(menu), /undefined|NaN/.test(menu)], [true, true, true, false]);
    await hit('#ctx [data-cmd="gasFlip"]'); await ev(`run(60,()=>!W.obj('g${m}').on)`); ok('Switch off works from the menu', await gas(`return [!!o(${m}).on,X.mixState(o(${m}))]`), [false, 'Switched off']);
    like('picking both up gives all pipes back and keeps the gas', await gas(`U.use('g${m}','take');U.use('g${f}','take');return [S.gasPipes.length,S.bag.gmixer,S.bag.gfilter,S.bag.gpipe,all().h2]`), [0, 1, 1, 6, 36]);
    await ev(`U.hideCtx();S.les.gasmix=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='gas mixer';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:les:gasmix"]'); await shot(`m-guide-${who}`); const lesson = await text('#helppage');
    ok(`${who}: the lesson is written for this device`, [lesson.includes(finger ? 'Tap the filter' : 'Click the filter'), /never hurts you or your base/.test(lesson), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- the filter ----
  await lab(...sieve({ h2: 60, o2: 40 }, 'o2'));
  ok('1 unit a second for 3 kW, only the chosen gas', await gas(`return [go(10),has(1),has(3)]`), [.5, { h2: 60, o2: 30 }, { o2: 10 }]);
  ok('it goes on to the last bit and then uses nothing', await gas(`const k=go(35);return [k,go(10),Object.keys(o(1).gas),has(3)]`), [1.5, 0, ['h2'], { o2: 40 }]);
  await lab(...sieve({ h2: 50, o2: 30, co2: 20 }, 'h2', 'o2')); ok('three gases end up in three clean tanks with nothing missing', await gas(`go(80);return [has(3),has(5),has(1),all()]`), [{ h2: 50 }, { o2: 30 }, { co2: 20 }, { co2: 20, h2: 50, o2: 30 }]);
  await lab(...sieve({ h2: 33.3, fuel: 20.1, o2: 7.7 }, 'fuel')); ok('one filter for one gas after the other cleans three as well: fuel mixture comes out whole', await gas(`go(40);return [has(1),has(3)]`), [{ h2: 33.3, o2: 7.7 }, { fuel: 20.1 }]);
  await lab(...sieve({ h2: 50, o2: .000004 }, 'o2')); ok('also a tiny leftover comes out', await gas(`go(1);return Object.keys(o(1).gas)`), ['h2']);
  await lab(...sieve({ h2: 60, o2: 40 }, 'o2'), `S.objs[2].gas={o2:95};W.relayout();`); ok('it stops when the outlet is full, or without power, or without its gas', await gas(`go(20);const a=[has(3).o2,G.pumpState(o(2))];calm(0);a.push(G.pumpState(o(2)));calm();o(2).take='co2';a.push(G.pumpState(o(2)));return a`), [100, 'The outlet side is full', 'No power', 'No carbon dioxide left at the inlet']);
  // two tanks that both hold a mixture, and filters both ways
  await lab(T(1, 8, { h2: 50, o2: 25 }) + FI(2, 28, 'o2') + dev(5, 'gfilter', 28, 34, { take: 'h2', on: 1 }) + T(3, 52, { h2: 25, o2: 40 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g5:in'], ['g5:out', 'g1:io']]);
  ok('two filters both ways sort two mixed tanks', await gas(`go(60);return [has(1),has(3)]`), [{ h2: 75 }, { o2: 65 }]);
  await lab(T(1, 8, { o2: 60, h2: 40 }) + FI(2, 28, 'o2') + T(3, 52) + dev(6, 'gvent', 120, 18, { keep: 25 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g6:in']]); ok('a filter fills a vent with oxygen it can breathe', await gas(`const E=await import('/js/electro.js'),a=E.ventState(o(6));go(5);return [a,E.ventState(o(6))==='Holding the pressure'||E.ventWorks(o(6)),Object.keys(o(3).gas)]`), ['No oxygen left, the generator takes over', true, ['o2']]);
  await lab(T(1, 8, { o2: 60 }) + FI(2, 28, 'o2') + T(3, 52) + dev(6, 'gvent', 96, 18, { keep: 50 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g1:io', 'g6:in']]); like('and never takes what a vent keeps', await gas(`go(60);return [mix(o(3).gas),mix(o(1).gas),G.pumpState(o(2))]`), [{ o2: 10 }, { o2: 50 }, 'The rest is kept for the air in your base']);

  // ---- the mixer ----
  await lab(...blender({ h2: 60 }, { o2: 60 }));
  ok('2 hydrogen and 1 oxygen become 3 fuel mixture, 2 units a second for 2 kW', await gas(`return [go(15),has(1),has(2),has(3)]`), [.5, { h2: 40 }, { o2: 50 }, { fuel: 30 }]);
  ok('until one is used up, exactly, and it says which', await gas(`go(60);return [has(1),has(2),has(3),X.mixState(o(4)),go(5)]`), [{}, { o2: 30 }, { fuel: 90 }, 'The hydrogen inlet is empty', 0]);
  await lab(...blender({ h2: 100 }, { o2: 100 }, { fuel: 90 })); ok('it stops when the fuel tank is full', await gas(`go(30);return [has(3),X.mixState(o(4)),all()]`), [{ fuel: 100 }, 'The fuel tank is full', { fuel: 100, h2: 93.333333, o2: 96.666667 }]);
  const steps = []; for (let d = 0; d <= 12; d++) { await lab(...blender({ h2: 50 }, { o2: 50 }, null, { on: 1, dial: d })); steps.push(await gas(`go(2);return !!o(3).gas`)); }
  ok('with clean gases three steps of the dial are in range', steps.flatMap((v, i) => v ? [i] : []), [7, 8, 9]);
  await lab(...blender({ h2: 50 }, { h2: 25, o2: 25 })); ok('an inlet with a mixture counts for what it holds, and the dial puts it right', await gas(`const a=X.mixState(o(4));o(4).dial=4;go(9);return [a,r6(X.blendOf(o(4))),has(3),r6(all().h2+all().o2+all().fuel)]`), ['Too much hydrogen: 83%, and it needs 55% to 80%. Turn the dial to the oxygen inlet', .666667, { fuel: 18 }, 100]);
  await lab(...blender({ o2: 50 }, { h2: 50 })); ok('swapped pipes need no rebuilding, only the dial', await gas(`const a=X.mixState(o(4));o(4).dial=4;return [a,X.mixState(o(4))]`), ['Too little hydrogen: 33%, and it needs 55% to 80%. Turn the dial to the oxygen inlet', 'Mixing']);
  await lab(...blender({ h2: 10, o2: 40 }, { o2: 50 })); ok('when no setting helps it says so', await gas(`return X.mixState(o(4))`), 'Too little hydrogen: 13%, and it needs 55% to 80%. Both inlets hold too little of it');
  await lab(T(1, 8, { h2: 60, o2: 30 }) + dev(4, 'gmixer', 44, 12, { on: 1 }) + T(3, 74), [['g1:io', 'g4:h2'], ['g1:io', 'g4:o2'], ['g4:fuel', 'g3:io']]); ok('both inlets on one mixed tank work, to the last bit', await gas(`go(60);return [o(1).gas||null,has(3)]`), [null, { fuel: 90 }]);
  await lab(...blender({ h2: 50, co2: .5 }, { o2: 50, co2: 1 }, { h2: .8 })); ok('leftovers do not stop it: they stay where they are', await gas(`go(60);return [has(1),has(2),has(3)]`), [{ co2: .5 }, { co2: 1, o2: 25 }, { fuel: 75, h2: .8 }]);
  await lab(...blender({ h2: 50, co2: 30 }, { o2: 50 })); ok('much of another gas does, with the way out', await gas(`return X.mixState(o(4))`), 'There is carbon dioxide at the hydrogen inlet. Filter it out first');
  await lab(...blender({ h2: 50 }, { o2: 50 }, { h2: 20 })); ok('the same at the outlet', await gas(`return X.mixState(o(4))`), 'The fuel tank holds hydrogen. Filter it out or empty it');
  await lab(...blender({ h2: 50 }, { o2: 50 }), `S.gasPipes=S.gasPipes.slice(0,2);W.relayout();`); ok('every missing pipe and tank is named', await gas(`const a=[X.mixState(o(4))];S.gasPipes=[['g2:io','g4:o2'],['g4:fuel','g3:io']];W.relink();a.push(X.mixState(o(4)));S.gasPipes=[['g1:io','g4:h2'],['g2:io','g4:o2'],['g4:fuel','g1:io']];W.relink();a.push(X.mixState(o(4)));return a`), ['Needs a gas pipe on the fuel outlet', 'Needs a gas pipe on the hydrogen inlet', 'The fuel outlet and an inlet are one network']);
  await lab(...blender({ h2: 50 }, { o2: 30 }), `${dev(6, 'gvent', 100, 18, { keep: 50 })}S.gasPipes.push(['g2:io','g6:in']);W.relayout();`); like('it leaves the oxygen that a vent keeps', await gas(`const E=await import('/js/electro.js');go(40);return [X.mixState(o(4)),all(),go(5)]`), ['The rest is kept for the air in your base', { h2: 50, o2: 30 }, 0]);

  // ---- reserved tanks ----
  await lab(T(1, 8, { h2: 50 }, { only: 'h2' }) + T(2, 26, { o2: 40 }) + T(3, 44));
  ok('a pipe to another gas is refused and says why', await gas(`return [G.gasWhy('g1:io','g2:io'),G.gasWhy('g1:io','g3:io'),G.gasWhy('g3:io','g2:io',[['g1:io','g3:io']])]`), ['Gas tank #1 is reserved for hydrogen, not oxygen', '', 'Gas tank #1 is reserved for hydrogen, not oxygen']);
  ok('pressing it lays nothing', await gas(`document.querySelectorAll('.float').forEach(e=>e.remove());S.bag={gpipe:2};gm.wire={a:'g1:io',gas:1};I.act(...G.portAt('g2:io'));I.act(...G.portAt('g2:io'));const t=[...document.querySelectorAll('.float')].map(e=>e.textContent);gm.wire=null;return [M.P.queue.length+!!M.P.cur,t.every(s=>s.includes('is reserved for hydrogen')),t.length>0]`), [0, true, true]);
  await lab(T(1, 8, { h2: 50 }, { only: 'h2' }) + dev(2, 'gvalve', 28, 18) + T(3, 44, { o2: 40 }), [['g1:io', 'g2:a'], ['g2:b', 'g3:io']]); ok('a valve between them does not open', await gas(`win(2);F.gasCmd('gasFlip');F.gasCmd('gasFlip');return [!!o(2).on,/reserved for hydrogen, not oxygen/.test(document.querySelector('#machine').innerText),has(1),has(3)]`), [false, true, { h2: 50 }, { o2: 40 }]);
  await lab(T(1, 8, { o2: 50 }) + dev(2, 'gpump', 28, 18, { on: 1 }) + T(3, 52, { h2: 20 }, { only: 'h2' }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']]); ok('a pump cannot push another gas in, and it says so', await gas(`go(20);return [has(1),has(3),G.pumpState(o(2))]`), [{ o2: 50 }, { h2: 20 }, 'The tank is reserved for hydrogen']);
  ok('and there is nothing to ask about mixing', await gas(`G.setGas(o(2),0);return G.turnMix(o(2))`), null);
  // an open tank beside it takes the other gas, and the reserved one closes
  await lab(T(1, 8, { o2: 30 }) + dev(2, 'gpump', 28, 18, { on: 1 }) + T(3, 52, { h2: 20 }) + T(4, 70, { h2: 20 }, { only: 'h2' }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g4:io']]);
  ok('with an open tank beside it, that one mixes and the reserved tank closes', await gas(`go(5);return [has(4),G.isShut(o(4)),G.shutBy(o(4)),has(3),/its port is closed, because there is oxygen in the pipe/.test(win(4))]`), [{ h2: 20 }, true, 'oxygen', { h2: 20, o2: 10 }, true]); await sleep(150); await shot('m-shut-desktop');
  ok('its gas is safe: it can not be opened to the mixture', await gas(`const a=G.reserve(o(4),'');return [a,o(4).only,has(4)]`), ['There is oxygen in its pipe. Take that out first', 'h2', { h2: 20 }]);
  ok('when a filter has cleaned the pipe it opens again by itself', await gas(`G.setGas(o(2),0);S.objs.push({...o(2),id:8,k:'gfilter',take:'o2',on:1,x:${X0 + 90}},{...o(1),id:9,x:${X0 + 112}});delete o(9).gas;S.gasPipes.push(['g3:io','g8:in'],['g8:out','g9:io']);S.nid=10;W.relayout();go(12);return [G.isShut(o(4)),has(3),has(4),has(9),all()]`), [false, { h2: 20 }, { h2: 20 }, { o2: 10 }, { h2: 40, o2: 30 }]);
  await lab(T(1, 8, { h2: 20 }) + T(2, 26, null, { only: 'o2' })); ok('reserving looks at what is inside and at joined tanks', await gas(`const a=[G.reserve(o(1),'o2'),G.reserve(o(1),'h2'),G.reserve(o(2),'')];G.joinPorts('g1:io','g2:io');const b=[has(1),has(2),G.reserve(o(2),'o2'),G.reserve(o(2),'h2'),G.reserve(o(1),'')];return [a,b,o(1).only||'',o(2).only]`), [['It holds hydrogen. Take that out first', '', ''], [{ h2: 10 }, { h2: 10 }, 'It holds hydrogen. Take that out first', '', ''], '', 'h2']);
  await lab(T(1, 8, { o2: 50 }) + dev(2, 'gpump', 28, 18, { on: 1 }) + T(3, 52, { h2: 20 }, { only: 'h2' }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']]); ok('taking the reservation off never mixes unasked', await gas(`const a=G.reserve(o(3),'');go(5);return [a,o(3).only,has(3)]`), ['Then oxygen with hydrogen would mix. Change the pipes or pumps first', 'h2', { h2: 20 }]);
  await lab(T(1, 8, null, { only: 'h2' }) + dev(2, 'electrolyser', 40, 12, { on: 1, mode: 'always' }) + dev(5, 'gtank', 80, 14), [['g2:o2', 'g1:io'], ['g2:h2', 'g5:io']]); ok('an electrolyser names a tank that is reserved for the other gas', await gas(`const E=await import('/js/electro.js');S.objs.push({id:7,k:'wtank',big:0,x:${X0 + 110},y:${Y0 + 14},w:14,h:16,e:0,dust:0});S.pipes=[['g2','g7']];S.tankw={g7:12};W.relayout();return E.splitState(o(2))`), 'Oxygen outlet: the tank is reserved for hydrogen');
  await lab(T(1, 8, { h2: 30 }, { only: 'h2' })); ok('picked up, it keeps its gas and its label for the next tank', await gas(`U.use('g1','take');const a=JSON.parse(JSON.stringify(S.gasKept));Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 48}});M.finish({k:'build',kind:'gtank',x:${X0 + 36},y:${Y0 + 12},w:14,h:16});const q=S.objs.at(-1);return [a,mix(q.gas),q.only,S.gasKept]`), [[{ k: 'gtank', gas: { h2: 30 }, only: 'h2' }], { h2: 30 }, 'h2', []]);

  // ---- emptying ----
  await lab(T(1, 8, { h2: 30, o2: 10 }) + T(2, 26, { h2: 30, o2: 10 }) + T(3, 44, { co2: 5 }), [['g1:io', 'g2:io']]);
  ok('emptying takes the joined tanks and no others, and is asked again when more came in', await gas(`win(1);F.gasCmd('gasEmpty:yes');const a=all();F.gasCmd('gasEmpty:ask');G.addGas('g1:io',{fuel:5});F.gasCmd('gasEmpty:yes');const b=all();F.gasCmd('gasEmpty:yes');return [a,b,all()]`), [{ co2: 5, h2: 60, o2: 20 }, { co2: 5, fuel: 5, h2: 60, o2: 20 }, { co2: 5 }]);
  await lab(T(1, 8, { h2: 30 }) + T(2, 26, { o2: 40 }), []); ok('a wrong pipe is undone without rebuilding', await gas(`const before=S.objs.map(q=>q.id).join();G.joinPorts('g1:io','g2:io');G.cutPipes(S.gasPipes);const a=has(1);S.objs.push({id:3,k:'gfilter',big:0,x:${X0 + 60},y:${Y0 + 18},w:16,h:12,e:0,dust:0,take:'o2',on:1},{id:4,k:'gfilter',big:0,x:${X0 + 60},y:${Y0 + 36},w:16,h:12,e:0,dust:0,take:'h2',on:1});S.gasPipes=[['g1:io','g3:in'],['g3:out','g2:io'],['g2:io','g4:in'],['g4:out','g1:io']];W.relayout();go(60);return [a,has(1),has(2),S.objs.map(q=>q.id).join().startsWith(before)]`), [{ h2: 15, o2: 20 }, { h2: 30 }, { o2: 40 }, true]);

  // ---- the question before mixing ----
  await lab(...sieve({ h2: 40, o2: 40 }, 'o2'), `delete S.objs[1].on;S.objs[2].gas={o2:5};W.relayout();`); ok('a filter to a tank with the same gas asks nothing', await gas(`return G.turnMix(o(2))`), null);
  ok('to a tank with another gas it does, for that gas only', await gas(`o(3).gas={h2:5};return [G.turnMix(o(2)).text,[...G.turnMix(o(2)).ok]]`), ['oxygen with hydrogen', [[3, ['h2', 'o2']]]]);
  ok('its window warns, and the second press agrees', await gas(`F.flipGas(o(2));U.hud();const a=!!o(2).on,t=document.querySelector('.gasnote').textContent;F.gasCmd('gasFlip');return [a,t,!!o(2).on]`), [false, 'It adds to what is there: this mixes oxygen with hydrogen. A gas filter can take them apart again.', true]);
  ok('another gas switches it off when that would mix', await gas(`o(3).gas={o2:5};W.relink();win(2);F.gasCmd('gasSet:take:h2');return [o(2).take,!!o(2).on]`), ['h2', false]);
  await lab(...sieve({ h2: 40, o2: 40 }, 'o2')); ok('with nothing to mix it stays on and takes the new gas at once', await gas(`win(2);const a=G.pumpState(o(2));F.gasCmd('gasSet:take:h2');go(5);return [a,!!o(2).on,has(1),has(3)]`), ['Filtering', true, { h2: 35, o2: 40 }, { h2: 5 }]);
  await lab(...blender({ h2: 50 }, { o2: 50 }, { h2: 20 }), `S.gasPipes=S.gasPipes.slice(0,2);W.relayout();`); ok('the fuel outlet asks at a tank with another gas, the inlets never', await gas(`return [G.joinMix('g4:fuel','g3:io').text,G.turnMix(o(4))]`), ['fuel mixture with hydrogen', null]);

  // ---- random farms ----
  // hydrogen, oxygen and fuel together only change by what is let out; carbon dioxide on its own too. No tank holds too much, and a reserved tank only its own gas
  await lab(''); const wild = await gas(`let seed=7;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);},K=['h2','o2','fuel','co2'],bad=[];let moves=0,made=0;
    for(let farm=0;farm<60;farm++){S.objs=[];S.gasKept=[];S.gasPipes=[];const add=(k,m)=>{const [w,h]=D.SIZE[k];S.objs.push({id:S.objs.length+1,k,big:0,x:${X0}+8+S.objs.length*3,y:${Y0}+14,w,h,e:0,dust:0,...m});};
      for(let i=0;i<8;i++){const only=rnd(3)?null:K[rnd(4)],g={};for(const k of only?[only]:K)if(rnd(2))g[k]=(1+rnd(2400))/100;add('gtank',{gas:g,...(only&&{only})});}
      for(let i=0;i<2;i++){add('gpump',rnd(2)?{on:1}:{});add('gfilter',{take:K[rnd(4)],on:1});add('gmixer',{on:1,dial:rnd(13)});add('gvalve',{});}
      S.objs[0].gas={h2:30};S.objs[1].gas={o2:30};S.objs[2].gas={fuel:1+rnd(9)};for(const i of [0,1,2])delete S.objs[i].only;S.objs[10].dial=8;S.gasPipes=[['g1:io','g11:h2'],['g2:io','g11:o2'],['g11:fuel','g3:io']];W.relayout();const ports=S.objs.flatMap(G.portsOf),out={h:0,c:0},amount=()=>{const m=all();return [(m.h2||0)+(m.o2||0)+(m.fuel||0),m.co2||0];},first=amount(),f0=all().fuel||0;
      for(let turn=0;turn<30;turn++){moves++;const q=S.objs[rnd(S.objs.length)];switch(rnd(6)){
        case 0:case 1:{const a=ports[rnd(ports.length)],b=ports[rnd(ports.length)];if(!G.gasWhy(a,b))G.joinPorts(a,b);break;}
        case 2:if(S.gasPipes.length)G.cutPipes([S.gasPipes[rnd(S.gasPipes.length)]]);break;
        case 3:if(G.canFlip(q)&&!(G.isValve(q)&&!q.on&&G.reserveWhy([],q)))G.setGas(q,!q.on);break;
        case 4:if(G.isGasTank(q)){if(rnd(4))G.reserve(q,['',...K][rnd(5)]);else if(!rnd(3)){const l=G.emptyGas(q);out.h+=(l.h2||0)+(l.o2||0)+(l.fuel||0);out.c+=l.co2||0;}}break;
        default:go(rnd(8)+1,[.016,.05,1][rnd(3)]);}
        const now=amount();if(Math.abs(now[0]+out.h-first[0])>1e-4||Math.abs(now[1]+out.c-first[1])>1e-4)bad.push(['lost',farm,turn]);
        for(const t of S.objs)if(G.isGasTank(t)){const l=Object.entries(t.gas||{}),n=l.reduce((a,e)=>a+e[1],0);if(n>100+1e-6||l.some(e=>!(e[1]>0)))bad.push(['level',farm,turn,n]);if(t.only&&l.some(([k,v])=>k!==t.only&&v>1e-3))bad.push(['reserved',farm,turn,t.only,t.gas]);}
        if(bad.length>3)return [moves,bad];}
      if((all().fuel||0)>f0)made++;}
    return [moves,bad,made>0];`);
  ok('60 random farms with 30 changes each lose nothing, fill no tank too far and keep reserved tanks clean', wild, [1800, [], true]);
  // any mixture of three gases, taken apart
  await lab(''); ok('40 random mixtures of three gases all come apart without a trace missing', await gas(`const bad=[];for(let i=0;i<40;i++){const l=['h2','o2','fuel','co2'].filter((k,j)=>j!==i%4),m=Object.fromEntries(l.map((k,j)=>[k,(i*37+j*61+1)%330/10+.0123]));${sieve({}, 'h2', 'o2')[0].replaceAll('S.nid=', 'S.nid=')}
    S.objs=S.objs.slice(-5);o(1).gas={...m};o(2).take=l[0];o(4).take=l[1];S.gasPipes=${JSON.stringify(sieve({}, 'h2', 'o2')[1])};W.relayout();go(36,.5);[[3,l[0]],[5,l[1]],[1,l[2]]].forEach(([id,k])=>{const g=o(id).gas;if(Object.keys(g).join()!==k||Math.abs(g[k]-m[k])>1e-6)bad.push([i,id,g,m]);});}return bad`), []);

  // ---- frame rates, away, forecast ----
  const line = [T(1, 8, { h2: 60, o2: 30, co2: 10 }) + FI(2, 28, 'h2') + T(3, 48) + dev(4, 'gfilter', 28, 34, { take: 'o2', on: 1 }) + dev(5, 'gtank', 66, 14) + dev(6, 'gmixer', 90, 12, { on: 1 }) + dev(7, 'gtankl', 60, -28), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g1:io', 'g4:in'], ['g4:out', 'g5:io'], ['g3:io', 'g6:h2'], ['g5:io', 'g6:o2'], ['g6:fuel', 'g7:io']]];
  const runs = []; for (const dt of [1 / 144, 1 / 60, .05, 1]) { await lab(...line); runs.push(await gas(`const k=go(40,${dt});return [k,all(),has(7)]`)); }
  ok('144 and 60 frames a second, and steps of a second, end the same', runs.slice(0, 3).map(r => near(r, runs[3], 2) && near(r[1].co2, 10)), [true, true, true]); if (!runs.slice(0, 3).every(r => near(r, runs[3], 2))) console.log(JSON.stringify(runs));
  const ends = []; for (const dt of [1 / 60, 1]) { await lab(...line); ends.push(await gas(`return [go(90,${dt}),all(),has(7)]`)); }
  ok('and once the work is done they are equal, power too', near(ends[0], ends[1], 1e-5)); if (!near(ends[0], ends[1], 1e-5)) console.log(JSON.stringify(ends));
  await lab(...line); const night = await gas(`calm();const t=performance.now();M.catchUp(8*3600);return [has(1),has(3),has(5),has(7),performance.now()-t]`);
  await lab(...line); const steps8 = await gas(`calm();for(let i=0;i<8*3600;i++)M.sim(1);return [has(1),has(3),has(5),has(7)]`);
  await lab(''); const none = await gas(`calm();const t=performance.now();M.catchUp(8*3600);return performance.now()-t`);
  ok('eight hours away is eight hours of play, and about as fast', [near(night.slice(0, 4), steps8, 1e-4), near(night[0], { co2: 10 }), night[4] < none * 2 + 1500], [true, true, true]); console.log(`     8 hours away: ${Math.round(night[4])} ms, ${Math.round(none)} ms without gas`);
  await lab(...line); ok('the power window and the forecast count both', await gas(`go(3);U.panel('power');U.hud();const t=document.querySelector('#pinfo').innerText.replace(/\\s+/g,' ');U.panel(null);const end=()=>{S.core=S.power=9.5;S.t=D.DAY+40;gm.cut=false;M.sim(.05);return M.forecast();},a=end();for(const id of [2,4,6])G.setGas(o(id),0);const b=end();return [/Gas filters 2 filtering, 3 kW each/.test(t),/Gas mixers 1 mixing, 2 kW each/.test(t),(a.dead??a.off??999)<(b.dead??b.off??999)]`), [true, true, true]);

  // ---- saving ----
  await lab(...line, `S.objs[2].only='h2';S.objs[5].dial=9;gm.paused=false;`); await gas(`go(5)`); const before = await gas(`gm.paused=true;return S.objs`); await ev(`gm.paused=false`); await reload(); await ev(`gm.paused=true`);
  ok('settings, labels and gas come back as they were', await gas(`const l=S.objs.map(q=>({id:q.id,on:q.on,take:q.take,only:q.only,dial:q.dial}));return JSON.stringify(l)`), JSON.stringify(before.map(q => ({ id: q.id, on: q.on, take: q.take, only: q.only, dial: q.dial }))));
  ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S)),t=(id,k,m)=>({id,k,x:400,y:320,w:3,h:3,...m});s.objs=[t(1,'gtank',{gas:{h2:20,o2:5},only:'h2'}),t(2,'gtank',{only:'__proto__'}),t(3,'gfilter',{take:7,only:'h2',on:1,gas:{h2:5}}),t(4,'gmixer',{dial:99,on:1}),t(5,'gmixer',{dial:2.5}),t(6,'gtank',{gas:{h2:20},only:'h2'})];s.gasPipes=[['g3:in','g1:io'],['g4:h2','g1:io'],['g4:nope','g1:io']];s.gasKept=[{k:'gtank',gas:{o2:5},only:'h2'}];const m=V.merge(s);return [m.objs.map(q=>[q.w,q.gas||null,q.only||null,q.take||null,q.dial??null,q.on||0]),m.gasPipes,m.gasKept]`),
    [[[14, { h2: 20, o2: 5 }, null, null, null, 0], [14, null, null, null, null, 0], [16, null, null, null, null, 1], [24, null, null, null, null, 1], [24, null, null, null, null, 0], [14, { h2: 20 }, 'h2', null, null, 0]], [['g3:in', 'g1:io'], ['g4:h2', 'g1:io']], [{ k: 'gtank', gas: { o2: 5 } }]]);
  const old = gasFarm(); ok('a farm with gas from before this loads unchanged', await ev(`const d=${JSON.stringify(old)},s=V.merge(JSON.parse(JSON.stringify(d))),gas=l=>l.map(({id,k,x,y,gas,on})=>({id,k,x,y,gas,on}));return [s.v,JSON.stringify(gas(s.objs))===JSON.stringify(gas(d.objs)),JSON.stringify(s.gasPipes)===JSON.stringify(d.gasPipes),s.gasKept]`), [7, true, true, []]);
  ok('a dome that is repaired knows they stand inside', await ev(`const R=await import('/js/dome-repair.js');return R.evidence({objs:[{k:'gfilter',x:400,y:320,w:16,h:12},{k:'gmixer',x:430,y:320,w:24,h:16}]}).home.map(o=>o.k)`), ['gfilter', 'gmixer']);

  // ---- windows at the sizes of tests/field-guide.mjs ----
  const tight = [];
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await screen(w, h, !!phone); await lab(...line, `S.objs[0].only=null;S.objs[5].dial=11;`);
    for (const id of [1, 2, 6]) { const bad = await gas(`win(${id});if(${id}===1)F.gasCmd('gasEmpty:ask');U.hud();const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()),cross=b.some((x,i)=>b.some((y,j)=>i<j&&x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)&&0),l=[r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight,p.scrollWidth>p.clientWidth+1,b.some(q=>q.height<43.5||q.width<43.5),[...p.querySelectorAll('button')].some(e=>e.scrollWidth>e.clientWidth+1),cross];U.panel(null);return l`); if (bad.some(Boolean)) tight.push([w, h, id, bad]); }
  }
  ok('the windows of a tank, filter and mixer fit every screen, with buttons for a finger', tight, []);

  // ---- pictures ----
  if (shots) {
    const scene = [T(1, 8, { h2: 60, o2: 30 }) + FI(2, 28, 'o2') + T(3, 50, { o2: 20 }, { only: 'o2' }) + dev(4, 'gmixer', 76, 12, { on: 1 }) + T(5, 110, { fuel: 40 }, { only: 'fuel' }) + dev(6, 'gtank', 130, 14, { only: 'h2', gas: { h2: 30 } }) + dev(7, 'gtankl', 70, -28, { only: 'h2', gas: { h2: 300 } }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g4:o2'], ['g7:io', 'g4:h2'], ['g4:fuel', 'g5:io']]];
    for (const [w, h, phone] of [[1440, 900, 0], [390, 844, 1]]) { await screen(w, h, !!phone); await lab(...scene, `gm.touchy=${!!phone};`); await zoom(phone ? 2 : 4); await gas(`go(6);Object.assign(M.P,{x:${X0 + 100},y:${Y0 + 46}});gm.panned=true;gm.camX=${X0 + 76}-gm.VW/2;gm.camY=${Y0 + 16}-gm.VH/2;U.hud()`); await sleep(250); await shot(`m-farm-${phone ? 'phone' : 'desktop'}`); }
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
