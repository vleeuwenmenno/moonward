// js/state.js - Little Moon Farm: every mutable piece of game state, shared between modules
// Values that change are kept on M so every module can read and write them.
import { W } from './core.js';
export const gm = {
  S: undefined,
  canSave: true,
  hadSave: false,
  host: false,
  sayT: -9,
  sayTx: '',
  hand: null,
  lay: null,
  intro: 0,
  introRocket: null,
  stepT: 0,
  BQ: {x:0,y:0,w:1,h:1},
  OV: new Map(), // what was built on the path grid, by region
  gridV: 0,
  oreV: 0,
  seenV: 0,
  ICE: new Set(), // mined ice that is growing back
  KM: new Map(),
  PN: new Set(),
  RM: new Set(),
  SH: new Map(), // the shape of every room and tube, see rooms.js
  CUT: null, // the squares that are cut off from the main part of the base, only in a damaged save, see cutRooms() in rooms.js
  LK: undefined,
  LINK: new Set(['base']),
  podNet: null, // the shelter's own network while no cable joins it to the rooms
  B: { pace: 1, cut: false, off: false, use: 0, gen: 0 }, // how that network is doing
  NEW: null,
  wire: null,
  ptr: null,
  NETS: [],
  rocks: [],
  shake: 0,
  START: [],
  HS: 0,
  lpM: undefined,
  lpS: undefined,
  AC: undefined,
  mus: undefined,
  sfxG: undefined,
  wet: undefined,
  noiseB: undefined,
  musicOut: null,
  priG: null,
  melG: null,
  lastMelt: 0,
  SC: 1,
  VH: 216,
  camY: 0,
  smoke: [],
  smokeT: 0,
  VW: W,
  panned: false,
  mapOn: false, // the map is open: the camera is the map's
  mapLive: false, // zoomed in so far that the game itself is drawn under the map
  mapZ: 0, // its scale then, instead of the zoom of the game
  mapOut: 0, // while it closes: how far the light and the sky of the game are back, from 0 to 1
  still: null, // less motion: true closes the map at once, false always moves, null follows Reduce shake in Settings and the system
  pan: null,
  draws: {},
  litBeds: 0,
  camX: 0,
  oxy: 90,
  warned: 0,
  fade: 0, // seconds without air: the view turns black, and at GRACE the astronaut passes out
  cut: false,
  away: false,
  air: 1,
  dIn: 0,
  dOut: 0,
  tIn: 0,
  tOut: 0,
  arr: false,
  arrD: null,
  sortK: null, // the tile of the sorter, filter hatch or priority merger whose window is open
  toolD: null, // icon being dragged from the Build menu, or from the dev window (dev: 1)
  anyplace: false, // the dev window is placing something: no need to stand inside the base
  hist: [],
  histT: 0,
  genNow: 0,
  cellNow: 0, // the part of genNow that fuel cells make
  useNow: 0,
  RK: {s:'idle',t:0},
  parts: [],
  started: false,
  clock: 0,
  drillT: 0,
  net: 0,
  lampsOff: false,
  pace: 1, // how fast powered things run: 1 is full speed, less when power is short
  wants: {}, // what would be used at full speed; gm.draws is what is really used
  selR: null,
  wiltMsg: -99,
  owed: 0,
  genOn: false, // whether the oxygen generator makes any oxygen
  o2part: 0, // and how hard it runs: 1 is full speed. Power, water and oxygen all follow this one number
  curM: 'furnace',
  st: 'base', // which printer, furnace and storage the open window belongs to: 'pod', 'ship', 'salv' or 'base'
  crateId: null,
  dotT: 0,
  skyOff: 0,
  hudT: 0,
  shopSig: '',
  seedSig: '',
  hudSig: '',
  FC: {off:null,dead:null},
  powWarned: false,
  flowOf: new Map(),
  touchy: !!(window.matchMedia&&matchMedia('(pointer: coarse)').matches),
  hintEl: null,
  gz: null,
  winD: null,
  winTap: [null,0],
  menuId: null,
  press: null,
  dragI: null,
  sure: 0,
  drag: false,
  swept: new Set(), // the beds and planters this drag has been over
  pinch: 0,
  zT: 1,
  zC: [0,0],
  lastF: performance.now(),
  saveT: 0,
  hideAt: 0,
  greeted: false,
  answered: false,
  slot: 0,
  slots: {1:null,2:null,3:null},
  hostLegacy: null,
  storageErr: '',
  menuShown: false,
  menuView: 'main',
  paused: false,
  landFx: -1,
  landBoom: 0,
  darkSig: '',
  darkWin: null,
  darkLit: null,
  DG: {of:new Map(),comps:[]}, // the data networks, see datanet.js
  DP: {of:new Map(),list:[]}, // the ports of the data networks and the tiles around them, see ports.js
  digSel: null, // the item chosen in the stock of a storage terminal
  digD: null, // a stock item that is being dragged to the backpack
  loose: new Set(), // cables that are stretched too far
};

