// The Comet Kart GP circuit: one closed loop described by control points, smoothed with a
// Catmull-Rom spline and sampled into an even polyline. Everything else (AI steering, lap
// counting, off-track checks, the minimap) works off these samples and their arc lengths.

export const TRACK_HALF_WIDTH = 92; // asphalt half-width in world units

// Control points of the "Clover Comet Circuit", roughly clockwise from the start straight.
const CONTROL = [
  [0, 520], [420, 520], [760, 470], [980, 300], [1010, 40], [880, -190],
  [600, -260], [430, -120], [430, 90], [250, 210], [30, 160], [-160, 40],
  [-210, -230], [-480, -390], [-800, -360], [-980, -140], [-930, 150],
  [-680, 300], [-420, 280], [-330, 470],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 40; j++) raw.push(catmullRom(p0, p1, p2, p3, j / 40));
  }
  // Resample evenly by arc length so "progress" is a clean distance along the lap.
  const step = 14;
  const pts = [];
  let acc = 0, prev = raw[raw.length - 1];
  for (const p of raw) {
    acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    if (acc >= step) { pts.push({ x: p[0], y: p[1] }); acc = 0; }
    prev = p;
  }
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.nx = -Math.sin(a.angle); // left-hand normal
    a.ny = Math.cos(a.angle);
  }
  return { pts, length };
}

export const track = buildSamples();
export const SAMPLE_COUNT = track.pts.length;

// Point at arc-length s (wraps), shifted sideways by `lane` (positive = left of travel).
export function pointAt(s, lane = 0) {
  const L = track.length;
  const wrapped = ((s % L) + L) % L;
  // Binary search the sample whose s brackets the target.
  let lo = 0, hi = SAMPLE_COUNT - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.pts[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.pts[lo], b = track.pts[(lo + 1) % SAMPLE_COUNT];
  const segLen = ((b.s - a.s) + L) % L || 1;
  const f = Math.min(1, (wrapped - a.s) / segLen);
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  return {
    x: x + a.nx * lane, y: y + a.ny * lane,
    angle: a.angle, nx: a.nx, ny: a.ny, index: lo,
  };
}

// Nearest sample to (x, y), searching a window around `hint` first (karts move continuously),
// falling back to a full scan if the window looks wrong (teleports, big spins).
export function nearestOnTrack(x, y, hint = -1) {
  let best = -1, bestD2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const p = track.pts[i];
      const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  };
  // A narrow window: the circuit folds back near itself, and a wide window would let the
  // nearest sample jump to a parallel straight and teleport the kart's race progress.
  if (hint >= 0) scan(hint - 10, hint + 20);
  if (bestD2 > 260 * 260) { best = -1; bestD2 = Infinity; scan(0, SAMPLE_COUNT - 1); }
  const p = track.pts[best];
  const side = (x - p.x) * p.nx + (y - p.y) * p.ny; // signed lateral offset
  return { index: best, s: p.s, dist: Math.sqrt(bestD2), side, angle: p.angle };
}

// Deterministic scenery, scattered once: trees, tyre stacks, a pond, grandstand, tents.
// Positions are kept off the asphalt by testing distance to the centreline.
function mulberry(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const scenery = (() => {
  const rand = mulberry(20261222);
  const trees = [], tyres = [], flowers = [];
  let guard = 0;
  while (trees.length < 150 && guard++ < 6000) {
    const x = -1250 + rand() * 2500, y = -650 + rand() * 1450;
    const near = nearestOnTrack(x, y);
    const onStand = x > -190 && x < 430 && y > 590 && y < 820; // keep the grandstand clear
    if (!onStand && near.dist > TRACK_HALF_WIDTH + 72) trees.push({ x, y, r: 18 + rand() * 24, tone: rand() });
  }
  guard = 0;
  while (flowers.length < 260 && guard++ < 4000) {
    const x = -1200 + rand() * 2400, y = -600 + rand() * 1350;
    if (nearestOnTrack(x, y).dist > TRACK_HALF_WIDTH + 18)
      flowers.push({ x, y, c: ['#ffd166', '#ef476f', '#ffffff', '#c77dff'][Math.floor(rand() * 4)] });
  }
  // Tyre stacks hugging the outside of a few corners.
  for (const frac of [0.10, 0.13, 0.30, 0.47, 0.55, 0.72, 0.86, 0.93]) {
    const p = pointAt(track.length * frac, -(TRACK_HALF_WIDTH + 26));
    for (let i = 0; i < 5; i++) tyres.push({ x: p.x + Math.cos(p.angle) * i * 30, y: p.y + Math.sin(p.angle) * i * 30, red: i % 2 === 0 });
  }
  return { trees, tyres, flowers, pond: { x: 180, y: -30, rx: 150, ry: 92 }, stand: { x: 120, y: 700 } };
})();

// Boost pads: chevron strips on the racing line at the exit of three corners and on the
// back straight. Driving over one gives a short Comet Dash-style shove (see items.js).
export const BOOST_PADS = [0.145, 0.335, 0.62, 0.815].map((frac) => {
  const p = pointAt(track.length * frac, 0);
  return { x: p.x, y: p.y, angle: p.angle };
});
