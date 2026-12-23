// tracks.js — 30 ASHLINE GP layouts: 10 circuits × 3 routes (Forward /
// Reverse / Ashfall). Each track is a list of road pieces (curve = bend
// strength, hill = climb, len = segment count) compiled into pseudo-3D
// segments, plus its biome palette, signature hazard, 12 named corners,
// a heat-gate shortcut and the off-track surface that punishes leaving
// the racing line. 120 named corners, 90 time-trial medals, 10 shortcuts.
import { clamp, lerp } from './rng.js';

export const SEG_LEN = 200;          // world units per road segment
export const ROAD_W = 2100;          // half-width of the asphalt ribbon

// piece: [curve, hill, segments]  curve -6..6, hill -60..60 (per segment rise)
export const TRACKS = [
  {
    id: 'caldera-rim', name: 'Caldera Rim', biome: 'Cliff edge over the crater lake',
    hazard: 'rockfall', hazard_label: 'Rockfall boulders', surface: 'ash',
    palette: { sky_top: '#2b1030', sky_mid: '#7a2340', sky_low: '#e8641e', sun: '#ffd9a0',
      far: '#3a1530', near: '#1d0d22', road: '#2c2830', road_alt: '#332e38', rumble: '#e8641e',
      rumble_alt: '#f4ead8', ground: '#4d2718', ground_alt: '#5c2f1b', lava: '#ff8c1a', fog: '#5c2033' },
    pieces: [[0,0,25],[2,10,30],[0,25,25],[-3,5,35],[0,-15,20],[4,-5,30],[0,0,20],[-2,30,30],
             [0,-30,25],[3,0,30],[-4,-10,35],[0,15,20],[2,-20,30],[0,0,25]],
  },
  {
    id: 'basalt-tunnel', name: 'Basalt Tunnel', biome: 'Floodlit lava tube, vent jets in the walls',
    hazard: 'ventjet', hazard_label: 'Wall vent jets', surface: 'basalt',
    palette: { sky_top: '#05070f', sky_mid: '#101a33', sky_low: '#274b6d', sun: '#bfe6ff',
      far: '#0b1224', near: '#060a16', road: '#232936', road_alt: '#29303f', rumble: '#37c8e8',
      rumble_alt: '#e8f6ff', ground: '#16203a', ground_alt: '#1c2947', lava: '#ff8c2a', fog: '#0a1226' },
    pieces: [[0,0,20],[-2,-10,30],[0,0,15],[5,0,25],[0,20,20],[-5,-15,30],[0,0,20],[3,10,25],
             [-3,-20,25],[0,30,20],[4,-5,30],[0,0,20],[-2,15,25],[0,-25,25]],
  },
  {
    id: 'magma-viaduct', name: 'Magma Viaduct', biome: 'Narrow bridge decks over a lava river',
    hazard: 'lavasplash', hazard_label: 'Lava splash geysers', surface: 'crust',
    palette: { sky_top: '#1c0605', sky_mid: '#571207', sky_low: '#c93a08', sun: '#ffe9b0',
      far: '#2e0d06', near: '#180705', road: '#2e2622', road_alt: '#362c27', rumble: '#ffb02a',
      rumble_alt: '#f4ead8', ground: '#571f0a', ground_alt: '#66260d', lava: '#ff6a00', fog: '#4d1505' },
    pieces: [[0,10,25],[3,0,30],[0,-20,20],[-3,15,30],[0,0,18],[5,-10,28],[0,25,22],[-4,0,32],
             [0,-15,20],[2,20,28],[-5,-25,30],[0,0,22],[3,-5,25],[0,5,20]],
  },
  {
    id: 'ash-docks', name: 'Ash Docks', biome: 'Slick ash-slicked container port, swinging crates',
    hazard: 'crate', hazard_label: 'Crane crate swings', surface: 'ash',
    palette: { sky_top: '#23262e', sky_mid: '#4c4a52', sky_low: '#a8896a', sun: '#fff0d0',
      far: '#2e2f38', near: '#1a1b21', road: '#333338', road_alt: '#3b3b41', rumble: '#e8b13a',
      rumble_alt: '#f4ead8', ground: '#5c5244', ground_alt: '#685c4c', lava: '#ff8c2a', fog: '#4a463f' },
    pieces: [[0,0,22],[-4,5,28],[0,-10,18],[4,0,30],[0,15,20],[-2,-15,26],[6,0,24],[0,0,18],
             [-6,10,26],[0,-20,20],[3,5,28],[0,0,20],[-3,-5,26],[0,10,24]],
  },
  {
    id: 'sulfur-flats', name: 'Sulfur Flats', biome: 'Yellow gas fields, vents that breathe on a timer',
    hazard: 'gasvent', hazard_label: 'Sulfur gas vents', surface: 'crust',
    palette: { sky_top: '#2e2a10', sky_mid: '#6d5c1a', sky_low: '#d9a92a', sun: '#fff6c8',
      far: '#3d3414', near: '#211c0a', road: '#38311f', road_alt: '#403826', rumble: '#f2d13a',
      rumble_alt: '#f4ead8', ground: '#6d5c22', ground_alt: '#7a6828', lava: '#ffb02a', fog: '#6d5c22' },
    pieces: [[0,0,28],[2,-5,32],[0,10,22],[-5,0,30],[0,-15,20],[4,15,28],[0,0,24],[-3,-10,30],
             [5,5,26],[0,20,20],[-4,-20,28],[0,0,22],[2,10,28],[0,-10,22]],
  },
  {
    id: 'obsidian-spiral', name: 'Obsidian Spiral', biome: 'Glass-black spiral descent, cracked shortcut',
    hazard: 'crack', hazard_label: 'Cracked glass shortcut', surface: 'basalt',
    palette: { sky_top: '#12061f', sky_mid: '#3a1454', sky_low: '#8c2a6d', sun: '#ffd0f0',
      far: '#1e0b33', near: '#10061c', road: '#1e1828', road_alt: '#251d33', rumble: '#c83ae8',
      rumble_alt: '#f4e8ff', ground: '#3a2050', ground_alt: '#44265c', lava: '#ff6a1a', fog: '#2e1245' },
    pieces: [[0,-15,25],[4,-20,32],[5,-10,30],[0,0,16],[-4,20,28],[0,30,22],[-5,-15,30],[0,-25,20],
             [3,10,28],[-3,25,26],[0,-10,20],[6,0,26],[0,15,22],[-2,-20,25]],
  },
  {
    id: 'pumice-coast', name: 'Pumice Coast', biome: 'Floating-stone shoreline, tidal wash',
    hazard: 'tidal', hazard_label: 'Tidal wash cools + shoves', surface: 'pumice',
    palette: { sky_top: '#0d2b3a', sky_mid: '#1a5c6d', sky_low: '#e8a86a', sun: '#fff0d0',
      far: '#14384a', near: '#0a2432', road: '#3a3f42', road_alt: '#42484c', rumble: '#37c8c8',
      rumble_alt: '#f4ead8', ground: '#c8b490', ground_alt: '#b8a47e', lava: '#ff8c2a', fog: '#2a5c6d' },
    pieces: [[0,0,26],[3,5,30],[0,-10,20],[-4,0,32],[0,15,20],[2,-15,28],[-3,10,30],[0,0,18],
             [5,-5,26],[0,20,22],[-5,-20,30],[3,0,26],[0,-5,22],[-2,10,26]],
  },
  {
    id: 'cryo-glacier', name: 'Cryo Ash Glacier', biome: 'Blue ice under fresh ashfall',
    hazard: 'iceslick', hazard_label: 'Ice slicks slide you wide', surface: 'ice',
    palette: { sky_top: '#16283f', sky_mid: '#3a6d9c', sky_low: '#c8e6f4', sun: '#ffffff',
      far: '#274b6d', near: '#16283f', road: '#4a5c6d', road_alt: '#54687c', rumble: '#bfe6ff',
      rumble_alt: '#ffffff', ground: '#d8ecf6', ground_alt: '#c4dcea', lava: '#ff8c2a', fog: '#8cb8d4' },
    pieces: [[0,-10,24],[-3,0,30],[0,20,20],[4,-15,30],[0,0,18],[-5,10,28],[3,25,24],[0,-25,22],
             [-4,-5,30],[0,15,20],[5,0,26],[-2,-20,28],[0,5,22],[3,-10,26]],
  },
  {
    id: 'ember-foundry', name: 'Ember Foundry', biome: 'Smelter halls, piston crushers',
    hazard: 'crusher', hazard_label: 'Piston crushers', surface: 'basalt',
    palette: { sky_top: '#1a0d08', sky_mid: '#4a1e0d', sky_low: '#b8541a', sun: '#ffd9a0',
      far: '#2e160c', near: '#1a0d08', road: '#33302e', road_alt: '#3b3733', rumble: '#e8641e',
      rumble_alt: '#37c8e8', ground: '#4a3428', ground_alt: '#553c2e', lava: '#ffb02a', fog: '#3a1e10' },
    pieces: [[0,0,20],[4,0,26],[0,15,18],[-4,-10,28],[6,5,24],[0,-20,20],[-6,0,26],[3,20,24],
             [0,0,16],[-3,-15,28],[5,10,26],[0,-5,20],[-5,15,26],[2,-10,24]],
  },
  {
    id: 'stormspire-scar', name: 'Stormspire Scar', biome: 'Lightning-struck ridge road',
    hazard: 'lightning', hazard_label: 'Lightning strikes', surface: 'crust',
    palette: { sky_top: '#0d0a2e', sky_mid: '#2e1e5c', sky_low: '#6d4a9c', sun: '#f2e8ff',
      far: '#1e1440', near: '#120c2a', road: '#2a2438', road_alt: '#322b42', rumble: '#f2d13a',
      rumble_alt: '#f4ead8', ground: '#3a2e54', ground_alt: '#443664', lava: '#ff8c2a', fog: '#2e2050' },
    pieces: [[0,20,24],[3,15,28],[0,-5,18],[-4,25,30],[0,-30,22],[5,0,28],[-3,-20,26],[0,10,20],
             [4,30,26],[-5,-10,30],[0,-25,20],[2,15,26],[-3,0,24],[0,-15,22]],
  },
];

// ---------- 30 layouts: 10 tracks × forward / reverse / ashfall ----------
export const ROUTE_VARIANTS = [
  { id: 'forward', label: 'Forward', chip: 'FWD', blurb: 'The evacuation route as surveyed.' },
  { id: 'reverse', label: 'Reverse', chip: 'REV', blurb: 'Every bend mirrored, every climb inverted.' },
  { id: 'ashfall', label: 'Ashfall', chip: 'ASH', blurb: 'Locked ashfall weather: slick, hot, half-blind.' },
];
export const route_chip = route => (ROUTE_VARIANTS.find(r => r.id === route) || ROUTE_VARIANTS[0]).chip;
export const LAYOUTS = TRACKS.flatMap(t => ROUTE_VARIANTS.map(r => ({
  layout_id: `${t.id}:${r.id}`, track_id: t.id, route: r.id,
  name: `${t.name} ${r.label}`, chip: r.chip,
})));

// Ashfall route conditions: measurable grip loss, faster heat build,
// shorter sight lines, ash-slick surface off the line.
export function ashfall_conditions() {
  return { grip: 0.78, heat_rate: 1.35, visibility: 0.55, surface: 'ash-slick' };
}
const NORMAL_CONDITIONS = surface => ({ grip: 1, heat_rate: 1, visibility: 1, surface });

// Reverse truly reverses: piece order flipped, bend direction mirrored,
// climbs become descents — the racing line is the mirror of forward.
export function reverse_layout(track) {
  return {
    ...track,
    id: track.id + '-reverse', base_id: track.base_id || track.id, route: 'reverse',
    name: track.name + ' Reverse',
    hazard_label: track.hazard_label + ' (reverse)',
    pieces: track.pieces.slice().reverse().map(([curve, hill, len]) => [-curve, -hill, len]),
  };
}

// route_variant(track, route) -> the track def for that layout.
export function route_variant(track, route = 'forward') {
  if (track.route === route) return track;
  const base = { ...track, base_id: track.base_id || track.id };
  if (route === 'reverse') return reverse_layout(base);
  if (route === 'ashfall') {
    const cond = ashfall_conditions();
    return {
      ...base, id: base.id + '-ashfall', route: 'ashfall',
      name: base.name + ' Ashfall', surface: cond.surface,
      hazard_label: base.hazard_label + ' + ashfall',
      palette: { ...base.palette, sky_mid: '#5c4a44', sky_low: '#9c7a5c', fog: '#6d625a',
        ground: '#6d625a', ground_alt: '#7a6e63' },
    };
  }
  return { ...base, route: 'forward' };
}

// ---------- 120 named corners: 12 per track, HUD-called, AI-braked ----------
export const NAMED_CORNERS = {
  'caldera-rim': ["DEADMAN'S BEND", 'CRATER KISS', 'LAVA LIP', 'WIDOWMAKER', 'ASH HAIRPIN',
    'RIM RUNNER', 'SCORIA SWEEP', 'VENT VALVE', 'FALLING EDGE', 'EMBER ESSES',
    'LAST LOOKOUT', 'PYROCLAST'],
  'basalt-tunnel': ['TUBE SQUEEZE', 'COLUMN MAZE', 'DARK APEX', 'VENT ALLEY', 'HEXAGON',
    'ECHO CHAMBER', 'BLACK RIBBON', 'STEAM GATE', 'COLLAPSE', 'GLOWWORM',
    'PILLAR DANCE', 'MOUTH OF HELL'],
  'magma-viaduct': ['BRIDGE OF SIGHS', 'LAVA LEAP', 'PILLAR SLALOM', 'MELTING POINT',
    'RIVER BEND', 'GEYSER GATE', 'CRUST CRAWL', 'SPAN NINE', 'SPLASH ZONE',
    'FURNACE ARCH', 'DROP DEAD', 'EMBER CROSSING'],
  'ash-docks': ['CRANE SWING', 'CONTAINER CANYON', 'SLICK QUAY', 'FERRY TURN',
    'RUST BUCKET', 'ASH SLIDE', 'GANTRY GAP', 'TIDE LOCK', 'BARREL ROLL',
    'DOCKMASTER', 'GREY HARBOUR', 'LAST FERRY'],
  'sulfur-flats': ['BRIMSTONE', 'GAS POCKET', 'YELLOW FEVER', 'VENT FIELD',
    'ROTTEN EGG', 'FUMAROLE', 'ACID RAIN', 'STINK BOMB', 'GEOTHERMAL',
    'SULFUR SLIDE', 'HOT SPRING', 'DEVILS BREATH'],
  'obsidian-spiral': ['GLASS STAIRCASE', 'SHARD TURN', 'MIRROR MAZE', 'SPIRAL DOWN',
    'BLACK ICE GLASS', 'CRACKED APEX', 'VIOLET VOID', 'RAZOR EDGE', 'HELIX',
    'DARK PRISM', 'FALLING GLASS', 'CORE SAMPLE'],
  'pumice-coast': ['FLOATING STONE', 'TIDE TURN', 'PUMICE RAFT', 'SALT SPRAY',
    'ASH BEACH', 'WAVE CUT', 'DRIFTWOOD', 'FOAM LINE', 'COASTAL SCREE',
    'SEA SMOKE', 'HARBOUR LIGHT', 'EBB AND FLOW'],
  'cryo-glacier': ['BLUE ICE', 'ASH SNOW', 'CREVASSE', 'FROZEN VENT', 'GLACIER TONGUE',
    'WHITEOUT', 'MELTWATER', 'ICE FALL', 'COLD SNAP', 'RIME RIBBON',
    'THAW LINE', 'FROSTBITE'],
  'ember-foundry': ['PISTON ALLEY', 'SLAG HEAP', 'CRUCIBLE', 'BELLOWS BEND',
    'FOUNDRY GATE', 'MOLTEN POUR', 'ANVIL TURN', 'COKE OVEN', 'SPARK SHOWER',
    'INGOT ROW', 'SMELTER SWEEP', 'QUENCH TANK'],
  'stormspire-scar': ['LIGHTNING ROD', 'THUNDERHEAD', 'STATIC FIELD', 'RIDGE RUNNER',
    'SCAR TISSUE', 'VOLT VAULT', 'STORM CELL', 'CHARGED AIR', 'SPIRE SHADOW',
    'GROUND STRIKE', 'TEMPEST TURN', 'EYE OF ASH'],
};

// Corner anchor points sit on real bends: every |curve|>=2 piece is a named
// corner, and the longest bends split into entry/apex pairs until there
// are exactly 12. Severity = bend strength, direction = bend sign.
function corner_anchors(track) {
  const total = track.pieces.reduce((s, p) => s + p[2], 0);
  let acc = 0;
  const bends = [];
  for (const [curve, , len] of track.pieces) {
    if (Math.abs(curve) >= 2) bends.push({ at: acc / total, span: len / total, curve });
    acc += len;
  }
  const anchors = bends.slice();
  while (anchors.length < 12) {
    anchors.sort((a, b) => b.span - a.span);
    const big = anchors.shift();
    anchors.push({ at: big.at, span: big.span / 2, curve: big.curve });
    anchors.push({ at: big.at + big.span / 2, span: big.span / 2, curve: big.curve });
  }
  return anchors.sort((a, b) => a.at - b.at).slice(0, 12);
}

// named_corners(builtOrDef) -> 12 corners in driving order for its route.
// Reverse drives the same 12 names backwards with mirrored directions.
export function named_corners(track) {
  const base_id = track.base_id || track.id.replace(/-(reverse|ashfall)$/, '');
  const names = NAMED_CORNERS[base_id] || NAMED_CORNERS[track.id];
  const def = TRACKS.find(t => t.id === base_id) || track;
  const corners = corner_anchors(def).map((a, i) => ({
    name: names[i], at: a.at, severity: Math.abs(a.curve),
    direction: Math.sign(a.curve) || 1, track_id: base_id,
  }));
  if (track.route === 'reverse') {
    return corners.slice().reverse().map(c => ({
      ...c, at: 1 - c.at, direction: -c.direction,
    })).sort((a, b) => a.at - b.at);
  }
  return corners;
}

// corner_callout(built, z): the next named corner inside callout range,
// with distance and arrow — what the HUD shouts and the AI brakes for.
export function corner_callout(built, z, range = 34000) {
  const L = built.length;
  const lap_z = ((z % L) + L) % L;
  for (const c of built.corners) {
    const dist = c.at * L - lap_z;
    if (dist > 0 && dist <= range) {
      return { ...c, distance: dist, arrow: c.direction > 0 ? '→' : '←',
        label: `${c.name} ${c.direction > 0 ? '→' : '←'}` };
    }
  }
  const first = built.corners[0];
  const wrap_dist = first.at * L + L - lap_z;
  return wrap_dist <= range
    ? { ...first, distance: wrap_dist, arrow: first.direction > 0 ? '→' : '←',
        label: `${first.name} ${first.direction > 0 ? '→' : '←'}` }
    : null;
}

// ---------- 10 heat-gate shortcuts: pay 85°C to cut the corner ----------
export const HEAT_GATE_TEMP = 85;
export const SHORTCUT_NAMES = {
  'caldera-rim': 'Crater Crack', 'basalt-tunnel': 'Service Tube',
  'magma-viaduct': 'Broken Span', 'ash-docks': 'Ferry Ramp',
  'sulfur-flats': 'Vent Chimney', 'obsidian-spiral': 'Glass Chute',
  'pumice-coast': 'Tidal Causeway', 'cryo-glacier': 'Melt Tunnel',
  'ember-foundry': 'Slag Conveyor', 'stormspire-scar': 'Lightning Scar',
};
// Entry/exit sit inside one checkpoint quarter, so the lap stays valid.
// Reverse mirrors the gate to the other side of the road and lap.
export function heat_gate_shortcut(built, racer) {
  const gate = built.shortcut;
  if (!gate) return { open: false, reason: 'no-gate' };
  if (racer.temp < HEAT_GATE_TEMP) {
    return { open: false, reason: 'too-cold', needs: HEAT_GATE_TEMP, gate };
  }
  return { open: true, gate, saves: gate.saves, heat_cost: gate.heat_cost };
}
function shortcut_for(def, length) {
  const base_id = def.base_id || def.id;
  const reverse = def.route === 'reverse';
  const entry_frac = reverse ? 0.405 : 0.56;
  const exit_frac = reverse ? 0.44 : 0.595;
  return {
    name: SHORTCUT_NAMES[base_id] || 'Heat Gate',
    entry_frac, exit_frac, gate_x: reverse ? -0.72 : 0.72,
    entry_z: entry_frac * length, exit_z: exit_frac * length,
    saves: (exit_frac - entry_frac) * length,
    min_heat: HEAT_GATE_TEMP, heat_cost: 15,
  };
}

// ---------- 90 medals: bronze/silver/gold on all 30 layouts ----------
// Targets derive from layout length + total bend severity; reverse runs
// a touch slower (mirrored line), ashfall slower still (slick + hot).
export function medal_targets(track, route = 'forward') {
  const def = route_variant(track, route);
  const total_len = def.pieces.reduce((s, p) => s + p[2], 0);
  const length = total_len * 8 * SEG_LEN;
  const severity = def.pieces.reduce((s, p) => s + Math.abs(p[0]) * p[2], 0) / total_len;
  const route_factor = route === 'ashfall' ? 1.07 : route === 'reverse' ? 1.02 : 1;
  const base = (length / 18200) * (1 + severity * 0.032) * route_factor;
  return {
    layout_id: `${def.base_id || def.id}:${route}`,
    gold: base * 0.99, silver: base * 1.09, bronze: base * 1.22,
  };
}
export function medal_for_time(time, targets) {
  if (!time || time <= 0) return null;
  if (time <= targets.gold) return 'gold';
  if (time <= targets.silver) return 'silver';
  if (time <= targets.bronze) return 'bronze';
  return null;
}
export function all_medal_targets() {
  return TRACKS.flatMap(t => ROUTE_VARIANTS.map(r => medal_targets(t, r.id)));
}
// stored: {layout_id: 'gold'|'silver'|'bronze'} -> progress out of 90
export function medal_progress(stored = {}) {
  const counts = { gold: 0, silver: 0, bronze: 0 };
  for (const m of Object.values(stored)) if (counts[m] !== undefined) counts[m]++;
  const layouts_done = counts.gold + counts.silver + counts.bronze;
  return { ...counts, layouts_done, medals: layouts_done, total: 90 };
}

// Compile pieces into segments with cumulative elevation, item-box rows,
// hazard placements and a 2D minimap outline (integrating the curve).
export function build_track(track, route = 'forward') {
  track = route_variant(track, route);
  const segs = [];
  let y = 0;
  for (const [curve, hill, len0] of track.pieces) {
    const len = len0 * 8; // ~2700 segments/lap -> ~40s laps at racing speed
    const y0 = y, y1 = y + hill * len0;
    for (let i = 0; i < len; i++) {
      const t = i / len, ease = t * t * (3 - 2 * t);
      segs.push({
        index: segs.length,
        curve: curve * Math.sin(Math.PI * clamp(t, 0, 1)) ** 0.7 * Math.sign(curve || 1) * (curve === 0 ? 0 : 1),
        y: lerp(y0, y1, ease),
        sprites: [], boxes: [], hazards: [],
      });
    }
    y = y1;
  }
  // close the loop elevation back to zero over the last pieces
  const drift = y;
  segs.forEach((s, i) => { s.y -= drift * (i / segs.length); });
  const total = segs.length;
  // item box rows every ~1/7 lap, 3 boxes across the road
  for (let k = 1; k <= 7; k++) {
    const idx = Math.floor((k / 7) * total) % total;
    segs[idx].boxes = [-0.55, 0, 0.55].map(x => ({ x, taken: 0 }));
  }
  // hazards sprinkled on straights/corners per biome, deterministic pattern
  for (let i = 320; i < total - 80; i += 340) {
    const x = ((i * 37) % 100) / 100 * 1.2 - 0.6;
    segs[i].hazards.push({ kind: track.hazard, x, phase: (i % 10) / 10 });
  }
  // roadside dressing: obsidian shards / lamp posts alternating sides
  for (let i = 0; i < total; i += 6) {
    segs[i].sprites.push({ kind: i % 12 === 0 ? 'lamp' : 'shard', x: (i % 12 === 0 ? -1 : 1) * (1.6 + ((i * 13) % 40) / 60) });
  }
  // minimap outline: walk heading by curve
  const pts = []; let mx = 0, mz = 0, heading = 0;
  for (const s of segs) {
    heading += s.curve * 0.0042;
    mx += Math.sin(heading) * 10; mz += Math.cos(heading) * 10;
    pts.push([mx, mz]);
  }
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs), minz = Math.min(...zs), maxz = Math.max(...zs);
  const map = pts.map(([x, z]) => [(x - minx) / Math.max(1, maxx - minx), (z - minz) / Math.max(1, maxz - minz)]);
  const length = total * SEG_LEN;
  const built = {
    ...track, segments: segs, seg_count: total, length, map,
    map_aspect: Math.max(1, maxx - minx) / Math.max(1, maxz - minz),
    layout_id: `${track.base_id || track.id}:${track.route || 'forward'}`,
    conditions: track.route === 'ashfall' ? ashfall_conditions() : NORMAL_CONDITIONS(track.surface),
    corners: named_corners(track),
    shortcut: shortcut_for(track, length),
  };
  // mark the heat-gate segment so the renderer + director agree on it
  const gate_idx = Math.floor(built.shortcut.entry_z / SEG_LEN) % total;
  segs[gate_idx].heat_gate = built.shortcut;
  return built;
}

export function segment_at(built, z) {
  const n = built.seg_count;
  const idx = ((Math.floor(z / SEG_LEN) % n) + n) % n;
  return built.segments[idx];
}
// top-speed fraction off line: ice is fast but treacherous, pumice floats
export const OFFTRACK_DRAG = { ash: 0.55, basalt: 0.7, crust: 0.42, pumice: 0.58, ice: 0.88, 'ash-slick': 0.46 };
