// Hangar and buggy checks in headless Chromium: research, building, driving, stepping out, battery, charging, trunk, saving and calling it back.
// node tests/buggy.mjs [screenshot folder]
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
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false;S.map=1001;M.resetActors()`);
  // an empty 3-room base; the shelter is on the left
  const base = more => ev(`const B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>200&&n.y<600&&n.x>150&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // a base with an airlock, the lander gone; the astronaut stands outside, west of it
  const out = `delete S.off.cot;S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.cr=200;S.up.pad=0;delete S.off.pad;S.rocket='gone';S.rkt=0;S.crate=0;S.hold={};S.pad=0;S.go=0;S.buy=null;S.flying=0;delete S.flight;gm.RK={s:'idle',t:0};delete S.pos.pad;W.applyPos();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';W.relayout();Object.assign(M.P,{x:260,y:400,suit:4});`;
  const padOn = (x, y) => `S.up.pad=1;S.rocket='pad';S.pos.pad=[${x},${y}];W.applyPos();W.relayout();`;
  const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
  const free = `[232,456]`;


  // a hangar on the base network, parts in the backpack
  const start = more => base(out + `S.tech.garage=1;S.air=S.bar=1;S.power=20;S.buggy=null;S.bag={};const P=M.P;P.x=232;P.y=520;W.relayout();obj(950,'garage',300,400);S.wires=[];W.relayout();W.regrid(()=>S.wires.push(['g950','base']));${more || ''}`);
  const Bg = `const Bg=await import('/js/buggy.js'),P=M.P;`;
  const run = (s, stop = 'false') => ev(`${Bg}gm.started=true;let i=0;for(;i<${s}*30&&!(${stop});i++)M.update(1/30);return +(i/30).toFixed(1)`);

  await start();
  ok('the project needs beacons and large batteries, and gates the hangar', await ev(`const a=D.known('garage');delete S.tech.garage;const b=D.known('garage');S.tech.garage=1;return [a,b,D.TECH.garage[3],D.TECH.garage[5]]`), [true, false, ['beacon', 'bat2'], 'Hangar']);
  ok('a hangar stands outside, never in a room', await ev(`const r={k:'garage',w:48,h:16};return [W.fitsOut({...r,x:240,y:540}),W.fitsOut({...r,x:24+56*7,y:80+56*4+8})]`), [true, false]);
  await ev(`${Bg}M.addTask({k:'garage',o:S.objs.find(o=>o.k==='garage'),i:950})`); await run(10, `document.querySelector('#garage').classList.contains('on')`); await ev('U.hud()');
  ok('without parts it cannot be built', await ev(`return [document.querySelector('#garage').classList.contains('on'),document.querySelector('[data-x="bug:build"]').disabled]`), [true, true]);
  await ev(`S.bag={ironbar:9,copperbar:4,wafer:4};U.hud()`); await click('[data-x="bug:build"]');
  ok('building takes the parts and puts the buggy in front', await ev(`${Bg}return [${some('S.bag')},!!S.buggy,Bg.chargerFor(S.buggy)?.id,Math.round(S.buggy.e*10)/10]`), [{ ironbar: 1 }, true, 950, 5]);
  await shot('buggy-hangar');
  // charging
  ok('it charges from the base network', await ev(`const e=S.buggy.e;S.t=D.DAY+240;S.power=20;for(let i=0;i<200;i++)M.sim(.05);return [+(S.buggy.e-e).toFixed(2),+(gm.draws.buggy*60).toFixed(1)]`), [1, 6]);
  ok('without power it does not', await ev(`const e=S.buggy.e;S.t=D.DAY+240;S.power=0;for(let i=0;i<40;i++)M.sim(.05);return +(S.buggy.e-e).toFixed(3)`), 0);
  ok('on its own grid it charges from the battery there, and nothing is made from nothing', await ev(`S.t=D.DAY+240;S.wires=[];S.objs.push({id:951,k:'bat',x:270,y:440,w:16,h:14,e:0,dust:0});W.relayout();W.regrid(()=>S.wires.push(['g950','g951']));const b=W.obj('g951');b.e=.5;S.buggy.e=5;for(let i=0;i<200;i++)M.sim(.05);return [+S.buggy.e.toFixed(3),+b.e.toFixed(3)]`), [5.5, 0]);
  ok('the sun charges it a little anywhere', await ev(`S.t=100;S.buggy.x=3000;S.buggy.e=1;for(let i=0;i<1200;i++)M.sim(.05);return +S.buggy.e.toFixed(2)`), 1.7);

  // driving
  await start(`S.t=60;S.buggy={x:232,y:560,dir:1,e:10,flat:0,items:{}};`);
  await ev(`U.panel(null);M.addTask({k:'bug'})`); await run(8, `P.in==='buggy'`);
  ok('you climb in', await ev(`return M.P.in`), 'buggy');
  const speed = await ev(`${Bg}const x0=P.x,y0=P.y;P.queue=[];P.cur=null;P.path=[];I.act(P.x+1500,P.y+600);let t=0;for(;t<30&&(P.cur||P.queue.length);t+=1/30)M.update(1/30);return {t:+t.toFixed(1),d:Math.hypot(P.x-x0-1500,P.y-y0-600)|0,e:+S.buggy.e.toFixed(2),in:P.in,same:S.buggy.x===P.x&&S.buggy.y===P.y,oxy:gm.oxy===D.airMax()}`);
  ok('it drives over 1600 units in under 15 seconds, stays in the seat and has air', [speed.t < 15, speed.d < 30, speed.e < 9.6 && speed.e > 8, speed.in, speed.same, speed.oxy], [true, true, true, 'buggy', true, true]);
  await shot('buggy-drive');
  ok('it never drives through something solid', await ev(`${Bg}let bad=0,far=0;for(const [x,y] of [[-900,1500],[2600,-700],[300,700]]){P.queue=[];P.cur=null;P.path=[];I.act(x,y);for(let i=0;i<2400&&(P.cur||P.queue.length);i++){M.update(1/30);if(W.solidAt(P.x,P.y))bad++;}if(Math.hypot(P.x-x,P.y-y)>60)far++;}return [bad,far]`), [0, 0]);
  ok('it points where it goes, all around', await ev(`${Bg}const l=[];for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){P.x=900;P.y=900;P.cur=null;P.queue=[];P.path=[[900+x*90,900+y*90]];for(let i=0;i<60&&P.path.length;i++){M.walk(P,.03,120);gm.buggyV=120;Bg.rolling(.03);}const a=Bg.heading(S.buggy);l.push(Math.abs(Math.cos(a)-x)+Math.abs(Math.sin(a)-y)<.2);}P.path=[];return l`), [true, true, true, true]);
  ok('the astronaut turns: right, down, left, up', await ev(`${Bg}const l=[];for(const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]){P.path=[[P.x+x*40,P.y+y*40]];for(let i=0;i<60&&P.path.length;i++)M.walk(P,.03,47);l.push(P.face+P.dir);}P.path=[];return l`), ['side1', 'front1', 'side-1', 'back-1']);
  for (const rate of [1, 4]) {
    await cdp('Emulation.setCPUThrottlingRate', { rate });
    const t = await ev(`${Bg}const R=await import('/js/render.js'),G=await import('/js/terrain.js');P.in='buggy';P.x=2000;P.y=2000;W.unstick(P);S.buggy.e=10;gm.panned=false;gm.camX=R.camT();gm.camY=R.camTY();P.cur=null;P.queue=[];M.addTask({k:'go',x:P.x+3000,y:P.y+1200});const l=[];let rough=0,all=0;for(let i=0;i<240;i++){await new Promise(requestAnimationFrame);const a=performance.now();M.update(1/60);R.draw();l.push(performance.now()-a);if(i>60)for(const c of G.chunks.values())if(c.cx*200<gm.camX+gm.VW&&c.cx*200+200>gm.camX&&c.cy*200<gm.camY+gm.VH&&c.cy*200+200>gm.camY){all++;if(!c.done)rough++;}}l.sort((a,b)=>a-b);P.cur=null;P.queue=[];P.path=[];return {ms:[l[120],l[228],l[239]].map(v=>+v.toFixed(1)),rough:+(rough/all*100).toFixed(1)}`);
    console.log(`     driving, CPU ${rate}x slower: ms a frame [median, 95%, worst], rough ground on screen in %`, JSON.stringify(t));
  }
  await cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  // stepping out by itself
  ok('for ore you step out next to it, and the buggy waits', await ev(`${Bg}const {node}=await import('/js/terrain.js'),n=W.findOre(P.x,P.y,n=>n.k!=='uranium'&&Math.hypot(n.x-P.x,n.y-P.y)>250,8);S.bag={};S.up.printer=1;P.queue=[];P.cur=null;P.path=[];M.addTask({k:'ore',i:n.id});for(let i=0;i<1500&&!(S.bag[n.k]>0);i++)M.update(1/30);return [S.bag[n.k]>0,P.in,Math.hypot(S.buggy.x-n.x,S.buggy.y-n.y)<90]`), [true, null, true]);
  await start(`S.t=60;S.buggy={x:232,y:560,dir:1,e:10,flat:0,items:{}};P.x=232;P.y=560;P.in='buggy';`);
  ok('for a place indoors you get out and walk through the airlock', await ev(`${Bg}I.act(24+56*7+28,80+56*4+30);let inside=0;for(let i=0;i<1800&&(P.cur||P.queue.length);i++){M.update(1/30);if(P.in&&W.indoors(P.x,P.y))inside=1;}return [P.in,W.indoors(P.x,P.y),W.indoors(S.buggy.x,S.buggy.y),inside]`), [null, true, false, 0]);
  // an empty battery
  await start(`S.t=D.DAY+240;S.buggy={x:232,y:560,dir:1,e:.05,flat:0,items:{}};P.x=232;P.y=560;P.in='buggy';`);
  ok('an empty battery means crawling, and no air', await ev(`${Bg}I.act(P.x-900,P.y+300);for(let i=0;i<90;i++)M.update(1/30);const x=P.x,o=gm.oxy;for(let i=0;i<60;i++)M.update(1/30);return [S.buggy.flat,Math.abs(P.x-x)<80&&Math.abs(P.x-x)>20,gm.oxy<o]`), [1, true, true]);
  ok('running out of air leaves the buggy where it is', await ev(`${Bg}const x=P.x;gm.oxy=0;gm.fade=0;for(let i=0;i<400&&P.in==='buggy';i++)M.update(1/30);const r=[P.in==='buggy',!!S.buggy,Math.abs(S.buggy.x-x)<400];document.querySelector('#modal button')?.click();gm.started=true;return r`), [false, true, true]);
  await ev(`S.cr=100;S.buggy.x=5000;S.buggy.y=5000;M.P.in=null;M.P.x=324;M.P.y=426;gm.garageId=950;U.panel(null);U.panel('garage')`); await click('[data-x="bug:tow"]');
  ok('the hangar brings it back for 30 coins', await ev(`${Bg}return [S.cr,Bg.chargerFor(S.buggy)?.id]`), [70, 950]);

  // the trunk
  await ev(`U.panel(null);S.bag={iron:8};M.P.x=S.buggy.x;M.P.y=S.buggy.y;M.P.queue=[];M.P.cur=null;M.P.in='buggy';U.hud()`); await click('[data-x="bug:trunk"]'); await shift(inBox('bag', 'Iron ore').replace('[data-box="bag"]', '#trunk [data-box="bag"]'));
  ok('Shift-click puts a stack in the trunk', await ev(`return [S.buggy.items,${some('S.bag')}]`), [{ iron: 8 }, {}]);
  await shot('buggy-trunk');
  ok('it holds twelve stacks and no numbered drives', await ev(`return [D.fitN('iron','trunk'),D.BOX.trunk.ok('disk@17')]`), [12 * 64 - 8, false]);
  await ev(`U.panel(null)`); await click('[data-x="bug:out"]');
  ok('the button lets you out', await ev(`return M.P.in`), null);

  // saving
  ok('a save keeps the buggy, its trunk and who sits in it', await ev(`M.P.in='buggy';M.P.x=S.buggy.x;M.P.y=S.buggy.y;V.markPlace();const n=V.merge(JSON.parse(JSON.stringify(S))),b=JSON.stringify(n.buggy)===JSON.stringify(S.buggy);gm.S=n;M.resetActors();return [b,M.P.in]`), [true, 'buggy']);
  ok('a damaged buggy in a save is repaired or left out', await ev(`const s=JSON.stringify(gm.S),f=b=>V.merge({...JSON.parse(s),buggy:b}).buggy;return [f({x:null,y:3}),f('x'),f({x:1,y:2,e:'a',items:{iron:3,nope:4,copper:-1}}),V.merge((o=>{delete o.buggy;return o;})(JSON.parse(s))).buggy]`), [null, null, { x: 1, y: 2, dir: 1, e: 0, flat: 0, items: { iron: 3 } }, null]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
