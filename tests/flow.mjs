// Belt overview: counting items, where a line goes, what holds it up, the colours, the L key and the belt menu.
// Run: node tests/flow.mjs [folder for screenshots]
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
// two chests with a line between them inside the base: an output hatch, eight belts and an input hatch
const line = `${base}const B=await import('/js/belts.js'),F=await import('/js/flow.js');S.tier={};S.belts={};S.hat={};S.bits={};S.wires=[];S.mi=99;S.tech={miner:1,hatch:1};S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.flow=false;
S.objs.push({id:1,k:'chest',x:368,y:320,w:16,h:16,items:{iron:400}},{id:2,k:'chest',x:464,y:320,w:16,h:16,items:{}});S.nid=20;
const put=(k,d,h)=>{S.belts[k]=d;if(h)S.hat[k]={t:h,c:0};};put('48,41',0,'hout');for(let x=49;x<57;x++)put(x+',41',0);put('57,41',0,'hin');W.relayout();
const sim=(s,p=20)=>{for(let i=0;i<s*20;i++){S.power=p;M.sim(.05);}},a=S.objs[0],b=S.objs[1],near=(n,w)=>Math.abs(n-w)<=2,rows=k=>Object.fromEntries(F.flowRows(k));`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  ok('one plain hatch gives 30 a minute, on every piece of the line', await ev(line + `sim(20);const early=near(F.rate('48,41'),30);sim(70);return [early,['48,41','52,41','57,41'].map(k=>near(F.rate(k),30)),F.rated('48,41'),F.rated('52,41')]`), [true, [true, true, true], 30, 180]);
  ok('a full belt really carries what the menu says', await ev(line + `for(const k of ['48,41'])delete S.hat[k],delete S.belts[k];const L=[];for(const t of [0,1,2,3]){for(let x=49;x<57;x++)t?S.tier[x+',41']=t:0;S.bits={};let n=0;for(let i=0;i<1200;i++){S.bits['49,41']??={k:'iron',p:0};const o=b.items.iron||0;M.sim(.05);n+=(b.items.iron||0)-o;if(b.items.iron>300)b.items={};}const top=F.rated('52,41');L.push(n<=top+1&&n>=60/(60/top+.05)-3);}return L`), [true, true, true, true]); // the test puts the next item on one step of .05 s late
  ok('the menu of a belt', await ev(line + `sim(70);return rows('52,41')`).then(r => [/^(29|30|31) of 180 an hour, 1[67]%$/.test(r['Flow']), r['Comes from'], r['Goes to'], /^10 pieces, \d+ items?$/.test(r['This line']), r['Reason']]), [true, 'Small chest', 'Small chest', true, undefined]);
  ok('states: moving, empty', await ev(line + `const L=[];sim(20);L.push(F.stateOf('52,41'));a.items={};sim(40);L.push(F.stateOf('52,41'));return L`), ['go', 'idle']);
  ok('a full chest: the whole line is red and says why', await ev(line + `b.items={ice:16*64};for(let i=0;i<9;i++)b.items['k'+i]=0;b.items={silicon:6400};sim(60);return [F.stateOf('50,41'),F.stateOf('57,41'),rows('50,41')['Reason'],Object.keys(rows('57,41')).includes('Reason')]`), ['stop', 'stop', 'Small chest has no room for this', false]);
  ok('a line that stands still counts down to zero', await ev(line + `sim(30);b.items={silicon:6400};sim(100);return F.rate('52,41')`), 0);
  ok('a sorter: blue with power, purple without, and the line behind it too', await ev(line + `S.hat['53,41']={t:'sort',c:0,r:[{m:'off'},{m:'any'},{m:'off'}]};sim(20);const L=[F.stateOf('53,41'),F.stateOf('50,41')];sim(40,0);L.push(F.stateOf('53,41'),F.stateOf('50,41'),rows('50,41')['Reason']);return L`), ['rule', 'go', 'power', 'power', 'Sorter has no power']);
  ok('a sorter with no way for the item', await ev(line + `S.hat['53,41']={t:'sort',c:0,r:[{m:'items',l:['ice']},{m:'off'},{m:'off'}]};sim(40);return [F.stateOf('53,41'),rows('50,41')['Reason'],rows('50,41')['Goes to']]`), ['stop', 'No way out for iron ore', 'Sorter']);
  ok('a machine without power', await ev(line + `S.objs[1]={id:2,k:'xfurnace',x:464,y:320,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0};W.relayout();a.items={iron:400};S.power=0;for(let i=0;i<6000&&F.stateOf('52,41')!=='power';i++){S.power=0;M.sim(.05);}return [F.stateOf('52,41'),rows('52,41')['Reason']]`), ['power', 'Furnace has no power']);
  ok('a belt that ends nowhere, and a ring', await ev(line + `delete S.belts['57,41'];delete S.hat['57,41'];sim(40);const L=[rows('50,41')['Goes to'],rows('50,41')['Reason']];S.belts={'60,50':0,'61,50':1,'61,51':2,'60,51':3};S.hat={};S.bits=Object.fromEntries(Object.keys(S.belts).map(k=>[k,{k:'iron',p:1}]));const r=F.lineOf('60,50'),c=F.cause('60,50');return [...L,r.to,r.n,typeof c.t]`), ['Nowhere yet', 'The line ends here', 'Round and round', 4, 'string']);
  ok('underground is followed', await ev(line + `for(const x of [52,53,54])delete S.belts[x+',41'];S.belts['51,41']=0;S.hat['51,41']={t:'under',c:0};S.belts['55,41']=0;S.hat['55,41']={t:'under',c:0,e:1};sim(30);const l=F.lineOf('49,41'),m=F.lineOf('56,41');return [l.to,l.from,m.from,l.n===m.n]`), ['Small chest', 'Small chest', 'Small chest', true]);
  ok('nothing is saved and nothing is counted while away', await ev(line + `sim(5);const n=F.rate('52,41');gm.away=true;for(let i=0;i<200;i++){S.power=20;M.sim(1);}gm.away=false;return [n>0,F.rate('52,41'),JSON.stringify(S).includes('"last":0')]`), [true, 0, false]);
  const cost = await ev(line + `for(let y=0;y<40;y++)for(let x=0;x<50;x++){put((40+x)+','+(60+y),0);S.bits[(40+x)+','+(60+y)]={k:'iron',p:1};}gm.camX=300;gm.camY=440;gm.flow=true;const Rr=await import('/js/render.js'),L=[];for(let i=0;i<40;i++){gm.clock+=.3;const t=performance.now();F.drawFlow();L.push(performance.now()-t);}gm.flow=false;L.sort((a,b)=>a-b);return L[36]`);
  console.log(`     looking at 2,000 full belts: ${cost.toFixed(1)} ms, four times a second`);
  ok('the overview is quick enough', cost < 25);

  // ---------- found in review ----------
  const long = await ev(line + `S.belts={};S.hat={};S.bits={};let last=null;for(let y=0;y<20;y++)for(let i=0;i<50;i++){const x=y%2?49-i:i,k=(40+x)+','+(60+y);put(k,i===49?1:y%2?2:0);S.bits[k]={k:'iron',p:1};}sim(3);gm.camX=300;gm.camY=440;gm.flow=true;const L=[];for(let i=0;i<9;i++){gm.clock+=.3;const t=performance.now();F.drawFlow();L.push(performance.now()-t);}gm.flow=false;L.sort((a,b)=>a-b);return [L[4],F.cause('40,60').t]`);
  console.log(`     one full line of 1,000 pieces: ${long[0].toFixed(1)} ms`);
  ok('a long full line is quick, and is not called a ring', [long[0] < 25, long[1]], [true, 'The line ends here']);
  ok('looking at a number does not change it', await ev(line + `F.tally('1,1');F.tally('2,2');for(let i=0;i<90;i++){S.t++;F.rate('1,1');}for(let i=0;i<10;i++){S.t+=2;F.tally('1,1');F.tally('2,2');}return F.rate('1,1')===F.rate('2,2')&&F.rate('1,1')>25`));
  ok('through a sorter with one way out', await ev(line + `S.hat['53,41']={t:'sort',c:0,r:[{m:'off'},{m:'any'},{m:'off'}]};delete S.belts['57,41'];delete S.hat['57,41'];sim(60);return rows('50,41').Reason`), 'The line ends here');

  // ---------- keys, buttons and colours ----------
  const key = async (k, code) => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: code === 'Escape' ? 27 : 76 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); await sleep(80); };
  const see = line + `S.objs.push({id:3,k:'chest',x:368,y:344,w:16,h:16,items:{iron:90}},{id:4,k:'chest',x:432,y:344,w:16,h:16,items:{silicon:6400}});put('48,44',0,'hout');for(let x=49;x<53;x++)put(x+',44',0);put('53,44',0,'hin');for(let x=49;x<55;x++)put(x+',39',0);put('55,39',1);S.hat['52,41']={t:'sort',c:0,r:[{m:'off'},{m:'any'},{m:'off'}]};W.relayout();sim(40);M.P.x=440;M.P.y=350;M.P.in=null;U.panel(null);`;
  await ev(see); await key('l', 'KeyL'); await ev(`run(.5);`); await sleep(200);
  ok('L turns it on, with a legend', await ev(`U.hud();return [gm.flow,document.querySelector('#flowbar').classList.contains('on'),[...document.querySelectorAll('#flowbar span')].map(e=>e.textContent.replace(/\\d+/,'').trim()),[...document.querySelectorAll('#flowbar b')].map(e=>+e.textContent>0)]`), [true, true, ['Moving', 'Empty', 'Held up', 'No power', 'Filter'], [true, true, true, false, true]]);
  await shot('flow');
  await key('Escape', 'Escape'); ok('Escape turns it off, without pausing', await ev(`return [gm.flow,!!gm.paused]`), [false, false]);
  await click('#bset'); await click('[data-q="flow"]'); ok('from the quick menu', await ev(`return gm.flow`), true);
  await click('[data-x="flow"]'); ok('✕ closes it', await ev(`return gm.flow`), false);
  await ev(`U.openMenu('belt:50,44');U.hud();`); await sleep(100); await shot('flow-menu'); ok('the menu names the cause', await ev(`const t=document.querySelector('#ctx').textContent;U.hideCtx();return [/Reason/.test(t),/Flow/.test(t)]`), [true, true]);
  ok('no belts: nothing to show', await ev(`S.belts={};S.hat={};S.bits={};U.quickMenu();return !document.querySelector('[data-q="flow"]')`));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(see + `gm.touchy=true;U.hud();`); await sleep(150); await tap('#bset'); await tap('[data-q="flow"]'); await sleep(200);
  ok('phone: the legend fits', await ev(`U.hud();const r=document.querySelector('#flowbar').getBoundingClientRect();return [gm.flow,r.left>=0,r.right<=390,r.height<130]`), [true, true, true, true]);
  await shot('flow-phone');
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
