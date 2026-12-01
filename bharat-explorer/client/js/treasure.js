// Daily treasure coins: spinning gold coins hidden around every state. Only the ones near you are drawn.
import * as THREE from 'three';
import { COINS } from './shared/missions-data.js';
import { toon } from './style.js';

const SHOW = 160; // metres

export class Treasure {
  constructor(scene) {
    this.scene = scene;
    this.taken = new Set();
    this.shown = new Map(); // id -> group
    const face = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 28);
    face.rotateX(Math.PI / 2);
    this.coinGeo = face;
    this.coinMat = toon('#ffc93c', { emissive: '#ff9f1a', emissiveIntensity: 0.45 });
    this.rimMat = toon('#e0a020');
    this.rimGeo = new THREE.TorusGeometry(0.55, 0.06, 8, 28);
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#ffd54a', transparent: true, opacity: 0.35, depthWrite: false });
    this.glowGeo = new THREE.RingGeometry(0.9, 1.4, 28);
    this.time = 0;
    this._t = 0;
  }

  setTaken(ids) {
    this.taken = new Set(ids || []);
    for (const id of this.taken) this._remove(id);
  }

  take(id) {
    this.taken.add(id);
    const g = this.shown.get(id);
    const pos = g ? g.position.clone() : null;
    this._remove(id);
    return pos;
  }

  _remove(id) {
    const g = this.shown.get(id);
    if (!g) return;
    g.removeFromParent();
    this.shown.delete(id);
  }

  _make(c) {
    const g = new THREE.Group();
    g.position.set(c.x, 0, c.z);
    const coin = new THREE.Group();
    coin.add(new THREE.Mesh(this.coinGeo, this.coinMat), new THREE.Mesh(this.rimGeo, this.rimMat));
    coin.position.y = 1.2;
    const glow = new THREE.Mesh(this.glowGeo, this.glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.06;
    g.add(coin, glow);
    g.userData = { coin, glow, phase: (c.x + c.z) * 0.1 };
    this.scene.add(g);
    return g;
  }

  // Nearest untaken coin (for hints), or null.
  update(dt, pos) {
    this.time += dt;
    this._t -= dt;
    if (this._t <= 0) {
      this._t = 0.5;
      for (const c of COINS) {
        const near = Math.abs(c.x - pos.x) < SHOW && Math.abs(c.z - pos.z) < SHOW && !this.taken.has(c.id);
        if (near && !this.shown.has(c.id)) this.shown.set(c.id, this._make(c));
        else if (!near && this.shown.has(c.id)) this._remove(c.id);
      }
    }
    for (const g of this.shown.values()) {
      const { coin, glow, phase } = g.userData;
      coin.rotation.y += dt * 3;
      coin.position.y = 1.2 + Math.sin(this.time * 3 + phase) * 0.18;
      const s = 1 + Math.sin(this.time * 4 + phase) * 0.12;
      glow.scale.set(s, s, s);
    }
  }
}
