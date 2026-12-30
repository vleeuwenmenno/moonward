// js/atmo.js - Moonward: the Atmosphere Monitor, a cheap project that adds details to the Atmosphere window: how the pressure changes, the oxygen that comes in and leaks away, and the gases in all tanks.
// Everyone sees what matters for safety without it: the pressure, what is wrong and how long the air lasts. That is in atmoPanel(), airChips() and gaugeCard() in ui.js and never asks for this project.
// A reading is a height and no flow, so it has its own ids in history.js: 'air:base' for the base, with 'bar' for the pressure and the key of a gas for what is in the tanks (units), and 'air:6,4' for the CO2 in one greenhouse (percent), see co2.js.
// They are only kept once the project is known. It is one switch, so nothing has to be built or powered
import { gm } from './state.js';
import { LEAK, ic, o2Rate } from './data.js';
import { gasDevs, gasInfo, isGasTank, isVent, portFlow, portId, unitText } from './gas.js';
import { allPlaces, levelIn, placeBy, read } from './co2.js';
import { gasNow, lookOnce } from './flows.js';
import { past } from './history.js';
import { gasIcon, gasMeter, meters, readSign } from './meter.js';
import { timeText } from './time.js';

export const knowsAtmo = () => !!gm.S.tech.atmo;
export const isAir = id => id.startsWith('air:');
export const barText = v => v.toFixed(2) + ' bar';
// what is in all gas tanks together: { h2: 12.5 }
export function inTanks() { const m = {}; for (const o of gm.S.objs) if (isGasTank(o)) for (const k in o.gas) m[k] = (m[k] || 0) + o.gas[k]; return m; }
// what history.js writes down every time it looks: [[id, what, value]]
export const readings = () => !knowsAtmo() ? [] : [['air:base', 'bar', gm.S.bar], ...Object.entries(inTanks()).map(([k, n]) => ['air:base', k, n]), ...allPlaces().filter(read).map(p => ['air:' + p.key, 'co2', levelIn(p) * 100])];
// is there still something to read? The base always has its air
export const airThere = id => id === 'air:base' || !!placeBy(id.slice(4)) && read(placeBy(id.slice(4)));
export const airName = id => placeBy(id.slice(4))?.name || 'Atmosphere';
export const readName = res => res === 'bar' ? 'Pressure' : gasInfo(res).n;
export const readIcon = res => res === 'bar' ? ic('air') : gasIcon(res);
export const readText = (id, res, v) => res === 'bar' ? barText(v) : id === 'air:base' ? unitText(v) : Math.round(v) + '%';

// how a reading went in the last hour, in words
const SPAN = 30; // entries of 2 s
export function trend(id, res, now) {
  const l = past(id, res, 0, SPAN).filter(Boolean);
  if (l.length < 2) return 'Just started measuring';
  const was = l[0][0], d = now - was, much = Math.max(.01, Math.max(now, was) * .02);
  return `${Math.abs(d) < much ? 'Steady' : d > 0 ? 'Rising' : 'Falling'} in the last ${timeText(l.length * 2)}`;
}
const row = (name, sub, right) => `<div class="item"><div>${name}<small>${sub}</small></div>${right}</div>`;
export const reading = (id, res, v, name = readName(res)) => row(name, trend(id, res, v), readSign(readIcon(res), readText(id, res, v), name, `${res}|${id}`));

// The air of the base in units a second. One unit of oxygen gives one room 1 bar, see breatheStored() in electro.js
export function oxygen() {
  const rooms = gm.S.rooms.length, vents = gasDevs().filter(isVent).reduce((a, o) => a - portFlow(portId(o, 'in')), 0);
  return rooms ? { in: vents + (gm.o2part || 0) * o2Rate() * rooms, out: LEAK * gm.S.bar * rooms } : { in: 0, out: 0 };
}
// what machines put into and take out of the tanks, by gas
function flows() {
  const c = lookOnce(), f = {};
  for (const o of gasDevs()) for (const q of gasNow('g' + o.id, c, o)) if (!q.tank && q.dir !== 'by' && q.rate > 0) { const s = f[q.k] ||= [0, 0]; s[q.dir === 'out' ? 0 : 1] += q.rate; }
  return f;
}
const cap = t => `<div class="cap"><span>${t}</span></div>`;
// the part of the Atmosphere window that the project adds
export function monitorPart() {
  if (!knowsAtmo()) return '<p class="note">Research the Atmosphere Monitor to see oxygen, other gases and how they change.</p>';
  const o = oxygen(), green = allPlaces().filter(read), l = inTanks(), f = flows(), all = Object.keys(l).filter(k => l[k] > .01).sort((a, b) => l[b] - l[a]);
  return `${cap('Atmosphere Monitor')}${reading('air:base', 'bar', gm.S.bar)}
${row('Oxygen in the base', 'What comes in, and what leaks away', meters(gasMeter('o2', o.in, 'in'), gasMeter('o2', o.out, 'out')))}
${cap('Gases in your tanks')}${all.length ? all.map(k => reading('air:base', k, l[k]) + (f[k] ? `<div class="airflow">${meters(f[k][0] > 0 && gasMeter(k, f[k][0], 'in'), f[k][1] > 0 && gasMeter(k, f[k][1], 'out'))}</div>` : '')).join('') : '<p class="note">No gas in store. That is separate from the air you breathe.</p>'}
${green.length ? cap('CO2 for plants') + green.map(p => reading('air:' + p.key, 'co2', levelIn(p) * 100, p.name)).join('') + '<p class="note">Only the plants in that greenhouse use it. It is separate from the air you breathe.</p>' : ''}`;
}
