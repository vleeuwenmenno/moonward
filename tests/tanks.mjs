// Water tank checks in headless Chromium: separate and joined tanks, pipes, moving and picking up. Also laying several cables, pipes and belts in one go.
// node tests/tanks.mjs [screenshot folder]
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
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base; the first tank and an oxygen generator stand in the left room
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  const first = `S.off.wtank=0;delete S.off.wtank;delete S.off.o2gen;Object.assign(W.ITEMS.wtank,{x:372,y:312});Object.assign(W.ITEMS.o2gen,{x:372,y:336});S.pos.wtank=[372,312];S.pos.o2gen=[372,336];S.up.tank=0;S.water=10;S.tankw={};`;
  const lib = `const Q=await import('/js/water.js'),amt=id=>Math.round((S.tankw[id]||0)*100)/100;`;
  const stats = `const st=id=>U.statsOf(id).rows.map(r=>r.join(' '));`;
  const px = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const clickAt = async (x, y) => { await ev(`gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2`); const p = await px(x, y); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(60); };

  // printing and placing
  ok('a second tank can be printed, in batches', await base(first + `W.relayout();return [D.lvl('wtank'),D.single('wtank')]`), [0, false]);
  ok('the printer makes two at once', await base(first + `S.up.printer=1;delete S.off.print;W.ITEMS.print.x=480;W.ITEMS.print.y=312;W.relayout();S.mat={ironbar:6};S.power=20;D.setStation('base');M.craft('wtank',2);const n=S.job?.n;for(let i=0;i<800;i++){S.power=20;M.sim(.05);}return [n,S.out.wtank,S.mat.ironbar||0]`), [2, 2, 0]);
  await base(first + `S.bag={wtank:1,pipe:4};W.relayout();U.panel('build')`);
  await click('[data-place="wtank"]'); ok('the ghost appears inside and fits', await ev(`return [gm.NEW.k,gm.arrD.ok]`), ['wtank', true]);
  await ev(`I.dragItem(431,328)`); await shot('tank-ghost'); await click('[data-mv="1"]'); await ev(`run(20,()=>S.objs.some(o=>o.k==='wtank'))`);
  const id = await ev(`return 'g'+S.objs.find(o=>o.k==='wtank')?.id`);
  ok('a new tank is empty and stands alone', await ev(lib + `return [amt('wtank'),amt('${id}'),Q.supplies().length,S.bag.wtank||0]`), [10, 0, 2, 0]);
  ok('each tank shows its own water', await ev(stats + `return [st('wtank'),st('${id}')]`), [['Water 10/12', 'Joined to No other tank', 'Piped to No machine'], ['Water 0/12', 'Joined to No other tank', 'Piped to No machine']]);
  ok('it is no power grid of its own and no cable target', await ev(`const W=await import('/js/world.js'),o=W.obj('${id}');return [gm.NETS.flat().includes('${id}'),W.nodeAt(o.x+7,o.y+8)]`), [false, 'base']);
  ok('no tank outside or on top of another', await ev(`const W=await import('/js/world.js'),o=W.obj('${id}'),t={k:'wtank',w:14,h:16};return [W.fitsOut({...t,x:300,y:330}),W.fitsOut({...t,x:o.x+4,y:o.y}),W.fitsOut({...t,x:372,y:314})]`), [false, false, false]);

  // pipes, with real clicks on the canvas
  const spot = await ev(`const o=(await import('/js/world.js')).obj('${id}');return [o.x+7,o.y+6]`);
  const pipe = async (a, b) => { await ev(`U.panel(null);U.panel('build');if(!U.isOn('build'))U.panel('build')`); await click('[data-pipe]'); await clickAt(...a); await clickAt(...b); await ev(`run(20,()=>!M.P.cur&&!M.P.queue.length)`); };
  await pipe(spot, [381, 343]); ok('a generator on an empty tank gets nothing', await ev(lib + `return [S.pipes,S.bag.pipe,M.piped('wtank','o2gen'),D.o2Can(),M.airWhy()]`), [[[id, 'o2gen']], 3, true, false, 'Its water tank is empty. Pipe it to a tank that has water.']);
  await pipe(spot, [379, 320]); ok('a pipe between two tanks joins them and levels the water', await ev(lib + `return [S.bag.pipe,Q.supplies().length,Math.abs(amt('wtank')-amt('${id}'))<.02,amt('wtank')>4.8,D.o2Can()]`), [2, 1, true, true, true]);
  ok('both tanks show one supply', await ev(stats + `const a=st('wtank'),b=st('${id}');return [a[0].endsWith('/24'),a.join()===b.join(),a[1],a[2]]`), [true, true, 'Joined to 1 other tank', 'Piped to Oxygen generator']);
  await ev(lib + `gm.wire=null;Q.addWater(Q.supplyOf('wtank'),24);Q.addWater(Q.supplyOf('wtank'),-7);U.panel(null)`); await sleep(200); await shot('tank-two');
  await clickAt(...spot); await ev(`run(20,()=>!M.P.cur&&!M.P.queue.length)`); ok('clicking it is a tap on that tank', await ev(`const t=I.pick(${spot});return [t.k,t.i,M.P.cur]`), ['tank', id, null]);
  await ev(`U.openMenu('${id}')`); await shot('tank-menu'); ok('its menu can move, unpipe and pick up', await ev(`return [...document.querySelectorAll('#ctx button')].map(b=>b.textContent)`), ['Pick up', 'Unpipe', 'Move']); await ev(`U.hideCtx()`);

  // the tool stays in hand
  const px2 = async (x, y) => { await ev(`gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2`); return px(x, y); };
  const idle = () => ev(`run(30,()=>!M.P.cur&&!M.P.queue.length)`);
  const bar = () => ev(`U.hud();return [!!gm.wire,document.querySelector('#laybar').classList.contains('on'),document.querySelector('#laybar').textContent]`);
  await base(first + `obj(60,'bat',300,320);obj(61,'bat',300,350);obj(62,'pole',330,336);obj(63,'pole',330,300);S.bag={cable:3};Object.assign(M.P,{x:350,y:350});W.relayout();U.panel('build')`);
  await click('[data-wire]'); ok('a bar shows how many cables are left', await bar(), [true, true, ' 3 leftDone']);
  await clickAt(308, 326); await clickAt(333, 339); ok('the cable stays in hand for the next link', [await bar(), await ev(`return gm.wire.a`)], [[true, true, ' 2 leftDone'], null]); await shot('cable-in-hand');
  await clickAt(308, 356); await clickAt(333, 339); ok('links can be queued without waiting', await ev(`return [M.P.cur,...M.P.queue].filter(t=>t&&t.k==='wire').length+S.wires.length`), 2);
  await clickAt(333, 339); await clickAt(308, 326); ok('the same link twice uses nothing', await bar(), [true, true, ' 1 leftDone']);
  const at0 = await ev(`return [M.P.x,M.P.y]`); await clickAt(333, 339); await clickAt(330, 380); await idle();
  ok('a click on open ground walks there, cable and start stay', await ev(`return [Math.hypot(M.P.x-330,M.P.y-380)<25,gm.wire&&gm.wire.a,S.wires.length]`), [true, 'g62', 2]);
  await clickAt(333, 303); ok('the last cable puts the tool away', [await bar(), await ev(`return document.querySelector('#laybar').classList.contains('on')`)], [[false, false, ' 1 leftDone'], false]);
  await idle(); ok('all three cables are in place', await ev(`return [S.wires.length,S.bag.cable]`), [3, 0]);
  await ev(`S.bag.cable=2;U.panel('build')`); await click('[data-wire]'); await clickAt(333, 303); await clickAt(333, 303); ok('clicking the start again lets go of it', await ev(`return [!!gm.wire,gm.wire.a]`), [true, null]);
  { const p = await px2(330, 390), c = await ev(`return gm.camX`); await mouse('mousePressed', p); await mouse('mouseMoved', { x: p.x + 60, y: p.y }); await mouse('mouseReleased', { x: p.x + 60, y: p.y }); ok('dragging the ground moves the view', await ev(`return [gm.camX<${c},!!gm.wire]`), [true, true]); }
  await click('[data-lay="done"]'); ok('Done puts it away', (await bar()).slice(0, 2), [false, false]);
  const esc = () => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' });
  await ev(`U.panel('build')`); await click('[data-wire]'); await esc(); ok('Escape puts it away without pausing', await ev(`return [gm.wire,!!gm.paused]`), [null, false]);
  await ev(`S.bag.belt=2;U.panel('build')`); await click('[data-belt]'); await clickAt(300, 385); await clickAt(330, 385); ok('belts stay in hand too', await ev(`return [!!gm.lay,Object.keys(S.belts).length,S.bag.belt]`), [true, 2, 0]); await esc();
  await base(first + `delete S.off.melt;Object.assign(W.ITEMS.melt,{x:420,y:316});S.bag={pipe:2};W.relayout();U.panel('build')`);
  await click('[data-pipe]'); await clickAt(379, 320); await clickAt(381, 343); await clickAt(379, 320); await clickAt(426, 324); await idle();
  ok('two pipes in one go', await ev(`return [S.pipes,S.bag.pipe,gm.wire]`), [[['wtank', 'o2gen'], ['wtank', 'melt']], 0, null]);

  // two tanks: the first keeps the oxygen generator going, g50 stands by the beds
  const two = first + lib + `obj(50,'wtank',480,320);gm.genOn=false;`;
  ok('water never moves between separate tanks', await base(two + `W.relayout();S.tankw={wtank:12,g50:5};S.pipes=[['wtank','o2gen']];W.relayout();for(let i=0;i<1200;i++){S.power=20;M.sim(.05);}return [amt('wtank')<11.9,amt('g50'),gm.genOn]`), [true, 5, true]);
  ok('nothing is lost when tanks are joined and split', await base(two + `S.tankw={wtank:9,g50:2};S.pipes=[['wtank','g50']];W.relayout();const a=[amt('wtank'),amt('g50')];S.bag={};U.use('wtank','unpipe');Q.addWater(['wtank'],-3);W.relayout();return [a,[amt('wtank'),amt('g50')],S.bag.pipe]`), [[5.5, 5.5], [2.5, 5.5], 1]);
  ok('a chain of tanks is one supply, a machine in between conducts', await base(two + `obj(51,'wtank',440,320);obj(52,'wtank',420,340);S.pipes=[['wtank','g50'],['g50','o2gen'],['o2gen','g51']];W.relayout();return [Q.supplyOf('g51').length,Q.supplies().length,Q.capIn(Q.supplyOf('o2gen'))]`), [3, 2, 36]);
  const melt = `delete S.off.melt;Object.assign(W.ITEMS.melt,{x:440,y:316});S.sw.melt=1;S.ice=20;`;
  ok('the melter fills only its own supply', await base(two + melt + `S.tankw={wtank:3,g50:0};S.pipes=[['melt','g50']];W.relayout();for(let i=0;i<2400;i++){S.power=20;M.sim(.05);}return [amt('wtank'),amt('g50'),S.ice]`), [3, 12, 14]);
  ok('the melter fills all joined tanks', await base(two + melt + `S.pipes=[['melt','g50'],['g50','wtank']];W.relayout();for(let i=0;i<2400;i++){S.power=20;M.sim(.05);}return [amt('wtank'),amt('g50'),S.ice]`), [12, 12, 13]);
  ok('a bed takes from the nearest tank that has water', await base(two + `const p=W.PLOT(0);S.tankw={wtank:5,g50:5};W.relayout();const near=(x,y)=>Q.supplyNear(x,y);const a=near(487,328),b=near(379,320);S.tankw.g50=.5;const c=near(487,328);S.tankw={wtank:0,g50:0};return [a,b,c,near(487,328)]`), [['g50'], ['wtank'], ['wtank'], null]);
  ok('drip irrigation empties the last tank to the drop', await base(two + `S.tankw={wtank:0,g50:2};S.up.drip=1;delete S.off.p0;const k=S.plots[0];S.plots[0]={c:'lettuce',g:0,m:0,h:1};W.relayout();let n=0;for(let i=0;i<20&&n<9;i++){S.plots[0].m=0;S.plots[0].g=0;S.power=20;M.sim(.05);if(S.plots[0].m>0)n++;}S.plots[0]=k;S.up.drip=0;S.off.p0=1;return [n,amt('g50')]`), [2, 0]);
  ok('a picked up tank keeps its water for the next one', await base(two + `S.water=0;S.bag={};S.tankw={wtank:4,g50:8};S.pipes=[['wtank','g50']];W.relayout();U.use('g50','take');const a=[amt('wtank'),S.water,S.bag,S.pipes];obj(53,'wtank',480,320);W.relayout();return [...a,amt('g53'),S.water]`), [6, 6, { wtank: 1, pipe: 1 }, [], 6, 0]);
  ok('the first tank can go while others stay', await base(two + `S.water=0;S.bag={};S.tankw={wtank:4,g50:8};S.pipes=[['g50','o2gen'],['wtank','o2gen']];W.relayout();U.use('wtank','decon');return [W.owned('wtank'),M.piped('wtank','o2gen'),amt('g50'),S.water,S.bag,S.pipes]`), [false, true, 6, 6, { pipe: 1, wtank: 1 }, [['g50', 'o2gen']]]);
  ok('without a tank there is no water gauge', await base(first + `W.relayout();U.use('wtank','decon');U.hud();return [S.water,M.airWhy(),!!document.querySelector('[title^="Water in all"]')]`), [10, 'Place a water tank.', false]);
  ok('an upgrade doubles every tank', await base(two + `S.up.tank=2;S.pipes=[['wtank','g50']];W.relayout();const r=Q.capIn(Q.supplyOf('wtank'));S.up.tank=0;return r`), 96);
  ok('saving keeps every tank', await base(two + `S.tankw={wtank:4,g50:8};W.relayout();const m=V.merge(JSON.parse(JSON.stringify(S)));return [m.tankw,m.objs.some(o=>o.k==='wtank')]`), [{ wtank: 4, g50: 8 }, true]);
  ok('a farm that still shared its water gets it divided', await base(two + `S.water=17;const d=JSON.parse(JSON.stringify(S));delete d.tankw;Object.assign(S,V.merge(d));W.relayout();return [S.tankw,S.water]`), [{ wtank: 12, g50: 5 }, 0]);
  ok('8 hours away: no water appears or goes missing', await base(two + `S.tankw={wtank:12,g50:5};S.pipes=[];W.relayout();const t=performance.now();M.catchUp(28800);return [amt('wtank'),amt('g50'),performance.now()-t<4000]`), [12, 5, true]);
  ok('a room with a tank stays', await base(two + `W.relayout();return U.deconWhy('room:8,4')!==''`));
  ok('full backpack: the tank stays', await base(two + `S.pipes=[['g50','o2gen']];W.relayout();S.bag=Object.fromEntries(['iron','copper','quartz','ironbar','copperbar','glass','wafer','ice','qsand','lettuce','titan','cable','alloy','tipow','sci1','sci2'].map(k=>[k,8]));U.use('g50','take');const r=[S.objs.some(o=>o.k==='wtank'),S.pipes.length];S.bag={};return r`), [true, 1]);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(first + `S.bag={wtank:1};W.relayout();U.panel('build')`);
  await tap('[data-place="wtank"]'); await tap('[data-mv="1"]'); await ev(`run(20,()=>S.objs.some(o=>o.k==='wtank'))`);
  ok('phone: a second tank by touch', await ev(`return S.objs.filter(o=>o.k==='wtank').length`), 1); await sleep(150); await shot('phone-tank');
  await base(`obj(60,'bat',400,320);obj(61,'bat',440,320);obj(62,'pole',420,345);S.bag={cable:2};W.relayout();U.panel('build')`);
  const tapAt = async (x, y) => { const p = await px2(x, y); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(80); };
  await tap('[data-wire]'); await tapAt(408, 326); await tapAt(423, 347); await sleep(100); await shot('phone-cable'); ok('phone: cable stays in hand', await bar(), [true, true, ' 1 leftDone']);
  await tapAt(448, 326); await tapAt(423, 347); await idle(); ok('phone: two cables in one go', await ev(`return [S.wires.length,gm.wire]`), [2, null]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
