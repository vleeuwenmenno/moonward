// js/scout.js - Moonward: the scanner of the scout. A scan makes the land in a wide circle known on the map, and shows how much ore there is in every field.
// What is remembered is one short number for each region of 400 x 400 units: gm.S.seen[region] = SCANNED instead of 1 (see map.js), about 10 characters in a save. How much is left in a field follows
// from the land and from what was mined, so it is never saved and always right.
import { gm } from './state.js';
import { $, LIM, setHTML } from './core.js';
import { ITEMN, ORES, ic } from './data.js';
import { sfx } from './audio.js';
import { P, leftOf } from './sim.js';
import { RG, oresOf } from './terrain.js';
import { mapTo, scanRegion, scanned } from './map.js';
import { driven, infoOf } from './vehicles.js';
import { useGas } from './buggy.js';
import { float, hud, isOn, panel } from './ui.js';
import { gasMeter, meters } from './meter.js';
import { unitText } from './gas.js';
import { addMark, hasMarks, markWhy } from './marks.js';
import { save } from './save.js';
import { timeText } from './time.js';

// r: how far it looks, gas: what one scan takes, time: how long it takes, rest: seconds until the next one
export const SCAN = { r: 1600, gas: 2, time: 2.5, rest: 10 };
// gm.scan: { S, x, y, t, todo: regions that are still to come, nearest first, n: how many there were }. Not in a save: a scan that is cut off keeps what it found
const running = () => gm.scan?.S === gm.S ? gm.scan : null;
const resting = () => gm.scanRest?.S === gm.S ? Math.max(0, gm.scanRest.till - gm.clock) : 0;
export const scout = () => { const v = driven(); return v && infoOf(v).scan ? v : null; };
const around = (x, y) => {
  const l = [], n = Math.ceil(SCAN.r / RG), a = Math.floor(x / RG), b = Math.floor(y / RG);
  for (let j = b - n; j <= b + n; j++) for (let i = a - n; i <= a + n; i++) { const d = Math.hypot((i + .5) * RG - x, (j + .5) * RG - y); if (d <= SCAN.r && Math.abs(i * RG) < LIM && Math.abs(j * RG) < LIM) l.push([d, i, j]); }
  return l.sort((p, q) => p[0] - q[0]);
};
const fresh = () => around(P.x, P.y).filter(([, i, j]) => !scanned(i, j));
// why it cannot scan now, or ''
export function scanWhy() {
  const v = scout();
  return !v ? 'You need to sit in the scout' : running() ? 'Scanning' : resting() ? `Ready in ${timeText(Math.ceil(resting()))}` : !fresh().length ? 'Everything in reach is scanned. Drive further'
    : v.flat || v.e < SCAN.gas ? `A scan takes ${unitText(SCAN.gas)} of hydrogen` : '';
}
export function startScan() {
  if (scanWhy()) { sfx('no'); return; }
  const todo = fresh(); useGas(SCAN.gas);
  gm.scan = { S: gm.S, x: P.x, y: P.y, t: 0, todo, n: todo.length }; sfx('ice'); hud();
}
// the circle grows from the scout outward, so there are never many regions in one frame. It also ends when the driver steps out
export function scanStep(dt) {
  if (isOn('scan') && !scout()) panel(null);
  const s = running(); if (!s) return;
  s.t += dt; const far = SCAN.r * s.t / SCAN.time;
  while (s.todo.length && s.todo[0][0] <= far) { const [, i, j] = s.todo.shift(); scanRegion(i, j); }
  if (s.todo.length) return;
  gm.scan = null; gm.scanRest = { S: gm.S, till: gm.clock + SCAN.rest }; sfx('tink'); float('Scan ready. The map shows it', P.x, P.y - 30, '#c9f29b'); save(); hud();
}
export const scanPart = () => { const s = running(); return s ? Math.min(1, s.t / SCAN.time) : 0; };

// The ore fields in lists of nodes: { k, x, y, n: how much is left }. A field can lie in more than one region, so give the regions together
export function fieldsOf(lists) {
  const by = new Map();
  for (const l of lists) for (const o of l) if (o.a && !o.dead && !gm.S.cleared?.[o.id]) { const f = by.get(o.a) || { k: o.k, x: 0, y: 0, n: 0, c: 0 }; f.x += o.x + o.w / 2; f.y += o.y + o.h / 2; f.n += leftOf(o); f.c++; by.set(o.a, f); }
  return [...by.values()].map(f => ({ k: f.k, x: f.x / f.c, y: f.y / f.c, n: f.n }));
}
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export const wayTo = (x, y) => WAYS[(Math.round(Math.atan2(y - P.y, x - P.x) / (Math.PI / 4)) + 8) % 8];

let last = null; // what the window shows: kept until someone drives on, or something was scanned or mined
function survey() {
  const key = [Math.floor(P.x / 100), Math.floor(P.y / 100), gm.seenV, Object.keys(gm.S.mined).length].join();
  if (last?.S === gm.S && last.key === key && last.done) return last;
  const until = performance.now() + 5, by = {}, lists = []; let done = true, any = false;
  for (const [, i, j] of around(P.x, P.y)) if (scanned(i, j)) {
    any = true; const l = oresOf(i, j, until); if (l) lists.push(l); else done = false;
  }
  for (const f of fieldsOf(lists)) if (f.n > 0) { const q = by[f.k] ??= { fields: 0, sum: 0, best: f }; q.fields++; q.sum += f.n; if (f.n > q.best.n) q.best = f; }
  return last = { S: gm.S, key, done, any, by };
}
export function scannerPanel() {
  const v = scout(), why = scanWhy(), s = running(), r = survey(), d = v && infoOf(v), here = markWhy();
  if (!v) { setHTML($('scaninfo'), '<p>Climb into the scout to use its scanner.</p>'); return; }
  const rows = ORES.filter(k => r.by[k]).map(k => { const { best: b, fields, sum } = r.by[k], t = Math.round(Math.hypot(b.x - P.x, b.y - P.y) / d.fast);
    return `<div class="item scanrow">${ic(k)}<div>${ITEMN[k]}<small>${fields} field${fields === 1 ? '' : 's'}, ${sum} in all. The richest has ${b.n}, ${timeText(Math.max(1, t))} to the ${wayTo(b.x, b.y)}</small></div><button class="carbtn" data-x="bug:see-${k}" aria-label="Show the richest ${ITEMN[k].toLowerCase()} field on the map">Show</button></div>`; });
  setHTML($('scaninfo'), `<p>A scan makes the land far around you known on the map, with the ore in every field. It takes ${unitText(SCAN.gas)} of hydrogen.</p>
<button class="go" data-x="bug:scan" ${why ? 'disabled' : ''}>${s ? `Scanning ${Math.floor(scanPart() * 100)}%` : 'Scan'}</button>${why && !s ? `<p class="note">${why}.</p>` : ''}${meters(gasMeter(d.gas, v.flat ? 0 : d.air + (gm.buggyV > 0 ? d.use : 0), 'in'))}
<div class="cap"><span>Ore around you</span></div>${rows.length ? rows.join('') : `<p class="note">${r.any ? r.done ? 'No ore left in the land around you.' : 'Working it out…' : 'Nothing is scanned here yet.'}</p>`}
<div class="gaslet"><button data-x="bug:map">Open the map</button>${hasMarks() ? `<button data-x="bug:mark" ${here ? 'disabled' : ''}>Put a beacon here</button>` : ''}</div>`);
}
export function scoutCmd(k, arg) {
  if (k === 'scan') { startScan(); return true; }
  if (k === 'map') { mapTo(P.x, P.y); return true; }
  if (k === 'mark') { const i = addMark(P.x, P.y); if (i >= 0) mapTo(P.x, P.y, i); return true; }
  if (k === 'scanner') { panel('scan'); sfx('switch'); return true; }
  if (k === 'see') { const b = last?.by[arg]?.best; if (b) mapTo(b.x, b.y); return true; }
  return false;
}
