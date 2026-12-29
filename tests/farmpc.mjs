// The Farm computer, in headless Chromium: project, recipe, placing, what it counts, the order of the list, several sowers and computers, shortages, hatches, plots that are switched off, jobs of the player, pausing, moving, picking up, saving, power, full storage, being away and words, by mouse and finger.
// node tests/farmpc.mjs [screenshot folder]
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
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8], watertray: [24, 16] };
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

// ---- what every part below builds on ----
const machine = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const sower = (id, x, y, pick, inv = {}, left = {}) => machine('sower', id, x, y, `${pick ? `,pick:'${pick}'` : ''},inv:${JSON.stringify(inv)},left:${JSON.stringify(left)}`);
const PX = X0 + 64, PY = Y0 + 20;
const LIB = `const Q=await import('/js/plots.js'),K=await import('/js/picker.js'),Z=await import('/js/sower.js'),B=await import('/js/belts.js'),F=await import('/js/farmpc.js'),o=W.obj('g9'),c=W.obj('g20'),q=i=>Q.spot(i).p,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  what=()=>[0,'g3','g5','g6'].map(i=>q(i).c),go=(s,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(s/h);i++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);}},kw=()=>Math.round((gm.wants.sower||0)*6000)/100;`;
const sw = code => ev(LIB + code);
// a garden bed (0), a slim planter (g3), a deep bed (g5) and a growing shelf (g6), all empty, around one sower (9). No water, so nothing grows by itself
const garden = (pick = 'lettuce', inv = {}, { crop = {}, left = {}, more = '' } = {}) => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 2}];W.applyPos();for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1};S.les={};S.st.plant=0;S.st.harvest=0;S.worn.pack=0;delete S.sowLeft;
  ${plant(3, 'slim', X0 + 28, Y0 + 40, 0)}${plant(5, 'deepbed', X0 + 84, Y0 + 28, 0)}${plant(6, 'gshelf', X0 + 56, Y0 + 44, 0)}${sower(9, PX, PY, pick, inv, left)}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 28}});for(const [i,c] of Object.entries(${JSON.stringify(crop)}))Object.assign((await import('/js/plots.js')).spot(/^g/.test(i)?i:+i).p,c);${more}`);
const OFF = (...l) => Object.fromEntries(l.map(i => [i, { a: 0 }]));
const TANK = `delete S.off.wtank;S.pos.wtank=[${X0 + 8},${Y0 + 4}];W.applyPos();W.relayout();S.tankw={wtank:12};`;

// a Farm computer (20) with this list, and the chest (30) with these crops, in the west of the east room. links: the sowers that listen to it
const PCX = X0 + 14, PCY = Y0 + 4;
const pc = (rows, { links = [9], stock = {}, id = 20, x = PCX, y = PCY, off = 0 } = {}) => `${machine('farmpc', id, x, y, `,rows:${JSON.stringify(rows.map(([k, n]) => ({ k, n })))}${off ? ',off:1' : ''}`)}for(const i of ${JSON.stringify(links)})S.objs.find(o=>o.id===i).pc=${id};if(!S.objs.some(o=>o.id===30))S.objs.push({id:30,k:'chest',x:${X0 + 10},y:${Y0 + 44},w:16,h:10,items:${JSON.stringify(stock)}});S.nid=Math.max(S.nid,40);W.relayout();`;
// every crop that lies somewhere, counted as plants for a sower: 3 for each crop, and what is left of opened ones
const WORTH = `const worth=k=>{let a=S.sowLeft?.[k]||0;for(const q of S.objs){for(const l of [q.inv,q.out,q.items])a+=3*(l?.[k]||0);a+=q.left?.[k]||0;}for(const b of Object.values(S.bits))if((b.k||'ice')===k)a+=3;a+=3*(S.bag[k]||0);return a;},grows=k=>Q.spots().reduce((a,q)=>a+(q.p.c===k?Q.manyOf(q.t):0),0);`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the project and the recipe ----
  ok('the project: Farming, Tier 4, after the Farm rover, 6 advanced and 6 deep space packs', await ev(`const t=D.TECH.farmpc;return [t[0],t[1],t[3],D.costOf('farmpc'),t[5]]`), ['Farming', 4, ['farmcart'], { sci3: 6, sci4: 6 }, 'Farm computer']);
  ok('it comes after the large glass dome as soon as that is in the game', await ev(`const before=id=>D.TECH[id][3].flatMap(k=>[k,...before(k)]);return !D.TECH.bigdome||before('farmpc').includes('bigdome')`));
  ok('it is optional: no project, recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('farmpc')),D.RECIPES.filter(r=>r[3].some(c=>c.farmpc)).length,G.MI.some(m=>/farmpc|farm computer/i.test(JSON.stringify(m)+m.map(String).join()))]`), [[], 0, false]);
  ok('every item table knows it, it takes no cable and it is kept when you pass out', await ev(`return [D.PART.farmpc,D.ITEMN.farmpc,D.TAG.farmpc,!!D.SPR.farmpc,!!D.INFO.farmpc,D.SIZE.farmpc,D.maxN('farmpc','bag'),D.canPlace('farmpc'),D.canStore('farmpc'),D.keeps('farmpc'),W.plugs({k:'farmpc'}),D.known('farmpc')]`), ['Farm computer', 'Farm computer', 'Farm PC', true, true, [16, 16], 1, true, true, true, false, false]);
  await farm(ROOMS, WALL, `S.tech={beds:1,farmpc:1};S.up.printer=1;delete S.off.print;W.applyPos();W.relayout();S.mat={ironbar:4,copperbar:4,wafer:8,glass:2,talloy:2}`);
  ok('it prints for exactly 4 iron plates, 4 copper ingots, 8 wafers, 2 glass and 2 titanium alloy', await ev(`gm.st='base';M.craft('farmpc');for(let i=0;i<200;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.farmpc,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing and the window, by mouse and finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    const x = (name, v) => `#machine [data-x="${name}${v === undefined ? '' : ':' + v}"]`, rows = () => ev(`return S.objs.find(o=>o.k==='farmpc').rows.map(r=>[r.k,r.n])`);
    await garden('lettuce', { lettuce: 2 }, { crop: OFF(0, 'g3', 'g5', 'g6'), left: { potato: 1 }, more: `S.bag={farmpc:1};S.les={};U.panel('build')` }); await hit('#build [data-place="farmpc"]'); ok(`${who}: Build finds a free place`, await ev(`return [gm.NEW?.k,gm.arrD?.ok]`), ['farmpc', true]); await zoom(1); await sleep(60); await shot(`place-${who}`); await zoom(finger ? 1.6 : 2);
    await hit('[data-mv="1"]'); await done(); ok('✓ sets it up with an empty list, steering nothing, and its lesson comes', await ev(`const c=S.objs.at(-1);return [c.k,c.rows,S.objs.some(o=>o.pc),!!S.les.farmpc]`), ['farmpc', [], false, true]);
    const id = await ev(`return S.objs.at(-1).id`); await ev(`gm.touchy=${finger}`); await press('g' + id, finger); ok('a press opens its window', await ev(`return [document.querySelector('#machine').classList.contains('on'),document.querySelector('#mtitle').textContent]`), [true, 'Farm computer #' + id]);
    await hit(x('pcadd', 'potato')); await hit(x('pcn', 10)); await hit(x('pcn', -1)); await hit(x('pcn', 1)); await hit(x('pcn', -10)); await hit(x('pcn', -1)); ok('a crop comes in at 12, and four buttons change it', await rows(), [['potato', 11]]);
    await hit(x('pcadd', 'lettuce')); await hit(x('pcup', 'lettuce')); ok('▲ puts a crop first', await rows(), [['lettuce', 12], ['potato', 11]]);
    for (const k of ['strawberry', 'herbs', 'carrot', 'tomato']) await hit(x('pcadd', k)); ok('after 6 crops the list is full', [(await rows()).length, await ev(`return [document.querySelectorAll('#machine [data-x^="pcadd"]').length,/The list is full/.test(document.querySelector('#minv').textContent)]`)], [6, [0, true]]); await shot(`list-${who}`);
    for (const k of ['strawberry', 'herbs', 'carrot', 'tomato']) await hit(x('pcdel', k)); await hit(x('pcsel', 'potato')); await hit(x('pcn', -10)); await hit(x('pcn', -1)); ok('✕ takes a crop off, and an amount never goes under 1', [await rows(), await ev(`return document.querySelector('#machine [data-x="pcn:-1"]').disabled`)], [[['lettuce', 12], ['potato', 1]], true]);
    await hit(x('pclink', 9)); ok('Connect makes the sower listen, and its choice, crops and rest stay', await sw(`return [o.pc,o.pick,o.inv,o.left]`), [id, 'lettuce', { lettuce: 2 }, { potato: 1 }]); await shot(`linked-${who}`);
    await hit(x('pcoff')); const paused = await sw(`return [W.obj('g${id}').off,F.pcText(W.obj('g${id}')),Z.sowerText(o)]`); await hit(x('pcoff')); ok('Pause and Resume', [paused, await ev(`return 'off' in W.obj('g${id}')`)], [[1, 'Paused', 'Its farm computer is paused'], false]);
    await ev(`U.panel(null)`); await press('g9', finger); ok('the window of the sower names its computer instead of the choice', await ev(`const p=document.querySelector('#machine');return [/Farm computer #${id}/.test(p.innerText),p.querySelectorAll('[data-x^="xpick"]').length]`), [true, 0]); await shot(`sower-${who}`);
    await hit(x('pcunlink', 9)); ok('Disconnect there gives the choice back, with everything still in it', await sw(`return [o.pc??0,o.pick,o.inv,o.left,document.querySelectorAll('#machine [data-x^="xpick"]').length>3]`), [0, 'lettuce', { lettuce: 2 }, { potato: 1 }, true]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- what counts ----
  await garden('lettuce', {}, { crop: { 0: { c: 'lettuce', g: .5, m: 1 }, g5: { c: 'lettuce', g: .5, m: 1, a: 0 }, g6: { c: 'lettuce', g: 1, m: 1 }, g3: { x: 'lettuce' } }, more: pc([['lettuce', 99]], { stock: { lettuce: 5, iron: 3 } })
    + `S.drives={1:{tier:'disk1',items:{lettuce:20}},2:{tier:'disk1',items:{lettuce:400}}};S.objs.push({id:31,k:'drack',x:${X0 - 40},y:${Y0},w:16,h:16,bays:[1,null,null,null]});S.objs.push({id:32,k:'dterm',x:${X0 - 20},y:${Y0},w:16,h:12});S.dataLinks=[['g31','g32']];S.objs.push({id:33,k:'picker',x:${X0 - 40},y:${Y0 + 20},w:16,h:16,out:{lettuce:7}});S.objs.push({id:34,k:'farmcart',x:${X0 - 40},y:${Y0 + 38},w:16,h:16,items:{lettuce:3}});S.bag={lettuce:4,'disk@2':1};S.mat={lettuce:8};S.hop={lettuce:8};S.objs.find(o=>o.id===9).inv={lettuce:6};W.relayout();` });
  ok('chests and racks are stock, once each and without power; plants, pickers and rovers are on the way; nothing else counts', await sw(`(await import('/js/datanet.js')).relinkData();const s=F.survey();return [s.stock,s.way,F.missing(c.rows[0],s)]`), [{ lettuce: 25 }, { lettuce: 13 }, 61]);

  // ---- targets and their order ----
  await garden('potato', { lettuce: 9 }, { more: pc([['lettuce', 2]]) + `S.cr=77;` });
  ok('it plants what is missing and then stops, whatever the sower chose itself, for crops and no credits', await sw(WORTH + `go(30);return [what().filter(Boolean),S.st.plant,o.inv.lettuce,o.left,S.cr,kw(),Z.sowerText(o),o.pick]`), [['lettuce', 'lettuce'], 2, 8, { lettuce: 1 }, 77, 0, 'Enough of everything on the list', 'potato']);
  ok('a crop out of the chest is one more plant', await sw(`W.obj('g30').items={lettuce:1};Q.emptyPlot(q(0));go(9);const a=what().filter(Boolean).length;W.obj('g30').items={};go(9);return [a,what().filter(Boolean).length]`), [1, 2]);
  await garden(null, { potato: 9 }, { left: { lettuce: 2 }, more: pc([['lettuce', 2], ['potato', 9]]) });
  ok('the top crop goes first, then the next one, and saved plants of an opened crop are used', await sw(`go(8.2);const a=what();go(8);return [a.filter(k=>k==='lettuce').length,a.filter(Boolean).length,what().filter(k=>k==='potato').length,o.left,o.inv.potato]`), [2, 2, 1, { potato: 2 }, 8]);
  await garden(null, { potato: 9 }, { crop: OFF('g6'), more: pc([['lettuce', 9], ['potato', 9]]) }); ok('a crop that is short does not hold up the next one', await sw(`go(13);return [what().filter(k=>k==='potato').length,Z.rowText(c,c.rows[0],F.survey())]`), [3, { t: 'Waiting for an empty place', on: true }]);
  await garden(null, { lettuce: 9 }, { crop: OFF(0, 'g3', 'g5'), left: { potato: 9 }, more: pc([['potato', 9], ['lettuce', 9]]) }); ok('nor does one without a place that suits it', await sw(`go(5);return [q('g6').c,o.left.potato,Z.rowText(c,c.rows[0],F.survey())]`), ['lettuce', 9, { t: 'Potato needs deeper soil than a growing shelf', on: false }]);
  await garden(null, {}, { more: pc([['lettuce', 9]]) }); ok('without crops it waits and says which crop to bring', await sw(`go(9);return [what().some(Boolean),Z.sowerText(o),Z.sowerState(o).blocked,Z.rowText(c,c.rows[0],F.survey()),kw()]`), [false, 'Waiting for lettuce', true, { t: 'Put lettuce in a connected sower', on: false }, 0]);
  await garden(null, { lettuce: 9 }, { crop: OFF(0, 'g3', 'g5'), more: pc([['lettuce', 1]]) }); ok('a shelf is planted whole, so only its second plant can be too many', await sw(`go(20);return [q('g6').c,S.st.plant]`), ['lettuce', 2]);
  await garden(null, { carrot: 9 }, { more: pc([['carrot', 9]]) }); ok('a crop you do not own is never planted', await sw(`S.up.carrot=0;go(9);return what().some(Boolean)`), false);
  await garden(null, { lettuce: 9 }, { crop: { 0: { x: 'potato' }, ...OFF('g3', 'g5') }, more: pc([['lettuce', 9]]) }); ok('switched off, withered and growing places are left alone, and nothing is cleared', await sw(`go(20);return [what(),q(0).x,q('g3').a,q('g5').a]`), [[null, null, null, 'lettuce'], 'potato', 0, 0]);
  await garden(null, { lettuce: 9 }, { more: pc([['lettuce', 9]]) }); ok('a place you have a job for is yours', await sw(`M.P.queue=[{k:'plot',i:0,seed:'potato'},{k:'use',id:'g3',cmd:'take',i:'g3take'}];go(20);const a=what();M.P.queue=[];go(9);return [a.map(Boolean),what().every(Boolean)]`), [[false, false, true, true], true]);

  // ---- only what is connected ----
  await garden('lettuce', { lettuce: 9 }, { more: sower(10, X0 + 40, Y0 + 20, 'potato', { potato: 9 }) + machine('picker', 11, X0 + 90, Y0 + 4, ',out:{herbs:2}') + pc([['herbs', 9]], { stock: { iron: 2 } }) });
  ok('the connected sower waits for its list, and the other one, the picker, the chest and the base go on as they were', await sw(`const b=W.obj('g10'),keep=()=>JSON.stringify([S.sw,S.setbar,S.keep,S.asks,S.mlinks,S.off,S.up,W.obj('g30').items,W.obj('g11').out]),a=keep();go(17);return [what().filter(Boolean),o.inv,b.inv.potato<9,b.pc??0,keep()===a]`), [['potato', 'potato', 'potato'], { lettuce: 9 }, true, 0, true]);

  // ---- several sowers and computers ----
  await garden(null, { lettuce: 9 }, { more: sower(10, X0 + 40, Y0 + 20, null, { lettuce: 9 }) + pc([['lettuce', 1]], { links: [9, 10] }) }); ok('two sowers never plant for the same shortage', await sw(`go(20);return [S.st.plant,Z.supply(o,'lettuce')+Z.supply(W.obj('g10'),'lettuce')]`), [1, 53]);
  await garden(null, { lettuce: 9 }, { more: sower(10, X0 + 40, Y0 + 20, null, { potato: 9 }) + pc([['potato', 1], ['lettuce', 2]], { links: [9, 10] }) }); ok('with a crop each they share the list', await sw(`go(20);return [what().filter(k=>k==='potato').length,what().filter(k=>k==='lettuce').length]`), [1, 2]);
  await garden(null, { lettuce: 9 }, { more: sower(10, X0 + 40, Y0 + 20, null, { lettuce: 9 }) + pc([['lettuce', 2]]) + pc([['lettuce', 3]], { links: [10], id: 21, x: X0 + 90 }) });
  ok('two computers with the same crop plant for the highest amount and not for the sum', await sw(`go(30);return S.st.plant`), 3);
  ok('a sower listens to one computer: another one cannot take it', await sw(`const d=W.obj('g21');gm.xmId=21;U.panel('machine');U.hud();const b=document.querySelector('#machine [data-x="pclink:9"]').disabled;U.doX('pclink:9');U.doX('pcunlink:9');const a=[b,F.connect(d,o),o.pc];gm.xmId=20;U.doX('pcunlink:9');gm.xmId=21;U.doX('pclink:9');const e=o.pc;U.panel(null);return [a,e]`), [[true, false, 20], 21]);

  // ---- power, pausing, moving, picking up ----
  await garden(null, { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6'), more: pc([['lettuce', 9]]) }); ok('0.5 kW with a list and a sower, 0 paused, without a list or without a sower, and 2 kW for the sower; both are in the forecast', await sw(`const p=()=>Math.round((gm.wants.farmpc||0)*6000)/100,l=[];go(.05);l.push(p(),kw());c.off=1;go(.05);l.push(p(),kw());delete c.off;const r=c.rows;c.rows=[];go(.05);l.push(p());c.rows=r;delete o.pc;go(.05);l.push(p());o.pc=20;go(.05);S.objs=S.objs.filter(x=>x.k!=='rtg');S.t=D.DAY+40;S.core=S.power=.4;const a=M.forecast().off;gm.wants.farmpc=5;const b=M.forecast().off;return [l,b!==null&&(a===null||b<=a)]`), [[.5, 2, 0, 0, 0, 0], true]);
  await garden('lettuce', { lettuce: 9 }, { left: { potato: 1 }, more: pc([['potato', 9]]) }); ok('a blackout and a pause change nothing', await sw(`const s=()=>JSON.stringify([what(),o.inv,o.left,o.pick,o.pc,c.rows]),a=s();go(20,{power:0});const b=s();c.off=1;go(20);return [a===b,a===s(),S.st.plant]`), [true, true, 0]);
  ok('disconnected it goes back to its own choice', await sw(`F.disconnect(o);go(4.1);return [what().filter(Boolean),o.left]`), [['lettuce'], { potato: 1, lettuce: 2 }]);
  await garden('potato', { lettuce: 9 }, { more: pc([['lettuce', 1]]) }); ok('with another crop in the slot than its choice it waits and says so, and nothing is thrown away', await sw(`go(9);F.disconnect(o);go(9);return [what().filter(Boolean),o.inv,Z.sowerText(o)]`), [['lettuce'], { lettuce: 8 }, 'Take the lettuce out first']);
  await garden('potato', { lettuce: 9 }, { more: pc([['lettuce', 9]]) }); ok('moving the computer: it works on, keeps its list and its sowers, and shows them', await sw(`I.startMove('g20');I.dragItem(${X0 + 40},${Y0 + 12});const n=(await import('/js/render.js')).pcPreview(c,true).length;go(4.1);const a=[gm.arrD.ok,n,what().filter(Boolean).length];I.endMove(true);go(4.1);return [a,c.x-${X0},o.pc,c.rows.length,what().filter(Boolean).length]`), [[true, 1, 1], 40, 20, 1, 2]);
  await garden('potato', { lettuce: 9 }, { left: { potato: 2 }, more: pc([['lettuce', 9]]) }); ok('picking it up: its sowers go back to their choice with everything in them, and no other thing changes', await sw(`U.use('g20','take');return [!!W.obj('g20'),S.bag.farmpc,o.pc??0,o.pick,o.inv,o.left]`), [false, 1, 0, 'potato', { lettuce: 9 }, { potato: 2 }]);
  await garden('potato', {}, { left: { potato: 2 }, more: pc([['lettuce', 9]]) }); ok('picking up a connected sower keeps its rest for the next one, which is not connected', await sw(`U.use('g9','take');const a={...S.sowLeft};M.finish({k:'build',kind:'sower',x:${PX},y:${PY},w:16,h:16});const b=S.objs.at(-1);return [a,b.left,b.pc??0,F.sowersOf(c).length]`), [{ potato: 2 }, { potato: 2 }, 0, 0]);

  // ---- hatches ----
  const LX = PX - 4, LY = PY + 8;
  const feed = items => `{const k=W.tileKey(${LX},${LY}),[kx,ky]=k.split(',').map(Number),at=n=>(kx-n)+','+ky;S.belts[k]=0;S.hat[k]={t:'hin',c:0};S.belts[at(1)]=0;S.belts[at(2)]=0;S.hat[at(2)]={t:'hout',c:0};const cr=W.tileRect(at(3));S.objs.push({id:11,k:'chest',x:cr.x-8,y:cr.y-1,w:16,h:10,items:${JSON.stringify(items)}});W.relayout();}`;
  await garden(null, { lettuce: 64 }, { more: feed({ potato: 40 }) + pc([['potato', 42]]) });
  ok('a hatch brings what is missing, also with another crop in the slot, one crop at a time and without loss', await sw(WORTH + `const s=worth('potato');let most=0;for(let i=0;i<400;i++){go(.05);most=Math.max(most,o.left.potato||0);}return [what().filter(k=>k==='potato').length>=2,o.inv,most<=5,worth('potato')+what().filter(k=>k==='potato').length===s]`), [true, { lettuce: 64 }, true, true]);
  await garden('potato', {}, { more: feed({ potato: 40 }) + pc([['potato', 3]]) }); ok('with enough of a crop the line waits', await sw(`go(30);const k=W.tileKey(${LX},${LY});return [full(o.inv),S.st.plant,o.left,S.bits[k]?.k,B.pieceState(k)]`), [{}, 0, {}, 'potato', 'Automatic sower has no room for this']);
  await garden(null, {}, { more: feed({ lettuce: 5 }) + pc([['lettuce', 99]], { off: 1 }) }); ok('and with a pause too, with the reason', await sw(`go(10);return [full(o.inv),o.left,B.pieceState(W.tileKey(${LX},${LY}))]`), [{}, {}, 'Automatic sower: its farm computer is paused']);
  await garden('lettuce', {}, { more: `S.bag={lettuce:5,potato:5,herbs:5};` + pc([['potato', 9]]) }); ok('by hand the slot takes crops of the list only', await sw(`gm.xmId=9;U.panel('machine');U.hud();U.doX('xfeed');U.panel(null);return [full(o.inv),S.bag]`), [{ potato: 5 }, { lettuce: 5, potato: 0, herbs: 5 }]);

  // ---- saving ----
  await garden('herbs', { lettuce: 4 }, { crop: OFF(0, 'g3', 'g5', 'g6'), left: { potato: 2 }, more: pc([['potato', 9], ['lettuce', 5]], { off: 1 }) }); await reload();
  ok('a reload keeps the list, the pause, the connection and what is in the sower, in a v7 save', await sw(`return [S.v,c.rows,c.off,o.pc,o.pick,full(o.inv),o.left]`), [7, [{ k: 'potato', n: 9 }, { k: 'lettuce', n: 5 }], 1, 20, 'herbs', { lettuce: 4 }, { potato: 2 }]);
  await garden(null, { lettuce: 4 }, { crop: OFF('g3', 'g5', 'g6'), more: pc([['lettuce', 1]]) }); await sw(`go(2.5)`); await ev(`S.last=Date.now()`); await reload(); ok('and in the middle of its work, without planting or paying twice', await sw(`go(9);return [q(0).c,o.inv.lettuce,o.left,S.st.plant]`), ['lettuce', 3, { lettuce: 2 }, 1]);
  const clean = objs => ev(`const f=V.fresh();f.objs=${objs};return V.merge(JSON.parse(JSON.stringify(f))).objs.map(o=>o.k==='farmpc'?[o.w,o.h,o.rows,'off' in o]:o.pc??null)`);
  ok('damaged lists and connections are repaired', await clean(`[{id:1,k:'farmpc',x:0,y:0,w:99,off:'x',rows:[{k:'lettuce',n:3.7},{k:'lettuce',n:9},null,{k:'iron',n:5},{k:'constructor',n:5},{k:'potato',n:-1},{k:'herbs',n:1e12},{k:'carrot',n:'z'}]},{id:2,k:'farmpc',x:0,y:40,rows:'no'},{id:3,k:'sower',x:40,y:0,pc:1},{id:4,k:'sower',x:60,y:0,pc:77},{id:5,k:'sower',x:80,y:0,pc:'g1'},{id:6,k:'chest',x:99,y:0,w:16,h:10,items:{},pc:1}]`), [[16, 16, [{ k: 'lettuce', n: 3 }, { k: 'herbs', n: 9999 }], false], [16, 16, [], false], 1, null, null, null]);
  ok('more than 6 rows are cut, and a farm from before loads unchanged', await ev(`const f=V.fresh();f.objs=[{id:1,k:'farmpc',x:0,y:0,rows:D.KEYS.map(k=>({k,n:2}))}];const n=V.merge(JSON.parse(JSON.stringify(f))).objs[0].rows.length;const h=V.fresh();h.nid=5;h.objs=[{id:3,k:'sower',big:0,x:0,y:0,w:16,h:16,e:0,dust:0,pick:'lettuce',inv:{lettuce:2},inList:[],left:{potato:1},prog:1}];const t=JSON.stringify(h),a=JSON.parse(t),g=V.merge(JSON.parse(t));return [n,Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k]))]`), [6, []]);

  // ---- eight hours: two crops, two sowers, a picker, a line to the chest, and a player who takes crops out ----
  // the picker gives everything to the silo; two lines bring one crop each back out of small chests that are filled from the silo once a minute, as a player or a sorter would
  const loop = `S.objs=S.objs.filter(o=>!o.plot);for(const k in S.plots)S.off['p'+k]=1;S.up.drip=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,farmcart:1,farmpc:1};
    for(let i=0;i<6;i++)S.objs.push({id:100+i,k:'slim',x:${X0 + 24}+i%2*24,y:${Y0}+(i/2|0)*8,w:24,h:8,plot:{c:null,g:0,m:1}});
    S.objs.push({id:12,k:'picker',x:${X0 + 40},y:${Y0 + 26},w:16,h:16},{id:13,k:'farmcart',x:${X0 + 40},y:${Y0 + 56},w:16,h:16},{id:14,k:'silo',x:${X0 + 58},y:${Y0 + 56},w:22,h:14,items:{lettuce:6,potato:6}});
    Object.assign(S.objs.find(o=>o.id===9),{x:${X0 + 22},y:${Y0 + 26}});S.objs.push({id:10,k:'sower',x:${X0 + 58},y:${Y0 + 26},w:16,h:16,inv:{},left:{}});S.nid=200;
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 160},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}
    for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true});W.relayout();S.t=60;S.st.harvest=S.st.plant=0;globalThis.EATEN=0;`;
  const eight = (a, b, more = '') => farm([[6, 4], [7, 4], [6, 5], [7, 5]], WALL, `for(const k of D.KEYS)S.up[k]=1;S.les={};delete S.sowLeft;${sower(9, PX, PY, null)}${loop}${pc([['lettuce', a], ['potato', b]], { links: [9, 10], x: X0 + 90, y: Y0 + 30 })}${more}W.relayout();`);
  // once a minute, at home and away alike: the player eats eat of each crop, and gives the first sower one lettuce and the second one potato when they run out
  const TICK = `const silo=()=>W.obj('g14').items,b=W.obj('g10'),serve=eat=>{for(const [m,k] of [[o,'lettuce'],[b,'potato']]){for(let i=0;i<eat;i++)if(silo()[k]>2){silo()[k]--;EATEN++;}if(Z.supply(m,k)<3&&silo()[k]>0){silo()[k]--;m.inv[k]=(m.inv[k]||0)+1;}}};
    const lay=()=>{let n=0;for(const x of S.objs)for(const l of [x.inv,x.out,x.items])for(const k in l||{})if(D.KEYS.includes(k))n+=l[k];return n;},left=()=>[o,b].reduce((a,m)=>a+Object.values(m.left).reduce((x,y)=>x+y,0),0),whole=s=>(s+S.st.harvest-EATEN-lay())*3===S.st.plant+left(),most=()=>{const s=F.survey();return Math.max(...c.rows.map(r=>(s.stock[r.k]||0)+(s.way[r.k]||0)-r.n));};`;
  const away = eat => sw(TICK + `const s=lay(),cr=S.cr;let bad=0,over=-99,ms=0;for(let i=0;i<480;i++){serve(${eat});const t=performance.now();M.catchUp(60);ms+=performance.now()-t;if(!whole(s))bad++;over=Math.max(over,most());}return {bad,over,ms,got:S.st.harvest,plant:S.st.plant,eaten:EATEN,cr:S.cr===cr,items:{...silo()}}`);
  await eight(30, 20); await shot('eight'); const a8 = await away(1);
  await eight(30, 20); const h8 = await sw(TICK + `const s=lay();let bad=0,over=-99;for(let i=0;i<480;i++){serve(1);for(let j=0;j<600;j++){S.bar=S.air=1;M.sim(.1);}if(!whole(s))bad++;over=Math.max(over,most());}return {bad,over,got:S.st.harvest,plant:S.st.plant,eaten:EATEN}`);
  console.log(`     8 hours away: ${Math.round(a8.ms)} ms, ${a8.got} harvested, ${a8.plant} planted, ${a8.eaten} taken out; at home ${h8.got}, ${h8.plant} and ${h8.eaten}`);
  ok('8 hours away and at home: every crop accounted for once a minute, no credits, never above the amounts, the same within 2%', [a8.bad, h8.bad, a8.cr, a8.over <= 0, h8.over <= 0, a8.plant > 100, Math.abs(h8.plant / a8.plant - 1) < .02], [0, 0, true, true, true, true, true]); ok('worked out in under 5 seconds', a8.ms < 5000);
  await eight(6, 6); const calm = await sw(TICK + `const s=lay();M.catchUp(28800);return [S.st.plant,whole(s),{...silo()}]`); ok('8 hours with enough of everything: nothing is planted or moved', calm, [0, true, { lettuce: 6, potato: 6 }]);
  await eight(500, 9, `S.objs.find(o=>o.id===14).items={iron:64*63,lettuce:60};S.objs.find(o=>o.id===9).inv={lettuce:64};`); ok('8 hours with full storage: the crops wait in the rover and the picker and count, so planting stops and nothing is lost', await sw(TICK + `const s=lay();c.rows[0].n=140;M.catchUp(28800);const l=F.survey();return [whole(s),l.stock.lettuce,l.stock.lettuce+l.way.lettuce,W.obj('g12').out.lettuce>40]`), [true, 64, 140, true]);
  await eight(30, 20, `S.objs=S.objs.filter(o=>o.k!=='rtg');S.wires=[];`); ok('8 hours without power: nothing changes', await sw(TICK + `S.t=D.DAY+40;o.inv={lettuce:9};S.power=S.core=0;S.sw.lamps=0;const s=lay();let n=0;for(let i=0;i<3600;i++){S.power=0;M.sim(1);n=Math.max(n,S.st.plant);}return [n,lay()===s,c.rows.length,o.pc]`), [0, true, 2, 20]);
  await garden(null, {}, { more: `S.objs=S.objs.filter(o=>!o.plot&&o.k!=='sower');S.off.p0=1;for(let i=0;i<60;i++)S.objs.push({id:400+i,k:'pot',x:${X0}+i%20*5,y:${Y0}+(i/20|0)*8,w:8,h:8,plot:{c:null,g:0,m:0}});for(let i=0;i<4;i++){S.objs.push({id:600+i,k:'farmpc',x:${X0}+i*20,y:${Y0 + 40},w:16,h:16,rows:D.KEYS.slice(0,6).map(k=>({k,n:500}))});}for(let i=0;i<12;i++)S.objs.push({id:500+i,k:'sower',x:${X0}+i*8,y:${Y0 + 30},w:16,h:16,pc:600+i%4,inv:{lettuce:64},left:{}});for(let i=0;i<30;i++)S.objs.push({id:700+i,k:'silo',x:0,y:0,w:22,h:14,items:{lettuce:1,iron:9}});` });
  const busy = await ev(LIB + `const t=performance.now();for(let i=0;i<3600;i++){S.power=S.core=20;S.bar=S.air=1;M.sim(1);}return [(performance.now()-t)/3600,S.st.plant]`); console.log(`     60 pots, 12 sowers, 4 computers and 30 chests: ${busy[0].toFixed(3)} ms a step`); ok('many machines stay cheap', [busy[0] < 1, busy[1]], [true, 60]);

  // ---- picture and words ----
  await garden(null, { lettuce: 9 }, { more: pc([['lettuce', 10], ['potato', 4]], { stock: { lettuce: 5, potato: 4 } }) }); ok('the picture shows the crop that is short and how much there is', await sw(`const l=[F.pcState(c)];c.rows[0].n=5;l.push(F.pcState(c));c.off=1;l.push(F.pcState(c));return l.map(s=>[s.crop,s.stock])`), [['lettuce', .5], ['lettuce', 1], [null, 0]]);
  await ev(`delete S.objs.find(o=>o.id===20).off;S.power=S.core=20;M.sim(.05);U.panel('power')`); ok('the power window names it', /Farm computers.*500 W/.test(await text('#pinfo'))); await ev(`U.panel(null)`);
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
    const finger = w < 1000; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden('lettuce', { lettuce: 2 }, { more: sower(10, X0 + 40, Y0 + 20, 'potato') + pc([['strawberry', 9999], ['lettuce', 12], ['potato', 8], ['tomato', 9], ['carrot', 9]], { stock: { strawberry: 1234 } }) }); await ev(`gm.xmId=20;gm.touchy=${finger};Object.assign(M.P,{x:${PCX + 8},y:${PCY + 24}});M.sim(.05);U.panel('machine');U.hud();if(!document.querySelector('#machine .pcn'))U.doX('pcsel:strawberry')`); await sleep(80); await shot(`fit-${w}x${h}`);
    ok(`${w} by ${h}: the window fits and its buttons are at least 44 high`, await ev(`const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('#mstat button,#minv button,#mout button')];return [r.left>=0,r.right<=innerWidth+1,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1,b.length>=20,b.filter(e=>e.getBoundingClientRect().height<43.5||e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)]`), [true, true, true, true, true, []]); await ev(`U.panel(null)`);
  }
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden(null, { lettuce: 2 }, { more: pc([['lettuce', 9]]) + `S.les.farmpc=2;` }); await ev(`gm.touchy=${finger}`); await menu('g20', finger); await shot(`menu-${who}`);
    ok(`${who}: its menu says what it does`, await ev(`const r=Object.fromEntries(U.statsOf('g20').rows),b=document.querySelector('#ctx').getBoundingClientRect();return [r.Status,r['Crops to keep'],r['Connected sowers'],r.Uses.replace(/<[^>]*>/g,''),b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight]`), ['1 crop to plant', 1, 1, '500 W', true]);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='farm computer';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:rec:farmpc"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok('Field Guide: the recipe tells power, list and what counts', [t.includes('500 W'), t.includes('up to 6 crops'), t.includes('chests and drive racks'), t.includes('never spends credits'), /undefined|NaN|[{}|]/.test(t), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:farmpc"]')`)], [true, true, true, true, false, true]);
    await hit('#helppage [data-x="fg:go:les:farmpc"]'); const l = await text('#helppage'); ok('its lesson has words for this device and counts as read', [l.includes(finger ? 'Tap it, press' : 'Click it, press'), await ev(`return S.les.farmpc`)], [true, 1]);
    await ev(`U.doX('fg:go:how:Farm computer',1);U.hud()`); const h = await text('#helppage'); await shot(`how-${who}`); ok('and there is a page about how it works', [h.includes('Does not count'), h.includes('use a sorter'), h.includes('Paused or disconnected'), /undefined|NaN|[{}|]/.test(h)], [true, true, true, false]); await ev(`U.panel(null)`);
  }

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
