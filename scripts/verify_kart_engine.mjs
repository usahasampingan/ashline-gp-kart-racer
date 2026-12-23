// verify_kart_engine.mjs — headless proof the race engine works: AI-vs-AI
// full races on all 10 tracks, lap-time sanity, heat economy (no stall-lock),
// item-box distribution by position, every item's effect, upgrade
// monotonicity, drift tiers, purge physics, survival + elimination modes,
// championship maths, and the v3 systems: 30 layouts (forward/reverse/
// ashfall), 120 named corners, 90 medals, 10 heat-gate shortcuts,
// 6 weathers, 24 items.
// Run: node scripts/verify_kart_engine.mjs   (exit 1 on any FAIL)
import { TRACKS, build_track, LAYOUTS, ROUTE_VARIANTS, route_variant, reverse_layout,
  ashfall_conditions, named_corners, corner_callout, heat_gate_shortcut,
  medal_targets, medal_for_time, all_medal_targets, medal_progress } from '../game/src/tracks.js';
import { WEATHERS, weather_for_race, weather_system } from '../game/src/weather.js';
import { KARTS, kart_physics } from '../game/src/karts.js';
import { ITEMS, item_box_roll, item_by_id } from '../game/src/items.js';
import { create_race, step_race, use_item } from '../game/src/race_director.js';
import { drift_boost_tier } from '../game/src/drift_physics.js';
import { trigger_vent_purge, apply_purge_wave } from '../game/src/heat_system.js';
import { MODES, CUPS, new_championship, championship_apply_result, championship_standings, POINTS_TABLE } from '../game/src/modes.js';
import { make_rng } from '../game/src/rng.js';

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  ok ? pass++ : fail++;
}

// 1. content counts match the title's promises
check('30 layouts / 12 karts / 24 items / 6 modes / 6 weathers',
  LAYOUTS.length === 30 && new Set(LAYOUTS.map(l => l.layout_id)).size === 30 &&
  TRACKS.length === 10 && KARTS.length === 12 && ITEMS.length === 24 &&
  MODES.length === 6 && WEATHERS.length === 6);
check('every cup tours all 10 tracks exactly once, routes mixed FWD/REV/ASH',
  CUPS.every(c => c.tracks.length === 10 && new Set(c.tracks).size === 10 &&
    new Set(c.routes).size === 3));
check('10 distinct track hazards, one per biome',
  new Set(TRACKS.map(t => t.hazard)).size === 10,
  TRACKS.map(t => t.hazard).join(','));

// 2. AI-vs-AI full 3-lap races finish on every track, lap times sane
for (const def of TRACKS) {
  const track = build_track(def);
  const race = create_race({ track, mode: 'single', seed: 11, laps: 3, ai_only: true });
  let t = 0, stalls = 0, purges = 0, items = 0;
  while (!race.over && t < 420) {
    const ev = step_race(race, 1 / 30, {});
    for (const e of ev) {
      if (e.type === 'thermal_stall') stalls++;
      if (e.type === 'purge') purges++;
      if (e.type === 'item_use') items++;
    }
    t += 1 / 30;
  }
  const finished = race.racers.filter(r => r.finished).length;
  const best = Math.min(...race.racers.map(r => r.best_lap || 999));
  check(`AI race finishes: ${def.name}`, race.over && finished >= 7,
    `${finished}/8 finished in ${t.toFixed(0)}s, best lap ${best.toFixed(1)}s, stalls ${stalls}, purges ${purges}, items used ${items}`);
  check(`lap time sane: ${def.name}`, best > 18 && best < 95, `${best.toFixed(1)}s`);
  check(`heat economy no stall-lock: ${def.name}`, stalls <= 14 && purges >= 6,
    `${stalls} stalls vs ${purges} purges across 8 AI x 3 laps`);
}

// 3. item distribution: leaders draw defence, tail draws comebacks
{
  const rng = make_rng(99), N = 6000;
  const lead = {}, tail = {};
  for (let i = 0; i < N; i++) {
    const a = item_box_roll(1, 8, rng).id; lead[a] = (lead[a] || 0) + 1;
    const b = item_box_roll(8, 8, rng).id; tail[b] = (tail[b] || 0) + 1;
  }
  check('leader never rolls comeback items (hook/sail/horn/magnet/chrono/lavalance)',
    !lead.hook && !lead.sail && !lead.horn && !lead.magnet && !lead.chrono && !lead.lavalance);
  const comeback = tail.hook + tail.overdrive + tail.sail + tail.bellows + tail.horn + tail.magnet + tail.chrono + tail.lavalance;
  check('tail rolls comebacks often', comeback / N > 0.4,
    `${((comeback / N) * 100).toFixed(0)}% comeback items at the tail`);
  check('all 24 items reachable from midfield', (() => {
    const seen = new Set(); const r2 = make_rng(5);
    for (let i = 0; i < 8000; i++) seen.add(item_box_roll(4, 8, r2).id);
    return seen.size === 24;
  })());
}

// 4. upgrades are monotonic improvements
{
  let ok = true;
  for (const kart of KARTS) {
    const base = kart_physics(kart, { engine: 0, tires: 0, vent: 0 });
    const max = kart_physics(kart, { engine: 3, tires: 3, vent: 3 });
    ok &&= max.top_speed > base.top_speed && max.accel > base.accel && max.grip > base.grip &&
      max.heat_capacity > base.heat_capacity && max.purge_power > base.purge_power &&
      max.purge_cooldown < base.purge_cooldown;
  }
  check('upgrades improve every stat line (all 12 karts)', ok);
  const by_id = id => kart_physics(KARTS.find(k => k.id === id));
  check('new kart specials are real (glacier drift, pumice off-track)',
    by_id('glacier-skiff').drift_grip > by_id('slag-buggy').drift_grip + 0.1 &&
    by_id('pumice-floater').offroad < by_id('drill-kart').offroad &&
    by_id('storm-kite').accel > by_id('ash-runner').accel &&
    by_id('foundry-mule').weight === 10);
  const speeds = KARTS.map(k => kart_physics(k).top_speed);
  check('kart stat lines genuinely differ', Math.max(...speeds) - Math.min(...speeds) > 1800,
    `top-speed spread ${Math.round(Math.max(...speeds) - Math.min(...speeds))} u/s`);
}

// 5. drift tiers + purge physics
check('drift tiers blue/orange/white at 0.55/1.25/2.1s',
  drift_boost_tier(0.6).tier === 1 && drift_boost_tier(1.3).tier === 2 && drift_boost_tier(2.2).tier === 3);
{
  const race = create_race({ track: build_track(TRACKS[0]), mode: 'single', seed: 3, ai_only: true });
  const [a, b] = race.racers;
  a.z = 50000; a.x = 0; a.temp = 99; b.z = 50000 - 2400; b.x = 0.2; b.speed = 14000;
  const wave = trigger_vent_purge(a);
  check('vent purge fires at 99°C and cools to 34°C', !!wave && a.temp === 34, `dumped ${wave && wave.dumped.toFixed(0)}°C`);
  const res = apply_purge_wave(wave, b);
  check('purge wave shoves + heats the rival behind', res === 'purged' && b.speed < 14000 && b.temp > 38,
    `victim speed ${Math.round(b.speed)}, temp ${b.temp.toFixed(0)}°C`);
  const cold = race.racers[2]; cold.temp = 30;
  check('purge refuses when cold (<45°C)', trigger_vent_purge(cold) === null);
}

// 6. survival cloud eliminates down to one
{
  const race = create_race({ track: build_track(TRACKS[2]), mode: 'survival', seed: 21, laps: 99, ai_only: true });
  let t = 0;
  while (!race.over && t < 300) { step_race(race, 1 / 30, {}); t += 1 / 30; }
  const alive = race.racers.filter(r => !r.finished).length;
  check('survival eliminates to a single winner', race.over && alive <= 1,
    `${race.racers.filter(r => r.eliminated).length} swallowed in ${t.toFixed(0)}s`);
}

// 7. the 8 new items each do what their garage card promises
{
  const race = create_race({ track: build_track(TRACKS[6]), mode: 'single', seed: 4, ai_only: true });
  const [a, b, c] = race.racers;
  a.z = 50000; b.z = 54000; c.z = 58000; a.speed = b.speed = 14000; a.temp = 80;
  const fire = (r, id) => { r.item = item_by_id(id); use_item(race, r, []); };
  fire(a, 'cryogel');
  check('Cryo Gel freezes heat + sheds 12°C', a.heat_lock_time === 6 && a.temp === 68);
  fire(a, 'bellows');
  check('Bellows Blast boosts and stokes +10°C', a.boost_time >= 1.7 && a.temp === 78);
  fire(a, 'horn');
  check('Seismic Horn spins the kart ahead', b.spin_time >= 1.0 && b.speed < 14000);
  b.spin_time = 0; b.item = item_by_id('shield'); fire(a, 'magnet');
  check('Magnet Coil steals the held item ahead', a.item && a.item.id === 'shield' && !b.item);
  a.item = null; fire(a, 'anchor');
  check('Anchor Chain drops a live anchor', race.dropped.some(d => d.kind === 'anchor'));
  fire(a, 'phase');
  check('Phase Treads ghosts for 4s', a.phase_time === 4);
  fire(a, 'chrono');
  check('Chrono Cinder slows every rival', b.slow_time === 3 && c.slow_time === 3);
  fire(b, 'mirror');
  a.z = b.z + 2000; a.temp = 99; a.speed = 15000; a.purge_cd = 0;
  const wave = trigger_vent_purge(a);
  const res = apply_purge_wave(wave, b);
  check('Obsidian Mirror reflects the purge home', res === 'reflected' && a.speed < 15000);
}

// 8. elimination mode eats last place on the timer down to one winner
{
  const race = create_race({ track: build_track(TRACKS[9]), mode: 'elimination', seed: 17, laps: 99, ai_only: true });
  let t = 0, elims = 0;
  while (!race.over && t < 400) {
    for (const e of step_race(race, 1 / 30, {})) if (e.type === 'eliminated') elims++;
    t += 1 / 30;
  }
  const alive = race.racers.filter(r => !r.finished).length;
  check('elimination removes 7 karts, one winner left', race.over && elims === 7 && alive === 1,
    `${elims} eliminated in ${t.toFixed(0)}s`);
}

// 9. championship maths
{
  const champ = new_championship(0);
  const ids = ['you', 'a', 'b', 'c', 'd', 'e', 'f', 'g'];
  championship_apply_result(champ, ids);
  championship_apply_result(champ, ids.slice().reverse());
  const rows = championship_standings(champ, {});
  const total = rows.reduce((s, r) => s + r.points, 0);
  check('championship points conserved', total === 2 * POINTS_TABLE.reduce((a, b) => a + b, 0),
    `${total} pts over 2 races`);
}

// 10. v3 layouts: reverse truly reverses, ashfall truly changes conditions
{
  const fwd = build_track(TRACKS[0], 'forward');
  const rev = build_track(TRACKS[0], 'reverse');
  const ash = build_track(TRACKS[0], 'ashfall');
  check('30 layouts build with unique ids', (() => {
    const ids = new Set();
    for (const t of TRACKS) for (const r of ROUTE_VARIANTS) ids.add(build_track(t, r.id).layout_id);
    return ids.size === 30;
  })());
  const rev_def = reverse_layout(TRACKS[0]);
  check('reverse flips piece order, bend sign and climb sign',
    rev_def.pieces[0][0] === -TRACKS[0].pieces.at(-1)[0] &&
    rev_def.pieces[0][1] === -TRACKS[0].pieces.at(-1)[1] &&
    rev_def.pieces.at(-1)[0] === -TRACKS[0].pieces[0][0]);
  check('reverse corner order is the mirror of forward',
    rev.corners[0].name === fwd.corners.at(-1).name &&
    rev.corners.every((c, i) => c.direction === -fwd.corners.at(-1 - i).direction));
  const cond = ashfall_conditions();
  check('ashfall conditions cut grip/visibility, raise heat, ash-slick surface',
    cond.grip < 1 && cond.visibility < 1 && cond.heat_rate > 1 &&
    ash.surface === 'ash-slick' && ash.conditions.grip === cond.grip);
  check('ashfall route locks Ashfall weather', weather_for_race(0, 'ashfall').id === 'ashfall' &&
    weather_for_race(3, 'ashfall').id === 'ashfall');
  // measured in-sim: same kart, same throttle, ashfall heats faster
  const heat_after = (track, race_index) => {
    const race = create_race({ track, mode: 'single', seed: 8, race_index });
    race.countdown = 0; race.started = true;
    const you = race.racers[0];
    you.speed = 14000; you.temp = 60; you.z = 100000;
    for (let i = 0; i < 300; i++) step_race(race, 1 / 30, { you: { steer: 0, gas: true, brake: false, drift: false, purge: false, use_item: false } });
    return you.temp;
  };
  const clear_heat = heat_after(build_track(TRACKS[0], 'forward'), 0);
  const ash_heat = heat_after(build_track(TRACKS[0], 'ashfall'), 0);
  check('ashfall layout measurably heats the core faster in-sim',
    ash_heat > clear_heat + 2, `clear ${clear_heat.toFixed(1)}°C vs ashfall ${ash_heat.toFixed(1)}°C after 10s`);
}

// 11. 120 named corners, callouts, AI braking data
{
  const all = TRACKS.flatMap(t => named_corners(t));
  check('120 named corners, 12 per track, all unique',
    all.length === 120 && new Set(all.map(c => c.name)).size === 120 &&
    TRACKS.every(t => named_corners(t).length === 12));
  const built = build_track(TRACKS[0], 'forward');
  const callout = corner_callout(built, built.length * 0.382);
  check('corner_callout names the next corner with arrow + distance',
    !!callout && callout.label.includes(callout.name) && callout.distance > 0 &&
    (callout.arrow === '→' || callout.arrow === '←'),
    callout ? `${callout.label} in ${Math.round(callout.distance)}u, severity ${callout.severity}` : 'none');
  check('corner severities are real bend strengths (2..6)',
    all.every(c => c.severity >= 2 && c.severity <= 6));
}

// 12. 90 medals: monotonic targets on every layout
{
  const targets = all_medal_targets();
  check('90 medal targets (30 layouts × bronze/silver/gold)',
    targets.length === 30 && targets.every(t => t.gold < t.silver && t.silver < t.bronze));
  check('medal targets scale with route difficulty (ashfall > reverse > forward)',
    TRACKS.every(t => medal_targets(t, 'ashfall').gold > medal_targets(t, 'reverse').gold &&
      medal_targets(t, 'reverse').gold > medal_targets(t, 'forward').gold));
  const t0 = medal_targets(TRACKS[0], 'forward');
  check('medal_for_time awards gold/silver/bronze/none at the lines',
    medal_for_time(t0.gold - 0.1, t0) === 'gold' &&
    medal_for_time(t0.silver - 0.1, t0) === 'silver' &&
    medal_for_time(t0.bronze - 0.1, t0) === 'bronze' &&
    medal_for_time(t0.bronze + 5, t0) === null);
  const prog = medal_progress({ 'a:forward': 'gold', 'b:reverse': 'silver', 'c:ashfall': 'bronze' });
  check('medal_progress counts toward 90', prog.medals === 3 && prog.total === 90 && prog.gold === 1);
}

// 13. 10 heat-gate shortcuts: only >=85°C, cuts distance, lap stays valid
{
  check('every track has a named heat-gate shortcut',
    TRACKS.every(t => { const b = build_track(t); return b.shortcut && b.shortcut.name && b.shortcut.saves > 0; }));
  const built = build_track(TRACKS[0], 'forward');
  check('shortcut entry/exit share one checkpoint quarter (lap valid)',
    Math.floor(built.shortcut.entry_frac * 4) === Math.floor(built.shortcut.exit_frac * 4) &&
    TRACKS.every(t => ['forward', 'reverse', 'ashfall'].every(route => {
      const b = build_track(t, route);
      return Math.floor(b.shortcut.entry_frac * 4) === Math.floor(b.shortcut.exit_frac * 4);
    })));
  const gate_race = temp => {
    const race = create_race({ track: build_track(TRACKS[0], 'forward'), mode: 'single', seed: 6 });
    race.countdown = 0; race.started = true;
    const you = race.racers[0];
    you.z = built.shortcut.entry_z - 3000; you.x = built.shortcut.gate_x;
    you.speed = 15000; you.temp = temp; you.lap = 1; you.next_cp = 3;
    const z0 = you.z;
    let event = null;
    for (let i = 0; i < 60 && !event; i++) {
      for (const e of step_race(race, 1 / 30, { you: { steer: 0, gas: true, brake: false, drift: false, purge: false, use_item: false } }))
        if (e.type.startsWith('heat_gate')) event = e;
      you.temp = temp; // hold temperature at the test line
    }
    return { race, you, event, travelled: you.z - z0 };
  };
  const hot = gate_race(92);
  check('heat gate opens at 92°C and cuts the segment',
    hot.event && hot.event.type === 'heat_gate_shortcut' && hot.you.shortcuts_taken === 1 &&
    hot.travelled > built.shortcut.saves,
    hot.event ? `${hot.event.gate}, travelled ${Math.round(hot.travelled)}u` : 'no event');
  const cold = gate_race(70);
  check('heat gate stays sealed at 70°C and shoves you back',
    cold.event && cold.event.type === 'heat_gate_blocked' && cold.you.shortcuts_taken === 0);
  check('heat_gate_shortcut verdict honours the 85°C line exactly',
    heat_gate_shortcut(built, { temp: 85 }).open === true &&
    heat_gate_shortcut(built, { temp: 84.9 }).open === false);
}

// 14. 6 weathers: distinct measured effects, rotation, umbrella counter
{
  const signatures = new Set(WEATHERS.map(w => `${w.grip}/${w.heat_rate}/${w.visibility}/${w.item_factor}`));
  check('6 weathers each move grip/heat/visibility/items differently', signatures.size === 6);
  check('weather rotates through all 6 across races',
    new Set([0, 1, 2, 3, 4, 5].map(i => weather_for_race(i, 'forward').id)).size === 6);
  const ash_sys = weather_system('ashfall', 0, ashfall_conditions());
  check('weather_system ashfall: grip<1, heat>1, visibility<1 (no double dip)',
    ash_sys.grip === 0.78 && ash_sys.heat_rate === 1.35 && ash_sys.visibility === 0.55);
  const cryo = weather_system('forward', 4, { grip: 1, heat_rate: 1, visibility: 1 });
  check('cryo squall cools (heat<1) but slicks steering (grip<1)',
    cryo.weather.id === 'cryo-squall' && cryo.heat_rate < 1 && cryo.grip < 1);
}

// 15. the 4 new items do what their garage cards promise
{
  const race = create_race({ track: build_track(TRACKS[0], 'ashfall'), mode: 'single', seed: 4, ai_only: true });
  const [a, b] = race.racers;
  a.z = 50000; b.z = 56000; a.speed = b.speed = 14000; a.temp = 80; b.temp = 70;
  const fire = (r, id) => { r.item = item_by_id(id); use_item(race, r, []); };
  fire(a, 'lavalance');
  check('Lava Lance spins + heats the kart ahead', b.spin_time >= 1.15 && b.temp === 82 && b.speed < 14000);
  fire(a, 'umbrella');
  check('Ash Umbrella raises the 8s canopy', a.umbrella_time === 8);
  fire(a, 'cornermagnet');
  check('Corner Magnet pulls for 6s', a.corner_magnet_time === 6);
  a.spin_time = 1; a.stall_time = 1; a.temp = 95; a.speed = 2000;
  fire(a, 'secondwind');
  check('Second Wind clears spin/stall, sheds 20°C, boosts',
    a.spin_time === 0 && a.stall_time === 0 && a.temp === 75 && a.boost_time >= 2 && a.speed > 8000);
}

// 16. full AI races finish on reverse + ashfall layouts too
for (const route of ['reverse', 'ashfall']) {
  for (const ti of [0, 7]) {
    const track = build_track(TRACKS[ti], route);
    const race = create_race({ track, mode: 'single', seed: 13, laps: 3, ai_only: true,
      race_index: route === 'reverse' ? 2 : 1 });
    let t = 0, gates = 0;
    while (!race.over && t < 420) {
      for (const e of step_race(race, 1 / 30, {})) if (e.type === 'heat_gate_shortcut') gates++;
      t += 1 / 30;
    }
    const finished = race.racers.filter(r => r.finished).length;
    check(`AI race finishes: ${track.name} (${race.weather.name})`,
      race.over && finished >= 7, `${finished}/8 finished in ${t.toFixed(0)}s, heat-gate cuts ${gates}`);
  }
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
