// js/flow.js - Little Moon Farm: how much every belt carries, why a line stands still, and the belt overview (L)
// tally() is called whenever an item leaves a tile. The counts are only for looking at: they are never saved, and nothing is
// counted while away. The overview looks at the tiles on the screen four times a second and draws that until the next time.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN } from './data.js';
import { ahead, tileRect, wallAhead } from './world.js';
import { EVERY, SPEED, feeds, isOut, isRoute, mate, pieceState, portAt, smartAt, tierOf, waysOut } from './belts.js';
import { sfx } from './audio.js';
import { R } from './render.js';
import { anyPanel, hud, say } from './ui.js';
import { perHour } from './time.js';

// ---------- counting ----------
const STEP = 5, N = 12; // twelve parts of five seconds: the last minute
let seen = new Map(), owner = null;
const book = () => { if (owner !== gm.S) { owner = gm.S; seen = new Map(); } return seen; };
function roll(e, i) {
  if (i - e.i >= N) { e.b.fill(0); e.n = 0; }
  else for (let j = e.i + 1; j <= i; j++) { e.n -= e.b[j % N]; e.b[j % N] = 0; }
  e.i = i;
}
export function tally(k) {
  if (gm.away) return;
  const m = book(), i = Math.floor(gm.S.t / STEP);
  let e = m.get(k);
  if (!e) { if (m.size > 30000) m.clear(); m.set(k, e = { i, b: new Uint16Array(N), n: 0, from: gm.S.t, last: 0 }); }
  if (e.i !== i) roll(e, i);
  if (!e.n) e.from = gm.S.t; // the first one after a minute of nothing
  e.b[i % N]++; e.n++; e.last = gm.S.t;
}
// items a minute over the last minute, or since the line started when that is shorter
export function rate(k) {
  const e = book().get(k), t = gm.S.t;
  if (!e) return 0;
  const i = Math.floor(t / STEP);
  if (e.i !== i) roll(e, i);
  return e.n * 60 / Math.max(10, Math.min(t - e.from, (N - 1) * STEP + t % STEP));
}
const quiet = k => gm.S.t - (book().get(k)?.last ?? -1e9); // seconds since something left this tile
// the most a piece can move in a minute, or 0 when that depends on the belts around it
export function rated(k) {
  const h = gm.S.hat[k], d = gm.S.belts[k];
  if (!h) return SPEED[tierOf(k)] * 60;
  if (isOut(h.t)) { const n = 60 / EVERY[feeds(k)]; return portAt(ahead(k, (d + 2) % 4))?.data ? Math.min(60, n) : n; }
  return h.t === 'hin' && portAt(ahead(k, d))?.data ? 60 : 0;
}

// ---------- where a line goes ----------
const next = k => { const h = gm.S.hat[k]; return h?.t === 'under' && !h.e ? mate(k) : ahead(k, gm.S.belts[k]); };
// the one piece that leads here, or null when there are none or several
function before(k) {
  const h = gm.S.hat[k], d = gm.S.belts[k];
  if (h?.t === 'under' && h.e) return mate(k);
  const l = [0, 1, 2, 3].filter(q => q !== (d + 2) % 4).map(q => [ahead(k, (q + 2) % 4), q]).filter(([n, q]) => gm.S.belts[n] === q && gm.S.hat[n]?.t !== 'hin' || ['split', 'sort'].includes(gm.S.hat[n]?.t) && gm.S.belts[n] !== (q + 2) % 4);
  return l.length === 1 ? l[0][0] : null;
}
const branch = k => { const t = gm.S.hat[k]?.t; return isRoute(t) && t !== 'under'; };
// the stretch between two machines or junctions: {from, to, n: pieces, items}
export function lineOf(k) {
  const l = new Set([k]), { belts, hat, bits } = gm.S, name = p => p ? ITEMN[p.data?.k] || p.name : null;
  let to = null, from = null;
  for (let c = k; ;) {
    if (hat[c]?.t === 'hin') { to = name(portAt(ahead(c, belts[c]))); break; }
    if (branch(c) && c === k) break;
    const n = next(c);
    if (n && l.has(n)) { to = 'Round and round'; break; }
    if (!n || belts[n] === undefined) { if (n && wallAhead(n)) to = 'The melter or a wall'; break; }
    if (branch(n)) { to = ITEMN[hat[n].t]; break; }
    l.add(n); c = n;
    if (l.size > 600) break;
  }
  for (let c = k; ;) {
    if (isOut(hat[c]?.t)) { from = name(portAt(ahead(c, (belts[c] + 2) % 4))); break; }
    if (branch(c) && c === k) break;
    const n = before(c);
    if (!n || l.has(n)) break;
    if (branch(n)) { from = ITEMN[hat[n].t]; break; }
    l.add(n); c = n;
    if (l.size > 1200) break;
  }
  let items = 0;
  for (const c of l) if (bits[c]) items++;
  return { from, to, n: l.size, items };
}

// ---------- why something stands still ----------
export const stuck = k => gm.S.bits[k]?.p >= 1 && quiet(k) > 2;
// follows a full line to the piece that holds it up: {k, t: why, power}. known: answers from before, for looking at many tiles
export function cause(k, known = new Map()) {
  const been = new Set(), r = trace(k, been, known);
  for (const c of been) known.set(c, r);
  return r;
}
function trace(k, been, known) {
  for (let c = k; ;) {
    if (known.has(c)) return known.get(c);
    been.add(c);
    if (smartAt(c) && gm.lampsOff) return { k: c, t: `${ITEMN[gm.S.hat[c].t]} has no power`, power: true };
    if (gm.S.hat[c]?.t === 'hin') {
      const o = portAt(ahead(c, gm.S.belts[c])), off = o?.on && !o.free && (gm.lampsOff || o.on.startsWith('g') && !gm.LINK.has(o.on));
      const t = off ? `${o.name} has no power` : pieceState(c);
      return { k: c, t, power: !!off || !!o?.data && /power/i.test(t) };
    }
    const t = pieceState(c), l = t === 'Every way out is full' ? waysOut(c) : [], n = l.length === 1 ? l[0] : t === 'The line is full' && next(c);
    if (!n || !gm.S.bits[n]) return { k: c, t, power: false };
    if (been.has(n)) return { k: c, t: 'The line goes round and is full', power: false };
    c = n;
  }
}
// go: items move, idle: nothing to move, stop: held up, power: no power, rule: a piece with a filter that works
export function stateOf(k, known) {
  if (smartAt(k) && gm.lampsOff) return 'power';
  if (stuck(k)) return cause(k, known).power ? 'power' : 'stop';
  if (smartAt(k)) return 'rule';
  return gm.S.bits[k] || quiet(k) < 10 ? 'go' : 'idle';
}

// rows for the menu of a piece
export function flowRows(k) {
  const n = Math.round(rate(k)), most = rated(k), l = lineOf(k), why = stuck(k) && cause(k);
  return [
    ...(why && why.k !== k ? [['Reason', why.t]] : []),
    ['Flow', most ? `${n} of ${perHour(most)}, ${Math.min(100, Math.round(n / most * 100))}%` : `${perHour(n)}`],
    ...(l.from && !isOut(gm.S.hat[k]?.t) ? [['Comes from', l.from]] : []), ...(gm.S.hat[k]?.t === 'hin' || branch(k) ? [] : [['Goes to', l.to || 'Nowhere yet']]),
    ...(l.n > 1 ? [['This line', `${l.n} pieces, ${l.items} item${l.items === 1 ? '' : 's'}`]] : []),
  ];
}

// ---------- the overview ----------
// every state has a sign as well as a colour. An arrow is drawn in the direction of the belt
const LOOK = {
  go: ['#5fe07a', 'Moving', ['..#..', '...#.', '#####', '...#.', '..#..']],
  idle: ['#f2cf4e', 'Empty', ['.....', '.....', '.###.', '.....', '.....']],
  stop: ['#ff665c', 'Held up', ['#...#', '.#.#.', '..#..', '.#.#.', '#...#']],
  power: ['#c07cff', 'No power', ['..##.', '.##..', '#####', '..##.', '.##..']],
  rule: ['#62b6ff', 'Filter', ['#####', '.###.', '..#..', '..#..', '..#..']],
};
const DARK = '#17132a';
const spin = (x, y, d) => d === 0 ? [x, y] : d === 1 ? [4 - y, x] : d === 2 ? [4 - x, 4 - y] : [y, 4 - x];
const signs = {};
function sign(s) {
  if (signs[s]) return signs[s];
  const c = document.createElement('canvas'), [col, , rows] = LOOK[s];
  c.width = c.height = 7;
  const x = c.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 7, 7); x.fillStyle = DARK;
  rows.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') x.fillRect(i + 1, j + 1, 1, 1); }));
  return signs[s] = c.toDataURL();
}
let list = [], at = -1, view = '';
function look() {
  const v = [Math.floor(gm.camX / 8), Math.floor(gm.camY / 8)].join();
  if (Math.abs(gm.clock - at) < .25 && v === view) return;
  at = gm.clock; view = v; list = [];
  const known = new Map();
  for (const k in gm.S.belts) {
    const r = tileRect(k);
    if (r.x + 8 > gm.camX - 8 && r.x < gm.camX + gm.VW + 8 && r.y + 8 > gm.camY - 8 && r.y < gm.camY + gm.VH + 8) list.push({ x: r.x, y: r.y, d: gm.S.belts[k], s: stateOf(k, known) });
  }
}
export function drawFlow() {
  if (!gm.flow) return;
  look();
  for (const { x, y, d, s } of list) {
    const [col, , rows] = LOOK[s];
    R(x, y, 8, 8, DARK); R(x, y, 7, 7, col);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (rows[j][i] === '#') { const [a, b] = s === 'go' ? spin(i, j, d) : [i, j]; R(x + 1 + a, y + 1 + b, 1, 1, DARK); }
  }
}
export function flowBar() {
  const b = $('flowbar'), on = !!gm.flow && hasBelts() && !anyPanel() && !gm.arr && !gm.lay;
  b.classList.toggle('on', on);
  if (!on) return;
  look();
  const n = s => list.filter(q => q.s === s).length;
  setHTML(b, `${Object.keys(LOOK).map(s => `<span class="${n(s) ? '' : 'none'}"><img src="${sign(s)}" alt="">${LOOK[s][1]} <b>${n(s)}</b></span>`).join('')}<button data-x="flow" aria-label="Close the belt overview" title="Close">✕</button><small>${gm.touchy ? 'Press and hold a belt for its numbers.' : 'Right-click a belt for its numbers and what holds it up.'}</small>`);
}
export const hasBelts = () => { for (const k in gm.S.belts) return !!k; return false; };
export function toggleFlow() {
  if (!gm.flow && !hasBelts()) { say('You have no belts yet'); return; }
  gm.flow = !gm.flow; at = -1; sfx('tap'); hud();
}
