// The map as a zoomed out view of the game, the static over unvisited land, and how far the view may leave the astronaut.
// node tests/map.mjs [screenshot folder]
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

  // three rooms, an explored trail to the east, daylight nowhere: it is night
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true;gm.intro=0;S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.rocket='gone';S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0},{id:901,k:'solar',x:640,y:300,w:25,h:16,e:0,dust:0}];S.nid=1000;S.t=D.NIGHT||60;S.seen={};W.relayout();M.P.in=null;M.P.x=300;M.P.y=420;W.unstick(M.P);gm.oxy=180;for(let i=0;i<14;i++)A.reveal({x:300+i*110,y:420+Math.sin(i)*160});gm.panned=false;gm.camX=R.camT();gm.camY=R.camTY()`);
  await sleep(1200); await shot('0-game');

  // ---------- how far the view may go ----------
  const cam = () => ev(`return [gm.camX+gm.VW/2-M.P.x,gm.camY+gm.VH/2-M.P.y]`);
  const pull = async (dx, dy) => { const p = await ev(`const r=document.querySelector('#c').getBoundingClientRect(),l=[];for(let j=2;j<9;j++)for(let i=2;i<9;i++){const x=innerWidth*i/10,y=innerHeight*j/10;const h=document.elementFromPoint(x,y);if(h&&h.id==='c')l.push({x,y});}return l[l.length>>1]`); await mouse('mousePressed', p); for (let i = 1; i <= 6; i++) await mouse('mouseMoved', { x: p.x + dx * i / 6, y: p.y + dy * i / 6 }); await mouse('mouseReleased', { x: p.x + dx, y: p.y + dy }); await sleep(50); };
  await ev(`M.P.x=1500;M.P.y=420;W.unstick(M.P);gm.panned=false;gm.camX=R.camT();gm.camY=R.camTY()`);
  await pull(-200, 0); const near = await cam(); ok('dragging still looks around', near[0] > 30 && near[0] < 400);
  for (let i = 0; i < 6; i++) await pull(-600, -300); const far = await cam();
  ok('but not further than a screen from the astronaut', far.map(Math.round), [400, 300]);
  ok('the astronaut keeps you there while walking', await ev(`M.P.x-=300;W.unstick(M.P);M.update(.02);return Math.round(gm.camX+gm.VW/2-M.P.x)`), 400);
  ok('around the base the view is free', await ev(`gm.panned=true;gm.camX=450-gm.VW/2;gm.camY=330-gm.VH/2;M.update(.02);return Math.round(gm.camX+gm.VW/2)`), 450);
  await ev(`gm.panned=false;M.P.x=700;M.P.y=420;W.unstick(M.P);gm.camX=R.camT();gm.camY=R.camTY()`); await sleep(200);

  // ---------- opening and closing ----------
  const view = () => ev(`const m=A.mapView();return [m.x,m.y,m.z]`), key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length === 1 ? k : undefined, code: k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); };
  const state = () => ev(`return [gm.VW,gm.VH,S.zm].map(v=>+v.toFixed(3))`), before = await state(), closed = async () => { for (let i = 0; i < 100 && await ev(`return gm.mapOn`); i++) await sleep(50); };
  await key('n'); await sleep(30); const start = await ev(`return A.mapView().z`); await sleep(120); await shot('1-opening'); await sleep(1500); const open = await view();
  ok('N zooms out from the game view', [start > open[2] * 1.05, await ev(`return U.isOn('map')&&gm.mapOn`)], [true, true]);
  ok('the map fills the screen', await ev(`const r=document.querySelector('#mapc').getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();return [r.width,r.height].map(Math.round).join()===[s.width,s.height].map(Math.round).join()`)); await shot('2-map');
  ok('it follows the astronaut', await ev(`M.P.x+=20;A.drawMap(.016);const m=A.mapView();return m.x===M.P.x&&m.y===M.P.y`));
  await key('n'); await closed();
  ok('N again returns to the game as it was', [await state(), await ev(`return [gm.mapOn,gm.mapLive,gm.panned]`), (await cam()).every(v => Math.abs(v) < 120)], [before, [false, false, false], true]);

  // ---------- unvisited land ----------
  // the overlay's alpha and colour at a world spot
  const px = `const c=document.querySelector('#mapc'),m=A.mapView(),d=c.width/c.clientWidth,g=c.getContext('2d').getImageData(0,0,c.width,c.height).data,STAT=[0x1b1826,0x211d2d,0x262233,0x2b2739,0x312c40,0x383349,0x454058],at=(x,y)=>{const u=Math.round(((x-m.x)*m.z+c.clientWidth/2)*d),v=Math.round(((y-m.y)*m.z+c.clientHeight/2)*d);if(u<0||v<0||u>=c.width||v>=c.height)return null;const k=(v*c.width+u)*4;return [g[k]<<16|g[k+1]<<8|g[k+2],g[k+3]];};`;
  await ev(`U.panel('map')`); await sleep(500);
  for (const [name, z] of [['far out', .03], ['far', .1], ['middle', .4], ['close', 1.6], ['closest', 4]]) {
    await ev(`const m=A.mapView();m.t=0;m.follow=false;m.z=${z};m.x=1200;m.y=420+260;A.drawMap();if(gm.mapLive)R.draw()`); await sleep(900); await shot('3-' + name.replace(' ', '-'));
    ok(`${name}: unvisited land is only static`, await ev(`A.drawMap(0);${px}let n=0,bad=0;const w=c.clientWidth/m.z,h=c.clientHeight/m.z;for(let j=0;j<60;j++)for(let i=0;i<60;i++){const x=m.x+(i/60-.5)*w,y=m.y+(j/60-.5)*h;if(A.seenAt(x,y)||A.seenAt(x+9/m.z,y)||A.seenAt(x-9/m.z,y)||A.seenAt(x,y+9/m.z)||A.seenAt(x,y-9/m.z)||Math.hypot(x-M.P.x,y-M.P.y)*m.z<20)continue;const p=at(x,y);if(!p)continue;n++;if(p[1]!==255||!STAT.includes(p[0]))bad++;}return [n>200,bad]`), [true, 0]);
  }
  ok('close by visited land is the game itself', await ev(`Object.assign(A.mapView(),{z:1.6,x:1300,y:420,t:0,follow:false});A.drawMap(0);${px}let q=0;for(let i=0;i<400;i++){const x=1250+i%20*5,y=380+(i/20|0)*4;const p=at(x,y);if(A.seenAt(x,y)&&p&&p[1]===0)q++;}return [gm.mapLive,q>150]`), [true, true]);
  ok('the static moves with the land', await ev(`const m=A.mapView();m.z=1;m.x=1200;m.y=3000;gm.clock=5;const grab=()=>{const c=document.querySelector('#mapc');return c.getContext('2d').getImageData(200,300,400,200).data;};A.drawMap(0);const a=grab();m.x+=40;A.drawMap(0);const c=document.querySelector('#mapc'),d=c.width/c.clientWidth,b=c.getContext('2d').getImageData(200-40*d,300,400,200).data;let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i])n++;return n`), 0);
  // a click on unvisited land walks there, even when there is ore below it
  ok('clicking unvisited land gives nothing away', await ev(`let o=null;for(let ry=-6;ry<9&&!o;ry++)for(let rx=4;rx<12&&!o;rx++)o=G.region(rx,ry).nodes.find(n=>!A.seenAt(n.x+8,n.y+6));const m=A.mapView();m.t=0;m.follow=false;m.z=1;m.x=o.x+8;m.y=o.y+6;A.drawMap(0);const c=document.querySelector('#mapc'),r=c.getBoundingClientRect(),e={clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,button:0,pointerId:7,pointerType:'mouse'};c.dispatchEvent(new PointerEvent('pointerdown',e));c.dispatchEvent(new PointerEvent('pointerup',e));const t=M.P.cur||M.P.queue[0];return [t&&t.k,U.isOn('map')]`), ['go', false]);
  await ev(`M.P.queue=[];M.P.cur=null;M.P.path=[]`);

  // ---------- buttons ----------
  await click('#bmap'); await sleep(500); const z0 = (await view())[2]; await click('#mapin'); const z1 = (await view())[2]; await click('#mapout'); await click('#mapkey'); await shot('4-key');
  ok('buttons: zoom and the legend', [z1 > z0, await ev(`const a=document.querySelector('#map').classList.contains('keys');document.querySelector('#mapkey').click();return a!==document.querySelector('#map').classList.contains('keys')`)], [true, true]);
  await click('#mapbtn [data-close]'); await closed(); ok('✕ closes the map', await ev(`return [U.isOn('map'),gm.mapOn]`), [false, false]);
  ok('the map has no title bar, and ✕ says what it closes', await ev(`return [document.querySelectorAll('#map .winhead,#map h2').length,document.querySelector('#mapbtn [data-close]').getAttribute('aria-label')]`), [0, 'Close map']);
  ok('looking at the map does not change the save', await ev(`gm.paused=true;U.hud();const a=JSON.stringify(S);U.panel('map');for(const z of [.03,.1,.4,1.6]){A.mapView().t=0;A.mapView().z=z;A.drawMap(0);if(gm.mapLive)R.draw();}U.panel(null);A.drawMap(0);gm.paused=false;const p=JSON.parse(a),q=JSON.parse(JSON.stringify(S));for(const k in q)if(JSON.stringify(p[k])!==JSON.stringify(q[k])&&k!=='did')return k;return ''`), '');

  // ---------- the mission in the corner ----------
  for (const [width, height] of [[1440, 900], [1000, 730], [700, 600]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    const seen = () => ev(`U.hud();const e=document.querySelector('#guide');return !!e.offsetParent&&e.getBoundingClientRect().height>0`), keep = await ev(`const k=[S.gh,S.mi,S.gx];S.gh=0;S.mi=8;S.gx=1;return k`);
    const before = await seen(); await ev(`U.panel('map')`); const during = await seen(), legend = await ev(`const r=q=>document.querySelector(q).getBoundingClientRect(),a=r('#mapinfo'),t=r('#hud');return a.height>0&&a.top>=t.bottom&&a.top<t.bottom+30`); await ev(`U.panel(null)`); await closed();
    ok(`${width} by ${height}: the mission makes room for the legend of the map and comes back`, [before, during, legend, await seen()], [true, false, true, true]);
    await ev(`[S.gh,S.mi,S.gx]=${JSON.stringify(keep)}.map(v=>v??undefined);U.hud()`);
  }

  // ---------- phone and speed ----------
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await sleep(300);
  await tap('#bmap'); await sleep(1200); await shot('5-phone');
  ok('phone: controls are on the screen and free', await ev(`return [...document.querySelectorAll('#mapbtn button')].every(b=>{const r=b.getBoundingClientRect(),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.width>=44&&r.height>=44&&r.right<=innerWidth&&b.contains(h);})`));
  for (const [width, height] of [[320, 568], [360, 640], [568, 320], [844, 390], [390, 844]]) for (const legend of [true, false]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await sleep(300);
    // the gauges, the legend, every button and the bar below: nothing lies over anything else, and all of it is on the screen
    ok(`phone ${width} by ${height}, ${legend ? 'with' : 'without'} the legend: nothing on the map overlaps`, await ev(`A.mapView().key=${legend};U.hud();const l=[...document.querySelectorAll('#hud>*,#top>button,#mapinfo,#mapbtn button,#bar')].filter(e=>e.offsetParent).map(e=>[e.id||e.className,e.getBoundingClientRect()]),bad=[];l.forEach(([n,a],i)=>{if(a.left<0||a.top<0||a.right>innerWidth||a.bottom>innerHeight)bad.push(n);for(const [m,b] of l.slice(i+1))if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)bad.push(n+' '+m);});return [l.length>8,bad]`), [true, []]);
  }
  for (const rate of [1, 4]) {
    await cdp('Emulation.setCPUThrottlingRate', { rate });
    for (const z of [.03, .1, .25, .45, .9, 2]) {
      const t = await ev(`const l=[],m=A.mapView();m.t=0;m.follow=false;m.z=${z};m.x=600;m.y=420;for(let i=0;i<50;i++){await new Promise(requestAnimationFrame);m.x+=4/m.z;const a=performance.now();A.drawMap(0);if(gm.mapLive)R.draw();l.push(performance.now()-a);}l.sort((a,b)=>a-b);return [+l[25].toFixed(1),+l[47].toFixed(1)]`);
      console.log(`     phone, CPU ${rate}x slower, zoom ${z}, work per frame [median, 95%] ms`, JSON.stringify(t)); if (rate === 4) ok(`zoom ${z}: a frame fits in 33 ms`, t[1] < 33);
    }
  }
  await cdp('Emulation.setCPUThrottlingRate', { rate: 1 });

} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
