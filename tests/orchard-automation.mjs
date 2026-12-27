// The Orchard together with the Automatic picker, the Automatic sower and plant food, in headless Chromium: three apples or none, one plant paid for one tree, nothing outside a dome, an hour at home and away, reloads, the bench and words, by mouse and finger.
// node tests/orchard-automation.mjs [screenshot folder]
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

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  await orchard(); ok('the test farm: every bed is whole in the dome, nothing overlaps, and both machines reach all three', await oa(`const {wholeInDome}=await import('/js/rooms.js'),l=S.objs;return [l.slice(0,3).every(b=>!!wholeInDome(b)),l.every(b=>W.fitsOut(b,'g'+b.id)),Z.sowerInfo(s).places,K.pickerInfo(o).places]`), [true, true, 3, 3]);

  // ---- the picker: three apples or none ----
  await orchard({ crops: [RIPE], off: ['sower'] }); ok('one harvest is three apples in the output, and the tree stays', await oa(`go(4.05);return [full(o.out),p(1).c,p(1).n,p(1).g<.1,S.st.harvest,gm.parts.length]`), [{ apple: 3 }, 'apple', 1, true, 3, 9]);
  for (const [have, got] of [[60, 63], [61, 64], [62, 62], [63, 63], [64, 64]]) {
    await orchard({ crops: [RIPE], out: { ...SEVEN, apple: have }, off: ['sower'] });
    ok(`${have} of 64 in the last slot: ${got > have ? 'it picks all three' : 'the tree keeps all three, without power'}`, await oa(`go(9);const b=K.pickerState(o).blocked;return [o.out.apple,p(1).g>=1,p(1).n||0,S.st.harvest,b,K.pickerText(o),kw('picker')]`), got > have ? [got, false, 1, 3, false, 'Waiting for ripe plants', 0] : [got, true, 0, 0, true, 'Output is full', 0]);
  }
  await orchard({ crops: [RIPE], out: { ...SEVEN, apple: 62 }, off: ['sower'] }); ok('as soon as one is taken out it picks, once', await oa(`go(5);o.out.apple--;go(4.05);const a=[o.out.apple,S.st.harvest];go(9);return [...a,o.out.apple,S.st.harvest]`), [64, 3, 64, 3]);
  await orchard({ crops: [RIPE, RIPE], out: { ...SEVEN, apple: 59 }, off: ['sower'] }); ok('of two ripe trees it takes the one that fits and leaves the other whole', await oa(`go(20);return [o.out.apple,[1,2].filter(i=>p(i).g>=1).length,S.st.harvest]`), [62, 1, 3]);
  await orchard({ crops: [RIPE], out: { ...SEVEN, apple: 61 }, off: ['sower'] }); ok('room that is gone halfway: it waits with the work it has done', await oa(`go(2);o.out.apple=62;go(6);const a=[o.out.apple,p(1).g>=1,o.prog>1.9&&o.prog<2.1];o.out.apple=61;go(2.1);return [...a,o.out.apple,S.st.harvest]`), [62, true, true, 64, 3]);
  await orchard({ crops: [RIPE], off: ['sower'], more: `S.objs.push({id:11,k:'picker',big:0,x:${CX - 32},y:${CY + 10},w:16,h:16,e:0,dust:0,out:{}});` }); ok('two pickers never share or double a tree', await oa(`go(9);return [(o.out.apple||0)+(W.obj('g11').out.apple||0),S.st.harvest,p(1).n]`), [3, 3, 1]);
  await orchard({ crops: [{ ...RIPE, a: 0 }], off: ['sower'] }); ok('Automatic work off keeps the apples for you', await oa(`go(9);return [full(o.out),p(1).g]`), [{}, 1]);
  await orchard({ crops: [{ ...RIPE, n: 2 }], off: ['sower'], rooms: GONE }); ok('ripe apples on a stray tree can still be picked, and then it waits', await oa(`go(4.05);const a=full(o.out);go(60);return [a,full(o.out),p(1).g,p(1).c]`), [{ apple: 3 }, { apple: 3 }, 0, 'apple']);

  // ---- the sower: one plant for one tree ----
  await orchard({ apples: 1, off: ['picker'] }); ok('one apple is enough for three trees, one every 4 s, and it spends no credits', await oa(`const l=[];for(let i=0;i<3;i++){go(4.05);l.push([trees().filter(Boolean).length,s.inv.apple||0,s.left.apple||0]);}go(20);return [l,S.st.plant,S.cr,kw('sower')]`), [[[1, 0, 2], [2, 0, 1], [3, 0, 0]], 3, 200, 0]);
  ok('a fourth waits for another apple', await oa(`Q.emptyPlot(p(1));go(9);const a=[p(1).c,S.st.plant,Z.sowerText(s)];s.inv.apple=1;go(4.05);return [...a,p(1).c,s.left.apple,S.st.plant]`), [null, 3, 'Waiting for apples', 'apple', 2, 4]);
  await orchard({ apples: 2, rooms: GONE, off: ['picker'] }); ok('outside a dome nothing is planted or spent, without power, and it says what to do', await oa(`go(30);const n=Z.sowerInfo(s);return [trees(),s.inv.apple,full(s.left),S.st.plant,S.cr,kw('sower'),s.prog,n.empty,n.fit,Z.sowerText(s)]`), [[null, null, null], 2, {}, 0, 200, 0, 0, 3, 0, MOVE]);
  ok('nor from an opened apple, and no bed at the front of the list hides the reason', await oa(`s.inv={};s.left={apple:2};S.objs.unshift({id:12,k:'pot',big:0,x:${CX - 24},y:${CY + 10},w:8,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});go(9);return [s.left.apple,trees(),Z.sowerText(s)]`), [2, [null, null, null], MOVE]);
  await orchard({ apples: 1, off: ['picker'], more: `Object.assign(S.objs.find(o=>o.id===1),{x:${CX - 54},y:${CY - 54}});` });
  ok('with one stray bed on the glass beside two good ones only the good ones are planted', await oa(`go(20);return [Z.sowerInfo(s).places,trees(),s.left.apple,S.st.plant,Z.sowerText(s)]`), [3, [null, 'apple', 'apple'], 1, 2, MOVE]);
  ok('moved into the dome it gets the tree that was left, but not while it is still in hand', await oa(`I.startMove('g1');I.dragItem(${SPOTS[0]});const good=gm.arrD.ok;go(9);const a=[good,p(1).c,s.left.apple];I.endMove(true);await new Promise(f=>setTimeout(f,20));run(5,()=>!gm.arr);go(4.05);return [a,p(1).c,full(s.left),S.st.plant]`), [[true, null, 1], 'apple', {}, 3]);
  await orchard({ apples: 1, off: ['picker'] }); ok('a dome that goes in the middle of the work costs nothing', await oa(`go(3);S.rooms=${JSON.stringify(GONE)};W.relayout();go(9);return [trees(),s.inv.apple,full(s.left)]`), [[null, null, null], 1, {}]);
  await orchard({ off: ['picker'], more: `S.objs.push({id:12,k:'pot',big:0,x:${CX - 24},y:${CY + 10},w:8,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});Object.assign(S.objs.find(o=>o.id===9),{pick:'lettuce',inv:{lettuce:3}});` }); ok('ordinary crops leave tree beds alone', await oa(`go(30);return [trees(),p(12).c,s.inv.lettuce,s.left.lettuce,Z.sowerText(s)]`), [[null, null, null], 'lettuce', 2, 2, 'Only an apple tree grows in a tree bed']);

  // ---- plant food and compost ----
  await orchard({ crops: [YOUNG], off: ['sower'], more: `S.bag={plantfood:3};` });
  ok('one plant food for one tree, until the picker takes its three apples', await oa(`U.use('g1','cropFeed');const a=[S.bag.plantfood,p(1).f,Q.foodFor(Q.spot('g1').t)];U.use('g1','cropFeed');a.push(S.bag.plantfood);p(1).g=1;go(4.05);return [a,p(1).f??0,'f' in p(1),o.out.apple]`), [[2, 1, 1, 2], 0, false, 3]);
  ok('a compost bin takes apples like any crop', await oa(`const X=await import('/js/machines.js'),b={k:'xcompost',pick:'apple'};return [X.takes(b,'apple'),X.makes(b)]`), [true, { apple: 'plantfood' }]);

  // ---- an hour at home and away ----
  // one apple in the sower, three empty beds, and a hatch and belt from the picker to a chest. The soil stays wet; day and night, lamps and power are real
  const HOUR = `S.tankw={};{const [kx,ky]=W.tileKey(${CX - 12},${CY + 22}).split(',').map(Number),t=n=>(kx-n)+','+ky;for(const n of [0,1])S.belts[t(n)]=2;S.hat[t(0)]={t:'hout',c:0};S.hat[t(1)]={t:'hin',c:0};const r=W.tileRect(t(2));S.objs.push({id:15,k:'chest',x:r.x-8,y:r.y-1,w:16,h:10,items:{}});}
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${CX - 60}+i*30,y:${CY + 70},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true});S.t=60;`;
  // every apple is in the chest, on the belt, in a machine or on nothing at all: what was picked, and the one that was sown
  const SUM = `const sum=()=>(W.obj('g15').items.apple||0)+(o.out.apple||0)+(s.inv.apple||0)+Object.values(S.bits).filter(b=>b.k==='apple').length,fine=()=>S.st.harvest%3===0&&sum()===S.st.harvest+(S.st.plant?0:1)&&S.st.plant===3-(s.left.apple||0)-3*(s.inv.apple||0)&&[1,2,3].reduce((a,i)=>a+(p(i).n||0),0)*3===S.st.harvest,res=()=>({got:S.st.harvest,plant:S.st.plant,chest:W.obj('g15').items.apple||0,fine:fine(),cr:S.cr});`;
  const hour = () => orchard({ apples: 1, more: HOUR });
  await hour(); const live = await oa(SUM + `let bad=-1;for(let i=0;i<36000;i++){S.bar=S.air=1;M.sim(.1);if(bad<0&&!fine())bad=i;}return {...res(),bad}`);
  await hour(); const away = await oa(SUM + `M.catchUp(3600);return res()`);
  console.log(`     an hour at home: ${live.got} apples from 3 trees, ${live.chest} in the chest; away: ${away.got} and ${away.chest}`);
  ok('an hour at home, checked at every step: nothing lost or doubled, 1 apple for 3 trees, no credits', [live.bad, live.fine, live.plant, live.cr, live.got >= 45], [-1, true, 3, 200, true]);
  ok('an hour away: the same', [away.fine, away.plant, away.cr, Math.abs(away.got - live.got) <= 3], [true, 3, 200, true]);
  await hour(); ok('an hour with everything full: three trees keep nine apples, and nothing is lost', await oa(`Object.assign(W.obj('g15'),{items:{potato:8*64}});o.out=${JSON.stringify({ ...SEVEN, apple: 62 })};for(const k of Object.keys(S.belts)){delete S.belts[k];delete S.hat[k];}W.relayout();s.inv={};for(const i of [1,2,3])Object.assign(p(i),{c:'apple',g:1});M.catchUp(3600);const a=[o.out.apple,S.st.harvest,[1,2,3].every(i=>p(i).g>=1)];for(let i=0;i<3600;i++){S.bar=S.air=1;M.sim(1);}return [a,o.out.apple,S.st.harvest]`), [[62, 0, true], 62, 0]);
  await orchard({ apples: 1, rooms: GONE, crops: [YOUNG], more: `S.t=60;` }); ok('an hour away with stray beds: no apple spent, no growth', await oa(`M.catchUp(3600);return [s.inv.apple,full(s.left),trees(),p(1).g,S.st.plant,S.st.harvest]`), [1, {}, ['apple', null, null], .3, 0, 0]);

  // ---- saving ----
  await orchard({ crops: [RIPE, { c: 'apple', g: .5, m: .7, n: 2, f: 1 }], apples: 1, left: { apple: 1 }, out: { ...SEVEN, apple: 62 } }); await reload();
  ok('a reload keeps trees, apples and what was left, without a repair', await oa(`const f=V.merge(JSON.parse(JSON.stringify(S))).fixes,b=W.obj('g2').plot;return [p(1).g>=1,b.c,b.n,b.f,s.pick,s.inv.apple,s.left.apple??0,trees()[2],S.st.plant,o.out.apple,f]`), await ev(`return [true,'apple',2,1,'apple',1,1,null,0,62,[]]`));
  ok('and afterwards the rules are the same', await oa(`go(9);const a=[o.out.apple,p(1).g>=1,trees()[2],s.inv.apple,full(s.left)];o.out.apple=61;go(4.05);return [a,o.out.apple,S.st.harvest]`), [[62, true, 'apple', 1, {}], 64, 3]);
  await orchard({ crops: [RIPE], apples: 1, more: `S.objs.push({id:12,k:'pot',big:0,x:${CX - 24},y:${CY + 10},w:8,h:8,e:0,dust:0,plot:{c:null,g:0,m:0}});` }); await oa(`go(2)`); await ev(`S.last=Date.now()`); await reload(); ok('in the middle of both jobs: three apples and one plant, once', await oa(`const a=[o.prog>1.9,s.prog>1.9,full(o.out),S.st.plant];go(2.1);return [a,full(o.out),S.st.harvest,trees().filter(Boolean).length,full(s.inv),s.left.apple,S.st.plant]`), [[true, true, {}, 0], { apple: 3 }, 3, 2, {}, 2, 1]);
  ok('damaged: a bed whose dome is lost keeps its tree, and the machines their apples', await oa(`const d=JSON.parse(JSON.stringify(S));d.rooms=${JSON.stringify(GONE)};const a=V.merge(d),b=V.merge(JSON.parse(JSON.stringify(a))),f=id=>a.objs.find(o=>o.id===id);return [f(1).plot.c,f(1).astray,full(f(10).out),f(9).left,a.fixes.length,b.fixes.length]`), ['apple', 1, { apple: 3 }, { apple: 2 }, 1, 0]);
  ok('a dome that is mended while loading has its beds at home: the rooms are cleaned first', await oa(`const d=JSON.parse(JSON.stringify(S));d.rooms=d.rooms.filter(r=>r[0]!==9||r[1]!==5);const a=V.merge(d);return [a.rooms.length,a.objs.filter(o=>o.astray).length]`), [6, 0]);

  // ---- a dome that is lost while loading, with farm machines in it (dome-repair.js, comeHome() and cutOff() in world.js) ----
  // a second dome on the first room has an empty bed (g2), a sower (g11) and a picker (g12). In the south east quarter of the first dome stand a ripe tree (g1), a
  // sower with an opened apple (g9), a picker with room for two apples (g10), a compost bin with apples (g13) and the astronaut
  const HX = 24 + 56 * 7, HY = 80 + 56 * 6, SX = 24 + 56 * 9, SY = 80 + 56 * 5, SAFE = [[6, 5, 'bigdome'], [7, 5, 'bigdome', 1], [7, 6, 'bigdome', 2], [6, 6, 'bigdome', 3]], FREE = [HX + 28, HY - 12];
  const CORNERED = { 1: [8, 8], 9: [32, 8], 10: [32, 24], 13: [8, 32], me: [36, 44] }, ROUND = { 1: [8, 8], 9: [-24, 8], 10: [-24, 24], 13: [-8, 8], me: [0, 36] }; // on the floor of one square room, and inside the glass of the whole dome
  const stranded = async (keep, at = CORNERED) => {
    await orchard({ crops: [{ ...RIPE, n: 2, f: 1 }], apples: 1, left: { apple: 1 }, out: { ...SEVEN, apple: 62 }, rooms: [...ROOMS.slice(0, 2), ...SAFE, ...DOME], more: `S.objs=S.objs.filter(q=>q.id!==3);const put=(i,x,y)=>Object.assign(S.objs.find(q=>q.id===i),{x,y});${[1, 9, 10].map(i => `put(${i},${SX + at[i][0]},${SY + at[i][1]});`).join('')}put(2,${HX - 40},${HY - 24});
      S.objs.push({id:11,k:'sower',big:0,x:${HX - 8},y:${HY - 30},w:16,h:16,e:0,dust:0,pick:'apple',inv:{},left:{}},{id:12,k:'picker',big:0,x:${HX - 8},y:${HY + 14},w:16,h:16,e:0,dust:0,out:{}},{id:13,k:'xcompost',big:0,x:${SX + at[13][0]},y:${SY + at[13][1]},w:D.SIZE.xcompost[0],h:D.SIZE.xcompost[1],e:0,dust:0,pick:'lettuce',inv:{apple:4},out:{plantfood:2}});Object.assign(M.P,{x:${SX + at.me[0]},y:${SY + at.me[1]}});` });
    // the rooms go out of the save and not out of the farm that is open, or the astronaut would put a suit on first
    await ev(`V.save();const d=JSON.parse(JSON.stringify(S));d.rooms=${JSON.stringify([...ROOMS.slice(0, 2), ...SAFE, ...keep])};V.storeSlot(1,JSON.stringify(d));gm.slot=0`); await load(); await play();
    const said = await ev(`return [...document.querySelectorAll('#modal p')].map(p=>p.textContent).join(' ')`); await ev(`document.querySelector('#modal').style.display='none'`); return said;
  };
  // everything that could get lost or doubled
  const HAS = `const q=i=>W.obj('g'+i),has=()=>[p(1).c,p(1).g>=1,p(1).n,p(1).f,q(9).pick,full(q(9).inv),full(q(9).left),q(10).out.apple,q(10).out.grapes,full(q(13).inv),full(q(13).out),S.objs.length];`, ALL = ['apple', true, 2, 1, 'apple', { apple: 1 }, { apple: 1 }, 62, 64, { apple: 4 }, { plantfood: 2 }, 7];
  for (const [who, keep, cut] of [['in a room that is cut off', [DOME[2]], true], ['on open ground', [DOME[0]], false]]) {
    const said = await stranded(keep), room = await ev(`return [S.rooms.length,S.rooms.at(-1),W.inRoom(${SX + 20},${SY + 20}),W.cutOff(${SX + 20},${SY + 20})]`);
    ok(`dome lost, ${who}: no room is made up, and the window tells of the dome`, [room, /could not be repaired/.test(said), /Its tree waits/.test(said)], [[7, [...keep[0].slice(0, 2), 'green'], cut, cut], true, true]);
    ok(`${who}: the astronaut can get to the airlock`, await ev(`W.rebuild();return [W.cutOff(M.P.x,M.P.y),W.indoors(M.P.x,M.P.y)?W.meOK():W.atLarge(M.P.x,M.P.y)]`), [false, true]);
    ok(`${who}: tree, machines and everything in them are still there, once`, await oa(HAS + `return has()`), ALL);
    ok(`${who}: the sower opens no apple there and the full picker leaves the apples on the tree`, await oa(HAS + `go(30);return [has(),S.st.harvest,S.st.plant,S.cr]`), [ALL, 0, 0, 200]);
    await ev(`S.t=60;M.catchUp(3600)`); ok(`${who}: nor in an hour away`, await oa(HAS + `return [has(),S.st.harvest,S.st.plant]`), [ALL, 0, 0]);
    await reload(); ok(`${who}: opened again nothing changes and nothing is said`, await oa(HAS + `return [has(),S.fixes,S.rooms.length]`), [ALL, [], 7]);
    // the same Move as a player: into the other dome, where that sower and picker go on with it
    const move = (id, x, y) => oa(`Object.assign(M.P,{x:${24 + 56 * 6 + 28},y:${80 + 56 * 4 + 28},path:[],queue:[],cur:null});I.startMove('${id}');I.dragItem(${x},${y});const good=gm.arrD.ok;I.endMove(true);await new Promise(f=>setTimeout(f,20));run(60,()=>!gm.arr);const r=W.item('${id}');return [good,!!gm.arr,r.x===${x}&&r.y===${y}]`);
    ok(`${who}: the tree can be moved into the other dome with its apples`, [await move('g1', FREE[0] - 12, FREE[1] - 12), await oa(HAS + `return [has(),Q.atHome(Q.spot('g1'))]`)], [[true, false, true], [ALL, true]]);
    ok(`${who}: the picker there takes its three apples once, and the sower plants the empty bed from one apple`, await oa(HAS + `q(11).inv.apple=1;go(4.05);const a=[full(q(12).out),p(1).n,p(1).f??0,p(2).c,q(11).left.apple,S.st.harvest,S.st.plant];go(9);return [a,full(q(12).out),q(10).out.apple,q(9).inv.apple,q(9).left.apple,S.st.harvest,S.st.plant,S.cr]`), [[{ apple: 3 }, 3, 0, 'apple', 2, 3, 1], { apple: 3 }, 62, 1, 1, 3, 1, 200]);
    ok(`${who}: the full picker can be moved in too, with all it holds`, [await move('g10', HX - 32, HY + 12), await oa(`return [o.out.apple,Object.keys(full(o.out)).length,S.objs.filter(q=>q.k==='picker').length]`)], [[true, false, true], [62, 8, 2]]);
  }
  ok('two parts that agree bring the dome back around the machines, and they go on', [/is whole again/.test(await stranded(DOME.slice(0, 2), ROUND)), await oa(HAS + `const a=has(),b=[S.rooms.length,S.objs.filter(o=>o.astray).length];o.out.apple=61;go(4.05);return [a,b,o.out.apple,S.st.harvest]`)], [true, [ALL, [10, 0], 64, 3]]);

  // ---- the research bench ----
  ok('the basic bench studies the farm machines, and the Orchard and its dome need the AI computer', await ev(`const N=await import('/js/bench.js');return ['compost','picker','sower','bigdome','apple'].map(N.needsAI)`), [false, false, false, true, true]);
  await orchard({ more: `S.up.lab=1;delete S.off.lab;W.applyPos();delete S.up.aicomp;S.up.apple=0;delete S.tech.apple;delete S.tech.sower;S.res=null;S.bag={sci1:5,sci2:11,sci3:6};` });
  ok('on the bench: the sower first, then apples once the computer is in, each paid once', await oa(`const N=await import('/js/bench.js'),study=id=>{N.startProject(id);const on=S.res?.id===id;for(let i=0;i<4000&&S.res;i++)go(.25,{h:.25});return [on,!!S.tech[id]];};const a=study('apple'),b=study('sower');const packs=full(S.bag);S.up.aicomp=1;const c=study('apple');return [a,b,packs,c,full(S.bag),D.owns('apple'),D.known('treebed')]`), [[false, false], [true, true], { sci2: 6, sci3: 6 }, [true, true], {}, true, true]);

  // ---- by mouse and finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await orchard({ crops: [RIPE], more: `gm.touchy=${finger};S.bag={apple:1};delete S.objs.find(o=>o.id===9).pick;` });
    await press('g9', finger); await hit('#machine [data-x="xpick:apple"]'); await hit('#machine [data-x="xfeed"]'); await ev(`U.hud()`); await shot(`sower-${who}`);
    ok(`${who}: choosing apples and adding one is enough for 3 plants`, [await oa(`return [s.pick,full(s.inv),full(S.bag)]`), /Enough for 3 plants/.test(await text('#mout'))], [['apple', { apple: 1 }, {}], true]);
    await oa(`go(8.1);U.panel(null)`); ok('the two empty beds are planted and the ripe tree is picked', await oa(`return [trees(),s.left.apple,full(o.out)]`), [['apple', 'apple', 'apple'], 1, { apple: 3 }]);
    await press('g10', finger); await hit('#machine [data-x="xoutbag"]'); ok('Take all brings three apples', await oa(`return [full(o.out),full(S.bag)]`), [{}, { apple: 3 }]); await shot(`picker-${who}`); await ev(`U.panel(null)`);
    await orchard({ crops: [RIPE], out: { ...SEVEN, apple: 62 }, off: ['sower'] }); await oa(`go(1)`); await press('g10', finger); ok('a full picker says so', (await text('#mstat')).startsWith('Output is full. Take something out')); await ev(`U.panel(null)`);
    await orchard({ apples: 1, rooms: GONE, off: ['picker'] }); await oa(`go(1)`); await press('g9', finger); await ev(`U.hud()`);
    ok('beside stray beds the window of the sower says to move them, and fits', [(await text('#mstat')).startsWith(MOVE), await ev(`const p=document.querySelector('#machine'),r=p.getBoundingClientRect();return [r.left>=0,r.right<=innerWidth+1,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1]`)], [true, [true, true, true, true]]); await shot(`stray-${who}`); await ev(`U.panel(null)`);
    await menu('g9', finger); ok('and so does its menu', await ev(`return U.statsOf('g9').rows.find(r=>r[0]==='Status')[1]`), MOVE); await shot(`stray-menu-${who}`); await ev(`U.hideCtx()`);
    await orchard({ crops: [RIPE, YOUNG, YOUNG], apples: 1 }); await menu('g1', finger); ok('the menu of a tree names the picker', await ev(`const r=Object.fromEntries(U.statsOf('g1').rows);return [r['Each harvest'],r['Automatic work']]`), ['3 apples', 'Picked when ripe, Planted when empty']); await shot(`tree-${who}`); await ev(`U.hideCtx();gm.touchy=false`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('the Field Guide keeps apples out of the water tray', await ev(`const b=Object.values((await import('/js/guide.js')).helpBook()).flat(),h=b.find(p=>p.id==='crop:apple').h,l=b.find(p=>p.id==='crop:lettuce').h;return [/In a water tray/.test(h),/In a water tray/.test(l)]`), [false, true]);

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
