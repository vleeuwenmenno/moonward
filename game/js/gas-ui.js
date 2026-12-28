// js/gas-ui.js - Little Moon Farm: the window, the menu rows and the drawing of gas tanks, valves and pumps
import { gm } from './state.js';
import { $, mini, setHTML } from './core.js';
import { ITEMN } from './data.js';
import { sfx } from './audio.js';
import { CABLE } from './world.js';
import { save } from './save.js';
import { bagFits, give, hud, isOn, panel, say, windowTitle } from './ui.js';
import { paintGas, paintGasPipe, paintPort } from './gas-art.js';
import { GAS, GASDEV, agreed, currentGas, cutPipes, fillText, flowText, gasDevs, gasFill, gasIn, gasMix, gasNet, isGasTank, isLoose, isPump, isValve, keptGas, mixRows, mixText, otherPort, pctText, pipeLen, portAt, portId, portName, portObj, portOf, portSpot, portsOf, pumpState, pumpWorks, sameNet, setGas, turnMix, unitText } from './gas.js';

const upper = t => t[0].toUpperCase() + t.slice(1), slow = () => gm.pace < .995 && !gm.lampsOff ? ', slower on low power' : '';
const joinedTanks = port => gasNet(port).tanks.length;
const barColor = p => p > .95 ? '#ff9a90' : '#9df08a';
const amountText = (n, cap) => `${unitText(n).replace(/ units?$/, '')} of ${cap} units`;
// how full the tanks behind a port are, how much that is and whether gas comes or goes. A side without a tank has nothing to measure
const meter = port => { const n = gasNet(port), p = gasFill(port); return n.cap ? `<div class="gasbar"><b>${fillText(p)}</b>${mini(p, barColor(p))}</div><p>${amountText(gasIn(port), n.cap)}${n.tanks.length > 1 ? ` in ${n.tanks.length} joined tanks` : ''}. ${flowText(port)}.</p>` : '<p class="note">No gas tank on this side yet.</p>'; };
const contents = m => { const l = mixRows(m); return l.length ? l.map(r => `<div class="item gasrow"><i style="background:${r.c}"></i><div>${r.n}<small>${r.f}</small></div><span>${unitText(r.amount)} · ${pctText(r.part)}</span></div>`).join('') : '<p class="note">Empty.</p>'; };
// a port with everything it is connected to
function portRows(o) {
  return GASDEV[o.k].ports.map(p => {
    const id = portId(o, p.id), l = gm.S.gasPipes.filter(w => w.includes(id));
    return `<div class="item gasport"><div>${p.n}<small>${l.length ? `${l.length} pipe${l.length === 1 ? '' : 's'}` : 'No pipe'}</small></div><button data-x="gasAdd:${p.id}" aria-label="Connect a gas pipe to: ${p.n.toLowerCase()}" ${gm.S.bag.gpipe > 0 ? '' : 'disabled'}>Connect</button></div>`
      + l.map(w => { const q = otherPort(w, id); return `<div class="item gaslink"><div>${upper(portName(q))}</div><button data-x="gasCut:${p.id}:${q}" aria-label="Remove the pipe to ${portName(q)}">Remove</button></div>`; }).join('');
  }).join('') + (gm.S.bag.gpipe > 0 ? '' : '<p class="note">Bring gas pipes to connect it.</p>');
}
const mixNote = (o, mix) => !mix || isValve(o) && o.on ? '' : `${isValve(o) ? 'Opening it mixes' : 'It adds to what is there: this mixes'} ${mix.text}. Nothing separates them again yet.`;
let shown = null; // { id, ok }: the machine in the window and the mixture its note warns for. Pressing its button agrees to that and no more

export function gasPanel(o) {
  const [a, b] = portsOf(o), said = gm.clock - gm.sayT < 4 && gm.sayTx ? `<p class="bsay" role="status">${gm.sayTx}</p>` : '';
  windowTitle('mtitle', o.k, `${ITEMN[o.k]} #${o.id}`);
  if (isGasTank(o)) {
    const n = joinedTanks(a), own = mixRows(o.gas || {}).reduce((s, r) => s + r.amount, 0);
    setHTML($('mstat'), meter(a) + (n > 1 ? `<p>This tank: ${amountText(own, GASDEV[o.k].cap)}.</p>` : ''));
    setHTML($('minv'), `<div class="cap"><span>Gas in this tank</span></div>${contents(o.gas || {})}`);
  } else {
    const on = !!o.on, mix = turnMix(o), note = mixNote(o, mix), side = (p, n) => `<div class="cap"><span>${n}</span></div>${meter(p)}${gasNet(p).cap ? `<p class="note">${mixText(gasMix(gasNet(p)))}</p>` : ''}`;
    shown = { id: o.id, ok: mix?.ok || new Map() };
    setHTML($('mstat'), `<p>${isValve(o) ? on ? 'Open: both sides are one network' : 'Closed: the two sides are apart' : pumpState(o) + (pumpWorks(o) ? `, ${GAS.kw} kW${slow()}` : '')}</p><button class="go gasgo" data-x="gasFlip" aria-pressed="${on}">${isValve(o) ? on ? 'Close the valve' : 'Open the valve' : on ? 'Switch the pump off' : 'Switch the pump on'}</button>${note ? `<p class="gasnote">${note}</p>` : ''}`);
    setHTML($('minv'), `<div class="gassides"><div>${side(a, isPump(o) ? 'Inlet' : 'Left side')}</div><div>${side(b, isPump(o) ? 'Outlet' : 'Right side')}</div></div>`);
  }
  setHTML($('mout'), `<div class="cap"><span>Gas pipes</span></div>${portRows(o)}${said}`);
}

// Switches a valve or pump. ok: what its window warned for. From its menu there is none, so one that would mix gases opens its window first.
// With a warning that is out of date it stays as it is, and the window shows the new one
export function flipGas(o, ok) {
  if (!o || isGasTank(o)) return;
  const mix = o.on ? null : turnMix(o);
  if (!agreed(ok, mix)) { if (ok) say(`This now mixes ${mix.text}. Press again to agree`); else { gm.xmId = o.id; panel(null); panel('machine'); } return; }
  setGas(o, !o.on); sfx('switch'); save(); hud();
}
export function gasCmd(v) {
  const [a, p, ...rest] = v.split(':');
  if (!['gasFlip', 'gasAdd', 'gasCut'].includes(a)) return false;
  const o = currentGas();
  if (!o || !isOn('machine')) return true;
  if (a === 'gasFlip') { flipGas(o, shown?.id === o.id ? shown.ok : new Map()); return true; }
  const id = portId(o, p);
  if (!portOf(id)) return true;
  if (a === 'gasAdd') { if (!(gm.S.bag.gpipe > 0)) { say('No gas pipe in your backpack'); return true; } panel(null); gm.wire = { a: id, gas: 1 }; sfx('tap'); hud(); return true; }
  const w = gm.S.gasPipes.filter(l => l.includes(id) && l.includes(rest.join(':')));
  if (!w.length) return true;
  if (!bagFits({ gpipe: w.length })) { say('No room in your backpack for the pipe'); return true; }
  give('gpipe', cutPipes(w)); sfx('switch'); save(); hud();
  return true;
}

// the rows, bar and colour of its menu
export function gasRows(o) {
  const [a, b] = portsOf(o), side = p => gasNet(p).cap ? `${fillText(gasFill(p))}${gasIn(p) > 0 ? `, ${mixText(gasMix(gasNet(p))).toLowerCase()}` : ''}` : 'No tank';
  if (isGasTank(o)) {
    const n = joinedTanks(a), l = mixRows(o.gas || {});
    return [[['Level', fillText(gasFill(a))], ['Flow', flowText(a).replace(/^Gas flows (.)/, (_, c) => c.toUpperCase())], ...(l.length ? l.map(r => [r.n, `${unitText(r.amount)}, ${pctText(r.part)}`]) : [['Gas', 'Empty']]), ['Joined to', n > 1 ? `${n - 1} other tank${n > 2 ? 's' : ''}` : 'No other tank'], keptGas(o.k) && ['Kept for next', keptGas(o.k)]], gasFill(a), barColor(gasFill(a))];
  }
  if (isValve(o)) return [[['Valve', o.on ? 'Open' : 'Closed'], ['Left side', side(a)], ['Right side', side(b)]]];
  return [[['Status', pumpState(o)], ['Inlet', side(a)], ['Outlet', side(b)], ['Uses', (pumpWorks(o) ? +(GAS.kw * gm.pace).toFixed(1) : 0) + ' kW']]];
}
export const flipLabel = o => isValve(o) ? o.on ? 'Close' : 'Open' : o.on ? 'Switch off' : 'Switch on';

// Use the same art for a placement ghost, without taking gas from storage or querying a missing network.
export function drawGas(o, R) {
  const { x, y, w, h } = o, dev = GASDEV[o.k];
  if (isGasTank(o)) {
    const contents = o.id ? o.gas : gm.S.gasKept?.find(q => q.k === o.k)?.gas;
    const rows = mixRows(contents || {}), fill = rows.reduce((a, r) => a + r.amount, 0) / dev.cap;
    const gas = rows.length > 1 ? 'M' : rows[0]?.f[0] || '-';
    paintGas(R, o.k === 'gtankl' ? 'largeTank' : 'tank', { x, y: y - 8, w, h: h + 8 },
      { gas, fill, color: rows.length === 1 ? rows[0].c : undefined });
  } else if (isValve(o)) {
    paintGas(R, 'valve', { x, y: y - 2, w, h: h + 2 }, { closed: !o.on });
  } else if (isPump(o)) {
    paintGas(R, 'pump', o, { powered: !o.id || !gm.lampsOff && gm.pace > 0,
      off: !o.on, flow: o.id && pumpWorks(o), phase: gm.clock });
  }
  for (const p of dev.ports) paintPort([x + p.x, y + p.y], R);
}
export function drawGasPipes(R) {
  for (const l of gm.S.gasPipes) {
    const [p, q] = l.map(portSpot);
    if (!p || !q || Math.max(p.x, q.x) < gm.camX - 4 || Math.min(p.x, q.x) > gm.camX + gm.VW + 4 || Math.max(p.y, q.y) < gm.camY - 4 || Math.min(p.y, q.y) > gm.camY + gm.VH + 4) continue;
    // gas runs towards the inlet of a working pump and away from its outlet
    const i = [p, q].findIndex(e => isPump(e.o) && pumpWorks(e.o)), own = l[i], into = own?.endsWith(':in');
    paintGasPipe([p.x, p.y], [q.x, q.y], R, { loose: isLoose(l), flow: !own ? 0 : (own === l[1]) === into ? 1 : -1, color: own && mixRows(gasMix(gasNet(portId([p, q][i].o, 'in'))))[0]?.c, clock: gm.clock });
  }
}
// every port as a dot while a gas pipe is in hand: white is where it starts, grey is joined to that already, red is too far
export function drawPorts(R) { const a = gm.wire.a; for (const o of gasDevs()) for (const p of portsOf(o)) paintPort(portAt(p), R, p === a ? '#fff' : a && sameNet(a, p) ? '#8993aa' : a && pipeLen(a, p) > CABLE ? '#ff7468' : '#9df08a'); }
