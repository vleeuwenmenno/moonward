// js/missions.js - Little Moon Farm: the Missions window. It shows what guide() keeps track of: the current step, its chapter and all others.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ic } from './data.js';
import { MI, how } from './guide.js';
import { frame, itemLink, mentions } from './field-guide.js';

const ICON = { Landing: 'rocket', Power: 'solar', Materials: 'iron', 'First base': 'room', Farming: 'lettuce', 'Moving out': 'shelter', Research: 'lab', Trade: 'pad' };
// [[chapter, [index of each step]], ...] in the order they are played
const chapters = () => { const m = new Map(); MI.forEach(([c], i) => m.set(c, [...(m.get(c) || []), i])); return [...m]; };
const state = i => i < gm.S.mi ? 'done' : i === gm.S.mi ? 'now' : '';
const step = (i, n) => `<details class="mstep ${state(i)}" data-k="step:${i}"><summary><b>${{ done: '✓', now: '▸' }[state(i)] || n + 1}</b><span>${MI[i][1]}</span></summary><p>${how(MI[i][2])}</p></details>`;
const bar = (n, all, label) => `<div class="fgbarline" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${n}"><i style="width:${n / all * 100}%"></i></div>`;

export function missionsPanel() {
  frame($('missions'));
  const all = chapters(), m = MI[gm.S.mi], here = all.find(([c]) => c === m?.[0]), done = l => l.filter(i => i < gm.S.mi).length;
  let h;
  if (m) {
    const [c, l] = here, links = mentions(m[1] + '. ' + how(m[2]), 5);
    h = `<div class="fghero"><span>${ic(ICON[c] || 'flag')}</span><div><small>${c} · ${done(l)} of ${l.length} complete</small><h3 tabindex="-1">${m[1]}</h3></div></div>${bar(done(l), l.length, c)}<p>${how(m[2])}</p>${links.length ? `<div class="fgline">${links.map(itemLink).join('')}</div>` : ''}<h4>${c}</h4>${l.map(step).join('')}`;
  } else h = `<div class="fghero"><span>${ic('flag')}</span><div><small>${MI.length} of ${MI.length} complete</small><h3 tabindex="-1">All missions complete</h3></div></div>${bar(1, 1, 'All missions')}<p>The Moon is yours. The Field Guide still has a page about everything you can make.</p>`;
  h += `<h4>${m ? 'Other missions' : 'Your missions'}</h4>${all.filter(x => x !== here).map(([c, l]) => `<details class="mchap ${done(l) === l.length ? 'done' : ''}" data-k="chapter:${c}"><summary>${ic(ICON[c] || 'flag')}<span>${c}</span><em>${done(l) === l.length ? '✓ ' : ''}${done(l)}/${l.length}</em></summary>${l.map(step).join('')}</details>`).join('')}`;
  h += `${m ? '<h4>On-screen hint</h4>' : ''}<div class="fgline">${m ? `<button data-k="hint" data-x="ghide:${gm.S.gh ? 0 : 1}">${gm.S.gh ? 'Show hint' : 'Hide hint'}</button>` : ''}<button data-x="fg:guide">Open Field Guide</button></div>`;
  redraw($('missioninfo'), h);
}

// the game goes on while you read: what is open stays open, and the keyboard focus and the place on the page stay too
let farm = null;
function redraw(el, h) {
  const same = farm === gm.S, was = document.activeElement, had = same && el.contains(was), key = had && was.closest('[data-k]')?.dataset.k;
  const open = new Set(same ? [...el.querySelectorAll('details[open]')].map(d => d.dataset.k) : []), top = same ? el.scrollTop : 0;
  const old = el._h; farm = gm.S; setHTML(el, h);
  if (old === el._h && same) return;
  for (const d of el.querySelectorAll('details')) d.open = open.has(d.dataset.k);
  el.scrollTop = top;
  if (!had || el.contains(document.activeElement)) return;
  // a step can end up in a closed chapter, and a link can be gone: then its chapter or the title gets the focus
  const to = key && [...el.querySelectorAll('[data-k]')].find(d => d.dataset.k === key), head = d => d?.matches('details') ? d.querySelector('summary') : d;
  for (const t of [head(to), head(to?.closest('.mchap')), el.querySelector('h3')]) { t?.focus({ preventScroll: true }); if (t && document.activeElement === t) return; }
}
