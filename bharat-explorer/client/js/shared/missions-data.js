// Missions, the characters who give them, and the shop. Shared by the client and the server.
// The server checks progress (positions, pickups, timers) and pays rewards, so coins can't be faked.
import { STATES } from './india-data.js';
import { STATE_MISSIONS, STORY } from './state-missions.js';
import { MISSION_SPOTS, COIN_SPOTS } from './mission-spots.js';

export { STORY };

const at = (stateId, dx, dz) => {
  const s = STATES.find((st) => st.id === stateId);
  if (!s) throw new Error(`Unknown state ${stateId}`);
  return { x: s.x + dx, z: s.z + dz };
};

// Mission-givers stand just inside each state's welcome arch, next to where Travel drops you.
export const NPCS = [
  {
    id: 'ramesh', name: 'Ramesh', role: 'Chaiwala', state: 'delhi', x: -214, z: 0, mission: 'delhi-darshan',
    looks: { color: '#8d6e63', style: 'm', skin: 2, equipped: { head: 'topi' } },
  },
  {
    id: 'vikram', name: 'Vikram', role: 'Palace guard', state: 'rajasthan', ...at('rajasthan', 10, 163), mission: 'royal-jewel',
    looks: { color: '#c0392b', style: 'm', skin: 3, equipped: { head: 'pagdi' } },
  },
  {
    id: 'ammachi', name: 'Ammachi', role: 'Spice trader', state: 'kerala', ...at('kerala', 10, 163), mission: 'spice-delivery',
    looks: { color: '#f3efe4', style: 'f', skin: 3, equipped: { head: 'gajra' } },
  },
  {
    id: 'gurpreet', name: 'Gurpreet', role: 'Sevadar at the langar', state: 'punjab', ...at('punjab', 10, 163), mission: 'langar-seva',
    looks: { color: '#1e6fd9', style: 'm', skin: 1, equipped: { head: 'pagdi-blue' } },
  },
];

// Step types:
//   goto    - reach a point (r = how close)
//   collect - pick up every item in `points` (walk within PICKUP_RADIUS)
//   return  - go back to the mission-giver
export const PICKUP_RADIUS = 3;

export const MISSIONS = {
  'delhi-darshan': {
    title: 'Delhi Darshan', npc: 'ramesh', reward: 100, time: 0,
    intro: [
      'Namaste, yatri! First time in Dilli? My chai is the best on Kartavya Path.',
      'Do one thing: see India Gate, the Red Fort and Connaught Place. Then come back and your chai is free!',
    ],
    done: 'Wah! You saw the real Dilli. Here, a cutting chai and some coins for the road.',
    after: 'Go and see the rest of India! Press M to open the map.',
    steps: [
      { type: 'goto', label: 'Visit India Gate', x: -250, z: 24, r: 14 },
      { type: 'goto', label: 'Visit the Red Fort gate', x: -300, z: -300, r: 16 },
      { type: 'goto', label: 'Visit Connaught Place', x: 85, z: -300, r: 16 },
      { type: 'return', label: 'Go back to Ramesh for chai' },
    ],
  },
  'royal-jewel': {
    title: 'The Lost Royal Jewel', npc: 'vikram', reward: 150, time: 300,
    intro: [
      'Ruko! A cheeky monkey ran off with the Maharaja\'s ruby and dropped three royal scrolls in the desert.',
      'Each scroll shows part of the way to where he hid it. Find all three and the jewel before the sun moves on. You have 5 minutes!',
    ],
    done: 'The Maharaja\'s ruby! You are a true hero of Rajasthan. Take this reward.',
    after: 'Padharo mhare des! The desert is always open to you.',
    steps: [
      { type: 'collect', label: 'Find the royal scrolls', item: 'scroll', points: [at('rajasthan', -70, 40), at('rajasthan', 90, -20), at('rajasthan', -40, -90)] },
      { type: 'goto', label: 'Dig up the jewel the scrolls point to', item: 'chest', ...at('rajasthan', 120, 120), r: 4 },
      { type: 'return', label: 'Bring the ruby to Vikram' },
    ],
  },
  'spice-delivery': {
    title: 'Backwater Spice Run', npc: 'ammachi', reward: 150, time: 240,
    intro: [
      'Mole, help an old lady? My spice sacks fell off the cart all over the village.',
      'Pepper, cardamom, cinnamon and cloves. Collect all four and take them to the houseboat jetty. The boat leaves in 4 minutes!',
    ],
    done: 'Ente Guruvayurappa! The boat got its spices. You run faster than the monsoon.',
    after: 'Come back for sadya some day!',
    steps: [
      { type: 'collect', label: 'Collect the spice sacks', item: 'sack', points: [at('kerala', -90, 30), at('kerala', 80, 60), at('kerala', -146, -5), at('kerala', 130, 10)] },
      { type: 'goto', label: 'Deliver the spices to the houseboat jetty', item: 'jetty', ...at('kerala', -60, -12), r: 6 },
      { type: 'return', label: 'Tell Ammachi the boat got its spices' },
    ],
  },
  'langar-seva': {
    title: 'Seva at the Langar', npc: 'gurpreet', reward: 150, time: 0,
    intro: [
      'Sat Sri Akal! The langar feeds everyone who comes, free, every day.',
      'Today we are short of wheat for rotis. Bring five wheat bundles from the fields to the langar hall by the temple gate.',
    ],
    done: 'Waheguru ji ka khalsa! Thousands will eat today because of your seva.',
    after: 'Have some prashad before you go.',
    steps: [
      { type: 'collect', label: 'Gather wheat bundles from the fields', item: 'wheat', points: [at('punjab', -120, 40), at('punjab', 110, -60), at('punjab', -90, -110), at('punjab', 140, 70), at('punjab', 67, 127)] },
      { type: 'goto', label: 'Take the wheat to the langar hall', item: 'langar', ...at('punjab', 0, 68), r: 6 },
      { type: 'return', label: 'Tell Gurpreet the wheat has arrived' },
    ],
  },
};

// ---------- One mission for every other state, built from state-missions.js ----------
const OUTFIT_COLORS = ['#e67e22', '#16a085', '#8e44ad', '#c0392b', '#2980b9', '#d35400', '#27ae60', '#7f8c8d'];
Object.entries(STATE_MISSIONS).forEach(([stateId, m], i) => {
  const spots = MISSION_SPOTS[stateId];
  if (!spots) return; // spots are generated by scripts/gen-mission-spots.mjs
  const id = `${stateId}-quest`;
  const npcId = `npc-${stateId}`;
  const female = i % 2 === 1;
  NPCS.push({
    id: npcId, name: m.name, role: m.role, state: stateId, x: spots.npc.x, z: spots.npc.z, mission: id,
    looks: { color: OUTFIT_COLORS[i % OUTFIT_COLORS.length], style: female ? 'f' : 'm', skin: (i * 3) % 5, equipped: female ? { head: 'gajra' } : {} },
  });
  MISSIONS[id] = {
    title: m.title, npc: npcId, reward: m.time ? 130 : 110, time: spots.time || 0,
    intro: m.intro,
    done: m.done,
    after: `Thank you again! Have you collected all the pieces of the Map of India?`,
    steps: [
      { type: 'collect', label: `Find the ${m.item}`, item: m.kind, points: spots.items },
      { type: 'return', label: `Bring the ${m.item} back to ${m.name}` },
    ],
  };
});

// Which state each mission's map piece belongs to (the story).
export const MISSION_STATE = Object.fromEntries(NPCS.map((n) => [n.mission, n.state]));

// Daily treasure: glowing coins hidden in every state. They come back every day (India time).
export const TREASURE = { value: 5, radius: 2.2, perState: 8 };
export const COINS = Object.entries(COIN_SPOTS || {}).flatMap(([state, list]) => list.map((c, i) => ({ id: `${state}:${i}`, state, x: c.x, z: c.z })));
export function istDay(t = Date.now()) {
  return new Date(t + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export const NPC_TALK_RADIUS = 6;
export const RETURN_RADIUS = 6;

// Coins for exploring and racing.
export const REWARDS = { firstVisit: 25, raceFinish: 30, raceRecord: 50 };

// Shop items. slot: head | face | neck | paint
export const SHOP = [
  { id: 'topi', name: 'Gandhi topi', slot: 'head', price: 60 },
  { id: 'gajra', name: 'Jasmine gajra', slot: 'head', price: 60 },
  { id: 'pagdi', name: 'Rajasthani pagdi', slot: 'head', price: 120 },
  { id: 'pagdi-blue', name: 'Blue pagdi', slot: 'head', price: 120 },
  { id: 'sunglasses', name: 'Sunglasses', slot: 'face', price: 80 },
  { id: 'garland', name: 'Marigold garland', slot: 'neck', price: 50 },
  { id: 'paint-pink', name: 'Pink auto paint', slot: 'paint', price: 100 },
  { id: 'paint-blue', name: 'Blue auto paint', slot: 'paint', price: 100 },
  { id: 'paint-tricolour', name: 'Tricolour auto paint', slot: 'paint', price: 200 },
  { id: 'paint-gold', name: 'Royal gold auto paint', slot: 'paint', price: 300 },
  // Not for sale: given for completing the Map of India.
  { id: 'safa-gold', name: 'Golden explorer safa', slot: 'head', price: null, reward: true },
];
export const SLOTS = ['head', 'face', 'neck', 'paint'];
