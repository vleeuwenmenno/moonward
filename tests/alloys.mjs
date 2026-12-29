// Materials of several ingredients in a gas furnace, in headless Chromium: project and numbers, choosing one by mouse and finger, slots for each ingredient, uneven belts that never block, data links, Keep making, Keep in stock without making too much, cancelling, saves with half-done work, old and damaged saves, nothing lost, frame rates, time away, the Field Guide, and that nothing older needs any of it.
// node tests/alloys.mjs [screenshot folder]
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

const ROOMS = [[6, 4], [7, 4], [8, 4]], WALL = [6, 4, 'S'];
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gtanks: [34, 20], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gmixer: [24, 16], electrolyser: [24, 16], gvent: [12, 10], xgasfurnace: [24, 16] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const lab = (things, pipes = [], more = '') => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.gasmix=S.tech.gasfurnace=S.tech.factory=S.tech.furnace=1;gm.paused=true;S.les={};${things}S.gasPipes=${JSON.stringify(pipes)};W.relayout();${more}`); // paused: only the test makes time pass
const T = (id, x, gas, more = {}) => dev(id, 'gtank', x, 14, { ...(gas ? { gas } : {}), ...more }), FI = (id, x, take, more = { on: 1 }) => dev(id, 'gfilter', x, 18, { take, ...more });
// has(id): what a tank holds. all: every unit there is. go(s, dt, p): time passes with p kWh stored all the time, 0 for a blackout
const KIT = `const G=await import('/js/gas.js'),Z=await import('/js/gas-furnace.js'),Q=await import('/js/machines.js'),X=await import('/js/gas-mix.js'),F=await import('/js/gas-ui.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,mix=m=>Object.fromEntries(Object.keys(m||{}).sort().map(k=>[k,r6(m[k])])),has=id=>mix(o(id).gas),
  all=()=>{const m={};for(const q of [...S.objs,...S.gasKept])for(const k in q.gas||{})m[k]=(m[k]||0)+q.gas[k];return mix(m);},
  calm=(p=20)=>{if(!(S.t>=60&&S.t<120))S.t=60;S.power=S.core=p;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;S.air=S.bar=S.setbar=1;gm.genOn=false;},
  go=(s,dt=.05,p=20)=>{let kwh=0;for(let i=0;i<Math.round(s/dt);i++){calm(p);M.sim(dt);kwh+=(Object.values(gm.draws).reduce((a,v)=>a+(v>0?v:0),0))*dt;}return r6(kwh);},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};calm();`;
const gas = code => ev(KIT + code);
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
// the same shape, with every number within 6 of what it should be: while a window is used, time goes on by itself
const about = (got, want, e = 6) => typeof want === 'number' && typeof got === 'number' && Math.abs(got - want) <= e ? want : want && typeof want === 'object' && got && typeof got === 'object' && Object.keys(got).join() === Object.keys(want).join() ? Array.isArray(want) ? want.map((w, i) => about(got[i], w, e)) : Object.fromEntries(Object.keys(want).map(k => [k, about(got[k], want[k], e)])) : got;
const like = (name, got, want) => ok(name, about(got, want), want);
// furnace 1 with tank 2 on its inlet
const oven = (gas, inv = {}, more = {}, tank = {}) => [dev(1, 'xgasfurnace', 8, 12, { inv, out: {}, prog: 0, ...more }) + T(2, 60, gas, tank), [['g1:fuel', 'g2:io']]];
const state = `[Z.burnState(o(1)),mix(o(1).inv),mix(o(1).out),r6(o(1).prog),has(2)]`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  const FUEL = { fuel: 100 }, STEEL = { pick: 'steel' };
  // ---- project, recipe, numbers ----
  ok('the project: Tier 3, after the gas furnace', await ev(`const t=D.TECH.alloys;return [t[0],t[1],t[3],D.costOf('alloys'),t[5]]`), ['Industry', 3, ['gasfurnace'], { sci2: 8, sci3: 8 }, 'Advanced materials']);
  ok('hardened steel: 2 iron plates and 1 titanium, 8 s, twice the fuel of an ordinary item', await gas(`const q={k:'xgasfurnace',pick:'steel'};return [D.MIXES.steel,Q.makes(q),Q.usesOf(q,'steel'),Q.secsOf(q),Q.fuelOf(q),Q.fuelOf({k:'xgasfurnace'})]`), [{ cost: { ironbar: 2, titanium: 1 }, t: 8 }, { steel: 'steel' }, { ironbar: 2, titanium: 1 }, 8, 2.5, 1.25]);
  ok('ceramics: 3 quartz and 1 ice, 6 s. Reinforced glass: 2 glass and 1 titanium, 8 s', await gas(`return [D.MIXES.ceramic,Q.mixFuel('ceramic'),D.MIXES.rglass,Q.mixFuel('rglass'),Object.keys(D.MIXES)]`), [{ cost: { quartz: 3, ice: 1 }, t: 6 }, 1.875, { cost: { glass: 2, titanium: 1 }, t: 8 }, 2.5, ['steel', 'ceramic', 'rglass']]);
  ok('every material of several ingredients has a name, a picture, a project and a page', await ev(`const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat();return Object.keys(D.MIXES).filter(k=>!(D.ITEMN[k]&&D.INFO[k]&&D.MATS.includes(k)&&D.canStore(k)&&D.gatesOf(k).every(t=>D.TECH[t])&&D.SPR[k].length===8&&D.SPR[k].every(r=>r.length===8&&[...r].every(c=>c==='.'||D.PAL[c]))&&l.find(e=>e.id==='mat:'+k)))`), []);
  // the rule of the plan: what could be made before still can, without a gas furnace. NEW lists what this phase added
  const NEW = await ev(`return Object.keys(D.MIXES)`);
  const need = await ev(`const mix=new Set(Object.keys(D.MIXES)),after=id=>[id,...D.TECH[id][3].flatMap(after)],late=id=>D.gatesOf(id).some(t=>D.TECH[t]&&after(t).includes('alloys'));
    // everything an electric furnace, grinder, press, centrifuge, compost bin, kitchen, seed table and the ground give
    const Q=await import('/js/machines.js'),have=new Set(['ice',...D.ORES,...D.KEYS,...D.SEEDS]);for(let go=true;go;){go=false;for(const b of Q.procs()){const m=Q.procOf(b).make;for(const k in m)if(have.has(k)&&!have.has(m[k])){have.add(m[k]);go=true;}}for(const r of D.RECIPES)if(r[0]!=='xgasfurnace'&&r[3].some(c=>Object.keys(c).every(k=>have.has(k)))){const k=r[0]==='beds'?'bed':r[0];if(!have.has(k)){have.add(k);go=true;}}}
    return [D.RECIPES.filter(r=>!late(r[0])&&r[3].some(c=>Object.keys(c).some(k=>mix.has(k)||k==='xgasfurnace'||!have.has(k)))).map(r=>r[0]),D.RECIPES.filter(r=>!late(r[0])).length,Object.keys(D.TECH).filter(t=>!after(t).includes('alloys')&&Object.keys(D.costOf(t)).some(k=>!have.has(k))),[...mix].filter(k=>have.has(k))]`);
  ok('every older recipe can be made with an electric furnace, and none needs a new material', [need[0], need[1] > 90, need[2], need[3]], [[], true, [], []]);
  ok('an electric furnace has no choice and takes no steel', await ev(`const Q=await import('/js/machines.js');return [Q.mixOf({k:'xfurnace',pick:'steel'}),Q.makes({k:'xfurnace',pick:'steel'}).steel??null,Object.values(D.MACH.furnace.make).includes('steel')]`), [null, null, false]);

  // ---- chosen and used the way a player does ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await lab(...oven(FUEL, { iron: 3 }), `gm.touchy=${finger};S.bag={ironbar:7,titanium:3,copper:2};`);
    ok(`${who}: before the project there is nothing to choose`, await gas(`win(1);return document.querySelectorAll('#machine [data-x^="xpick"]').length`), 0);
    await gas(`S.tech.alloys=1;win(1)`); await hit('[data-x="xpick:steel"]');
    ok(`${who}: choosing hardened steel gives the ore back and shows a slot for each ingredient`, await gas(`return [o(1).pick,o(1).inv,S.bag.iron,document.querySelectorAll('#minv [data-box="xmi1"] [data-cell], #minv [data-cell^="xmi1"]').length>=2]`), ['steel', {}, 3, true]);
    ok(`${who}: it says what it waits for`, await gas(`return Z.burnState(o(1))`), 'Waiting for 2 iron plates and 1 titanium');
    await hit('[data-x="xfeed"]'); ok(`${who}: Add all puts in both ingredients and nothing else`, await gas(`return [o(1).inv,S.bag.copper,S.bag.iron]`), [{ ironbar: 7, titanium: 3 }, 2, 3]);
    await gas(`go(4)`); await ev(`U.hud();document.querySelector("#machine").scrollTop=0`); await sleep(150); await shot(`a-window-${who}`);
    ok(`${who}: the window gives time, fuel and recipe`, await gas(`const t=win(1);return [/Making hardened steel, 8 min each/.test(t),/It burns 2.5 units/.test(t),/2 iron plates and 1 titanium for each/.test(t),/undefined|NaN/.test(t)]`), [true, true, true, false]);
    ok(`${who}: every button is big enough for a finger`, await ev(`return [...document.querySelectorAll('#machine button')].filter(b=>b.offsetParent).map(b=>[b.innerText,b.getBoundingClientRect().height]).filter(b=>b[1]<43.5)`), []);
    await hit('[data-x="mstop"]'); ok(`${who}: Cancel halfway gives every ingredient back`, await gas(`return [S.bag.ironbar,S.bag.titanium,mix(Object.fromEntries(Object.entries(o(1).inv).filter(e=>e[1]))),o(1).prog,o(1).pick]`), [7, 3, {}, 0, 'steel']);
    await hit('[data-x="xfeed"]'); await gas(`go(30)`); await hit('[data-x="xoutbag"]'); ok(`${who}: 7 plates and 3 titanium make 3 steel, and one plate is left`, await gas(`return [S.bag.steel,o(1).inv,has(2),Z.burnState(o(1))]`), [3, { ironbar: 1 }, { fuel: 88.75 + 2.5 }, 'Waiting for 1 iron plate and 1 titanium']);
    await hit('[data-x="xpick:"]'); ok(`${who}: back to ordinary smelting, with what was inside in the backpack`, await gas(`o(1).inv.copper=1;go(5);return [o(1).pick??null,S.bag.ironbar,o(1).out.copperbar]`), [null, 1, 1]);
    await ev(`U.panel(null);S.les.alloys=2;U.panel('help')`); if (finger && await ev(`return !!document.querySelector('#helpback')?.offsetParent`)) await tap('#helpback');
    await ev(`const q=document.querySelector('#helpq');q.value='hardened steel';q.dispatchEvent(new Event('input'));U.hud()`); await hit('[data-x="fg:open:mat:steel"]'); await shot(`a-guide-${who}`); const t = await text('#helppage');
    ok(`${who}: its page shows both ingredients, time and fuel`, [/2 iron plates and 1 titanium/.test(t), /8 min, 2.5 units/.test(t), /Made from Iron plate Titanium/i.test(t), /undefined|NaN/.test(t)], [true, true, true, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- a slot for each ingredient, also by hand ----
  const mix = (inv = {}, more = {}, gasIn = FUEL) => oven(gasIn, inv, { ...STEEL, ...more });
  await lab(...mix({ ironbar: 60 }), `S.tech.alloys=1;S.bag={ironbar:8,titanium:8};`); await gas(`win(1)`);
  ok('a slot holds 64, and the other stays free for the other ingredient', await gas(`return [D.fitN('ironbar','xmi1'),D.fitN('titanium','xmi1'),D.fitN('iron','xmi1')>0&&D.BOX.xmi1.ok('iron')]`), [4, 64, false]);
  const put = (k, x) => gas(`U.tidy('bag');U.tidy('xmi1');const s=S.inv.find(q=>q.k==='${k}');U.clickCell('bag',s.x,s.y,false);U.clickCell('xmi1',${x},0,false);gm.hand=null;return [o(1).inv,S.bag]`);
  ok('a stack does not go into the slot of the other', await gas(`U.tidy('bag');const l=U.tidy('xmi1'),free=1-l[0].x,s=S.inv.find(q=>q.k==='ironbar');U.clickCell('bag',s.x,s.y,false);U.clickCell('xmi1',free,0,false);const a=[o(1).inv.ironbar,S.bag.ironbar];gm.hand=null;U.tidy('xmi1');return [a,D.fitN('titanium','xmi1')]`), [[64, 4], 64]);
  await put('titanium', 1); ok('titanium goes in beside 64 plates', await gas(`return [o(1).inv.titanium>0,o(1).inv.ironbar]`), [true, 64]);
  await lab(...mix({ copper: 3, ironbar: 2, titanium: 1 })); ok('something else in it from a save is named and does not stop it', await gas(`go(8);const a=[o(1).out,Z.burnState(o(1))];return a`), [{ steel: 1 }, 'Take the copper ore out first']);
  await lab(...mix({ ironbar: 1, titanium: 5 })); ok('half a batch waits and burns nothing', await gas(`go(20);return ${state}`), ['Waiting for 1 iron plate', { ironbar: 1, titanium: 5 }, {}, 0, { fuel: 100 }]);

  // ---- belts: chest 3, hatch, belts, hatch, furnace 1, hatch, belt, hatch, chest 4 ----
  // the items in the chest go on the belt in the order of the list
  const line = (items, { out = true, inv = {}, more = '' } = {}) => lab(...oven({ fuel: 100 }, inv, { ...STEEL, x: X0 + 64, y: Y0 + 10 }), `S.tech.alloys=1;S.objs[1].x=${X0 + 64};S.objs[1].y=${Y0 + 36};S.objs[1].gas={fuel:5000};S.objs.push({id:3,k:'chest',big:0,x:${X0 + 8},y:${Y0 + 16},w:D.SIZE.chest[0],h:D.SIZE.chest[1],e:0,dust:0,items:${JSON.stringify(items)}},{id:4,k:'chest',big:0,x:${X0 + 112},y:${Y0 + 16},w:D.SIZE.chest[0],h:D.SIZE.chest[1],e:0,dust:0,items:{}});S.nid=5;
    const hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};};hat('48,40','hout',0);for(const x of [49,50,51])S.belts[x+',40']=0;hat('52,40','hin',0);${out ? `hat('56,40','hout',0);S.belts['57,40']=0;hat('58,40','hin',0);` : ''}S.tech.belt=S.tech.hatch=1;${more}W.relayout();`);
  // everything on the way, in steel counted back to its ingredients
  const count = `const count=()=>{const t={};const add=l=>{for(const k in l||{})t[k]=(t[k]||0)+l[k];};for(const q of S.objs){add(q.items);add(q.inv);add(q.out);}for(const k in S.bits)add({[S.bits[k].k]:1});const s=t.steel||0;return [(t.ironbar||0)+2*s,(t.titanium||0)+s];};`;
  await line({ ironbar: 200, titanium: 40 }); ok('200 plates before the first titanium: the belt never blocks and every titanium becomes steel', await gas(`${count}const a=count();go(1000);const c=o(4).items;return [a,count(),c.steel,c.ironbar>0,Object.keys(S.bits).length]`), [[200, 40], [200, 40], await gas(`return o(4).items.steel`), true, 0]);
  ok('and it made as many as its slot had plates for', await gas(`return o(4).items.steel>=32`));
  await line({ titanium: 150, ironbar: 100 }); ok('the other way round too', await gas(`${count}go(1100);return [count(),o(4).items.steel>=50,Object.keys(S.bits).length]`), [[100, 150], true, 0]);
  await line({ ironbar: 150, titanium: 5 }, { out: false }); ok('without an output hatch it fills the output, but a slot stays free for the product', await gas(`const B=await import('/js/belts.js');o(1).out={ironbar:64*7};o(1).inv={ironbar:64};go(10);const a=[o(1).out.ironbar,B.outFull(o(1).out,'steel',1)];return a`), [448, false]);
  await line({}, { inv: { ironbar: 64, titanium: 3 }, out: false }); ok('a full slot waits while the furnace has work', await gas(`const B=await import('/js/belts.js'),p=B.portAt('53,40');const a=[p.room('ironbar'),p.room('titanium')>0,p.room('copper')];o(1).inv.titanium=0;return [a,p.room('ironbar')>0,p.room('titanium')>0]`), [[0, true, 0], true, true]);
  ok('60 mixed belts in random order: nothing gets stuck or lost while the output is emptied now and then', await gas(`${count}let z=5;const rnd=n=>{z=(z*1103515245+12345)%2147483648;return Math.floor(z/2147483648*n);},bad=[],B=await import('/js/belts.js');
    for(let r=0;r<60;r++){o(1).inv={};o(1).out={};let I=0,T=0;const f=[5,30,50,70,95][r%5];let stuck=0;
      for(let i=0;i<260;i++){o(2).gas={fuel:100};const p=B.portAt('53,40'),k=rnd(100)<f?'ironbar':'titanium';let ok=false;for(let q=0;q<20&&!ok;q++){if(p.room(k)>0){p.put(k);k==='ironbar'?I++:T++;ok=true;}else go(1,.5);}if(!ok)stuck++;if(!rnd(9)){const l=o(1).out;I-=(l.ironbar||0)+2*(l.steel||0);T-=(l.titanium||0)+(l.steel||0);o(1).out={};}}
      const s=o(1).out.steel||0,i=(o(1).inv.ironbar||0)+(o(1).out.ironbar||0)+2*s,t=(o(1).inv.titanium||0)+(o(1).out.titanium||0)+s;if(stuck||i!==I||t!==T)bad.push([r,stuck,i,I,t,T]);}return bad.slice(0,4)`), []);

  // ---- data links, Keep making and Keep in stock ----
  // furnaces: [id, link id] each set to steel, all on one tank; the drive holds items
  const net = (items, ids = [1], more = '') => lab(ids.map((id, i) => dev(id, 'xgasfurnace', 2 + 28 * i, 12, { ...STEEL, inv: {}, out: {}, prog: 0 })).join('') + dev(9, 'gtank', 62, 36, { gas: FUEL }), ids.map(id => [`g${id}:fuel`, 'g9:io']), `S.objs.find(q=>q.id===9).gas={fuel:9000};S.tech={...S.tech,alloys:1,digital:1,dataio:1,dlink:1,stock:1,asks:1};const K=await import('/js/mach-link.js'),N=await import('/js/datanet.js');
    S.objs.push({id:11,k:'dctrl',x:${X0 + 8},y:${Y0 + 36},w:16,h:16},{id:12,k:'drack',x:${X0 + 30},y:${Y0 + 36},w:16,h:16,bays:[1,null,null,null]},{id:13,k:'dterm',x:${X0 + 90},y:${Y0 + 36},w:16,h:12});S.nid=30;S.drives={1:{tier:'disk4',items:${JSON.stringify(items)}}};S.nextDrive=2;S.keep=[];S.asks=[];S.mlinks=${JSON.stringify(ids)}.map((id,i)=>K.newLink(20+i,'g'+id));S.wires=[['g11','base']];S.dataLinks=[['g11','g12'],['g12','g13'],...S.mlinks.map(l=>['g12','g'+l.id])];${more}W.relayout();N.relinkData();`);
  const LK = `const L=await import('/js/keep.js'),K=await import('/js/mach-link.js'),d=S.drives[1].items,some=m=>Object.fromEntries(Object.entries(m).filter(e=>e[1])),sum=k=>(d[k]||0)+S.objs.reduce((a,q)=>a+(q.inv?.[k]||0)+(q.out?.[k]||0),0),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t);`;
  await net({ ironbar: 40, titanium: 12 }); await gas(`win(1)`); ok('Keep making offers what the furnace is set to', await ev(`return [...document.querySelectorAll('#machine [data-x^="mlfeed"]')].map(b=>b.dataset.x)`), ['mlfeed:', 'mlfeed:steel']); await click('[data-x="mlfeed:steel"]');
  ok('Keep making brings both ingredients and stores the steel', await gas(`${LK}go(140);const l=[some(d),K.linkState(S.mlinks[0]).t];return l`), [{ ironbar: 16, steel: 12 }, 'No titanium in storage'].map((v, i) => i ? v : { ironbar: 12, steel: 12 }));
  ok('nothing of it is lost', await gas(`${LK}return [sum('ironbar')+2*sum('steel'),sum('titanium')+sum('steel')]`), [40, 12]);
  for (const ids of [[1], [1, 2, 3], [1, 2, 3, 4, 5]]) for (const want of [1, 4, 7]) {
    await net({ ironbar: 60, titanium: 30 }, ids); const got = await gas(`${LK}go(.1);L.setKeep(o(13),'steel',${want});let most=0;for(let i=0;i<120;i++){go(1);most=Math.max(most,sum('steel'));}return [some(d),most,S.objs.filter(q=>q.inv).map(q=>some(q.inv)).filter(m=>Object.keys(m).length),say()]`);
    ok(`Keep ${want} in stock with ${ids.length} furnace${ids.length > 1 ? 's' : ''} makes exactly ${want}, and nothing stays behind`, got, [{ ironbar: 60 - 2 * want, titanium: 30 - want, steel: want }, want, [], ['In stock']]);
  }
  await net({ iron: 30, titanium: 10 }, [1], `S.objs.push({id:14,k:'xgasfurnace',x:${X0 + 60},y:${Y0 + 12},w:24,h:16,inv:{},out:{},prog:0});S.mlinks.push(K.newLink(25,'g14'));S.dataLinks.push(['g12','g25']);S.gasPipes.push(['g14:fuel','g9:io']);`); ok('the plates are made first, in a furnace that is free', await gas(`${LK}go(.1);L.setKeep(o(13),'steel',3);go(90);return [some(d),say()]`), [{ iron: 24, titanium: 7, steel: 3 }, ['In stock']]);
  await net({ ironbar: 30, titanium: 10 }, [1], `delete S.objs[0].pick;`); ok('without a furnace that is set to it, the terminal says what to do', await gas(`${LK}go(.1);L.setKeep(o(13),'steel',3);go(3);return [some(d),say()]`), [{ ironbar: 30, titanium: 10 }, ['Set a gas furnace with a data link to hardened steel']]);
  await net({ iron: 10, titanium: 10 }); ok('and a furnace that is set to steel is not used for plates', await gas(`${LK}go(.1);L.setKeep(o(13),'ironbar',3);go(3);return [some(d),say()]`), [{ iron: 10, titanium: 10 }, ['No furnace with a data link for iron plate']]);
  await net({ ironbar: 30 }); ok('one ingredient alone is not fetched', await gas(`${LK}go(.1);L.setKeep(o(13),'steel',3);go(20);return [some(d),say(),o(1).inv]`), [{ ironbar: 30 }, ['No titanium in storage'], {}]);
  await net({ ironbar: 20, titanium: 10 }, [1, 2]); ok('halves that were put in by hand are finished in the same furnace', await gas(`${LK}o(1).inv={ironbar:5};o(2).inv={titanium:2};go(.1);L.setKeep(o(13),'steel',4);go(80);return [d.steel,sum('ironbar'),sum('titanium'),sum('steel')]`), [4, 17, 8, 4]);
  await net({ ironbar: 1, titanium: 3 }, [1, 2]); ok('the last batch is made although its parts are in a furnace already', await gas(`${LK}o(2).inv={ironbar:1};go(.1);L.setKeep(o(13),'steel',1);go(30);return [some(d),o(2).inv]`), [{ titanium: 2, steel: 1 }, {}]);
  await net({ ironbar: 20, titanium: 10 }, [1, 2]); ok('a lower target sends what was fetched back', await gas(`${LK}go(.1);L.setKeep(o(13),'steel',9);go(2.5);const busy=sum('ironbar')-(d.ironbar||0)>0;L.setKeep(o(13),'steel',0);go(40);const s=sum('steel');return [busy,(d.ironbar||0)+2*s,(d.titanium||0)+s,S.mlinks.every(l=>!Object.keys(l.got).length)]`), [true, 20, 10, true]);
  await net({ ironbar: 20, titanium: 10 }); ok('Cancel with a data link gives back what is inside, and stops Keep making', await gas(`${LK}S.mlinks[0].feed='steel';go(7);win(1);const i={...o(1).inv};U.doX('mstop');const b=some(S.bag);return [i,b,some(o(1).inv),S.mlinks[0].feed??null]`).then(r => [JSON.stringify(r[0]) === JSON.stringify(r[1]) && r[0].ironbar > 0 && r[0].titanium > 0, r[2], r[3]]), [true, {}, null]);
  await lab(''); ok('30 random networks: never too much, nothing lost', await gas(`const bad=[];let z=9;const rnd=n=>{z=(z*1103515245+12345)%2147483648;return Math.floor(z/2147483648*n);};const L=await import('/js/keep.js'),K=await import('/js/mach-link.js'),N=await import('/js/datanet.js');S.tech={...S.tech,alloys:1,digital:1,dataio:1,dlink:1,stock:1,asks:1};
    for(let r=0;r<30;r++){const n=1+rnd(4);S.objs=[];${dev(9, 'gtank', 62, 36, { gas: FUEL })}S.objs[0].gas={fuel:9000};S.objs.push({id:11,k:'dctrl',x:${X0 + 8},y:${Y0 + 36},w:16,h:16},{id:12,k:'drack',x:${X0 + 30},y:${Y0 + 36},w:16,h:16,bays:[1,null,null,null]},{id:13,k:'dterm',x:${X0 + 90},y:${Y0 + 36},w:16,h:12});
      const I=rnd(30),T=rnd(16),want=1+rnd(8),send=rnd(4)?1:0;S.drives={1:{tier:'disk4',items:{ironbar:I,titanium:T}}};S.keep=[];S.asks=[];S.mlinks=[];S.gasPipes=[];S.wires=[['g11','base']];S.dataLinks=[['g11','g12'],['g12','g13']];let hi=0,ht=0;
      for(let i=1;i<=n;i++){const a=rnd(3)?0:rnd(6),b=rnd(3)?0:rnd(4);hi+=a;ht+=b;S.objs.push({id:i,k:'xgasfurnace',x:${X0 + 2}+28*(i-1),y:${Y0 + 12},w:24,h:16,pick:'steel',inv:{...(a?{ironbar:a}:{}),...(b?{titanium:b}:{})},out:{},prog:0});const l=K.newLink(20+i,'g'+i);l.send=send;S.mlinks.push(l);S.dataLinks.push(['g12','g'+l.id]);S.gasPipes.push(['g'+i+':fuel','g9:io']);}
      S.nid=40;W.relayout();N.relinkData();go(.1);const own=S.objs.filter(q=>q.inv).reduce((a,q)=>a+Math.min(Math.floor((q.inv.ironbar||0)/2),q.inv.titanium||0),0);L.setKeep(o(13),'steel',want);go(130,.1);
      const d=S.drives[1].items,sum=k=>(d[k]||0)+S.objs.reduce((a,q)=>a+(q.inv?.[k]||0)+(q.out?.[k]||0),0),s=sum('steel'),can=Math.min(Math.floor((I+hi)/2),T+ht);
      if(sum('ironbar')+2*s!==I+hi||sum('titanium')+s!==T+ht)bad.push(['lost',r]);if(s>want+own||(d.steel||0)>Math.max(want,send?own:0))bad.push(['too much',r,s,want,own,d.steel]);
      if((d.steel||0)<Math.min(want,Math.floor(I/2),T))bad.push(['too little',r,d.steel,want,I,T]);if(S.mlinks.some(l=>Object.keys(l.got).length))bad.push(['left',r,S.mlinks.map(l=>l.got)]);if(bad.length>3)break;}return bad`), []);

  // ---- every material does the same: by hand, on one belt, from the storage ----
  for (const p of await ev(`return Object.keys(D.MIXES)`)) {
    const { cost, t: secs } = await ev(`return D.MIXES.${p}`), [A, B] = Object.keys(cost), name = await ev(`return D.ITEMN.${p}`), times = n => ({ [A]: n * cost[A], [B]: n * cost[B] });
    await lab(...mix(times(3), { pick: p })); ok(`${name}: three of them take ${3 * secs} s`, await gas(`go(${3 * secs - .2});const a=o(1).out.${p};go(.3);return [a,mix(o(1).inv),mix(o(1).out),r6(100-has(2).fuel)]`), [2, {}, { [p]: 3 }, 3 * 1.25 * secs / 4]);
    for (const [first, last] of [[A, B], [B, A]]) { await line({ [first]: 100, [last]: 20 }, { more: `S.objs[0].pick='${p}';` }); ok(`${name}: ${first} far ahead on the belt blocks nothing`, await gas(`const c0=o(4);go(560);const s=c0.items.${p}||0,sum=k=>S.objs.reduce((a,q)=>a+(q.items?.[k]||0)+(q.inv?.[k]||0)+(q.out?.[k]||0),0);return [Object.keys(S.bits).length,s>=${Math.floor(20 / cost[last]) - 1},sum('${first}')+${cost[first]}*sum('${p}'),sum('${last}')+${cost[last]}*sum('${p}')]`), [0, true, 100, 20]); }
    await net(times(20), [1, 2, 3], `for(const q of S.objs)if(q.pick)q.pick='${p}';`); ok(`${name}: Keep 5 in stock with three furnaces makes exactly 5`, await gas(`${LK}go(.1);L.setKeep(o(13),'${p}',5);let most=0;for(let i=0;i<70;i++){go(1);most=Math.max(most,sum('${p}'));}return [some(d),most,say()]`), [{ ...times(15), [p]: 5 }, 5, ['In stock']]);
  }
  await net({ iron: 20, titanium: 20, glass: 20 }, [1, 2], `S.objs.find(q=>q.id===2).pick='rglass';S.objs.push({id:14,k:'xgasfurnace',x:${X0 + 60},y:${Y0 + 12},w:24,h:16,inv:{},out:{},prog:0});S.mlinks.push(K.newLink(25,'g14'));S.dataLinks.push(['g12','g25']);S.gasPipes.push(['g14:fuel','g9:io']);`);
  ok('two materials at once, each in its own furnace, and plates in a third', await gas(`${LK}go(.1);L.setKeep(o(13),'steel',3);L.setKeep(o(13),'rglass',3);go(90);return [some(d),say()]`), [{ iron: 14, titanium: 14, glass: 14, steel: 3, rglass: 3 }, ['In stock', 'In stock']]);
  await lab(...oven(FUEL), `S.tech.alloys=1;`); ok('changing from one material to another gives back what is inside', await gas(`win(1);U.doX('xpick:steel');o(1).inv={ironbar:2,titanium:1};go(3);U.doX('xpick:ceramic');const a=[o(1).pick,o(1).prog,o(1).inv,S.bag];o(1).inv={quartz:3,ice:1};go(6.1);return [...a,o(1).out]`), ['ceramic', 0, {}, { ironbar: 2, titanium: 1 }, { ceramic: 1 }]);

  // ---- nothing lost, frame rates, away ----
  const ends = []; for (const dt of [1 / 144, 1 / 60, .05, .37, 1]) { await lab(...mix({ ironbar: 40, titanium: 20 }, {}, { fuel: 60 })); ends.push(await gas(`go(37,${dt});return [o(1).out.steel,has(2).fuel]`)); }
  ok('frames of any length make as much', ends.every(e => e[0] === 4 && near(e[1], 60 - 37 / 8 * 2.5, .1)) || ends);
  await lab(...mix({ ironbar: 64, titanium: 32 }, {}, { fuel: 40 })); const away = await gas(`calm();M.catchUp(8*3600);return ${state}`);
  await lab(...mix({ ironbar: 64, titanium: 32 }, {}, { fuel: 40 })); ok('eight hours away gives the same as in play: 16 steel from 40 units', [away, away[2]], [await gas(`go(8*3600,1);return ${state}`), { steel: 16 }]);
  await lab(...mix({ ironbar: 4, titanium: 2 }, {}, { fuel: 3 })); ok('without fuel it keeps its progress and all ingredients', await gas(`go(30);const a=${state};o(2).gas={fuel:10};go(6.4);return [a,o(1).out]`), [['Fuel mixture required. Its tank is empty', { ironbar: 2, titanium: 1 }, { steel: 1 }, .2, {}], { steel: 2 }]);

  // ---- saving ----
  await lab(...mix({ ironbar: 5, titanium: 3 }, {}, { fuel: 30 }), `S.tech.alloys=1;gm.paused=false;`); await gas(`go(12);gm.paused=true;`); const was = await gas(`return ${state}`); await reload(); await ev(`gm.paused=true`); const back = await gas(`return [...${state},o(1).pick]`);
  ok('half-done steel comes back with its ingredients, its fuel and the choice', [back[0], back[1], back[2], was[3] >= .49, back[3] >= was[3], back[5]], ['Making hardened steel', { ironbar: 3, titanium: 2 }, { steel: 1 }, true, true, 'steel']);
  ok('and is finished after the rest of the time', await gas(`go(8*(1-o(1).prog)+.1);return [o(1).out,o(1).inv]`), [{ steel: 2 }, { ironbar: 1, titanium: 1 }]);
  await lab(...oven({ fuel: 30 }, { iron: 3, copper: 1 }, { prog: .5 })); ok('a gas furnace from before this, half done, goes on as it was', await gas(`const m=V.merge(JSON.parse(JSON.stringify(S)));S.objs=m.objs;W.relayout();const a=[o(1).pick??null,o(1).prog,{...o(1).inv}];go(2);return [a,o(1).out,o(1).inv]`), [[null, .5, { iron: 3, copper: 1 }], { ironbar: 1 }, { iron: 2, copper: 1 }]);
  const file = f => readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8');
  for (const f of ['v187', 'v206', 'v219', 'v276']) ok(`a farm from ${f} opens with every machine as it was`, await ev(`const d=${file(f)},s=V.merge(JSON.parse(JSON.stringify(d))),l=q=>JSON.stringify([q.fin,q.fout,q.gin,q.pin,q.cin,q.prog,q.sh.fin,q.sh.prog,q.objs.map(o=>[o.k,o.inv,o.out,o.prog,o.pick])]);return [s.v,l(s)===l(d)]`), [7, true]);
  await lab(''); ok('a damaged choice is no choice, and a real one stays', await gas(`const f=(id,pick,k='xgasfurnace')=>({id,k,x:400,y:320,w:3,h:3,inv:{iron:2},out:{},prog:.5,pick}),s=JSON.parse(JSON.stringify(S));s.objs=[f(1,'gold'),f(2,'constructor'),f(3,7),f(4,'steel'),f(5,'steel','xfurnace'),f(6,'iron')];return V.merge(s).objs.map(o=>o.pick??null)`), [null, null, null, 'steel', null, null]);

  // ---- one thing to print from each material ----
  const NEWER = ['gtanks', 'lining', 'panes'];
  ok('each of the three asks for its own material, waits for the project and has all its texts', await ev(`const F=await import('/js/handbook.js'),l=Object.values((await import('/js/guide.js')).helpBook()).flat();return ${JSON.stringify(NEWER)}.map(k=>{const r=D.RECIPES.find(q=>q[0]===k),rows=D.SPR[k];S.tech={gasfurnace:1,bigdome:1};const before=D.known(k);S.tech.alloys=1;const after=D.known(k);return [r[3],before,after,!!(D.ITEMN[k]&&D.INFO[k]&&D.TAG[k]&&D.STK[k]===1&&D.RGRP.some(g=>g[1].includes(k))&&rows.length===8&&rows.every(q=>q.length===8&&[...q].every(c=>c==='.'||D.PAL[c]))),/undefined|NaN/.test(F.fact(k))||!F.fact(k),!!l.find(e=>e.id==='rec:'+k)];})`), [[[{ steel: 8, copperbar: 4 }], false, true, true, false, true], [[{ ceramic: 6 }], false, true, true, false, true], [[{ rglass: 8, ironbar: 4 }], false, true, true, false, true]]);
  ok('panes also need the large glass dome, and only the tank can be placed', await ev(`S.tech={gasfurnace:1,alloys:1};return [D.known('panes'),D.canPlace('lining'),D.canPlace('panes'),D.canPlace('gtanks'),${JSON.stringify(NEWER)}.map(D.buildCat)]`), [false, false, false, true, ['Gas', 'Gas', 'Rooms']]);
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await farm(ROOMS, WALL, `gm.touchy=${finger};S.tech={gas:1,gasfurnace:1,alloys:1,bigdome:1};S.bag={lining:2};U.panel('build')`);
    ok(`${who}: the Build window has all three, and what you carry of them is not in the bar`, await ev(`const g=k=>document.querySelector('#buildgrid [data-want="'+k+'"]');return [${JSON.stringify(NEWER)}.map(k=>[!!g(k),g(k)?.closest('.bgrid').previousElementSibling.textContent]),g('lining').querySelector('b').textContent,g('lining').classList.contains('none'),document.querySelectorAll('#carry [data-k]').length]`), [[[true, 'Gas'], [true, 'Gas'], [true, 'Rooms']], '2', false, 0]);
    await hit('#buildgrid [data-want="lining"]'); const a = await text('#buildinfo'); await shot(`b-build-${who}`); await hit('#buildgrid [data-want="panes"]'); const b = await text('#buildinfo');
    ok(`${who}: and it says where they go`, [/open its window and press Install/.test(a), /press Reinforce/.test(b), /undefined|NaN/.test(a + b), await ev(`return !!gm.arr`)], [true, true, false, false]); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false);

  // ---- the furnace lining ----
  await ev(`S.mlinks=[];S.dataLinks=[];S.keep=[]`); // what the checks above left behind
  const LINE = { inv: { iron: 10 }, out: {}, prog: 0 };
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await lab(...oven(FUEL, { iron: 10 }), `S.tech.alloys=1;gm.touchy=${finger};S.bag={};`);
    ok(`${who}: without a lining in the backpack its window has no row for one`, await gas(`win(1);return !!document.querySelector('[data-x^="gasLine"]')`), false);
    await gas(`S.bag={lining:1};win(1)`); await hit('[data-x="gasLine:in"]');
    ok(`${who}: Install puts it in and it uses 10% less`, await gas(`return [o(1).lined,S.bag.lining||0,Q.fuelOf(o(1)),/It burns 1.125 units/.test(win(1)),/Uses 10% less fuel/.test(win(1)),U.statsOf('g1').rows.some(r=>r&&r[0]==='Lining')]`), [1, 0, 1.125, true, true, true]);
    await shot(`b-lining-${who}`); ok(`${who}: its button is big enough`, await ev(`return document.querySelector('[data-x="gasLine:out"]').getBoundingClientRect().height>=43.5`));
    await hit('[data-x="gasLine:out"]'); ok(`${who}: Remove gives it back`, await gas(`return [o(1).lined??null,S.bag.lining,Q.fuelOf(o(1))]`), [null, 1, 1.25]);
  }
  await screen(1440, 900, false); await zoom(2);
  for (const [name, pick, inv, n, secs, fuel] of [['ordinary smelting', '', { iron: 10 }, 10, 4, 1.25], ['steel', 'steel', { ironbar: 10, titanium: 5 }, 5, 8, 2.5], ['ceramics', 'ceramic', { quartz: 15, ice: 5 }, 5, 6, 1.875]]) {
    await lab(...oven(FUEL, inv, { lined: 1, ...(pick ? { pick } : {}) })); ok(`${name} with a lining: as fast as before, on 90% of the fuel`, await gas(`go(${n * secs + .3});return [Object.values(o(1).out)[0],r6(100-has(2).fuel)]`), [n, +(n * fuel * .9).toFixed(4)]);
  }
  await lab(...oven(FUEL, { iron: 10 }), `S.bag={lining:1};`); ok('put in halfway, only the rest of the item uses less, and no progress is lost', await gas(`go(2);win(1);const p=o(1).prog,u=100-has(2).fuel;U.doX('gasLine:in');const q=o(1).prog;go(2.05);return [p===q,o(1).out.ironbar,Math.abs(100-has(2).fuel-u-.5625)<.02]`), [true, 1, true]);
  await lab(dev(1, 'xgasfurnace', 8, 12, { inv: {}, out: {}, prog: 0, lined: 1 }), [], `S.bag={};`); ok('picking up the furnace gives back the lining too', await gas(`U.use('g1','take');return [S.bag,S.objs.length]`), [{ xgasfurnace: 1, lining: 1 }, 0]);
  await lab(dev(1, 'xgasfurnace', 8, 12, { inv: {}, out: {}, prog: 0, lined: 1 }), [], `S.bag={};for(const k of D.MATS)if(D.usedCells(S.bag)<D.bagCap()-1)S.bag[k]=64;`); ok('without room for both it stays', await gas(`const n=D.bagCap()-D.usedCells(S.bag);U.use('g1','take');win(1);const a=[n,S.objs.length,o(1).lined];S.bag.wafer=(S.bag.wafer||0)+640;U.doX('gasLine:out');return [...a,o(1).lined,S.bag.lining||0]`), [1, 1, 1, 1, 0]);
  await lab(...oven({ fuel: 50 }, { iron: 5 }, { lined: 1 }), `gm.paused=false;`); await reload(); await ev(`gm.paused=true`); ok('a save keeps the lining', await gas(`return [o(1).lined,Q.fuelOf(o(1)),V.fresh().v]`), [1, 1.125, 7]);
  await lab(''); ok('a damaged save: only a gas furnace has a lining, and at most one', await gas(`const f=(id,k,lined)=>({id,k,x:400,y:320,w:3,h:3,inv:{},out:{},prog:0,lined}),s=JSON.parse(JSON.stringify(S));s.objs=[f(1,'xgasfurnace',5),f(2,'xgasfurnace','x'),f(3,'xgasfurnace',0),f(4,'xfurnace',1),f(5,'gtank',1),f(6,'xgasfurnace')];return V.merge(s).objs.map(q=>q.lined??null)`), [1, 1, null, null, null, null]);

  // ---- the steel gas tank ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await farm(ROOMS, WALL, `gm.touchy=${finger};S.tech.gas=S.tech.alloys=1;S.bag={gtanks:1};`); await hit('#bbuild'); await hit('#buildgrid [data-place="gtanks"]');
    ok(`${who}: the ghost of a steel tank starts on a free spot outside`, await ev(`return [gm.arr,gm.arrD?.ok,W.inRoom(gm.NEW.x+4,gm.NEW.y+4)]`), [true, true, false]); await shot(`b-ghost-${who}`);
    await ev(`Object.assign(gm.NEW,{x:${X0 + 40},y:${Y0 - 32}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); ok(`${who}: and it is built`, await ev(`run(60,()=>S.objs.length>0);return S.objs.map(q=>[q.k,q.w,q.h])`), [['gtanks', 34, 20]]);
  }
  await screen(1440, 900, false); await zoom(2);
  ok('it does not fit inside', await ev(`return [${Y0 + 12},${Y0 - 32}].map(y=>W.fitsOut({k:'gtanks',x:${X0 + 100},y,w:34,h:20}))`), [false, true]);
  await lab(dev(1, 'gtanks', 40, -32) + dev(2, 'gtank', 40, 14, { gas: { h2: 100 } }), [['g1:io', 'g2:io']]); ok('joined tanks fill to the same part of their size', await gas(`go(1);return [r6(has(1).h2+has(2).h2),Math.abs(has(1).h2/2000-has(2).h2/100)<1e-6]`), [100, true]);
  await lab(dev(1, 'gtanks', 40, -32, { gas: { fuel: 1500 } }), [], `S.bag={};`); if (shots) { const low = Y0 + 72; await ev(`const o=S.objs[0];o.y=${low};S.objs.push({...o,id:2,k:'gtankl',x:o.x+42,y:${low}+4,w:26,h:16,gas:{h2:300}});gm.panned=true;gm.camX=${X0 + 70}-gm.VW/2;gm.camY=${Y0 + 50}-gm.VH/2`); await sleep(150); await shot('b-tank'); await ev(`S.objs.pop();S.objs[0].y=${Y0 - 32};W.relayout()`); } await gas(`win(1)`); await shot('b-tank-window');
  ok('its window tells how full it is', await gas(`const t=win(1);return [/75%/.test(t),/2,?000 units/.test(t),/Steel gas tank/i.test(document.querySelector('#mtitle').innerText)]`), [true, true, true]);
  ok('a picked up tank keeps its gas for the next steel tank only', await gas(`U.use('g1','take');const a=[S.bag.gtanks,G.keptGas('gtanks')!=='',G.keptGas('gtankl')];const m=(k,x)=>{const [w,h]=D.SIZE[k];Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 48}});M.finish({k:'build',kind:k,x,y:${Y0 - 32},w,h});return S.objs.at(-1);};S.bag.gtankl=1;const b=m('gtankl',${X0 + 100}),c=m('gtanks',${X0 + 40});return [...a,mix(b.gas),mix(c.gas)]`), [1, true, '', {}, { fuel: 1500 }]);
  ok('a save cannot hold more than fits', await gas(`const s=JSON.parse(JSON.stringify(S));s.objs=[{id:1,k:'gtanks',x:400,y:290,w:34,h:20,gas:{h2:9000}}];return V.merge(s).objs[0].gas.h2<=2000`));

  // ---- reinforced panes ----
  const QD = [[8, 4], [9, 4], [9, 5], [8, 5]], DOME = QD.map(([x, y], i) => [x, y, 'bigdome', i]), GREEN = [[6, 4], [7, 4], ...DOME], HX = 24 + 56 * 9, HY = 80 + 56 * 5, R = `const R=await import('/js/rooms.js'),UI=await import('/js/rooms-ui.js');`;
  const glass = (rooms, more = '') => farm(rooms, WALL, `S.tech.gas=S.tech.gasfurnace=S.tech.alloys=S.tech.bigdome=S.tech.floors=1;gm.paused=true;Object.assign(M.P,{x:${X0 + 28},y:${Y0 + 28}});${more}`);
  const set = `S.rooms.filter(r=>r[2]==='bigdome').map(r=>r[5]===1)`, ALL4 = [true, true, true, true], NONE = [false, false, false, false];
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await glass(GREEN, `gm.touchy=${finger};S.bag={panes:1};Object.assign(M.P,{x:${HX},y:${HY}});`); await ev(`gm.panned=true;gm.camX=${HX}-gm.VW/2;gm.camY=${HY}-gm.VH/2;U.hud()`); await sleep(120); await shot(`b-dome-before-${who}`);
    await ev(`U.openMenu('room:8,4')`); await sleep(80); await shot(`b-dome-menu-${who}`); await hit('#ctx [data-cmd="paneUp"]'); await ev(`run(5,()=>S.rooms.some(r=>r[5]))`);
    ok(`${who}: Reinforce puts the panes on all four quarters`, await ev(`return [${set},S.bag.panes||0,U.statsOf('room:9,5').rows.filter(r=>/Glass|Plants/.test(r[0]))]`), [ALL4, 0, [['Glass', 'Reinforced'], ['Plants by day', '75% faster']]]);
    await ev(`U.hideCtx()`); await sleep(150); await shot(`b-dome-${who}`); await ev(`U.openMenu('room:9,5')`); await sleep(80); await hit('#ctx [data-cmd="paneDown"]');
    ok(`${who}: Take panes gives them back`, await ev(`return [${set},S.bag.panes,U.statsOf('room:9,5').rows.find(r=>r[0]==='Plants by day')[1]]`), [NONE, 1, '50% faster']); await ev(`U.hideCtx()`);
  }
  await screen(1440, 900, false); await zoom(2);
  const PANED = GREEN.map(r => r[2] ? [...r, null, 1] : r), grow = `const p=S.plots[0],r=W.ITEMS.p0;delete S.off.p0;const grow=(x,y,t,c='lettuce')=>{r.x=x-r.w/2;r.y=y-r.h/2;Object.assign(p,{c,g:0,m:1,h:1,l:1});S.air=S.bar=1;S.power=S.core=20;gm.cut=false;S.t=t;M.sim(1);return p.g;};`;
  const rates = `${grow}const a=grow(${X0 + 28},${Y0 + 28},60),n=grow(${X0 + 28},${Y0 + 28},D.DAY+180);return [[-20,-20],[20,-20],[20,20],[-20,20],[0,0]].map(([u,v])=>[Math.round(grow(${HX}+u,${HY}+v,60)/a*100),Math.round(grow(${HX}+u,${HY}+v,D.DAY+180)/n*100)])`;
  await glass(PANED); ok('plants grow 75% faster by day anywhere inside, and as before at night', await ev(rates), Array(5).fill([175, 100]));
  await glass(GREEN); ok('without panes it stays 50%', await ev(rates), Array(5).fill([150, 100]));
  await glass([...PANED, [10, 4, 'gdome']]); ok('a round greenhouse beside it stays at 50%', await ev(`${grow}const a=grow(${X0 + 28},${Y0 + 28},60);return Math.round(grow(${24 + 56 * 10 + 28},${Y0 + 28},60)/a*100)`), 150);
  const tree = `S.objs.push({id:50,k:'treebed',x:${HX - 12},y:${HY - 12},w:24,h:24,e:0,dust:0,plot:{c:'apple',g:0,m:1,h:1,l:1}});W.relayout();S.air=S.bar=1;S.power=S.core=20;S.t=60;M.sim(1);return S.objs.at(-1).plot.g`;
  await glass(GREEN); const slow = await ev(tree); await glass(PANED); ok('trees too', Math.round(await ev(tree) / slow * 1000) / 1000, 1.167);
  await glass(PANED); ok('another floor keeps them, for one dome and for all rooms', await ev(`${R}for(const q of S.rooms)UI.setFloor(q,'steel');const a=${set},f=S.rooms.map(q=>q[4]);for(const q of S.rooms)UI.setFloor(q,'garden');return [a,f,${set}]`), [ALL4, Array(6).fill('steel'), ALL4]);
  await glass(PANED, `S.bag={};`); await reload(); ok('a save keeps them', await ev(`return [${set},gm.PN.size]`), [ALL4, 4]);
  await glass(PANED, `S.bag={};S.worn={pack:1};`); ok('picking up the dome gives back dome and panes', await ev(`const w=U.deconWhy('room:9,5');U.deconstruct('room:9,5');return [w,S.rooms.length,S.bag]`), ['', 2, { bigdome: 1, panes: 1 }]);
  await glass(PANED, `S.bag={};S.worn={};for(const k of D.MATS)if(D.usedCells(S.bag)<D.bagCap()-4)S.bag[k]=64;`); ok('without room for both the dome stays', await ev(`const free=D.bagCap()-D.usedCells(S.bag),w=U.deconWhy('room:9,5');U.deconstruct('room:9,5');return [free,w,S.rooms.length,${set}]`), [4, 'Make room in your backpack for its reinforced panes too', 6, ALL4]);
  const mend = rooms => ev(`const s=JSON.parse(JSON.stringify(S));s.rooms=${JSON.stringify(rooms)};return V.merge(s).rooms`);
  await glass(GREEN); ok('a damaged save: one quarter that knows is enough, also with a quarter gone', await Promise.all([PANED.map((r, i) => i === 3 ? r : r.slice(0, 4)), PANED.filter((r, i) => i !== 4)].map(async l => (await mend(l)).filter(r => r[2] === 'bigdome').map(r => r[5]))), [[1, 1, 1, 1], [1, 1, 1, 1]]);
  ok('panes on another room, or of another kind, are no panes', await mend([[6, 4, 'room', 0, null, 1], [7, 4, 'green', 0, null, 1], ...DOME.map(r => [...r, null, 'x'])]), [[6, 4, 'room'], [7, 4, 'green'], [8, 4, 'bigdome'], ...DOME.slice(1)]);
  ok('what is left of a lost dome has none', await ev(`const s=JSON.parse(JSON.stringify(S));s.rooms=[[6,4],[7,4],[8,4,'bigdome',0,null,1]];return V.merge(s).rooms.every(r=>r.length<6)`));

  // ---- counted back to ore ----
  ok('raw ore for a thing of steel counts the iron and the titanium', await ev(`return U.rawOf({steel:3,ironbar:1})`), { iron: 7, titanium: 3 });

  // ---- the window at many sizes ----
  const tight = [];
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await screen(w, h, !!phone); await lab(...mix({ ironbar: 5, titanium: 2 }), `S.tech.alloys=1;S.bag={dlink:1,gpipe:2,titanium:3};gm.touchy=${!!phone};`);
    const bad = await gas(`go(1);win(1);const p=document.querySelector('#machine'),r=p.getBoundingClientRect(),b=[...p.querySelectorAll('button')].filter(e=>e.offsetParent);return [r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight,p.scrollWidth>p.clientWidth+1,b.filter(e=>e.getBoundingClientRect().height<43.5||e.getBoundingClientRect().width<43.5).map(e=>e.outerHTML.slice(0,90)).join(),b.some(e=>e.scrollWidth>e.clientWidth+1)]`); if (bad.some(Boolean)) tight.push([w, h, bad]);
    if (w === 320 || w === 844) await shot(`a-window-${w}`);
  }
  ok('its window fits every screen, with buttons for a finger', tight, []);
  if (shots) { await screen(1440, 900, false); await ev(`S.tech={...S.tech};U.panel('tech');U.hud()`); await sleep(200); await shot('a-tree'); }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
