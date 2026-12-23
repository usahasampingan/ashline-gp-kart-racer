// tracks.js — the 10 ASHLINE GP circuits. Each track is a list of road pieces
// (curve = bend strength, hill = climb, len = segment count) compiled into
// pseudo-3D segments, plus its biome palette, signature hazard and the
// off-track surface that punishes leaving the racing line.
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

// Compile pieces into segments with cumulative elevation, item-box rows,
// hazard placements and a 2D minimap outline (integrating the curve).
export function build_track(track) {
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
  return { ...track, segments: segs, seg_count: total, length: total * SEG_LEN, map };
}

export function segment_at(built, z) {
  const n = built.seg_count;
  const idx = ((Math.floor(z / SEG_LEN) % n) + n) % n;
  return built.segments[idx];
}
// top-speed fraction off line: ice is fast but treacherous, pumice floats
export const OFFTRACK_DRAG = { ash: 0.55, basalt: 0.7, crust: 0.42, pumice: 0.58, ice: 0.88 };
