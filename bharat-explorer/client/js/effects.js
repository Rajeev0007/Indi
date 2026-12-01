// Feel-good feedback: synthesised sound effects, 3D sparkle bursts and tricolour confetti.
import * as THREE from 'three';

// ---------- Sound (no audio files needed) ----------
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('bharat.muted') === '1';
  }

  // Browsers only allow audio after a click or key press.
  unlock() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
  }

  toggle() {
    this.muted = !this.muted;
    localStorage.setItem('bharat.muted', this.muted ? '1' : '0');
    return this.muted;
  }

  _tone(freq, start, dur, type = 'sine', vol = 0.18) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + dur + 0.05);
  }

  play(name) {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const notes = {
      click: [[660, 0, 0.06, 'triangle', 0.08]],
      talk: [[520, 0, 0.08, 'triangle', 0.1], [780, 0.07, 0.1, 'triangle', 0.1]],
      pickup: [[880, 0, 0.12, 'sine'], [1320, 0.08, 0.18, 'sine']],
      coin: [[1046, 0, 0.1, 'square', 0.06], [1568, 0.07, 0.25, 'square', 0.06]],
      step: [[600, 0, 0.12, 'triangle'], [900, 0.1, 0.2, 'triangle']],
      complete: [[523, 0, 0.18], [659, 0.12, 0.18], [784, 0.24, 0.18], [1046, 0.36, 0.45]],
      fail: [[392, 0, 0.25, 'sawtooth', 0.07], [262, 0.2, 0.4, 'sawtooth', 0.07]],
      error: [[220, 0, 0.18, 'square', 0.06]],
      jump: [[420, 0, 0.09, 'sine', 0.08], [640, 0.04, 0.1, 'sine', 0.06]],
      land: [[160, 0, 0.08, 'triangle', 0.1]],
      shutter: [[1800, 0, 0.03, 'square', 0.05], [900, 0.04, 0.05, 'square', 0.05]],
    }[name];
    if (notes) for (const n of notes) this._tone(...n);
    if (name === 'pickup' || name === 'coin') buzz(15);
    if (name === 'complete') buzz([30, 60, 30, 60, 80]);
    if (name === 'error' || name === 'fail') buzz(60);
  }
}

// Short vibration on phones (ignored where unsupported).
export function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed */ }
}

// ---------- Dust puffs (landing, running, riding) ----------
export class Dust {
  constructor(scene) {
    this.scene = scene;
    this.geo = new THREE.IcosahedronGeometry(0.25, 0);
    this.puffs = [];
  }

  puff(x, z, count = 6) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#e8dcc4', transparent: true, opacity: 0.7, depthWrite: false });
      const m = new THREE.Mesh(this.geo, mat);
      const a = Math.random() * Math.PI * 2;
      m.position.set(x + Math.cos(a) * 0.3, 0.15, z + Math.sin(a) * 0.3);
      this.scene.add(m);
      this.puffs.push({ m, vx: Math.cos(a) * (1 + Math.random() * 2), vz: Math.sin(a) * (1 + Math.random() * 2), vy: 0.6 + Math.random(), age: 0, life: 0.6 + Math.random() * 0.3 });
    }
  }

  update(dt) {
    for (const p of this.puffs) {
      p.age += dt;
      p.m.position.x += p.vx * dt;
      p.m.position.z += p.vz * dt;
      p.m.position.y += p.vy * dt;
      p.vx *= 0.9; p.vz *= 0.9;
      const k = p.age / p.life;
      p.m.scale.setScalar(1 + k * 2.2);
      p.m.material.opacity = 0.7 * (1 - k);
    }
    for (const p of this.puffs.filter((q) => q.age >= q.life)) {
      p.m.removeFromParent();
      p.m.material.dispose();
    }
    this.puffs = this.puffs.filter((q) => q.age < q.life);
  }
}

// ---------- 3D sparkle bursts ----------
const SPARK_COLORS = ['#ffd700', '#ff9933', '#ffffff', '#7cfc00'];

export class Sparkles {
  constructor(scene) {
    this.scene = scene;
    this.bursts = [];
    this.geo = new THREE.OctahedronGeometry(0.12, 0);
    this.mats = SPARK_COLORS.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true }));
  }

  burst(x, y, z, count = 26) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const parts = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, this.mats[i % this.mats.length]);
      const a = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * 4;
      const out = 1.5 + Math.random() * 3;
      parts.push({ m, v: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out) });
      group.add(m);
    }
    this.scene.add(group);
    this.bursts.push({ group, parts, age: 0 });
  }

  update(dt) {
    for (const b of this.bursts) {
      b.age += dt;
      for (const p of b.parts) {
        p.v.y -= 9 * dt;
        p.m.position.addScaledVector(p.v, dt);
        p.m.rotation.x += dt * 8;
        p.m.rotation.y += dt * 6;
        const s = Math.max(0.01, 1 - b.age / 1.2);
        p.m.scale.set(s, s, s);
      }
    }
    for (const b of this.bursts.filter((x) => x.age > 1.2)) b.group.removeFromParent();
    this.bursts = this.bursts.filter((x) => x.age <= 1.2);
  }
}

// ---------- Confetti (2D overlay) ----------
export class Confetti {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pieces = [];
  }

  fire(count = 160) {
    const w = (this.canvas.width = window.innerWidth);
    this.canvas.height = window.innerHeight;
    const colors = ['#ff9933', '#ffffff', '#138808', '#ffd700', '#000080'];
    for (let i = 0; i < count; i++) {
      this.pieces.push({
        x: w / 2 + (Math.random() - 0.5) * w * 0.3,
        y: window.innerHeight * 0.35,
        vx: (Math.random() - 0.5) * 900,
        vy: -300 - Math.random() * 650,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        size: 6 + Math.random() * 6,
        color: colors[i % colors.length],
        life: 2.6 + Math.random(),
      });
    }
    this.canvas.hidden = false;
  }

  update(dt) {
    if (!this.pieces.length) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const p of this.pieces) {
      p.vy += 900 * dt;
      p.vx *= 0.99;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      p.life -= dt;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    this.pieces = this.pieces.filter((p) => p.life > 0 && p.y < this.canvas.height + 50);
    if (!this.pieces.length) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.canvas.hidden = true;
    }
  }
}
