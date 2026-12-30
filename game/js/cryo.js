// js/cryo.js - Moonward: the cold side of gas engineering: the liquefier, which turns hydrogen or oxygen into a liquid, and the cryogenic tanks that keep it.
// A liquid is a gas of its own in GASES (lh2, lo2), so gas.js moves, shares and saves it like any other. It only fits on cold ports: see coldWhy() in gas.js.
// A cryogenic tank is a tank that is always reserved for one liquid. It uses power as long as there is something in it. Without power it warms up (o.heat, in seconds of play), and once COLD.grace is over a little boils off.
// That is worked out by the second, so a long step and many short ones give the same. While the game is closed the same rules hold, but one absence never costs a tank more than one night without power would: see awayBoil().
// The reserve of the landing pad has its own file, pad-reserve.js
import { gm } from './state.js';
import { offWord, runs } from './gas-pc.js';
import { CYCLE, timeText } from './time.js';
import { addGas, gasDevs, gasIn, gasMix, gasNet, gasRoom, gasWord, isCryo, isLiquefier, kept, loseGas, noteFlow, piped, portId, stray, takeOnly, tankWhy, unitText, GASDEV } from './gas.js';

// rate: units a second at full power, for kw. 1 unit of gas becomes 1 unit of liquid
export const LIQUEFY = { rate: .5, kw: 8 };
// Tuning, one number each. grace: seconds without cooling before anything is lost (6 hours on the Moon), boil: the part of what is in a tank that boils off in an hour on the Moon after that, so a tank never runs quite empty,
// back: how many times as fast it cools down again. better: what the project Better insulation does to grace and boil. warm: the degrees it gains in the grace period, only to show
export const COLD = { grace: 360, boil: .01, back: 3, better: { grace: 2, boil: .5 }, warm: 8 };
// the liquid of a gas, the gas of a liquid, and how cold it is kept, in degrees Celsius
export const LIQUID = { h2: 'lh2', o2: 'lo2' }, GASOF = { lh2: 'h2', lo2: 'o2' }, DEGREES = { lh2: -253, lo2: -183 };

const TINY = 1e-9, sum = m => Object.values(m || {}).reduce((a, n) => a + n, 0);
const wrapped = () => !!gm.S.tech.insul;
export const graceOf = () => COLD.grace * (wrapped() ? COLD.better.grace : 1);
// the part that boils off in an hour, and in s seconds. Of what is left every time, so many short steps give the same as a long one
export const boilOf = () => COLD.boil * (wrapped() ? COLD.better.boil : 1);
const boiled = (s, part) => s > 0 ? 1 - (1 - part) ** (s / 60) : 0;
export const cryoTanks = () => gasDevs().filter(isCryo), liquefiers = () => gasDevs().filter(isLiquefier);
const linked = o => gm.LINK.has('g' + o.id), powered = () => !gm.lampsOff && gm.pace > 0;

// ---------- cooling ----------
// An empty tank needs none. It cools down with the first liquid that comes in
export const holds = o => sum(o.gas);
export const wantsCold = o => holds(o) > TINY && linked(o);
export const coolKW = o => GASDEV[o.k].cool;
// what the tanks ask for, in kWh a second
export const coolUse = () => cryoTanks().reduce((a, o) => a + (wantsCold(o) ? coolKW(o) : 0), 0) / 60;
// How warm it gets in dt seconds and for how many of those it boils, when cooling works for a part f of the time. Cooling that is slowed down still helps
function warmUp(heat, dt, f, grace) {
  const r = 1 - f - COLD.back * f, to = heat + r * dt;
  return r > 0 && to > grace ? { heat: grace, boils: (to - Math.max(heat, grace)) / r * (1 - f) } : { heat: Math.max(0, Math.min(grace, to)), boils: 0 };
}
// The seconds that each tank boiled during this absence. catchUp() in sim.js starts a new one
let gone = new WeakMap();
export const leaveCold = () => { gone = new WeakMap(); };
// of s seconds of boiling, how many count: all of them live, and in one absence no more than in a night without any power
const nightBoil = () => Math.max(0, CYCLE / 2 - graceOf());
function awayBoil(o, s) {
  if (!gm.away || !(s > 0)) return s;
  const was = gone.get(o) || 0, n = Math.min(s, Math.max(0, nightBoil() - was));
  gone.set(o, was + n);
  return n;
}
// wt: the working time of this step, 0 when machines stand still
export function chill(dt, wt) {
  const grace = graceOf(), rate = boilOf();
  for (const o of cryoTanks()) {
    const have = holds(o);
    if (!(have > TINY)) { delete o.heat; continue; }
    const q = warmUp(o.heat || 0, dt, linked(o) ? wt / dt : 0, grace), lost = have * boiled(awayBoil(o, q.boils), rate);
    if (q.heat > 0) o.heat = q.heat; else delete o.heat;
    if (lost > 0) { loseGas(o, lost); o.gone = (o.gone || 0) + lost; }
  }
}
export const goneOf = () => cryoTanks().reduce((a, o) => a + (o.gone || 0), 0);

// For the forecast: call coldLoad() once and coldNext() in every step, with the part f of the time that machines work. What boils off is counted in boil.n, and boil.at says when that starts
export const coldLoad = () => ({ grace: graceOf(), rate: boilOf(), l: cryoTanks().filter(o => holds(o) > TINY).map(o => ({ heat: o.heat || 0, have: holds(o), link: linked(o) })), n: 0, at: null });
export function coldNext(c, t, step, f) {
  for (const u of c.l) {
    const q = warmUp(u.heat, step, u.link ? f : 0, c.grace), lost = u.have * boiled(q.boils, c.rate);
    u.heat = q.heat; u.have -= lost; c.n += lost;
    if (lost > 0 && c.at === null) c.at = t + Math.max(0, step - q.boils);
  }
}

// the warning that this will happen in the next day, or ''. fc: what forecast() in sim.js said
export function boilText(fc) {
  const b = fc?.boil;
  return !b || b.n < .1 ? '' : `The cold tanks get too little power: ${unitText(b.n)} of liquid fuel ${b.at > 1 ? `will boil off in the coming day, starting in ${timeText(Math.round(b.at))}` : 'will boil off in the coming day'}. ${nightLoss() > 0 ? `While you are away a tank loses at most ${Math.ceil(nightLoss() * 100 - 1e-6)}%` : 'While you are away nothing is lost'}.`;
}

// ---------- in words and for the picture ----------
export const coldState = o => {
  const warm = (o.heat || 0) > 1e-6, hot = (o.heat || 0) >= graceOf() - 1e-6;
  return !(holds(o) > TINY) ? 'Empty, so it needs no cooling' : !linked(o) ? `Needs a power cable. ${hot ? 'It boils off' : 'It is warming up'}` : !powered() ? hot ? 'No power. It boils off slowly' : 'No power. It is warming up'
    : gm.pace < 1 / (1 + COLD.back) ? hot ? 'Too little power. It boils off slowly' : 'Too little power. It is warming up' : warm ? 'Cooling down' : 'Cooling works';
};
export const isCooling = o => wantsCold(o) && powered();
export const boiling = o => holds(o) > TINY && (o.heat || 0) >= graceOf() - 1e-6 && !(linked(o) && powered() && gm.pace >= 1 / (1 + COLD.back));
// seconds before it begins to boil off without cooling
export const graceLeft = o => Math.max(0, graceOf() - (o.heat || 0));
export const warmth = o => Math.min(1, (o.heat || 0) / graceOf());
export const tempText = o => `${Math.round(DEGREES[o.only || 'lh2'] + warmth(o) * COLD.warm)} °C`.replace('-', '−');
// What a whole night without any power costs, as a part of what is in a tank
export const nightLoss = () => boiled(nightBoil(), boilOf());

// ---------- the liquefier ----------
// It makes what the tank on its cold side is for, so there is nothing to choose. { why, code, most, gas, liquid }: why is '' when it can work. code is for the landing pad: 'power', 'gas' or ''
export function look(o) {
  const a = portId(o, 'in'), b = portId(o, 'out'), A = gasNet(a), B = gasNet(b), only = B.every[0]?.o.only, gas = GASOF[only], no = (why, code = '') => ({ why, code, most: 0, gas, liquid: only });
  if (!piped(a)) return no('Needs a gas pipe on the gas inlet');
  if (!piped(b)) return no('Needs a gas pipe on the cold outlet');
  if (!gas) return no('Needs a cryogenic tank on the cold outlet');
  const bad = (tankWhy(A, 'gas inlet') || tankWhy(B, 'cold outlet')).replace(/ side$/, '');
  if (bad) return no(bad);
  if (!runs(o)) return no(offWord(o));
  const m = gasMix(A), other = stray(m, [gas]), room = gasRoom(b, [only]), have = Math.min(m[gas] || 0, Math.max(0, gasIn(a) - kept(A)));
  if (room < TINY) return no(`The tank for ${gasWord(only)} is full`);
  if (other) return no(`There is ${gasWord(other)} at the gas inlet, and the cold tank is for ${gasWord(only)}`);
  if (!((m[gas] || 0) > TINY)) return no(`Waiting for ${gasWord(gas)}`, 'gas');
  if (have < TINY) return no('The rest is kept for the air in your base', 'gas');
  if (!powered()) return no('Waiting for power', 'power');
  return { why: '', code: '', most: Math.min(have, room), gas, liquid: only };
}
const able = () => liquefiers().filter(o => runs(o) && linked(o)).map(o => ({ o, ...look(o) }));
// what they can make in a step of dt at full speed. One that only waits for power asks for it, otherwise it would never come
export function liquefying(dt) {
  const l = [];
  for (const o of liquefiers()) {
    noteFlow(portId(o, 'in'), 0); noteFlow(portId(o, 'out'), 0);
    if (!runs(o) || !linked(o)) continue;
    const q = look(o), most = q.code === 'power' ? Math.min(gasMix(gasNet(portId(o, 'in')))[q.gas] || 0, gasRoom(portId(o, 'out'), [q.liquid])) : q.most;
    if (most > TINY) l.push({ o, gas: q.gas, liquid: q.liquid, n: Math.min(LIQUEFY.rate * dt, most) });
  }
  return l;
}
export const liquefyUse = (l, dt) => l.reduce((a, u) => a + u.n, 0) / (LIQUEFY.rate * dt) * LIQUEFY.kw / 60;
// the gas leaves its tank in the same moment as the liquid arrives, so there is nothing on its way to save or lose
export function liquefy(l, dt, wt) {
  for (const { o, gas, liquid, n } of l) {
    const a = portId(o, 'in'), b = portId(o, 'out'), got = takeOnly(a, gas, Math.min(n * wt / dt, gasRoom(b, [liquid])));
    if (!(got > 0)) continue;
    addGas(b, { [liquid]: got });
    noteFlow(a, -got / dt); noteFlow(b, got / dt);
  }
}
// for the forecast, like pumpLoad()
export const liquefyLoad = () => able().filter(u => u.most > 0).map(u => ({ s: u.most / LIQUEFY.rate, kw: LIQUEFY.kw }));
export const liqState = o => look(o).why || 'Making ' + gasWord(look(o).liquid);
export const liqWorks = o => !look(o).why;

// ---------- a save from outside can hold anything ----------
export function cleanCryo(things) {
  for (const o of things) if (isCryo(o)) for (const k of ['heat', 'gone']) if (!(Number.isFinite(o[k]) && o[k] > 0)) delete o[k];
}
