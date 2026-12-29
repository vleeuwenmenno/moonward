// The Automatic picker, in headless Chromium: project, recipe, placing, reach, pace, room, races with the player and other pickers, the switch on every growing place, belts, blackouts, saving, being away and words, by mouse and finger.
// node tests/picker.mjs [screenshot folder]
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
const farm = (rooms, lock, more = '') => ev(`gm.paused=false;S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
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
  await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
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
  const [x, y] = await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// ---- what every part below builds on ----
const picker = (id, x, y, more = '') => `S.objs.push({id:${id},k:'picker',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const RIPE = c => ({ c, g: 1, m: 1 }), PX = X0 + 64, PY = Y0 + 20;
const LIB = `const Q=await import('/js/plots.js'),K=await import('/js/picker.js'),B=await import('/js/belts.js'),o=W.obj('g9'),q=i=>Q.spot(i).p,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  go=(s,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(s/h);i++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);}},kw=()=>Math.round((gm.wants.picker||0)*6000)/100;`;
const pk = code => ev(LIB + code);
// a garden bed, a slim planter, a deep bed and a growing shelf around one picker (9), the astronaut out of the way
// It stands still until a press or a menu starts the game again: otherwise the frames between here and a measurement already count as work
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 40 - 40 + 2}];W.applyPos();for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,picker:1};S.les={};S.st.harvest=0;
  ${plant(3, 'slim', X0 + 28, Y0 + 40, 0)}${plant(5, 'deepbed', X0 + 84, Y0 + 28, 0)}${plant(6, 'gshelf', X0 + 56, Y0 + 44, 0)}${picker(9, PX, PY)}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 28}});for(const [i,c] of Object.entries(${JSON.stringify(crop)}))Object.assign((await import('/js/plots.js')).spot(/^g/.test(i)?i:+i).p,c);${more};gm.paused=true;`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the project and the recipe ----
  ok('the project: Farming, Tier 2, after Potatoes and Hatches, 5 field and 5 tech packs', await ev(`const t=D.TECH.picker;return [t[0],t[1],t[3],D.costOf('picker'),t[5],t[3].every(i=>D.TECH[i][1]<=t[1])]`), ['Farming', 2, ['potato', 'hatch'], { sci1: 5, sci2: 5 }, 'Automatic picker', true]);
  ok('it is optional: only the sower, also optional, comes after it, and no recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('picker')),Object.keys(D.GATE).filter(k=>D.gatesOf(k).includes('picker')),D.RECIPES.filter(r=>r[3].some(c=>c.picker)).length,G.MI.some(m=>/picker/i.test(JSON.stringify(m)+m.map(String).join()))]`), [['sower'], [], 0, false]);
  ok('only both projects open it', await ev(`return [{},{potato:1},{hatch:1},{potato:1,hatch:1}].map(t=>{S.tech=t;return D.openTech('picker');})`), [false, false, false, true]);
  ok('every item table knows it, it takes no cable and it is kept when you pass out', await ev(`return [D.PART.picker,D.ITEMN.picker,D.TAG.picker,!!D.SPR.picker,!!D.INFO.picker,D.SIZE.picker,D.maxN('picker','bag'),D.canPlace('picker'),D.canStore('picker'),D.keeps('picker'),W.plugs({k:'picker'})]`), ['Automatic picker', 'Automatic picker', 'Picker', true, true, [16, 16], 1, true, true, true, false]);
  await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,hatch:1,picker:1};S.up.printer=1;delete S.off.print;W.applyPos();W.relayout();S.mat={ironbar:5,copperbar:3,wafer:3}`);
  ok('it prints for exactly 5 iron plates, 3 copper ingots and 3 wafers', await ev(`gm.st='base';M.craft('picker');for(let i=0;i<200;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.picker,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing, moving and picking up ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,hatch:1,picker:1};S.bag={picker:1};S.les={};U.panel('build')`); await hit('#build [data-place="picker"]');
    ok(`${who}: Build finds a free place`, await ev(`return [gm.NEW?.k,gm.arrD?.ok]`), ['picker', true]); await zoom(1); await sleep(80); await shot(`place-${who}`); await zoom(finger ? 1.6 : 2);
    await hit('[data-mv="0"]'); ok('✕ keeps it in the backpack', await ev(`return [S.objs.length,S.bag.picker]`), [0, 1]);
    await ev(`I.startPlace('picker')`); await hit('[data-mv="1"]'); await done(); ok('✓ sets it up, and its lesson comes', await ev(`return [S.objs.map(o=>[o.k,o.w,o.h]),S.bag.picker,!!S.les.picker]`), [[['picker', 16, 16]], 0, true]);
    const id = await ev(`return 'g'+S.objs[0].id`); await ev(`S.objs[0].out={lettuce:2}`); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('with crops in it, it stays', [await ev(`return [S.objs.length,S.bag.picker]`), (await floats()).at(-1)].flat(), [1, 0, 'Take the crops out first']);
    await ev(`S.objs[0].out={}`); await sleep(PAUSE); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('empty, it comes back whole', await ev(`return [S.objs.length,S.bag.picker]`), [0, 1]); await sleep(PAUSE);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ g3: RIPE('lettuce') });
  ok('only on a free floor inside', await pk(`const t=(x,y)=>W.fitsOut({k:'picker',x,y,w:16,h:16});return [t(${X0 + 60},${Y0 + 4}),t(${PX},${PY}),t(${X0},${Y0 + 20}),t(${X0 + 300},${Y0}),t(${X0 + 28},${Y0 + 20})]`), [false, false, false, false, true]);
  ok('moving: it works from where it stood until it is put down, and a save has it there', await pk(`o.out={potato:3};I.startMove('g9');I.dragItem(${X0 + 28},${Y0 + 20});const good=gm.arrD.ok,near=K.pickerInfo(o).places;V.save();const s=JSON.parse(localStorage.moonfarm_1).objs.find(o=>o.id===9);I.endMove(true);return [good,near,[s.x,s.y],[o.x!==s.x,o.out.potato]]`), [true, 5, [PX, PY], [true, 3]]);
  ok('✕ puts it back', await pk(`const [x,y]=[o.x,o.y];I.startMove('g9');I.dragItem(${X0 + 28},${Y0 + 28});I.endMove(false);return [o.x===x,o.y===y]`), [true, true]);

  // ---- reach ----
  ok('60 units from middle to middle is in reach, 61 is not, for every size', await pk(`const l={x:0,y:0,w:16,h:16},at=(w,h,dx,dy)=>K.pickCovers(l,{x:8+dx-w/2,y:8+dy-h/2,w,h});return [K.PICK_R,[[24,16],[8,24],[8,8]].map(([w,h])=>[at(w,h,60,0),at(w,h,0,-60),at(w,h,-36,48),at(w,h,61,0),at(w,h,0,61),at(w,h,43,43)])]`), [60, Array(3).fill([true, true, true, false, false, false])]);
  await garden({ 0: RIPE('lettuce') }); ok('and in the farm it picks at 60 and not at 61', await pk(`const r=W.item('p0'),at=d=>{Object.assign(q(0),{c:'lettuce',g:1,m:1});o.x=r.x+r.w/2-8+d;o.y=r.y+r.h/2-8;o.prog=0;go(5);return q(0).c;};return [at(61),at(60)]`), ['lettuce', null]);

  // ---- pace, power and what one harvest is ----
  await garden({ 0: RIPE('lettuce'), g3: RIPE('potato') });
  ok('one place every 4 s at 2 kW, and nothing without work', await pk(`const r=[];go(3.9);r.push(full(o.out),kw());go(.15);r.push(full(o.out),kw());go(4);r.push(full(o.out),S.st.harvest,kw());go(.1);r.push(kw(),o.prog);return r`), [{}, 2, { lettuce: 1 }, 2, { lettuce: 1, potato: 1 }, 2, 0, 0, 0]);
  ok('an unripe plant, an empty bed and a withered one are left alone', await pk(`o.out={};Object.assign(q(0),{c:'lettuce',g:.5,m:0,d:0});Object.assign(q('g3'),{x:'lettuce',c:null});go(6);return [kw(),full(o.out),q(0).c,q('g3').x]`), [0, {}, 'lettuce', 'lettuce']);
  await garden({ 0: RIPE('lettuce') }); ok('with too little power it takes longer, for the same 4 s of work and the same energy', await pk(`let t=0,work=0,sum=0;for(;q(0).c&&t<60;t+=.05){S.t=D.DAY+180;gm.cut=false;S.power=S.core=7;M.sim(.05);work+=.05*gm.pace;sum+=.05*(gm.draws.picker||0);}return [t>4.5,Math.abs(work-4)<.1,Math.abs(sum-8/60)<.01]`), [true, true, true]);
  await garden({ 0: RIPE('lettuce') }); ok('in a blackout nothing happens, and the work goes on where it was', await pk(`go(2);const a=o.prog;go(10,{power:0});const s=K.pickerState(o),b=[o.prog===a,q(0).c,gm.lampsOff,s.blackout,s.active,K.pickerText(o)];go(1.9);const c=q(0).c;go(.2);return [b,c,q(0).c,full(o.out)]`), [[true, 'lettuce', true, true, false, 'No power'], 'lettuce', null, { lettuce: 1 }]);
  await garden({ 0: RIPE('lettuce') }); ok('the forecast counts it as 2 kW', await pk(`const off=()=>{S.t=D.DAY+100;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;return M.forecast().off;},a=off();q(0).a=0;const b=off();S.power=S.core=12;const c=M.forecast({t:9999,kw:2}).off;return [a===c,b===null||a<b,gm.wants.picker||0]`), [true, true, 0]);

  // ---- plants that stay, shelves, supports and plant food ----
  await garden({ 0: { ...RIPE('tomato'), s: 1, f: 1, l: 2, d: 0 }, g5: RIPE('potato'), g6: RIPE('strawberry') });
  ok('a plant that bears again stays, with its support and switches, and its plant food is used up', await pk(`go(4.05);const p=q(0);return [p.c,p.n,p.g<.05,p.s,p.f===undefined,p.l,p.d,S.st.harvest]`), ['tomato', 1, true, 1, true, 2, 0, 1]);
  ok('a growing shelf gives both plants at once', await pk(`go(8);return [full(o.out),q('g6').c,q('g6').n,q('g5').c,S.st.harvest]`), [{ tomato: 1, potato: 1, strawberry: 2 }, 'strawberry', 1, null, 4]);

  // ---- a full output ----
  await garden({ g6: RIPE('herbs') }); const FULL8 = n => `o.out={lettuce:64*7,herbs:${n}};`;
  ok('room for one of the two on a shelf: nothing is picked and no power is used', await pk(FULL8(63) + `go(9);const s=K.pickerState(o);return [q('g6').g,o.out.herbs,kw(),s.blocked,s.active,K.pickerText(o)]`), [1, 63, 0, true, false, 'Output is full']);
  ok('with room for both it goes on', await pk(`o.out.herbs=62;go(4.05);return [q('g6').n,o.out.herbs]`), [1, 64]);
  await garden({ 0: RIPE('lettuce'), g3: RIPE('potato') }); ok('a crop that does not fit does not hold up one that does', await pk(`o.out={lettuce:64*7,potato:10};S.st.harvest=0;o.out.lettuce=64*7;go(4.05);const a=[q(0).c,q('g3').c,o.out.potato];o.out={potato:64*8};Object.assign(q('g3'),{c:'potato',g:1});go(5);return [a,q(0).c,q('g3').c,o.out.potato]`), [['lettuce', null, 11], 'lettuce', 'potato', 512]);

  // ---- two hands on one plant ----
  await garden({ 0: RIPE('lettuce'), g3: RIPE('lettuce'), g5: RIPE('lettuce') }, picker(10, X0 + 44, Y0 + 20));
  ok('two pickers never take the same plant, and share the work', await pk(`const b=W.obj('g10');go(.05);const k=kw();go(4);const two=(o.out.lettuce||0)+(b.out.lettuce||0);go(.05);const one=kw();go(8);return [k,two,one,(o.out.lettuce||0)+(b.out.lettuce||0),S.st.harvest,kw()]`), [4, 2, 2, 3, 3, 0]);
  await garden({ 0: RIPE('lettuce'), g3: RIPE('lettuce') }, picker(10, X0 + 44, Y0 + 20)); ok('the one that is half done keeps its plant', await pk(`const b=W.obj('g10');o.prog=1;b.prog=3;go(1.05);const a=[full(b.out),b.prog<.2,Math.round(o.prog)];go(2);return [a,full(o.out)]`), [[{ lettuce: 1 }, true, 2], { lettuce: 1 }]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    await garden({ 0: RIPE('lettuce') }, `S.objs.find(o=>o.id===9).prog=2`); await press('p0', finger); ok(`${who}: harvesting by hand beside a picker gives one crop in all`, await pk(`go(5);return [(S.bag.lettuce||0)+(o.out.lettuce||0),q(0).c,S.st.harvest]`), [1, null, 1]);
    await garden({ 0: RIPE('tomato') }, `delete S.off.wtank;S.pos.wtank=[${X0 + 8},${Y0 + 4}];W.applyPos();W.relayout();S.tankw={wtank:12};Object.assign(M.P,{x:${X0 + 8},y:${Y0 + 48}});S.objs.find(o=>o.id===9).prog=3;S.plots[0].m=.3`);
    await press('p0', finger); ok('a picker that is just ahead: the press does not turn into watering', await pk(`return [full(S.bag),full(o.out),q(0).n,S.tankw.wtank,q(0).m<.4]`), [{}, { tomato: 1 }, 1, 12, true]);
    await ev(`S.power=S.core=20`); await press('p0', finger); ok('and the next press does water', await pk(`return [S.tankw.wtank,q(0).m>.9]`), [11, true]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ 0: RIPE('tomato') }); ok('at the very last moment too: a job that ends just after the picker does nothing', await pk(`delete S.off.wtank;S.pos.wtank=[${X0 + 8},${Y0 + 4}];W.applyPos();W.relayout();S.tankw={wtank:12};q(0).m=.3;const t={k:'plot',i:0};M.addTask(t);M.P.queue=[];const a=M.begin(t);go(4.05);M.finish(t);return [a,M.begin(t),full(S.bag),full(o.out),S.tankw.wtank]`), [.35, 0, {}, { tomato: 1 }, 12]);

  // ---- a press on the bed that a picker has just emptied, while the harvest for it still waits ----
  // only the press itself: the astronaut is busy with something that never ends
  const poke = async finger => { await ev(`gm.paused=false;const r=W.item('p0');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`); const [x, y] = await ev(`const r=W.item('p0');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y); if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(40); await ev(`gm.paused=true`); };
  const jobs = `[M.P.cur,...M.P.queue].filter(Boolean).filter(t=>t.k==='plot').map(t=>[t.i,t.seed])`;
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    for (const again of [false, true]) {
      await garden({ 0: RIPE('lettuce') }, `S.st.plant=0;S.seed='potato';S.cr=20;Object.assign(M.P,{cur:{k:'solar',i:99},need:1e9,act:0});`);
      await poke(finger); ok(`${who}: the press on the ripe plant is a harvest that waits`, await pk(`return ${jobs}`), [[0, null]]);
      await pk(`go(4.05)`);
      if (again) { await poke(finger); ok('the picker was first, and a new press on the empty bed turns the same job into planting', await pk(`return [full(o.out),q(0).c,${jobs},S.cr]`), [{ lettuce: 1 }, null, [[0, 'potato']], 20]); }
      await ev(`gm.paused=false;M.P.cur=null;M.P.need=0`); await done();
      ok(again ? 'it plants the chosen crop, once and for one price' : 'without a new press the old harvest plants nothing and costs nothing', await pk(`return [q(0).c,S.cr,full(S.bag),full(o.out),S.st.plant]`), again ? ['potato', 15, {}, { lettuce: 1 }, 1] : [null, 20, {}, { lettuce: 1 }, 0]);
    }
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ 0: RIPE('lettuce') }); ok('also when the astronaut was already busy with the harvest, and with the seed of the last press', await pk(`S.cr=20;S.st.plant=0;S.seed='potato';const t={k:'plot',i:0};M.addTask(t);M.P.queue=[];M.P.cur=t;const a=M.begin(t);go(4.05);M.addTask({k:'plot',i:0});S.seed='carrot';M.addTask({k:'plot',i:0});M.P.cur=null;const n=M.P.queue.length;M.finish(t);return [a,n,q(0).c,S.cr,full(o.out)]`), [.35, 0, 'carrot', 16, { lettuce: 1 }]);
  await garden({ 0: RIPE('lettuce') }); ok('a drag that goes on over the emptied bed is not a new press', await pk(`S.cr=20;S.seed='potato';gm.swept.clear();I.sweep({k:'plot',i:0});go(4.05);I.sweep({k:'plot',i:0});return [${jobs},S.cr]`), [[[0, null]], 20]);

  // ---- the switch on a growing place ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    for (const [id, i] of [['p0', 0], ['g5', 'g5']]) {
      await garden({ [i]: RIPE('lettuce') }, `S.objs.find(o=>o.id===9).out={lettuce:512};`); await menu(id, finger, finger); await hit(`#ctx [data-sw="auto:${i}"]`); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`);
      ok(`${who}, ${id}: the switch turns automatic picking off`, await pk(`o.out={};go(6);return [q(${JSON.stringify(i)}).a,q(${JSON.stringify(i)}).c,kw(),K.pickerInfo(o).off,U.statsOf('${id}').rows.find(r=>r[0]==='Automatic work')[1]]`), [0, 'lettuce', 0, 1, 'Switched off']); await shot(`switch-${who}-${id}`);
    }
    await ev(`U.hideCtx()`); await menu('g5', finger, finger); await hit('#ctx [data-sw="auto:g5"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`); ok('and on again', await pk(`return [Q.autoOn(q('g5')),'a' in q('g5')]`), [true, false]); await ev(`U.hideCtx()`);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({ 0: { ...RIPE('lettuce'), a: 0 }, g3: { ...RIPE('tomato'), a: 0 }, g5: { ...RIPE('potato'), a: 0 } });
  ok('it stays off after a harvest by hand, clearing, withering and planting', await pk(`const l=[];Q.emptyPlot(q('g5'));l.push(q('g5').a);M.reap(0);l.push(q(0).a);M.reap('g3');l.push(q('g3').a);S.cr=99;M.plantAt(0,'potato');l.push(q(0).a,q(0).c);const p=q(0);p.h=.0001;p.dry=99;p.m=0;p.d=0;for(let n=0;n<40&&p.c;n++)M.tend(0,.05);l.push(p.x,p.a);return l`), [0, 0, 0, 0, 'potato', 'potato', 0]);
  await reload(); ok('and after a reload', await pk(`return [q(0).a,q('g3').a,q('g5').a,q('g6').a??null]`), [0, 0, 0, null]);
  await garden(); ok('without the project and without a picker nobody sees the switch', await ev(`const has=()=>[U.menuHTML('p0').includes('auto:0'),U.statsOf('p0').rows.some(r=>r[0]==='Automatic work')],a=has();S.tech.picker=0;const b=has();S.objs=S.objs.filter(o=>o.k!=='picker');W.relayout();return [a,b,has()]`), [[true, true], [true, true], [false, false]]);

  // ---- taking the crops out ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await garden({ 0: RIPE('lettuce') }, `S.objs.find(o=>o.id===9).out={potato:5,herbs:3};S.bag={iron:1}`); await press('g9', finger); await ev(`run(.3)`); await shot(`window-${who}`);
    ok(`${who}: a press opens its window`, [await ev(`return [document.querySelector('#machine').classList.contains('on'),document.querySelector('#mtitle').textContent]`), (await text('#mstat')).startsWith('Picking lettuce 2 kW'), /1 ripe/.test(await text('#mout'))], [[true, 'Automatic picker #9'], true, true]);
    if (finger) { await hit('#machine [data-box="xmo9"] .it[aria-label^="Potato"], #machine [data-cell="xmo9,0,0"]'); await ev(`U.hud()`); }
    else { await click('#machine [data-cell="xmo9,0,0"]', { modifiers: 8 }); ok('Shift-click sends a stack to the backpack', await pk(`return Object.values(full(S.bag)).reduce((a,b)=>a+b)>1`)); await click('#machine [data-cell="bag,0,0"]', { modifiers: 8 }); ok('nothing goes in', await pk(`return !!o.out.iron`), false); }
    await ev(`gm.hand=null;U.hud()`); await hit('[data-x="xoutbag"]'); ok('Take all empties it, and nothing gets lost', await pk(`const l=S.bag;return [l.potato,l.herbs,full(o.out),l.iron]`), [5, 3, {}, 1]);
    await ev(`Object.assign(M.P,{x:${X0 + 8},y:${Y0 + 8}});run(.2)`); ok('walking away closes it', await ev(`return document.querySelector('#machine').classList.contains('on')`), false);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({}, `S.objs.find(o=>o.id===9).out={potato:20};S.bag={iron:8*3}`); ok('with little room only what fits comes along', await pk(`gm.xmId=9;U.panel('machine');U.doX('xoutbag',1);const r=[S.bag.potato,o.out.potato];U.panel(null);return r`), [8, 12]);
  // a line of an output hatch, a belt and an input hatch, west of the picker, into a chest
  const LX = Math.floor((PX - 24) / 8) + 2, LY = Math.floor((PY - 80) / 8) + 1;
  const line = `const k=W.tileKey(${PX - 4},${PY + 8}),[kx,ky]=k.split(',').map(Number),at=n=>(kx-n)+','+ky;S.belts[k]=2;S.hat[k]={t:'hout',c:0};S.belts[at(1)]=2;S.belts[at(2)]=2;S.hat[at(2)]={t:'hin',c:0};const cr=W.tileRect(at(3));S.objs.push({id:11,k:'chest',x:cr.x-8,y:cr.y-1,w:16,h:10,items:{}});W.relayout();`;
  await garden({ 0: RIPE('lettuce'), g6: RIPE('herbs'), g5: RIPE('potato') }, line); ok('an output hatch and a belt take the crops away', await pk(`go(30);return [full(W.obj('g11').items),full(o.out),Object.keys(S.bits).length]`), [{ lettuce: 1, herbs: 2, potato: 1 }, {}, 0]);
  ok('an input hatch has no use there', await pk(`const k=W.tileKey(${PX - 4},${PY + 8});return [B.portAt(W.tileKey(${PX + 4},${PY + 8})).room('potato'),B.pieceDirs('hin',k).includes(0),B.pieceDirs('hout',k).includes(2)]`), [0, false, true]);

  // ---- saving ----
  await garden({ 0: RIPE('lettuce') }); await pk(`o.out={herbs:7,tomato:65};o.prog=2.5;gm.S.t=60`); await reload();
  ok('a reload keeps its crops, its work and the project, in a v7 save', await pk(`return [S.v,full(o.out),o.prog>=2.5&&o.prog<4,S.tech.picker,q(0).c,K.pickerInfo(o).ripe]`), [7, { herbs: 7, tomato: 65 }, true, 1, 'lettuce', 1]);
  const clean = o => ev(`const f=V.fresh();f.objs=[{id:9,k:'picker',x:0,y:0,...${o}}];const g=V.merge(JSON.parse(JSON.stringify(f))).objs[0];return [g.w,g.h,g.out,g.outList,g.prog]`);
  ok('damaged fields are repaired', [await clean(`{w:99,h:null,out:{lettuce:-3,potato:2.7,iron:5,herbs:'x',constructor:4,tomato:1e9},outList:[null,5,{k:'iron',n:1,x:0,y:0},{k:'potato',n:2,x:1,y:0}],prog:'z'}`), await clean(`{out:[1,2],outList:'no',prog:99}`), await clean('{out:null,prog:-4}'), await clean('{}')],
    [[16, 16, { potato: 2, tomato: 448 }, [{ k: 'potato', n: 2, x: 1, y: 0 }], 0], [16, 16, {}, [], 4], [16, 16, {}, [], 0], [16, 16, {}, [], 0]]);
  ok('so is a damaged switch, on beds and planters', await ev(`const f=V.fresh();f.plots[0].a=0;f.plots[1].a=1;f.plots[2].a='x';f.objs=[0,null,{}].map((a,i)=>({id:i+1,k:'pot',x:0,y:0,plot:{c:null,g:0,m:0,a}}));const g=V.merge(JSON.parse(JSON.stringify(f)));return [...g.plots.slice(0,3),...g.objs.map(o=>o.plot)].map(p=>'a' in p?p.a:'on')`), [0, 'on', 'on', 0, 'on', 'on']);
  ok('a farm from before loads unchanged', await ev(`const f=V.fresh();f.tech={beds:1};f.nid=4;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}}];const t=JSON.stringify(f),a=JSON.parse(t),g=V.merge(JSON.parse(t));return Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k]))`), []);

  // ---- being away ----
  // Plants that bear again, always watered, by day; two pickers and a chest behind one of them. Everything that is harvested has to be somewhere
  const big = () => garden({}, `for(const o of S.objs.filter(o=>o.plot))S.objs.splice(S.objs.indexOf(o),1);S.off.p0=1;S.tech={beds:1,potato:1,hatch:1,picker:1};${picker(10, X0 + 44, Y0 + 20)}${line.replace("k:'chest'", "k:'silo'").replace('w:16,h:10', 'w:22,h:14')}
    for(let i=0;i<20;i++)S.objs.push({id:100+i,k:i%4?'pot':'gshelf',x:${X0 + 60}+i%5*8,y:${Y0 + 4}+(i/5|0)*8,w:8,h:8,plot:{c:i%2?'herbs':'strawberry',g:0,m:1}});S.nid=200;W.relayout();for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true});S.objs.push({id:300,k:'rtg',big:1,x:${X0 + 60},y:${Y0 + 44},w:24,h:16,e:0,dust:0});S.wires=[['base','g300']];W.relayout();S.t=60;S.st.harvest=0;`);
  const COUNT = `const n=()=>{const all={};for(const l of [...S.objs.map(o=>o.out),...S.objs.map(o=>o.items)])for(const k in l||{})all[k]=(all[k]||0)+l[k];for(const k in S.bits)all[S.bits[k].k]=(all[S.bits[k].k]||0)+1;return Object.values(all).reduce((a,b)=>a+b,0);};`;
  await big(); const away = await pk(COUNT + `const t=performance.now();M.catchUp(28800);return {ms:performance.now()-t,got:S.st.harvest,kept:n(),bad:S.objs.some(o=>o.out&&B.roomFor(o.out,8,'lettuce')<0)}`);
  console.log(`     8 hours away: ${Math.round(away.ms)} ms, ${away.got} harvested`);
  ok('8 hours away: every crop that was harvested is somewhere', [away.kept, away.bad], [away.got, false]); ok('it was busy', away.got > 1000); ok('and it is worked out in under 5 seconds', away.ms < 5000);
  await big(); const live = await pk(COUNT + `for(let i=0;i<288000;i++){S.bar=S.air=1;M.sim(.1);}return {got:S.st.harvest,kept:n()}`);
  console.log(`     the same 8 hours at home: ${live.got} harvested`); ok('8 hours at home give as much, within 2%', [live.kept === live.got, Math.abs(live.got / away.got - 1) < .02], [true, true]);
  await garden({ 0: RIPE('lettuce'), g6: RIPE('herbs') }); ok('away without power it waits, and without room it leaves the plants', await pk(`S.power=S.core=0;S.objs=S.objs.filter(o=>o.k!=='rtg');S.t=60;M.catchUp(60);const a=[q(0).c,full(o.out)];S.power=S.core=20;gm.cut=false;S.bar=S.air=1;o.out={potato:512};M.catchUp(60);return [a,q(0).c,q('g6').g,o.out.potato]`), [['lettuce', {}], 'lettuce', 1, 512]);
  ok('it is no processor for data links and Keep in stock, and its crops count as things you have', await pk(`const L=await import('/js/mach-link.js'),X=await import('/js/machines.js');o.out={potato:5};S.bag={};return [L.canLink('g9'),X.isXMach(o),X.procs().includes('picker'),D.made('potato')]`), [false, false, false, 5]);

  // ---- picture and words ----
  // the game itself runs on between two evaluations, so it is paused and the work starts at 0 again
  await garden({ 0: RIPE('lettuce') }); await ev(`gm.paused=true`); ok('the picture is told what it does', await pk(`const s=()=>{const {active,blocked,blackout,progress}=K.pickerState(o);return [active,blocked,blackout,Math.round(progress*100)];},l=[];o.prog=0;go(2);l.push(s());go(1,{power:0});l.push(s());o.out={potato:512};go(1);l.push(s());o.out={};q(0).a=0;go(1);l.push(s());return l`), [[true, false, false, 50], [false, false, true, 50], [false, true, false, 50], [false, false, false, 0]]);
  ok('the claw follows powered work and holds its position through a stop', await pk(`
    const {paintPicker}=await import('/js/farm-automation-art.js');
    const arm=state=>{const calls=[];paintPicker(o,(x,y,w,h,c)=>{if(y===o.y)calls.push(x)},state);return calls[0]};
    const half={active:true,progress:.5};
    return [arm(half)!==arm({active:true,progress:.1}),...[{clock:3},{blackout:true},{blocked:true}].map(s=>arm({...half,...s})===arm(half))]`), [true,true,true,true]);
  ok('its ghost marks the places in reach', await pk(`return (await import('/js/render.js')).pickerPreview(o,true).length`), 4);
  await ev(`gm.paused=false`);
  await garden({ 0: RIPE('lettuce') });
  ok('only live harvests send particles to the claw', await pk(`gm.parts=[];M.catchUp(5);const away=[o.out.lettuce,gm.parts.length];Object.assign(q(0),{c:'lettuce',g:1,m:1});go(4);return [...away,o.out.lettuce,gm.parts.filter(p=>p.c==='#ffe08a').length]`), [1,0,2,1]);
  for (const phone of [false, true]) {
    await screen(phone ? 390 : 1440, phone ? 844 : 900, phone); await zoom(1);
    await garden({ 0: RIPE('lettuce') });
    for (const [name, step] of [['active','go(2)'],['blackout','go(1,{power:0})'],['blocked','o.out={potato:512};go(1)'],['harvest','o.out={};go(2)']]) {
      await pk(`${step};gm.panned=true;gm.camX=o.x+8-gm.VW/2;gm.camY=o.y+8-gm.VH/2;(await import('/js/render.js')).draw()`);
      await shot(name+'-'+(phone?'phone':'desktop'));
    }
  }
  await garden({ 0: RIPE('lettuce') }); await ev(`S.power=S.core=20;M.sim(.05);U.panel('power')`); ok('the power window names it', /Automatic pickers.*2$|Automatic pickers picking, 2 kW each 2 /.test(await text('#pinfo'))); await ev(`U.panel(null)`);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({ 0: RIPE('lettuce'), g5: { ...RIPE('potato'), a: 0 } }, `S.les.picker=2`); await menu('g9', finger); await shot(`menu-${who}`);
    ok(`${who}: its menu says what it does and what it reaches`, await ev(`const r=Object.fromEntries(U.statsOf('g9').rows),b=document.querySelector('#ctx').getBoundingClientRect();return [r.Status,r['Plants in reach'],r['Switched off'],r.Uses.replace(/<[^>]*>/g,''),b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight]`), ['Picking lettuce', 2, '1 place', '2 kW', true]);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='automatic picker';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:rec:picker"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok('Field Guide: the recipe tells reach, pace and power', [t.includes('within 60 steps'), t.includes('4 min'), t.includes('2 kW'), t.includes('8 slots'), /undefined|NaN|[{}|]/.test(t), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:picker"]')`)], [true, true, true, true, false, true]);
    await hit('#helppage [data-x="fg:go:les:picker"]'); const l = await text('#helppage'); ok('its lesson has words for this device and counts as read', [l.includes(finger ? 'Tap it to take' : 'Click it to take'), l.includes(finger ? 'Press and hold a bed' : 'Right-click a bed'), await ev(`return S.les.picker`)], [true, true, 1]);
    await ev(`const F=await import('/js/field-guide.js');const q=document.querySelector('#helpq');q.value='';q.dispatchEvent(new Event('input'));U.doX('fg:go:how:Automatic picking',1);U.hud()`); const h = await text('#helppage'); ok('and there is a page about how it works', [h.includes('Keep a plant for yourself'), h.includes('60 steps'), /undefined|NaN|[{}|]/.test(h)], [true, true, false]); await ev(`U.panel(null)`);
  }

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
