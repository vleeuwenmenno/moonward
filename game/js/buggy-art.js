// js/buggy-art.js - Little Moon Farm: what the buggy looks like, as a small solid model that model.js draws from every side
import { ball, box, tube } from './model.js';

// o: {phase: 0..3 how far the wheels have turned, driver, load, on: lamps, flat, gas: the gas buggy, blue and with a tank of hydrogen on each side, scout: white, with the large dish of its scanner}
export function buggyShapes({ phase = 0, driver = 0, load = 0, on = 0, flat = 0, gas = 0, scout = 0 } = {}) {
  const C = scout ? 'white' : gas ? 'aqua' : 'orange'; // the colour of its body
  const l = [], B = (u, v, y, hu, hv, hz, m, o) => l.push(box(u, v, y, hu, hv, hz, m, o)), T = (x, u, v, y, r, h, m, o) => l.push(tube(x, u, v, y, r, h, m, o)), O = (u, v, y, a, b, c, m, o) => l.push(ball(u, v, y, a, b, c, m, o));
  // wheels: a tyre with lugs, a pale rim with holes, an orange cap
  for (const u of [-13, 13]) for (const s of [-1, 1]) {
    const v = s * 11.2;
    l.push(tube(1, u, v, 6, 6, 2.7, (a, b, c, n) => { const w = Math.atan2(c, a) + phase * Math.PI / 20, k = Math.floor((w + 20) / (Math.PI / 5)) & 1; if (Math.abs(n[1]) > .5) { const r = Math.hypot(a, c); return r > 4.3 ? ['tyre', k ? .6 : -.4] : r > 3.6 ? 'metal' : Math.floor((w + 20) / (Math.PI * 2 / 5) * 2) & 1 ? ['metal', -.7] : ['white', -.4]; } return ['tyre', k ? 1 : -.3]; }));
    l.push(tube(1, u, v + s * .5, 6, 1.5, 2.8, C));
    B(u, s * 7.5, 6.6, 1, 2.6, .9, 'dark'); // axle
    // mudguards: three flat pieces make an arch
    B(u, v - s * .2, 13.1, 3.4, 3, .6, C); B(u + 5.3, v - s * .2, 12, 2.4, 3, .6, C, { tilt: -.5 }); B(u - 5.3, v - s * .2, 12, 2.4, 3, .6, C, { tilt: .5 });
  }
  // frame, sills, belly
  B(0, 0, 7, 17, 6.6, 1.6, 'dark'); B(0, 7.6, 8, 7, 1.2, 1.3, 'metal'); B(0, -7.6, 8, 7, 1.2, 1.3, 'metal');
  // nose: a white band, a solar panel on the hood, bumper and lamps
  B(13, 0, 10.6, 6, 7.4, 2.4, (u, v, y, n) => n[2] > .5 ? C : Math.abs(y) < .9 ? scout ? 'aqua' : ['white', -.2] : C);
  B(13.2, 0, 13.6, 5.2, 5.8, .7, (u, v, y, n) => n[2] < .5 ? 'metal' : Math.abs(((u + 20.2) % 3.4) - .2) < .5 || Math.abs(((v + 20.3) % 3.9) - .3) < .5 ? 'grid' : 'panel', { tilt: -.16 });
  B(19.9, 0, 7.6, .9, 7.8, 1.1, 'metal'); for (const v of [-5.2, 5.2]) { T(0, 19.4, v, 11, 2.1, .9, 'metal'); T(0, 20.2, v, 11, 1.5, .8, on ? 'lamp' : 'lampOff'); }
  // cockpit tub with a seat, a dashboard and a steering stick
  B(0, 0, 10, 7.6, 7.4, 1.8, (u, v, y, n) => n[2] > .5 ? 'hole' : C); B(0, 7, 12, 7.6, .8, 1.3, C); B(0, -7, 12, 7.6, .8, 1.3, C); B(7, 0, 13, 1, 7, 2, (u, v, y, n) => n[0] < -.5 && y > -.6 ? Math.abs(v) < 3 ? 'green' : 'dark' : 'white');
  B(-1.5, 0, 12.6, 3, 4, 1, 'tan'); B(-4.6, 0, 16, .9, 4, 4, 'tan', { tilt: .12 });
  T(2, 4.2, 0, 14, .55, 2, 'metal'); B(3.8, 0, 16.2, .5, 2.6, .5, 'dark');
  if (driver) {
    B(-1.6, 0, 16.4, 2.5, 3.5, 3.2, (u, v, y, n) => y < -1.4 && y > -2.4 ? 'orange' : n[0] > .5 && Math.abs(v) < 1.2 && y > 0 ? 'red' : 'white'); B(1.6, -2, 14.2, 2.4, 1.2, 1.1, 'white'); B(1.6, 2, 14.2, 2.4, 1.2, 1.1, 'white');
    B(1.6, -3.3, 16.8, 2.4, .9, .9, 'white'); B(1.6, 3.3, 16.8, 2.4, .9, .9, 'white');
    O(-.9, 0, 23.4, 4.4, 4.4, 4.3, (u, v, y) => u > 1.7 && Math.abs(y - .1) < 2.7 && Math.abs(v) < 3.6 ? 'visor' : 'white'); B(-4.6, 0, 17.6, 1.4, 2.8, 3, 'metal');
  }
  // the clear bubble that keeps the air in, with a frame bar over the back of it
  l.push(ball(.4, 0, 13, 8.6, 7.6, driver ? 17 : 15.5, 'white', { glass: 1, from: 13.2 }));
  // cargo bed with a rail and what is in the trunk
  B(-13.4, 0, 9.8, 5.8, 7.4, 1.6, (u, v, y, n) => n[2] > .5 ? ['dark', -.6] : C); for (const v of [-7, 7]) B(-13.4, v, 12.4, 5.8, .6, 1, 'metal'); B(-18.8, 0, 12, .6, 7.4, 1.4, 'metal'); B(-8.2, 0, 12.6, .7, 7.4, 2.2, 'metal');
  if (load) { B(-13, -2.8, 14, 3.6, 3, 2.8, (u, v, y, n) => Math.abs(v) < .7 ? 'metal' : 'tan'); T(0, -13.6, 3.6, 13.6, 2.4, 4, (u) => Math.abs(u) < 1 ? 'white' : 'steel'); }
  if (gas) for (const s of [-1, 1]) { T(0, -13.6, s * 8.6, 15.4, 2.7, 6, u => Math.abs(Math.abs(u) - 3.6) < .7 ? 'metal' : ['white', -.1]); O(-7.6, s * 8.6, 15.4, 1.6, 2.6, 2.6, 'aqua'); O(-19.6, s * 8.6, 15.4, 1.6, 2.6, 2.6, 'aqua'); }
  for (const v of [-5.4, 5.4]) B(-19.6, v, 9.6, .5, 1.3, .8, flat ? 'dark' : 'red');
  // aerial with a light, and a small dish
  if (scout) { T(2, -13.4, 0, 21, 1, 8, 'metal'); O(-12.6, 0, 31, 2.6, 8, 7, u => u > .4 ? 'aqua' : 'white', { tilt: .35 }); T(0, -8.6, 0, 32.4, .6, 2.4, 'metal'); O(-5.8, 0, 33, 1.2, 1.2, 1.2, on ? 'green' : 'dark'); return l; }
  T(2, -17.6, -6, 18, .5, 7, 'metal'); O(-17.6, -6, 25.6, 1.2, 1.2, 1.2, flat ? 'dark' : 'red'); T(2, -17.6, 5.4, 14, .6, 3, 'metal'); O(-17.4, 5.4, 18, 1.5, 3, 3, (u) => u > .2 ? 'lampOff' : 'white', { tilt: .5 });
  return l;
}

// The hangar: a ribbed steel vault, open to the south, with a charging pad in front. 64 wide, 28 deep; u is east and v is south
// gas: the Gas hangar, with blue stripes and two large tanks
export function hangarShapes({ on = 0, gas = 0 } = {}) {
  const C = gas ? 'aqua' : 'orange';
  const l = [], R = 32, D = -6, H = 13, low = 0;
  const arch = (u, y, w, h) => Math.abs(u) < w && y < h - Math.max(0, Math.abs(u) - w + 7) ** 2 * .14;
  const front = (u, y) => {
    const z = y + D;
    if (arch(u, z, 20, 17.5)) { // what you see through the door
      if (z < 4) return ['metal', -1.5 + z * .1]; // floor
      if (z > 13.6 && z < 15.2 && Math.abs(Math.abs(u) - 7) < 4) return on ? 'lamp' : ['dark', 1.2];
      if (u < -9 && u > -17) return z < 8.6 ? z > 7.6 ? ['tan', 1] : u < -13.4 ? 'tan' : ['orange', -.6] : z < 9.6 ? ['metal', -.5] : z < 12.4 && Math.floor(u + 40) % 3 ? ['steel', 0] : 'dark'; // workbench
      if (u > 9.5 && u < 16) return z < 10.6 && z > 7 && u > 10.6 && u < 15 ? on ? ['panel', 2] : 'panel' : z < 12 ? ['steel', -.4] : 'dark'; // charger cabinet
      return ['dark', on ? (z > 9 ? .7 : 0) : -1];
    }
    if (arch(u, z, 22.4, 19.8)) return Math.floor((u + z + 60) / 3) % 2 ? [C, .4] : 'dark'; // striped frame
    if (Math.hypot(u, y) > R - 2.6) return ['white', -.3];
    return Math.abs(u) > 24 && z < 3 ? ['steel', -.8] : ['white', -1.1];
  };
  l.push(tube(1, 0, 0, D, R, H, (u, v, y, n) => n[1] > .5 ? front(u, y) : Math.abs(u) < 7 ? Math.floor(v + 20.5) % 5 === 0 || Math.abs(u) > 6 ? 'metal' : 'panel' : Math.floor(Math.atan2(u, y) * 14 + 100) % 4 === 0 ? ['steel', .2] : ['steel', .7], { low }));
  for (const v of [-12, -4, 4, 12]) l.push(tube(1, 0, v, D, R + .9, .9, 'white', { low }));
  // chimney, warning lamp and aerial on the roof
  l.push(tube(2, 15, -6, 24, 2, 4.5, 'metal'), tube(2, 15, -6, 29, 2.8, .7, 'white'), tube(2, -14, -8, 26, .5, 9, 'metal'), ball(-14, -8, 35.6, 1.3, 1.3, 1.3, on ? 'red' : 'dark'), box(0, 14.6, 21.6, 3, .8, 1.4, on ? 'lamp' : 'lampOff'));
  // air tanks on the left, charging post on the right
  l.push(tube(2, -35, 6, 6, 3.6, 6, (u, v, y) => Math.abs(y - 2) < 1 ? C : 'white'), ball(-35, 6, 12, 3.6, 3.6, 2.4, gas ? 'aqua' : 'white'), box(-32, 6, 5, 2, .7, .7, 'metal'));
  l.push(box(29, 17, 5, 2.4, 1.8, 5, (u, v, y, n) => n[1] > .5 && y > 0 && y < 3 && Math.abs(u) < 1.6 ? on ? 'green' : 'dark' : 'white'), box(29, 17, 10.4, 3, 2.4, .6, C), tube(0, 25.6, 18, 2.4, .7, 2.4, 'dark'));
  if (gas) l.push(tube(2, -35, 14, 6, 3.6, 6, (u, v, y) => Math.abs(y - 2) < 1 ? C : 'white'), ball(-35, 14, 12, 3.6, 3.6, 2.4, 'aqua'));
  // the pad: steel plates with a striped edge
  l.push(box(0, 27, .4, 24, 14, .5, (u, v, y, n) => n[2] < .5 ? ['metal', -1] : Math.abs(u) > 22 || v > 12 ? Math.floor((u + v + 90) / 3) % 2 ? [C, -.3] : 'dark' : Math.floor(u + 60) % 15 === 0 || Math.floor(v + 60) % 14 === 0 ? ['metal', -1.7] : ['metal', -.9]));
  return l;
}
