// The Growing shelf, in headless Chromium: one plot with two plants, its project, printing, placing and turning, every charge and harvest in twos, water, lamp and drip, withering, clearing, moving, saves, being away, words and pictures, by mouse and finger.
// node tests/shelf.mjs [screenshot folder]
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
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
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
const SIZES = { slim: [24, 8], pot: [8, 8], gshelf: [24, 8] };
const box = id => ev(`const r=W.item('${id}');return [r.x,r.y,r.w,r.h]`);
// a garden bed, a shelf that lies flat (g3) and a turned one (g5) in the east room, a full water tank in the west one, and the astronaut between them
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};${plant(3, 'gshelf', X0 + 60, Y0 + 40, 0, crop)}${plant(5, 'gshelf', X0 + 92, Y0 + 8, 1, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1,herbs:1,glight:1,gshelf:1};S.seed='lettuce';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const WET = `Math.round(Object.values(S.tankw).reduce((a,b)=>a+b,0)*100)/100`;
const two = async (width, height, finger) => { await screen(width, height, finger); await zoom(finger ? 1.6 : 2); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- the project and the recipe ----
  ok('6 iron plates, 2 copper ingots and 2 wafers, as big as a slim planter, one a slot', await ev(`return [D.RECIPES.find(r=>r[0]==='gshelf')[3],D.SIZE.gshelf,D.dim('gshelf'),D.maxN('gshelf','bag'),D.canPlace('gshelf'),D.STK.gshelf]`), [[{ ironbar: 6, copperbar: 2, wafer: 2 }], [24, 8], [1, 1], 1, true, 1]);
  ok('Farming, Tier 2, 4 field and 4 tech packs, without the advanced bench', await ev(`const B=await import('/js/bench.js');return [D.TECH.gshelf[0],D.TECH.gshelf[1],D.costOf('gshelf'),D.TECH.gshelf[5],B.needsAI('gshelf')]`), ['Farming', 2, { sci1: 4, sci2: 4 }, 'Growing shelf', false]);
  ok('it comes after the Shared grow light', await ev(`return D.TECH.gshelf[3]`), ['glight']);
  ok('optional: no project, recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('gshelf')),D.RECIPES.filter(r=>r[3].some(c=>c.gshelf)).length,G.MI.filter(m=>/shelf/i.test(m.map(String).join())).length]`), [[], 0, 0]);
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `gm.touchy=${finger};S.objs=[];S.off.p0=1;S.res=null;S.les={};S.tech={beds:1,potato:1,glight:1};S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 66},${Y0 + 12}];W.applyPos();W.relayout();S.bag={sci1:4,sci2:4};S.mat={ironbar:6,copperbar:2,wafer:2};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    await ev(`gm.tsel='gshelf';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="gshelf"]').click()`); await sleep(80); await shot(`tree-${who}`);
    ok(`${who}: known only after the study, which takes the packs once`, [await ev(`return D.known('gshelf')`), (await hit('#techinfo .go'), await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<40*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,D.known('gshelf'),S.les.gshelf]`))], [false, ['gshelf', 0, 0, true, 2]]);
    await ev(`S.bag={};Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 34},path:[],queue:[],cur:null});gm.st='base';U.panel('craft')`); await hit('[data-x="pick:gshelf"]'); await shot(`print-${who}`); await hit('[data-craft="gshelf"]');
    ok(`${who}: the base printer makes one of exactly that`, await ev(`for(let i=0;i<400&&S.job;i++){S.power=20;M.sim(.1);}const r=[S.out.gshelf,['ironbar','copperbar','wafer'].map(k=>S.mat[k]||0)];U.xfer('out','bag','gshelf',1);U.panel(null);return [...r,S.bag.gshelf]`), [1, [0, 0, 0], 1]);
    await hit('#bbuild'); await hit('[data-place="gshelf"]'); const flat = await box('new'); await hit('[data-mv="turn"]'); const turned = await box('new'); await hit('[data-mv="turn"]');
    ok(`${who}: Build finds a place, and ↻ turns it around its middle`, [flat.slice(2), turned, await box('new'), await ev(`return gm.arrD.ok`)], [[24, 8], [flat[0] + 8, flat[1] - 8, 8, 24], flat, true]);
    await hit('[data-mv="0"]'); ok('✕ costs nothing', await ev(`return [S.bag.gshelf,S.objs.length,gm.arr]`), [1, 0, false]);
    await ev(`I.startPlace('gshelf')`); await hit('[data-mv="1"]'); await done(); ok('✓ puts it down with one empty plot', await ev(`const o=S.objs[0];return [S.bag.gshelf,o.k,o.w,o.h,o.plot]`), [0, 'gshelf', 24, 8, { c: null, g: 0, m: 0 }]);
  }

  // ---- one press for two plants ----
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'finger' : 'mouse';
    for (const [k, cost] of [['lettuce', 4], ['strawberry', 24], ['herbs', 12], ['tomato', 30]]) for (const id of ['g3', 'g5']) {
      await garden({}, `gm.touchy=${finger};S.seed='${k}'`); await press(id, finger); const r = [[(await plot(id)).c, await ev(`return 200-S.cr`)]];
      await press(id, finger); r.push(await ev(`return [12-${WET},W.obj('${id}').plot.m>.9]`)); await floats();
      await ev(`${RUN}ripe(W.obj('${id}').plot)`); await press(id, finger); r.push([(await floats()).filter(t => t.startsWith('+')), await ev(`return [S.bag.${k},S.st.plant,S.st.harvest,W.obj('${id}').plot.c,W.obj('${id}').plot.n??0]`)]);
      const name = { lettuce: 'Lettuce', strawberry: 'Strawberry', herbs: 'Herbs', tomato: 'Tomato' }[k], stays = k !== 'lettuce';
      if (stays) { await ev(`${RUN}ripe(W.obj('${id}').plot)`); await press(id, finger); r.push(await ev(`return [S.bag.${k},200-S.cr,W.obj('${id}').plot.n]`)); }
      ok(`${who}, ${k}, ${id === 'g3' ? 'flat' : 'turned'}: two seeds, two water and two to harvest, one press each`, r, [[k, cost], [2, true], [[`+2 ${name}`], [2, 2, 2, stays ? k : null, stays ? 1 : 0]], ...(stays ? [[4, cost, 2]] : [])]);
    }
  }
  await two(1440, 900, false);
  await garden(); const hover = async () => { const p = await spot(X0 + 72, Y0 + 44); await ev(`gm.panned=true`); await mouse('mouseMoved', p, { button: 'none', buttons: 0 }); await sleep(60); return ev(`return document.querySelector('#tip').textContent`); };
  ok('pointing at it tells the price of both', [await hover(), await ev(`Object.assign(W.obj('g3').plot,{c:'lettuce',g:1,m:1})`).then(hover)], ['Plant 2 × lettuce, costs 4', 'Harvest 2 × lettuce']);

  // ---- what does not fit, and prices to the coin ----
  const plantAs = (k, cr, up = 1) => ev(`const p=W.obj('g3').plot;Object.assign(p,{c:null,g:0,m:0});S.cr=${cr};S.up.${k}=${up};S.seed='${k}';M.addTask({k:'plot',i:'g3',seed:'${k}'});run(12,()=>!M.P.cur&&!M.P.queue.length);return [p.c,S.cr]`);
  await garden(); ok('roots and grapes are refused for no coins', [await plantAs('potato', 200), await plantAs('carrot', 200), await plantAs('grapes', 200)], Array(3).fill([null, 200]));
  ok('and the reason is plain', await ev(`const Q=await import('/js/plots.js');return ['potato','carrot','grapes'].map(k=>Q.cropWhy(Q.SOIL.gshelf,k))`), ['Potato needs deeper soil than a growing shelf', 'Carrot needs deeper soil than a growing shelf', 'Grapes do not fit in a growing shelf']);
  await ev(`S.up.strawberry=1`); ok('one coin short plants nothing and takes nothing, the exact price takes it all', [await plantAs('strawberry', 23), await plantAs('strawberry', 24)], [[null, 23], ['strawberry', 0]]);
  ok('a seed you do not have stays out', await plantAs('herbs', 200, 0), [null, 200]);
  ok('lettuce is free for who cannot pay for both, and a price is never paid in part', [await plantAs('lettuce', 0), await plantAs('lettuce', 1), await plantAs('lettuce', 2), await plantAs('lettuce', 3), await plantAs('lettuce', 4), await plantAs('lettuce', 5)], [['lettuce', 0], ['lettuce', 1], ['lettuce', 2], ['lettuce', 3], ['lettuce', 0], ['lettuce', 1]]);
  ok('a garden bed keeps its own price and its free lettuce', await ev(`return [0,1,2,3].map(c=>{S.cr=c;return D.seedCost('lettuce');})`), [0, 0, 2, 2]);
  await garden({}, `S.bag={support:1}`); await menu('g3'); ok('no Add support in its menu, and it is refused', await ev(`const a=document.querySelectorAll('#ctx [data-cmd^="prop"]').length;U.hideCtx();U.use('g3','propUp');return [a,W.obj('g3').plot.s??0,S.bag.support,[...document.querySelectorAll('.float')].some(e=>e.textContent==='A growing shelf cannot hold a plant support')]`), [0, 0, 1, true]);

  // ---- drag and queue ----
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'finger' : 'mouse';
    const stroke = async (from, to) => { await settle(); await ev(`gm.panned=true;gm.camX=${X0 + 78}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2`); const a = await spot(...from), b = await spot(...to), at = i => ({ x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12 }); for (let i = 0; i <= 12; i++) { if (finger) await touch(i ? 'touchMove' : 'touchStart', at(i)); else await mouse(i ? 'mouseMoved' : 'mousePressed', at(i)); await sleep(15); } if (finger) await touch('touchEnd'); else await mouse('mouseReleased', b); await sleep(40); await ev(`S.power=20;run(20,()=>!M.P.cur&&!M.P.queue.length)`); };
    await garden({}, `gm.touchy=${finger};S.seed='strawberry'`); await stroke([X0 + 66, Y0 + 16], [X0 + 68, Y0 + 44]);
    ok(`${who}: one stroke over a bed and a shelf plants each once`, await ev(`return [S.plots[0].c,W.obj('g3').plot.c,200-S.cr]`), ['strawberry', 'strawberry', 36]);
    await ev(`for(const p of [S.plots[0],W.obj('g3').plot])Object.assign(p,{g:1,m:1})`); await stroke([X0 + 66, Y0 + 16], [X0 + 68, Y0 + 44]);
    ok(`${who}: and another stroke picks three`, await ev(`return [S.bag.strawberry,S.plots[0].n,W.obj('g3').plot.n,200-S.cr]`), [3, 1, 1, 36]);
    await garden({}, `gm.touchy=${finger};Object.assign(S.plots[0],{c:'lettuce',g:1,m:1});Object.assign(W.obj('g3').plot,{c:'lettuce',g:1,m:1})`); await stroke([X0 + 66, Y0 + 16], [X0 + 68, Y0 + 44]); ok('a harvest is not planted again by the same stroke', await ev(`return [S.bag.lettuce,S.plots[0].c,W.obj('g3').plot.c,S.cr]`), [3, null, null, 200]);
  }
  await two(1440, 900, false);
  const queue = more => ev(`const a={k:'plot',i:'g3'},b={k:'plot',i:'g5'};${more};run(20,()=>!M.P.cur&&!M.P.queue.length);return [W.obj('g3').plot.c,W.obj('g5').plot.c,S.cr]`);
  await garden({}, `S.seed='strawberry';S.cr=40`); ok('two waiting shelves with coins for one: the second takes nothing', await queue(`M.addTask(a);M.addTask(b)`), ['strawberry', null, 16]);
  await garden({}, `S.seed='strawberry'`); ok('another seed on the same waiting shelf changes both plants', await queue(`M.addTask({...a});M.addTask({...b});S.seed='herbs';M.addTask({...b})`), ['strawberry', 'herbs', 164]);
  await garden({}, `S.seed='strawberry'`); ok('coins that go in the last moment of planting: nothing planted, nothing taken', await queue(`M.addTask(a);run(12,()=>M.P.cur&&M.P.need>0&&M.P.act>0);S.cr=23`), [null, null, 23]);
  await garden({}, `S.seed='strawberry'`); ok('a planting that is cancelled costs nothing', await queue(`M.addTask(a);run(12,()=>M.P.cur&&M.P.need>0);M.P.cur=null;M.P.path=[]`), [null, null, 200]);
  await garden({ c: 'lettuce', g: 1, m: 1 }, `S.bag={iron:24,lettuce:6}`); ok('two ripe shelves with room for one: the second waits', await ev(`M.addTask({k:'plot',i:'g3'});M.addTask({k:'plot',i:'g5'});run(20,()=>!M.P.cur&&!M.P.queue.length);return [S.bag.lettuce,W.obj('g3').plot.c,W.obj('g5').plot.c,W.obj('g5').plot.g]`), [8, null, 'lettuce', 1]);

  // ---- room in the backpack ----
  for (const [k, left] of [['lettuce', null], ['strawberry', 'strawberry']]) {
    await garden({ c: k, g: 1, m: 1 }, `S.bag={iron:24,${k}:7}`); await floats(); await press('g3');
    ok(`${k}: with room for one of the two both stay on the plants, and it says why`, [await ev(`const p=W.obj('g3').plot;return [S.bag.${k},p.c,p.g,p.n??0,S.st.harvest]`), (await floats()).includes('Make room in your backpack for 2')], [[7, k, 1, 0, 0], true]);
    await ev(`S.bag.${k}=6`); await press('g3'); ok('with room for two both come along', await ev(`return [S.bag.${k},W.obj('g3').plot.c,S.st.harvest]`), [8, left, 2]);
    await garden({ c: k, g: 1, m: 1 }); ok('room that goes in the last moment of picking loses nothing', await ev(`M.addTask({k:'plot',i:'g3'});run(12,()=>M.P.cur&&M.P.need>0&&M.P.act>0);S.bag={iron:24,${k}:7};run(12,()=>!M.P.cur&&!M.P.queue.length);const p=W.obj('g3').plot;return [S.bag.${k},p.c,p.g]`), [7, k, 1]);
  }

  // ---- water by hand and by drip irrigation ----
  await garden({ c: 'lettuce', g: .1, m: 0 }, `S.tankw={wtank:1.9}`); await floats(); await press('g3'); ok('too little water for both: nothing is poured', [await ev(`return [${WET},W.obj('g3').plot.m,S.st.water]`), (await floats()).includes('Both plants need water: 2 from one tank')], [[1.9, 0, 0], true]);
  await press('p0'); await ev(`Object.assign(S.plots[0],{c:'lettuce',g:.1,m:0})`); await press('p0'); ok('a garden bed still takes that last one', await ev(`return [${WET},S.plots[0].m>.9]`), [.9, true]);
  const TANKS = `S.objs.push({id:50,k:'wtank',big:0,x:${X0 + 30},y:${Y0 + 14},w:14,h:16,e:0,dust:0});S.nid=60;W.relayout();`;
  await garden({ c: 'lettuce', g: .1, m: 0 }, `${TANKS}S.tankw={wtank:1,g50:1}`); await press('g3'); const apart = await ev(`return [${WET},W.obj('g3').plot.m]`); await ev(`S.pipes=[['wtank','g50']];W.relayout()`); await press('g3');
  ok('one water in each of two tanks only counts once a pipe joins them', [apart, await ev(`return [${WET},W.obj('g3').plot.m>.9]`)], [[2, 0], [0, true]]);
  await garden({ c: 'lettuce', g: .1, m: 0 }, `${TANKS}S.tankw={wtank:5,g50:1}`); await press('g3'); ok('a near tank with too little is passed over for one with enough', await ev(`return [S.tankw.wtank,S.tankw.g50]`), [3, 1]);
  await garden({ c: 'lettuce', g: .1, m: 0 }, `S.up.drip=1;delete S.objs.find(o=>o.id===5).plot.c;W.obj('g5').plot.c=null;S.tankw={wtank:1.5}`);
  ok('drip irrigation waits for enough for both, then takes 2 at once', await ev(`const t=()=>{S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;M.sim(.25);return [${WET},W.obj('g3').plot.m>.9];},a=t();S.tankw.wtank=2;return [a,t()]`), [[1.5, false], [0, true]]);
  ok('switched off it takes nothing', await ev(`Object.assign(W.obj('g3').plot,{m:0,d:0});S.tankw.wtank=5;S.power=20;M.sim(.25);return [${WET},W.obj('g3').plot.m]`), [5, 0]);

  // ---- time, water and power against a garden bed ----
  await garden();
  const cost = `${RUN}const cost=(i,k,t,n)=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});const q=Q.spot(i),many=Q.manyOf(q.t);q.p.c=k;if(n)q.p.n=n;S.up.drip=1;q.p.m=1;let lamp=0,pipe=0,used=0,c=0;for(;q.p.g<1&&c<16000;c++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;S.tankw={wtank:12};const m=q.p.m;M.sim(.125);used+=(m-q.p.m+(q.p.m>m?1:0))*many;lamp+=(gm.wants.lamps||0)*.125;pipe+=(gm.wants.drip||0)*.125;}return [Math.round(c/8),Math.round(used*10)/10,Math.round(lamp*10)/10,Math.round(pipe*10)/10];};`;
  for (const [k, bed, shelf, again] of [['lettuce', 45, 68], ['strawberry', 280, 420, 540], ['tomato', 240, 360, 360], ['herbs', 120, 120, 120]]) {
    const [a, b] = await ev(`${cost}return [cost(0,'${k}',D.DAY+180),cost('g3','${k}',D.DAY+180)]`);
    ok(`${k}: ${shelf} s instead of ${bed}`, [a[0], b[0]], [bed, shelf]); ok('and both plants together take twice the water, lamp and drip power of one', b.slice(1).every((v, i) => Math.abs(v - 2 * a[i + 1]) <= .15 + v * .01), true);
    if (again) ok(`the next ones come after ${again} s`, await ev(`${cost}return cost('g3','${k}',60,1)[0]`), again);
  }
  ok('the forecast reads the same lamps: 5.6 kW, 8.4 with herbs, 4.2 in a bed', await ev(`const Q=await import('/js/plots.js');for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:0});S.up.drip=0;S.t=D.DAY+180;const on=(i,k)=>{for(const q of Q.spots())q.p.c=null;Object.assign(Q.spot(i).p,{c:k,g:.1,m:1});S.power=S.core=20;gm.cut=false;M.sim(.05);const kw=gm.wants.lamps*60;Q.spot(i).p.l=0;const d=Q.spot(i).p,base=gm.useNow;d.l=1;S.power=20;const f=M.forecast();return [Math.round(kw*10)/10,f.off];};const r=[on('g3','tomato'),on('g3','herbs'),on(0,'tomato')];return [r.map(x=>x[0]),r[1][1]<r[0][1]&&r[0][1]<r[2][1]]`), [[5.6, 8.4, 4.2], true]);
  ok('an empty shelf with drip irrigation uses 0.8 kW, and 0.6 in a bed', await ev(`const Q=await import('/js/plots.js'),f=i=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{d:q.i===i?1:0});S.up.drip=1;S.power=20;M.sim(.05);return Math.round(gm.wants.drip*600)/10;};return [f('g3'),f(0)]`), [.8, .6]);
  ok('glass makes it half as fast again by day only', await ev(`${RUN}S.rooms[1]=[7,4,'green'];W.relayout();const p=W.obj('g3').plot,one=t=>{Object.assign(p,{c:'tomato',g:0,m:1,h:1,l:1});go(36,{t});return Math.round(p.g*100);};return [one(60),one(D.DAY+180)]`), [15, 10]);

  // ---- no refill for the last trace of rounding ----
  await garden({}, `${plant(6, 'slim', X0 + 60, Y0 + 28, 0)}W.obj('g5').plot.d=0`);
  const PACES = [1 / 60, 1 / 30, .05, .1, .125, .25, 1 / 3, .5, 1], EVEN = [[0, 'potato'], [0, 'tomato'], ['g6', 'tomato'], ['g3', 'tomato'], ['g3', 'herbs']];
  // refills until ripe at a steady pressure, as while the game is closed, with any size of step
  const drinks = (bar, l) => ev(`const Q=await import('/js/plots.js');gm.away=true;try{return ${JSON.stringify(l)}.map(([i,k])=>${JSON.stringify(PACES)}.map(dt=>{for(const q of Q.spots())Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});const q=Q.spot(i);q.p.c=k;S.up.drip=1;let used=0;for(let n=0;q.p.g<1&&n<60000;n++){S.t=60;S.power=S.core=20;gm.cut=false;S.air=1;S.bar=${bar};S.tankw={wtank:12};M.sim(dt);used+=12-S.tankw.wtank;}return used;}));}finally{gm.away=false;}`);
  const all = n => PACES.map(() => n), some = await drinks(1, EVEN);
  ok('at 1 bar: 2 water for a potato, 4 for a tomato in a bed or slim planter, 8 for two on a shelf and 4 for two herbs, at every step size', some, [2, 4, 4, 8, 4].map(all));
  ok('at 0.9 bar they really grow for longer, and that still takes another refill', await drinks(.9, EVEN), [3, 5, 5, 10, 6].map(all));

  // ---- withering and clearing ----
  await garden({ c: 'lettuce', g: .4, m: 0, h: 1 }); await ev(`${RUN}go(260,{water:0})`); ok('without water both wither together', await ev(`const p=W.obj('g3').plot;return [p.c,p.x]`), [null, 'lettuce']); await shot('withered'); await press('g3'); ok('one press clears the withered plants and plants nothing', await ev(`const p=W.obj('g3').plot;return [p.c,p.x,S.cr]`), [null, null, 200]);
  await garden({ c: 'strawberry', g: .4, m: 0, h: 1, n: 1 }); ok('plants that have given fruit rest instead', await ev(`${RUN}go(260,{water:0});const p=W.obj('g3').plot;return [p.c,p.n,Math.round(p.g*10)]`), ['strawberry', 1, 4]);
  for (const finger of [false, true]) {
    await two(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await garden({ c: 'strawberry', g: 1, m: 1, n: 1 }, `gm.touchy=${finger}`); await menu('g3', finger); await shot(`menu-${who}`); const stat = await text('#cstat'); await hit('#ctx [data-cmd="cropAsk"]'); const ask = await text('#ctx');
    await hit('#ctx [data-cmd="cropNo"]'); const kept = (await plot('g3')).c; await menu('g3', finger); await hit('#ctx [data-cmd="cropAsk"]'); await hit('#ctx [data-cmd="cropRipe"]'); await done();
    ok(`${who}: Clear asks about both, Cancel keeps them and yes takes both for nothing`, [stat.includes('2, cared for as one'), ask.includes('Clear both strawberry plants?'), ask.includes('ripe'), kept, (await plot('g3')).c, await ev(`return [S.bag.strawberry||0,S.cr,W.obj('g5').plot.c]`)], [true, true, true, 'strawberry', null, [0, 200, 'strawberry']]);
  }
  await two(1440, 900, false);

  // ---- moving, turning and picking up ----
  await garden({ c: 'strawberry', g: .4, m: .7, n: 2, l: 0, d: 2 }, `S.objs=S.objs.filter(o=>o.id===3);S.off.p0=1;W.relayout();gm.paused=true`); const from = await box('g3'), state = `const p=W.obj('g3').plot;return [p.c,p.g,p.m,p.n,p.l,p.d]`, crop = await ev(state);
  await ev(`I.startMove('g3');I.dragItem(${X0 + 84},${Y0 + 24});I.turnNew();U.placeCtx('g3')`); await click('[data-mv="0"]'); ok('✕ on a move puts it back as it was', [await box('g3'), await ev(state)], [from, crop]);
  await ev(`I.startMove('g3');I.dragItem(${X0 + 84},${Y0 + 24});I.turnNew();U.placeCtx('g3')`); await click('[data-mv="1"]'); ok('✓ moves and turns it with plants, harvests and switches', [(await box('g3')).slice(2), await ev(state)], [[8, 24], crop]); await ev(`gm.paused=false`);
  await ev(`S.bag={};U.use('g3','take')`); ok('no pick up while something grows', await ev(`return [!!W.obj('g3'),S.bag.gshelf||0]`), [true, 0]);
  await garden({}, `S.bag={iron:32}`); await ev(`U.use('g3','take')`); const full = await ev(`return [!!W.obj('g3'),S.bag.gshelf||0]`); await ev(`S.bag={};U.use('g3','take')`); ok('empty it goes to the backpack, when there is room', [full, await ev(`return [!!W.obj('g3'),S.bag.gshelf]`)], [[true, 0], [false, 1]]);
  ok('running out of air does not cost the shelf you carry', await ev(`return D.keeps('gshelf')`));
  const TUBE = [[5, 4], [6, 4, 'tube'], [7, 4]], said = async sel => { await floats(); await click(sel); return floats(); };
  await farm(TUBE, [5, 4, 'W'], `Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 28}});S.bag={gshelf:1}`); await ev(`I.startPlace('gshelf');if(gm.NEW.w!==8)I.turnNew();gm.arrD.ox=4;gm.arrD.oy=12;I.dragItem(${X0 + 28},${Y0 + 28});U.placeCtx('new')`);
  ok('across a corridor it would lock you in: refused, and still in the backpack', [await said('[data-mv="1"]'), await ev(`return [gm.arr,S.bag.gshelf,S.objs.length]`)], [['This would lock you in'], [true, 1, 0]]); await click('[data-mv="0"]');
  await farm(TUBE, [5, 4, 'W'], `S.bag={gshelf:1};Object.assign(M.P,{x:${X0 + 44},y:${Y0 + 28}});M.addTask({k:'build',kind:'gshelf',x:${X0 + 24},y:${Y0 + 16},w:8,h:24,i:'q'})`); await done(); ok('a build that waits is checked again on arrival', await ev(`return [S.bag.gshelf,S.objs.length]`), [1, 0]);
  await farm(ROOMS, WALL, `S.bag={gshelf:1};Object.assign(M.P,{x:${X0 - 60},y:${Y0 + 28},suit:4})`); ok('outside there is no ghost', await ev(`I.startPlace('gshelf');return [!!gm.arr,S.bag.gshelf]`), [false, 1]);

  // ---- saves and being away ----
  await garden({ c: 'strawberry', g: .5, m: .5, n: 3, l: 2 }, `S.bag={gshelf:1};S.t=60`); await reload();
  ok('a reload keeps both shelves, their plants and the one you carry, in save format 7', await ev(`return [S.v,...[3,5].map(i=>{const o=W.obj('g'+i),p=o.plot;return [o.k,o.w,o.h,p.c,p.n,p.l];}),S.bag.gshelf,D.known('gshelf')]`), [7, ['gshelf', 24, 8, 'strawberry', 3, 2], ['gshelf', 8, 24, 'strawberry', 3, 2], 1, true]);
  ok('a damaged one is repaired without inventing anything', await ev(`const f=V.fresh(),mk=(id,plot,w=24,h=8)=>({id,k:'gshelf',x:0,y:id*40,w,h,plot});f.objs=[mk(3,{c:'tomato',g:5,m:-1,s:1,n:1.5}),mk(4,[]),mk(5,{c:'nope',g:1},9,30)];const g=V.merge(JSON.parse(JSON.stringify(f)));return g.objs.map(o=>[o.w,o.h,o.plot.c,o.plot.g,o.plot.m,o.plot.s??0,o.plot.n??0])`), [[24, 8, 'tomato', 1, 0, 0, 0], [24, 8, null, 0, 0, 0, 0], [8, 24, null, 0, 0, 0, 0]]);
  ok('a farm from before loads unchanged and does not know it yet', await ev(`const f=V.fresh();f.tech={beds:1,potato:1};f.up={potato:1};f.nid=5;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}}];const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),a=JSON.parse(t);return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),!!g.tech.gshelf]`).then(([l, t]) => [l.filter(k => k !== 'fixes'), t]), [[], false]);
  await garden({ c: 'lettuce', g: 0, m: 1 }, `S.up.drip=0;S.t=60;S.off.p0=1;W.obj('g5').plot.c=null`); ok('away: they ripen once, wait, and are counted as one planter', await ev(`const l=M.catchUp(200),p=W.obj('g3').plot;return [p.g,p.c,S.bag.lettuce||0,l.includes('1 planter is ready to harvest.')]`), [1, 'lettuce', 0, true]);
  await garden({ c: 'tomato', g: 0, m: 0 }, `S.up.drip=1;S.t=20;S.off.p0=1;W.obj('g5').plot.c=null;S.tankw={wtank:5}`); ok('away with drip irrigation: two at a time until one is left', await ev(`M.catchUp(300);return [${WET},W.obj('g3').plot.g>.4]`), [1, true]);

  // ---- words ----
  const hint = k => ev(`return (await import('/js/plots.js')).fitHint('${k}')`), about = k => ev(`U.hud();return document.querySelector('#seeds [data-seed="${k}"]').title`);
  await garden(); ok('the seeds say what a shelf does with them', [await hint('potato'), await hint('carrot'), await hint('grapes'), await hint('lettuce'), (await about('lettuce')).includes('A growing shelf takes 2 seeds'), (await about('potato')).includes('shelf takes')], ['No pot or shelf', 'No pot or shelf', 'Needs support', '', true, false]);
  await garden({}, `S.objs=[];S.tech.gshelf=0;W.relayout()`); ok('and nothing about it before the project', [await hint('potato'), (await about('lettuce')).includes('shelf')], ['Not in pots', false]);
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [568, 320], [667, 375]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true`); await sleep(60); const tray = await ev(`return !!document.querySelector('#seeds [data-seeds]')`); if (tray) await tap('[data-seeds]'); await shot(`tray-${w}`);
    if (tray) ok(`${w}x${h}: nothing in the tray is cut off or too small`, await ev(`return [...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect(),e=b.querySelector('em');return r.width<44||r.height<44||r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||e&&e.offsetHeight>parseFloat(getComputedStyle(e).fontSize)*1.9;}).map(b=>b.dataset.seed)`), []);
    await ev(`(await import('/js/seed-bar.js')).closeSeeds()`); await zoom(1.6); await menu('g3', true); await shot(`menu-${w}`); ok('the menu of an empty one fits on the screen and says two of one crop', [await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`), (await text('#cstat')).includes('2 of one crop')], [true, true]); await ev(`U.hideCtx()`);
  }
  // ---- what two seeds cost, before planting ----
  // the prices as they stand in the bar or the tray, and what is cut off, too small or outside the screen there
  const seen = sel => ev(`return Object.fromEntries([...document.querySelectorAll('${sel} [data-seed]')].map(b=>[b.dataset.seed,b.querySelector('.forshelf')?.innerText??null]))`);
  const bad = sel => ev(`return [...document.querySelectorAll('${sel}')].filter(b=>b.offsetParent).filter(b=>{const r=b.getBoundingClientRect(),t=b.querySelector('.forshelf')?.getBoundingClientRect();return r.width<44||r.height<44||r.left<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1||t&&(t.left<r.left+2||t.right>r.right-2||t.height>16);}).map(b=>b.textContent)`);
  const bar = () => ev(`U.hud();const r=document.querySelector('#bar').getBoundingClientRect();return [r.height,r.left>=0&&r.right<=innerWidth]`);
  const PRICES = { lettuce: '2 for 4', potato: null, strawberry: '2 for 24', herbs: '2 for 12', carrot: null, tomato: '2 for 30', grapes: null };
  for (const [w, h, finger] of [[320, 568, true], [390, 844, true], [568, 320, true], [667, 375, true], [844, 390, true], [1440, 900, false]]) for (const n of [1, 3, 7]) {
    const size = `${w}x${h}, ${n} crop${n > 1 ? 's' : ''}`, press1 = finger ? tap : click, only = `gm.touchy=${finger};for(const k of D.KEYS.slice(${n}))S.up[k]=0;`;
    await two(w, h, finger); await garden({}, only + `S.objs=[];W.relayout()`); const [plain] = await bar(), none = await ev(`return document.querySelectorAll('#seeds .forshelf').length`);
    await garden({}, only); const [high, inside] = await bar(), compact = await ev(`return !!document.querySelector('[data-seeds]')`), want = Object.fromEntries(Object.entries(PRICES).slice(0, n));
    ok(`${size}: the bar shows the price of two only with a shelf, and gets no taller`, [none, high, inside, await bad('#bar button'), await text('#seeds .on .forshelf')], [0, plain, true, [], '2 for 4']);
    if (compact) { await press1('[data-seeds]'); await shot(`price-tray-${w}-${n}`); }
    ok(`${size}: every crop that fits shows it, the others do not`, [await seen(compact ? '#tray' : '#seeds'), compact ? await bad('#tray button') : []], [want, []]);
    if (compact && n === 7) ok(`${size}: the hint of potatoes and carrots stays on one line`, await ev(`return ['potato','carrot'].map(k=>{const e=document.querySelector('#tray [data-seed="'+k+'"] em');return [e.innerText,e.offsetHeight<16]})`), [['No pot or shelf', true], ['No pot or shelf', true]]);
    if (compact) await ev(`(await import('/js/seed-bar.js')).closeSeeds()`); else await shot(`price-row-${w}-${n}`);
  }
  // what is shown is what is paid: with enough, with too little for two lettuces, with nothing, and with too little for the crop
  for (const [w, h, finger] of [[320, 568, true], [390, 844, true], [568, 320, true], [1440, 900, false]]) for (const [k, cr, near, says, left, c] of [
    ['lettuce', 200, '2 for 4', '2 × Lettuce, costs 4 coins', 196, 'lettuce'], ['lettuce', 4, '2 for 4', '2 × Lettuce, costs 4 coins', 0, 'lettuce'], ['lettuce', 3, '2 free', '2 × Lettuce, free', 3, 'lettuce'], ['lettuce', 0, '2 free', '2 × Lettuce, free', 0, 'lettuce'],
    ['tomato', 200, '2 for 30', '2 × Tomato, costs 30 coins', 170, 'tomato'], ['tomato', 20, '2 for 30', '2 × Tomato, needs 30 coins', 20, null], ['potato', 200, null, 'Potato, does not fit', 200, null], ['carrot', 200, null, 'Carrot, does not fit', 200, null], ['grapes', 200, null, 'Grapes, does not fit', 200, null]]) {
    await two(w, h, finger); await garden({}, `gm.touchy=${finger};S.cr=${cr}`); const press1 = finger ? tap : click;
    if (await ev(`return !!document.querySelector('[data-seeds]')`)) await press1('[data-seeds]'); await press1(`#tray.on [data-seed="${k}"],#seeds [data-seed="${k}"]`);
    const chosen = await ev(`const e=document.querySelector('#seeds .on'),t=e.querySelector('.forshelf');return [t?.innerText??null,!!t?.classList.contains('poor')]`), cut = await bad('#bar button');
    await menu('g3', finger); const info = await text('#cstat'), fit = await ev(`const r=document.querySelector('#ctx').getBoundingClientRect(),q=document.querySelector('#cstat');return [r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,q.scrollWidth<=q.clientWidth+1]`); await shot(`price-menu-${w}-${k}-${cr}`); await ev(`U.hideCtx()`);
    await press('g3', finger); const after = [await ev(`return S.cr`), (await plot('g3')).c];
    ok(`${w}x${h}, ${k} with ${cr} coins: bar and menu tell the total, and one press pays just that`, [chosen, cut, info.includes('Seeds ' + says) || info, fit, after], [[near, near !== null && left === cr && c === null], [], true, [true, true], [left, c]]);
  }
  // seeds in the backpack go first, coins only for the plants that are left. Bar, hint, screen reader and menu say it, and a press takes just that
  for (const [w, h, finger] of [[320, 568, true], [390, 844, true], [568, 320, true], [1440, 900, false]]) for (const [k, item, have, cr, near, hint, said, says, cost, used, poor] of [
    ['lettuce', 'seedLettuce', 5, 200, '2 seeds', 'A growing shelf takes 2 seeds from your backpack', 'uses 2 seeds', '2 × Lettuce, uses 2 seeds', 0, 2, false],
    ['tomato', 'seedTomato', 2, 0, '2 seeds', 'A growing shelf takes 2 seeds from your backpack', 'uses 2 seeds', '2 × Tomato, uses 2 seeds', 0, 2, false],
    ['tomato', 'seedTomato', 1, 200, '2 for 15', 'A growing shelf takes 2 seeds: 1 from your backpack, 1 for 15', 'uses 1 seed and costs 15 coins', '2 × Tomato, uses 1 seed and costs 15 coins', 15, 1, false],
    ['tomato', 'seedTomato', 1, 14, '2 for 15', 'A growing shelf takes 2 seeds: 1 from your backpack, 1 for 15', 'uses 1 seed and costs 15 coins', '2 × Tomato, needs 15 coins', 0, 0, true],
    ['lettuce', 'seedLettuce', 1, 1, '1 seed', 'A growing shelf takes 2 seeds: 1 from your backpack, 1 free', 'uses 1 seed, the rest is free', '2 × Lettuce, uses 1 seed, the rest is free', 0, 1, false]]) {
    await two(w, h, finger); await garden({}, `gm.touchy=${finger};S.seed='${k}';S.cr=${cr};S.bag={${item}:${have}}`); const press1 = finger ? tap : click;
    const shown = await ev(`const t=document.querySelector('#seeds .on .forshelf');return [t.innerText,t.classList.contains('poor')]`), cut = await bad('#bar button'), label = await ev(`return document.querySelector('[data-seeds]')?.getAttribute('aria-label')??null`);
    if (label !== null) await press1('[data-seeds]'); await shot(`seeds-shelf-${w}-${k}-${have}-${cr}`); const b = `#${label === null ? 'seeds' : 'tray'} [data-seed="${k}"]`;
    const title = await ev(`return document.querySelector('${b}').title`), tray = label === null ? [] : await bad('#tray button'); await ev(`(await import('/js/seed-bar.js')).closeSeeds()`);
    const menu3 = await ev(`return U.statsOf('g3').rows.find(r=>r&&r[0]==='Seeds')[1]`); await press('g3', finger);
    ok(`${w}x${h}, ${k} with ${have} seed${have > 1 ? 's' : ''} and ${cr} coins: the shelf counts the seeds first`, [shown, cut, tray, title.includes(hint + '. ') || title, label === null || label.includes(`, 2 on a growing shelf ${said}. Choose another`) || label, menu3, await ev(`return [S.cr,S.bag.${item}||0]`)], [[near, poor], [], [], true, true, says, [cr - cost, have - used]]);
  }
  await two(1440, 900, false); await garden({}, `S.seed='tomato';S.cr=40;S.bag={seedTomato:3};S.plots[0]={c:null,g:0,m:0};gm.paused=true;`);
  ok('what already waits its turn is taken off first', await ev(`const l=()=>{U.hud();const t=document.querySelector('#seeds .on .forshelf');return [t.innerText,t.classList.contains('poor')]},r=[l()];M.P.queue.push({k:'plot',i:'g3',seed:'tomato'});r.push(l());M.P.queue=[];S.cr=14;S.bag={seedTomato:3};M.P.queue.push({k:'plot',i:'g3',seed:'tomato'});r.push(l());M.P.queue=[];gm.paused=false;return r`), [['2 seeds', false], ['2 for 15', false], ['2 for 15', true]]);
  
for (const [have, near, says, left, rest] of [[1, '2 for 15', 'uses 1 seed and costs 15 coins', 185, 0], [2, '2 seeds', 'uses 2 seeds', 200, 0], [3, '2 seeds', 'uses 2 seeds', 200, 1]]) {
    await two(390, 844, true); await garden({}, `gm.touchy=true;S.seed='tomato';S.bag={seedTomato:${have}}`); const shown = await ev(`return document.querySelector('#seeds .on .forshelf')?.innerText??null`);
    await menu('g3', true); const info = await text('#cstat'); await ev(`U.hideCtx()`); await press('g3', true);
    ok(`with ${have} tomato seed${have > 1 ? 's' : ''} only the plants that are left cost coins, in the bar, the menu and for real`, [shown, info.includes(`2 × Tomato, ${says}`), await ev(`return [S.cr,S.bag.seedTomato||0]`), (await plot('g3')).c], [near, true, [left, rest], 'tomato']);
  }
  await two(390, 844, true); await garden({}, `gm.touchy=true`); await menu('g3', true); await ev(`(await import('/js/seed-bar.js')).pickSeed('herbs')`); ok('the menu follows another choice of seed', (await text('#cstat')).includes('2 × Herbs, costs 12 coins')); await ev(`U.hideCtx()`);
  await garden({}, `gm.touchy=true;S.cr=3`); ok('a screen reader hears both prices', await ev(`return document.querySelector('[data-seeds]').getAttribute('aria-label')`), 'Seed: Lettuce, 2 coins, 2 on a growing shelf free. Choose another');
  for (const [who, w, h, finger] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
    await screen(w, h, finger); await garden(); await ev(`U.panel('help')`); const read = async id => { await ev(`(await import('/js/field-guide.js')).guideCmd('open:${id}');U.hud()`); await sleep(40); return text('#helppage'); };
    const pages = {}; for (const id of ['rec:gshelf', 'les:gshelf', 'tech:gshelf', 'crop:potato', 'crop:grapes', 'crop:lettuce', 'crop:herbs', 'how:What uses power', 'how:Water and ice', 'how:How crops grow']) { pages[id] = await read(id); if (id.endsWith('gshelf')) await shot(`guide-${id.replace(':', '-')}-${who}`); }
    const want = { 'rec:gshelf': ['2 plants of the same crop', '2 seeds and 2 water', '1.5 times as long', 'herbs grow at full speed'], 'les:gshelf': ['room for 2 in your backpack', 'Potatoes, carrots and grapes do not fit'], 'tech:gshelf': ['Tier 2'], 'crop:potato': ['A pot is too shallow. A growing shelf is too shallow as well'], 'crop:grapes': ['not on a growing shelf'], 'crop:lettuce': ['fewer than 4'], 'crop:herbs': ['two at full speed'], 'how:What uses power': ['growing shelf 5.6 kW, two herbs 8.4 kW', 'A growing shelf 800 W, with herbs 1.2 kW'], 'how:Water and ice': ['2 water at once from one tank, lasts 1 h 30 min'], 'how:How crops grow': ['2 plants of one crop, 24 by 8 steps'] };
    ok(`${who}, Field Guide: every page about it is right`, Object.entries(want).flatMap(([id, l]) => l.filter(t => !pages[id].includes(t)).map(t => id + ': ' + t)), []); ok('without stray code', Object.values(pages).some(t => /undefined|NaN|[{}|]/.test(t)), false);
    ok('a search for shelf finds it first', await ev(`U.panel(null);U.panel('help');document.querySelector('#helpback')?.offsetParent&&document.querySelector('#helpback').click();const q=document.querySelector('#helpq');q.value='growing shelf';q.dispatchEvent(new Event('input'));U.hud();return /gshelf$/.test(document.querySelector('#helplist [data-x^="fg:open:"]').dataset.x)`)); await ev(`U.panel(null)`);
  }

  // ---- pictures ----
  await two(1440, 900, false); await garden();
  ok('every stage of every crop that fits has its own picture, flat and turned', await ev(`const H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),o=W.obj('g3'),seen=new Set();gm.clock=0;let n=0;for(const [w,h] of [[24,8],[8,24]])for(const k of ['lettuce','strawberry','herbs','tomato'])for(const g of [.1,.4,.7,1]){Object.assign(o,{w,h,plot:{c:k,g,m:1,h:1}});const s=[],draw=c.drawImage;c.fillRect=(...a)=>s.push([c.fillStyle,...a]);c.drawImage=(...a)=>s.push(['img',a[1],a[2]]);try{R.drawObj(o);}finally{delete c.fillRect;delete c.drawImage;}n++;if(k!=='lettuce'&&g===.1)continue;seen.add(JSON.stringify(s));}return [seen.size,n]`), [26, 32]);
  await garden({ c: 'strawberry', g: 1, m: 1, n: 1 }, `Object.assign(W.obj('g5').plot,{c:'tomato',g:.7,n:0});delete W.obj('g5').plot.n;Object.assign(S.plots[0],{c:'lettuce',g:1,m:1})`); await zoom(4); await ev(`gm.panned=true;gm.camX=${X0 + 78}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2`); await sleep(250); await shot('room');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
