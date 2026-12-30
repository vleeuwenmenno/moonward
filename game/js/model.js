// js/model.js - Little Moon Farm: small solid models turned into pixel art, so a vehicle has a proper view from every side
// A model is a list of simple shapes in its own space: u forward, v to its right, z up, in world units.
// bake() looks at it from the south and above, like the rest of the game, and gives one pixel per unit:
// light from the upper left, shade on itself, five tones per material, a soft dark edge and a shadow on the ground.

const KY = .68, KZ = .735; // how much a unit to the south and a unit up count on the screen
const unit = v => { const l = Math.hypot(...v); return v.map(n => n / l); }, LIGHT = unit([-.52, -.24, .82]), FAR = 1e9;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const RAMPS = {
  orange: ['#74312a', '#a94a2d', '#d56c33', '#f29149', '#ffc182'],
  aqua: ['#1d3a5c', '#2a5f86', '#3f8fb4', '#6cc0d8', '#b8ecf4'],
  white: ['#66698a', '#959ab7', '#c2c8dc', '#e5e8f3', '#ffffff'],
  metal: ['#37324c', '#565070', '#7d7896', '#a8a5bd', '#d6d6e6'],
  dark: ['#17132a', '#231e36', '#332d48', '#474160', '#605a7a'],
  tyre: ['#151122', '#211c30', '#30293f', '#443d55', '#5f5872'],
  panel: ['#141c3d', '#1e2e62', '#2d488d', '#4870ba', '#8cbcec'],
  grid: ['#2b3357', '#46548a', '#6377ae', '#8ca5d2', '#c5dcf5'],
  tan: ['#4c2f27', '#724934', '#9c6641', '#c38d5a', '#e6ba82'],
  steel: ['#2c3656', '#46507a', '#5d6b9a', '#8391bd', '#b9c6e4'],
  skin: ['#8a4a3c', '#bb7657', '#e0a27c', '#f4bd92', '#ffdcb8'],
  visor: ['#16244a', '#213c70', '#33507f', '#4a7fb5', '#a8e3ff'],
  red: ['#6e2230', '#a83a40', '#d8564f', '#f07f6c', '#ffb09a'],
  green: ['#2c4a37', '#3f7046', '#5f9e55', '#86cf62', '#c0f090'],
  lamp: ['#e9c56e', '#f7dd92', '#fff3b0', '#fffbe0', '#ffffff'],
  lampOff: ['#6d6886', '#938eac', '#b8b3c8', '#d8d5e2', '#f0eff5'],
  hole: ['#0f0c1c', '#151125', '#1d1830', '#28223d', '#352e4c']
};
for (const k in RAMPS) RAMPS[k] = RAMPS[k].map(hex);

// ---------- shapes ----------
// m is the name of a ramp, or a function of the spot on the shape: (u, v, z, normal) => name, or [name, tones lighter]
export const box = (u, v, z, hu, hv, hz, m, o) => ({ t: 'box', c: [u, v, z], h: [hu, hv, hz], m, ...o });
// a cylinder along axis 0 (u), 1 (v) or 2 (z); l is half its length
export const tube = (axis, u, v, z, r, l, m, o) => ({ t: 'tube', axis, c: [u, v, z], r, l, m, ...o });
export const ball = (u, v, z, ru, rv, rz, m, o) => ({ t: 'ball', c: [u, v, z], h: [ru, rv, rz], m, ...o });
// o.tilt turns a shape around its v axis, nose up when positive. o.glass lets you look through it, o.low cuts off what is lower

// how far a shape reaches from its middle
const reach = s => s.t === 'tube' ? Math.hypot(s.r, s.l) : s.t === 'box' ? Math.hypot(...s.h) : Math.max(...s.h);
function meet(s, o, d, hit) { // the nearest spot in front, as distance; the normal goes into hit
  let ox = o[0] - s.c[0], oy = o[1] - s.c[1], oz = o[2] - s.c[2];
  const along = ox * d[0] + oy * d[1] + oz * d[2]; if (ox * ox + oy * oy + oz * oz - along * along > s.far) return FAR; // the line passes it by
  let dx = d[0], dy = d[1], dz = d[2], cs = 1, sn = 0;
  if (s.tilt) { cs = Math.cos(s.tilt); sn = Math.sin(s.tilt); [ox, oz] = [ox * cs + oz * sn, oz * cs - ox * sn]; [dx, dz] = [dx * cs + dz * sn, dz * cs - dx * sn]; }
  let t = FAR, nx = 0, ny = 0, nz = 0; const O = [ox, oy, oz], D = [dx, dy, dz];
  if (s.t === 'box') {
    let a = -FAR, b = FAR, ax = 0, sg = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(D[i]) < 1e-9) { if (Math.abs(O[i]) > s.h[i]) return FAR; continue; }
      let p = (-s.h[i] - O[i]) / D[i], q = (s.h[i] - O[i]) / D[i], g = -1; if (p > q) { [p, q] = [q, p]; g = 1; }
      if (p > a) { a = p; ax = i; sg = g; } if (q < b) b = q; if (a > b) return FAR;
    }
    if (a < 1e-4) return FAR; t = a; if (ax === 0) nx = sg; else if (ax === 1) ny = sg; else nz = sg;
  } else if (s.t === 'ball') {
    let A = 0, B = 0, C = -1; for (let i = 0; i < 3; i++) { const k = s.h[i] * s.h[i]; A += D[i] * D[i] / k; B += O[i] * D[i] / k; C += O[i] * O[i] / k; }
    const q = B * B - A * C; if (q < 0) return FAR; t = (-B - Math.sqrt(q)) / A; if (t < 1e-4) return FAR;
    nx = (ox + t * dx) / s.h[0] ** 2; ny = (oy + t * dy) / s.h[1] ** 2; nz = (oz + t * dz) / s.h[2] ** 2; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
  } else {
    const k = s.axis, i = (k + 1) % 3, j = (k + 2) % 3, N = [0, 0, 0], A = D[i] * D[i] + D[j] * D[j], Bq = O[i] * D[i] + O[j] * D[j], C = O[i] * O[i] + O[j] * O[j] - s.r * s.r;
    if (A > 1e-9) { const q = Bq * Bq - A * C; if (q >= 0) { const p = (-Bq - Math.sqrt(q)) / A; if (p > 1e-4 && Math.abs(O[k] + p * D[k]) <= s.l) { t = p; N[i] = (O[i] + p * D[i]) / s.r; N[j] = (O[j] + p * D[j]) / s.r; } } }
    if (Math.abs(D[k]) > 1e-9) for (const g of [-1, 1]) { const p = (g * s.l - O[k]) / D[k], a = O[i] + p * D[i], b = O[j] + p * D[j]; if (p > 1e-4 && p < t && a * a + b * b <= s.r * s.r) { t = p; N[0] = N[1] = N[2] = 0; N[k] = g; } }
    if (t === FAR) return FAR; [nx, ny, nz] = N;
  }
  if (s.low !== undefined && o[2] + t * d[2] < s.low) return FAR;
  if (hit) { hit.p = [ox + t * dx, oy + t * dy, oz + t * dz]; hit.w = [nx, ny, nz]; hit.n = s.tilt ? [nx * cs - nz * sn, ny, nz * cs + nx * sn] : [nx, ny, nz]; }
  return t;
}

// a: which way the front points, clockwise from the right, in radians.
// Gives {w, h, ox, oy, px}: RGBA pixels, and where the middle of the underside is in them
export function bake(shapes, a, size = 34, { shadow = true } = {}) {
  for (const s of shapes) s.far = reach(s) ** 2;
  const w = size * 2, h = size * 2, ox = size, oy = Math.round(size * 1.35), px = new Uint8ClampedArray(w * h * 4), ca = Math.cos(a), sa = Math.sin(a);
  const local = (x, y, z) => [x * ca + y * sa, y * ca - x * sa, z], eye = unit(local(0, KZ, KY)), ray = eye.map(v => -v), sun = local(...LIGHT);
  const solid = shapes.filter(s => !s.glass), glass = shapes.filter(s => s.glass), id = new Int16Array(w * h).fill(-1), depth = new Float32Array(w * h), tone = new Float32Array(w * h), mat = new Array(w * h), tint = new Uint8Array(w * h), H = {}, q = {};
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const sx = i + .5 - ox, sy = j + .5 - oy, k = j * w + i, o = local(sx, sy * KY + 80 * KZ, -sy * KZ + 80 * KY);
    let t = FAR, b = -1; for (let n = 0; n < solid.length; n++) { const d = meet(solid[n], o, ray, q); if (d < t) { t = d; b = n; H.p = q.p; H.w = q.w; H.n = q.n; } }
    for (const s of glass) { const d = meet(s, o, ray, q); if (d < t) { const p = o[2] + ray[2] * d; if (p > (s.from || 0)) { const l = q.n[0] * sun[0] + q.n[1] * sun[1] + q.n[2] * sun[2]; tint[k] = l > .965 ? 3 : l > .87 ? 2 : 1; if (b < 0) { depth[k] = d; } } } }
    if (b < 0) continue;
    const s = solid[b], n = H.n, e = o.map((v, c) => v + ray[c] * t + n[c] * .06); let lit = n[0] * sun[0] + n[1] * sun[1] + n[2] * sun[2];
    if (lit > 0) for (const c of solid) if (c !== s && meet(c, e, sun) < 60) { lit *= .25; break; }
    let m = typeof s.m === 'function' ? s.m(H.p[0], H.p[1], H.p[2], H.w) : s.m, up = 0; if (Array.isArray(m)) [m, up] = m;
    id[k] = b; depth[k] = t; mat[k] = RAMPS[m]; tone[k] = (.95 + Math.max(0, lit) * 3 + (n[0] * eye[0] + n[1] * eye[1] + n[2] * eye[2]) * .55) + up;
    if (m === 'lamp') tone[k] = 2.6;
  }
  const put = (k, c, al = 255) => { px[k * 4] = c[0]; px[k * 4 + 1] = c[1]; px[k * 4 + 2] = c[2]; px[k * 4 + 3] = al; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i;
    if (id[k] >= 0) {
      let t = tone[k]; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const n = k + a + b * w; if (id[n] >= 0 && id[n] !== id[k] && depth[k] - depth[n] > 2.2) { t -= 1; break; } }
      let c = mat[k][Math.max(0, Math.min(4, Math.floor(t)))]; if (tint[k]) c = glaze(c, tint[k]); put(k, c); continue;
    }
    let near = null; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const n = k + a + b * w, x = i + a, y = j + b; if (x < 0 || y < 0 || x >= w || y >= h) continue; if (id[n] >= 0) near = mat[n]; }
    if (tint[k]) { let edge = false; for (const n of [k - 1, k + 1, k - w, k + w]) if (!tint[n] && id[n] < 0) edge = true; put(k, edge ? [197, 226, 246] : tint[k] > 1 ? [226, 246, 255] : [143, 196, 232], edge ? 215 : tint[k] === 3 ? 225 : tint[k] === 2 ? 130 : 70); continue; }
    if (near) { put(k, near[0].map(v => v * .62)); continue; }
    if (shadow) { const o = local(i + .5 - ox, (j + .5 - oy) / KY, .05); for (const s of solid) if (meet(s, o, sun) < 80) { put(k, [34, 25, 55], 105); break; } }
  }
  return { w, h, ox, oy, px };
}
const glaze = (c, t) => { const k = t === 3 ? .8 : t === 2 ? .3 : .1, g = t > 1 ? [236, 250, 255] : [143, 196, 232]; return c.map((v, i) => v + (g[i] - v) * k); };

// ---------- ready made pictures ----------
// made the first time something is seen from that side
const made = new Map();
export const have = key => made.has(key);
export function picture(key, shapes, a, size, o) {
  let c = made.get(key); if (c) return c;
  const b = bake(shapes(), a, size, o); c = document.createElement('canvas'); c.width = b.w; c.height = b.h; c.ox = b.ox; c.oy = b.oy;
  c.getContext('2d').putImageData(new ImageData(b.px, b.w, b.h), 0, 0); if (made.size > 400) made.clear(); made.set(key, c); return c;
}
