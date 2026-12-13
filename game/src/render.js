// Rendering: the hedge maze by lantern light, the atlas that fills in as you
// explore, and a HUD big enough to read at a glance — time, steps, shards.

import { cellKey } from "./maze.js";
import { exitOpen, totalTime, scoreRun } from "./world.js";
import { isMuted } from "./audio.js";

export const VIEW = {
  width: 1280,
  height: 800,
  mazeX: 24,
  mazeY: 104,
  mazeW: 876,
  mazeH: 656,
  panelX: 924,
  panelW: 332,
};

export function mazeGeometry(state) {
  const cell = Math.min(VIEW.mazeW / state.maze.cols, VIEW.mazeH / state.maze.rows);
  const w = cell * state.maze.cols;
  const h = cell * state.maze.rows;
  return { cell, x: VIEW.mazeX + (VIEW.mazeW - w) / 2, y: VIEW.mazeY + (VIEW.mazeH - h) / 2, w, h };
}

export function cellAtPixel(state, px, py) {
  const geo = mazeGeometry(state);
  const x = Math.floor((px - geo.x) / geo.cell);
  const y = Math.floor((py - geo.y) / geo.cell);
  if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) return null;
  return { x, y };
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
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

function drawStar(ctx, cx, cy, radius, colour) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = radius * 1.4;
  ctx.fill();
  ctx.restore();
}

function drawBackground(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#0a2432");
  grad.addColorStop(1, "#06141d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Fixed starfield (deterministic positions, no flicker between frames).
  ctx.fillStyle = "rgba(255,240,200,0.55)";
  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % VIEW.width;
    const y = (i * 97) % 96;
    ctx.fillRect(x, y, i % 5 === 0 ? 2.4 : 1.4, i % 5 === 0 ? 2.4 : 1.4);
  }
  ctx.fillStyle = "#ffd97a";
  ctx.font = "bold 40px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("✦ Lantern Atlas", 24, 52);
  ctx.fillStyle = "#9fc4ba";
  ctx.font = "19px Georgia, serif";
  ctx.fillText(`Level ${state.level} · ${state.config.theme.name} — chart the hedge, gather the star shards, escape`, 26, 82);
}

function drawHudChip(ctx, x, label, value, colour) {
  roundRect(ctx, x, 14, 148, 72, 12);
  ctx.fillStyle = "rgba(10,36,48,0.92)";
  ctx.fill();
  ctx.strokeStyle = "#c9a24d";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#9fc4ba";
  ctx.font = "bold 15px Georgia, serif";
  ctx.fillText(label, x + 74, 38);
  ctx.fillStyle = colour;
  ctx.font = "bold 32px Georgia, serif";
  ctx.fillText(value, x + 74, 74);
}

function drawHud(ctx, state) {
  drawHudChip(ctx, 588, "⏱ TIME", formatTime(totalTime(state)), "#ffd97a");
  drawHudChip(ctx, 748, "👣 STEPS", String(state.steps), "#bfe3d8");
  drawHudChip(ctx, 908, "✦ SHARDS", `${state.shardsFound} / ${state.shards.length}`, "#ffb3e2");
  drawHudChip(ctx, 1068, "★ SCORE", String(scoreRun(state).score), "#ffe9a3");
}

function drawMaze(ctx, state, hover) {
  const geo = mazeGeometry(state);
  const { cell } = geo;
  const theme = state.config.theme;
  const pulse = 0.5 + 0.5 * Math.sin(state.now * 3);

  roundRect(ctx, VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12, 16);
  ctx.fillStyle = "#04101a";
  ctx.fill();
  ctx.strokeStyle = "#c9a24d";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Floors: charted ground is warm and clear, uncharted hedge is dim mist
  // (the maze is visible, but only explored ground is truly known).
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const explored = state.explored.has(cellKey(x, y));
      const px = geo.x + x * cell;
      const py = geo.y + y * cell;
      if (explored) ctx.fillStyle = (x + y) % 2 === 0 ? theme.floor : theme.floorAlt;
      else ctx.fillStyle = (x + y) % 2 === 0 ? "#0d2231" : "#0f2739";
      ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
      if (explored) {
        ctx.fillStyle = "rgba(255,217,122,0.10)";
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }

  if (hover && state.explored.has(cellKey(hover.x, hover.y))) {
    ctx.strokeStyle = "rgba(255,233,163,0.9)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(geo.x + hover.x * cell + 2, geo.y + hover.y * cell + 2, cell - 4, cell - 4);
  }

  // Compass dotted route.
  if (state.compassPath && state.now < state.compassUntil) {
    ctx.save();
    ctx.strokeStyle = "#9be7ff";
    ctx.lineWidth = Math.max(3, cell * 0.1);
    ctx.setLineDash([2, cell * 0.34]);
    ctx.lineCap = "round";
    ctx.shadowColor = "#9be7ff";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    state.compassPath.forEach((p, i) => {
      const px = geo.x + (p.x + 0.5) * cell;
      const py = geo.y + (p.y + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Brambles, chalk, gates, shards, exit.
  for (const key of state.brambles) {
    const [x, y] = key.split(",").map(Number);
    if (!state.explored.has(key)) continue;
    const cx = geo.x + (x + 0.5) * cell;
    const cy = geo.y + (y + 0.5) * cell;
    ctx.strokeStyle = "#e26d5a";
    ctx.lineWidth = Math.max(2, cell * 0.07);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.5;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * cell * 0.3, cy - Math.sin(a) * cell * 0.3);
      ctx.lineTo(cx + Math.cos(a) * cell * 0.3, cy + Math.sin(a) * cell * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffb3a3";
    ctx.font = `bold ${Math.max(11, cell * 0.34)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("+2s", cx, cy + cell * 0.14);
  }

  ctx.strokeStyle = "#f3e5c3";
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.lineCap = "round";
  for (const key of state.chalk) {
    const [x, y] = key.split(",").map(Number);
    const cx = geo.x + (x + 0.5) * cell;
    const cy = geo.y + (y + 0.5) * cell;
    const r = cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  if (state.gates) {
    for (const gate of state.gates) {
      if (!state.explored.has(cellKey(gate.x, gate.y))) continue;
      const cx = geo.x + (gate.x + 0.5) * cell;
      const cy = geo.y + (gate.y + 0.5) * cell;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.now * 1.6);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = i % 2 ? "#9be7ff" : "#c9b8ff";
        ctx.lineWidth = Math.max(2.5, cell * 0.08);
        ctx.beginPath();
        ctx.arc(0, 0, cell * (0.16 + i * 0.11), i * 2.1, i * 2.1 + 3.6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  for (const shard of state.shards) {
    if (shard.taken) continue;
    const seen = state.explored.has(cellKey(shard.x, shard.y));
    const cx = geo.x + (shard.x + 0.5) * cell;
    const cy = geo.y + (shard.y + 0.5) * cell;
    if (seen) {
      drawStar(ctx, cx, cy, cell * (0.34 + pulse * 0.05), "#ffd97a");
    } else {
      // A faint glimmer through the mist: worth hunting, not yet charted.
      ctx.fillStyle = `rgba(255,217,122,${0.25 + pulse * 0.3})`;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Exit gate: always marked, sealed until every shard is found.
  const ex = geo.x + state.exit.x * cell;
  const ey = geo.y + state.exit.y * cell;
  const open = exitOpen(state);
  ctx.save();
  ctx.shadowColor = open ? "#ffe9a3" : "#e26d5a";
  ctx.shadowBlur = 18 + pulse * 12;
  roundRect(ctx, ex + 2, ey + 2, cell - 4, cell - 4, 8);
  ctx.fillStyle = open ? "#ffe9a3" : "#5a2d20";
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = open ? "#8a6414" : "#e26d5a";
  ctx.lineWidth = 3;
  roundRect(ctx, ex + 2, ey + 2, cell - 4, cell - 4, 8);
  ctx.stroke();
  ctx.fillStyle = open ? "#5a3d05" : "#ffd9d0";
  ctx.textAlign = "center";
  ctx.font = `bold ${Math.max(11, cell * 0.32)}px Georgia, serif`;
  ctx.fillText("EXIT", ex + cell / 2, ey + cell * 0.46);
  ctx.font = `bold ${Math.max(10, cell * 0.27)}px Georgia, serif`;
  ctx.fillText(open ? "OPEN!" : `🔒 ${state.shardsFound}/${state.shards.length}`, ex + cell / 2, ey + cell * 0.78);

  // Start marker.
  ctx.fillStyle = "rgba(191,227,216,0.85)";
  ctx.font = `bold ${Math.max(10, cell * 0.3)}px Georgia, serif`;
  ctx.textAlign = "left";
  ctx.fillText("START", geo.x + state.start.x * cell + 5, geo.y + (state.start.y + 0.9) * cell);

  // Hedge walls.
  ctx.lineCap = "round";
  for (let y = 0; y < state.maze.rows; y++) {
    for (let x = 0; x < state.maze.cols; x++) {
      const walls = state.maze.cells[y][x].walls;
      const px = geo.x + x * cell;
      const py = geo.y + y * cell;
      const explored = state.explored.has(cellKey(x, y));
      const segments = [];
      if (walls.n) segments.push([px, py, px + cell, py]);
      if (walls.w) segments.push([px, py, px, py + cell]);
      if (y === state.maze.rows - 1 && walls.s) segments.push([px, py + cell, px + cell, py + cell]);
      if (x === state.maze.cols - 1 && walls.e) segments.push([px + cell, py, px + cell, py + cell]);
      for (const [x1, y1, x2, y2] of segments) {
        ctx.strokeStyle = explored ? theme.hedge : "#1c4356";
        ctx.lineWidth = Math.max(5, cell * 0.2);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = explored ? theme.hedgeTop : "#27556e";
        ctx.lineWidth = Math.max(2, cell * 0.08);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
  }

  drawWisp(ctx, state, geo);
  drawPlayer(ctx, state, geo, pulse);
  drawParticles(ctx, state, geo);
}

function drawPlayer(ctx, state, geo, pulse) {
  const { cell } = geo;
  const cx = geo.x + (state.player.x + 0.5) * cell;
  const cy = geo.y + (state.player.y + 0.5) * cell;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, cell * 2.6);
  glow.addColorStop(0, "rgba(255,217,122,0.42)");
  glow.addColorStop(1, "rgba(255,217,122,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2.6, cy - cell * 2.6, cell * 5.2, cell * 5.2);

  const blink = state.now < state.invulnerableUntil && Math.floor(state.now * 8) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = blink ? 0.45 : 1;
  // Cloak
  ctx.fillStyle = "#c75146";
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.08, cell * 0.34, Math.PI * 0.95, Math.PI * 2.05);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.4);
  ctx.lineTo(cx - cell * 0.3, cy + cell * 0.4);
  ctx.closePath();
  ctx.fill();
  // Hood and face
  ctx.fillStyle = "#8f352c";
  ctx.beginPath(); ctx.arc(cx, cy - cell * 0.12, cell * 0.27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f6cf9f";
  ctx.beginPath(); ctx.arc(cx, cy - cell * 0.08, cell * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2a1c05";
  const look = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[state.player.facing];
  ctx.beginPath(); ctx.arc(cx + look[0] * cell * 0.07 - cell * 0.06, cy - cell * 0.1 + look[1] * cell * 0.05, cell * 0.035, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + look[0] * cell * 0.07 + cell * 0.06, cy - cell * 0.1 + look[1] * cell * 0.05, cell * 0.035, 0, Math.PI * 2); ctx.fill();
  // Lantern
  const lx = cx + cell * 0.38;
  const ly = cy + cell * 0.16 + Math.sin(state.now * 5) * cell * 0.03;
  ctx.strokeStyle = "#7a5514";
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(cx + cell * 0.2, cy + cell * 0.1); ctx.lineTo(lx, ly - cell * 0.14); ctx.stroke();
  ctx.fillStyle = "#ffd97a";
  ctx.shadowColor = "#ffd97a";
  ctx.shadowBlur = 14 + pulse * 10;
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.14, cell * 0.22, cell * 0.3, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#7a5514";
  ctx.stroke();
  ctx.restore();
}

function drawWisp(ctx, state, geo) {
  if (!state.wisp) return;
  const { cell } = geo;
  const cx = geo.x + (state.wisp.x + 0.5) * cell;
  const cy = geo.y + (state.wisp.y + 0.5) * cell + Math.sin(state.now * 4) * cell * 0.06;
  ctx.save();
  ctx.shadowColor = "#c9b8ff";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "rgba(201,184,255,0.92)";
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.08, cell * 0.3, Math.PI, 0);
  for (let i = 0; i < 4; i++) {
    const wx = cx + cell * 0.3 - (i + 0.5) * cell * 0.15;
    ctx.quadraticCurveTo(wx, cy + cell * 0.42, wx - cell * 0.075, cy + cell * 0.24);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#2a1d45";
  ctx.beginPath(); ctx.arc(cx - cell * 0.11, cy - cell * 0.12, cell * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + cell * 0.11, cy - cell * 0.12, cell * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state, geo) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(geo.x + (p.x + 0.5) * geo.cell, geo.y + (p.y + 0.5) * geo.cell, Math.max(2, geo.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAtlas(ctx, state) {
  const x = VIEW.panelX;
  const y = VIEW.mazeY - 6;
  roundRect(ctx, x, y, VIEW.panelW, 392, 16);
  ctx.fillStyle = "rgba(10,36,48,0.94)";
  ctx.fill();
  ctx.strokeStyle = "#c9a24d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd97a";
  ctx.font = "bold 24px Georgia, serif";
  ctx.fillText("🗺 ATLAS MAP", x + 18, y + 38);
  const total = state.maze.cols * state.maze.rows;
  const charted = Math.round((state.explored.size / total) * 100);
  ctx.fillStyle = "#bfe3d8";
  ctx.font = "bold 20px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(`${charted}% charted`, x + VIEW.panelW - 18, y + 38);
  ctx.textAlign = "left";

  const mapX = x + 18;
  const mapY = y + 54;
  const mapW = VIEW.panelW - 36;
  const mapH = 252;
  const cell = Math.min(mapW / state.maze.cols, mapH / state.maze.rows);
  const ox = mapX + (mapW - cell * state.maze.cols) / 2;
  const oy = mapY + (mapH - cell * state.maze.rows) / 2;
  ctx.fillStyle = "#081c28";
  ctx.fillRect(ox - 4, oy - 4, cell * state.maze.cols + 8, cell * state.maze.rows + 8);
  for (let cy = 0; cy < state.maze.rows; cy++) {
    for (let cx = 0; cx < state.maze.cols; cx++) {
      if (!state.explored.has(cellKey(cx, cy))) continue;
      ctx.fillStyle = "#e8d5a8";
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell - 0.5, cell - 0.5);
      const walls = state.maze.cells[cy][cx].walls;
      ctx.strokeStyle = "#5a4a26";
      ctx.lineWidth = Math.max(1.2, cell * 0.16);
      ctx.beginPath();
      if (walls.n) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + cy * cell); }
      if (walls.w) { ctx.moveTo(ox + cx * cell, oy + cy * cell); ctx.lineTo(ox + cx * cell, oy + (cy + 1) * cell); }
      if (walls.s) { ctx.moveTo(ox + cx * cell, oy + (cy + 1) * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
      if (walls.e) { ctx.moveTo(ox + (cx + 1) * cell, oy + cy * cell); ctx.lineTo(ox + (cx + 1) * cell, oy + (cy + 1) * cell); }
      ctx.stroke();
    }
  }
  // Exit flag and known shards on the atlas.
  ctx.font = `${Math.max(13, cell * 1.15)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText("🚩", ox + (state.exit.x + 0.5) * cell, oy + (state.exit.y + 0.72) * cell);
  for (const shard of state.shards) {
    if (shard.taken || !state.explored.has(cellKey(shard.x, shard.y))) continue;
    drawStar(ctx, ox + (shard.x + 0.5) * cell, oy + (shard.y + 0.5) * cell, Math.max(5, cell * 0.42), "#e8a812");
  }
  ctx.fillStyle = "#c75146";
  ctx.strokeStyle = "#fff3d6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * cell, oy + (state.player.y + 0.5) * cell, Math.max(5, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Charted progress bar.
  const barY = y + 330;
  roundRect(ctx, x + 18, barY, VIEW.panelW - 36, 18, 9);
  ctx.fillStyle = "#0d2c3c";
  ctx.fill();
  if (charted > 0) {
    roundRect(ctx, x + 18, barY, ((VIEW.panelW - 36) * charted) / 100, 18, 9);
    ctx.fillStyle = "#2e8a63";
    ctx.fill();
  }
  ctx.fillStyle = "#9fc4ba";
  ctx.font = "16.5px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("Fills in everywhere your lantern has been.", x + 18, barY + 44);
}

function drawTools(ctx, state) {
  const x = VIEW.panelX;
  const y = 512;
  roundRect(ctx, x, y, VIEW.panelW, 250, 16);
  ctx.fillStyle = "rgba(10,36,48,0.94)";
  ctx.fill();
  ctx.strokeStyle = "#c9a24d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd97a";
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText("🧭 CARTOGRAPHER'S KIT", x + 18, y + 36);
  ctx.font = "19px Georgia, serif";
  ctx.fillStyle = "#f3e5c3";
  ctx.fillText(`Q  Compass pulse   ${"●".repeat(state.compassCharges)}${"○".repeat(3 - state.compassCharges)}  (+5s)`, x + 18, y + 74);
  ctx.fillText(`E  Chalk mark        × ${state.chalkLeft} left`, x + 18, y + 106);
  ctx.fillText("Shift  Sprint (stamina below)", x + 18, y + 138);
  roundRect(ctx, x + 18, y + 152, VIEW.panelW - 36, 14, 7);
  ctx.fillStyle = "#0d2c3c";
  ctx.fill();
  roundRect(ctx, x + 18, y + 152, ((VIEW.panelW - 36) * state.stamina) / 100, 14, 7);
  ctx.fillStyle = state.stamina > 25 ? "#ffd97a" : "#e26d5a";
  ctx.fill();
  ctx.fillStyle = "#9fc4ba";
  ctx.font = "16.5px Georgia, serif";
  const hazards = state.config.wisp
    ? "Beware: brambles +2s · mirage gates fold\nspace · mist wisp sends you back (+10s)."
    : state.config.gates
      ? "Beware: brambles +2s · mirage gates fold\nspace. Wrong turns cost time — chalk it!"
      : "Beware: brambles cost +2s. Wrong turns cost\ntime — chalk your route as you explore!";
  hazards.split("\n").forEach((line, i) => ctx.fillText(line, x + 18, y + 196 + i * 24));
}

function drawMessage(ctx, state) {
  if (!state.message || state.now > state.messageUntil) return;
  ctx.font = "bold 21px Georgia, serif";
  const w = Math.min(VIEW.mazeW - 40, ctx.measureText(state.message).width + 44);
  const x = VIEW.mazeX + (VIEW.mazeW - w) / 2;
  const y = VIEW.mazeY + VIEW.mazeH - 58;
  roundRect(ctx, x, y, w, 44, 22);
  ctx.fillStyle = "rgba(6,24,32,0.92)";
  ctx.fill();
  ctx.strokeStyle = "#ffd97a";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = "#ffe9a3";
  ctx.textAlign = "center";
  ctx.fillText(state.message, VIEW.mazeX + VIEW.mazeW / 2, y + 29, VIEW.mazeW - 70);
}

export function drawGame(ctx, state, hover) {
  drawBackground(ctx, state);
  drawHud(ctx, state);
  drawMaze(ctx, state, hover);
  drawAtlas(ctx, state);
  drawTools(ctx, state);
  drawMessage(ctx, state);
  ctx.fillStyle = "#7fa8a0";
  ctx.font = "16px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("WASD / arrows walk · click a charted path to walk there · Q compass · E chalk · R restart · P pause", 26, 788);
  ctx.textAlign = "right";
  ctx.fillText(isMuted() ? "M unmute" : "M mute", 1254, 788);
}
