// All drawing: the circuit from above, karts with drivers, item boxes, HUD, minimap and
// the title / countdown / results overlays. The camera follows the player; a soft vignette
// and speed lines sell the pace without any image assets.

import { track, scenery, BOOST_PADS, TRACK_HALF_WIDTH } from './track.js';
import { ITEMS } from './items.js';
import { TOTAL_LAPS } from './karts.js';

export const VIEW_W = 1280, VIEW_H = 720;

function pathThrough(ctx, pts) {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

function strokeLoop(ctx, width, style, dash = null) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  if (dash) ctx.setLineDash(dash);
  pathThrough(ctx, track.pts);
  ctx.stroke();
  ctx.restore();
}

export function drawWorld(ctx, state, cam) {
  const { racers, boxes, hazards, particles, time } = state;
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Grass with mowing stripes.
  ctx.fillStyle = '#79b657';
  ctx.fillRect(cam.x - 1100, cam.y - 700, 2200, 1400);
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  for (let x = Math.floor((cam.x - 1100) / 180) * 180; x < cam.x + 1100; x += 360)
    ctx.fillRect(x, cam.y - 700, 180, 1400);

  // Pond with a sandy rim.
  const pond = scenery.pond;
  ctx.fillStyle = '#e9d8a6';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 16, pond.ry + 14, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4cc9f0';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(pond.x - 30 + i * 34, pond.y - 16 + i * 18, 34 - i * 6, 12, 0.3, 0.2, Math.PI * 1.1);
    ctx.stroke();
  }

  for (const f of scenery.flowers) {
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }

  // Circuit: runoff apron, red/white kerbs, asphalt, centre dashes.
  strokeLoop(ctx, TRACK_HALF_WIDTH * 2 + 34, '#cbbf9f');
  strokeLoop(ctx, TRACK_HALF_WIDTH * 2 + 18, '#e63946');
  strokeLoop(ctx, TRACK_HALF_WIDTH * 2 + 18, '#f8f9fa', [46, 46]);
  strokeLoop(ctx, TRACK_HALF_WIDTH * 2, '#4a4e57');
  strokeLoop(ctx, TRACK_HALF_WIDTH * 2 - 10, '#565b66');
  strokeLoop(ctx, 5, 'rgba(255,255,255,0.5)', [34, 40]);

  drawStartLine(ctx);
  drawGrandstand(ctx, time);

  for (const t of scenery.tyres) {
    ctx.fillStyle = t.red ? '#d90429' : '#edf2f4';
    ctx.beginPath(); ctx.arc(t.x, t.y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2d42';
    ctx.beginPath(); ctx.arc(t.x, t.y, 7, 0, Math.PI * 2); ctx.fill();
  }
  for (const tree of scenery.trees) drawTree(ctx, tree);

  for (const pad of BOOST_PADS) drawBoostPad(ctx, pad, time);
  for (const h of hazards) drawPeel(ctx, h);
  for (const box of boxes) if (box.active) drawItemBox(ctx, box, time);
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Karts, slowest first so the leader draws on top in a pile-up.
  const ordered = [...racers].sort((a, b) => a.progress - b.progress);
  for (const k of ordered) drawKart(ctx, k, time);

  ctx.restore();
}

function drawStartLine(ctx) {
  const p = track.pts[0];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const rows = 2, cols = 8, cw = (TRACK_HALF_WIDTH * 2) / cols, ch = 15;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-ch + r * ch, -TRACK_HALF_WIDTH + c * cw, ch, cw);
    }
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 4; row++)
    for (const lane of [40, -40])
      ctx.strokeRect(-70 - row * 86 - 30, lane - 26, 60, 52);
  ctx.restore();
}

function drawGrandstand(ctx, time) {
  const { x, y } = scenery.stand;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-228, -52, 470, 128);
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(-240, -64, 470, 128);
  const crowd = ['#e63946', '#f1fa8c', '#457b9d', '#f4a261', '#2a9d8f', '#ffffff'];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 34; c++) {
      ctx.fillStyle = crowd[(r * 7 + c * 3) % crowd.length];
      const bob = Math.sin(time * 5 + c * 1.3 + r) * 2.2;
      ctx.beginPath(); ctx.arc(-222 + c * 13.4, -42 + r * 22 + bob, 5, 0, Math.PI * 2); ctx.fill();
    }
  ctx.fillStyle = '#264653';
  ctx.fillRect(-252, -86, 494, 26);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ COMET KART GP ★', -5, -67);
  ctx.restore();
}

function drawTree(ctx, tree) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(tree.x + 7, tree.y + 9, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  const greens = ['#2d6a4f', '#40916c', '#1b4332'];
  ctx.fillStyle = greens[Math.floor(tree.tone * 3) % 3];
  ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.32, tree.y - tree.r * 0.34, tree.r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6f4e37';
  ctx.beginPath(); ctx.arc(tree.x, tree.y, 4.5, 0, Math.PI * 2); ctx.fill();
}

// A boost pad: glowing chevrons pointing the way of travel, pulsing in sequence.
function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  ctx.fillStyle = 'rgba(20,33,61,0.55)';
  roundRect(ctx, -52, -56, 104, 112, 12); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const glow = 0.45 + 0.55 * Math.max(0, Math.sin(time * 6 - i * 1.1));
    ctx.strokeStyle = `rgba(255,183,3,${glow})`;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-34 + i * 30, -38);
    ctx.lineTo(-8 + i * 30, 0);
    ctx.lineTo(-34 + i * 30, 38);
    ctx.stroke();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.4 + box.phase) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(time * 2.2 + box.phase) * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-19, 14 - bob, 38, 8);
  const grad = ctx.createLinearGradient(-20, -20, 20, 20);
  grad.addColorStop(0, '#ffe45e'); grad.addColorStop(0.5, '#ff9f1c'); grad.addColorStop(1, '#ff6d00');
  ctx.fillStyle = grad;
  roundRect(ctx, -20, -20, 40, 40, 9); ctx.fill();
  ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 3;
  roundRect(ctx, -20, -20, 40, 40, 9); ctx.stroke();
  ctx.fillStyle = '#7f4f24';
  ctx.font = 'bold 27px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawPeel(ctx, h) {
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.age * 0.4);
  ctx.fillStyle = '#ffe45e';
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.rotate((i / 4) * Math.PI * 2);
    ctx.beginPath(); ctx.ellipse(11, 0, 13, 5.5, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#e0aa3e';
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawKart(ctx, k, time) {
  ctx.save();
  ctx.translate(k.x, k.y);
  // Shadow + boost flames under the body.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 6, 30, 19, k.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);
  if (k.boostT > 0) {
    const flick = 26 + Math.sin(time * 42 + k.x) * 9;
    const flame = ctx.createLinearGradient(-24, 0, -24 - flick - 26, 0);
    flame.addColorStop(0, '#fff3b0'); flame.addColorStop(0.45, '#ff9f1c'); flame.addColorStop(1, 'rgba(230,57,70,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-22, -9); ctx.lineTo(-24 - flick - 26, 0); ctx.lineTo(-22, 9);
    ctx.closePath(); ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#1d1d22';
  for (const [wx, wy] of [[17, -19], [17, 13], [-19, -20], [-19, 14]])
    roundRect(ctx, wx, wy, 15, 8, 3), ctx.fill();
  // Body: nose cone, side pods, seat, rear wing.
  ctx.fillStyle = k.body;
  roundRect(ctx, -24, -15, 52, 30, 11); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(26, -9); ctx.lineTo(42, 0); ctx.lineTo(26, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -6, -15, 10, 30, 4); ctx.fill(); // racing stripe
  ctx.fillStyle = '#22223b';
  roundRect(ctx, -27, -19, 9, 38, 3); ctx.fill(); // rear wing
  roundRect(ctx, -17, -11, 22, 22, 6); ctx.fill(); // seat
  // Driver: suit shoulders and helmet with visor.
  ctx.fillStyle = k.suit;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.body;
  ctx.beginPath(); ctx.arc(-3, 0, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(-6, -3, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14213d';
  roundRect(ctx, 2, -6, 5, 12, 2.5); ctx.fill(); // visor
  ctx.restore();

  if (k.shieldT > 0) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.strokeStyle = 'rgba(142,202,230,0.9)';
    ctx.fillStyle = 'rgba(142,202,230,0.20)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(time * 6) * 2.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(-13, -14, 11, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
  }
  // Name tag + player marker.
  ctx.save();
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  const label = k.player ? '▼ YOU' : k.name;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = k.player ? 'rgba(230,57,70,0.92)' : 'rgba(20,33,61,0.66)';
  roundRect(ctx, k.x - w / 2, k.y - 52, w, 19, 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(label, k.x, k.y - 38);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const fmtTime = (t) => {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};

export function drawHud(ctx, state) {
  const player = state.racers.find((k) => k.player);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Speed lines streaking past the edges while boosting.
  if (player.boostT > 0 && state.phase === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? 0 : VIEW_W;
      const y = ((i * 173 + state.time * 1400) % VIEW_H);
      const len = 60 + (i % 4) * 26;
      ctx.beginPath();
      ctx.moveTo(side, y);
      ctx.lineTo(side + (side === 0 ? len : -len), y + 14);
      ctx.stroke();
    }
  }

  // Top-left: lap counter + race clock (the lap counter the brief asks to see).
  panel(ctx, 18, 16, 252, 86);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 36, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillText(`${player.lap}/${TOTAL_LAPS}`, 36, 90);
  ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe6cf';
  ctx.fillText(fmtTime(state.raceTime), 168, 62);
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText(`best ${fmtTime(player.bestLap)}`, 168, 84);

  // Top-right: position + speed.
  panel(ctx, VIEW_W - 270, 16, 252, 86);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('POSITION', VIEW_W - 36, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillText(`${player.place}${ordinal(player.place)}`, VIEW_W - 150, 90);
  ctx.font = 'bold 30px "Trebuchet MS", sans-serif';
  ctx.fillText(`${Math.round(Math.abs(player.speed) * 0.42)}`, VIEW_W - 70, 84);
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe6cf';
  ctx.fillText('km/h', VIEW_W - 36, 84);

  drawMinimap(ctx, state);
  drawItemSlot(ctx, player);
  drawStandings(ctx, state);

  if (state.banner && state.bannerT > 0) {
    ctx.globalAlpha = Math.min(1, state.bannerT);
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(20,33,61,0.85)';
    ctx.strokeText(state.banner, VIEW_W / 2, 150);
    ctx.fillStyle = '#ffd166';
    ctx.fillText(state.banner, VIEW_W / 2, 150);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function ordinal(n) { return ['st', 'nd', 'rd'][n - 1] || 'th'; }

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,27,19,0.78)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawMinimap(ctx, state) {
  const w = 232, h = 168, x = VIEW_W - w - 18, y = VIEW_H - h - 18;
  panel(ctx, x, y, w, h);
  const sx = (v) => x + 16 + ((v + 1150) / 2300) * (w - 32);
  const sy = (v) => y + 14 + ((v + 560) / 1420) * (h - 28);
  ctx.strokeStyle = '#e9edc9';
  ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(sx(p.x), sy(p.y)) : ctx.lineTo(sx(p.x), sy(p.y))));
  ctx.closePath(); ctx.stroke();
  for (const k of state.racers) {
    ctx.fillStyle = k.player ? '#e63946' : k.body;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = k.player ? 2.4 : 1.2;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.player ? 6.5 : 4.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawItemSlot(ctx, player) {
  const x = 18, y = VIEW_H - 118, w = 252, h = 100;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  ctx.fillText('ITEM  [SPACE]', x + 16, y + 28);
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.colour;
    ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
    ctx.fillText(item.icon, x + 16, y + 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px "Trebuchet MS", sans-serif';
    ctx.fillText(item.label, x + 62, y + 70);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '17px "Trebuchet MS", sans-serif';
    ctx.fillText('drive through a ? box', x + 16, y + 68);
  }
  // Drift charge: fills while sliding, flashes gold when the mini-boost is ready.
  const charge = Math.min(1, (player.driftT || 0) / 0.75);
  if (charge > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x + 16, y + h - 18, w - 32, 9, 4); ctx.fill();
    ctx.fillStyle = charge >= 1 ? '#ffd166' : '#8ecae6';
    roundRect(ctx, x + 16, y + h - 18, (w - 32) * charge, 9, 4); ctx.fill();
  }
}

function drawStandings(ctx, state) {
  const x = 18, y = 116, w = 196, rowH = 24;
  panel(ctx, x, y, w, rowH * 8 + 16);
  ctx.textAlign = 'left';
  ctx.font = 'bold 14.5px "Trebuchet MS", sans-serif';
  state.standings.forEach((k, i) => {
    const ry = y + 26 + i * rowH;
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.arc(x + 18, ry - 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = k.player ? '#ffd166' : '#ffffff';
    ctx.fillText(`${i + 1}. ${k.name}`, x + 32, ry);
    if (k.finished) {
      ctx.fillStyle = '#cfe6cf';
      ctx.textAlign = 'right';
      ctx.fillText(fmtTime(k.finishTime), x + w - 10, ry);
      ctx.textAlign = 'left';
    }
  });
}

export function drawCountdown(ctx, n) {
  ctx.save();
  ctx.textAlign = 'center';
  // Start lights on their gantry housing.
  ctx.fillStyle = 'rgba(16,27,19,0.92)';
  roundRect(ctx, VIEW_W / 2 - 152, 148, 304, 84, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 3;
  roundRect(ctx, VIEW_W / 2 - 152, 148, 304, 84, 20); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const lit = n === 0 || 3 - n > i;
    ctx.fillStyle = '#0b120d';
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 90 + i * 90, 190, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = n === 0 ? '#06d6a0' : lit ? '#e63946' : '#3a3f4a';
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 90 + i * 90, 190, 24, 0, Math.PI * 2); ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 98 + i * 90, 181, 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.font = 'bold 96px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 11; ctx.strokeStyle = 'rgba(20,33,61,0.9)';
  const text = n === 0 ? 'GO!' : String(n);
  ctx.strokeText(text, VIEW_W / 2, 338);
  ctx.fillStyle = n === 0 ? '#06d6a0' : '#ffd166';
  ctx.fillText(text, VIEW_W / 2, 338);
  ctx.restore();
}

export function drawTitle(ctx, state, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,14,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(20,33,61,0.92)';
  ctx.strokeText('COMET KART GP', VIEW_W / 2, 210);
  const grad = ctx.createLinearGradient(0, 130, 0, 220);
  grad.addColorStop(0, '#ffe45e'); grad.addColorStop(1, '#ff6d00');
  ctx.fillStyle = grad;
  ctx.fillText('COMET KART GP', VIEW_W / 2, 210);
  ctx.font = 'bold 25px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('8 karts · 3 laps · one very smug trophy', VIEW_W / 2, 258);
  ctx.font = '20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e9edc9';
  ctx.fillText('WASD / arrows to drive · Space uses your item · Shift drifts', VIEW_W / 2, 302);
  ctx.fillText('Grab ? boxes for a Comet Dash, Bubble Aegis or Peel Slick', VIEW_W / 2, 334);
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 560);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63946';
  roundRect(ctx, -170, -36, 340, 72, 36); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
  roundRect(ctx, -170, -36, 340, 72, 36); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px "Trebuchet MS", sans-serif';
  ctx.fillText('🏁  START RACE', 0, 12);
  ctx.restore();
  ctx.restore();
}

export function drawResults(ctx, state) {
  const player = state.racers.find((k) => k.player);
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = VIEW_W / 2 - 300, y = 84, w = 600, h = 470;
  ctx.fillStyle = 'rgba(16,27,19,0.94)';
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 20); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 46px "Trebuchet MS", sans-serif';
  ctx.fillText(player.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${player.place}${ordinal(player.place)}`, VIEW_W / 2, y + 64);
  ctx.font = '19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e9edc9';
  ctx.fillText(`your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)}`, VIEW_W / 2, y + 98);
  ctx.textAlign = 'left';
  state.standings.forEach((k, i) => {
    const ry = y + 148 + i * 38;
    if (k.player) {
      ctx.fillStyle = 'rgba(230,57,70,0.35)';
      roundRect(ctx, x + 26, ry - 27, w - 52, 34, 9); ctx.fill();
    }
    ctx.fillStyle = k.body;
    ctx.beginPath(); ctx.arc(x + 62, ry - 8, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
    ctx.fillText(`${i + 1}.  ${k.name}`, x + 86, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfe6cf';
    ctx.fillText(k.finished ? fmtTime(k.finishTime) : 'still racing…', x + w - 44, ry);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e63946';
  roundRect(ctx, VIEW_W / 2 - 150, y + h - 66, 300, 50, 25); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
  ctx.fillText('RACE AGAIN  (R)', VIEW_W / 2, y + h - 33);
  ctx.restore();
}
