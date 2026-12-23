// verify_kart_engine.mjs — headless proof the race engine works: AI-vs-AI
// full races on all 10 tracks, lap-time sanity, heat economy (no stall-lock),
// item-box distribution by position, every item's effect, upgrade
// monotonicity, drift tiers, purge physics, survival + elimination modes
// and championship maths.
// Run: node scripts/verify_kart_engine.mjs   (exit 1 on any FAIL)
import { TRACKS, build_track } from '../game/src/tracks.js';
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
check('10 tracks / 12 karts / 20 items / 6 modes',
  TRACKS.length === 10 && KARTS.length === 12 && ITEMS.length === 20 && MODES.length === 6);
check('every cup tours all 10 tracks exactly once',
  CUPS.every(c => c.tracks.length === 10 && new Set(c.tracks).size === 10));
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
  check('leader never rolls comeback items (hook/sail/horn/magnet/chrono)',
    !lead.hook && !lead.sail && !lead.horn && !lead.magnet && !lead.chrono);
  const comeback = tail.hook + tail.overdrive + tail.sail + tail.bellows + tail.horn + tail.magnet + tail.chrono;
  check('tail rolls comebacks often', comeback / N > 0.4,
    `${((comeback / N) * 100).toFixed(0)}% comeback items at the tail`);
  check('all 20 items reachable from midfield', (() => {
    const seen = new Set(); const r2 = make_rng(5);
    for (let i = 0; i < 6000; i++) seen.add(item_box_roll(4, 8, r2).id);
    return seen.size === 20;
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

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
