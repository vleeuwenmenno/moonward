// js/dev.js - developer / testing tools (open with the backtick key or from Settings)
// The window lists every item: click one for the backpack, or drag it onto the ground or into a slot.
// Pinned (class "pin" on #dev) it stays open beside everything else; see panel(), startMove() and anyPanel().
import { addWater, waterText } from './water.js';
import { item, tanks } from './world.js';
import { gm } from './state.js';
import { $, cv, over, setHTML } from './core.js';
import { ALL, BOX, FROM, GEAR, ITEMN, SELLS, RGRP, TECH, FURNI, airMax, bagCap, bagCells, canPlace, capOf, fitN, ic, powerCap, stores } from './data.js';
import { CYCLE, DAY, countText } from './time.js';
import { setClock } from './flights.js';
import { search } from './handbook.js';
import { energyText, storedText } from './units.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { P } from './sim.js';
import { dropCrate } from './salvage.js';
import { isData } from './digital.js';
import { dragItem, endMove, holdGhost, inSky, noGhost, placeAt, pos, startLay, valid } from './input.js';
import { clickCell, give, hideCtx, hud, isOn, panel, phone, pinned, placeCtx, putBack, showHand, slotAt, tidy, toSink, winAt, xfer } from './ui.js';

// ---------- what this browser remembers: not part of the farm, and storage may be blocked ----------
const STORE = 'moonfarm_dev', pref = { pin: false, open: false, n: 1, at: null };
let kept = '';
function keep() {
  pref.open = isOn('dev');
  pref.pin = pinned();
  pref.at = winAt.dev || null;
  const s = JSON.stringify(pref);
  if (s === kept) return;
  kept = s;
  try { localStorage.setItem(STORE, s); } catch (e) { /* the window still works, it is only forgotten */ }
}

let tab = 'all', msg = '', tileClick = 0;
const LINKS = ['cable', 'dcable', 'pipe', 'gpipe', 'belt', 'belt2', 'belt3', 'belt4'], AMOUNTS = [1, 8, 64], TABS = { all: 'All', build: 'Build', mats: 'Materials', other: 'Other', cheats: 'Cheats' };
const builds = k => canPlace(k) || LINKS.includes(k);
export const sortOf = k => builds(k) ? 'build' : SELLS.includes(k) || GEAR[k] || /^sci/.test(k) ? 'other' : 'mats';
const nameOf = k => ITEMN[k] || k, byName = (a, b) => nameOf(a).localeCompare(nameOf(b));
const tell = t => { msg = t; };
const query = () => $('devq').value.trim().toLowerCase();

// names and keys that contain every word, best first; without any, the search of the Field Guide tries other words and typos
export function found(q) {
  const words = q.split(/\s+/), rank = k => { const n = nameOf(k).toLowerCase(); return n.startsWith(q) ? 0 : (' ' + n).includes(' ' + q) ? 1 : n.includes(q) ? 2 : 3; };
  const l = ALL.filter(k => words.every(w => nameOf(k).toLowerCase().includes(w) || k.toLowerCase().includes(w)));
  if (l.length) return l.sort((a, b) => rank(a) - rank(b) || byName(a, b));
  const group = k => (RGRP.find(g => g[1].includes(k)) || [''])[0], r = search(q, ALL.map(k => ['', { id: k, t: nameOf(k), k: k + ' ' + group(k), h: '' }]));
  return [...r.main, ...r.more].map(p => p.e.id);
}
const shown = () => { const q = query(), l = q ? found(q) : ALL.slice().sort(byName); return l.filter(k => tab === 'all' || tab === sortOf(k)); };

export function devStart() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE)); } catch (e) { /* blocked or damaged: start fresh */ }
  if (s && typeof s === 'object') {
    pref.n = AMOUNTS.includes(s.n) ? s.n : 1;
    if (Array.isArray(s.at) && s.at.length === 2 && s.at.every(Number.isFinite)) winAt.dev = s.at;
  }
  // the hand's source while an item is dragged from the grid; it never runs out and takes nothing in exchange
  BOX.dev = { o: () => ({ [gm.hand?.k]: 1e6 }), v: 1, ok: () => false };
  $('devinfo').innerHTML = `<h2 data-icon="gear">Dev tools</h2><button id="devpin" data-dev="pin">${ic('pin')}</button>
<div class="devrow"><input id="devq" type="search" placeholder="Search items" aria-label="Search items" autocomplete="off" spellcheck="false"><div class="seg" id="devn" role="group" aria-label="How many at a time"></div></div>
<div class="cats" id="devtabs"></div>
<div id="devgrid"></div>
<div id="devcheats">
<p class="note">Changes are saved to this farm.</p>
<div class="devrow"><input id="devcr" type="number" min="0" step="1" aria-label="Coins"><button class="go" data-dev="coins">Set coins</button></div>
<div class="devgrid">
<button data-dev="power">Fill battery</button>
<button data-dev="water">Fill water</button>
<button data-dev="air">Fill suit air</button>
<button data-dev="unlock">Unlock all research</button>
<button data-dev="day">Skip to daytime</button>
<button data-dev="night">Skip to night</button>
</div>
<p class="note" id="devstat"></p></div>
<p id="devmsg" role="status"></p>`;
  $('devq').oninput = () => { if (tab !== 'all' && query()) tab = 'all'; $('devgrid').scrollTop = 0; devRender(); };
  const keys = enter => e => {
    if (e.key === '`' || e.key === '~') { e.preventDefault(); e.target.blur(); panel('dev'); }
    else if (e.key === 'Enter') { e.preventDefault(); enter(e); }
    else if (e.key === 'Escape') { if (e.target.value) { e.target.value = ''; devRender(); } else { e.target.blur(); if (!pinned()) panel(null); } }
  };
  $('devq').onkeydown = keys(e => { const k = query() && shown()[0]; if (k) spawn(k, e.shiftKey ? 64 : pref.n); });
  $('devcr').onkeydown = keys(() => devClick($('dev').querySelector('[data-dev="coins"]'), {}));
  $('dev').classList.toggle('pin', !!(s && s.pin));
  $('dev').classList.toggle('on', !!(s && s.pin && s.open));
  devRender();
}

// called by hud(), so only what changed is drawn again; the text fields are never touched
export function devRender() {
  const on = pinned(), el = $('dev'), pin = $('devpin');
  if (!pin) return;
  if (gm.arr && gm.arrD.dev && gm.arrD.id === 'new' && !gm.arrD.drag) gm.arrD.ok = valid('new'); // something else may have been built here since
  keep();
  if (!isOn('dev')) return;
  // on a phone only the title stays while something is being placed, so it does not cover the spot
  el.classList.toggle('small', phone() && !!(gm.arr || gm.lay || gm.wire));
  pin.classList.toggle('on', on);
  pin.setAttribute('aria-pressed', on);
  pin.title = on ? 'Pinned: stays open' : 'Keep this window open';
  pin.setAttribute('aria-label', pin.title);
  setHTML($('devn'), AMOUNTS.map(n => `<button class="${n === pref.n ? 'on' : ''}" data-dev="n:${n}" aria-pressed="${n === pref.n}" title="${n} at a time">${n}</button>`).join(''));
  setHTML($('devtabs'), Object.keys(TABS).map(t => `<button class="${t === tab ? 'on' : ''}" data-dev="tab:${t}" aria-pressed="${t === tab}">${TABS[t]}</button>`).join(''));
  $('devgrid').style.display = tab === 'cheats' ? 'none' : '';
  $('devcheats').style.display = tab === 'cheats' ? 'block' : 'none';
  if (tab === 'cheats') {
    $('devcr').placeholder = Math.floor(gm.S.cr || 0);
    setHTML($('devstat'), `Battery ${storedText(gm.S.power || 0, powerCap())} · Water ${waterText(tanks())} · Suit ${countText(gm.oxy || 0)}`);
  } else setHTML($('devgrid'), shown().map(k => `<button class="devit" data-dev="item" data-item="${k}" title="${nameOf(k)} (${k})">${ic(k)}<span>${nameOf(k)}</span></button>`).join('') || '<p class="note">Nothing found.</p>');
  const t = msg || (gm.touchy ? 'Tap for your backpack. Hold, then drag to the ground or a slot.' : 'Click for your backpack, with Shift for 64. Drag to the ground or a slot.');
  if ($('devmsg').textContent !== t) $('devmsg').textContent = t;
}

// every button of the window
export function devClick(b, e) {
  const cmd = b.dataset.dev, [a, v] = cmd.split(':');
  if (cmd === 'item') { if (performance.now() - tileClick > 60) spawn(b.dataset.item, e.shiftKey ? 64 : pref.n); return; }
  if (cmd === 'close') { $('dev').classList.remove('on'); sfx('tap'); hud(); return; }
  if (cmd === 'pin') { $('dev').classList.toggle('pin'); sfx('tap'); hud(); return; }
  if (a === 'n') { pref.n = +v; sfx('tap'); devRender(); return; }
  if (a === 'tab') { tab = v; msg = ''; if (v === 'cheats') $('devq').value = ''; $('devgrid').scrollTop = 0; sfx('tap'); devRender(); return; }
  if (cheat(cmd)) { save(); hud(); }
  devRender();
}

function cheat(cmd) {
  if (cmd === 'coins') {
    const el = $('devcr'), n = Math.floor(Number(el.value));
    if (!el.value || !(n >= 0)) { tell('Type an amount of coins first.'); return false; }
    gm.S.cr = n; el.value = ''; tell(`Coins set to ${n}.`); return true;
  }
  if (cmd === 'power') { gm.S.power = powerCap(); gm.cut = false; for (const o of gm.S.objs) if (stores(o)) o.e = capOf(o); tell(`Battery filled (${energyText(powerCap())}).`); return true; }
  if (cmd === 'water') { addWater(tanks(), 1e9); tell(`Water filled (${waterText(tanks())}).`); return true; }
  if (cmd === 'air') { gm.oxy = airMax(); gm.warned = 0; tell('Suit air refilled.'); return true; }
  if (cmd === 'unlock') { let n = 0; for (const t in TECH) if (!gm.S.tech[t]) { gm.S.tech[t] = 1; n++; } tell(n ? `Unlocked ${n} research projects.` : 'All research is already unlocked.'); return true; }
  if (cmd === 'day' || cmd === 'night') { const c = Math.floor((gm.S.t || 0) / CYCLE); setClock(c * CYCLE + (cmd === 'day' ? 10 : DAY + 10)); tell(cmd === 'day' ? 'Moved to daytime.' : 'Moved to night.'); return true; }
  return false;
}

// into the backpack, as many as fit
function spawn(k, want) {
  const n = Math.min(want, Math.max(0, fitN(k)));
  if (n < 1) { tell(`No room in the backpack for ${nameOf(k)}.`); sfx('no'); devRender(); return 0; }
  gm.S.bag[k] = (gm.S.bag[k] || 0) + n;
  tidy('bag');
  tell(`${n} × ${nameOf(k)} in your backpack.${n < want ? ` Only ${n} fit.` : ''}`);
  sfx('drop'); save(); hud();
  return n;
}

// ---------- placing ----------
const oneOnly = k => noGhost(k) || k === 'pad' || (FURNI[k] && k !== 'bed' && k !== 'wtank');

// start the ghost of k at a point in the world, with one new item for it. What was already going to be built still is.
function place(k, x, y, left) {
  const bag = gm.S.bag, todo = [P.queue, P.cur, P.path], had = (bag[k] || 0) + 1;
  bag[k] = had;
  gm.anyplace = true;
  let ghost = false;
  try { ghost = placeAt(k, x, y); } finally { gm.anyplace = false; }
  if (!ghost) { if (bag[k] === had) { bag[k]--; tell(`${nameOf(k)} cannot be placed now.`); } else tell(`${nameOf(k)} is ready.`); hud(); return false; }
  [P.queue, P.cur, P.path] = todo;
  gm.arrD.dev = { k, left: oneOnly(k) ? 1 : left };
  tell(gm.arrD.dev.left > 1 ? `${gm.arrD.dev.left} to place. ✕ stops.` : `Placing ${nameOf(k)}.`);
  return true;
}

// called by endMove(): d is the finished move of an item from this window, at is where it stood
export function devPlaced(d, keepIt, at) {
  const { k, left } = d.dev;
  msg = '';
  if (!keepIt) { // the item stays in the backpack, unless it never fitted there
    if (bagCells() > bagCap() && gm.S.bag[k] > 0) { gm.S.bag[k]--; tidy('bag'); save(); }
    hud(); return;
  }
  if (left < 2) { hud(); return; }
  if (P.queue.length > 28) { tell('That is a lot of building at once. Wait until some of it is done.'); hud(); return; }
  // the next one, beside this one where it fits and nothing is waiting to be built
  const cx = at.x + at.w / 2, cy = at.y + at.h / 2, waiting = [P.cur, ...P.queue].filter(t => t && t.k === 'build');
  if (!place(k, cx + at.w, cy, left - 1)) return;
  const free = () => { const r = item(gm.arrD.id); return gm.arrD.ok && !waiting.some(t => over(t, r)); };
  const spots = [0, 4, 8, 16, 56].flatMap(m => [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => [cx + a * (at.w + m), cy + b * (at.h + m)]));
  if (!spots.some(([x, y]) => { dragItem(x, y); return free(); })) dragItem(...spots[0]);
  const r = item(gm.arrD.id);
  if (r.x < gm.camX || r.y < gm.camY || r.x + r.w > gm.camX + gm.VW || r.y + r.h > gm.camY + gm.VH) { gm.camX = r.x + r.w / 2 - gm.VW / 2; gm.camY = r.y + r.h / 2 - gm.VH / 2; }
  placeCtx(gm.arrD.id); hud();
}

// dropped on the ground: build it, take the cable in hand, or leave it in a crate. live = the pointer is still down
function toGround(k, e, live) {
  const [x, y] = pos(e), n = pref.n;
  if (gm.arr) endMove(false);
  if (LINKS.includes(k)) {
    if (k === 'cable' && !gm.S.objs.length) { tell('There is nothing to connect yet.'); sfx('no'); return; }
    if (k === 'dcable' && !gm.S.objs.some(isData)) { tell('Place a data device first.'); sfx('no'); return; }
    if (!spawn(k, n) && !(gm.S.bag[k] > 0)) return;
    panel(null);
    if (k.startsWith('belt')) startLay(k); else { gm.wire = k === 'pipe' ? { a: null, pipe: 1 } : k === 'gpipe' ? { a: null, gas: 1 } : k === 'dcable' ? { a: null, data: 1 } : { a: null }; sfx('tap'); }
  } else if (k === 'aicomp') spawn(k, 1); // it goes in a slot of the research station, not on the ground
  else if (canPlace(k)) {
    if (place(k, x, y, n)) { if (live) holdGhost(e); else placeCtx(gm.arrD.id); }
  } else if (inSky(x, y)) spawn(k, n);
  else { dropCrate({ [k]: n }, x, y); tell(`${n} × ${nameOf(k)} in a crate on the ground.`); sfx('drop'); save(); }
  hud();
}

// dropped on a slot: that slot first, then the rest of the same box as far as there is room
function toSlot(k, c) {
  const n = pref.n, b = c.b, B = BOX[b];
  if (!B.ok(k)) { tell(`${nameOf(k)} does not go in there.`); sfx('no'); return; }
  gm.hand = { k, n, b: 'dev' };
  if (c.sink) toSink(); else clickCell(b, c.x, c.y, false);
  const h = gm.hand;
  let left = h ? h.n : 0;
  gm.hand = null;
  if (h && h.k !== k) { give(h.k, h.n); left = 0; } // the gear that was worn before
  if (left && !B.v) { const m = Math.min(left, fitN(k, b)); if (m > 0) { xfer('dev', b, k, m); left -= m; tidy(b); } }
  const put = B.v ? (left ? 0 : 1) : n - left;
  tell(!put ? `No room there for ${nameOf(k)}.` : B.v ? `${nameOf(k)} put on.` : `${put} × ${nameOf(k)} added.${left ? ` Only ${put} fit.` : ''}`);
  sfx(put ? 'drop' : 'no'); save(); hud();
}

// ---------- dragging from the grid ----------
// Mouse: any direction. Touch: up and down scrolls the list, so pick up sideways or by holding still for a moment.
const HOLD = 350;
let holdT = 0, block = false;
const mine = e => gm.toolD && gm.toolD.dev && gm.toolD.id === e.pointerId ? gm.toolD : null;

function inHand(d) {
  if (gm.hand && gm.hand.b !== 'dev') putBack(null);
  gm.hand = { k: d.k, n: oneOnly(d.k) ? 1 : pref.n, b: 'dev' };
  showHand();
}
function pickUp(d) {
  clearTimeout(holdT);
  d.moved = true;
  block = d.touch;
  if (document.activeElement) document.activeElement.blur();
  hideCtx();
  $('itip').style.display = 'none';
  $('dev').classList.add('away'); // on a phone the window lets the drop through to what is behind it
  inHand(d);
}
function letGo() {
  clearTimeout(holdT);
  gm.toolD = null;
  gm.hand = null;
  $('dev').classList.remove('away');
  $('hand').style.display = $('drop').style.display = 'none';
}

document.addEventListener('dragstart', e => { if (e.target.closest('#dev')) e.preventDefault(); });
document.addEventListener('pointerdown', e => {
  const p = e.target.closest('.panel');
  if (p) $('dev').classList.toggle('under', p.id !== 'dev' && p.id !== 'tech'); // the window you touch comes to the front
  const b = e.target.closest('#dev [data-item]');
  if (!b || e.button || gm.toolD || gm.dragI) return;
  const d = gm.toolD = { dev: 1, id: e.pointerId, x: e.clientX, y: e.clientY, k: b.dataset.item, touch: e.pointerType === 'touch', moved: false, far: false };
  if (d.touch) holdT = setTimeout(() => { if (gm.toolD === d) pickUp(d); }, HOLD);
});
document.addEventListener('pointermove', e => {
  const d = mine(e);
  if (!d) return;
  const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y);
  if (!d.moved) {
    if (Math.hypot(dx, dy) <= 8) return;
    if (d.touch && dy >= dx) { letGo(); return; }
    pickUp(d);
  }
  if (Math.hypot(dx, dy) > 24) d.far = true;
  if (!gm.hand) inHand(d);
  // the ghost appears as soon as the ground is reached; with a window open it waits, as you may be on your way to a slot
  if (d.far && canPlace(d.k) && !noGhost(d.k) && !document.querySelector('.panel.on:not(#dev)') && document.elementFromPoint(e.clientX, e.clientY) === cv) { letGo(); toGround(d.k, e, true); }
});
document.addEventListener('pointerup', e => {
  const d = mine(e);
  if (!d) return;
  if (d.far) {
    tileClick = performance.now(); // back on the same tile is not a click
    const at = document.elementFromPoint(e.clientX, e.clientY), c = slotAt(e.clientX, e.clientY, d.k);
    letGo();
    if (c) toSlot(d.k, c); else if (at === cv) toGround(d.k, e, false); else hud();
  } else letGo();
});
document.addEventListener('pointercancel', e => { if (mine(e)) letGo(); });
// once an item is in hand the finger must not scroll the list any more
document.addEventListener('touchmove', e => { if (block && e.cancelable) e.preventDefault(); }, { passive: false });
for (const n of ['touchend', 'touchcancel']) document.addEventListener(n, () => { block = false; });
