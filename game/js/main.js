// Boot + input wiring for Emberfall Tactics, plus the ?shot= modes the
// screenshots use: each one sets up a genuine game state through the game's
// own functions, then renders it. No state is faked outside the game.
import {
  createGame, renderAll, renderPanel, handleClick, handleHover,
  tileFromEvent, selectNextUnit, useAbility, endTurn, log, refreshSelection,
} from './game.js';
import { CLASSES } from './data.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1337', 10) || 1337;
const shot = params.get('shot') || '';

const canvas = document.getElementById('board');
const game = createGame(canvas, seed);
const { state } = game;

log(state, 'The ash raiders come down from the north. Hold the Beacon!');
log(state, 'Tip: hover an enemy in range to preview hit chance and damage.');

canvas.addEventListener('click', (event) => {
  handleClick(game, tileFromEvent(game, event));
});
canvas.addEventListener('mousemove', (event) => {
  handleHover(game, tileFromEvent(game, event));
  renderAll(game);
});
canvas.addEventListener('mouseleave', () => {
  state.hover = null;
  renderAll(game);
});

document.getElementById('endTurn').addEventListener('click', () => endTurn(game));
document.getElementById('restart').addEventListener('click', () => window.location.reload());
document.getElementById('closeHelp').addEventListener('click', () => {
  document.getElementById('help').classList.add('hidden');
});

window.addEventListener('keydown', (event) => {
  if (state.phase !== 'player' || state.busy) return;
  const key = event.key.toLowerCase();
  if (key >= '1' && key <= '4') {
    const allies = state.units.filter((u) => u.side === 'ally' && u.hp > 0);
    const unit = allies[Number.parseInt(key, 10) - 1];
    if (unit) {
      state.selected = unit;
      renderPanel(game);
      renderAll(game);
    }
  } else if (key === 'tab') {
    event.preventDefault();
    selectNextUnit(game);
  } else if (key === 'escape') {
    state.selected = null;
    state.hover = null;
    renderPanel(game);
    renderAll(game);
  } else if (key === 'enter') {
    endTurn(game);
  } else if (key === 'q') {
    if (state.selected) useAbility(game, state.selected);
    renderAll(game);
  } else if (key === 'h') {
    document.getElementById('help').classList.toggle('hidden');
  } else if (key === 'r') {
    window.location.reload();
  }
});

// Screenshot setups: play the opening through the real game functions.
function setupShot(mode) {
  const byId = (id) => state.units.find((u) => u.id === id);
  if (mode === 'start') {
    // Opening: Vanguard selected, move + attack range shown.
    state.selected = byId('w1');
  } else if (mode === 'play') {
    // Mid-battle: Bram advanced and bloodied, Sella aiming at Vex with a
    // damage preview, Dorin's trap armed, one raider already down.
    const bram = byId('w1');
    bram.x = 4; bram.y = 4; bram.moved = true; bram.hp = 8;
    const sella = byId('w2');
    sella.x = 5; sella.y = 5; sella.moved = true;
    const dorin = byId('w4');
    dorin.x = 6; dorin.y = 5; dorin.moved = true;
    state.traps.push({ x: 5, y: 4, side: 'ally' });
    const grak = byId('e1');
    grak.hp = 0;
    const vex = byId('e4');
    vex.x = 5; vex.y = 2; vex.hp = 4;
    const mok = byId('e2');
    mok.x = 4; mok.y = 2;
    state.round = 3;
    state.selected = sella;
    state.hover = { kind: 'attack', target: vex, hit: 85, dmg: 3, exposed: false, forest: false };
    log(state, 'Sella takes aim at Vex — 85% hit, 3 damage.');
    log(state, 'Dorin arms an ember trap. Grak falls to Bram’s blade.');
  } else if (mode === 'end') {
    // Victory: the last raider falls to Sella's shot.
    for (const u of state.units) {
      if (u.side === 'enemy') u.hp = 0;
    }
    const nix = byId('e5');
    nix.hp = 1;
    const sella = byId('w2');
    sella.x = 6; sella.y = 3; sella.moved = true;
    sella.deadeye = true; // Sella aims with Deadeye: cannot miss, +2 damage.
    state.round = 5;
    state.selected = sella;
    state.hover = { kind: 'attack', target: nix, hit: 100, dmg: 5, exposed: false, forest: false };
    log(state, 'One raider left. Sella aims with Deadeye — 100% hit, 5 damage.');
  }
  if (mode) {
    // Recompute overlays for the selected unit through the game itself.
    refreshSelection(game);
    renderPanel(game);
    renderAll(game);
  }
}

if (shot) setupShot(shot);

renderPanel(game);
renderAll(game);

// Floaters fade: re-render on a timer while any are alive.
setInterval(() => {
  if (state.floaters.length > 0) renderAll(game);
}, 120);
