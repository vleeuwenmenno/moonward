// Research tree checks in headless Chromium: layout, choosing, starting, panning and zooming by mouse and touch.
// node tests/tree.mjs [screenshot folder]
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
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#treebox');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
// Tiny5 comes from the internet and can arrive while the test already runs. Every text then changes size and a popup moves, so a press between measuring and pressing lands beside its button.
// So wait until it is there. Without internet it never comes and the test goes on with the fallback; a font that keeps the test waiting is an error, as it could still arrive later
const font = async () => { if (!await ev(`const l=document.querySelector('link[href*="fonts.googleapis.com"]'),end=performance.now()+15000,nap=()=>new Promise(r=>setTimeout(r,50));for(let gone=0;l.media!=='all'&&gone<10;await nap()){if(performance.now()>end)return false;if(performance.getEntriesByName(l.href).length)gone++;}
  return Promise.race([document.fonts.load('16px Tiny5').then(()=>true,()=>true),new Promise(r=>setTimeout(r,end-performance.now(),false))])`)) throw Error('the font is still on its way'); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return font(); } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  await ev(`gm.arr=false;S.up.lab=1;S.tech={};S.res=null;S.bag={sci1:20};S.power=20;S.rooms=[[6,4]];S.wires=[];const W=await import('/js/world.js');W.remap();W.relayout();S.power=20;S.core=20;S.off.lab=0;M.P.x=W.LAB.x+10;M.P.y=W.LAB.y+18;M.P.path=[];M.P.queue=[];M.P.cur=null;U.panel('tech')`); await sleep(100);
  const T = `const R=await import('/js/tree.js'),l=R.layout(),ids=Object.keys(D.TECH);`;
  ok('every project has a place of its own', await ev(T + `return [ids.every(i=>l.at[i]),new Set(ids.map(i=>l.at[i].x+','+l.at[i].y)).size===ids.length,document.querySelectorAll('.tn').length===ids.length]`), [true, true, true]);
  ok('what a project needs is always to its left', await ev(T + `return ids.filter(i=>D.TECH[i][3].some(n=>l.at[n].x>=l.at[i].x))`), []);
  ok('no line runs through another project', await ev(T + `const bad=[];for(const p of document.querySelectorAll('#tree path')){const n=p.getAttribute('d').match(/[\\d.]+/g).map(Number),[x0,y0,m,y1,x1]=n;for(const i of ids){const q=l.at[i],inX=(a,b)=>Math.max(a,q.x)<Math.min(b,q.x+50),inY=(a,b)=>Math.max(a,q.y)<Math.min(b,q.y+50);if((q.y<y0&&q.y+50>y0&&inX(x0,m))||(q.y<y1&&q.y+50>y1&&inX(m,x1))||(q.x<m&&q.x+50>m&&inY(Math.min(y0,y1),Math.max(y0,y1))))bad.push(i+' '+p.getAttribute('d'));}}return bad`), []);
  ok('lines of different projects never lie over each other', await ev(T + `const s=[];for(const p of document.querySelectorAll('#tree path')){const [x0,y0,m,y1,x1]=p.getAttribute('d').match(/[\\d.]+/g).map(Number),[from,to]=p.dataset.e.split('>');s.push({from,to,h:1,at:y0,a:x0,b:y0===y1?x1:m});if(y0!==y1)s.push({from,to,h:0,at:m,a:Math.min(y0,y1),b:Math.max(y0,y1)},{from,to,h:1,at:y1,a:m,b:x1});}
    const bad=[];s.forEach((p,i)=>s.slice(i+1).forEach(q=>{if(p.h===q.h&&Math.abs(p.at-q.at)<4&&Math.max(p.a,q.a)<Math.min(p.b,q.b)&&p.from!==q.from&&p.to!==q.to)bad.push(p.from+'>'+p.to+' '+q.from+'>'+q.to);}));return bad`), []);
  ok('one line for each need', await ev(T + `return document.querySelectorAll('#tree path').length===ids.reduce((a,i)=>a+D.TECH[i][3].length,0)`));
  ok('no line crosses a name', await ev(T + `const bad=[];for(const p of document.querySelectorAll('#tree path')){const [x0,y0,m,y1]=p.getAttribute('d').match(/[\\d.]+/g).map(Number);for(const i of ids){const q=l.at[i];if(Math.abs(m-q.x-25)<57&&y0!==y1&&Math.max(Math.min(y0,y1),q.y+54)<Math.min(Math.max(y0,y1),q.y+84))bad.push(i);}}return bad`), []);
  ok('it opens with the chosen project in view', await ev(`const a=document.querySelector('.tn.sel').getBoundingClientRect(),b=document.querySelector('#treebox').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom&&a.left>=b.left&&a.right<=b.right`));
  const pop = () => ev(`const e=document.querySelector('#techinfo');return e.classList.contains('on')&&e.style.visibility!=='hidden'`);
  const esc = () => cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' });
  // open every project in turn: the popup must stay inside the tree and never cover its project
  const every = z => ev(`const R=await import('/js/tree.js'),bad=[],b=document.querySelector('#treebox').getBoundingClientRect();for(const id of Object.keys(D.TECH)){R.closePop();R.treeZoom(.01);R.treeZoom(${z});const n=document.querySelector('.tn[data-t="'+id+'"]');const c=n.getBoundingClientRect(),X=c.x+c.width/2,Y=c.y+c.height/2,top=document.elementFromPoint(X,Y);if(top&&n.contains(top)){for(const t of ['pointerdown','pointerup'])top.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:77,clientX:X,clientY:Y}));}else n.click();const p=document.querySelector('#techinfo').getBoundingClientRect(),q=document.querySelector('.tn.sel').getBoundingClientRect();
    if(gm.tsel!==id||p.width<200||p.height<140||p.left<b.left||p.right>b.right||p.top<b.top||p.bottom>b.bottom)bad.push(id+' outside');if(q.left<b.left||q.right>b.right||q.top<b.top||q.bottom>b.bottom)bad.push(id+' not in view');if(p.left<q.right&&p.right>q.left&&p.top<q.bottom&&p.bottom>q.top)bad.push(id+' covered');}R.closePop();gm.tsel='beds';U.hud();return bad`);
  const share = () => ev(`const t=document.querySelector('#treebox').getBoundingClientRect(),w=document.querySelector('#wrap').getBoundingClientRect();return t.width*t.height/w.width/w.height`);
  ok('it opens as a tree only, over most of the screen', [await pop(), await share() > .8], [false, true]);
  await shot('tree-start');
  await ev(`(await import('/js/tree.js')).treeZoom(.01)`);
  ok('choosing a project spends nothing', (await click('[data-t="grinder"]'), await ev(`return [gm.tsel,S.bag.sci1,S.res]`)), ['grinder', 20, null]);
  ok('Escape closes the popup, not the window', (await esc(), [await pop(), await ev(`return U.isOn('tech')`)]), [false, true]);
  ok('it tells what is missing on the way', (await click('[data-t="rtg"]'), await ev(`return [[...document.querySelectorAll('.tn.need')].map(n=>n.dataset.t).sort(),document.querySelector('#techinfo .go').disabled]`)), [['bat2', 'centrifuge', 'grinder', 'press'], true]);
  await shot('tree-all');
  await click('[data-pop="close"]'); ok('✕ closes it', await pop(), false); await click('.tn[data-t="rtg"]'); await click('.tn[data-t="rtg"]'); ok('so does choosing the same project again', await pop(), false);
  ok('the popup never covers its project', [await every(1), await every(9)], [[], []]); await ev(`(await import('/js/tree.js')).treeZoom(.01)`); await click('.tn[data-t="rtg"]');
  await click('#techinfo [data-t="bat2"]'); ok('a link in the details goes there', await ev(`return gm.tsel`), 'bat2');
  await click('#techinfo .go'); ok('Research starts it and pays', await ev(`return [S.res.id,S.bag.sci1,document.querySelectorAll('.tn.busy').length]`), ['bat2', 15, 1]);
  await ev(`for(let i=0;i<200;i++){S.power=20;M.sim(.05);}`); await sleep(80); await shot('tree-busy');
  await ev(`for(let i=0;i<300;i++){S.power=20;M.sim(.05);}U.hud()`); ok('and it becomes known', await ev(`return [!!S.tech.bat2,document.querySelector('[data-t="bat2"]').classList.contains('done')]`), [true, true]);
  // ---- a slow frame, or a tab that slept, is not a new opening: the clock jumps a minute between two draws of the window ----
  const stall = `const real=performance.now;performance.now=()=>real.call(performance)+60000;try{U.hud();}finally{performance.now=real;}`;
  const look = () => ev(`return [gm.tsel,...['techinfo','benchbox','tiertip'].map(i=>document.querySelector('#'+i).classList.contains('on')),document.querySelector('#tree').style.transform]`);
  const stalled = async name => { const a = await look(); await ev(stall); ok(`after a slow frame ${name}`, await look(), a); return a.slice(0, 4); };
  await ev(`const R=await import('/js/tree.js');R.closePop();R.closePop();R.treeZoom(9)`);
  await ev(`document.querySelector('.tn[data-t="tomato"]').click()`); ok('the popup is open on Tomatoes', await stalled('the popup, the project and the view stay'), ['tomato', true, false, false]);
  ok('its button and its links still work', [(await at('#techinfo .go'), await ev(`return [...document.querySelectorAll('#techinfo .tls [data-t]')].map(e=>e.dataset.t)`)), (await click('#techinfo [data-t="grapes"]'), await ev(stall), await ev(`return [gm.tsel,...[...document.querySelectorAll('#techinfo .tls [data-t]')].map(e=>e.dataset.t)]`)), (await click('#techinfo [data-t="strawberry"]'), await look()).slice(0, 2)], [['potato', 'grapes'], ['grapes', 'tomato', 'strawberry'], ['strawberry', true]]);
  await ev(`(await import('/js/tree.js')).closePop()`); await click('#benchbtn'); ok('the bench window is open', await stalled('the bench window stays'), ['strawberry', false, true, false]);
  await click('#benchbtn'); await ev(`document.querySelector('.tier[data-tier="2"]').click()`); ok('the packs of a tier are named', await stalled('the names stay'), ['strawberry', false, false, true]);
  await ev(`document.querySelector('.tn[data-t="tomato"]').click()`); ok('closed and opened at once it starts afresh, with the same project', [await pop(), (await ev(`U.panel('tech');U.panel('tech')`), await look()).slice(0, 4)], [true, ['tomato', false, false, false]]);
  await ev(`document.querySelector('.tn[data-t="tomato"]').click()`); ok('also by way of another window', (await ev(`U.panel('map');U.panel('tech')`), await look()).slice(0, 4), ['tomato', false, false, false]);
  ok('and with a computer in the backpack the bench window opens once', [(await ev(`S.bag.aicomp=1;U.panel(null);U.panel('tech')`), await look())[2], (await click('#benchbtn'), await ev(stall), await look())[2]], [true, false]);
  await ev(`delete S.bag.aicomp;gm.tsel='beds';U.panel(null);U.panel('tech')`);
  ok('no packs: cannot start', await ev(`S.bag={};U.hud();document.querySelector('.tn[data-t="grinder"]').click();return document.querySelector('#techinfo .go').disabled`));
  ok('dragging moves the tree and chooses nothing', await (async () => { await ev(`(await import('/js/tree.js')).treeZoom(9);(await import('/js/tree.js')).closePop();S.bag={sci1:9};U.hud()`); const a = await at('#treebox'), t0 = await ev(`return document.querySelector('#tree').style.transform`); await mouse('mousePressed', a); for (let i = 1; i < 6; i++) await mouse('mouseMoved', { x: a.x - i * 20, y: a.y - i * 12 }); await mouse('mouseReleased', { x: a.x - 100, y: a.y - 60 }); return ev(`return [document.querySelector('#tree').style.transform!==${JSON.stringify(t0)},gm.tsel]`); })(), [true, 'grinder']);
  ok('the wheel zooms', await (async () => { const a = await at('#treebox'), t0 = await ev(`return document.querySelector('#tree').style.transform`); await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: a.x, y: a.y, deltaX: 0, deltaY: 100 }); await sleep(80); return await ev(`return document.querySelector('#tree').style.transform`) !== t0; })());
  ok('the keyboard works too', await ev(`const n=document.querySelector('.tn[data-t="potato"]');n.focus();n.click();return gm.tsel`), 'potato');
  await ev(`for(const i of Object.keys(D.TECH).slice(0,17))S.tech[i]=1;S.bag={sci1:9,sci2:9};(await import('/js/tree.js')).closePop();(await import('/js/tree.js')).treeZoom(.01);U.hud()`); await shot('tree-later');

  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await ev(`S.tech={beds:1};S.bag={sci1:9};S.res=null;gm.tsel=null;U.panel('tech');if(!U.isOn('tech'))U.panel('tech')`); await sleep(120); await shot('phone-tree');
  ok('phone: the tree fills the screen', [await pop(), await share() > .8], [false, true]);
  ok('phone: the popup never covers its project', [await every(1), await every(2), await every(9)], [[], [], []]);
  await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(3);document.querySelector('.tn[data-t="brush"]').click()`); await shot('phone-tree-popup'); await tap('.tn[data-t="brush"]'); ok('phone: tapping it again closes the popup', await pop(), false);
  ok('phone: tap a project, then Research', (await ev(`(await import('/js/tree.js')).treeZoom(.01)`), await tap('.tn.ready'), await sleep(50), await tap('#techinfo .go'), await ev(`return !!S.res`)));
  const touch = (type, ...p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) }), view = () => ev(`const m=new DOMMatrix(getComputedStyle(document.querySelector('#tree')).transform);return [m.a,m.e,m.f]`);
  await ev(`const R=await import('/js/tree.js');R.closePop();R.treeZoom(.01);R.treeZoom(3.5);S.res=null;gm.tsel='grinder';U.hud()`);
  const v0 = await view(); await touch('touchStart', [250, 500]); for (let i = 1; i < 6; i++) await touch('touchMove', [250 - i * 16, 500 - i * 20]); await touch('touchEnd'); await sleep(60); const v1 = await view();
  ok('phone: one finger moves the tree with it and chooses nothing', [Math.abs(v1[0] - v0[0]) < 1e-6, Math.abs(v1[1] - v0[1] + 80) < 12, Math.abs(v1[2] - v0[2] + 100) < 12, await pop(), await ev(`return gm.tsel`)], [true, true, true, false, 'grinder']);
  await touch('touchStart', [170, 450], [220, 450]); for (let i = 1; i < 6; i++) await touch('touchMove', [170 - i * 5, 450], [220 + i * 5, 450]); await touch('touchEnd'); await sleep(60); const v2 = await view();
  ok('phone: two fingers zoom around the point between them', [Math.abs(v2[0] / v1[0] - 2) < .1, ...await ev(`const b=document.querySelector('#treebox').getBoundingClientRect(),p=[195-b.left-2,450-b.top-2],w=v=>[(p[0]-v[1])/v[0],(p[1]-v[2])/v[0]],a=w(${JSON.stringify(v1)}),z=w(${JSON.stringify(v2)});return [Math.abs(a[0]-z[0])<8,Math.abs(a[1]-z[1])<8]`), await pop()], [true, true, true, false]); await shot('phone-tree-zoomed');
  ok('phone: the tiers stay named', await ev(`return [...document.querySelectorAll('.tier')].filter(e=>e.style.visibility!=='hidden').length>0&&document.querySelector('.tier').getBoundingClientRect().top>=document.querySelector('#treebox').getBoundingClientRect().top`));
  ok('phone: the window fits', await ev(`const r=document.querySelector('#tech').getBoundingClientRect(),t=document.querySelector('#treebox').getBoundingClientRect();return [r.left>=0,r.right<=innerWidth,t.height>=200]`), [true, true, true]);
  // the title bar: all four packs and the bench without swiping, whatever the width
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [568, 320], [640, 360], [844, 390], [932, 430]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await sleep(150);
    ok(`title bar at ${width} by ${height}: packs, bench and close are all in view`, await ev(`const bag=S.bag;S.bag={sci1:64,sci2:64,sci3:64,sci4:64};U.hud();const t=document.querySelector('#techtop'),bar=document.querySelector('#tech>.winhead').getBoundingClientRect(),l=[...document.querySelectorAll('#techtop>span,#benchbtn,#tech>.winhead>.close')];const r=[l.length,t.scrollWidth<=t.clientWidth,l.filter(e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.left<0||r.right>innerWidth||r.top<bar.top||r.bottom>bar.bottom||!e.contains(h);}).length];S.bag=bag;U.hud();return r`), [6, true, 0]);
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await sleep(200);
  // ---- the header of the tiers, with the whole tree in view and zoomed in, by mouse and by finger
  const header = async (who, press, move) => {
    await ev(`S.res=null;const R=await import('/js/tree.js');R.closePop();R.closePop();gm.tsel='beds';U.hud()`);
    // put every project behind the header in turn, and press there
    const behind = async id => { const p = await ev(`const R=await import('/js/tree.js');R.closePop();R.closePop();R.treeZoom(.01);R.treeZoom(9);document.querySelector('.tn[data-t="${id}"]').click();R.closePop();gm.tsel='beds';U.hud();const h=document.querySelector('.half').getBoundingClientRect(),n=document.querySelector('.tn[data-t="${id}"]').getBoundingClientRect();return {x:n.x+n.width/2,y:n.y+n.height/2,to:h.y+40,mid:innerWidth/2}`); await move(p); return ev(`const n=document.querySelector('.tn[data-t="${id}"]').getBoundingClientRect(),h=document.querySelector('.tier').getBoundingClientRect(),y=Math.min(h.bottom-3,n.bottom-2);return {x:n.x+n.width/2,y,hidden:n.top<h.bottom&&y>n.top&&y<h.bottom&&n.x>0&&n.right<innerWidth}`); };
    let tried = 0; const wrong = [];
    for (const id of ['strawberry', 'locker', 'density64']) { const p = await behind(id); if (!p.hidden) continue; tried++; await press(p); if (await pop() || await ev(`return gm.tsel`) !== 'beds') wrong.push(id); }
    ok(who + ': a press on the header reaches no project behind it', [tried > 0, wrong], [true, []]);
    await ev(`const R=await import('/js/tree.js');R.closePop();R.closePop();R.treeZoom(.01)`);
    const names = [];
    for (const t of [1, 2, 3, 4]) { const p = await ev(`const r=document.querySelector('.tier[data-tier="${t}"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}`); await press(p); names.push(await ev(`const e=document.querySelector('#tiertip'),r=e.getBoundingClientRect(),b=document.querySelector('#treebox').getBoundingClientRect(),h=document.querySelector('.tier').getBoundingClientRect();return [[...e.querySelectorAll('span')].map(q=>q.textContent).join(),e.classList.contains('on')&&r.left>=b.left&&r.right<=b.right&&r.top>=h.bottom&&e.scrollWidth<=e.clientWidth&&parseFloat(getComputedStyle(e).fontSize)>=14]`)); if (t === 3) await shot(`tier-names-${who.replaceAll(' ', '-')}`); }
    ok(who + ': with everything in view, pressing a tier names its packs', names, [['Field pack', true], ['Field pack,Tech pack', true], ['Tech pack,Advanced pack', true], ['Advanced pack,Deep space pack', true]]);
    ok(who + ': Escape closes the names, not the window', [(await esc(), await ev(`return document.querySelector('#tiertip').classList.contains('on')`)), await ev(`return U.isOn('tech')`)], [false, true]);
    // moving from the header moves the tree and names nothing
    await ev(`(await import('/js/tree.js')).treeZoom(9)`); const a = await view(), q = await ev(`const r=[...document.querySelectorAll('.tier')].find(e=>!e.style.visibility).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+20,to:r.y+90,mid:r.x+r.width/2}`); await move(q); const b = await view();
    ok(who + ': a drag that starts on the header moves the tree', [b[0] === a[0], Math.abs(b[2] - a[2]) > 40, await ev(`return document.querySelector('#tiertip').classList.contains('on')`), await pop()], [true, true, false, false]);
    ok(who + ': Strawberry and every other project open clear of the header with everything in view', await every(1), []);
    await ev(`const R=await import('/js/tree.js');R.closePop();R.treeZoom(.01)`); const s = await ev(`const r=document.querySelector('.tn[data-t="strawberry"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}`); await press(s);
    ok(who + ': a press opens Strawberry, below the header', await ev(`const n=document.querySelector('.tn.sel').getBoundingClientRect(),p=document.querySelector('#techinfo').getBoundingClientRect(),h=document.querySelector('.tier').getBoundingClientRect();return [gm.tsel,n.top>=h.bottom,p.bottom<=n.top||p.top>=n.bottom||p.right<=n.left||p.left>=n.right]`), ['strawberry', true, true]); await shot(`strawberry-${who.replaceAll(' ', '-')}`);
  };
  const finger = async p => { await touch('touchStart', [p.x, p.y]); await touch('touchEnd'); await sleep(80); }, pull = async p => { await touch('touchStart', [p.x, p.y]); for (let i = 1; i < 9; i++) await touch('touchMove', [p.x + (p.mid - p.x) * i / 8, p.y + (p.to - p.y) * i / 8]); await touch('touchEnd'); await sleep(60); };
  for (const [width, height] of [[390, 844], [320, 568]]) { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await sleep(250); await header(`phone ${width}x${height}`, finger, pull); }
  // with the whole tree in view every tier has its name, on any phone: nothing cut off, over another header, or above a project of another tier
  for (const [width, height] of [[844, 390], [740, 360], [667, 375], [568, 320], [390, 844], [360, 640], [320, 568]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await sleep(250);
    const names = () => ev(`const R=await import('/js/tree.js'),B=await import('/js/bench.js');R.closePop();R.closePop();R.treeZoom(.01);const b=document.querySelector('#treebox').getBoundingClientRect(),l=[...document.querySelectorAll('.tier')],r=l.map(e=>e.getBoundingClientRect()),text=e=>{const g=document.createRange();g.selectNodeContents(e);return g.getBoundingClientRect();};
      return [l.map(e=>getComputedStyle(e).visibility==='visible'&&e.innerText.split('\\n')[0]),l.every((e,i)=>r[i].width>=40&&e.scrollWidth<=e.clientWidth&&[e.querySelector('b'),e.querySelector('span')].map(text).every(t=>t.left>=r[i].left&&t.right<=r[i].right&&t.top>=r[i].top&&t.bottom<=r[i].bottom)),r.every((q,i)=>q.left>=b.left-1&&q.right<=b.right+1&&(!i||q.left>=r[i-1].right-.5)),
        l.every((e,i)=>document.elementFromPoint(r[i].x+r[i].width/2,r[i].y+10)?.closest('.tier')===e),[...document.querySelectorAll('.tn')].filter(n=>{const q=n.getBoundingClientRect(),x=q.x+q.width/2;return r.findIndex(h=>x>=h.left&&x<h.right)!==B.packTier(n.dataset.t)-1;}).map(n=>n.dataset.t),l.every(e=>/^Tier \\d: /.test(e.getAttribute('aria-label')))]`);
    ok(`phone ${width}x${height}: with everything in view all four tiers are named above their own projects`, await names(), [['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4'], true, true, true, [], true]); await shot(`tiers-${width}x${height}`);
    if (width > height) await header(`phone on its side ${width}x${height}`, finger, pull);
  }
  // a slow drag from Tier 1 to Tier 4 on the small phone: the names of the benches come and go as a whole, and every place has its tier
  await ev(`S.res=null;const R=await import('/js/tree.js');R.closePop();R.closePop();R.treeZoom(.01);R.treeZoom(2)`); await touch('touchStart', [20, 250]); await touch('touchMove', [300, 250]); await touch('touchEnd'); await sleep(60);
  const cut = []; let names = new Set(), widths = new Set();
  for (let part = 0; part < 4; part++) {
    await touch('touchStart', [300, 250]);
    for (let x = 300; x > 20; x -= 4) { await touch('touchMove', [x, 250]); const [bad, seen, tiers, w] = await ev(`const l=[...document.querySelectorAll('.half')].filter(e=>!e.style.visibility);return [l.filter(e=>{const g=document.createRange();g.selectNodeContents(e.firstChild);const t=g.getBoundingClientRect(),r=e.getBoundingClientRect();return t.left<r.left+7||t.right>r.right-7;}).map(e=>e.textContent),l.map(e=>e.id),[...document.querySelectorAll('.tier')].filter(e=>!e.style.visibility).map(e=>e.dataset.tier),Math.round(document.querySelector('#treeadv').getBoundingClientRect().width)]`); if (bad.length || !tiers.length) cut.push([x, ...bad, ...tiers]); seen.forEach(i => names.add(i)); tiers.forEach(t => names.add(t)); if (w >= 100 && w < 112) widths.add(w); }
    await touch('touchEnd'); await sleep(60);
  }
  ok('phone 320x568: no name of a bench is cut off while the tree moves, and all four tiers are named', [cut, [...names].sort(), widths.size > 0], [[], ['1', '2', '3', '4', 'treeadv', 'treebasic'], true]);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
  await header('mouse', async p => { await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(80); }, async p => { await mouse('mousePressed', p); for (let i = 1; i < 9; i++) await mouse('mouseMoved', { x: p.x + (p.mid - p.x) * i / 8, y: p.y + (p.to - p.y) * i / 8 }); await mouse('mouseReleased', { x: p.mid, y: p.to }); await sleep(60); });
  ok('the keyboard names the packs too', await ev(`const R=await import('/js/tree.js');R.closePop();R.closePop();R.treeZoom(.01);document.querySelector('.tier[data-tier="4"]').click();return document.querySelector('#tiertip').textContent`), 'Tier 4Advanced packDeep space pack');
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true }); await sleep(250); await ev(`S.res=null;S.bag={sci1:9};U.hud()`);
  ok('phone on its side: tree fills it, popup fits', [await share() > .75, await every(1), await every(9)], [true, [], []]);
  await ev(`document.querySelector('.tn[data-t="brush"]').click()`); await shot('phone-tree-side');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
