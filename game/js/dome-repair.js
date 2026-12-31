// js/dome-repair.js - Little Moon Farm: makes the large glass domes of a damaged save whole again, or turns what is left of them into greenhouse rooms
// A repair never guesses. It only adds a square when two quarters with a readable turn name the same dome, no other dome lays claim to that square,
// and nothing shows that the square was outside. In every other case the number of squares stays the same. See HANDOFF.md, Large glass dome.
import { LIM } from './core.js';
import { isChest } from './chests.js';
import { isData } from './digital.js';
import { isXKey } from './machines.js';
import { cozyInside } from './cozy.js';
import { isRecycler } from './recycler.js';
import { gasInside } from './gas.js';
import { gardenSize, isGarden } from './plots.js';
import { carRect } from './vehicles.js';
import { BX, BY, DIRS, DX, DY, HULL, ITEMS, PAD0, PADZ, T, WRECK, isBed, slab } from './world.js';
import { LETTERS, QX, QY, makeShapes, packRoom, turnOf } from './rooms.js';

const key = (x, y) => x + ',' + y, list = l => Array.isArray(l) ? l : [], finite = o => !!o && [o.x, o.y, o.w, o.h].every(Number.isFinite);
const plain = o => o && typeof o === 'object' ? o : {};
const CORNER = [[0, 0], [6, 0], [6, 6], [0, 6]]; // the path cell of a quarter that lies outside the glass, for each turn

// ---------- what a save says about inside and outside ----------
// out: only ever stands outside. home: only ever stands on the floor of a base. either: could be both, so it proves nothing by itself.
// It reads the save itself, because the farm is not open yet; only the sizes come from the game
export function evidence(s) {
  const out = [], home = [], either = [], points = [], solid = new Set(), hung = new Set(list(s.wall).filter(m => Array.isArray(m?.at)).map(m => m.at.join()));
  // the size of a planter is only put right after the rooms, and a wrong one must not stand in the way of a repair
  for (const q of list(s.objs)) { const o = q && isGarden(q) ? { ...q, w: gardenSize(q)[0], h: gardenSize(q)[1] } : q; if (finite(o)) (isChest(o) || isXKey(o.k) || isData(o) || isGarden(o) || o.k === 'wtank' || isRecycler(o) || cozyInside(o) || gasInside(o) ? home : o.k === 'beacon' ? either : out).push(o); }
  for (const c of list(s.salv)) { const r = { x: c?.x, y: c?.y, w: c?.w ?? 14, h: c?.h ?? 10 }; if (finite(r)) { either.push(r); points.push([r.x + r.w / 2, r.y + r.h / 2]); } }
  if ((s.rocket || 'lander') === 'lander') out.push(HULL);
  if (s.up?.pad || s.crate) { const p = s.pos?.pad, [x, y] = Array.isArray(p) && p.every(Number.isFinite) ? p : PAD0; out.push({ x, y, w: PADZ.w, h: PADZ.h }); }
  WRECK.forEach((r, i) => { if (s.wreck?.[i]) out.push(r); });
  for (const k in ITEMS) {
    const p = s.pos?.[k];
    if (k === 'rug' || s.off?.[k] || !Array.isArray(p) || !p.slice(0, 2).every(Number.isFinite) || isBed(k) && +k.slice(1) >= 4 + (s.up?.beds || 0)) continue;
    home.push({ x: p[0], y: p[1], ...isBed(k) ? p[2] === 1 ? { w: 16, h: 24 } : { w: 24, h: 16 } : { w: ITEMS[k].w, h: ITEMS[k].h } });
  }
  // rooms can be walls around these, but nothing solid may be forgotten either: a yard can be closed off by both together
  for (const r of [...out, ...home, ...either.filter(o => o.k)]) if (r.w < 200 && r.h < 200) for (let y = Math.ceil((r.y - 4) / 8); y * 8 + 4 < r.y + r.h; y++) for (let x = Math.ceil((r.x - 4) / 8); x * 8 + 4 < r.x + r.w; x++) solid.add(key(x, y));
  for (const v of list(s.vehicles)) { out.push(carRect(v)); points.push([v.x, v.y]); }
  // whoever wears no suit was inside. A suit is worn outside, and also in a base without air
  const me = s.me;
  if (me && !me.in && Number.isFinite(me.x) && Number.isFinite(me.y) && me.suit !== 0) {
    out.push({ x: me.x, y: me.y, w: .05, h: .05 }); // a point: on the line between two path cells it is only in the second one, as for cellAt()
    points.push([me.x, me.y]);
  }
  const l = s.lock;
  if (!s.lockOff && Array.isArray(l) && DIRS[l[2]]) {
    const [dx, dy] = DIRS[l[2]], k = { dx, dy, ex: BX + l[0] * T + (dx > 0 ? T : dx < 0 ? 0 : 32), ey: BY + l[1] * T + (dy > 0 ? T : dy < 0 ? 0 : 32) };
    hung.add(l.join()); out.push(slab(k, 0, 40, 24)); points.push([k.ex + dx * 36, k.ey + dy * 36]);
  }
  return { out, home, either, points, solid, hung, belts: plain(s.belts), hat: plain(s.hat) };
}

// ---------- looking at the ground, in path cells of 8 ----------
const left8 = x => (BX + x * T) / 8, top8 = y => (BY + y * T) / 8, sq = (i, j) => [Math.floor((i - left8(0)) / 7), Math.floor((j - top8(0)) / 7)];
const cell = (sh, i, j) => { const [x, y] = sq(i, j), s = sh.get(key(x, y)); return s ? s.g[(j - top8(y)) * 7 + i - left8(x)] : 0; };
// the cells of the square at x, y that lie under r, as [i, j] in the whole world
function under(r, x, y) {
  const l = [], a = left8(x), b = top8(y);
  for (let j = Math.max(b, Math.floor(r.y / 8)); j < Math.min(b + 7, Math.ceil((r.y + r.h) / 8)); j++) for (let i = Math.max(a, Math.floor(r.x / 8)); i < Math.min(a + 7, Math.ceil((r.x + r.w) / 8)); i++) l.push([i, j]);
  return l;
}
// can you get away from here? The hills and ores are not looked at: they never close anything off by themselves
function atLarge(f, sh, [x, y]) {
  const q = [[Math.floor(x / 8), Math.floor(y / 8)]], seen = new Set([key(...q[0])]), cap = 2500 + sh.size * 49;
  for (const [i, j] of q) {
    if (seen.size > cap) return true;
    for (let d = 0; d < 4; d++) { const u = i + DX[d], v = j + DY[d], k = key(u, v); if (!seen.has(k) && !cell(sh, u, v) && !f.solid.has(k)) { seen.add(k); q.push([u, v]); } }
  }
  return false;
}
// nobody and nothing that could get away before is closed off after it
const staysOpen = (f, was, now) => f.points.every(p => { const c = [Math.floor(p[0] / 8), Math.floor(p[1] / 8)]; return cell(was, ...c) || cell(now, ...c) || !atLarge(f, was, p) || atLarge(f, now, p); });

// Does a belt on the floor of a new quarter belong in there? Only when it runs on over the floor of a room that is there, or to a wall pass in the glass
function beltInside(f, sh, have, i, j) {
  const q = [[i, j]], seen = new Set([key(i, j)]);
  for (const [a, b] of q) for (let d = 0; d < 4; d++) {
    const u = a + DX[d], v = b + DY[d], k = key(u, v), c = cell(sh, u, v);
    if (seen.has(k) || f.belts[k] === undefined) continue;
    seen.add(k);
    if (c === 1 && f.hat[k]?.t === 'wpass' || c === 2 && have.has(key(...sq(u, v)))) return true;
    if (c === 2) q.push([u, v]);
  }
  return false;
}

// the base as the save has it. A quarter without its neighbours is closed on that side, and only open ground in its own corner, which is what gcut stands for
const asSaved = (f, rooms) => makeShapes(rooms.map(r => r[2] === 'bigdome' ? [r[0], r[1], 'gcut', turnOf(r)] : r), f.hung);

// may the missing quarters of this dome come back? rooms is the base as it is, after is the base with the whole dome
function mayAdd(f, rooms, after, missing) {
  if (missing.some(r => Math.max(Math.abs(r[0]), Math.abs(r[1])) * T > LIM - 1000)) return false; // beyond the end of the world
  const was = asSaved(f, rooms), now = makeShapes(after, f.hung), have = new Set(rooms.map(r => key(r[0], r[1])));
  for (const [x, y] of missing) {
    // a window, a lamp or the airlock on a wall that faces this square: there was open ground in front of it
    if ([0, 1, 2, 3].some(d => have.has(key(x - DX[d], y - DY[d])) && f.hung.has(key(x - DX[d], y - DY[d]) + ',' + LETTERS[d]))) return false;
    const on = r => under(r, x, y).map(c => cell(now, ...c));
    if (f.out.some(r => on(r).some(c => c)) || f.home.some(r => on(r).includes(1))) return false;
    // a crate or beacon on the floor only counts as inside when a part of it stands on floor that is there
    if (f.either.some(r => { const l = on(r); return l.includes(1) || l.includes(2) && ![...have].some(k => under(r, ...k.split(',').map(Number)).some(c => cell(now, ...c) === 2)); })) return false;
    for (let j = top8(y); j < top8(y + 1); j++) for (let i = left8(x); i < left8(x + 1); i++) {
      const k = key(i, j), c = cell(now, i, j);
      if (f.belts[k] === undefined || !c) continue;
      if (c === 1 ? f.hat[k]?.t !== 'wpass' : !beltInside(f, now, have, i, j)) return false;
    }
  }
  // a wall pass that would no longer be in a wall led outside
  for (const k in f.hat) if (f.hat[k]?.t === 'wpass') { const c = k.split(',').map(Number); if (cell(was, ...c) === 1 && cell(now, ...c) !== 1) return false; }
  return staysOpen(f, was, now);
}

// ---------- which quarters belong together ----------
// every place where a dome could stand on the quarters that are left: all four are there, or at least two that say so themselves
function blocks(left, at, lost) {
  const l = new Map();
  for (const r of left) for (let t = 0; t < 4; t++) {
    const x = r[0] - QX[t], y = r[1] - QY[t], q = QX.map((a, i) => at.get(key(x + a, y + QY[i])));
    if (l.has(key(x, y)) || q.some(p => p && !left.has(p))) continue;
    const here = q.filter(Boolean), good = q.filter((p, i) => p && !lost.has(p) && turnOf(p) === i).length, blank = here.filter(p => lost.has(p)).length;
    // a quarter that says it belongs somewhere else is only overruled when all four are there
    if (here.length === 4 ? good || blank === 4 : good > 1 && good + blank === here.length) l.set(key(x, y), { x, y, q, n: here.length, score: good * 10 + here.length, squares: QX.map((a, i) => key(x + a, y + QY[i])) });
  }
  return [...l.values()].sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
}
const share = (a, b) => a.squares.some(k => b.squares.includes(k));

// rooms is changed in place. lost: the quarters whose turn could not be read. s is the save, fix(text) gets what the player should know
export function mendDomes(rooms, lost, s, fix) {
  const left = new Set(rooms.filter(r => r[2] === 'bigdome')), at = new Map(rooms.map(r => [key(r[0], r[1]), r])), loose = [], claims = new Map();
  let f = null; // only worked out when something is really broken
  const farm = () => f ??= evidence(s);
  for (const r of left) if (!lost.has(r)) for (let i = 0; i < 4; i++) { const x = r[0] - QX[turnOf(r)], y = r[1] - QY[turnOf(r)], k = key(x + QX[i], y + QY[i]); claims.set(k, (claims.get(k) || new Set()).add(key(x, y))); }
  const drop = b => b.q.forEach(p => { if (p && left.delete(p)) loose.push(p); });
  const whole = b => {
    const floor = b.q.find(p => p?.[4])?.[4], now = QX.map((a, i) => packRoom(b.x + a, b.y + QY[i], 'bigdome', i, floor, b.q.some(p => p?.[5]))), after = [...rooms];
    b.q.forEach((p, i) => { if (p) after.splice(after.indexOf(p), 1, now[i]); });
    b.q.forEach((p, i) => { if (!p) after.splice(Math.max(...now.map(r => after.indexOf(r))) + 1, 0, now[i]); });
    const missing = now.filter((r, i) => !b.q[i]);
    if (missing.length && (missing.some(r => claims.get(key(r[0], r[1]))?.size > 1) || !mayAdd(farm(), rooms, after, missing))) return drop(b);
    b.q.forEach(p => left.delete(p)); rooms.splice(0, rooms.length, ...after); now.forEach(r => at.set(key(r[0], r[1]), r));
    if (missing.length) fix('A large glass dome missed a part and is whole again.');
  };
  for (let l; (l = blocks(left, at, lost)).length;) {
    // places that are equally likely and overlap: only when they divide into whole domes there is one answer, else it is a guess
    const group = [l[0]], best = l.filter(b => b.score === l[0].score);
    for (const a of group) for (const b of best) if (!group.includes(b) && share(a, b)) group.push(b);
    const pick = []; for (const b of best) if (group.includes(b) && !pick.some(p => share(p, b))) pick.push(b);
    if (pick.length * 4 === new Set(group.flatMap(b => b.squares)).size) pick.forEach(whole); else group.forEach(drop);
  }
  loose.push(...left);
  for (const r of rooms.filter(r => loose.includes(r))) r.splice(2, 4, ...remains(farm(), rooms, r, lost.has(r)));
  if (loose.length) fix(`A large glass dome could not be repaired. What was left of it is now ${loose.length === 1 ? 'a greenhouse room' : loose.length + ' greenhouse rooms'}.`);
}

// What a quarter without a dome turns into: a square greenhouse room, or one that keeps the curve of the glass when the square one would cover something
// that stands in the corner outside, close somebody off, or leave a wall pass without a wall. The turn may be lost, and one that can be read may still be
// wrong, so every corner is looked at; the one that the turn names is tried first
function remains(f, rooms, r, unread) {
  const [x, y] = r, was = asSaved(f, rooms), a = left8(x), b = top8(y), own = unread ? -1 : turnOf(r), here = (i, j) => key(...sq(i, j)) === key(x, y);
  const passes = Object.keys(f.hat).filter(k => f.hat[k]?.t === 'wpass').map(k => k.split(',').map(Number)).filter(c => here(...c));
  // Something in a corner stands outside when it reaches no further into the square: beside the open corner there is only wall
  // Between two forms that are equally wrong, what is sure to stand outside decides over a belt, or a crate or beacon, which could also be on the floor of the base
  const busy = CORNER.map(([u, v]) => [a + u, b + v]).flatMap(([i, j]) => {
    const inCorner = o => { const l = under(o, x, y); return l.length === 1 && l[0][0] === i && l[0][1] === j; };
    const goesOn = [0, 1, 2, 3].some(d => { const k = key(i + DX[d], j + DY[d]); return here(i + DX[d], j + DY[d]) && f.belts[k] !== undefined && f.hat[k]?.t !== 'wpass'; });
    const n = f.out.some(inCorner) ? 1.1 : f.either.some(inCorner) || f.belts[key(i, j)] !== undefined && !goesOn ? 1 : 0;
    return n ? [{ at: [i, j], n }] : [];
  });
  const s = was.get(key(x, y)), g = s.g.slice(); for (const [i, j] of CORNER) g[j * 7 + i] = 0; was.set(key(x, y), { ...s, g });
  const turns = [0, 1, 2, 3].sort((p, q) => (q === own) - (p === own) || p - q), forms = [['green', 0], ...turns.map(t => ['gcut', t])], pack = ([kind, turn]) => packRoom(0, 0, kind, turn, r[4]).slice(2);
  // how much is wrong with a form. A damaged save can contradict itself, so the best one is taken, and of equal ones the first
  const faults = form => {
    const now = makeShapes(rooms.map(q => q === r ? [x, y, ...pack(form)] : q), f.hung);
    return busy.reduce((n, c) => n + (cell(now, ...c.at) ? c.n : 0), 0) + passes.filter(c => cell(now, ...c) !== 1).length + !staysOpen(f, was, now);
  };
  let best = null;
  for (const form of forms) { const n = faults(form); if (!best || n < best.n) best = { n, form }; if (!n) break; }
  return pack(best.form);
}
