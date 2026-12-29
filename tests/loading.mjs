// The loading screen: progress, a slow connection and files that do not arrive.
// node tests/loading.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
// the server can hold files back, leave them out or change them, like a slow or broken connection
let hold = () => false, gone = () => false, change = (p, b) => b; const held = [], asked = {};
const release = (count = Infinity) => { for (const go of held.splice(0, count)) go(); };
const server = http.createServer((q, r) => {
  const path = new URL(q.url, 'http://x').pathname; asked[path] = (asked[path] || 0) + 1;
  if (hold(path)) held.push(() => answer(q, r)); else answer(q, r);
});
const answer = (q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    if (gone(p)) throw 0; const body = change(p, readFileSync(f));
    r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'text/plain', 'cache-control': 'no-store' }).end(body);
  } catch { r.writeHead(404).end(); }
};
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
  const m = await cdp('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const until = async (what, code) => { for (let i = 0; i < 80; i++) { if (await ev(code).catch(() => 0)) return ok(what, true); await sleep(100); } ok(what, false); };
const text = `document.getElementById('bootmsg')?.textContent`, again = `!document.getElementById('bootagain').hidden`, percent = `+document.getElementById('bootbar').getAttribute('aria-valuenow')`;
const open = async () => { release(); for (const k in asked) delete asked[k]; await cdp('Page.navigate', { url }); };
const isGame = p => /\.(js|css)$/.test(p), up = `!document.getElementById('boot')&&document.getElementById('menu').classList.contains('on')`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // nothing but the page has arrived
  hold = isGame; await open(); await until('the loading screen shows before any script or style has arrived', `!!document.getElementById('boot')`);
  await sleep(500); await shot('0-empty');
  ok('it is really painted', await ev(`performance.getEntriesByType('paint').length>0`)); ok('no try again button yet', await ev(again), false);

  // files arrive one by one
  const seen = []; for (let i = 0; i < 200 && !await ev(up); i++) { release(1); await sleep(40); const p = await ev(`document.getElementById('boot')?${percent}:null`); if (p !== null) seen.push(p); if (i === 25) await shot('1-half'); }
  await until('the menu opens and the loading screen is gone', up); await shot('2-menu');
  ok('the bar only goes up', seen.every((p, i) => !i || p >= seen[i - 1])); ok('in many small steps', new Set(seen).size > 15); ok('nearly to the end; the last file starts the game at once', Math.max(...seen) >= 85);
  ok('every file was fetched once', Object.entries(asked).filter(([p, n]) => isGame(p) && n !== 1), []);

  // nothing arrives for a while
  await open(); await until('a new load starts', `!!document.getElementById('boot')`); await sleep(300); release(3); await sleep(16500);
  ok('a stalled load says so and offers to try again', [await ev(text), await ev(again)], ['Still waiting. Your connection seems slow.', true]); await shot('3-slow');
  release(1); await sleep(400); ok('the message goes when a file arrives', [await ev(`/^\\d+% · /.test(${text})`), await ev(again)], [true, false]);
  hold = () => false; release(); await until('the game still starts', up); ok('no errors so far', errors, []);

  // broken loads
  gone = p => p === '/js/belts.js'; await open(); await until('a missing script gives a message', `${again}&&${text}.startsWith('Part of the game did not arrive')`); await sleep(500); await shot('4-missing');
  gone = p => p === '/css/style.css'; await open(); await until('a missing style sheet too', `${again}&&${text}.startsWith('Part of the game did not arrive')`); await sleep(500); ok('and the message stays', await ev(again));
  gone = () => false; change = (p, b) => p === '/js/water.js' ? 'export const nothing=1;' : b; await open();
  await until('a script that does not fit the others gives the reason', `${again}&&${text}.startsWith('The game could not start: ')`); console.log('    ', await ev(text)); await sleep(500); await shot('5-mixed');
  change = (p, b) => b; await ev(`document.getElementById('bootagain').click()`); await sleep(300); await until('Try again loads the game', up);

} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
