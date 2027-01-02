// js/mach-link.js - Little Moon Farm: data links: a small part inside a machine that joins it to the data network
// gm.S.mlinks holds one entry for each machine that has one: {id, k: 'dlink', on, cin, cout, send, got} and, when they are used,
// want: {id, n, of} for the prints that were ordered and feed: the material a furnace, grinder, press or centrifuge keeps getting.
// 'on' is the machine: 'print', 'furnace', ... for the ones of the base and 'g12' for a loose one. A link stands where its
// machine stands (see hydrate), so data cables treat it like any other device, but it is not a thing on the floor.
// It brings one item a second in and one out. It never fetches by itself: only after Print, Keep printing or a choice in the machine.
// got counts what came out of the storage and is still waiting in a printer, so that Cancel can send it back. want.ask is the
// number of a request at a terminal (requests.js), and due counts finished items of such requests that still have to be sent.
// auto is set by keep.js: {k, n}, the material a furnace, grinder, press or centrifuge fetches now without being set to it, and
// {material: how many}. got and due count for these machines too, but only what was fetched that way. It is never saved in use: it is planned again.
// The print carries both apart: job.ask, and job.send for the promise that it goes to the storage, which also holds after a cancel.
import { gm } from './state.js';
import { pinDone } from './pins.js';
import { BOX, ITEMN, MACH, RECIPES, STK, canStore, elsewhere, fitN } from './data.js';
import { HOME, ITEMS, item, obj, owned } from './world.js';
import { outFull } from './belts.js';
import { XDEF, ensureX, givesOf, isXMach, loopRecipe, mixOf, makes, printRecipe, procOf, usesOf, xInputBox } from './machines.js';
import { batch, madeOf, outstanding, repairAsks, requeue, stopAsk } from './requests.js';
import { linksOf, netOf, offWhy, online, relinkData, store, take } from './datanet.js';

const BASE = ['print', 'furnace', 'grinder', 'press', 'centrifuge'];
const at = { x: 0, y: 0, w: 0, h: 0 };
// the place and size are those of the machine, always up to date and never saved
export function hydrate(o) {
  for (const p in at) Object.defineProperty(o, p, { get: () => (item(o.on) || at)[p], enumerable: false, configurable: true });
  return o;
}
export const linkOf = on => gm.S.mlinks.find(o => o.on === on);
export const canLink = on => BASE.includes(on) ? owned(on) : isXMach(obj(on));
export const newLink = (id, on) => hydrate({ id, k: 'dlink', on, cin: 0, cout: 0, send: 1, got: {} });
// the link of a printer: s is gm.S for the printer of the base, or a loose printer. The shelter has none
export const printLink = s => s === gm.S ? linkOf('print') : s.id && s.k === 'xprinter' ? linkOf('g' + s.id) : undefined;

// ---------- the machine a link is in ----------
// make: {work: product} and uses(work): {material: number}. For most machines the work is named after its one material, see makes() in machines.js
export function side(o) {
  const S = gm.S;
  if (o.on === 'print') return { s: S, inv: S.mat, out: S.out, box: 'stock' };
  if (MACH[o.on]) { const M = MACH[o.on]; return { inv: S[M.in], out: S[M.out], box: M.box, make: M.make, need: M.need || 1, uses: k => ({ [k]: M.need || 1 }), gives: givesOf(M) }; }
  const m = obj(o.on);
  if (!m) return null;
  ensureX(m);
  const d = XDEF[m.k];
  return { s: m.k === 'xprinter' ? m : null, inv: m.inv, out: m.out, box: xInputBox(m), make: makes(m), need: d.need, uses: k => usesOf(m, k), gives: givesOf(d), pick: m.pick, mix: !!mixOf(m) };
}
// what a link can keep a machine supplied with: [work, product], or nothing for a printer
export const feeds = on => { const o = obj(on), m = MACH[on] ? MACH[on].make : isXMach(o) ? makes(o) : {}; return Object.entries(m); };

// ---------- printing from the storage ----------
const lineFor = s => { const o = printLink(s), c = o && netOf(o); return online(c) ? { o, c } : null; };
// how many of k this printer could also get from the storage
export const extra = (s, k) => lineFor(s)?.c.n[k] || 0;
const copies = (q, have) => Math.min(...Object.keys(q.cost).map(k => Math.floor(have(k) / q.cost[k])));
export const wanted = s => printLink(s)?.want || null;
// Print was pressed: true when it became an order. With enough in the printer itself the ordinary way is used
export function orderPrint(s, q, n = 1) {
  const l = lineFor(s);
  if (!l || !q || s.job || l.o.want || elsewhere(q.id, s)) return false;
  const inv = side(l.o).inv, can = copies(q, k => (inv[k] || 0) + (l.c.n[k] || 0));
  if (!STK[q.id]) n = 1;
  if (can < 1 || n <= copies(q, k => inv[k] || 0)) return false;
  n = Math.min(n, can);
  l.o.want = { id: q.id, n, of: n };
  return true;
}
export const lacks = (q, inv) => Object.keys(q.cost).filter(k => (inv[k] || 0) < q.cost[k]);
export const noRoom = (m, q) => outFull(m.out, madeOf(q.id), batch(q.id));
// ordered prints that have everything and may start now: [printer, recipe]
export function readyOrders() {
  const l = [];
  for (const o of gm.S.mlinks) {
    const m = o.want && side(o);
    if (!m || m.s.job || m.s !== gm.S && !gm.LINK.has(o.on)) continue;
    const q = printRecipe(o.want.id);
    if (q && !elsewhere(q.id, m.s) && !lacks(q, m.inv).length && !noRoom(m, q)) l.push([m.s, q]);
  }
  return l;
}
// called by startPrint for every print that starts, with the number of pieces that were just paid for
export function printStarted(s, q, n) {
  const o = printLink(s);
  if (!o) return;
  const got = {};
  for (const k in q.cost) {
    const m = Math.min(o.got[k] || 0, q.cost[k] * n);
    if (m > 0) { got[k] = m; if (!(o.got[k] -= m)) delete o.got[k]; }
  }
  if (Object.keys(got).length) s.job.got = got;
  const w = o.want;
  if (!w || w.id !== q.id) return;
  if (w.ask) {
    const a = gm.S.asks.find(r => r.id === w.ask);
    s.job.ask = w.ask;
    s.job.send = 1;
    if (a) a.s++;
  }
  if (w.of > 1) s.job.nr = [w.of - w.n + 1, w.of];
  if (--w.n < 1) delete o.want;
}
// one print is ready and lies in the printer
export function printDone(s, j) {
  const o = j.send && printLink(s), k = madeOf(j.id);
  pinDone(j.id);
  if (o) (o.due ??= {})[k] = (o.due[k] || 0) + batch(j.id);
}
// A machine that is no printer has used the materials for work k and finished it: gives pieces of made. What was put in by hand or by a hatch goes first, so
// it never stays behind as half a batch that nobody asked for, and what came from the storage fills up the rest. What is left
// of that can still go back. got is never more than what is really in the machine.
// A piece with anything from the storage in it was made for keep.js and goes to the storage. survey() in keep.js counts the same way
export function machineDone(on, k, made, gives = 1) {
  const o = linkOf(on), m = o && side(o);
  let any = false;
  if (m) for (const i in m.uses(k)) {
    const used = Math.max(0, (o.got[i] || 0) - (m.inv[i] || 0));
    if (used < 1) continue;
    if (!(o.got[i] -= used)) delete o.got[i];
    any = true;
  }
  if (any) (o.due ??= {})[made] = (o.due[made] || 0) + gives;
}
// what came from the storage and was not used goes back at once, as far as there is room. The rest follows later, see strayOne()
export function sendBack(o) {
  const c = netOf(o), m = side(o);
  if (m && online(c)) for (const k in o.got) {
    const n = store(c, k, Math.min(o.got[k], m.inv[k] || 0));
    if (n < 1) continue;
    if (!(m.inv[k] -= n)) delete m.inv[k];
    if (!(o.got[k] -= n)) delete o.got[k];
  }
}
// Cancel: ends the order and sends what the running print took from the storage straight back, so it needs no room in the
// printer. Gives how much of each went back; the rest is put into the printer by cancelPrint() and still belongs to the storage
export function dropOrder(s, cost) {
  const o = printLink(s), j = s.job, back = {};
  const a = o?.want?.ask || j?.ask;
  if (a) stopAsk(a);
  if (!o) return back;
  delete o.want;
  const c = netOf(o);
  if (j?.got) for (const k in j.got) {
    const n = Math.min(j.got[k], (cost[k] || 0) * ((j.n || 1) - (j.done || 0)));
    back[k] = online(c) ? store(c, k, n) : 0;
    if (n > back[k]) o.got[k] = (o.got[k] || 0) + n - back[k];
  }
  return back;
}
// what the player took out of the printer is theirs. Called in every step of the simulation, also without power
export function checkGot() {
  for (const o of gm.S.mlinks) for (const k in o.got) {
    const n = Math.min(o.got[k], side(o)?.inv[k] || 0);
    if (n > 0) o.got[k] = n; else delete o.got[k];
  }
  // finished work of a request that the player took out
  for (const o of gm.S.mlinks) if (o.due) {
    const m = side(o);
    for (const k in o.due) {
      const n = Math.min(o.due[k], m?.out[k] || 0);
      if (n > 0) o.due[k] = n; else delete o.due[k];
    }
    if (!Object.keys(o.due).length) delete o.due;
  }
}

// ---------- moving items, once for every step of the simulation ----------
// what the machine needs next from the storage, in the order to look for it
const recipe = (o, m) => o.want ? printRecipe(o.want.id) : m.s?.loop ? loopRecipe(m.s.loop) : null;
function needs(o, m) {
  if (m.s) {
    const q = recipe(o, m);
    return q ? lacks(q, m.inv) : [];
  }
  const f = o.feed || o.auto?.k;
  if (!f || !m.make[f] || outFull(m.out, m.make[f], m.gives)) return [];
  // enough for two pieces of work at a time. Of several ingredients the one there is least of goes first, so they arrive together
  const u = m.uses(f), has = i => (m.inv[i] || 0) / u[i];
  return Object.keys(u).filter(i => has(i) < 2 && (o.feed || o.auto.n[i] > 0)).sort((a, b) => has(a) - has(b));
}
// How many of k there are to fetch. What runs by itself leaves alone what orders and requests still need, or neither gets finished
function there(o, c, k) {
  return (c.n[k] || 0) - (o.want ? 0 : outstanding(c)[k] || 0);
}
function fetchOne(o, m, c) {
  const k = needs(o, m).find(i => c.n[i] > 0 && fitN(i, m.box) > 0 && there(o, c, i) > 0);
  if (!k || take(c, k, 1) < 1) return false;
  m.inv[k] = (m.inv[k] || 0) + 1;
  const auto = !m.s && !o.feed;
  if (auto) o.auto.n[k]--;
  if (m.s || auto) o.got[k] = (o.got[k] || 0) + 1;
  return true;
}
// fetched for something that is not wanted any more, for example by Keep printing before another order. It goes back first,
// also with Auto-store off, because it can keep a slot occupied that the order needs
function strayOne(o, m, c) {
  // half a batch that keep.js does not need any more, or a crop that was chosen before
  if (!m.s) {
    const goal = o.feed || o.auto?.k, wants = goal && m.make[goal] ? m.uses(goal) : {}, whole = i => Object.keys(m.make).some(w => { const u = m.uses(w); return u[i] && Object.keys(u).every(q => m.inv[q] >= u[q]); });
    const k = Object.keys(o.got).find(i => m.inv[i] > 0 && !wants[i] && !whole(i));
    if (!k || store(c, k, 1) < 1) return false;
    if (!--m.inv[k]) delete m.inv[k];
    if (!--o.got[k]) delete o.got[k];
    return true;
  }
  const q = recipe(o, m), k = Object.keys(o.got).find(i => !q?.cost[i] && m.inv[i] > 0);
  if (!k || store(c, k, 1) < 1) return false;
  if (!--m.inv[k]) delete m.inv[k];
  if (!--o.got[k]) delete o.got[k];
  return true;
}
function sendOne(o, m, c) {
  if (strayOne(o, m, c)) return true;
  // what a terminal asked for goes to the storage also with Auto-store off, and no more than that: the rest is the player's
  const k = Object.keys(o.due || {}).find(i => o.due[i] > 0 && m.out[i] > 0) || o.send && Object.keys(m.out).find(i => m.out[i] > 0 && canStore(i));
  if (!k || store(c, k, 1) < 1) return false;
  if (o.due?.[k]) o.due[k]--;
  if (!--m.out[k]) delete m.out[k];
  return true;
}
// t: the part of a second the base worked. A link that has nothing to do saves up one item at most
const turn = (had, t, act) => { let v = had + t; while (v >= 1 - 1e-9 && act()) v--; return Math.min(1, Math.max(0, v)); };
export function runLinks(t) {
  for (const o of gm.S.mlinks) {
    // a project or part that can only be made once may have been finished somewhere else
    if (o.want && !printRecipe(o.want.id)) { delete o.want; sendBack(o); }
    const c = netOf(o), m = online(c) && side(o);
    if (!m) continue;
    o.cout = turn(o.cout, t, () => sendOne(o, m, c));
    o.cin = turn(o.cin, t, () => fetchOne(o, m, c));
  }
}

// ---------- in words ----------
const low = k => ITEMN[k].toLowerCase();
export function linkState(o) {
  const c = netOf(o), off = offWhy(o), m = side(o), bad = t => ({ on: false, t }), good = t => ({ on: true, t });
  if (off) return bad(off);
  if (!c.racks.length) return bad('Connect a drive rack');
  if (!c.bays.length) return bad('Insert a drive in a rack');
  if ((o.send || o.due) && c.free < 1 && Object.values(m.out).some(n => n > 0)) return bad('Storage full');
  const l = needs(o, m);
  if (!l.length) return m.s && o.want && !m.s.job && noRoom(m, recipe(o, m) || { id: o.want.id }) ? bad('Take out the finished prints first') : good('Online');
  const k = l.find(i => there(o, c, i) > 0 && fitN(i, m.box) > 0);
  if (k) return good('Fetching ' + low(k));
  const full = l.find(i => there(o, c, i) > 0), kept = l.find(i => c.n[i] > 0);
  return bad(full ? `No slot free for ${low(full)}` : kept ? `The ${low(kept)} in storage is for a request or print` : `No ${low(l[0])} in storage`);
}

// ---------- loading ----------
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o), count = n => Number.isSafeInteger(n) && n > 0;
// Called by repairDigital(): keeps the links that are in a machine, and gives back how many were not. Settings that make no sense are reset
export function repairLinks(S) {
  const all = Array.isArray(S.mlinks) ? S.mlinks : [], used = new Set(), good = [];
  for (const o of all) {
    if (!plain(o) || used.has(o.on)) continue;
    const m = typeof o.on === 'string' && !BASE.includes(o.on) ? S.objs.find(q => 'g' + q.id === o.on && isXMach(q)) : null;
    const kind = m ? XDEF[m.k].base : o.on === 'print' ? 'printer' : o.on;
    if (!m && !(BASE.includes(o.on) && !S.off?.[o.on] && S.up?.[kind] > 0)) continue;
    used.add(o.on);
    const l = newLink(o.id, o.on), part = v => Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
    l.cin = part(o.cin); l.cout = part(o.cout); l.send = o.send === 0 ? 0 : 1;
    if (plain(o.got)) for (const k in o.got) if (canStore(k) && count(o.got[k])) l.got[k] = o.got[k];
    if (plain(o.due)) for (const k in o.due) if (canStore(k) && count(o.due[k])) (l.due ??= {})[k] = o.due[k];
    if (kind === 'printer') {
      const w = o.want;
      if (plain(w) && typeof w.id === 'string' && count(w.n) && w.n < 1e6) l.want = { id: w.id, n: w.n, of: count(w.of) && w.of >= w.n ? w.of : w.n, ...(count(w.ask) ? { ask: w.ask } : {}) };
    } else if (typeof o.feed === 'string' && Object.hasOwn(m ? makes(m) : procOf(kind).make, o.feed)) l.feed = o.feed;
    good.push(l);
  }
  // of something you can have only one of, only the first order stands
  const once = new Set();
  for (const l of good) if (l.want && !STK[l.want.id]) { if (once.has(l.want.id)) delete l.want; else once.add(l.want.id); }
  for (const j of [S.job, S.sh?.job, ...S.objs.map(o => o.job)].filter(plain)) {
    const c = RECIPES.find(r => r[0] === j.id)?.[3] || [], most = k => Math.max(0, ...c.map(q => q[k] || 0)) * (j.n || 1);
    if (plain(j.got)) { for (const k in j.got) if (!count(j.got[k]) || !canStore(k) || !(j.got[k] <= most(k))) delete j.got[k]; } else delete j.got;
    if (!Array.isArray(j.nr) || j.nr.length !== 2 || !j.nr.every(count)) delete j.nr;
  }
  S.mlinks = good;
  repairAsks(S);
  return all.length - good.length;
}
// where the machine of a link stands in a save that is not in play yet
export function placeOf(S, on) {
  if (!BASE.includes(on)) return S.objs.find(o => 'g' + o.id === on);
  const p = S.pos?.[on] || HOME[on];
  return { x: +p[0], y: +p[1], w: ITEMS[on].w, h: ITEMS[on].h };
}

// ---------- putting one in and taking it out; the caller moves the item and the cables ----------
export function addLink(on) { gm.S.mlinks.push(newLink(gm.S.nid++, on)); relinkData(); }
export function dropLink(o) {
  requeue(o);
  delete o.want;
  sendBack(o);
  const id = 'g' + o.id, l = linksOf(id);
  gm.S.dataLinks = gm.S.dataLinks.filter(w => !l.includes(w));
  gm.S.mlinks = gm.S.mlinks.filter(q => q !== o);
  relinkData();
  return l.length;
}

// a purple plug on the corner of the machine
export function paintLink(o, R, on) {
  const x = o.x + o.w - 4, y = o.y + o.h - 7;
  R(x, y, 5, 5, '#332e46'); R(x + 1, y + 1, 3, 3, on ? '#7a55c8' : '#3a3154'); R(x + 2, y + 2, 1, 1, on ? '#9df08a' : '#ef6f5b'); R(x + 5, y + 1, 1, 3, '#b48cff');
}
