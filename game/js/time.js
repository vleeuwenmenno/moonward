// js/time.js - Moonward: the clock on the Moon. How long a day lasts, what time it is, and every length of time in words.
// The clock runs 60 times as fast as yours: one second of play is one minute on the Moon, one minute of play is one hour. That is also why 1 kW for an hour is 1 kWh here.
// Only the words change with it. In the code everything stays in seconds of play: machines, crops, walking, S.t. So a time goes in here in seconds of play.
// Every time a player reads comes from here. tests/clock.mjs refuses a time that is written by hand in any other file.
// No imports: data.js uses this while it loads.

// CYCLE is the one number to change for longer or shorter days, in seconds of play. Everything else follows from it: the light, the panels, the night lights, the sky, the music, the forecast, the texts and the tests. Farms that are already there move along, see newDays() in save.js.
export const CYCLE = 1440, DAY = CYCLE / 2, DUSK = CYCLE / 18; // half of it is day; the light needs DUSK to come up or go down
const HOUR = 60;

// 48 s is 48 min, 80 is 1 h 20 min, 1600 is 1 day 2 h. Two units at most
export function timeText(s) {
  if (!(s > 0)) return '0 min';
  if (s < HOUR - .05) return `${+s.toFixed(s < 10 ? 2 : 1)} min`;
  const two = (a, b, u, v) => b ? `${a} ${u} ${b} ${v}` : `${a} ${u}`, m = Math.round(s);
  if (m < CYCLE) return two(Math.floor(m / HOUR), m % HOUR, 'h', 'min');
  const h = Math.round(s / HOUR), all = CYCLE / HOUR, d = Math.floor(h / all);
  return two(d, +(h % all).toFixed(1), d === 1 ? 'day' : 'days', 'h');
}
// a time that runs down while you watch, in hours and minutes: 1:20
export const countText = s => { const m = Math.max(0, Math.ceil(s)); return `${Math.floor(m / HOUR)}:${String(m % HOUR).padStart(2, '0')}`; };
// for the few places where the player's own time counts: how fast to react, and how long the game was closed
export const playText = s => s < 120 ? `${s} seconds of play` : `${+(s / 3600).toFixed(1)} hours of real time`;

// how often something happens: how many in a second of play, and how many in a minute of play
export const perMin = (n, what = '') => `${n}${what && ' ' + what} a minute`, perHour = (n, what = '') => `${n}${what && ' ' + what} an hour`;
export const dayText = `${CYCLE / HOUR} hours`; // how long a whole day is

// The sun comes up a quarter of the way through the day and goes down at three quarters: 06:00 and 18:00 in a day of 24 hours. t is S.t, which starts at a sunrise.
const sinceMidnight = t => ((t + CYCLE / 4) % CYCLE + CYCLE) % CYCLE;
export const clockText = t => { const m = Math.floor(sinceMidnight(t)); return `${String(Math.floor(m / HOUR)).padStart(2, '0')}:${String(m % HOUR).padStart(2, '0')}`; };
// a new day starts at midnight
export const dayOf = t => 1 + Math.floor((t + CYCLE / 4) / CYCLE);
