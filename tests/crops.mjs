// Clearing plants and crops that bear again, in headless Chromium: beds, slim planters and pots, by mouse and finger, saving and being away.
// node tests/crops.mjs [screenshot folder]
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
// how far 'press' goes for a planter: g followed by its number
const plant = (id, k, x, y, turned, crop = {}) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${k === 'pot' ? 8 : turned ? 8 : 24},h:${k === 'pot' ? 8 : turned ? 24 : 8},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const PLACES = [[0, 'p0', 'bed'], ['g3', 'g3', 'slim planter'], ['g4', 'g4', 'pot']];
// a bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut beside the plants
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 64},${Y0 + 12}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 36, 0, crop)}Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 34}});S.up.potato=S.up.strawberry=1;document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
// what must not change; the garden itself goes on while the test looks
const calm = ({ c, g, l, d }) => [c, Math.round(g * 10), l, d];
const change = (i, o) => ev(`Object.assign((await import('/js/plots.js')).spot(${JSON.stringify(i)}).p,${JSON.stringify(o)})`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
const ctxText = () => ev(`const c=document.querySelector('#ctx');return c.style.display==='none'?'':c.querySelector('.ask')?.textContent||'menu'`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger) => {
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const EMPTY = { c: null, g: 0, m: 0, h: 1, w: 0, dry: 0, dark: 0, x: null };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- clearing a plant ----
  const clearing = async (finger, who) => {
    const hit = finger ? tap : click;
    for (const [i, id, name] of PLACES) {
      const grow = { c: 'strawberry', g: .4, m: .5, h: .9, l: 0, d: 2 };
      await garden(grow, `S.bag={iron:32};gm.touchy=${!!finger}`); // four slots, all full
      const was = calm(await plot(i));
      await menu(id, finger); await hit('#ctx [data-cmd="cropAsk"]');
      ok(`${who}, ${name}: Clear asks first, in plain words`, [await ctxText(), calm(await plot(i))], ['Clear this strawberry plant? You get nothing back.', was]);
      ok('the buttons are inside the window and large enough', await ev(`return [...document.querySelectorAll('#ctx button')].map(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;})`), [true, true]);
      if (i === 'g4') await shot(`clear-${who}`);
      await hit('#ctx [data-cmd="cropNo"]'); await done();
      ok('Cancel changes nothing', [await ctxText(), calm(await plot(i)), await ev(`return [S.cr,S.bag]`)], ['', was, [200, { iron: 32 }]]);
      await menu(id, finger); await hit('#ctx [data-cmd="cropAsk"]'); await hit('#ctx [data-cmd="cropYes"]'); await done();
      ok('a yes takes it out, also with a full backpack: no refund, and the switches stay', [await plot(i), await ev(`return [S.cr,S.bag,S.st.harvest]`)], [{ ...EMPTY, l: 0, d: 2 }, [200, { iron: 32 }, 0]]);
      await menu(id, finger); ok('an empty place has nothing to clear', await ev(`return [document.querySelector('#ctx').style.display,!!document.querySelector('[data-cmd="cropAsk"]')]`), ['flex', false]); await ev('U.hideCtx()');
      await change(i, { c: 'lettuce', g: 1, m: .5 }); await menu(id, finger); await hit('#ctx [data-cmd="cropAsk"]');
      ok('ripe fruit gets a warning', await ctxText(), 'Clear this lettuce plant? You get nothing back.The ripe lettuce will be lost too. Harvest it first to keep it.');
      if (i === 'g4') await shot(`clear-ripe-${who}`);
      await hit('#ctx [data-cmd="cropRipe"]'); await done(); ok('and goes too after a yes', [(await plot(i)).c, await ev(`return S.bag.lettuce||0`)], [null, 0]);
      await change(i, { ...EMPTY, x: 'lettuce' }); await press(id, finger); ok('a withered plant still takes one press', [(await plot(i)).x, await ev(`return S.cr`)], [null, 200]);
    }
  };
  await clearing(false, 'mouse');

  // ---- clearing and what was still planned ----
  for (const [i, id, name] of PLACES) {
    await garden({ c: 'potato', g: .3, m: 0 }, `S.seed='strawberry';M.addTask({k:'plot',i:${JSON.stringify(i)}});M.addTask({k:'plot',i:${JSON.stringify(i === 'g3' ? 'g4' : 'g3')}});U.use('${id}','cropYes');gm.leftQ=M.P.queue.map(t=>t.i)`);
    ok(`${name}: a press that still waited does not plant again, and others go on`, await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length);return [gm.leftQ,(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p.c,S.cr]`), [[i === 'g3' ? 'g4' : 'g3'], null, 200]);
    await garden({ c: 'potato', g: .3, m: 0 }, `S.seed='strawberry';M.addTask({k:'plot',i:${JSON.stringify(i)}});M.P.need=-1;for(let n=0;n<40&&!(M.P.need>0);n++)M.update(.05);gm.busyWas=M.P.need>0&&M.P.cur?.k;U.use('${id}','cropYes')`); await done();
    ok('nor does one that had already begun', [await ev(`return gm.busyWas`), (await plot(i)).c, await ev(`return S.cr`)], ['plot', null, 200]);
  }
  await garden({ c: 'potato', g: .3, m: 0 }, `S.seed='strawberry';Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 44}})`);
  await ev(`M.addTask({k:'plot',i:0})`); await menu('p0'); await click('#ctx [data-cmd="cropAsk"]'); await click('#ctx [data-cmd="cropYes"]');
  ok('from further away the astronaut walks there first, without the older task', await ev(`return [S.plots[0].c,[M.P.cur,...M.P.queue].filter(Boolean).map(t=>t.k)]`), ['potato', ['use']]);
  await ev(`M.addTask({k:'plot',i:0})`); await done(); ok('a press during the walk does not plant either', [(await plot(0)).c, await ev(`return S.cr`)], [null, 200]);
  await garden({ c: 'potato', g: .99, m: 1 }); await menu('p0'); await click('#ctx [data-cmd="cropAsk"]'); await change(0, { g: 1 }); await click('#ctx [data-cmd="cropYes"]');
  ok('fruit that ripens while the question is open is warned about after all', [(await ctxText()).includes('ripe potato will be lost'), (await plot(0)).c], [true, 'potato']); await click('#ctx [data-cmd="cropNo"]');
  await garden({ c: 'potato', g: .99, m: 1 }, `Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 44}})`); await menu('p0'); await click('#ctx [data-cmd="cropAsk"]'); await click('#ctx [data-cmd="cropYes"]'); await change(0, { g: 1 }); await done();
  ok('and fruit that ripens during the walk is kept', [(await plot(0)).c, (await floats()).includes('It is ripe now. Harvest it, or clear it again')], ['potato', true]);
  ok('a cleared bed and planter can be picked up', await ev(`S.bag={};U.use('p0','cropRipe');U.use('g3','cropYes');U.use('g3','take');return [U.deconWhy('p0'),S.bag.slim]`), ['', 1]);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200); await zoom(1.6);
  await clearing(true, 'phone');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
