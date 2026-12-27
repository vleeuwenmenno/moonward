// js/sower.js - Little Moon Farm: the Automatic sower. It plants the crop you choose in empty places around it, one place at a time, and pays with harvested crops or their seeds instead of credits.
// An object of its own kind in gm.S.objs: {k:'sower', pick, inv, inList, left, prog}. pick: the chosen crop, or missing. inv: what is in its two input slots: crops, their seeds, or both.
// left: crop -> how many plants an opened crop still pays for, kept for every crop apart. prog: seconds of work done on the current planting.
// pc: the number of the Farm computer it is connected to, or missing. Then the list of that computer says which crop it plants instead of pick, see farmpc.js.
// Like the picker it is no machine from machines.js. Which places it may use is the shared switch of the place itself, autoOn() in plots.js
import { gm } from './state.js';
import { CROPS, ITEMN, KEYS, cropOf, owns } from './data.js';
import { roomFor } from './belts.js';
import { bindIn } from './machines.js';
import { atRest, autoOn, bedId, cropWhy, isSower, manyOf, plantAtRest, spots, spotWhy, within, yieldOf } from './plots.js';
import { P, sow } from './sim.js';
import { sowFx } from './sower-art.js';
import { listed, lookAround, missing, pcOf, promise, sowersOf, wanted } from './farmpc.js';

// reach: from middle to middle, still in reach at exactly this many units. secs: powered seconds for one place. kw: only while it works. PER_CROP: plants from one harvested crop. SOW_SLOTS: one for the crop and one for its seeds, so neither ever stands in the way of the other
export const SOW_R = 60, SOW_S = 4, SOW_KW = 2, PER_CROP = 3, SOW_SLOTS = 2;
export const sowers = () => gm.S.objs.filter(isSower);
export const currentSower = () => gm.S.objs.find(o => o.id === gm.xmId && isSower(o));

// What one piece of item k is worth in here: { crop, plants }, or null when it is nothing to sow with. The only place that knows what counts as seed: a harvested crop is enough for PER_CROP plants, and a seed is one plant
export const sowValue = k => typeof k !== 'string' ? null : Object.hasOwn(CROPS, k) ? { crop: k, plants: PER_CROP } : cropOf(k) ? { crop: cropOf(k), plants: 1 } : null;
// may k go in its slots? The chosen crop and its seeds, or with a computer any crop on the list and its seeds
export const sowTakes = (o, k) => { const c = sowValue(k)?.crop, pc = pcOf(o); return !!c && (pc ? listed(pc, c) : o.pick === c); };
export const bindSower = o => { o.left ??= {}; bindIn(o, k => sowTakes(o, k), SOW_SLOTS); };
const isOf = (k, c) => sowValue(k)?.crop === c;
// for how many plants of crop c it has enough: its own choice, unless a computer asks for another one
export const supply = (o, c = o.pick) => !c ? 0 : (o.left?.[c] || 0) + Object.keys(o.inv || {}).reduce((a, k) => a + (isOf(k, c) ? Math.max(0, o.inv[k]) * sowValue(k).plants : 0), 0);
// Uses what is left of an opened crop c first, then its seeds, and only then opens another crop, until there is enough for n plants. Ask supply() first
function pay(o, n, c) {
  let have = o.left[c] || 0;
  while (have < n) {
    const k = Object.keys(o.inv).filter(k => o.inv[k] > 0 && isOf(k, c)).sort((a, b) => sowValue(a).plants - sowValue(b).plants)[0];
    if (--o.inv[k] <= 0) delete o.inv[k];
    have += sowValue(k).plants;
  }
  if (have > n) o.left[c] = have - n; else delete o.left[c];
}

// does the machine reach this place? Both are { x, y, w, h }, also a ghost
export const sowCovers = (o, plant) => within(o, plant, SOW_R);
// something that is being moved still counts where it stood, until it is put down
const reaches = (o, q) => sowCovers(atRest('g' + o.id, o), plantAtRest(q));
export const sowersOver = q => sowers().filter(o => reaches(o, q));
// may something be sown here at all? A withered plant first has to be cleared by hand
const isFree = q => !q.p.c && !q.p.x && autoOn(q.p);
const fits = (q, c) => !!c && owns(c) && !spotWhy(q, c);
// the crops it should plant now, the most important first: the list of its computer, or its own choice
const orders = o => { const pc = pcOf(o); return pc ? wanted(pc) : o.pick ? [o.pick] : []; };
// the places the player still has a job for. What the player asked for goes first, so the sower keeps off until it is done
const claimed = () => new Set([P.cur, ...P.queue].filter(t => t && (t.k === 'plot' || t.k === 'use')).map(t => t.k === 'plot' ? bedId(t.i) : t.id));

// What every sower does now: sower -> { q: the place it is planting or null, k: the crop for it, short: the first crop with a free place but not enough to plant it, or '' }.
// With a list a crop that is short, or has no place that suits it, does not hold up the next one.
// A place goes to one sower only, and the one that has worked longest chooses first, just like the pickers
let plan = new Map();
export function planSowing(grow) {
  plan = new Map();
  const all = sowers();
  lookAround(grow);
  if (!all.length) return 0;
  const mine = claimed(), free = grow.filter(q => isFree(q) && !mine.has(bedId(q.i))), taken = new Set();
  let busy = 0;
  for (const o of all.sort((a, b) => (b.prog || 0) - (a.prog || 0))) {
    bindSower(o);
    const near = free.filter(q => !taken.has(q.p) && reaches(o, q)), job = { q: null, k: null, short: '' };
    for (const c of near.length ? orders(o) : []) {
      const good = near.filter(q => fits(q, c)), n = supply(o, c), q = good.find(q => n >= manyOf(q.t));
      if (q) { Object.assign(job, { q, k: c }); taken.add(q.p); promise(c, yieldOf(q.t, c)); busy++; break; }
      if (good.length) job.short ||= c;
    }
    plan.set(o, job);
  }
  return busy;
}
// dt: working time, so already slowed down by a lack of power. Paying and planting happen together at the end of the work, so nothing is ever in between
export function tickSowers(dt) {
  for (const [o, { q, k, short }] of plan) {
    if (!q) { if (!short) o.prog = 0; continue; }
    o.prog = (o.prog || 0) + dt;
    if (o.prog < SOW_S - 1e-9) continue;
    const n = manyOf(q.t);
    if (!isFree(q) || !fits(q, k) || supply(o, k) < n) continue; // not possible within one step of the simulation, but a place is never paid for or planted twice
    pay(o, n, k); sow(q, k);
    o.prog = Math.max(0, o.prog - SOW_S);
    if (!gm.away) sowFx(o, q, k, n);
  }
}

// for the picture, the menu and the window. progress: 0 to 1 of the current planting
export function sowerState(o) {
  const { q = null, k = null, short = '' } = plan.get(o) || {}, blackout = !!gm.lampsOff;
  return { active: !!q && !blackout && gm.pace > 0, blocked: !!short, blackout, progress: Math.max(0, Math.min(1, (o.prog || 0) / SOW_S)), crop: (pcOf(o) ? k || short : o.pick) || null, fill: Math.min(1, Object.values(o.inv || {}).reduce((a, v) => a + v, 0) / 64) };
}
// the place that says why crop c has none: one whose soil is right, if there is one, because then only its position is wrong
const bestFor = (l, c) => l.find(q => !cropWhy(q.t, c)) || l[0];
export function sowerInfo(o) {
  const near = spots().filter(q => reaches(o, q)), sum = l => l.reduce((a, q) => a + manyOf(q.t), 0), free = near.filter(isFree);
  const best = o.pick && bestFor(free, o.pick);
  return { places: sum(near), empty: sum(free), fit: sum(free.filter(q => fits(q, o.pick))), off: near.filter(q => !autoOn(q.p)).length, why: best ? spotWhy(best, o.pick) : '' };
}
export function sowerText(o) {
  const { q = null, k = null, short = '' } = plan.get(o) || {}, pc = pcOf(o), low = c => CROPS[c].n.toLowerCase();
  if (gm.lampsOff) return 'No power';
  if (pc?.off) return 'Its farm computer is paused';
  if (pc && !pc.rows.length) return 'Its farm computer has an empty list';
  if (!pc && !o.pick) return 'Choose a crop first';
  if (q) return 'Planting ' + low(k);
  // another crop from the time it was connected to a computer still fills a slot, and it has too little of its own
  const old = !pc && (short || !supply(o)) && Object.keys(o.inv || {}).find(k => o.inv[k] > 0 && !isOf(k, o.pick));
  if (old) return `Take the ${(ITEMN[old] || old).toLowerCase()} out first`;
  if (short) return supply(o, short) ? `Waiting for more ${low(short)}` : 'Waiting for ' + low(short);
  if (pc) return wanted(pc).length ? 'Waiting for an empty place' : 'Enough of everything on the list';
  const n = sowerInfo(o);
  return !n.fit && n.why || 'Waiting for an empty place';
}
// How it goes with one crop on the list of computer pc, in words: { t, on }. on is false when the player has something to do. seen: survey()
export function rowText(pc, r, seen) {
  if (gm.lampsOff) return { t: 'No power', on: false };
  if (pc.off) return { t: 'Paused', on: true };
  if (!missing(r, seen)) return { t: (seen.stock[r.k] || 0) >= r.n ? 'Enough' : 'Enough on the way', on: true };
  const l = sowersOf(pc);
  if (!l.length) return { t: 'No sower connected', on: false };
  if (l.some(o => plan.get(o)?.k === r.k)) return { t: 'Being planted', on: true };
  const all = spots().filter(q => autoOn(q.p) && l.some(o => reaches(o, q))), suits = all.filter(q => fits(q, r.k));
  if (!suits.length) return { t: all.length ? spotWhy(bestFor(all, r.k), r.k) || 'No place for it' : 'No place in reach of its sowers', on: false };
  const free = suits.filter(isFree), can = free.filter(q => l.some(o => reaches(o, q) && supply(o, r.k) >= manyOf(q.t)));
  return !free.length ? { t: 'Waiting for an empty place', on: true } : can.length ? { t: 'Next in line', on: true } : { t: `Put ${CROPS[r.k].n.toLowerCase()} in a connected sower`, on: false };
}
// what is left of opened crops, in words: '2 lettuce, 1 potato'
export const leftText = o => KEYS.filter(k => o.left?.[k] > 0).map(k => `${o.left[k]} ${CROPS[k].n.toLowerCase()}`).join(', ');

// What is left of an opened crop is no item, so it cannot go to the backpack. When a sower is picked up the farm keeps it (gm.S.sowLeft), and the next one that is set up gets all of it
export function keepLeft(o) {
  for (const k in o.left) if (o.left[k] > 0) { gm.S.sowLeft ??= {}; gm.S.sowLeft[k] = (gm.S.sowLeft[k] || 0) + o.left[k]; }
  o.left = {};
}
export function giveLeft(o) { o.left = gm.S.sowLeft || {}; delete gm.S.sowLeft; bindSower(o); }

// a damaged save: things that exist, at most what fits in the slots, and only whole numbers. tidy() in ui.js puts the layout right.
// Two different crops are fine: a connected sower may hold any two things from the list, and they stay when it is disconnected
const whole = (l, known) => Object.fromEntries(Object.entries(l && typeof l === 'object' && !Array.isArray(l) ? l : {}).filter(([k, n]) => known(k) && Number.isFinite(n) && n >= 1).map(([k, n]) => [k, Math.min(999, Math.floor(n))]));
const cleanLeft = l => whole(l, k => Object.hasOwn(CROPS, k));
export function cleanSowers(s, things) {
  for (const o of things) if (isSower(o)) {
    [o.w, o.h] = [16, 16];
    if (typeof o.pick !== 'string' || !Object.hasOwn(CROPS, o.pick)) delete o.pick;
    // when there is too much, its own choice stays first, and of that the smallest pile
    const inv = whole(o.inv, sowValue), mine = k => +isOf(k, o.pick);
    o.inv = {};
    for (const k of Object.keys(inv).sort((a, b) => mine(b) - mine(a) || inv[a] - inv[b])) { const n = Math.min(inv[k], roomFor(o.inv, SOW_SLOTS, k)); if (n > 0) o.inv[k] = n; }
    o.inList = Array.isArray(o.inList) ? o.inList.filter(s => s && typeof s === 'object' && Object.hasOwn(o.inv, s.k)) : [];
    o.left = cleanLeft(o.left);
    o.prog = Number.isFinite(o.prog) ? Math.max(0, Math.min(SOW_S, o.prog)) : 0;
  }
  if (s.sowLeft !== undefined) { s.sowLeft = cleanLeft(s.sowLeft); if (!Object.keys(s.sowLeft).length) delete s.sowLeft; }
}
// What a hatch finds on it: the chosen crop and its seeds go in, nothing comes out. A belt fills one slot of each at most, so whichever of the two comes next on it, the other one never has its place.
// With a computer a hatch brings only what is on the list and still missing, one crop at a time, and that is opened at once: it goes to left and not to a slot, a crop for PER_CROP plants and a seed for one.
// So the line can bring the next crop as soon as the list asks for it, whatever the player put in the slots
export function sowerPort(o) {
  bindSower(o);
  const pc = pcOf(o), at = { name: ITEMN.sower, on: 'g' + o.id, from: null };
  if (pc) return { ...at, why: pc.off ? `${ITEMN.sower}: its farm computer is paused` : pc.rows.length ? '' : `${ITEMN.sower}: its farm computer has an empty list`,
    room: k => { const c = sowValue(k)?.crop; return c && wanted(pc).includes(c) && supply(o, c) < PER_CROP ? 1 : 0; },
    put: k => { const { crop, plants } = sowValue(k); o.left[crop] = (o.left[crop] || 0) + plants; } };
  return { ...at, why: o.pick ? '' : `${ITEMN.sower}: choose a crop first`,
    room: k => sowTakes(o, k) ? Math.max(0, Math.min(roomFor({}, 1, k) - (o.inv[k] || 0), roomFor(o.inv, SOW_SLOTS, k))) : 0,
    put: k => { o.inv[k] = (o.inv[k] || 0) + 1; } };
}
