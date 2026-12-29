// Gas engineering, in headless Chromium: project, print, place, pipe, valve and pump by mouse and finger, ports, pressure, mixtures, amounts that never change, splitting, moving, picking up, the pump with little and no power, time away, saving, old and damaged saves, words and pictures.
// Gas is put in the tanks here and in tests/fixtures/gas-farm.mjs, so this file needs no machine that makes any. Those are in tests/electro.mjs.
// node tests/gas.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';
import { gasFarm, saveCode } from './fixtures/gas-farm.mjs';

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
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'S'];
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const lab = (things, pipes = [], more = '') => farm(ROOMS, WALL, `S.tech.gas=1;gm.paused=true;${things}S.gasPipes=${JSON.stringify(pipes)};W.relayout();${more}`); // paused: only the test makes time pass
// has(id): what a tank holds. all: every unit there is, wherever it is. go(s, dt, p): time passes with p kWh stored all the time
const KIT = `const G=await import('/js/gas.js'),F=await import('/js/flows.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6),mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),
  all=()=>{const m={};for(const q of [...S.objs,...S.gasKept])for(const k in q.gas||{})m[k]=(m[k]||0)+q.gas[k];return mix(m);},full=p=>r6(G.gasFill(p)),
  calm=(p=20)=>{S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=(gm.draws.gpump||0)*dt;}return r6(kwh);};calm();`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project and recipes ----
  ok('Tier 2, nothing first, 4 field and 4 tech packs', await ev(`const t=D.TECH.gas;return [t[0],t[1],t[3],D.costOf('gas'),t[5]]`), ['Industry', 2, [], { sci1: 4, sci2: 4 }, 'Gas engineering']);
  const KINDS = ['gtank', 'gtankl', 'gvalve', 'gpump', 'gpipe'];
  ok('optional: no mission or recipe asks for it, and only Electrolysis comes after it', await ev(`const G=await import('/js/guide.js'),l=${JSON.stringify(KINDS)};return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('gas')),D.RECIPES.filter(r=>r[3].some(c=>l.some(k=>c[k]))).length,G.MI.filter(m=>/\\bgas\\b/i.test(m.map(String).join())).length]`), [['electro'], 0, 0]);
  ok('every table knows the five things, and they wait for the project', await ev(`return ${JSON.stringify(KINDS)}.filter(k=>!(D.ITEMN[k]&&D.INFO[k]&&D.SPR[k]?.length===8&&D.SPR[k].every(l=>l.length===8)&&D.STK[k]&&D.RGRP.find(g=>g[0]==='Gas')[1].includes(k)&&D.gatesOf(k).join()==='gas'&&!D.known(k)&&(k==='gpipe'||D.SIZE[k]&&D.PART[k]&&D.canPlace(k))))`), []);
  ok('they are made of early materials only', await ev(`return [...new Set(D.RECIPES.filter(r=>${JSON.stringify(KINDS)}.includes(r[0])).flatMap(r=>Object.keys(r[3][0])))].sort()`), ['copperbar', 'ironbar', 'wafer']);
  ok('a new farm has none of it', await ev(`const f=V.fresh();return [f.v,f.gasPipes,f.gasKept,JSON.stringify(f.bag).includes('g')&&Object.keys(f.bag).some(k=>${JSON.stringify(KINDS)}.includes(k))]`), [7, [], [], false]);

  // ---- a tank, a valve and a pump, placed and piped the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    const T = `gm.touchy=${finger};`;
    await farm(ROOMS, WALL, `${T}S.res=null;S.les={};S.up.lab=1;delete S.off.lab;S.pos.lab=[${X0 + 34},${Y0 + 12}];W.applyPos();W.relayout();S.bag={sci1:4,sci2:4};Object.assign(M.P,{x:W.LAB.x+10,y:W.LAB.y+18});U.panel('tech')`);
    await ev(`gm.tsel='gas';const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();document.querySelector('.tn[data-t="gas"]').click()`); await sleep(80); await shot(`tree-${who}`); await hit('#techinfo .go');
    ok(`${who}: the project is studied`, await ev(`const a=[S.res?.id,S.bag.sci1||0,S.bag.sci2||0];for(let i=0;i<60*20&&S.res;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}U.hud();return [...a,S.tech.gas,D.known('gtank'),S.les.gas]`), ['gas', 0, 0, 1, true, 2]);
    await farm(ROOMS, WALL, `${T}S.tech.gas=1;S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 34},${Y0 + 8}];W.applyPos();W.relayout();S.mat={ironbar:4,copperbar:1};S.job=null;S.out={};Object.assign(M.P,{x:W.PRINT.x+10,y:W.PRINT.y+20});U.panel('craft')`);
    await hit('[data-x="pick:gtank"]'); await shot(`print-${who}`); await hit('[data-craft="gtank"]');
    ok(`${who}: a tank is printed`, await ev(`for(let i=0;i<9*20;i++){S.power=S.core=20;gm.cut=false;M.sim(.05);}return [S.out.gtank,Object.values(S.mat).reduce((a,b)=>a+b,0)]`), [1, 0]);
    // three things with the ghost of Build
    await farm(ROOMS, WALL, `${T}S.tech.gas=1;S.bag={gtank:1,gvalve:1,gtankl:1,gpipe:3}`);
    for (const [k, x, y] of [['gtank', 8, 12], ['gvalve', 32, 20], ['gtankl', 40, -28]]) {
      await hit('#bbuild'); await hit(`[data-place="${k}"]`);
      ok(`${who}: the ghost of ${k} starts on a free spot ${k === 'gtankl' ? 'outside' : 'inside'}`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, k !== 'gtankl']);
      await shot(`preview-${k}-${who}`);
      await ev(`Object.assign(gm.NEW,{x:${X0 + x},y:${Y0 + y}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='${k}'))`);
    }
    const ids = await ev(`return Object.fromEntries(S.objs.map(o=>[o.k,'g'+o.id]))`);
    ok(`${who}: all three stand, need no cable and take none`, await gas(`return S.objs.map(o=>[o.k,gm.LINK.has('g'+o.id),W.plugs(o)]).concat([gm.NETS.length])`), [['gtank', true, false], ['gvalve', true, false], ['gtankl', false, false], 0]);
    ok('the large tank stands outside and the rest inside', await ev(`return [${Y0 + 90},${Y0 + 24}].map(y=>${JSON.stringify(KINDS.slice(0, 4))}.filter(k=>W.fitsOut({k,x:${X0 + 60},y,w:D.SIZE[k][0],h:D.SIZE[k][1]})))`), [['gtankl'], ['gtank', 'gvalve', 'gpump']]);
    // gas pipe in hand: press the ports
    const port = async id => { await ev(`const G=await import('/js/gas.js'),[x,y]=G.portAt('${id}');gm.panned=true;gm.camX=x-gm.VW/2;gm.camY=y-gm.VH/2;gm.ptr=null`); await sleep(60); await press(await spot(...await ev(`const G=await import('/js/gas.js');const [x,y]=G.portAt('${id}');return [x+1,y+1]`)), finger); };
    await hit('#bbuild'); await hit('[data-gpipe]'); ok(`${who}: the text asks for a port`, await text('#goal'), `${finger ? 'Tap' : 'Click'} a port of a gas tank or gas machine.`);
    await port(ids.gtank + ':io'); await shot(`ports-${who}`);
    ok(`${who}: the start is named`, /^From the tank port of gas tank #\d+\. Now (tap|click) the port it should go to\.$/i.test(await text('#goal')));
    await port(ids.gvalve + ':a'); await ev(`run(20,()=>S.gasPipes.length>0)`);
    ok(`${who}: the nearest port of the valve is taken`, await ev(`return [S.gasPipes,S.bag.gpipe]`), [[[ids.gtank + ':io', ids.gvalve + ':a']], 2]);
    // the other side from the window of the valve
    await ev(`gm.wire=null;U.hud()`); await port(ids.gvalve + ':a'); await ev(`run(20,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60);
    ok(`${who}: its window names both ports and what they are joined to`, await ev(`const t=document.querySelector('#machine').innerText.replace(/\\s+/g,' ');return [/Gas valve #/.test(t),/Closed: the two sides are apart/.test(t),/Left side 1 pipe/.test(t),/Tank port of gas tank #/.test(t),/Right side No gas tank on this side yet\\. Gas pipes/.test(t)]`), [true, true, true, true, true]);
    ok('every button is big enough, and nothing sticks out', await ev(`const p=document.querySelector('#machine'),b=[...p.querySelectorAll('[data-x^="gas"]')].map(e=>e.getBoundingClientRect());return [b.length,b.every(r=>r.height>=43.5&&r.width>=43.5),p.scrollWidth<=p.clientWidth+1&&[...p.querySelectorAll('.gassides>div')].every(e=>e.scrollWidth<=e.clientWidth+1),p.getBoundingClientRect().left>=0&&p.getBoundingClientRect().right<=innerWidth]`), [4, true, true, true]);
    await shot(`valve-${who}`); await hit('[data-x="gasAdd:b"]'); await port(ids.gtankl + ':io'); await ev(`run(60,()=>S.gasPipes.length>1)`);
    ok(`${who}: Connect in the window starts at that port`, await ev(`return [S.gasPipes[1],S.bag.gpipe]`), [[ids.gvalve + ':b', ids.gtankl + ':io'], 1]);
    await ev(`gm.wire={a:null,gas:1};U.hud()`); await port(ids.gvalve + ':b'); await port(ids.gtankl + ':io'); ok('the same pipe twice is refused', await ev(`return [S.gasPipes.length,[...document.querySelectorAll('.float')].some(e=>e.textContent==='Already connected')]`), [2, true]);
    await ev(`gm.wire=null;U.hud()`);
    // gas in the small tank, through the valve
    await gas(`o(${ids.gtank.slice(1)}).gas={h2:90};U.hud();`); await port(ids.gvalve + ':a'); await ev(`run(20,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60);
    await hit('[data-x="gasFlip"]'); ok(`${who}: Open the valve shares the gas by size`, await gas(`return [has(${ids.gtank.slice(1)}),has(${ids.gtankl.slice(1)}),full('${ids.gtank}:io')]`), [{ h2: 15 }, { h2: 75 }, .15]);
    await ev(`U.panel(null)`); await port(ids.gtankl + ':io'); await ev(`run(60,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); const t = await text('#machine'); await shot(`tank-${who}`);
    ok(`${who}: the tank window is a gauge`, [/15% full/.test(t), /90 of 600 units in 2 joined tanks\./.test(t), /This tank: 75 of 500 units\./.test(t), /Hydrogen H2 75 units · 100%/.test(t), /undefined|NaN/.test(t)], [true, true, true, true, false]);
    await hit('[data-x^="gasCut:"]'); ok(`${who}: Remove gives the pipe back and leaves the gas`, await gas(`return [S.gasPipes.length,S.bag.gpipe,all()]`), [1, 2, { h2: 90 }]);
    await ev(`U.panel(null)`);
    // its menu
    await ev(`const r=W.item('${ids.gvalve}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;while(U.justAnswered(performance.now()))await new Promise(f=>setTimeout(f,20))`); const p = await spot(...await ev(`const r=W.item('${ids.gvalve}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); } await sleep(120);
    const menu = await text('#ctx'); await shot(`menu-${who}`); ok(`${who}: the menu shows both sides and can close it`, [/Valve Open/.test(menu), /Left side 15% full, hydrogen/.test(menu), /Right side 15% full, hydrogen/.test(menu), /Close/.test(menu), /Unpipe/.test(menu)], [true, true, true, true, true]);
    await hit('#ctx [data-cmd="gasFlip"]'); await ev(`run(60,()=>!W.obj('${ids.gvalve}').on)`); ok('Close works from the menu', await ev(`return !!W.obj('${ids.gvalve}').on`), false);
    await ev(`U.hideCtx();S.les.gas=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='gas tank';q.dispatchEvent(new Event('input'));U.hud()`);
    await hit('[data-x="fg:open:les:gas"]'); await shot(`guide-${who}`); const lesson = await text('#helppage');
    ok(`${who}: the lesson says where gas comes from and is written for this device`, [/An electrolyser makes them/.test(lesson), lesson.includes(finger ? 'tap two ports' : 'click two ports'), /undefined|NaN|[{}|]/.test(lesson)], [true, true, false]);
    await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('the topic, recipes and power list give the same numbers', await ev(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' ').replace(/ ([,.])/g,'$1');const t=f('how:Gas tanks, pipes and pumps');return [t.includes('100 units, one port. It stands inside'),t.includes('500 units, one port. It stands outside'),t.includes('2 units/min, 1.5 kW'),/hydrogen, oxygen, fuel mixture, carbon dioxide, also mixed/.test(t),/An\\s+Electrolyser\\s+makes hydrogen and oxygen/.test(t),f('how:What uses power').includes('1.5 kW, only while it moves gas'),f('rec:gtankl').includes('Holds 500 units'),f('rec:gpipe').includes('One print gives 4'),l.some(e=>/undefined|NaN/.test(e.h)&&/gas/i.test(e.h))]`), [true, true, true, true, true, true, true, true, false]);

  // ---- mixtures and amounts ----
  const A = dev(1, 'gtank', 8, 14, { gas: { h2: 60, o2: 20 } }), B = dev(2, 'gtankl', 40, -28, { gas: { co2: 40 } }), C = dev(3, 'gtank', 80, 14);
  await lab(A + B + C); ok('apart they keep their own', await gas(`return [has(1),has(2),has(3)]`), [{ h2: 60, o2: 20 }, { co2: 40 }, {}]);
  ok('joined, every tank gets the same mixture and level', await gas(`G.joinPorts('g1:io','g2:io');G.joinPorts('g2:io','g3:io');return [has(1),has(2),has(3),full('g1:io'),full('g3:io'),all()]`), [{ co2: 5.714286, h2: 8.571429, o2: 2.857143 }, { co2: 28.571429, h2: 42.857143, o2: 14.285714 }, { co2: 5.714286, h2: 8.571429, o2: 2.857143 }, .171429, .171429, { co2: 40, h2: 60, o2: 20 }]);
  ok('split again, nothing is lost and each side keeps its share', await gas(`const l=G.pipesOn(o(3));const n=G.cutPipes(l);return [n,has(3),all(),G.sameNet('g1:io','g2:io'),G.sameNet('g2:io','g3:io')]`), [1, { co2: 5.714286, h2: 8.571429, o2: 2.857143 }, { co2: 40, h2: 60, o2: 20 }, true, false]);
  ok('a thousand times apart and together changes no amount', await gas(`for(let i=0;i<1000;i++){G.joinPorts('g2:io','g3:io');G.takeGas('g3:io',1e-3);G.addGas('g1:io',{h2:.001*3/4});G.cutPipes(G.pipesOn(o(3)));}G.joinPorts('g2:io','g3:io');const m=all(),n=m.h2+m.o2+m.co2;for(let i=0;i<1000;i++){G.settleGas();W.relink();}return [Math.abs(n-(120-1+.75))<1e-6,JSON.stringify(all())===JSON.stringify(m)]`), [true, true]);

  // ---- the way in for other machines ----
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 50, o2: 25 } }) + dev(2, 'gtank', 40, 14) + dev(3, 'gvalve', 80, 20));
  ok('takeGas takes the mixture by its shares', await gas(`return [mix(G.takeGas('g1:io',15)),has(1)]`), [{ h2: 10, o2: 5 }, { h2: 40, o2: 20 }]);
  ok('takeOnly takes one gas, never more than there is', await gas(`return [r6(G.takeOnly('g1:io','o2',5)),r6(G.takeOnly('g1:io','o2',99)),G.takeOnly('g1:io','o2',5),has(1)]`), [5, 15, 0, { h2: 40 }]);
  ok('addGas takes what fits and says how much, by its shares', await gas(`const a=mix(G.addGas('g1:io',{o2:120,co2:120}));return [a,has(1),r6(G.gasRoom('g1:io')),mix(G.addGas('g1:io',{o2:1}))]`), [{ co2: 30, o2: 30 }, { co2: 30, h2: 40, o2: 30 }, 0, {}]);
  ok('nonsense and ports without a tank take nothing', await gas(`return [G.addGas('g1:io',{o2:-5,h2:NaN,co2:Infinity}),G.addGas('g3:a',{o2:5}),G.addGas('g9:io',{o2:5}),G.takeGas('g2:io',5),G.takeGas('nope',5),G.takeGas('g1:io',-1),G.gasFill('g3:a'),mix(all())]`), [{}, {}, {}, {}, {}, {}, 0, { co2: 30, h2: 40, o2: 30 }]);
  ok('moveGas can move one gas: a filter', await gas(`const a=mix(G.moveGas('g1:io','g2:io',20,'co2'));return [a,has(1),has(2),mix(G.moveGas('g1:io','g1:io',5))]`), [{ co2: 20 }, { co2: 10, h2: 40, o2: 30 }, { co2: 20 }, {}]);
  ok('a gas that does not exist yet goes along like any other', await gas(`G.addGas('g2:io',{n2:30});G.joinPorts('g1:io','g2:io');return [has(2).n2,G.mixRows(o(2).gas).find(r=>r.k==='n2').n,all().n2]`), [15, 'N2', 30]);

  // ---- a valve ----
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 100 } }) + dev(2, 'gvalve', 32, 20) + dev(3, 'gtank', 56, 14, { gas: { o2: 100 } }), [['g1:io', 'g2:a'], ['g2:b', 'g3:io']]);
  ok('closed it keeps gases apart, also over time', await gas(`go(30);return [has(1),has(3)]`), [{ h2: 100 }, { o2: 100 }]);
  ok('its menu opens the window with the warning first', await gas(`U.use('g2','gasFlip');U.hud();return [!!o(2).on,document.querySelector('.gasnote').textContent]`), [false, 'Opening it mixes hydrogen with oxygen. A gas filter can take them apart again.']);
  await shot('valve-warning'); await click('[data-x="gasFlip"]');
  ok('open it is one network, closed again each side keeps what it has', await gas(`const a=[has(1),G.sameNet('g2:a','g2:b')];G.setGas(o(2),0);G.takeGas('g1:io',50);return [...a,has(1),has(3)]`), [{ h2: 50, o2: 50 }, true, { h2: 25, o2: 25 }, { h2: 50, o2: 50 }]);
  await ev(`U.panel(null)`);
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 90, o2: 5 } }) + dev(2, 'gvalve', 32, 20) + dev(3, 'gtankl', 56, -28, { gas: { co2: 7 } }), [['g1:io', 'g2:a'], ['g2:b', 'g3:io']]);
  ok('closed it holds for eight hours away', await gas(`calm();M.catchUp(8*3600);return [has(1),has(3)]`), [{ h2: 90, o2: 5 }, { co2: 7 }]);
  // joining tanks with other gases asks twice
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 100 } }) + dev(3, 'gtank', 56, 14, { gas: { o2: 100 } }), [], `S.bag={gpipe:2};gm.wire={a:'g1:io',gas:1}`);
  ok('a pipe that would mix gases asks for a second press', await gas(`document.querySelectorAll('.float').forEach(e=>e.remove());const at=G.portAt('g3:io');I.act(...at);const a=[M.P.cur?.k||null,M.P.queue.length,[...document.querySelectorAll('.float')].some(e=>/^Mixes hydrogen with oxygen/.test(e.textContent))];I.act(...at);run(10,()=>S.gasPipes.length);return [...a,S.gasPipes.length,has(1)]`), [null, 0, true, 1, { h2: 50, o2: 50 }]);

  // ---- agreeing to a mixture: asked for what really mixes, also behind running pumps, and looked at again when the pipe is laid ----
  const T = (id, x, g) => dev(id, 'gtank', x, 14, g ? { gas: g } : {}), PU = (id, x, on = 1) => dev(id, 'gpump', x, 34, on ? { on: 1 } : {}), VA = (id, x, on) => dev(id, 'gvalve', x, 36, on ? { on: 1 } : {});
  // go to ports by pressing them, with 5 pipes in the backpack. warn: the last warning. lay: until nobody walks any more. pipes: how many are laid and how many are left
  const HAND = `const press=(...l)=>{for(const p of l)I.act(...G.portAt(p));},warn=()=>[...document.querySelectorAll('.float')].map(e=>e.textContent).filter(t=>/mixes/i.test(t)).at(-1)||'',clear=()=>document.querySelectorAll('.float').forEach(e=>e.remove()),
    lay=()=>run(30,()=>!M.P.cur&&!M.P.queue.length),pipes=()=>[S.gasPipes.length,S.bag.gpipe||0];clear();S.bag={gpipe:5};gm.wire={a:null,gas:1};`;
  const HO = 'hydrogen with oxygen', three = (l, m, r) => T(1, 8, l) + T(2, 40, m) + T(3, 72, r);
  await lab(three({ h2: 60 }, null, { o2: 60 }));
  ok('two pipes one after the other: the second counts the first, and asks', await gas(`${HAND}press('g1:io','g2:io','g2:io','g3:io');const a=[warn(),M.P.queue.length+!!M.P.cur];lay();return [...a,pipes(),all(),has(3)]`), [`Mixes ${HO}. Click again to join`, 1, [1, 4], { h2: 60, o2: 60 }, { o2: 60 }]);
  await lab(three({ h2: 60 }, null, { o2: 60 }));
  ok('pressed again, both are laid', await gas(`${HAND}press('g1:io','g2:io','g2:io','g3:io','g3:io');lay();return [pipes(),has(2),all()]`), [[2, 3], { h2: 40 / 2, o2: 20 }, { h2: 60, o2: 60 }]);
  await lab(three({ h2: 60 }, null, { h2: 30 })); ok('the same gas twice asks nothing', await gas(`${HAND}press('g1:io','g2:io','g2:io','g3:io');lay();return [warn(),pipes(),has(2)]`), ['', [2, 3], { h2: 30 }]);
  await lab(three({ h2: 40, o2: 20 }, null, null)); ok('a mixture that is there already may go to empty tanks', await gas(`${HAND}press('g1:io','g2:io','g2:io','g3:io');lay();return [warn(),pipes(),all()]`), ['', [2, 3], { h2: 40, o2: 20 }]);
  await lab(three(null, null, { o2: 60 }));
  ok('gas that came while walking stops the pipe, which stays in the backpack', await gas(`${HAND}press('g2:io','g3:io');G.addGas('g2:io',{h2:50});lay();const a=[warn(),pipes(),has(2),has(3)];clear();press('g2:io','g3:io');const b=[warn(),pipes()];press('g3:io');lay();return [a,b,pipes(),all()]`),
    [[`Now mixes ${HO}. Connect it again to agree`, [0, 5], { h2: 50 }, { o2: 60 }], [`Mixes ${HO}. Click again to join`, [0, 5]], [1, 4], { h2: 50, o2: 60 }]);
  await lab(three(null, { h2: 50 }, { o2: 60 }));
  ok('agreed to two gases is not agreed to three', await gas(`${HAND}press('g2:io','g3:io','g3:io');G.addGas('g3:io',{co2:5});lay();return [warn(),pipes(),all()]`), [`Now mixes hydrogen with carbon dioxide and oxygen. Connect it again to agree`, [0, 5], { co2: 5, h2: 50, o2: 60 }]);
  await lab(three(null, { h2: 50 }, { o2: 60 }));
  ok('and when nothing mixes any more, the pipe is laid', await gas(`${HAND}press('g2:io','g3:io','g3:io');G.takeGas('g3:io',60);lay();return [warn(),pipes(),all()].slice(1)`), [[1, 4], { h2: 50 }]);
  await lab(three(null, { h2: 50 }, { o2: 60 }));
  ok('one yes is for one pipe: cut and joined again it asks again', await gas(`${HAND}press('g2:io','g3:io','g3:io');lay();G.cutPipes(S.gasPipes);o(2).gas={h2:50};o(3).gas={o2:60};clear();press('g2:io','g3:io');return [warn(),M.P.queue.length+!!M.P.cur,S.gasPipes.length]`), [`Mixes ${HO}. Click again to join`, 0, 0]);
  // hydrogen, then an empty inlet of a running pump with oxygen behind it
  const FEED = T(1, 8, { h2: 60 }) + PU(2, 40) + T(3, 72, { o2: 20 }), FED = [['g2:out', 'g3:io']];
  await lab(FEED, FED); ok('a pipe to the inlet of a running pump asks for the oxygen behind it', await gas(`${HAND}press('g1:io','g2:in');const a=[warn(),pipes()];go(5);const b=has(3);press('g2:in');lay();o(1).gas={h2:60};o(3).gas={o2:20};go(10);return [...a,b,pipes(),has(1),has(3)]`), [`Mixes ${HO}. Click again to join`, [1, 5], { o2: 20 }, [2, 4], { h2: 40 }, { h2: 20, o2: 20 }]);
  await lab(T(1, 8, { h2: 60 }) + PU(2, 40, 0) + T(3, 72, { o2: 20 }), FED); ok('a pump that is off asks when it goes on, not at the pipe', await gas(`${HAND}press('g1:io','g2:in');lay();const a=[warn(),pipes()];U.use('g2','gasFlip');U.hud();return [...a,!!o(2).on,document.querySelector('.gasnote')?.textContent,has(3)]`), ['', [2, 4], false, `It adds to what is there: this mixes ${HO}. A gas filter can take them apart again.`, { o2: 20 }]);
  await ev(`U.panel(null)`);
  await lab(T(1, 8, { h2: 60 }) + PU(2, 40, 0) + T(3, 72, { o2: 20 }), FED); ok('the pump went on while walking: the pipe is not laid', await gas(`${HAND}press('g1:io','g2:in');G.setGas(o(2),1);lay();return [warn(),pipes(),has(3)]`), [`Now mixes ${HO}. Connect it again to agree`, [1, 5], { o2: 20 }]);
  // a valve in front of such a pump
  const GATE = T(1, 4, { h2: 60 }) + VA(2, 24) + PU(3, 44) + T(4, 72, { o2: 20 }), GP = [['g1:io', 'g2:a'], ['g2:b', 'g3:in'], ['g3:out', 'g4:io']];
  await lab(GATE, GP); ok('a valve that feeds a running pump warns first', await gas(`U.use('g2','gasFlip');U.hud();go(5);return [!!o(2).on,document.querySelector('.gasnote')?.textContent,has(4)]`), [false, `Opening it mixes ${HO}. A gas filter can take them apart again.`, { o2: 20 }]);
  await click('[data-x="gasFlip"]'); ok('and opens after that', await gas(`const a=!!o(2).on;o(1).gas={h2:60};o(4).gas={o2:20};go(10);return [a,has(4),all()]`), [true, { h2: 20, o2: 20 }, { h2: 60, o2: 20 }]); await ev(`U.panel(null)`);
  await lab(GATE, GP); ok('the window agrees only to what it showed', await gas(`U.use('g2','gasFlip');U.hud();o(4).gas={co2:20};document.querySelector('[data-x="gasFlip"]').click();const a=[!!o(2).on,document.querySelector('.gasnote').textContent,document.querySelector('.bsay')?.textContent];document.querySelector('[data-x="gasFlip"]').click();const b=!!o(2).on;U.panel(null);return [...a,b]`),
    [false, 'Opening it mixes hydrogen with carbon dioxide. A gas filter can take them apart again.', 'This now mixes hydrogen with carbon dioxide. Press again to agree', true]);
  await lab(T(1, 4) + VA(2, 24) + PU(3, 44) + T(4, 72, { o2: 20 }), GP); ok('also when its window showed no warning yet', await gas(`gm.xmId=2;U.panel('machine');U.hud();const n=!!document.querySelector('.gasnote');G.addGas('g1:io',{h2:9});document.querySelector('[data-x="gasFlip"]').click();const a=!!o(2).on;U.panel(null);return [n,a,all()]`), [false, false, { h2: 9, o2: 20 }]);
  // longer chains, forks and loops. what: the words for a pipe (two ports) or for switching a machine on, or null
  const what = async (things, pipes, ask) => { await lab(things, pipes); return gas(`const before=JSON.stringify(S.objs),m=${Array.isArray(ask) ? `G.joinMix(...${JSON.stringify(ask)})` : `G.turnMix(o(${ask}))`};return [m&&m.text,JSON.stringify(S.objs)===before]`); };
  const ROW = [['g2:out', 'g3:io'], ['g3:io', 'g4:in'], ['g4:out', 'g5:io']], row = (first, last, on = 1) => T(1, 4, first) + PU(2, 20) + T(3, 40) + PU(4, 60, on) + T(5, 80, last);
  ok('two running pumps in a row are followed to the end', await what(row({ h2: 9 }, { o2: 9 }), ROW, ['g1:io', 'g2:in']), [HO, true]);
  ok('a pump that is off ends the row', await what(row({ h2: 9 }, { o2: 9 }, 0), ROW, ['g1:io', 'g2:in']), [null, true]);
  ok('switching it on is then what mixes', await what(row({ h2: 9 }, { o2: 9 }, 0), [['g1:io', 'g2:in'], ...ROW], 4), [HO, true]);
  ok('the last pump may be switched on while the gas is still two tanks away', await what(row({ h2: 9 }, { h2: 9 }, 0), [['g1:io', 'g2:in'], ...ROW], 4), [null, true]);
  ok('a running pump only takes gas away from its inlet', await what(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40, { o2: 9 }), [['g1:io', 'g2:in']], ['g2:out', 'g3:io']), [HO, true]);
  ok('an empty inlet with oxygen behind the pump asks for hydrogen', await what(T(1, 4) + PU(2, 20) + T(3, 40, { o2: 9 }) + T(4, 60, { h2: 9 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']], ['g4:io', 'g1:io']), ['oxygen with hydrogen', true]);
  ok('the same gas behind the pump asks nothing', await what(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40) + T(4, 60, { h2: 9 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']], ['g4:io', 'g3:io']), [null, true]);
  const RING = [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g4:in'], ['g4:out', 'g1:io']], ring = (a, b, more, on = 1) => T(1, 4, a) + PU(2, 20) + T(3, 40, b) + PU(4, 60, on) + T(5, 80, more);
  ok('pumps in a loop end, and a gas that joins them mixes', await what(ring({ h2: 9 }, null, { o2: 9 }), RING, ['g5:io', 'g3:io']), [HO, true]);
  ok('the same gas may join a loop', await what(ring({ h2: 9 }, null, { h2: 9 }), RING, ['g5:io', 'g3:io']), [null, true]);
  ok('closing a loop with one gas is fine', await what(ring({ h2: 9 }, null, null, 0), RING, 4), [null, true]);
  ok('closing a loop with two is not', await what(ring(null, { o2: 9 }, null, 0) + T(6, 98, { h2: 9 }) + PU(7, 98), [...RING, ['g6:io', 'g7:in'], ['g7:out', 'g5:io'], ['g5:io', 'g1:io']], 4), ['oxygen with hydrogen', true]);
  await lab(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40) + PU(4, 60) + T(5, 80) + T(6, 98, { o2: 9 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g1:io', 'g4:in'], ['g4:out', 'g5:io']]);
  ok('gas does not run back through a pump: the inlet and the other branch stay clean', await gas(`return [...G.joinMix('g6:io','g5:io').ok]`), [[5, ['h2', 'o2']], [6, ['h2', 'o2']]]);
  ok('an empty tank behind a mixture that is being made asks nothing', await what(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40, { o2: 9 }) + T(4, 60), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']], ['g3:io', 'g4:io']), [null, true]);
  ok('more hydrogen for a pump that mixes it does ask', await what(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40, { o2: 9 }) + T(4, 60, { h2: 9 }), [['g1:io', 'g2:in'], ['g2:out', 'g3:io']], ['g4:io', 'g1:io']), [HO, true]);
  ok('one empty tank behind two running pumps with other gases asks', await what(T(1, 4, { h2: 9 }) + PU(2, 20) + T(3, 40, { o2: 9 }) + PU(4, 60) + T(5, 80), [['g1:io', 'g2:in'], ['g3:io', 'g4:in'], ['g2:out', 'g4:out']], ['g4:out', 'g5:io']), [HO, true]);
  await lab(ring({ h2: 60 }, { o2: 30 }), RING); ok('a loop that runs keeps every unit', await gas(`go(60);return all()`), { h2: 60, o2: 30 });

  // ---- the pump ----
  const PUMP = [['g1:io', 'g2:in'], ['g2:out', 'g3:io']], pumped = (l, r, on = 1) => lab(dev(1, 'gtank', 8, 14, { gas: l }) + dev(2, 'gpump', 32, 20, on ? { on: 1 } : {}) + dev(3, 'gtank', 60, 14, r ? { gas: r } : {}), PUMP);
  await pumped({ h2: 60, o2: 20 }, { co2: 20 }, 0);
  ok('a pump that is off moves nothing and uses nothing', await gas(`return [go(10),has(3),G.pumpState(o(2))]`), [0, { co2: 20 }, 'Switched off']);
  ok('on, it moves 2 units a second of the mixture, for 1.5 kW', await gas(`G.setGas(o(2),1);const k=go(10);return [k,has(1),has(3),G.pumpState(o(2))]`), [.25, { h2: 45, o2: 15 }, { co2: 20, h2: 15, o2: 5 }, 'Pumping']);
  ok('it stops by itself when nothing is left, and then uses nothing', await gas(`const a=go(30);return [a,go(10),has(1),has(3),G.pumpState(o(2))]`), [.75, 0, {}, { co2: 20, h2: 60, o2: 20 }, 'Nothing left to pump']);
  await pumped({ h2: 100 }, { h2: 90 }); ok('it fills a fuller tank and stops when that is full', await gas(`go(30);return [has(1),has(3),full('g3:io'),G.pumpState(o(2)),go(5)]`), [{ h2: 90 }, { h2: 100 }, 1, 'The outlet side is full', 0]);
  await pumped({ h2: 100 }); ok('without power it waits, and goes on after', await gas(`const a=go(10,.05,0),b=has(3);calm(0);const s=G.pumpState(o(2));go(10);return [a,b,s,has(3)]`), [0, {}, 'No power', { h2: 20 }]);
  ok('on low power it is slower and uses as much for the same gas', await gas(`S.objs.push({id:40,k:'gtankl',big:0,x:0,y:0,w:26,h:16,e:0,dust:0});S.objs.pop();o(1).gas={h2:100};delete o(3).gas;W.relink();let kwh=0;for(let i=0;i<400;i++){S.t=D.DAY+40;S.power=S.core=7;gm.cut=false;M.sim(.05);kwh+=(gm.draws.gpump||0)*.05;}const n=has(3).h2;return [n>0&&n<40,Math.abs(kwh/n-.0125)<1e-6,all()]`), [true, true, { h2: 100 }]);
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 100 } }) + dev(2, 'gpump', 32, 20, { on: 1 }) + dev(3, 'gtank', 60, 14), [['g1:io', 'g2:in']]);
  ok('it says which pipe is missing', await gas(`const a=G.pumpState(o(2));S.gasPipes=[['g2:out','g3:io']];W.relink();const b=G.pumpState(o(2));S.gasPipes=[['g1:io','g2:in'],['g2:out','g1:io']];W.relink();return [a,b,G.pumpState(o(2)),go(5)]`), ['Needs a gas pipe on the outlet', 'Needs a gas pipe on the inlet', 'Inlet and outlet are one network', 0]);
  ok('the power window and the forecast count it', await gas(`S.gasPipes=${JSON.stringify(PUMP)};W.relink();go(1);U.panel('power');U.hud();const t=document.querySelector('#pinfo').innerText.replace(/\\s+/g,' '),end=p=>{S.objs=S.objs.filter(q=>q.k!=='solar');S.core=S.power=p;S.t=D.DAY+40;gm.cut=false;M.sim(.05);return M.forecast();};const w=/Gas pumps 1 pumping, 1.5 kW each 1.5/.test(t);U.panel(null);const a=end(10);G.setGas(o(2),0);const b=end(10);return [w,a.off<b.off||a.off!==null&&b.off===null]`), [true, true]);

  // ---- away and playing give the same ----
  const chain = `${dev(1, 'gtank', 8, 14, { gas: { h2: 90 } })}${dev(2, 'gpump', 28, 18, { on: 1 })}${dev(3, 'gtank', 50, 14, { gas: { o2: 30 } })}${dev(4, 'gpump', 70, 18, { on: 1 })}${dev(5, 'gtankl', 80, -28, { gas: { co2: 10 } })}`, CH = [['g1:io', 'g2:in'], ['g2:out', 'g3:io'], ['g3:io', 'g4:in'], ['g4:out', 'g5:io']];
  const runs = []; for (const dt of [.016, .05, 1]) { await lab(chain, CH); runs.push(await gas(`const k=go(48,${dt});return [k,has(1),has(3),has(5),all()]`)); }
  const close = (a, b, e) => typeof a === 'number' ? Math.abs(a - b) < e : Object.keys({ ...a, ...b }).every(k => close(a[k] ?? 0, b[k] ?? 0, e));
  ok('two pumps in a row: small steps, big steps and steps of a second end the same', [close(runs[0], runs[1], .1), close(runs[1], runs[2], .3), runs.every(r => close(r[4], { h2: 90, o2: 30, co2: 10 }, 1e-5))], [true, true, true]); if (!close(runs[1], runs[2], .3)) console.log(JSON.stringify(runs));
  await lab(chain, CH, `S.power=S.core=20;`); ok('a minute away pumps like a minute at home', await gas(`calm();M.catchUp(60);const a=[has(1),has(5),all()];return [(a[0].h2||0)<1,a[1].co2===10,a[2]]`), [true, true, { co2: 10, h2: 90, o2: 30 }]);

  await lab(chain, CH); const night = await gas(`calm();let t=performance.now();M.catchUp(8*3600);t=performance.now()-t;return [has(1),has(3),has(5),all(),t]`);
  await lab(chain, CH); const steps = await gas(`for(let i=0;i<8*3600;i++)M.sim(1);return [has(1),has(3),has(5),all()]`);
  await lab('', []); const none = await gas(`calm();const t=performance.now();M.catchUp(8*3600);return performance.now()-t`);
  ok('eight hours away is eight hours of steps of a second, and about as fast as without gas', [close(night[0], steps[0], .01), close(night[1], steps[1], .01), close(night[2], steps[2], .01), close(night[3], { h2: 90, o2: 30, co2: 10 }, 1e-5), night[4] < none * 2 + 1500], [true, true, true, true, true]); console.log(`     8 hours away: ${Math.round(night[4])} ms with two pumps, ${Math.round(none)} ms without gas`);

  // ---- gauges ----
  await pumped({ h2: 60 }, { h2: 10 });
  ok('a gauge says which way the gas goes', await gas(`const f=(id)=>F.gasNow(id).map(x=>[x.dir,x.rate]),a=f('g1');U.panel(null);gm.xmId=3;U.panel('machine');U.hud();const m=document.querySelector('#mstat'),w=m.innerText.replace(/\\s+/g,' '),say=m.querySelector('.meter.gas').getAttribute('aria-label').split('. ')[0];U.panel(null);G.setGas(o(2),0);return [a,say,w,f('g1')[0][1]]`), [[['out', 2]], 'Takes in 2 units/min of hydrogen', '2 units/min 10% full 10 of 100 units.', 0]);

  ok('every gas window has its own name and icon in the title, also right after another one', await gas(`const l=[];S.objs.push({...o(2),id:4,k:'gvalve',w:12,h:8},{...o(1),id:5,k:'gtankl',w:26,h:16,x:${X0 + 40},y:${Y0 - 28}});W.relayout();for(const id of [1,2,4,5]){gm.xmId=id;U.panel('machine');U.hud();const t=document.querySelector('#mtitle'),d=document.createElement('div');d.innerHTML=D.ic(o(id).k);l.push(t.textContent===D.ITEMN[o(id).k]+' #'+id&&t.parentElement.querySelector(':scope > img.i').src===d.firstChild.src);U.panel(null);}return l`), [true, true, true, true]);
  // the windows at the sizes of tests/field-guide.mjs
  const tight = [];
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await screen(w, h, !!phone); await pumped({ h2: 60, o2: 20, co2: 5 }, { h2: 10 });
    for (const id of [1, 2]) { const bad = await gas(`gm.xmId=${id};U.panel('machine');U.hud();const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button')].filter(e=>e.offsetParent).map(e=>e.getBoundingClientRect()),cross=b.some((x,i)=>b.some((y,j)=>i<j&&x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1)),l=[r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight+1,p.scrollWidth>p.clientWidth+1,[...p.querySelectorAll('[data-x^="gas"]')].map(e=>e.getBoundingClientRect()).some(q=>q.width<43.5||q.height<43.5),cross];U.panel(null);return l.some(Boolean)?l:null`); if (bad) tight.push([w, h, id, bad]); }
  }
  ok('the windows of a tank and a pump fit every screen, with buttons for a finger', tight, []); await screen(1440, 900, false); await zoom(2);

  // ---- how far a pipe reaches ----
  const FAR = [[6, 4], [7, 4], [8, 4], [9, 4]], long = more => farm(FAR, WALL, `S.tech.gas=1;gm.paused=true;${dev(1, 'gtank', 8, 12, { gas: { h2: 60 } })}${dev(2, 'gtank', 64, 12, { gas: { h2: 20 } })}S.gasPipes=[['g1:io','g2:io']];W.relayout();${more || ''}`);
  await long(); ok('dragged too far a pipe hangs loose and carries nothing, and fits again on the way back', await gas(`const a=[has(1),has(2)];I.startMove('g2');I.dragItem(${X0 + 187},${Y0 + 20});U.hud();const l=[G.sameNet('g1:io','g2:io'),G.longPipes().length,document.querySelector('#goal').textContent.replace(/^.*?\\. ?(?=A gas)/,'')];G.takeGas('g1:io',10);I.endMove(false);return [a,l,S.gasPipes.length,G.sameNet('g1:io','g2:io'),has(1),has(2)]`),
    [[{ h2: 40 }, { h2: 40 }], [false, 1, 'A gas pipe is too short. Press ✓ and it comes loose, ✕ puts it back.'], 1, true, { h2: 35 }, { h2: 35 }]);
  await long(); ok('left there, the pipe comes back to the backpack and every tank keeps its gas', await gas(`I.startMove('g2');I.dragItem(${X0 + 187},${Y0 + 20});I.endMove(true);return [gm.arr,S.gasPipes,S.bag.gpipe,has(1),has(2)]`), [false, [], 1, { h2: 40 }, { h2: 40 }]);
  await long(); ok('without room for the pipe the tank stays in hand', await gas(`S.bag={iron:D.bagCap()*D.maxN('iron','bag')};I.startMove('g2');I.dragItem(${X0 + 187},${Y0 + 20});I.endMove(true);const a=[gm.arr,S.gasPipes.length];I.endMove(false);return [...a,G.sameNet('g1:io','g2:io'),all()]`), [true, 1, true, { h2: 80 }]);
  ok('a new pipe over that distance is refused', await gas(`S.gasPipes=[];o(2).x=${X0 + 180};W.relayout();return G.gasWhy('g1:io','g2:io')`), 'Too far. Place it closer, or a valve in between');

  // ---- a very large network ----
  await screen(390, 844, true); await zoom(1);
  const many = pipes => farm([...Array(6)].flatMap((_, y) => [...Array(6)].map((_, x) => [6 + x, 4 - y])), WALL, `S.tech.gas=1;gm.paused=true;let id=1;for(let y=0;y<18;y++)for(let x=0;x<18;x++){S.objs.push({id:id++,k:'gtank',big:0,x:${X0}+6+x*18,y:${Y0}+40-y*18,w:14,h:16,e:0,dust:0,gas:{h2:10+x,o2:y}});}S.nid=id;${pipes ? `for(let i=1;i<id;i++){if(i%18)S.gasPipes.push(['g'+i+':io','g'+(i+1)+':io']);if(i+18<id)S.gasPipes.push(['g'+i+':io','g'+(i+18)+':io']);}` : ''}W.relayout();`);
  const speed = () => gas(`const R=await import('/js/render.js');gm.panned=true;gm.camX=${X0 + 60};gm.camY=${Y0 - 160};let t=performance.now();for(let i=0;i<40;i++)R.draw();t=(performance.now()-t)/40;let s=performance.now();for(let i=0;i<200;i++)M.sim(.05);return [t,(performance.now()-s)/200,S.gasPipes.length,G.gasNet('g1:io').tanks.length]`);
  await many(false); const bare = await speed(); await many(true); const full = await speed();
  ok('324 tanks and 612 pipes add little to the drawing on a phone', [full[2], full[3], full[0] - bare[0] < 8, full[1] < 4], [612, 324, true, true]); console.log(`     drawing ${bare[0].toFixed(1)} ms without pipes, ${full[0].toFixed(1)} ms with; a step ${full[1].toFixed(2)} ms`);
  await screen(1440, 900, false); await zoom(2);

  // ---- moving and picking up ----
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 100 } }) + dev(2, 'gtank', 56, 14, { gas: { h2: 100 } }), [['g1:io', 'g2:io']], `S.bag={};`);
  ok('moving a tank keeps its pipes and gas', await gas(`I.startMove('g2');I.dragItem(${X0 + 87},${Y0 + 24});const at=[o(2).x,o(2).y];I.endMove(true);return [at[0]!==${X0 + 56},o(2).x===at[0],S.gasPipes.length,all(),G.sameNet('g1:io','g2:io')]`), [true, true, 1, { h2: 200 }, true]);
  ok('picking one up gives it and its pipe back and keeps its own gas apart', await gas(`U.use('g2','take');return [S.bag,S.gasPipes,has(1),S.gasKept.map(q=>[q.k,mix(q.gas)]),all(),G.keptGas('gtank'),G.keptGas('gtankl')]`), [{ gtank: 1, gpipe: 1 }, [], { h2: 100 }, [['gtank', { h2: 100 }]], { h2: 200 }, '100 units (hydrogen)', '']);
  ok('the next tank of that size starts with it, a large one does not', await gas(`S.bag={gtank:1,gtankl:1,gpipe:1};const at=(k,x,y=${Y0 + 12})=>{const [w,h]=D.SIZE[k];Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 48}});M.finish({k:'build',kind:k,x,y,w,h});return S.objs.at(-1);};const a=at('gtankl',${X0 + 72},${Y0 - 28}),b=at('gtank',${X0 + 36});return [mix(a.gas),mix(b.gas),S.gasKept,all()]`), [{}, { h2: 100 }, [], { h2: 200 }]);
  ok('a full backpack leaves it where it is', await gas(`G.joinPorts('g1:io','g'+S.objs.at(-1).id);const cap=D.bagCap();S.bag={iron:cap*D.maxN('iron','bag')};U.use('g1','take');return [!!o(1),S.gasPipes.length,all()]`), [true, 1, { h2: 200 }]);

  // ---- saving ----
  await lab(dev(1, 'gtank', 8, 14, { gas: { h2: 60.5, o2: 20.25 } }) + dev(2, 'gvalve', 32, 20, { on: 1 }) + dev(3, 'gtankl', 60, -28), [['g1:io', 'g2:a'], ['g2:b', 'g3:io']], `S.gasKept=[{k:'gtank',gas:{co2:12}}];gm.paused=false;`);
  const before = await gas(`return [S.gasPipes,has(1),has(3),all(),o(2).on]`); await reload();
  ok('saving and opening again changes nothing', await gas(`return [S.gasPipes,has(1),has(3),all(),o(2).on]`), before); await ev(`gm.paused=true`);
  for (const f of ['v187', 'v206', 'v219']) ok(`a farm from ${f} opens, with no gas and nothing repaired for it`, await ev(`const d=${readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8')};const s=V.merge(d.objs?d:d.save||d);return [s.v,s.gasPipes,s.gasKept,s.objs.length===(d.objs||d.save.objs).length]`), [7, [], [], true]);
  ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S)),t=(id,k,m)=>({id,k,x:400,y:320,w:3,h:3,...m});s.objs=[t(1,'gtank',{gas:{h2:900,'__x':5,o2:-4,co2:'7'}}),t(2,'gvalve',{gas:{h2:5},on:'yes'}),t(3,'gtank',{gas:[1,2]}),t(4,'gpump',{on:0}),t(5,'gtankl',{gas:{xe:7},on:1})];s.gasPipes=[['g1:io','g2:a'],['g2:a','g1:io'],['g1:io','g1:io'],['g1:io','g9:io'],['g2:a','g2:b'],['g4:x','g1:io'],'no',null,['g4:in','g3:io']];s.gasKept=[{k:'gtank',gas:{h2:5}},{k:'gvalve',gas:{h2:5}},null,{k:'gtank',gas:{h2:NaN}},{k:'constructor',gas:{h2:1}}];const m=V.merge(s);const bad=V.merge({...s,gasPipes:7,gasKept:'x'});return [m.objs.map(q=>[q.w,q.h,q.gas||null,q.on||0]),m.gasPipes,m.gasKept,bad.gasPipes,bad.gasKept]`),
    [[[14, 16, { h2: 100 }, 0], [12, 8, null, 1], [14, 16, null, 0], [16, 12, null, 0], [26, 16, { xe: 7 }, 0]], [['g1:io', 'g2:a'], ['g4:in', 'g3:io']], [{ k: 'gtank', gas: { h2: 5 } }], [], []]);
  ok('a dome that is repaired knows which of them stand inside', await ev(`const R=await import('/js/dome-repair.js');const e=R.evidence({objs:[{k:'gtank',x:400,y:320,w:14,h:16},{k:'gpump',x:430,y:320,w:16,h:12},{k:'gtankl',x:430,y:290,w:26,h:16}]});return [e.home.map(o=>o.k),e.out.filter(o=>o.k==='gtankl').length]`), [['gtank', 'gpump'], 1]);

  // ---- the farm with gas for trying things out ----
  const code = saveCode(gasFarm());
  await ev(`U.panel('settings');document.querySelector('#code').value=${JSON.stringify(code)};document.querySelector('#imp').click();gm.paused=true;document.querySelector('#modal').style.display='none'`); await sleep(100); await zoom(1);
  ok('the farm of the fixture opens without repairs, everything in place', await gas(`return [S.fixes||[],all(),S.gasPipes.length,S.objs.filter(q=>G.isGasDev(q)&&!W.fitsOut(q,'g'+q.id)).map(q=>q.k)]`), [[], { co2: 20, h2: 90, o2: 80 }, 4, []]);
  await ev(`Object.assign(M.P,{x:${X0 + 108},y:${Y0 + 34}});gm.panned=true;gm.camX=${X0 + 112}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;U.hud()`); await sleep(200); await shot('farm-off');
  ok('its valve and pump work', await gas(`G.setGas(o(2),1);G.setGas(o(5),1);go(20);return [has(1),has(3),has(4),has(6),all()]`), [{ h2: 15 }, { h2: 75 }, { o2: 40 }, { co2: 20, o2: 40 }, { co2: 20, h2: 90, o2: 80 }]); await sleep(200); await shot('farm-on');
  if (shots) {
    await screen(390, 844, true); await zoom(1);
    await ev(`gm.touchy=true;gm.camX=${X0 + 156}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;U.hud()`);
    await sleep(200); await shot('farm-on-phone');
    await ev(`gm.lampsOff=true`); await sleep(200); await shot('farm-blackout-phone');
  }
  ok('nothing in the game gives gas: the dev window has the things, not the gas', await ev(`const t=await (await fetch('/js/dev.js')).text();return /addGas|gas\\.js/.test(t)`), false);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
