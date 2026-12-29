// The bar with what you carry, and the Build window: places and keys, overflow, categories, print requests, and the missions that need them.
// Run: node tests/build-grid.mjs [folder for screenshots]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 200; i++) { await sleep(100); if ((await cdp('Runtime.evaluate', { expression: 'document.readyState' })).result.result?.value !== 'complete') continue; /* importing the game before the page is read breaks it */ if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };

const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// a controller (1), a rack (2) with one drive, the printer of the base with a data link (10), and a loose furnace (5) with one (11).
// have(items) fills the drive, all(k) counts one item everywhere, sim(seconds) lets time pass with enough power
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),X=await import('/js/machines.js'),K=await import('/js/mach-link.js'),Y=await import('/js/digital-ui.js');
S.objs.push({id:1,k:'dctrl',x:376,y:328,w:16,h:16},{id:2,k:'drack',x:400,y:336,w:16,h:16,bays:[1,null,null,null]},{id:5,k:'xfurnace',x:464,y:320,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0});
S.nid=20;S.drives={1:{tier:'disk1',items:{}}};S.nextDrive=2;S.up.printer=1;delete S.off.print;S.pos.print=[432,336];S.job=S.loop=S.res=null;S.out={};S.mat={};S.matInv=[];S.outInv=[];S.tech={digital:1,dataio:1,dlink:1,autop:1,solar:1};
S.mlinks=[K.newLink(10,'print'),K.newLink(11,'g5')];S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.craftN=1;W.applyPos();W.relayout();
const sim=(s,h=.05,p=20)=>{for(let i=0;i<Math.round(s/h);i++){S.power=p;M.sim(h);}},items=S.drives[1].items,have=o=>{Object.assign(items,o);N.relinkData();},l=S.mlinks[0],f=S.mlinks[1],fur=S.objs[2],full=o=>Object.fromEntries(Object.entries(o).filter(e=>e[1]));
const cost=D.RECIPES.find(r=>r[0]==='solar')[3][0],all=k=>(items[k]||0)+(S.mat[k]||0)+(S.out[k]||0)+(S.bag[k]||0)+(S.job?cost[k]*((S.job.n||1)-(S.job.done||0)):0),need=n=>Object.fromEntries(Object.keys(cost).map(k=>[k,cost[k]*n])),parts=Object.values(cost).reduce((a,b)=>a+b,0);sim(.1);`;

// the same with a terminal (4) and a second, loose printer (6) with a link (12). made(k) counts on the drive
const two = `${net}const Q=await import('/js/requests.js');S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:6,k:'xprinter',x:492,y:320,w:20,h:16,inv:{},out:{},inList:[],outList:[],job:null,recipe:'solar'});S.mlinks.push(K.newLink(12,'g6'));S.dataLinks.push(['g11','g12'],['g4','g12']);S.asks=[];S.tech.asks=1;W.relayout();sim(.1);const t=S.objs[3],p2=S.objs[4],l2=S.mlinks[2],T=await import('/js/terminal.js'),total=k=>all(k)+(p2.inv[k]||0)+(p2.job?cost[k]:0);`;

const size = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: mobile ? 'none' : 'hover' }, { name: 'pointer', value: mobile ? 'coarse' : 'fine' }] }); };
const key = async (k, code, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code, modifiers, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0), ...(type === 'keyDown' && k === 'Enter' ? { text: '\r' } : {}) }); await sleep(60); };
const bar = () => ev(`U.hud();return [...document.querySelectorAll('#carry [data-k]')].map(b=>b.dataset.k)`);
const tiles = q => ev(`U.hud();return [...document.querySelectorAll('#buildgrid ${q}')].map(b=>b.dataset.k||b.dataset.want)`);
const info = () => ev(`U.hud();return document.querySelector('#buildinfo').textContent`);
// every visible button of the bar and the window is inside the screen and big enough for a finger
const fits = () => ev(`U.hud();const l=[...document.querySelectorAll('#bar button,#build.on .close,#buildcats button,#buildinfo button,#buildgrid button')].map(b=>[b,b.getBoundingClientRect()]).filter(([b,r])=>r.width);
  return l.filter(([b,r])=>r.width<44||r.height<44||(!b.closest('#buildcats,#buildgrid')&&(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight))).map(([b,r])=>b.outerHTML.slice(0,60)+[r.left,r.top,r.width,r.height].map(Math.round))`);
const open = `if(!U.isOn('build'))U.panel('build');`, MANY = `S.bag={slim:2,pot:1,chest:1,solar:3,bat:1,pole:4,belt:8,pipe:4,cable:6,room:1,hin:2};`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await size(1440, 900, false); await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---------- the bar ----------
  await ev(net + `S.bag={};U.hud()`);
  ok('with an empty backpack the bar has no items', await bar(), []);
  await ev(`S.bag={solar:2,cable:0,iron:5,ironbar:3,sci1:1,belt:4};U.hud()`);
  ok('only what you carry and can place is there', await bar(), ['belt', 'solar']);
  ok('with how many', await ev(`return [...document.querySelectorAll('#carry b')].map(b=>b.textContent)`), ['4', '2']);
  await ev(`S.bag.chest=1;U.hud()`); ok('something new goes behind them, though it comes first in the recipes', await bar(), ['belt', 'solar', 'chest']);
  await ev(`S.bag.belt=0;U.hud()`); ok('what is used up goes away', await bar(), ['solar', 'chest']);
  ok('and the others keep their key', await ev(`return [...document.querySelectorAll('#carry kbd')].map(b=>b.textContent)`), ['⇧2', '⇧3']);
  await key('@', 'Digit2', 8); ok('Shift+2 takes the second in hand', await ev(`return [gm.NEW?.k,document.querySelector('#carry .on')?.dataset.k,S.seed]`), ['solar', 'solar', 'lettuce']);
  await key('@', 'Digit2', 8); ok('and puts it back', await ev(`return [gm.arr,S.bag.solar]`), [false, 2]);
  await key('1', 'Digit1'); ok('a number alone is still a seed', await ev(`return [gm.arr,S.seed]`), [false, 'lettuce']);
  await click('#carry [data-k="solar"]'); await click('#carry [data-k="chest"]'); ok('another item takes the place of the ghost', await ev(`return [gm.NEW?.k,S.bag.solar,S.bag.chest]`), ['chest', 2, 1]);
  await click('#carry [data-k="chest"]'); ok('pressing it again puts it away', await ev(`return [gm.arr,S.bag.chest]`), [false, 1]);
  await ev(`S.bag={cable:3,belt:5,pipe:2};U.hud()`);
  await click('#carry [data-wire]'); const a1 = await ev(`return [gm.wire,document.querySelector('#carry .on')?.dataset.k]`);
  await click('#carry [data-belt]'); const a2 = await ev(`return [gm.wire,gm.lay?.k]`);
  await click('#carry [data-pipe]'); const a3 = await ev(`return [gm.wire,gm.lay]`); await click('#carry [data-pipe]');
  ok('cable, belt and pipe change places in your hand', [a1, a2, a3, await ev(`return [gm.wire,gm.lay]`)], [[{ a: null }, 'cable'], [null, 'belt'], [{ a: null, pipe: 1 }, null], [null, null]]);
  await ev(`${MANY}S.tech.potato=S.tech.strawberry=1;U.hud();document.querySelectorAll('#bar kbd').forEach(k=>k.style.display='block')`); await shot('bar-desktop');
  ok('eleven kinds: what does not fit is counted', await ev(`const n=document.querySelectorAll('#carry [data-k]').length;return [n<=9,document.querySelector('#carry [data-more]').textContent==='+'+(11-n)]`), [true, true]);
  await click('#carry [data-more]'); ok('and is in the window, under Carried', [(await tiles('.btile')).length, await tiles('.none')], [11, []]);
  await key('Escape', 'Escape'); ok('Escape closes it', await ev(`return U.isOn('build')`), false);

  // ---------- the window ----------
  await ev(`${two}S.bag={solar:1};U.hud()`); await key('q', 'KeyQ');
  ok('Q opens Build, with its title', await ev(`return [U.isOn('build'),document.querySelector('#build .winhead h2').textContent,!!document.querySelector('#build .winhead .close')]`), [true, 'Build', true]);
  ok('every tile is in the category of its item, and in no other', await ev(`const seen=[],bad=[];for(const h of document.querySelectorAll('#buildgrid h3'))for(const b of h.nextElementSibling.children){const k=b.dataset.k||b.dataset.want;if(D.buildCat(k)!==h.textContent||seen.includes(k))bad.push(k);seen.push(k);}return [seen.length>15,bad]`), [true, []]);
  ok('everything that can be placed has a category of the list', await ev(`const B=await import('/js/build-menu.js');return D.ALL.filter(k=>B.placeable(k)&&!D.BUILD_CATS.includes(D.buildCat(k)))`), []);
  ok('a recipe in a new group gets a category of its own', await ev(`D.RGRP.push(['Test things',['testthing']]);const c=D.buildCat('testthing');D.RGRP.pop();return c`), 'Test things');
  ok('what is not researched is not there, and the window says so', await ev(`return [!!document.querySelector('#buildgrid [data-want="gtank"]'),document.querySelector('#buildgrid').textContent.includes('Research')]`), [false, true]);
  await click('[data-bcat="Power"]'); ok('a chip shows one category', await ev(`return [...document.querySelectorAll('#buildgrid h3')].map(h=>h.textContent)`), ['Power']);
  ok('carried items are lit, others dim with their cost', await ev(`const c=k=>[...document.querySelectorAll('[data-want="'+k+'"] small i')].map(i=>+i.textContent);return [document.querySelector('#buildgrid [data-place="solar"] b').textContent,c('bat'),Object.values(D.RECIPES.find(r=>r[0]==='bat')[3][0])]`).then(r => [r[0], JSON.stringify(r[1]) === JSON.stringify(r[2])]), ['1', true]);
  await click('[data-bcat="All"]'); await click('#buildgrid [data-place="solar"]'); ok('a carried one is taken in hand and the window closes', await ev(`return [gm.NEW?.k,U.isOn('build')]`), ['solar', false]);
  await ev(`I.endMove(false);S.bag={wterm:1,brush:1,solar:1};U.hud()`);
  { // dragging from the window: it steps aside
    await ev(open + `gm.S.lockOff=1`); const p = await at('#buildgrid [data-place="solar"]'); await mouse('mousePressed', p); await mouse('mouseMoved', { x: p.x + 20, y: p.y }); const early = await ev(`return gm.NEW?.k`);
    await mouse('mouseMoved', { x: 700, y: 480 }); await mouse('mouseMoved', { x: 720, y: 500 }); await mouse('mouseReleased', { x: 720, y: 500 }); await sleep(60);
    ok('dragging a tile moves the window aside and gives a ghost', [early, await ev(`return [gm.NEW?.k,U.isOn('build')]`)], ['solar', ['solar', false]]); await ev(`I.endMove(false)`);
  }

  // ---------- printing ----------
  const q = `const Q=await import('/js/requests.js');return S.asks.map(a=>[a.what,Q.leftOf(a),a.of,a.at])`;
  await ev(`${two}for(const k in items)delete items[k];S.bag={};N.relinkData();${open}U.hud()`);
  await click('[data-want="solar"]'); ok('without materials it says what is missing', [(await info()).includes('Missing: 2 × iron plate, 3 × silicon wafer'), await ev(`return document.querySelector('[data-bprint="1"]').disabled`), await ev(q)], [true, true, []]);
  await shot('desktop-missing');
  await ev(`have(need(3));U.hud()`.replace(/^/, 'const N=await import("/js/datanet.js"),c=D.RECIPES.find(r=>r[0]==="solar")[3][0],need=n=>Object.fromEntries(Object.keys(c).map(k=>[k,c[k]*n])),have=o=>{Object.assign(S.drives[1].items,o);N.relinkData();};'));
  ok('with materials for three: one can be printed, five not', await ev(`return [1,5].map(n=>document.querySelector('[data-bprint="'+n+'"]').disabled)`), [false, true]);
  await shot('desktop-ready');
  await click('[data-bprint="1"]'); ok('Print 1 makes exactly one request at the terminal', await ev(q), [['solar', 1, 1, 'g4']]);
  ok('the tile and the text say so', [await ev(`return document.querySelector('[data-want="solar"] em').textContent`), (await info()).includes('Asked for 1')], ['Asked for', true]);
  ok('it costs what the recipe says and ends in the storage', await ev(`for(let i=0;i<4000&&S.asks.length;i++){S.power=20;M.sim(.05);}for(let i=0;i<200;i++){S.power=20;M.sim(.05);}U.hud();const d=S.drives[1].items;return [d.solar,d.ironbar,d.wafer]`), [1, 4, 6]);
  ok('and Build says where it is', [(await info()).includes('You have 1 in your storage'), await ev(`return document.querySelector('[data-want="solar"] em').textContent`)], [true, '1 in storage']);
  await ev(`const N=await import('/js/datanet.js');delete S.drives[1].items.solar;S.bag.solar=1;N.relinkData();U.hud()`); ok('in the backpack it is in the bar', [await bar(), await tiles('[data-k="solar"]')], [['solar'], ['solar']]);
  // the reasons, one by one
  const why = async (code, k = 'bat') => { await ev(`${two}S.bag={};${code};N.relinkData();sim(.1);if(U.isOn('build'))U.panel(null);U.panel('build')`); await click(`[data-want="${k}"]`); const r = await ev(`return [document.querySelector('.bwhy')?.textContent||'',document.querySelector('[data-bprint="1"]').disabled,!!document.querySelector('[data-bgo]')]`); await ev(`document.querySelector('[data-bprint="1"]').disabled=false`); await click('[data-bprint="1"]'); return [...r, await ev(`return S.asks.length`)]; };
  ok('no printer', await why(`S.up.printer=0;S.objs=S.objs.filter(o=>o.k!=='xprinter');S.mlinks=[]`), ['You have no 3D printer yet.', true, false, 0]);
  ok('no project', await why(`delete S.tech.asks`), ['To print from here you need the project Print requests.', true, true, 0]); await shot('desktop-no-project');
  ok('no terminal', await why(`S.objs=S.objs.filter(o=>o.k!=='dterm')`), ['To print from here you need a storage terminal.', true, true, 0]);
  ok('no printer on the network', await why(`S.mlinks=[];S.dataLinks=[['g1','g2'],['g2','g4']];W.relayout()`), ['Put a data link in a 3D printer on this network first.', true, true, 0]);
  await ev(`${two}S.bag={};S.tech={pad:1,asks:1,digital:1};have({ironbar:99,copperbar:99});U.panel(null);U.panel('build')`); await click('[data-want="pad"]'); await click('[data-bprint="1"]');
  ok('of what there can be only one, a second is refused', [await ev(`return [S.asks.length,document.querySelector('[data-bprint="1"]').disabled,!!document.querySelector('[data-bprint="5"]')]`), (await info()).includes('This is being made already')], [[1, true, false], true]);
  await ev(`${two}delete S.tech.asks;S.bag={};M.P.queue=[];U.panel(null);U.panel('build')`); await click('[data-want="pole"]'); await click('[data-bgo]');
  ok('Go to the printer walks there and has the recipe ready', await ev(`gm.lampsOff=false;run(30,()=>U.isOn('craft'));return [U.isOn('craft'),gm.selR]`), [true, 'pole']);
  await ev(`U.panel(null);S.belts={'50,41':0};S.bag={};S.tech.miner=1;U.panel('build')`); await click('[data-want="belt"]'); await click('#buildinfo [data-k="belt"]'); ok('without belts in your backpack you can still pick up what lies there', await ev(`return gm.lay?.k`), 'belt');
  await ev(`gm.lay=null;S.belts={};U.hud()`);
  // the keyboard alone
  await ev(`${two}have({ironbar:20,copperbar:20});S.bag={};U.panel(null);U.panel('build');document.querySelector('[data-want="bat"]').focus()`); await key('Enter', 'Enter');
  ok('Enter opens a tile and keeps the focus', await ev(`return [document.activeElement.dataset.want,!!document.querySelector('[data-bprint]')]`), ['bat', true]);
  await ev(`document.querySelector('[data-bprint="5"]').focus()`); await key('Enter', 'Enter'); ok('and Print 5 asks for five', await ev(q), [['bat', 5, 5, 'g4']]);

  // ---------- missions ----------
  const mission = (name, code) => ev(`const G=await import('/js/guide.js');U.panel(null);gm.arr=false;gm.wire=null;gm.lay=null;S.gh=0;S.mi=G.MI.findIndex(m=>m[1]===${JSON.stringify(name)});${code};S.pos.print=null;U.hud();return [S.mi===G.MI.findIndex(m=>m[1]===${JSON.stringify(name)}),gm.hintEl&&(gm.hintEl.dataset.k||gm.hintEl.id)]`);
  const fresh = `S.landed=S.stepped=S.blasted=1;S.t=60;S.les={};S.rooms=[];S.lockOff=1;S.belts={};S.pipes=[];S.wires=[];S.mlinks=[];S.asks=[];S.dataLinks=[];S.salv=[];S.cargo={};S.objs=[];M.P.queue=[];M.P.cur=null;M.P.path=[];M.P.in=null;gm.oxy=90;const W=await import('/js/world.js');[M.P.x,M.P.y]=[260,300]`;
  ok('Place the shelter: the hint is on the bar', await mission('Place the shelter', `${fresh};S.bag={shelter:1};W.relayout()`), [true, 'shelter']);
  await click('#carry [data-k="shelter"]'); ok('and placing it from there finishes the mission', await ev(`const mi=S.mi,fit=gm.arrD.ok;I.endMove(true);run(40,()=>S.objs.length>0);U.hud();return [fit,S.objs.map(o=>o.k),S.mi>mi]`), [true, ['shelter'], true]);
  ok('Place the panel: the hint is on the bar', await mission('Place the panel', `S.bag={solar:1,cable:1}`), [true, 'solar']);
  await click('#bbuild'); ok('with Build open the hint is in the window', await ev(`U.hud();return [gm.hintEl?.dataset.k,!!gm.hintEl?.closest('#build')]`), ['solar', true]);
  await click('#buildgrid [data-k="solar"]'); ok('and from there it works too', await ev(`const mi=S.mi;I.endMove(true);run(40,()=>S.objs.length>1);U.hud();return [S.objs.length,S.mi>mi]`), [2, true]);
  ok('Connect it: the hint is on Cable', await ev(`U.hud();return gm.hintEl?.dataset.k`), 'cable');

  // ---------- phones ----------
  for (const [w, h] of [[320, 568], [360, 740], [390, 844], [740, 360]]) {
    const who = `${w}x${h}`; await size(w, h, true); await sleep(200);
    await ev(`${two}gm.touchy=true;S.gh=1;gm.arr=false;U.panel(null);${MANY}S.tech.potato=S.tech.beds=1;S.objs.push({id:30,k:'slim',x:440,y:340,w:24,h:8,plot:{c:null,g:0,w:1}});W.relayout();U.hud()`); await sleep(150);
    ok(`${who}: the bar fits, with a button for the rest`, [await fits(), await ev(`const n=document.querySelectorAll('#carry [data-k]').length;return n>=4&&document.querySelector('#carry [data-more]')?.textContent==='+'+(11-n)`)], [[], true]); await shot(`bar-${who}`);
    await ev(`S.bag={solar:1,cable:2};U.hud()`); await tap('#carry [data-k="solar"]'); ok(`${who}: a tap takes it in hand`, await ev(`return [gm.NEW?.k,document.querySelector('#carry .on')?.dataset.k]`), ['solar', 'solar']); await tap('#carry [data-k="solar"]');
    await tap('#bbuild'); ok(`${who}: the window fits`, [await fits(), await ev(`const r=document.querySelector('#build').getBoundingClientRect(),g=document.querySelector('#buildgrid');return [r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,g.scrollWidth<=g.clientWidth,g.clientHeight>=100]`)], [[], [true, true, true]]); await shot(`grid-${who}`);
    await tap('[data-want="farmcart"]').catch(() => 0); await tap('[data-want="bat"]'); ok(`${who}: with a choice open too`, [await fits(), await ev(`const g=document.querySelector('#buildgrid'),i=document.querySelector('#buildinfo');return [g.clientHeight>=100,i.scrollHeight<=i.clientHeight+1||getComputedStyle(i).overflowY==='auto']`)], [[], [true, true]]); await shot(`missing-${who}`);
    await ev(`const N=await import('/js/datanet.js');Object.assign(S.drives[1].items,{ironbar:40,copperbar:40});N.relinkData();U.hud()`); await tap('[data-bprint="1"]'); ok(`${who}: one tap, one request`, await ev(q), [['bat', 1, 1, 'g4']]); await shot(`asked-${who}`);
    const g = await at('#buildgrid [data-want="pole"]'), y0 = await ev(`const e=document.querySelector('#buildgrid');e.scrollTop=0;return e.scrollTop`);
    await touch('touchStart', g); for (let i = 1; i < 9; i++) await touch('touchMove', { x: g.x, y: g.y - i * 12 }); await touch('touchEnd'); await sleep(150);
    ok(`${who}: a finger scrolls the tiles`, await ev(`return document.querySelector('#buildgrid').scrollTop>${y0}`));
    await ev(`U.panel(null)`);
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.stack, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
