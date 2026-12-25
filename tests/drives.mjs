// Drive racks and portable drives: placing, inserting, ejecting, every way a drive changes hands, fainting, and repairing a damaged save.
// Run: node tests/drives.mjs [folder for screenshots]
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
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });

// a base of three rooms with the player inside; b = the backpack
const base = `const W=await import('/js/world.js');S.landed=S.stepped=S.blasted=1;S.map=7;for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.bag={};S.inv=[];S.sh={mat:{},out:{},job:null,fin:{},fout:{},prog:{}};S.t=60;S.power=20;S.air=1;S.bar=1;S.mi=99;S.gh=1;S.drives={};S.nextDrive=1;gm.hand=null;gm.started=true;document.querySelector('#modal').style.display='none';W.genWorld();W.relayout();gm.arr=false;gm.NEW=null;M.P.in=null;gm.st='base';M.P.x=444;M.P.y=334;M.P.path=[];M.P.queue=[];M.P.cur=null;M.P.suit=0;U.panel(null);`;
// a rack and a chest beside the player, and two filled drives
const kit = `${base}const G=await import('/js/digital.js'),x=Math.round(M.P.x/4)*4,y=Math.round(M.P.y/4)*4;const rack={id:S.nid++,k:'drack',x:x+12,y:y-8,w:16,h:16,e:0,dust:0,bays:[null,null,null,null]},chest={id:S.nid++,k:'chest',x:x-28,y:y-4,w:16,h:10,e:0,dust:0,items:{}};S.objs.push(rack,chest);S.drives={1:{tier:'disk1',items:{ironbar:21,ice:2}},2:{tier:'disk1',items:{wafer:7}}};S.nextDrive=3;W.relayout();`;
// every drive with its owner and contents, and the goods as a check that nothing changes
const own = `(()=>{const l=[];for(const o of S.objs){(o.bays||[]).forEach((id,i)=>id&&l.push(id+' bay'+i));for(const k in o.items||{})if(k.includes('@'))l.push(k.slice(5)+' chest'+(o.items[k]===1?'':' x'+o.items[k]));}for(const k in S.bag)if(k.includes('@'))l.push(k.slice(5)+' bag'+(S.bag[k]===1?'':' x'+S.bag[k]));for(const c of S.salv)for(const k in c.items)if(k.includes('@'))l.push(k.slice(5)+' crate');return l.sort();})()`;
const owners = () => ev(`return ${own}`), goods = () => ev(`return S.drives`);
const FULL = { 1: { tier: 'disk1', items: { ironbar: 21, ice: 2 } }, 2: { tier: 'disk1', items: { wafer: 7 } } };
const open = () => ev(`const {openDevice}=await import('/js/digital-ui.js');U.panel(null);openDevice(S.objs.find(o=>o.k==='drack'))`);
const said = () => ev(`return gm.sayTx`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  ok('a new farm has no drives', await ev(`return [S.drives,S.nextDrive]`), [{}, 1]);

  // out of the dev window, and nowhere else
  await ev(`${base}U.panel('dev')`);
  await ev(`document.querySelector('#devq').value='drive';U.hud()`);
  ok('the dev window has the rack and the blank drive', await ev(`return [...document.querySelectorAll('#devgrid [data-item]')].map(b=>b.dataset.item).filter(k=>/disk|drack/.test(k)).sort()`), ['disk1', 'disk16', 'disk4', 'disk64', 'drack']);
  ok('before the research nothing of it can be printed or built', await ev(`document.querySelector('#devq').value='';U.panel('build');U.hud();const b=!!document.querySelector('#build [data-place="drack"]');U.panel(null);return [D.RECIPES.filter(r=>/disk|drack/.test(r[0])).length,D.known('drack'),D.known('disk1')||D.known('disk4')||D.known('disk16')||D.known('disk64'),b]`), [5, false, false, false]);

  // place it: Build, ghost, confirm
  await ev(`S.bag={drack:1,disk1:2};U.panel('build');U.hud()`);
  ok('a drive cannot be placed on the floor', await ev(`return [D.canPlace('disk1'),D.canPlace('drack'),!!document.querySelector('#build [data-place="disk1"]')]`), [false, true, false]);
  await click('#build [data-place="drack"]');
  ok('the rack may only stand on the floor inside', await ev(`const a=gm.arrD.ok,{x,y}=gm.NEW;I.dragItem(M.P.x,M.P.y-400);const b=gm.arrD.ok;I.dragItem(x,y);return [a,b,gm.arrD.ok]`), [true, false, true]);
  await click('[data-mv="1"]');
  await ev(`run(20,()=>S.objs.length)`);
  ok('the rack is built, with four empty bays', await ev(`return S.objs.map(o=>[o.k,o.bays])`), [['drack', [null, null, null, null]]]);
  ok('it is no part of the power grid', await ev(`const W=await import('/js/world.js'),o=S.objs[0];return [W.plugs(o),W.nodeAt(o.x+8,o.y+8),gm.NETS.length]`), [false, null, 0]);
  ok('the lesson shows', await ev(`const G=await import('/js/guide.js');for(let i=0,l;i<60&&(l=G.lessonNow())&&l[0]!=='drives';i++)S.les[l[0]]=1;return G.lessonNow()?.[0]`), 'drives');

  // walk up and open it by clicking
  await ev(`const o=S.objs[0];I.act(o.x+8,o.y+4);run(20,()=>U.isOn('digital'))`);
  ok('clicking the rack opens its window', await ev(`return [U.isOn('digital'),document.querySelector('#digtitle').textContent.startsWith('Drive rack #')]`), [true, true]);
  await shot('rack-empty');
  await click('[data-x="bay:1"]'); await shot('rack-pick');
  await click('[data-x="ins:1:disk1"]');
  ok('a blank drive gets number 1', await ev(`return [S.objs[0].bays,S.bag.disk1,S.nextDrive,S.drives]`), [[null, 1, null, null], 1, 2, { 1: { tier: 'disk1', items: {} } }]);
  await shift(inBox('bag', 'Blank 1K drive'));
  ok('Shift-click fills the first empty bay', await ev(`return [S.objs[0].bays,S.bag.disk1,S.nextDrive]`), [[2, 1, null, null], 0, 3]);
  await ev(`U.use('g'+S.objs[0].id,'take')`);
  ok('a rack with drives cannot be picked up', await ev(`return [S.objs.length,!!S.bag.drack]`), [1, false]);
  ok('moving the rack keeps the drives', await ev(`const o=S.objs[0],x=o.x;I.startMove('g'+o.id);const closed=!U.isOn('digital');I.dragItem(o.x-48,o.y-4);I.endMove(true);return [closed,o.x!==x,o.bays]`), [true, true, [2, 1, null, null]]);
  await ev(`run(1);M.P.x=S.objs[0].x+24;M.P.y=S.objs[0].y+8`); await open();
  await click('[data-x="eject:0:2"]'); await click('[data-x="eject:1:1"]');
  ok('ejected drives are in the backpack under their number', await owners(), ['1 bag', '2 bag']);
  ok('an empty rack can be picked up', await ev(`U.use('g'+S.objs[0].id,'take');return [S.objs.length,S.bag.drack]`), [0, 1]);

  // every way a drive changes hands
  await ev(kit + `S.bag={'disk@1':1,'disk@2':1,iron:8};`); await open();
  await shot('rack-two');
  await drag(inBox('bag', '1K drive #1'), '[data-bay="2"]');
  ok('dragging a drive to a bay', await owners(), ['1 bay2', '2 bag']);
  await click(inBox('bag', '1K drive #2')); await click('[data-bay="0"] div');
  ok('clicking a drive and then a bay', await owners(), ['1 bay2', '2 bay0']);
  await shot('rack-filled');
  await drag(inBox('bag', 'Iron ore'), '[data-bay="1"]');
  ok('ore does not go into a bay', [await said(), await ev(`return [S.bag.iron,gm.hand,S.objs[0].bays]`)], ['Only drives go in a rack', [8, null, [2, null, 1, null]]]);
  await drag('[data-disk="0:2"]', '[data-cell="bag,1,1"]');
  ok('dragging a drive out of its bay', await owners(), ['1 bay2', '2 bag']);
  await drag('[data-disk="2:1"]', '[data-row="3"]'); ok('dragging a drive to an empty bay', await owners(), ['1 bay3', '2 bag']);
  await ev(`S.objs[0].bays[0]=2;delete S.bag['disk@2'];U.hud()`); await drag('[data-disk="3:1"]', '[data-row="0"]'); ok('onto another drive: they trade places', await owners(), ['1 bay0', '2 bay3']);
  await drag('[data-disk="0:1"]', '[data-row="0"] small'); ok('back on its own bay: nothing changes', await owners(), ['1 bay0', '2 bay3']);
  await ev(`S.objs[0].bays=[null,null,1,null];S.bag['disk@2']=1;U.hud()`);
  await click('[data-disk="2:1"]', { modifiers: 8 });
  ok('Shift-click takes a drive out', await owners(), ['1 bag', '2 bag']);
  await shift(inBox('bag', '1K drive #1')); await ev(`S.bag={'disk@2':1,iron:8,copper:8,quartz:8};U.hud()`); await click('[data-x="eject:0:1"]');
  ok('a full backpack leaves the drive where it is', [await said(), await owners()], ['Backpack full', ['1 bay0', '2 bag']]);
  await click(inBox('bag', 'Iron ore')); await click('[data-x="eject:0:1"]');
  ok('also while a stack from it is in hand', [await owners(), await ev(`return S.bag.iron`)], [['1 bay0', '2 bag'], 8]);
  ok('an old button cannot eject another drive', await ev(`const G=await import('/js/digital.js');delete S.bag.iron;return [G.ejectDrive(S.objs[0],0,9),G.insertDrive(S.objs[0],0,'disk@2'),G.insertDrive(S.objs[0],1,'disk@7')]`), ['Bay changed, choose again', 'Bay changed, choose again', 'Bring a drive in your backpack']);
  await ev(`const o=S.objs[0];o.bays=[3,4,5,6];for(const i of o.bays)S.drives[i]={tier:'disk1',items:{}};U.hud()`); await shift(inBox('bag', '1K drive #2'));
  ok('four bays is the most', await said(), 'All four bays are occupied');

  // chests
  await ev(kit + `S.bag={'disk@1':1,'disk@2':1,iron:8};const C=await import('/js/chests.js');C.bindChest(chest);U.panel('chest')`);
  await drag(inBox('bag', '1K drive #1'), '[data-cell="chest,2,1"]');
  await shift(inBox('bag', '1K drive #2'));
  ok('drives go into a chest', await owners(), ['1 chest', '2 chest']);
  await shot('chest');
  await ev(`U.use('g'+S.objs[1].id,'take')`);
  ok('a chest with drives cannot be picked up', await ev(`return S.objs.length`), 2);
  await drag(inBox('bag', 'Iron ore'), inBox('chest', '1K drive #1'));
  ok('no swapping with a drive', [await owners(), await ev(`return [S.bag.iron,S.objs[1].items.iron||0]`)], [['1 chest', '2 chest'], [8, 0]]);
  await drag(inBox('chest', '1K drive #1'), '[data-cell="chest,3,1"]');
  ok('moving a drive within the chest', [await owners(), await ev(`return S['chestGrid'+S.objs[1].id].filter(s=>s.k==='disk@1')`)], [['1 chest', '2 chest'], [{ k: 'disk@1', n: 1, x: 3, y: 1 }]]);
  await shift(inBox('chest', '1K drive #1')); await right(inBox('chest', '1K drive #2')); await click('[data-cell="bag,1,1"]');
  ok('and back into the backpack', await owners(), ['1 bag', '2 bag']);
  ok('the goods on them never changed', await goods(), FULL);
  await click(inBox('bag', '1K drive #1'));
  ok('a drive in hand shows how full it is, and cannot be thrown away or emptied', await ev(`const t=document.querySelector('#chestinfo .act');return [t.textContent.includes('1K drive #1 · 23 / 1,024'),!!t.querySelector('[data-x="trash"]'),!!t.querySelector('[data-x="blank"]')]`), [true, false, false]);
  await ev(`U.doX('trash');U.panel(null)`);
  ok('nothing was thrown away', await owners(), ['1 bag', '2 bag']);

  // where drives may not go
  await ev(kit + `S.objs.push({id:S.nid++,k:'shelter',x:x-400,y,w:44,h:20,e:0,dust:0});W.relayout();S.bag={'disk@1':1,ice:1};M.P.in='pod';M.P.x=x-380;M.P.y=y+24;gm.st='pod';U.panel('store')`);
  await shift(inBox('bag', '1K drive #1'));
  const sh1 = await said(); await click('[data-x="shall"]');
  ok('the shelter does not take a drive', [sh1, await owners()], ['Carry drives by hand to a rack or a chest', ['1 bag']]);
  ok('nor does any other box', await ev(`const X=await import('/js/machines.js'),o={id:99,k:'xprinter',x:0,y:0,w:20,h:13};X.ensureX(o);const t=Object.keys(D.BOX).filter(b=>{try{return D.BOX[b].ok('disk@1');}catch(e){return 'error '+b;}});return t.sort()`), ['bag']);
  ok('nor the sink beside a machine', await ev(`gm.hand={k:'disk@1',n:1,b:'bag'};U.toSink();const r=[S.sh.mat['disk@1']||0,S.bag['disk@1']];gm.hand=null;U.panel(null);gm.st='base';return r`), [0, 1]);
  for (const t of ['hout', 'fout']) ok(`${t === 'hout' ? 'an output' : 'a filter'} hatch passes over a drive and takes the next thing`, await ev(kit + `chest.items={'disk@1':1,iron:2};gm.LK&&0;const TL=W.TL,k=W.tileKey(chest.x+20,chest.y+4);for(let i=0;i<4;i++)S.belts[(+k.split(',')[0]+i)+','+k.split(',')[1]]=0;S.hat[k]={t:'${t}',c:0,r:[{m:'any',l:[]}]};gm.lampsOff=false;S.power=20;run(12);return [${own},chest.items.iron||0,Object.values(S.bits).map(b=>b.k)]`), [['1 chest'], 0, ['iron', 'iron']]);

  // back to blank
  await ev(kit + `S.drives[2].items={};S.bag={'disk@1':1,'disk@2':1};U.panel('inv')`);
  await click(inBox('bag', '1K drive #2')); await click('[data-x="blank"]');
  ok('it asks first, by number', await ev(`return [document.querySelector('[data-x="blank"]').textContent,!!S.drives[2]]`), ['Return drive #2 to blank?', true]);
  await shot('blank'); await click('[data-x="blank"]');
  ok('then it is an ordinary blank again', await ev(`return [${own},S.bag.disk1,S.drives[2]||0,S.nextDrive]`), [['1 bag'], 1, 0, 3]);
  ok('a drive with goods on it refuses', await ev(`const G=await import('/js/digital.js');return [G.blankDrive('disk@1'),!!S.drives[1]]`), ['Empty the drive first', true]);

  // running out of air
  const faint = `M.faint();const text=document.querySelector('#modal').textContent;document.querySelector('#modal').style.display='none';gm.started=true;`;
  await ev(kit + `S.bag={'disk@1':1,'disk@2':1,iron:8};S.objs=S.objs.filter(o=>o!==chest);S.cr=0;U.panel('inv')`); await click(inBox('bag', '1K drive #1'));
  ok('fainting leaves the drives in a crate, also the one in hand', await ev(`const at=[M.P.x,M.P.y];${faint}const c=S.salv[0];return [${own},S.bag,Math.hypot(c.x-at[0],c.y-at[1])<60,text.includes('Your data drives are in a salvage crate where you fell')]`), [['1 crate', '2 crate'], {}, true, true]);
  await ev(`gm.crateId=S.salv[0].id;gm.st='salv';[M.P.x,M.P.y]=[S.salv[0].x+7,S.salv[0].y+5];U.panel('store')`);
  await shot('crate'); await click('[data-x="salvall"]');
  ok('Take all brings them back', [await owners(), await goods()], [['1 bag', '2 bag'], FULL]);
  ok('without a safe spot you keep them', await ev(kit + `S.bag={'disk@1':1,iron:3};const Z=await import('/js/world.js');S.salv=[];for(let a=-20;a<20;a++)for(let b=-20;b<20;b++)S.belts[Z.tileKey(M.P.x+a*8,M.P.y+b*8)]=0;S.cr=0;const n=S.nid;${faint}S.belts={};return [${own},S.bag,S.salv,S.nid===n,text.includes('you still have your data drive')]`), [['1 bag'], { 'disk@1': 1 }, [], true, true]);
  ok('a backpack that is too full gives up ordinary things first', await ev(kit + `S.bag={'disk@1':1,iron:8,copper:8,quartz:8,ice:1};U.settle();return [${own},S.salv.length]`), [['1 bag'], 1]);

  // found in review
  await ev(kit + `S.bag={iron:8,copper:8,quartz:8};S.up={...S.up};S.salv=[{id:S.nid++,x:M.P.x-7,y:M.P.y-5,w:14,h:10,items:{printer:1,'disk@1':1}}];gm.crateId=S.salv[0].id;gm.st='salv';U.panel('store')`);
  await click(inBox('salv', '1K drive #1')); await click('[data-x="salvall"]'); await ev(`S.bag.iron=0;U.hud()`); await click('[data-cell="bag,0,0"]');
  ok('Take all with a drive in hand does not double it', await owners(), ['1 bag']);
  await ev(kit + `S.bag={'disk@1':1,iron:8}`); await open(); await click('[data-x="bay:1"]'); await click(inBox('bag', '1K drive #1')); await click('[data-x="bayx:1"]');
  ok('Cancel does not insert the drive in hand', await owners(), ['1 bag']);
  await ev(`U.panel(null);S.objs[0].bays=[2,null,null,null]`); await open(); await drag('[data-disk="0:2"]', inBox('bag', 'Iron ore'));
  ok('a drive dragged onto an item stays in its bay', [await owners(), await said()], [['1 bag', '2 bay0'], 'Choose an empty slot']);
  await drag('[data-disk="0:2"]', '[data-cell="bag,1,1"]');
  ok('and goes to the slot you choose', await ev(`return S.inv.filter(s=>s.k==='disk@2')`), [{ k: 'disk@2', n: 1, x: 1, y: 1 }]);
  ok('two drives saved in one slot get their own', await ev(kit + `S.bag={'disk@1':1,'disk@2':1};S.inv=[{k:'disk@1',n:1,x:0,y:0},{k:'disk@2',n:1,x:0,y:0}];const l=U.tidy('bag');return [l.length,l[0].x!==l[1].x||l[0].y!==l[1].y]`), [2, true]);
  ok('no two drives share a number when they run out', await ev(kit + `const G2=await import('/js/digital.js');S.nextDrive=Number.MAX_SAFE_INTEGER;S.bag={disk1:1};return [G2.insertDrive(rack,0,'disk1'),S.bag.disk1,rack.bays[0]]`), ['There are no drive numbers left', 1, null]);
  ok('too many drives stay in the backpack when no crate can stand here', await ev(kit + `for(const i of [3,4,5])S.drives[i]={tier:'disk1',items:{}};S.bag=Object.fromEntries([1,2,3,4,5].map(i=>['disk@'+i,1]));for(let a=-20;a<20;a++)for(let b=-20;b<20;b++)S.belts[W.tileKey(M.P.x+a*8,M.P.y+b*8)]=0;U.settle();const n=S.salv.length;S.belts={};U.settle();return [n,${own}]`), [0, ['1 crate', '2 bag', '3 bag', '4 bag', '5 bag']]);
  ok('a crate under belts is not used', await ev(kit + `S.bag={'disk@1':1};S.cr=0;S.salv=[{id:S.nid++,x:M.P.x-7,y:M.P.y-5,w:14,h:10,items:{iron:1}}];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)S.belts[W.tileKey(M.P.x+a*8,M.P.y+b*8)]=0;${faint}return [S.salv.length,S.salv[0].items]`), [2, { iron: 1 }]);

  // reload and save code
  await ev(kit + `rack.bays=[1,null,null,null];chest.items={'disk@2':1};S.les={};U.panel(null);V.save()`);
  await load(); await click('[data-m="view:load"]'); await click('[data-m="play:1"]');
  ok('drives survive a reload', [await owners(), await goods(), await ev(`return document.querySelector('#modal').textContent.includes('repaired')`)], [['1 bay0', '2 chest'], FULL, false]);
  ok('repairing a good save changes nothing, twice', await ev(`const t=JSON.stringify(S),a=V.merge(JSON.parse(t)),b=V.merge(JSON.parse(JSON.stringify(a)));return [a.fixes,b.fixes,JSON.stringify(b.drives)===JSON.stringify(S.drives),JSON.stringify(b.objs)===JSON.stringify(S.objs)]`), [[], [], true, true]);
  ok('a farm from before drives opens', await ev(`const d=JSON.parse(JSON.stringify(S));delete d.drives;delete d.nextDrive;d.objs=[];const s=V.merge(d);return [s.drives,s.nextDrive,s.fixes]`), [{}, 1, []]);
  // bigger drives
  const print = (tech, mat, more = '') => ev(kit + `S.up.printer=1;delete S.off.print;S.tech=${JSON.stringify(tech)};S.mat=${JSON.stringify(mat)};S.out={};S.job=S.loop=null;const go=n=>{for(let i=0;i<n;i++){S.power=20;M.sim(1);}},left=o=>Object.fromEntries(Object.entries(o).filter(e=>e[1]));${more};M.craft(gm.pr,1);const paid=left(S.mat);go(30);return [paid,left(S.out)]`);
  for (const [k, tech, mat] of [['disk4', { density4: 1 }, { disk1: 3, talloy: 2 }], ['disk16', { density16: 1 }, { disk4: 3, talloy: 4 }], ['disk64', { density64: 1 }, { disk16: 3, talloy: 8 }]]) {
    ok(`${k}: three of the size below and titanium alloy`, await print(tech, mat, `gm.pr='${k}'`), [{}, { [k]: 1 }]);
    ok(`${k}: not before its research`, await print({ digital: 1 }, mat, `gm.pr='${k}'`), [mat, {}]);
    ok(`${k}: one drive short is not enough`, await print(tech, { ...mat, [Object.keys(mat)[0]]: 2 }, `gm.pr='${k}'`), [{ ...mat, [Object.keys(mat)[0]]: 2 }, {}]);
  }
  ok('a drive with a number is no material, also when it is empty', await ev(kit + `S.up.printer=1;S.tech={density4:1};S.drives[1].items=S.drives[2].items={};S.bag={'disk@1':1,'disk@2':1,talloy:2,disk1:1};S.mat={};const O=await import('/js/ui.js');U.panel('craft');for(const k of Object.keys(S.bag))if(D.BOX.mat?.ok(k)===true&&k.includes('@'))return 'taken';M.craft('disk4',1);U.panel(null);return [S.job,${own}]`), [null, ['1 bag', '2 bag']]);
  ok('cancel gives the drives back', await ev(kit + `S.up.printer=1;delete S.off.print;S.tech={density16:1};S.mat={disk4:3,talloy:4};S.out={};S.job=S.loop=null;M.craft('disk16',1);S.power=20;M.sim(1);const a=[S.job.id,S.mat.disk4];U.doX('pstop');return [...a,S.mat,S.job]`), ['disk16', 0, { disk4: 3, talloy: 4 }, null]);
  const net = `const N=await import('/js/datanet.js');S.objs=[rack,{id:S.nid++,k:'dctrl',x:rack.x+24,y:rack.y,w:16,h:16,e:0,dust:0}];const c=S.objs[1];S.dataLinks=[N.pair('g'+rack.id,'g'+c.id)];S.wires=[['base','g'+c.id]];S.drives={};const fill=(...l)=>{l.forEach(([t,items],i)=>{S.drives[i+1]={tier:t,items};rack.bays[i]=i+1;});S.nextDrive=l.length+1;W.relayout();N.relinkData();return N.netOf(rack);};`;
  ok('a 64K drive holds 65,536 and not one more', await ev(kit + net + `const r=[];for(const n of [65535,65536,65537]){const q=fill(['disk64',{}]);r.push([N.store(q,'iron',n),S.drives[1].items.iron,q.free]);}return r`), [[65535, 65535, 1], [65536, 65536, 0], [65536, 65536, 0]]);
  ok('four 64K drives hold 262,144', await ev(kit + net + `const q=fill(...[1,2,3,4].map(()=>['disk64',{}])),f=q.free,s=N.store(q,'iron',3e5);return [f,s,N.take(q,'iron',3e5),q.free]`), [262144, 262144, 262144, 262144]);
  ok('sizes can be mixed: each fills up in turn', await ev(kit + net + `const q=fill(['disk1',{}],['disk4',{}],['disk16',{}],['disk64',{}]);const s=N.store(q,'ice',6000);const a=[1,2,3,4].map(i=>S.drives[i].items.ice||0);return [s,a,G.rackUse(rack).cap]`), [6000, [1024, 4096, 880, 0], 87040]);
  await ev(kit + `S.bag={disk4:1,disk16:1,disk64:1};S.drives[1].tier='disk64';S.drives[1].items={iron:41000};rack.bays[0]=1;S.drives[2].items={}`); await open();
  await shift(inBox('bag', 'Blank 4K drive')); await shift(inBox('bag', 'Blank 16K drive')); await shift(inBox('bag', 'Blank 64K drive'));
  ok('every size goes into a rack', await ev(`return [S.objs[0].bays.map(i=>S.drives[i].tier),S.bag]`), [['disk64', 'disk4', 'disk16', 'disk64'], { disk4: 0, disk16: 0, disk64: 0 }]);
  await shot('rack-sizes'); await click('[data-x="eject:2:4"]');
  ok('an empty 16K drive returns to a blank of its own size', await ev(`return [G2.blankDrive('disk@4'),S.bag.disk16]`.replace('return', `const G2=await import('/js/digital.js');return`)), ['', 1]);
  ok('bigger drives survive loading', await ev(`const s=V.merge(JSON.parse(JSON.stringify({...S,salv:[]})));return [s.drives[1],s.drives[3].tier]`), [{ tier: 'disk64', items: { iron: 41000 } }, 'disk4']);
  await ev(kit + `rack.bays=[1,null,null,null];chest.items={'disk@2':1};S.dataLinks=[];S.les={};U.panel(null);V.save()`);
  // two farms with a drive of the same number
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true;const s=JSON.parse(JSON.stringify(S));s.drives[1].items={glass:5};localStorage.setItem('moonfarm_2',JSON.stringify(s));V.save()`);
  await load(); await click('[data-m="view:load"]'); await click('[data-m="play:2"]');
  ok('another farm has its own drive #1', await ev(`return [S.drives[1].items,gm.devId]`), [{ glass: 5 }, null]);

  // damaged saves: d is the save, the answer is owners, contents of 1 and 2, the counter and what was said
  const fix = (code) => ev(`const d=JSON.parse(localStorage.getItem('moonfarm_1'));d.me={x:300,y:210};d.salv=[];const rack=d.objs.find(o=>o.bays),chest=d.objs.find(o=>o.items);${code};const s=V.merge(d);return (S=>[${own},Object.fromEntries(Object.entries(S.drives).map(([k,r])=>[k,r.items])),S.nextDrive,S.fixes.length])(s)`);
  const A = { ironbar: 21, ice: 2 }, W7 = { wafer: 7 };
  ok('ownerless drive: into a crate at your feet', await fix(`rack.bays=[null,null,null,null]`), [['1 crate', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('two owners: the rack keeps it', await fix(`chest.items['disk@1']=1;d.bag['disk@1']=1`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('twice in a rack: the first bay keeps it', await fix(`rack.bays=[1,1,null,null]`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('a drive that does not exist is dropped', await fix(`d.bag['disk@9']=1;d.bag['disk@07']=1;rack.bays[2]=8`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 2]);
  ok('more than one of a drive becomes one', await fix(`chest.items['disk@2']=5`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('on a belt or in a printer: back to a crate', await fix(`delete chest.items['disk@2'];d.mat['disk@2']=1;d.bits['1,1']={k:'disk@2',p:0}`), [['1 bay0', '2 crate'], { 1: A, 2: W7 }, 3, 2]);
  ok('in the rover: taken out', await fix(`d.rv={x:0,y:0,h:{'disk@1':1}}`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('a tier that is no text does not stop the farm from opening', await fix(`d.drives[1].tier={toString:'disk1'};d.salv=[null]`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 2]);
  ok('a counter that is too low goes up', await fix(`d.nextDrive=1`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('too much on a drive stays', await fix(`d.drives[1].items.ironbar=5000`), [['1 bay0', '2 chest'], { 1: { ironbar: 5000, ice: 2 }, 2: W7 }, 3, 0]);
  ok('unknown goods and wrong numbers go', await fix(`Object.assign(d.drives[1].items,{plasma:4,glass:-3,iron:1.5,copper:0})`), [['1 bay0', '2 chest'], { 1: A, 2: W7 }, 3, 1]);
  ok('in a delivery beside the pad: taken out, the rest stays', await ev(`const d=JSON.parse(localStorage.getItem('moonfarm_1'));d.crate='printer,disk@1';const s=V.merge(d);d.crate='disk@1';return [s.crate,s.fixes.length,V.merge(d).crate]`), ['printer', 1, 0]);
  ok('what does not belong on a drive goes into a crate', await ev(`const d=JSON.parse(localStorage.getItem('moonfarm_1'));d.drives[1].items.solar=1;const s=V.merge(d);return [s.drives[1].items,s.salv.map(c=>c.items),s.fixes.length,V.merge(JSON.parse(JSON.stringify(s))).fixes]`), [A, [{ solar: 1 }], 1, []]);
  ok('two racks with one number: the second gets its own', await ev(`const d=JSON.parse(localStorage.getItem('moonfarm_1')),r=d.objs.find(o=>o.bays);d.objs.push({...r,x:r.x+40,bays:[2,null,null,null]});delete d.objs.find(o=>o.items).items['disk@2'];const s=V.merge(d),l=s.objs.map(o=>o.id);return [new Set(l).size===l.length,l.every(i=>i<s.nid),s.objs.filter(o=>o.bays).map(o=>o.bays[0]),s.fixes.length]`), [true, true, [1, 2], 1]);
  ok('a farm without its list of things still opens, and the drives are saved', await fix(`d.objs=null`), [['1 crate', '2 crate'], { 1: A, 2: W7 }, 3, 2]);
  ok('a rack that stands nowhere goes into the crate with its drive, a wrong size is put right', await ev(`const d=JSON.parse(localStorage.getItem('moonfarm_1')),r=d.objs.find(o=>o.bays);r.x='440';const s=V.merge(d);r.x=440;r.w=1e9;const t=V.merge(d);return [s.objs.some(o=>o.bays),s.salv.map(c=>c.items),t.objs.find(o=>o.bays).w]`), [false, [{ drack: 1, 'disk@1': 1 }], 16]);
  ok('nonsense instead of drives', await fix(`d.drives='x';rack.bays='y';delete d.nextDrive`), [[], {}, 1, 2]);
  // through the menu: opens, tells, and keeps the original
  await ev(`U.panel(null);(await import('/js/menu.js')).leaveToMenu();const d=JSON.parse(localStorage.getItem('moonfarm_1'));d.objs.find(o=>o.bays).bays=[null,null,null,null];const raw=JSON.stringify(d);localStorage.setItem('raw',raw);localStorage.setItem('moonfarm_1',raw)`);
  await load(); await click('[data-m="view:load"]'); await click('[data-m="play:1"]');
  ok('a damaged farm opens, says so and keeps a backup', await ev(`return [document.querySelector('#modal h1').textContent,localStorage.getItem('moonfarm_backup_1')===localStorage.getItem('raw'),${own}]`), ['Your farm was repaired', true, ['1 crate', '2 chest']]);
  await shot('repaired');
  ok('and the next time it is whole', await ev(`return V.merge(JSON.parse(localStorage.getItem('moonfarm_1'))).fixes`), []);

  // phone, by touch
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(kit + `S.bag={'disk@1':1,'disk@2':1,disk1:2};S.up={...S.up};S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.touchy=true;U.hud()`); await open(); await sleep(150);
  await tap(inBox('bag', '1K drive #1')); await tap('[data-bay="0"] div');
  ok('phone: tap a drive, tap a bay', await owners(), ['1 bay0', '2 bag']);
  await tap('[data-x="bay:3"]'); await shot('phone-pick');
  ok('phone: buttons are big enough and fit', await ev(`return [[...document.querySelectorAll('.bay button,.bpick button')].every(b=>b.getBoundingClientRect().height>=44),document.querySelector('#digital').getBoundingClientRect().right<=innerWidth]`), [true, true]);
  await tap('[data-x="ins:3:disk@2"]');
  ok('phone: Insert and choose', await owners(), ['1 bay0', '2 bay3']);
  await shot('phone-rack');
  { const a = await at('[data-disk="0:1"]'), b = await at('[data-cell="bag,1,1"]'); await touch('touchStart', a); await touch('touchMove', { x: a.x, y: a.y + 20 }); await touch('touchMove', b); await sleep(300); /* lifting at full speed is a fling, after which Chromium ignores one tap */ await touch('touchEnd'); await sleep(120); }
  ok('phone: drag a drive out', await owners(), ['1 bag', '2 bay3']);
  const slide = async (a, b) => { const p = await at(a), q = await at(b); await touch('touchStart', p); for (const t of [.3, .6, 1]) { await touch('touchMove', { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); await sleep(30); } await sleep(300); await touch('touchEnd'); await sleep(120); };
  await slide('[data-disk="3:2"]', '[data-row="1"]');
  ok('phone: drag a drive to another bay', await owners(), ['1 bag', '2 bay1']);
  await slide('[data-disk="1:2"]', '[data-row="3"]');
  await tap('[data-x="eject:3:2"]');
  ok('phone: Eject', [await owners(), await goods()], [['1 bag', '2 bag'], FULL]);
  await ev(`M.P.x+=120;run(.2)`);
  ok('walking away closes the window', await ev(`return U.isOn('digital')`), false);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
