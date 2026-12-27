// A short trail from the harvested plant into the claw. Only emitted during live play.
import { gm } from './state.js';
import { atRest, plantAtRest } from './plots.js';

export function pickFx(o, q, k, n) {
  const bed = plantAtRest(q), picker = atRest('g' + o.id, o);
  const x = bed.x + bed.w / 2, y = bed.y + bed.h / 2;
  for (let i = 0; i < 3 * n && gm.parts.length < 250; i++) {
    const l = .35 + i * .05;
    // Compensate for particle gravity (17 pixels per second squared).
    gm.parts.push({ x, y, l, vx: (picker.x + 8 - x) / l,
      vy: (picker.y + 6 - y) / l - 8.5 * l, c: i % 2 ? '#ffe08a' : '#86cf62' });
  }
}
