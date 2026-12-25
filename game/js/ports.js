// js/ports.js - Little Moon Farm: import ports: belts bring goods to the data network through an input hatch against a port
// A port holds nothing itself. o.r[0] is its rule, like that of a filter hatch, and o.credit the part of a second it has earned
// towards its next item: one item for every second it works, shared by all its hatches.
import { gm } from './state.js';
import { ITEMN, isBulk } from './data.js';
import { ahead, tileKey } from './world.js';
import { allows } from './belts.js';
import { moving, netOf, offWhy, online, store } from './datanet.js';

export const isPort = o => !!o && o.k === 'din';
// what a new port starts with; also used when a save has nothing valid
export const newRule = () => [{ m: 'any', l: [] }];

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
const hatches = q => q.sides.filter(e => gm.S.hat[e.k]?.t === 'hin' && gm.S.belts[e.k] === e.d);
export const portHatches = o => { const q = gm.DP.list.find(p => p.o === o); return q ? hatches(q) : []; };

// ---------- moving items, called for every step of the belts ----------
// Earlier ports go first, and within a port the hatch furthest up and then left. Returns whether anything changed
export function runPorts(dt) {
  let busy = false;
  for (const q of gm.DP.list) {
    const { o, c } = q;
    if (!online(c)) continue;
    const was = o.credit, now = was + dt * gm.pace;
    if (now < 1 - 1e-9) { o.credit = now; busy = true; continue; }
    // what is earned beyond one item only counts when the port was not already waiting, so a pause never saves up a burst
    if (takeIn(q)) { o.credit = was < 1 ? Math.max(0, now - 1) : 0; busy = true; }
    else { if (was < 1) busy = true; o.credit = 1; }
  }
  return busy;
}
function takeIn({ o, c, sides }) {
  if (c.free < 1) return false;
  const { hat, belts, bits } = gm.S;
  for (const { k, d } of sides) {
    const b = bits[k];
    if (!b || b.p < 1 || hat[k]?.t !== 'hin' || belts[k] !== d || !isBulk(b.k) || !allows(o.r[0], b.k) || store(c, b.k, 1) < 1) continue;
    delete bits[k];
    return true;
  }
  return false;
}

// ---------- in words ----------
// why this item has to wait, or ''
export function portWhy(o, k) {
  const c = netOf(o), off = offWhy(o), name = k && ITEMN[k].toLowerCase();
  return off || (!c.racks.length ? 'Connect a drive rack' : !c.bays.length ? 'Insert a drive in a rack'
    : k && !isBulk(k) ? `Only bulk items go into storage, not ${name}` : k && !allows(o.r[0], k) ? `Filtered: ${name} has to wait`
      : c.free < 1 ? 'Storage full' : '');
}
export function portState(o) {
  const l = portHatches(o), waits = l.map(e => gm.S.bits[e.k]).filter(b => b && b.p >= 1);
  const why = portWhy(o, waits.length ? waits[0].k : null);
  if (why) return { on: false, t: why };
  if (!l.length) return { on: false, t: 'Add an input hatch against one side' };
  return { on: true, t: waits.length || o.credit < 1 ? `Importing${gm.pace < .995 ? `, at ${Math.round(gm.pace * 100)}% for lack of power` : ''}` : 'Waiting for items' };
}
