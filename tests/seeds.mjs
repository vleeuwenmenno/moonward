// Choosing seeds, in headless Chromium: one row or a tray on many screens, taps, keys, what a waiting press plants, dragging, what a new crop leaves alone, and seeds together with clearing and plants that bear again.
// node tests/seeds.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),B=await import('/js/seed-bar.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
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
// four beds along the top of two rooms and a pot and a slim planter below; the astronaut stands near them
const garden = (more = '') => farm([[6, 4], [7, 4]], [6, 4, 'W'], `for(let i=0;i<4;i++){delete S.off['p'+i];S.pos['p'+i]=[${X0}+[8,36,64,88][i],${Y0 + 8}];}S.up.beds=3;W.applyPos();
  S.objs.push({id:8,k:'pot',big:0,x:${X0 + 40},y:${Y0 + 40},w:8,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}},{id:9,k:'slim',big:0,x:${X0 + 64},y:${Y0 + 40},w:24,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});S.nid=20;W.relayout();
  Object.assign(S.up,{potato:1,strawberry:1});Object.assign(M.P,{x:${X0 + 48},y:${Y0 + 34}});document.querySelector('#guide').classList.remove('on');${more}`);
// crops that do not exist yet, only for this test: herbs, carrot, tomato, grapes and a few more
const NEW = [['herbs', 'Herbs'], ['carrot', 'Carrot', 1], ['tomato', 'Tomato'], ['grapes', 'Grapes', 1], ['bean', 'Climbing bean'], ['pepper', 'Pepper'], ['radish', 'Radish'], ['pumpkin', 'Pumpkin', 1], ['mint', 'Mint']];
const synthetic = () => ev(`for(const [k,n,deep] of ${JSON.stringify(NEW)}){D.CROPS[k]={n,cost:20,sell:60,time:300,...(deep?{deep}:{})};D.KEYS.push(k);D.SPR[k]=D.SPR[D.KEYS.indexOf(k)%2?'strawberry':'lettuce'];}`);
const own = n => ev(`D.KEYS.forEach((k,i)=>{S.up[k]=i<${n}?1:0;});S.seed='lettuce';U.hud();`);
const screen = (width, height, mobile) => Promise.all([cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }), cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile })]).then(() => sleep(120));
const world = async id => spot(...await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`));
const todo = () => ev(`return [M.P.cur,...M.P.queue].filter(Boolean).map(t=>[t.k,t.i,t.seed])`);
const idle = () => ev(`S.power=20;run(25,()=>!M.P.cur&&!M.P.queue.length)`);
const crops = () => ev(`return [...S.plots.slice(0,4).map(p=>p.c),...S.objs.map(o=>o.plot.c)]`);
const tray = () => ev(`U.hud();const b=document.querySelector('#seeds [data-seeds]');return [document.querySelector('#tray').classList.contains('on'),b?b.getAttribute('aria-expanded'):null]`);
const OPEN = [true, 'true'], SHUT = [false, 'false'];
const tapAt = async p => { await touch('touchStart', p); await touch('touchEnd'); await sleep(60); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---- number keys ----
  await garden(`S.up.potato=0;U.hud()`);
  await key('3'); ok('strawberry has key 3, also without potatoes', await ev('return S.seed'), 'strawberry');
  await key('2'); ok('the key of a locked crop does nothing', await ev('return S.seed'), 'strawberry');
  await ev(`S.up.potato=1`); await key('3'); ok('and unlocking potatoes does not move it', await ev('return S.seed'), 'strawberry');
  await key('2'); ok('potatoes have key 2', await ev('return S.seed'), 'potato');
  await key('h'); await click('#helpq'); await key('1'); await key('3');
  ok('numbers typed in a search field stay there', await ev(`return [document.querySelector('#helpq').value,S.seed]`), ['13', 'potato']);
  await ev(`const q=document.querySelector('#helpq');q.value='';q.blur();U.panel(null)`);
  await click('#seeds [data-seed="lettuce"]'); ok('on a wide screen one click in the row changes the seed', await ev(`return [S.seed,!!document.querySelector('[data-seeds]')]`), ['lettuce', false]);

  // ---- new crops ----
  ok('research does not change the chosen seed', await ev(`delete S.off.lab;W.relayout();S.up.lab=1;const go=id=>{S.up[id]=0;S.res={id,t:.1};S.power=20;gm.cut=false;M.sim(.2);M.sim(.2);return [S.up[id],S.seed];};return [go('potato'),go('strawberry')]`), [[1, 'lettuce'], [1, 'lettuce']]);
  ok('a save with an unknown seed falls back to lettuce', await ev(`const d=JSON.parse(JSON.stringify(S));d.seed='nothing';const a=V.merge(d).seed;d.seed='potato';return [a,V.merge(d).seed]`), ['lettuce', 'potato']);

  // ---- what a waiting press plants ----
  const add = (i, more = '') => `M.addTask({k:'plot',i:${JSON.stringify(i)}});${more}`;
  await garden(add(0) + `S.seed='potato';` + add(1) + `S.seed='strawberry';` + add('g9') + `S.seed='lettuce';`);
  ok('every press keeps the seed of its own moment', (await todo()).map(t => t[2]), ['lettuce', 'potato', 'strawberry']); await idle();
  ok('and that is what grows, paid once each', await ev(`return [${[0, 1].map(i => `S.plots[${i}].c`)},W.obj('g9').plot.c,S.cr,S.st.plant]`), ['lettuce', 'potato', 'strawberry', 181, 3]);
  await garden(add(0) + `S.seed='potato';` + add(0)); await idle(); ok('pressing a waiting bed again with another seed changes that seed', await ev(`return [S.plots[0].c,S.cr]`), ['potato', 195]);
  for (const [name, plot, bag] of [['harvest', { c: 'lettuce', g: 1, m: .5 }, 0], ['clearing', { c: null, x: 'lettuce', g: 0, m: 0 }, 0], ['watering', { c: 'lettuce', g: .3, m: 0 }, 0]])
    { await garden(`Object.assign(S.plots[0],${JSON.stringify(plot)});${add(0)}Object.assign(S.plots[0],{c:null,x:null,g:0,m:0});`); await idle(); ok(`a waiting ${name} never plants when the bed is empty by then`, await ev(`return [S.plots[0].c,S.cr,S.bag.lettuce||0]`), [null, 200, bag]); }
  await garden(add(0) + `Object.assign(S.plots[0],{c:'strawberry',g:1,m:1});`); await idle(); ok('a waiting planting leaves alone what grows there by then', await ev(`return [S.plots[0].c,S.plots[0].g,S.cr]`), ['strawberry', 1, 200]);
  await garden(`S.seed='potato';` + add(0) + add(1) + `S.cr=6;`); await idle(); ok('coins are checked at each bed', await ev(`return [S.plots[0].c,S.plots[1].c,S.cr]`), ['potato', null, 1]);
  await garden(`S.seed='potato';` + add('g8') + add(0)); await idle(); ok('and so is the soil', await ev(`return [W.obj('g8').plot.c,S.plots[0].c,S.cr]`), [null, 'potato', 195]);
  await garden(add(0) + `run(9,()=>M.P.need>0);S.plots[0].c='potato';S.plots[0].g=.5;`); await idle(); ok('also in the last moment before planting', await ev(`return [S.plots[0].c,S.plots[0].g,S.cr]`), ['potato', .5, 200]);

  // ---- dragging ----
  // the finger rests before it lifts: Chromium takes an instant lift for a flick and then drops the click of the next tap
  const sweep = async (finger, ids) => { const l = []; for (const i of ids) l.push(await world(i)); if (finger) { await touch('touchStart', l[0]); await sleep(20); for (const p of l) await touch('touchMove', { x: p.x + 12, y: p.y }); await sleep(150); await touch('touchEnd'); } else { await mouse('mousePressed', l[0]); for (const p of l) await mouse('mouseMoved', p); await mouse('mouseReleased', l.at(-1)); } await sleep(30); };
  await garden(`S.seed='potato'`); await look(X0 + 56, Y0 + 28); await sweep(false, ['p0', 'p1', 'p2', 'p3']); await key('1'); await idle();
  ok('a drag plants every bed with the seed it began with', (await crops()).slice(0, 4), ['potato', 'potato', 'potato', 'potato']);
  await garden(`Object.assign(S.plots[0],{c:'lettuce',g:1,m:1});Object.assign(S.plots[1],{x:'lettuce'});`); await look(X0 + 56, Y0 + 28);
  { const a = await world('p0'), b = await world('p1'); await mouse('mousePressed', a); await mouse('mouseMoved', b); await idle(); for (const p of [a, b, a]) { await mouse('mouseMoved', { x: p.x + 1, y: p.y }); await mouse('mouseMoved', p); } await idle(); await mouse('mouseReleased', a); }
  ok('one drag back and forth harvests and clears, but does not plant again', await ev(`return [S.plots[0].c,S.plots[1].c,S.plots[1].x,S.bag.lettuce,S.cr]`), [null, null, null, 1, 200]);

  // the list of tasks is full while the drag passes; when there is room again the same drag still plants the bed
  for (const finger of [false, true]) {
    await garden(`gm.touchy=${finger};M.P.cur={k:'go',x:M.P.x,y:M.P.y};M.P.act=0;M.P.need=1e9;for(let i=0;i<31;i++)M.P.queue.push({k:'go',x:M.P.x,y:M.P.y})`); await look(X0 + 56, Y0 + 28);
    const a = await world('p0'), b = await world('p1'), move = p => finger ? touch('touchMove', p) : mouse('mouseMoved', p), beds = async () => (await todo()).filter(t => t[0] === 'plot').map(t => t[1]);
    await (finger ? touch('touchStart', a) : mouse('mousePressed', a)); await sleep(20); await move({ x: a.x + 12, y: a.y }); await move(b); await sleep(30); const full = await beds();
    await ev(`M.P.queue=[]`); await look(X0 + 56, Y0 + 28); await move({ x: b.x + 1, y: b.y }); await move(a); await sleep(30); const later = await beds();
    await ev(`M.P.need=0`); await idle(); await move(b); await move(a); await sleep(30); if (finger) { await sleep(150); await touch('touchEnd'); } else await mouse('mouseReleased', a); await idle();
    ok(`${finger ? 'finger' : 'mouse'}: beds passed while the list of tasks was full are planted by the same drag, once each`, [full, later, (await crops()).slice(0, 2)], [[], ['p1', 'p0'].map(k => +k.slice(1)), ['lettuce', 'lettuce']]);
  }

  // ---- together with clearing and plants that bear again ----
  const RIPE = `{c:'strawberry',g:1,m:.8,h:1}`, plots = () => ev(`return S.plots.slice(0,4).map(p=>[p.c,p.n??0,p.g>=1])`), money = () => ev(`return [S.cr,S.st.plant-gm.was0]`), told = t => ev(`return [...document.querySelectorAll('.float')].some(e=>e.textContent.startsWith('${t}'))`);
  // no crop is for sale now, so the shop gets one for a moment
  ok('a delivered crop does not change the chosen seed, on the pad or while away', await ev(`const R=[];for(const [k,go] of [['potato',M.deliver],['strawberry',M.deliver],['strawberry',()=>M.catchUp(1)]]){const row=[k,D.CROPS[k].n,'',[1]];D.SHOP.push(row);try{S.up[k]=0;S.seed='lettuce';S.buy=k;go();R.push([S.up[k],S.seed,S.buy]);}finally{D.SHOP.pop();}}return R`), Array(3).fill([1, 'lettuce', null]));
  const both = async (finger, who) => {
    const start = (more = '') => garden(`gm.touchy=${finger};S.seed='strawberry';gm.was0=S.st.plant;document.querySelectorAll('.float').forEach(e=>e.remove());${more}`).then(() => look(X0 + 56, Y0 + 28)), hit = finger ? tap : click;
    const pick = async k => { if (await ev(`return !!document.querySelector('#seeds [data-seeds]')`)) { await hit('[data-seeds]'); await hit(`#tray [data-seed="${k}"]`); } else await hit(`#seeds [data-seed="${k}"]`); };
    const once = async id => { const p = await world(id); if (finger) await tapAt(p); else { await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(30); } };
    // to and fro over the beds in one stroke; the astronaut finishes in between, so every bed is passed again after its harvest
    const stroke = async ids => {
      const l = []; for (const i of ids) l.push(await world(i));
      const move = p => finger ? touch('touchMove', p) : mouse('mouseMoved', p);
      await (finger ? touch('touchStart', l[0]) : mouse('mousePressed', l[0])); if (finger) await sleep(20);
      for (let round = 0; round < 2; round++) { for (const p of round ? [...l].reverse() : l) { await look(X0 + 56, Y0 + 28); await move({ x: p.x + 12, y: p.y }); await move(p); await sleep(20); } await idle(); }
      if (finger) { await sleep(150); await touch('touchEnd'); } else await mouse('mouseReleased', l[0]); await sleep(30); await idle();
    };
    // choosing between presses. The astronaut is kept busy meanwhile, so that nothing is done before the last press
    await start(`Object.assign(S.plots[0],${RIPE});M.P.cur={k:'go',x:M.P.x,y:M.P.y};M.P.act=0;M.P.need=1e9`); await once('p0'); await pick('potato'); await look(X0 + 56, Y0 + 28); await once('p1'); await pick('lettuce'); await look(X0 + 56, Y0 + 28); await once('p1'); await once('p0'); await pick('strawberry');
    ok(`${who}: another seed never turns a waiting harvest into planting, only a waiting planting changes`, (await todo()).slice(1).map(t => [t[1], t[2]]), [[0, null], [1, 'lettuce']]); await ev(`M.P.need=0`); await idle();
    ok('the strawberry is picked and stays, the other bed gets the last choice', [(await plots()).slice(0, 2), await ev(`return [S.bag.strawberry,S.cr,S.plots[1].g<1]`)], [[['strawberry', 1, false], ['lettuce', 0, false]], [1, 200 - await ev(`return D.CROPS.lettuce.cost`), true]]);

    // one stroke over plants that stay, one that does not, and a bed that is empty
    await start(`for(const i of [0,1])Object.assign(S.plots[i],${RIPE});Object.assign(S.plots[2],{c:'lettuce',g:1,m:.8,h:1});`); await stroke(['p0', 'p1', 'p2', 'p3']);
    ok(`${who}: a stroke to and fro picks each strawberry once, leaves the lettuce bed empty and plants the bare one once`, [await plots(), await ev(`return [S.bag.strawberry,S.bag.lettuce]`), await money()], [[['strawberry', 1, false], ['strawberry', 1, false], [null, 0, false], ['strawberry', 0, false]], [2, 1], [188, 1]]);

    // a full backpack
    await start(`for(const i of [0,1])Object.assign(S.plots[i],${RIPE});Object.assign(S.plots[2],{c:'lettuce',g:1,m:.8,h:1});S.bag={iron:32}`); await stroke(['p0', 'p1', 'p2']);
    ok(`${who}: with a full backpack a stroke picks, plants and pays nothing`, [await plots(), await ev(`return S.bag`), await money(), await told('Backpack full')], [[['strawberry', 0, true], ['strawberry', 0, true], ['lettuce', 0, true], [null, 0, false]], { iron: 32 }, [200, 0], true]);
    await start(`for(const i of [0,1])Object.assign(S.plots[i],${RIPE});S.bag={iron:24,strawberry:7}`); await once('p0'); await once('p1'); await idle();
    ok('with room for one it picks one, and the other keeps its fruit', [(await plots()).slice(0, 2), await ev(`return S.bag.strawberry`), await money()], [[['strawberry', 1, false], ['strawberry', 0, true]], 8, [200, 0]]);

    // clearing: what was planned before does not come back to spend coins
    const ask = async id => { const p = await world(id); if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120); await hit('#ctx [data-cmd="cropAsk"]'); };
    // the wait for the question, and after the answer the moment in which the ground ignores presses
    const yes = async () => { await sleep(450); await hit('#ctx [data-cmd="cropYes"]'); await ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); };
    // both kinds of old press: one made on the living plant, and one that still holds a seed from when the bed was empty
    for (const [name, seed] of [['on the plant', null], ['from when the bed was empty', 'strawberry']]) {
      await start(`Object.assign(S.plots[0],{c:'potato',g:.4,m:0,h:1});Object.assign(M.P,{x:W.ITEMS.p0.x+12,y:W.ITEMS.p0.y+22})`); await ask('p0'); await ev(`gm.paused=true;gm.held0=[{k:'plot',i:0,seed:${JSON.stringify(seed)}},{k:'plot',i:1,seed:'lettuce'}]`); await sleep(450);
      await ev(`const n=M.P.queue.push(...gm.held0);U.use('p0','cropYes');gm.left0=M.P.queue.map(t=>t.i);gm.paused=false;U.hideCtx()`); await idle();
      ok(`${who}: after Clear an old press ${name} plants nothing, and the next bed goes on`, [await ev(`return gm.left0`), (await plots()).slice(0, 2).map(p => p[0]), await money()], [[1], [null, 'lettuce'], [198, 1]]);
    }
    await start(`Object.assign(S.plots[0],{c:'strawberry',n:3,g:.4,m:.8,h:1});Object.assign(M.P,{x:W.ITEMS.p0.x+12,y:W.ITEMS.p0.y+22})`); await ask('p0'); await yes(); await idle();
    ok('Clear itself costs nothing, also with a seed chosen', [(await plots())[0], await money()], [[null, 0, false], [200, 0]]);
    await pick('potato'); await look(X0 + 56, Y0 + 28); await once('p0'); await idle(); ok('and a new press plants the seed chosen now, once', [(await plots())[0], await money()], [['potato', 0, false], [195, 1]]);
  };
  await both(false, 'mouse');
  ok('the row tells that a strawberry bears again', await ev(`U.hud();return ['strawberry','potato'].map(k=>document.querySelector('#seeds [data-seed="'+k+'"]').title)`), ['Strawberry: costs 12 per bed, sells for 42, grows in 280 s, then every 360 s. key 3', 'Potato: costs 5 per bed, sells for 16, grows in 120 s. Not in pots. key 2']);

  // ---- phone: two taps, and nothing else happens ----
  await screen(390, 844, true); await garden(`gm.touchy=true`); await look(X0 + 56, Y0 + 28);
  ok('phone: three seeds take one button', await tray(), SHUT);
  await tap('[data-seeds]'); ok('the first tap opens the tray', await tray(), OPEN); await shot('phone-3-crops');
  await tap('#tray [data-seed="potato"]'); ok('the second chooses and closes it', [await ev('return S.seed'), await tray()], ['potato', SHUT]);
  await tapAt(await world('p0')); await tapAt(await world('p1')); ok('after that one tap for each bed is enough', (await todo()).map(t => [t[1], t[2]]), [[0, 'potato'], [1, 'potato']]); await idle();
  await garden(`gm.touchy=true;M.P.queue=[]`); await look(X0 + 56, Y0 + 28); await tap('[data-seeds]');
  const bed = await world('p0'), was = await ev(`return [S.cr,gm.camX,gm.camY,S.seed]`);
  await tapAt(bed); ok('a tap on a bed beside the tray only closes it', [await tray(), await todo(), await ev(`return [S.cr,gm.camX,gm.camY,S.seed]`)], [SHUT, [], was]);
  await tapAt(bed); ok('the next tap plants', (await todo()).map(t => t[2]), ['lettuce']); await idle();
  await garden(`gm.touchy=true`); await look(X0 + 56, Y0 + 28); await tap('[data-seeds]'); await sweep(true, ['p0', 'p1', 'p2']); ok('a swipe over beds only closes it as well', [await tray(), await todo()], [SHUT, []]);
  await tap('[data-seeds]'); await touch('touchStart', bed); await sleep(600); await touch('touchEnd'); ok('and so does a long press', [await tray(), await todo(), await ev('return gm.menuId')], [SHUT, [], null]);
  await tap('[data-seeds]'); { const b = { ...await world('p1'), id: 2 }, a = { ...bed, id: 1 }; await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] }); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a, b] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(60); }
  ok('and two fingers', [await tray(), await todo()], [SHUT, []]);
  await sweep(true, ['p0', 'p1', 'p2']); ok('a swipe without the tray plants the beds', (await todo()).map(t => [t[1], t[2]]), [[0, 'lettuce'], [1, 'lettuce'], [2, 'lettuce']]); await idle();
  await tap('[data-seeds]'); await tap('[data-seeds]'); ok('the button itself closes the tray too', await tray(), SHUT);

  // ---- phone: the tray with plants that bear again and the question about clearing ----
  await both(true, 'phone');
  await garden(`gm.touchy=true;S.seed='lettuce';Object.assign(S.plots[0],${RIPE})`); await look(X0 + 56, Y0 + 28); await tap('[data-seeds]');
  ok('phone: the tray tells that a strawberry bears again', await ev(`return document.querySelector('#tray [data-seed="strawberry"]').title.includes('grows in 280 s, then every 360 s')`));
  await tapAt(await world('p0')); ok('a tap on ripe fruit beside the tray only closes it', [await tray(), await todo(), (await plots())[0]], [SHUT, [], ['strawberry', 0, true]]);
  await tapAt(await world('p0')); await idle(); ok('the next tap picks it', [(await plots())[0], await ev(`return [S.bag.strawberry,S.cr]`)], [['strawberry', 1, false], [1, 200]]);
  await look(X0 + 56, Y0 + 28); { const p = await world('p0'); await touch('touchStart', p); await sleep(560); await touch('touchEnd'); await sleep(120); } await tap('#ctx [data-cmd="cropAsk"]'); await shot('phone-clear-question'); await tap('[data-seeds]');
  ok('opening the tray takes the question away and clears nothing', [await tray(), await ev(`return [document.querySelector('#ctx').style.display,gm.menuId]`), (await plots())[0]], [OPEN, ['none', null], ['strawberry', 1, false]]); await shot('phone-tray-after-question');
  await tapAt(await world('p0')); ok('and a tap beside the tray does not answer it either', [await tray(), await todo(), (await plots())[0]], [SHUT, [], ['strawberry', 1, false]]);

  // ---- with windows, placing and cables ----
  await garden(`gm.touchy=true;S.bag={cable:3,pot:1}`); await look(X0 + 56, Y0 + 28);
  await tap('[data-seeds]'); await tap('#binv'); ok('a button in the bar works at once and closes the tray', [await tray(), await ev(`return U.isOn('inv')`)], [SHUT, true]);
  await tap('[data-seeds]'); ok('and the tray closes a window', [await tray(), await ev(`return U.anyPanel()`)], [OPEN, false]); await ev(`B.closeSeeds()`);
  await tap('#bbuild'); await tap('[data-seeds]'); ok('it takes the place of the Build list', [await tray(), await ev(`return U.isOn('build')`)], [OPEN, false]);
  await ev(`I.startPlace('pot')`); ok('placing something closes it', [await tray(), await ev('return gm.arr')], [SHUT, true]);
  { const g = await ev(`return [gm.NEW.x,gm.NEW.y]`); await tap('[data-seeds]'); await tapAt(await world('p2')); ok('while placing, a tap beside the tray does not move the ghost', [await tray(), await ev(`return [gm.arr,gm.NEW.x,gm.NEW.y]`)], [SHUT, [true, ...g]]);
    await tap('[data-seeds]'); await tap('#tray [data-seed="strawberry"]'); ok('a seed can be chosen meanwhile', await ev(`return [gm.arr,gm.NEW.x,gm.NEW.y,S.seed]`), [true, ...g, 'strawberry']); await ev('I.endMove(false)'); }
  await ev(`gm.wire={a:null};U.hud()`); await tap('[data-seeds]'); await tapAt(await world('p2')); ok('and a cable stays in hand', [await tray(), await todo(), await ev(`return gm.wire`)], [SHUT, [], { a: null }]); await ev(`I.putAway()`);
  await tap('[data-seeds]'); await ev(`M.addTask({k:'go',x:M.P.x+30,y:M.P.y})`); await key('Escape'); ok('Escape closes the tray first and stops nothing', [await tray(), (await todo()).length, await ev('return !!gm.paused')], [SHUT, 1, false]); await idle();
  await tap('[data-seeds]'); await ev(`M.P.x=${X0 - 400};U.hud()`); ok('phone: away from the beds the seeds and the tray are gone', await ev(`return [getComputedStyle(document.querySelector('#seeds')).display,B&&document.querySelector('#tray').classList.contains('on')]`), ['none', false]);

  // ---- keyboard ----
  await screen(700, 800, false); await synthetic(); await garden(`gm.touchy=false`); await own(12);
  await ev(`document.querySelector('[data-seeds]').focus()`); const enter = async () => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await sleep(60); };
  await enter(); const f1 = await ev(`return document.activeElement.dataset.seed`); await ev(`document.querySelector('#tray [data-seed="tomato"]').focus();U.hud()`); await enter();
  ok('the keyboard opens the tray, chooses and returns to the button', [f1, await ev(`return [S.seed,'seeds' in document.activeElement.dataset]`), await tray()], ['lettuce', ['tomato', true], SHUT]);
  await ev(`document.activeElement.blur()`); await key('0'); ok('the tenth crop has key 0', await ev('return S.seed'), 'radish');
  ok('each crop says where it does not fit', await ev(`B.toggleSeeds();const r=['herbs','carrot'].map(k=>document.querySelector('#tray [data-seed='+k+'] em')?.textContent||'');B.closeSeeds();return r`), ['', 'Not in pots']);

  // ---- the first tap on a button works, also when it closes the tray ----
  // what is in hand, near four beds: a planned belt, a belt without a plan, a cable, and the shelter with the astronaut inside
  const HELD = {
    plan: `S.bag={belt:20};I.startLay('belt');I.layTap(${X0 + 76},${Y0 + 34});I.layTap(${X0 + 92},${Y0 + 34})`,
    belt: `S.bag={belt:20};I.startLay('belt')`,
    remove: `S.bag={belt:20};I.startLay('belt');gm.lay.del=true`,
    cable: `S.bag={cable:3};gm.wire={a:null}`,
    pod: `S.objs.push({id:10,k:'shelter',x:${X0 + 30},y:${Y0 - 60},w:44,h:20,e:0,dust:0});W.relayout();M.P.in='pod';M.P.x=${X0 + 52};M.P.y=${Y0 - 40};gm.st='pod'`,
  };
  // the shelter goes in one step, before the next farm: a frame in between would look for its power
  const drop = () => ev(`gm.lay=gm.wire=null;M.P.in=null;S.objs=S.objs.filter(o=>o.k!=='shelter');W.relayout();U.hud()`);
  const holding = (what, touchy = true) => drop().then(() => garden(`gm.touchy=${touchy};${HELD[what]}`)).then(() => look(X0 + 56, Y0 + 28));
  const places = () => ev(`U.hud();return [...document.querySelectorAll('#laybar button,#podbar button,#bar button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return [b.textContent,r.x,r.y,r.width,r.height]})`);
  const FIRST = [
    ['Build', 'plan', '#laybar [data-lay="ok"]', `return [gm.lay?.a??null,Object.keys(S.belts).length>0]`, [null, true]],
    ['Cancel', 'plan', '#laybar [data-lay="clear"]', `return [gm.lay?.a??null,Object.keys(S.belts).length]`, [null, 0]],
    ['Turn', 'belt', '#laybar [data-lay="turn"]', `return gm.lay.dir!==gm.was`, true],
    ['cable Done', 'cable', '#laybar [data-lay="done"]', `return gm.wire`, null],
    ['Step out', 'pod', '#podbar [data-x="pod:out"]', `return M.P.in`, null],
  ];
  await own(12);
  for (const [w, h] of [[390, 844], [320, 568], [568, 320]]) {
    await screen(w, h, true);
    for (const [name, what, sel, state, want] of FIRST) {
      await holding(what); await ev(`gm.was=gm.lay?.dir`); await tap('[data-seeds]'); const open = await tray(), before = await places();
      const p = await at(sel); await touch('touchStart', p); await sleep(60); const moved = !isDeepStrictEqual(await places(), before); await touch('touchEnd'); await sleep(120);
      ok(`${w}x${h}: the first tap on ${name} closes the tray, moves no button and works`, [open, moved, await tray(), await ev(state)], [OPEN, false, SHUT, want]);
    }
    await holding('plan'); await tap('[data-seeds]'); { const plan = () => ev(`return [gm.lay.a,gm.lay.b,Object.keys(S.belts).length,gm.camX,gm.camY]`), was = await plan(), t = await ev(`const r=document.querySelector('#stage').getBoundingClientRect();for(let y=r.top+60;y<r.bottom;y+=6)for(const x of [4,r.right-4])if(document.elementFromPoint(x,y)?.id==='c')return {x,y};`); await tapAt(t);
      ok(`${w}x${h}: a tap on the ground beside the tray leaves the planned belt alone`, [await tray(), await plan(), await todo()], [SHUT, was, []]); }
    await drop();
  }

  // everything above the bar fits together, with twelve crops, the tray open or shut
  for (const [w, h] of [[320, 568], [390, 844], [568, 320], [480, 320], [844, 390]]) for (const what of Object.keys(HELD)) {
    await screen(w, h, true); await holding(what); await tap('[data-seeds]'); await shot(`held-${what}-${w}x${h}`);
    const inside = () => ev(`const top=document.querySelector('#top').getBoundingClientRect().bottom,r=[];let y=top;for(const e of document.querySelector('#dock').children){if(!e.offsetParent||!e.innerHTML)continue;const b=e.getBoundingClientRect();if(b.left<0||b.right>innerWidth+.5||b.bottom>innerHeight+.5||b.top<y-.5)r.push([e.id,b.top,b.bottom,y]);y=b.bottom;}return r`);
    const open = await inside(), row = await ev(`const t=document.querySelector('#tray'),b=t.querySelector('button');return [t.clientHeight>=b.offsetHeight+14,b.offsetHeight>=44]`);
    await tap('#tray [data-seed="mint"]');
    ok(`${w}x${h}, ${what}: tray, buttons and bar fit, and the last seed can be chosen`, [open, row, await inside(), await ev(`return S.seed`)], [[], [true, true], [], 'mint']);
    await drop();
  }

  // ---- Enter presses the button that has the focus, and only that ----
  await screen(700, 800, false); await garden(`gm.touchy=false;S.bag={pot:1,belt:20}`);
  const focus = sel => ev(`document.querySelector('${sel}').focus()`), ghost = () => ev(`return [!!gm.arr,S.objs.length,S.seed]`);
  await ev(`I.startPlace('pot')`); await focus('[data-seeds]'); await enter(); ok('Enter on the seed button opens the tray and does not confirm what is being placed', [await tray(), await ghost()], [OPEN, [true, 2, 'lettuce']]);
  await focus('#tray [data-seed="tomato"]'); await enter(); ok('Enter on a seed chooses it, and the ghost stays', [await tray(), await ghost()], [SHUT, [true, 2, 'tomato']]);
  await ev(`document.activeElement.blur()`); await enter(); ok('without a focused button Enter still confirms', (await ghost())[0], false); await idle();
  await holding('plan', false); await focus('[data-seeds]'); await enter(); await focus('#tray [data-seed="carrot"]'); await enter(); ok('nor does it build a planned belt', await ev(`return [S.seed,!!gm.lay.a,Object.keys(S.belts).length]`), ['carrot', true, 0]);
  await ev(`document.activeElement.blur()`); await enter(); ok('and then Enter builds it', await ev(`return Object.keys(S.belts).length>0`)); await ev(`gm.lay=null;U.hud()`);

  // ---- every screen ----
  for (const [w, h, mobile] of [[320, 568, true], [360, 740, true], [390, 844, true], [430, 932, true], [844, 390, true], [768, 1024, true], [1024, 768, true], [1440, 900, false]]) for (const n of [1, 3, 7, 12]) {
    await screen(w, h, mobile); await garden(`gm.touchy=${mobile}`); await own(n); await look(X0 + 56, Y0 + 28); await sleep(60);
    const size = `${w}x${h}, ${n} crop${n > 1 ? 's' : ''}`, bad = sel => ev(`const l=[...document.querySelectorAll('${sel}')].filter(e=>e.offsetParent);const r=[];for(const e of l){const b=e.getBoundingClientRect();if(b.left<0||b.right>innerWidth+.5||b.top<0||b.bottom>innerHeight+.5)r.push('outside '+(e.id||e.textContent));if(e.tagName==='BUTTON'&&(b.width<44||b.height<44))r.push('small '+e.textContent+' '+b.width+'x'+b.height);if(e.scrollWidth>e.clientWidth+1)r.push('cut '+(e.id||e.textContent));}return r`);
    ok(`${size}: the bar fits`, await bad('#bar,#bar button'), []);
    const compact = await ev(`return !!document.querySelector('[data-seeds]')`);
    if (n === 1 || w === 1440) ok(`${size}: one row`, compact, false);
    if (n === 12 && w < 1100 || n === 7 && w < 440 || n === 3 && w < 400) ok(`${size}: one button`, compact, true);
    if (!compact) { ok(`${size}: every seed in the row`, await ev(`return document.querySelectorAll('#seeds [data-seed]').length`), n); if (n > 2 || w < 400) await shot(`${w}x${h}-${n}`); continue; }
    await (mobile ? tap : click)('[data-seeds]'); await shot(`${w}x${h}-${n}`);
    ok(`${size}: the tray fits below the icons and above the bar`, [await bad('#tray'), await ev(`const t=document.querySelector('#tray').getBoundingClientRect();return [t.top>=document.querySelector('#top').getBoundingClientRect().bottom,t.bottom<=document.querySelector('#bar').getBoundingClientRect().top]`)], [[], [true, true]]);
    ok(`${size}: seeds are 44 or more and nothing is cut off`, await ev(`return [...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1;}).map(b=>b.textContent)`), []);
    const last = await ev(`return D.KEYS[${n - 1}]`); await (mobile ? tap : click)(`#tray [data-seed="${last}"]`); ok(`${size}: the last seed can be reached and chosen`, [await ev('return S.seed'), await tray()], [last, SHUT]);
  }
  // scrolling with a finger, in the smallest tray
  await screen(844, 390, true); await garden(`gm.touchy=true`); await own(12); await tap('[data-seeds]');
  { const r = await ev(`const t=document.querySelector('#tray'),b=t.getBoundingClientRect();return {x:b.left+b.width/2,y:b.bottom-20,more:t.scrollHeight>t.clientHeight+4}`), cam = await ev('return [gm.camX,gm.camY,S.seed]'); if (r.more) { await touch('touchStart', r); for (let i = 1; i < 8; i++) { await touch('touchMove', { x: r.x, y: r.y - i * 12 }); await sleep(20); } await touch('touchEnd'); await sleep(150); }
    ok('a finger scrolls the tray, without choosing or moving the view', [r.more, await ev(`return document.querySelector('#tray').scrollTop>0`), await tray(), await ev('return [gm.camX,gm.camY,S.seed]')], [true, true, OPEN, cam]); }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
