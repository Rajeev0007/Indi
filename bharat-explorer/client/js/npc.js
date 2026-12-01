// Mission-giver characters: they turn to face you, wave when you come close, bow when you talk,
// and show a bouncing marker: ! = new mission, … = in progress, ? = come back to finish, ★ = done.
import { Avatar, makeTextSprite } from './models.js';
import { NPCS, NPC_TALK_RADIUS } from './shared/missions-data.js';

const MARKERS = {
  available: { text: '!', bg: 'rgba(255,208,0,0.95)', color: '#1a1a1a' },
  replay: { text: '★', bg: 'rgba(255,208,0,0.75)', color: '#1a1a1a' },
  active: { text: '…', bg: 'rgba(200,200,200,0.9)', color: '#1a1a1a' },
  turnin: { text: '?', bg: 'rgba(60,207,78,0.95)', color: '#ffffff' },
};

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Npcs {
  constructor(scene) {
    this.list = NPCS.map((def) => {
      const avatar = new Avatar(`${def.name} · ${def.role}`, def.looks.color, def.looks);
      avatar.group.position.set(def.x, 0, def.z);
      // Face the arrival point (south) by default.
      avatar.group.rotation.y = 0;
      scene.add(avatar.group);
      return { def, avatar, near: false, waveUntil: 0, talkUntil: 0, marker: null, markerState: null };
    });
    this.time = 0;
  }

  // Makes an NPC bow (namaste) for a few seconds, e.g. when a dialog opens.
  greet(npcId, now) {
    const n = this.list.find((x) => x.def.id === npcId);
    if (n) n.talkUntil = now + 3000;
  }

  // Nearest NPC within talking range, or null.
  nearest(pos) {
    let best = null;
    let bestD = NPC_TALK_RADIUS;
    for (const n of this.list) {
      const d = Math.hypot(pos.x - n.def.x, pos.z - n.def.z);
      if (d < bestD) { bestD = d; best = n.def; }
    }
    return best;
  }

  // markerStateFor(npcDef) -> 'available' | 'replay' | 'active' | 'turnin'
  update(dt, now, playerPos, markerStateFor) {
    this.time += dt;
    for (const n of this.list) {
      const g = n.avatar.group;
      const dx = playerPos.x - n.def.x;
      const dz = playerPos.z - n.def.z;
      const d = Math.hypot(dx, dz);
      // Skip far-away NPCs entirely (other states).
      g.visible = d < 900;
      if (!g.visible) continue;
      const near = d < 12;
      if (near && !n.near) n.waveUntil = now + 2200;
      n.near = near;
      g.rotation.y = lerpAngle(g.rotation.y, near ? Math.atan2(dx, dz) : 0, Math.min(1, dt * 5));
      const anim = now < n.talkUntil ? 'namaste' : now < n.waveUntil ? 'wave' : 'idle';
      n.avatar.update(anim, dt, now);

      const state = markerStateFor(n.def);
      if (state !== n.markerState) {
        if (n.marker) {
          n.marker.removeFromParent();
          n.marker.material.map.dispose();
          n.marker.material.dispose();
        }
        const m = MARKERS[state];
        n.marker = makeTextSprite(m.text, { bg: m.bg, color: m.color, size: 56, screen: 0.05 });
        g.add(n.marker);
        n.markerState = state;
      }
      n.marker.position.y = 2.75 + Math.sin(this.time * 3 + n.def.x) * 0.12;
      // Name tags only for people close by, to keep the screen tidy.
      n.avatar.label.visible = d < 40;
    }
  }
}
