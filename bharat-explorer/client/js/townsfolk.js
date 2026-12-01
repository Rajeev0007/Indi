// Townsfolk: people who stroll around each state you visit, turn to wave and greet you in the local
// language. They are only decoration (each player sees their own), so they work offline and online.
import { Avatar } from './models.js';
import { STATES } from './shared/world-data.js';

const GREETINGS = {
  default: ['Namaste!', 'Kaise ho?', 'Welcome!', 'Enjoy the trip!'],
  'tamil-nadu': ['Vanakkam!', 'Eppadi irukkeenga?'], kerala: ['Namaskaram!', 'Sukhamano?'], karnataka: ['Namaskara!'],
  'andhra-pradesh': ['Namaskaram!'], telangana: ['Namaskaram!', 'Adaab!'], maharashtra: ['Namaskar!', 'Kasa aahes?'],
  gujarat: ['Kem cho!', 'Majama?'], punjab: ['Sat Sri Akal!', 'Ki haal aa?'], 'west-bengal': ['Nomoshkar!', 'Kemon acho?'],
  odisha: ['Namaskar!'], assam: ['Nomoskar!'], rajasthan: ['Khamma ghani!', 'Padharo mhare des!'],
  'jammu-kashmir': ['Assalam alaikum!'], ladakh: ['Julley!'], sikkim: ['Khamri!'], nagaland: ['Kuknalim!'],
  mizoram: ['Chibai!'], manipur: ['Khurumjari!'], meghalaya: ['Khublei!'], goa: ['Dev borem korum!'],
  'arunachal-pradesh': ['Tashi delek!'], puducherry: ['Vanakkam! Bonjour!'],
};
const COLORS = ['#e74c3c', '#3498db', '#16a085', '#f39c12', '#8e44ad', '#d35400', '#2ecc71', '#c0392b', '#f1c40f'];
const PER_STATE = 4;
const SHOW = 260;

function rng(seed) {
  return () => ((seed = (seed * 16807 + 11) % 2147483647) / 2147483647);
}

export class Townsfolk {
  constructor(scene, world, perState = PER_STATE) {
    this.scene = scene;
    this.world = world;
    this.perState = perState;
    this.groups = new Map(); // state id -> people
  }

  _spawn(state) {
    const r = rng(state.x * 31 + state.z * 7 + 99);
    const people = [];
    const range = state.id === 'delhi' ? 120 : 90;
    const cx = state.id === 'delhi' ? -200 : state.x;
    const cz = state.id === 'delhi' ? 10 : state.z;
    for (let i = 0; i < this.perState + (state.id === 'delhi' && this.perState ? 2 : 0); i++) {
      const female = r() < 0.5;
      const a = new Avatar('', COLORS[Math.floor(r() * COLORS.length)], { style: female ? 'f' : 'm', skin: Math.floor(r() * 5) });
      a.label.visible = false;
      const home = { x: cx + (r() - 0.5) * range * 2, z: cz + (r() - 0.5) * range * 2 };
      a.group.position.set(home.x, 0, home.z);
      this.scene.add(a.group);
      people.push({ a, home, target: { ...home }, wait: r() * 4, speed: 1.2 + r() * 0.8, greetAt: 0, rand: r, state });
    }
    this.groups.set(state.id, people);
  }

  update(dt, now, pos) {
    for (const s of STATES) {
      const d = Math.hypot(pos.x - s.x, pos.z - s.z) - s.radius;
      const has = this.groups.has(s.id);
      if (d < SHOW && !has) this._spawn(s);
      else if (d > SHOW + 200 && has) {
        for (const p of this.groups.get(s.id)) p.a.dispose();
        this.groups.delete(s.id);
      }
    }
    for (const people of this.groups.values()) {
      for (const p of people) this._step(p, dt, now, pos);
    }
  }

  _step(p, dt, now, player) {
    const g = p.a.group;
    const dxp = player.x - g.position.x;
    const dzp = player.z - g.position.z;
    const dPlayer = Math.hypot(dxp, dzp);
    let anim = 'idle';
    if (dPlayer < 5) {
      // Stop, face the player and greet them every so often.
      g.rotation.y = Math.atan2(dxp, dzp);
      if (now > p.greetAt) {
        p.greetAt = now + 9000;
        p.waveUntil = now + 2000;
        const list = GREETINGS[p.state.id] || GREETINGS.default;
        p.a.showBubble(list[Math.floor(p.rand() * list.length)], now);
      }
      anim = now < (p.waveUntil || 0) ? 'wave' : 'idle';
    } else if (p.wait > 0) {
      p.wait -= dt;
    } else {
      const dx = p.target.x - g.position.x;
      const dz = p.target.z - g.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.6) {
        p.wait = 2 + p.rand() * 5;
        const range = 22;
        p.target = { x: p.home.x + (p.rand() - 0.5) * range * 2, z: p.home.z + (p.rand() - 0.5) * range * 2 };
      } else {
        const step = Math.min(d, p.speed * dt);
        const ox = g.position.x;
        const oz = g.position.z;
        g.position.x += (dx / d) * step;
        g.position.z += (dz / d) * step;
        this.world.resolve(g.position, 0.4);
        // Blocked by a wall or tree: pick a new place to walk to.
        if (Math.hypot(g.position.x - ox, g.position.z - oz) < step * 0.3) p.target = { ...p.home };
        g.rotation.y = Math.atan2(dx, dz);
        anim = 'walk';
      }
    }
    p.a.update(anim, dt, now, p.speed);
  }
}
