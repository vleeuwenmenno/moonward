// js/gas-pc-ui.js - Moonward: the window of the Gas computer (gas-pc.js): its rules in order, each as a sentence with what it does now, and the machines that follow them. It shares the window of the loose machines and looks like that of the Farm computer
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { ITEMN, ic } from './data.js';
import { powerRow } from './flows.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { gasInfo, gasName } from './gas.js';
import { CHOICE, GPC, MAKERS, MOSTGAS, PERCENT, RULES, addRule, canAdd, currentGasPc, gasPcText, inNet, netOfRule, orderText, pickTank, raiseRule, reset, ruleState, ruleText, runs, steer, steered, tanksFor } from './gas-pc.js';
import { hud, windowTitle } from './ui.js';

const num = n => Math.floor(n + 1e-6).toLocaleString('en-US'), upper = t => t[0].toUpperCase() + t.slice(1);
let open = null; // the rule that can be changed
const TAGS = { Active: 'on', Check: 'off', Overruled: 'off' };
const pick = (title, set, now, all) => `<div class="cap"><span>${title}</span></div><div class="seg gasseg gaspick" role="group" aria-label="${title}">${all.map(([v, t]) => `<button class="${v === now ? 'on' : ''}" data-x="gpset:${set}:${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
const step = (r, l, least, most) => `<div class="pcn">${l.map(d => `<button data-x="gpn:${d}" ${d < 0 ? r.n <= least ? 'disabled' : '' : r.n >= most ? 'disabled' : ''} aria-label="${Math.abs(d)} ${d < 0 ? 'less' : 'more'}">${d < 0 ? '−' : '+'}${Math.abs(d)}</button>`).join('')}</div>`;
// the gases of this farm: warm ones always, CO2 and liquids once they are known, and what the rule has already
const gases = r => CHOICE.filter(k => k === r.gas || (k === 'co2' ? gm.S.tech.co2 : gasInfo(k).liquid ? gm.S.tech.cryo : true)).map(k => [k, gasInfo(k).n]);
const steps = r => { const big = netOfRule(r)?.cap > 1000; return big ? [-500, -50, 50, 500] : [-50, -10, 10, 50]; };
const HINT = { fill: 'It switches the machines that make this gas on and off. The pipe has to go straight from the machine to this tank.', keep: 'It stops the machines that use this gas when less is left. Pumps, vents, injectors and gas furnaces go on.', power: `They wait below this level and start again ${GPC.pct}% above it.`, water: `Every electrolyser looks at its own water tanks, waits below this level and starts again ${GPC.pct}% above it.`, night: 'In the dark your fuel cells make what is missing. By day they follow their own switch.' };
function details(r) {
  let h = '';
  if (r.gas) {
    const l = tanksFor(r.gas, r), net = netOfRule(r);
    h = pick('Gas', 'gas', r.gas, gases(r)) + (l.length ? pick('Tank', 'at', l.find(t => t.net === net)?.id, l.map(t => [t.id, `${upper(gasName(t.o))}${t.more ? ` and ${t.more} more` : ''}, ${num(inNet(t.net, r.gas))}/${num(t.net.cap)}`])) : '<p class="note">There is no tank for this gas yet.</p>')
      + `<div class="cap"><span>Units</span></div>` + step(r, steps(r), 1, MOSTGAS);
  } else if (r.who) h = pick('Machines', 'who', r.who, Object.entries(MAKERS).map(([k, [n]]) => [k, n]));
  if (r.n && !r.gas) h += `<div class="cap"><span>${r.k === 'water' ? 'Water' : 'Batteries'}</span></div>` + step(r, [-10, -PERCENT.step, PERCENT.step, 10], PERCENT.least, PERCENT.most);
  return `<div class="gpmore">${h}<p class="note">${HINT[r.k]}</p></div>`;
}
const words = (c, i, title) => { const s = ruleState(c, i); return `<span>${i + 1}. ${title}<small><i class="gptag ${TAGS[s.tag] || ''}">${s.tag}</i> ${s.t}</small></span>`; };

export function gasPcPanel(c) {
  const all = steered(), can = Object.keys(RULES).filter(k => canAdd(c, k));
  windowTitle('mtitle', c.k, `${ITEMN.gaspc} #${c.id}`);
  setHTML($('mstat'), `<div class="item pcrow"><div role="status">${gasPcText(c)}<small>The top rule that has something to say wins</small></div><button data-x="gpoff" aria-pressed="${!!c.off}">${c.off ? 'Resume' : 'Pause'}</button></div>${powerRow('g' + c.id)}`);
  setHTML($('minv'), `<div class="cap"><span>Rules ${1 + c.rows.length}/${GPC.most}</span></div><div class="item pcrow gprule gplife">${words(c, 0, 'Life support first')}</div>` + c.rows.map((r, i) => {
    const on = r === open, t = ruleText(r);
    return `<div class="item pcrow gprule ${on ? 'on' : ''}"><button class="pcsel" data-x="gpsel:${i}" aria-expanded="${on}">${words(c, i + 1, t)}</button>${i ? `<button data-x="gpup:${i}" aria-label="${t}: goes first" title="Goes before the one above">▲</button>` : ''}<button data-x="gpdel:${i}" aria-label="Remove rule: ${t}" title="Remove">✕</button></div>${on ? details(r) : ''}`;
  }).join('') + (can.length ? `<div class="cap"><span>Add a rule</span></div><div class="cats">${can.map(k => `<button data-x="gpadd:${k}">${RULES[k].n}</button>`).join('')}</div>` : '<p class="note">The list is full.</p>'));
  setHTML($('mout'), `<div class="cap"><span>Machines it can switch</span></div>` + (all.map(o => `<div class="item pcrow">${ic(o.k)}<div>${upper(gasName(o))}: ${runs(o) ? 'on' : 'off'}<small>${orderText(o)}</small></div></div>`).join('') || '<p class="note">Electrolysers, gas mixers, liquefiers, CO2 scrubbers and fuel cells show up here.</p>')
    + '<p class="note">It never changes the switch of a machine itself. Without power, paused or picked up, every machine follows its own switch again. Air, water and power that are kept for you stay kept.</p>');
}

export function gasPcCmd(v) {
  const [a, p, q] = v.split(':');
  if (!['gpadd', 'gpsel', 'gpset', 'gpn', 'gpup', 'gpdel', 'gpoff'].includes(a)) return false;
  const c = currentGasPc();
  if (!c) return true;
  const r = c.rows.includes(open) ? open : null, row = c.rows[+p];
  if (a === 'gpoff') { if (c.off) delete c.off; else c.off = 1; sfx('switch'); }
  else if (a === 'gpadd') { const n = addRule(c, p); if (!n) return true; open = n; sfx('tap'); }
  else if (a === 'gpsel') { if (!row) return true; open = r === row ? null : row; sfx('tap'); hud(); return true; }
  else if (a === 'gpup') { if (!row) return true; raiseRule(c, +p); sfx('tap'); }
  else if (a === 'gpdel') { if (!row) return true; c.rows.splice(+p, 1); sfx('drop'); }
  else if (!r) return true;
  else if (a === 'gpn') { const d = +p; if (!r.n || !Number.isFinite(d)) return true; const [lo, hi] = r.gas ? [1, MOSTGAS] : [PERCENT.least, PERCENT.most]; r.n = Math.min(hi, Math.max(lo, r.n === 1 && d > 1 ? d : r.n + d)); reset(r); sfx('tap'); }
  else {
    if (p === 'gas' && r.gas && gases(r).some(g => g[0] === q)) { r.gas = q; pickTank(r); }
    else if (p === 'at' && r.gas && tanksFor(r.gas, r).some(t => t.id === +q)) r.at = +q;
    else if (p === 'who' && r.who && Object.hasOwn(MAKERS, q)) r.who = q;
    else return true;
    reset(r); sfx('switch');
  }
  steer(0); save(); hud();
  return true;
}
