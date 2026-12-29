// js/base-art.js - Little Moon Farm: paints the base: walls, floors, doorways, and the shade at night
import { gm } from './state.js';
import { BX, BY, DX, DY, NIGHT, T, baseC, darkC, nightC, slab } from './world.js';
import { isTube, join, newRooms, roomOf, shapeDepth, shapeOf } from './rooms.js';
import { FLOORS, floorOf } from './floors.js';
import { domePixel } from './orchard-art.js';

const LIGHT = [232, 240, 248], BLUE = [116, 142, 172], DARK = [74, 66, 96], LEAF = [82, 126, 84];
const mul = (c, f) => c.map(v => v * f);

// the wall at depth d. Straight walls are the same everywhere; a curve gets lighter towards the sun and darker away from it
function wall(s, u, v, d, x, y) {
  let light = 0, nx = 0, ny = 0;
  if (s.tube || s.q.some(q => q > 14)) {
    nx = shapeDepth(s, u - 1, v) - shapeDepth(s, u + 1, v); ny = shapeDepth(s, u, v - 1) - shapeDepth(s, u, v + 1); // points outward
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    light = -(nx + ny) * Math.min(1, Math.abs(nx * ny) * 3); // nothing on a straight wall, so it joins the ones beside it
  }
  if (s.glass) return glassWall(s, u, v, d, light, Math.abs(ny) > Math.abs(nx) ? u : v);
  if (d < 2) return mul(LIGHT, light < 0 ? 1 + light * .12 : 1 + light * .06);
  if (d >= 5) return s.kind === 'green' && s.floor && s.floor !== 'garden' ? LEAF : light > .5 ? [86, 78, 110] : DARK;
  if (!s.tube) return mul(BLUE, 1 + light * .16);
  // the wall of a tube is glass between ribs
  const along = s.arc >= 0 ? arcAlong(s, u, v) : Math.abs(ny) > Math.abs(nx) ? x : y, p = ((along % 8) + 8) % 8;
  if (p < 2) return mul(p < 1 ? [176, 192, 212] : [134, 152, 180], 1 + light * .12);
  if (d < 3) return mul([84, 138, 172], 1 + light * .15);
  return p === 3 || p === 4 && d >= 4 ? [196, 234, 246] : mul(d < 4 ? [104, 172, 206] : [78, 132, 174], 1 + light * .15);
}
// the wall of a glass corridor or round greenhouse: panes of 14 between thin white bars, on a foot of leaves
const GLASS = [[206, 246, 228], [134, 212, 188], [92, 176, 158]], FOOT = [[74, 122, 78], [58, 98, 70], [96, 150, 84], [66, 110, 74]];
function glassWall(s, u, v, d, light, straight) {
  const along = Math.floor(s.arc >= 0 ? arcAlong(s, u, v, 42) : s.form === 'dome' ? (Math.atan2(v - 28, u - 28) / Math.PI + 1) * 84 : straight), p = along % 14;
  if (d < 2) return mul([232, 246, 240], 1 + light * (light < 0 ? .12 : .06));
  if (d >= 5) return FOOT[(along * 5 + (d >= 6 ? 3 : 0) + (along >> 2)) % 4];
  if (p === 13) return mul([238, 248, 242], 1 + light * .08);
  if (p === 0) return mul([138, 170, 164], 1 + light * .12);
  const k = Math.floor(d) - 2, glint = p + k; // a slanting reflection in every pane
  return glint === 5 || glint === 6 ? [240, 255, 248] : glint === 8 ? [186, 240, 218] : mul(GLASS[k], 1 + light * .15);
}
// the roof is glass too: soft reflections on the floor below it
function roof(s, u, v, x, y) {
  if (s.form === 'dome') {
    const r = Math.hypot(u - 28, v - 28), a = Math.atan2(v - 28, u - 28) * 180 / Math.PI;
    if (r > 14 && r < 16.5 && a < -100 && a > -170 || r > 11 && r < 12.5 && a < -115 && a > -150) return 1.16;
    return r > 17 && r < 18.5 && a > 15 && a < 75 ? .92 : 1;
  }
  const p = (x + y) % 56, q = p < 0 ? p + 56 : p; // 56 long, so it runs on from piece to piece
  return q < 5 ? 1.12 : q > 7 && q < 10 ? 1.08 : 1;
}
// how far along the bend, measured on the middle line, with a rib in both openings
function arcAlong(s, u, v, n = 48) {
  const f = [T - u, T - v, u, v], a = Math.atan2(f[s.arc], f[(s.arc + 1) % 4]);
  return Math.floor(a / (Math.PI / 2) * n);
}

// one room without its doorways. set(x, y, colour) gets places in the world
function paintRoom(s, X, Y, floor, set) {
  const at = FLOORS[floor].at;
  for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) {
    const d = shapeDepth(s, u + .5, v + .5), x = X + u, y = Y + v;
    if (d < 0) continue;
    if (s.kind === 'bigdome') { set(x, y, domePixel(s.turn, u, v, d, at(x, y, false), s.panes)); continue; }
    if (d < 7) { set(x, y, wall(s, u + .5, v + .5, d, x, y)); continue; }
    let c = at(x, y, u === 0 || v === 0);
    if (s.glass) c = mul(c, roof(s, u + .5, v + .5, x, y));
    set(x, y, d < 11 ? mul(c, .8) : c);
  }
}

// the doorway on side i of the square at X, Y. Two tubes share a thin ring; anything else gets a bulkhead: a frame, two lamps and a sill
function paintDoor(X, Y, i, ring, set, dim) {
  const place = (e, a) => i === 0 ? [X + T + e, Y + 28 + a] : i === 2 ? [X - 1 - e, Y + 28 + a] : i === 1 ? [X + 28 + a, Y + T + e] : [X + 28 + a, Y - 1 - e];
  for (let e = -4; e < 4; e++) for (let a = -24; a < 24; a++) {
    const A = Math.abs(a + .5), E = Math.abs(e + .5), [x, y] = place(e, a), lit = i % 2 ? (i === 1 ? e : -1 - e) : i === 0 ? e : -1 - e; // -4 is the side the light comes from
    if (ring) {
      if (E > 2 || A > 22) continue;
      if (A < 13) { if (E < 1) dim(x, y, lit < 0 ? .7 : 1.12); }
      else set(x, y, A > 21 || E > 1 ? A > 21 ? [142, 154, 178] : lit < 0 ? [206, 216, 230] : [120, 134, 162] : A < 14 ? DARK : [168, 182, 204]);
      continue;
    }
    if (A < 11) { // the sill
      if (E > 3) continue;
      if (E > 2) dim(x, y, .55);
      else if (E > 1) set(x, y, ((a + e) % 4 + 4) % 4 < 2 ? [232, 184, 92] : [66, 58, 86]);
      else set(x, y, lit < 0 ? [186, 196, 214] : [138, 148, 172]);
    } else if (E > 3 || A > 23 || A < 12) set(x, y, DARK);
    else if (A > 14 && A < 18 && E < 2) set(x, y, A > 15 && A < 17 && E < 1 ? [255, 236, 180] : E < 1 || A > 15 && A < 17 ? [255, 186, 96] : [120, 92, 92]);
    else if (A > 20 && A < 21 && E < 1) set(x, y, [120, 134, 162]);
    else set(x, y, lit === -3 || A > 22 && a < 0 ? [244, 248, 252] : lit === 2 || A > 22 ? [142, 154, 180] : [198, 208, 224]);
  }
}

const inkOf = (im, X, Y) => [(x, y, c) => { const k = ((y - Y) * im.width + x - X) * 4; if (x >= X && y >= Y && x < X + im.width && y < Y + im.height) { im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; } },
  (x, y, f) => { const k = ((y - Y) * im.width + x - X) * 4; for (let i = 0; i < 3; i++) im.data[k + i] = Math.min(255, im.data[k + i] * f); }];

// a thin strip of brass where two different floors meet without a wall in between
function paintStrip(s, X, Y, i, set) {
  for (let a = 0; a < T; a++) for (const e of [-1, 0]) if (shapeDepth(s, i ? a + .5 : T - .5, i ? T - .5 : a + .5) >= 7) set(X + (i ? a : T + e), Y + (i ? T + e : a), e ? [216, 178, 112] : [128, 92, 74]);
}

// the doorways of the whole base, each once: [X, Y, side, ring]
let doors = [];

export function paintBase() {
  doors = [];
  if (!gm.S.rooms.length) { gm.BQ = { x: 0, y: 0, w: 1, h: 1 }; baseC.width = nightC.width = baseC.height = nightC.height = 1; return; }
  const xs = gm.S.rooms.map(r => r[0]), ys = gm.S.rooms.map(r => r[1]), lx = Math.min(...xs), ly = Math.min(...ys), q = gm.BQ = { x: BX + (lx - 1) * T, y: BY + (ly - 1) * T };
  q.w = BX + (Math.max(...xs) + 2) * T - q.x; q.h = BY + (Math.max(...ys) + 2) * T - q.y;
  baseC.width = nightC.width = q.w; baseC.height = nightC.height = q.h;
  const x = baseC.getContext('2d'), im = x.createImageData(q.w, q.h), [set, dim] = inkOf(im, q.x, q.y), strips = [];
  for (const r of gm.S.rooms) {
    const s = gm.SH.get(r[0] + ',' + r[1]); if (!s) continue;
    const X = BX + r[0] * T, Y = BY + r[1] * T;
    paintRoom(s, X, Y, floorOf(r), set);
    for (const i of [0, 1]) if (s.c[i] === 2) { const b = roomOf(r[0] + DX[i], r[1] + DY[i]); if ((r[4] || b[4]) && floorOf(r) !== floorOf(b)) strips.push([s, X, Y, i]); }
    for (const i of [0, 1]) if (s.c[i] === 1) doors.push([X, Y, i, s.tube && !!gm.SH.get((r[0] + DX[i]) + ',' + (r[1] + DY[i]))?.tube]);
  }
  for (const l of strips) paintStrip(...l, set);
  for (const [X, Y, i, ring] of doors) paintDoor(X, Y, i, ring, set, dim);
  x.putImageData(im, 0, 0);
  // the night: a flat shade with the base cut out, and only a hint of it indoors
  const n = nightC.getContext('2d'), tint = document.createElement('canvas'), t = tint.getContext('2d'), IN = 'rgba(50,16,50,.18)';
  tint.width = q.w; tint.height = q.h; t.drawImage(baseC, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = IN; t.fillRect(0, 0, q.w, q.h);
  n.fillStyle = NIGHT; n.fillRect(0, 0, q.w, q.h); n.globalCompositeOperation = 'destination-out'; n.drawImage(baseC, 0, 0); n.globalCompositeOperation = 'source-over'; n.drawImage(tint, 0, 0);
  if (!gm.S.lockOff) { const k = gm.LK, r = k.dx ? { x: Math.min(k.ex, k.ex + k.dx * 29), y: k.ey - 26, w: 29, h: 43 } : slab(k, 0, 29, 17); n.fillStyle = IN; n.clearRect(r.x - q.x, r.y - q.y, r.w, r.h); n.fillRect(r.x - q.x, r.y - q.y, r.w, r.h); }
}

// the shade in rooms without power: darkWin for rooms without a window, darkLit for those with one, and for glass
export function paintDark() {
  if (!gm.S.rooms.length) { darkC.width = darkC.height = 1; gm.darkWin = gm.darkLit = null; return; }
  const W = gm.BQ.w, H = gm.BQ.h, win = new Set(gm.S.wall.filter(m => m.k === 'window').map(m => m.at[0] + ',' + m.at[1])), sheet = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const w = sheet(), l = sheet(), wi = w.getContext('2d').createImageData(W, H), li = l.getContext('2d').createImageData(W, H);
  for (const [key, s] of gm.SH) {
    const [gx, gy] = key.split(',').map(Number), to = win.has(key) || s.glass ? li : wi;
    for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) { if (shapeDepth(s, u + .5, v + .5) < 5) continue; const k = ((BY + gy * T + v - gm.BQ.y) * W + BX + gx * T + u - gm.BQ.x) * 4; to.data[k] = 11; to.data[k + 1] = 10; to.data[k + 2] = 36; to.data[k + 3] = 255; }
  }
  for (const [X, Y, i, ring] of doors) if (!ring) for (const a of [-18, 14]) for (let e = -2; e < 2; e++) for (let b = 0; b < 4; b++) { // the lamps in the doorways are out as well
    const x = X + (i ? 28 + a + b : T + e) - gm.BQ.x, y = Y + (i ? T + e : 28 + a + b) - gm.BQ.y; wi.data.set([11, 10, 36, 255], (y * W + x) * 4);
  }
  w.getContext('2d').putImageData(wi, 0, 0); l.getContext('2d').putImageData(li, 0, 0); gm.darkWin = w; gm.darkLit = l;
  darkC.width = W; darkC.height = H; const x = darkC.getContext('2d'); x.drawImage(w, 0, 0); x.drawImage(l, 0, 0);
}

// the lamps of the bulkheads at night
export function doorLamps(glow, ni) {
  if (ni <= 0) return;
  for (const [X, Y, i, ring] of doors) if (!ring) { const x = X + (i ? 28 : T), y = Y + (i ? T : 28); if (x < gm.camX - 20 || y < gm.camY - 20 || x > gm.camX + gm.VW + 20 || y > gm.camY + gm.VH + 20) continue; for (const a of [-16, 16]) glow(x + (i ? a : 0), y + (i ? 0 : a), 11, '#ffc46b', .45 * ni); }
}

// ---------- pictures for the menus, and the ghost while placing ----------
const pics = new Map(), PAD = 4;
function picture(s, floor, X = 0, Y = 0) {
  const key = [s.kind, s.turn, s.c, s.full, s.flat, floor, X & 255, Y & 255].join();
  if (pics.has(key)) return pics.get(key);
  const c = document.createElement('canvas'); c.width = c.height = T + PAD * 2;
  const x = c.getContext('2d'), im = x.createImageData(c.width, c.height), [set, dim] = inkOf(im, X - PAD, Y - PAD);
  paintRoom(s, X, Y, floor, set);
  s.c.forEach((n, i) => { if (n === 1) paintDoor(X, Y, i, s.tube && s.near?.[i], set, dim); });
  x.putImageData(im, 0, 0);
  if (pics.size > 80) pics.clear();
  pics.set(key, c);
  return c;
}
const urls = {};
// a shape for the row of buttons, in 18 by 18 big pixels. The ends of a tube are open, so you see where it leads
export function shapePic(kind, turn = 0) {
  const k = kind + turn;
  if (urls[k]) return urls[k];
  const s = shapeOf([0, 0, kind, turn], () => null), c = document.createElement('canvas'), x = c.getContext('2d'), n = 18;
  c.width = c.height = n;
  if (s.tube) s.c = s.open.map(Number);
  const at = (i, j) => i < 0 || j < 0 || i >= n || j >= n ? s.tube ? 9 : -1 : shapeDepth(s, (i + .5) * T / n, (j + .5) * T / n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = at(i, j); if (d < 0) continue;
    const edge = [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => at(i + a, j + b) < 0);
    x.fillStyle = edge ? s.glass ? '#e4f8ee' : '#e8f0f8' : d < 7 ? s.glass ? '#7fd0b4' : s.tube ? '#68acce' : '#748eac' : s.glass || kind === 'green' ? (i + j) % 6 === 0 ? '#9fc089' : '#86a074' : (j % 3 === 2 ? '#8f5f42' : '#b07a54'); x.fillRect(i, j, 1, 1);
  }
  return urls[k] = c.toDataURL();
}
// the ghost: the room as it will be, with an arrow at every open end, green where it joins the base
export function ghostRoom(g, o) {
  const l = newRooms({ ...o, kind: o.k }, Math.floor((o.x - BX + 1) / T), Math.floor((o.y - BY + 1) / T));
  // the quarters of a dome are neighbours of each other before they are built
  const at = (x, y) => l.find(q => q[0] === x && q[1] === y) || roomOf(x, y);
  l.map(r => ghostPart(g, r, at)).forEach((s, i) => arrows(g, l[i], s));
}
function ghostPart(g, r, at) {
  const X = BX + r[0] * T, Y = BY + r[1] * T, next = i => at(r[0] + DX[i], r[1] + DY[i]);
  const corner = i => { const j = (i + 1) % 4, a = next(i), b = next(j), d = at(r[0] + DX[i] + DX[j], r[1] + DY[i] + DY[j]); return !!d && join(a, d, j) === 2 && join(b, d, i) === 2; };
  const s = shapeOf(r, next, corner); s.near = [0, 1, 2, 3].map(i => isTube(next(i)?.[2]));
  g.drawImage(picture(s, floorOf(r), X, Y), X - PAD, Y - PAD);
  return s;
}
function arrows(g, r, s) {
  const X = BX + r[0] * T, Y = BY + r[1] * T;
  g.globalAlpha = 1;
  for (let i = 0; i < 4; i++) if (s.open[i] && s.c[i] !== 2) {
    const n = 3 - Math.round((Math.sin(gm.clock * 4) + 1) / 2), cx = X + 28 + DX[i] * (24 - n), cy = Y + 28 + DY[i] * (24 - n);
    for (const [grow, col] of [[1, '#211b35'], [0, s.c[i] ? '#9df08a' : '#fff3c0']]) { g.fillStyle = col; for (let k = -grow; k < 4 + grow; k++) { const w = Math.min(4, 4 - k) + grow, x = cx + DX[i] * k, y = cy + DY[i] * k; DX[i] ? g.fillRect(x, y - w, 1, w * 2) : g.fillRect(x - w, y, w * 2, 1); } }
  }
}
