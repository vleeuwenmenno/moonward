// Wheat, in headless Chromium: the project, planting by mouse and finger, the time, water and power in every soil, one harvest, withering, selling,
// a farm that never studies it, what is saved, being away, the Field Guide and the pictures.
// node tests/wheat.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js')${/\bW=await import/.test(code)?'':",W=await import('/js/world.js')"};const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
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
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const PLACES = [[0, 'p0', 'garden bed'], ['g3', 'g3', 'slim planter'], ['g5', 'g5', 'deep bed']];
// a garden bed, a deep bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut between them. crop also says whether there is a support (s: 1)
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 40, 0, crop.c === 'grapes' || crop.s ? {} : crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});S.up.wheat=S.up.potato=S.up.strawberry=S.up.herbs=S.up.carrot=S.up.tomato=S.up.grapes=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1,wheat:1};S.seed='wheat';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
// what must not change; the garden itself goes on while the test looks
const calm = ({ c, g, l, d }) => [c, Math.round(g * 10), l, d];
const change = (i, o) => ev(`Object.assign((await import('/js/plots.js')).spot(${JSON.stringify(i)}).p,${JSON.stringify(o)})`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
const ctxText = () => ev(`const c=document.querySelector('#ctx');return c.style.display==='none'?'':c.querySelector('.ask')?.textContent||'menu'`);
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

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---------- definition ----------
  ok('wheat is the eighth crop, so the older ones keep their keys, and apples come after it', await ev(`const B=await import('/js/seed-bar.js');return D.KEYS.map(k=>k+B.seedKey(k))`), ['lettuce1', 'potato2', 'strawberry3', 'herbs4', 'carrot5', 'tomato6', 'grapes7', 'wheat8', 'apple9']);
  ok('a seed is 3 coins, a harvest 14, in 150 seconds, once', await ev(`return D.CROPS.wheat`), { n: 'Wheat', cost: 3, sell: 14, time: 150 });
  ok('Tier 2 after Potatoes, 3 field and 3 tech packs', await ev(`const t=D.TECH.wheat;return [t[0],t[1],t[3],D.costOf('wheat'),t[5]]`), ['Farming', 2, ['potato'], { sci1: 3, sci2: 3 }, 'Wheat']);
  ok('no mission, recipe or other project needs it', await ev(`return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('wheat')),D.RECIPES.filter(r=>r[3].some(c=>c.wheat)).length,D.GOALS?D.GOALS.filter(g=>JSON.stringify(g).includes('wheat')).length:0]`), [[], 0, 0]);
  ok('it has a sprite, a name and a stack', await ev(`return [!!D.SPR.wheat,D.ITEMN.wheat,D.STK.wheat||64,D.STOCK.includes('wheat')]`), [true, 'Wheat', 64, true]);

  // ---------- the project, by mouse and finger ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `S.up.wheat=S.up.potato=0;S.tech={beds:1};S.res=null;S.les={};S.seed='lettuce';S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;W.applyPos();W.relayout();S.bag={sci1:3,sci2:3};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    ok(`${who}: not in the bar before the project`, await ev(`return !!document.querySelector('[data-seed="wheat"]')`), false);
    await ev(`gm.tsel='wheat';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="wheat"]').click()`); await sleep(80);
    ok(`${who}: it waits for Potatoes`, await ev(`return document.querySelector('#techinfo .go').disabled`));
    await ev(`S.tech.potato=1;U.hud()`); await sleep(50); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok(`${who}: it takes the packs, and brings the crop and its lesson`, await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<60*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.up.wheat,S.les.wheat]`), ['wheat', 0, 0, 1, 2]);
    await ev(`U.panel(null)`);
  }

  // ---------- planting and harvesting, by mouse and finger ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    for (const [i, id, name] of [...PLACES, ['g4', 'g4', 'pot']]) {
      await garden({}, `gm.touchy=${finger}`); await press(id, finger);
      ok(`${who}, ${name}: planted for 3 coins`, [(await plot(i)).c, await ev(`return S.cr`)], ['wheat', 197]);
      await ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;Object.assign(p,{g:1,m:1})`); await press(id, finger);
      ok(`${who}, ${name}: one harvest, and the place is empty`, [(await plot(i)).c, await ev(`return S.bag.wheat`)], [null, 1]);
    }
  }
  await screen(1440, 900, false); await zoom(2);
  await garden(); await key('1'); await key('8'); ok('key 8 chooses it', await ev(`return S.seed`), 'wheat');

  // ---------- time, water and power ----------
  for (const [name, i, sec] of [['garden bed', 0, 150], ['slim planter', 'g3', 225], ['pot', 'g4', 300], ['deep bed', 'g5', 150]]) {
    await garden({ c: 'wheat', m: 1 }); ok(`${name}: ${sec} s`, await ev(RUN + `return ripe(Q.spot(${JSON.stringify(i)}).p)`), sec);
  }
  ok('only the tree bed refuses wheat', await ev(`const Q=await import('/js/plots.js');return Object.keys(Q.SOIL).filter(t=>Q.cropWhy(Q.SOIL[t],'wheat'))`), ['treebed']);

  // ---------- away, and withering ----------
  await garden({ c: 'wheat', g: 0, m: 1 }); ok('away: one watering brings it 60 seconds on', await ev(`S.t=60;S.up.drip=0;M.catchUp(100);return Math.round(S.plots[0].g*100)/100`), .4);
  await garden({ c: 'wheat', g: .4, m: 0, h: .01 }); ok('without water it withers', await ev(RUN + `go(120,{water:0});const p=S.objs.find(o=>o.id===5).plot;return [p.c,p.x]`), [null, 'wheat']);

  // ---------- selling ----------
  await garden({}, `S.up.pad=1;delete S.off.pad;S.rocket='pad';S.hold={};S.pad=0;S.cr=10;S.bag={wheat:5}`);
  ok('the rocket takes it for 14 each', await ev(`M.loadPad?.();if(!S.hold.wheat)M.addTask({k:'pad'}),run(30,()=>S.hold.wheat);return [S.hold.wheat,S.pad,S.bag.wheat||0]`), [5, 70, 0]);

  // ---------- saving ----------
  await garden({ c: 'wheat', g: .3, m: 1 }); await ev(`S.bag={wheat:7}`);
  ok('it is saved in every place, still as version 7', await ev(`const s=V.merge(JSON.parse(JSON.stringify(S)));return [V.VERSION,s.fixes,s.seed,s.bag.wheat,s.plots[0].c,...s.objs.filter(o=>o.plot).map(o=>o.plot.c)]`), [7, [], 'wheat', 7, 'wheat', 'wheat', 'wheat', 'wheat']);
  await reload(); ok('and it is there after a reload', await ev(`return [S.seed,S.bag.wheat,...S.objs.filter(o=>o.plot).map(o=>o.plot.c)]`), ['wheat', 7, 'wheat', 'wheat', 'wheat']);
  ok('a farm from before wheat loads unchanged and does not have it', await ev(`const f=V.fresh();f.tech={beds:1,potato:1};f.up={potato:1};f.seed='potato';f.plots[2]={c:'potato',g:.5,m:.5};const s=V.merge(JSON.parse(JSON.stringify(f)));return [s.fixes,s.seed,s.plots[2].c,s.up.wheat||0,s.tech.wheat||0]`), [[], 'potato', 'potato', 0, 0]);

  // ---------- pictures of every stage, wilting and withered, to look at; tests/kitchen-art.mjs checks the drawing itself ----------
  const looks = [{ c: null }, { c: 'wheat', g: .1, m: 1 }, { c: 'wheat', g: .4, m: 1 }, { c: 'wheat', g: .8, m: 1 }, { c: 'wheat', g: 1, m: 1 }, { c: 'wheat', g: .8, m: 0, h: .1 }, { c: null, x: 'wheat' }];
  for (const [n, l] of looks.entries()) {
    await garden({}, `for(const p of [S.plots[0],...S.objs.filter(o=>o.plot).map(o=>o.plot)])Object.assign(p,${JSON.stringify(l)});gm.panned=true;gm.camX=${X0 + 82}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;`); await sleep(150); await shot(`stage-${n}`);
  }

  // ---------- words ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'phone' : 'desktop';
    await ev(`S.tech.wheat=S.up.wheat=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));U.panel('help');U.hud()`); await sleep(100);
    ok(`${who}: the Field Guide finds wheat, with its price and time`, await ev(`const e=document.querySelector('#helpq');e.value='wheat';e.dispatchEvent(new Event('input'));const l=[...document.querySelectorAll('#helplist .fgrow')],f=l.find(q=>/^\\s*Wheat/.test(q.innerText));f?.click();await new Promise(r=>setTimeout(r,80));const t=document.querySelector('#helppage').innerText;return [t.includes('Wheat'),/\\b14\\b/.test(t),/150|2:30|2 min/.test(t),/undefined|NaN/.test(t)]`), [true, true, true, false]);
    await shot(`guide-${who}`); await ev(`U.panel(null)`);
  }
} catch (e) { failed++; console.log('FAIL', e.stack); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
