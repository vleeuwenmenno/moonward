// js/recycler.js - Little Moon Farm: the Water recycler. It gives back part of the water that plants really took from the tanks it is piped to.
// What it caught and did not give back yet is o.pend on the object; that water is in no tank. Every drop is in one place: a tank, o.pend, or gm.S.recw while no recycler stands
import { gm } from './state.js';
import { addWater, capIn, drink, pipeline, supplyAt, supplyOf, waterIn } from './water.js';
import { fastPart } from './breeding.js';
import { atHome, manyOf, pumpOn, slowOf, spots } from './plots.js';

// share: how much of the water comes back, however many recyclers there are. For each of them, rate: water given back per second, so 2 seconds for a plant that took 1. hold: the most it keeps at once. kw: only while it works
export const RECYCLE = { share: .4, rate: .2, hold: 8, kw: 2 };
// So much water taken at once fills one recycler: hold / share = 20. That is only the size of the buffer and no promise. It is empty again after 40 seconds, and plants can take more before that: with plant food a water tray drinks every 38.4 seconds and roots in a deep bed every 36, and with every step of faster breeding every 32.6 and 30.6,
// a new crop starts with dry soil, so fed lettuce in a glass tray takes 1 about every 19 seconds by day, and by hand a player can water as often as they like.
// So the advice is one recycler for every ADVICE water, which also covers quick harvests. Nothing covers watering by hand all the time, so no text may say that a number is always enough
export const ADVICE = 10;
const TINY = 1e-9;
export const isRecycler = o => !!o && o.k === 'wrecycle';
export const recyclers = () => gm.S.objs.filter(isRecycler);
const powered = () => !gm.lampsOff && gm.pace > 0;
const roomIn = s => Math.max(0, capIn(s) - waterIn(s));

// The groups of joined tanks that have recyclers: { s: the tanks, units: the recyclers with power on them, the oldest first }. of: the same groups by the id of a tank or a recycler.
// Following pipes is slow, so this is kept until things or pipes change. relink() makes a new gm.LINK every time, also after building, moving and loading
let known = null;
function groups() {
  const { objs, pipes } = gm.S, k = known;
  if (k && k.link === gm.LINK && k.objs === objs && k.pipes === pipes && k.nObjs === objs.length && k.nPipes === pipes.length) return k;
  const list = [], of = new Map(), all = recyclers().filter(o => gm.LINK.has('g' + o.id));
  for (const o of all) {
    if (of.has('g' + o.id)) continue;
    const ids = pipeline('g' + o.id), s = supplyOf('g' + o.id);
    if (!s.length) continue;
    const g = { s, units: all.filter(u => ids.includes('g' + u.id)) };
    list.push(g);
    for (const id of [...s, ...g.units.map(u => 'g' + u.id)]) of.set(id, g);
  }
  return known = { link: gm.LINK, objs, pipes, nObjs: objs.length, nPipes: pipes.length, list, of };
}
const groupOf = id => groups().of.get(id);

// Takes n water out of supply s for plants. Every way of watering plants goes through here, and nothing else does.
// n already holds the Water saver and breeding, see drink() in water.js: nothing here may count them again
export function waterPlants(s, n) {
  const took = Math.min(n, waterIn(s)), g = powered() && groupOf(s[0]);
  addWater(s, -n);
  if (g) share(g.units, took * RECYCLE.share);
}
// when a recycler last had no room for caught water, on gm.clock. Only for the warning in its menu, so not in a save
const spilt = new WeakMap(), WARN = 60;
const isFull = o => (o.pend || 0) > RECYCLE.hold - TINY;
// a full buffer only lasts a moment while it gives water back, so the warning stays for a minute. '' when nothing is wrong
export const fullText = o => isFull(o) ? 'Full, new water is lost' : gm.clock - spilt.get(o) < WARN ? 'Was full, lost water' : '';
// Pours n water into these recyclers, the emptiest first, until they stand equally high: then all of them give back at the same time and keep the most room for the next plants. What fits in none of them is gone
function share(units, n) {
  if (!(n > 0)) return;
  const l = units.map(o => o.pend || 0).sort((a, b) => a - b);
  let sum = n, k = 0;
  while (k < l.length && (!k || l[k] < sum / k)) sum += l[k++];
  const height = Math.min(RECYCLE.hold, sum / k);
  for (const o of units) if ((o.pend || 0) < height) o.pend = height;
  if (sum / k - RECYCLE.hold > TINY) for (const o of units) spilt.set(o, gm.clock);
}

// what recyclers can give back in a step of dt at full speed: those with water, as long as their tanks have room. n: how much
export function recycling(dt) {
  const l = [];
  for (const { s, units } of groups().list) {
    let room = roomIn(s);
    for (const o of units) {
      const n = Math.min(o.pend || 0, RECYCLE.rate * dt, room);
      if (n < TINY) continue;
      room -= n;
      l.push({ o, s, n });
    }
  }
  return l;
}
// power goes by the water, so a long step uses as much for the same water as many short ones
export const recycleUse = (l, dt) => l.reduce((a, j) => a + j.n, 0) / (RECYCLE.rate * dt) * RECYCLE.kw / 60;
// wt: the working time in this step, less than dt when power is low
export function recycle(l, dt, wt) {
  for (const { o, s, n: most } of l) {
    let n = most * wt / dt;
    if (o.pend - n < TINY) n = o.pend;
    n = Math.min(n, roomIn(s));
    addWater(s, n);
    o.pend -= n;
    if (!(o.pend > 0)) delete o.pend;
  }
}

// For the forecast, one entry for each group of joined tanks. units: how many recyclers can work at the same time. wait: seconds of work for one recycler that waits now.
// flow: how many recyclers the plants that are watered by drip irrigation or their own tray keep busy on average
export function recycleLoad() {
  const { list } = groups(), load = new Map(list.map(g => [g, { units: g.units.length, wait: Math.min(roomIn(g.s), g.units.reduce((a, o) => a + (o.pend || 0), 0)) / RECYCLE.rate, flow: 0 }]));
  if (list.length) for (const q of spots()) {
    const { p, t } = q;
    if (!p.c || p.g >= 1 || !pumpOn(q) || !atHome(q)) continue; // a tree outside a dome takes no water
    const n = drink(q, true), s = supplyAt(q, n), l = s && load.get(groupOf(s[0]));
    if (l) l.flow += n / slowOf(t, p.c) / 60 * RECYCLE.share / RECYCLE.rate;
  }
  return [...load.values()];
}
// how many of them work in a step, and what waits after it. f: the part of full speed that the power allows
export const busyIn = (l, step) => Math.min(l.units, l.wait / step + l.flow);
export const waitAfter = (l, step, f) => Math.max(0, Math.min(l.units * RECYCLE.hold / RECYCLE.rate, l.wait + ((f > 0 ? l.flow : 0) - busyIn(l, step) * f) * step));

export const recyclerWorks = o => powered() && o.pend > TINY && !!groupOf('g' + o.id) && roomIn(groupOf('g' + o.id).s) > TINY;
export const recyclerState = o => !supplyOf('g' + o.id).length ? 'Needs a pipe to a water tank' : !powered() ? 'No power' : recyclerWorks(o) ? 'Recycling' : isFull(o) ? 'Full, waits for room in the tank' : o.pend > 0 ? 'Waits for room in the tank' : 'Waits until plants get water';
// how many plants drink from these tanks and how many recyclers we advise for them. need goes by the water they take at once: drink(), so less water from breeding always helps, and the Water saver only where a pump waters.
// Faster growth from breeding makes them take that water sooner, so it is divided by fastPart(). That is only for this advice: waterPlants() gives back 40% of what was really taken, however fast it goes. A ripe plant counts too, because the next one takes its place. Null without a tank
export function recyclerFit(o) {
  const g = groupOf('g' + o.id);
  if (!g) return null;
  let plants = 0, water = 0;
  for (const q of spots()) {
    if (!q.p.c || !atHome(q)) continue;
    const many = manyOf(q.t), n = drink(q, pumpOn(q)), s = supplyAt(q, n) || supplyAt(q, 0);
    if (s && groupOf(s[0]) === g) { plants += many; water += n / fastPart(q.p.c); }
  }
  return { units: g.units.length, plants, need: Math.max(1, Math.ceil(water / ADVICE - TINY)) };
}
export const fitText = f => `${f.units}, ${f.units < f.need ? `add ${f.need - f.units} more` : `advice: ${f.need}`}`;
export const pendText = o => `${+(o.pend || 0).toFixed(2)}/${RECYCLE.hold} water`;

// picking one up keeps its water for the next one that is placed, like a tank does. Returns how much it kept
export function keepPend(o) {
  const n = o.pend || 0;
  if (n > 0) { gm.S.recw = (gm.S.recw || 0) + n; delete o.pend; }
  return n;
}
// what picked up recyclers left for the next one, in words, or '' when that is nothing
export const keptText = () => +(gm.S.recw || 0).toFixed(2) ? +gm.S.recw.toFixed(2) + ' water' : '';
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
