// js/flights.js - Moonward: one flight of the rocket: when it is back and with which service it flies.
// gm.S.flight = { at, for, service } while the rocket is away, and missing while it stands on the pad.
// at: the moment it is back, on the clock of the farm (gm.S.t). for: how long the whole flight takes, in seconds. service: a key of SERVICES.
// Only `at` decides when a flight is over: live, in a hidden tab, while the game is closed and after loading. gm.RK is only what you see of it, worked out from here again in every step.
// gm.S.sponsored is how many flights Earth already paid for. gm.S.ship is something else: it counts loads of lettuce.
import { gm } from './state.js';
import { clamp } from './core.js';
import { timeText } from './time.js';
import { padTank } from './world.js';
import { burnReserve, holding, reserveFull } from './pad-reserve.js';

export const UP = 4.2, AWAY = 9, LAND = 4, FLY = UP + AWAY + LAND; // going up, out of sight, coming down
export const LOAD = 1.6; // from the button until it goes up
export const SPONSORED = 3;
// times: how many times FLY a flight takes. fuel: it burns the reserve of the landing pad. share: the percentage of what the goods bring in that Earth keeps for the fuel it sells
export const SERVICES = { sponsored: { n: 'Sponsored', times: 1 }, standard: { n: 'Fuel from Earth', times: 3, share: 20 }, fuelled: { n: 'Own fuel', times: 1, fuel: 1 } };

export const sponsoredLeft = () => Math.max(0, SPONSORED - (gm.S.sponsored || 0));
// Earth pays first. After that the pad burns its reserve when it is full, unless the player saves it (gm.S.saveFuel), and otherwise Earth sells the fuel for the slow flight
export const nextService = () => sponsoredLeft() ? 'sponsored' : padTank() && reserveFull() && !gm.S.saveFuel ? 'fuelled' : 'standard';
export const timeOf = (k = nextService()) => FLY * SERVICES[k].times;
export const flightText = k => timeText(Math.round(timeOf(k)));
// the name and time of a service in a few words
export const serviceText = (k = nextService()) => `${SERVICES[k].n}, ${flightText(k)}`;
// The coins Earth keeps for the fuel out of goods worth v, rounded down. It only ever comes out of the goods, so an order alone costs nothing extra and nobody needs coins to fly
export const fuelCost = (v = gm.S.pad, k = nextService()) => Math.floor(v * (SERVICES[k].share || 0) / 100);
export const SHARE = SERVICES.standard.share + '%';
// why the next flight uses that service. This is also where the player reads that the sponsored flights end: with the second and the third
export function serviceWhy() {
  const k = nextService(), n = sponsoredLeft(), then = `After that Earth sells you the fuel for ${SHARE} of what your goods bring in, and a flight takes ${flightText('standard')}. With your own fuel it takes ${flightText('fuelled')} and costs no coins.`;
  if (k === 'sponsored') return n === 1 ? `Earth pays for this one, and it is the last. ${then}` : `Earth pays. ${n} sponsored flights left.${n < SPONSORED ? ' ' + then : ''}`;
  if (k === 'fuelled') return 'The reserve of the pad is full, so it flies on your own fuel and costs no coins.';
  const over = gm.S.flight?.service === 'sponsored' ? 'Your sponsored flights are used up. ' : '', fast = `With your own fuel it takes ${flightText('fuelled')} and costs no coins`;
  return over + `Earth sells you the fuel for ${SHARE} of what your goods bring in; an order alone costs nothing extra. ` + (!padTank() ? `${fast}: research Liquid fuel.` : gm.S.saveFuel ? `You are saving your fuel. ${fast}.` : holding() ? `Filling the reserve is off. ${fast}.` : `The fuel reserve is not full yet. ${fast}.`);
}

// starts a flight at this moment, with the service that is next
export function takeOff() {
  const service = nextService(), s = timeOf(service);
  if (service === 'sponsored') gm.S.sponsored = (gm.S.sponsored || 0) + 1;
  if (SERVICES[service].fuel) burnReserve();
  gm.S.flight = { at: gm.S.t + s, for: s, service };
}

// seconds until it is back, or null when there is no flight
export const flightLeft = () => gm.S.flight ? Math.max(0, gm.S.flight.at - gm.S.t) : null;
// what you see at this moment: the same shape as gm.RK
export function stage() {
  const f = gm.S.flight, left = flightLeft();
  if (!f) return { s: 'idle', t: 0 };
  const gone = f.for - left;
  return gone < UP ? { s: 'up', t: gone } : left > LAND ? { s: 'away', t: gone - UP } : { s: 'down', t: LAND - left };
}

// Puts the clock of the farm on another moment (dev window). A flight takes no longer or shorter because of it
export function setClock(t) { if (gm.S.flight) gm.S.flight.at += t - gm.S.t; gm.S.t = t; }

// After loading. s is the farm with its clock already right, d the save as it was: a new length of the day moves the clock (newDays in save.js), and the flight has to move along.
// A farm from before flights were saved only knows that goods or an order are in the air. That flight gets the full time of then, counted from the moment of the save
export function cleanFlight(s, d) {
  const f = s.flight, n = s.sponsored;
  delete s.flight;
  if (s.saveFuel) s.saveFuel = 1; else delete s.saveFuel;
  if (Number.isInteger(n) && n > 0) s.sponsored = Math.min(SPONSORED, n); else delete s.sponsored;
  if (!(s.flying > 0) && !(s.buy && !s.go)) return;
  const known = f && typeof f === 'object' && Number.isFinite(f.at) && f.for >= FLY && f.for <= FLY * 10;
  if (!known) { s.flight = { at: s.t + FLY, for: FLY, service: 'sponsored' }; return; }
  s.flight = { at: s.t + clamp(f.at - (Number.isFinite(d.t) ? d.t : 0), 0, f.for), for: f.for, service: Object.hasOwn(SERVICES, f.service) ? f.service : 'standard' };
}
