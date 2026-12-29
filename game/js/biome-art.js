// js/biome-art.js - Little Moon Farm: what tells the terrain types apart on the ground: their colour, their texture and loose stones
// The types and their order are those of TERRAIN in terrain.js: plains, highlands, basalt, boulder field, craters, dust, frost.
// Everything here follows from the seed and the position, and nothing can be walked into.
import { hash, palettes } from './relief.js';
export { palettes };

const css = palettes.map(p => p.map(c => '#' + c.toString(16).padStart(6, '0')));

// ---------- loose stones ----------
// one stone, lit from the upper left, with its shadow to the lower right. s is its width
function stone(g, x, y, s, t, q) {
  const p = css[t], h = s < 3 ? 1 : s < 5 ? 2 : 3, flat = t === 2;
  g.fillStyle = '#1d183055';
  g.fillRect(x + 1, y + h, s, 1);
  if (h > 1) g.fillRect(x + s, y + h - 1, 1, 1);
  if (t === 6 && q < .55) { // a splinter of ice that sticks out
    g.fillStyle = '#5f9cc4'; g.fillRect(x, y - 1, 2, h + 1);
    g.fillStyle = '#d6f3ff'; g.fillRect(x, y - 2, 1, h + 1);
    return;
  }
  g.fillStyle = p[flat ? 0 : 1]; g.fillRect(x, y, s, h);
  if (h > 1) { g.fillStyle = p[flat ? 1 : 2]; g.fillRect(x, y, s - 1, h - 1); }
  g.fillStyle = p[flat ? 3 : 6]; g.fillRect(x + (h > 2 ? 1 : 0), y - (h > 2 ? 1 : 0), Math.max(1, s - 2), 1);
}
// how often a spot has a group or one stone, and how big: [group, single, most stones, widest]
const HABIT = [[.45, .75, 4, 4], [.5, .7, 5, 5], [.4, .7, 3, 6], [.28, .42, 6, 7], [.34, .6, 4, 3], [.35, .8, 3, 3], [.45, .75, 5, 3]];
// list: spots of the regions around, {x, y, t}. Only what touches the tile at X, Y is drawn
export function litter(g, X, Y, size, list) {
  for (const { x, y, t } of list) {
    if (x < X - 26 || y < Y - 20 || x > X + size + 26 || y > Y + size + 20) continue;
    const [group, single, most, wide] = HABIT[t], q = hash(x, y, 120);
    if (q > single) continue;
    const big = 2 + Math.floor(hash(x, y, 121) * (wide - 1)), l = [[x, y, big, 0]];
    // a group: one big stone and smaller ones that lie close to it, mostly on one side
    if (q < group) {
      const n = 2 + Math.floor(hash(x, y, 122) * (most - 1)), turn = hash(x, y, 123) * 6.28;
      for (let i = 0; i < n; i++) {
        const a = turn + (hash(x, y, 130 + i) - .5) * 2.6, d = big + 3 + hash(x, y, 140 + i) * 11;
        l.push([Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d / 1.6), 1 + Math.floor(hash(x, y, 150 + i) * big * .75), i + 1]);
      }
      l.sort((a, b) => a[1] - b[1]);
    }
    for (const [a, b, s, i] of l) stone(g, a - X, b - Y, s, t, hash(x, y, 160 + i));
  }
}
