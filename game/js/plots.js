// js/plots.js - Little Moon Farm: every place a crop grows. Garden beds p0 to p11 keep their crops in gm.S.plots; a planter carries its own crop, in o.plot
import { gm } from './state.js';
import { paintWaterTray } from './farm-art.js';
import { CROPS, SIZE, beds, daylight, mode, known, owns, seedBill, up } from './data.js';
import { fastPart, isBreeder } from './breeding.js';
import { PLOT, isBed, obj, owned } from './world.js';

// slow: how many times as long a crop takes, unless it is marked small in CROPS: always read it through slowOf(). Water, lamp light and drip irrigation are spread over that time, so a crop costs the same everywhere.
// roots: the same number for crops marked deep in CROPS. shallow: crops marked deep in CROPS do not fit. rise: how far the plants stick out above the footprint
// many: how many plants of the same crop one place holds, when that is more than one. They share one plot and one timer, so one press serves them all: read it through manyOf()
// auto: it has a pump of its own and waters itself, also without drip irrigation: read it through selfWaters()
export const SOIL = {
  bed: { slow: 1, rise: 0, name: 'bed' },
  slim: { slow: 1.5, rise: 6, name: 'slim planter' },
  pot: { slow: 2, rise: 6, name: 'pot', shallow: 1 },
  deepbed: { slow: 1, roots: .75, rise: 3, name: 'deep bed' },
  gshelf: { slow: 1.5, rise: 6, name: 'growing shelf', shallow: 1, many: 2 },
  watertray: { slow: .8, rise: 0, name: 'water tray', shallow: 1, auto: 1 },
};
// The same soils with a plant support on them. The support is no soil but p.s = 1 on the crop, so it stays when the plant goes and moves along with the bed. A shallow one cannot hold it
const HELD = Object.fromEntries(Object.entries(SOIL).filter(([, t]) => !t.shallow).map(([k, t]) => [k, { ...t, held: 1 }]));
// and with plant food (p.f = 1 on the crop): any crop then takes FED of the time. It works while the plant grows, for one harvest
export const FED = .8;
const RICH = new Map(), rich = t => RICH.get(t) || RICH.set(t, { ...t, fed: FED }).get(t);
const soilOf = (k, p) => { const t = p?.s && HELD[k] || SOIL[k]; return p?.f && p.g < 1 ? rich(t) : t; };
// how much plant food one place takes: one for each plant. Always all of it or nothing
export const foodFor = t => manyOf(t);
// why the plant in place q can get no plant food now, or ''. have: how much there is
export const foodWhy = (q, have) => !q.p.c ? 'Nothing grows here' : q.p.g >= 1 ? 'It is ripe. Harvest it first' : q.p.f ? 'It has plant food until the harvest' : have < foodFor(q.t) ? have > 0 ? `These plants need ${foodFor(q.t)} plant food` : 'No plant food in your backpack. A compost bin makes it' : '';
export const canHold = t => !t.shallow;
// does a plant hang on the support right now? Then it has to stay
export const onVine = p => !!p.c && !!CROPS[p.c].vine;
// how many supports stand on beds and planters. made() in data.js counts them too, so putting one up or taking it down never changes the total
export const supports = () => gm.S.plots.filter(p => p.s).length + gm.S.objs.filter(o => o.plot?.s).length;
// how many times as long crop k takes in this soil, before breeding. Only for texts about the soils themselves: whatever grows asks slowOf()
export const soilSlow = (t, k) => (k && CROPS[k].small ? Math.min(1, t.slow) : k && CROPS[k].deep && t.roots || t.slow) * (k && t.held && CROPS[k].held || 1) * (k && t.fed || 1);
// The same with what the Breeding table reached for this crop (breeding.js). A small crop is never slower than in a garden bed, but a faster soil helps it too. Growth, water, lamp and drip irrigation all go by this one number. Without a crop: the soil itself
export const slowOf = (t, k) => soilSlow(t, k) * (k ? fastPart(k) : 1);
// how many plants stand in this soil. A planting, a watering and a harvest count this many times, and never for only some of them
export const manyOf = t => t.many || 1;
// what a place takes of lamp light and drip irrigation while crop k grows there, next to a garden bed with one plant
export const useOf = (t, k) => manyOf(t) / slowOf(t, k);
// does this place get water without the player: from a pump of its own, or from drip irrigation? pumpOn: and is that switched on now?
export const selfWaters = q => !!(q.t.auto || up('drip'));
export const pumpOn = q => selfWaters(q) && !!mode(q.p.d ?? 1);
// does the player call it a bed? The others are planters
export const bedLike = t => t.name.endsWith('bed');
// May automatic farm machines work at this place? p.a = 0 says no and missing means yes. It belongs to the place and not to the plant: emptyPlot() and reap() leave it alone, like the switches for lamp and drip irrigation.
// The picker asks it before a harvest and the sower before it plants
export const autoOn = p => p.a !== 0;
export const flipAuto = p => { if (autoOn(p)) p.a = 0; else delete p.a; };
export const PLANTERS = ['slim', 'pot', 'deepbed', 'gshelf', 'watertray'], isPlanter = o => !!o && PLANTERS.includes(o.k);
export const newPlot = () => ({ c: null, g: 0, m: 0 });
// a damaged save can hold something else here. A list is no plot either: JSON leaves out what is written on it, so a crop in it is gone after the next save
export const plotOf = p => p && typeof p === 'object' && !Array.isArray(p) ? p : newPlot();
// takes the plant out, also a withered one. The switches for lamp and drip irrigation stay, and so does the plant support
export const emptyPlot = p => { delete p.n; delete p.f; return Object.assign(p, { c: null, g: 0, m: 0, h: 1, w: 0, dry: 0, dark: 0, x: null }); };
// p.n counts the harvests of a plant that stays (again in CROPS); missing means it still grows its first crop.
// After the first harvest it is grown up: it rests without water or light instead of withering, and only a lack of air can kill it
export const grownUp = p => !!p.c && p.n > 0 && !!CROPS[p.c].again;
export const growTime = p => grownUp(p) ? CROPS[p.c].again : CROPS[p.c].time;
// what a plant that stays has next: fruit, or the leaves of herbs
export const nextOf = k => 'next ' + (CROPS[k].gives || 'fruit');
// what a grown up plant shows: 0 leaves, 1 flowers, 2 unripe fruit, 3 ripe fruit. Herbs show cut stems, new shoots, full leaves and blossom
export const fruitStage = p => p.g >= 1 ? 3 : p.g > .65 ? 2 : p.g > .3 ? 1 : 0;
// the time in a garden bed, with breeding
export const cropTime = k => { const s = n => +(n * fastPart(k)).toFixed(1) + ' s'; return s(CROPS[k].time) + (CROPS[k].again ? `, then every ${s(CROPS[k].again)}` : ''); };

// one growing place: i is the number of a bed or the id of a planter ('g12'), r its ground, p its crop, t its soil. Null when it is not there (any more)
export function spot(i) {
  if (i && typeof i === 'object') return i;
  if (isBed(i)) i = +i.slice(1);
  if (typeof i === 'number') return gm.S.plots[i] ? { i, r: PLOT(i), p: gm.S.plots[i], t: soilOf('bed', gm.S.plots[i]) } : null;
  const o = obj(i);
  return isPlanter(o) ? { i, r: o, p: o.plot, t: soilOf(o.k, o.plot) } : null;
}
export function spots() {
  const l = [];
  for (let i = 0; i < beds(); i++) if (owned('p' + i)) l.push(spot(i));
  for (const o of gm.S.objs) if (isPlanter(o)) l.push({ i: 'g' + o.id, r: o, p: o.plot, t: soilOf(o.k, o.plot) });
  return l;
}

// ---------- grow lamps and the Shared grow light ----------
// A Shared grow light ('glight') is an object without power, cable or state of its own. Within LIGHT_R units, middle to middle, the grow lamp over a plant needs LIGHT_CUT less power.
// One is enough: more lights over the same plant change nothing. Growth, water, drip irrigation and the switches do not look at it
export const LIGHT_R = 60, LIGHT_CUT = .4;
export const isLight = o => o?.k === 'glight';
// the Automatic picker, see picker.js
// isGarden: what stands between the plants, indoors only, without a cable, and kept when you pass out
export const isPicker = o => o?.k === 'picker';
export const isSower = o => o?.k === 'sower'; // the Automatic sower, see sower.js
export const isCart = o => o?.k === 'farmcart'; // the Farm rover with its dock, see farmcart.js
export const isPc = o => o?.k === 'farmpc'; // the Farm computer, see farmpc.js
// the machines of the garden that work by themselves
export const isFarmer = o => isPicker(o) || isSower(o) || isCart(o) || isPc(o);
// the picker, sower or Breeding table whose window is open
export const currentHelper = () => gm.S.objs.find(o => o.id === gm.xmId && (isFarmer(o) || isBreeder(o)));
// the switch for automatic work on beds and planters only shows up once there is a machine for it
export const knowsAuto = () => known('picker') || known('sower') || gm.S.objs.some(o => isPicker(o) || isSower(o));
export const isGarden = o => isPlanter(o) || isLight(o) || isFarmer(o) || isBreeder(o);
// both are { x, y, w, h }, also a ghost
export const within = (a, b, reach) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) <= reach; // middle to middle
export const lightCovers = (light, plant) => within(light, plant, LIGHT_R);
// something that is being moved still counts where it stood, until it is put down
export const atRest = (id, r) => gm.arrD?.id === id ? gm.arrD : r;
export const bedId = i => typeof i === 'number' ? 'p' + i : i;
export const lights = () => gm.S.objs.filter(isLight).map(o => ({ id: 'g' + o.id, r: atRest('g' + o.id, o) }));
// the lights that reach growing place q, the oldest first
export const plantAtRest = q => atRest(bedId(q.i), q.r);
export const lightsOver = (q, all = lights()) => { const r = plantAtRest(q); return all.filter(l => lightCovers(l.r, r)); };
// does the lamp over this plant burn as soon as it is dark?
export const lampOn = p => !!p.c && p.g < 1 && p.m > 0 && !!mode(p.l ?? 1);
// what a grow lamp takes in full darkness without a shared light, in kWh a second (times 60 is kW). A place with more plants (manyOf) takes it for each of them
const plainLamp = q => .07 * useOf(q.t, q.p.c);
// and what the lamp over q really takes. The simulation and the forecast both use it; all: lights(), to work that out only once
export const lampUse = (q, all) => plainLamp(q) * (lightsOver(q, all).length ? 1 - LIGHT_CUT : 1);
// for the menu of a light: how many plants fit in reach, how many grow there, how many of those another light reaches too, and the kW it saves right now. A growing shelf counts for both its plants (manyOf).
// A plant with more lights counts for the oldest one, so the lights together never claim more than is really saved
export function lightInfo(id) {
  const all = lights(), near = spots().map(q => ({ q, over: lightsOver(q, all).map(l => l.id) })).filter(n => n.over.includes(id)), plants = near.filter(n => n.q.p.c), total = l => l.reduce((a, n) => a + manyOf(n.q.t), 0);
  const kw = plants.filter(n => n.over[0] === id && lampOn(n.q.p)).reduce((a, { q }) => a + plainLamp(q) * 60 * LIGHT_CUT, 0) * (1 - daylight()) * (gm.lampsOff ? 0 : gm.pace ?? 1);
  return { places: total(near), plants: total(plants), shared: total(plants.filter(n => n.over.length > 1)), kw };
}

// why crop k cannot grow in this soil, or ''
export const cropWhy = (t, k) => t.shallow && CROPS[k].deep ? `${CROPS[k].n} needs deeper soil than a ${t.name}` : !CROPS[k].vine || t.held ? '' : canHold(t) ? `${CROPS[k].n} need a plant support first` : `${CROPS[k].n} do not fit in a ${t.name}`;
// growing shelves only come up in the words about seeds once the player can have one
export const knowsShelf = () => known('gshelf') || spots().some(q => q.t.many);
// and so do water trays
export const knowsTray = () => known('watertray') || spots().some(q => q.t.auto);
// where crop k does or does not grow, or grows better than others, in a few words; '' when there is nothing to say
export function fitHint(k) {
  if (CROPS[k].vine) return 'Needs support';
  if (CROPS[k].held) return 'Support helps';
  const all = Object.values(SOIL).filter(t => (!t.many || knowsShelf()) && (!t.auto || knowsTray())), no = all.filter(t => cropWhy(t, k)), yes = all.filter(t => !no.includes(t)), names = l => l.map(t => t.name + 's').join(' or ');
  if (no.length > 1) return 'Deep soil only'; // pots, shelves and trays: naming them takes a second line on a phone
  return !no.length ? CROPS[k].small ? 'Good in pots' : '' : !yes.length ? 'Fits nowhere yet' : no.length > yes.length ? 'Only in ' + names(yes) : 'Not in ' + names(no);
}
// why crop k cannot be planted here now, or ''
export const plantWhy = (q, k) => q.p.c || q.p.x ? 'Something else is in the way' : !owns(k) ? 'You do not have that seed yet' : cropWhy(q.t, k) || (gm.S.cr < seedBill(k, manyOf(q.t)).cost ? 'Not enough credits' : '');
// '3 beds are', '1 planter is'
export const count = l => { const n = l.length, w = l.every(s => bedLike(s.t)) ? 'bed' : l.some(s => bedLike(s.t)) ? 'bed or planter' : 'planter'; return n === 1 ? `1 ${bedLike(l[0].t) ? 'bed' : 'planter'} is` : `${n} ${w === 'bed or planter' ? 'beds and planters' : w + 's'} are`; };

// a count of harvests only belongs to a plant that stays, a support stands there or not, plant food only works on a plant, and automatic work is off (0) or not mentioned
export const cleanCount = p => { if (p && p.f !== undefined && !(p.f === 1 && Object.hasOwn(CROPS, p.c))) delete p.f; if (p && p.s !== undefined && p.s !== 1) delete p.s; if (p && p.a !== undefined && p.a !== 0) delete p.a; if (p && p.n !== undefined && !(Object.hasOwn(CROPS, p.c) && CROPS[p.c].again && Number.isSafeInteger(p.n) && p.n > 0)) delete p.n; };
// what a save says about planters: a damaged crop is taken out, the planter stays
export function cleanPlanters(things) {
  const num = (v, d, a, b) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d, crop = k => typeof k === 'string' && Object.hasOwn(CROPS, k) ? k : null;
  for (const o of things) if (isLight(o)) [o.w, o.h] = SIZE.glight;
  else if (isPlanter(o)) {
    const [w, h] = SIZE[o.k], turned = o.h > o.w && w !== h, p = o.plot = plotOf(o.plot);
    o.w = turned ? h : w; o.h = turned ? w : h;
    p.c = crop(p.c); p.g = p.c ? num(p.g, 0, 0, 1) : 0; p.m = num(p.m, 0, 0, 1);
    cleanCount(p); if (!canHold(SOIL[o.k])) delete p.s;
    if (p.h !== undefined) p.h = num(p.h, 1, 0, 1);
    if (p.x !== undefined) p.x = p.c ? null : crop(p.x);
    for (const f of ['dry', 'dark']) if (p[f] !== undefined) p[f] = num(p[f], 0, 0, 1e6);
    for (const f of ['l', 'd']) if (![0, 1, 2].includes(p[f])) delete p[f];
  }
}

// ---------- pictures: a slender enamel trough, a clay pot on a saucer, a tray of water (in farm-art.js), and a deep steel bed with copper corners and a window onto the roots ----------
// where the plants stand
export const GROW = { watertray: [[[12, 7]], [[8, 11]]], gshelf: [[[5, 4], [19, 4]], [[4, 6], [4, 21]]], slim: [[[7, 4], [17, 4]], [[4, 7], [4, 17]]], pot: [[[4, 3]]], deepbed: [[[6, 5], [17, 5], [12, 7]], [[5, 5], [11, 10], [5, 15]]] };
export const growSpots = r => GROW[r.k][r.h > r.w ? 1 : 0];
export function paintPlanter(o, R) {
  const { x, y, w, h } = o, wet = o.plot?.m > 0, soil = wet ? '#4c3330' : '#7b5644', crumb = wet ? '#3c2829' : '#684738';
  if (o.k === 'gshelf') return paintShelf(o, R, soil, crumb);
  if (o.k === 'watertray') { paintWaterTray(o, R, wet); return; }
  if (o.k === 'pot') {
    R(x, y + 7, 8, 2, '#4a354066');
    R(x + 1, y + 2, 6, 5, '#b9603f'); R(x + 1, y + 2, 1, 5, '#d98a5e'); R(x + 6, y + 2, 1, 5, '#8f4634'); R(x + 2, y + 4, 4, 1, '#efc078');
    R(x, y + 6, 8, 1, '#d98a5e'); R(x + 1, y + 7, 6, 1, '#8f4634');
    R(x + 1, y - 1, 6, 1, '#f0aa7c'); R(x, y, 8, 3, '#d98a5e'); R(x + 7, y, 1, 3, '#b9603f'); R(x + 1, y, 6, 2, soil); R(x + 3, y + 1, 2, 1, crumb);
    return;
  }
  if (o.k === 'deepbed') { paintDeep(o, R, soil, crumb); return; }
  R(x, y + h, w, 1, '#4a354066');
  R(x, y - 1, w, h + 1, '#e6f3ee'); R(x + 1, y, w - 2, h - 4, soil);
  if (w > h) for (let i = 3; i < w - 3; i += 4) R(x + i, y + 2, 2, 1, crumb); else for (let i = 3; i < h - 5; i += 4) R(x + 3, y + i, 2, 1, crumb);
  // the front, with a brass band and two feet
  R(x, y + h - 4, w, 4, '#4c9c95'); R(x, y + h - 4, w, 1, '#aee0d2'); R(x, y + h - 1, w, 1, '#2f6b70');
  if (w > h) for (const i of [5, 17]) R(x + i, y + h - 3, 2, 2, '#efc078'); else R(x + 3, y + h - 3, 2, 2, '#efc078');
  R(x + 1, y + h, 2, 1, '#2f4a5a'); R(x + w - 3, y + h, 2, 1, '#2f4a5a');
}
// Two lilac trays on a steel rail. Leave the middle free for the small trouble sign.
function paintShelf(o, R, soil, crumb) {
  const { x, y, w, h } = o, turned = h > w;
  const steel = '#9aa3c4', edge = '#444261', light = '#f3ecff';
  R(x, y + h, w, 1, '#4a354066');
  for (const side of [1, 5]) {
    if (turned) {
      R(x + side, y, 2, h, edge);
      R(x + side, y, 1, h, steel);
    } else {
      R(x, y + side, w, 2, edge);
      R(x, y + side, w, 1, steel);
    }
  }
  for (const [u, v] of growSpots(o)) {
    const a = x + u - 4, b = y + v;
    R(a, b - 5, 8, 8, edge);
    R(a, b - 5, 8, 5, light);
    R(a + 1, b - 4, 6, 4, soil);
    R(a + 2, b - 3, 2, 1, crumb);
    R(a, b, 8, 2, '#8f7ad6');
    R(a, b, 7, 1, '#d8ccff');
    for (const foot of [0, 6]) R(a + foot, b + 2, 2, 1, '#322f4c');
  }
  // A sight glass in the connecting rail shows the moisture of the shared plot.
  const cx = x + w / 2, cy = y + h / 2;
  R(cx - 2, cy - 3, 4, 6, edge);
  R(cx - 1, cy - 2, 2, 4, o.plot?.m > 0 ? '#4aa3d8' : '#746788');
  R(cx - 1, cy - 2, 1, 2, o.plot?.m > 0 ? '#d9f7ff' : steel);
}
// a plant support behind one plant: two steel posts with copper wires between them, 7 wide and 12 high
export function paintSupport(R, x, y) {
  R(x - 2, y - 10, 5, 1, '#ffb98a'); R(x - 2, y - 7, 5, 1, '#d9774f'); R(x - 2, y - 4, 5, 1, '#d9774f');
  for (const i of [-3, 3]) { R(x + i, y - 11, 1, 13, '#a9b5d8'); R(x + i, y - 11, 1, 1, '#eef2fa'); R(x + i, y + 1, 1, 1, '#56628a'); }
}
function paintDeep({ x, y, w, h, plot: p }, R, soil, crumb) {
  const f = y + h - 7; // the top of the front
  R(x, y + h, w, 1, '#4a354066');
  R(x, y - 2, w, h + 2, '#8b97bd'); R(x, y - 2, w, 1, '#d5dcf0'); R(x + 1, y - 1, w - 2, h - 6, soil); R(x + 1, y - 1, w - 2, 1, '#3a2b33');
  for (let j = 2; j < h - 8; j += 4) for (let i = 3 + j % 8; i < w - 3; i += 6) R(x + i, y + j, 2, 1, crumb);
  R(x, f, w, 7, '#56628a'); R(x, f, w, 1, '#d5dcf0'); R(x, y + h - 1, w, 1, '#363f63');
  for (const i of [0, w - 3]) { R(x + i, y - 2, 3, 2, '#ffb98a'); R(x + i, f, 3, 7, '#d9774f'); R(x + i, f, 1, 7, '#ffb98a'); R(x + i + 1, f + 3, 1, 1, '#8f4634'); }
  // behind the glass: layers of soil, and what grows down into them
  const u = x + 4, n = w - 8;
  R(u, f + 1, n, 5, '#2b2440'); R(u, f + 1, n, 2, soil); R(u, f + 3, n, 2, crumb); R(u, f + 5, n, 1, '#2f2230');
  for (let i = 1; i < n; i += 5) R(u + i, f + 4, 1, 1, '#8a7f86');
  if (p?.c && CROPS[p.c].deep) for (let i = 2; i < n - 1; i += 5) {
    const s = p.g >= 1 ? 3 : p.g > .6 ? 2 : p.g > .25 ? 1 : 0;
    if (p.c === 'carrot') { R(u + i, f + 1, 1, s + 1, '#ff9a3d'); if (s > 1) R(u + i + 1, f + 1, 1, s - 1, '#d97b2d'); }
    else if (s) { R(u + i, f + 2, s > 1 ? 2 : 1, s > 2 ? 2 : 1, '#d9a968'); if (s > 2) R(u + i + 1, f + 3, 1, 1, '#b07a45'); }
  }
  R(u + n - 2, f + 1, 1, 2, '#c5d4f2');
}
