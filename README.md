# ASHLINE GP — outrun the eruption at 99°C: 30 layouts (10 tracks × forward/reverse/ashfall), 12 karts, 24 items, 120 named corners, 90 medals, heat-gate shortcuts

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![make.fun rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/usahasampingan/ashline-gp-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![make.fun reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/usahasampingan/ashline-gp-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

The volcano is erupting and the only way out is the caldera rim road. Eight evacuation
karts race the ash line: speed and drifting pump your **Core Heat**, and heat is speed —
the hotter you run, the faster you go, until 100°C melts the engine into a **Thermal
Stall**. Your escape valve is the **Vent Purge**: dump the heat as a 360° shockwave that
cools you down and shoves every rival behind you into the lava glow. Win by daring to
race hottest without melting.

## What's inside

- **30 layouts**: 10 tracks × 3 routes — Forward, Reverse (piece order flipped, bends
  mirrored, climbs inverted) and Ashfall (locked ashfall weather: grip −22%, heat builds
  35% faster, sight lines halved, ash-slick surface). Tracks: Caldera Rim (rockfall),
  Basalt Tunnel (wall vent jets), Magma Viaduct (lava splash geysers), Ash Docks
  (swinging crane crates on slick ash), Sulfur Flats (timed gas vents), Obsidian Spiral
  (cracked-glass shortcut), Pumice Coast (tidal wash that cools + shoves), Cryo Ash
  Glacier (ice slicks), Ember Foundry (piston crushers), Stormspire Scar (lightning
  strikes). Off-track surfaces punish differently per biome — ice is fast, crust is not.
- **120 named corners** (12 per track — DEADMAN'S BEND, WIDOWMAKER, BRIDGE OF SIGHS,
  GLASS STAIRCASE…): the HUD calls the next corner with its arrow, and AI drivers brake
  and drift by each corner's severity. Reverse drives the same 12 names backwards.
- **10 heat-gate shortcuts**: a cracked gate on every track that only melts open at
  **85°C+** — pay 15°C to cut the segment, checkpoints stay valid. Too cold and the
  sealed gate shoves you back to the racing line.
- **90 medals**: bronze/silver/gold time-trial targets on all 30 layouts, derived from
  layout length + bend severity (ashfall targets run slowest), saved per layout with
  progress shown in the garage and championship screens.
- **6 weathers** rotating race to race — Clear Ash, Ashfall, Sulfur Fog, Ember Rain,
  Cryo Squall, Storm Static — each moving grip, heat build, visibility and item-box
  resupply by different measured amounts, badge shown in the HUD.
- **12 karts** with real stat lines (speed / accel / grip / heat capacity / weight):
  Slag-Buggy, Heat-Tank, Cryo-Trike, Drill-Kart, Ash Runner, Vent Sled, Obsidian Dart,
  Magma Hauler, Glacier Skiff (drift-grip king), Foundry Mule (immovable at 99°C),
  Storm Kite (explosive launch), Pumice Floater (skims ash banks) — each with 3 upgrade
  lines (engine / tires / vent) × 3 tiers that move measurable physics: top speed,
  stall line, purge power and cooldown.
- **24 items** from position-weighted item boxes (leaders draw defence, the tail draws
  comebacks): Coolant Can, Seismic Mine, Ash Screen, Magma Hook, Blast Shield,
  Overdrive Core, Vent Charge, Basalt Ram, Sulfur Bomb, Slipstream Sail, Heat Siphon,
  Phoenix Feather, Cryo Gel (heat freeze), Seismic Horn, Anchor Chain, Bellows Blast,
  Obsidian Mirror (reflects a Vent Purge home), Magnet Coil (steals a held item),
  Phase Treads (ghost through hazards), Chrono Cinder (slows the whole field),
  Lava Lance (piercing spin + heat), Ash Umbrella (negates weather penalties),
  Corner Magnet (apex grip pull), Second Wind (clears spin/stall, sheds heat).
  Every item has a counter.
- **8 AI rivals** with personalities — BRUNO the Rammer, KEIKO the Apex-Drifter, IGNIS
  the Heat-Hoarder, VERA the Item-Sniper, OTTO the Blocker, NIA the Slipstreamer, RUE
  the Risk-Taker, MOSS Steady Eddie — racing-line driving, drift habits, heat daring,
  item timing, gentle rubber-banding.
- **6 modes**: Grand Prix (3 cups × 10 races — every cup tours all 10 tracks over a
  mixed Forward/Reverse/Ashfall route calendar, championship points), Single Race
  (pick track + route), Time Trial (race your own ghost, chase the 90 medals),
  Pyroclastic Survival (the ash cloud eliminates last place), Elimination (last place
  out every 25s), Versus Cup (2P split-screen keyboard).
- **Core systems**: drift-boost 3 tiers (blue/orange/white sparks), Core Heat +
  Vent Purge, slipstream, anti-shortcut checkpoints, live minimap + standings,
  countdown / final-lap / photo-finish race director, procedural WebAudio foley
  (engine hum pitched by heat, purge boom, item chimes).

## How to play

| Action | Player 1 | Player 2 (Versus) |
| --- | --- | --- |
| Drive / steer | Arrow keys | W A S D |
| Drift (hold in corners) | Shift | Q |
| Use item | Space / Enter | E |
| Vent Purge | V | R |
| Pause / mute | P / M | — |

Menus are mouse-clickable. Run at 92–99°C for max heat bonus, purge before 100°C —
ideally with a rival right behind you.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node scripts/verify_kart_engine.mjs   # headless engine proof (84 checks)
MAKEFUN_OUTPUT_DIR=out node main.ts    # build the make.fun dossier
```

Plain static files, ES modules, canvas 2D pseudo-3D chase camera, zero dependencies,
zero network requests — `game/index.html` runs offline.

## Architecture (module = feature)

`game/src/tracks.js` (30 layouts: `route_variant`, `reverse_layout`,
`ashfall_conditions`, `named_corners`, `corner_callout`, `heat_gate_shortcut`,
`medal_targets`, `medal_for_time`) · `weather.js` (6 weathers, `weather_system`) ·
`karts.js` (12 karts + upgrades) ·
`items.js` (24 items, `item_box_roll`) · `ai_drivers.js` (8 rivals, corner-severity
braking) · `modes.js` (6 modes + championship route calendar) ·
`heat_system.js` (`trigger_vent_purge`) ·
`drift_physics.js` (`drift_boost_tier`, slipstream) · `race_director.js` (pure
simulation shared by game + verifier) · `render.js` (pseudo-3D renderer) ·
`hud.js` · `audio.js` · `main.js` (screens, input, shot scenes).
