// js/units.js - Little Moon Farm: power, energy and gas flow in words. Every number a player reads with a unit of those comes from here, so the same amount looks the same everywhere.
// Power goes in as kW and energy as kWh, which is what the game counts in. The unit follows the size: 50 W, 1.5 kW, 850 Wh, 60 kWh.
// No imports: data.js uses this while it loads. tests/units.mjs refuses a unit that is written by hand in any other file.
export const UNIT = { power: 'kW', energy: 'kWh' }; // for texts that explain the unit itself

// Stored power in kWh: below slow all machines run slower, and they leave the last keep for air and the airlock. That is what two rooms need from there to sunrise. See paceFor() in sim.js
export const RESERVE = { keep: 6, slow: 9 };
// The furnace in the shelter. t: seconds for an item at the starter speed, first: how many items it makes that fast at most, most: how many pieces of ore it holds, always.
// podQuick() in data.js says whether the starter speed is on. It is here because the missions in guide.js need it before data.js is ready
export const PODFURN = { t: 4, first: 300, most: 8 };

const TINY = 1e-6;
// digits: decimals above the smallest unit. Rounding can carry over: 999.6 W is 1 kW
const trim = (v, digits) => v < 100 - .5 / 10 ** digits ? +v.toFixed(digits) : Math.round(v);
function scale(v, unit, digits) {
  const small = Math.abs(v) * 1000, sign = v < 0 ? '−' : '';
  if (!(small > TINY)) return '0 ' + unit; // also what is not a number
  if (small < 1 - TINY) return `${sign}<1 ${unit}`;
  if (Math.round(small) < 1000) return `${sign}${Math.round(small)} ${unit}`;
  const k = trim(small / 1000, digits);
  return k < 1000 ? `${sign}${k} k${unit}` : `${sign}${trim(small / 1e6, Math.max(digits, 2))} M${unit}`;
}
export const powerText = (kw, digits = 1) => scale(kw, 'W', digits);
export const energyText = (kwh, digits = 1) => scale(kwh, 'Wh', digits);
// what comes in minus what goes out, always with its sign
export const balanceText = kw => { const t = powerText(kw); return t.startsWith('0 ') || kw < 0 ? t : '+' + t; };
// what is in a battery and how much fits. Rounded down, so it never says more than there is
export const chargeOf = e => e >= 1 ? Math.floor(e + TINY) : Math.floor(e * 1000 + TINY) / 1000;
export const storedText = (e, cap) => e >= 1 - TINY || !(e * 1000 >= 1) ? `${Math.floor(Math.max(0, e) + TINY)}/${energyText(cap)}` : `${energyText(chargeOf(e))}/${energyText(cap)}`;
// The part of the power that a battery keeps while it charges. Here because texts need it while data.js loads; keptIn() in data.js uses it
export const BATKEEP = .95, KEPT = Math.round(BATKEEP * 100) + '%', KEEPTEXT = KEPT + ' of what goes in';
// a gas flow in units a second. A slow one is told by the hour. One second of play is a minute on the Moon, see time.js
export function gasText(rate) {
  const a = Math.abs(rate), one = (n, per) => `${n} unit${n === 1 ? '' : 's'}/${per}`;
  if (!(a * 60 > TINY)) return one(0, 'h');
  if (a >= .9995) return one(trim(a, 1), 'min');
  return a * 60 < .1 - TINY ? '<0.1 units/h' : one(trim(a * 60, 1), 'h');
}
