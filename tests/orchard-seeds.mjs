// The Orchard together with seeds, breeding, the Farm rover and the Farm computer, in headless Chromium: 9 seeds from a tree, one seed for one tree, four trees for 12 apples, stray beds, a dome that is lost with everything in it, and the windows by mouse and finger.
// node tests/orchard-seeds.mjs [screenshot folder]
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
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 300; i++) { await sleep(100); if ((await cdp('Runtime.evaluate', { expression: `document.readyState==='complete'&&location.href!=='about:blank'` })).result.result.value && await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
// a press only lands where it should once a frame was drawn with the camera in its new place (skyOff in render.js)
const spot = (x, y) => ev(`await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8], watertray: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  const [x, y] = await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
// opens slot 1 as if no time went by, and stops the clock of the game: only go() and catchUp() let time pass, also on a busy computer
const play = async () => { await ev(`const d=JSON.parse(V.slotRaw(1));d.last=Date.now();V.storeSlot(1,JSON.stringify(d));document.querySelector('[data-m="play:1"]').click();gm.paused=true`); await sleep(100); await zoom(2); };
const reload = async () => { await ev(`V.save()`); await load(); await play(); };

// ---- what every part below builds on ----
// a large glass dome behind a tube, with three tree beds (g1 to g3), a sower (g9) north of the middle one and a picker (g10) south of it
const DOME = [[8, 4, 'bigdome'], [9, 4, 'bigdome', 1], [9, 5, 'bigdome', 2], [8, 5, 'bigdome', 3]], ROOMS = [[6, 4], [7, 4, 'tube'], ...DOME], WALL = [6, 4, 'W'];
const CX = 24 + 56 * 9, CY = 80 + 56 * 5, SPOTS = [[CX - 40, CY - 24], [CX - 12, CY - 12], [CX + 16, CY - 24]];
const LIB = `const Q=await import('/js/plots.js'),K=await import('/js/picker.js'),Z=await import('/js/sower.js'),B=await import('/js/belts.js'),s=W.obj('g9'),o=W.obj('g10'),p=i=>W.obj('g'+i).plot,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  go=(t,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(t/h);i++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);}},trees=()=>[1,2,3].map(i=>p(i).c),kw=k=>Math.round((gm.wants[k]||0)*6000)/100;`;
const oa = code => ev(LIB + code);
// crops: what grows in the three beds. apples: what the sower has. out: what the picker holds. off: the machines that are left out
const orchard = ({ crops = [], apples = 0, left = {}, out = {}, off = [], rooms = ROOMS, more = '' } = {}) => farm(rooms, WALL, `for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,compost:1,picker:1,sower:1,green:1,shapes:1,drip:1,bigdome:1,apple:1};S.les={};S.worn.pack=0;delete S.sowLeft;Object.assign(S.st,{plant:0,harvest:0});gm.parts=[];gm.xmId=null;gm.paused=true;
  for(const [i,c] of ${JSON.stringify([0, 1, 2].map(i => crops[i] || {}))}.entries()){const [x,y]=${JSON.stringify(SPOTS)}[i];S.objs.push({id:i+1,k:'treebed',big:0,x,y,w:24,h:24,e:0,dust:0,plot:{c:null,g:0,m:0,...c}});}
  ${off.includes('sower') ? '' : `S.objs.push({id:9,k:'sower',big:0,x:${CX - 8},y:${CY - 30},w:16,h:16,e:0,dust:0,pick:'apple',inv:${JSON.stringify(apples ? { apple: apples } : {})},left:${JSON.stringify(left)}});`}
  ${off.includes('picker') ? '' : `S.objs.push({id:10,k:'picker',big:0,x:${CX - 8},y:${CY + 14},w:16,h:16,e:0,dust:0,out:${JSON.stringify(out)}});`}
  S.nid=Math.max(S.nid,20);Object.assign(M.P,{x:${CX + 24},y:${CY + 20}});${more}W.relayout();`);
const RIPE = { c: 'apple', g: 1, m: 1 }, YOUNG = { c: 'apple', g: .3, m: 1 };
// the other seven crops fill seven of the eight output slots, so apples have one slot of 64
const SEVEN = { lettuce: 64, potato: 64, strawberry: 64, herbs: 64, carrot: 64, tomato: 64, grapes: 64 };
// the dome is gone and greenhouse rooms stand in its place, as after a damaged save: the beds are inside, but not at home
const GONE = [...ROOMS.slice(0, 2), ...DOME.map(([x, y]) => [x, y, 'green'])], MOVE = 'Move this tree bed into a large glass dome first';
// six beds in reach of the sower, all whole in the dome. They overlap, which the growing itself does not mind
const MORE = `for(const [i,x,y] of [[4,${CX - 40},${CY}],[5,${CX - 12},${CY + 4}],[6,${CX + 16},${CY}]])S.objs.push({id:i,k:'treebed',big:0,x,y,w:24,h:24,e:0,dust:0,plot:{c:null,g:0,m:0}});`;
const thing = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:D.SIZE.${k}[0],h:D.SIZE.${k}[1],e:0,dust:0${more}});`;
// a Farm computer (20) with this list, steering the sowers in links
const pc = (n, links = [9]) => thing('farmpc', 20, CX + 24, CY + 26, `,rows:[{k:'apple',n:${n}}]`) + `for(const i of ${JSON.stringify(links)})S.objs.find(o=>o.id===i).pc=20;`;
const FARM = `const F=await import('/js/farmpc.js'),C=await import('/js/farmcart.js'),N=await import('/js/seeds.js'),c=W.obj('g20'),grows=()=>Q.spots().filter(q=>q.p.c==='apple').length,row=()=>Z.rowText(c,c.rows[0],F.survey()).t;`;
const os = code => oa(FARM + code);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  const KNOWS = `S.tech.collectSeeds=1;S.tech.breeding=1;S.tech.farmcart=1;S.tech.farmpc=1;`;

  // ---- seeds ----
  ok('apple seeds are an item with a name and a picture of their own', await os(`const {orchardSprites}=await import('/js/orchard-art.js');return [D.seedOf('apple'),D.cropOf('seedApple'),D.ITEMN.seedApple,D.SPR.seedApple===orchardSprites.seedApple,D.SEEDS.every(k=>D.SPR[k]),C.HUE.apple!==undefined&&D.KEYS.every(k=>C.HUE[k])]`), ['seedApple', 'apple', 'Apple seeds', true, true, true]);
  await orchard({ crops: [{ ...RIPE, f: 1 }], off: ['sower', 'picker'], more: KNOWS });
  ok('Take seeds: the three apples of a ripe tree are 9 seeds, and the tree stays', await os(`const w=N.seedsFrom(Q.spot('g1'));U.use('g1','cropSeeds');const a=[w,full(S.bag),p(1).c,p(1).n,p(1).g,'f' in p(1),S.st.harvest];U.use('g1','cropSeeds');return [a,full(S.bag)]`), [[{ k: 'seedApple', n: 9 }, { seedApple: 9 }, 'apple', 1, 0, false, 3], { seedApple: 9 }]);
  for (const [bag, room] of [[{ iron: 24 }, 8], [{ iron: 16 }, 16]]) {
    await orchard({ crops: [RIPE], off: ['sower', 'picker'], more: `${KNOWS}S.bag=${JSON.stringify(bag)};` });
    ok(`with room for ${room} seeds: ${room < 9 ? 'all three apples stay on the tree' : 'all 9 come'}`, await os(`const n=D.fitN('seedApple');U.use('g1','cropSeeds');return [n,S.bag.seedApple||0,p(1).g>=1,S.st.harvest]`), room < 9 ? [room, 0, true, 0] : [room, 9, false, 3]);
  }
  ok('the same worth as at the Seed table and in a sower: 3 for each apple', await os(`const X=await import('/js/machines.js'),d=X.procOf('seed');return [d.make.apple,X.givesOf(d),Z.sowValue('apple').plants,Z.sowValue('seedApple')]`), ['seedApple', 3, 3, { crop: 'apple', plants: 1 }]);
  await orchard({ off: ['sower', 'picker'], more: `${KNOWS}S.bag={seedApple:1};S.seed='apple';S.cr=60;` });
  ok('by hand one seed is one tree and costs no coins; the next one costs 60, and then there is nothing left', await os(`const a=[M.plantAt('g1','apple'),full(S.bag),S.cr,M.plantAt('g2','apple'),S.cr,Q.plantWhy(Q.spot('g3'),'apple'),M.plantAt('g3','apple')];return [...a,trees(),S.st.plant]`), [true, {}, 60, true, 0, 'Not enough credits', false, ['apple', 'apple', null], 2]);
  await orchard({ off: ['sower', 'picker'], rooms: GONE, more: `${KNOWS}S.bag={seedApple:2};` });
  ok('a stray bed takes no seed, and waiting for one sets none apart', await os(`M.P.queue=[{k:'plot',i:'g1',seed:'apple'}];const b=N.nextBill('apple');M.P.queue=[];return [M.plantAt('g1','apple'),S.bag.seedApple,b.have,Q.plantWhy(Q.spot('g1'),'apple')]`), [false, 2, 2, MOVE]);
  await orchard({ crops: [RIPE], off: ['sower', 'picker'], more: KNOWS });
  ok('a harvest as seeds that is still waiting counts for 9 in the bar, and a tree bed in the dome takes 1 of them', await os(`M.P.queue=[{k:'use',id:'g1',cmd:'cropSeeds'},{k:'plot',i:'g2',seed:'apple'}];const b=N.nextBill('apple');M.P.queue=[];return [b.have,b.seeds,b.cost]`), [8, 1, 0]);
  await orchard({ off: ['picker'], more: `${KNOWS}Object.assign(S.objs.find(o=>o.id===9),{inv:{seedApple:1,apple:1}});` });
  ok('the sower pays one seed for a tree first, and then opens an apple for the other two', await os(`go(4.05);const a=[full(s.inv),full(s.left)];go(9);return [a,full(s.inv),full(s.left),trees(),S.st.plant]`), [[{ apple: 1 }, {}], {}, { apple: 1 }, ['apple', 'apple', 'apple'], 3]);

  // ---- breeding ----
  await orchard({ crops: [{ c: 'apple', g: 0, m: 1 }], more: `${KNOWS}S.breed={apple:{fast:3,water:3}};` });
  ok('an improved apple takes 15% less time and 24% less water, for one plant', await os(`const A=await import('/js/water.js'),q=Q.spot('g1');return [+Q.slowOf(q.t,'apple').toFixed(3),A.drink(q),Q.yieldOf(q.t,'apple')]`), [.85, .76, 3]);

  // ---- the Farm computer: apples, not trees ----
  for (const [want, trees] of [[12, 4], [13, 5], [3, 1], [1, 1]]) {
    await orchard({ apples: 4, off: ['picker'], more: KNOWS + MORE + pc(want) });
    ok(`to keep ${want} apples the sower plants ${trees} tree${trees > 1 ? 's' : ''} of six beds`, await os(`go(60);return [grows(),F.survey().way.apple,s.inv.apple*3+(s.left.apple||0),S.st.plant,row(),S.cr]`), [trees, trees * 3, 12 - trees, trees, 'Enough on the way', 200]);
  }
  await orchard({ apples: 2, off: ['picker'], more: KNOWS + MORE + thing('sower', 8, CX + 8, CY - 30, `,pick:'apple',inv:{apple:2},left:{}`) + pc(12, [8, 9]) });
  ok('two sowers at once together plant four as well', await os(`let most=0;for(let i=0;i<1200;i++){go(.05);most=Math.max(most,grows());}return [most,grows(),S.st.plant]`), [4, 4, 4]);
  await orchard({ crops: [RIPE, { ...YOUNG, a: 0 }], apples: 2, out: { apple: 3 }, more: KNOWS + MORE + pc(15) + thing('chest', 30, CX - 50, CY + 26, `,items:{apple:3}`) + thing('farmcart', 31, CX - 24, CY + 34, `,items:{apple:3},cart:{x:${CX - 16},y:${CY + 42},h:1,do:'dock',to:null,t:0}`) });
  ok('chest 3, and on the way picker 3, rover 3 and one ripe tree 3; a tree with Automatic work off does not count', await os(`const v=F.survey();return [v.stock.apple,v.way.apple,F.missing(c.rows[0],v)]`), [3, 9, 3]);
  ok('so one more tree is enough', await os(`S.objs=S.objs.filter(o=>o.k!=='picker'&&o.k!=='farmcart');W.obj('g30').items.apple=9;go(30);return [grows(),S.st.plant,row()]`), [3, 1, 'Enough on the way']);
  await orchard({ apples: 2, off: ['picker'], rooms: GONE, more: KNOWS + pc(12) });
  ok('with only stray beds it plants and spends nothing, and the list says to move them', await os(`go(30);return [grows(),s.inv.apple,full(s.left),row(),kw('sower')]`), [0, 2, {}, MOVE, 0]);

  // ---- the rover ----
  await orchard({ crops: [RIPE, RIPE, RIPE], off: ['sower'], more: KNOWS + thing('farmcart', 31, CX - 40, CY + 16) + thing('chest', 30, CX - 40, CY + 4, `,items:{}`) + `S.objs=S.objs.filter(o=>o.id!==1);` });
  ok('the rover brings all apples of the picker to the chest, none lost', await os(`const sum=()=>(o.out.apple||0)+(W.obj('g30').items.apple||0)+(W.obj('g31').items.apple||0);let bad=0;for(let i=0;i<2400;i++){go(.05);if(sum()!==S.st.harvest)bad++;}return [bad,S.st.harvest,W.obj('g30').items.apple]`), [0, 6, 6]);

  // ---- a dome that is lost with everything in it, opened twice ----
  // in the south east quarter: a tree with ripe apples, a rover with 8 apples on the road, its dock, a Farm computer, a Breeding table and a Seed table
  const SX = 24 + 56 * 9, SY = 80 + 56 * 5;
  const lost = async keep => {
    await orchard({ crops: [{ ...RIPE, n: 2 }], apples: 1, left: { apple: 1 }, off: ['picker'], more: `${KNOWS}S.breed={apple:{fast:1}};S.objs=S.objs.filter(o=>o.id===1||o.id===9);Object.assign(S.objs[0],{x:${SX + 8},y:${SY + 8}});Object.assign(S.objs[1],{x:${SX - 24},y:${SY + 8},inv:{apple:1,seedApple:5}});
      ${thing('farmcart', 31, SX + 32, SY + 8, `,items:{apple:7,lettuce:1},cart:{x:${SX + 28},y:${SY + 36},h:0,do:'home',to:null,t:0}`)}${thing('farmpc', 20, SX - 24, SY + 26, `,rows:[{k:'apple',n:12}]`)}S.objs[1].pc=20;${thing('breeder', 32, SX - 42, SY + 8)}${thing('xseed', 33, SX - 24, SY - 12, `,inv:{},out:{seedApple:6}`)}Object.assign(M.P,{x:${24 + 56 * 6 + 28},y:${80 + 56 * 4 + 28}});` });
    await ev(`V.save();const d=JSON.parse(JSON.stringify(S));d.rooms=${JSON.stringify([...ROOMS.slice(0, 2), ...keep])};V.storeSlot(1,JSON.stringify(d));gm.slot=0`); await load(); await play();
    const said = await ev(`return [...document.querySelectorAll('#modal p')].map(p=>p.textContent).join(' ')`); await ev(`document.querySelector('#modal').style.display='none'`); return said;
  };
  const HAS = `const q=i=>W.obj('g'+i),has=()=>[p(1).c,p(1).g>=1,p(1).n,full(q(9).inv),full(q(9).left),q(9).pc,full(q(31).items),q(20).rows,!!q(32),full(q(33).inv),full(q(33).out),S.breed,S.objs.length];`;
  const ALL = ['apple', true, 2, { apple: 1, seedApple: 5 }, { apple: 1 }, 20, { apple: 7, lettuce: 1 }, [{ k: 'apple', n: 12 }], true, {}, { seedApple: 6 }, { apple: { fast: 1 } }, 6];
  for (const [who, keep] of [['cut off', [DOME[2]]], ['on open ground', [DOME[0]]]]) {
    const said = await lost(keep); ok(`dome lost, ${who}: the window tells it, and everything is still there, once`, [/could not be repaired/.test(said), /Its tree waits/.test(said), await os(HAS + `return has()`)], [true, true, ALL]);
    ok(`${who}: the loaded rover keeps its crops, and nothing is planted or spent`, await os(HAS + `go(60);return [has(),grows(),S.st.plant,S.cr]`), [ALL, 1, 0, 200]);
    for (const time of ['once', 'twice']) { await reload(); ok(`${who}: opened again ${time}: the same, and nothing more is said`, await os(HAS + `return [has(),S.fixes]`), [ALL, []]); }
    const id = who === 'cut off' ? '' : ` and it is on its dock`; ok(`${who}: the rover stands somewhere real${id}`, await os(`const r=W.obj('g31');return [Number.isFinite(r.cart.x),C.cartLoad(r),W.inRoom(r.cart.x,r.cart.y)||C.cartHome(r)]`), [true, 8, true]);
  }
  const back = await lost(DOME.slice(0, 3)); ok('one missing quarter comes back around all of it: rover, computer and tables count as indoors', [/is whole again/.test(back), await os(HAS + `return [has(),S.rooms.length,Q.atHome(Q.spot('g1')),S.objs.filter(o=>o.astray).length]`)], [true, [ALL, 6, true, 0]]);

  // ---- by mouse and finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    const fits = () => ev(`const p=document.querySelector('.panel.on')||document.querySelector('#ctx'),r=p.getBoundingClientRect();return [r.left>=0,r.right<=innerWidth+1,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1]`), FITS = [true, true, true, true];
    await orchard({ crops: [RIPE], off: ['sower', 'picker'], more: `${KNOWS}gm.touchy=${finger};S.seed='apple';` });
    await menu('g1', finger); ok(`${who}: the menu of a ripe tree offers 9 seeds instead of 3 apples`, await ev(`const b=document.querySelector('#ctx [data-cmd="cropSeeds"]');return [/9 apple seeds instead of 3 apples/.test(b.title+b.getAttribute('aria-label')+b.innerText+b.outerHTML)]`), [true]); await shot(`tree-${who}`);
    await hit('#ctx [data-cmd="cropSeeds"]'); await done(); ok('and gives them', await os(`return [full(S.bag),p(1).c]`), [{ seedApple: 9 }, 'apple']); await sleep(PAUSE);
    await ev(`U.hud()`); ok('the bar shows the 9 seeds', await ev(`return document.querySelector('#seeds .on small').innerText.trim()`), '9'); await shot(`bar-${who}`);
    await press('g2', finger); ok('a press on an empty tree bed plants one tree from one seed', await os(`return [p(2).c,S.bag.seedApple,S.cr]`), ['apple', 8, 200]);
    await orchard({ crops: [YOUNG, YOUNG], apples: 2, off: ['picker'], more: KNOWS + MORE + pc(12) + `gm.touchy=${finger};` }); await oa(`go(.1)`); await press('g20', finger); await ev(`U.hud()`);
    ok('the window of the Farm computer counts apples', [/6 on the way/.test(await text('#minv')), await fits()], [true, FITS]); await shot(`computer-${who}`); await ev(`U.panel(null)`);
    await orchard({ apples: 2, rooms: GONE, off: ['picker'], more: KNOWS + pc(12) + `gm.touchy=${finger};` }); await oa(`go(1)`); await ev(`gm.xmId=20;U.panel('machine');U.hud()`); ok('beside stray beds it says to move them, and fits', [(await text('#minv')).includes(MOVE), await fits()], [true, FITS]); await shot(`stray-${who}`); await ev(`U.panel(null);gm.touchy=false`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('the Field Guide tells the 9 seeds of a tree and has no holes', await ev(`const b=Object.values((await import('/js/guide.js')).helpBook()).flat(),h=id=>b.find(p=>p.id===id).h,l=[h('mat:seedApple'),h('crop:apple'),b.find(p=>/Collecting and using seeds/.test(p.t)).h];return [/9 seeds for one tree, instead of its 3 apples/.test(l[0]),/9 seeds instead of 3 apples/.test(l[2]),l.some(t=>/undefined|NaN/.test(t))]`), [true, true, false]);

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
