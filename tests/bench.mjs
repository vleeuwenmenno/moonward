// Research bench checks in headless Chromium: the basic and the advanced bench, the AI computer, its power, saves, time away and the window.
// node tests/bench.mjs [screenshot folder]
import http from 'node:http';
import { energyText } from '../game/js/units.js';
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
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, JSON.parse(JSON.stringify(want))); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#treebox');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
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

// what every project needs besides Computing; the benches change none of that
const NEEDS = { locker: [], vault: ['locker'], silo: ['vault'], beds: [], herbs: ['beds'], glight: ['potato'], potato: ['beds'], carrot: ['potato'], wheat: ['potato'], kitchen: ['strawberry'], drip: ['potato'], drip2: ['drip'], wrecycle: ['watertray'], strawberry: ['potato'], tomato: ['potato'], grapes: ['tomato', 'strawberry'], gshelf: ['glight'], watertray: ['drip', 'grinder'], compost: ['potato'], collectSeeds: ['potato'], breeding: ['collectSeeds', 'compost'], picker: ['potato', 'hatch'], sower: ['picker'], farmpc: ['farmcart'], farmcart: ['sower', 'bigdome'], green: ['strawberry'], bigdome: ['green', 'shapes', 'drip'], apple: ['bigdome'], gas: [], electro: ['gas'], fuelcell: ['electro'], gasmix: ['electro'], gasfurnace: ['gasmix'], alloys: ['gasfurnace'], cryo: ['alloys'], insul: ['cryo'], autop: ['factory'], factory: ['grinder'], grinder: [], press: ['grinder'], centrifuge: ['press'], airtank: [], ipick: [], bike: [], bat2: [], solar2: [], brush: ['solar2'], rtg: ['centrifuge', 'bat2'], rtg2: ['rtg'], miner: [], hatch: ['miner'], routes: ['hatch'], sorting: ['routes'], orerig: ['hatch'], under: ['routes'], belt2: ['hatch'], belt3: ['belt2'], belt4: ['belt3'], pad: [], cargo: ['pad'], hop2: ['cargo'], window: [], tube: [], shapes: ['tube'], floors: [], beacon: [], screens: ['pad'], garage: ['beacon', 'bat2'], digital: ['silo', 'sorting', 'press'], dataio: ['digital'], dlink: ['dataio'], asks: ['dlink'], stock: ['asks'], density4: ['digital'], density16: ['density4', 'centrifuge'], density64: ['density16'] };
const N = `const B=await import('/js/bench.js'),R=await import('/js/tree.js'),W=await import('/js/world.js');`;
// one powered room with a bench and a printer, the astronaut at the bench
const farm = more => ev(N + `U.panel(null);gm.arr=false;gm.wire=null;for(const k in W.ITEMS)S.off[k]=1;Object.assign(S,{up:{lab:1,printer:1},aiSide:'right',tech:{},res:null,bag:{},mat:{},out:{},inv:[],matInv:[],outInv:[],objs:[],wires:[],pipes:[],salv:[],job:null,loop:null,rooms:[[6,4],[7,4]],bar:1,air:1,setbar:.5,lockOff:1,t:D.DAY+40,ice:0,water:0,heat:0});S.off.lab=S.off.print=0;S.pos.lab=[440,316];S.pos.print=[384,316];W.applyPos();W.remap();W.relayout();S.core=S.power=20;gm.cut=false;gm.genOn=false;gm.S.setbar=.5;
  M.P.x=450;M.P.y=338;M.P.in=null;M.P.lock=null;M.P.path=[];M.P.queue=[];M.P.cur=null;W.unstick(M.P);gm.oxy=90;gm.fade=0;const bat=(e=200)=>{S.objs.push({id:50,k:'bat',big:1,x:400,y:370,w:26,h:18,e,dust:0});S.wires=[['base','g50']];S.power=0;S.core=20;gm.HELD=null;W.relayout();},all=()=>S.up.aicomp?1+D.made('aicomp'):D.made('aicomp'),sim=s=>{for(let i=0;i<Math.round(s*20);i++)M.sim(.05);},known=l=>{for(const i of l)S.tech[i]=1;};${more}`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---- the tree itself. This comes first: the layout is made once
  const lay = `const R=await import('/js/tree.js'),l=R.layout(),ids=Object.keys(D.TECH);`;
  ok('every project keeps what it needed', await ev(`const o={};for(const k in D.TECH)if(k!=='computing')o[k]=D.TECH[k][3];return o`), NEEDS);
  ok('Computing: Tier 2, nothing first, four field and four tech packs', await ev(`return [D.TECH.computing[0],D.TECH.computing[1],D.TECH.computing[3],D.costOf('computing'),D.gatesOf('aicomp'),D.RECIPES.find(r=>r[0]==='aicomp')[3]]`), ['Digital', 2, [], { sci1: 4, sci2: 4 }, ['computing'], [{ ironbar: 4, copperbar: 4, wafer: 6 }]]);
  ok('no project waits for a higher tier', await ev(`return Object.keys(D.TECH).filter(i=>D.TECH[i][3].some(n=>D.TECH[n][1]>D.TECH[i][1]))`), []);
  ok('every project stands in the columns of its tier', await ev(lay + `return ids.filter(i=>{const z=l.zones[D.TECH[i][1]-1];return l.at[i].x<z.x+10||l.at[i].x+60>z.to;})`), []);
  ok('the line runs right before Tier 3', await ev(lay + `return l.sep===l.zones[2].x&&ids.every(i=>D.TECH[i][1]<3?l.at[i].x+70<l.sep:l.at[i].x-20>l.sep)`));
  ok('the packs of every tier are the ones its projects cost', await ev(N + `return Object.keys(D.TECH).filter(i=>B.tierPacks(D.TECH[i][1]).join()!==Object.keys(D.costOf(i)).join())`), []);
  // from nothing: which projects can be paid with what can be made, and is the computer there in time?
  const reach = () => ev(`const T={},have=new Set(['iron','silicon','copper','quartz','titanium','uranium','ice','lettuce','ironbar','copperbar','wafer']);let ai=false,go=true,first=null;
    while(go){go=false;const add=k=>{if(!have.has(k)){have.add(k);go=true;}};for(const k of D.KEYS)if(T[k])add(k);for(const [id,,,c] of D.RECIPES){const g=D.gatesOf(id);if(id==='beds'||g.every(t=>T[t]))if(Object.keys(c[0]).every(k=>have.has(k)))add(id);}
      if(have.has('grinder'))for(const k of ['qsand','tipow','upow','glass'])add(k);if(have.has('press'))add('talloy');if(have.has('centrifuge')&&have.has('press'))add('pellet');if(!ai&&have.has('aicomp')){ai=go=true;first=Object.keys(T).filter(i=>D.TECH[i][1]>2);}
      for(const i in D.TECH)if(!T[i]&&D.TECH[i][3].every(n=>T[n])&&Object.keys(D.costOf(i)).every(k=>have.has(k))&&(D.TECH[i][1]<3||ai)){T[i]=1;go=true;}}
    return [Object.keys(D.TECH).filter(i=>!T[i]),ai,first]`);
  ok('everything can be reached from a new farm, and the computer before anything needs it', await reach(), [[], true, []]);

  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1`);
  // ---- the gate
  ok('a new farm has no computer and the right slot as its choice', await ev(`const f=V.fresh();return [f.aiSide,'aicomp' in f.up]`), ['right', false]);
  await farm(`known(['beds','potato','grinder','press']);S.bag={sci1:9,sci2:9,sci3:5};U.doX('res:centrifuge')`);
  ok('Tier 3 is refused on the basic bench and costs nothing', await ev(`return [S.res,S.bag]`), [null, { sci1: 9, sci2: 9, sci3: 5 }]);
  await ev(`U.panel('tech');U.hud()`); await sleep(60); await ev(`(await import('/js/tree.js')).treeZoom(.01)`); await click('.tn[data-t="centrifuge"]');
  ok('its popup explains the upgrade', await ev(`const e=document.querySelector('#techinfo');return [/advanced bench/.test(e.textContent),/Research Computing first/.test(e.textContent),e.querySelector('.go').disabled,/30 kW/.test(e.textContent),/Tier 3/.test(e.textContent),document.querySelector('.tn[data-t="centrifuge"]').classList.contains('bench')]`), [true, true, true, true, true, true]);
  await shot('bench-locked');
  await click('#techinfo [data-x="bench:open"]'); ok('and leads to the bench', await ev(`const e=document.querySelector('#benchbox');return [e.classList.contains('on'),[...e.querySelectorAll('.bslot')].map(b=>b.disabled),document.querySelector('#techinfo').classList.contains('on')]`), [true, [true, true], false]);
  await click('#benchbox [data-t="computing"]'); ok('and from there to Computing', await ev(`return [gm.tsel,document.querySelector('#benchbox').classList.contains('on'),document.querySelector('#techinfo .go').disabled]`), ['computing', false, false]);
  await click('#techinfo .go');
  ok('Tier 2 runs on the basic bench at 9 kW', await ev(`M.sim(.05);U.hud();return [S.res.id,S.res.ai,S.bag.sci1,S.bag.sci2,Math.round(gm.draws.lab*6000)/100]`), ['computing', undefined, 5, 5, 9]);
  ok('32 seconds, then nothing is used', await ev(`let n=1;while(S.res&&n<999){M.sim(.05);n++;}M.sim(.05);return [Math.abs(n/20-32)<.6,S.tech.computing,gm.draws.lab??0]`), [true, 1, 0]);

  // ---- print, carry, install, change sides
  await ev(`U.panel(null);S.mat={ironbar:9,copperbar:9,wafer:9};S.power=20;S.objs=[];gm.st='base';const X=await import('/js/machines.js');M.craft('aicomp',3);for(let i=0;i<9999&&S.job;i++){S.power=20;M.sim(.05);}`);
  ok('one is printed, for its price', await ev(`return [S.out.aicomp,${some('S.mat')}]`), [1, { ironbar: 5, copperbar: 5, wafer: 3 }]);
  ok('and there is never a second one', await ev(`M.craft('aicomp');return [S.job,D.lvl('aicomp'),D.canPlace('aicomp'),D.keeps('aicomp'),D.maxN('aicomp','bag'),D.cellsOf('aicomp')]`), [null, 1, true, true, 1, 1]);
  await ev(`M.P.x=392;M.P.y=338;S.bar=S.air=1;U.panel('craft')`); await shift(inBox('out', 'AI computer')); ok('it goes into the backpack', await ev(`return [S.bag.aicomp,S.out.aicomp||0]`), [1, 0]);
  await ev(`U.panel(null);M.P.x=420;M.P.y=338;S.bar=S.air=1;U.panel('build')`); await click('#build [data-place="aicomp"]');
  await ev(`S.bar=S.air=1;for(let i=0;i<200&&!U.isOn('tech');i++)M.update(.05);U.hud()`); await sleep(60);
  ok('Install walks to the bench and shows the two slots', await ev(`return [U.isOn('tech'),document.querySelector('#benchbox').classList.contains('on'),[...document.querySelectorAll('.bslot')].map(b=>b.disabled),S.bag.aicomp]`), [true, true, [false, false], 1]);
  await shot('bench-slots');
  const foot = await ev(`const W=await import('/js/world.js');return {...W.LAB}`);
  await click('[data-x="bench:left"]'); ok('left: installed, and gone from the backpack', await ev(`return [S.up.aicomp,S.aiSide,S.bag.aicomp??0,D.made('aicomp')]`), [1, 'left', 0, 0]);
  await click('[data-x="bench:right"]'); ok('to the right: still one, the other slot is free', await ev(`return [S.up.aicomp,S.aiSide,S.bag.aicomp??0,D.made('aicomp'),[...document.querySelectorAll('.bslot')].map(b=>b.classList.contains('on'))]`), [1, 'right', 0, 0, [false, true]]);
  ok('the bench is as big as before', await ev(`const W=await import('/js/world.js');return {...W.LAB}`), foot); await shot('bench-installed');
  ok('Escape closes the bench first', [await (async () => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); return ev(`return [document.querySelector('#benchbox').classList.contains('on'),U.isOn('tech')]`); })()], [[false, true]]);
  ok('a wrong side or a missing computer does nothing', await farm(`const r=[B.installAI('left'),B.installAI('up'),S.up.aicomp];S.bag.aicomp=1;r.push(B.installAI('middle'),S.bag.aicomp);S.up.lab=0;r.push(B.installAI('left'),S.bag.aicomp);return r`), [false, false, undefined, false, 1, false, 1]);
  await farm(`S.bag={aicomp:1};U.openMenu('lab')`); ok('the menu of the bench offers both slots', await ev(`return [...document.querySelectorAll('#ctx [data-cmd^="ai"]')].map(b=>b.dataset.cmd)`), ['aileft', 'airight']); await click('#ctx [data-cmd="aileft"]');
  await ev(`for(let i=0;i<200&&!S.up.aicomp;i++){S.bar=S.air=1;M.update(.05);}U.openMenu('lab')`); ok('and later the other side', await ev(`return [S.up.aicomp,S.aiSide,S.bag.aicomp??0,[...document.querySelectorAll('#ctx [data-cmd^="ai"]')].map(b=>b.dataset.cmd)]`), [1, 'left', 0, ['airight']]);

  // ---- power
  const kw = `const kw=()=>Math.round((gm.draws.lab||0)*6000)/100;`;
  ok('idle: no power with the computer installed', await farm(kw + `S.up.aicomp=1;M.sim(.05);return kw()`), 0);
  ok('Tier 1 stays at 3 kW with it', await farm(kw + `S.up.aicomp=1;S.bag={sci1:3};U.doX('res:grinder');M.sim(.05);return [kw(),S.res.ai]`), [3, undefined]);
  for (const [tier, id, base] of [[1, 'grinder', 12], [2, 'drip', 24], [2, 'tomato', 32], [3, 'centrifuge', 40], [3, 'grapes', 32], [4, 'rtg2', 40]]) for (const ai of tier > 2 ? [1] : [0, 1]) {
    const w = [0, 3, 9, 30, 45][tier], secs = ai && tier < 3 ? base / 1.25 : base;
    ok(`Tier ${tier}, ${id}${ai ? ' with' : ' without'} the computer: ${w} kW, ${secs} s, ${+(w * secs / 60).toFixed(2)} kWh`, await farm(kw + `if(${ai})S.up.aicomp=1;bat();known(D.TECH.${id}[3]);S.bag={sci1:9,sci2:9,sci3:9,sci4:9};B.startProject('${id}');const say=B.powerNote('${id}');M.sim(0);U.hud();const f=gm.FC.lab;let n=0,e=0,k=0;while(S.res&&n<9999){M.sim(.05);k=Math.max(k,kw());e+=gm.draws.lab*.05;n++;}M.sim(.05);return [k,Math.abs(n/20-${secs})<.11,Math.abs(e-${w * secs / 60})<.1,Math.abs(f-${secs})<.01,say.startsWith('Uses ${w} kW while studying, ${energyText(w * secs / 60)} to go'),kw(),S.tech.${id}]`), [w, true, true, true, true, 0, 1]);
  }
  ok('Tier 3 from the window: 30 kW, 40 seconds, 20 kWh, then nothing', await farm(kw + `S.up.aicomp=1;bat();known(['grinder','press']);S.bag={sci2:5,sci3:5};U.doX('res:centrifuge');const r=[S.res.ai,S.res.t,{...S.bag}];let n=0,e=0;while(S.res&&n<9999){M.sim(.05);e+=gm.draws.lab*.05;n++;if(n===1)r.push(kw());}M.sim(.05);return [...r,Math.round(n/20),Math.round(e*10)/10,kw(),S.tech.centrifuge]`), [1, 40, { sci2: 0, sci3: 0 }, 30, 40, 20, 0, 1]);
  ok('installing during a study speeds up the rest', await farm(`bat();S.res={id:'drip',t:24};sim(12);const a=S.res.t;S.bag.aicomp=1;B.installAI('left');sim(4);return [Math.abs(a-12)<.1,Math.abs(a-S.res.t-5)<.1,B.benchView().boost,B.benchView().hard]`), [true, true, true, false]);
  ok('the work in every project is as it was', await ev(N + `return Object.keys(D.TECH).filter(i=>B.studyTime(i)!==(D.TECH[i][1]>1?8:4)*D.TECH[i][2])`), []);
  ok('short of power: slower, the same energy, nothing lost', await farm(kw + `S.up.aicomp=1;S.power=S.core=8;gm.HELD=null;S.objs.push({id:51,k:'rtg',big:1,x:400,y:370,w:24,h:16,e:0,dust:0});S.wires=[['base','g51']];W.relayout();S.power=8;S.res={id:'rtg2',t:24,ai:1};let n=0,e=0,min=9;while(S.res&&n<9999){M.sim(.05);e+=gm.draws.lab*.05;min=Math.min(min,S.power);n++;}return [n/20>28,n/20<60,Math.abs(e-18)<.05,min>=5.95]`), [true, true, true, true]);
  ok('no power: it waits, keeps its progress and goes on later', await farm(kw + `S.up.aicomp=1;S.power=S.core=9;S.res={id:'rtg2',t:24,ai:1};sim(120);const a=S.res.t;sim(60);const r=[a>0&&a<24,Math.abs(a-S.res.t)<.2,gm.lampsOff,kw(),S.power>=5.5,B.labLeft()];S.power=S.core=20;sim(5);return [...r,S.res.t<a-3,S.res.ai]`), [true, true, true, 0, true, 'No power', true, 1]);
  // nothing makes power here: 20 kWh lasts far into the next day for the lights, but not half as long when the project never ended
  ok('the forecast ends with the project', await farm(`S.up.aicomp=1;S.res={id:'rtg',t:8,ai:1};M.sim(.05);U.hud();const r=[Math.abs(gm.FC.lab-S.res.t)<1e-9,gm.FC.off>D.DAY/2];S.res={id:'grinder',t:12};M.sim(.05);U.hud();return [...r,Math.abs(gm.FC.lab-S.res.t/1.25)<1e-9,gm.FC.off>D.DAY/2]`), [true, true, true, true]);
  const guess = await farm(`S.up.aicomp=1;S.objs.push({id:51,k:'rtg',big:1,x:400,y:370,w:24,h:16,e:0,dust:0});S.wires=[['base','g51']];W.relayout();S.power=11;S.res={id:'rtg2',t:40,ai:1};M.sim(.05);const f=M.forecast().lab;let n=0;while(S.res&&n<99999){M.sim(.05);n++;}return [f,n/20]`);
  console.log('     forecast', guess[0].toFixed(1), 's, real', guess[1], 's'); ok('and is right when power is short', Math.abs(guess[0] - guess[1]) < guess[1] * .08);
  ok('no end in sight is said, not guessed', await farm(`S.up.aicomp=1;S.power=S.core=6;S.res={id:'rtg',t:48,ai:1};M.sim(.05);return M.forecast().lab`), null);
  ok('the numbers in the windows', await farm(`S.up.aicomp=1;bat();S.res={id:'rtg2',t:12,ai:1};M.sim(.05);U.hud();const s=U.statsOf('lab').rows;U.panel('power');const p=[...document.querySelectorAll('#pinfo .item')].find(e=>/Research station/.test(e.textContent)).textContent;return [Object.fromEntries(s.map(([a,b])=>[a,b.replace(/<[^>]*>/g,'')])),/45 kW$/.test(p.trim()),/9 kWh to go/.test(p),B.powerNote('rtg2')]`), [{ Status: 'Studying, 12 min left', Bench: 'Advanced, all tiers', 'AI computer': 'Right slot', Uses: '45 kW', 'To go': '9 kWh', 'Tiers 1 and 2': '25% faster' }, true, true, 'Uses 45 kW while studying, 9 kWh to go.']);
  ok('before you start it warns about power', await farm(`S.up.aicomp=1;S.power=S.core=6;M.sim(.05);const a=B.powerNote('rtg');S.objs=[];bat();M.sim(.05);return [/not enough power/.test(a),B.powerNote('rtg')]`), [true, 'Uses 30 kW while studying, 24 kWh in total.']);

  // ---- picking up, moving, passing out
  ok('no pickup during a study', await farm(`S.up.aicomp=1;S.res={id:'grinder',t:9};return U.deconWhy('lab')`), 'Finish the research first');
  ok('no pickup without room for both', await farm(`S.up.aicomp=1;S.bag={iron:24};U.deconstruct('lab');return [S.up.lab,S.up.aicomp,S.bag]`), [1, 1, { iron: 24 }]);
  ok('pickup gives both back', await farm(`S.up.aicomp=1;S.bag={iron:16};U.deconstruct('lab');return [S.up.lab,'aicomp' in S.up,S.bag,all()]`), [0, false, { iron: 16, lab: 1, aicomp: 1 }, 1]);
  ok('without a bench it cannot be installed', await ev(`I.startPlace('aicomp');return S.bag.aicomp`), 1);
  ok('it stays when you pass out', await farm(`S.bag={aicomp:1,iron:3};M.faint();document.querySelector('#ok').click();return S.bag`), { aicomp: 1 });
  ok('a move keeps it in place, also when cancelled', await farm(`S.up.aicomp=1;S.aiSide='left';I.startMove('lab');W.LAB.x+=8;I.endMove(false);const a=[S.up.aicomp,S.aiSide,W.LAB.x];I.startMove('lab');W.LAB.x+=8;gm.arrD.ok=true;I.endMove(true);return [...a,S.up.aicomp,S.aiSide,all()]`), [1, 'left', 440, 1, 'left', 1]);
  ok('in a chest it still counts', await farm(`S.tech.computing=1;S.objs.push({id:60,k:'chest',x:0,y:0,w:16,h:10,items:{aicomp:1}});return [D.lvl('aicomp'),all()]`), [1, 1]);

  // ---- saves. An old farm is one without aiSide
  const old = `const old=o=>{const s=JSON.parse(JSON.stringify({...V.fresh(),...o}));delete s.aiSide;delete s.labWide;return s;},load=s=>V.merge(JSON.parse(JSON.stringify(s))),see=s=>[s.up.aicomp,s.aiSide,s.res];`;
  ok('old farm that knows Tier 2: installed', await ev(old + `return see(load(old({tech:{beds:1,potato:1,drip:1},up:{lab:1}})))`), [1, 'right', null]);
  ok('a study of version 1 of the computer keeps going, now for the power of its tier', await ev(N + old + `const one=(id,ai)=>{const s={...V.fresh(),tech:{beds:1},up:{lab:1,aicomp:1},res:{id,t:7.5,...ai}};delete s.labWide;const n=load(s),m=load(n);return [n.res,B.labKW(n.res),n.up.aicomp,JSON.stringify(n.res)===JSON.stringify(m.res)];};return [one('drip',{ai:1}),one('centrifuge',{ai:1}),one('grinder',{}),one('centrifuge',{}),one('computing',{})]`), [[{ id: 'drip', t: 7.5 }, 9, 1, true], [{ id: 'centrifuge', t: 7.5, ai: 1 }, 30, 1, true], [{ id: 'grinder', t: 7.5 }, 3, 1, true], [{ id: 'centrifuge', t: 7.5, old: 1 }, 3, 1, true], [{ id: 'computing', t: 7.5, old: 1 }, 3, 1, true]]);
  ok('a Tier 2 study of this version is not taken for an old one', await ev(N + old + `const s=load({...V.fresh(),up:{lab:1},res:{id:'drip',t:5}});return [s.res,B.labKW(s.res)]`), [{ id: 'drip', t: 5 }, 9]);
  ok('old farm studying Tier 3: installed, progress kept, 3 kW', await ev(N + old + `const s=load(old({tech:{beds:1},up:{lab:1},res:{id:'centrifuge',t:7.5}}));return [...see(s),B.labKW(s.res)]`), [1, 'right', { id: 'centrifuge', t: 7.5, old: 1 }, 3]);
  ok('old farm with only Tier 1: nothing', await ev(old + `return see(load(old({tech:{beds:1,grinder:1},up:{lab:1},res:{id:'press',t:5}})))`), [undefined, 'right', { id: 'press', t: 5 }]);
  ok('old farm whose bench is in the backpack gets it with the bench', await ev(old + `const s=load(old({tech:{drip:1},up:{lab:0},bag:{lab:1}}));return [s.up.aicomp,s.bag]`), [1, { lab: 1 }]);
  ok('loading twice changes nothing more', await ev(old + `const a=load(old({tech:{drip:1},up:{lab:1}})),b=load(a),c=load(b);return [see(b),JSON.stringify(b)===JSON.stringify(c)]`), [[1, 'right', null], true]);
  ok('a farm of this version never gets a free one', await ev(old + `const s=load({...V.fresh(),tech:{computing:1,drip:1},up:{lab:0},bag:{lab:1,aicomp:1}});return [see(s),s.bag]`), [[undefined, 'right', null], { lab: 1, aicomp: 1 }]);
  ok('side and running project come back; nonsense does not', await ev(old + `const s={...V.fresh(),up:{lab:1,aicomp:1},aiSide:'left',res:{id:'rtg',t:5,ai:1}},t={...V.fresh(),up:{lab:1,aicomp:0},aiSide:'up',res:{id:'grinder',t:5,ai:'x'}};return [see(load(s)),see(load(t))]`), [[1, 'left', { id: 'rtg', t: 5, ai: 1 }], [undefined, 'right', { id: 'grinder', t: 5 }]]);
  ok('an old study goes on at 3 kW and ends', await farm(kw + `S.up.aicomp=1;S.res={id:'rtg',t:2,old:1};M.sim(.05);const a=kw();sim(3);return [a,S.res,S.tech.rtg]`), [3, null, 1]);

  // ---- the size: 30 by 14, and 20 by 14 in an older farm without room for that. raise() loads the farm as it was saved before the change
  const G = N + `S.pos.lab=[428,316];W.applyPos();W.relayout();const raise=(m,n)=>{Object.assign(S.up,{aicomp:1});S.aiSide='left';S.res={id:'grinder',t:9};V.markPlace();if(n)n();const s=JSON.parse(JSON.stringify(S));delete s.labWide;if(m)m(s);gm.S=V.merge(s);gm.S.setbar=.5;M.resetActors();return gm.S;},size=()=>[W.LAB.x,W.LAB.y,W.LAB.w,W.LAB.h,gm.S.labWide],box=(x,y,k='chest',w=16,h=10)=>S.objs.push({id:S.nid++,k,x,y,w,h,items:{iron:3}});`;
  const grow = c => farm('').then(() => ev(G + c));
  ok('a new farm gets a wide bench', await ev(N + `const f=V.fresh();return [f.labWide,V.merge(JSON.parse(JSON.stringify(f))).labWide]`), [1, 1]);
  ok('set up from the backpack it is 30 by 14', await grow(`S.off.lab=1;S.up.lab=0;S.labWide=0;W.applyPos();S.bag={lab:1};W.relayout();I.startPlace('lab');const a=[gm.arr,W.LAB.w,W.LAB.h];I.endMove(true);return [...a,S.labWide,W.owned('lab'),W.fits('lab')]`), [true, 30, 14, 1, true, true]);
  ok('an old bench with room grows from its middle, and nothing else changes', await grow(`const a=JSON.stringify([S.tech,S.res,S.bag]);const s=raise();return [size(),s.pos.lab,s.up.aicomp,s.aiSide,s.res,W.fits('lab')]`), [[423, 316, 30, 14, 1], [423, 316], 1, 'left', { id: 'grinder', t: 9 }, true]);
  ok('one that never moved has no saved place, and grows too', await grow(`const s=raise(s=>{delete s.pos.lab;s.rooms=[[0,1],[1,1],[2,1],[3,1],[2,0],[3,0]];s.pos.print=[100,166];});return [size(),s.pos.lab]`), [[185, 166, 30, 14, 1], [185, 166]]);
  ok('loading it again changes nothing', await grow(`raise();const a=JSON.stringify(gm.S.pos);gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();return [size(),JSON.stringify(gm.S.pos)===a]`), [[423, 316, 30, 14, 1], true]);
  const kept = [428, 316, 20, 14, 0];
  for (const [what, code] of [
    ['a chest on the left', `raise(0,()=>box(410,318))`], ['a chest on the right', `raise(0,()=>box(450,318))`], ['a belt', `raise(0,()=>{S.belts['56,40']=0;})`], ['a loose crate', `raise(0,()=>S.salv.push({id:S.nid++,x:450,y:318,w:14,h:10,items:{iron:2}}))`],
    ['a machine', `raise(0,()=>{S.up.furnace=1;delete S.off.furnace;S.pos.furnace=[409,316];})`], ['a planter', `raise(0,()=>S.objs.push({id:S.nid++,k:'pot',x:450,y:320,w:8,h:8}))`]
  ]) ok('no room, ' + what + ': it stays as it was', await grow(`${code};const o=gm.S;return [size(),o.pos.lab,o.objs.map(q=>[q.x,q.y]).length,o.up.aicomp,o.res.id]`), [kept, [428, 316], /chest|planter/.test(what) ? 1 : 0, 1, 'grinder']);
  await ev(`S.up.furnace=0;S.off.furnace=1;S.belts={};S.salv=[];S.objs=[]`);
  ok('no room, a wall: it stays as it was', await grow(`raise(0,()=>{S.pos.lab=[362,316];for(let x=360;x<380;x++){S.pos.lab=[x,316];W.applyPos();W.LAB.w=20;if(W.fits('lab'))break;}});return [size()[2],size()[4],W.LAB.x===gm.S.pos.lab[0]]`), [20, 0, true]);
  // many crowded rooms: nothing moves, and no floor that could be reached gets cut off
  ok('in crowded rooms it only grows when all floor stays within reach', await grow(`let seed=7,bad=[],n=[0,0,0];const rnd=m=>(seed=(seed*48271)%2147483647)%m,base=JSON.stringify(S);
    for(let i=0;i<150;i++){const s=JSON.parse(base);s.objs=[];s.lockOff=i%2;s.lock=[6,4,'W'];s.pos.lab=[368+rnd(20)*4,308+rnd(10)*4];s.up.printer=0;s.off.print=1;s.labWide=0;s.me=null;gm.S=s;M.resetActors();if(!W.fits('lab'))continue;
      for(let j=0;j<14;j++){const o={id:100+j,k:'chest',x:364+rnd(24)*4,y:308+rnd(10)*4,w:16,h:10,items:{}};if(W.fitsOut(o))s.objs.push(o);}M.resetActors();W.rebuild();
      const old=JSON.stringify(s.objs),was=W.floorCells(),at=[W.LAB.x,W.LAB.y];s.labWide=2;W.applyPos();B.growBench();W.rebuild();const now=W.floorCells(),cut=[...was].filter(k=>!now.has(k)&&!(a=>a[0]*8+4>=W.LAB.x&&a[0]*8+4<W.LAB.x+30&&a[1]*8+4>=W.LAB.y&&a[1]*8+4<W.LAB.y+14)(k.split(',').map(Number)));
      if(JSON.stringify(s.objs)!==old)bad.push(i+' moved');if(s.labWide){n[0]++;if(cut.length)bad.push(i+' cut off');if(!W.fits('lab'))bad.push(i+' does not fit');}else{n[1]++;if(at[0]!==W.LAB.x||at[1]!==W.LAB.y||W.LAB.w!==20)bad.push(i+' changed');W.setBench(1);W.LAB.x-=5;if(W.fits('lab'))n[2]++;W.setBench(0);W.LAB.x+=5;W.rebuild();}}
    return [bad,n.every(q=>q>0)]`), [[], true]);
  await farm('');
  ok('a compact bench does everything: both slots, all tiers, move, cancel, save', await grow(`raise(0,()=>box(450,318));const s=gm.S;s.res=null;const r=[size()];r.push(B.installAI('right'),B.benchView().side,B.benchView().r===W.LAB);s.tech={grinder:1,press:1};s.bag={sci2:5,sci3:5};s.power=s.core=20;r.push(B.startProject('centrifuge'),s.res.ai);s.res=null;
    I.startMove('lab');W.LAB.x-=12;I.endMove(false);r.push(size());I.startMove('lab');W.LAB.x-=12;gm.arrD.ok=I.valid('lab');I.endMove(true);r.push(size());gm.S=V.merge(JSON.parse(JSON.stringify(s)));M.resetActors();r.push(size(),gm.S.up.aicomp,gm.S.aiSide);return r`), [kept, true, 'right', true, true, 1, kept, [416, 316, 20, 14, 0], [416, 316, 20, 14, 0], 1, 'right']);
  ok('picked up and set up again it is wide', await ev(N + `const s=gm.S;s.objs=[];s.bag={};W.relayout();U.deconstruct('lab');I.startPlace('lab');I.endMove(true);return [W.LAB.w,s.labWide,s.bag.lab,s.bag.aicomp]`), [30, 1, 0, 1]);
  // a compact bench, carried in a full farm: chests everywhere else leave room for 20 by 14 only where it stood
  const carry = `raise(0,()=>{box(450,318);box(410,318);});gm.S.res=null;gm.S.bag={};U.deconstruct('lab');const real=[];{const s=gm.S;for(let y=304;y<360;y+=4)for(let x=364;x<448+56;x+=4){const o={id:s.nid,k:'chest',x,y,w:16,h:10,items:{}};if(o.x<449&&o.x+16>427&&o.y<331&&o.y+10>315)continue;if(W.fitsOut(o)){s.nid++;s.objs.push(o);real.push(o);W.relayout();}}}`;
  const bag = `[gm.S.bag.lab||0,gm.S.bag.aicomp||0,gm.S.up.aicomp||0,W.owned('lab'),gm.S.labWide]`;
  const again = `gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();`;
  ok('crowded farm: a compact bench goes back where it stood, with its computer', await grow(carry + `const r=[real.length>0,${bag}];W.setBench(1);S.up.lab=1;r.push(W.findSpot('lab'));W.setBench(0);gm.S.pos.lab=[428,316];W.applyPos();${again}r.push(${bag});I.startPlace('lab');r.push(gm.arr,size());I.endMove(true);r.push(size(),${bag});${again}r.push(size(),gm.S.bag.aicomp);r.push(B.installAI('left'),${bag});return r`),
    [true, [1, 1, 0, false, 0], false, [1, 1, 0, false, 0], true, kept, kept, [0, 1, 0, true, 0], kept, 1, true, [0, 0, 1, true, 0]]);
  ok('cancelled, saved and tried again it is still compact', await grow(carry + `const r=[];for(let i=0;i<2;i++){I.startPlace('lab');I.endMove(false);r.push(${bag},gm.S.pos.lab);${again}r.push(${bag});}I.startPlace('lab');I.endMove(true);r.push(size());return r`),
    [...Array(2).fill([[1, 1, 0, false, 0], [428, 316], [1, 1, 0, false, 0]]).flat(), kept]);
  ok('with room a compact bench is set up wide; cancelled it is compact in its old place again', await grow(`raise(0,()=>box(450,318));const s=gm.S;s.res=null;s.bag={};U.deconstruct('lab');s.objs=[];W.relayout();const r=[];I.startPlace('lab');r.push(W.LAB.w,s.labWide);I.dragItem(W.LAB.x-8,W.LAB.y);I.endMove(false);r.push(${bag},s.pos.lab,W.LAB.w);I.startPlace('lab');I.endMove(true);r.push(W.LAB.w,${bag});return r`),
    [30, 1, [1, 1, 0, false, 0], [428, 316], 20, 30, [0, 1, 0, true, 1]]);
  ok('no room at all: nothing changes', await grow(carry + `gm.S.objs.push({id:gm.S.nid++,k:'chest',x:430,y:318,w:16,h:10,items:{}});W.relayout();I.startPlace('lab');return [gm.arr,${bag},gm.S.pos.lab]`), [false, [1, 1, 0, false, 0], [428, 316]]);
  ok('a new bench never goes up compact, and a newly printed one is wide', await grow(carry + `gm.S.labWide=1;W.applyPos();I.startPlace('lab');const r=[gm.arr,${bag}];gm.S.labWide=0;gm.S.bag={};const P=await import('/js/machines.js');gm.S.job=null;gm.S.mat={ironbar:64,wafer:64,copperbar:64};r.push(P.startPrint(gm.S,P.printRecipe('lab')),gm.S.labWide);gm.S.job=null;gm.S.mat={};return r`), [false, [1, 1, 0, false, 1], true, 1]);
  ok('a wide bench moves, cancels and saves the same way', await grow(`raise();gm.S.res=null;const r=[];I.startMove('lab');W.LAB.x-=8;I.endMove(false);r.push(size());I.startMove('lab');W.LAB.x-=8;gm.arrD.ok=I.valid('lab');const mid=JSON.parse(JSON.stringify(gm.S)).pos.lab;I.endMove(true);r.push(mid,size());gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();r.push(size());return r`), [[423, 316, 30, 14, 1], [423, 316], [415, 316, 30, 14, 1], [415, 316, 30, 14, 1]]);
  ok('the view gives the real ground with a bay at each end, and all of it can be clicked', await grow(`const f=()=>{const v=B.benchView(),{left:a,right:b}=v.bays,r=v.r;return [r===W.LAB,r.w,a.x===r.x,b.x+b.w===r.x+r.w,a.x+a.w<=b.x,a.h===r.h&&a.y===r.y,I.pick(r.x+1,r.y+7)?.k,I.pick(r.x+r.w-1,r.y+7)?.k];};raise();const a=f();return [a,f().length]`), [[true, 30, true, true, true, true, 'lab', 'lab'], 8]);
  await farm('');

  // the popup of a running project says what that project really uses, not what a new one would. The game runs on by itself, so the time is set again just before reading
  const popup = async res => { await farm(`S.up.aicomp=1;bat();S.res=${res};M.sim(0);U.panel('tech');U.hud()`); await sleep(60); await ev(`(await import('/js/tree.js')).treeZoom(.01);if(!document.querySelector('#techinfo').classList.contains('on'))document.querySelector('.tn.busy').click();U.hud()`); await sleep(60); return ev(`S.res.t=${res.match(/t:(\d+)/)[1]};U.hud();const e=document.querySelector('#techinfo');return [e.classList.contains('on'),e.querySelector('.dhead b').textContent,e.querySelector('.note').textContent,Math.round((gm.draws.lab||0)*6000)/100]`); };
  ok('popup of an old Tier 3 study: 3 kW and 1 kWh', await popup(`V.merge(JSON.parse(JSON.stringify((({aiSide,labWide,...s})=>({...s,tech:{beds:1},up:{lab:1},res:{id:'centrifuge',t:20}}))(V.fresh())))).res`), [true, 'Centrifuge', 'Uses 3 kW while studying, 1 kWh to go.', 3]); await shot('bench-old-study');
  ok('popup of a new Tier 3 study: 30 kW and 10 kWh', await popup(`{id:'centrifuge',t:20,ai:1}`), [true, 'Centrifuge', 'Uses 30 kW while studying, 10 kWh to go.', 30]);
  ok('popup of a Tier 1 study: 3 kW', await popup(`{id:'grinder',t:10}`), [true, await ev(`return D.TECH.grinder[5]`), 'Uses 3 kW while studying, 400 Wh to go.', 3]);
  ok('other projects still show what a new study uses', await farm(`S.up.aicomp=1;bat();S.res={id:'centrifuge',t:20,old:1};return [B.powerNote('drip'),B.powerNote('rtg2')]`), ['Uses 9 kW while studying, 2.9 kWh in total.', 'Uses 45 kW while studying, 30 kWh in total.']);

  // ---- Herbs, a Tier 1 project, on every grade of bench: basic, and advanced with the computer on either side
  const grades = [['basic bench', ''], ['computer left', `S.up.aicomp=1;S.aiSide='left';`], ['computer right', `S.up.aicomp=1;S.aiSide='right';`]];
  const phone = async on => { await cdp('Emulation.setDeviceMetricsOverride', on ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: on }); await sleep(200); };
  for (const finger of [false, true]) {
    await phone(finger);
    for (const [name, setup] of grades) {
      const who = `${finger ? 'phone' : 'desktop'}, ${name}`, file = `herbs-${finger ? 'phone' : 'desktop'}-${name.replaceAll(' ', '-')}`;
      await farm(setup + `S.up.herbs=0;S.seed='potato';S.up.potato=1;bat();S.bag={sci1:5};U.panel('tech')`); await ev(`const R=await import('/js/tree.js');R.treeZoom(.01);R.treeZoom(${finger ? 2 : 1});R.closePop();U.hud()`); await sleep(60);
      await ev(`document.querySelector('.tn[data-t="herbs"]').click()`); await sleep(60);
      ok(who + ': Herbs wait for Garden beds, not for a computer', await ev(`const e=document.querySelector('#techinfo');return [gm.tsel,e.querySelector('.go').disabled,/advanced bench/i.test(e.textContent)]`), ['herbs', true, false]);
      await ev(`S.tech.beds=1;U.hud()`); await sleep(60); await ev(`document.querySelector('#techinfo .go').scrollIntoView({block:'nearest'})`);
      ok('the popup says 2 packs, 8 s and 3 kW', await ev(`const e=document.querySelector('#techinfo');return [e.querySelector('.go').disabled,D.costOf('herbs'),B.studyTime?.('herbs'),/Uses 3 kW while studying/.test(e.textContent)]`.replace(/^/, `const B=await import('/js/bench.js');`)), [false, { sci1: 2 }, 8, true]);
      await shot(file); await (finger ? tap : click)('#techinfo .go');
      ok('it runs at 3 kW and the forecast sees its end', await ev(`M.sim(.05);U.hud();const f=M.forecast().lab;return [S.res.id,S.res.ai??0,S.bag.sci1,Math.round(gm.draws.lab*6000)/100,f>4&&f<=9]`), ['herbs', 0, 3, 3, true]);
      ok('then the seed is there, the chosen one stays, and the bench rests', await ev(`for(let i=0;i<9*20;i++)M.sim(.05);U.hud();return [S.res,S.tech.herbs,S.up.herbs,S.seed,gm.draws.lab??0]`), [null, 1, 1, 'potato', 0]);
    }
  }
  await phone(false);
  ok('a farm that studied Herbs before the benches changed gets no computer; its running study and plants go on', await ev(old + `const f=old({up:{lab:1,herbs:1},tech:{beds:1,herbs:1},seed:'herbs',res:{id:'grinder',t:7}});f.plots[0]={c:'herbs',g:.5,m:.5,n:3};const s=load(f);return [see(s),s.seed,s.up.herbs,s.plots[0].n,s.v]`), [[undefined, 'right', { id: 'grinder', t: 7 }], 'herbs', 1, 3, 7]);
  ok('with a Tier 2 project beside Herbs it does get one', await ev(old + `return see(load(old({up:{lab:1,herbs:1},tech:{beds:1,herbs:1,potato:1,drip:1}})))`), [1, 'right', null]);
  ok('the forecast counts research and the full lamp of herbs in a pot together', await farm(`bat(30);S.t=D.DAY+180;S.objs.push({id:60,k:'pot',big:0,x:400,y:340,w:8,h:8,e:0,dust:0,plot:{c:null,g:.1,m:1,l:1}});W.relayout();const p=W.obj('g60').plot,at=(c,r)=>{p.c=c;p.g=.1;p.m=1;S.res=r;S.objs[0].e=0;S.power=0;S.core=12;gm.HELD=null;gm.cut=false;W.relayout();M.sim(.01);return M.forecast().off??9999;},r={id:'grinder',t:3600},a=at('lettuce',null),b=at('herbs',null),c=at('herbs',r);return [b<a,c<b,a<9999]`), [true, true, true]);

  // ---- Tomatoes, Grapes and their supports beside the bench
  ok('Grapes are refused on the basic bench for no packs, also when their packs are there', await farm(`known(['beds','potato','tomato','strawberry']);S.bag={sci1:9,sci2:9,sci3:9};U.doX('res:grapes');const a=[S.res,{...S.bag},B.startProject('grapes')];S.bag.aicomp=1;U.doX('res:grapes');return [...a,S.res,S.bag]`), [null, { sci1: 9, sci2: 9, sci3: 9 }, false, null, { sci1: 9, sci2: 9, sci3: 9, aicomp: 1 }]);
  ok('the forecast counts research and the full lamp of a supported tomato together', await farm(`bat(30);S.t=D.DAY+180;S.objs.push({id:60,k:'slim',big:0,x:400,y:340,w:24,h:8,e:0,dust:0,plot:{c:'tomato',g:.1,m:1,l:1}});W.relayout();const p=W.obj('g60').plot,at=(s,r)=>{delete p.s;if(s)p.s=1;p.g=.1;p.m=1;S.res=r;S.objs[0].e=0;S.power=0;S.core=12;gm.HELD=null;gm.cut=false;W.relayout();M.sim(.01);return M.forecast().off??9999;},r={id:'grinder',t:3600},a=at(0,null),b=at(1,null),c=at(1,r);return [b<a,c<b,a<9999]`), [true, true, true]);
  ok('a farm with Tomatoes from before the benches changed gets the computer and keeps its supports', await ev(old + `const f=old({up:{lab:1,tomato:1},tech:{beds:1,potato:1,tomato:1},bag:{support:2},res:{id:'grapes',t:7}});f.plots[0]={c:'tomato',g:.5,m:.5,n:3,s:1};const s=load(f);return [see(s),s.plots[0].n,s.plots[0].s,s.bag]`), [[1, 'right', { id: 'grapes', t: 7, old: 1 }], 3, 1, { support: 2 }]);

  // ---- away
  ok('away: a Tier 4 study ends, for its energy', await farm(`S.up.aicomp=1;bat();S.res={id:'rtg2',t:24,ai:1};const a=S.power;M.catchUp(60);return [S.tech.rtg2,S.res,Math.abs(a-S.power-18)<.8]`), [1, null, true]);
  ok('away: the computer speeds up Tier 2 too', await farm(`S.up.aicomp=1;bat();S.res={id:'drip',t:24};M.catchUp(10);return [Math.abs(S.res.t-11.5)<.01]`), [true]);
  ok('away without power: it waits and nothing is lost', await farm(`S.up.aicomp=1;S.power=S.core=8;S.res={id:'rtg2',t:40,ai:1};M.catchUp(300);return [S.res.id,S.res.ai,S.res.t>30&&S.res.t<40,S.power>=2.9,S.up.aicomp]`), ['rtg2', 1, true, true, 1]);

  // ---- the window
  await farm(`known(['beds','potato','computing']);S.bag={sci1:9,sci2:9};U.panel('tech')`); await sleep(80);
  // the line has to run between the tiers at every zoom, and the names must stay on the screen
  const line = `const b=document.querySelector('#treebox').getBoundingClientRect(),s=document.querySelector('#treesep').getBoundingClientRect(),x=s.x+s.width/2,bad=[];for(const n of document.querySelectorAll('.tn')){const r=n.getBoundingClientRect(),hard=D.TECH[n.dataset.t][1]>2;if(hard?r.left<=x:r.right>=x)bad.push(n.dataset.t);}`;
  const zooms = () => ev(`const R=await import('/js/tree.js'),out=[];for(const z of [.01,1.4,1.5,3]){R.treeZoom(z);${line}out.push(bad.length);const h=[...document.querySelectorAll('.half,.tier')].filter(e=>e.style.visibility!=='hidden'),l=h.map(e=>e.getBoundingClientRect());out.push(h.length>=(z<1?6:2)&&l.every(r=>r.left>=b.left-1&&r.right<=b.right+3)&&h.every(e=>e.scrollWidth<=e.clientWidth));
    const t=[...document.querySelectorAll('.tier')].map(e=>e.getBoundingClientRect());for(const n of document.querySelectorAll('.tn')){const r=n.getBoundingClientRect(),x=r.x+r.width/2,k=t.findIndex(q=>x>=q.left&&x<q.right);if(x>b.left+3&&x<b.right-3&&k>=0&&k!==D.TECH[n.dataset.t][1]-1)bad.push(n.dataset.t);}out[out.length-2]=bad.length;}return out`);
  const fine = [0, true, 0, true, 0, true, 0, true];
  ok('the line runs between the tiers at every zoom', await zooms(), fine);
  ok('the columns say their tier and packs, the icons carry no number', await ev(`return [[...document.querySelectorAll('.tier')].map(e=>e.title),document.querySelectorAll('.tp').length,[...document.querySelectorAll('.tier')].map(e=>e.querySelectorAll('img').length)]`), [['Tier 1: Field pack', 'Tier 2: Field pack and Tech pack', 'Tier 3: Tech pack and Advanced pack', 'Tier 4: Advanced pack and Deep space pack'], 0, [1, 2, 2, 2]]);
  ok('every project says its tier', await ev(`return [...document.querySelectorAll('.tn')].filter(n=>!n.getAttribute('aria-label').includes('Tier '+D.TECH[n.dataset.t][1])).length`), 0);
  await ev(`(await import('/js/tree.js')).treeZoom(.01)`); ok('nothing hides under the names of the benches', await ev(`const h=document.querySelector('.tier').getBoundingClientRect().bottom;return [...document.querySelectorAll('.tn')].filter(n=>n.getBoundingClientRect().top<h).length`), 0);
  const box = () => ev(`const R=await import('/js/tree.js');if(!document.querySelector('#benchbox').classList.contains('on'))U.doX('bench:open');const c=document.querySelector('#techcols').getBoundingClientRect(),e=document.querySelector('#benchbox'),r=e.getBoundingClientRect();return [r.left>=c.left,r.right<=c.right,r.top>=c.top,r.bottom<=c.bottom,e.scrollWidth<=e.clientWidth,[...e.querySelectorAll('.bslot')].every(b=>b.getBoundingClientRect().height>=44&&b.scrollWidth<=b.clientWidth+1)]`);
  const good = [true, true, true, true, true, true];
  ok('the bench window fits', await box(), good);
  for (const [name, width, height] of [['phone', 390, 844], ['small phone', 320, 568], ['phone on its side', 844, 390]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(250);
    await farm(`known(['beds','potato','computing']);S.bag={sci1:9,sci2:9};U.panel('tech')`); await sleep(120);
    ok(name + ': the line and the names', await zooms(), fine); await ev(`(await import('/js/tree.js')).treeZoom(.01)`); await shot('bench-' + name.replaceAll(' ', '-'));
    await farm(`known(['beds','potato','computing']);S.bag={sci1:9,sci2:9,aicomp:1};U.panel('tech')`); await sleep(120); // it opens by itself with a computer in the backpack
    ok(name + ': the bench window fits', await box(), good); await shot('bench-slots-' + name.replaceAll(' ', '-'));
    await tap('[data-x="bench:left"]'); ok(name + ': tap a slot', await ev(`return [S.up.aicomp,S.aiSide,S.bag.aicomp??0]`), [1, 'left', 0]);
    await tap('[data-x="bench:close"]'); await ev(`document.querySelector('.tn[data-t="drip"]').click()`); await sleep(60); await ev(`document.querySelector('#techinfo .go').scrollIntoView()`); await tap('#techinfo .go'); ok(name + ': then Tier 2 starts', await ev(`return [S.res?.id,S.res?.ai,S.bag.sci1,S.bag.sci2]`), ['drip', null, 6, 6]);
  }
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  ok('Field Guide: pages, links and words', await farm(`const G=await import('/js/guide.js'),H=await import('/js/handbook.js'),b=Object.entries(G.helpBook()).flatMap(([s,l])=>l.map(e=>[s,e])),q=t=>H.search(t,b).main.slice(0,6).map(h=>h.e.id),p=i=>b.find(x=>x[1].id===i)[1];return [q('ai computer')[0],q('advanced bench').includes('les:aicomp'),q('computing')[0],p('tech:drip').sub,/9 kW/.test(p('tech:drip').h),/45 kW/.test(p('tech:rtg2').h),/45 kW/.test(p('rec:lab').h),/Tiers 3 and 4 need it/.test(p('how:Research and science packs').h),/9 kW for Tier 2, 30 kW for Tier 3, 45 kW for Tier 4/.test(p('how:What uses power').h),/9 kW/.test(p('tech:tomato').h),/30 kW/.test(p('tech:grapes').h)]`), ['rec:aicomp', true, 'tech:computing', 'Locked', true, true, true, true, true, true, true]);
  ok('Field Guide: the power table gives every tier and every soil', await ev(`const H=await import('/js/handbook.js'),t=H.topics().find(t=>t.t==='What uses power').h.replace(/<[^>]*>/g,'');return ['3 kW while studying Tier 1, 9 kW for Tier 2, 30 kW for Tier 3, 45 kW for Tier 4','600 W a bed, 400 W a slim planter, 300 W a pot. Herbs 600 W everywhere, tomatoes a quarter more with a support, carrots and potatoes 800 W in a deep bed'].map(x=>t.includes(x))`), [true, true]);

  // ---- the real tree with every crop in it: no project before what it needs, and none on top of another
  await load(); ok('every project stands to the right of what it needs, in a place of its own', await ev(lay + `return [ids.length,ids.filter(i=>D.TECH[i][3].some(n=>l.at[n].x>=l.at[i].x)),new Set(ids.map(i=>l.at[i].x+','+l.at[i].y)).size===ids.length]`), [Object.keys(NEEDS).length + 1, [], true]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
