// Lanterns of the Saltmarsh — entry point: input, turn flow and the render loop.
// Mouse and keyboard both drive the same confirmTile() so the two never drift.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, MAX_TURNS, TERRAIN } from './config.js';
import { newGame, unitAt, byId, alive, say, showBanner, checkEnd, terrainAt, floatText } from './state.js';
import { reachable, attackTiles, preview, resolveAttack, resolveHeal, cls } from './rules.js';
import { planEnemyMove } from './ai.js';
import { draw, BUTTONS, W, H } from './render.js';
import { sfx, startDrone, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

const params = new URLSearchParams(location.search);
let g = newGame(Number(params.get('seed')) || 7);
const ui = { selected: null, hoverUnit: null, reach: null, attack: null, heals: null, preview: null, muted: false };

function refreshUi() {
  const sel = ui.selected && !ui.selected.dead ? ui.selected : null;
  ui.selected = sel;
  ui.reach = sel && !sel.moved && g.phase === 'player' ? reachable(g, sel) : null;
  ui.attack = sel && !sel.acted && g.phase === 'player' ? attackTiles(g, sel) : null;
  ui.heals = sel && cls(sel).healer && !sel.acted
    ? alive(g, 'player').filter(u => u.id !== sel.id && u.hp < u.maxHp &&
        Math.abs(u.x - sel.x) + Math.abs(u.y - sel.y) <= cls(sel).max)
    : null;
  ui.preview = sel && ui.hoverUnit && ui.hoverUnit.side === 'enemy' && !sel.acted &&
    Math.abs(ui.hoverUnit.x - sel.x) + Math.abs(ui.hoverUnit.y - sel.y) >= cls(sel).min &&
    Math.abs(ui.hoverUnit.x - sel.x) + Math.abs(ui.hoverUnit.y - sel.y) <= cls(sel).max
    ? preview(g, sel, ui.hoverUnit) : null;
}

function select(unit) {
  ui.selected = unit;
  if (unit) { g.cursor = { x: unit.x, y: unit.y }; sfx('select'); }
  refreshUi();
}

function afterPlayerAction() {
  refreshUi();
  if (checkEnd(g)) { sfx(g.phase === 'won' ? 'win' : 'lose'); return; }
  // Auto-advance to the next keeper who can still act.
  if (ui.selected && ui.selected.acted) {
    const next = alive(g, 'player').find(u => !u.acted);
    select(next || null);
    if (!next) say(g, 'Everyone has acted — end the turn when ready.');
  }
}

function confirmTile(x, y) {
  if (g.phase === 'briefing') { beginBattle(); return; }
  if (g.phase === 'won' || g.phase === 'lost') { restart(); return; }
  if (g.phase !== 'player') return;
  g.cursor = { x, y };
  const clicked = unitAt(g, x, y);
  const sel = ui.selected;

  if (sel && !sel.acted && clicked && clicked.side === 'enemy') {
    const d = Math.abs(clicked.x - sel.x) + Math.abs(clicked.y - sel.y);
    if (d >= cls(sel).min && d <= cls(sel).max) {
      resolveAttack(g, sel, clicked, sfx);
      afterPlayerAction();
      return;
    }
    say(g, `${clicked.name} is out of ${sel.name}'s range (${cls(sel).min}–${cls(sel).max}).`);
    return;
  }
  if (sel && !sel.acted && clicked && clicked.side === 'player' && cls(sel).healer &&
      clicked.id !== sel.id && clicked.hp < clicked.maxHp &&
      Math.abs(clicked.x - sel.x) + Math.abs(clicked.y - sel.y) <= cls(sel).max) {
    resolveHeal(g, sel, clicked, sfx);
    afterPlayerAction();
    return;
  }
  if (clicked && clicked.side === 'player') { select(clicked); return; }
  if (sel && !sel.moved && ui.reach && ui.reach.has(x + ',' + y)) {
    sel.x = x; sel.y = y; sel.moved = true;
    sfx('move');
    const t = TERRAIN[terrainAt(x, y)];
    say(g, `${sel.name} moves to the ${t.name.toLowerCase()}.`);
    refreshUi();
    return;
  }
  if (clicked && clicked.side === 'enemy') { ui.hoverUnit = clicked; refreshUi(); }
}

function beginBattle() {
  g.phase = 'player';
  g.startedAt = performance.now();
  showBanner(g, 'YOUR TURN', 'Break the Mire Host, or hold the beacon twice.');
  sfx('turn');
  select(alive(g, 'player')[0]);
}

function restart() {
  g = newGame(7 + Math.floor(Math.random() * 100000));
  ui.selected = null; ui.hoverUnit = null;
  beginBattle();
  say(g, 'A new tide, a new battle.');
}

function applyPoison(side) {
  for (const u of alive(g, side)) {
    if (u.poison) {
      u.hp -= u.poison;
      floatText(g, u.x, u.y, `☠ -${u.poison}`, '#b8d94f');
      say(g, `Venom bites ${u.name} for ${u.poison}.`);
      u.poison = 0;
      if (u.hp <= 0) { u.dead = true; u.hp = 0; if (u.side === 'enemy') g.kills++; say(g, `${u.name} succumbs.`); }
    }
  }
}

function endPlayerTurn() {
  if (g.phase !== 'player') return;
  const holder = alive(g, 'player').find(u => TERRAIN[terrainAt(u.x, u.y)].beacon);
  if (holder) {
    g.beaconHolds++;
    say(g, `${holder.name} holds the beacon (${g.beaconHolds}/2).`);
    floatText(g, holder.x, holder.y, 'BEACON HELD', '#ffd66e');
  } else if (g.beaconHolds > 0) {
    say(g, 'Nobody holds the beacon — its light gutters.');
  }
  if (checkEnd(g)) { sfx('win'); refreshUi(); return; }
  g.phase = 'enemy';
  ui.selected = null;
  showBanner(g, 'MIRE HOST TURN', 'The marsh stirs…');
  sfx('enemy');
  applyPoison('enemy');
  if (checkEnd(g)) { sfx('win'); refreshUi(); return; }
  g.enemyQueue = alive(g, 'enemy');
  g.enemyAt = performance.now() + 650;
  refreshUi();
}

function stepEnemy(now) {
  if (g.phase !== 'enemy' || now < g.enemyAt) return;
  const unit = g.enemyQueue.shift();
  if (!unit || unit.dead) { g.enemyAt = now + 120; if (!g.enemyQueue.length) finishEnemyTurn(); return; }
  const plan = planEnemyMove(g, unit);
  if (plan) {
    unit.x = plan.tile.x; unit.y = plan.tile.y;
    if (plan.target && !plan.target.dead) resolveAttack(g, unit, plan.target, sfx);
    else say(g, `${unit.name} advances through the marsh.`);
  }
  unit.acted = true;
  g.enemyAt = now + 720;
  if (checkEnd(g)) { sfx(g.phase === 'won' ? 'win' : 'lose'); refreshUi(); return; }
  if (!g.enemyQueue.length) {
    // Let the last blow land on screen before handing the turn back.
    setTimeout(finishEnemyTurn, 780);
    g.phase = 'enemy-wait';
  }
  refreshUi();
}

function finishEnemyTurn() {
  if (g.phase !== 'enemy' && g.phase !== 'enemy-wait') return;
  g.turn++;
  if (g.turn > MAX_TURNS) {
    g.phase = 'lost';
    g.winWhy = 'The tide took the marsh.';
    sfx('lose');
    refreshUi();
    return;
  }
  for (const u of g.units) { u.moved = false; u.acted = false; }
  g.phase = 'player';
  applyPoison('player');
  if (checkEnd(g)) { sfx('lose'); refreshUi(); return; }
  showBanner(g, `YOUR TURN — ${g.turn}`, g.turn >= MAX_TURNS - 2 ? 'The tide is almost here!' : '');
  sfx('turn');
  select(alive(g, 'player').find(u => !u.acted) || null);
}

function waitSelected() {
  if (g.phase !== 'player' || !ui.selected || ui.selected.acted) return;
  ui.selected.acted = true; ui.selected.moved = true;
  say(g, `${ui.selected.name} holds position.`);
  afterPlayerAction();
}

function canvasPos(evt) {
  const r = canvas.getBoundingClientRect();
  return { x: (evt.clientX - r.left) * W / r.width, y: (evt.clientY - r.top) * H / r.height };
}

canvas.addEventListener('pointermove', evt => {
  const p = canvasPos(evt);
  const tx = Math.floor((p.x - BOARD_X) / TILE), ty = Math.floor((p.y - BOARD_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) {
    g.cursor = { x: tx, y: ty };
    ui.hoverUnit = unitAt(g, tx, ty);
  } else ui.hoverUnit = null;
  refreshUi();
});

canvas.addEventListener('pointerdown', evt => {
  startDrone();
  const p = canvasPos(evt);
  for (const b of BUTTONS) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.id === 'end') endPlayerTurn();
      else if (b.id === 'wait') waitSelected();
      else if (b.id === 'restart') restart();
      else if (b.id === 'sound') { ui.muted = !ui.muted; setMuted(ui.muted); }
      return;
    }
  }
  const tx = Math.floor((p.x - BOARD_X) / TILE), ty = Math.floor((p.y - BOARD_Y) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) confirmTile(tx, ty);
  else if (g.phase === 'briefing') beginBattle();
  else if (g.phase === 'won' || g.phase === 'lost') restart();
});

window.addEventListener('keydown', evt => {
  const k = evt.key.toLowerCase();
  startDrone();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) evt.preventDefault();
  if (g.phase === 'briefing' && (k === 'enter' || k === ' ')) { beginBattle(); return; }
  if ((g.phase === 'won' || g.phase === 'lost') && (k === 'r' || k === 'enter')) { restart(); return; }
  if (k === 'r') { restart(); return; }
  if (k === 'm') { ui.muted = !ui.muted; setMuted(ui.muted); return; }
  if (g.phase !== 'player') return;
  const move = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                 arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }[k];
  if (move) {
    g.cursor.x = Math.max(0, Math.min(COLS - 1, g.cursor.x + move[0]));
    g.cursor.y = Math.max(0, Math.min(ROWS - 1, g.cursor.y + move[1]));
    ui.hoverUnit = unitAt(g, g.cursor.x, g.cursor.y);
    refreshUi();
  } else if (k === 'enter') confirmTile(g.cursor.x, g.cursor.y);
  else if (k === 'e') endPlayerTurn();
  else if (k === ' ') waitSelected();
  else if (k === 'escape') select(null);
  else if (k === 'tab') {
    evt.preventDefault();
    const ready = alive(g, 'player').filter(u => !u.acted);
    if (ready.length) {
      const i = ui.selected ? ready.findIndex(u => u.id === ui.selected.id) : -1;
      select(ready[(i + 1) % ready.length]);
    }
  }
});

// Screenshot staging (?shot=...): real game states arranged deterministically so
// the maker can photograph the battle at its most readable moments.
function stageShot(name) {
  const P = Object.fromEntries(alive(g, 'player').map(u => [u.cls, u]));
  const E = alive(g, 'enemy');
  g.phase = 'player'; g.turn = 3;
  // Mid-battle positions around the beacon crossing.
  Object.assign(P.banneret, { x: 4, y: 4, hp: 21 });
  Object.assign(P.harpooner, { x: 3, y: 4, hp: 18 });
  Object.assign(P.tidecaller, { x: 4, y: 5, hp: 14 });
  Object.assign(P.sparkwright, { x: 4, y: 2, hp: 16 });
  Object.assign(P.scout, { x: 5, y: 5, hp: 15, poison: 0 });
  const spots = [[7, 3, 13], [7, 6, 20], [9, 2, 15], [9, 7, 11], [8, 4, 27], [6, 4, 16], [10, 0, 20]];
  E.forEach((u, i) => Object.assign(u, { x: spots[i][0], y: spots[i][1], hp: spots[i][2] }));
  g.log = ['Wren rallies the line at the crossing.', 'Odo\'s dragline pulls the Wraith into range.'];
  if (name === 'cover') {
    select(P.harpooner);
    ui.hoverUnit = E.find(u => u.cls === 'wraith');
    g.cursor = { x: ui.hoverUnit.x, y: ui.hoverUnit.y };
  } else if (name === 'enemy') {
    g.phase = 'enemy'; g.turn = 4;
    g.log = ['The Silt Brute lumbers over the crossing.', 'Venom bites Sable for 3.'];
    floatText(g, P.scout.x, P.scout.y, '☠ -3', '#b8d94f');
    floatText(g, P.banneret.x, P.banneret.y, '-6', '#ff7a7a');
    showBanner(g, 'MIRE HOST TURN', 'The marsh stirs…');
    g.banner.born = performance.now() - 500;
    g.enemyQueue = E.slice();
    g.enemyAt = performance.now() + 3600000; // staging: hold this exact moment
  } else if (name === 'mend') {
    P.banneret.hp = 12; P.scout.hp = 9;
    select(P.tidecaller);
    g.log = ['Mira can mend Wren or Sable — green frames mark the wounded.', 'Pell\'s cinders splash the husks.'];
    floatText(g, E[0].x, E[0].y, '-6', '#ffd166');
    floatText(g, E[0].x, E[0].y - 0.5, 'CRIT!', '#ffe66d');
  } else if (name === 'victory') {
    E.forEach(u => { u.dead = true; u.hp = 0; });
    g.kills = 7; g.beaconHolds = 2; g.phase = 'won';
    g.winWhy = 'The Lantern Beacon burns again.';
    g.startedAt = performance.now() - 402000;
  } else if (name === 'briefing') {
    g.phase = 'briefing';
  }
  refreshUi();
}

if (params.get('shot')) stageShot(params.get('shot'));
refreshUi();

function frame(now) {
  stepEnemy(now);
  draw(ctx, g, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
