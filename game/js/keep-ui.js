// js/keep-ui.js - Little Moon Farm: the Keep tab of a storage terminal: the amounts that linked machines keep in stock (keep.js)
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, RGRP, ic } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { found } from './dev.js';
import { netOf, offWhy, online } from './datanet.js';
import { linkState } from './mach-link.js';
import { currentDevice, deviceNear } from './digital-ui.js';
import { keepOf, keepable, keepsOn, pauseKeep, raiseKeep, setKeep, stepOf } from './keep.js';
import { cap, hud, no, panel, say } from './ui.js';

const num = n => n.toLocaleString('en-US');
export const canKeep = () => !!gm.S.tech.stock;
export function keepPick(k) { gm.keepSel = gm.keepSel === k ? null : k; sfx('tap'); hud(); }

function stateOf(q) {
  const s = gm.keepSay?.get(q.id) || { t: 'Starting', on: true };
  if (q.off || !s.on || s.t === 'In stock') return s;
  const id = gm.S.asks.find(a => a.keep === q.id)?.id;
  if (!id) return s;
  if ([gm.S, ...gm.S.objs].some(o => o.job?.ask === id)) return { t: 'Printing', on: true };
  const o = gm.S.mlinks.find(l => l.want?.ask === id);
  return o ? linkState(o) : { t: 'Waiting for a free printer', on: true };
}

export function keepPanel(o, q) {
  const c = netOf(o), on = online(c), l = on ? keepsOn(c) : [], order = RGRP.flatMap(g => g[1]);
  const all = on ? keepable() : [], made = all.filter(k => !order.includes(k)), list = q ? found(q).filter(k => all.includes(k)) : [...made, ...order.filter(k => all.includes(k))];
  if (!all.includes(gm.keepSel) && !l.some(r => r.k === gm.keepSel)) gm.keepSel = null;
  setHTML($('diggrid'), list.map(k => { const r = l.find(x => x.k === k), n = c.n[k] || 0; return `<button class="drow mk ${k === gm.keepSel ? 'on' : ''}" data-keep="${k}" aria-pressed="${k === gm.keepSel}">${ic(k)}<span>${ITEMN[k]}</span><b>${r ? `${num(n)} of ${num(r.n)}` : num(n)}</b></button>`; }).join('') || `<p class="note">${on ? 'Nothing found' : offWhy(o)}</p>`);
  $('diggrid').classList.remove('take');
  setHTML($('diginfo'), l.length ? cap(`Kept in stock ${l.length}`) + l.map((r, i) => { const s = stateOf(r); return `<div class="item keep">${ic(r.k)}<div>${ITEMN[r.k]}<small class="${s.on ? '' : 'off'}">${num(c.n[r.k] || 0)} of ${num(r.n)} · ${s.t}</small></div>${i ? `<button data-x="keepup:${r.id}" aria-label="${ITEMN[r.k]} goes first" title="Goes before the one above">▲</button>` : ''}<button data-x="keepx:${r.id}" aria-label="Stop keeping ${ITEMN[r.k]}" title="Stop">✕</button></div>`; }).join('') + (l.length > 1 ? '<p class="note">The top one goes first.</p>' : '') : '<p class="note">Choose an item and set how many the storage should always hold. Machines with a data link make what is missing, parts included.</p>');
  const k = gm.keepSel, r = k && l.find(x => x.k === k), s = k ? stepOf(k) : 1, btn = (x, t, ok, label) => `<button data-x="${x}" ${ok ? '' : 'disabled'} aria-label="${label}">${t}</button>`;
  setHTML($('digact'), `<p>${!k ? 'Nothing chosen' : r ? `Always keep ${num(r.n)} × ${ITEMN[k]}` : `${ITEMN[k]}: not kept in stock`}</p><div>${btn(`keepn:-${s}`, '−' + s, r, `${s} fewer`)}${btn(`keepn:${s}`, '+' + s, k, `${s} more`)}${btn(`keepn:${s * 10}`, '+' + s * 10, k, `${s * 10} more`)}${btn(`keepoff:${r ? r.id : 0}`, r?.off ? 'Resume' : 'Pause', r, r?.off ? 'Resume' : 'Pause')}</div>`);
}

const CMDS = ['keepn', 'keepx', 'keepup', 'keepoff'];
export const isKeepCmd = a => CMDS.includes(a);
export function keepCmd(a, v) {
  const o = currentDevice();
  if (!o || o.k !== 'dterm' || !deviceNear()) { panel(null); no('Cannot reach that device'); return; }
  const c = netOf(o), q = online(c) && keepsOn(c).find(r => r.id === +v);
  if (!canKeep() || !online(c)) { say(offWhy(o) || 'Cannot reach the network'); return; }
  if (a === 'keepn') {
    if (!gm.keepSel) return;
    const why = setKeep(o, gm.keepSel, (keepOf(c, gm.keepSel)?.n || 0) + +v);
    if (why) { say(why); return; }
    sfx('tap');
  } else if (!q) return;
  else if (a === 'keepx') { setKeep(o, q.k, 0); sfx('drop'); }
  else if (a === 'keepup') { raiseKeep(q.id); sfx('tap'); }
  else { pauseKeep(q.id); sfx('switch'); }
  save(); hud();
}
