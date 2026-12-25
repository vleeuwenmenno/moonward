// js/sorter.js - Little Moon Farm: the window that sets what a sorter sends where
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, ic } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { MODES3, SIDES, rulesOf, ruleText, sideDir } from './belts.js';
import { found } from './dev.js';
import { goBack, hud, isOn, panel } from './ui.js';

let side = 0;
const ARROW = ['→', '↓', '←', '↑'], HELP = {
  items: 'Only the items you choose go this way.',
  any: 'Everything may go this way. It shares with other ways that fit.',
  rest: 'Items that no other way asks for.',
  over: 'Items that have a way, but find it full.',
  off: 'Nothing goes this way.',
};
const hatNow = () => { const h = gm.S.hat[gm.sortK]; return h && h.t === 'sort' ? h : null; };

export function openSorter(k) { gm.sortK = k; side = 0; $('sortq').value = ''; if (!isOn('sorter')) panel('sorter'); else hud(); }

export function sorterPanel() {
  const h = hatNow();
  if (!h) { panel(null); return; }
  const r = rulesOf(h), now = r[side], q = $('sortq').value.trim().toLowerCase();
  // the arrows point the way the piece really lies on screen
  setHTML($('sorttabs'), SIDES.map((n, i) => `<button class="${i === side ? 'on' : ''}" data-x="stab:${i}" aria-pressed="${i === side}"><b>${ARROW[sideDir(gm.S.belts[gm.sortK], i)]} ${n}</b><small>${ruleText(r[i])}</small></button>`).join(''));
  setHTML($('sortmode'), Object.keys(MODES3).map(m => `<button class="${m === now.m ? 'on' : ''}" data-x="smode:${m}" aria-pressed="${m === now.m}">${MODES3[m]}</button>`).join(''));
  setHTML($('sortnote'), HELP[now.m] + (gm.lampsOff ? ' <b>No power: items wait here.</b>' : ''));
  const pick = now.m === 'items';
  $('sortq').style.display = $('sortgrid').style.display = pick ? '' : 'none';
  if (!pick) return;
  const on = now.l || [], all = q ? found(q) : [...on, ...Object.keys(ITEMN).filter(k => !on.includes(k)).sort((a, b) => ITEMN[a].localeCompare(ITEMN[b]))];
  setHTML($('sortgrid'), all.map(k => `<button class="devit ${on.includes(k) ? 'on' : ''}" data-x="sitem:${k}" aria-pressed="${on.includes(k)}" title="${ITEMN[k]}">${ic(k)}<span>${ITEMN[k]}</span></button>`).join('') || '<p class="note">Nothing found.</p>');
}

// a button of the window: which side, which rule, or an item to add or take off
export function sorterCmd(a, v) {
  const h = hatNow();
  if (!h) return;
  if (a === 'stab') side = +v;
  else {
    const r = h.r = rulesOf(h).map(x => ({ ...x }));
    if (a === 'smode') r[side].m = v;
    else { const l = r[side].l || []; r[side].l = l.includes(v) ? l.filter(k => k !== v) : [...l, v]; }
    save();
  }
  sfx('tap');
  hud();
}

export function wireSorter() {
  $('sortq').oninput = () => { $('sortgrid').scrollTop = 0; hud(); };
  $('sortq').onkeydown = e => {
    if (e.key === 'Escape') { if (e.target.value) { e.target.value = ''; hud(); } else { e.target.blur(); goBack(); } }
    if (e.key === 'Enter') { const b = $('sortgrid').querySelector('button'); if (e.target.value && b) sorterCmd('sitem', b.dataset.x.slice(6)); }
  };
}
