// js/sower-art.js - Little Moon Farm: how the Automatic sower looks. Everything here is only for the eye; the rules are in sower.js.
// TEMPORARY: the machine borrows the picture of the water recycler that is not in the game yet, and so does its icon (sower in SPR, data.js). Its own artwork replaces the insides of these functions.
import { paintRecycler } from './farm-art.js';
import { puff } from './sim.js';

// o: the ground of the machine, 16 by 16, also a ghost. R: render.R. The rest is what sowerState() gives, plus the clock in seconds.
// active: it is planting now. blocked: a place is free, but there are not enough crops in it. blackout: the base has no power.
// progress: 0 to 1 of this planting, it stands still while blocked or without power. crop: the chosen crop or null. fill: 0 to 1, how full its input is
export function paintSower(o, R, { active = false, blocked = false, blackout = false, progress = 0, crop = null, fill = 0, clock = 0 } = {}) {
  paintRecycler(o, R, { active, blackout, clock });
  if (blackout) return;
  if (active) R(o.x + 3, o.y + 15, Math.max(1, Math.round(10 * progress)), 1, '#c9f29b');
  else if (blocked) R(o.x + 3, o.y + 15, 10, 1, '#ff7468');
}
export const SOW_REACH = '#ffd0a0'; // the colour of the reach while it is placed or moved: reachPreview() in render.js
// sower o has just planted n of crop k in place q ({ r, p, t }). Not called while the player is away
export function sowFx(o, q, k, n) {
  puff(q.r.x + q.r.w / 2, q.r.y + 7, '#6b4934', 4 * n);
}
