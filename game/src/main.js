// main.js — ASHLINE GP shell: title / mode / garage / track / championship
// screens, keyboard+mouse input, the race loop (incl. 2P split-screen),
// results, and deterministic ?shot= scenes for the dossier screenshots.
import { TRACKS, build_track, ROUTE_VARIANTS, route_chip, medal_targets, medal_for_time, medal_progress } from './tracks.js';
import { KARTS, UPGRADE_LINES, kart_physics } from './karts.js';
import { ITEMS } from './items.js';
import { MODES, CUPS, cup_route, new_championship, championship_apply_result, championship_standings, POINTS_TABLE } from './modes.js';
import { create_race, step_race, update_positions } from './race_director.js';
import { draw_race_view, draw_backdrop, draw_kart, round_rect, shade } from './render.js';
import { draw_hud } from './hud.js';
import { audio_init, audio_engine, audio_mute_toggle, audio_muted, sfx } from './audio.js';
import { clamp, make_rng } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800;
canvas.width = W; canvas.height = H;

const built_tracks = TRACKS.map(t => build_track(t, 'forward'));
// 30 layouts built lazily per route and cached (10 tracks × FWD/REV/ASH)
const layout_cache = new Map(built_tracks.map((t, i) => [`${i}:forward`, t]));
function get_layout(track_index, route = 'forward') {
  const key = `${track_index}:${route}`;
  if (!layout_cache.has(key)) layout_cache.set(key, build_track(TRACKS[track_index], route));
  return layout_cache.get(key);
}
// 90-medal progress persists per layout in localStorage
function load_medals() {
  try { return JSON.parse(localStorage.getItem('ashline_medals') || '{}'); } catch (e) { return {}; }
}
function save_medal(layout_id, medal) {
  const rank = { bronze: 1, silver: 2, gold: 3 };
  const stored = load_medals();
  if (!stored[layout_id] || rank[medal] > rank[stored[layout_id]]) {
    stored[layout_id] = medal;
    try { localStorage.setItem('ashline_medals', JSON.stringify(stored)); } catch (e) { /* storage may refuse */ }
  }
  return stored;
}
const query = new URLSearchParams(location.search);
const shot = query.get('shot');
const seed = parseInt(query.get('seed') || '7', 10);

const app = {
  screen: 'title', mode: 'grandprix', kart: 0, track: 0, cup: 0, route: 'forward',
  race_counter: 0, shot_medals: null,
  upgrades: { engine: 1, tires: 1, vent: 1 }, upgrade_points: 3,
  race: null, champ: null, paused: false, announce: '', announce_until: 0,
  sky_offset: 0, time: 0, buttons: [], ghost_record: [], ghost_timer: 0,
  last_countdown_beep: 4, results: null, hover: null,
};
const keys = {};
let mouse = { x: -1, y: -1, clicked: false };

addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  audio_init();
  if (e.code === 'KeyM') { audio_mute_toggle(); flash(audio_muted() ? 'MUTED' : 'SOUND ON'); }
  if (e.code === 'KeyP' && app.screen === 'race') app.paused = !app.paused;
  if (e.code === 'Escape') {
    if (app.screen === 'race') app.paused = !app.paused;
    else if (app.screen !== 'title') app.screen = 'title';
  }
  if (e.code === 'Enter' && app.screen === 'title') app.screen = 'mode';
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * W / r.width;
  mouse.y = (e.clientY - r.top) * H / r.height;
});
canvas.addEventListener('click', () => { audio_init(); mouse.clicked = true; });

function flash(text, color = '#ffd92a') {
  app.announce = text; app.announce_color = color; app.announce_until = app.time + 1.6;
}
function button(x, y, w, h, label, action, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = opts.selected ? '#e8641e' : hover ? 'rgba(232,100,30,0.75)' : 'rgba(20,12,20,0.78)';
  round_rect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = opts.selected ? '#ffd92a' : 'rgba(255,217,160,0.5)';
  ctx.lineWidth = opts.selected ? 3.5 : 2; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = opts.align || 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${opts.size || 26}px system-ui, sans-serif`;
  ctx.fillText(label, opts.align === 'left' ? x + 22 : x + w / 2, y + h / 2 + 1);
  if (hover && mouse.clicked) { sfx.click(); action(); }
  return hover;
}
function title_text(text, y, size = 54, color = '#fff') {
  ctx.font = `900 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.1; ctx.strokeStyle = 'rgba(10,5,10,0.9)';
  ctx.strokeText(text, W / 2, y); ctx.fillStyle = color; ctx.fillText(text, W / 2, y);
}
function panel(x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(14,8,16,${alpha})`;
  round_rect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,160,0.4)'; ctx.lineWidth = 2; ctx.stroke();
}

// ---------- race setup ----------
function start_race(track_index, route = app.route) {
  const mode = app.mode;
  const layout = get_layout(track_index, route);
  let ghost = null;
  if (mode === 'timetrial') {
    try { ghost = JSON.parse(localStorage.getItem('ashline_ghost_' + layout.layout_id) || 'null'); } catch (e) { ghost = null; }
  }
  // weather rotates per race; championship rounds rotate by round number
  const race_index = mode === 'grandprix' && app.champ ? app.champ.race_index : app.race_counter;
  app.race = create_race({
    track: layout, mode, seed: seed + track_index * 131, race_index,
    laps: (mode === 'survival' || mode === 'elimination') ? 99 : 3,
    player_kart: app.kart, upgrades: app.upgrades,
    humans: mode === 'versus' ? 2 : 1, ghost,
  });
  app.race_counter++;
  app.track = track_index; app.route = route;
  app.paused = false; app.screen = 'race';
  app.ghost_record = []; app.ghost_timer = 0; app.last_countdown_beep = 4;
  flash(`${layout.name.toUpperCase()} · ${app.race.weather.name.toUpperCase()} — ${layout.hazard_label}`, '#ffd9a0');
}
function start_mode() {
  if (app.mode === 'grandprix') {
    app.champ = new_championship(app.cup);
    start_race(app.champ.cup.tracks[0], cup_route(app.champ.cup, 0));
  } else if (['survival', 'elimination', 'timetrial', 'single', 'versus'].includes(app.mode)) {
    app.screen = 'track';
  }
}
function finish_race_to_results() {
  const order = update_positions(app.race);
  app.results = order;
  if (app.mode === 'timetrial') {
    const layout = app.race.track;
    try {
      const prev = JSON.parse(localStorage.getItem('ashline_ghost_' + layout.layout_id) || 'null');
      if (!prev || app.ghost_record.length < prev.length)
        localStorage.setItem('ashline_ghost_' + layout.layout_id, JSON.stringify(app.ghost_record));
    } catch (e) { /* file:// storage may refuse; ghost just won't persist */ }
    // 90-medal chase: best lap vs this layout's bronze/silver/gold targets
    const you = app.race.racers.find(r => r.id === 'you');
    const targets = medal_targets(TRACKS[app.track], app.route);
    const medal = you ? medal_for_time(you.best_lap, targets) : null;
    if (medal) {
      save_medal(layout.layout_id, medal);
      flash(`🏅 ${medal.toUpperCase()} MEDAL — ${layout.name.toUpperCase()}`, '#ffd92a');
    }
  }
  if (app.mode === 'grandprix' && app.champ) {
    championship_apply_result(app.champ, order.map(r => r.id));
    app.champ_names = Object.fromEntries(order.map(r => [r.id, r.name]));
  }
  app.screen = 'results';
}

function player_input(p) {
  if (p === 1) return {
    steer: (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0),
    gas: !!keys.ArrowUp, brake: !!keys.ArrowDown,
    drift: !!keys.ShiftLeft || !!keys.ShiftRight,
    purge: !!keys.KeyV, use_item: !!keys.Space || !!keys.Enter,
  };
  return {
    steer: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0),
    gas: !!keys.KeyW, brake: !!keys.KeyS,
    drift: !!keys.KeyQ, purge: !!keys.KeyR, use_item: !!keys.KeyE,
  };
}
let purge_latch = {}, item_latch = {};
function edge_input(id, input) {
  const out = { ...input };
  out.purge = input.purge && !purge_latch[id]; purge_latch[id] = input.purge;
  out.use_item = input.use_item && !item_latch[id]; item_latch[id] = input.use_item;
  return out;
}

function handle_events(events) {
  const you = app.race.racers.find(r => r.id === 'you');
  for (const e of events) {
    if (e.type === 'go') { sfx.countdown(true); flash('GO!', '#37e8a8'); }
    if (e.type === 'eliminated') flash(e.kart === you ? 'ELIMINATED!' : e.kart.name + ' ELIMINATED!', '#ff5a3a');
    if (e.kart !== you) continue;
    if (e.type === 'item_box') { sfx.item_box(); flash(e.item.name.toUpperCase() + '!', e.item.color); }
    if (e.type === 'item_use') sfx.item_use();
    if (e.type === 'purge') { sfx.purge(); flash('VENT PURGE!', '#bfe6ff'); }
    if (e.type.startsWith('drift_boost')) sfx.drift_boost(parseInt(e.type.slice(-1), 10));
    if (e.type === 'thermal_stall') { sfx.stall(); flash('THERMAL STALL!', '#ff3a2a'); }
    if (e.type === 'phoenix_revive') flash('PHOENIX REVIVE!', '#ff8c2a');
    if (e.type === 'final_lap') flash('FINAL LAP!', '#ffd92a');
    if (e.type === 'finish') { sfx.finish(); flash(`FINISH P${e.place}!`, '#ffd92a'); }
    if (e.type === 'shield_block') sfx.shield();
    if (e.type === 'mine_hit' || e.type === 'bomb_hit' || e.type === 'hazard_hit') sfx.spin();
    if (e.type === 'lap_invalid') flash('CHECKPOINT MISSED — LAP VOID', '#ff5a3a');
    if (e.type === 'heat_gate_shortcut') flash(`🔥 ${e.gate.toUpperCase()} SHORTCUT!`, '#37e8a8');
    if (e.type === 'heat_gate_blocked') flash(`HEAT GATE SEALED — NEED ${e.needs}°C`, '#ff5a3a');
    if (e.type === 'lance_hit') flash('LAVA LANCE HIT!', '#ff5a00');
  }
}

// ---------- screens ----------
function draw_title() {
  draw_backdrop(ctx, W, H, built_tracks[0], app.time * 14, 0.62, app.time);
  // hero kart drifting across the title
  const race = demo_race();
  draw_race_view(ctx, { x: 0, y: 0, w: W, h: H }, race, race.racers[0], app.time,
    { sky_offset: app.time * 14, cloud_grow: 0.62, force_sparks: true, spark_tier: 2 });
  title_text('ASHLINE GP', 128, 118, '#ffd92a');
  title_text('OUTRUN THE ERUPTION AT 99°C', 198, 40, '#fff');
  title_text('30 layouts · 12 karts · 24 items · 120 named corners · 90 medals', 242, 27, '#ffd9a0');
  button(W / 2 - 190, 470, 380, 72, '▶  RACE', () => { app.screen = 'mode'; }, { size: 36 });
  button(W / 2 - 190, 558, 380, 58, 'GARAGE — KARTS & UPGRADES', () => { app.screen = 'garage'; app.garage_return = 'title'; }, { size: 23 });
  button(W / 2 - 190, 630, 380, 58, 'HOW TO PLAY', () => { app.screen = 'help'; }, { size: 23 });
  ctx.font = '700 21px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Arrows drive · Shift drift · Space item · V vent purge · P pause · M mute', W / 2, 742);
}
let _demo = null;
function demo_race() {
  if (!_demo) {
    _demo = create_race({ track: built_tracks[0], mode: 'single', seed });
    const you = _demo.racers[0];
    you.z = built_tracks[0].length * 0.42; you.x = 0.25; you.speed = 15000; you.temp = 96;
    you.drifting = true; you.drift_dir = 1; you.steer_visual = 0.8; you.position = 2; you.lap = 2;
    _demo.racers.forEach((r, i) => { if (i) { r.z = you.z - 2600 * i + (i % 2) * 900; r.x = (i % 2 ? -0.5 : 0.55); r.speed = 14500; r.temp = 80; } });
    update_positions(_demo);
  }
  return _demo;
}

function draw_mode() {
  draw_backdrop(ctx, W, H, built_tracks[2], 300, 0.4, app.time);
  title_text('CHOOSE YOUR ESCAPE', 78, 56, '#ffd92a');
  MODES.forEach((m, i) => {
    const y = 124 + i * 88;
    const sel = app.mode === m.id;
    panel(240, y, 800, 78, sel ? 0.9 : 0.72);
    if (sel) { ctx.strokeStyle = '#ffd92a'; ctx.lineWidth = 3.5; round_rect(ctx, 240, y, 800, 78, 18); ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '900 32px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(m.name, 278, y + 26);
    ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#ffb02a';
    ctx.fillText(m.tag, 278, y + 57);
    ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'right'; ctx.fillText(m.desc, 1002, y + 40);
    if (mouse.x >= 240 && mouse.x <= 1040 && mouse.y >= y && mouse.y <= y + 78 && mouse.clicked) {
      app.mode = m.id; sfx.click();
    }
  });
  if (app.mode === 'grandprix') {
    CUPS.forEach((cup, i) => {
      button(300 + i * 240, 688, 220, 52, cup.name.toUpperCase(), () => { app.cup = i; },
        { selected: app.cup === i, size: 22 });
    });
  }
  button(60, 688, 180, 52, '← BACK', () => { app.screen = 'title'; });
  button(1040, 688, 190, 52, 'GARAGE →', () => { app.screen = 'garage'; app.garage_return = 'mode'; }, { size: 23 });
  button(840, 688, 185, 52, 'START ▶', () => start_mode(), { size: 26 });
}

function stat_bar(x, y, w, label, val, color) {
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(label, x, y + 7);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; round_rect(ctx, x + 52, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = color; round_rect(ctx, x + 52, y, w * clamp(val / 10, 0, 1), 13, 6); ctx.fill();
}

function draw_garage() {
  draw_backdrop(ctx, W, H, built_tracks[3], 700, 0.3, app.time);
  title_text('GARAGE — 12 KARTS · 24 ITEMS', 50, 50, '#ffd92a');
  const garage_medals = app.shot_medals || medal_progress(load_medals());
  ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd92a';
  ctx.fillText(`🏅 ${garage_medals.medals}/90 MEDALS`, 28, 50);
  KARTS.forEach((kart, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const x = 28 + col * 206, y = 92 + row * 246, w = 196, h = 236;
    const sel = app.kart === i;
    panel(x, y, w, h, sel ? 0.92 : 0.74);
    if (sel) { ctx.strokeStyle = '#ffd92a'; ctx.lineWidth = 4; round_rect(ctx, x, y, w, h, 18); ctx.stroke(); }
    draw_kart(ctx, x + w / 2, y + 96, 112, kart, { number: i + 1, flame: sel ? 0.35 : 0.1 });
    ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(kart.name.toUpperCase(), x + w / 2, y + 132);
    stat_bar(x + 14, y + 148, 112, 'SPD', kart.speed, '#ff8c2a');
    stat_bar(x + 14, y + 168, 112, 'ACC', kart.accel, '#ffd92a');
    stat_bar(x + 14, y + 188, 112, 'GRP', kart.grip, '#37c8e8');
    // heat capacity pips, fully inside the card with padding to spare
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('HEAT', x + 14, y + 217);
    for (let p = 0; p < 10; p++) {
      ctx.fillStyle = p < kart.heat_cap ? '#ff5a00' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 62 + p * 12, y + 210, 9, 13);
    }
    if (mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h && mouse.clicked) {
      app.kart = i; sfx.click();
    }
  });
  // upgrade bench
  const uy = 588;
  panel(28, uy, 1224, 86, 0.82);
  ctx.font = '900 23px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd92a';
  ctx.fillText(`UPGRADES · ${app.upgrade_points} pts left`, 52, uy + 26);
  const phys = kart_physics(KARTS[app.kart], app.upgrades);
  ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`top ${Math.round(phys.top_speed / 62)} km/h · stall line ${Math.round(100 + phys.heat_capacity - 100)}°C · purge ×${phys.purge_power.toFixed(2)}`,
    52, uy + 58);
  UPGRADE_LINES.forEach((line, i) => {
    const x = 560 + i * 232;
    ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(line.name.toUpperCase(), x, uy + 20);
    for (let t = 0; t < 3; t++) {
      ctx.fillStyle = app.upgrades[line.id] > t ? '#37e8a8' : 'rgba(255,255,255,0.18)';
      round_rect(ctx, x + t * 34, uy + 34, 28, 15, 5); ctx.fill();
    }
    button(x + 112, uy + 26, 44, 38, '+', () => {
      if (app.upgrade_points > 0 && app.upgrades[line.id] < 3) { app.upgrades[line.id]++; app.upgrade_points--; }
    }, { size: 28 });
    button(x + 162, uy + 26, 44, 38, '−', () => {
      if (app.upgrades[line.id] > 0) { app.upgrades[line.id]--; app.upgrade_points++; }
    }, { size: 28 });
    ctx.font = '600 15px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(line.tiers[app.upgrades[line.id]], x, uy + 66);
  });
  // 24-item strip: every item icon + short name across the garage floor
  ITEMS.forEach((item, i) => {
    const x = 28 + i * 51.2, y = 686;
    ctx.fillStyle = 'rgba(14,8,16,0.85)'; round_rect(ctx, x, y, 47, 66, 10); ctx.fill();
    ctx.strokeStyle = item.color; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = item.color;
    ctx.fillText(item.icon, x + 23.5, y + 25);
    ctx.font = '800 9px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(item.short, x + 23.5, y + 51);
  });
  button(1120, 30, 130, 48, 'DONE →', () => { app.screen = app.garage_return || 'mode'; }, { size: 22 });
}

// minimap outline fitted preserving the track's true aspect (never gepeng)
function draw_track_outline(track, x, y, w, h, line_width = 3.5) {
  const aspect = track.map_aspect || 1;
  let dw = w, dh = w / aspect;
  if (dh > h) { dh = h; dw = h * aspect; }
  const ox = x + (w - dw) / 2, oy = y + (h - dh) / 2;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = line_width; ctx.lineJoin = 'round';
  ctx.beginPath();
  track.map.forEach(([mx, mz], j) => {
    const px = ox + mx * dw, py = oy + mz * dh;
    j === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
}

function draw_track_select() {
  draw_backdrop(ctx, W, H, built_tracks[4], 1200, 0.35, app.time);
  title_text('30 LAYOUTS — 10 TRACKS × 3 ROUTES', 44, 46, '#ffd92a');
  // route selector: Forward / Reverse / Ashfall for every card below
  ROUTE_VARIANTS.forEach((r, i) => {
    button(370 + i * 190, 72, 176, 46, `${r.chip} · ${r.label.toUpperCase()}`,
      () => { app.route = r.id; }, { selected: app.route === r.id, size: 21 });
  });
  const stored_medals = load_medals();
  built_tracks.forEach((fwd, i) => {
    const track = get_layout(i, app.route);
    const col = i % 5, row = Math.floor(i / 5);
    const x = 28 + col * 248, y = 130 + row * 262, w = 236, h = 250;
    panel(x, y, w, h, 0.8);
    const g = ctx.createLinearGradient(0, y, 0, y + 118);
    g.addColorStop(0, track.palette.sky_top); g.addColorStop(1, track.palette.sky_low);
    ctx.fillStyle = g; round_rect(ctx, x + 12, y + 12, w - 24, 106, 12); ctx.fill();
    draw_track_outline(track, x + 22, y + 18, w - 44, 94);
    ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    ctx.fillText(fwd.name.toUpperCase(), x + 14, y + 142);
    ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffd92a';
    ctx.fillText(route_chip(app.route), x + w - 14, y + 142);
    ctx.textAlign = 'left';
    ctx.font = '700 15px system-ui, sans-serif'; ctx.fillStyle = '#ffb02a';
    ctx.fillText('⚠ ' + track.hazard_label, x + 14, y + 168);
    const targets = medal_targets(TRACKS[i], app.route);
    const held = stored_medals[track.layout_id];
    ctx.font = '700 15px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(`🏅 gold ${targets.gold.toFixed(1)}s · silver ${targets.silver.toFixed(1)}s`, x + 14, y + 194);
    ctx.fillText(`🔥 ${track.shortcut.name} gate 85°C${held ? ' · ' + held.toUpperCase() + ' held' : ''}`, x + 14, y + 220);
    if (mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h && mouse.clicked) {
      sfx.click(); start_race(i, app.route);
    }
  });
  button(60, 712, 180, 52, '← BACK', () => { app.screen = 'mode'; });
  ctx.font = '700 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('120 named corners · heat-gate shortcut on every track · weather rotates per race', W / 2 + 80, 738);
}

function draw_results() {
  const race = app.race;
  draw_race_view(ctx, { x: 0, y: 0, w: W, h: H }, race, race.racers[0], app.time,
    { sky_offset: app.sky_offset, cloud_grow: 0.5 });
  ctx.fillStyle = 'rgba(10,5,12,0.45)'; ctx.fillRect(0, 0, W, H);
  title_text(app.mode === 'survival' ? 'SURVIVORS' : 'RESULTS — ' + race.track.name.toUpperCase(), 84, 56, '#ffd92a');
  panel(340, 130, 600, 8 * 56 + 30, 0.88);
  app.results.forEach((r, i) => {
    const y = 168 + i * 56;
    ctx.fillStyle = r.kart_def.color; round_rect(ctx, 380, y - 19, 44, 38, 8); ctx.fill();
    ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffd92a' : '#fff';
    ctx.fillText(`P${i + 1}`, 444, y);
    ctx.fillStyle = r.is_player ? '#ffd92a' : '#fff';
    ctx.fillText(r.name + (r.driver ? ' · ' + r.driver.title : ''), 516, y);
    ctx.textAlign = 'right'; ctx.font = '800 25px system-ui, sans-serif'; ctx.fillStyle = '#ffd9a0';
    const right = r.eliminated ? '🌋 swallowed'
      : app.mode === 'grandprix' ? `+${POINTS_TABLE[i]} pts`
      : r.finish_time ? r.finish_time.toFixed(1) + 's' : 'DNF';
    ctx.fillText(right, 900, y);
  });
  if (app.mode === 'grandprix' && app.champ) {
    const last = app.champ.race_index >= app.champ.cup.tracks.length;
    button(W / 2 - 200, 648, 400, 62, last ? 'FINAL STANDINGS →' : 'CHAMPIONSHIP →',
      () => { app.screen = 'championship'; }, { size: 27 });
  } else {
    button(W / 2 - 310, 648, 290, 62, '↻ RACE AGAIN', () => start_race(app.track), { size: 26 });
    button(W / 2 + 20, 648, 290, 62, 'MENU', () => { app.screen = 'title'; }, { size: 26 });
  }
}

function draw_championship() {
  draw_backdrop(ctx, W, H, built_tracks[5], 500, 0.45, app.time);
  const champ = app.champ;
  title_text((champ ? champ.cup.name : 'Caldera Cup').toUpperCase() + ' — CHAMPIONSHIP', 66, 52, '#ffd92a');
  // standings left
  panel(52, 116, 560, 8 * 54 + 64, 0.88);
  ctx.font = '900 27px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffb02a';
  ctx.fillText('STANDINGS', 84, 152);
  const rows = champ ? championship_standings(champ, app.champ_names || {}) : [];
  rows.forEach((row, i) => {
    const y = 198 + i * 54;
    ctx.font = '900 31px system-ui, sans-serif';
    ctx.fillStyle = i === 0 ? '#ffd92a' : '#fff';
    ctx.fillText(`${i + 1}`, 84, y);
    ctx.fillStyle = row.id === 'you' ? '#ffd92a' : '#fff';
    ctx.fillText(row.name, 140, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd9a0';
    ctx.fillText(`${row.points} pts${row.wins ? ' · ' + row.wins + '🏆' : ''}`, 580, y);
    ctx.textAlign = 'left';
  });
  title_text(`30 LAYOUTS · RACE ${Math.min(10, (champ ? champ.race_index : 0) + 1)} OF 10 · FWD/REV/ASH MIX`, 100, 24, '#ffd9a0');
  // medal progress strip under the standings
  const medals = app.shot_medals || medal_progress(load_medals());
  panel(52, 640, 560, 52, 0.88);
  ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffd92a';
  ctx.fillText(`🏅 MEDALS ${medals.medals}/90`, 84, 667);
  ctx.font = '800 22px system-ui, sans-serif'; ctx.fillStyle = '#fff';
  ctx.fillText(`🥇${medals.gold}  🥈${medals.silver}  🥉${medals.bronze}  · 120 corners`, 330, 667);
  // 10 layout cards right with route chip + done/next state
  const cup = champ ? champ.cup : CUPS[2];
  cup.tracks.forEach((ti, i) => {
    const route = cup_route(cup, i);
    const track = get_layout(ti, route);
    const col = i % 2, row = Math.floor(i / 2);
    const x = 648 + col * 300, y = 122 + row * 104, w = 284, h = 94;
    const done = champ && i < champ.race_index, next = champ && i === champ.race_index;
    panel(x, y, w, h, next ? 0.95 : 0.78);
    if (next) { ctx.strokeStyle = '#ffd92a'; ctx.lineWidth = 3.5; round_rect(ctx, x, y, w, h, 14); ctx.stroke(); }
    const g = ctx.createLinearGradient(0, y, 0, y + 52);
    g.addColorStop(0, track.palette.sky_top); g.addColorStop(1, track.palette.sky_low);
    ctx.fillStyle = g; round_rect(ctx, x + 10, y + 8, w - 20, 44, 8); ctx.fill();
    draw_track_outline(track, x + 54, y + 11, w - 108, 38, 3);
    // route chip on the outline strip
    ctx.fillStyle = route === 'ashfall' ? '#9c7a5c' : route === 'reverse' ? '#5c8ce8' : '#37e8a8';
    round_rect(ctx, x + 14, y + 14, 52, 26, 8); ctx.fill();
    ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#141216';
    ctx.fillText(route_chip(route), x + 40, y + 28);
    ctx.font = '900 19px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    ctx.fillText(`R${i + 1} ${built_tracks[ti].name}`, x + 14, y + 70);
    ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = done ? '#37e8a8' : next ? '#ffd92a' : 'rgba(255,255,255,0.7)';
    ctx.fillText(done ? '✓ DONE' : next ? '▶ NEXT' : '· soon', x + w - 14, y + 70);
    ctx.textAlign = 'left';
  });
  const done_all = champ && champ.race_index >= cup.tracks.length;
  if (done_all) {
    const winner = rows[0];
    title_text(winner && winner.id === 'you' ? '🏆 YOU WIN THE CUP!' : `🏆 ${winner ? winner.name : ''} WINS THE CUP`, 700, 44, '#ffd92a');
    button(W / 2 - 160, 730, 320, 54, 'MENU', () => { app.screen = 'title'; });
  } else if (champ) {
    const next_route = cup_route(cup, champ.race_index);
    button(W / 2 - 260, 712, 520, 60, `RACE ${champ.race_index + 1} — ${built_tracks[cup.tracks[champ.race_index]].name.toUpperCase()} ${route_chip(next_route)} ▶`,
      () => start_race(cup.tracks[champ.race_index], next_route), { size: 25 });
  }
}

function draw_help() {
  draw_backdrop(ctx, W, H, built_tracks[1], 900, 0.3, app.time);
  title_text('HOW TO OUTRUN AN ERUPTION', 76, 52, '#ffd92a');
  panel(190, 124, 900, 520, 0.88);
  const lines = [
    ['DRIVE', 'Arrow keys (P2: WASD). The hotter your Core, the faster you go.'],
    ['CORE HEAT', 'Speed + drifting pump heat. Past 100°C = THERMAL STALL.'],
    ['VENT PURGE (V)', 'Dump heat as a shockwave: cools you, shoves rivals behind.'],
    ['DRIFT (Shift)', 'Hold through corners: blue → orange → WHITE boost tiers.'],
    ['ITEMS (Space)', 'Golden ? boxes. Leaders get defence, the tail gets comebacks.'],
    ['SLIPSTREAM', 'Sit in a rival\'s wake for free speed.'],
    ['SURVIVAL', 'The pyroclastic cloud eats last place. Never be last.'],
    ['30 LAYOUTS', '10 tracks × Forward / Reverse / Ashfall routes.'],
    ['HEAT GATE', 'Cracked shortcut opens only at 85°C+. Pay heat, cut the corner.'],
    ['WEATHER + MEDALS', '6 weathers rotate; time trial chases 90 medals.'],
    ['VERSUS', 'P2: WASD drive · Q drift · E item · R vent purge.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 164 + i * 48;
    ctx.font = '900 26px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffb02a';
    ctx.fillText(k, 240, y);
    ctx.font = '600 24px system-ui, sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(v, 520, y);
  });
  button(W / 2 - 150, 676, 300, 58, '← BACK', () => { app.screen = 'title'; });
}

function draw_race(dt) {
  const race = app.race;
  const you = race.racers.find(r => r.id === 'you');
  const announce = app.time < app.announce_until ? app.announce : null;
  if (app.mode === 'versus') {
    const p2 = race.racers.find(r => r.id === 'p2');
    draw_race_view(ctx, { x: 0, y: 0, w: W, h: H / 2 }, race, you, app.time, { sky_offset: app.sky_offset });
    draw_hud(ctx, { x: 0, y: 0, w: W, h: H / 2 }, race, you, { countdown: race.countdown, announce });
    draw_race_view(ctx, { x: 0, y: H / 2, w: W, h: H / 2 }, race, p2, app.time, { sky_offset: app.sky_offset });
    draw_hud(ctx, { x: 0, y: H / 2, w: W, h: H / 2 }, race, p2, { countdown: race.countdown });
    ctx.fillStyle = '#ffd92a'; ctx.fillRect(0, H / 2 - 2, W, 4);
  } else {
    draw_race_view(ctx, { x: 0, y: 0, w: W, h: H }, race, you, app.time,
      { sky_offset: app.sky_offset, cloud_grow: app.shot_cloud });
    draw_hud(ctx, { x: 0, y: 0, w: W, h: H }, race, you,
      { countdown: race.countdown, announce, announce_color: app.announce_color, standings: !shot || shot === 'survival' });
  }
  if (app.paused) {
    ctx.fillStyle = 'rgba(10,5,12,0.62)'; ctx.fillRect(0, 0, W, H);
    title_text('PAUSED', 300, 84, '#ffd92a');
    button(W / 2 - 170, 380, 340, 60, 'RESUME', () => { app.paused = false; });
    button(W / 2 - 170, 458, 340, 60, 'RESTART RACE', () => start_race(app.track));
    button(W / 2 - 170, 536, 340, 60, 'QUIT TO MENU', () => { app.screen = 'title'; app.paused = false; });
  }
}

function step_app(dt) {
  app.time += dt;
  if (app.screen !== 'race' || app.paused || shot) return;
  const race = app.race;
  const inputs = { you: edge_input('you', player_input(1)) };
  if (app.mode === 'versus') inputs.p2 = edge_input('p2', player_input(2));
  // fixed-step the sim for stability
  let remaining = Math.min(dt, 0.05);
  const events = [];
  while (remaining > 0) {
    const h = Math.min(remaining, 1 / 60);
    events.push(...step_race(race, h, inputs));
    remaining -= h;
  }
  handle_events(events);
  const you = race.racers[0];
  app.sky_offset += you.speed * dt * 0.004 * (1 + Math.abs(you.steer_visual));
  const beep = Math.ceil(race.countdown);
  if (race.countdown > 0 && beep !== app.last_countdown_beep && beep <= 3) {
    app.last_countdown_beep = beep; sfx.countdown(false);
  }
  audio_engine(clamp(you.speed / you.phys.top_speed, 0, 1.2), you.temp, race.started && !race.over);
  if (app.mode === 'timetrial' && race.started && !you.finished) {
    app.ghost_timer += dt;
    if (app.ghost_timer >= 0.1) { app.ghost_timer = 0; app.ghost_record.push(Math.round(you.z)); }
  }
  if (race.over) { audio_engine(0, 0, false); setTimeout(finish_race_to_results, 900); app.screen = 'finishing'; }
}

// ---------- deterministic shot scenes ----------
function setup_shot(name) {
  if (name === 'garage') {
    app.screen = 'garage'; app.kart = 1; app.upgrades = { engine: 2, tires: 2, vent: 3 }; app.upgrade_points = 0;
    app.shot_medals = { gold: 9, silver: 14, bronze: 14, medals: 37, total: 90 };
    return;
  }
  if (name === 'championship') {
    app.mode = 'grandprix'; app.champ = new_championship(2);
    const names = { you: 'YOU', rammer: 'BRUNO', apex: 'KEIKO', hoarder: 'IGNIS', sniper: 'VERA', blocker: 'OTTO', slipstreamer: 'NIA', risktaker: 'RUE' };
    app.champ_names = names;
    const rng = make_rng(seed);
    const ids = Object.keys(names);
    for (let r = 0; r < 3; r++) {
      const order = ids.slice().sort(() => rng() - 0.5);
      order.splice(order.indexOf('you'), 1); order.splice(r === 1 ? 1 : 0, 0, 'you');
      championship_apply_result(app.champ, order);
    }
    app.shot_medals = { gold: 9, silver: 14, bronze: 14, medals: 37, total: 90 };
    app.screen = 'championship';
    return;
  }
  // cover + survival: staged race frames
  const survival = name === 'survival';
  app.mode = survival ? 'survival' : 'single';
  app.kart = 1; // Heat-Tank hero
  app.race = create_race({
    // cover: Caldera Rim forward, Clear Ash. survival: Cryo Ash Glacier in a
    // Cryo Squall — a different biome/composition from the cover entirely.
    track: built_tracks[survival ? 7 : 0], mode: app.mode, seed,
    race_index: survival ? 4 : 0,
    laps: survival ? 99 : 3, player_kart: 1, upgrades: { engine: 2, tires: 2, vent: 3 },
  });
  const race = app.race, you = race.racers[0], L = race.track.length;
  race.countdown = 0; race.started = true; race.time = 74;
  // stage inside a real bend so the ribbon visibly curves away (cover:
  // Caldera Rim into the +4 Lava Lip; survival: Cryo Glacier -5 crevasse)
  you.z = L * (survival ? 1.365 : 1.382);
  you.x = survival ? -0.3 : 0.18; you.speed = 16800; you.temp = 99; you.lap = 2;
  you.drifting = true; you.drift_dir = 1; you.drift_charge = 2.4; you.steer_visual = 0.85;
  you.boost_time = 0.8; you.purge_anim = 0.34; you.position = 1;
  you.item = ITEMS.find(i => i.id === 'ventcharge');
  // composition: lapped traffic ahead (so POS 1/8 stays honest) — one rival
  // centre, one farther right, and KEIKO just ahead-left caught sideways by
  // the Vent Purge ring, spinning with her name plate up. Hero stays whole.
  const gaps = survival ? [3800, 2300, 7800, -5400, -9000, -13400, -18800]
                        : [4200, 2400, 8200, -5400, -9000, -13400, -18800];
  const xs = [-0.3, -0.78, 0.55, 0.55, -0.6, 0.2, -0.35];
  race.racers.forEach((r, i) => {
    if (i === 0) return;
    // ahead rivals are a lap down: progress z sits one lap back, the renderer
    // wraps them into view ahead; standings still rank the hero P1
    r.z = you.z + gaps[i - 1] - (gaps[i - 1] > 0 ? L : 0);
    r.x = xs[i - 1]; r.speed = 15200 - i * 350;
    r.temp = 78 + i * 3; r.lap = gaps[i - 1] > 0 ? 1 : 2;
    r.steer_visual = (i % 2 ? -0.4 : 0.45);
    if (i === 2) { r.spin_time = 0.7; r.steer_visual = -0.9; } // caught by the purge ring
  });
  if (survival) {
    race.cloud_z = you.z - 6500; app.shot_cloud = 0.96;
    // two rivals already swallowed: ALIVE 6, standings show the cloud's work
    for (const i of [6, 7]) {
      race.racers[i].finished = true; race.racers[i].eliminated = true;
      race.racers[i].z = you.z - 24000 - i * 3000;
    }
  } else app.shot_cloud = 0.95;
  // item box row floating just ahead of the hero, clear of the ahead rival
  const seg_idx = Math.floor((you.z + 4300) / 200) % race.track.seg_count;
  race.track.segments[seg_idx].boxes = [{ x: -0.05, taken: 0 }, { x: 0.45, taken: 0 }, { x: 0.85, taken: 0 }];
  update_positions(race);
  you.position = 1;
  app.screen = 'race';
  app.announce = survival ? 'THE CLOUD IS COMING!' : 'VENT PURGE!';
  app.announce_color = survival ? '#ff5a3a' : '#bfe6ff';
  app.announce_until = 1e9;
  app.time = 12.35; // fixed animation phase
}

if (shot) setup_shot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step_app(dt);
  ctx.clearRect(0, 0, W, H);
  if (app.screen === 'title') draw_title();
  else if (app.screen === 'mode') draw_mode();
  else if (app.screen === 'garage') draw_garage();
  else if (app.screen === 'track') draw_track_select();
  else if (app.screen === 'championship') draw_championship();
  else if (app.screen === 'help') draw_help();
  else if (app.screen === 'results') draw_results();
  else if (app.screen === 'race' || app.screen === 'finishing') draw_race(dt);
  mouse.clicked = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
