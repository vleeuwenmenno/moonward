// js/buggy.js - Little Moon Farm: driving, and the hangar that builds a vehicle, charges it and calls it back. The kinds and the list are in vehicles.js.
// The building is 'garage' in the code: 'hangar' was once a room for the rover, and old saves can still hold that word.
// While someone drives, P.in is 'buggy' and that vehicle goes where P goes.
import { gm } from './state.js';
import { powerText } from './units.js';
import { useSign } from './flows.js';
import { meters } from './meter.js';
import { have, picture } from './model.js';
import { buggyShapes, hangarShapes } from './buggy-art.js';
import { $, clamp, mini, over, rectDist, rnd, setHTML } from './core.js';
import { ITEMN, bagCap, bagCells, daylight, ic, sunOn, usedCells } from './data.js';
import { sfx } from './audio.js';
import { BX, BY, T, freeNear, indoors, inLock, obj, unstick } from './world.js';
import { P, path, puff, rectOf, spend } from './sim.js';
import { save } from './save.js';
import { HINT, boxGrid, cap, float, handBar, hud, no, panel } from './ui.js';
import { timeText } from './time.js';
import { VEHICLES, addVehicle, carRect, driven, infoOf, isPark, kindsAt, ofKind, trunkCar, vehicles } from './vehicles.js';

export const driving = () => !!driven();
export const garage = () => gm.S.objs.find(o => o.id === gm.garageId && isPark(o));
// a flat battery gives no air either. It has to recover a little first, so it does not switch on and off all the time
export const cabinAir = () => driving() && !driven().flat;
export const secondsLeft = (v = driven()) => Math.floor(v.e / infoOf(v).kw * 60);

// a building of its own kind where it stands close enough to fill up
export const chargerFor = v => v && gm.S.objs.find(o => o.k === infoOf(v).park && rectDist(o, v.x, v.y) <= 32);
// what charging asks of the network of that hangar, in kWh a second
export function chargeNeed() { const v = ofKind('buggy'), o = v && v.e < infoOf(v).cap - 1e-6 && chargerFor(v); return o ? { id: 'g' + o.id, kw: infoOf(v).charge } : null; }
export function charge(kwh, v = ofKind('buggy')) { if (v) { v.e = clamp(v.e + kwh, 0, infoOf(v).cap); if (v.e >= .05 * infoOf(v).cap) v.flat = 0; } }
export function sunCharge(dt) { for (const v of vehicles()) if (infoOf(v).sun) charge(infoOf(v).sun / 60 * sunOn(daylight()) * dt, v); }

export function climbIn(v) {
  if (driving()) park();
  P.in = 'buggy'; P.car = v.id; P.x = v.x; P.y = v.y; P.dir = v.dir; gm.buggyV = 0; unstick(P); sfx('door');
  float(v.flat ? 'The battery is empty' : 'Tap where to go, also on the map', P.x, P.y - 26, v.flat ? '#ffc2b0' : '#ffe08a');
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
  if (!b.flat) use(infoOf(b).kw / 60 * dt);
  steer(b, dt);
  if (gm.roll > .11) { gm.roll = 0; puff(P.x - Math.cos(heading(b)) * 17, P.y - Math.sin(heading(b)) * 12 + 2, '#c8c1d5', gm.buggyV > 90 ? 3 : 1, -9); sfx('motor'); }
}
function use(n) {
  const b = driven(); b.e = Math.max(0, b.e - n);
  if (!b.e && !b.flat) { b.flat = 1; float('Battery empty: no air, and only very slow', P.x, P.y - 28, '#ff9a90'); sfx('no'); }
}
export function buggyStep(dt) {
  if (P.in === 'buggy' && !driving()) P.in = null;
  const b = driven(); if (!b) return;
  P.car = b.id; park(); if (!b.flat) use(infoOf(b).cabin / 60 * dt);
  if (!P.path.length) gm.buggyV = 0;
}

// in front of its hangar, or the nearest free ground. A place where another vehicle stands only when there is no other
function bay(o, v) {
  const x = o.x + o.w / 2, y = o.y + o.h + 13, ok = (x, y) => !indoors(x, y) && !inLock(x, y), others = vehicles().filter(q => q !== v);
  return (others.length && freeNear(x, y, (x, y) => ok(x, y) && others.every(q => !over(carRect(q), { x: x - 18, y: y - 12, w: 36, h: 24 })))) || freeNear(x, y, ok) || [x, y];
}
const lacks = cost => Object.keys(cost).some(k => (gm.S.bag[k] || 0) < cost[k]);
export function buggyCmd(cmd) {
  const [k, kind] = cmd.split('-'), o = garage();
  if (k === 'out') { P.queue = []; P.cur = null; P.path = []; climbOut(); panel(null); save(); return; }
  if (k === 'trunk') { panel('trunk'); sfx('switch'); return; }
  if (!o || !kindsAt(o.k).includes(kind)) return;
  const d = VEHICLES[kind], v = ofKind(kind);
  if (k === 'build' && !v && !lacks(d.cost)) {
    for (const i in d.cost) gm.S.bag[i] -= d.cost[i];
    const [x, y] = bay(o); addVehicle(kind, x, y);
    sfx('buy'); puff(x, y, '#cfc8dc', 16, -20); float(`Your ${d.n} is ready`, x, y - 24, '#c9f29b'); save(); hud();
  } else if (k === 'tow' && v && v !== driven() && !chargerFor(v)) {
    const c = Math.min(d.tow, Math.floor(gm.S.cr)); gm.S.cr -= c; [v.x, v.y] = bay(o, v); v.a = Math.PI / 2; spend(c, v.x, v.y - 10);
    sfx('drop'); puff(v.x, v.y, '#cfc8dc', 12, -16); save(); hud();
  } else sfx('no');
}

const need = (cost, k) => { const n = gm.S.bag[k] || 0; return `<div class="need ${n >= cost[k] ? 'ok' : 'no'}">${ic(k)}<div>${ITEMN[k]}</div><b>${n}/${cost[k]}</b></div>`; };
export const powerOf = o => gm.LINK.has('g' + o.id) ? !gm.lampsOff : gm.NETS.some(n => n.includes('g' + o.id) && n.some(i => { const q = obj(i); return q && (q.k === 'bat' || q.k === 'shelter') && q.e > .1; }));
const isFull = v => v.e >= infoOf(v).cap * .999;
export const chargeText = v => { const o = chargerFor(v); return isFull(v) ? 'Full' : !o ? 'Not at a hangar' : powerOf(o) ? 'Charging' : 'The hangar has no power'; };
export function garagePanel() {
  const o = garage(); if (o) setHTML($('garageinfo'), kindsAt(o.k).map(k => partOf(k, o)).join(''));
}
// everything about one vehicle in the window of its hangar
function partOf(k, o) {
  const d = VEHICLES[k], v = ofKind(k);
  if (!v) return `<p>Put the parts in your backpack and build your buggy here. It drives more than twice as fast as you can run, carries its own air and has a trunk.</p>${Object.keys(d.cost).map(i => need(d.cost, i)).join('')}<button class="go" data-x="bug:build-${k}" ${lacks(d.cost) ? 'disabled' : ''}>Build the ${d.n}</button>`;
  const here = chargerFor(v), c = Math.min(d.tow, Math.floor(gm.S.cr)), me = driven() === v;
  return `<div class="item"><div>Battery<small>${chargeText(v)}</small></div>${Math.round(v.e / d.cap * 100)}%</div><div class="wide">${mini(v.e / d.cap, '#9df08a')}</div><p>${v.flat ? 'Empty.' : `Enough for about ${timeText(secondsLeft(v))} of driving.`} Charging uses ${powerText(d.charge)}.</p>${meters(useSign('g' + o.id))}` +
    (here ? `<p>The ${d.n} is parked here. ` + (me ? 'Tap where you want to go.' : 'Tap it to climb in.') + '</p>' : me ? '' : `<p>The ${d.n} is somewhere else. The map shows where.</p><button class="go" data-x="bug:tow-${k}">Bring it back${c ? ' ' + ic('coin') + ' ' + c : ''}</button>`);
}
export function trunkPanel() {
  const v = trunkCar(); if (!v) return;
  setHTML($('trunkinfo'), `${cap(`Trunk ${usedCells(v.items, 'trunk')}/${infoOf(v).trunk}`)}${boxGrid('trunk')}${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(HINT)}`);
}
export function driveBar() {
  const v = driven(), p = v.e / infoOf(v).cap;
  return `<span>${ic(v.k)} <b style="color:${v.flat || p < .2 ? '#ff9a90' : '#9df08a'}">${Math.round(p * 100)}%</b> ${v.flat ? 'No power, no air' : chargerFor(v) && p < .999 ? chargeText(v) : 'battery'}</span><button data-x="bug:trunk">Trunk</button><button data-x="bug:out">Get out</button>`;
}
export const carTip = v => `${driven() === v ? 'Open the trunk' : 'Climb into the ' + infoOf(v).n}, battery ${Math.round(v.e / infoOf(v).cap * 100)}%`;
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
const LOOK = { buggy: buggyShapes };
export function paintVehicle(b, g) {
  const me = driven() === b, n = side(heading(b)), go = me && gm.buggyV > 20, o = { phase: me || trunkCar() === b ? Math.floor((gm.wheel || 0) / 1.1) & 3 : 0, driver: me ? 1 : 0, load: usedCells(b.items, 'trunk') ? 1 : 0, on: me && !b.flat ? 1 : 0, flat: b.flat ? 1 : 0 };
  // a new picture takes a moment on a phone: never two shortly after each other, the wheels stand still for that long
  const key = p => b.k + n + p + o.driver + o.load + o.on + o.flat; if (!have(key(o.phase)) && gm.clock - (gm.baked ?? -9) < .12) o.phase = [0, 1, 2, 3].find(p => have(key(p))) ?? o.phase;
  if (!have(key(o.phase))) gm.baked = gm.clock;
  const c = picture(key(o.phase), () => LOOK[b.k](o), n * Math.PI * 2 / SIDES, 34); g.drawImage(c, Math.round(b.x) - c.ox, Math.round(b.y) - c.oy - (go && Math.sin(gm.wheel / 7) > .55 ? 1 : 0));
}
export function buggyLights(glow, ni) {
  for (const o of gm.S.objs) if (o.k === 'garage' && powerOf(o)) { glow(o.x + o.w / 2, o.y + o.h + 6, 40, '#ffd98a', .1 + .4 * ni); glow(o.x + 18, o.y - 19, 9, '#ff6a55', Math.sin(gm.clock * 3) > 0 ? .5 * ni : 0); }
  const b = driven(); if (!b || b.flat) return; const a = heading(b), x = Math.cos(a), y = Math.sin(a) * .7;
  glow(b.x + x * 54, b.y + y * 54 - 3, 52, '#fff0b8', .5 * ni); glow(b.x + x * 26, b.y + y * 26 - 6, 22, '#fff0b8', .4 * ni);
}
export function paintGarage(o, g, R) {
  const on = o.id && powerOf(o) ? 1 : 0, x = o.x + o.w / 2, y = o.y + o.h / 2, b = o.id && ofKind('buggy'), busy = b && on && chargerFor(b) === o && !isFull(b);
  const c = picture('hangar' + on, () => hangarShapes({ on }), 0, 66); g.drawImage(c, x - c.ox, y - c.oy);
  if (busy) for (let i = 0; i < 7; i++) if ((gm.clock * 5 + i | 0) % 3 === 0) { R(x - 21 + i * 6, y + 26, 4, 1, '#c0f090'); }
}
