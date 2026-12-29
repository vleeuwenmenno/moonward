// The Farm rover, in headless Chromium: project, recipe, placing, the way it drives, loads and chests, hatches and other rovers in competition, blocked ways, blackouts, moving, saving, being away and words, by mouse and finger.
// node tests/farmcart.mjs [screenshot folder]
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
// Two rooms next to each other. The dock (9) and its chest (11) stand in the west room, a picker (10) in the east one
const thing = (k, id, x, y, more = '', w = 16, h = 16) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0${more}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const picker = (id, x, y, out = {}) => thing('picker', id, x, y, `,out:${JSON.stringify(out)}`);
const chest = (id, x, y, items = {}, k = 'chest') => thing(k, id, x, y, `,items:${JSON.stringify(items)}`, ...{ chest: [16, 10], silo: [22, 14] }[k]);
const dock = (id, x, y, more = '') => thing('farmcart', id, x, y, more);
const DX0 = X0 + 8, DY0 = Y0 + 20, EX = X0 + 56;
const LIB = `const C=await import('/js/farmcart.js'),Q=await import('/js/plots.js'),K=await import('/js/picker.js'),B=await import('/js/belts.js'),o=W.obj('g9'),p=W.obj('g10'),box=W.obj('g11'),full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  go=(s,o={})=>{const h=o.h??.05;for(let i=0;i<Math.round(s/h)&&!o.stop?.();i++){S.t=60;S.power=S.core=o.power??20;gm.cut=o.power===0;S.air=S.bar=1;gm.genOn=false;M.sim(h);o.each?.();}},kw=()=>Math.round((gm.wants.farmcart||0)*6000)/100,
  all=k=>S.objs.reduce((a,b)=>a+[b.out,b.inv,b.items].reduce((c,l)=>c+(l?.[k]||0),0),0)+Object.values(S.bits).filter(b=>b.k===k).length+(S.bag[k]||0),
  _=S.objs.filter(Q.isCart).forEach(C.bindCart),
  // a place where the rover may be: a free cell of the floor, or its own dock
  legal=c=>{const x=c.cart.x,y=c.cart.y;return x>=c.x&&x<=c.x+16&&y>=c.y&&y<=c.y+16||W.inRoom(x,y)&&!W.solidAt(x,y)&&!W.inLock(x,y);};`;
const cart = code => ev(LIB + code);
const TECHS = `S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,farmcart:1};S.les={};`;
const base = (out = {}, { more = '', items = {}, rooms = ROOMS, lock = [7, 4, 'S'], dockMore = '' } = {}) => farm(rooms, lock, `${TECHS}for(const k of D.KEYS)S.up[k]=1;S.worn.pack=0;
  ${chest(11, DX0, Y0 + 8, items)}${dock(9, DX0, DY0, dockMore)}${picker(10, EX + 24, Y0 + 8, out)}Object.assign(M.P,{x:${X0 + 44},y:${Y0 + 44}});${more}`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the project and the recipe ----
  ok('the project: Farming, Tier 4, 5 advanced and 5 deep space packs, after the sower and the large glass dome', await ev(`const t=D.TECH.farmcart;return [t[0],t[1],[...t[3]].sort().join(),D.costOf('farmcart'),t[5]]`), ['Farming', 4, 'bigdome,sower', { sci3: 5, sci4: 5 }, 'Farm rover']);
  ok('it is optional: only the Farm computer, optional too, comes after it, and no recipe or mission asks for it', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('farmcart')),D.RECIPES.filter(r=>r[3].some(c=>c.farmcart)).length,G.MI.some(m=>/farmcart|farm rover/i.test(JSON.stringify(m)+m.map(String).join()))]`), [['farmpc'], 0, false]);
  ok('every item table knows it, it takes no cable and it is kept when you pass out', await ev(`return [D.PART.farmcart,D.ITEMN.farmcart,D.TAG.farmcart,!!D.SPR.farmcart,!!D.INFO.farmcart,D.SIZE.farmcart,D.maxN('farmcart','bag'),D.canPlace('farmcart'),D.canStore('farmcart'),D.keeps('farmcart'),W.plugs({k:'farmcart'}),D.known('farmcart')]`), ['Farm rover', 'Farm rover', 'Farm rover', true, true, [16, 16], 1, true, true, true, false, false]);
  await farm(ROOMS, WALL, `${TECHS}S.up.printer=1;delete S.off.print;W.applyPos();W.relayout();S.mat={ironbar:6,copperbar:4,wafer:6,talloy:2}`);
  ok('it prints for exactly 6 iron plates, 4 copper ingots, 6 wafers and 2 titanium alloy', await ev(`gm.st='base';M.craft('farmcart');for(let i=0;i<200;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.farmcart,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- placing and picking up ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    await farm(ROOMS, WALL, `${TECHS}S.bag={farmcart:1};${chest(11, X0 + 24, Y0 + 9)}U.panel('build')`); await hit('#build [data-place="farmcart"]');
    ok(`${who}: Build finds a free place`, await ev(`return [gm.NEW?.k,gm.arrD?.ok]`), ['farmcart', true]);
    ok('away from a chest the line above the buttons says what it needs, beside one it marks the chest', await cart(`const P=(await import('/js/render.js')).cartPreview,at=(x,y)=>{I.dragItem(x+gm.arrD.ox,y+gm.arrD.oy);U.hud();return [gm.arrD.ok,P(gm.NEW,true).length,/right beside a chest/.test(document.querySelector('#goal').textContent)];};return [at(${EX + 28},${Y0 + 28}),at(${X0 + 32},${Y0 + 20})]`), [[true, 0, true], [true, 1, false]]);
    await shot(`place-${who}`);
    await hit('[data-mv="0"]'); ok('✕ keeps it in the backpack', await ev(`return [S.objs.length,S.bag.farmcart]`), [1, 1]);
    await ev(`I.startPlace('farmcart');I.dragItem(${X0 + 32}+gm.arrD.ox,${Y0 + 20}+gm.arrD.oy);`); await hit('[data-mv="1"]'); await done(); ok('✓ sets it up with the rover on its dock, and its lesson comes', await ev(`const o=S.objs.at(-1);return [o.k,o.w,o.h,o.items,o.cart.do,S.bag.farmcart,!!S.les.farmcart]`), ['farmcart', 16, 16, {}, 'dock', 0, true]);
    const id = await ev(`return 'g'+S.objs.at(-1).id`); await ev(`S.objs.at(-1).items={lettuce:2};S.objs[0].items={iron:64*8}`); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('with crops on board it stays', [await ev(`return [S.objs.length,S.bag.farmcart]`), (await floats()).at(-1)].flat(), [2, 0, 'Take the crops out first']);
    await ev(`S.objs.at(-1).items={}`); await sleep(PAUSE); await menu(id, finger); await hit('#ctx [data-cmd="take"]'); await done(); ok('without them it comes back', await ev(`return [S.objs.length,S.bag.farmcart]`), [1, 1]); await sleep(PAUSE);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('it only stands indoors', await cart(`return [W.fitsOut({k:'farmcart',x:${X0 - 80},y:${Y0},w:16,h:16}),W.fitsOut({k:'farmcart',x:${EX + 24},y:${Y0 + 24},w:16,h:16})]`), [false, true]);

  // ---- one trip ----
  await base({ lettuce: 6, potato: 6 }); await shot('dock');
  const trip = await cart(`const seen=new Set(),heads=new Set();let bad=0,odd=0,far=0,last=[o.cart.x||o.x+8,o.cart.y||o.y+8],most=0,t=0,energy=0;
    go(60,{stop:()=>t>1&&C.cartHome(o)&&!C.cartLoad(o)&&!gm.wants.farmcart,each:()=>{t+=.05;energy+=.05*(gm.draws.farmcart||0);const c=o.cart;seen.add(C.cartText(o));if(c.do!=='dock')heads.add(c.h);if(!legal(o))bad++;far=Math.max(far,Math.hypot(c.x-last[0],c.y-last[1]));if(c.x!==last[0]&&c.y!==last[1])odd++;last=[c.x,c.y];most=Math.max(most,C.cartLoad(o));if(all('lettuce')!==6||all('potato')!==6)bad+=100;}});
    return {seen:[...seen],heads:[...heads].sort(),bad,far:far<=24*.05+1e-6,most,box:full(box.items),left:full(p.out),t,energy}`);
  ok('a trip: over the floor only, never faster than it drives, at most 8 on board, nothing lost', [trip.bad, trip.far, trip.most, trip.box, trip.left], [0, true, 8, { lettuce: 6, potato: 2 }, { potato: 4 }]);
  ok('it says what it is doing', ['Driving to a picker', 'Loading', 'Bringing the crops back', 'Unloading'].every(s => trip.seen.includes(s))); console.log(`     one trip: ${trip.t.toFixed(1)} s, ${trip.energy.toFixed(2)} kWh`);
  ok('it goes east and comes back west', [trip.heads.includes(0), trip.heads.includes(2)], [true, true]);
  ok('3 kW for as long as it works', Math.abs(trip.energy - trip.t * 3 / 60) < .02);
  ok('4 crops: it waits 30 s for more, without power, and then goes', await cart(`go(29);const a=[C.cartHome(o),kw(),C.cartText(o)];go(3);return [a,C.cartHome(o),kw()]`), [[true, 0, 'Waiting for a full load'], false, 3]);
  await base(); ok('without crops it stands still and takes no power', await cart(`go(40);return [C.cartHome(o),kw(),C.cartText(o),o.cart.t]`), [true, 0, 'Waiting for crops', 0]);
  await base({ lettuce: 3 }, { more: picker(12, X0 + 52, Y0 + 32, { potato: 9 }) }); ok('it goes to the fullest picker first and on to the next with room left', await cart(`S.objs.find(q=>q.id===12).out.potato=5;const l=[];go(40,{stop:()=>full(box.items).lettuce,each:()=>{if(o.cart.to&&l.at(-1)!==o.cart.to)l.push(o.cart.to);}});return [l,full(box.items)]`), [[12, 10], { potato: 5, lettuce: 3 }]);

  // ---- walls: the way goes around ----
  // three rooms in a row, joined only through a ring in the south; the picker is right behind the wall
  const U3 = [[6, 4], [6, 5], [7, 5], [8, 5], [8, 4]];
  await base({}, { rooms: U3, lock: [7, 5, 'S'], more: `S.objs=S.objs.filter(q=>q.id!==10);${picker(10, X0 + 112 + 8, Y0 + 8, { lettuce: 8 })}` });
  ok('a long way round through other rooms: every step on the floor, never outside', await cart(`let bad=0,out=0,low=0,n=0;go(120,{stop:()=>box.items.lettuce===8,each:()=>{n++;if(!legal(o))bad++;if(!W.inRoom(o.cart.x,o.cart.y))out++;low=Math.max(low,o.cart.y);}});return [bad,out,low>${Y0 + 56},box.items.lettuce,n*.05>18]`), [0, 0, true, 8, true]);
  await base({}, { rooms: [[6, 4], [8, 4]], lock: [8, 4, 'S'], more: `S.objs=S.objs.filter(q=>q.id!==10);${picker(10, X0 + 112 + 8, Y0 + 8, { lettuce: 8 })}` });
  ok('rooms that are not joined: it stays home and says so', await cart(`go(40);return [C.cartHome(o),C.cartText(o),kw(),p.out.lettuce]`), [true, 'The way is blocked', 0, 8]);

  // ---- a blocked way, and a rover that something is put on ----
  const wallAt = x => `for(let i=0;i<7;i++)S.objs.push({id:40+i,k:'pot',x:${x},y:${Y0}+i*8,w:8,h:8,plot:{c:null,g:0,m:0}});W.relayout();`, wall = wallAt(EX - 8), clear = `S.objs=S.objs.filter(q=>q.id<40);W.relayout();`;
  await base({ lettuce: 20 }); ok('shut in on the way back: it stops with its crops, and goes on when the way is open', await cart(`go(60,{stop:()=>o.cart.do==='home'&&C.cartLoad(o)});${wall}const at=[o.cart.x,o.cart.y];go(20);const a=[C.cartLoad(o),C.cartText(o),kw(),Math.hypot(o.cart.x-at[0],o.cart.y-at[1])<9,all('lettuce'),legal(o)];${clear}go(20,{stop:()=>box.items.lettuce});return [a,box.items.lettuce,all('lettuce')]`), [[8, 'The way is blocked', 0, true, 20, true], 8, 20]);
  await base({ lettuce: 20 }); ok('shut out on the way there: it turns back, and does not leave again until there is a way', await cart(`go(60,{stop:()=>o.cart.do==='go'&&o.cart.x>o.x+20});${wall}go(20);const a=[C.cartHome(o),C.cartText(o),p.out.lettuce];${clear}go(30,{stop:()=>box.items.lettuce});return [a,box.items.lettuce]`), [[true, 'The way is blocked', 20], 8]);
  await base({ lettuce: 20 }); ok('a new obstacle with a way round it: it drives around', await cart(`go(60,{stop:()=>o.cart.do==='go'&&o.cart.x>o.x+20});for(let i=0;i<4;i++)S.objs.push({id:40+i,k:'pot',x:${EX - 8},y:${Y0 + 16}+i*8,w:8,h:8,plot:{c:null,g:0,m:0}});W.relayout();let bad=0;go(40,{stop:()=>box.items.lettuce,each:()=>{if(!legal(o))bad++;}});return [bad,box.items.lettuce]`), [0, 8]);
  await base({ lettuce: 20 }); ok('something put on top of it pushes it aside on the same floor, with its crops', await cart(`go(60,{stop:()=>o.cart.do==='home'&&C.cartLoad(o)&&o.cart.x<${EX}});const [x,y]=[o.cart.x,o.cart.y];S.objs.push({id:40,k:'pot',x:x-4,y:y-4,w:8,h:8,plot:{c:null,g:0,m:0}});W.relayout();go(.05);const d=Math.hypot(o.cart.x-x,o.cart.y-y);const a=[legal(o),d>0&&d<=24,C.cartLoad(o)];go(30,{stop:()=>box.items.lettuce});return [a,box.items.lettuce,all('lettuce')]`), [[true, true, 8], 8, 20]);
  await base({ lettuce: 20 }); ok('a room with the rover in it cannot be taken away', await cart(`S.objs=S.objs.filter(q=>q.id!==10);const a=U.deconWhy('room:7,4');Object.assign(o.cart,{do:'home',x:${EX + 28},y:${Y0 + 28}});return [/rover/.test(a),U.deconWhy('room:7,4')]`), [false, 'Wait until the farm rover has left this room']);

  // ---- chests ----
  await base({ lettuce: 20 }, { items: { iron: 64 * 8 } }); ok('a full chest: it does not go, and the crops stay in the picker', await cart(`go(40);return [C.cartHome(o),C.cartText(o),kw(),p.out.lettuce]`), [true, 'The chest is full', 0, 20]);
  await base({ lettuce: 20, potato: 5 }, { items: { iron: 64 * 7, lettuce: 61 } }); ok('it only fetches what fits', await cart(`go(60);return [full(box.items),full(p.out),C.cartLoad(o),C.cartText(o)]`), [{ iron: 448, lettuce: 64 }, { lettuce: 17, potato: 5 }, 0, 'The chest is full']);
  await base({ lettuce: 20 }); ok('a chest that fills up during the trip: it waits at home with its crops, and nothing is lost', await cart(`go(60,{stop:()=>C.cartLoad(o)});box.items={iron:512};go(40);const a=[C.cartHome(o),C.cartLoad(o),C.cartText(o),kw()];box.items={iron:448,lettuce:60};go(3);const b=[C.cartLoad(o),box.items.lettuce];box.items={};go(3);return [a,b,box.items.lettuce,C.cartLoad(o)]`), [[true, 8, 'The chest is full', 0], [4, 64], 4, 0]);
  await base({ lettuce: 20 }); ok('a chest that is taken away: the same, until there is a new one', await cart(`go(60,{stop:()=>C.cartLoad(o)});S.objs=S.objs.filter(q=>q!==box);W.relayout();go(40);const a=[C.cartHome(o),C.cartLoad(o),C.cartText(o),all('lettuce')];${chest(13, DX0 + 16, Y0 + 22)}go(3);return [a,W.obj('g13').items.lettuce,C.cartLoad(o)]`), [[true, 8, 'Place a chest beside the dock', 20], 8, 0]);
  await base({ lettuce: 20 }, { more: `S.objs=S.objs.filter(q=>q.id!==11);${chest(11, X0 + 32, Y0 + 9, {})}${chest(12, X0 + 8, Y0 + 44, {})}` }); ok('beside is at most 8 steps: closer counts, further does not', await cart(`const at=(x,y)=>C.chestsBeside({x,y,w:16,h:16}).map(c=>c.id);return [at(${X0 + 8},${Y0 + 24}),at(${X0 + 12},${Y0 + 9}),at(${X0 + 7},${Y0 + 24})]`), [[11, 12], [11], [12]]);
  await base({ lettuce: 20 }, { items: { iron: 64 * 7, lettuce: 62 }, more: chest(13, DX0 + 16, Y0 + 22, {}) }); ok('two chests: what does not fit in the first goes in the second', await cart(`go(60,{stop:()=>W.obj('g13').items.lettuce});return [box.items.lettuce,W.obj('g13').items.lettuce,all('lettuce')]`), [64, 6, 82]);

  // ---- hatches, the player and other rovers ----
  await base({ lettuce: 8 }); ok('emptied by someone else on the way: it turns back with nothing', await cart(`go(60,{stop:()=>o.cart.do==='go'&&o.cart.x>o.x+20});S.bag={lettuce:8};p.out={};go(20);return [C.cartHome(o),C.cartLoad(o),box.items.lettuce||0,all('lettuce')]`), [true, 0, 0, 8]);
  await base({ lettuce: 8 }); ok('a picker that is taken away: the same', await cart(`go(60,{stop:()=>o.cart.do==='load'});p.out={};S.objs=S.objs.filter(q=>q!==p);W.relayout();go(20);return [C.cartHome(o),C.cartLoad(o)]`), [true, 0]);
  const hatch = `{const k=W.tileKey(${EX + 28},${Y0 + 24}),[x,y]=k.split(',').map(Number);S.belts[k]=1;S.hat[k]={t:'hout',c:0};const u=x+','+(y+1);S.belts[u]=1;}`;
  await base({ lettuce: 60 }, { more: hatch }); ok('a hatch on the same picker keeps taking its share, and every crop is in one place', await cart(`let bad=0;go(120,{each:()=>{if(all('lettuce')!==60)bad++;}});return [bad,box.items.lettuce>=24,Object.keys(S.bits).length>0]`), [0, true, true]);
  const second = `${dock(12, X0 + 8, Y0 + 40)}${chest(14, X0 + 24, Y0 + 40)}`;
  await base({ lettuce: 8 }, { more: second }); ok('two rovers do not go for the same 8 crops', await cart(`const b=W.obj('g12');go(3);return [[o,b].filter(c=>!C.cartHome(c)).length,kw()]`), [1, 3]);
  await base({ lettuce: 100 }, { more: second }); const pair = await cart(`let bad=0,t=0;go(300,{stop:()=>!p.out.lettuce&&!C.cartLoad(o)&&!C.cartLoad(W.obj('g12')),each:()=>{t+=.05;if(all('lettuce')!==100)bad++;}});return [bad,all('lettuce'),(box.items.lettuce||0)+(W.obj('g14').items.lettuce||0),t]`);
  await base({ lettuce: 100 }); const alone = await cart(`let t=0;go(400,{stop:()=>box.items.lettuce===100,each:()=>{t+=.05;}});return t`);
  ok('with 100 crops both work, faster than one alone, without loss', [pair.slice(0, 3), pair[3] < alone * .7], [[0, 100, 100], true]); console.log(`     100 crops: one rover ${alone.toFixed(0)} s, two ${pair[3].toFixed(0)} s`);

  // ---- power ----
  await base({ lettuce: 20 }); ok('a blackout stops it where it is, on the road and while loading; then it goes on', await cart(`go(60,{stop:()=>o.cart.do==='go'&&o.cart.x>o.x+20});const at=[o.cart.x,o.cart.y];go(20,{power:0});const s=C.cartState(o),a=[at[0]===o.cart.x&&at[1]===o.cart.y,s.blackout,s.moving,C.cartText(o)];go(60,{stop:()=>o.cart.do==='load'&&o.cart.t>1});const t=o.cart.t;go(20,{power:0});const b=[o.cart.t===t,C.cartLoad(o)];go(20);return [a,b,box.items.lettuce>=8,all('lettuce')]`), [[true, true, false, 'No power'], [true, 0], true, 20]);
  await base({ lettuce: 8 }); ok('with too little power it is slower, for the same energy', await cart(`let t=0,e=0,slow=0;for(;box.items.lettuce!==8&&t<200;t+=.05){S.t=D.DAY+180;gm.cut=false;S.power=S.core=4;S.air=S.bar=1;M.sim(.05);e+=.05*(gm.draws.farmcart||0);if(gm.pace<1)slow++;}return [slow>0,t>${trip.t}*1.1,Math.abs(e/${trip.energy}-1)<.1]`), [true, true, true]);
  await base({ lettuce: 8 }); ok('the forecast counts it as 3 kW', await cart(`go(2);const off=()=>{S.t=D.DAY+100;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;return M.forecast().off;},a=off();p.out={};go(20);const b=off();S.power=S.core=12;const c=M.forecast({t:9999,kw:3}).off;return [a!==null&&Math.abs(a-c)<4,b===null||a<b]`), [true, true]);

  // ---- moving the dock, the chest and the picker ----
  await base({ lettuce: 20 }); ok('moving the dock while the rover is out: it drives to the new place, and until then to the old one', await cart(`go(60,{stop:()=>C.cartLoad(o)});I.startMove('g9');I.dragItem(${X0 + 28},${Y0 + 20});const near=[gm.arrD.ok,o.cart.x>${EX}];const to=[o.cart.x,o.cart.y];go(.5);const still=legal(o);I.endMove(true);const jump=Math.hypot(o.cart.x-to[0],o.cart.y-to[1])<=12.1;let bad=0;go(30,{stop:()=>box.items.lettuce,each:()=>{if(!legal(o))bad++;}});return [near,still,jump,bad,Math.hypot(o.cart.x-${X0 + 36},o.cart.y-${Y0 + 28})<3,box.items.lettuce,all('lettuce')]`), [[true, true], true, true, 0, true, 8, 20]);
  await base({ lettuce: 20 }); ok('a dock with the rover on it moves with the rover, and a cancelled move changes nothing', await cart(`go(.1,{});p.out={};go(20);const w=[o.x,o.y];I.startMove('g9');I.dragItem(${EX + 8},${Y0 + 40});I.endMove(false);go(.1);const a=[o.x===w[0],o.cart.x===o.x+8];I.startMove('g9');I.dragItem(${X0 + 28},${Y0 + 20});I.endMove(true);go(.1);return [a,o.cart.x===o.x+8&&o.cart.y===o.y+8,o.x]`), [[true, true], true, X0 + 28]);
  await base({ lettuce: 20 }); ok('moving the picker while it is being loaded: the rover goes after it', await cart(`go(60,{stop:()=>o.cart.do==='load'});I.startMove('g10');I.dragItem(${X0 + 44},${Y0 + 32});const good=gm.arrD.ok;I.endMove(true);go(.05);const a=o.cart.do;go(30,{stop:()=>box.items.lettuce});return [good,a,box.items.lettuce,all('lettuce')]`), [true, 'go', 8, 20]);
  await base({ lettuce: 20 }); ok('with crops on the road the dock cannot be picked up; empty it can', await cart(`go(60,{stop:()=>C.cartLoad(o)});U.use('g9','take');const a=[!!W.obj('g9'),S.bag.farmcart||0];go(60,{stop:()=>box.items.lettuce});p.out={};go(20);U.use('g9','take');return [a,!!W.obj('g9'),S.bag.farmcart,(box.items.lettuce||0)]`), [[true, 0], false, 1, 8]);

  // ---- a dock on steps of 4, over cells of 8 ----
  // Put down by hand on every offset, with the picker to the north, east, south and west. In the north and west a cell can stick out 4 units from under the dock: the rover has to get out over that rim and back
  const NINE = [6, 7, 8].flatMap(x => [4, 5, 6].map(y => [x, y])), STEPS = [['1/60 s', 1 / 60], ['0.05 s', .05], ['away, 1 s', 1]];
  const RIM = `const R=await import('/js/rooms.js'),rim=(c,x=c.cart.x,y=c.cart.y)=>{const u=W.cellMid(x),v=W.cellMid(y);return u>=c.x&&u<c.x+16&&v>=c.y&&v<c.y+16&&R.cellAt(u,v)===2;},good=c=>legal(c)||rim(c),put=(id,x,y)=>{I.startMove(id);I.dragItem(x+gm.arrD.ox,y+gm.arrD.oy);const ok=gm.arrD.ok;I.endMove(true);const q=W.item(id);return ok&&q.x===x&&q.y===y;};`;
  for (const [name, h] of STEPS) {
    await base({}, { rooms: NINE, lock: [6, 4, 'W'], more: `Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 156}});` });
    const r = await cart(`${RIM}const h=${h},bad=[];let n=0,slow=0;for(const a of [0,4,8,12])for(const b of [0,4,8,12])for(const d of ['N','E','S','W']){
      const x=${X0 + 72}+a,y=${Y0 + 72}+b,err=[];Object.assign(o,{x:${X0 + 36},y:${Y0 + 136},items:{},cart:{x:0,y:0,h:1,do:'dock',to:null,t:0}});Object.assign(box,{x:x+20,y:y+20,items:{}});
      Object.assign(p,{out:{},x:d==='E'?${X0 + 136}:d==='W'?${X0 + 8}:x,y:d==='N'?${Y0 + 8}:d==='S'?${Y0 + 136}:y});
      // pots close the other three sides, so it has to use this one
      S.objs=S.objs.filter(q=>q.id<40);for(const [w,...l] of [['N',0,-8,8,-8],['S',0,16,8,16],['W',-8,0,-8,8],['E',16,0,16,8]])if(w!==d)for(const k of [0,2])S.objs.push({id:S.objs.length+40,k:'pot',x:x+l[k],y:y+l[k+1],w:8,h:8,plot:{c:null,g:0,m:0}});W.relayout();
      if(!put('g9',x,y))err.push('not placed');p.out={lettuce:8};
      let last=[x+8,y+8],t=0,e=0,side='';const over=()=>t>0&&C.cartHome(o)&&!C.cartLoad(o)&&!sum(p.out),sum=l=>Object.values(l).reduce((q,v)=>q+v,0);
      while(t<30&&!over()){S.t=60;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;gm.cut=false;if(h===1)M.catchUp(1);else M.sim(h);t+=h;e+=h*(gm.draws.farmcart||0);const c=o.cart;
        if(!side&&!rim(o)&&!(c.x>=x&&c.x<=x+16&&c.y>=y&&c.y<=y+16))side=c.y<y?'N':c.y>y+16?'S':c.x<x?'W':'E';
        if(Math.hypot(c.x-last[0],c.y-last[1])>24*h+1e-6)err.push('jump');if(!good(o))err.push('off the floor');if(all('lettuce')!==8)err.push('crops');last=[c.x,c.y];}
      if(side!==d)err.push('left '+side);if(box.items.lettuce!==8)err.push('not brought in');if(t>10.5)err.push(t.toFixed(1)+' s');if(Math.abs(e-t*3/60)>h*3/60+1e-6)err.push(e.toFixed(2)+' kWh in '+t.toFixed(1)+' s');slow=Math.max(slow,t);n++;
      if(err.length)bad.push([a,b,d,...new Set(err)].join(' '));}return {n,bad,slow}`);
    ok(`${name}: from all 16 offsets a trip in each direction, without a jump, for 3 kW and with every crop`, [r.n, r.bad], [64, []]); console.log(`     the longest one: ${r.slow.toFixed(1)} s`);
  }
  await base({}, { rooms: NINE, lock: [6, 4, 'W'], more: `S.objs=[];${chest(11, X0 + 96, Y0 + 96)}${dock(9, X0 + 76, Y0 + 76)}${dock(13, X0 + 108, Y0 + 76)}${picker(10, X0 + 76, Y0 + 8, { lettuce: 24 })}Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 156}});` });
  ok('two docks at offset 4,4 share the work and neither holds up the other', await cart(`${RIM}const b=W.obj('g13');let bad=0,both=0;go(40,{h:1/60,stop:()=>box.items.lettuce===24&&C.cartHome(o)&&C.cartHome(b),each:()=>{if(!good(o)||!good(b)||all('lettuce')!==24)bad++;if(!C.cartHome(o)&&!C.cartHome(b))both++;}});return [bad,both>0,box.items.lettuce,C.cartHome(o),C.cartHome(b)]`), [0, true, 24, true, true]);
  await base({ lettuce: 8 }, { rooms: NINE, lock: [6, 4, 'W'], more: `S.objs=[];${chest(11, X0 + 96, Y0 + 96)}${dock(9, X0 + 76, Y0 + 76)}${picker(10, X0 + 76, Y0 + 8, { lettuce: 8 })}` });
  ok('only its own rim counts as dock: under a pot against the dock it is pushed aside to free floor', await cart(`${RIM}const r=[];for(const [x,y,u,v] of [[84,92,84,94],[84,68,84,70],[92,76,94,78],[68,76,70,78]]){S.objs=S.objs.filter(q=>q.id<40);S.objs.push({id:40,k:'pot',x:${X0}+x,y:${Y0}+y,w:8,h:8,plot:{c:null,g:0,m:0}});W.relayout();Object.assign(o.cart,{do:'home',x:${X0}+u,y:${Y0}+v});const s=!!W.solidAt(o.cart.x,o.cart.y);go(.05,{power:0});r.push([s,legal(o)&&!W.solidAt(o.cart.x,o.cart.y)]);}return r`), Array(4).fill([true, true]));

  // ---- one move right after another ----
  // a row of pots with two gaps. A pot goes into the gap the rover is heading for, and the next thing is picked up before any time has passed
  const gaps = `for(const i of [0,1,3,4,6])S.objs.push({id:40+i,k:'pot',x:${EX - 8},y:${Y0}+i*8,w:8,h:8,plot:{c:null,g:0,m:0}});S.objs.push({id:50,k:'pot',x:${X0 + 40},y:${Y0 + 40},w:8,h:8,plot:{c:null,g:0,m:0}},{id:51,k:'pot',x:${EX + 40},y:${Y0 + 44},w:8,h:8,plot:{c:null,g:0,m:0}});S.nid=60;W.relayout();`;
  for (const [name, next, end] of [['Move on something else', `I.startMove('g51');I.dragItem(gm.arrD.x+4,gm.arrD.y);`, 'false'], ['a new pot from the backpack', `S.bag.pot=1;I.startPlace('pot');`, 'false'], ['a window from the backpack', `S.bag.window=1;I.startPlace('window');`, 'false'], ['Move, and Move again without an answer', `I.startMove('g51');I.dragItem(gm.arrD.x+4,gm.arrD.y);I.startMove('g50');`, 'true']]) {
    await base({ lettuce: 8 }, { more: gaps });
    ok(`the gap ahead is closed, then ${name}: the rover takes the other gap at once`, await cart(`${RIM}go(20,{stop:()=>o.cart.do==='go'&&o.cart.x>o.x+18});const a=[o.cart.x<${EX - 8},put('g50',${EX - 8},${Y0 + 16})];${next}a.push(!!gm.arr);let bad=0;go(30,{stop:()=>box.items.lettuce,each:()=>{if(!legal(o))bad++;}});a.push(!!gm.arr,bad,box.items.lettuce);I.endMove(${end});return a`), [true, true, true, true, 0, 8]);
  }

  // ---- the window ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    // Two deep beds leave just one cell across. Follow the real trip in both directions.
    await base({ lettuce: 5, tomato: 3 }, { more:
      plant(30,'deepbed',X0+32,Y0+8,false)+plant(31,'deepbed',X0+32,Y0+32,false)+
      plant(32,'slim',X0+72,Y0+24,false)+`M.P.x=${X0+12};M.P.y=${Y0+46};` });
    const view = async (name, step) => {
      const state = await cart(`${step}
        gm.panned=true;gm.camX=o.cart.x-gm.VW/2;gm.camY=o.cart.y-gm.VH/2-12;
        (await import('/js/render.js')).draw();
        const s=C.cartState(o);
        return [o.cart.h,C.cartLoad(o),s.moving,s.blocked,s.blackout,o.cart.y-${Y0}]`);
      await shot(`lane-${who}-${name}`);
      return state;
    };
    ok(`${who}: empty between beds`, await view('empty',`go(10,{stop:()=>o.cart.x>=${X0+44}});`),[0,0,true,false,false,28]);
    ok(`${who}: turns north toward picker`, (await view('turn',`go(10,{stop:()=>o.cart.h===3});`)).slice(0,3),[3,0,true]);
    ok(`${who}: full between beds`, await view('full',`go(20,{stop:()=>C.cartLoad(o)&&o.cart.x<=${X0+44}});`),[2,8,true,false,false,28]);
    ok(`${who}: power cut`, await view('blackout','go(1,{power:0});'),[2,8,false,false,true,28]);
    ok(`${who}: blocked with cargo`, (await view('blocked',`${wallAt(X0+24)}go(1);`)).slice(1,5),[8,false,true,false]);
    await base({}, { items: { iron: 512 }, dockMore: `,items:{lettuce:3,potato:2}` }); await press('g9', finger); await shot(`window-${who}`);
    ok(`${who}: a press on the dock opens its window`, [await ev(`return [document.querySelector('#machine').classList.contains('on'),document.querySelector('#mtitle').textContent]`), /The chest is full.*On board 5\/8.*unloads into: small chest/i.test((await text('#mstat')) + (await text('#minv')) + (await text('#mout')))], [[true, 'Farm rover #9'], true]);
    await hit('#machine [data-x="xoutbag"]'); ok('Take all gives you the crops', await cart(`return [full(o.items),full(S.bag)]`), [{}, { lettuce: 3, potato: 2 }]);
    if (!finger) { await cart(`o.items={lettuce:4};U.hud()`); await click('#machine [data-cell="xmo9,0,0"]', { modifiers: 8 }); const a = await cart(`return [full(o.items),S.bag.lettuce]`); await click('#machine [data-box="bag"] .it[aria-label^="Lettuce"]', { modifiers: 8 }); ok('Shift-click takes crops out, and nothing goes in by hand', [a, await cart(`return full(o.items)`)], [[{}, 7], {}]); }
    await ev(`U.panel(null)`);
    await base({ lettuce: 8 }); await cart(`go(60,{stop:()=>C.cartLoad(o)});gm.xmId=9;Object.assign(M.P,{x:o.x+24,y:o.y+8,path:[]});U.panel('machine');U.hud()`); await shot(`road-${who}`);
    ok('on the road the window only names the crops', [/8 lettuce/.test(await text('#minv')), await cart(`U.doX('xoutbag');return [!document.querySelector('#machine [data-x="xoutbag"]'),C.cartLoad(o),S.bag.lettuce||0]`)], [true, [true, 8, 0]]); await ev(`U.panel(null)`);
    const q = await cart(`gm.panned=true;gm.camX=o.cart.x-gm.VW/2;gm.camY=o.cart.y-gm.VH/2;return I.pick(o.cart.x,o.cart.y)?.o?.id`); ok('a press on the rover itself is a press on its dock', q, 9);
  }
  await screen(1440, 900, false); await zoom(2);
  await base({}, { items: { iron: 512 }, dockMore: `,items:{lettuce:5}` }); ok('crops in your hand are not unloaded twice', await cart(`gm.xmId=9;Object.assign(M.P,{x:o.x+24,y:o.y+8});go(.1);U.panel('machine');U.clickCell('xmo9',0,0,false);const n=gm.hand?.n;box.items={};go(3);U.hud();U.clickCell('bag',0,0,false);U.panel(null);return [n,all('lettuce'),o.items.lettuce||0,box.items.lettuce]`), [5, 5, 0, 5]);

  // ---- saving ----
  for (const at of ['go', 'load', 'home']) {
    await base({ lettuce: 20 }); await cart(`go(60,{stop:()=>o.cart.do==='${at}'&&(o.cart.t>1||'${at}'!=='load')&&(o.cart.x>o.x+30)});const n=JSON.stringify(o.cart);S.st.mark=n;S.last=Date.now()`); await reload();
    ok(`a reload while it is at "${at}" goes on from the same place`, await cart(`const a=JSON.parse(S.st.mark),near=Math.hypot(a.x-o.cart.x,a.y-o.cart.y)<=60,n=all('lettuce');go(40,{stop:()=>box.items.lettuce>=8});return [S.v,near,n,all('lettuce'),box.items.lettuce>=8]`), [7, true, 20, 20, true]);
  }
  const clean = o => ev(`const f=V.fresh();f.objs=[{id:9,k:'farmcart',x:0,y:0,...${o}}];const g=V.merge(JSON.parse(JSON.stringify(f))).objs[0];return [g.w,g.h,g.items,g.itemList,g.cart]`), DOCKED = { x: 0, y: 0, h: 1, do: 'dock', to: null, t: 0 };
  ok('damaged fields are repaired', [await clean(`{w:99,items:{lettuce:3.9,potato:1e9,iron:5,constructor:4,herbs:-2},itemList:[null,{k:'iron'},{k:'potato',n:5,x:0,y:0}],cart:{x:'a',y:3,do:'go'}}`), await clean(`{items:[4],itemList:'no',cart:null}`), await clean(`{cart:{x:5,y:6,h:9,do:'home',to:'g3',t:-4}}`), await clean(`{cart:{do:'fly',x:1e99,y:0,t:7}}`)],
    [[16, 16, { lettuce: 3, potato: 5 }, [{ k: 'potato', n: 5, x: 0, y: 0 }], DOCKED], [16, 16, {}, [], DOCKED], [16, 16, {}, [], { x: 5, y: 6, h: 1, do: 'home', to: null, t: 0 }], [16, 16, {}, [], DOCKED]]);
  ok('the old rover is still taken out of a save, and the new one stays', await ev(`const f=V.fresh();f.up={rover:1,seeder:1};f.tech={rover:1,farmcart:1};f.bag={hangar:1,farmcart:2};f.rv={cargo:3};f.auto=1;f.objs=[{id:9,k:'farmcart',x:0,y:0,items:{lettuce:2}}];const s=V.merge(JSON.parse(JSON.stringify(f)));return [s.up,s.tech,s.bag,s.rv??null,s.auto??null,s.objs[0].items]`), [{}, { farmcart: 1 }, { farmcart: 2 }, null, null, { lettuce: 2 }]);
  await base({ lettuce: 8 }); ok('a rover outside the base in a damaged save is put back on its dock with its crops', await cart(`Object.assign(o.cart,{do:'home',x:${X0 - 300},y:${Y0}});o.items={potato:2};go(.05);const a=[C.cartHome(o)||C.cartLoad(o),o.cart.x===o.x+8];go(3);return [a,box.items.potato]`), [[true, true], 2]);
  ok('its crops count as things you have, and it is no processor', await cart(`o.items={grapes:3};const L=await import('/js/mach-link.js'),X=await import('/js/machines.js');return [D.made('grapes'),L.canLink('g9'),X.isXMach(o),X.procs().includes('farmcart')]`), [3, false, false, false]);

  // ---- eight hours, at home and away ----
  // two pickers with 12 pots each in the east, the dock in the west with a silo. Always watered, with enough power
  const big = `S.objs=S.objs.filter(q=>q.id===9);${chest(11, DX0, Y0 + 8, {}, 'silo')}${chest(13, DX0, Y0 + 44, {}, 'silo')}Object.assign(S.objs.find(q=>q.id===9),{x:${DX0},y:${Y0 + 24}});${picker(10, EX + 12, Y0 + 24)}${picker(12, EX + 68, Y0 + 24)}
    for(let i=0;i<24;i++)S.objs.push({id:100+i,k:'pot',x:${EX + 4}+(i%12)*8,y:${Y0 + 8}+(i/12|0)*36,w:8,h:8,plot:{c:'herbs',g:0,m:1,h:1}});for(const q of S.objs)if(q.plot)Object.defineProperty(q.plot,'m',{get:()=>1,set(){},enumerable:true});
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0}+i*30,y:${Y0 + 80},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}S.nid=400;W.relayout();S.t=60;S.st.harvest=0;`;
  const farm8 = () => base({}, { rooms: [[6, 4], [7, 4], [8, 4]], more: big });
  await farm8(); await shot('eight');
  const live8 = await cart(`let bad=0;for(let i=0;i<288000;i++){S.bar=S.air=1;M.sim(.1);if(i%50===0&&(!legal(o)||all('herbs')!==S.st.harvest||C.cartLoad(o)>8))bad++;}return {bad,got:S.st.harvest,box:box.items.herbs+(W.obj('g13').items.herbs||0)}`);
  await farm8(); const away8 = await cart(`const t=performance.now();M.catchUp(28800);return {ms:performance.now()-t,got:S.st.harvest,box:box.items.herbs+(W.obj('g13').items.herbs||0),whole:all('herbs')===S.st.harvest,legal:legal(o),parts:gm.parts.length}`);
  await farm8(); await ev(`S.objs=S.objs.filter(q=>q.id!==9);W.relayout()`); const bare = await ev(`const t=performance.now();M.catchUp(28800);return performance.now()-t`);
  console.log(`     8 hours: at home ${live8.box} of ${live8.got} brought in; away ${away8.box} of ${away8.got}, in ${Math.round(away8.ms)} ms (${Math.round(bare)} ms without a rover)`);
  ok('8 hours at home: always on the floor, never more than 8, and every harvested crop is somewhere', live8.bad, 0);
  ok('8 hours away: nothing lost, and as much brought in within 2%', [away8.whole, away8.legal, live8.box > 500, Math.abs(away8.box / live8.box - 1) < .02], [true, true, true, true]);
  ok('worked out in under 3 seconds', away8.ms < 3000);
  await base({ lettuce: 20 }); ok('away without power it stands still, and nothing moves', await cart(`S.power=S.core=0;M.catchUp(120);return [C.cartHome(o)||C.cartLoad(o)===0,box.items.lettuce||0,all('lettuce')]`), [true, 0, 20]);
  await base({ lettuce: 400 }, { rooms: U3, lock: [7, 5, 'S'], more: `for(let i=0;i<8;i++)S.objs.push({id:60+i,k:'farmcart',x:${X0 + 64}+i%4*20,y:${Y0 + 66}+(i/4|0)*20,w:16,h:16});S.objs.push({id:80,k:'silo',x:${X0 + 24},y:${Y0 + 90},w:22,h:14,items:{}});W.relayout();` }); const many = await cart(`const t=performance.now();for(let i=0;i<3600;i++){S.power=S.core=20;S.bar=S.air=1;M.sim(1);}return [(performance.now()-t)/3600,all('lettuce')]`); console.log(`     9 rovers: ${many[0].toFixed(3)} ms a step`); ok('nine rovers stay cheap', [many[0] < 1, many[1]], [true, 400]);

  // ---- in the large glass dome ----
  // The dome stands right against room 6,4, with its middle at CX, CY. The dock and its chest are in that room, a picker with a crop of its own is in every quarter
  const CX = X0 + 112, CY = Y0 + 56, D4 = [[7, 4, 'bigdome'], [8, 4, 'bigdome', 1], [8, 5, 'bigdome', 2], [7, 5, 'bigdome', 3]], DOME = [[6, 4], ...D4], CROP4 = ['lettuce', 'potato', 'herbs', 'carrot'];
  const SPOT4 = [[-32, -32], [16, -32], [16, 16], [-32, 16]].map(([x, y]) => [CX + x, CY + y]), pots = (id, l) => `for(const [i,[x,y]] of ${JSON.stringify(l)}.entries())S.objs.push({id:${id}+i,k:'pot',x,y,w:8,h:8,plot:{c:null,g:0,m:0,h:1}});W.relayout();`;
  const inDome = (l, more = '', o = {}) => base({}, { rooms: DOME, lock: [6, 4, 'S'], ...o, more: `S.objs=S.objs.filter(q=>q.id!==10);${l.map((q, i) => picker(20 + i, ...SPOT4[q], { [CROP4[q]]: 8 })).join('')}${more}` });
  const TRACK = `const total=()=>${JSON.stringify(CROP4)}.reduce((a,k)=>a+all(k),0),n0=total(),st={bad:0,far:0,quarters:new Set(),ew:0,ns:0,last:null};const watch=()=>{const {x,y}=o.cart;if(!legal(o)||total()!==n0||C.cartLoad(o)>8)st.bad++;if(x>${EX})st.quarters.add((x>${CX}?1:0)+(y>${CY}?2:0));if(st.last){const [u,v]=st.last;st.far=Math.max(st.far,Math.hypot(x-u,y-v));if(x>${EX}&&u>${EX}){if((x>${CX})!==(u>${CX}))st.ew++;if((y>${CY})!==(v>${CY}))st.ns++;}}st.last=[x,y];};`;
  await inDome([0, 1, 2, 3]); await zoom(3); await ev(`gm.panned=true;gm.camX=${CX - 30}-gm.VW/2;gm.camY=${CY}-gm.VH/2`); await shot('dome');
  const four = await cart(`${TRACK}const picked=S.objs.filter(q=>q.k==='picker').map(q=>W.fitsIn({...q},'g'+q.id));go(200,{stop:()=>['lettuce','potato','herbs','carrot'].every(k=>box.items[k]===8),each:watch});return [picked,st.bad,st.far<=24*.05+1e-6,[...st.quarters].sort(),st.ew>=4,st.ns>=4,full(box.items)]`);
  ok('a picker in every quarter: all are emptied, over both seams, always on the floor inside the glass and without loss', four, [[true, true, true, true], 0, true, [0, 1, 2, 3], true, true, { lettuce: 8, potato: 8, herbs: 8, carrot: 8 }]);
  await inDome([2], `S.objs.find(q=>q.id===9).x=${CX - 24};S.objs.find(q=>q.id===9).y=${CY - 24};Object.assign(S.objs.find(q=>q.id===11),{x:${CX - 24},y:${CY - 38}});W.relayout();`);
  ok('the dock can stand in the dome too, and the rover crosses to the opposite quarter and back', await cart(`${TRACK}const fit=[o,box].map(q=>W.fitsIn({...q},'g'+q.id));go(60,{stop:()=>box.items.herbs===8,each:watch});return [fit,st.bad,st.ew>1,st.ns>1,box.items.herbs]`), [[true, true], 0, true, true, 8]);

  // a wall of pots on both sides of the seam, with one gap of a single cell: a narrow aisle through it. rows: where the gaps are
  const rowsY = [-40, -32, -24, -16, -8, 0, 8, 16, 24, 32], seam = (...gaps) => pots(60, rowsY.filter(y => !gaps.includes(y)).flatMap(y => [[CX - 8, CY + y], [CX, CY + y]]).concat([[CX - 8, CY - 48], [CX, CY - 48], [CX - 8, CY + 40], [CX, CY + 40]]));
  const shut = pots(90, [[CX - 8, CY], [CX, CY]]), gap = y => `S.objs=S.objs.filter(q=>q.k!=='pot'||q.y!==${CY + y});W.relayout();`;
  await inDome([1], seam(0)); await ev(`gm.panned=true;gm.camX=${CX - 30}-gm.VW/2;gm.camY=${CY}-gm.VH/2`); await shot('dome-aisle');
  ok('an aisle of one cell over the seam between two quarters: there and back through the middle of it', await cart(`${TRACK}const ys=new Set();go(60,{stop:()=>box.items.potato===8,each:()=>{watch();if(Math.abs(o.cart.x-${CX})<=8)ys.add(o.cart.y);}});return [st.bad,[...ys],st.ew,box.items.potato]`), [0, [CY + 4], 2, 8]);
  await inDome([1], seam(0));
  ok('the aisle closes behind it: it stands still with its crops and no power, then takes the new gap elsewhere', await cart(`${TRACK}go(60,{stop:()=>o.cart.do==='home'&&C.cartLoad(o),each:watch});${shut}const at=[o.cart.x,o.cart.y];go(40,{each:watch});const a=[C.cartLoad(o),C.cartText(o),kw(),at[0]===o.cart.x&&at[1]===o.cart.y,total()];${gap(-24)}const ys=new Set();go(60,{stop:()=>box.items.potato,each:()=>{watch();if(Math.abs(o.cart.x-${CX})<=8)ys.add(o.cart.y);}});return [a,st.bad,[...ys],box.items.potato]`), [[8, 'The way is blocked', 0, true, 8], 0, [CY - 20], 8]);
  await inDome([1], seam(0));
  ok('pots put in the aisle while it is in there push it out, and it goes round by another gap', await cart(`${TRACK}go(60,{stop:()=>o.cart.do==='home'&&C.cartLoad(o)&&o.cart.x<=${CX + 2},each:watch});${gap(-24)}${shut}go(.05);const a=[legal(o),C.cartLoad(o),Math.hypot(o.cart.x-${CX},o.cart.y-${CY + 4})<=17];go(60,{stop:()=>box.items.potato,each:watch});return [a,st.bad,box.items.potato]`), [[true, 8, true], 0, 8]);
  await inDome([2]); ok('the chest fills up on the way: it waits at home with its crops until there is room', await cart(`${TRACK}go(60,{stop:()=>C.cartLoad(o),each:watch});box.items={iron:512};go(40,{each:watch});const a=[C.cartHome(o),C.cartLoad(o),C.cartText(o),kw()];box.items={};go(3,{each:watch});return [a,st.bad,box.items.herbs]`), [[true, 8, 'The chest is full', 0], 0, 8]);
  await inDome([1]); ok('no quarter can be picked up while the rover is in the dome', await cart(`S.objs=S.objs.filter(q=>q.k!=='picker');W.relayout();const l=${JSON.stringify(D4)}.map(([x,y])=>'room:'+x+','+y),r=[];for(const [x,y] of [[-20,-20],[20,-20],[20,20],[-20,20]]){Object.assign(o.cart,{do:'home',x:${CX}+x,y:${CY}+y});r.push(l.every(i=>U.deconWhy(i)==='Wait until the farm rover has left this room'));}return r`), [true, true, true, true]);

  // the round wall gives floor away again when what hangs on it, or the room behind a doorway, is taken off
  const nook = (what, undo, x, y, more = '') => inDome([], more).then(() => cart(`${what}W.relayout();Object.assign(o.cart,{do:'home',x:${x},y:${y}});o.items={lettuce:5};const was=W.inRoom(o.cart.x,o.cart.y)&&legal(o);go(.05,{power:0});const stood=o.cart.x===${x}&&o.cart.y===${y};${undo}W.relayout();go(.05,{power:0});const d=Math.hypot(o.cart.x-${x},o.cart.y-${y});const a=[was,stood,C.cartHome(o),legal(o),d>0&&d<=24,C.cartLoad(o)];go(30,{stop:()=>box.items.lettuce});return [...a,box.items.lettuce]`));
  ok('a window taken off beside the rover: it moves in a step, not back to its dock', await nook(`S.wall=[{id:70,k:'window',at:[8,4,'N']}];W.remap();`, `S.wall=[];W.remap();`, EX + 84, Y0 + 12), [true, true, false, true, true, 5, 5]);
  ok('the same for a doorway when the room behind it goes', await nook(`S.rooms.push([9,4]);W.remap();`, `const why=U.deconWhy('room:9,4');if(why)throw Error(why);S.rooms.pop();W.remap();`, EX + 108, Y0 + 28), [true, true, false, true, true, 5, 5]);

  for (const at of ['go', 'load', 'home']) {
    await inDome([2], seam(0)); await cart(`go(60,{stop:()=>o.cart.do==='${at}'&&(o.cart.t>1||'${at}'!=='load'&&Math.abs(o.cart.x-${CX})<1)});S.st.mark=JSON.stringify(o.cart);S.last=Date.now()`); await reload();
    ok(`a reload while it is at "${at}" in the dome: the same place, the same crops, and it goes on`, await cart(`const a=JSON.parse(S.st.mark),near=Math.hypot(a.x-o.cart.x,a.y-o.cart.y)<=60,n=all('herbs'),q=S.rooms.length;let bad=0;go(60,{stop:()=>box.items.herbs>=8,each:()=>{if(!legal(o))bad++;}});return [near,n,q,bad,all('herbs'),box.items.herbs]`), [true, 8, 5, 0, 8, 8]);
  }
  // a save that lost a quarter: what stands there and only stands indoors does not keep the dome from being whole
  await inDome([1]); const back = await cart(`const r=[];for(let i=0;i<4;i++)for(const k of ['xcompost','picker','sower','farmcart','watertray','gshelf','chest']){const d=JSON.parse(JSON.stringify(S)),x=${EX}+(i===1||i===2?64:28),y=${Y0}+(i>1?64:28);d.rooms.splice(1+i,1);d.objs.push({id:200,k,x,y,w:16,h:16,items:{lettuce:2},cart:{x:x+4,y:y+4,h:1,do:'home',to:null,t:0},plot:{c:null,g:0,m:0}});const g=V.merge(d),q=g.objs.find(t=>t.id===200);if(JSON.stringify(g.rooms.map(a=>a.slice(0,4)).sort())!==JSON.stringify(${JSON.stringify(DOME)}.sort())||g.fixes.length!==1||q.x!==x||q.y!==y||k==='farmcart'&&(q.items.lettuce!==2||q.cart.x!==x+4))r.push([i,k,g.rooms,g.fixes]);}return r`);
  ok('a lost quarter comes back around the farm machines that stand in it, and they keep their place and crops', back, []);
  await inDome([1]); ok('a dome that falls apart into greenhouse rooms leaves the rover where it is, and it brings its crops home', await cart(`go(60,{stop:()=>o.cart.do==='home'&&o.cart.x<${CX + 8}});const d=JSON.parse(JSON.stringify(S));d.rooms=d.rooms.filter(r=>r[3]!==2);d.objs.push({id:201,k:'solar',x:${CX + 14},y:${CY + 14},w:26,h:16,e:0,dust:0});const g=V.merge(d),was=[o.cart.x,o.cart.y];S.rooms=g.rooms;W.remap();W.relayout();go(.05,{power:0});const a=[g.rooms.filter(r=>r[2]==='green').length,was[0]===o.cart.x&&was[1]===o.cart.y,C.cartLoad(o)];go(30,{stop:()=>box.items.potato});return [a,box.items.potato]`), [[3, true, 8], 8]);

  // eight hours in the dome, at home and away: pots around three pickers, with a cross of two cells wide left free
  const herbs = []; for (let x = -40; x < 40; x += 8) for (let y = -40; y < 40; y += 8) if (Math.hypot(Math.abs(x + 4) + 4, Math.abs(y + 4) + 4) <= 48 && Math.abs(x + 4) > 4 && Math.abs(y + 4) > 4 && !(Math.abs(x + 4) < 16 && Math.abs(y + 4) > 12) && !(x < 0 && y < 0) && ![1, 2, 3].some(q => x + 8 > SPOT4[q][0] - CX && x < SPOT4[q][0] - CX + 16 && y + 8 > SPOT4[q][1] - CY && y < SPOT4[q][1] - CY + 16)) herbs.push([CX + x, CY + y]);
  const farmDome = () => inDome([1, 2, 3], `for(const q of S.objs)if(q.k==='picker')q.out={};S.objs=S.objs.filter(q=>q.id!==11);${chest(11, DX0, Y0 + 8, {}, 'silo')}${chest(13, DX0, Y0 + 44, {}, 'silo')}Object.assign(S.objs.find(q=>q.id===9),{x:${DX0},y:${Y0 + 24}});${pots(100, herbs)}for(const q of S.objs)if(q.k==='pot')q.plot=Object.defineProperty({c:'herbs',g:0,m:1,h:1},'m',{get:()=>1,set(){},enumerable:true});
    for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0}+i*30,y:${Y0 + 130},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}S.nid=400;W.relayout();S.t=60;S.st.harvest=0;`, { rooms: [[5, 4], ...DOME], lock: [5, 4, 'W'] });
  await farmDome(); await ev(`gm.panned=true;gm.camX=${CX - 30}-gm.VW/2;gm.camY=${CY}-gm.VH/2`); await shot('dome-eight');
  const domeLive = await cart(`let bad=0;for(let i=0;i<288000;i++){S.bar=S.air=1;M.sim(.1);if(i%50===0&&(!legal(o)||all('herbs')!==S.st.harvest||C.cartLoad(o)>8))bad++;}return {bad,got:S.st.harvest,box:box.items.herbs+(W.obj('g13').items.herbs||0)}`);
  await farmDome(); const domeAway = await cart(`const t=performance.now();M.catchUp(28800);return {ms:performance.now()-t,bad:(all('herbs')!==S.st.harvest)+!legal(o),got:S.st.harvest,box:box.items.herbs+(W.obj('g13').items.herbs||0)}`);
  console.log(`     8 hours in the dome, ${herbs.length} pots: at home ${domeLive.box} of ${domeLive.got} brought in; away ${domeAway.box} of ${domeAway.got}, in ${Math.round(domeAway.ms)} ms`);
  ok('8 hours in the dome, at home and away: nothing lost, never off the floor, and as much brought in within 2%', [domeLive.bad, domeAway.bad, domeLive.box > 500, Math.abs(domeAway.box / domeLive.box - 1) < .02], [0, 0, true, true]);

  // the research tree on a phone, upright and on its side: the rover opens and names both things it needs
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
    await screen(w, h, true); await base(); await ev(`gm.touchy=true;S.tech={beds:1};S.up.lab=1;S.off.lab=0;S.pos.lab=[${X0 + 8},${Y0 + 38}];W.applyPos();W.relayout();S.bag={sci3:5,sci4:5};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');if(!U.isOn('tech'))U.panel('tech');const R=await import('/js/tree.js');R.closePop();R.treeZoom(.01);R.treeZoom(9);document.querySelector('.tn[data-t="farmcart"]').click();U.hud()`); await sleep(80); await shot(`tree-${w}x${h}`);
    ok(`${w} by ${h}: the tree shows the rover after the sower and the dome, with a line from each, and before the Farm computer`, await ev(`const p=document.querySelector('#techinfo'),r=p.getBoundingClientRect(),b=document.querySelector('#treebox').getBoundingClientRect();return [gm.tsel,[...p.querySelectorAll('.tls [data-t]')].map(e=>e.dataset.t).sort(),[...document.querySelectorAll('#tree path')].map(e=>e.dataset.e).filter(e=>e.endsWith('>farmcart')).sort(),p.querySelector('.go').disabled,r.left>=b.left&&r.right<=b.right&&r.top>=b.top&&r.bottom<=b.bottom]`), ['farmcart', ['bigdome', 'farmpc', 'sower'], ['bigdome>farmcart', 'sower>farmcart'], true, true]);
    if (w === 390) { await tap('#techinfo [data-t="bigdome"]'); ok('a tap on the dome goes there', await ev(`return gm.tsel`), 'bigdome'); }
    await ev(`(await import('/js/tree.js')).closePop();U.panel(null);S.up.lab=0;S.off.lab=1;W.relayout()`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- picture and words ----
  await base({ lettuce: 5, tomato: 3 }); ok('the picture is told the heading and the colours of what is on board', await cart(`go(60,{stop:()=>C.cartLoad(o)&&o.cart.do==='home'&&o.cart.h===2});const s=C.cartState(o),l=C.cargoHues(o);return [o.cart.h,s.moving,s.docked,s.blocked,l.length,new Set(l).size]`), [2, true, false, false, 8, 2]);
  await ev(`gm.panned=true;const o=W.obj('g9');gm.camX=o.cart.x-gm.VW/2;gm.camY=o.cart.y-gm.VH/2;(await import('/js/render.js')).draw()`); await shot('driving');
  await base({ lettuce: 8 }); await ev(`S.power=S.core=20;M.sim(.05);U.panel('power')`); ok('the power window names it', /Farm rovers.*3/.test(await text('#pinfo'))); await ev(`U.panel(null)`);
  for (const [w, h] of [[1440, 900], [390, 844], [844, 390], [320, 568]]) {
    const finger = w < 1000; await screen(w, h, finger); await zoom(finger ? 1.6 : 2);
    await base({}, { items: { iron: 512 }, dockMore: `,items:{lettuce:5,strawberry:3}` }); await ev(`gm.xmId=9;gm.touchy=${finger};Object.assign(M.P,{x:${DX0 + 24},y:${DY0 + 8}});M.sim(.05);U.panel('machine');U.hud()`); await sleep(80); await shot(`fit-${w}x${h}`);
    ok(`${w} by ${h}: the window fits`, await ev(`const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('#minv .cap button')];return [r.left>=0,r.right<=innerWidth+1,r.bottom<=innerHeight+1,p.scrollWidth<=p.clientWidth+1,b.length>=1]`), [true, true, true, true, true]); await ev(`U.panel(null)`);
  }
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await base({ lettuce: 20 }, { items: { iron: 512 }, more: `S.les.farmcart=2;` }); await menu('g9', finger); await shot(`menu-${who}`);
    ok(`${who}: its menu says what it does`, await ev(`const r=Object.fromEntries(U.statsOf('g9').rows),b=document.querySelector('#ctx').getBoundingClientRect();return [r.Status,r['On board'],r['Chests beside the dock'],r.Uses.replace(/<[^>]*>/g,''),b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight]`), ['The chest is full', 'Nothing', 1, '0 W', true]);
    await ev(`U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='farm rover';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:rec:farmcart"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok('Field Guide: the recipe tells load, speed and power', [t.includes('8 crops a trip'), t.includes('24 steps a second'), t.includes('3 kW'), /undefined|NaN|[{}|]/.test(t), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:farmcart"]')`)], [true, true, true, false, true]);
    await hit('#helppage [data-x="fg:go:les:farmcart"]'); const l = await text('#helppage'); ok('its lesson has words for this device and counts as read', [l.includes(finger ? 'Tap the dock' : 'Click the dock'), await ev(`return S.les.farmcart`)], [true, 1]);
    await ev(`U.doX('fg:go:how:Farm rover',1);U.hud()`); const h = await text('#helppage'); await shot(`how-${who}`); ok('and there is a page about how it works', [h.includes('Way blocked?'), h.includes('Which chest?'), /undefined|NaN|[{}|]/.test(h)], [true, true, false]); await ev(`U.panel(null)`);
  }

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
