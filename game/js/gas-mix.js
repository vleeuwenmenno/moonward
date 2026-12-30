// js/gas-mix.js - Little Moon Farm: the gas mixer, which turns hydrogen and oxygen into fuel mixture.
// It takes real gas from two inlets, so far as the dial says, and the blend has to be about two parts hydrogen to one part oxygen. An inlet may hold a mixture: then the dial puts it right.
// One unit of hydrogen or oxygen becomes one unit of fuel mixture in the same moment, so nothing is ever on its way. The settings are on the object: on, dial.
// The gas filter is in gas.js, because it works like a pump
import { gm } from './state.js';
import { offWord, runs } from './gas-pc.js';
import { addGas, gasDevs, gasIn, gasMix, gasNet, gasRoom, gasWord, isMixer, kept, noteFlow, piped, portId, refuses, stray, takeOnly, tankWhy } from './gas.js';

// rate: units of fuel mixture a second at full power, for kw. min, max: the part of the blend that has to be hydrogen. parts: the steps of the dial, def: 8 of 12 from the hydrogen inlet, two to one
export const MIXER = { rate: 2, kw: 2, min: .55, max: .8, parts: 12, def: 8 };
export const TARGET = MIXER.def / MIXER.parts;
export const dialOf = o => o.dial ?? MIXER.def;
export const mixers = () => gasDevs().filter(isMixer);

const TINY = 1e-9, pc = p => Math.round(p * 100) + '%';
const powered = () => !gm.lampsOff && gm.pace > 0;
const suits = h => h > MIXER.min - 1e-6 && h < MIXER.max + 1e-6;
const inlet = { h2: 'hydrogen inlet', o2: 'oxygen inlet' };
// both inlets: part of the flow, what is there of hydrogen and oxygen (all), and how much of that is hydrogen (h, or null when it is empty)
function sides(o, dial = dialOf(o)) {
  return ['h2', 'o2'].map((k, i) => {
    const port = portId(o, k), n = gasNet(port), m = gasMix(n), all = (m.h2 || 0) + (m.o2 || 0);
    return { k, port, n, m, all, part: (i ? MIXER.parts - dial : dial) / MIXER.parts, h: all > TINY ? (m.h2 || 0) / all : null };
  });
}
// The part of the blend that is hydrogen with what is in the pipes now, or null while an inlet that is used is empty
export const blendOf = (o, dial) => { const l = sides(o, dial).filter(s => s.part > 0); return l.some(s => s.h === null) ? null : l.reduce((a, s) => a + s.part * s.h, 0); };
export const inRange = h => h !== null && suits(h);
// what to do about a blend that does not suit
function advice(o, l, h) {
  const low = h < MIXER.min, t = `Too ${low ? 'little' : 'much'} hydrogen: ${pc(h)}, and it needs ${pc(MIXER.min)} to ${pc(MIXER.max)}`;
  if (l.some(s => s.h === null)) return t + '. Turn the dial';
  if (![...Array(MIXER.parts + 1).keys()].some(d => suits(blendOf(o, d)))) return `${t}. Both inlets hold too ${low ? 'little' : 'much'} of it`;
  const [a, b] = l, to = (a.h > b.h) === low ? a : b;
  return `${t}. Turn the dial to the ${inlet[to.k]}`;
}
// Can it work, and how much could it make with what there is: { why, most, use: the inlets it takes from }. why is '' when it can
function look(o) {
  const out = portId(o, 'fuel'), C = gasNet(out), l = sides(o), use = l.filter(s => s.part > 0), no = why => ({ why, most: 0, use });
  for (const s of use) if (!piped(s.port)) return no(`Needs a gas pipe on the ${inlet[s.k]}`);
  if (!piped(out)) return no('Needs a gas pipe on the fuel outlet');
  if (use.some(s => s.n === C)) return no('The fuel outlet and an inlet are one network');
  if (!runs(o)) return no(offWord(o));
  if (!powered()) return no('No power');
  for (const s of use) {
    const bad = tankWhy(s.n, inlet[s.k]).replace(/ side$/, ''), other = stray(s.m, ['h2', 'o2']);
    if (bad) return no(bad);
    if (other) return no(`There is ${gasWord(other)} at the ${inlet[s.k]}. Filter it out first`);
    if (s.h === null) return no(`The ${inlet[s.k]} is empty`);
  }
  const h = blendOf(o), other = stray(gasMix(C), ['fuel']);
  if (!suits(h)) return no(advice(o, l, h));
  const bad = tankWhy(C, 'fuel outlet').replace(/ side$/, '') || refuses(C, ['fuel']);
  if (bad) return no(bad);
  if (other) return no(`The fuel tank holds ${gasWord(other)}. Filter it out or empty it`);
  // two inlets can be the same tanks. What is kept for the air stays
  let most = Infinity;
  for (const n of new Set(use.map(s => s.n))) { const s = use.filter(s => s.n === n), all = s[0].all; most = Math.min(most, Math.max(0, Math.min(all, gasIn(s[0].port) - kept(n))) / s.reduce((a, q) => a + q.part, 0)); }
  if (most < TINY) return no('The rest is kept for the air in your base');
  const room = gasRoom(out, ['fuel']);
  return room < TINY ? no('The fuel tank is full') : { why: '', most: Math.min(most, room), use };
}
const quiet = o => { for (const p of ['h2', 'o2', 'fuel']) noteFlow(portId(o, p), 0); };

// the mixers that can work, with the most each can make
const able = () => mixers().filter(o => runs(o) && gm.LINK.has('g' + o.id)).map(o => ({ o, most: look(o).most })).filter(u => u.most > 0);
// what they make in a step of dt at full speed
export function blending(dt) { mixers().forEach(quiet); return able().map(({ o, most }) => ({ o, n: Math.min(MIXER.rate * dt, most) })); }
// in kWh a second, by the gas: a long step uses as much for the same gas as many short ones
export const blendUse = (l, dt) => l.reduce((a, u) => a + u.n, 0) / (MIXER.rate * dt) * MIXER.kw / 60;
// wt: the working time in this step, less than dt when power is low. It looks again, because a pump or another mixer may have been first
export function blend(l, dt, wt) {
  for (const { o, n } of l) {
    const { most, use } = look(o), want = Math.min(n * wt / dt, most);
    if (!(want > 0)) continue;
    let made = 0;
    for (const s of use) {
      const got = ['h2', 'o2'].reduce((a, k) => a + (s.m[k] ? takeOnly(s.port, k, want * s.part * s.m[k] / s.all) : 0), 0);
      noteFlow(s.port, -got / dt); made += got;
    }
    addGas(portId(o, 'fuel'), { fuel: made });
    noteFlow(portId(o, 'fuel'), made / dt);
  }
}
// for the forecast, like pumpLoad()
export const mixLoad = () => able().map(({ most }) => ({ s: most / MIXER.rate, kw: MIXER.kw }));

export const mixState = o => look(o).why || 'Mixing';
export const mixWorks = o => !look(o).why;
// which inlet keeps it waiting, for its picture: 'H', 'O' or ''
export const mixBlocked = o => { if (!runs(o)) return ''; const s = sides(o).find(s => s.part > 0 && s.h === null); return s ? s.k[0].toUpperCase() : ''; };

// a save from outside can hold anything
export function cleanMixers(things) { for (const o of things) if (isMixer(o) && !(Number.isInteger(o.dial) && o.dial >= 0 && o.dial <= MIXER.parts)) delete o.dial; }
