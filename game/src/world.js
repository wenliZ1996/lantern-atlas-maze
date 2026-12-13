// Game world: level setup, the cartographer, tools, hazards and scoring.
// Pure grid logic — rendering and input live in their own modules.

import { makeRng, shuffled } from "./random.js";
import { generateMaze, distanceField, findPath, deadEnds, canStep, cellKey, DIRS } from "./maze.js";
import { sounds } from "./audio.js";

export const THEMES = [
  { name: "Dusk Hedge", hedge: "#1d5c46", hedgeTop: "#2e8a63", floor: "#123c33", floorAlt: "#16453a", glow: "#ffd97a" },
  { name: "Violet Hollow", hedge: "#4a2d6b", hedgeTop: "#6d439c", floor: "#2a1d45", floorAlt: "#322353", glow: "#ffb3e2" },
  { name: "Ember Thicket", hedge: "#6e3520", hedgeTop: "#9c5230", floor: "#3d2015", floorAlt: "#47271a", glow: "#ffc46b" },
  { name: "Frost Garden", hedge: "#27556e", hedgeTop: "#3d7fa3", floor: "#17384a", floorAlt: "#1c4257", glow: "#bdeaff" },
  { name: "Midnight Briar", hedge: "#233d2b", hedgeTop: "#38604a", floor: "#101f18", floorAlt: "#152a20", glow: "#ffe9a3" },
];

export function levelConfig(level) {
  return {
    cols: Math.min(13 + (level - 1) * 2, 25),
    rows: Math.min(10 + (level - 1), 16),
    shards: Math.min(3 + Math.floor((level - 1) / 2), 5),
    brambles: 3 + level * 2,
    gates: level >= 2,
    wisp: level >= 3,
    wispSpeed: Math.min(1.05 + level * 0.11, 1.7),
    braid: 0.35,
    theme: THEMES[(level - 1) % THEMES.length],
  };
}

function farCells(maze, dist, count, taken, minDist) {
  const candidates = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (dist[y][x] >= minDist && !taken.has(cellKey(x, y))) candidates.push({ x, y, d: dist[y][x] });
    }
  }
  candidates.sort((a, b) => b.d - a.d);
  const chosen = [];
  for (const cell of candidates) {
    if (chosen.length >= count) break;
    if (chosen.every((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) >= 5)) chosen.push(cell);
  }
  return chosen;
}

export function createLevel(level, seed) {
  const config = levelConfig(level);
  const rng = makeRng(seed * 7919 + level * 104729);
  const maze = generateMaze(rng, config.cols, config.rows, config.braid);
  const start = { x: 0, y: config.rows - 1 };
  const fromStart = distanceField(maze, start.x, start.y);

  // Exit: the farthest reachable corner-ish cell from the start.
  let exit = { x: config.cols - 1, y: 0 };
  let best = -1;
  for (let y = 0; y < config.rows; y++) {
    for (let x = 0; x < config.cols; x++) {
      const cornerBonus = (x === config.cols - 1 ? 6 : 0) + (y === 0 ? 6 : 0);
      const score = fromStart[y][x] + cornerBonus;
      if (score > best) { best = score; exit = { x, y }; }
    }
  }

  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  // Star shards hide in dead ends worth detouring for, spread across the maze.
  const ends = shuffled(rng, deadEnds(maze).filter((c) => fromStart[c.y][c.x] >= 6 && !taken.has(cellKey(c.x, c.y))));
  const shards = [];
  for (const cell of ends) {
    if (shards.length >= config.shards) break;
    if (shards.every((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) >= 5)) {
      shards.push({ x: cell.x, y: cell.y, taken: false });
      taken.add(cellKey(cell.x, cell.y));
    }
  }
  for (const cell of farCells(maze, fromStart, config.shards - shards.length, taken, 8)) {
    shards.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cellKey(cell.x, cell.y));
  }

  const brambles = new Set();
  const floorCells = shuffled(rng, farCells(maze, fromStart, 400, taken, 4));
  for (const cell of floorCells) {
    if (brambles.size >= config.brambles) break;
    brambles.add(cellKey(cell.x, cell.y));
    taken.add(cellKey(cell.x, cell.y));
  }

  let gates = null;
  if (config.gates) {
    // A mirage gate must never sit on the only route: the whole maze has to
    // stay walkable with both gate cells avoided, or escaping could trap you.
    const spots = shuffled(rng, farCells(maze, fromStart, 40, taken, Math.floor(config.cols * 0.6)));
    outer: for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const pair = [spots[i], spots[j]];
        if (Math.abs(pair[0].x - pair[1].x) + Math.abs(pair[0].y - pair[1].y) < 6) continue;
        const blocked = new Set(pair.map((g) => cellKey(g.x, g.y)));
        const goals = [exit, ...shards];
        if (goals.every((g) => findPath(maze, start.x, start.y, g.x, g.y, blocked) !== null)) {
          gates = pair.map((g) => ({ x: g.x, y: g.y }));
          break outer;
        }
      }
    }
  }

  // Par: a greedy shard tour plus the walk out, at a brisk pace.
  let parSteps = 0;
  let cursor = start;
  const remaining = shards.slice();
  while (remaining.length > 0) {
    remaining.sort((a, b) => (findPath(maze, cursor.x, cursor.y, a.x, a.y)?.length ?? 999)
      - (findPath(maze, cursor.x, cursor.y, b.x, b.y)?.length ?? 999));
    const next = remaining.shift();
    parSteps += findPath(maze, cursor.x, cursor.y, next.x, next.y)?.length ?? 0;
    cursor = next;
  }
  parSteps += findPath(maze, cursor.x, cursor.y, exit.x, exit.y)?.length ?? 0;

  const state = {
    level, seed, config, maze, start, exit, shards, brambles, gates,
    player: { x: start.x, y: start.y, cellX: start.x, cellY: start.y, facing: "east", moving: null },
    checkpoint: { ...start },
    explored: new Set(),
    chalk: new Set(),
    steps: 0,
    elapsed: 0,
    penalty: 0,
    shardsFound: 0,
    compassCharges: 3,
    compassPath: null,
    compassUntil: 0,
    chalkLeft: 14,
    stamina: 100,
    gateCooldown: 0,
    invulnerableUntil: 0,
    wisp: null,
    message: "",
    messageUntil: 0,
    parSeconds: Math.max(35, Math.round(parSteps / 2.5)),
    parSteps,
    finished: false,
    won: false,
    clickPath: [],
    particles: [],
    now: 0,
  };
  if (config.wisp) {
    const lair = farCells(maze, fromStart, 1, taken, Math.floor(config.cols * 0.8))[0] ?? exit;
    state.wisp = { x: lair.x, y: lair.y, cellX: lair.x, cellY: lair.y, path: [], patrol: null, repathAt: 0, speed: config.wispSpeed };
  }
  revealAround(state, start.x, start.y);
  say(state, `Level ${level} · ${config.theme.name} — find ${shards.length} star shards to open the gate.`);
  return state;
}

export function say(state, text, seconds = 4.5) {
  state.message = text;
  state.messageUntil = state.now + seconds;
}

export function revealAround(state, cx, cy) {
  const radius = 2;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.hypot(x - cx, y - cy) <= radius + 0.4) state.explored.add(cellKey(x, y));
    }
  }
}

export function exitOpen(state) {
  return state.shardsFound >= state.shards.length;
}

export function totalTime(state) {
  return state.elapsed + state.penalty;
}

function burst(state, x, y, colour, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    state.particles.push({
      x, y, vx: Math.cos(angle) * (0.8 + Math.random()), vy: Math.sin(angle) * (0.8 + Math.random()) - 0.6,
      life: 0.7 + Math.random() * 0.4, colour,
    });
  }
}

function enterCell(state, x, y) {
  const player = state.player;
  player.cellX = x;
  player.cellY = y;
  state.steps += 1;
  revealAround(state, x, y);
  sounds.step();

  const shard = state.shards.find((s) => !s.taken && s.x === x && s.y === y);
  if (shard) {
    shard.taken = true;
    state.shardsFound += 1;
    state.checkpoint = { x, y };
    burst(state, x, y, "#ffd97a", 22);
    if (exitOpen(state)) {
      sounds.unlock();
      if (state.wisp) {
        burst(state, state.wisp.x, state.wisp.y, "#c9b8ff", 26);
        state.wisp = null; // the gathered starlight burns the mist away
      }
      say(state, "The last shard clicks home — the exit gate is open and the mist lifts. Run for the light!");
    } else {
      sounds.shard();
      say(state, `Star shard ${state.shardsFound} of ${state.shards.length}. The gate still sleeps.`);
    }
  }

  if (state.brambles.has(cellKey(x, y))) {
    state.penalty += 2;
    burst(state, x, y, "#e26d5a", 8);
    sounds.bramble();
    say(state, "Brambles! +2s — this shortcut bites.", 2.5);
  }

  if (state.gates && state.now > state.gateCooldown) {
    const index = state.gates.findIndex((g) => g.x === x && g.y === y);
    if (index >= 0) {
      const other = state.gates[1 - index];
      player.x = other.x; player.y = other.y;
      player.cellX = other.x; player.cellY = other.y;
      player.moving = null;
      state.clickPath = [];
      state.gateCooldown = state.now + 1.2;
      revealAround(state, other.x, other.y);
      burst(state, other.x, other.y, "#9be7ff", 20);
      sounds.gate();
      say(state, "A mirage gate folds the hedge — you step out elsewhere.", 3);
      return;
    }
  }

  if (x === state.exit.x && y === state.exit.y) {
    if (exitOpen(state)) {
      state.finished = true;
      state.won = true;
      burst(state, x, y, "#ffe9a3", 40);
      sounds.win();
    } else {
      sounds.bump();
      say(state, `The gate is sealed: ${state.shards.length - state.shardsFound} shard(s) still hidden in the hedge.`, 3.5);
    }
  }
}

/** Cells auto-routing avoids: mirage gates (they fold space) and brambles. */
function routeHazards(state) {
  const blocked = new Set(state.brambles);
  if (state.gates) for (const gate of state.gates) blocked.add(cellKey(gate.x, gate.y));
  return blocked;
}

/** Queue a click-to-walk route (mouse play); returns false if unreachable. */
export function walkTo(state, x, y) {
  const path = findPath(state.maze, state.player.cellX, state.player.cellY, x, y, routeHazards(state))
    ?? findPath(state.maze, state.player.cellX, state.player.cellY, x, y);
  if (!path) return false;
  state.clickPath = path;
  return true;
}

export function useCompass(state) {
  if (state.compassCharges <= 0) {
    say(state, "The compass is spent. Trust your atlas.", 2.5);
    sounds.bump();
    return false;
  }
  const targets = exitOpen(state)
    ? [state.exit]
    : state.shards.filter((s) => !s.taken);
  let bestPath = null;
  for (const target of targets) {
    const path = findPath(state.maze, state.player.cellX, state.player.cellY, target.x, target.y, routeHazards(state))
      ?? findPath(state.maze, state.player.cellX, state.player.cellY, target.x, target.y);
    if (path && (!bestPath || path.length < bestPath.length)) bestPath = path;
  }
  if (!bestPath) return false;
  state.compassCharges -= 1;
  state.penalty += 5;
  state.compassPath = [{ x: state.player.cellX, y: state.player.cellY }, ...bestPath];
  state.compassUntil = state.now + 4;
  sounds.compass();
  say(state, `Compass pulse (+5s): the dotted line leads to ${exitOpen(state) ? "the open gate" : "the nearest shard"}.`, 3.5);
  return true;
}

export function toggleChalk(state, x = state.player.cellX, y = state.player.cellY) {
  const key = cellKey(x, y);
  if (state.chalk.has(key)) {
    state.chalk.delete(key);
    state.chalkLeft += 1;
  } else if (state.chalkLeft > 0) {
    state.chalk.add(key);
    state.chalkLeft -= 1;
    sounds.chalk();
  } else {
    say(state, "Out of chalk. Right-click an old mark to rub it out.", 2.5);
    return false;
  }
  return true;
}

function updateWisp(state, dt) {
  const wisp = state.wisp;
  if (!wisp) return;
  if (state.now >= wisp.repathAt) {
    // The wisp patrols the hedge and only hunts when your lantern is near:
    // outrunning it is fair, blundering into it is the price of a wrong turn.
    const hunt = findPath(state.maze, wisp.cellX, wisp.cellY, state.player.cellX, state.player.cellY);
    if (hunt && hunt.length <= 7) {
      wisp.path = hunt;
      wisp.patrol = null;
    } else if (!wisp.patrol || (wisp.cellX === wisp.patrol.x && wisp.cellY === wisp.patrol.y)) {
      const far = farCells(state.maze, distanceField(state.maze, wisp.cellX, wisp.cellY), 6, new Set(), 8);
      wisp.patrol = far.length > 0 ? far[Math.floor(Math.random() * far.length)] : state.exit;
      wisp.path = findPath(state.maze, wisp.cellX, wisp.cellY, wisp.patrol.x, wisp.patrol.y) ?? [];
    } else if (wisp.path.length === 0) {
      wisp.path = findPath(state.maze, wisp.cellX, wisp.cellY, wisp.patrol.x, wisp.patrol.y) ?? [];
    }
    wisp.repathAt = state.now + 0.8;
  }
  const next = wisp.path[0];
  if (next) {
    const dx = next.x - wisp.x;
    const dy = next.y - wisp.y;
    const dist = Math.hypot(dx, dy);
    const move = wisp.speed * dt;
    if (dist <= move) {
      wisp.x = next.x; wisp.y = next.y;
      wisp.cellX = next.x; wisp.cellY = next.y;
      wisp.path.shift();
    } else {
      wisp.x += (dx / dist) * move;
      wisp.y += (dy / dist) * move;
    }
  }
  const touching = Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y) < 0.45;
  if (touching && state.now > state.invulnerableUntil && !state.finished) {
    state.penalty += 10;
    state.player.x = state.checkpoint.x;
    state.player.y = state.checkpoint.y;
    state.player.cellX = state.checkpoint.x;
    state.player.cellY = state.checkpoint.y;
    state.player.moving = null;
    state.clickPath = [];
    state.invulnerableUntil = state.now + 2.5;
    const lair = farCells(state.maze, distanceField(state.maze, state.checkpoint.x, state.checkpoint.y), 1, new Set(), 10)[0] ?? state.exit;
    wisp.x = lair.x; wisp.y = lair.y;
    wisp.cellX = lair.x; wisp.cellY = lair.y;
    wisp.path = [];
    wisp.patrol = null;
    burst(state, state.checkpoint.x, state.checkpoint.y, "#c9b8ff", 24);
    sounds.wisp();
    say(state, "The mist wisp catches you! +10s, back to your last shard.", 4);
  }
}

/**
 * Advance the world. `intent` is { direction, sprint } from the keyboard;
 * a queued click path is followed when no key is held.
 */
export function updateWorld(state, dt, intent) {
  if (state.finished) return;
  state.now += dt;
  state.elapsed += dt;
  const player = state.player;

  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 1.6 * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  const sprinting = intent.sprint && state.stamina > 0;
  state.stamina = Math.max(0, Math.min(100, state.stamina + (sprinting ? -34 : 20) * dt));
  const onBramble = state.brambles.has(cellKey(player.cellX, player.cellY));
  const speed = (sprinting ? 6.4 : 4.3) * (onBramble ? 0.55 : 1);

  if (!player.moving) {
    let direction = intent.direction;
    if (direction) state.clickPath = [];
    if (!direction && state.clickPath.length > 0) {
      const next = state.clickPath[0];
      const dir = DIRS.find((d) => player.cellX + d.dx === next.x && player.cellY + d.dy === next.y);
      if (dir) direction = dir.name;
      else state.clickPath = [];
    }
    if (direction) {
      player.facing = direction;
      if (canStep(state.maze, player.cellX, player.cellY, direction)) {
        const dir = DIRS.find((d) => d.name === direction);
        player.moving = { x: player.cellX + dir.dx, y: player.cellY + dir.dy };
        if (state.clickPath.length > 0 && state.clickPath[0].x === player.moving.x && state.clickPath[0].y === player.moving.y) {
          state.clickPath.shift();
        }
      } else if (intent.direction) {
        sounds.bump();
      }
    }
  }

  if (player.moving) {
    const dx = player.moving.x - player.x;
    const dy = player.moving.y - player.y;
    const dist = Math.hypot(dx, dy);
    const move = speed * dt;
    if (dist <= move) {
      player.x = player.moving.x;
      player.y = player.moving.y;
      const arrived = player.moving;
      player.moving = null;
      enterCell(state, arrived.x, arrived.y);
    } else {
      player.x += (dx / dist) * move;
      player.y += (dy / dist) * move;
    }
  }

  updateWisp(state, dt);
}

export function scoreRun(state) {
  const time = totalTime(state);
  const score = Math.max(50, Math.round(
    600 + state.level * 300 + state.shardsFound * 200
    - Math.max(0, time - state.parSeconds) * 3
    - Math.max(0, state.steps - state.parSteps) * 2
    + (time <= state.parSeconds ? 250 : 0),
  ));
  const stars = time <= state.parSeconds ? 3 : time <= state.parSeconds * 1.6 ? 2 : 1;
  return { score, stars, time };
}
