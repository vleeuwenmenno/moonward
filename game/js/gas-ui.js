// js/gas-ui.js - Little Moon Farm: the window, the menu rows and the drawing of gas tanks, valves, pumps, filters, mixers, electrolysers, fuel cells and oxygen vents, and the fuel of a gas furnace
import { gm } from './state.js';
import { $, mini, setHTML } from './core.js';
import { ITEMN, ic, powerCap } from './data.js';
import { bothRow, gasSigns, makeRow, makeSign, portSign, powerRow, useSign } from './flows.js';
import { meters } from './meter.js';
import { RESERVE, energyText } from './units.js';
import { sfx } from './audio.js';
import { CABLE } from './world.js';
import { save } from './save.js';
import { bagFits, give, hud, isOn, panel, say, windowTitle } from './ui.js';
import { paintGas, paintGasPipe, paintPort } from './gas-art.js';
import { capIn, supplyOf, waterIn, waterText } from './water.js';
import { FILLS, KEEPS, MODES, SPLIT, airLasts, fillOf, keepOf, keptText, modeOf, splitBlocked, splitPart, splitState, splitWorks, ventBlocked, ventState, ventWorks, waterKept } from './electro.js';
import { MIXER, TARGET, blendOf, dialOf, inRange, mixBlocked, mixState, mixWorks } from './gas-mix.js';
import { CELL, CELLMODES, LEVELS, cellBlocked, cellHolds, cellMode, cellState, cellWorks, goalOf, levelOf } from './fuel-cell.js';
import { LINED, busyX, fuelOf, mixOf, secsOf } from './machines.js';
import { burnFull, burnState, burnWorks, fuelIn, fuelWhy, isBurner } from './gas-furnace.js';
import { AIRKEEP, FILTER, GAS, GASDEV, GASES, agreed, emptyGas, emptying, gasLetter, gasWord, isCell, isFilter, isMixer, isMover, isShut, reserve, setMix, shutBy, takeOf, tankFill, airKeep, canFlip, currentGas, cutPipes, fillText, gasDevs, gasFill, gasIn, gasInfo, gasMix, gasNet, isGasTank, isLoose, isPump, isSplitter, isValve, isVent, keptGas, mixRows, mixText, otherPort, pctText, pipeLen, portAt, portFlow, portId, portName, portObj, portOf, portSpot, portsOf, pumpState, pumpWorks, reserveWhy, sameNet, setGas, turnMix, unitText } from './gas.js';
import { timeText } from './time.js';

// the parts of the window of a gas furnace that are about its fuel. The rest is the window of every loose machine, see xMachPanel in ui.js
const itemsLeft = o => Math.floor(fuelIn(o) / fuelOf(o) + 1e-6);
export const fuelStatus = o => `<p role="status">${burnState(o)}${burnWorks(o) ? `, ${timeText(secsOf(o))} each` : ''}</p>`;
export const fuelLevel = o => { const p = portId(o, 'fuel'), n = itemsLeft(o); return `<div class="cap"><span>Fuel</span></div>${meters(...gasSigns('g' + o.id))}${meter(p)}${fuelWhy(o) ? gasNet(p).cap ? `<p class="note">In the pipe: ${mixText(gasMix(gasNet(p))).toLowerCase()}.</p>` : '' : `<p class="note">Enough for ${n} item${n === 1 ? '' : 's'}. It burns ${+fuelOf(o).toFixed(3)} units for each and uses no electricity.</p>`}`; };
// a lining goes in and out like a data link, see link-ui.js
export const liningRow = o => !isBurner(o) || !o.lined && !(gm.S.bag.lining > 0) ? '' : `<div class="item mlink">${ic('lining')}<div>Furnace lining<small>Uses ${Math.round((1 - LINED) * 100)}% less fuel</small></div><button data-x="gasLine:${o.lined ? 'out' : 'in'}">${o.lined ? 'Remove' : 'Install'}</button></div>`;
function setLining(o, on) {
  if (!isBurner(o) || !!o.lined === on || on && !(gm.S.bag.lining > 0)) return;
  if (on) { if (!--gm.S.bag.lining) delete gm.S.bag.lining; if (gm.hand?.k === 'lining') gm.hand = null; o.lined = 1; sfx('buy'); }
  else { if (!bagFits({ lining: 1 })) { say('No room in your backpack for the lining'); hud(); return; } delete o.lined; give('lining', 1); sfx('drop'); }
  save(); hud();
}
export const fuelPipes = o => `<div class="cap"><span>Gas pipes</span></div>${portRows(o)}${gm.clock - gm.sayT < 4 && gm.sayTx ? `<p class="bsay" role="status">${gm.sayTx}</p>` : ''}`;
const upper = t => t[0].toUpperCase() + t.slice(1), slow = () => gm.pace < .995 && !gm.lampsOff ? ', slower on low power' : '';
const joinedTanks = port => gasNet(port).tanks.length;
const barColor = p => p > .95 ? '#ff9a90' : '#9df08a';
const amountText = (n, cap) => `${unitText(n).replace(/ units?$/, '')} of ${cap} units`;
// how full the tanks behind a port are, how much that is and whether gas comes or goes. A side without a tank has nothing to measure
const meter = port => { const n = gasNet(port), p = gasFill(port); return n.cap ? `<div class="gasbar"><b>${fillText(p)}</b>${mini(p, barColor(p))}</div><p>${amountText(gasIn(port), n.cap)}${n.tanks.length > 1 ? ` in ${n.tanks.length} joined tanks` : ''}.</p>` : '<p class="note">No gas tank on this side yet.</p>'; };
const contents = m => { const l = mixRows(m); return l.length ? l.map(r => `<div class="item gasrow"><i style="background:${r.c}"></i><div>${r.n}<small>${r.f}</small></div><span>${unitText(r.amount)} · ${pctText(r.part)}</span></div>`).join('') : '<p class="note">Empty.</p>'; };
// a port with everything it is connected to
function portRows(o) {
  return GASDEV[o.k].ports.map(p => {
    const id = portId(o, p.id), l = gm.S.gasPipes.filter(w => w.includes(id));
    return `<div class="item gasport"><div>${p.n}<small>${l.length ? `${l.length} pipe${l.length === 1 ? '' : 's'}` : 'No pipe'}</small></div><button data-x="gasAdd:${p.id}" aria-label="Connect a gas pipe to: ${p.n.toLowerCase()}" ${gm.S.bag.gpipe > 0 ? '' : 'disabled'}>Connect</button></div>`
      + l.map(w => { const q = otherPort(w, id); return `<div class="item gaslink"><div>${upper(portName(q))}</div><button data-x="gasCut:${p.id}:${q}" aria-label="Remove the pipe to ${portName(q)}">Remove</button></div>`; }).join('');
  }).join('') + (gm.S.bag.gpipe > 0 ? '' : '<p class="note">Bring gas pipes to connect it.</p>');
}
const mixNote = (o, mix) => !mix || isValve(o) && o.on ? '' : `${isValve(o) ? 'Opening it mixes' : 'It adds to what is there: this mixes'} ${mix.text}. A gas filter can take them apart again.`;
let shown = null; // { id, ok }: the machine in the window and the mixture its note warns for. Pressing its button agrees to that and no more

// one of a few choices. set: the setting of gasSet, now: the choice of this moment
const choose = (title, set, now, all, more = '') => `<div class="cap"><span>${title}</span></div><div class="seg gasseg ${more}" role="group" aria-label="${title}">${all.map(([v, t]) => `<button class="${v === now ? 'on' : ''}" data-x="gasSet:${set}:${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;
const percents = l => l.map(v => [v, v + '%']);
const MODETEXT = { surplus: 'It only uses power that comes in and nothing else needs, once the batteries are full enough.', day: 'It runs by daylight, also from the batteries.', always: 'It runs day and night, also from the batteries.' };
function splitPanel(o) {
  const s = supplyOf('g' + o.id), h2 = portId(o, 'h2'), o2 = portId(o, 'o2'), mode = modeOf(o), n = gm.S.pipes.filter(p => p.includes('g' + o.id)).length;
  const side = (p, t) => `<div><div class="cap"><span>${t}</span></div>${meters(portSign('g' + o.id, p))}${meter(p)}</div>`;
  setHTML($('mstat'), `<p role="status">${splitState(o)}${splitWorks(o) ? slow() : ''}</p>${powerRow('g' + o.id)}<button class="go gasgo" data-x="gasFlip" aria-pressed="${!!o.on}">${o.on ? 'Switch it off' : 'Switch it on'}</button>`);
  setHTML($('minv'), `<div class="gassides">${side(h2, 'Hydrogen')}${side(o2, 'Oxygen')}</div>
<div class="cap"><span>Water</span></div><div class="gaswater"><p>${s.length ? `${waterText(s)}, and it leaves ${Math.round(waterKept(o, s))}` : 'No water tank yet'}</p><button data-x="gasWater" aria-label="Connect a water pipe" ${gm.S.bag.pipe > 0 ? '' : 'disabled'}>Connect</button></div>${s.length ? `<div class="wide">${mini(waterIn(s) / capIn(s), '#8fdcf2')}</div>` : ''}${!n && !(gm.S.bag.pipe > 0) ? '<p class="note">Bring a water pipe to connect it.</p>' : ''}
${choose('Leave for plants and air', 'keep', keepOf(o), percents(KEEPS))}
${choose('When it runs', 'mode', mode, Object.entries(MODES))}<p class="note">${MODETEXT[mode]}${mode === 'surplus' ? '' : ` It stops below ${energyText(SPLIT.low)}.`}</p>
${mode === 'surplus' ? choose('Fill the batteries first to', 'fill', fillOf(o), percents(FILLS)) : ''}
${choose('When the hydrogen tank is full', 'let', o.let ? 1 : 0, [[0, 'Stop'], [1, 'Let it out']])}<p class="note">${o.let ? `Hydrogen that does not fit is lost, so oxygen goes on.${o.gone > 0 ? ` Let out so far: ${unitText(o.gone)}.` : ''}` : 'Nothing is lost. Oxygen stops too.'}</p>`);
}
const CELLTEXT = {
  always: () => 'It makes what your panels and RTGs do not, day and night. The batteries stay as full as they are.', night: () => 'The same as Always, but only while it is dark.',
  emergency: () => `The batteries go first. Below ${energyText(CELL.low)}, just before machines slow down, it takes over.`, keep: o => `It fills the batteries to ${energyText(goalOf(o, powerCap()))} and keeps them there. The other choices never fill more than the last ${energyText(RESERVE.keep)}, for the air.`,
};
function cellPanel(o) {
  const s = supplyOf('g' + o.id), mode = cellMode(o), n = gm.S.pipes.filter(p => p.includes('g' + o.id)).length, left = cellHolds(o);
  const side = (p, t) => { const q = portId(o, p); return `<div><div class="cap"><span>${t}</span></div>${meters(portSign('g' + o.id, q))}${meter(q)}</div>`; };
  setHTML($('mstat'), `<p role="status">${cellState(o)}</p>${makeRow('g' + o.id)}<button class="go gasgo" data-x="gasFlip" aria-pressed="${!!o.on}">${o.on ? 'Switch it off' : 'Switch it on'}</button>`);
  setHTML($('minv'), `${choose('When it runs', 'mode', mode, Object.entries(CELLMODES), 'gaspick')}<p class="note">${CELLTEXT[mode](o)}</p>
${mode === 'keep' ? choose('Keep the batteries at', 'level', levelOf(o), percents(LEVELS)) : ''}
<div class="gassides">${side('h2', 'Hydrogen')}${side('o2', 'Oxygen')}</div>${left > 0 ? `<p>Its gas is good for ${energyText(left)}, ${timeText(Math.round(left / CELL.kw * 60))} at full speed.</p>` : ''}
<div class="cap"><span>Water it makes</span></div><div class="gaswater"><p>${s.length ? `${waterText(s)} in the tank` : 'No water tank yet'}</p><button data-x="gasWater" aria-label="Connect a water pipe" ${gm.S.bag.pipe > 0 ? '' : 'disabled'}>Connect</button></div>${s.length ? `<div class="wide">${mini(waterIn(s) / capIn(s), '#8fdcf2')}</div>` : ''}${!n && !(gm.S.bag.pipe > 0) ? '<p class="note">Bring a water pipe to connect it.</p>' : ''}<p class="note">It stops when there is no room for its water.</p>`);
}
function ventPanel(o) {
  const p = portId(o, 'in');
  setHTML($('mstat'), `<p role="status">${ventState(o)}</p>${meters(...gasSigns('g' + o.id))}`);
  setHTML($('minv'), `<div class="cap"><span>Oxygen in store</span></div>${meter(p)}${ventWorks(o) ? `<p>Enough for ${timeText(Math.round(airLasts()))} at ${gm.S.setbar.toFixed(1)} bar.</p>` : ''}
${choose('Keep for the air in your base', 'keep', airKeep(o), percents(AIRKEEP.all))}<p class="note">Pumps and other machines never take this part of its tanks: ${keptText(o)} now. The vent itself may use everything.</p>
<p class="note">It works before the oxygen generator and needs no power. When the store is empty, the generator takes over.</p>`);
}

// the gases there are to choose from: those the farm can make, and what is there already
const pickGas = (more = []) => [...new Set(['h2', 'o2', 'fuel', ...more])].map(k => [k, gasInfo(k).n]);
// Emptying takes two presses. The second one counts for what the first one showed: { id, t, key }
let ask = null;
const letKey = l => l.map(q => q.id + ':' + Object.keys(q.gas || {}).sort().join('+')).join();
const asking = o => ask?.id === o.id && gm.clock - ask.t < 8 && ask.key === letKey(emptying(o));
function tankPanel(o) {
  const a = portId(o, 'io'), shut = isShut(o), own = mixRows(o.gas || {}).reduce((s, r) => s + r.amount, 0), n = joinedTanks(a), cap = GASDEV[o.k].cap, l = emptying(o), all = l.reduce((s, q) => s + mixRows(q.gas || {}).reduce((a, r) => a + r.amount, 0), 0);
  const kinds = [...new Set(l.flatMap(q => Object.keys(q.gas || {})))].map(gasWord).join(' and '), air = !shut && gasNet(a).vents.length;
  setHTML($('mstat'), shut ? `<p role="status" class="gasnote">Reserved for ${gasWord(o.only)}: its port is closed, because there is ${shutBy(o)} in the pipe. It opens by itself once that is gone.</p><div class="gasbar"><b>${fillText(tankFill(o))}</b>${mini(tankFill(o), barColor(tankFill(o)))}</div><p>${amountText(own, cap)}.</p>` : meters(...gasSigns('g' + o.id)) + meter(a) + (n > 1 ? `<p>This tank: ${amountText(own, cap)}.</p>` : ''));
  setHTML($('minv'), `<div class="cap"><span>Gas in this tank</span></div>${contents(o.gas || {})}
${choose('Reserved for', 'only', o.only || 'any', [['any', 'Any gas'], ...pickGas([...Object.keys(o.gas || {}), ...(o.only ? [o.only] : [])])], 'gaspick')}<p class="note">${o.only ? 'It refuses everything else.' : 'A reserved tank refuses every other gas.'}</p>
${all > 0 ? asking(o) ? `<p class="gasnote">Let out ${unitText(all)} of ${kinds}${l.length > 1 ? ` from ${l.length} joined tanks` : ''}? It is gone for good.${air ? ' This is also the stored oxygen for your base.' : ''}</p><div class="gaslet"><button data-x="gasEmpty:yes">Let it out</button><button data-x="gasEmpty:no">Keep it</button></div>` : `<div class="gaslet"><button data-x="gasEmpty:ask">Empty ${l.length > 1 ? `these ${l.length} tanks` : 'this tank'}…</button></div>` : ''}`);
}
const share = h => h === null ? 'none' : pctText(h);
function mixPanel(o) {
  const dial = dialOf(o), h = blendOf(o), pure = dial / MIXER.parts, at = h ?? pure, good = inRange(at), rest = MIXER.parts - dial;
  const side = (p, t) => { const q = portId(o, p); return `<div><div class="cap"><span>${t}</span></div>${meters(portSign('g' + o.id, q))}${meter(q)}${gasNet(q).cap ? `<p class="note">${mixText(gasMix(gasNet(q)))}</p>` : ''}</div>`; };
  setHTML($('mstat'), `<p role="status">${mixState(o)}${mixWorks(o) ? slow() : ''}</p>${powerRow('g' + o.id)}<button class="go gasgo" data-x="gasFlip" aria-pressed="${!!o.on}">${o.on ? 'Switch it off' : 'Switch it on'}</button>`);
  setHTML($('minv'), `<div class="cap"><span>Blend</span></div><div class="blend" role="img" aria-label="${pctText(at)} hydrogen, ${good ? 'in range' : 'out of range'}. Fuel mixture needs ${pctText(MIXER.min)} to ${pctText(MIXER.max)}"><i style="left:${MIXER.min * 100}%;width:${(MIXER.max - MIXER.min) * 100}%"></i><u style="left:${TARGET * 100}%"></u><b class="${good ? 'ok' : ''}" style="left:${at * 100}%"></b></div><div class="blendends"><span>All oxygen</span><span>Target 2 : 1</span><span>All hydrogen</span></div>
<p>${good ? 'In range' : 'Out of range'}: ${h === null ? 'pure gases would give ' : ''}${pctText(at)} hydrogen. Fuel needs ${pctText(MIXER.min)} to ${pctText(MIXER.max)}.</p>
<div class="gasdial" role="group" aria-label="Dial"><button data-x="gasSet:dial:${dial - 1}" ${dial > 0 ? '' : 'disabled'} aria-label="Less from the hydrogen inlet, more from the oxygen inlet">+ Oxygen</button><b>${dial} : ${rest}</b><button data-x="gasSet:dial:${dial + 1}" ${rest > 0 ? '' : 'disabled'} aria-label="More from the hydrogen inlet, less from the oxygen inlet">+ Hydrogen</button></div>
<p class="note">${dial} parts from the hydrogen inlet and ${rest} from the oxygen inlet. Anywhere in the green makes the same fuel, so lean to the gas you have most of.</p>${dial === MIXER.def ? '' : `<div class="gaslet"><button data-x="gasSet:dial:${MIXER.def}">Back to 2 : 1</button></div>`}
<div class="gassides">${side('h2', 'Hydrogen inlet')}${side('o2', 'Oxygen inlet')}${side('fuel', 'Fuel mixture')}</div>`);
}

export function gasPanel(o) {
  const [a, b] = portsOf(o), said = gm.clock - gm.sayT < 4 && gm.sayTx ? `<p class="bsay" role="status">${gm.sayTx}</p>` : '';
  windowTitle('mtitle', o.k, `${ITEMN[o.k]} #${o.id}`);
  if (isGasTank(o)) tankPanel(o); else if (isMixer(o)) mixPanel(o); else if (isSplitter(o)) splitPanel(o); else if (isCell(o)) cellPanel(o); else if (isVent(o)) ventPanel(o); else {
    const on = !!o.on, mix = turnMix(o), note = mixNote(o, mix), side = (p, n) => `<div class="cap"><span>${n}</span></div>${meter(p)}${gasNet(p).cap ? `<p class="note">${mixText(gasMix(gasNet(p)))}</p>` : ''}`;
    shown = { id: o.id, ok: mix?.ok || new Map() };
    setHTML($('mstat'), `<p>${isValve(o) ? on ? 'Open: both sides are one network' : 'Closed: the two sides are apart' : pumpState(o) + (pumpWorks(o) ? slow() : '')}</p>${isValve(o) ? '' : bothRow('g' + o.id)}<button class="go gasgo" data-x="gasFlip" aria-pressed="${on}">${isValve(o) ? on ? 'Close the valve' : 'Open the valve' : `Switch the ${isFilter(o) ? 'filter' : 'pump'} ${on ? 'off' : 'on'}`}</button>${note ? `<p class="gasnote">${note}</p>` : ''}`);
    setHTML($('minv'), `${isFilter(o) ? choose('Take out', 'take', takeOf(o), pickGas([...Object.keys(gasMix(gasNet(a))), takeOf(o)]), 'gaspick') + `<p class="note">It moves only the ${gasWord(takeOf(o))}. Everything else stays behind, so with a filter for each gas a mixture ends up in clean tanks.</p>` : ''}<div class="gassides"><div>${side(a, isMover(o) ? 'Inlet' : 'Left side')}</div><div>${side(b, isMover(o) ? 'Outlet' : 'Right side')}</div></div>`);
  }
  setHTML($('mout'), `<div class="cap"><span>Gas pipes</span></div>${portRows(o)}${said}`);
}

// Switches a valve or a machine. ok: what its window warned for. From its menu there is none, so one that would mix gases opens its window first.
// With a warning that is out of date it stays as it is, and the window shows the new one
export function flipGas(o, ok) {
  if (!canFlip(o)) return;
  const no = isValve(o) && !o.on ? reserveWhy([], o) : '';
  if (no) { say(no); sfx('no'); if (!isOn('machine')) { gm.xmId = o.id; panel(null); panel('machine'); } hud(); return; }
  const mix = o.on || isSplitter(o) || isMixer(o) ? null : turnMix(o);
  if (!agreed(ok, mix)) { if (ok) say(`This now mixes ${mix.text}. Press again to agree`); else { gm.xmId = o.id; panel(null); panel('machine'); } return; }
  setGas(o, !o.on); sfx('switch'); save(); hud();
}
// a choice in the window of a machine or tank. Only what the window offers is taken
function setChoice(o, k, t) {
  if (isGasTank(o)) {
    const v = t === 'any' ? '' : t;
    if (k !== 'only' || v && !Object.hasOwn(GASES, v) && !(o.gas?.[v] > 0)) return;
    const no = reserve(o, v);
    if (no) { say(no); sfx('no'); } else { ask = null; sfx('switch'); save(); }
    hud(); return;
  }
  if (isFilter(o)) {
    if (k !== 'take' || t === takeOf(o) || !Object.hasOwn(GASES, t) && !(gasMix(gasNet(portId(o, 'in')))[t] > 0)) return;
    // another gas could end up in the tank for the last one: then it stops, and switching it on asks as always
    const mix = setMix(() => { o.take = t; });
    if (mix && o.on) say(`Switched off: this would mix ${mix.text}`);
    setGas(o, o.on && !mix); // the networks remember which gas it takes, so also when it stays on
    sfx('switch'); save(); hud(); return;
  }
  if (isMixer(o)) { const v = +t; if (k !== 'dial' || !Number.isInteger(v) || v < 0 || v > MIXER.parts) return; if (v === MIXER.def) delete o.dial; else o.dial = v; sfx('switch'); save(); hud(); return; }
  const v = k === 'mode' ? t : +t, all = isVent(o) ? { keep: AIRKEEP.all } : isSplitter(o) ? { keep: KEEPS, fill: FILLS, let: [0, 1], mode: Object.keys(MODES) } : isCell(o) ? { mode: Object.keys(CELLMODES), level: LEVELS } : {};
  if (!all[k]?.includes(v)) return;
  if (k === 'let' && !v) delete o.let; else o[k] = v;
  sfx('switch'); save(); hud();
}
export function gasCmd(v) {
  const [a, p, ...rest] = v.split(':');
  if (!['gasFlip', 'gasAdd', 'gasCut', 'gasSet', 'gasWater', 'gasEmpty', 'gasLine'].includes(a)) return false;
  const o = currentGas();
  if (!o || !isOn('machine')) return true;
  if (a === 'gasFlip') { flipGas(o, shown?.id === o.id ? shown.ok : new Map()); return true; }
  if (a === 'gasLine') { setLining(o, p === 'in'); return true; }
  if (a === 'gasEmpty') {
    if (!isGasTank(o)) return true;
    if (p === 'yes' && asking(o)) { const n = mixRows(emptyGas(o)).reduce((s, r) => s + r.amount, 0); ask = null; say(`${unitText(n)} let out`); sfx('air'); save(); }
    else { ask = p === 'no' ? null : { id: o.id, t: gm.clock, key: letKey(emptying(o)) }; sfx('tap'); }
    hud(); return true;
  }
  if (a === 'gasSet') { setChoice(o, p, rest[0]); return true; }
  if (a === 'gasWater') { if (!isSplitter(o) && !isCell(o)) return true; if (!(gm.S.bag.pipe > 0)) { say('No water pipe in your backpack'); return true; } panel(null); gm.wire = { a: 'g' + o.id, pipe: 1 }; sfx('tap'); hud(); return true; }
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
  if (isBurner(o)) {
    const sum = l => Object.values(l || {}).reduce((s, v) => s + v, 0), n = itemsLeft(o), k = busyX(o);
    return [[['Status', burnState(o)], mixOf(o) && ['Set to', ITEMN[o.pick]], ['Fuel', side(a)], !fuelWhy(o) && ['Enough for', `${n} item${n === 1 ? '' : 's'}`], ['Uses', gasSigns('g' + o.id).join('')], o.lined && ['Lining', `${Math.round((1 - LINED) * 100)}% less fuel`], ['Input', sum(o.inv)], ['Output', sum(o.out)]], k ? o.prog || 0 : 0, burnWorks(o) ? '#ffb347' : '#6d6886'];
  }
  if (isGasTank(o)) {
    const n = joinedTanks(a), l = mixRows(o.gas || {});
    return [[['Level', fillText(tankFill(o))], o.only && ['Reserved', `${gasInfo(o.only).n}${isShut(o) ? ', port closed' : ''}`], ['Flow', gasSigns('g' + o.id).join('')], ...(l.length ? l.map(r => [r.n, `${unitText(r.amount)}, ${pctText(r.part)}`]) : [['Gas', 'Empty']]), ['Joined to', n > 1 ? `${n - 1} other tank${n > 2 ? 's' : ''}` : 'No other tank'], keptGas(o.k) && ['Kept for next', keptGas(o.k)]], tankFill(o), barColor(tankFill(o))];
  }
  if (isMixer(o)) return [[['Status', mixState(o)], ['Blend', `${share(blendOf(o))} hydrogen, dial ${dialOf(o)} : ${MIXER.parts - dialOf(o)}`], ['Hydrogen', side(a)], ['Oxygen', side(b)], ['Fuel', side(portId(o, 'fuel'))], ['Uses', useSign('g' + o.id)], ['Takes in', gasSigns('g' + o.id).slice(0, -1).join('')], ['Makes', gasSigns('g' + o.id).at(-1)]]];
  if (isSplitter(o)) {
    const s = supplyOf('g' + o.id);
    return [[['Status', splitState(o)], ['When it runs', MODES[modeOf(o)].toLowerCase()], ['Uses', useSign('g' + o.id)], ['Makes', gasSigns('g' + o.id).join('')], ['Hydrogen', side(a)], ['Oxygen', side(b)], ['Water', s.length ? waterText(s) : 'No tank']], splitPart(o), '#9df08a'];
  }
  if (isCell(o)) {
    const s = supplyOf('g' + o.id), mode = cellMode(o);
    return [[['Status', cellState(o)], ['When it runs', mode === 'keep' ? `keeps ${levelOf(o)}%` : CELLMODES[mode].toLowerCase()], ['Makes', makeSign('g' + o.id)], ['Uses', gasSigns('g' + o.id).join('')], ['Hydrogen', side(a)], ['Oxygen', side(b)], ['Gas for', energyText(cellHolds(o))], ['Water', s.length ? waterText(s) : 'No tank']]];
  }
  if (isVent(o)) return [[['Status', ventState(o)], ['In store', side(a)], ventWorks(o) && ['Lasts', timeText(Math.round(airLasts()))], ['Kept for air', airKeep(o) + '%'], ['Uses', gasSigns('g' + o.id).join('')]], gasFill(a), barColor(0)];
  if (isValve(o)) return [[['Valve', o.on ? 'Open' : 'Closed'], ['Left side', side(a)], ['Right side', side(b)]]];
  return [[['Status', pumpState(o)], isFilter(o) && ['Takes out', gasInfo(takeOf(o)).n], ['Inlet', side(a)], ['Outlet', side(b)], ['Uses', useSign('g' + o.id)], ['Moves', gasSigns('g' + o.id).join('')]]];
}
export const flipLabel = o => isValve(o) ? o.on ? 'Close' : 'Open' : o.on ? 'Switch off' : 'Switch on';

// Use the same art for a placement ghost, without taking gas from storage or querying a missing network.
export function drawGas(o, R) {
  const { x, y, w, h } = o, dev = GASDEV[o.k];
  if (isGasTank(o)) {
    const kept = o.id ? o : gm.S.gasKept?.find(q => q.k === o.k), contents = kept?.gas, only = kept?.only;
    const rows = mixRows(contents || {}), fill = rows.reduce((a, r) => a + r.amount, 0) / dev.cap;
    const gas = rows.length > 1 ? 'M' : rows[0] ? gasLetter(rows[0].k) : '-';
    const up = o.k === 'gtanks' ? 10 : 8;
    paintGas(R, { gtankl: 'largeTank', gtanks: 'steelTank' }[o.k] || 'tank', { x, y: y - up, w, h: h + up },
      { gas, fill, color: rows.length === 1 ? rows[0].c : undefined, reserved: only ? gasLetter(only) : '', shut: !!o.id && isShut(o) });
  } else if (isValve(o)) {
    paintGas(R, 'valve', { x, y: y - 2, w, h: h + 2 }, { closed: !o.on });
  } else if (isPump(o)) {
    paintGas(R, 'pump', o, { powered: !o.id || !gm.lampsOff && gm.pace > 0,
      off: !o.on, flow: o.id && pumpWorks(o), phase: gm.clock });
  } else if (isFilter(o)) {
    paintGas(R, 'filter', o, { powered: !o.id || !gm.lampsOff && gm.pace > 0, off: !!o.id && !o.on, gas: gasLetter(takeOf(o)), color: gasInfo(takeOf(o)).c, running: !!o.id && pumpWorks(o), phase: gm.clock });
  } else if (isMixer(o)) {
    const h = o.id ? blendOf(o) : null;
    paintGas(R, 'mixer', { x, y: y - 3, w, h: o.h + 3 }, { powered: !o.id || !gm.lampsOff && gm.pace > 0, running: !!o.id && mixWorks(o), blocked: o.id ? mixBlocked(o) : '', share: h, good: inRange(h), phase: gm.clock });
  } else if (isSplitter(o)) {
    // powered: there is power and it is switched on. A ghost shows it at rest
    paintGas(R, 'electrolyser', { x, y: y - 3, w, h: h + 3 }, { powered: !o.id || !!o.on && !gm.lampsOff && gm.pace > 0,
      running: !!o.id && splitWorks(o), blocked: o.id ? splitBlocked(o) : '', phase: gm.clock });
  } else if (isCell(o)) {
    // blocked: H or O without that gas, W without room for its water. A ghost shows it at rest
    paintGas(R, 'fuelCell', { x, y: y - 3, w, h: h + 3 }, { off: !!o.id && !o.on, running: !!o.id && cellWorks(o), blocked: o.id ? cellBlocked(o) : '', phase: gm.clock });
  } else if (isBurner(o)) {
    // blocked: F without fuel, X while its output is full. A ghost shows it at rest
    paintGas(R, 'furnace', { x, y: y - 6, w, h: h + 6 }, { lined: !!o.lined, running: !!o.id && burnWorks(o), blocked: !o.id ? '' : burnFull(o) ? 'X' : fuelWhy(o) ? 'F' : '', fill: o.id && busyX(o) ? o.prog || 0 : 0, phase: gm.clock });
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
    const i = [p, q].findIndex((e, j) => isMover(e.o) ? pumpWorks(e.o) : portFlow(l[j])), own = l[i], into = own && (isMover([p, q][i].o) ? own.endsWith(':in') : portFlow(own) < 0);
    paintGasPipe([p.x, p.y], [q.x, q.y], R, { loose: isLoose(l), flow: !own ? 0 : (own === l[1]) === into ? 1 : -1, color: own && (isFilter([p, q][i].o) ? gasInfo(takeOf([p, q][i].o)) : portOf(own).gives ? gasInfo(portOf(own).gives) : mixRows(gasMix(gasNet(isPump([p, q][i].o) ? portId([p, q][i].o, 'in') : own)))[0])?.c, clock: gm.clock });
  }
}
// every port as a dot while a gas pipe is in hand: white is where it starts, grey is joined to that already, red is too far
export function drawPorts(R) { const a = gm.wire.a; for (const o of gasDevs()) for (const p of portsOf(o)) paintPort(portAt(p), R, p === a ? '#fff' : a && sameNet(a, p) ? '#8993aa' : a && pipeLen(a, p) > CABLE ? '#ff7468' : '#9df08a'); }
