// js/farmcart.js - Little Moon Farm: the Farm rover ('farmcart') and its dock. It drives over the floor of the base, takes crops out of Automatic pickers and puts them in a chest beside its dock.
// One object in gm.S.objs is both: {k:'farmcart', x, y, w, h, items, itemList, cart}. x to h: the dock. items: the crops on board, crop -> how many, together at most CART_LOAD.
// cart: { x, y: the middle of the rover, h: heading 0 to 3 (east, south, west, north), do, to, t }.
// do: 'dock' (standing on the dock), 'go' (on its way to picker number to), 'load' (beside that picker) or 'home' (on its way back). t: seconds of work done on this stop, or waited on the dock.
// The way it drives is never saved: it is worked out from where the rover is, again after every change of the floor.
// Not to be confused with the old rover of before version 138: noRover() in save.js still removes its keys rover, seeder, hangar, auto and rv, so never use those here.
import { gm } from './state.js';
import { LIM, rectDist } from './core.js';
import { CROPS } from './data.js';
import { roomFor } from './belts.js';
import { capacities, isChest } from './chests.js';
import { bindCargo } from './machines.js';
import { atRest, isCart, isPicker } from './plots.js';
import { cellAt } from './rooms.js';
import { BX, BY, DX, DY, T, TL, blk, gxOf, gyOf, inLock, obj } from './world.js';

// load: crops in one trip. speed: units a second, half of what the astronaut walks. stop: powered seconds to load and also to unload. wait: how long it saves up for a full load. kw: only while it drives, loads or unloads. beside: the widest gap between dock and chest
export const CART_LOAD = 8, CART_SPEED = 24, CART_STOP = 2, CART_WAIT = 30, CART_KW = 3, CART_BESIDE = 8;
export const carts = () => gm.S.objs.filter(isCart);
export const currentCart = () => gm.S.objs.find(o => o.id === gm.xmId && isCart(o));
export const cartHome = o => o.cart.do === 'dock';

const sum = l => Object.values(l || {}).reduce((a, v) => a + Math.max(0, v || 0), 0);
export const cartLoad = o => sum(o.items);
const newCart = () => ({ x: 0, y: 0, h: 1, do: 'dock', to: null, t: 0 });
export const bindCart = o => { o.cart ??= newCart(); bindCargo(o); };
// something that is being moved still counts where it stood, until it is put down
const rest = o => atRest('g' + o.id, o);
const mid = r => [r.x + r.w / 2, r.y + r.h / 2];
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

// ---------- the chests beside the dock ----------
const gap = (a, b) => Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h, 0);
// the oldest chest first. r: the dock, also a ghost
export const chestsBeside = r => gm.S.objs.filter(c => isChest(c) && gap(r, rest(c)) <= CART_BESIDE);
// puts items in the chests as far as they fit, and says how many of each went in
function stow(boxes, items) {
  const put = {};
  for (const k in items) for (const b of boxes) {
    const n = Math.min(items[k] - (put[k] || 0), roomFor(b.items, b.cap, k));
    if (n > 0) { b.items[k] = (b.items[k] || 0) + n; put[k] = (put[k] || 0) + n; }
  }
  return put;
}
const boxesOf = (o, real) => chestsBeside(rest(o)).map(c => { c.items ??= {}; return { items: real ? c.items : { ...c.items }, cap: capacities[c.k] }; });
// what the rover would take from this picker now: only what is there, fits on board, and has room in a chest after what is on board already
function takes(o, p) {
  const boxes = boxesOf(o), out = {};
  let free = CART_LOAD - cartLoad(o);
  stow(boxes, o.items);
  for (const k in p.out) {
    const n = stow(boxes, { [k]: Math.min(free, Math.max(0, Math.floor(p.out[k] || 0))) })[k] || 0;
    if (n) { out[k] = n; free -= n; }
  }
  return out;
}

// ---------- the floor ----------
// Every cell of 8 units where the astronaut could stand too, indoors and not in the airlock. The rover drives from the middle of one cell to the middle of the next, never slantwise, so it cannot cut through a corner or a wall.
// While something is being moved the floor stays as it was: the ghost is not there yet. holdFloor() makes sure that this is the floor at the start of the move.
const ID = 65536, HALF = 32768, cell = (i, j) => (i + HALF) * ID + j + HALF, cellOf = (x, y) => cell(Math.floor(x / TL), Math.floor(y / TL));
const ij = c => [Math.floor(c / ID) - HALF, c % ID - HALF], middle = c => { const [i, j] = ij(c); return [i * TL + 4, j * TL + 4]; };
const around = c => DX.map((_, d) => c + DX[d] * ID + DY[d]);
let floor = { S: null, v: -1, cells: new Set(), ways: new Map() };
function look() {
  if (floor.S === gm.S && (floor.v === gm.gridV || gm.arr)) return;
  const cells = new Set();
  for (const [a, b] of gm.S.rooms) for (let y = BY + b * T + 4; y < BY + b * T + T; y += TL) for (let x = BX + a * T + 4; x < BX + a * T + T; x += TL)
    if (cellAt(x, y) === 2 && !inLock(x, y) && !blk(Math.floor(x / TL), Math.floor(y / TL))) cells.add(cellOf(x, y));
  floor = { S: gm.S, v: gm.gridV, cells, ways: new Map() };
}
// Called right before something is moved or unpacked. What was put down since the last step counts, or the rover would drive through it until the next move is over
export function holdFloor() { if (carts().length) look(); }
// The cells from which the rover reaches a picker, and those from which it can drive straight onto its dock
const beside = r => [...floor.cells].filter(c => rectDist(r, ...middle(c)) < 9);
const gates = r => beside(r).filter(c => { const [x, y] = middle(c); return x > r.x && x < r.x + r.w || y > r.y && y < r.y + r.h; });
// The way to something from everywhere: cell -> { d: how long, n: the next cell, or null when it is there }. A cell next to an obstacle counts double, so the rover keeps to the middle of a path when there is room
function waysTo(o) {
  let map = floor.ways.get(o.id);
  if (map) return map;
  floor.ways.set(o.id, map = new Map());
  const r = rest(o), todo = [(isCart(o) ? gates(r) : beside(r)).map(c => [c, null])];
  for (let d = 0; d < todo.length; d++) for (const [c, n] of todo[d] || []) {
    if (map.has(c)) continue;
    map.set(c, { d, n });
    const next = around(c), e = d + (next.every(q => floor.cells.has(q)) ? 1 : 2);
    for (const q of next) if (floor.cells.has(q) && !map.has(q)) (todo[e] ??= []).push([q, c]);
  }
  return map;
}
// Is the rover on its dock? A dock stands on steps of 4 and the cells are 8 wide, so a cell that the dock makes solid can stick out 4 units in the north or west. That rim belongs to the dock too.
// Only a cell on open floor whose middle is under the dock itself, as in mark() of world.js: never one that a wall or another thing makes solid
function onDock(o) {
  const r = rest(o), { x, y } = o.cart;
  if (inside(r, x, y)) return true;
  const c = cellOf(x, y), [u, v] = middle(c);
  return u >= r.x && u < r.x + r.w && v >= r.y && v < r.y + r.h && !floor.cells.has(c) && cellAt(u, v) === 2;
}
// the cell where the way to something starts: under the rover, or the best way off its dock
function startOf(o, ways) {
  if (!onDock(o)) { const c = cellOf(o.cart.x, o.cart.y); return ways.has(c) ? c : null; }
  let best = null;
  for (const c of gates(rest(o))) if (ways.has(c) && (best === null || ways.get(c).d < ways.get(best).d)) best = c;
  return best;
}
// from the middle of the dock to a cell beside it, with a square corner on the dock itself
function ramp(r, c) { const [x, y] = middle(c), [u, v] = mid(r); return y > r.y && y < r.y + r.h ? [[u, v], [u, y]] : [[u, v], [x, v]]; }
// the points the rover still passes, or null without a way. Worked out once for each leg
const legs = new WeakMap();
function wayOf(o, goal) {
  const was = legs.get(o);
  if (was && was.floor === floor && was.goal === goal) return was.l;
  let l = null;
  const home = goal === o, r = rest(o);
  if (home && onDock(o)) l = [mid(r)];
  else {
    const ways = waysTo(goal);
    let c = startOf(o, ways);
    if (c !== null) {
      l = onDock(o) ? ramp(r, c) : [];
      for (; c !== null; c = ways.get(c).n) { l.push(middle(c)); if (home && !ways.get(c).n) l.push(...ramp(r, c).reverse()); }
    }
  }
  legs.set(o, { floor, goal, l });
  return l;
}
// Something was put down on top of the rover, or a round wall took its floor back after a window, an airlock or the room next door went: it is pushed aside, as the astronaut is, but never through a wall. False when there is no free floor there
function pushAside(o) {
  const c = o.cart, from = cellOf(c.x, c.y);
  if (cartHome(o) || onDock(o) || floor.cells.has(from)) return true;
  // in the wall: only to floor in the same square of the room grid, which no wall divides
  const wall = cellAt(c.x, c.y) !== 2, gx = gxOf(c.x), gy = gyOf(c.y), open = (x, y) => wall ? gxOf(x) === gx && gyOf(y) === gy : cellAt(x, y) === 2;
  const seen = new Set([from]);
  for (const q of seen) {
    if (floor.cells.has(q)) { [c.x, c.y] = middle(q); legs.delete(o); return true; }
    for (const n of around(q)) if (open(...middle(n))) seen.add(n);
  }
  // not in the base at all: only in a damaged save. The dock is the one place that is always there
  if (wall) Object.assign(c, newCart());
  return wall;
}
// is the rover on the floor of this piece of the base now?
export const cartIn = box => carts().some(o => o.cart && !cartHome(o) && inside(box, o.cart.x, o.cart.y));

// ---------- what to do ----------
// how much of a picker other rovers are already on their way for
const claimed = (o, p) => carts().reduce((a, q) => a + (q !== o && ['go', 'load'].includes(q.cart?.do) && q.cart.to === p.id ? CART_LOAD - cartLoad(q) : 0), 0);
// the picker with the most waiting crops this rover can bring to its chest, the closest one when that is equal. all: what waits for it everywhere
function choose(o) {
  let best = null, all = 0, full = false, shut = false;
  for (const p of gm.S.objs) if (isPicker(p)) {
    const n = sum(p.out) - claimed(o, p);
    if (n < 1) continue;
    if (!sum(takes(o, p))) { full = true; continue; }
    const ways = waysTo(p), c = startOf(o, ways);
    if (c === null) { shut = true; continue; }
    const d = ways.get(c).d;
    all += n;
    if (!best || n > best.n || n === best.n && d < best.d) best = { p, n, d };
  }
  return { p: best?.p, all, why: full ? 'full' : shut ? 'way' : '' };
}
// What the rover does now, without any time passing: { act, why }. act: 'drive', 'load' and 'unload' take power; 'wait' saves up for a full load; null does nothing.
// why: 'chest' (none beside the dock), 'full' (no room in it) or 'way' (it cannot get there)
function decide(o) {
  const c = o.cart;
  if (!pushAside(o)) return { act: null, why: 'way' };
  if (c.do === 'load') {
    const p = pickerOf(c.to);
    if (!p || !sum(takes(o, p))) leave(c, 'home');
    else if (rectDist(rest(p), c.x, c.y) >= 9) leave(c, 'go', p.id);
    else return { act: 'load' };
  }
  if (c.do === 'go') {
    const p = pickerOf(c.to);
    if (p && sum(takes(o, p)) && wayOf(o, p)) return { act: 'drive' };
    leave(c, 'home'); // a hatch, the player or another rover was first, the chest is full or the way is shut
  }
  if (c.do === 'home') return wayOf(o, o) ? { act: 'drive' } : { act: null, why: 'way' };
  [c.x, c.y] = mid(rest(o));
  const boxes = boxesOf(o), none = boxes.length ? '' : 'chest';
  if (cartLoad(o)) { if (sum(stow(boxes, o.items))) return { act: 'unload' }; c.t = 0; return { act: null, why: none || 'full' }; }
  const { p, all, why } = none ? {} : choose(o);
  if (!p) { c.t = 0; return { act: null, why: none || why }; }
  if (all < CART_LOAD && c.t < CART_WAIT - 1e-9) return { act: 'wait' };
  leave(c, 'go', p.id);
  return { act: 'drive' };
}
const pickerOf = id => { const p = obj('g' + id); return isPicker(p) ? p : null; };
function leave(c, what, to = null) { c.do = what; c.to = to; c.t = 0; }

// Moves items in one go, so a crop is always in exactly one place
function move(from, to, items) {
  for (const k in items) { from[k] -= items[k]; if (from[k] <= 0) delete from[k]; if (to) to[k] = (to[k] || 0) + items[k]; }
}
// does act for at most dt seconds and gives back the time that is left
function work(o, act, dt) {
  const c = o.cart;
  if (act === 'drive') {
    const l = wayOf(o, c.do === 'home' ? o : pickerOf(c.to));
    let left = dt * CART_SPEED;
    while (l.length && left > 0) {
      const [x, y] = l[0], u = x - c.x, v = y - c.y, d = Math.hypot(u, v);
      if (d > 1e-6) c.h = Math.abs(u) >= Math.abs(v) ? u > 0 ? 0 : 2 : v > 0 ? 1 : 3;
      if (d > left) { c.x += u / d * left; c.y += v / d * left; left = 0; } else { c.x = x; c.y = y; left -= d; l.shift(); }
    }
    if (l.length) return 0;
    legs.delete(o);
    leave(c, c.do === 'home' ? 'dock' : 'load', c.do === 'home' ? null : c.to);
    return left / CART_SPEED;
  }
  const need = act === 'wait' ? CART_WAIT : CART_STOP, n = Math.min(dt, Math.max(0, need - c.t));
  c.t += n;
  if (act === 'wait' || c.t < need - 1e-9) return dt - n;
  if (act === 'unload') { move(o.items, null, stow(boxesOf(o, true), o.items)); c.t = 0; return dt - n; }
  const p = pickerOf(c.to);
  move(p.out, o.items, takes(o, p));
  const more = cartLoad(o) < CART_LOAD && choose(o).p;
  leave(c, more ? 'go' : 'home', more ? more.id : null);
  return dt - n;
}

// What every rover does now. Gives back how many of them ask for power
let plan = new Map();
const BUSY = ['drive', 'load', 'unload'];
export function planCarts() {
  plan = new Map();
  const all = carts();
  if (!all.length) return 0;
  look();
  for (const o of all) { bindCart(o); plan.set(o, decide(o)); }
  return [...plan.values()].filter(p => BUSY.includes(p.act)).length;
}
// dt: working time, so already slowed down by a lack of power. One step can hold the end of one job and the start of the next, so long steps while the player is away do as much as short ones
export function tickCarts(dt) {
  for (const [o, now] of plan) {
    let left = dt, p = now;
    for (let i = 0; i < 20 && p.act && left > 1e-9; i++) { left = work(o, p.act, left); p = decide(o); }
    plan.set(o, p);
  }
}

// for the picture, the menu and the window
export function cartState(o) {
  const { act = null, why = '' } = plan.get(o) || {}, blackout = !!gm.lampsOff, on = !blackout && gm.pace > 0;
  return { act, why, blackout, active: BUSY.includes(act) && on, moving: act === 'drive' && on, blocked: !!why, docked: !o.cart || cartHome(o), progress: act === 'load' || act === 'unload' ? Math.min(1, o.cart.t / CART_STOP) : 0 };
}
export function cartText(o) {
  const s = cartState(o), n = cartLoad(o);
  return s.blackout ? 'No power' : s.why === 'chest' ? 'Place a chest beside the dock' : s.why === 'full' ? 'The chest is full' : s.why === 'way' ? 'The way is blocked'
    : s.act === 'unload' ? 'Unloading' : s.act === 'load' ? 'Loading' : s.act === 'wait' ? 'Waiting for a full load' : s.act === 'drive' ? o.cart.do === 'home' ? n ? 'Bringing the crops back' : 'Driving back' : 'Driving to a picker' : 'Waiting for crops';
}
// '3 lettuce, 1 potato'
export const cargoText = o => Object.keys(o.items || {}).filter(k => o.items[k] > 0).map(k => `${o.items[k]} ${CROPS[k].n.toLowerCase()}`).join(', ');
export const HUE = { lettuce: '#86cf62', potato: '#d9a968', strawberry: '#ff7d78', herbs: '#a8f0d4', carrot: '#ff9a3d', tomato: '#ef6f5b', grapes: '#b48cff', wheat: '#e6bf5c', apple: '#d8434e' };
// one colour for each crop on board, for the picture
export const cargoHues = o => Object.keys(o.items || {}).flatMap(k => Array(Math.max(0, o.items[k])).fill(HUE[k] || '#ffe08a')).slice(0, CART_LOAD);

// A damaged save: only whole crops, no more than fit on board, and a rover that stands somewhere. Whether that is a place on the floor is seen when the farm is there, in pushAside()
export function cleanCarts(things) {
  for (const o of things) if (isCart(o)) {
    [o.w, o.h] = [16, 16];
    const was = o.items && typeof o.items === 'object' && !Array.isArray(o.items) ? o.items : {}, c = o.cart && typeof o.cart === 'object' ? o.cart : {};
    o.items = {};
    for (const k of Object.keys(was)) {
      const n = Object.hasOwn(CROPS, k) && Number.isFinite(was[k]) ? Math.min(Math.floor(was[k]), CART_LOAD - cartLoad(o)) : 0;
      if (n > 0) o.items[k] = n;
    }
    o.itemList = Array.isArray(o.itemList) ? o.itemList.filter(s => s && typeof s === 'object' && Object.hasOwn(o.items, s.k)) : [];
    const there = ['go', 'load', 'home'].includes(c.do) && [c.x, c.y].every(v => Number.isFinite(v) && Math.abs(v) < LIM);
    o.cart = !there ? { ...newCart(), t: c.do === 'dock' && Number.isFinite(c.t) ? Math.max(0, Math.min(CART_WAIT, c.t)) : 0 }
      : { x: c.x, y: c.y, h: [0, 1, 2, 3].includes(c.h) ? c.h : 1, do: c.do, to: Number.isSafeInteger(c.to) ? c.to : null, t: Number.isFinite(c.t) ? Math.max(0, Math.min(CART_STOP, c.t)) : 0 };
  }
}
