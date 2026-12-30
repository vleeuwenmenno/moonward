// js/buggy.js - Little Moon Farm: driving, and the hangars that build a vehicle, fill it up and call it back. The kinds and the list are in vehicles.js.
// The building is 'garage' in the code: 'hangar' was once a room for the rover, and old saves can still hold that word. The Gas hangar is 'gasbay'.
// The Gas hangar fills what is parked there from the gas tanks on its pipe, without power, also while the game is closed. Anywhere else a canister does it by hand.
// While someone drives, P.in is 'buggy' and that vehicle goes where P goes.
import { gm } from './state.js';
import { powerText } from './units.js';
import { gasSigns, useSign } from './flows.js';
import { gasMeter, meters } from './meter.js';
import { gasFill, gasMix, gasNet, gasWord, noteFlow, piped, portId, tankWhy, takeOnly, unitText } from './gas.js';
import { bayPipes } from './gas-ui.js';
import { have, picture } from './model.js';
import { buggyShapes, hangarShapes } from './buggy-art.js';
import { $, clamp, mini, over, rectDist, rnd, setHTML } from './core.js';
import { ITEMN, airMax, bagCap, bagCells, daylight, ic, sunOn, usedCells } from './data.js';
import { sfx } from './audio.js';
import { BX, BY, T, freeNear, indoors, inLock, obj, padX, padY, unstick } from './world.js';
import { P, path, puff, rectOf, spend } from './sim.js';
import { save } from './save.js';
import { HINT, bagFits, boxGrid, cap, float, give, handBar, hud, panel, windowTitle } from './ui.js';
import { timeText } from './time.js';
import { scanStep, scoutCmd } from './scout.js';
import { CANISTER, TOWMOST, VEHICLES, addVehicle, airUse, carRect, driveUse, driven, infoOf, isPark, kindsAt, ofKind, storeName, trunkCar, vehicles } from './vehicles.js';

export const driving = () => !!driven();
export const garage = () => gm.S.objs.find(o => o.id === gm.garageId && isPark(o));
// an empty battery or tank gives no air either. It has to recover a little first, so it does not switch on and off all the time
export const cabinAir = () => driving() && !driven().flat;
export const secondsLeft = (v = driven()) => Math.floor(v.e / driveUse(infoOf(v)));

// a building of its own kind where it stands close enough to fill up
export const chargerFor = v => v && gm.S.objs.find(o => o.k === infoOf(v).park && rectDist(o, v.x, v.y) <= 32);
// what charging asks of the network of that hangar, in kWh a second
export function chargeNeed() { const v = ofKind('buggy'), o = v && v.e < infoOf(v).cap - 1e-6 && chargerFor(v); return o ? { id: 'g' + o.id, kw: infoOf(v).charge } : null; }
// n: kWh, or units of gas
export function charge(n, v = ofKind('buggy')) { if (v) { v.e = clamp(v.e + n, 0, infoOf(v).cap); if (v.e > infoOf(v).cap - 1e-6) v.e = infoOf(v).cap; if (v.e >= .05 * infoOf(v).cap) v.flat = 0; } }
export function sunCharge(dt) { for (const v of vehicles()) if (infoOf(v).sun) charge(infoOf(v).sun / 60 * sunOn(daylight()) * dt, v); }

// ---------- gas ----------
// why the vehicle at this hangar gets no gas, or '' when it does
const inlet = o => portId(o, 'in');
export function gasWhyNot(o, k = 'h2') {
  const p = inlet(o), n = gasNet(p);
  return !piped(p) ? 'Needs a gas pipe to a hydrogen tank' : tankWhy(n, 'inlet').replace(' on the inlet side', ' on its gas pipe') || (gasMix(n)[k] > 1e-6 ? '' : `No ${gasWord(k)} left in its tank`);
}
// it needs no power
export function refuel(dt) {
  for (const o of gm.S.objs) if (o.k === 'gasbay') noteFlow(inlet(o), 0);
  const took = new Map();
  for (const v of vehicles()) {
    const d = infoOf(v), o = d.gas && v.e < d.cap - 1e-6 && chargerFor(v); if (!o) continue;
    const n = takeOnly(inlet(o), d.gas, Math.min(d.fill * dt, d.cap - v.e)); if (!(n > 0)) continue;
    charge(n, v); took.set(o, (took.get(o) || 0) + n);
  }
  for (const [o, n] of took) noteFlow(inlet(o), -n / dt);
}
// A full canister goes in whole or not at all, so nothing is ever spilled. It comes out of the backpack or the trunk, and the empty one goes back there
const canisterIn = v => [gm.S.bag, v.items].find(b => b.canisterh > 0);
const pourWhy = v => v.e > infoOf(v).cap - CANISTER ? `A canister fits when there is room for ${unitText(CANISTER)}` : '';
function pourIn(v) {
  const b = canisterIn(v); if (!infoOf(v).gas || !b || pourWhy(v)) { sfx('no'); return; }
  if (!--b.canisterh) delete b.canisterh; if (gm.hand?.k === 'canisterh') gm.hand = null;
  if (b === gm.S.bag || usedCells({ ...b, canister: (b.canister || 0) + 1 }, 'trunk') > infoOf(v).trunk) give('canister', 1); else b.canister = (b.canister || 0) + 1;
  charge(CANISTER, v); sfx('air'); float(`${unitText(CANISTER)} of hydrogen`, v.x, v.y - 26, '#c9f29b'); save(); hud();
}
const drawn = o => gasMix(gasNet(inlet(o))).h2 || 0;
const canWhy = o => !(gm.S.bag.canister > 0) ? 'Bring an empty canister' : gasWhyNot(o) || (drawn(o) < CANISTER ? `It takes ${unitText(CANISTER)}, and there is less in the tank` : '');
function fillCan(o) {
  if (canWhy(o)) { sfx('no'); return; }
  takeOnly(inlet(o), 'h2', CANISTER);
  if (!--gm.S.bag.canister) delete gm.S.bag.canister; if (gm.hand?.k === 'canister') gm.hand = null;
  give('canisterh', 1); sfx('air'); save(); hud();
}

export function climbIn(v) {
  if (driving()) park();
  P.in = 'buggy'; P.car = v.id; P.x = v.x; P.y = v.y; P.dir = v.dir; gm.buggyV = 0; unstick(P); sfx('door');
  float(v.flat ? infoOf(v).gas ? 'The tank is empty' : 'The battery is empty' : 'Tap where to go, also on the map', P.x, P.y - 26, v.flat ? '#ffc2b0' : '#ffe08a');
}
export function climbOut() {
  const b = driven(); if (!b) return; park(); P.in = null; gm.buggyV = 0; sfx('door');
  const to = freeNear(b.x, b.y + 20, (x, y) => !indoors(x, y) && Math.hypot(x - b.x, y - b.y) > 17, 14); if (to) [P.x, P.y] = to;
}
// what the buggy cannot do for you: only driving somewhere, its own trunk and the hangar go without stepping out
function onFoot(t) {
  const r = rectOf(t), x = r.x + r.w / 2, y = r.y + r.h / 2;
  if (indoors(x, y)) return gm.S.rooms.some(([a, b]) => rectDist({ x: BX + a * T, y: BY + b * T, w: T, h: T }, P.x, P.y) < 52);
  return !['go', 'bug', 'garage'].includes(t.k) && rectDist(r, P.x, P.y) <= 44;
}
const park = () => { const b = driven(); b.x = P.x; b.y = P.y; b.dir = P.dir; };
// step out when the driver has to walk the rest
export function drive() { if (onFoot(P.cur)) { climbOut(); P.path = path(P.x, P.y, rectOf(P.cur)); P.legD = 1e9; } }
// speed builds up, and drops again close to the end. The end of a leg on a long way is no reason to slow down
export function driveSpeed(dt) {
  const b = driven(), { fast, slow } = infoOf(b), top = b.flat ? slow : fast, left = rectDist(rectOf(P.cur), P.x, P.y);
  return gm.buggyV = Math.max(18, Math.min((gm.buggyV || 0) + dt * 190, top, 22 + left * 2.6));
}
export function rolling(dt) {
  const b = driven(); gm.wheel = (gm.wheel || 0) + gm.buggyV * dt; gm.roll = (gm.roll || 0) + dt;
  if (!b.flat) use(driveUse(infoOf(b)) * dt);
  steer(b, dt);
  if (gm.roll > .11) { gm.roll = 0; puff(P.x - Math.cos(heading(b)) * 17, P.y - Math.sin(heading(b)) * 12 + 2, '#c8c1d5', gm.buggyV > 90 ? 3 : 1, -9); sfx('motor'); }
}
export const useGas = n => use(n);
function use(n) {
  const b = driven(); b.e = Math.max(0, b.e - n);
  if (!b.e && !b.flat) { b.flat = 1; float(`${infoOf(b).gas ? 'Tank' : 'Battery'} empty: no air, and only very slow`, P.x, P.y - 28, '#ff9a90'); sfx('no'); }
}
export function buggyStep(dt) {
  scanStep(dt);
  if (P.in === 'buggy' && !driving()) P.in = null;
  const b = driven(); if (!b) return;
  P.car = b.id; park(); if (!b.flat) use(airUse(infoOf(b)) * dt);
  if (!P.path.length) gm.buggyV = 0;
}

// in front of its hangar, or the nearest free ground. A place where another vehicle stands only when there is no other
function bay(o, v) {
  const x = o.x + o.w / 2, y = o.y + o.h + 13, ok = (x, y) => !indoors(x, y) && !inLock(x, y), others = vehicles().filter(q => q !== v);
  return (others.length && freeNear(x, y, (x, y) => ok(x, y) && others.every(q => !over(carRect(q), { x: x - 18, y: y - 12, w: 36, h: 24 })))) || freeNear(x, y, ok) || [x, y];
}
// The hangar it goes back to: its own kind first. Without any hangar it is set down at the landing pad, so nobody is ever left behind
const homeOf = v => { const l = gm.S.objs.filter(isPark), far = o => rectDist(o, v.x, v.y); return l.sort((a, b) => (b.k === infoOf(v).park) - (a.k === infoOf(v).park) || far(a) - far(b))[0] || { x: padX() - 32, y: padY(180) - 28, w: 64, h: 28 }; };
// what bringing it back costs: a little more from far away, never more than TOWMOST and never more than there is
export function towFee(v, o = homeOf(v)) { const d = infoOf(v); return Math.min(TOWMOST, d.tow + (d.far ? Math.floor(rectDist(o, v.x, v.y) / d.far) : 0), Math.floor(gm.S.cr)); }
// The vehicle comes back with everything in its trunk, and with whoever sits in it and their backpack
function tow(v, o) {
  const c = towFee(v, o), me = driven() === v; gm.S.cr -= c; gm.buggyV = 0;
  [v.x, v.y] = bay(o, v); v.a = Math.PI / 2;
  if (me) { P.queue = []; P.cur = null; P.path = []; P.x = v.x; P.y = v.y; gm.panned = false; gm.oxy = airMax(); gm.fade = 0; gm.warned = 0; }
  spend(c, v.x, v.y - 10); sfx('drop'); puff(v.x, v.y, '#cfc8dc', 12, -16); save(); hud();
}
const lacks = cost => Object.keys(cost).some(k => (gm.S.bag[k] || 0) < cost[k]);
export function buggyCmd(cmd) {
  const [k, kind] = cmd.split('-'), o = garage();
  if (scoutCmd(k, kind)) return;
  if (k === 'out') { P.queue = []; P.cur = null; P.path = []; climbOut(); panel(null); save(); return; }
  if (k === 'trunk') { panel('trunk'); sfx('switch'); return; }
  if (k === 'pour') { const v = trunkCar(); if (v) pourIn(v); return; }
  if (k === 'help') { const v = driven(); if (v?.flat && !chargerFor(v)) tow(v, homeOf(v)); else sfx('no'); return; }
  if (k === 'can') { if (o?.k === 'gasbay') fillCan(o); return; }
  if (!o || !kindsAt(o.k).includes(kind)) return;
  const d = VEHICLES[kind], v = ofKind(kind);
  if (k === 'build' && !v && !lacks(d.cost)) {
    for (const i in d.cost) gm.S.bag[i] -= d.cost[i];
    const [x, y] = bay(o); addVehicle(kind, x, y);
    sfx('buy'); puff(x, y, '#cfc8dc', 16, -20); float(`Your ${d.n} is ready`, x, y - 24, '#c9f29b'); save(); hud();
  } else if (k === 'tow' && v && v !== driven() && !chargerFor(v)) {
    tow(v, o);
  } else sfx('no');
}

const need = (cost, k) => { const n = gm.S.bag[k] || 0; return `<div class="need ${n >= cost[k] ? 'ok' : 'no'}">${ic(k)}<div>${ITEMN[k]}</div><b>${n}/${cost[k]}</b></div>`; };
// its lamps burn: on power, or in a gas hangar on gas
export const powerOf = o => o.k === 'gasbay' ? !gasWhyNot(o) : gm.LINK.has('g' + o.id) ? !gm.lampsOff : gm.NETS.some(n => n.includes('g' + o.id) && n.some(i => { const q = obj(i); return q && (q.k === 'bat' || q.k === 'shelter') && q.e > .1; }));
const isFull = v => v.e >= infoOf(v).cap * .999;
export const chargeText = v => { const o = chargerFor(v); return isFull(v) ? 'Full' : infoOf(v).gas ? !o ? 'Not at a Gas hangar' : gasWhyNot(o) || 'Filling up' : !o ? 'Not at a hangar' : powerOf(o) ? 'Charging' : 'The hangar has no power'; };
export function garagePanel() {
  const o = garage(); if (!o) return;
  windowTitle('garagetitle', o.k, ITEMN[o.k]);
  setHTML($('garageinfo'), kindsAt(o.k).map(k => partOf(k, o)).join('') + (o.k === 'gasbay' ? gasPart(o) : ''));
}
// what a gas hangar has besides its vehicles: the hydrogen on its pipe and canisters to take along
function gasPart(o) {
  const why = canWhy(o), n = gasNet(inlet(o)), full = gm.S.bag.canisterh || 0;
  return `${cap('Hydrogen')}${meters(...gasSigns('g' + o.id))}<p>${gasWhyNot(o) || `${unitText(drawn(o))} in ${n.tanks.length > 1 ? 'its tanks' : 'its tank'}.`}</p>
<div class="item"><div>${ic('canisterh')} Canister<small>${unitText(CANISTER)}, for on the way${full ? `. You carry ${full} full` : ''}</small></div><button class="carbtn" data-x="bug:can" ${why ? 'disabled' : ''}>Fill one</button></div>${why ? `<p class="note">${why}.</p>` : ''}${bayPipes(o)}`;
}
const ABOUT = {
  buggy: 'It drives more than twice as fast as you can run, carries its own air and has a trunk.',
  gasbuggy: 'It drives on hydrogen, almost twice as far as the ordinary buggy, and its trunk holds twice as much: the one for hauling.',
  scout: 'It drives on hydrogen and goes further than any other. The trunk is small, but its scanner finds the ore far around you.',
};
// everything about one vehicle in the window of its hangar
function partOf(k, o) {
  const d = VEHICLES[k], v = ofKind(k);
  if (!v) return `<p>Put the parts in your backpack and build your ${d.n} here. ${ABOUT[k]}</p>${Object.keys(d.cost).map(i => need(d.cost, i)).join('')}<button class="go" data-x="bug:build-${k}" ${lacks(d.cost) ? 'disabled' : ''}>Build the ${d.n}</button>`;
  const here = chargerFor(v), c = towFee(v, o), me = driven() === v;
  return `<div class="item"><div>${d.gas ? ic(k) + ' ' + d.n[0].toUpperCase() + d.n.slice(1) : 'Battery'}<small>${chargeText(v)}</small></div>${Math.round(v.e / d.cap * 100)}%</div><div class="wide">${mini(v.e / d.cap, '#9df08a')}</div><p>${v.flat ? 'Empty.' : `Enough for about ${timeText(secondsLeft(v))} of driving.`} ${d.gas ? 'Driving takes:' : `Charging uses ${powerText(d.charge)}.`}</p>${meters(d.gas ? gasMeter(d.gas, d.use, 'in') : useSign('g' + o.id))}` +
    (here ? `<p>The ${d.n} is parked here. ` + (me ? 'Tap where you want to go.' : 'Tap it to climb in.') + '</p>' : me ? '' : `<p>The ${d.n} is somewhere else. The map shows where.</p><button class="go" data-x="bug:tow-${k}">Bring it back${c ? ' ' + ic('coin') + ' ' + c : ''}</button>`);
}
// the rows of a gas hangar in its menu, see ctxStats in ui.js
export function bayRows(o) {
  return [[...kindsAt(o.k).map(k => { const v = ofKind(k), d = VEHICLES[k]; return [d.n[0].toUpperCase() + d.n.slice(1), !v ? 'Not built yet' : chargerFor(v) === o ? `${chargeText(v)}, ${Math.round(v.e / d.cap * 100)}%` : 'Not here']; }), ['Hydrogen', gasWhyNot(o) || unitText(drawn(o))], ['Uses', gasSigns('g' + o.id).join('')]], gasFill(inlet(o)), '#9fd8ff'];
}
export function trunkPanel() {
  const v = trunkCar(); if (!v) return;
  windowTitle('trunktitle', v.k, `${infoOf(v).n[0].toUpperCase()}${infoOf(v).n.slice(1)} trunk`);
  setHTML($('trunkinfo'), `${tankPart(v)}${cap(`Trunk ${usedCells(v.items, 'trunk')}/${infoOf(v).trunk}`)}${boxGrid('trunk')}${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(HINT)}`);
}
// the tank of a gas vehicle, with a way to pour in a canister
function tankPart(v) {
  const d = infoOf(v), n = (gm.S.bag.canisterh || 0) + (v.items.canisterh || 0); if (!d.gas) return '';
  const now = v.flat || driven() !== v ? 0 : d.air + (gm.buggyV > 0 ? d.use : 0), why = n ? pourWhy(v) : 'With a full canister you can fill the tank anywhere';
  return `<div class="item"><div>Hydrogen<small>${unitText(v.e)} of ${d.cap}, about ${timeText(secondsLeft(v))} of driving</small></div><button class="carbtn" data-x="bug:pour" ${why ? 'disabled' : ''}>Use a canister</button></div>${meters(gasMeter(d.gas, now, 'in'))}${why ? `<p class="note">${why}.</p>` : ''}`;
}
export function driveBar() {
  const v = driven(), p = v.e / infoOf(v).cap, c = v.flat ? towFee(v) : 0;
  return `<span>${ic(v.k)} <b style="color:${v.flat || p < .2 ? '#ff9a90' : '#9df08a'}">${Math.round(p * 100)}%</b> ${v.flat ? infoOf(v).gas ? 'No gas, no air' : 'No power, no air' : chargerFor(v) && p < .999 ? chargeText(v) : storeName(v).toLowerCase()}</span>${v.flat && canisterIn(v) && infoOf(v).gas ? '<button data-x="bug:pour">Use a canister</button>' : ''}${v.flat && !chargerFor(v) ? `<button data-x="bug:help" title="Someone brings you and the ${infoOf(v).n} back, with everything in it">Get towed home${c ? ` ${ic('coin')} ${c}` : ''}</button>` : ''}${infoOf(v).scan && !v.flat ? '<button data-x="bug:scanner">Scan</button>' : ''}<button data-x="bug:trunk">Trunk</button><button data-x="bug:out">Get out</button>`;
}
export const carTip = v => `${driven() === v ? 'Open the trunk' : 'Climb into the ' + infoOf(v).n}, ${storeName(v).toLowerCase()} ${Math.round(v.e / infoOf(v).cap * 100)}%`;
// the vehicle at this point. When two stand together, the one that is closest to it
export const carAt = (x, y) => vehicles().filter(v => x >= v.x - 21 && x <= v.x + 21 && y >= v.y - 24 && y <= v.y + 10).sort((a, b) => Math.hypot(a.x - x, a.y - 7 - y) - Math.hypot(b.x - x, b.y - 7 - y))[0];

// ---------- drawing ----------
// the way it points turns after the way it goes; there are 16 pictures around
const SIDES = 16, side = a => ((Math.round(a / (Math.PI * 2 / SIDES)) % SIDES) + SIDES) % SIDES;
export const heading = b => b.a ?? (b.dir < 0 ? Math.PI : 0);
function steer(b, dt) {
  const want = Math.atan2(P.hy || 0, P.hx || 0), d = Math.atan2(Math.sin(want - heading(b)), Math.cos(want - heading(b)));
  b.a = Math.atan2(Math.sin(heading(b) + clamp(d, -7 * dt, 7 * dt)), Math.cos(heading(b) + clamp(d, -7 * dt, 7 * dt)));
}
const LOOK = { buggy: buggyShapes, gasbuggy: o => buggyShapes({ ...o, gas: 1 }), scout: o => buggyShapes({ ...o, gas: 1, scout: 1 }) };
export function paintVehicle(b, g) {
  const me = driven() === b, n = side(heading(b)), go = me && gm.buggyV > 20, o = { phase: me || trunkCar() === b ? Math.floor((gm.wheel || 0) / 1.1) & 3 : 0, driver: me ? 1 : 0, load: usedCells(b.items, 'trunk') ? 1 : 0, on: me && !b.flat ? 1 : 0, flat: b.flat ? 1 : 0 };
  // a new picture takes a moment on a phone: never two shortly after each other, the wheels stand still for that long
  const key = p => b.k + n + p + o.driver + o.load + o.on + o.flat; if (!have(key(o.phase)) && gm.clock - (gm.baked ?? -9) < .12) o.phase = [0, 1, 2, 3].find(p => have(key(p))) ?? o.phase;
  if (!have(key(o.phase))) gm.baked = gm.clock;
  const c = picture(key(o.phase), () => LOOK[b.k](o), n * Math.PI * 2 / SIDES, b.k === 'scout' ? 42 : 34); g.drawImage(c, Math.round(b.x) - c.ox, Math.round(b.y) - c.oy - (go && Math.sin(gm.wheel / 7) > .55 ? 1 : 0));
}
export function buggyLights(glow, ni) {
  for (const o of gm.S.objs) if (isPark(o) && powerOf(o)) { glow(o.x + o.w / 2, o.y + o.h + 6, 40, '#ffd98a', .1 + .4 * ni); glow(o.x + 18, o.y - 19, 9, '#ff6a55', Math.sin(gm.clock * 3) > 0 ? .5 * ni : 0); }
  const b = driven(); if (!b || b.flat) return; const a = heading(b), x = Math.cos(a), y = Math.sin(a) * .7;
  glow(b.x + x * 54, b.y + y * 54 - 3, 52, '#fff0b8', .5 * ni); glow(b.x + x * 26, b.y + y * 26 - 6, 22, '#fff0b8', .4 * ni);
}
export function paintGarage(o, g, R) {
  const on = o.id && powerOf(o) ? 1 : 0, x = o.x + o.w / 2, y = o.y + o.h / 2, busy = o.id && on && vehicles().some(b => infoOf(b).park === o.k && !isFull(b) && chargerFor(b) === o);
  const gas = o.k === 'gasbay' ? 1 : 0;
  const c = picture('hangar' + on + gas, () => hangarShapes({ on, gas }), 0, 66); g.drawImage(c, x - c.ox, y - c.oy);
  if (busy) for (let i = 0; i < 7; i++) if ((gm.clock * 5 + i | 0) % 3 === 0) { R(x - 21 + i * 6, y + 26, 4, 1, '#c0f090'); }
}
