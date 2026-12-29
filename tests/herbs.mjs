// Herbs, in headless Chromium: the project, planting in every soil, cutting again and again, water and power, saving, trade and words, by mouse and finger.
// node tests/herbs.mjs [screenshot folder]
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
// where to press. Something hidden measures 0 by 0 in the corner of the page, where the page itself would count as a hit: that is an error, never a press beside it
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!(r.width>0&&r.height>0))return {flat:1};return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (p.flat) throw Error('hidden ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
// a yes to clearing a plant only counts when the question has been there for a moment (ASKED in ui.js)
const PAUSE = 450, read = sel => /crop(Yes|Ripe)/.test(sel) && sleep(PAUSE);
const click = async (sel, o) => { await read(sel); const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { await read(sel); const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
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
// how far 'press' goes for a planter: g followed by its number
const plant = (id, k, x, y, turned, crop = {}) => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${k === 'pot' ? 8 : turned ? 8 : 24},h:${k === 'pot' ? 8 : turned ? 24 : 8},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`;
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const PLACES = [[0, 'p0', 'bed'], ['g3', 'g3', 'slim planter'], ['g4', 'g4', 'pot']];
// a bed, a slim planter and a pot in the east room, a full water tank in the west one, and the astronaut beside the plants
const garden = (crop = {}, more = '') => farm(ROOMS, WALL, `delete S.off.p0;S.pos.p0=[${X0 + 64},${Y0 + 12}];delete S.off.wtank;S.pos.wtank=[${X0 + 12},${Y0 + 14}];W.applyPos();S.tankw={wtank:12};Object.assign(S.plots[0],${JSON.stringify(crop)});${plant(3, 'slim', X0 + 60, Y0 + 40, 0, crop)}${plant(4, 'pot', X0 + 92, Y0 + 36, 0, crop)}Object.assign(M.P,{x:${X0 + 84},y:${Y0 + 34}});S.up.potato=S.up.strawberry=S.up.herbs=1;S.seed='herbs';Object.assign(S.st,{plant:0,water:0,harvest:0});document.querySelectorAll('.float').forEach(e=>e.remove());${more}`);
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

  // ---- the numbers and the project ----
  ok('herbs are the fourth crop, so the older ones keep their keys', await ev(`const B=await import('/js/seed-bar.js');return D.KEYS.slice(0,4).map(k=>[k,B.seedKey(k)])`), [['lettuce', '1'], ['potato', '2'], ['strawberry', '3'], ['herbs', '4']]);
  ok('6 coins, sells for 8, 120 s and again 120 s', await ev(`const c=D.CROPS.herbs;return [c.cost,c.sell,c.time,c.again]`), [6, 8, 120, 120]);
  ok('nothing else needs them: no project, recipe or mission', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('herbs')),Object.keys(D.GATE).filter(k=>D.gatesOf(k).includes('herbs')),D.RECIPES.filter(r=>r[3].some(c=>c.herbs)).map(r=>r[0]),G.MI.filter(m=>/herb/i.test(m.map(String).join())).length]`), [[], [], [], 0]);
  // the real way: two packs in the backpack, the research window, the button, and the study itself
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await garden({}, `S.up.herbs=0;S.tech={};S.res=null;S.les={};S.seed='lettuce';S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 40},${Y0 + 12}];W.applyPos();W.relayout();S.bag={sci1:4};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});gm.tsel='herbs';U.panel('tech');gm.tsel='herbs';`);
    await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="herbs"]').click()`); await sleep(80);
    ok(`${who}: before Garden beds the project is locked`, await ev(`return [gm.tsel,document.querySelector('#techinfo .go').disabled,D.known('herbs')]`), ['herbs', true, false]);
    await ev(`S.tech={beds:1};U.hud()`); await sleep(50); await shot(`tree-${who}`);
    ok('after it the popup asks for 2 field packs', [(await text('#techinfo')).includes('Field pack 4/2'), await ev(`return JSON.stringify(D.costOf('herbs'))`)], [true, '{"sci1":2}']);
    // a frame that takes a minute, right before the press: the popup and its button have to be there still
    await ev(`const real=performance.now;performance.now=()=>real.call(performance)+60000;try{U.hud();}finally{performance.now=real;}`);
    ok('a slow frame leaves the popup open', await ev(`return [gm.tsel,document.querySelector('#techinfo').classList.contains('on')]`), ['herbs', true]);
    await ev(`(await import('/js/tree.js')).closePop()`); ok('a button of a closed popup is no place to press', await at('#techinfo .go').then(() => 'pressed', e => e.message), 'hidden #techinfo .go'); await ev(`document.querySelector('.tn[data-t="herbs"]').click()`);
    await hit('#techinfo .go'); ok('Research takes 2 packs', await ev(`return [S.res.id,S.bag.sci1,D.owns('herbs')]`), ['herbs', 2, false]);
    ok('and 8 seconds later the seed is there, without changing the chosen one', await ev(`for(let i=0;i<9*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [S.tech.herbs,S.up.herbs,S.seed,S.les.herbs]`), [1, 1, 'lettuce', 2]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false);
  ok('the tree puts them in the Farming branch, right of Garden beds, with no other project or line in their part of the row', await ev(`const l=(await import('/js/tree.js')).layout().at;return [D.TECH.herbs[0],l.herbs.x-l.beds.x,Object.keys(l).filter(k=>k!=='herbs'&&l[k].y===l.herbs.y&&Math.min(l[k].c,...D.TECH[k][3].map(n=>l[n].c))<=l.herbs.c).length]`), ['Farming', 156, 0]);

  // ---- the whole life, by mouse and by finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const who = finger ? 'finger' : 'mouse';
    for (const [i, id, name] of PLACES) {
      await garden({}, `gm.touchy=${finger}`); await press(id, finger); const r = [[(await plot(i)).c, await ev(`return S.cr`)]];
      await press(id, finger); r.push([(await plot(i)).m > .9, await ev(`return Math.round(S.tankw.wtank)`)]);
      for (let n = 0; n < 3; n++) { await ev(`${RUN}ripe(Q.spot(${JSON.stringify(i)}).p)`); await press(id, finger); const p = await plot(i); r.push([p.c, p.n, p.g < .02, await ev(`return S.bag.herbs`)]); }
      r.push(await ev(`return [S.cr,S.st.plant,S.st.harvest]`));
      ok(`${who}, ${name}: plant, water and cut three times for one seed`, r, [['herbs', 194], [true, 11], ['herbs', 1, true, 1], ['herbs', 2, true, 2], ['herbs', 3, true, 3], [194, 1, 3]]);
    }
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- one speed for time, water and power ----
  await garden({});
  // seconds, waterings, lamp and drip power for one harvest
  const cost = `${RUN}const cost=(i,k,t,drip)=>{const q=Q.spot(i);for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{l:1,d:s.i===q.i?1:0});q.p.c=k;S.up.drip=drip;S.tankw={wtank:12};const r=[];for(let round=0;round<2;round++){let lamp=0,pipe=0,w=0,n=0;q.p.m=0;const w0=S.tankw.wtank;for(;q.p.g<1&&n<4000;n++){S.t=t;S.power=S.core=20;S.air=S.bar=1;gm.genOn=false;if(!drip&&q.p.m<=0){q.p.m=1;w++;}M.sim(.25);lamp+=(gm.wants.lamps||0)*.25;pipe+=(gm.wants.drip||0)*.25;}r.push([Math.round(n/4),drip?Math.round(w0-S.tankw.wtank):w,Math.round(lamp*10)/10,Math.round(pipe*10)/10]);M.reap(i);}return r;};`;
  ok('by hand at night: 120 s in every soil, first and later harvests, for the same water and light', await ev(`${cost}return [0,'g3','g4'].map(i=>cost(i,'herbs',D.DAY+180,0))`), Array(3).fill(Array(2).fill([120, 2, 8.4, 0])));
  ok('with drip irrigation by day it is the same in every soil too', await ev(`${cost}return [0,'g3','g4'].map(i=>cost(i,'herbs',60,1))`), Array(3).fill(Array(2).fill([120, 2, 0, 1.2])));
  ok('other crops keep the pace of their soil, and an empty planter its own drip power', await ev(`${cost}const r=[0,'g3','g4'].map(i=>cost(i,'strawberry',60,0)[0][0]);return [r,Object.values(Q.SOIL).map(t=>Q.slowOf(t,null))]`), [[280, 420, 560], [1, 1.5, 2, 1, 1, 1.5, .8]]);
  ok('the forecast counts their lamps in full', await ev(`const F=k=>{for(const s of Q.spots())Object.assign(s.p,{c:s.i==='g4'?k:null,g:.1,m:1,l:1});S.t=D.DAY+180;S.power=S.core=12;gm.cut=false;M.sim(.01);S.power=S.core=12;const o=M.forecast().off;return o===null?9999:o;};const Q=await import('/js/plots.js');return F('herbs')<F('lettuce')`));
  ok('a greenhouse speeds them up by day in a pot as well', await ev(`${RUN}const p=W.obj('g4').plot,one=room=>{S.rooms[1]=room?[7,4,room]:[7,4];W.relayout();Object.assign(p,{c:'herbs',g:0,m:1,h:1});go(12);return Math.round(p.g*1000);},r=[one(),one('green')];one();return r`), [100, 150]);
  await garden({ c: 'herbs', g: 1, m: .5, n: 2 }, `S.bag={iron:32}`); await press('g4'); ok('a full backpack leaves them on the plant', await ev(`return [W.obj('g4').plot.g,W.obj('g4').plot.n,S.bag]`), [1, 2, { iron: 32 }]);
  ok('cut once they rest without water, before that they wither', await ev(`${RUN}const p=S.plots[0],r=[];for(const n of [1,0]){Object.assign(p,{c:'herbs',g:.4,m:0,h:1,dry:0,x:null});if(n)p.n=n;else delete p.n;go(260,{water:0});r.push([p.c,p.x]);}return r`), [['herbs', null], [null, 'herbs']]);

  // ---- saving and being away ----
  await garden({ c: 'herbs', g: .5, m: .5, n: 3 }, `S.bag={herbs:5};S.tech.herbs=1`); await reload();
  ok('a reload keeps plants, harvests, seed and what was cut', await ev(`return [S.plots[0],S.objs[0].plot,S.objs[1].plot].map(p=>[p.c,p.n]).concat([[S.bag.herbs,S.seed,S.up.herbs,S.tech.herbs]])`), [['herbs', 3], ['herbs', 3], ['herbs', 3], [5, 'herbs', 1, 1]]);
  ok('a farm from before herbs loads unchanged and does not have them yet', await ev(`const f=V.fresh();f.tech={beds:1,potato:1};f.up={potato:1};f.seed='potato';f.plots[2]={c:'strawberry',g:.5,m:.2,h:.9,n:4};const t=JSON.stringify(f),g=V.merge(JSON.parse(t));return [JSON.stringify({...g})===t,!!g.up.herbs,g.fixes.length]`), [true, false, 0]);
  await garden({ c: 'herbs', g: 0, m: 1 }); ok('away: every soil grows as far on one watering', await ev(`S.t=60;S.up.drip=0;M.catchUp(100);return [S.plots[0],...S.objs.map(o=>o.plot)].map(p=>[Math.round(p.g*100),p.m,p.c])`), Array(3).fill([50, 0, 'herbs']));
  await garden({ c: 'herbs', g: 0, m: 1, n: 1 }, `S.up.drip=1;S.tankw={wtank:12}`); ok('away with drip irrigation they are ready once, and wait', await ev(`S.t=10;const l=M.catchUp(200);return [[S.plots[0],...S.objs.map(o=>o.plot)].map(p=>[p.g,p.n]),S.bag.herbs||0,l.includes('3 beds and planters are ready to harvest.')]`), [Array(3).fill([1, 1]), 0, true]);

  // ---- storage, belts and trade ----
  await garden({}, `S.bag={herbs:8};S.objs.push({id:7,k:'chest',big:0,x:${X0 + 40},y:${Y0 + 36},w:12,h:10,e:0,dust:0,items:{}});S.nid=9;W.relayout()`);
  ok('drives, chests, the hopper and the hold take them, a furnace does not', await ev(`return [D.canStore('herbs'),D.BULK.includes('herbs'),D.BOX.hop.ok('herbs'),D.BOX.hold.ok('herbs'),D.BOX.furn.ok('herbs'),D.maxN('herbs','bag')]`), [true, true, true, true, false, 8]);
  ok('an output hatch, a belt and an input hatch bring them from chest to chest', await ev(`const C=await import('/js/belts.js');S.objs=[];S.belts={};S.hat={};S.bits={};const y=${Y0 + 24},add=(id,x)=>S.objs.push({id,k:'chest',big:0,x,y,w:8,h:8,e:0,dust:0,items:{}});add(7,${X0 + 64});add(8,${X0 + 96});S.objs[0].items={herbs:3};const k=x=>(x/8)+','+(y/8),a=${X0 + 72};S.belts[k(a)]=0;S.hat[k(a)]={t:'hout'};S.belts[k(a+8)]=0;S.belts[k(a+16)]=0;S.hat[k(a+16)]={t:'hin'};W.relayout();for(let i=0;i<400;i++){S.power=20;M.sim(.05);}return [S.objs[0].items.herbs||0,S.objs[1].items.herbs||0]`), [0, 3]);
  ok('the rocket sells them for 8 each', await ev(`S.belts={};S.hat={};S.bits={};delete S.off.pad;S.up.pad=1;S.rocket='own';S.rkt=0;gm.RK={s:'idle',t:0};W.relayout();S.bag={herbs:3,lettuce:1};S.cr=0;const {PADR}=W;Object.assign(M.P,{in:null,x:PADR.x+PADR.w/2,y:PADR.y+PADR.h+4,path:[],queue:[],cur:null});M.finish({k:'pad'});const load=[S.pad,S.hold.herbs,S.bag.herbs];S.go=1;for(let i=0;i<60*20&&(S.go||S.flying||S.pad||gm.RK.s!=='idle');i++){gm.oxy=90;S.power=20;M.update(.05);}return [load,S.cr,S.hold.herbs||0,S.st.sold]`), [[30, 3, 0], 30, 0, 4]);

  // ---- words ----
  await garden({ c: 'herbs', g: .4, m: 0, n: 2 }); await menu('g4');
  ok('the menu speaks of leaves', await ev(`const t=document.querySelector('#cstat').textContent;return [t.includes('Herbs, next leaves 40%'),t.includes('Pausedno water'),t.includes('2 so far')]`), [true, true, true]);
  await click('#ctx [data-cmd="cropAsk"]'); ok('and Clear asks about one herb plant', await ctxText(), 'Clear this herb plant? You get nothing back.'); await click('#ctx [data-cmd="cropNo"]');
  { const p = await spot(...await ev(`const r=W.item('p0');return [r.x+r.w/2,r.y+r.h/2]`)); await mouse('mouseMoved', p, { buttons: 0 }); await sleep(40); ok('so does pointing at it', await text('#tip'), 'Herbs, next leaves 40%, paused: no water'); }
  await garden({}); await menu('g4'); ok('an empty pot says what is not slower', (await text('#cstat')).includes('2x as long, not herbs')); await ev('U.hideCtx()');
  const page = async who => {
    const hit = who === 'phone' ? tap : click; await ev(`S.tech.herbs=1;S.les.herbs=2;U.panel('help')`); if (who === 'phone' && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='herbs';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:crop:herbs"]'); const t = await text('#helppage'); await shot(`guide-${who}`);
    ok(`${who}, Field Guide: price, times, soil and no research`, [t.includes('Seed 6 coins, sells for 8 coins, and is ready in about 120 s'), t.includes('has new leaves every 120 s after that, without a new seed'), t.includes('Grows at full speed in a garden bed, a slim planter and a pot.'), t.includes('Needed for research'), t.includes('too shallow')], [true, true, true, false, false]);
    await hit('#helppage [data-x="fg:go:les:herbs"]'); ok('its lesson opens and counts as read', [(await text('#helppage')).includes('Growing herbs'), await ev(`return S.les.herbs`)], [true, 1]);
    await hit('#helppage [data-x="fg:go:crop:herbs"]'); await hit('#helppage [data-x="fg:go:tech:herbs"]'); ok('the project links back to the crop', await ev(`return !!document.querySelector('#helppage [data-x="fg:go:crop:herbs"]')`)); await ev(`U.panel(null)`);
  };
  await page('desktop');
  ok('the Field Guide gives the drip power for every soil, and 600 W for herbs in all of them', await ev(`const H=await import('/js/handbook.js'),t=H.topics().find(t=>t.t==='What uses power').h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').replace(/ ([,.])/g,'$1');U.panel('help');const F=await import('/js/field-guide.js');F.guideCmd('open:rec:drip');const p=document.querySelector('#helppage').textContent;U.panel(null);return [t.includes('600 W a bed, 400 W a slim planter, 300 W a pot. Herbs 600 W everywhere'),p.includes('Uses 600 W for each bed, 400 W for a slim planter and 300 W for a pot. With herbs it is 600 W everywhere.')]`), [true, true]);
  ok('and that is what the game uses', await ev(`const Q=await import('/js/plots.js'),kw=(i,k)=>{for(const s of Q.spots())Object.assign(Q.emptyPlot(s.p),{d:s.i===i?1:0});Object.assign(Q.spot(i).p,{c:k,m:1});S.up.drip=1;S.t=60;S.power=S.core=20;gm.cut=false;M.sim(.05);return Math.round(gm.wants.drip*600)/10;};const r=['herbs','lettuce'].map(k=>[0,'g3','g4'].map(i=>kw(i,k)));S.up.drip=0;return r`), [[.6, .6, .6], [.6, .4, .3]]);

  // ---- the tray, the row and the key ----
  await garden({}, `S.seed='lettuce'`); await key('4'); ok('key 4 chooses them', await ev(`return S.seed`), 'herbs');
  ok('desktop: all four seeds stand in the row', await ev(`return [document.querySelectorAll('#seeds [data-seed]').length,document.querySelector('#seeds [data-seed="herbs"]').title]`), [4, 'Herbs: costs 6 per bed, sells for 8, grows in 120 s, then every 120 s. Good in pots. key 4']); await shot('row-desktop');
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [768, 1024]]) {
    await screen(w, h, true); await garden({}, `gm.touchy=true;S.seed='lettuce'`); await sleep(60);
    if (await ev(`return !!document.querySelector('#seeds [data-seeds]')`)) { await tap('[data-seeds]'); await shot(`tray-${w}`); ok(`${w}x${h}: nothing in the tray is cut off or too small`, await ev(`return [...document.querySelectorAll('#tray button')].filter(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44||r.left<0||r.right>innerWidth||b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1;}).length`), 0); await tap('#tray [data-seed="herbs"]'); } else await tap('#seeds [data-seed="herbs"]');
    await zoom(1.6); await press('g4', true); ok(`${w}x${h}: a tap chooses them and the next one plants`, await ev(`return [S.seed,W.obj('g4').plot.c]`), ['herbs', 'herbs']);
  }
  // the tray and the answer about clearing together: the extra press does nothing, and the first press after that works at once
  await screen(390, 844, true); await zoom(1.6);
  { const tray = () => ev(`return [S.seed,document.querySelector('#tray').classList.contains('on')]`), seen = () => ev(`return [S.plots[0].c,S.cr,S.st.plant]`), one = async p => { await touch('touchStart', p); await touch('touchEnd'); await sleep(40); };
    await garden({ c: 'herbs', g: .4, m: .5, n: 1 }, `gm.touchy=true;S.seed='strawberry'`); await menu('p0', true); const p = await spot(...await ev(`const r=W.item('p0');return [r.x+r.w/2,r.y+r.h/2]`));
    await tap('#ctx [data-cmd="cropAsk"]'); await sleep(PAUSE); const yes = await at('#ctx [data-cmd="cropYes"]');
    await one(yes); await one(p); const soon = await ev(`return U.justAnswered(performance.now())`); await done();
    ok('phone: an extra tap on the bed that was just cleared plants nothing', [soon, await seen()], [true, [null, 200, 0]]);
    await settle(); await tap('[data-seeds]'); ok('the first tap opens the tray', await tray(), ['strawberry', true]);
    await one(p); await done(); ok('a tap on the ground only closes it', [await tray(), await seen()], [['strawberry', false], [null, 200, 0]]);
    await tap('[data-seeds]'); await tap('#tray [data-seed="herbs"]'); ok('the first tap in the tray chooses herbs and closes it', await tray(), ['herbs', false]);
    await one(p); await done(); ok('and the next tap plants them once', await seen(), ['herbs', 194, 1]); }
  await page('phone');

  // ---- pictures ----
  await screen(1440, 900, false);
  const look = [{ g: .1 }, { g: .4 }, { g: .8 }, { g: 1 }, { g: .1, n: 1 }, { g: .5, n: 1 }, { g: .8, n: 1 }, { g: 1, n: 1 }].map(o => ({ c: 'herbs', m: 1, ...o }));
  ok('sprout, shoots, leaves, blossom and cut stems are all different, and never look like a strawberry', await ev(`const H=await import('/js/core.js'),R=await import('/js/render.js'),c=H.cv.getContext('2d'),all=[];gm.clock=0;for(const o of ${JSON.stringify(look)}){delete S.plots[0].n;Object.assign(S.plots[0],{h:1,x:null,...o});const s=[];c.fillRect=function(...a){s.push([c.fillStyle,...a]);};try{R.drawPlot(0);}finally{delete c.fillRect;}all.push(s);}const has=(s,k)=>s.some(q=>q[0]===k);return [new Set(all.slice(0,5).map(s=>JSON.stringify(s))).size,all.map(s=>[has(s,'#eef2b8'),has(s,'#d8ccff')]),all.some(s=>has(s,'#e24a52')||has(s,'#3f8a45'))]`), [5, [[false, false], [false, false], [false, false], [false, true], [true, false], [false, false], [false, false], [false, true]], false]);
  await farm([[6, 6], [7, 6], [8, 6], [9, 6], [6, 7], [7, 7], [8, 7], [9, 7]], [6, 6, 'W'], [...look, { c: 'strawberry', g: 1, n: 1, m: 1 }].map((c, i) => plant(10 + i, 'slim', X0 + 8 + i * 26, Y0 + 170, 0, c) + plant(20 + i, 'pot', X0 + 8 + i * 26, Y0 + 194, 0, c) + plant(30 + i, 'slim', X0 + 24 + i * 26, Y0 + 186, 1, c) + `delete S.off.p${i};S.pos.p${i}=[${X0 + 8 + i * 26},${Y0 + 144}];Object.assign(S.plots[${i}],${JSON.stringify(c)});`).join('') + `S.up.beds=8;W.applyPos();W.relayout();S.t=100;Object.assign(M.P,{x:${X0 + 20},y:${Y0 + 122}});gm.panned=true;gm.paused=true`);
  await zoom(3.4); await ev(`gm.camX=${X0 + 122}-gm.VW/2;gm.camY=${Y0 + 130}-gm.VH/2`); await sleep(250); await shot('stages-day');
  await ev(`gm.paused=false;S.t=D.DAY+240;S.power=S.core=20`); await sleep(200); await ev(`gm.paused=true`); await shot('stages-night'); await ev(`gm.paused=false`);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
