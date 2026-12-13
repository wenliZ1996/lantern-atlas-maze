// Maze generation and pathfinding. A maze is a grid of cells; each cell knows
// which of its four walls stand. Generation carves a spanning tree (recursive
// backtracker), then braids a few loops in so wrong turns can be recovered
// from at a price instead of always dead-ending.

import { shuffled } from "./random.js";

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function generateMaze(rng, cols, rows, braidChance) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) {
      row.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
    cells.push(row);
  }
  const stack = [cells[0][0]];
  cells[0][0].seen = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny][nx].seen;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = shuffled(rng, options)[0];
    const next = cells[cell.y + dir.dy][cell.x + dir.dx];
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: knock through some dead-end walls to create loops and shortcuts.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cell = cells[y][x];
      const open = DIRS.filter((dir) => !cell.walls[dir.wall]).length;
      if (open !== 1 || rng() > braidChance) continue;
      const closed = DIRS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return cell.walls[dir.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (closed.length === 0) continue;
      const dir = shuffled(rng, closed)[0];
      cell.walls[dir.wall] = false;
      cells[y + dir.dy][x + dir.dx].walls[dir.opposite] = false;
    }
  }
  return { cols, rows, cells };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[y][x];
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) {
      result.push({ x: nx, y: ny, dir });
    }
  }
  return result;
}

export function canStep(maze, x, y, dirName) {
  const dir = DIRS.find((d) => d.name === dirName);
  if (!dir || maze.cells[y][x].walls[dir.wall]) return false;
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  return nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows;
}

/** Breadth-first distances from a cell to everywhere (Infinity if walled off). */
export function distanceField(maze, startX, startY) {
  const dist = Array.from({ length: maze.rows }, () => new Array(maze.cols).fill(Infinity));
  const queue = [{ x: startX, y: startY }];
  dist[startY][startX] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const next of openNeighbours(maze, x, y)) {
      if (dist[next.y][next.x] === Infinity) {
        dist[next.y][next.x] = dist[y][x] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Shortest open path between two cells, as a list of cells (start excluded).
 *  `blocked` is an optional Set of "x,y" cells to route around (the target
 *  itself is always allowed). */
export function findPath(maze, fromX, fromY, toX, toY, blocked = null) {
  if (fromX === toX && fromY === toY) return [];
  const cameFrom = new Map();
  const queue = [{ x: fromX, y: fromY }];
  cameFrom.set(cellKey(fromX, fromY), null);
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    if (x === toX && y === toY) break;
    for (const next of openNeighbours(maze, x, y)) {
      const key = cellKey(next.x, next.y);
      if (blocked && blocked.has(key) && !(next.x === toX && next.y === toY)) continue;
      if (!cameFrom.has(key)) {
        cameFrom.set(key, { x, y });
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(cellKey(toX, toY))) return null;
  const path = [];
  let cursor = { x: toX, y: toY };
  while (cursor && !(cursor.x === fromX && cursor.y === fromY)) {
    path.unshift(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path;
}

export function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const open = DIRS.filter((dir) => !maze.cells[y][x].walls[dir.wall]).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}
