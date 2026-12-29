// The storage terminal: research, prints, storing and taking by every gesture, search, limits, power, and a phone.
// Run: node tests/terminal.mjs [folder for screenshots]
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
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// one controller (1), rack (2) and terminal (3), joined and powered; two drives. o = the goods on them
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),T=await import('/js/terminal.js'),Y=await import('/js/digital-ui.js');const dev=(id,k,x,y)=>{const o={id,k,x,y,w:16,h:k==='dterm'?12:16,e:0,dust:0};if(k==='drack')o.bays=[null,null,null,null];S.objs.push(o);return o;};
dev(1,'dctrl',376,316);dev(2,'drack',400,316);dev(3,'dterm',436,316);S.nid=20;S.drives={1:{tier:'disk1',items:{ironbar:21,ice:30}},2:{tier:'disk1',items:{wafer:7,ironbar:4}}};S.nextDrive=3;S.objs[1].bays=[1,2,null,null];S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g3']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));M.P.x=444;M.P.y=340;W.relayout();S.power=20;run(.1);`;
const open = net + `Y.openDevice(S.objs[2]);`;
// all goods of one kind: on drives and in the backpack
const sum = `const sum=k=>Object.values(S.drives).reduce((a,d)=>a+(d.items[k]||0),0)+(S.bag[k]||0);`;
const N = `const N=await import('/js/datanet.js'),W=await import('/js/world.js'),state=id=>N.offWhy(W.obj(id)),c=id=>N.netOf(W.obj(id));`;
const mid = id => ev(`${N}const o=W.obj('${id}'),r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(o.x+o.w/2-gm.camX)/gm.VW*r.width,y:r.top+(o.y+4-gm.camY)/gm.VH*r.height}`);
const press = async id => { const p = await mid(id); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(60); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // research and prints
  ok('research: six tech and six advanced packs, after three projects', await ev(`return [D.costOf('digital'),D.TECH.digital[3],D.known('dterm')]`), [{ sci2: 6, sci3: 6 }, ['silo', 'sorting', 'press'], false]);
  await ev(`${base}Object.assign(S.tech,{silo:1,sorting:1,press:1});S.up.lab=S.up.aicomp=1;delete S.off.lab;W.LAB.x=440;W.LAB.y=316;W.relayout();S.power=20;S.bag={sci2:6,sci3:6};gm.tsel='digital';M.P.x=448;M.P.y=338;U.panel('tech')`);
  await sleep(200); await ev(`document.querySelector('.tn[data-t="digital"]').click()`); await sleep(100); await ev(`document.querySelector('#techinfo .go').click()`);
  ok('the packs are paid and the study starts', await ev(`return [S.res?.id,${some('S.bag')}]`), ['digital', {}]);
  await ev(`U.panel(null);for(let i=0;i<60&&!S.tech.digital;i++){S.power=20;M.sim(1);}`);
  ok('then every part can be printed', await ev(`return ['dctrl','dcable','drack','dterm','disk1'].map(k=>D.known(k)&&D.STK[k])`), [1, 4, 1, 1, 1]);
  ok('one kit costs what the design says', await ev(`const o={};for(const id of ['dctrl','dcable','drack','dterm','disk1']){const c=D.RECIPES.find(r=>r[0]===id)[3][0];for(const k in c)o[k]=(o[k]||0)+c[k];}return o`), { ironbar: 10, copperbar: 7, wafer: 13, talloy: 2, glass: 1 });
  await ev(`S.bag={dctrl:1,drack:1,dterm:1,dcable:4};U.panel('build')`);
  ok('Build offers the devices, and the cable once a device stands', await ev(`return ['[data-place="dctrl"]','[data-place="drack"]','[data-place="dterm"]','[data-dwire]'].map(q=>document.querySelector('#build '+q)?.getAttribute('aria-disabled')!=='true')`), [true, true, true, false]);
  await click('#build [data-place="dterm"]');
  ok('the terminal gets a ghost inside', await ev(`return [gm.arrD?.ok,gm.NEW.w,gm.NEW.h]`), [true, 16, 12]);
  await ev(`I.endMove(true);run(10,()=>S.objs.length);`);
  ok('and is built', await ev(`return S.objs.map(o=>o.k)`), ['dterm']);

  // the window
  await ev(net + `U.panel(null)`); await sleep(400); await ev(`gm.panned=true;gm.camX=430-gm.VW/2;gm.camY=330-gm.VH/2`); await sleep(100); await shot('term-world');
  await ev(open); await shot('term-open');
  const rows = () => ev(`U.hud();return [...document.querySelectorAll('#diggrid [data-stock]')].map(b=>b.dataset.stock+' '+b.querySelector('b').textContent)`);
  ok('the list adds up all drives, by name', await rows(), ['ice 30', 'ironbar 25', 'wafer 7']);
  await click('#digq'); await cdp('Input.insertText', { text: 'plate' });
  ok('search', await rows(), ['ironbar 25']);
  ok('typing keeps the field and its caret', await ev(`for(let i=0;i<5;i++)U.hud();const e=document.activeElement;return [e.id,e.selectionStart]`), ['digq', 5]);
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  ok('Enter chooses the first and spends nothing', await ev(`return [gm.digSel,S.bag]`), ['ironbar', {}]);
  const esc = async () => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); return ev(`return [document.querySelector('#digq').value,gm.digSel,U.isOn('digital')]`); };
  ok('Escape goes one step back each time', [await esc(), await esc(), await esc()], [['', 'ironbar', true], ['', null, true], ['', null, false]]);
  await ev(`(await import('/js/digital-ui.js')).openDevice(S.objs[2])`);
  await click('[data-x="dtab:build"]'); ok('groups', await rows(), []); await click('[data-x="dtab:mats"]'); ok('materials', (await rows()).length, 3);

  // taking
  await click('[data-stock="ironbar"]'); await shot('term-chosen');
  await click('[data-x="dtake:1"]'); await click('[data-x="dtake:8"]');
  ok('Take 1 and Take 8, from the last drive first', await ev(`return [S.bag.ironbar,S.drives[1].items.ironbar,S.drives[2].items,gm.sayTx]`), [9, 16, { wafer: 7 }, 'Took 8 × Iron plate']);
  await click('[data-x="dtake:all"]');
  ok('Take all takes what is there, and lets go of it', await ev(`return [S.bag.ironbar,S.drives[1].items,gm.digSel]`), [25, { ice: 30 }, null]);
  await ev(open + `S.bag={iron:24,ironbar:8};`); await click('[data-stock="ironbar"]'); await click('[data-x="dtake:8"]');
  ok('a full backpack takes nothing', await ev(`${sum}return [S.bag.ironbar,sum('ironbar'),gm.sayTx]`), [8, 33, 'Backpack full']);
  await ev(open + `S.bag={iron:24,ironbar:7};`); await click('[data-stock="ironbar"]'); await click('[data-x="dtake:8"]');
  ok('a stack that is not full takes what completes it', await ev(`${sum}return [S.bag.ironbar,sum('ironbar'),gm.sayTx]`), [8, 32, 'Took 1 × Iron plate. Your backpack is full']);
  await ev(open); await shift('[data-stock="ice"]');
  ok('Shift-click takes a stack and chooses nothing', await ev(`return [S.bag,gm.digSel]`), [{ ice: 8 }, null]);
  await drag('[data-stock="ice"]', '[data-cell="bag,1,1"]');
  ok('dragging puts it in that slot', await ev(`return [S.bag.ice,S.inv.some(s=>s.k==='ice'&&s.x===1&&s.y===1&&s.n===8),gm.digSel]`), [16, true, null]);
  await drag('[data-stock="wafer"]', '[data-cell="bag,1,1"]');
  ok('not onto something else', await ev(`return [S.bag.wafer||0,S.drives[2].items.wafer,gm.sayTx]`), [0, 7, 'Choose an empty or matching slot']);
  await drag('[data-stock="wafer"]', '#digtitle');
  ok('dropped anywhere else nothing happens', await ev(`return [S.bag.wafer||0,S.drives[2].items.wafer,gm.digD]`), [0, 7, null]);

  // storing
  await ev(open + `S.bag={ironbar:20,wafer:5};`); await click(inBox('bag', 'Iron plate'));
  await click('[data-x="dstore:1"]');
  ok('Store 1 keeps the rest in hand', await ev(`return [S.bag.ironbar,gm.hand,sumOn()];function sumOn(){return gm.DG.comps[0].n.ironbar}`), [19, { k: 'ironbar', n: 7, b: 'bag', at: [0, 0] }, 26]);
  await shot('term-hand');
  await click('[data-x="dstore:hand"]');
  ok('then what is in hand', await ev(`return [S.bag.ironbar,gm.hand]`), [12, null]);
  await click(inBox('bag', 'Iron plate')); await click('[data-x="dstore:all"]');
  ok('Store all takes every stack of that kind', await ev(`${sum}return [S.bag.ironbar,S.bag.wafer,sum('ironbar'),gm.hand]`), [0, 5, 45, null]);
  await drag(inBox('bag', 'Silicon wafer'), '#diggrid');
  ok('dragging a stack onto the list stores it', await ev(`${sum}return [S.bag.wafer,sum('wafer'),gm.hand]`), [0, 12, null]);
  await ev(`S.bag={copper:16}`); await shift(inBox('bag', 'Copper ore'));
  ok('Shift-click stores one stack', await ev(`return [S.bag.copper,gm.DG.comps[0].n.copper]`), [8, 8]);
  await right(inBox('bag', 'Copper ore')); await click('#diggrid');
  ok('half a stack in hand, and a click on the list', await ev(`return [S.bag.copper,gm.DG.comps[0].n.copper,gm.hand]`), [4, 12, null]);

  // what does not go in
  await ev(open + `S.bag={solar:1,'disk@9':1,chest:1};S.drives[9]={tier:'disk1',items:{}};`);
  for (const [name, why] of [['1K drive #9', 'A drive with a number goes in a rack, not in the storage']]) { await shift(inBox('bag', name)); ok(`refused: ${name}`, await ev(`return gm.sayTx`), why); }
  await ev(`U.hud()`); await click(inBox('bag', '1K drive #9'));
  ok('the buttons say so too', await ev(`return [...document.querySelectorAll('#digact button')].every(b=>b.disabled)`));
  ok('everything but a drive with a number may be stored', await ev(`return [D.ALL.every(k=>D.STOCK.includes(k)&&D.canStore(k)),new Set(D.STOCK).size===D.ALL.length,D.canStore('disk@1'),D.canStore('nonsense')]`), [true, true, false, false]);
  await ev(open + `S.bag={solar:1,chest:1,ipick:1};S.inv=[];U.hud()`); for (const n of ['Solar panel', 'Small chest', 'Iron pick']) await shift(inBox('bag', n));
  ok('machines and gear go in', await ev(`const n=gm.DG.comps[0].n;return [n.solar,n.chest,n.ipick,${some('S.bag')}]`), [1, 1, 1, {}]);
  await drag('[data-stock="solar"]', '[data-cell="bag,1,1"]');
  ok('a wide one comes out where it fits', await ev(`return [S.inv.map(s=>[s.k,s.x,s.y]),S.bag.solar,gm.DG.comps[0].n.solar||0]`), [[['solar', 0, 1]], 1, 0]);
  ok('there is still only one of a kind', await ev(`return [D.made('ipick'),D.lvl('ipick')]`), [1, 1]);

  // the last free places
  const nearly = n => net + `S.drives={1:{tier:'disk1',items:{ice:${n}}}};S.objs[1].bays=[1,null,null,null];S.bag={ironbar:3};N.relinkData();run(.1);Y.openDevice(S.objs[2]);T.sendToStore(0,0);return [S.drives[1].items,S.bag.ironbar,N.netOf(S.objs[2]).used]`;
  ok('1,020 of 1,024: three fit', await ev(nearly(1020)), [{ ice: 1020, ironbar: 3 }, 0, 1023]);
  ok('1,023: one fits, two stay', await ev(nearly(1023)), [{ ice: 1023, ironbar: 1 }, 2, 1024]);
  ok('1,024: nothing fits', await ev(nearly(1024)), [{ ice: 1024 }, 3, 1024]);
  ok('too full after a repair: it only gives', await ev(nearly(1030) .replace('return [', `T.takeOut('ice',8);return [`)), [{ ice: 1022 }, 3, 1022]);

  // two orders for the last one, a drive that is pulled out, another terminal
  ok('only one of two gets the last item', await ev(open + `S.drives[2].items.pellet=1;N.relinkData();return [T.takeOut('pellet',1),T.takeOut('pellet',1),S.bag.pellet]`), [1, 0, 1]);
  ok('a pulled drive takes its goods along', await ev(open + `gm.digSel='wafer';G.ejectDrive(S.objs[1],1,2);U.hud();const a=T.takeOut('wafer',1);run(.1);return [a,gm.digSel,S.bag['disk@2'],N.netOf(S.objs[2]).n]`), [0, null, 1, { ironbar: 21, ice: 30 }]);
  ok('a full stop is not a way around: hands full, no take', await ev(open + `S.bag={ice:8};U.clickCell('bag',0,0,false);return [T.takeOut('wafer',1),gm.sayTx]`), [0, 'Put down the held item first']);

  // power, distance
  await ev(open + `S.bag={ice:8};S.power=0;run(.1);`); await shot('term-dark');
  ok('no power: nothing to see and nothing to take', await ev(`const T=await import('/js/terminal.js');T.sendToStore(0,0);return [document.querySelector('#diggrid').textContent,T.takeOut('ice',1),S.bag.ice]`), ['No power, items are safe', 0, 8]);
  ok('and back again', await ev(`S.power=20;run(.2);U.hud();return document.querySelectorAll('#diggrid [data-stock]').length`), 3);
  ok('too far away', await ev(`M.P.x=600;const T=await import('/js/terminal.js');return [T.takeOut('ice',1),U.isOn('digital')]`), [0, false]);

  // the rest of the base does not read it
  ok('printer and research look at their own materials only', await ev(net + `gm.st='base';S.mat={};return [D.canPay({ironbar:1}),D.have('ironbar')]`), [false, 0]);
  ok('a farm that is copied keeps everything', await ev(net + `const m=V.merge(JSON.parse(JSON.stringify(S)));return [m.drives,m.dataLinks,m.fixes.length]`), [{ 1: { tier: 'disk1', items: { ironbar: 21, ice: 30 } }, 2: { tier: 'disk1', items: { wafer: 7, ironbar: 4 } } }, [['g1', 'g2'], ['g2', 'g3']], 0]);

  // found in review
  await ev(open + `S.bag={iron:8};U.hud()`); await click('[data-stock="ice"]'); await click('[data-cell="bag,1,1"]');
  ok('stock chosen, then an empty slot clicked: a stack goes there', await ev(`return [S.bag.ice,S.inv.some(s=>s.k==='ice'&&s.x===1&&s.y===1),gm.digSel,gm.hand]`), [8, true, 'ice', null]);
  await click(inBox('bag', 'Iron ore'));
  ok('a slot with something in it: that is picked up instead', await ev(`const r=[S.bag.ice,gm.digSel,gm.hand?.k];U.putBack(null);U.hud();return r`), [8, null, 'iron']);
  { const a = await at('[data-stock="ironbar"]'), b = await at('[data-cell="bag,1,0"]'); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await mouse('mouseReleased', b); await sleep(60); }
  ok('Escape during a drag: nothing is taken and the window stays', await ev(`return [S.bag.ironbar||0,gm.digD,U.isOn('digital')]`), [0, null, true]);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(`gm.touchy=true;${net}for(const k of ['copper','iron','silicon','glass','sand','quartz','belt','cable'])if(D.canStore(k))S.drives[1].items[k]=40;N.relinkData();S.bag={iron:8};Y.openDevice(S.objs[2]);`); await sleep(150); await shot('term-phone');
  ok('phone: buttons are big enough and inside the screen', await ev(`return [...document.querySelectorAll('#digact button,#digtabs button,#diggrid button,#digq')].filter(b=>{const r=b.getBoundingClientRect();return r.height<43.5||r.left<0||r.right>390}).length`), 0);
  await tap('[data-stock="ice"]'); await tap('[data-x="dtake:8"]');
  ok('phone: tap and Take 8', await ev(`return S.bag`), { iron: 8, ice: 8 });
  const p = await at('[data-stock="copper"]'), q = await at('[data-cell="bag,1,1"]');
  await touch('touchStart', p); for (let i = 1; i < 6; i++) await touch('touchMove', { x: p.x, y: p.y - i * 12 }); await touch('touchEnd'); await sleep(100);
  ok('phone: a finger up or down scrolls and takes nothing', await ev(`return [S.bag,gm.digD]`), [{ iron: 8, ice: 8 }, null]);
  await ev(`document.querySelector('#diggrid').scrollTop=0`); await at('[data-cell="bag,1,1"]'); const p2 = await at('[data-stock="copper"]'), q2 = await ev(`const r=document.querySelector('[data-cell="bag,1,1"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}`);
  await sleep(1000); await touch('touchStart', p2); await sleep(420); await touch('touchMove', { x: (p2.x + q2.x) / 2, y: (p2.y + q2.y) / 2 }); await touch('touchMove', q2); await touch('touchEnd'); await sleep(100);
  ok('phone: hold and drag to a slot', await ev(`return [S.bag.copper,S.inv.some(s=>s.k==='copper'&&s.x===1&&s.y===1)]`), [8, true]);
  await tap(inBox('bag', 'Iron ore')); await shot('term-phone-hand'); await tap('[data-x="dstore:hand"]');
  ok('phone: tap a stack and Store', await ev(`return [S.bag.iron,gm.hand]`), [0, null]);

  // every tab on narrow and wide screens, with the backpack at its biggest: nothing sticks out sideways
  const wide = [];
  await ev(`S.up.pack=3;S.tech.asks=S.tech.stock=1;U.hud()`);
  for (const [width, height, phone] of [[320, 568, 1], [360, 640, 1], [390, 844, 1], [568, 320, 1], [844, 390, 1], [700, 600], [1440, 900]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!phone }); await sleep(150);
    for (const t of ['all', 'mats', 'make', 'keep']) {
      const bad = await ev(`document.querySelector('[data-x="dtab:${t}"]').click();U.hud();const p=document.querySelector('#digital'),r=p.getBoundingClientRect(),end=r.left+p.clientLeft+p.clientWidth;return [r.left<0||r.right>innerWidth,p.scrollWidth>p.clientWidth,document.documentElement.scrollWidth>innerWidth,[...p.querySelectorAll('button,input,.inv,#diggrid')].filter(e=>e.offsetParent&&(e.getBoundingClientRect().right>end+.5||e.getBoundingClientRect().left<r.left)).map(e=>e.textContent||e.id)]`);
      if (bad[0] || bad[1] || bad[2] || bad[3].length) wide.push([width, height, t, bad]);
    }
    if (width < 400) { await ev(`document.querySelector('[data-x="dtab:all"]').click()`); await shot('term-' + width); }
  }
  ok('the window never scrolls sideways', wide, []);
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
