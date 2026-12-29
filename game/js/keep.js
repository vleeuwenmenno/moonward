// js/keep.js - Little Moon Farm: keep in stock: a terminal holds a list of amounts, and linked machines keep the storage at them
// gm.S.keep is the list, the most important first: {id, k, n, at, off}. k is the item, n the amount, at the terminal ('g7') and
// off is 1 while it is paused. Once a second (once every two seconds while away) the whole plan of a network is made again from
// what is in the storage and what is on its way, so nothing has to be remembered and nothing can be ordered twice:
// - what is missing is planned in batches, parts first. A batch that cannot be finished claims nothing;
// - prints that were handed to a printer but have not started are planned again as well: what was fetched for them counts as
//   stock, and a printer that is not needed any more, or that would wait forever, gives everything back;
// - what an earlier target needs is out of reach for the later ones, and nothing takes stock from an earlier target;
// - a batch for a printer becomes a request (requests.js) with the number of the target in keep, and one for a furnace, grinder,
//   press or centrifuge becomes auto on its link (mach-link.js): the work and how many of each material to fetch.
// - work with several ingredients (MIXES in machines.js) goes to the gas furnaces that are set to it, and only as whole batches.
// gm.keepSay has a line about each target for the window: number of the target -> {t, on}.
import { gm } from './state.js';
import { ITEMN, MACH, MIXES, RECIPES, STK, canStore, fitN, known } from './data.js';
import { obj } from './world.js';
import { outFull } from './belts.js';
import { XDEF, givesOf, mixOf, printRecipe, procOf, procs } from './machines.js';
import { netOf, offWhy, online } from './datanet.js';
import { side } from './mach-link.js';
import { fuelWhy, isBurner } from './gas-furnace.js';
import { askable, batch, canTake, dropAsk, forKeep, madeOf, outstanding } from './requests.js';

export const MOSTK = 24, TOP = 9999; // targets, and the highest amount
const AHEAD = 8; // batches of one target that are given out at a time. The materials for the others are set apart
const low = k => ITEMN[k].toLowerCase();
// item -> [machine, material, how many of it]. When an item can be made in more ways, the first one counts: stations before
// machines that are only loose, and then the order of make. A machine with a choice (pick in XDEF) has no material here: that is
// only what the player chose in the linked ones, see chosen()
// product: [kind of machine, work, what one piece of work takes]. A gas furnace that is set to a mix is a kind of its own: it makes that and nothing else
const mixKind = p => 'mix:' + p, mixed = id => id.startsWith('mix:') ? id.slice(4) : '';
const FROMM = () => { const l = {}; for (const id of procs()) { const M = procOf(id); for (const m in M.make) l[M.make[m]] ??= [id, M.pick ? null : m, { [m]: M.need || 1 }]; } for (const p in MIXES) l[p] ??= [mixKind(p), p, MIXES[p].cost]; return l; };
const called = id => mixed(id) ? `gas furnace set to ${low(mixed(id))}` : XDEF['x' + id].name.toLowerCase();
let froms = null;
const machineFor = k => (froms ??= FROMM())[k];
// what a target can be set for: anything a machine makes, and what a printer can print more than once. What only a loose machine
// makes is not on the list before the research for that machine, and a mix not before its own
export const keepable = () => [...Object.keys(froms ??= FROMM()).filter(k => mixed(froms[k][0]) ? known(k) : MACH[froms[k][0]] || known('x' + froms[k][0])), ...askable().filter(id => STK[id]).map(madeOf)];
export const stepOf = k => machineFor(k) ? mixed(machineFor(k)[0]) ? 1 : givesOf(procOf(machineFor(k)[0])) : batch(k);
export const keepsOn = c => { const seen = new Set(); return gm.S.keep.filter(q => netOf(obj(q.at) || {}) === c && !seen.has(q.k) && seen.add(q.k)); };
const kindOf = on => { const o = obj(on); return procOf(on) ? on : mixOf(o) ? mixKind(o.pick) : XDEF[o?.k]?.base; };
// has what it runs on: power, or fuel for a gas furnace. One without fuel gets no work, so another furnace can take it
const powered = o => !o.on.startsWith('g') || (isBurner(obj(o.on)) ? !fuelWhy(obj(o.on)) : gm.LINK.has(o.on));

// can this machine take the material now, or as soon as it has finished what is in it? Half a batch of something else that was put
// in by hand never finishes. What came from the storage (got) goes back there by itself, see strayOne() in mach-link.js
// A machine that is set to a mix has a slot for every ingredient, so only something else that is still inside is in the way
const able = (o, m, mat) => !!m.make[mat] && powered(o) && !outFull(m.out, m.make[mat], m.gives)
  && (m.mix ? Object.keys(m.inv).every(k => !m.inv[k] || m.uses(mat)[k] || m.inv[k] <= (o.got[k] || 0)) : fitN(mat, m.box) + (m.inv[mat] || 0) >= m.need || Object.keys(m.inv).every(k => !m.inv[k] || !!m.make[k] && !outFull(m.out, m.make[k], m.gives) && m.inv[k] % m.need <= (o.got[k] || 0)));

// ---------- what is there and what is coming ----------
// how many whole pieces of work the materials in l are enough for, and what is left of them after that
const wholes = (u, l) => Math.min(...Object.keys(u).map(i => Math.floor((l[i] || 0) / u[i])));
const rest = (m, k) => { const u = m.uses(k), w = wholes(u, m.inv); return Object.fromEntries(Object.keys(u).map(i => [i, (m.inv[i] || 0) - w * u[i]]).filter(q => q[1] > 0)); };
function survey(c) {
  const have = { ...c.n }, inc = {}, parts = {}, links = [], add = (l, k, n) => { if (n > 0) l[k] = (l[k] || 0) + n; };
  const kept = outstanding(c, false);
  for (const k in kept) have[k] = Math.max(0, (have[k] || 0) - kept[k]);
  for (const o of gm.S.mlinks) {
    const m = netOf(o) === c && side(o);
    if (!m) continue;
    links.push({ o, m });
    for (const k in m.out) add(inc, k, o.send && canStore(k) ? m.out[k] : o.due?.[k]);
    if (m.s) {
      const j = m.s.job, w = o.want;
      if (j && (o.send || j.send)) add(inc, madeOf(j.id), ((j.n || 1) - (j.done || 0)) * batch(j.id));
      if (forKeep(w) || !w && !m.s.loop) for (const k in o.got) add(have, k, o.got[k]);
      else if (w && (o.send || w.ask)) add(inc, madeOf(w.id), w.n * batch(w.id));
    } else for (const k in m.make) {
      // with Auto-store off only the batches with something from the storage in them go there. What was put in by hand is used
      // first, see machineDone(), so the batches that are made of that alone stay in the machine
      const u = m.uses(k), whole = wholes(u, m.inv), own = Object.fromEntries(Object.keys(u).map(i => [i, Math.max(0, (m.inv[i] || 0) - (o.got[i] || 0))]));
      add(inc, m.make[k], (o.send ? whole : whole - Math.min(whole, wholes(u, own))) * m.gives);
      // a part of a batch that waits in a machine, whoever put it there: only that machine can use it. Of several ingredients
      // there can be enough of one for more batches, and then each of those is a part of its own
      if (!o.feed && able(o, m, k)) for (let l = rest(m, k); Object.keys(l).length;) {
        const has = {};
        for (const i in l) { has[i] = Math.min(l[i], u[i]); if (!(l[i] -= has[i])) delete l[i]; }
        (parts[k] ??= []).push({ o, has, n: Object.values(has).reduce((a, b) => a + b, 0) });
      }
    }
  }
  for (const a of gm.S.asks) if (!a.keep && netOf(obj(a.at) || {}) === c) add(inc, madeOf(a.what), a.n * batch(a.what));
  for (const k in parts) parts[k].sort((a, b) => b.n - a.n);
  return { have, inc, parts, links };
}

// ---------- the plan ----------
function plan(c) {
  const { have, inc, parts, links } = survey(c), can = new Set(askable()), prints = links.filter(l => l.m.s), roomy = {}, log = [], recipes = {};
  const kinds = new Map();
  for (const l of links) if (!l.m.s) { const k = kindOf(l.o.on); kinds.set(k, [...(kinds.get(k) || []), l]); }
  const recipeOf = k => recipes[k] ??= [...can].find(id => STK[id] && madeOf(id) === k) || '';
  const set = (l, k, v) => { log.push([l, k, l[k]]); l[k] = v; };
  let steps = [], why = '';
  const no = t => { why ||= t; return false; };
  // the materials for a machine with a choice: only what the player chose in the machines that are free, in the order of those machines
  function chosen(l) {
    const free = l.filter(({ o, m }) => m.pick && !o.feed && able(o, m, m.pick));
    if (free.length) return [...new Set(free.map(({ m }) => m.pick))];
    const any = !l.some(({ o, m }) => !m.pick && !o.feed) && l.find(({ m }) => m.pick);
    return any ? [any.m.pick] : [];
  }
  // How many whole batches of this material there are now. Half a batch in a machine only counts with what is still missing in
  // that same machine, because two halves in two machines are not a batch
  function batches(mat, need) {
    let left = have[mat] || 0, n = 0;
    for (const p of parts[mat] || []) if (need - p.n <= left) { left -= need - p.n; n++; }
    return n + Math.floor(left / need);
  }
  // divides batches over the materials there is a choice of: [way, number]. What there is not enough for falls to the first one
  function split(w, times) {
    const l = [], use = (mat, n) => { if (n > 0) { l.push([{ ...w, cost: { [mat]: w.need }, mat }, n]); times -= n; } };
    for (const mat of w.mats) use(mat, Math.min(times, batches(mat, w.need)));
    use(w.mats[0], times);
    return l;
  }
  // how one batch of k is made: {cost, n} and the machine or recipe, or a reason why it is not
  function way(k) {
    const f = machineFor(k);
    if (f) {
      const l = kinds.get(f[0]);
      if (!l) return no(mixed(f[0]) ? `Set a gas furnace with a data link to ${low(k)}` : `No ${called(f[0])} with a data link for ${low(k)}`);
      const mats = f[1] ? [f[1]] : chosen(l), mat = mats[0];
      if (!mat) return no(`Choose a ${procOf(f[0]).pick} in the ${called(f[0])}`);
      if (!l.some(({ o }) => !o.feed || o.feed === mat)) return no(`Every ${called(f[0])} is set to keep making something else`);
      if (!l.some(({ o, m }) => !o.feed && able(o, m, mat))) return l.some(({ o, m }) => !o.feed && powered(o)) ? no(`Every ${called(f[0])} is full. Take something out`) : no(l.some(({ o }) => isBurner(obj(o.on))) ? `No ${called(f[0])} with power or fuel` : `No ${called(f[0])} with power`);
      const need = Object.values(f[2])[0];
      return { cost: f[1] ? f[2] : { [mat]: need }, n: stepOf(k), kind: f[0], mat, mats, need };
    }
    const id = recipeOf(k);
    if (!id) return no(`No ${low(k)} in storage`);
    if (!prints.length) return no('No 3D printer with a data link');
    const q = printRecipe(id);
    return (roomy[id] ??= prints.some(p => canTake(p, q)) ? 1 : 0) ? { cost: q.cost, n: batch(id), id } : no(`No printer with room for ${low(k)}`);
  }
  // sets n of k apart: from the storage, from what is coming, or by making more. The answer is 2 when all of it is there now
  function need(k, n, path) {
    const a = Math.min(have[k] || 0, n);
    if (a) { set(have, k, have[k] - a); n -= a; }
    if (!n) return 2;
    const b = Math.min(inc[k] || 0, n);
    if (b) { set(inc, k, inc[k] - b); n -= b; }
    if (n > 0) {
      const m = make(k, n, path);
      if (!m) return 0;
      if (m > n) set(inc, k, (inc[k] || 0) + m - n);
    }
    return 1;
  }
  // plans batches for at least n of k, and gives how many that will be, or 0
  function make(k, n, path) {
    if (path.includes(k)) return no(`${ITEMN[k]} is needed to make itself`);
    const w = way(k);
    if (!w) return 0;
    const times = Math.ceil(n / w.n);
    for (const [v, t] of w.mats?.length > 1 ? split(w, times) : [[w, times]]) {
      let ready = true;
      // parts of batches in the machines go first
      const used = v.kind && parts[v.mat]?.slice(0, t) || [];
      if (used.length) set(parts, v.mat, parts[v.mat].slice(used.length));
      for (const i in v.cost) {
        const a = v.cost[i] * t - used.reduce((x, p) => x + (p.has[i] || 0), 0);
        const r = a ? need(i, a, [...path, k]) : 2;
        if (!r) return 0;
        if (r < 2) ready = false;
      }
      steps.push([v, ready, t, used]);
    }
    return w.n * times;
  }
  const say = new Map(), asks = [], runs = new Map();
  for (const q of keepsOn(c)) {
    why = '';
    if (q.off) { say.set(q.id, { t: 'Paused', on: true }); continue; }
    let left = q.n;
    for (const l of [have, inc]) { const n = Math.min(l[q.k] || 0, left); if (n) l[q.k] -= n; left -= n; }
    const missing = q.n - Math.min(q.n, c.n[q.k] || 0), coming = missing - left;
    // tries to plan this many at once: all of it, or nothing changes
    const attempt = want => {
      log.length = 0; steps = [];
      const n = make(q.k, want, []);
      if (!n) { for (const [l, k, v] of log.reverse()) l[k] = v; return false; }
      if (n > left) inc[q.k] = (inc[q.k] || 0) + n - left;
      left -= n;
      return true;
    };
    let done = 0;
    for (; left > 0 && done < AHEAD; done++) {
      if (!attempt(1)) break;
      for (const [w, ready, times, used] of steps) if (ready) {
        if (w.id) { const a = asks.find(r => r.keep === q.id && r.what === w.id); if (a) a.n += times; else asks.push({ keep: q.id, what: w.id, n: times, at: q.at }); }
        else { const r = runs.get(w.kind) || new Map(); runs.set(w.kind, r); const j = r.get(w.mat) || { n: 0, at: new Map() }; r.set(w.mat, j); j.n += times; for (const p of used) j.at.set(p.o, (j.at.get(p.o) || 0) + 1); }
      }
    }
    // the rest is not given out yet, but what it needs is out of reach for the next targets
    if (done === AHEAD && left > 0) for (let n = 2 ** Math.floor(Math.log2(left)); n >= 1 && left > 0; n /= 2) while (left > 0 && attempt(Math.min(n, left)) && n > 1);
    say.set(q.id, !missing ? { t: 'In stock', on: true } : (done || coming > 0) ? c.free < 1 ? { t: 'Storage full', on: false } : { t: 'Being made', on: true } : { t: why || 'Waiting', on: false });
  }
  return { say, asks, runs, kinds, prints };
}

// Divides the batches of each kind of machine over the ones that are free. runs: kind -> work -> {n: batches, at: the machine a part
// of a batch waits in -> how many of the batches need it}. Those go to that machine, or two machines would both wait for the rest
function share(kinds, runs) {
  for (const [kind, all] of kinds) {
    const jobs = [...(runs.get(kind) || [])];
    let free = all.filter(({ o, m }) => !o.feed && powered(o) && jobs.length);
    const was = new Map(free.map(({ o }) => [o, o.auto?.k])), got = jobs.map(() => []);
    for (const { o } of all) delete o.auto;
    // first one machine for every material, in order; the ones that are left over help with the first materials
    for (let round = 0, more = true; more && free.length; round++) {
      more = false;
      jobs.forEach(([mat, { n, at }], i) => {
        if (n <= round) return;
        const fits = free.filter(({ o, m }) => able(o, m, mat));
        if (!fits.length) return;
        const rank = ({ o, m }) => (at.has(o) ? 4 : 0) + (Object.keys(rest(m, mat)).length ? 2 : 0) + (was.get(o) === mat ? 1 : 0);
        const l = fits.reduce((a, b) => rank(b) > rank(a) ? b : a);
        got[i].push(l); free = free.filter(q => q !== l); more = true;
      });
    }
    jobs.forEach(([mat, { n, at }], i) => {
      const l = got[i].map(({ o, m }) => ({ o, m, r: at.get(o) || 0 }));
      if (!l.length) return;
      for (let left = n - l.reduce((a, q) => a + q.r, 0); left > 0; left--) l.reduce((a, b) => b.r < a.r ? b : a).r++;
      for (const { o, m, r } of l) if (r) {
        const u = m.uses(mat), has = rest(m, mat);
        o.auto = { k: mat, n: Object.fromEntries(Object.keys(u).map(i => [i, Math.max(0, r * u[i] - (has[i] || 0))])) };
      }
    });
  }
}

// ---------- once for every step of the simulation, before the requests are handed out ----------
export function planKeeps() {
  const S = gm.S, say = gm.keepSay = new Map();
  for (const q of S.keep) if (!obj(q.at)) forget(q.id);
  S.keep = S.keep.filter(q => obj(q.at));
  joinKeeps();
  const old = S.asks.filter(a => a.keep);
  // what no printer has yet is planned again. What is being printed stays
  for (const a of old) { a.of -= a.n; a.n = 0; }
  for (const o of S.mlinks) delete o.auto;
  const fresh = [];
  for (const c of new Set(S.keep.map(q => netOf(obj(q.at))))) {
    if (!online(c)) { for (const q of keepsOn(c)) say.set(q.id, { t: q.off ? 'Paused' : offWhy(obj(q.at)), on: false }); continue; }
    const p = plan(c);
    for (const [id, l] of p.say) say.set(id, l);
    share(p.kinds, p.runs);
    for (const w of p.asks) {
      const a = w.a = old.find(r => r.keep === w.keep && r.what === w.what) || { id: S.nid++, what: w.what, n: 0, of: 0, s: 0, at: w.at, keep: w.keep };
      a.n = w.n; a.at = w.at; a.of = a.s + a.n;
      fresh.push(a);
    }
    // a printer keeps its share as far as it is still wanted. The one that has fetched most goes first
    const size = ({ o }) => Object.values(o.got).reduce((x, y) => x + y, 0);
    for (const l of p.prints.filter(r => forKeep(r.o.want)).sort((x, y) => size(y) - size(x))) {
      const w = l.o.want, a = fresh.find(r => r.id === w.ask), n = a && canTake(l, printRecipe(w.id)) ? Math.min(w.n, a.n) : 0;
      if (n < 1) { delete l.o.want; continue; }
      w.n = n; a.n -= n;
    }
  }
  // requests of the player go first, then these in the order of the plan
  S.asks = [...S.asks.filter(a => !a.keep), ...fresh, ...old.filter(a => !fresh.includes(a))];
}
// two terminals of networks that were joined can both have a target for the same item: the highest place and amount stay
function joinKeeps() {
  const S = gm.S, first = new Map(), gone = new Set();
  for (const q of S.keep) {
    const c = netOf(obj(q.at));
    if (!online(c)) continue;
    const l = first.get(c) || new Map(), p = l.get(q.k);
    first.set(c, l);
    if (!p) { l.set(q.k, q); continue; }
    p.n = Math.max(p.n, q.n);
    if (!q.off) delete p.off;
    gone.add(q); forget(q.id);
  }
  if (gone.size) S.keep = S.keep.filter(q => !gone.has(q));
}
export function runKeeps(dt) {
  const S = gm.S, every = gm.away ? 2 : 1;
  if (!S.keep.length) { if (S.mlinks.some(o => o.auto)) for (const o of S.mlinks) delete o.auto; return; }
  if (Math.floor(S.t / every) !== Math.floor((S.t - dt) / every)) planKeeps();
}

// ---------- the list ----------
const forget = id => { for (const a of gm.S.asks.filter(r => r.keep === id)) dropAsk(a.id); };
export const keepOf = (c, k) => keepsOn(c).find(q => q.k === k);
// n is the new amount; 0 takes it off the list. The answer is why it cannot be done, or ''
export function setKeep(o, k, n) {
  const c = netOf(o), q = c && keepOf(c, k), S = gm.S;
  if (!online(c)) return 'Cannot reach the network';
  n = Math.min(TOP, Math.max(0, Math.round(n)));
  if (q) {
    if (n) q.n = n; else { forget(q.id); S.keep = S.keep.filter(r => r !== q); }
  } else if (n) {
    if (keepsOn(c).length >= MOSTK) return 'The list is full. Remove something first';
    if (!keepable().includes(k)) return 'This cannot be made now';
    S.keep.push({ id: S.nid++, k, n, at: 'g' + o.id });
  }
  planKeeps();
  return '';
}
export function pauseKeep(id, off = -1) {
  const q = gm.S.keep.find(r => r.id === id);
  if (!q) return;
  if (off < 0 ? !q.off : off) { q.off = 1; forget(id); } else delete q.off;
  planKeeps();
}
// one place up, among the targets of its own network
export function raiseKeep(id) {
  const l = gm.S.keep, i = l.findIndex(q => q.id === id), c = i >= 0 && netOf(obj(l[i].at) || {});
  for (let j = i - 1; j >= 0; j--) if (netOf(obj(l[j].at) || {}) === c) { l.splice(j, 0, ...l.splice(i, 1)); planKeeps(); return true; }
  return false;
}

// ---------- loading: called by repairAsks(), before it looks at the requests ----------
export function repairKeeps(S) {
  const ids = new Set(), made = new Set([...Object.keys(froms ??= FROMM()), ...RECIPES.filter(r => STK[r[0]]).map(r => madeOf(r[0]))]);
  const count = n => Number.isSafeInteger(n) && n > 0;
  S.keep = (Array.isArray(S.keep) ? S.keep : []).filter(q => q && typeof q === 'object' && count(q.id) && q.id < 1e12 && !ids.has(q.id) && made.has(q.k) && canStore(q.k) && count(q.n)
    && S.objs.some(o => o.k === 'dterm' && 'g' + o.id === q.at) && ids.add(q.id)).slice(0, 200)
    .map(q => ({ id: q.id, k: q.k, n: Math.min(TOP, q.n), at: q.at, ...(q.off ? { off: 1 } : {}) }));
  for (const q of S.keep) S.nid = Math.max(S.nid, q.id + 1);
}
