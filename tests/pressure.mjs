// Air pressure and the last refill, in headless Chromium: real oxygen generator, leak and tanks, nothing sets the pressure while a plant grows.
// node tests/pressure.mjs [screenshot folder]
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
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const SIZES = { slim: [24, 8], gshelf: [24, 8], watertray: [24, 16] };
const plant = (id, k, x, y) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${SIZES[k][0]},h:${SIZES[k][1]},e:0,dust:0,plot:{c:null,g:0,m:0}});S.nid=Math.max(S.nid,${id + 1});`;
// The beds drink from the first tank and the generator from a second one, so what is missing in the first is exactly what the plants took.
// The room on the east side can be a greenhouse. The game's own frames are paused; only the steps of the test count.
const base = east => farm([[6, 4], [7, 4, ...(east ? [east] : [])]], [6, 4, 'W'], `gm.paused=true;for(const k of ['p0','wtank','o2gen'])delete S.off[k];
  Object.assign(S.pos,{p0:[${X0 + 60},${Y0 + 8}],wtank:[${X0 + 38},${Y0 + 14}],o2gen:[${X0 + 10},${Y0 + 40}]});W.applyPos();
  S.objs.push({id:50,k:'wtank',big:0,x:${X0 + 10},y:${Y0 + 12},w:16,h:16,e:0,dust:0});${plant(3, 'gshelf', X0 + 60, Y0 + 40)}${plant(4, 'slim', X0 + 84, Y0 + 28)}
  S.pipes=[['g50','o2gen']];S.tankw={wtank:12,g50:12};S.up.drip=1;W.relayout();S.tech={beds:1};`);
// paces: a list of step sizes that is gone through again and again
const PACES = { '60 fps': [1 / 60], '144 fps': [1 / 144], uneven: [1 / 60, 1 / 144, .1, .031, 1 / 60, .0071, .05, 1 / 144, .1, .0123] };
// one plant until it is ripe. `start` is the pressure at the beginning and `cold` whether the generator has yet to start, as after a reload.
// hand: no drip irrigation, the player waters whenever the soil is dry. Everything the pressure does in between comes from the game.
const GROW = `const Q=await import('/js/plots.js'),H=await import('/js/water.js');
  const grow=(i,k,pace,o={})=>{const hand=!!o.hand;for(const q of Q.spots()){Object.assign(Q.emptyPlot(q.p),{l:1,d:!hand&&q.i===i?1:0});delete q.p.n;}
  const q=Q.spot(i),p=q.p;p.c=k;p.h=1;if(o.n)p.n=o.n;p.m=0;if(o.p)Object.assign(p,o.p);if(o.saver)S.up.drip2=1;else delete S.up.drip2;S.up.drip=o.nodrip?0:1;
  S.setbar=o.set??1;S.bar=o.start??S.setbar-.0001;S.air=Math.min(1,S.bar);gm.genOn=!o.cold;S.tankw.wtank=12;gm.cut=false;S.t=o.t??60;
  let used=0,refills=0,low=9,high=0,n=0,time=0,ran=0;
  for(;p.g<1&&n<400000;n++){const dt=pace[n%pace.length];S.t=o.t??60;S.power=S.core=20;S.tankw.g50=12;if(S.tankw.wtank<4)S.tankw.wtank+=8;
    const m=p.m,w=S.tankw.wtank;if(hand&&p.m<=0){M.sim(0);if(p.g>=1)break;p.m=1;refills++;}
    M.sim(dt);time+=dt;if(gm.genOn)ran+=dt;used+=w-S.tankw.wtank;if(!hand&&p.m>m)refills++;low=Math.min(low,S.bar);high=Math.max(high,S.bar);}
  return {used:Math.round(used*1e6)/1e6,refills,low,high,time,ran:ran/time,g:p.g,h:p.h??1};};`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1100, height: 760, deviceScaleFactor: 1, mobile: false });
  await load(); await ev(`document.querySelector('[data-m="new:1"]')?.click()`); await sleep(200);
  await base(); await shot('base');

  // ---- what the generator really does (not changed here, only written down) ----
  const live = await ev(`${GROW}return ['60 fps','uneven'].map(k=>grow(0,'tomato',${JSON.stringify(PACES)}[k]))`);
  ok('set to 1 bar, a generator that runs keeps the base just below it and never stops', live.map(r => [r.low > .9995, r.high < 1, r.ran]), [[true, true, 1], [true, true, 1]]);
  ok('from a standstill it waits for 0.96 bar once, and after that it never stops either', await ev(`${GROW}const r=grow(0,'tomato',[1/60],{start:.99993,cold:1});return [r.low>.959&&r.low<.961,r.ran>.94,gm.genOn,S.bar>.9999&&S.bar<1]`), [true, true, true, true]);

  // ---- a crop of whole refills, at every pace ----
  const WANT = [[0, 'potato', 2], [0, 'tomato', 4], ['g4', 'tomato', 4], ['g3', 'tomato', 8], ['g3', 'herbs', 4]];
  for (const [name, pace] of Object.entries(PACES)) {
    const all = o => ev(`${GROW}return ${JSON.stringify(WANT)}.map(([i,k])=>grow(i,k,${JSON.stringify(pace)},${JSON.stringify(o)}).used)`), want = WANT.map(w => w[2]);
    ok(`${name}: 2 water for a potato, 4 for a tomato, 8 for two on a shelf, 4 for two herbs`, await all({}), want);
    ok(`${name}: the same when the generator first lets the pressure drop to 0.96, as after a reload`, await all({ start: .99993, cold: 1 }), want);
    ok(`${name}: the next tomatoes too, one in a bed and two on a shelf`, await ev(`${GROW}return [grow(0,'tomato',${JSON.stringify(pace)},{n:3}).used,grow('g3','tomato',${JSON.stringify(pace)},{n:3}).used]`), [4, 8]);
    ok(`${name}: with the Water saver a quarter less`, await all({ saver: 1 }), want.map(w => w * .75));
    ok(`${name}: by hand 2 times for a potato and 4 for a tomato`, await ev(`${GROW}return ['potato','tomato'].map(k=>grow(0,k,${JSON.stringify(pace)},{hand:1}).refills)`), [2, 4]);
    ok(`${name}: set to 0.9 bar a potato still needs 3, by hand too`, await ev(`${GROW}return [grow(0,'potato',${JSON.stringify(pace)},{set:.9}).used,grow(0,'potato',${JSON.stringify(pace)},{set:.9,hand:1}).refills]`), [3, 3]);
  }
  ok('it saves no time: a potato still takes 120 s', await ev(`${GROW}return Math.abs(grow(0,'potato',[1/60]).time-120)<.05`));

  // ---- greenhouse ----
  await base('green');
  for (const [name, pace] of Object.entries(PACES)) ok(`${name}: a carrot in a greenhouse by day is ripe after 1 water, warm or cold start`, await ev(`${GROW}return [{},{start:.99993,cold:1}].map(o=>grow(0,'carrot',${JSON.stringify(pace)},o).used)`), [1, 1]);
  ok('and at 0.9 bar it needs 2', await ev(`${GROW}return grow(0,'carrot',[1/60],{set:.9}).used`), 2);

  // ---- deep bed: 90 s for a potato and 45 s a refill ----
  await base(); await ev(`S.objs.push({id:5,k:'deepbed',big:0,x:${X0 + 84},y:${Y0 + 8},w:24,h:16,e:0,dust:0,plot:{c:null,g:0,m:0}});W.relayout()`);
  for (const [name, pace] of Object.entries(PACES)) ok(`${name}: a potato in a deep bed takes 2 water, and 3 at 0.9 bar`, await ev(`${GROW}return [{},{start:.99993,cold:1},{set:.9}].map(o=>grow('g5','potato',${JSON.stringify(pace)},o).used)`), [2, 2, 3]);

  // ---- a water tray pumps for itself, and plant food only changes the time ----
  await base(); await ev(`${plant(6, 'watertray', X0 + 84, Y0 + 8)}W.relayout()`);
  for (const [name, pace] of Object.entries(PACES)) {
    const tray = o => ev(`${GROW}return ['herbs','tomato'].map(k=>grow('g6',k,${JSON.stringify(pace)},${JSON.stringify(o)}).used)`), food = { p: { f: 1 } };
    ok(`${name}: a tray without drip irrigation takes 2 water for herbs and 4 for a tomato, warm or cold start`, [await tray({ nodrip: 1 }), await tray({ nodrip: 1, start: .99993, cold: 1 }), await tray({ nodrip: 1, n: 3 })], Array(3).fill([2, 4]));
    ok(`${name}: with plant food too, and a quarter less with the Water saver`, [await tray({ nodrip: 1, ...food }), await tray({ saver: 1, ...food })], [[2, 4], [1.5, 3]]);
    ok(`${name}: a shelf with plant food takes 4 for herbs and 8 for tomatoes, also from a cold start`, await ev(`${GROW}return [{},{start:.99993,cold:1}].map(o=>['herbs','tomato'].map(k=>grow('g3',k,${JSON.stringify(pace)},{...o,p:{f:1}}).used))`), [[4, 8], [4, 8]]);
    ok(`${name}: by hand 2 and 4 times in a tray that is switched off`, await ev(`${GROW}return ['herbs','tomato'].map(k=>grow('g6',k,${JSON.stringify(pace)},{hand:1,nodrip:1}).refills)`), [2, 4]);
    ok(`${name}: at 0.9 bar herbs in a tray still need 3, with or without plant food`, [(await tray({ nodrip: 1, set: .9 }))[0], (await tray({ nodrip: 1, set: .9, ...food }))[0]], [3, 3]);
  }
  ok('it saves no more time than it should: herbs take 96 s in a tray, 76.8 s with plant food', await ev(`${GROW}return [[{},96],[{p:{f:1}},76.8]].map(([o,s])=>Math.abs(grow('g6','herbs',[1/60],{nodrip:1,...o}).time-s)<.05)`), [true, true]);

  // ---- while the game is closed the pressure stays as it was saved ----
  const away = (bar, sec, i = 0, k = 'potato', p = {}) => ev(`const Q=await import('/js/plots.js');for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===${JSON.stringify(i)}?1:0});S.up.drip=1;delete S.up.drip2;
    Object.assign(Q.spot(${JSON.stringify(i)}).p,{c:'${k}',g:0,m:0,h:1},${JSON.stringify(p)});S.setbar=1;S.bar=S.air=${bar};S.t=30;S.tankw={wtank:12,g50:12};S.power=S.core=20;gm.cut=false;
    const n=V.merge(JSON.parse(JSON.stringify(S)));gm.S=n;M.resetActors();W.relayout();n.power=n.core=20;M.catchUp(${sec});const r=[12-n.tankw.wtank,Q.spot(${JSON.stringify(i)}).p.g,n.bar];return r;`);
  ok('saved at 0.99993 bar: ripe after 2 water when you come back', await away(.99993, 130), [2, 1, .99993]);
  ok('two tomatoes on a shelf take 8', (await away(.99993, 370, 'g3', 'tomato')).slice(0, 2), [8, 1]);
  ok('saved at 0.9 bar a potato takes 3', await away(.9, 130), [3, 1, .9]);
  ok('a potato saved dry at 0.99993 of ripe needs no more water', await away(.99993, 2, 0, 'potato', { g: .99993, m: 0 }), [0, 1, .99993]);
  ok('one that grew at 0.9 bar and dried out at 0.98 does', (await away(.99993, 2, 0, 'potato', { g: .98, m: 0 }))[0], 1);
  ok('and so does one just short of ripe while the pressure is low', (await away(.9, 2, 0, 'potato', { g: .999, m: 0 }))[0], 1);
  ok('herbs in a tray without drip irrigation take 2 while you are away', await (async () => { const r = await ev(`${plant(6, 'watertray', X0 + 84, Y0 + 8)}W.relayout();const Q=await import('/js/plots.js');for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i==='g6'?1:0});S.up.drip=0;Object.assign(Q.spot('g6').p,{c:'herbs',m:0});S.setbar=1;S.bar=S.air=.99993;S.t=30;S.tankw={wtank:12,g50:12};S.power=S.core=20;gm.cut=false;M.catchUp(110);return [12-S.tankw.wtank,Q.spot('g6').p.g]`); return r; })(), [2, 1]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
