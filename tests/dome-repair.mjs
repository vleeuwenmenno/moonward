// Repairing large glass domes in damaged saves, in headless Chromium: when a missing part may come back, what stands outside and inside, and random farms loaded twice.
// node tests/dome-repair.mjs [number of random farms] [seed]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), COUNT = +process.argv[2] || 600, SEED = +process.argv[3] || 189;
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js'),R=await import('/js/rooms.js'),B=await import('/js/belts.js');${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };

const dome = (x, y, floor) => [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b], i) => floor ? [a, b, 'bigdome', i, floor] : i ? [a, b, 'bigdome', i] : [a, b, 'bigdome']);
const blank = l => l.map(([x, y]) => [x, y, 'bigdome', 9]), X = x => 24 + 56 * x, Y = y => 80 + 56 * y, tile = (x, y, i, j) => `${3 + x * 7 + i},${10 + y * 7 + j}`;
const base = [[6, 4], [7, 4, 'tube']], D8 = dome(8, 4), all = [...base, ...D8];
const HEALED = 'A large glass dome missed a part and is whole again.', left = k => `A large glass dome could not be repaired. What was left of it is now ${k === 1 ? 'a greenhouse room' : k + ' greenhouse rooms'}.`;
// a farm with these rooms, loaded twice. more changes the save d before it is loaded
const load = (rooms, more = '') => ev(`const d=JSON.parse(JSON.stringify(V.fresh()));Object.assign(d,{rocket:'gone',lockOff:0,lock:[6,4,'W'],air:1,bar:1,map:1001,me:{x:${X(6) + 28},y:${Y(4) + 28},dir:1,suit:0,oxy:90,fade:0,in:0}});d.rooms=${JSON.stringify(rooms)};
  const thing=(k,x,y,o={})=>{const [w,h]=D.SIZE[k];d.objs.push({id:d.nid++,k,x,y,w,h,e:0,dust:0,...o});},belt=(k,q=0)=>d.belts[k]=q,pass=(k,q=0)=>{d.belts[k]=q;d.hat[k]={t:'wpass',c:0};};${more}
  const rest=s=>{const {rooms,...o}=s;return JSON.stringify(o);},t=rest(V.merge({...JSON.parse(JSON.stringify(d)),rooms:[]})),a=V.merge(JSON.parse(JSON.stringify(d))),b=V.merge(JSON.parse(JSON.stringify(a)));
  if(JSON.stringify(a)!==JSON.stringify(b)||b.fixes.length)throw Error('a second load changes something');if(rest(a)!==t)throw Error('something besides the rooms changed');return [a.rooms,a.fixes];`);
const check = async (name, rooms, want, notes, more) => ok(name, await load(rooms, more), [want, notes]);
const greens = (l, as = {}) => l.map(([x, y, , t, f], i) => as[i] ? [x, y, ...as[i]] : f ? [x, y, 'green', 0, f] : [x, y, 'green']);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Page.navigate', { url });
  for (let i = 0; ; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) break; if (i > 80) throw Error('menu never opened'); }
  await ev(`document.querySelector('[data-m="view:new"]').click();document.querySelector('[data-m="new:1"]').click()`);

  // ---- how much has to be there ----
  await check('one quarter with an unreadable turn adds nothing', [...base, [8, 5, 'bigdome', 9]], [...base, [8, 5, 'green']], [left(1)]);
  for (const t of [-1, 4, 1.5, '1', null, [], true]) await check(`nor with ${JSON.stringify(t)} for a turn`, [...base, [8, 5, 'bigdome', t]], [...base, [8, 5, 'green']], [left(1)]);
  for (let t = 0; t < 4; t++) await check(`one quarter with turn ${t} is not enough either`, [...base, D8[t]], [...base, ...greens([D8[t]])], [left(1)]);
  for (let t = 0; t < 4; t++) for (let u = t + 1; u < 4; u++) await check(`parts ${t + 1} and ${u + 1} name the same dome`, [...base, D8[t], D8[u]], [...base, D8[t], D8[u], ...D8.filter((_, i) => i !== t && i !== u)], [HEALED]);
  await check('two readable quarters and an unreadable one bring back the last', [...base, D8[0], D8[1], [9, 5, 'bigdome', 9]], all, [HEALED]);
  await check('one readable quarter and two unreadable ones do not', [...base, D8[0], ...blank(D8.slice(1, 3))], [...base, ...greens(D8.slice(0, 3))], [left(3)]);
  await check('three unreadable quarters neither', [...base, ...blank(D8.slice(0, 3))], [...base, ...greens(D8.slice(0, 3))], [left(3)]);
  await check('two quarters that name different domes neither', [...base, D8[0], [9, 4, 'bigdome', 2]], [...base, ...greens(D8.slice(0, 2))], [left(2)]);
  await check('four unreadable quarters are one dome', [...base, ...blank(D8)], all, []);
  await check('four quarters that all lost their turn from the save too', [...base, ...D8.map(r => r.slice(0, 3))], all, []);

  { const F = dome(9e14, 9e14).slice(0, 2); await check('nothing is added beyond the end of the world', [...base, ...F], [...base, ...greens(F)], [left(2)]); }

  // ---- several domes ----
  const D10 = dome(10, 4);
  await check('two domes side by side without any turn', [...base, ...blank(D8), ...blank(D10)], [...all, ...D10], []);
  await check('a row of three squares by two could be cut in two ways, so it is not a dome', [...base, ...blank([...D8, [10, 4], [10, 5]])], [...base, ...greens([...D8, [10, 4], [10, 5]])], [left(6)]);
  await check('two halves with one readable end each, neither', [...base, D8[0], D8[3], [9, 4, 'bigdome', 9], [9, 5, 'bigdome', 9], [10, 4, 'bigdome', 1], [10, 5, 'bigdome', 2]], [...base, ...greens([D8[0], D8[3], [9, 4], [9, 5], [10, 4], [10, 5]])], [left(6)]);
  await check('two domes that both want the same missing squares get neither', [...base, D8[0], D8[3], [10, 4, 'bigdome', 1], [10, 5, 'bigdome', 2]], [...base, ...greens([D8[0], D8[3], [10, 4], [10, 5]])], [left(4)]);
  await check('a whole dome beside a broken one stays as it is', [...base, ...D8, D10[0], D10[2]], [...all, D10[0], D10[2], D10[1], D10[3]], [HEALED]);
  await check('and beside a single quarter', [...base, ...D8, D10[1]], [...all, ...greens([D10[1]])], [left(1)]);

  // ---- what stands outside is never covered. Part 3, at 9, 5, is missing; its corner outside the glass is cell 6, 6 ----
  const three = [...base, D8[0], D8[1], D8[3]], lone = greens([D8[0], D8[1], D8[3]]), no = [[...base, ...lone], [left(3)]], yes = [[...base, D8[0], D8[1], D8[3], D8[2]], [HEALED]], x = X(9), y = Y(5);
  const spot = async (name, more, want) => check(name, three, ...want, more);
  await spot('nothing there: it comes back', '', yes);
  for (const k of ['pole', 'solar', 'bat', 'rtg', 'miner', 'orerig', 'garage', 'shelter']) await spot(`not over ${k}`, `thing('${k}',${x + 8},${y + 8});`, no);
  await spot('a pole that only touches the wall counts too', `thing('pole',${x + 48},${y + 20});`, no);
  await spot('a pole in the corner outside the glass is not in the way', `thing('pole',${x + 49},${y + 49});`, yes);
  await spot('not over a crate', `d.salv=[{id:d.nid++,x:${x + 20},y:${y + 20},w:14,h:10,items:{iron:3}}];`, no);
  await spot('a crate that stands on the floor of the next part is inside', `d.salv=[{id:d.nid++,x:${x - 6},y:${y + 20},w:14,h:10,items:{iron:3}}];`, yes);
  await spot('not over the buggy', `d.buggy={x:${x + 28},y:${y + 28},dir:1,e:5,flat:0,items:{iron:2}};`, no);
  await spot('not over someone in a suit', `d.me={x:${x + 20},y:${y + 20},dir:1,suit:4,oxy:50,fade:0,in:0};`, no);
  await spot('someone without a suit was inside', `d.me={x:${x + 20},y:${y + 20},dir:1,suit:0,oxy:90,fade:0,in:0};`, yes);
  await spot('not over a belt', `for(let i=2;i<5;i++)belt('${tile(9, 5, 0, 3).split(',')[0]}'*1+i+',${tile(9, 5, 0, 3).split(',')[1]}');`, no);
  await spot('not over a belt that runs in from outside', `for(let i=0;i<9;i++)belt(${3 + 63 + 1}+i+',${10 + 35 + 3}',2);`, no);
  await spot('a belt that comes from the next part is inside', `for(let i=-3;i<4;i++)belt(${3 + 63}+i+',${10 + 35 + 2}');`, yes);
  await spot('and one that ends at a wall pass in the glass', `belt('${tile(9, 5, 4, 2)}');belt('${tile(9, 5, 5, 2)}');pass('${tile(9, 5, 6, 2)}');belt('${tile(10, 5, 0, 2)}');`, yes);
  await spot('a belt in the corner outside the glass is not in the way', `belt('${tile(9, 5, 6, 6)}');`, yes);
  await spot('not in front of the airlock', `d.lock=[8,5,'E'];`, no);
  await spot('nor in front of a window', `d.wall=[{id:d.nid++,k:'window',at:[9,4,'S']}];`, no);
  await spot('a wall pass out of the next part led outside', `pass('${tile(8, 5, 6, 2)}');`, no);
  await spot('not over the landing pad', `d.up.pad=1;d.pos.pad=[${x + 8},${y + 8}];`, no);
  for (const k of ['chest', 'pot', 'slim', 'glight', 'wtank', 'xfurnace', 'drack', 'xcompost', 'picker', 'sower', 'watertray']) await spot(`${k} on its floor belongs inside`, `thing('${k}',${x + 8},${y + 8},'${k}'==='drack'?{bays:[null,null,null,null]}:'${k}'==='watertray'?{plot:{c:'lettuce',g:.5,m:1}}:${JSON.stringify({ plot: { c: null, g: 0, m: 0 } })}['${k}'==='pot'||'${k}'==='slim'?'x':'plot']||('${k}'==='pot'||'${k}'==='slim'?{plot:{c:null,g:0,m:0}}:{}));`, yes);
  await spot('so does a garden bed', `d.off.p0=0;d.pos.p0=[${x + 4},${y + 4}];`, yes);
  await spot('but not one that would end up in the glass', `d.off.p0=0;d.pos.p0=[${x + 30},${y + 36}];`, no);

  // ---- nobody is closed off ----
  const shoe = [[6, 4], [7, 3], [6, 3], [8, 3], [9, 3], [7, 5], [6, 5], [8, 5]], yard = [X(7) + 28, Y(4) + 28], D9 = dome(9, 4), gap = [D9[2], D9[3]], out = `d.me={x:${yard[0]},y:${yard[1]},dir:1,suit:4,oxy:50,fade:0,in:0};`;
  // with parts 3 and 4 left there is a way out to the east, which the whole dome would close
  await check('an empty yard may be closed again', [...shoe, ...gap], [...shoe, ...gap, D9[0], D9[1]], [HEALED]);
  await check('someone in the yard is not shut in', [...shoe, ...gap], [...shoe, ...greens(gap)], [left(2)], out);
  await check('a buggy neither', [...shoe, ...gap], [...shoe, ...greens(gap)], [left(2)], `d.buggy={x:${yard[0]},y:${yard[1]},dir:1,e:5,flat:0,items:{}};`);
  await check('a crate neither', [...shoe, ...gap], [...shoe, ...greens(gap)], [left(2)], `d.salv=[{id:d.nid++,x:${yard[0] - 7},y:${yard[1] - 5},w:14,h:10,items:{iron:1}}];`);
  await check('and the way out of the airlock stays open', [...shoe, ...gap], [...shoe, ...greens(gap)], [left(2)], `d.lock=[6,4,'E'];`);

  // ---- what is left keeps its curve where a square room would be in the way ----
  const one = [...base, D8[2]], kept = [[...base, [9, 5, 'gcut', 2]], [left(1)]], cx = x + 48, cy = y + 48;
  await check('a pole in the corner outside', one, ...kept, `thing('pole',${cx + 1},${cy + 1});`);
  await check('a panel that reaches into that corner', one, ...kept, `thing('solar',${cx + 2},${cy + 2});`);
  await check('a belt through that corner', one, ...kept, `belt('${tile(9, 5, 6, 6)}');belt('${tile(10, 5, 0, 6)}');`);
  await check('a crate, the buggy or someone in it', one, ...kept, `d.salv=[{id:d.nid++,x:${cx + 1},y:${cy + 1},w:14,h:10,items:{iron:1}}];`);
  await check('the buggy', one, ...kept, `d.buggy={x:${cx + 20},y:${cy + 14},dir:1,e:5,flat:0,items:{}};`);
  await check('someone', one, ...kept, `d.me={x:${cx + 4},y:${cy + 4},dir:1,suit:4,oxy:50,fade:0,in:0};`);
  await check('someone on the line between two path cells of it', one, ...kept, `d.me={x:${cx},y:${cy + 4},dir:1,suit:4,oxy:50,fade:0,in:0};`);
  await check('a wall pass in the curve', one, ...kept, `pass('${tile(9, 5, 5, 5)}');`);
  await check('its floor is kept too', [...base, [9, 5, 'bigdome', 2, 'moss']], [...base, [9, 5, 'gcut', 2, 'moss']], [left(1)], `thing('pole',${cx + 1},${cy + 1});`);
  for (const [t, [i, j]] of [[0, 0], [6, 0], [6, 6], [0, 6]].entries()) await check(`an unreadable turn, with a pole outside in corner ${t + 1}`, [...base, [9, 5, 'bigdome', 9]], [...base, [9, 5, 'gcut', ...(t ? [t] : [])]], [left(1)], `thing('pole',${x + i * 8 + 1},${y + j * 8 + 1});`);
  const slip = shoe.filter(r => r[0] !== 9), corner = [D9[0], D9[1], D9[2], [9, 5]];
  await check('the last way out of a yard, past the corner, stays open', [...slip, ...corner], [...slip, [9, 4, 'gcut'], ...greens([D9[1], D9[2]]), [9, 5]], [left(3)], out);
  await check('with nobody in that yard it need not', [...slip, ...corner], [...slip, ...greens(corner.slice(0, 3)), [9, 5]], [left(3)]);
  ok('a room of that sort has the curve of the dome, is picked up as a Greenhouse room and cannot be chosen', await ev(`const g=(l,x,y)=>R.makeShapes(l,new Set()).get(x+','+y).g,bad=[];gm.S.tech.shapes=1;
    for(const [t,[x,y]] of [[8,4],[9,4],[9,5],[8,5]].entries()){const a=g(${JSON.stringify(D8)},x,y),b=g(${JSON.stringify(D8)}.map((r,i)=>i===t?[x,y,'gcut',t]:[r[0],r[1],'green']),x,y);if(a.join()!==b.join())bad.push(t);}return [bad,R.roomItem([0,0,'gcut']),R.roomName([0,0,'gcut']),R.shapesFor('green')]`), [[], 'green', 'Greenhouse room', ['green', 'gdome']]);

  // ---- random farms: built with the rules of the game, broken in one of many ways, and loaded twice ----
  // Whether something stood outside is known from the farm before it was broken, not from the repair
  const res = await ev(`let seed=${SEED};const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},int=n=>Math.floor(rnd()*n),any=l=>l[int(l.length)],P=M.P;
    const T=56,BX=24,BY=80,count={whole:0,healed:0,left:0,curved:0,outside:0,inside:0,belts:0,two:0,trees:0,astray:0,home:0},bad=[],copy=o=>JSON.parse(JSON.stringify(o)),QX=[0,1,1,0],QY=[0,0,1,1];
    const TR=await import('/js/terrain.js');
    const open=s=>{gm.S=s;M.resetActors();for(let x=-1;x<4;x++)for(let y=-1;y<4;y++)TR.region(x,y).nodes.forEach(n=>n.dead=true);W.relayout();};
    const cell=(l,x,y)=>{const old=gm.SH;gm.SH=l;const c=R.cellAt(x,y);gm.SH=old;return c;};
    const cells=function*(r){for(let y=Math.floor(r.y/8);y<Math.ceil((r.y+r.h)/8);y++)for(let x=Math.floor(r.x/8);x<Math.ceil((r.x+r.w)/8);x++)yield [x*8+4,y*8+4];};
    for(let n=0;n<${COUNT};n++){
      const s=copy(V.fresh());Object.assign(s,{rocket:'gone',lockOff:0,lock:[6,4,'W'],air:1,bar:1,map:1001,power:20});s.tech={hatch:1};s.rooms=[[6,4]];open(s);Object.assign(P,{x:BX+T*6+28,y:BY+T*4+28,suit:0});
      // domes and ordinary rooms, each where the game itself allows it
      let domes=0;for(let i=0;i<60&&(domes<1+n%3||s.rooms.length<4+domes*3);i++){const k=domes<1+n%3&&rnd()<.6?'bigdome':any(['room','green','tube','gtube','cross','dome','gdome','soft']),size=k==='bigdome'?112:56,r={k,shape:k,kind:k,turn:int(R.KINDS[k].turns),x:BX+T*(2+int(11)),y:BY+T*(1+int(8)),w:size,h:size};
        if(W.fitsRoom(r)){s.rooms.push(...R.newRooms({...r,kind:k},(r.x-BX)/T,(r.y-BY)/T));if(k==='bigdome')domes++;W.relayout();}}
      if(domes>1)count.two++;
      const ds=s.rooms.filter(r=>r[2]==='bigdome'),near=()=>{const r=any(ds)||s.rooms[0];return[BX+T*r[0]+int(80)-12,BY+T*r[1]+int(80)-12];};
      for(let i=0;i<44;i++){const [x,y]=near(),k=any(['pole','solar','bat','beacon','chest','pot','slim','glight','wtank','treebed','picker','sower','xcompost','watertray']),[w,h]=D.SIZE[k],r={id:s.nid,k,x,y,w,h,e:0,dust:0};if(k==='pot'||k==='slim')r.plot={c:null,g:0,m:0};if(k==='treebed')r.plot={c:'apple',g:1,m:.5,n:2};if(k==='watertray')r.plot={c:'lettuce',g:.5,m:.5,h:1,w:0,dry:0,dark:0,x:null};if(k==='picker')Object.assign(r,{out:{apple:62},outList:[],prog:1});if(k==='sower')Object.assign(r,{pick:'apple',inv:{apple:2},left:{apple:1},inList:[],prog:1});if(k==='xcompost')Object.assign(r,{pick:'lettuce',inv:{lettuce:3},out:{plantfood:1}});if(W.fitsOut(r)&&!s.salv.some(c=>W.beltsIn(c))){s.nid++;s.objs.push(r);W.rebuild();}}
      // belts, also through the glass
      for(let i=0;i<6;i++){const [x,y]=near(),d=int(4);let k=W.tileKey(x,y);for(let j=0;j<4+int(9);j++){if(B.pieceOK('wpass',k)&&B.pieceDirs('wpass',k).includes(d)){s.belts[k]=d;s.hat[k]={t:'wpass',c:0};}else if(s.belts[k]===undefined&&I.beltOK(k)&&!s.salv.length)s.belts[k]=d;else break;k=W.ahead(k,d);}}
      W.rebuild();
      if(rnd()<.6){const {dropCrate}=await import('/js/salvage.js');dropCrate({iron:1+int(9)},...near());}
      if(rnd()<.5)for(let i=0;i<30;i++){const [x,y]=near(),r={x:x-16,y:y-10,w:32,h:20};if([...cells(r)].every(c=>!W.indoors(...c)&&!W.solidAt(...c))&&!s.salv.some(c=>c.x<r.x+r.w&&r.x<c.x+c.w&&c.y<r.y+r.h&&r.y<c.y+c.h)){s.buggy={x,y,dir:1,e:5,flat:0,items:{iron:1+int(5)}};break;}}
      for(let i=0;i<40;i++){const [x,y]=near();if(!W.solidAt(x,y)&&!W.inLock(x,y)){P.x=x;P.y=y;if(W.indoors(x,y)?W.meOK():W.atLarge(x,y)){P.suit=W.indoors(x,y)?0:4;break;}}P.x=BX+T*6+28;P.y=BY+T*4+28;P.suit=0;}
      W.rebuild();V.markPlace();const good=copy(s),SH=gm.SH,fail=t=>bad.length<8&&bad.push([n,t,JSON.stringify(broken?.rooms||good.rooms)]);let broken=null;
      { const g=V.merge(copy(good));if(JSON.stringify(g.rooms)!==JSON.stringify(good.rooms)||g.fixes.length)fail('a good farm changed');else count.whole++; }
      if(!ds.length)continue;
      // break it: quarters gone, turns unreadable or wrong
      broken=copy(good);for(const how of [int(5),rnd()<.4?int(5):-1]){const q=broken.rooms.filter(r=>r[2]==='bigdome');if(!q.length)break;const r=any(q);
        if(how===0||how===3)broken.rooms=broken.rooms.filter(b=>b!==r);else if(how===1)r.splice(3,2,any([9,-1,'x',null,1.5]));else if(how===2)r[3]=int(4);
        else if(how===4){const keep=any(q);broken.rooms=broken.rooms.filter(b=>b[2]!=='bigdome'||b===keep||Math.abs(b[0]-keep[0])>1||Math.abs(b[1]-keep[1])>1);if(rnd()<.5)keep.splice(3,2,9);}}
      const a=V.merge(copy(broken)),b=V.merge(copy(a)),was=new Map(broken.rooms.map(r=>[r[0]+','+r[1],r])),now=R.makeShapes(a.rooms,new Set([a.lock.join()]));
      if(JSON.stringify(a)!==JSON.stringify(b)||b.fixes.length)fail('the second load changed something');
      for(const k of ['objs','salv','belts','hat','bits','wall','lock','buggy','bag','me','pos'])if(JSON.stringify(a[k],(q,v)=>q==='astray'?undefined:v)!==JSON.stringify(good[k]))fail(k+' changed');
      // a tree outside a dome is marked, and one inside is not
      for(const o of a.objs)if(o.k==='treebed'){count.trees++;if(!!o.astray===!!R.wholeInDome(o,a.rooms))fail('tree '+JSON.stringify(o));if(o.astray)count.astray++;}
      // every square that was there is still there, ordinary rooms as they were
      for(const r of broken.rooms){const q=a.rooms.find(b=>b[0]===r[0]&&b[1]===r[1]);if(!q||r[2]!=='bigdome'&&JSON.stringify(q)!==JSON.stringify(r)||r[2]==='bigdome'&&!['bigdome','green','gcut'].includes(q[2]))fail('room '+r);if(q?.[2]==='gcut')count.curved++;}
      if(a.rooms.length!==new Set(a.rooms.map(r=>r[0]+','+r[1])).size)fail('two rooms on one square');
      // domes are whole, and a new square has two readable quarters that ask for it
      for(const r of a.rooms)if(r[2]==='bigdome'){const o=R.domeCorner(r),l=QX.map((q,i)=>[o[0]+q,o[1]+QY[i]].join());if(l.some((k,i)=>{const q=a.rooms.find(b=>b[0]+','+b[1]===k);return q?.[2]!=='bigdome'||(q[3]||0)!==i;}))fail('half a dome');
        if(!was.has(r[0]+','+r[1])&&l.filter((k,i)=>{const q=was.get(k);return q?.[2]==='bigdome'&&(q[3]===undefined?0:q[3])===i;}).length<2)fail('a square was made up');}
      else if(!was.has(r[0]+','+r[1]))fail('a new square that is no dome');
      if(a.rooms.length>broken.rooms.length)count.healed++;else if(a.fixes.length)count.left++;
      // what stood on open ground still does, also a belt; and a wall pass is still in a wall when its room is there
      const cover=r=>[...cells(r)].some(([x,y])=>cell(SH,x,y)===0&&cell(now,x,y)>0);
      for(const o of [...good.objs.filter(o=>['pole','solar','bat','beacon'].includes(o.k)),...good.salv,...(good.buggy?[{x:good.buggy.x-16,y:good.buggy.y-10,w:32,h:20}]:[])]){if([...cells(o)].every(c=>cell(SH,...c)===0))count.outside++;else count.inside++;if(cover(o))fail('covered '+JSON.stringify(o));}
      for(const k in good.belts){const [x,y]=k.split(',').map(v=>v*8+4);count.belts++;if(cell(SH,x,y)===0&&cell(now,x,y)>0)fail('covered belt '+k);if(good.hat[k]&&now.has(Math.floor((x-BX)/T)+','+Math.floor((y-BY)/T))&&cell(now,x,y)!==1)fail('wall pass '+k+' in '+cell(now,x,y));}
      // open the repaired farm: nobody outside is closed in, and nobody inside stands in a wall
      open(a);if(W.solidAt(P.x,P.y))fail('stuck in a wall');const inn=W.indoors(good.me.x,good.me.y);if(good.me.suit===4&&(W.indoors(P.x,P.y)||!W.atLarge(P.x,P.y)||Math.hypot(P.x-good.me.x,P.y-good.me.y)>1))fail('the astronaut outside is shut in or moved');
      if(good.me.suit===0&&a.rooms.length===good.rooms.length&&!a.fixes.some(t=>/could not/.test(t))&&(!W.indoors(P.x,P.y)||!W.meOK()))fail('the astronaut inside cannot reach the airlock');
      // whatever was lost, somebody from inside ends up with a way to the airlock or on open ground, stays there after the next load, and only moves when that was needed
      if(good.me.suit===0&&a.fixes.some(t=>/could not/.test(t))){if(W.indoors(P.x,P.y)?W.cutOff(P.x,P.y)||!W.meOK():!W.atLarge(P.x,P.y))fail('the astronaut is trapped');if(gm.cameHome)count.home++;else if(W.inRoom(good.me.x,good.me.y)&&!W.solidAt(good.me.x,good.me.y)&&Math.hypot(P.x-good.me.x,P.y-good.me.y)>1)fail('the astronaut was moved for nothing');
        V.markPlace();const at=[gm.S.me.x,gm.S.me.y].join();open(V.merge(copy(a)));if(gm.cameHome||gm.S.lostDome||[P.x,P.y].map(v=>Math.round(v*10)/10).join()!==at)fail('the next load moves the astronaut again');}
    }
    return {bad,count};`);
  ok(`${COUNT} random farms, seed ${SEED}`, res.bad, []);
  console.log('    ', JSON.stringify(res.count));
  if (COUNT >= 300) ok('and all sorts of repairs came by', Object.entries(res.count).filter(([, v]) => v < 10).map(([k]) => k), []);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
