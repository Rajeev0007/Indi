// Shared by the browser client and the Node.js server.
// 1 unit = 1 metre. +x = east, +z = south, y = up. New Delhi is at (0, 0).
import { STATES, stateArrival } from './india-data.js';

export { WORLD, STATES, isWalkable } from './india-data.js';

// The detailed Delhi map covers x and z from -DELHI_HALF to +DELHI_HALF.
export const DELHI_HALF = 600;

export const SPAWN = { x: -225, z: 0 }; // on Kartavya Path, facing India Gate

export const LANDMARKS = [
  {
    id: 'india-gate', name: 'India Gate', x: -250, z: 0, radius: 45,
    info: 'A 42 m war memorial arch completed in 1931, honouring Indian soldiers of World War I. It is lit up every evening.',
  },
  {
    id: 'rashtrapati-bhavan', name: 'Rashtrapati Bhavan', x: 360, z: 0, radius: 80,
    info: 'Official residence of the President of India, at the western end of Kartavya Path. It has around 340 rooms.',
  },
  {
    id: 'red-fort', name: 'Red Fort (Lal Qila)', x: -300, z: -380, radius: 85,
    info: 'Mughal fort built by Shah Jahan in 1639-1648. The Prime Minister raises the flag here every Independence Day.',
  },
  {
    id: 'qutub-minar', name: 'Qutub Minar', x: 320, z: 380, radius: 40,
    info: 'A 72.5 m minaret of red sandstone and marble, started in 1199. A UNESCO World Heritage Site.',
  },
  {
    id: 'lotus-temple', name: 'Lotus Temple', x: -330, z: 360, radius: 50,
    info: 'Bahai House of Worship shaped like a lotus flower with 27 marble petals, opened in 1986.',
  },
  {
    id: 'connaught-place', name: 'Connaught Place', x: 150, z: -300, radius: 75,
    info: 'Circular Georgian-style market at the heart of New Delhi, full of shops, cafes and the Central Park.',
  },
];

// Axis-aligned road rectangles: centre (x, z), size w (along x) and d (along z).
export const ROADS = [
  { x: 25, z: 0, w: 510, d: 24 },      // Kartavya Path
  { x: -380, z: 0, w: 180, d: 18 },    // India Gate to ring road
  { x: 0, z: 0, w: 18, d: 940 },       // north-south avenue
  { x: 0, z: -470, w: 960, d: 20 },    // ring road north
  { x: 0, z: 470, w: 960, d: 20 },     // ring road south
  { x: -470, z: 0, w: 20, d: 960 },    // ring road west
  { x: 470, z: 0, w: 20, d: 960 },     // ring road east
  { x: 45, z: -300, w: 90, d: 14 },    // avenue to Connaught Place
  { x: 320, z: 425, w: 14, d: 90 },    // ring road to Qutub Minar
  { x: -330, z: 420, w: 14, d: 100 },  // ring road to Lotus Temple
  { x: -300, z: -305, w: 14, d: 50 },  // Red Fort gate road
];

export const RACE_TRACKS = [
  {
    id: 'ring-road',
    name: 'Delhi Ring Road Race',
    start: { x: -470, z: 30 },
    radius: 14,
    checkpoints: [
      { x: -470, z: -470 }, { x: 0, z: -470 }, { x: 470, z: -470 }, { x: 470, z: 0 },
      { x: 470, z: 470 }, { x: 0, z: 470 }, { x: -470, z: 470 }, { x: -470, z: 30 },
    ],
  },
  {
    id: 'kartavya-sprint',
    name: 'Kartavya Path Sprint',
    start: { x: -195, z: 0 },
    radius: 12,
    checkpoints: [{ x: 0, z: 0 }, { x: 150, z: 0 }, { x: 270, z: 0 }],
  },
];

export function trackLength(track) {
  let len = 0;
  let prev = track.start;
  for (const cp of track.checkpoints) {
    len += Math.hypot(cp.x - prev.x, cp.z - prev.z);
    prev = cp;
  }
  return len;
}

// Movement limits (metres per second). The server enforces MAX_SPEED.
export const SPEEDS = { walk: 4.5, run: 9, ride: 20, rideBoost: 30 };
export const MAX_SPEED = 32;

// Where Travel drops you for a Delhi landmark or a state.
export function arrivalPoint(place) {
  if (place.id === 'delhi') return { x: SPAWN.x, z: SPAWN.z };
  if (STATES.includes(place)) return stateArrival(place);
  // Delhi landmarks: just outside, on the side facing the centre of Delhi.
  const len = Math.hypot(place.x, place.z) || 1;
  const edge = place.radius + 10;
  return { x: place.x - (place.x / len) * edge, z: place.z - (place.z / len) * edge };
}

export const EMOTES = ['namaste', 'wave', 'dance'];
export const ANIMS = ['idle', 'walk', 'run', 'ride', 'jump', ...EMOTES];
