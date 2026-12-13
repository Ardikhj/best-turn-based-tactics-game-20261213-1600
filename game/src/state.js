// Game state: one plain object the rules mutate and the renderer reads.
import { CLASSES, SQUAD, HOST, MAP, COLS, ROWS } from './config.js';

let nextId = 1;

function makeUnit([cls, name, x, y]) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side: c.side, x, y,
    hp: c.hp, maxHp: c.hp, moved: false, acted: false,
    poison: 0, flash: 0, dead: false, bob: Math.random() * Math.PI * 2,
  };
}

export function newGame(seed = 7) {
  nextId = 1;
  // Small deterministic RNG so a battle can be replayed from its seed.
  let s = seed >>> 0 || 1;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return {
    rng,
    turn: 1,
    phase: 'briefing', // briefing | player | enemy | won | lost
    units: [...SQUAD.map(makeUnit), ...HOST.map(makeUnit)],
    selectedId: null,
    cursor: { x: 1, y: 4 },
    hover: null,
    beaconHolds: 0,
    log: ['The tide is coming in. Light the beacon or break the Mire Host.'],
    floaters: [],   // {x, y, text, color, born}
    projectiles: [], // {x0,y0,x1,y1,born,color}
    banner: null,   // {text, sub, born}
    enemyQueue: [],
    enemyAt: 0,
    startedAt: performance.now(),
    kills: 0,
  };
}

export const unitAt = (g, x, y) => g.units.find(u => !u.dead && u.x === x && u.y === y) || null;
export const byId = (g, id) => g.units.find(u => u.id === id) || null;
export const alive = (g, side) => g.units.filter(u => !u.dead && u.side === side);
export const terrainAt = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? '~' : MAP[y][x];
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function say(g, line) {
  g.log.push(line);
  if (g.log.length > 6) g.log.shift();
}

export function floatText(g, x, y, text, color) {
  g.floaters.push({ x, y, text, color, born: performance.now() });
}

export function showBanner(g, text, sub = '') {
  g.banner = { text, sub, born: performance.now() };
}

// Win/lose is checked after every action so the map always ends cleanly.
export function checkEnd(g) {
  if (g.phase === 'won' || g.phase === 'lost') return true;
  if (alive(g, 'enemy').length === 0) { g.phase = 'won'; g.winWhy = 'The Mire Host is broken.'; return true; }
  if (g.beaconHolds >= 2) { g.phase = 'won'; g.winWhy = 'The Lantern Beacon burns again.'; return true; }
  if (alive(g, 'player').length === 0) { g.phase = 'lost'; g.winWhy = 'The lanterns go dark.'; return true; }
  return false;
}
