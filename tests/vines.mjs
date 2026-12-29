// Tomatoes, grapes and the plant support, in headless Chromium: both optional projects, every soil, putting the support up and taking it down, moving, picking up, what is saved, trade, words and pictures, by mouse and finger.
// node tests/vines.mjs [screenshot folder]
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

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- the numbers and the projects ----
  ok('they are the sixth and seventh crop, so the older ones keep their keys', await ev(`const B=await import('/js/seed-bar.js');return D.KEYS.map(k=>k+B.seedKey(k)).join(' ')`), 'lettuce1 potato2 strawberry3 herbs4 carrot5 tomato6 grapes7 wheat8 apple9');
  ok('price, sale, first harvest and every next one', await ev(`return ['tomato','grapes'].map(k=>{const c=D.CROPS[k];return [c.cost,c.sell,c.time,c.again];})`), [[15, 26, 240, 240], [40, 72, 600, 480]]);
  ok('Tomatoes is Tier 2 after Potatoes, Grapes is Tier 3 after Tomatoes and Strawberries, 4 packs of each kind', await ev(`return ['tomato','grapes'].map(k=>[D.TECH[k][0],D.TECH[k][1],D.TECH[k][3],D.costOf(k),D.TECH[k][5]])`), [['Farming', 2, ['potato'], { sci1: 4, sci2: 4 }, 'Tomatoes'], ['Farming', 3, ['tomato', 'strawberry'], { sci2: 4, sci3: 4 }, 'Grapes']]);
  ok('both are optional: nothing else asks for them', await ev(`const G=await import('/js/guide.js'),V2=['tomato','grapes','support'];return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].some(n=>V2.includes(n))),Object.keys(D.GATE).filter(k=>D.gatesOf(k).some(n=>V2.includes(n))),D.RECIPES.filter(r=>r[3].some(c=>V2.some(k=>c[k]))).length,G.MI.filter(m=>/tomato|grape|plant support/i.test(m.map(String).join())).length]`), [['grapes'], ['support'], 0, 0]);
  ok('a support costs 1 iron plate and 1 copper ingot, and Build does not list it', await ev(`return [D.RECIPES.find(r=>r[0]==='support')[3],D.canPlace('support'),D.dim('support'),D.maxN('support','bag')]`), [[{ ironbar: 1, copperbar: 1 }], false, [1, 1], 8]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `S.up.tomato=S.up.grapes=0;S.tech={beds:1};S.res=null;S.les={};S.seed='lettuce';S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];delete S.up.aicomp;S.aiSide='right';W.applyPos();W.relayout();S.bag={sci1:4,sci2:8,sci3:4};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech');`);
    const pickTech = k => ev(`gm.tsel='${k}';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="${k}"]').click()`).then(() => sleep(80));
    await pickTech('tomato'); ok(`${who}: Tomatoes waits for Potatoes`, await ev(`return [document.querySelector('#techinfo .go').disabled,D.known('tomato'),D.known('support')]`), [true, false, false]);
    await ev(`S.tech.potato=1;U.hud()`); await sleep(50); await shot(`tree-tomato-${who}`); await hit('#techinfo .go');
    ok('the basic bench studies it for 9 kW', await ev(`S.power=S.core=20;gm.cut=false;M.sim(.05);return [!!S.up.aicomp,Math.round(gm.draws.lab*6000)/100]`), [false, 9]);
    ok('it takes 4 field and 4 tech packs, and brings seed and support', await ev(`const a=[S.res.id,S.bag.sci1,S.bag.sci2];for(let i=0;i<33*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.up.tomato,D.known('support'),S.seed,S.les.support]`), ['tomato', 0, 4, 1, true, 'lettuce', 2]);
    await pickTech('grapes'); ok('Grapes also waits for Strawberries', await ev(`const g=document.querySelector('#techinfo .go').disabled;S.tech.strawberry=1;U.hud();return g`)); await sleep(50);
    ok('and for the AI computer: on the basic bench no packs are taken', await ev(`U.doX('res:grapes');U.hud();const e=document.querySelector('#techinfo');return [e.querySelector('.go').disabled,/Needs the advanced bench/.test(e.textContent),S.res,S.bag.sci2,S.bag.sci3]`), [true, true, null, 4, 4]); await shot(`tree-grapes-locked-${who}`);
    await ev(`S.bag.aicomp=1;U.doX('bench:right');U.hud()`); await sleep(50); await pickTech('grapes'); await shot(`tree-grapes-${who}`); await hit('#techinfo .go');
    ok('with the computer it runs for 30 kW', await ev(`S.power=S.core=20;gm.cut=false;M.sim(.05);return [S.up.aicomp,S.bag.aicomp||0,Math.round(gm.draws.lab*6000)/100]`), [1, 0, 30]);
    ok('it takes 4 tech and 4 advanced packs', await ev(`const a=[S.res.id,S.bag.sci2,S.bag.sci3];for(let i=0;i<33*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.up.grapes,S.seed]`), ['grapes', 0, 0, 1, 'lettuce']);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('without them every other project can still be studied', await ev(`const done={};for(let i=0;i<99;i++)for(const k in D.TECH)if(k!=='tomato'&&D.TECH[k][3].every(n=>done[n]))done[k]=1;return Object.keys(D.TECH).filter(k=>!done[k])`), ['tomato', 'grapes']);
  ok('the printer makes a support for exactly its price', await ev(`S.up.printer=1;delete S.off.print;S.mat={ironbar:1,copperbar:1};S.job=null;gm.st='base';W.relayout();M.craft('support');for(let i=0;i<10*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.support,Object.values(S.mat).filter(Boolean)]`), [1, []]);

  // ---- putting it up and taking it down ----
  const total = () => ev(`return D.made('support')`), bag = () => ev(`return S.bag.support||0`), held = async i => (await plot(i)).s ?? 0, box = id => ev(`const r=W.item('${id}');return [r.x,r.y,r.w,r.h]`);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    for (const [i, id, name] of PLACES) {
      await garden({}, `gm.touchy=${finger};S.bag={support:2}`); const was = await box(id);
      await menu(id, finger); if (i === 0) await shot(`menu-${who}`); await hit('#ctx [data-cmd="propUp"]'); await done();
      const r = [[await held(i), await bag(), await total()]];
      await menu(id, finger); r.push((await text('#cstat')).includes('For tomatoes and grapes')); await hit('#ctx [data-cmd="propDown"]'); await done();
      ok(`${who}, ${name}: Add support and Take support move one piece, and it takes no floor`, [...r, [await held(i), await bag(), await total()], await box(id)], [[1, 1, 2], true, [0, 2, 2], was]);
    }
  }
  // ---- extra presses on those buttons ----
  // real presses on one point, at these moments (ms) after the first. Gives how many arrived, and whether each came within 400 ms of the one before
  const series = async (p, finger, times) => {
    await ev(`window.__down=[];window.__log??=(document.addEventListener('pointerdown',e=>window.__down.push(e.timeStamp),true),1)`);
    const t0 = performance.now();
    for (const [i, ms] of [0, ...times].entries()) {
      await sleep(Math.max(0, ms - (performance.now() - t0)));
      if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p, { clickCount: i + 1 }); await mouse('mouseReleased', p, { clickCount: i + 1 }); }
    }
    await sleep(40); return ev(`const d=window.__down;return [d.length,d.every((t,i)=>!i||t-d[i-1]<400)]`);
  };
  const jobs = () => ev(`return [M.P.cur,...M.P.queue].filter(Boolean).map(t=>t.k+' '+t.i)`), PROPS = [['propUp', 'g5', {}, 'Add support'], ['propDown', 'g5', { s: 1 }, 'Take support'], ['take', 'g5', {}, 'Pick up on a deep bed'], ['decon', 'p0', {}, 'Pick up on a garden bed']];
  for (const [who, w, h, z] of [['mouse', 1440, 900, 2], ['finger', 390, 844, 1.6], ['finger, on its side', 844, 390, 1.6]]) {
    const finger = who !== 'mouse'; await screen(w, h, finger); await zoom(z);
    // the menu is open, and an empty slim planter lies right behind the middle of its button. On a phone on its side the menu stands above the bed, or it would lie over the bar
    const ready = async (cmd, id, crop, more = '') => {
      await garden(crop, `gm.touchy=${finger};S.bag={support:1};S.seed='tomato';S.objs=S.objs.filter(o=>o.id!==4&&('g'+o.id==='${id}'||o.id===3));delete W.obj('g3').plot.s;W.relayout();${more}`);
      await menu(id, finger, h < 400); const p = await at(`#ctx [data-cmd="${cmd}"]`);
      await ev(`const r=document.querySelector('#c').getBoundingClientRect(),o=W.obj('g3');o.x=Math.round((${p.x}-r.left)/r.width*gm.VW+gm.camX-12);o.y=Math.round((${p.y}-r.top)/r.height*gm.VH+gm.camY-4);W.relayout()`);
      return { p, under: await ev(`const r=document.querySelector('#c').getBoundingClientRect();return [document.elementsFromPoint(${p.x},${p.y}).find(e=>!e.closest('#ctx')).id,I.pick((${p.x}-r.left)/r.width*gm.VW+gm.camX,(${p.y}-r.top)/r.height*gm.VH+gm.camY)?.i]`) };
    };
    const after = { propUp: () => held('g5'), propDown: async () => 1 - await held('g5'), take: () => ev(`return S.bag.deepbed||0`), decon: () => ev(`return S.bag.bed||0`) };
    for (const [cmd, id, crop, name] of PROPS) for (const times of [[110], [185, 373, 557, 745, 930]]) {
      const { p, under } = await ready(cmd, id, crop), seen = await series(p, finger, times), planned = await jobs(); await done();
      ok(`${who}, ${name}: ${times.length + 1} presses within ${times.at(-1)} ms do it once and leave the bed behind the button alone`, [under, seen, planned, await after[cmd](), (await plot('g3')).c, await ev(`return S.cr`)], [['c', 'g3'], [times.length + 1, true], [], 1, null, 200]);
      await sleep(PAUSE); await series(p, finger, []); const later = await jobs();
      ok('a later press there plants it as always', later, ['plot g3']);
    }
    // the action still waits for a walk
    { const { p } = await ready('propUp', 'g5', {}, `Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 44}});`), seen = await series(p, finger, [110, 295]), planned = await jobs(); await done();
      ok(`${who}, Add support from afar: more presses neither plant nor stop the walk`, [seen, planned, await held('g5'), (await plot('g3')).c, await ev(`return S.cr`)], [[3, true], ['use g5propUp'], 1, null, 200]); }
  }
  await screen(1440, 900, false); await zoom(2);
  await garden({}, `S.bag={support:1}`); await menu('g4'); ok('a pot does not offer it, and refuses it', [await ev(`const a=document.querySelectorAll('#ctx [data-cmd^="prop"]').length;U.hideCtx();U.use('g4','propUp');return a`), await held('g4'), await bag()], [0, 0, 1]);
  await garden(); await floats(); await menu('g5'); await click('#ctx [data-cmd="propUp"]'); await done(); ok('without one in the backpack nothing happens but a hint', [await held('g5'), (await floats()).some(t => t.includes('Print one first')), await total()], [0, true, 0]);
  await garden({}, `S.tech={beds:1}`); await menu('g5'); ok('before the project the menu does not mention it', await ev(`return document.querySelectorAll('#ctx [data-cmd^="prop"]').length`), 0); await ev(`U.hideCtx()`);
  await garden({}, `S.bag={support:2}`); ok('twice Add uses one, twice Take gives one back', await ev(`U.use('g5','propUp');U.use('g5','propUp');const a=[S.bag.support,D.made('support')];U.use('g5','propDown');U.use('g5','propDown');return [...a,S.bag.support,D.made('support')]`), [1, 2, 2, 2]);
  await garden({}, `S.bag={support:1};Object.assign(M.P,{x:${X0 + 12},y:${Y0 + 44}})`); await menu('g5'); await click('#ctx [data-cmd="propUp"]'); ok('from afar the astronaut walks over first', [await held('g5'), (await done(), await held('g5'))], [0, 1]);
  await garden({ c: 'grapes', g: .3, m: 1, s: 1 }, `S.bag={}`);
  ok('no taking it away while grapes grow, are ripe or bear again', await ev(`const p=W.obj('g5').plot,r=[];for(const o of [{g:.3},{g:1},{g:.2,n:2}]){Object.assign(p,o);U.use('g5','propDown');r.push(p.s,p.c);}return [...r,S.bag.support||0]`), [1, 'grapes', 1, 'grapes', 1, 'grapes', 0]);
  await ev(`Object.assign(W.obj('g5').plot,{g:.4,n:undefined});delete W.obj('g5').plot.n`); await menu('g5'); await shot('menu-grapes'); await click('#ctx [data-cmd="cropAsk"]'); ok('Clear asks first', (await ctxText()).startsWith('Clear this grape plant?')); await click('#ctx [data-cmd="cropYes"]'); await done();
  ok('and takes the vines but leaves the support, which then comes off', [(await plot('g5')).c, await held('g5'), await ev(`U.use('g5','propDown');return [W.obj('g5').plot.s??0,S.bag.support,D.made('support')]`)], [null, 1, [0, 1, 3]]);
  await garden({ x: 'grapes', s: 1 }); ok('withered vines do not hold it', await ev(`U.use('g5','propDown');return [W.obj('g5').plot.x,S.bag.support]`), ['grapes', 1]); await press('p0'); ok('clearing a withered bed leaves it', [(await plot(0)).x, await held(0)], [null, 1]);
  await garden({ c: 'tomato', g: .4, m: 1, s: 1 }); ok('a tomato lets go of it and keeps its growth', await ev(`U.use('g5','propDown');const p=W.obj('g5').plot;return [p.c,Math.round(p.g*100),p.s??0,S.bag.support]`), ['tomato', 40, 0, 1]);
  await garden({ s: 1 }, `S.bag={iron:32}`); await floats(); ok('a full backpack refuses it, and both sides stay as they were', [await ev(`U.use('g5','propDown');return [W.obj('g5').plot.s,S.bag]`), (await floats()).includes('No room in your backpack')], [[1, { iron: 32 }], true]);
  await garden({ s: 1 }, `S.bag={iron:24,support:7}`); ok('the last place in a stack is enough, the next one is refused', await ev(`U.use('g5','propDown');U.use('g3','propDown');return [W.obj('g5').plot.s??0,W.obj('g3').plot.s,S.bag.support,D.made('support')]`), [0, 1, 8, 10]);

  await garden({}, `S.objs.push({id:9,k:'chest',big:0,x:${X0 + 76},y:${Y0 + 24},w:8,h:8,e:0,dust:0,items:{}});S.nid=10;W.relayout();S.bag={support:1}`);
  ok('a support that is held while the astronaut puts it up is not there a second time', await ev(`U.panel('inv');S.inv=[];U.clickCell('bag',0,0);const h=gm.hand&&gm.hand.k;U.use('g5','propUp');U.clickCell('bag',1,0);U.hud();return [h,S.bag.support||0,W.obj('g5').plot.s,D.made('support')]`), ['support', 0, 1, 1]); await ev(`U.panel(null)`);

  // ---- picking up and moving the bed ----
  for (const [i, id, k, cmd] of [[0, 'p0', 'bed', 'decon'], ['g3', 'g3', 'slim', 'take'], ['g5', 'g5', 'deepbed', 'take']]) {
    await garden({ s: 1 }, `S.bag={iron:24}`); await floats();
    ok(`${k}: with room for one of the two nothing is picked up`, await ev(`U.use('${id}','${cmd}');return [!!W.item('${id}')&&(${i === 0}?W.owned('p0'):!!W.obj('${id}')),S.bag.${k}||0,S.bag.support||0,D.made('support')]`), [true, 0, 0, 3]); ok('and it says why', (await floats()).some(t => t.includes('support too')));
    ok('with room for both the two come along', await ev(`S.bag={iron:16};U.use('${id}','${cmd}');return [${i === 0}?W.owned('p0'):!!W.obj('${id}'),S.bag.${k},S.bag.support,D.made('support')]`), [false, 1, 1, 3]);
    await ev(`S.bag.iron=0;I.startPlace('${k}')`); await click('[data-mv="1"]'); await done();
    ok('and the bed that is placed again stands without one', await ev(`const p=${i === 0}?S.plots[0]:S.objs.at(-1).plot;return [p.s??0,S.bag.${k},S.bag.support,D.made('support')]`), [0, 0, 1, 3]);
  }
  await garden({ s: 1 }, `S.bag={}`); await ev(`U.use('p0','decon');I.startPlace('bed')`); await click('[data-mv="0"]'); ok('✕ on a bed that is placed again gives nothing extra', await ev(`return [S.bag.bed,S.bag.support,D.made('support'),D.made('bed')]`), [1, 1, 3, 1]);
  await garden({ c: 'grapes', g: 1, m: .5, s: 1 }); ok('no pick up while grapes grow', await ev(`U.use('g5','take');U.use('p0','decon');return [!!W.obj('g5'),W.owned('p0'),D.made('support')]`), [true, true, 3]);
  for (const id of ['p0', 'g3', 'g5']) {
    await garden({ c: 'grapes', g: .4, m: .7, s: 1 }, `S.off.p0=${id === 'p0' ? 0 : 1};if(!S.off.p0)delete S.off.p0;S.objs=S.objs.filter(o=>'g'+o.id==='${id}');W.relayout()`); const was = await box(id);
    ok(`${id}: vines and support turn and move along`, await ev(`I.startMove('${id}');I.dragItem(${X0 + 84},${Y0 + 24});I.turnNew();const good=gm.arrD.ok;I.endMove(true);const r=W.item('${id}'),p=(await import('/js/plots.js')).spot('${id}').p;return [good,r.w,r.h,p.c,Math.round(p.g*10),p.s]`), [true, was[3], was[2], 'grapes', 4, 1]);
    const now = await box(id); ok('✕ puts them back, also in a save made meanwhile', await ev(`I.startMove('${id}');I.turnNew();V.save();const t=JSON.parse(localStorage.moonfarm_1),p='${id}'==='p0'?t.plots[0]:t.objs[0].plot;I.endMove(false);const r=W.item('${id}');return [[r.x,r.y,r.w,r.h],p.c,p.s]`), [now, 'grapes', 1]);
  }

  // ---- planting, also from the queue ----
  await garden({}, `S.seed='grapes'`); await floats(); for (const id of ['p0', 'g3', 'g4', 'g5']) await press(id);
  ok('grapes are refused everywhere without a support, for no coins', [await ev(`return [S.plots[0].c,...S.objs.map(o=>o.plot.c),S.cr]`), await ev(`const Q=await import('/js/plots.js');return ['p0','g4'].map(i=>Q.cropWhy(Q.spot(i).t,'grapes'))`)], [[null, null, null, null, 200], ['Grapes need a plant support first', 'Grapes do not fit in a pot']]);
  await garden({ s: 1 }, `S.seed='grapes'`); ok('grapes that wait in the queue are not planted once the support is gone', await ev(`M.addTask({k:'plot',i:'g5'});M.addTask({k:'plot',i:'g3'});const n=M.P.queue.length;delete W.obj('g5').plot.s;S.bag.support=1;run(12,()=>!M.P.cur&&!M.P.queue.length);return [n,W.obj('g5').plot.c,W.obj('g3').plot.c,S.cr]`), [2, null, 'grapes', 160]);
  await garden({ s: 1 }, `S.seed='grapes'`); ok('nor when it goes in the last moment of planting', await ev(`M.addTask({k:'plot',i:'g5'});run(12,()=>M.P.cur&&M.P.need>0&&M.P.act>0);const busy=!!M.P.cur;delete W.obj('g5').plot.s;S.bag.support=1;run(12,()=>!M.P.cur&&!M.P.queue.length);return [busy,W.obj('g5').plot.c,S.cr]`), [true, null, 200]);
  await garden({}, `S.seed='grapes';S.bag={support:1}`); ok('a support that comes first in the queue is enough', await ev(`M.addTask({k:'use',id:'g5',cmd:'propUp',i:'g5propUp'});M.addTask({k:'plot',i:'g5'});run(20,()=>!M.P.cur&&!M.P.queue.length);return [W.obj('g5').plot.s,W.obj('g5').plot.c,S.cr]`), [1, 'grapes', 160]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    for (const [k, s, at, left] of [['tomato', 0, [...PLACES, ['g4', 'g4', 'pot']], 185], ['tomato', 1, PLACES, 185], ['grapes', 1, PLACES, 160]]) for (const [i, id, name] of at) {
      await garden(s ? { s } : {}, `gm.touchy=${finger};S.seed='${k}'`); await press(id, finger); const r = [[(await plot(i)).c, await ev(`return S.cr`)]];
      await press(id, finger); r.push((await plot(i)).m > .9);
      for (let n = 0; n < 2; n++) { await ev(`${RUN}ripe(Q.spot(${JSON.stringify(i)}).p)`); await press(id, finger); }
      const p = await plot(i); r.push([p.c, p.n, p.s ?? 0, await ev(`return [S.bag.${k},S.cr]`)]);
      ok(`${who}, ${k}${s ? ' on a support' : ''} in a ${name}: plant once, harvest twice`, r, [[k, left], true, [k, 2, s, [2, left]]]);
    }
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- time, water and power ----
  await garden();
  const cost = `${RUN}const cost=(i,k,s,t,drip,n)=>{for(const q of Q.spots()){Object.assign(Q.emptyPlot(q.p),{l:1,d:q.i===i?1:0});delete q.p.s;}if(s)Q.spot(i).p.s=1;const q=Q.spot(i);q.p.c=k;if(n)q.p.n=n;S.up.drip=drip;S.tankw={wtank:12};let lamp=0,pipe=0,used=0,m0=0,c=0;for(;q.p.g<1&&c<16000;c++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;if(!drip&&q.p.m<=0)q.p.m=1;const m=q.p.m;M.sim(.125);if(!drip)used+=m-q.p.m;lamp+=(gm.wants.lamps||0)*.125;pipe+=(gm.wants.drip||0)*.125;}return [Math.round(c/8),Math.round(used*10)/10,Math.round(lamp*10)/10,Math.round(pipe*10)/10];};`;
  ok('tomatoes without a support: 240 s in both beds, 360 and 480 s in slim planter and pot', await ev(`${cost}return [0,'g5','g3','g4'].map(i=>cost(i,'tomato',0,D.DAY+180,0))`), [[240, 4, 16.8, 0], [240, 4, 16.8, 0], [360, 4, 16.8, 0], [480, 4, 16.8, 0]]);
  ok('with one a fifth less time, for the same water and light', await ev(`${cost}return [0,'g5','g3'].map(i=>cost(i,'tomato',1,D.DAY+180,0))`), [[192, 4, 16.8, 0], [192, 4, 16.8, 0], [288, 4, 16.8, 0]]);
  ok('and so is every next harvest', await ev(`${cost}return [[0,0],[0,1],['g3',1]].map(([i,s])=>cost(i,'tomato',s,60,0,1)[0])`), [240, 192, 288]);
  ok('grapes: 600 s, then every 480 s, and half as long again in a slim planter', await ev(`${cost}return [0,'g5','g3'].map(i=>[cost(i,'grapes',1,D.DAY+180,0),cost(i,'grapes',1,60,0,1)[0]])`), [[[600, 10, 42, 0], 480], [[600, 10, 42, 0], 480], [[900, 10, 42, 0], 720]]);
  ok('drip irrigation uses the same power for a harvest', await ev(`${cost}return [0,1].map(s=>cost(0,'tomato',s,60,1)).map(r=>[r[0],r[3]])`), [[240, 2.4], [192, 2.4]]);
  ok('a support changes nothing for the older crops', await ev(`const Q=await import('/js/plots.js'),old=['lettuce','potato','strawberry','herbs','carrot',null],f=s=>{for(const q of Q.spots())if(q.i!=='g4'){delete q.p.s;if(s)q.p.s=1;}return Q.spots().map(q=>old.map(k=>Q.slowOf(q.t,k)));};const a=f(0),b=f(1);return [JSON.stringify(a)===JSON.stringify(b),a]`), [true, [[1, 1, 1, 1, 1, 1], [1.5, 1.5, 1.5, 1, 1.5, 1.5], [2, 2, 2, 1, 2, 2], [1, .75, 1, 1, .75, 1]]]);
  ok('the older crops cost, sell and take what they did', await ev(`return ['lettuce','potato','strawberry','herbs','carrot'].map(k=>{const c=D.CROPS[k];return [c.cost,c.sell,c.time,c.again||0];})`), [[2, 6, 45, 0], [5, 16, 120, 0], [12, 42, 280, 360], [6, 8, 120, 120], [4, 13, 90, 0]]);
  ok('glass and a support work together by day', await ev(`${RUN}S.rooms[1]=[7,4,'green'];W.relayout();const p=W.obj('g5').plot,one=t=>{Object.assign(p,{c:'tomato',g:0,m:1,h:1,l:1,s:1});go(12,{t});return Math.round(p.g*100);};return [one(60),one(D.DAY+180)]`), [9, 6]);
  for (const k of ['tomato', 'grapes']) {
    await garden({ c: k, g: .4, m: 0, h: 1, s: 1 }); ok(`${k}: before the first harvest a dry plant withers and leaves the support, after it it rests`, await ev(`${RUN}Object.assign(S.plots[0],{n:1});go(260,{water:0});return [W.obj('g5').plot,S.plots[0]].map(p=>[p.c,p.x??null,p.s])`), [[null, k, 1], [k, null, 1]]);
    await garden({ c: k, g: 1, m: .5, s: 1 }, `S.bag={iron:32}`); await press('g5'); ok('a full backpack leaves the fruit on the plant', await ev(`return [W.obj('g5').plot.g,W.obj('g5').plot.n??0,S.bag]`), [1, 0, { iron: 32 }]);
  }

  // ---- saving and being away ----
  await garden({ c: 'grapes', g: .5, m: .5, n: 2, s: 1 }, `S.bag={support:3,grapes:2,tomato:1};S.seed='grapes'`); await reload();
  ok('a reload keeps vines, harvests, supports and the ones you carry', await ev(`return [S.v,[S.plots[0],W.obj('g3').plot,W.obj('g5').plot].map(p=>[p.c,p.n,p.s]),W.obj('g4').plot.s??0,S.bag.support,S.bag.grapes,S.bag.tomato,S.seed,S.up.grapes,D.made('support')]`), [7, Array(3).fill(['grapes', 2, 1]), 0, 3, 2, 1, 'grapes', 1, 6]);
  await reload(); ok('and so does a second one', await total(), 6);
  ok('a farm from before loads unchanged and does not have them yet', await ev(`const f=V.fresh();f.tech={beds:1,potato:1,carrot:1};f.up={potato:1,carrot:1};f.seed='carrot';f.plots[2]={c:'strawberry',g:.5,m:.2,h:.9,n:3};f.nid=5;f.objs=[{id:3,k:'slim',big:0,x:0,y:0,w:8,h:24,e:0,dust:0,plot:{c:'potato',g:.3,m:.4}},{id:4,k:'deepbed',big:0,x:0,y:40,w:24,h:16,e:0,dust:0,plot:{c:'carrot',g:.3,m:.4}}];const t=JSON.stringify(f),g=V.merge(JSON.parse(t)),a=JSON.parse(t);return [Object.keys({...a,...g}).filter(k=>JSON.stringify(a[k])!==JSON.stringify(g[k])),!!g.up.tomato,g.fixes.length]`), [[], false, 0]);
  ok('a damaged support is dropped, a good one stays, and a pot never has one', await ev(`const f=V.fresh();f.plots[0].s=1;f.plots[1].s=5;f.plots[2].s='x';f.objs=['slim','deepbed','pot'].map((k,i)=>({id:3+i,k,x:0,y:i*40,plot:{c:null,g:0,m:0,s:i===1?true:1}}));const g=V.merge(JSON.parse(JSON.stringify(f)));return [g.plots.slice(0,3).map(p=>p.s??0),g.objs.map(o=>o.plot.s??0)]`), [[1, 0, 0], [1, 0, 0]]);
  await garden({ c: 'tomato', g: 0, m: 1, s: 1 }, `W.obj('g4').plot.c=null`); ok('away: one watering brings a tomato a quarter further everywhere', await ev(`S.t=60;S.up.drip=0;M.catchUp(100);return [S.plots[0],W.obj('g3').plot,W.obj('g5').plot].map(p=>[Math.round(p.g*100),p.m,p.s])`), Array(3).fill([25, 0, 1]));
  await garden({ c: 'grapes', g: 0, m: 1, s: 1 }, `S.up.drip=1;S.tankw={wtank:12};for(let i=0;i<3;i++)S.objs.push({id:50+i,k:'wtank',big:0,x:${X0 + 8 + 16 * 0}+i*14-0,y:${Y0 + 34},w:14,h:16,e:0,dust:0});S.nid=60;W.relayout();for(const k in S.tankw)S.tankw[k]=12`);
  ok('away with drip irrigation grapes get ripe and wait on the vine', await ev(`S.t=10;for(let i=0;i<4;i++){S.power=S.core=20;S.t=10;for(const k in S.tankw)S.tankw[k]=12;M.catchUp(330);}const p=S.plots[0];return [p.g,p.n??0,p.s,S.bag.grapes||0]`), [1, 0, 1, 0]);

  // ---- storage, belts and trade ----
  ok('drives, chests, hopper and hold take the fruit; a support can be stored but not sold', await ev(`return [...['tomato','grapes'].map(k=>[D.canStore(k),D.BULK.includes(k),D.BOX.hop.ok(k),D.BOX.hold.ok(k),D.BOX.furn.ok(k),D.maxN(k,'bag'),D.maxN(k,'chest')]),[D.canStore('support'),D.BOX.hold.ok('support'),D.maxN('support','chest')]]`), [...Array(2).fill([true, true, true, true, false, 8, 64]), [true, false, 64]]);
  await garden(); ok('belts and hatches bring all three from chest to chest', await ev(`S.off.p0=1;S.objs=[];const y=${Y0 + 24},add=(id,x)=>S.objs.push({id,k:'chest',big:0,x,y,w:8,h:8,e:0,dust:0,items:{}});add(7,${X0 + 64});add(8,${X0 + 96});S.objs[0].items={tomato:2,grapes:2,support:2};const k=x=>(x/8)+','+(y/8),a=${X0 + 72};S.belts[k(a)]=0;S.hat[k(a)]={t:'hout'};S.belts[k(a+8)]=0;S.belts[k(a+16)]=0;S.hat[k(a+16)]={t:'hin'};W.relayout();const seen=new Set();for(let i=0;i<500;i++){S.power=20;M.sim(.05);seen.add(D.made('support'));}return [Object.values(S.objs[0].items).filter(Boolean),S.objs[1].items,[...seen]]`), [[], { tomato: 2, grapes: 2, support: 2 }, [2]]);
  ok('the rocket sells tomatoes for 26 and grapes for 72', await ev(`S.belts={};S.hat={};S.bits={};delete S.off.pad;S.up.pad=1;S.rocket='own';S.rkt=0;gm.RK={s:'idle',t:0};W.relayout();S.bag={tomato:2,grapes:1,support:1};S.cr=0;const {PADR}=W;Object.assign(M.P,{in:null,x:PADR.x+PADR.w/2,y:PADR.y+PADR.h+4,path:[],queue:[],cur:null});M.finish({k:'pad'});const load=[S.pad,S.hold.tomato,S.hold.grapes,S.bag.support];S.go=1;for(let i=0;i<60*20&&(S.go||S.flying||S.pad||gm.RK.s!=='idle');i++){gm.oxy=90;S.power=20;M.update(.05);}return [load,S.cr]`), [[124, 2, 1, 1], 124]);

  // ---- words ----
  await garden({ c: 'tomato', g: .4, m: 1 }); await menu('g5'); ok('the menu of a tomato without a support says what helps', (await text('#cstat')).replace(/ /g, '').includes('FasterwithAplantsupport')); await ev('U.hideCtx()');
  await menu('g4'); ok('but not in a pot', (await text('#cstat')).includes('support'), false); await ev('U.hideCtx()');
  const page = async who => {
    const hit = who === 'phone' ? tap : click; await ev(`S.les.support=2;U.panel('help')`); if (who === 'phone' && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    for (const [k, words] of [['tomato', ['Seed 15 coins, sells for 26 coins, and is ready in about 240 s', 'new fruit every 240 s', 'about 192 s in a garden bed']], ['grapes', ['Seed 40 coins, sells for 72 coins, and is ready in about 600 s', 'new fruit every 480 s', 'Grows only on a Plant support', 'Not in a pot']]]) {
      if (who === 'phone' && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
      await ev(`const q=document.querySelector('#helpq');q.value='${k}';q.dispatchEvent(new Event('input'));U.hud()`); await hit(`[data-x="fg:open:crop:${k}"]`); const t = await text('#helppage'); await shot(`guide-${k}-${who}`);
      ok(`${who}, Field Guide, ${k}: price, times and support`, [words.filter(w => !t.includes(w)), /undefined|NaN|[{}|]/.test(t)], [[], false]);
    }
    await hit('#helppage [data-x="fg:go:les:support"]'); ok('the lesson opens and counts as read', [(await text('#helppage')).includes('choose Add support'), await ev(`return S.les.support`)], [true, 1]);
    await hit('#helppage [data-x="fg:go:rec:support"]'); await shot(`guide-support-${who}`); ok('the recipe says what it is for and links to its project', [(await text('#helppage')).includes('80% of the time'), await ev(`return !!document.querySelector('#helppage [data-x="fg:go:tech:tomato"]')`)], [true, true]); await ev(`U.panel(null)`);
  };
  await page('desktop');

  // ---- the tray, the row and the keys ----
  await garden({}, `S.seed='lettuce'`); await key('6'); const six = await ev(`return S.seed`); await key('7'); ok('keys 6 and 7 choose them', [six, await ev(`return S.seed`)], ['tomato', 'grapes']);
  ok('and do nothing without the projects', await ev(`S.up.tomato=S.up.grapes=0;const B=await import('/js/seed-bar.js');return ['6','7'].map(k=>B.seedOfKey(k)??null)`), [null, null]);
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true;S.seed='lettuce';S.up.drip=1`); await sleep(60);
    const tray = await ev(`return !!document.querySelector('#seeds [data-seeds]')`);
    if (tray) { await tap('[data-seeds]'); await shot(`tray-${w}`); ok(`${w}x${h}: nothing in the tray is cut off or too small, and it tells about the support`, await ev(`const f=k=>document.querySelector('#tray [data-seed='+k+'] em');return [[...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44||r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1;}).length,f('tomato').textContent,f('grapes').textContent,f('grapes').className,Math.round(f('grapes').offsetHeight/f('carrot').offsetHeight)]`), [0, 'Support helps', 'Needs support', 'poor', 1]); }
    await tap(`${tray ? '#tray' : '#seeds'} [data-seed="grapes"]`); await ev(`W.obj('g5').plot.s=1`); await zoom(1.6); await press('g5', true); ok('a tap chooses them and the next one plants', await ev(`return [S.seed,W.obj('g5').plot.c]`), ['grapes', 'grapes']);
    if (tray) await tap('[data-seeds]'); if (tray) ok('with a support somewhere the hint is no longer a warning', await ev(`const c=document.querySelector('#tray [data-seed=grapes] em').className;(await import('/js/seed-bar.js')).closeSeeds();return c`), '');
    await menu('g5', true); ok('the menu fits on the screen', await ev(`const r=document.querySelector('#ctx').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight`)); await shot(`menu-${w}`); await ev(`U.hideCtx()`);
  }
  await screen(390, 844, true); await page('phone');

  // ---- pictures ----
  await screen(1440, 900, false);
  const look = k => [{ c: k, g: .1 }, { c: k, g: .4 }, { c: k, g: .7 }, { c: k, g: .9 }, { c: k, g: 1 }, { c: k, g: .1, n: 1 }, { c: k, g: .5, n: 1 }, { c: k, g: .8, n: 1 }].map(o => ({ m: 1, ...o }));
  const on = l => l.map(o => ({ ...o, s: 1 }));
  await garden(); ok('every stage has its own picture, with and without a support, flat and turned', await ev(`const H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),o=W.obj('g3'),seen=new Set();gm.clock=0;const L=${JSON.stringify([{ c: null, m: 1 }, { c: null, m: 1, s: 1 }, ...look('tomato').slice(0, 6), ...on(look('tomato').slice(0, 6)), ...on(look('grapes').slice(0, 6))])};for(const [w,h] of [[24,8],[8,24]])for(const p of L){Object.assign(o,{w,h,plot:{...p,h:1}});const s=[];c.fillRect=function(...a){s.push([c.fillStyle,...a]);};try{R.drawObj(o);}finally{delete c.fillRect;}seen.add(JSON.stringify(s));}return [seen.size,L.length*2]`), [40, 40]);
  ok('a support stays between the sides of its bed', await ev(`const Q=await import('/js/plots.js');let out=0;for(const k of Q.PLANTERS)if(Q.canHold(Q.SOIL[k]))Q.GROW[k].forEach((at,t)=>{const [w]=t?[...D.SIZE[k]].reverse():D.SIZE[k];for(const [x,y] of at)Q.paintSupport((a,b,c)=>{if(a<0||a+c>w)out++;},x,y);});return out`), 0);
  const show = async (rows, name) => {
    await farm([[6, 8], [7, 8], [8, 8], [9, 8], [6, 9], [7, 9], [8, 9], [9, 9]], [6, 8, 'W'], rows.slice(0, 3).map((row, j) => row.map((c, i) => plant(100 + j * 10 + i, j === 2 ? 'slim' : 'deepbed', X0 + 8 + i * 26, Y0 + 244 + j * 27, 0, c)).join('')).join('') + rows[3].map((c, i) => `delete S.off.p${i};S.pos.p${i}=[${X0 + 8 + i * 26},${Y0 + 316}];Object.assign(S.plots[${i}],${JSON.stringify(c)});`).join('') + `S.up.beds=8;W.applyPos();W.relayout();S.t=100;Object.assign(M.P,{x:${X0 + 216},y:${Y0 + 290}});gm.panned=true;gm.paused=true`);
    await zoom(3.4); await ev(`gm.camX=${X0 + 112}-gm.VW/2;gm.camY=${Y0 + 262}-gm.VH/2`); await sleep(250); await shot(name);
  };
  await show([look('tomato'), on(look('tomato')), on(look('grapes')), on([{ c: null }, { x: 'grapes' }, { c: 'lettuce', g: 1, m: 1 }, { c: 'carrot', g: 1, m: 1 }, { c: 'strawberry', g: 1, m: 1 }, { c: 'grapes', g: 1, m: 1 }, { c: 'tomato', g: 1, m: 1 }, { c: 'grapes', g: .5, h: .4, m: 0 }])], 'stages');
  await ev(`gm.paused=false;S.t=D.DAY+240;S.power=S.core=20`); await sleep(200); await ev(`gm.paused=true`); await shot('stages-night'); await ev(`gm.paused=false`);
  await farm([[6, 8], [7, 8], [8, 8], [9, 8]], [6, 8, 'W'], [...on(look('tomato')), ...on(look('grapes'))].map((c, i) => plant(100 + i, i % 2 ? 'slim' : 'deepbed', X0 + 10 + i * 12, Y0 + 234 + (i % 4 > 1 ? 0 : 0), 1, c)).join('') + `gm.panned=true;S.t=100;gm.paused=true;Object.assign(M.P,{x:${X0 + 216},y:${Y0 + 270}})`); await zoom(3.4); await ev(`gm.camX=${X0 + 100}-gm.VW/2;gm.camY=${Y0 + 240}-gm.VH/2`); await sleep(250); await shot('stages-turned'); await ev(`gm.paused=false`);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
