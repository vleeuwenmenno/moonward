// js/ports.js - Little Moon Farm: ports: belts bring goods to the data network through an input hatch
// against an import port ('din'), and take goods out through an output hatch against an export port ('dout').
// A port holds nothing itself. o.r[0] is its rule, like that of a filter hatch, and o.credit the part of a second it has earned
// towards its next item: one item for every second it works, shared by all its hatches.
import { gm } from './state.js';
import { STOCK, ITEMN, canStore } from './data.js';
import { ahead, tileKey } from './world.js';
import { EVERY, allows, feeds, isOut, rulesOf } from './belts.js';
import { tally } from './flow.js';
import { moving, netOf, offWhy, online, store, take } from './datanet.js';

export const isPort = o => !!o && (o.k === 'din' || o.k === 'dout'), givesOut = o => o.k === 'dout';
// what a new port starts with; also used when a save has nothing valid. An export port gives nothing until you choose, so it never empties the storage by surprise
export const newRule = k => [{ m: k === 'dout' ? 'items' : 'any', l: [] }];

// ---------- where the ports are: the tiles they stand on, and the tiles around them where a hatch can be ----------
// Called by relinkData(), so it is right after every change to devices. A port that is being moved is left out
export function indexPorts() {
  const of = new Map(), list = [];
  for (const o of gm.S.objs.filter(q => isPort(q) && !moving(q)).sort((a, b) => a.id - b.id)) {
    const own = [];
    for (let y = o.y + 4; y < o.y + o.h; y += 8) for (let x = o.x + 4; x < o.x + o.w; x += 8) own.push(tileKey(x, y));
    const sides = own.flatMap(t => [0, 1, 2, 3].map(d => ({ k: ahead(t, d), d: (d + 2) % 4 })).filter(e => !own.includes(e.k))); // d: the direction into the port
    const at = k => k.split(',').map(Number);
    sides.sort((a, b) => at(a.k)[1] - at(b.k)[1] || at(a.k)[0] - at(b.k)[0]);
    for (const t of own) of.set(t, o);
    list.push({ o, sides, c: netOf(o) });
  }
  gm.DP = { of, list };
}
const hatches = q => q.sides.filter(e => givesOut(q.o) ? isOut(gm.S.hat[e.k]?.t) && gm.S.belts[e.k] === (e.d + 2) % 4 : gm.S.hat[e.k]?.t === 'hin' && gm.S.belts[e.k] === e.d);
export const portHatches = o => { const q = gm.DP.list.find(p => p.o === o); return q ? hatches(q) : []; };

// ---------- moving items, called for every step of the belts: first all that go in (out = false), then all that go out ----------
// Earlier ports go first, and within a port the hatch furthest up and then left. Returns whether anything changed
export function runPorts(dt, out) {
  let busy = false;
  for (const q of gm.DP.list) {
    const { o, c } = q;
    if (givesOut(o) !== out || !online(c)) continue;
    const was = o.credit, now = was + dt * gm.pace;
    if (now < 1 - 1e-9) { o.credit = now; busy = true; continue; }
    // what is earned beyond one item only counts when the port was not already waiting, so a pause never saves up a burst
    if (out ? giveOut(q) : takeIn(q)) { o.credit = was < 1 ? Math.max(0, now - 1) : 0; busy = true; }
    else { if (was < 1) busy = true; o.credit = 1; }
  }
  return busy;
}
function takeIn({ o, c, sides }) {
  if (c.free < 1) return false;
  const { hat, belts, bits } = gm.S;
  for (const { k, d } of sides) {
    const b = bits[k];
    if (!b || b.p < 1 || hat[k]?.t !== 'hin' || belts[k] !== d || !canStore(b.k) || !allows(o.r[0], b.k) || store(c, b.k, 1) < 1) continue;
    delete bits[k];
    tally(k);
    return true;
  }
  return false;
}

// the first item in stock that both the port and this hatch let through: in the order it was chosen in, or else a fixed order
function nextOut(o, c, h) {
  const r = o.r[0], rule = h.t === 'fout' ? rulesOf(h)[0] : null;
  return (r.m === 'items' ? r.l : STOCK).find(k => c.n[k] > 0 && allows(r, k) && (!rule || allows(rule, k)));
}
// The hatch keeps its own pace (h.c, counted down in moveItems) on top of that of the port
function giveOut({ o, c, sides }) {
  if (c.used < 1) return false;
  const { hat, belts, bits } = gm.S;
  for (const { k, d } of sides) {
    const h = hat[k];
    if (!h || !isOut(h.t) || belts[k] !== (d + 2) % 4 || bits[k] || h.c > 1e-9 || h.t === 'fout' && gm.lampsOff) continue;
    const i = nextOut(o, c, h);
    if (!i || take(c, i, 1) < 1) continue;
    bits[k] = { k: i, p: 0 };
    h.c = Math.max(0, h.c + EVERY[feeds(k)]);
    return true;
  }
  return false;
}

// ---------- in words ----------
// why this item has to wait, or ''
export function portWhy(o, k) {
  const c = netOf(o), off = offWhy(o), name = k && ITEMN[k].toLowerCase();
  return off || (!c.racks.length ? 'Connect a drive rack' : !c.bays.length ? 'Insert a drive in a rack'
    : k && !canStore(k) ? `A drive cannot go into the storage` : k && !allows(o.r[0], k) ? `Filtered: ${name} has to wait`
      : !givesOut(o) && c.free < 1 ? 'Storage full' : '');
}
// why nothing comes out of this hatch against an export port, or ''
export function hatchWhy(o, h) {
  const r = o.r[0], c = netOf(o);
  return portWhy(o) || (r.m === 'items' && !r.l.length ? 'Nothing chosen in the port yet' : !nextOut(o, c, h) ? 'Nothing in storage that may go out here' : '');
}
const slow = () => gm.pace < .995 ? `, at ${Math.round(gm.pace * 100)}% for lack of power` : '';
export function portState(o) {
  const l = portHatches(o);
  if (givesOut(o)) {
    const whys = l.map(e => hatchWhy(o, gm.S.hat[e.k])), bad = t => ({ on: false, t });
    if (portWhy(o)) return bad(portWhy(o));
    if (!l.length) return bad('Add an output hatch against one side');
    if (whys.every(Boolean)) return bad(whys[0]);
    return l.every((e, i) => whys[i] || gm.S.bits[e.k]?.p >= 1) ? bad('Waiting, the line is full') : { on: true, t: `Exporting${slow()}` };
  }
  const waits = l.map(e => gm.S.bits[e.k]).filter(b => b && b.p >= 1);
  // what is wrong with the whole port, or with every hatch that has something. One blocked hatch does not stop the others
  const whys = waits.map(b => portWhy(o, b.k)), stuck = whys.find(Boolean);
  if (portWhy(o)) return { on: false, t: portWhy(o) };
  if (!l.length) return { on: false, t: 'Add an input hatch against one side' };
  if (stuck && whys.length === l.length && whys.every(Boolean)) return { on: false, t: stuck };
  return { on: true, t: (waits.length > whys.filter(Boolean).length || o.credit < 1 ? `Importing${slow()}` : 'Waiting for items') + (stuck ? `. One hatch: ${stuck}` : '') };
}
