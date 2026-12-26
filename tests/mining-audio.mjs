// Run with node tests/mining-audio.mjs. All rendering stays in OfflineAudioContext.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game');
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
let n = 0; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });

async function checkAudio() {
  const { gm } = await import('/js/state.js');
  const { audio, sfx } = await import('/js/audio.js');
  const { ORES } = await import('/js/data.js');
  const materials = [...ORES, 'ice'];
  const rate = 48000;
  const ctx = new OfflineAudioContext(1, rate * 12, rate);
  // Use the real effects chain at full volume without starting music or live audio.
  window.AudioContext = function () { return ctx; };
  window.setInterval = () => 0;
  gm.S = { ma: false, mm: true, sv: 1 };
  audio();
  gm.mus.disconnect();

  let sources = 0, ended = 0, rawPeak = 0;
  const tones = [];
  const makeSource = ctx.createBufferSource.bind(ctx);
  ctx.createBufferSource = () => {
    const source = makeSource();
    sources++;
    source.onended = () => ended++;
    const start = source.start.bind(source);
    source.start = (...args) => {
      for (const x of source.buffer.getChannelData(0)) rawPeak = Math.max(rawPeak, Math.abs(x));
      start(...args);
    };
    return source;
  };
  const oscillator = ctx.createOscillator.bind(ctx);
  ctx.createOscillator = () => {
    const node = oscillator();
    node.onended = () => tones.push(node.frequency.value);
    return node;
  };

  gm.S.ma = true;
  sfx('mine', 'iron');
  sfx('breakOre', 'ice');
  if (sources) throw Error('Muted mining scheduled audio');
  gm.S.ma = false;
  sfx('ice'); // Both kinds of cable still use the original three notes.

  const events = [];
  for (const ore of materials) {
    for (const name of ['mine', 'breakOre']) events.push([name, ore]);
  }
  const pauses = events.map((_, i) => ctx.suspend(.6 + i * .6));
  const overlap = ctx.suspend(10);
  const rendered = ctx.startRendering();
  for (const [i, event] of events.entries()) {
    await pauses[i];
    sfx(...event);
    await ctx.resume();
  }
  await overlap;
  sfx('mine', 'iron');
  sfx('breakOre', 'iron');
  await ctx.resume();
  const data = (await rendered).getChannelData(0);
  const peak = samples => samples.reduce((v, x) => Math.max(v, Math.abs(x)), 0);
  for (const [i, event] of events.entries()) {
    const start = Math.round((.6 + i * .6) * rate);
    if (!(peak(data.subarray(start, start + .45 * rate)) > .001)) throw Error('Silent ' + event);
  }
  return { sources, ended, expected: events.length + 2, rawPeak, peak: peak(data), tail: peak(data.slice(-rate)), tones };
}

try {
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  // Keep the game loop from starting unrelated machine sounds.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0' });
  await cdp('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    const ready = await cdp('Runtime.evaluate', { expression: "location.href === '" + url + "' && document.readyState !== 'loading'" });
    if (ready.result?.result.value) break;
    if (i === 99) throw Error('Game did not load');
  }
  const { result } = await cdp('Runtime.evaluate', {
    expression: '(' + checkAudio + ')()', awaitPromise: true, returnByValue: true
  });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception.description);
  const stats = result.result.value;
  console.log(stats);
  assert.equal(stats.sources, stats.expected);
  assert.equal(stats.ended, stats.sources);
  assert(stats.rawPeak < 1 && stats.peak < 1);
  assert.equal(stats.tail, 0);
  assert.equal(stats.tones.length, 3);
  assert(stats.tones[0] >= 1050 * .94 && stats.tones[0] <= 1050 * 1.07);
  for (const [i, hz] of [1050, 1400, 1760].entries()) {
    assert(Math.abs(stats.tones[i] / hz - stats.tones[0] / 1050) < .0001);
  }
  assert.deepEqual(errors, []);
} finally {
  ws.close();
  browser.kill();
  server.close();
  await new Promise(resolve => setTimeout(resolve, 300));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
