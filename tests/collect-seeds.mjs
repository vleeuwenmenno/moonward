// Collecting seeds, in headless Chromium: the items and the project, taking seeds from a ripe plant, a full backpack, planting by hand with seeds and coins, what is shown while beds wait, the sower with crops and seeds, one belt with both, saving, 8 hours, and words, by mouse and finger.
// node tests/collect-seeds.mjs [screenshot folder]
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
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// ---- what every part below builds on ----
const RIPE = c => ({ c, g: 1, m: 1 }), PX = X0 + 64, PY = Y0 + 20;
const count = sel => ev(`return document.querySelectorAll(${JSON.stringify(sel)}).length`);
const LIB = `const Q=await import('/js/plots.js'),Z=await import('/js/seeds.js'),Z2=await import('/js/sower.js'),o=W.obj('g9'),q=i=>Q.spot(i).p,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  go=(s,h=.05)=>{for(let i=0;i<Math.round(s/h);i++){S.t=60;S.power=S.core=20;gm.cut=false;S.air=S.bar=1;gm.genOn=false;M.sim(h);}};`;
const cs = code => ev(LIB + code);
const sower = (pick, inv = {}, left = {}) => `S.tech.sower=1;S.objs.push({id:9,k:'sower',big:0,x:${PX},y:${PY},w:16,h:16,e:0,dust:0,pick:'${pick}',inv:${JSON.stringify(inv)},left:${JSON.stringify(left)}});W.relayout();`;
// a garden bed (0), a slim planter (g3), a pot (g4), a deep bed (g5) and a growing shelf (g6). No water, so nothing grows by itself. The pot is out of reach of the machines
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 2}];W.applyPos();for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,collectSeeds:1};S.les={};S.st.plant=0;S.st.harvest=0;S.worn.pack=0;delete S.sowLeft;
  ${plant(3, 'slim', X0 + 28, Y0 + 40, 0)}${plant(4, 'pot', X0 + 4, Y0 + 40, 0, { a: 0 })}${plant(5, 'deepbed', X0 + 84, Y0 + 28, 0)}${plant(6, 'gshelf', X0 + 56, Y0 + 44, 0)}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 28}});for(const [i,c] of Object.entries(${JSON.stringify(crop)}))Object.assign((await import('/js/plots.js')).spot(/^g/.test(i)?i:+i).p,c);${more}`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the items and the project ----
  ok('every crop has seeds as an item of their own, with a name, a picture and a stack', await ev(`return D.KEYS.map(k=>{const s=D.seedOf(k);return D.cropOf(s)===k&&/ seeds$/.test(D.ITEMN[s])&&D.SPR[s]?.length===8&&!!D.INFO[s]&&!!D.WHERE[s]&&D.maxN(s,'bag')===8&&D.maxN(s,'x')===64&&D.canStore(s)&&D.BULK.includes(s)&&!D.BOX.hold.ok(s)&&!D.canPlace(s);}).every(Boolean)&&D.SEEDS.length===D.KEYS.length`));
  ok('names', await ev(`return ['lettuce','herbs','grapes'].map(k=>D.ITEMN[D.seedOf(k)])`), ['Lettuce seeds', 'Herb seeds', 'Grape seeds']);
  ok('the project: Farming, Tier 2, after Potatoes, 3 field and 3 tech packs', await ev(`const t=D.TECH.collectSeeds;return [t[0],t[1],t[3],D.costOf('collectSeeds'),t[5],(await import('/js/tree.js')).techIcon('collectSeeds').includes('<')]`), ['Farming', 2, ['potato'], { sci1: 3, sci2: 3 }, 'Collect seeds', true]);
  ok('it is optional: only Breeding, which is optional too, comes after it, and no crop, pack or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('collectSeeds')),D.RECIPES.filter(r=>r[3].some(c=>D.SEEDS.some(s=>c[s]))).length,G.MI.some(m=>/collectSeeds|as seeds/.test(m.map(String).join()))]`), [['breeding'], 0, false]);

  // ---- taking seeds, by mouse and finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await garden({ 0: RIPE('potato') }, `S.tech={beds:1,potato:1};S.les={};gm.touchy=${finger};`); await menu('p0', finger, finger); ok(`${who}: before the project the menu does not offer it`, await count('#ctx [data-cmd="cropSeeds"]'), 0); await ev(`U.hideCtx()`);
    for (const [id, i, k, n, left] of [['p0', 0, 'lettuce', 3, null], ['g3', 'g3', 'potato', 3, null], ['g6', 'g6', 'strawberry', 6, 'strawberry'], ['g6', 'g6', 'lettuce', 6, null]]) {
      await garden({ [i]: RIPE(k) }, `gm.touchy=${finger};`); await menu(id, finger, finger); if (i === 'g6') await shot(`menu-${k}-${who}`);
      ok(`${who}: the button says how many ${k} seeds`, await ev(`const b=document.querySelector('#ctx [data-cmd="cropSeeds"]'),r=document.querySelector('#ctx').getBoundingClientRect();return [b.title,b.textContent,b.offsetHeight>=36,r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight]`), [`Harvest as ${n} ${k} seeds instead of ${n / 3} ${k}`, 'Take seeds', true, true]);
      await hit('#ctx [data-cmd="cropSeeds"]'); await done(); await sleep(PAUSE);
      ok(`${n} seeds and no crop${left ? ', and the plants stay for their next fruit' : ''}`, await cs(`return [full(S.bag),q(${JSON.stringify(i)}).c,q(${JSON.stringify(i)}).n||0,q(${JSON.stringify(i)}).g<.1,S.st.harvest,S.cr]`), [{ [`seed${k[0].toUpperCase()}${k.slice(1)}`]: n }, left, left ? 1 : 0, true, n / 3, 200]);
    }
    await garden({ 0: RIPE('lettuce') }, `gm.touchy=${finger};`); await press('p0', finger); ok(`${who}: an ordinary press still harvests the crop`, await cs(`return full(S.bag)`), { lettuce: 1 });
    await garden({ 0: { c: 'lettuce', g: .6, m: 1 } }, `gm.touchy=${finger};`); await menu('p0', finger, finger); ok('an unripe plant does not offer it', await count('#ctx [data-cmd="cropSeeds"]'), 0); await ev(`U.hideCtx()`);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ g6: { ...RIPE('tomato'), f: 1, a: 0, l: 2 } }); ok('switches stay and plant food is used up, as after any harvest', await cs(`U.use('g6','cropSeeds');const p=q('g6');return [p.a,p.l,'f' in p,p.n,full(S.bag)]`), [0, 2, false, 1, { seedTomato: 6 }]);

  // ---- a full backpack: all or nothing ----
  const FULL4 = more => `S.bag={iron:8,copper:8,silicon:8,${more}};`;
  for (const [i, n, room] of [['0', 3, 2], ['"g6"', 6, 5]]) for (const [have, good] of [[8 - room, false], [8 - n, true]]) {
    await garden({ [i.replace(/"/g, '')]: RIPE('lettuce') }, FULL4(`seedLettuce:${have}`)); const id = i === '0' ? 'p0' : 'g6';
    ok(`room for ${8 - have} of ${n}: ${good ? 'all of them' : 'nothing happens'}`, await cs(`const c=JSON.stringify([S.bag,q(${i}),S.st]);U.use('${id}','cropSeeds');return [c===JSON.stringify([S.bag,q(${i}),S.st]),S.bag.seedLettuce,q(${i}).c,S.salv.length]`), good ? [false, 8, null, 0] : [true, have, 'lettuce', 0]);
    if (!good) ok('and it says why', (await floats()).at(-1), `Make room in your backpack for ${n} lettuce seeds`);
  }
  await garden({ 0: RIPE('lettuce') }); ok('twice gives no more', await cs(`U.use('p0','cropSeeds');U.use('p0','cropSeeds');return full(S.bag)`), { seedLettuce: 3 });
  await garden({ 0: RIPE('lettuce') }, `S.tech.picker=1;S.objs.push({id:12,k:'picker',big:0,x:${PX},y:${PY},w:16,h:16,e:0,dust:0});W.relayout();`); ok('a picker that was first leaves nothing to take, and nothing is planted or paid', await cs(`M.addTask({k:'use',id:'p0',cmd:'cropSeeds',i:'p0cropSeeds'});go(4.05);const t=M.P.queue.shift();if(M.begin(t))M.finish(t);return [full(S.bag),full(W.obj('g12').out),q(0).c,S.cr]`), [{}, { lettuce: 1 }, null, 200]);

  // ---- planting by hand: seeds first, then coins ----
  const pays = async (name, bag, cr, k, i, want) => { await garden({}, `S.bag=${JSON.stringify(bag)};S.cr=${cr};S.seed='${k}';`); const id = i ? `g${i}` : 'p0'; const said = await cs(`return Z.billText(Z.nextBill('${k}',Q.manyOf(Q.spot(${i ? `'g${i}'` : 0}).t)),Q.manyOf(Q.spot(${i ? `'g${i}'` : 0}).t))`); await press(id, false); ok(name, [said, ...await cs(`return [full(S.bag),S.cr,q(${i ? `'g${i}'` : 0}).c]`)], want); };
  await pays('a matching seed is planted for nothing', { seedPotato: 2 }, 50, 'potato', 0, ['uses 1 seed', { seedPotato: 1 }, 50, 'potato']);
  await pays('also without any coins', { seedPotato: 1 }, 0, 'potato', 0, ['uses 1 seed', {}, 0, 'potato']);
  await pays('seeds of another crop stay, and the crop costs coins', { seedLettuce: 5 }, 50, 'potato', 0, ['costs 5', { seedLettuce: 5 }, 45, 'potato']);
  await pays('without enough coins nothing is planted, and the seeds stay', { seedLettuce: 5 }, 4, 'potato', 0, ['costs 5', { seedLettuce: 5 }, 4, null]);
  await pays('a shelf takes two seeds', { seedLettuce: 3 }, 50, 'lettuce', 6, ['uses 2 seeds', { seedLettuce: 1 }, 50, 'lettuce']);
  await pays('or one seed, and coins for the other plant', { seedStrawberry: 1 }, 50, 'strawberry', 6, ['uses 1 seed and costs 12', {}, 38, 'strawberry']);
  await pays('one seed without coins for the other plant: nothing at all', { seedStrawberry: 1 }, 11, 'strawberry', 6, ['uses 1 seed and costs 12', { seedStrawberry: 1 }, 11, null]);
  await pays('lettuce stays free for who cannot pay', {}, 1, 'lettuce', 0, ['free', {}, 1, 'lettuce']);
  await pays('also for two on a shelf', {}, 3, 'lettuce', 6, ['free', {}, 3, 'lettuce']);
  await pays('a seed goes first, and the other plant of the shelf is free then', { seedLettuce: 1 }, 1, 'lettuce', 6, ['uses 1 seed, the rest is free', {}, 1, 'lettuce']);
  await pays('and costs its price with enough coins', { seedLettuce: 1 }, 3, 'lettuce', 6, ['uses 1 seed and costs 2', {}, 1, 'lettuce']);
  await garden({}, `S.bag={seedPotato:3};S.up.potato=0;S.seed='potato';`); ok('a crop you may not grow yet is not planted from seeds either', await cs(`return [Q.plantWhy(Q.spot(0),'potato')]`), ['You do not have that seed yet']);
  await garden({}, `S.bag={seedPotato:3};S.seed='potato';`); ok('and soil that does not suit it keeps the seeds', await cs(`return [M.plantAt('g6','potato'),S.bag.seedPotato]`), [false, 3]);
  await garden({ 0: { c: 'lettuce', g: .5, m: 1 } }, `S.bag={seedPotato:3};S.seed='potato';`); ok('a job for a bed where something grows by now takes no seed and no coins', await cs(`const t={k:'plot',i:0,seed:'potato'};const a=M.begin(t);M.finish(t);return [a,S.bag.seedPotato,S.cr,q(0).c]`), [0, 3, 200, 'lettuce']);

  // ---- what is shown is what it takes, also while other beds wait ----
  await garden({}, `S.bag={seedPotato:3};S.cr=7;S.seed='potato';`);
  ok('with beds waiting, the next one shows what is left for it', await cs(`const bill=(i,k='potato')=>Z.billText(Z.nextBill(k,Q.manyOf(Q.spot(i).t),i),Q.manyOf(Q.spot(i).t)),l=[bill(0)];M.P.queue=[{k:'plot',i:0,seed:'potato'},{k:'plot',i:'g3',seed:'potato'},{k:'plot',i:'g5',seed:'potato'}];l.push(bill(0),bill('g5'),bill('g4'),Z.nextBill('potato').have);
    M.P.queue.push({k:'plot',i:'g4',seed:'lettuce'});l.push(Z.nextBill('potato').cr);const b=Z.nextBill('lettuce',2);l.push(Z.billText(b,2));return l`), ['uses 1 seed', 'uses 1 seed', 'uses 1 seed', 'costs 5', 0, 5, 'costs 4']);
  ok('a waiting bed that cannot be paid counts for nothing, and one with seeds to take adds them', await cs(`S.bag={};S.cr=4;M.P.queue=[{k:'plot',i:0,seed:'potato'}];const a=Z.nextBill('potato').cr;Object.assign(q('g3'),{c:'potato',g:1,m:1});M.P.queue=[{k:'use',id:'g3',cmd:'cropSeeds',i:'g3cropSeeds'}];return [a,Z.nextBill('potato')]`), [4, { seeds: 1, cost: 0, have: 3, cr: 4 }]);
  await garden({}, `S.bag={seedLettuce:3};S.cr=1;S.seed='lettuce';`); ok('planting all of them takes exactly that: 3 seeds first, and the last plants are free', await cs(`for(const i of [0,'g3','g5','g6'])M.addTask({k:'plot',i});const said=Z.nextBill('lettuce');run(30,()=>!M.P.cur&&!M.P.queue.length);return [said.have,said.cost,full(S.bag),S.cr,[0,'g3','g5','g6'].map(i=>q(i).c)]`), [0, 0, {}, 1, ['lettuce', 'lettuce', 'lettuce', 'lettuce']]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'phone' : 'desktop', sel = finger ? '#seeds .on' : '#seeds [data-seed="potato"]';
    await garden({}, `S.bag={seedPotato:2};S.seed='potato';gm.touchy=${finger};`); await sleep(60); await shot(`bar-${who}`);
    const small = () => ev(`U.hud();const b=document.querySelector('${sel}');return [b.querySelector('small').textContent,(b.getAttribute('aria-label')||b.title).includes('uses 1 of your')]`);
    ok(`${who}: the bar shows how many seeds there are instead of the price`, await small(), ['2', true]);
    await press('p0', finger); ok('and counts down with every bed', await small(), ['1', true]); await press('g3', finger); ok('after the last one the price is back', [await small(), await ev(`return S.cr`)], [['5', false], 200]);
    await garden({}, `S.bag={seedLettuce:1};S.seed='lettuce';gm.touchy=${finger};`); await menu('g6', finger, finger); ok('the menu of an empty shelf says what both plants take', await ev(`return U.statsOf('g6').rows.find(r=>r[0]==='Seeds')[1]`), '2 × Lettuce, uses 1 seed and costs 2 coins'); await ev(`U.hideCtx()`);
    if (!finger) { const p = await ev(`const r=W.item('g6');return [r.x+r.w/2,r.y+r.h/2]`); await mouse('mouseMoved', await spot(...p), { buttons: 0 }); await sleep(60); ok('and so does the line under the pointer', await text('#tip'), 'Plant 2 × lettuce, uses 1 seed and costs 2'); }
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- the sower: crops for three plants, seeds for one ----
  await garden({}, sower('lettuce', { seedLettuce: 5 })); ok('a seed is one plant, and a shelf takes two', await cs(`go(16.2);return [[0,'g3','g5','g6'].map(i=>q(i).c),full(o.inv),o.left,S.cr,S.st.plant]`), [['lettuce', 'lettuce', 'lettuce', 'lettuce'], {}, {}, 200, 5]);
  await garden({}, sower('lettuce', { lettuce: 2, seedLettuce: 1 }, { lettuce: 1 })); ok('the rest of an opened crop goes first, then seeds, and only then another crop', await cs(`const l=[];for(let i=0;i<4;i++){go(4.02);l.push([full(o.inv),{...o.left}]);}return [l,S.st.plant]`), [[[{ lettuce: 2, seedLettuce: 1 }, {}], [{ lettuce: 2 }, {}], [{ lettuce: 1 }, { lettuce: 2 }], [{ lettuce: 1 }, {}]], 5]);
  await garden({}, sower('potato', {}) + `S.bag={seedPotato:8,seedLettuce:8,potato:4,lettuce:4};gm.xmId=9;Object.assign(M.P,{x:${PX + 8},y:${PY + 18}});U.panel('machine');`); await click('#machine [data-x="xfeed"]');
  ok('its window takes the chosen crop and its seeds, each in a slot of its own', await cs(`U.hud();return [full(o.inv),full(S.bag),o.inList.length,new Set([...document.querySelectorAll('#minv [data-cell^="xmi9,"]')].map(e=>e.dataset.cell)).size,U.statsOf('g9').rows.find(r=>r[0]==='Enough for')[1]]`), [{ potato: 4, seedPotato: 8 }, { seedLettuce: 8, lettuce: 4 }, 2, 2, '20 plants']); await shot('sower'); ok('and says what a seed is worth', (await text('#mout')).includes('One crop is enough for 3, a seed for 1'));
  await click('#machine [data-x="xpick:lettuce"]'); ok('another choice gives both back', await cs(`return [o.pick,full(o.inv),full(S.bag)]`), ['lettuce', {}, { seedPotato: 8, seedLettuce: 8, potato: 4, lettuce: 4 }]); await ev(`U.panel(null)`);
  await garden({}, sower('lettuce', { seedLettuce: 2 }) + `for(const i of [0,'g3','g5','g6'])(await import('/js/plots.js')).spot(i).p.a=0;`); await menu('g9'); await click('#ctx [data-cmd="take"]'); await done(); ok('with seeds in it, it cannot be picked up', [await ev(`return S.objs.some(o=>o.id===9)`), (await floats()).at(-1)], [true, 'Take the seeds out first']);

  // ---- crops and seeds on one belt: neither blocks the other ----
  const feed = items => `{const k=W.tileKey(${PX - 4},${PY + 8}),[kx,ky]=k.split(',').map(Number),at=n=>(kx-n)+','+ky;S.belts[k]=0;S.hat[k]={t:'hin',c:0};S.belts[at(1)]=0;S.belts[at(2)]=0;S.hat[at(2)]={t:'hout',c:0};const cr=W.tileRect(at(3));S.objs.push({id:11,k:'chest',x:cr.x-8,y:cr.y-1,w:16,h:10,items:${JSON.stringify(items)}});W.relayout();}`;
  const shelfOnly = `for(const i of [0,'g3','g5'])(await import('/js/plots.js')).spot(i).p.a=0;`;
  await garden({}, sower('lettuce', { seedLettuce: 1 }) + feed({ lettuce: 3 }) + shelfOnly); ok('one seed is not enough for a shelf, and the crop behind it still comes in', await cs(`go(12);return [q('g6').c,full(o.inv),o.left]`), ['lettuce', { lettuce: 2 }, { lettuce: 2 }]);
  await garden({}, sower('lettuce', { lettuce: 64 }) + feed({ seedLettuce: 3 }) + shelfOnly + `(await import('/js/plots.js')).spot('g6').p.a=0;`); ok('a full slot of crops does not stop seeds', await cs(`go(12);return [full(o.inv),Object.keys(S.bits).length]`), [{ lettuce: 64, seedLettuce: 3 }, 0]);
  await garden({}, sower('lettuce') + feed({ lettuce: 80, seedLettuce: 80 }) + shelfOnly + `(await import('/js/plots.js')).spot('g6').p.a=0;`); ok('a belt fills one slot of each at most, so neither takes the place of the other', await cs(`const t={k:'hin'};go(30);const p=Z2.sowerPort(o);o.inv={lettuce:64};const a=[p.room('lettuce'),p.room('seedLettuce')];o.inv={seedLettuce:64};const b=[p.room('lettuce'),p.room('seedLettuce')];o.inv={seedLettuce:128};const c=[p.room('lettuce'),p.room('seedLettuce'),p.room('seedPotato'),p.room('potato')];return [a,b,c]`), [[0, 64], [64, 0], [0, 0, 0, 0]]);

  // ---- saving ----
  await garden({}, sower('lettuce', { lettuce: 4, seedLettuce: 7 }, { lettuce: 1 }) + `S.bag={seedPotato:3,seedHerbs:2};for(const i of [0,'g3','g5','g6'])(await import('/js/plots.js')).spot(i).p.a=0;`); await reload();
  ok('a reload keeps the crops and the seeds of a sower, and those in the backpack, in a v7 save', await cs(`return [S.v,o.pick,full(o.inv),o.left,full(S.bag),S.tech.collectSeeds]`), [7, 'lettuce', { lettuce: 4, seedLettuce: 7 }, { lettuce: 1 }, { seedPotato: 3, seedHerbs: 2 }, 1]);
  const clean = o => ev(`const f=V.fresh();f.objs=[{id:9,k:'sower',x:0,y:0,...${o}}];const g=V.merge(JSON.parse(JSON.stringify(f))).objs[0];return [g.pick??null,g.inv,g.inList]`);
  ok('a damaged sower keeps one crop and its seeds, in two slots', [await clean(`{pick:'potato',inv:{lettuce:3,seedPotato:5,potato:2,seedLettuce:9,iron:1,seedIron:2,seed:3},inList:[{k:'seedPotato',n:5,x:1,y:0},{k:'iron',n:1,x:0,y:0}]}`), await clean(`{pick:'potato',inv:{seedPotato:128}}`), await clean(`{pick:'potato',inv:{seedPotato:500,potato:2}}`), await clean(`{pick:'herbs',inv:{seedLettuce:2,lettuce:1,potato:3}}`)],
    [['potato', { seedPotato: 5, potato: 2 }, [{ k: 'seedPotato', n: 5, x: 1, y: 0 }]], ['potato', { seedPotato: 128 }, []], ['potato', { potato: 2, seedPotato: 64 }, []], ['herbs', { lettuce: 1, seedLettuce: 2 }, []]]);

  // ---- nothing lost or doubled in 8 hours, at home and away: hand, sower and picker ----
  const WHOLE = `const stock=()=>{let c=0,s=0;for(const l of [S.bag,...S.objs.flatMap(o=>[o.inv,o.out,o.items])])for(const k in l||{}){if(k==='lettuce')c+=l[k];if(k==='seedLettuce')s+=l[k];}for(const b of Object.values(S.bits)){if(b.k==='lettuce')c++;if(b.k==='seedLettuce')s++;}return c*3+s+(o.left.lettuce||0);},value=()=>stock()+S.st.plant-S.st.harvest*3;`;
  const long = () => garden({}, sower('lettuce', { seedLettuce: 64, lettuce: 40 }) + feed({ seedLettuce: 500, lettuce: 500 }) + `S.tech.picker=1;S.objs.push({id:12,k:'picker',big:0,x:${X0 + 44},y:${PY},w:16,h:16,e:0,dust:0});for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 80},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}S.nid=400;for(const p of (await import('/js/plots.js')).spots().map(q=>q.p))Object.defineProperty(p,'m',{get:()=>1,set(){},enumerable:true});W.relayout();S.cr=77;`);
  await long(); const away = await cs(WHOLE + `const a=value();M.catchUp(28800);return [value()-a,S.st.harvest,S.cr]`), home = await (await long(), cs(WHOLE + `const a=value();let worst=0;for(let i=0;i<288000;i++){S.bar=S.air=1;S.power=S.core=20;M.sim(.1);if(i%5000===0)worst=Math.max(worst,Math.abs(value()-a));}return [worst,S.st.harvest,S.cr]`));
  console.log(`     8 hours: ${away[1]} harvested away, ${home[1]} at home`); ok('8 hours of sowing seeds and crops: every plant came from one seed or a third of a crop, and no coins were used', [away[0], home[0], away[2], home[2], away[1] > 500, Math.abs(away[1] / home[1] - 1) < .03], [0, 0, 77, 77, true, true]);

  // ---- words ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const who = finger ? 'phone' : 'desktop';
    await garden({}, `S.les={};gm.touchy=${finger};`); await ev(`(await import('/js/guide.js')).newLessons();U.doX('fg:go:les:collect',1);U.panel('help');U.doX('fg:go:les:collect',1);U.hud()`); const l = await text('#helppage'); await shot(`lesson-${who}`);
    ok(`${who}: the lesson has words for this device`, [l.includes(finger ? 'Press and hold a ripe plant' : 'Right-click a ripe plant'), /undefined|NaN|[{}|]/.test(l)], [true, false]);
    await ev(`U.doX('fg:go:how:Collecting and using seeds',1);U.hud()`); const h = await text('#helppage'); await shot(`how-${who}`); ok('the page about seeds tells how much to keep and how to share it out', [h.includes('at least 1 of every 3'), h.includes('splitter'), h.includes('sorter'), h.includes('6 seeds instead of 2 crops'), /undefined|NaN|[{}|]/.test(h)], [true, true, true, true, false]);
    await ev(`U.doX('fg:go:mat:seedPotato',1);U.hud()`); const s = await text('#helppage'); ok('and every kind of seed has a page', [s.includes('Potato seeds'), s.includes('3 seeds for each plant'), /undefined|NaN|[{}|]/.test(s)], [true, true, false]); await ev(`U.panel(null)`);
  }

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
