// Splitter, merger and sorter checks in headless Chromium: fair turns, full ways, rules, power, saving, the window and placing by hand.
// node tests/routes.mjs [screenshot folder]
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

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base with the shelter far away; rooms span tiles 45..65 (x) and 38..44 (y), floor 46..64 by 39..43
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // chests to end in: b1 above, b2 ahead, b3 below a piece at tile 52,41. Items enter from the left
  const ends = (n = 'split', o = '') => `const b1=obj(11,'chest',408,312,{items:{}}),b2=obj(12,'chest',456,326,{items:{}}),b3=obj(13,'chest',408,344,{items:{}});S.objs.splice(S.objs.indexOf(b1),1);S.objs.splice(S.objs.indexOf(b3),1);
    b1.x=456;b1.y=312;b3.x=456;b3.y=340;S.objs.push(b1,b3);W.relayout();
    belt(['49,41','50,41','51,41'],0);hat('52,41','${n}',0);${o}belt(['52,40'],3);belt(['52,39'],0);belt(['53,39','54,39','55,39'],0);hat('56,39','hin',0);belt(['53,41','54,41','55,41'],0);hat('56,41','hin',0);belt(['52,42'],1);belt(['52,43'],0);belt(['53,43','54,43','55,43'],0);hat('56,43','hin',0);
    const feed=(n,f=()=>'iron')=>{let k=0;for(let t=0;t<n*20&&k<n;t++){if(!S.bits['49,41']){S.bits['49,41']={k:f(k),p:0};k++;}sim(.1);}sim(12);return k;},sum=()=>[b1,b2,b3].map(b=>Object.values(b.items).reduce((a,v)=>a+v,0)),lie=()=>Object.keys(S.bits).length;`;
  const rules = (a, b, c) => `S.hat['52,41'].r=${JSON.stringify([a, b, c])};`;
  const it = (...l) => ({ m: 'items', l });

  // splitter
  ok('three ways: equal shares', await base(ends() + `feed(21);return [sum(),lie()]`), [[7, 7, 7], 0]);
  ok('two ways: 20 items become 10 and 10', await base(ends() + `delete S.belts['53,41'];feed(20);return [sum(),lie()]`), [[10, 0, 10], 0]);
  ok('a full way is skipped, nothing waits', await base(ends() + `b1.items={copper:512};feed(12);return [sum()[1]+sum()[2]+lie(),sum()[1]>=4,sum()[2]>=4]`), [12, true, true]);
  ok('all ways full: the line waits and nothing is lost', await base(ends() + `for(const b of [b1,b2,b3])b.items={copper:512};let k=0;for(let i=0;i<60;i++){if(!S.bits['49,41']){S.bits['49,41']={k:'iron',p:0};k++;}sim(1);}return [lie()===k,k>10,B.pieceState('52,41')]`), [true, true, 'Every way out is full']);
  ok('no belt away: it says so', await base(`belt(['51,41'],0);hat('52,41','split',0);S.bits['51,41']={k:'iron',p:0};sim(2);return B.pieceState('52,41')`), 'No belt leads away');
  ok('it only takes items from behind', await base(`hat('52,41','split',0);belt(['52,40'],1);S.bits['52,40']={k:'iron',p:0};sim(2);return Object.keys(S.bits)`), ['52,40']);
  ok('turns stay fair after a reload', await base(ends() + `feed(4);const c=S.hat['52,41'].c,m=V.merge(JSON.parse(JSON.stringify(S)));return m.hat['52,41'].c===c&&JSON.stringify(sum())`), '[1,2,1]');
  ok('any time step: the same shares, nothing lost', await base(ends() + `const bad=[];for(const dt of [.016,.1,.37,1]){for(const b of [b1,b2,b3])b.items={};S.bits={};let k=0;for(let i=0;i<90/dt;i++){if(!S.bits['49,41']&&k<21){S.bits['49,41']={k:'iron',p:0};k++;}S.power=20;M.sim(dt);if(sum().reduce((a,v)=>a+v,0)+lie()!==k)bad.push(dt);}if(Math.max(...sum())-Math.min(...sum())>1)bad.push([dt,sum()]);}return bad`), []);

  // merger
  const merge = `const b=obj(12,'chest',456,326,{items:{}});W.relayout();belt(['50,41','51,41'],0);hat('52,41','merge',0);belt(['52,40','52,39'],1);belt(['52,42','52,43'],3);belt(['53,41','54,41','55,41'],0);hat('56,41','hin',0);const src=[['50,41','iron'],['52,39','copper'],['52,43','quartz']],fill=(t,l=src)=>{for(let i=0;i<t*10;i++){for(const [k,q] of l)if(!S.bits[k])S.bits[k]={k:q,p:0};sim(.1);}};`;
  ok('three full belts get equal turns', await base(merge + `fill(40);const v=['iron','copper','quartz'].map(k=>b.items[k]||0);return [Math.max(...v)-Math.min(...v)<=1,v[0]>25]`), [true, true]);
  ok('two full belts and one empty: half each', await base(merge + `fill(40,src.slice(1));return [Math.abs(b.items.copper-b.items.quartz)<=1,b.items.copper>40]`), [true, true]);
  ok('one belt alone gets all the room', await base(merge + `fill(20,src.slice(2));return b.items.quartz>35`));
  ok('a full end stops all, nothing lost', await base(merge + `b.items={glass:512};fill(20);const n=Object.keys(S.bits).length;fill(10);return [n,Object.keys(S.bits).length,b.items]`), [11, 11, { glass: 512 }]);
  ok('splitter into merger: everything arrives', await base(`const b=obj(12,'chest',456,326,{items:{}});W.relayout();belt(['47,41','48,41'],0);hat('49,41','split',0);belt(['50,41','51,41'],0);belt(['49,40'],3);belt(['49,39','50,39','51,39'],0);belt(['52,39','52,40'],1);hat('52,41','merge',0);belt(['53,41','54,41','55,41'],0);hat('56,41','hin',0);let k=0;for(let i=0;i<600;i++){if(!S.bits['47,41']&&k<30){S.bits['47,41']={k:'iron',p:0};k++;}sim(.1);}return [b.items,Object.keys(S.bits).length]`), [{ iron: 30 }, 0]);
  ok('a splitter right beside a merger does not starve the others', await base(merge + `delete S.belts['51,41'];hat('51,41','split',0);belt(['51,40'],3);belt(['51,39','51,38'],3);fill(40);return [b.items.copper>25,b.items.quartz>25,(b.items.iron||0)>5]`), [true, true, true]);
  ok('a loop through a merger runs on', await base(`hat('50,41','merge',0);belt(['51,41'],1);belt(['51,42'],2);belt(['50,42'],3);for(const k of ['50,41','51,41','51,42'])S.bits[k]={k:'iron',p:0};sim(20);return Object.keys(S.bits).length`), 3);

  // sorter
  const mix = `k=>['iron','copper','quartz'][k%3]`;
  ok('a new sorter lets everything through', await base(ends('sort') + `feed(6,${mix});return sum()`), [0, 6, 0]);
  ok('iron left, copper ahead, the rest right', await base(ends('sort') + rules(it('iron'), it('copper'), { m: 'rest' }) + `feed(18,k=>['iron','copper','quartz','ice','glass','iron'][k%6]);return [b1.items,b2.items,b3.items,lie()]`), [{ iron: 6 }, { copper: 3 }, { quartz: 3, ice: 3, glass: 3 }, 0]);
  ok('several items on one side, two sides share an item', await base(ends('sort') + rules(it('iron', 'copper'), it('iron'), { m: 'off' }) + `feed(12,k=>k%2?'iron':'copper');return [b1.items,b2.items,sum()[2]]`), [{ copper: 6, iron: 3 }, { iron: 3 }, 0]);
  ok('the rest is not the same as full: iron never goes there', await base(ends('sort') + rules(it('iron'), { m: 'rest' }, { m: 'off' }) + `b1.items={glass:512};feed(8);return [sum()[1],S.bits['52,41'].k,B.pieceState('52,41')]`), [0, 'iron', 'Every way out is full']);
  ok('overflow only takes what does not fit', await base(ends('sort') + rules(it('ice'), { m: 'off' }, { m: 'over' }) + `b1.items={glass:448};feed(80,()=>'ice');return [b1.items.ice,b3.items.ice+Object.keys(S.bits).length>=16,b2.items]`), [64, true, {}]);
  ok('while the first way moves, nothing spills over', await base(ends('sort') + rules(it('ice'), { m: 'off' }, { m: 'over' }) + `feed(40,()=>'ice');return sum()`), [40, 0, 0]);
  ok('an item without a way waits and says why', await base(ends('sort') + rules(it('iron'), { m: 'off' }, { m: 'over' }) + `feed(3,()=>'glass');return [sum(),lie(),B.pieceState('52,41')]`), [[0, 0, 0], 3, 'No way out for glass']);
  ok('no power: items wait, then go on', await base(ends('sort') + `S.bits['52,41']={k:'iron',p:0};for(let i=0;i<100;i++){S.power=0;S.t=D.DAY+140;gm.cut=true;M.sim(.05);}const a=[lie(),B.pieceState('52,41')];S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();sim(12);return [...a,lie(),sum()[1]]`), [1, 'No power', 0, 1]);
  ok('it uses 0.2 kW', await base(ends('sort') + `sim(.05);const a=gm.wants.sort*60;S.hat={};S.belts={};sim(.05);return [Math.round(a*100)/100,gm.wants.sort||0]`), [.2, 0]);
  ok('rules are saved', await base(ends('sort') + rules(it('iron', 'ice'), { m: 'over' }, { m: 'any' }) + `return V.merge(JSON.parse(JSON.stringify(S))).hat['52,41'].r`), [it('iron', 'ice'), { m: 'over' }, { m: 'any' }]);
  ok('away: the same work, nothing lost', await base(ends('sort') + rules(it('iron'), it('copper'), { m: 'rest' }) + `const a=obj(1,'chest',368,326,{items:{iron:30,copper:30,quartz:30}});S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();hat('48,41','hout',0);S.power=20;M.catchUp(600);return [a.items,b1.items,b2.items,b3.items]`), [{}, { iron: 30 }, { copper: 30 }, { quartz: 30 }]);
  ok('picking one up gives it back with its item', await base(ends('sort') + `S.bits['52,41']={k:'ice',p:1};I.liftBelt('52,41');return [S.bag,S.hat['52,41']===undefined]`), [{ sort: 1, ice: 1 }, true]);
  ok('research and printing', await base(`S.tech={};const a=['split','merge','sort'].map(D.known);S.tech={routes:1};const b=['split','merge','sort'].map(D.known);S.tech={sorting:1};return [a,b,['sort','fout','pmerge'].map(D.known),D.openTech('sorting')]`), [[false, false, false], [true, true, false], [true, true, true], false]);

  // filter hatch: chest a on the left, chest b on the right
  const filt = (r, more = '') => `const a=obj(11,'chest',408,326,{items:{iron:3,copper:3,ice:3}}),b=obj(12,'chest',456,326,{items:{}});W.relayout();hat('53,41','fout',0);belt(['54,41','55,41'],0);hat('56,41','hin',0);${r ? `S.hat['53,41'].r=[${JSON.stringify(r)}];` : ''}${more}`;
  ok('a new filter hatch takes nothing and says so', await base(filt() + `sim(12);return [b.items,B.pieceState('53,41')]`), [{}, 'Nothing chosen yet']);
  ok('it takes only what is chosen', await base(filt(it('copper', 'ice')) + `sim(40);return [a.items,b.items,B.pieceState('53,41')]`), [{ iron: 3 }, { copper: 3, ice: 3 }, 'Waiting for ' + await ev(`return D.ITEMN.chest`)]);
  ok('or all but what is chosen', await base(filt({ m: 'not', l: ['copper'] }) + `sim(40);return [a.items,b.items]`), [{ copper: 3 }, { iron: 3, ice: 3 }]);
  ok('or anything', await base(filt({ m: 'any' }) + `sim(40);return [a.items,Object.keys(b.items).length]`), [{}, 3]);
  ok('it keeps the pace of a plain hatch', await base(filt({ m: 'any' }) + `a.items={iron:200};sim(62);return Math.abs(b.items.iron-30)<=1`));
  ok('no power: it takes nothing, then goes on', await base(filt({ m: 'any' }) + `for(let i=0;i<100;i++){S.power=0;S.t=D.DAY+140;gm.cut=true;M.sim(.05);}const c=[lie0(),B.pieceState('53,41')];S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();sim(40);return [...c,a.items]`.replace('lie0()', 'Object.keys(S.bits).length')), [0, 'No power', {}]);
  ok('nothing goes into it from a belt', await base(filt({ m: 'any' }) + `a.items={};belt(['53,40'],1);S.bits['53,40']={k:'iron',p:0};sim(3);return Object.keys(S.bits)`), ['53,40']);
  ok('no power: a filter hatch keeps the item it holds', await base(filt({ m: 'any' }) + `S.bits['53,41']={k:'iron',p:.2};for(let i=0;i<100;i++){S.power=0;S.t=D.DAY+140;gm.cut=true;M.sim(.05);}return [Object.keys(S.bits),B.pieceState('53,41')]`), [['53,41'], 'No power']);

  // priority merger
  const prio = p => merge + `S.hat['52,41'].t='pmerge';S.hat['52,41'].p=${p};`;
  ok('a full first belt gets everything', await base(prio(1) + `fill(40);return [b.items.iron>90,(b.items.copper||0)+(b.items.quartz||0)<=3]`), [true, true]);
  ok('left and right are the right way round', await base(prio(0) + `fill(20);const l=b.items.copper;b.items={};S.bits={};S.hat['52,41'].p=2;fill(20);return [l>35,b.items.quartz>35]`), [true, true]);
  ok('the others fill the gaps, fairly', await base(prio(1) + `for(let i=0;i<60;i++){if(!S.bits['50,41'])S.bits['50,41']={k:'iron',p:0};fill(1,src.slice(1));}const i=b.items;return [i.iron>=50,i.copper>=25,Math.abs(i.copper-i.quartz)<=1]`), [true, true, true]);
  ok('items that only might come by do not hold the others up', await base(`const b=obj(12,'chest',456,326,{items:{}});W.relayout();hat('52,41','pmerge',0);S.hat['52,41'].p=0;hat('52,40','sort',0);S.hat['52,40'].r=[{m:'off'},{m:'any'},{m:'over'}];belt(['50,40','51,40'],0);belt(Array.from({length:12},(_,i)=>(53+i)+',40'),0);belt(['50,41','51,41'],0);belt(['53,41','54,41','55,41'],0);hat('56,41','hin',0);for(let i=0;i<60/.016;i++){for(const [k,q] of [['50,40','iron'],['50,41','copper']])if(!S.bits[k])S.bits[k]={k:q,p:0};delete S.bits['64,40'];S.power=20;M.sim(.016);}return [b.items.copper>=165||b.items.copper,b.items.iron||0]`), [true, 0]);
  ok('no power: it holds its item', await base(prio(1) + `S.bits['52,41']={k:'iron',p:0};for(let i=0;i<100;i++){S.power=0;S.t=D.DAY+140;gm.cut=true;M.sim(.05);}return [Object.keys(S.bits),B.pieceState('52,41')]`), [['52,41'], 'No power']);
  ok('all three smart pieces use power', await base(prio(1) + `hat('60,41','fout',0);hat('61,40','sort',0);sim(.05);return Math.round(gm.wants.sort*600)/10`), .6);
  ok('their settings are saved', await base(prio(2) + `S.hat['56,41'].r=[{m:'not',l:['ice']}];const h=V.merge(JSON.parse(JSON.stringify(S))).hat;return [h['52,41'].p,h['56,41'].r]`), [2, [{ m: 'not', l: ['ice'] }]]);

  // by hand
  const px = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const view = `gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2;`;
  await base(ends('sort') + `S.t=60;S.bag={split:1};delete S.hat['52,41'];S.belts['52,41']=1;belt(['50,41'],0);S.power=20;gm.lampsOff=false;${view}U.panel('build')`);
  { const a = await at('[data-place="split"]'), b = await px(420, 332); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(80); }
  ok('dropped on a belt it takes over its direction', await ev(`return [gm.NEW.x/8+','+gm.NEW.y/8,gm.NEW.dir,gm.arrD.ok]`), ['52,41', 1, true]);
  await click('[data-mv="turn"]'); ok('it turns to every side', await ev(`return gm.NEW.dir`), 2);
  await click('[data-mv="1"]'); ok('and is built', await ev(`run(20,()=>S.hat['52,41']);return [S.hat['52,41']?.t,S.belts['52,41'],S.bag.belt]`), ['split', 2, 1]);

  await base(ends('sort') + `S.power=20;${view}for(const [k,q] of [['50,41','iron'],['54,39','iron'],['54,41','copper'],['54,43','quartz']])S.bits[k]={k:q,p:.5};hat('48,39','split',0);belt(['47,39','49,39','50,39'],0);belt(['48,40'],1);hat('48,43','merge',0);belt(['47,43','49,43'],0);belt(['48,42'],1);U.hud()`);
  await sleep(120); await shot('routes-world');
  { const p = await px(420, 332); await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  ok('a click walks there and opens its window', await ev(`run(15,()=>U.isOn('sorter'));return U.isOn('sorter')`));
  ok('the arrows match the way it lies', await ev(`return [...document.querySelectorAll('#sorttabs b')].map(b=>b.textContent)`), ['↑ Left', '→ Ahead', '↓ Right']);
  await click('#sortq'); await cdp('Input.insertText', { text: 'iron o' }); await sleep(60);
  ok('search finds items you do not have', await ev(`return [...document.querySelectorAll('#sortgrid .devit')].map(b=>b.title)[0]`), 'Iron ore');
  await click('[data-x="sitem:iron"]'); await click('[data-x="stab:2"]'); await click('[data-x="smode:rest"]'); await click('[data-x="stab:1"]'); await click('[data-x="smode:over"]'); await click('[data-x="stab:0"]');
  ok('clicks set the rules', await ev(`return [S.hat['52,41'].r,document.querySelector('#sortq').value]`), [[it('iron'), { m: 'over' }, { m: 'rest' }], 'iron o']);
  await ev(`document.querySelector('#sortq').value='';U.hud()`); await sleep(80); await shot('sorter-window');
  await click('[data-x="sitem:iron"]'); ok('a second click takes an item off', await ev(`return S.hat['52,41'].r[0].l`), []);
  await ev(`M.P.x=600;run(.2)`); ok('walking away closes it', await ev(`return U.isOn('sorter')`), false);
  await ev(`${view}U.openMenu('belt:52,41')`); await sleep(60); await shot('sorter-menu');
  ok('its menu shows the rules', await ev(`return document.querySelector('#ctx').textContent.replace(/\\s+/g,' ')`).then(t => /Sorter/.test(t) && /The rest/.test(t) && /Set up/.test(t)));
  await ev(`U.hideCtx()`);

  // the same window for a filter hatch and a priority merger
  await base(filt() + `S.power=20;${view}const S2=await import('/js/sorter.js');M.P.x=430;M.P.y=350;S2.openSorter('53,41')`);
  await click('[data-x="smode:not"]'); await click('[data-x="sitem:ice"]'); await sleep(80); await shot('filter-window');
  ok('filter window: clicks set the list', await ev(`return [document.querySelector('#sorttitle').textContent,S.hat['53,41'].r[0],document.querySelector('#sorttabs').offsetHeight]`), ['Filter hatch', { m: 'not', l: ['ice'] }, 0]);
  await base(prio(1) + `S.power=20;${view}const S2=await import('/js/sorter.js');M.P.x=430;M.P.y=350;S2.openSorter('52,41')`);
  await click('[data-x="stab:0"]'); await sleep(80); await shot('priority-window');
  ok('priority window: a click chooses the side', await ev(`return [document.querySelector('#sorttitle').textContent,S.hat['52,41'].p,[...document.querySelectorAll('#sorttabs b')].map(b=>b.textContent),document.querySelector('#sortgrid').offsetHeight]`), ['Priority merger', 0, ['↓ Left', '→ Behind', '↑ Right'], 0]);
  await ev(`U.panel(null)`);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(ends('sort') + `S.power=20;${view}U.hud()`);
  { const p = await px(420, 332); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  await ev(`run(15,()=>U.isOn('sorter'))`); await sleep(100);
  await tap('[data-x="sitem:belt"]'); ok('phone: tap to choose an item', await ev(`return S.hat['52,41'].r[0].l`), ['belt']); await shot('phone-sorter');
  ok('phone: the window fits', await ev(`const r=document.querySelector('#sorter').getBoundingClientRect(),g=document.querySelector('#sorter');return [r.left>=0,r.right<=innerWidth,g.scrollWidth<=g.clientWidth+1]`), [true, true, true]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
