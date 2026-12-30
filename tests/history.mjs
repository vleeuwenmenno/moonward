// The history behind the signs for power and gas (history.js): recording, ranges, time away, the window, and that a large farm stays fast. In headless Chromium.
// node tests/history.mjs [screenshot folder]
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

// ---- a farm with one of everything ----
const BIG = [[4, 3], [5, 3], [6, 3], [7, 3], [8, 3], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5]];
const things = `const put=(k,x,y,more={})=>{const [w,h]=D.SIZE[k];const o={id:S.nid++,k,x,y,w,h,big:0,e:0,dust:0,...more};S.objs.push(o);return o;};S.nid=1;window.ID={};
  const X=${24 + 56 * 4},Y=${80 + 56 * 3};
  ID.shelter=put('shelter',120,250).id;ID.solar=put('solar',X-70,Y+120).id;ID.bat=put('bat',X-70,Y+60,{e:30}).id;ID.rtg=put('rtg',X-70,Y+20).id;
  ID.furnace=put('xfurnace',X+10,Y+14,{inv:{iron:20},out:{},prog:0}).id;ID.grinder=put('xgrinder',X+34,Y+14,{inv:{quartz:20},out:{},prog:0}).id;ID.printer=put('xprinter',X+66,Y+14,{inv:{},out:{},job:{id:'cable',t:8,n:4,done:0}}).id;ID.kitchen=put('xkitchen',X+94,Y+14,{inv:{strawberry:20},out:{},prog:0}).id;ID.gasfurnace=put('xgasfurnace',X+122,Y+14,{inv:{iron:20},out:{},prog:0}).id;
  ID.fuel=put('gtank',X+150,Y+14,{gas:{fuel:60}}).id;ID.mixer=put('gmixer',X+178,Y+14,{on:1}).id;ID.h2=put('gtank',X+210,Y+14,{gas:{h2:60}}).id;ID.o2=put('gtank',X+232,Y+14,{gas:{o2:60}}).id;ID.vent=put('gvent',X+256,Y+14).id;
  ID.h3=put('gtank',X+10,Y+70,{gas:{h2:20}}).id;ID.split=put('electrolyser',X+34,Y+70,{on:1,mode:'always',keep:0}).id;ID.o3=put('gtank',X+66,Y+70,{gas:{o2:20}}).id;ID.pump=put('gpump',X+94,Y+70,{on:1}).id;ID.o4=put('gtank',X+122,Y+70,{gas:{o2:10}}).id;ID.filter=put('gfilter',X+150,Y+70,{on:1,take:'o2'}).id;ID.o5=put('gtank',X+178,Y+70,{gas:{}}).id;
  ID.cell=put('fuelcell',X+202,Y+120,{on:1,mode:'always'}).id;ID.cellh=put('gtank',X+230,Y+120,{gas:{h2:90}}).id;ID.cello=put('gtank',X+248,Y+120,{gas:{o2:60}}).id;ID.cellw=put('wtank',X+264,Y+120).id;
  ID.tank=put('wtank',X+210,Y+70).id;ID.dctrl=put('dctrl',X+232,Y+70).id;ID.rack=put('drack',X+256,Y+70,{bays:[null,null,null,null]}).id;ID.recycle=put('wrecycle',X+34,Y+120,{pend:6}).id;ID.pc=put('farmpc',X+66,Y+120,{rows:[{k:'lettuce',n:5}]}).id;ID.sower=put('sower',X+94,Y+120,{inv:{},out:{},pick:'lettuce',pc:ID.pc}).id;ID.light=put('glight',X+122,Y+120).id;ID.picker=put('picker',X+150,Y+120,{out:{}}).id;ID.pot=put('watertray',X+178,Y+122,{plot:{c:'lettuce',g:.2,m:.8}}).id;
  ID.lh=put('gtank',X+122,Y+142,{gas:{h2:80}}).id;ID.liq=put('liquefier',X+150,Y+144,{on:1}).id;ID.cryo=put('cryotank',X+150,Y+180,{only:'lh2',gas:{lh2:300}}).id;S.up.pad=1;S.pos.pad=[X+190,Y+190];S.rocket='pad';W.applyPos();
  S.dataLinks=[['g'+ID.dctrl,'g'+ID.rack]];S.wires=[['base','g'+ID.solar],['g'+ID.solar,'g'+ID.bat],['g'+ID.bat,'g'+ID.rtg],['base','g'+ID.cryo]];S.pipes=[['g'+ID.tank,'g'+ID.split],['g'+ID.cellw,'g'+ID.cell],['g'+ID.tank,'g'+ID.recycle]];
  const p=(a,ap,b,bp)=>['g'+ID[a]+':'+ap,'g'+ID[b]+':'+bp];S.gasPipes=[p('gasfurnace','fuel','fuel','io'),p('fuel','io','mixer','fuel'),p('mixer','h2','h2','io'),p('mixer','o2','o2','io'),p('o2','io','vent','in'),p('cell','h2','cellh','io'),p('cell','o2','cello','io'),p('split','h2','h3','io'),p('split','o2','o3','io'),p('o3','io','pump','in'),p('pump','out','o4','io'),p('o4','io','filter','in'),p('filter','out','o5','io'),p('liq','in','lh','io'),p('liq','out','cryo','io'),['g'+ID.cryo+':io','gpad:lh2']];
  S.tankw={['g'+ID.tank]:10};S.tech=Object.fromEntries(Object.keys(D.TECH).map(k=>[k,1]));delete S.reserve;S.les={};S.power=40;S.t=200;gm.paused=true;W.relayout();`;
const KIT = `const F=await import('/js/flows.js'),W0=await import('/js/world.js'),PL=await import('/js/plots.js'),go=(s,dt=.05)=>{for(let i=0;i<Math.round(s/dt);i++)M.sim(dt);U.hud();},
  all=()=>['melt','o2gen','print','lab',...Object.keys(D.MACH),...S.objs.map(o=>'g'+o.id),...Object.keys(S.hat).map(k=>'belt:'+k),...PL.spots().filter(q=>typeof q.i==='number').map(q=>'p'+q.i),...S.rooms.filter(r=>true).map(r=>'room:'+r[0]+','+r[1])];`;
const lab = code => ev(KIT + code);

const H = `const Y=await import('/js/history.js'),live=(s,dt=.05)=>{for(let i=0;i<Math.round(s/dt);i++){S.power=60;M.sim(dt);M.logPower(dt);}U.hud();},avg=l=>l.reduce((a,p)=>a+p[0],0)/l.length,gnet=(k,p='io')=>'gas:g'+ID[k]+':'+p,last=(id,r,i=0)=>Y.past(id,r,i,1)[0],again=()=>{V.markPlace();gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));W0.relayout();};`;
const his = code => lab(H + code);
const near = (a, b, e = .02) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  await farm(BIG, [6, 5, 'S'], things + `delete S.pw;delete S.fl;`);

  // ---- recording ----
  await his(`live(21)`);
  const seen = await his(`const p=(k,r)=>Y.past('g'+ID[k],r,0,99),end=l=>l.at(-1);return {n:p('furnace','power').length,furnace:end(p('furnace','power')),solar:end(p('solar','power')),bat:end(p('bat','power')),h2:end(p('split','h2')),o2:end(p('split','o2')),fuel:end(p('gasfurnace','fuel')),pump:p('pump','o2')[1],now:[F.useNow('g'+ID.furnace),F.makeNow('g'+ID.solar),F.chargeNow(W0.obj('g'+ID.bat)),...F.gasNow('g'+ID.split).map(f=>f.rate)]}`);
  ok('ten entries of 2 s after 21 s', seen.n, 10);
  ok('a graph shows what the signs show, used and made apart', [near(seen.furnace[0], seen.now[0]), seen.furnace[1], near(seen.solar[1], seen.now[1]), seen.solar[0], near(seen.bat[1], -seen.now[2], .1), near(seen.h2[1], seen.now[3]), near(seen.o2[1], seen.now[4]), near(seen.fuel[0], .3125), near(seen.pump[0], 2)], [true, 0, true, 0, true, true, true, true, true]);
  ok('kinds of machines are counted as the power window counts them', await his(`return Math.abs(Y.past('kind:gfilter','power',0,1)[0][0]-gm.draws.gfilter*60)<.1`));
  ok('a fuel cell keeps what it made, and so does its kind', await his(`const a=last('g'+ID.cell,'power')[1],b=last('kind:cell','power')[1];return [a>.1,Math.abs(a-b)<1e-6]`), [true, true]);
  ok('liquid: what the liquefier makes comes into its network, and the pad and the tank keep a history', await his(`const near=(a,b)=>Math.abs(a-b)<.03,n=last(gnet('cryo'),'lh2');return [near(last('g'+ID.liq,'lh2')[1],.5),near(last('g'+ID.liq,'h2')[0],.5),near(n[0],.5),near(n[1],1),near(last('gpad','lh2')[0],1),near(last('g'+ID.cryo,'power')[0],2)]`), Array(6).fill(true));
  ok('the network of the base: what all machines use and make, and how full the batteries are', await his(`const p=last('net:base','power'),l=last('net:base','level');return [Math.abs(p[0]-gm.useNow*60)<1,Math.abs(p[1]-gm.genNow*60)<.2,l[0]>10&&l[0]<=100]`), [true, true, true]);
  ok('a gas network: what the electrolyser puts in, what the pump and the vent take out, for each network apart', await his(`const near=(a,b)=>Math.abs(a-b)<.02,h=last(gnet('h3'),'h2'),o=Y.past(gnet('o3'),'o2',0,99)[1],q=Y.past(gnet('o4'),'o2',0,99)[1],m=last(gnet('h2'),'h2');return [near(h[0],8/30),h[1],near(o[0],8/60),near(o[1],2),near(q[0],2),q[1]>.9,m[0],m[1]>.1,last(gnet('h3'),'level')[0]>15]`), [true, 0, true, true, true, true, 0, true, true]);
  ok('a thing that never did anything has no series and shows nothing flowed', await his(`return [Y.past('g'+ID.vent,'fuel',0,3)]`), [[[0, 0], [0, 0], [0, 0]]]);
  ok('the rings go round: no more than each step keeps, the newest last', await his(`S.power=80;for(let i=0;i<700;i++){if(i===690)S.objs.find(o=>o.id===ID.pump).on=0;S.power=80;for(const o of S.objs)if(o.id===ID.o3)o.gas={o2:60};else if(o.id===ID.o4)o.gas={o2:10};M.sim(1);M.logPower(1);}const l=Y.past('g'+ID.pump,'o2',0,999),k=Y.past('g'+ID.pump,'o2',1,999);S.objs.find(o=>o.id===ID.pump).on=1;return [l.length,l.at(-1)[0],Math.round(l.at(-20)[0]),k.length>=47&&k.length<=48,Math.round(k.at(-5)[0])]`), [150, 0, 2, true, 2]);

  // ---- what goes and what stays ----
  ok('picking up a machine drops its history', await his(`const id='g'+ID.pc,had=Y.past(id,'power',0,150).some(p=>p[0]>0),kept=()=>{Y.packHistory();return Object.keys(S.fl.of).some(k=>k.startsWith(id+'|'));},before=kept();S.objs=S.objs.filter(o=>o.id!==ID.pc);W0.relayout();live(3);return [had,Y.past(id,'power',0,150).some(p=>p[0]>0),before,kept()]`), [true, false, true, false]);
  // ---- in a save ----
  const kept = await his(`live(40);V.markPlace();const ids=[['g'+ID.split,'h2'],['g'+ID.furnace,'power'],['g'+ID.bat,'power'],['kind:solar','power'],['net:base','power'],['net:base','level'],[gnet('h3'),'h2'],[gnet('o4','io'),'o2'],[gnet('o4','io'),'level']],hold=()=>ids.map(([id,r])=>[0,1,2].map(i=>Y.past(id,r,i,150))),names=()=>[gnet('h3'),gnet('o4'),'net:base'].map(Y.netName),a=hold(),na=names(),nets=Y.networkCount(),series=Y.seriesCount(),had=S.fl;again();const b=hold(),off=a.map((t,k)=>Math.max(...t.map((l,i)=>l.length!==b[k][i].length?99:Math.max(0,...l.map((e,j)=>e===null||b[k][i][j]===null?e===b[k][i][j]?0:98:Math.max(...e.map((v,s)=>Math.abs(v-b[k][i][j][s])))/Math.max(1e-9,...l.map(q=>q?Math.max(...q):0)))))));
    return {v:gm.S.v,off:Math.max(...off),names:JSON.stringify(na)===JSON.stringify(names()),nets:Y.networkCount()===nets,series:Y.seriesCount()===series,twice:(V.markPlace(),JSON.stringify(gm.S.fl)===JSON.stringify(had))}`);
  ok('machines and networks have the same history after a reload, within 1.3 percent of the highest value, and the same names', { ...kept, off: kept.off < .013 }, { v: 7, off: true, names: true, nets: true, series: true, twice: true });
  ok('recording goes on after it', await his(`const n=Y.past('g'+ID.split,'h2',0,150).length;live(5);return [Y.past('g'+ID.split,'h2',0,150).length-n>=(n<150?2:0),Math.abs(last('g'+ID.split,'h2')[1]-F.gasNow('g'+ID.split)[0].rate)<.05]`), [true, true]);
  ok('a farm from before keeps the graph of its base, without the old field', await his(`const old=JSON.parse(JSON.stringify(gm.S));delete old.fl;old.pw=[[[5,3,50],[6,4,49]],[[7,1,48]],[]];old.pwa=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];const now=gm.S;gm.S=V.merge(old);W0.relayout();const r=[Y.past('net:base','power',0,9),Y.past('net:base','level',1,9),Y.past('g'+ID.split,'h2',0,9)];V.markPlace();r.push('pw' in gm.S,!!gm.S.fl);gm.S=now;W0.relayout();return r`), [[[5, 3], [6, 4]], [[48, 0]], [[0, 0], [0, 0]], false, true]);
  for (const bad of ['7', '[1,2,3]', '{}', '{n:[1,2],t:[0,0,0],nets:[],of:{}}', `{n:[5,5,5],t:[0,0,0],nets:[7,['gas',1,'g1:io'],['power',2,'zz',null]],of:{'0|power':5,'1|<b>':['1~a'],'g1|power':['x~~','8~\\u0000zz9999999'],'__proto__|power':['8~z']}}`]) ok(`a damaged history (${bad.slice(0, 40)}) does no harm`, await his(`const now=gm.S,t=JSON.parse(JSON.stringify(gm.S));t.fl=${bad};gm.S=V.merge(t);W0.relayout();live(3);U.panel(null);Y.openHistory('power|net:base');U.hud();const r=!!document.querySelector('#histinfo .ranges')&&!/NaN|undefined|<b>/.test(document.querySelector('#histinfo').innerHTML);U.panel(null);V.markPlace();gm.S=now;W0.relayout();return r`));

  const kid = await ev(`return ['g'+ID.furnace,'gas:g'+ID.h3+':io']`), mine = () => his(`return ${JSON.stringify(kid)}.map((id,i)=>[Y.past(id,i?'h2':'power',1,150).filter(p=>p&&p[0]>0).length>0,i?Y.netName(id):''])`), before = await mine();
  await reload(); await ev('gm.paused=true'); ok('and after the page is really opened again', [await mine(), before[0][0], before[1][0]], [before, true, true]);

  // ---- networks that change ----
  await farm([[6, 4], [7, 4], [8, 4]], [6, 4, 'S'], `const put=(k,x,y,more={})=>{const [w,h]=D.SIZE[k];const o={id:S.nid++,k,x,y,w,h,big:0,e:0,dust:0,...more};S.objs.push(o);return o;};S.nid=1;window.ID={};const X=${X0},Y=${Y0};
    ID.a=put('gtank',X+6,Y+8,{gas:{o2:80}}).id;ID.p=put('gpump',X+30,Y+8,{on:1}).id;ID.b=put('gtank',X+58,Y+8).id;ID.v=put('gvalve',X+82,Y+8).id;ID.c=put('gtank',X+104,Y+8).id;ID.d=put('gtank',X+128,Y+8).id;
    ID.bat=put('bat',X+20,Y+90,{e:30}).id;ID.s1=put('solar',X+50,Y+90).id;ID.bat2=put('bat',X+90,Y+90,{e:15}).id;ID.s2=put('solar',X+120,Y+90).id;S.wires=[['g'+ID.bat,'g'+ID.s1],['g'+ID.bat2,'g'+ID.s2]];
    const p=(a,ap,b,bp)=>['g'+ID[a]+':'+ap,'g'+ID[b]+':'+bp];S.gasPipes=[p('a','io','p','in'),p('p','out','b','io'),p('b','io','v','a'),p('v','b','c','io'),p('c','io','d','io')];delete S.fl;delete S.pw;S.t=200;gm.paused=true;W.relayout();`);
  ok('every network is counted apart, and a pump is on two of them', await his(`live(20);return [Y.networkCount(),last(gnet('a'),'o2').map(Math.round),last(gnet('b'),'o2').map(Math.round),last(gnet('c'),'o2'),last('net:g'+ID.s1,'power')[1]>0,last('net:g'+ID.s1,'level')[0]>0]`), [6, [0, 2], [2, 0], [0, 0], true, true]);
  ok('they have names of their own', await his(`return ['net:base','net:g'+ID.bat,'net:g'+ID.s2,gnet('a'),gnet('b'),gnet('c')].map(Y.netName)`), ['Base network', 'Grid 2', 'Grid 3', 'Gas network 1', 'Gas network 2', 'Gas network 3']);
  ok('a valve that opens joins two: the histories are added up and the larger one goes on', await his(`const G=await import('/js/gas.js'),sum=l=>l.reduce((a,p)=>a+(p?p[0]:0),0),b=sum(Y.past(gnet('b'),'o2',0,150));G.setGas(W0.obj('g'+ID.v),1);return [Y.networkCount(),Y.netName(gnet('b'))===Y.netName(gnet('d')),Math.abs(sum(Y.past(gnet('c'),'o2',0,150))-b)<.01]`), [5, true, true]);
  ok('closing it again: one side goes on, the other starts empty, and nothing is counted twice, also after fifty times', await his(`const G=await import('/js/gas.js'),sum=l=>l.reduce((a,p)=>a+(p?p[0]:0),0),v=W0.obj('g'+ID.v),both=()=>sum(Y.past(gnet('b'),'o2',0,150))+(Y.netName(gnet('b'))===Y.netName(gnet('c'))?0:sum(Y.past(gnet('c'),'o2',0,150))),was=both(),n=Y.seriesCount();for(let i=0;i<50;i++){G.setGas(v,0);Y.networkCount();G.setGas(v,1);Y.networkCount();}G.setGas(v,0);const gap=[Y.past(gnet('b'),'o2',0,150),Y.past(gnet('c'),'o2',0,150)].filter(l=>l.every(p=>p===null)).length;return [Math.abs(both()-was)<.01,gap,Y.networkCount(),Y.seriesCount()<=n+1]`), [true, 1, 6, true]);
  ok('a cable between two loose networks adds up their power and weighs how full they are', await his(`live(4);const a=last('net:g'+ID.bat,'power')[1],b=last('net:g'+ID.bat2,'power')[1],la=last('net:g'+ID.bat,'level')[0],lb=last('net:g'+ID.bat2,'level')[0];W0.regrid(()=>S.wires.push(['g'+ID.s1,'g'+ID.bat2]));const id='net:g'+ID.s2,p=last(id,'power')[1],l=last(id,'level')[0];return [Math.abs(p-a-b)<.01,Math.abs(l-(la+lb)/2)<.5,Y.netName(id)]`), [true, true, 'Grid 2']);
  ok('a cable to the base adds them to the base, and its history stays with the rooms when that is cut', await his(`live(4);const b=last('net:base','power')[1],a=last('net:g'+ID.bat,'power')[1];W0.regrid(()=>S.wires.push(['base','g'+ID.bat]));const sum=last('net:g'+ID.bat,'power')[1],one=Y.netName('net:g'+ID.bat);W0.regrid(()=>{S.wires=S.wires.filter(w=>!w.includes('base'));});return [Math.abs(sum-a-b)<.01,one,Math.abs(last('net:base','power')[1]-sum)<.01,last('net:g'+ID.bat,'power')]`), [true, 'Base network', true, null]);
  ok('what is taken away or moved out of reach takes nothing with it', await his(`live(4);const n=Y.networkCount();S.objs=S.objs.filter(o=>![ID.c,ID.d].includes(o.id));S.gasPipes=S.gasPipes.filter(l=>l.every(p=>W0.obj(p.split(':')[0])));W0.relayout();const a=Y.networkCount();const t=W0.obj('g'+ID.a);t.x+=400;W0.relayout();const far=Y.netName(gnet('a'));t.x-=400;W0.relayout();live(4);return [n-a,far,Y.netName(gnet('a')).startsWith('Gas network'),last(gnet('a'),'o2').length]`), [1, 'Network', true, 2]);
  await farm(BIG, [6, 5, 'S'], things + `delete S.fl;`); await his(`live(30)`);

  // ---- time away ----
  const away = await his(`const t0=performance.now(),n=Y.past('net:base','power',2,999).length;M.catchUp(7200);const l=Y.past('g'+ID.rtg,'power',2,150);return {ms:performance.now()-t0,added:Y.past('net:base','power',2,999).length-n,gas:Y.past(gnet('h3'),'level',2,150).slice(-55).every(p=>p[0]>0),one:l.length>=60&&l.slice(-55).every(p=>Math.abs(p[1]-12)<.01),fine:Y.past('g'+ID.rtg,'power',0,150).every(p=>Math.abs(p[1]-12)<.01)}`);
  console.log('     two hours away with one of everything:', Math.round(away.ms), 'ms');
  ok('time away fills the graphs of the base and of each thing', [away.added >= 59, away.gas, away.one, away.fine], [true, true, true, true]);
  ok('another farm starts empty', await his(`const s=gm.S;gm.S=V.fresh();const n=Y.seriesCount();gm.S=s;return n`), 0);
  await farm(BIG, [6, 5, 'S'], things+`delete S.fl;`); await his(`live(80)`);

  // ---- the window, by mouse, finger and keyboard ----
  const title = () => ev(`U.hud();const p=document.querySelector('.panel.on');return p&&[p.id,p.querySelector('.winhead h2,h2').textContent.trim(),[...p.querySelectorAll('.htabs .on')].map(b=>b.textContent.trim())[0]||'']`);
  const id = k => ev(`return 'g'+ID.${k}`), win = k => lab(`U.panel(null);U.hideCtx();gm.xmId=ID.${k};U.panel('machine')`);
  const BTN = '.panel.on [data-x="ranges:open"]';
  for (const phone of [false, true]) {
    const who = phone ? 'phone' : 'desktop', hit = phone ? tap : click;
    await screen(...(phone ? [360, 740, true] : [1440, 900, false])); await ev(`gm.touchy=${phone};S.rng=0`); await zoom(2);
    await win('split'); const sid = await id('split');
    await hit(`#mstat [data-x="hist:power|${sid}"]`); ok(`${who}: the power sign of a machine opens its history`, await title(), ['history', 'Electrolyser #' + sid.slice(1), 'Power']);
    ok(`${who}: with a line for used and one for made, words on the axis and a range that is chosen`, await ev(`const p=document.querySelector('#histinfo');return [p.querySelectorAll('.pgraph path').length,/^\\d[\\d.]* k?W$/.test(p.querySelector('.gaxis span').textContent),p.querySelector('.gaxis span:last-child').textContent,p.querySelector('.ranges button').textContent,/8 kW/.test(p.querySelector('.legend').textContent)]`), [2, true, '0 W', 'Last 1 h', true]); await shot(`history-machine-power-${who}`);
    await hit(`#histinfo [data-x="hist:h2|${sid}"]`); ok(`${who}: its gas is one press away`, await title(), ['history', 'Electrolyser #' + sid.slice(1), 'Hydrogen']); await shot(`history-machine-gas-${who}`);
    ok(`${who}: every tab has its own sign, all of the same size`, await ev(`return [...document.querySelectorAll('.htabs button')].map(b=>{const i=b.firstElementChild,r=i.getBoundingClientRect(),q=b.getBoundingClientRect();return [i.matches('img.i,svg.cloud'),r.width,r.height,Math.abs(r.top+r.height/2-q.top-q.height/2)<1]})`), Array(3).fill([true, 22, 18, true]));
    const pick = () => ev(`const l=document.querySelector('#rangelist'),b=document.querySelector('.panel.on .ranges button'),r=l?.getBoundingClientRect();return [!!l&&l.classList.contains('on'),b.getAttribute('aria-expanded'),b.textContent]`), shut = ['false', 'Last 1 h'];
    await hit(BTN); ok(`${who}: the range opens a list of seven`, [await pick(), await ev(`return document.querySelectorAll('#rangelist [role=option]').length`)], [[true, 'true', 'Last 1 h'], 7]); await shot(`history-ranges-${who}`);
    await his(`live(3)`); ok(`${who}: it stays open when the graph moves on`, (await pick())[0]);
    await hit(BTN); ok(`${who}: the same button closes it`, await pick(), [false, ...shut]);
    await hit(BTN); await hit('#histinfo .legend'); ok(`${who}: a press beside it closes the list and leaves the window`, [await pick(), (await title())[0]], [[false, ...shut], 'history']);
    await hit(BTN); await hit(`#rangelist [data-x="range:4"]`); ok(`${who}: another range, kept for this device`, [await pick(), await ev(`return [S.rng,JSON.parse(localStorage.getItem('moonfarm_preferences')).rng]`)], [[false, 'false', 'Last 2 days 12 h'], [4, 4]]); await ev(`S.rng=0`);
    await hit('#history .close, #history [data-close]'); ok(`${who}: closing it goes back to the machine`, (await title()).slice(0, 2), ['machine', 'Electrolyser #' + sid.slice(1)]);
    await ev(`U.panel(null);U.panel('power')`); await hit('#pinfo [data-x="hist:power|kind:furnace"]'); ok(`${who}: a line of the power window opens the history of that kind`, (await title()).slice(0, 2), ['history', 'Furnace']);
    await hit('#history .close, #history [data-close]'); ok(`${who}: and back`, (await title())[0], 'power'); await shot(`power-${who}`);
    const gid = await his(`const p=W0.obj('g'+ID.h3);return Y.gasNetworks().find(n=>Y.netName(n.id)===Y.netName(gnet('h3'))).id`), gname = await his(`return Y.netName('${gid}')`);
    await hit(`#pinfo [data-x="hist:h2|${gid}"]`); ok(`${who}: a gas network opens from the power window`, await title(), ['history', gname, '']); await shot(`history-network-gas-${who}`);
    await hit('#history .close, #history [data-close]'); await hit('#pinfo [data-x="hist:power|net:base"]'); ok(`${who}: and so does the power network of the base`, await title(), ['history', 'Base network', '']); await shot(`history-network-power-${who}`);
    await hit('#history .close, #history [data-close]');
    await win('split'); await hit(`#mstat [data-x="hist:power|${sid}"]`); await ev(`const e=document.querySelector('#histinfo .hnets');e.scrollIntoView({block:'end'})`); await shot(`history-jumps-${who}`);
    ok(`${who}: a machine names its networks`, await ev(`return [...document.querySelectorAll('#histinfo .hnets button')].map(b=>b.querySelector('.nname').innerText.replace(/\\s+/g,' ').replace(/\\d+/,'N'))`), ['Power Base network', 'Hydrogen outlet Gas network N', 'Oxygen outlet Gas network N']);
    ok(`${who}: in rows of one width, with a sign, what flows in and out of the network now, and an arrow`, await his(`const l=[...document.querySelectorAll('#histinfo .hnets button')],w=l.map(b=>b.getBoundingClientRect().width),now=[last('net:base','power'),last(gnet('h3'),'h2')];return [Math.max(...w)-Math.min(...w)<1&&w[0]>280,l.every(b=>b.querySelector(':scope>img.i,:scope>svg.cloud')&&b.querySelector('.chev')&&b.querySelectorAll('.nflow .meter').length===2),l[1].querySelector('.nflow').textContent]`), [true, true, '16 units/h0 units/h']);
    await hit(`#histinfo [data-x="hist:h2|gas:${sid}:h2"]`); ok(`${who}: one press goes to the network`, await title(), ['history', gname, '']);
    await hit('#history .close, #history [data-close]'); ok(`${who}: closing that goes back to the machine's history`, (await title()).slice(0, 2), ['history', 'Electrolyser #' + sid.slice(1)]);
    await hit('#history .close, #history [data-close]'); ok(`${who}: and then to its window`, (await title())[0], 'machine');
    await lab(`U.panel(null);U.openMenu('g'+ID.mixer)`); await sleep(100); await hit(`#cstat [data-x="hist:power|${await id('mixer')}"]`); ok(`${who}: the sign in a menu opens it too`, (await title()).slice(0, 2), ['history', 'Gas mixer #' + (await id('mixer')).slice(1)]);
    await hit('#history .close, #history [data-close]'); ok(`${who}: and closing that leaves nothing open`, await title(), null);
  }
  // ---- the list of ranges by keyboard, and where a window starts ----
  const press = async (key, code = key) => { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, Home: 36, End: 35, p: 80 }[key], ...(type === 'rawKeyDown' && key === 'Enter' ? { type: 'keyDown', text: '\r' } : {}) }); await sleep(60); };
  const focus = () => ev(`U.hud();const a=document.activeElement;return [a.dataset.x||a.tagName,!!document.querySelector('#rangelist.on'),U.isOn('history'),S.rng]`);
  await screen(1440, 900, false); await ev(`gm.touchy=false;S.rng=0`); await his(`Y.openHistory('power|g'+ID.split)`); await ev(`document.querySelector('${BTN}').focus()`);
  await press('Enter'); ok('keyboard: Enter opens the list at the range that is chosen', await focus(), ['range:0', true, true, 0]);
  await press('ArrowDown'); await press('ArrowDown'); await press('p'); await his(`live(3)`); ok('keyboard: the arrows walk through it, and the keys of the game do nothing', await focus(), ['range:2', true, true, 0]);
  await press('Enter'); ok('keyboard: Enter chooses and goes back to the button', await focus(), ['ranges:open', false, true, 2]);
  await press('ArrowDown'); await press('End'); ok('keyboard: an arrow opens it too, End goes to the last', await focus(), ['range:6', true, true, 2]);
  await press('Escape'); ok('keyboard: Escape closes only the list', await focus(), ['ranges:open', false, true, 2]);
  await ev(`gm.paused=false`); await click(BTN); await ev(`document.activeElement.blur()`); await press('Escape'); ok('Escape also closes only the list when nothing has the focus', (await focus()).slice(1, 3), [false, true]); await press('Escape'); ok('and the next one closes the window', (await focus())[2], false); await ev(`gm.paused=true`); await his(`Y.openHistory('power|g'+ID.split)`);
  await click(BTN); await his(`U.panel(null)`); ok('a window that closes takes the list along', await ev(`return !!document.querySelector('#rangelist.on')`), false);
  await screen(360, 740, true); ok('a history starts at the top, also when it was left further down', await his(`const e=document.querySelector('#history'),open=()=>{U.panel(null);Y.openHistory('power|g'+ID.split);U.hud();};open();e.scrollTop=999;const low=e.scrollTop;open();const second=e.scrollTop,h=e.querySelector('.winhead').getBoundingClientRect().bottom;return [low>0,second,e.querySelector('.htabs').getBoundingClientRect().top>=h]`), [true, 0, true]);
  await screen(1440, 900, false);

  // ---- the energy below the graph: a kW is a kWh in every minute, as everywhere in the game ----
  const energy = await his(`const U1=await import('/js/units.js'),base=[];let first=0;S.t=200;for(let i=0;i<18200;i++){S.power=60;for(const o of S.objs)if(o.id===ID.h3||o.id===ID.o3)o.gas={};S.tankw['g'+ID.tank]=10;M.sim(1);base.push(60-S.power);M.logPower(1);}
    const said=D.RANGES.map(([,s],j)=>{S.rng=j;return /Used ([\\d.]+ k?M?Wh), made/.exec(Y.flowGraph('g'+ID.split,'power'))?.[1];}),want=D.RANGES.map(([,s])=>U1.energyText(8*s/60));
    const off=D.RANGES.map(([,s])=>{const i=Y.tierOf(s),b=D.PW[i],l=Y.past('net:base','power',i,s/b.step),lost=Y.past('net:base','level',i,s/b.step),sum=l.reduce((a,p,k)=>a+(p[0]-p[1]+lost[k][1])*b.step/60,0),real=base.slice(-s).reduce((a,v)=>a+v,0);return Math.abs(sum-real)/Math.max(1,Math.abs(real));});S.rng=0;return {said,want,off}`);
  ok('8 kW gives the right energy in every range', energy.said, energy.want);
  ok('and what the base used, made and lost while charging is what its batteries gave', energy.off.map(v => v < .05), Array(7).fill(true));

  // ---- what is lost while charging ----
  ok('the history of a battery and its network tells what charging lost, also after loading', await his(`S.rng=0;for(const o of S.objs)if(o.k==='solar')o.dust=0;const total=(id,r,k)=>Y.past(id,r,0,30).reduce((a,p)=>a+p[k],0),b='g'+ID.bat,says=()=>/lost while charging [\\d.]+ k?Wh/.test(Y.flowGraph(b,'power'))&&/lost while charging [\\d.]+ k?Wh/.test(Y.flowGraph('net:base','power'));
    for(let i=0;i<61;i++){S.t=200;S.power=60;S.bar=S.air=1;gm.net=.1;gm.genNow=.2;gm.useNow=.1;Y.logPower(1);}
    const c=total(b,'power',0),l=total(b,'level',1),n=total('net:base','level',1),r=[c>0,Math.abs(l/c-.05)<.001,Math.abs(n-l)<.05*l,says()];V.markPlace();Y.packHistory();again();r.push(Math.abs(total(b,'level',1)/l-1)<.02,says());return r`), [true, true, true, true, true, true]);

  ok('removing the machine closes its window', await his(`Y.openHistory('power|g'+ID.grinder);const a=U.isOn('history');S.objs=S.objs.filter(o=>o.id!==ID.grinder);W0.relayout();U.hud();return [a,U.isOn('history')]`), [true, false]);

  // ---- every size ----
  const tight = [];
  for (const [w, h] of [[1440, 900], [360, 740], [740, 360], [320, 568]]) {
    await screen(w, h, w < 1000); await ev(`gm.touchy=${w < 1000}`);
    for (const [name, open] of [['power', `U.panel('power')`], ['split', `gm.xmId=ID.split;U.panel('machine')`], ['mixer', `gm.xmId=ID.mixer;U.panel('machine')`], ['history', `Y.openHistory('h2|g'+ID.split)`], ['base', `Y.openHistory('power|net:base')`]]) {
      const bad = await his(`U.panel(null);U.hideCtx();${open};U.hud();const p=document.querySelector('.panel.on'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button.meter,.ranges button,.htabs button,.hnets button')];return [p.scrollWidth>p.clientWidth+1&&'sideways',r.left<0||r.right>innerWidth+1?'outside':'',b.length?'':'no buttons',...b.filter(e=>{const q=e.getBoundingClientRect();return q.height<43.5||q.width<43.5||q.right>r.right+1}).map(e=>e.textContent)].filter(Boolean)`);
      if (bad.length) tight.push([w, name, ...bad]);
      if (w === 740) await shot(`landscape-${name}`); if (w === 320) await shot(`small-${name}`);
    }
  }
  ok('everything fits, and what can be pressed is at least 44 high and wide', tight, []);

  // ---- a large farm ----
  await screen(390, 844, true);
  const big = await his(`U.panel(null);const add=(k,n,more)=>{for(let i=0;i<n;i++){const [w,h]=D.SIZE[k];S.objs.push({id:S.nid++,k,x:300+(i%20)*24,y:260+(i/20|0)*20,w,h,big:0,e:0,dust:0,...more()});}};add('xfurnace',120,()=>({inv:{iron:999},out:{},prog:0}));add('gtank',60,()=>({gas:{o2:50}}));add('gfilter',30,()=>({on:1,take:'o2'}));add('electrolyser',20,()=>({on:1,mode:'always'}));add('solar',60,()=>({}));add('watertray',80,()=>({plot:{c:'lettuce',g:.1,m:1}}));for(const o of S.objs)if(o.k==='solar')S.wires.push(['base','g'+o.id]);
    const ts=S.objs.filter(o=>o.k==='gtank').slice(-60),fs=S.objs.filter(o=>o.k==='gfilter').slice(-30);fs.forEach((o,i)=>S.gasPipes.push(['g'+ts[i*2].id+':io','g'+o.id+':in'],['g'+o.id+':out','g'+ts[i*2+1].id+':io']));W0.relayout();for(const o of S.objs)if(o.x)gm.LINK.add('g'+o.id);
    const time=f=>{const t=performance.now();f();return performance.now()-t;},N=1200;let sim=0,log=0,worst=0;for(let i=0;i<N;i++){sim+=time(()=>M.sim(.05));const l=time(()=>M.logPower(.05));log+=l;worst=Math.max(worst,l);}
    let as=0,al=0;gm.away=true;for(let i=0;i<1200;i++){as+=time(()=>M.sim(1));al+=time(()=>M.logPower(1));}gm.away=false;for(let i=0;i<600;i++){for(const o of S.objs)if(o.k==='gtank')o.gas={o2:Math.random()*50};M.sim(15);M.logPower(15);}const bare=(()=>{const {fl,...r}=S;return JSON.stringify(r).length;})(),first=time(()=>V.markPlace()),second=time(()=>V.markPlace());live(2.1);const later=time(()=>V.markPlace()),size=JSON.stringify(S.fl).length;return {bare,first,second,later,size,nets:Y.networkCount(),things:S.objs.length,series:Y.seriesCount(),sim:sim/N,log:log/N,worst,as:as/1200,al:al/1200}`);
  console.log(`     ${big.things} things, ${big.series} series: a step takes ${big.sim.toFixed(3)} ms, recording adds ${big.log.toFixed(4)} ms on average and ${big.worst.toFixed(2)} ms at worst; away ${big.as.toFixed(3)} ms and ${big.al.toFixed(4)} ms a second`);
  console.log(`     in a save: ${big.size} characters of history for ${big.series} series and ${big.nets} networks, beside ${big.bare} for the rest; packing takes ${big.first.toFixed(1)} ms the first time, ${big.later.toFixed(1)} ms after 2 s and ${big.second.toFixed(1)} ms when nothing is new`);
  ok('the history of a large farm stays small in a save and is packed fast', [big.size < 400000, big.later < 25], [true, true]);
  ok('recording is a small part of a step on a large farm', [big.things > 350, big.log < Math.max(.1, big.sim * .15), big.al < Math.max(.1, big.as * .15)], [true, true, true]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
