// Enemy AI for Emberfall Tactics: role-based, no randomness in target choice
// (the seeded RNG only decides hit rolls). Each raider scores every legal
// move + attack and takes the best one.
import { CLASSES, TERRAIN } from './data.js';
import { reachableTiles, tilesInRange, chebyshev, lineBlocked } from './tactics.js';

// Score one candidate (move to a tile, then act from there) for an enemy.
function scoreCandidate(state, unit, tx, ty) {
  const cls = CLASSES[unit.cls];
  let score = 0;
  const foes = state.units.filter((u) => u.side === 'ally' && u.hp > 0);
  for (const foe of foes) {
    const d = chebyshev(tx, ty, foe.x, foe.y);
    if (d <= cls.range && !lineBlocked(state.terrain, tx, ty, foe.x, foe.y, state.units)) {
      // Prefer the medic first, then the lowest HP, then the closest.
      let value = 10 + (foe.hp <= 4 ? 6 : 0) + (foe.cls === 'medic' ? 5 : 0);
      value += (12 - foe.hp); // lower HP scores higher
      value += Math.max(0, 4 - d); // closer is safer
      if (foe.cls === 'ranger' && d <= cls.range) value += 2;
      score = Math.max(score, value);
    }
  }
  // Archers keep their distance; melee closes in.
  const nearest = Math.min(...foes.map((f) => chebyshev(tx, ty, f.x, f.y)));
  if (cls.range >= 3) score += nearest >= 2 ? 3 : -4;
  else score += Math.max(0, 5 - nearest);
  // Standing on the beacon denies the rally and scores.
  if (state.terrain[ty][tx] === TERRAIN.BEACON) score += 4;
  // Avoid ending a turn on a burning ember tile.
  if (state.terrain[ty][tx] === TERRAIN.EMBER) score -= 6;
  // Avoid ending in a forest the wardens can punish? No: forest defends us too.
  if (state.terrain[ty][tx] === TERRAIN.FOREST) score += 1;
  return score;
}

// Plan one enemy unit's whole turn: { move: {x,y} | null, target: unit | null }.
export function planEnemyTurn(state, unit) {
  const cls = CLASSES[unit.cls];
  const moves = reachableTiles(state, unit);
  let best = { move: null, target: null, score: -Infinity };
  const options = [{ x: unit.x, y: unit.y }, ...moves];
  for (const tile of options) {
    const s = scoreCandidate(state, unit, tile.x, tile.y);
    if (s > best.score) best = { move: tile, target: null, score: s };
  }
  // From the chosen tile, pick the best target in range.
  const fx = best.move.x;
  const fy = best.move.y;
  const foes = state.units.filter((u) => u.side === 'ally' && u.hp > 0);
  let bestTarget = null;
  let bestValue = -Infinity;
  for (const foe of foes) {
    const d = chebyshev(fx, fy, foe.x, foe.y);
    if (d > cls.range) continue;
    if (lineBlocked(state.terrain, fx, fy, foe.x, foe.y, state.units, unit, foe)) continue;
    let value = (foe.cls === 'medic' ? 5 : 0) + (12 - foe.hp) + (foe.hp <= 4 ? 6 : 0);
    if (value > bestValue) { bestValue = value; bestTarget = foe; }
  }
  best.target = bestTarget;
  return best;
}

// Which ally this enemy would strike, for the intent preview.
export function enemyIntent(state, unit) {
  const plan = planEnemyTurn(state, unit);
  return plan.target ? { target: plan.target, from: plan.move } : null;
}
