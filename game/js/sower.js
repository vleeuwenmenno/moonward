// js/sower.js - Little Moon Farm: the Automatic sower. It plants the crop you choose in empty places around it, one place at a time, and pays with harvested crops or their seeds instead of credits.
// An object of its own kind in gm.S.objs: {k:'sower', pick, inv, inList, left, prog}. pick: the chosen crop, or missing. inv: what is in its input slots: the chosen crop, its seeds, or both.
// left: crop -> how many plants an opened crop still pays for, kept for every crop apart. prog: seconds of work done on the current planting.
// Like the picker it is no machine from machines.js. Which places it may use is the shared switch of the place itself, autoOn() in plots.js
import { gm } from './state.js';
import { CROPS, ITEMN, KEYS, cropOf, owns } from './data.js';
import { roomFor } from './belts.js';
import { bindIn } from './machines.js';
import { atRest, autoOn, bedId, cropWhy, isSower, manyOf, plantAtRest, spots, within } from './plots.js';
import { P, sow } from './sim.js';
import { sowFx } from './sower-art.js';

// reach: from middle to middle, still in reach at exactly this many units. secs: powered seconds for one place. kw: only while it works. PER_CROP: plants from one harvested crop. SOW_SLOTS: one for the crop and one for its seeds, so neither ever stands in the way of the other
export const SOW_R = 60, SOW_S = 4, SOW_KW = 2, PER_CROP = 3, SOW_SLOTS = 2;
export const sowers = () => gm.S.objs.filter(isSower);
export const currentSower = () => gm.S.objs.find(o => o.id === gm.xmId && isSower(o));

// What one piece of item k is worth in here: { crop, plants }, or null when it is nothing to sow with. The only place that knows what counts as seed: a harvested crop is enough for PER_CROP plants, and a seed is one plant
export const sowValue = k => typeof k !== 'string' ? null : Object.hasOwn(CROPS, k) ? { crop: k, plants: PER_CROP } : cropOf(k) ? { crop: cropOf(k), plants: 1 } : null;
export const sowTakes = (o, k) => !!o.pick && sowValue(k)?.crop === o.pick;
export const bindSower = o => { o.left ??= {}; bindIn(o, k => sowTakes(o, k), SOW_SLOTS); };
// for how many plants of its crop it has enough
export const supply = o => !o.pick ? 0 : (o.left?.[o.pick] || 0) + Object.keys(o.inv || {}).reduce((a, k) => a + (sowTakes(o, k) ? Math.max(0, o.inv[k]) * sowValue(k).plants : 0), 0);
// Uses what is left of an opened crop first, then seeds, and only then opens another crop, until there is enough for n plants. Ask supply() first
function pay(o, n) {
  const c = o.pick;
  let have = o.left[c] || 0;
  while (have < n) {
    const k = Object.keys(o.inv).filter(k => o.inv[k] > 0 && sowTakes(o, k)).sort((a, b) => sowValue(a).plants - sowValue(b).plants)[0];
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
const fits = (o, q) => !!o.pick && owns(o.pick) && !cropWhy(q.t, o.pick);
// the places the player still has a job for. What the player asked for goes first, so the sower keeps off until it is done
const claimed = () => new Set([P.cur, ...P.queue].filter(t => t && (t.k === 'plot' || t.k === 'use')).map(t => t.k === 'plot' ? bedId(t.i) : t.id));

// What every sower does now: sower -> { q: the place it is planting or null, short: a place is free, but there are not enough crops for it }.
// A place goes to one sower only, and the one that has worked longest chooses first, just like the pickers
let plan = new Map();
export function planSowing(grow) {
  plan = new Map();
  const all = sowers();
  if (!all.length) return 0;
  const mine = claimed(), free = grow.filter(q => isFree(q) && !mine.has(bedId(q.i))), taken = new Set();
  let busy = 0;
  for (const o of all.sort((a, b) => (b.prog || 0) - (a.prog || 0))) {
    bindSower(o);
    const near = free.filter(q => !taken.has(q.p) && reaches(o, q) && fits(o, q)), n = supply(o), q = near.find(q => n >= manyOf(q.t)) || null;
    if (q) { taken.add(q.p); busy++; }
    plan.set(o, { q, short: !q && near.length > 0 });
  }
  return busy;
}
// dt: working time, so already slowed down by a lack of power. Paying and planting happen together at the end of the work, so nothing is ever in between
export function tickSowers(dt) {
  for (const [o, { q, short }] of plan) {
    if (!q) { if (!short) o.prog = 0; continue; }
    o.prog = (o.prog || 0) + dt;
    if (o.prog < SOW_S - 1e-9) continue;
    const n = manyOf(q.t), k = o.pick;
    if (!isFree(q) || !fits(o, q) || supply(o) < n) continue; // not possible within one step of the simulation, but a place is never paid for or planted twice
    pay(o, n); sow(q, k);
    o.prog = Math.max(0, o.prog - SOW_S);
    if (!gm.away) sowFx(o, q, k, n);
  }
}

// for the picture, the menu and the window. progress: 0 to 1 of the current planting
export function sowerState(o) {
  const { q = null, short = false } = plan.get(o) || {}, blackout = !!gm.lampsOff;
  return { active: !!q && !blackout && gm.pace > 0, blocked: short, blackout, progress: Math.max(0, Math.min(1, (o.prog || 0) / SOW_S)), crop: o.pick || null, fill: Math.min(1, Object.values(o.inv || {}).reduce((a, v) => a + v, 0) / 64) };
}
export function sowerInfo(o) {
  const near = spots().filter(q => reaches(o, q)), sum = l => l.reduce((a, q) => a + manyOf(q.t), 0), free = near.filter(isFree);
  return { places: sum(near), empty: sum(free), fit: sum(free.filter(q => fits(o, q))), off: near.filter(q => !autoOn(q.p)).length, why: o.pick && free.length ? cropWhy(free[0].t, o.pick) : '' };
}
export function sowerText(o) {
  const { q = null, short = false } = plan.get(o) || {};
  if (gm.lampsOff) return 'No power';
  if (!o.pick) return 'Choose a crop first';
  const name = CROPS[o.pick].n.toLowerCase();
  if (q) return 'Planting ' + name;
  if (short) return supply(o) ? `Waiting for more ${name}` : 'Waiting for ' + name;
  const n = sowerInfo(o);
  return !n.fit && n.why || 'Waiting for an empty place';
}
// what is left of opened crops, in words: '2 lettuce, 1 potato'
export const leftText = o => KEYS.filter(k => o.left?.[k] > 0).map(k => `${o.left[k]} ${CROPS[k].n.toLowerCase()}`).join(', ');

// What is left of an opened crop is no item, so it cannot go to the backpack. When a sower is picked up the farm keeps it (gm.S.sowLeft), and the next one that is set up gets all of it
export function keepLeft(o) {
  for (const k in o.left) if (o.left[k] > 0) { gm.S.sowLeft ??= {}; gm.S.sowLeft[k] = (gm.S.sowLeft[k] || 0) + o.left[k]; }
  o.left = {};
}
export function giveLeft(o) { o.left = gm.S.sowLeft || {}; delete gm.S.sowLeft; bindSower(o); }

// a damaged save: things that exist, only one crop and its seeds in the slots, and only whole numbers. tidy() in ui.js puts the layout right
const whole = (l, known) => Object.fromEntries(Object.entries(l && typeof l === 'object' && !Array.isArray(l) ? l : {}).filter(([k, n]) => known(k) && Number.isFinite(n) && n >= 1).map(([k, n]) => [k, Math.min(999, Math.floor(n))]));
const cleanLeft = l => whole(l, k => Object.hasOwn(CROPS, k));
export function cleanSowers(s, things) {
  for (const o of things) if (isSower(o)) {
    [o.w, o.h] = [16, 16];
    if (typeof o.pick !== 'string' || !Object.hasOwn(CROPS, o.pick)) delete o.pick;
    const inv = whole(o.inv, sowValue), of = k => sowValue(k).crop, all = Object.keys(inv), crop = all.some(k => of(k) === o.pick) ? o.pick : all.length ? of(all[0]) : null;
    o.inv = {};
    for (const k of all.filter(k => of(k) === crop).sort((a, b) => inv[a] - inv[b])) { const n = Math.min(inv[k], roomFor(o.inv, SOW_SLOTS, k)); if (n > 0) o.inv[k] = n; }
    o.inList = Array.isArray(o.inList) ? o.inList.filter(s => s && typeof s === 'object' && Object.hasOwn(o.inv, s.k)) : [];
    o.left = cleanLeft(o.left);
    o.prog = Number.isFinite(o.prog) ? Math.max(0, Math.min(SOW_S, o.prog)) : 0;
  }
  if (s.sowLeft !== undefined) { s.sowLeft = cleanLeft(s.sowLeft); if (!Object.keys(s.sowLeft).length) delete s.sowLeft; }
}
// What a hatch finds on it: the chosen crop and its seeds go in, nothing comes out. A belt fills one slot of each at most, so whichever of the two comes next on it, the other one never has its place
export const sowerPort = o => { bindSower(o); return { name: ITEMN.sower, room: k => sowTakes(o, k) ? Math.max(0, Math.min(roomFor({}, 1, k) - (o.inv[k] || 0), roomFor(o.inv, SOW_SLOTS, k))) : 0, put: k => { o.inv[k] = (o.inv[k] || 0) + 1; }, on: 'g' + o.id, from: null, why: o.pick ? '' : `${ITEMN.sower}: choose a crop first` }; };
