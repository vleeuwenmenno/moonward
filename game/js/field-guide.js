// js/field-guide.js - Little Moon Farm: the Field Guide window. A list you can search and filter, with the chosen page beside it.
// On a narrow screen the list and the page take turns. The pages themselves come from helpBook() in guide.js.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { CROPS, FROM, ITEMN, KEYS, MACH, MIXES, RECIPES, RGRP, TECH, gatesOf, ic } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { XDEF, procOf, procs } from './machines.js';
import { BRANCH } from './tree.js';
import { SEC_HOW, pageLink, search, snippet } from './handbook.js';
import { LES, SEC, escH, helpBook, readLessons } from './guide.js';
import { isOn, panel } from './ui.js';
import { useMeter } from './meter.js';
import { energyText } from './units.js';
import { timeText } from './time.js';

const CATS = ['All', 'Recipes', 'Parts', 'Crops', 'Guides', 'Research'];
const lessonGroups = () => [...new Set(LES.map(l => l[1]))];
const catOf = sec => ({ [SEC.rec]: 'Recipes', [SEC.mat]: 'Parts', [SEC.crop]: 'Crops', [SEC.tech]: 'Research', [SEC.mis]: 'Missions' })[sec] || 'Guides';

// what is on screen. It stays while the game runs, also when the window closes; nothing of it is saved
const start = () => ({ cat: 'All', sel: null, detail: false, trail: [], pos: null, q: '', fresh: new Set(), farm: gm.S });
let v = null, want = null, shown = null, laid = null; // laid: the size of the screen the list was last drawn for
const view = () => { if (!v || v.farm !== gm.S) { v = start(); $('helpq').value = ''; } return v; };
export const narrow = () => $('stage').clientWidth <= 660;

// the window stays below the icons at the top, and above the buttons at the bottom when the screen is tall enough
export function frame(el) {
  const tall = $('stage').clientHeight >= 560;
  el.style.setProperty('--top', $('top').offsetHeight + 2 + 'px');
  el.style.setProperty('--foot', (tall ? $('dock').offsetHeight + 18 : 4) + 'px');
  el.classList.toggle('narrow', narrow()); el.classList.toggle('flat', !tall);
}

// ---------- pages ----------
const unread = e => e.id.startsWith('les:') && gm.S.les[e.id.slice(4)] === 2;
const read = id => { const k = id?.startsWith('les:') && id.slice(4); if (k && gm.S.les[k] === 2) { gm.S.les[k] = 1; save(); } };
// every page, in the order the search has always used
function pages() {
  const S = helpBook(), order = [SEC.guide, SEC_HOW, ...lessonGroups(), SEC.rec, SEC.tech, SEC.mat, SEC.crop, SEC.mis];
  return [...new Set([...order, ...Object.keys(S)])].flatMap(sec => (S[sec] || []).map(e => Object.assign(e, { sec, cat: catOf(sec) })));
}
// lessons that have not come up yet are only found by searching, and missions have their own window
const listed = e => e.cat !== 'Missions' && !(e.lesson && !e.seen);

// the page about an item: a material, a crop or a recipe
const pageOf = (all, k) => ['mat:', 'crop:', 'rec:'].map(p => all.find(e => e.id === p + k)).find(Boolean) || (k === 'bed' ? all.find(e => e.id === 'rec:beds') : undefined);
const link = e => pageLink(e.id, e.ic, e.t);

// items named in a text, in the order they are named. 'Press' and 'window' are mostly ordinary words there.
// A bed is a garden bed, unless the sentence is about waking up: then it is the one to sleep in
let names = null; const found = new Map();
export const mentions = (text, max = 6) => { let m = found.get(text); if (!m) { if (found.size > 300) found.clear(); found.set(text, m = named(text)); } return m.slice(0, max); };
function named(text) {
  names ??= [...RECIPES.filter(r => !['press', 'window'].includes(r[0])).flatMap(r => [[r[1], 'rec:' + r[0], r[0]], [ITEMN[r[0]], 'rec:' + r[0], r[0]]]), ...[...new Set(['ice', ...Object.keys(MIXES), ...Object.keys(FROM), ...Object.values(FROM).map(f => f[0]), ...Object.values(MACH).flatMap(m => Object.entries(m.make).flat()), ...procs().flatMap(k => Object.values(procOf(k).make))])].map(k => [ITEMN[k], 'mat:' + k, k]), ...KEYS.map(k => [ITEMN[k], 'crop:' + k, k])]
    .filter(n => n[0]).map(([n, id, k]) => { const t = n.replace(/, \d+ pieces$/, ''); return [t, id, k, new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es)?\\b', 'gi')]; }).sort((a, b) => b[0].length - a[0].length);
  let t = String(text).replace(/<[^>]*>/g, ' '); const at = new Map();
  const plain = t, wakes = i => /\bwake/i.test(plain.slice(plain.lastIndexOf('.', i) + 1).split('.')[0]);
  for (const [, id0, k0, re] of names) t = t.replace(re, (m, i) => { const [id, k] = k0 === 'cot' && !wakes(i) ? ['rec:beds', 'beds'] : [id0, k0]; if (!(at.get(id)?.[0] <= i)) at.set(id, [i, k]); return ' '.repeat(m.length); });
  return [...at].sort((a, b) => a[1][0] - b[1][0]).map(([id, [, k]]) => ({ id, k }));
}
export const itemLink = ({ id, k }) => { const r = RECIPES.find(r => 'rec:' + r[0] === id); return pageLink(id, ic(k === 'beds' ? 'bed' : k === 'brush' ? 'gear' : k), r ? r[1] : ITEMN[k]); };

// links to other pages, worked out from the game data, so new items and projects join by themselves
function related(e, all) {
  const [kind, id] = [e.id.slice(0, e.id.indexOf(':')), e.id.slice(e.id.indexOf(':') + 1)], out = [];
  const add = (title, l) => { const s = [...new Set(l)].filter(p => p && p !== e); if (s.length) out.push(`<h4>${title}</h4><div class="fgline">${s.map(link).join('')}</div>`); };
  const by = x => all.find(p => p.id === x), about = all.filter(p => p.items?.includes(id) && listed(p)), told = all.filter(p => p.id.startsWith('how:') && mentions(p.h, 99).some(m => m.id === e.id)).slice(0, 3);
  if (kind === 'rec') add('See also', [...gatesOf(id).map(t => by('tech:' + t)), ...about, ...told, by('how:Printing')]);
  if (kind === 'tech') { add('Needs first', TECH[id][3].map(t => by('tech:' + t))); add('Unlocks', [...RECIPES.filter(r => gatesOf(r[0]).includes(id)).map(r => by('rec:' + r[0])), ...Object.keys(MIXES).filter(k => gatesOf(k).includes(id)).map(k => by('mat:' + k)), KEYS.includes(id) && by('crop:' + id)]); add('Leads to', Object.keys(TECH).filter(t => TECH[t][3].includes(id)).map(t => by('tech:' + t))); }
  if (kind === 'mat') { const m = procs().map(k => [k, procOf(k)]), from = [...m.flatMap(([, d]) => Object.keys(d.make).filter(a => d.make[a] === id)), ...Object.keys(MIXES[id]?.cost || {})], mixes = Object.keys(MIXES).filter(p => MIXES[p].cost[id]), to = [...m.map(([, d]) => d.make[id]).filter(Boolean), ...mixes]; add('Made from', from.map(k => by('mat:' + k) || by('crop:' + k))); add('Becomes', to.map(k => by('mat:' + k))); add('See also', [...m.filter(([, d]) => d.make[id] || Object.values(d.make).includes(id)).map(([k]) => by('rec:' + (MACH[k] ? k : 'x' + k))), ...(MIXES[id] ? gatesOf(id).map(t => by('tech:' + t)) : []), ...(MIXES[id] || mixes.length ? [by('rec:xgasfurnace')] : []), ...about.slice(0, 2), ...(id === 'ice' ? [by('rec:melt'), by('how:Water and ice')] : []), by('how:Refining and materials')]); }
  if (kind === 'crop') add('Becomes', procs().map(k => by('mat:' + procOf(k).make[id])));
  if (kind === 'crop') add('See also', [...gatesOf(id).map(t => by('tech:' + t)), ...about, ...told, by('how:How crops grow'), by(CROPS[id]?.tree ? 'rec:treebed' : 'rec:beds')]);
  if (['les', 'how', 'gd'].includes(kind)) add('See also', [...(e.items || []).map(k => pageOf(all, k)), ...mentions(e.h).map(m => by(m.id))].slice(0, 11)); // five chosen ones and the six that a text can bring
  return out.join('');
}

function article(e, all) {
  const x = XDEF.xprinter, tag = e.cat === 'Missions' ? 'Missions' : `${e.cat} / ${e.grp || (e.cat === 'Parts' || e.cat === 'Crops' ? e.kind : e.sec)}`;
  return `<article><div class="fghero"><span>${e.ic}</span><div><small>${tag}</small><h3 tabindex="-1">${e.t}</h3>${e.sub ? `<em>${e.sub}</em>` : ''}</div></div>`
    + (e.cat === 'Recipes' ? e.h.replace('</p>', `</p><div class="fgstats"><span>${ic('printer')}${timeText(x.t)} per print</span><span>${useMeter(x.kw)}</span><span>${energyText(x.kw * x.t / 60)} each</span></div>`) : e.h)
    + (e.cat === 'Missions' ? '<div class="fgline"><button data-x="fg:missions">Open Missions</button></div>' : related(e, all)) + '</article>';
}

// ---------- the list ----------
const short = s => s ? s.startsWith('Needs ') ? 'Locked' : s : '';
function row(e, note) {
  const on = e.id === v.sel && !narrow(), s = unread(e) ? '<b class="new">NEW</b>' : note !== undefined ? '' : ['Recipes', 'Research'].includes(e.cat) ? `<em class="${{ Ready: 'good', Available: 'good', Done: 'good', Known: 'good' }[e.sub] || ''}">${short(e.sub)}</em>` : '';
  return `<button class="fgrow${on ? ' on' : ''}" data-x="fg:open:${escH(e.id)}"${on ? ' aria-current="true"' : ''}>${e.ic}<span>${e.t}${note === undefined ? '' : `<small>${e.cat}${note ? ' · ' + note : ''}</small>`}</span>${s}<i>›</i></button>`;
}
// by category, then in the order of the build menu and the research tree
function sorted(l) {
  const g = [...RGRP.map(r => r[0]), 'More'], b = Object.keys(BRANCH), place = e => CATS.indexOf(e.cat) * 1000 + (e.cat === 'Recipes' ? g.indexOf(e.grp) : e.cat === 'Research' ? b.indexOf(e.grp) : 0);
  return l.map((e, i) => [e, place(e), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(x => x[0]);
}
// headings only where the group changes
function groups(l) {
  let h = '', cat = '', grp = '';
  for (const e of l) {
    const g = e.grp || (e.cat === 'Guides' ? e.sec : '');
    if (e.cat !== cat) { if (v.cat === 'All') h += `<h3>${{ Parts: SEC.mat, Research: SEC.tech }[e.cat] || e.cat}</h3>`; cat = e.cat; grp = ''; }
    if (g && g !== grp) { h += `<h4>${g}</h4>`; grp = g; }
    h += row(e);
  }
  return h;
}

// where the list is: the first row on the screen and how far it has scrolled past. Pixels alone will not do, because rows
// get another height when a phone turns, and a new page pushes the others down. Null is the top
const size = () => $('stage').clientWidth + 'x' + $('stage').clientHeight;
const rowOf = id => [...$('helplist').querySelectorAll('.fgrow')].find(b => b.dataset.x === 'fg:open:' + id);
function keepPlace() {
  const list = $('helplist'), top = list.scrollTop;
  if (!list.clientHeight || laid !== size() || top === (v.pos?.top || 0)) return;
  const r = [...list.querySelectorAll('.fgrow')].find(b => b.offsetTop + b.offsetHeight > top);
  v.pos = top ? { id: r?.dataset.x.slice(8), past: r ? top - r.offsetTop : 0, top } : null;
}
function takePlace() {
  const list = $('helplist'), r = v.pos && rowOf(v.pos.id);
  list.scrollTop = r ? r.offsetTop + v.pos.past : v.pos?.top || 0;
  if (v.pos) v.pos.top = list.scrollTop;
}

// a new page that comes up beside the list counts as read after a moment, so not the ones that flash by while you type
let waits = null, timer = 0;
function readSoon(id) {
  if (id === waits) return;
  clearTimeout(timer); waits = id; const mine = v;
  if (id) timer = setTimeout(() => { waits = null; if (v === mine && v.farm === gm.S && isOn('help') && v.sel === id && (v.detail || !narrow())) { read(id); helpPanel(); } }, 500);
}

const matches = (q, l, all) => { const p = e => [e.sec, e]; return search(q, l.map(p), all.map(p)); };
const inCat = e => v.cat === 'All' || e.cat === v.cat;

export function helpPanel() {
  view(); const el = $('help'), list = $('helplist'), page = $('helppage'), slim = narrow(), all = pages(), q = $('helpq').value.trim();
  if (q !== v.q) { v.q = q; v.pos = null; v.detail = false; v.trail = []; v.sel = null; list.scrollTop = 0; }
  keepPlace(); const hidden = !list.clientHeight, before = list._h;
  frame(el);
  const mine = all.filter(inCat);
  let h = '', order;
  // the page beside the list: the chosen one, or else the first in the list
  const settle = () => { if (!all.some(e => e.id === v.sel)) { v.sel = null; v.detail = false; } if (!v.detail && !order.some(e => e.id === v.sel)) v.sel = order[0]?.id || null; };
  if (q) {
    const f = matches(q, mine, all);
    order = [...f.main, ...f.more].map(p => p.e); const n = order.length, pages = n === 1 ? 'page' : 'pages';
    settle(); const line = p => row(p.e, snippet(p, f.words, escH));
    h = n ? `<p class="note" role="status">${f.partial ? `No page has all of those words. ${n} closest ${pages}:` : f.fixed ? `Showing ${n} ${pages} for “${escH(f.fixed)}”` : `${n} ${pages} for “${escH(q)}”`}</p>` + f.main.map(line).join('') + (f.more.length ? '<h3>Also mentioned in</h3>' + f.more.map(line).join('') : '')
      : `<p role="status">Nothing in the Field Guide matches “${escH(q)}”${v.cat === 'All' ? '' : ' in ' + v.cat}.</p><p class="note">Try a word like copper, landing pad, battery or research.</p><div class="fgline">${v.cat === 'All' ? '' : '<button data-x="fg:cat:All">Search all pages</button>'}<button data-x="fg:clear">Clear search</button></div>`;
  } else {
    const l = mine.filter(listed), left = v.cat === 'All' || v.cat === 'Guides' ? mine.filter(e => e.cat === 'Guides' && !listed(e)).length : 0;
    for (const e of l) if (unread(e)) v.fresh.add(e.id);
    const fresh = l.filter(e => v.fresh.has(e.id)), rest = sorted(l.filter(e => !v.fresh.has(e.id))); order = [...fresh, ...rest]; settle();
    h = `<div class="fgcount"><small>${l.length} ${l.length === 1 ? 'page' : 'pages'}</small>${l.some(unread) ? '<button data-x="fg:read">Mark all read</button>' : ''}</div>`
      + (fresh.length ? '<h3>New</h3>' + fresh.map(e => row(e)).join('') : '') + groups(rest)
      + (left ? `<p class="note">${left} more ${left === 1 ? 'page appears' : 'pages appear'} as you discover new things. The search box finds them already.</p>` : '');
  }
  const reading = slim && v.detail;
  el.classList.toggle('reading', reading);
  $('helpback').hidden = !(reading || v.trail.length);
  $('helpq').placeholder = `Search ${v.cat === 'All' ? 'all pages' : v.cat.toLowerCase()}…`;
  setHTML($('helpcats'), CATS.map(c => `<button data-x="fg:cat:${c}" class="${c === v.cat ? 'on' : ''}" aria-pressed="${c === v.cat}">${c}</button>`).join(''));
  setHTML(list, h); const changed = before !== list._h, now = size();
  const e = all.find(p => p.id === v.sel);
  const up = e && (order.length || v.detail) && (!slim || v.detail);
  setHTML(page, up ? article(e, all) : ''); readSoon(up && unread(e) ? e.id : null);
  if (shown !== v.sel) { shown = v.sel; page.scrollTop = 0; }
  // the list stays where it was: after its rows changed, and when it comes back from a page, a closed window or a turned phone
  if (!reading && (changed || hidden || laid !== now)) takePlace();
  laid = now;
}

// ---------- opening, choosing and going back ----------
const focus = el => el?.focus({ preventScroll: true });
const focusTitle = () => focus($('helppage').querySelector('h3'));
// from another window: the page has to be in the list beside it, so a filter or search that leaves it out goes
function jump(id) {
  choose(id, false); const all = pages(), e = all.find(p => p.id === id), q = $('helpq').value.trim();
  if (e && !inCat(e)) v.cat = 'All';
  if (q) { const f = matches(q, all.filter(inCat), all); if (![...f.main, ...f.more].some(p => p.e === e)) $('helpq').value = v.q = ''; }
  v.pos = { id, past: -60, top: 0 };
}
// panel() calls this just before the window opens. New pages come first, unless you were still searching
export function openGuide() {
  view(); laid = null; v.fresh = new Set(); v.trail = []; // the way back belongs to one visit
  if (want) { jump(want); want = null; return; }
  const fresh = $('helpq').value.trim() ? [] : pages().filter(unread);
  if (fresh.length) { Object.assign(v, { cat: 'All', sel: fresh[0].id, detail: false, pos: null }); v.fresh = new Set(fresh.map(e => e.id)); if (!narrow()) read(v.sel); }
}
function choose(id, follow) {
  if (follow && v.sel !== id) v.trail.push([v.sel, $('helppage').scrollTop]); else if (!follow) v.trail = [];
  v.sel = id; v.detail = true; read(id);
}
// one step back: the page before this one, or the list. False when there is nothing to go back to
export function guideBack() {
  if (!isOn('help')) return false;
  if (v.trail.length) { const [id, top] = v.trail.pop(); v.sel = id; helpPanel(); $('helppage').scrollTop = top; focusTitle(); return true; }
  if (!narrow() || !v.detail) return false;
  v.detail = false; helpPanel(); focus(rowOf(v.sel) || $('helplist').querySelector('.fgrow')); return true;
}
// Escape goes back where list and page take turns. With both on the screen it closes the window, whatever links were followed
export const guideEscape = () => narrow() && guideBack();
// everything behind data-x="fg:..."
export function guideCmd(cmd) {
  const i = cmd.indexOf(':'), a = i < 0 ? cmd : cmd.slice(0, i), k = cmd.slice(i + 1); view(); sfx('tap');
  if (a === 'missions') { panel('missions'); return; }
  if (a === 'guide') { panel('help'); return; }
  if (a === 'go' && !isOn('help')) { want = k; panel('help'); focusTitle(); return; }
  if (a === 'back') { guideBack(); return; }
  if (a === 'read') { readLessons(); save(); }
  if (a === 'cat') { Object.assign(v, { cat: k, pos: null, detail: false, trail: [] }); $('helplist').scrollTop = 0; }
  if (a === 'clear') { $('helpq').value = ''; focus($('helpq')); }
  if (a === 'open' || a === 'go') choose(k, a === 'go');
  helpPanel(); if (a === 'go' || a === 'open' && narrow()) focusTitle();
}

export function wireGuide() {
  const q = $('helpq'), list = $('helplist');
  q.oninput = helpPanel;
  list.addEventListener('scroll', () => { if (v && isOn('help')) keepPlace(); });
  // the arrow keys walk through the list, from the search field too; Enter in the search field opens the first page
  $('help').addEventListener('keydown', e => {
    const rows = [...list.querySelectorAll('.fgrow')], at = rows.indexOf(document.activeElement), inQ = e.target === q;
    if (!rows.length || at < 0 && !inQ) return;
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: inQ ? NaN : 0, End: inQ ? NaN : rows.length - 1 }[e.key];
    if (inQ && e.key === 'Enter') { e.preventDefault(); rows[0].click(); } else if (to === -1) { e.preventDefault(); q.focus(); } else if (rows[to]) { e.preventDefault(); rows[to].focus(); rows[to].scrollIntoView({ block: 'nearest' }); }
  });
  new ResizeObserver(() => { for (const id of ['help', 'missions']) if (isOn(id)) { frame($(id)); if (id === 'help') helpPanel(); } }).observe($('stage'));
}
