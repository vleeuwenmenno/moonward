// js/astro.js - Little Moon Farm: the astronaut, drawn from the front, the back and the side, in a suit or in ordinary clothes
// Every picture is put together from a head, a body, arms and legs, gets a soft dark edge and is kept for the next time.

const C = { W: '#ffffff', w: '#e5e8f3', g: '#c2c8dc', d: '#959ab7', D: '#66698a', V: '#33507f', v: '#213c70', h: '#a8e3ff', b: '#4a7fb5', O: '#f7a45c', o: '#d56c33', R: '#e06656', k: '#37324c', G: '#86cf62', T: '#8b8fae', t: '#a8a5bd',
  S: '#f4bd92', s: '#dc9f78', H: '#7a4a35', n: '#5f3628', l: '#99633f', e: '#352640', p: '#e88f7d', C: '#e08558', c: '#b95d42', y: '#f3d9ae', J: '#5b6fa6', j: '#435286', B: '#ead5b4', x: '#c2a988' };
const EDGE = '#2a2340';

const HELMET = {
  front: ['..wWWWww..', '.wWWWWwwg.', 'wWvvvvvvgg', 'wvhhVVVVvg', 'wvhVVVVVvg', 'gvVVVVVbvd', 'ggvvvvvvgd', '.ggggggdd.'],
  side: ['..wWWWww..', '.wWWWWwwg.', 'wWWWvvvvvg', 'wWWvVVhhVv', 'wwwvVVVhVv', 'wwgvbVVVVv', 'ggggvvvvvg', '.gggggddd.'],
  back: ['..wWWWww..', '.wWWWWwwg.', 'wWWWWwwwgg', 'wWWwwwwggg', 'wwwwwwgggd', 'wwwwwggggd', 'gwwwggggdd', '.gggggddd.']
};
const HEAD = {
  front: ['..HHHHHH..', '.HlllHHHn.', 'HHlHHHHHHn', 'HHSSHSSSHn', 'HSeSSSeSSn', '.SeSSSeSs.', '.pSSSSSps.', '..SSSSss..'],
  side: ['..HHHHHH..', '.HlllHHHH.', 'HHlHHHHHHH', 'HHHHHHSSSH', 'nHHHSSSeS.', '.nHsSSSeSS', '.nHSSSSpS.', '..sSSSSs..'],
  back: ['..HHHHHH..', '.HlllHHHn.', 'HHllHHHHHn', 'HHHHHHHHHn', 'HHHHHHHHnn', 'nHHHHHHHnn', '.nHHHHnnn.', '..ssssss..']
};
const SUIT = {
  front: ['gwwwwwgg', 'wwRRkGgg', 'wwwwwwgg', 'OOOOOOoo', 'wwwwwggd', 'gwwwgggd'],
  side: ['.wwwwgg.', '.wwwwgg.', '.wwwwgg.', '.OOOOoo.', '.wwwggd.', '.gwwggd.'],
  back: ['gwwwwwgg', 'wwwwwwgg', 'wwwwwwgg', 'OOOOOOoo', 'wwwwwggd', 'gwwwgggd']
};
const SHIRT = {
  front: ['CCyyyyCc', 'CCCCCCCc', 'yyyyyyyx', 'CCCCCCCc', 'CCCCCCcc', 'JJJJJJjj'],
  side: ['.CCCCCc.', '.CCCCCc.', '.yyyyyx.', '.CCCCCc.', '.CCCCcc.', '.JJJJjj.'],
  back: ['CCCCCCCc', 'CCCCCCCc', 'yyyyyyyx', 'CCCCCCCc', 'CCCCCCcc', 'JJJJJJjj']
};
const PACK = { front: null, side: ['tT', 'tT', 'RT', 'tT', 'TD'], back: ['.tttTT.', 'tTTTTTD', 'tToooTD', 'tTTTTTD', 'tTGTRTD', '.TTTDD.'] };

const W = 20, H = 25, OX = 10, OY = 22, made = new Map();
// o: {face: 'front' | 'side' | 'back', suit: 0 none, 1 legs, 2 body, 3 pack, 4 helmet, step: 0 standing, 1 left, 2 passing, 3 right, arm: how high a working arm is, or null, blink, flip}
export function astroPicture({ face = 'front', suit = 4, step = 0, arm = null, blink = 0, flip = 0 }) {
  const key = [face, suit, step, arm, blink, flip].join(), was = made.get(key); if (was) return was;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (flip) { g.translate(W, 0); g.scale(-1, 1); }
  const R = (x, y, w, h, q) => { g.fillStyle = C[q]; g.fillRect(OX + x, OY + y, w, h); };
  const art = (rows, x, y) => rows.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') R(x + i, y + j, 1, 1, blink && q === 'e' ? 'S' : q); }));
  const [L, l2, shoe, sole] = suit > 0 ? ['w', 'g', 'd', 'D'] : ['J', 'j', 'B', 'x'], up = step === 1 || step === 3 ? -1 : 0, swing = step === 1 ? 1 : step === 3 ? -1 : 0;
  const [A, a2, hand] = suit > 1 ? ['w', 'g', 'd'] : ['C', 'c', 'S'];
  // legs
  if (face === 'side') {
    const leg = (dx, lift, p, q) => { R(-2 + Math.round(dx / 2), -4, 3, 2, p); R(-2 + dx, -3 - lift, 3, 2, p); R(-2 + dx + 2, -3 - lift, 1, 2, q); R(-2 + dx, -1 - lift, 4, 1, shoe); R(-2 + dx, -1 - lift, 1, 1, sole); };
    if (swing) { leg(-2 * swing, swing > 0 ? 1 : 0, l2, l2); leg(2 * swing, swing < 0 ? 1 : 0, L, l2); } else { leg(step === 2 ? 1 : 0, step === 2 ? 1 : 0, l2, l2); leg(0, 0, L, l2); }
  } else for (const [x, lift] of [[-4, swing > 0 ? 1 : 0], [1, swing < 0 ? 1 : 0]]) { R(x, -4, 3, 3 - lift, L); R(x + 2, -4, 1, 3 - lift, l2); R(x, -1 - lift, 3, 1, shoe); R(x + 2, -1 - lift, 1, 1, sole); }
  if (up) { R(face === 'side' ? -3 : -4, -5, face === 'side' ? 6 : 7, 1, L); R(face === 'side' ? 2 : 3, -5, 1, 1, l2); } // the body goes up a little, so the legs get longer
  // arms, body, pack, head
  const side = (x, dy, p, q, wk) => { R(x, -9 + up + dy, 2, 4, p); R(x + 1, -9 + up + dy, 1, 4, q); R(x, (wk < 0 ? -10 : -5) + up + dy, 2, 1, hand); };
  if (face === 'side' && suit > 2) art(PACK.side, -5, -10 + up);
  if (face !== 'side') { side(-6, swing > 0 ? -1 : 0, A, A, 0); side(4, arm !== null ? arm - 2 : swing < 0 ? -1 : 0, A, a2, arm !== null ? -1 : 0); }
  art((suit > 1 ? SUIT : SHIRT)[face], -4, -10 + up);
  if (face === 'back' && suit > 2) art(PACK.back, -4, -11 + up);
  if (face === 'side') { if (arm !== null) { R(0, -9 + up, 2, 2, a2); R(1, -8 + up + Math.min(0, arm), 4, 2, A); R(5, -8 + up + Math.min(0, arm), 1, 2, hand); } else { R(-1, -9 + up, 2, 2, a2); R(-1 - swing, -7 + up, 2, 2, a2); R(-1 - swing * 2, -5 + up, 2, 1, hand); } }
  art((suit > 3 ? HELMET : HEAD)[face], -5, -18 + up);
  // the soft edge around all of it
  const im = g.getImageData(0, 0, W, H), d = im.data, on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] === 255, edge = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) edge.push([x, y]);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = EDGE; for (const [x, y] of edge) g.fillRect(x, y, 1, 1);
  c.ox = OX; c.oy = OY; if (made.size > 300) made.clear(); made.set(key, c); return c;
}

// Which way someone faces follows from the way they went the last few steps, so a corner in a path does not make them flicker
export function turnTo(e, dx, dy, went) {
  const d = Math.hypot(dx, dy); if (d < 1e-6) return; const k = Math.min(1, went / 6);
  e.hx = (e.hx || 0) * (1 - k) + dx / d * k; e.hy = (e.hy || 0) * (1 - k) + dy / d * k;
  const across = Math.abs(e.hx) * (e.face === 'side' ? 1.25 : .95), along = Math.abs(e.hy);
  e.face = across >= along ? 'side' : e.hy > 0 ? 'front' : 'back';
}
// stand still and work on something: face it
export function lookAt(e, r) {
  const x = Math.max(r.x - e.x, 0, e.x - r.x - r.w), y = r.y - e.y > 0 ? r.y - e.y : r.y + r.h - e.y < 0 ? r.y + r.h - e.y : 0;
  e.face = x > Math.abs(y) ? 'side' : y > 0 ? 'front' : 'back';
}
