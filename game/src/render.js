// Renderer: everything the eye sees. One canvas, 1280x720: the whole circuit on the left
// (x 0..960, so the track is recognisable at a glance) and a dense HUD panel on the right
// (x 960..1280). Draws the track ribbon, the six cars by silhouette, particles, the side
// panel (standings, lap, speed, minimap, credits, tyres, nitro, objective) and every screen:
// title (track + car pick), garage, countdown, race, results and pause.
import {
  CAR, FONT, LAPS, PALETTE, PAYOUT, PLAYER_CARS, RIVALS, TRACKS, UPGRADES, VIEW,
} from './config.js';

const TRACK_X0 = 0;
const PANEL_X = VIEW.panelX;

/** Race time as M:SS.t */
export function formatRaceTime(seconds) {
  const s = Math.max(0, seconds || 0);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`;
}

function kmh(speed) {
  return Math.round(speed * 0.55);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 600} ${size}px ${FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let buttons = [];

  /** Trace the centerline as a closed path. */
  function traceCenterline(track) {
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
  }

  function drawGround(track) {
    const theme = track.def.theme;
    ctx.fillStyle = theme.ground;
    ctx.fillRect(TRACK_X0, 0, VIEW.trackWidth, VIEW.height);
    // Soft ground patches for depth.
    ctx.fillStyle = theme.groundDark;
    for (let i = 0; i < 14; i += 1) {
      const d = track.decor[i % track.decor.length];
      if (!d) break;
      ctx.beginPath();
      ctx.ellipse(d.x + 40, d.y - 30, 90, 46, (i * 0.7) % 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Decor: trees, rocks, lamps.
    for (const d of track.decor) {
      if (d.kind === 'tree') {
        ctx.fillStyle = track.def.theme.decor;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'rock') {
        ctx.fillStyle = '#8a8f98';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (track.def.theme.night) {
        ctx.fillStyle = '#ffe9a8';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 233, 168, 0.18)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawTrackSurface(track) {
    const theme = track.def.theme;
    const w = track.def.width;
    // Red/white curbs ringing the asphalt.
    ctx.lineJoin = 'round';
    ctx.setLineDash([16, 16]);
    ctx.lineDashOffset = 0;
    ctx.strokeStyle = theme.curbB;
    ctx.lineWidth = w + 12;
    traceCenterline(track);
    ctx.stroke();
    ctx.lineDashOffset = 16;
    ctx.strokeStyle = theme.curbA;
    traceCenterline(track);
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt with a darker edge.
    ctx.strokeStyle = theme.asphaltEdge;
    ctx.lineWidth = w + 2;
    traceCenterline(track);
    ctx.stroke();
    ctx.strokeStyle = theme.asphalt;
    ctx.lineWidth = w;
    traceCenterline(track);
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 26]);
    traceCenterline(track);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawStartLine(track) {
    const [sx, sy] = track.start;
    const angle = track.startAngle;
    const w = track.def.width;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    const cell = w / 8;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f5f0dc' : '#14161c';
        ctx.fillRect(-7 + row * 7, -w / 2 + col * cell, 7, cell);
      }
    }
    ctx.restore();
  }

  function drawPitBox(track) {
    const pit = track.pit;
    ctx.fillStyle = '#20242e';
    ctx.fillRect(pit.x, pit.y, pit.w, pit.h);
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 2;
    ctx.strokeRect(pit.x, pit.y, pit.w, pit.h);
    text(ctx, 'PIT — FRESH TYRES', pit.cx, pit.cy + 5, 13, '#ffb020', 'center', 700);
  }

  function drawNitroCans(track) {
    for (const can of track.cans) {
      if (can.taken) continue;
      ctx.fillStyle = 'rgba(255, 176, 32, 0.25)';
      ctx.beginPath();
      ctx.arc(can.x, can.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.arc(can.x, can.y, 9, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, 'N', can.x, can.y + 4, 11, '#14161c', 'center', 800);
    }
  }

  /** One car, by silhouette: f1 (long nose + wings), gt (rounded + spoiler), coupe (sleek), truck (cab + cargo), open (open-wheeler). */
  function drawCarBody(car) {
    const spec = car.spec;
    const L = CAR.length;
    const W = CAR.width;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = spec.dark;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.5;
    if (spec.body === 'f1') {
      ctx.fillStyle = '#16181d';
      [[-L / 2 + 3, -W / 2 - 2], [-L / 2 + 3, W / 2 - 2], [L / 2 - 6, -W / 2 - 2], [L / 2 - 6, W / 2 - 2]].forEach(([x, y]) => {
        ctx.fillRect(x, y, 7, 6);
      });
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 10, -4);
      ctx.lineTo(-L / 2 + 6, -6);
      ctx.lineTo(-L / 2, -6);
      ctx.lineTo(-L / 2, 6);
      ctx.lineTo(-L / 2 + 6, 6);
      ctx.lineTo(L / 2 - 10, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.dark;
      ctx.fillRect(-L / 2 - 2, -W / 2 - 3, 4, W + 6);
      ctx.fillStyle = '#dfe6ee';
      ctx.fillRect(2, -3, 8, 6);
    } else if (spec.body === 'truck') {
      ctx.fillStyle = spec.color;
      roundRect(ctx, -L / 2, -W / 2, L * 0.62, W, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.dark;
      roundRect(ctx, L * 0.12, -W / 2 + 1, L * 0.34, W - 2, 3);
      ctx.fill();
      ctx.fillStyle = '#bfe3ff';
      ctx.fillRect(L * 0.12, -W / 2 + 3, 5, W - 6);
    } else if (spec.body === 'coupe') {
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 6, -W / 2 + 1);
      ctx.lineTo(-L / 2 + 4, -W / 2 + 1);
      ctx.quadraticCurveTo(-L / 2 - 2, 0, -L / 2 + 4, W / 2 - 1);
      ctx.lineTo(L / 2 - 6, W / 2 - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10131a';
      ctx.beginPath();
      ctx.moveTo(2, -W / 2 + 4);
      ctx.lineTo(8, -W / 2 + 4);
      ctx.lineTo(6, W / 2 - 4);
      ctx.lineTo(0, W / 2 - 4);
      ctx.closePath();
      ctx.fill();
    } else if (spec.body === 'open') {
      ctx.fillStyle = '#16181d';
      [[-L / 2 + 4, -W / 2 - 2], [-L / 2 + 4, W / 2 - 2], [L / 2 - 7, -W / 2 - 2], [L / 2 - 7, W / 2 - 2]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x + 3, y + 3, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.moveTo(L / 2, 0);
      ctx.lineTo(L / 2 - 8, -5);
      ctx.lineTo(-L / 2 + 8, -6);
      ctx.lineTo(-L / 2, -5);
      ctx.lineTo(-L / 2, 5);
      ctx.lineTo(-L / 2 + 8, 6);
      ctx.lineTo(L / 2 - 8, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dfe6ee';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // gt: rounded body + cabin + spoiler.
      ctx.fillStyle = spec.color;
      roundRect(ctx, -L / 2, -W / 2, L, W, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = spec.dark;
      ctx.fillRect(-L / 2 - 2, -W / 2 - 2, 4, W + 4);
      ctx.fillStyle = '#10131a';
      roundRect(ctx, -2, -W / 2 + 3, 12, W - 6, 3);
      ctx.fill();
      ctx.fillStyle = '#bfe3ff';
      ctx.fillRect(8, -W / 2 + 4, 3, W - 8);
    }
    // Number + headlights.
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(spec.number || ''), -2, 3);
    ctx.restore();
    if (car.spec.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 30);
      ctx.lineTo(car.x - 6, car.y - 40);
      ctx.lineTo(car.x + 6, car.y - 40);
      ctx.closePath();
      ctx.fill();
      text(ctx, 'YOU', car.x, car.y - 44, 11, '#ffffff', 'center', 800);
    }
    if (car.spec.isPlayer && car.slipstream) {
      text(ctx, 'SLIPSTREAM', car.x, car.y - 30, 11, '#4fc3f7', 'center', 800);
    }
  }

  function drawCars(state) {
    // Back markers first, leader last so the leader sits on top.
    const order = [...state.cars].sort((a, b) => a.place - b.place);
    for (const car of order) drawCarBody(car);
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(210, 210, 205, ${0.55 * alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 214, 64, ${alpha})`;
        ctx.fillRect(p.x - 2, p.y - 1, 4, 2);
      } else if (p.kind === 'speed') {
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (p.vx / 500) * p.size, p.y + (p.vy / 500) * p.size);
        ctx.stroke();
      }
    }
  }

  function drawMinimap(state, x, y, w, h) {
    const track = state.track;
    const mm = track.minimap;
    const scale = Math.min(w / (mm.maxX - mm.minX), h / (mm.maxY - mm.minY));
    const ox = x + (w - (mm.maxX - mm.minX) * scale) / 2;
    const oy = y + (h - (mm.maxY - mm.minY) * scale) / 2;
    const px = (tx) => ox + (tx - mm.minX) * scale;
    const py = (ty) => oy + (ty - mm.minY) * scale;
    ctx.strokeStyle = '#5a6474';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(px(p[0]), py(p[1]));
      else ctx.lineTo(px(p[0]), py(p[1]));
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    track.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(px(p[0]), py(p[1]));
      else ctx.lineTo(px(p[0]), py(p[1]));
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.spec.isPlayer ? '#ffffff' : car.spec.color;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.spec.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.spec.isPlayer) {
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px(car.x), py(car.y), 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function bar(x, y, w, h, ratio, color, bg) {
    ctx.fillStyle = bg || '#2a3140';
    roundRect(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = color;
    const rw = Math.max(0, Math.min(1, ratio)) * w;
    if (rw > 0) {
      roundRect(ctx, x, y, rw, h, 4);
      ctx.fill();
    }
  }

  function drawSidePanel(state) {
    const player = state.cars[0];
    const trackDef = TRACKS[state.trackIndex];
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(PANEL_X, 0, VIEW.panelWidth, VIEW.height);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(PANEL_X, 0, 2, VIEW.height);
    let y = 26;
    text(ctx, 'EMBER COAST GP', PANEL_X + 18, y, 17, PALETTE.accent, 'left', 800);
    y += 22;
    text(ctx, `${trackDef.name}  ·  ${trackDef.difficulty}`, PANEL_X + 18, y, 13, PALETTE.panelMuted);
    y += 30;
    // Position + lap + time.
    text(ctx, `P${player.place} / 6`, PANEL_X + 18, y + 8, 34, '#ffffff', 'left', 800);
    text(ctx, `LAP ${Math.min(player.lapsDone + 1, LAPS)} / ${LAPS}`, PANEL_X + 150, y + 8, 22, PALETTE.panelText, 'left', 800);
    y += 34;
    text(ctx, `TIME ${formatRaceTime(state.raceTime)}`, PANEL_X + 18, y, 14, PALETTE.panelMuted);
    text(ctx, `BEST ${state.fastestLap ? formatRaceTime(state.fastestLap.time) : '--:--.-'}`, PANEL_X + 170, y, 14, PALETTE.panelMuted);
    y += 26;
    // Speed.
    text(ctx, `${kmh(player.speed)}`, PANEL_X + 18, y + 26, 44, '#ffffff', 'left', 800);
    text(ctx, 'km/h', PANEL_X + 118, y + 26, 16, PALETTE.panelMuted);
    text(ctx, player.nitroOn ? 'NITRO!' : player.drifting ? 'DRIFT!' : player.slipstream ? 'SLIPSTREAM' : player.offTrack ? 'OFF TRACK' : 'RACING', PANEL_X + 200, y + 26, 13, player.nitroOn ? '#ffb020' : player.slipstream ? PALETTE.info : '#ffffff', 'left', 800);
    y += 40;
    // Nitro + tyres.
    text(ctx, 'NITRO', PANEL_X + 18, y, 12, PALETTE.panelMuted, 'left', 700);
    bar(PANEL_X + 90, y - 10, 200, 12, player.nitro / 100, '#ffb020');
    y += 24;
    const wear = player.tireWear / 100;
    text(ctx, 'TYRES', PANEL_X + 18, y, 12, PALETTE.panelMuted, 'left', 700);
    bar(PANEL_X + 90, y - 10, 170, 12, 1 - wear, wear > 0.75 ? '#ff5a4e' : wear > 0.5 ? '#ffb020' : '#43d17c');
    text(ctx, wear > 0.75 ? 'WORN — PIT!' : `${Math.round(100 - player.tireWear)}%`, PANEL_X + 296, y, 11, wear > 0.75 ? '#ff5a4e' : PALETTE.panelMuted, 'right', 700);
    y += 28;
    // Standings.
    text(ctx, 'STANDINGS', PANEL_X + 18, y, 12, PALETTE.panelMuted, 'left', 800);
    y += 18;
    const order = state.results ? state.results.order : [...state.cars].sort((a, b) => a.place - b.place);
    order.forEach((car, i) => {
      const isPlayer = car.spec ? car.spec.isPlayer : String(car.name).startsWith('You');
      const rowY = y + i * 24;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255, 176, 32, 0.14)';
        roundRect(ctx, PANEL_X + 10, rowY - 14, VIEW.panelWidth - 20, 22, 4);
        ctx.fill();
      }
      ctx.fillStyle = car.color || (car.spec && car.spec.color);
      ctx.fillRect(PANEL_X + 18, rowY - 11, 10, 10);
      const label = car.name || `${car.spec.name}${car.spec.isPlayer ? '' : ` (${car.spec.team})`}`;
      text(ctx, `${i + 1}. ${label}`, PANEL_X + 34, rowY, 13, isPlayer ? '#ffffff' : PALETTE.panelText, 'left', isPlayer ? 800 : 500);
      const prog = car.progress !== undefined ? Math.min(1, (car.lapsDone + (car.progress - car.lapsDone)) / LAPS) : 1;
      bar(PANEL_X + 232, rowY - 10, 58, 8, prog, '#4fc3f7');
    });
    y += 6 * 24 + 10;
    // Minimap.
    text(ctx, 'TRACK MAP', PANEL_X + 18, y, 12, PALETTE.panelMuted, 'left', 800);
    y += 10;
    drawMinimap(state, PANEL_X + 18, y, 284, 118);
    y += 140;
    // Credits + economy.
    text(ctx, `CREDITS  ${state.credits.toLocaleString('en-US')}`, PANEL_X + 18, y, 15, '#ffb020', 'left', 800);
    y += 20;
    text(ctx, `Session: +${state.sessionGross} earned  −${state.sessionSpent} spent  = net ${state.sessionGross - state.sessionSpent}`, PANEL_X + 18, y, 11, PALETTE.panelMuted);
    y += 26;
    // Objective.
    const next = TRACKS[state.trackIndex + 1];
    text(ctx, next ? `OBJECTIVE  Top 3 unlocks ${next.name}` : 'OBJECTIVE  Defend the championship!', PANEL_X + 18, y, 12, PALETTE.good, 'left', 700);
    y += 24;
    // Barks.
    for (const bark of state.barks.slice(0, 2)) {
      text(ctx, bark.text, PANEL_X + 18, y, 12, '#d8c9f5', 'left', 500);
      y += 18;
    }
    // Legend.
    text(ctx, '↑ throttle · Space drift · Shift nitro · P pause', PANEL_X + 18, VIEW.height - 12, 11, PALETTE.panelMuted);
  }

  function drawMessage(state) {
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
      const w = ctx.measureText(state.message).width + 44;
      roundRect(ctx, (VIEW.trackWidth - w) / 2 - 10, 96, w + 20, 44, 8);
      ctx.fill();
      text(ctx, state.message, VIEW.trackWidth / 2, 126, 22, '#ffffff', 'center', 800);
    }
  }

  function drawCountdown(state) {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    text(ctx, TRACKS[state.trackIndex].name.toUpperCase(), VIEW.trackWidth / 2, 180, 40, '#ffffff', 'center', 800);
    text(ctx, TRACKS[state.trackIndex].tagline, VIEW.trackWidth / 2, 214, 18, '#cfd6df', 'center');
    for (let i = 0; i < 3; i += 1) {
      const lit = state.countdownLight >= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : '#3a4152';
      ctx.beginPath();
      ctx.arc(VIEW.trackWidth / 2 - 110 + i * 110, 320, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, 'GET READY — LIGHTS OUT SOON', VIEW.trackWidth / 2, 420, 18, '#ffb020', 'center', 800);
    text(ctx, 'Hold ↑ to launch. Brake early for the first corner.', VIEW.trackWidth / 2, 448, 15, '#cfd6df', 'center');
  }

  function drawTitle(state) {
    const trackDef = TRACKS[state.trackIndex];
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    drawGround(state.track);
    drawTrackSurface(state.track);
    drawStartLine(state.track);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    text(ctx, 'EMBER COAST', VIEW.trackWidth / 2, 132, 64, '#ffb020', 'center', 800);
    text(ctx, 'GRAND PRIX', VIEW.trackWidth / 2, 196, 64, '#ffffff', 'center', 800);
    text(ctx, 'Five coastal circuits. Five loud rivals. One championship.', VIEW.trackWidth / 2, 236, 18, '#e8ecf1', 'center');
    // Track cards.
    const cardW = 164;
    const gap = 12;
    const totalW = 5 * cardW + 4 * gap;
    let x = (VIEW.trackWidth - totalW) / 2;
    TRACKS.forEach((t, i) => {
      const locked = !state.unlocked[i];
      const selected = i === state.trackIndex;
      ctx.fillStyle = selected ? 'rgba(255, 176, 32, 0.92)' : 'rgba(23, 28, 38, 0.92)';
      roundRect(ctx, x, 280, cardW, 108, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffffff' : '#2a3140';
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, 280, cardW, 108, 10);
      ctx.stroke();
      const ink = selected ? '#14161c' : '#eef1f5';
      const sub = selected ? '#3a3f4a' : '#9aa3b2';
      text(ctx, locked ? `LOCKED: ${t.name}` : t.name, x + 12, 308, 14, ink, 'left', 800);
      text(ctx, t.tagline, x + 12, 330, 11, sub);
      text(ctx, `${t.difficulty} · ${t.length}`, x + 12, 352, 11, sub);
      text(ctx, locked ? 'Finish top 3 to unlock' : i === state.trackIndex ? 'SELECTED' : 'Click to select', x + 12, 374, 11, locked ? '#ff8a7a' : sub, 'left', 700);
      buttons.push({ id: `track-${i}`, x, y: 280, w: cardW, h: 108 });
      x += cardW + gap;
    });
    // Car cards.
    const carW = 280;
    const carTotal = 3 * carW + 2 * gap;
    x = (VIEW.trackWidth - carTotal) / 2;
    PLAYER_CARS.forEach((c, i) => {
      const selected = i === state.carIndex;
      ctx.fillStyle = selected ? c.color : 'rgba(23, 28, 38, 0.92)';
      roundRect(ctx, x, 412, carW, 84, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffffff' : '#2a3140';
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, 412, carW, 84, 10);
      ctx.stroke();
      const ink = selected ? '#ffffff' : '#eef1f5';
      text(ctx, c.name, x + 16, 440, 17, ink, 'left', 800);
      text(ctx, c.desc, x + 16, 462, 12, selected ? 'rgba(255,255,255,0.85)' : '#9aa3b2');
      text(ctx, `Top ${kmh(c.topSpeed)} km/h · Grip ${c.grip.toFixed(2)} · Steer ${c.steer.toFixed(2)}`, x + 16, 484, 12, selected ? '#ffffff' : '#cfd6df', 'left', 700);
      buttons.push({ id: `car-${i}`, x, y: 412, w: carW, h: 84 });
      x += carW + gap;
    });
    // Race button.
    ctx.fillStyle = '#ffb020';
    roundRect(ctx, VIEW.trackWidth / 2 - 130, 528, 260, 56, 12);
    ctx.fill();
    text(ctx, '▶  RACE', VIEW.trackWidth / 2, 565, 24, '#14161c', 'center', 800);
    buttons.push({ id: 'race', x: VIEW.trackWidth / 2 - 130, y: 528, w: 260, h: 56 });
    text(ctx, `Credits: ${state.credits.toLocaleString('en-US')}   ·   Garage: E${state.upgrades.engine} T${state.upgrades.tires} N${state.upgrades.nitro}   ·   Click GARAGE in the panel to tune your car`, VIEW.trackWidth / 2, 616, 13, '#9aa3b2', 'center');
    text(ctx, 'Keyboard: ↑ throttle · ↓ brake/reverse · ← → steer · Space drift · Shift nitro · P pause · Mouse: click menus', VIEW.trackWidth / 2, 640, 13, '#9aa3b2', 'center');
  }

  function drawGarage(state) {
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    text(ctx, 'GARAGE — TUNE YOUR CAR', 40, 64, 32, '#ffffff', 'left', 800);
    text(ctx, `Credits: ${state.credits.toLocaleString('en-US')}    Session: +${state.sessionGross} earned  −${state.sessionSpent} spent  = net ${state.sessionGross - state.sessionSpent}`, 40, 92, 15, '#ffb020', 'left', 700);
    const rows = [
      { kind: 'engine', label: 'ENGINE', levels: UPGRADES.engine, stat: (l) => `Top speed ×${l.topSpeed} · Accel ×${l.accel}` },
      { kind: 'tires', label: 'TYRES', levels: UPGRADES.tires, stat: (l) => `Grip ×${l.grip}` },
      { kind: 'nitro', label: 'NITRO', levels: UPGRADES.nitro, stat: (l) => `Capacity ×${l.capacity}` },
    ];
    let y = 130;
    for (const row of rows) {
      const level = state.upgrades[row.kind];
      const next = row.levels[level] || null;
      ctx.fillStyle = 'rgba(23, 28, 38, 0.95)';
      roundRect(ctx, 40, y, 880, 110, 10);
      ctx.fill();
      ctx.strokeStyle = '#2a3140';
      ctx.lineWidth = 1;
      roundRect(ctx, 40, y, 880, 110, 10);
      ctx.stroke();
      text(ctx, row.label, 64, y + 34, 20, '#ffffff', 'left', 800);
      text(ctx, level === 0 ? 'Stock' : row.levels[level - 1].name, 64, y + 60, 14, '#9aa3b2');
      // Level pips.
      for (let i = 0; i < row.levels.length; i += 1) {
        ctx.fillStyle = i < level ? '#ffb020' : '#2a3140';
        ctx.beginPath();
        ctx.arc(64 + i * 26, y + 88, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (next) {
        text(ctx, `NEXT: ${next.name} — ${row.stat(next)}`, 300, y + 34, 15, '#eef1f5', 'left', 700);
        const afford = state.credits >= next.cost;
        ctx.fillStyle = afford ? '#43d17c' : '#3a4152';
        roundRect(ctx, 700, y + 22, 190, 52, 10);
        ctx.fill();
        text(ctx, `BUY  ${next.cost} cr`, 795, y + 55, 17, afford ? '#10131a' : '#9aa3b2', 'center', 800);
        buttons.push({ id: `buy-${row.kind}`, x: 700, y: y + 22, w: 190, h: 52 });
      } else {
        text(ctx, 'MAXED OUT', 300, y + 34, 15, '#43d17c', 'left', 800);
      }
      y += 128;
    }
    // Car preview strip.
    text(ctx, 'YOUR STABLE', 40, y + 6, 15, '#9aa3b2', 'left', 800);
    let cx = 40;
    PLAYER_CARS.forEach((c, i) => {
      const selected = i === state.carIndex;
      ctx.fillStyle = selected ? c.color : 'rgba(23, 28, 38, 0.95)';
      roundRect(ctx, cx, y + 20, 280, 64, 10);
      ctx.fill();
      text(ctx, c.name, cx + 16, y + 48, 16, '#ffffff', 'left', 800);
      text(ctx, `Top ${kmh(c.topSpeed)} km/h · Grip ${c.grip.toFixed(2)}`, cx + 16, y + 70, 12, selected ? 'rgba(255,255,255,0.85)' : '#9aa3b2');
      buttons.push({ id: `car-${i}`, x: cx, y: y + 20, w: 280, h: 64 });
      cx += 292;
    });
    y += 108;
    ctx.fillStyle = '#ffb020';
    roundRect(ctx, 40, y + 20, 200, 52, 10);
    ctx.fill();
    text(ctx, '▶  RACE', 140, y + 54, 18, '#14161c', 'center', 800);
    buttons.push({ id: 'race', x: 40, y: y + 20, w: 200, h: 52 });
    ctx.fillStyle = 'rgba(23, 28, 38, 0.95)';
    roundRect(ctx, 260, y + 20, 200, 52, 10);
    ctx.fill();
    text(ctx, '←  TITLE', 360, y + 54, 18, '#eef1f5', 'center', 800);
    buttons.push({ id: 'to-title', x: 260, y: y + 20, w: 200, h: 52 });
  }

  function drawResults(state) {
    const r = state.results;
    drawGround(state.track);
    drawTrackSurface(state.track);
    drawStartLine(state.track);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    const panelW = 640;
    const px = (VIEW.trackWidth - panelW) / 2;
    ctx.fillStyle = '#171c26';
    roundRect(ctx, px, 60, panelW, 600, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 2;
    roundRect(ctx, px, 60, panelW, 600, 14);
    ctx.stroke();
    const placeWord = r.place === 1 ? 'YOU WIN THE RACE!' : r.place <= 3 ? `P${r.place} — PODIUM FINISH!` : `P${r.place} — RACE COMPLETE`;
    text(ctx, placeWord, VIEW.trackWidth / 2, 116, 30, '#ffb020', 'center', 800);
    text(ctx, `${TRACKS[state.trackIndex].name}  ·  ${LAPS} laps`, VIEW.trackWidth / 2, 144, 15, '#9aa3b2', 'center');
    let y = 178;
    for (const row of r.order) {
      const isPlayer = String(row.name).startsWith('You');
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255, 176, 32, 0.14)';
        roundRect(ctx, px + 20, y - 18, panelW - 40, 30, 6);
        ctx.fill();
      }
      ctx.fillStyle = row.color;
      ctx.fillRect(px + 36, y - 12, 12, 12);
      text(ctx, `${row.place}. ${row.name}`, px + 58, y + 4, 16, isPlayer ? '#ffffff' : '#eef1f5', 'left', isPlayer ? 800 : 500);
      text(ctx, row.finished ? formatRaceTime(row.time) : `Lap ${Math.min(row.laps + 1, LAPS)}/${LAPS}`, px + panelW - 36, y + 4, 15, '#9aa3b2', 'right');
      y += 32;
    }
    y += 8;
    ctx.fillStyle = '#2a3140';
    ctx.fillRect(px + 36, y, panelW - 72, 1);
    y += 30;
    text(ctx, `Position payout (P${r.place}):  +${PAYOUT[r.place - 1]} cr`, px + 36, y, 16, '#eef1f5');
    y += 26;
    if (r.fastest) {
      text(ctx, `Fastest lap bonus:  +${80} cr`, px + 36, y, 16, '#43d17c');
      y += 26;
    }
    if (r.clean) {
      text(ctx, `Clean race bonus:  +${50} cr`, px + 36, y, 16, '#43d17c');
      y += 26;
    }
    text(ctx, `TOTAL EARNED:  +${r.gross} cr   ·   Balance now ${state.credits.toLocaleString('en-US')} cr`, px + 36, y, 18, '#ffb020', 'left', 800);
    y += 34;
    if (r.unlocked) {
      text(ctx, `UNLOCKED: ${r.nextTrackName} — finish top 3 there to keep climbing!`, px + 36, y, 16, '#43d17c', 'left', 800);
      y += 26;
    } else if (r.nextTrackName) {
      text(ctx, `Next: ${r.nextTrackName} — still locked. Finish top 3 to unlock it.`, px + 36, y, 15, '#9aa3b2');
      y += 26;
    }
    const by = 596;
    ctx.fillStyle = '#ffb020';
    roundRect(ctx, px + 36, by, 170, 48, 10);
    ctx.fill();
    text(ctx, '↻  RACE AGAIN', px + 121, by + 31, 16, '#14161c', 'center', 800);
    buttons.push({ id: 'again', x: px + 36, y: by, w: 170, h: 48 });
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, px + 222, by, 170, 48, 10);
    ctx.fill();
    text(ctx, 'GARAGE', px + 307, by + 31, 16, '#eef1f5', 'center', 800);
    buttons.push({ id: 'garage', x: px + 222, y: by, w: 170, h: 48 });
    if (r.unlocked || r.nextTrackName === null) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, px + 408, by, 170, 48, 10);
      ctx.fill();
      text(ctx, 'NEXT TRACK →', px + 493, by + 31, 16, '#eef1f5', 'center', 800);
      buttons.push({ id: 'next-track', x: px + 408, y: by, w: 170, h: 48 });
    }
  }

  function drawRace(state) {
    drawGround(state.track);
    drawTrackSurface(state.track);
    drawStartLine(state.track);
    drawPitBox(state.track);
    drawNitroCans(state.track);
    drawParticles(state);
    drawCars(state);
    if (state.goFlash > 0) {
      ctx.fillStyle = `rgba(67, 209, 124, ${Math.min(0.5, state.goFlash)})`;
      ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
      text(ctx, 'GO!', VIEW.trackWidth / 2, 360, 90, '#ffffff', 'center', 800);
    }
    drawMessage(state);
  }

  function drawPaused() {
    ctx.fillStyle = PALETTE.overlay;
    ctx.fillRect(0, 0, VIEW.trackWidth, VIEW.height);
    text(ctx, 'PAUSED', VIEW.trackWidth / 2, 340, 56, '#ffffff', 'center', 800);
    text(ctx, 'Press P or click to resume', VIEW.trackWidth / 2, 384, 18, '#cfd6df', 'center');
  }

  /** Buttons for the current screen, in canvas coordinates (for click hit-testing). */
  function buttonsFor(state) {
    if (state.screen === 'title' || state.screen === 'select') return buttons.filter((b) => b.id.startsWith('track-') || b.id.startsWith('car-') || b.id === 'race');
    if (state.screen === 'garage') return buttons.filter((b) => b.id.startsWith('buy-') || b.id.startsWith('car-') || b.id === 'race' || b.id === 'to-title');
    if (state.screen === 'results') return buttons.filter((b) => b.id === 'again' || b.id === 'garage' || b.id === 'next-track');
    return [];
  }

  return {
    draw(state, paused) {
      buttons = [];
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#10131a';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (state.screen === 'title' || state.screen === 'select') drawTitle(state);
      else if (state.screen === 'garage') drawGarage(state);
      else if (state.screen === 'countdown') { drawRace(state); drawCountdown(state); }
      else if (state.screen === 'results') drawResults(state);
      else drawRace(state);
      drawSidePanel(state);
      // Panel-side garage button (every screen except garage itself).
      if (state.screen !== 'garage') {
        ctx.fillStyle = 'rgba(255, 176, 32, 0.9)';
        roundRect(ctx, PANEL_X + 18, VIEW.height - 52, 130, 30, 8);
        ctx.fill();
        text(ctx, 'GARAGE →', PANEL_X + 83, VIEW.height - 32, 13, '#14161c', 'center', 800);
        buttons.push({ id: 'garage', x: PANEL_X + 18, y: VIEW.height - 52, w: 130, h: 30 });
      }
      if (paused) drawPaused();
      this._buttons = buttons;
    },
    buttonsFor,
  };
}
