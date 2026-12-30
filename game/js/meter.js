// js/meter.js - Little Moon Farm: the two signs for flows, one for power and one for gas. Every window, menu, table and preview shows a flow with them, so they only have to be learned once.
// An arrow into the bolt or the cloud: this thing takes it in. An arrow out of it: it gives it out. The cloud has the colour and the letter of its gas.
// The words and numbers come from units.js. Directions: 'in' uses or fills, 'out' makes or empties, 'by' passes through (a pump), '' stands still. An amount of nothing always stands still
import { ic } from './data.js';
import { gasText, balanceText, powerText } from './units.js';
import { gasInfo, gasLetter, isLiquid } from './gas.js';
import { gasGlyph } from './gas-art.js';

const px = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const svg = (w, h, cls, body) => `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
export const FLOW = { in: '#ff8a80', out: '#9df08a', by: '#8fdcf2', '': '#6d6886' };
const arrow = d => svg(7, 7, 'arr', px(0, 3, 3, 1, FLOW[d]) + [7, 5, 3, 1].map((h, i) => px(3 + i, (7 - h) / 2, 1, h, FLOW[d])).join(''));
const CLOUD = [[3, 5], [1, 9], [0, 11], [0, 11], [0, 11], [0, 11], [0, 11], [1, 9], [3, 5]];
const DROP = [[5, 1], [4, 3], [2, 7], [1, 9], [1, 9], [1, 9], [1, 9], [2, 7], [4, 3]]; // a liquid
// any: more than one gas
export function gasIcon(k) {
  const c = k === 'any' ? '#ffd17e' : gasInfo(k).c, l = k === 'any' ? 'M' : gasLetter(k);
  return svg(11, 9, 'i cloud', (k !== 'any' && isLiquid(k) ? DROP : CLOUD).map(([x, w], y) => px(x, y, w, 1, c)).join('') + gasGlyph(l).map((row, y) => [0, 1, 2].filter(x => row & 4 >> x).map(x => px(4 + x, y + 2, 1, 1, '#17132a')).join('')).join(''));
}
const WORD = { power: { in: 'Uses', out: 'Makes', by: 'Passes on', '': 'No power flows' }, gas: { in: 'Takes in', out: 'Gives out', by: 'Moves', '': 'No gas flows' } };
const safe = t => t.replace(/</g, '&lt;');
// to: the id of the thing it belongs to, '' for the whole base. Then it is a button that opens the history, see history.js
function sign(kind, icon, dir, text, what, word, to, res = 'power') {
  const d = text.startsWith('0 ') ? '' : dir, say = safe(d ? `${word || WORD[kind][d]} ${text}${what}` : WORD[kind][''] + what);
  const live = to !== undefined, tag = live ? 'button' : 'span';
  return `<${tag} class="meter ${kind}${d ? ' ' + d : ''}" ${live ? `data-x="hist:${res}|${to}"` : 'role="img"'} aria-label="${say}${live ? '. Show its history' : ''}" title="${say}${live ? '. Click for its history' : ''}">${d === 'out' ? icon + arrow(d) : d === 'by' ? arrow(d) + icon + arrow(d) : arrow(d) + icon}<span>${safe(text)}</span></${tag}>`;
}
// kw: how much. word: another word than Uses or Makes
export const powerMeter = (kw, dir, { word, to } = {}) => sign('power', ic('power'), dir, powerText(Math.abs(kw)), '', word, to);
export const useMeter = (kw, to) => powerMeter(kw, 'in', { to });
export const makeMeter = (kw, to) => powerMeter(kw, 'out', { to });
// what is left over (+) or short (-) of a whole network
export const balanceMeter = (kw, to) => sign('power', ic('power'), kw < 0 ? 'in' : 'out', balanceText(kw), '', kw < 0 ? 'Short, uses more than it makes:' : 'Left over:', to);
// a battery or tank fills with 'in' and empties with 'out'
export const storeMeter = (kw, to) => powerMeter(kw, kw < 0 ? 'out' : 'in', { to, word: kw < 0 ? 'Gives' : 'Fills with' });
// rate: units a second. k: which gas, or 'any'
export const gasName = k => k === 'any' ? 'Mixed gas' : gasInfo(k).n;
export const gasMeter = (k, rate, dir, to) => sign('gas', gasIcon(k), dir, gasText(rate), ' of ' + gasName(k).toLowerCase(), '', to, k);
// a reading that is no flow, such as a pressure or how much there is. to: 'bar|air:base', what to open in the history
export const readSign = (icon, text, name, to) => `<button class="meter read" data-x="hist:${to}" aria-label="${safe(name)} ${safe(text)}. Show its history" title="${safe(name)} ${safe(text)}. Click for its history">${icon}<span>${safe(text)}</span></button>`;
// side by side, and on two lines where there is no room
export const meters = (...l) => `<div class="meters">${l.filter(Boolean).join('')}</div>`;
