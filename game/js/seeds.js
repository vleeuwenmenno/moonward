// js/seeds.js - Little Moon Farm: seeds as items. What a planting takes from the backpack and what it costs, and harvesting a ripe plant as seeds.
// The items themselves come from CROPS (seedOf, SEEDS and SEEDS_PER in data.js), so a new crop has its seeds at once; it only needs a picture in seed-art.js.
// seedBill() in data.js says what one planting takes: seeds of that crop from the backpack first, and coins only for the plants that are left. Everything that plants by hand pays by it
import { gm } from './state.js';
import { CROPS, ITEMN, SEEDS, SEEDS_PER, fitN, known, seedBill, seedOf } from './data.js';
import { cropWhy, manyOf, spot, spotWhy, yieldOf } from './plots.js';
import { P } from './sim.js';

// the words about seeds only come up once the player can have them
export const knowsSeeds = () => known('collectSeeds') || SEEDS.some(k => gm.S.bag[k] > 0);

// How many seeds a ripe plant, shelf or tree gives: { k, n }, or why it gives none now. It takes the whole harvest, and every crop in it is worth SEEDS_PER seeds, as in a Seed table: 9 for the 3 apples of a tree
export const seedsFrom = q => ({ k: seedOf(q.p.c), n: SEEDS_PER * yieldOf(q.t, q.p.c) });
export function seedsWhy(q) {
  if (!q.p.c || q.p.g < 1) return 'Nothing is ripe here now';
  const { k, n } = seedsFrom(q);
  return fitN(k) < n ? `Make room in your backpack for ${n} ${ITEMN[k].toLowerCase()}` : '';
}

// What the next press takes to plant n of crop k: { seeds, cost, have, cr }. What already waits its turn goes first, so its seeds and coins are set apart; have and cr are what is left after that.
// i: the place, when it is known. If it already waits itself, only what comes before it counts
export function nextBill(k, n = 1, i) {
  const have = {}, left = c => have[c] ??= gm.S.bag[seedOf(c)] || 0;
  let cr = gm.S.cr;
  for (const t of [P.cur, ...P.queue]) {
    if (t?.k === 'use' && t.cmd === 'cropSeeds') { const q = spot(t.id); if (q && !seedsWhy(q)) have[q.p.c] = left(q.p.c) + seedsFrom(q).n; }
    if (t?.k !== 'plot') continue;
    if (t.i === i) break;
    const q = t.seed && spot(t.i);
    if (!q || q.p.c || q.p.x || spotWhy(q, t.seed)) continue;
    const b = seedBill(t.seed, manyOf(q.t), left(t.seed), cr);
    if (b.cost > cr) continue;
    have[t.seed] -= b.seeds; cr -= b.cost;
  }
  return { ...seedBill(k, n, left(k), cr), have: left(k), cr };
}
// in words, for n plants: 'uses 1 seed and costs 5'
export function billText({ seeds, cost }, n) {
  const s = `uses ${seeds} seed${seeds === 1 ? '' : 's'}`;
  return !seeds ? cost ? 'costs ' + cost : 'free' : cost ? `${s} and costs ${cost}` : seeds < n ? s + ', the rest is free' : s;
}
// for the menu of an empty place: what a press plants there now
export function seedText(q, k) {
  const n = manyOf(q.t), b = nextBill(k, n, q.i);
  return cropWhy(q.t, k) ? CROPS[k].n + ', does not fit' : `${n > 1 ? n + ' × ' : ''}${CROPS[k].n}, ${b.cost > b.cr ? 'needs ' + b.cost + ' coins' : billText(b, n) + (b.cost ? ' coins' : '')}`;
}
