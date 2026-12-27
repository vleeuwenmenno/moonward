// js/picker-art.js - Little Moon Farm: how the Automatic picker looks. Everything here is only for the eye; the rules are in picker.js.
// TEMPORARY: the machine still borrows the picture of the compost bin, and so does its icon (picker in SPR, data.js). Its own artwork replaces the insides of these functions.
import { paintCompost } from './farm-art.js';
import { puff } from './sim.js';

// o: the ground of the machine, 16 by 16, also a ghost. R: render.R. The rest is what pickerState() gives, plus the clock in seconds.
// active: it is picking now. blocked: ripe plants wait, but there is no room. blackout: the base has no power. progress: 0 to 1 of this harvest, it stands still while blocked or without power
export function paintPicker(o, R, { active = false, blocked = false, blackout = false, progress = 0, clock = 0 } = {}) {
  paintCompost(o, R, { active, blackout, clock });
  if (blackout) return;
  if (active) R(o.x + 3, o.y + 15, Math.max(1, Math.round(10 * progress)), 1, '#ffe08a');
  else if (blocked) R(o.x + 3, o.y + 15, 10, 1, '#ff7468');
}
export const PICK_REACH = '#c9f29b'; // the colour of the reach while it is placed or moved: reachPreview() in render.js
// a harvest that has just gone from place q ({ r, p, t }) into picker o: n of crop k. Not called while the player is away
export function pickFx(o, q, k, n) {
  puff(q.r.x + q.r.w / 2, q.r.y + 3, '#86cf62', 4 * n, -18);
}
