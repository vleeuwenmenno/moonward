// Closing the map: the way back from what it shows to the astronaut. The test makes every frame itself, so nothing depends on the speed of the PC.
// node tests/map-close.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js'),A=await import('/js/map.js'),R=await import('/js/render.js'),G=await import('/js/terrain.js');const S=gm.S;${code}})()`, awaitPromise: true, returnByValue: true });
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


// ---------- frames by hand ----------
// the page asks for frames as always, but only tick() gives them. realRaf waits for the browser itself
const HAND = `window.realRaf=window.requestAnimationFrame.bind(window);window.todo=[];window.requestAnimationFrame=f=>window.todo.push(f);window.tick=ms=>{const l=window.todo;window.todo=[];for(const f of l)f(window.gmx.lastF+ms);};`;
const LOOK = `(()=>{const m=A.mapView();return {on:gm.mapOn,shut:document.querySelector('#map').classList.contains('shut'),x:gm.mapOn?m.x:gm.camX+gm.VW/2,y:gm.mapOn?m.y:gm.camY+gm.VH/2,z:gm.mapOn?m.z:document.querySelector('#wrap').getBoundingClientRect().width/gm.VW,px:M.P.x,py:M.P.y-10,out:gm.mapOut,live:gm.mapLive,sky:gm.camY-gm.skyOff,op:document.querySelector('#mapc').style.opacity};})()`;
const tick = (ms = 0, first = '') => ev(`${first};tick(${ms});return ${LOOK}`);
const settle = () => ev(`for(let i=0;i<90&&(gm.mapOn?A.mapView().t>0:!i);i++)tick(16);return ${LOOK}`);
// every frame of closing, 16 ms apart. each: what happens before a frame. The first one takes no time: it has to show what the map showed
const film = (each = '') => ev(`const l=[];tick(0);l.push(${LOOK});for(let i=1;i<90&&gm.mapOn;i++){${each};tick(16);l.push(${LOOK});}return l`);
const off = f => Math.hypot(f.x - f.px, f.y - f.py) * f.z; // on the screen, from the astronaut
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d * Math.max(1, Math.abs(b));
// what holds for every way of closing
function smooth(name, start, l, frames = [17, 19]) {
  const end = l.at(-1), last = l.at(-2), way = Math.abs(Math.log(end.z / start.z)), far = off(start);
  ok(`${name}: starts with what the map showed`, [near(l[0].x, start.x), near(l[0].y, start.y), near(l[0].z, start.z), l[0].on && l[0].shut], [true, true, true, true]);
  ok(`${name}: takes ${frames.join(' to ')} frames`, l.length - 1 >= frames[0] && l.length - 1 <= frames[1] || l.length - 1);
  let zoom = 0, pan = 0, back = 0; const both = [];
  for (let i = 1; i < l.length; i++) {
    const dz = Math.log(l[i].z / l[i - 1].z) * Math.sign(end.z - start.z || 1), dp = off(l[i - 1]) - off(l[i]);
    zoom = Math.max(zoom, dz / (way || 1)); pan = Math.max(pan, dp / (far || 1)); if (dz < -1e-3 || dp < -1) back++;
    if (i < l.length - 1) both.push(dz > 0 && (far < 1 || dp > 0));
  }
  ok(`${name}: no frame jumps, none goes back, and it moves and zooms together`, [zoom < .1, pan < .1, back, both.every(Boolean)], [true, true, 0, true]);
  ok(`${name}: halfway it is really halfway`, (f => [near(Math.log(f.z / start.z) / Math.log(end.z / start.z), .5, .09), far < 1 || near(off(f) / far, .5, .09)])(l[Math.round((l.length - 1) / 2)]), [true, true]);
  ok(`${name}: hardly a step from the last frame to the game`, [Math.abs(Math.log(last.z / end.z)) < .02 * way + .002, off(last) - off(end) < .02 * far + 1], [true, true]);
  ok(`${name}: ends on the astronaut`, [end.on, end.shut, near(end.x, end.px, .001), near(end.y, end.py, .001)], [false, false, true, true]);
}

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Network.enable'); await cdp('Network.setBlockedURLs', { urls: ['*fonts.g*'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: HAND });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const size = (width, height, mobile = false) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await size(1440, 900); await load(); await ev(`window.gmx=gm`); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false;S.map=1001;M.resetActors()`);
  // three rooms and an explored trail to the east, at night
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true;gm.intro=0;S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.rocket='gone';S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0},{id:901,k:'solar',x:640,y:300,w:25,h:16,e:0,dust:0}];S.nid=1000;S.t=D.DAY+140;S.seen={};W.relayout();M.P.in=null;M.P.x=700;M.P.y=420;W.unstick(M.P);gm.oxy=180;for(let i=0;i<14;i++)A.reveal({x:300+i*110,y:420+Math.sin(i)*160});gm.panned=false;gm.camX=R.camT();gm.camY=R.camTY()`);
  await settle();

  const key = async (k, more = {}) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length === 1 ? k : undefined, code: k, ...more }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };
  const game = () => ev(`return [gm.VW,gm.VH,gm.SC,S.zm,gm.mapZ,gm.mapOn,gm.mapLive,gm.panned,gm.mapOut]`), before = await game();
  const open = async () => { await ev(`U.panel('map')`); return settle(); };
  const middle = { x: 720, y: 450 };
  // drag with the mouse, then turn the wheel away from the middle
  const wander = async (dx = -300, dy = 160, turn = 120) => {
    await mouse('mousePressed', middle); for (let i = 1; i <= 4; i++) await mouse('mouseMoved', { x: middle.x + dx * i / 4, y: middle.y + dy * i / 4 });
    await mouse('mouseReleased', { x: middle.x + dx, y: middle.y + dy });
    if (turn) { await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1000, y: 300, deltaX: 0, deltaY: turn }); await sleep(50); }
    return tick(0);
  };

  // ---------- every way to close it ----------
  await open(); let from = await wander(), z = from.z; ok('the map is panned and zoomed', [off(from) > 150, from.z < .39], [true, true]);
  await click('#mapbtn [data-close]'); let l = await film(); smooth('✕', from, l); ok('✕: the game is as it was', await game(), before);
  for (const [name, close] of [['N', () => key('n')], ['Escape', () => key('Escape', { windowsVirtualKeyCode: 27 })], ['the backpack', () => key('e')], ['walking there', async () => { const p = { x: 760, y: 440 }; await mouse('mousePressed', p); await mouse('mouseReleased', p); await ev(`M.P.queue=[];M.P.cur=null;M.P.path=[]`); }]]) {
    ok(`${name}: the map opens with the zoom it had`, near((await open()).z, z)); from = await wander(260, -120, 0);
    await close(); ok(`${name}: the window is closed at once`, await ev(`return U.isOn('map')`), false);
    l = await film(); smooth(name, from, l); ok(`${name}: the game is as it was`, await game(), before); await ev(`U.panel(null)`);
  }

  // ---------- light, sky and static ----------
  await open(); from = await wander(); await key('n'); l = await film(); const lit = l.filter(f => f.on && f.live);
  ok('light and sky come back bit by bit', [lit[0].out === 0, lit.every((f, i) => !i || f.out > lit[i - 1].out), lit.at(-1).out > .98, lit.every(f => near(+f.op, 1 - f.out, .001)), Math.abs(lit.at(-1).sky - l.at(-1).sky) <= 8], [true, true, true, true, true]);
  if (shots) { await open(); await wander(); await key('n'); for (const [i, ms] of [0, 96, 48, 48, 48, 32, 16].entries()) { await tick(ms); await shot(`close-${i}`); } }
  ok('looking at the map and closing it does not change the save', await ev(`gm.paused=true;const a=JSON.stringify(S);gm.paused=false;gm.started=true;const t=M.P.x;U.panel('map');const hold=()=>{const l=todo;todo=[];for(const f of l)f(gm.lastF);};for(let i=0;i<3;i++)hold();A.drawMap(.3);U.panel(null);for(let i=0;i<20;i++)A.drawMap(.05);const p=JSON.parse(a),q=JSON.parse(JSON.stringify(S));for(const k in q)if(JSON.stringify(p[k])!==JSON.stringify(q[k])&&k!=='did')return k;return gm.mapOn`), false);

  // ---------- far away, close by and other zooms ----------
  for (const [name, m, frames] of [['from the other end of the map', { x: 60000, y: -42000, z: .022 }, [17, 25]], ['far away and close by', { x: 9000, y: 5000, z: 3 }, [30, 38]], ['closer than the game', { x: 740, y: 400, z: 7 }, [17, 19]]]) {
    await open(); from = await tick(0, `Object.assign(A.mapView(),{t:0,follow:false},${JSON.stringify(m)})`); await key('n'); smooth(name, from, await film(), frames); ok(`${name}: the game is as it was`, await game(), before);
  }
  await ev(`A.mapView().last=.4`);
  for (const zm of [.65, 1.7]) {
    await ev(`gm.zT=${zm}`); for (let i = 0; i < 4; i++) await ev(`for(let i=0;i<30;i++)tick(16)`); const was = await game();
    await open(); from = await wander(); await key('n'); smooth(`zoom ${zm}`, from, await film()); ok(`zoom ${zm}: that zoom comes back`, [await game(), await ev(`return S.zm`)], [was, zm]);
  }
  await ev(`gm.zT=1;for(let i=0;i<90;i++)tick(16)`);

  // ---------- an astronaut on the move ----------
  await open(); from = await wander(); await key('n'); l = await film(`M.P.x+=1.5;M.P.y+=.5`); smooth('walking', from, l); ok('walking: it ends where they are by then', l.at(-1).px - from.px > 20);
  const lag = await ev(`const a=gm.camX;M.P.x+=40;tick(16);const b=gm.camX-a;for(let i=0;i<120;i++)tick(16);return [b>1&&b<20,Math.abs(gm.camX-R.camT())<.5,gm.panned]`); ok('after that the view follows as always', lag, [true, true, false]);
  await ev(`S.buggy={x:900,y:560,dir:1,e:10,flat:0,items:{},a:0};M.P.in='buggy';M.P.x=900;M.P.y=560;for(let i=0;i<90;i++)tick(16)`);
  await open(); from = await wander(); await key('n'); l = await film(`S.buggy.x+=4;M.P.x+=4`); smooth('driving', from, l);
  await ev(`M.P.in=null;S.buggy=null;M.P.x=700;M.P.y=420;W.unstick(M.P);for(let i=0;i<120;i++)tick(16)`);

  // ---------- changing your mind ----------
  await open(); from = await wander(); await key('n'); await tick(0); const mid = await ev(`for(let i=0;i<14;i++)tick(16);return ${LOOK}`);
  await key('n'); let again = await tick(0); ok('opening again goes on from there', [near(again.x, mid.x), near(again.y, mid.y), near(again.z, mid.z), near(again.out, mid.out), again.shut, mid.out > 0], [true, true, true, true, false, true]);
  const opened = await settle(); ok('and ends where the map was', [near(opened.z, from.z), opened.out, opened.op], [true, 0, '1']);
  await key('n'); await tick(0); await ev(`for(let i=0;i<8;i++)tick(16)`); await key('n'); await tick(0); const half = await ev(`for(let i=0;i<6;i++)tick(16);return ${LOOK}`);
  await key('n'); smooth('closing while it still opens', half, await film()); ok('the map keeps its zoom', near((await open()).z, from.z)); await key('n'); await film();
  ok('the game is as it was', await game(), before);

  // ---------- other gestures ----------
  await open(); await wander(); await key('n'); await tick(16); const quiet = await ev(`return [M.P.queue.length,!!M.P.cur,gm.zT]`);
  await mouse('mousePressed', middle); await mouse('mouseMoved', { x: 500, y: 300 }); await mouse('mouseReleased', { x: 500, y: 300 }); await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1000, y: 300, deltaX: 0, deltaY: -120 }); await sleep(50);
  l = await film(); ok('a press or the wheel on the way back does nothing', [await ev(`return [M.P.queue.length,!!M.P.cur,gm.zT]`), await game()], [quiet, before]);
  await open(); await mouse('mousePressed', middle); await mouse('mouseMoved', { x: 600, y: 400 }); await key('n'); await tick(16); await mouse('mouseMoved', { x: 400, y: 300 }); l = await film(); await mouse('mouseReleased', { x: 400, y: 300 });
  ok('closing during a drag', [l.at(-1).on, await game(), await ev(`return [M.P.queue.length,!!M.P.cur]`)], [false, before, [0, false]]);
  await open(); const a = await tick(0), b = await wander(-200, 0, 0); ok('the next drag moves the map again', near((b.x - a.x) * a.z, 200, .02)); await key('n'); await film();
  await open(); await wander(); await key('n'); await tick(48); await ev(`(await import('/js/pause.js')).pauseOn()`); const p1 = await tick(16), p2 = await tick(16); ok('pausing holds it', [p1.on, near(p1.z, p2.z)], [true, true]);
  await ev(`(await import('/js/pause.js')).pauseOff()`); await film(); ok('and it goes on afterwards', await game(), before);
  await open(); await wander(); await key('n'); await tick(48); ok('placing something takes over the view', await ev(`S.bag.solar=1;I.startPlace('solar');const r=()=>{const q=W.item(gm.arrD.id);return [q.x+q.w/2,q.y+q.h/2];};tick(16);const [x,y]=r();return [!!gm.arr,gm.mapOn,Math.abs(x-gm.camX-gm.VW/2)<1,Math.abs(y-gm.camY-gm.VH/2)<1]`), [true, false, true, true]); await ev(`I.endMove(false);gm.panned=false;S.bag.solar=0;for(let i=0;i<120;i++)tick(16)`);

  // ---------- another screen, and phones ----------
  const wait = () => ev(`await new Promise(r=>realRaf(()=>realRaf(r)));await new Promise(r=>setTimeout(r,60))`);
  await open(); await wander(); await key('n'); await tick(96); await size(900, 700); await wait(); l = await film(); const now = await game();
  ok('another screen size on the way back', [l.at(-1).on, near(l.at(-1).x, l.at(-1).px, .001), await ev(`R.size();return [gm.VW,gm.VH,gm.SC,S.zm,gm.mapZ,gm.mapOn,gm.mapLive,gm.panned,gm.mapOut]`)], [false, true, now]);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); const touch = (type, touchPoints) => cdp('Input.dispatchTouchEvent', { type, touchPoints });
  for (const [w, h] of [[390, 844], [844, 390]]) {
    await size(w, h, true); await wait(); await ev(`for(let i=0;i<60;i++)tick(16)`); const phone = await game();
    await tap('#bmap'); await tick(0); await settle(); const p = { x: w / 2, y: h / 2 };
    await touch('touchStart', [p]); await touch('touchMove', [{ x: p.x - 40, y: p.y + 20 }]); await touch('touchMove', [{ x: p.x - 90, y: p.y + 50 }]); await touch('touchEnd', []);
    await touch('touchStart', [{ x: p.x - 60, y: p.y, id: 1 }, { x: p.x + 60, y: p.y, id: 2 }]); await touch('touchMove', [{ x: p.x - 45, y: p.y, id: 1 }, { x: p.x + 45, y: p.y, id: 2 }]); await touch('touchEnd', []);
    from = await tick(0); ok(`${w} by ${h}: panned and pinched`, [off(from) > 40, from.z < .4], [true, true]);
    await tap('#mapbtn [data-close]'); smooth(`${w} by ${h}`, from, await film()); ok(`${w} by ${h}: the game is as it was`, await game(), phone);
    // two fingers on the map while it closes, and one later
    await tap('#bmap'); await tick(0); await settle(); await touch('touchStart', [{ x: p.x - 60, y: p.y, id: 1 }, { x: p.x + 60, y: p.y, id: 2 }]); await ev(`U.panel(null)`); await tick(16); await touch('touchMove', [{ x: p.x - 90, y: p.y, id: 1 }, { x: p.x + 90, y: p.y, id: 2 }]); await film(); await touch('touchEnd', []);
    ok(`${w} by ${h}: closing during a pinch`, [await game(), await ev(`return [M.P.queue.length,!!M.P.cur]`)], [phone, [0, false]]); await ev(`A.mapView().last=.4`);
  }

  // ---------- less motion, and another farm ----------
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await size(1440, 900); await wait(); await ev(`for(let i=0;i<60;i++)tick(16)`);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(); await wander(); await key('n'); ok('with less motion the map closes at once', [(await film()).length, await game()], [1, before]);
  await open(); await wander(); await key('n'); ok('a setting can ask for motion', (await ev(`gm.still=false`), (await film()).length > 10));
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await open(); await wander(); await key('n'); ok('or for none', (await ev(`gm.still=true`), (await film()).length), 1); await ev(`gm.still=null`);
  // the setting itself, pressed as a player does, and what it does to opening
  const press = () => ev(`document.querySelector('[data-pref="steady"]').click();return gm.S.steady`), first = async () => { await ev(`U.panel('map')`); const f = await tick(16); return [f.on, near(f.z, A_TO), f.x === f.px]; };
  await open(); const A_TO = await ev(`return A.mapView().to`); await key('n'); await film();
  ok('Reduce shake is off: the map opens step by step', (await first())[1], false); await settle(); await key('n'); await film();
  ok('Reduce shake is on: it opens at once, around the astronaut', [await press(), await first()], [1, [true, true, true]]);
  await wander(); await key('n'); ok('and closes at once', [(await film()).length, await game()], [1, before]);
  ok('off again: it moves again', [await press(), (await open(), await wander(), await key('n'), await film()).length > 10], [0, true]);
  await open(); await wander(); await key('n'); await tick(48); ok('leaving for the menu ends it', await ev(`(await import('/js/menu.js')).leaveToMenu();tick(16);return [gm.started,gm.mapOn,document.querySelector('#map').classList.contains('shut')]`), [false, false, false]);
  ok('no errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
