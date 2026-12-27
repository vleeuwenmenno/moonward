// The compost bin and plant food, in headless Chromium: the project, the choice of a crop, by hand, hatch, belt, data link and Keep in stock, power and full output,
// plant food in every soil with the same water and power for a harvest, what is saved, the menu, the window, the Field Guide and the pictures.
// node tests/compost.mjs [screenshot folder]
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


// the network above with a compost bin (7, link 13) and a terminal (4). bin, b: the bin and its link
const comp = net + `S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:7,k:'xcompost',x:440,y:304,w:16,h:16});S.mlinks.push(K.newLink(13,'g7'));S.dataLinks.push(['g11','g13'],['g4','g13']);S.asks=[];S.keep=[];S.tech.stock=S.tech.asks=S.tech.compost=1;W.relayout();sim(.1);const t=S.objs[3],bin=S.objs[4],b=S.mlinks[2],Z=await import('/js/keep.js'),Bt=await import('/js/belts.js'),set=(k,n)=>Z.setKeep(t,k,n),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t);`;
// two more bins (8 and 9, links 14 and 15): the first two use lettuce, the last one potatoes. worth(): every crop there is, 2 for each plant food
const count = `const worth=(...k)=>{const l=[items,S.bag,S.mat,...S.objs.flatMap(o=>[o.inv||{},o.out||{}])];return l.reduce((a,o)=>a+(k.length?k:D.KEYS).reduce((x,c)=>x+(o[c]||0),0)+2*(o.plantfood||0),0);};`;
const three = comp + count + `S.objs.push({id:8,k:'xcompost',x:416,y:304,w:16,h:16,pick:'lettuce'},{id:9,k:'xcompost',x:392,y:304,w:16,h:16,pick:'potato'});S.mlinks.push(K.newLink(14,'g8'),K.newLink(15,'g9'));S.dataLinks.push(['g13','g14'],['g14','g15']);bin.pick='lettuce';W.relayout();sim(.1);const bin2=S.objs[5],bin3=S.objs[6],b2=S.mlinks[3],b3=S.mlinks[4];`;
const alone = comp + `S.mlinks=[];S.dataLinks=[];W.relayout();`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---------- definition and project ----------
  ok('only a loose machine, 16 by 16, indoors, 4 iron plates and 2 copper ingots', await ev(comp + `return [!!D.MACH.compost,X.procOf('compost')===X.XDEF.xcompost,D.SIZE.xcompost,D.RECIPES.find(r=>r[0]==='xcompost')[3],W.fitsOut({k:'xcompost',x:0,y:320,w:16,h:16}),W.indoorB(bin),W.plugs(bin),gm.LINK.has('g7')]`), [false, true, [16, 16], [{ ironbar: 4, copperbar: 2 }], false, true, false, true]);
  ok('Composting: Tier 2, after Potatoes, 4 field and 4 tech packs, and only the optional Breeding comes after it', await ev(`const t=D.TECH.compost;return [t[0],t[1],t[3],D.costOf('compost'),t[5],D.gatesOf('xcompost'),Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('compost')),D.RECIPES.filter(r=>r[3].some(c=>c.plantfood||c.xcompost)).length]`), ['Farming', 2, ['potato'], { sci1: 4, sci2: 4 }, 'Composting', ['compost'], ['breeding'], 0]);
  ok('every crop can go in', await ev(`const X=await import('/js/machines.js');return D.KEYS.every(k=>X.XDEF.xcompost.make[k]==='plantfood')&&!X.XDEF.xcompost.inOK('plantfood')`));

  // ---------- on its own ----------
  ok('without a choice it takes nothing and does nothing', await ev(alone + `X.ensureX(bin);const i=X.xInputBox(bin);bin.inv={lettuce:4};sim(25);return [D.KEYS.some(k=>D.BOX[i].ok(k)),bin.inv,full(bin.out),gm.wants.compost||0,X.waitsFor(bin)]`), [false, { lettuce: 4 }, {}, 0, 'Choose a crop first']);
  ok('with a choice only that crop', await ev(alone + `bin.pick='potato';X.ensureX(bin);const i=X.xInputBox(bin);return D.KEYS.filter(k=>D.BOX[i].ok(k))`), ['potato']);
  ok('2 become 1 in 10 seconds, taken when it is done', await ev(alone + `bin.pick='potato';bin.inv={potato:5};sim(9.8);const a=[full(bin.inv),full(bin.out)];sim(.4);const c=[full(bin.inv),full(bin.out)];sim(40);return [a,c,full(bin.inv),full(bin.out)]`), [[{ potato: 5 }, {}], [{ potato: 3 }, { plantfood: 1 }], { potato: 1 }, { plantfood: 2 }]);
  ok('1 kW, only while it works', await ev(alone + `bin.pick='potato';bin.inv={potato:9};sim(.1);const a=+(gm.wants.compost*60).toFixed(6);bin.inv={};sim(.1);return [a,gm.wants.compost||0]`), [1, 0]);
  ok('full output: it waits, keeps the crops and uses no power', await ev(alone + `bin.pick='potato';bin.inv={potato:4};bin.out={plantfood:512};sim(30);const a=[{...bin.inv},{...bin.out},gm.wants.compost||0];bin.out.plantfood=511;sim(1);return [a,full(bin.inv),bin.out.plantfood]`), [[{ potato: 4 }, { plantfood: 512 }, 0], { potato: 2 }, 512]);
  ok('a blackout only makes it wait', await ev(alone + `bin.pick='potato';bin.inv={potato:2};sim(5);const p=bin.prog;S.power=0;sim(5,.05,0);const q=bin.prog;sim(5.4);return [Math.abs(p-q)<.02,full(bin.inv),full(bin.out)]`), [true, {}, { plantfood: 1 }]);
  ok('it can only be picked up when it is empty', await ev(alone + `bin.pick='potato';const r=[];for(const [i,o] of [[{potato:1},{}],[{},{plantfood:1}],[{},{}]]){bin.inv=i;bin.out=o;U.use('g7','take');r.push(S.objs.includes(bin));}return [...r,S.bag.xcompost,S.bag.potato||0,S.bag.plantfood||0]`), [true, true, false, 1, 0, 0]);

  ok('low power slows it down', await ev(alone + `bin.pick='potato';bin.inv={potato:9};S.power=4.5;M.sim(.05);const p=gm.pace;return [p>0&&p<1,Math.abs(bin.prog-.05*p/10)<1e-9]`), [true, true]);
  ok('while you are away it goes on and nothing is lost', await ev(alone + `bin.pick='potato';bin.inv={potato:9};bin.out={plantfood:510};S.power=S.core=20;M.catchUp(100);return [full(bin.inv),full(bin.out)]`), [{ potato: 5 }, { plantfood: 512 }]);

  // ---------- hatches and belts ----------
  ok('a hatch brings only the chosen crop and takes the plant food', await ev(comp + `const at=()=>Bt.portAt(W.tileKey(bin.x+8,bin.y+8)),r=()=>['lettuce','potato','iron','plantfood'].map(k=>at().room(k)),a=[r(),at().why];bin.pick='potato';return [...a,r(),at().why,at().from===bin.out]`), [[0, 0, 0, 0], 'Compost bin: choose a crop first', [0, 64, 0, 0], '', true]);

  // ---------- data link ----------
  ok('a link offers nothing before a choice, then only that crop', await ev(comp + `const a=K.feeds('g7');bin.pick='potato';return [K.canLink('g7'),a,K.feeds('g7')]`), [true, [], [['potato', 'plantfood']]]);
  ok('Keep making uses the choice and leaves the rest', await ev(comp + `have({lettuce:6,potato:6});bin.pick='potato';sim(15);const a=full(items);b.feed='potato';sim(60);return [a,full(items),full(bin.inv),full(bin.out)]`), [{ lettuce: 6, potato: 6 }, { lettuce: 6, plantfood: 3 }, {}, {}]);
  ok('a feed that is not the choice does nothing', await ev(comp + `have({lettuce:6});bin.pick='potato';b.feed='lettuce';sim(30);return full(items)`), { lettuce: 6 });

  // ---------- keep in stock ----------
  ok('plant food is not on the list before Composting, and a target from before stays', await ev(comp + `const L=()=>Z.keepable().includes('plantfood');delete S.tech.compost;const a=[L(),set('plantfood',2),S.keep.length];S.tech.compost=1;a.push(L(),set('plantfood',2));delete S.tech.compost;return [...a,set('plantfood',3),S.keep.map(q=>q.n),V.merge(JSON.parse(JSON.stringify(S))).keep.length]`), [false, 'This cannot be made now', 0, true, '', '', [3], 1]);
  for (const known of [0, 1]) ok(`the Keep tab ${known ? 'shows it after' : 'hides it before'} Composting, also when searching`, await ev(comp + `if(!${known})delete S.tech.compost;S.mi=99;M.P.x=508;M.P.y=338;Y.openDevice(t);U.hud();document.querySelector('[data-x="dtab:keep"]').click();U.hud();const has=()=>!!document.querySelector('[data-keep="plantfood"]'),a=has(),K2=await import('/js/keep-ui.js');K2.keepPanel(t,'plant');const c=has();U.panel(null);return [a,c]`), [!!known, !!known]);
  ok('Keep in stock without a choice takes no crop at all', await ev(comp + `have({lettuce:20,potato:20,strawberry:20});set('plantfood',3);sim(40);return [full(items),full(bin.inv),say()]`), [{ lettuce: 20, potato: 20, strawberry: 20 }, {}, ['Choose a crop in the compost bin']]);
  ok('with a choice only that one, up to the amount', await ev(comp + `have({lettuce:20,potato:20});bin.pick='potato';set('plantfood',3);sim(90);return [full(items),full(bin.inv),full(bin.out),say()]`), [{ lettuce: 20, potato: 14, plantfood: 3 }, {}, {}, ['In stock']]);
  ok('it rather waits than takes another crop', await ev(comp + `have({lettuce:20,potato:1});bin.pick='potato';set('plantfood',3);sim(40);return [full(items),say()]`), [{ lettuce: 20, potato: 1 }, ['No potato in storage']]);
  ok('two bins: the choice there is enough of', await ev(comp + `S.objs.push({id:8,k:'xcompost',x:416,y:304,w:16,h:16,pick:'lettuce'});S.mlinks.push(K.newLink(14,'g8'));S.dataLinks.push(['g13','g14']);W.relayout();sim(.1);bin.pick='potato';have({lettuce:9,carrot:9});set('plantfood',2);sim(60);return [full(items),say()]`), [{ lettuce: 5, carrot: 9, plantfood: 2 }, ['In stock']]);

  // ---------- a batch of both what was put in and what came from the storage ----------
  const mix = comp + count + `bin.pick='potato';`;
  for (const send of [1, 0]) {
    const how = send ? '' : ', with Auto-store off';
    ok('one potato by hand and one from the storage are one plant food, and no potato comes back' + how, await ev(mix + `b.send=${send};have({potato:1});bin.inv={potato:1};set('plantfood',1);sim(40);return [full(items),full(bin.inv),full(bin.out),b.got,worth()]`), [{ plantfood: 1 }, {}, {}, {}, 2]);
    ok('three by hand and three batches: what is left over stays in the bin' + how, await ev(mix + `b.send=${send};have({potato:9});bin.inv={potato:3};let low=1e9,high=0;set('plantfood',3);for(let i=0;i<120;i++){sim(1);const n=worth();low=Math.min(low,n);high=Math.max(high,n);}return [items.plantfood,b.got,low,high,(items.potato||0)+(bin.inv.potato||0)+2*(bin.out.plantfood||0)]`), [3, {}, 12, 12, 6]);
  }
  ok('a hatch that brings one half way through', await ev(mix + `have({potato:3});set('plantfood',2);sim(1.5);Bt.portAt(W.tileKey(bin.x+8,bin.y+8)).put('potato');sim(60);return [items.plantfood,worth(),b.got]`), [2, 4, {}]);
  ok('interrupted: paused, without power and taken out, and nothing appears or is lost', await ev(mix + `const r=[];for(const how of ['pause','dark','out']){for(const k in items)delete items[k];S.keep=[];S.asks=[];bin.inv={};bin.out={};bin.prog=0;b.got={};delete b.due;have({potato:5});bin.inv={potato:1};S.bag={};set('plantfood',2);sim(4);const n=[worth()];if(how==='pause')Z.pauseKeep(S.keep[0].id);if(how==='dark')sim(20,.05,0);if(how==='out'){S.bag.potato=bin.inv.potato;delete bin.inv.potato;}sim(60);n.push(worth(),(b.got.potato||0)<=(bin.inv.potato||0));r.push(n);}return r`), [[6, 6, true], [6, 6, true], [6, 6, true]]);
  for (const [name, edit, n] of [['in the middle of a batch', '', 2], ['with one too few in the save', 'd.mlinks[2].got={potato:1};', 2], ['with a note about potatoes that are not there', 'd.mlinks[2].got={potato:2};d.objs.find(o=>o.id===7).inv={};', 0]])
    ok('a reload ' + name, await ev(mix + `have({potato:1});bin.inv={potato:1};set('plantfood',1);sim(4);const d=JSON.parse(JSON.stringify(S)),was={...bin.inv};${edit}gm.S=V.merge(d);M.resetActors();gm.started=true;for(let i=0;i<900;i++){gm.S.power=20;M.sim(.05);}const o=gm.S.objs.find(q=>q.id===7),i=gm.S.drives[1].items,r=(i.potato||0)+(o.inv.potato||0)+2*((i.plantfood||0)+(o.out.plantfood||0));gm.S=S;M.resetActors();gm.started=true;return [was,r]`), [{ potato: 2 }, n]);
  ok('half a batch from the storage still goes back when it is not wanted any more', await ev(mix + `have({potato:9});set('plantfood',1);sim(1.2);const a=full(bin.inv);Z.pauseKeep(S.keep[0].id);sim(5);return [a,full(items),full(bin.inv),b.got]`), [{ potato: 1 }, { potato: 9 }, {}, {}]);
  ok('while you are away too', await ev(mix + `have({potato:20});bin.inv={potato:3};S.bag={};set('plantfood',7);S.power=S.core=20;S.objs.push({id:12,k:'rtg2',x:0,y:0,w:16,h:16});S.wires.push(['g12','base']);W.relayout();M.catchUp(600);return [items.plantfood,worth(),b.got]`), [7, 23, {}]);

  // ---------- several bins with their own choice ----------
  ok('half a batch in each of two bins is not a batch: the bin with enough does it', await ev(three + `bin.inv={lettuce:1};bin2.inv={lettuce:1};have({potato:20});set('plantfood',3);sim(90);return [full(items),full(bin.inv),full(bin2.inv),full(bin3.inv),say(),worth()]`), [{ potato: 14, plantfood: 3 }, { lettuce: 1 }, { lettuce: 1 }, {}, ['In stock'], 22]);
  ok('one lettuce in storage completes one of the two, the rest is potato', await ev(three + `bin.inv={lettuce:1};bin2.inv={lettuce:1};have({lettuce:1,potato:20});set('plantfood',3);sim(90);return [full(items),(bin.inv.lettuce||0)+(bin2.inv.lettuce||0),worth()]`), [{ potato: 16, plantfood: 3 }, 1, 23]);
  ok('one target is made from both crops together', await ev(three + `have({lettuce:5,potato:5});set('plantfood',4);sim(120);return [full(items),say(),[b,b2,b3].map(o=>o.got)]`), [{ lettuce: 1, potato: 1, plantfood: 4 }, ['In stock'], [{}, {}, {}]]);
  ok('and when both are used up it says what is missing', await ev(three + `have({lettuce:5,potato:5});set('plantfood',9);sim(200);return [full(items),say()]`), [{ lettuce: 1, potato: 1, plantfood: 4 }, ['No lettuce in storage']]);
  const packs = three + `const pack={wafer:22,copperbar:22},_=D.gatesOf('sci2').forEach(k=>S.tech[k]=1);`;
  ok('a long first target keeps all of its crops from the second one', await ev(packs + `have({lettuce:30,potato:10,...pack});set('plantfood',20);const w=set('sci2',22);let most=0;for(let i=0;i<500;i++){sim(1);most=Math.max(most,items.sci2||0);}return [w,items.plantfood,most,full(S.mat),say(),worth()]`), ['', 20, 0, {}, ['In stock', 'No potato in storage'], 40]);
  ok('and leaves exactly what it does not need', await ev(packs + `have({lettuce:30,potato:14,...pack});set('plantfood',20);set('sci2',22);sim(500);return [items.plantfood,items.sci2,items.potato||0,items.lettuce||0]`), [20, 4, 0, 0]);
  ok('the same with the potato bin first, half batches in the bins and Auto-store off', await ev(packs + `bin.pick='potato';bin3.pick='lettuce';for(const o of [b,b2,b3])o.send=0;bin.inv={potato:1};bin2.inv={lettuce:1};have({lettuce:29,potato:9,...pack});set('plantfood',20);set('sci2',22);sim(500);return [items.plantfood,items.sci2||0,worth()]`), [20, 0, 40]);
  ok('and while you are away', await ev(packs + `have({lettuce:30,potato:14,...pack});set('plantfood',20);set('sci2',22);gm.away=true;sim(1200,1);gm.away=false;return [items.plantfood,items.sci2]`), [20, 4]);
  const plans = await ev(three + `for(const k in D.TECH)S.tech[k]=1;have({lettuce:200,potato:190,strawberry:90,carrot:90,iron:100,copper:100,silicon:100,quartz:100});S.drives[1].tier='disk4';for(let i=20;i<40;i++){S.objs.push({id:i,k:'xcompost',x:376+(i%8)*16,y:280,w:16,h:16,pick:D.KEYS[i%4],inv:{[D.KEYS[i%4]]:i%2}});S.mlinks.push(K.newLink(i+40,'g'+i));S.dataLinks.push(['g15','g'+(i+40)]);}W.relayout();sim(.1);set('plantfood',9999);for(const k of Z.keepable().filter(k=>k!=='plantfood').slice(0,23))set(k,9999);const L=[];for(let i=0;i<200;i++){const t0=performance.now();Z.planKeeps();L.push(performance.now()-t0);}L.sort((a,b)=>a-b);return [L[190],S.keep.length]`);
  console.log(`     one plan with 24 targets and 23 bins: ${plans[0].toFixed(2)} ms`);
  ok('planning that is quick', [plans[0] < 6, plans[1]], [true, 24]);
  // random amounts, crops put in and taken out, pauses, blackouts, switches and long steps. Every crop has to be somewhere all the time
  ok('ten random farms: nothing is lost or made twice, and all come to rest', await ev(three + `const bad=[],bins=[bin,bin2,bin3],ls=[b,b2,b3];for(let seed=1;seed<=10;seed++){let z=seed*7919;const rnd=n=>(z=(z*1103515245+12345)%2147483648)%n;S.keep=[];S.bag={};for(const k in items)delete items[k];for(const o of bins){o.inv={};o.out={};o.prog=0;}for(const o of ls){o.got={};delete o.due;delete o.auto;o.send=1;}have({lettuce:60+rnd(9),potato:60+rnd(9)});const n0=worth();
    for(let i=0;i<120&&!bad.length;i++){const o=bins[rnd(3)],w=ls[rnd(3)],k=o.pick,c=N.netOf(t);switch(rnd(8)){case 0:set('plantfood',rnd(30));break;case 1:case 2:{const n=N.take(c,k,1+rnd(3));o.inv[k]=(o.inv[k]||0)+n;break;}case 3:{const n=Math.min(o.inv[k]||0,1+rnd(2));if(n){if(!(o.inv[k]-=n))delete o.inv[k];S.bag[k]=(S.bag[k]||0)+n;}break;}case 4:if(S.keep[0])Z.pauseKeep(S.keep[0].id);break;case 5:sim(4,.05,0);break;case 6:w.send=w.send?0:1;break;case 7:{const n=N.take(c,'plantfood',1+rnd(4));S.bag.plantfood=(S.bag.plantfood||0)+n;}}
      const h=rnd(2)?1:.05;for(let j=0;j<8;j++){sim(1,h);if(worth()!==n0||ls.some((l,q)=>(l.got[bins[q].pick]||0)>(bins[q].inv[bins[q].pick]||0)))bad.push([seed,i,n0,worth()]);}}
    for(const o of ls)o.send=1;set('plantfood',0);sim(700,1);if(worth()!==n0||bins.some(o=>(o.inv[o.pick]||0)>1||Object.keys(full(o.out)).length)||ls.some(o=>Object.keys(o.got).length))bad.push([seed,'rest',n0,worth(),bins.map(o=>[full(o.inv),full(o.out)]),ls.map(o=>o.got)]);}return bad`), []);

  // ---------- saving ----------
  ok('a reload goes on where it was', await ev(comp + `bin.pick='potato';b.feed='potato';bin.inv={potato:3};bin.out={plantfood:2};bin.prog=.5;const s=V.merge(JSON.parse(JSON.stringify(S))),o=s.objs.find(q=>q.id===7);return [s.fixes,o.pick,o.inv,o.out,o.prog,s.mlinks[2].feed]`), [[], 'potato', { potato: 3 }, { plantfood: 2 }, .5, 'potato']);
  ok('a damaged choice is no choice', await ev(comp + `const r=[];for(const w of ['iron','constructor',5,null,{}]){const d=JSON.parse(JSON.stringify(S));d.objs.find(q=>q.id===7).pick=w;d.mlinks[2].feed='potato';const s=V.merge(d);r.push([s.objs.find(q=>q.id===7).pick??0,s.mlinks[2].feed??0]);}return r`), Array(5).fill([0, 0]));

  // ---------- the window ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop', p = () => text('#mstat p');
    await ev(comp + `S.up.potato=1;S.bag={lettuce:5,potato:4};S.inv=[];M.P.x=448;M.P.y=330;gm.xmId=7;U.panel('machine');U.hud();`); await sleep(80);
    ok(`${who}: the window asks for a crop first`, [await text('#mtitle'), await p(), await ev(`return [...document.querySelectorAll('[data-x^="xpick:"]')].map(e=>e.dataset.x.slice(6))`)], ['Compost bin #7', 'Choose a crop first', ['', 'lettuce', 'potato']]);
    await shot(`bin-empty-${who}`);
    await hit('[data-x="xpick:lettuce"]'); await hit('[data-x="xfeed"]');
    ok('Add all only brings the chosen crop', await ev(`S.power=20;run(.2);const o=S.objs[4];return [o.pick,o.inv,S.bag.lettuce||0,S.bag.potato]`), ['lettuce', { lettuce: 5 }, 0, 4]);
    ok('and it says what it does', await p(), 'Making plant food, 1 kW'); await shot(`bin-works-${who}`);
    ok('another choice gives back what is inside and stops Keep making', await ev(`S.mlinks[2].feed='lettuce';return 1`), 1); await hit('[data-x="xpick:potato"]');
    ok('nothing is lost', await ev(`const o=S.objs[4];return [o.pick,Object.values(o.inv).filter(Boolean),S.bag.lettuce,o.prog,S.mlinks[2].feed??0]`), ['potato', [], 5, 0, 0]);
    await ev(`const o=S.objs[4];o.inv={potato:2};const f=Object.keys(D.ITEMN).filter(k=>D.STOCK.includes(k)).slice(0,60);S.inv=[];S.bag={};for(const k of f){if(k==='potato')continue;S.bag[k]=(D.STK[k]||64);}U.hud()`); await hit('[data-x="xpick:"]');
    ok('with a full backpack the choice stays', await ev(`const o=S.objs[4];return [o.pick,o.inv]`), ['potato', { potato: 2 }]);
    await ev(`const o=S.objs[4];o.inv={};o.pick='potato';U.hud()`); await hit('[data-x="xpick:lettuce"]');
    ok('an empty bin takes another choice, also with a backpack that is more than full', await ev(`const o=S.objs[4],n=D.usedCells(S.bag,'bag')>D.bagCap();return [n,o.pick,o.inv]`), [true, 'lettuce', {}]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // the bin as it stands in the base
  await ev(comp + `S.objs.push({id:8,k:'xcompost',x:416,y:304,w:16,h:16,pick:'lettuce',inv:{lettuce:40},out:{},prog:0});W.relayout();gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=320-gm.VH/2;U.panel(null);sim(1);`); await sleep(150); await shot('bin-world');
  await ev(`S.drives={};S.mlinks=[];S.dataLinks=[];S.asks=[];S.keep=[];S.wires=[];S.objs=[];W.relayout()`);

  // ---------- the project ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `S.up.potato=0;S.tech={beds:1};S.res=null;S.les={};S.seed='lettuce';S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;W.applyPos();W.relayout();S.bag={sci1:4,sci2:4};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    await ev(`gm.tsel='compost';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="compost"]').click()`); await sleep(80);
    ok(`${who}: Composting waits for Potatoes`, await ev(`return [document.querySelector('#techinfo .go').disabled,D.known('xcompost')]`), [true, false]);
    await ev(`S.tech.potato=1;U.hud()`); await sleep(50); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok('it takes 4 field and 4 tech packs, and brings the recipe and the lesson', await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<33*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,D.known('xcompost'),S.les.compost]`), ['compost', 0, 0, true, 2]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---------- plant food: speed, water and power ----------
  const CASES = [['garden bed', 0, 'lettuce', 0], ['garden bed with grapes', 0, 'grapes', 1], ['slim planter', 'g3', 'lettuce', 0], ['pot', 'g4', 'lettuce', 0], ['deep bed with carrots', 'g5', 'carrot', 0], ['deep bed with grapes on a support', 'g5', 'grapes', 1], ['deep bed with tomatoes on a support', 'g5', 'tomato', 1]];
  for (const [name, i, c, s] of CASES) {
    await garden({});
    // seconds, water, lamp power and drip power for one harvest, without and with plant food; nothing else grows or drinks
    const r = await ev(RUN + `const q=()=>Q.spot(${JSON.stringify(i)}),cost=(f,t,drip)=>{for(const o of Q.spots()){Object.assign(Q.emptyPlot(o.p),{l:1,d:o.i===${JSON.stringify(i)}?1:0});delete o.p.s;}const p=q().p;Object.assign(p,{c:'${c}',m:1});if(${s})p.s=1;if(f)p.f=1;S.up.drip=drip;S.tankw={wtank:12};
      let n=0,w=0,lamp=0,pipe=0;for(;p.g<1&&n<90000;n++){S.t=t;S.power=S.core=20;S.air=S.bar=1;S.tankw.wtank=12;gm.genOn=false;gm.cut=false;if(!drip&&p.m<=0)p.m=1;const m=p.m;M.sim(.05);if(!drip)w+=m-p.m;lamp+=(gm.wants.lamps||0)*.05;pipe+=(gm.wants.drip||0)*.05;}return [n*.05,w,lamp,pipe];};
      const near=(a,b)=>Math.round(b/a*50)/50,night=[0,1].map(f=>cost(f,450,0)),day=[0,1].map(f=>cost(f,60,1));return [near(night[0][0],night[1][0]),near(night[0][1],night[1][1]),night[0][2]>0,near(night[0][2],night[1][2]),near(day[0][0],day[1][0]),day[0][3]>0,near(day[0][3],day[1][3])];`);
    ok(`${name}: a fifth less time, and a harvest takes the same water, lamp power and drip power`, r, [.8, 1, true, 1, .8, true, 1]);
  }
  ok('a garden without plant food is as it was', await ev(`const Q=await import('/js/plots.js');return Object.keys(Q.SOIL).every(t=>D.KEYS.every(k=>Q.slowOf({...Q.SOIL[t],fed:1},k)===Q.slowOf(Q.SOIL[t],k)))`));

  // ---------- giving it, by mouse and finger ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    for (const [i, id, name] of [...PLACES, ['g4', 'g4', 'pot']]) {
      await garden({ c: 'lettuce', g: .3, m: 1 }, `gm.touchy=${finger};S.tech.compost=1;S.bag={plantfood:3}`);
      await menu(id, finger); if (i === 'g5') await shot(`menu-${who}`); await hit('#ctx [data-cmd="cropFeed"]'); await done(); await menu(id, finger);
      ok(`${who}, ${name}: one plant food, and then the button is gone`, [(await plot(i)).f, await ev(`return S.bag.plantfood`), await ev(`return document.querySelectorAll('#ctx [data-cmd="cropFeed"]').length`), (await text('#cstat')).includes('Plant food A fifth less time')], [1, 2, 0, true]);
      if (i === 'g5') { await shot(`fed-menu-${who}`); await ev(`U.hideCtx()`); await sleep(100); await shot(`fed-${who}`); }
    }
  }
  await screen(1440, 900, false); await zoom(2);
  const give = `S.tech.compost=1;S.bag={plantfood:5};`;
  await garden({ c: 'lettuce', g: .3, m: 1 }, give); ok('twice uses one', await ev(`U.use('g5','cropFeed');U.use('g5','cropFeed');return S.bag.plantfood`), 4);
  await garden({ c: 'lettuce', g: 1, m: 1 }, give); ok('not on a ripe plant', await ev(`U.use('g5','cropFeed');return [S.bag.plantfood,S.objs.find(o=>o.id===5).plot.f??0]`), [5, 0]);
  await garden({}, give); ok('and not on an empty bed', await ev(`U.use('g5','cropFeed');return [S.bag.plantfood,S.objs.find(o=>o.id===5).plot.f??0]`), [5, 0]);
  await garden({ c: 'lettuce', g: .3, m: 1 }, `S.tech.compost=1;`); ok('without plant food nothing happens but a hint', await ev(`U.use('g5','cropFeed');return [S.objs.find(o=>o.id===5).plot.f??0,[...document.querySelectorAll('.float')].some(e=>e.textContent.includes('compost bin'))]`), [0, true]);
  await garden({ c: 'lettuce', g: .3, m: 1 }); await menu('g5'); ok('before the project the menu does not mention it', await ev(`return document.querySelectorAll('#ctx [data-cmd="cropFeed"]').length`), 0); await ev(`U.hideCtx()`);

  // more presses on the button do not reach the empty bed behind it, or give a second one
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2);
    await garden({ c: 'lettuce', g: .3, m: 1 }, `gm.touchy=${finger};${give}Object.assign(S.plots[0],{c:null,g:0,m:0});S.objs=S.objs.filter(o=>o.id!==4);Object.assign(W.obj('g3').plot,{c:null,g:0,m:0});W.relayout();`);
    await menu('g5', finger); const p = await at('#ctx [data-cmd="cropFeed"]');
    await ev(`const r=document.querySelector('#c').getBoundingClientRect(),o=W.obj('g3');o.x=Math.round((${p.x}-r.left)/r.width*gm.VW+gm.camX-12);o.y=Math.round((${p.y}-r.top)/r.height*gm.VH+gm.camY-4);W.relayout()`);
    for (let i = 0; i < 4; i++) { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(150); }
    await done(); ok(`${finger ? 'finger' : 'mouse'}: four quick presses give one plant food and plant nothing`, [await ev(`return [S.bag.plantfood,S.cr]`), (await plot('g5')).f, (await plot('g3')).c], [[4, 200], 1, null]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ c: 'lettuce', g: 0, m: 1, f: 1 }); ok('while you are away it works too', await ev(`const away=f=>{const p=S.plots[0];Object.assign(p,{g:0,m:1});if(f)p.f=1;else delete p.f;S.t=60;S.power=S.core=20;M.catchUp(20);return p.g;};return Math.round(away(1)/away(0)*100)/100`), 1.25);

  // ---------- until the harvest ----------
  await garden({ c: 'tomato', g: 1, m: 1, f: 1, s: 1 }); ok('a plant that bears again stays, without its plant food', await ev(`const Q=await import('/js/plots.js');M.reap('g5');const p=Q.spot('g5').p,a=[p.c,p.f??0,p.s,p.n];S.bag={plantfood:1};U.use('g5','cropFeed');return [...a,p.f,S.bag.plantfood]`), ['tomato', 0, 1, 1, 1, 0]);
  await garden({ c: 'lettuce', g: 1, m: 1, f: 1 }); ok('a harvest takes it', await ev(`M.reap('g5');return S.objs.find(o=>o.id===5).plot.f??0`), 0);
  await garden({ c: 'lettuce', g: .4, m: 1, f: 1 }); await menu('g5'); await click('#ctx [data-cmd="cropAsk"]'); await click('#ctx [data-cmd="cropYes"]'); await done(); ok('so does Clear', await ev(`const p=S.objs.find(o=>o.id===5).plot;return [p.c,p.f??0,S.bag.plantfood||0]`), [null, 0, 0]);
  await garden({ c: 'lettuce', g: .4, m: 0, f: 1, h: .01 }); ok('and withering', await ev(RUN + `const p=S.objs.find(o=>o.id===5).plot;p.m=0;go(120,{water:0});return [p.c,!!p.x,p.f??0]`), [null, true, 0]);

  // ---------- a planter for two plants, as the growing shelf will be ----------
  await garden({ c: 'lettuce', g: .3, m: 1 }, give); ok('with two plants it costs two, or nothing at all', await ev(`const Q=await import('/js/plots.js');Q.SOIL.deepbed.many=2;try{const p=S.objs.find(o=>o.id===5).plot;S.bag.plantfood=1;U.use('g5','cropFeed');const a=[p.f??0,S.bag.plantfood];S.bag.plantfood=3;U.use('g5','cropFeed');return [...a,p.f,S.bag.plantfood];}finally{delete Q.SOIL.deepbed.many;}`), [0, 1, 1, 1]);

  // ---------- saving ----------
  await garden({ c: 'lettuce', g: .3, m: 1, f: 1 }); ok('plant food is saved in every place, still as version 7', await ev(`const s=V.merge(JSON.parse(JSON.stringify(S)));return [V.VERSION,s.fixes,s.plots[0].f,...s.objs.filter(o=>o.plot).map(o=>o.plot.f)]`), [7, [], 1, 1, 1, 1]);
  ok('a damaged value goes, and an empty bed has none', await ev(`const r=[];for(const [f,c] of [[2,'lettuce'],['1','lettuce'],[{},'lettuce'],[1,null]]){const d=JSON.parse(JSON.stringify(S));Object.assign(d.plots[0],{f,c});r.push(V.merge(d).plots[0].f??0);}return r`), [0, 0, 0, 0]);
  await reload(); ok('and it is there after a reload', await ev(`return S.objs.filter(o=>o.plot).map(o=>o.plot.f)`), [1, 1, 1]);

  // ---------- words and pictures ----------
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'phone' : 'desktop';
    await ev(`S.tech.compost=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));U.panel('help');U.hud()`); await sleep(100);
    for (const [q, title, word] of [['compost bin', 'Compost bin', 'Uses 1 kW'], ['plant food', 'Plant food', '2 of one crop'], ['fertilizer', 'Compost and plant food', '80%']]) {
      ok(`${who}: the Field Guide finds "${q}"`, await ev(`const e=document.querySelector('#helpq');e.value='${q}';e.dispatchEvent(new Event('input'));const f=document.querySelector('#helplist .fgrow');f?.click();await new Promise(r=>setTimeout(r,80));const t=document.querySelector('#helppage').innerText;return [t.includes('${title}'),t.includes('${word}'),/undefined|NaN/.test(t)]`), [true, true, false]);
      await shot(`guide-${q.replace(' ', '-')}-${who}`); await ev(`document.querySelector('#helppage [data-x="helpback"]')?.click()`);
    }
    await ev(`U.panel(null)`);
  }
  ok('it has a sprite, a name and a place in the recipes', await ev(`return ['xcompost','plantfood'].map(k=>[!!D.SPR[k],D.ITEMN[k]])`), [[true, 'Compost bin'], [true, 'Plant food']]);
} catch (e) { failed++; console.log('FAIL', e.stack); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
