// Field Guide and Missions in headless Chromium: search, filters, links, unread pages, keys, saves, and layout on a desktop and a phone.
// node tests/field-guide.mjs [screenshot folder]
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';
import { DAY, DUSK } from '../game/js/time.js';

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

const size = async (width, height, phone) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: !!phone }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: !!phone }); await sleep(250); await ev(`gm.touchy=${!!phone};U.hud()`); };
const key = async (k, code = k) => { const o = { key: k, code, windowsVirtualKeyCode: { Escape: 27, Enter: 13, ArrowDown: 40, ArrowUp: 38 }[k] || k.toUpperCase().charCodeAt(0), ...(k === 'Enter' ? { text: '\r' } : k.length === 1 ? { text: k } : {}) }; await cdp('Input.dispatchKeyEvent', { type: 'keyDown', ...o }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); await sleep(60); };
const open = id => `[data-x="fg:open:${id}"]`, go = id => `#helppage [data-x="fg:go:${id}"]`, cat = c => `[data-x="fg:cat:${c}"]`;
const type = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'))`);
const title = () => ev(`const e=document.querySelector('#helppage h3');return e&&e.getClientRects().length?e.textContent:null`);
const rowIds = () => ev(`return [...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8))`);
const badge = () => ev(`U.hud();return document.querySelector('#bhelp i')?.textContent||null`);
// the window has to stay clear of the icons at the top, inside the screen, and nothing in it may be cut off sideways
const fits = id => ev(`const p=document.querySelector('#${id}').getBoundingClientRect(),icons=[...document.querySelectorAll('#hud>*,#bhelp,#bmis,#bset')].filter(e=>e.getClientRects().length&&!e.classList.contains('sp')).map(e=>e.getBoundingClientRect()),bad=[];
  if(p.left<0||p.right>innerWidth||p.bottom>innerHeight||p.height<200)bad.push('window '+[p.left,p.top,p.right,p.bottom]);if(icons.some(r=>r.bottom>p.top))bad.push('under the icons');if(icons.some((a,i)=>a.right>innerWidth+1||icons.some((b,j)=>j>i&&a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)))bad.push('icons overlap');
  const d=document.querySelector('#dock').getBoundingClientRect();if(innerHeight>=560&&d.top<p.bottom)bad.push('over the buttons');
  for(const e of document.querySelectorAll('#${id} :is(#helplist,#helppage,#missioninfo)'))if(e.clientWidth&&e.scrollWidth>e.clientWidth+1)bad.push('#'+e.id+' is too wide');for(const e of document.querySelectorAll('#${id} .fgrow>span'))if(e.clientWidth&&e.clientWidth<80)bad.push('no room for '+e.textContent);return bad`);
const small = id => ev(`return [...document.querySelectorAll('#${id} :is(button,input,summary),#bhelp,#bmis,#bset')].filter(e=>e.getClientRects().length).filter(e=>{const r=e.getBoundingClientRect();return r.height<43.5||r.width<43.5;}).map(e=>(e.textContent||e.id).slice(0,20))`);

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await load();
  // A late font swap moves the category buttons between measuring and pressing them.
  await ev(`await Promise.race([document.fonts.load('16px Tiny5').then(()=>document.fonts.ready),new Promise(r=>setTimeout(r,5000))])`);
  await size(1440, 900); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;U.panel('help')`);
  // what a search shows: the titles of the main results and of the pages that only mention the words, the page beside the list, and the note above it
  const find = q => ev(`const e=document.querySelector('#helpq');e.value=${JSON.stringify(q)};e.dispatchEvent(new Event('input'));const i=document.querySelector('#helplist'),more=[...i.querySelectorAll('h3')].find(h=>h.textContent==='Also mentioned in');const all=[...i.querySelectorAll('.fgrow')].map(d=>({t:d.querySelector('span').firstChild.textContent.trim(),late:!!more&&!!(more.compareDocumentPosition(d)&4)}));return {main:all.filter(a=>!a.late).map(a=>a.t),more:all.filter(a=>a.late).map(a=>a.t),page:document.querySelector('#helppage h3')?.textContent,note:i.querySelector('[role=status]')?.textContent}`);
  const first = async (q, want) => { const r = await find(q); if (process.env.SHOW) console.log(JSON.stringify(q), r.note, '|', r.main.join(', '), '| more:', r.more.length); ok(`"${q}" finds ${want}`, [r.main[0], r.page], [want, want]); return r; };
  for (const [q, want] of [
    ['day', 'Day and night'], ['night', 'Night'], ['day night cycle', 'Day and night'], ['how long is a day', 'Day and night'],
    ['power', 'Power system'], ['kwh', 'Power system'], ['electricity', 'Power system'], ['what uses power', 'What uses power'], ['generate power', 'What makes power'],
    ['copper', 'Copper ore'], ['iron plate', 'Iron plate'], ['iron', 'Iron ore'], ['ice', 'Ice'], ['wafers', 'Silicon wafer'], ['fuel pellet', 'Fuel pellet'],
    ['battery', 'Batteries'], ['batteries', 'Batteries'], ['solar', 'Solar panel'], ['furnace', 'Furnace'], ['printer', '3D printer'], ['chest', 'Small chest'], ['storage', 'Storage'],
    ['salvage', 'Salvage crates'], ['landing pad', 'Landing pad'], ['oxygen', 'Oxygen generator'], ['suit air', 'Suit air'], ['drag and drop', 'Building and moving'],
    ['money', 'Earning coins'], ['offline', 'While you are away'], ['shortcuts', 'Controls'], ['save', 'Saving your farm'], ['save game', 'Saving your farm'], ['save slot', 'Saving your farm'], ['export save', 'Saving your farm'], ['save power', 'Batteries'], ['how do i save power', 'Batteries'], ['water saver', 'Water saver'], ['save water', 'Water and ice'], ['potato', 'Potato'],
    ['coper', 'Copper ore'], ['batery', 'Batteries'], ['titanum aloy', 'Titanium alloy'], ['how do i get glass', 'Glass'],
  ]) await first(q, want);
  for (const q of ['save', 'save power', 'save water']) { const r = await find(q); ok(`"${q}" also finds the Water saver`, [...r.main, ...r.more].includes('Water saver')); }
  const ice = await find('ice'); ok('"ice" does not match words like price or device', [...ice.main, ...ice.more].some(t => /Earning coins|Saving/.test(t)), false);
  const pr = await find('printer'); ok('"printer" does not list every recipe', pr.main.length <= 12 && !pr.main.includes('Window'));
  const typo = await find('coper'); ok('typos say what is shown', typo.note, `Showing ${typo.main.length + typo.more.length} pages for “copper”`);
  const near = await find('copper zebra'); ok('missing words are said', near.note, `No page has all of those words. ${near.main.length + near.more.length} closest pages:`);
  // nothing is left out: the recipes that need a material come from the game data, and the number above the list is the number of rows
  const needs = k => ev(`return D.RECIPES.filter(r=>r[3].some(c=>c.${k})).map(r=>'rec:'+r[0])`), total = () => ev(`return +document.querySelector('#helplist [role=status]').textContent.match(/\\d+/)[0]`);
  await find(''); await click(cat('Recipes'));
  for (const [q, k, same] of [['iron plate', 'ironbar', 1], ['silicon wafer', 'wafer', 1], ['copper', 'copperbar', 1], ['coper', 'copperbar'], ['silicon wafr', 'wafer'], ['iron plte', 'ironbar']]) {
    await type(q); const rows = await rowIds(), want = await needs(k);
    ok(`Recipes, "${q}": all ${want.length} recipes that need it`, [want.length > 20, want.filter(i => !rows.includes(i)), new Set(rows).size === rows.length, await total() === rows.length], [true, [], true, true]);
    if (same) ok('and every other row has the words on its page', await ev(`const l=(await import('/js/guide.js')).helpBook().Recipes;return ${JSON.stringify(rows)}.filter(i=>!${JSON.stringify(q.split(' '))}.every(w=>(l.find(e=>e.id===i).t+' '+l.find(e=>e.id===i).h).toLowerCase().includes(w)))`), []);
  }
  await type('copper'); const good = await rowIds(); await type('coper'); ok('a typo gives the same recipes as the right word', [await rowIds(), await ev(`return document.querySelector('#helplist [role=status]').textContent`)], [good, `Showing ${good.length} pages for “copper”`]);
  await click(cat('Crops')); ok('also where nothing is about it', await rowIds(), []); await click(cat('Recipes')); await type('strawberry'); ok('a word that exists elsewhere is no typo', (await ev(`return document.querySelector('#helplist [role=status]').textContent`)).includes('“strawberry”'));
  await type('zebra'); await click(cat('All'));
  const none = await find('qqqqzz'); ok('nothing found', [none.main.length, none.note, await title()], [0, 'Nothing in the Field Guide matches “qqqqzz”.', null]);
  await click('[data-x="fg:clear"]'); ok('and the search can be cleared', await ev(`return [document.querySelector('#helpq').value,document.activeElement.id,document.querySelectorAll('.fgrow').length>150]`), ['', 'helpq', true]);
  ok('typed text is not run as HTML', await ev(`const e=document.querySelector('#helpq');e.value='<img src=x onerror=alert(1)> [(*';e.dispatchEvent(new Event('input'));return document.querySelectorAll('#helpinfo [onerror]').length`), 0);
  const speed = await ev(`const G=await import('/js/field-guide.js'),e=document.querySelector('#helpq');const t=q=>{e.value=q;G.helpPanel();const a=performance.now();for(let i=0;i<20;i++)G.helpPanel();return (performance.now()-a)/20;};return Math.max(...['','copper','titanum aloy','a','power system day'].map(t))`);
  console.log('     slowest search', speed.toFixed(1), 'ms'); ok('search is fast', speed < 16);

  // ---- content: pages exist for everything, with numbers that match the game ----
  await find('');
  ok('every item, crop, recipe, project, guide and lesson has a page', await ev(`const G=await import('/js/guide.js'),H=await import('/js/handbook.js'),ids=new Set([...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8)));
    return [...[...D.MATS,'ice'].map(k=>'mat:'+k),...D.KEYS.map(k=>'crop:'+k),...D.RECIPES.map(r=>'rec:'+r[0]),...Object.keys(D.TECH).map(k=>'tech:'+k),...H.topics().map(t=>'how:'+t.t),...G.LES.map(l=>'les:'+l[0]),'gd:Landing pad after the lander is recycled','gd:Trading with your own rocket'].filter(i=>!ids.has(i))`), []);
  // walks through every page, with a mouse and with a finger
  for (const touch of [false, true]) ok(`every page opens, its links work and nothing is left over (${touch ? 'touch' : 'mouse'})`, await ev(`gm.touchy=${touch};const F=await import('/js/field-guide.js'),bad=[],ids=[...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8)),have=new Set(ids);
    for(const id of ids){F.guideCmd('open:'+id);const p=document.querySelector('#helppage');if(!p.querySelector('h3')?.textContent||p.textContent.length<30)bad.push('empty '+id);const m=p.textContent.match(/.{0,30}(undefined|NaN|object O|[{}|]).{0,20}/);if(m)bad.push(id+': '+m[0]);if([...p.querySelectorAll('img')].some(i=>!i.src.startsWith('data:')))bad.push('icon '+id);for(const b of p.querySelectorAll('[data-x^="fg:go:"]'))if(!have.has(b.dataset.x.slice(6)))bad.push(id+' links to '+b.dataset.x);}
    gm.touchy=false;return bad`), []);
  ok('power numbers match the simulation', await ev(`const kw=o=>Math.round(D.genOf(o,1)*60),day=k=>{let s=0;for(let t=0;t<D.CYCLE;t+=.5)s+=D.genOf({k,dust:0},D.daylight(t))*.5;return Math.round(s);};return [kw({k:'shelter'}),kw({k:'solar'}),kw({k:'solar',big:1}),kw({k:'rtg'}),kw({k:'rtg',big:1}),day('solar'),Math.round(M.PEDAL*60)]`), [3, 6, 15, 12, 30, Math.round(.1 * (DAY - DUSK / 2)), 12]);
  ok('a new crop, item and project get their pages, links and uses by themselves', await ev(`const F=await import('/js/field-guide.js');D.CROPS.basil={n:'Basil',cost:3,sell:9,time:60};D.KEYS.push('basil');D.ITEMN.basil='Basil';D.SPR.basil=D.SPR.lettuce;D.TECH.basil=['Farming',1,2,['beds'],'Another crop','Basil'];D.RECIPES.push(['trough','Trough','Grows basil.',[{basil:2,ironbar:1}]]);D.GATE.trough='basil';D.ITEMN.trough='Trough';D.SPR.trough=D.SPR.chest;
    const see=id=>{F.guideCmd('open:'+id);const p=document.querySelector('#helppage');return [p.querySelector('h3').textContent,[...p.querySelectorAll('[data-x^="fg:go:"]')].map(b=>b.dataset.x.slice(6))];},r=[];
    let a=see('crop:basil');r.push(a[0],a[1].includes('rec:trough'),a[1].includes('tech:basil'));a=see('rec:trough');r.push(a[0],a[1].includes('crop:basil'));a=see('tech:basil');r.push(a[1].includes('rec:trough'),a[1].includes('crop:basil'),a[1].includes('tech:beds'));
    D.RECIPES.pop();D.KEYS.pop();for(const o of [D.CROPS,D.TECH])delete o.basil;delete D.GATE.trough;F.helpPanel();return r`), ['Basil', true, true, 'Trough', true, true, true, true]);

  // ---- a bed to grow in and a bed to sleep in ----
  const named = t => ev(`return (await import('/js/field-guide.js')).mentions(${JSON.stringify(t)}).map(m=>m.id)`);
  ok('a bed in a text is a garden bed', [await named('Beds with a droplet are thirsty. Click one to water it.'), await named('Click the bed to plant.')], [['rec:beds'], ['rec:beds']]);
  ok('the bed you wake up in is the other one', await named('You wake up in your bed. Water the beds.'), ['rec:cot', 'rec:beds']);
  ok('How crops grow links to the garden bed, the support and every crop, each once', await ev(`const F=await import('/js/field-guide.js');F.guideCmd('open:how:How crops grow');const l=[...document.querySelectorAll('#helppage .fgline [data-x^="fg:go:"]')].map(b=>b.dataset.x.slice(6)),want=['rec:beds','rec:support',...D.KEYS.map(k=>'crop:'+k)];return [want.filter(k=>!l.includes(k)),l.length===new Set(l).size]`), [[], true]);
  for (const id of ['rec:beds', 'crop:grapes', 'rec:support']) { await ev(`(await import('/js/field-guide.js')).guideCmd('open:how:How crops grow')`); await click(`#helppage [data-x="fg:go:${id}"]`); ok(`and the link to ${id} opens it`, await ev(`return document.querySelector('#helppage h3').textContent`), { 'rec:beds': 'Garden bed', 'crop:grapes': 'Grapes', 'rec:support': 'Plant support' }[id]); }
  ok('pages link to the right bed', await ev(`const F=await import('/js/field-guide.js');return ['les:cot','how:Suit air and passing out','les:crops','how:How crops grow','les:drip','les:green','les:planters','les:glass','crop:potato'].map(id=>{F.guideCmd('open:'+id);return [document.querySelector('#helppage h3').textContent.length>0,...['cot','beds'].map(k=>!!document.querySelector('#helppage [data-x="fg:go:rec:'+k+'"]'))]})`), [[true, true, false], [true, true, false], ...Array(7).fill([true, false, true])]);

  // ---- filters, and the page beside the list ----
  await ev(`S.tech={};S.mat={};S.bag={};U.hud()`); await click(cat('Recipes'));
  ok('Recipes shows every recipe and nothing else', await ev(`const l=[...document.querySelectorAll('#helplist .fgrow')].map(b=>b.dataset.x.slice(8));return [l.length===D.RECIPES.length,l.every(i=>i.startsWith('rec:')),document.querySelector('${cat('Recipes')}').getAttribute('aria-pressed'),document.querySelector('#helpq').placeholder]`), [true, true, 'true', 'Search recipes…']);
  for (const [c, kinds] of [['Parts', ['mat']], ['Crops', ['crop', 'mat']], ['Guides', ['gd', 'how', 'les']], ['Research', ['tech']]]) { await click(cat(c)); ok(`${c} shows its own pages`, [...new Set((await rowIds()).map(i => i.split(':')[0]))].sort(), kinds); }
  await click(cat('Recipes')); await type('iron plate'); ok('a search stays inside the filter', (await rowIds()).every(i => i.startsWith('rec:')));
  await type('strawberry'); await click(cat('Crops')); ok('another filter keeps the words', [await ev(`return document.querySelector('#helpq').value`), await rowIds(), await title()], ['strawberry', ['crop:strawberry', 'mat:seedStrawberry'], 'Strawberry']);
  await type('uranium'); await click('#helplist [data-x="fg:cat:All"]'); ok('nothing in this filter: search everywhere', (await title()), 'Uranium');
  await type(''); await click(cat('Recipes')); await click(open('rec:solar')); await shot('desktop-recipes');
  ok('a recipe has its cost, time and energy from the game', await ev(`const p=document.querySelector('#helppage');return [p.querySelector('.fgstats').textContent,[...p.querySelectorAll('.fgmats button')].map(b=>b.textContent.trim()),p.querySelector('.fghero em').textContent]`), ['8 min per print72 kW9.6 kWh each', ['Iron plate × 2', 'Silicon wafer × 3'], 'Missing']);
  await ev(`S.mat={ironbar:2,wafer:3};U.hud()`); ok('and changes when you have the materials', await ev(`return [document.querySelector('.fghero em').textContent,document.querySelector('${open('rec:solar')} em').textContent]`), ['Ready', 'Ready']);
  await ev(`S.up.beds=2;U.hud()`); await click(open('rec:beds')); ok('steps that cost more each time are all there', await ev(`return document.querySelectorAll('#helppage .htier').length===D.RECIPES.find(r=>r[0]==='beds')[3].length`));
  await click(open('rec:locker')); ok('a locked recipe names its project and links to it', [await ev(`return document.querySelector('.fghero em').textContent`), await ev(`return !!document.querySelector('${go('tech:locker')}')`)], ['Needs Storage chest', true]);
  await click(go('mat:ironbar')); ok('a material opens beside the same list', [await title(), await ev(`return document.querySelector('${cat('Recipes')}').className`)], ['Iron plate', 'on']);
  await click(go('rec:solar')); await click('#helpback'); await click('#helpback'); ok('Back follows the links in return', [await title(), await ev(`return document.querySelector('#helpback').getClientRects().length`)], ['Storage chest', 0]);
  await click(go('tech:locker')); await key('Escape'); ok('Escape closes at once, also after following a link', await ev(`return [U.isOn('help'),!!gm.paused]`), [false, false]);
  await key('h', 'KeyH'); ok('and the way back is gone the next time', [await title(), await ev(`return document.querySelector('#helpback').getClientRects().length`)], ['Storage chest', 0]);
  await ev(`document.querySelector('#helplist').scrollTop=900`); await sleep(80); for (let i = 0; i < 4; i++) await ev(`S.mat={ironbar:${i}};U.hud()`);
  ok('the list keeps its place while the game goes on', await ev(`return document.querySelector('#helplist').scrollTop`), 900);
  await ev(`U.panel(null);U.panel('help')`); ok('and when the window was closed', [await ev(`return document.querySelector('#helplist').scrollTop`), await title()], [900, 'Storage chest']);

  // ---- keys ----
  await key('h', 'KeyH'); ok('H closes it', await ev(`return U.isOn('help')`), false); await key('h', 'KeyH'); ok('H opens it', await ev(`return U.isOn('help')`));
  await key('j', 'KeyJ'); ok('J opens the missions instead', await ev(`return [U.isOn('help'),U.isOn('missions')]`), [false, true]); await key('Escape'); ok('Escape closes them, without pausing', await ev(`return [U.isOn('missions'),!!gm.paused]`), [false, false]);
  await key('h', 'KeyH'); await click('#helpq'); await cdp('Input.insertText', { text: 'copper hj' }); ok('typing does not press game keys', await ev(`return [U.isOn('help'),U.isOn('missions'),document.querySelector('#helpq').value]`), [true, false, 'copper hj']);
  await type('copper'); await key('ArrowDown'); await key('ArrowDown'); const second = (await rowIds())[1]; await key('Enter'); ok('arrows and Enter open a page from the list', await ev(`return [document.querySelector('.fgrow.on').dataset.x.slice(8),document.activeElement.dataset.x?.slice(8)]`), [second, second]);
  await key('ArrowUp'); await key('ArrowUp'); ok('and back up to the search field', await ev(`return document.activeElement.id`), 'helpq');
  await key('Escape'); ok('Escape clears the search first', await ev(`return [document.querySelector('#helpq').value,U.isOn('help')]`), ['', true]); await key('Escape'); ok('then closes', await ev(`return U.isOn('help')`), false);

  // ---- new pages ----
  await ev(`for(const k of ['dust','bat','map'])S.les[k]=2;U.hud()`); ok('new pages only put a number on the button', [await badge(), await ev(`return [U.anyPanel(),document.querySelector('#bhelp').getAttribute('aria-label')]`)], ['3', [false, 'Field Guide, 3 new pages']]);
  await click('#bhelp'); ok('they come first, and the one you see counts as read', [(await rowIds()).slice(0, 3).sort(), await badge()], [['les:bat', 'les:dust', 'les:map'], '2']);
  ok('the first new page is shown', await ev(`const r=document.querySelector('#helplist .fgrow');return r.classList.contains('on')&&!r.querySelector('.new')&&document.querySelectorAll('#helplist .new').length===2`));
  await shot('desktop-new'); await ev(`U.panel(null)`); ok('closing the window does not lose the others', await badge(), '2');
  await click('#bhelp'); await click('[data-x="fg:read"]'); ok('all can be marked as read', [await badge(), await ev(`return Object.values(S.les).includes(2)`)], [null, false]);
  await ev(`delete S.les.dust;S.objs=S.objs.filter(o=>o.k!=='solar');S.tech={};U.hud()`); ok('a page that has not come up yet is not in the list, but can be found', [(await rowIds()).includes('les:dust'), (await find('dusty panels')).main[0], await ev(`return S.les.dust||0`)], [false, 'Dusty panels', 0]);
  await sleep(700); ok('and stays unseen after you looked at it', await ev(`return S.les.dust||0`), 0);
  await find(''); await ev(`S.les.dust=S.les.bat=2;U.hud()`); await type('dusty panels'); ok('a new page beside the search results is not read at once', [(await title()), await ev(`return S.les.dust`)], ['Dusty panels', 2]);
  await type('dust'); await type('solar panel'); await sleep(700); ok('nor when it flashes by while typing', [await title() !== 'Dusty panels', await ev(`return S.les.dust`)], [true, 2]);
  await type('dusty panels'); await sleep(700); ok('but it is after a moment, and only that one', [await ev(`return [S.les.dust,S.les.bat,!!document.querySelector('${open('les:dust')} .new')]`), await badge()], [[1, 2, false], '1']);
  await find(''); await ev(`S.les.dust=S.les.bat=1`);

  // ---- missions ----
  await ev(`S.gh=0;S.mi=9;S.did={walk:1,ship:1,pod:1,craft:1,pan:1,zoom:1};delete S.gx;U.panel(null)`);
  ok('missions stay one quiet line until you ask', await ev(`return [U.isOn('missions'),document.querySelector('#guide').className]`), [false, 'on line']);
  await click('#bmis'); await shot('desktop-missions');
  ok('the current mission, with the progress of its chapter', await ev(`const e=document.querySelector('#missioninfo');return [e.querySelector('h3').textContent,e.querySelector('.fghero small').textContent,e.querySelector('.fgbarline').getAttribute('aria-valuenow'),[...e.querySelectorAll(':scope>.mstep')].map(d=>d.className.replace('mstep','').trim()),e.textContent.includes('Print Cable (1 iron plate)')]`), ['Print a solar panel and cable', 'Power · 2 of 7 complete', '2', ['done', 'done', 'now', '', '', '', ''], true]);
  ok('every mission is in there once, with its text', await ev(`const G=await import('/js/guide.js'),t=[...document.querySelectorAll('#missioninfo .mstep')].map(d=>d.textContent);return [t.length===G.MI.length,G.MI.filter(m=>!t.some(x=>x.includes(m[1])&&x.includes(G.how(m[2])))).map(m=>m[1])]`), [true, []]);
  ok('the line in the corner makes room', await ev(`return document.querySelector('#guide').className`), '');
  await click('#missioninfo .mchap summary'); await ev(`U.hud();U.hud()`); ok('a finished chapter opens and stays open', await ev(`const c=document.querySelector('.mchap');return [c.open,c.querySelector('em').textContent]`), [true, '✓ 7/7']);
  ok('it follows the game', await ev(`S.mi=10;U.hud();return [document.querySelector('#missioninfo h3').textContent,document.querySelector('#missioninfo .fghero small').textContent]`), ['Place the panel', 'Power · 3 of 7 complete']);
  // what is open, the focus and the place on the page stay while the game goes on
  const at0 = () => ev(`const a=document.activeElement;return a.closest('details')?.dataset.k||a.dataset.k||a.tagName`), opened = () => ev(`return [...document.querySelectorAll('#missioninfo details[open]')].map(d=>d.dataset.k).sort()`);
  await ev(`for(const k of ['chapter:Trade','step:9'])document.querySelector('#missioninfo [data-k="'+k+'"]').open=true;const e=document.querySelector('#missioninfo');e.scrollTop=150;document.querySelector('[data-k="chapter:Trade"] summary').focus({preventScroll:true})`);
  const keptOpen = ['chapter:Landing', 'chapter:Trade', 'step:9'];
  await ev(`S.mi=11;U.hud()`); ok('the next step leaves open chapters, focus and position alone', [await opened(), await at0(), await ev(`return document.querySelector('#missioninfo').scrollTop`)], [keptOpen, 'chapter:Trade', 150]);
  await ev(`document.querySelector('[data-k="hint"]').focus()`); for (const [k, want] of [['Enter', 1], ['Enter', 0]]) { await key(k); ok(`the hint button keeps the focus, and chapters stay open (${want})`, [await ev(`return S.gh`), await opened(), await at0()], [want, keptOpen, 'hint']); }
  await ev(`document.querySelector('[data-k="step:11"] summary').focus();S.mi=13;U.hud();S.mi=14;U.hud()`); ok('a step whose chapter is done hands the focus to its chapter', [await opened(), await at0()], [keptOpen, 'chapter:Power']);
  await ev(`document.querySelector('#missioninfo .fgline button').focus();S.mi=17;U.hud();S.mi=9;U.hud()`); ok('the focus never leaves the window', await ev(`return document.querySelector('#missioninfo').contains(document.activeElement)`));
  // links out of the missions
  const links = i => ev(`S.mi=${i};U.hud();return [...document.querySelectorAll('#missioninfo .fghero~.fgline')][0].textContent&&[...document.querySelector('#missioninfo .fgline').querySelectorAll('button')].map(b=>b.dataset.x.slice(6))`), mi = async t => ev(`return (await import('/js/guide.js')).MI.findIndex(m=>m[1]===${JSON.stringify(t)})`);
  for (const t of ['Water it', 'Plant lettuce']) { const l = await links(await mi(t)); ok(`"${t}" links to the garden bed`, [l.includes('rec:beds'), l.includes('rec:cot')], [true, false]); }
  await click('#missioninfo [data-x="fg:go:rec:beds"]'); ok('and opens it', await title(), 'Garden bed');
  await click(cat('Crops')); await type('potato'); await ev(`S.mi=10;U.panel('missions')`); await click('#missioninfo [data-x="fg:go:rec:solar"]').catch(() => ev(`S.mi=9;U.hud();document.querySelector('#missioninfo [data-x="fg:go:rec:solar"]').click()`));
  ok('a filter and search that hide the page are cleared', await ev(`const r=document.querySelector('.fgrow.on'),a=r.getBoundingClientRect(),b=document.querySelector('#helplist').getBoundingClientRect();return [document.querySelector('#helpcats .on').textContent,document.querySelector('#helpq').value,r.dataset.x.slice(8),a.top>=b.top&&a.bottom<=b.bottom,document.activeElement.textContent]`), ['All', '', 'rec:solar', true, 'Solar panel']);
  await click(cat('Recipes')); await type('solar'); await ev(`S.mi=9;U.panel('missions');document.querySelector('#missioninfo [data-x="fg:go:rec:solar"]').click()`); ok('a filter and search that show it stay', await ev(`return [document.querySelector('#helpcats .on').textContent,document.querySelector('#helpq').value]`), ['Recipes', 'solar']);
  await type(''); await click(cat('All')); await ev(`S.mi=10;S.gh=0;U.panel('missions')`);
  await click('#missioninfo [data-x="ghide:1"]'); ok('the hint can be hidden and shown', await ev(`const a=S.gh;document.querySelector('#missioninfo [data-x="ghide:0"]').click();return [a,S.gh]`), [1, 0]);
  await click('#missioninfo [data-x="fg:go:rec:solar"]'); ok('an item in a mission opens its page', [await ev(`return [U.isOn('missions'),U.isOn('help')]`), await title()], [[false, true], 'Solar panel']);
  await find('missions'); ok('searching for missions finds them, with the way to their window', [(await rowIds())[0].slice(0, 4), await ev(`return !!document.querySelector('#helppage [data-x="fg:missions"]')`)], ['mis:', true]); await find('');
  ok('all done', await ev(`S.mi=99;U.panel('missions');const e=document.querySelector('#missioninfo');const r=[e.querySelector('h3').textContent,e.querySelectorAll('.mchap.done').length,!!e.querySelector('[data-x^="ghide"]')];U.panel(null);return r`), ['All missions complete', 8, false]);

  // ---- saves ----
  ok('a save keeps what was read, and nothing of the window', await ev(`S.les.bat=2;S.les.map=1;S.mi=12;S.gh=0;const a=V.merge(JSON.parse(JSON.stringify(S)));const r=[a.les.bat,a.les.map,a.mi,a.gh,a.v===S.v,Object.keys(a).filter(k=>!(k in V.fresh())&&!(k in S))];S.les.bat=1;return r`), [2, 1, 12, 0, true, []]);

  // ---- phone ----
  await size(390, 844, true); await ev(`S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));U.panel(null)`); await tap('#bhelp');
  ok('phone: first the list', [await title(), (await rowIds()).length > 150], [null, true]);
  await tap(cat('Recipes')); await type('iron'); await shot('phone-search'); await ev(`document.querySelector('#helplist').scrollTop=200`); await sleep(80); const place = await ev(`return document.querySelector('#helplist').scrollTop`), id = (await rowIds())[4];
  await ev(`document.querySelector('[data-x="fg:open:${id}"]').click()`); ok('phone: a page takes the whole window', [!!await title(), await ev(`return document.querySelector('#helplist').getClientRects().length+document.querySelector('#helpq').getClientRects().length`)], [true, 0]);
  await tap('#helppage [data-x^="fg:go:"]'); await tap('#helpback'); ok('phone: Back first undoes the link', await ev(`return U.isOn('help')&&document.querySelector('#help').classList.contains('reading')`));
  await tap('#helpback'); ok('phone: then the list is as you left it', [place > 0, await ev(`return [document.querySelector('#helplist').scrollTop,document.querySelector('#helpq').value,document.querySelector('#helpcats .on').textContent]`)], [true, [place, 'iron', 'Recipes']]);
  await ev(`document.querySelector('[data-x="fg:open:${id}"]').click()`); await key('Escape'); ok('phone: Escape also goes back to the list', [await title(), await ev(`return U.isOn('help')`)], [null, true]);
  await tap('#helpq'); await type('slim planter'); await tap(open('rec:slim')); const way = [await title()]; await tap(go('les:planters')); way.push(await title()); await tap(go('rec:pot')); way.push(await title()); await shot('phone-planter'); for (let i = 0; i < 3; i++) { await tap('#helpback'); way.push(await title()); }
  ok('phone: from a slim planter to its lesson and the pot, and all the way back', [way, (await rowIds())[0]], [['Slim planter', 'Slim planters and pots', 'Plant pot', 'Slim planters and pots', 'Slim planter', null], 'rec:slim']);
  // the list keeps its place when the phone turns, when a new page comes in, and both
  const top = () => ev(`const l=document.querySelector('#helplist'),y=l.getBoundingClientRect().top,r=[...l.querySelectorAll('.fgrow')].find(b=>b.getBoundingClientRect().bottom>y+.5);return [r.dataset.x.slice(8),Math.round(l.scrollTop)]`);
  ok('phone: nothing but the game moves the list', await ev(`return getComputedStyle(document.querySelector('#helplist')).overflowAnchor`), 'none');
  for (const [c, q, y] of [['Recipes', '', 1500], ['Recipes', 'iron', 700], ['All', '', 9000], ['All', 'copper', 1100]]) {
    await tap(cat(c)); await type(q); await ev(`document.querySelector('#helplist').scrollTop=${y}`); await sleep(120); const was = await top();
    await size(844, 390, true); await sleep(150); const wide = await top(); await size(390, 844, true); await sleep(150); const back = await top();
    ok(`phone: ${c} "${q}" turned and back`, [was[1] > 300, wide[0], back], [true, was[0], was]);
  }
  await type(''); await ev(`document.querySelector('#helplist').scrollTop=3000`); await sleep(120); const before = await top(); await ev(`S.les.bat=2;U.hud()`); await sleep(120); const pushed = await top();
  ok('phone: a new page above does not push the list away', [pushed[0], pushed[1] > before[1], (await rowIds())[0]], [before[0], true, 'les:bat']);
  await size(844, 390, true); await sleep(150); const turned = (await top())[0]; await size(390, 844, true); await sleep(150); ok('phone: nor does turning after that', [turned, await top()], [before[0], pushed]);
  await ev(`document.querySelector('[data-x="fg:open:${before[0]}"]').click()`); await size(844, 390, true); await sleep(150); await size(390, 844, true); await ev(`S.les.map=2;U.hud()`); await tap('#helpback'); ok('phone: nor a turn and a new page while reading', (await top())[0], before[0]);
  await ev(`document.querySelector('#helplist').scrollTop=0`); await sleep(120); await ev(`S.les.dust=2;U.hud()`); ok('phone: at the top you see the new page', await ev(`return document.querySelector('#helplist').scrollTop`), 0);
  await ev(`for(const k of ['bat','map','dust'])S.les[k]=1;U.panel(null);U.panel('help')`);
  await type(''); await tap(cat('Recipes')); await shot('phone-list'); await tap(open('rec:solar')); await shot('phone-page');
  await type('controls'); await tap(cat('All')).catch(() => {}); await ev(`document.querySelector('#helplist .fgrow')?.click()`);
  ok('phone: touch wording', await ev(`const t=document.querySelector('#helppage').textContent;return [t.includes('Press and hold'),t.includes('Shift')]`), [true, false]);
  await tap('#helpback'); await type('');

  // ---- every size: nothing overlaps, is cut off or is too small to tap ----
  const hintFits = () => ev(`const q=document.querySelector('#helpq'),s=getComputedStyle(q),g=document.createElement('canvas').getContext('2d'),bad=[];g.font=s.fontSize+' '+s.fontFamily;for(const c of ['Recipes','Parts','Crops','Guides','Research','All']){document.querySelector('[data-x="fg:cat:'+c+'"]').click();const w=g.measureText(q.placeholder).width,room=q.offsetWidth-['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((n,k)=>n+parseFloat(s[k]),0);if(w>room)bad.push(q.placeholder+' '+w+' > '+room);}return bad`);
  for (const [w, h, phone] of [[390, 844, 1], [320, 568, 1], [844, 390, 1], [667, 375, 1], [768, 1024, 1], [1440, 900], [1000, 730], [700, 600], [500, 700], [1280, 420]]) {
    await size(w, h, phone); await ev(`if(!U.isOn('help'))U.panel('help');U.hud();if(document.querySelector('#help').classList.contains('reading'))document.querySelector('#helpback').click()`); const wide = w > 660;
    ok(`${w}x${h}: the Field Guide fits`, [await fits('help'), await small('help'), !!await title()], [[], [], wide]);
    ok(`${w}x${h}: the text in the search field fits`, await hintFits(), []);
    await ev(`document.querySelector('#helplist .fgrow').click()`); ok(`${w}x${h}: and so does a page`, [await fits('help'), await small('help'), await ev(`return !!document.querySelector('#helplist').getClientRects().length`)], [[], [], wide]);
    if (!wide) await ev(`document.querySelector('#helpback').click()`);
    await ev(`S.mi=9;U.panel('missions')`); ok(`${w}x${h}: the Missions fit`, [await fits('missions'), await small('missions')], [[], []]); await shot(`missions-${w}x${h}`); await ev(`U.panel('help')`); await shot(`guide-${w}x${h}`);
  }
  await size(1440, 900); await click(open('rec:solar')).catch(() => ev(`document.querySelector('[data-x="fg:open:rec:solar"]').click()`)); await size(390, 844, true); const slim = [await title(), await ev(`return !!document.querySelector('#helplist').getClientRects().length`)]; await size(1440, 900); ok('making the window narrow and wide again keeps the page', [slim, await title(), await ev(`return !!document.querySelector('#helplist').getClientRects().length`)], [['Solar panel', false], 'Solar panel', true]);
  await ev(`U.panel('inv')`); ok('another window takes its place', await ev(`return U.isOn('help')`), false);

  ok('the old name is gone', await ev(`const l=await Promise.all(['/index.html','/js/guide.js','/js/ui.js','/js/handbook.js'].map(f=>fetch(f).then(r=>r.text())));return l.flatMap(t=>t.match(/[^\\/ ]*handbook(?!\\.js)[^ ]*/gi)||[])`), []);
  ok('no script errors', errors, []);
  ok('the addresses of the scripts and the checksums are up to date (node stamp.mjs)', spawnSync(process.execPath, [join(root, '..', 'stamp.mjs'), '--check']).status, 0);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
