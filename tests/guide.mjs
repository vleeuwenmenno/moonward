// Missions, new Field Guide pages and the small menu of a machine: they inform without standing in the way.
// node tests/guide.mjs [screenshot folder]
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
const base = `const W=await import('/js/world.js');S.landed=S.stepped=S.blasted=1;S.map=7;for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.bag={};S.inv=[];S.sh={mat:{},out:{},job:null,fin:{},fout:{},prog:{}};S.t=60;S.power=20;S.air=1;S.bar=1;S.mi=99;S.gh=1;S.drives={};S.nextDrive=1;gm.hand=null;gm.started=true;document.querySelector('#modal').style.display='none';W.genWorld();W.relayout();gm.arr=false;gm.NEW=null;M.P.in=null;gm.st='base';M.P.x=444;M.P.y=334;M.P.path=[];M.P.queue=[];M.P.cur=null;M.P.suit=0;U.panel(null);`;
const farm = `${base}S.les={};S.did={walk:1,ship:1,pod:1,craft:1};S.gh=0;S.mi=8;delete S.gx;W.relayout();run(.1);U.hud();`;
const things = farm + `gm.S.objs.push({id:1,k:'solar',x:404,y:240,w:25,h:14,e:0,dust:.9},{id:2,k:'bat',x:440,y:240,w:14,h:16,e:26,dust:0});S.nid=9;S.wires=[['g1','base'],['g2','base']];W.relayout();S.power=26;U.hud();`;
const box = sel => ev(`const e=document.querySelector('${sel}'),r=e.getBoundingClientRect();return getComputedStyle(e).display==='none'?null:[Math.round(r.width),Math.round(r.height)]`);
const text = sel => ev(`return document.querySelector('${sel}').textContent.replace(/\\s+/g,' ').trim()`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(farm + `S.mi=0;S.stepped=0;S.did={};U.hud()`);
  // the missions must be possible without any research, up to the first project
  const early = ['cable', 'solar', 'bat', 'room', 'door', 'wtank', 'o2gen', 'pipe', 'melt', 'beds', 'furnace', 'lab', 'sci1'];
  ok('everything the missions ask for before research can be printed', await ev(`S.tech={};return ${JSON.stringify(early)}.filter(id=>!D.known(id))`), []);
  ok('one garden bed without research, more with it, and a lost one can be made again', await ev(`const K=()=>D.known('beds'),off={...S.off},bag=S.bag,r=[];
    S.bag={bed:1};r.push(K());S.bag={};delete S.off.p0;r.push(K());S.tech={beds:1};r.push(K());S.tech={};S.off.p0=1;r.push(K());S.off=off;S.bag=bag;return r`), [false, false, true, true]);
  ok('a new player sees what to do', (await text('#guide')).includes('to open the hatch'));
  await ev(farm + `S.tech={};S.up.printer=1;delete S.off.print;for(let i=0;i<4;i++)S.off['p'+i]=1;S.up.beds=0;S.pos.print=[392,316];Object.assign(M.P,{x:408,y:339,in:null,queue:[],cur:null,path:[]});S.mat={ironbar:4};S.out={};S.bag={};S.job=null;S.mi=(await import('/js/guide.js')).MI.findIndex(m=>m[1]==='Plant lettuce');W.applyPos();W.relayout();gm.st='base';gm.selR='beds';S.gx=1;U.panel('craft');U.hud()`);
  ok('the lettuce mission points at the garden bed in the printer', await ev(`return document.querySelector('.hint')?.dataset.craft`), 'beds'); await shot('first-bed');
  await click('#craft [data-craft="beds"]');
  ok('and the bed can be printed, placed and planted', await ev(`for(let i=0;i<9;i++){S.power=20;M.sim(1);}const a=[S.out.bed,S.mat.ironbar];S.out={};S.bag={bed:1};U.panel(null);I.placeFurn('bed');a.push(!!gm.arr,S.off.p0||0,M.plantAt(0,'lettuce'),S.plots[0].c);U.hud();a.push(S.mi>0&&document.querySelector('#guide').textContent.includes('Water it'));gm.arr=false;return a`), [1, 2, true, 0, true, 'lettuce', true]);
  await ev(farm); await shot('guide-line');
  ok('later a mission is one line', [await text('#guide'), (await box('#guide'))[1] < 50], ['Smelt themPower 2/7▾', true]);
  await ev(things); ok('dusty panels get no message', await text('#goal'), '');
  ok('nor do low power, thirst and bad air', await ev(`S.power=0;S.air=.1;gm.lampsOff=true;U.hud();return document.querySelector('#goal').textContent`), '');
  await ev(farm); await click('#guide button');
  ok('pressing it shows the text, also at the next mission', await ev(`const e=document.querySelector('#guide'),a=e.textContent.includes('Smelt 3 iron ore');S.mi=9;U.hud();return [a,e.textContent.includes('Print Cable'),S.gx]`), [true, true, 1]);
  await shot('guide-open');
  await click('#guide .gmin'); ok('and the minus makes it small again', (await box('#guide'))[1] < 50);
  await ev(things); ok('new pages are only a number on the Field Guide button', await ev(`const G=await import('/js/guide.js'),n=G.newLessons().length;return [n>1,document.querySelector('#bhelp i').textContent===String(n),document.querySelector('#guide').textContent.includes('Got it')]`), [true, true, false]);
  await click('#bhelp'); await shot('guide-new');
  ok('the Field Guide starts with them', await ev(`return [...document.querySelectorAll('#helplist h3')][0].textContent`), 'New');
  await click('[data-x="fg:read"]');
  await click('#bhelp');
  ok('after that they are read', await ev(`const G=await import('/js/guide.js');return [G.newLessons().length,!!document.querySelector('#bhelp i'),S.les.dust]`), [0, false, 1]);
  ok('and stay in the Field Guide', await ev(`U.panel('help');const r=[[...document.querySelectorAll('#helplist h3')][0].textContent!=='New',document.querySelector('#helpinfo').textContent.includes('Dusty panels')];U.panel(null);return r`), [true, true]);
  ok('a mission lies under a window', await ev(`U.panel('inv');const a=+getComputedStyle(document.querySelector('#guide')).zIndex<+getComputedStyle(document.querySelector('#inv')).zIndex;U.panel(null);return a`));

  // the menu of a machine
  await ev(things + `U.openMenu('g2')`); await sleep(50); await shot('menu-battery');
  ok('battery: its charge beside its name, and no line for the usual cable', await ev(`return [/^Battery\\d+\\/60 kWh$/.test(document.querySelector('#cstat header').textContent),[...document.querySelectorAll('#cstat div:not(.wide)')].map(e=>e.firstChild.textContent)]`), [true, ['Charge', 'Charging keeps', 'Whole base']]);
  const [w, h] = await box('#ctx'); console.log('     battery menu', w, 'x', h); ok('it is small', w <= 230 && h <= 150);
  await ev(`U.openMenu('g1')`); await sleep(50); await shot('menu-solar'); ok('a dusty panel says so there', (await text('#cstat')).includes('Lost to dust'));
  await ev(things + `S.wires=[];W.relayout();U.openMenu('g2')`); ok('a battery without a cable says so', (await text('#cstat')).includes('Not connected')); await ev(`U.hideCtx()`);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await ev(farm + `gm.touchy=true;U.hud()`); await shot('guide-phone');
  ok('phone: a mission is one line', (await box('#guide'))[1] < 50);
  await ev(`U.panel('inv')`); ok('phone: it goes away while a window is open', await box('#guide'), null); await ev(`U.panel(null)`);
  await ev(things + `U.openMenu('g2')`); await sleep(50); await shot('menu-phone');
  ok('phone: menu buttons are big enough', await ev(`return [...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect(),h=b.matches('.meter')?parseFloat(getComputedStyle(b,':after').height):r.height;return h>=44&&r.width>=44})`));
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
