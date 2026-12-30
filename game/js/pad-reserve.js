// js/pad-reserve.js - Moonward: the reserve of the landing pad, liquid hydrogen and liquid oxygen for the next flight.
// gm.S.reserve = { lh2, lo2, hold }, in units. It is missing until the pad gets its first liquid. hold: the player took the fuel back, so it stays empty until they choose to fill it again.
// The pad has a cold port for each liquid (PADTANK in world.js, a row in GASDEV) and takes from the cryogenic tanks behind it, without power, also while the rocket is away and while the game is closed.
// The reserve belongs to the pad and not to a flight or an order: it stays when the pad moves or is picked up. It keeps itself cold. A flight on own fuel burns all of it at launch (takeOff in flights.js)
import { gm } from './state.js';
import { addGas, gasFlow, gasMix, gasNet, gasWord, noteFlow, piped, portId, takeOnly } from './gas.js';
import { GASOF, liquefiers, look } from './cryo.js';
import { PADTANK, padTank } from './world.js';
import { timeText } from './time.js';

// what one flight takes, and how long a full tank needs to fill it, in seconds
export const FLIGHT = { lh2: 100, lo2: 50, fill: 100 };
export const LIQUIDS = ['lh2', 'lo2'];
const TINY = 1e-9, SPAN = 120; // the speed is that of the last SPAN seconds
export const inReserve = k => gm.S.reserve?.[k] || 0;
export const holding = () => !!gm.S.reserve?.hold;
export const portOfPad = k => portId(PADTANK, k);
export const reserveFull = () => LIQUIDS.every(k => FLIGHT[k] - inReserve(k) < TINY);

// What really came into the tanks behind each port, second by second: { S, k: { l: [units in each second], n, t } }. Not in a save: after loading it measures again
let seen = null;
const track = k => { if (seen?.S !== gm.S) seen = { S: gm.S }; return seen[k] ??= { l: [], n: 0, t: 0 }; };
function measure(k, dt) {
  const q = track(k);
  q.n += gasFlow(portOfPad(k)).in * dt; q.t += dt;
  if (q.t < 1 - 1e-6) return;
  q.l.push([q.n, q.t]); q.n = q.t = 0;
  while (q.l.length > SPAN) q.l.shift();
  if (q.l.slice(-3).every(e => !(e[0] > 0))) q.l = []; // it stands still: what it did before says nothing about the next time
}
const speedOf = k => { const l = track(k).l, t = l.reduce((a, e) => a + e[1], 0); return t > 0 ? l.reduce((a, e) => a + e[0], 0) / t : 0; };

export function fillPad(dt) {
  if (!padTank()) return;
  for (const k of LIQUIDS) {
    const p = portOfPad(k);
    noteFlow(p, 0);
    if (!piped(p)) continue;
    measure(k, dt);
    if (holding()) continue;
    const n = Math.min(FLIGHT[k] / FLIGHT.fill * dt, FLIGHT[k] - inReserve(k), gasMix(gasNet(p))[k] || 0);
    if (!(n > TINY)) continue;
    store(k, takeOnly(p, k, n));
    noteFlow(p, -n / dt);
  }
}
function store(k, n) { const r = gm.S.reserve ??= {}; r[k] = inReserve(k) + n; }

// what one flight takes, all at once. Only call this when reserveFull()
export function burnReserve() { for (const k of LIQUIDS) { const n = inReserve(k) - FLIGHT[k]; if (n > TINY) gm.S.reserve[k] = n; else delete gm.S.reserve[k]; } }

// Gives the fuel back to the tanks on its ports, as far as it fits, and stops filling. Returns { back, left } in units
export function takeBack() {
  const r = gm.S.reserve ??= {};
  let back = 0;
  r.hold = 1;
  for (const k of LIQUIDS) if (r[k] > 0) {
    const n = Object.values(addGas(portOfPad(k), { [k]: r[k] })).reduce((a, v) => a + v, 0);
    back += n; r[k] -= n; if (!(r[k] > TINY)) delete r[k];
  }
  return { back, left: LIQUIDS.reduce((a, k) => a + inReserve(k), 0) };
}
export function fillAgain() { if (gm.S.reserve) delete gm.S.reserve.hold; }

// How it goes with one liquid: { ready } when it is full, { s } the seconds it still takes, or { why } what it waits for
export function progress(k) {
  const need = FLIGHT[k] - inReserve(k), p = portOfPad(k);
  if (need < TINY) return { ready: true };
  if (holding()) return { why: 'Filling is off' };
  if (!piped(p)) return { why: 'Needs a gas pipe to a cryogenic tank' };
  const n = gasNet(p);
  if (!n.cap) return { why: 'No cryogenic tank on its pipe' };
  // what lies in the tank comes at full speed. The rest comes as fast as it came lately
  const fast = need / (FLIGHT[k] / FLIGHT.fill), rest = need - (gasMix(n)[k] || 0), v = speedOf(k);
  if (rest <= 0) return { s: fast };
  if (track(k).l.length > 2 && v > TINY) return { s: Math.max(fast, rest / v) };
  const makers = liquefiers().filter(o => gasNet(portId(o, 'out')) === n).map(look), q = makers.find(m => !m.why) || makers.find(m => m.code) || makers[0];
  return { why: !q ? `Waiting for ${gasWord(k)}` : q.why ? q.code === 'power' ? 'Waiting for power' : q.code === 'gas' ? `Waiting for ${gasWord(GASOF[k])}` : `Liquefier: ${q.why[0].toLowerCase() + q.why.slice(1)}` : 'Measuring how fast it comes in' };
}
// for the whole reserve, in words
export function reserveState() {
  const l = LIQUIDS.map(progress), why = [...new Set(l.map(q => q.why).filter(Boolean))];
  return l.every(q => q.ready) ? 'Ready for a flight' : why.length ? why.join('. ') : `Ready in ${timeText(roundTime(Math.max(...l.map(q => q.s || 0))))}`;
}
// it is an estimate, so no more exact than that
const roundTime = s => s < 60 ? Math.ceil(s) : s < 600 ? Math.ceil(s / 5) * 5 : Math.ceil(s / 60) * 60;
export const etaText = q => q.ready ? 'Ready' : q.why || `Ready in ${timeText(roundTime(q.s))}`;

// a save from outside can hold anything
export function cleanReserve(s) {
  const r = s.reserve;
  if (!r || typeof r !== 'object' || Array.isArray(r)) { delete s.reserve; return; }
  const l = {};
  for (const k of LIQUIDS) if (Number.isFinite(r[k]) && r[k] > 0) l[k] = Math.min(FLIGHT[k], r[k]);
  if (r.hold) l.hold = 1;
  s.reserve = l;
}
