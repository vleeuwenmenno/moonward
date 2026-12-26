// js/bench.js - Little Moon Farm: the research station and its AI computer. Tier 1 projects run on the basic bench; tiers 2 to 4 need the computer in one of its two side slots
import { gm } from './state.js';
import { ITEMN, RECIPES, TECH, costOf, ic, made, openTech, up } from './data.js';
import { LAB, owned } from './world.js';
import { forecast } from './sim.js';
import { float, no, span } from './ui.js';
import { save } from './save.js';
import { sfx } from './audio.js';
import { pageLink } from './handbook.js';

// what is saved: gm.S.up.aicomp is 1 while the computer is installed and missing otherwise, gm.S.aiSide is the slot it uses ('left' or 'right'),
// and gm.S.res.ai is 1 for a project that was started on the advanced bench. Without that mark a project uses the power of the basic bench
export const BASIC_KW = 3, AI_KW = 45, SIDES = ['left', 'right'];

export const packTier = id => TECH[id][1], needsAI = id => packTier(id) > 1;
export const hasAI = () => up('aicomp') > 0, benchOK = id => !needsAI(id) || hasAI();
export const aiSide = () => gm.S.aiSide === 'left' ? 'left' : 'right';
export const studyTime = id => Object.values(costOf(id)).reduce((a, b) => a + b, 0) * 4;
export const projectKW = id => needsAI(id) ? AI_KW : BASIC_KW;
// what the running project uses at full speed; nothing runs, nothing is used
export const labKW = (r = gm.S.res) => !r ? 0 : r.ai === 1 ? AI_KW : BASIC_KW;
export const labKWh = (r = gm.S.res) => r ? Math.max(0, r.t) * labKW(r) / 60 : 0;
export const kwhText = v => (v > 0 && v < .1 ? 'less than 0.1' : Math.round(v * 10) / 10) + ' kWh';

// what the bench looks like now, for the drawing in render.js and for effects. The footprint (LAB) is the same with and without the computer
export const benchView = () => ({ r: LAB, ai: hasAI(), side: aiSide(), busy: !!gm.S.res, run: !!gm.S.res && !gm.lampsOff, hard: gm.S.res?.ai === 1, pace: gm.pace ?? 1 });
// Live progress and completion cues belong to labFrame, never offline simulation.
const SOUND = { install: 'buy', swap: 'switch' };
export const benchEvent = k => sfx(SOUND[k]);

// the only way a project starts. The bench is checked before any pack is paid
export function startProject(id) {
  if (!Object.hasOwn(TECH, id) || gm.S.res || gm.S.tech[id] || !openTech(id)) return false;
  if (!benchOK(id)) { no('This project needs an AI computer in the research station'); return false; }
  const c = costOf(id);
  if (!Object.keys(c).every(k => (gm.S.bag[k] || 0) >= c[k])) return false;
  for (const k in c) gm.S.bag[k] -= c[k];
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
  float(was ? `AI computer moved to the ${side} slot` : 'Advanced bench ready', LAB.x + 10, LAB.y - 10, '#c9f29b');
  save();
  return true;
}

// ---------- texts ----------
// seconds until the running project is done with the power there is, as text
export function labLeft() {
  if (gm.lampsOff) return 'No power';
  const s = gm.FC?.lab;
  return s === null || s === undefined ? 'Waiting for power' : s < 120 ? Math.ceil(s) + 's' : span(s);
}
// what a project needs from the power network: the running one from what it really uses, as an old study can be on less, any other as if you start it now
export function powerNote(id) {
  if (gm.S.res?.id === id) return `Uses ${labKW()} kW while studying, ${kwhText(labKWh())} to go.`;
  const kw = projectKW(id), t = studyTime(id), p = `Uses ${kw} kW while studying, ${kwhText(kw * t / 60)} in total.`;
  if (gm.S.res || !benchOK(id)) return p;
  const s = forecast({ t, kw }).lab;
  return p + (s === null ? ' There is not enough power to finish it within a day.' : s > t * 1.05 + 1 ? ` Power is short: it would take about ${span(s)}.` : '');
}
// the next step towards the advanced bench
const aiCost = () => { const c = RECIPES.find(r => r[0] === 'aicomp')[3][0]; return Object.keys(c).map(k => `${c[k]} ${ITEMN[k].toLowerCase()}s`).join(', '); };
export function benchStep() {
  if (hasAI()) return '';
  if (gm.S.bag.aicomp > 0) return 'Choose the left or right slot of the research station for your AI computer.';
  if (made('aicomp')) return 'Get your AI computer and bring it here in your backpack.';
  return gm.S.tech.computing ? `Print an AI computer (${aiCost()}) and bring it here in your backpack.` : `Research Computing first (${costOf('computing').sci1} field packs, Tier 1). Then print an AI computer.`;
}

// the picture of the bench with its two slots
export function benchBox() {
  const ai = hasAI(), carry = !ai && gm.S.bag.aicomp > 0;
  const slot = s => {
    const on = ai && aiSide() === s, act = on ? '' : ai ? 'Move it here' : carry ? 'Install here' : '', name = s === 'left' ? 'Left slot' : 'Right slot';
    return `<button class="bslot${on ? ' on' : ''}" data-x="bench:${s}" ${act ? '' : 'disabled'} aria-label="${name}: ${on ? 'AI computer' : 'empty'}${act ? '. ' + act : ''}"><small>${name}</small>${on ? ic('aicomp') : '<i></i>'}<span>${on ? 'AI computer' : act || 'Empty'}</span></button>`;
  };
  return `<div class="dhead">${ic('lab')}<div><b>${ai ? 'Advanced bench' : 'Basic bench'}</b><small>Research station</small></div><button data-x="bench:close" aria-label="Close bench" title="Close bench">✕</button></div>
<div class="bslots">${slot('left')}<div>${ic('lab')}</div>${slot('right')}</div>
${ai ? '<p class="tok">✓ All four tiers can be studied here.</p>' : `<p><b>Next:</b> ${benchStep()}</p>`}
<div class="need"><div>Tier 1<small>Basic bench</small></div><b>${BASIC_KW} kW</b></div><div class="need"><div>Tiers 2 to 4<small>Needs the AI computer</small></div><b>${AI_KW} kW</b></div>
<p class="note">Only uses power while studying. Tier 1 stays at ${BASIC_KW} kW with the computer installed.</p>
<div class="tls">${gm.S.tech.computing ? '' : '<button class="tl" data-t="computing">' + ic('computing') + 'Computing</button>'}${pageLink('rec:aicomp', ic('aicomp'), 'AI computer in the Field Guide')}</div>`;
}

// ---------- saves ----------
// farms from before the AI computer have no aiSide. When they already know or study something above Tier 1 they get the computer, installed.
// raw is the save as it was read: a farm of this version always has the field, so taking the computer out never earns a second one
export function cleanBench(s, raw) {
  const hard = id => Object.hasOwn(TECH, id || '') && needsAI(id);
  if (raw.aiSide === undefined && (Object.keys(s.tech).some(k => s.tech[k] && hard(k)) || hard(s.res?.id))) s.up.aicomp = 1;
  if (s.res && s.res.ai !== undefined && s.res.ai !== 1) delete s.res.ai;
  if (s.up.aicomp > 0) s.up.aicomp = 1; else delete s.up.aicomp;
  s.aiSide = s.aiSide === 'left' ? 'left' : 'right';
}
