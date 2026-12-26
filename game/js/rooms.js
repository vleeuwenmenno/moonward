// js/rooms.js - Little Moon Farm: the shapes of rooms and tubes, how they join, and which ground they cover
// Every room takes one square of the 56 unit grid. gm.S.rooms holds [gx, gy, kind, turn, floor]; the last three can be missing (a plain square room).
// gm.SH keeps a worked out shape for each square, made again by remap(). Nothing in it is saved.
import { gm } from './state.js';
import { BX, BY, DX, DY, T } from './world.js';
import { FLOORS } from './floors.js';

// sides are numbered like belts: 0 east, 1 south, 2 west, 3 north. A side is 'w' (wide open to a neighbour that is also wide),
// 'n' (narrow: a doorway of three path cells) or closed. Written for turn 0; a turn is a quarter clockwise.
export const KINDS = {
  room: { item: 'room', name: 'Square room', sides: 'wwww', q: 14, turns: 1 },
  green: { item: 'green', name: 'Greenhouse room', sides: 'wwww', q: 14, turns: 1 },
  soft: { item: 'room', name: 'Rounded room', sides: 'wwww', q: 26, turns: 1 },
  half: { item: 'room', name: 'Half round room', sides: 'nwnn', q: 14, turns: 4 },
  dome: { item: 'room', name: 'Round room', sides: 'nnnn', q: 28, turns: 1 },
  tube: { item: 'tube', name: 'Straight tube', sides: 'n.n.', turns: 2 },
  bend: { item: 'tube', name: 'Tube corner', sides: 'nn..', turns: 4 },
  arc: { item: 'tube', name: 'Round tube bend', sides: 'nn..', turns: 4 },
  tee: { item: 'tube', name: 'Tube T piece', sides: 'nnn.', turns: 4 },
  cross: { item: 'tube', name: 'Tube crossing', sides: 'nnnn', turns: 1 },
};
// the glass versions have the form of a plain piece, and beds grow in them as in a greenhouse
for (const [k, form, item, name] of [['gdome', 'dome', 'green', 'Round greenhouse'], ['gtube', 'tube', 'gtube', 'Straight glass corridor'], ['gbend', 'bend', 'gtube', 'Glass corner'],
  ['garc', 'arc', 'gtube', 'Round glass bend'], ['gtee', 'tee', 'gtube', 'Glass T piece'], ['gcross', 'cross', 'gtube', 'Glass crossing']]) KINDS[k] = { ...KINDS[form], form, item, name, glass: 1 };
export const LETTERS = ['E', 'S', 'W', 'N'];
export const kindAt = r => KINDS[r[2]] ? r[2] : 'room', turnOf = r => (r[3] || 0) % 4;
export const isTube = kind => ['tube', 'gtube'].includes(KINDS[kind]?.item);
export const isGreen = kind => kind === 'green' || !!KINDS[kind]?.glass; // beds grow faster in it by day
export const roomItem = r => KINDS[kindAt(r)].item; // what you get back when you pick it up
export const roomName = r => kindAt(r) === 'room' ? 'Base room' : KINDS[kindAt(r)].name;
export const roomOf = (x, y) => gm.S.rooms.find(r => r[0] === x && r[1] === y);
// the shapes an item can be placed in
export const shapesFor = item => Object.keys(KINDS).filter(k => KINDS[k].item === item && (!['room', 'green'].includes(item) || k === item || gm.S.tech.shapes));

const side = (r, s) => KINDS[kindAt(r)].sides[(s - turnOf(r) + 4) % 4];
// how two neighbours join: 0 not at all, 1 through a doorway, 2 as one space. b lies on side s of a
export function join(a, b, s) {
  const p = side(a, s), q = side(b, (s + 2) % 4);
  return p === '.' || q === '.' ? 0 : p === 'w' && q === 'w' ? 2 : 1;
}

const HALF = 20, M = 28; // a tube is 40 wide with its walls, and has 24 to walk on

// distance to the outer edge at a point inside the square of this room, in units; below 0 is outside. The walls are the first 7 units
export function shapeDepth(s, u, v) {
  const far = [2 * M - u, 2 * M - v, u, v], c = s.c; // distance to the east, south, west and north edge of the square
  if (s.tube) return tubeDepth(s, u, v, far);
  let m = 99;
  for (let i = 0; i < 4; i++) if (c[i] !== 2) m = Math.min(m, far[i]);
  for (let i = 0; i < 4; i++) { // the corner between side i and the next one
    const j = (i + 1) % 4, f = far[i], k = far[j], q = s.q[i];
    if (c[i] !== 2 && c[j] !== 2) { if (f < q && k < q) m = Math.min(m, q - Math.hypot(q - f, q - k)); }
    else if (c[i] === 2 && c[j] === 2 && !s.full[i]) m = Math.min(m, Math.hypot(f, k));
  }
  // doorways, and the flat pieces of wall that an airlock or a window needs on a round room
  for (let i = 0; i < 4; i++) {
    if (!(c[i] === 1 || s.flat[i]) || far[i] > M) continue;
    const a = HALF - Math.abs((i % 2 ? u : v) - M);
    m = Math.max(m, c[i] === 1 ? a : capped(a, far[i], 6));
  }
  return m;
}
// a corner between two edges, rounded with radius q
const capped = (a, b, q) => a < q && b < q ? q - Math.hypot(q - a, q - b) : Math.min(a, b);

function tubeDepth(s, u, v, far) {
  if (s.arc >= 0) { // a quarter of a ring around the corner between its two open sides
    const i = s.arc, j = (i + 1) % 4, r = Math.hypot(far[i], far[j]);
    let d = Math.min(r - (M - HALF), M + HALF - r);
    if (!s.c[i]) d = capped(d, far[i], 6);
    if (!s.c[j]) d = capped(d, far[j], 6);
    return d;
  }
  const edge = M - HALF, o = s.open, in4 = far.map(d => d - edge); // measured from the square in the middle
  for (let i = 0; i < 4; i++) if (in4[i] < 0) { // in the arm towards side i
    const a = HALF - Math.abs((i % 2 ? u : v) - M);
    return !o[i] ? Math.min(in4[i], a) : s.c[i] ? a : capped(a, far[i], 6);
  }
  let m = 99;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = in4[i], b = in4[j];
    if (!o[i]) m = Math.min(m, a);
    if (!o[i] && !o[j]) m = Math.min(m, capped(a, b, 14));
    else if (o[i] && o[j]) m = Math.min(m, Math.hypot(a, b));
    if (o[i] && !s.c[i]) m = Math.min(m, far[i]);
  }
  return m;
}

// the shape of one room; next(s) gives the neighbour on side s
export function shapeOf(r, next, corner = () => false, flat = [0, 0, 0, 0]) {
  const kind = kindAt(r), t = turnOf(r), k = KINDS[kind], c = [0, 1, 2, 3].map(s => { const b = next(s); return b ? join(r, b, s) : 0; });
  const form = k.form || kind, s = { kind, form, glass: k.glass, turn: t, tube: isTube(kind), open: [0, 1, 2, 3].map(i => side(r, i) !== '.'), c, flat, floor: r[4], arc: form === 'arc' ? t : -1 };
  s.full = [0, 1, 2, 3].map(i => c[i] === 2 && c[(i + 1) % 4] === 2 && corner(i));
  // a half round room is flat on one side and round on the opposite one
  s.q = [0, 1, 2, 3].map(i => form === 'half' && ((i - t + 4) % 4) > 1 ? 28 : k.q || 0);
  s.g = cells(s);
  return s;
}

// what is on each of the 7 by 7 path cells: 0 open ground, 1 wall, 2 floor
function cells(s) {
  const g = new Uint8Array(49), whole = !s.tube && s.form !== 'dome' && s.form !== 'half', all = { ...s, c: s.c.map((c, i) => c || (s.open[i] ? 1 : 0)) };
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
    const u = i * 8 + 4, v = j * 8 + 4, d = shapeDepth(s, u, v);
    g[j * 7 + i] = d >= 7 ? 2 : d >= 0 || whole || shapeDepth(all, u, v) >= 0 ? 1 : 0; // ground that a doorway could need later stays closed
  }
  return g;
}

export function makeShapes(rooms) {
  const at = new Map(rooms.map(r => [r[0] + ',' + r[1], r])), get = (x, y) => at.get(x + ',' + y), out = new Map(), hung = new Set(gm.S.wall.map(m => m.at.join()));
  if (!gm.S.lockOff) hung.add(gm.S.lock.join());
  for (const r of rooms) {
    const [x, y] = r, next = s => get(x + DX[s], y + DY[s]);
    const corner = i => { const j = (i + 1) % 4, a = next(i), b = next(j), d = get(x + DX[i] + DX[j], y + DY[i] + DY[j]); return !!d && join(a, d, j) === 2 && join(b, d, i) === 2; };
    out.set(x + ',' + y, shapeOf(r, next, corner, LETTERS.map(z => hung.has(x + ',' + y + ',' + z) ? 1 : 0)));
  }
  return out;
}

const shapeAt = (gx, gy) => gm.SH.get(gx + ',' + gy);
// 0 outside, 1 wall, 2 floor
export function cellAt(x, y) {
  const gx = Math.floor((x - BX) / T), gy = Math.floor((y - BY) / T), s = shapeAt(gx, gy);
  return s ? s.g[Math.floor((y - BY - gy * T) / 8) * 7 + Math.floor((x - BX - gx * T) / 8)] : 0;
}
export function depth(x, y) {
  const gx = Math.floor((x - BX) / T), gy = Math.floor((y - BY) / T), s = shapeAt(gx, gy);
  return s ? shapeDepth(s, x - BX - gx * T + .5, y - BY - gy * T + .5) : -1;
}
// does something of this size stand on floor everywhere, also along a round wall?
export function boxOnFloor(r) {
  const pts = (a, w) => { const l = []; for (let i = 0; i < w - 1; i += 7) l.push(a + i); return [...l, a + w - 1]; };
  return pts(r.y, r.h).every(y => pts(r.x, r.w).every(x => cellAt(x, y) === 2 && (depth(x, y) >= 6 || depth(x, y) < 0)));
}
// a free spot inside a room, for the cat
export function spotIn(r) {
  const g = shapeAt(r[0], r[1])?.g, l = [];
  if (g) g.forEach((c, i) => { if (c === 2) l.push(i); });
  const i = l.length ? l[Math.random() * l.length | 0] : 24;
  return [BX + r[0] * T + i % 7 * 8 + 4, BY + r[1] * T + Math.floor(i / 7) * 8 + 4];
}

// ---------- what hangs on a wall ----------
// how far the outer wall of a side lies inside the square of the room, or null when nothing can hang there. at = [gx, gy, 'E' | 'S' | 'W' | 'N']
export function wallInset(at) {
  const s = shapeAt(at[0], at[1]);
  if (!s) return 0;
  const i = LETTERS.indexOf(at[2]);
  return !s.tube || s.open[i] ? 0 : s.arc >= 0 ? null : M - HALF;
}

// ---------- placing and picking up ----------
// as it is saved: a turn or a floor only when there is one
export const packRoom = (x, y, kind, turn, floor) => floor ? [x, y, kind, turn, floor] : turn ? [x, y, kind, turn] : [x, y, kind];
export const newRoom = (t, x, y) => packRoom(x, y, t.shape || t.kind, t.turn || 0, Object.hasOwn(FLOORS, gm.S.floor || '') ? gm.S.floor : null);
// does it join at least one room that is there?
export const connects = r => [0, 1, 2, 3].some(s => { const b = roomOf(r[0] + DX[s], r[1] + DY[s]); return b && join(r, b, s); });
// everything is one space, walking through the openings
export function joined(rooms) {
  const at = new Map(rooms.map(r => [r[0] + ',' + r[1], r])), seen = new Set([rooms[0]]);
  for (const r of seen) for (let s = 0; s < 4; s++) { const b = at.get((r[0] + DX[s]) + ',' + (r[1] + DY[s])); if (b && join(r, b, s)) seen.add(b); }
  return seen.size === rooms.length;
}

// ---------- distances ----------
// the points along the edge of a shape, for cables. Made once for each shape
const edges = new Map();
function edgeOf(s) {
  const key = [s.kind, s.turn, s.c, s.flat].join();
  let l = edges.get(key);
  if (!l) { l = []; for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) { const d = shapeDepth(s, u + .5, v + .5); if (d >= 2 && d < 3) l.push(u, v); } if (edges.size > 300) edges.clear(); edges.set(key, l); }
  return l;
}
// the point on the wall of the room at gx, gy that is closest, or null for a room that fills its square
export function nearEdge(gx, gy, x, y) {
  const s = shapeAt(gx, gy);
  if (!s || !s.tube && s.form !== 'dome' && s.form !== 'half' && s.form !== 'soft') return null;
  const X = BX + gx * T, Y = BY + gy * T, l = edgeOf(s);
  if (cellAt(x, y) && depth(x, y) >= 2) return [x, y];
  let b = 1e9, o = null;
  for (let i = 0; i < l.length; i += 2) { const d = Math.hypot(X + l[i] - x, Y + l[i + 1] - y); if (d < b) { b = d; o = [X + l[i], Y + l[i + 1]]; } }
  return o;
}
// boxes [left, top, right, bottom] that stand for a room when the reach of a cable is drawn
export function rangeBoxes([gx, gy]) {
  const s = shapeAt(gx, gy), X = BX + gx * T, Y = BY + gy * T, box = (a, b, c, d) => [X + a, Y + b, X + c, Y + d], hi = T - 3, lo = 2, a = M - HALF + 2, b = M + HALF - 3;
  if (s?.arc >= 0) { const e = s.arc % 3 === 0, d = s.arc < 2; return [box(e ? 16 : lo, d ? 16 : lo, e ? hi : 39, d ? hi : 39)]; } // open to the east, open downwards
  if (s?.tube) {
    const o = s.open, l = [];
    if (o[0] || o[2]) l.push(box(o[2] ? lo : a, a, o[0] ? hi : b, b));
    if (o[1] || o[3]) l.push(box(a, o[3] ? lo : a, b, o[1] ? hi : b));
    return l;
  }
  return s?.form === 'dome' ? [box(6, 6, 49, 49)] : [box(lo, lo, hi, hi)];
}

// ---------- loading ----------
// what a save says about rooms, with everything the game does not know taken out
export function cleanRooms(list) {
  const seen = new Set(), rooms = [], odd = [];
  for (const r of list) {
    if (!Array.isArray(r) || !Number.isInteger(r[0]) || !Number.isInteger(r[1]) || seen.has(r[0] + ',' + r[1])) continue;
    seen.add(r[0] + ',' + r[1]);
    const kind = Object.hasOwn(KINDS, r[2]) ? r[2] : 'room', floor = Object.hasOwn(FLOORS, r[4]) ? r[4] : null, ok = Number.isInteger(r[3] ?? 0) && r[3] >= 0 && r[3] < KINDS[kind].turns;
    const n = packRoom(r[0], r[1], kind, ok ? r[3] : 0, floor);
    if (r[2] !== kind && n.length === 3) n.pop(); // plain square rooms from the first farms are just [x, y]
    if (!ok && r[3] !== undefined) odd.push(n);
    rooms.push(n);
  }
  // a piece whose turn was lost gets the turn that joins the most neighbours
  for (const r of odd) {
    const kind = kindAt(r), count = t => [0, 1, 2, 3].filter(s => { const b = rooms.find(q => q[0] === r[0] + DX[s] && q[1] === r[1] + DY[s]); return b && join([r[0], r[1], kind, t], b, s); }).length;
    let best = 0;
    for (let t = 1; t < KINDS[kind].turns; t++) if (count(t) > count(best)) best = t;
    if (best) r.splice(3, 1, best);
  }
  return rooms;
}
