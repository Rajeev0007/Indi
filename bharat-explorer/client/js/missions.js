// Client side of missions: dialog box, mission tracker, glowing pickups and target beacons.
// The server decides progress; this file only shows it.
import * as THREE from 'three';
import { MISSIONS, NPCS } from './shared/missions-data.js';

const $ = (id) => document.getElementById(id);

// ---------- 3D items ----------
const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
function itemModel(kind) {
  const g = new THREE.Group();
  const add = (geo, m, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh; };
  if (kind === 'scroll') {
    const roll = add(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 12), lam('#f3e5c0'));
    roll.rotation.z = Math.PI / 2;
    add(new THREE.TorusGeometry(0.19, 0.04, 6, 14), lam('#c0392b')).rotation.y = Math.PI / 2;
  } else if (kind === 'sack') {
    add(new THREE.SphereGeometry(0.42, 12, 10), lam('#a0703c')).scale.set(1, 1.15, 1);
    add(new THREE.CylinderGeometry(0.12, 0.2, 0.25, 8), lam('#8a5a2c'), 0, 0.52, 0);
    add(new THREE.SphereGeometry(0.18, 8, 6), lam('#2e7d32'), 0, 0.72, 0);
  } else if (kind === 'wheat') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = add(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 5), lam('#e1b84a'), Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
      s.rotation.set(Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15);
      add(new THREE.SphereGeometry(0.07, 6, 5), lam('#d4a017'), Math.cos(a) * 0.2, 0.62, Math.sin(a) * 0.2).scale.y = 1.8;
    }
    add(new THREE.TorusGeometry(0.15, 0.03, 6, 12), lam('#8a5a2c')).rotation.x = Math.PI / 2;
  } else if (kind === 'chest') {
    add(new THREE.BoxGeometry(0.9, 0.5, 0.6), lam('#7a4a22'));
    add(new THREE.BoxGeometry(0.92, 0.2, 0.62), lam('#d4af37'), 0, 0.3, 0);
    add(new THREE.OctahedronGeometry(0.22, 0), lam('#e0115f', { emissive: '#900030', emissiveIntensity: 0.6 }), 0, 0.75, 0);
  } else if (kind === 'diya') {
    add(new THREE.CylinderGeometry(0.32, 0.18, 0.18, 14), lam('#b5523a'));
    const flame = add(new THREE.ConeGeometry(0.08, 0.28, 8), lam('#ffd54a', { emissive: '#ff9900', emissiveIntensity: 1 }), 0, 0.22, 0);
    flame.scale.x = 0.8;
  } else if (kind === 'basket') {
    add(new THREE.CylinderGeometry(0.42, 0.32, 0.45, 12), lam('#b08350'));
    add(new THREE.TorusGeometry(0.42, 0.04, 6, 16), lam('#8a5a2c'), 0, 0.22, 0).rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam('#6ab04c'), 0, 0.2, 0);
    add(new THREE.TorusGeometry(0.36, 0.035, 6, 16, Math.PI), lam('#8a5a2c'), 0, 0.25, 0);
  } else if (kind === 'flower') {
    add(new THREE.SphereGeometry(0.14, 8, 6), lam('#f6d743'));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(new THREE.SphereGeometry(0.16, 8, 6), lam('#ff6fa8'), Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24).scale.y = 0.45;
    }
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 5), lam('#2e7d32'), 0, -0.32, 0);
  } else {
    // 'gem' and anything else: a glowing gem.
    add(new THREE.OctahedronGeometry(0.4, 0), lam('#ffd000', { emissive: '#ff9900', emissiveIntensity: 0.6 }));
  }
  return g;
}

// A tall glowing beam with a ring on the ground, visible from far away.
function beacon(color) {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.6, 60, 12, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = 30;
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  g.add(beam, ring);
  g.userData.ring = ring;
  return g;
}

function disposeTree(obj) {
  obj.removeFromParent();
  obj.traverse((o) => {
    if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); }
  });
}

export function formatClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class MissionClient {
  constructor({ scene, net, sound, sparkles, confetti, ui, npcs, onCoins }) {
    Object.assign(this, { scene, net, sound, sparkles, confetti, ui, npcs, onCoins });
    this.active = null; // { id, step, got: Set, deadline }
    this.done = new Set();
    this.objects = []; // 3D items/beacons for the current step
    this.dialog = null;
    this.time = 0;
    $('dialog-primary').addEventListener('click', () => this._primary());
    $('dialog-secondary').addEventListener('click', () => this._secondary());
    $('dialog-text').addEventListener('click', () => this._skipTyping());
    $('dialog-close').addEventListener('click', () => { this.sound.play('click'); this.closeDialog(); });
    $('mission-abandon').addEventListener('click', () => this.abandon());
  }

  setDone(list) {
    this.done = new Set(list);
  }

  isActive() {
    return Boolean(this.active);
  }

  markerStateFor(npc) {
    if (this.active?.id === npc.mission) {
      const step = MISSIONS[npc.mission].steps[this.active.step];
      return step.type === 'return' ? 'turnin' : 'active';
    }
    return this.done.has(npc.mission) ? 'replay' : 'available';
  }

  // The point the player should head to now (for the minimap and the arrow).
  target() {
    if (!this.active) return null;
    const def = MISSIONS[this.active.id];
    const step = def.steps[this.active.step];
    if (step.type === 'goto') return step;
    if (step.type === 'return') return NPCS.find((n) => n.id === def.npc);
    // Collect: the nearest remaining item is chosen in update().
    return this._nearestItem || null;
  }

  talk(npc) {
    this.sound.play('talk');
    this.net.send({ t: 'talk', npc: npc.id });
  }

  abandon() {
    if (this.active) this.net.send({ t: 'mission_abandon' });
  }

  handle(msg, now) {
    switch (msg.t) {
      case 'dialog': {
        const def = MISSIONS[msg.mission];
        const npc = NPCS.find((n) => n.id === msg.npc);
        this.npcs.greet(npc.id, now);
        if (msg.status === 'offer') {
          this._openDialog(npc, def.intro, { primary: `Accept mission · ₹${def.reward}`, secondary: 'Maybe later', onPrimary: () => this._accept(msg.mission) });
        } else if (msg.status === 'replay') {
          this._openDialog(npc, [def.after, `Want to do "${def.title}" again? I can pay ₹${Math.floor(def.reward / 2)} this time.`], { primary: 'Play again', secondary: 'Bye!', onPrimary: () => this._accept(msg.mission) });
        } else if (msg.status === 'active') {
          const step = def.steps[this.active?.step ?? 0];
          this._openDialog(npc, [`You can do it! Next: ${step.label}.`], { primary: 'On my way!', secondary: 'Give up mission', onSecondary: () => this.abandon() });
        } else {
          this._openDialog(npc, ['Finish the mission you are already on first, then come and see me.'], { primary: 'OK' });
        }
        return true;
      }
      case 'mission_state': {
        const isNew = !this.active || this.active.id !== msg.id;
        const stepChanged = !isNew && this.active.step !== msg.step;
        this.active = { id: msg.id, step: msg.step, got: new Set(msg.got), deadline: msg.timeLeft ? now + msg.timeLeft : 0 };
        const def = MISSIONS[msg.id];
        if (isNew) {
          this.ui.toast(`📜 Mission started: ${def.title}`, true);
          this.sound.play('step');
        } else if (stepChanged) {
          this.sound.play('step');
          this.ui.toast(`✅ Done! Next: ${def.steps[msg.step].label}`);
          const prev = def.steps[msg.step - 1];
          if (prev?.type === 'goto') this.sparkles.burst(prev.x, 1.5, prev.z, 40);
        }
        this._buildStep();
        this._renderTracker(now);
        return true;
      }
      case 'mission_pickup': {
        if (!this.active || this.active.id !== msg.id) return true;
        this.active.got.add(msg.i);
        const obj = this.objects.find((o) => o.userData.index === msg.i);
        if (obj) {
          this.sparkles.burst(obj.position.x, 1.2, obj.position.z);
          disposeTree(obj);
          this.objects = this.objects.filter((o) => o !== obj);
        }
        this.sound.play('pickup');
        this.ui.toast(`✨ ${msg.count} / ${msg.total}`);
        this._renderTracker(now);
        return true;
      }
      case 'mission_complete': {
        const def = MISSIONS[msg.id];
        const npc = NPCS.find((n) => n.id === def.npc);
        this._clearStep();
        this.active = null;
        this.done.add(msg.id);
        this._renderTracker(now);
        this.npcs.greet(npc.id, now);
        this.sound.play('complete');
        this.confetti.fire();
        this.sparkles.burst(npc.x, 2, npc.z, 60);
        this.onCoins(msg.coins, msg.reward, `Mission complete: ${def.title}`);
        this._openDialog(npc, [def.done], { primary: `Dhanyavaad! (+₹${msg.reward})` });
        this.ui.toast(`🎉 Mission complete: ${def.title}`, true);
        return true;
      }
      case 'mission_failed':
      case 'mission_ended': {
        this._clearStep();
        this.active = null;
        this._renderTracker(now);
        this.sound.play(msg.t === 'mission_failed' ? 'fail' : 'click');
        this.ui.toast(msg.t === 'mission_failed' ? `⌛ Mission failed: ${msg.reason} Talk to them to try again.` : msg.reason, true);
        return true;
      }
      default:
        return false;
    }
  }

  _accept(id) {
    this.net.send({ t: 'mission_accept', id });
    this.closeDialog();
  }

  // ---------- Dialog ----------
  _openDialog(npc, pages, opts) {
    this.dialog = { npc, pages, page: 0, opts, shown: 0, full: '' };
    $('dialog-name').textContent = `${npc.name} · ${npc.role}`;
    $('dialog').hidden = false;
    document.body.classList.add('dialog-open');
    $('dialog').classList.remove('pop');
    void $('dialog').offsetWidth; // restart the pop-in animation
    $('dialog').classList.add('pop');
    this._showPage();
  }

  _showPage() {
    const d = this.dialog;
    d.full = d.pages[d.page];
    d.shown = 0;
    const last = d.page === d.pages.length - 1;
    $('dialog-primary').textContent = last ? d.opts.primary : 'Next ▸';
    $('dialog-secondary').hidden = !last || !d.opts.secondary;
    if (d.opts.secondary) $('dialog-secondary').textContent = d.opts.secondary;
    $('dialog-text').textContent = '';
  }

  _skipTyping() {
    if (!this.dialog) return false;
    if (this.dialog.shown < this.dialog.full.length) {
      this.dialog.shown = this.dialog.full.length;
      $('dialog-text').textContent = this.dialog.full;
      return true;
    }
    return false;
  }

  _primary() {
    const d = this.dialog;
    if (!d) return;
    this.sound.play('click');
    if (this._skipTyping()) return;
    if (d.page < d.pages.length - 1) {
      d.page++;
      this._showPage();
      return;
    }
    const fn = d.opts.onPrimary;
    this.closeDialog();
    if (fn) fn();
  }

  _secondary() {
    const fn = this.dialog?.opts.onSecondary;
    this.sound.play('click');
    this.closeDialog();
    if (fn) fn();
  }

  isDialogOpen() {
    return Boolean(this.dialog);
  }

  // Keyboard: E / Enter / Space = main button, Escape = close.
  dialogKey(key) {
    if (!this.dialog) return false;
    if (key === 'Escape') { this.closeDialog(); return true; }
    if (key === 'KeyE' || key === 'Enter' || key === 'Space') { this._primary(); return true; }
    return false;
  }

  closeDialog() {
    this.dialog = null;
    $('dialog').hidden = true;
    document.body.classList.remove('dialog-open');
  }

  // ---------- 3D objects for the current step ----------
  _clearStep() {
    for (const o of this.objects) disposeTree(o);
    this.objects = [];
    this._nearestItem = null;
  }

  _buildStep() {
    this._clearStep();
    const def = MISSIONS[this.active.id];
    const step = def.steps[this.active.step];
    if (step.type === 'collect') {
      step.points.forEach((pt, i) => {
        if (this.active.got.has(i)) return;
        const g = new THREE.Group();
        g.position.set(pt.x, 0, pt.z);
        const item = itemModel(step.item);
        item.position.y = 1.1;
        g.add(item, beacon('#ffd000'));
        g.userData = { index: i, item, phase: i * 1.3 };
        this.scene.add(g);
        this.objects.push(g);
      });
    } else {
      const pt = step.type === 'return' ? NPCS.find((n) => n.id === def.npc) : step;
      const g = new THREE.Group();
      g.position.set(pt.x, 0, pt.z);
      g.add(beacon(step.type === 'return' ? '#3ccf4e' : '#ff9933'));
      if (step.item) {
        const item = itemModel(step.item);
        item.position.y = 1.1;
        g.add(item);
        g.userData.item = item;
      }
      g.userData.phase = 0;
      this.scene.add(g);
      this.objects.push(g);
    }
  }

  // ---------- Per frame ----------
  update(dt, now, playerPos, camYaw) {
    this.time += dt;
    // Typewriter effect.
    if (this.dialog && this.dialog.shown < this.dialog.full.length) {
      this.dialog.shown = Math.min(this.dialog.full.length, this.dialog.shown + dt * 55);
      $('dialog-text').textContent = this.dialog.full.slice(0, Math.floor(this.dialog.shown));
    }
    // Close the dialog if the player walks away.
    if (this.dialog && Math.hypot(playerPos.x - this.dialog.npc.x, playerPos.z - this.dialog.npc.z) > 14) this.closeDialog();

    let nearest = null;
    let best = Infinity;
    for (const o of this.objects) {
      const item = o.userData.item;
      if (item) {
        item.position.y = 1.1 + Math.sin(this.time * 2.5 + o.userData.phase) * 0.25;
        item.rotation.y += dt * 1.8;
      }
      const ring = o.children.find((c) => c.userData.ring)?.userData.ring;
      if (ring) {
        const s = 1 + Math.sin(this.time * 3) * 0.12;
        ring.scale.set(s, s, s);
      }
      if (o.userData.index !== undefined) {
        const d = Math.hypot(playerPos.x - o.position.x, playerPos.z - o.position.z);
        if (d < best) { best = d; nearest = { x: o.position.x, z: o.position.z }; }
      }
    }
    this._nearestItem = nearest;
    this._renderTracker(now, playerPos, camYaw);
  }

  _renderTracker(now, playerPos, camYaw) {
    const box = $('mission-tracker');
    if (!this.active) { box.hidden = true; return; }
    box.hidden = false;
    const def = MISSIONS[this.active.id];
    const step = def.steps[this.active.step];
    $('mission-title').textContent = def.title;
    let label = step.label;
    if (step.type === 'collect') label += ` (${this.active.got.size}/${step.points.length})`;
    $('mission-objective').textContent = label;
    $('mission-steps').textContent = `Step ${this.active.step + 1} of ${def.steps.length}`;
    const timer = $('mission-timer');
    if (this.active.deadline) {
      const left = this.active.deadline - now;
      timer.hidden = false;
      timer.textContent = `⏱ ${formatClock(left)}`;
      timer.classList.toggle('urgent', left < 30000);
    } else {
      timer.hidden = true;
    }
    const t = this.target();
    if (t && playerPos) {
      const dx = t.x - playerPos.x;
      const dz = t.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      // 0° = straight ahead on screen, positive = turn right.
      const forward = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      const rel = -(Math.atan2(dx, dz) - forward);
      $('mission-arrow').style.transform = `rotate(${rel}rad)`;
      $('mission-distance').textContent = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1)} km`;
    }
  }
}
