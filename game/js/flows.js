// js/flows.js - Little Moon Farm: what one thing takes and gives at this moment, power and gas. The windows, the menus and the tooltips all ask here, so they always tell the same.
// The simulation adds everything up by kind (gm.draws in sim.js); this works the same numbers out for a single thing. tests/units.mjs compares the two.
// An id is what the rest of the game uses: 'g12' for an object, 'melt', 'print', 'lab', 'bike' or 'furnace' for a fixed machine, 'p3' for a bed, 'belt:4,5' and 'room:0,0'.
import { gm } from './state.js';
import { MACH, O2KW, RIG, airedRooms, atPod, busyWith, capOf, daylight, genOf, isRig, live, podOff, podPace, powerCap, stores, wired } from './data.js';
import { isRm, isBelt, netInfo, obj, rmAt } from './world.js';
import { partsOf, roomOf } from './rooms.js';
import { atHome, isCart, isPc, isPicker, isSower, lampOn, lampUse, pumpOn, spot, useOf } from './plots.js';
import { PEDAL, piped, riding, rigsDigging } from './sim.js';
import { hasRoom, supplyOf } from './water.js';
import { XDEF, busyX, isXMach } from './machines.js';
import { SORT_KW, smartAt } from './belts.js';
import { PICK_KW, pickerState } from './picker.js';
import { SOW_KW, sowerState } from './sower.js';
import { CART_KW, cartState } from './farmcart.js';
import { PC_KW, sowersOf } from './farmpc.js';
import { chargeNeed } from './buggy.js';
import { RECYCLE, isRecycler, recyclerWorks } from './recycler.js';
import { FILTER, GAS, GASDEV, gasFlow, gasMix, gasNet, isFilter, isGasDev, isGasTank, isMixer, isMover, isPump, isSplitter, isVent, portFlow, portId, pumping, takeOf } from './gas.js';
import { isBurner } from './gas-furnace.js';
import { SPLIT, splitPart } from './electro.js';
import { MIXER, mixWorks } from './gas-mix.js';
import { labKW } from './bench.js';
import { isData } from './digital.js';
import { dataDemand } from './datanet.js';
import { gasMeter, makeMeter, meters, storeMeter, useMeter } from './meter.js';

export const PRINT_KW = 72, ROOM_KW = .3;
const basePace = () => gm.lampsOff ? 0 : gm.pace ?? 1, pending = p => !(p >= 1);
// a furnace or printer of the shelter works on the power of the shelter
const printing = s => s.job && s.job.t > 0 ? PRINT_KW : 0;
const podKW = () => printing(gm.S.sh) + (busyWith('furnace', gm.S.sh) && pending(gm.S.sh.prog.furnace) ? MACH.furnace.kw : 0);

// what flows into (+) or out of (-) one battery, in kW. The shelter has a battery too
export function chargeNow(o) {
  const id = 'g' + o.id, net = gm.LINK.has(id) ? 'base' : gm.podNet?.includes(id) ? 'pod' : gm.NETS.find(n => n.includes(id));
  if (!net) return 0;
  if (net === 'base') {
    const r = gm.net + (riding() ? PEDAL : 0), full = gm.S.power >= powerCap() - .05;
    return r > 0 && full || r < 0 && gm.S.power <= 1e-9 ? 0 : r * 60 * capOf(o) / powerCap();
  }
  const bug = chargeNeed(), f = netInfo(net === 'pod' ? gm.podNet : net), r = f.gen - (net === 'pod' ? gm.B.use : bug && net.includes(bug.id) && looseOn(bug.id) ? bug.kw / 60 : 0);
  return !f.cap || r > 0 && f.e >= f.cap - .05 || r < 0 && f.e <= 1e-9 ? 0 : r * 60 * capOf(o) / f.cap;
}

// a loose network has power as long as one of its batteries does
const looseOn = id => gm.NETS.some(n => n.includes(id) && n.some(i => obj(i)?.k === 'bat' && obj(i).e > 1e-6));

// how much a thing uses right now, in kW
export function useNow(id) {
  const o = obj(id), all = basePace();
  if (isBelt(id)) return smartAt(id.slice(5)) ? SORT_KW * all : 0;
  if (isRm(id)) return airedRooms() ? partsOf(roomOf(...rmAt(id)) || []).length * ROOM_KW : 0;
  const q = spot(id);
  if (q) return ((lampOn(q.p) && atHome(q) ? lampUse(q) * (1 - daylight()) : 0) + (pumpOn(q) ? .01 * useOf(q.t, q.p.c) : 0)) * 60 * all;
  if (MACH[id]) return busyWith(id) && pending(gm.S.prog[id]) ? MACH[id].kw * all : 0;
  if (id === 'melt') return piped('melt', 'wtank') && gm.S.ice > 0 && hasRoom(supplyOf('melt'), 2) && live('melt') ? 6 * all : 0;
  if (id === 'o2gen') return O2KW * (gm.o2part || 0);
  if (id === 'print') return printing(gm.S) * all;
  if (id === 'lab') return gm.S.res ? labKW() * all : 0;
  if (!o) return 0;
  if (o.k === 'shelter') return podKW() * (podOff() ? 0 : podPace());
  if (isRig(o.k)) return rigsDigging().includes(o) && wired(id) ? RIG[o.k].kw * (gm.LINK.has(id) ? all : podOff() ? 0 : podPace()) : 0;
  if (o.k === 'garage') { const c = chargeNeed(); return c?.id !== id ? 0 : gm.LINK.has(id) ? c.kw * all : wired(id) ? podOff() ? 0 : c.kw * podPace() : looseOn(id) ? c.kw : 0; }
  if (isPicker(o)) return pickerState(o).active ? PICK_KW * all : 0;
  if (isSower(o)) return sowerState(o).active ? SOW_KW * all : 0;
  if (isCart(o)) return cartState(o).active ? CART_KW * all : 0;
  if (isPc(o)) return !o.off && o.rows.length && sowersOf(o).length ? PC_KW * all : 0;
  if (isRecycler(o)) return recyclerWorks(o) ? RECYCLE.kw * all : 0;
  if (isBurner(o)) return 0;
  if (isXMach(o)) return !gm.LINK.has(id) ? 0 : o.k === 'xprinter' ? printing(o) * all : busyX(o) && pending(o.prog) ? XDEF[o.k].kw * all : 0;
  if (isMover(o)) { const p = moving(o); return p ? p.n / p.rate * p.kw * all : 0; }
  if (isMixer(o)) return mixWorks(o) ? MIXER.kw * all : 0;
  if (isSplitter(o)) return SPLIT.kw * splitPart(o);
  if (isData(o)) return (dataDemand().by.get(id) || 0) * all;
  return 0;
}
// how much a thing makes right now, in kW. A battery makes nothing: see chargeNow()
export function makeNow(id) {
  if (id === 'bike') return riding() ? PEDAL * 60 : 0;
  const o = obj(id);
  return o && ['solar', 'rtg', 'shelter'].includes(o.k) && anyNet(id) ? genOf(o, daylight()) * 60 : 0;
}
// on any network at all, also a loose one
const anyNet = id => obj(id).k === 'shelter' || wired(id) || gm.NETS.some(n => n.includes(id));
const moving = o => o.on && !gm.lampsOff && gm.pace > 0 ? pumping(1).find(p => p.o === o) : null;

const main = m => { const l = Object.keys(m).filter(k => m[k] > 1e-6); return l.length > 1 ? 'any' : l[0] || 'any'; };
// the gas that flows through a thing right now: [{ k, rate, dir, port }] with rate in units a second. Every port has its line, also when nothing flows
export function gasNow(id) {
  const o = obj(id);
  if (!isGasDev(o)) return [];
  const at = (p, k, dir) => { const port = portId(o, p); return { k: k || main(gasMix(gasNet(port))), rate: Math.abs(portFlow(port)), dir, port }; };
  if (isSplitter(o)) return [at('h2', 'h2', 'out'), at('o2', 'o2', 'out')];
  if (isMixer(o)) return [at('h2', 'h2', 'in'), at('o2', 'o2', 'in'), at('fuel', 'fuel', 'out')];
  if (isVent(o)) return [at('in', 'o2', 'in')];
  if (isBurner(o)) return [at('fuel', 'fuel', 'in')];
  if (isMover(o)) { const p = moving(o), port = portId(o, 'in'); return [{ k: isFilter(o) ? takeOf(o) : main(gasMix(gasNet(port))), rate: p ? p.n * basePace() : 0, dir: 'by', port }]; }
  if (isGasTank(o)) { const port = portId(o, 'io'), f = gasFlow(port), k = main(gasMix(gasNet(port))), l = ['in', 'out'].map(dir => ({ k, rate: f[dir], dir, port })); return f.in > 0 && f.out > 0 ? l : [l[f.out > 0 ? 1 : 0]]; }
  return [];
}

// ---------- the signs ----------
export const useSign = id => useMeter(useNow(id));
export const makeSign = id => makeMeter(makeNow(id));
export const chargeSign = o => storeMeter(chargeNow(o));
export const gasSign = f => gasMeter(f.k, f.rate, f.dir);
export const gasSigns = id => gasNow(id).map(gasSign);
export const portSign = (id, port) => gasNow(id).filter(f => f.port === port).map(gasSign).join('');
// everything that flows through a thing, side by side
export const powerRow = id => meters(useSign(id));
export const bothRow = id => meters(useSign(id), ...gasSigns(id));
