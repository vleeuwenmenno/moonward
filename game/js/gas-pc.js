// js/gas-pc.js - Moonward: the Gas computer. It holds a short list of rules, the most important first, and switches the gas machines of the base by them. One for the whole base.
// An object of its own kind in gm.S.objs: {k:'gaspc', rows, off, m, wait}. off is 1 while it is paused. A row is one rule: {k, ...}, see RULES. m: what life support remembers, wait: { id: seconds } for machines it stopped a moment ago.
// "Life support first" is always the first rule. It is not in rows, so nothing can move or remove it.
// It never writes a setting of a machine. An order lies on top of the switch (o.on) and the mode the player chose, and runs(o) and orderOf(o) tell what counts now. So without power, paused or picked up every machine is back on its own settings at once, with nothing to restore.
// It can only do what a player can do by hand: switch an electrolyser, mixer, liquefier, scrubber or fuel cell on or off, and set a fuel cell to At night. Pumps, filters and valves are left out, because those can mix gases and the player is asked first.
// What a machine leaves for people (kept() in gas.js, waterKept() in electro.js, RESERVE in units.js) is worked out by the machines themselves after this, so no rule can reach it
import { gm } from './state.js';
import { daylight, powerCap } from './data.js';
import { RESERVE, energyText } from './units.js';
import { timeText } from './time.js';
import { capIn, supplyOf, waterIn } from './water.js';
import { GASDEV, gasDevs, gasMix, gasName, gasNet, gasWord, isCell, isCryo, isGasTank, isLiquefier, isLiquid, isMixer, isScrubber, isSplitter, portId } from './gas.js';
import { GASOF } from './cryo.js';

// kw: while there is a machine to switch. most: rules in all, with life support. hold: seconds a machine that it stopped stays off at least, so rules that work against each other never make it flicker.
// band, least: a stopped machine waits until there is this part more, at least so many units. pct: the same for batteries and water, in percent
export const GPC = { kw: .5, most: 8, hold: 10, band: .05, least: 2, pct: 5 };
// low, start: the stored power at which life support stops industry and lets it go again. air, back: bar below the setting for the same
export const LIFE = { low: RESERVE.slow, start: RESERVE.slow + 4, air: .1, back: .02 };
// n: on its button. one: once is enough. new: a fresh row
export const RULES = {
  fill: { n: 'Keep a gas at a level', new: () => ({ gas: 'h2', n: 200 }) },
  keep: { n: 'Keep a minimum of a gas', new: () => ({ gas: 'o2', n: 50 }) },
  power: { n: 'Only with enough power', new: () => ({ who: Object.keys(MAKERS).find(k => gm.S.objs.some(o => o.k === k)) || 'gmixer', n: 80 }) },
  water: { n: 'Only with enough water', one: 1, new: () => ({ n: 25 }) },
  night: { n: 'Backup power at night', one: 1, new: () => ({}) },
};
// the kinds of machine for the power rule: many, and what they do
export const MAKERS = { gmixer: ['Gas mixers', 'Make fuel mixture'], liquefier: ['Liquefiers', 'Make liquid fuel'], electrolyser: ['Electrolysers', 'Split water'], scrubber: ['CO2 scrubbers', 'Capture CO2'] };
export const PERCENT = { least: 10, most: 90, step: 5 }, MOSTGAS = 99999;

const TINY = 1e-6;
export const isGasPc = o => o?.k === 'gaspc';
// the one that works. A damaged save can hold a second one: that does nothing
export const gasPc = () => gm.S.objs.find(isGasPc);
export const currentGasPc = () => gm.S.objs.find(o => o.id === gm.xmId && isGasPc(o));
// why another one cannot be placed, or ''. r: the thing or ghost, so the one that is moved does not count itself
export const onePc = r => isGasPc(r) && gm.S.objs.some(o => isGasPc(o) && o.id !== r.id) ? 'Your base has a gas computer already. One is enough for all rules' : '';
export const steered = () => gasDevs().filter(o => isSplitter(o) || isMixer(o) || isLiquefier(o) || isScrubber(o) || isCell(o));
export const works = c => !!c && c === gasPc() && !c.off && !gm.lampsOff;

// ---------- what the machines take and give ----------
// [gas, port] of every inlet and outlet. A liquefier makes what the tank on its cold side is for
const coldOf = o => gasNet(portId(o, 'out'))?.every[0]?.o.only;
const gives = o => isSplitter(o) ? [['h2', 'h2'], ['o2', 'o2']] : isMixer(o) ? [['fuel', 'fuel']] : isScrubber(o) ? [['co2', 'out']] : isLiquefier(o) ? [[coldOf(o), 'out']] : [];
const takes = o => isMixer(o) || isCell(o) ? [['h2', 'h2'], ['o2', 'o2']] : isLiquefier(o) ? [[GASOF[coldOf(o)], 'in']] : [];
const at = (l, o, gas, net) => l(o).some(([k, p]) => k === gas && (!net || gasNet(portId(o, p)) === net));

// ---------- the tank of a rule ----------
// A rule names one tank (r.at, its number) and means everything that is joined to it
const tankOf = r => gm.S.objs.find(o => o.id === r.at && isGasTank(o));
export const netOfRule = r => { const o = tankOf(r); return o ? gasNet(portId(o, 'io')) : null; };
export const inNet = (n, gas) => gasMix(n)[gas] || 0;
// The networks to choose from for this gas: [{ id, o, more, net }], id is that of the first tank. Those that make or use it first
export function tanksFor(gas, r) {
  const seen = new Set(), l = [], mine = r && netOfRule(r);
  for (const o of gm.S.objs) if (isGasTank(o) && isCryo(o) === isLiquid(gas) && !seen.has(gasNet(portId(o, 'io')))) {
    const net = gasNet(portId(o, 'io')), mix = Object.keys(gasMix(net)), joined = steered().some(q => at(gives, q, gas, net) || at(takes, q, gas, net));
    seen.add(net);
    const fits = joined || mix.includes(gas) || !mix.length && net.every.every(t => !t.o.only || t.o.only === gas);
    if (fits || net === mine) l.push({ id: o.id, o, more: net.every.length - 1, net, joined });
  }
  return l.sort((a, b) => b.joined - a.joined);
}
export function pickTank(r) { const t = tanksFor(r.gas)[0]; if (t) r.at = t.id; else delete r.at; if (t) r.n = Math.max(1, Math.min(r.n, Math.max(10, Math.floor(t.net.cap)))); }

// ---------- what each rule wants, once every step ----------
// A mark is set below one value and only taken away above a higher one, so a rule never goes to and fro. Marks are in the save: r.m is a list of names
function mark(r, id, on, off) {
  const had = !!r.m?.includes(id), has = had ? !off : on;
  if (has !== had) { r.m = has ? [...(r.m || []), id] : r.m.filter(k => k !== id); if (!r.m.length) delete r.m; }
  return has;
}
export const bandOf = n => Math.max(Math.min(GPC.least, n / 2), n * GPC.band);
const storedPart = () => gm.S.power / Math.max(1, powerCap()) * 100;
const waterPart = o => { const s = supplyOf('g' + o.id), cap = capIn(s); return cap > 0 ? waterIn(s) / cap * 100 : null; };
export const nightNow = () => daylight() <= .5;
// { on, want: Map of machine to { on, mode } }. on: it is doing something now. Every rule gives an order only while it has something to say, and a machine without any order follows its own switch
const WANT = {
  fill(r, all) {
    const net = netOfRule(r), want = new Map(), have = inNet(net, r.gas);
    if (!net) return { on: false, want };
    const full = mark(r, 'full', have >= r.n - TINY, have < r.n - bandOf(r.n));
    for (const o of all) if (at(gives, o, r.gas, net)) want.set(o, { on: full ? 0 : 1 });
    return { on: !full, want };
  },
  keep(r, all) {
    const net = netOfRule(r), want = new Map(), have = inNet(net, r.gas);
    if (!net) return { on: false, want };
    const low = mark(r, 'low', have < r.n - TINY, have >= Math.max(r.n, Math.min(net.cap, r.n + bandOf(r.n))) - TINY);
    if (low) for (const o of all) if (at(takes, o, r.gas, net)) want.set(o, { on: 0 });
    return { on: low, want };
  },
  power(r, all) {
    const now = storedPart(), low = mark(r, 'low', now < r.n, now >= Math.min(99.9, r.n + GPC.pct));
    return { on: low, want: new Map(low ? all.filter(o => o.k === r.who).map(o => [o, { on: 0 }]) : []) };
  },
  water(r, all) {
    const want = new Map(), l = all.filter(isSplitter);
    if (r.m) for (const id of r.m) if (!l.some(o => 'g' + o.id === id)) mark(r, id, false, true); // picked up
    for (const o of l) { const now = waterPart(o); if (now !== null && mark(r, 'g' + o.id, now < r.n, now >= Math.min(99.9, r.n + GPC.pct))) want.set(o, { on: 0 }); }
    return { on: want.size > 0, want };
  },
  night(r, all) { const on = nightNow(); return { on, want: new Map(on ? all.filter(isCell).map(o => [o, { on: 1, mode: 'night' }]) : []) }; },
};
// Life support. With little power stored industry waits, and no rule may stop a fuel cell. While the pressure is low, nothing that takes oxygen works, except a fuel cell: its power runs the oxygen generator.
// Air stands still while the game is closed, so the pressure stops nothing then
function life(c, all) {
  const S = gm.S, low = mark(c, 'power', S.power < LIFE.low, S.power >= LIFE.start), thin = mark(c, 'air', S.rooms.length > 0 && S.bar < S.setbar - LIFE.air, S.bar >= S.setbar - LIFE.back) && !gm.away, want = new Map();
  for (const o of all) if (!isCell(o) && (low || thin && at(takes, o, 'o2'))) want.set(o, { on: 0 });
  return { on: low || thin, low, thin, want };
}

// The outcome of the last step. orders: { on, mode, by, hold } by the number of a machine, by is the place in the list (0 is life support). rules: for each rule { on, hit: machines that follow it, lost: [{ o, by }] }
let now = { S: null, orders: new Map(), rules: [], works: false };
const fresh = () => now.S === gm.S ? now : { S: gm.S, orders: new Map(), rules: [], works: false };
export const orderOf = o => now.S === gm.S ? now.orders.get(o.id) : undefined;
// is this machine switched on at this moment, by the computer or else by its own switch? Everything that works asks this and not o.on
export const runs = o => { const q = orderOf(o); return q ? !!q.on : !!o.on; };
export const offWord = o => orderOf(o) ? 'Stopped by the gas computer' : 'Switched off';

// Called at the start of every step, live and away, and with dt 0 after a rule was changed. The first rule with an order for a machine wins
export function steer(dt) {
  const c = gasPc();
  now = { S: gm.S, orders: new Map(), rules: [], works: works(c) };
  if (!now.works) return;
  const all = steered(), first = life(c, all), l = [first, ...c.rows.map(r => WANT[r.k](r, all))];
  now.rules = l.map(q => ({ on: q.on, hit: [], lost: [] }));
  now.low = first.low; now.thin = first.thin;
  const wait = c.wait || {}, next = {};
  for (const o of all) {
    let win = null, by = 0;
    l.forEach((q, i) => {
      const w = q.want.get(o);
      if (!w) return;
      // an emergency: nothing takes away the power that is left
      if (first.low && isCell(o) && !w.on) { now.rules[i].lost.push({ o, by: 0 }); return; }
      if (!win) { win = w; by = i; }
      if (win.on === w.on) now.rules[i].hit.push(o); else now.rules[i].lost.push({ o, by });
    });
    const id = o.id;
    if (win) now.orders.set(id, { ...win, by });
    if (isCell(o)) continue; // backup power never waits
    if (win && !win.on) next[id] = GPC.hold;
    else if (wait[id] - dt > TINY) { next[id] = wait[id] - dt; if (win ? win.on : o.on) now.orders.set(id, { on: 0, by, hold: next[id] }); }
  }
  if (Object.keys(next).length) c.wait = next; else delete c.wait;
}
// it asks for power while it has something to look after
export const planGasPc = () => { const c = gasPc(); return c && !c.off && steered().length ? 1 : 0; };
// for the forecast: will this fuel cell work tonight, whatever it does now?
export const nightly = o => { const c = gasPc(), q = orderOf(o); return works(c) && c.rows.some(r => r.k === 'night') && !(q && !q.on); };

// ---------- the list ----------
export const canAdd = (c, k) => c.rows.length < GPC.most - 1 && Object.hasOwn(RULES, k) && !(RULES[k].one && c.rows.some(r => r.k === k));
export function addRule(c, k) {
  if (!canAdd(c, k)) return null;
  const r = { k, ...RULES[k].new() };
  if (r.gas) pickTank(r);
  c.rows.push(r);
  return r;
}
export function raiseRule(c, i) { if (i > 0 && i < c.rows.length) c.rows.splice(i - 1, 0, ...c.rows.splice(i, 1)); }
// a rule that was changed starts afresh
export const reset = r => { delete r.m; };
// picked up: the list waits for the next one that is placed
export function keepRules(c) { if (c.rows.length) gm.S.gasRules = c.rows; }
export function takeRules(c) { c.rows = gm.S.gasRules || []; delete gm.S.gasRules; }

// ---------- in words ----------
export const ruleText = r => r.k === 'fill' ? `Keep ${gasWord(r.gas)} at ${r.n.toLocaleString('en-US')}` : r.k === 'keep' ? `Keep at least ${r.n.toLocaleString('en-US')} ${gasWord(r.gas)}`
  : r.k === 'power' ? `${MAKERS[r.who][1]} only when the batteries are above ${r.n}%` : r.k === 'water' ? `Stop electrolysis when water is below ${r.n}%` : 'Backup power at night';
const few = l => l.length > 2 ? `${gasName(l[0])} and ${l.length - 1} more` : l.map(gasName).join(' and ');
const whole = n => Math.floor(n + TINY).toLocaleString('en-US'), up = t => t[0].toUpperCase() + t.slice(1);
// { tag, t } of rule i, 0 is life support. tag: Active, Resting, Overruled, Check or Waiting
export function ruleState(c, i) {
  const s = fresh(), q = s.rules[i];
  if (c.off) return { tag: 'Waiting', t: 'The computer is paused' };
  if (!s.works || !q) return { tag: 'Waiting', t: gm.lampsOff ? 'No power, so machines follow their own switches' : 'Starting' };
  const lost = [...new Set(q.lost.map(e => e.by))].map(by => `Rule ${by + 1} wins at ${few(q.lost.filter(e => e.by === by).map(e => e.o))}`).join('. ');
  const { tag, t } = i ? told(c.rows[i - 1], q) : lifeTold(s, q);
  return { tag: lost && !q.hit.length ? 'Overruled' : tag, t: lost ? `${t}. ${lost}` : t };
}
const lifeTold = (s, q) => s.low ? { tag: 'Active', t: `Little power stored: ${q.hit.length ? few(q.hit) + (q.hit.length > 1 ? ' wait' : ' waits') : 'industry waits'} until there is ${energyText(LIFE.start)}` }
  : s.thin ? { tag: 'Active', t: `Low pressure: ${q.hit.length ? few(q.hit) + (q.hit.length > 1 ? ' take' : ' takes') + ' no oxygen' : 'nothing takes oxygen'} until it is back` } : { tag: 'Resting', t: 'There is enough air and power' };
function told(r, q) {
  const every = [...q.hit, ...q.lost.map(e => e.o)], it = few(every), many = every.length > 1;
  if (r.k === 'fill' || r.k === 'keep') {
    const n = netOfRule(r), have = whole(inNet(n, r.gas)), joined = n && steered().some(o => at(r.k === 'fill' ? gives : takes, o, r.gas, n));
    if (!n) return { tag: 'Check', t: r.at === undefined ? 'Choose a tank first' : 'Its tank is gone. Choose another one' };
    if (!joined) return { tag: 'Check', t: r.k === 'fill' ? `Nothing it can switch makes ${gasWord(r.gas)} for this tank` : `Nothing it can switch uses ${gasWord(r.gas)} from this tank` };
    if (r.k === 'fill') return q.on ? { tag: 'Active', t: `${have} now, so ${it} ${many ? 'are' : 'is'} on${n.cap < r.n - TINY ? `. The tanks only hold ${whole(n.cap)}` : ''}` } : { tag: 'Resting', t: `${have} is enough, so ${it} ${many ? 'are' : 'is'} off` };
    return q.on ? { tag: 'Active', t: `${have} left, so ${it} ${many ? 'wait' : 'waits'}${n.cap < r.n - TINY ? `. The tanks only hold ${whole(n.cap)}` : ''}` } : { tag: 'Resting', t: `${have} is more than enough` };
  }
  if (r.k === 'power') {
    const p = Math.floor(storedPart() + TINY);
    if (!gm.S.objs.some(o => o.k === r.who)) return { tag: 'Check', t: `There are no ${MAKERS[r.who][0].replace(/^[A-Z][a-z]/, m => m.toLowerCase())} yet` };
    return q.on ? { tag: 'Active', t: `${p}% stored, so ${it} ${many ? 'wait' : 'waits'} until ${r.n + GPC.pct}%` } : { tag: 'Resting', t: `${p}% stored is enough` };
  }
  if (r.k === 'water') {
    const l = steered().filter(isSplitter).map(waterPart).filter(v => v !== null);
    if (!l.length) return { tag: 'Check', t: 'No electrolyser on a water tank yet' };
    return q.on ? { tag: 'Active', t: `${Math.floor(Math.min(...l) + TINY)}% water, so ${it} ${many ? 'wait' : 'waits'} until ${r.n + GPC.pct}%` } : { tag: 'Resting', t: `${Math.floor(Math.min(...l) + TINY)}% water is enough` };
  }
  return !steered().some(isCell) ? { tag: 'Check', t: 'There is no fuel cell yet' } : q.on ? { tag: 'Active', t: `It is dark: ${it} ${many ? 'make' : 'makes'} the power that is missing` } : { tag: 'Resting', t: 'Waits for the night' };
}
// what it does with one machine, or ''. For the window and the menu of that machine
export function orderText(o) {
  const c = gasPc(), q = orderOf(o);
  if (!c || !steered().includes(o)) return '';
  if (!q) return works(c) ? 'No rule needs it now, so its own switch counts' : c.off ? 'Paused, so its own switch counts' : 'No power, so its own switch counts';
  if (q.hold) return `Starts again in ${timeText(Math.ceil(q.hold))}`;
  return `Rule ${q.by + 1} ${q.on ? 'keeps it on' : 'keeps it off'}: ${up(q.by ? ruleText(c.rows[q.by - 1]) : 'Life support first')}`;
}
export function gasPcText(c) {
  if (c !== gasPc()) return 'Another gas computer looks after this base';
  if (gm.lampsOff) return 'No power';
  if (c.off) return 'Paused';
  if (!steered().length) return 'No gas machines to switch yet';
  const n = fresh().rules.filter(q => q.on).length;
  return n ? `${n} rule${n === 1 ? '' : 's'} active` : 'All rules at rest';
}
// for its picture: 'on', 'rest' or 'bad' for the first four rules
export const gasPcLook = c => [...Array(Math.min(4, 1 + c.rows.length)).keys()].map(i => ({ Active: 'on', Resting: 'rest', Waiting: 'off' })[ruleState(c, i).tag] || 'bad');

// ---------- a save from outside can hold anything ----------
const whole1 = (n, a, b) => Number.isFinite(n) ? Math.min(b, Math.max(a, Math.round(n))) : null;
function cleanRows(l) {
  const once = new Set(), out = [];
  for (const r of Array.isArray(l) ? l : []) {
    if (!r || typeof r !== 'object' || !Object.hasOwn(RULES, r.k) || RULES[r.k].one && once.has(r.k)) continue;
    const q = { k: r.k };
    if (r.k === 'fill' || r.k === 'keep') { q.gas = r.gas; q.n = whole1(r.n, 1, MOSTGAS); if (Number.isInteger(r.at)) q.at = r.at; if (!CHOICE.includes(q.gas)) continue; }
    else if (r.k !== 'night') { q.n = whole1(r.n, PERCENT.least, PERCENT.most); if (r.k === 'power') { q.who = r.who; if (!Object.hasOwn(MAKERS, q.who)) continue; } }
    if (q.n === null) continue;
    const marks = (Array.isArray(r.m) ? r.m : []).filter(m => typeof m === 'string' && (r.k === 'water' ? /^g\d+$/ : /^(full|low)$/).test(m));
    if (marks.length) q.m = [...new Set(marks)];
    once.add(q.k); out.push(q);
  }
  return out.slice(0, GPC.most - 1);
}
// the gases a rule can be about
export const CHOICE = ['h2', 'o2', 'fuel', 'co2', 'lh2', 'lo2'];
export function cleanGasPc(s, things) {
  const ids = new Set(things.map(o => o.id));
  for (const c of things) if (isGasPc(c)) {
    [c.w, c.h] = [16, 16];
    c.rows = cleanRows(c.rows);
    if (c.off) c.off = 1; else delete c.off;
    const m = (Array.isArray(c.m) ? c.m : []).filter(k => k === 'power' || k === 'air');
    if (m.length) c.m = [...new Set(m)]; else delete c.m;
    const w = Object.entries(c.wait && typeof c.wait === 'object' ? c.wait : {}).filter(([id, n]) => ids.has(+id) && Number.isFinite(n) && n > 0).map(([id, n]) => [id, Math.min(GPC.hold, n)]);
    if (w.length) c.wait = Object.fromEntries(w); else delete c.wait;
  }
  const kept = cleanRows(s.gasRules);
  if (kept.length) s.gasRules = kept; else delete s.gasRules;
}
