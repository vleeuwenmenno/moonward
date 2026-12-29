// js/farmpc-ui.js - Little Moon Farm: the window of a Farm computer (farmpc.js): the crops to keep, in order, and the sowers that listen to it. It shares the window of the loose machines
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { CROPS, ITEMN, KEYS, ic, owns } from './data.js';
import { powerRow } from './flows.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { isSower } from './plots.js';
import { FIRSTN, MOSTN, MOSTROWS, connect, currentPc, disconnect, dropRow, pcOf, pcText, raiseRow, setRow, sowersOf, survey } from './farmpc.js';
import { currentSower, rowText, sowerInfo, sowerText } from './sower.js';
import { hud, windowTitle } from './ui.js';

const num = n => n.toLocaleString('en-US'), low = k => CROPS[k].n.toLowerCase();
const places = o => { const n = sowerInfo(o).places; return `${n} place${n === 1 ? '' : 's'} in reach`; };
let open = null; // the crop whose amount can be changed: { id, k }
const chosen = o => o.rows.find(r => open?.id === o.id && open.k === r.k);

export function pcPanel(o) {
  const seen = survey(), mine = sowersOf(o), all = gm.S.objs.filter(isSower), can = KEYS.filter(k => owns(k) && !o.rows.some(r => r.k === k)), sel = chosen(o);
  windowTitle('mtitle', o.k, `${ITEMN.farmpc} #${o.id}`);
  setHTML($('mstat'), `<div class="item pcrow"><div>${pcText(o)}<small>${mine.length ? `Steers ${mine.length} sower${mine.length === 1 ? '' : 's'}` : 'Steers nothing yet'}</small></div><button data-x="pcoff" aria-pressed="${!!o.off}">${o.off ? 'Resume' : 'Pause'}</button></div>${powerRow('g' + o.id)}`);
  setHTML($('minv'), `<div class="cap"><span>Keep ${o.rows.length}/${MOSTROWS}</span></div>` + o.rows.map((r, i) => {
    const s = rowText(o, r, seen), way = seen.way[r.k] || 0, on = r === sel;
    return `<div class="item pcrow ${on ? 'on' : ''}"><button class="pcsel" data-x="pcsel:${r.k}" aria-expanded="${on}">${ic(r.k)}<span>${CROPS[r.k].n}<b>${num(seen.stock[r.k] || 0)} of ${num(r.n)}</b><small class="${s.on ? '' : 'off'}">${way ? num(way) + ' on the way · ' : ''}${s.t}</small></span></button>${i ? `<button data-x="pcup:${r.k}" aria-label="${CROPS[r.k].n} goes first" title="Goes before the one above">▲</button>` : ''}<button data-x="pcdel:${r.k}" aria-label="Stop keeping ${low(r.k)}" title="Stop">✕</button></div>`
      + (on ? `<div class="pcn">${[-10, -1, 1, 10].map(d => `<button data-x="pcn:${d}" ${d < 0 ? r.n <= 1 ? 'disabled' : '' : r.n >= MOSTN ? 'disabled' : ''} aria-label="${Math.abs(d)} ${d < 0 ? 'fewer' : 'more'}">${d < 0 ? '−' : '+'}${Math.abs(d)}</button>`).join('')}</div>` : '');
  }).join('') + (o.rows.length > 1 ? '<p class="note">The top one goes first.</p>' : '')
    + (o.rows.length >= MOSTROWS ? '<p class="note">The list is full.</p>' : can.length ? `<div class="cap"><span>Add a crop</span></div><div class="cats">${can.map(k => `<button data-x="pcadd:${k}">${ic(k)}${CROPS[k].n}</button>`).join('')}</div>` : ''));
  setHTML($('mout'), `<div class="cap"><span>Automatic sowers</span></div>` + (all.map(s => {
    const c = pcOf(s), here = c === o;
    return `<div class="item pcrow">${ic('sower')}<div>Sower #${s.id}<small>${here ? sowerText(s) : c ? `Listens to farm computer #${c.id}` : places(s)}</small></div>${here ? `<button data-x="pcunlink:${s.id}">Disconnect</button>` : `<button data-x="pclink:${s.id}" ${c ? 'disabled' : ''}>Connect</button>`}</div>`;
  }).join('') || '<p class="note">There is no Automatic sower yet.</p>')
    + '<p class="note">Counts the crops in all chests and drive racks. On the way are plants, and crops in pickers and on rovers. Your backpack, belts and machines do not count.</p>');
}
// the part of a sower's window about its computer
export function pcRow(o) {
  const c = pcOf(o);
  return c ? `<div class="item pcrow">${ic('farmpc')}<div>Farm computer #${c.id}<small>It chooses the crop. Without it: ${o.pick ? low(o.pick) : 'nothing'}</small></div><button data-x="pcunlink:${o.id}">Disconnect</button></div>` : '';
}

const CMDS = ['pcadd', 'pcsel', 'pcn', 'pcup', 'pcdel', 'pcoff', 'pclink', 'pcunlink'];
export const isPcCmd = a => CMDS.includes(a);
export function pcCmd(a, v) {
  const o = currentPc(), s = gm.S.objs.find(q => q.id === +v && isSower(q));
  // from the window of the sower itself, or that of its computer
  if (a === 'pcunlink') { if (!s || !pcOf(s) || s !== currentSower() && pcOf(s) !== o) return; disconnect(s); sfx('switch'); }
  else if (!o) return;
  else if (a === 'pclink') { if (!s || !connect(o, s)) return; sfx('switch'); }
  else if (a === 'pcsel') { open = chosen(o)?.k === v ? null : { id: o.id, k: v }; sfx('tap'); hud(); return; }
  else if (a === 'pcoff') { if (o.off) delete o.off; else o.off = 1; sfx('switch'); }
  else if (a === 'pcadd') { if (!KEYS.includes(v) || !owns(v) || o.rows.some(r => r.k === v) || !setRow(o, v, FIRSTN)) return; open = { id: o.id, k: v }; sfx('tap'); }
  else if (a === 'pcn') { const r = chosen(o); if (!r) return; setRow(o, r.k, r.n + +v); sfx('tap'); }
  else if (a === 'pcup') { raiseRow(o, v); sfx('tap'); }
  else { dropRow(o, v); sfx('drop'); }
  save(); hud();
}
