// Batches of 2 in a linked machine that are part by hand and part from the storage: every recipe that takes 2 (the four of the kitchen, the
// compost bin, and both centrifuges), with Auto-store on and off, targets that compete, reloads, cuts in the power and random farms.
// Run: node tests/batches.mjs
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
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
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// a controller (1), a rack (2) with one drive, the printer of the base with a data link (10), and a loose furnace (5) with one (11).
// have(items) fills the drive, all(k) counts one item everywhere, sim(seconds) lets time pass with enough power
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),X=await import('/js/machines.js'),K=await import('/js/mach-link.js'),Y=await import('/js/digital-ui.js');
S.objs.push({id:1,k:'dctrl',x:376,y:328,w:16,h:16},{id:2,k:'drack',x:400,y:336,w:16,h:16,bays:[1,null,null,null]},{id:5,k:'xfurnace',x:464,y:320,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0});
S.nid=20;S.drives={1:{tier:'disk1',items:{}}};S.nextDrive=2;S.up.printer=1;delete S.off.print;S.pos.print=[432,336];S.job=S.loop=S.res=null;S.out={};S.mat={};S.matInv=[];S.outInv=[];S.tech={digital:1,dataio:1,dlink:1,autop:1,solar:1};
S.mlinks=[K.newLink(10,'print'),K.newLink(11,'g5')];S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.craftN=1;W.applyPos();W.relayout();
const sim=(s,h=.05,p=20)=>{for(let i=0;i<Math.round(s/h);i++){S.power=p;M.sim(h);}},items=S.drives[1].items,have=o=>{Object.assign(items,o);N.relinkData();},l=S.mlinks[0],f=S.mlinks[1],fur=S.objs[2],full=o=>Object.fromEntries(Object.entries(o).filter(e=>e[1]));
const cost=D.RECIPES.find(r=>r[0]==='solar')[3][0],all=k=>(items[k]||0)+(S.mat[k]||0)+(S.out[k]||0)+(S.bag[k]||0)+(S.job?cost[k]*((S.job.n||1)-(S.job.done||0)):0),need=n=>Object.fromEntries(Object.keys(cost).map(k=>[k,cost[k]*n])),parts=Object.values(cost).reduce((a,b)=>a+b,0);sim(.1);`;


// set() first lets the network come online, which takes a few steps after a cut in the power, and stops the test when the target is refused.
// That network with a terminal (4), and one machine (7, link 13) that takes 2 of raw for 1 made. inv(), out() are what is in it, tot() is everything in raw material
const KINDS = [
  ['kitchen, wheat', 'xkitchen', 'wheat', 'flour'], ['kitchen, strawberries', 'xkitchen', 'strawberry', 'jam'], ['kitchen, grapes', 'xkitchen', 'grapes', 'juice'], ['kitchen, tomatoes', 'xkitchen', 'tomato', 'sauce'],
  ['compost bin', 'xcompost', 'potato', 'plantfood'], ['centrifuge machine', 'xcentrifuge', 'upow', 'uenr'], ['centrifuge of the base', 'centrifuge', 'upow', 'uenr'],
];
const lab = ([, k, raw, made], more = '') => {
  const loose = k !== 'centrifuge', on = loose ? 'g7' : 'centrifuge';
  return `${net}const raw='${raw}',made='${made}',Z=await import('/js/keep.js'),Bt=await import('/js/belts.js');S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12});S.up.centrifuge=0;S.off.centrifuge=1;S.prog.centrifuge=0;
  ${loose ? `S.objs.push({id:7,k:'${k}',x:440,y:304,w:16,h:16,inv:{},out:{},inList:[],outList:[],prog:0${k === 'xcompost' ? `,pick:'${raw}'` : ''}});` : `S.up.centrifuge=1;delete S.off.centrifuge;S.pos.centrifuge=[400,304];S.cin={};S.cout={};`}
  S.mlinks.push(K.newLink(13,'${on}'));S.dataLinks.push(['g11','g13'],['g4','g11']);S.asks=[];S.keep=[];Object.assign(S.tech,{stock:1,asks:1,kitchen:1,compost:1,centrifuge:1});W.applyPos();W.relayout();sim(.1);
  const link=()=>gm.S.mlinks.find(o=>o.id===13),box=()=>K.side(link()),inv=()=>box().inv,out=()=>box().out,store=()=>gm.S.drives[1].items,set=(k,n)=>{let no='x';for(let i=0;i<100&&no;i++){go(.05);no=Z.setKeep(W.obj('g4'),k,n);}if(no)throw Error(no);},say=()=>gm.S.keep.map(q=>gm.keepSay.get(q.id).t),
    go=(s,h=.05,p=20)=>{for(let i=0;i<Math.round(s/h);i++){gm.S.power=p;M.sim(h);}},tot=()=>[inv(),out(),store(),gm.S.bag].reduce((a,o)=>a+(o[raw]||0)+2*(o[made]||0),0),
    end=()=>[full(store()),full(inv()),full(out()),link().got,link().due||{}],back=()=>{gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();gm.started=true;W.relayout();};
  try{${more}}finally{gm.S=S;M.resetActors();gm.started=true;}`;
};
const zero = o => Object.fromEntries(Object.entries(o).filter(e => e[1]));

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await ev(`document.querySelector('[data-m="view:new"]').click()`); await ev(`document.querySelector('[data-m="new:1"]').click()`); await sleep(100);
  ok('every recipe that takes more than one is in here', await ev(`const X=await import('/js/machines.js');return X.procs().filter(b=>(X.procOf(b).need||1)>1).flatMap(b=>X.procOf(b).pick?[b]:Object.keys(X.procOf(b).make).map(k=>b+':'+k)).sort()`), ['centrifuge:upow', 'compost', 'kitchen:grapes', 'kitchen:strawberry', 'kitchen:tomato', 'kitchen:wheat']);

  for (const kind of KINDS) {
    const [name, , raw, made] = kind;
    for (const send of [1, 0]) {
      const how = `${name}, Auto-store ${send ? 'on' : 'off'}: `;
      ok(how + '1 by hand and 1 from the storage make 1, in the storage', await ev(lab(kind, `link().send=${send};have({[raw]:1});inv()[raw]=1;set(made,1);let bad=0;for(let i=0;i<40;i++){go(1);if(tot()!==2||(link().got[raw]||0)>(inv()[raw]||0))bad++;}return [bad,...end(),say()]`)), [0, { [made]: 1 }, {}, {}, {}, {}, ['In stock']]);
      // m by hand, a target of n, and enough in the storage. What is by hand alone stays in the machine with Auto-store off
      const got = await ev(lab(kind, `const r=[];for(let m=0;m<6;m++)for(const n of [1,2]){for(const o of [inv(),out(),store()])for(const k in o)delete o[k];link().got={};delete link().due;S.keep=[];link().send=${send};have({[raw]:20});inv()[raw]=m;set(made,n);go(20+20*n+20*m,.1);r.push(end());}return r`));
      const want = []; for (let m = 0; m < 6; m++) for (const n of [1, 2]) { const own = Math.floor(m / 2); want.push(send ? [zero({ [raw]: 20 - Math.max(0, 2 * n - m), [made]: Math.max(n, own) }), zero({ [raw]: Math.max(0, m - 2 * n) % 2 }), {}, {}, {}] : [zero({ [raw]: 20 - 2 * n + m % 2, [made]: n }), {}, zero({ [made]: own }), {}, {}]); }
      ok(how + '0 to 5 by hand, a target of 1 and of 2: exactly what is missing comes from the storage', got.map(r => r.map(o => JSON.stringify(Object.entries(o).sort()))), want.map(r => r.map(o => JSON.stringify(Object.entries(o).sort()))));
      ok(how + 'a reload at any second changes nothing', await ev(lab(kind, `const r=new Set();for(let at=1;at<27;at++){for(const o of [inv(),out(),store()])for(const k in o)delete o[k];link().got={};delete link().due;S.keep=[];link().send=${send};have({[raw]:9});inv()[raw]=3;set(made,2);go(at);back();const a=tot();go(70,.1);r.add(JSON.stringify([a,tot(),...end().map(o=>Object.entries(o).sort())]));gm.S=S;M.resetActors();gm.started=true;W.relayout();}return [...r]`)), [JSON.stringify([12, 12, ...[send ? { [raw]: 8, [made]: 2 } : { [raw]: 6, [made]: 2 }, {}, send ? {} : { [made]: 1 }, {}, {}].map(o => Object.entries(o).sort())])]);
    }
    // the player, a hatch, cuts in the power, other amounts and reloads, at random moments
    ok(name + ': random farms add up at every moment, and leave nothing of the storage behind', await ev(lab(kind, `const bad=[];for(let seed=1;seed<=8;seed++){let z=seed*7919;const rnd=n=>(z=(z*1103515245+12345)%2147483648)%n;gm.S=S;M.resetActors();gm.started=true;W.relayout();
      for(const o of [inv(),out(),store()])for(const k in o)delete o[k];S.bag={[raw]:20};S.inv=[];link().got={};delete link().due;S.keep=[];link().send=seed%2;have({[raw]:80});const s0=tot();let goal=0;
      for(let i=0;i<50;i++){const g=gm.S;switch(rnd(8)){case 0:case 1:set(made,goal=rnd(7));break;case 2:case 3:{const n=Math.min(g.bag[raw]||0,1+rnd(3));if(n){g.bag[raw]-=n;inv()[raw]=(inv()[raw]||0)+n;}break;}case 4:{const n=Math.min(inv()[raw]||0,1+rnd(3));if(n){if(!(inv()[raw]-=n))delete inv()[raw];g.bag[raw]=(g.bag[raw]||0)+n;}break;}case 5:go(4,.05,0);break;case 6:back();break;case 7:link().send=link().send?0:1;}
        for(let j=rnd(14);j>=0;j--){go(1,.1);if(tot()!==s0)bad.push([seed,i,'sum',s0,tot()]);if((link().got[raw]||0)>(inv()[raw]||0))bad.push([seed,i,'got']);}}
      go(400,.1);const n=gm.S.keep[0]?.n||0;if(n!==goal||tot()!==s0||(link().got[raw]||0)||link().due||(store()[made]||0)<n)bad.push([seed,'end',n,...end(),say()]);}return bad.slice(0,6)`)), []);
    ok(name + ': 8 hours away', await ev(lab(kind, `link().send=0;have({[raw]:400});inv()[raw]=5;set(made,99);const s0=tot();gm.away=true;for(let i=0;i<28800;i++){gm.S.power=20;M.sim(1);}gm.away=false;return [tot()===s0,...end()]`)).then(([a, s, ...r]) => [a, s[made], s[raw], ...r]), [true, 99, 400 - 198 + 1, {}, { [made]: 2 }, {}, {}]);
  }

  // ---------- two targets that need the same kitchen ----------
  const wheat = KINDS[0], FOOD = KINDS.slice(0, 4);
  for (const send of [1, 0]) for (const first of ['flour', 'jam']) ok(`2 wheat by hand, 8 wheat and 8 strawberries in the storage, Auto-store ${send ? 'on' : 'off'}, ${first} first: flour and jam are both made, and no wheat stays behind`, await ev(lab(wheat, `link().send=${send};have({wheat:8,strawberry:8});inv().wheat=2;for(const k of ${JSON.stringify(first === 'flour' ? ['flour', 'jam'] : ['jam', 'flour'])})set(k,1);go(90);return [...end(),say()]`)), [send ? { wheat: 8, strawberry: 6, flour: 1, jam: 1 } : { wheat: 6, strawberry: 6, flour: 1, jam: 1 }, {}, send ? {} : { flour: 1 }, {}, {}, ['In stock', 'In stock']]);
  // the target changes while the kitchen holds 1 strawberry by hand and 2 from the storage: the one by hand goes into the jam that was begun, and
  // the one from the storage that is left over goes back instead of blocking the wheat
  for (const send of [1, 0]) ok(`1 strawberry by hand and 2 from the storage, then flour instead of jam, Auto-store ${send ? 'on' : 'off'}: the strawberry that is left goes back and the flour is made`, await ev(lab(wheat, `link().send=${send};have({wheat:8,strawberry:8});inv().strawberry=1;set('jam',2);for(let i=0;i<400&&link().got.strawberry!==2;i++)go(.05);const at=[full(inv()),{...link().got},full(out())];set('jam',0);set('flour',1);let bad=0;for(let i=0;i<60;i++){go(1);const n=(k,m)=>(store()[k]||0)+(inv()[k]||0)+2*((store()[m]||0)+(out()[m]||0));if(n('strawberry','jam')!==9||n('wheat','flour')!==8||(link().got.strawberry||0)>(inv().strawberry||0))bad++;}return [at,bad,...end(),say()]`)),
    [[{ strawberry: 3 }, { strawberry: 2 }, {}], 0, { wheat: 6, strawberry: 7, jam: 1, flour: 1 }, {}, {}, {}, {}, ['In stock']]);
  // every pair, with every small amount by hand and in every order. With Auto-store on one that is left over by hand is nobody's, and the window says that it is in the way
  const pairs = await ev(lab(wheat, `const F=${JSON.stringify(FOOD.map(k => k.slice(2)))},bad=[];for(const send of [1,0])for(const [r1,m1] of F)for(const [r2,m2] of F)if(r1!==r2)for(let n=0;n<4;n++)for(const turn of [0,1]){for(const o of [inv(),out(),store()])for(const k in o)delete o[k];link().got={};delete link().due;S.keep=[];link().send=send;have({[r1]:8,[r2]:8});inv()[r1]=n;for(const k of turn?[m2,m1]:[m1,m2])set(k,1);go(90,.1);
    const s=store(),sum=(r,m)=>(s[r]||0)+(inv()[r]||0)+2*((s[m]||0)+(out()[m]||0)),stuck=send&&n===3,good=sum(r1,m1)===8+n&&sum(r2,m2)===8&&s[m1]===1&&!Object.keys(link().got).length&&!link().due&&(stuck?inv()[r1]===1&&!s[m2]&&say().some(t=>/full/.test(t)):s[m2]===1&&!Object.keys(full(inv())).length);if(!good)bad.push([send,m1,m2,n,turn,...end(),say()]);}return bad.slice(0,6)`));
  ok('every pair of foods, 0 to 3 by hand, in both orders', pairs, []);
  ok('two bins with their own crop: each finishes what was started by hand', await ev(lab(KINDS[4], `S.objs.push({id:8,k:'xcompost',x:416,y:304,w:16,h:16,pick:'lettuce',inv:{lettuce:1},out:{},prog:0});S.mlinks.push(K.newLink(14,'g8'));S.dataLinks.push(['g13','g14']);W.relayout();for(const o of S.mlinks)o.send=0;have({potato:5,lettuce:5});inv().potato=1;set(made,2);go(90);const o=W.obj('g8');return [store().plantfood,store().potato+store().lettuce+(inv().potato||0)+(o.inv.lettuce||0),link().got,S.mlinks.at(-1).got,full(out()),full(o.out)]`)), [2, 8, {}, {}, {}, {}]);
  // what the hatch adds can pair up with the last wheat from the storage before that goes back, which makes one more for the storage and never more
  ok('a hatch that brings wheat while the storage does too: the target is met, with one more at most, and nothing is lost', await ev(lab(wheat, `link().send=0;have({wheat:9});set('flour',2);let n=0;for(let i=0;i<60;i++){go(1);if(i%9===4&&n<5&&Bt.portAt(W.tileKey(448,312)).room('wheat')){Bt.portAt(W.tileKey(448,312)).put('wheat');n++;}}go(60);return [store().flour===2||store().flour===3,tot(),n,link().got,(inv().wheat||0)<2]`)), [true, 14, 5, {}, true]);
} catch (e) { failed++; console.log('FAIL', e.stack); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
