// js/recycler.js - Little Moon Farm: the Water recycler. It gives back part of the water that plants really took from the tanks it is piped to.
// What it caught and did not give back yet is o.pend on the object; that water is in no tank. Every drop is in one place: a tank, o.pend, or gm.S.recw while no recycler stands
import { gm } from './state.js';
import { addWater, capIn, refillWater, supplyAt, supplyOf, waterIn } from './water.js';
import { manyOf, pumpOn, spots, useOf } from './plots.js';

// share: how much of the water comes back. rate: water given back per second, so 2 seconds for a plant that took 1. hold: the most it keeps at once. kw: only while it works
export const RECYCLE = { share: .4, rate: .2, hold: 8, kw: 2 };
const TINY = 1e-9;
export const isRecycler = o => !!o && o.k === 'wrecycle';
export const recyclers = () => gm.S.objs.filter(isRecycler);
const linked = o => gm.LINK.has('g' + o.id), powered = () => !gm.lampsOff && gm.pace > 0;
const roomIn = s => Math.max(0, capIn(s) - waterIn(s));

// the one recycler that catches water for this supply: the oldest. More of them on the same tanks add nothing
export const recyclerOf = s => recyclers().find(o => linked(o) && supplyOf('g' + o.id).includes(s[0]));

// Takes n water out of supply s for plants. Every way of watering plants goes through here, and nothing else does.
export function waterPlants(s, n) {
  const took = Math.min(n, waterIn(s)), o = powered() && recyclerOf(s);
  addWater(s, -n);
  if (o) o.pend = Math.min(RECYCLE.hold, (o.pend || 0) + took * RECYCLE.share);
}

// the recyclers that have something to do: water to give back and room for it. secs: how long they need at full speed
export function recycling() {
  const l = [], left = new Map();
  for (const o of recyclers()) {
    if (!(o.pend > 0) || !linked(o)) continue;
    const s = supplyOf('g' + o.id);
    if (!s.length) continue;
    const key = [...s].sort()[0], room = left.get(key) ?? roomIn(s), n = Math.min(o.pend, room);
    if (n < TINY) continue;
    left.set(key, room - n);
    l.push({ o, s, secs: n / RECYCLE.rate });
  }
  return l;
}
// the part of a step of dt that they work, so a long step uses as much power for the same water as many short ones
const part = (j, dt) => Math.min(1, j.secs / dt);
export const recycleUse = (l, dt) => l.reduce((a, j) => a + part(j, dt), 0) * RECYCLE.kw / 60;
// wt: the working time in this step, less than dt when power is low
export function recycle(l, dt, wt) {
  for (const j of l) {
    const { o, s } = j;
    let n = RECYCLE.rate * wt * part(j, dt);
    if (o.pend - n < TINY) n = o.pend;
    n = Math.min(n, roomIn(s));
    addWater(s, n);
    o.pend -= n;
    if (!(o.pend > 0)) delete o.pend;
  }
}

// for the forecast, in kWh a second: what recyclers will use on average for the plants that are watered by drip irrigation or their own tray now
export function recycleAhead() {
  if (!recyclers().length) return 0;
  const busy = new Map();
  for (const q of spots()) {
    const { p, t } = q;
    if (!p.c || p.g >= 1 || !pumpOn(q)) continue;
    const s = supplyAt(q, refillWater() * manyOf(t)), o = s && recyclerOf(s);
    if (o) busy.set(o, (busy.get(o) || 0) + refillWater() * useOf(t, p.c) / 60 * RECYCLE.share / RECYCLE.rate);
  }
  return [...busy.values()].reduce((a, v) => a + Math.min(1, v), 0) * RECYCLE.kw / 60;
}

export const recyclerWorks = o => powered() && recycling().some(j => j.o === o);
export function recyclerState(o) {
  const s = supplyOf('g' + o.id);
  return !s.length ? 'Needs a pipe to a water tank' : !powered() ? 'No power' : recyclerWorks(o) ? 'Recycling' : o.pend > 0 ? 'Waits for room in the tank' : recyclerOf(s) !== o ? 'Not needed, another one does this' : 'Waits until plants get water';
}
export const pendText = o => +(o.pend || 0).toFixed(2) + ' water';

// picking one up keeps its water for the next one that is placed, like a tank does. Returns how much it kept
export function keepPend(o) {
  const n = o.pend || 0;
  if (n > 0) { gm.S.recw = (gm.S.recw || 0) + n; delete o.pend; }
  return n;
}
export function takePend(o) {
  const n = Math.min(RECYCLE.hold, gm.S.recw || 0);
  if (!n) return;
  o.pend = n; gm.S.recw -= n;
  if (!(gm.S.recw > 0)) delete gm.S.recw;
}

// a save from outside can hold anything
export function cleanRecyclers(s, things) {
  for (const o of things) if (isRecycler(o)) { o.w = o.h = 16; if (Number.isFinite(o.pend) && o.pend > 0) o.pend = Math.min(RECYCLE.hold, o.pend); else delete o.pend; }
  if (!(Number.isFinite(s.recw) && s.recw > 0)) delete s.recw;
}
