// js/history.js - Little Moon Farm: what flowed before, power and gas, and the window that shows it. Every sign for a flow (meter.js) opens it.
// One store remembers machines, kinds of machines and whole networks, so all of them look and work the same. It is sampled once a second with useNow(), makeNow() and gasNow() of flows.js, so a graph shows what the signs showed.
// A series is a ring of pairs [used, made] for each of the steps in PW. It is made when something flows for the first time, so a thing that never did anything costs nothing: no series means nothing flowed.
// A network has no id of its own: 'net:g12' is the power network that g12 is on ('net:base' that of the rooms) and 'gas:g7:io' the gas network of that port. What happens when networks join or split is in settle().
// The store is part of a save as gm.S.fl, packed as text, see packHistory(). It is optional: a farm without it starts empty.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ic, ITEMN, PW, RANGES, capOf, powerCap } from './data.js';
import { isBelt, PADTANK, isRm, netInfo, obj, owned, padTank, rmAt } from './world.js';
import { roomOf } from './rooms.js';
import { baseLoss, chargeNow, fixedIds, gasNow, lookOnce, lossOf, makeNow, useNow } from './flows.js';
import { gasDevs, gasFill, gasMix, gasNet, gasPorts, isFilter, isGasDev, isGasTank, isMover, portId, portOf, portsOf } from './gas.js';
import { pedalling } from './sim.js';
import { sfx } from './audio.js';
import { hud, isOn, nameOf, panel, windowTitle } from './ui.js';
import { FLOW, gasIcon, gasMeter, gasName, powerMeter } from './meter.js';
import { ranges } from './range-pick.js';
import { airName, airThere, isAir, readIcon, readName, readText, readings } from './atmo.js';
import { energyText, gasText, powerText } from './units.js';
import { timeText } from './time.js';

export const SAMPLE = 1, AWAY = 30; // seconds between two looks at every thing, also while time away is worked out
const TINY = 1e-6;
// { S: the farm it belongs to, wait: seconds since the last look, base: what the rooms used, made and lost while charging since then, t: seconds in the open entry and n: entries closed, for each step, of: the series by 'id|resource',
//   nets: the networks, power and gas: the network of every member, link and ports: what those were worked out from }
let H = null;
const start = () => ({ S: gm.S, wait: 0, base: [0, 0, 0], t: PW.map(() => 0), n: PW.map(() => 0), of: new Map(), nets: [], power: new Map(), gas: new Map(), link: null, ports: null, key: 0 });
function store() {
  if (H?.S !== gm.S) { H = start(); unpack(H); }
  return H;
}
const make = () => ({ now: new Float32Array(2), sum: new Float64Array(PW.length * 2), ring: PW.map(b => new Float32Array(b.keep * 2)), text: [] });
function put(h, id, res, used, made) {
  if (!(used > TINY || made > TINY)) return;
  const key = id + '|' + res;
  let s = h.of.get(key);
  if (!s) h.of.set(key, s = make());
  s.now[0] += used; s.now[1] += made;
}

// ---------- networks ----------
// A network: { kind: 'power' or 'gas', key: its name in the store, no: its number for the player, at: one of its members, born: how many entries of each step were closed when it began, cap: what it can store }
const pick = (h, kind) => { const l = h.nets.filter(r => r.kind === kind).map(r => r.no); let n = kind === 'gas' ? 1 : 2; while (l.includes(n)) n++; return n; };
const begin = (h, kind, at) => { const r = { kind, key: 'N' + ++h.key, no: at === 'base' ? 0 : pick(h, kind), at, born: [...h.n], cap: 0 }; h.nets.push(r); return r; };
const seriesOf = (h, r) => [...h.of].filter(([k]) => k.startsWith(r.key + '|'));
const forget = (h, r) => { for (const [k] of seriesOf(h, r)) h.of.delete(k); h.nets.splice(h.nets.indexOf(r), 1); };
// b becomes a part of a: what they used, made and lost is added up, and how full they were is weighed by what they can store
function absorb(h, a, b) {
  const all = a.cap + b.cap, wa = all ? a.cap / all : 1, wb = all ? b.cap / all : 0;
  for (const res of new Set([...seriesOf(h, a), ...seriesOf(h, b)].map(([k]) => k.split('|')[1]))) {
    const level = res === 'level', key = a.key + '|' + res, from = h.of.get(b.key + '|' + res);
    if (!from && !level) continue;
    let to = h.of.get(key);
    if (!to) h.of.set(key, to = make());
    to.text = [];
    // before one of them was there, the level is that of the other
    const mix = (i, x, y, back, j) => !level || j % 2 ? x + y : back > h.n[i] - a.born[i] ? y : back > h.n[i] - b.born[i] ? x : x * wa + y * wb;
    PW.forEach((p, i) => {
      for (let back = 1; back <= Math.min(p.keep, h.n[i]); back++) { const at = (h.n[i] - back) % p.keep * 2; for (const j of [at, at + 1]) to.ring[i][j] = mix(i, to.ring[i][j], from ? from.ring[i][j] : 0, back, j); }
      for (const j of [i * 2, i * 2 + 1]) to.sum[j] = mix(i, to.sum[j], from ? from.sum[j] : 0, 0, j);
    });
  }
  a.born = a.born.map((n, i) => Math.min(n, b.born[i])); a.cap = all;
  forget(h, b);
}
// Cables, pipes, valves or things changed, so work out which network is which. Each one goes on where most of its members are now; when more go on in the same place the largest keeps its number and the others are added to it.
// A part that was split off starts empty. It never gets a copy, because a valve that opens and closes would then count the same gas again and again.
function settle(h, kind, parts) {
  const was = h[kind], is = h[kind] = new Map(), to = new Map();
  for (const [i, l] of parts.entries()) for (const m of l) { is.set(m, i); const r = was.get(m); if (!r) continue; if (!to.has(r)) to.set(r, new Map()); const n = to.get(r); n.set(i, (n.get(i) || 0) + (m === 'base' ? 1e9 : 1)); }
  const best = parts.map(() => []);
  for (const r of h.nets.filter(r => r.kind === kind)) { const l = to.get(r); if (!l) { forget(h, r); continue; } const [i, n] = [...l].reduce((a, b) => b[1] > a[1] ? b : a); best[i].push([n, r]); }
  const recs = best.map((l, i) => {
    l.sort((a, b) => b[0] - a[0] || a[1].no - b[1].no);
    const r = l.length ? l[0][1] : begin(h, kind, parts[i][0]);
    for (const [, b] of l.slice(1)) absorb(h, r, b);
    r.at = parts[i][0];
    return r;
  });
  for (const [m, i] of is) is.set(m, recs[i]);
}
const joined = n => n.ports.some(p => p.split(':')[0] !== n.ports[0].split(':')[0]); // a port without a pipe is no network
function networks() {
  const h = store();
  if (gm.linkOf !== gm.S) return h; // another farm was just opened and its cables are not worked out yet
  if (h.link !== gm.LINK) { h.link = gm.LINK; settle(h, 'power', [['base', ...[...gm.LINK].filter(m => m !== 'base')], ...gm.NETS]); }
  const ports = gasPorts();
  if (h.ports !== ports) { h.ports = ports; settle(h, 'gas', [...new Set(ports.values())].filter(joined).map(n => n.ports)); }
  return h;
}
const isNet = id => /^(net|gas):/.test(id), member = id => id.slice(4);
function netOf(id) { const h = networks(), m = member(id); return id.startsWith('gas:') ? h.gas.get(m) : h.power.get(m === 'base' || gm.LINK.has(m) ? 'base' : m); }
export const netName = id => { const r = netOf(id); return !r ? 'Network' : r.kind === 'gas' ? 'Gas network ' + r.no : r.at === 'base' ? gm.S.rooms.length ? 'Base network' : 'Shelter network' : gm.podNet?.includes(r.at) ? 'Shelter' : 'Grid ' + r.no; };
// the gas networks, for the power window: [{ id, name, gases: [[gas, in, out]], net }]. A gas that is there but stands still is in it too
export function gasNetworks() {
  const h = networks(), sum = gasTotals(h);
  return h.nets.filter(r => r.kind === 'gas').sort((a, b) => a.no - b.no).map(r => { const net = gasNet(r.at), s = sum.get(r) || {}; for (const k of Object.keys(gasMix(net))) s[k] ||= [0, 0]; return { id: 'gas:' + r.at, name: netName('gas:' + r.at), net, gases: Object.entries(s).map(([k, q]) => [k, ...q]) }; }).filter(n => n.net.every.length || n.gases.length);
}
// what flows into and out of a gas network at one port or, for a pump or filter, at both: f comes from gasNow()
function eachFlow(h, o, f, add) {
  if (f.tank || !(f.rate > TINY)) return;
  if (f.dir !== 'by') { const r = h.gas.get(f.port); if (r) add(r, f.k, f.dir === 'out' ? f.rate : 0, f.dir === 'out' ? 0 : f.rate); return; }
  const a = h.gas.get(f.port), b = h.gas.get(portId(o, 'out')), m = isFilter(o) ? { [f.k]: 1 } : gasMix(gasNet(f.port)), all = Object.values(m).reduce((x, y) => x + y, 0);
  for (const k in m) { const n = f.rate * m[k] / all; if (a) add(a, k, 0, n); if (b) add(b, k, n, 0); }
}
function gasTotals(h) {
  const sum = new Map(), c = lookOnce();
  for (const o of gasDevs()) for (const f of gasNow('g' + o.id, c, o)) eachFlow(h, o, f, (r, k, i, u) => { if (!sum.has(r)) sum.set(r, {}); const q = sum.get(r)[k] ||= [0, 0]; q[0] += i; q[1] += u; });
  return sum;
}

// ---------- recording ----------
// what every thing and every network does right now. span: the seconds since the last look
function look(h, span) {
  for (const s of h.of.values()) s.now[0] = s.now[1] = 0;
  const c = lookOnce(), net = (r, k, i, u) => put(h, r.key, k, i, u), one = (id, o) => {
    const e = o?.k === 'bat' ? chargeNow(o) : 0, use = useNow(id, c, o), made = makeNow(id, o), r = o && !gm.LINK.has(id) && h.power.get(id);
    put(h, id, 'power', e > 0 ? e : use, e < 0 ? -e : made);
    if (r) put(h, r.key, 'power', use, made);
    if (e > 0) { put(h, id, 'level', 0, lossOf(o)); if (r) put(h, r.key, 'level', 0, lossOf(o)); }
    if (isGasDev(o)) for (const f of gasNow(id, c, o)) { put(h, id, f.k, f.dir === 'out' ? 0 : f.rate, f.dir === 'out' ? f.rate : 0); eachFlow(h, o, f, net); }
  };
  for (const id of fixedIds()) one(id, null);
  for (const o of gm.S.objs) one('g' + o.id, o);
  if (padTank()) one('gpad', PADTANK);
  for (const q of c.spots()) if (typeof q.i === 'number') one('p' + q.i, null);
  for (const k in gm.S.hat) one('belt:' + k, null);
  for (const r of gm.S.rooms) one(`room:${r[0]},${r[1]}`, null);
  for (const k in gm.draws) put(h, 'kind:' + k, 'power', gm.draws[k] * 60, 0);
  for (const k of ['solar', 'rtg']) put(h, 'kind:' + k, 'power', 0, c.made(k));
  put(h, 'kind:cell', 'power', 0, gm.cellNow * 60);
  for (const [id, res, v] of readings()) put(h, id, res, v, 0);
  put(h, 'kind:bike', 'power', 0, pedalling() * 60);
  const loose = new Map(gm.NETS.map(n => [h.power.get(n[0]), n]));
  for (const r of h.nets) {
    let level = 0, lost = 0;
    if (r.kind === 'gas') { const n = gasNet(r.at); r.cap = n?.cap || 0; level = gasFill(r.at); }
    else if (r.at === 'base') { r.cap = powerCap(); level = r.cap ? gm.S.power / r.cap : 0; lost = h.base[2] / span; put(h, r.key, 'power', h.base[0] / span, h.base[1] / span); }
    else if (loose.has(r)) { const f = netInfo(loose.get(r)); r.cap = f.cap; level = f.cap ? f.e / f.cap : 0; }
    put(h, r.key, 'level', level * 100, lost); // beside how full it is: what was lost while charging
  }
  h.base = [0, 0, 0];
}
// a thing that was picked up takes its history along
const gone = (key, have = null) => {
  const id = key.slice(0, key.indexOf('|'));
  return isAir(id) ? !airThere(id) : isNet(id) ? !netOf(id) : /^N\d/.test(id) || id.startsWith('kind:') || id === 'bike' ? false : fixedIds().includes(id) ? !owned(id) : isBelt(id) ? !gm.S.hat[id.slice(5)] : isRm(id) ? !roomOf(...rmAt(id)) : /^p\d/.test(id) ? !gm.S.plots[+id.slice(1)] : have ? !have.has(id) : !obj(id);
};
// dt seconds have passed, in a step of the simulation
export function logPower(dt) {
  const h = store();
  h.wait += dt; h.base[0] += gm.useNow * 60 * dt; h.base[1] += (gm.genNow + pedalling()) * 60 * dt; h.base[2] += baseLoss() * dt;
  if (h.wait < (gm.away ? AWAY : SAMPLE) - TINY) return;
  const span = h.wait;
  h.wait = 0;
  networks(); look(h, span);
  let closed = false;
  PW.forEach((b, i) => {
    for (let left = span; left > TINY;) {
      const dt = Math.min(left, b.step - h.t[i]);
      left -= dt; h.t[i] += dt;
      const full = h.t[i] >= b.step - TINY, at = h.n[i] % b.keep * 2;
      for (const s of h.of.values()) {
        s.sum[i * 2] += s.now[0] * dt; s.sum[i * 2 + 1] += s.now[1] * dt;
        if (full) { s.ring[i][at] = s.sum[i * 2] / b.step; s.ring[i][at + 1] = s.sum[i * 2 + 1] / b.step; s.sum[i * 2] = s.sum[i * 2 + 1] = 0; s.text[i] = null; }
      }
      if (full) { h.t[i] = 0; h.n[i]++; closed = true; }
    }
  });
  if (!closed) return;
  const have = new Set(gm.S.objs.map(o => 'g' + o.id));
  if (padTank()) have.add('gpad');
  for (const key of h.of.keys()) if (gone(key, have)) h.of.delete(key);
}
export const seriesCount = () => store().of.size, networkCount = () => networks().nets.length;

// ---------- in a save ----------
// gm.S.fl = { n, t: as above, nets: [[kind, number, a member, born, what it stores]], of: { 'g12|power': [used in steps of 2 s, of 15 s, of 120 s, and the same three for made] } }. A network is '0|power', by its place in nets.
// The numbers of one step are a text: the highest one, '~', and a sign for each entry that says how much of the highest it is, with a count behind it when it repeats. A thing has 80 steps from nothing to the highest, a network 6560.
const SIGNS = Array.from({ length: 91 }, (_, i) => String.fromCharCode(35 + i)).filter(c => !/[\d\\~]/.test(c)), BASE = SIGNS.length, PLACE = new Map(SIGNS.map((c, i) => [c, i]));
function packRow(l, fine) {
  const top = +Math.max(...l).toPrecision(5), most = fine ? BASE * BASE - 1 : BASE - 1;
  if (!(top > TINY)) return '';
  let t = '', last = -1, n = 0;
  const close = () => { if (n) t += (fine ? SIGNS[last / BASE | 0] : '') + SIGNS[last % BASE] + (n > 1 ? n : ''); };
  for (const v of l) { const q = v > TINY ? Math.min(most, Math.max(1, Math.round(v / top * most))) : 0; if (q === last) n++; else { close(); last = q; n = 1; } }
  close();
  return top + '~' + t;
}
function unpackRow(t, fine, most) {
  const [top, body = ''] = String(t).split('~'), l = [], max = +top;
  if (!(max > 0 && max < 1e9)) return l;
  for (const [, c, n] of body.matchAll(fine ? /(\D\D)(\d*)/g : /(\D)(\d*)/g)) { const v = [...c].reduce((a, q) => a * BASE + (PLACE.get(q) ?? 0), 0) / (fine ? BASE * BASE - 1 : BASE - 1) * max; for (let i = Math.min(+n || 1, most - l.length); i > 0; i--) l.push(v); }
  return l;
}
export function packHistory() {
  const h = networks(), at = new Map(h.nets.map((r, i) => [r.key, i])), of = {};
  for (const [key, s] of h.of) {
    const [id, res] = key.split('|'), i = at.get(id);
    const l = [0, 1].flatMap(side => PW.map((b, j) => {
      const c = s.text[j] ||= [];
      return c[side] ??= packRow(Array.from({ length: Math.min(h.n[j], b.keep) }, (_, k, have = Math.min(h.n[j], b.keep)) => s.ring[j][(h.n[j] - have + k) % b.keep * 2 + side]), i !== undefined);
    }));
    while (l.length && !l.at(-1)) l.pop();
    if (l.length) of[(i ?? id) + '|' + res] = l;
  }
  gm.S.fl = { n: [...h.n], t: h.t.map(v => +v.toFixed(2)), nets: h.nets.map(r => [r.kind, r.no, r.at, r.born, +r.cap.toFixed(1)]), of };
  delete gm.S.pw; delete gm.S.pwa;
}
const whole = v => Number.isInteger(v) && v >= 0;
function unpack(h) {
  const { fl, pw } = gm.S, fill = (key, rows, fine) => {
    const s = make();
    rows.forEach((l, j) => { const i = j % PW.length, b = PW[i], side = j < PW.length ? 0 : 1; l = l.slice(-Math.min(b.keep, h.n[i])); l.forEach((v, k) => s.ring[i][(h.n[i] - l.length + k) % b.keep * 2 + side] = v); s.sum[i * 2 + side] = (l.at(-1) || 0) * h.t[i]; });
    h.of.set(key, s);
  };
  try {
    if (fl && [fl.n, fl.t].every(l => Array.isArray(l) && l.length === PW.length) && fl.n.every(whole) && Array.isArray(fl.nets)) {
      h.n = [...fl.n]; h.t = fl.t.map((v, i) => v >= 0 && v < PW[i].step ? v : 0);
      const keys = fl.nets.map(l => { const [kind, no, at, born, cap] = Array.isArray(l) ? l : []; if (!['power', 'gas'].includes(kind) || !whole(no) || typeof at !== 'string' || h[kind].has(at)) return null; const r = begin(h, kind, at); Object.assign(r, { no, cap: cap > 0 ? cap : 0, born: h.n.map((n, i) => whole(born?.[i]) ? Math.min(n, born[i]) : n) }); h[kind].set(at, r); return r.key; });
      for (const [key, l] of Object.entries(fl.of || {})) {
        const m = /^([\w:,.-]+)\|(\w+)$/.exec(key), net = m && /^\d+$/.test(m[1]) ? keys[m[1]] : null;
        if (m && Array.isArray(l) && l.length <= PW.length * 2 && (net || /^\D/.test(m[1]) && !/^N\d/.test(m[1]))) fill((net || m[1]) + '|' + m[2], l.map((t, j) => unpackRow(t, !!net, PW[j % PW.length].keep)), !!net);
      }
    } else if (Array.isArray(pw) && pw.length === PW.length && pw.every(l => Array.isArray(l) && l.every(e => Array.isArray(e) && e.every(Number.isFinite)))) {
      // a farm from before version 279 has the power of the base alone, as [used, made, how full]
      const r = begin(h, 'power', 'base'); r.born = [0, 0, 0]; r.cap = powerCap(); h.power.set('base', r); h.n = pw.map(l => l.length);
      fill(r.key + '|power', [0, 1].flatMap(k => pw.map(l => l.map(e => e[k])))); fill(r.key + '|level', pw.map(l => l.map(e => e[2])));
    }
  } catch { Object.assign(h, start()); }
}

// ---------- the graph ----------
export const tierOf = sec => sec <= 300 ? 0 : sec <= 1800 ? 1 : 2;
// the entries of the last n steps of a thing or network, the oldest first: [used, made], or null from before a network was there
export function past(id, res, i, n) {
  const h = networks(), r = isNet(id) ? netOf(id) : null, b = PW[i], have = Math.min(n, h.n[i], b.keep), s = h.of.get((r ? r.key : id) + '|' + res);
  const l = Array.from({ length: have }, (_, j) => { const k = h.n[i] - have + j, at = k % b.keep * 2; return r && k < r.born[i] ? null : s ? [s.ring[i][at], s.ring[i][at + 1]] : [0, 0]; });
  // A reading starts when there is something to read. Nothing before that was measured, and the entry in which it began holds only a part
  if (isAir(id)) { const from = l.findIndex(p => p[0] > TINY); if (from) return l.map((p, j) => from < 0 || j <= from ? null : p); }
  return l;
}
// one drawing: lines is [[which number of an entry, colour]...], top: the highest value
function plot(d, n, top, lines, label) {
  const X = j => ((n - d.length + j) / (n - 1) * 300).toFixed(1);
  const path = k => d.map((p, j) => p ? `${j && d[j - 1] ? 'L' : 'M'}${X(j)},${(58 - p[k] / top * 54).toFixed(1)}` : '').join('');
  return `<svg class="pgraph" viewBox="0 0 300 62" preserveAspectRatio="none" role="img" aria-label="${label}">${lines.map(([k, c]) => `<path d="${path(k)}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
}
const WORDS = { in: ['Used', 'Made'], store: ['Filled', 'Gave'], tank: ['In', 'Out'] };
// The same graph for a network and for one thing. words: which words to use, by: it only passes through, title: what stands beside the choice of time
export function flowGraph(id, res, { words = 'in', by = false, title } = {}) {
  if (isAir(id)) return readGraph(id, res, title);
  const sec = RANGES[gm.S.rng]?.[1] ?? 600, i = tierOf(sec), b = PW[i], n = Math.round(sec / b.step), d = past(id, res, i, n), seen = d.filter(Boolean), power = res === 'power';
  if (seen.length < 2) return ranges(title) + '<p><small>Collecting data. This range fills in as you play.</small></p>';
  const say = power ? powerText : gasText, w = WORDS[words], sum = k => seen.reduce((a, p) => a + p[k], 0), avg = k => sum(k) / seen.length;
  const peak = Math.max(...seen.map(p => Math.max(p[0], p[1]))), top = Math.max(peak * 1.08, power ? .01 : .001), have = seen.length * b.step;
  const lost = power ? past(id, 'level', i, n).reduce((a, p) => a + (p?.[1] || 0), 0) * b.step / 60 : 0;
  const total = k => power ? energyText(sum(k) * b.step / 60) : `${+(sum(k) * b.step).toFixed(1)} units`;
  const sign = (v, dir) => power ? powerMeter(v, dir) : gasMeter(res, v, dir);
  const sides = by ? [[0, 'Moved', 'by']] : [[0, w[0], 'in'], [1, w[1], 'out']], what = power ? 'Power' : gasName(res);
  return ranges(title) + `<p class="legend">${sides.map(([k, t, dir]) => `<span><i style="background:${FLOW[dir]}"></i>${t}, average ${sign(avg(k), dir)}</span>`).join('')}</p>
<div class="gwrap"><div class="gaxis"><span>${say(top)}</span><span>${say(top / 2)}</span><span>${say(0)}</span></div><div>${plot(d, n, top, sides.map(([k, , dir]) => [k, FLOW[dir]]).reverse(), `${what}: ${sides.map(([k, t]) => `${t.toLowerCase()} ${say(avg(k))} on average`).join(', ')}`)}<div class="gtime"><span>${timeText(sec)} ago</span><span>now</span></div></div></div>
<p><small>Peak ${say(peak)}. ${sides.map(([k, t], j) => `${j ? t.toLowerCase() : t} ${total(k)}`).join(', ')}${lost > TINY ? `, lost while charging ${energyText(lost)}` : ''}${have < sec ? `, over the ${timeText(have)} recorded so far` : ''}.</small></p>`
    + (isNet(id) ? levelGraph(id, i, n) : '');
}

// a reading of the Atmosphere Monitor: a height, so there is one line and nothing to add up
function readGraph(id, res, title) {
  const sec = RANGES[gm.S.rng]?.[1] ?? 600, i = tierOf(sec), b = PW[i], n = Math.round(sec / b.step), d = past(id, res, i, n), l = d.filter(Boolean).map(p => p[0]), say = v => readText(id, res, v);
  if (l.length < 2) return ranges(title) + '<p><small>Collecting data. This range fills in as you play.</small></p>';
  const high = Math.max(...l), low = Math.min(...l), top = Math.max(high * 1.08, .001);
  return ranges(title) + `<div class="gwrap"><div class="gaxis"><span>${say(top)}</span><span>${say(top / 2)}</span><span>${say(0)}</span></div><div>${plot(d, n, top, [[0, '#8fdcf2']], `${readName(res)}, now ${say(l.at(-1))}`)}<div class="gtime"><span>${timeText(sec)} ago</span><span>now</span></div></div></div>
<p><small>Now ${say(l.at(-1))}. Highest ${say(high)}, lowest ${say(low)}${l.length * b.step < sec ? `, over the ${timeText(l.length * b.step)} recorded so far` : ''}.</small></p>`;
}

// how full the batteries or tanks of a network were
function levelGraph(id, i, n) {
  const d = past(id, 'level', i, n), what = id.startsWith('gas:') ? 'Gas in the tanks' : 'Stored in the batteries', last = d.at(-1)?.[0] || 0;
  return d.some(p => p?.[0] > 0) ? `<p><small>${what}, now ${Math.round(last)}% full</small></p><div class="gwrap"><div class="gaxis"><span>100%</span><span>0%</span></div><div>${plot(d, n, 100, [[0, '#ffc46b']], what)}</div></div>` : '';
}

// ---------- the window ----------
const KIND = {};
// the name of a kind of machine, as the power window calls it
export const kindName = (k, t) => { KIND[k] = t; return 'kind:' + k; };
let view = null; // { id, res, back: the window to go back to, prev: what this window showed before }
const nameFor = id => isAir(id) ? airName(id) : isNet(id) ? netName(id) : id.startsWith('kind:') ? KIND[id.slice(5)] || 'History' : thing(id);
function thing(id) { const o = obj(id), t = isBelt(id) ? ITEMN[gm.S.hat[id.slice(5)]?.t] : isRm(id) ? 'Room' : nameOf(id); return t[0].toUpperCase() + t.slice(1) + (o ? ' #' + o.id : ''); }
const icon = k => k === 'power' ? ic('power') : gasIcon(k);
// what there is to see of a thing or network, power first
function tabs(id, res) {
  const h = networks(), l = new Set(), key = isNet(id) ? netOf(id)?.key : id;
  if (id.startsWith('net:')) return ['power'];
  if (h.of.has(key + '|power')) l.add('power');
  if (isAir(id)) l.add(res); else if (id.startsWith('gas:')) for (const k in gasMix(gasNet(member(id)))) l.add(k); else { for (const f of gasNow(id)) l.add(f.k); l.add(res); }
  for (const k of h.of.keys()) if (k.startsWith(key + '|')) l.add(k.slice(key.length + 1));
  l.delete('level');
  const first = k => k === 'power' || k === 'bar';
  return [...l].sort((a, b) => first(b) - first(a) || (isAir(id) ? a.localeCompare(b) : 0));
}
// the networks a thing is on, as a list to go on to, each with what flows into and out of it now: the last look, so all of them are of the same moment
const CHEVRON = '<svg class="chev" viewBox="0 0 5 7" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h2v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1z" fill="currentColor"/></svg>';
function flowing(k, to) {
  const key = netOf(to).key + '|', sum = [0, 0];
  for (const [name, s] of networks().of) if (name.startsWith(key) && !name.endsWith('|level')) { sum[0] += s.now[0]; sum[1] += s.now[1]; }
  return ['in', 'out'].map((dir, i) => k === 'power' ? powerMeter(sum[i], dir) : gasMeter(k, sum[i], dir)).join('');
}
function jumps(id, l) {
  if (isNet(id) || isAir(id) || id.startsWith('kind:')) return '';
  const o = obj(id), at = !o || gm.LINK.has(id) ? 'base' : id, out = l.includes('power') && netOf('net:' + at) ? [['power', 'net:' + at, 'Power']] : [];
  if (isGasDev(o)) for (const p of portsOf(o)) if (netOf('gas:' + p)) out.push([gasNow(id).find(f => f.port === p)?.k || 'any', 'gas:' + p, portOf(p).n]);
  return out.length ? `<div class="cap"><span>On these networks</span></div><div class="hnets">${out.map(([k, to, t]) => `<button data-x="hist:${k}|${to}">${icon(k)}<span class="nname"><small>${t}</small>${netName(to)}</span><span class="nflow">${flowing(k, to)}</span>${CHEVRON}</button>`).join('')}</div>` : '';
}
const PANELS = ['power', 'machine', 'digital', 'melter', 'atmo', 'pod', 'craft', 'garage', 'rocket'];
// v: 'power|g12'. Opened from the menu of a thing there is no window to go back to
export function openHistory(v) {
  const at = v.indexOf('|'), id = v.slice(at + 1), back = PANELS.find(isOn) || null, keep = { xmId: gm.xmId, devId: gm.devId, curM: gm.curM };
  let res = v.slice(0, at);
  if (id.startsWith('gas:')) { const l = tabs(id); if (!l.includes(res)) res = l[0] || 'any'; }
  sfx('tap');
  if (isOn('history')) { view = view.id === id ? { ...view, res } : { id, res, prev: view }; $('history').scrollTop = 0; hud(); return; }
  panel(null);
  view = { id, res, back, keep };
  panel('history');
  $('history').scrollTop = 0; // the browser remembers where it was when it closed
}
// Closing first goes back to what this window showed before (true), and then to the window it was opened from (its name)
export function historyBack() { if (view?.prev) { view = view.prev; hud(); $('history').scrollTop = 0; return true; } const b = view?.back; if (!b) return null; Object.assign(gm, view.keep); return b; }
export function historyPanel() {
  if (!view) return;
  const { id, res } = view, o = isNet(id) || isAir(id) ? null : obj(id), gas = id.startsWith('gas:');
  if (gone(id + '|')) { view = null; panel(null); return; }
  const l = tabs(id, res), t = k => k === 'power' ? 'Power' : isAir(id) ? readName(k) : gasName(k), pic = isAir(id) ? readIcon : icon;
  windowTitle('histtitle', isAir(id) ? 'air' : 'power', nameFor(id));
  setHTML($('histinfo'), (l.length > 1 ? `<div class="cats htabs" role="group" aria-label="What to show">${l.map(k => `<button class="${k === res ? 'on' : ''}" data-x="hist:${k}|${id}" aria-pressed="${k === res}">${pic(k)}${t(k)}</button>`).join('')}</div>` : '')
    + flowGraph(id, res, { words: gas || isGasTank(o) ? 'tank' : o?.k === 'bat' ? 'store' : 'in', by: res !== 'power' && isMover(o), title: l.length > 1 ? undefined : `<h3>${t(res)}</h3>` }) + jumps(id, l)
    + (isNet(id) ? '<p class="note">When networks join, their histories are added up. A part that is split off starts again.</p>' : ''));
}
