// js/requests.js - Little Moon Farm: asking a storage terminal for an item: a printer with a data link on that network makes it
// gm.S.asks holds the requests in the order they were made: {id, what, n, of, s, at}. what is the recipe, of the number of prints
// that was asked for, n how many are not given to a printer yet, s how many were started, and at the terminal ('g7').
// A free printer gets its share as an ordinary order (want in mach-link.js) with the number of the request in it, and so does
// the print itself (job.ask). keep is the number of the target it is for, when it was made by keep.js. A request is over when none of these are left. What it makes always goes to the storage.
import { gm } from './state.js';
import { BOX, ITEMN, RECIPES, STK, canStore, fitsNow, known, usedCells } from './data.js';
import { obj } from './world.js';
import { printRecipe } from './machines.js';
import { netOf, online } from './datanet.js';
import { noRoom, side } from './mach-link.js';
import { sfx } from './audio.js';
import { pauseKeep, planKeeps, repairKeeps } from './keep.js';
import { P } from './sim.js';
import { float } from './ui.js';

export const SHORT = 'Not enough materials in storage';
export const MOST = 12; // requests at the same time
export const madeOf = id => id === 'beds' ? 'bed' : id, batch = id => STK[id] || 1;
const jobs = () => [gm.S.job, ...gm.S.objs.map(o => o.job)];
// what a terminal can ask for
export const askable = () => RECIPES.map(r => r[0]).filter(id => known(id) && fitsNow(id) && canStore(madeOf(id)) && printRecipe(id));
export const asksOn = c => gm.S.asks.filter(a => netOf(obj(a.at) || {}) === c);
// printers on this network, with the state of each
const printers = c => gm.S.mlinks.filter(o => netOf(o) === c).map(o => ({ o, m: side(o) })).filter(p => p.m?.s);
export const hasPrinterOn = c => printers(c).length > 0;

// prints of a request that are not finished yet
export const leftOf = a => a.n + gm.S.mlinks.reduce((t, o) => t + (o.want?.ask === a.id ? o.want.n : 0), 0) + jobs().filter(j => j?.ask === a.id).length;

export const forKeep = w => !!w?.ask && gm.S.asks.some(a => a.id === w.ask && a.keep);
// what the prints that were asked for or ordered on this network still need from the storage: {item: number}
// own: false leaves out what is only for keep.js and has not started, because those give way to what the player asks for
export function outstanding(c, own = true) {
  const l = {}, add = (id, n, inv) => { const q = n > 0 && printRecipe(id); if (q) for (const k in q.cost) l[k] = (l[k] || 0) + Math.max(0, q.cost[k] * n - (inv[k] || 0)); };
  for (const a of asksOn(c)) if (own || !a.keep) add(a.what, a.n, {});
  for (const o of gm.S.mlinks) if (o.want && netOf(o) === c && (own || !forKeep(o.want))) add(o.want.id, o.want.n, side(o)?.inv || {});
  return l;
}
// how many of k are left for something new. l: the answer of outstanding(), for a list of many items
export const spare = (c, k, l = outstanding(c, false)) => Math.max(0, (c.n[k] || 0) - (l[k] || 0));
const busyOne = id => !STK[id] && (gm.S.asks.some(a => a.what === id) || gm.S.mlinks.some(o => o.want?.id === id) || [...jobs(), gm.S.sh.job].some(j => j?.id === id));
export function mostOf(c, id, l = outstanding(c, false)) {
  const q = printRecipe(id);
  if (!q || busyOne(id)) return 0;
  const n = Math.min(...Object.keys(q.cost).map(k => Math.floor(spare(c, k, l) / q.cost[k])));
  return STK[id] ? n : Math.min(1, n);
}
// why this cannot be asked for now, or ''
export function askWhy(c, id, n = 1) {
  if (!hasPrinterOn(c)) return 'Put a data link in a 3D printer on this network first';
  if (!askable().includes(id)) return 'This cannot be printed now';
  if (busyOne(id)) return 'This is being made already';
  if (gm.S.asks.filter(a => !a.keep).length >= MOST) return 'Too many requests. Wait or cancel one';
  return mostOf(c, id) < n ? SHORT : '';
}
export function ask(o, id, n) {
  const c = netOf(o), why = !online(c) ? 'Cannot reach the network' : askWhy(c, id, n);
  if (why) return why;
  // printers that were about to make something for keep.js take this first
  for (const l of gm.S.mlinks) if (netOf(l) === c && forKeep(l.want)) requeue(l);
  gm.S.asks.push({ id: gm.S.nid++, what: id, n, of: n, s: 0, at: 'g' + o.id });
  planKeeps(); // those give way: only what is left over is planned for them
  return why;
}
// Cancel at a printer: a target that asked for this print is paused, or it would ask again at once
export function stopAsk(id) {
  const a = gm.S.asks.find(q => q.id === id);
  dropAsk(id);
  if (a?.keep) pauseKeep(a.keep, 1);
}
// a print that is running is finished first; what was fetched for the others goes back by itself
export function dropAsk(id) {
  gm.S.asks = gm.S.asks.filter(a => a.id !== id);
  for (const o of gm.S.mlinks) if (o.want?.ask === id) delete o.want;
}

// the prints that a printer has not started go back to the request, for another printer
export function requeue(o) {
  const a = o.want?.ask && gm.S.asks.find(q => q.id === o.want.ask);
  if (!a) return;
  a.n += o.want.n;
  delete o.want;
}
// can this printer make one of these now, or right after what it is printing?
export const canTake = ({ o, m }, q) => !!q && (m.s === gm.S || gm.LINK.has(o.on)) && !noRoom(m, q) && fitsAll({ o, m }, q);
// is there room for everything one print needs, all at once? What waits to go back to the storage does not count
function fitsAll({ o, m }, q) {
  const l = { ...m.inv };
  for (const k in o.got) if (!q.cost[k]) l[k] = Math.max(0, (l[k] || 0) - o.got[k]);
  for (const k in q.cost) l[k] = Math.max(l[k] || 0, q.cost[k]);
  return usedCells(l, m.box) <= BOX[m.box].n();
}

// ---------- once for every step of the simulation, before the printers start ----------
export function runAsks() {
  if (!gm.S.asks.length) return;
  // a printer that was put on another network gives its share back
  for (const o of gm.S.mlinks) if (o.want?.ask) { const a = gm.S.asks.find(q => q.id === o.want.ask), t = a && obj(a.at); if (t && netOf(t) !== netOf(o)) requeue(o); }
  for (const a of [...gm.S.asks.filter(q => !q.keep), ...gm.S.asks.filter(q => q.keep)]) {
    if (!leftOf(a)) { finish(a); continue; }
    if (a.n < 1) continue;
    const t = obj(a.at), c = t && netOf(t), q = printRecipe(a.what);
    if (!t || !q) { dropAsk(a.id); continue; }
    if (!online(c)) continue;
    // share what is left between the printers that are free; one that is stuck or full is passed over
    const free = printers(c).filter(({ o, m }) => !m.s.job && !o.want && canTake({ o, m }, q));
    free.forEach(({ o }, i) => {
      let n = Math.ceil(a.n / (free.length - i));
      if (a.keep) n = Math.min(n, 2); // so a printer is never taken for long
      if (n < 1) return;
      o.want = { id: a.what, n, of: n, ask: a.id };
      a.n -= n;
    });
  }
}
function finish(a) {
  gm.S.asks = gm.S.asks.filter(q => q !== a);
  if (a.keep || a.s < a.of || !gm.started || gm.away) return;
  sfx('buy');
  float(`${a.of * batch(a.what)} × ${ITEMN[madeOf(a.what)]} made for the storage`, P.x, P.y - 30, '#d8ccff');
}

// ---------- loading: called by repairLinks() once the links are right ----------
export function repairAsks(S) {
  repairKeeps(S);
  const seen = new Set(), count = n => Number.isSafeInteger(n) && n > 0 && n < 1e6, all = Array.isArray(S.asks) ? S.asks : [];
  S.asks = all.filter(a => a && typeof a === 'object' && Number.isSafeInteger(a.id) && a.id > 0 && a.id < 1e12 && !seen.has(a.id) && RECIPES.some(r => r[0] === a.what) && count(a.of) && (a.n === 0 || count(a.n)) && a.n <= a.of && (a.keep === undefined || S.keep.some(q => q.id === a.keep && !q.off))
    && S.objs.some(o => o.k === 'dterm' && 'g' + o.id === a.at) && seen.add(a.id)).slice(0, 99)
    .map(a => ({ id: a.id, what: a.what, n: STK[a.what] ? a.n : Math.min(1, a.n), of: a.of, s: count(a.s) ? Math.min(a.s, a.of) : 0, at: a.at, ...(a.keep ? { keep: a.keep } : {}) }));
  const ok = (id, what) => S.asks.some(a => a.id === id && a.what === what);
  for (const a of S.asks) S.nid = Math.max(S.nid, a.id + 1);
  for (const o of S.mlinks) if (o.want?.ask !== undefined && !ok(o.want.ask, o.want.id)) delete o.want;
  for (const j of [S.job, ...S.objs.map(o => o.job)]) if (j && typeof j === 'object' && j.ask !== undefined && !ok(j.ask, j.id)) delete j.ask;
  // no more prints than were asked for, and one of what you can have only one of
  const all1 = [S.job, S.sh?.job, ...S.objs.map(o => o.job)].filter(Boolean), one = new Set([...all1.map(j => j.id), ...S.mlinks.map(o => o.want?.id)].filter(id => id && !STK[id]));
  for (const a of S.asks) {
    let left = Math.max(0, a.of - Math.max(a.s, all1.filter(j => j.ask === a.id).length));
    for (const o of S.mlinks) if (o.want?.ask === a.id) { o.want.n = Math.min(o.want.n, left); left -= o.want.n; if (!o.want.n) delete o.want; }
    a.n = Math.min(a.n, left);
    if (!STK[a.what] && a.n) { if (one.has(a.what)) a.n = 0; else one.add(a.what); }
  }
}
