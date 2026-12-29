// js/port-ui.js - Little Moon Farm: the part of the device window that sets what a port lets through
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { STOCK, ITEMN, ic, canStore } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { MODESF, ruleText } from './belts.js';
import { found } from './dev.js';
import { hud } from './ui.js';
import { currentDevice } from './digital-ui.js';
import { isPort, portHatches } from './ports.js';
import { perHour } from './time.js';

const HELP = {
  din: { items: 'Only the items you choose go into the storage.', not: 'Everything goes into the storage, except the items you choose.', any: 'Everything goes into the storage.' },
  dout: { items: 'Only the items you choose come out. The first one you chose goes first.', not: 'Everything comes out, except the items you choose.', any: 'Everything comes out, until the storage is empty.' },
};
export const portReset = () => { $('portq').value = ''; $('portgrid').scrollTop = 0; };
export const portRow = o => [o.k === 'dout' ? 'Gives out' : 'Takes in', ruleText(o.r[0])];

export function portPanel(o) {
  const r = o.r[0], n = portHatches(o).length, q = $('portq').value.trim().toLowerCase(), pick = r.m !== 'any';
  setHTML($('diginfo'), `<p class="note">Up to ${perHour(Math.round(60 * (gm.lampsOff ? 1 : gm.pace)), 'items')}${n > 1 ? `, for all ${n} hatches together` : ''}.</p>`);
  setHTML($('portmode'), Object.keys(MODESF).map(m => `<button class="${m === r.m ? 'on' : ''}" data-x="pmode:${m}" aria-pressed="${m === r.m}">${MODESF[m]}</button>`).join(''));
  setHTML($('portnote'), HELP[o.k][r.m]);
  $('portq').style.display = $('portgrid').style.display = pick ? '' : 'none';
  if (!pick) return;
  const l = q ? found(q).filter(canStore) : [...r.l, ...STOCK.filter(k => !r.l.includes(k)).sort((a, b) => ITEMN[a].localeCompare(ITEMN[b]))];
  setHTML($('portgrid'), l.map(k => `<button class="devit ${r.l.includes(k) ? 'on' : ''}" data-x="pitem:${k}" aria-pressed="${r.l.includes(k)}" title="${ITEMN[k]}">${ic(k)}<span>${ITEMN[k]}</span></button>`).join('') || '<p class="note">Nothing found.</p>');
}

// buttons: pmode:<rule>, pitem:<item to add or take off>
export function portCmd(a, v) {
  const o = currentDevice();
  if (!isPort(o)) return;
  const { m, l } = o.r[0];
  o.r = [a === 'pmode' ? { m: v, l } : { m, l: l.includes(v) ? l.filter(k => k !== v) : [...l, v] }];
  sfx('tap'); save(); hud();
}

export function wirePort() {
  $('portq').oninput = () => { $('portgrid').scrollTop = 0; hud(); };
  $('portq').onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); if (e.target.value) { e.target.value = ''; hud(); } else e.target.blur(); }
    if (e.key === 'Enter') { const b = $('portgrid').querySelector('button'); if (e.target.value && b) portCmd('pitem', b.dataset.x.slice(6)); }
  };
}
