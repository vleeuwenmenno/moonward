// Measures the six farms of docs/POWER-BALANCE.md with the game as it is, in muted headless Chromium. Nothing in the game is changed or patched.
// node docs/measurements/power-balance.mjs [folder that holds game/] [part of the name of a table]   without a folder: this checkout. All tables take a few minutes;
// give the name of one (0.1, 60 fps, 144, uneven, away or nights) to measure them next to each other. Save the output with > file.txt
// An older version: git worktree add --detach ../old <commit>, then give ../old as the folder.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] || join(import.meta.dirname, '../..'), 'game');
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p), body = readFileSync(f);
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
let n = 0, failed = 0; const wait = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m); };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async code => {
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),M=await import('/js/sim.js'),W=await import('/js/world.js'),Q=await import('/js/plots.js');const S=gm.S;${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// rooms in a row; what stands outside is wired to the base; beds and furnace stand inside. The numbers are small and large ones: [small, large]
const none = [0, 0], FARMS = {
  'Early A': { rooms: 1, solar: [1, 0], bat: [1, 0], rtg: none, shelter: 1, crop: 'lettuce', beds: 1 },
  'Early B': { rooms: 2, solar: [2, 0], bat: [1, 0], rtg: none, crop: 'lettuce', beds: 2, furnace: 1 },
  'Early C': { rooms: 2, solar: [4, 0], bat: [2, 0], rtg: none, crop: 'lettuce', beds: 2, furnace: 1 },
  'Mid A': { rooms: 4, solar: [0, 4], bat: [0, 1], rtg: none, crop: 'potato', beds: 4, furnace: 1, drip: 1 },
  'Mid B': { rooms: 4, solar: [0, 2], bat: [0, 1], rtg: none, crop: 'potato', beds: 4, furnace: 1, drip: 1 },
  'Mid C': { rooms: 4, solar: [0, 1], bat: [1, 0], rtg: [0, 1], crop: 'potato', beds: 4, furnace: 1, drip: 1 },
};
// small farms after the shelter is gone, with too little power for a night
const small = (rooms, panels, bats, beds = 2) => ({ rooms, solar: [panels, 0], bat: [bats, 0], rtg: none, crop: 'lettuce', beds, furnace: 1 });
const SMALL = { '1 room, 1 panel, 1 battery, 1 bed': small(1, 1, 1, 1), '2 rooms, 1 panel, 1 battery': small(2, 1, 1), '2 rooms, 1 panel, no battery': small(2, 1, 0), '4 rooms, 2 panels, no battery': small(4, 2, 0), '4 rooms, 2 panels, 1 battery': small(4, 2, 1) };
// Panels stay clean, the tank is refilled, beds are replanted at once and the furnace always has iron. `pace` is a list of step sizes that is gone through again and again.
// Every total comes from what the game itself shows: what comes in, what goes out, the charge, and the water missing from the tank (beds are watered by hand here,
// so only the generator and drip irrigation drink; drip is counted by its refills).
const run = (c, o) => ev(`const c=${JSON.stringify(c)},o=${JSON.stringify(o)},pace=o.pace;
  S.landed=S.stepped=S.blasted=1;S.mi=99;S.off={};for(const k in W.ITEMS)S.off[k]=1;for(let i=0;i<c.beds;i++)delete S.off['p'+i];for(const k of ['wtank','o2gen','furnace'])delete S.off[k];
  Object.assign(S.up,{printer:0,furnace:c.furnace?1:0,lab:0,rug:0,beds:0,pad:0,drip:c.drip?1:0,brush:1,potato:1});S.rooms=Array.from({length:c.rooms},(_,i)=>[6+i,4]);S.lock=[6,4,'W'];S.lockOff=0;
  Object.assign(S,{wall:[],salv:[],belts:{},bits:{},hat:{},tier:{},cargo:{},pipes:[['wtank','o2gen']],pos:{},objs:[],wires:[]});let id=900;
  const add=(k,big,n)=>{for(let i=0;i<n;i++){S.objs.push({id,k,big,x:350+26*((id-900)%3),y:380+18*((id-900)/3|0),w:16,h:14,e:k==='bat'?30:k==='shelter'?20:0,dust:0});S.wires.push(['base','g'+id]);id++;}};
  if(c.shelter)add('shelter',0,1);for(const k of ['solar','bat','rtg'])c[k].forEach((n,big)=>add(k,big,n));
  Object.assign(S,{sh:{mat:{},out:{},job:null,fin:{},fout:{},prog:{}},job:null,res:null,ice:0,water:0,tankw:{},setbar:1,bar:.97,air:.97,sw:{lamps:1,melt:1,drip:1},tech:{beds:1},rocket:'gone',out:{},mat:{},fin:{},fout:{},plots:Array.from({length:12},()=>({c:null,g:0,m:0,l:1,d:1})),t:0,core:20,power:20});
  gm.paused=true;gm.started=true;gm.away=!!o.away;gm.lampsOff=false;gm.cut=false;gm.genOn=true;gm.arr=false;gm.NEW=null;W.applyPos();W.remap();W.relayout();if(gm.loose.size||gm.LINK.size!==S.objs.length+1)throw Error('something is not on the grid');
  const cap=D.powerCap(),keep=D.baseKeep?.()??1,beds=[...Array(c.beds).keys()];S.power=cap*.6;let m=null,crops=0,plates=0,at=0;
  const step=()=>{const dt=pace[at++%pace.length];if(c.furnace){S.fin={iron:5};if(S.fout.ironbar){plates+=S.fout.ironbar;S.fout={};}}
    for(const i of beds){const p=S.plots[i];if(!p.c||p.x||p.g>=1){if(p.g>=1)crops++;Object.assign(Q.emptyPlot(p),{c:c.crop,g:0,m:1,h:1});}else if(p.m<=0)p.m=1;}
    S.tankw.wtank=12;const e=S.power,wet=beds.map(i=>S.plots[i].m);M.sim(dt);if(!m)return dt;
    // the charge follows made minus used, less what batteries lose while charging (nothing before version 293); what did not fit is lost, and a battery that is empty cannot pay all that is asked
    const want=e+gm.net*dt,drip=beds.filter((i,k)=>S.plots[i].m>wet[k]).length;m.t+=dt;m.made+=gm.genNow*dt;m.used+=gm.useNow*dt;{const full=Math.max(0,(gm.net*dt>0?e+gm.net*dt*keep:e)-cap)/keep;m.lost+=full;if(gm.net>0)m.charge+=(gm.net*dt-full)*(1-keep);}m.unpaid+=Math.max(0,-want);
    if(gm.net>0)m.stored+=S.power-e;m.o2+=gm.draws.o2*dt;m.water+=12-S.tankw.wtank-drip;if(gm.pace<.995)m.slow+=dt;if(gm.cut||S.power<=0)m.off+=dt;m.min=Math.min(m.min,S.power);m.bar=Math.min(m.bar,S.bar);if(S.bar<.5)m.thin+=dt;return dt;};
  const go=s=>{for(let t=0;t<s-1e-6;)t+=step();};
  go(D.CYCLE*o.settle);crops=plates=0;const e0=S.power;m={t:0,charge:0,made:0,used:0,lost:0,unpaid:0,stored:0,o2:0,water:0,slow:0,off:0,min:1e9,bar:9,thin:0};go(D.CYCLE*(o.cycles||o.hours*3600/D.CYCLE));
  const r={...m,cap,crops,plates};for(const k of ['made','used','lost','charge','unpaid','stored','o2','water','slow','off','thin','crops','plates'])r[k]/=m.t/D.CYCLE;r.gap=m.made+m.unpaid-m.used-m.lost-m.charge-(S.power-e0);
  // from sunset with 60% charge and fresh plants in every bed (the forecast counts the lamps that are lit at that moment): when the forecast says that machines slow down, and when they do
  m=null;gm.away=false;if(!o.away){Object.assign(S,{power:cap*.6,t:D.DAY,bar:1,air:1});gm.cut=gm.lampsOff=false;gm.genOn=true;for(const i of beds)Object.assign(Q.emptyPlot(S.plots[i]),{c:c.crop,g:0,m:1,h:1});step();r.says=M.forecast().off;let t=0;while(t<D.CYCLE&&!(gm.pace<.99))t+=step();r.real=t<D.CYCLE?t:null;}
  return r;`);
const f = (v, d = 1) => (Object.is(+(+v).toFixed(d), -0) ? 0 : +v).toFixed(d), uneven = [1 / 60, 1 / 144, .1, .031, 1 / 60, .0071, .05, 1 / 144, .1, .0123];
// a farm that comes a little short takes long to use up what it had: that is what 60 cycles are for
const WAYS = { 'live, steps of 0.1 s': { pace: [.1], settle: 12, cycles: 6 }, 'live, 60 fps': { pace: [1 / 60], settle: 12, cycles: 6 }, 'live, 144 fps': { pace: [1 / 144], settle: 12, cycles: 6 }, 'live, uneven frames': { pace: uneven, settle: 12, cycles: 6 }, '8 hours away': { pace: [1], settle: 4, hours: 8, away: 1 }, 'live, after 60 cycles': { pace: [.1], settle: 60, cycles: 6 }, 'small farms, nights': { pace: [.1], settle: 12, cycles: 6, farms: SMALL } };
try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Page.navigate', { url });
  // a script that is loaded before the page is there fails, and stays failed
  for (let i = 0; i < 80; i++) { await sleep(100); if ((await cdp('Runtime.evaluate', { expression: `location.href.startsWith('${url}')&&document.readyState` })).result.result.value !== 'complete') continue; if (await ev('return !!gm.menuShown').catch(() => 0)) break; }
  console.log(`Game version ${await ev(`return (await import('/js/changelog.js')).GAME_VERSION`)}. All totals are for one cycle of ${await ev('return D.CYCLE')} s. "gap" is the energy of the whole run that is not accounted for: made + unpaid - used - lost while charging - lost because full - change in charge.`);
  for (const [way, o] of Object.entries(WAYS).filter(w => w[0].includes(process.argv[3] || ''))) {
    console.log(`\n## ${way}\n\n| Farm | Made kWh | Used kWh | Generator kWh | Generator water | Stored kWh | Lost, charging kWh | Lost, full kWh | Unpaid kWh | Slowed s | Stopped s | Lowest charge | Lowest bar | Under 0.5 bar s | Crops | Plates | Forecast s | Slows after s | Gap kWh |\n|${'---|'.repeat(19)}`);
    const farms = o.farms || FARMS; for (const name in farms) { const r = await run(farms[name], o); console.log(`| ${[name, f(r.made), f(r.used), f(r.o2), f(r.water), f(r.stored), f(r.charge), f(r.lost), f(r.unpaid), f(r.slow, 0), f(r.off, 0), f(r.min), f(r.bar, 2), f(r.thin, 0), f(r.crops, 2), f(r.plates), r.says ?? 'none', r.real == null ? 'never' : f(r.real), f(r.gap, 6)].join(' | ')} |`); }
  }
} catch (e) { failed++; console.log('FAIL', e.message); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(failed ? 1 : 0);
