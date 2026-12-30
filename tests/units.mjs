// The signs for power and gas: the words of units.js, one look everywhere (meter.js), and that a sign tells what the simulation really does (flows.js). In headless Chromium.
// node tests/units.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';
import { gasFarm, saveCode } from './fixtures/gas-farm.mjs';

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
// a yes to clearing a plant only counts when the question has been there for a moment (ASKED in ui.js)
const PAUSE = 450, read = sel => /crop(Yes|Ripe)/.test(sel) && sleep(PAUSE);
const click = async (sel, o) => { await read(sel); const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { await read(sel); const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

const ROOMS = [[6, 4], [7, 4], [8, 4]], WALL = [6, 4, 'S'];
import { readdirSync } from 'node:fs';
import { balanceText, chargeOf, energyText, gasText, powerText, storedText } from '../game/js/units.js';

// ---- the words ----
const says = (name, f, l) => ok(name, l.map(([v]) => f(...[v].flat())), l.map(([, t]) => t));
says('power', powerText, [[0, '0 W'], [NaN, '0 W'], [.0004, '<1 W'], [.001, '1 W'], [.05, '50 W'], [.9, '900 W'], [.999, '999 W'], [.9996, '1 kW'], [1, '1 kW'], [1.5, '1.5 kW'], [[5.25, 2], '5.25 kW'], [99.96, '100 kW'], [150, '150 kW'], [999.4, '999 kW'], [1000, '1 MW'], [1234, '1.23 MW'], [-.5, '−500 W']]);
says('energy', energyText, [[0, '0 Wh'], [.0002, '<1 Wh'], [.4, '400 Wh'], [.9996, '1 kWh'], [9.6, '9.6 kWh'], [60, '60 kWh'], [2500, '2.5 MWh']]);
says('a balance always has its sign', balanceText, [[0, '0 W'], [.3, '+300 W'], [-1.5, '−1.5 kW'], [12, '+12 kW']]);
says('what is stored never says too much', (e, cap) => storedText(e, cap), [[[59.99, 60], '59/60 kWh'], [[60, 60], '60/60 kWh'], [[.8509, 60], '850 Wh/60 kWh'], [[0, 20], '0/20 kWh'], [[3, 20], '3/20 kWh']]);
ok('rounded down', [chargeOf(1.99), chargeOf(.9999)], [1, .999]);
says('gas goes from hours to minutes', gasText, [[0, '0 units/h'], [.0001, '<0.1 units/h'], [1 / 60, '1 unit/h'], [.3125, '18.8 units/h'], [.9996, '1 unit/min'], [1, '1 unit/min'], [2, '2 units/min'], [-2.55, '2.5 units/min']]);

// ---- nobody writes a unit by hand ----
const JS = join(root, 'js'), bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/ .*$/gm, '$1');
const HAND = /\bkWh?\b|\bMWh?\b|\d ?Wh?\b(?!=)|\} Wh?\b|['"`] Wh?\b|\b(units?|fuel) (a|per) (second|minute|hour)|units?\/(s|min|h)/;
ok('no unit of power, energy or gas flow is written outside units.js', readdirSync(JS).filter(f => f.endsWith('.js') && !['units.js', 'changelog.js'].includes(f)).flatMap(f => bare(readFileSync(join(JS, f), 'utf8')).split('\n').map((l, i) => [f, i + 1, l.match(HAND)]).filter(q => q[2]).map(([f, i, m]) => `${f}:${i} ${m.input.slice(Math.max(0, m.index - 30), m.index + 30)}`)), []);

// ---- a farm with one of everything ----
const BIG = [[4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]];
const things = `const put=(k,x,y,more={})=>{const [w,h]=D.SIZE[k];const o={id:S.nid++,k,x,y,w,h,big:0,e:0,dust:0,...more};S.objs.push(o);return o;};S.nid=1;window.ID={};
  const X=${24 + 56 * 4},Y=${80 + 56 * 3};
  ID.shelter=put('shelter',120,250).id;ID.solar=put('solar',X-70,Y+120).id;ID.bat=put('bat',X-70,Y+60,{e:30}).id;ID.rtg=put('rtg',X-70,Y+20).id;
  ID.furnace=put('xfurnace',X+10,Y+14,{inv:{iron:20},out:{},prog:0}).id;ID.grinder=put('xgrinder',X+34,Y+14,{inv:{quartz:20},out:{},prog:0}).id;ID.printer=put('xprinter',X+66,Y+14,{inv:{},out:{},job:{id:'cable',t:8,n:4,done:0}}).id;ID.kitchen=put('xkitchen',X+94,Y+14,{inv:{strawberry:20},out:{},prog:0}).id;ID.gasfurnace=put('xgasfurnace',X+122,Y+14,{inv:{iron:20},out:{},prog:0}).id;
  ID.fuel=put('gtank',X+150,Y+14,{gas:{fuel:60}}).id;ID.mixer=put('gmixer',X+178,Y+14,{on:1}).id;ID.h2=put('gtank',X+210,Y+14,{gas:{h2:60}}).id;ID.o2=put('gtank',X+232,Y+14,{gas:{o2:60}}).id;ID.vent=put('gvent',X+256,Y+14).id;
  ID.h3=put('gtank',X+10,Y+70,{gas:{h2:20}}).id;ID.split=put('electrolyser',X+34,Y+70,{on:1,mode:'always',keep:0}).id;ID.o3=put('gtank',X+66,Y+70,{gas:{o2:20}}).id;ID.pump=put('gpump',X+94,Y+70,{on:1}).id;ID.o4=put('gtank',X+122,Y+70,{gas:{o2:10}}).id;ID.filter=put('gfilter',X+150,Y+70,{on:1,take:'o2'}).id;ID.o5=put('gtank',X+178,Y+70,{gas:{}}).id;
  ID.cell=put('fuelcell',X+202,Y+120,{on:1,mode:'always'}).id;ID.cellh=put('gtank',X+230,Y+120,{gas:{h2:90}}).id;ID.cello=put('gtank',X+248,Y+120,{gas:{o2:60}}).id;
  ID.tank=put('wtank',X+210,Y+70).id;ID.dctrl=put('dctrl',X+232,Y+70).id;ID.rack=put('drack',X+256,Y+70,{bays:[null,null,null,null]}).id;ID.recycle=put('wrecycle',X+34,Y+120,{pend:6}).id;ID.pc=put('farmpc',X+66,Y+120,{rows:[{k:'lettuce',n:5}]}).id;ID.sower=put('sower',X+94,Y+120,{inv:{},out:{},pick:'lettuce',pc:ID.pc}).id;ID.light=put('glight',X+122,Y+120).id;ID.picker=put('picker',X+150,Y+120,{out:{}}).id;ID.pot=put('watertray',X+178,Y+122,{plot:{c:'lettuce',g:.2,m:.8}}).id;
  ID.lh=put('gtank',X+122,Y+142,{gas:{h2:80}}).id;ID.liq=put('liquefier',X+150,Y+144,{on:1}).id;ID.cryo=put('cryotank',X+150,Y+180,{only:'lh2',gas:{lh2:300}}).id;S.up.pad=1;S.pos.pad=[X+190,Y+190];S.rocket='pad';W.applyPos();
  S.dataLinks=[['g'+ID.dctrl,'g'+ID.rack]];S.wires=[['base','g'+ID.solar],['g'+ID.solar,'g'+ID.bat],['g'+ID.bat,'g'+ID.rtg],['base','g'+ID.cryo]];S.pipes=[['g'+ID.tank,'g'+ID.split],['g'+ID.tank,'g'+ID.cell],['g'+ID.tank,'g'+ID.recycle]];
  const p=(a,ap,b,bp)=>['g'+ID[a]+':'+ap,'g'+ID[b]+':'+bp];S.gasPipes=[p('gasfurnace','fuel','fuel','io'),p('fuel','io','mixer','fuel'),p('mixer','h2','h2','io'),p('mixer','o2','o2','io'),p('o2','io','vent','in'),p('cell','h2','cellh','io'),p('cell','o2','cello','io'),p('split','h2','h3','io'),p('split','o2','o3','io'),p('o3','io','pump','in'),p('pump','out','o4','io'),p('o4','io','filter','in'),p('filter','out','o5','io'),p('liq','in','lh','io'),p('liq','out','cryo','io'),['g'+ID.cryo+':io','gpad:lh2']];
  S.tankw={['g'+ID.tank]:10};S.tech=Object.fromEntries(Object.keys(D.TECH).map(k=>[k,1]));delete S.reserve;S.les={};S.power=40;S.t=200;gm.paused=true;W.relayout();`;
const KIT = `const F=await import('/js/flows.js'),W0=await import('/js/world.js'),PL=await import('/js/plots.js'),go=(s,dt=.05)=>{for(let i=0;i<Math.round(s/dt);i++)M.sim(dt);U.hud();},
  all=()=>['melt','o2gen','print','lab',...Object.keys(D.MACH),...S.objs.map(o=>'g'+o.id),...Object.keys(S.hat).map(k=>'belt:'+k),...PL.spots().filter(q=>typeof q.i==='number').map(q=>'p'+q.i),...S.rooms.filter(r=>true).map(r=>'room:'+r[0]+','+r[1])];`;
const lab = code => ev(KIT + code);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  await farm(BIG, [6, 5, 'S'], things);
  await lab(`go(3)`);

  // ---- what a sign tells is what the simulation does ----
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const sums = await lab(`return {use:all().reduce((a,i)=>a+F.useNow(i),0),make:all().filter(i=>gm.LINK.has(i)).reduce((a,i)=>a+F.makeNow(i),0),useNow:gm.useNow*60,genNow:gm.genNow*60,kinds:Object.keys(gm.draws).filter(k=>gm.draws[k]>0).length}`);
  ok('what all things use together is what the base uses', [near(sums.use, sums.useNow), sums.kinds > 10], [true, true]);
  ok('and the same for what is made', near(sums.make, sums.genNow));
  ok('the batteries share what is left over or short', await lab(`const cap=D.powerCap(),b=W0.obj('g'+ID.bat);return Math.abs(F.chargeNow(b)-gm.net*60*60/cap)<1e-6&&F.chargeNow(b)<0`));
  ok('low power counts too', await lab(`S.power=6.5;gm.cut=false;go(.05);const p=gm.pace,r=[p>0&&p<.9,Math.abs(F.useNow('g'+ID.furnace)-1.5*p)<1e-6];S.power=0;S.objs.find(o=>o.id===ID.bat).e=0;gm.lampsOff=true;r.push(F.useNow('g'+ID.furnace));gm.lampsOff=false;S.power=40;gm.cut=false;go(1);return r`), [true, true, 0]);
  ok('gas goes in on one side and out on the other', await lab(`const g=k=>F.gasNow('g'+ID[k]).map(f=>[f.k,f.dir,+f.rate.toFixed(3)]);return [g('split'),g('mixer').map(q=>q.slice(0,2)),g('gasfurnace'),g('filter'),g('pump')]`),
    [[['h2', 'out', .267], ['o2', 'out', .133]], [['h2', 'in'], ['o2', 'in'], ['fuel', 'out']], [['fuel', 'in', .313]], [['o2', 'by', 1]], [['o2', 'by', 2]]]);

  // ---- one look everywhere ----
  // every amount of power and every gas flow that is on the screen outside a sign, except in sentences that explain
  const LOOSE = `const loose=el=>{const l=/\\$\\{|undefined|NaN/.test(el.textContent)?["broken text"]:[],w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);for(let t=w.nextNode();t;t=w.nextNode())if(!t.parentElement.closest('.meter,small,.note,.legend')&&(/\\d ?[kM]?W(?!h)\\b/.test(t.data)||/units?\\/(s|min)/.test(t.data)))l.push(t.data.trim());return l;};`;
  const windows = `const wins=[...S.objs.filter(o=>/^x|^g(tank|valve|pump|filter|mixer|vent)|electro|fuelcell|liquefier|cryotank|^sower|^picker|^farmpc|^farmcart/.test(o.k)).map(o=>[o.k,()=>{gm.xmId=o.id;U.panel('machine');},'machine','g'+o.id]),['dctrl',()=>{gm.devId=ID.dctrl;U.panel('digital');},'digital','g'+ID.dctrl],...[['melter','melt'],['atmo','o2gen'],['power',null],['rocket','gpad']].map(([p,i])=>[p,()=>U.panel(p),p,i])];`;
  ok('every window shows flows with the signs only, and shows its own', await lab(`${LOOSE}${windows}const N=await import('/js/units.js'),bad=[];for(const [k,open,p,id] of wins){U.panel(null);open();U.hud();const el=document.getElementById(p),m=[...el.querySelectorAll('.meter')],l=loose(el);if(l.length)bad.push([k,...l]);
    const u=id&&F.useNow(id);if(u&&!m.some(q=>q.matches('.power.in')&&q.textContent===N.powerText(u)))bad.push([k,'no power sign',u]);if(id&&F.gasNow(id).some(f=>f.rate>1e-4&&!m.some(q=>q.matches('.gas.'+f.dir)&&q.textContent===N.gasText(f.rate))))bad.push([k,'no gas sign']);if(!m.length&&!/breeder/.test(k))bad.push([k,'no sign']);}U.panel(null);return bad;`), []);
  ok('every menu does too', await lab(`${LOOSE}const bad=[],d=document.createElement('div');for(const id of [...all(),'bike']){for(const [a,b] of U.statsOf(id).rows){d.innerHTML=b;const l=loose(d);if(l.length&&a!=='Saves now')bad.push([id,a,...l]);}}return bad;`), []);
  ok('a sign says its direction, also to a screen reader', await ev(`const X=await import('/js/meter.js'),d=document.createElement('div'),f=h=>{d.innerHTML=h;const m=d.firstChild;return [m.className,m.getAttribute('aria-label'),m.textContent,[...m.children].map(e=>e.matches('.arr')?'arrow':e.matches('span')?'text':'icon').join(' ')];};return [X.useMeter(1.5),X.makeMeter(.05),X.useMeter(0),X.gasMeter('h2',2,'in'),X.gasMeter('fuel',.02,'out'),X.gasMeter('o2',1,'by'),X.balanceMeter(-3),X.storeMeter(-2)].map(f)`), [
    ['meter power in', 'Uses 1.5 kW', '1.5 kW', 'arrow icon text'], ['meter power out', 'Makes 50 W', '50 W', 'icon arrow text'], ['meter power', 'No power flows', '0 W', 'arrow icon text'],
    ['meter gas in', 'Takes in 2 units/min of hydrogen', '2 units/min', 'arrow icon text'], ['meter gas out', 'Gives out 1.2 units/h of fuel mixture', '1.2 units/h', 'icon arrow text'], ['meter gas by', 'Moves 1 unit/min of oxygen', '1 unit/min', 'arrow icon arrow text'],
    ['meter power in', 'Short, uses more than it makes: −3 kW', '−3 kW', 'arrow icon text'], ['meter power out', 'Gives 2 kW', '2 kW', 'icon arrow text']]);
  ok('the Field Guide uses them for its numbers', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),h=i=>l.find(e=>e.id===i).h;return [h('how:What uses power').includes('class="meter power in"'),l.some(e=>/undefined|NaN/.test(e.h)&&/kW|Wh/.test(e.h))]`), [true, false]);

  // ---- it fits, down to 320 wide ----
  const tight = [];
  for (const [w, h, name] of [[1440, 900, 'desktop'], [360, 740, 'phone'], [740, 360, 'landscape'], [320, 568, 'small']]) {
    await screen(w, h, w < 1000); await ev(`gm.touchy=${w < 1000}`); await zoom(2);
    tight.push(...await lab(`${windows}const bad=[];for(const [k,open,p] of wins){U.panel(null);open();U.hud();const el=document.getElementById(p),r=el.getBoundingClientRect();if(el.scrollWidth>el.clientWidth+1)bad.push(['${name}',k,'scrolls sideways']);for(const m of el.querySelectorAll('.meter')){const q=m.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))bad.push(['${name}',k,m.textContent]);}}U.panel(null);return bad;`));
    if (shots) for (const k of ['split', 'mixer', 'gasfurnace', 'furnace', 'pump', 'h3', 'vent', 'power', 'menu']) {
      await lab(k === 'power' ? `U.panel(null);U.panel('power')` : k === 'menu' ? `U.panel(null);U.openMenu('g'+ID.split)` : `U.panel(null);gm.xmId=ID.${k};U.panel('machine')`); await sleep(120); await shot(`${name}-${k}`);
    }
  }
  ok('the signs fit in every window', tight, []);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
