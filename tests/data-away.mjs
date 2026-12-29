// How much time digital storage takes: coming back after a long absence, and in every frame.
// Run: node tests/data-away.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, mouse, ok, quick, sleep, timed } = await start();
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// a ring of Mk IV belts with 800 items, and on request a network of 8 racks with 32 mixed drives, 2 terminals and 4 import and
// 4 export ports. Each export port feeds an import port over a short belt, so the goods keep going round
const field = (data, full = false) => `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),O=await import('/js/ports.js');S.tier={};S.dataLinks=[];S.drives={};
const put=(k,d,h)=>{S.belts[k]=d;if(h)S.hat[k]={t:h,c:0};else S.tier[k]=3;};
for(let i=0;i<499;i++){put((100+i)+',100',0);put((599-i)+',101',2);}put('599,100',1);put('100,101',3);Object.keys(S.belts).forEach((k,i)=>{if(i%5)S.bits[k]={k:'iron',p:.5};});
if(${data}){let id=1;const dev=(k,x,y)=>{const o={id:id++,k,x,y,w:16,h:16,e:0,dust:0};if(O.isPort(o)){o.r=[{m:'any',l:[]}];o.credit=0;}S.objs.push(o);if(id>2)S.dataLinks.push(['g'+(id-2),'g'+(id-1)]);return o;};
dev('dctrl',376,328);for(let i=0;i<8;i++){const o=dev('drack',400+i*16,328);o.bays=[1,2,3,4].map(b=>i*4+b);for(const b of o.bays){const items={};['iron','copper','ice','wafer','glass','belt','cable','sci1'].forEach(k=>items[k]=${full ? 128 : 100});S.drives[b]={tier:'disk1',items};}}
dev('dterm',376,350);dev('dterm',400,350);
for(let i=0;i<4;i++){const y=1200+i*32;dev('dout',800,y);dev('din',880,y);const t=y/8;put('102,'+t,0,'hout');for(let x=103;x<109;x++)put(x+','+t,0);put('109,'+t,0,'hin');}
S.wires=[['g1','base']];S.nextDrive=33;S.nid=id;}
W.relayout();S.power=20;run(.2);`;
// seconds of real time for so many steps of one second, the way coming back works
const catching = (data, steps, full) => ev(field(data, full) + `const g=gm.DG,t0=performance.now();for(let i=0;i<${steps};i++){S.power=20;M.sim(1);}return [(performance.now()-t0)/1000,gm.DG===g,Object.keys(S.bits).length+Object.values(S.drives).reduce((a,d)=>a+Object.values(d.items).reduce((x,y)=>x+y,0),0)]`);
const frames = data => ev(field(data) + `const l=[];for(let i=0;i<3600;i++){S.power=20;const t=performance.now();M.sim(1/60);l.push(performance.now()-t);}l.sort((a,b)=>a-b);return l[l.length>>1]`);

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await catching(true, 60); // warm up
  // one minute at a time, with and without the network right after each other, in turns. A busy moment of the computer then slows down both, or spoils only a few of the pairs
  const off = [], more = [], one = async data => { let r; const s = await timed(async () => (r = await catching(data, 60))[0]); if (data) last = r; return s; }; let last;
  for (let i = 0; i < 45; i++) { const first = await one(i % 2 > 0), second = await one(i % 2 === 0), [a, b] = i % 2 ? [second, first] : [first, second]; off.push(a); more.push(b / a); }
  const middle = l => l.sort((x, y) => x - y)[l.length >> 1], a = middle(off) * 30, b = middle(more);
  console.log(`     half an hour away with 800 items on belts: ${a.toFixed(2)} s, with the network ${(a * b).toFixed(2)} s (+${((b - 1) * 100).toFixed(0)}%). Eight hours would be ${(a * 16).toFixed(0)} and ${(a * b * 16).toFixed(0)} s`);
  ok('the network adds little to coming back', b < 1.16);
  ok('and is not worked out again on the way; nothing is lost', [last[1], last[2]], [true, 800 + 32 * 800]);
  const p = [], q = []; for (let i = 0; i < 3; i++) { p.push(await frames(false)); q.push(await frames(true)); }
  console.log(`     one frame: ${Math.min(...p).toFixed(2)} ms, with the network ${Math.min(...q).toFixed(2)} ms`);
  ok('a frame takes at most 1 ms more', Math.min(...q) - Math.min(...p) <= 1);
  // a network that has nothing to do
  await quick('eight hours away with a full network that waits costs next to nothing', 5000, () => ev(field(true, true) + `S.belts={};S.hat={};S.bits={};S.tier={};run(1);const t0=performance.now();for(let i=0;i<28800;i++){S.power=20;M.sim(1);}return performance.now()-t0`));
} catch (e) { await crash(e); }
ok('no errors on the page', errors, []);
await finish();
