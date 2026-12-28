// js/gas-ui.js - Little Moon Farm: the window, the menu rows and the drawing of gas tanks, valves, pumps, electrolysers and oxygen vents
import { gm } from './state.js';
import { $, mini, setHTML } from './core.js';
import { ITEMN } from './data.js';
import { sfx } from './audio.js';
import { CABLE } from './world.js';
import { save } from './save.js';
import { bagFits, give, hud, isOn, panel, say, span, windowTitle } from './ui.js';
import { paintGas, paintGasPipe, paintPort } from './gas-art.js';
import { capIn, supplyOf, waterIn, waterText } from './water.js';
import { FILLS, KEEPS, MODES, SPLIT, airLasts, fillOf, keepOf, keptText, modeOf, splitBlocked, splitPart, splitState, splitWorks, ventBlocked, ventState, ventWorks, waterKept } from './electro.js';
import { AIRKEEP, GAS, GASDEV, agreed, airKeep, canFlip, currentGas, cutPipes, fillText, flowText, gasDevs, gasFill, gasIn, gasInfo, gasMix, gasNet, isGasTank, isLoose, isPump, isSplitter, isValve, isVent, keptGas, mixRows, mixText, otherPort, pctText, pipeLen, portAt, portFlow, portId, portName, portObj, portOf, portSpot, portsOf, pumpState, pumpWorks, sameNet, setGas, turnMix, unitText } from './gas.js';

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

// one of a few choices. set: the setting of gasSet, now: the choice of this moment
const choose = (title, set, now, all) => `<div class="cap"><span>${title}</span></div><div class="seg gasseg" role="group" aria-label="${title}">${all.map(([v, t]) => `<button class="${v === now ? 'on' : ''}" data-x="gasSet:${set}:${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
const percents = l => l.map(v => [v, v + '%']), kwOf = o => +(SPLIT.kw * splitPart(o)).toFixed(1);
const MODETEXT = { surplus: 'It only uses power that comes in and nothing else needs, once the batteries are full enough.', day: 'It runs by daylight, also from the batteries.', always: 'It runs day and night, also from the batteries.' };
function splitPanel(o) {
  const s = supplyOf('g' + o.id), h2 = portId(o, 'h2'), o2 = portId(o, 'o2'), mode = modeOf(o), n = gm.S.pipes.filter(p => p.includes('g' + o.id)).length;
  const side = (p, t) => `<div><div class="cap"><span>${t}</span></div>${meter(p)}</div>`;
  setHTML($('mstat'), `<p role="status">${splitState(o)}${splitWorks(o) ? `, ${kwOf(o)} kW${slow()}` : ''}</p><button class="go gasgo" data-x="gasFlip" aria-pressed="${!!o.on}">${o.on ? 'Switch it off' : 'Switch it on'}</button>`);
  setHTML($('minv'), `<div class="gassides">${side(h2, 'Hydrogen')}${side(o2, 'Oxygen')}</div>
<div class="cap"><span>Water</span></div><div class="gaswater"><p>${s.length ? `${waterText(s)}, and it leaves ${Math.round(waterKept(o, s))}` : 'No water tank yet'}</p><button data-x="gasWater" aria-label="Connect a water pipe" ${gm.S.bag.pipe > 0 ? '' : 'disabled'}>Connect</button></div>${s.length ? `<div class="wide">${mini(waterIn(s) / capIn(s), '#8fdcf2')}</div>` : ''}${!n && !(gm.S.bag.pipe > 0) ? '<p class="note">Bring a water pipe to connect it.</p>' : ''}
${choose('Leave for plants and air', 'keep', keepOf(o), percents(KEEPS))}
${choose('When it runs', 'mode', mode, Object.entries(MODES))}<p class="note">${MODETEXT[mode]}${mode === 'surplus' ? '' : ` It stops below ${SPLIT.low} kWh.`}</p>
${mode === 'surplus' ? choose('Fill the batteries first to', 'fill', fillOf(o), percents(FILLS)) : ''}
${choose('When the hydrogen tank is full', 'let', o.let ? 1 : 0, [[0, 'Stop'], [1, 'Let it out']])}<p class="note">${o.let ? `Hydrogen that does not fit is lost, so oxygen goes on.${o.gone > 0 ? ` Let out so far: ${unitText(o.gone)}.` : ''}` : 'Nothing is lost. Oxygen stops too.'}</p>`);
}
function ventPanel(o) {
  const p = portId(o, 'in');
  setHTML($('mstat'), `<p role="status">${ventState(o)}</p>`);
  setHTML($('minv'), `<div class="cap"><span>Oxygen in store</span></div>${meter(p)}${ventWorks(o) ? `<p>Enough for ${span(airLasts())} at ${gm.S.setbar.toFixed(1)} bar.</p>` : ''}
${choose('Keep for the air in your base', 'keep', airKeep(o), percents(AIRKEEP.all))}<p class="note">Pumps and other machines never take this part of its tanks: ${keptText(o)} now. The vent itself may use everything.</p>
<p class="note">It works before the oxygen generator and needs no power. When the store is empty, the generator takes over.</p>`);
}

export function gasPanel(o) {
  const [a, b] = portsOf(o), said = gm.clock - gm.sayT < 4 && gm.sayTx ? `<p class="bsay" role="status">${gm.sayTx}</p>` : '';
  windowTitle('mtitle', o.k, `${ITEMN[o.k]} #${o.id}`);
  if (isGasTank(o)) {
    const n = joinedTanks(a), own = mixRows(o.gas || {}).reduce((s, r) => s + r.amount, 0);
    setHTML($('mstat'), meter(a) + (n > 1 ? `<p>This tank: ${amountText(own, GASDEV[o.k].cap)}.</p>` : ''));
    setHTML($('minv'), `<div class="cap"><span>Gas in this tank</span></div>${contents(o.gas || {})}`);
  } else if (isSplitter(o)) splitPanel(o); else if (isVent(o)) ventPanel(o); else {
    const on = !!o.on, mix = turnMix(o), note = mixNote(o, mix), side = (p, n) => `<div class="cap"><span>${n}</span></div>${meter(p)}${gasNet(p).cap ? `<p class="note">${mixText(gasMix(gasNet(p)))}</p>` : ''}`;
    shown = { id: o.id, ok: mix?.ok || new Map() };
    setHTML($('mstat'), `<p>${isValve(o) ? on ? 'Open: both sides are one network' : 'Closed: the two sides are apart' : pumpState(o) + (pumpWorks(o) ? `, ${GAS.kw} kW${slow()}` : '')}</p><button class="go gasgo" data-x="gasFlip" aria-pressed="${on}">${isValve(o) ? on ? 'Close the valve' : 'Open the valve' : on ? 'Switch the pump off' : 'Switch the pump on'}</button>${note ? `<p class="gasnote">${note}</p>` : ''}`);
    setHTML($('minv'), `<div class="gassides"><div>${side(a, isPump(o) ? 'Inlet' : 'Left side')}</div><div>${side(b, isPump(o) ? 'Outlet' : 'Right side')}</div></div>`);
  }
  setHTML($('mout'), `<div class="cap"><span>Gas pipes</span></div>${portRows(o)}${said}`);
}

// Switches a valve, pump or electrolyser. ok: what its window warned for. From its menu there is none, so one that would mix gases opens its window first.
// With a warning that is out of date it stays as it is, and the window shows the new one
export function flipGas(o, ok) {
  if (!canFlip(o)) return;
  const mix = o.on || isSplitter(o) ? null : turnMix(o);
  if (!agreed(ok, mix)) { if (ok) say(`This now mixes ${mix.text}. Press again to agree`); else { gm.xmId = o.id; panel(null); panel('machine'); } return; }
  setGas(o, !o.on); sfx('switch'); save(); hud();
}
// a choice in the window of an electrolyser or a vent. Only what the window offers is taken
function setChoice(o, k, t) {
  const v = k === 'mode' ? t : +t, all = isVent(o) ? { keep: AIRKEEP.all } : isSplitter(o) ? { keep: KEEPS, fill: FILLS, let: [0, 1], mode: Object.keys(MODES) } : {};
  if (!all[k]?.includes(v)) return;
  if (k === 'let' && !v) delete o.let; else o[k] = v;
  sfx('switch'); save(); hud();
}
export function gasCmd(v) {
  const [a, p, ...rest] = v.split(':');
  if (!['gasFlip', 'gasAdd', 'gasCut', 'gasSet', 'gasWater'].includes(a)) return false;
  const o = currentGas();
  if (!o || !isOn('machine')) return true;
  if (a === 'gasFlip') { flipGas(o, shown?.id === o.id ? shown.ok : new Map()); return true; }
  if (a === 'gasSet') { setChoice(o, p, rest[0]); return true; }
  if (a === 'gasWater') { if (!isSplitter(o)) return true; if (!(gm.S.bag.pipe > 0)) { say('No water pipe in your backpack'); return true; } panel(null); gm.wire = { a: 'g' + o.id, pipe: 1 }; sfx('tap'); hud(); return true; }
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
  if (isSplitter(o)) {
    const s = supplyOf('g' + o.id);
    return [[['Status', splitState(o)], ['When it runs', MODES[modeOf(o)].toLowerCase()], ['Uses', kwOf(o) + ' kW'], ['Hydrogen', side(a)], ['Oxygen', side(b)], ['Water', s.length ? waterText(s) : 'No tank']], splitPart(o), '#9df08a'];
  }
  if (isVent(o)) return [[['Status', ventState(o)], ['In store', side(a)], ventWorks(o) && ['Lasts', span(airLasts())], ['Kept for air', airKeep(o) + '%'], ['Uses', 'No power']], gasFill(a), barColor(0)];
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
  } else if (isSplitter(o)) {
    // powered: there is power and it is switched on. A ghost shows it at rest
    paintGas(R, 'electrolyser', { x, y: y - 3, w, h: h + 3 }, { powered: !o.id || !!o.on && !gm.lampsOff && gm.pace > 0,
      running: !!o.id && splitWorks(o), blocked: o.id ? splitBlocked(o) : '', phase: gm.clock });
  } else if (isVent(o)) {
    // blocked: there is no pure oxygen on its pipe. At rest it has some, but the pressure is high enough. A ghost shows it at rest
    paintGas(R, 'vent', { x, y: y - 5, w, h: h + 5 }, { running: !!o.id && portFlow(portId(o, 'in')) < 0, blocked: o.id && ventBlocked(o) ? 'O' : '', phase: gm.clock });
  }
  for (const p of dev.ports) paintPort([x + p.x, y + p.y], R);
}
export function drawGasPipes(R) {
  for (const l of gm.S.gasPipes) {
    const [p, q] = l.map(portSpot);
    if (!p || !q || Math.max(p.x, q.x) < gm.camX - 4 || Math.min(p.x, q.x) > gm.camX + gm.VW + 4 || Math.max(p.y, q.y) < gm.camY - 4 || Math.min(p.y, q.y) > gm.camY + gm.VH + 4) continue;
    // gas runs towards the inlet of a working pump or vent, and away from the outlet of a pump or electrolyser
    const i = [p, q].findIndex((e, j) => isPump(e.o) ? pumpWorks(e.o) : portFlow(l[j])), own = l[i], into = own?.endsWith(':in');
    paintGasPipe([p.x, p.y], [q.x, q.y], R, { loose: isLoose(l), flow: !own ? 0 : (own === l[1]) === into ? 1 : -1, color: own && (portOf(own).gives ? gasInfo(portOf(own).gives) : mixRows(gasMix(gasNet(portId([p, q][i].o, 'in'))))[0])?.c, clock: gm.clock });
  }
}
// every port as a dot while a gas pipe is in hand: white is where it starts, grey is joined to that already, red is too far
export function drawPorts(R) { const a = gm.wire.a; for (const o of gasDevs()) for (const p of portsOf(o)) paintPort(portAt(p), R, p === a ? '#fff' : a && sameNet(a, p) ? '#8993aa' : a && pipeLen(a, p) > CABLE ? '#ff7468' : '#9df08a'); }
