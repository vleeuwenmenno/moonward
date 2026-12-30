// Liquid fuel, in headless Chromium: the projects, the liquefier, cryogenic tanks, cooling, the grace period and boil-off live and away, cold and warm pipes, the forecast and its warnings, saving, building by mouse and finger, windows and pictures.
// node tests/cryo.mjs [screenshot folder]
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
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gvent: [12, 10], liquefier: [24, 16], cryotank: [26, 18], cryotankl: [40, 24], solar: [25, 16], bat: [16, 14], xfurnace: [18, 14] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
// Liquefier 1 between gas tank 2 inside and cryogenic tank 3 outside, for liquid hydrogen. Battery 30; rtg: that many large RTGs of 12 kW
const PIPES = [['g2:io', 'g1:in'], ['g1:out', 'g3:io']];
const plant = ({ liq = {}, h = 100, cold = {}, more = '', gasPipes = PIPES, wires = [['base', 'g30'], ['base', 'g3']], tech = '' } = {}) => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.cryo=1;${tech}gm.paused=true;S.up.brush=1;S.les={};${dev(1, 'liquefier', 60, 12, { on: 1, ...liq })}${dev(2, 'gtank', 40, 14, h ? { gas: { h2: h } } : {})}${dev(3, 'cryotank', 60, -40, { only: 'lh2', ...cold })}${dev(30, 'bat', 120, 76)}${more}S.wires=${JSON.stringify(wires)};S.gasPipes=${JSON.stringify(gasPipes)};W.relayout();`);
const KIT = `const G=await import('/js/gas.js'),C=await import('/js/cryo.js'),K=await import('/js/pad-reserve.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,held=id=>r6(Object.values(o(id)?.gas||{}).reduce((a,n)=>a+n,0)),fuel=()=>r6(K.LIQUIDS.reduce((a,k)=>a+K.inReserve(k),0)),
  charge=p=>{const c=D.powerCap();S.power=p;S.core=p*20/c;for(const q of S.objs)if(q.k==='bat')q.e=p*D.capOf(q)/c;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;},
  step=(dt=.05)=>{S.air=S.bar=S.setbar=1;M.sim(dt);},go=(s,dt=.05,f)=>{for(let i=0,n=Math.round(s/dt);i<n;i++){f?.(i);step(dt);}},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};`;
const gas = code => ev(KIT + code);
try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- projects, recipes and words ----
  ok('two projects in Tier 3, after Advanced materials', await ev(`return ['cryo','insul'].map(k=>[D.TECH[k][0],D.TECH[k][1],D.TECH[k][3],D.TECH[k][5]])`), [['Industry', 3, ['alloys'], 'Liquid fuel'], ['Industry', 3, ['cryo'], 'Better insulation']]);
  ok('every table knows the three machines, under Gas', await ev(`return ['liquefier','cryotank','cryotankl'].map(k=>[!!(D.ITEMN[k]&&D.INFO[k]&&D.PART[k]&&D.SIZE[k]&&D.canPlace(k)&&D.STK[k]),D.SPR[k].length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c])),D.ONE.includes(k),D.buildCat(k),D.gatesOf(k),D.known(k)])`), Array(3).fill([true, true, true, 'Gas', ['cryo'], false]));
  ok('they are made with ceramics and hardened steel', await ev(`return ['liquefier','cryotank','cryotankl'].map(k=>{const c=D.RECIPES.find(r=>r[0]===k)[3][0];return c.steel>0&&c.ceramic>0})`), [true, true, true]);
  ok('the Field Guide has no gaps', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat();return [l.some(e=>e.id==='how:Liquid fuel'),l.filter(e=>/undefined|NaN/.test(e.h)&&/cryogenic|liquefier/i.test(e.h)).map(e=>e.id)]`), [true, []]);

  // ---- amounts ----
  await plant(); ok('one unit of gas becomes one unit of liquid, half a unit a second, for 8 kW', await gas(`charge(70);go(60);return [held(2),held(3),r6(gm.draws.liquefier*60),r6(gm.draws.cryo*60),C.liqState(o(1)),C.coldState(o(3))]`), [70, 30, 8, 2, 'Making liquid hydrogen', 'Cooling works']);
  ok('to the last bit', await gas(`charge(70);go(200);return [held(2),held(3),o(2).gas??null,C.liqState(o(1))]`), [0, 100, null, 'Waiting for hydrogen']);
  for (const dt of [1 / 144, 1 / 60, 1]) { await plant({ h: 90 }); ok(`nothing is lost or made in steps of ${dt.toFixed(3)}`, await gas(`charge(70);let bad=0;go(100,${dt},()=>{if(Math.abs(G.gasIn('g2:io')+G.gasIn('g3:io')-90)>1e-9)bad++;});return [bad,held(3)]`), [0, 50]); }
  await plant({ h: 50 }); ok('slower on low power, with the same amounts', await gas(`charge(70);S.power=7.5;S.objs.find(q=>q.id===30).e=5;S.core=2.5;go(10);return [gm.pace<1,held(3)<5&&held(3)>0,r6(held(2)+held(3))]`), [true, true, 50]);
  await plant({ cold: { gas: { lh2: 990 } } }); ok('it stops at a full tank and says so', await gas(`charge(70);go(60);return [held(3),held(2),C.liqState(o(1))]`), [1000, 90, 'The tank for liquid hydrogen is full']);
  await plant({ cold: { only: 'lo2' } }); ok('the wrong gas for the tank stays gas', await gas(`charge(70);go(20);return [held(2),held(3),C.liqState(o(1))]`), [100, 0, 'There is hydrogen at the gas inlet, and the cold tank is for liquid oxygen']);
  await plant({ h: 0, cold: { only: 'lo2' }, more: `S.objs[1].gas={o2:60};${dev(4, 'gvent', 24, 18, { keep: 25 })}`, gasPipes: [...PIPES, ['g2:io', 'g4:in']] }); ok('oxygen for the air stays', await gas(`charge(70);let low=0;go(300,.05,()=>{const c=held(3);if(c>low)low=c,o.at=held(2);});return [o.at>=24.9&&o.at<25.1,C.liqState(o(1))]`), [true, 'The rest is kept for the air in your base']);
  for (const [name, o, want] of [['no cold tank', { gasPipes: [PIPES[0]] }, 'Needs a gas pipe on the cold outlet'], ['no gas pipe', { gasPipes: [PIPES[1]] }, 'Needs a gas pipe on the gas inlet'], ['off', { liq: { on: 0 } }, 'Switched off']]) { await plant(o); ok(name, await gas(`charge(70);go(5);return [C.liqState(o(1)),gm.draws.liquefier||0]`), [want, 0]); }
  await plant(); ok('no power: it says so and starts again by itself', await gas(`charge(0);go(5);const a=C.liqState(o(1));charge(70);go(5);return [a,held(3)>1]`), ['Waiting for power', true]);

  // ---- cooling, grace and boil-off ----
  const cold = (n, more = {}) => ({ h: 0, liq: { on: 0 }, cold: { gas: { lh2: n }, ...more } });
  await plant({ ...cold(0) }); ok('an empty tank uses no power', await gas(`charge(70);go(5);return [gm.draws.cryo||0,C.coldState(o(3))]`), [0, 'Empty, so it needs no cooling']);
  await plant(cold(1000)); ok('with power nothing is lost in ten days', await gas(`let bad=0;for(let i=0;i<14400;i++){if(i%60===0)charge(70);step(1);if(o(3).heat)bad++;}return [held(3),bad]`), [1000, 0]);
  await plant(cold(1000)); ok('a blackout shorter than the grace costs nothing', await gas(`gm.away=true;charge(0);go(359,1);const a=[held(3),Math.round(o(3).heat)];charge(70);go(130,1);gm.away=false;return [...a,held(3),o(3).heat??0]`), [1000, 359, 1000, 0]);
  await plant({ ...cold(1000), wires: [['base', 'g30']] }); ok('without a cable it warms up too, and says what it needs', await gas(`charge(70);go(420,1);return [held(3),C.coldState(o(3))]`), [990, 'Needs a power cable. It boils off']);
  const dark = [];
  for (const [dt, away] of [[1 / 60, 0], [.05, 0], [1, 0], [1, 1], [7, 0]]) { await plant(cold(1000)); dark.push(await gas(`gm.away=${!!away};S.t=D.DAY;for(let t=0;t<D.DAY-1e-6;t+=${dt}){charge(0);step(Math.min(${dt},D.DAY-t));}gm.away=false;return o(3).gas.lh2`)); }
  ok('a whole night without any power costs 6% of what is in it, the same in every step, live and away', dark.map(v => near(v, 1000 * .99 ** 6, 1e-3)), Array(5).fill(true));
  await plant({ ...cold(1000), tech: 'S.tech.insul=1;' }); ok('Better insulation: nothing in 12 hours, and then half as much', await gas(`for(let t=0;t<720;t++){charge(0);step(1);}const a=held(3);for(let t=0;t<60;t++){charge(0);step(1);}return [a,held(3)]`), [1000, 995]);
  await plant(cold(1000)); ok('coming back after the longest time away without power never finds an empty tank', await gas(`charge(0);S.wires=[];W.relayout();const l=M.catchUp(28800);return [held(3)>5,l.some(t=>/of liquid fuel boiled off/.test(t)),r6(held(3)+o(3).gone)]`), [true, true, 1000]);
  await plant({ ...cold(500), more: dev(4, 'cryotank', 100, -40, { only: 'lh2', gas: { lh2: 500 } }), gasPipes: [['g3:io', 'g4:io']], wires: [['base', 'g30'], ['base', 'g3'], ['g3', 'g4']] }); ok('two joined tanks stay level and add up while they boil off', await gas(`for(let t=0;t<480;t++){charge(0);step(1);}return [held(3)===held(4),+(held(3)+held(4)+o(3).gone+o(4).gone).toFixed(4)]`), [true, 1000]);
  await plant(cold(1000)); ok('cooling is a machine: it stops at the last kWh for the air, and the air goes on', await gas(`charge(5.9);step();return [gm.draws.cryo,gm.draws.air>0,C.coldState(o(3))]`), [0, true, 'No power. It is warming up']);

  // ---- pipes ----
  await plant({ more: dev(4, 'gvalve', 90, 14) + dev(5, 'gpump', 120, 14) + dev(6, 'cryotank', 100, -40, { only: 'lo2' }) + dev(7, 'gfilter', 104, 0), gasPipes: [PIPES[1], ['g3:io', 'g4:a']] });
  const NO = 'Liquid and gas need pipes of their own. A liquefier goes in between';
  ok('gas and liquid never share a pipe, also not through a closed valve or a pump', await gas(`return [['g2:io','g3:io'],['g2:io','g4:b'],['g2:io','g1:out'],['g3:io','g7:in']].map(l=>G.gasWhy(...l))`), Array(4).fill(NO));
  ok('a valve and a pump can carry liquid', await gas(`return [G.gasWhy('g4:b','g5:in'),G.gasWhy('g2:io','g5:out',[['g4:b','g5:in']])]`), ['', NO]);
  ok('two liquids stay apart', await gas(`return G.gasWhy('g3:io','g6:io')`), 'Cryogenic tank #3 is reserved for liquid hydrogen, not liquid oxygen');
  ok('an ordinary tank takes no liquid, and a full cold tank keeps its own', await gas(`o(3).gas={lh2:5};return [G.reserve(o(2),'lh2'),G.reserve(o(3),''),G.reserve(o(3),'lo2'),G.reserve(o(6),'lh2'),o(6).only]`), ['Liquids need a cryogenic tank', 'This tank is for one liquid', 'It holds liquid hydrogen. Take that out first', '', 'lh2']);

  // ---- the forecast ----
  await plant(cold(1000)); ok('it warns before tanks boil off, about right', await gas(`S.t=D.DAY+10;charge(12);S.wires.push();step();const f=M.forecast(),t=C.boilText(f);let at=null;for(let s=0;s<D.CYCLE;s++){step(1);if(at===null&&o(3).gone)at=s;}return [Math.abs(f.boil.n-o(3).gone)<1.5,Math.abs(f.boil.at-at)<15,/will boil off in the coming day, starting in/.test(t)]`), [true, true, true]);
  await plant({ ...cold(1000), more: `S.objs.push({id:31,k:'rtg',big:1,x:${X0 + 90},y:${Y0 + 76},w:24,h:16,e:0,dust:0});`, wires: [['base', 'g30'], ['base', 'g3'], ['g30', 'g31']] }); ok('and is quiet when there is enough', await gas(`charge(60);step();return [M.forecast().boil.n,C.boilText(M.forecast())]`), [0, '']);
  await plant(cold(1000)); ok('the main menu says it when you leave', await gas(`S.t=D.DAY+10;charge(12);step();const N=await import('/js/menu.js');N.leaveToMenu();const t=document.querySelector('#menu').innerText;N.hideMenu();gm.started=true;return /of liquid fuel will boil off/.test(t)`), true);

  // ---- saving and picking up ----
  await plant(cold(700, { heat: 200 })); ok('picked up, it keeps its liquid, how warm it is and what it is for', await gas(`S.bag={};U.use('g3','take');const k=JSON.parse(JSON.stringify(S.gasKept));const n={id:77,k:'cryotank',x:0,y:0,w:26,h:18};G.takeKeptGas(n);return [k,n.gas,n.only,n.heat,S.gasKept]`), [[{ k: 'cryotank', gas: { lh2: 700 }, only: 'lh2', heat: 200 }], { lh2: 700 }, 'lh2', 200, []]);
  await plant(cold(700, { heat: 200 })); await reload(); await ev(`gm.paused=true`); ok('the same after saving and loading', await gas(`return [held(3),o(3).only,o(3).heat>100,S.gasPipes.length,S.v]`), [700, 'lh2', true, 2, 7]);
  ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S));Object.assign(s.objs.find(q=>q.id===3),{only:'h2',heat:'x',gone:-3,gas:{h2:5,lh2:9e9}});s.objs.find(q=>q.id===2).gas={h2:4,lh2:5};s.gasPipes.push(['g2:io','g3:io']);const m=V.merge(s),a=m.objs.find(q=>q.id===3),b=m.objs.find(q=>q.id===2);return [a.only,a.heat??null,a.gone??null,Object.keys(a.gas),a.gas.lh2<=1000,b.gas,m.gasPipes.length]`), ['lh2', null, null, ['lh2'], true, { h2: 4 }, 2]);
  for (const f of ['v219', 'v276']) ok(`a farm from ${f} opens with nothing changed`, await ev(`const d=${JSON.stringify(JSON.parse(readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8')))},s=V.merge(JSON.parse(JSON.stringify(d)));return [s.v,s.objs.length===d.objs.length,!!s.reserve]`), [7, true, false]);

  // ---- built the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await farm(ROOMS, WALL, `gm.touchy=${finger};S.tech.gas=S.tech.electro=S.tech.cryo=1;S.les={};${dev(30, 'bat', 120, 76)}${dev(2, 'gtank', 40, 14, { gas: { h2: 90 } })}S.wires=[['base','g30']];W.relayout();S.bag={liquefier:1,cryotank:2,gpipe:4,cable:2}`);
    for (const [k, x, y] of [['liquefier', 60, 12], ['cryotank', 60, -40], ['cryotank', 100, -40]]) {
      await hit('#bbuild'); await hit(`[data-place="${k}"]`); await ev(`Object.assign(gm.NEW,{x:${X0 + x},y:${Y0 + y}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`);
      if (k === 'cryotank' && x === 60) await shot(`g7-ghost-${who}`);
      await hit('[data-mv="1"]'); const had = await ev(`return S.objs.length`); await ev(`run(90,()=>S.objs.length>${had})`);
    }
    ok(`${who}: placed, the first tank is for hydrogen and the second for oxygen, and they need a cable`, await gas(`return S.objs.filter(q=>q.k==='cryotank').map(q=>[q.only,W.plugs(q),gm.LINK.has('g'+q.id)])`), [['lh2', true, false], ['lo2', true, false]]);
    const [l, c] = await gas(`return [S.objs.find(q=>q.k==='liquefier').id,S.objs.find(q=>q.k==='cryotank').id]`);
    await gas(`W.regrid(()=>S.wires.push(['base','g${c}']));S.gasPipes=[['g2:io','g${l}:in'],['g${l}:out','g${c}:io']];W.relayout();charge(60);win(${l});`);
    await hit('[data-x="gasFlip"]'); await gas(`charge(60);go(20);U.hud()`); await sleep(100); await shot(`g7-liquefier-${who}`);
    ok(`${who}: its window shows what it does`, await gas(`const t=win(${l});return [/Making liquid hydrogen/.test(t),/8 kW/.test(t),/undefined|NaN/.test(t)]`), [true, true, false]);
    ok(`${who}: the window of the tank shows fill, temperature and cooling`, await gas(`const t=win(${c});return [/Cooling works/.test(t),/−253 °C/.test(t),/of 1000 units/.test(t),/undefined|NaN/.test(t)]`), [true, true, true, false]); await shot(`g7-tank-${who}`);
    await ev(`Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 40},path:[],queue:[],cur:null});U.panel(null);U.panel('power');U.hud()`); ok(`${who}: the power window has both`, await ev(`const t=document.querySelector('#pinfo').innerText.replace(/\\s+/g,' ');return [/Liquefiers 1 running/.test(t),/Cryogenic tanks 1 tank kept cold/.test(t)]`), [true, true]); await shot(`g7-power-${who}`);
  }
  // ---- windows and pictures ----
  const tight = [];
  for (const [w, h, name] of [[1440, 900, 'wide'], [390, 844, 'tall'], [740, 360, 'low'], [320, 568, 'small']]) {
    await screen(w, h, w < 1000); await plant({ cold: { gas: { lh2: 640 }, heat: 360, gone: 12 }, more: `gm.touchy=${w < 1000};S.bag={gpipe:2};` });
    for (const id of [1, 3]) { tight.push(...await gas(`charge(${id === 3 ? 0 : 60});go(1);M.powerWatch();win(${id});const m=document.querySelector('#machine'),r=m.getBoundingClientRect(),l=[];if(m.scrollWidth>m.clientWidth+1)l.push('${name} scrolls sideways');for(const b of m.querySelectorAll('button,.meter')){const q=b.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))l.push('${name} '+b.textContent);if(b.scrollWidth>b.clientWidth+1)l.push('${name} cut off '+b.textContent);if(/gasSet|gasFlip|gasAdd|gasCut|gasEmpty/.test(b.dataset.x)&&(q.height<43.9||q.width<43.9))l.push('${name} small '+b.textContent+' '+q.height);}return l;`)); await shot(`g7-window-${id === 1 ? 'liquefier' : 'boiling'}-${name}`); }
  }
  ok('the windows fit on every screen, with buttons of 44', tight, []);
  await screen(1440, 900, false); await zoom(3); await ev(`gm.touchy=false`);
  await plant({ cold: { gas: { lh2: 640 } }, more: dev(4, 'cryotank', 100, 90, { only: 'lo2', gas: { lo2: 300 }, heat: 360 }) + dev(5, 'cryotank', 20, 90, { only: 'lo2' }) + dev(6, 'cryotankl', 60, 122, { only: 'lh2', gas: { lh2: 3000 } }) + dev(7, 'liquefier', 100, 12) + `Object.assign(S.objs.find(q=>q.id===3),{x:${X0 + 60},y:${Y0 + 90}});`, wires: [['base', 'g30'], ['base', 'g3'], ['g3', 'g6']] });
  await gas(`S.t=D.DAY/2;charge(60);go(1);U.panel(null);gm.panned=true;gm.camX=${X0 + 74}-gm.VW/2;gm.camY=${Y0 + 80}-gm.VH/2;`); await sleep(200); await shot('g7-states');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
