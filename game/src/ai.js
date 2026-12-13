// Enemy AI: each Mire Host unit picks the reachable tile + target that scores
// best — expected damage, a kill bonus, cover and high ground, and a pull
// toward the beacon so the host contests the objective instead of camping.
import { TERRAIN } from './config.js';
import { alive, terrainAt, dist } from './state.js';
import { reachable, targetsFrom, preview, cls } from './rules.js';

const BEACON = { x: 6, y: 4 };

export function planEnemyMove(g, unit) {
  const reach = reachable(g, unit);
  const foes = alive(g, 'player');
  let best = null;
  for (const tile of reach.values()) {
    const ground = TERRAIN[terrainAt(tile.x, tile.y)];
    let score = (ground.cover || 0) * 0.04 + (ground.high ? 1.2 : 0) + (ground.beacon ? 3 : 0);
    score -= dist(tile, BEACON) * 0.15;
    // Stay in supporting distance of the nearest foe rather than charging alone.
    const nearest = Math.min(...foes.map(f => dist(tile, f)));
    score -= Math.max(0, nearest - cls(unit).max) * 0.55;
    let target = null;
    for (const foe of targetsFrom(g, unit, tile.x, tile.y)) {
      // Preview from the candidate tile without mutating the unit for real.
      const ghost = { ...unit, x: tile.x, y: tile.y };
      const p = preview(g, ghost, foe);
      const value = p.dmg * (p.hit / 100) + (p.kill ? 9 : 0) - p.counter * 0.6
        + (foe.cls === 'tidecaller' ? 1.5 : 0) + (foe.hp <= 8 ? 2 : 0);
      if (!target || value > target.value) target = { foe, value };
    }
    if (target) score += target.value;
    score += g.rng() * 0.35; // a little unpredictability between identical tiles
    if (!best || score > best.score) best = { tile, target: target ? target.foe : null, score };
  }
  return best;
}

// Turn order shown in the strip: your squad first, then the host, each side
// sorted by speed (move) so the player can plan around who acts when.
export function turnOrder(g) {
  const speed = u => cls(u).move;
  return [
    ...alive(g, 'player').sort((a, b) => speed(b) - speed(a)),
    ...alive(g, 'enemy').sort((a, b) => speed(b) - speed(a)),
  ];
}
