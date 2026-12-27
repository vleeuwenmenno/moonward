// js/sorter.js - Little Moon Farm: the window that sets what a sorter, filter hatch or priority merger does
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, ic, unreleased } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { INS, MODES3, MODESF, SIDES, inDir, isSmart, rulesOf, ruleText, sideDir } from './belts.js';
import { found } from './dev.js';
import { goBack, hud, isOn, panel, windowTitle } from './ui.js';

let side = 0;
const ARROW = ['→', '↓', '←', '↑'], HELP = {
  items: 'Only the items you choose go this way.',
  any: 'Everything may go this way. It shares with other ways that fit.',
  rest: 'Items that no other way asks for.',
  over: 'Items that have a way, but find it full.',
  off: 'Nothing goes this way.',
}, HELPF = {
  items: 'Only the items you choose are taken out.',
  not: 'Everything is taken out, except the items you choose.',
  any: 'Everything is taken out.',
};
const hatNow = () => { const h = gm.S.hat[gm.sortK]; return h && isSmart(h.t) ? h : null; };

export function openSorter(k) { gm.sortK = k; side = 0; $('sortq').value = ''; if (!isOn('sorter')) panel('sorter'); else hud(); }

export function sorterPanel() {
  const h = hatNow();
  if (!h) { panel(null); return; }
  windowTitle('sorttitle', h.t, ITEMN[h.t]);
  const off = gm.lampsOff ? ' <b>No power: items wait here.</b>' : '', first = h.t === 'pmerge', filter = h.t === 'fout', modes = filter ? MODESF : MODES3;
  $('sorttabs').style.display = filter ? 'none' : '';
  $('sortmode').style.display = first ? 'none' : '';
  if (first) {
    const p = h.p ?? 1;
    // here the arrows show which way the items come in
    setHTML($('sorttabs'), INS.map((n, i) => `<button class="${i === p ? 'on' : ''}" data-x="stab:${i}" aria-pressed="${i === p}"><b>${ARROW[inDir(gm.S.belts[gm.sortK], i)]} ${n}</b><small>${i === p ? 'Goes first' : 'Fills the gaps'}</small></button>`).join(''));
    setHTML($('sortnote'), 'Choose the belt that goes first. Left and right are seen along the way out.' + off);
    $('sortq').style.display = $('sortgrid').style.display = 'none';
    return;
  }
  const r = rulesOf(h), now = r[side], q = $('sortq').value.trim().toLowerCase();
  // the arrows point the way the piece really lies on screen
  setHTML($('sorttabs'), SIDES.map((n, i) => `<button class="${i === side ? 'on' : ''}" data-x="stab:${i}" aria-pressed="${i === side}"><b>${ARROW[sideDir(gm.S.belts[gm.sortK], i)]} ${n}</b><small>${ruleText(r[i])}</small></button>`).join(''));
  setHTML($('sortmode'), Object.keys(modes).map(m => `<button class="${m === now.m ? 'on' : ''}" data-x="smode:${m}" aria-pressed="${m === now.m}">${modes[m]}</button>`).join(''));
  setHTML($('sortnote'), (filter ? HELPF : HELP)[now.m] + off);
  const pick = now.m === 'items' || now.m === 'not';
  $('sortq').style.display = $('sortgrid').style.display = pick ? '' : 'none';
  if (!pick) return;
  const on = now.l || [], all = (q ? found(q) : [...on, ...Object.keys(ITEMN).filter(k => !on.includes(k)).sort((a, b) => ITEMN[a].localeCompare(ITEMN[b]))]).filter(k => !unreleased(k) || on.includes(k));
  setHTML($('sortgrid'), all.map(k => `<button class="devit ${on.includes(k) ? 'on' : ''}" data-x="sitem:${k}" aria-pressed="${on.includes(k)}" title="${ITEMN[k]}">${ic(k)}<span>${ITEMN[k]}</span></button>`).join('') || '<p class="note">Nothing found.</p>');
}

// a button of the window: which side, which rule, or an item to add or take off
export function sorterCmd(a, v) {
  const h = hatNow();
  if (!h) return;
  if (a === 'stab' && h.t === 'pmerge') { h.p = +v; save(); }
  else if (a === 'stab') side = +v;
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
