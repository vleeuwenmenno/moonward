// Root vegetables, in headless Chromium: the optional project, carrots in every soil, the deep bed, its placing, speed, water and power, saving, trade, words and pictures, by mouse and finger.
// node tests/roots.mjs [screenshot folder]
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
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const PLACES = [[0, 'p0', 'garden bed'], ['g3', 'g3', 'slim planter'], ['g5', 'g5', 'deep bed']];
// a garden bed, a deep bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut between them
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 40, 0, CROPLESS(crop))}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});S.up.potato=S.up.strawberry=S.up.herbs=S.up.carrot=1;S.tech={beds:1,potato:1,carrot:1};S.seed='carrot';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const CROPLESS = c => ['carrot', 'potato'].includes(c.c) ? {} : c;
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
// what must not change; the garden itself goes on while the test looks
const calm = ({ c, g, l, d }) => [c, Math.round(g * 10), l, d];
const change = (i, o) => ev(`Object.assign((await import('/js/plots.js')).spot(${JSON.stringify(i)}).p,${JSON.stringify(o)})`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
const ctxText = () => ev(`const c=document.querySelector('#ctx');return c.style.display==='none'?'':c.querySelector('.ask')?.textContent||'menu'`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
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
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the numbers and the project ----
  ok('carrots are the fifth crop, so the older ones keep their keys', await ev(`const B=await import('/js/seed-bar.js');return D.KEYS.map(k=>[k,B.seedKey(k)])`), [['lettuce', '1'], ['potato', '2'], ['strawberry', '3'], ['herbs', '4'], ['carrot', '5'], ['tomato', '6'], ['grapes', '7'], ['wheat', '8'], ['apple', '9']]);
  ok('4 coins, sells for 13, one harvest after 90 s', await ev(`const c=D.CROPS.carrot;return [c.cost,c.sell,c.time,c.again]`), [4, 13, 90, null]);
  ok('the project: Tier 2 after Potatoes, 3 field and 3 tech packs', await ev(`const t=D.TECH.carrot;return [t[0],t[1],t[3],D.costOf('carrot'),t[5]]`), ['Farming', 2, ['potato'], { sci1: 3, sci2: 3 }, 'Root vegetables']);
  ok('it is optional: no other project, recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('carrot')),Object.keys(D.GATE).filter(k=>D.gatesOf(k).includes('carrot')),D.RECIPES.filter(r=>r[3].some(c=>c.carrot||c.deepbed)).map(r=>r[0]),G.MI.filter(m=>/carrot|deep.?bed|root veg/i.test(m.map(String).join())).length]`), [[], ['deepbed'], [], 0]);
  ok('a deep bed costs 4 iron plates and 2 copper ingots, and no material of it needs research', await ev(`const r=D.RECIPES.find(r=>r[0]==='deepbed');return [r[3],Object.keys(r[3][0]).map(k=>D.FROM[k][0]+' '+Object.keys(D.STEPS[k])),D.gatesOf('furnace').length]`), [[{ ironbar: 4, copperbar: 2 }], ['iron furnace', 'copper furnace'], 0]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `S.up.carrot=0;S.tech={beds:1};S.res=null;S.les={};S.seed='lettuce';S.up.lab=1;delete S.off.lab;delete S.up.aicomp;delete S.bag.aicomp;W.applyPos();W.relayout();for(let y=${Y0 + 8};y<${Y0 + 40}&&!S.pos.lab;y+=2)for(let x=${X0 + 8};x<${X0 + 76}&&!S.pos.lab;x+=2){W.LAB.x=x;W.LAB.y=y;if(W.fits('lab'))S.pos.lab=[x,y];}W.applyPos();W.relayout();S.bag={sci1:4,sci2:4};Object.assign(M.P,{x:W.LAB.x+44,y:W.LAB.y-4});gm.tsel='carrot';U.panel('tech');gm.tsel='carrot';`);
    await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="carrot"]').click()`); await sleep(80);
    ok(`${who}: before Potatoes the project is locked, and the basic bench stands there without a computer`, await ev(`return [gm.tsel,document.querySelector('#techinfo .go').disabled,D.known('carrot'),D.known('deepbed'),W.fits('lab'),W.LAB.w,(await import('/js/bench.js')).hasAI()]`), ['carrot', true, false, false, true, 30, false]);
    await ev(`S.tech.potato=1;U.hud()`); await sleep(50); await shot(`tree-${who}`);
    ok('it stands in the column of Tier 2, clear of the headers and its popup', await ev(`const box=e=>document.querySelector(e).getBoundingClientRect(),n=box('.tn[data-t="carrot"] .tt'),t=document.querySelectorAll('.tier')[1],h=t.getBoundingClientRect(),p=box('#techinfo'),b=box('#treebox');return [t.style.visibility!=='hidden',n.left>=h.left-1&&n.right<=h.right+1,n.top>=h.bottom,n.bottom<=b.bottom,p.right<=n.left||p.left>=n.right||p.bottom<=n.top||p.top>=n.bottom,p.left>=b.left&&p.right<=b.right&&p.bottom<=b.bottom]`), Array(6).fill(true));
    ok('the popup says 24 seconds and 9 kW, and does not ask for a computer', await ev(`const t=document.querySelector('#techinfo').textContent;return [/24 min of study\\./.test(t),/Uses 9 kW while studying, 3.6 kWh in total/.test(t),/AI computer|advanced bench/i.test(t)]`), [true, true, false]);
    await hit('#techinfo .go'); ok('Research takes 3 packs of each kind', await ev(`return [S.res.id,S.bag.sci1,S.bag.sci2,D.owns('carrot')]`), ['carrot', 1, 1, false]);
    ok('9 kW all the time, 24 seconds long, and nothing afterwards', await ev(`const kw=new Set();let n=0;while(S.res&&n<9999){S.power=S.core=20;gm.cut=false;M.sim(.05);kw.add(Math.round(gm.draws.lab*6000)/100);n++;}M.sim(.05);return [[...kw],Math.abs(n/20-24)<.11,gm.draws.lab??0,S.up.aicomp??0,S.bag.aicomp??0]`), [[9], true, 0, 0, 0]);
    ok('then seed and recipe are there, without changing the chosen seed', await ev(`U.hud();return [S.tech.carrot,S.up.carrot,D.known('deepbed'),S.seed,S.les.roots]`), [1, 1, true, 'lettuce', 2]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false);
  ok('without it every other project can still be studied', await ev(`const done={};for(let i=0;i<99;i++)for(const k in D.TECH)if(k!=='carrot'&&D.TECH[k][3].every(n=>done[n]))done[k]=1;return Object.keys(D.TECH).filter(k=>!done[k])`), ['carrot']);
  ok('it prints on the base printer for exactly its price', await ev(`S.up.printer=1;delete S.off.print;S.mat={ironbar:4,copperbar:2};S.job=null;gm.st='base';W.relayout();M.craft('deepbed');for(let i=0;i<10*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.deepbed,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing, turning, moving and picking up ----
  const box = id => ev(`const r=W.item('${id}');return [r.x,r.y,r.w,r.h]`), inside = '!!gm.NEW&&gm.arrD.ok';
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,carrot:1};S.bag={deepbed:1};I.startPlace('deepbed')`);
    ok(`${who}: Build finds a free place, flat`, await ev(`return [${inside},gm.NEW.w,gm.NEW.h]`), [true, 24, 16]);
    if (finger) await tap('[data-mv="turn"]'); else await key('r'); ok('it turns', await ev(`return [gm.NEW.w,gm.NEW.h]`), [16, 24]);
    await hit('[data-mv="turn"]'); await hit('[data-mv="turn"]'); if (!await ev(`return ${inside}`)) await hit('[data-mv="turn"]');
    await hit('[data-mv="1"]'); await done(); ok('✓ sets it up with a place for a crop of its own', await ev(`const o=S.objs[0];return [S.objs.length,o.k,Math.max(o.w,o.h),Math.min(o.w,o.h),o.plot,S.bag.deepbed]`), [1, 'deepbed', 24, 16, { c: null, g: 0, m: 0 }, 0]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden(); ok('not on another bed, a planter, a wall, a belt or outside', await ev(`S.belts[W.tileKey(${X0 + 24},${Y0 + 40})]=0;const t=(x,y)=>W.fitsOut({k:'deepbed',x,y,w:24,h:16});return [t(${X0 + 60},${Y0 + 12}),t(${X0 + 64},${Y0 + 36}),t(${X0 - 8},${Y0 + 20}),t(${X0 + 20},${Y0 + 36}),t(${X0 + 300},${Y0 + 20})]`), Array(5).fill(false));
  ok('nor where it would lock the astronaut in', await (async () => { await farm([[6, 4], [7, 4, 'tube', 0], [8, 4]], WALL, `Object.assign(M.P,{x:${X0 + 140},y:${Y0 + 28}})`); return ev(`let any=0,bad=0;for(let x=${X0 + 56};x<${X0 + 96};x+=4)for(let y=${Y0 + 8};y<${Y0 + 40};y+=4){const r={k:'deepbed',x,y,w:16,h:24};if(W.fitsOut(r)){any++;S.objs=[{id:9,...r}];W.rebuild();if(!W.meOK())bad++;S.objs=[];W.rebuild();}}return bad`); })(), 0);
  await garden({ c: 'potato', g: .4, m: .7, h: .8, l: 0, d: 2 }); const was = await box('g5');
  ok('a planted deep bed turns and keeps crop, water and switches', await ev(`I.startMove('g5');I.dragItem(${X0 + 28},${Y0 + 24});I.turnNew();const good=gm.arrD.ok;I.endMove(true);const o=W.obj('g5');return [good,o.w,o.h,o.plot.c,Math.round(o.plot.g*10),o.plot.l,o.plot.d]`), [true, 16, 24, 'potato', 4, 0, 2]);
  await ev(`I.startMove('g5');I.turnNew();I.dragItem(${X0 + 80},${Y0 + 24});V.save()`); ok('✕ puts it back', await ev(`const b=W.obj('g5'),t=JSON.parse(localStorage.moonfarm_1).objs.find(o=>o.id===5);I.endMove(false);return [[b.w,b.h],[t.w,t.h]]`), [[16, 24], [16, 24]]);
  ok('it cannot be picked up while something grows', await ev(`U.use('g5','take');return [!!W.obj('g5'),S.bag.deepbed||0]`), [true, 0]);
  ok('a full backpack refuses it too', await ev(`Object.assign(W.obj('g5').plot,{c:null,x:null});S.bag={iron:32};U.use('g5','take');return !!W.obj('g5')`));
  ok('an empty one goes back in the backpack', await ev(`S.bag={};U.use('g5','take');return [!!W.obj('g5'),S.bag.deepbed]`), [false, 1]);
  ok('passing out does not cost you one, and it takes no cable', await ev(`return [D.keeps('deepbed'),W.plugs({k:'deepbed'}),D.maxN('deepbed','bag')]`), [true, false, 1]);

  // ---- the whole life, by mouse and by finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    for (const [i, id, name] of PLACES) {
      await garden({}, `gm.touchy=${finger}`); await press(id, finger); const r = [[(await plot(i)).c, await ev(`return S.cr`)]];
      await press(id, finger); r.push([(await plot(i)).m > .9, await ev(`return Math.round(S.tankw.wtank)`)]);
      await ev(`${RUN}ripe(Q.spot(${JSON.stringify(i)}).p)`); await press(id, finger); const p = await plot(i); r.push([p.c, p.n ?? null, await ev(`return S.bag.carrot`), await ev(`return S.st.harvest`)]);
      ok(`${who}, ${name}: plant, water and harvest once`, r, [['carrot', 196], [true, 11], [null, null, 1, 1]]);
    }
  }
  await screen(1440, 900, false); await zoom(2);
  await garden(); await press('g4'); ok('a pot refuses carrots and keeps the coins', [(await plot('g4')).c, await ev(`return S.cr`), (await floats()).some(t => t.includes('deeper soil'))], [null, 200, true]);

  // ---- time, water and power ----
  await garden();
  // seconds, water, lamp and drip power for one harvest
  const cost = `${RUN}const cost=(i,k,t,drip)=>{const q=Q.spot(i);for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{l:1,d:s.i===q.i?1:0});q.p.c=k;S.up.drip=drip;S.tankw={wtank:12};let lamp=0,pipe=0,used=0,n=0;const w0=S.tankw.wtank;for(;q.p.g<1&&n<8000;n++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;if(!drip&&q.p.m<=0)q.p.m=1;const m=q.p.m;M.sim(.125);if(!drip)used+=m-q.p.m;lamp+=(gm.wants.lamps||0)*.125;pipe+=(gm.wants.drip||0)*.125;}return [Math.round(n/8),drip?Math.round(w0-S.tankw.wtank):Math.round(used*10)/10,Math.round(lamp*10)/10,Math.round(pipe*10)/10];};`;
  ok('carrots by hand at night: 90, 135 and 68 s in bed, slim planter and deep bed, for the same water and light', await ev(`${cost}return [0,'g3','g5'].map(i=>cost(i,'carrot',D.DAY+180,0))`), [[90, 1.5, 6.3, 0], [135, 1.5, 6.3, 0], [68, 1.5, 6.3, 0]]);
  ok('potatoes: 120, 180 and 90 s', await ev(`${cost}return [0,'g3','g5'].map(i=>cost(i,'potato',D.DAY+180,0))`), [[120, 2, 8.4, 0], [180, 2, 8.4, 0], [90, 2, 8.4, 0]]);
  ok('drip irrigation by day: the same water and power as well', await ev(`${cost}return [0,'g3','g5'].map(i=>cost(i,'potato',60,1))`), [[120, 2, 0, 1.2], [180, 2, 0, 1.2], [90, 2, 0, 1.2]]);
  ok('drip irrigation waters carrots everywhere', await ev(`${cost}return [0,'g3','g5'].map(i=>cost(i,'carrot',60,1).slice(0,2))`), [[90, 2], [135, 2], [68, 2]]);
  ok('other crops take as long in a deep bed as in a garden bed', await ev(`${cost}return ['lettuce','herbs','strawberry'].map(k=>[0,'g5'].map(i=>cost(i,k,60,0)[0]))`), [[45, 45], [120, 120], [280, 280]]);
  ok('the older soils give every older crop the pace it had', await ev(`const Q=await import('/js/plots.js');return ['bed','slim','pot'].map(t=>['lettuce','potato','strawberry','herbs',null].map(k=>Q.slowOf(Q.SOIL[t],k)))`), [[1, 1, 1, 1, 1], [1.5, 1.5, 1.5, 1, 1.5], [2, 2, 2, 1, 2]]);
  ok('the forecast counts the stronger lamp', await ev(`const Q=await import('/js/plots.js'),F=k=>{for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{c:s.i==='g5'?k:null,g:.1,m:1,l:1});S.t=D.DAY+180;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;const o=M.forecast().off;return o===null?9999:o;};return F('carrot')<F('lettuce')`));
  // night, one plant and nothing else that changes: the forecast must end when it does for a load of that many kW
  const lamp = `const Q=await import('/js/plots.js'),F=(i,k,kw,study)=>{for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{c:s.i===i?k:null,g:.1,m:1,l:1});S.res=study?{id:'drip',t:3600}:null;S.t=D.DAY+100;S.power=S.core=12;gm.cut=false;M.sim(.01);const w=Math.round((gm.wants.lamps||0)*6000)/100;S.power=S.core=12;return [w,M.forecast(kw?{t:9999,kw}:undefined).off];};`;
  ok('the lamp over roots in a deep bed is 5.6 kW, 4.2 over anything else and in a garden bed', await ev(`${lamp}return [['g5','carrot'],['g5','potato'],['g5','lettuce'],['g5','herbs'],[0,'carrot'],[0,'potato'],['g3','carrot']].map(([i,k])=>F(i,k)[0])`), [5.6, 5.6, 4.2, 4.2, 4.2, 4.2, 2.8]);
  ok('and the forecast counts exactly that', await ev(`${lamp}const none=kw=>F('g5',null,kw)[1],r=[['g5','carrot',5.6],['g5','potato',5.6],['g5','lettuce',4.2],['g3','carrot',2.8]].map(([i,k,kw])=>F(i,k)[1]===none(kw));return [r,none(5.6)<none(4.2),none(5.6)!==null]`), [[true, true, true, true], true, true]);
  ok('together with a Tier 2 study: 5.6 and 9 kW', await ev(`${lamp}const a=F('g5','carrot',0,1)[1],b=F('g5',null,14.6)[1];S.res=null;return [a===b,a>0]`), [true, true]);
  for (const [glass, room, gone] of [['greenhouse', [7, 4, 'green']], ['round greenhouse', [7, 4, 'gdome']], ['glass corridor', [7, 4, 'gtube', 0], 1]])
    ok(`${glass}: half as fast again by day, nothing extra at night`, await ev(`${RUN}const o=W.obj('g5');${gone ? `S.objs=[o];S.off.p0=1;` : ''}Object.assign(o,{x:${X0 + 72},y:${Y0 + 20}});const one=(r,t)=>{S.rooms[1]=r;W.relayout();Object.assign(o.plot,{c:'carrot',g:0,m:1,h:1,l:1});go(12,{t});return Math.round(o.plot.g*1000);};const a=[one([7,4],60),one(${JSON.stringify(room)},60),one(${JSON.stringify(room)},D.DAY+180)];one([7,4],60);return a`), [178, 267, 178]);
  await garden({ c: 'carrot', g: .4, m: 0, h: 1 }); ok('without water they wither like any crop, and one press clears the bed', [await ev(`${RUN}go(260,{water:0});return ['p0','g5'].map(i=>{const p=Q.spot(i).p;return [p.c,p.x];})`), (await floats(), await press('g5'), await plot('g5')).x, (await floats()).includes('Bed cleared')], [[[null, 'carrot'], [null, 'carrot']], null, true]);
  await garden({ c: 'carrot', g: 1, m: .5 }, `S.bag={iron:32}`); await press('g5'); ok('a full backpack leaves them in the ground', await ev(`return [W.obj('g5').plot.g,S.bag]`), [1, { iron: 32 }]);

  // ---- saving and being away ----
  await garden({ c: 'carrot', g: .5, m: .5 }, `S.bag={carrot:5,deepbed:1};Object.assign(W.obj('g5'),{x:${X0 + 88},w:16,h:24});W.relayout()`); await reload();
  ok('a reload keeps the deep bed, its turn, crops, seed and harvest', await ev(`const o=W.obj('g5');return [S.v,o.k,o.w,o.h,o.plot.c,S.plots[0].c,S.bag.carrot,S.bag.deepbed,S.seed,S.up.carrot,S.tech.carrot]`), [7, 'deepbed', 16, 24, 'carrot', 'carrot', 5, 1, 'carrot', 1, 1]);
  ok('a farm from before carrots loads unchanged and does not have them yet', await ev(`const f=V.fresh();f.tech={beds:1,potato:1,herbs:1};f.up={potato:1,herbs:1};f.seed='potato';f.plots[2]={c:'potato',g:.5,m:.2,h:.9};f.nid=4;f.pos.p1=[100,100,1];f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}}];const t=JSON.stringify(f),g=V.merge(JSON.parse(t));const a=JSON.parse(t);return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])).map(k=>[k,a[k],g[k]]),!!g.up.carrot,g.fixes.length]`), [[], false, 0]);
  ok('a damaged deep bed gets its size and an empty place back', await ev(`const f=V.fresh();f.objs=[{id:3,k:'deepbed',x:0,y:0,w:99,h:3},{id:4,k:'deepbed',x:0,y:0,w:16,h:24,plot:{c:'nothing',g:7,m:-1,n:3}}];return V.merge(JSON.parse(JSON.stringify(f))).objs.map(o=>[o.w,o.h,o.plot])`), [[24, 16, { c: null, g: 0, m: 0 }], [16, 24, { c: null, g: 0, m: 0 }]]);
  await garden({ c: 'potato', g: 0, m: 1 }); ok('away: one watering brings a potato half way in every soil', await ev(`S.t=60;S.up.drip=0;M.catchUp(100);return [0,'g3','g5'].map(i=>i===0?S.plots[0]:W.obj(i).plot).map(p=>[Math.round(p.g*100),p.m])`), Array(3).fill([50, 0]));
  await garden({ c: 'carrot', g: 0, m: 1 }, `S.up.drip=1`); ok('away with drip irrigation they are ready, and wait', await ev(`S.t=10;const l=M.catchUp(200);return [[S.plots[0],W.obj('g3').plot,W.obj('g5').plot].map(p=>p.g),S.bag.carrot||0,l.includes('3 beds and planters are ready to harvest.')]`), [[1, 1, 1], 0, true]);

  // ---- storage, belts and trade ----
  ok('drives, chests, the hopper and the hold take carrots, a furnace does not', await ev(`return [D.canStore('carrot'),D.canStore('deepbed'),D.BULK.includes('carrot'),D.BOX.hop.ok('carrot'),D.BOX.hold.ok('carrot'),D.BOX.furn.ok('carrot'),D.maxN('carrot','bag'),D.maxN('carrot','chest')]`), [true, true, true, true, true, false, 8, 64]);
  ok('an output hatch, a belt and an input hatch bring them from chest to chest', await ev(`const C=await import('/js/belts.js');S.off.p0=1;S.objs=[];S.belts={};S.hat={};S.bits={};const y=${Y0 + 24},add=(id,x)=>S.objs.push({id,k:'chest',big:0,x,y,w:8,h:8,e:0,dust:0,items:{}});add(7,${X0 + 64});add(8,${X0 + 96});S.objs[0].items={carrot:3};const k=x=>(x/8)+','+(y/8),a=${X0 + 72};S.belts[k(a)]=0;S.hat[k(a)]={t:'hout'};S.belts[k(a+8)]=0;S.belts[k(a+16)]=0;S.hat[k(a+16)]={t:'hin'};W.relayout();for(let i=0;i<400;i++){S.power=20;M.sim(.05);}return [S.objs[0].items.carrot||0,S.objs[1].items.carrot||0]`), [0, 3]);
  ok('the rocket sells them for 13 each', await ev(`S.belts={};S.hat={};S.bits={};delete S.off.pad;S.up.pad=1;S.rocket='own';S.rkt=0;gm.RK={s:'idle',t:0};W.relayout();S.bag={carrot:3};S.cr=0;const {PADR}=W;Object.assign(M.P,{in:null,x:PADR.x+PADR.w/2,y:PADR.y+PADR.h+4,path:[],queue:[],cur:null});M.finish({k:'pad'});const load=[S.pad,S.hold.carrot,S.bag.carrot];S.go=1;for(let i=0;i<60*20&&(S.go||S.flying||S.pad||gm.RK.s!=='idle');i++){gm.oxy=90;S.power=20;M.update(.05);}return [load,S.cr,S.st.sold]`), [[39, 3, 0], 39, 3]);

  // ---- words ----
  await garden(); await menu('g5'); ok('the menu of an empty deep bed says what grows faster', (await text('#cstat')).replace(/ /g, '').includes('FasterherePotato,Carrot')); await ev('U.hideCtx()');
  await garden({ c: 'carrot', g: .4, m: 1 }); await menu('g5'); await click('#ctx [data-cmd="cropAsk"]'); ok('Clear asks first', (await ctxText()).startsWith('Clear this carrot plant?')); await click('#ctx [data-cmd="cropYes"]'); await done(); ok('and empties the deep bed only', [(await plot('g5')).c, (await plot(0)).c], [null, 'carrot']);
  const page = async who => {
    const hit = who === 'phone' ? tap : click; await ev(`S.les.roots=2;U.panel('help')`); if (who === 'phone' && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='carrot';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:crop:carrot"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok(`${who}, Field Guide: price, time and soils`, [t.includes('Seed 4 coins, sells for 13 coins, and is ready in about 1 h 30 min'), t.includes('A pot is too shallow.'), t.includes('about 1 h 8 min, for the same water'), t.includes('Needed for research'), /undefined|NaN|[{}|]/.test(t)], [true, true, true, false, false]);
    await hit('#helppage [data-x="fg:go:les:roots"]'); ok('its lesson opens and counts as read', [(await text('#helppage')).includes('Root vegetables and deep beds'), await ev(`return S.les.roots`)], [true, 1]);
    await hit('#helppage [data-x="fg:go:rec:deepbed"]'); const d = await text('#helppage'); await shot(`guide-bed-${who}`); ok('the recipe says what it is for and links to its project', [d.includes('75% of the time'), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:carrot"]')`)], [true, true]); await ev(`U.panel(null)`);
  };
  await page('desktop');

  // ---- the tray, the row and the key ----
  await garden({}, `S.seed='lettuce'`); await key('5'); ok('key 5 chooses them', await ev(`return S.seed`), 'carrot');
  ok('without the project key 5 does nothing', await ev(`S.up.carrot=0;S.seed='lettuce';const B=await import('/js/seed-bar.js');return B.seedOfKey('5')??null`), null); await shot('row-desktop');
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true;S.seed='lettuce'`); await sleep(60);
    if (await ev(`return !!document.querySelector('#seeds [data-seeds]')`)) { await tap('[data-seeds]'); await shot(`tray-${w}`); ok(`${w}x${h}: nothing in the tray is cut off or too small`, await ev(`return [...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44||r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1;}).length`), 0); await tap('#tray [data-seed="carrot"]'); } else await tap('#seeds [data-seed="carrot"]');
    await zoom(1.6); await press('g5', true); ok(`${w}x${h}: a tap chooses them and the next one plants`, await ev(`return [S.seed,W.obj('g5').plot.c]`), ['carrot', 'carrot']);
  }
  await screen(390, 844, true); await page('phone');

  // ---- pictures ----
  await screen(1440, 900, false);
  const look = [{ c: null }, { c: 'carrot', g: .1 }, { c: 'carrot', g: .4 }, { c: 'carrot', g: .8 }, { c: 'carrot', g: 1 }, { c: 'potato', g: .8 }, { c: 'potato', g: 1 }, { c: 'strawberry', g: 1 }].map(o => ({ m: 1, ...o }));
  await garden(); ok('every stage in a deep bed has its own picture, also turned, and stays between its own sides', await ev(`const H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),o=W.obj('g5'),seen=new Set();let out=0;gm.clock=0;for(const [w,h] of [[24,16],[16,24]])for(const p of ${JSON.stringify(look)}){Object.assign(o,{w,h,plot:{...p,h:1}});const s=[];c.fillRect=function(...a){s.push([c.fillStyle,...a]);};try{R.drawObj(o);}finally{delete c.fillRect;}seen.add(JSON.stringify(s));}
    const {paintPlanter}=await import('/js/plots.js');for(const [w,h] of [[24,16],[16,24]])for(const p of ${JSON.stringify(look)})paintPlanter({...o,w,h,plot:p},(x,y,a,b)=>{if(x<o.x||x+a>o.x+w||y<o.y-3||y+b>o.y+h+1||a<1||b<1)out++;});return [seen.size,out]`), [16, 0]);
  await farm([[6, 8], [7, 8], [8, 8], [9, 8], [6, 9], [7, 9], [8, 9], [9, 9]], [6, 8, 'W'], look.map((c, i) => plant(10 + i, 'deepbed', X0 + 8 + i * 26, Y0 + 264, 0, c) + plant(20 + i, 'deepbed', X0 + 8 + i * 26, Y0 + 304, 1, c) + (i < 7 ? plant(30 + i, 'slim', X0 + 8 + i * 26, Y0 + 290, 0, c) : '') + `delete S.off.p${i};S.pos.p${i}=[${X0 + 8 + i * 26},${Y0 + 242}];Object.assign(S.plots[${i}],${JSON.stringify(c)});`).join('') + `S.up.beds=8;W.applyPos();W.relayout();S.t=100;Object.assign(M.P,{x:${X0 + 216},y:${Y0 + 292}});gm.panned=true;gm.paused=true`);
  await zoom(3.4); await ev(`gm.camX=${X0 + 112}-gm.VW/2;gm.camY=${Y0 + 274}-gm.VH/2`); await sleep(250); await shot('stages-day');
  await ev(`gm.paused=false;S.t=D.DAY+240;S.power=S.core=20`); await sleep(200); await ev(`gm.paused=true`); await shot('stages-night');
  await ev(`gm.paused=false;S.t=100;for(const o of S.objs)if(o.plot.c)Object.assign(o.plot,{m:0,h:.6,g:.5});`); await sleep(200); await ev(`gm.paused=true`); await shot('stages-dry'); await ev(`gm.paused=false`);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
