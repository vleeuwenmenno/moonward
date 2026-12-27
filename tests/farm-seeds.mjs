// The Farm computer and the Farm rover together with seeds, the Seed table, breeding and the picker, in headless Chromium: seeds by hand and by hatch in a connected sower, disconnecting with other goods in its slots, blackouts, saving, jobs of the player, 8 hours of mixed seeds and crops, all headings of the rover, and windows on small screens, also with 9 crops to choose from.
// node tests/farm-seeds.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let nine = false; // the last part adds two crops to CROPS, as later versions will, without changing a file
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    let body = readFileSync(f);
    if (nine && p === '/js/data.js') { const s = String(body), row = 'vine:1}};'; if (s.split(row).length !== 2) throw Error('CROPS has changed'); body = s.replace(row, "vine:1},wheat:{n:'Wheat',cost:3,sell:9,time:100},bean:{n:'Climbing bean',cost:20,sell:60,time:300}};"); }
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
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8], watertray: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  const [x, y] = await ev(`const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`U.hud();return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// ---- what every part below builds on ----
const machine = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const sower = (id, x, y, pick, inv = {}, left = {}) => machine('sower', id, x, y, `${pick ? `,pick:'${pick}'` : ''},inv:${JSON.stringify(inv)},left:${JSON.stringify(left)}`);
const PX = X0 + 64, PY = Y0 + 20;
const LIB = `const Q=await import('/js/plots.js'),K=await import('/js/picker.js'),Z=await import('/js/sower.js'),B=await import('/js/belts.js'),F=await import('/js/farmpc.js'),o=W.obj('g9'),c=W.obj('g20'),q=i=>Q.spot(i).p,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  what=()=>[0,'g3','g5','g6'].map(i=>q(i).c),go=(s,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(s/h);i++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);}},kw=()=>Math.round((gm.wants.sower||0)*6000)/100;`;
const sw = code => ev(LIB + code);
// a garden bed (0), a slim planter (g3), a deep bed (g5) and a growing shelf (g6), all empty, around one sower (9). No water, so nothing grows by itself
const garden = (pick = 'lettuce', inv = {}, { crop = {}, left = {}, more = '' } = {}) => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 2}];W.applyPos();for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1};S.les={};S.st.plant=0;S.st.harvest=0;S.worn.pack=0;delete S.sowLeft;
  ${plant(3, 'slim', X0 + 28, Y0 + 40, 0)}${plant(5, 'deepbed', X0 + 84, Y0 + 28, 0)}${plant(6, 'gshelf', X0 + 56, Y0 + 44, 0)}${sower(9, PX, PY, pick, inv, left)}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 28}});for(const [i,c] of Object.entries(${JSON.stringify(crop)}))Object.assign((await import('/js/plots.js')).spot(/^g/.test(i)?i:+i).p,c);${more}`);
const OFF = (...l) => Object.fromEntries(l.map(i => [i, { a: 0 }]));
const TANK = `delete S.off.wtank;S.pos.wtank=[${X0 + 8},${Y0 + 4}];W.applyPos();W.relayout();S.tankw={wtank:12};`;

// a Farm computer (20) with this list, and the chest (30) with these crops, in the west of the east room. links: the sowers that listen to it
const PCX = X0 + 14, PCY = Y0 + 4;
const pc = (rows, { links = [9], stock = {}, id = 20, x = PCX, y = PCY, off = 0 } = {}) => `${machine('farmpc', id, x, y, `,rows:${JSON.stringify(rows.map(([k, n]) => ({ k, n })))}${off ? ',off:1' : ''}`)}for(const i of ${JSON.stringify(links)})S.objs.find(o=>o.id===i).pc=${id};if(!S.objs.some(o=>o.id===30))S.objs.push({id:30,k:'chest',x:${X0 + 10},y:${Y0 + 44},w:16,h:10,items:${JSON.stringify(stock)}});S.nid=Math.max(S.nid,40);W.relayout();`;
// every crop that lies somewhere, counted as plants for a sower: 3 for each crop, and what is left of opened ones
const WORTH = `const worth=k=>{let a=S.sowLeft?.[k]||0;for(const q of S.objs){for(const l of [q.inv,q.out,q.items])a+=3*(l?.[k]||0);a+=q.left?.[k]||0;}for(const b of Object.values(S.bits))if((b.k||'ice')===k)a+=3;a+=3*(S.bag[k]||0);return a;},grows=k=>Q.spots().reduce((a,q)=>a+(q.p.c===k?Q.manyOf(q.t):0),0);`;

// everything a sower could plant that lies somewhere, counted in plants, for crop k: 3 for each crop, 1 for each seed, and what is left of opened crops
const ALLOF = `const allOf=k=>{const s=D.seedOf(k),of=l=>3*(l?.[k]||0)+(l?.[s]||0);let a=of(S.bag)+(S.sowLeft?.[k]||0);for(const x of S.objs)a+=of(x.inv)+of(x.out)+of(x.items)+(x.left?.[k]||0);for(const c of S.salv)a+=of(c.items);for(const b of Object.values(S.bits))a+=of({[b.k]:1});return a;},grow=k=>Q.spots().reduce((a,q)=>a+(q.p.c===k?Q.manyOf(q.t):0),0);`;
const LX = PX - 4, LY = PY + 8;
// a chest (11) with a line into the sower
const feed = items => `{const k=W.tileKey(${LX},${LY}),[kx,ky]=k.split(',').map(Number),at=n=>(kx-n)+','+ky;S.belts[k]=0;S.hat[k]={t:'hin',c:0};S.belts[at(1)]=0;S.belts[at(2)]=0;S.hat[at(2)]={t:'hout',c:0};const cr=W.tileRect(at(3));S.objs.push({id:11,k:'chest',x:cr.x-8,y:cr.y-1,w:16,h:10,items:${JSON.stringify(items)}});W.relayout();}`;
const only = (...on) => OFF(...[0, 'g3', 'g5', 'g6'].filter(i => !on.includes(i)));

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- seeds in a connected sower ----
  await garden('herbs', { seedLettuce: 6, potato: 2 }, { left: { lettuce: 1 }, more: pc([['lettuce', 2], ['potato', 9]]) + `S.cr=77;S.bag={seedPotato:5};` });
  ok('by hand: any crop on the list and its seeds, and nothing else', await sw(`return ['lettuce','seedLettuce','potato','seedPotato','herbs','seedHerbs','iron','seedIron'].map(k=>Z.sowTakes(o,k))`), [true, true, true, true, false, false, false, false]);
  ok('both slots are used, the list goes first, and no coins or seeds from the backpack', await sw(ALLOF + `const s=[allOf('lettuce'),allOf('potato')];go(30);const n=[grow('lettuce'),grow('potato')];return [n,allOf('lettuce')+n[0]===s[0],allOf('potato')+n[1]===s[1],S.cr,S.bag,o.pick]`), [[2, 1], true, true, 77, { seedPotato: 5 }, 'herbs']);
  await garden(null, { lettuce: 2, seedLettuce: 1 }, { left: { lettuce: 1 }, crop: only(0), more: pc([['lettuce', 9]]) }); ok('the rest of an opened crop first, then seeds, then another crop', await sw(`const l=[];for(let i=0;i<3;i++){go(4.02);l.push([full(o.inv),{...o.left}]);Q.emptyPlot(q(0));}return l`), [[{ lettuce: 2, seedLettuce: 1 }, {}], [{ lettuce: 2 }, {}], [{ lettuce: 1 }, { lettuce: 2 }]]);
  await garden(null, { seedLettuce: 1 }, { crop: only('g6'), more: pc([['lettuce', 9]]) }); ok('one seed is not enough for a shelf, two are', await sw(`go(9);const a=[q('g6').c,o.inv.seedLettuce];o.inv.seedLettuce=2;go(4.1);return [a,q('g6').c,full(o.inv),full(o.left)]`), [[null, 1], 'lettuce', {}, {}]);
  await garden(null, { seedPotato: 9 }, { more: pc([['potato', 1]], { stock: { seedPotato: 50 } }) }); ok('seeds in a chest are no stock, and the amount is kept', await sw(`const a=F.missing(c.rows[0],F.survey());go(20);return [a,S.st.plant,o.inv.seedPotato,Z.sowerText(o)]`), [1, 1, 8, 'Enough of everything on the list']);
  await garden(null, { seedLettuce: 9 }, { more: sower(10, X0 + 40, Y0 + 20, null, { seedLettuce: 9 }) + pc([['lettuce', 2]], { links: [9, 10] }) }); ok('two sowers with seeds do not plant for the same shortage', await sw(`go(30);return [S.st.plant,o.inv.seedLettuce+W.obj('g10').inv.seedLettuce]`), [2, 16]);
  await garden(null, { seedLettuce: 9 }, { more: pc([['lettuce', 9]]) + `{(await import('/js/plots.js')).spot(0).p.a=0;}M.P.queue=[{k:'plot',i:'g5',seed:'potato'}];S.breed={lettuce:{fast:3,water:3}};` });
  ok('switched off and your own jobs stay yours, and breeding counts for what it plants', await sw(`go(20);return [what(),Q.growTime(q('g3'))/D.CROPS.lettuce.time*Q.slowOf(Q.spot(0).t,'lettuce'),S.breed]`), [[null, 'lettuce', null, 'lettuce'], .85, { lettuce: { fast: 3, water: 3 } }]);

  // ---- hatches ----
  await garden(null, { potato: 64, herbs: 64 }, { more: feed({ seedLettuce: 20, lettuce: 5 }) + pc([['lettuce', 12]]) });
  ok('a hatch brings seeds and crops of what is missing past two full slots, a few at a time and without loss', await sw(ALLOF + `const s=allOf('lettuce');let most=0,bad=0;for(let i=0;i<800;i++){go(.05);most=Math.max(most,o.left.lettuce||0);if(allOf('lettuce')+grow('lettuce')!==s)bad++;}return [grow('lettuce'),o.inv,most<=5,bad]`), [5, { potato: 64, herbs: 64 }, true, 0]);
  await garden(null, {}, { more: feed({ seedLettuce: 20 }) + pc([['lettuce', 5]]) }); ok('disconnected in the middle, the line goes to the slots of its own choice, and nothing is lost', await sw(ALLOF + `const s=allOf('lettuce');go(9);F.disconnect(o);go(3);const a=B.pieceState(W.tileKey(${LX},${LY}));o.pick='lettuce';go(12);return [a,o.inv.seedLettuce>0,allOf('lettuce')+S.st.plant===s]`), ['Automatic sower: choose a crop first', true, true]);
  await garden('lettuce', { seedPotato: 5 }, { more: feed({ lettuce: 3, seedLettuce: 3 }) + `S.objs.find(o=>o.id===9).inv={seedPotato:5,herbs:2};` }); ok('with both slots full of other goods the line waits, and the sower names what is in the way', await sw(`go(12);const a=[full(o.inv),S.st.plant,Z.sowerText(o)];delete o.inv.seedPotato;go(12);return [a,S.st.plant>0,o.inv.herbs]`), [[{ seedPotato: 5, herbs: 2 }, 0, 'Take the potato seeds out first'], true, 2]);

  // ---- two different goods put in by hand: what does not fit stays with the player, and two reloads lose nothing ----
  // Everything is switched off, so nothing is planted and every piece can be counted. Fed with Add all, with a mouse and with a finger
  const held = `[full(o.inv),full(S.bag),o.left]`, twice = async () => { const l = []; for (let i = 0; i < 2; i++) { await ev(`S.last=Date.now()`); await reload(); l.push(await sw(`return ${held}`)); } return l; };
  for (const finger of [false, true]) {
    const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse', list = [['lettuce', 9], ['potato', 9]]; await screen(finger ? 568 : 1440, finger ? 320 : 900, finger); await zoom(finger ? 1.6 : 2);
    const feedAll = async () => { await press('g9', finger); await hit('#machine [data-x="xfeed"]'); await ev(`U.panel(null)`); return sw(`return ${held}`); };
    for (const [name, bag, inv, rest] of [
      ['5 lettuce and 6 potatoes', { lettuce: 5, potato: 6, seedLettuce: 4, herbs: 3 }, { lettuce: 5, potato: 6 }, { seedLettuce: 4, herbs: 3 }],
      ['5 lettuce and 6 potato seeds', { lettuce: 5, seedPotato: 6, potato: 4, seedHerbs: 3 }, { lettuce: 5, seedPotato: 6 }, { potato: 4, seedHerbs: 3 }]]) {
      await garden('lettuce', {}, { crop: only(), left: { potato: 2 }, more: pc(list) + `S.bag=${JSON.stringify(bag)};gm.touchy=${finger};` }); const want = [inv, rest, { potato: 2 }];
      ok(`${who}: a connected sower takes ${name}, and the rest stays in the backpack`, await feedAll(), want); ok('two reloads keep all of it', await twice(), [want, want]);
      await sw(`F.disconnect(o)`); ok('and two more after disconnecting', await twice(), [want, want]);
    }
    await garden('lettuce', { potato: 6 }, { crop: only(), more: pc(list) + `S.bag={lettuce:5,seedLettuce:2,potato:3};gm.touchy=${finger};` }); await sw(`F.disconnect(o)`); const want = [{ potato: 6, lettuce: 5 }, { seedLettuce: 2, potato: 3 }, {}];
    ok(`${who}: disconnected with potatoes inside, its own lettuce goes in the other slot and no more potatoes`, await feedAll(), want); ok('two reloads keep all of it', await twice(), [want, want]);
    ok('it plants its own lettuce, and the potatoes stay', await sw(`for(const i of [0,'g3','g5','g6'])delete q(i).a;go(30);return [grown(),full(o.inv),full(o.left),full(S.bag)]`.replace('grown()', `Q.spots().filter(q=>q.p.c).map(q=>q.p.c).filter((c,i,l)=>l.indexOf(c)===i)`)), [['lettuce'], { potato: 6, lettuce: 3 }, { lettuce: 1 }, { seedLettuce: 2, potato: 3 }]);
    await garden('lettuce', { potato: 6, herbs: 2 }, { crop: only(), more: `S.bag={lettuce:5,seedLettuce:2};gm.touchy=${finger};` }); await press('g9', finger); const full2 = [{ potato: 6, herbs: 2 }, { lettuce: 5, seedLettuce: 2 }, {}];
    ok(`${who}: with other goods in both slots nothing goes in`, await sw(`gm.xmId=9;U.panel('machine');U.doX('xfeed',1);U.panel(null);return ${held}`), full2); ok('two reloads keep all of it', await twice(), [full2, full2]);
    await garden('lettuce', { potato: 0, lettuce: 0 }, { crop: only(), more: `S.bag={lettuce:5,seedLettuce:2};gm.touchy=${finger};` }); const both = [{ lettuce: 5, seedLettuce: 2 }, {}, {}];
    ok(`${who}: an empty pile takes no slot`, await feedAll(), both); ok('two reloads keep all of it', await twice(), [both, both]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden(null, { potato: 9 }, { crop: { 0: { c: 'herbs', g: 1, m: 1 }, g3: { c: 'herbs', g: 1, m: 1 }, g5: { c: 'herbs', g: 1, m: 1 }, g6: { c: 'herbs', g: 1, m: 1 } }, more: pc([['herbs', 1], ['potato', 5]]) });
  ok('plants that bear again keep every place, also above their amount, and the crop below them waits until the player clears one', await sw(`go(20);const a=[what(),S.st.plant];Q.emptyPlot(q('g5'));go(5);return [a,q('g5').c]`), [[['herbs', 'herbs', 'herbs', 'herbs'], 0], 'potato']);

  // ---- another choice with other goods inside, on every kind of screen ----
  for (const [w, h] of [[1440, 900], [390, 844], [568, 320], [320, 568]]) {
    const finger = w < 1000, hit = finger ? tap : click, who = `${w} by ${h}`; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden('lettuce', { potato: 4, seedHerbs: 7 }, { left: { potato: 1 }, more: pc([['potato', 1], ['herbs', 1]]) + `S.bag={iron:8};gm.touchy=${finger};` }); await press('g9', finger); await shot(`linked-${w}x${h}`);
    const fits = () => ev(`U.hud();const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('#mstat button,#minv button:not([data-cell]),#mout button')];return [p.classList.contains('on'),r.left>=0,r.right<=innerWidth+1,r.top>=0,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1,b.filter(e=>e.scrollWidth>e.clientWidth+1||${finger}&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent)]`), FITS = [true, true, true, true, true, true, []];
    ok(`${who}: the window of a connected sower fits`, await fits(), FITS);
    await hit('#machine [data-x="pcunlink:9"]'); ok('Disconnect keeps both slots', await sw(`go(9);return [o.pc??0,o.pick,full(o.inv),o.left]`), [0, 'lettuce', { potato: 4, seedHerbs: 7 }, { potato: 1 }]);
    ok('and it says what to take out', [(await text('#mstat')).includes('Take the potato out first'), await fits()], [true, FITS]); await shot(`unlinked-${w}x${h}`);
    await hit('#machine [data-x="xpick:herbs"]'); ok('another choice gives everything back', await sw(`return [o.pick,full(o.inv),full(S.bag),o.left]`), ['herbs', {}, { iron: 8, potato: 4, seedHerbs: 7 }, { potato: 1 }]);
    await hit('#machine [data-x="xfeed"]'); await sw(`go(4.1)`); ok('and its own seeds go to work', await sw(`return [full(o.inv),what().filter(Boolean),S.cr]`), [{ seedHerbs: 6 }, ['herbs'], 200]); await ev(`U.panel(null)`);
    await sw(`F.connect(c,o);c.rows=D.KEYS.slice(0,6).map(k=>({k,n:12}))`); await press('g20', finger); await shot(`computer-${w}x${h}`); ok('the window of the computer fits', await fits(), FITS); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', { potato: 9, seedHerbs: 9 }, { more: `S.bag={iron:8,ice:8,copper:8};` }); ok('without room for all of it the choice and both slots stay', await sw(`gm.xmId=9;U.panel('machine');U.doX('xpick:herbs',1);U.panel(null);return [o.pick,o.inv,full(S.bag)]`), ['lettuce', { potato: 9, seedHerbs: 9 }, { iron: 8, ice: 8, copper: 8 }]);

  // ---- blackout, disconnecting and saving in the middle of the work ----
  await garden('potato', { seedLettuce: 3, potato: 3 }, { crop: only(0), more: pc([['lettuce', 1]]) }); ok('disconnected in the middle of a planting only its own choice is planted and paid', await sw(`go(2);const a=o.prog;go(5,{power:0});const b=o.prog===a;F.disconnect(o);go(5);return [b,q(0).c,full(o.inv),o.left,S.st.plant]`), [true, 'potato', { seedLettuce: 3, potato: 2 }, { potato: 2 }, 1]);
  await garden('herbs', { seedLettuce: 3, potato: 3 }, { crop: only(0), left: { herbs: 2 }, more: pc([['lettuce', 1]]) }); await sw(`go(2.5)`); await ev(`S.last=Date.now()`); await reload();
  ok('a reload keeps two different goods, the rest, the choice and the connection, and pays once', await sw(`const a=[full(o.inv),o.pick,o.pc,c.rows];go(9);return [a,q(0).c,full(o.inv),o.left,S.st.plant]`), [[{ seedLettuce: 3, potato: 3 }, 'herbs', 20, [{ k: 'lettuce', n: 1 }]], 'lettuce', { seedLettuce: 2, potato: 3 }, { herbs: 2 }, 1]);
  await sw(`F.disconnect(o);S.last=Date.now()`); await reload(); ok('also after disconnecting', await sw(`return [full(o.inv),o.left,o.pick,o.pc??0]`), [{ seedLettuce: 2, potato: 3 }, { herbs: 2 }, 'herbs', 0]);

  // ---- the player goes first, also after a picker ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2);
    await garden(null, { seedLettuce: 9 }, { crop: { ...only(0), 0: { c: 'lettuce', g: 1, m: 1 } }, more: machine('picker', 12, X0 + 40, Y0 + 20) + pc([['lettuce', 9]]) + `S.bag={seedPotato:2};S.seed='potato';Object.assign(M.P,{cur:{k:'solar',i:99},need:1e9,act:0});M.addTask({k:'plot',i:0});` });
    await sw(`go(9);M.addTask({k:'plot',i:0})`); ok(`${finger ? 'finger' : 'mouse'}: a bed that a picker emptied before you were there takes your seed on a new press, not that of the computer`, await sw(`const a=[q(0).c,W.obj('g12').out.lettuce];M.P.cur=null;M.P.need=0;run(12,()=>!M.P.cur&&!M.P.queue.length);return [a,q(0).c,full(S.bag),S.cr,o.inv.seedLettuce]`), [[null, 1], 'potato', { seedPotato: 1 }, 200, 9]);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- all headings of the rover, also pressed on a low phone screen ----
  await screen(568, 320, true); await zoom(1.6);
  await farm([[6, 4], [7, 4], [6, 5], [7, 5]], WALL, `S.tech={beds:1,picker:1,sower:1,farmcart:1};S.objs.push({id:9,k:'farmcart',x:${X0 + 48},y:${Y0 + 48},w:16,h:16},{id:30,k:'chest',x:${X0 + 48},y:${Y0 + 66},w:16,h:10,items:{}},{id:12,k:'picker',x:${X0 + 88},y:${Y0 + 8},w:16,h:16,out:{lettuce:8}},{id:13,k:'picker',x:${X0 + 8},y:${Y0 + 88},w:16,h:16,out:{potato:8}});S.nid=40;W.relayout();gm.touchy=true;`);
  const heads = {};
  for (let i = 0; i < 1200 && Object.keys(heads).length < 4; i++) {
    const s = await ev(`const C=await import('/js/farmcart.js'),o=W.obj('g9');S.power=S.core=20;S.bar=S.air=1;gm.cut=false;M.sim(.1);return [o.cart.do,o.cart.h,o.cart.x,o.cart.y,C.cartHome(o),Math.hypot(o.cart.x-o.x-8,o.cart.y-o.y-8)]`);
    if (s[0] === 'dock' || s[0] === 'load' || heads[s[1]] || s[5] < 18) continue;
    await ev(`gm.panned=true;gm.camX=${s[2]}-gm.VW/2;gm.camY=${s[3]}-gm.VH/2;(await import('/js/render.js')).draw()`);
    const p = await spot(s[2], s[3]); heads[s[1]] = await ev(`return I.pick(${s[2]},${s[3]})?.i`); if (heads[s[1]] !== 9) break;
    await touch('touchStart', p); await touch('touchEnd'); await sleep(60); heads[s[1]] = await ev(`const t=[M.P.cur,...M.P.queue].find(t=>t?.k==='xmach');M.P.queue=[];M.P.cur=null;M.P.path=[];return t?.o.id`); await shot(`rover-heading-${s[1]}`);
  }
  ok('a finger finds the rover on the road in all four headings at 568 by 320', heads, { 0: 9, 1: 9, 2: 9, 3: 9 });
  ok('and all 16 crops arrive', await ev(`for(let i=0;i<4000;i++){S.power=S.core=20;S.bar=S.air=1;M.sim(.1);}return [W.obj('g30').items,W.obj('g9').items]`), [{ lettuce: 8, potato: 8 }, {}]);
  await screen(1440, 900, false); await zoom(2);

  // ---- 8 hours of mixed seeds and crops: a computer, two sowers, a Seed table with a line, a picker, a rover and a silo ----
  const ALWAYS = `for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true,configurable:true});`;
  const base = (a, b) => farm([[6, 4], [7, 4], [6, 5], [7, 5]], WALL, `for(const k of D.KEYS)S.up[k]=1;S.les={};delete S.sowLeft;S.up.drip=1;S.breed={lettuce:{fast:2,water:1}};S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,farmcart:1,farmpc:1,collectSeeds:1,compost:1,breeding:1};for(const k in S.plots)S.off['p'+k]=1;
    for(let i=0;i<6;i++)S.objs.push({id:100+i,k:'slim',x:${X0 + 24}+i%2*24,y:${Y0}+(i/2|0)*8,w:24,h:8,plot:{c:null,g:0,m:1}});
    S.objs.push({id:12,k:'picker',x:${X0 + 40},y:${Y0 + 26},w:16,h:16},{id:13,k:'farmcart',x:${X0 + 40},y:${Y0 + 56},w:16,h:16},{id:14,k:'silo',x:${X0 + 58},y:${Y0 + 56},w:22,h:14,items:{lettuce:6,potato:6}},
      {id:9,k:'sower',x:${X0 + 22},y:${Y0 + 26},w:16,h:16,inv:{lettuce:2,seedPotato:4},left:{},pick:'potato'},{id:10,k:'sower',x:${X0 + 58},y:${Y0 + 26},w:16,h:16,inv:{},left:{}});
    {const k=W.tileKey(${X0 + 78},${Y0 + 34}),[kx,ky]=k.split(',').map(Number),at=n=>(kx+n)+','+ky;S.belts[k]=2;S.hat[k]={t:'hin',c:0};S.belts[at(1)]=2;S.belts[at(2)]=2;S.hat[at(2)]={t:'hout',c:0};const r=W.tileRect(at(3));S.objs.push({id:15,k:'xseed',x:r.x,y:r.y-4,w:16,h:16,inv:{},out:{}});S.wires.push(['base','g15']);}
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 160},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}
    ${machine('farmpc', 20, X0 + 90, Y0 + 60, `,rows:[{k:'lettuce',n:${a}},{k:'potato',n:${b}}]`)}for(const i of [9,10])S.objs.find(o=>o.id===i).pc=20;S.nid=400;W.relayout();${ALWAYS}S.t=60;S.cr=77;S.st.harvest=S.st.plant=0;globalThis.ATE=0;`);
  // once a minute the player eats one of each crop, puts one in the Seed table when that is empty, and gives the first sower a crop when it runs out
  const TICK = ALLOF + `const silo=()=>W.obj('g14').items,tab=W.obj('g15'),serve=i=>{for(const k of ['lettuce','potato'])if(silo()[k]>2){silo()[k]--;ATE++;}const k=i%2?'lettuce':'potato';if(!Object.values(full(tab.inv)).length&&!Object.values(full(tab.out)).length&&silo()[k]>0){silo()[k]--;tab.inv[k]=1;}for(const k of ['lettuce','potato'])if(o.pc&&Z.supply(o,k)<1&&silo()[k]>0&&(o.inv[k]||Object.keys(full(o.inv)).length<2)){silo()[k]--;o.inv[k]=(o.inv[k]||0)+1;}},
    lay=()=>allOf('lettuce')+allOf('potato'),whole=s=>lay()+S.st.plant===s+3*(S.st.harvest-ATE),over=()=>{const s=F.survey();return Math.max(...c.rows.map(r=>(s.stock[r.k]||0)+(s.way[r.k]||0)-r.n));};`;
  await base(24, 16); await shot('eight-hours'); const away = await sw(TICK + `const s=lay();let bad=0,top=-99,seeds=0,ms=0;for(let i=0;i<480;i++){serve(i);const t=performance.now();M.catchUp(60);ms+=performance.now()-t;if(!whole(s))bad++;top=Math.max(top,over());seeds=Math.max(seeds,W.obj('g10').left.lettuce||0);}return {bad,top,ms,seeds,got:S.st.harvest,plant:S.st.plant,cr:S.cr,stock:{...silo()}}`);
  await base(24, 16); const home = await sw(TICK + `const s=lay();let bad=0,top=-99;for(let i=0;i<480;i++){serve(i);for(let j=0;j<600;j++){S.bar=S.air=1;M.sim(.1);}if(!whole(s))bad++;top=Math.max(top,over());}return {bad,top,got:S.st.harvest,plant:S.st.plant,cr:S.cr}`);
  console.log(`     8 hours away: ${Math.round(away.ms)} ms, ${away.got} harvested, ${away.plant} planted; at home ${home.got} and ${home.plant}`, away.stock);
  ok('8 hours at home and away: every seed and crop accounted for once a minute, no coins, never above the amounts, the same within 3%', [away.bad, home.bad, away.cr, home.cr, away.top <= 0, home.top <= 0, away.plant > 300, away.seeds > 0, Math.abs(home.plant / away.plant - 1) < .03], [0, 0, 77, 77, true, true, true, true, true]);
  await base(24, 16); ok('left alone it reaches both amounts and stops', await sw(TICK + `o.inv={lettuce:20,seedPotato:60};const s=lay();M.catchUp(28800);const a=S.st.plant,v=F.survey();M.catchUp(3600);return [whole(s),v.stock.lettuce+(v.way.lettuce||0),v.stock.potato+(v.way.potato||0),v.stock.lettuce,v.stock.potato,S.st.plant===a]`), [true, 24, 16, 24, 16, true]);
  // the same farm with something happening every minute, and the game closed and opened again after every hour
  await base(24, 16); const start = await sw(TICK + `return lay()`), chaos = { bad: 0, ate: 0, seen: {} }; let seed = 7;
  for (let hour = 0; hour < 8; hour++) {
    const r = await sw(TICK + `${ALWAYS}W.relayout();globalThis.ATE=${chaos.ate};let z=${seed},bad=0;const seen={},rnd=n=>{z=(z*48271)%2147483647;return z%n;},both=[o,W.obj('g10')];
      for(let i=0;i<60;i++){serve(i);const m=both[rnd(2)],act=['none','cut','link','pick','pause','order','bag','amount'][rnd(8)];let done=1;
        if(act==='link'){if(m.pc)F.disconnect(m);else F.connect(c,m);}else if(act==='pick'){const was=m.pick;gm.xmId=m.id;U.panel('machine');U.doX('xpick:'+['lettuce','potato','herbs',''][rnd(4)],1);U.panel(null);done=m.pick!==was;}else if(act==='bag'){gm.xmId=m.id;U.panel('machine');U.doX(rnd(2)?'xfeed':'xinbag',1);U.panel(null);}else if(act==='pause'){if(c.off)delete c.off;else c.off=1;}else if(act==='order')F.raiseRow(c,c.rows[1].k);else if(act==='amount')F.setRow(c,'lettuce',10+rnd(20));
        if(done)seen[act]=(seen[act]||0)+1;for(let j=0;j<240;j++){S.bar=S.air=1;S.power=S.core=act==='cut'&&j<120?0:20;gm.cut=act==='cut'&&j<120;M.sim(.25);}if(!whole(${start}))bad++;}
      S.last=Date.now();return {bad,seen,z,ate:ATE}`);
    chaos.bad += r.bad; chaos.ate = r.ate; seed = r.z; for (const k in r.seen) chaos.seen[k] = (chaos.seen[k] || 0) + r.seen[k];
    await reload();
  }
  const end = await sw(TICK + `globalThis.ATE=${chaos.ate};return [whole(${start}),S.cr,S.st.plant]`); console.log(`     8 hours with ${JSON.stringify(chaos.seen)} and 8 reloads: ${end[2]} planted`);
  ok('8 hours of cuts, disconnecting, other choices, pauses and reloads: nothing lost, doubled or paid in coins', [chaos.bad, end[0], end[1], end[2] > 100, Object.keys(chaos.seen).length], [0, true, 77, true, 8]);

  // ---- words ----
  await ev(`U.panel('help');U.doX('fg:go:how:Farm computer',1);U.hud()`); const words = await text('#helppage'); ok('the Field Guide tells what a seed is worth in a connected sower', [words.includes('a crop for 3 plants, a seed for one'), words.includes('Seeds, your backpack'), words.includes('You cannot take that back'), /undefined|NaN|[{}|]/.test(words)], [true, true, true, false]);

  // ---- a finger in the window of the sower, with 9 crops: every target is 44 by 44, and a drag brings each one into view ----
  nine = true; await load(); await ev(`D.SPR.wheat=D.SPR.lettuce;D.SPR.bean=D.SPR.strawberry;D.ITEMN.wheat='Wheat';D.ITEMN.bean='Climbing bean';document.querySelector('[data-m="play:1"]').click()`); await sleep(100); // their own names and pictures come with the crops
  const TAKE = '#machine [data-x="xinbag"]', ADD = '#machine [data-x="xfeed"]', PICK = k => `#machine [data-x="xpick:${k}"]`;
  // where a control is, and whether all of it can be seen and pressed: inside the window, below its title, with nothing over its corners
  const seen = sel => ev(`const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect(),p=document.querySelector('#machine').getBoundingClientRect(),top=document.querySelector('#mtitle').getBoundingClientRect().bottom,on=(x,y)=>e.contains(document.elementFromPoint(x,y));
    return {x:r.left+4,y:r.bottom-4,w:r.width,h:r.height,up:r.top<top,down:r.bottom>Math.min(p.bottom,innerHeight),free:r.left>=p.left&&r.right<=p.right&&[[4,4],[r.width-4,4],[4,r.height-4],[r.width-4,r.height-4],[r.width/2,r.height/2]].every(([x,y])=>on(r.left+x,r.top+y)),cut:e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1}`);
  // a slow drag over the window with a finger, or the wheel of a mouse
  const drag = async (finger, dy) => {
    const p = await ev(`const p=document.querySelector('#machine').getBoundingClientRect(),t=document.querySelector('#mtitle').getBoundingClientRect().bottom,b=Math.min(p.bottom,innerHeight);return {x:p.left+7,y:(t+b)/2}`);
    if (!finger) { await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.x, y: p.y, deltaX: 0, deltaY: -dy }); await sleep(150); return; }
    await touch('touchStart', { x: p.x, y: p.y - dy / 2 }); for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: p.x, y: p.y - dy / 2 + dy * i / 8 }); await sleep(16); } await sleep(80); await touch('touchEnd'); await sleep(80);
  };
  // brings a control into view as a player does and gives its place; null when that does not work
  const reach = async (sel, finger) => { for (let i = 0; i < 30; i++) { const s = await seen(sel); if (!s) throw Error('missing ' + sel); if (!s.up && !s.down) return s; await drag(finger, s.up ? 70 : -70); } return null; };
  const hitIt = async (sel, finger) => {
    const s = await reach(sel, finger); if (!s) throw Error('out of reach ' + sel);
    if (finger) { await touch('touchStart', s); await touch('touchEnd'); } else { await mouse('mousePressed', s); await mouse('mouseReleased', s); }
    await sleep(80); return s.w >= 43.99 && s.h >= 43.99 && s.free && !s.cut; // pressed near a corner, not in the middle
  };
  const SCREENS = [[320, 568], [390, 844], [568, 320], [844, 390], [1440, 900]];
  for (const [w, h] of SCREENS) {
    const finger = w < 1000, who = `${w} by ${h}, 9 crops`; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden('lettuce', { lettuce: 5, seedLettuce: 4 }, { crop: only(), left: { potato: 2 }, more: `S.bag={iron:8};gm.touchy=${finger};` }); await press('g9', finger); await shot(`nine-${w}x${h}`);
    ok(`${who}: the window stays on the screen and only scrolls up and down`, await ev(`U.hud();const p=document.querySelector('#machine'),r=p.getBoundingClientRect();return [p.classList.contains('on'),r.left>=0,r.right<=innerWidth,r.top>=0,r.bottom<=innerHeight,p.scrollWidth<=p.clientWidth,p.querySelectorAll('[data-x^="xpick:"]').length]`), [true, true, true, true, true, true, 10]);
    ok('Take all is 44 by 44, in reach and gives both slots back', [await hitIt(TAKE, finger), await sw(`return [full(o.inv),full(S.bag),o.left]`)], [true, [{}, { iron: 8, lettuce: 5, seedLettuce: 4 }, { potato: 2 }]]);
    ok('Add all puts them in again', [await hitIt(ADD, finger), await sw(`return [full(o.inv),full(S.bag),o.left]`)], [true, [{ lettuce: 5, seedLettuce: 4 }, { iron: 8 }, { potato: 2 }]]); await hitIt(TAKE, finger);
    const l = []; for (const k of ['bean', 'wheat', 'grapes', 'tomato', 'carrot', 'herbs', 'strawberry', 'potato', '', 'lettuce']) if (!await hitIt(PICK(k), finger) || await sw(`return o.pick||''`) !== k || !await ev(`return document.querySelector(${JSON.stringify(PICK(k))}).getAttribute('aria-pressed')==='true'`)) l.push(k || 'Nothing');
    ok('each crop is 44 by 44, in reach and can be chosen', l, []);
    if (finger) { const s = await reach(PICK('lettuce'), true), was = await ev(`return document.querySelector('#machine').scrollTop`); await touch('touchStart', s); for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: s.x, y: s.y - i * 8 }); await sleep(16); } await touch('touchEnd'); await sleep(80); const max = await ev(`const p=document.querySelector('#machine');return [p.scrollTop,p.scrollHeight-p.clientHeight]`); ok('a drag that starts on a crop scrolls when there is more to see, and chooses nothing', [max[1] < 2 || max[0] > was || was >= max[1] - 1, await sw(`return o.pick`)], [true, 'lettuce']); }
    ok('the last line can be read', !!await reach('#mout .note:last-child', finger)); await ev(`U.panel(null)`);
  }

  // ---- what a hatch brings to a connected sower cannot be taken back: the window says so, and Take all only gives back the two slots ----
  nine = false; await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100);
  const NOTE = '#machine #minv .note', KINDS = `['lettuce','potato','herbs']`;
  for (const [w, h] of SCREENS) {
    const finger = w < 1000, who = `${w} by ${h}`; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden('lettuce', { potato: 4, seedHerbs: 7 }, { crop: only(), left: { potato: 2 }, more: feed({ seedLettuce: 2, lettuce: 9 }) + pc([['lettuce', 40], ['potato', 1], ['herbs', 1]]) + `S.bag={iron:8};gm.touchy=${finger};` });
    const sum = await sw(ALLOF + `return ${KINDS}.map(allOf)`); await sw(`go(14)`); const left = await sw(`return {...o.left}`);
    ok(`${who}: the hatch fills what is opened and not the slots`, [left.lettuce >= 3, left.potato, await sw(`return full(o.inv)`)], [true, 2, { potato: 4, seedHerbs: 7 }]);
    await press('g9', finger); await shot(`credit-${w}x${h}`); const s = await reach(NOTE, finger), t = await text(NOTE);
    ok('the window says it, in reach and not cut off', [!!s && s.free && !s.cut, t.includes('What a hatch brings is opened at once'), t.includes('You cannot take it back'), (await text('#mout')).includes(`${left.lettuce} lettuce`)], [true, true, true, true]);
    const want = [{}, { iron: 8, potato: 4, seedHerbs: 7 }, left]; ok('Take all gives back both slots and leaves what was opened', [await hitIt(TAKE, finger), await sw(`return ${held}`)], [true, want]); await ev(`U.panel(null)`);
    ok('two reloads keep all of it', await twice(), [want, want]); ok('and every crop and seed is still there', await sw(ALLOF + `return ${KINDS}.map(allOf)`), sum);
    await sw(`F.disconnect(o)`); await (finger ? tap : click)('#modal button'); await press('g9', finger); ok('disconnected, the note goes away and what was opened stays', [await ev(`return [document.querySelector('#machine').classList.contains('on'),document.querySelectorAll(${JSON.stringify(NOTE)}).length]`), await sw(`return o.left.potato`), (await text('#mout')).includes('You cannot take these out')], [[true, 0], 2, true]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
