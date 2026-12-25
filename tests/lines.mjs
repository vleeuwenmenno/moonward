// Faster belts and underground belts in headless Chromium: speeds, hatch pace, upgrading, pairs, walls, saving and laying by hand.
// node tests/lines.mjs [screenshot folder]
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
const browser = spawn('chromium', ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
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
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // chest a, a hatch, belts of one tier, a hatch, chest b
  const line = (t, n = 400) => `const a=obj(11,'chest',368,326,{items:{iron:${n}}}),b=obj(12,'chest',456,326,{items:{}});W.relayout();const L=['49,41','50,41','51,41','52,41','53,41','54,41','55,41'];hat('48,41','hout',0);belt(L,0);hat('56,41','hin',0);for(const k of L)if(${t})S.tier[k]=${t};const got=()=>b.items.iron||0,lie=()=>Object.keys(S.bits).length;`;
  const px = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const view = `gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2;`;
  const stroke = async (x1, y1, x2, y2) => { const a = await px(x1, y1), b = await px(x2, y2); await mouse('mousePressed', a); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }); await mouse('mouseReleased', b); await sleep(60); };

  // faster belts
  for (const [t, rate] of [[0, 30], [1, 60], [2, 120], [3, 240]]) {
    ok(`tier ${t + 1}: a hatch gives ${rate} a minute`, await base(line(t) + `sim(10);const n=got();sim(60);const r=got()-n;return Math.abs(r-${rate})<=2||r`));
    ok(`tier ${t + 1}: the same while away, nothing lost`, await base(line(t) + `S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();M.catchUp(10);const n=got();M.catchUp(60);const r=got()-n;return [Math.abs(r-${rate})<=2||r,(a.items.iron||0)+got()+lie()]`), [true, 400]);
  }
  ok('speeds are 3, 4, 5 and 6 tiles a second, at any step', await base(`const out=[];for(const dt of [.016,.05,1])for(let t=0;t<4;t++){S.belts={};S.bits={};S.tier={};const l=Array.from({length:99},(_,i)=>(-120+i)+',-100');belt(l,0);if(t)for(const k of l)S.tier[k]=t;S.bits[l[0]]={k:'iron',p:0};for(let s=0;s<10-1e-6;s+=dt){S.power=20;M.sim(dt);}const v=(+Object.keys(S.bits)[0].split(',')[0]+120)/10;if(Math.abs(v-B.SPEED[t])>.25)out.push([dt,t,v]);}return out`), []);
  ok('the belt after a hatch sets its pace, through a splitter too', await base(line(3) + `hat('49,41','split',0);delete S.tier['49,41'];const x=B.feeds('48,41');delete S.tier['50,41'];return [x,B.feeds('48,41')]`), [3, 0]);
  ok('a slow piece of belt limits the line, nothing is lost', await base(line(3) + `delete S.tier['52,41'];sim(70);return [got()<=215,got()+lie()+a.items.iron]`), [true, 400]);
  ok('a full line stands still and starts again', await base(line(3) + `b.items={copper:512};sim(20);const n=lie();b.items={};sim(20);return [n,got()>50,got()+lie()+a.items.iron]`), [9, true, 400]);
  ok('a splitter still shares fairly on fast belts', await base(line(3, 60) + `hat('52,41','split',0);delete S.tier['52,41'];belt(['52,40','52,39'],3);S.tier['52,40']=S.tier['52,39']=3;let up=0;for(let i=0;i<60*20;i++){S.power=20;M.sim(.05);if(S.bits['52,39']?.p>=1){delete S.bits['52,39'];up++;}}return [up,got()]`), [30, 30]);

  // upgrading
  ok('upgrading keeps direction and item, and gives the old belt back', await base(line(0) + `S.bag={belt2:3};S.bits['50,41']={k:'iron',p:.5};gm.lay={k:'belt2',dir:3};I.putBelt('50,41');I.putBelt('51,41');return [S.bag,S.belts['50,41'],S.bits['50,41'],S.tier]`), [{ belt2: 1, belt: 2 }, 0, { k: 'iron', p: .5 }, { '50,41': 1, '51,41': 1 }]);
  ok('a lower or equal belt changes nothing', await base(line(2) + `S.bag={belt:3,belt3:3};gm.lay={k:'belt',dir:3};I.putBelt('50,41');gm.lay.k='belt3';I.putBelt('50,41');return [S.bag,S.tier['50,41'],S.belts['50,41']]`), [{ belt: 3, belt3: 3 }, 2, 0]);
  ok('a belt does not replace a hatch or splitter', await base(line(0) + `S.bag={belt4:3};gm.lay={k:'belt4',dir:3};I.putBelt('48,41');return [S.bag,S.hat['48,41'].t]`), [{ belt4: 3 }, 'hout']);
  ok('no room for the old belt: nothing changes', await base(line(0) + `let n=0;for(const k of Object.keys(D.ITEMN)){if(D.fitN('belt')<1)break;if(!k.startsWith('belt')&&!['pack','pack2'].includes(k)&&D.fitN(k)>0)S.bag[k]=D.fitN(k);}S.bag.belt2=2;const f=D.fitN('belt');gm.lay={k:'belt2',dir:0};I.putBelt('50,41');return [f,S.bag.belt2,S.bag.belt||0,S.tier]`), [0, 2, 0, {}]);
  ok('picking up gives the right belt', await base(line(3) + `I.liftBelt('50,41');return [S.bag,S.tier['50,41']===undefined,S.belts['50,41']===undefined]`), [{ belt4: 1 }, true, true]);
  ok('tiers are saved, and an older save has none', await base(line(1) + `const j=JSON.parse(JSON.stringify(S)),x=V.merge(j).tier['50,41'];delete j.tier;return [x,V.merge(j).tier]`), [1, {}]);
  ok('research opens them one by one', await base(`const l=['belt2','belt3','belt4'],o=[];for(const t of [{},{belt2:1},{belt2:1,belt3:1},{belt2:1,belt3:1,belt4:1}]){S.tech=t;o.push(l.filter(D.known).length);}return o`), [0, 1, 2, 3]);

  // upgrading by hand
  await base(line(0, 0) + `S.bag={belt2:5};S.power=20;${view}U.panel('build')`); await click('[data-belt="belt2"]'); await ev(view);
  await stroke(396, 332, 428, 332); await click('[data-lay="done"]');
  ok('dragging over a line upgrades it, all still pointing the same way', await ev(`return [Object.keys(S.tier).sort(),['49,41','50,41','51,41','52,41','53,41'].map(k=>S.belts[k]),S.bag.belt,S.bag.belt2||0]`), [['49,41', '50,41', '51,41', '52,41', '53,41'], [0, 0, 0, 0, 0], 5, 0]);
  await base(line(0, 0) + `S.belts={};S.hat={};S.bag={belt3:4,belt4:4,belt2:4,belt:4};S.power=20;for(let t=0;t<4;t++){belt([49,50,51,52,53].map(x=>x+','+(39+t)),0);if(t)for(let x=49;x<54;x++)S.tier[x+','+(39+t)]=t;S.bits['51,'+(39+t)]={k:'iron',p:.5};}${view}U.panel('build')`); await sleep(100); await shot('lines-tiers');
  ok('its menu shows the speed', await ev(`U.panel(null);U.openMenu('belt:50,42');const t=document.querySelector('#ctx').textContent;U.hideCtx();return /Mk IV/.test(t)&&/6 pieces a second/.test(t)`));
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
