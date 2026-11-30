// Background life: auto-rickshaws on the ring road and wandering cows.
// Positions are computed from the clock, so every player sees them in the same place without network traffic.
import { createAutoRickshaw, createCow } from './models.js';

const RING = 470;
const SIDE = RING * 2;
const PERIMETER = SIDE * 4;

// Point on the ring road loop at distance s, travelling clockwise, with a lane offset.
function ringPoint(s, lane) {
  s = ((s % PERIMETER) + PERIMETER) % PERIMETER;
  const side = Math.floor(s / SIDE);
  const t = s - side * SIDE - RING;
  const r = RING - lane;
  switch (side) {
    case 0: return { x: t, z: -r, heading: Math.PI / 2 };       // north edge, heading east
    case 1: return { x: r, z: t, heading: 0 };                  // east edge, heading south
    case 2: return { x: -t, z: r, heading: -Math.PI / 2 };      // south edge, heading west
    default: return { x: -r, z: -t, heading: Math.PI };         // west edge, heading north
  }
}

export class Ambient {
  constructor(scene) {
    this.autos = [];
    for (let i = 0; i < 14; i++) {
      const mesh = createAutoRickshaw();
      scene.add(mesh);
      const reverse = i % 2 === 1;
      this.autos.push({ mesh, offset: (i / 14) * PERIMETER, speed: 11 + (i % 4) * 1.5, reverse });
    }
    this.cows = [];
    // [x, z, wander x, wander z]: on lawns, plazas and the middle of quiet roads.
    const spots = [[-150, 45, 12, 6], [60, -40, 12, 6], [200, 35, 12, 6], [0, 120, 4, 30], [0, -200, 4, 30],
      [0, 330, 4, 30], [45, -300, 25, 3], [-215, -30, 8, 5], [335, 350, 6, 4], [-330, 425, 3, 15]];
    spots.forEach(([x, z, ax, az], i) => {
      const mesh = createCow();
      scene.add(mesh);
      this.cows.push({ mesh, x, z, ax, az, phase: i * 1.7 });
    });
  }

  update(nowMs, dt) {
    const t = nowMs / 1000;
    for (const a of this.autos) {
      const dir = a.reverse ? -1 : 1;
      const p = ringPoint(a.offset + dir * t * a.speed, a.reverse ? -4 : 4);
      a.mesh.position.set(p.x, 0, p.z);
      a.mesh.rotation.y = p.heading + (a.reverse ? Math.PI : 0);
      for (const w of a.mesh.userData.wheels) w.rotation.x += (a.speed * dt) / 0.35;
    }
    for (const c of this.cows) {
      // Very slow wandering with long pauses, like real Delhi cows.
      const k = t * 0.02 + c.phase;
      const x = c.x + Math.sin(k) * c.ax;
      const z = c.z + Math.cos(k * 0.7) * c.az;
      const dx = Math.cos(k) * c.ax;
      const dz = -Math.sin(k * 0.7) * c.az * 0.7;
      c.mesh.position.set(x, 0, z);
      c.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }
}
