// The Water saver for drip irrigation, in headless Chromium: project, print, install once, water of all eight crops in every soil, low tanks, switches, power, saving, being away, words, by mouse and finger.
// node tests/saver.mjs [screenshot folder]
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
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// the ground ignores presses for a moment after an answer about clearing
const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
// a garden bed, a deep bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut between them. crop also says whether there is a support (s: 1)
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 40, 0, crop.c === 'grapes' || crop.s ? {} : crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});S.up.potato=S.up.strawberry=S.up.herbs=S.up.carrot=S.up.tomato=S.up.grapes=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1};S.seed='tomato';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// eight crops in every soil where they fit: [place, crop, support]
const CASES = ['lettuce', 'potato', 'strawberry', 'herbs', 'carrot', 'tomato', 'grapes', 'wheat'].flatMap(k => [0, 'g3', 'g5', 'g4'].filter(i => i !== 'g4' || !['potato', 'carrot', 'grapes'].includes(k)).map(i => [i, k, k === 'grapes' || k === 'tomato' && i === 'g3' ? 1 : 0]));
// one plant from seed to harvest with drip irrigation, everything else empty and off
const GROW = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),grow=(i,k,s,o={})=>{for(const q of Q.spots()){Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});delete q.p.s;}const q=Q.spot(i);if(s)q.p.s=1;const p=Q.spot(i).p;p.c=k;S.up.drip=1;if(o.saver)S.up.drip2=1;else delete S.up.drip2;for(const t in S.tankw)S.tankw[t]=12;let used=0,refills=0,lamp=0,pipe=0,n=0,low=1,free=0;for(;p.g<1&&n<30000;n++){S.t=o.t??60;S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;for(const t in S.tankw)if(S.tankw[t]<2)S.tankw[t]+=8;const w=H.waterIn(W.tanks()),m=p.m;M.sim(.125);const d=w-H.waterIn(W.tanks());used+=d;if(p.m>m){refills++;if(!d)free++;}lamp+=(gm.wants.lamps||0)*.125;pipe+=(gm.wants.drip||0)*.125;low=Math.min(low,p.h??1,...Object.values(S.tankw));}return {s:n/8,used,refills,free,lamp:+lamp.toFixed(3),pipe:+pipe.toFixed(3),h:p.h??1,low};};`;
const DRY = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),one=(o={})=>{const p=S.plots[0];Object.assign(p,{c:'lettuce',g:0,m:0,h:1,l:1,d:1,...o.p});S.up.drip=1;S.up.drip2=1;S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=S.setbar=1;gm.genOn=false;for(const q of Q.spots())if(q.i!==0)Q.emptyPlot(q.p);M.sim(.05);gm.cut=false;return p.m>0;};`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project and recipe ----
  ok('Tier 2 after Drip irrigation, 3 field and 3 tech packs', await ev(`const t=D.TECH.drip2;return [t[0],t[1],t[3],D.costOf('drip2'),t[5]]`), ['Farming', 2, ['drip'], { sci1: 3, sci2: 3 }, 'Water saver']);
  ok('2 iron plates, 4 copper ingots and 2 wafers, once', await ev(`return [D.RECIPES.find(r=>r[0]==='drip2')[3],D.single('drip2'),D.INST.includes('drip2'),D.keeps('drip2'),D.maxN('drip2','bag')]`), [[{ ironbar: 2, copperbar: 4, wafer: 2 }], true, true, true, 1]);
  ok('optional: no mission, recipe or project asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('drip2')),D.RECIPES.filter(r=>r[3].some(c=>c.drip2)).length,G.MI.filter(m=>/water saver|drip2/i.test(m.map(String).join())).length]`), [[], 0, 0]);
  ok('it has a picture', await ev(`return D.SPR.drip2.length===8&&D.ic('drip2').includes('data:image')`));

  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `gm.touchy=${finger};S.tech={beds:1,potato:1};S.res=null;S.les={};delete S.up.drip2;S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;S.aiSide='right';W.applyPos();W.relayout();S.bag={sci1:3,sci2:3};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech')`);
    const pick = () => ev(`gm.tsel='drip2';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="drip2"]').click()`).then(() => sleep(80));
    await pick(); ok(`${who}: it waits for Drip irrigation`, await ev(`U.doX('res:drip2');return [document.querySelector('#techinfo .go').disabled,S.res,S.bag.sci1]`), [true, null, 3]);
    await ev(`S.tech.drip=1;U.hud()`); await sleep(50); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok('the basic bench takes 3 and 3 packs and finishes it', await ev(`const a=[S.res?.id,S.bag.sci1||0,S.bag.sci2||0,!!S.up.aicomp];for(let i=0;i<25*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.tech.drip2,D.known('drip2'),S.up.drip2||0,S.les.drip2]`), ['drip2', 0, 0, false, 1, true, 0, 2]);

    // ---- print and install ----
    await ev(`U.panel(null);S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 8},${Y0 + 34}];W.applyPos();W.relayout();S.mat={ironbar:4,copperbar:8,wafer:4};S.job=null;S.out={};gm.st='base';Object.assign(M.P,{x:W.PRINT.x+10,y:W.PRINT.y+20});U.panel('craft')`); await sleep(60);
    ok(`${who}: without drip irrigation installed it is not on the list`, await ev(`U.hud();return !!document.querySelector('[data-x="pick:drip2"]')`), false);
    await ev(`S.up.drip=1;U.hud()`); await hit('[data-x="pick:drip2"]'); await shot(`print-${who}`); await hit('[data-craft="drip2"]');
    ok('printing pays once, and no second one can be started', await ev(`const a=[S.job?.id,S.job?.n,{...S.mat}],o={...S.job};M.craft('drip2');const q=D.elsewhere('drip2',S.sh);for(let i=0;i<9*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}M.craft('drip2');U.hud();return [...a,q,S.out.drip2,S.job,S.mat]`), ['drip2', 1, { ironbar: 2, copperbar: 4, wafer: 2 }, true, 1, null, { ironbar: 2, copperbar: 4, wafer: 2 }]);
    ok('nor while it lies in a chest, in a crate or on a belt; without any it can', await ev(`S.out={};const tries=[()=>S.objs.push({id:60,k:'chest',x:0,y:0,w:8,h:8,items:{drip2:1}}),()=>{S.objs.pop();S.salv=[{id:1,x:0,y:0,items:{drip2:1}}];},()=>{S.salv=[];S.bits={'0,0':{k:'drip2',p:0}};},()=>{S.bits={};}],r=tries.map(f=>{f();M.craft('drip2');return !!S.job;});S.job=null;S.mat={ironbar:2,copperbar:4,wafer:2};return r`), [false, false, false, true]);
    await ev(`S.bag={drip2:1};S.up.drip=0;U.panel(null);I.startPlace('drip2')`); ok('it cannot be installed before drip irrigation', await ev(`return [S.bag.drip2,S.up.drip2||0]`), [1, 0]);
    await ev(`S.up.drip=1;U.hud()`); await hit('#bbuild'); await shot(`build-${who}`); await hit('[data-place="drip2"]');
    ok('Build installs it and uses it up', await ev(`return [S.bag.drip2||0,S.up.drip2,D.made('drip2')]`), [0, 1, 0]);
    ok('a second one is neither printed nor used up', await ev(`U.panel(null);M.craft('drip2');S.bag={drip2:1};I.startPlace('drip2');return [S.job,S.mat.ironbar,S.bag.drip2,S.up.drip2]`), [null, 2, 1, 1]);
    await ev(`S.bag={};S.les.drip2=1`);
  }
  ok('a terminal can ask for it only when it fits', await ev(`const R=await import('/js/requests.js'),f=(a,b)=>{S.up.drip=a;S.up.drip2=b;return R.askable().includes('drip2');};const r=[f(0,0),f(1,0),f(1,1)];S.up.cargo=0;S.tech.hop2=1;return [...r,R.askable().includes('hop2')]`), [false, true, false, false]);

  // ---- an extra printer, which has a list and a chosen recipe of its own ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'phone' : 'desktop', hit = finger ? tap : click;
    const extra = (recipe, inv, more = '') => garden({}, `gm.touchy=${finger};S.up.drip=S.up.drip2=S.up.cargo=S.up.hop2=0;S.tech={beds:1,drip:1,drip2:1,cargo:1,hop2:1,autop:1};S.mlinks=[];S.asks=[];S.objs.push({id:70,k:'xprinter',x:${X0 + 12},y:${Y0 + 32},w:20,h:16,inv:${JSON.stringify(inv)},out:{},inList:[],outList:[],job:null,recipe:${JSON.stringify(recipe)}});S.nid=71;S.wires=[];W.relayout();gm.LINK.add('g70');Object.assign(M.P,{x:${X0 + 40},y:${Y0 + 40}});gm.xmId=70;${more};U.panel('machine')`);
    const list = () => ev(`U.hud();return [...document.querySelectorAll('#xrec option:not([disabled])')].map(o=>o.value)`), X = `const X=await import('/js/machines.js'),o=W.obj('g70');`;
    const now = () => ev(`${X}U.hud();return [document.querySelector('#xrec').value,document.querySelector('[data-x="xprint"]').disabled,X.startXPrint(o),o.job,o.inv,o.recipe]`);
    const drip = { ironbar: 2, copperbar: 4, wafer: 2 }, hop = { ironbar: 6, talloy: 4 };
    for (const [id, first, inv] of [['drip2', 'drip', drip], ['hop2', 'cargo', hop]]) {
      await extra(id, inv);
      ok(`${who}, extra printer: ${id} is not on the list before ${first}, normal recipes are`, await list().then(l => [l.includes(id), l.includes(first), l.includes('chest'), l.includes('cable')]), [false, true, true, true]);
      ok('one that was chosen before does not start and keeps its materials', await now(), ['', true, false, null, inv, id]);
      ok('and says what is missing', (await text('#mstat')).includes(`install ${first === 'drip' ? 'drip irrigation' : 'the cargo airlock'} first`)); await shot(`extra-${id}-${who}`);
      ok('nor by itself, from the base printer or as an order', await ev(`${X}o.loop='${id}';S.mat={...o.inv};for(let i=0;i<40;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}M.craft('${id}');const r=[o.job,o.inv,S.job,S.mat,X.pressPrint(o,X.printRecipe('${id}'))];o.loop=null;return r`), [null, inv, null, inv, false]);
      await ev(`S.up.${first}=1`); ok(`with ${first} it is on the list, still chosen`, [(await list()).includes(id), await ev(`return [document.querySelector('#xrec').value,document.querySelector('[data-x="xprint"]').disabled]`)], [true, [id, false]]);
      await hit('[data-x="xprint"]'); ok('and Print pays for it once', await ev(`${X}return [o.job?.id,o.job?.n,o.inv]`), [id, 1, {}]);
      // paid for, and then the other part is gone, as in a save that was changed
      ok('a print that is paid for is finished whatever happens', await ev(`${X}S.up.${first}=0;for(let i=0;i<9*20;i++){S.power=S.core=20;gm.cut=false;gm.LINK.add('g70');M.sim(.05);U.hud();}return [o.job,o.out]`), [null, { [id]: 1 }]);
    }
    await extra('drip2', drip, `S.up.drip=1`); await hit('[data-x="xprint"]'); await ev(`S.up.drip=0;U.hud()`); await hit('[data-x="pstop"]');
    ok('Cancel gives all of it back', await ev(`${X}return [o.job,o.inv]`), [null, drip]);
    await extra('drip2', { ironbar: 8 }); await ev(`const e=document.querySelector('#xrec');e.value='chest';e.dispatchEvent(new Event('change'))`);
    await hit('[data-x="xprint"]'); ok('another recipe can be chosen and printed', await ev(`${X}return [o.recipe,o.job?.id,o.inv.ironbar]`), ['chest', 'chest', 6]);
    await extra(null, {}); ok('a new printer starts with a recipe it can make', await ev(`${X}U.hud();return !!X.xRecipeFor(o)&&D.fitsNow(o.recipe)`));
    await ev(`U.panel(null)`);
  }
  // ---- a changed save: a print or an order for a part whose first part is gone. The list leaves it out, so the window has to open on something else ----
  for (const finger of [false, true]) for (const [id, first, cost] of [['drip2', 'drip', { ironbar: 2, copperbar: 4, wafer: 2 }], ['hop2', 'cargo', { ironbar: 6, talloy: 4 }]]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = `${finger ? 'phone' : 'desktop'}, ${id} without ${first}`, hit = finger ? tap : click;
    const broken = async (where, more) => {
      await ev(`S.objs=[];W.relayout()`); // at once, so that no frame sees the network of a shelter that is gone
      await garden({}, `S.up.drip=S.up.drip2=S.up.cargo=S.up.hop2=0;S.tech={beds:1,drip:1,drip2:1,cargo:1,hop2:1};S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 8},${Y0 + 34}];S.mat={};S.out={};S.mlinks=[];S.asks=[];S.job=S.sh.job=null;S.sh.mat={};S.sh.out={};S.objs.push({id:80,k:'shelter',x:${X0 - 150},y:${Y0 + 20},w:44,h:20,e:20,dust:0});S.nid=81;${more}`);
      await reload(); await ev(`gm.touchy=${finger};gm.selR=null;document.querySelector('#modal').style.display='none';Object.assign(M.P,'${where}'==='pod'?{in:'pod',x:${X0 - 128},y:${Y0 + 36}}:{in:null,x:W.PRINT.x+10,y:W.PRINT.y+20});D.setStation('${where}');U.panel('craft');U.hud()`); await sleep(60);
    };
    const shown = () => ev(`U.hud();const q=document.querySelector('#cdet .go');return [D.station()===(gm.st==='pod'?S.sh:S),!!document.querySelector('[data-x="pick:${id}"]'),D.known(gm.selR)&&D.fitsNow(gm.selR)&&gm.selR!=='${id}',document.querySelectorAll('[data-x="pick:'+gm.selR+'"].on').length,q.textContent,q.disabled]`);
    for (const where of ['base', 'pod']) {
      const s = where === 'pod' ? 'S.sh' : 'S', job = `${s}.job={id:'${id}',t:6,done:0,n:1};`;
      await broken(where, job); ok(`${who}, ${where}: a running print does not break the window`, await shown(), [true, false, true, 1, 'Printer is busy', true]); await shot(`broken-${id}-${where}-${finger ? 'phone' : 'desktop'}`);
      await hit('[data-x="pstop"]'); ok('Cancel gives back exactly what it cost', await ev(`return [${s}.job,${s}.mat,${s}.out,S.bag]`), [null, cost, {}, {}]);
      await broken(where, job); ok('and left alone it is finished, once', await ev(`for(let i=0;i<9*20;i++){S.power=S.core=20;S.objs.find(o=>o.id===80).e=20;gm.cut=false;M.sim(.05);}U.hud();return [${s}.job,${s}.mat,${s}.out]`), [null, {}, { [id]: 1 }]);
    }
    await broken('base', `const K=await import('/js/mach-link.js');S.mlinks=[K.newLink(82,'print')];S.nid=83;S.mlinks[0].want={id:'${id}',n:1,of:1};S.mat=${JSON.stringify(cost)};`);
    // the order as it stands in the save: the simulation would take it back in its next step
    ok(`${who}: nor does an order through a data link`, await ev(`S.mlinks[0].want={id:'${id}',n:1,of:1};gm.selR=null;U.hud();return [!!document.querySelector('[data-x="pick:${id}"]'),D.fitsNow(gm.selR)&&gm.selR!=='${id}',!!document.querySelector('#cdet [data-x="pstop"]')]`), [false, true, true]);
    ok('it is taken back and nothing is paid', await ev(`for(let i=0;i<40;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [S.mlinks[0].want||null,S.job,S.mat,S.out]`), [null, null, cost, {}]);
    await ev(`U.panel(null);S.mlinks=[];S.objs=[];W.relayout()`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- all crops, all soils ----
  await garden();
  const all = await ev(`${GROW}return ${JSON.stringify(CASES)}.map(([i,k,s])=>[0,1].map(saver=>grow(i,k,s,{saver})))`);
  ok('every crop in every soil that takes it was grown', [new Set(CASES.map(c => c[1])).size, CASES.length, all.flat().every(r => r.refills > 0 && r.s < 3000)], [8, 29, true]);
  ok('without it a refill is 1 water', all.filter(([a]) => Math.abs(a.used - a.refills) > 1e-6).length, 0);
  ok('with it a refill is 0.75 water', all.filter(([, b]) => Math.abs(b.used - b.refills * .75) > 1e-6).length, 0);
  ok('time, refills, power and health stay the same', all.filter(([a, b]) => ['s', 'refills', 'lamp', 'pipe', 'h'].some(k => a[k] !== b[k])).length, 0);
  ok('no refill was free and no tank went below zero', all.flat().filter(r => r.free || r.low < 0).length, 0);
  const night = await ev(`${GROW}return [0,'g3','g5','g4'].map(i=>[0,1].map(saver=>grow(i,'tomato',0,{saver,t:D.DAY+180})))`);
  ok('at night the lamps use the same power', [night.every(([a, b]) => a.lamp > 0 && a.lamp === b.lamp && a.pipe === b.pipe && a.s === b.s), night.every(([a, b]) => Math.abs(b.used - a.used * .75) < 1e-6)], [true, true]);
  ok('watering by hand still takes 1', await ev(`S.up.drip=0;S.up.drip2=1;S.tankw={wtank:5};S.t=60;Object.assign(S.plots[0],{c:'lettuce',g:.1,m:.2,h:1});M.finish({k:'plot',i:0,seed:null});return [S.tankw.wtank,S.plots[0].m]`), [4, 1]);
  ok('and does not work with less than 1', await ev(`S.tankw={wtank:.9};Object.assign(S.plots[0],{c:'lettuce',g:.1,m:.2,h:1});M.finish({k:'plot',i:0,seed:null});return [S.tankw.wtank,S.plots[0].m]`), [.9, .2]);
  ok('it does nothing without drip irrigation', await ev(`${DRY}one();S.up.drip=0;S.tankw={wtank:5};S.plots[0].m=0;M.sim(.05);return [S.tankw.wtank,S.plots[0].m]`), [5, 0]);

  // ---- little water, more tanks ----
  await garden();
  ok('a refill needs 0.75: that much is enough, a drop less is not', await ev(`${DRY}return [.75,.74,0].map(w=>{S.tankw={wtank:w};return [one(),S.tankw.wtank];})`), [[true, 0], [false, .74], [false, 0]]);
  ok('3 water is four refills and no more', await ev(`${DRY}S.tankw={wtank:3};let n=0;for(let i=0;i<9;i++)if(one())n++;return [n,S.tankw.wtank]`), [4, 0]);
  ok('three beds share the last water in turn', await ev(`${DRY}S.tankw={wtank:1.6};for(const q of Q.spots())Object.assign(q.p,{c:'lettuce',g:0,m:0,d:1});S.power=S.core=20;S.t=60;S.up.drip=S.up.drip2=1;M.sim(.05);return [Q.spots().filter(q=>q.p.m>0).length,+S.tankw.wtank.toFixed(6)]`), [2, .1]);
  const tanks = `S.objs.push({id:50,k:'wtank',big:0,x:${X0 + 12},y:${Y0 + 34},w:14,h:16,e:0,dust:0});S.nid=51;W.relayout();`;
  ok('a tank with too little is passed over', await ev(`${tanks}${DRY}S.tankw={wtank:9,g50:9};const near=H.supplyAt(0)[0],far=near==='g50'?'wtank':'g50';S.tankw={[near]:.5,[far]:5};const a=one();return [a,S.tankw[near],S.tankw[far]]`), [true, .5, 4.25]);
  ok('separate leftovers are not added up', await ev(`${DRY}S.tankw={wtank:.5,g50:.5};return [one(),S.tankw]`), [false, { wtank: .5, g50: .5 }]);
  ok('but tanks joined by a pipe are, and stay level', await ev(`${DRY}S.pipes=[['wtank','g50']];S.tankw={wtank:.5,g50:.5};W.relayout();return [one(),S.tankw]`), [true, { wtank: .125, g50: .125 }]);

  // ---- the amount on the screen ----
  await garden();
  ok('the amount never shows more than there is, and agrees with what a refill needs', await ev(`const H=await import('/js/water.js');return [0,.004,.74,.7499,.75-1e-9,.75,.99,1,1.5,2.999,3-1e-9,8.25,11.999,12].map(w=>{S.tankw={wtank:w};const t=H.waterText(['wtank']);return [t,parseFloat(t)>=.75===H.hasWater(['wtank'],.75)];})`),
    ['0', '0', '0.74', '0.74', '0.75', '0.75', '0.99', '1', '1.5', '2.99', '3', '8.25', '11.99', '12'].map(t => [t + '/12', true]));
  ok('four refills count down in steps of 0.75', await ev(`${DRY}S.tankw={wtank:3};const l=[];for(let i=0;i<5;i++){one();l.push(H.waterText(['wtank']));}return l`), ['2.25/12', '1.5/12', '0.75/12', '0/12', '0/12']);
  ok('joined tanks show their sum, separate ones each their own', await ev(`${tanks}const H=await import('/js/water.js');S.pipes=[['wtank','g50']];S.tankw={wtank:.375,g50:.375};W.relayout();const a=H.waterText(H.supplyOf('g50'));S.pipes=[];S.tankw={wtank:.5,g50:.25};W.relayout();return [a,H.supplies().map(H.waterText)]`), ['0.75/24', ['0.5/12', '0.25/12']]);
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
    const finger = w < 1000; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden({}, `gm.touchy=${finger};S.up.tank=2;for(let i=0;i<2;i++)S.objs.push({id:60+i,k:'wtank',big:0,x:${X0 + 12},y:${Y0 + 34}+i*16,w:14,h:16,e:0,dust:0});W.relayout();S.tankw={wtank:.99,g60:.99,g61:.99}`); await sleep(80);
    ok(`${w} by ${h}: the amount fits its gauge`, await ev(`U.hud();const b=document.querySelector('[data-gz="water"]'),t=b.querySelector('b'),r=t.getBoundingClientRect(),q=b.getBoundingClientRect();const g=document.createRange();g.selectNodeContents(t);const x=g.getBoundingClientRect();return [t.textContent,x.left>=q.left+1&&x.right<=q.right-1,g.getClientRects().length]`), ['2.97', true, 1]);
    await (finger ? tap : click)('[data-gz="water"]'); await shot(`water-${w}`);
    ok('and pressing it shows the rest', await ev(`U.hud();const e=[...document.querySelectorAll('b')].find(e=>/^Water 2.97\\/144$/.test(e.textContent)&&e.getClientRects().length),r=e?.getBoundingClientRect();return !!e&&r.left>=0&&r.right<=innerWidth&&e.parentElement.textContent.includes('0.99/48 + 0.99/48 + 0.99/48')`));
    await ev(`gm.gz=null;U.hud()`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('desktop: the amount is in the line at the top', await ev(`gm.touchy=false;U.hud();const e=[...document.querySelectorAll('#hud .stat')].find(e=>e.title.startsWith('Water')),r=e.getBoundingClientRect();return [e.textContent,r.right<=innerWidth]`), ['All tanks2.97/144', true]);

  // ---- a total that is enough while no supply is: 0.5 and 0.25 apart ----
  const split = `S.up.tank=0;${tanks}S.tankw={wtank:.5,g50:.25};S.pipes=[];W.relayout();`;
  await garden({}, split);
  ok('0.5 and 0.25 apart show 0.75 in all and give no refill; joined they do', await ev(`${DRY}const all=()=>H.waterText(W.tanks()),a=[all(),one(),{...S.tankw}];S.pipes=[['wtank','g50']];W.relayout();return [...a,all(),one(),all()]`), ['0.75/24', false, { wtank: .5, g50: .25 }, '0.75/24', true, '0/24']);
  for (const w of [1440, 620]) {
    await screen(w, 900, false); await garden({}, `gm.touchy=false;${split}`);
    ok(`${w} wide: the line at the top says it is a total, and its hint lists the supplies`, await ev(`const f=()=>{U.hud();const e=[...document.querySelectorAll('#hud .stat')].find(e=>e.title.startsWith('Water')),r=e.getBoundingClientRect();return [e.textContent,e.title.trim(),r.left>=0&&r.right<=innerWidth];};const a=f();S.pipes=[['wtank','g50']];W.relayout();return [a,f()]`),
      [['All tanks0.75/24', 'Water in all tanks together. 0.5/12 + 0.25/12 in tanks that are not joined. One refill cannot combine them.', true], ['Base0.75/24', 'Water in all tanks together.', true]]);
  }
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
    await screen(w, h, true); await zoom(1.6); await garden({}, `gm.touchy=true;${split}`); await tap('[data-gz="water"]'); await shot(`apart-${w}`);
    ok(`${w} by ${h}: so does the card, and it fits on the screen`, await ev(`U.hud();const e=document.querySelector('#gcard'),r=e.getBoundingClientRect();return [e.textContent.includes('Water 0.75/24'),e.textContent.includes('0.5/12 + 0.25/12 in tanks that are not joined. One refill cannot combine them.'),r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&e.scrollWidth<=e.clientWidth]`), [true, true, true]);
    await ev(`gm.gz=null;U.hud()`);
  }
  ok('the Field Guide says the same', await ev(`const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat(),f=i=>l.find(e=>e.id===i).h;return [f('how:Water and ice').includes('0.5 in one tank and 0.25 in another without a pipe is not enough'),f('les:drip2').includes('One tank, or tanks joined by pipes, must hold all of it.')]`), [true, true]);
  await screen(1440, 900, false); await zoom(2);

  // ---- switches and power ----
  await garden();
  ok('switches: off waters nothing, sun only just by day', await ev(`${DRY}S.tankw={wtank:9};return [one({p:{d:0}}),one({p:{d:2},t:D.DAY+180}),S.tankw.wtank,one({p:{d:2}}),S.tankw.wtank]`), [false, false, 9, true, 8.25]);
  ok('without power it takes no water, as before', await ev(`${DRY}S.tankw={wtank:9};S.objs=S.objs.filter(o=>o.k!=='solar');return [one({power:0,t:D.DAY+180}),S.tankw.wtank]`), [false, 9]);
  ok('the power forecast does not change', await ev(`${DRY}S.tankw={wtank:9};const f=v=>{one({t:D.DAY+180});S.up.drip2=v;S.power=S.core=20;M.sim(.05);return [JSON.stringify(M.forecast()),gm.wants.drip];};S.power=20;const a=f(0),b=f(1);return JSON.stringify(a)===JSON.stringify(b)`));

  // ---- saving and being away ----
  await garden({ c: 'potato', g: .2, m: .5 }, `S.up.drip=S.up.drip2=1;S.tankw={wtank:7.25};S.tech.drip=S.tech.drip2=1`); await reload();
  ok('a reload keeps it, once', await ev(`return [S.v,S.up.drip2,S.tech.drip2,D.made('drip2'),D.lvl('drip2'),S.tankw.wtank<=7.25&&S.tankw.wtank>5]`), [7, 1, 1, 0, 1, true]);
  await ev(`S.up.drip2=0;S.bag={drip2:1};S.res={id:'drip2',t:5}`); await reload(); ok('and one that is not installed yet, or still studied', await ev(`return [S.bag.drip2,S.up.drip2,S.res?.id]`), [1, 0, 'drip2']);
  ok('a farm from before loads unchanged and uses 1 water', await ev(`const f=V.fresh();delete f.up.drip2;f.up={drip:1};f.tech={beds:1,potato:1,drip:1};f.tankw={wtank:9};const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),a=JSON.parse(t);S.up.drip2=g.up.drip2;const H=await import('/js/water.js');return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),g.fixes.length,H.refillWater()]`), [[], 0, 1]);
  await garden({}, `S.res=null;S.bag={}`);
  const away = v => ev(`const H=await import('/js/water.js'),Q=await import('/js/plots.js');for(const q of Q.spots()){Object.assign(Q.emptyPlot(q.p),{d:1,l:1});}Object.assign(S.plots[0],{c:'potato',g:0,m:0,h:1});S.up.drip=1;S.up.drip2=${v};S.tankw={wtank:9};S.t=30;S.power=S.core=20;gm.cut=false;S.air=S.bar=S.setbar=1;gm.genOn=false;M.catchUp(130);return [9-H.waterIn(W.tanks()),S.plots[0].g]`);
  const [plain, saved] = [await away(0), await away(1)]; ok('away: three quarters of the water for the same ripe potato', [plain[0], saved[0] === plain[0] * .75, plain[1], saved[1]], [2, true, 1, 1]);
  ok('away with little water it stops at zero and picks up nothing', await ev(`const p=S.plots[0];Object.assign(p,{c:'potato',g:0,m:0});S.t=30;S.power=S.core=20;gm.cut=false;S.tankw={wtank:1};M.catchUp(130);return [S.tankw.wtank,p.m,Math.round(p.g*100)]`), [.25, 0, 50]);

  // ---- words ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'phone' : 'desktop', hit = finger ? tap : click;
    await garden({ c: 'potato', g: .1, m: .9 }, `gm.touchy=${finger};S.up.drip=S.up.drip2=1;S.tech.drip=S.tech.drip2=1;S.les.drip2=1`);
    const says = async () => { await ev('U.hud()'); return (await text('#cstat')).replace(/ /g, ''); };
    await menu('g5', finger); const r = [(await says()).includes('Watersaver0.75waterarefill')]; await shot(`menu-${who}`);
    ok(`${who}: the menu fits on the screen`, await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`));
    await ev(`S.tankw={wtank:.5}`); r.push((await says()).includes('WatersaverNotenoughwater')); await ev(`S.tankw={wtank:9}`);
    await hit('#ctx [data-sw^="drip:"]'); await sleep(60); await ev(`run(12,()=>!M.P.cur&&!M.P.queue.length);W.obj('g5').plot.d=0;if(!gm.menuId)U.openMenu('g5')`); r.push((await says()).includes('WatersaverDripirrigationisoff'));
    await ev(`W.obj('g5').plot.d=1;S.up.drip2=0`); r.push((await says()).includes('Watersaver')); ok(`${who}: the menu of a bed says how it is doing`, r, [true, true, true, false]); await ev(`U.hideCtx();S.up.drip2=1`);
    await ev(`S.les.drip2=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='water saver';q.dispatchEvent(new Event('input'));U.hud()`); const found = await ev(`return [...document.querySelectorAll('.fgrow')].slice(0,3).map(e=>e.dataset.x.slice(8)).sort()`);
    ok(`${who}, Field Guide: search finds lesson, recipe and project`, found, ['les:drip2', 'rec:drip2', 'tech:drip2']);
    await hit('[data-x="fg:open:les:drip2"]'); await shot(`guide-${who}`); ok('the lesson is written for this device and counts as read', [(await text('#helppage')).includes(finger ? 'Press and hold' : 'Right-click'), await ev(`return S.les.drip2`)], [true, 1]);
    await hit('#helppage [data-x="fg:go:rec:drip2"]'); const page = await text('#helppage'); ok('the recipe says what it does and links to its project', [page.includes('0.75 water instead of 1'), page.includes('You have this already'), /undefined|NaN|[{}|]/.test(page), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:drip2"]')`)], [true, true, false, true]);
    ok('without drip irrigation it says what is missing, and so does the bigger hopper', await ev(`const G=await import('/js/guide.js');S.up.drip=S.up.drip2=S.up.cargo=0;const l=Object.values(G.helpBook()).flat(),f=i=>l.find(e=>e.id===i).h;return [f('rec:drip2').includes('Also needs drip irrigation installed.'),f('rec:hop2').includes('Also needs the cargo airlock installed.'),f('how:Water and ice').includes('0.75 with the Water saver')]`), [true, true, true]);
    await ev(`U.panel(null)`);
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
