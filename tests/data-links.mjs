// The data network: joining devices with data cables, conflicts, power, moving devices, refunds, and repairing a damaged save.
// Run: node tests/data-links.mjs [folder for screenshots]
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

const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// two controllers (1, 5) and two racks (2, 6) with a drive each; the first controller has power. Only 1 and 2 are joined
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js');const dev=(id,k,x,y)=>{const o={id,k,x,y,w:16,h:16,e:0,dust:0};if(k==='drack')o.bays=[null,null,null,null];S.objs.push(o);return o;};
dev(1,'dctrl',376,316);dev(2,'drack',400,316);dev(5,'dctrl',508,316);dev(6,'drack',484,316);S.nid=20;S.drives={1:{tier:'disk1',items:{ironbar:21}},2:{tier:'disk1',items:{wafer:7}}};S.nextDrive=3;S.objs[1].bays[0]=1;S.objs[3].bays[0]=2;S.wires=[['g1','base']];S.dataLinks=[['g1','g2']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));M.P.x=436;M.P.y=340;W.relayout();S.power=20;run(.1);`;
const N = `const N=await import('/js/datanet.js'),W=await import('/js/world.js'),state=id=>N.offWhy(W.obj(id)),c=id=>N.netOf(W.obj(id));`;
const mid = id => ev(`${N}const o=W.obj('${id}'),r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(o.x+o.w/2-gm.camX)/gm.VW*r.width,y:r.top+(o.y+4-gm.camY)/gm.VH*r.height}`);
const press = async id => { const p = await mid(id); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(60); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`${base}S.objs=[];return 1`);

  // joining
  await ev(net + `S.bag={dcable:3};gm.panned=true;gm.camX=436-gm.VW/2;gm.camY=330-gm.VH/2;U.panel('build');U.hud()`);
  ok('a controller with power brings its rack online', await ev(`${N}return [state('g1'),state('g2'),c('g2').used,state('g6'),state('g5')]`), ['', '', 21, 'Disconnected. Add a data cable', 'Connect the controller to base power']);
  await click('#build [data-dwire]'); await press('g2'); await shot('links-hand'); await press('g6');
  ok('the first cable is on its way and the rest stays in hand', await ev(`return [gm.wire?.data,I.linksLeft(),S.dataLinks.length]`), [1, 2, 1]);
  await press('g6'); await press('g2');
  ok('the same link the other way round is refused while it waits', await ev(`return [M.P.queue.length+(M.P.cur?1:0),I.linksLeft()]`), [1, 2]);
  await ev(`run(10,()=>S.dataLinks.length>1);run(.1)`);
  ok('both racks count together', await ev(`${N}return [S.dataLinks,S.bag.dcable,state('g6'),c('g6').used,c('g6').cap,c('g6')===c('g2')]`), [[['g1', 'g2'], ['g2', 'g6']], 2, '', 28, 2048, true]);
  await press('g6'); await press('g6');
  ok('the same device again puts the end down', await ev(`return gm.wire.a`), null);
  await ev(`I.putAway()`);
  ok('a power cable does not fit a rack', await ev(`gm.wire={a:'g5'};S.bag.cable=1;I.act(490,322);return [gm.wire.a,S.wires.length,M.P.queue.length]`), ['g5', 1, 0]);
  await ev(`gm.wire=null`);

  // range: 90 is fine, a little more is not
  ok('90 steps is the most', await ev(net + `const a=W.obj('g2'),b=W.obj('g6');b.y=a.y;b.x=a.x+90;const x=N.linkWhy('g2','g6');b.x+=.01;return [x,N.linkWhy('g2','g6')]`), ['', 'Too far. Add a data device']);

  // power
  const kw = `Math.round(gm.wants.data*6000)/100`;
  ok('the only controller pays for everything', await ev(net + `run(.1);return [${kw},Math.round(gm.draws.data*6000)/100]`), [1.25, 1.25]);
  ok('less power, less used', await ev(`S.power=4;S.objs=S.objs;run(.05);const p=gm.pace;return [p<1,Math.abs(gm.draws.data-gm.wants.data*p)<1e-9]`), [true, true]);
  ok('it comes from the battery once', await ev(net + `S.bar=0;S.air=0;S.power=20;const M2=M;M2.sim(60);return Math.round((20-S.power)*100)/100`), 1.25);
  ok('no power: nothing works, and it comes back by itself', await ev(net + `S.power=0;run(.2);const a=state0();S.power=20;run(.2);return [a,state0()];function state0(){return [N.offWhy(S.objs[1]),N.online(N.netOf(S.objs[1]))]}`), [['No power, items are safe', false], ['', true]]);
  ok('data cables carry no power', await ev(net + `S.wires=[];S.objs.push({id:9,k:'bat',x:560,y:240,w:16,h:14,e:50,dust:0});W.regrid(()=>{S.wires=[['g9','g1']]});run(.1);return [N.offWhy(S.objs[0]),gm.LINK.has('g1'),gm.LINK.has('g2')]`), ['Connect the controller to base power', false, false]);
  ok('a rack is no part of a power network', await ev(net + `return [gm.NETS.flat().filter(i=>i==='g2'||i==='g6'),W.nodeAt(404,322),W.nodeAt(380,322)]`), [[], null, 'g1']);

  // two controllers
  await ev(net + `S.dataLinks.push(['g5','g6']);S.wires.push(['g5','base']);W.relayout();run(.1)`);
  ok('two separate networks both work', await ev(`${N}return [state('g2'),state('g6'),c('g2').used,c('g6').used,${kw}]`), ['', '', 21, 7, 2.5]);
  await ev(`S.bag={dcable:1};gm.wire={a:null,data:1};I.act(404,322);I.act(490,322);run(10,()=>S.dataLinks.length>2);run(.1)`);
  ok('joining them locks both', await ev(`${N}return [state('g1'),state('g2'),state('g6'),${kw},gm.wire]`), ['Two or more controllers. Disconnect one', 'Two or more controllers. Disconnect one', 'Two or more controllers. Disconnect one', 2, null]);
  await ev(`const D2=await import('/js/digital-ui.js');M.P.x=408;M.P.y=340;D2.openDevice(S.objs[1])`); await shot('links-conflict');
  await click('[data-x="dcut:g2:g6"]'); await ev(`run(.1)`);
  ok('taking the bridge away helps', await ev(`${N}return [state('g2'),state('g6'),S.bag.dcable,S.dataLinks.length]`), ['', '', 1, 2]);
  await shot('links-rack');

  // a ring stays whole when one cable goes, a line does not
  ok('a ring survives losing one cable', await ev(net + `S.dataLinks=[['g1','g2'],['g2','g6'],['g1','g6']].filter(w=>1);const o=W.obj('g6');o.x=424;W.relayout();run(.1);const a=N.netOf(o).cap;S.dataLinks.shift();N.relinkData();const b=[N.netOf(o).cap,N.netOf(W.obj('g2')).cap];S.dataLinks.pop();N.relinkData();return [a,b,N.netOf(o).cap,N.netOf(W.obj('g2')).used]`), [2048, [2048, 2048], 1024 * 2, 28]);

  // moving
  await ev(net + `S.dataLinks.push(['g2','g6']);W.relayout();run(.1);I.startMove('g2')`);
  ok('a device that is moved stands alone', await ev(`${N}return [state('g2'),state('g1'),state('g6')]`), ['Moving, data links paused', '', 'Disconnected. Add a data cable']);
  ok('the save keeps its place and cables', await ev(`I.dragItem(396,360);V.save();const d=JSON.parse(gm.slots[1]);return [d.objs[1].x,d.dataLinks]`), [400, [['g1', 'g2'], ['g2', 'g6']]]);
  ok('✕ puts everything back', await ev(`${N}I.endMove(false);run(.1);return [S.dataLinks.length,state('g6'),S.objs[1].x]`), [2, '', 400]);
  await ev(`I.startMove('g6');gm.arrD.ox=gm.arrD.oy=8;I.dragItem(464,344);S.bag={iron:32};U.hud();I.endMove(true)`);
  ok('in reach nothing is lost', await ev(`${N}return [gm.arr,S.dataLinks.length]`), [false, 2]);
  await ev(`I.startMove('g6');gm.arrD.ox=gm.arrD.oy=8;I.dragItem(508,344)`); await shot('links-stretched');
  ok('without room for the cable the ghost stays', await ev(`I.endMove(true);U.hud();return [!!gm.arr,S.dataLinks.length,document.querySelector('#goal').textContent.includes('too short')]`), [true, 2, true]);
  ok('with room it comes loose', await ev(`${N}S.bag={};I.endMove(true);return [gm.arr,S.dataLinks,S.bag.dcable]`), [false, [['g1', 'g2']], 1]);

  // taking away
  ok('a full backpack keeps a controller where it is', await ev(net + `S.bag={iron:16,cable:0,ice:8};U.use('g1','take');return S.objs.length`), 4);
  ok('picking it up returns both kinds of cable', await ev(`S.bag={};U.use('g1','take');${N}return [S.objs.length,S.bag,S.dataLinks,S.wires,state('g2')]`), [3, { dctrl: 1, dcable: 1, cable: 1 }, [], [], 'Disconnected. Add a data cable']);
  ok('unplugging the data cables only', await ev(net + `U.use('g1','dunplug');return [S.bag,S.dataLinks.length,S.wires.length]`), [{ dcable: 1 }, 0, 1]);
  ok('a task for a device that is gone takes no cable', await ev(net + `S.bag={dcable:1};M.addTask({k:'dwire',a:'g2',b:'g6',i:'x'});S.objs=S.objs.filter(o=>o.id!==6);W.relayout();run(5);return [S.bag.dcable,S.dataLinks.length]`), [1, 1]);

  // plugging in from the window
  await ev(net + `S.bag={cable:1};W.regrid(()=>{S.wires=[]});M.P.x=384;M.P.y=340;(await import('/js/digital-ui.js')).openDevice(S.objs[0])`); await shot('links-controller');
  await click('[data-x="dplug"]'); await ev(`run(5,()=>S.wires.length)`);
  ok('Plug in connects the controller to the room', await ev(`run(.1);return [S.wires,S.bag.cable,N0(S.objs[1])];function N0(o){return gm.DG.of.get('g'+o.id).ok}`), [[['g1', 'base']], 0, true]);

  // found in review
  ok('picking up the device a cable starts from does not stop the game', await ev(net + `const Q=await import('/js/render.js');S.bag={dcable:2};S.objs[3].bays[0]=null;delete S.drives[2];gm.wire={a:'g6',data:1};U.use('g6','take');const gone=!W.obj('g6');Q.arrange();const a=gm.wire.a;gm.wire=null;return [gone,a]`), [true, null]);
  ok('a controller on the move takes no power', await ev(net + `const a=N.dataDemand().kw;I.startMove('g1');run(.1);const b=[N.dataDemand().kw,N.online(N.netOf(W.obj('g1')))];I.endMove(false);run(.1);return [a,b,N.dataDemand().kw]`), [1.25, [0, false], 1.25]);
  ok('two controllers show the power they take', await ev(net + `S.wires.push(['g5','base']);S.dataLinks.push(['g2','g5']);W.relayout();S.power=20;run(.1);const Y=await import('/js/digital-ui.js');M.P.x=384;M.P.y=340;Y.openDevice(S.objs[0]);U.hud();const t=document.querySelector('#diginfo').textContent;U.panel(null);return [N.dataDemand().kw,t.includes('1.0 / 1.0 kW')]`), [2, true]);
  ok('another farm does not start with the power of this one', await ev(net + `const a=N.online(N.netOf(W.obj('g1')));gm.S=V.merge(JSON.parse(JSON.stringify(S)));M.resetActors();return [a,gm.DG.comps.some(c=>c.ok)]`), [true, false]);
  // damaged saves
  const bad = await ev(net + `const d=JSON.parse(JSON.stringify(S));d.dataLinks=[['g2','g1'],['g1','g2'],['g2','g77'],['g2','g2'],5,['g2','g6']];d.objs[3].x=700;d.me={x:436,y:340};const m=V.merge(d),m2=V.merge(JSON.parse(JSON.stringify(m)));return [m.dataLinks,m.salv.map(c=>c.items),m.fixes.length,m2.fixes.length]`);
  ok('impossible cables come back in a crate', bad, [[['g1', 'g2']], [{ dcable: 5 }], 1, 0]);
  ok('a farm without the field still opens', await ev(`const d=JSON.parse(JSON.stringify(S));delete d.dataLinks;const m=V.merge(d);return [m.dataLinks,m.fixes.length]`), [[], 0]);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(net + `gm.touchy=true;S.bag={dcable:2};S.dataLinks.push(['g2','g6']);W.relayout();M.P.x=408;M.P.y=340;(await import('/js/digital-ui.js')).openDevice(S.objs[1])`); await sleep(100); await shot('links-phone');
  ok('phone: the buttons are big enough', await ev(`return [...document.querySelectorAll('#digconn .item button')].every(b=>b.getBoundingClientRect().height>=44)`));
  await tap('[data-x="dlink"]');
  ok('phone: Add takes a cable from this device', await ev(`return [gm.wire,U.isOn('digital')]`), [{ a: 'g2', data: 1 }, false]);
  await shot('links-phone-wire');
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
