// Lanterns of the Saltmarsh — static design data: terrain, unit classes and the one hand-made map.
// Everything here is original to this game: names, numbers and the marsh itself.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 26;
export const BOARD_Y = 96;
export const MAX_TURNS = 14;

export const TERRAIN = {
  '.': { name: 'Salt Flat', cost: 1, cover: 0, def: 0, desc: 'Open ground. No cover.' },
  'm': { name: 'Sucking Mud', cost: 2, cover: 0, def: 0, desc: 'Costs 2 move to cross.' },
  'r': { name: 'Reedbed', cost: 1, cover: 25, def: 1, desc: 'Cover: attackers -25% hit, +1 defence.' },
  '^': { name: 'Lantern Stone', cost: 1, cover: 10, def: 1, high: true, desc: 'High ground: +1 damage, +10% hit, +1 defence.' },
  '~': { name: 'Tide Channel', cost: 99, cover: 0, def: 0, water: true, desc: 'Deep water. Nobody crosses; pushed units take 3.' },
  'B': { name: 'Lantern Beacon', cost: 1, cover: 10, def: 1, beacon: true, desc: 'Hold it at the end of 2 of your turns to win.' },
};

// One map, designed so every terrain rule matters: a tide channel splits the marsh,
// two muddy crossings funnel the fight, reedbeds guard the approaches and the
// beacon sits on contested high ground in the middle.
export const MAP = [
  '....r~~r....',
  '.r..m~~m..r.',
  '...r.~~.^r..',
  '..m..~~..m..',
  '.^..m.Bm..^.',
  '..m..~~..m..',
  '...r.~~.r...',
  '.r..m~~m..^.',
  '....r~~r....',
];

// Unit classes. `shape` picks the silhouette drawn for the class, so every class
// reads at a glance: banner, harpoon, wave, spark, hood on your side;
// husk, spitter, brute and wraith for the Mire Host.
export const CLASSES = {
  banneret:    { name: 'Banneret',    side: 'player', hp: 26, move: 4, min: 1, max: 1, dmg: 8,  hit: 90, armor: 2, shape: 'banner',
                 color: '#f2b544', dark: '#8a5a12', ability: 'Rally: allies beside her deal +2 damage.' },
  harpooner:   { name: 'Harpooner',   side: 'player', hp: 18, move: 4, min: 2, max: 3, dmg: 7,  hit: 85, armor: 0, shape: 'harpoon',
                 color: '#4fc3d9', dark: '#14586b', ability: 'Dragline: a hit pulls the target 1 tile closer.' },
  tidecaller:  { name: 'Tidecaller',  side: 'player', hp: 17, move: 4, min: 1, max: 2, dmg: 5,  hit: 85, armor: 0, shape: 'wave', healer: true,
                 color: '#57d9a3', dark: '#14634a', ability: 'Mend: click a wounded ally in range to heal 9.' },
  sparkwright: { name: 'Sparkwright', side: 'player', hp: 16, move: 4, min: 2, max: 3, dmg: 6,  hit: 80, armor: 0, shape: 'spark', splash: true,
                 color: '#ff8a5c', dark: '#8a3410', ability: 'Cinderburst: hits splash 3 to enemies beside the target.' },
  scout:       { name: 'Marsh Scout', side: 'player', hp: 19, move: 6, min: 1, max: 1, dmg: 6,  hit: 95, armor: 1, shape: 'hood',
                 color: '#c9e265', dark: '#5d7016', ability: 'Flank: +4 damage when an ally stands opposite the target.' },
  husk:        { name: 'Mire Husk',   side: 'enemy',  hp: 20, move: 4, min: 1, max: 1, dmg: 7,  hit: 80, armor: 1, shape: 'husk',
                 color: '#9a7bd8', dark: '#3d2a66', ability: 'Shambling claws.' },
  spitter:     { name: 'Bog Spitter', side: 'enemy',  hp: 15, move: 4, min: 2, max: 3, dmg: 5,  hit: 80, armor: 0, shape: 'spitter', poison: true,
                 color: '#b8d94f', dark: '#4d6314', ability: 'Venom: a hit poisons for 3 at the next turn start.' },
  brute:       { name: 'Silt Brute',  side: 'enemy',  hp: 34, move: 3, min: 1, max: 1, dmg: 10, hit: 75, armor: 3, shape: 'brute',
                 color: '#d95f7b', dark: '#66142a', ability: 'Huge, slow, and hits like a falling dock.' },
  wraith:      { name: 'Tide Wraith', side: 'enemy',  hp: 16, move: 5, min: 1, max: 2, dmg: 6,  hit: 90, armor: 0, shape: 'wraith',
                 color: '#7be0e8', dark: '#1d5a66', ability: 'Drifts over mud and reedbeds as if they were flat.' },
};

// Starting placements: [classKey, displayName, x, y]
export const SQUAD = [
  ['banneret', 'Wren', 1, 4],
  ['harpooner', 'Odo', 0, 2],
  ['tidecaller', 'Mira', 0, 6],
  ['sparkwright', 'Pell', 1, 1],
  ['scout', 'Sable', 2, 7],
];

export const HOST = [
  ['husk', 'Husk', 9, 2],
  ['husk', 'Husk', 9, 6],
  ['spitter', 'Spitter', 11, 1],
  ['spitter', 'Spitter', 11, 7],
  ['brute', 'Silt Brute', 10, 4],
  ['wraith', 'Wraith', 8, 4],
  ['husk', 'Husk', 10, 0],
];
