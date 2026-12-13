// Rules: movement reach, attack ranges, damage previews and resolving an attack.
// The preview the player sees is computed by the same code that resolves the hit,
// so the numbers on screen are always the numbers that happen.
import { CLASSES, TERRAIN, COLS, ROWS } from './config.js';
import { unitAt, terrainAt, dist, say, floatText, checkEnd, alive } from './state.js';

export const cls = u => CLASSES[u.cls];
const key = (x, y) => x + ',' + y;

// Dijkstra over terrain costs; occupied tiles block, allies can be passed through
// but not stopped on. Returns Map "x,y" -> {x, y, cost, from}.
export function reachable(g, unit) {
  const budget = cls(unit).move;
  const seen = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const t = TERRAIN[terrainAt(x, y)];
      if (t.water) continue;
      const occ = unitAt(g, x, y);
      if (occ && occ.side !== unit.side) continue;
      const step = unit.cls === 'wraith' ? 1 : t.cost;
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!seen.has(k) || seen.get(k).cost > cost) {
        seen.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  // Cannot stop on another unit.
  for (const [k, tile] of [...seen]) {
    const occ = unitAt(g, tile.x, tile.y);
    if (occ && occ.id !== unit.id) seen.delete(k);
  }
  return seen;
}

// Tiles this unit could attack from where it stands (for the red overlay).
export function attackTiles(g, unit) {
  const c = cls(unit), out = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= c.min && d <= c.max) out.push({ x, y });
  }
  return out;
}

export function targetsFrom(g, unit, x = unit.x, y = unit.y) {
  const c = cls(unit);
  return alive(g, unit.side === 'player' ? 'enemy' : 'player')
    .filter(t => { const d = Math.abs(t.x - x) + Math.abs(t.y - y); return d >= c.min && d <= c.max; });
}

// Full damage preview with every modifier named, so a miss or a small number
// always explains itself: cover, high ground, armour, rally, flank.
export function preview(g, attacker, defender) {
  const a = cls(attacker), d = cls(defender);
  const notes = [];
  let dmg = a.dmg;
  let hit = a.hit;
  const atkGround = TERRAIN[terrainAt(attacker.x, attacker.y)];
  const defGround = TERRAIN[terrainAt(defender.x, defender.y)];
  if (atkGround.high) { dmg += 1; hit += 10; notes.push('high ground +1 dmg, +10% hit'); }
  if (defGround.cover) { hit -= defGround.cover; notes.push(`${defGround.name} cover -${defGround.cover}% hit`); }
  const rallied = alive(g, attacker.side).some(u =>
    u.cls === 'banneret' && u.id !== attacker.id && dist(u, attacker) === 1);
  if (rallied) { dmg += 2; notes.push('rallied by the Banneret +2'); }
  if (attacker.cls === 'scout') {
    const ox = defender.x + (defender.x - attacker.x), oy = defender.y + (defender.y - attacker.y);
    const opp = unitAt(g, ox, oy);
    if (opp && opp.side === attacker.side) { dmg += 4; notes.push('flanked +4'); }
  }
  const soak = d.armor + (defGround.def || 0);
  if (soak) notes.push(`armour soaks ${soak}`);
  dmg = Math.max(1, dmg - soak);
  hit = Math.max(30, Math.min(100, hit));
  // Counterattack if the defender survives and the attacker is in its range.
  const dd = dist(attacker, defender);
  const counter = (dd >= d.min && dd <= d.max)
    ? Math.max(1, Math.floor(d.dmg / 2) - cls(attacker).armor) : 0;
  return { dmg, hit, counter, notes, kill: dmg >= defender.hp };
}

function hurt(g, unit, amount, why) {
  unit.hp -= amount;
  unit.flash = performance.now();
  floatText(g, unit.x, unit.y, `-${amount}`, unit.side === 'player' ? '#ff7a7a' : '#ffd166');
  if (unit.hp <= 0 && !unit.dead) {
    unit.dead = true; unit.hp = 0;
    if (unit.side === 'enemy') g.kills++;
    say(g, `${unit.name} ${why}.`);
    floatText(g, unit.x, unit.y - 0.4, 'DOWN', '#ffffff');
  }
}

// Resolve one attack including splash, dragline, poison and the counter.
export function resolveAttack(g, attacker, defender, sfx) {
  const p = preview(g, attacker, defender);
  g.projectiles.push({ x0: attacker.x, y0: attacker.y, x1: defender.x, y1: defender.y,
                       born: performance.now(), color: cls(attacker).color });
  const roll = Math.floor(g.rng() * 100) + 1;
  if (roll > p.hit) {
    floatText(g, defender.x, defender.y, 'MISS', '#cfe8ff');
    const coverNote = p.notes.find(n => n.includes('cover'));
    say(g, `${attacker.name} misses ${defender.name} (${roll} > ${p.hit}%${coverNote ? ', ' + coverNote : ''}).`);
    sfx && sfx('miss');
  } else {
    const crit = roll <= 10;
    const amount = crit ? p.dmg + 3 : p.dmg;
    if (crit) floatText(g, defender.x, defender.y - 0.5, 'CRIT!', '#ffe66d');
    say(g, `${attacker.name} hits ${defender.name} for ${amount}${crit ? ' (critical)' : ''}.`);
    hurt(g, defender, amount, 'is brought down');
    sfx && sfx(crit ? 'crit' : 'hit');
    if (!defender.dead && cls(attacker).poison) {
      defender.poison = 3;
      say(g, `${defender.name} is poisoned.`);
    }
    if (cls(attacker).splash) {
      for (const n of alive(g, defender.side)) {
        if (n.id !== defender.id && dist(n, defender) === 1) {
          say(g, `Cinders splash onto ${n.name}.`);
          hurt(g, n, 3, 'burns out');
        }
      }
    }
    if (!defender.dead && attacker.cls === 'harpooner') {
      const dx = Math.sign(attacker.x - defender.x), dy = Math.sign(attacker.y - defender.y);
      const nx = defender.x + (Math.abs(attacker.x - defender.x) >= Math.abs(attacker.y - defender.y) ? dx : 0);
      const ny = defender.y + (Math.abs(attacker.x - defender.x) >= Math.abs(attacker.y - defender.y) ? 0 : dy);
      if (!unitAt(g, nx, ny) && !TERRAIN[terrainAt(nx, ny)].water) {
        defender.x = nx; defender.y = ny;
        say(g, `The dragline pulls ${defender.name} closer.`);
      }
    }
  }
  attacker.acted = true;
  attacker.moved = true;
  if (!defender.dead && p.counter > 0 && !checkEnd(g)) {
    say(g, `${defender.name} counters for ${p.counter}.`);
    hurt(g, attacker, p.counter, 'falls to the counter');
  }
  checkEnd(g);
  return p;
}

export function resolveHeal(g, healer, ally, sfx) {
  const amount = Math.min(9, ally.maxHp - ally.hp);
  ally.hp += amount;
  ally.poison = 0;
  floatText(g, ally.x, ally.y, `+${amount}`, '#7dffb0');
  say(g, `${healer.name} mends ${ally.name} for ${amount} and washes the venom away.`);
  healer.acted = true; healer.moved = true;
  sfx && sfx('heal');
}
