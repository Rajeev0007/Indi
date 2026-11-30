// All 28 states and 8 union territories of India, placed on one big map.
// Shared by the browser client and the Node.js server.
//
// Map projection: 1 degree of latitude/longitude = SCALE metres, with New Delhi at (0, 0).
// +x = east, +z = south. The map is a scaled-down India (about 30 km across), so you can
// ride between neighbouring states or use Travel to jump anywhere.

export const SCALE = 1000;
const ORIGIN = { lat: 28.61, lon: 77.21 }; // New Delhi

export function project(lat, lon) {
  return { x: Math.round((lon - ORIGIN.lon) * SCALE), z: Math.round((ORIGIN.lat - lat) * SCALE) };
}

// lat/lon is the featured landmark's real location.
const RAW_STATES = [
  // ---------- States (28) ----------
  { id: 'andhra-pradesh', name: 'Andhra Pradesh', kind: 'State', capital: 'Amaravati', landmark: 'Tirumala Venkateswara Temple', lat: 13.65, lon: 79.42,
    info: 'The hill temple at Tirumala is one of the most visited places of worship in the world. Telugu is the main language.' },
  { id: 'arunachal-pradesh', name: 'Arunachal Pradesh', kind: 'State', capital: 'Itanagar', landmark: 'Tawang Monastery', lat: 27.59, lon: 91.86,
    info: 'Tawang Monastery, founded in the 17th century high in the Himalayas, is the largest Buddhist monastery in India.' },
  { id: 'assam', name: 'Assam', kind: 'State', capital: 'Dispur', landmark: 'Kaziranga National Park', lat: 26.58, lon: 93.17,
    info: 'Kaziranga is home to about two-thirds of the world\'s one-horned rhinos. Assam grows a large share of India\'s tea.' },
  { id: 'bihar', name: 'Bihar', kind: 'State', capital: 'Patna', landmark: 'Mahabodhi Temple, Bodh Gaya', lat: 24.70, lon: 84.99,
    info: 'Bodh Gaya is where the Buddha attained enlightenment under the Bodhi tree. The Mahabodhi Temple is a UNESCO site.' },
  { id: 'chhattisgarh', name: 'Chhattisgarh', kind: 'State', capital: 'Raipur', landmark: 'Chitrakote Falls', lat: 19.21, lon: 81.70,
    info: 'Chitrakote Falls on the Indravati river is the widest waterfall in India, often called the Niagara of India.' },
  { id: 'goa', name: 'Goa', kind: 'State', capital: 'Panaji', landmark: 'Basilica of Bom Jesus', lat: 15.50, lon: 73.91,
    info: 'The Basilica of Bom Jesus holds the remains of St Francis Xavier. Goa is India\'s smallest state by area.' },
  { id: 'gujarat', name: 'Gujarat', kind: 'State', capital: 'Gandhinagar', landmark: 'Statue of Unity', lat: 21.84, lon: 73.72,
    info: 'The Statue of Unity, a 182 m statue of Sardar Vallabhbhai Patel opened in 2018, is the tallest statue in the world.' },
  { id: 'haryana', name: 'Haryana', kind: 'State', capital: 'Chandigarh', landmark: 'Brahma Sarovar, Kurukshetra', lat: 29.96, lon: 76.83,
    info: 'Kurukshetra is where the Mahabharata war and the Bhagavad Gita are set. Brahma Sarovar is its great sacred tank.' },
  { id: 'himachal-pradesh', name: 'Himachal Pradesh', kind: 'State', capital: 'Shimla', landmark: 'Hadimba Devi Temple, Manali', lat: 32.24, lon: 77.19,
    info: 'The wooden Hadimba Devi Temple, built in 1553, stands in a cedar forest in Manali in the Kullu valley.' },
  { id: 'jharkhand', name: 'Jharkhand', kind: 'State', capital: 'Ranchi', landmark: 'Hundru Falls', lat: 23.45, lon: 85.66,
    info: 'At Hundru Falls the Subarnarekha river drops about 98 m. Jharkhand holds a large part of India\'s mineral wealth.' },
  { id: 'karnataka', name: 'Karnataka', kind: 'State', capital: 'Bengaluru', landmark: 'Mysore Palace', lat: 12.31, lon: 76.65,
    info: 'Mysore Palace, seat of the Wadiyar dynasty, is lit by nearly 100,000 bulbs on festival nights and during Dasara.' },
  { id: 'kerala', name: 'Kerala', kind: 'State', capital: 'Thiruvananthapuram', landmark: 'Alappuzha Backwaters', lat: 9.50, lon: 76.34,
    info: 'Kerala\'s backwaters are explored on kettuvallam houseboats. Alappuzha is often called the Venice of the East.' },
  { id: 'madhya-pradesh', name: 'Madhya Pradesh', kind: 'State', capital: 'Bhopal', landmark: 'Great Stupa, Sanchi', lat: 23.48, lon: 77.74,
    info: 'The Great Stupa at Sanchi was commissioned by Emperor Ashoka in the 3rd century BCE. It is a UNESCO site.' },
  { id: 'maharashtra', name: 'Maharashtra', kind: 'State', capital: 'Mumbai', landmark: 'Gateway of India', lat: 18.92, lon: 72.83,
    info: 'The Gateway of India on Mumbai\'s waterfront was completed in 1924 to mark the 1911 visit of King George V.' },
  { id: 'manipur', name: 'Manipur', kind: 'State', capital: 'Imphal', landmark: 'Loktak Lake', lat: 24.55, lon: 93.80,
    info: 'Loktak Lake is famous for its floating islands called phumdis, and has the only floating national park in the world.' },
  { id: 'meghalaya', name: 'Meghalaya', kind: 'State', capital: 'Shillong', landmark: 'Living Root Bridges', lat: 25.25, lon: 91.67,
    info: 'Khasi people grow bridges from the roots of rubber fig trees. Nearby Cherrapunji is one of the wettest places on Earth.' },
  { id: 'mizoram', name: 'Mizoram', kind: 'State', capital: 'Aizawl', landmark: 'Solomon\'s Temple, Aizawl', lat: 23.73, lon: 92.72,
    info: 'Solomon\'s Temple is a large white church in Aizawl. Mizoram has one of the highest literacy rates in India.' },
  { id: 'nagaland', name: 'Nagaland', kind: 'State', capital: 'Kohima', landmark: 'Kisama Heritage Village', lat: 25.62, lon: 94.16,
    info: 'Kisama Heritage Village hosts the Hornbill Festival every December, celebrating the cultures of Nagaland\'s tribes.' },
  { id: 'odisha', name: 'Odisha', kind: 'State', capital: 'Bhubaneswar', landmark: 'Konark Sun Temple', lat: 19.89, lon: 86.09,
    info: 'The 13th-century Konark Sun Temple is built as a giant stone chariot of the Sun god with 24 carved wheels.' },
  { id: 'punjab', name: 'Punjab', kind: 'State', capital: 'Chandigarh', landmark: 'Golden Temple, Amritsar', lat: 31.62, lon: 74.88,
    info: 'Harmandir Sahib, the Golden Temple, is the holiest Sikh gurdwara. Its community kitchen serves free meals to everyone.' },
  { id: 'rajasthan', name: 'Rajasthan', kind: 'State', capital: 'Jaipur', landmark: 'Hawa Mahal, Jaipur', lat: 26.92, lon: 75.83,
    info: 'Hawa Mahal, the Palace of Winds, was built in 1799 with 953 small windows. Rajasthan is India\'s largest state by area.' },
  { id: 'sikkim', name: 'Sikkim', kind: 'State', capital: 'Gangtok', landmark: 'Buddha Park, Ravangla', lat: 27.31, lon: 88.36,
    info: 'Buddha Park has a 130 ft statue of the Buddha. Kangchenjunga, the world\'s third-highest mountain, rises above Sikkim.' },
  { id: 'tamil-nadu', name: 'Tamil Nadu', kind: 'State', capital: 'Chennai', landmark: 'Meenakshi Amman Temple, Madurai', lat: 9.92, lon: 78.12,
    info: 'The Meenakshi Temple in Madurai has 14 gopurams (gateway towers) covered in thousands of colourful sculptures.' },
  { id: 'telangana', name: 'Telangana', kind: 'State', capital: 'Hyderabad', landmark: 'Charminar, Hyderabad', lat: 17.36, lon: 78.47,
    info: 'Charminar, with its four grand minarets, was built in 1591 by Muhammad Quli Qutb Shah, founder of Hyderabad.' },
  { id: 'tripura', name: 'Tripura', kind: 'State', capital: 'Agartala', landmark: 'Ujjayanta Palace', lat: 23.84, lon: 91.28,
    info: 'Ujjayanta Palace in Agartala was built in 1901 for the Manikya kings and now houses the Tripura State Museum.' },
  { id: 'uttar-pradesh', name: 'Uttar Pradesh', kind: 'State', capital: 'Lucknow', landmark: 'Taj Mahal, Agra', lat: 27.17, lon: 78.04,
    info: 'The Taj Mahal was built by Shah Jahan in memory of Mumtaz Mahal. Uttar Pradesh is India\'s most populous state.' },
  { id: 'uttarakhand', name: 'Uttarakhand', kind: 'State', capital: 'Dehradun', landmark: 'Kedarnath Temple', lat: 30.73, lon: 79.07,
    info: 'Kedarnath Temple stands at about 3,583 m in the Garhwal Himalayas and is one of the twelve Jyotirlingas of Shiva.' },
  { id: 'west-bengal', name: 'West Bengal', kind: 'State', capital: 'Kolkata', landmark: 'Victoria Memorial, Kolkata', lat: 22.54, lon: 88.34,
    info: 'The white marble Victoria Memorial opened in 1921 and is now a museum. Kolkata was the capital of British India until 1911.' },

  // ---------- Union Territories (8) ----------
  { id: 'andaman-nicobar', name: 'Andaman and Nicobar Islands', kind: 'Union Territory', capital: 'Sri Vijaya Puram (Port Blair)', landmark: 'Cellular Jail', lat: 11.67, lon: 92.75, island: true,
    info: 'The Cellular Jail, completed in 1906, imprisoned freedom fighters and is now a national memorial. The islands have famous beaches.' },
  { id: 'chandigarh', name: 'Chandigarh', kind: 'Union Territory', capital: 'Chandigarh', landmark: 'Open Hand Monument', lat: 30.76, lon: 76.80,
    info: 'Chandigarh was planned by Le Corbusier and is the capital of both Punjab and Haryana. The Open Hand is its symbol.' },
  { id: 'dnh-daman-diu', name: 'Dadra and Nagar Haveli and Daman and Diu', kind: 'Union Territory', capital: 'Daman', landmark: 'Moti Daman Fort', lat: 20.41, lon: 72.83,
    info: 'Former Portuguese territories, merged into one union territory in 2020. Moti Daman Fort dates from the 16th century.' },
  { id: 'delhi', name: 'Delhi', kind: 'Union Territory', capital: 'New Delhi', landmark: 'India Gate', lat: 28.61, lon: 77.21,
    info: 'The National Capital Territory of Delhi. New Delhi is the capital of India. Explore India Gate, Red Fort and more.' },
  { id: 'jammu-kashmir', name: 'Jammu and Kashmir', kind: 'Union Territory', capital: 'Srinagar (summer), Jammu (winter)', landmark: 'Dal Lake, Srinagar', lat: 34.08, lon: 74.80,
    info: 'Dal Lake is famous for its wooden houseboats and shikara boats, surrounded by the mountains of the Kashmir valley.' },
  { id: 'ladakh', name: 'Ladakh', kind: 'Union Territory', capital: 'Leh', landmark: 'Thiksey Monastery', lat: 34.06, lon: 77.67,
    info: 'Thiksey Monastery near Leh climbs a hillside like the Potala Palace in Lhasa. Ladakh became a union territory in 2019.' },
  { id: 'lakshadweep', name: 'Lakshadweep', kind: 'Union Territory', capital: 'Kavaratti', landmark: 'Kavaratti Lagoon', lat: 10.57, lon: 72.64, island: true,
    info: 'Lakshadweep is a group of 36 coral islands in the Arabian Sea and the smallest union territory of India.' },
  { id: 'puducherry', name: 'Puducherry', kind: 'Union Territory', capital: 'Puducherry', landmark: 'Promenade and French Quarter', lat: 11.93, lon: 79.83,
    info: 'A former French colony with yellow colonial streets in White Town and a seaside promenade with an old lighthouse.' },
];

export const STATE_RADIUS = 250;
export const DELHI_RADIUS = 600; // the detailed Delhi map

export const STATES = RAW_STATES.map((s) => ({
  ...s,
  ...project(s.lat, s.lon),
  radius: s.id === 'delhi' ? DELHI_RADIUS : STATE_RADIUS,
  island: Boolean(s.island),
}));

export const STATE_COUNT = STATES.filter((s) => s.kind === 'State').length;
export const UT_COUNT = STATES.filter((s) => s.kind === 'Union Territory').length;

// Simplified outline of India (lon, lat), following India's official boundary.
const OUTLINE_LONLAT = [
  [68.2, 23.7], [68.8, 24.3], [71.1, 24.6], [70.6, 25.7], [69.6, 26.6], [70.4, 28.0], [72.3, 28.9], [73.4, 29.9],
  [73.9, 30.4], [74.6, 31.1], [74.6, 32.4], [73.7, 33.2], [73.5, 34.3], [72.6, 35.6], [73.8, 36.8], [75.0, 37.0],
  [76.0, 36.3], [77.8, 35.6], [79.0, 35.8], [80.3, 35.4], [80.2, 34.2], [79.3, 32.8], [78.8, 31.6], [79.6, 30.9],
  [80.9, 30.2], [80.1, 28.8], [81.3, 28.1], [83.3, 27.4], [84.6, 27.3], [85.8, 26.6], [87.2, 26.4], [88.1, 26.5],
  [88.0, 27.3], [88.2, 28.1], [88.9, 27.8], [88.8, 27.1], [89.8, 26.7], [92.1, 26.9], [91.7, 27.8], [92.6, 27.9],
  [94.0, 28.8], [95.4, 29.3], [96.6, 29.4], [97.4, 28.3], [96.2, 27.3], [95.2, 26.7], [94.6, 25.6], [94.6, 24.6],
  [94.0, 23.8], [93.4, 23.6], [93.2, 22.4], [92.7, 21.9], [92.3, 22.8], [92.0, 23.6], [91.6, 23.0], [91.15, 23.3],
  [91.2, 24.1], [92.2, 24.3], [92.4, 24.9], [91.8, 25.15], [90.2, 25.15], [89.9, 25.4], [89.85, 26.0], [88.6, 26.3],
  [88.2, 25.8], [88.1, 25.1], [88.7, 24.3], [88.6, 23.2], [89.0, 22.6], [89.1, 21.7], [88.0, 21.6], [87.0, 21.5],
  [86.8, 20.6], [86.15, 19.8], [85.1, 19.3], [84.1, 18.3], [83.3, 17.6], [82.3, 16.6], [81.2, 16.0], [80.2, 15.2],
  [80.2, 14.5], [80.35, 13.1], [79.87, 11.9], [79.85, 10.3], [79.2, 9.3], [78.2, 8.8], [77.55, 8.08], [76.6, 8.9],
  [76.25, 9.9], [75.8, 11.2], [74.85, 12.9], [74.4, 14.5], [73.8, 15.5], [73.3, 17.0], [72.8, 18.9], [72.8, 20.4],
  [72.6, 21.6], [72.6, 22.3], [72.1, 21.7], [71.0, 20.75], [70.0, 21.3], [69.0, 22.3], [70.0, 22.5], [70.5, 23.0],
  [69.7, 22.85], [68.7, 23.2],
];

export const INDIA_OUTLINE = OUTLINE_LONLAT.map(([lon, lat]) => project(lat, lon));

// Islands are round pieces of land around the island territories.
export const ISLAND_LAND = STATES.filter((s) => s.island).map((s) => ({ x: s.x, z: s.z, r: s.radius + 150 }));

export const WORLD = (() => {
  const xs = INDIA_OUTLINE.map((p) => p.x).concat(ISLAND_LAND.flatMap((i) => [i.x - i.r, i.x + i.r]));
  const zs = INDIA_OUTLINE.map((p) => p.z).concat(ISLAND_LAND.flatMap((i) => [i.z - i.r, i.z + i.r]));
  const pad = 500;
  return { minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad, minZ: Math.min(...zs) - pad, maxZ: Math.max(...zs) + pad };
})();

export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

// Land you can walk or ride on: mainland India, the islands, and every state's area
// (some landmarks sit right on the coast).
export function isWalkable(x, z) {
  if (x < WORLD.minX || x > WORLD.maxX || z < WORLD.minZ || z > WORLD.maxZ) return false;
  for (const s of STATES) {
    const dx = x - s.x;
    const dz = z - s.z;
    if (dx * dx + dz * dz < (s.radius + 20) ** 2) return true;
  }
  for (const i of ISLAND_LAND) {
    const dx = x - i.x;
    const dz = z - i.z;
    if (dx * dx + dz * dz < i.r * i.r) return true;
  }
  return pointInPolygon(x, z, INDIA_OUTLINE);
}

// Where Travel drops you in a state: south of its landmark, facing it.
export function stateArrival(state) {
  return { x: state.x, z: state.z + state.radius * 0.7 };
}
