// Run with node tests/mining-audio.mjs. Muted live intro, then offline rendering.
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

async function checkIntro() {
  const { gm } = await import('/js/state.js');
  const { pauseOn } = await import('/js/pause.js');
  const { vol, sfx } = await import('/js/audio.js');
  const { catchUp } = await import('/js/sim.js');
  const click = selector => document.querySelector(selector).click();
  const start = slot => {
    click('[data-m="view:new"]');
    document.querySelector('[data-m="rep:' + slot + '"]')?.click();
    click('[data-m="new:' + slot + '"]');
  };
  const until = async condition => {
    const deadline = performance.now() + 3000;
    while (!condition()) {
      if (performance.now() > deadline) throw Error('Timed out waiting for ' + condition);
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  };
  await until(() => gm.menuShown);
  start(1);
  const ac = gm.AC, resume = ac.resume.bind(ac);
  await until(() => ac.state === 'running' && gm.intro > 2.3);
  const quit = async () => {
    pauseOn();
    click('[data-p="quit"]');
    await until(() => gm.menuShown && ac.state === 'suspended');
  };
  await quit();
  const rockets = [];
  let doors = 0;
  const original = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(...args) {
    if (this.buffer?.sampleRate === 24000 && this.buffer.duration === .402) doors++;
    if (this.buffer?.sampleRate === 24000 && this.buffer.duration === 2.2)
      rockets.push([gm.slot, gm.intro, ac.state]);
    return original.apply(this, args);
  };
  for (const delay of [0, 3, 8, 15]) {
    // Keep the real context suspended until several game frames have elapsed.
    if (delay) ac.resume = () => {};
    start(2);
    if (delay) {
      await until(() => gm.intro >= delay / 60);
      sfx('door');
      if (rockets.length) throw Error('Suspended rocket');
      await resume();
    }
    await until(() => ac.state === 'running');
    const at = gm.intro;
    await until(() => gm.intro >= at + .2);
    if (doors) throw Error('Suspended door sound replayed');
    if (rockets.length !== 1 || rockets[0][0] !== 2 || rockets[0][1] > at + .11 ||
        rockets[0][2] !== 'running') throw Error('Expected one timely intro rocket: ' + JSON.stringify(rockets));
    await quit();
    rockets.length = 0;
  }
  // Keep controlling resume for every cancellation, including visibility changes.
  for (const cancel of ['mute', 'volume', 'hidden', 'skip', 'away', 'menu', 'farm', 'late']) {
    start(2);
    await until(() => gm.intro > 0);
    if (cancel === 'mute') { gm.S.ma = 1; vol(); gm.S.ma = 0; vol(); }
    if (cancel === 'volume') { gm.S.sv = 0; vol(); gm.S.sv = .7; vol(); }
    if (cancel === 'hidden') {
      Object.defineProperty(document, 'hidden', { value:true, configurable:true });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    }
    if (cancel === 'skip') gm.S.landed = 1;
    if (cancel === 'away') catchUp(1);
    if (cancel === 'menu' || cancel === 'farm') await quit();
    if (cancel === 'farm') start(3);
    if (cancel === 'late') gm.intro = 4;
    await resume();
    await new Promise(resolve => setTimeout(resolve, 250));
    if (rockets.length !== Number(cancel === 'farm') || rockets.some(([slot]) => slot !== 3))
      throw Error('Stale rocket after ' + cancel + JSON.stringify(rockets));
    if (gm.started) await quit();
    else await ac.suspend();
    rockets.length = 0;
  }
}

async function checkScore() {
  const { gm } = await import('/js/state.js');
  const { P } = await import('/js/sim.js');
  const { makeShapes } = await import('/js/rooms.js');
  const { audio, schedule, DECKS, TRACKS, vol } = await import('/js/audio.js');
  const rate = 16000, ctx = new OfflineAudioContext(2, rate * 90, rate);
  // Drive the real lookahead timer with a virtual clock, then render its graph.
  let time = 0, running = true, voices = 0, ended = 0;
  const clock = new Proxy(ctx, { get(target, key) {
    if (key === 'currentTime') return time;
    if (key === 'state') return running ? 'running' : 'suspended';
    const value = target[key];
    return typeof value === 'function' ? value.bind(target) : value;
  } });
  const create = ctx.createOscillator.bind(ctx);
  ctx.createOscillator = () => {
    const o = create();
    voices++;
    o.onended = () => ended++;
    return o;
  };
  window.AudioContext = function() { return clock; };
  window.setInterval = () => 0;
  gm.S = { mv:.6, sv:.7, t:30 };
  gm.SH = makeShapes([[0,0]], new Set());
  gm.LK = { ex:80, ey:108, dx:1, dy:0 };
  P.y = 108;
  audio();
  let frozen;
  for (let tick = 0; tick < 800; tick++) {
    time = tick * .09;
    P.x = tick < 120 || tick >= 500 ? 52 : tick < 150 ? 85 : 160;
    if (tick === 300 || tick === 350) { gm.S.mm = tick === 300; vol(); }
    if (tick === 400) gm.S.t = 0;
    running = tick < 600 || tick >= 610;
    if (tick === 600) frozen = voices;
    schedule();
    if (!running && voices !== frozen) throw Error('Scheduled while suspended');
    if (gm.musicOut !== (tick >= 150 && tick < 500)) throw Error('Airlock crossfade');
    if (tick === 250) frozen = DECKS.in.next;
    if (tick === 290 && DECKS.in.next !== frozen) throw Error('Silent deck still playing');
    if (tick === 1) {
      // Exercise a real handoff without waiting for the whole first piece.
      const d = DECKS.in, old = d.i;
      d.step = (TRACKS.in[old].meter || 8) * 32 - 1;
      d.next = time + .1;
      schedule();
      if (d.i === old || d.step !== 0 || d.next < time + 1) throw Error('Track handoff');
    }
  }
  const b = await ctx.startRendering();
  await new Promise(resolve => setTimeout(resolve, 50));
  const samples = b.getChannelData(0);
  function peak(start, end) {
    let max = 0;
    for (let i = start * rate; i < end * rate; i++) max = Math.max(max, Math.abs(samples[i]));
    return max;
  }
  if (!(peak(3,10) > .005 && peak(21,26) > .005 && peak(28,31) < .00001 &&
        peak(35,42) > .005 && peak(50,65) > .005 && peak(0,90) < .5))
    throw Error('Unexpected music level or mute');
  if (voices < 100 || voices !== ended) throw Error('Music cleanup ' + ended + '/' + voices);
  return { voices, ended, peak:peak(0,90) };
}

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
  // Cable seating is checked with the other cached gestures below.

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

async function checkMovement() {
  const { gm } = await import('/js/state.js');
  const { fresh } = await import('/js/save.js');
  const { MI } = await import('/js/guide.js');
  const { P } = await import('/js/sim.js');
  const { sfx } = await import('/js/audio.js');
  const { cv } = await import('/js/core.js');
  const rate = 48000, ctx = new OfflineAudioContext(1, rate, rate);
  Object.assign(gm, { S: {...fresh(), map:42, mi:MI.length, landed:1, stepped:1}, started:true, paused:false,
    away:false, camX:800, camY:600, VW:300, VH:200, AC:ctx, sfxG:ctx.createGain() });
  gm.sfxG.connect(ctx.destination);
  // The game sees a live clock while the offline renderer waits between inputs.
  const resume = ctx.resume.bind(ctx);
  ctx.resume = () => {};
  Object.defineProperty(ctx, 'state', { value:'running', writable:true });
  const buffers = [];
  let ended = 0, tones = 0;
  const make = ctx.createBufferSource.bind(ctx), osc = ctx.createOscillator.bind(ctx);
  ctx.createBufferSource = () => {
    const node = make();
    buffers.push(node);
    node.addEventListener('ended', () => ended++);
    return node;
  };
  ctx.createOscillator = () => { tones++; return osc(); };
  for (const [obj, key, off] of [[gm.S,'ma',1],[gm.S,'sv',0],[gm,'paused',true],
    [gm,'away',true],[gm,'started',false],[ctx,'state','suspended']]) {
    const old = obj[key]; obj[key] = off; sfx('move'); obj[key] = old;
  }
  if (buffers.length || tones) throw Error('Movement gate');
  const r = cv.getBoundingClientRect();
  const { newTerrain } = await import('/js/terrain.js');
  const { pick } = await import('/js/input.js');
  const { solidAt } = await import('/js/world.js');
  newTerrain();
  for (const x of [950, 950 + 12 * gm.VW / r.width]) {
    if (pick(x, 700) || solidAt(x, 700)) throw Error('Movement fixture needs clear ground at ' + x);
  }
  function press(pointerType, dx) {
    for (const type of ['pointerdown','pointerup']) cv.dispatchEvent(new PointerEvent(type, {
      bubbles:true, pointerType, pointerId:4, clientX:r.left+r.width/2+dx, clientY:r.top+r.height/2
    }));
  }
  const waits = [.15,.3,.45,.6].map(t => ctx.suspend(t));
  const render = ctx.startRendering();
  for (const [i, wait] of waits.entries()) {
    await wait;
    press(i%2 ? 'touch' : 'mouse', 0);
    press('mouse', 0);
    press('mouse', 12);
    if (P.queue.length!==1 || P.queue[0].k!=='go' || !(P.queue[0].x>950) ||
        buffers.length!==i+1 || tones) throw Error('Unexpected destination or stacked feedback '+JSON.stringify([P.queue,buffers.length,tones]));
    if (i && buffers[i].buffer===buffers[i-1].buffer) throw Error('Repeated take');
    await resume();
  }
  const data = (await render).getChannelData(0);
  const peak = a => a.reduce((p,v) => Math.max(p,Math.abs(v)),0);
  for (const t of [.15,.3,.45,.6]) {
    const p = peak(data.slice((t-.005)*rate,(t+.085)*rate));
    if (!(p>.035 && p<.04) || peak(data.slice((t+.09)*rate,(t+.14)*rate))) throw Error('Movement level or tail');
  }
  await new Promise(resolve => setTimeout(resolve, 50));
  if (ended!==4) throw Error('Movement sources still active');

  return { ended, peak:peak(data) };
}

async function checkControls(work) {
  const { gm } = await import('/js/state.js');
  const { sfx } = await import('/js/audio.js');
  const { addTask, spend, payout } = await import('/js/sim.js');
  const { no, doX } = await import('/js/ui.js');
  const { benchEvent } = await import('/js/bench.js');
  const rate=48000, ctx=new OfflineAudioContext(1,rate*2,rate);
  gm.AC=ctx;
  gm.sfxG=ctx.createGain();
  gm.sfxG.connect(ctx.destination);
  Object.defineProperty(ctx,'state',{value:'running',writable:true});
  const nodes=[], make=ctx.createBufferSource.bind(ctx);
  let ended=0;
  ctx.createBufferSource=()=>{
    const node=make();
    nodes.push(node);
    node.addEventListener('ended',()=>ended++);
    return node;
  };
  ctx.createOscillator=()=>{throw Error('Unexpected UI oscillator');};
  const keys=work ? ['plant','pick','water','ice','pedal','brush'] : ['tap','switch','buy','drop','spend','tink','no'];
  for(const [obj,key,off] of [[gm.S,'ma',1],[gm.S,'sv',0],[gm,'away',true],[ctx,'state','suspended']]){
    const old=obj[key];obj[key]=off;keys.forEach(k=>sfx(k));obj[key]=old;
  }
  if(nodes.length)throw Error('Muted controls');
  const waits=[.1,.4,.7,1].map(t=>ctx.suspend(t)), render=ctx.startRendering();
  for(const [i,w] of waits.entries()){
    await w;
    if(work){
      for(let j=0;j<100;j++)for(const k of keys)sfx(k);
      if(nodes.length!==6*(i+1))throw Error('Work burst voice count');
      const lengths=nodes.slice(-6).map(n=>Math.round(n.buffer.duration*1000));
      if(lengths.join()!=='214,195,288,182,166,242')throw Error('Work routing '+lengths);
      await ctx.resume();
      continue;
    }
    if(!i){
      addTask({k:'lab'});
      benchEvent('swap');
      benchEvent('install');
      gm.S.bag.ironbar=1;
      doX('shall');
      spend(5,900,700);
      const media=window.matchMedia;
      window.matchMedia=()=>({matches:true}); // Reduced motion credits land immediately.
      try { payout(5); } finally { window.matchMedia=media; }
      if(nodes.length!==6 || gm.S.bag.ironbar)throw Error('Action, bench, transfer or credit trigger');
    }
    for(let j=0;j<100;j++)for(const k of keys.slice(0,-1))sfx(k);
    no('Blocked');
    for(let j=0;j<100;j++)sfx('no');
    if(nodes.length!==7*(i+1))throw Error('Burst voice count');
    const durations=nodes.slice(-7).map(n=>Math.round(n.buffer.duration*1000));
    if(durations.join()!=='55,95,228,136,128,90,204')throw Error('Routing '+durations);
    await ctx.resume();
  }
  const data=(await render).getChannelData(0);
  await new Promise(r=>setTimeout(r,50));
  const peak=a=>a.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
  const levels=nodes.map(n=>peak(n.buffer.getChannelData(0)));
  if(ended!==keys.length*4 || new Set(nodes.map(n=>n.buffer)).size!==keys.length*3 || peak(data.slice(rate*1.3)))throw Error('Cleanup or cache');
  if(!(peak(data)<.65 && Math.min(...levels)>(work ? .02 : .04) && Math.max(...levels)<.135))throw Error('UI levels');
  if(!work)for(const n of nodes.filter((_,i)=>i%7===6)){
    if(peak(n.buffer.getChannelData(0).slice(.081*rate))<.07)throw Error('Weak second warning');
  }
  return {ended, peak:peak(data), levels:levels.slice(0,keys.length)};
}

async function checkWorld(){
  const {gm}=await import('/js/state.js'), {fresh}=await import('/js/save.js');
  const {P}=await import('/js/sim.js'), W=await import('/js/world.js');
  gm.S=fresh();
  Object.assign(gm,{started:true,paused:false,away:false,lampsOff:false,buggyV:90});
  Object.assign(gm.S,{sv:1,ma:false,air:1,rooms:[[0,0],[0,1],[1,1],[2,1],[3,1]],ice:6,melt:.7,pipes:[['wtank','melt']],job:{}});
  gm.S.up.printer=1;
  gm.S.sw.melt=1;
  delete gm.S.off.melt;
  delete gm.S.off.wtank;
  W.remap();
  Object.assign(P,{x:71,y:169});
  const {sfx,printerSound,melterSound}=await import('/js/audio.js');
  const rate=48000, ctx=new OfflineAudioContext(1,rate*4,rate);
  gm.AC=ctx;
  gm.sfxG=ctx.createGain();
  gm.sfxG.gain.value=.7;
  gm.sfxG.connect(ctx.destination);
  gm.noiseB=ctx.createBuffer(1,2*rate,rate);
  const noise=gm.noiseB.getChannelData(0);
  for(let i=0;i<noise.length;i++)noise[i]=Math.random()*2-1;
  Object.defineProperty(ctx,'state',{value:'running',writable:true});
  const nodes=[], peak=data=>data.reduce((p,x)=>Math.max(p,Math.abs(x)),0);
  let ended=0, disconnected=0;
  for(const method of ['createBufferSource','createOscillator']){
    const make=ctx[method].bind(ctx);
    ctx[method]=()=>{
      const node=make(), disconnect=node.disconnect.bind(node);
      node.disconnect=()=>{disconnected++;disconnect();};
      nodes.push(node);
      node.addEventListener('ended',()=>ended++);
      return node;
    };
  }
  const keys=['zip','helmet','door','motor','rocket','fall','impact','meow'];
  const machines=()=>{printerSound();melterSound();};
  const burst=()=>{keys.forEach(k=>sfx(k));sfx('coin');machines();};
  for(const [obj,key,off] of [[gm.S,'ma',1],[gm.S,'sv',0],[gm,'paused',true],
    [gm,'away',true],[ctx,'state','suspended']]){
    const old=obj[key];obj[key]=off;burst();obj[key]=old;
  }
  Object.defineProperty(document,'hidden',{value:true,configurable:true});
  burst();
  delete document.hidden;
  for(const [obj,key,off] of [[gm.S,'air',.49],[P,'x',800],[gm,'lampsOff',true],[gm,'started',false]]){
    const old=obj[key];obj[key]=off;machines();obj[key]=old;
  }
  gm.S.pipes=[];melterSound();gm.S.pipes=[['wtank','melt']];
  gm.S.tankw.wtank=12;melterSound();gm.S.tankw.wtank=0;
  if(nodes.length)throw Error('Inactive effects started');
  for(let i=0;i<100;i++)burst();
  if(nodes.length!==10||nodes[3].playbackRate.value<=1)throw Error('World burst or motor speed');
  const levels=nodes.map(n=>peak(n.buffer.getChannelData(0)));
  if(levels.some(v=>!(v>.02&&v<.28)))throw Error('World levels');
  for(let i=0;i<100;i++){gm.S.melt=i%2;melterSound();sfx('heart');sfx('air');sfx('thud');sfx('step');}
  if(nodes.length!==20)throw Error('Drain or warning burst '+nodes.length);
  const pause=ctx.suspend(.18),done=ctx.startRendering();
  await pause;
  if(!(gm.priG.gain.value>gm.melG.gain.value&&gm.melG.gain.value>0))throw Error('Distance');
  gm.paused=true;machines();
  await ctx.resume();
  const data=(await done).getChannelData(0);
  await new Promise(r=>setTimeout(r,80));
  if(ended!==nodes.length||disconnected!==11||peak(data.slice(-rate))!==0||
    !(peak(data)>.16&&peak(data)<1))throw Error('Cleanup or mix '+[ended,disconnected,peak(data)]);
  return {ended,disconnected,levels,peak:peak(data)};
}

async function loadGame() {
  await cdp('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    const ready = await cdp('Runtime.evaluate', { expression: "location.href === '" + url + "' && document.readyState !== 'loading'" });
    if (ready.result?.result.value) break;
    if (i === 99) throw Error('Game did not load');
  }
}

try {
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await loadGame();
  const intro = await cdp('Runtime.evaluate', {
    expression: '(' + checkIntro + ')()', userGesture:true, awaitPromise:true, returnByValue:true
  });
  if (intro.result.exceptionDetails) throw Error(intro.result.exceptionDetails.exception.description);
  console.log('Intro passed');
  await cdp('Page.navigate', { url:'about:blank' });
  // Keep the game loop from starting unrelated machine sounds.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestAnimationFrame = () => 0' });
  await loadGame();
  const score = await cdp('Runtime.evaluate', {
    expression: '(' + checkScore + ')()', awaitPromise:true, returnByValue:true
  });
  if (score.result.exceptionDetails) throw Error(score.result.exceptionDetails.exception.description);
  console.log('Music', score.result.result.value);
  await loadGame();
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
  assert.deepEqual(stats.tones, []);
  const move = await cdp('Runtime.evaluate', {
    expression: '(' + checkMovement + ')()', awaitPromise: true, returnByValue: true
  });
  if (move.result.exceptionDetails) throw Error(move.result.exceptionDetails.exception.description);
  console.log('Movement', move.result.result.value);
  const controls = await cdp('Runtime.evaluate', {
    expression: '(' + checkControls + ')()', awaitPromise: true, returnByValue: true
  });
  if (controls.result.exceptionDetails) throw Error(controls.result.exceptionDetails.exception.description);
  console.log('Controls', controls.result.result.value);
  const work = await cdp('Runtime.evaluate', {
    expression: '(' + checkControls + ')(true)', awaitPromise: true, returnByValue: true
  });
  if (work.result.exceptionDetails) throw Error(work.result.exceptionDetails.exception.description);
  console.log('Work', work.result.result.value);
  const world = await cdp('Runtime.evaluate', {
    expression: '(' + checkWorld + ')()', awaitPromise: true, returnByValue: true
  });
  if (world.result.exceptionDetails) throw Error(world.result.exceptionDetails.exception.description);
  console.log('World', world.result.result.value);
  assert.deepEqual(errors, []);
} finally {
  ws.close();
  browser.kill();
  server.close();
  await new Promise(resolve => setTimeout(resolve, 300));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
