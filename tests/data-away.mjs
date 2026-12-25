// How much time digital storage takes: coming back after a long absence, and in every frame.
// Run: node tests/data-away.mjs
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
// a ring of Mk IV belts with 800 items, and on request a network of 8 racks with 32 mixed drives, 2 terminals and 4 import and
// 4 export ports. Each export port feeds an import port over a short belt, so the goods keep going round
const field = (data, full = false) => `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),O=await import('/js/ports.js');S.tier={};S.dataLinks=[];S.drives={};
const put=(k,d,h)=>{S.belts[k]=d;if(h)S.hat[k]={t:h,c:0};else S.tier[k]=3;};
for(let i=0;i<499;i++){put((100+i)+',100',0);put((599-i)+',101',2);}put('599,100',1);put('100,101',3);Object.keys(S.belts).forEach((k,i)=>{if(i%5)S.bits[k]={k:'iron',p:.5};});
if(${data}){let id=1;const dev=(k,x,y)=>{const o={id:id++,k,x,y,w:16,h:16,e:0,dust:0};if(O.isPort(o)){o.r=[{m:'any',l:[]}];o.credit=0;}S.objs.push(o);if(id>2)S.dataLinks.push(['g'+(id-2),'g'+(id-1)]);return o;};
dev('dctrl',376,328);for(let i=0;i<8;i++){const o=dev('drack',400+i*16,328);o.bays=[1,2,3,4].map(b=>i*4+b);for(const b of o.bays){const items={};['iron','copper','ice','wafer','glass','belt','cable','sci1'].forEach(k=>items[k]=${full ? 128 : 100});S.drives[b]={tier:'disk1',items};}}
dev('dterm',376,350);dev('dterm',400,350);
for(let i=0;i<4;i++){const y=1200+i*32;dev('dout',800,y);dev('din',880,y);const t=y/8;put('102,'+t,0,'hout');for(let x=103;x<109;x++)put(x+','+t,0);put('109,'+t,0,'hin');}
S.wires=[['g1','base']];S.nextDrive=33;S.nid=id;}
W.relayout();S.power=20;run(.2);`;
// seconds of real time for so many steps of one second, the way coming back works
const catching = (data, steps, full) => ev(field(data, full) + `const g=gm.DG,t0=performance.now();for(let i=0;i<${steps};i++){S.power=20;M.sim(1);}return [(performance.now()-t0)/1000,gm.DG===g,Object.keys(S.bits).length+Object.values(S.drives).reduce((a,d)=>a+Object.values(d.items).reduce((x,y)=>x+y,0),0)]`);
const frames = data => ev(field(data) + `const l=[];for(let i=0;i<3600;i++){S.power=20;const t=performance.now();M.sim(1/60);l.push(performance.now()-t);}l.sort((a,b)=>a-b);return l[Math.floor(l.length*.95)]`);
const median = l => l.sort((a, b) => a - b)[l.length >> 1];

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await catching(true, 60); // warm up
  const off = [], on = []; let last;
  for (let i = 0; i < 3; i++) { off.push((await catching(false, 1800))[0]); last = await catching(true, 1800); on.push(last[0]); }
  const a = median(off), b = median(on);
  console.log(`     half an hour away with 800 items on belts: ${a.toFixed(2)} s, with the network ${b.toFixed(2)} s (+${((b / a - 1) * 100).toFixed(0)}%). Eight hours would be ${(a * 16).toFixed(0)} and ${(b * 16).toFixed(0)} s`);
  ok('the network adds little to coming back', b < a * 1.15 + .1);
  ok('and is not worked out again on the way; nothing is lost', [last[1], last[2]], [true, 800 + 32 * 800]);
  const p = [], q = []; for (let i = 0; i < 3; i++) { p.push(await frames(false)); q.push(await frames(true)); }
  console.log(`     one frame, 95 of 100 are faster than: ${median(p).toFixed(2)} ms, with the network ${median(q).toFixed(2)} ms`);
  ok('a frame takes at most 1 ms more', median(q) - median(p) <= 1);
  // a network that has nothing to do
  const idle = await ev(field(true, true) + `S.belts={};S.hat={};S.bits={};S.tier={};run(1);const t0=performance.now();for(let i=0;i<28800;i++){S.power=20;M.sim(1);}return (performance.now()-t0)/1000`);
  console.log(`     eight hours away with a full network that waits: ${idle.toFixed(2)} s`);
  ok('a network that waits costs next to nothing', idle < 5);
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
