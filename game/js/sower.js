// js/sower.js - Little Moon Farm: the Automatic sower. It plants the crop you choose in empty places around it, one place at a time, and pays with harvested crops instead of credits.
// An object of its own kind in gm.S.objs: {k:'sower', pick, inv, inList, left, prog}. pick: the chosen crop, or missing. inv: what is in its one input slot.
// left: crop -> how many plants an opened crop still pays for, kept for every crop apart. prog: seconds of work done on the current planting.
// pc: the number of the Farm computer it is connected to, or missing. Then the list of that computer says which crop it plants instead of pick, see farmpc.js.
// Like the picker it is no machine from machines.js. Which places it may use is the shared switch of the place itself, autoOn() in plots.js
import { gm } from './state.js';
import { CROPS, ITEMN, KEYS, owns } from './data.js';
import { roomFor } from './belts.js';
import { bindIn } from './machines.js';
import { atRest, autoOn, bedId, cropWhy, isSower, manyOf, plantAtRest, spots, within } from './plots.js';
import { P, sow } from './sim.js';
import { sowFx } from './sower-art.js';
import { listed, lookAround, missing, pcOf, promise, sowersOf, wanted } from './farmpc.js';

// reach: from middle to middle, still in reach at exactly this many units. secs: powered seconds for one place. kw: only while it works. PER_CROP: plants from one harvested crop
export const SOW_R = 60, SOW_S = 4, SOW_KW = 2, PER_CROP = 3;
export const sowers = () => gm.S.objs.filter(isSower);
export const currentSower = () => gm.S.objs.find(o => o.id === gm.xmId && isSower(o));

// What one piece of item k is worth in here: { crop, plants }, or null when it is nothing to sow with. The only place that knows what counts as seed: an item that is a seed itself gets a row here with plants: 1
export const sowValue = k => typeof k === 'string' && Object.hasOwn(CROPS, k) ? { crop: k, plants: PER_CROP } : null;
// may k go in its slot? With a computer: any crop on the list, still one kind at a time
export const sowTakes = (o, k) => { const c = sowValue(k)?.crop, pc = pcOf(o); return !!c && (pc ? listed(pc, c) : o.pick === c); };
export const bindSower = o => { o.left ??= {}; bindIn(o, k => sowTakes(o, k)); };
const isOf = (k, c) => sowValue(k)?.crop === c;
// for how many plants of crop c it has enough: its own choice, unless a computer asks for another one
export const supply = (o, c = o.pick) => !c ? 0 : (o.left?.[c] || 0) + Object.keys(o.inv || {}).reduce((a, k) => a + (isOf(k, c) ? Math.max(0, o.inv[k]) * sowValue(k).plants : 0), 0);
// opens crops until there is enough for n plants of crop c, and uses that. Ask supply() first
function pay(o, n, c) {
  let have = o.left[c] || 0;
  while (have < n) {
    const k = Object.keys(o.inv).find(k => o.inv[k] > 0 && isOf(k, c));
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
const fits = (q, c) => !!c && owns(c) && !cropWhy(q.t, c);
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
      if (q) { Object.assign(job, { q, k: c }); taken.add(q.p); promise(c, manyOf(q.t)); busy++; break; }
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
export function sowerInfo(o) {
  const near = spots().filter(q => reaches(o, q)), sum = l => l.reduce((a, q) => a + manyOf(q.t), 0), free = near.filter(isFree);
  return { places: sum(near), empty: sum(free), fit: sum(free.filter(q => fits(q, o.pick))), off: near.filter(q => !autoOn(q.p)).length, why: o.pick && free.length ? cropWhy(free[0].t, o.pick) : '' };
}
export function sowerText(o) {
  const { q = null, k = null, short = '' } = plan.get(o) || {}, pc = pcOf(o), low = c => CROPS[c].n.toLowerCase();
  if (gm.lampsOff) return 'No power';
  if (pc?.off) return 'Its farm computer is paused';
  if (pc && !pc.rows.length) return 'Its farm computer has an empty list';
  if (!pc && !o.pick) return 'Choose a crop first';
  if (q) return 'Planting ' + low(k);
  // another crop from the time it was connected to a computer still fills the slot
  const old = !pc && !supply(o) && Object.keys(o.inv || {}).find(k => o.inv[k] > 0);
  if (old) return `Take the ${low(sowValue(old).crop)} out first`;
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
  if (!suits.length) return { t: all.length ? cropWhy(all[0].t, r.k) || 'No place for it' : 'No place in reach of its sowers', on: false };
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

// a damaged save: a crop that exists, one kind of crop in the slot, and only whole numbers. tidy() in ui.js puts the layout right
const cleanLeft = l => Object.fromEntries(Object.entries(l && typeof l === 'object' && !Array.isArray(l) ? l : {}).filter(([k, n]) => Object.hasOwn(CROPS, k) && Number.isFinite(n) && n >= 1).map(([k, n]) => [k, Math.min(999, Math.floor(n))]));
export function cleanSowers(s, things) {
  for (const o of things) if (isSower(o)) {
    [o.w, o.h] = [16, 16];
    if (typeof o.pick !== 'string' || !Object.hasOwn(CROPS, o.pick)) delete o.pick;
    const inv = cleanLeft(o.inv), k = o.pick && inv[o.pick] ? o.pick : Object.keys(inv)[0];
    o.inv = k ? { [k]: Math.min(inv[k], roomFor({}, 1, k)) } : {};
    o.inList = Array.isArray(o.inList) ? o.inList.filter(s => s && typeof s === 'object' && Object.hasOwn(o.inv, s.k)) : [];
    o.left = cleanLeft(o.left);
    o.prog = Number.isFinite(o.prog) ? Math.max(0, Math.min(SOW_S, o.prog)) : 0;
  }
  if (s.sowLeft !== undefined) { s.sowLeft = cleanLeft(s.sowLeft); if (!Object.keys(s.sowLeft).length) delete s.sowLeft; }
}
// what a hatch finds on it: the chosen crop goes in, nothing comes out
// With a computer a hatch brings only what is on the list and still missing, one crop at a time, and that is opened at once: it goes to left and not to the slot.
// So the line can bring the next crop as soon as the list asks for it, whatever the player put in the slot
export const sowerPort = o => { bindSower(o); const pc = pcOf(o); if (pc) return { name: ITEMN.sower, room: k => { const c = sowValue(k)?.crop; return c && wanted(pc).includes(c) && supply(o, c) < PER_CROP ? 1 : 0; }, put: k => { const { crop, plants } = sowValue(k); o.left[crop] = (o.left[crop] || 0) + plants; }, on: 'g' + o.id, from: null, why: pc.off ? `${ITEMN.sower}: its farm computer is paused` : pc.rows.length ? '' : `${ITEMN.sower}: its farm computer has an empty list` }; return { name: ITEMN.sower, room: k => sowTakes(o, k) ? roomFor(o.inv, 1, k) : 0, put: k => { o.inv[k] = (o.inv[k] || 0) + 1; }, on: 'g' + o.id, from: null, why: o.pick ? '' : `${ITEMN.sower}: choose a crop first` }; };
