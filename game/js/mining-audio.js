// Render one fresh mono impact per swing. At 24 kHz even the longest
// buffer holds fewer than 10,000 samples. Only one source needs scheduling.
const rate = 24000;
const between = (low, high) => low + Math.random() * (high - low);

// Each mode has its own frequency, amplitude and time to decay by 1/e.
// The pick rings longer against metal. Ice fractures into shorter, higher modes.
const steel = [
  [476, .026, .025], [931, .030, .044], [1373, .024, .052],
  [1427, .017, .034], [1949, .014, .025], [3263, .009, .012]
];
const glass = [
  [776, .025, .021], [1611, .027, .035], [1776, .026, .026],
  [2881, .014, .018], [4493, .009, .012], [5837, .011, .015]
];

function mode(data, start, hz, level, decay) {
  // Recurrence for a damped sine. No per-sample trigonometry or envelopes.
  const angle = 2 * Math.PI * hz / rate;
  const r = Math.exp(-1 / (rate * decay));
  const a = 2 * r * Math.cos(angle), b = r * r;
  let previous = 0, sample = level * Math.sin(angle);
  const end = Math.min(data.length, start + 6 * decay * rate);
  for (let i = start; i < end; i++) {
    data[i] += sample;
    const next = a * sample - b * previous;
    previous = sample;
    sample = next;
  }
}

function grit(data, start, hz, level, decay) {
  // Subtract two low passes to put the noise in a broad band.
  const fast = 1 - Math.exp(-2 * Math.PI * hz / rate);
  const slow = 1 - Math.exp(-2 * Math.PI * hz / (5 * rate));
  const fade = Math.exp(-1 / (rate * decay));
  const end = Math.min(data.length, start + 6 * decay * rate);
  let high = 0, low = 0, band = 0;
  for (let i = start; i < end; i++) {
    const noise = Math.random() * 2 - 1;
    high += fast * (noise - high);
    low += slow * (noise - low);
    band += fast * (high - low - band);
    data[i] += band * level;
    level *= fade;
  }
}

export function miningSound(context, output, ore, loose) {
  const ice = ore === 'ice';
  const metal = ['iron', 'copper', 'titanium', 'uranium'].includes(ore);
  const buffer = context.createBuffer(1, rate * .4, rate);
  const data = buffer.getChannelData(0);
  // Low pitch, a short ring and a strong body: the owner chose this heavy, dull hit over a brighter one.
  const pitch = between(.75, .83);
  const strength = between(.85, 1.12);
  const ring = ice ? .52 : metal ? .58 : .39;
  const body = ice ? 410 : metal ? 242 : 175;

  // Hard contact followed by the tool vibrating against the face.
  grit(data, 0, ice ? 5100 : 2600, loose ? .14 : .245, .003);
  if (!loose) {
    for (const [hz, level, decay] of ice ? glass : steel) {
      mode(data, 0, hz * pitch, level * ring * between(.7, 1.2), decay * ring);
    }
    mode(data, 0, body * pitch, .091, .021);
    grit(data, 25, ice ? 2800 : 980, ice ? .105 : .31, .021);
  } else {
    // A fracture runs through the face before the chunk lands.
    for (let i = 1; i <= 4; i++) {
      grit(data, Math.floor(rate * i * between(.006, .011)), ice ? 5100 : 2400, .15, .004);
    }
    const land = Math.floor(rate * between(.085, .135));
    mode(data, land, body * .72 * pitch, .12, .021);
    mode(data, land, body * 1.31 * pitch, .054, .015);
    grit(data, land, ice ? 2400 : 1050, .25, .024);
    if (metal) mode(data, land, 871 * pitch, .037, .034);
  }

  // Small fragments scatter at uneven intervals and lose energy.
  let time = loose ? .115 : .024;
  for (let i = 0; i < (loose ? 6 : 4); i++) {
    time += between(.012, .039);
    const start = Math.floor(time * rate);
    const hz = between(620, 1450) * (ice ? 2.25 : metal ? 1.3 : 1);
    const level = between(.021, .038) / (1 + i * .4);
    grit(data, start, hz * 2, level * 3, .005);
    mode(data, start, hz, level * .55, ice ? .012 : .007);
  }

  for (let i = 0; i < data.length; i++) data[i] *= strength;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(output);
  source.start();
}
