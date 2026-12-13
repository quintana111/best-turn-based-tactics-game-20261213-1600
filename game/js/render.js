// Canvas rendering for Emberfall Tactics. Every unit class has its own
// silhouette and colour so the board reads at a glance; the range overlay
// never hides the tiles beneath it.
import { GRID_W, GRID_H, TERRAIN, CLASSES } from './data.js';

export const TILE = 80;
const W = GRID_W * TILE;
const H = GRID_H * TILE;

const TERRAIN_FILL = {
  [TERRAIN.PLAIN]: '#3a2c17',
  [TERRAIN.FOREST]: '#2c4a26',
  [TERRAIN.ROCK]: '#4a4a52',
  [TERRAIN.EMBER]: '#5a2410',
  [TERRAIN.BEACON]: '#6b5316',
};

export function drawBoard(ctx, state) {
  ctx.clearRect(0, 0, W, H);
  drawTerrain(ctx, state);
  if (state.hover) drawHoverPreview(ctx, state);
  drawOverlays(ctx, state);
  drawTraps(ctx, state);
  drawUnits(ctx, state);
  drawFloatingTexts(ctx, state);
}

function drawTerrain(ctx, state) {
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const t = state.terrain[y][x];
      ctx.fillStyle = TERRAIN_FILL[t];
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
      if (t === TERRAIN.FOREST) drawTrees(ctx, x, y);
      if (t === TERRAIN.ROCK) drawRock(ctx, x, y);
      if (t === TERRAIN.EMBER) drawEmbers(ctx, x, y);
      if (t === TERRAIN.BEACON) drawBeacon(ctx, x, y);
    }
  }
}

function drawTrees(ctx, x, y) {
  ctx.fillStyle = '#4c8a3f';
  for (const [ox, oy, r] of [[22, 26, 13], [52, 44, 15], [30, 56, 11]]) {
    ctx.beginPath();
    ctx.arc(x * TILE + ox, y * TILE + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#2c4a26';
  ctx.font = 'bold 10px Trebuchet MS, sans-serif';
  ctx.fillText('FOREST +1', x * TILE + 4, y * TILE + 74);
}

function drawRock(ctx, x, y) {
  ctx.fillStyle = '#6a6a72';
  ctx.beginPath();
  ctx.moveTo(x * TILE + 14, y * TILE + 62);
  ctx.lineTo(x * TILE + 30, y * TILE + 18);
  ctx.lineTo(x * TILE + 58, y * TILE + 26);
  ctx.lineTo(x * TILE + 66, y * TILE + 62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a8a92';
  ctx.beginPath();
  ctx.moveTo(x * TILE + 30, y * TILE + 18);
  ctx.lineTo(x * TILE + 44, y * TILE + 34);
  ctx.lineTo(x * TILE + 34, y * TILE + 40);
  ctx.closePath();
  ctx.fill();
}

function drawEmbers(ctx, x, y) {
  ctx.fillStyle = '#ff7a2f';
  for (const [ox, oy, r] of [[24, 30, 5], [48, 52, 6], [60, 22, 4]]) {
    ctx.beginPath();
    ctx.arc(x * TILE + ox, y * TILE + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffb37a';
  ctx.font = 'bold 11px Trebuchet MS, sans-serif';
  ctx.fillText('EMBER −2 HP', x * TILE + 6, y * TILE + 74);
}

function drawBeacon(ctx, x, y) {
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 16);
  ctx.lineTo(cx + 9, cy + 10);
  ctx.lineTo(cx - 9, cy + 10);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 11px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('BEACON', x * TILE + 16, y * TILE + 74);
}

function drawOverlays(ctx, state) {
  const sel = state.selected;
  if (!sel || sel.side !== 'ally') return;
  const cls = CLASSES[sel.cls];
  // Move range: soft blue wash.
  if (!sel.moved) {
    ctx.fillStyle = 'rgba(87,184,255,0.28)';
    for (const t of state.moveTiles) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
  }
  // Attack range: soft red wash, only on tiles holding an enemy.
  if (!sel.acted) {
    ctx.fillStyle = 'rgba(255,90,90,0.30)';
    for (const t of state.attackTiles) {
      const foe = state.units.find((u) => u.hp > 0 && u.x === t.x && u.y === t.y && u.side === 'enemy');
      if (foe) ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    }
    // Range ring outline around the selected unit.
    ctx.strokeStyle = 'rgba(255,90,90,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    const r = (cls.range + 0.5) * TILE;
    ctx.beginPath();
    ctx.arc(sel.x * TILE + TILE / 2, sel.y * TILE + TILE / 2, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Selected tile marker.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.strokeRect(sel.x * TILE + 3, sel.y * TILE + 3, TILE - 6, TILE - 6);
}

function drawHoverPreview(ctx, state) {
  const h = state.hover;
  if (!h || h.kind !== 'attack' || !h.target) return;
  const t = h.target;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.strokeRect(t.x * TILE + 5, t.y * TILE + 5, TILE - 10, TILE - 10);
  const label = `${h.hit}% hit · ${h.dmg} dmg${h.exposed ? ' · EXPOSED +1' : ''}${h.forest ? ' · FOREST −15%' : ''}`;
  const w = ctx.measureText(label).width + 18;
  const bx = Math.min(Math.max(t.x * TILE - 20, 4), W - w - 4);
  const by = t.y * TILE - 30 < 4 ? t.y * TILE + TILE + 6 : t.y * TILE - 30;
  ctx.fillStyle = 'rgba(10,6,2,0.88)';
  ctx.fillRect(bx, by, w, 24);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 13px Trebuchet MS, sans-serif';
  ctx.fillText(label, bx + 9, by + 17);
}

function drawTraps(ctx, state) {
  for (const trap of state.traps) {
    const cx = trap.x * TILE + TILE / 2;
    const cy = trap.y * TILE + TILE / 2;
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a0e02';
    ctx.font = 'bold 12px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy + 4);
    ctx.textAlign = 'left';
  }
}

function drawUnits(ctx, state) {
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const cls = CLASSES[u.cls];
    const cx = u.x * TILE + TILE / 2;
    const cy = u.y * TILE + TILE / 2;
    // Shadow + body: each class its own silhouette.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cls.color;
    if (u.cls === 'vanguard' || u.cls === 'raider') {
      // Broad shield-body: wide rounded rect.
      roundRect(ctx, cx - 22, cy - 22, 44, 44, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(cx - 22, cy - 2, 44, 6);
    } else if (u.cls === 'ranger' || u.cls === 'raiderArcher') {
      // Slim triangle cloak.
      ctx.beginPath();
      ctx.moveTo(cx, cy - 26);
      ctx.lineTo(cx + 20, cy + 22);
      ctx.lineTo(cx - 20, cy + 22);
      ctx.closePath();
      ctx.fill();
    } else if (u.cls === 'medic') {
      // Round healer with a cross.
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 3, cy - 12, 6, 24);
      ctx.fillRect(cx - 12, cy - 3, 24, 6);
    } else {
      // Sapper: square pack with a fuse dot.
      roundRect(ctx, cx - 20, cy - 20, 40, 40, 6);
      ctx.fill();
      ctx.fillStyle = '#1a0e02';
      ctx.beginPath();
      ctx.arc(cx + 12, cy - 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Symbol letter.
    ctx.fillStyle = '#1a0e02';
    ctx.font = 'bold 20px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    if (u.cls !== 'medic') ctx.fillText(cls.symbol, cx, cy + 7);
    ctx.textAlign = 'left';
    // Name + HP bar.
    ctx.font = 'bold 12px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${u.name}`, u.x * TILE + 6, u.y * TILE + 14);
    const bw = 52;
    const bx = u.x * TILE + 6;
    const by = u.y * TILE + TILE - 12;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(bx, by, bw, 7);
    ctx.fillStyle = u.side === 'ally' ? '#57b8ff' : '#ff5a5a';
    ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 7);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px Trebuchet MS, sans-serif';
    ctx.fillText(`${u.hp}/${u.maxHp}`, bx + bw + 4, by + 7);
    // Acted / moved markers.
    if (u.side === 'ally') {
      ctx.fillStyle = u.acted ? '#888888' : '#ffd166';
      ctx.beginPath();
      ctx.arc(u.x * TILE + TILE - 10, u.y * TILE + 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bulwark shield ring.
    if (u.bulwark) {
      ctx.strokeStyle = '#bfe6ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Deadeye glow.
    if (u.deadeye) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawFloatingTexts(ctx, state) {
  ctx.font = 'bold 18px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x * TILE + TILE / 2, f.y * TILE + 20 - (1 - f.life) * 24);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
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
