// js/gas.js - Little Moon Farm: gas engineering. Tanks hold a mixture of gases, pipes and valves join their ports into networks, pumps move gas from one network to another.
// This has nothing to do with the air in the base (gm.S.air), the oxygen generator or the water pipes (gm.S.pipes).
// Where gas is: only in a vessel, as o.gas on the object ({ h2: 12.5, o2: 3 }, in units), or in gm.S.gasKept while its tank is picked up. Pipes, valves and pumps hold none,
// so taking them away never loses any. Every change goes through draw(), pour() and spread() below, and they keep the amount of each gas.
// A tank can be reserved for one gas (o.only). It closes its port while its pipe holds anything else, see fit().
// Who makes or uses gas has its own file: electro.js has the electrolyser and the oxygen vent, gas-mix.js the gas mixer, gas-furnace.js the gas furnace, fuel-cell.js the fuel cell, co2.js the scrubber and the greenhouse injectors. A gas filter is a pump for one gas and lives here.
// Liquid hydrogen and liquid oxygen are gases of their own here (liquid: 1), and only fit on cold ports: see coldWhy(). Who makes and keeps them is in cryo.js, and the landing pad takes them in pad-reserve.js.
// Later machines need two things: a row in GASDEV, and addGas / takeGas / takeOnly / moveGas on their ports. A new gas is one row in GASES. See "Gas" in HANDOFF.md
import { gm } from './state.js';
import { SIZE } from './data.js';
import { CABLE, PADTANK, obj, padTank } from './world.js';
import { splitState, ventState } from './electro.js';
import { mixState } from './gas-mix.js';
import { burnState, isBurner } from './gas-furnace.js';
import { cellState } from './fuel-cell.js';
import { liqState } from './cryo.js';
import { reserveState } from './pad-reserve.js';
import { injectState, scrubState } from './co2.js';

export const GASES = {
  h2: { n: 'Hydrogen', f: 'H2', c: '#9fd8ff' },
  o2: { n: 'Oxygen', f: 'O2', c: '#f4f7ff' },
  fuel: { n: 'Fuel mixture', f: 'H2 + O2', l: 'F', c: '#ffa94d' }, // made by a gas mixer: a gas of its own, so a filter takes it whole and never splits it
  co2: { n: 'Carbon dioxide', f: 'CO2', c: '#9aa0ae' },
  lh2: { n: 'Liquid hydrogen', f: 'LH2', l: 'H', c: '#6fb7ff', liquid: 1 }, // made by a liquefier, 1 unit from 1 unit of gas
  lo2: { n: 'Liquid oxygen', f: 'LO2', l: 'O', c: '#c3d4ff', liquid: 1 },
};
export const gasLetter = k => gasInfo(k).l || gasInfo(k).f[0];
export const gasWord = k => gasInfo(k).n.toLowerCase();
export const isLiquid = k => !!k && !!gasInfo(k).liquid;
// a gas this version does not know, from a newer save, is kept and moved like any other, and shown by its key
const isGas = k => /^[a-z][a-z0-9]{0,11}$/.test(k);
export const gasInfo = k => Object.hasOwn(GASES, k) ? GASES[k] : { n: k.toUpperCase(), f: k.toUpperCase(), c: '#c5bfd2' };

// Gas is counted in units, and a tank is a part full: there is no pressure or temperature. rate: units a second of one pump at full power, kw: only while it moves gas
export const GAS = { rate: 2, kw: 1.5 };
// the same for a gas filter, which moves one gas and leaves the rest
export const FILTER = { rate: 1, kw: 3 };
// A machine that wants one gas does not mind a little of another: this share, or this many units when that is more. So a leftover never stops it for good. It leaves the other gas where it is
export const SLACK = { part: .05, units: 1 };

// What has gas ports. ports: id, name for the player, and the place on the object where the pipe goes in. cap: how many units it holds, on the port called in `store` or else the first; without cap it holds nothing. out: it stands outside the base.
// On a port, gives: the only gas a machine puts in there, takes: the only gas it takes out. cold: a port for liquids, any: a port for both (see coldWhy), every other port is for gas. cool: the kW that keep a cryogenic tank cold, life: an oxygen vent, which keeps back a part of its tanks for the air of the base.
// joins(o): the groups of its ports that are one space right now. More ports, more vessels and other machines fit in here without changes below
export const GASDEV = {
  gtank: { cap: 100, ports: [{ id: 'io', n: 'Tank port', x: 7, y: 13 }] },
  gtankl: { cap: 500, out: 1, ports: [{ id: 'io', n: 'Tank port', x: 13, y: 13 }] },
  gtanks: { cap: 2000, out: 1, ports: [{ id: 'io', n: 'Tank port', x: 17, y: 17 }] },
  gvalve: { ports: [{ id: 'a', n: 'Left side', x: 1, y: 5, any: 1 }, { id: 'b', n: 'Right side', x: 10, y: 5, any: 1 }], joins: o => o.on ? [['a', 'b']] : [] },
  gpump: { ports: [{ id: 'in', n: 'Inlet', x: 1, y: 8, any: 1 }, { id: 'out', n: 'Outlet', x: 14, y: 8, any: 1 }] },
  electrolyser: { ports: [{ id: 'h2', n: 'Hydrogen outlet', x: 5, y: 13, gives: 'h2' }, { id: 'o2', n: 'Oxygen outlet', x: 17, y: 13, gives: 'o2' }] },
  gfilter: { ports: [{ id: 'in', n: 'Inlet', x: 1, y: 8 }, { id: 'out', n: 'Outlet', x: 14, y: 8 }] },
  gmixer: { ports: [{ id: 'h2', n: 'Hydrogen inlet', x: 1, y: 3 }, { id: 'o2', n: 'Oxygen inlet', x: 1, y: 13 }, { id: 'fuel', n: 'Fuel outlet', x: 22, y: 8, gives: 'fuel' }] },
  xgasfurnace: { ports: [{ id: 'fuel', n: 'Fuel inlet', x: 2, y: 11, takes: 'fuel' }] },
  fuelcell: { ports: [{ id: 'h2', n: 'Hydrogen inlet', x: 2, y: 12, takes: 'h2' }, { id: 'o2', n: 'Oxygen inlet', x: 21, y: 12, takes: 'o2' }] },
  liquefier: { ports: [{ id: 'in', n: 'Gas inlet', x: 2, y: 12 }, { id: 'out', n: 'Cold outlet', x: 21, y: 12, cold: 1 }] },
  cryotank: { cap: 1000, out: 1, cool: 2, ports: [{ id: 'io', n: 'Cold port', x: 13, y: 15, cold: 1 }] },
  cryotankl: { cap: 5000, out: 1, cool: 6, ports: [{ id: 'io', n: 'Cold port', x: 20, y: 21, cold: 1 }] },
  padfuel: { out: 1, ports: [{ id: 'lh2', n: 'Liquid hydrogen inlet', x: 4, y: 31, cold: 1, takes: 'lh2' }, { id: 'lo2', n: 'Liquid oxygen inlet', x: 4, y: 42, cold: 1, takes: 'lo2' }] }, // the landing pad, see PADTANK in world.js
  scrubber: { ports: [{ id: 'out', n: 'CO2 outlet', x: 14, y: 8, gives: 'co2' }] },
  injector: { ports: [{ id: 'in', n: 'CO2 inlet', x: 10, y: 7, takes: 'co2' }] },
  injectora: { ports: [{ id: 'in', n: 'CO2 inlet', x: 10, y: 7, takes: 'co2' }] },
  gasbay: { out: 1, ports: [{ id: 'in', n: 'Hydrogen inlet', x: 3, y: 24, takes: 'h2' }] }, // the Gas hangar, see buggy.js
  gvent: { life: 1, ports: [{ id: 'in', n: 'Oxygen inlet', x: 5, y: 7, takes: 'o2' }] },
};
export const isGasDev = o => !!o && Object.hasOwn(GASDEV, o.k);
export const isGasTank = o => isGasDev(o) && GASDEV[o.k].cap > 0;
export const gasInside = o => isGasDev(o) && !GASDEV[o.k].out; // stands in the base
export const isValve = o => o?.k === 'gvalve', isPump = o => o?.k === 'gpump', isSplitter = o => o?.k === 'electrolyser', isVent = o => o?.k === 'gvent', isFilter = o => o?.k === 'gfilter', isMixer = o => o?.k === 'gmixer', isCell = o => o?.k === 'fuelcell', isLiquefier = o => o?.k === 'liquefier', isPadFuel = o => o?.k === 'padfuel', isScrubber = o => o?.k === 'scrubber', isInjector = o => o?.k === 'injector' || o?.k === 'injectora';
export const isCryo = o => isGasDev(o) && GASDEV[o.k].cool > 0;
export const isMover = o => isPump(o) || isFilter(o);
export const takeOf = o => o.take || 'h2'; // the gas a filter takes out
export const canFlip = o => isValve(o) || isMover(o) || isSplitter(o) || isMixer(o) || isCell(o) || isLiquefier(o) || isScrubber(o) || isInjector(o); // has a switch
// everything with gas ports. The landing pad is one too, once there is liquid fuel to give it
export const gasDevs = () => { const l = gm.S.objs.filter(isGasDev); if (padTank()) l.push(PADTANK); return l; };
export const currentGas = () => gm.S.objs.find(o => o.id === gm.xmId && isGasDev(o));

// a port is written as 'g7:out', also in a save
export const portId = (o, p) => `g${o.id}:${p}`;
export const portObj = id => typeof id === 'string' ? obj(id.split(':')[0]) : null;
export const portOf = id => { const o = portObj(id); return isGasDev(o) && GASDEV[o.k].ports.find(p => p.id === id.split(':')[1]) || null; };
export const portsOf = o => GASDEV[o.k].ports.map(p => portId(o, p.id));
export const portAt = id => { const o = portObj(id), p = portOf(id); return [o.x + p.x, o.y + p.y]; };
export const portName = id => `${portOf(id).n.toLowerCase()} of ${gasName(portObj(id))}`;
export const gasName = o => ({ gtank: 'gas tank', gtankl: 'large gas tank', gtanks: 'steel gas tank', gvalve: 'gas valve', gpump: 'gas pump', gfilter: 'gas filter', gmixer: 'gas mixer', xgasfurnace: 'gas furnace', electrolyser: 'electrolyser', fuelcell: 'fuel cell', gvent: 'oxygen vent', liquefier: 'liquefier', cryotank: 'cryogenic tank', cryotankl: 'large cryogenic tank', padfuel: 'landing pad', scrubber: 'CO2 scrubber', injector: 'greenhouse injector', injectora: 'advanced injector', gasbay: 'gas hangar' })[o.k] + (isPadFuel(o) ? '' : ' #' + o.id);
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
// { of: the network of every port, pumps: pumps and filters (only: the one gas it takes), loose: pipes that are too long, own: { o, p }, the machine and the place of every port }. A network: { ports, every: [{ o, cap }], tanks: those of every that are open, cap: of the open ones, res: there is a reserved tank, gives: the gases that machines put in, vents: the oxygen vents on it }. Kept until things, pipes or valves change; relink() makes a new gm.LINK after building, moving and loading
let known = null;
function nets() {
  const { objs, gasPipes } = gm.S, k = known, pad = !!padTank();
  if (k && k.pad === pad && k.link === gm.LINK && k.objs === objs && k.pipes === gasPipes && k.nObjs === objs.length && k.nPipes === gasPipes.length) return k;
  return known = { pad, link: gm.LINK, objs, pipes: gasPipes, nObjs: objs.length, nPipes: gasPipes.length, ...build(gasPipes, new Set(longPipes())) };
}
// the networks these pipes make. isOn says which valves are open, so a change can be looked at before it is made
function build(gasPipes, loose, isOn = o => o.on) {
  const next = new Map(), own = new Map(), tanks = new Map(), of = new Map(), pumps = [], join = (a, b) => { if (next.has(a) && next.has(b)) { next.get(a).push(b); next.get(b).push(a); } };
  for (const o of gasDevs()) {
    const d = GASDEV[o.k], id = p => portId(o, p);
    for (const p of d.ports) { next.set(id(p.id), []); own.set(id(p.id), { o, p }); }
    for (const l of d.joins?.({ ...o, on: isOn(o) }) || []) for (const p of l.slice(1)) join(id(l[0]), id(p));
    if (d.cap) tanks.set(id(d.store || d.ports[0].id), { o, cap: d.cap });
    if (isMover(o)) pumps.push({ o, a: id('in'), b: id('out'), only: isFilter(o) ? takeOf(o) : '', ...(isFilter(o) ? FILTER : GAS) });
  }
  for (const l of gasPipes) if (!loose.has(l)) join(...l);
  for (const p of next.keys()) if (!of.has(p)) {
    const n = { ports: [p], every: [], tanks: [], cap: 0, res: false, gives: new Set(), vents: [] };
    of.set(p, n);
    for (const q of n.ports) {
      const { o, p: port } = own.get(q);
      if (port.gives) n.gives.add(port.gives);
      if (GASDEV[o.k].life) n.vents.push(o);
      if (tanks.has(q)) { n.every.push(tanks.get(q)); n.cap += tanks.get(q).cap; if (o.only) n.res = true; }
      for (const r of next.get(q)) if (!of.has(r)) { of.set(r, n); n.ports.push(r); }
    }
    n.tanks = n.every; fit(n);
  }
  return { of, pumps, loose, own };
}
// ---------- a tank that is reserved for one gas ----------
// what really is in a mixture, without the dust that rounding leaves
const kinds = m => { const all = sum(m); return Object.keys(m).filter(k => m[k] > TINY && m[k] > all * 1e-6); };
const suits = (o, l) => !o.only || l.every(k => k === o.only);
// Which tanks of a network are open. A reserved tank closes its port while the other tanks hold anything else, or while a tank that is reserved for another gas is on the same pipe. It keeps its own gas then
function fit(n) {
  if (!n.res) return;
  const there = kinds(gasMix({ tanks: n.every.filter(t => !t.o.only) })), one = new Set(n.every.flatMap(t => t.o.only || [])).size === 1;
  n.tanks = n.every.filter(({ o }) => !o.only || one && suits(o, there));
  n.cap = n.tanks.reduce((a, t) => a + t.cap, 0);
}
// after its gas changed. A tank that opens again shares with the others at once
function refit(n) { if (!n.res) return; const was = n.tanks.length; fit(n); if (n.tanks.length > was) level(n); }
// the network behind a port, or null
export const gasPorts = () => nets().of; // the network of every port; another map after every change
export const gasNet = port => nets().of.get(port) || null;
export function gasMix(n) { const m = {}; for (const { o } of n?.tanks || []) for (const k in o.gas) m[k] = (m[k] || 0) + o.gas[k]; return m; }
const held = n => { let a = 0; for (const { o } of n.tanks) for (const k in o.gas) a += o.gas[k]; return a; };
// l: the gases that would come in. A tank that is reserved for another one has no room for them
const roomIn = (n, l) => {
  if (!n.res || !l) return Math.max(0, n.cap - held(n));
  const tanks = n.tanks.filter(t => suits(t.o, l));
  return Math.max(0, tanks.reduce((a, t) => a + t.cap, 0) - held({ tanks }));
};
// why the tanks of a network never take these gases, or ''
export const refuses = (n, l) => { const o = n.res && n.every.every(t => t.o.only) && n.every[0].o; return !o ? '' : !n.cap ? 'Tanks for different gases share this pipe' : suits(o, l) ? '' : `The tank is reserved for ${gasWord(o.only)}`; };
// Life support comes first. An oxygen vent keeps this part of the tanks it is piped to, in percent. Pumps and machines never take that last oxygen, only the vent does
export const AIRKEEP = { def: 25, all: [25, 50, 75] };
export const airKeep = o => o.keep ?? AIRKEEP.def;
// what counts as oxygen to breathe: almost pure, so that a trace of something else stops nobody
export const breathable = n => { const m = gasMix(n); return m.o2 > TINY && !stray(m, ['o2']); };
// the gas that is in the way of a machine that wants only these, or ''
export const stray = (m, want, part = SLACK.part) => { const l = Object.keys(m).filter(k => !want.includes(k)).sort((a, b) => m[b] - m[a]); return l.reduce((a, k) => a + m[k], 0) > Math.max(sum(m) * part + TINY, SLACK.units) ? l[0] : ''; };
export const kept = n => n?.vents.length && breathable(n) ? n.cap * Math.max(...n.vents.map(airKeep)) / 100 : 0;
const free = n => n.vents.length ? Math.max(0, held(n) - kept(n)) : held(n);
export const gasIn = port => { const n = gasNet(port); return n ? held(n) : 0; };
// l: which gases should go in
export const gasRoom = (port, l) => { const n = gasNet(port); return n ? roomIn(n, l) : 0; };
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
function draw(n, part) { const m = gasMix(n); for (const k in part) { m[k] -= part[k]; if (!(m[k] > 0)) delete m[k]; } spread(n, m); refit(n); }
function pour(n, part) {
  if (n.res) { const l = kinds(part), tanks = n.tanks.filter(t => suits(t.o, l)); if (tanks.length < n.tanks.length) { n.tanks = tanks; n.cap = tanks.reduce((a, t) => a + t.cap, 0); } }
  const m = gasMix(n); for (const k in part) m[k] = (m[k] || 0) + part[k];
  spread(n, m); refit(n);
}
const real = m => Object.fromEntries(Object.entries(m || {}).filter(([k, v]) => isGas(k) && Number.isFinite(v) && v > 0));

// Puts gas a machine really made into the network of its port. Returns what went in, which is less when the tanks are full: the machine must keep or not make the rest
export function addGas(port, mix) { const n = gasNet(port), m = real(mix), room = n ? roomIn(n, kinds(m)) : 0; if (!(room > 0) || !(sum(m) > 0)) return {}; const part = portion(m, room); pour(n, part); return part; }
// takes up to n units of whatever is there, every gas by its share. Returns what came out
export function takeGas(port, n) { const w = gasNet(port); n = Math.min(n, w ? free(w) : 0); if (!(n > 0)) return {}; const part = portion(gasMix(w), n); draw(w, part); return part; }
// takes up to n units of one gas and leaves the others: for filters, burners and cold storage. Returns how much. life: for the air of the base, which may use what is kept for it
export function takeOnly(port, k, n, life) { const w = gasNet(port), m = w ? gasMix(w)[k] || 0 : 0; let out = Math.min(m, n, w && k === 'o2' && !life ? free(w) : m); if (!(out > 0)) return 0; if (m - out < TINY) out = m; draw(w, { [k]: out }); return out; }
// from one network to another, never more than fits. only: one gas instead of the mixture. Returns what moved
export function moveGas(from, to, n, only) {
  const a = gasNet(from), b = gasNet(to);
  if (!a || !b || a === b || !(n > 0)) return {};
  const m = gasMix(a), src = only ? { [only]: m[only] || 0 } : m, most = Math.min(n, sum(src), free(a), roomIn(b, kinds(src)));
  if (!(most > 0)) return {};
  const part = portion(src, most);
  draw(a, part); pour(b, part);
  return part;
}

// ---------- pumps ----------
const powered = () => !gm.lampsOff && gm.pace > 0;
// What the pumps and filters that are on can move in a step of dt at full speed. One that feeds another is looked at twice, so the second does not wait a step for its gas
export function pumping(dt) {
  const { pumps, of } = nets(), l = [];
  if (!pumps.length) return l;
  for (const p of pumps) if (p.o.on && gm.LINK.has('g' + p.o.id) && of.get(p.a) !== of.get(p.b)) l.push({ ...p, A: of.get(p.a), B: of.get(p.b), n: 0 });
  const plan = new Map(), row = l.some(p => l.some(q => p.B === q.A));
  for (const { A, B } of l) for (const n of [A, B]) if (!plan.has(n)) plan.set(n, { mix: gasMix(n), have: free(n), room: roomIn(n) });
  for (let turn = 0; turn < (row ? 2 : 1); turn++) for (const p of l) {
    const A = plan.get(p.A), B = plan.get(p.B), src = p.only ? { [p.only]: A.mix[p.only] || 0 } : A.mix;
    const n = Math.min(p.rate * dt - p.n, A.have, p.only ? src[p.only] : Infinity, p.B.res ? Math.min(B.room, roomIn(p.B, kinds(src))) : B.room);
    if (n < TINY) continue;
    p.n += n;
    for (const [k, v] of Object.entries(portion(src, n))) { A.mix[k] -= v; B.mix[k] = (B.mix[k] || 0) + v; }
    A.have -= n; A.room += n; B.have += n; B.room -= n;
  }
  return Object.assign(l.filter(p => p.n > 0), { row });
}
// power goes by the gas, so a long step uses as much for the same gas as many short ones. In kWh a second, like the other machines
export const pumpUse = (l, dt) => l.reduce((a, p) => a + p.n / p.rate * p.kw, 0) / dt / 60;
// wt: the working time in this step, less than dt when power is low. Pumps in a row mix gas on the way, so they take small steps: that way time away gives the same mixture as playing
export function pump(l, dt, wt) {
  const turns = l.row ? Math.max(1, Math.ceil(wt / .1)) : 1;
  for (let i = 0; i < turns; i++) for (const p of l) moveGas(p.a, p.b, p.n * wt / dt / turns, p.only);
}
// for the forecast: s, the seconds each pump or filter still works, and kw
export function pumpLoad() { const l = pumping(1), ring = l.row; return l.map(p => ({ s: ring ? Infinity : Math.min(free(p.A), p.only ? gasMix(p.A)[p.only] : Infinity, roomIn(p.B, p.only ? [p.only] : kinds(gasMix(p.A)))) / p.rate, kw: p.kw })); }

export const piped = p => gm.S.gasPipes.some(l => l.includes(p));
// what is wrong with the tanks on one side, or ''
export const tankWhy = (n, side) => !n.every.length ? `No tank on the ${side} side` : !n.cap ? 'Tanks for different gases share this pipe' : '';
export function pumpState(o) {
  const a = portId(o, 'in'), b = portId(o, 'out'), A = gasNet(a), B = gasNet(b), k = isFilter(o) ? takeOf(o) : '', l = k ? [k] : kinds(gasMix(A));
  return !piped(a) ? 'Needs a gas pipe on the inlet' : !piped(b) ? 'Needs a gas pipe on the outlet' : A === B ? 'Inlet and outlet are one network' : !o.on ? 'Switched off' : !powered() ? 'No power'
    : tankWhy(A, 'inlet') || tankWhy(B, 'outlet') || (k && !(gasMix(A)[k] > TINY) ? `No ${gasWord(k)} left at the inlet` : held(A) < TINY ? 'Nothing left to pump' : free(A) < TINY ? 'The rest is kept for the air in your base'
    : refuses(B, l) || (roomIn(B, l) < TINY ? 'The outlet side is full' : k ? 'Filtering' : 'Pumping'));
}
export const pumpWorks = o => pumpState(o) === (isFilter(o) ? 'Filtering' : 'Pumping');
// what other machines put in (+) or take out (-) at a port right now, in units a second. They tell it here themselves in every step
const flows = new Map();
export const noteFlow = (port, n) => { if (n) flows.set(port, n); else flows.delete(port); };
export const portFlow = port => flows.get(port) || 0;
// what goes in and out of the network of a port right now, in units a second
// moves: what the pumps do, when that is known already
export function gasFlow(port, moves = () => pumping(1)) {
  const n = gasNet(port), f = { in: 0, out: 0 };
  if (n && powered()) for (const p of moves()) { if (p.B === n) f.in += p.n * gm.pace; if (p.A === n) f.out += p.n * gm.pace; }
  for (const [p, v] of n ? flows : []) if (gasNet(p) === n) { if (v > 0) f.in += v; else f.out -= v; }
  return f;
}

// ---------- connecting ----------
export const hasGasPipe = (a, b) => gm.S.gasPipes.some(l => l.includes(a) && l.includes(b));
export const pipesOn = o => gm.S.gasPipes.filter(l => l.some(p => portObj(p) === o));
export const otherPort = (l, port) => l[0] === port ? l[1] : l[0];
// waiting: pipes that are laid first
export const gasWhy = (a, b, waiting = []) => !portOf(a) || !portOf(b) ? 'That is gone' : portObj(a) === portObj(b) ? 'Choose another machine' : hasGasPipe(a, b) ? 'Already connected' : pipeLen(a, b) > CABLE ? 'Too far. Place it closer, or a valve in between' : coldWhy([...waiting, [a, b]]) || reserveWhy([...waiting, [a, b]]);
// Liquids need cold pipes, and a gas that gets in there would freeze. So a cold port never shares pipes with a port for gas, also not through a valve or a pump, whether that is open or on or not.
// Those two take either, and are cold or warm by what they are joined to. Returns the pipes that would bring cold and warm together, the first ones laid go first
function coldClash(devs, pipes) {
  const up = new Map(), cold = new Map(), top = p => { while (up.get(p) !== p) p = up.get(p); return p; };
  const both = (a, b) => { const l = [cold.get(top(a)), cold.get(top(b))]; if (l[0] !== undefined && l[1] !== undefined && l[0] !== l[1]) return false; const t = top(b); up.set(top(a), t); cold.set(t, l[1] ?? l[0]); return true; };
  for (const o of devs) for (const p of GASDEV[o.k].ports) { const id = portId(o, p.id); up.set(id, id); cold.set(id, p.any ? undefined : !!p.cold); }
  for (const o of devs) { const l = GASDEV[o.k].ports.filter(p => p.any).map(p => portId(o, p.id)); for (const p of l.slice(1)) both(l[0], p); }
  return pipes.filter(([a, b]) => up.has(a) && up.has(b) && !both(a, b));
}
const coldWhy = pipes => !gm.S.objs.some(o => isCryo(o) || isLiquefier(o)) && !padTank() ? '' : coldClash(gasDevs(), [...gm.S.gasPipes, ...pipes]).length ? 'Liquid and gas need pipes of their own. A liquefier goes in between' : '';
// a tank for one liquid on the inlet of the landing pad for the other
const padWhy = n => { const p = n.ports.map(p => [p, portOf(p)]).find(([, p]) => p.cold && p.takes), t = p && n.every.find(t => t.o.only && t.o.only !== p[1].takes); return t ? `That ${gasName(t.o)} is for ${gasWord(t.o.only)}, and this inlet takes ${gasWord(p[1].takes)}` : p && n.ports.some(q => portOf(q).cold && portOf(q).takes && portOf(q).takes !== p[1].takes) ? 'The two inlets of the pad need pipes of their own' : ''; };
// The reserved tank in a network that has to stay closed there, and the gas that is in its way: [o, k], or null
function clash(n) {
  if (!n.res) return null;
  const l = [...kinds(gasMix({ tanks: n.every.filter(t => !t.o.only) })), ...n.every.flatMap(t => t.o.only || [])];
  for (const { o } of n.every) { const k = o.only && l.find(k => k !== o.only); if (k) return [o, k]; }
  return null;
}
// Would these pipes, or this valve when it opens, join a reserved tank to another gas? Then that is refused, and this says why. A tank that is closed already does not count
export function reserveWhy(pipes, turn) {
  if (!gm.S.objs.some(o => o.only && isGasTank(o))) return '';
  for (const n of new Set(build([...gm.S.gasPipes, ...pipes], new Set(), o => o === turn || o.on).of.values())) {
    const bad = padWhy(n);
    if (bad) return bad;
    const c = clash(n);
    if (c && n.every.some(({ o }) => o.only && !clash(gasNet(portsOf(o)[0])))) return `${gasName(c[0])[0].toUpperCase() + gasName(c[0]).slice(1)} is reserved for ${gasWord(c[0].only)}, not ${gasWord(c[1])}`;
  }
  return '';
}
// ---------- what a change would mix ----------
// Where all gas ends up once the pumps that are on have done their work, with these pipes added and this valve or pump (turn) on or off. Power and full tanks do not
// count, they can change by themselves. Nor does a pipe that is too long while its machine is moved: it may fit again. For every network with tanks:
// own: the gases in it now and those a machine such as an electrolyser puts in, also while it is off or has no tank yet, to: itself and every network its gas can reach, with the gases that get there
// (a filter passes one, and a reserved tank takes one), end: the gases that will be in it. Pumps may go round in a loop
function outcome(pipes, turn, on) {
  const isOn = o => o === turn ? on : !!o.on, { of, pumps } = build([...gm.S.gasPipes, ...pipes], new Set(), isOn);
  const all = new Set([...of.values()].filter(n => n.every.length || n.gives.size)), next = new Map(), own = new Map(), to = new Map(), end = new Map();
  const takes = (n, k) => !n.res || n.every.some(t => !t.o.only) || n.every.every(t => t.o.only === k);
  for (const n of all) { const m = gasMix({ tanks: n.every }); own.set(n, [...new Set([...Object.keys(m).filter(k => m[k] > .01), ...[...n.gives].filter(k => takes(n, k))])].sort()); next.set(n, []); end.set(n, new Set()); }
  for (const { o, a, b, only } of pumps) if (isOn(o) && all.has(of.get(a)) && all.has(of.get(b))) next.get(of.get(a)).push({ n: of.get(b), only });
  const every = new Set([...own.values()].flat());
  for (const n of all) {
    const went = new Map();
    for (const k of every) {
      const l = new Set([n]);
      for (const q of l) for (const e of next.get(q)) if ((!e.only || e.only === k) && takes(e.n, k)) l.add(e.n); // a Set also visits what is added on the way, and each only once
      for (const q of l) went.has(q) ? went.get(q).add(k) : went.set(q, new Set([k]));
    }
    to.set(n, went);
    for (const [q, l] of went) for (const k of own.get(n)) if (l.has(k)) end.get(q).add(k);
  }
  for (const n of all) end.set(n, [...end.get(n)].sort());
  return { of, all, own, to, end };
}
// What mixes in the outcome now that did not mix in was: null, or { text, ok }. ok: the gases that end up together, for every tank by id and every outlet of a machine by its port. It is what the player agrees to
function mixing(was, now) {
  const at = n => now.of.get(n.ports[0]), parts = new Map([...now.all].map(n => [n, []])), ok = new Map(), text = new Map(), pass = (l, by) => !!by && l.every(k => by.has(k));
  for (const d of was.all) parts.get(at(d)).push(d);
  for (const c of was.all) for (const [D, by] of now.to.get(at(c))) {
    const mine = was.own.get(c).filter(k => by.has(k)), end = now.end.get(D), key = end.join();
    if (!mine.length || key === mine.join()) continue;
    for (const d of parts.get(D)) {
      const old = was.end.get(d).join(), went = was.to.get(c);
      if (pass(mine, went.get(d)) && old === key) continue;
      // this mixture was made already, or was going to be, and only spreads to an empty tank or to more of the same
      if ((!old || old === key) && [...went].some(([n, l]) => pass(mine, l) && was.end.get(n).join() === key && pass(end, now.to.get(at(n)).get(D)))) continue;
      for (const { o } of d.every) ok.set(o.id, end);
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
// what another setting of a machine or tank mixes: set() makes the change. It stays made
export function setMix(set) { const was = outcome([]); set(); return mixing(was, outcome([])); }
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
export const gasTip = o => isGasTank(o) ? `${isShut(o) ? 'port closed, ' : ''}${fillText(tankFill(o))}${sum(o.gas || {}) > 0 ? `, ${mixText(o.gas).toLowerCase()}` : ''}` : isValve(o) ? o.on ? 'open' : 'closed' : isMover(o) ? pumpState(o).toLowerCase() : isMixer(o) ? mixState(o).toLowerCase() : isSplitter(o) ? splitState(o).toLowerCase() : isCell(o) ? cellState(o).toLowerCase() : isVent(o) ? ventState(o).toLowerCase() : isBurner(o) ? burnState(o).toLowerCase() : isLiquefier(o) ? liqState(o).toLowerCase() : isPadFuel(o) ? reserveState().toLowerCase() : isScrubber(o) ? low(scrubState(o)) : isInjector(o) ? low(injectState(o)) : '';
const low = t => t[0].toLowerCase() + t.slice(1);

// ---------- reserving and emptying a tank ----------
export const tankFill = o => sum(o.gas || {}) / GASDEV[o.k].cap;
// its port is closed, because something else is on its pipe
export const isShut = o => !!o.only && !gasNet(portsOf(o)[0]).tanks.some(t => t.o === o);
// the gas that keeps it closed
export const shutBy = o => { const c = clash(gasNet(portsOf(o)[0])); return c ? gasWord(c[0] === o ? c[1] : c[0].only) : ''; };
// Reserves a tank for gas k, or for any gas with ''. It never moves or mixes gas: when that would happen nothing changes and this says why
export function reserve(o, k) {
  const n = gasNet(portsOf(o)[0]), old = o.only, other = kinds(o.gas || {}).find(q => q !== k), rival = k && n.every.find(t => t.o !== o && t.o.only && t.o.only !== k);
  if ((old || '') === k) return '';
  if (isCryo(o) !== isLiquid(k)) return isCryo(o) ? 'This tank is for one liquid' : 'Liquids need a cryogenic tank';
  if (isCryo(o) && n.ports.some(p => portOf(p).takes)) return 'It is joined to the landing pad. Take that pipe off first';
  if (k && other) return `It holds ${gasWord(other)}. Take that out first`;
  if (rival) return `It is joined to a tank for ${gasWord(rival.o.only)}`;
  if (isShut(o) && sum(o.gas || {}) > TINY) return `There is ${shutBy(o)} in its pipe. Take that out first`;
  const mix = setMix(() => { if (k) o.only = k; else delete o.only; });
  if (mix) { if (old) o.only = old; else delete o.only; return `Then ${mix.text} would mix. Change the pipes or pumps first`; }
  settleGas();
  return '';
}
// what goes when this tank is emptied: everything in the tanks it shares with, or only its own while its port is closed
export const emptying = o => isShut(o) ? [o] : gasNet(portsOf(o)[0]).tanks.map(t => t.o);
// lets that gas out for good and returns it. The player asks for this in the window of the tank; nothing else ever does
export function emptyGas(o) { const l = emptying(o), gone = gasMix({ tanks: l.map(o => ({ o })) }); for (const q of l) delete q.gas; settleGas(); return gone; }

// n units that are lost, out of this one tank. The others on its pipes then share what is left, as always
export function loseGas(o, n) { const all = sum(o.gas || {}); if (!(n > 0) || !(all > 0)) return; if (n >= all - TINY) delete o.gas; else for (const k in o.gas) o.gas[k] *= 1 - n / all; level(gasNet(portsOf(o)[0])); refit(gasNet(portsOf(o)[0])); }

// ---------- a tank that is picked up ----------
// Its own gas waits apart for the next tank of the same size that is placed, so nothing is lost and nothing is mixed. Returns how much that was
export function keepGas(o) { const n = sum(o.gas || {}); if (n > 0) { (gm.S.gasKept ??= []).push({ k: o.k, gas: o.gas, ...(o.only && { only: o.only }), ...(o.heat > 0 && { heat: o.heat }) }); delete o.gas; } return n; }
export function takeKeptGas(o) {
  const l = gm.S.gasKept || [], i = l.findIndex(q => q.k === o.k), q = i < 0 ? null : l.splice(i, 1)[0];
  if (q) { o.gas = q.gas; if (q.only) o.only = q.only; if (q.heat) o.heat = q.heat; }
  // a cryogenic tank is always for one liquid: the one with the fewest tanks so far
  if (isCryo(o) && !o.only) { const n = k => gm.S.objs.filter(t => t !== o && isCryo(t) && t.only === k).length; o.only = n('lo2') < n('lh2') ? 'lo2' : 'lh2'; }
}
export const keptGas = k => { const q = (gm.S.gasKept || []).find(q => q.k === k); return q ? `${unitText(sum(q.gas))} (${mixText(q.gas).toLowerCase()})` : ''; };

// ---------- a save from outside can hold anything ----------
const cleanMix = (m, most) => {
  const l = m && typeof m === 'object' && !Array.isArray(m) ? real(m) : {}, all = sum(l);
  return !(all > 0) || !Number.isFinite(all) ? null : all > most * (1 + 1e-9) ? portion(l, most) : l;
};
// what a tank may hold: a cryogenic tank only the liquid it is for, and any other tank no liquids
const coldOnly = (o, m) => { const l = Object.keys(m || {}).filter(k => isCryo(o) ? k === o.only : !isLiquid(k)); return l.length ? Object.fromEntries(l.map(k => [k, m[k]])) : null; };
const liquidOf = o => ['lh2', 'lo2'].find(k => k === o.only) || ['lh2', 'lo2'].find(k => o.gas?.[k] > 0) || 'lh2';
const fitting = (k, m) => isGas(k) && kinds(m || {}).every(q => q === k);
export function cleanGas(s, things) {
  const ports = new Set();
  for (const o of things) if (isGasDev(o)) {
    [o.w, o.h] = SIZE[o.k];
    if (isCryo(o)) o.only = liquidOf(o);
    const m = isGasTank(o) && coldOnly(o, cleanMix(o.gas, GASDEV[o.k].cap));
    if (m) o.gas = m; else delete o.gas;
    if (!(isGasTank(o) && fitting(o.only, o.gas) && isCryo(o) === isLiquid(o.only))) delete o.only;
    if (!(isFilter(o) && isGas(o.take) && !isLiquid(o.take))) delete o.take;
    if (o.on && canFlip(o)) o.on = 1; else delete o.on;
    for (const p of portsOf(o)) ports.add(p);
  }
  const pad = s.up?.pad && s.tech?.cryo ? [PADTANK] : [];
  for (const o of pad) for (const p of portsOf(o)) ports.add(p);
  const seen = new Set();
  s.gasPipes = (Array.isArray(s.gasPipes) ? s.gasPipes : []).filter(l => {
    if (!Array.isArray(l) || l.length !== 2 || !l.every(p => ports.has(p)) || l[0].split(':')[0] === l[1].split(':')[0]) return false;
    const key = [...l].sort().join();
    return !seen.has(key) && !!seen.add(key);
  });
  const bad = new Set(coldClash([...things.filter(isGasDev), ...pad], s.gasPipes));
  if (bad.size) s.gasPipes = s.gasPipes.filter(l => !bad.has(l));
  s.gasKept = (Array.isArray(s.gasKept) ? s.gasKept : []).map(q => q && Object.hasOwn(GASDEV, q.k) && GASDEV[q.k].cap ? keptOf({ k: q.k, gas: cleanMix(q.gas, GASDEV[q.k].cap), only: q.only }, q.heat) : null).filter(q => q?.gas);
}

function keptOf(q, heat) {
  if (isCryo(q)) { q.only = liquidOf(q); if (heat > 0 && Number.isFinite(heat)) q.heat = heat; }
  q.gas = coldOnly(q, q.gas);
  if (!(fitting(q.only, q.gas) && isCryo(q) === isLiquid(q.only))) delete q.only;
  return q;
}
