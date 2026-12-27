// The Seed table, in headless Chromium: 1 crop into 3 seeds, a full output, power, hatches, data links, Keep in stock, saving, a line with a sower for 8 hours, the window by mouse and finger, and a crop that is added later.
// node tests/seed-table.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let wheat = false; // the last part adds a crop to CROPS, as a later version will, without changing a file
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    let body = readFileSync(f);
    if (wheat && p === '/js/data.js') { const s = String(body), row = 'vine:1},apple:'; if (s.split(row).length !== 2) throw Error('CROPS has changed'); body = s.replace(row, "vine:1},wheat:{n:'Wheat',cost:3,sell:9,time:100},apple:"); }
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
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// the ground ignores presses for a moment after an answer about clearing
const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`);
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await settle();
  await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const PLACES = [[0, 'p0', 'garden bed'], ['g3', 'g3', 'slim planter'], ['g5', 'g5', 'deep bed']];
// a garden bed, a deep bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut between them. crop also says whether there is a support (s: 1)
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 8}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 40, 0, crop.c === 'grapes' || crop.s ? {} : crop)}${plant(5, 'deepbed', X0 + 84, Y0 + 8, 0, crop)}Object.assign(M.P,{x:${X0 + 76},y:${Y0 + 32}});S.up.potato=S.up.strawberry=S.up.herbs=S.up.carrot=S.up.tomato=S.up.grapes=1;S.tech={beds:1,potato:1,carrot:1,strawberry:1,tomato:1,grapes:1};S.seed='tomato';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
const plot = i => ev(`const p=(await import('/js/plots.js')).spot(${JSON.stringify(i)}).p;return {...p}`);
// what must not change; the garden itself goes on while the test looks
const calm = ({ c, g, l, d }) => [c, Math.round(g * 10), l, d];
const change = (i, o) => ev(`Object.assign((await import('/js/plots.js')).spot(${JSON.stringify(i)}).p,${JSON.stringify(o)})`);
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
const ctxText = () => ev(`const c=document.querySelector('#ctx');return c.style.display==='none'?'':c.querySelector('.ask')?.textContent||'menu'`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  await settle();
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const RUN = `const Q=await import('/js/plots.js'),go=(sec,o={})=>{for(let n=0;n<sec*4;n++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=S.setbar=o.air??1;gm.genOn=false;if(o.water!==0)for(const s of Q.spots())if(s.p.m<=0)s.p.m=1;M.sim(.25);}gm.cut=false;},ripe=(p,o)=>{let n=0;for(;p.g<1&&n<9000;n+=.25)go(.25,o);return Math.round(n);};`;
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


// the network above with a Seed table (7, link 13) and a terminal (4). table, b: the table and its link
const seed = net + `S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:7,k:'xseed',x:440,y:304,w:16,h:16});S.mlinks.push(K.newLink(13,'g7'));S.dataLinks.push(['g11','g13'],['g4','g13']);S.asks=[];S.keep=[];S.tech.stock=S.tech.asks=S.tech.collectSeeds=1;W.relayout();sim(.1);const t=S.objs[3],table=S.objs[4],b=S.mlinks[2],Z=await import('/js/keep.js'),Bt=await import('/js/belts.js'),set=(k,n)=>Z.setKeep(t,k,n),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t);`;
const alone = seed + `S.mlinks=[];S.dataLinks=[];W.relayout();`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---------- definition ----------
  ok('only a loose machine, 16 by 16, indoors, 4 iron plates and 2 copper ingots', await ev(seed + `return [!!D.MACH.seed,X.procOf('seed')===X.XDEF.xseed,D.SIZE.xseed,D.RECIPES.find(r=>r[0]==='xseed')[3],W.fitsOut({k:'xseed',x:0,y:320,w:16,h:16}),W.indoorB(table),W.plugs(table),gm.LINK.has('g7')]`), [false, true, [16, 16], [{ ironbar: 4, copperbar: 2 }], false, true, false, true]);
  ok('it comes with Collect seeds, and every item table knows it', await ev(`return [D.gatesOf('xseed'),D.PART.xseed,D.ITEMN.xseed,D.maxN('xseed','x'),D.canPlace('xseed'),D.canStore('xseed'),!!D.SPR.xseed,!!D.INFO.xseed,D.RECIPES.some(r=>r[3].some(c=>c.xseed))]`), [['collectSeeds'], 'Seed table', 'Seed table', 1, true, true, true, true, false]);
  ok('every crop goes in and gives its own seeds, 3 at a time', await ev(`const X=await import('/js/machines.js'),d=X.XDEF.xseed;return [D.KEYS.every(k=>d.make[k]===D.seedOf(k)&&d.inOK(k)),D.SEEDS.some(k=>d.inOK(k)),X.givesOf(d),['furnace','grinder','press','centrifuge','compost'].map(k=>X.givesOf(X.procOf(k)))]`), [true, false, 3, [1, 1, 1, 1, 1]]);

  // ---------- on its own ----------
  ok('1 becomes 3 in 8 seconds, taken when it is done', await ev(alone + `table.inv={potato:2};sim(7.8);const a=[full(table.inv),full(table.out)];sim(.4);const c=[full(table.inv),full(table.out)];sim(20);return [a,c,full(table.inv),full(table.out)]`), [[{ potato: 2 }, {}], [{ potato: 1 }, { seedPotato: 3 }], {}, { seedPotato: 6 }]);
  ok('1 kW, only while it works', await ev(alone + `table.inv={potato:9};sim(.1);const a=+(gm.wants.seed*60).toFixed(6);table.inv={};sim(.1);return [a,gm.wants.seed||0]`), [1, 0]);
  ok('room for only 2 of the 3: it waits, keeps the crop and uses no power', await ev(alone + `table.inv={potato:2};table.out={seedPotato:510};sim(30);const a=[{...table.inv},{...table.out},gm.wants.seed||0];table.out.seedPotato=509;sim(1);return [a,full(table.inv),table.out.seedPotato]`), [[{ potato: 2 }, { seedPotato: 510 }, 0], { potato: 1 }, 512]);
  ok('the slots can be full of something else', await ev(alone + `table.inv={potato:1};table.out={seedLettuce:512};sim(20);const a=full(table.out);table.out={seedLettuce:448};sim(1);return [a,full(table.out)]`), [{ seedLettuce: 512 }, { seedLettuce: 448, seedPotato: 3 }]);
  ok('a blackout only makes it wait', await ev(alone + `table.inv={potato:1};sim(4);const p=table.prog;S.power=0;sim(5,.05,0);const q=table.prog;sim(4.4);return [Math.abs(p-q)<.02,full(table.inv),full(table.out)]`), [true, {}, { seedPotato: 3 }]);
  ok('low power slows it down', await ev(alone + `table.inv={potato:9};S.power=4.5;M.sim(.05);const p=gm.pace;return [p>0&&p<1,Math.abs(table.prog-.05*p/8)<1e-9]`), [true, true]);
  ok('it can only be picked up when it is empty', await ev(alone + `const r=[];for(const [i,o] of [[{potato:1},{}],[{},{seedPotato:1}],[{},{}]]){table.inv=i;table.out=o;U.use('g7','take');r.push(S.objs.includes(table));}return [...r,S.bag.xseed]`), [true, true, false, 1]);
  ok('8 hours away: every crop became 3 seeds, until there was no room for 3', await ev(alone + `table.inv={potato:64};table.out={seedPotato:400};S.power=S.core=20;S.objs.push({id:30,k:'rtg',big:1,x:560,y:420,w:24,h:16,e:0,dust:0});S.wires.push(['base','g30']);W.relayout();M.catchUp(28800);return [full(table.inv),full(table.out),(64-table.inv.potato)*3===table.out.seedPotato-400]`), [{ potato: 27 }, { seedPotato: 511 }, true]);

  // ---------- hatches, data link, storage and Keep in stock ----------
  ok('a hatch brings crops, one kind at a time, and takes the seeds', await ev(seed + `const at=()=>Bt.portAt(W.tileKey(table.x+8,table.y+8)),r=()=>['lettuce','potato','iron','seedPotato'].map(k=>at().room(k)),a=[r(),at().why];table.inv={potato:60};return [...a,r(),at().from===table.out]`), [[64, 64, 0, 0], '', [0, 4, 0, 0], true]);
  ok('Keep making takes one crop from the storage and stores all three seeds of each', await ev(seed + `have({lettuce:6,potato:4});sim(15);const a=full(items);b.feed='potato';sim(60);return [K.feeds('g7').length===D.KEYS.length,a,full(items),full(table.inv),full(table.out)]`), [true, { lettuce: 6, potato: 4 }, { lettuce: 6, seedPotato: 12 }, {}, {}]);
  ok('with Auto-store off they stay in the table', await ev(seed + `have({potato:2});b.send=0;b.feed='potato';sim(40);return [full(items),full(table.out)]`), [{}, { seedPotato: 6 }]);
  ok('Keep in stock counts three for each crop: no crop too many', await ev(seed + `have({lettuce:20});set('seedLettuce',6);let most=0;for(let i=0;i<900;i++){sim(.1);most=Math.max(most,20-(items.lettuce||0));}return [full(items),full(table.inv),full(table.out),most,say(),Z.stepOf('seedLettuce')]`), [{ lettuce: 18, seedLettuce: 6 }, {}, {}, 2, ['In stock'], 3]);
  ok('an amount between two batches is rounded up', await ev(seed + `have({lettuce:20});set('seedLettuce',7);sim(90);return [full(items),say()]`), [{ lettuce: 17, seedLettuce: 9 }, ['In stock']]);
  ok('also with Auto-store off, and what was made before stays in the table', await ev(seed + `b.send=0;table.out={seedLettuce:2};have({lettuce:9});set('seedLettuce',6);sim(60);return [full(items),full(table.out)]`), [{ lettuce: 7, seedLettuce: 6 }, { seedLettuce: 2 }]);
  ok('with Auto-store off every piece of work counts as 3 on the way and 3 to send, so never a crop too many leaves the storage', await ev(seed + `b.send=0;have({lettuce:20});set('seedLettuce',6);let most=0,due=0,odd=0;for(let i=0;i<900;i++){const was=b.due?.seedLettuce||0;sim(.1);const d=b.due?.seedLettuce||0;if(d>was&&d-was<2)odd++;due=Math.max(due,d);most=Math.max(most,20-(items.lettuce||0));}return [full(items),full(table.inv),full(table.out),full(b.got),b.due??null,most,due>=2&&due<=6,odd,say()]`), [{ lettuce: 18, seedLettuce: 6 }, {}, {}, {}, null, 2, true, 0, ['In stock']]);
  ok('one finished piece of work owes the storage 3', await ev(seed + `b.send=0;b.got={lettuce:2};K.machineDone('g7','lettuce',1,'seedLettuce',3);const a=[{...b.got},{...b.due}];K.machineDone('g7','lettuce',1,'seedLettuce',3);K.machineDone('g7','lettuce',1,'seedLettuce',3);const r=[a,{...b.got},{...b.due}];b.got={};delete b.due;return r`), [[{ lettuce: 1 }, { seedLettuce: 3 }], {}, { seedLettuce: 6 }]);
  ok('with Auto-store off a crop put in by hand gives seeds that stay in the table', await ev(seed + `b.send=0;table.inv={lettuce:1};have({lettuce:9});set('seedLettuce',6);sim(90);return [full(items),full(table.inv),full(table.out),say()]`), [{ lettuce: 7, seedLettuce: 6 }, {}, { seedLettuce: 3 }, ['In stock']]);
  ok('with a table without room for three it says so, and no crop leaves the storage', await ev(seed + `b.send=0;table.out={seedLettuce:510};have({lettuce:9});set('seedLettuce',6);sim(20);return [full(items),say()]`), [{ lettuce: 9 }, ['Every seed table is full. Take something out']]);
  ok('without crops it waits', await ev(seed + `have({potato:9});set('seedLettuce',3);sim(20);return [full(items),say()]`), [{ potato: 9 }, ['No lettuce in storage']]);
  ok('a full storage loses nothing', await ev(seed + `have({ice:1021,lettuce:3});b.feed='lettuce';sim(200);const c=(items.lettuce||0)+(table.inv.lettuce||0),s=(items.seedLettuce||0)+(table.out.seedLettuce||0);return [c*3+s,Object.values(items).reduce((x,y)=>x+y,0)<=1024]`), [9, true]);
  ok('a random farm: crops and seeds always add up, and it comes to rest', await ev(seed + `let z=77;const rnd=n=>(z=(z*1103515245+12345)%2147483648)%n,sum=()=>[items,table.inv,table.out].reduce((a,l)=>a+(l.lettuce||0)*3+(l.seedLettuce||0),0);have({lettuce:200});let out=0,bad=0;for(let i=0;i<250;i++){const q=rnd(6);if(q<2)set('seedLettuce',rnd(40));else if(q===2)out+=N.take(N.netOf(t),'seedLettuce',1+rnd(5));else if(q===3)b.send=b.send?0:1;else if(q===4)sim(4,.05,0);else if(S.keep[0])Z.pauseKeep(S.keep[0].id);sim(1+rnd(9));if(sum()+out!==600)bad++;}if(S.keep[0])delete S.keep[0].off;else set('seedLettuce',5);b.send=1;sim(400);return [bad,full(table.inv),full(table.out),(items.seedLettuce||0)>=S.keep[0].n]`), [0, {}, {}, true]);
  ok('a reload goes on where it was', await ev(seed + `b.feed='potato';table.inv={potato:3};table.out={seedPotato:5};table.prog=.5;b.due={seedPotato:3};const s=V.merge(JSON.parse(JSON.stringify(S))),o=s.objs.find(q=>q.id===7);return [s.v,s.fixes,o.inv,o.out,o.prog,s.mlinks[2].feed,s.mlinks[2].due]`), [7, [], { potato: 3 }, { seedPotato: 5 }, .5, 'potato', { seedPotato: 3 }]);

  // ---------- a line: a chest with crops, the table, and a sower that plants its seeds ----------
  const PX = X0 + 72, PY = Y0 + 20;
  const line = `for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,collectSeeds:1};delete S.sowLeft;S.st.plant=S.st.harvest=0;S.cr=77;
    {const [kx,ky]=W.tileKey(${X0 + 28},${Y0 + 28}).split(',').map(Number),T=(x,y=0)=>(kx+x)+','+(ky+y),r=x=>W.tileRect(T(x));
    S.objs.push({id:11,k:'chest',x:r(0).x-8,y:r(0).y-1,w:16,h:10,items:{lettuce:900}},{id:7,k:'xseed',x:r(4).x,y:r(4).y-4,w:16,h:16,inv:{},out:{},prog:0},{id:9,k:'sower',x:r(9).x,y:r(9).y-4,w:16,h:16,pick:'lettuce',inv:{},left:{}});
    for(const [x,t] of [[1,'hout'],[2,0],[3,'hin'],[6,'hout'],[7,0],[8,'hin']]){S.belts[T(x)]=0;if(t)S.hat[T(x)]={t,c:0};}}
    for(let i=0;i<8;i++)S.objs.push({id:100+i,k:'pot',x:${X0 + 56}+i%4*8,y:${Y0}+(i/4|0)*8,w:8,h:8,plot:{c:null,g:0,m:1}});S.objs.push({id:120,k:'gshelf',x:${X0 + 56},y:${Y0 + 44},w:24,h:8,plot:{c:null,g:0,m:1}});S.objs.push({id:12,k:'picker',x:${X0 + 88},y:${Y0},w:16,h:16,out:{}});
    for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true});for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 80},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}S.nid=400;W.relayout();`;
  const SUM = `const full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),value=()=>{let v=0;const add=(k,n)=>{if(k==='lettuce')v+=n*3;if(k==='seedLettuce')v+=n;};for(const o of S.objs)for(const l of [o.inv,o.out,o.items])for(const k in l||{})add(k,l[k]);for(const b of Object.values(S.bits))add(b.k,1);return v+(W.obj('g9').left.lettuce||0)+S.st.plant-S.st.harvest*3;};`;
  await farm(ROOMS, WALL, line); await zoom(2); await ev(`gm.panned=true;gm.camX=${X0 + 56}-gm.VW/2;gm.camY=${Y0 + 20}-gm.VH/2;run(20)`); await sleep(100); await shot('line');
  await farm(ROOMS, WALL, line); const away = await ev(SUM + `const a=value();M.catchUp(28800);return [value()-a,S.cr,S.st.harvest,S.st.plant,full(W.obj('g9').inv),W.obj('g9').left]`);
  await farm(ROOMS, WALL, line); const home = await ev(SUM + `const a=value();let bad=0;for(let i=0;i<288000;i++){S.bar=S.air=1;S.power=S.core=20;M.sim(.1);if(i%5000===0&&value()!==a)bad++;}return [bad+Math.abs(value()-a),S.cr,S.st.harvest,S.st.plant]`);
  console.log(`     8 hours: ${away[2]} harvested and ${away[3]} planted away, ${home[2]} and ${home[3]} at home`);
  ok('8 hours, at home and away: nothing lost or doubled, no coins, and the sower ran on seeds alone', [away[0], away[1], home[0], home[1], away[3] > 500, Math.abs(away[2] / home[2] - 1) < .03, Object.keys(away[4]).filter(k => k !== 'seedLettuce'), away[5]], [0, 77, 0, 77, true, true, [], {}]);

  // ---------- the window, by mouse and finger ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop', p = () => text('#mstat p');
    await ev(seed + `S.up.potato=1;S.bag={potato:5,seedLettuce:2,iron:1};S.inv=[];M.P.x=448;M.P.y=330;gm.xmId=7;U.panel('machine');U.hud();`); await sleep(80);
    ok(`${who}: the window waits for a crop, without anything to choose`, [await text('#mtitle'), await p(), await ev(`return document.querySelectorAll('[data-x^="xpick:"]').length`)], ['Seed table #7', 'Waiting for any crop, one at a time', 0]);
    await hit('[data-x="xfeed"]'); ok('Add all brings the crop and leaves the rest', await ev(`S.power=20;run(.2);const o=S.objs[4];return [o.inv,S.bag.potato||0,S.bag.seedLettuce]`), [{ potato: 5 }, 0, 2]);
    ok('and it says what it does', await p(), 'Making 3 potato seeds, 1 kW'); await shot(`table-${who}`);
    await ev(`const o=S.objs[4];S.mlinks=[];S.dataLinks=[];o.out={seedPotato:511};o.inv={potato:1};U.hud()`); ok('or that it is full, also with room for one', await p(), 'Output is full. Take something out');
    await ev(`const o=S.objs[4];o.out={seedPotato:6};o.inv={};U.hud()`); await hit('[data-x="xoutbag"]'); ok('Take all brings the seeds to the backpack', await ev(`return [S.bag.seedPotato,Object.values(S.objs[4].out).some(Boolean)]`), [6, false]); await ev(`U.panel(null)`);
    await ev(`U.panel('help');U.doX('fg:open:rec:xseed',1);U.hud()`); const r = await text('#helppage'); ok('Field Guide: the recipe tells what it does', [r.includes('3 seeds'), r.includes('8 s'), r.includes('1 kW'), /undefined|NaN|[{}|]/.test(r)], [true, true, true, false]);
    await ev(`U.doX('fg:go:les:seedtable',1);U.hud()`); const l = await text('#helppage'); ok('its lesson has words for this device', [l.includes(finger ? 'Tap it' : 'Click it'), /undefined|NaN|[{}|]/.test(l)], [true, false]);
    await ev(`U.doX('fg:go:mat:seedPotato',1);U.hud()`); const s = await text('#helppage'); ok('and the page of a seed leads to the crop and the table', [s.includes('Made from'), s.includes('Seed table'), /undefined|NaN|[{}|]/.test(s)], [true, true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false);

  // ---------- a crop that comes later needs only its row in CROPS ----------
  wheat = true; await load(); await ev(`D.SPR.wheat=D.SPR.lettuce`); // its own picture comes with the crop
  await ev(`document.querySelector('[data-m="play:1"]')?.click()`); await ev(`gm.slot||(document.querySelector('[data-m="view:new"]').click(),document.querySelector('[data-m="new:1"]').click())`); await sleep(100);
  ok('wheat has seeds, a name, a picture, a use in the table and a page', await ev(alone + `const Gd=await import('/js/guide.js');S.up.wheat=1;table.inv={wheat:1};sim(8.2);return [D.KEYS.includes('wheat'),D.ITEMN.seedWheat,D.SPR.seedWheat?.length,full(table.out),Object.values(Gd.helpBook()).flat().some(e=>e.id==='mat:seedWheat')]`), [true, 'Wheat seeds', 8, { seedWheat: 3 }, true]);
  await garden({ c: 'wheat', g: 1, m: 1 }, `S.up.wheat=1;S.tech.collectSeeds=1;S.seed='wheat';`); ok('it can be taken as seeds, planted from them and sown', await ev(`const Q=await import('/js/plots.js'),Zs=await import('/js/sower.js');U.use('p0','cropSeeds');const a=S.bag.seedWheat;M.plantAt(0,'wheat');return [a,S.bag.seedWheat,S.cr,Q.spot(0).p.c,Zs.sowValue('seedWheat'),Zs.sowValue('wheat')]`), [3, 2, 200, 'wheat', { crop: 'wheat', plants: 1 }, { crop: 'wheat', plants: 3 }]);
} catch (e) { failed++; console.log('FAIL', e.stack || e.message); await shot('failure'); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
