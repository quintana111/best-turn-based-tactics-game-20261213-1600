// Grid maths shared by the game logic and the enemy AI.
import { GRID_W, GRID_H, TERRAIN } from './data.js';

export function inside(x, y) {
  return x >= 0 && x < GRID_W && y >= 0 && y < GRID_H;
}

export function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

export function passable(state, x, y, ignoreUnit) {
  if (!inside(x, y)) return false;
  if (state.terrain[y][x] === TERRAIN.ROCK) return false;
  const occ = unitAt(state, x, y);
  return !occ || occ === ignoreUnit;
}

// Breadth-first reachable tiles within the unit's move, with step costs.
// Forest costs 2 steps to enter; every other passable tile costs 1.
export function reachableTiles(state, unit) {
  const cost = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: unit.x, y: unit.y, left: unit.moveLeft ?? 0 }];
  cost.set(key(unit.x, unit.y), 0);
  const out = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!passable(state, nx, ny, unit)) continue;
      const step = state.terrain[ny][nx] === TERRAIN.FOREST ? 2 : 1;
      const spent = (cost.get(key(cur.x, cur.y)) ?? 0) + step;
      if (spent > (unit.moveLeft ?? 0)) continue;
      const k = key(nx, ny);
      if (cost.has(k) && cost.get(k) <= spent) continue;
      cost.set(k, spent);
      queue.push({ x: nx, y: ny, left: 0 });
      out.push({ x: nx, y: ny });
    }
  }
  return out;
}

export function tilesInRange(cx, cy, range) {
  const out = [];
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      if (chebyshev(cx, cy, x, y) <= range && !(x === cx && y === cy)) out.push({ x, y });
    }
  }
  return out;
}

// A shot is blocked when a rock tile or another unit stands strictly between
// shooter and target on a straight row, column or diagonal.
export function lineBlocked(terrain, ax, ay, bx, by, units, shooter, target) {
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  const straight = ax === bx || ay === by || Math.abs(bx - ax) === Math.abs(by - ay);
  if (!straight) return false;
  let x = ax + dx;
  let y = ay + dy;
  while (x !== bx || y !== by) {
    if (terrain[y][x] === TERRAIN.ROCK) return true;
    const occ = units.find((u) => u.hp > 0 && u.x === x && u.y === y);
    if (occ && occ !== shooter && occ !== target) return true;
    x += dx;
    y += dy;
  }
  return false;
}
