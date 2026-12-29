// js/time.js - Moonward: how long a day on the Moon lasts, and what time it is.
// No imports: data.js uses this while it loads.
// CYCLE is the one number to change for longer or shorter days, in seconds of play. Everything else follows from it: the light, the panels, the night lights, the sky, the music, the forecast, the texts and the tests. Farms that are already there move along, see merge() in save.js.
export const CYCLE = 1440, DAY = CYCLE / 2, DUSK = CYCLE / 18; // half of it is day; the light needs DUSK to come up or go down
