// Lantern Atlas — entry point. Owns the screen state (menu, playing, paused,
// level complete), the animation loop, screenshot poses (?shot=…) and a
// built-in self-test (?test=1) that plays the game headlessly and reports.

import { createLevel, updateWorld, walkTo, useCompass, toggleChalk, exitOpen, scoreRun, say } from "./world.js";
import { findPath, canStep } from "./maze.js";
import { drawGame, cellAtPixel } from "./render.js";
import { createInput } from "./input.js";
import { setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const cardTitle = document.getElementById("card-title");
const cardText = document.getElementById("card-text");
const cardStats = document.getElementById("card-stats");
const cardButton = document.getElementById("card-button");

const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get("seed") ?? 20261212) || 20261212;

let screen = "menu"; // menu | playing | paused | complete
let level = 1;
let totalScore = 0;
let state = createLevel(level, baseSeed);

function showCard(title, text, stats, button) {
  cardTitle.textContent = title;
  cardText.innerHTML = text;
  cardStats.innerHTML = stats;
  cardButton.textContent = button;
  overlay.classList.remove("hidden");
}

function hideCard() {
  overlay.classList.add("hidden");
}

function showMenu() {
  screen = "menu";
  showCard(
    "✦ Lantern Atlas ✦",
    "You are the hedge-cartographer. Your lantern charts the maze as you walk — " +
    "gather every <b>star shard ✦</b> hidden in the dead ends to unseal the <b>EXIT gate</b>, " +
    "then escape before your time and steps shame the atlas.",
    "",
    "Begin charting",
  );
}

function startLevel(nextLevel) {
  level = nextLevel;
  state = createLevel(level, baseSeed);
  screen = "playing";
  hideCard();
}

function completeLevel() {
  screen = "complete";
  const { score, stars, time } = scoreRun(state);
  totalScore += score;
  const mins = Math.floor(time / 60);
  const secs = (time - mins * 60).toFixed(1).padStart(4, "0");
  showCard(
    "Gate Open — You Escape!",
    `Level ${level} charted. The atlas gains another page.`,
    `${"★".repeat(stars)}${"☆".repeat(3 - stars)}<br>` +
    `Time <b>${mins}:${secs}</b> (par ${state.parSeconds}s) · Steps <b>${state.steps}</b> · ` +
    `Shards <b>${state.shardsFound}/${state.shards.length}</b><br>` +
    `Level score <b>${score}</b> · Total <b>${totalScore}</b>`,
    `Chart level ${level + 1} →`,
  );
}

cardButton.addEventListener("click", () => {
  if (screen === "menu") startLevel(1);
  else if (screen === "complete") startLevel(level + 1);
  else if (screen === "paused") { screen = "playing"; hideCard(); }
});

const input = createInput(canvas, {
  onCompass() { if (screen === "playing") useCompass(state); },
  onChalk() { if (screen === "playing") toggleChalk(state); },
  onRestart() {
    if (screen === "playing" || screen === "paused") {
      state = createLevel(level, baseSeed);
      screen = "playing";
      hideCard();
      say(state, "A fresh page. Same hedge, sharper pencil.");
    }
  },
  onPause() {
    if (screen === "playing") {
      screen = "paused";
      showCard("Paused", "The lantern waits. The hedge holds its breath.", "", "Keep charting");
    } else if (screen === "paused") {
      screen = "playing";
      hideCard();
    }
  },
  onMute() {
    setMuted(!isMuted());
    say(state, isMuted() ? "Sound off." : "Sound on.", 1.5);
  },
  onConfirm() {
    if (screen === "menu") startLevel(1);
    else if (screen === "complete") startLevel(level + 1);
  },
  onClickCell(pixel) {
    if (screen !== "playing") return;
    const cell = cellAtPixel(state, pixel.x, pixel.y);
    if (cell && !walkTo(state, cell.x, cell.y)) say(state, "No open path leads there.", 2);
  },
  onRightClickCell(pixel) {
    if (screen !== "playing") return;
    const cell = cellAtPixel(state, pixel.x, pixel.y);
    if (cell) toggleChalk(state, cell.x, cell.y);
  },
});

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (screen === "playing") {
    updateWorld(state, dt, input.intent());
    if (state.finished && state.won) completeLevel();
  } else {
    state.now += dt; // keep glows and the wisp breathing behind cards
  }
  const hoverPixel = input.hoverPixel();
  drawGame(ctx, state, hoverPixel ? cellAtPixel(state, hoverPixel.x, hoverPixel.y) : null);
  requestAnimationFrame(frame);
}

// ---- Screenshot poses: the game really plays itself to each pose, so every
// screenshot is an honest render of a reachable moment. ----
function botWalkTo(target, maxSeconds = 240) {
  if (!walkTo(state, target.x, target.y)) return false;
  let guard = maxSeconds * 30;
  while (guard-- > 0 && !state.finished) {
    updateWorld(state, 1 / 30, { direction: null, sprint: state.stamina > 30 });
    if (state.player.cellX === target.x && state.player.cellY === target.y && !state.player.moving) return true;
    if (state.clickPath.length === 0 && !state.player.moving) {
      if (!walkTo(state, target.x, target.y)) return false;
    }
  }
  return state.player.cellX === target.x && state.player.cellY === target.y;
}

function botCollectShard() {
  const shard = state.shards.find((s) => !s.taken);
  return shard ? botWalkTo(shard) : false;
}

function poseShot(name) {
  hideCard();
  screen = "playing";
  if (name === "cover") {
    level = 3;
    state = createLevel(level, baseSeed);
    botCollectShard();
    toggleChalk(state);
    botCollectShard();
    const next = state.shards.find((s) => !s.taken);
    if (next) {
      const path = findPath(state.maze, state.player.cellX, state.player.cellY, next.x, next.y) ?? [];
      const midway = path[Math.floor(path.length * 0.45)];
      if (midway) botWalkTo(midway);
    }
    useCompass(state);
  } else if (name === "play") {
    level = 1;
    state = createLevel(level, baseSeed);
    botCollectShard();
    toggleChalk(state);
    const shard = state.shards.find((s) => !s.taken);
    if (shard) {
      const path = findPath(state.maze, state.player.cellX, state.player.cellY, shard.x, shard.y) ?? [];
      const midway = path[Math.floor(path.length * 0.55)];
      if (midway) botWalkTo(midway);
    }
    toggleChalk(state);
    say(state, "Your atlas fills in as the lantern explores — shards glimmer in the mist.");
  } else if (name === "deep") {
    level = 4;
    state = createLevel(level, baseSeed);
    botCollectShard();
    botCollectShard();
    const next = state.shards.find((s) => !s.taken);
    if (next) {
      const path = findPath(state.maze, state.player.cellX, state.player.cellY, next.x, next.y) ?? [];
      const midway = path[Math.floor(path.length * 0.5)];
      if (midway) botWalkTo(midway);
    }
    useCompass(state);
  } else if (name === "win") {
    level = 2;
    state = createLevel(level, baseSeed);
    for (let guard = 0; guard < 12 && !exitOpen(state); guard++) botCollectShard();
    botWalkTo(state.exit);
    completeLevel();
  }
  drawGame(ctx, state, null);
}

// ---- Self-test: ?test=1 plays a full level with the bot and reports. ----
function runSelfTest() {
  const results = [];
  const check = (name, ok) => results.push(`${ok ? "PASS" : "FAIL"} ${name}`);
  level = 3;
  state = createLevel(level, baseSeed);
  screen = "playing";
  hideCard();

  check("exit reachable", findPath(state.maze, state.start.x, state.start.y, state.exit.x, state.exit.y) !== null);
  check("all shards reachable", state.shards.every((s) => findPath(state.maze, state.start.x, state.start.y, s.x, s.y) !== null));
  const walled = ["north", "east", "south", "west"].find((d) => !canStep(state.maze, state.player.cellX, state.player.cellY, d));
  const before = { x: state.player.cellX, y: state.player.cellY, steps: state.steps };
  for (let i = 0; i < 30; i++) updateWorld(state, 1 / 30, { direction: walled, sprint: false });
  check("wall collision blocks movement", state.player.cellX === before.x && state.player.cellY === before.y && state.steps === before.steps);
  check("timer runs", state.elapsed > 0.9);
  check("compass spends a charge and adds penalty", useCompass(state) && state.compassCharges === 2 && state.penalty >= 5);
  check("chalk mark toggles", toggleChalk(state) && state.chalk.size === 1 && toggleChalk(state) && state.chalk.size === 0);
  check("atlas grows while exploring", (() => {
    const sizeBefore = state.explored.size;
    botCollectShard();
    return state.explored.size > sizeBefore && state.shardsFound === 1 && state.steps > 0;
  })());
  check("exit sealed before all shards", !exitOpen(state));
  for (let guard = 0; guard < 12 && !exitOpen(state); guard++) botCollectShard();
  check("exit opens with all shards", exitOpen(state));
  check("bot escapes through exit", botWalkTo(state.exit) && state.finished && state.won);
  const { score, stars } = scoreRun(state);
  check("score and stars computed", score > 0 && stars >= 1 && stars <= 3);
  const bigger = createLevel(5, baseSeed);
  check("difficulty grows (bigger maze, more shards, wisp)", bigger.maze.cols > state.maze.cols && bigger.shards.length >= state.shards.length && bigger.wisp !== null);
  check("restart gives a clean run", (() => {
    const fresh = createLevel(level, baseSeed);
    return fresh.steps === 0 && fresh.shardsFound === 0 && fresh.elapsed === 0;
  })());

  const pre = document.createElement("pre");
  pre.id = "test-results";
  pre.textContent = results.join("\n");
  document.body.appendChild(pre);
  document.title = results.every((r) => r.startsWith("PASS")) ? "SELFTEST PASS" : "SELFTEST FAIL";
  drawGame(ctx, state, null);
}

const shot = params.get("shot");
if (params.get("test") === "1") runSelfTest();
else if (shot) poseShot(shot);
else showMenu();

if (!shot && params.get("test") !== "1") requestAnimationFrame(frame);
else if (shot) {
  // Keep the pose alive (glows, wisp) without drifting from the posed state.
  screen = screen === "complete" ? "complete" : "paused";
  requestAnimationFrame(frame);
}
