// js/digital-ui.js - Little Moon Farm: the window of the devices in a data network
import { gm } from './state.js';
import { $, mini, rectDist, setHTML } from './core.js';
import { ITEMN, bagCap, bagCells, ic, overlaps } from './data.js';
import { useSign } from './flows.js';
import { meters } from './meter.js';
import { powerText } from './units.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { P, addTask } from './sim.js';
import { obj } from './world.js';
import { dataDemand, linksOf, netOf, offWhy, online, otherEnd, relinkData } from './datanet.js';
import { bagFits, boxGrid, cap, give, handBar, hud, isOn, no, panel, putBack, say, showHand, slotAt, tidy, windowTitle } from './ui.js';
import { askCmd, isAskCmd } from './ask-ui.js';
import { isKeepCmd, keepCmd } from './keep-ui.js';
import { isTerm, sendToStore, termCmd, termPanel } from './terminal.js';
import { isPort, portState } from './ports.js';
import { XDEF } from './machines.js';
import { portCmd, portPanel } from './port-ui.js';
import { BAYS, blankDrive, capOn, drive, driveUse, drivesIn, ejectDrive, fill, insertDrive, isBlank, isData, isDrive, isMedia, isRack, moveDrive, rackUse, token, usedOn } from './digital.js';

export const currentDevice = () => gm.S.objs.find(o => o.id === gm.devId && isData(o));
export const deviceNear = () => { const o = currentDevice(); return !!o && rectDist(o, P.x, P.y) <= 22; };
export function openDevice(o) { if (isOn('digital')) panel(null); gm.devId = o.id; gm.bayPick = null; panel('digital'); }
const currentRack = () => { const o = currentDevice(); return isRack(o) ? o : null; };

// ---------- how a device is doing ----------
const called = o => o.on ? `Data link: ${obj(o.on) ? `${XDEF[obj(o.on).k].name} #${obj(o.on).id}` : ITEMN[o.on === 'print' ? 'printer' : o.on]}` : `${ITEMN[o.k]} #${o.id}`, count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
// a few words, for the first line of the window and the menu of the device
export function devState(o) {
  const why = offWhy(o), c = netOf(o);
  if (why) return { on: false, t: why };
  if (isPort(o)) return portState(o);
  if (!c.racks.length) return { on: true, t: 'Online. Connect a drive rack' };
  if (!c.bays.length) return { on: true, t: 'Online. Insert a drive' };
  return { on: true, t: gm.pace < .995 ? 'Low power' : c.free < 1 ? 'Online. Storage full' : 'Online' };
}
export const devRows = o => [['Status', devState(o).t]];
export const devTip = o => `${ITEMN[o.k]}, ${isRack(o) ? `${rackUse(o).n} of ${BAYS} bays used` : devState(o).t.toLowerCase()}`;
// what the whole network holds; how much is on it is only known while it works
const totals = c => !c.cap ? '' : online(c) ? `${fill(c.used, c.cap)} items` : `${c.cap.toLocaleString('en-US')} capacity unavailable`;

function connections(o) {
  const id = 'g' + o.id, l = linksOf(id), power = o.k === 'dctrl' && !gm.LINK.has(id);
  return cap(`Connections ${l.length}`, gm.S.bag.dcable ? 'dlink' : '', 'Add')
    + (power ? `<div class="item">${ic('cable')}<div>Base power<small>${gm.S.bag.cable ? 'Not connected yet. This takes one ordinary cable.' : 'Not connected yet. Bring an ordinary cable.'}</small></div><button data-x="dplug" ${gm.S.bag.cable ? '' : 'disabled'}>Plug in</button></div>` : '')
    + (l.map(w => { const q = obj(otherEnd(w, id)); return `<div class="item">${ic(q.k)}<div>${called(q)}</div><button data-x="dcut:${w.join(':')}">Disconnect</button></div>`; }).join('')
      || `<p class="note">${gm.S.bag.dcable ? 'Press Add, then the device to connect.' : 'Bring data cables to connect it to other devices.'}</p>`);
}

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

const ctrlPanel = (o, c) => {
  const n = k => c.objs.filter(q => q.k === k).length, kw = dataDemand().by.get('g' + o.id) || 0, on = gm.lampsOff ? 0 : kw * gm.pace;
  setHTML($('diginfo'), `<p>${[count(n('drack'), 'rack'), count(c.bays.length, 'drive'), count(n('dterm'), 'terminal'), ...(n('din') ? [count(n('din'), 'import port')] : []), ...(n('dout') ? [count(n('dout'), 'export port')] : []), ...(n('dlink') ? [count(n('dlink'), 'machine')] : [])].join(' · ')}</p>${meters(useSign('g' + o.id), on < kw - .005 && `<span>of ${powerText(kw)}</span>`)}`);
};

export function devPanel() {
  const o = currentDevice();
  if (!o) return;
  const c = netOf(o), s = devState(o), t = totals(c);
  windowTitle('digtitle', o.k, called(o));
  setHTML($('digstat'), `<b class="${s.on ? '' : 'off'}">${s.t}</b>${t ? ` · ${t}` : ''}`);
  setHTML($('digconn'), connections(o));
  const term = isTerm(o);
  $('digital').classList.toggle('term', term);
  $('digport').style.display = isPort(o) ? 'block' : 'none';
  if (term) termPanel(o); else if (isPort(o)) portPanel(o); else if (isRack(o)) rackPanel(o); else ctrlPanel(o, c);
}

function rackPanel(o) {
  const u = rackUse(o);
  setHTML($('diginfo'), `<p class="note">${u.n}/${BAYS} bays${u.n ? ` · ${fill(u.used, u.cap)} items` : ''}</p><div class="bays">${o.bays.map((_, i) => bay(o, i)).join('')}</div>`
    + `${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}${handBar(gm.touchy ? 'Tap a drive and then an empty bay, or press Insert.' : 'Drag a drive to a bay, or Shift-click it.')}`);
}

// the buttons that belong to every device
function linkCmd(a, v) {
  const o = currentDevice(), id = o && 'g' + o.id;
  if (!deviceNear()) { panel(null); no('Cannot reach that device'); return; }
  if (a === 'dlink') { panel(null); gm.wire = { a: id, data: 1 }; sfx('tap'); hud(); return; }
  if (a === 'dplug') { addTask({ k: 'wire', a: id, b: 'base', i: id + 'base' }); return; }
  if (!bagFits({ dcable: 1 })) { say('No room in your backpack for the data cable'); return; }
  const w = gm.S.dataLinks.find(l => l.join(':') === v);
  if (!w) return;
  gm.S.dataLinks = gm.S.dataLinks.filter(l => l !== w);
  give('dcable', 1); relinkData(); sfx('switch'); save(); hud();
}

const done = (why, sound) => { if (why) say(why); else { sfx(sound); save(); hud(); } return !why; };
function reach() { if (deviceNear()) return currentRack(); panel(null); no('Cannot reach that device'); return null; }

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

// Shift-click in the backpack: into the storage, or a drive into the first empty bay
export function sendToDevice(x, y) {
  if (isTerm(currentDevice())) { sendToStore(x, y); return; }
  const s = overlaps(tidy('bag'), x, y, 1, 1)[0], o = currentRack();
  if (!s || !o) return;
  if (!isMedia(s.k)) { say('Only drives go in a rack'); return; }
  const i = o.bays.indexOf(null);
  if (i < 0) say('All four bays are occupied'); else insert(i, s.k);
}

const CMDS = ['bay', 'bayx', 'ins', 'eject', 'blank', 'dlink', 'dplug', 'dcut', 'dtab', 'dtake', 'dstore', 'pmode', 'pitem'];
export const isDevCmd = a => CMDS.includes(a) || isAskCmd(a) || isKeepCmd(a);
// buttons: bay:<bay> opens or closes the list, ins:<bay>:<item>, eject:<bay>:<number>, blank
export function devCmd(v) {
  const [a, n, k] = v.split(':'), i = +n;
  if (isAskCmd(a)) { askCmd(a, n); return; }
  if (isKeepCmd(a)) { keepCmd(a, n); return; }
  if (a === 'dlink' || a === 'dplug' || a === 'dcut') { linkCmd(a, v.slice(5)); return; }
  if (a === 'dtab' || a === 'dtake' || a === 'dstore') { termCmd(a, n); return; }
  if (a === 'pmode' || a === 'pitem') { portCmd(a, n); return; }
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
