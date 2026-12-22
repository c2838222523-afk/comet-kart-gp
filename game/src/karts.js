// The eight racers. The player kart is driven by keys; the seven rivals steer toward a
// look-ahead point on the centreline with a personal lane, pace and wobble, so the pack
// strings out and bunches up like a real club race instead of moving as one train.

import { track, pointAt, nearestOnTrack, TRACK_HALF_WIDTH } from './track.js';

export const TOTAL_LAPS = 3;

const ROSTER = [
  { name: 'YOU',   body: '#e63946', suit: '#f1fa8c', skill: 1.0,  player: true },
  { name: 'PIP',   body: '#457b9d', suit: '#f4f1de', skill: 0.965 },
  { name: 'JUNIPER', body: '#2a9d8f', suit: '#ffe8d6', skill: 0.955 },
  { name: 'MOCHI', body: '#f4a261', suit: '#264653', skill: 0.945 },
  { name: 'VESK',  body: '#7b2cbf', suit: '#e0aaff', skill: 0.94 },
  { name: 'TILDA', body: '#ef476f', suit: '#ffffff', skill: 0.93 },
  { name: 'ORIN',  body: '#118ab2', suit: '#ffd166', skill: 0.92 },
  { name: 'BEX',   body: '#06d6a0', suit: '#073b4c', skill: 0.905 },
];

export function makeRacers() {
  return ROSTER.map((r, i) => {
    // Two-by-four starting grid behind the line, pole on the left.
    const row = Math.floor(i / 2), col = i % 2;
    const back = 70 + row * 86;
    const lane = col === 0 ? 40 : -40;
    const p = pointAt(-back, lane);
    return {
      ...r,
      x: p.x, y: p.y, angle: p.angle, speed: 0,
      lane, homeLane: lane, wobble: Math.random() * Math.PI * 2,
      progress: -back, lastS: ((-back % track.length) + track.length) % track.length,
      sampleHint: p.index, lap: 1, finished: false, finishTime: 0,
      item: null, boostT: 0, shieldT: 0, spinT: 0, offTrack: false,
      lapStart: 0, bestLap: Infinity, lastLapTime: 0, place: i + 1,
    };
  });
}

const wrapDelta = (d, L) => ((d + L * 1.5) % L) - L / 2;

// Advance one kart by dt seconds. `input` is {throttle, brake, steer} in -1..1 for the
// player; rivals compute their own input from the centreline.
export function stepKart(k, dt, input, raceTime) {
  const near = nearestOnTrack(k.x, k.y, k.sampleHint);
  k.sampleHint = near.index;
  // Clamp the per-frame progress step to what the kart could physically have driven.
  const maxStep = Math.abs(k.speed) * dt + 26;
  const delta = Math.max(-maxStep, Math.min(maxStep, wrapDelta(near.s - k.lastS, track.length)));
  k.progress += delta;
  k.lastS = near.s;
  k.offTrack = near.dist > TRACK_HALF_WIDTH + 6;
  k.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(k.progress / track.length) + 1));

  if (k.spinT > 0) {
    k.spinT -= dt;
    k.angle += dt * 11;
    k.speed = Math.max(0, k.speed - 520 * dt);
    move(k, dt);
    return;
  }

  // Rival anti-stuck: a kart that has barely moved for a while (spun into a fold of the
  // circuit, wedged in a pile-up) is put back on the racing line, facing the right way.
  if (!k.player && raceTime > 2) {
    k.stuckT = Math.abs(k.speed) < 42 ? (k.stuckT || 0) + dt : 0;
    if (k.stuckT > 2.4) {
      const p = pointAt(k.progress, 0);
      k.x = p.x; k.y = p.y; k.angle = p.angle; k.speed = 130;
      k.sampleHint = p.index;
      k.lastS = ((k.progress % track.length) + track.length) % track.length;
      k.stuckT = 0;
    }
  }

  let throttle = 0, steer = 0;
  if (k.player) {
    throttle = input.throttle;
    steer = input.steer;
  } else {
    // Look further ahead the faster we go; drift the lane slowly to look alive.
    k.wobble += dt * 0.35;
    const laneGoal = Math.max(-58, Math.min(58, k.homeLane * 0.4 + Math.sin(k.wobble) * 44));
    k.lane += (laneGoal - k.lane) * Math.min(1, dt * 0.8);
    const look = 150 + Math.abs(k.speed) * 0.55;
    const target = pointAt(k.progress + look, k.lane);
    const want = Math.atan2(target.y - k.y, target.x - k.x);
    let diff = want - k.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = Math.max(-1, Math.min(1, diff * 2.4));
    // Ease off for sharp bends ahead, judged by how much the road turns.
    const ahead = pointAt(k.progress + 320, 0);
    let bend = ahead.angle - near.angle;
    while (bend > Math.PI) bend -= Math.PI * 2;
    while (bend < -Math.PI) bend += Math.PI * 2;
    const cornerSpeed = 545 - Math.min(215, Math.abs(bend) * 250);
    throttle = k.speed < cornerSpeed ? 1 : -0.4;
  }

  const boosting = k.boostT > 0;
  if (boosting) k.boostT -= dt;
  if (k.shieldT > 0) k.shieldT -= dt;

  const topSpeed = (k.player ? 478 : 478 * k.skill) * (boosting ? 1.42 : 1) * (k.offTrack ? 0.52 : 1);
  if (throttle > 0) k.speed += (boosting ? 560 : 330) * throttle * dt * (1 - Math.max(0, k.speed) / (topSpeed * 1.25));
  else if (throttle < 0) k.speed += (k.speed > 12 ? -560 : -210) * dt;
  // Rolling drag and grass drag.
  k.speed -= k.speed * (k.offTrack ? 0.85 : 0.22) * dt;
  k.speed = Math.max(-130, Math.min(topSpeed, k.speed));

  const grip = Math.min(1, Math.abs(k.speed) / 130);
  const turnRate = 2.55 * grip * (k.speed < 0 ? -1 : 1);
  const drifting = k.player && input.drift && Math.abs(steer) > 0.1 && k.speed > 210;
  k.angle += steer * turnRate * dt * (drifting ? 1.5 : 1);
  if (drifting) {
    // Hold a drift through a bend to charge a mini-boost, released with Shift.
    k.driftT = (k.driftT || 0) + dt;
    k.speed -= 55 * dt;
  } else {
    if (k.player && (k.driftT || 0) > 0.75) k.boostT = Math.max(k.boostT, 0.8);
    k.driftT = 0;
  }
  k.drifting = drifting;

  move(k, dt);
}

function move(k, dt) {
  k.x += Math.cos(k.angle) * k.speed * dt;
  k.y += Math.sin(k.angle) * k.speed * dt;
}

// Soft kart-to-kart bumps: push overlapping karts apart and trade a little speed.
export function collideKarts(racers, onBump) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 46 * 46 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (46 - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const faster = a.speed > b.speed ? a : b;
      faster.speed *= 0.94;
      if ((a.player || b.player) && onBump) onBump();
    }
  }
}

export function rankRacers(racers) {
  const sorted = [...racers].sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.progress - a.progress));
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}
