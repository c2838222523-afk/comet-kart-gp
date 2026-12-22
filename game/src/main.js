// Comet Kart GP — race director. Owns the game state machine (title → countdown → racing
// → results), keyboard/mouse input, the follow camera, particles and lap bookkeeping.
// Track geometry lives in track.js, kart physics/AI in karts.js, items in items.js,
// drawing in render.js, synthesized sound in audio.js.

import { track, pointAt, BOOST_PADS } from './track.js';
import { makeRacers, stepKart, collideKarts, rankRacers, TOTAL_LAPS } from './karts.js';
import { makeItemBoxes, makeHazards, stepItems, stepBoostPads, useItem } from './items.js';
import { drawWorld, drawHud, drawCountdown, drawTitle, drawResults, VIEW_W, VIEW_H } from './render.js';
import { ensureAudio, toggleMute, sfx, setEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const keys = new Set();
let state;
let cam = { x: 0, y: 0, zoom: 1 };

function newRace() {
  const racers = makeRacers();
  state = {
    phase: 'title', // title | countdown | racing | results
    racers,
    boxes: makeItemBoxes(),
    hazards: makeHazards(),
    particles: [],
    standings: rankRacers(racers),
    raceTime: 0,
    countT: 3.6,
    lastCount: 4,
    banner: '',
    bannerT: 0,
    paused: false,
    time: 0,
    playerLapSeen: 1,
  };
  const player = racers[0];
  cam = { x: player.x, y: player.y, zoom: 0.92 };
  return state;
}
newRace();

const player = () => state.racers[0];

function startCountdown() {
  ensureAudio();
  state.phase = 'countdown';
  state.countT = 3.6;
  state.lastCount = 4;
}

function burst(x, y, colour, n = 16, speed = 190) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.8);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      r: 3 + Math.random() * 5, colour, life: 0.55 + Math.random() * 0.4, maxLife: 0.95,
    });
  }
}

function handleItemEvent(ev) {
  if (!ev) return;
  const mine = ev.kart.player;
  if (ev.type === 'pickup') { burst(ev.x, ev.y, '#ffd166', 18); if (mine) sfx.pickup(); }
  if (ev.type === 'dash') { if (mine) (ev.pad ? sfx.pad() : sfx.boost()); }
  if (ev.type === 'bubble') { if (mine) sfx.shield(); }
  if (ev.type === 'peel') { if (mine) sfx.drop(); }
  if (ev.type === 'spin') { burst(ev.x, ev.y, '#ffe45e', 20); if (mine) sfx.spin(); }
  if (ev.type === 'shieldPop') { burst(ev.x, ev.y, '#8ecae6', 22); if (mine) sfx.shield(); }
}

function readInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

function update(dt) {
  state.time += dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.92; p.vy *= 0.92;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  if (state.phase === 'countdown') {
    state.countT -= dt;
    const n = Math.ceil(state.countT - 0.6);
    if (n !== state.lastCount && n >= 0) { state.lastCount = n; sfx.countBeep(n === 0); }
    if (state.countT <= 0.6) {
      state.phase = 'racing';
      state.raceTime = 0;
      for (const k of state.racers) k.lapStart = 0;
      state.banner = 'GO!';
      state.bannerT = 1.1;
    }
    updateCamera(dt, 0.92);
    return;
  }
  if (state.phase !== 'racing' || state.paused) { setEngine(0, false); return; }

  state.raceTime += dt;
  const input = readInput();
  for (const k of state.racers) {
    const lapBefore = Math.floor(k.progress / track.length);
    stepKart(k, dt, input, state.raceTime);
    const lapAfter = Math.floor(k.progress / track.length);
    if (lapAfter > lapBefore && lapAfter >= 1) {
      k.lastLapTime = state.raceTime - k.lapStart;
      if (lapAfter >= 1) k.bestLap = Math.min(k.bestLap, k.lastLapTime);
      k.lapStart = state.raceTime;
      if (k.player && lapAfter < TOTAL_LAPS) {
        state.banner = lapAfter === TOTAL_LAPS - 1 ? 'FINAL LAP!' : `LAP ${lapAfter + 1}`;
        state.bannerT = 1.8;
        sfx.lap();
      }
    }
    if (!k.finished && k.progress >= TOTAL_LAPS * track.length) {
      k.finished = true;
      k.finishTime = state.raceTime;
      if (k.player) {
        state.phase = 'results';
        sfx.fanfare();
        setEngine(0, false);
        // Confetti over the finish line, in the player's colours and everyone else's.
        for (const colour of ['#e63946', '#ffd166', '#06d6a0', '#8ecae6', '#ef476f'])
          burst(k.x + (Math.random() - 0.5) * 160, k.y - 60 + (Math.random() - 0.5) * 80, colour, 26, 300);
      }
    }
    // Rivals use items on their own: dash on straights, bubble when threatened, peel when leading.
    if (!k.player && k.item && Math.random() < dt * 0.55) handleItemEvent(useItem(k, state.hazards));
    if (k.boostT > 0 && Math.random() < 0.75) {
      state.particles.push({
        x: k.x - Math.cos(k.angle) * 30, y: k.y - Math.sin(k.angle) * 30,
        vx: -Math.cos(k.angle) * 90 + (Math.random() - 0.5) * 60,
        vy: -Math.sin(k.angle) * 90 + (Math.random() - 0.5) * 60,
        r: 5 + Math.random() * 6, colour: Math.random() < 0.5 ? '#ff9f1c' : '#ffd166',
        life: 0.4, maxLife: 0.4,
      });
    }
  }
  collideKarts(state.racers, () => sfx.bump());
  for (const ev of stepItems(state.boxes, state.hazards, state.racers, dt)) handleItemEvent(ev);
  for (const ev of stepBoostPads(BOOST_PADS, state.racers, dt)) handleItemEvent(ev);
  // Tyre smoke while the player drifts, dust when running wide on the grass.
  const p = player();
  if ((p.drifting || p.offTrack) && Math.abs(p.speed) > 160 && Math.random() < 0.8) {
    state.particles.push({
      x: p.x - Math.cos(p.angle) * 22 + (Math.random() - 0.5) * 18,
      y: p.y - Math.sin(p.angle) * 22 + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 22,
      r: 6 + Math.random() * 8, colour: p.offTrack ? '#cbbf9f' : '#e9edc9',
      life: 0.55, maxLife: 0.55,
    });
  }
  state.standings = rankRacers(state.racers);
  setEngine(player().speed / 478, true);
  updateCamera(dt, 1.0);
}

function updateCamera(dt, zoom) {
  const p = player();
  const lookX = p.x + Math.cos(p.angle) * Math.min(120, Math.abs(p.speed) * 0.24);
  const lookY = p.y + Math.sin(p.angle) * Math.min(120, Math.abs(p.speed) * 0.24);
  const f = Math.min(1, dt * 4.2);
  cam.x += (lookX - cam.x) * f;
  cam.y += (lookY - cam.y) * f;
  cam.zoom += (zoom - cam.zoom) * Math.min(1, dt * 2);
}

function draw() {
  drawWorld(ctx, state, cam);
  if (state.phase === 'title') { drawHud(ctx, state); drawTitle(ctx, state, state.time); }
  else if (state.phase === 'countdown') { drawHud(ctx, state); drawCountdown(ctx, Math.max(0, Math.ceil(state.countT - 0.6))); }
  else if (state.phase === 'racing') {
    drawHud(ctx, state);
    if (state.paused) {
      ctx.fillStyle = 'rgba(10,20,14,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 56px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED — P to resume', VIEW_W / 2, VIEW_H / 2);
    }
  } else if (state.phase === 'results') { drawHud(ctx, state); drawResults(ctx, state); }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- input ---------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  ensureAudio();
  if (key === ' ' && state.phase === 'racing' && !e.repeat) handleItemEvent(useItem(player(), state.hazards));
  if (key === 'm' && !e.repeat) toggleMute();
  if (key === 'p' && state.phase === 'racing' && !e.repeat) state.paused = !state.paused;
  if (key === 'enter' && state.phase === 'title') startCountdown();
  if (key === 'r' && (state.phase === 'results' || state.phase === 'racing')) { newRace(); startCountdown(); }
  keys.add(key === ' ' ? 'space' : key);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase() === ' ' ? 'space' : e.key.toLowerCase()));

canvas.addEventListener('click', (e) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  if (state.phase === 'title' && Math.abs(x - VIEW_W / 2) < 190 && Math.abs(y - 560) < 52) { sfx.click(); startCountdown(); }
  else if (state.phase === 'results' && Math.abs(x - VIEW_W / 2) < 170 && y > 560 && y < 640) { sfx.click(); newRace(); startCountdown(); }
});

// Demo staging for screenshots / a quick look: ?shot=grid|race|final drops the field into
// that moment of a race (the game's own rendering, just a head start on the clock).
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  const place = (k, progress, lane, speed) => {
    const p = pointAt(progress, lane);
    k.x = p.x; k.y = p.y; k.angle = p.angle; k.speed = speed;
    k.progress = progress;
    k.lastS = ((progress % track.length) + track.length) % track.length;
    k.sampleHint = p.index;
    k.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(progress / track.length) + 1));
  };
  if (shot === 'grid') {
    state.phase = 'countdown';
    state.countT = 2.6; state.lastCount = 2;
    cam.zoom = 0.74;
    const p = player();
    cam.x = p.x + 60; cam.y = p.y - 70;
  } else if (shot === 'race') {
    state.phase = 'racing';
    state.raceTime = 24.2;
    const base = track.length * 1.21;
    state.racers.forEach((k, i) => place(k, base - i * 95 + (i % 2) * 40, [0, 46, -48, 30, -34, 52, -52, 18][i], 430 - i * 12));
    player().item = 'dash';
    player().bestLap = 17.4;
    cam.x = player().x; cam.y = player().y; cam.zoom = 1.0;
    state.standings = rankRacers(state.racers);
  } else if (shot === 'final') {
    state.phase = 'racing';
    state.raceTime = 47.5;
    const base = track.length * 3 - 260;
    state.racers.forEach((k, i) => place(k, base - i * 130, [0, 44, -46, 26, -30, 50, -50, 14][i], 455 - i * 14));
    player().item = 'bubble';
    player().shieldT = 6;
    player().bestLap = 16.9;
    cam.x = player().x + 90; cam.y = player().y; cam.zoom = 1.0;
    state.standings = rankRacers(state.racers);
  } else if (shot === 'results') {
    state.phase = 'results';
    state.raceTime = 52.4;
    const times = [52.4, 53.9, 55.2, 56.6, 58.1, 59.8, 61.3, 63.0];
    state.racers.forEach((k, i) => {
      place(k, track.length * 3 + 120 - i * 90, [0, 44, -46, 26, -30, 50, -50, 14][i], 300 - i * 16);
      k.finished = true;
      k.finishTime = times[i];
    });
    player().bestLap = 16.9;
    cam.x = player().x + 60; cam.y = player().y - 40; cam.zoom = 0.94;
    state.standings = rankRacers(state.racers);
    for (const colour of ['#e63946', '#ffd166', '#06d6a0', '#8ecae6'])
      burst(player().x + (Math.random() - 0.5) * 240, player().y - 90, colour, 24, 280);
  }
}
