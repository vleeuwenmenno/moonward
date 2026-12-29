// The painted land of the map: made once, kept, and only drawn again while zooming and panning (js/land.js).
// node tests/map-land.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js'),A=await import('/js/map.js'),R=await import('/js/render.js'),G=await import('/js/terrain.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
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

  // three rooms and a disc of visited land around them
  const farm = r => `document.querySelector('#modal').style.display='none';gm.started=true;gm.intro=0;gm.still=true;S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.rocket='gone';S.seen={};W.rebuild();M.P.in=null;M.P.x=330;M.P.y=460;W.unstick(M.P);gm.oxy=180;for(let y=-${r};y<=${r};y+=100)for(let x=-${r};x<=${r};x+=100)if(Math.hypot(x,y)<=${r})A.reveal({x:x+300,y:y+400});`;
  const frame = `const frame=()=>new Promise(requestAnimationFrame);`, stats = () => ev(`const s=A.mapStats();delete s.spent;return s`);
  // waits until nothing is left to paint, and says after how many frames
  const quiet = (max = 1500) => ev(`${frame}for(let i=0;i<${max};i++){await frame();const s=A.mapStats();if(!s.missing&&!s.painting&&!s.ahead)return i;}return A.mapStats()`);
  await ev(farm(900) + `V.save()`); await load(); await click('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.still=true`);

  // ---------- painted ahead while the map is closed ----------
  ok('a loaded farm paints its visited land while the map is closed', [typeof await quiet(), await ev(`return gm.mapOn`)], ['number', false]);
  const ready = await stats(); console.log('    ', JSON.stringify(ready)); ok('with workers', [ready.workers > 0, ready.painted > 60], [true, true]);
  ok('every visited chunk is there', await ev(`const L=await import('/js/land.js');let n=0;for(let y=-8;y<12;y++)for(let x=-8;x<12;x++)if(L.chunkSeen(x,y)&&!L.fineTile(x,y))n++;return n`), 0);
  ok('the map is complete within 3 frames after opening', await ev(`${frame}U.panel('map');for(let i=0;i<3;i++)await frame();return [gm.mapOn,gm.mapLive,A.mapStats().missing]`), [true, false, 0]); await shot('land-0-open');

  // ---------- zooming and panning only draw ----------
  const made = async () => { const s = await stats(); return [s.painted, s.rough]; };
  const tour = `for(const z of [.4,.25,.16,.1,.061,.03,.1,.3,.5,.4]){const m=A.mapView();Object.assign(m,{t:0,follow:false,z,x:330,y:460});await frame();await frame();}`;
  await ev(`${frame}${tour}`); await quiet(); const once = await made();
  ok('zooming in and out ten times more paints nothing', [await ev(`${frame}const R0=G.regions.size;for(let i=0;i<10;i++){${tour}}return G.regions.size-R0`), await made()], [0, once]);
  ok('nor does panning there and back', [await ev(`${frame}const m=A.mapView();for(const d of [1,-1])for(let i=0;i<20;i++){m.x+=d*60;await frame();}return A.mapStats().missing`), await made()], [0, once]);
  ok('close by, the game starts from the same tiles instead of rough ones', await ev(`G.chunks.clear();return G.chunkAt(3,3,true).cv.width`), 100);

  // ---------- what changes on the map ----------
  const spotOf = `const o=[...Array(9)].flatMap((_,i)=>G.region(i%3-1,(i/3|0)-1).nodes).find(n=>!n.dead&&n.k!=='ice'&&A.seenAt(n.x+8,n.y+6)&&Math.hypot(n.x-300,n.y-300)>250);const look=()=>{Object.assign(A.mapView(),{t:0,follow:false,z:.29,x:o.x+8,y:o.y+6});A.drawMap(0);const c=document.querySelector('#mapc');return [...c.getContext('2d').getImageData((c.width>>1)-1,(c.height>>1)-1,3,3).data].join();};`;
  ok('an ore that is used up looks different at once, one that is gone leaves the ground, and nothing is painted again', [await ev(`${spotOf}const a=look();S.mined[o.id]=[0];const b=look();delete S.mined[o.id];const c=look();W.clearNode(o);const d=look();return [a!==b,a===c,d!==a&&d!==b]`), await made()], [[true, true, true], once]);
  // the same for an ore in a region that the game itself dropped from memory
  ok('also in a region far from the game', await ev(`${spotOf}const at=o.id.split(',');const was=look();G.regions.clear();const again=look();(S.cleared??={})[o.id]=1;const gone=look();return [again===was,gone!==was,!G.regions.size||!G.regions.has(at)]`), [true, true, true]);
  // just outside the visited land, in the middle of a chunk
  const more = await ev(`const L=await import('/js/land.js'),open=()=>{let l=[];for(let y=-12;y<16;y++)for(let x=-12;x<16;x++)if(L.chunkSeen(x,y))l.push(x+','+y);return l;},a=new Set(open());A.reveal({x:1500,y:500});return open().filter(k=>!a.has(k)).length`);
  await quiet(); ok('new land paints its own chunks and no other', [more > 0, (await stats()).painted - once[0]], [true, more]);

  // ---------- a slow device ----------
  // a clock that only moves when a marker is drawn: a full picture of markers then takes longer than a frame has for looking up ores
  ok('drawing many ores never keeps the last regions from getting theirs', await ev(`${frame}W.genWorld();Object.assign(A.mapView(),{t:0,follow:false,z:.1,x:330,y:460});const g=document.querySelector('#mapc').getContext('2d'),fill=g.fillRect;let t=performance.now(),n=0;performance.now=()=>t;g.fillRect=function(...a){t+=.1;fill.apply(this,a);};try{do A.drawMap(0);while(A.mapStats().missing&&++n<30);}finally{delete performance.now;delete g.fillRect;}return [n<30,A.mapStats().missing]`), [true, 0]);
  await quiet();

  // ---------- the cap ----------
  const cap = await ev(`const L=await import('/js/land.js');return [L.FINE,L.ROUGH]`);
  ok('never more tiles than the cap', await ev(`const L=await import('/js/land.js'),H=await import('/js/heightmap.js');for(let i=0;i<L.ROUGH+50;i++)L.roughTile(0,1000+i,0,1e15);for(let i=0;i<L.FINE+50;i++)L.keepTile(5000+i,0);const s=A.mapStats();return [s.fine,s.rough,s.bytes<8e7]`), [...cap, true]);

  // ---------- without workers ----------
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.Worker=function(){throw Error('no workers here')}` });
  await load(); await click('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.still=true;U.panel('map')`);
  ok('without workers the map is painted too, only slower', [typeof await quiet(2500), (await stats()).workers], ['number', 0]); await shot('land-1-no-workers');
  ok('no script errors', errors, []);

} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
