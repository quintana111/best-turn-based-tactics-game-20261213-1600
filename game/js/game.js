// Game state, turn flow, combat and input for Emberfall Tactics.
import { GRID_W, GRID_H, TERRAIN, CLASSES, buildTerrain, beaconTile, startingUnits } from './data.js';
import { makeRng, rollHit } from './rng.js';
import { inside, chebyshev, unitAt, passable, reachableTiles, tilesInRange, lineBlocked } from './tactics.js';
import { planEnemyTurn } from './ai.js';
import { drawBoard } from './render.js';

const HIT_BASE = 85;
const FOREST_HIT_PENALTY = 15;
const FOREST_DEFENCE = 1;
const EXPOSED_BONUS = 1;

export function createGame(canvas, seed) {
  const state = {
    terrain: buildTerrain(),
    units: [],
    traps: [],
    round: 1,
    phase: 'player', // 'player' | 'enemy' | 'over'
    selected: null,
    moveTiles: [],
    attackTiles: [],
    hover: null,
    floaters: [],
    log: [],
    winner: null,
    rally: false, // beacon held last round: +1 attack this round
    seed,
    rng: makeRng(seed),
    busy: false,
  };
  for (const def of startingUnits()) {
    const cls = CLASSES[def.cls];
    state.units.push({
      ...def,
      maxHp: cls.hp,
      hp: cls.hp,
      moveLeft: cls.move,
      moved: false,
      acted: false,
      cooldown: 0,
      bulwark: false,
      deadeye: false,
    });
  }
  return { state, canvas, ctx: canvas.getContext('2d') };
}

export function log(state, text) {
  state.log.unshift(text);
  if (state.log.length > 40) state.log.pop();
  const box = document.getElementById('logLines');
  if (box) {
    const div = document.createElement('div');
    div.textContent = text;
    box.prepend(div);
    while (box.children.length > 40) box.removeChild(box.lastChild);
  }
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, life: 1 });
}

export function hitChance(state, attacker, target) {
  let chance = HIT_BASE;
  let forest = false;
  if (state.terrain[target.y][target.x] === TERRAIN.FOREST) {
    chance -= FOREST_HIT_PENALTY;
    forest = true;
  }
  if (attacker.deadeye) chance = 100;
  return { chance, forest };
}

function damageOf(state, attacker, target) {
  const cls = CLASSES[attacker.cls];
  let dmg = cls.atk + (state.rally && attacker.side === 'ally' ? 1 : 0);
  if (attacker.deadeye) dmg += 2; // Deadeye: +2 damage on the aimed shot.
  let exposed = false;
  if (target.acted) { dmg += EXPOSED_BONUS; exposed = true; }
  if (state.terrain[target.y][target.x] === TERRAIN.FOREST) dmg = Math.max(1, dmg - FOREST_DEFENCE);
  if (target.bulwark) dmg = Math.max(1, dmg - 3);
  return { dmg, exposed };
}

export function attackPreview(state, attacker, target) {
  const { chance, forest } = hitChance(state, attacker, target);
  const { dmg, exposed } = damageOf(state, attacker, target);
  return { hit: chance, dmg, exposed, forest };
}

function applyDamage(state, target, dmg, sourceName) {
  target.hp = Math.max(0, target.hp - dmg);
  addFloater(state, target.x, target.y, `-${dmg}`, '#ff6a6a');
  log(state, `${sourceName} hits ${target.name} for ${dmg}. (${target.hp}/${target.maxHp})`);
  if (target.hp <= 0) log(state, `${target.name} falls!`);
}

export function doAttack(game, attacker, target) {
  const { state } = game;
  const prev = attackPreview(state, attacker, target);
  attacker.acted = true;
  attacker.deadeye = false;
  if (rollHit(state.rng, prev.hit)) {
    applyDamage(state, target, prev.dmg, attacker.name);
    if (attacker.cls === 'sapper') splashDamage(game, attacker, target);
  } else {
    addFloater(state, target.x, target.y, 'MISS', '#cccccc');
    log(state, `${attacker.name} shoots at ${target.name} — a miss! (${prev.hit}% chance)`);
    if (prev.forest) log(state, `The forest cover saved ${target.name} (−15% to be hit).`);
  }
  afterAction(game);
}

function splashDamage(game, attacker, target) {
  const { state } = game;
  for (const u of state.units) {
    if (u.hp <= 0 || u === target || u === attacker) continue;
    if (chebyshev(u.x, u.y, target.x, target.y) === 1) {
      const dmg = Math.max(1, 2 + (state.rally && attacker.side === 'ally' ? 1 : 0));
      applyDamage(state, u, dmg, `${attacker.name}'s blast`);
    }
  }
}

function healUnit(state, target, amount, sourceName) {
  const healed = Math.min(target.maxHp - target.hp, amount);
  target.hp += healed;
  addFloater(state, target.x, target.y, `+${healed}`, '#7fe0a8');
  log(state, `${sourceName} heals ${target.name} for ${healed}. (${target.hp}/${target.maxHp})`);
}

function selectUnit(game, unit) {
  const { state } = game;
  state.selected = unit;
  refreshSelection(game);
  renderPanel(game);
}

export function refreshSelection(game) {
  const { state } = game;
  const sel = state.selected;
  state.moveTiles = [];
  state.attackTiles = [];
  if (!sel || sel.hp <= 0 || sel.side !== 'ally') return;
  if (!sel.moved) state.moveTiles = reachableTiles(state, sel);
  if (!sel.acted) {
    const cls = CLASSES[sel.cls];
    state.attackTiles = tilesInRange(sel.x, sel.y, cls.range).filter((t) => {
      const foe = unitAt(state, t.x, t.y);
      return foe && foe.side === 'enemy' && !lineBlocked(state.terrain, sel.x, sel.y, t.x, t.y, state.units, sel, foe);
    });
  }
}

function moveUnit(game, unit, x, y) {
  const { state } = game;
  unit.x = x;
  unit.y = y;
  unit.moved = true;
  unit.moveLeft = 0;
  const trap = state.traps.findIndex((t) => t.x === x && t.y === y);
  if (trap >= 0) {
    state.traps.splice(trap, 1);
    log(state, `${unit.name} triggers an ember trap!`);
    applyDamage(state, unit, 4, 'Ember trap');
  }
  refreshSelection(game);
  renderPanel(game);
}

export function useAbility(game, unit) {
  const { state } = game;
  if (!unit || unit.cooldown > 0 || unit.acted) return false;
  const cls = CLASSES[unit.cls];
  const key = cls.ability.key;
  if (key === 'bulwark') {
    unit.bulwark = true;
    unit.acted = true;
    unit.cooldown = 3;
    log(state, `${unit.name} raises Bulwark (+3 defence until next turn).`);
  } else if (key === 'deadeye') {
    unit.deadeye = true;
    unit.cooldown = 3;
    log(state, `${unit.name} takes aim — Deadeye: the next shot cannot miss (+2 damage).`);
    renderPanel(game);
    refreshSelection(game);
    return true;
  } else if (key === 'rally') {
    let healed = 0;
    for (const ally of state.units) {
      if (ally.side === 'ally' && ally.hp > 0 && ally !== unit && chebyshev(ally.x, ally.y, unit.x, unit.y) === 1) {
        healUnit(state, ally, 3, unit.name);
        healed++;
      }
    }
    if (healed === 0) { log(state, `${unit.name}'s Rally finds no wounded ally beside her.`); return false; }
    unit.acted = true;
    unit.cooldown = 3;
  } else if (key === 'trap') {
    const spot = state.moveTiles.find((t) => chebyshev(t.x, t.y, unit.x, unit.y) === 1)
      || { x: unit.x, y: unit.y };
    if (unitAt(state, spot.x, spot.y)) { log(state, 'No free tile beside Dorin for a trap.'); return false; }
    state.traps.push({ x: spot.x, y: spot.y, side: 'ally' });
    unit.acted = true;
    unit.cooldown = 3;
    log(state, `${unit.name} arms an ember trap at (${spot.x + 1}, ${spot.y + 1}).`);
  }
  afterAction(game);
  return true;
}

// Medic's basic action is a heal instead of an attack when aimed at an ally.
export function doHeal(game, medic, target) {
  const { state } = game;
  medic.acted = true;
  healUnit(state, target, 4, medic.name);
  afterAction(game);
}

function afterAction(game) {
  const { state } = game;
  refreshSelection(game);
  renderPanel(game);
  checkEnd(game);
  if (state.phase === 'player' && state.units.filter((u) => u.side === 'ally' && u.hp > 0).every((u) => u.acted)) {
    log(state, 'Every warden has acted — ending the round.');
    setTimeout(() => endTurn(game), 450);
  }
}

function checkEnd(game) {
  const { state } = game;
  const allies = state.units.filter((u) => u.side === 'ally' && u.hp > 0);
  const enemies = state.units.filter((u) => u.side === 'enemy' && u.hp > 0);
  if (enemies.length === 0) return endGame(game, 'ally');
  if (allies.length === 0) return endGame(game, 'enemy');
}

function endGame(game, winner) {
  const { state } = game;
  state.phase = 'over';
  state.winner = winner;
  state.selected = null;
  const banner = document.getElementById('banner');
  if (banner) {
    banner.classList.remove('hidden');
    banner.innerHTML = winner === 'ally'
      ? `<div class="card"><h2>VICTORY</h2><p>The last ash raider falls. The Ember Beacon burns bright again — the wardens hold the pass in ${state.round} round${state.round > 1 ? 's' : ''}.</p><button id="againBtn">Play again</button></div>`
      : `<div class="card"><h2>DEFEAT</h2><p>The wardens have fallen and the beacon gutters out. The ash wastes take the pass — try a new plan.</p><button id="againBtn">Try again</button></div>`;
    const btn = document.getElementById('againBtn');
    if (btn) btn.addEventListener('click', () => window.location.reload());
  }
  log(state, winner === 'ally' ? 'Victory! The beacon is safe.' : 'Defeat — the wardens have fallen.');
  renderAll(game);
}

export function endTurn(game) {
  const { state } = game;
  if (state.phase !== 'player' || state.busy) return;
  state.phase = 'enemy';
  state.selected = null;
  state.moveTiles = [];
  state.attackTiles = [];
  state.busy = true;
  log(state, `— Round ${state.round}: the raiders move —`);
  renderAll(game);
  runEnemyPhase(game);
}

async function runEnemyPhase(game) {
  const { state } = game;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const enemy of state.units.filter((u) => u.side === 'enemy' && u.hp > 0)) {
    if (state.phase !== 'enemy') return;
    burnStep(game, enemy);
    if (enemy.hp <= 0) continue;
    const plan = planEnemyTurn(state, enemy);
    if (plan.move && (plan.move.x !== enemy.x || plan.move.y !== enemy.y)) {
      enemy.x = plan.move.x;
      enemy.y = plan.move.y;
      enemy.moved = true;
      log(state, `${enemy.name} advances to (${enemy.x + 1}, ${enemy.y + 1}).`);
      renderAll(game);
      await sleep(420);
    }
    if (plan.target && plan.target.hp > 0) {
      enemy.acted = true;
      const prev = attackPreview(state, enemy, plan.target);
      if (rollHit(state.rng, prev.hit)) {
        applyDamage(state, plan.target, prev.dmg, enemy.name);
      } else {
        addFloater(state, plan.target.x, plan.target.y, 'MISS', '#cccccc');
        log(state, `${enemy.name} misses ${plan.target.name} (${prev.hit}%).`);
      }
      renderAll(game);
      await sleep(420);
    }
    if (state.units.filter((u) => u.side === 'ally' && u.hp > 0).length === 0) {
      checkEnd(game);
      state.busy = false;
      return;
    }
  }
  startPlayerRound(game);
}

function burnStep(game, unit) {
  const { state } = game;
  if (state.terrain[unit.y][unit.x] === TERRAIN.EMBER && unit.hp > 0) {
    applyDamage(state, unit, 2, 'Ember ground');
  }
}

function startPlayerRound(game) {
  const { state } = game;
  state.round += 1;
  state.phase = 'player';
  state.busy = false;
  // Beacon rally: an ally standing on the beacon rallies the squad.
  const b = beaconTile();
  const holder = state.units.find((u) => u.side === 'ally' && u.hp > 0 && u.x === b.x && u.y === b.y);
  state.rally = !!holder;
  if (holder) log(state, `${holder.name} holds the Beacon — the squad rallies (+1 attack this round)!`);
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const cls = CLASSES[u.cls];
    u.moved = false;
    u.acted = false;
    u.moveLeft = cls.move;
    u.bulwark = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.side === 'ally') burnStep(game, u);
  }
  document.getElementById('roundInfo').textContent = `Round ${state.round} — Your turn`;
  log(state, `— Round ${state.round}: your turn —`);
  checkEnd(game);
  renderAll(game);
}

export function renderPanel(game) {
  const { state } = game;
  const card = document.getElementById('unitCard');
  const box = document.getElementById('abilityBox');
  const sel = state.selected;
  if (!sel || sel.hp <= 0) {
    card.innerHTML = '<h2>Select a unit</h2><p>Click one of your ember wardens, then click a highlighted tile to move, or an enemy in range to attack.</p>';
    box.innerHTML = '';
    renderTurnOrder(game);
    return;
  }
  const cls = CLASSES[sel.cls];
  card.innerHTML = `<h2>${sel.name} — ${cls.name} ${sel.side === 'enemy' ? '(enemy)' : ''}</h2>
    <p>${cls.blurb}</p>
    <p><span class="stat">HP ${sel.hp}/${sel.maxHp}</span> · <span class="stat">Move ${cls.move}</span> · <span class="stat">Range ${cls.range}</span> · <span class="stat">Attack ${cls.atk}</span></p>
    <p>${sel.moved ? 'Moved ✓' : 'Ready to move'} · ${sel.acted ? 'Acted ✓' : 'Ready to act'}${sel.cooldown > 0 ? ` · Ability ready in ${sel.cooldown} round${sel.cooldown > 1 ? 's' : ''}` : ''}</p>`;
  if (sel.side === 'ally' && cls.ability) {
    box.innerHTML = `<button id="abilityBtn" ${sel.cooldown > 0 || sel.acted ? 'disabled' : ''}>${cls.ability.name} (Q) — ${cls.ability.desc}${sel.cooldown > 0 ? ` — ${sel.cooldown} round${sel.cooldown > 1 ? 's' : ''} left` : ''}</button>`;
    const btn = document.getElementById('abilityBtn');
    if (btn) btn.addEventListener('click', () => useAbility(game, sel));
  } else {
    box.innerHTML = '';
  }
  renderTurnOrder(game);
}

export function renderTurnOrder(game) {
  const { state } = game;
  const bar = document.getElementById('turnOrder');
  if (!bar) return;
  const order = [...state.units]
    .filter((u) => u.hp > 0)
    .sort((a, b) => (CLASSES[b.cls].move - CLASSES[a.cls].move) || a.name.localeCompare(b.name));
  bar.innerHTML = order.map((u) => {
    const current = state.selected === u;
    const done = u.side === 'ally' && u.acted;
    return `<span class="turnChip ${u.side} ${current ? 'current' : ''} ${done ? 'done' : ''}">${u.name} · ${CLASSES[u.cls].short} <span class="hp">${u.hp}/${u.maxHp}</span></span>`;
  }).join('') || '<span class="turnChip">No units left</span>';
}

export function renderAll(game) {
  const { state, ctx } = game;
  drawBoard(ctx, state);
  const info = document.getElementById('roundInfo');
  if (info && state.phase === 'player') info.textContent = `Round ${state.round} — Your turn${state.rally ? ' · RALLIED +1 attack' : ''}`;
  if (info && state.phase === 'enemy') info.textContent = `Round ${state.round} — Raiders' turn…`;
  if (info && state.phase === 'over') info.textContent = state.winner === 'ally' ? 'Victory!' : 'Defeat';
  renderTurnOrder(game);
  // Age floaters.
  state.floaters = state.floaters.filter((f) => (f.life -= 0.06) > 0);
}

export function tileFromEvent(game, event) {
  const rect = game.canvas.getBoundingClientRect();
  const scaleX = game.canvas.width / rect.width;
  const scaleY = game.canvas.height / rect.height;
  const x = Math.floor(((event.clientX - rect.left) * scaleX) / 80);
  const y = Math.floor(((event.clientY - rect.top) * scaleY) / 80);
  if (!inside(x, y)) return null;
  return { x, y };
}

export function handleClick(game, tile) {
  const { state } = game;
  if (!tile || state.phase !== 'player' || state.busy) return;
  const clicked = unitAt(state, tile.x, tile.y);
  const sel = state.selected;
  if (clicked && clicked.side === 'ally' && clicked.hp > 0) {
    selectUnit(game, clicked);
    renderAll(game);
    return;
  }
  if (sel && sel.side === 'ally' && sel.hp > 0) {
    // Attack an enemy in range.
    if (clicked && clicked.side === 'enemy' && !sel.acted) {
      const inRange = chebyshev(sel.x, sel.y, clicked.x, clicked.y) <= CLASSES[sel.cls].range
        && !lineBlocked(state.terrain, sel.x, sel.y, clicked.x, clicked.y, state.units, sel, clicked);
      if (inRange) {
        doAttack(game, sel, clicked);
        renderAll(game);
        return;
      }
      log(state, `${clicked.name} is out of reach or behind cover.`);
    }
    // Medic heals an ally in range.
    if (clicked && clicked.side === 'ally' && sel.cls === 'medic' && clicked !== sel && !sel.acted) {
      if (chebyshev(sel.x, sel.y, clicked.x, clicked.y) <= CLASSES.medic.range) {
        doHeal(game, sel, clicked);
        renderAll(game);
        return;
      }
    }
    // Move to a highlighted tile.
    if (!sel.moved && state.moveTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      moveUnit(game, sel, tile.x, tile.y);
      renderAll(game);
      return;
    }
    if (!sel.moved) log(state, 'That tile is out of reach — blue tiles are where this unit can move.');
  }
  if (clicked && clicked.side === 'enemy') {
    selectUnit(game, clicked);
    renderAll(game);
  }
}

export function handleHover(game, tile) {
  const { state } = game;
  state.hover = null;
  if (!tile || state.phase !== 'player') return;
  const sel = state.selected;
  if (!sel || sel.side !== 'ally' || sel.acted) return;
  const target = unitAt(state, tile.x, tile.y);
  if (target && target.side === 'enemy') {
    const inRange = chebyshev(sel.x, sel.y, target.x, target.y) <= CLASSES[sel.cls].range
      && !lineBlocked(state.terrain, sel.x, sel.y, target.x, target.y, state.units, sel, target);
    if (inRange) state.hover = { kind: 'attack', target, ...attackPreview(state, sel, target) };
  }
}

export function selectNextUnit(game) {
  const { state } = game;
  const ready = state.units.filter((u) => u.side === 'ally' && u.hp > 0 && (!u.moved || !u.acted));
  if (ready.length === 0) return;
  const idx = ready.indexOf(state.selected);
  selectUnit(game, ready[(idx + 1) % ready.length]);
  renderAll(game);
}
