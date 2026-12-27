// js/breeding.js - Little Moon Farm: the Breeding table. It makes a whole kind of crop better, for good: faster, or with less water.
// The levels belong to the farm and to the crop (gm.S.breed), not to the table, a plant or its seeds. So there is only one kind of each seed, plants that already grow get better too, and a table can be moved or picked up without losing anything
import { gm } from './state.js';
import { $ } from './core.js';
import { CROPS, KEYS, SIZE, owns } from './data.js';

// max: levels of each kind. crops, food: what one level costs, in the harvested crop itself and in plant food. fast, water: what one level takes off, always counted from the crop as it was
export const BREED = { max: 3, crops: 8, food: 2, fast: .05, water: .08 };
export const KINDS = ['fast', 'water'];
export const isBreeder = o => o?.k === 'breeder';
export const currentBreeder = () => gm.S.objs.find(o => o.id === gm.xmId && isBreeder(o));
// is the window of this table open? Then its lamp burns
export const inUse = o => o.id === gm.xmId && $('machine').classList.contains('on');

// how far crop k has come, 0 to BREED.max. Without a crop: 0
export const bredTo = (k, kind) => gm.S.breed?.[k]?.[kind] || 0;
const part = (kind, n) => (100 - Math.round(BREED[kind] * 100) * n) / 100;
// the part of the time and of the water that is left. slowOf() in plots.js is the only place that asks for the time and drink() in water.js the only one that asks for the water
export const fastPart = k => part('fast', bredTo(k, 'fast'));
export const waterPart = k => part('water', bredTo(k, 'water'));
export const isBred = k => KINDS.some(kind => bredTo(k, kind) > 0);
// what n levels do, in words: '10% less time'
export const breedText = (kind, n) => `${Math.round(BREED[kind] * 100) * n}% less ${kind === 'fast' ? 'time' : 'water'}`;
// everything that was reached with crop k: '10% less time, 8% less water', or ''
export const bredText = k => KINDS.filter(kind => bredTo(k, kind)).map(kind => breedText(kind, bredTo(k, kind))).join(', ');

// the crops the table shows: what the player can plant, has in the backpack or improved before
export const breedable = () => KEYS.filter(k => owns(k) || gm.S.bag[k] > 0 || isBred(k));
// why crop k cannot get its next level now, or ''
export function breedWhy(k, kind) {
  if (!KEYS.includes(k) || !KINDS.includes(kind)) return 'Choose a crop first';
  if (bredTo(k, kind) >= BREED.max) return 'This is as good as it gets';
  const crops = gm.S.bag[k] || 0, food = gm.S.bag.plantfood || 0, name = CROPS[k].n.toLowerCase();
  return crops < BREED.crops ? `You need ${BREED.crops} ${name}, and have ${crops}` : food < BREED.food ? `You need ${BREED.food} plant food, and have ${food}` : '';
}
// One level for crop k, paid from the backpack: everything or nothing. Seeds do not count as crops, and it never takes coins
export function breed(k, kind) {
  if (breedWhy(k, kind)) return false;
  gm.S.bag[k] -= BREED.crops; gm.S.bag.plantfood -= BREED.food;
  ((gm.S.breed ??= {})[k] ??= {})[kind] = bredTo(k, kind) + 1;
  return true;
}

// a damaged save: only crops that exist, and only whole levels from 1 to BREED.max. 0 is not written down
export function cleanBreed(s, things) {
  for (const o of things) if (isBreeder(o)) [o.w, o.h] = SIZE.breeder;
  const from = s.breed && typeof s.breed === 'object' && !Array.isArray(s.breed) ? s.breed : {};
  s.breed = {};
  for (const k of KEYS) if (Object.hasOwn(from, k)) for (const kind of KINDS) {
    const n = from[k] && Object.hasOwn(from[k], kind) ? from[k][kind] : 0;
    if (Number.isFinite(n) && n >= 1) (s.breed[k] ??= {})[kind] = Math.min(BREED.max, Math.floor(n));
  }
}
