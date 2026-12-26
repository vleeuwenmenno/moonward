// js/floors.js - Little Moon Farm: the floors a room can have
// Each floor is a function of the place in the world, so a pattern runs on without a seam from one room into the next.
// It returns [red, green, blue]. Light comes from the upper left, as everywhere in the game.
import { gm } from './state.js';
import { isGreen } from './rooms.js';

const mod = (a, n) => ((a % n) + n) % n, shade = (c, f) => c.map(v => Math.max(0, Math.min(255, v * f | 0)));
// a steady number from 0 to 1 for a pair of whole numbers
function rnd(x, y, s = 0) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
// a small picture that repeats: one letter for each pixel
const tile = (rows, pal) => (x, y) => pal[rows[mod(y, rows.length)][mod(x, rows[0].length)]];

// the warm boards every base starts with; first is true along the upper and left edge of a room
function planks(x, y, first) {
  if (first) return [122, 80, 60];
  if (mod(y, 8) === 7) return [134, 87, 64];
  if (mod(x + (y >> 3) * 13, 30) === 0) return [142, 93, 67];
  return ((x * 73 ^ y * 151) & 15) === 0 ? [178, 125, 87] : [166, 113, 78];
}
const garden = (x, y) => mod(x, 8) === 0 || mod(y, 8) === 7 ? [96, 122, 92] : ((x >> 3) + (y >> 3)) & 1 ? [134, 160, 116] : [122, 149, 107];

// boards of 4 by 16 laid in a zigzag
const OAK = [[190, 143, 92], [178, 130, 82], [200, 154, 102], [168, 121, 77], [184, 136, 90]];
function herringbone(x, y) {
  const i = x >> 2, j = y >> 2, k = mod(i - j, 8), flat = k < 4, along = flat ? k * 4 + mod(x, 4) : 15 - ((k - 4) * 4 + 3 - mod(y, 4)), across = flat ? mod(y, 4) : mod(x, 4);
  const id = flat ? [j, i - k] : [i, j + k - 8], c = OAK[rnd(id[0], id[1], flat ? 1 : 2) * 5 | 0];
  if (across === 3 || along === 15) return shade(c, .72);
  if (across === 0) return shade(c, 1.09);
  return rnd(flat ? x >> 2 : x, flat ? y : y >> 2, 3) < .2 ? shade(c, .92) : c;
}

// plates of 16 with a rivet in each corner and raised tread marks
function steel(x, y) {
  const u = mod(x, 16), v = mod(y, 16), base = rnd(x >> 4, y >> 4) < .5 ? [122, 132, 154] : [115, 125, 147];
  if (u === 15 || v === 15) return [70, 76, 100];
  if (u === 0 || v === 0) return [156, 167, 188];
  if ((u === 2 || u === 12) && (v === 2 || v === 12)) return [190, 201, 218];
  if ((u === 3 || u === 13) && (v === 3 || v === 13)) return [84, 91, 116];
  const a = mod(u, 4), b = mod(v, 4), odd = (u >> 2) + (v >> 2) & 1;
  if (u > 3 && u < 12 && v > 3 && v < 12) { if (odd ? a === b && a && a < 3 : a + b === 3 && a && a < 3) return [168, 179, 199]; if (odd ? a === b + 1 && a === 2 : a + b === 4 && a === 2) return [96, 104, 128]; }
  return base;
}

function tiles(x, y) {
  const u = mod(x, 8), v = mod(y, 8), k = rnd(x >> 3, y >> 3, 4);
  if (u === 7 || v === 7) return [148, 158, 178];
  const c = k < .1 ? [150, 190, 212] : k < .3 ? [208, 214, 226] : k < .55 ? [222, 227, 236] : [215, 221, 231];
  return u === 0 || v === 0 ? shade(c, 1.09) : u === 6 || v === 6 ? shade(c, .91) : u + v === 4 && u > 1 && u < 3 ? shade(c, 1.1) : c;
}

function check(x, y) {
  const u = mod(x, 8), v = mod(y, 8), dark = (x >> 3) + (y >> 3) & 1, c = dark ? [70, 62, 92] : [226, 212, 188];
  if (u === 0 || v === 0) return shade(c, dark ? 1.28 : 1.07);
  if (u === 7 || v === 7) return shade(c, .82);
  return rnd(x >> 1, y, 5) < .09 ? shade(c, dark ? 1.18 : .94) : c; // veins in the stone
}

// flat stones of different widths, each row shifted
const STONE = [[146, 140, 158], [134, 128, 147], [156, 150, 167], [126, 120, 140]];
function stones(x, y) {
  const row = Math.floor(y / 14), w = [20, 14, 24, 16], shift = Math.floor(rnd(row, 9) * 74), p = mod(x + shift, 74), q = Math.floor((x + shift) / 74);
  let a = 0, i = 0; while (p >= a + w[i]) a += w[i++];
  const u = p - a, v = mod(y, 14), c = STONE[rnd(q * 4 + i, row, 6) * 4 | 0], end = w[i] - 1, du = Math.min(u, end - 1 - u), dv = Math.min(v, 12 - v), corner = du + dv < 2;
  if (u === end || v === 13 || corner) return [84, 78, 100];
  if (v === 0 || u === 0) return shade(c, 1.14);
  if (v === 12 || u === end - 1) return shade(c, .87);
  if (rnd(q * 4 + i, row, 24) < .4 && Math.abs(u - 6 - (v >> 1) - (rnd(v >> 1, row, 25) * 3 | 0)) < 1 && v > 1 && v < 9) return shade(c, .78); // a crack
  const n = rnd(x, y, 7);
  return n < .05 ? shade(c, .84) : n > .95 ? shade(c, 1.1) : c;
}

// six-sided tiles, 14 wide, in rows of 12 that are shifted by half. Worked out once for the piece that repeats
let hex = null;
function drawHex() {
  hex = [];
  for (let y = 0; y < 24; y++) for (let x = 0; x < 14; x++) {
    const l = []; // the tiles around this point, nearest first
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const cx = i * 14 + (j & 1 ? 7 : 0), cy = j * 12, u = x - cx, v = (y - cy) * 1.01; l.push({ i, j, u, v, d: Math.max(Math.abs(u), Math.abs(u) / 2 + Math.abs(v) * .866) }); }
    l.sort((a, b) => a.d - b.d);
    const n = l[0];
    hex.push({ i: n.i, j: n.j, f: l[1].d - n.d < 1 ? 0 : n.d > 4.6 ? n.u + n.v < 0 ? 1.17 : .85 : 1 });
  }
}
function hexagon(x, y) {
  if (!hex) drawHex();
  const h = hex[mod(y, 24) * 14 + mod(x, 14)];
  if (!h.f) return [38, 78, 92];
  const k = rnd(Math.floor(x / 14) + h.i, Math.floor(y / 24) * 2 + h.j, 8);
  return shade(k < .1 ? [204, 164, 106] : k < .4 ? [84, 152, 158] : k < .7 ? [74, 140, 150] : [94, 164, 166], h.f);
}

const MOSS = [[78, 128, 74], [88, 141, 79], [70, 117, 70], [100, 154, 86]];
function moss(x, y) {
  const big = rnd(x >> 3, y >> 3, 10) * .5 + rnd(x + 4 >> 3, y + 3 >> 3, 11) * .5, k = rnd(x, y, 12), cell = rnd(x >> 3, y >> 3, 13), u = mod(x, 8), v = mod(y, 8);
  if (cell < .1) { const f = [[3, 2], [2, 3], [4, 3], [3, 4]].some(([a, b]) => a === u && b === v); if (f) return cell < .05 ? [255, 214, 222] : [250, 232, 160]; if (u === 3 && v === 3) return [240, 176, 84]; if (u === 4 && v === 5) return [52, 92, 60]; }
  if (k < .16) return MOSS[3];
  if (k > .9) return [56, 98, 62];
  return rnd(x, y + 1, 12) < .16 ? MOSS[2] : big > .55 ? MOSS[1] : MOSS[0];
}

// an open grid of bars, with pipes and small lights in the dark below
function grate(x, y) {
  const u = mod(x, 8), v = mod(y, 4), beam = mod(x, 32) < 2 || mod(y, 32) < 2;
  if (beam) return mod(x, 32) === 0 || mod(y, 32) === 0 ? [172, 180, 200] : [112, 118, 142];
  if (u === 0) return [150, 158, 180];
  if (v === 0) return [138, 146, 170];
  if (v === 1 || u === 1) return [52, 48, 74];
  const p = mod(y - 9, 32), q = mod(x - 18, 64);
  if (p < 4) return p < 2 ? [150, 92, 62] : [112, 66, 52];
  if (q < 3) return q < 1 ? [78, 128, 150] : [54, 92, 118];
  return mod(x, 64) === 44 && mod(y, 64) === 27 ? [255, 206, 120] : [34, 30, 54];
}

// woven wool: a diamond in every square of 16
const CARPET = [
  'aaaaaaabaaaaaaaa', 'aaaaaabcbaaaaaaa', 'aaaaabcdcbaaaaaa', 'aaaabcdadcbaaaaa', 'aaabcdaaadcbaaaa', 'aabcdaadaadcbaaa', 'abcdaadedaadcbaa', 'bcdaadeeedaadcba',
  'abcdaadedaadcbaa', 'aabcdaadaadcbaaa', 'aaabcdaaadcbaaaa', 'aaaabcdadcbaaaaa', 'aaaaabcdcbaaaaaa', 'aaaaaabcbaaaaaaa', 'aaaaaaabaaaaaaaa', 'eaaaaaaaaaaaaaae'];
const weave = tile(CARPET, { a: [158, 58, 72], b: [112, 38, 62], c: [226, 160, 96], d: [190, 84, 82], e: [246, 212, 150] });
const carpet = (x, y) => shade(weave(x, y), (x + y) & 1 ? .94 : 1.03);

// small chips of coloured stone in a light ground
const CHIP = [[196, 116, 96], [92, 112, 150], [112, 104, 124], [240, 236, 226], [214, 172, 104], [108, 150, 132]];
function terrazzo(x, y) {
  if (mod(x, 28) === 27 || mod(y, 28) === 27) return [188, 156, 108]; // thin brass strips
  for (let j = -1; j <= 0; j++) for (let i = -1; i <= 0; i++) {
    const a = (x >> 2) + i, b = (y >> 2) + j; if (rnd(a, b, 14) > .5) continue;
    const u = x - a * 4 - (rnd(a, b, 15) * 3 | 0), v = y - b * 4 - (rnd(a, b, 16) * 3 | 0), w = 1 + (rnd(a, b, 17) * 3 | 0), h = 1 + (rnd(a, b, 18) * 2 | 0);
    if (u >= 0 && v >= 0 && u < w && v < h && !(w === 3 && h === 2 && u === 2 && v === (a & 1))) return shade(CHIP[rnd(a, b, 19) * 6 | 0], v ? .92 : 1.05);
  }
  return rnd(x, y, 20) < .12 ? [204, 196, 200] : [214, 207, 208];
}

// deep blue glass with stars, and lines between some of them
const SKY = [[5, 6], [14, 11], [22, 7], [27, 17], [40, 9], [47, 20], [38, 27], [10, 33], [19, 40], [31, 38], [50, 42], [6, 50], [26, 52], [43, 52]], LINES = [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [7, 8], [8, 9], [10, 13], [13, 12]];
let sky = null;
function drawSky() { // worked out once: 56 by 56
  sky = new Uint8Array(56 * 56);
  for (const [a, b] of LINES) { const [x, y] = SKY[a], [u, v] = SKY[b], n = Math.max(Math.abs(u - x), Math.abs(v - y)); for (let i = 2; i < n - 1; i++) if (i % 2 === 0) sky[Math.round(y + (v - y) * i / n) * 56 + Math.round(x + (u - x) * i / n)] = 1; }
  SKY.forEach(([x, y], i) => { sky[y * 56 + x] = 3; if (i % 3 === 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sky[(y + b) * 56 + x + a] = 2; });
}
function stars(x, y) {
  if (!sky) drawSky();
  const s = sky[mod(y, 56) * 56 + mod(x, 56)], u = mod(x, 28), v = mod(y, 28);
  if (s) return [, [92, 112, 176], [150, 176, 226], [255, 246, 214]][s];
  if (u === 27 || v === 27) return [24, 22, 50];
  if (u === 0 || v === 0) return [66, 70, 124];
  const n = rnd(x, y, 23), glow = Math.sin((x + y) * .056) + Math.sin(x * .112 - y * .056) * .6; // a faint band of light
  return n < .012 ? [176, 190, 226] : glow > 1.1 || glow > .5 && (x + y & 1) ? [54, 50, 104] : [42, 42, 88];
}

// id: name, pattern, and whether it needs the project Fine floors
export const FLOORS = {
  wood: { name: 'Warm boards', at: planks }, oak: { name: 'Oak herringbone', at: herringbone }, tiles: { name: 'White tiles', at: tiles }, check: { name: 'Checkerboard', at: check },
  steel: { name: 'Steel plates', at: steel }, stone: { name: 'Moon stone', at: stones }, garden: { name: 'Garden tiles', at: garden },
  hex: { name: 'Hexagon tiles', at: hexagon, fine: 1 }, moss: { name: 'Moss carpet', at: moss, fine: 1 }, grate: { name: 'Steel grating', at: grate, fine: 1 },
  carpet: { name: 'Woven carpet', at: carpet, fine: 1 }, terrazzo: { name: 'Terrazzo', at: terrazzo, fine: 1 }, stars: { name: 'Starry glass', at: stars, fine: 1 },
};
// the floor of a room: the one that was chosen, or the one it is built with
export const floorOf = r => FLOORS[r[4]] ? r[4] : isGreen(r[2]) ? 'garden' : 'wood';
export const floorKnown = id => !FLOORS[id].fine || !!gm.S.tech.floors;

// a small picture of the pattern
const pics = {};
export function floorPic(id, w = 28) {
  if (pics[id]) return pics[id];
  const c = document.createElement('canvas'); c.width = c.height = w;
  const x = c.getContext('2d'), im = x.createImageData(w, w);
  for (let v = 0; v < w; v++) for (let u = 0; u < w; u++) im.data.set([...FLOORS[id].at(u, v, false), 255], (v * w + u) * 4);
  x.putImageData(im, 0, 0);
  return pics[id] = c.toDataURL();
}
