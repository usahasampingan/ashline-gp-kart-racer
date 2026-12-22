// modes.js — 5 ways to race the eruption, plus the 3-cup championship season
// (Ember / Magma / Caldera) with points, standings and unlocks.
export const MODES = [
  { id: 'grandprix', name: 'Grand Prix', tag: '6 tracks · championship points',
    desc: 'The full evacuation route. Points every race, cup at the end.' },
  { id: 'single', name: 'Single Race', tag: '3 laps · 8 karts',
    desc: 'One track, one winner, no excuses.' },
  { id: 'timetrial', name: 'Time Trial', tag: 'Ghost rival · no items',
    desc: 'Race your own best ghost. Pure line, pure heat management.' },
  { id: 'survival', name: 'Pyroclastic Survival', tag: 'The cloud eliminates the last kart',
    desc: 'A wall of superheated ash hunts the field. Never be last.' },
  { id: 'versus', name: 'Versus Cup', tag: '2P split-screen keyboard',
    desc: 'Player 2 on WASD+Q/E. Settle it on the rim.' },
];

export const CUPS = [
  { id: 'ember',   name: 'Ember Cup',   tracks: [0, 3, 4, 1, 2, 5], unlock: 'Vent Sled paint' },
  { id: 'magma',   name: 'Magma Cup',   tracks: [2, 5, 0, 4, 3, 1], unlock: 'Obsidian Dart paint' },
  { id: 'caldera', name: 'Caldera Cup', tracks: [5, 1, 2, 0, 4, 3], unlock: 'Phoenix core upgrade' },
];

export const POINTS_TABLE = [15, 12, 10, 8, 6, 4, 2, 1]; // P1..P8

export function new_championship(cup_index = 0) {
  return { cup: CUPS[cup_index], race_index: 0, points: {}, wins: {}, results: [] };
}

// fold one finished race (array of racer ids in finishing order) into standings
export function championship_apply_result(champ, finishing_order) {
  finishing_order.forEach((id, i) => {
    champ.points[id] = (champ.points[id] || 0) + (POINTS_TABLE[i] || 0);
    if (i === 0) champ.wins[id] = (champ.wins[id] || 0) + 1;
  });
  champ.results.push(finishing_order.slice());
  champ.race_index++;
  return champ;
}

export function championship_standings(champ, names) {
  return Object.keys(champ.points)
    .map(id => ({ id, name: names[id] || id, points: champ.points[id], wins: champ.wins[id] || 0 }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins);
}
