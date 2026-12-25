// js/terminal.js - Little Moon Farm: the window of a storage terminal: search the stock of the data network, take it out and put it in
// The backpack side is the ordinary grid with gm.hand. The stock side is no box with slots: a row is only a name and a number,
// and gm.digSel is the chosen one. Every command looks at the live network again before anything moves.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { BOX, ITEMN, bagCap, bagCells, fitN, ic, canStore, dim, maxN, overlaps } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { found, sortOf } from './dev.js';
import { netOf, offWhy, online, store, take } from './datanet.js';
import { currentDevice, deviceNear } from './digital-ui.js';
import { canKeep, keepPanel, keepPick } from './keep-ui.js';
import { askPanel, askPick, askReset, canAsk } from './ask-ui.js';
import { boxGrid, cap, handBar, hud, isOn, no, panel, putBack, say, showHand, slotAt, tidy } from './ui.js';

const NODRIVE = 'A drive with a number goes in a rack, not in the storage';
const TABS = { all: 'All', mats: 'Materials', build: 'Build', other: 'Other' };
let tab = 'all';
const num = n => n.toLocaleString('en-US'), query = () => $('digq').value.trim().toLowerCase();
const tell = t => { gm.sayT = gm.clock; gm.sayTx = t; };
export const isTerm = o => !!o && o.k === 'dterm';
export const termOpen = () => isOn('digital') && isTerm(currentDevice());
// the Make tab lists what a printer can make, instead of the stock
const making = () => tab === 'make' && canAsk(), keeping = () => tab === 'keep' && canKeep();
export function termReset() { askReset(); gm.keepSel = null; tab = 'all'; $('digq').value = ''; $('diggrid').scrollTop = 0; }

// what the list shows, in that order
function shown(c) {
  const q = query(), has = k => c.n[k] > 0;
  const l = q ? found(q).filter(has) : Object.keys(c.n).filter(has).sort((a, b) => ITEMN[a].localeCompare(ITEMN[b]));
  return l.filter(k => tab === 'all' || tab === sortOf(k));
}

export function termPanel(o) {
  const c = netOf(o), on = online(c), h = gm.hand && gm.hand.b === 'bag' ? gm.hand : null;
  if (gm.digSel && (!on || !(c.n[gm.digSel] > 0))) gm.digSel = null;
  setHTML($('digtabs'), [...Object.entries(TABS), ...(canAsk() ? [['make', 'Make']] : []), ...(canKeep() ? [['keep', 'Keep']] : [])].map(([t, name]) => `<button class="${t === tab ? 'on' : ''}" data-x="dtab:${t}" aria-pressed="${t === tab}">${name}</button>`).join(''));
  $('digq').placeholder = making() || keeping() ? 'Search what to make' : 'Search stock';
  if (making()) { askPanel(o, query()); return; }
  if (keeping()) { keepPanel(o, query()); return; }
  const l = on ? shown(c) : [], empty = !on ? offWhy(o) : !c.racks.length ? 'Connect a drive rack' : !c.bays.length ? 'Insert a drive in a rack' : !c.used ? 'No items stored yet' : 'Nothing found';
  setHTML($('diggrid'), l.map(k => `<button class="drow ${k === gm.digSel ? 'on' : ''}" data-stock="${k}" aria-pressed="${k === gm.digSel}">${ic(k)}<span>${ITEMN[k]}</span><b>${num(c.n[k])}</b></button>`).join('') || `<p class="note">${empty}</p>`);
  $('diggrid').classList.toggle('take', !!h);
  setHTML($('diginfo'), `${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(gm.touchy ? 'Tap an item in the list or in your backpack, or drag it across.' : 'Drag items across. Shift-click sends a whole stack.')}`);
  const sel = gm.digSel, btn = (x, t, ok) => `<button data-x="${x}" ${ok ? '' : 'disabled'}>${t}</button>`;
  const why = h && !canStore(h.k) ? NODRIVE : '';
  setHTML($('digact'), h
    ? `<p>${why || `${ITEMN[h.k]}, ${num(gm.S.bag[h.k])} in your backpack`}</p><div>${btn('dstore:1', 'Store 1', on && !why)}${btn('dstore:hand', `Store ${h.n}`, on && !why)}${btn('dstore:all', 'Store all', on && !why)}</div>`
    : `<p>${sel ? `${ITEMN[sel]}, ${num(c.n[sel])} in storage` : 'Choose stock to take, or a backpack item to store'}</p><div>${btn('dtake:1', 'Take 1', sel)}${btn('dtake:8', 'Take 8', sel)}${btn('dtake:all', 'Take all', sel)}</div>`);
}

// the network behind the open terminal, or null when it cannot be used now
function reach() {
  const o = currentDevice();
  if (!isTerm(o) || !deviceNear()) { panel(null); no('Cannot reach that device'); return null; }
  const c = netOf(o);
  if (!online(c)) { say(offWhy(o)); return null; }
  return c;
}
const after = t => { tell(t); sfx('drop'); save(); hud(); };

// at: the slot it was dragged to. The answer is how many moved
export function takeOut(k, want, at) {
  const c = reach();
  if (!c) return 0;
  if (gm.hand) { say('Put down the held item first'); return 0; }
  const have = c.n[k] || 0;
  if (!have) { say('That item is no longer there'); return 0; }
  const l = tidy('bag'), m = maxN(k, 'bag');
  let n = Math.min(want, have, fitN(k)), s = null;
  if (at) {
    const [w, h] = dim(k), W = BOX.bag.w();
    at = { x: Math.min(at.x, W - w), y: Math.min(at.y, bagCap() / W - h) };
    const on = at.x < 0 || at.y < 0 ? [{}] : overlaps(l, at.x, at.y, w, h);
    s = on[0];
    if (s && (on.length > 1 || s.k !== k || s.n >= m)) { say('Choose an empty or matching slot'); return 0; }
    n = Math.min(n, m - (s ? s.n : 0));
  }
  if (n < 1) { say('Backpack full'); return 0; }
  n = take(c, k, n);
  gm.S.bag[k] = (gm.S.bag[k] || 0) + n;
  if (s) s.n += n; else if (at) l.push({ k, n, x: at.x, y: at.y });
  after(`Took ${n} × ${ITEMN[k]}${n < Math.min(want, have) && !at ? '. Your backpack is full' : ''}`);
  return n;
}

// from the backpack. What is in hand stays there as far as it is not stored
// settle(n) lowers what was in hand or in the slot, before the window is drawn again
function putIn(k, want, settle) {
  const c = reach();
  if (!c) return 0;
  if (!canStore(k)) { say(NODRIVE); return 0; }
  if (!c.cap) { say(c.racks.length ? 'Insert a drive in a rack' : 'Connect a drive rack'); return 0; }
  const all = Math.min(want, gm.S.bag[k] || 0), n = store(c, k, all);
  if (n < 1) { say(all ? 'Storage full. Take items out or add a drive' : 'That item is no longer there'); return 0; }
  gm.S.bag[k] -= n;
  settle(n);
  after(`Stored ${n} × ${ITEMN[k]}${n < all ? '. The storage is full' : ''}`);
  return n;
}
// n: 1, 'hand' or 'all'; from: the slot it was dragged from, for what does not fit
export function storeHand(n, from) {
  const h = gm.hand;
  if (!h || h.b !== 'bag') return;
  putIn(h.k, n === 'all' ? 1e9 : n === 'hand' ? h.n : 1, m => { h.n -= m; if (h.n < 1 || n === 'all') gm.hand = null; });
  if (n === 'hand') putBack(from);
}
// Shift-click on a stack in the backpack
export function sendToStore(x, y) {
  const s = overlaps(tidy('bag'), x, y, 1, 1)[0];
  if (!s) return;
  putIn(s.k, s.n, n => { s.n -= n; });
}

// buttons: dtab:<group>, dtake:<number or all>, dstore:<1, hand or all>
export function termCmd(a, v) {
  if (a === 'dtab') { tab = v; gm.digSel = null; if (gm.hand) putBack(null); $('diggrid').scrollTop = 0; sfx('tap'); hud(); }
  else if (a === 'dstore') storeHand(v === '1' ? 1 : v);
  else if (gm.digSel) takeOut(gm.digSel, v === 'all' ? 1e9 : +v);
}
// Escape goes one step back: what is being dragged, the search words, then what is chosen, then the window
export function termBack() {
  if (!termOpen()) return false;
  if (gm.digD) letGo();
  else if ($('digq').value) $('digq').value = '';
  else if (gm.hand) putBack(null);
  else if (gm.digSel) gm.digSel = null;
  else if (gm.askSel && making()) gm.askSel = null;
  else if (gm.keepSel && keeping()) gm.keepSel = null;
  else return false;
  hud(); return true;
}

// ---------- pointer: a row is chosen with a click and dragged to a slot ----------
// On a touch screen up and down scrolls the list, so an item is picked up sideways or by holding it, as in the dev window
const HOLD = 350;
let timer = 0, block = false, dropped = 0;
const mine = e => gm.digD && gm.digD.p === e.pointerId ? gm.digD : null;
function lift(d) { clearTimeout(timer); d.moved = true; block = d.touch; d.n = Math.min(maxN(d.k, 'bag'), netOf(currentDevice())?.n[d.k] || 0); showHand(); }
function letGo() { clearTimeout(timer); gm.digD = null; showHand(); }

export function wireTerm() {
  $('digq').oninput = () => { $('diggrid').scrollTop = 0; hud(); };
  $('digq').onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); if (!termBack()) { e.target.blur(); panel(null); } }
    if (e.key === 'Enter') { if (keeping()) { const m = $('diggrid').querySelector('[data-keep]'); if (m && m.dataset.keep !== gm.keepSel) keepPick(m.dataset.keep); return; } if (making()) { const m = $('diggrid').querySelector('[data-make]'); if (m && m.dataset.make !== gm.askSel) askPick(m.dataset.make); return; } const b = $('diggrid').querySelector('[data-stock]'); if (b && !gm.hand) { gm.digSel = b.dataset.stock; hud(); } }
  };
  $('digstock').addEventListener('click', e => {
    if (performance.now() - dropped < 60) return;
    if (gm.hand) { if (e.target.closest('#diggrid')) storeHand('hand'); return; }
    const m = e.target.closest('[data-make]');
    if (m) { askPick(m.dataset.make); return; }
    const kp = e.target.closest('[data-keep]');
    if (kp) { keepPick(kp.dataset.keep); return; }
    const b = e.target.closest('[data-stock]');
    if (!b || e.shiftKey) return;
    gm.digSel = gm.digSel === b.dataset.stock ? null : b.dataset.stock; sfx('tap'); hud();
  });
  // with stock chosen, an empty slot takes a stack of it; choosing something in the backpack lets go of the stock
  $('diginfo').addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-cell]');
    if (!b) return;
    const [, x, y] = b.dataset.cell.split(',').map(Number);
    if (gm.digSel && !gm.hand && !e.button && !e.shiftKey && termOpen() && !overlaps(tidy('bag'), x, y, 1, 1).length) {
      e.preventDefault(); e.stopPropagation(); takeOut(gm.digSel, maxN(gm.digSel, 'bag'), { x, y });
    } else gm.digSel = null;
  });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('#diggrid [data-stock]');
    if (!b || e.button || gm.digD || gm.dragI || gm.hand) return;
    if (e.shiftKey) { takeOut(b.dataset.stock, maxN(b.dataset.stock, 'bag')); return; }
    const d = gm.digD = { p: e.pointerId, x: e.clientX, y: e.clientY, k: b.dataset.stock, n: 1, touch: e.pointerType === 'touch', moved: false };
    if (d.touch) timer = setTimeout(() => { if (gm.digD === d) lift(d); }, HOLD);
  });
  document.addEventListener('pointermove', e => {
    const d = mine(e);
    if (!d) return;
    if (!d.moved) {
      const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
      if (Math.hypot(dx, dy) <= 8) return;
      if (d.touch && dy >= dx) { letGo(); return; }
      lift(d);
    }
  });
  document.addEventListener('pointerup', e => {
    const d = mine(e);
    if (!d) return;
    letGo();
    if (!d.moved) return;
    dropped = performance.now();
    const at = slotAt(e.clientX, e.clientY, d.k);
    if (at && at.b === 'bag') takeOut(d.k, d.n, at);
  });
  document.addEventListener('pointercancel', e => { if (mine(e)) letGo(); });
  document.addEventListener('touchmove', e => { if (block && e.cancelable) e.preventDefault(); }, { passive: false });
  for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, () => { block = false; });
}
