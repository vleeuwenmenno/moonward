// js/pins.js - Moonward: recipes pinned at a 3D printer, and the small list of what is still to be gathered for all of them together.
// gm.S.pins is a list of {id, n}: n prints of that recipe. gm.S.pinx is 1 when the list was opened and 0 when it was made small; without a choice it is open on a computer and small on a phone.
// A pin only looks. It sets nothing apart and changes no print. Each finished print takes one off, at any printer.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, MACH, MIXES, ORES, RECIPES, STK, ic, lvl, recIcon, single, stocks } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { anyPanel, hud, isOn, phone, say } from './ui.js';

export const PINS = 8, MOST = 99; // recipes, and prints of each
const recipe = id => RECIPES.find(r => r[0] === id), list = () => gm.S.pins;
export const isPinned = id => list().some(p => p.id === id);
const costOf = id => { const c = recipe(id)[3]; return c[Math.min(lvl(id), c.length - 1)]; };

// what one piece of k is made from: [pieces at a time, what they take]. Nothing for what is mined or grown
let back;
const from = k => {
  back ??= Object.fromEntries(Object.values(MACH).flatMap(m => Object.entries(m.make).map(([i, o]) => [o, { [i]: m.need || 1 }])));
  return MIXES[k] ? [1, MIXES[k].cost] : back[k] ? [1, back[k]] : recipe(k) ? [STK[k] || 1, costOf(k)] : null;
};

// pieces that a printer is making now: their materials are gone, so they are not asked for again
const jobs = () => [gm.S.job, gm.S.sh.job, ...gm.S.objs.map(o => o.job)].filter(Boolean);
const printing = id => jobs().reduce((a, j) => a + (j.id === id ? (j.n || 1) - (j.done || 0) : 0), 0);

// raw: what to mine or grow. parts: what to make of it. ready: the pins that have every part, in the order of the list. Everything you own counts once
export function bill() {
  const own = {}, raw = {}, parts = {}, ready = [];
  for (const o of stocks()) for (const k in o) own[k] = (own[k] || 0) + (o[k] || 0);
  const need = (k, n, part) => {
    const use = Math.min(n, own[k] || 0), f = from(k);
    own[k] = (own[k] || 0) - use; n -= use;
    if (!n) return true;
    if (!f) { raw[k] = (raw[k] || 0) + n; return false; }
    if (part) parts[k] = (parts[k] || 0) + n;
    for (const i in f[1]) need(i, f[1][i] * Math.ceil(n / f[0]));
    return false;
  };
  for (const { id, n } of list()) {
    const left = Math.max(0, n - printing(id)), c = costOf(id);
    if (Object.keys(c).map(k => need(k, c[k] * left, true)).every(Boolean)) ready.push(id);
  }
  // ore first, in the order you meet it, then what you grow
  return { raw: Object.fromEntries([...ORES, ...Object.keys(raw)].filter(k => raw[k]).map(k => [k, raw[k]])), parts, ready };
}

export function pinDone(id) {
  const p = list().find(p => p.id === id);
  if (p && --p.n < 1) gm.S.pins = list().filter(q => q !== p);
}

// only known recipes, each once and with a whole number
export function cleanPins(s) {
  const seen = new Set();
  s.pins = (Array.isArray(s.pins) ? s.pins : []).filter(p => p && recipe(p.id) && Number.isInteger(p.n) && p.n > 0 && !seen.has(p.id) && seen.add(p.id))
    .slice(0, PINS).map(({ id, n }) => ({ id, n: single(id) ? 1 : Math.min(n, MOST) }));
  if (s.pinx !== 0 && s.pinx !== 1) delete s.pinx;
}

export function pinCmd(a, k) {
  if (!['pin', 'pinup', 'pindown', 'pinx'].includes(a)) return false;
  const p = list().find(p => p.id === k);
  if (a === 'pinx') gm.S.pinx = +k;
  else if (a === 'pinup') { if (p && !single(k)) p.n = Math.min(MOST, p.n + 1); }
  else if (a === 'pindown') pinDone(k);
  else if (p) gm.S.pins = list().filter(q => q !== p);
  else if (!recipe(k)) return true;
  else if (list().length >= PINS) { say(`You can pin ${PINS} recipes`); return true; }
  else list().push({ id: k, n: 1 });
  sfx('tap'); save(); hud(); return true;
}

// the button in the window of a printer
export const pinButton = id => { const on = isPinned(id); return `<button class="pinb" data-x="pin:${id}" aria-pressed="${on}" title="${on ? 'Take it off the list' : 'Show what you still need for this while you walk around'}">${ic('pin')}${on ? 'Pinned' : 'Pin'}</button>`; };

const chips = o => `<div class="cost">${Object.keys(o).map(k => `<span>${ic(k)}${o[k]} ${ITEMN[k]}</span>`).join('')}</div>`;
const words = o => Object.keys(o).map(k => `${o[k]} ${ITEMN[k]}`).join(', ');
const row = ({ id, n }, ready) => {
  const name = recipe(id)[1];
  return `<div class="pinr${ready ? ' ok' : ''}">${recIcon(id)}<span>${name}${ready ? '<small>Ready to print</small>' : ''}</span><button data-x="pindown:${id}" aria-label="${n > 1 ? `One ${name} fewer` : `Unpin ${name}`}" title="${n > 1 ? 'One fewer' : 'Unpin'}">${n > 1 ? '−' : '✕'}</button><b>${n}</b><button data-x="pinup:${id}" aria-label="One ${name} more" title="One more" ${single(id) || n >= MOST ? 'disabled' : ''}>+</button></div>`;
};

// The list stands under the mission. On a phone it is one line until you open it, and it goes away while a window is open or while you place or connect something
export function pinCard() {
  const el = $('pins'), small = phone();
  if (!gm.started || !gm.S.landed || !list().length || ['missions', 'help', 'map'].some(isOn) || small && (anyPanel() || gm.arr || gm.lay || gm.wire)) { el.className = ''; return; }
  const open = gm.S.pinx ?? !small, { raw, parts, ready } = bill(), l = Object.keys(raw), make = Object.keys(parts).length;
  const done = make ? 'Parts to make' : 'Ready to print', g = $('guide'), top = g.classList.contains('on') ? g.offsetTop + g.offsetHeight + 6 : $('top').offsetHeight + (small ? 0 : 8);
  el.className = open ? 'on' : 'on line';
  el.style.top = top + 'px';
  el.style.maxHeight = `min(${small ? 42 : 60}vh, calc(100% - ${top + 84}px))`;
  setHTML(el, open ? `<div class="ghead">${ic('pin')}<b>${l.length ? 'Still to gather' : done}</b><button class="gmin" data-x="pinx:0" aria-label="Make this smaller" title="Make smaller">−</button></div>${l.length ? chips(raw) : make ? chips(parts) : ''}<div class="pinl">${list().map(p => row(p, ready.includes(p.id))).join('')}</div>`
    : `<button class="gline" data-x="pinx:1" aria-expanded="false" aria-label="Pinned recipes. ${l.length ? 'Still to gather: ' + words(raw) : done}" title="Show the pinned recipes">${ic('pin')}${l.length ? l.slice(0, 4).map(k => `<span>${ic(k)}${raw[k]}</span>`).join('') + (l.length > 4 ? `<em>+${l.length - 4}</em>` : '') : `<b>${done}</b>`}<i>▾</i></button>`);
}
