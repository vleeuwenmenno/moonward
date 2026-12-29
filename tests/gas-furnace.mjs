// The gas furnace and the slower electric furnaces, in headless Chromium: project, building and piping by mouse and finger, the window and its reasons, time and fuel for an item, the power behind the fuel, no electricity, running out of fuel, other gases, a full output, belts, data links and Keep in stock, nothing lost, frame rates, time away, saves from before with half-done items, damaged saves, words and pictures.
// node tests/gas-furnace.mjs [screenshot folder]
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
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gmixer: [24, 16], electrolyser: [24, 16], gvent: [12, 10], xgasfurnace: [24, 16] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const lab = (things, pipes = [], more = '') => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.gasmix=S.tech.gasfurnace=S.tech.factory=S.tech.furnace=1;gm.paused=true;S.les={};${things}S.gasPipes=${JSON.stringify(pipes)};W.relayout();${more}`); // paused: only the test makes time pass
const T = (id, x, gas, more = {}) => dev(id, 'gtank', x, 14, { ...(gas ? { gas } : {}), ...more }), FI = (id, x, take, more = { on: 1 }) => dev(id, 'gfilter', x, 18, { take, ...more });
// has(id): what a tank holds. all: every unit there is. go(s, dt, p): time passes with p kWh stored all the time, 0 for a blackout
const KIT = `const G=await import('/js/gas.js'),Z=await import('/js/gas-furnace.js'),Q=await import('/js/machines.js'),X=await import('/js/gas-mix.js'),F=await import('/js/gas-ui.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),
  all=()=>{const m={};for(const q of [...S.objs,...S.gasKept])for(const k in q.gas||{})m[k]=(m[k]||0)+q.gas[k];return mix(m);},
  calm=(p=20)=>{S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=(Object.values(gm.draws).reduce((a,v)=>a+(v>0?v:0),0))*dt;}return r6(kwh);},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};calm();`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
// the same shape, with every number within 6 of what it should be: while a window is used, time goes on by itself
const about = (got, want, e = 6) => typeof want === 'number' && typeof got === 'number' && Math.abs(got - want) <= e ? want : want && typeof want === 'object' && got && typeof got === 'object' && Object.keys(got).join() === Object.keys(want).join() ? Array.isArray(want) ? want.map((w, i) => about(got[i], w, e)) : Object.fromEntries(Object.keys(want).map(k => [k, about(got[k], want[k], e)])) : got;
const like = (name, got, want) => ok(name, about(got, want), want);
// furnace 1 with tank 2 on its inlet
const oven = (gas, inv = {}, more = {}, tank = {}) => [dev(1, 'xgasfurnace', 8, 12, { inv, out: {}, prog: 0, ...more }) + T(2, 60, gas, tank), [['g1:fuel', 'g2:io']]];
const state = `[Z.burnState(o(1)),mix(o(1).inv),mix(o(1).out),r6(o(1).prog),has(2)]`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project, recipe, numbers ----
  ok('Tier 3, after Gas mixing', await ev(`const t=D.TECH.gasfurnace;return [t[0],t[1],t[3],D.costOf('gasfurnace'),t[5]]`), ['Industry', 3, ['gasmix'], { sci2: 6, sci3: 6 }, 'Gas furnace']);
  ok('every table knows it, and it waits for the project', await ev(`const k='xgasfurnace';return [!!(D.ITEMN[k]&&D.INFO[k]&&D.PART[k]&&D.canPlace(k)),D.SPR[k].length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c])),D.STK[k],D.ONE.includes(k),D.RGRP.find(g=>g[0]==='Gas')[1].includes(k),D.gatesOf(k).join(),D.known(k),D.SIZE[k]]`), [true, true, 1, true, true, 'gasfurnace', false, [24, 16]]);
  ok('all electric furnaces are the same: 16 s at 1.5 kW, so still 0.4 kWh', await gas(`const m=D.MACH.furnace,x=Q.XDEF.xfurnace,h=(await import('/js/guide.js'));return [m.t,m.kw,x.t,x.kw,...['ironbar','copperbar','wafer','glass'].map(k=>D.STEPS[k].furnace),+(m.t*m.kw/60).toFixed(6)]`), [16, 1.5, 16, 1.5, 16, 16, 16, 16, .4]);
  // the power behind a unit of fuel: the electrolyser makes h2+o2 units from one water, the mixer keeps the number of units
  const calc = await gas(`const E=(await import('/js/electro.js')).SPLIT,m=X.MIXER,d=Q.XDEF.xgasfurnace,gasKWh=E.kw/60/E.water/(E.h2+E.o2),mixKWh=m.kw/60/m.rate,el=D.MACH.furnace.kw*D.MACH.furnace.t/60;return [gasKWh+mixKWh,(gasKWh+mixKWh)*d.fuel,(gasKWh+mixKWh)*d.fuel/el,d.t,d.kw,Object.keys(d.make).join()===Object.keys(D.MACH.furnace.make).join()]`);
  ok('an item costs about a tenth more power than an electric one, counted back through mixer and electrolyser', [near(calc[0], .35), near(calc[1], .4375), calc[2] > 1.05 && calc[2] < 1.15, ...calc.slice(3)], [true, true, true, 4, 0, true]);
  ok('the Field Guide gives the numbers of the game', await gas(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' '),t=f('how:Gas furnace');return [/4 min and 1.25 units of fuel mixture/.test(t),/takes 16 min and 1.5 kW/.test(t),/enough for 80 items/.test(t),/Burns 1.25 units of fuel mixture and takes 4 min/.test(f('rec:xgasfurnace')),/Gas furnace Nothing/.test(f('how:What uses power')),/Furnace 1.5 kW/.test(f('how:What uses power')),/comes later/.test(f('how:Mixing and filtering gases')),l.filter(e=>/undefined|NaN/.test(e.h)).map(e=>e.id),l.filter(e=>/8 min each|8 min each/.test(e.h)&&/urnace/.test(e.h)).map(e=>e.id)]`), [true, true, true, true, true, true, false, [], []]);
  ok('one mixer feeds six and an electrolyser one, as the guide says', await gas(`const E=(await import('/js/electro.js')).SPLIT,r=1.25/4;return [Math.floor(X.MIXER.rate/r),Math.floor(E.water*(E.h2+E.o2)/r)]`), [6, 1]);

  // ---- built, piped and used the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop', B = `gm.touchy=${finger};`;
    const look = async (x, y) => { await ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;gm.ptr=null`); await sleep(60); await press(await spot(x, y), finger); };
    const open = async id => { const [x, y] = await ev(`const r=W.obj('g${id}');return [r.x+r.w/2,r.y+r.h/2]`); await ev(`gm.wire=null;U.panel(null)`); await look(x, y); await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); };
    const port = async id => { const [x, y] = await ev(`const G=await import('/js/gas.js');return G.portAt('${id}')`); await look(x + .5, y + .5); };
    await farm(ROOMS, WALL, `${B}S.tech.gas=S.tech.electro=S.tech.gasmix=S.tech.gasfurnace=1;S.les={};${T(1, 110, { fuel: 60 })}W.relayout();S.bag={xgasfurnace:1,gpipe:3,iron:6}`);
    await hit('#bbuild'); await hit('[data-place="xgasfurnace"]'); await shot(`f-ghost-${who}`);
    ok(`${who}: the ghost starts on a free spot inside`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, true]);
    await ev(`Object.assign(gm.NEW,{x:${X0 + 69},y:${Y0 + 14}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='xgasfurnace'))`);
    const f = await ev(`return S.objs.find(o=>o.k==='xgasfurnace').id`);
    await open(f); ok(`${who}: it stands without a cable and says what it misses`, await gas(`return [W.plugs(o(${f})),/Fuel mixture required\\. Connect a gas pipe/.test(document.querySelector('#machine').innerText),document.querySelector('#mtitle').innerText.includes('Gas furnace')]`), [false, true, true]); await shot(`f-nopipe-${who}`);
    await hit('[data-x="gasAdd:fuel"]'); await port('g1:io'); await ev(`run(30,()=>S.gasPipes.length)`); ok(`${who}: its inlet is piped to the tank`, await ev(`return S.gasPipes`), [[`g${f}:fuel`, 'g1:io']]);
    await open(f); await hit('[data-x="xfeed"]'); await gas(`go(10)`); await ev(`U.hud()`); await sleep(150); await shot(`f-window-${who}`);
    ok(`${who}: Add all puts the ore in and the window shows fuel, flow and what it makes`, await gas(`const t=win(${f});return [/Making iron plate, 4 min each/.test(t),/Fuel [^%]*\\d+%/.test(t),/of 100 units/.test(t),/units\\/(min|h)/.test(t),/Enough for \\d+ items\\. It burns 1.25 units/.test(t),/No power|undefined|NaN/.test(t),o(${f}).out.ironbar>=2]`), [true, true, true, true, true, false, true]);
    ok(`${who}: every button is big enough for a finger`, await ev(`return [...document.querySelectorAll('#machine button')].filter(b=>b.offsetParent).map(b=>[b.innerText,b.getBoundingClientRect().height]).filter(b=>b[1]<43.5)`), []);
    await gas(`go(30)`); await hit('[data-x="xoutbag"]'); ok(`${who}: Take all gives the six plates`, await ev(`return S.bag.ironbar`), 6);
    await ev(`U.panel(null);gm.panned=true;const r=W.item('g${f}');gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); const p = await spot(...await ev(`const r=W.item('g${f}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120);
    const menu = await text('#ctx'); await shot(`f-menu-${who}`); ok(`${who}: the menu gives status and fuel`, [/^Gas furnace/.test(menu), /Waiting/.test(menu), /Enough for \d+ items/.test(menu), /undefined|NaN|kW/.test(menu)], [true, true, true, false]);
    ok('picking it up gives the pipe back', await gas(`U.hideCtx();o(${f}).inv.iron=1;U.use('g${f}','take');const a=!!o(${f});o(${f}).inv={};U.use('g${f}','take');return [a,!!o(${f}),S.bag.xgasfurnace,S.bag.gpipe,S.gasPipes.length]`), [true, false, 1, 3, 0]);
    await ev(`U.hideCtx();S.les.gasfurnace=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='gas furnace';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:les:gasfurnace"]'); await shot(`f-guide-${who}`); const lesson = await text('#helppage');
    ok(`${who}: the lesson is written for this device`, [lesson.includes(finger ? 'Tap it' : 'Click it'), /nothing is lost/.test(lesson), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- time, fuel and power ----
  await lab(...oven({ fuel: 50 }, { iron: 5, silicon: 1 })); ok('4 s and 1.25 units for each item, one kind after the other', await gas(`go(4);const a=${state};go(20);return [a,${state}]`), [['Making iron plate', { iron: 4, silicon: 1 }, { ironbar: 1 }, 0, { fuel: 48.75 }], ['Waiting for iron, copper, silicon or quartz sand', {}, { ironbar: 5, wafer: 1 }, 0, { fuel: 42.5 }]]);
  await lab(...oven({ fuel: 50 }, { iron: 8 })); const used = await gas(`return [go(10),gm.draws.furnace||0]`); await lab(...oven({ fuel: 50 })); ok('it draws no electricity, idle or not', await gas(`return [go(10),gm.draws.furnace||0]`), used);
  await lab(...oven({ fuel: 50 }, { iron: 8 })); ok('a blackout does not touch it, and it does not say No power', await gas(`go(8,.05,0);const t=win(1);return [gm.lampsOff,o(1).out,/No power/.test(t),Z.burnState(o(1))]`), [true, { ironbar: 2 }, false, 'Making iron plate']);
  ok('low power neither', await gas(`for(let i=0;i<160;i++){calm(5);gm.pace=.3;Z.burnFuel(.05);}return o(1).out`), { ironbar: 4 });
  await lab(...oven({ fuel: 50 }, { iron: 8 }), `S.objs.push({id:3,k:'xfurnace',big:0,x:${X0 + 90},y:${Y0 + 14},w:16,h:14,e:0,dust:0,inv:{iron:8},out:{},prog:0});S.nid=4;W.relayout();`);
  ok('beside an electric furnace it makes four for one', await gas(`go(16.2);return [o(1).out.ironbar,o(3).out.ironbar,r6(gm.draws.furnace*60)]`), [4, 1, 1.5]);

  // ---- running out and other gases ----
  await lab(...oven({ fuel: 3 }, { copper: 4 })); ok('without fuel the item waits with its progress, and goes on after', await gas(`go(20);const a=${state};go(60);const b=r6(o(1).prog);o(2).gas={fuel:10};go(1.6);return [a,b,${state}]`), [['Fuel mixture required. Its tank is empty', { copper: 2 }, { copperbar: 2 }, .4, {}], .4, ['Making copper ingot', { copper: 2 }, { copperbar: 2 }, .8, { fuel: 9.5 }]]);
  const why = [
    [{ h2: 50 }, 'Fuel mixture required. This pipe contains hydrogen. Connect a gas mixer'],
    [{ o2: 50 }, 'Fuel mixture required. This pipe contains oxygen. Connect a gas mixer'],
    [{ h2: 40, o2: 20 }, 'Fuel mixture required. This pipe contains hydrogen. Connect a gas mixer'],
    [{ fuel: 40, o2: 20 }, 'Fuel mixture required. There is oxygen in it. Filter that out first'],
    [{ o2: .5 }, 'Fuel mixture required. Only a leftover of another gas is there'],
    [null, 'Fuel mixture required. Its tank is empty'],
  ];
  for (const [g, t] of why) { await lab(...oven(g, { iron: 2 })); ok('waits: ' + t, await gas(`go(5);return [Z.burnState(o(1)),o(1).prog,mix(o(1).inv),has(2)]`), [t, 0, { iron: 2 }, g || {}]); }
  await lab(oven(null, { iron: 2 })[0], []); ok('waits without a pipe', await gas(`go(5);return Z.burnState(o(1))`), 'Fuel mixture required. Connect a gas pipe to a tank that holds it');
  await lab(dev(1, 'xgasfurnace', 8, 12, { inv: { iron: 2 } }) + dev(2, 'xgasfurnace', 60, 12), [['g1:fuel', 'g2:fuel']]); ok('waits without a tank', await gas(`go(5);return Z.burnState(o(1))`), 'Fuel mixture required. There is no gas tank on its pipe');
  await lab(...oven({ fuel: 40, o2: 1 }, { iron: 2 })); ok('a leftover of another gas does no harm and stays behind', await gas(`go(9);return ${state}`), ['Waiting for iron, copper, silicon or quartz sand', {}, { ironbar: 2 }, 0, { fuel: 37.5, o2: 1 }]);
  await lab(...oven({ fuel: 40 }, { iron: 2 }, {}, { only: 'fuel' })); ok('a tank reserved for fuel works', await gas(`go(4);return [o(1).out.ironbar,has(2)]`), [1, { fuel: 38.75 }]);
  await lab(...oven({ fuel: 40 }, { iron: 8 }, { out: { ironbar: 8 } })); ok('with a full output it burns nothing after the item is done', await gas(`const O=await import('/js/belts.js');while(!O.outFull(o(1).out,'ironbar',1))o(1).out.ironbar++;const n=o(1).out.ironbar;go(30);const a=[Z.burnState(o(1)),o(1).out.ironbar-n,o(1).prog,has(2)];o(1).out={};go(.1);return [a,o(1).out]`), [['Output is full. Take something out', 0, 1, { fuel: 38.75 }], { ironbar: 1 }]);
  await lab(...oven({ fuel: 40 }, { iron: 8 }), `S.objs.push({...S.objs[0],id:3,x:${X0 + 90},inv:{iron:8},out:{}});S.gasPipes.push(['g3:fuel','g2:io']);S.objs[1].gas={fuel:2.5};S.nid=4;W.relayout();`); ok('two on one tank share what there is', await gas(`go(60);return [r6((o(1).out.ironbar||0)+(o(3).out.ironbar||0)+o(1).prog+o(3).prog),has(2)]`), [2, {}]);

  // ---- from water to plates ----
  await lab(dev(1, 'xgasfurnace', 8, 12, { inv: { iron: 8 }, out: {}, prog: 0 }) + T(2, 60, null) + dev(3, 'gmixer', 90, 12, { on: 1 }) + T(4, 124, { h2: 8 }) + T(5, 144, { o2: 4 }), [['g1:fuel', 'g2:io'], ['g3:fuel', 'g2:io'], ['g3:h2', 'g4:io'], ['g3:o2', 'g5:io']]);
  ok('the gas of one water makes 9.6 items through the mixer', await gas(`o(1).inv.iron=12;go(60);return [o(1).out.ironbar,r6(o(1).prog),all()]`), [9, .6, {}]);

  // ---- belts ----
  // chest 3, hatch, three belts, hatch, furnace 1, hatch, belt, hatch, chest 4
  await lab(...oven({ fuel: 100 }, {}, { x: X0 + 64, y: Y0 + 10 }), `S.objs[1].x=${X0 + 64};S.objs[1].y=${Y0 + 36};S.objs.push({id:3,k:'chest',big:0,x:${X0 + 8},y:${Y0 + 16},w:D.SIZE.chest[0],h:D.SIZE.chest[1],e:0,dust:0,items:{iron:70}},{id:4,k:'chest',big:0,x:${X0 + 112},y:${Y0 + 16},w:D.SIZE.chest[0],h:D.SIZE.chest[1],e:0,dust:0,items:{}});S.nid=5;
    const hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};};hat('48,40','hout',0);for(const x of [49,50,51])S.belts[x+',40']=0;hat('52,40','hin',0);hat('56,40','hout',0);S.belts['57,40']=0;hat('58,40','hin',0);S.tech.belt=S.tech.hatch=1;W.relayout();`);
  ok('plain hatches and one belt on each side keep up with it: 15 items a minute', await gas(`go(30);const a=o(4).items.ironbar||0;go(120);const b=(o(4).items.ironbar||0)-a;let gap=0;for(let i=0;i<600;i++){calm();M.sim(.05);if(!Z.burnWorks(o(1)))gap++;}return [b,gap]`), [30, 0]);
  ok('a hatch says why its furnace stands still', await gas(`const B=await import('/js/belts.js');o(2).gas={};go(5);const p=B.portAt('55,40');return p.why`), 'Gas furnace: Fuel mixture required. Its tank is empty');
  ok('in a blackout it goes on with what is in it, and its hatches do not say it has no power', await gas(`const B=await import('/js/belts.js');o(2).gas={fuel:50};go(8,.05,0);return [B.portAt('55,40').free,Z.burnState(o(1))]`), [true, 'Making iron plate']);

  // ---- data link, Keep making and Keep in stock ----
  const net = (fuel, more = '') => lab(...oven(fuel, {}, { x: X0 + 8 }), `S.tech={...S.tech,digital:1,dataio:1,dlink:1,stock:1,asks:1};const K=await import('/js/mach-link.js'),N=await import('/js/datanet.js');
    S.objs.push({id:11,k:'dctrl',x:${X0 + 8},y:${Y0 + 36},w:16,h:16},{id:12,k:'drack',x:${X0 + 30},y:${Y0 + 36},w:16,h:16,bays:[1,null,null,null]},{id:13,k:'dterm',x:${X0 + 90},y:${Y0 + 36},w:16,h:12});S.nid=30;S.drives={1:{tier:'disk1',items:{iron:20}}};S.nextDrive=2;S.keep=[];S.asks=[];S.mlinks=[K.newLink(20,'g1')];S.wires=[['g11','base']];S.dataLinks=[['g11','g12'],['g12','g13'],['g12','g20']];${more}W.relayout();N.relinkData();`);
  await net({ fuel: 50 }); ok('a data link brings the ore and stores the plates', await gas(`S.mlinks[0].feed='iron';go(45);const d=S.drives[1].items;return [d.ironbar>=9,(d.iron||0)+(d.ironbar||0)+(o(1).inv.iron||0)+(o(1).out.ironbar||0)]`), [true, 20]);
  await net({ fuel: 50 }); ok('Keep in stock counts it as a furnace', await gas(`const L=await import('/js/keep.js');go(.1);L.setKeep(o(13),'ironbar',5);go(40);return S.drives[1].items`), { iron: 15, ironbar: 5 });
  await net(null); ok('without fuel it gets no work, and the terminal says so', await gas(`const L=await import('/js/keep.js');go(.1);L.setKeep(o(13),'ironbar',5);go(5);return [S.drives[1].items,gm.keepSay.get(S.keep[0].id).t]`), [{ iron: 20 }, 'No furnace with power or fuel']);
  await net(null, `S.objs.push({id:14,k:'xfurnace',x:${X0 + 120},y:${Y0 + 12},w:16,h:14,inv:{},out:{},prog:0});S.mlinks.push(K.newLink(21,'g14'));S.dataLinks.push(['g13','g21']);`); ok('an electric furnace then does it alone', await gas(`const L=await import('/js/keep.js');go(.1);L.setKeep(o(13),'ironbar',2);go(45);return [S.drives[1].items,o(1).inv]`), [{ iron: 18, ironbar: 2 }, {}]);

  // ---- nothing lost, frame rates, away ----
  await lab(''); ok('40 random runs lose no ore, no item and no fuel', await gas(`let z=11;const rnd=n=>{z=(z*1103515245+12345)%2147483648;return Math.floor(z/2147483648*n);},bad=[];
    for(let r=0;r<40;r++){S.objs=[];${oven({}, {})[0]}S.gasPipes=[['g1:fuel','g2:io']];const f=1+rnd(300)/10,ore={iron:rnd(9),copper:rnd(9),qsand:rnd(5)};o(1).inv={...ore};o(2).gas={fuel:f};W.relayout();let gone=0;
      for(let i=0;i<25;i++){go(1+rnd(9),[1/144,1/60,.05,1][rnd(4)],rnd(3)?20:0);if(!rnd(5)&&S.gasPipes.length)G.cutPipes(S.gasPipes);else if(!S.gasPipes.length)G.joinPorts('g1:fuel','g2:io');
        const items=Object.values(o(1).out).reduce((a,v)=>a+v,0),left=Object.values(o(1).inv).reduce((a,v)=>a+v,0),all0=ore.iron+ore.copper+ore.qsand;if(items+left!==all0)bad.push(['items',r,i]);if(Math.abs((o(2).gas?.fuel||0)+(items+(left?o(1).prog:0))*1.25-f)>1e-5)bad.push(['fuel',r,i,o(2).gas,items,o(1).prog,f]);}
      if(bad.length>3)break;}return bad`), []);
  const ends = []; for (const dt of [1 / 144, 1 / 60, .05, .37, 1]) { await lab(...oven({ fuel: 30 }, { iron: 40 })); ends.push(await gas(`go(37,${dt});return [o(1).out.ironbar,has(2).fuel]`)); }
  ok('frames of any length make as much', ends.every(e => e[0] === 9 && near(e[1], 30 - 37 / 4 * 1.25, .06)) || ends);
  await lab(...oven({ fuel: 60 }, { iron: 64 })); const away = await gas(`calm();M.catchUp(8*3600);return ${state}`);
  await lab(...oven({ fuel: 60 }, { iron: 64 })); ok('eight hours away: it works on until the fuel is gone, the same as in play', away, await gas(`go(8*3600,1);return ${state}`)); ok('and that is 48 items for 60 units', [away[2], away[4]], [{ ironbar: 48 }, {}]);

  // ---- saving ----
  await lab(...oven({ fuel: 30 }, { iron: 5 }), `gm.paused=false;`); await gas(`go(6);gm.paused=true;`); const was = await gas(`return ${state}`); await reload(); await ev(`gm.paused=true`); const back = await gas(`return ${state}`);
  ok('a half-done item, its fuel and its pipe come back', [back[0], back[2], was[3] >= .5, back[3] >= was[3], await ev(`return S.gasPipes`)], ['Making iron plate', { ironbar: 1 }, true, true, [['g1:fuel', 'g2:io']]]);
  const file = f => readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8');
  // v276.json was made by version 276 itself: 6 of the 16 half steps of an item done in the furnace of the station, of the shelter and in a loose one
  ok('a farm of version 276 keeps its half-done items, in all three furnaces', await ev(`const d=${file('v276')},s=V.merge(JSON.parse(JSON.stringify(d)));return [s.v,[s.prog.furnace,s.sh.prog.furnace,s.objs.find(o=>o.id===3).prog].map(v=>+v.toFixed(6)),JSON.stringify([s.fin,s.fout,s.sh.fin,s.objs.map(o=>[o.inv,o.out,o.gas,o.only]),s.gasPipes])===JSON.stringify([d.fin,d.fout,d.sh.fin,d.objs.map(o=>[o.inv,o.out,o.gas,o.only]),d.gasPipes])]`), [7, [.375, .375, .375], true]);
  await load(); await ev(`gm.slots={1:JSON.stringify({...${file('v276')},last:Date.now()})}`); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await ev(`gm.paused=true`);
  ok('and finishes them after the rest of 16 seconds', await gas(`const l=()=>[S.fout.ironbar,S.sh.fout.wafer||0,o(3).out.glass],p=[S.prog.furnace,S.sh.prog.furnace,o(3).prog],n=Math.round((1-p[0])*16/.05);for(let i=0;i<n-3;i++){calm();M.sim(.05);}const a=l();for(let i=0;i<6;i++){calm();M.sim(.05);}return [p.every(v=>v>=.375&&v<.6),a,l()]`), [true, [2, 0, 1], [3, 1, 2]]);
  for (const f of ['v187', 'v206', 'v219']) ok(`a farm from ${f} opens, with nothing changed for it`, await ev(`const d=${file(f)},s=V.merge(JSON.parse(JSON.stringify(d)));return [s.v,s.objs.length===d.objs.length,s.objs.filter(o=>o.k==='xgasfurnace').length,JSON.stringify(s.objs.map(o=>o.prog??null))===JSON.stringify(d.objs.map(o=>o.prog??null))]`), [7, true, 0, true]);
  await lab(''); ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S));s.objs=[{id:1,k:'xgasfurnace',x:400,y:320,w:3,h:3,inv:{iron:2},out:{},prog:'x',pick:'iron',gas:{h2:4}},{id:2,k:'xgasfurnace',x:440,y:320,w:3,h:3,prog:7}];s.gasPipes=[['g1:fuel','g2:fuel'],['g1:nope','g2:fuel']];const m=V.merge(s);S.objs=m.objs;S.gasPipes=m.gasPipes;W.relayout();go(5);const q=m.objs;return [q.map(o=>[o.w,o.h,o.gas||null,o.pick||null,Number.isFinite(o.prog)&&o.prog>=0&&o.prog<=1]),m.gasPipes,q[0].inv]`), [[[24, 16, null, null, true], [24, 16, null, null, true]], [['g1:fuel', 'g2:fuel']], { iron: 2 }]);

  // ---- the window at the sizes of tests/field-guide.mjs ----
  const tight = [];
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await screen(w, h, !!phone); await lab(...oven({ h2: 30, o2: 9 }, { iron: 5 }), `S.bag={dlink:1,gpipe:2,iron:3};gm.touchy=${!!phone};`);
    const bad = await gas(`go(1);win(1);const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect());return [r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight,p.scrollWidth>p.clientWidth+1,[...p.querySelectorAll('button')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<43.5)).map(e=>e.outerHTML.slice(0,90)).join(),[...p.querySelectorAll('button')].some(e=>e.scrollWidth>e.clientWidth+1)]`); if (bad.some(Boolean)) tight.push([w, h, bad]);
    if (w === 320 || w === 844) await shot(`f-why-${w}`);
  }
  ok('its window fits every screen, with buttons for a finger', tight, []);

  // ---- pictures ----
  if (shots) {
    const F = (id, x, inv, more = {}) => dev(id, 'xgasfurnace', x, 14, { inv, out: {}, prog: 0, ...more });
    const scene = [F(1, 6, { iron: 8 }) + T(2, 38, { fuel: 70 }, { only: 'fuel' }) + F(3, 66, { iron: 4 }) + T(4, 98, { h2: 40 }) + F(5, 122, { copper: 4 }, { out: { copperbar: 512 }, prog: 1 }) + T(6, 152, { fuel: 30 }) + `S.objs.push({id:7,k:'xfurnace',big:0,x:${X0 + 6},y:${Y0 + 38},w:16,h:14,e:0,dust:0,inv:{iron:4},out:{},prog:0});S.nid=8;`, [['g1:fuel', 'g2:io'], ['g3:fuel', 'g4:io'], ['g5:fuel', 'g6:io']]];
    for (const [w, h, phone] of [[1440, 900, 0], [390, 844, 1]]) { await screen(w, h, !!phone); await lab(...scene, `gm.touchy=${!!phone};`); await zoom(phone ? 2 : 5); await gas(`go(6);Object.assign(M.P,{x:${X0 + 90},y:${Y0 + 48}});gm.panned=true;gm.camX=${X0 + (phone ? 40 : 90)}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;U.panel(null);U.hud()`); await sleep(1500); await shot(`f-scene-${phone ? 'phone' : 'desktop'}`); }
    await screen(1440, 900, false); await ev(`S.tech={...S.tech};gm.paused=true;U.panel('tech');U.hud()`).catch(() => 0); await sleep(200); await shot('f-tree');
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
