// js/digital-ui.js - Little Moon Farm: the window of a drive rack
import { gm } from './state.js';
import { $, mini, rectDist, setHTML } from './core.js';
import { ITEMN, bagCap, bagCells, ic, overlaps } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { P } from './sim.js';
import { HINT, boxGrid, cap, handBar, hud, isOn, no, panel, putBack, say, showHand, slotAt, tidy } from './ui.js';
import { BAYS, blankDrive, capOn, drive, driveUse, drivesIn, ejectDrive, fill, insertDrive, isBlank, isDrive, isMedia, isRack, moveDrive, rackUse, token, usedOn } from './digital.js';

export const currentRack = () => gm.S.objs.find(o => o.id === gm.rackId && isRack(o));
export const rackNear = () => { const o = currentRack(); return !!o && rectDist(o, P.x, P.y) <= 22; };
export function openRack(o) { if (isOn('digital')) panel(null); gm.rackId = o.id; gm.bayPick = null; panel('digital'); }

// the drives in the backpack that could go into a bay
const choices = () => [...drivesIn(gm.S.bag), ...Object.keys(gm.S.bag).filter(k => isBlank(k) && gm.S.bag[k] > 0)];
const label = k => isDrive(k) ? `${ITEMN[k]}<small>${driveUse(k)}</small>` : `${ITEMN[k]}<small>${gm.S.bag[k]} in your backpack</small>`;

function bay(o, i) {
  const id = o.bays[i], r = id && drive(id);
  if (r) {
    const k = token(id), u = usedOn(r), c = capOn(r);
    return `<div class="bay" data-row="${i}"><b>${i + 1}</b><span class="bdisk" data-disk="${i}:${id}" title="Drag it to another bay or your backpack">${ic(k)}</span><div>${ITEMN[k]}<small>${fill(u, c)}</small>${mini(u / c, u >= c ? '#ffb347' : '#9df08a')}</div><button data-x="eject:${i}:${id}" aria-label="Eject ${ITEMN[k]}">Eject</button></div>`;
  }
  if (gm.bayPick !== i) return `<div class="bay" data-row="${i}" data-bay="${i}"><b>${i + 1}</b><span class="bdisk none"></span><div>Empty</div><button data-x="bay:${i}" aria-label="Insert a drive in bay ${i + 1}">Insert</button></div>`;
  const l = choices();
  return `<div class="bay" data-row="${i}" data-bay="${i}"><b>${i + 1}</b><span class="bdisk none"></span><div>${l.length ? 'Which drive?' : 'Bring a drive in your backpack'}</div><button data-x="bayx:${i}">Cancel</button></div>`
    + (l.length ? `<div class="bpick">${l.map(k => `<button data-x="ins:${i}:${k}">${ic(k)}<span>${label(k)}</span></button>`).join('')}</div>` : '');
}

export function rackPanel() {
  const o = currentRack();
  if (!o) return;
  const u = rackUse(o);
  setHTML($('digtitle'), `Drive rack #${o.id}`);
  setHTML($('diginfo'), `<p class="note">${u.n}/${BAYS} bays${u.n ? ` · ${fill(u.used, u.cap)} items` : ''}</p><div class="bays">${o.bays.map((_, i) => bay(o, i)).join('')}</div>`
    + `${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(gm.touchy ? 'Tap a drive and then an empty bay, or press Insert.' : 'Drag a drive to a bay, or Shift-click it.')}`);
}

const done = (why, sound) => { if (why) say(why); else { sfx(sound); save(); hud(); } return !why; };
function reach() { if (rackNear()) return currentRack(); panel(null); no('Cannot reach that device'); return null; }

function insert(i, k) { const o = reach(); if (!o) return; gm.bayPick = null; gm.hand = null; done(insertDrive(o, i, k), 'drop'); }
// at: the slot it was dragged to
function eject(i, id, at) {
  const o = reach();
  if (!o) return;
  gm.hand = null;
  const l = tidy('bag');
  if (at && overlaps(l, at.x, at.y, 1, 1).length) { say('Choose an empty slot'); return; }
  const why = ejectDrive(o, i, id);
  if (!why && at) l.push({ k: token(id), n: 1, x: at.x, y: at.y });
  done(why, 'drop');
}

function shift(i, id, j) { const o = reach(); if (!o) return; gm.bayPick = null; done(moveDrive(o, i, id, j), 'drop'); }

// what is in hand goes into this bay; from = the slot it came from, for when it does not fit
export function dropOnBay(i, from) { const h = gm.hand; if (!h) return; putBack(from); if (h.b === 'bag') insert(i, h.k); }

// Shift-click on a drive in the backpack: into the first empty bay
export function sendToRack(x, y) {
  const s = overlaps(tidy('bag'), x, y, 1, 1)[0], o = currentRack();
  if (!s || !o) return;
  if (!isMedia(s.k)) { say('Only drives go in a rack'); return; }
  const i = o.bays.indexOf(null);
  if (i < 0) say('All four bays are occupied'); else insert(i, s.k);
}

// buttons: bay:<bay> opens or closes the list, ins:<bay>:<item>, eject:<bay>:<number>, blank
export function rackCmd(v) {
  const [a, n, k] = v.split(':'), i = +n;
  if (a === 'bay') { if (gm.hand && isMedia(gm.hand.k)) { dropOnBay(i); return; } gm.bayPick = gm.bayPick === i ? null : i; sfx('tap'); hud(); }
  else if (a === 'bayx') { gm.bayPick = null; sfx('tap'); hud(); }
  else if (a === 'ins') insert(i, k);
  else if (a === 'eject') eject(i, +k);
  else if (a === 'blank') {
    const h = gm.hand;
    if (!h || h.b !== 'bag' || !isDrive(h.k)) return;
    if (gm.blankAsk !== h.k) { gm.blankAsk = h.k; sfx('tap'); hud(); return; }
    gm.blankAsk = null; gm.hand = null; done(blankDrive(h.k), 'switch');
  }
}

// ---------- a drive dragged out of its bay ----------
export function wireRack() {
  $('digital').addEventListener('click', e => { const b = e.target.closest('[data-bay]'); if (b && gm.hand && !e.target.closest('button')) dropOnBay(+b.dataset.bay); });
  document.addEventListener('pointerdown', e => {
    const d = e.target.closest('#digital [data-disk]');
    if (!d || e.button || gm.dragI || gm.hand || gm.bayD) return;
    e.preventDefault();
    const [i, id] = d.dataset.disk.split(':').map(Number);
    if (e.shiftKey) { eject(i, id); return; }
    gm.bayD = { p: e.pointerId, x: e.clientX, y: e.clientY, i, id, k: token(id), moved: false };
    try { $('digital').setPointerCapture(e.pointerId); } catch (z) { /* the pointer is already gone */ }
  });
  document.addEventListener('pointermove', e => { const d = gm.bayD; if (!d || d.p !== e.pointerId || d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 6) return; d.moved = true; showHand(); });
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, e => {
    const d = gm.bayD;
    if (!d || d.p !== e.pointerId) return;
    gm.bayD = null; showHand();
    const row = n === 'pointerup' && d.moved && document.elementFromPoint(e.clientX, e.clientY)?.closest('#digital [data-row]');
    if (row) { if (+row.dataset.row !== d.i) shift(d.i, d.id, +row.dataset.row); return; }
    const c = n === 'pointerup' && d.moved ? slotAt(e.clientX, e.clientY, d.k) : null;
    if (c && c.b === 'bag') eject(d.i, d.id, c);
  });
}
