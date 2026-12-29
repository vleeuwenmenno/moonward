// js/land.js - Moonward: the painted land that the map shows. Every tile is painted once and kept; zooming and panning only draw it again
// A tile follows from the seed and its place alone: ground, craters and boulders, which never change. Whatever does change (ores, buildings,
// belts, what has been visited) is drawn over it by map.js, so a tile is never out of date. There are three sizes, all kept side by side:
//   fine   one chunk of 200 units, 100 x 100 pixels       rough 0   one region of 400 units, 50 x 50 pixels      rough 1   sixteen regions
// The slow part of a fine tile, the pixels of the ground, is made by relief.js in one to four workers, and in only one while the map is closed. Where those do not exist or do not start,
// the same work is done here, a few milliseconds a frame.
// Visited land is painted ahead, from the astronaut outward, while the map is still closed. New land follows as soon as it is seen.
import { gm } from './state.js';
import { CH, RG, chunks, ckey, drawn, mapTile, peek, stone } from './terrain.js';
import { address } from './relief.js';
import { dress, paintRelief } from './heightmap.js';
import { seenAt } from './map.js';
import { P } from './sim.js';

// the most tiles to keep: about 64 MB fine and 12 MB rough on a PC, 20 and 6 MB on a phone. What was not used longest goes first
const phone = Math.min(screen.width, screen.height) < 600;
export const FINE = phone ? 500 : 1600, ROUGH = phone ? 600 : 1200;
const HALF = CH / 2, AHEAD = .85; // painting ahead stops here, so it never pushes out what was just looked at
const fine = new Map(), rough = new Map(), pending = new Map(), started = new Map();
let owner = null, seed = 0, busy = 2, inbox = [], queue = [], crew = null, id = 0, count = { painted: 0, rough: 0 };
const spent = []; // milliseconds of the last frames that had something to do

export const landStats = () => ({ ...count, fine: fine.size, rough: rough.size, painting: pending.size, ahead: queue.length, workers: crew ? crew.length : 0,
  spent: spent.slice(), bytes: fine.size * HALF * HALF * 4 + rough.size * 50 * 50 * 4 });

// ---------- what is kept ----------
const used = (map, k) => { const v = map.get(k); if (v) { map.delete(k); map.set(k, v); } return v; };
const keep = (map, k, v, most) => { map.set(k, v); if (map.size > most) map.delete(map.keys().next().value); return v; };
// for the test of the cap: an empty tile
export const keepTile = (cx, cy) => keep(fine, ckey(cx, cy), document.createElement('canvas'), FINE);
export const fineTile = (cx, cy) => seed === gm.HS && used(fine, ckey(cx, cy)) || null;
export function roughTile(level, tx, ty, until) {
  const k = level + ':' + tx + ',' + ty, n = level ? 4 : 1, t = used(rough, k);
  if (t) return t;
  if (performance.now() > until) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 50;
  c.getContext('2d').putImageData(mapTile(tx * n * RG, ty * n * RG, n * 8), 0, 0);
  count.rough++;
  return keep(rough, k, c, ROUGH);
}
// The boulders on a chunk, once the regions around it and the pictures of the boulders are there. Both take a while the first time,
// so this does one at a time and gives null when the time is up; the next frame goes on from there
function rocksOf(cx, cy, until) {
  const X = cx * CH, Y = cy * CH, rocks = [];
  for (let j = Math.floor((Y - 30) / RG); j <= Math.floor((Y + CH + 30) / RG); j++)
    for (let i = Math.floor((X - 30) / RG); i <= Math.floor((X + CH + 30) / RG); i++) {
      if (performance.now() > until && !peek(i, j, true)) return null;
      for (const b of peek(i, j).obs) if (b.x < X + CH + 30 && b.x + b.w > X - 30 && b.y < Y + CH + 30 && b.y + b.h > Y - 30) rocks.push(b);
    }
  for (const b of rocks) { if (performance.now() > until && !drawn(b)) return null; stone(b); }
  return rocks.sort((a, b) => a.y + a.h - b.y - b.h);
}
// the finished ground of a chunk, with its boulders, at two units a pixel
function store(cx, cy, ground, rocks) {
  const X = cx * CH, Y = cy * CH, h = document.createElement('canvas');
  h.width = h.height = HALF;
  const g = h.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.scale(.5, .5);
  g.drawImage(ground, 0, 0);
  for (const b of rocks) { const s = stone(b); g.drawImage(s.c, b.x - 1 - X, b.y - s.up - Y); }
  count.painted++;
  keep(fine, ckey(cx, cy), h, FINE);
}

// ---------- the workers ----------
function hire() {
  crew = [];
  try {
    for (let i = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) >> 1)); i--;) {
      const w = { port: new Worker(address, { type: 'module' }), sent: new Set(), jobs: new Set() };
      w.port.onmessage = ({ data }) => { w.jobs.delete(data.id); inbox.push(data); };
      // it did not load or broke down: the work it had is free again, and without any worker the game paints by itself
      w.port.onerror = e => { e.preventDefault?.(); w.port.terminate(); crew = crew.filter(q => q !== w); for (const [k, job] of pending) if (w.jobs.has(job.id)) pending.delete(k); owner = null; };
      crew.push(w);
    }
  } catch { /* no workers here, for instance inside a sandboxed frame */ }
}
export const helped = () => !!crew?.length;
// Hands a chunk to a worker. False: no room now, or no time left to look up the craters it needs
function ask(cx, cy, until, w) {
  const k = ckey(cx, cy);
  if (pending.has(k)) return true;
  w ??= crew.reduce((a, b) => b.jobs.size < a.jobs.size ? b : a);
  if (w.jobs.size >= busy) return false;
  const X = cx * CH, Y = cy * CH, forget = w.sent.size > 600, regions = [];
  if (forget) w.sent.clear();
  // the same regions as impacts() in relief.js looks at
  for (let j = Math.floor((Y - 16) / RG) - 1; j <= Math.floor((Y + CH + 15) / RG) + 1; j++)
    for (let i = Math.floor((X - 16) / RG) - 1; i <= Math.floor((X + CH + 15) / RG) + 1; i++) {
      const key = i + ',' + j;
      if (w.sent.has(key)) continue;
      if (performance.now() > until && !peek(i, j, true)) return false;
      const R = peek(i, j);
      regions.push([key, R.big && { x: R.big.x, y: R.big.y, r: R.big.r }, Float64Array.from(R.craters.flatMap(c => [c.x, c.y, c.r]))]);
    }
  for (const [key] of regions) w.sent.add(key);
  pending.set(k, { id: ++id, cx, cy });
  w.jobs.add(id);
  w.port.postMessage({ id, seed: gm.HS, cx, cy, forget, regions });
  return true;
}
const easel = document.createElement('canvas');
easel.width = easel.height = CH;
function collect(until) {
  while (inbox.length && performance.now() < until) {
    const { id, pixels } = inbox[0], job = [...pending].find(([, j]) => j.id === id), rocks = job && rocksOf(job[1].cx, job[1].cy, until);
    if (job && !rocks) return;
    inbox.shift();
    if (!job) continue; // from the farm before this one
    const [k, { cx, cy }] = job, g = easel.getContext('2d');
    pending.delete(k);
    dress(g, cx, cy, new ImageData(new Uint8ClampedArray(pixels), CH, CH));
    // the game can use it as well, when it had not finished this chunk itself
    const c = chunks.get(k);
    if (c && !c.done) { c.cv.width = c.cv.height = CH; c.cv.getContext('2d').drawImage(easel, 0, 0); c.done = true; c.work = null; }
    if (!fine.has(k)) store(cx, cy, easel, rocks);
  }
}

// ---------- what to paint next ----------
// one chunk for the map. True when it is there or on its way
function want(cx, cy, until, w) {
  const k = ckey(cx, cy), c = chunks.get(k);
  if (fine.has(k) || pending.has(k)) return true;
  if (c?.done) { const rocks = rocksOf(cx, cy, until); if (rocks) store(cx, cy, c.cv, rocks); return !!rocks; }
  if (helped()) return ask(cx, cy, until, w);
  let own = started.get(k);
  if (!own) keep(started, k, own = { cx, cy, cv: document.createElement('canvas') }, 12);
  const rocks = paintRelief(own, until) && rocksOf(cx, cy, until);
  if (!rocks) return false;
  started.delete(k);
  store(cx, cy, own.cv, rocks);
  return true;
}
export function wanted(list, until) { for (const [cx, cy] of list) if (!want(cx, cy, until)) return false; return true; }
// the chunks that the game itself is waiting for while the map is close by
export function wantedByGame(list) { const until = performance.now() + 3; for (const c of list) if (!ask(c.cx, c.cy, until)) return; }
// a region with land that was just seen
export function seenMore(key) { queue = queue.filter(k => k !== key); queue.unshift(key); }
export const chunkSeen = (cx, cy) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (seenAt(cx * CH + i * 50 + 25, cy * CH + j * 50 + 25)) return true; return false; };
function ahead(until) {
  while (queue.length && performance.now() < until) {
    const [rx, ry] = queue[0].split(',').map(Number);
    // the size that covers most as well: map.js shows it where a region has no tile of its own yet
    if (rough.size < ROUGH * AHEAD && !(roughTile(1, rx >> 2, ry >> 2, until) && roughTile(0, rx, ry, until))) return;
    if (fine.size + pending.size < FINE * AHEAD)
      for (let n = 0; n < 4; n++) { const cx = rx * 2 + n % 2, cy = ry * 2 + (n >> 1); if (chunkSeen(cx, cy) && !want(cx, cy, until, crew[0])) return; }
    queue.shift();
  }
}
// Every frame, also while the map is closed. Then it takes at most about 3 ms, and nothing at all once everything is painted
export function landStep(open) {
  if (!gm.started) return;
  busy = open ? 4 : 2; // jobs that lie ready for one worker
  if (owner !== gm.START) { // another farm, or this one was loaded again
    owner = gm.START;
    if (seed !== gm.HS) {
      seed = gm.HS;
      for (const m of [fine, rough, pending, started]) m.clear();
      for (const w of crew || []) { w.sent.clear(); w.jobs.clear(); }
      inbox = [];
    }
    { const d = k => { const [x, y] = k.split(',').map(Number); return Math.hypot((x + .5) * RG - P.x, (y + .5) * RG - P.y); }; queue = Object.keys(gm.S.seen).map(k => [d(k), k]).sort((a, b) => a[0] - b[0]).map(a => a[1]); }
  }
  if (!inbox.length && !queue.length && !open) return;
  if (!crew) hire();
  const start = performance.now(), until = start + (open ? 6 : 3);
  collect(until);
  if (!open && !(gm.groundMs > 4)) ahead(until);
  spent.push(performance.now() - start);
  if (spent.length > 600) spent.shift();
}
// what is left of the time of a frame with the map open
export const landRest = until => ahead(until);
