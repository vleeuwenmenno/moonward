// js/build-menu.js - Moonward: taking something to place. The bar at the bottom shows only what you carry; the Build window shows
// everything you can make, by category (BUILD_CATS and buildCat in data.js), and asks a printer for what you do not have.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { BELTS, BUILD_CATS, FURNI, GATE, INFO, INST, ITEMN, RECIPES, RGRP, STK, TAG, buildCat, canPlace, have, hasPrinter, ic, known, lvl, made, unreleased, up } from './data.js';
import { addTask, P, pod } from './sim.js';
import { mountOf } from './world.js';
import { isData } from './digital.js';
import { infoOf } from './vehicles.js';
import { gasDevs } from './gas.js';
import { printRecipe } from './machines.js';
import { netOf, offWhy, online } from './datanet.js';
import { SHORT, ask, askWhy, batch, hasPrinterOn, leftOf, mostOf, spare } from './requests.js';
import { askState, canAsk } from './ask-ui.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { endMove, putAway, startLay, startPlace } from './input.js';
import { doX, hud, isOn, no, panel, phone, say } from './ui.js';

// ---------- the items ----------
const LINK = { cable: 'data-wire', pipe: 'data-pipe', gpipe: 'data-gpipe', dcable: 'data-dwire' };
const attr = k => LINK[k] || (BELTS.includes(k) ? `data-belt="${k}"` : `data-place="${k}"`);
export const toolSel = k => `[${attr(k)}]`;
const idOf = k => k === 'bed' ? 'beds' : k, itemOf = id => id === 'beds' ? 'bed' : id;
export const placeable = k => canPlace(k) || !!LINK[k] || BELTS.includes(k);
// in the order of the recipes, then what only comes from the shop or the lander
// what goes into something that stands already, from the window or the menu of that. The Build window lists it to print it and says where it goes; it cannot be placed, so it is never in the bar
const FITTED = ['lining', 'panes'], fitted = k => FITTED.includes(k), listable = k => placeable(k) || fitted(k);
const all = () => [...new Set([...RGRP.flatMap(g => g[1].map(itemOf)), ...Object.keys(STK), ...Object.keys(FURNI), ...INST])], order = () => all().filter(placeable);
const carrying = k => gm.S.bag[k] > 0;
const listed = () => all().filter(listable).filter(k => carrying(k) || printRecipe(idOf(k)) || made(k) > 0);
// why a cable or pipe that you carry cannot be used yet, or ''
const stuck = k => k === 'cable' && !gm.S.objs.length ? 'Place something that needs power first' : k === 'gpipe' && !gasDevs().length ? 'Place a gas machine first' : k === 'dcable' && !gm.S.objs.some(isData) ? 'Place a data device first' : '';
// what is being placed, laid or connected now
function inHand() {
  if (gm.arr) return gm.arrD.id === 'new' ? gm.NEW?.k : gm.arrD.fresh ? mountOf(gm.arrD.id)?.k : gm.arrD.unpack;
  if (gm.lay) return gm.lay.k;
  return gm.wire ? gm.wire.gas ? 'gpipe' : gm.wire.data ? 'dcable' : gm.wire.pipe ? 'pipe' : 'cable' : undefined;
}
// take it in hand, or put it away when it is in hand already
function use(k) {
  const same = inHand() === k, why = stuck(k);
  if (same) { if (gm.arr) endMove(false); else putAway(); return; }
  panel(null);
  if (why) { no(why); return; }
  if (LINK[k]) { gm.lay = null; gm.wire = { a: null, ...({ pipe: { pipe: 1 }, gpipe: { gas: 1 }, dcable: { data: 1 } }[k]) }; sfx('tap'); hud(); }
  else if (BELTS.includes(k)) startLay(k);
  else startPlace(k);
}

// ---------- the bar: what you carry ----------
// Everything you carry keeps its place, and so its key (Shift and 1 to 9), for as long as you carry it. Something new gets the first
// free place. The places are not saved: a loaded farm starts in the order of the recipes.
let farm = null, places = [];
function carried() {
  if (farm !== gm.S) { farm = gm.S; places = []; }
  places = places.map(k => k && carrying(k) ? k : null);
  for (const k of order()) if (carrying(k) && !places.includes(k)) { const i = places.indexOf(null); if (i < 0) places.push(k); else places[i] = k; }
  while (places.length && !places.at(-1)) places.pop();
  return places.map((k, i) => ({ k, n: i + 1 })).filter(p => p.k);
}
export function useKey(n) { const p = carried().find(q => q.n === n); if (p) use(p.k); return !!p; }

const MOST = 9, SLOT = () => phone() ? 51 : 86; // the width of a place with its gap, as in style.css
let measured = '', show = 0;
document.fonts?.addEventListener?.('loadingdone', () => { measured = ''; });
// How many places are there? Beside the other buttons when at least four fit there, or everything; otherwise in a row of their own above them
function measure(n) {
  const bar = $('bar'), box = $('carry'), now = [innerWidth, phone(), n, bar.classList.contains('noseed'), $('seeds')._h].join();
  if (now === measured) return;
  measured = now;
  box.style.display = 'none'; bar.classList.remove('two'); bar.style.width = 'max-content';
  const beside = Math.floor((innerWidth - 16 - bar.offsetWidth - 12) / SLOT()), two = beside < Math.min(n, 4);
  bar.style.width = box.style.display = '';
  bar.classList.toggle('two', two);
  show = Math.min(MOST, two ? Math.floor((innerWidth - 16 - 14 + 5) / SLOT()) : beside);
}
// part of hud(), after the seeds
export function carryBar() {
  const l = gm.started && gm.S.stepped ? carried() : [], bar = $('bar');
  bar.classList.toggle('carrying', l.length > 0);
  if (!l.length) { bar.classList.remove('two'); measured = ''; setHTML($('carry'), ''); return; }
  measure(l.length);
  const now = inHand(), all = l.length <= show, some = all ? l : l.slice(0, show - 1), mine = l.find(p => p.k === now);
  if (mine && !some.includes(mine)) some[some.length - 1] = mine;
  setHTML($('carry'), some.map(({ k, n }) => { const why = stuck(k), key = n <= MOST ? n : ''; return `<button class="tool${k === now ? ' on' : ''}" data-k="${k}" ${attr(k)} ${why ? 'aria-disabled="true"' : ''} aria-pressed="${k === now}" aria-label="${ITEMN[k]}, you carry ${gm.S.bag[k]}" title="${ITEMN[k]}. ${why || 'Place it'}${key && ` (Shift+${key})`}">${key && `<kbd>⇧${key}</kbd>`}${ic(k)}<span>${TAG[k] || ITEMN[k]}</span><b>${gm.S.bag[k]}</b></button>`; }).join('')
    + (all ? '' : `<button class="tool more" data-more aria-label="${l.length - some.length} more that you carry" title="Everything you carry"><span>+${l.length - some.length}</span></button>`));
}

// ---------- the Build window ----------
let cat = 'All', want = null;
export function buildReset() { cat = 'All'; want = null; }
// where one that is not in your backpack lies
function lies(k) {
  const S = gm.S, at = (n, small, where) => n > 0 ? { n, small, where } : null;
  return at(gm.DG.comps.reduce((a, c) => a + (c.n[k] || 0), 0), 'in storage', 'in your storage. Take it out at a terminal') || at(S.cargo[k], 'in the lander', 'in the lander cargo')
    || at((S.sh.mat[k] || 0) + (S.sh.out[k] || 0), 'in the shelter', 'in the shelter') || at((S.mat[k] || 0) + (S.out[k] || 0) + S.objs.reduce((a, o) => a + (o.k === 'xprinter' ? (o.out?.[k] || 0) + (o.inv?.[k] || 0) : 0), 0), 'in a printer', 'in a 3D printer')
    || at(S.objs.reduce((a, o) => a + (o.items?.[k] || 0), 0), 'in a chest', 'in a chest') || at(S.salv.reduce((a, c) => a + (c.items[k] || 0), 0), 'in a crate', 'in a salvage crate') || S.vehicles.map(v => at(v.items[k], `in the ${infoOf(v).n}`, `in the trunk of the ${infoOf(v).n}`)).find(Boolean) || at(S.hop?.[k], 'in the hopper', 'in the airlock hopper');
}
// what the printers are doing about it: {small, text}, or null
function making(k) {
  const id = idOf(k), asks = gm.S.asks.filter(a => a.what === id && leftOf(a) > 0), left = asks.reduce((a, q) => a + leftOf(q), 0) * batch(id);
  const busy = [gm.S, gm.S.sh, ...gm.S.objs].some(s => s.job?.id === id), waits = asks[0] && askState(asks[0]);
  return busy ? { small: 'Printing', text: left ? `Printing, ${left} to go.` : 'A 3D printer is making this.' } : asks.length ? { small: 'Asked for', text: `Asked for ${left}. ${waits}.` } : null;
}
const lack = (cost, n, has) => Object.keys(cost).filter(m => has(m) < cost[m] * n).map(m => `${(cost[m] * n - has(m)).toLocaleString('en-US')} × ${ITEMN[m].toLowerCase()}`).join(', ');
// Which terminal takes a request for n prints of this, and why not when none does. walk: a printer you can go to yourself
function plan(k, n) {
  const id = idOf(k), q = printRecipe(id), any = hasPrinter() || !!pod() || gm.S.objs.some(o => o.k === 'xprinter'), walk = !!pod() || !!up('printer');
  const terms = gm.S.objs.filter(o => o.k === 'dterm'), live = terms.filter(o => online(netOf(o)));
  if (!any) return { why: 'You have no 3D printer yet' };
  if (!canAsk()) return { walk, why: 'To print from here you need the project Print requests' };
  if (!terms.length) return { walk, why: 'To print from here you need a storage terminal' };
  if (!live.length) return { walk, why: 'Storage: ' + offWhy(terms[0]).toLowerCase() };
  const tries = live.map(o => ({ o, c: netOf(o), why: askWhy(netOf(o), id, n) })), best = tries.find(t => !t.why) || tries.find(t => hasPrinterOn(t.c)) || tries[0];
  return { ...best, walk, why: best.why === SHORT ? `Not enough in storage. Missing: ${lack(q.cost, n, m => spare(best.c, m))}` : best.why };
}

const tile = (k, now) => {
  const n = gm.S.bag[k] || 0, name = TAG[k] || ITEMN[k];
  if (n && !fitted(k)) { const why = stuck(k); return `<button class="btile${k === now ? ' on' : ''}" data-k="${k}" ${attr(k)} ${why ? 'aria-disabled="true"' : ''} aria-label="${ITEMN[k]}, you carry ${n}. ${why || 'Place it'}" title="${ITEMN[k]}">${ic(k)}<span>${name}</span>${why ? `<small>${why}</small>` : ''}<b>${n}</b></button>`; }
  const q = printRecipe(idOf(k)), s = making(k)?.small || (l => l && `${l.n} ${l.small}`)(lies(k));
  return `<button class="btile${n ? '' : ' none'}${k === want ? ' sel' : ''}" data-want="${k}" aria-pressed="${k === want}" aria-label="${ITEMN[k]}, you carry ${n || 'none'}${s ? ', ' + s : ''}" title="${ITEMN[k]}">${ic(k)}<span>${name}</span>${s ? `<em>${s}</em>` : ''}${q ? `<small>${Object.keys(q.cost).map(m => `<i>${ic(m)}${q.cost[m]}</i>`).join('')}</small>` : ''}<b>${n}</b></button>`;
};
function details(k) {
  const id = idOf(k), r = RECIPES.find(a => a[0] === id), q = printRecipe(id), at = lies(k), busy = making(k);
  let h = `<div class="dhead">${ic(k)}<div><b>${ITEMN[k]}</b><small>${r ? r[2] : ''}</small></div></div>`;
  if (fitted(k)) h += `<p class="note">${INFO[k]}</p>`;
  if (at) h += `<p class="good">You have ${at.n} ${at.where}.</p>`;
  if (busy) h += `<p class="good">${busy.text}</p>`;
  if (q) {
    const one = plan(k, 1), five = STK[id] && !one.why ? plan(k, 5) : null, has = m => one.c ? spare(one.c, m) : have(m);
    h += `<div class="bneed">${Object.keys(q.cost).map(m => `<span class="${has(m) >= q.cost[m] ? 'ok' : 'no'}">${ic(m)}${ITEMN[m]} <b>${has(m).toLocaleString('en-US')}/${q.cost[m]}</b></span>`).join('')}</div>`;
    h += `<p class="${one.why ? 'bwhy' : 'note'}">${one.why ? one.why + '.' : `${batch(id) > 1 ? `One print makes ${batch(id)}. ` : ''}It goes to your storage. Take it out at a terminal.`}</p>`;
    h += `<div class="bact"><button data-bprint="1" ${one.why ? 'disabled' : ''}>Print 1</button>${STK[id] ? `<button data-bprint="5" ${five && !five.why ? '' : 'disabled'} title="${five?.why ? `Enough for ${mostOf(one.c, id)}` : 'Five prints'}">Print 5</button>` : ''}${one.why && one.walk ? '<button data-bgo>Go to the printer</button>' : ''}`;
  } else h += '<div class="bact">';
  return h + (k === 'belt' && Object.keys(gm.S.belts).length ? '<button data-k="belt">Pick up belts</button>' : '') + '</div>';
}

export function buildPanel() {
  const l = listed(), now = inHand(), mine = l.filter(carrying), of = c => l.filter(k => buildCat(k) === c);
  const cats = [...new Set([...BUILD_CATS, ...l.map(buildCat)])].filter(c => of(c).length);
  if (cat !== 'All' && cat !== 'Carried' && !cats.includes(cat)) cat = 'All';
  if (want && (carrying(want) && !fitted(want) || !l.includes(want))) want = null;
  setHTML($('buildcats'), ['All', 'Carried', ...cats].map(c => `<button class="${c === cat ? 'on' : ''}" data-bcat="${c}" aria-pressed="${c === cat}">${c}${c === 'Carried' ? ` ${mine.length}` : ''}</button>`).join(''));
  const box = $('buildgrid'), top = box.scrollTop, part = (t, a) => `<h3>${t}</h3><div class="bgrid">${a.map(k => tile(k, now)).join('')}</div>`;
  const locked = RECIPES.some(([id]) => listable(itemOf(id)) && GATE[id] !== 'never' && !unreleased(id) && !known(id));
  setHTML(box, (cat === 'Carried' ? mine.length ? part('In your backpack', mine) : '<p class="note">You carry nothing that you can place.</p>' : cats.filter(c => cat === 'All' || c === cat).map(c => part(c, of(c))).join(''))
    + (locked && cat !== 'Carried' ? '<p class="note">More to build comes with Research.</p>' : ''));
  box.scrollTop = top;
  setHTML($('buildinfo'), want ? details(want) : `<p class="note">${gm.touchy ? 'Tap' : 'Click'} what you carry to place it. What is dim has to be printed first.</p>`);
  $('build').classList.toggle('asking', !!want);
}

function print(n) {
  const k = want, p = k && plan(k, n);
  if (!p || p.why || !p.o) { sfx('no'); hud(); return; }
  const why = ask(p.o, idOf(k), n);
  if (why) { say(why); return; }
  sfx('switch'); save(); hud();
}
// to the printer of the base or the shelter, with this recipe chosen
function walk() {
  const k = want;
  gm.selR = idOf(k); gm.craftN = 1;
  if (P.in === 'pod' && pod()) { doX('pod:craft'); return; }
  panel(null);
  addTask(up('printer') ? { k: 'print' } : { k: 'ent', i: 'pod' });
}
// a button in the bar or the Build window; false when it is not one of ours
export function buildClick(b) {
  const d = b.dataset;
  if ('more' in d) { if (!isOn('build')) panel('build'); cat = 'Carried'; hud(); }
  else if (d.bcat) { cat = d.bcat; $('buildgrid').scrollTop = 0; sfx('tap'); hud(); }
  else if (d.want) { want = want === d.want ? null : d.want; sfx('tap'); hud(); if (want) $('buildgrid').querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
  else if (d.bprint) print(+d.bprint);
  else if ('bgo' in d) walk();
  else if (d.k) use(d.k);
  else return false;
  return true;
}
