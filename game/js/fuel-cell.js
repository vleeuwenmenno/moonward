// js/fuel-cell.js - Moonward: the fuel cell, which turns stored hydrogen and oxygen back into power and water.
// Gas leaves the tanks in the same moment as its power and water arrive, so nothing is ever on its way. The settings are on the object: on, mode, level.
// It needs no power itself, so it also starts in a blackout. fuelCells() runs in every step after all demand is known and makes no more than is asked for, so nothing it makes is thrown away.
// What an electrolyser takes is left out of that demand: a fuel cell never makes gas out of gas on purpose
import { gm } from './state.js';
import { daylight } from './data.js';
import { RESERVE, energyText } from './units.js';
import { addWater, capIn, supplyOf, waterIn } from './water.js';
import { nightly, offWord, orderOf, runs } from './gas-pc.js';
import { gasDevs, gasIn, gasMix, gasNet, gasWord, isCell, kept, noteFlow, piped, portId, stray, takeOnly, tankWhy } from './gas.js';

// h2 and o2: the gas of 1 water, as an electrolyser makes it for 4 kWh. kwh, water: what comes back of that, 65% of the power and 90% of the water. The rest is heat and steam. kw: at full speed.
// low: an emergency, just above the point where machines slow down
export const CELL = { kw: 12, h2: 8, o2: 4, kwh: 2.6, water: .9, low: RESERVE.slow + 1 };
export const CELLMODES = { always: 'Always', night: 'At night', emergency: 'Emergency', keep: 'Keep level' };
export const LEVELS = [25, 50, 75];
// cellMode is what it does now: a gas computer can set it to At night. ownMode is what the player chose
export const ownMode = o => o.mode || 'emergency', cellMode = o => orderOf(o)?.mode || ownMode(o), levelOf = o => o.level ?? 50;
export const cells = () => gasDevs().filter(isCell);
// the stored power that Keep level holds. Never lower than an emergency
export const goalOf = (o, cap) => Math.min(cap, Math.max(CELL.low, cap * levelOf(o) / 100));

const TINY = 1e-9, INLET = { h2: 'hydrogen inlet', o2: 'oxygen inlet' }, FULL = CELL.kw / 60;
// what is wrong with its pipes, in words, or ''
function pipeWhy(o) {
  if (!supplyOf('g' + o.id).length) return 'Needs a water pipe to a water tank';
  for (const k in INLET) if (!piped(portId(o, k))) return `Needs a gas pipe on the ${INLET[k]}`;
  if (gasNet(portId(o, 'h2')) === gasNet(portId(o, 'o2'))) return 'Both inlets are one network. Give each gas its own tank';
  for (const k in INLET) {
    const n = gasNet(portId(o, k)), bad = tankWhy(n, INLET[k]).replace(/ side$/, ''), other = stray(gasMix(n), [k]);
    if (bad) return bad;
    if (other) return `There is ${gasWord(other)} at the ${INLET[k]}. Filter it out first`;
  }
  return '';
}
// how much there is of a gas. What an oxygen vent keeps for the air does not count, so this can be less than nothing
const stock = (o, k) => { const p = portId(o, k), n = gasNet(p); return Math.min(gasMix(n)[k] || 0, gasIn(p) - kept(n)); };
const roomFor = s => Math.max(0, capIn(s) - waterIn(s));
const most = (h2, o2, room) => Math.max(0, Math.min(h2 / CELL.h2, o2 / CELL.o2, room / CELL.water));
// what it is short of: 'h2', 'o2', 'water' or ''
function lacks(o) {
  for (const k in INLET) if (stock(o, k) / CELL[k] < TINY) return k;
  return roomFor(supplyOf('g' + o.id)) / CELL.water < TINY ? 'water' : '';
}

// How much this mode wants, in kWh a second. need: what is short without it (less than nothing when there is spare power), e: stored, cap: how much fits, keep: the part of the power that a store keeps, dl: daylight.
// It covers the load, and the batteries give what they hold above the level of the mode. That is worked out for each step and has no on and off level, so it cannot flicker.
// The last RESERVE.keep are for the air and the airlock, so below that every mode fills them up first
function wants({ mode, goal, dark }, dt, { need, e, keep, dl }) {
  const fill = to => need + (to - e) / keep / dt; // charging loses a little, so filling up takes more than what is missing
  if (dark && dl <= .5) mode = 'night'; // only in a forecast, see cellLoad()
  if (mode === 'night' && dl > .5) return 0;
  const p = mode === 'emergency' ? need - Math.max(0, e - CELL.low) / dt : mode === 'keep' ? e < goal ? fill(goal) : need + (goal - e) / dt : need;
  return Math.max(0, p, e < RESERVE.keep ? fill(RESERVE.keep) : 0);
}
// the others first: an emergency is what is left when they cannot
const inTurn = l => [...l.filter(u => u.mode !== 'emergency'), ...l.filter(u => u.mode === 'emergency')];
const unit = (o, cap) => ({ o, mode: cellMode(o), goal: goalOf(o, cap) });
const working = () => cells().filter(o => runs(o) && gm.LINK.has('g' + o.id));

// In the last step: what each one made, in kWh a second, and what it was short of while power was asked for. ran: when it last worked. Not in a save, the first step makes them again
const last = new WeakMap(), short = new WeakMap(), ran = new WeakMap();
// Makes power for a step of dt, and returns how much in kWh a second
export function fuelCells(dt, state) {
  let made = 0;
  for (const o of cells()) { last.delete(o); short.delete(o); for (const k in INLET) noteFlow(portId(o, k), 0); }
  for (const u of inTurn(working().filter(o => !pipeWhy(o)).map(o => unit(o, state.cap)))) {
    const { o } = u, s = supplyOf('g' + o.id), want = Math.min(FULL, wants(u, dt, { ...state, need: state.need - made })) * dt / CELL.kwh, n = Math.min(want, most(stock(o, 'h2'), stock(o, 'o2'), roomFor(s)));
    if (!(n > TINY)) { if (want > TINY) short.set(o, lacks(o)); continue; }
    for (const k in INLET) { takeOnly(portId(o, k), k, n * CELL[k]); noteFlow(portId(o, k), -n * CELL[k] / dt); }
    addWater(s, n * CELL.water); // not waterPlants(): a Water recycler gives nothing back for it
    const p = n * CELL.kwh / dt;
    last.set(o, p); ran.set(o, gm.S.t); made += p;
  }
  return made;
}
// Batteries that a fuel cell keeps at a level are filled that far before an electrolyser counts anything as spare. Otherwise the two would go round
export const cellFloor = cap => working().reduce((a, o) => cellMode(o) === 'keep' ? Math.max(a, goalOf(o, cap)) : a, 0);

// For the forecast: call cellLoad() once, then in every step cellNext() for the power it makes, in kWh a second, and cellGain() for the gas that electrolysers make for it.
// spl: the electrolysers of splitLoad(), which can share its tanks. Water that plants drink or ice brings is not counted
export function cellLoad(cap) {
  const gas = new Map(), room = new Map();
  // dark: a gas computer will use it tonight as backup power, also when it is off by day
  return inTurn(cells().filter(o => (runs(o) || nightly(o)) && gm.LINK.has('g' + o.id) && !pipeWhy(o)).map(o => {
    const s = supplyOf('g' + o.id), key = [...s].sort()[0], H = gasNet(portId(o, 'h2')), O = gasNet(portId(o, 'o2'));
    gas.set(H, stock(o, 'h2')); gas.set(O, stock(o, 'o2')); room.set(key, roomFor(s));
    return { ...unit(o, cap), ...(nightly(o) && { dark: 1, ...(!runs(o) && { mode: 'night' }) }), key, H, O, gas, room };
  }));
}
export function cellNext(l, step, state, spl) {
  let made = 0;
  const add = (m, k, n) => { if (m?.has(k)) m.set(k, m.get(k) + n); };
  for (const u of l) {
    const { key, H, O, gas, room } = u, n = Math.min(Math.min(FULL, wants(u, step, { ...state, need: state.need - made })) * step / CELL.kwh, most(gas.get(H), gas.get(O), room.get(key)));
    if (!(n > TINY)) continue;
    add(gas, H, -n * CELL.h2); add(gas, O, -n * CELL.o2); add(room, key, -n * CELL.water);
    add(spl[0]?.room, H, n * CELL.h2); add(spl[0]?.room, O, n * CELL.o2); add(spl[0]?.water, key, n * CELL.water);
    made += n * CELL.kwh / step;
  }
  return made;
}
// f: the part of full speed the electrolysers had. Call it before splitDone()
export function cellGain(l, spl, f) {
  if (!l.length) return;
  const { gas, room } = l[0], add = (m, k, n) => { if (m.has(k)) m.set(k, m.get(k) + n); };
  for (const u of spl) if (u.n) {
    const n = u.n * f;
    add(gas, u.H, Math.min(n * CELL.h2, u.room.get(u.H))); add(gas, u.O, n * CELL.o2); add(room, u.key, n);
  }
}

// ---------- in words ----------
export const cellKW = o => (last.get(o) || 0) * 60;
// With a full tank it works on the room that others make, and a Water recycler can take that in every other step. Such a gap is not a stop
const gap = o => short.get(o) === 'water' && Math.abs(gm.S.t - ran.get(o)) < 1;
export const cellWorks = o => cellKW(o) > 1e-6 || gap(o);
const LACK = { h2: 'The hydrogen inlet is empty', o2: 'The oxygen inlet is empty', water: 'The water tank is full. It needs room for the water it makes' };
export function cellState(o) {
  const bad = pipeWhy(o), k = !bad && (short.get(o) || lacks(o));
  return bad || (!runs(o) ? offWord(o) : cellWorks(o) ? 'Making power' : k ? k === 'o2' && gasIn(portId(o, 'o2')) > TINY && kept(gasNet(portId(o, 'o2'))) ? 'The rest of the oxygen is kept for the air in your base' : LACK[k]
    : { night: 'Ready, waits for the night', emergency: `Ready, waits until ${energyText(CELL.low)} is stored`, keep: `Ready, the batteries hold ${levelOf(o)}% or more` }[idle(o)] || 'Ready, enough power comes in');
}
// why it rests while it has all it needs
const idle = o => { const m = cellMode(o); return m === 'night' ? daylight() > .5 ? m : '' : m === 'emergency' ? gm.S.power > CELL.low ? m : '' : m; };
// what keeps it from working, for its picture: 'H', 'O', 'W' or ''
export const cellBlocked = o => !runs(o) || cellWorks(o) || pipeWhy(o) ? '' : { h2: 'H', o2: 'O', water: 'W' }[short.get(o) || lacks(o)] || '';
// the power that its gas is good for, in kWh
export const cellHolds = o => pipeWhy(o) ? 0 : most(stock(o, 'h2'), stock(o, 'o2'), Infinity) * CELL.kwh;

// a save from outside can hold anything
export function cleanCells(things) {
  for (const o of things) if (isCell(o)) {
    if (!Object.hasOwn(CELLMODES, o.mode)) delete o.mode;
    if (!LEVELS.includes(o.level)) delete o.level;
  }
}
