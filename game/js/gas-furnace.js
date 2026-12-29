// js/gas-furnace.js - Little Moon Farm: the gas furnace. It smelts what every furnace smelts, on fuel mixture instead of electricity.
// It is a loose machine like the others (XDEF in machines.js has its numbers: t, and fuel for one item) with a gas inlet (GASDEV in gas.js). So boxes, hatches, data links,
// Keep in stock and saving need nothing here. This file only burns the fuel: as much as the work that was done, so an item that waits for fuel keeps its progress (o.prog) and nothing is lost.
// It can also be set to a material of several ingredients (MIXES in machines.js), which takes longer and burns more.
// Low power and a blackout do not touch it. It works while the game is closed
import { gm } from './state.js';
import { ITEMN } from './data.js';
import { XDEF, busyX, ensureX, finishX, fuelOf, givesOf, makes, secsOf, waitsFor } from './machines.js';
import { outFull } from './belts.js';
import { gasIn, gasMix, gasNet, gasWord, noteFlow, piped, portId, stray, takeOnly, tankWhy } from './gas.js';

const TINY = 1e-9, inlet = o => portId(o, 'fuel');
export const isBurner = o => !!XDEF[o?.k]?.fuel;
export const burners = () => gm.S.objs.filter(isBurner);
export const fuelIn = o => gasMix(gasNet(inlet(o))).fuel || 0;
// what keeps it from its fuel, in words, or ''. A little of another gas stops nothing and stays where it is, as for every machine
export function fuelWhy(o) {
  const n = gasNet(inlet(o)), m = gasMix(n), other = stray(m, ['fuel']), need = 'Fuel mixture required. ';
  if (!piped(inlet(o))) return need + 'Connect a gas pipe to a tank that holds it';
  if (!n.every.length) return need + 'There is no gas tank on its pipe';
  const bad = tankWhy(n, 'inlet');
  if (bad) return need + bad;
  if (other) return need + (m.fuel > TINY ? `There is ${gasWord(other)} in it. Filter that out first` : `This pipe contains ${gasWord(other)}. Connect a gas mixer`);
  return m.fuel > TINY ? '' : need + (gasIn(inlet(o)) > TINY ? 'Only a leftover of another gas is there' : 'Its tank is empty');
}
export const burnFull = o => { const d = XDEF[o.k], k = busyX(o); return !!k && o.prog >= 1 && outFull(o.out, makes(o)[k], givesOf(d)); };
export const burnWorks = o => !!busyX(o) && !burnFull(o) && !fuelWhy(o);

// what it does now, or what it waits for. No fuel goes first, because that is there to solve before any ore comes
export const burnState = o => { const k = busyX(o); return burnFull(o) ? 'Output is full. Take something out' : fuelWhy(o) || (k ? `Making ${ITEMN[makes(o)[k]].toLowerCase()}` : waitsFor(o)); };

// once for every step of the simulation, with the whole step: electricity has nothing to do with it. What is left of a step after an item goes to the next one, so frames of any length make as much
export function burnFuel(dt) {
  for (const o of burners()) {
    ensureX(o);
    if (!(o.prog >= 0 && o.prog <= 1)) o.prog = 0; // a damaged save
    const d = XDEF[o.k], fit = !fuelWhy(o), t = secsOf(o), fuel = fuelOf(o);
    let left = dt, used = 0;
    for (;;) {
      const k = busyX(o);
      if (!k) { if (!Object.values(o.inv).some(v => v > 0)) o.prog = 0; break; }
      if (o.prog < 1) {
        const want = fit ? Math.min(left / t, 1 - o.prog) : 0, got = want > TINY ? takeOnly(inlet(o), 'fuel', want * fuel) : 0;
        o.prog += got / fuel; used += got; left -= got / fuel * t;
        if (o.prog > 1 - TINY) o.prog = 1;
      }
      if (o.prog < 1 || !finishX(o, d, k)) break;
    }
    noteFlow(inlet(o), -used / dt);
  }
}
