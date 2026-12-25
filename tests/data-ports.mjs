// Ports of the data network: belts onto the drives, the pace of a port, rules, limits, power, moving, saving and the window.
// Run: node tests/data-ports.mjs [folder for screenshots]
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
// a controller (1), a rack (2) with one empty drive and an import port (3), joined and powered. A belt on row 40 ends in an input hatch against the port.
// bay = how much is on the drive already, line(n, k) puts n items on the belt while time passes
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),B=await import('/js/belts.js'),O=await import('/js/ports.js'),Y=await import('/js/digital-ui.js');const dev=(id,k,x,y)=>{const o={id,k,x,y,w:16,h:16,e:0,dust:0};if(k==='drack')o.bays=[null,null,null,null];if(O.isPort(o)){o.r=O.newRule(k);o.credit=0;}S.objs.push(o);return o;};
const ctrl=dev(1,'dctrl',376,328),rack=dev(2,'drack',400,336),port=dev(3,'din',440,320);S.nid=20;S.drives={1:{tier:'disk1',items:{}}};S.nextDrive=2;rack.bays[0]=1;S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g3']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));M.P.x=468;M.P.y=340;
const belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d,o={})=>{S.belts[k]=d;S.hat[k]={t,c:0,...o};},tiers=(l,t)=>l.forEach(k=>S.tier[k]=t),sim=(s,h=.05)=>{for(let i=0;i<Math.round(s/h);i++){S.power=20;M.sim(h);}},on=()=>gm.DG.of.get('g3')?.n||{},sum=()=>{let n=0;for(const d of Object.values(S.drives))for(const k in d.items)n+=d.items[k];return n+Object.keys(S.bits).length;};
S.tier={};belt(['49,40','50,40','51,40','52,40','53,40'],0);hat('54,40','hin',0);const line=(n,k='iron',at='49,40')=>{let i=0;for(let t=0;t<n*200&&i<n;t++){if(!S.bits[at]){S.bits[at]={k,p:0};i++;}sim(.05);}return i;};W.relayout();sim(.1);`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // research, print, place
  ok('research: four tech and four advanced packs, after Digital storage', await ev(`return [D.costOf('dataio'),D.TECH.dataio[3],D.known('din')]`), [{ sci2: 4, sci3: 4 }, ['digital'], false]);
  await ev(net + `S.bag={din:1};S.objs=S.objs.filter(o=>o!==port);S.belts={};S.hat={};W.relayout();M.P.x=444;M.P.y=340;U.panel('build')`);
  await click('#build [data-place="din"]');
  ok('the ghost moves in steps of a tile', await ev(`I.dragItem(453,333);const n=gm.NEW;return [n.x%8,n.y%8,gm.arrD.ok]`), [0, 0, true]);
  await ev(`I.endMove(true);run(10,()=>S.objs.some(o=>o.k==='din'))`);
  ok('a new port takes in everything', await ev(`const o=S.objs.find(o=>o.k==='din');return [o.r,o.credit]`), [[{ m: 'any', l: [] }], 0]);

  // which hatches fit
  ok('an input hatch turns to the port, an output hatch does not fit', await ev(net + `return [B.pieceDirs('hin','54,41'),B.pieceDirs('hin','55,39'),B.pieceDirs('hout','54,41'),B.pieceDirs('hin','57,40')]`), [[0], [1], [], [2]]);

  // the clock
  ok('plates arrive on the drive', await ev(net + `line(5);sim(10);return [on(),S.bits,port.credit]`), [{ iron: 5 }, {}, 1]);
  ok('one a second, also on the fastest belt', await ev(net + `tiers(['49,40','50,40','51,40','52,40','53,40'],3);let c=0;for(let t=0;t<61*20;t++){if(!S.bits['49,40'])S.bits['49,40']={k:'iron',p:0};if(t===20)c=on().iron||0;sim(.05);}return on().iron-c`), 60);
  ok('the size of a step makes no difference', await ev(net + `const go=h=>{S.drives[1].items={};S.bits={};port.credit=0;N.relinkData();sim(h,h);const l=['49,40','50,40','51,40','52,40','53,40','54,40'];for(let t=0;t<Math.round(120/h);t++){for(const k of l)S.bits[k]??={k:'iron',p:0};sim(h,h);}return on().iron;};const a=[go(.05),go(.016),go(1),go(.37)];return Math.max(...a)-Math.min(...a)<=1&&a[0]>=118`));
  ok('a pause saves up one item, not a burst', await ev(net + `sim(30);const l=['53,40','54,40'];for(const k of l)S.bits[k]={k:'iron',p:1};sim(.5);const a=on().iron;return [a,S.bits['54,40']!==undefined]`), [1, true]);
  ok('two hatches share the clock, the upper one first', await ev(net + `hat('54,41','hin',0);S.bits['54,41']={k:'copper',p:1};S.bits['54,40']={k:'iron',p:1};port.credit=1;sim(.05);const a={...on()};sim(1.05);return [a,on()]`), [{ iron: 1 }, { iron: 1, copper: 1 }]);
  ok('half the power, half the speed', await ev(net + `port.credit=0;for(let t=0;t<60*20;t++){for(const k of ['53,40','54,40'])S.bits[k]??={k:'iron',p:1};gm.lampsOff=false;gm.pace=.5;B.beltStep(.05,[]);}return on().iron`), 30);

  // what does not go in
  ok('the last place, and then the line waits', await ev(net + `S.drives[1].items={ice:1022};N.relinkData();line(5);sim(10);return [on(),Object.keys(S.bits).length,B.pieceState('54,40')]`), [{ ice: 1022, iron: 2 }, 3, 'Storage full']);
  ok('a filter: the wrong item waits on the hatch', await ev(net + `port.r=[{m:'items',l:['copper']}];line(1,'copper');line(2,'iron');sim(10);return [on(),Object.keys(S.bits).length,B.pieceState('54,40')]`), [{ copper: 1 }, 2, 'Filtered: iron ore has to wait']);
  ok('changing the rule lets it through', await ev(`const N=await import('/js/datanet.js');S.objs.find(o=>o.k==='din').r=[{m:'not',l:['copper']}];for(let i=0;i<100;i++)M.sim(.05);return gm.DG.of.get('g3').n`), { copper: 1, iron: 2 });
  ok('a machine never goes on a drive', await ev(net + `S.bits['54,40']={k:'solar',p:1};S.bits['53,40']={k:'disk1',p:1};sim(5);return [on(),Object.keys(S.bits).length,B.pieceState('54,40')]`), [{}, 2, 'Only bulk items go into storage, not solar panel']);

  // pulled drives, power, two controllers, moving
  ok('a drive pulled out: the next item waits, and the count is right', await ev(net + `S.bits['54,40']={k:'iron',p:1};S.bits['53,40']={k:'iron',p:1};sim(1.05);const a=sum();G.ejectDrive(rack,0,1);sim(5);const b=[{...S.drives[1].items},Object.keys(S.bits).length,B.pieceState('54,40')];G.insertDrive(rack,0,'disk@1');sim(3);return [a,b,on(),S.bits]`), [2, [{ iron: 1 }, 1, 'Insert a drive in a rack'], { iron: 2 }, {}]);
  ok('no power: it waits with what it had earned', await ev(net + `line(2);port.credit=.4;S.power=0;gm.S.bits['54,40']={k:'iron',p:1};for(let i=0;i<60;i++){S.power=0;M.sim(.05);}const a=[port.credit,!!S.bits['54,40'],B.pieceState('54,40')];sim(4);return [a,on().iron]`), [[0.4, true, 'No power, items are safe'], 3]);
  ok('while it is moved nothing goes in, afterwards the hatch stands loose', await ev(net + `I.startMove('g3');S.bits['54,40']={k:'iron',p:1};sim(3);const a=[on(),B.pieceState('54,40')];gm.arrD.ox=gm.arrD.oy=0;I.dragItem(456,320);I.endMove(true);sim(3);const b=[on(),B.pieceState('54,40'),gm.DP.of.has('57,40'),gm.DP.of.has('55,40')];return [a,b]`), [[{}, 'Not touching a machine or chest'], [{}, 'Not touching a machine or chest', true, false]]);
  ok('✕ connects it again', await ev(net + `I.startMove('g3');I.dragItem(480,320);I.endMove(false);S.bits['54,40']={k:'iron',p:1};sim(3);return on()`), { iron: 1 });
  ok('picked up: the hatch keeps its item, the port forgets its rule', await ev(net + `port.r=[{m:'items',l:[]}];S.bits['54,40']={k:'iron',p:1};U.use('g3','take');return [S.bag.din,S.bag.dcable,!!S.bits['54,40'],!!S.hat['54,40']]`), [1, 1, true, true]);
  ok('a hatch that is turned away does nothing', await ev(net + `S.belts['54,40']=2;S.bits['54,40']={k:'iron',p:1};sim(3);return on()`), {});

  // two networks
  ok('a drive goes from one network to the other', await ev(net + `const c2=dev(5,'dctrl',500,336),r2=dev(6,'drack',480,336);S.wires.push(['g5','base']);S.dataLinks.push(['g5','g6']);W.relayout();sim(.1);line(3);sim(6);const l=()=>[on().iron||0,gm.DG.of.get('g6').n.iron||0];const a=l();G.ejectDrive(rack,0,1);G.insertDrive(r2,0,'disk@1');sim(.1);return [a,l()]`), [[3, 0], [0, 3]]);

  // saving, damage
  ok('a save keeps the rule and the credit', await ev(net + `port.r=[{m:'not',l:['ice']}];port.credit=.25;const m=V.merge(JSON.parse(JSON.stringify(S)));return [m.objs[2].r,m.objs[2].credit,m.fixes.length]`), [[{ m: 'not', l: ['ice'] }], 0.25, 0]);
  ok('nonsense becomes the rule of a new port', await ev(`const d=JSON.parse(JSON.stringify(S));d.objs[2].r=[{m:'toString',l:3}];d.objs[2].credit='x';const m=V.merge(JSON.parse(JSON.stringify(d)));d.objs[2].r=[{m:'items',l:['ice','ice','solar',4]}];d.objs[2].credit=9;const m2=V.merge(d);return [m.objs[2].r,m.objs[2].credit,m2.objs[2].r,m2.objs[2].credit]`), [[{ m: 'any', l: [] }], 0, [{ m: 'items', l: ['ice'] }], 1]);

  // the window
  await ev(net + `sim(.2);M.P.x=448;M.P.y=344;Y.openDevice(port)`); await shot('port-any');
  await click('[data-x="pmode:items"]'); await click('#portq'); await cdp('Input.insertText', { text: 'plate' }); await click('[data-x="pitem:ironbar"]');
  ok('choose an item', await ev(`return S.objs[2].r`), [{ m: 'items', l: ['ironbar'] }]); await shot('port-items');
  ok('only bulk goods to choose from', await ev(`document.querySelector('#portq').value='drive';U.hud();return document.querySelectorAll('#portgrid [data-x]').length`), 0);

  // a full night away
  ok('eight hours away: 28,800 at most, and it stops when full', await ev(net + `S.objs.push({id:30,k:'chest',x:368,y:312,w:16,h:10,e:0,dust:0,items:{iron:5000}});S.belts={};S.hat={};S.bits={};hat('48,39','hout',0);belt(['49,39','50,39','51,39','52,39','53,39','54,39'],0);hat('55,39','hin',1);W.relayout();for(let i=0;i<3600;i++){S.power=20;M.sim(1);}return [on().iron,S.objs.at(-1).items.iron+on().iron+Object.keys(S.bits).length,B.pieceState('55,39')]`), [1024, 5000, 'Storage full']);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(`gm.touchy=true;${net}port.r=[{m:'items',l:['ironbar']}];M.P.x=448;M.P.y=344;Y.openDevice(port)`); await sleep(150);
  await tap('[data-x="pitem:glass"]'); await shot('port-phone');
  ok('phone: tap an item', await ev(`return [S.objs[2].r[0].l,[...document.querySelectorAll('#portmode button')].every(b=>b.getBoundingClientRect().height>=43.5)]`), [['ironbar', 'glass'], true]);
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
