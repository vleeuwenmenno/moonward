// A farm with real gas in its tanks, to try gas engineering while no machine in the game makes any. It only exists here: the game has no button, cheat or recipe that gives gas.
// node tests/fixtures/gas-farm.mjs   prints a save code. Paste it in the game under Settings, Load code; use an empty slot, because it replaces the farm there
const X = 24 + 56 * 6, Y = 80 + 56 * 4; // the top left of room 6,4
const thing = (id, k, x, y, w, h, more = {}) => ({ id, k, big: 0, x: X + x, y: Y + y, w, h, e: 0, dust: 0, ...more });
// On the left hydrogen, a closed valve and an empty large tank outside. On the right oxygen, a pump that is off and a tank with a little carbon dioxide
export const gasFarm = (more = {}) => ({
  v: 7, last: Date.now(), landed: 1, stepped: 1, blasted: 1, rocket: 'gone', map: 7, mi: 99, gh: 1, cr: 200, t: 60, cyc: 720, water: 0, lockOff: 0, rooms: [[6, 4], [7, 4], [8, 4], [9, 4]], lock: [6, 4, 'S'],
  tech: { gas: 1 }, bag: { gpipe: 6, gvalve: 1, gtank: 1 }, core: 20, power: 20, air: 1, bar: 1, setbar: 1, me: { x: X + 108, y: Y + 34, suit: 0 },
  plots: Array.from({ length: 12 }, () => ({ c: null, g: 0, m: 0 })), nid: 8, wires: [['base', 'g7']],
  objs: [
    thing(1, 'gtank', 8, 12, 14, 16, { gas: { h2: 90 } }), thing(2, 'gvalve', 36, 18, 12, 8), thing(3, 'gtankl', 48, -28, 26, 16),
    thing(4, 'gtank', 120, 12, 14, 16, { gas: { o2: 80 } }), thing(5, 'gpump', 150, 16, 16, 12), thing(6, 'gtank', 184, 12, 14, 16, { gas: { co2: 20 } }),
    { ...thing(7, 'rtg', 140, 76, 24, 16), big: 1 },
  ],
  gasPipes: [['g1:io', 'g2:a'], ['g2:b', 'g3:io'], ['g4:io', 'g5:in'], ['g5:out', 'g6:io']], ...more,
});
export const saveCode = farm => Buffer.from(JSON.stringify(farm), 'latin1').toString('base64');
if (process.argv[1] === import.meta.filename) console.log(saveCode(gasFarm()));
