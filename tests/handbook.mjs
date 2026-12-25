// Handbook checks in headless Chromium: search ranking, content and phone layout.
// node tests/handbook.mjs [screenshot folder]
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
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
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;U.panel('help')`);
  // what a search shows: [[title, section], ...] of the main results, plus the note above them
  const find = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));const i=document.querySelector('#helpinfo'),more=[...i.querySelectorAll('h3')].find(h=>h.textContent==='Also mentioned in');const all=[...i.querySelectorAll('details')].map(d=>{const s=d.querySelector('summary').cloneNode(true);const sec=s.querySelector('.hsec')?.textContent;s.querySelectorAll('em,small,.hsnip').forEach(n=>n.remove());return {t:s.textContent.trim(),sec,late:!!more&&!!(more.compareDocumentPosition(d)&4),open:d.open};});return {main:all.filter(a=>!a.late).map(a=>a.t),more:all.filter(a=>a.late).map(a=>a.t),open:all.filter(a=>a.open).length,note:i.querySelector('[role=status]')?.textContent}`);
  const first = async (q, want) => { const r = await find(q); if (process.env.SHOW) console.log(JSON.stringify(q), r.note, '|', r.main.join(', '), '| more:', r.more.length); ok(`"${q}" finds ${want}`, r.main[0], want); return r; };
  for (const [q, want] of [
    ['day', 'Day and night'], ['night', 'Night'], ['day night cycle', 'Day and night'], ['how long is a day', 'Day and night'],
    ['power', 'Power system'], ['kwh', 'Power system'], ['electricity', 'Power system'], ['what uses power', 'What uses power'], ['generate power', 'What makes power'],
    ['copper', 'Copper ore'], ['iron plate', 'Iron plate'], ['iron', 'Iron ore'], ['ice', 'Ice'], ['wafers', 'Silicon wafer'], ['fuel pellet', 'Fuel pellet'],
    ['battery', 'Batteries'], ['batteries', 'Batteries'], ['solar', 'Solar panel'], ['furnace', 'Furnace'], ['printer', '3D printer'], ['chest', 'Small chest'], ['storage', 'Storage'],
    ['salvage', 'Salvage crates'], ['landing pad', 'Landing pad'], ['oxygen', 'Oxygen generator'], ['suit air', 'Suit air'], ['drag and drop', 'Building and moving'],
    ['money', 'Earning coins'], ['offline', 'While you are away'], ['shortcuts', 'Controls'], ['save', 'Saving your farm'], ['potato', 'Potato'],
    ['coper', 'Copper ore'], ['batery', 'Batteries'], ['titanum aloy', 'Titanium alloy'], ['how do i get glass', 'Glass'],
  ]) await first(q, want);
  const ice = await find('ice'); ok('"ice" no longer matches words like price or device', [...ice.main, ...ice.more].some(t => /Earning coins|Saving/.test(t)), false);
  const pr = await find('printer'); ok('"printer" does not list every recipe', pr.main.length <= 12 && !pr.main.includes('Window'));
  ok('only the best page is open', pr.open, 1);
  ok('typos say what is shown', (await find('coper')).note, 'Showing results for “copper”');
  ok('missing words are said', (await find('copper zebra')).note, 'No page has all of those words. Closest pages:');
  ok('nothing found', (await find('qqqqzz')).main.length, 0);
  ok('typed text is not run as HTML', await ev(`const e=document.querySelector('#helpq');e.value='<img src=x onerror=alert(1)> [(*';e.dispatchEvent(new Event('input'));return document.querySelectorAll('#helpinfo [onerror]').length`), 0);
  const speed = await ev(`const G=await import('/js/guide.js'),e=document.querySelector('#helpq');const t=q=>{e.value=q;G.helpPanel();const a=performance.now();for(let i=0;i<20;i++)G.helpPanel();return (performance.now()-a)/20;};return Math.max(...['copper','titanum aloy','a','power system day'].map(t))`);
  console.log('     slowest search', speed.toFixed(1), 'ms'); ok('search is fast', speed < 16);

  // content: pages exist for everything, with numbers that match the game
  await find('');
  ok('every item has a page', await ev(`const names=[...document.querySelectorAll('#helpinfo summary')].map(s=>s.textContent.toLowerCase());return [...D.MATS,'ice',...D.KEYS].filter(k=>!names.some(n=>n.includes(D.ITEMN[k].toLowerCase())))`), []);
  ok('no undefined or leftover wording marks', await ev(`return [...document.querySelector('#helpinfo').textContent.matchAll(/.{0,40}(undefined|NaN|object O|[{}|]).{0,20}/g)].map(m=>m[0])`), []);
  ok('power numbers match the simulation', await ev(`const kw=o=>Math.round(D.genOf(o,1)*60),day=k=>{let s=0;for(let t=0;t<D.CYCLE;t+=.5)s+=D.genOf({k,dust:0},D.daylight(t))*.5;return Math.round(s);};return [kw({k:'shelter'}),kw({k:'solar'}),kw({k:'solar',big:1}),kw({k:'rtg'}),kw({k:'rtg',big:1}),day('solar'),Math.round(M.PEDAL*60)]`), [3, 6, 15, 12, 30, 34, 12]);
  await find('copper'); await shot('hb-copper'); await find('day night'); await shot('hb-day'); await find('power'); await shot('hb-power');

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(`gm.touchy=true;U.hud()`); await find('controls'); ok('phone: touch wording', await ev(`const t=document.querySelector('#helpinfo details[open]').textContent;return [t.includes('Press and hold'),t.includes('Shift')]`), [true, false]);
  for (const q of ['power', 'iron plate', 'storage']) { await find(q); ok(`phone: "${q}" fits the screen`, await ev(`const i=document.querySelector('#helpinfo');return i.scrollWidth<=i.clientWidth+1&&document.querySelector('#help').getBoundingClientRect().right<=innerWidth`)); await shot('hb-phone-' + q.replace(' ', '-')); }
  await find('iron'); await tap('#helpinfo details:not([open]) summary'); ok('phone: a result opens on tap', await ev(`return document.querySelectorAll('#helpinfo details[open]').length`), 2);
  ok('no script errors', errors, []);
  ok('the addresses of the scripts and the checksums are up to date (node stamp.mjs)', spawnSync(process.execPath, [join(root, '..', 'stamp.mjs'), '--check']).status, 0);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
