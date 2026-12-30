// js/co2.js - Moonward: greenhouse gas. A CO2 scrubber takes carbon dioxide out of the base air and puts it in a gas tank; an injector gives it to the plants in one greenhouse, which then grow faster.
// Every Greenhouse room and every large glass dome has a CO2 level of its own, in gm.S.co2 as units by the square of the place ('6,4', for a dome its north west quarter). Glass corridors and other rooms have none.
// It is apart from the air people breathe (gm.S.air and gm.S.bar): it never harms anyone, and without it plants grow as they always did. gm.S.co2.kept is the gas of a greenhouse that was taken away: the next injector uses that first.
// The scrubber needs power and the injector none, and both go on while the game is closed. How a level makes plants faster is slowOf() in plots.js, with the cap on all growth together
import { gm } from './state.js';
import { gxOf, gyOf } from './world.js';
import { offWord, runs } from './gas-pc.js';
import { domeCorner, isGreen, isTube, kindAt } from './rooms.js';
import { busyX } from './machines.js';
import { useOf } from './plots.js';
import { addGas, gasDevs, gasIn, gasMix, gasNet, gasRoom, gasWord, isInjector, isScrubber, noteFlow, piped, portFlow, portId, refuses, stray, takeOnly, tankWhy } from './gas.js';

// room: units that fill one square to 100%, a dome has four. use: units a second for one plant in a garden bed at 100%, more for a plant that grows faster and less at a lower level.
// boost: how much faster plants grow at 100%, and in a straight line below that. cap: the most that daylight, soil, plant food, breeding and CO2 make of the growth together, see slowOf()
export const CO2 = { room: 5, use: .01, boost: .2, cap: 4 };
// rate: units a second at full power, for kw. The power goes by the gas
export const SCRUB = { rate: .3, kw: 3 };
// rate: units a second. level: what a plain injector holds, levels and def: the choices of an advanced one, in percent
export const INJECT = { rate: .5, level: 50, levels: [50, 75, 100], def: 75 };
// Where CO2 comes from: n in words, rate in units a second of each, count: how many there are now. Industry can be a row here later.
// The base counts as lived in as long as it has air, live and away. What no scrubber takes leaves with the ventilation
export const SOURCES = {
  people: { n: 'People breathing', rate: .04, count: () => gm.S.rooms.length && gm.S.air >= .5 ? 1 : 0 },
  compost: { n: 'Compost bins at work', rate: .1, count: () => gm.S.objs.filter(o => o.k === 'xcompost' && gm.LINK.has('g' + o.id) && busyX(o) && !(o.prog >= 1)).length },
};
export const given = () => Object.values(SOURCES).reduce((a, s) => a + s.rate * s.count(), 0);

const TINY = 1e-9, powered = () => !gm.lampsOff && gm.pace > 0;
export const scrubbers = () => gasDevs().filter(isScrubber), injectors = () => gasDevs().filter(isInjector);

// ---------- places ----------
// { key, x, y, size: in squares, name } of every place that can hold CO2, by square. Worked out again when the rooms change (remap() makes a new gm.KM)
let seen = null, map = null;
export function places() {
  if (seen === gm.KM) return map;
  seen = gm.KM; map = new Map();
  const of = new Map(), n = {};
  for (const r of [...gm.S.rooms].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const kind = kindAt(r);
    if (!isGreen(kind) || isTube(kind)) continue;
    const c = domeCorner(r), [x, y] = c || r, key = x + ',' + y, word = c ? 'Glass dome' : 'Greenhouse';
    if (!of.has(key)) of.set(key, { key, x, y, size: c ? 4 : 1, name: `${word} ${n[word] = (n[word] || 0) + 1}` });
    map.set(r[0] + ',' + r[1], of.get(key));
  }
  return map;
}
export const allPlaces = () => [...new Set(places().values())];
// the place in which the middle of this thing is, or null
export const placeOf = r => places().get(gxOf(r.x + r.w / 2) + ',' + gyOf(r.y + r.h / 2)) || null;
export const holdsMost = p => p.size * CO2.room;
// 0 to 1
export const levelIn = p => p ? Math.min(1, (gm.S.co2?.[p.key] || 0) / holdsMost(p)) : 0;
// how much faster plants grow there before the cap, 0 to CO2.boost. Asked for every plant in every step
export const upAt = r => gm.S.co2 ? CO2.boost * levelIn(placeOf(r)) : 0;
const set = (key, n) => { const l = gm.S.co2 ||= {}; if (n > TINY) l[key] = n; else delete l[key]; if (!Object.keys(l).length) delete gm.S.co2; };
// a greenhouse that is gone leaves its gas for the next injector
function collect() { for (const key in gm.S.co2) if (key !== 'kept' && !allPlaces().some(p => p.key === key)) { const n = gm.S.co2[key]; set(key, 0); set('kept', (gm.S.co2?.kept || 0) + n); } }

// ---------- the scrubber ----------
// what is wrong with its pipe, in words, or ''
function outWhy(o) {
  const p = portId(o, 'out'), n = gasNet(p);
  if (!piped(p)) return 'Needs a gas pipe on the CO2 outlet';
  const bad = tankWhy(n, 'outlet').replace(/ side$/, '') || refuses(n, ['co2']), other = stray(gasMix(n), ['co2']);
  return bad || (other ? `There is ${gasWord(other)} in the tank. Give CO2 a tank of its own` : '');
}
// What the scrubbers can take in a step of dt at full speed: [{ o, n }]. Together never more than there is, or than fits in tanks they share
export function scrubbing(dt) {
  for (const o of scrubbers()) noteFlow(portId(o, 'out'), 0);
  let left = given() * dt;
  const room = new Map(), l = [];
  for (const o of scrubbers()) {
    if (!runs(o) || !gm.LINK.has('g' + o.id) || outWhy(o)) continue;
    const net = gasNet(portId(o, 'out')), fits = room.get(net) ?? gasRoom(portId(o, 'out'), ['co2']), n = Math.min(SCRUB.rate * dt, left, fits);
    room.set(net, fits - Math.max(0, n));
    if (n > TINY) { l.push({ o, n }); left -= n; }
  }
  return l;
}
// in kWh a second
export const scrubUse = (l, dt) => l.reduce((a, u) => a + u.n, 0) / (SCRUB.rate * dt) * SCRUB.kw / 60;
// wt: the working time in this step, less than dt when power is low
export function scrub(l, dt, wt) {
  for (const { o, n } of l) { const p = portId(o, 'out'), got = addGas(p, { co2: n * wt / dt }).co2 || 0; noteFlow(p, got / dt); }
}
// for the forecast, like pumpLoad(). It asks what the scrubbers do now, without touching the flows
export const scrubLoad = () => scrubbers().filter(o => scrubKW(o) > 0).map(o => ({ s: gasRoom(portId(o, 'out'), ['co2']) / portFlow(portId(o, 'out')), kw: scrubKW(o) / (gm.pace || 1) }));
export const scrubKW = o => portFlow(portId(o, 'out')) / SCRUB.rate * SCRUB.kw;
export const scrubWorks = o => scrubKW(o) > 1e-6;
export const scrubState = o => outWhy(o) || (!runs(o) ? offWord(o) : !powered() ? 'No power' : gasRoom(portId(o, 'out'), ['co2']) < TINY ? 'The CO2 tank is full' : !given() ? 'Waits for air to breathe in your base' : scrubWorks(o) ? 'Capturing CO2' : scrubbers().some(q => q !== o && scrubWorks(q)) ? 'Another scrubber takes all there is' : 'Ready');

// ---------- the injector ----------
export const isPlus = o => o.k === 'injectora';
// the level it holds, in percent
export const goalIn = o => isPlus(o) ? o.level ?? INJECT.def : INJECT.level;
export const boostText = level => `${Math.round(CO2.boost * level * 100)}% faster`;
function inWhy(o) {
  const p = portId(o, 'in'), n = gasNet(p);
  if (!placeOf(o)) return 'Only works in a greenhouse. Move it into a Greenhouse room or a large glass dome';
  if (!piped(p)) return 'Needs a gas pipe on the CO2 inlet';
  const bad = tankWhy(n, 'CO2 inlet').replace(/ side$/, ''), other = stray(gasMix(n), ['co2']);
  return bad || (other ? `There is ${gasWord(other)} at the CO2 inlet. Filter it out first` : '');
}
const got = new WeakMap(); // what each one gave in the last step, in units a second, also from what was kept
// Plants use the gas and injectors make up for it. grown: [[q, part]], the plants that grew in this step and for which part of it.
// Use goes down with the level, so a step is worked out as a curve: a long step ends on the same level, with the same gas used, as many short ones, and an injector stops exactly at its level
export function airStep(dt, grown) {
  const all = injectors();
  for (const o of all) { got.delete(o); noteFlow(portId(o, 'in'), 0); }
  if (!gm.S.co2 && !all.length) return;
  collect();
  const eat = new Map(), work = new Map();
  for (const [q, part] of grown) { const p = placeOf(q.r); if (p) eat.set(p, (eat.get(p) || 0) + CO2.use * useOf(q.t, q.p.c) * part); }
  for (const o of all) if (o.on && !inWhy(o)) { const p = placeOf(o); if (!work.has(p)) work.set(p, []); work.get(p).push(o); }
  for (const p of allPlaces()) {
    const have = gm.S.co2?.[p.key] || 0, x = (eat.get(p) || 0) / holdsMost(p) * dt, E = Math.exp(-x), stay = x > TINY ? (1 - E) / x : 1; // stay: the part of what comes in that is still there after the step
    let put = 0;
    for (const o of work.get(p) || []) {
      const want = Math.min((holdsMost(p) * goalIn(o) / 100 - have * E) / stay - put, INJECT.rate * dt);
      if (!(want > TINY)) continue;
      const old = Math.min(want, gm.S.co2?.kept || 0), port = portId(o, 'in');
      if (old > 0) set('kept', gm.S.co2.kept - old);
      const n = takeOnly(port, 'co2', want - old);
      noteFlow(port, -n / dt); got.set(o, (old + n) / dt); put += old + n;
    }
    if (have || put) set(p.key, have * E + put * stay);
  }
}
export const injects = o => got.get(o) || 0;
const pct = v => Math.round(v * 100) + '%';
export const atGoal = o => levelIn(placeOf(o)) * 100 > goalIn(o) - .5;
export const isEmpty = o => !inWhy(o) && !atGoal(o) && gasIn(portId(o, 'in')) < TINY && !(gm.S.co2?.kept > 0) && !(injects(o) > 0);
export function injectState(o) {
  const bad = inWhy(o), at = levelIn(placeOf(o));
  return bad || (!o.on ? 'Switched off' : atGoal(o) ? at * 100 > goalIn(o) + .5 ? `Waits until the level is down to ${goalIn(o)}%` : `Holds ${goalIn(o)}% CO2` : isEmpty(o) ? 'The CO2 inlet is empty' : injects(o) > 0 ? injects(o) < INJECT.rate * .9 && gasIn(portId(o, 'in')) < .1 ? `Uses CO2 as it comes in, now ${pct(at)}` : `Filling, now ${pct(at)} of ${goalIn(o)}%` : 'Ready');
}
// for its picture: it cannot work here or like this
export const blockedIn = o => !!inWhy(o);

// ---------- for the windows and the monitor ----------
// the places with something to read: gas, or an injector
export const read = p => levelIn(p) > .001 || injectors().some(o => placeOf(o) === p);
export const placeBy = key => allPlaces().find(p => p.key === key) || null;

// a save from outside can hold anything
export function cleanCo2(s, things) {
  for (const o of things) if (isInjector(o) && (!isPlus(o) || !INJECT.levels.includes(o.level))) delete o.level;
  const l = s.co2, ok = l && typeof l === 'object' && !Array.isArray(l) ? Object.entries(l).filter(([k, n]) => /^(kept|-?\d+,-?\d+)$/.test(k) && Number.isFinite(n) && n > 0).map(([k, n]) => [k, Math.min(n, k === 'kept' ? 1e4 : 4 * CO2.room)]) : [];
  if (ok.length) s.co2 = Object.fromEntries(ok); else delete s.co2;
}
