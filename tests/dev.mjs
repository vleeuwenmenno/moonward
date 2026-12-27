// Dev window checks in headless Chromium: pin, item grid, search, dragging onto the ground and into slots, the cheats, mouse and touch.
// node tests/dev.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;

const key = (k, o = {}) => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, ...o });
const type = async t => { for (const c of t) { await key(c, { text: c }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: c }); } await sleep(60); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const tap = async sel => { const p = await at(sel); await touch('touchStart', p); await touch('touchEnd'); await sleep(120); };
const tile = k => `#dev [data-item="${k}"]`, dev = () => ev(`return document.querySelector('#dev').classList.contains('on')`), msg = () => ev(`U.hud();return document.querySelector('#devmsg').textContent`);
const ctx = `getComputedStyle(document.querySelector('#ctx')).display!=='none'&&!!document.querySelector('#ctx [data-mv="1"]')`;
// a point on open ground, on screen, where k fits, and whether the ghost is there
const spot = (k, x0 = .2, x1 = .7, y0 = .55, y1 = .85) => ev(`const r=document.querySelector('#c').getBoundingClientRect(),[w,h]=D.SIZE['${k}']||[8,8],W=await import('/js/world.js');for(let y=r.top+r.height*${y0};y<r.top+r.height*${y1};y+=12)for(let x=r.left+r.width*${x0};x<r.left+r.width*${x1};x+=12){const wx=(x-r.left)/r.width*gm.VW+gm.camX,wy=(y-r.top)/r.height*gm.VH+gm.camY,g={k:'${k}',x:Math.round((wx-w/2)/4)*4,y:Math.round((wy-h/2)/4)*4,w,h};if((D.isRoom('${k}')?W.fitsRoom(g):W.fitsOut(g))&&document.elementFromPoint(x,y)?.id==='c')return{x,y};}return null`);
const under = p => ev(`const r=document.querySelector('#c').getBoundingClientRect(),n=gm.NEW;if(!gm.arr||!n)return 'no ghost';const x=(n.x+n.w/2-gm.camX)/gm.VW*r.width+r.left,y=(n.y+n.h/2-gm.camY)/gm.VH*r.height+r.top,z=r.width/gm.VW;return Math.abs(x-${p.x})<=5*z&&Math.abs(y-${p.y})<=5*z`);
const dragTo = async (k, q, end = true) => { const p = await at(tile(k)); await mouse('mousePressed', p); await mouse('mouseMoved', { x: p.x - 12, y: p.y + 3 }); await mouse('mouseMoved', { x: q.x + 20, y: q.y }); await mouse('mouseMoved', q); if (end) { await mouse('mouseReleased', q); await sleep(60); } };
const amount = n => click(`[data-dev="n:${n}"]`), find = async t => { await ev(`const q=document.querySelector('#devq');q.value='';q.dispatchEvent(new Event('input'))`); await click('#devq'); await type(t); };
const listed = () => ev(`return [...document.querySelectorAll('#devgrid [data-item]')].map(b=>b.dataset.item)`);
const field = more => ev(`U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();const W=await import('/js/world.js');Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:150,y:290});S.lockOff=1;S.rooms=[];S.wall=[];S.belts={};S.bits={};S.hat={};S.wires=[];S.pipes=[];S.salv=[];S.cargo={};S.bag={};S.worn={};S.objs=[{id:900,k:'shelter',x:180,y:200,w:44,h:20,e:0,dust:0}];S.nid=1000;S.gh=1;S.t=60;gm.oxy=90;gm.panned=false;${more || ''};W.relayout();U.hud();`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const start = async slot => { await click('[data-m="view:new"]'); await click(`[data-m="new:${slot}"]`); await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]))`); };
  await load(); await start(1); await field();

  // the grid
  await key('`'); ok('the backtick key opens the window', await dev());
  ok('every item is listed, with a name and an icon of its own', await ev(`const b=[...document.querySelectorAll('#devgrid [data-item]')],i=b.map(q=>q.querySelector('img'));await Promise.all(i.map(q=>q.decode()));return [b.length===D.ALL.length,new Set(b.map(q=>q.dataset.item)).size===D.ALL.length,b.every(q=>q.textContent===D.ITEMN[q.dataset.item]),i.every(q=>q.naturalWidth===8&&q.getBoundingClientRect().width>20)]`), [true, true, true, true]);
  await shot('dev-pc');
  await click('#devq'); await type('iron p'); await sleep(700); await type('l');
  ok('typing keeps the focus and the caret while the screen updates', await ev(`const q=document.querySelector('#devq');return [document.activeElement===q,q.value,q.selectionStart]`), [true, 'iron pl', 7]);
  ok('search by name', await listed(), ['ironbar']);
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', windowsVirtualKeyCode: 37 }); await sleep(500); await type('x'); ok('a caret in the middle stays there', await ev(`return document.querySelector('#devq').value`), 'iron pxl');
  await find('XPRI'); ok('search by key, in any case', await listed(), ['xprinter']);
  await find('solar'); ok('the best match comes first', (await listed())[0], 'solar');
  await find('furnase'); ok('a typing error still finds it', (await listed()).includes('furnace'));
  await find('qqqq'); ok('nothing found says so', await ev(`return document.querySelector('#devgrid').textContent`), 'Nothing found.');
  await find('epnhmb'); ok('game keys do nothing while typing', await ev(`return [['inv','power','map','help'].some(U.isOn),S.ma||0,M.P.queue.length]`), [false, 0, 0]);
  await key('Escape'); ok('Escape empties the search first', await ev(`return [document.querySelector('#devq').value,U.isOn('dev')]`), ['', true]);
  await click('[data-dev="tab:mats"]'); const mats = await listed(); ok('a group shows only its own items', [mats.includes('iron'), mats.includes('glass'), mats.includes('solar'), mats.includes('lettuce')], [true, true, false, false]);
  await click('[data-dev="tab:all"]');

  // a click
  await click(tile('iron')); ok('a click puts one in the backpack', await ev(`return S.bag`), { iron: 1 });
  await amount(8); await click(tile('iron')); ok('with 8 chosen it gives 8', await ev(`return S.bag.iron`), 9);
  await click(tile('iron'), { modifiers: 8 }); ok('shift-click fills up to what fits', [await ev(`return S.bag.iron`), await msg()], [32, '23 × Iron ore in your backpack. Only 23 fit.']);
  await click(tile('glass')); ok('a full backpack says so', [await ev(`return S.bag.glass||0`), await msg()], [0, 'No room in the backpack for Glass.']);
  await find('copper'); await key('Enter'); ok('Enter takes the first result', await msg(), 'No room in the backpack for Copper ingot.'); await find('');

  // the pin
  await amount(1); await key('Escape'); await field(); ok('without the pin another window closes it', await ev(`U.panel('dev');const a=U.isOn('dev');U.panel('inv');return [a,U.isOn('dev')]`), [true, false]);
  await field(); await key('`'); await click('[data-dev="pin"]');
  ok('the pin sits next to the close button', await ev(`const a=document.querySelector('#devpin').getBoundingClientRect(),b=document.querySelector('[data-dev="close"]').getBoundingClientRect();return [Math.abs(a.top-b.top)<1,b.left-a.right>=0&&b.left-a.right<14]`), [true, true]);
  await click('#binv'); ok('pinned: the backpack opens beside it', await ev(`return [U.isOn('dev'),U.isOn('inv')]`), [true, true]);
  await key('Escape'); ok('pinned: Escape closes only the other window', await ev(`return [U.isOn('dev'),U.isOn('inv'),!!gm.paused]`), [true, false, false]);
  await key('Escape'); ok('pinned: then Escape pauses, and it stays', await ev(`return [U.isOn('dev'),!!gm.paused]`), [true, true]); await key('Escape');
  await ev(`const {LAB}=await import('/js/world.js');Object.assign(M.P,{x:LAB.x+10,y:LAB.y+20});U.panel('tech')`); await sleep(300); await click(tile('iron')); ok('usable in front of the research tree', await ev(`return [U.isOn('tech'),S.bag.iron]`), [true, 1]); await shot('dev-tech'); await field();
  { const p = await spot('pole'), a = await ev(`return M.P.x`); await mouse('mousePressed', p); await mouse('mouseReleased', p); await ev(`run(4)`); await sleep(600);
    ok('pinned: a click on the ground walks, and the camera follows', await ev(`return [Math.abs(M.P.x-${a})>5,!gm.panned,Math.abs(gm.camX+gm.VW/2-M.P.x)<12,U.isOn('dev')]`), [true, true, true, true]); }
  { const p = await at('#dev h2'); await mouse('mousePressed', p); await mouse('mouseMoved', { x: p.x - 60, y: p.y - 40 }); await mouse('mouseMoved', { x: p.x - 120, y: p.y - 80 }); await mouse('mouseReleased', { x: p.x - 120, y: p.y - 80 }); await sleep(300); }
  const where = () => ev(`const r=document.querySelector('#dev').getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)]`), moved = await where();
  ok('it moves by its title', moved[0] < 1000);
  await ev(`V.save()`); await load(); await click('[data-m="play:1"]'); await sleep(300); await ev(`document.querySelector('#modal').style.display='none';gm.started=true`);
  ok('after a reload it is open, pinned and in the same place', [await dev(), await ev(`return U.pinned()`), await where()], [true, true, moved]);
  ok('nothing of it is in the farm', await ev(`return JSON.stringify(S).includes('pin":t')||Object.keys(S).some(k=>/dev/i.test(k))`), false);
  await click('[data-dev="close"]'); ok('✕ closes it, pinned or not', await dev(), false); await key('`'); ok('and the key opens it again', await dev()); await key('`'); ok('the key closes it too', await dev(), false); await key('`');
  { const p = await at('#dev h2'); for (let i = 0; i < 2; i++) { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(300); ok('a double click on the title puts it back', (await where())[0] > 1050); }

  // building
  await field(); let to = await spot('solar'); await dragTo('solar', to, false);
  ok('dragging a panel over the ground gives its ghost there', [await under(to), await ev(`return ${ctx}`)], [true, false]);
  await mouse('mouseReleased', to); await sleep(60); ok('on release it has its buttons, the window is still there', [await under(to), await ev(`return ${ctx}`), await dev()], [true, true, true]); await shot('dev-ghost');
  await click('[data-mv="1"]'); await ev(`run(40,()=>S.objs.some(o=>o.k==='solar'))`); ok('and it is built', await ev(`return [S.objs.filter(o=>o.k==='solar').length,S.bag.solar||0,gm.arr,U.isOn('dev')]`), [1, 0, false, true]);
  await field(); to = await spot('solar'); await dragTo('solar', to); await click('[data-mv="0"]'); ok('after ✕ the item is in the backpack', await ev(`return [gm.arr,S.bag.solar]`), [false, 1]);
  await field(`S.bag={iron:32}`); to = await spot('solar'); await dragTo('solar', to); ok('a full backpack does not stop it', await ev(`return !!gm.NEW`)); await click('[data-mv="0"]'); ok('and ✕ leaves nothing too many', await ev(`return [S.bag.iron,S.bag.solar||0]`), [32, 0]);
  await field(); await amount(8); to = await spot('pole', .25, .45); await dragTo('pole', to); await click('[data-mv="1"]'); await click('[data-mv="1"]'); await click('[data-mv="1"]');
  ok('with 8 chosen the next one follows at once', [await ev(`return [gm.NEW.k,gm.arrD.ok,gm.arrD.dev.left]`), await msg()], [['pole', true, 5], '5 to place. ✕ stops.']); await shot('dev-row');
  await click('[data-mv="0"]'); await ev(`run(60,()=>S.objs.filter(o=>o.k==='pole').length>2)`); ok('and all of them are built', await ev(`const p=S.objs.filter(o=>o.k==='pole');return [p.length,new Set(p.map(o=>o.x+','+o.y)).size]`), [3, 3]); await amount(1);
  await field(); to = await spot('room'); await dragTo('room', to); ok('a first room', await ev(`return [gm.NEW.k,gm.arrD.ok]`), ['room', true]); await click('[data-mv="1"]'); await ev(`run(60,()=>S.rooms.length)`); ok('is built', await ev(`return S.rooms.length`), 1);
  const base = more => field(`S.rooms=[[2,3],[3,3]];for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});${more || ''}`);
  const room = (x, y) => ev(`gm.panned=true;gm.camX=24+56*3-gm.VW/2;gm.camY=80+56*3-gm.VH/2;const r=document.querySelector('#c').getBoundingClientRect();return{x:r.left+(24+${x}-gm.camX)/gm.VW*r.width,y:r.top+(80+${y}-gm.camY)/gm.VH*r.height}`);
  await base(`Object.assign(M.P,{x:20,y:330})`); to = await room(56 * 3 + 28, 56 * 3 + 28); await dragTo('furnace', to); ok('a furnace can be set up from outside', await ev(`return [gm.arrD.id,gm.arrD.ok]`), ['furnace', true]);
  await click('[data-mv="1"]'); ok('and stands there', await ev(`return (await import('/js/world.js')).owned('furnace')`)); await dragTo('furnace', to); ok('a second one is refused and not kept', await ev(`return [gm.arr,S.bag.furnace||0]`), [false, 0]);
  await base(`Object.assign(M.P,{x:20,y:330})`); await dragTo('window', await room(56 * 2 + 28, 56 * 3 + 4)); ok('a window goes to the wall', await ev(`return [S.wall.length,gm.arrD.ok]`), [1, true]); await click('[data-mv="0"]');
  await field(); await dragTo('cat', await spot('pole')); ok('the cat starts at once', await ev(`return [S.up.cat,S.bag.cat||0]`), [1, 0]); await ev(`S.up.cat=0`);
  await field(); await amount(8); await dragTo('belt', await spot('pole')); ok('belts come in hand, the window stays', await ev(`return [!!gm.lay,S.bag.belt,U.isOn('dev')]`), [true, 8, true]);
  to = await spot('pole'); await mouse('mousePressed', to); await mouse('mouseMoved', { x: to.x + 60, y: to.y }); await mouse('mouseReleased', { x: to.x + 60, y: to.y }); ok('and can be laid', await ev(`return Object.keys(S.belts).length>1&&U.isOn('dev')`)); await key('Escape'); ok('Escape puts them away, no pause', await ev(`return [gm.lay,!!gm.paused,U.isOn('dev')]`), [null, false, true]);
  await field(); await dragTo('cable', await spot('pole')); ok('cables too', await ev(`return [gm.wire,S.bag.cable,U.isOn('dev')]`), [{ a: null }, 8, true]); await key('Escape');
  await field(); await dragTo('pipe', await spot('pole')); ok('and pipes', await ev(`return gm.wire`), { a: null, pipe: 1 }); await key('Escape');
  to = await spot('pole'); await dragTo('iron', to); ok('something loose lands in a crate on that spot', await ev(`const c=S.salv[0],r=document.querySelector('#c').getBoundingClientRect();return [S.salv.length,c.items,Math.hypot((c.x+7-gm.camX)/gm.VW*r.width+r.left-${to.x},(c.y+5-gm.camY)/gm.VH*r.height+r.top-${to.y})<60,S.bag.iron||0]`), [1, { iron: 8 }, true, 0]);

  // slots
  await field(`U.panel('inv')`); await dragTo('iron', await at('[data-cell="bag,1,1"]')); ok('onto a backpack slot', await ev(`return [S.bag,S.inv.map(s=>[s.k,s.n,s.x,s.y])]`), [{ iron: 8 }, [['iron', 8, 1, 1]]]);
  await dragTo('glass', await at('[data-cell="bag,1,1"]')); ok('a taken slot keeps its stack, the item goes beside it', await ev(`return [S.bag.iron,S.bag.glass,S.inv.find(s=>s.k==='iron').x]`), [8, 8, 1]);
  await dragTo('pack', await at('#inv [data-cell="gear,back,0"]')); ok('gear is put on', await ev(`return [S.worn.pack,D.bagCap()]`), [1, 8]);
  await dragTo('pack2', await at('#inv [data-cell="gear,back,0"]')); ok('and swaps with what was worn', await ev(`return [S.worn.pack2,S.worn.pack||0,S.bag.pack]`), [1, 0, 1]);
  const chest = `S.objs.push({id:901,k:'chest',x:M.P.x+8,y:M.P.y,w:16,h:10,e:0,dust:0,items:{}});(await import('/js/chests.js')).bindChest(S.objs.at(-1));U.panel('chest')`;
  await field(chest); await amount(64); { const q = await at('[data-cell="chest,2,1"]'); await dragTo('iron', q, false); ok('on the way to a chest the slot lights up, the chest stays open', await ev(`return [getComputedStyle(document.querySelector('#drop')).display,U.isOn('chest'),gm.arr]`), ['block', true, false]); await shot('dev-chest'); await mouse('mouseReleased', q); await sleep(60); }
  ok('a full stack in that chest slot', await ev(`return [S.objs.at(-1).items,S.chestGrid901.map(s=>[s.k,s.n,s.x,s.y]),S.bag]`), [{ iron: 64 }, [['iron', 64, 2, 1]], {}]);
  await dragTo('solar', await at('[data-cell="chest,0,0"]')); ok('a buildable goes in too, as many as fit', [await ev(`return S.objs.at(-1).items.solar`), await msg()], [3, '3 × Solar panel added. Only 3 fit.']);
  await dragTo('iron', await at('#chest [data-cell^="bag,0,0"]')); ok('and the backpack takes its limit', await ev(`return S.bag.iron`), 32);
  await base(`S.up.furnace=1;delete S.off.furnace;U.panel(null);gm.st='base';gm.xmId=null;gm.curM='furnace';Object.assign(M.P,{x:W.ITEMS.furnace.x+8,y:W.ITEMS.furnace.y+18});U.panel('machine')`);
  await dragTo('iron', await at('#machine [data-cell="furn,0,0"]')); ok('a machine takes what it can use', await ev(`return S.fin`), { iron: 64 });
  await dragTo('glass', await at('#machine [data-cell="furn,0,0"]')); ok('and refuses the rest', [await ev(`return S.fin`), await msg()], [{ iron: 64 }, 'Glass does not go in there.']);
  await base(`S.up.printer=1;delete S.off.print;S.mat={};U.panel(null);gm.st='base';Object.assign(M.P,{x:W.ITEMS.print.x+8,y:W.ITEMS.print.y+24});U.panel('craft')`);
  await dragTo('wafer', await at('#craft [data-cell="stock,1,0"]')); ok('the printer takes materials', await ev(`return S.mat`), { wafer: 64 });
  await field(); await amount(1); { const p = await at(tile('iron')); await mouse('mousePressed', p); await mouse('mouseMoved', { x: p.x - 90, y: p.y }); await mouse('mouseMoved', p); await mouse('mouseReleased', p); ok('back to where it came from is no drop', await ev(`return [S.bag,S.salv.length,gm.toolD,gm.hand]`), [{}, 0, null, null]); }

  // the cheats
  await click('[data-dev="tab:cheats"]'); await click('#devcr'); await type('1234'); await sleep(500); await click('[data-dev="coins"]'); ok('coins', await ev(`return S.cr`), 1234);
  await base(`S.up.tank=0;delete S.off.wtank;S.power=1;S.tankw={};S.water=0;S.tech={}`); await sleep(50); for (const c of ['power', 'water', 'air', 'unlock']) { if (c === 'air') await ev(`gm.oxy=5`); await click(`[data-dev="${c}"]`); }
  ok('battery, water, suit air, research', await ev(`return [S.power>=D.powerCap()-1,Math.round(S.tankw.wtank),gm.oxy>80,Object.keys(D.TECH).every(t=>S.tech[t])]`), [true, 12, true, true]);
  await click('[data-dev="night"]'); const night = await ev(`return S.t%D.CYCLE>=D.DAY`); await click('[data-dev="day"]'); ok('night and day', [night, await ev(`return S.t%D.CYCLE<D.DAY`)], [true, true]); await shot('dev-cheats');

  // blocked storage
  const blocked = await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})` });
  await load(); await start(2); await field(); await key('`'); await click('[data-dev="pin"]'); await click(tile('iron')); ok('it works where the browser blocks storage', await ev(`return [U.isOn('dev'),U.pinned(),S.bag.iron]`), [true, true, 1]);
  await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: blocked.result.identifier });

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await load(); await start(3); await field();
  await tap('#bset'); await tap('[data-q="more"]'); await tap('#settings summary'); await tap('#devopen'); ok('phone: opens from Settings', await ev(`return [U.isOn('dev'),U.isOn('settings')]`), [true, false]);
  if (!await ev(`return U.pinned()`)) await tap('[data-dev="pin"]');
  await ev(`const D2=await import('/js/ui.js');D2.winHome(document.querySelector('#dev'))`); await sleep(300); await shot('dev-phone');
  ok('phone: everything is big enough to tap and inside the screen', await ev(`return [...document.querySelectorAll('#dev button,#dev input')].filter(b=>b.offsetParent).filter(b=>{const r=b.getBoundingClientRect();return r.height<43.5||r.width<43.5||r.left<0||r.right>innerWidth;}).map(b=>b.outerHTML.slice(0,60))`), []);
  ok('phone: the player is not covered', await ev(`const r=document.querySelector('#c').getBoundingClientRect();return document.elementFromPoint(r.left+(M.P.x-gm.camX)/gm.VW*r.width,r.top+(M.P.y-gm.camY)/gm.VH*r.height)?.id`), 'c');
  await tap(tile('iron')); ok('phone: a tap gives one', await ev(`return S.bag`), { iron: 1 });
  const grid = () => ev(`return document.querySelector('#devgrid').scrollTop`), finger = async (p, l) => { await touch('touchStart', p); for (const q of l) { await touch('touchMove', q); await sleep(16); } };
  await ev(`document.querySelector('#devgrid').scrollTop=0`); let from = await ev(`const r=document.querySelector('#devgrid').getBoundingClientRect();return{x:r.left+100,y:r.bottom-30}`);
  await finger(from, [10, 25, 45, 70, 95, 120].map(d => ({ x: from.x + 2, y: from.y - d }))); const mid = await ev(`return [gm.toolD,gm.hand]`); await touch('touchEnd'); await sleep(300);
  ok('phone: up and down scrolls and picks nothing up', [await grid() > 60, mid, await ev(`return [S.bag,S.salv.length,gm.arr]`)], [true, [null, null], [{ iron: 1 }, 0, false]]);
  // straight down over the ground after a sideways start
  from = await at(tile('solar')); to = await spot('solar', .2, .7, .55, .75); let top = await grid();
  await finger(from, [{ x: from.x + 10, y: from.y + 1 }, { x: from.x + 18, y: from.y + 3 }]); ok('phone: sideways picks it up', await ev(`return [gm.toolD.moved,gm.hand.k,getComputedStyle(document.querySelector('#hand')).display]`), [true, 'solar', 'block']);
  for (const q of [{ x: to.x, y: to.y - 60 }, { x: to.x, y: to.y - 20 }, to]) { await touch('touchMove', q); await sleep(30); }
  ok('phone: the ghost follows the finger', await under(to)); await touch('touchEnd'); await sleep(150);
  ok('phone: buttons on release, only the title of the window stays', [await under(to), await ev(`return [${ctx},U.isOn('dev'),document.querySelector('#dev').getBoundingClientRect().height<130]`)], [true, [true, true, true]]); await shot('dev-phone-ghost');
  await tap('[data-mv="1"]'); await ev(`run(40,()=>S.objs.some(o=>o.k==='solar'))`); ok('phone: built, and the list is back where it was', [await ev(`U.hud();return [S.objs.some(o=>o.k==='solar'),document.querySelector('#devgrid').offsetHeight>100]`), await grid() === top], [[true, true], true]);
  // holding still first, then straight down
  await field(); from = await at(tile('glass')); to = await spot('pole', .4, .7, .6, .8); top = await grid(); await touch('touchStart', from); await sleep(450); ok('phone: holding picks it up', await ev(`return gm.hand?.k`), 'glass');
  for (const y of [30, 80, 160]) { await touch('touchMove', { x: from.x, y: from.y + y }); await sleep(30); } await touch('touchMove', to); await sleep(50); await touch('touchEnd'); await sleep(100);
  ok('phone: and drops it in a crate', [await ev(`return S.salv.map(c=>c.items)`), await grid() === top], [[{ glass: 1 }], true]);
  await field(chest); ok('phone: a chest opens in front, with the window behind it', await ev(`const r=document.querySelector('#chest').getBoundingClientRect();return [U.isOn('dev'),!!document.elementFromPoint(r.left+r.width/2,r.top+12).closest('#chest')]`), [true, true]); await shot('dev-phone-chest');
  await tap('#dev h2'); from = await at(tile('iron')); to = await ev(`const r=document.querySelector('[data-cell="chest,1,1"]').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}`);
  await finger(from, [{ x: from.x + 14, y: from.y }, { x: from.x + 40, y: from.y + 10 }, { x: to.x, y: to.y - 20 }, to]); await sleep(100); await shot('dev-phone-drag'); await touch('touchEnd'); await sleep(100);
  ok('phone: a tap brings it forward, and it lets the drop through to the slot', await ev(`return [S.objs.at(-1).items,S.chestGrid901.map(s=>[s.x,s.y])]`), [{ iron: 1 }, [[1, 1]]]);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }); await sleep(300); await field(); await sleep(200); await shot('dev-phone-wide');
  ok('phone on its side: fits the screen', await ev(`const r=document.querySelector('#dev').getBoundingClientRect(),g=document.querySelector('#devgrid').getBoundingClientRect();return [r.top>=0,r.bottom<=innerHeight,r.right<=innerWidth,g.height>90,[...document.querySelectorAll('#dev button')].every(b=>b.getBoundingClientRect().right<r.right),!!document.elementFromPoint(...(q=>[q.right-3,q.top+20])(document.querySelector('#binv').getBoundingClientRect())).closest('#binv')]`), [true, true, true, true, true, true]);
  // the ice drill of older versions did nothing: only the ice mining rig is left
  ok('there is one item for ice, and searching for a drill finds it', await ev(`const {found}=await import('/js/dev.js');return [D.ALL.includes('drill'),found('ice drill').includes('miner')]`), [false, true]);
  ok('an old ice drill becomes an ice mining rig', await ev(`const d=JSON.parse(JSON.stringify(V.fresh()));d.v=V.VERSION;d.bag={drill:1};d.up.drill=1;d.salv=[{x:0,y:0,items:{drill:2}}];const s=V.merge(d);return [s.bag.miner,s.bag.drill,s.up.drill,s.salv[0].items]`), [2, null, null, { miner: 2 }]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.stack, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
