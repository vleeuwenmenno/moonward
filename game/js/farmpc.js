// js/farmpc.js - Little Moon Farm: the Farm computer. It holds a list of at most MOSTROWS crops with an amount for each, the most important first, and tells the Automatic sowers that were connected to it which of those to plant.
// An object of its own kind in gm.S.objs: {k:'farmpc', rows, off}. rows: [{k: crop, n: how many to keep}]. off is 1 while it is paused.
// The connection is on the sower: o.pc is the number of its one computer, so two computers can never both steer it. Nothing connects by itself.
// It only chooses the crop. The sower still needs crops or seeds of its own and still pays, plants and asks the places as sower.js says. o.pick, what is in its two slots and what is left of opened crops are never changed from here,
// so a sower that is disconnected goes on with its own choice and has lost nothing.
import { gm } from './state.js';
import { CROPS } from './data.js';
import { isChest } from './chests.js';
import { drive, isRack } from './digital.js';
import { atHome, autoOn, isCart, isPc, isPicker, isSower, spots, yieldOf } from './plots.js';

// kw: while it steers at least one sower. first: the amount for a new crop on the list
export const MOSTROWS = 6, MOSTN = 9999, PC_KW = .5, FIRSTN = 12;
export const farmpcs = () => gm.S.objs.filter(isPc);
export const currentPc = () => gm.S.objs.find(o => o.id === gm.xmId && isPc(o));
// the computer of a sower, or undefined. Always ask this and not o.pc itself
export const pcOf = o => o.pc === undefined ? undefined : gm.S.objs.find(c => c.id === o.pc && isPc(c));
export const sowersOf = c => gm.S.objs.filter(o => isSower(o) && o.pc === c.id);

// ---------- what counts ----------
// Every crop is looked at in the place where it is, so nothing counts twice.
// stock: in the chests, and on the drives in the racks, also when that network has no power or controller. The goods are there all the same, and a blackout must not start a planting.
// way: what will be a harvest or is waiting for a ride: growing and ripe plants, crops in pickers and on rovers. A growing shelf counts for both plants and a tree for all its apples (yieldOf). Places where Automatic work is off belong to the player and do not count, and neither does a tree outside a large glass dome: it waits there and has no next harvest.
// Not counted, because it may be meant for something else: the backpack, belts, machines, the input of a sower, the shelter, the rocket and drives outside a rack
export function survey(grow = spots()) {
  const stock = {}, way = {}, add = (l, from) => { for (const k in from || {}) if (Object.hasOwn(CROPS, k) && from[k] > 0) l[k] = (l[k] || 0) + from[k]; };
  for (const o of gm.S.objs) if (isChest(o)) add(stock, o.items); else if (isRack(o)) for (const id of o.bays) add(stock, id && drive(id)?.items); else if (isPicker(o)) add(way, o.out); else if (isCart(o)) add(way, o.items);
  for (const q of grow) if (q.p.c && !q.p.x && autoOn(q.p) && atHome(q)) way[q.p.c] = (way[q.p.c] || 0) + yieldOf(q.t, q.p.c);
  return { S: gm.S, stock, way };
}
export const missing = (r, seen) => Math.max(0, r.n - (seen.stock[r.k] || 0) - (seen.way[r.k] || 0));

// ---------- for the sower, once every step ----------
// The survey of this step. A place that a sower starts on is added to it at once, so several sowers and computers together never plant for the same shortage
let now = { S: null, stock: {}, way: {} };
export function lookAround(grow) { now = gm.S.objs.some(o => isSower(o) && pcOf(o)) ? survey(grow) : { S: gm.S, stock: {}, way: {} }; }
// n: what its harvest will bring (yieldOf), not the number of plants
export const promise = (k, n) => { now.way[k] = (now.way[k] || 0) + n; };
// the crops a computer wants planted now, the most important first
export const wanted = c => c.off || now.S !== gm.S ? [] : c.rows.filter(r => missing(r, now) > 0).map(r => r.k);
export const listed = (c, k) => c.rows.some(r => r.k === k);
// how many of them ask for power
export const planPcs = () => farmpcs().filter(c => !c.off && c.rows.length && sowersOf(c).length).length;

// ---------- the list and the connections ----------
export function setRow(c, k, n) {
  const i = c.rows.findIndex(r => r.k === k);
  n = Math.min(MOSTN, Math.max(1, Math.round(n)));
  if (i >= 0) c.rows[i].n = n; else if (c.rows.length < MOSTROWS && Object.hasOwn(CROPS, k)) c.rows.push({ k, n }); else return false;
  return true;
}
export function dropRow(c, k) { c.rows = c.rows.filter(r => r.k !== k); }
export function raiseRow(c, k) { const i = c.rows.findIndex(r => r.k === k); if (i > 0) c.rows.splice(i - 1, 0, ...c.rows.splice(i, 1)); }
// a sower of another computer first has to be disconnected there
export function connect(c, o) { if (!isPc(c) || !isSower(o) || pcOf(o)) return false; o.pc = c.id; return true; }
export function disconnect(o) { delete o.pc; }
export function forgetPc(c) { for (const o of sowersOf(c)) disconnect(o); }

// for the picture: the first crop that is still missing, or else the first of the list
export function pcState(c) {
  const seen = survey(), r = c.off ? null : c.rows.find(r => missing(r, seen)) || c.rows[0];
  return { crop: r?.k || null, stock: r ? Math.min(1, (seen.stock[r.k] || 0) / r.n) : 0, blackout: !!gm.lampsOff };
}
export function pcText(c) {
  if (gm.lampsOff) return 'No power';
  if (c.off) return 'Paused';
  if (!sowersOf(c).length) return 'Connect a sower first';
  if (!c.rows.length) return 'Add a crop to keep';
  const seen = survey(), n = c.rows.filter(r => missing(r, seen)).length;
  return n ? `${n} crop${n === 1 ? '' : 's'} to plant` : 'Enough of everything';
}

// a damaged save: rows of crops that exist, each once, with whole amounts, and connections to a computer that is there
export function cleanPcs(things) {
  const ids = new Set();
  for (const c of things) if (isPc(c)) {
    [c.w, c.h] = [16, 16];
    const had = new Set();
    c.rows = (Array.isArray(c.rows) ? c.rows : []).filter(r => r && typeof r.k === 'string' && Object.hasOwn(CROPS, r.k) && Number.isFinite(r.n) && r.n >= 1 && !had.has(r.k) && had.add(r.k)).slice(0, MOSTROWS).map(r => ({ k: r.k, n: Math.min(MOSTN, Math.floor(r.n)) }));
    if (c.off !== undefined && c.off !== 1) delete c.off;
    ids.add(c.id);
  }
  for (const o of things) if (o.pc !== undefined && !(isSower(o) && ids.has(o.pc))) delete o.pc;
}
