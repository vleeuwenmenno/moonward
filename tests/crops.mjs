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
// the ground ignores presses for a moment after an answer about clearing, and the tests let the game run faster than that
const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await settle();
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
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 64},${Y0 + 12}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 36, 0, crop)}Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 34}});S.up.potato=S.up.strawberry=1;Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
// what must not change; the garden itself goes on while the test looks
const calm = ({ c, g, l, d }) => [c, Math.round(g * 10), l, d];
const change = (i, o) => ev(`Object.assign((await import('/js/plots.js')).spot(${JSON.stringify(i)}).p,${JSON.stringify(o)})`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
const ctxText = () => ev(`const c=document.querySelector('#ctx');return c.style.display==='none'?'':c.querySelector('.ask')?.textContent||'menu'`);
// the menu of a plant, opened the way a player does. The horizon only moves along with the next picture, and a press on the sky opens nothing
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
// ---- pressing twice ----
const box = sel => ev(`const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom}`);
const one = async (p, finger, count = 1) => {
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p, { clickCount: count }); await mouse('mouseReleased', p, { clickCount: count }); }
};
// two real presses on the same point, the second one ms after the first. Gives the buttons they reached (a browser gives a finger the nearest one) and whether they were that quick
const twice = async (p, ms, finger) => {
  await ev(`window.__hits=[];window.__see??=(document.addEventListener('click',e=>window.__hits.push([e.target.closest('button')?.dataset.cmd||'',e.timeStamp]),true),1)`);
  const t0 = performance.now(); await one(p, finger); await sleep(Math.max(0, ms - (performance.now() - t0))); await one(p, finger, 2); await sleep(30);
  return ev(`const h=window.__hits;return [...h.map(e=>e[0]),h.length>1&&h[1][1]-h[0][1]<400]`);
};
const middle = b => ({ x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 });
// opens the menu and gives a point that is on Clear and, once that is pressed, on the yes: with a finger the middle of Clear, with a mouse as far to the right as the two overlap
const onBoth = async (id, finger) => {
  await menu(id, finger); const a = await box('#ctx [data-cmd="cropAsk"]'); if (finger) return middle(a);
  await click('#ctx [data-cmd="cropAsk"]'); const b = await box('#ctx [data-cmd="cropYes"]'); await click('#ctx [data-cmd="cropNo"]'); await menu(id);
  return { x: Math.min(a.r, b.r) - 3, y: (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2 };
};
// ---- tapping on over the question ----
// real presses on one point at these moments (ms) after the first. Gives the buttons they reached
const series = async (p, finger, times, hold = 0) => {
  await ev(`window.__hits=[];window.__see??=(document.addEventListener('click',e=>window.__hits.push([e.target.closest('button')?.dataset.cmd||'',e.timeStamp]),true),1)`);
  const t0 = performance.now();
  for (const [i, ms] of times.entries()) {
    await sleep(Math.max(0, ms - (performance.now() - t0)));
    if (hold && i === times.length - 1) { if (finger) await touch('touchStart', p); else await mouse('mousePressed', p); await sleep(hold); if (finger) await touch('touchEnd'); else await mouse('mouseReleased', p); }
    else await one(p, finger, i + 1);
  }
  await sleep(40); return ev(`return window.__hits.map(e=>e[0])`);
};
const bursting = async (finger, who) => {
  const hit = finger ? tap : click, TIMES = [0, 185, 373, 557], LONG = [0, 185, 373, 557, 740, 925, 1110], start = grow => garden(grow, `gm.touchy=${!!finger};S.bag={iron:32}`);
  const pale = () => ev(`const b=document.querySelector('#ctx .nope');return !!b&&+getComputedStyle(b).opacity<.9`), RIPE = 'ripe potato will be lost';
  for (const [i, id, name] of PLACES) for (const times of [TIMES, LONG]) {
    // from Clear on, for a plant that grows and for one that is ripe
    for (const g of [.4, 1]) {
      await start({ c: 'potato', g, m: .5 }); let p;
      if (g < 1) p = await onBoth(id, finger); else { await menu(id, finger, true); const a = await box('#ctx [data-cmd="cropAsk"]'); if (finger) p = middle(a); else { await click('#ctx [data-cmd="cropAsk"]'); const b = await box('#ctx [data-cmd="cropRipe"]'); await click('#ctx [data-cmd="cropNo"]'); await menu(id, finger, true); p = { x: Math.min(a.r, b.r) - 3, y: (Math.max(a.t, b.t) + Math.min(a.b, b.b)) / 2 }; } }
      const yes = g < 1 ? 'cropYes' : 'cropRipe', seen = await series(p, finger, times), wait = await pale(); await done();
      ok(`${who}, ${name}, ${g < 1 ? 'growing' : 'ripe'}: tapping on for ${times.at(-1)} ms from Clear only asks`, [seen, (await plot(i)).c, (await ctxText()).startsWith('Clear this potato'), wait], [['cropAsk', ...times.slice(1).map(() => yes)], 'potato', true, true]);
      await sleep(PAUSE); const over = !await pale(); await one(p, finger); await sleep(60); await done();
      ok('and once left alone the button is bright and a press there clears it', [over, await ctxText(), (await plot(i)).c], [true, '', null]);
    }
    // from the yes that finds the fruit ripe meanwhile
    await start({ c: 'potato', g: .99, m: 0 }); await menu(id, finger, true); await hit('#ctx [data-cmd="cropAsk"]'); await change(i, { g: 1 }); await sleep(PAUSE);
    const p = middle(await box('#ctx [data-cmd="cropYes"]')), seen = await series(p, finger, times); await done();
    ok(`${who}, ${name}: tapping on for ${times.at(-1)} ms while it ripens only brings the warning`, [seen, (await plot(i)).c, (await ctxText()).includes(RIPE)], [['cropYes', ...times.slice(1).map(() => 'cropRipe')], 'potato', true]);
    await sleep(PAUSE); await one(p, finger); await sleep(60); await done();
    ok('and a later press there clears it', [await ctxText(), (await plot(i)).c, await ev(`return S.bag`)], ['', null, { iron: 32 }]);
  }
  // a press that belongs to the series does not count either when it is held until the wait is over; one made after the wait does
  await start({ c: 'potato', g: .4, m: .5 }); let p = await onBoth('p0', finger), seen = await series(p, finger, [0, 185, 373], 430); await done();
  ok(`${who}: holding the last press of a series clears nothing`, [seen, (await plot(0)).c, (await ctxText()).startsWith('Clear this')], [['cropAsk', 'cropYes', 'cropYes'], 'potato', true]);
  await sleep(PAUSE); await series(p, finger, [0], 430); await done(); ok('and a later press may be held', [await ctxText(), (await plot(0)).c], ['', null]);
  // Cancel does not wait for the series to end, and neither does the keyboard for more than the wait
  await start({ c: 'potato', g: .4, m: .5 }); p = await onBoth('p0', finger); await series(p, finger, TIMES); const no = middle(await box('#ctx [data-cmd="cropNo"]')), t = await ev('return performance.now()'); await one(no, finger); await sleep(40);
  ok(`${who}: Cancel works at once in the middle of a series`, [await ev(`return window.__hits.at(-1)[1]-${t}<300`), await ctxText(), (await plot(0)).c], [true, '', 'potato']);
  await start({ c: 'potato', g: .4, m: .5 }); p = await onBoth('p0', finger); await series(p, finger, TIMES); await sleep(PAUSE); await ev(`document.querySelector('#ctx .nope')?.click()`); await done();
  ok(`${who}: after a series the keyboard can answer too`, [await ctxText(), (await plot(0)).c], ['', null]);
};
const pressing = async (finger, who) => {
  const hit = finger ? tap : click;
  for (const [i, id, name] of PLACES) for (const ms of [120, 250]) {
    const grow = { c: 'strawberry', g: .4, m: .5, h: .9, l: 0, d: 2 };
    await garden(grow, `gm.touchy=${!!finger}`); const was = calm(await plot(i));
    const p = await onBoth(id, finger);
    const seen = await twice(p, ms, finger); await ev(`run(1)`);
    ok(`${who}, ${name}: two presses on Clear ${ms} ms apart only ask`, [seen, await ctxText(), calm(await plot(i))], [['cropAsk', 'cropYes', true], 'Clear this strawberry plant? You get nothing back.', was]);
    await sleep(PAUSE); await one(p, finger); await sleep(60); await done();
    ok('a later press on the same point is a yes', [await ctxText(), (await plot(i)).c], ['', null]);
  }
  for (const [i, id, name] of PLACES) for (const ms of [120, 250]) {
    // low in the picture, so the menu stands above the plant and its buttons stay where they are when the warning makes it taller
    await garden({ c: 'potato', g: .99, m: 0 }, `gm.touchy=${!!finger};S.bag={iron:32}`); await menu(id, finger, true); await hit('#ctx [data-cmd="cropAsk"]'); await change(i, { g: 1 }); await sleep(PAUSE);
    const p = middle(await box('#ctx [data-cmd="cropYes"]')), seen = await twice(p, ms, finger);
    ok(`${who}, ${name}: two presses on Clear plant ${ms} ms apart, while it ripens, only bring the warning`, [seen, (await ctxText()).includes('ripe potato will be lost'), (await plot(i)).c], [['cropYes', 'cropRipe', true], true, 'potato']);
    await sleep(PAUSE); await one(p, finger); await sleep(60); await done();
    ok('and a later press there clears it', [await ctxText(), (await plot(i)).c, await ev(`return S.bag`)], ['', null, { iron: 32 }]);
  }
  // Cancel never waits, a redraw of the menu does not start the wait again
  await garden({ c: 'potato', g: .4, m: .5 }, `gm.touchy=${!!finger}`); await menu('p0', finger);
  ok(`${who}: Cancel works at once, also right after the question`, await ev(`const b=c=>document.querySelector('#ctx [data-cmd="'+c+'"]');b('cropAsk').click();const asked=!!b('cropNo');b('cropNo').click();return [asked,document.querySelector('#ctx').style.display,S.plots[0].c]`), [true, 'none', 'potato']);
  await menu('p0', finger); await hit('#ctx [data-cmd="cropAsk"]');
  await ev(`for(let n=0;n<${PAUSE / 25};n++){S.plots[0].m=n%2;U.hud();await new Promise(r=>setTimeout(r,25));}`); { const p = middle(await box('#ctx [data-cmd="cropYes"]')); await one(p, finger); await sleep(60); await done(); }
  ok('new numbers in the menu do not make the yes wait longer', (await plot(0)).c, null);
  // what was planned stays planned until there is a real yes
  await garden({ c: 'potato', g: .3, m: 0 }, `gm.touchy=${!!finger};S.seed='strawberry';Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 44}})`); const p = await onBoth('p0', finger); await ev(`gm.paused=true`);
  await ev(`M.addTask({k:'plot',i:0});M.addTask({k:'plot',i:'g4'})`); const jobs = () => ev(`return [M.P.cur,...M.P.queue].filter(Boolean).map(t=>t.k+' '+(t.id??t.i))`);
  const seen = await twice(p, 120, finger), held = await jobs(); await ev('gm.paused=false'); await done();
  ok('two quick presses leave the planned work alone, and the plant is watered', [seen, held, (await plot(0)).c, (await plot(0)).m > .5, await ev(`return S.cr`)], [['cropAsk', 'cropYes', true], ['plot 0', 'plot g4'], 'potato', true, 200]);
  await garden({ c: 'potato', g: .3, m: 0 }, `gm.touchy=${!!finger};S.seed='strawberry';Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 44}})`); await menu('p0', finger);
  await ev(`M.addTask({k:'plot',i:0})`); await twice(p, 120, finger); await sleep(PAUSE); await one(p, finger); await sleep(60); const now = await jobs(); await done();
  ok('a real yes afterwards drops it, walks there and plants nothing', [now, (await plot(0)).c, await ev(`return S.cr`)], [['use p0'], null, 200]);
};
// ---- pressing on after the answer ----
// goes on tapping: an answer and then presses at these moments (ms after it), each at most a few pixels off. Says whether every press came within 400 ms of the one before and the last one later than that after the answer
const BURST = [185, 373, 557], LONG = [...BURST, 745, 930];
const tapping = async (p, finger, times) => {
  await ev(`window.__down=[];window.__log??=(document.addEventListener('pointerdown',e=>window.__down.push(e.timeStamp),true),1)`);
  const t0 = performance.now(); await one(p, finger);
  for (const [i, ms] of times.entries()) { await sleep(Math.max(0, ms - (performance.now() - t0))); await one({ x: p.x + [6, -5, 0][i % 3], y: p.y + [-4, 5, 0][i % 3] }, finger, i + 2); }
  return ev(`const d=window.__down;return [d.length,d.every((t,i)=>!i||t-d[i-1]<400),d.at(-1)-d[0]>420]`);
};
const TAPPED = times => [times.length + 1, true, true];
// the menu goes away with the answer, so an extra press reaches the ground. p1 and p2 are empty beds, one under each button of the question about p0. low: the menu stands above the plant, because on a phone on its side it would lie over the bar with the seeds
const behind = async (finger, who, low) => {
  const hit = finger ? tap : click, FAR = `Object.assign(M.P,{x:${X0 + 14},y:${Y0 + 14}});`;
  const jobs = () => ev(`return [M.P.cur,...M.P.queue].filter(Boolean).map(t=>t.k+' '+(t.id??t.i??''))`);
  const beds = () => ev(`return [S.plots.slice(0,3).map(p=>p.c),S.cr,S.st.plant]`);
  const idle = () => ev(`return [!!gm.press,!!gm.drag,!!gm.pan,!!gm.pinch,I.pts.size]`), IDLE = [false, false, false, false, 0];
  // opens the question and gives the middle of a button, and which empty bed is really behind it
  const asking = async (ripe, cmd, more = '') => {
    await farm([6, 7, 8].flatMap(x => [4, 5, 6].map(y => [x, y])), WALL, `for(const i of [0,1,2])delete S.off['p'+i];S.pos.p0=[${X0 + 72},${Y0 + 40}];S.pos.p1=[${X0 + 68},${Y0 + (low ? 12 : 76)},1];S.pos.p2=[${X0 + 88},${Y0 + (low ? 12 : 76)},1];S.up.beds=2;W.applyPos();W.relayout();Object.assign(S.plots[0],{c:'strawberry',g:${ripe ? 1 : .4},m:.5});S.up.strawberry=1;S.seed='strawberry';S.st.plant=0;gm.touchy=${!!finger};Object.assign(M.P,{x:${X0 + 62},y:${Y0 + 50}});${more}`);
    await menu('p0', finger, low); await hit('#ctx [data-cmd="cropAsk"]'); await sleep(PAUSE);
    const p = middle(await box(`#ctx [data-cmd="${cmd}"]`)), under = await ev(`const m=document.querySelector('#ctx'),c=document.querySelector('#c');m.style.visibility='hidden';const top=document.elementFromPoint(${p.x},${p.y});m.style.visibility='';if(top!==c)return top?.outerHTML.slice(0,80);const r=c.getBoundingClientRect(),t=I.pick((${p.x}-r.left)/r.width*gm.VW+gm.camX,(${p.y}-r.top)/r.height*gm.VH+gm.camY);return t?.k==='plot'?[t.i,S.plots[t.i].c]:t`);
    return { p, under };
  };
  for (const ripe of [false, true]) for (const [cmd, bed] of [[ripe ? 'cropRipe' : 'cropYes', 1], ['cropNo', 2]]) for (const ms of [110, 200, 300]) {
    const { p, under } = await asking(ripe, cmd), left = cmd === 'cropNo' ? 'strawberry' : null;
    const seen = await twice(p, ms, finger), planned = await jobs(), state = await idle(); await done();
    ok(`${who}, ${ripe ? 'ripe' : 'growing'}: an extra press ${ms} ms after ${cmd} does nothing to the empty bed behind it`, [under, seen, planned, state, await beds()], [[bed, null], [cmd, '', true], [], IDLE, [[left, null, null], 200, 0]]);
    await sleep(PAUSE); await one(p, finger); await sleep(40); await done();
    ok('a later press there plants as always', await beds(), [[left, bed === 1 ? 'strawberry' : null, bed === 2 ? 'strawberry' : null], 188, 1]);
  }
  for (const ripe of [false, true]) {
    const cmd = ripe ? 'cropRipe' : 'cropYes', { p, under } = await asking(ripe, cmd, FAR);
    const seen = await twice(p, 110, finger), planned = await jobs(); await done();
    ok(`${who}, ${ripe ? 'ripe' : 'growing'}: from further away the walk to clear it goes on, and nothing is paid`, [under, seen, planned, await beds()], [[1, null], [cmd, '', true], ['use p0'], [[null, null, null], 200, 0]]);
  }
  { const { p } = await asking(false, 'cropNo', FAR); await ev(`M.addTask({k:'go',x:${X0 + 14},y:${Y0 + 150}})`);
    const seen = await twice(p, 110, finger), planned = await jobs(); await done();
    ok(`${who}: after Cancel a walk that was going on goes on`, [seen, planned.length, planned[0]?.split(' ')[0], await ev(`return M.P.y>${Y0 + 130}`), await beds()], [['cropNo', '', true], 1, 'go', true, [['strawberry', null, null], 200, 0]]); }
  // tapping on for longer than the wait: nothing, until the point has been left alone for a moment
  for (const ripe of [false, true]) for (const [cmd, bed] of [[ripe ? 'cropRipe' : 'cropYes', 1], ['cropNo', 2]]) for (const times of ripe ? [BURST] : [BURST, LONG]) {
    const { p, under } = await asking(ripe, cmd, 'gm.panned=true;'), left = cmd === 'cropNo' ? 'strawberry' : null;
    const seen = await tapping(p, finger, times); await sleep(30); const planned = await jobs(), state = await idle(); await done();
    ok(`${who}, ${ripe ? 'ripe' : 'growing'}: tapping on until ${times.at(-1)} ms after ${cmd} does nothing to the empty bed behind it`, [under, seen, planned, state, await beds()], [[bed, null], TAPPED(times), [], IDLE, [[left, null, null], 200, 0]]);
    await sleep(PAUSE); await one(p, finger); await sleep(40); await done();
    ok('a later press there plants as always', await beds(), [[left, bed === 1 ? 'strawberry' : null, bed === 2 ? 'strawberry' : null], 188, 1]);
  }
  // meanwhile the rest of the ground works: the other bed, moving the view, and two fingers
  const locked = () => ev(`return window.__down.at(-1)`), soonAfter = async t => (await locked()) - t < 400;
  { const { p } = await asking(false, 'cropNo'), seen = await tapping(p, finger, BURST), t = await locked(), q = await spot(X0 + 76, Y0 + (low ? 24 : 88));
    await one(q, finger); const soon = await soonAfter(t); await sleep(40); await done();
    ok(`${who}: right after tapping on, the bed beside it can be planted`, [seen, Math.hypot(q.x - p.x, q.y - p.y) > 24, soon, await beds()], [TAPPED(BURST), true, true, [['strawberry', 'strawberry', null], 188, 1]]); }
  { const { p } = await asking(false, 'cropNo'), cam = () => ev('return [gm.camX,gm.camY]'), was = await cam(), seen = await tapping(p, finger, BURST), t = await locked(), q = finger && !low ? await spot(X0 + 84, Y0 + 14) : await spot(X0 + 30, Y0 + 90);
    if (finger) await touch('touchStart', q); else await mouse('mousePressed', q); const soon = await soonAfter(t);
    for (const d of [15, 30, 45]) { const m = { x: q.x + d, y: q.y }; if (finger) await touch('touchMove', m); else await mouse('mouseMoved', m); await sleep(20); }
    const now = await cam(); await sleep(150); if (finger) await touch('touchEnd'); else await mouse('mouseReleased', { x: q.x + 45, y: q.y });
    ok(`${who}: and the view can be dragged from elsewhere`, [seen, soon, now[0] < was[0] - 5, await beds()], [TAPPED(BURST), true, true, [['strawberry', null, null], 200, 0]]); }
  if (finger) { const { p } = await asking(false, 'cropNo'), was = await ev('return gm.zT'), seen = await tapping(p, finger, BURST), t = await locked(), two = (type, d) => cdp('Input.dispatchTouchEvent', { type, touchPoints: [{ x: p.x, y: p.y, id: 1 }, { x: p.x + d, y: p.y, id: 2 }] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] }); const soon = await soonAfter(t); await two('touchStart', 60); for (const d of [68, 76, 84]) { await two('touchMove', d); await sleep(20); }
    const now = await ev('return gm.zT'); await touch('touchEnd'); await sleep(40);
    ok(`${who}: and two fingers zoom, also from the same point`, [seen, soon, now > was * 1.1, await idle(), await beds()], [TAPPED(BURST), true, true, IDLE, [['strawberry', null, null], 200, 0]]); await zoom(1.6); }
  // two fingers right after the answer still zoom, although the ground ignores the first of them
  if (finger) { const { p } = await asking(false, 'cropNo'), two = (type, d) => cdp('Input.dispatchTouchEvent', { type, touchPoints: [{ x: 200 - d, y: 200, id: 1 }, { x: 200 + d, y: 200, id: 2 }] }), was = await ev('return gm.zT');
    await one(p, finger); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 170, y: 200, id: 1 }] }); const soon = await ev('return U.justAnswered(performance.now())'); await two('touchStart', 30);
    for (const d of [34, 38, 42]) { await two('touchMove', d); await sleep(20); } const now = await ev('return gm.zT'); await touch('touchEnd'); await sleep(40);
    ok(`${who}: two fingers right after the answer zoom as always`, [soon, now > was * 1.1, await idle(), await beds()], [true, true, IDLE, [['strawberry', null, null], 200, 0]]); await zoom(1.6); }
  // the extra press is held and dragged over both beds until long after the wait: still nothing, and the next stroke is an ordinary one
  { const { p } = await asking(false, 'cropYes'), cam = () => ev('return [gm.camX,gm.camY]');
    const stroke = async () => { if (finger) await touch('touchStart', p); else await mouse('mousePressed', p); let q; for (const x of [80, 92, 96]) { await sleep(170); q = await spot(X0 + x, Y0 + (low ? 24 : 88)); if (finger) await touch('touchMove', q); else await mouse('mouseMoved', q); } if (finger) { await sleep(150); await touch('touchEnd'); } else await mouse('mouseReleased', q); };
    // the view follows the astronaut to work, so every step looks where the beds are now
    const was = await cam(); await one(p, finger); await sleep(100); await stroke(); await done();
    ok(`${who}: an extra press that is held and dragged neither plants nor moves the view`, [await beds(), await idle(), await cam()], [[[null, null, null], 200, 0], IDLE, was]);
    await stroke(); await done(); ok('and the next stroke plants both beds', await beds(), [[null, 'strawberry', 'strawberry'], 176, 2]); }
  // a slow phone: the press is made quickly but only handled much later
  { const { p } = await asking(false, 'cropYes'); await ev(`document.addEventListener('click',()=>{const t=performance.now();while(performance.now()-t<700);},{once:true});document.querySelector('#c').addEventListener('pointerdown',e=>window.__late=performance.now()-e.timeStamp,{once:true,capture:true})`);
    const first = one(p, finger); await sleep(150); const next = finger ? [touch('touchStart', p), touch('touchEnd')] : [mouse('mousePressed', p), mouse('mouseReleased', p)]; await Promise.all([first, ...next]); await done();
    ok(`${who}: an extra press that is handled late still counts as quick`, [await ev('return window.__late>400'), await beds()], [true, [[null, null, null], 200, 0]]); }
};
// ---- the question over the seeds ----
// a plant low in the picture puts the question over the bar, so an extra press reaches a seed, or the button that opens the tray where the seeds do not fit in a row
const overSeeds = async (finger, who) => {
  const hit = finger ? tap : click;
  const seeds = () => ev(`return [S.seed,document.querySelector('#tray').classList.contains('on')]`);
  // opens the question with one of its buttons over this button of the bar, and gives a point on both and whether that is really what lies behind it
  const asking = async (cmd, target, ripe) => {
    await settle(); await garden({ c: 'strawberry', g: ripe ? 1 : .4, m: .5 }, `gm.touchy=${!!finger};S.seed='strawberry'`);
    let shift = 0, p, under;
    for (let i = 0; i < 6; i++) {
      const [x, y] = await ev(`const r=W.item('p0'),c=document.querySelector('#c').getBoundingClientRect();gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2-(${shift})/c.width*gm.VW;gm.camY=r.y+r.h-gm.VH+Math.max(37,(c.bottom-document.querySelector('#dock').getBoundingClientRect().top)/c.height*gm.VH+2);await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));U.hud();return [r.x+r.w/2,r.y+r.h/2]`), q = await spot(x, y);
      if (finger) { await touch('touchStart', q); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', q, { button: 'right', buttons: 2 }); await mouse('mouseReleased', q, { button: 'right' }); }
      await sleep(120); await hit('#ctx [data-cmd="cropAsk"]'); await sleep(PAUSE);
      const a = await box(`#ctx [data-cmd="${cmd}"]`), b = await box(`#bar ${target}`); p = middle({ l: Math.max(a.l, b.l), r: Math.min(a.r, b.r), t: Math.max(a.t, b.t), b: Math.min(a.b, b.b) });
      under = Math.min(a.r, b.r) - Math.max(a.l, b.l) > 8 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 8 && await ev(`const m=document.querySelector('#ctx');m.style.visibility='hidden';const b=document.elementFromPoint(${p.x},${p.y})?.closest('button');m.style.visibility='';return !!b&&b===document.querySelector('#bar ${target}')`);
      if (under) break;
      shift += middle(b).x - middle(a).x; await ev(`U.hideCtx()`);
    }
    return { p, under };
  };
  const row = await ev(`U.hud();return !document.querySelector('#bar [data-seeds]')`);
  for (const target of row ? ['[data-seed="lettuce"]', '[data-seed="potato"]'] : ['[data-seeds]']) for (const [cmd, ripe] of [['cropYes', false], ['cropRipe', true], ['cropNo', false]].slice(0, row ? 3 : 2)) { // where the seeds take one button, it stands too far to the left for Cancel
    const { p, under } = await asking(cmd, target, ripe), left = cmd === 'cropNo' ? 'strawberry' : null;
    const quick = (await twice(p, 120, finger)).at(-1), seen = await seeds(); if (target.includes('lettuce') && !ripe) await shot(`over-seeds-${who.replaceAll(' ', '-')}-${cmd}`); await done();
    ok(`${who}: a quick extra press after ${cmd} leaves ${target} behind the question alone`, [under, quick, seen, (await plot(0)).c, await ev(`return S.cr`)], [true, true, ['strawberry', false], left, 200]);
    await sleep(PAUSE); await one(p, finger); await sleep(60);
    ok('and a later press there works', await seeds(), row ? [target.match(/"(.*)"/)[1], false] : ['strawberry', true]); await ev(`document.querySelector('#tray').classList.contains('on')&&document.querySelector('[data-seeds]').click()`);
  }
  for (const target of row ? ['[data-seed="lettuce"]'] : ['[data-seeds]']) for (const [cmd, ripe, times] of [['cropYes', false, BURST], ['cropRipe', true, LONG], ['cropNo', false, BURST]].slice(0, row ? 3 : 2)) {
    const { p, under } = await asking(cmd, target, ripe), seen = await tapping(p, finger, times); await sleep(60);
    ok(`${who}: tapping on until ${times.at(-1)} ms after ${cmd} leaves ${target} behind the question alone`, [under, seen, await seeds(), await ev(`return S.cr`)], [true, TAPPED(times), ['strawberry', false], 200]);
    await sleep(PAUSE); await one(p, finger); await sleep(60);
    ok('and a later press there works', await seeds(), row ? ['lettuce', false] : ['strawberry', true]); await ev(`document.querySelector('#tray').classList.contains('on')&&document.querySelector('[data-seeds]').click()`);
  }
  if (!row) return;
  { const { p } = await asking('cropNo', '[data-seed="lettuce"]'), seen = await tapping(p, finger, BURST), t = await ev(`return window.__down.at(-1)`), q = middle(await box('#bar [data-seed="potato"]')); await one(q, finger); const soon = await ev(`return window.__down.at(-1)-${t}<400`); await sleep(60); const other = (await seeds())[0]; await key('1');
    ok(`${who}: right after tapping on, another seed and the number keys work`, [seen, Math.hypot(q.x - p.x, q.y - p.y) > 24, soon, other, (await seeds())[0]], [TAPPED(BURST), true, true, 'potato', 'lettuce']); }
  // held until the wait is over: the moment of pressing counts, not that of letting go
  { const { p, under } = await asking('cropNo', '[data-seed="lettuce"]'); await one(p, finger); await sleep(60);
    if (finger) await touch('touchStart', p); else await mouse('mousePressed', p); await sleep(PAUSE); if (finger) await touch('touchEnd'); else await mouse('mouseReleased', p); await sleep(60);
    ok(`${who}: nor does an extra press that is held`, [under, await seeds()], [true, ['strawberry', false]]); }
  // everything else goes on at once: seeds beside the question, the number keys, and other buttons, also behind it
  const answered = () => ev(`return U.justAnswered(performance.now())`);
  { const { p, under } = await asking('cropYes', '#binv'), free = (await box('#bar [data-seed="lettuce"]')).r <= (await box('#ctx')).l, q = middle(await box('#bar [data-seed="lettuce"]'));
    await one(p, finger); await one(q, finger); const soon = await answered(); await sleep(60); ok(`${who}: a seed beside the question can be chosen at once`, [under, free, soon, (await seeds())[0]], [true, true, true, 'lettuce']); }
  { const { p } = await asking('cropNo', '[data-seed="lettuce"]'); await one(p, finger); await key('2'); ok(`${who}: a number key chooses at once`, [await answered(), (await seeds())[0]], [true, 'potato']); }
  { const { p, under } = await asking('cropNo', '#binv'); await one(p, finger); await one(p, finger, 2); const soon = await answered(); await sleep(60); ok(`${who}: another button behind the question works at once`, [under, soon, await ev(`return U.isOn('inv')`)], [true, true, true]); await ev(`U.panel(null)`); }
};
// one stroke over a bed, a slim planter and a pot, each with a ripe strawberry
const stroke = async (finger, who) => {
  await settle();
  await garden({ c: 'strawberry', g: 1, m: .75, n: 1 }, `gm.touchy=${!!finger};S.seed='strawberry';gm.panned=true;gm.camX=${X0 + 80}-gm.VW/2;gm.camY=${Y0 + 30}-gm.VH/2`);
  const way = []; for (const [x, y] of [[70, 18], [76, 22], [76, 32], [74, 44], [84, 44], [96, 40]]) way.push(await spot(X0 + x, Y0 + y));
  if (finger) { await touch('touchStart', way[0]); for (const p of way.slice(1)) { await touch('touchMove', p); await sleep(20); } await sleep(150); await touch('touchMove', way.at(-1)); await sleep(50); await touch('touchEnd'); } // the finger rests before it lifts: after a quick swipe Chromium drops the next tap
  else { await mouse('mousePressed', way[0]); for (const p of way.slice(1)) { await mouse('mouseMoved', p); await sleep(20); } await mouse('mouseReleased', way.at(-1)); }
  await done(); ok(`${who}: one stroke picks all three, and every plant stays`, await ev(`const {spots}=await import('/js/plots.js');return [spots().map(({p})=>[p.c,p.n,p.g<.1,p.m>.6]),S.bag.strawberry,S.cr,S.st.plant]`), [Array(3).fill(['strawberry', 2, true, true]), 3, 200, 0]);
};
// the Field Guide: the crop, its lesson and the page about growing tell about the next fruit and lead to each other
const guide = async (finger, who) => {
  const hit = finger ? tap : click, go = async id => { await hit(`#helppage [data-x="fg:go:${id}"]`); return ev(`return document.querySelector('#helppage').innerText.replace(/\\s+/g,' ')`); };
  await ev(`U.panel('help')`); if (finger) await tap('#helpback'); // a small window opens on the page that was read last
  await ev(`S.up.strawberry=1;S.tech.strawberry=1;S.les.again=2;const q=document.querySelector('#helpq');q.value='strawberry';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:crop:strawberry"]');
  { const page = await ev(`return document.querySelector('#helppage').innerText.replace(/\\s+/g,' ')`), lesson = await go('les:again'), read = await ev(`return S.les.again`), back = await go('crop:strawberry'), how = await go('how:How crops grow'), again = await go('crop:strawberry');
    ok(`${who}, Field Guide: the strawberry page gives both times and what it is for`, [page.includes('ready in about 4 h 40 min'), page.includes('The plant stays and has new fruit every 6 h after that, without a new seed.'), /Needed for research: Advanced/.test(page), page.includes('too shallow')], [true, true, true, false]);
    ok('its lesson opens from there, counts as read, and leads back', [lesson.includes('Plants that bear again'), lesson.includes('A strawberry plant stays after the harvest.'), read, back === page], [true, true, 1, true]);
    ok('so does the page about growing', [how.includes('4 h 40 min, then every 6 h'), how.includes('Clearing a plant:'), again === page], [true, true, true]); }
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
  await pressing(false, 'mouse');
  await bursting(false, 'mouse');
  await behind(false, 'mouse');
  await zoom(1); await overSeeds(false, 'mouse'); await zoom(2);
  await stroke(false, 'mouse');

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
  ok('a cleared bed and planter can be picked up', await ev(`S.bag={};U.use('p0','cropRipe');U.use('g3','cropRipe');U.use('g3','take');return [U.deconWhy('p0'),S.bag.slim]`), ['', 1]);

  // ---- plants that bear again ----
  // lets the garden run in quarters of a second with everything a plant needs; t is the time of day
  const RUN = `const Q=await import('/js/plots.js'),go=(sec,o={})=>{for(let n=0;n<sec*4;n++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=S.setbar=o.air??1;gm.genOn=false;if(o.water!==0)for(const s of Q.spots())if(s.p.m<=0)s.p.m=1;M.sim(.25);}gm.cut=false;},ripe=(p,o)=>{let n=0;for(;p.g<1&&n<9000;n+=.25)go(.25,o);return Math.round(n);};`;
  ok('the strawberry bears again, 280 s first and then 360 s, and so do herbs', await ev(`return Object.fromEntries(D.KEYS.map(k=>[k,[D.CROPS[k].time,D.CROPS[k].again||0]]))`), { lettuce: [45, 0], potato: [120, 0], strawberry: [280, 360], herbs: [120, 120], carrot: [90, 0], tomato: [240, 240], grapes: [600, 480], wheat: [150, 0], apple: [900, 480] });
  for (const [i, id, name, slow] of [[0, 'p0', 'bed', 1], ['g3', 'g3', 'slim planter', 1.5], ['g4', 'g4', 'pot', 2]]) {
    await garden({}, `S.seed='strawberry'`); await press(id);
    ok(`${name}: the first fruit and every next one keep their time`, await ev(`${RUN}const p=Q.spot(${JSON.stringify(i)}).p,r=[];for(let n=0;n<4;n++){r.push(ripe(p));M.reap(${JSON.stringify(i)});}return [r.map(v=>Math.round(v/${slow})),p.n,p.c]`), [[280, 360, 360, 360], 4, 'strawberry']);
    ok('the seed was paid once', await ev(`return [S.cr,S.st.plant,S.st.harvest]`), [188, 1, 4]);
  }
  for (const finger of [false, true]) {
    await garden({ c: 'strawberry', g: 1, m: .5, l: 2, d: 0 }, `S.seed='strawberry'`); if (finger) await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    for (const [i, id, name] of PLACES) {
      await ev(`S.bag={}`); const r = [];
      for (let n = 0; n < 3; n++) { await change(i, { g: 1, m: .75 }); await press(id, finger); const p = await plot(i); r.push([p.c, p.n, p.g < .01, p.m > .7, p.l, p.d, await ev(`return S.bag.strawberry`)]); }
      ok(`${finger ? 'finger' : 'mouse'}, ${name}: three presses pick one each, and plant, water and switches stay`, r, [1, 2, 3].map(n => ['strawberry', n, true, true, 2, 0, n]));
    }
    ok('nothing was paid', await ev(`return S.cr`), 200); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  }
  await garden({}, `S.seed='potato'`);
  ok('lettuce and potatoes are still gone after one harvest', await ev(`${RUN}return ['lettuce','potato'].map(k=>{M.plantAt(0,k);const p=S.plots[0],t=ripe(p);return [t,M.reap(0),p.c,p.g,p.m,'n' in p];})`), [[45, 'lettuce', null, 0, 0, false], [120, 'potato', null, 0, 0, false]]);

  await garden({ c: 'strawberry', g: 1, m: .5, n: 2 }, `S.bag={iron:32}`); await press('p0');
  ok('a full backpack leaves the fruit on the plant', [await ev(`return [S.plots[0].c,S.plots[0].g,S.plots[0].n,S.bag,S.st.harvest]`), (await floats()).some(t => t.startsWith('Backpack full'))], [['strawberry', 1, 2, { iron: 32 }, 0], true]);
  await garden({ c: 'strawberry', g: .5, m: .1, n: 2 }, `S.bag={iron:32}`);
  ok('also when it ripens while the watering can is out', await ev(`M.finish({k:'plot',i:0});S.plots[0].g=1;M.finish({k:'plot',i:0});return [S.plots[0].g,S.plots[0].n,S.bag.strawberry||0]`), [1, 2, 0]);

  // ---- rest instead of withering ----
  for (const [i, , name] of PLACES) ok(`${name}: once picked it rests without water, and without light, and then goes on`, await ev(`${RUN}const p=Q.spot(${JSON.stringify(i)}).p,r=[];for(const o of [{water:0},{t:D.DAY+180,power:0}]){for(const s of Q.spots())Object.assign(s.p,{c:null,x:null});Object.assign(p,{c:'strawberry',n:1,g:.4,m:o.water===0?0:1,h:1,dry:0,dark:0,w:0});go(900,o);r.push([p.c,Math.round(p.g*100),p.h,p.w]);p.m=1;go(20);r.push(p.g>.4);}return r`), [['strawberry', 40, 1, 0], true, ['strawberry', 40, 1, 0], true]);
  ok('one that was never picked still withers without water', await ev(`${RUN}const p=S.plots[0];Object.assign(p,{c:'strawberry',g:.4,m:0,h:1,dry:0});delete p.n;go(260,{water:0});return [p.c,p.x]`), [null, 'strawberry']);
  ok('without air it is lost too, and the count goes with it', await ev(`${RUN}const p=S.plots[0];Object.assign(p,{c:'strawberry',n:3,g:1,m:1,h:1,x:null});go(200,{air:.2});return [p.c,p.x,'n' in p,p.g]`), [null, 'strawberry', false, 0]);
  await press('p0'); await ev(`S.seed='strawberry'`); await press('p0'); ok('a new plant starts with its first crop', await ev(`const p=S.plots[0];return [p.c,'n' in p,(await import('/js/plots.js')).growTime(p)]`), ['strawberry', false, 280]);
  await garden({ c: 'strawberry', g: .5, m: .5, n: 3 }); await menu('p0'); await click('#ctx [data-cmd="cropAsk"]'); await click('#ctx [data-cmd="cropYes"]'); await done();
  ok('so does one planted after Clear', await ev(`const a='n' in S.plots[0];M.plantAt(0,'strawberry');return [a,S.plots[0].n??0]`), [false, 0]);

  // ---- lamp, greenhouse, drip irrigation, power ----
  await garden();
  ok('lamp, greenhouse and drip irrigation work as for any crop', await ev(`${RUN}const p=S.plots[0],one=(o,room)=>{Object.assign(p,{c:'strawberry',n:1,g:0,m:1,h:1,l:1});S.rooms[1][2]=room||'room';if(!room)S.rooms[1].length=2;W.relayout();go(10,o);return Math.round(p.g*3600);},r=[one({}),one({},'green'),one({t:D.DAY+180})];p.l=0;const g=p.g;go(10,{t:D.DAY+180});r.push(p.g===g);one({});S.up.drip=1;S.tankw={wtank:5};Object.assign(p,{g:.2,m:0,d:1});for(const s of Q.spots())if(s.p!==p)s.p.d=0;go(1,{water:0});r.push(Math.round(S.tankw.wtank),p.m>.9);return r`), [100, 150, 100, true, 4, true]);
  await garden({ c: 'strawberry', g: .2, m: 0, n: 1 }); await press('g4'); ok('and so does watering by hand', await ev(`return [W.obj('g4').plot.m>.9,W.obj('g4').plot.n,Math.round(S.tankw.wtank)]`), [true, 1, 11]);

  // ---- saving, old farms, being away, moving ----
  await garden({ c: 'strawberry', g: .5, m: .5, n: 3 }, `S.objs[0].plot.n=7;V.save()`);
  await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2);
  ok('a reload keeps what is grown up', await ev(`return [S.plots[0].n,S.objs[0].plot.n,S.objs[1].plot.n,S.plots[0].c]`), [3, 7, 3, 'strawberry']);
  await ev(`V.copySave();window.__code=document.querySelector('#code').value;S.plots[0].n=99;S.objs[0].plot.n=99;document.querySelector('#code').value=window.__code;document.querySelector('#imp').click();`); await sleep(100);
  ok('and so does a save code', await ev(`document.querySelector('#modal').style.display='none';return [S.plots[0].n,S.objs[0].plot.n]`), [3, 7]);
  ok('a farm from before loads unchanged, and its strawberry finishes its first crop', await ev(`const f=V.fresh();f.plots[2]={c:'strawberry',g:.5,m:.2,h:.9,l:2};const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),Q=await import('/js/plots.js');return [JSON.stringify({...g})===t,Q.growTime(g.plots[2]),Q.grownUp(g.plots[2])]`), [true, 280, false]);
  // a farm of the version before this one: a ripe strawberry without a count beside the advanced bench, opened from the menu
  await garden({ c: 'strawberry', g: 1, m: .6 }, `S.up.lab=1;S.up.aicomp=1;S.aiSide='left';delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];S.seed='strawberry';W.applyPos();W.relayout()`);
  const reopen = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); if (await ev(`return document.querySelector('#modal').style.display!=='none'`)) await click('#modal button'); };
  const farmNow = () => ev(`const p=S.plots[0];return [p.c,p.g>=1,p.n??null,Math.round(p.m*10)/10,S.bag.strawberry||0,S.cr,Math.round(S.tankw.wtank),S.st.plant,S.up.lab,S.up.aicomp,S.aiSide]`), BENCH = [1, 1, 'left'];
  await reopen(); ok('an older farm with a ripe strawberry and a bench opens as it was', await farmNow(), ['strawberry', true, null, .6, 0, 200, 12, 0, ...BENCH]);
  await press('p0'); ok('its first harvest keeps the plant and its water and costs nothing', await farmNow(), ['strawberry', false, 1, .6, 1, 200, 12, 0, ...BENCH]);
  await change(0, { g: 1 }); await press('p0'); ok('and so does the second', await farmNow(), ['strawberry', false, 2, .6, 2, 200, 12, 0, ...BENCH]);
  await reopen(); ok('which a reload keeps', await farmNow(), ['strawberry', false, 2, .6, 2, 200, 12, 0, ...BENCH]);
  ok('a wrong count is dropped, in beds and planters', await ev(`const f=V.fresh();[['strawberry',-1],['strawberry','x'],['strawberry',1.5],['lettuce',2],[null,4],['strawberry',2]].forEach(([c,n],i)=>{f.plots[i]={c,g:0,m:0,n};f.objs.push({id:i+1,k:'pot',x:0,y:0,w:8,h:8,plot:{c,g:0,m:0,n}});});const g=V.merge(JSON.parse(JSON.stringify(f)));return [g.plots.slice(0,6).map(p=>p.n??0),g.objs.map(o=>o.plot.n??0)]`), [[0, 0, 0, 0, 0, 2], [0, 0, 0, 0, 0, 2]]);
  await garden({ c: 'strawberry', g: .99, m: 1, n: 2 });
  ok('away: fruit ripens once and waits, nothing is picked or withers', await ev(`S.t=10;const l=M.catchUp(3600);return [S.plots[0].g,S.plots[0].n,S.plots[0].c,S.bag.strawberry||0,S.st.harvest,l.includes('3 beds and planters are ready to harvest.')]`), [1, 2, 'strawberry', 0, 0, true]);
  ok('away and dry it waits for water', await ev(`Object.assign(S.plots[0],{g:.1,m:1});S.t=10;const l=M.catchUp(3600),p=S.plots[0];return [p.c,p.n,Math.round(p.g*360),p.h??1]`), ['strawberry', 2, 96, 1]);
  await garden({ c: 'strawberry', g: .5, m: .5, n: 3, l: 2 }, `Object.assign(W.obj('g3'),{x:${X0 + 88},y:${Y0 + 16}});W.relayout();Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 32}})`);
  for (const id of ['p0', 'g3']) { await menu(id); await click(`[data-move="${id}"]`); await ev(`run(5,()=>gm.arr)`); await click('[data-mv="turn"]'); await click('[data-mv="1"]'); }
  ok('turning a bed or planter keeps the plant and its count', await ev(`return [gm.arr,W.ITEMS.p0.h,W.obj('g3').h,...[S.plots[0],W.obj('g3').plot].map(p=>[p.c,p.n,p.l,p.g>.4])]`), [false, 24, 24, ['strawberry', 3, 2, true], ['strawberry', 3, 2, true]]);
  await garden({ c: 'strawberry', g: 1, m: .1, n: 1 }, `S.seed='strawberry';M.addTask({k:'plot',i:0});M.addTask({k:'plot',i:0});`); await done();
  ok('pressing twice before it is picked picks once and pays nothing', await ev(`return [S.bag.strawberry,S.plots[0].n,S.cr]`), [1, 2, 200]);

  // ---- research, words and pictures ----
  ok('a finished project makes its crop available and leaves the chosen seed alone, for potatoes as for strawberries', await ev(`delete S.off.lab;W.relayout();S.up.lab=1;S.seed='lettuce';const go=id=>{S.up[id]=0;S.res={id,t:.1};S.power=20;gm.cut=false;M.sim(.2);M.sim(.2);return [S.up[id],S.seed];};const r=[go('strawberry'),go('potato')];S.seed='strawberry';return [...r,go('potato')]`), [[1, 'lettuce'], [1, 'lettuce'], [1, 'strawberry']]);
  await garden({ c: 'strawberry', g: .4, m: 0, n: 2 }); await menu('p0');
  ok('the menu says how far the next fruit is, and that the plant pauses', await ev(`const t=document.querySelector('#cstat').textContent;return [t.includes('next fruit 40%'),t.includes('Pausedno water'),t.includes('2 so far'),t.includes('Needs help')]`), [true, true, true, false]); await shot('menu-mouse'); await ev('U.hideCtx()');
  { const p = await spot(...await ev(`const r=W.item('p0');return [r.x+r.w/2,r.y+r.h/2]`)); await mouse('mouseMoved', p, { buttons: 0 }); await sleep(40); ok('so does pointing at it', await ev(`return document.querySelector('#tip').textContent`), 'Strawberry, next fruit 40%, paused: no water'); }
  ok('the seed button, handbook and crop page tell the times', await ev(`U.hud();const r=[document.querySelector('[data-seed="strawberry"]').title.includes('4 h 40 min, then every 6 h')];U.panel('help');const q=document.querySelector('#helpq');for(const t of ['strawberry','clear plant','how crops grow']){q.value=t;q.dispatchEvent(new Event('input'));U.hud();r.push(/every 360 s|Clear|bear again/.test(document.querySelector('#helpinfo').textContent));}q.value='';U.panel(null);return r`), [true, true, true, true]);
  ok('leaves, flowers, unripe and ripe fruit look different', await ev(`const Q=await import('/js/plots.js'),H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),f=c.fillRect,all=[];gm.clock=0;for(const g of [.1,.5,.8,1]){Object.assign(S.plots[0],{c:'strawberry',n:1,g,m:1,h:1});const s=new Set();c.fillRect=function(){s.add(c.fillStyle);};try{R.drawPlot(0);}finally{delete c.fillRect;}all.push(['#3f8a45','#ffffff','#d9e39a','#e24a52'].map(k=>s.has(k)));}return all`), [[true, false, false, false], [true, true, false, false], [true, false, true, false], [true, false, false, true]]);
  await guide(false, 'mouse');
  ok('potato and carrot warn about pots, and only strawberries, tomatoes and grapes have new fruit', await ev(`const F=await import('/js/field-guide.js');return D.KEYS.map(k=>{F.guideCmd('open:crop:'+k);const t=document.querySelector('#helppage').textContent;return [k,t.includes('A pot is too shallow'),t.includes('has new fruit every')];})`), [['lettuce', false, false], ['potato', true, false], ['strawberry', false, true], ['herbs', false, false], ['carrot', true, false], ['tomato', false, true], ['grapes', false, true], ['wheat', false, false], ['apple', false, false]]);
  await shot('guide-strawberry'); await ev(`U.panel(null)`);
  const look = [[{ g: .5 }], [{ g: 1 }], [{ g: .1, n: 1 }], [{ g: .5, n: 1 }], [{ g: .8, n: 1 }], [{ g: 1, n: 1 }]].map(([o]) => ({ c: 'strawberry', m: 1, ...o }));
  await farm([[6, 6], [7, 6], [8, 6], [6, 7], [7, 7], [8, 7]], [6, 6, 'W'], look.map((c, i) => plant(10 + i, 'slim', X0 + 8 + i * 26, Y0 + 170, 0, c) + plant(20 + i, 'pot', X0 + 8 + i * 26, Y0 + 194, 0, c) + `delete S.off.p${i};S.pos.p${i}=[${X0 + 8 + i * 26},${Y0 + 144}];Object.assign(S.plots[${i}],${JSON.stringify(c)});`).join('') + `S.up.beds=8;W.applyPos();W.relayout();S.t=100;gm.panned=true;gm.paused=true`);
  await zoom(3.4); await ev(`gm.camX=${X0 + 84}-gm.VW/2;gm.camY=${Y0 + 172}-gm.VH/2`); await sleep(250); await shot('stages-day');
  await ev(`gm.paused=false;S.t=D.DAY+240;S.power=S.core=20`); await sleep(200); await ev(`gm.paused=true`); await shot('stages-night'); await ev(`gm.paused=false`); await zoom(2);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200); await zoom(1.6);
  await clearing(true, 'phone');
  await pressing(true, 'phone');
  await bursting(true, 'phone');
  await behind(true, 'phone');
  await zoom(1); await overSeeds(true, 'phone'); await zoom(1.6);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }); await sleep(200); await zoom(1.6);
  await behind(true, 'phone on its side', true);
  await bursting(true, 'phone on its side');
  await zoom(1); await overSeeds(true, 'phone on its side'); await zoom(1.6);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(200); await zoom(1.6);
  await stroke(true, 'phone');
  await guide(true, 'phone'); await shot('guide-strawberry-phone'); await ev(`U.panel(null)`);
  await garden({ c: 'strawberry', g: .5, m: 0, n: 2 }, 'gm.touchy=true'); await menu('g4', true); await shot('menu-phone');
  ok('phone: the menu of a grown up plant fits', await ev(`return [...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>=44;})`));
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
