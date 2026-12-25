// js/buggy.js - Little Moon Farm: the buggy for long trips, and the hangar that builds it, charges it and calls it back
// The building is 'garage' in the code: 'hangar' was already the room that makes the rover faster (the rover bay).
// gm.S.buggy is null, or {x, y, dir, e: kWh, flat, items}. x and y are the middle of its underside, like those of the rover.
// It is never solid, so it cannot lock anyone in. While someone drives, P.in is 'buggy' and it goes where P goes.
import { gm } from './state.js';
import { $, LIM, clamp, mini, rectDist, rnd, setHTML } from './core.js';
import { ALL, ITEMN, bagCap, bagCells, daylight, ic, sunOn, usedCells } from './data.js';
import { sfx } from './audio.js';
import { BX, BY, T, freeNear, indoors, inLock, obj, unstick } from './world.js';
import { P, path, puff, rectOf, spend } from './sim.js';
import { save } from './save.js';
import { HINT, boxGrid, cap, float, handBar, hud, no, panel } from './ui.js';

export const CAP = 10, TRUNK = 12, COST = { ironbar: 8, copperbar: 4, wafer: 4 }, TOW = 30, CHARGE = 6, DRIVE = 4.2;
const FAST = 165, SLOW = 34, CABIN = .2, SUN = .7; // units a second; kW
export const buggy = () => gm.S.buggy, driving = () => P.in === 'buggy' && !!gm.S.buggy;
export const buggyRect = (b = buggy()) => ({ x: b.x - 13, y: b.y - 9, w: 26, h: 10 });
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
  const to = freeNear(b.x, b.y + 9, (x, y) => !indoors(x, y) && Math.hypot(x - b.x, y - b.y) > 8, 12); if (to) [P.x, P.y] = to;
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
  if (gm.roll > .11) { gm.roll = 0; puff(P.x - P.dir * 11, P.y, '#c8c1d5', gm.buggyV > 90 ? 3 : 1, -9); sfx('motor'); }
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
function bay(o) { return freeNear(o.x + o.w / 2, o.y + o.h + 9, (x, y) => !indoors(x, y) && !inLock(x, y)) || [o.x + o.w / 2, o.y + o.h + 9]; }
const lacks = () => Object.keys(COST).some(k => (gm.S.bag[k] || 0) < COST[k]);
export function buggyCmd(k) {
  const o = garage(), b = buggy();
  if (k === 'out') { P.queue = []; P.cur = null; P.path = []; climbOut(); panel(null); save(); return; }
  if (k === 'trunk') { panel('trunk'); sfx('switch'); return; }
  if (!o) return;
  if (k === 'build' && !b && !lacks()) {
    for (const i in COST) gm.S.bag[i] -= COST[i];
    const [x, y] = bay(o); gm.S.buggy = { x, y, dir: 1, e: CAP / 2, flat: 0, items: {} };
    sfx('buy'); puff(x, y, '#cfc8dc', 16, -20); float('Your buggy is ready', x, y - 24, '#c9f29b'); save(); hud();
  } else if (k === 'tow' && b && !driving() && !chargerFor(b)) {
    const c = Math.min(TOW, Math.floor(gm.S.cr)); gm.S.cr -= c; [b.x, b.y] = bay(o); spend(c, b.x, b.y - 10);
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
  setHTML($('garageinfo'), `<div class="item"><div>Battery<small>${chargeText(b)}</small></div>${Math.round(b.e / CAP * 100)}%</div><div class="wide">${mini(b.e / CAP, '#9df08a')}</div><p>${b.flat ? 'Empty.' : `Enough for about ${secondsLeft()} seconds of driving.`} Charging uses ${CHARGE} kW.</p>` +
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
  return { x: b.x, y: b.y, dir: b.dir < 0 ? -1 : 1, e: clamp(Number.isFinite(b.e) ? b.e : 0, 0, CAP), flat: b.flat ? 1 : 0, items };
}

// ---------- drawing ----------
export function paintBuggy(R) {
  const b = buggy(), x = Math.round(b.x), y = Math.round(b.y), d = b.dir, go = driving() && gm.buggyV > 20, hop = go && Math.sin(gm.wheel / 7) > .55 ? -1 : 0;
  // mirrored when it drives to the left: u runs from the back to the front
  const D = (u, v, w, h, c) => R(d > 0 ? x + u : x - u - w, y + v, w, h, c), t = hop;
  R(x - 15, y - 1, 30, 3, '#1d183055');
  D(-13, -12 + t, 1, 1, '#6d6886'); D(-13, -24 + t, 1, 13, '#8b85a1'); D(-14, -25 + t, 3, 2, b.flat ? '#6d6886' : '#ff8a80'); // aerial
  D(-13, -13 + t, 11, 6, '#7a4f35'); D(-13, -13 + t, 11, 1, '#c08a57'); D(-12, -11 + t, 9, 1, '#5f3c29'); // trunk
  if (usedCells(b.items, 'trunk')) { D(-12, -16 + t, 5, 3, '#a9b5d8'); D(-7, -15 + t, 4, 2, '#e3a454'); }
  D(-13, -7 + t, 27, 3, '#c9622f'); D(-13, -7 + t, 27, 1, '#ff9a5a'); D(9, -10 + t, 5, 3, '#c9622f'); D(9, -10 + t, 5, 1, '#ff9a5a'); // frame and nose
  D(13, -9 + t, 2, 2, driving() && !b.flat ? '#fff3b0' : '#c5bfd2'); // lamp
  D(-1, -15 + t, 2, 8, '#46415e'); D(-1, -9 + t, 7, 2, '#5b5570'); // seat
  if (driving()) {
    D(0, -16 + t, 6, 8, '#f0f1f7'); D(0, -10 + t, 7, 2, '#c4cbdc'); D(0, -12 + t, 6, 1, '#ef8f53'); D(4, -14 + t, 4, 2, '#dfe2ee');
    D(-1, -24 + t, 9, 8, '#f0f1f7'); D(0, -25 + t, 7, 1, '#ffffff'); D(2, -23 + t, 6, 5, '#33507f'); D(6, -22 + t, 1, 1, '#a8e3ff');
  }
  D(8, -14 + t, 1, 5, '#8993aa'); D(6, -14 + t, 3, 1, '#c5bfd2'); // wheel to steer
  for (const u of [-13, 5]) { // the wheels turn with the way it has gone
    D(u + 1, -7, 6, 8, '#2d2a3d'); D(u, -6, 8, 6, '#2d2a3d'); D(u + 2, -5, 4, 4, '#898199'); D(u + 3, -4, 2, 2, '#d5d8e5');
    const s = Math.floor((gm.wheel || 0) / 3) % 4; D(u + [1, 5, 5, 1][s], [-6, -6, -2, -2][s], 2, 2, '#6d6886');
  }
}
export function buggyLights(glow, ni) {
  const b = buggy(); if (!b || b.flat) return;
  if (driving()) { glow(b.x + b.dir * 46, b.y - 4, 52, '#fff0b8', .5 * ni); glow(b.x + b.dir * 20, b.y - 5, 22, '#fff0b8', .4 * ni); }
}
export function paintGarage(o, R) {
  const { x, y, w, h } = o, on = o.id && powerOf(o), t = y - 16, b = o.id && buggy(), busy = b && chargerFor(b) === o && b.e < CAP - .01 && on;
  R(x - 1, y + h - 1, w + 4, 2, '#1d183055');
  // the plate in front, where the buggy charges
  R(x + 5, y + h, w - 10, 14, '#4b4660'); R(x + 5, y + h, w - 10, 1, '#5f5976'); R(x + 5, y + h + 13, w - 10, 1, '#353047');
  for (let i = x + 7; i < x + w - 9; i += 6) R(i, y + h + 11, 3, 1, busy && (gm.clock * 5 + i / 6 | 0) % 3 === 0 ? '#9df08a' : '#e3a454');
  // walls with an arched roof
  R(x, t + 7, w, h + 9, '#5d6b9a'); R(x, t + 7, 2, h + 9, '#8993aa'); R(x + w - 2, t + 7, 2, h + 9, '#46507a');
  R(x + 2, t + 4, w - 4, 4, '#a9b5d8'); R(x + 5, t + 1, w - 10, 3, '#c5cddb'); R(x + 10, t - 1, w - 20, 2, '#e4e8f2'); R(x + 2, t + 7, w - 4, 1, '#7f8cb8');
  for (let i = x + 9; i < x + w - 6; i += 9) R(i, t + 1, 1, 7, '#8993aa');
  // the open door
  R(x + 6, t + 11, w - 12, h + 5, '#2b2640'); R(x + 6, t + 11, w - 12, 2, '#1d1830'); R(x + 5, t + 10, w - 10, 1, '#efc078');
  for (let i = x + 8; i < x + w - 9; i += 8) R(i, t + 13, 4, 1, on ? '#ffe9a8' : '#46415e');
  R(x + 9, y + h - 7, 7, 5, '#7a4f35'); R(x + 9, y + h - 7, 7, 1, '#c08a57'); R(x + w - 15, y + h - 9, 5, 7, '#46507a'); R(x + w - 14, y + h - 8, 3, 2, busy ? '#9df08a' : '#8fdcf2');
  R(x + w - 5, t + 9, 2, 2, on ? '#8bd66f' : '#ef6f5b');
}
