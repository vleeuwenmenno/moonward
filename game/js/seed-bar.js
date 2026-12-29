// js/seed-bar.js - Little Moon Farm: choosing a seed. All seeds stand in one row when they fit; else one button shows the chosen seed and opens a tray with all of them
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { CROPS, KEYS, ic, owns, seedOf } from './data.js';
import { SOIL, cropTime, cropWhy, fitHint, knowsShelf, manyOf, knowsTray, spots } from './plots.js';
import { billText, nextBill } from './seeds.js';
import { sfx } from './audio.js';
import { anyPanel, behindAnswer, hideCtx, hud, panel, phone } from './ui.js';

let open = false, row = true, measured = '';
const ours = () => KEYS.filter(owns);

// ---------- number keys ----------
// a crop has the number of its place in CROPS, whatever is unlocked: 1 to 9, then 0. Later crops have no key
export const seedKey = k => { const n = KEYS.indexOf(k) + 1; return n < 1 || n > 10 ? '' : String(n % 10); };
export const seedOfKey = c => /^\d$/.test(c) ? ours().find(k => seedKey(k) === c) : undefined;

// keys: done with the keyboard, so the focus goes back to the button in the bar
export function pickSeed(k, keys) { if (!owns(k)) return; gm.S.seed = k; closeSeeds(keys); sfx('tap'); hud(); }

// ---------- the tray ----------
export function closeSeeds(keys) {
  if (!open) return false;
  const inside = keys && $('tray').contains(document.activeElement);
  open = false; show();
  if (inside) $('seeds').querySelector('[data-seeds]')?.focus({ preventScroll: true });
  return true;
}
// keys: opened with the keyboard, so the focus goes along
export function toggleSeeds(keys) {
  sfx('tap');
  if (closeSeeds(keys)) return;
  if (anyPanel()) panel(null);
  if (gm.menuId) hideCtx();
  open = true; hud();
  const on = open && ($('tray').querySelector('.on') || $('tray').querySelector('button'));
  if (on) { on.scrollIntoView({ block: 'nearest' }); if (keys) on.focus({ preventScroll: true }); }
}

// what the next bed takes: a seed from the backpack, with how many there are, or coins. What still waits for its turn is taken off first
const price = b => b.seeds ? ic(b.k) + b.have : b.cost ? ic('coin') + b.cost : 'Free';
// a growing shelf takes two seeds at once, and lettuce for two can be free while one still costs coins. Seeds from the backpack go first here too, and what waits for its turn is taken off. So while a shelf stands, its price goes beside the ordinary one, on the same line: a second line makes the bar and the tray too tall
const two = () => manyOf(SOIL.gshelf), shelfBill = k => nextBill(k, two());
const onShelf = k => !cropWhy(SOIL.gshelf, k) && spots().some(q => q.t.many);
const shelfPrice = k => { if (!onShelf(k)) return ''; const b = shelfBill(k); return `<span class="forshelf${b.cr < b.cost ? ' poor' : ''}">${b.cost ? `${two()} for ${b.cost}` : b.seeds ? `${b.seeds} seed${b.seeds > 1 ? 's' : ''}` : two() + ' free'}</span>`; };
// the same in words: for the hint, and for a screen reader
const shelfHint = k => { const b = shelfBill(k), n = two(), rest = n - b.seeds; return `A growing shelf takes ${n} seeds` + (!b.seeds ? b.cost ? ' for ' + b.cost : ', now free' : !rest ? ' from your backpack' : `: ${b.seeds} from your backpack, ${rest} ${b.cost ? 'for ' + b.cost : 'free'}`); };
const shelfSaid = k => { const b = shelfBill(k); return `, ${two()} on a growing shelf ${b.seeds ? billText(b, two()) : b.cost || 'free'}${b.cost ? ' coins' : ''}`; };
const bill = k => ({ ...nextBill(k), k: seedOf(k) });
const costs = b => b.seeds ? `uses 1 of your ${b.have} seeds` : `costs ${b.cost} per bed`;
const about = k => [`${CROPS[k].n}: ${costs(bill(k))}, ${CROPS[k].yield ? `gives ${CROPS[k].yield} at a time, which sell` : 'sells'} for ${CROPS[k].sell}${CROPS[k].yield ? ' each' : ''}, grows in ${cropTime(k)}`, fitHint(k), knowsShelf() && !cropWhy(SOIL.gshelf, k) && shelfHint(k), knowsTray() && !cropWhy(SOIL.watertray, k) && 'A fifth faster in a water tray', seedKey(k) && 'key ' + seedKey(k)].filter(Boolean).join('. ');
const body = k => { const b = bill(k); return `${ic(k)}<span>${CROPS[k].n}</span><small class="${b.cr < b.cost ? 'poor' : ''}">${price(b)}${shelfPrice(k)}</small>`; };
const button = (k, hint = '') => `<button class="seed${gm.S.seed === k ? ' on' : ''}" data-seed="${k}" aria-pressed="${gm.S.seed === k}" title="${about(k)}">${seedKey(k) && `<kbd>${seedKey(k)}</kbd>`}${body(k)}${hint}</button>`;
const chip = () => { const k = gm.S.seed, b = bill(k); return `<button class="seed on" data-seeds aria-expanded="${open}" aria-controls="tray" aria-label="Seed: ${CROPS[k].n}, ${b.seeds ? costs(b) : b.cost ? b.cost + ' coins' : 'free'}${onShelf(k) ? shelfSaid(k) : ''}. Choose another" title="Choose a seed">${body(k)}<i></i></button>`; };

// is there room for all seeds next to the other buttons? Only looked at again when something about it changes
function fits(html) {
  const bar = $('bar'), now = [innerWidth, phone(), html.replace(/ (class|aria-pressed)="[^"]*"/g, '')].join();
  if (now === measured) return;
  setHTML($('seeds'), html);
  if ($('seeds')._h !== html) return; // a button is being pressed: later
  const carry = $('carry').style, two = bar.classList.contains('two'); // what you carry comes after the seeds: carryBar()
  bar.classList.remove('two'); carry.display = 'none'; bar.style.width = 'max-content';
  row = bar.offsetWidth <= innerWidth - 16; measured = now;
  bar.style.width = carry.display = ''; bar.classList.toggle('two', two);
}
document.fonts?.addEventListener?.('loadingdone', () => { measured = ''; });

function show() {
  const tray = $('tray'), dock = $('dock');
  tray.classList.toggle('on', open); dock.classList.toggle('seeding', open);
  dock.style.maxHeight = open ? innerHeight - $('top').getBoundingClientRect().bottom - 8 + 'px' : '';
  if (!row) setHTML($('seeds'), chip());
  if (!open) return;
  const here = spots();
  setHTML(tray, ours().map(k => { const h = fitHint(k); return button(k, h && `<em class="${here.some(q => !cropWhy(q.t, k)) ? '' : 'poor'}">${h}</em>`); }).join(''));
}
// part of hud(). Without a bed nearby the seeds are hidden, and then there is nothing to choose either
export function seedBar() {
  if ($('bar').classList.contains('noseed')) { open = false; show(); return; }
  const all = ours().map(k => button(k)).join('');
  fits(all);
  if (row) setHTML($('seeds'), all);
  if (row || !gm.started || anyPanel()) open = false;
  show();
}

// ---------- a press outside the tray only closes it ----------
// On the ground such a press does nothing else: no planting, walking, placing or connecting. That goes for every finger that comes down before the first is lifted
const down = new Set(); let quiet = false;
const ground = e => !!e.target.closest?.('#stage') && !e.target.closest('.panel,#ctx,.modal');
document.addEventListener('pointerdown', e => {
  if (e.isPrimary) down.clear();
  quiet = false;
  const out = open && !e.target.closest?.('#tray,#seeds');
  if (out) closeSeeds();
  if ((out || down.size) && ground(e)) { quiet = true; down.add(e.pointerId); e.stopPropagation(); }
}, true);
for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, e => down.delete(e.pointerId), true);
document.addEventListener('contextmenu', e => { if (quiet && ground(e)) { e.preventDefault(); e.stopPropagation(); } }, true);

// ---------- a quick extra press after the answer about clearing ----------
// The question can lie over the seeds. Such a press neither chooses a seed nor opens the tray; it counts from the moment it is made, also when it is held. Everything else works at once, so a press on another button does not count as going on
let extra = false;
document.addEventListener('pointerdown', e => { if (e.isPrimary) extra = !e.button && !e.target.closest?.('button:not(#seeds button)') && behindAnswer(e); }, true);
document.addEventListener('click', e => { if (extra && e.detail && e.target.closest?.('#seeds')) e.stopPropagation(); }, true);
