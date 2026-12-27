// What is left after a large glass dome was lost in a damaged save, in headless Chromium: nobody is locked in, a mature apple tree can be moved into another dome with
// everything it has, and rooms that are cut off can be joined again. Every farm is opened from the menu, by mouse and on a phone.
// node tests/dome-rescue.mjs [screenshot folder]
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
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };

let finger = false; // everything below works with the mouse and with a finger
const press = async (p, held) => {
  if (finger) { await touch('touchStart', p); if (held) await sleep(600); await touch('touchEnd'); }
  else { const o = held ? { button: 'right', buttons: 2 } : {}; await mouse('mousePressed', p, o); await mouse('mouseReleased', p, held ? { button: 'right' } : {}); }
  await sleep(120);
};
const click = async sel => press(await at(sel));
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
const drag = async (from, to) => {
  if (finger) await ev(`gm.S.zm=gm.zT=.8;(await import('/js/render.js')).size()`);
  await look((from[0] + to[0]) / 2, (from[1] + to[1]) / 2); const a = await spot(...from), b = await spot(...to), mid = i => ({ x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 });
  if (finger) { await touch('touchStart', a); for (let i = 1; i < 5; i++) await touch('touchMove', mid(i)); await sleep(150); await touch('touchEnd'); }
  else { await mouse('mousePressed', a); for (let i = 1; i < 5; i++) await mouse('mouseMoved', mid(i)); await mouse('mouseReleased', b); }
  await sleep(120);
};

const X = x => 24 + 56 * x, Y = y => 80 + 56 * y, SQ = '[(gm.S.me.x-24)/56,(gm.S.me.y-80)/56].map(Math.floor)';
const dome = (x, y) => [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b], i) => i ? [a, b, 'bigdome', i] : [a, b, 'bigdome']);
const base = [[6, 4], [7, 4, 'tube']], D8 = dome(8, 4), NEW = dome(6, 5), heart = [X(7), Y(6)]; // the dome D8 is lost; NEW hangs on the first room
const RIPE = { c: 'apple', g: 1, m: .6, n: 2, h: 1 }, treeAt = [X(9) + 8, Y(5) + 8]; // a tree with ripe apples, whole in the south east quarter of D8
const LEFT = 'A large glass dome could not be repaired. What was left of it is now a greenhouse room.', WAITS = 'A tree bed does not stand inside a large glass dome. Its tree waits until you move the bed into one.';
const KEPT = 'The save from before this repair is kept as a backup.', BACK = 'There was no way back to the airlock from where you stood, so you are in the main part of your base again.', CUT = 'Some rooms are cut off from your base. Join them again with new rooms, or use Move to take things out of them.';
const things = k => `gm.S.objs.filter(o=>o.k==='${k}')`;
// writes a farm to slot 1 and opens it with the buttons of the menu. more changes the save d. Gives the lines of the window that comes up
const open = async (rooms, more = '') => {
  await ev(`const {showMenu}=await import('/js/menu.js'),G=await import('/js/guide.js');if(gm.started)V.save();const d=JSON.parse(JSON.stringify(V.fresh()));Object.assign(d,{rocket:'gone',landed:1,stepped:1,blasted:1,gh:1,lockOff:0,lock:[6,4,'W'],air:1,bar:1,cr:200,map:1001,mv:0,sv:0,last:Date.now(),les:Object.fromEntries(G.LES.map(l=>[l[0],1])),me:{x:${X(9) + 44},y:${Y(5) + 12},dir:1,suit:0,oxy:90,fade:0,in:0}});
    Object.assign(d.tech,{beds:1,bigdome:1,apple:1,shapes:1,tube:1});d.up.apple=1;d.seed='apple';d.rooms=${JSON.stringify(rooms)};const thing=(k,x,y,o={})=>{const [w,h]=D.SIZE[k];d.objs.push({id:d.nid++,k,x,y,w,h,e:0,dust:0,...o});},tree=(o={})=>thing('treebed',${treeAt},{plot:{...${JSON.stringify(RIPE)}},...o});${more}
    localStorage.removeItem('moonfarm_backup_1');V.storeSlot(1,JSON.stringify(d));gm.slot=0;window.was=d;showMenu('load')`);
  return play();
};
const play = async () => { await click('[data-m="play:1"]'); return ev(`const m=document.querySelector('#modal');for(let x=0;x<4;x++)for(let y=0;y<4;y++)(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>n.dead=true);W.rebuild();return m.style.display==='none'?[]:[...m.querySelectorAll('p')].map(p=>p.textContent).filter(t=>!/ready to harvest|empty/.test(t))`); };
const again = async () => { await ev(`const {showMenu}=await import('/js/menu.js');V.save();gm.slot=0;document.querySelector('#modal').style.display='none';showMenu('load')`); const said = await play(); await dismiss(); return said; };
const dismiss = async () => { if (await ev(`return document.querySelector('#modal').style.display!=='none'`)) await click('#modal #ok'); };
// indoors, free to move, and with a way to the airlock
const free = () => ev(`W.rebuild();const P=M.P;V.markPlace();return [${SQ}.join(),W.indoors(P.x,P.y),!!W.solidAt(P.x,P.y),W.cutOff(P.x,P.y),W.meOK(),P.suit]`), FREE = ['6,4', true, false, false, true, 0];
const walk = (x, y) => ev(`const P=M.P;M.addTask({k:'go',x:${x},y:${y}});run(40,()=>!P.cur&&!P.queue.length);return Math.hypot(P.x-${x},P.y-${y})<14`);

const rescue = async name => {
  const one = [...base, ...NEW, D8[2]], said = await open(one, `tree();thing('pot',${X(9) + 40},${Y(5) + 4},{plot:{c:'lettuce',g:1,m:.5}});`); await shot(name + '-window');
  ok(`${name}: the window tells what happened`, said, [LEFT, WAITS, KEPT, BACK, CUT]);
  ok(`${name}: it fits on the screen`, await ev(`const r=document.querySelector('#modal .box').getBoundingClientRect(),b=document.querySelector('#modal #ok').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&b.bottom<=innerHeight`));
  await dismiss(); ok(`${name}: the astronaut is back beside the airlock`, await free(), FREE);
  ok(`${name}: no room is made up, and the save from before is kept`, await ev(`return [gm.S.rooms,localStorage.getItem('moonfarm_backup_1')===JSON.stringify(window.was)]`), [[...base, ...NEW, [9, 5, 'green']], true]);
  const all = () => ev(`return gm.S.objs.map(o=>[o.id,o.k,o.x,o.y,o.plot.c,o.plot.g,o.plot.n??0])`), had = await ev(`return window.was.objs.map(o=>[o.id,o.k,o.x,o.y,o.plot.c,o.plot.g,o.plot.n??0])`);
  ok(`${name}: tree, apples and pot are all still there, once`, await all(), had);
  ok(`${name}: opened again nothing changes and nothing is said`, [await again(), await all(), await free()], [[], had, FREE]);
  // out of the greenhouse, into the other dome, from where the astronaut stands
  const from = [treeAt[0] + 12, treeAt[1] + 12]; await look(...from); await press(await spot(...from), true); await sleep(100); await shot(name + '-menu'); await click('#ctx [data-move]'); await ev(`run(60,()=>gm.arr);U.placeCtx(gm.arrD.id)`); // they walk up to it, also on the other side of the glass
  await drag(from, heart); await shot(name + '-ghost'); ok(`${name}: the bed fits in the other dome`, await ev(`const o=W.obj(gm.arrD.id);return [Math.hypot(o.x+12-${heart[0]},o.y+12-${heart[1]})<16,gm.arrD.ok]`), [true, true]); await click('#ctx [data-mv="1"]');
  ok(`${name}: it stands there with the same tree and its apples`, await ev(`const l=${things('treebed')};return [!!gm.arr,l.length,Math.hypot(l[0].x+12-${heart[0]},l[0].y+12-${heart[1]})<16,l[0].plot.c,l[0].plot.g,l[0].plot.n,l[0].plot.x??null]`), [false, 1, true, 'apple', 1, 2, null]);
  ok(`${name}: loaded once more it is at home`, [await again(), await ev(`const l=${things('treebed')};return [l.length,l[0].plot.g,'astray' in l[0],(await import('/js/plots.js')).atHome((await import('/js/plots.js')).spot('g'+l[0].id))]`)], [[], [1, 1, false, true]]);
  const now = await ev(`const o=${things('treebed')}[0];return [o.x+12,o.y+12]`); await look(...now); await press(await spot(...now)); await ev(`run(30,()=>!M.P.cur&&!M.P.queue.length)`); await shot(name + '-picked');
  ok(`${name}: one press picks its three apples, and the tree bears again`, await ev(`const p=${things('treebed')}[0].plot;return [gm.S.bag.apple,p.c,p.n,p.g<.05]`), [3, 'apple', 3, true]);
};

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url });
  for (let i = 0; ; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) break; if (i > 80) throw Error('menu never opened'); }

  // ---- the only way to the base is gone ----
  await rescue('mouse');
  ok('somebody who was in the base stays where they were', [(await open([...base, D8[2]], `d.me.x=${X(6) + 40};d.me.y=${Y(4) + 20};`)).includes(BACK), await ev(`return [M.P.x,M.P.y]`)], [false, [X(6) + 40, Y(4) + 20]]);
  ok('so does somebody whose part of the dome still hangs on the base', [(await open([...base, D8[0]], `d.me.x=${X(8) + 40};d.me.y=${Y(4) + 40};`)), await ev(`return [M.P.x,M.P.y]`)], [[LEFT, KEPT], [X(8) + 40, Y(4) + 40]]);
  ok('a farm that lost the dome in an earlier version is helped too', [await open([...base, [9, 5, 'green']]), await free()], [[BACK], FREE]);
  // a pole on the missing square keeps the dome from coming back; that square is a yard between rooms
  const ring = [[6, 4], [7, 4], D8[0], [9, 4], [10, 4], [10, 5], [10, 6], [9, 6], [8, 6], D8[3]];
  await open(ring, `thing('pole',${X(9) + 8},${Y(5) + 30});d.me.x=${X(9) + 30};d.me.y=${Y(5) + 20};`); ok('somebody who stood on a part that is now a closed yard is brought in', await free(), FREE);
  await open([...base, D8[2]], `d.me.x=${X(8) + 30};d.me.y=${Y(4) + 30};`); ok('and with open ground there they can walk, in their suit', await ev(`return [M.P.x,M.P.y,M.P.suit,W.atLarge(M.P.x,M.P.y)]`), [X(8) + 30, Y(4) + 30, 4, true]);
  await open([...base, D8[2]], `d.off.cot=0;d.pos.cot=[${X(9) + 10},${Y(5) + 34}];`); ok('and nobody wakes up in a bed that is cut off', await ev(`return M.wakeAt()`), 'base');
  await open([[8, 4], [9, 4], [11, 4]], `d.lockOff=1;d.me.x=${X(11) + 28};d.me.y=${Y(4) + 28};`); ok('without an airlock it is the largest part', (await free()).slice(1, 5), [true, false, false, true]);
  // the airlock hung on the part that is gone
  await open([...base, D8[0]], `d.lock=[9,5,'E'];d.me.x=${X(6) + 28};d.me.y=${Y(4) + 28};`); ok('an airlock that lost its wall can be moved to the base, from the inside', await ev(`I.startMove('lock');const c=[6,4,'W'],fits=W.fitsLock(c);gm.arrD.cand=c;gm.arrD.ok=fits;I.endMove(true);W.rebuild();return [fits,gm.S.lock,W.meOK()]`), [true, [6, 4, 'W'], true]);

  // ---- a tree or bed that was left on a missing square ----
  await open([...base, ...NEW, D8[0]], `tree();d.me.x=${X(6) + 28};d.me.y=${Y(4) + 28};`);
  ok('a tree on a square that is gone waits outside, ripe', await ev(`const o=${things('treebed')}[0];for(let i=0;i<400;i++){gm.S.air=1;gm.S.power=20;M.sim(.25);}return [W.inRoom(o.x+12,o.y+12),o.plot.c,o.plot.g,o.plot.n]`), [false, 'apple', 1, 2]);
  await ev(`const o=${things('treebed')}[0];I.startMove('g'+o.id)`); await dismiss(); await drag([treeAt[0] + 12, treeAt[1] + 12], heart); await click('#ctx [data-mv="1"]');
  ok('and comes in with its apples', await ev(`const l=${things('treebed')};return [l.length,l[0].x+12,l[0].y+12,l[0].plot.g,l[0].plot.n]`), [1, ...heart, 1, 2]);
  await open([...base, D8[0]], `tree({plot:{c:null,g:0,m:0}});d.me.x=${X(6) + 28};d.me.y=${Y(4) + 28};`); ok('nothing is planted in an empty tree bed out there, and nothing is paid', await ev(`const o=${things('treebed')}[0];return [M.plantAt('g'+o.id,'apple'),o.plot.c,gm.S.cr]`), [false, null, 200]);
  ok('with two parts that agree the dome comes back around a tree on the missing square', [await open([...base, D8[0], D8[1]], `tree();`), await ev(`const o=${things('treebed')}[0];return [gm.S.rooms.length,o.plot.g,'astray' in o]`)], [['A large glass dome missed a part and is whole again.', KEPT], [6, 1, false]]);
  ok('also when the size of its bed is damaged', [(await open([...base, D8[0], D8[1]], `tree({w:7,h:90});`)).length, await ev(`const o=${things('treebed')}[0];return [gm.S.rooms.length,o.w,o.h,o.plot.g]`)], [2, [6, 24, 24, 1]]);

  // ---- rooms that are cut off do not stop everything else ----
  await open([...base, D8[2]], `tree();thing('chest',${X(6) + 24},${Y(4) + 40},{items:{}});`);
  const room = (k, x, y) => `{k:'${k}',shape:'${k}',kind:'${k}',turn:0,x:${X(x)},y:${Y(y)},w:56,h:56}`, put = (k, x, y) => ev(`const R=await import('/js/rooms.js'),r=${room(k, x, y)},fits=W.fitsRoom(r);if(fits){gm.S.rooms.push(...R.newRooms(r,${x},${y}));W.relayout();}return fits`);
  ok('things in the base can be moved, but not into the part that is cut off', await ev(`const c=${things('chest')}[0],id='g'+c.id,fit=(x,y)=>W.fitsOut({...c,x,y},id);return [fit(${X(6) + 30},${Y(4) + 8}),fit(${X(9) + 40},${Y(5) + 8}),W.fitsLock([9,5,'E']),W.fitsLock([6,4,'N'])]`), [true, false, false, true]);
  ok('the rooms in between can be built one by one, and then it is one base', [await put('room', 8, 4), await ev(`return !!gm.CUT`), await put('room', 8, 5), await ev(`return !!gm.CUT`)], [true, true, true, false]);
  await dismiss(); ok('and you can walk to the tree', await walk(X(9) + 44, Y(5) + 12));
  await open([...base, [9, 6, 'green'], D8[3]], `d.me.x=${X(6) + 28};d.me.y=${Y(4) + 28};`);
  ok('empty rooms that are cut off can be picked up one at a time', await ev(`const l=['room:9,6','room:8,5','room:7,4'].map(U.deconWhy);U.deconstruct('room:9,6');delete gm.S.bag.green;U.deconstruct('room:8,5');return [l,gm.S.rooms,gm.S.bag.green,!!gm.CUT]`), [['', '', ''], [[6, 4], [7, 4, 'tube']], 1, false]);
  ok('a sound base still cannot be split', [await open([...base, [8, 4]], `d.me.x=${X(6) + 28};d.me.y=${Y(4) + 28};`), await ev(`return U.deconWhy('room:7,4')`)], [[], 'That would split the base']);
  // a turned bed across the corridor, with somebody behind it: that farm is sound
  ok('somebody locked in by a bed in a sound farm stays there', [await open([...base, [8, 4]], `d.off.p0=0;d.pos.p0=[${X(7) + 20},${Y(4) + 16},1];d.me.x=${X(8) + 28};d.me.y=${Y(4) + 28};`), await ev(`W.rebuild();return [W.meOK(),M.P.x,M.P.y]`)], [[], [false, X(8) + 28, Y(4) + 28]]);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200); finger = true;
  await rescue('phone');
  for (const [w, h] of [[320, 568], [844, 390]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await sleep(200);
    await open([...base, ...NEW, D8[2]], `tree();`); await shot(`window-${w}`);
    ok(`${w} by ${h}: the window stays on the screen and its button can be reached`, await ev(`const r=document.querySelector('#modal .box').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`)); await click('#modal #ok'); ok('and it closes', await ev(`return document.querySelector('#modal').style.display`), 'none');
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.stack, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
