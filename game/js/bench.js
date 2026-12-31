// js/bench.js - Little Moon Farm: the research station and its AI computer. Tier 1 and 2 projects run on the basic bench; tiers 3 and 4 need the computer in one of its two side slots
import { gm } from './state.js';
import { COINS, ITEMN, PACKS, RECIPES, TECH, coinsOf, costOf, ic, made, openTech, up } from './data.js';
import { LAB, fits, floorCells, owned, rebuild, relayout, setBench } from './world.js';
import { over } from './core.js';
import { forecast } from './sim.js';
import { float, no } from './ui.js';
import { save } from './save.js';
import { sfx } from './audio.js';
import { pageLink } from './handbook.js';
import { useMeter } from './meter.js';
import { energyText, powerText } from './units.js';
import { timeText } from './time.js';

// what is saved: gm.S.up.aicomp is 1 while the computer is installed and missing otherwise, gm.S.aiSide is the slot it uses ('left' or 'right'),
// gm.S.res.ai is 1 for a Tier 3 or 4 project, which runs on the advanced bench, and gm.S.res.old is 1 for a study from before the AI computer, which stays at OLD_KW.
// gm.S.labWide is 1 for a bench of 30 by 14, 0 for one of 20 by 14 that had no room to grow, and 2 for one of 20 by 14 in an older farm that still has to be checked (growBench).
// It stays 0 while a compact bench is in the backpack: placeFurn in input.js then sets it up wide when there is room and compact when there is not
export const TIER_KW = [0, 3, 9, 30, 45], OLD_KW = 3, BOOST = 1.25, SIDES = ['left', 'right'];

export const packTier = id => TECH[id][1], needsAI = id => packTier(id) > 2;
// the packs a project of this tier costs
export const tierPacks = t => PACKS.slice(Math.max(0, t - 2), t);
export const hasAI = () => up('aicomp') > 0, benchOK = id => !needsAI(id) || hasAI();
export const aiSide = () => gm.S.aiSide === 'left' ? 'left' : 'right';
// the work in a project, in seconds on a bench without a computer. gm.S.res.t counts this down
export const studyTime = id => Object.values(costOf(id)).reduce((a, b) => a + b, 0) * 4;
// an installed computer does the work of Tiers 1 and 2 faster, for the same power
export const labRate = id => hasAI() && !needsAI(id) ? BOOST : 1;
export const studySecs = id => studyTime(id) / labRate(id);
export const projectKW = id => TIER_KW[packTier(id)];
// what the running project uses at full speed; nothing runs, nothing is used
export const labKW = (r = gm.S.res) => !r ? 0 : r.old === 1 ? OLD_KW : projectKW(r.id);
// the seconds the running project still takes at full power
export const labSecs = (r = gm.S.res) => r ? Math.max(0, r.t) / labRate(r.id) : 0;
export const labKWh = (r = gm.S.res) => labSecs(r) * labKW(r) / 60;

// the two side bays: the ends of the footprint, 8 wide on a bench of 30 and 6 wide on a compact one
export function benchBays() {
  const w = LAB.w > 20 ? 8 : 6, bay = x => ({ x, y: LAB.y, w, h: LAB.h });
  return { left: bay(LAB.x), right: bay(LAB.x + LAB.w - w) };
}
// what the bench looks like now, for the drawing in render.js and for effects. r is the ground it really stands on, 30 or 20 wide, with and without the computer.
// hard: a Tier 3 or 4 project runs. boost: the computer speeds up a project of Tier 1 or 2
export const benchView = () => ({ r: LAB, bays: benchBays(), ai: hasAI(), side: aiSide(), busy: !!gm.S.res, run: !!gm.S.res && !gm.lampsOff, hard: gm.S.res?.ai === 1, boost: !!gm.S.res && labRate(gm.S.res.id) > 1, pace: gm.pace ?? 1 });
// Live progress and completion cues belong to labFrame, never offline simulation.
const SOUND = { install: 'buy', swap: 'switch' };
export const benchEvent = k => sfx(SOUND[k]);

// whether there are enough coins for a project
export const coinsOK = id => gm.S.cr >= coinsOf(id);
// the only way a project starts. The bench, the packs and the coins are checked before anything is paid
export function startProject(id) {
  if (!Object.hasOwn(TECH, id) || gm.S.res || gm.S.tech[id] || !openTech(id)) return false;
  if (!benchOK(id)) { no('This project needs an AI computer in the research station'); return false; }
  const c = costOf(id);
  if (!coinsOK(id) || !Object.keys(c).every(k => (gm.S.bag[k] || 0) >= c[k])) return false;
  for (const k in c) gm.S.bag[k] -= c[k];
  gm.S.cr -= coinsOf(id);
  gm.S.res = { id, t: studyTime(id) };
  if (needsAI(id)) gm.S.res.ai = 1;
  return true;
}

// puts the computer from the backpack in a slot, or moves the installed one to the other slot
export function installAI(side) {
  if (!SIDES.includes(side) || !owned('lab')) return false;
  const was = hasAI();
  if (was) { if (aiSide() === side) return false; } else {
    if (!(gm.S.bag.aicomp > 0)) { no('Carry an AI computer in your backpack'); return false; }
    if (!--gm.S.bag.aicomp) delete gm.S.bag.aicomp;
    gm.S.up.aicomp = 1;
  }
  gm.S.aiSide = side;
  benchEvent(was ? 'swap' : 'install');
  float(was ? `AI computer moved to the ${side} slot` : 'Advanced bench ready', LAB.x + LAB.w / 2, LAB.y - 10, '#c9f29b');
  save();
  return true;
}

// ---------- texts ----------
// seconds until the running project is done with the power there is, as text
export function labLeft() {
  if (gm.lampsOff) return 'No power';
  const s = gm.FC?.lab;
  return s === null || s === undefined ? 'Waiting for power' : timeText(Math.ceil(s));
}
// what a project needs from the power network: the running one from what it really uses, as an old study can be on less, any other as if you start it now
export function powerNote(id) {
  if (gm.S.res?.id === id) return `Uses ${powerText(labKW())} while studying, ${energyText(labKWh())} to go.`;
  const kw = projectKW(id), t = studySecs(id), p = `Uses ${powerText(kw)} while studying, ${energyText(kw * t / 60)} in total.`;
  if (gm.S.res || !benchOK(id)) return p;
  const s = forecast({ t, kw }).lab;
  return p + (s === null ? ' There is not enough power to finish it within a day.' : s > t * 1.05 + 1 ? ` Power is short: it would take about ${timeText(Math.ceil(s))}.` : '');
}
// the next step towards the advanced bench
const aiCost = () => { const c = RECIPES.find(r => r[0] === 'aicomp')[3][0]; return Object.keys(c).map(k => `${c[k]} ${ITEMN[k].toLowerCase()}s`).join(', '); };
export function benchStep() {
  if (hasAI()) return '';
  if (gm.S.bag.aicomp > 0) return 'Choose the left or right slot of the research station for your AI computer.';
  if (made('aicomp')) return 'Get your AI computer and bring it here in your backpack.';
  return gm.S.tech.computing ? `Print an AI computer (${aiCost()}) and bring it here in your backpack.` : `Research Computing first (${Object.entries(costOf('computing')).map(([k, n]) => `${n} ${ITEMN[k].toLowerCase()}s`).join(' and ')}, Tier 2). Then print an AI computer.`;
}

// the picture of the bench with its two slots
export function benchBox() {
  const ai = hasAI(), carry = !ai && gm.S.bag.aicomp > 0;
  const slot = s => {
    const on = ai && aiSide() === s, act = on ? '' : ai ? 'Move it here' : carry ? 'Install here' : '', name = s === 'left' ? 'Left slot' : 'Right slot';
    return `<button class="bslot${on ? ' on' : ''}" data-x="bench:${s}" ${act ? '' : 'disabled'} aria-label="${name}: ${on ? 'AI computer' : 'empty'}${act ? '. ' + act : ''}"><small>${name}</small>${on ? ic('aicomp') : '<i></i>'}<span>${on ? 'AI computer' : act || 'Empty'}</span></button>`;
  };
  return `<div class="dhead winhead">${ic('lab')}<div><b>${ai ? 'Advanced bench' : 'Basic bench'}</b><small>Research station</small></div><button class="close" data-x="bench:close" aria-label="Close bench" title="Close bench">✕</button></div>
<div class="bslots">${slot('left')}<div>${ic('lab')}</div>${slot('right')}</div>
${ai ? '<p class="tok">✓ All four tiers can be studied here, Tiers 1 and 2 25% faster.</p>' : `<p><b>Next:</b> ${benchStep()}</p>`}
<div class="bkw">${[1, 2, 3, 4].map(t => `<div${t > 2 && !ai ? ' class="off"' : ''}><b>Tier ${t}</b><span>${tierPacks(t).map(k => ic(k)).join('')}</span><em>${useMeter(TIER_KW[t])}</em></div>`).join('')}</div>
<p class="note">A project of Tier 3 also costs ${COINS[3]} coins, and one of Tier 4 ${COINS[4]}. ${ai ? '' : 'Tiers 3 and 4 need the AI computer. It also studies Tiers 1 and 2 25% faster, for the same power. '}The bench only uses power while studying.</p>
<div class="tls">${gm.S.tech.computing ? '' : '<button class="tl" data-t="computing">' + ic('computing') + 'Computing</button>'}${pageLink('rec:aicomp', ic('aicomp'), 'AI computer in the Field Guide')}</div>`;
}

// ---------- saves ----------
// A bench from before it was 30 wide grows from its middle, once, when its farm is loaded. It has to fit there like a new one, on no loose crate, and every
// piece of floor you could walk to must stay within reach. If not, it stays 20 wide and does everything a wide one does; nothing else is moved
export function growBench() {
  if (gm.S.labWide !== 2) return;
  if (!owned('lab')) { setBench(1); return; }
  const { x, w } = LAB;
  rebuild();
  const was = floorCells();
  setBench(1); LAB.x = x - (LAB.w - w) / 2;
  let ok = fits('lab') && !gm.S.salv.some(c => over(c, LAB));
  if (ok) { const now = floorCells(); ok = [...was].every(k => now.has(k) || over(LAB, cellBox(k))); }
  if (ok) gm.S.pos.lab = [LAB.x, LAB.y]; else { setBench(0); LAB.x = x; }
  relayout();
}
const cellBox = k => { const [i, j] = k.split(',').map(Number); return { x: i * 8 + 3, y: j * 8 + 3, w: 2, h: 2 }; };
// farms from before the AI computer have no aiSide. When they already know or study something above Tier 1 they get the computer, installed.
// raw is the save as it was read: a farm of this version always has the field, so taking the computer out never earns a second one
export function cleanBench(s, raw) {
  const known = id => Object.hasOwn(TECH, id || ''), hard = id => known(id) && packTier(id) > 1;
  if (raw.aiSide === undefined && (Object.keys(s.tech).some(k => s.tech[k] && hard(k)) || hard(s.res?.id))) s.up.aicomp = 1;
  // a running study keeps its progress. What it uses follows from its tier now, except for one from before the computer: that was started for OLD_KW
  if (known(s.res?.id)) {
    const r = s.res, first = raw.labWide === undefined && r.old !== 1;
    if (first && hard(r.id) && r.ai !== 1) r.old = 1;
    if (r.old !== undefined && r.old !== 1) delete r.old;
    if (needsAI(r.id) && r.old !== 1) r.ai = 1; else delete r.ai;
  }
  // checked by growBench() once the farm is there
  if (raw.labWide !== 0 && raw.labWide !== 1) s.labWide = 2;
  if (s.up.aicomp > 0) s.up.aicomp = 1; else delete s.up.aicomp;
  s.aiSide = s.aiSide === 'left' ? 'left' : 'right';
}
