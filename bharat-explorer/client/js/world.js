// Builds the world: the map of India with every state, plus the detailed Delhi map
// (roads, landmarks, city blocks, trees, lamps and race markers).
import * as THREE from 'three';
import { WORLD, LANDMARKS, ROADS, RACE_TRACKS, SPAWN, STATES, DELHI_HALF } from './shared/world-data.js';
import { INDIA_OUTLINE, ISLAND_LAND } from './shared/india-data.js';
import { makeTextSprite } from './models.js';
import { toon, groundMaterial } from './style.js';
import { buildState, buildDecorations } from './states.js';

const GRID = 40; // collision grid cell size in metres
const STREAM_BUILD = 1300; // build a state when you get this close (metres from its edge)
const STREAM_SHOW = 1500; // hide built states farther than this

const lambert = (color, extra = {}) => toon(color, extra);

const STONE = lambert('#c9a27a');
const RED_SANDSTONE = lambert('#b5452f');
const MARBLE = lambert('#f2efe8');
const CREAM = lambert('#e3c9a0');

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mesh(geo, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

function flat(w, d, color, y) {
  const m = mesh(new THREE.PlaneGeometry(w, d), groundMaterial(color, w, d), { cast: false });
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

function disc(radius, color, y, inner = 0) {
  const geo = inner > 0 ? new THREE.RingGeometry(inner, radius, 48) : new THREE.CircleGeometry(radius, 48);
  const m = mesh(geo, groundMaterial(color, radius * 2, radius * 2), { cast: false });
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // { type: 'box', minX, maxX, minZ, maxZ } | { type: 'circle', x, z, r } | { type: 'ring', ... }
    this.grid = new Map(); // "cx,cz" -> colliders touching that cell
    this._stamp = 0;
    this.lampMaterial = lambert('#fff3c4', { emissive: '#ffd27a', emissiveIntensity: 0 });
    this.nightLights = [];
    this.root = new THREE.Group();
    scene.add(this.root);

    this._ground();
    this._states();
    this._roads();
    this._kartavyaPath();
    this._indiaGate(LANDMARKS[0]);
    this._rashtrapatiBhavan(LANDMARKS[1]);
    this._redFort(LANDMARKS[2]);
    this._qutubMinar(LANDMARKS[3]);
    this._lotusTemple(LANDMARKS[4]);
    this._connaughtPlace(LANDMARKS[5]);
    this._city();
    this._trees();
    this._lamps();
    this._landmarkLabels();
    this._raceStarts();
    this.checkpointRing = this._checkpointRing();
  }

  addBox(cx, cz, w, d) {
    this._addCollider({ type: 'box', minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  }

  addCircle(x, z, r) {
    this._addCollider({ type: 'circle', x, z, r, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  }

  _addCollider(c) {
    c.stamp = 0;
    this.colliders.push(c);
    for (let gx = Math.floor(c.minX / GRID); gx <= Math.floor(c.maxX / GRID); gx++) {
      for (let gz = Math.floor(c.minZ / GRID); gz <= Math.floor(c.maxZ / GRID); gz++) {
        const key = `${gx},${gz}`;
        let cell = this.grid.get(key);
        if (!cell) this.grid.set(key, (cell = []));
        cell.push(c);
      }
    }
  }

  // Colliders near a point, each returned once.
  _nearby(x, z, radius) {
    const stamp = ++this._stamp;
    const out = [];
    for (let gx = Math.floor((x - radius) / GRID); gx <= Math.floor((x + radius) / GRID); gx++) {
      for (let gz = Math.floor((z - radius) / GRID); gz <= Math.floor((z + radius) / GRID); gz++) {
        const cell = this.grid.get(`${gx},${gz}`);
        if (!cell) continue;
        for (const c of cell) {
          if (c.stamp === stamp) continue;
          c.stamp = stamp;
          out.push(c);
        }
      }
    }
    return out;
  }

  // Push a position (THREE.Vector3) out of any solid object it overlaps.
  resolve(pos, radius) {
    for (const c of this._nearby(pos.x, pos.z, radius + 1)) {
      if (c.type === 'box') {
        const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - nx;
        const dz = pos.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          pos.x = nx + (dx / d) * radius;
          pos.z = nz + (dz / d) * radius;
        } else {
          // Centre is inside the box: push out through the nearest side.
          const left = pos.x - c.minX; const right = c.maxX - pos.x;
          const top = pos.z - c.minZ; const bottom = c.maxZ - pos.z;
          const m = Math.min(left, right, top, bottom);
          if (m === left) pos.x = c.minX - radius;
          else if (m === right) pos.x = c.maxX + radius;
          else if (m === top) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        }
      } else if (c.type === 'circle') {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (d < min) {
          const ux = d > 1e-6 ? dx / d : 1;
          const uz = d > 1e-6 ? dz / d : 0;
          pos.x = c.x + ux * min;
          pos.z = c.z + uz * min;
        }
      } else if (c.type === 'ring') {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < c.inner - radius || d > c.outer + radius || d < 1e-6) continue;
        let a = Math.atan2(dz, dx);
        if (a < 0) a += Math.PI * 2;
        // Allow a small margin so players can walk through the gaps between blocks.
        const margin = radius / d;
        const inBlock = c.sectors.some(([a0, a1]) => a >= a0 - margin && a <= a1 + margin);
        if (!inBlock) continue;
        const target = d - (c.inner - radius) < c.outer + radius - d ? c.inner - radius : c.outer + radius;
        pos.x = c.x + (dx / d) * target;
        pos.z = c.z + (dz / d) * target;
      }
    }
    pos.x = Math.max(WORLD.minX, Math.min(WORLD.maxX, pos.x));
    pos.z = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, pos.z));
  }

  // States are built only when a player comes near them, so the game starts fast and
  // phones only keep the nearby part of India in memory. Far states are hidden.
  _states() {
    this.stateSlots = STATES.filter((s) => s.id !== 'delhi').map((state) => ({ state, group: null }));
  }

  _buildSlot(slot) {
    const group = new THREE.Group();
    const out = { trees: [], houses: [], mountains: [], dunes: [], fields: [] };
    buildState(this, slot.state, out, group);
    buildDecorations(this, out, group);
    this.root.add(group);
    slot.group = group;
  }

  // Build everything at once (used by tools and tests).
  buildAll() {
    for (const slot of this.stateSlots) if (!slot.group) this._buildSlot(slot);
  }

  // Call every frame with the player position.
  updateStreaming(pos) {
    let built = false;
    for (const slot of this.stateSlots) {
      const d = Math.hypot(pos.x - slot.state.x, pos.z - slot.state.z) - slot.state.radius;
      if (!slot.group) {
        // The state you are in (or about to enter) is built immediately so collisions work;
        // states coming into view are built one per frame to avoid stutter.
        if (d < 150 || (d < STREAM_BUILD && !built)) {
          this._buildSlot(slot);
          built = d >= 150;
        }
      }
      if (slot.group) slot.group.visible = d < STREAM_SHOW;
    }
  }

  // Number of states currently built (for testing and debugging).
  get builtStates() {
    return this.stateSlots.filter((s) => s.group).length;
  }

  setNight(n) {
    this.lampMaterial.emissiveIntensity = n * 1.6;
    for (const l of this.nightLights) l.intensity = l.userData.max * n;
  }

  _ground() {
    // Sea everywhere, India-shaped land on top, and round islands.
    const w = WORLD.maxX - WORLD.minX + 4000;
    const d = WORLD.maxZ - WORLD.minZ + 4000;
    const sea = flat(w, d, '#2f6f9f', -0.3);
    sea.position.set((WORLD.minX + WORLD.maxX) / 2, -0.3, (WORLD.minZ + WORLD.maxZ) / 2);
    this.root.add(sea);
    const shape = new THREE.Shape();
    INDIA_OUTLINE.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, -p.z) : shape.lineTo(p.x, -p.z)));
    shape.closePath();
    const land = mesh(new THREE.ShapeGeometry(shape), groundMaterial('#9fae6c', 0, 0, { meters: true }), { cast: false });
    land.rotation.x = -Math.PI / 2;
    this.root.add(land);
    for (const isl of ISLAND_LAND) {
      const island = disc(isl.r, '#efe0b9', 0);
      island.position.set(isl.x, 0, isl.z);
      this.root.add(island);
    }
    // Some states sit on the coast: give each one a round piece of land.
    for (const s of STATES) {
      if (s.id === 'delhi') continue;
      const patch = disc(s.radius + 20, '#9fae6c', 0.01);
      patch.position.set(s.x, 0.01, s.z);
      this.root.add(patch);
    }

    const size = DELHI_HALF * 2;
    // Yamuna river along the east edge of Delhi.
    const river = flat(70, size, '#3d7ea6', 0.03);
    river.position.x = 550;
    this.root.add(river);
    const bank = flat(16, size, '#cdbb8f', 0.02);
    bank.position.x = 507;
    this.root.add(bank);
  }

  _roads() {
    const roadMat = null; // per-road textured material below
    const lineMat = lambert('#e8e2c8');
    for (const r of ROADS) {
      void roadMat;
      const m = mesh(new THREE.PlaneGeometry(r.w, r.d), groundMaterial('#3b3b3e', r.w, r.d), { cast: false });
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.x, 0.04, r.z);
      this.root.add(m);
      // Dashed centre line on long roads.
      const long = Math.max(r.w, r.d);
      if (long < 150) continue;
      const alongX = r.w > r.d;
      const dashes = Math.floor(long / 12);
      const geo = new THREE.PlaneGeometry(alongX ? 5 : 0.3, alongX ? 0.3 : 5);
      const inst = new THREE.InstancedMesh(geo, lineMat, dashes);
      const mtx = new THREE.Matrix4();
      const rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
      for (let i = 0; i < dashes; i++) {
        const off = -long / 2 + 6 + i * 12;
        mtx.makeTranslation(alongX ? r.x + off : r.x, 0.05, alongX ? r.z : r.z + off).multiply(rot);
        inst.setMatrixAt(i, mtx);
      }
      this.root.add(inst);
    }
  }

  _kartavyaPath() {
    for (const side of [-1, 1]) {
      const lawn = flat(500, 46, '#5fa84a', 0.02);
      lawn.position.set(30, 0.02, side * 37);
      this.root.add(lawn);
      const canal = flat(480, 4, '#4f9fd0', 0.035);
      canal.position.set(30, 0.035, side * 22);
      this.root.add(canal);
    }
  }

  _indiaGate(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.add(disc(42, '#d8cfc0', 0.06));
    // Arch spans the road: the passage runs along x.
    for (const side of [-1, 1]) {
      const pillar = mesh(new THREE.BoxGeometry(10, 30, 6), STONE);
      pillar.position.set(0, 15, side * 7.5);
      g.add(pillar);
      this.addBox(lm.x, lm.z + side * 7.5, 10, 6);
    }
    const parts = [
      [new THREE.BoxGeometry(11, 1.5, 22), 30.75],
      [new THREE.BoxGeometry(10, 7, 21), 35],
      [new THREE.BoxGeometry(8, 3, 14), 40],
    ];
    for (const [geo, y] of parts) {
      const m = mesh(geo, STONE);
      m.position.y = y;
      g.add(m);
    }
    // Curved top of the opening between the pillars.
    const archShape = new THREE.Shape();
    archShape.moveTo(-4.5, 24);
    archShape.lineTo(-4.5, 30);
    archShape.lineTo(4.5, 30);
    archShape.lineTo(4.5, 24);
    archShape.absarc(0, 24, 4.5, 0, Math.PI, false);
    const arch = mesh(new THREE.ExtrudeGeometry(archShape, { depth: 10, bevelEnabled: false, curveSegments: 16 }), STONE);
    arch.rotation.y = Math.PI / 2;
    arch.position.x = -5;
    g.add(arch);
    const dome = mesh(new THREE.SphereGeometry(3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), STONE);
    dome.position.y = 41.5;
    g.add(dome);
    // Canopy to the east.
    const canopy = new THREE.Group();
    canopy.position.set(45, 0, 0);
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const col = mesh(new THREE.BoxGeometry(0.8, 9, 0.8), STONE);
      col.position.set(x, 4.5, z);
      canopy.add(col);
    }
    const roof = mesh(new THREE.ConeGeometry(5, 4, 4), STONE);
    roof.position.y = 11;
    roof.rotation.y = Math.PI / 4;
    canopy.add(roof);
    g.add(canopy);
    for (const [x, z] of [[42, -3], [48, -3], [42, 3], [48, 3]]) this.addCircle(lm.x + x, lm.z + z, 0.6);
    // Floodlights at night.
    for (const side of [-1, 1]) {
      const light = new THREE.PointLight('#ffc977', 0, 60, 1.5);
      light.position.set(side * 14, 6, 0);
      light.userData.max = 900;
      g.add(light);
      this.nightLights.push(light);
    }
    this.root.add(g);
  }

  _rashtrapatiBhavan(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    const forecourt = flat(60, 150, '#d0b48f', 0.05);
    forecourt.position.x = -55;
    g.add(forecourt);
    const base = mesh(new THREE.BoxGeometry(52, 6, 142), RED_SANDSTONE);
    base.position.y = 3;
    const upper = mesh(new THREE.BoxGeometry(48, 14, 138), CREAM);
    upper.position.y = 13;
    const drum = mesh(new THREE.CylinderGeometry(13, 14, 8, 24), CREAM);
    drum.position.y = 24;
    const dome = mesh(new THREE.SphereGeometry(13, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert('#a5603e'));
    dome.position.y = 28;
    g.add(base, upper, drum, dome);
    const colGeo = new THREE.CylinderGeometry(0.8, 0.8, 14, 10);
    for (let z = -30; z <= 30; z += 5) {
      const col = mesh(colGeo, CREAM);
      col.position.set(-27, 13, z);
      g.add(col);
    }
    this.addBox(lm.x, lm.z, 52, 142);
    this.root.add(g);
  }

  _redFort(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.add(flat(136, 96, '#c9b68e', 0.05));
    const W = 140; const D = 100; const T = 4; const H = 18; const gap = 14;
    const wall = (cx, cz, w, d) => {
      const m = mesh(new THREE.BoxGeometry(w, H, d), RED_SANDSTONE);
      m.position.set(cx, H / 2, cz);
      g.add(m);
      this.addBox(lm.x + cx, lm.z + cz, w, d);
      // Battlements on top.
      const count = Math.floor(Math.max(w, d) / 4);
      for (let i = 0; i < count; i++) {
        const t = -Math.max(w, d) / 2 + 2 + i * 4;
        const merlon = mesh(new THREE.BoxGeometry(w > d ? 2 : T, 1.6, w > d ? T : 2), RED_SANDSTONE);
        merlon.position.set(cx + (w > d ? t : 0), H + 0.8, cz + (w > d ? 0 : t));
        g.add(merlon);
      }
    };
    wall(0, -D / 2, W, T);
    wall(-W / 2, 0, T, D);
    wall(W / 2, 0, T, D);
    const half = (W - gap) / 2;
    wall(-(gap / 2 + half / 2), D / 2, half, T);
    wall(gap / 2 + half / 2, D / 2, half, T);

    const tower = (x, z, r, h) => {
      const t = mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 8), RED_SANDSTONE);
      t.position.set(x, h / 2, z);
      const chhatri = mesh(new THREE.SphereGeometry(r * 0.8, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), MARBLE);
      chhatri.position.set(x, h + 1.5, z);
      const posts = mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.85, 1.5, 8, 1, true), MARBLE);
      posts.position.set(x, h + 0.75, z);
      g.add(t, chhatri, posts);
      this.addCircle(lm.x + x, lm.z + z, r * 1.1);
    };
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) tower(x, z, 6, 22);
    tower(-gap / 2 - 5, D / 2, 5, 26);
    tower(gap / 2 + 5, D / 2, 5, 26);

    const hall = mesh(new THREE.BoxGeometry(34, 10, 16), MARBLE);
    hall.position.set(0, 5, -15);
    const hallRoof = mesh(new THREE.BoxGeometry(36, 1, 18), RED_SANDSTONE);
    hallRoof.position.set(0, 10.5, -15);
    g.add(hall, hallRoof);
    this.addBox(lm.x, lm.z - 15, 34, 16);
    // Flag on the gate.
    const pole = mesh(new THREE.CylinderGeometry(0.15, 0.15, 10, 6), lambert('#dddddd'));
    pole.position.set(0, 31, D / 2);
    const flag = this._tricolor(4.5, 3);
    flag.position.set(2.3, 34.5, D / 2);
    g.add(pole, flag);
    this.root.add(g);
  }

  _tricolor(w, h) {
    const g = new THREE.Group();
    const colors = ['#ff9933', '#ffffff', '#138808'];
    colors.forEach((c, i) => {
      const s = mesh(new THREE.PlaneGeometry(w, h / 3), lambert(c, { side: THREE.DoubleSide }), { cast: false });
      s.position.y = h / 3 - (i * h) / 3;
      g.add(s);
    });
    const chakra = new THREE.Mesh(new THREE.RingGeometry(h * 0.08, h * 0.13, 16), lambert('#000080', { side: THREE.DoubleSide }));
    chakra.position.z = 0.01;
    g.add(chakra);
    return g;
  }

  _qutubMinar(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.add(disc(38, '#c2b280', 0.06));
    const stages = [[7.5, 5.8, 24], [5.8, 4.5, 16], [4.5, 3.4, 13], [3.4, 2.6, 10], [2.6, 1.9, 9]];
    const colors = ['#b86b4b', '#c98a60', '#b86b4b', '#e6ddd0', '#c98a60'];
    let y = 0;
    stages.forEach(([r0, r1, h], i) => {
      const s = mesh(new THREE.CylinderGeometry(r1, r0, h, 20), lambert(colors[i]));
      s.position.y = y + h / 2;
      g.add(s);
      y += h;
      const balcony = mesh(new THREE.CylinderGeometry(r1 + 0.9, r1 + 0.9, 0.6, 20), lambert('#8f4d33'));
      balcony.position.y = y;
      g.add(balcony);
    });
    const top = mesh(new THREE.CylinderGeometry(1, 1.6, 2, 12), lambert('#e6ddd0'));
    top.position.y = y + 1;
    g.add(top);
    this.addCircle(lm.x, lm.z, 8);
    // Ruined arches nearby.
    for (const [x, z] of [[-18, 10], [-18, -10], [16, 18]]) {
      const r = mesh(new THREE.BoxGeometry(3, 9, 8), lambert('#a5735a'));
      r.position.set(x, 4.5, z);
      g.add(r);
      this.addBox(lm.x + x, lm.z + z, 3, 8);
    }
    // Iron pillar.
    const iron = mesh(new THREE.CylinderGeometry(0.25, 0.25, 7, 8), lambert('#3b3530'));
    iron.position.set(14, 3.5, -12);
    g.add(iron);
    this.addCircle(lm.x + 14, lm.z - 12, 0.4);
    this.root.add(g);
  }

  _lotusTemple(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.add(disc(42, '#4f9fd0', 0.05, 30));
    const base = mesh(new THREE.CylinderGeometry(30, 31, 2, 36), lambert('#e8e8e8'));
    base.position.y = 1;
    g.add(base);
    const petalGeo = new THREE.SphereGeometry(1, 14, 10);
    const layers = [
      { count: 9, r: 9, y: 11, tilt: 0.3, scale: [1.2, 14, 5.5], offset: 0 },
      { count: 9, r: 14, y: 8, tilt: 0.55, scale: [1.2, 11, 6], offset: Math.PI / 9 },
      { count: 9, r: 20, y: 4, tilt: -0.5, scale: [1.2, 7, 6.5], offset: 0 },
    ];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const theta = layer.offset + (i / layer.count) * Math.PI * 2;
        const pivot = new THREE.Group();
        pivot.rotation.y = -theta;
        const petal = mesh(petalGeo, MARBLE);
        petal.scale.set(...layer.scale);
        petal.position.set(layer.r, layer.y, 0);
        petal.rotation.z = layer.tilt;
        pivot.add(petal);
        g.add(pivot);
      }
    }
    this.addCircle(lm.x, lm.z, 27);
    this.root.add(g);
  }

  _connaughtPlace(lm) {
    const g = new THREE.Group();
    g.position.set(lm.x, 0, lm.z);
    g.add(disc(72, '#3b3b3e', 0.045, 62));
    g.add(disc(38, '#5fa84a', 0.05));
    const fountain = mesh(new THREE.CylinderGeometry(5, 5.5, 1.2, 20), lambert('#4f9fd0'));
    fountain.position.y = 0.6;
    g.add(fountain);
    this.addCircle(lm.x, lm.z, 5.5);
    const inner = 42; const outer = 60; const height = 11;
    const blocks = 8; const gapAngle = 0.14;
    const sectors = [];
    const colGeo = new THREE.CylinderGeometry(0.5, 0.5, 6, 8);
    for (let i = 0; i < blocks; i++) {
      const a0 = (i / blocks) * Math.PI * 2 + gapAngle / 2;
      const a1 = ((i + 1) / blocks) * Math.PI * 2 - gapAngle / 2;
      sectors.push([a0, a1]);
      const shape = new THREE.Shape();
      shape.absarc(0, 0, outer, a0, a1, false);
      shape.absarc(0, 0, inner, a1, a0, true);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 });
      const block = mesh(geo, lambert('#f2f0ea'));
      block.rotation.x = Math.PI / 2;
      block.position.y = height;
      g.add(block);
      // Colonnade along the inner face.
      for (let k = 1; k < 6; k++) {
        const a = a0 + ((a1 - a0) * k) / 6;
        const col = mesh(colGeo, MARBLE);
        col.position.set(Math.cos(a) * (inner - 2), 3, Math.sin(a) * (inner - 2));
        g.add(col);
      }
    }
    this._addCollider({
      type: 'ring', x: lm.x, z: lm.z, inner, outer, sectors,
      minX: lm.x - outer, maxX: lm.x + outer, minZ: lm.z - outer, maxZ: lm.z + outer,
    });
    this.root.add(g);
  }

  _blocked(x, z, w, d) {
    const pad = 6;
    for (const r of ROADS) {
      if (Math.abs(x - r.x) < (w + r.w) / 2 + pad && Math.abs(z - r.z) < (d + r.d) / 2 + pad) return true;
    }
    for (const lm of LANDMARKS) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + 30 + Math.max(w, d) / 2) return true;
    }
    if (Math.abs(z) < 75 && x > -300 && x < 420) return true; // Kartavya Path lawns
    if (x > 490) return true; // river
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 30) return true;
    return false;
  }

  _city() {
    const rand = mulberry32(2047);
    const palette = ['#e8d5b7', '#f2c6a0', '#d9a5a5', '#c8d6e5', '#f5e6ca', '#ffd8a8', '#d4e09b', '#f6bd60', '#ead2ac', '#b5c99a', '#f7a072', '#e9edc9'];
    const placed = [];
    for (let gx = -560; gx <= 480; gx += 34) {
      for (let gz = -560; gz <= 560; gz += 34) {
        if (rand() < 0.28) continue;
        const w = 12 + rand() * 14;
        const d = 12 + rand() * 14;
        const x = gx + (rand() - 0.5) * 8;
        const z = gz + (rand() - 0.5) * 8;
        if (this._blocked(x, z, w, d)) continue;
        const nearCP = Math.hypot(x - 150, z + 300) < 200;
        const h = 6 + rand() * (nearCP ? 30 : 16);
        placed.push({ x, z, w, d, h, color: palette[Math.floor(rand() * palette.length)], tank: rand() < 0.55 });
      }
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0);
    const buildings = new THREE.InstancedMesh(boxGeo, lambert('#ffffff'), placed.length);
    buildings.castShadow = true;
    buildings.receiveShadow = true;
    const tanks = placed.filter((b) => b.tank);
    const tankGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10);
    tankGeo.translate(0, 0.8, 0);
    const tankMesh = new THREE.InstancedMesh(tankGeo, lambert('#1d1d1d'), tanks.length);
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    placed.forEach((b, i) => {
      m.makeScale(b.w, b.h, b.d).setPosition(b.x, 0, b.z);
      buildings.setMatrixAt(i, m);
      buildings.setColorAt(i, color.set(b.color));
      this.addBox(b.x, b.z, b.w, b.d);
    });
    tanks.forEach((b, i) => {
      m.makeTranslation(b.x + b.w / 4, b.h, b.z - b.d / 4);
      tankMesh.setMatrixAt(i, m);
    });
    this.root.add(buildings, tankMesh);
  }

  _trees() {
    const rand = mulberry32(99);
    const spots = [];
    for (let x = -200; x <= 280; x += 16) {
      for (const z of [-30, -52, 30, 52]) spots.push([x + (rand() - 0.5) * 3, z]);
    }
    for (const lm of [LANDMARKS[3], LANDMARKS[4]]) {
      for (let i = 0; i < 24; i++) {
        const a = rand() * Math.PI * 2;
        const r = lm.radius + 8 + rand() * 25;
        spots.push([lm.x + Math.cos(a) * r, lm.z + Math.sin(a) * r]);
      }
    }
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2;
      const r = rand() * 32;
      spots.push([150 + Math.cos(a) * r, -300 + Math.sin(a) * r]);
    }
    const valid = spots.filter(([x, z]) => {
      for (const r of ROADS) {
        if (Math.abs(x - r.x) < r.w / 2 + 2 && Math.abs(z - r.z) < r.d / 2 + 2) return false;
      }
      if (Math.abs(Math.abs(z) - 22) < 3 && x > -210 && x < 270) return false; // canals
      if (Math.hypot(x - 150, z + 300) < 7) return false; // fountain
      return true;
    });

    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 3, 6);
    trunkGeo.translate(0, 1.5, 0);
    const leafGeo = new THREE.IcosahedronGeometry(2.6, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, lambert('#6b4a2f'), valid.length);
    const leaves = new THREE.InstancedMesh(leafGeo, lambert('#3f8f3a', { flatShading: true }), valid.length);
    trunks.castShadow = leaves.castShadow = true;
    const m = new THREE.Matrix4();
    const color = new THREE.Color();
    valid.forEach(([x, z], i) => {
      const s = 0.8 + rand() * 0.6;
      m.makeScale(s, s, s).setPosition(x, 0, z);
      trunks.setMatrixAt(i, m);
      m.makeScale(s, s * 0.9, s).setPosition(x, 4.2 * s, z);
      leaves.setMatrixAt(i, m);
      leaves.setColorAt(i, color.setHSL(0.27 + rand() * 0.08, 0.5, 0.32 + rand() * 0.1));
      this.addCircle(x, z, 0.45 * s);
    });
    this.root.add(trunks, leaves);
  }

  _lamps() {
    const spots = [];
    for (let x = -220; x <= 270; x += 30) spots.push([x, -14], [x, 14]);
    for (let t = -460; t <= 460; t += 40) spots.push([t, -481], [t, 481], [-481, t], [481, t]);
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.15, 6, 6);
    poleGeo.translate(0, 3, 0);
    const headGeo = new THREE.SphereGeometry(0.45, 8, 6);
    const poles = new THREE.InstancedMesh(poleGeo, lambert('#2c2c2c'), spots.length);
    const heads = new THREE.InstancedMesh(headGeo, this.lampMaterial, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, z], i) => {
      m.makeTranslation(x, 0, z);
      poles.setMatrixAt(i, m);
      m.makeTranslation(x, 6.2, z);
      heads.setMatrixAt(i, m);
      this.addCircle(x, z, 0.2);
    });
    this.root.add(poles, heads);
  }

  _landmarkLabels() {
    const heights = { 'india-gate': 48, 'rashtrapati-bhavan': 46, 'red-fort': 36, 'qutub-minar': 80, 'lotus-temple': 28, 'connaught-place': 22 };
    for (const lm of LANDMARKS) {
      const label = makeTextSprite(lm.name, { size: 40, scale: 0.06, bg: 'rgba(255,153,51,0.85)', color: '#1a1a1a' });
      label.position.set(lm.x, heights[lm.id] || 30, lm.z);
      this.root.add(label);
    }
  }

  _raceStarts() {
    for (const track of RACE_TRACKS) {
      const g = new THREE.Group();
      g.position.set(track.start.x, 0, track.start.z);
      const first = track.checkpoints[0];
      g.rotation.y = Math.atan2(first.x - track.start.x, first.z - track.start.z);
      const poleGeo = new THREE.CylinderGeometry(0.3, 0.3, 8, 8);
      for (const side of [-1, 1]) {
        const pole = mesh(poleGeo, lambert('#222'));
        pole.position.set(side * 9, 4, 0);
        g.add(pole);
      }
      const banner = this._tricolor(18, 2.4);
      banner.position.y = 7.4;
      g.add(banner);
      const label = makeTextSprite(`🏁 ${track.name} - press R`, { size: 34, scale: 0.035 });
      label.position.y = 10;
      g.add(label);
      const line = flat(18, 1.2, '#ffffff', 0.06);
      g.add(line);
      this.root.add(g);
    }
  }

  _checkpointRing() {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(8, 0.6, 10, 40),
      toon('#ff9933', { emissive: '#ff9933', emissiveIntensity: 0.7, transparent: true, opacity: 0.85 }),
    );
    ring.visible = false;
    this.scene.add(ring);
    return ring;
  }

  showCheckpoint(cp, from) {
    if (!cp) {
      this.checkpointRing.visible = false;
      return;
    }
    this.checkpointRing.visible = true;
    this.checkpointRing.position.set(cp.x, 8, cp.z);
    this.checkpointRing.rotation.y = Math.atan2(cp.x - from.x, cp.z - from.z);
  }
}
