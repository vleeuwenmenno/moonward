// Shapes of rooms, tubes and floors in headless Chromium: placing, turning, openings, walking, air, airlock, things on walls, removing, saving, phone.
// node tests/rooms.mjs [screenshot folder]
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
  const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const look = (x, y) => ev(`gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;U.hud()`);
  const R = `const R=await import('/js/rooms.js'),F=await import('/js/floors.js'),UI=await import('/js/rooms-ui.js'),P=M.P;`;
  // open ground everywhere around the base, an airlock on the west side of the first room, and these rooms
  const farm = (rooms, more = '') => base(out + `${R}for(let x=-2;x<4;x++)for(let y=-2;y<4;y++)(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>n.dead=true);S.off.cot=1;S.tech.tube=S.tech.shapes=S.tech.floors=1;delete S.floor;S.objs=S.objs.slice(0,1);S.rooms=${JSON.stringify(rooms)};S.air=S.bar=1;W.relayout();Object.assign(P,{x:24+56*6+28,y:80+56*4+28,suit:0});${more}`);
  const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
  const mid = (x, y) => [24 + 56 * x + 28, 80 + 56 * y + 28];
  const go = (x, y, s = 60) => ev(`const P=M.P;P.queue=[];P.cur=null;P.path=[];let bad=0,out=0;M.addTask({k:'go',x:${x},y:${y}});for(let i=0;i<${s}*30&&(P.cur||P.queue.length);i++){M.update(1/30);gm.oxy=90;if(W.solidAt(P.x,P.y))bad++;if(!W.indoors(P.x,P.y))out++;}return [Math.hypot(P.x-${x},P.y-${y})<14,bad,out]`);

  // ---- the ground a shape covers ----
  ok('plain square rooms have exactly the same walls and floor as before', await ev(`${R}let bad=0;for(let n=0;n<60;n++){const l=[[0,0]];for(let i=0;i<9;i++){const [x,y]=l[Math.random()*l.length|0],[a,b]=Object.values(W.DIRS)[Math.random()*4|0];if(!l.some(r=>r[0]===x+a&&r[1]===y+b))l.push([x+a,y+b]);}
    S.rooms=l;S.wall=[];S.lockOff=1;W.remap();const has=(x,y)=>gm.RM.has(W.gxOf(x)+','+W.gyOf(y)),old=(x,y)=>{for(const a of [-8,0,8])for(const b of [-8,0,8])if(!has(x+a,y+b))return false;return true;};
    for(let y=84-560;y<640;y+=8)for(let x=28-560;x<640;x+=8)if(W.inRoom(x,y)!==has(x,y)||W.onFloor(x,y)!==old(x,y))bad++;}return bad`), 0);
  const show = (kind, turn, c) => ev(`${R}const s=R.shapeOf([0,0,'${kind}',${turn}],i=>${JSON.stringify(c)}[i]?[0,0,'cross']:null);let o=[];for(let j=0;j<7;j++)o.push([...s.g.slice(j*7,j*7+7)].map(v=>'.#o'[v]).join(''));return o`);
  ok('a straight tube with a closed end', await show('tube', 0, [1, 0, 0, 0]), ['.......', '#######', '#oooooo', '#oooooo', '#oooooo', '#######', '.......']);
  ok('a round bend is three cells wide all the way', await show('arc', 0, [1, 1, 0, 0]), ['.......', '.....##', '...##oo', '..#oooo', '..#oooo', '.#oooo#', '.#ooo#.']);
  ok('every shape can be walked through from each open end to each other one', await ev(`${R}const bad=[];for(const k in R.KINDS)for(let t=0;t<R.KINDS[k].turns;t++){const s=R.shapeOf([0,0,k,t],()=>[0,0,k==='room'||k==='soft'||k==='green'||k==='half'?'room':'cross']);const g=s.g,seen=new Set([24]),q=[24];if(g[24]!==2)bad.push(k+t+' middle');for(const i of q)for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]]){const x=i%7+a,y=(i/7|0)+b,j=y*7+x;if(x>=0&&y>=0&&x<7&&y<7&&g[j]===2&&!seen.has(j)){seen.add(j);q.push(j);}}
    s.open.forEach((o,i)=>{const e=[2,3,4].map(n=>[n*7+6,42+n,n*7,n][i]);if(o!==e.every(j=>seen.has(j)))bad.push(k+t+' side '+i);});if([...g].filter(v=>v===2).length!==seen.size)bad.push(k+t+' loose floor');}return bad`), []);

  // ---- placing ----
  await farm([[6, 4]], `S.bag={tube:12,room:6};P.x=24+56*6+40;`);
  await look(...mid(7, 4)); await ev(`I.startPlace('tube')`);
  ok('the ghost starts where it fits, turned towards the base', await ev(`return [gm.NEW.k,gm.arrD.ok,gm.NEW.shape,!!document.querySelector('#ctx [data-mv="turn"]'),document.querySelectorAll('#ctx [data-shape]').length]`), ['tube', true, 'tube', true, 5]);
  await ev(`I.dragItem(...${JSON.stringify(mid(7, 4))})`);
  ok('east of the room it lies flat', await ev(`return [gm.NEW.shape,gm.NEW.turn,gm.arrD.ok,document.querySelector('#goal').textContent.includes('R turns it')]`), ['tube', 0, true, true]);
  const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };
  await key('r'); ok('R turns it, and then no open end meets the room', await ev(`return [gm.NEW.turn,gm.arrD.ok,document.querySelector('#goal').textContent.includes('arrow')]`), [1, false, true]);
  await shot('rooms-ghost-bad'); await click('[data-mv="1"]'); ok('it cannot be built like that', await ev(`return [gm.arr,S.rooms.length]`), [true, 1]);
  await click('[data-mv="turn"]'); ok('the button turns it back', await ev(`return [gm.NEW.turn,gm.arrD.ok]`), [0, true]);
  await shot('rooms-ghost'); await click('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>1)`);
  ok('it is built, and one tube is used', await ev(`return [S.rooms,S.bag.tube]`), [[[6, 4], [7, 4, 'tube']], 11]);
  // a bend, chosen with its picture; then the other shapes along a route
  const put = async (item, shape, x, y, turns = 0) => { await ev(`I.startPlace('${item}')`); await look(...mid(x, y)); await ev(`I.dragItem(...${JSON.stringify(mid(x, y))})`); if (await ev(`return gm.NEW.shape!=='${shape}'`)) await click(`[data-shape="${shape}"]`); for (let i = 0; i < turns; i++) await click('[data-mv="turn"]'); const fit = await ev(`return gm.arrD.ok`); if (!fit) { await click('[data-mv="0"]'); return false; } await click('[data-mv="1"]'); await ev(`const n=S.rooms.length;run(30,()=>S.rooms.length>n)`); return ev(`return S.rooms.at(-1)`); };
  ok('a round bend turns itself to the base', (await put('tube', 'arc', 8, 4)).slice(0, 3), [8, 4, 'arc']);
  await ev(`S.rooms.at(-1)[3]=1;W.relayout()`);
  ok('a T piece below it', (await put('tube', 'tee', 8, 5)).slice(0, 3), [8, 5, 'tee']);
  await ev(`S.rooms.at(-1)[3]=3;W.relayout()`);
  ok('a round room beside that', await put('room', 'dome', 9, 5), [9, 5, 'dome']);
  ok('S goes to the next shape', await (async () => { await ev(`I.startPlace('room')`); const a = await ev(`return gm.NEW.shape`); await key('s'); const b = await ev(`return gm.NEW.shape`); await click('[data-mv="0"]'); return [a, b]; })(), ['dome', 'room']);
  ok('beside a closed wall there is no place', await put('room', 'room', 7, 5), false);
  ok('without the project only square rooms can be chosen', await ev(`${R}delete S.tech.shapes;const a=R.shapesFor('room');S.tech.shapes=1;return [a,R.shapesFor('green')]`), [['room'], ['green', 'gdome']]);

  // ---- openings, walls and air ----
  const all = [[6, 4], [7, 4, 'tube'], [8, 4, 'arc', 1], [8, 5, 'tee', 3], [9, 5, 'dome'], [8, 6, 'tube', 1], [8, 7, 'bend', 3], [9, 7, 'cross'], [10, 7, 'half', 1], [9, 8, 'soft'], [11, 7]];
  await farm(all);
  ok('doorways only where two open ends meet', await ev(`${R}const c=k=>gm.SH.get(k).c;return [c('6,4'),c('7,4'),c('8,4'),c('8,5'),c('9,5'),c('8,7'),c('9,7')]`), [[1, 0, 0, 0], [1, 0, 1, 0], [0, 1, 1, 0], [1, 1, 0, 1], [0, 0, 1, 0], [1, 0, 0, 1], [1, 1, 1, 0]]);
  ok('the wall of the round room stays shut beside the doorway', await ev(`const X=24+56*9,Y=80+56*5;return [12,20,28,36,44].map(y=>W.onFloor(X+4,Y+y))`), [false, true, true, true, false]);
  for (const [x, y] of [[8, 5], [9, 5], [8, 7], [9, 8], [10, 7], [11, 7], [6, 4]]) ok(`you walk to ${x},${y} without leaving the base or touching a wall`, await go(...mid(x, y)), [true, 0, 0]);
  ok('there is air in all of it, and none on the ground beside a tube', await ev(`const r=[];for(const [x,y] of S.rooms){M.P.x=24+56*x+28;M.P.y=80+56*y+28;M.P.suit=0;M.P.lock=null;for(let i=0;i<8;i++)M.breathe(.2);r.push(M.P.suit);}M.P.x=24+56*7+28;M.P.y=80+56*4+4;for(let i=0;i<8;i++)M.breathe(.2);return [Math.max(...r),M.P.suit,W.inRoom(M.P.x,M.P.y)]`), [0, 4, false]);
  ok('a tube uses the air, light and power of a room', await ev(`return [Math.round((D.lifeUse()+D.lightUse())*600)/10,S.rooms.length]`), [3.3, 11]);
  ok('the ground beside a tube is free to walk and build on', await ev(`const x=24+56*7+20,y=80+56*4;return [W.solidAt(x,y+4),W.solidAt(x,y+12),W.solidAt(x,y+28),W.fitsOut({k:'pole',x:24+56*7+24,y:80+56*3+44,w:6,h:6})]`), [0, 1, 0, true].map((v, i) => i === 3 ? v : !!v).map((v, i) => i === 3 ? v : v ? 1 : 0));
  ok('the cat only walks on floor', await ev(`${R}let bad=0;for(let i=0;i<400;i++)for(const r of S.rooms)if(!W.onFloor(...R.spotIn(r)))bad++;return bad`), 0);
  ok('a cable reaches for the wall itself, also at a tube', await ev(`return [W.wallPoint(24+56*7+28,80+56*4-20),W.wallPoint(24+56*9+28,80+56*4+52)].map(p=>p.map(Math.round))`).then(r => [r[0], Math.abs(r[1][1] - (80 + 56 * 5 + 2)) < 2]), [[24 + 56 * 7 + 28, 80 + 56 * 4 + 10], true]);

  // ---- things inside and on the walls ----
  ok('chests and machines fit inside the round shapes and tubes, and not through a wall', await ev(`const f=(k,x,y,u,v)=>W.fitsOut({k,x:24+56*x+u,y:80+56*y+v,w:D.SIZE[k][0],h:D.SIZE[k][1]});return [f('chest',9,5,20,20),f('silo',9,5,17,28),f('chest',7,4,16,16),f('chest',9,5,4,4),f('silo',9,5,8,8),f('chest',7,4,16,4),f('xfurnace',8,7,18,20)]`), [true, true, true, false, false, false, true]);
  ok('nothing stands across the wall between two rooms', await ev(`S.rooms=[[6,4],[7,4,'half',0]];W.relayout();const f=(k,x)=>W.fitsOut({k,x,y:80+56*4+34,w:D.SIZE[k][0],h:14});return [f('silo',24+56*7-11),f('chest',24+56*7-26)]`), [false, true]);
  ok('a belt runs through a tube into the next room', await ev(`S.rooms=[[6,4],[7,4,'tube',0],[8,4,'dome',0]];W.relayout();const y=Math.floor((80+56*4+28)/8);let n=0;S.bag={belt:40};for(let x=Math.floor((24+56*6+20)/8);x<Math.floor((24+56*8+36)/8);x++)if(I.beltOK(x+','+y)){S.belts[x+','+y]=0;n++;}W.relayout();return [n,W.reachOK()]`), [16, true]);
  ok('a wall pass goes through the side of a tube, which is one tile thick', await ev(`S.belts={};W.relayout();const at=(u,v)=>W.tileKey(24+56*7+u,80+56*4+v);return [B.pieceDirs('wpass',at(28,12)).sort(),B.pieceOK('wpass',at(28,12)),B.pieceOK('wpass',at(28,4)),B.pieceOK('wpass',at(28,28))]`.replace('return [','const B=await import("/js/belts.js");return [')), [[1, 3], true, false, false]);
  await farm(all);
  const hang = `const o=(x,y,z)=>W.outer([x,y,z]);`;
  ok('walls that can carry something: ends, straight sides and round rooms, not the outside of a round bend', await ev(`${hang}return [o(7,4,'N'),o(7,4,'E'),o(8,4,'N'),o(8,4,'E'),o(9,5,'E'),o(9,7,'N'),o(8,7,'W'),o(9,8,'S')]`), [true, false, false, false, true, true, true, true]);
  ok('a window hangs on the wall of a tube, not beside it', await ev(`return W.wallRect('window',[7,4,'N'])`), { x: 24 + 56 * 7 + 16, y: 80 + 56 * 4 + 8, w: 24, h: 8 });
  ok('it comes back when the tube is joined there', await ev(`S.bag={};S.wall=[{id:5,k:'window',at:[9,7,'N']}];W.relayout();const a=S.wall.length;S.rooms.push([9,6,'tube',1]);W.relayout();const b=[S.wall.length,S.bag.window];S.rooms.pop();S.bag={};W.relayout();return [a,...b]`), [1, 0, 1]);
  for (const [name, l, x, y] of [['the closed end of a tube', [9, 7, 'N'], 9, 7], ['a round room', [9, 5, 'E'], 9, 5], ['the side of a tube', [7, 4, 'N'], 7, 4], ['the round side of a half round room', [9, 8, 'S'], 9, 8]]) {
    ok(`an airlock on ${name}: out and in again`, await (async () => {
      await farm(all, `S.lockOff=1;W.relayout();const fit=W.fitsLock(${JSON.stringify(l)});S.lock=${JSON.stringify(l)};S.lockOff=0;S.power=20;W.relayout();P.x=${mid(x, y)[0]};P.y=${mid(x, y)[1]};window.__fit=fit;`);
      const walk = await ev(`const P=M.P,k=gm.LK,to=[k.ex+k.dx*60,k.ey+k.dy*60],go=(x,y)=>{P.queue=[];P.cur=null;P.path=[];M.addTask({k:'go',x,y});for(let i=0;i<1800&&(P.cur||P.queue.length||P.lock);i++){S.power=20;M.update(1/30);gm.oxy=90;}return Math.hypot(P.x-x,P.y-y)<20;};const a=go(...to),s=P.suit,b=go(${mid(x, y)});return [window.__fit,a,s,b,P.suit]`);
      await look(...mid(x, y)); await shot('rooms-lock-' + l.join('')); return walk;
    })(), [true, true, 4, true, 0]);
  }
  await farm(all); ok('no airlock on the outside of a round bend', await ev(`S.lockOff=1;return [W.fitsLock([8,4,'N']),W.fitsLock([8,4,'E'])]`), [false, false]);

  // ---- picking up ----
  await farm([[6, 4], [7, 4, 'tube', 0], [8, 4, 'dome', 0], [7, 5], [6, 5]]);
  ok('a tube that holds the base together stays', await ev(`return [U.deconWhy('room:7,4'),U.deconWhy('room:8,4')]`), ['That would split the base', '']);
  ok('a neighbour behind a closed wall does not count as joined', await ev(`${R}return [R.joined([[0,0],[1,0]]),R.joined([[0,0],[1,0,'tube',1]]),R.joined([[0,0],[1,0,'tube',0]])]`), [true, false, true]);
  await ev(`U.deconstruct('room:8,4')`); await ev(`window.__got={...S.bag};S.bag={};U.deconstruct('room:7,4');Object.assign(S.bag,window.__got)`); // the first backpack only has room for one room
  ok('you get the room and the tube back', await ev(`return [${some('S.bag')},S.rooms.length,gm.SH.get('6,4').c]`), [{ room: 1, tube: 1 }, 3, [0, 2, 0, 0]]);
  await farm([[6, 4], [7, 4, 'tube', 0]], `obj(700,'chest',24+56*6+40,80+56*4+20);W.relayout();`);
  ok('not while something stands in the doorway', await ev(`return U.deconWhy('room:7,4')`), 'Something next to it needs this room, move that first');

  // ---- floors ----
  await farm([[6, 4], [7, 4, 'green'], [7, 5, 'soft', 0], [8, 4, 'tube', 0]]);
  ok('there are plenty of floors, each with its own pattern', await ev(`${R}const l=Object.keys(F.FLOORS),pic=k=>{let s='';for(let y=0;y<24;y++)for(let x=0;x<24;x++)s+=F.FLOORS[k].at(x,y,false).join();return s;};return [l.length>=12,new Set(l.map(pic)).size===l.length,l.every(k=>F.FLOORS[k].at(-300,-471,false).every(v=>v>=0&&v<256))]`), [true, true, true]);
  await look(...mid(7, 4)); await ev(`U.openMenu('room:7,4')`); await click('[data-floors]'); await click('[data-floor="stars"]');
  ok('a greenhouse with another floor is still a greenhouse, with a green edge', await ev(`return [S.rooms[1],gm.KM.get('7,4'),[...W.baseC.getContext('2d').getImageData(24+56*7+28-gm.BQ.x,80+56*4+6-gm.BQ.y,1,1).data]]`), [[7, 4, 'green', 0, 'stars'], 'green', [82, 126, 84, 255]]);
  await shot('rooms-floor-menu'); await click('[data-floorall]');
  ok('one floor for all rooms, and for the next one', await ev(`${R}return [S.rooms.map(r=>r[4]),R.newRoom({kind:'tube'},1,1)]`), [Array(4).fill('stars'), [1, 1, 'tube', 0, 'stars']]);
  await click('[data-floorok]'); ok('Done closes it', await ev(`return [gm.menuId,document.querySelector('#ctx').style.display]`), [null, 'none']);
  ok('the finer floors wait for research', await ev(`${R}delete S.tech.floors;U.openMenu('room:7,4');UI.floorMenu();const n=document.querySelectorAll('[data-floor]').length;S.tech.floors=1;UI.floorMenu();return [n,document.querySelectorAll('[data-floor]').length]`), [7, 13]);

  // ---- saving ----
  await farm(all, `S.rooms[4].push(0,'moss');`);
  ok('a save keeps shapes, turns and floors', await ev(`const n=V.merge(JSON.parse(JSON.stringify(S)));return JSON.stringify(n.rooms)===JSON.stringify(S.rooms)`));
  ok('older farms load as they were', await ev(`const n=V.merge({...JSON.parse(JSON.stringify(S)),rooms:[[6,4],[7,4,'green'],[8,4,'room'],[8,5,'hangar']]});return n.rooms`), [[6, 4], [7, 4, 'green'], [8, 4, 'room'], [8, 5]]);
  ok('shapes, turns and floors that do not exist are put right', await ev(`const n=V.merge({...JSON.parse(JSON.stringify(S)),rooms:[[6,4],[7,4,'blob',1,'wood'],[8,4,'tube',9],[8,4,'dome'],null,['a',2],[7,3,'tube',7,'lava'],[9,4,'dome',2],[6,5,'constructor',0,'toString']]});return n.rooms`), [[6, 4], [7, 4, 'room', 0, 'wood'], [8, 4, 'tube'], [7, 3, 'tube', 1], [9, 4, 'dome'], [6, 5]]);

  // ---- a build of every shape: day, night and without power ----
  const big = [[5, 6, 'dome', 0, 'hex'], [6, 6, 'tube', 0], [7, 6, 'cross', 0, 'steel'], [7, 7, 'half', 2, 'moss'], [7, 5, 'arc', 0], [8, 5, 'tube', 0], [9, 5, 'dome', 0, 'stars'], [8, 6, 'soft', 0, 'carpet'], [9, 6, 'room', 0, 'oak'], [9, 7, 'soft', 0, 'terrazzo'], [8, 7, 'soft', 0, 'stone'], [10, 6, 'half', 1, 'check'], [6, 7, 'bend', 0, 'grate'], [6, 8, 'half', 3, 'tiles']].map(([x, y, ...r]) => [x, y + 3, ...r]).filter(r => r[2] !== 'half' || r[0] !== 6);
  await farm(big, `S.lock=[5,9,'W'];S.lockOff=0;S.wall=[{id:1,k:'window',at:[9,8,'N']},{id:2,k:'window',at:[6,9,'N']},{id:3,k:'wterm',at:[5,9,'S']},{id:4,k:'wbeacon',at:[10,9,'S']}];S.t=100;obj(701,'locker',24+56*8+20,80+56*9+14);obj(702,'xfurnace',24+56*9+18,80+56*10+20);obj(703,'chest',24+56*5+24,80+56*9+12);W.relayout();P.x=24+56*7+28;P.y=80+56*9+30;`);
  await look(...mid(8, 9)); await sleep(300); await shot('rooms-day');
  await ev(`S.t=D.DAY+240;S.power=20`); await sleep(300); await shot('rooms-night');
  await ev(`S.power=0;gm.lampsOff=true`); await sleep(200); await shot('rooms-dark');
  ok('the ground outside a rounded corner is not painted over', await ev(`const c=W.baseC.getContext('2d'),a=(x,y)=>c.getImageData(x-gm.BQ.x,y-gm.BQ.y,1,1).data[3];return [a(24+56*5+1,80+56*9+1),a(24+56*5+28,80+56*9+28),a(24+56*9+2,80+56*8+2)]`), [0, 255, 0]);

  // ---- phone ----
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await farm([[6, 8], [7, 8, 'tube', 0]], `gm.touchy=true;S.lock=[6,8,'W'];W.relayout();S.t=100;P.x=24+56*7+20;P.y=80+56*8+28;S.bag={tube:3};`); await sleep(300);
  await ev(`I.startPlace('tube');I.dragItem(...${JSON.stringify(mid(8, 8))})`); await look(...mid(8, 8)); await ev(`U.placeCtx('new')`); await tap('[data-shape="tee"]');
  const t0 = await ev(`return gm.NEW.turn`); await tap('[data-mv="turn"]');
  ok('on a phone the shape and the turn are buttons', await ev(`return [gm.NEW.shape,(gm.NEW.turn-${t0}+4)%4]`), ['tee', 1]);
  await sleep(200); await shot('rooms-phone-ghost');
  await ev(`gm.NEW.turn=0;gm.arrD.ok=true;U.hud()`); await tap('[data-mv="1"]'); await ev(`run(20,()=>S.rooms.length>2)`); ok('and it is built', await ev(`return S.rooms.length`), 3);
  await look(...mid(8, 8)); await ev(`U.openMenu('room:6,8')`); await tap('[data-floors]'); await tap('[data-floor="hex"]'); await sleep(200); await shot('rooms-phone-floors');
  ok('the floor menu fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return [r.left>=0,r.right<=innerWidth,S.rooms[0][4]]`), [true, true, 'hex']);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
