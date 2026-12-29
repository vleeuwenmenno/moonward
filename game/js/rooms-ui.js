// js/rooms-ui.js - Little Moon Farm: choosing the shape and turn of a room while placing it, and the floor of a room that stands
import { gm } from './state.js';
import { $ } from './core.js';
import { isRm, fitsRoom, lockWhy, placeNew, remap, rmAt } from './world.js';
import { ITEMN, isRoom, ic } from './data.js';
import { KINDS, isTube, packRoom, paned, partsOf, roomName, roomOf, shapesFor } from './rooms.js';
import { FLOORS, floorKnown, floorOf, floorPic } from './floors.js';
import { shapePic } from './base-art.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { bagFits, give, hideCtx, hud, no, placeCtx } from './ui.js';

const ghost = () => gm.arr && gm.arrD.id === 'new' && isRoom(gm.NEW.k) ? gm.NEW : null;
const last = {}; // the shape used most recently, for each item

// ---------- placing ----------
// a new ghost starts with the shape that was used before
export function shapeGhost(n) {
  if (!isRoom(n.k)) return n;
  const l = shapesFor(n.k);
  n.shape = l.includes(last[n.k]) ? last[n.k] : l[0]; n.turn = 0;
  return n;
}
// how many ways it can be placed: a dome is whole and round, so turning it changes nothing
const waysOf = k => KINDS[k].size ? 1 : KINDS[k].turns;
// turns the piece until it fits, starting with the way it is held now. Returns whether it does
export function fitTurn(n) {
  const turns = waysOf(n.shape), t0 = n.turn;
  if (KINDS[n.shape].size) return !(n.why = lockWhy(() => n.ok = fitsRoom(n))) && n.ok; // the reason is for roomHint()
  for (let i = 0; i < turns; i++) { n.turn = (t0 + i) % turns; if (fitsRoom(n)) return true; }
  n.turn = t0;
  return false;
}
export function turnRoom() {
  const n = ghost(); if (!n) return;
  const turns = waysOf(n.shape);
  if (turns > 1) { n.turn = (n.turn + 1) % turns; gm.arrD.ok = fitsRoom(n); }
  sfx(turns > 1 ? 'switch' : 'no'); shapeBar(); hud();
}
function pickShape(k) {
  const n = ghost(); if (!n || !KINDS[k]) return;
  n.shape = last[n.k] = k; n.turn %= KINDS[k].turns; gm.arrD.ok = fitTurn(n); sfx('tap'); shapeBar(); placeCtx('new'); hud();
}
// the row of shapes under ✕, ↻ and ✓. S or a tap chooses one
export function shapeBar() {
  const n = ghost(); if (!n) return;
  const l = shapesFor(n.k), c = $('ctx'), turn = waysOf(n.shape) > 1;
  let b = c.querySelector('[data-mv="turn"]'), d = c.querySelector('.shapes');
  if (!b && l.some(k => waysOf(k) > 1)) { b = document.createElement('button'); b.dataset.mv = 'turn'; b.textContent = '↻'; b.setAttribute('aria-label', 'Turn it'); c.querySelector('.yes').before(b); }
  if (b) b.disabled = !turn;
  if (l.length < 2) return;
  if (!d) { d = document.createElement('div'); d.className = 'shapes'; c.append(d); }
  d.innerHTML = l.map(k => `<button data-shape="${k}" class="${k === n.shape ? 'on' : ''}" title="${KINDS[k].name}" aria-label="${KINDS[k].name}"><img alt="" src="${shapePic(k, k === n.shape ? n.turn : 0)}"></button>`).join('');
}
export function nextShape() { const n = ghost(); if (!n) return; const l = shapesFor(n.k); if (l.length > 1) pickShape(l[(l.indexOf(n.shape) + 1) % l.length]); }
// the line of help while placing
export function roomHint() {
  const n = ghost(); if (!n) return '';
  const tube = isTube(n.shape), turn = waysOf(n.shape) > 1;
  if (!gm.arrD.ok) return tube && gm.S.rooms.length ? 'Turn or move it until an arrow meets an opening of the base.' : KINDS[n.shape].size ? n.why ? n.why + '.' : 'It needs two by two empty squares, against the base.' : 'It has to stand on empty ground, against the base.';
  return `${KINDS[n.shape].name}. ${turn ? gm.touchy ? '↻ turns it. ' : 'R turns it. ' : ''}${shapesFor(n.k).length > 1 && !gm.touchy ? 'S changes the shape. ' : ''}Press ✓ to build it.`;
}

// ---------- floors ----------
export const floorButton = () => `<button class="tool" data-floors title="Choose the floor" aria-label="Choose the floor">${ic('floors')}<span>Floor</span></button>`;
export const roomTitle = id => { const r = roomOf(...rmAt(id)); return r ? roomName(r) : ITEMN.room; };
const menuRoom = () => isRm(gm.menuId) ? roomOf(...rmAt(gm.menuId)) : null;
export function floorMenu() {
  const r = menuRoom(); if (!r) return;
  const now = floorOf(r), l = Object.keys(FLOORS).filter(floorKnown), locked = Object.keys(FLOORS).length - l.length;
  $('ctx').innerHTML = `<div class="floors"><b>${FLOORS[now].name}</b><div class="fgrid">${l.map(k => `<button data-floor="${k}" class="${k === now ? 'on' : ''}" title="${FLOORS[k].name}" aria-label="${FLOORS[k].name}"><img alt="" src="${floorPic(k)}"></button>`).join('')}</div>${locked ? `<small>${locked} more with the project Fine floors</small>` : ''}<div class="fend"><button data-floorall>Use for all rooms</button><button data-floorok>Done</button></div></div>`;
  placeCtx(gm.menuId);
}
// a floor costs nothing and can be changed from any distance
export function setFloor(r, id) {
  if (!Object.hasOwn(FLOORS, id)) return;
  const kind = r[2] || 'room';
  r.splice(0, 6, ...packRoom(r[0], r[1], kind, r[3] || 0, id === floorOf([0, 0, kind]) ? null : id, paned(r)));
}
// reinforced panes on the large glass dome whose menu is open, or off it
export function setPanes(id, on) {
  const r = roomOf(...rmAt(id)), bag = gm.S.bag;
  if (r?.[2] !== 'bigdome' || paned(r) === on) return;
  if (on) { if (!(bag.panes > 0)) { no('No reinforced panes in your backpack. Print them first'); return; } if (!--bag.panes) delete bag.panes; if (gm.hand?.k === 'panes') gm.hand = null; }
  else { if (!bagFits({ panes: 1 })) { no('No room in your backpack'); return; } give('panes', 1); }
  for (const q of partsOf(r)) q.splice(0, 6, ...packRoom(q[0], q[1], 'bigdome', q[3] || 0, q[4], on));
  sfx(on ? 'buy' : 'drop'); repaint();
}
function repaint() { remap(); placeNew(); save(); hud(); }

document.addEventListener('click', e => {
  const b = e.target.closest('#ctx button'); if (!b) return;
  const d = b.dataset;
  if (d.shape) pickShape(d.shape);
  else if ('floors' in d) { sfx('tap'); floorMenu(); }
  else if (d.floor) { const r = menuRoom(); if (r) { partsOf(r).forEach(q => setFloor(q, d.floor)); sfx('drop'); repaint(); floorMenu(); } }
  else if ('floorall' in d) { const r = menuRoom(); if (r) { const id = floorOf(r); gm.S.rooms.forEach(q => setFloor(q, id)); gm.S.floor = id; sfx('buy'); repaint(); floorMenu(); } }
  else if ('floorok' in d) { hideCtx(); }
});
