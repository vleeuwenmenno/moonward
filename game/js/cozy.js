// js/cozy.js - Moonward: the cozy things from the shop that you place yourself: the jukebox, the aquarium, the telescope and the golden astronaut. They use nothing, make nothing and need nothing.
// Each is an ordinary object in gm.S.objs without data of its own. gm.S.up holds a 1 once it is bought, so the shop sells it one time.
// This module only knows them and draws them. What a press does is in finish() in sim.js, with the words from touch() here. It imports nothing but the state, because data.js needs COZY while it starts.
import { gm } from './state.js';

// w and h: the ground it stands on. rise: how far it stands above that. inside: only in a base, the others only outside. does: what a press does, for the menu and the pointer
export const COZY = {
  jukebox: { n: 'Jukebox', w: 16, h: 10, rise: 14, inside: 1, does: 'Plays the next song', info: 'Place it inside your base and press it for another song.' },
  aquarium: { n: 'Aquarium', w: 24, h: 10, rise: 13, inside: 1, does: 'Feeds the fish', info: 'Place it inside your base. Press it to feed the fish.' },
  telescope: { n: 'Telescope', w: 16, h: 10, rise: 16, does: 'Looks at the sky', info: 'Place it outside. Press it to see what is in the sky.' },
  statue: { n: 'Golden astronaut', w: 16, h: 12, rise: 26, does: 'Makes it shine', info: 'Place it outside, where everyone can see it.' },
};
export const isCozy = o => !!o && Object.hasOwn(COZY, o.k);
export const cozyInside = o => isCozy(o) && !!COZY[o.k].inside;

// when each was last pressed, only for the picture, so it is not saved
const pressed = new WeakMap(), since = o => gm.clock - (pressed.get(o) ?? -99);
const SKY = ['Earth. You can see a storm over the sea', 'Saturn, with its rings', 'Jupiter and four small moons', 'A comet with a long tail', 'Mars, small and red', 'The lights of cities on Earth', 'A satellite. It passes quickly', 'More stars than you can count'];
let look = -1;
export function touch(o) {
  pressed.set(o, gm.clock);
  if (o.k === 'telescope') return SKY[look = (look + 1) % SKY.length];
  return o.k === 'aquarium' ? 'The fish come up to eat' : o.k === 'statue' ? 'One small step, well remembered' : '';
}

const NEON = ['#ff7d9b', '#ffc46b', '#8be0a4', '#7cc7ff', '#c5a7f0'];
const paint = {
  jukebox(o, R, t) {
    const { x, y } = o, c = i => NEON[(Math.floor(t * 1.5) + i) % NEON.length];
    R(x, y + 9, 17, 2, '#4b456366');
    R(x + 3, y - 14, 10, 1, '#a5455c'); R(x + 1, y - 13, 14, 2, '#8f3a50'); R(x, y - 11, 16, 20, '#7a2f45'); R(x, y - 11, 1, 20, '#a5455c'); R(x + 15, y - 11, 1, 20, '#54203a');
    R(x + 3, y - 12, 10, 1, c(0)); R(x + 2, y - 11, 1, 18, c(1)); R(x + 13, y - 11, 1, 18, c(2));
    R(x + 4, y - 10, 8, 7, '#221a33'); R(x + 5, y - 8, 6, 4, '#0f0c1a'); R(x + 5 + Math.floor(t * 4) % 2 * 5, y - 7, 1, 1, '#6d6886'); R(x + 7, y - 7, 2, 2, '#ffd36e'); R(x + 4, y - 10, 8, 1, '#5f86b8');
    for (let i = 0; i < 4; i++) R(x + 4 + i * 2, y - 2, 1, 1, c(i));
    R(x + 4, y, 8, 7, '#3b1a2e'); for (let i = 0; i < 4; i++) R(x + 4 + i * 2, y, 1, 7, '#e0aa72');
    R(x, y + 8, 16, 2, '#3a2238');
    const s = since(o); if (s < 8) for (const i of [0, 1, 2]) { const p = (s * .5 + i / 3) % 1, nx = x + 3 + i * 5 + Math.round(Math.sin(p * 6 + i) * 2), ny = y - 16 - Math.round(p * 14); if (s > i * .6) { R(nx, ny, 2, 2, NEON[i]); R(nx + 1, ny - 4, 1, 4, NEON[i]); R(nx + 2, ny - 4, 1, 1, NEON[i]); } }
  },
  aquarium(o, R, t) {
    const { x, y } = o, s = since(o), fed = s < 6;
    R(x, y + 9, 25, 2, '#4b456366');
    R(x, y + 2, 24, 8, '#7a5030'); R(x, y + 2, 24, 1, '#d9a968'); R(x + 11, y + 4, 1, 5, '#5a3822'); R(x + 9, y + 6, 1, 1, '#ffc46b'); R(x + 13, y + 6, 1, 1, '#ffc46b');
    R(x, y - 13, 24, 15, '#3a4568'); R(x + 1, y - 11, 22, 12, '#2f7fb5'); R(x + 1, y - 11, 22, 2, '#8fdcf2'); R(x + 1, y - 5, 22, 4, '#276a9c'); R(x + 1, y - 1, 22, 2, '#e6c88a');
    for (let i = 0; i < 5; i++) R(x + 3 + i % 2, y - 3 - i, 1, 2, '#5fc06a');
    for (let i = 0; i < 4; i++) R(x + 19 - i % 2, y - 3 - i, 1, 2, '#3f9a5a');
    R(x + 14, y - 3, 3, 2, '#ff8f9c'); R(x + 15, y - 4, 1, 1, '#ff8f9c');
    [['#ffb347', '#fff6e0', 5, .9, -8], ['#ff7d78', '#ffd0c8', 9, .6, -5], ['#c5a7f0', '#f0e4ff', 14, .75, -3]].forEach(([a, b, at, v, d], i) => {
      const w = Math.sin(t * v + at), left = Math.cos(t * v + at) < 0, up = fed ? Math.min(1, s, 6 - s) : 0, fx = x + 10 + Math.round(w * 7), fy = y + Math.round(d + (-9 - d) * up) + (Math.sin(t * 2 + i) > .6 ? 1 : 0);
      R(fx, fy, 3, 2, a); R(left ? fx + 3 : fx - 1, fy, 1, 2, a); R(left ? fx : fx + 2, fy, 1, 1, b);
    });
    for (const i of [0, 1]) { const p = (t * .35 + i * .5) % 1; R(x + 5 + i * 11, y - 2 - Math.round(p * 8), 1, 1, '#d9f7ff'); }
    if (fed) for (let i = 0; i < 4; i++) R(x + 5 + i * 4, y - 11 + (Math.floor(s * 2) + i) % 3, 1, 1, '#b07a45');
    R(x, y - 13, 24, 2, '#554c5c'); R(x + 3, y - 13, 18, 1, '#8a7f86'); R(x + 3, y - 8, 1, 4, '#d9f7ff88');
  },
  telescope(o, R) {
    const { x, y } = o;
    R(x + 1, y + 8, 14, 2, '#4b456366');
    for (let i = 0; i < 10; i++) { R(x + 7 - Math.round(i * .55), y - 2 + i, 1, 2, '#8a7f86'); R(x + 8 + Math.round(i * .55), y - 2 + i, 1, 2, '#6d6886'); }
    R(x + 7, y - 3, 2, 11, '#554c5c'); R(x + 6, y - 5, 4, 3, '#46507a');
    for (let i = 0; i < 11; i++) { const px = x + 2 + i, py = y - 4 - i, big = i > 6 ? 1 : 0; R(px, py, 4 + big, 4 + big, i % 4 === 3 ? '#ffc46b' : '#e8ecf6'); R(px + 1, py + 3 + big, 3 + big, 1, '#9aa3c4'); }
    R(x + 1, y - 2, 2, 2, '#2d2a3d'); R(x + 13, y - 15, 4, 3, '#4aa3d8'); R(x + 14, y - 15, 2, 1, '#d9f7ff');
    const s = since(o); if (s < 2) { const p = Math.round(s * 7); R(x + 18, y - 18, 1, 1, '#fff'); R(x + 18 - p % 3, y - 18, p % 3 * 2 + 1, 1, '#fff6e0'); R(x + 18, y - 18 - p % 3, 1, p % 3 * 2 + 1, '#fff6e0'); }
  },
  statue(o, R, t) {
    const { x, y } = o, G = '#ffc93f', L = '#fff0a8', D = '#c98a24';
    R(x, y + 11, 17, 2, '#4b456366');
    R(x, y + 2, 16, 10, '#6d6886'); R(x, y + 2, 16, 2, '#c0b9d2'); R(x + 1, y - 2, 14, 4, '#8b85a1'); R(x + 1, y - 2, 14, 1, '#d5d0e2'); R(x + 4, y + 6, 8, 3, D); R(x + 5, y + 7, 6, 1, L);
    R(x + 4, y - 7, 3, 5, G); R(x + 9, y - 7, 3, 5, D); R(x + 3, y - 3, 4, 1, D); R(x + 9, y - 3, 4, 1, D);
    R(x + 4, y - 15, 8, 8, G); R(x + 4, y - 15, 2, 8, L); R(x + 11, y - 15, 1, 8, D); R(x + 6, y - 12, 4, 2, D); R(x + 2, y - 14, 2, 6, G);
    R(x + 12, y - 18, 2, 6, G); R(x + 13, y - 22, 2, 5, G); // the raised arm
    R(x + 3, y - 24, 9, 9, G); R(x + 4, y - 25, 7, 1, L); R(x + 3, y - 23, 1, 6, L); R(x + 5, y - 22, 6, 5, D); R(x + 6, y - 21, 2, 1, L);
    const s = since(o), k = s < 3 ? s * 4 : t * .4; for (const i of s < 3 ? [0, 1, 2] : [0]) { const p = (k + i * .37) % 1; if (p < .3 || s < 3) { const px = x + [5, 12, 8][i], py = y - [20, 10, 5][i]; R(px - 1, py, 3, 1, '#ffffff'); R(px, py - 1, 1, 3, '#ffffff'); } }
  },
};
export const paintCozy = (o, R) => paint[o.k](o, R, gm.clock + (o.id || 0));
// the soft light around it at night: [x, y, radius, colour, how strong], or null
export const cozyGlow = o => o.k === 'jukebox' ? [o.x + 8, o.y - 4, 20, '#ff8fb0', .22] : o.k === 'aquarium' ? [o.x + 12, o.y - 6, 24, '#62c8f0', .24] : o.k === 'statue' ? [o.x + 8, o.y - 14, 16, '#ffd36e', .16] : null;

export const cozySprites = {
  jukebox: ['..rrrr..', '.ryooyr.', '.rKjjKr.', 'rrjyyjrr', 'ryooooyr', 'rnynynyr', 'rnynynyr', '.nnnnnn.'],
  aquarium: ['jjjjjjjj', 'jllllllj', 'jccocccj', 'jcooOcGj', 'jccoccGj', 'jCrCCGCj', 'jBBBBBBj', 'nnnnnnnn'],
  telescope: ['......TT', '....TTtt', '..TTttj.', '.Tttj...', 'jttK....', '..KjK...', '.K.j.K..', 'K..j..K.'],
  statue: ['..yyyy..', '.yOOOOy.', '.yOnnOy.', '..yyyy..', '.yoooyy.', '..o..o..', 'tttttttt', 'jtyyyytj'],
};
