// js/vehicles.js - Moonward: every kind of vehicle, where it parks, and the list of those the player has. How they drive, charge and look is in buggy.js.
// gm.S.vehicles is a list of { id, k: its kind, x, y, dir, a: the way it points in radians, e: what is left to drive on, flat, items }. x and y are the middle of its underside.
// Farms from before this list had one buggy in gm.S.buggy; cleanVehicles() moves it here. A vehicle is never solid, so it cannot lock anyone in or stand in the way of another.
// While someone drives, P.in is 'buggy' for every kind, and P.car is the id of that vehicle. The names 'rover', 'seeder', 'hangar', 'auto' and 'rv' cannot be used: noRover() in save.js takes them out of saves.
import { gm } from './state.js';
import { LIM, clamp } from './core.js';
import { ALL } from './data.js';
import { P } from './sim.js';

// name, cap: how much it holds, kw: what driving takes, cabin: the kW for the air, charge: the kW while it charges, sun: the kW it gets from the sun, fast and slow: units a second,
// trunk: slots, cost: its parts, tow: what bringing it back costs, park: the building that makes it, fills it up and calls it back, w and h: its size on the ground
// A kind with gas drives on that gas, and then cap and e are units of it: use and air are the units a second for driving and for the air, fill what goes in each second at its own hangar, far one coin more for every so many units of distance when it is brought back. scan: it has a scanner, see scout.js
export const VEHICLES = {
  buggy: { n: 'buggy', cap: 10, kw: 4.2, cabin: .2, charge: 6, sun: .7, fast: 165, slow: 34, trunk: 12, cost: { ironbar: 8, copperbar: 4, wafer: 4 }, tow: 30, park: 'garage', w: 32, h: 20 },
  gasbuggy: { n: 'gas buggy', gas: 'h2', cap: 40, use: .16, air: .004, fill: 1, fast: 180, slow: 34, trunk: 16, cost: { steel: 8, ceramic: 2, rglass: 4, wafer: 4 }, tow: 30, far: 2000, park: 'gasbay', w: 32, h: 20 },
  scout: { n: 'scout', gas: 'h2', cap: 60, use: .1, air: .004, fill: 1, fast: 190, slow: 34, trunk: 8, scan: 1, cost: { steel: 8, ceramic: 4, rglass: 6, wafer: 8 }, tow: 30, far: 2000, park: 'gasbay', w: 32, h: 20 },
};
export const TOWMOST = 60; // bringing one back never costs more coins than this
export const CANISTER = 20; // units of hydrogen in a full canister
export const infoOf = v => VEHICLES[v.k];
export const storeName = v => infoOf(v).gas ? 'Hydrogen' : 'Battery';
export const driveUse = d => d.gas ? d.use : d.kw / 60, airUse = d => d.gas ? d.air : d.cabin / 60; // a second
export const kindsAt = k => Object.keys(VEHICLES).filter(q => VEHICLES[q].park === k); // the kinds that park at this building
export const isPark = o => !!o && kindsAt(o.k).length > 0;
export const vehicles = () => gm.S.vehicles;
export const ofKind = k => vehicles().find(v => v.k === k) || null; // there is at most one of each kind
export const byId = id => vehicles().find(v => v.id === id) || null;
export const carRect = v => ({ x: v.x - infoOf(v).w / 2, y: v.y - infoOf(v).h / 2, w: infoOf(v).w, h: infoOf(v).h });

// the vehicle someone sits in, or null. An older save does not say which one that was
export const driven = () => P.in === 'buggy' ? byId(P.car) || vehicles()[0] || null : null;
// the one whose trunk is open: also just after stepping out of it
export const trunkCar = () => driven() || byId(P.car);
export function addVehicle(k, x, y) {
  const v = { id: 1 + Math.max(0, ...vehicles().map(v => v.id)), k, x, y, dir: 1, a: Math.PI / 2, e: infoOf({ k }).cap / 2, flat: 0, items: {} };
  vehicles().push(v); return v;
}

// a save can hold anything; what makes no sense is left out
function cleanVehicle(v, id) {
  if (!v || typeof v !== 'object' || !Object.hasOwn(VEHICLES, v.k) || ![v.x, v.y].every(n => Number.isFinite(n) && Math.abs(n) < LIM)) return null;
  const items = {}; for (const k in v.items || {}) if (ALL.includes(k) && Number.isSafeInteger(v.items[k]) && v.items[k] > 0) items[k] = v.items[k];
  return { id, k: v.k, x: v.x, y: v.y, dir: v.dir < 0 ? -1 : 1, e: clamp(Number.isFinite(v.e) ? v.e : 0, 0, infoOf(v).cap), flat: v.flat ? 1 : 0, items, ...(Number.isFinite(v.a) ? { a: v.a } : {}) };
}
export function cleanVehicles(s) {
  const l = Array.isArray(s.vehicles) ? [...s.vehicles] : [], used = new Set(), out = [];
  if (s.buggy && !l.some(v => v?.k === 'buggy')) l.unshift({ ...s.buggy, k: 'buggy' });
  delete s.buggy;
  for (const v of l) {
    let id = Number.isSafeInteger(v?.id) && v.id > 0 && !used.has(v.id) ? v.id : 1; while (used.has(id)) id++;
    const c = cleanVehicle(v, id); if (c) { used.add(id); out.push(c); }
  }
  s.vehicles = out;
}
