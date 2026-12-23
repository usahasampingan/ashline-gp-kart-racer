// modes.js — 6 ways to race the eruption, plus the 3-cup championship season
// (Ember / Magma / Caldera), each cup a 10-race tour of every circuit over
// mixed Forward / Reverse / Ashfall layouts, with points and standings.
export const MODES = [
  { id: 'grandprix', name: 'Grand Prix', tag: '30 layouts · championship points',
    desc: 'The full evacuation route. Points every race, cup at the end.' },
  { id: 'single', name: 'Single Race', tag: '3 laps · 8 karts · pick a route',
    desc: 'One layout, one winner, no excuses.' },
  { id: 'timetrial', name: 'Time Trial', tag: 'Ghost rival · 90 medals',
    desc: 'Race your ghost for bronze/silver/gold on all 30 layouts.' },
  { id: 'survival', name: 'Pyroclastic Survival', tag: 'The cloud eliminates the last kart',
    desc: 'A wall of superheated ash hunts the field. Never be last.' },
  { id: 'elimination', name: 'Elimination', tag: 'Last place out every 25s',
    desc: 'The timer eats whoever runs last. Outlast all 7 rivals.' },
  { id: 'versus', name: 'Versus Cup', tag: '2P split-screen keyboard',
    desc: 'Player 2 on WASD+Q/E. Settle it on the rim.' },
];

// each cup tours all 10 circuits in a different order, mixing routes so a
// season covers forward, reverse and ashfall layouts (weather rotates too)
export const CUPS = [
  { id: 'ember',   name: 'Ember Cup',   tracks: [0, 6, 3, 7, 4, 1, 8, 2, 9, 5],
    routes: ['forward', 'reverse', 'forward', 'ashfall', 'reverse', 'forward', 'ashfall', 'reverse', 'forward', 'ashfall'],
    unlock: 'Vent Sled paint' },
  { id: 'magma',   name: 'Magma Cup',   tracks: [2, 8, 5, 9, 0, 7, 4, 6, 3, 1],
    routes: ['reverse', 'forward', 'ashfall', 'forward', 'reverse', 'ashfall', 'forward', 'reverse', 'ashfall', 'forward'],
    unlock: 'Obsidian Dart paint' },
  { id: 'caldera', name: 'Caldera Cup', tracks: [5, 9, 1, 8, 2, 6, 0, 7, 3, 4],
    routes: ['ashfall', 'forward', 'reverse', 'forward', 'ashfall', 'reverse', 'forward', 'ashfall', 'reverse', 'forward'],
    unlock: 'Phoenix core upgrade' },
];
export const cup_route = (cup, race_index) => cup.routes[race_index % cup.routes.length];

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
