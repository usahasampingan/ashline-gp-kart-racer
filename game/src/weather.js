// weather.js — 6 volcanic weathers rotating race to race. Every weather
// moves real numbers: grip (steering authority), heat_rate (Core Heat
// build), visibility (render fog + sight distance) and item_factor
// (item-box respawn time). The Ashfall route locks Ashfall weather in.
export const WEATHERS = [
  { id: 'clear-ash', name: 'Clear Ash', icon: '☀', color: '#ffd9a0',
    grip: 1.0, heat_rate: 1.0, visibility: 1.0, item_factor: 1.0,
    desc: 'Baseline rim weather. Full grip, full sight.' },
  { id: 'ashfall', name: 'Ashfall', icon: '≋', color: '#c8b8a8',
    grip: 0.78, heat_rate: 1.3, visibility: 0.55, item_factor: 1.2,
    desc: 'Falling ash slicks the road, cooks the core, blinds the line.' },
  { id: 'sulfur-fog', name: 'Sulfur Fog', icon: '☁', color: '#f2d13a',
    grip: 0.92, heat_rate: 1.08, visibility: 0.62, item_factor: 1.5,
    desc: 'Yellow fog: item boxes resupply slowly, corners hide.' },
  { id: 'ember-rain', name: 'Ember Rain', icon: '♨', color: '#ff8c2a',
    grip: 0.95, heat_rate: 1.22, visibility: 0.82, item_factor: 0.9,
    desc: 'Burning rain stokes every core; boxes restock fast.' },
  { id: 'cryo-squall', name: 'Cryo Squall', icon: '❄', color: '#bfe6ff',
    grip: 0.82, heat_rate: 0.72, visibility: 0.7, item_factor: 1.1,
    desc: 'Freezing squall: icy steering, but heat barely builds.' },
  { id: 'storm-static', name: 'Storm Static', icon: '⚡', color: '#c8a8ff',
    grip: 0.9, heat_rate: 1.05, visibility: 0.86, item_factor: 0.75,
    desc: 'Charged air: item boxes cycle fast, lightning telegraphs.' },
];

export const weather_by_id = id => WEATHERS.find(w => w.id === id) || WEATHERS[0];

// Rotation: championship rounds / single races cycle the 6 weathers;
// the Ashfall route always runs locked Ashfall weather.
export function weather_for_race(race_index = 0, route = 'forward') {
  if (route === 'ashfall') return weather_by_id('ashfall');
  return WEATHERS[((race_index % WEATHERS.length) + WEATHERS.length) % WEATHERS.length];
}

// weather_system(route, race_index) -> combined conditions the director
// applies: route conditions (ashfall layout) × weather multipliers.
export function weather_system(route = 'forward', race_index = 0, route_conditions = null) {
  const weather = weather_for_race(race_index, route);
  const rc = route_conditions || { grip: 1, heat_rate: 1, visibility: 1 };
  // Ashfall route: route conditions ARE the locked weather — no double dip.
  const locked = route === 'ashfall';
  return {
    weather,
    grip: locked ? rc.grip : weather.grip * rc.grip,
    heat_rate: locked ? rc.heat_rate : weather.heat_rate * rc.heat_rate,
    visibility: locked ? rc.visibility : weather.visibility * rc.visibility,
    item_factor: weather.item_factor,
  };
}
