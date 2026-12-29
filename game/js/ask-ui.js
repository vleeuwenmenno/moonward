// js/ask-ui.js - Little Moon Farm: the Make tab of a storage terminal (requests.js)
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, RECIPES, RGRP, STK, ic, recIcon } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { found } from './dev.js';
import { printRecipe } from './machines.js';
import { netOf, offWhy, online } from './datanet.js';
import { linkState } from './mach-link.js';
import { ask, askWhy, askable, asksOn, batch, dropAsk, leftOf, madeOf, mostOf, outstanding, spare } from './requests.js';
import { currentDevice, deviceNear } from './digital-ui.js';
import { cap, hud, no, panel, say } from './ui.js';

const num = n => n.toLocaleString('en-US'), title = id => RECIPES.find(r => r[0] === id)[1];
export const canAsk = () => !!gm.S.tech.asks;
export function askReset() { gm.askSel = null; gm.askN = 1; }
export function askPick(id) { gm.askSel = gm.askSel === id ? null : id; gm.askN = 1; sfx('tap'); hud(); }

// one line about what a request is waiting for
export function askState(a) {
  if (jobOf(a)) return 'Printing';
  const o = gm.S.mlinks.find(l => l.want?.ask === a.id);
  return o ? linkState(o).t : 'Waiting for a free printer';
}
const jobOf = a => [gm.S, ...gm.S.objs].some(s => s.job?.ask === a.id);

export function askPanel(o, q) {
  const c = netOf(o), on = online(c), can = on ? askable() : [], order = RGRP.flatMap(g => g[1]);
  const l = q ? found(q).map(k => can.find(id => madeOf(id) === k)).filter(Boolean) : can.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const kept = on ? outstanding(c, false) : {};
  if (!can.includes(gm.askSel)) gm.askSel = null;
  setHTML($('diggrid'), l.map(id => { const n = mostOf(c, id, kept); return `<button class="drow mk ${id === gm.askSel ? 'on' : ''} ${n ? '' : 'none'}" data-make="${id}" aria-pressed="${id === gm.askSel}">${recIcon(id)}<span>${title(id)}</span><b>${!n ? 'Missing' : STK[id] ? 'Up to ' + num(n) : 'Ready'}</b></button>`; }).join('') || `<p class="note">${on ? 'Nothing found' : offWhy(o)}</p>`);
  $('diggrid').classList.remove('take');
  const id = gm.askSel, r = id && printRecipe(id), most = id ? mostOf(c, id, kept) : 0, n = gm.askN = Math.max(1, Math.min(gm.askN || 1, most || 1)), asks = on ? asksOn(c).filter(a => !a.keep) : [];
  setHTML($('diginfo'), (r ? cap('Needed') + Object.keys(r.cost).map(k => { const h = spare(c, k, kept), w = r.cost[k] * n; return `<div class="need ${h >= w ? 'ok' : 'no'}">${ic(k)}<div>${ITEMN[k]}</div><b>${num(h)}/${num(w)}</b></div>`; }).join('') : '')
    + (asks.length ? cap(`Requests ${asks.length}`) + asks.map(a => `<div class="item">${recIcon(a.what)}<div>${title(a.what)}<small>${a.of > 1 ? `${a.of - leftOf(a)} of ${a.of} · ` : ''}${askState(a)}</small></div><button data-x="askx:${a.id}">Cancel</button></div>`).join('') : r ? '' : '<p class="note">Choose something to make. A printer with a data link takes the materials from the storage and sends the result back.</p>'));
  const why = id ? askWhy(c, id, n) : '', btn = (x, t, ok, label) => `<button data-x="${x}" ${ok ? '' : 'disabled'} ${label ? `aria-label="${label}"` : ''}>${t}</button>`;
  setHTML($('digact'), `<p>${!id ? 'Nothing chosen' : why || `${num(n * batch(id))} × ${ITEMN[madeOf(id)]}`}</p><div>${btn('askn:-1', '−', id && n > 1, 'One fewer')}${btn('askn:1', '+', id && n < most, 'One more')}${btn('askn:10', '+10', id && n < most, 'Ten more')}${btn('ask', 'Make', id && !why)}</div>`);
}

export const isAskCmd = a => a === 'ask' || a === 'askn' || a === 'askx';
export function askCmd(a, v) {
  const o = currentDevice();
  if (!o || o.k !== 'dterm' || !deviceNear()) { panel(null); no('Cannot reach that device'); return; }
  if (a === 'askn') { gm.askN = Math.max(1, (gm.askN || 1) + +v); sfx('tap'); hud(); return; }
  if (a === 'askx') { dropAsk(+v); sfx('drop'); save(); hud(); return; }
  if (!gm.askSel || !canAsk()) return;
  const why = ask(o, gm.askSel, gm.askN || 1);
  if (why) { say(why); return; }
  gm.askN = 1; sfx('switch'); save(); hud();
}
