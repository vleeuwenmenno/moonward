// js/range-pick.js - Little Moon Farm: how far back a graph goes. One small button that opens a list, the same in the history of a machine or network and in the power window.
// The list is no part of the window: that is drawn again every few seconds and would cut the list off at its edge. It lies on top of everything, inside the screen.
// The choice is kept for this device with the other preferences, so every farm has the same one.
import { gm } from './state.js';
import { $ } from './core.js';
import { RANGES } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { setPreference } from './preferences.js';
import { hud } from './ui.js';

const BUTTON = '[data-x="ranges:open"]', GAP = 4, EDGE = 8;
let list = null, isOpen = false;
const chosen = () => RANGES[gm.S.rng] ? gm.S.rng : 2;
const words = s => s < 3600 ? s / 60 + (s === 60 ? ' minute' : ' minutes') : s / 3600 + (s === 3600 ? ' hour' : ' hours');
const caret = '<svg class="caret" viewBox="0 0 7 4" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 0h7v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z" fill="currentColor"/></svg>';
// title: what stands in front of it
export const ranges = (title = '<span>Time shown</span>') => { const t = words(RANGES[chosen()][1]).replace(/^1 /, ''); return `<div class="ranges">${title}<button data-x="ranges:open" aria-haspopup="listbox" aria-controls="rangelist" aria-expanded="${isOpen}" aria-label="Time shown: the last ${t}">Last ${t}${caret}</button></div>`; };

const button = () => document.querySelector('.panel.on ' + BUTTON);
// below the button when there is room, otherwise as low as the screen allows
function place() {
  const b = button();
  if (!b) { closeRanges(); return; }
  const r = b.getBoundingClientRect(), clampIn = (v, size, all) => Math.max(EDGE, Math.min(v, all - EDGE - size));
  list.style.minWidth = r.width + 'px';
  list.style.left = clampIn(r.right - list.offsetWidth, list.offsetWidth, innerWidth) + 'px';
  list.style.top = clampIn(r.bottom + GAP, list.offsetHeight, innerHeight) + 'px';
}
function build() {
  list = document.createElement('div');
  list.id = 'rangelist';
  list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Time shown');
  document.body.append(list);
  list.addEventListener('keydown', e => {
    e.stopPropagation(); // no shortcuts of the game while choosing
    const l = [...list.children], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); l[Math.max(0, Math.min(l.length - 1, to))].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeRanges(true); }
  });
  document.addEventListener('pointerdown', e => { if (isOpen && !e.target.closest?.('#rangelist,' + BUTTON)) closeRanges(); }, true);
  document.addEventListener('scroll', e => { if (isOpen && e.target !== list) place(); }, true);
  addEventListener('resize', () => { if (isOpen) place(); });
}
// back: give the keyboard back to the button. Says whether there was a list to close
export function closeRanges(back = false) {
  if (!isOpen) return false;
  isOpen = false; list.classList.remove('on');
  button()?.setAttribute('aria-expanded', 'false');
  if (back) button()?.focus({ preventScroll: true });
  return true;
}
export function openRanges() {
  if (closeRanges()) return;
  if (!button()) return;
  if (!list) build();
  list.innerHTML = RANGES.map(([, s], j) => `<button role="option" tabindex="-1" data-x="range:${j}" aria-selected="${j === chosen()}">${words(s)}</button>`).join('');
  isOpen = true; list.classList.add('on');
  button().setAttribute('aria-expanded', 'true');
  sfx('tap'); place();
  list.children[chosen()].focus({ preventScroll: true });
  list.children[chosen()].scrollIntoView({ block: 'nearest' });
}
// pressed: with a mouse or finger. After the keyboard the button gets the focus again
export function setRange(k, pressed) {
  if (!RANGES[k]) return;
  setPreference('rng', +k);
  closeRanges(!pressed); sfx('tap'); save(); hud();
}
document.addEventListener('keydown', e => { if (/^Arrow(Up|Down)$/.test(e.key) && e.target.closest?.(BUTTON)) { e.preventDefault(); e.stopPropagation(); if (!isOpen) openRanges(); } });
