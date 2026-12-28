// js/gas.js - Little Moon Farm: gas engineering. Tanks hold a mixture of gases, pipes and valves join their ports into networks, pumps move gas from one network to another.
// This has nothing to do with the air in the base (gm.S.air), the oxygen generator or the water pipes (gm.S.pipes).
// Where gas is: only in a vessel, as o.gas on the object ({ h2: 12.5, o2: 3 }, in units), or in gm.S.gasKept while its tank is picked up. Pipes, valves and pumps hold none,
// so taking them away never loses any. Every change goes through draw(), pour() and spread() below, and they keep the amount of each gas.
// Who makes or uses gas has its own file: electro.js has the electrolyser and the oxygen vent.
// Later machines need two things: a row in GASDEV, and addGas / takeGas / takeOnly / moveGas on their ports. A new gas is one row in GASES. See "Gas" in HANDOFF.md
import { gm } from './state.js';
import { SIZE } from './data.js';
import { CABLE, obj } from './world.js';
import { splitState, ventState } from './electro.js';

export const GASES = {
  h2: { n: 'Hydrogen', f: 'H2', c: '#9fd8ff' },
  o2: { n: 'Oxygen', f: 'O2', c: '#f4f7ff' },
  co2: { n: 'Carbon dioxide', f: 'CO2', c: '#9aa0ae' },
};
// a gas this version does not know, from a newer save, is kept and moved like any other, and shown by its key
const isGas = k => /^[a-z][a-z0-9]{0,11}$/.test(k);
export const gasInfo = k => Object.hasOwn(GASES, k) ? GASES[k] : { n: k.toUpperCase(), f: k.toUpperCase(), c: '#c5bfd2' };

// Gas is counted in units, and a tank is a part full: there is no pressure or temperature. rate: units a second of one pump at full power, kw: only while it moves gas
export const GAS = { rate: 2, kw: 1.5 };

// What has gas ports. ports: id, name for the player, and the place on the object where the pipe goes in. cap: how many units it holds, on the port called in `store` or else the first; without cap it holds nothing. out: it stands outside the base.
// On a port, gives: the only gas a machine puts in there, takes: the only gas it takes out. life: an oxygen vent, which keeps back a part of its tanks for the air of the base.
// joins(o): the groups of its ports that are one space right now. More ports, more vessels and other machines fit in here without changes below
export const GASDEV = {
  gtank: { cap: 100, ports: [{ id: 'io', n: 'Tank port', x: 7, y: 13 }] },
  gtankl: { cap: 500, out: 1, ports: [{ id: 'io', n: 'Tank port', x: 13, y: 13 }] },
  gvalve: { ports: [{ id: 'a', n: 'Left side', x: 1, y: 5 }, { id: 'b', n: 'Right side', x: 10, y: 5 }], joins: o => o.on ? [['a', 'b']] : [] },
  gpump: { ports: [{ id: 'in', n: 'Inlet', x: 1, y: 8 }, { id: 'out', n: 'Outlet', x: 14, y: 8 }] },
  electrolyser: { ports: [{ id: 'h2', n: 'Hydrogen outlet', x: 5, y: 13, gives: 'h2' }, { id: 'o2', n: 'Oxygen outlet', x: 17, y: 13, gives: 'o2' }] },
  gvent: { life: 1, ports: [{ id: 'in', n: 'Oxygen inlet', x: 5, y: 7, takes: 'o2' }] },
};
export const isGasDev = o => !!o && Object.hasOwn(GASDEV, o.k);
export const isGasTank = o => isGasDev(o) && GASDEV[o.k].cap > 0;
export const gasInside = o => isGasDev(o) && !GASDEV[o.k].out; // stands in the base
export const isValve = o => o?.k === 'gvalve', isPump = o => o?.k === 'gpump', isSplitter = o => o?.k === 'electrolyser', isVent = o => o?.k === 'gvent';
export const canFlip = o => isValve(o) || isPump(o) || isSplitter(o); // has a switch
export const gasDevs = () => gm.S.objs.filter(isGasDev);
export const currentGas = () => gm.S.objs.find(o => o.id === gm.xmId && isGasDev(o));

// a port is written as 'g7:out', also in a save
export const portId = (o, p) => `g${o.id}:${p}`;
export const portObj = id => typeof id === 'string' ? obj(id.split(':')[0]) : null;
export const portOf = id => { const o = portObj(id); return isGasDev(o) && GASDEV[o.k].ports.find(p => p.id === id.split(':')[1]) || null; };
export const portsOf = o => GASDEV[o.k].ports.map(p => portId(o, p.id));
export const portAt = id => { const o = portObj(id), p = portOf(id); return [o.x + p.x, o.y + p.y]; };
export const portName = id => `${portOf(id).n.toLowerCase()} of ${gasName(portObj(id))}`;
export const gasName = o => ({ gtank: 'gas tank', gtankl: 'large gas tank', gvalve: 'gas valve', gpump: 'gas pump', electrolyser: 'electrolyser', gvent: 'oxygen vent' })[o.k] + ' #' + o.id;
// the port of o that is closest to this point
export const nearPort = (o, x, y) => GASDEV[o.k].ports.map(p => [Math.hypot(o.x + p.x - x, o.y + p.y - y), portId(o, p.id)]).sort((a, b) => a[0] - b[0])[0][1];

// ---------- networks ----------
const TINY = 1e-9, sum = m => Object.values(m).reduce((a, n) => a + n, 0);
// how far a pipe has to go, from port to port. Like a cable it reaches CABLE. A longer one, while its machine is being moved, hangs loose and carries nothing
export const pipeLen = (a, b) => { const [p, q] = [a, b].map(portAt); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
export const longPipes = () => gm.S.gasPipes.filter(l => l.every(portOf) && pipeLen(...l) > CABLE);
// { o, x, y } of a port, or null: portObj() and portAt() without searching, for drawing
export const portSpot = id => { const q = nets().own.get(id); return q ? { o: q.o, x: q.o.x + q.p.x, y: q.o.y + q.p.y } : null; };
export const isLoose = l => nets().loose.has(l);
// call while a machine is dragged: only when a pipe gets too long or fits again the networks change
export function stretchGas() { const l = longPipes(), old = nets().loose; if (l.length !== old.size || l.some(p => !old.has(p))) settleGas(); }
// { of: the network of every port, pumps, loose: pipes that are too long, own: { o, p }, the machine and the place of every port }. A network: { ports, tanks: [{ o, cap }], cap, gives: the gases that machines put in, vents: the oxygen vents on it }. Kept until things, pipes or valves change; relink() makes a new gm.LINK after building, moving and loading
let known = null;
function nets() {
  const { objs, gasPipes } = gm.S, k = known;
  if (k && k.link === gm.LINK && k.objs === objs && k.pipes === gasPipes && k.nObjs === objs.length && k.nPipes === gasPipes.length) return k;
  return known = { link: gm.LINK, objs, pipes: gasPipes, nObjs: objs.length, nPipes: gasPipes.length, ...build(gasPipes, new Set(longPipes())) };
}
// the networks these pipes make. isOn says which valves are open, so a change can be looked at before it is made
function build(gasPipes, loose, isOn = o => o.on) {
  const next = new Map(), own = new Map(), tanks = new Map(), of = new Map(), pumps = [], join = (a, b) => { if (next.has(a) && next.has(b)) { next.get(a).push(b); next.get(b).push(a); } };
  for (const o of gm.S.objs) if (isGasDev(o)) {
    const d = GASDEV[o.k], id = p => portId(o, p);
    for (const p of d.ports) { next.set(id(p.id), []); own.set(id(p.id), { o, p }); }
    for (const l of d.joins?.({ ...o, on: isOn(o) }) || []) for (const p of l.slice(1)) join(id(l[0]), id(p));
    if (d.cap) tanks.set(id(d.store || d.ports[0].id), { o, cap: d.cap });
    if (isPump(o)) pumps.push({ o, a: id('in'), b: id('out') });
  }
  for (const l of gasPipes) if (!loose.has(l)) join(...l);
  for (const p of next.keys()) if (!of.has(p)) {
    const n = { ports: [p], tanks: [], cap: 0, gives: new Set(), vents: [] };
    of.set(p, n);
    for (const q of n.ports) {
      const { o, p: port } = own.get(q);
      if (port.gives) n.gives.add(port.gives);
      if (GASDEV[o.k].life) n.vents.push(o);
      if (tanks.has(q)) { n.tanks.push(tanks.get(q)); n.cap += tanks.get(q).cap; }
      for (const r of next.get(q)) if (!of.has(r)) { of.set(r, n); n.ports.push(r); }
    }
  }
  return { of, pumps, loose, own };
}
// the network behind a port, or null
export const gasNet = port => nets().of.get(port) || null;
export function gasMix(n) { const m = {}; for (const { o } of n?.tanks || []) for (const k in o.gas) m[k] = (m[k] || 0) + o.gas[k]; return m; }
const held = n => { let a = 0; for (const { o } of n.tanks) for (const k in o.gas) a += o.gas[k]; return a; };
const roomIn = n => Math.max(0, n.cap - held(n));
// Life support comes first. An oxygen vent keeps this part of the tanks it is piped to, in percent. Pumps and machines never take that last oxygen, only the vent does
export const AIRKEEP = { def: 25, all: [25, 50, 75] };
export const airKeep = o => o.keep ?? AIRKEEP.def;
// what counts as oxygen to breathe: almost pure, so that a trace of something else stops nobody
export const breathable = n => { const m = gasMix(n), all = sum(m); return all > TINY && (m.o2 || 0) >= all * .95; };
export const kept = n => n?.vents.length && breathable(n) ? n.cap * Math.max(...n.vents.map(airKeep)) / 100 : 0;
const free = n => n.vents.length ? Math.max(0, held(n) - kept(n)) : held(n);
export const gasIn = port => { const n = gasNet(port); return n ? held(n) : 0; };
export const gasRoom = port => { const n = gasNet(port); return n ? roomIn(n) : 0; };
// how full the tanks behind a port are, 0 to 1. Joined tanks are always equally full
export const gasFill = port => { const n = gasNet(port); return n?.cap ? held(n) / n.cap : 0; };
export const sameNet = (a, b) => !!gasNet(a) && gasNet(a) === gasNet(b);

// Puts exactly this mixture in the tanks of a network, all equally full. The last tank gets what is left, so rounding loses nothing
function spread(n, mix) {
  const last = n.tanks.length - 1, left = { ...mix };
  n.tanks.forEach(({ o, cap }, i) => {
    const own = {};
    for (const k in mix) { const v = i === last ? left[k] : mix[k] * cap / n.cap; if (v > 0) { own[k] = v; left[k] -= v; } }
    if (Object.keys(own).length) o.gas = own; else delete o.gas;
  });
}
// tanks that are level already are left alone, so looking again and again changes no digit
const level = n => { const m = gasMix(n); if (n.tanks.length > 1 && n.tanks.some(({ o, cap }) => Object.keys(m).some(k => Math.abs((o.gas?.[k] || 0) - m[k] * cap / n.cap) > TINY))) spread(n, m); };
// call after pipes, valves or things changed. relink() does this too
export function settleGas() { known = null; for (const n of new Set(nets().of.values())) level(n); }

// ---------- moving gas: the way in for every machine ----------
// n units of a mixture, every gas by its share
function portion(m, n) { const all = sum(m); if (n >= all - TINY) return { ...m }; const l = {}; for (const k in m) l[k] = m[k] * n / all; return l; }
function draw(n, part) { const m = gasMix(n); for (const k in part) { m[k] -= part[k]; if (!(m[k] > 0)) delete m[k]; } spread(n, m); }
function pour(n, part) { const m = gasMix(n); for (const k in part) m[k] = (m[k] || 0) + part[k]; spread(n, m); }
const real = m => Object.fromEntries(Object.entries(m || {}).filter(([k, v]) => isGas(k) && Number.isFinite(v) && v > 0));

// Puts gas a machine really made into the network of its port. Returns what went in, which is less when the tanks are full: the machine must keep or not make the rest
export function addGas(port, mix) { const n = gasNet(port), m = real(mix), room = n ? roomIn(n) : 0; if (!(room > 0) || !(sum(m) > 0)) return {}; const part = portion(m, room); pour(n, part); return part; }
// takes up to n units of whatever is there, every gas by its share. Returns what came out
export function takeGas(port, n) { const w = gasNet(port); n = Math.min(n, w ? free(w) : 0); if (!(n > 0)) return {}; const part = portion(gasMix(w), n); draw(w, part); return part; }
// takes up to n units of one gas and leaves the others: for filters, burners and cold storage. Returns how much. life: for the air of the base, which may use what is kept for it
export function takeOnly(port, k, n, life) { const w = gasNet(port), m = w ? gasMix(w)[k] || 0 : 0, out = Math.min(m, n, w && k === 'o2' && !life ? free(w) : m); if (!(out > 0)) return 0; draw(w, { [k]: out }); return out; }
// from one network to another, never more than fits. only: one gas instead of the mixture. Returns what moved
export function moveGas(from, to, n, only) {
  const a = gasNet(from), b = gasNet(to);
  if (!a || !b || a === b || !(n > 0)) return {};
  const m = gasMix(a), src = only ? { [only]: m[only] || 0 } : m, most = Math.min(n, sum(src), free(a), roomIn(b));
  if (!(most > 0)) return {};
  const part = portion(src, most);
  draw(a, part); pour(b, part);
  return part;
}

// ---------- pumps ----------
const powered = () => !gm.lampsOff && gm.pace > 0;
// What the pumps that are on can move in a step of dt at full speed. A pump that feeds another one is looked at twice, so the second does not wait a step for its gas
export function pumping(dt) {
  const { pumps, of } = nets(), l = [];
  if (!pumps.length) return l;
  for (const { o, a, b } of pumps) if (o.on && gm.LINK.has('g' + o.id) && of.get(a) !== of.get(b)) l.push({ o, a, b, A: of.get(a), B: of.get(b), n: 0 });
  const have = new Map(), room = new Map(), row = l.some(p => l.some(q => p.B === q.A));
  for (const { A, B } of l) for (const n of [A, B]) if (!have.has(n)) { have.set(n, free(n)); room.set(n, roomIn(n)); }
  for (let turn = 0; turn < (row ? 2 : 1); turn++) for (const p of l) {
    const n = Math.min(GAS.rate * dt - p.n, have.get(p.A), room.get(p.B));
    if (n < TINY) continue;
    p.n += n;
    have.set(p.A, have.get(p.A) - n); room.set(p.A, room.get(p.A) + n);
    have.set(p.B, have.get(p.B) + n); room.set(p.B, room.get(p.B) - n);
  }
  return Object.assign(l.filter(p => p.n > 0), { row });
}
// power goes by the gas, so a long step uses as much for the same gas as many short ones. In kWh a second, like the other machines
export const pumpUse = (l, dt) => sum(l.map(p => p.n)) / (GAS.rate * dt) * GAS.kw / 60;
// wt: the working time in this step, less than dt when power is low. Pumps in a row mix gas on the way, so they take small steps: that way time away gives the same mixture as playing
export function pump(l, dt, wt) {
  const turns = l.row ? Math.max(1, Math.ceil(wt / .1)) : 1;
  for (let i = 0; i < turns; i++) for (const p of l) moveGas(p.a, p.b, p.n * wt / dt / turns);
}
// for the forecast: the seconds each pump still works
export function pumpLoad() { const l = pumping(1), ring = l.row; return l.map(p => ring ? Infinity : Math.min(free(p.A), roomIn(p.B)) / GAS.rate); }

const piped = p => gm.S.gasPipes.some(l => l.includes(p));
export function pumpState(o) {
  const a = portId(o, 'in'), b = portId(o, 'out'), A = gasNet(a), B = gasNet(b);
  return !piped(a) ? 'Needs a gas pipe on the inlet' : !piped(b) ? 'Needs a gas pipe on the outlet' : A === B ? 'Inlet and outlet are one network' : !o.on ? 'Switched off' : !powered() ? 'No power'
    : !A.cap ? 'No tank on the inlet side' : !B.cap ? 'No tank on the outlet side' : held(A) < TINY ? 'Nothing left to pump' : free(A) < TINY ? 'The rest is kept for the air in your base' : roomIn(B) < TINY ? 'The outlet side is full' : 'Pumping';
}
export const pumpWorks = o => pumpState(o) === 'Pumping';
// what other machines put in (+) or take out (-) at a port right now, in units a second. They tell it here themselves in every step
const flows = new Map();
export const noteFlow = (port, n) => { if (n) flows.set(port, n); else flows.delete(port); };
export const portFlow = port => flows.get(port) || 0;
// what goes in and out of the network of a port right now, in units a second
export function gasFlow(port) {
  const n = gasNet(port), f = { in: 0, out: 0 };
  if (n && powered()) for (const p of pumping(1)) { if (p.B === n) f.in += p.n * gm.pace; if (p.A === n) f.out += p.n * gm.pace; }
  for (const [p, v] of n ? flows : []) if (gasNet(p) === n) { if (v > 0) f.in += v; else f.out -= v; }
  return f;
}
export function flowText(port) { const f = gasFlow(port), d = f.in - f.out; return !f.in && !f.out ? 'No flow' : f.in && f.out && Math.abs(d) < .05 ? 'Gas flows through' : `Gas flows ${d > 0 ? 'in' : 'out'}, ${unitText(Math.abs(d))} a second`; }

// ---------- connecting ----------
export const hasGasPipe = (a, b) => gm.S.gasPipes.some(l => l.includes(a) && l.includes(b));
export const pipesOn = o => gm.S.gasPipes.filter(l => l.some(p => portObj(p) === o));
export const otherPort = (l, port) => l[0] === port ? l[1] : l[0];
export const gasWhy = (a, b) => !portOf(a) || !portOf(b) ? 'That is gone' : portObj(a) === portObj(b) ? 'Choose another machine' : hasGasPipe(a, b) ? 'Already connected' : pipeLen(a, b) > CABLE ? 'Too far. Place it closer, or a valve in between' : '';
// ---------- what a change would mix ----------
// Where all gas ends up once the pumps that are on have done their work, with these pipes added and this valve or pump (turn) on or off. Power and full tanks do not
// count, they can change by themselves. Nor does a pipe that is too long while its machine is moved: it may fit again. For every network with tanks:
// own: the gases in it now and those a machine such as an electrolyser puts in, also while it is off or has no tank yet, to: itself and every network its gas can reach, end: the gases that will be in it. Pumps may go round in a loop
function outcome(pipes, turn, on) {
  const isOn = o => o === turn ? on : !!o.on, { of, pumps } = build([...gm.S.gasPipes, ...pipes], new Set(), isOn);
  const all = new Set([...of.values()].filter(n => n.cap || n.gives.size)), next = new Map(), own = new Map(), to = new Map(), end = new Map();
  for (const n of all) { const m = gasMix(n); own.set(n, [...new Set([...Object.keys(m).filter(k => m[k] > .01), ...n.gives])].sort()); next.set(n, []); end.set(n, new Set()); }
  for (const { o, a, b } of pumps) if (isOn(o) && all.has(of.get(a)) && all.has(of.get(b))) next.get(of.get(a)).push(of.get(b));
  for (const n of all) {
    const l = new Set([n]);
    for (const q of l) for (const r of next.get(q)) l.add(r); // a Set also visits what is added on the way, and each only once
    to.set(n, l);
    for (const q of l) for (const k of own.get(n)) end.get(q).add(k);
  }
  for (const n of all) end.set(n, [...end.get(n)].sort());
  return { of, all, own, to, end };
}
// What mixes in the outcome now that did not mix in was: null, or { text, ok }. ok: the gases that end up together, for every tank by id and every outlet of a machine by its port. It is what the player agrees to
function mixing(was, now) {
  const at = n => now.of.get(n.ports[0]), parts = new Map([...now.all].map(n => [n, []])), ok = new Map(), text = new Map();
  for (const d of was.all) parts.get(at(d)).push(d);
  for (const c of was.all) if (was.own.get(c).length) for (const D of now.to.get(at(c))) {
    const mine = was.own.get(c), end = now.end.get(D), key = end.join();
    if (key === mine.join()) continue;
    for (const d of parts.get(D)) {
      const old = was.end.get(d).join(), went = was.to.get(c);
      if (went.has(d) && old === key) continue;
      // this mixture was made already, or was going to be, and only spreads to an empty tank or to more of the same
      if ((!old || old === key) && [...went].some(n => was.end.get(n).join() === key && now.to.get(at(n)).has(D))) continue;
      for (const { o } of d.tanks) ok.set(o.id, end);
      for (const p of d.ports) if (portOf(p).gives) ok.set(p, end);
      if (!text.has(key)) text.set(key, `${kindsText(mine)} with ${kindsText(end.filter(k => !mine.includes(k)))}`);
    }
  }
  return ok.size ? { ok, text: [...text.values()].join(', and ') } : null;
}
// what a pipe between two ports mixes, here or behind the pumps that are on. waiting: pipes that come first
export const joinMix = (a, b, waiting = []) => mixing(outcome(waiting), outcome([...waiting, [a, b]]));
// what a valve or pump mixes by being on
export const turnMix = o => mixing(outcome([], o, false), outcome([], o, true));
// Is everything that mixes now part of what the player agreed to (ok)? Ask again right before the change: gas may have moved since
export const agreed = (ok, mix) => !mix || !!ok && [...mix.ok].every(([id, l]) => l.every(k => ok.get(id)?.includes(k)));
const kindsText = l => l.map(k => gasInfo(k).n.toLowerCase()).join(' and ');
export function joinPorts(a, b) { gm.S.gasPipes.push([a, b]); settleGas(); }
// takes these pipes away. Gas stays in the tanks as it stood. Returns how many pipes that were
export function cutPipes(l) { const n = gm.S.gasPipes.length; gm.S.gasPipes = gm.S.gasPipes.filter(p => !l.includes(p)); settleGas(); return n - gm.S.gasPipes.length; }
export function setGas(o, on) { if (on) o.on = 1; else delete o.on; settleGas(); }

// ---------- in words ----------
export const unitText = n => { const t = n > 0 && n < .1 ? '<0.1' : n < 100 ? +n.toFixed(1) : Math.round(n); return `${t} unit${t === 1 ? '' : 's'}`; };
export const fillText = p => `${pctText(p)} full`;
// [{ k, n, f, c, amount, part }], the most first
export const mixRows = m => { const all = sum(m); return Object.keys(m).filter(k => m[k] > 0).map(k => ({ k, ...gasInfo(k), amount: m[k], part: m[k] / all })).sort((a, b) => b.amount - a.amount); };
export const pctText = p => p > .995 && p < 1 - TINY ? '>99%' : p > 0 && p < .005 ? '<1%' : Math.round(p * 100) + '%';
export const mixText = m => mixRows(m).map((r, i, l) => l.length > 1 ? `${pctText(r.part)} ${r.n.toLowerCase()}` : r.n).join(', ') || 'Empty';
export const gasTip = o => isGasTank(o) ? `${fillText(gasFill(portsOf(o)[0]))}${sum(o.gas || {}) > 0 ? `, ${mixText(o.gas).toLowerCase()}` : ''}` : isValve(o) ? o.on ? 'open' : 'closed' : isPump(o) ? pumpState(o).toLowerCase() : isSplitter(o) ? splitState(o).toLowerCase() : isVent(o) ? ventState(o).toLowerCase() : '';

// ---------- a tank that is picked up ----------
// Its own gas waits apart for the next tank of the same size that is placed, so nothing is lost and nothing is mixed. Returns how much that was
export function keepGas(o) { const n = sum(o.gas || {}); if (n > 0) { (gm.S.gasKept ??= []).push({ k: o.k, gas: o.gas }); delete o.gas; } return n; }
export function takeKeptGas(o) { const l = gm.S.gasKept || [], i = l.findIndex(q => q.k === o.k); if (i >= 0) o.gas = l.splice(i, 1)[0].gas; }
export const keptGas = k => { const q = (gm.S.gasKept || []).find(q => q.k === k); return q ? `${unitText(sum(q.gas))} (${mixText(q.gas).toLowerCase()})` : ''; };

// ---------- a save from outside can hold anything ----------
const cleanMix = (m, most) => {
  const l = m && typeof m === 'object' && !Array.isArray(m) ? real(m) : {}, all = sum(l);
  return !(all > 0) || !Number.isFinite(all) ? null : all > most * (1 + 1e-9) ? portion(l, most) : l;
};
export function cleanGas(s, things) {
  const ports = new Set();
  for (const o of things) if (isGasDev(o)) {
    [o.w, o.h] = SIZE[o.k];
    const m = isGasTank(o) && cleanMix(o.gas, GASDEV[o.k].cap);
    if (m) o.gas = m; else delete o.gas;
    if (o.on && canFlip(o)) o.on = 1; else delete o.on;
    for (const p of portsOf(o)) ports.add(p);
  }
  const seen = new Set();
  s.gasPipes = (Array.isArray(s.gasPipes) ? s.gasPipes : []).filter(l => {
    if (!Array.isArray(l) || l.length !== 2 || !l.every(p => ports.has(p)) || l[0].split(':')[0] === l[1].split(':')[0]) return false;
    const key = [...l].sort().join();
    return !seen.has(key) && !!seen.add(key);
  });
  s.gasKept = (Array.isArray(s.gasKept) ? s.gasKept : []).map(q => q && Object.hasOwn(GASDEV, q.k) && GASDEV[q.k].cap ? { k: q.k, gas: cleanMix(q.gas, GASDEV[q.k].cap) } : null).filter(q => q?.gas);
}
