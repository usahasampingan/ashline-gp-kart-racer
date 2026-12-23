// race_director.js — the pure simulation: grid, countdown, laps with
// anti-shortcut checkpoints, live positions, item boxes, dropped hazards,
// track hazards, collisions, survival cloud, photo-finish results, plus
// route/weather conditions, named-corner callouts and heat-gate shortcuts.
// No DOM here: the browser game and the headless verifier step the same code.
import { make_rng, clamp } from './rng.js';
import { SEG_LEN, segment_at, OFFTRACK_DRAG, corner_callout, heat_gate_shortcut } from './tracks.js';
import { weather_system } from './weather.js';
import { KARTS, kart_physics } from './karts.js';
import { item_box_roll } from './items.js';
import { AI_DRIVERS, ai_drive_input, rubber_band_factor } from './ai_drivers.js';
import { update_core_heat, trigger_vent_purge, apply_purge_wave, heat_speed_bonus } from './heat_system.js';
import { update_drift, slipstream_strength } from './drift_physics.js';

export const CHECKPOINTS_PER_LAP = 4;

function make_racer(id, name, kart_def, upgrades, driver, is_player, player_no) {
  return {
    id, name, kart_def, driver, is_player, player_no,
    phys: kart_physics(kart_def, upgrades),
    x: 0, z: 0, speed: 0, temp: 38, lap: 1, next_cp: 1, cp_missed: false,
    position: 8, finished: false, finish_time: 0, eliminated: false,
    item: null, item_age: 0, shield_time: 0, spin_time: 0, stall_time: 0,
    boost_time: 0, boost_tier: 0, overdrive_time: 0, ram_time: 0, sail_time: 0,
    blind_time: 0, phoenix: false, vent_charge: false,
    heat_lock_time: 0, anchor_time: 0, reflect_time: 0, phase_time: 0, slow_time: 0,
    umbrella_time: 0, corner_magnet_time: 0, gate_lap: -1, gate_blocked_lap: -1,
    shortcuts_taken: 0, next_corner: null,
    drifting: false, drift_dir: 0, drift_charge: 0, steer_visual: 0,
    offtrack: false, purge_cd: 0, purge_anim: 0, slip: 0, best_lap: 0, lap_start: 0,
    stalls: 0, purges: 0, items_used: 0,
  };
}

export function create_race(opts) {
  const { track, mode = 'single', seed = 7, laps = 3, player_kart = 0,
    upgrades = { engine: 1, tires: 1, vent: 1 }, humans = 1, ai_only = false,
    ghost = null, race_index = 0 } = opts;
  const route = track.route || 'forward';
  const conditions = weather_system(route, race_index, track.conditions);
  const rng = make_rng(seed);
  const racers = [];
  if (!ai_only) {
    racers.push(make_racer('you', 'YOU', KARTS[player_kart], upgrades, null, true, 1));
    if (humans === 2) racers.push(make_racer('p2', 'PLAYER 2', KARTS[(player_kart + 3) % KARTS.length], upgrades, null, true, 2));
  }
  const drivers = AI_DRIVERS.slice(0, 8 - racers.length);
  for (const d of drivers) racers.push(make_racer(d.id, d.name, KARTS[d.kart], { engine: 1, tires: 1, vent: 1 }, d, false, 0));
  // start grid: two columns behind the line, player mid-pack
  racers.forEach((r, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    r.z = -1400 - row * 1500;
    r.x = col === 0 ? -0.42 : 0.42;
    r.position = i + 1;
  });
  // reset item boxes / hazard timers on the shared built track
  for (const s of track.segments) for (const b of s.boxes) b.taken = 0;
  return {
    track, mode, laps, rng, racers, time: 0, countdown: 3.2, started: false,
    route, weather: conditions.weather, conditions,
    visibility: conditions.visibility, corner_callout: null,
    dropped: [], waves: [], events: [], finished_count: 0, over: false,
    cloud_z: mode === 'survival' ? -26000 : -Infinity, cloud_speed: 0,
    elim_timer: 25, elim_count: 0,
    ghost, ghost_z: -1400, final_lap_announced: false,
  };
}

const EMPTY_INPUT = { steer: 0, gas: false, brake: false, drift: false, purge: false, use_item: false };

export function step_race(state, dt, human_inputs = {}) {
  const ev = [];
  state.events = ev;
  if (state.over) return ev;
  if (state.countdown > 0) {
    state.countdown -= dt;
    if (state.countdown <= 0) { state.started = true; ev.push({ type: 'go' }); }
    return ev;
  }
  state.time += dt;
  const { track, racers } = state;
  const leader_z = Math.max(...racers.map(r => r.z));
  const ctx = {
    track, field: racers, dropped: state.dropped, rng: state.rng,
    segment_ahead: (z, n) => segment_at(track, z + n * SEG_LEN),
    corner_ahead: r => corner_callout(track, r.z, 30000),
    shortcut: track.shortcut, weather: state.weather,
  };

  for (const r of racers) {
    if (r.finished) { r.speed = Math.max(0, r.speed - 4000 * dt); r.z += r.speed * dt; continue; }
    let input = EMPTY_INPUT;
    if (r.is_player) input = human_inputs[r.id] || EMPTY_INPUT;
    else if (state.mode === 'timetrial') input = EMPTY_INPUT;
    else input = ai_drive_input(r, dt, ctx);

    // timers
    for (const k of ['shield_time','spin_time','stall_time','boost_time','overdrive_time','ram_time','sail_time','blind_time','purge_anim','heat_lock_time','anchor_time','reflect_time','phase_time','slow_time','umbrella_time','corner_magnet_time'])
      r[k] = Math.max(0, r[k] - dt);
    if (r.item) r.item_age += dt;

    if (input.use_item && r.item) use_item(state, r, ev);
    if (input.purge) {
      const wave = trigger_vent_purge(r);
      if (wave) { state.waves.push(wave); r.purges++; ev.push({ type: 'purge', kart: r }); }
    }
    for (const e of update_drift(r, dt, input)) ev.push({ type: e, kart: r });
    for (const e of update_core_heat(r, dt, input)) {
      if (e === 'thermal_stall') r.stalls++;
      ev.push({ type: e, kart: r });
    }
    // weather/route heat: ashfall + ember rain cook faster, cryo cools.
    // Ash Umbrella caps the penalty at baseline while it lasts.
    const heat_factor = r.umbrella_time > 0
      ? Math.min(1, state.conditions.heat_rate) : state.conditions.heat_rate;
    if (heat_factor !== 1 && r.speed > 2000 && r.heat_lock_time <= 0) {
      r.temp = clamp(r.temp + (heat_factor - 1) * 5.2 * clamp(r.speed / r.phys.top_speed, 0, 1.2) * dt, 18, 118);
    }
    r.next_corner = corner_callout(track, r.z);
    if (r.is_player && r.player_no === 1) state.corner_callout = r.next_corner;

    // --- longitudinal physics
    const seg = segment_at(track, r.z);
    r.offtrack = Math.abs(r.x) > 1;
    let top = r.phys.top_speed * heat_speed_bonus(r.temp);
    if (r.boost_time > 0) top *= 1.30;
    if (r.overdrive_time > 0) top *= 1.35;
    r.slip = slipstream_strength(r, racers);
    top *= 1 + r.slip * 0.13;
    if (!r.is_player) top *= rubber_band_factor(r, leader_z) * (0.94 + r.driver.skill * 0.075);
    if (r.offtrack) top *= OFFTRACK_DRAG[track.surface] / r.phys.offroad;
    if (r.blind_time > 0) top *= 0.72;
    if (r.anchor_time > 0) top *= 0.55;   // Anchor Chain drag
    if (r.slow_time > 0) top *= 0.75;     // Chrono Cinder dilation
    const crippled = r.spin_time > 0 || r.stall_time > 0;
    if (crippled) top = Math.min(top, 900);
    if (input.gas && !crippled) {
      r.speed += r.phys.accel * (1 - r.speed / (top * 1.25)) * dt;
      if (r.speed > top) r.speed = Math.max(top, r.speed - 5200 * dt);
    } else if (input.brake) {
      r.speed = Math.max(0, r.speed - 9500 * dt);
    } else {
      r.speed = Math.max(0, r.speed - 2600 * dt);
      if (r.speed > top) r.speed = Math.max(top, r.speed - 5200 * dt);
    }
    if (r.drifting) r.speed = Math.max(0, r.speed - 700 * dt);

    // --- lateral physics: steering vs centrifugal push out of the bend
    const speed_frac = clamp(r.speed / r.phys.top_speed, 0, 1.3);
    // weather/route grip (ashfall slick) unless the Ash Umbrella is up;
    // Corner Magnet adds apex grip on top
    const grip_factor = (r.umbrella_time > 0 ? Math.max(1, state.conditions.grip) : state.conditions.grip)
      * (r.corner_magnet_time > 0 ? 1.45 : 1);
    const steer_authority = (r.drifting ? 1.9 : 1.55) * r.phys.grip * grip_factor * clamp(speed_frac * 1.6, 0, 1);
    if (!crippled) r.x += input.steer * steer_authority * dt;
    r.x -= seg.curve * speed_frac * speed_frac * dt * 0.34 * (r.drifting ? 0.55 : 1)
      * (r.corner_magnet_time > 0 ? 0.5 : 1) / Math.max(0.6, grip_factor);
    r.x = clamp(r.x, -2.1, 2.1);
    if (!r.drifting) r.steer_visual = input.steer * 0.55;

    const prev_z = r.z;
    r.z += r.speed * dt;
    check_heat_gate(state, r, prev_z, ev);
    update_lap_and_checkpoints(state, r, ev);
    pickup_item_box(state, r, ev);
    hit_track_hazard(state, r, seg, ev);
  }

  collide_karts(state, ev);
  update_dropped(state, dt, ev);
  // purge waves resolve once, the tick they fire
  for (const wave of state.waves) {
    for (const r of racers) {
      const res = apply_purge_wave(wave, r);
      if (res) ev.push({ type: res, kart: r, by: wave.owner });
    }
  }
  state.waves.length = 0;

  if (state.mode === 'survival') update_survival_cloud(state, dt, ev);
  if (state.mode === 'elimination') update_elimination(state, dt, ev);
  if (state.ghost && state.ghost.length) {
    const idx = Math.min(state.ghost.length - 1, Math.floor(state.time * 10));
    state.ghost_z = state.ghost[idx];
  }
  update_positions(state);
  const humans = racers.filter(r => r.is_player);
  const humans_done = humans.length > 0 && humans.every(r => r.finished);
  if ((racers.length && humans_done && state.mode !== 'survival' && state.mode !== 'elimination') ||
      racers.every(r => r.finished) ||
      ((state.mode === 'survival' || state.mode === 'elimination') &&
        racers.filter(r => !r.finished).length <= 1)) {
    state.over = true;
    ev.push({ type: 'race_over' });
  }
  return ev;
}

function update_lap_and_checkpoints(state, r, ev) {
  const L = state.track.length;
  const lap_z = ((r.z % L) + L) % L;
  const cp = Math.floor(lap_z / (L / CHECKPOINTS_PER_LAP)) + 1; // 1..4
  if (cp === r.next_cp) r.next_cp = cp % CHECKPOINTS_PER_LAP + 1;
  else if (cp !== ((r.next_cp + CHECKPOINTS_PER_LAP - 2) % CHECKPOINTS_PER_LAP) + 1 && r.z > 0) {
    // jumped past a checkpoint (hook slingshot / crack shortcut): lap won't
    // count until the missed gate is crossed — anti-shortcut rule
    r.cp_missed = true;
  }
  const lap = Math.floor(r.z / L) + 1;
  if (lap > r.lap) {
    if (r.cp_missed) { r.cp_missed = false; r.next_cp = 1; ev.push({ type: 'lap_invalid', kart: r }); r.z -= L * 0.0; }
    r.lap = lap;
    const lap_time = state.time - r.lap_start;
    if (r.lap_start > 0 && lap_time > 5 && (!r.best_lap || lap_time < r.best_lap)) r.best_lap = lap_time;
    r.lap_start = state.time;
    if (r.is_player && lap === state.laps && !state.final_lap_announced) {
      state.final_lap_announced = true; ev.push({ type: 'final_lap', kart: r });
    }
    if (lap > state.laps && !r.finished) {
      r.finished = true; r.finish_time = state.time; state.finished_count++;
      ev.push({ type: 'finish', kart: r, place: state.finished_count });
    }
  }
}

// Heat-gate shortcut: cross the cracked gate line on the gate side of the
// road at >=85°C and the gate melts open — you cut to the exit, pay 15°C,
// checkpoints stay valid (entry/exit share one checkpoint quarter).
// Too cold and the sealed gate shoves you back to the racing line.
function check_heat_gate(state, r, prev_z, ev) {
  const gate = state.track.shortcut;
  if (!gate || r.finished) return;
  const L = state.track.length;
  const lap = Math.floor(prev_z / L);
  const gate_z = lap * L + gate.entry_z;
  if (prev_z >= gate_z || r.z < gate_z) return;
  if (Math.abs(r.x - gate.gate_x) > 0.38) return; // stayed on the main line
  if (r.gate_lap === lap) return;
  const verdict = heat_gate_shortcut(state.track, r);
  if (verdict.open) {
    r.gate_lap = lap;
    r.z += verdict.saves;
    r.temp = clamp(r.temp - verdict.heat_cost, 18, 118);
    r.boost_time = Math.max(r.boost_time, 0.7);
    r.shortcuts_taken++;
    ev.push({ type: 'heat_gate_shortcut', kart: r, gate: gate.name });
  } else if (r.gate_blocked_lap !== lap) {
    r.gate_blocked_lap = lap;
    r.speed *= 0.5;
    r.x += (r.x > 0 ? -0.45 : 0.45);
    ev.push({ type: 'heat_gate_blocked', kart: r, gate: gate.name, needs: verdict.needs });
  }
}

function pickup_item_box(state, r, ev) {
  if (state.mode === 'timetrial' || r.item) return;
  const seg = segment_at(state.track, r.z);
  for (const box of seg.boxes) {
    if (box.taken > 0) { box.taken = Math.max(0, box.taken - 1 / 60); continue; }
    if (Math.abs(r.x - box.x) < 0.34) {
      box.taken = 6 * state.conditions.item_factor; // weather resupply rate
      r.item = item_box_roll(r.position, state.racers.length, state.rng);
      r.item_age = 0;
      ev.push({ type: 'item_box', kart: r, item: r.item });
      return;
    }
  }
}

function hit_track_hazard(state, r, seg, ev) {
  if (r.phase_time > 0) return; // Phase Treads ghost through hazards
  for (const hz of seg.hazards) {
    const cycle = (state.time * 0.14 + hz.phase) % 1;
    const active = cycle < 0.55;
    if (!active || Math.abs(r.x - hz.x) > 0.3 || r.speed < 2500) continue;
    if (hz.kind === 'rockfall' || hz.kind === 'crate' || hz.kind === 'crusher') {
      if (r.shield_time > 0) { r.shield_time = 0; ev.push({ type: 'shield_block', kart: r }); }
      else if (r.spin_time <= 0) { r.spin_time = 1.1; r.speed *= 0.35; ev.push({ type: 'hazard_hit', kart: r, kind: hz.kind }); }
    } else if (hz.kind === 'crack') {
      r.boost_time = Math.max(r.boost_time, 1.1); r.temp = clamp(r.temp + 6, 18, 118);
      ev.push({ type: 'shortcut_boost', kart: r });
    } else if (hz.kind === 'tidal') {
      // coastal wash: cools the core but pushes you toward the edge
      r.temp = clamp(r.temp - 1.4, 18, 118);
      r.x += (r.x >= hz.x ? 1 : -1) * 0.02;
      if (state.rng() < 0.02) ev.push({ type: 'hazard_vent', kart: r, kind: hz.kind });
    } else if (hz.kind === 'iceslick') {
      // glacier slick: no slowdown, but the kart slides wide
      r.x += (r.x >= 0 ? 1 : -1) * 0.045;
      r.steer_visual = (r.x >= 0 ? 1 : -1) * 0.8;
      if (state.rng() < 0.02) ev.push({ type: 'hazard_vent', kart: r, kind: hz.kind });
    } else if (hz.kind === 'lightning') {
      if (r.shield_time > 0) { r.shield_time = 0; ev.push({ type: 'shield_block', kart: r }); }
      else if (r.spin_time <= 0) {
        r.spin_time = 0.7; r.speed *= 0.55; r.temp = clamp(r.temp + 7, 18, 118);
        ev.push({ type: 'hazard_hit', kart: r, kind: hz.kind });
      }
    } else { // ventjet / gasvent / lavasplash: shove + heat
      r.x += (r.x >= hz.x ? 1 : -1) * 0.012;
      r.temp = clamp(r.temp + 0.55, 18, 118);
      if (state.rng() < 0.02) ev.push({ type: 'hazard_vent', kart: r, kind: hz.kind });
    }
  }
}

function collide_karts(state, ev) {
  const rs = state.racers;
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (a.finished || b.finished) continue;
    if (a.phase_time > 0 || b.phase_time > 0) continue; // ghosting
    if (Math.abs(a.z - b.z) < 950 && Math.abs(a.x - b.x) < 0.34) {
      const push = (a.x >= b.x ? 1 : -1) * 0.02;
      const heavy = a.phys.weight - b.phys.weight;
      a.x += push * (1 - heavy * 0.06); b.x -= push * (1 + heavy * 0.06);
      if (a.ram_time > 0 && b.spin_time <= 0) { b.spin_time = 0.8; b.speed *= 0.5; ev.push({ type: 'ram_hit', kart: b, by: a }); }
      if (b.ram_time > 0 && a.spin_time <= 0) { a.spin_time = 0.8; a.speed *= 0.5; ev.push({ type: 'ram_hit', kart: a, by: b }); }
      const avg = (a.speed + b.speed) / 2;
      a.speed = a.speed * 0.82 + avg * 0.18; b.speed = b.speed * 0.82 + avg * 0.18;
    }
  }
}

function update_dropped(state, dt, ev) {
  for (const hz of state.dropped) hz.age += dt;
  state.dropped = state.dropped.filter(hz => hz.age < 25);
  for (const hz of state.dropped) {
    for (const r of state.racers) {
      if (r === hz.owner || r.finished || hz.age < 0.7 || r.phase_time > 0) continue;
      if (Math.abs(r.z - hz.z) < 800 && Math.abs(r.x - hz.x) < 0.36) {
        if (hz.kind === 'mine') {
          if (r.shield_time > 0) { r.shield_time = 0; ev.push({ type: 'shield_block', kart: r }); }
          else { r.spin_time = Math.max(r.spin_time, 1.3); r.speed *= 0.3; ev.push({ type: 'mine_hit', kart: r }); }
          hz.age = 99;
        } else if (hz.kind === 'anchor') {
          if (r.shield_time > 0) { r.shield_time = 0; ev.push({ type: 'shield_block', kart: r }); }
          else { r.anchor_time = 3; r.speed *= 0.6; ev.push({ type: 'anchor_hit', kart: r }); }
          hz.age = 99;
        } else if (hz.kind === 'ashscreen' && r.blind_time <= 0) {
          r.blind_time = 3; ev.push({ type: 'ash_blind', kart: r });
        }
      }
    }
  }
  state.dropped = state.dropped.filter(hz => hz.age < 25);
}

function update_survival_cloud(state, dt, ev) {
  // the pyroclastic wall accelerates; last kart it swallows is eliminated
  state.cloud_speed = 11300 + state.time * 88;
  state.cloud_z += state.cloud_speed * dt;
  for (const r of state.racers) {
    if (!r.finished && r.z < state.cloud_z) {
      r.finished = true; r.eliminated = true; r.finish_time = state.time;
      state.finished_count++;
      ev.push({ type: 'eliminated', kart: r });
    }
  }
}

// Elimination: every 25s (shrinking to 13s) whoever runs last is out,
// until one kart remains. Ties break toward the slower kart.
function update_elimination(state, dt, ev) {
  state.elim_timer -= dt;
  if (state.elim_timer > 0) return;
  const alive = state.racers.filter(r => !r.finished);
  if (alive.length <= 1) return;
  const last = alive.slice().sort((a, b) => a.z - b.z || a.speed - b.speed)[0];
  last.finished = true; last.eliminated = true; last.finish_time = state.time;
  state.finished_count++; state.elim_count++;
  state.elim_timer = Math.max(13, 25 - state.elim_count * 2);
  ev.push({ type: 'eliminated', kart: last });
}

export function use_item(state, r, ev) {
  const item = r.item; r.item = null; r.items_used++;
  ev.push({ type: 'item_use', kart: r, item });
  const ahead = state.racers.filter(o => o !== r && !o.finished && o.z > r.z)
    .sort((a, b) => a.z - b.z)[0];
  switch (item.id) {
    case 'coolant': r.temp = clamp(r.temp - 45, 18, 118); break;
    case 'mine': state.dropped.push({ kind: 'mine', x: r.x, z: r.z - 1200, owner: r, age: 0 }); break;
    case 'ashscreen': state.dropped.push({ kind: 'ashscreen', x: r.x, z: r.z - 1400, owner: r, age: 0 }); break;
    case 'hook':
      if (ahead && ahead.z - r.z < 16000) {
        const resist = clamp(1 - (ahead.phys.weight - 5) * 0.07, 0.4, 1.15);
        // slingshot may not skip the next checkpoint gate (anti-shortcut)
        const L = state.track.length, gate = (Math.floor(r.z / (L / CHECKPOINTS_PER_LAP)) + 1) * (L / CHECKPOINTS_PER_LAP);
        r.z = Math.min(ahead.z + 1100, r.z + (ahead.z - r.z + 1100) * resist, gate - 60);
        r.boost_time = Math.max(r.boost_time, 0.8);
      } else r.boost_time = Math.max(r.boost_time, 0.6);
      break;
    case 'shield': r.shield_time = 8; break;
    case 'overdrive': r.overdrive_time = 4; r.temp = clamp(r.temp + 18, 18, 118); break;
    case 'ventcharge': r.vent_charge = true; r.purge_cd = 0; break;
    case 'ram': r.ram_time = 5; break;
    case 'bomb': {
      const tz = r.z + 9500;
      for (const o of state.racers) {
        if (o === r || o.finished) continue;
        if (Math.abs(o.z - tz) < 3600 && Math.abs(o.x - r.x) < 0.85) {
          if (o.shield_time > 0) { o.shield_time = 0; ev.push({ type: 'shield_block', kart: o }); }
          else { o.spin_time = Math.max(o.spin_time, 1.2); o.speed *= 0.35; ev.push({ type: 'bomb_hit', kart: o, by: r }); }
        }
      }
      ev.push({ type: 'bomb_blast', kart: r, z: tz, x: r.x });
      break;
    }
    case 'sail': r.sail_time = 8; break;
    case 'siphon':
      if (ahead && ahead.z - r.z < 11000) {
        const stolen = Math.min(25, Math.max(0, ahead.temp - 30));
        ahead.temp -= stolen; r.temp = clamp(r.temp - stolen * 0.8, 18, 118);
        ev.push({ type: 'siphon_hit', kart: ahead, by: r });
      }
      break;
    case 'phoenix': r.phoenix = true; break;
    case 'cryogel': r.heat_lock_time = 6; r.temp = clamp(r.temp - 12, 18, 118); break;
    case 'horn':
      if (ahead && ahead.z - r.z < 8000) {
        if (ahead.shield_time > 0) { ahead.shield_time = 0; ev.push({ type: 'shield_block', kart: ahead }); }
        else { ahead.spin_time = Math.max(ahead.spin_time, 1.0); ahead.speed *= 0.45;
          ev.push({ type: 'horn_hit', kart: ahead, by: r }); }
      }
      break;
    case 'anchor': state.dropped.push({ kind: 'anchor', x: r.x, z: r.z - 1200, owner: r, age: 0 }); break;
    case 'bellows': r.boost_time = Math.max(r.boost_time, 1.7); r.temp = clamp(r.temp + 10, 18, 118); break;
    case 'mirror': r.reflect_time = 8; break;
    case 'magnet':
      if (ahead && ahead.z - r.z < 10000 && ahead.item) {
        r.item = ahead.item; r.item_age = 0; ahead.item = null;
        ev.push({ type: 'magnet_steal', kart: ahead, by: r });
      } else r.boost_time = Math.max(r.boost_time, 0.5);
      break;
    case 'phase': r.phase_time = 4; break;
    case 'chrono':
      for (const o of state.racers) {
        if (o === r || o.finished) continue;
        if (o.shield_time > 0) { o.shield_time = 0; ev.push({ type: 'shield_block', kart: o }); }
        else { o.slow_time = 3; ev.push({ type: 'chrono_hit', kart: o, by: r }); }
      }
      break;
    case 'lavalance':
      if (ahead && ahead.z - r.z < 13000) {
        if (ahead.reflect_time > 0) {
          ahead.reflect_time = 0; r.spin_time = Math.max(r.spin_time, 0.9); r.speed *= 0.55;
          ev.push({ type: 'lance_reflected', kart: r, by: ahead });
        } else if (ahead.shield_time > 0) {
          ahead.shield_time = 0; ev.push({ type: 'shield_block', kart: ahead });
        } else {
          ahead.spin_time = Math.max(ahead.spin_time, 1.15); ahead.speed *= 0.4;
          ahead.temp = clamp(ahead.temp + 12, 18, 118);
          ev.push({ type: 'lance_hit', kart: ahead, by: r });
        }
      } else r.boost_time = Math.max(r.boost_time, 0.5);
      break;
    case 'umbrella': r.umbrella_time = 8; break;
    case 'cornermagnet': r.corner_magnet_time = 6; break;
    case 'secondwind':
      r.spin_time = 0; r.stall_time = 0; r.blind_time = 0; r.anchor_time = 0; r.slow_time = 0;
      r.temp = clamp(r.temp - 20, 18, 118);
      r.boost_time = Math.max(r.boost_time, 2);
      r.speed = Math.max(r.speed, r.phys.top_speed * 0.72);
      break;
  }
}

export function update_positions(state) {
  const sorted = state.racers.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.eliminated === b.eliminated ? a.finish_time - b.finish_time : a.eliminated ? 1 : -1;
    if (a.finished) return a.eliminated ? 1 : -1;
    if (b.finished) return b.eliminated ? -1 : 1;
    return b.z - a.z;
  });
  sorted.forEach((r, i) => { r.position = i + 1; });
  state.standings = sorted;
  return sorted;
}
