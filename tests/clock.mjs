// The clock on the Moon: the words of time.js, one length of day that everything follows, farms from when a day was shorter, and what the screen shows. In headless Chromium.
// node tests/clock.mjs [screenshot folder]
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

import { readdirSync } from 'node:fs';
import { CYCLE, DAY, DUSK, clockText, countText, dayOf, playText, timeText } from '../game/js/time.js';

// ---- the words: a second of play is a minute on the Moon ----
ok('lengths of time', [0, NaN, .8, 1.35, 3.4, 16, 42.5, 59.97, 60, 80, 67.5, 120, 900].map(s => timeText(s)), ['0 min', '0 min', '0.8 min', '1.35 min', '3.4 min', '16 min', '42.5 min', '1 h', '1 h', '1 h 20 min', '1 h 8 min', '2 h', '15 h']);
ok('and of days', [CYCLE - .2, CYCLE, CYCLE + 60, CYCLE * 2.5].map(timeText), ['1 day', '1 day', '1 day 1 h', `2 days ${CYCLE / 120} h`]);
ok('a count down', [80, 59.2, 8, .1, 0, -3].map(countText), ['1:20', '1:00', '0:08', '0:01', '0:00', '0:00']);
ok('the time of the player', [playText(90), playText(28800)], ['90 seconds of play', '8 hours of real time']);
ok('a day has 24 hours, the sun rises at 6 and sets at 18', [timeText(DAY * 2 - 1), clockText(0), clockText(DAY), clockText(CYCLE * .75), clockText(CYCLE * .75 - .01), clockText(CYCLE * 7 + 61)], ['23 h 59 min', '06:00', '18:00', '00:00', '23:59', '07:01']);
ok('a new day starts at midnight', [0, CYCLE * .75 - .01, CYCLE * .75, CYCLE, CYCLE * 1.75].map(dayOf), [1, 1, 2, 2, 3]);

// ---- nobody writes a time by hand ----
const JS = join(root, 'js'), bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:'"`])\/\/ .*$/gm, '$1');
const HAND = /\d ?(sec|secs|seconds?|min|minutes?|hours?)\b|['"`} ]\d+ ?(s|h)\b(?=[ ,.'"`<])(?! ?[=<>?:&|*+(])|\)?\} ?(sec|min|h|seconds?|minutes?|hours?)\b|['"`] s['"`]|['"`] ?(sec|min|seconds?|minutes?|hours?)['"`]|\b(few|couple of) (seconds|minutes)\b|['"`] (s|h)[ ,.]|\b(a|per) (min|minute|second)\b(?! (?!for|in|at|and|with|from)\w)|\b(per|an) hour\b(?! here| on the Moon)/;
const files = readdirSync(JS).filter(f => f.endsWith('.js') && !['time.js', 'units.js', 'changelog.js'].includes(f) && !/(art|audio)\.js$/.test(f));
const found = files.flatMap(f => bare(readFileSync(join(JS, f), 'utf8')).split('\n').flatMap((l, i) => [...l.matchAll(new RegExp(HAND, 'g'))].map(m => `${f}:${i + 1} ${l.slice(Math.max(0, m.index - 30), m.index + 30)}`)));
ok('no time is written outside time.js', found, []);

const pageText = `const plain=h=>{const e=document.createElement('div');e.innerHTML=h;return e.textContent.replace(/\\s+/g,' ');};`;
try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false); await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- everything follows CYCLE ----
  ok('the game uses the same day', await ev(`return [D.CYCLE,D.DAY,D.DUSK]`), [CYCLE, DAY, DUSK]);
  ok('half light, half dark, and dusk around sunrise and sunset', await ev(`const c=D.CYCLE,h=D.DUSK/2;return [0,h,c/4,D.DAY-h,D.DAY,D.DAY+h,c*.75,c-h].map(t=>+D.daylight(t).toFixed(3))`), [.5, 1, 1, 1, .5, 0, 0, 0]);
  ok('the light of a day adds up to half a day', await ev(`let s=0;for(let t=0;t<D.CYCLE;t++)s+=D.daylight(t+.5);return Math.abs(s-D.DAY)<.01`));

  // ---- farms from when a day was 720 s ----
  for (const v of ['v187', 'v206', 'v219', 'v276']) {
    const raw = readFileSync(join(import.meta.dirname, 'saves', v + '.json'), 'utf8');
    ok(`a farm from ${v} keeps its part of the day, also when it is saved and opened again`, await ev(`const raw=${JSON.stringify(raw)},d=JSON.parse(raw),s=V.merge(JSON.parse(raw)),again=V.merge(JSON.parse(JSON.stringify(s)));return [Math.abs(s.t/D.CYCLE-d.t/d.cyc)<1e-9,s.cyc===D.CYCLE,again.t===s.t,s.v===7,V.slotInfo(raw).day===V.slotInfo(JSON.stringify(s)).day]`), [true, true, true, true, true]);
  }
  ok('noon stays noon and midnight stays midnight, on the same day', await ev(`const T=await import('/js/time.js'),f=JSON.stringify(V.fresh());return [4*720+180,4*720+500,4*720+540,0,-5,null,'x'].map(t=>{const s=V.merge({...JSON.parse(f),t,cyc:720});return T.dayOf(s.t)+' '+T.clockText(s.t);})`), ['5 12:00', '5 22:40', '6 00:00', '1 06:00', '1 06:00', '1 06:00', '1 06:00']);

  // ---- the top of the screen ----
  await farm([[6, 4], [7, 4]], [6, 4, 'S'], `gm.paused=true`);
  const top = t => ev(`S.t=${t};U.hud();const q=document.querySelector('#hud .clock');return q.textContent+' / '+q.title`);
  ok('day, time and the night to come', await top(80), 'Day 1 07:20Night in 10 h 40 min / Day 1, 07:20. Night in 10 h 40 min');
  ok('the last hour of the day', [await top(DAY - 25), await ev(`return document.querySelector('#hud .clock').classList.contains('soon')`)], ['Day 1 17:35Night in 25 min / Day 1, 17:35. Night in 25 min', true]);
  ok('after midnight', await top(CYCLE - 60), 'Day 2 05:00Sunrise in 1 h / Day 2, 05:00. Sunrise in 1 h');
  await ev(`gm.oxy=42;M.P.x=24+56*7;M.P.y=600;M.P.suit=4;U.hud()`); ok('suit air runs down minute by minute', await ev(`return [...document.querySelectorAll('#hud .stat')].find(e=>/Suit air/.test(e.textContent)).textContent`), 'Suit air0:42');

  // ---- every page of the Field Guide ----
  ok('no page tells a time in seconds, or shows code', await ev(`${pageText}const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat().map(e=>[e.id||e.t,plain(e.h)]);if(l.length<100)throw Error('no pages');
    return l.flatMap(([id,t])=>[...t.matchAll(/\\b[\\d.]+ ?(s|seconds?|sec)\\b(?! of play)|\\b(a|per) second\\b(?! \\w)|timeText|playText|perMin|perHour|undefined|NaN/g)].map(m=>id+': '+t.slice(Math.max(0,m.index-25),m.index+25)))`), []);
  const words = await ev(`${pageText}const G=await import('/js/guide.js');return plain(Object.values(G.helpBook()).flat().find(e=>e.id==='how:Day and night').h)`);
  ok('and it explains the clock', [/lasts 24 hours/, /rises at 06:00 and sets at 18:00/, /one minute of play is an hour/, /1 kW all night needs 12 kWh/].map(q => q.test(words)), [true, true, true, true]);

  // ---- it fits ----
  await ev(`M.P.x=24+56*7;M.P.y=80+56*4+30;M.P.suit=0;gm.oxy=90`);
  for (const [w, h, phone] of [[1440, 900, 0], [1100, 800, 0], [844, 390, 1], [390, 844, 1], [320, 568, 1]]) {
    await screen(w, h, !!phone); await ev(`gm.touchy=${!!phone};S.t=D.CYCLE*3-70;gm.gz=${phone ? "'clock'" : 'null'};U.hud()`); await sleep(100);
    ok(`${w}x${h}: the clock is on the screen`, await ev(`const l=[...document.querySelectorAll('#hud .clock,#hud [data-gz="clock"],#gcard.on .clock')];return [l.length>0,l.filter(e=>{const r=e.getBoundingClientRect();return r.width<20||r.left<0||r.right>innerWidth+.5}).length,l.every(e=>/0[45]:\\d\\d/.test(e.textContent)),![...document.querySelectorAll('.clock,.clock span,#hud,#gcard')].some(e=>e.getBoundingClientRect().right>innerWidth+.5||e.classList.contains('clock')&&e.scrollWidth>e.clientWidth+1)]`), [true, 0, true, true]); await shot(`hud-${w}`);
  }
  await screen(1440, 900, false); await ev(`gm.touchy=false;gm.gz=null;S.t=CYCLE_;U.hud()`.replace('CYCLE_', String(CYCLE * 2.7)));
  await ev(`U.panel('help');const q=document.querySelector('#helpq');q.value='day and night';q.dispatchEvent(new Event('input'));U.hud()`); await sleep(300); await ev(`[...document.querySelectorAll('#helplist .fgrow')].find(e=>/Day and night/.test(e.textContent))?.click()`); await sleep(200); await shot('field-guide');
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(failed ? 1 : 0);
