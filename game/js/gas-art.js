// js/gas-art.js - Little Moon Farm: pictures for the gas tanks, valve, pump and pipes. Placeholders in the shapes of the water tank and the water pipe,
// until they get art of their own. Everything is drawn here and only here, so new art replaces these functions and nothing else.
// It imports nothing: what is going on comes in as state, see drawGas() in gas-ui.js

const edge = '#2d2a3d', steel = '#8993aa', light = '#e6e9f2', shade = '#5d6b9a', dark = '#12172a', brass = '#e0a85a', brassDark = '#7a5030';
// 8x8 pictures for windows and buttons. The large tank carries a wide belt, so the two are not told apart by size alone
export const gasSprites = {
  gtank: ['..OooO..', '.tTttttt', '.tjjjjjt', '.tjqqcjt', '.tjqqcjt', '.tjqqcjt', '.ttttttt', '..k...k.'],
  gtankl: ['.OooooO.', 'tTtttttt', 'tjjjjjjt', 'tjqqccjt', 'oooooooo', 'tjqqccjt', 'tttttttt', '.k....k.'],
  gvalve: ['..rrrr..', '...tt...', '...tt...', 'ootttToo', 'ootttToo', '..tttt..', '........', '........'],
  gpump: ['........', '.tttttt.', 'otjjjjto', 'otjwojto', 'otjowjto', 'otjjjjto', '.tttttt.', '.k....k.'],
  gpipe: ['oo......', 'oO......', 'oO......', 'oooooooo', 'oOOOOOOO', 'oooooooo', '........', '........'],
};

// a window with the level as its height and the gases as bands in it, the most at the bottom. full: 0 to 1, rows: [{ c, part }]
function gauge(R, x, y, w, h, full, rows) {
  R(x, y, w, h, '#1d2a55');
  let left = Math.max(full > 0 ? 1 : 0, Math.round(h * full)), at = y + h;
  rows.forEach((r, i) => { const n = i === rows.length - 1 ? left : Math.min(left, Math.max(1, Math.round(h * full * r.part))); if (n < 1) return; at -= n; left -= n; R(x, at, w, n, r.c); });
  for (let i = 1; i < 4; i++) R(x, y + Math.round(h * i / 4), 2, 1, '#ffffff88');
  R(x + w - 2, y + 1, 1, h - 2, '#ffffff33');
}

// rows, full: the gas in a tank. number(x, y, color): writes which gas it is around the middle x. on: a valve is open or a pump switched on. run: a pump is pumping
export function paintGas(o, R, { rows = [], full = 0, number = null, on = false, run = false, clock = 0 } = {}) {
  const { x, y, w, h } = o;
  R(x + 1, y + h - 1, w, 2, '#4a354066');
  if (o.k === 'gtank' || o.k === 'gtankl') {
    const t = y - 6;
    R(x + 1, t, w - 2, h + 6, steel); R(x + 1, t, w - 2, 2, light); R(x, t + 2, 1, h, shade); R(x + w - 1, t + 2, 1, h, shade);
    R(x + (w >> 1) - 2, t - 2, 4, 2, brass); // a brass neck; water tanks have none
    gauge(R, x + 3, t + 3, w - 6, h - 6, full, rows);
    if (o.k === 'gtankl') { R(x, t + 6, 2, 3, brass); R(x + w - 2, t + 6, 2, 3, brass); }
    R(x + 1, y + h - 8, w - 2, 7, dark);
    number?.(x + (w >> 1), y + h - 7, full > .95 ? '#ff9a90' : full > 0 ? '#9df08a' : '#8993aa');
    return;
  }
  if (o.k === 'gvalve') {
    R(x, y + 3, w, 4, brassDark); R(x, y + 4, w, 2, brass); R(x + 3, y + 1, 6, 7, edge); R(x + 4, y + 2, 4, 5, steel);
    // the handle lies along the pipe when it is open and across it when it is closed
    if (on) { R(x + 2, y - 1, 8, 2, '#9df08a'); R(x + 5, y, 2, 2, light); } else { R(x + 5, y - 4, 2, 7, '#ff7468'); R(x + 5, y + 2, 2, 1, light); }
    return;
  }
  const a = run ? clock * 10 : .7;
  R(x, y + 6, w, 4, brassDark); R(x, y + 7, w, 2, brass); R(x + 2, y - 2, w - 4, 13, edge); R(x + 3, y - 1, w - 6, 11, steel); R(x + 3, y - 1, w - 6, 1, light);
  R(x + 4, y + 1, 7, 7, dark);
  for (let i = 0; i < 3; i++) R(x + 7 + Math.round(Math.cos(a + i * 2.094) * 2), y + 4 + Math.round(Math.sin(a + i * 2.094) * 2), 1, 1, '#cbd3df');
  R(x + 11, y + 1, 1, 2, run ? '#9df08a' : on ? '#ffe08a' : '#ff7468');
  R(x + 11, y + 5, 1, 3, brass); R(x + 12, y + 6, 1, 1, brass); // which way it pumps
}

// one pipe between two points: first across, then up or down. flow: 1 or -1 when gas runs along it, with the color of that gas. loose: it is too short, so it carries nothing
export function paintGasPipe([x0, y0], [x1, y1], R, { flow = 0, color = light, clock = 0, loose = false } = {}) {
  const across = Math.abs(x1 - x0), long = across + Math.abs(y1 - y0), top = Math.min(y0, y1);
  const at = i => i <= across ? [x0 + Math.sign(x1 - x0) * i, y0] : [x1, y0 + Math.sign(y1 - y0) * (i - across)];
  R(Math.min(x0, x1) - 1, y0 - 1, across + 4, 4, brassDark); R(x1 - 1, top - 1, 4, long - across + 4, brassDark);
  R(Math.min(x0, x1), y0, across + 2, 2, loose ? '#ff7468' : brass); R(x1, top, 2, long - across + 2, loose ? '#ff7468' : brass);
  if (loose) return;
  for (let i = 0; i <= long; i += 8) R(...at(i), 2, 2, '#ffd9a0');
  if (flow) for (let i = (clock * 16 | 0) % 12; i <= long; i += 12) for (const n of [i, i + 2]) if (n <= long) R(...at(flow > 0 ? n : long - n), 2, 2, color);
}
export function paintPort([x, y], R, color) { R(x - 1, y - 1, 4, 4, edge); R(x, y, 2, 2, color); }
