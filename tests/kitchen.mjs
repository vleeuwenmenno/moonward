// The kitchen and its food, in headless Chromium: the project, every recipe, half batches, power, blackouts, full output and reloads without a crop lost or won,
// by hand, hatch, belt, data link and Keep in stock, selling the food with the rocket, being away, the window, the Field Guide and the pictures.
// node tests/kitchen.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js')${/\bW=await import/.test(code)?'':",W=await import('/js/world.js')"};const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// a controller (1), a rack (2) with one drive, the printer of the base with a data link (10), and a loose furnace (5) with one (11).
// have(items) fills the drive, all(k) counts one item everywhere, sim(seconds) lets time pass with enough power
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),X=await import('/js/machines.js'),K=await import('/js/mach-link.js'),Y=await import('/js/digital-ui.js');
S.objs.push({id:1,k:'dctrl',x:376,y:328,w:16,h:16},{id:2,k:'drack',x:400,y:336,w:16,h:16,bays:[1,null,null,null]},{id:5,k:'xfurnace',x:464,y:320,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0});
S.nid=20;S.drives={1:{tier:'disk1',items:{}}};S.nextDrive=2;S.up.printer=1;delete S.off.print;S.pos.print=[432,336];S.job=S.loop=S.res=null;S.out={};S.mat={};S.matInv=[];S.outInv=[];S.tech={digital:1,dataio:1,dlink:1,autop:1,solar:1};
S.mlinks=[K.newLink(10,'print'),K.newLink(11,'g5')];S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.craftN=1;W.applyPos();W.relayout();
const sim=(s,h=.05,p=20)=>{for(let i=0;i<Math.round(s/h);i++){S.power=p;M.sim(h);}},items=S.drives[1].items,have=o=>{Object.assign(items,o);N.relinkData();},l=S.mlinks[0],f=S.mlinks[1],fur=S.objs[2],full=o=>Object.fromEntries(Object.entries(o).filter(e=>e[1]));
const cost=D.RECIPES.find(r=>r[0]==='solar')[3][0],all=k=>(items[k]||0)+(S.mat[k]||0)+(S.out[k]||0)+(S.bag[k]||0)+(S.job?cost[k]*((S.job.n||1)-(S.job.done||0)):0),need=n=>Object.fromEntries(Object.keys(cost).map(k=>[k,cost[k]*n])),parts=Object.values(cost).reduce((a,b)=>a+b,0);sim(.1);`;

// the network above with a kitchen (7, link 13) and a terminal (4). kit, b: the kitchen and its link
const comp = net + `S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:7,k:'xkitchen',x:440,y:304,w:16,h:16});S.mlinks.push(K.newLink(13,'g7'));S.dataLinks.push(['g11','g13'],['g4','g13']);S.asks=[];S.keep=[];S.tech.stock=S.tech.asks=S.tech.kitchen=1;W.relayout();sim(.1);const t=S.objs[3],kit=S.objs[4],b=S.mlinks[2],Z=await import('/js/keep.js'),Bt=await import('/js/belts.js'),set=(k,n)=>Z.setKeep(t,k,n),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t);`;
const alone = comp + `S.mlinks=[];S.dataLinks=[];W.relayout();`;
const MAKE = [['strawberry', 'jam', 105], ['grapes', 'juice', 180], ['tomato', 'sauce', 65], ['wheat', 'flour', 36]];
const PRICE = { lettuce: 6, potato: 16, strawberry: 42, herbs: 8, carrot: 13, tomato: 26, grapes: 72, wheat: 14, apple: 28, jam: 105, juice: 180, sauce: 65, flour: 36 };
// a landing pad with a rocket on it, and the astronaut beside it
const pad = (more = '') => farm(ROOMS, WALL, `S.up.pad=1;delete S.off.pad;S.rocket='pad';S.pos.pad=[232,456];W.applyPos();W.relayout();S.hold={};S.holdInv=[];S.pad=S.go=S.flying=S.buy=0;delete S.flight;S.crate=0;S.cr=10;S.st.sold=0;gm.RK={s:'idle',t:0};Object.assign(M.P,{x:260,y:440,suit:4});${more}`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---------- definition and project ----------
  ok('only a loose machine, 16 by 16, indoors, no cable', await ev(comp + `return [!!D.MACH.kitchen,X.procOf('kitchen')===X.XDEF.xkitchen,D.SIZE.xkitchen,W.fitsOut({k:'xkitchen',x:0,y:320,w:16,h:16}),W.indoorB(kit),W.plugs(kit),gm.LINK.has('g7')]`), [false, true, [16, 16], false, true, false, true]);
  ok('6 iron plates, 3 copper ingots and 2 glass', await ev(`return D.RECIPES.find(r=>r[0]==='xkitchen')[3]`), [{ ironbar: 6, copperbar: 3, glass: 2 }]);
  ok('Tier 2 after Strawberries, 5 field and 5 tech packs', await ev(`const t=D.TECH.kitchen;return [t[0],t[1],t[3],D.costOf('kitchen'),t[5],D.gatesOf('xkitchen')]`), ['Farming', 2, ['strawberry'], { sci1: 5, sci2: 5 }, 'Kitchen', ['kitchen']]);
  ok('nothing else in the game needs it, or its food', await ev(`const l=['kitchen','xkitchen',...Object.keys(D.FOODS)];return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].some(i=>l.includes(i))),D.RECIPES.filter(r=>r[3].some(c=>l.some(i=>c[i]))).map(r=>r[0])]`), [[], []]);
  ok('3 kW, 10 seconds, 2 for 1', await ev(`const d=(await import('/js/machines.js')).XDEF.xkitchen;return [d.kw,d.t,d.need,d.make]`), [3, 10, 2, Object.fromEntries(MAKE.map(m => m.slice(0, 2)))]);
  ok('it and its food have a sprite and a name, and food can be stored', await ev(`return ['xkitchen',...Object.keys(D.FOODS)].map(k=>[!!D.SPR[k],D.ITEMN[k],D.canStore(k)])`), [[true, 'Kitchen', true], [true, 'Strawberry jam', true], [true, 'Grape juice', true], [true, 'Tomato sauce', true], [true, 'Wheat flour', true]]);
  ok('Earth buys every crop and every food, each for its price, and nothing else', await ev(`return [Object.fromEntries(D.SELLS.map(k=>[k,D.sellOf(k)])),D.ALL.filter(k=>D.BOX.hold.ok(k)).length,D.sellOf('ironbar'),D.sellOf('plantfood')]`), [PRICE, 13, 0, 0]);
  ok('food is no crop: it cannot be planted or composted', await ev(`const X=await import('/js/machines.js');return Object.keys(D.FOODS).filter(k=>D.KEYS.includes(k)||X.XDEF.xcompost.inOK(k))`), []);

  // ---------- on its own ----------
  for (const [c, f] of MAKE) ok(`2 ${c} become 1 ${f} in 10 seconds, taken when it is done`, await ev(alone + `kit.inv={${c}:5};sim(9.8);const a=[full(kit.inv),full(kit.out)];sim(.4);const c=[full(kit.inv),full(kit.out)];sim(40);return [a,c,full(kit.inv),full(kit.out)]`), [[{ [c]: 5 }, {}], [{ [c]: 3 }, { [f]: 1 }], { [c]: 1 }, { [f]: 2 }]);
  ok('it takes those four crops and nothing else', await ev(alone + `X.ensureX(kit);const i=X.xInputBox(kit);return [D.ALL.filter(k=>D.BOX[i].ok(k)).sort(),D.BOX[i].n(),D.fitN('wheat',i)]`), [['grapes', 'strawberry', 'tomato', 'wheat'], 1, 64]);
  ok('3 kW, only while it works', await ev(alone + `kit.inv={wheat:9};sim(.1);const a=+(gm.wants.kitchen*60).toFixed(6);kit.inv={wheat:1};sim(.1);const c=gm.wants.kitchen||0;kit.inv={};sim(.1);return [a,c,gm.wants.kitchen||0]`), [3, 0, 0]);
  ok('a single crop waits for one more of its kind', await ev(alone + `kit.inv={grapes:1};sim(20);const a=[X.waitsFor(kit),full(kit.inv),full(kit.out)];kit.inv={};return [...a,X.waitsFor(kit)]`), ['Waiting for 1 more grapes', { grapes: 1 }, {}, 'Waiting for strawberries, grapes, tomatoes or wheat, 2 of one kind']);
  ok('one of each kind makes nothing: a batch is 2 that match', await ev(alone + `kit.inv={strawberry:1,wheat:1,tomato:1};sim(30);return [full(kit.inv),full(kit.out)]`), [{ strawberry: 1, wheat: 1, tomato: 1 }, {}]);
  ok('full output: it waits, keeps the crops and uses no power', await ev(alone + `kit.inv={wheat:4};kit.out={flour:512};sim(30);const a=[{...kit.inv},{...kit.out},gm.wants.kitchen||0];kit.out.flour=511;sim(1);return [a,full(kit.inv),kit.out.flour]`), [[{ wheat: 4 }, { flour: 512 }, 0], { wheat: 2 }, 512]);
  ok('low power slows it down', await ev(alone + `kit.inv={wheat:9};S.power=7.5;M.sim(.05);const p=gm.pace;return [p>0&&p<1,Math.abs(kit.prog-.05*p/10)<1e-9]`), [true, true]);
  ok('the forecast counts it, like a furnace would with 3 kW', await ev(alone + `const off=(w,inv)=>{kit.inv={};fur.inv={};kit.prog=fur.prog=0;w.inv=inv;S.power=20;M.sim(.05);S.power=20;return M.forecast();};S.wires=[['g1','base']];const none=off(kit,{}),same=off(kit,{wheat:64}),kw=X.XDEF.xfurnace.kw;X.XDEF.xfurnace.kw=X.XDEF.xkitchen.kw;const g=off(fur,{iron:64}),s=x=>x.off??1e9;X.XDEF.xfurnace.kw=kw;return [s(same)<s(none),X.XDEF.xkitchen.kw,JSON.stringify(same)===JSON.stringify(g)]`), [true, 3, true]);
  ok('it can only be picked up when it is empty', await ev(alone + `const r=[];for(const [i,o] of [[{wheat:1},{}],[{},{jam:1}],[{},{}]]){kit.inv=i;kit.out=o;U.use('g7','take');r.push(S.objs.includes(kit));}return [...r,S.bag.xkitchen,S.bag.wheat||0,S.bag.jam||0]`), [true, true, false, 1, 0, 0]);

  // ---------- interrupted, and nothing lost or won ----------
  ok('a blackout only makes it wait', await ev(alone + `kit.inv={tomato:2};sim(5);const p=kit.prog;S.power=0;sim(5,.05,0);const q=[kit.prog,{...kit.inv}];sim(5.4);return [Math.abs(p-q[0])<.02,q[1],full(kit.inv),full(kit.out)]`), [true, { tomato: 2 }, {}, { sauce: 1 }]);
  ok('taking the crops out halfway gives back all of them, and the next batch starts from nothing', await ev(alone + `X.ensureX(kit);kit.inv={grapes:2};sim(6);U.xfer(X.xInputBox(kit),'bag','grapes',2);sim(.1);const a=[S.bag.grapes,kit.prog,full(kit.out)];U.xfer('bag',X.xInputBox(kit),'grapes',2);sim(9);const c=full(kit.out);sim(1.2);return [a,c,full(kit.out),full(kit.inv)]`), [[2, 0, {}], {}, { juice: 1 }, {}]);
  ok('a save in the middle of cooking goes on where it was, still as version 7', await ev(alone + `kit.inv={strawberry:3};kit.out={jam:2};sim(5);const s=V.merge(JSON.parse(JSON.stringify(S))),o=s.objs.find(q=>q.id===7),p=o.prog;gm.S=s;M.resetActors();gm.started=true;for(let i=0;i<110;i++){gm.S.power=20;M.sim(.05);}const n=gm.S.objs.find(q=>q.id===7),r=[V.VERSION,s.fixes,Math.abs(p-.5)<.02,full(n.inv),full(n.out)];gm.S=S;M.resetActors();gm.started=true;return r`), [7, [], true, { strawberry: 1 }, { jam: 3 }]);
  ok('food is saved everywhere', await ev(alone + `S.bag={jam:3};S.hold={juice:2};S.pad=360;S.drives[1].items.flour=9;const s=V.merge(JSON.parse(JSON.stringify(S)));return [s.fixes,s.bag.jam,s.hold.juice,s.pad,s.drives[1].items.flour]`), [[], 3, 2, 360, 9]);
  ok('while you are away it goes on until its output is full, and nothing is lost', await ev(alone + `kit.inv={wheat:9};kit.out={flour:510};S.power=S.core=20;M.catchUp(100);return [full(kit.inv),full(kit.out)]`), [{ wheat: 5 }, { flour: 512 }]);
  // everything counted as crops, wherever it is, through cuts in the power, a full output, reloads and different step sizes
  ok('through cuts, waits and reloads every 2 crops are 1 food', await ev(alone + `const count=()=>{const n={};for(const [c,f] of Object.entries(X.XDEF.xkitchen.make))n[c]=(kit.inv[c]||0)+2*(kit.out[f]||0);return JSON.stringify(n);};kit.inv={wheat:31,tomato:8,grapes:7,strawberry:2};kit.out={flour:505};const was=count();let bad=0,seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<400;i++){const cut=rnd()<.3,h=[.05,.25,1][Math.floor(rnd()*3)];for(let j=0;j<4;j++){S.power=cut?0:20;M.sim(h);}if(i%40===0)Object.assign(kit,JSON.parse(JSON.stringify({inv:kit.inv,out:kit.out,prog:kit.prog})));if(count()!==was)bad++;}
    return [bad,full(kit.inv),full(kit.out)]`), [0, { wheat: 17, tomato: 8, grapes: 7, strawberry: 2 }, { flour: 512 }]);

  // ---------- hatches and belts ----------
  ok('a hatch brings the four crops, one kind at a time, and takes the food', await ev(comp + `const at=()=>Bt.portAt(W.tileKey(kit.x+8,kit.y+8)),r=()=>['strawberry','grapes','tomato','wheat','lettuce','jam'].map(k=>at().room(k)),a=r();kit.inv={wheat:3};return [a,r(),at().from===kit.out]`), [[64, 64, 64, 64, 0, 0], [0, 0, 0, 61, 0, 0], true]);
  ok('a line from chest to kitchen to chest, with a power cut on the way', await ev(alone + `S.objs=[];S.wires=[];S.nid=1000;const obj=(id,k,x,y,o)=>{const [w,h]=D.SIZE[k],q={id,k,x,y,w,h,...o};S.objs.push(q);return q;},a=obj(1,'chest',368,320,{items:{wheat:21}}),m=obj(2,'xkitchen',432,320,{}),z=obj(3,'chest',488,320,{items:{}});W.relayout();const belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};};
    hat('48,40','hout',0);belt(['49,40','50,40','51,40','52,40'],0);hat('53,40','hin',0);hat('56,40','hout',0);belt(['57,40','58,40','59,40'],0);hat('60,40','hin',0);let bad=0;const on=k=>Object.values(S.bits).filter(q=>q.k===k).length,count=()=>(a.items.wheat||0)+on('wheat')+(m.inv?.wheat||0)+2*((m.out?.flour||0)+on('flour')+(z.items.flour||0));
    for(let i=0;i<220;i++){sim(1,.05,i>40&&i<60?0:20);if(count()!==21)bad++;}const r=[bad,full(a.items),full(m.inv),full(m.out),z.items,Object.keys(S.bits).length];S.belts={};S.bits={};S.hat={};S.objs=[];W.relayout();return r`), [0, {}, { wheat: 1 }, {}, { flour: 10 }, 0]);

  // ---------- data link ----------
  ok('a link offers the four', await ev(comp + `return [K.canLink('g7'),K.feeds('g7')]`), [true, MAKE.map(m => m.slice(0, 2))]);
  ok('nothing is fetched until something is chosen, then all of it is made', await ev(comp + `have({strawberry:6,wheat:6});sim(10);const a=full(items);b.feed='wheat';sim(60);return [a,full(items),full(kit.inv),full(kit.out)]`), [{ strawberry: 6, wheat: 6 }, { strawberry: 6, flour: 3 }, {}, {}]);

  // ---------- keep in stock ----------
  ok('Keep in stock makes all four, each from its own crop, up to the amount', await ev(comp + `have({strawberry:9,grapes:9,tomato:9,wheat:9});for(const k of ['jam','juice','sauce','flour'])set(k,2);sim(150);const a=[full(items),say()];sim(40);return [a,full(items),full(kit.inv),full(kit.out),full(b.got)]`), [[{ strawberry: 5, grapes: 5, tomato: 5, wheat: 5, jam: 2, juice: 2, sauce: 2, flour: 2 }, Array(4).fill('In stock')], { strawberry: 5, grapes: 5, tomato: 5, wheat: 5, jam: 2, juice: 2, sauce: 2, flour: 2 }, {}, {}, {}]);
  ok('with one crop it takes none', await ev(comp + `have({grapes:1,wheat:9});set('juice',1);sim(30);return [full(items),full(kit.inv),say()]`), [{ grapes: 1, wheat: 9 }, {}, ['No grapes in storage']]);
  ok('a kitchen with a single other crop in it, put in by hand, says that it is full', await ev(comp + `have({wheat:9});kit.inv={tomato:1};set('flour',1);sim(20);const a=[full(items),full(kit.inv),say()];kit.inv={};sim(20);return [...a,full(items),say()]`), [{ wheat: 9 }, { tomato: 1 }, ['Every kitchen is full. Take something out'], { wheat: 7, flour: 1 }, ['In stock']]);
  ok('a whole batch of another crop is cooked first', await ev(comp + `have({wheat:9});kit.inv={tomato:2};set('flour',1);sim(40);return [items.wheat,items.flour,full(kit.inv),(kit.out.sauce||0)+(items.sauce||0)]`), [7, 1, {}, 1]);

  // ---------- selling ----------
  await pad(`S.bag={${Object.keys(PRICE).map((k, i) => `${k}:${i % 3 + 1}`).join(',')},ironbar:5,plantfood:2}`);
  const all = Object.keys(PRICE).reduce((a, k, i) => a + PRICE[k] * (i % 3 + 1), 0);
  ok('the pad takes every crop and every food aboard, for exactly its price, and leaves the rest', await ev(`M.addTask({k:'pad'});run(20,()=>S.pad);return [S.pad,S.st.sold,S.hold,D.SELLS.filter(k=>S.bag[k]),S.bag.ironbar,S.bag.plantfood]`), [all, 25, Object.fromEntries(Object.keys(PRICE).map((k, i) => [k, i % 3 + 1])), [], 5, 2]);
  ok('pressing it again counts nothing twice', await ev(`M.addTask({k:'pad'});run(5);return [S.pad,S.st.sold]`), [all, 25]);
  ok('the rocket pays when it lands, once', await ev(`S.go=1;run(3);const a=[S.cr,S.pad,S.flying];run(20);const c=[S.cr,S.pad,S.flying,gm.RK.s,Object.values(S.hold).some(v=>v>0)];run(25);return [a,c,S.cr]`), [[10, 0, all], [10 + all, 0, 0, 'idle', false], 10 + all]);
  for (const [, f, price] of MAKE) {
    await pad(`S.bag={${f}:7}`);
    ok(`${f}: into the hold and back, part of it`, await ev(`U.xfer('bag','hold','${f}',7);const a=[S.pad,S.st.sold];U.xfer('hold','bag','${f}',3);const c=[S.pad,S.st.sold,S.bag.${f},S.hold.${f}];S.go=1;U.xfer('hold','bag','${f}',4);return [a,c,S.pad,S.st.sold,S.go,S.bag.${f}]`), [[7 * price, 7], [4 * price, 4, 3, 4], 0, 0, 0, 7]);
  }
  await pad(`S.bag={jam:2,juice:1,wheat:1}`);
  ok('a launch while you are away pays the same', await ev(`M.addTask({k:'pad'});run(20,()=>S.pad);S.go=1;M.catchUp(60);const a=S.cr;M.catchUp(60);return [a,S.cr,S.pad,Object.keys(S.hold).length]`), [10 + 210 + 180 + 14, 10 + 210 + 180 + 14, 0, 0]);
  await pad(`S.hold={jam:2};S.pad=210;S.go=1`);
  ok('and so does one that was in the air in a save', await ev(`run(3);const s=V.merge(JSON.parse(JSON.stringify(S))),f=s.flying;gm.S=s;M.resetActors();gm.started=true;M.catchUp(60);const r=[f,gm.S.cr,gm.S.flying];gm.S=S;M.resetActors();gm.started=true;return r`), [210, 220, 0]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await pad(`S.bag={ironbar:3};gm.touchy=${finger};U.panel('rocket');U.hud()`); await sleep(80);
    ok(`${who}: with nothing to sell there is no Load all`, await ev(`return !!document.querySelector('#rocket [data-x="loadall"]')`), false);
    await ev(`S.bag={jam:3,flour:2,lettuce:1,ironbar:3};U.hud()`); await sleep(50); await hit('#rocket [data-x="loadall"]');
    ok(`${who}: Load all loads food and crops`, await ev(`return [S.pad,S.bag.jam||0,S.bag.flour||0,S.bag.lettuce||0,S.bag.ironbar]`), [3 * 105 + 2 * 36 + 6, 0, 0, 0, 3]); await shot(`rocket-${who}`);
    await ev(`U.panel(null)`);
  }

  // ---------- the project, by mouse and finger ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await farm(ROOMS, WALL, `S.tech={beds:1,potato:1};S.res=null;S.les={};S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;W.applyPos();W.relayout();S.bag={sci1:5,sci2:5};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    await ev(`gm.tsel='kitchen';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="kitchen"]').click()`); await sleep(80);
    ok(`${who}: Kitchen waits for Strawberries`, await ev(`return [document.querySelector('#techinfo .go').disabled,D.known('xkitchen')]`), [true, false]);
    await ev(`S.tech.strawberry=1;U.hud()`); await sleep(50); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok(`${who}: it takes 5 field and 5 tech packs, and brings the recipe and the lesson`, await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<60*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,D.known('xkitchen'),S.les.kitchen]`), ['kitchen', 0, 0, true, 2]);
    await ev(`U.panel(null)`);
  }

  // ---------- the window ----------
  for (const [w, h, finger] of [[1440, 900, false], [390, 844, true], [320, 568, true], [844, 390, true]]) {
    await screen(w, h, finger); const hit = finger ? tap : click, who = `${w}x${h}`, p = () => text('#mstat p');
    await ev(comp + `S.bag={strawberry:5,lettuce:4};S.inv=[];M.P.x=448;M.P.y=330;gm.touchy=${finger};gm.xmId=7;U.panel('machine');U.hud();`); await sleep(80);
    ok(`${who}: the window says what it takes, and offers the four to keep making`, [await text('#mtitle'), await p(), await ev(`return [...document.querySelectorAll('[data-x^="mlfeed:"]')].map(e=>e.textContent)`)], ['Kitchen #7', 'Waiting for strawberries, grapes, tomatoes or wheat, 2 of one kind', ['Nothing', 'Strawberry jam', 'Grape juice', 'Tomato sauce', 'Wheat flour']]);
    ok(`${who}: and fits the screen`, await ev(`const q=document.querySelector('#machine'),r=q.getBoundingClientRect();return [r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5,[...q.querySelectorAll('button,p')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().right>r.right+.5||e.scrollWidth>e.clientWidth+1&&e.tagName==='P')).map(e=>e.textContent)]`), [true, []]);
    await shot(`empty-${who}`); await hit('[data-x="xfeed"]');
    ok(`${who}: Add all brings what it can use`, await ev(`S.power=20;run(.2);const o=S.objs[4];return [o.inv,S.bag.strawberry||0,S.bag.lettuce]`), [{ strawberry: 5 }, 0, 4]);
    ok(`${who}: and it says what it does`, await p(), 'Making strawberry jam'); await shot(`works-${who}`);
    await ev(`const o=S.objs[4];for(let i=0;i<21*20;i++){S.power=20;M.sim(.05);}S.mlinks[2].send=0;U.hud()`);
    ok(`${who}: what is left waits for one more`, await p(), 'Waiting for 1 more strawberry');
    await ev(`S.objs[4].out={jam:2};U.hud()`); await sleep(50); await hit('[data-x="xoutbag"]'); ok(`${who}: Take all`, await ev(`return S.bag.jam`), 2);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('the power window and its menu name it', await ev(comp + `kit.inv={wheat:9};sim(.2);U.panel('power');U.hud();const p=document.querySelector('#pinfo').textContent;U.panel(null);return [/Kitchen.*3/.test(p),JSON.stringify(U.statsOf('g7')).includes('Making wheat flour')]`), [true, true]);

  // the kitchen as it stands in the base: working, and without power
  await ev(comp + `kit.inv={wheat:40};S.objs.push({id:8,k:'xkitchen',x:416,y:304,w:16,h:16,inv:{},out:{},prog:0});W.relayout();gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=320-gm.VH/2;U.panel(null);sim(1);`); await sleep(150); await shot('world');
  await ev(`S.drives={};S.mlinks=[];S.dataLinks=[];S.asks=[];S.keep=[];S.wires=[];S.objs=[];W.relayout()`);

  // ---------- words ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'phone' : 'desktop';
    await ev(`S.tech.kitchen=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));U.panel('help');U.hud()`); await sleep(100);
    for (const [q, title, word] of [['kitchen', 'Kitchen', '3 kW'], ['strawberry jam', 'Strawberry jam', '105 coins'], ['grape juice', 'Grape juice', '180 coins'], ['tomato sauce', 'Tomato sauce', '65 coins'], ['wheat flour', 'Wheat flour', '36 coins'], ['cooking food', 'Kitchen and food', '105']]) {
      ok(`${who}: the Field Guide finds "${q}"`, await ev(`const e=document.querySelector('#helpq');e.value='${q}';e.dispatchEvent(new Event('input'));const f=document.querySelector('#helplist .fgrow');f?.click();await new Promise(r=>setTimeout(r,80));const t=document.querySelector('#helppage').innerText;return [t.includes('${title}'),t.includes('${word}'),/undefined|NaN/.test(t)]`), [true, true, false]);
      await shot(`guide-${q.replace(' ', '-')}-${who}`); await ev(`document.querySelector('#helppage [data-x="helpback"]')?.click()`);
    }
    await ev(`U.panel(null)`);
  }
} catch (e) { failed++; console.log('FAIL', e.stack); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
