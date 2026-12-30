// js/marks.js - Moonward: beacons on the map. The player puts them there, gives them a name and a picture, and can drive or walk to them.
// gm.S.marks = [{ x, y, i: the picture, n: the name }], at most MOST; it is missing until there is one. They are only on the map: the item called Beacon in data.js is a lamp and something else.
import { gm } from './state.js';
import { $, LIM, clamp, setHTML } from './core.js';
import { ITEMN, ORES, ic } from './data.js';
import { escH } from './guide.js';
import { sfx } from './audio.js';
import { P, addTask } from './sim.js';
import { save } from './save.js';
import { hud, isOn, panel, say } from './ui.js';

export const MOST = 30, LONGEST = 20;
export const pics = () => ['flag', 'beacon', 'garage', 'ice', ...ORES, 'cat'];
export const marks = () => gm.S.marks || [];
export const hasMarks = () => !!gm.S.tech.scout; // they come with the scout
export const markWhy = () => !hasMarks() ? 'Research the Scout first' : marks().length >= MOST ? `There are ${MOST} beacons already. Remove one first` : '';
let open = -1, title = '', placing = false; // the beacon whose card is open, its name when the card opened, and whether the next tap on the map puts one down
export const openMark = () => marks()[open] ? open : -1;
export const placingMark = () => placing;

export function addMark(x, y) {
  const why = markWhy(); if (why) { say(why); return -1; }
  const l = gm.S.marks ??= [], used = new Set(l.map(m => m.n)); let n = 1; while (used.has('Beacon ' + n)) n++;
  l.push({ x: Math.round(clamp(x, 1 - LIM, LIM - 1)), y: Math.round(clamp(y, 1 - LIM, LIM - 1)), i: 'flag', n: 'Beacon ' + n }); sfx('drop'); save(); return l.length - 1;
}
export function showMark(i) { open = i; title = marks()[i]?.n || ''; placing = false; markCard(); }
export const closeMarks = () => showMark(-1);
// a tap on the map: opens a beacon, puts one down or closes the card. false: the tap means something else
export function tapMarks(x, y, near) {
  if (placing) { const i = addMark(x, y); showMark(i); hud(); return true; }
  const [i] = marks().map((m, i) => [i, Math.hypot(m.x - x, m.y - y)]).filter(q => q[1] <= near).sort((a, b) => a[1] - b[1])[0] || [-1];
  if (i < 0 && openMark() < 0) return false;
  sfx('tap'); showMark(i); return true;
}
// The card at the bottom of the map. The name in it stays as it was when the card opened, so that typing is never interrupted
function markCard() {
  const e = $('markbox'), m = marks()[open]; e.classList.toggle('on', !!m); $('map').classList.toggle('card', !!m); $('mapflag').classList.toggle('on', placing); $('mapflag').setAttribute('aria-pressed', placing);
  setHTML(e, !m ? '' : `<div class="markhead"><input id="markname" maxlength="${LONGEST}" value="${escH(title)}" aria-label="Name of this beacon" autocomplete="off"><button data-x="mark:close" aria-label="Close this card" title="Close">✕</button></div>
<div class="markpics" role="group" aria-label="Picture">${pics().map(k => `<button data-x="mark:pic-${k}" class="${k === m.i ? 'on' : ''}" aria-pressed="${k === m.i}" aria-label="Picture: ${(ITEMN[k] || k).toLowerCase()}">${ic(k)}</button>`).join('')}</div>
<div class="gaslet"><button class="go" data-x="mark:go">Go there</button><button data-x="mark:drop">Remove</button></div>`);
}
export function markCmd(v) {
  const [k, arg] = v.split('-'), m = marks()[open]; if (!isOn('map')) return;
  if (k === 'new') { const why = !placing && markWhy(); if (why) { say(why); return; } const on = !placing; closeMarks(); placing = on; markCard(); sfx('tap'); hud(); return; }
  if (k === 'close') { closeMarks(); sfx('tap'); return; }
  if (!m) return;
  if (k === 'go') { panel(null); P.queue = []; P.cur = null; P.path = []; addTask({ k: 'go', x: m.x, y: m.y }); }
  if (k === 'drop') { gm.S.marks.splice(open, 1); if (!gm.S.marks.length) delete gm.S.marks; closeMarks(); sfx('drop'); save(); hud(); }
  if (k === 'pic' && pics().includes(arg)) { m.i = arg; title = m.n; sfx('switch'); save(); markCard(); }
}
document.addEventListener('input', e => { const m = marks()[open]; if (e.target.id === 'markname' && m) m.n = tidyName(e.target.value) || 'Beacon'; });
document.addEventListener('change', e => { if (e.target.id === 'markname') save(); });
document.addEventListener('keydown', e => { if (e.target.id === 'markname' && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); e.target.blur(); } }, true);

const tidyName = t => String(t).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, LONGEST);
// a save can hold anything; what makes no sense is left out
export function cleanMarks(s) {
  if (s.marks === undefined) return;
  const l = (Array.isArray(s.marks) ? s.marks : []).filter(m => m && [m.x, m.y].every(n => Number.isFinite(n) && Math.abs(n) < LIM)).slice(0, MOST)
    .map(m => ({ x: Math.round(m.x), y: Math.round(m.y), i: pics().includes(m.i) ? m.i : 'flag', n: typeof m.n === 'string' && tidyName(m.n) || 'Beacon' }));
  if (l.length) s.marks = l; else delete s.marks;
}
