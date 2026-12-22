// Item boxes and the three things inside them, all named for this game:
//   Comet Dash   — a burst of speed with a fiery tail
//   Bubble Aegis — a soap-bubble shield that eats one hazard
//   Peel Slick   — a dropped banana peel (a classic hazard, drawn our way) that spins karts
// Boxes sit in rows across the track and respawn a few seconds after being taken.

import { track, pointAt } from './track.js';

export const ITEMS = {
  dash:   { label: 'COMET DASH',   icon: '☄', colour: '#ffb703' },
  bubble: { label: 'BUBBLE AEGIS', icon: '◎', colour: '#8ecae6' },
  peel:   { label: 'PEEL SLICK',   icon: '◐', colour: '#ffe45e' },
};

const ROWS = [0.055, 0.21, 0.38, 0.55, 0.71, 0.88]; // fractions of a lap
const LANES = [-52, 0, 52];

export function makeItemBoxes() {
  const boxes = [];
  for (const frac of ROWS) {
    for (const lane of LANES) {
      const p = pointAt(track.length * frac, lane);
      boxes.push({ x: p.x, y: p.y, active: true, respawnT: 0, phase: Math.random() * Math.PI * 2 });
    }
  }
  return boxes;
}

export function makeHazards() { return []; } // dropped peels: {x, y, bornBy, age}

function rollItem(place) {
  // Leaders get defensive tools, the back of the pack gets speed. Fair and lively.
  const r = Math.random();
  if (place <= 2) return r < 0.45 ? 'peel' : r < 0.8 ? 'bubble' : 'dash';
  if (place >= 6) return r < 0.6 ? 'dash' : r < 0.85 ? 'bubble' : 'peel';
  return r < 0.4 ? 'dash' : r < 0.7 ? 'bubble' : 'peel';
}

// Returns events the main loop turns into sound and particles.
export function stepItems(boxes, hazards, racers, dt) {
  const events = [];
  for (const box of boxes) {
    if (!box.active) {
      box.respawnT -= dt;
      if (box.respawnT <= 0) box.active = true;
      continue;
    }
    for (const k of racers) {
      if (k.item || k.finished) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 42) {
        box.active = false;
        box.respawnT = 6;
        k.item = rollItem(k.place);
        events.push({ type: 'pickup', kart: k, x: box.x, y: box.y });
        break;
      }
    }
  }
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    h.age += dt;
    if (h.age > 25) { hazards.splice(i, 1); continue; }
    for (const k of racers) {
      if (k.spinT > 0 || (h.bornBy === k && h.age < 1.2)) continue;
      if (Math.hypot(k.x - h.x, k.y - h.y) < 34) {
        hazards.splice(i, 1);
        if (k.shieldT > 0) {
          k.shieldT = 0;
          events.push({ type: 'shieldPop', kart: k, x: h.x, y: h.y });
        } else {
          k.spinT = 1.15;
          events.push({ type: 'spin', kart: k, x: h.x, y: h.y });
        }
        break;
      }
    }
  }
  return events;
}

// Boost pads (positions from track.js): any kart crossing one gets a short shove.
// A per-kart cooldown stops a pad re-triggering while the kart sits on it.
export function stepBoostPads(pads, racers, dt) {
  const events = [];
  for (const k of racers) {
    k.padCooldown = Math.max(0, (k.padCooldown || 0) - dt);
    if (k.padCooldown > 0 || k.spinT > 0) continue;
    for (const pad of pads) {
      if (Math.hypot(k.x - pad.x, k.y - pad.y) < 58) {
        k.boostT = Math.max(k.boostT, 0.85);
        k.padCooldown = 1.6;
        events.push({ type: 'dash', kart: k, x: pad.x, y: pad.y, pad: true });
        break;
      }
    }
  }
  return events;
}

// Fire a kart's held item. Returns an event for sound/particles, or null.
export function useItem(k, hazards) {
  if (!k.item || k.spinT > 0) return null;
  const item = k.item;
  k.item = null;
  if (item === 'dash') { k.boostT = 1.7; return { type: 'dash', kart: k }; }
  if (item === 'bubble') { k.shieldT = 9; return { type: 'bubble', kart: k }; }
  const x = k.x - Math.cos(k.angle) * 46, y = k.y - Math.sin(k.angle) * 46;
  hazards.push({ x, y, bornBy: k, age: 0 });
  return { type: 'peel', kart: k, x, y };
}
