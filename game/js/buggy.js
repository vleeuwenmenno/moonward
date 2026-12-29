// js/buggy.js - Little Moon Farm: the buggy for long trips, and the hangar that builds it, charges it and calls it back
// The building is 'garage' in the code: 'hangar' was once a room for the rover, and old saves can still hold that word.
// gm.S.buggy is null, or {x, y, dir, a: the way it points in radians, e: kWh, flat, items}. x and y are the middle of its underside.
// It is never solid, so it cannot lock anyone in. While someone drives, P.in is 'buggy' and it goes where P goes.
import { gm } from './state.js';
import { powerText } from './units.js';
import { useSign } from './flows.js';
import { meters } from './meter.js';
import { have, picture } from './model.js';
import { buggyShapes, hangarShapes } from './buggy-art.js';
import { $, LIM, clamp, mini, rectDist, rnd, setHTML } from './core.js';
import { ALL, ITEMN, bagCap, bagCells, daylight, ic, sunOn, usedCells } from './data.js';
import { sfx } from './audio.js';
import { BX, BY, T, freeNear, indoors, inLock, obj, unstick } from './world.js';
import { P, path, puff, rectOf, spend } from './sim.js';
import { save } from './save.js';
import { HINT, boxGrid, cap, float, handBar, hud, no, panel } from './ui.js';
import { timeText } from './time.js';

export const CAP = 10, TRUNK = 12, COST = { ironbar: 8, copperbar: 4, wafer: 4 }, TOW = 30, CHARGE = 6, DRIVE = 4.2;
const FAST = 165, SLOW = 34, CABIN = .2, SUN = .7; // units a second; kW
export const buggy = () => gm.S.buggy, driving = () => P.in === 'buggy' && !!gm.S.buggy;
export const buggyRect = (b = buggy()) => ({ x: b.x - 16, y: b.y - 10, w: 32, h: 20 });
export const garage = () => gm.S.objs.find(o => o.id === gm.garageId && o.k === 'garage');
// a flat battery gives no air either. It has to recover a little first, so it does not switch on and off all the time
export const cabinAir = () => driving() && !gm.S.buggy.flat;
export const secondsLeft = () => Math.floor(buggy().e / DRIVE * 60);

// a hangar where it stands close enough to charge
export const chargerFor = b => b && gm.S.objs.find(o => o.k === 'garage' && rectDist(o, b.x, b.y) <= 32);
// what charging asks of the network of that hangar, in kWh a second
export function chargeNeed() { const b = buggy(), o = b && b.e < CAP - 1e-6 && chargerFor(b); return o ? { id: 'g' + o.id, kw: CHARGE } : null; }
export function charge(kwh) { const b = buggy(); if (b) { b.e = clamp(b.e + kwh, 0, CAP); if (b.e >= .5) b.flat = 0; } }
export function sunCharge(dt) { if (buggy()) charge(SUN / 60 * sunOn(daylight()) * dt); }

export function climbIn() {
  const b = buggy(); P.in = 'buggy'; P.x = b.x; P.y = b.y; P.dir = b.dir; gm.buggyV = 0; unstick(P); sfx('door');
  float(b.flat ? 'The battery is empty' : 'Tap where to go, also on the map', P.x, P.y - 26, b.flat ? '#ffc2b0' : '#ffe08a');
}
export function climbOut() {
  const b = buggy(); if (!driving()) return; park(); P.in = null; gm.buggyV = 0; sfx('door');
  const to = freeNear(b.x, b.y + 20, (x, y) => !indoors(x, y) && Math.hypot(x - b.x, y - b.y) > 17, 14); if (to) [P.x, P.y] = to;
}
// what the buggy cannot do for you: only driving somewhere, its own trunk and the hangar go without stepping out
function onFoot(t) {
  const r = rectOf(t), x = r.x + r.w / 2, y = r.y + r.h / 2;
  if (indoors(x, y)) return gm.S.rooms.some(([a, b]) => rectDist({ x: BX + a * T, y: BY + b * T, w: T, h: T }, P.x, P.y) < 52);
  return !['go', 'bug', 'garage'].includes(t.k) && rectDist(r, P.x, P.y) <= 44;
}
const park = () => { const b = buggy(); b.x = P.x; b.y = P.y; b.dir = P.dir; };
// step out when the driver has to walk the rest
export function drive() { if (onFoot(P.cur)) { climbOut(); P.path = path(P.x, P.y, rectOf(P.cur)); P.legD = 1e9; } }
// speed builds up, and drops again close to the end. The end of a leg on a long way is no reason to slow down
export function driveSpeed(dt) {
  const b = buggy(), top = b.flat ? SLOW : FAST, left = rectDist(rectOf(P.cur), P.x, P.y);
  return gm.buggyV = Math.max(18, Math.min((gm.buggyV || 0) + dt * 190, top, 22 + left * 2.6));
}
export function rolling(dt) {
  const b = buggy(); gm.wheel = (gm.wheel || 0) + gm.buggyV * dt; gm.roll = (gm.roll || 0) + dt;
  if (!b.flat) use(DRIVE / 60 * dt);
  steer(b, dt);
  if (gm.roll > .11) { gm.roll = 0; puff(P.x - Math.cos(heading(b)) * 17, P.y - Math.sin(heading(b)) * 12 + 2, '#c8c1d5', gm.buggyV > 90 ? 3 : 1, -9); sfx('motor'); }
}
function use(kwh) {
  const b = buggy(); b.e = Math.max(0, b.e - kwh);
  if (!b.e && !b.flat) { b.flat = 1; float('Battery empty: no air, and only very slow', P.x, P.y - 28, '#ff9a90'); sfx('no'); }
}
export function buggyStep(dt) {
  if (P.in === 'buggy' && !buggy()) P.in = null;
  if (!driving()) return;
  park(); if (!buggy().flat) use(CABIN / 60 * dt);
  if (!P.path.length) gm.buggyV = 0;
}

// in front of the hangar, or the nearest free ground
function bay(o) { return freeNear(o.x + o.w / 2, o.y + o.h + 13, (x, y) => !indoors(x, y) && !inLock(x, y)) || [o.x + o.w / 2, o.y + o.h + 13]; }
const lacks = () => Object.keys(COST).some(k => (gm.S.bag[k] || 0) < COST[k]);
export function buggyCmd(k) {
  const o = garage(), b = buggy();
  if (k === 'out') { P.queue = []; P.cur = null; P.path = []; climbOut(); panel(null); save(); return; }
  if (k === 'trunk') { panel('trunk'); sfx('switch'); return; }
  if (!o) return;
  if (k === 'build' && !b && !lacks()) {
    for (const i in COST) gm.S.bag[i] -= COST[i];
    const [x, y] = bay(o); gm.S.buggy = { x, y, dir: 1, a: Math.PI / 2, e: CAP / 2, flat: 0, items: {} };
    sfx('buy'); puff(x, y, '#cfc8dc', 16, -20); float('Your buggy is ready', x, y - 24, '#c9f29b'); save(); hud();
  } else if (k === 'tow' && b && !driving() && !chargerFor(b)) {
    const c = Math.min(TOW, Math.floor(gm.S.cr)); gm.S.cr -= c; [b.x, b.y] = bay(o); b.a = Math.PI / 2; spend(c, b.x, b.y - 10);
    sfx('drop'); puff(b.x, b.y, '#cfc8dc', 12, -16); save(); hud();
  } else sfx('no');
}

const need = k => { const n = gm.S.bag[k] || 0; return `<div class="need ${n >= COST[k] ? 'ok' : 'no'}">${ic(k)}<div>${ITEMN[k]}</div><b>${n}/${COST[k]}</b></div>`; };
export const powerOf = o => gm.LINK.has('g' + o.id) ? !gm.lampsOff : gm.NETS.some(n => n.includes('g' + o.id) && n.some(i => { const q = obj(i); return q && (q.k === 'bat' || q.k === 'shelter') && q.e > .1; }));
export const chargeText = b => { const o = chargerFor(b); return b.e >= CAP - .01 ? 'Full' : !o ? 'Not at a hangar' : powerOf(o) ? 'Charging' : 'The hangar has no power'; };
export function garagePanel() {
  const b = buggy(), o = garage(); if (!o) return;
  if (!b) { setHTML($('garageinfo'), `<p>Put the parts in your backpack and build your buggy here. It drives more than twice as fast as you can run, carries its own air and has a trunk.</p>${Object.keys(COST).map(need).join('')}<button class="go" data-x="bug:build" ${lacks() ? 'disabled' : ''}>Build the buggy</button>`); return; }
  const here = chargerFor(b), c = Math.min(TOW, Math.floor(gm.S.cr));
  setHTML($('garageinfo'), `<div class="item"><div>Battery<small>${chargeText(b)}</small></div>${Math.round(b.e / CAP * 100)}%</div><div class="wide">${mini(b.e / CAP, '#9df08a')}</div><p>${b.flat ? 'Empty.' : `Enough for about ${timeText(secondsLeft())} of driving.`} Charging uses ${powerText(CHARGE)}.</p>${meters(useSign('g' + o.id))}` +
    (here ? '<p>The buggy is parked here. ' + (driving() ? 'Tap where you want to go.' : 'Tap it to climb in.') + '</p>' : driving() ? '' : `<p>The buggy is somewhere else. The map shows where.</p><button class="go" data-x="bug:tow">Bring it back${c ? ' ' + ic('coin') + ' ' + c : ''}</button>`));
}
export function trunkPanel() {
  const b = buggy(); if (!b) return;
  setHTML($('trunkinfo'), `${cap(`Trunk ${usedCells(b.items, 'trunk')}/${TRUNK}`)}${boxGrid('trunk')}${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(HINT)}`);
}
export function driveBar() {
  const b = buggy(), v = b.e / CAP;
  return `<span>${ic('buggy')} <b style="color:${b.flat || v < .2 ? '#ff9a90' : '#9df08a'}">${Math.round(v * 100)}%</b> ${b.flat ? 'No power, no air' : chargerFor(b) && v < .999 ? chargeText(b) : 'battery'}</span><button data-x="bug:trunk">Trunk</button><button data-x="bug:out">Get out</button>`;
}

// a save can hold anything; what makes no sense is left out
export function cleanBuggy(b) {
  if (!b || typeof b !== 'object' || ![b.x, b.y].every(v => Number.isFinite(v) && Math.abs(v) < LIM)) return null;
  const items = {}; for (const k in b.items || {}) if (ALL.includes(k) && Number.isSafeInteger(b.items[k]) && b.items[k] > 0) items[k] = b.items[k];
  return { x: b.x, y: b.y, dir: b.dir < 0 ? -1 : 1, e: clamp(Number.isFinite(b.e) ? b.e : 0, 0, CAP), flat: b.flat ? 1 : 0, items, ...(Number.isFinite(b.a) ? { a: b.a } : {}) };
}

// ---------- drawing ----------
// the way it points turns after the way it goes; there are 16 pictures around
const SIDES = 16, side = a => ((Math.round(a / (Math.PI * 2 / SIDES)) % SIDES) + SIDES) % SIDES;
export const heading = b => b.a ?? (b.dir < 0 ? Math.PI : 0);
function steer(b, dt) {
  const want = Math.atan2(P.hy || 0, P.hx || 0), d = Math.atan2(Math.sin(want - heading(b)), Math.cos(want - heading(b)));
  b.a = Math.atan2(Math.sin(heading(b) + clamp(d, -7 * dt, 7 * dt)), Math.cos(heading(b) + clamp(d, -7 * dt, 7 * dt)));
}
export function paintBuggy(g) {
  const b = buggy(), n = side(heading(b)), go = driving() && gm.buggyV > 20, o = { phase: Math.floor((gm.wheel || 0) / 1.1) & 3, driver: driving() ? 1 : 0, load: usedCells(b.items, 'trunk') ? 1 : 0, on: driving() && !b.flat ? 1 : 0, flat: b.flat ? 1 : 0 };
  // a new picture takes a moment on a phone: never two shortly after each other, the wheels stand still for that long
  const key = p => 'buggy' + n + p + o.driver + o.load + o.on + o.flat; if (!have(key(o.phase)) && gm.clock - (gm.baked ?? -9) < .12) o.phase = [0, 1, 2, 3].find(p => have(key(p))) ?? o.phase;
  if (!have(key(o.phase))) gm.baked = gm.clock;
  const c = picture(key(o.phase), () => buggyShapes(o), n * Math.PI * 2 / SIDES, 34); g.drawImage(c, Math.round(b.x) - c.ox, Math.round(b.y) - c.oy - (go && Math.sin(gm.wheel / 7) > .55 ? 1 : 0));
}
export function buggyLights(glow, ni) {
  for (const o of gm.S.objs) if (o.k === 'garage' && powerOf(o)) { glow(o.x + o.w / 2, o.y + o.h + 6, 40, '#ffd98a', .1 + .4 * ni); glow(o.x + 18, o.y - 19, 9, '#ff6a55', Math.sin(gm.clock * 3) > 0 ? .5 * ni : 0); }
  const b = buggy(); if (!b || b.flat || !driving()) return; const a = heading(b), x = Math.cos(a), y = Math.sin(a) * .7;
  glow(b.x + x * 54, b.y + y * 54 - 3, 52, '#fff0b8', .5 * ni); glow(b.x + x * 26, b.y + y * 26 - 6, 22, '#fff0b8', .4 * ni);
}
export function paintGarage(o, g, R) {
  const on = o.id && powerOf(o) ? 1 : 0, x = o.x + o.w / 2, y = o.y + o.h / 2, b = o.id && buggy(), busy = b && on && chargerFor(b) === o && b.e < CAP - .01;
  const c = picture('hangar' + on, () => hangarShapes({ on }), 0, 66); g.drawImage(c, x - c.ox, y - c.oy);
  if (busy) for (let i = 0; i < 7; i++) if ((gm.clock * 5 + i | 0) % 3 === 0) { R(x - 21 + i * 6, y + 26, 4, 1, '#c0f090'); }
}
