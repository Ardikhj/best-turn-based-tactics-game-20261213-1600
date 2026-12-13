// Rendering: the whole game is drawn on one 1280x720 canvas — marsh board,
// unit silhouettes, range overlays, side panel, turn-order strip and overlays.
// Terrain texture is procedural and seeded per tile, so the marsh looks
// hand-scattered but never flickers between frames.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TERRAIN, MAX_TURNS } from './config.js';
import { terrainAt, unitAt, byId, alive } from './state.js';
import { cls, preview } from './rules.js';
import { turnOrder } from './ai.js';

export const W = 1280, H = 720;
export const BUTTONS = [
  { id: 'end', label: 'END TURN  [E]', x: 836, y: 600, w: 196, h: 44 },
  { id: 'wait', label: 'WAIT  [Space]', x: 1044, y: 600, w: 186, h: 44 },
  { id: 'restart', label: 'RESTART  [R]', x: 836, y: 654, w: 196, h: 40 },
  { id: 'sound', label: 'SOUND  [M]', x: 1044, y: 654, w: 186, h: 40 },
];

const px = x => BOARD_X + x * TILE;
const py = y => BOARD_Y + y * TILE;
const cx = x => px(x) + TILE / 2;
const cy = y => py(y) + TILE / 2;

// Deterministic per-tile scatter.
function scatter(x, y, n) {
  let s = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  s = (s ^ (s >> 13)) * 1274126177 >>> 0;
  return ((s ^ (s >> 16)) >>> 0) / 4294967296;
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

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

const TILE_COLORS = {
  '.': ['#7d9b6a', '#74925f'],
  'm': ['#6b5a43', '#63523c'],
  'r': ['#5d8a5e', '#548055'],
  '^': ['#8d8fa3', '#7f8196'],
  '~': ['#2e6f8e', '#2a6582'],
  'B': ['#a8894f', '#9c7d45'],
};

function drawTerrain(ctx, g, now) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = terrainAt(x, y);
    const [a, b] = TILE_COLORS[t];
    ctx.fillStyle = (x + y) % 2 ? a : b;
    ctx.fillRect(px(x), py(y), TILE, TILE);
    // Scattered detail per terrain type.
    for (let i = 0; i < 5; i++) {
      const sx = px(x) + 6 + scatter(x, y, i) * (TILE - 12);
      const sy = py(y) + 6 + scatter(x, y, i + 9) * (TILE - 12);
      if (t === '~') {
        ctx.strokeStyle = 'rgba(190,235,255,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const wob = Math.sin(now / 700 + x + i) * 3;
        ctx.moveTo(sx - 7, sy + wob); ctx.quadraticCurveTo(sx, sy - 3 + wob, sx + 7, sy + wob);
        ctx.stroke();
      } else if (t === 'r') {
        ctx.strokeStyle = i % 2 ? '#3f6b3a' : '#86b06a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 9);
        ctx.quadraticCurveTo(sx + 2, sy, sx + (scatter(x, y, i + 20) * 8 - 4), sy - 12);
        ctx.stroke();
      } else if (t === 'm') {
        ctx.fillStyle = 'rgba(46,36,24,0.35)';
        ctx.beginPath(); ctx.ellipse(sx, sy, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      } else if (t === '^') {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(sx - 8, sy + 6); ctx.lineTo(sx, sy - 8); ctx.lineTo(sx + 8, sy + 6);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,220,0.20)';
        ctx.fillRect(sx, sy, 3, 3);
      }
    }
    if (t === 'B') drawBeacon(ctx, x, y, g, now);
    ctx.strokeStyle = 'rgba(20,34,28,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px(x) + 0.5, py(y) + 0.5, TILE - 1, TILE - 1);
  }
}

function drawBeacon(ctx, x, y, g, now) {
  const bx = cx(x), by = cy(y);
  const glow = 26 + Math.sin(now / 420) * 5 + g.beaconHolds * 8;
  const grad = ctx.createRadialGradient(bx, by, 2, bx, by, glow + 18);
  grad.addColorStop(0, 'rgba(255,214,110,0.85)');
  grad.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(bx, by, glow + 18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3a20';
  ctx.fillRect(bx - 3, by - 4, 6, 22);
  ctx.fillStyle = '#ffd66e';
  roundRect(ctx, bx - 8, by - 22, 16, 18, 4); ctx.fill();
  ctx.strokeStyle = '#7a5c1e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(bx, by - 13, 4.4, 0, Math.PI * 2); ctx.fill();
}

// Each class is a distinct silhouette with its tool of trade, drawn from shapes.
function drawUnitShape(ctx, u, x, y, s, now) {
  const c = cls(u);
  const bobY = Math.sin(now / 480 + u.bob) * 1.6;
  y += bobY;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 20 - bobY, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? '#ffe9a8' : '#ff9db1';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(0, 19 - bobY, 18, 6.4, 0, 0, Math.PI * 2); ctx.stroke();
  const body = (w, h, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-w, 18); ctx.quadraticCurveTo(-w, -h * 0.4, 0, -h);
    ctx.quadraticCurveTo(w, -h * 0.4, w, 18); ctx.closePath(); ctx.fill();
  };
  const head = (r, col, hy = -14) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(0, hy, r, 0, Math.PI * 2); ctx.fill();
  };
  ctx.lineCap = 'round';
  switch (c.shape) {
    case 'banner': {
      body(13, 10, c.dark); head(7.5, '#f2c894');
      ctx.strokeStyle = '#5a3d14'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(11, 18); ctx.lineTo(11, -30); ctx.stroke();
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(11, -30); ctx.lineTo(30, -24); ctx.lineTo(11, -16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(17, -23, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'harpoon': {
      body(11, 10, c.dark); head(7, '#e8b48a');
      ctx.strokeStyle = '#d9e6ea'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(20, -24); ctx.stroke();
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(20, -24); ctx.lineTo(13, -22); ctx.lineTo(18, -15); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-14, 14); ctx.quadraticCurveTo(-22, 2, -16, -8); ctx.stroke();
      break;
    }
    case 'wave': {
      body(12, 12, c.dark); head(7, '#c98d64');
      ctx.strokeStyle = c.color; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(15, -8, 9, Math.PI * 0.9, Math.PI * 2.15); ctx.stroke();
      ctx.beginPath(); ctx.arc(15, 4, 7, Math.PI * 1.1, Math.PI * 2.3); ctx.stroke();
      ctx.fillStyle = '#bff5dc'; ctx.beginPath(); ctx.arc(15, -19, 3.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spark': {
      body(11, 10, '#4a2c1c'); head(7, '#8a5a3b');
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(-9, -18); ctx.lineTo(9, -18); ctx.lineTo(0, -30); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffb37a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(19, -12); ctx.stroke();
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath(); ctx.arc(20, -15, 4.6 + Math.sin(now / 160) * 1.1, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'hood': {
      body(10, 12, c.dark);
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.moveTo(-9, -6); ctx.quadraticCurveTo(0, -26, 10, -8);
      ctx.quadraticCurveTo(4, -13, -2, -12); ctx.quadraticCurveTo(-7, -11, -9, -6); ctx.fill();
      head(5.6, '#e8c39a', -10);
      ctx.strokeStyle = '#e8f2c8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(9, 8); ctx.lineTo(21, -2); ctx.stroke();
      break;
    }
    case 'husk': {
      body(13, 8, c.dark); head(7.4, '#cbb8e8', -11);
      ctx.strokeStyle = c.color; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(-20, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(20, 14); ctx.stroke();
      ctx.fillStyle = '#2a1c44';
      ctx.beginPath(); ctx.arc(-2.6, -12, 1.7, 0, Math.PI * 2); ctx.arc(2.6, -12, 1.7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spitter': {
      body(12, 6, c.dark);
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.ellipse(0, -12, 10, 8.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e6f7a8';
      ctx.beginPath(); ctx.ellipse(0, -8, 5.4, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#33400f';
      ctx.beginPath(); ctx.arc(-4, -16, 1.9, 0, Math.PI * 2); ctx.arc(4, -16, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(184,217,79,0.8)';
      ctx.beginPath(); ctx.arc(12, -20 + Math.sin(now / 300) * 2, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'brute': {
      body(19, 14, c.dark); head(8.6, '#d98a9a', -17);
      ctx.strokeStyle = c.color; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-25, 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(25, 16); ctx.stroke();
      ctx.fillStyle = '#57101f';
      ctx.beginPath(); ctx.arc(-3, -18, 2, 0, Math.PI * 2); ctx.arc(3, -18, 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f2c4ce'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-5, -11); ctx.lineTo(-3, -6); ctx.moveTo(5, -11); ctx.lineTo(3, -6); ctx.stroke();
      break;
    }
    case 'wraith': {
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = c.dark;
      ctx.beginPath();
      ctx.moveTo(-12, 18); ctx.quadraticCurveTo(-13, -16, 0, -22);
      ctx.quadraticCurveTo(13, -16, 12, 18);
      ctx.lineTo(7, 11); ctx.lineTo(2, 18); ctx.lineTo(-3, 11); ctx.lineTo(-8, 18);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.arc(-3.4, -13, 2.2, 0, Math.PI * 2); ctx.arc(3.4, -13, 2.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawUnits(ctx, g, ui, now) {
  for (const u of g.units) {
    if (u.dead) continue;
    const spent = u.side === 'player' && u.acted && g.phase === 'player';
    ctx.save();
    if (spent) ctx.globalAlpha = 0.55;
    if (ui.selected && ui.selected.id === u.id) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      const r = 27 + Math.sin(now / 220) * 2.4;
      ctx.beginPath(); ctx.ellipse(cx(u.x), cy(u.y) + 14, r, r * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    }
    drawUnitShape(ctx, u, cx(u.x), cy(u.y), 1, now);
    ctx.restore();
    if (now - u.flash < 220) {
      ctx.fillStyle = 'rgba(255,80,80,0.35)';
      ctx.beginPath(); ctx.arc(cx(u.x), cy(u.y), 24, 0, Math.PI * 2); ctx.fill();
    }
    // HP bar + numbers, poison drop.
    const w = 46, x0 = cx(u.x) - w / 2, y0 = py(u.y) + 3;
    ctx.fillStyle = 'rgba(10,18,16,0.72)';
    roundRect(ctx, x0 - 1, y0 - 1, w + 2, 9, 3); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#6fe07a' : frac > 0.25 ? '#ffd166' : '#ff6b6b';
    if (frac > 0) { roundRect(ctx, x0, y0, w * frac, 7, 3); ctx.fill(); }
    text(ctx, `${u.hp}`, cx(u.x), y0 + 3.6, 9.5, '#ffffff', 'center', '800');
    if (u.poison) text(ctx, '☠', px(u.x) + TILE - 9, py(u.y) + 12, 13, '#b8d94f', 'center', '800');
    if (u.side === 'player' && !u.acted && g.phase === 'player')
      text(ctx, '◆', px(u.x) + 10, py(u.y) + 12, 11, '#ffe9a8', 'center', '800');
  }
}

function drawOverlays(ctx, g, ui, now) {
  if (ui.reach) {
    for (const t of ui.reach.values()) {
      if (ui.selected && t.x === ui.selected.x && t.y === ui.selected.y) continue;
      ctx.fillStyle = 'rgba(64,150,255,0.48)';
      ctx.fillRect(px(t.x) + 2, py(t.y) + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath(); ctx.arc(cx(t.x), cy(t.y), 4.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (ui.attack) {
    for (const t of ui.attack) {
      const occ = unitAt(g, t.x, t.y);
      ctx.fillStyle = occ && occ.side === 'enemy' ? 'rgba(255,60,60,0.5)' : 'rgba(255,60,60,0.30)';
      ctx.fillRect(px(t.x) + 2, py(t.y) + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,110,0.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px(t.x) + 2.5, py(t.y) + 2.5, TILE - 5, TILE - 5);
      if (occ && occ.side === 'enemy') {
        ctx.strokeStyle = '#ffdf6b'; ctx.lineWidth = 2.6;
        ctx.strokeRect(px(t.x) + 3, py(t.y) + 3, TILE - 6, TILE - 6);
      }
    }
  }
  if (ui.heals) {
    for (const t of ui.heals) {
      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3;
      ctx.strokeRect(px(t.x) + 4, py(t.y) + 4, TILE - 8, TILE - 8);
      text(ctx, '+', cx(t.x), py(t.y) + 14, 18, '#7dffb0', 'center', '800');
    }
  }
  // Keyboard cursor.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.6;
  const x0 = px(g.cursor.x), y0 = py(g.cursor.y), L = 15;
  for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x0 + sx * TILE + dx * 3, y0 + sy * TILE + dy * (L + 3));
    ctx.lineTo(x0 + sx * TILE + dx * 3, y0 + sy * TILE + dy * 3);
    ctx.lineTo(x0 + sx * TILE + dx * (L + 3), y0 + sy * TILE + dy * 3);
    ctx.stroke();
  }
  // Projectiles and floating combat text.
  g.projectiles = g.projectiles.filter(p => now - p.born < 340);
  for (const p of g.projectiles) {
    const t = (now - p.born) / 340;
    const x = cx(p.x0) + (cx(p.x1) - cx(p.x0)) * t;
    const y = cy(p.y0) - 14 + (cy(p.y1) - cy(p.y0)) * t - Math.sin(t * Math.PI) * 22;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - (cx(p.x1) - cx(p.x0)) * 0.08, y + 4); ctx.lineTo(x, y); ctx.stroke();
  }
  g.floaters = g.floaters.filter(f => now - f.born < 1300);
  for (const f of g.floaters) {
    const t = (now - f.born) / 1300;
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    ctx.font = '800 21px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,16,14,0.85)';
    const fy = cy(f.y) - 26 - t * 30;
    ctx.strokeText(f.text, cx(f.x), fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx(f.x), fy);
    ctx.restore();
  }
}

function wrap(ctx, str, x, y, maxW, size, color, lh = 17) {
  ctx.font = `600 ${size}px "Trebuchet MS", sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color); yy += lh; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) { text(ctx, line.trim(), x, yy, size, color); yy += lh; }
  return yy;
}

function drawPanel(ctx, g, ui) {
  const X = 812, Wd = 442;
  ctx.fillStyle = 'rgba(16,28,30,0.92)';
  roundRect(ctx, X, 96, Wd, 492, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,110,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  let y = 122;
  text(ctx, 'OBJECTIVE', X + 22, y, 13, '#ffd66e', 'left', '800'); y += 22;
  y = wrap(ctx, `Break the Mire Host (${alive(g, 'enemy').length} left) — or hold the Lantern Beacon at the end of 2 of your turns (${g.beaconHolds}/2). The tide drowns the marsh after turn ${MAX_TURNS}.`,
           X + 22, y, Wd - 44, 14.5, '#e8f2ec', 19);
  y += 8;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.moveTo(X + 22, y); ctx.lineTo(X + Wd - 22, y); ctx.stroke();
  y += 24;

  const focus = ui.hoverUnit || ui.selected;
  if (focus) {
    const c = cls(focus);
    drawUnitShape(ctx, focus, X + 48, y + 26, 1.15, performance.now());
    text(ctx, `${focus.name} — ${c.name}`, X + 92, y + 4, 20, focus.side === 'player' ? '#ffe9a8' : '#ffb3c2', 'left', '800');
    text(ctx, `HP ${focus.hp}/${focus.maxHp} · Move ${c.move} · Range ${c.min}–${c.max}`,
         X + 92, y + 28, 14, '#cfe3da');
    text(ctx, `Damage ${c.dmg} · Hit ${c.hit}% · Armour ${c.armor}`,
         X + 92, y + 49, 14, '#cfe3da');
    y += 72;
    y = wrap(ctx, c.ability, X + 22, y, Wd - 44, 13.5, '#a9c8bc', 17);
    if (focus.poison) { text(ctx, `Poisoned: -${focus.poison} HP at its next turn.`, X + 22, y, 13.5, '#b8d94f'); y += 18; }
    if (focus.side === 'player' && g.phase === 'player')
      text(ctx, focus.acted ? 'Already acted this turn.' : focus.moved ? 'Moved — now attack, mend, or Wait.' : 'Ready. Blue = move, red = attack range.',
           X + 22, y, 13.5, '#8fd0ff'), y += 18;
  } else {
    text(ctx, 'Select a lantern-keeper', X + 22, y + 6, 19, '#ffe9a8', 'left', '800');
    y = wrap(ctx, 'Click a unit (or Tab through them) to see its blue move tiles and red attack range. Hover an enemy in range for the exact damage preview. Reeds give cover, lantern stone is high ground, mud slows you, and the tide channel cannot be crossed.',
             X + 22, y + 34, Wd - 44, 14, '#cfe3da', 19);
  }
  y += 6;

  // Damage preview card.
  if (ui.preview && ui.selected && ui.hoverUnit) {
    const p = ui.preview;
    ctx.fillStyle = 'rgba(94,32,32,0.55)';
    roundRect(ctx, X + 18, y, Wd - 36, 86, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,130,0.6)'; ctx.stroke();
    text(ctx, `${ui.selected.name} → ${ui.hoverUnit.name}:  ${p.dmg} dmg · ${p.hit}% hit${p.kill ? ' · LETHAL' : ''}`,
         X + 34, y + 20, 16.5, '#ffe1d6', 'left', '800');
    text(ctx, p.counter ? `Counter if it survives: ${p.counter} dmg` : 'No counterattack.', X + 34, y + 43, 13.5, '#f2c4b8');
    wrap(ctx, p.notes.length ? p.notes.join(' · ') : 'Clean shot, no modifiers.', X + 34, y + 64, Wd - 68, 12.5, '#e8b8ac', 15);
    y += 96;
  }

  // Terrain under the cursor.
  const t = TERRAIN[terrainAt(g.cursor.x, g.cursor.y)];
  text(ctx, `${t.name}: ${t.desc}`, X + 22, 552, 13, '#9fc4b4');
  // Battle log.
  let ly = 470;
  text(ctx, 'BATTLE LOG', X + 22, ly, 12, '#ffd66e', 'left', '800'); ly += 19;
  for (const line of g.log.slice(-4)) {
    ly = wrap(ctx, '• ' + line, X + 22, ly, Wd - 44, 12.5, '#b9d2c7', 15.5);
  }
  if (ly > 545) { /* log may reach the terrain line on long entries; both stay readable */ }
}

function drawChrome(ctx, g, ui, now) {
  // Top bar.
  const grad = ctx.createLinearGradient(0, 0, 0, 84);
  grad.addColorStop(0, '#12292e'); grad.addColorStop(1, '#0c1d22');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, 84);
  ctx.fillStyle = '#ffd66e'; ctx.fillRect(0, 82, W, 2.5);
  text(ctx, 'LANTERNS OF THE SALTMARSH', 26, 30, 27, '#ffe9a8', 'left', '800');
  text(ctx, 'A turn-based tactics battle for the last dry light', 27, 60, 14, '#9fc4b4');
  const phaseLabel = { briefing: 'BRIEFING', player: 'YOUR TURN', enemy: 'MIRE HOST TURN',
                       won: 'VICTORY', lost: 'DEFEAT' }[g.phase];
  ctx.fillStyle = g.phase === 'enemy' ? 'rgba(150,40,60,0.85)' : 'rgba(30,90,70,0.9)';
  roundRect(ctx, 690, 16, 262, 52, 12); ctx.fill();
  text(ctx, `TURN ${g.turn}/${MAX_TURNS} · ${phaseLabel}`, 821, 42, 19, '#ffffff', 'center', '800');
  text(ctx, `Squad ${alive(g, 'player').length}/5  Host ${alive(g, 'enemy').length}/7  Beacon ${g.beaconHolds}/2`,
       1254, 42, 15.5, '#cfe3da', 'right', '700');

  // Turn-order strip under the board.
  const order = turnOrder(g);
  ctx.fillStyle = 'rgba(16,28,30,0.92)';
  roundRect(ctx, BOARD_X, 678, COLS * TILE, 34, 9); ctx.fill();
  text(ctx, 'TURN ORDER', BOARD_X + 12, 695, 11.5, '#ffd66e', 'left', '800');
  order.forEach((u, i) => {
    const x = BOARD_X + 112 + i * 54;
    ctx.save();
    if (u.acted && u.side === 'player') ctx.globalAlpha = 0.4;
    ctx.fillStyle = u.side === 'player' ? 'rgba(255,214,110,0.20)' : 'rgba(255,120,150,0.18)';
    roundRect(ctx, x - 23, 682, 48, 26, 7); ctx.fill();
    if (ui.selected && ui.selected.id === u.id) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, u.name.slice(0, 7), x + 1, 695, 11, u.side === 'player' ? '#ffe9a8' : '#ffb3c2', 'center', '700');
    ctx.restore();
  });

  // Buttons.
  for (const b of BUTTONS) {
    const disabled = (b.id === 'end' && g.phase !== 'player') ||
                     (b.id === 'wait' && (!ui.selected || ui.selected.acted || g.phase !== 'player'));
    ctx.fillStyle = disabled ? 'rgba(60,74,76,0.75)' : b.id === 'end' ? '#1e7a5c' : 'rgba(34,58,64,0.95)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 11); ctx.fill();
    ctx.strokeStyle = disabled ? 'rgba(255,255,255,0.15)' : 'rgba(255,214,110,0.55)';
    ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, b.id === 'sound' && ui.muted ? 'SOUND OFF [M]' : b.label,
         b.x + b.w / 2, b.y + b.h / 2, 15.5, disabled ? '#8aa39a' : '#ffffff', 'center', '800');
  }
  text(ctx, 'Mouse: select · move · attack    Arrows/WASD: cursor    Enter: confirm    Tab: next unit    Esc: cancel',
       26, 84 - 8, 0.1, 'rgba(0,0,0,0)'); // controls live in the briefing and panel instead
}

function drawBanner(ctx, g, now) {
  if (!g.banner || now - g.banner.born > 1700) return;
  const t = (now - g.banner.born) / 1700;
  ctx.save();
  ctx.globalAlpha = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
  ctx.fillStyle = 'rgba(10,22,24,0.78)';
  ctx.fillRect(0, 300, 812, 104);
  ctx.fillStyle = '#ffd66e'; ctx.fillRect(0, 300, 812, 3); ctx.fillRect(0, 401, 812, 3);
  text(ctx, g.banner.text, 406, 340, 40, '#ffe9a8', 'center', '800');
  if (g.banner.sub) text(ctx, g.banner.sub, 406, 378, 17, '#cfe3da', 'center');
  ctx.restore();
}

function drawOverlay(ctx, g) {
  if (g.phase === 'briefing') {
    ctx.fillStyle = 'rgba(8,18,20,0.72)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(16,34,36,0.97)';
    roundRect(ctx, 300, 108, 680, 504, 18); ctx.fill();
    ctx.strokeStyle = '#ffd66e'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, 'LANTERNS OF THE SALTMARSH', 640, 158, 31, '#ffe9a8', 'center', '800');
    let y = 198;
    y = wrap(ctx, 'The Mire Host has come for the last lantern. Lead five lantern-keepers across the saltmarsh: break the host of seven, or hold the Lantern Beacon at the end of two of your turns — before the tide takes the marsh on turn 14.',
             356, y, 568, 16, '#e8f2ec', 22);
    y += 10;
    const lines = [
      '🖱  Click a unit: blue tiles are its move, red tiles its attack range.',
      '🎯  Hover an enemy in range for the exact damage, hit chance and counter.',
      '🌿  Reedbeds give cover · lantern stone is high ground · mud costs 2 move.',
      '🌊  The tide channel cannot be crossed. Harpoons drag, cinders splash,',
      '      the Banneret rallies, the Scout flanks, Mira mends the wounded.',
      '⌨  Arrows/WASD + Enter play without a mouse · Tab next unit · E end turn.',
    ];
    for (const l of lines) { text(ctx, l, 372, y, 15.5, '#cfe3da'); y += 27; }
    ctx.fillStyle = '#1e7a5c';
    roundRect(ctx, 500, y + 12, 280, 54, 13); ctx.fill();
    ctx.strokeStyle = '#ffd66e'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'BEGIN THE BATTLE', 640, y + 39, 19, '#ffffff', 'center', '800');
    text(ctx, 'click anywhere or press Enter', 640, y + 88, 13, '#9fc4b4', 'center');
    return;
  }
  if (g.phase === 'won' || g.phase === 'lost') {
    ctx.fillStyle = g.phase === 'won' ? 'rgba(20,40,24,0.62)' : 'rgba(30,12,18,0.68)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(16,34,36,0.97)';
    roundRect(ctx, 370, 196, 540, 328, 18); ctx.fill();
    ctx.strokeStyle = g.phase === 'won' ? '#ffd66e' : '#ff8fa5'; ctx.lineWidth = 2.4; ctx.stroke();
    text(ctx, g.phase === 'won' ? '☀  THE LIGHT HOLDS' : '🌑  THE LANTERNS GO DARK',
         640, 252, 32, g.phase === 'won' ? '#ffe9a8' : '#ffb3c2', 'center', '800');
    text(ctx, g.winWhy || '', 640, 294, 17, '#e8f2ec', 'center');
    const secs = Math.max(1, Math.round((performance.now() - g.startedAt) / 1000));
    text(ctx, `Turns: ${g.turn}    Enemies felled: ${g.kills}/7    Keepers standing: ${alive(g, 'player').length}/5    Time: ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
         640, 340, 15.5, '#cfe3da', 'center');
    text(ctx, g.phase === 'won'
      ? 'The marsh keeps its light for one more night.'
      : 'The tide takes the marsh. The host keeps the dark — this time.',
      640, 376, 15, '#9fc4b4', 'center');
    ctx.fillStyle = '#1e7a5c';
    roundRect(ctx, 500, 408, 280, 54, 13); ctx.fill();
    ctx.strokeStyle = '#ffd66e'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'PLAY AGAIN  [R]', 640, 435, 19, '#ffffff', 'center', '800');
  }
}

export function draw(ctx, g, ui, now = performance.now()) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#16333a'); bg.addColorStop(1, '#0d2027');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // Board frame.
  ctx.fillStyle = '#0a181c';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,110,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  drawTerrain(ctx, g, now);
  drawOverlays(ctx, g, ui, now);
  drawUnits(ctx, g, ui, now);
  drawPanel(ctx, g, ui);
  drawChrome(ctx, g, ui, now);
  drawBanner(ctx, g, now);
  drawOverlay(ctx, g);
}
