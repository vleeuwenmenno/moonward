// js/electro.js - Little Moon Farm: the electrolyser, which turns water and power into hydrogen and oxygen, and the oxygen vent, which fills the base from a gas tank.
// Water leaves the tanks in the same moment as its gas goes into others, so nothing is ever on its way. The settings are on the object: on, mode, fill, keep, let (see below).
// The oxygen generator knows nothing of all this. The vent works before it in every step, so it finds the base full and rests; without stored oxygen it works as always
import { gm } from './state.js';
import { RESERVE, energyText } from './units.js';
import { LEAK } from './data.js';
import { addWater, capIn, supplyOf, waterIn } from './water.js';
import { offWord, runs } from './gas-pc.js';
import { addGas, airKeep, AIRKEEP, breathable, gasIn, gasInfo, gasMix, gasNet, gasDevs, gasRoom, isSplitter, isVent, kept, noteFlow, portId, refuses, SLACK, takeOnly, unitText } from './gas.js';

// water: how much it splits in a second at full speed, for kw. h2 and o2: units out of 1 water. So 1 water costs 4 kWh and gives 8 hydrogen and 4 oxygen.
// low, start: with less than low kWh stored it stops, except on surplus power, and it goes on from start. low is where all machines slow down
export const SPLIT = { kw: 8, water: 1 / 30, h2: 8, o2: 4, low: RESERVE.slow, start: RESERVE.slow + 4 };
// 1 unit of oxygen is 1 bar in one room. rate: units a second of one vent
export const VENT = { rate: 2 };
// surplus: only power that is left over once the batteries are full enough. day: by daylight. always: day and night
export const MODES = { surplus: 'Spare power', day: 'By day', always: 'Always' };
export const FILLS = [60, 80, 100], KEEPS = [25, 50, 75];
export const modeOf = o => o.mode || 'surplus', fillOf = o => o.fill ?? 100, keepOf = o => o.keep ?? 50;

const TINY = 1e-9, KWH = SPLIT.kw / 60 / SPLIT.water; // energy for 1 water
const powered = () => !gm.lampsOff && gm.pace > 0;
export const splitters = () => gm.S.objs.filter(isSplitter), vents = () => gm.S.objs.filter(isVent);
const rooms = () => Math.max(1, gm.S.rooms.length);

// ---------- the electrolyser ----------
export const waterKept = (o, s) => capIn(s) * keepOf(o) / 100;
const spareWater = (o, s) => Math.max(0, waterIn(s) - waterKept(o, s));
// what is wrong with its pipes, in words, or ''. Each gas needs tanks of its own: it never puts hydrogen where oxygen is or will be
function pipeWhy(o) {
  if (!supplyOf('g' + o.id).length) return 'Needs a water pipe to a water tank';
  for (const [k, n] of [['o2', 'Oxygen'], ['h2', 'Hydrogen']]) {
    const w = gasNet(portId(o, k)), other = Object.entries(gasMix(w)), all = other.reduce((a, e) => a + e[1], 0), bad = other.find(([g, v]) => g !== k && v > Math.max(all * .01, SLACK.units));
    if (w.gives.size > 1) return 'Hydrogen and oxygen would meet in the same pipes';
    if (bad) return `The tanks for ${n.toLowerCase()} hold ${gasInfo(bad[0]).n.toLowerCase()}`;
    const no = refuses(w, [k]);
    if (!w.every.length && !(k === 'h2' && o.let)) return `${n} outlet needs a gas tank`;
    if (no) return `${n} outlet: ${no[0].toLowerCase()}${no.slice(1)}`;
  }
  return '';
}
// how each one did in the last step: { part: of full speed, why: what held it back }. Not in a save, the first step makes it again
const last = new WeakMap();

// Who can work in a step of dt, and how much water each splits at full power. spare: kWh a second that comes in and nobody uses, e: stored, cap: how much fits, keep: the part of the power that a store keeps, dl: daylight, floor: what a fuel cell keeps in the batteries.
// The same rules make the forecast, with units that look like machines. Machines on spare power come last, so they never count what another one takes
function share(units, dt, { spare, e, cap, keep, dl, floor = 0 }) {
  let left = spare;
  for (const u of [...units.filter(u => u.mode !== 'surplus'), ...units.filter(u => u.mode === 'surplus')]) {
    let n = Math.min(SPLIT.water * dt, u.most);
    u.n = 0;
    if (e < SPLIT.low) u.low = 1; else if (e >= SPLIT.start) u.low = 0;
    if (n < TINY) continue;
    if (u.mode === 'surplus') {
      // batteries first, up to the level the player chose. Above it only what comes in and is left over, so a battery never gives anything back for this
      const over = Math.max(0, Math.min(left, left + (e - Math.max(floor, cap * u.fill / 100)) / keep / dt));
      n = Math.min(n, over * dt / KWH);
      if (n < TINY) { u.why = left > TINY ? 'battery' : 'spare'; continue; }
    } else if (u.mode === 'day' && dl <= .5) { u.why = 'day'; continue; }
    else if (u.low) { u.why = 'low'; continue; }
    u.n = n; u.why = '';
    left -= n * KWH / dt;
  }
  return units;
}
// one entry for each electrolyser that is on and piped well. ice: what the melter still brings into the same tanks counts too, for the forecast
function ready(ice = 0) {
  const l = [], room = new Map(), water = new Map();
  for (const o of splitters()) {
    if (!runs(o) || !gm.LINK.has('g' + o.id)) { last.delete(o); quiet(o); continue; }
    const bad = pipeWhy(o);
    if (bad) { last.set(o, { part: 0, why: 'pipes' }); quiet(o); continue; }
    const s = supplyOf('g' + o.id), key = [...s].sort()[0], H = gasNet(portId(o, 'h2')), O = gasNet(portId(o, 'o2'));
    for (const [n, p] of [[H, 'h2'], [O, 'o2']]) if (!room.has(n)) room.set(n, gasRoom(portId(o, p), [p]));
    if (!water.has(key)) water.set(key, waterIn(s) + (ice && supplyOf('melt').includes(key) ? ice : 0));
    l.push({ o, s, key, H, O, room, water, mode: modeOf(o), fill: fillOf(o), low: o.low });
  }
  for (const u of l) limit(u);
  return l;
}
// the most it can split with the room and the water there is, and what is short
function limit(u) {
  const { o, s, room, water } = u, h = o.let ? Infinity : room.get(u.H) / SPLIT.h2, a = room.get(u.O) / SPLIT.o2, w = Math.max(0, water.get(u.key) - waterKept(o, s));
  u.most = Math.min(h, a, w);
  u.why = w < 1e-6 ? 'water' : a < 1e-6 ? h < 1e-6 ? 'both' : 'o2' : h < 1e-6 ? 'h2' : '';
}
const quiet = o => { for (const p of ['h2', 'o2']) noteFlow(portId(o, p), 0); };

// what the electrolysers can do in this step. Two on the same tanks can plan the same last drop: split() looks again
export function splitting(dt, state) {
  const l = share(ready(), dt, state);
  for (const u of l) {
    if (u.low) u.o.low = 1; else delete u.o.low;
    last.set(u.o, { part: u.n / (SPLIT.water * dt), why: u.why });
    if (!u.n) quiet(u.o);
  }
  return l.filter(u => u.n);
}
// in kWh a second, by the water: a long step uses as much for the same water as many short ones
export const splitUse = (l, dt) => l.reduce((a, u) => a + u.n, 0) * KWH / dt;
// wt: the working time in this step, less than dt when power is low
export function split(l, dt, wt) {
  for (const { o, s, n } of l) {
    const h2 = portId(o, 'h2'), o2 = portId(o, 'o2');
    const w = Math.min(n * wt / dt, spareWater(o, s), gasRoom(o2, ['o2']) / SPLIT.o2, o.let ? Infinity : gasRoom(h2, ['h2']) / SPLIT.h2);
    if (!(w > 0)) { quiet(o); continue; }
    addWater(s, -w);
    addGas(o2, { o2: w * SPLIT.o2 });
    const made = w * SPLIT.h2, got = addGas(h2, { h2: made }).h2 || 0;
    if (o.let && made - got > TINY) o.gone = (o.gone || 0) + made - got; // let out on purpose, and counted
    noteFlow(o2, w * SPLIT.o2 / dt); noteFlow(h2, got / dt);
  }
}

// For the forecast: call splitLoad() once, then in every step splitNext() for the power it takes, in kWh a second, and splitDone() with the part of full speed that was possible
export const splitLoad = () => ready(gm.S.ice * 2);
export const splitNext = (l, step, state) => splitUse(share(l, step, state), step);
export function splitDone(l, f) {
  for (const u of l) if (u.n) { u.room.set(u.O, u.room.get(u.O) - u.n * f * SPLIT.o2); u.room.set(u.H, Math.max(0, u.room.get(u.H) - u.n * f * SPLIT.h2)); u.water.set(u.key, u.water.get(u.key) - u.n * f); }
  for (const u of l) limit(u);
}

const WAITS = { water: 'Leaves the last water for plants and air', o2: 'The oxygen tank is full', h2: 'The hydrogen tank is full', both: 'Both gas tanks are full', battery: 'Waits: the batteries fill first', spare: 'Waits for spare power', day: 'Waits for daylight', low: `Waits until ${energyText(SPLIT.start)} is stored` };
// what it does at this moment: how hard it runs, 0 to 1
export const splitPart = o => runs(o) && powered() ? (last.get(o)?.part || 0) * gm.pace : 0;
export const splitWorks = o => splitPart(o) > .005;
export const splitState = o => pipeWhy(o) || (!runs(o) ? offWord(o) : !powered() ? 'No power' : splitWorks(o) ? 'Splitting water' : WAITS[last.get(o)?.why] || 'Starting');
// which side is stopped, for its picture: 'H', 'O' or ''
export const splitBlocked = o => runs(o) && !splitWorks(o) ? { h2: 'H', o2: 'O', both: 'O' }[last.get(o)?.why] || '' : '';

// ---------- the oxygen vent ----------
const airNets = () => [...new Set(vents().map(o => gasNet(portId(o, 'in'))))].filter(n => n?.cap && breathable(n));
// Fills the base from the tanks, to exactly the setting after the leak of this step. It needs no power, and is the only one that may use the oxygen that is kept. Not while the game is closed: air stands still then
export function breatheStored(dt) {
  let want = (gm.S.setbar / (1 - LEAK * dt) - gm.S.bar) * rooms();
  for (const o of vents()) {
    const p = portId(o, 'in'), got = want > TINY && breathable(gasNet(p)) ? takeOnly(p, 'o2', Math.min(want, VENT.rate * dt), true) : 0;
    want -= got;
    gm.S.bar += got / rooms();
    noteFlow(p, -got / dt);
  }
}
// oxygen that waits for the base, and the seconds it lasts to hold the pressure
export const airStored = () => airNets().reduce((a, n) => a + (gasMix(n).o2 || 0), 0);
export const airLasts = () => airStored() / (LEAK * gm.S.setbar * rooms());
// no tank, no gas or no pure oxygen on its pipe: it has nothing to give
export const ventBlocked = o => { const p = portId(o, 'in'), n = gasNet(p); return !(n?.cap && breathable(n) && gasIn(p) > 1e-6); };
export const ventWorks = o => !ventBlocked(o) && gm.S.bar <= gm.S.setbar + .001;
export function ventState(o) {
  const n = gasNet(portId(o, 'in')), l = Object.keys(gasMix(n));
  return n.ports.length < 2 ? 'Needs a gas pipe to an oxygen tank' : !n.cap ? 'No gas tank on its pipe' : !l.length ? 'No oxygen left, the generator takes over' : !breathable(n) ? `Waits for pure oxygen: there is ${l.map(k => gasInfo(k).n.toLowerCase()).join(' and ')}`
    : gm.S.bar > gm.S.setbar + .001 ? 'The pressure is above the setting' : gm.S.bar < gm.S.setbar - .005 ? 'Filling the base' : 'Holding the pressure';
}
export const keptText = o => unitText(kept(gasNet(portId(o, 'in'))));

// a save from outside can hold anything
export function cleanSplitters(things) {
  for (const o of things) if (isSplitter(o)) {
    if (!Object.hasOwn(MODES, o.mode)) delete o.mode;
    if (!FILLS.includes(o.fill)) delete o.fill;
    if (!KEEPS.includes(o.keep)) delete o.keep;
    if (o.let) o.let = 1; else delete o.let;
    if (o.low) o.low = 1; else delete o.low;
    if (!(Number.isFinite(o.gone) && o.gone > 0)) delete o.gone;
  } else if (isVent(o) && !AIRKEEP.all.includes(o.keep)) delete o.keep;
}
export const isGasMachine = o => isSplitter(o) || isVent(o);
export const anyGasMachine = () => gasDevs().some(isGasMachine);
