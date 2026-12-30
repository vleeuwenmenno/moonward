// What every browser test needs: a server for the game, a muted headless Chromium that never stays behind, and ways to look and press that do not depend on how fast the computer is.
//
//   import { start } from './lib/browser.mjs';
//   const { cdp, ev, ok, load, click, crash, finish } = await start();
//   try { await load(); await click('#bset'); ok('it opens', await ev(`return U.isOn('settings')`)); }
//   catch (e) { await crash(e); }
//   await finish();
//
// Rules that keep a test from failing now and then (HANDOFF.md, "Reliable tests"):
// - Time only passes for the game when a test asks for it: run(seconds) inside ev() at once, sleep(ms) in between, and one step of 1/60 second before every ev().
//   So it does not matter how long a test itself takes, and ev() never sees a state that is halfway.
// - Wait for what must happen with until() or run(seconds, stop), not for a number of milliseconds. sleep() is for a pause that is part of the test, such as holding a finger down.
// - click() and tap() wait until the button stands still and is not covered, and until the game has handled the press.
// - Math.random starts from the same number in every ev(), and the font comes from tests/fixtures/font, so neither chance nor the network plays a part.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', '..', 'game'), fonts = join(import.meta.dirname, '..', 'fixtures', 'font');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const STUCK = 240000; // no single step takes this long; a test that waits longer stops with a message instead of hanging
const nap = ms => new Promise(r => setTimeout(r, ms));

// Runs before the scripts of the page. The game keeps drawing, but its clock stands still until a test asks for time: __pass(ms) hands out exactly that much, in steps of 1/60 second at
// about the normal speed, however slow the computer is. __ready() waits until all of it is used and then gives the game one more step.
const BEFORE = `(()=>{
const real=window.requestAnimationFrame.bind(window),STEP=1000/60;let now=0,owed=0,last=0,id=0,queue=new Map(),seed=1;const idle=[],used=()=>new Promise(f=>idle.push(f));
const frame=t=>{let steps=Math.max(1,Math.round((t-last)/STEP));last=t;now||=t;
  do{if(owed>0){const d=Math.min(owed,STEP);owed=owed-d<.001?0:owed-d;now+=d;}const all=queue;queue=new Map();for(const f of all.values())try{f(now);}catch(e){setTimeout(()=>{throw e;});}}while(owed>0&&--steps>0);
  if(!owed)for(const f of idle.splice(0))f();real(frame);};
real(frame);
window.requestAnimationFrame=f=>{queue.set(++id,f);return id;};window.cancelAnimationFrame=n=>{queue.delete(n);};
window.__raf=real;window.__pass=ms=>{owed+=ms;};
window.__ready=async()=>{if(owed>0)await used();owed+=STEP;await used();};
window.__downs=[];document.addEventListener('pointerdown',e=>window.__downs.push(e.timeStamp),true);
window.__seed=n=>{seed=n>>>0;};
Math.random=()=>{seed=seed+0x6D2B79F5>>>0;let t=Math.imul(seed^seed>>>15,seed|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
})();`;
// code for ev(): the modules of the game under their usual names, S for the farm and run(seconds, stop) to let time pass at once. Waiting in this code passes time for the game too. The block lets a test use the same names for something else
const inGame = (code, seed, more) => `(async()=>{
const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js')${more};
await window.__ready?.();window.__seed?.(${seed});
const requestAnimationFrame=f=>{window.__pass?.(1000/60);return window.requestAnimationFrame(f);},setTimeout=(f,ms=0)=>{window.__pass?.(ms);return window.setTimeout(f,ms);};
const __t0=performance.now();try{const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};
{${code}
}}finally{window.__took=(window.__took||0)+performance.now()-__t0;}})()`;

// shots: folder for screenshots, or nothing. top: at() scrolls this part and everything around it back to its start. modules: more modules for ev(), such as { A: 'map' }. clock: false leaves the clock and chance to the game itself. serve(path, body): the body to send for a file, or null for "not found"; it may also return a promise, to answer later
export async function start({ shots = process.argv[2], serve = (path, body) => body, top = '#stage', clock = true, modules = {} } = {}) {
  let failed = 0; const errors = [], more = Object.entries(modules).map(([k, f]) => `,${k}=await import('/js/${f}.js')`).join('');
  const server = http.createServer(async (q, r) => {
    try {
      const p = normalize(new URL(q.url, 'http://x').pathname), path = p === '/' ? '/index.html' : p, body = await serve(path, readFileSync(join(root, path)));
      if (body === null) throw 0;
      r.writeHead(200, { 'content-type': TYPE[extname(path)] || 'text/plain', 'cache-control': 'no-store' }).end(body);
    } catch { r.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`, profile = mkdtempSync(join(tmpdir(), 'moonfarm-'));
  const browser = spawn('chromium', ['--headless=new', '--mute-audio', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
  const gone = new Promise(r => browser.once('exit', r));
  // silent, and never left running: also not after Ctrl+C, a timeout or a crash
  process.on('exit', () => { browser.kill('SIGKILL'); try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ } });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));
  const port = await new Promise((r, x) => {
    let s = ''; browser.on('error', x); gone.then(() => x(Error('Chromium did not start: ' + s.slice(-600))));
    browser.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)\/devtools/); if (m) r(m[1]); });
  });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = () => x(Error('no connection to Chromium')); });

  let n = 0; const wait = new Map();
  const send = (method, params = {}) => new Promise((r, x) => {
    const id = ++n, late = setTimeout(() => { wait.delete(id); x(Error(`no answer to ${method} ${JSON.stringify(params).slice(0, 300)}`)); }, STUCK);
    wait.set(id, { r: m => { clearTimeout(late); r(m); }, x: e => { clearTimeout(late); x(e); } }); ws.send(JSON.stringify({ id, method, params }));
  });
  // The whole answer of Chromium, { result } or { error }. It makes the click of a finger after it has answered; a key that the game does not know goes in line behind that click
  const cdp = async (method, params) => { const m = await send(method, params); if (method === 'Input.dispatchTouchEvent' && params.type === 'touchEnd') await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F24' }); return m; };
  ws.onclose = () => { for (const w of wait.values()) w.x(Error('Chromium stopped')); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data), p = m.params;
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); w?.r(m); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    else if (m.method === 'Fetch.requestPaused') answerFont(p).catch(() => {}); // the page can be gone already
  };
  const answerFont = ({ requestId, request }) => {
    const u = new URL(request.url), css = u.hostname === 'fonts.googleapis.com', body = readFileSync(join(fonts, css ? 'tiny5.css' : u.pathname.split('/').pop()));
    return cdp('Fetch.fulfillRequest', { requestId, responseCode: 200, body: body.toString('base64'), responseHeaders: [{ name: 'content-type', value: css ? 'text/css' : 'font/woff2' }, { name: 'access-control-allow-origin', value: '*' }] });
  };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://fonts.googleapis.com/*' }, { urlPattern: 'https://fonts.gstatic.com/*' }] });
  if (clock) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: BEFORE });

  // an expression in the page as it is, also while the game is not there yet
  const raw = async expression => {
    const m = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (m.error) throw Error(m.error.message);
    if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text);
    return m.result.result.value;
  };
  // a pause that is part of the test: the time passes for the game too. It does not wait for the page, so a press can follow while the page is still busy
  const pass = ms => { if (clock) send('Runtime.evaluate', { expression: `window.__pass?.(${ms})` }).catch(() => {}); };
  const sleep = async ms => { pass(ms); await nap(ms); };
  let calls = 0;
  const ev = code => raw(inGame(code, Math.imul(++calls, 0x9E3779B1) >>> 0, more));
  // waits until this code gives something true and returns that
  const until = async (code, what = code, ms = 15000) => {
    for (const end = performance.now() + ms; ;) { const got = await ev(code); if (got) return got; if (performance.now() > end) throw Error('never happened: ' + what); }
  };
  const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
  const fail = () => { failed++; };
  const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };

  // How many ms work in the page takes when nothing else runs. measure() does the work, with performance.now() around it, and gives the ms. Other programs on the computer make that longer, so only
  // the part in which the processor really worked on the page counts. frames: measure() waits for frames in between, so that part cannot be told
  const timed = async (measure, { frames = false } = {}) => {
    if (frames) return measure();
    const now = async () => [(await cdp('Performance.getMetrics')).result.metrics.find(m => m.name === 'TaskDuration').value * 1000, await raw('window.__took||0')];
    await cdp('Performance.enable', { timeDomain: 'threadTicks' }); const [cpu, took] = await now(), ms = await measure(), [cpu2, took2] = await now(); await cdp('Performance.disable');
    return ms * Math.min(1, (cpu2 - cpu) / (took2 - took));
  };
  // checks that it takes less than so many ms, the fastest of at most five times
  const quick = async (name, limit, measure, o) => {
    let best = Infinity; for (let i = 0; i < 5 && best >= limit; i++) best = Math.min(best, await timed(measure, o));
    const good = best < limit; if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, `${best.toFixed(best < 10 ? 2 : 0)} of ${limit} ms`);
  };

  // The game is up once its loading screen is gone. Its modules may not be imported before that: they would run without the page they need
  const up = async () => {
    for (const end = performance.now() + 30000; ; await nap(20)) {
      if (await raw(`location.href.startsWith('${url}')&&document.readyState==='complete'&&!window.__left&&!document.getElementById('boot')&&!!document.getElementById('menu')`).catch(() => false)) break;
      if (performance.now() > end) throw Error('menu never opened');
    }
    if (!await raw(`(async()=>{const l=document.querySelector('link[href*="fonts.googleapis.com"]');for(let i=0;l&&l.media!=='all'&&i<500;i++)await new Promise(r=>setTimeout(r,20));return (await document.fonts.load('16px Tiny5')).length>0;})()`)) throw Error('the font did not arrive');
  };
  const load = async () => { await raw('window.__left=1'); await cdp('Page.navigate', { url }); await up(); };

  // the middle of a thing in the page, once it stands still and nothing lies over it
  const at = async sel => {
    const p = await ev(`U.hud();let was='',p=null;
      for(let i=0;i<30;i++){const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));
        if(e){if(!i||!p)e.scrollIntoView({block:'center'});for(let q=document.querySelector('${top}');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;
          const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y),now=[r.left,r.top,r.width,r.height].join();
          p={x,y,flat:!(r.width>0&&r.height>0),hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)};
          if(now===was&&p.hit)return p;was=now;}else p=null;
        await new Promise(f=>(window.__raf||requestAnimationFrame)(f));}
      return p`);
    if (!p) throw Error('missing ' + sel); if (p.flat) throw Error('hidden ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p;
  };
  const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
  const touch = (type, p, o = {}) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [], ...o });
  // One press on a point, sent in one go so that a busy computer cannot turn it into a long one. after: exactly this many ms after the press before it, whatever the computer does; the game sees
  // that in e.timeStamp. at: the moment itself, as Date.now(). hold: how long it stays down
  let stamp = 0;
  const moment = async after => { stamp += after; pass(after); await nap(Math.max(0, stamp - Date.now())); return stamp / 1000; };
  const press = async (p, { finger = false, count = 1, after, at: when = Date.now(), hold = 0 } = {}) => {
    if (after === undefined) stamp = when; else await moment(after);
    const o = { timestamp: stamp / 1000 }, end = { timestamp: (stamp + hold + 5) / 1000 }, down = finger ? touch('touchStart', p, o) : mouse('mousePressed', p, { ...o, clickCount: count });
    if (hold) { await down; await sleep(hold); }
    await Promise.all([down, finger ? touch('touchEnd', null, end) : mouse('mouseReleased', p, { ...end, clickCount: count })]);
  };
  // the time in ms between the last two presses, as the game saw them
  const gap = () => ev(`return window.__downs.at(-1)-window.__downs.at(-2)`);
  // a yes to a question that cannot be undone only counts when the question has been there for a moment (ASKED in ui.js)
  const PAUSE = 450, read = sel => /(crop(Yes|Ripe)|breedYes)/.test(sel) && sleep(PAUSE);
  const click = async (sel, o) => { await read(sel); const p = await at(sel); await Promise.all([mouse('mousePressed', p, o), mouse('mouseReleased', p, o)]); await sleep(60); };
  const tap = async sel => { await read(sel); const p = await at(sel); await press(p, { finger: true }); await sleep(120); };

  // the ground ignores presses for a moment after an answer about clearing. This waits for that without any time passing in the game
  const settle = () => ev(`while(U.justAnswered(performance.now()))await new Promise(f=>window.setTimeout(f,20))`);

  const crash = async e => { failed++; console.log('FAIL', e.stack, errors); await shot('failure').catch(() => {}); };
  const finish = async () => {
    console.log(failed ? `${failed} failed` : 'all passed');
    ws.onclose = null; ws.close(); browser.kill('SIGKILL'); await gone; process.exit(failed ? 1 : 0);
  };
  return { PAUSE, at, cdp, click, crash, errors, ev, fail, finish, gap, load, moment, mouse, ok, press, quick, raw, settle, shot, shots, sleep, tap, timed, touch, until, up, url };
}
