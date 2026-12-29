// The Automatic sower, in headless Chromium: project, recipe, placing, reach, pace, price, another crop, soil, races with the player and other sowers, hatches, a whole round with a picker and a splitter, saving, being away and words, by mouse and finger.
// node tests/sower.mjs [screenshot folder]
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
const machine = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const sower = (id, x, y, pick, inv = {}, left = {}) => machine('sower', id, x, y, `${pick ? `,pick:'${pick}'` : ''},inv:${JSON.stringify(inv)},left:${JSON.stringify(left)}`);
const PX = X0 + 64, PY = Y0 + 20;
const LIB = `const Q=await import('/js/plots.js'),K=await import('/js/picker.js'),Z=await import('/js/sower.js'),B=await import('/js/belts.js'),o=W.obj('g9'),q=i=>Q.spot(i).p,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  what=()=>[0,'g3','g5','g6'].map(i=>q(i).c),go=(s,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(s/h);i++){S.t=o.t??60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);}},kw=()=>Math.round((gm.wants.sower||0)*6000)/100;`;
const sw = code => ev(LIB + code);
// a garden bed (0), a slim planter (g3), a deep bed (g5) and a growing shelf (g6), all empty, around one sower (9). No water, so nothing grows by itself
// It stands still until a press or a menu starts the game again: otherwise the frames between here and a measurement already count as work
const garden = (pick = 'lettuce', inv = {}, { crop = {}, left = {}, more = '' } = {}) => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 2}];W.applyPos();for(const k of D.KEYS)S.up[k]=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1};S.les={};S.st.plant=0;S.st.harvest=0;S.worn.pack=0;delete S.sowLeft;
  ${plant(3, 'slim', X0 + 28, Y0 + 40, 0)}${plant(5, 'deepbed', X0 + 84, Y0 + 28, 0)}${plant(6, 'gshelf', X0 + 56, Y0 + 44, 0)}${sower(9, PX, PY, pick, inv, left)}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 28}});for(const [i,c] of Object.entries(${JSON.stringify(crop)}))Object.assign((await import('/js/plots.js')).spot(/^g/.test(i)?i:+i).p,c);${more};gm.paused=true;`);
const OFF = (...l) => Object.fromEntries(l.map(i => [i, { a: 0 }]));
const TANK = `delete S.off.wtank;S.pos.wtank=[${X0 + 8},${Y0 + 4}];W.applyPos();W.relayout();S.tankw={wtank:12};`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the project and the recipe ----
  ok('the project: Farming, Tier 2, after Automatic picker, 5 field and 5 tech packs', await ev(`const t=D.TECH.sower;return [t[0],t[1],t[3],D.costOf('sower'),t[5]]`), ['Farming', 2, ['picker'], { sci1: 5, sci2: 5 }, 'Automatic sower']);
  ok('it is optional: only the Farm rover, optional too, comes after it, and no recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('sower')),Object.keys(D.GATE).filter(k=>D.gatesOf(k).includes('sower')),D.RECIPES.filter(r=>r[3].some(c=>c.sower)).length,G.MI.some(m=>/sower/i.test(JSON.stringify(m)+m.map(String).join()))]`), [['farmcart'], [], 0, false]);
  ok('every item table knows it, it takes no cable and it is kept when you pass out', await ev(`return [D.PART.sower,D.ITEMN.sower,D.TAG.sower,!!D.SPR.sower,!!D.INFO.sower,D.SIZE.sower,D.maxN('sower','bag'),D.canPlace('sower'),D.canStore('sower'),D.keeps('sower'),W.plugs({k:'sower'})]`), ['Automatic sower', 'Automatic sower', 'Sower', true, true, [16, 16], 1, true, true, true, false]);
  await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1};S.up.printer=1;delete S.off.print;W.applyPos();W.relayout();S.mat={ironbar:5,copperbar:3,wafer:3}`);
  ok('it prints for exactly 5 iron plates, 3 copper ingots and 3 wafers', await ev(`gm.st='base';M.craft('sower');for(let i=0;i<200;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.sower,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing, moving, picking up ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await farm(ROOMS, WALL, `S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1};S.bag={sower:1};S.les={};S.sowLeft={lettuce:2,potato:1};U.panel('build')`); await hit('#build [data-place="sower"]');
    ok(`${who}: Build finds a free place`, await ev(`return [gm.NEW?.k,gm.arrD?.ok]`), ['sower', true]); await zoom(1); await sleep(80); await shot(`place-${who}`); await zoom(finger ? 1.6 : 2);
    await hit('[data-mv="0"]'); ok('✕ keeps it in the backpack, and what was left of crops waits', await ev(`return [S.objs.length,S.bag.sower,S.sowLeft]`), [0, 1, { lettuce: 2, potato: 1 }]);
    await ev(`I.startPlace('sower')`); await hit('[data-mv="1"]'); await done(); ok('✓ sets it up with what was left, and its lesson comes', await ev(`return [S.objs.map(o=>[o.k,o.w,o.h,o.left,o.pick||'']),S.bag.sower,S.sowLeft||0,!!S.les.sower]`), [[['sower', 16, 16, { lettuce: 2, potato: 1 }, '']], 0, 0, true]);
    const id = await ev(`return 'g'+S.objs[0].id`); await ev(`S.objs[0].inv={lettuce:2};S.objs[0].pick='lettuce'`); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('with crops in it, it stays', [await ev(`return [S.objs.length,S.bag.sower]`), (await floats()).at(-1)].flat(), [1, 0, 'Take the crops out first']);
    await ev(`S.objs[0].inv={}`); await sleep(PAUSE); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('without them it comes back, and the farm keeps what was left', await ev(`return [S.objs.length,S.bag.sower,S.sowLeft]`), [0, 1, { lettuce: 2, potato: 1 }]); await sleep(PAUSE);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', { lettuce: 3 }); ok('moving: it works from where it stood until it is put down', await sw(`I.startMove('g9');I.dragItem(${X0 + 28},${Y0 + 20});const good=gm.arrD.ok,near=Z.sowerInfo(o).places;I.endMove(true);return [good,near,o.inv.lettuce,o.pick]`), [true, 5, 3, 'lettuce']);
  await garden('lettuce', { lettuce: 3 }, { left: { lettuce: 1 } }); await ev(`S.bag={iron:8,ice:8,copper:8,silicon:8};S.objs.find(o=>o.id===9).inv={}`); ok('a full backpack: it stays, and nothing changes hands', await sw(`U.use('g9','take');return [!!W.obj('g9'),o.left,S.sowLeft||0]`), [true, { lettuce: 1 }, 0]);
  await garden('lettuce', {}, { left: { lettuce: 2 }, more: sower(10, X0 + 44, Y0 + 20, 'lettuce', {}, { lettuce: 2, herbs: 1 }) }); ok('what is left of two of them adds up, and one new sower gets it once', await sw(`S.worn.pack=1;U.use('g9','take');U.use('g10','take');const a={...S.sowLeft};const put=(x,y)=>{M.finish({k:'build',kind:'sower',x,y,w:16,h:16});return S.objs.at(-1).left;};const b=put(${PX},${PY}),c=put(${X0 + 44},${Y0 + 20});return [a,b,c,S.sowLeft||0]`), [{ lettuce: 4, herbs: 1 }, { lettuce: 4, herbs: 1 }, {}, 0]);

  // ---- reach, pace and power ----
  ok('60 units from middle to middle is in reach, 61 is not, for every size', await sw(`const l={x:0,y:0,w:16,h:16},at=(w,h,dx,dy)=>Z.sowCovers(l,{x:8+dx-w/2,y:8+dy-h/2,w,h});return [Z.SOW_R,[[24,16],[8,24],[8,8]].map(([w,h])=>[at(w,h,60,0),at(w,h,0,-60),at(w,h,-36,48),at(w,h,61,0),at(w,h,0,61),at(w,h,43,43)])]`), [60, Array(3).fill([true, true, true, false, false, false])]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6') }); ok('and in the farm it plants at 60 and not at 61', await sw(`const r=W.item('p0'),at=d=>{Q.emptyPlot(q(0));o.x=r.x+r.w/2-8+d;o.y=r.y+r.h/2-8;o.prog=0;go(5);return q(0).c;};return [at(61),at(60)]`), [null, 'lettuce']);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g5', 'g6') });
  ok('one place every 4 s at 2 kW, and nothing without work', await sw(`const r=[];go(3.9);r.push(what().filter(Boolean).length,o.inv.lettuce,kw());go(.15);r.push(what().filter(Boolean).length,kw());go(4);r.push(what().filter(Boolean).length,S.st.plant);go(.1);r.push(kw(),o.prog);return r`), [0, 9, 2, 1, 2, 2, 2, 0, 0]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6') }); ok('with too little power it takes longer, for the same work and energy', await sw(`let t=0,work=0,sum=0;for(;!q(0).c&&t<60;t+=.05){S.t=D.DAY+180;gm.cut=false;S.power=S.core=4;M.sim(.05);work+=.05*gm.pace;sum+=.05*(gm.draws.sower||0);}return [t>4.5,Math.abs(work-4)<.1,Math.abs(sum-8/60)<.01]`), [true, true, true]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6') }); ok('in a blackout nothing is paid or planted, and the work goes on where it was', await sw(`go(2);const a=o.prog;go(10,{power:0});const s=Z.sowerState(o),b=[o.prog===a,q(0).c,o.inv.lettuce,s.blackout,s.active,Z.sowerText(o)];go(1.9);const c=q(0).c;go(.2);return [b,c,q(0).c,o.inv.lettuce??0,o.left]`), [[true, null, 9, true, false, 'No power'], null, 'lettuce', 8, { lettuce: 2 }]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6') }); ok('the forecast counts it as 2 kW', await sw(`const off=()=>{S.t=D.DAY+100;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;return M.forecast().off;},a=off();q(0).a=0;const b=off();S.power=S.core=12;const c=M.forecast({t:9999,kw:2}).off;return [a===c,b===null||a<b,gm.wants.sower||0]`), [true, true, 0]);

  // ---- what it costs ----
  await garden('potato', { potato: 2 }, { crop: OFF('g3', 'g6') });
  ok('one crop pays for three plants, and it never touches your credits', await sw(`S.cr=7;const l=[];for(let i=0;i<7;i++){go(4.1);l.push([q(0).c,(o.inv.potato||0),(o.left.potato||0)]);Q.emptyPlot(q(0));Object.assign(q('g5'),{a:0});}return [l,S.cr,S.st.plant]`), [[['potato', 1, 2], ['potato', 1, 1], ['potato', 1, 0], ['potato', 0, 2], ['potato', 0, 1], ['potato', 0, 0], [null, 0, 0]], 7, 6]);
  await garden('lettuce', { lettuce: 1 }, { crop: OFF('g3', 'g5', 'g6') }); ok('not even with no credits at all', await sw(`S.cr=0;go(4.1);return [q(0).c,S.cr]`), ['lettuce', 0]);
  await garden('herbs', { herbs: 2 }, { crop: OFF('g3', 'g5', 0) }); ok('a growing shelf takes two at once: 6 plants are 3 shelves', await sw(`const l=[];for(let i=0;i<4;i++){go(4.1);l.push([q('g6').c,o.inv.herbs||0,o.left.herbs||0]);Q.emptyPlot(q('g6'));}return [l,S.st.plant]`), [[['herbs', 1, 1], ['herbs', 0, 2], ['herbs', 0, 0], [null, 0, 0]], 6]);
  await garden('herbs', {}, { crop: OFF('g3', 'g5', 0), left: { herbs: 1 } }); ok('with enough for one plant a shelf stays empty, without power', await sw(`go(9);const s=Z.sowerState(o);return [q('g6').c,o.left.herbs,kw(),s.blocked,s.active,Z.sowerText(o)]`), [null, 1, 0, true, false, 'Waiting for more herbs']);
  ok('and a bed beside it still gets that one', await sw(`delete q(0).a;go(4.1);return [q('g6').c,q(0).c,full(o.left)]`), [null, 'herbs', {}]);

  // ---- another crop, and nothing lost ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await garden(null, {}, { more: `S.bag={lettuce:7,potato:3,iron:2};` }); await press('g9', finger); await ev(`run(.3)`); await shot(`window-${who}`);
    ok(`${who}: a press opens its window, and it wants a crop first`, [await ev(`return [document.querySelector('#machine').classList.contains('on'),document.querySelector('#mtitle').textContent]`), (await text('#mstat')).startsWith('Choose a crop first'), await sw(`go(6);return [what().every(c=>!c),kw()]`)], [[true, 'Automatic sower #9'], true, [true, 0]]);
    await hit('#machine [data-x="xpick:lettuce"]'); await hit('#machine [data-x="xfeed"]'); ok('choosing a crop and Add all bring only that crop', await sw(`return [o.pick,full(o.inv),full(S.bag)]`), ['lettuce', { lettuce: 7 }, { potato: 3, iron: 2 }]);
    await sw(`go(4.05)`); await hit('#machine [data-x="xpick:potato"]'); ok('another crop gives the slot back and keeps what was left', await sw(`return [o.pick,full(o.inv),full(S.bag),o.left,o.prog]`), ['potato', {}, { lettuce: 6, potato: 3, iron: 2 }, { lettuce: 2 }, 0]);
    await hit('#machine [data-x="xfeed"]'); await sw(`go(4.05)`); await hit('#machine [data-x="xpick:lettuce"]'); await sw(`go(4.05)`); ok('and back again it goes on with that, without opening a new one', await sw(`return [full(S.bag),o.left,what().filter(c=>c==='lettuce').length,what().filter(c=>c==='potato').length]`), [{ lettuce: 6, potato: 2, iron: 2 }, { lettuce: 1, potato: 2 }, 2, 1]);
    await ev(`U.hud()`); ok('the window says so', /Left of opened crops, in plants: 1 lettuce, 2 potato/.test(await text('#mout'))); await shot(`left-${who}`);
    await hit('#machine [data-x="xfeed"]'); await hit('#machine [data-x="xinbag"]'); ok('Take all empties the slot', await sw(`return [full(o.inv),full(S.bag)]`), [{}, { lettuce: 6, potato: 2, iron: 2 }]);
    if (!finger) { await ev(`U.hud()`); await click('#machine [data-box="bag"] .it[aria-label^="Lettuce"]', { modifiers: 8 }); const a = await sw(`return full(o.inv)`); await click('#machine [data-cell="xmi9,0,0"]', { modifiers: 8 }); ok('Shift-click goes both ways', [a, await sw(`return [full(o.inv),S.bag.lettuce]`)], [{ lettuce: 6 }, [{}, 6]]); await click('#machine [data-box="bag"] .it[aria-label^="Potato"]', { modifiers: 8 }); ok('and refuses another crop', await sw(`return [full(o.inv),S.bag.potato]`), [{}, 2]); }
    else { await tap('#machine [data-box="bag"] .it[aria-label^="Lettuce"]'); await tap('#machine [data-cell="xmi9,0,0"]'); ok('tapping a crop and then the slot puts it in', await sw(`return [full(o.inv),S.bag.lettuce||0]`), [{ lettuce: 6 }, 0]); }
    await ev(`gm.hand=null;Object.assign(M.P,{x:${X0 + 8},y:${Y0 + 8}});run(.2)`); ok('walking away closes it', await ev(`return document.querySelector('#machine').classList.contains('on')`), false);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', { lettuce: 20 }, { left: { lettuce: 1 }, more: `S.bag={iron:8,ice:8,copper:8,silicon:8};` }); ok('without room in the backpack the choice stays', await sw(`gm.xmId=9;U.panel('machine');U.doX('xpick:potato',1);const a=[o.pick,o.inv.lettuce,o.left.lettuce];U.panel(null);return a`), ['lettuce', 20, 1]);
  await garden('lettuce', { lettuce: 5 }); ok('a crop in your hand is not used twice', await sw(`gm.xmId=9;U.panel('machine');U.clickCell('xmi9',0,0,false);go(16.2);U.hud();const n=(gm.hand?.n||0);U.clickCell('bag',0,0,false);U.panel(null);return [S.bag.lettuce,full(o.inv),full(o.left),S.st.plant,n]`), [3, {}, { lettuce: 1 }, 5, 3]);
  await garden(null, {}); ok('it offers the crops you own and no others', await sw(`S.up.grapes=0;S.up.carrot=0;gm.xmId=9;U.panel('machine');const l=[...document.querySelectorAll('#mstat [data-x^="xpick:"]')].map(b=>b.dataset.x.slice(6));U.panel(null);return l`), ['', 'lettuce', 'potato', 'strawberry', 'herbs', 'tomato', 'wheat', 'apple']);

  // ---- soil, supports, withered plants and the switch ----
  await garden('potato', { potato: 9 }); ok('potatoes: not on a shelf', await sw(`go(20);return [what(),kw(),Z.sowerText(o)]`), [['potato', 'potato', 'potato', null], 0, 'Potato needs deeper soil than a growing shelf']);
  await garden('grapes', { grapes: 9 }, { crop: { g3: { s: 1 } } }); ok('grapes: only on a plant support, which stays', await sw(`go(20);const a=[what(),q('g3').s,kw(),Z.sowerText(o)];q(0).s=1;go(4.1);return [a,q(0).c,o.inv.grapes,o.left.grapes]`), [[[null, 'grapes', null, null], 1, 0, 'Grapes need a plant support first'], 'grapes', 8, 1]);
  await garden('lettuce', { lettuce: 9 }, { crop: { 0: { x: 'potato' }, g3: { c: 'tomato', g: .3, m: .5 }, g5: { c: 'lettuce', g: 1, m: 1 }, g6: { a: 0, l: 2, d: 0 } } }); ok('withered, growing and ripe plants and places that are switched off are left alone', await sw(`go(12);const a=[q(0).x,q(0).c,q('g3').c,q('g3').g>0,q('g5').c,q('g6').c,o.inv.lettuce,kw()];delete q('g6').a;go(4.1);return [a,q('g6').c,q('g6').l,q('g6').d]`), [['potato', null, 'tomato', true, 'lettuce', null, 9, 0], 'lettuce', 2, 0]);
  await garden('carrot', { carrot: 9 }); ok('a crop you do not own is never planted', await sw(`S.up.carrot=0;go(6);return [what().some(Boolean),o.inv.carrot]`), [false, 9]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6'), more: TANK + 'S.up.drip=0;' }); ok('it uses no water, and a new plant is as dry as one you plant yourself', await sw(`go(4.05);const a=[q(0).c,q(0).m,q(0).g,S.tankw.wtank];S.up.drip=1;delete S.off.drip;go(.1);return [a,q(0).m>.9,S.tankw.wtank]`), [['lettuce', 0, 0, 12], true, 11]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await garden('lettuce', {}, {}); await menu('g5', finger, finger); ok(`${who}: the menu of an empty bed`, await ev(`return U.statsOf('g5').rows.find(r=>r[0]==='Automatic work')[1]`), 'Planted when empty'); await hit('#ctx [data-sw="auto:g5"]'); await ev(`run(8,()=>!M.P.cur&&!M.P.queue.length)`);
    ok('its switch keeps the sower away', await sw(`S.objs.find(o=>o.id===9).inv={lettuce:9};go(14);return [q('g5').a,what(),Z.sowerInfo(o).off,U.statsOf('g5').rows.find(r=>r[0]==='Automatic work')[1]]`), [0, ['lettuce', 'lettuce', null, 'lettuce'], 1, 'Switched off']); await ev(`U.hideCtx()`); await shot(`switch-${who}`);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', {}, { more: machine('picker', 10, X0 + 44, Y0 + 20) }); ok('with a picker too the menu says both, and the words stay the same with only one of the projects', await sw(`const a=U.statsOf('p0').rows.find(r=>r[0]==='Automatic work')[1];S.tech={beds:1};const b=Q.knowsAuto();S.objs=S.objs.filter(o=>!Q.isFarmer(o));const c=Q.knowsAuto();return [a,b,c]`), ['Picked when ripe, Planted when empty', true, false]);

  // ---- the player goes first ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6'), more: `S.objs.find(o=>o.id===9).prog=3.8;S.seed='potato';S.cr=50;Object.assign(M.P,{x:${X0 + 8},y:${Y0 + 48}});` }); await press('p0', finger);
    ok(`${who}: a bed you press is yours, with your seed and your credits`, await sw(`go(6);return [q(0).c,S.cr,o.inv.lettuce]`), ['potato', 45, 9]);
    await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6'), more: `S.seed='potato';S.cr=50;` }); await sw(`go(4.05)`); await press('p0', finger); ok('just after the sower was there a press plants and pays nothing', await sw(`return [q(0).c,S.cr,S.st.plant]`), ['lettuce', 50, 1]);
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', { lettuce: 9 }); ok('waiting jobs keep it away one by one: planting, and picking up an empty planter', await sw(`M.P.queue=[{k:'plot',i:0,seed:'potato'},{k:'plot',i:'g5',seed:'potato'},{k:'use',id:'g3',cmd:'take',i:'g3take'}];go(12);const a=what();M.P.queue=[];go(12.1);return [a,what()]`), [[null, null, null, 'lettuce'], ['lettuce', 'lettuce', 'lettuce', 'lettuce']]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6') }); ok('a job that ends at the very last moment does not plant over it', await sw(`const t={k:'plot',i:0,seed:'potato'};go(4.05);const c=S.cr;const a=M.begin(t);M.finish(t);return [a,q(0).c,S.cr===c]`), [0, 'lettuce', true]);

  // ---- several machines ----
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g6'), more: sower(10, X0 + 44, Y0 + 20, 'potato', { potato: 9 }) });
  ok('two sowers never plant the same place, and each pays for its own', await sw(`const b=W.obj('g10');go(.05);const k=kw();go(12);const n=c=>what().filter(x=>x===c).length;return [k,n('lettuce')+n('potato'),(9-o.inv.lettuce)*3-(o.left.lettuce||0)===n('lettuce'),(9-b.inv.potato)*3-(b.left.potato||0)===n('potato'),S.st.plant]`), [4, 3, true, true, 3]);
  await garden('lettuce', { lettuce: 9 }, { crop: OFF('g3', 'g5', 'g6'), more: sower(10, X0 + 44, Y0 + 20, 'potato', { potato: 9 }) }); ok('the one that has worked longest keeps the place, and the other one loses nothing', await sw(`const b=W.obj('g10');o.prog=1;b.prog=3;go(1.05);return [q(0).c,o.inv.lettuce,o.prog,b.inv.potato,b.left]`), ['potato', 9, 0, 8, { potato: 2 }]);

  // ---- hatches and belts ----
  const LX = PX - 4, LY = PY + 8;
  // an output hatch out of a chest, a belt and an input hatch into the sower, coming from the west
  const feed = items => `{const k=W.tileKey(${LX},${LY}),[kx,ky]=k.split(',').map(Number),at=n=>(kx-n)+','+ky;S.belts[k]=0;S.hat[k]={t:'hin',c:0};S.belts[at(1)]=0;S.belts[at(2)]=0;S.hat[at(2)]={t:'hout',c:0};const cr=W.tileRect(at(3));S.objs.push({id:11,k:'chest',x:cr.x-8,y:cr.y-1,w:16,h:10,items:${JSON.stringify(items)}});W.relayout();}`;
  await garden('lettuce', {}, { more: feed({ lettuce: 80 }) }); ok('an input hatch feeds it, up to 64 in the slot, and then the line waits', await sw(`for(const i of [0,'g3','g5','g6'])q(i).a=0;go(200);return [o.inv,Object.keys(S.bits).length,W.obj('g11').items]`), [{ lettuce: 64 }, 3, { lettuce: 13 }]);
  await garden('lettuce', {}, { more: feed({ potato: 5 }) }); ok('another crop stays on the belt', await sw(`go(10);const k=W.tileKey(${LX},${LY});return [full(o.inv),S.bits[k]?.k,B.pieceState(k)]`), [{}, 'potato', 'Automatic sower has no room for this']);
  await garden(null, {}, { more: feed({ lettuce: 5 }) }); ok('and without a choice everything does', await sw(`go(10);const k=W.tileKey(${LX},${LY});return [full(o.inv),B.pieceState(k)]`), [{}, 'Automatic sower: choose a crop first']);
  await garden('lettuce', { lettuce: 3 }); ok('an output hatch has no use there', await sw(`const k=W.tileKey(${LX},${LY});return [B.pieceDirs('hin',k).includes(0),B.pieceDirs('hout',k).includes(2)]`), [true, false]);

  // ---- saving ----
  await garden('lettuce', { lettuce: 4 }, { crop: OFF(0, 'g3', 'g5', 'g6'), left: { lettuce: 1, potato: 2 }, more: `S.sowLeft={herbs:2};S.objs.find(o=>o.id===9).prog=2.5;` }); await reload();
  ok('a reload keeps the choice, the crops, what was left and the farm’s own rest, in a v7 save', await sw(`return [S.v,o.pick,full(o.inv),o.left,S.sowLeft,S.tech.sower]`), [7, 'lettuce', { lettuce: 4 }, { lettuce: 1, potato: 2 }, { herbs: 2 }, 1]);
  await garden('lettuce', { lettuce: 4 }, { crop: OFF('g3', 'g5', 'g6') }); await sw(`go(2.5)`); await ev(`S.last=Date.now()`); await reload(); ok('and in the middle of its work, without paying twice', await sw(`const a=o.prog>=2.4;go(5);return [a,q(0).c,o.inv.lettuce,o.left,S.st.plant]`), [true, 'lettuce', 3, { lettuce: 2 }, 1]);
  const clean = (o, pool) => ev(`const f=V.fresh();f.objs=[{id:9,k:'sower',x:0,y:0,...${o}}];${pool ? `f.sowLeft=${pool};` : ''}const s=V.merge(JSON.parse(JSON.stringify(f))),g=s.objs[0];return [g.w,g.h,g.pick??null,g.inv,g.inList,g.left,g.prog${pool ? ',s.sowLeft??null' : ''}]`);
  ok('damaged fields are repaired', [await clean(`{w:99,pick:'potato',inv:{lettuce:3,potato:1e9,iron:5,constructor:4},inList:[null,5,{k:'iron',n:1},{k:'potato',n:64,x:0,y:0}],left:{lettuce:-1,potato:2.7,iron:3,herbs:'x'},prog:'z'}`), await clean(`{pick:'iron',inv:[1],inList:'no',left:null,prog:99}`), await clean(`{pick:5}`, `{lettuce:2,iron:4,potato:-1}`), await clean('{}', '[3]')],
    [[16, 16, 'potato', { potato: 128 }, [{ k: 'potato', n: 64, x: 0, y: 0 }], { potato: 2 }, 0], [16, 16, null, {}, [], {}, 4], [16, 16, null, {}, [], {}, 0, { lettuce: 2 }], [16, 16, null, {}, [], {}, 0, null]]);
  ok('a farm from before loads unchanged', await ev(`const f=V.fresh();f.tech={beds:1,picker:1};f.nid=5;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}},{id:4,k:'picker',big:0,x:0,y:40,w:16,h:16,e:0,dust:0,out:{lettuce:2},outList:[],prog:1}];const t=JSON.stringify(f),a=JSON.parse(t),g=V.merge(JSON.parse(t));return Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k]))`), []);

  // ---- the whole round: a picker, a splitter, the sower on one side and a chest on the other ----
  // The plants stand along the north wall. At the splitter the line goes on east into the sower and north to the chest
  const ring = `${machine('picker', 10, X0 + 32, Y0 + 40)}for(const k in S.plots)S.off['p'+k]=1;S.objs=S.objs.filter(o=>!o.plot);
    Object.assign(S.objs.find(o=>o.id===9),{x:${X0 + 64},y:${Y0 + 40}});S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,routes:1};S.up.drip=1;S.off.p0=1;
    for(let i=0;i<8;i++)S.objs.push({id:100+i,k:'pot',x:${X0 + 32}+i%4*8,y:${Y0}+(i/4|0)*8,w:8,h:8,plot:{c:'lettuce',g:0,m:1}});for(let i=0;i<2;i++)S.objs.push({id:120+i,k:'gshelf',x:${X0 + 64},y:${Y0}+i*8,w:24,h:8,plot:{c:'lettuce',g:0,m:1}});
    {const [kx,ky]=W.tileKey(${X0 + 52},${Y0 + 52}).split(',').map(Number),t=(x,y)=>(kx+x)+','+(ky+y);globalThis.RING=[kx,ky];
    for(let x=-1;x<2;x++)S.belts[t(x,0)]=0;S.hat[t(-1,0)]={t:'hout',c:0};S.hat[t(0,0)]={t:'split',c:0};S.hat[t(1,0)]={t:'hin',c:0};S.belts[t(0,-1)]=3;S.belts[t(0,-2)]=3;S.hat[t(0,-2)]={t:'hin',c:0};const r=W.tileRect(t(0,-3));S.objs.push({id:11,k:'silo',x:r.x-7,y:r.y-6,w:22,h:14,items:{}});}
    for(const o of S.objs)if(o.plot)Object.defineProperty(o.plot,'m',{get:()=>1,set(){},enumerable:true});S.nid=200;
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 80},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}W.relayout();S.t=60;S.st.harvest=S.st.plant=0;`;
  // plants in the soil, crops anywhere, and what is left of opened ones. Everything that was harvested is somewhere or was sown, 3 plants for each crop
  const COUNT = `const n=()=>{let a=0;for(const o of S.objs)for(const l of [o.out,o.inv,o.items])for(const k in l||{})a+=l[k];return a+Object.keys(S.bits).length;},whole=start=>{const o=W.obj('g9'),left=o.left.lettuce||0;return (start+S.st.harvest-n())*3===S.st.plant+left&&left>=0&&left<3;},seat=()=>{const l=[...S.objs].filter(o=>o.k!=='rtg');return l.every((a,i)=>l.slice(i+1).every(b=>a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y));};`;
  const round = () => garden('lettuce', { lettuce: 2 }, { more: ring });
  await round(); ok('nothing in the round stands on something else, and every piece is connected', await sw(COUNT + `const [kx,ky]=RING,t=(x,y)=>(kx+x)+','+(ky+y);return [seat(),B.portAt(t(-2,0))?.on,B.portAt(t(2,0))?.on,B.portAt(t(0,-3))?.name,K.pickerInfo(W.obj('g10')).places,Z.sowerInfo(o).places]`), [true, 'g10', 'g9', 'Industrial chest', 12, 12]);
  await shot('round');
  const live = await sw(COUNT + `for(let i=0;i<72000;i++){S.bar=S.air=1;S.power=S.core=20;M.sim(.1);if(i%600===0&&!whole(2))return {bad:i};}return {got:S.st.harvest,plant:S.st.plant,whole:whole(2),chest:W.obj('g11').items.lettuce,inv:o.inv.lettuce}`);
  console.log(`     2 hours at home: ${live.got} harvested, ${live.plant} planted, ${live.chest} in the chest`);
  ok('2 hours at home: checked every 6 s, nothing is lost or doubled', live.whole); ok('both ways of the splitter get theirs, and the round keeps going', [live.chest > 50, live.inv > 0, live.plant > 200], [true, true, true]);
  await round(); const away2 = await sw(COUNT + `M.catchUp(7200);return {got:S.st.harvest,whole:whole(2)}`); ok('the same 2 hours away give as much, within 2%', [away2.whole, Math.abs(away2.got / live.got - 1) < .02], [true, true]); console.log(`     the same 2 hours away: ${away2.got} harvested`);
  await round(); const away8 = await sw(COUNT + `const t=performance.now();M.catchUp(28800);const ms=performance.now()-t;return {ms,got:S.st.harvest,plant:S.st.plant,whole:whole(2)}`);
  await round(); const live8 = await sw(COUNT + `for(let i=0;i<288000;i++){S.bar=S.air=1;M.sim(.1);}return {got:S.st.harvest,plant:S.st.plant,whole:whole(2)}`);
  console.log(`     8 hours away: ${Math.round(away8.ms)} ms, ${away8.got} harvested, ${away8.plant} planted; at home ${live8.got} and ${live8.plant}`);
  ok('8 hours away and at home: nothing lost or doubled, and the same within 2%', [away8.whole, live8.whole, Math.abs(live8.got / away8.got - 1) < .02, Math.abs(live8.plant / away8.plant - 1) < .02], [true, true, true, true]); ok('worked out in under 5 seconds', away8.ms < 5000);
  // ---- wheat, and what the kitchen makes of it ----
  ok('wheat sows, like every other crop, and food, plant food and parts never do', await ev(`const Z=await import('/js/sower.js');return [Z.sowValue('wheat'),D.KEYS.filter(k=>!Z.sowValue(k)),D.ALL.filter(k=>Z.sowValue(k)&&!D.KEYS.includes(k)&&!D.SEEDS.includes(k)),[...Object.keys(D.FOODS),'plantfood','xkitchen'].filter(k=>Z.sowValue(k))]`), [{ crop: 'wheat', plants: 3 }, [], [], []]);
  await garden('wheat', { wheat: 2 }); ok('wheat goes in a bed, a slim planter, a deep bed and on a shelf, 3 plants for one harvest', await sw(`S.cr=7;go(16.2);return [what(),full(o.inv),full(o.left),S.st.plant,S.cr]`), [Array(4).fill('wheat'), {}, { wheat: 1 }, 5, 7]);
  await garden('wheat', {}); ok('the slot and the hatch take wheat and no food', await sw(`const p=B.portAt(W.tileKey(o.x+8,o.y+8));return ['wheat','flour','jam','juice','sauce','strawberry'].map(k=>[D.BOX.xmi9.ok(k),p.room(k)])`), [[true, 64], ...Array(5).fill([false, 0])]);
  await garden('wheat', {}, { more: `S.up.wheat=0;S.objs.find(o=>o.id===9).inv={wheat:3};` }); ok('and without the project it plants none', await sw(`go(9);return [what().some(Boolean),o.inv.wheat]`), [false, 3]);
  await ev(`S.up.wheat=1`);
  await garden(null, {}, { more: `S.bag={flour:5,jam:1,wheat:2};` }); ok('Add all brings the wheat and leaves the flour in the backpack', await sw(`gm.xmId=9;U.panel('machine');U.doX('xpick:wheat');U.doX('xfeed');U.panel(null);return [full(o.inv),full(S.bag)]`), [{ wheat: 2 }, { flour: 5, jam: 1 }]);
  // the same round with wheat, and a kitchen where the chest stood. One flour holds 2 wheat
  const grain = s => s.replaceAll('lettuce', 'wheat'), GRAIN = grain(COUNT).replace("a+=l[k];", "a+=l[k]*(k==='flour'?2:1);");
  const mill = () => garden('wheat', { wheat: 2 }, { more: grain(ring) + `S.objs=S.objs.filter(o=>o.id!==11);{const [kx,ky]=RING,r=W.tileRect(kx+','+(ky-3));S.objs.push({id:11,k:'xkitchen',x:r.x-4,y:r.y-8,w:16,h:16,inv:{},out:{},prog:0});}W.relayout();` });
  await mill(); ok('wheat round with a kitchen: nothing overlaps and every piece is connected', await sw(GRAIN + `const [kx,ky]=RING;return [seat(),B.portAt(kx+','+(ky-3))?.on,K.pickerInfo(W.obj('g10')).places,Z.sowerInfo(o).places]`), [true, 'g11', 12, 12]);
  const millAway = await sw(GRAIN + `M.catchUp(28800);const m=W.obj('g11');return {got:S.st.harvest,plant:S.st.plant,flour:m.out.flour,whole:whole(2)}`);
  await mill(); const millHome = await sw(GRAIN + `const m=W.obj('g11');for(let i=0;i<288000;i++){S.bar=S.air=1;M.sim(.1);if(i%600===0&&!whole(2))return {bad:i,out:m.out};}return {got:S.st.harvest,plant:S.st.plant,flour:m.out.flour,whole:whole(2)}`);
  console.log(`     wheat, 8 hours away: ${JSON.stringify(millAway)}; at home ${JSON.stringify(millHome)}`);
  ok('wheat, 8 hours away and at home: sown again and milled, nothing lost or doubled, the same within 2%', [millAway.whole, millHome.whole, millHome.plant > 500, millHome.flour > 100, Math.abs(millHome.got / millAway.got - 1) < .02, Math.abs(millHome.flour / millAway.flour - 1) < .02], Array(6).fill(true));
  await round(); ok('with a full chest, picker and sower everything waits: ripe plants stay, and nothing is lost', await sw(COUNT + `W.obj('g11').items={potato:64*64};o.inv={lettuce:64};W.obj('g10').out={lettuce:64*8-1};for(const p of S.objs)if(p.plot)p.plot.g=1;const s=n();for(let i=0;i<900;i++){S.bar=S.air=1;S.power=S.core=20;M.sim(1);}const a=[whole(s),n()<=s+S.st.harvest,S.objs.filter(p=>p.plot).every(p=>p.plot.c==='lettuce')];const h=S.st.harvest;for(let i=0;i<300;i++){S.power=S.core=20;S.bar=S.air=1;M.sim(1);}return [...a,S.st.harvest-h<20,K.pickerState(W.obj('g10')).blocked||S.objs.some(p=>p.plot?.g<1)]`), [true, true, true, true, true]);
  // many machines and places at once
  await garden('lettuce', { lettuce: 64 }, { more: `S.objs=S.objs.filter(o=>!o.plot);S.off.p0=1;for(let i=0;i<60;i++)S.objs.push({id:400+i,k:'pot',x:${X0}+i%20*5,y:${Y0}+(i/20|0)*8,w:8,h:8,plot:{c:null,g:0,m:0}});for(let i=0;i<10;i++){S.objs.push({id:500+i,k:'sower',x:${X0}+i*9,y:${Y0 + 30},w:16,h:16,pick:'lettuce',inv:{lettuce:64},left:{}});S.objs.push({id:520+i,k:'picker',x:${X0}+i*9,y:${Y0 + 30},w:16,h:16});}` });
  const busy = await sw(`const t=performance.now();for(let i=0;i<3600;i++){S.power=S.core=20;S.bar=S.air=1;M.sim(1);}const per=(performance.now()-t)/3600;return [per,S.objs.reduce((a,o)=>a+(o.k==='sower'?64*3-Z.supply(o):0),0)===S.st.plant,S.st.plant]`); console.log(`     60 pots, 11 sowers and 10 pickers: ${busy[0].toFixed(3)} ms a step`); ok('sixty places and twenty machines stay cheap, and every plant was paid for', [busy[0] < 1, busy[1], busy[2] >= 60], [true, true, true]);
  await garden('lettuce', { lettuce: 2 }, { crop: OFF('g3', 'g5', 'g6') }); ok('away without power it waits', await sw(`gm.parts=[];S.power=S.core=0;M.catchUp(60);const a=[q(0).c,o.inv.lettuce];S.power=S.core=20;gm.cut=false;S.bar=S.air=1;M.catchUp(10);return [a,q(0).c,o.inv.lettuce,o.left,gm.parts.length]`), [[null, 2], 'lettuce', 1, { lettuce: 2 }, 0]);
  ok('it is no processor for data links and Keep in stock, and its crops count as things you have', await sw(`const L=await import('/js/mach-link.js'),X=await import('/js/machines.js');S.bag={};return [L.canLink('g9'),X.isXMach(o),X.procs().includes('sower'),D.made('lettuce')]`), [false, false, false, 1]);

  // ---- ready for seeds that are an item ----
  ok('only sowValue() knows what counts as seed', await sw(`return [Z.sowValue('seedLettuce'),Z.sowValue('lettuce'),Z.sowValue('iron'),Z.sowValue('constructor'),Z.sowValue(null)]`), [{ crop: 'lettuce', plants: 1 }, { crop: 'lettuce', plants: 3 }, null, null, null]);

  // ---- picture and words ----
  await garden('lettuce', { lettuce: 32 }, { crop: OFF('g3', 'g5', 'g6') }); ok('the picture is told what it does', await sw(`const s=()=>{const {active,blocked,blackout,progress,crop,fill}=Z.sowerState(o);return [active,blocked,blackout,Math.round(progress*20)*5,crop,fill];},l=[];go(2);l.push(s());go(1,{power:0});l.push(s());o.inv={};go(1);l.push(s());q(0).a=0;go(1);l.push(s());return l`), [[true, false, false, 50, 'lettuce', .5], [false, false, true, 50, 'lettuce', .5], [false, true, false, 50, 'lettuce', 0], [false, false, false, 0, 'lettuce', 0]]);
  ok('its ghost marks the places in reach', await sw(`return (await import('/js/render.js')).sowerPreview(o,true).length`), 4);
  ok('the seed follows powered progress and holds its position during a stall', await sw(`
    const {paintSower}=await import('/js/sower-art.js');
    const gate=state=>{let row;paintSower(o,(x,y,w,h,c)=>{if(w===2&&c==='#ffe08a')row=y-o.y},state);return row};
    const half={active:true,progress:.55};
    return [gate({active:true,progress:.1}),gate(half),gate({...half,clock:3}),gate({blocked:true,progress:.55}),gate({blackout:true,progress:.55})]`), [6,8,8,8,8]);
  for (const phone of [false, true]) {
    await screen(phone ? 390 : 1440, phone ? 844 : 900, phone); await zoom(1);
    await garden('lettuce', { lettuce: 1 });
    await ev(`gm.parts=[]`);
    for (const [name, step] of [['active','go(2)'],['blackout','go(1,{power:0})'],['blocked','o.inv={};go(1)'],['planted','o.inv={lettuce:1};go(2);run(.15)']]) {
      const seeds=await sw(`${step};gm.panned=true;gm.camX=o.x+8-gm.VW/2;gm.camY=o.y+8-gm.VH/2;(await import('/js/render.js')).draw();return gm.parts.filter(p=>p.c==='#a8f0d4').length`);
      ok('seed trail at '+name, seeds, name==='planted'?1:0);
      await shot(name+'-'+(phone?'phone':'desktop'));
    }
  }
  await screen(1440, 900, false); await zoom(2);
  await garden('lettuce', { lettuce: 2 }); await ev(`S.power=S.core=20;M.sim(.05);U.panel('power')`); ok('the power window names it', /Automatic sowers.*2/.test(await text('#pinfo'))); await ev(`U.panel(null)`);
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
    const finger = w < 1000; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await garden('lettuce', { lettuce: 2 }, { left: { potato: 2 }, more: `S.bag={lettuce:3};` }); await ev(`gm.xmId=9;gm.touchy=${finger};Object.assign(M.P,{x:${PX + 8},y:${PY + 18}});M.sim(.05);U.panel('machine');U.hud()`); await sleep(80); await shot(`fit-${w}x${h}`);
    ok(`${w} by ${h}: the window fits and its buttons are easy to press`, await ev(`const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('#mstat button,#minv .cap button')];return [r.left>=0,r.right<=innerWidth+1,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1,b.length>=8,b.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)]`), [true, true, true, true, true, []]); await ev(`U.panel(null)`);
  }
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden('lettuce', { lettuce: 2 }, { crop: OFF('g5'), left: { potato: 2 }, more: `S.les.sower=2;` }); await menu('g9', finger); await shot(`menu-${who}`);
    ok(`${who}: its menu says what it does and what it has`, await ev(`const r=Object.fromEntries(U.statsOf('g9').rows),b=document.querySelector('#ctx').getBoundingClientRect();return [r.Status,r.Crop,r['Enough for'],r['Empty places in reach'],r['Switched off'],r['Left of opened crops'],r.Uses.replace(/<[^>]*>/g,''),b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight]`), ['Planting lettuce', 'Lettuce', '6 plants', 4, '1 place', '2 potato', '2 kW', true]);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='automatic sower';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:rec:sower"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok('Field Guide: the recipe tells reach, pace, power and price', [t.includes('within 60 steps'), t.includes('4 min'), t.includes('2 kW'), t.includes('enough for 3 plants'), t.includes('never spends credits'), /undefined|NaN|[{}|]/.test(t), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:sower"]')`)], [true, true, true, true, true, false, true]);
    await hit('#helppage [data-x="fg:go:les:sower"]'); const l = await text('#helppage'); ok('its lesson has words for this device and counts as read', [l.includes(finger ? 'Tap it, choose' : 'Click it, choose'), l.includes(finger ? 'Press and hold a bed' : 'Right-click a bed'), await ev(`return S.les.sower`)], [true, true, 1]);
    await ev(`U.doX('fg:go:how:Automatic sowing',1);U.hud()`); const h = await text('#helppage'); await shot(`how-${who}`); ok('and there is a page about how it works', [h.includes('What is left of a crop'), h.includes('use a sorter'), h.includes('60 steps'), /undefined|NaN|[{}|]/.test(h)], [true, true, true, false]); await ev(`U.panel(null)`);
  }

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
