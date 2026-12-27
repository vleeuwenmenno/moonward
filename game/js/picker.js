// js/picker.js - Little Moon Farm: the Automatic picker. It harvests ripe plants around it, one place at a time, into its own 8 output slots.
// An object of its own kind in gm.S.objs: {k:'picker', out, outList, prog}. out: crop -> how many, prog: seconds of work done on the current harvest.
// It is no machine from machines.js, because it turns nothing into something else: no input, no recipe, no data link, and not in procs().
// Which places it may touch is a setting of the place itself, autoOn() in plots.js, so every automatic farm machine can share it.
import { gm } from './state.js';
import { CROPS, ITEMN, known } from './data.js';
import { SLOTS, outFull, roomFor } from './belts.js';
import { bindOut } from './machines.js';
import { atRest, autoOn, isPicker, manyOf, plantAtRest, spots, within } from './plots.js';
import { reap } from './sim.js';
import { pickFx } from './picker-art.js';

// reach: from middle to middle, still in reach at exactly this many units. secs: powered seconds for one harvest. kw: only while it works
export const PICK_R = 60, PICK_S = 4, PICK_KW = 2;
export const pickers = () => gm.S.objs.filter(isPicker);
export const currentPicker = () => gm.S.objs.find(o => o.id === gm.xmId && isPicker(o));
// the switch on beds and planters only shows up once there is a machine for it
export const knowsAuto = () => known('picker') || gm.S.objs.some(isPicker);

// does the machine reach this place? Both are { x, y, w, h }, also a ghost
export const pickCovers = (o, plant) => within(o, plant, PICK_R);
// something that is being moved still counts where it stood, until it is put down
const reaches = (o, q) => pickCovers(atRest('g' + o.id, o), plantAtRest(q));
const isRipe = q => !!q.p.c && q.p.g >= 1;
// room for the whole harvest, so a growing shelf gives both its plants or none
const fits = (o, q) => !outFull(o.out, q.p.c, manyOf(q.t));

// What every picker does now: picker -> { q: the place it is harvesting or null, full: something ripe waits, but there is no room for it }.
// A place goes to one picker only. The one that has worked longest on its harvest chooses first, so nobody takes over work that is half done
let plan = new Map();
export function planPicks(grow) {
  plan = new Map();
  const all = pickers();
  if (!all.length) return 0;
  const ripe = grow.filter(q => isRipe(q) && autoOn(q.p)), taken = new Set();
  let busy = 0;
  for (const o of all.sort((a, b) => (b.prog || 0) - (a.prog || 0))) {
    bindOut(o);
    const near = ripe.filter(q => !taken.has(q.p) && reaches(o, q)), q = near.find(q => fits(o, q)) || null;
    if (q) { taken.add(q.p); busy++; }
    plan.set(o, { q, full: !q && near.length > 0 });
  }
  return busy;
}
// dt: working time, so already slowed down by a lack of power. A harvest happens at once at the end of the work: the crop is on the plant or in the output, never in between
export function tickPickers(dt) {
  for (const [o, { q, full }] of plan) {
    if (!q) { if (!full) o.prog = 0; continue; }
    o.prog = (o.prog || 0) + dt;
    if (o.prog < PICK_S - 1e-9) continue;
    if (!isRipe(q) || !fits(o, q)) continue; // not possible within one step of the simulation, but a plant is never picked twice
    const n = manyOf(q.t), k = reap(q);
    o.out[k] = (o.out[k] || 0) + n;
    o.prog = Math.max(0, o.prog - PICK_S);
    if (!gm.away) pickFx(o, q, k, n);
  }
}

// for the picture, the menu and the window. progress: 0 to 1 of the current harvest
export function pickerState(o) {
  const { q = null, full = false } = plan.get(o) || {}, blackout = !!gm.lampsOff;
  return { active: !!q && !blackout && gm.pace > 0, blocked: full, blackout, progress: Math.max(0, Math.min(1, (o.prog || 0) / PICK_S)), crop: q && q.p.c };
}
export function pickerInfo(o) {
  const near = spots().filter(q => reaches(o, q)), sum = l => l.reduce((a, q) => a + manyOf(q.t), 0);
  return { places: sum(near), plants: sum(near.filter(q => q.p.c)), ripe: sum(near.filter(q => isRipe(q) && autoOn(q.p))), off: near.filter(q => !autoOn(q.p)).length };
}
export const pickersOver = q => pickers().filter(o => reaches(o, q));
export function pickerText(o) {
  const s = pickerState(o);
  return s.blackout ? 'No power' : s.blocked ? 'Output is full' : s.crop ? 'Picking ' + (CROPS[s.crop].n).toLowerCase() : 'Waiting for ripe plants';
}

// a damaged save: only whole numbers of crops that fit in the slots, and only layouts that can be read. tidy() in ui.js puts the layout right
export function cleanPickers(things) {
  for (const o of things) if (isPicker(o)) {
    [o.w, o.h] = [16, 16];
    const was = o.out && typeof o.out === 'object' && !Array.isArray(o.out) ? o.out : {};
    o.out = {};
    for (const k of Object.keys(was)) {
      const n = Object.hasOwn(CROPS, k) && Number.isFinite(was[k]) ? Math.min(Math.floor(was[k]), roomFor(o.out, SLOTS, k)) : 0;
      if (n > 0) o.out[k] = n;
    }
    o.outList = Array.isArray(o.outList) ? o.outList.filter(s => s && typeof s === 'object' && Object.hasOwn(o.out, s.k)) : [];
    o.prog = Number.isFinite(o.prog) ? Math.max(0, Math.min(PICK_S, o.prog)) : 0;
  }
}
// what a hatch finds on it: crops come out, nothing goes in
export const pickerPort = o => { bindOut(o); return { name: ITEMN.picker, room: () => 0, put() {}, on: 'g' + o.id, from: o.out, noIn: true, why: 'It only gives crops out' }; };
