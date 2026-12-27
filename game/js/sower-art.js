// Seeds travel from the chute to the planting spot during live play.
import { gm } from './state.js';
import { atRest, plantAtRest } from './plots.js';
export { paintSower } from './farm-automation-art.js';

export function sowFx(o, q, k, n) {
  const bed = plantAtRest(q), sower = atRest('g' + o.id, o);
  const x = sower.x + 8, y = sower.y + 9;
  for (let i = 0; i < 3 * n && gm.parts.length < 250; i++) {
    const l = .35 + i * .05;
    // Compensate for particle gravity as in the picker's harvest trail.
    gm.parts.push({ x, y, l, vx: (bed.x + bed.w / 2 - x) / l,
      vy: (bed.y + bed.h / 2 - y) / l - 8.5 * l, c: i % 2 ? '#a8f0d4' : '#ffe08a' });
  }
}
