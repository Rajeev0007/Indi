// Player avatar (character + auto-rickshaw), cow and text labels.
import * as THREE from 'three';
import { toon } from './style.js';
import { createCharacter, poseFor, applyPose, applyAccessories, AUTO_PAINTS } from './character.js';

const mat = (color, extra = {}) => toon(color, extra);

const BLACK = mat('#111111');

function box(w, h, d, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  return m;
}

export function createAutoRickshaw() {
  const g = new THREE.Group();
  const green = mat('#1f8a3b');
  const yellow = mat('#f5c518');
  const lower = box(1.5, 0.8, 2.4, green);
  lower.position.set(0, 0.75, -0.1);
  const nose = box(1.0, 0.9, 0.5, green);
  nose.position.set(0, 0.85, 1.25);
  const canopy = box(1.6, 0.12, 2.3, yellow);
  canopy.position.set(0, 2.15, -0.1);
  const pillarF = box(1.4, 1.0, 0.08, yellow);
  pillarF.position.set(0, 1.6, 1.0);
  pillarF.material = toon('#9fd3ff', { transparent: true, opacity: 0.45 });
  const back = box(1.6, 1.3, 0.1, yellow);
  back.position.set(0, 1.5, -1.25);
  const light = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    toon('#fff6c2', { emissive: '#fff2a0', emissiveIntensity: 0.6 }),
  );
  light.position.set(0, 1.05, 1.52);
  g.add(lower, nose, canopy, pillarF, back, light);

  const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [x, z] of [[0, 1.2], [-0.8, -0.85], [0.8, -0.85]]) {
    const w = new THREE.Mesh(wheelGeo, BLACK);
    w.position.set(x, 0.35, z);
    g.add(w);
    wheels.push(w);
  }
  g.userData.wheels = wheels;
  g.userData.paint = { body: green, top: yellow };
  return g;
}

export function createCow() {
  const g = new THREE.Group();
  const white = mat('#ece6da');
  const torso = box(0.9, 0.8, 1.8, white);
  torso.position.y = 1.1;
  const hump = box(0.5, 0.3, 0.4, white);
  hump.position.set(0, 1.6, 0.55);
  const head = box(0.45, 0.5, 0.6, white);
  head.position.set(0, 1.35, 1.15);
  const hornGeo = new THREE.ConeGeometry(0.06, 0.35, 5);
  const hornL = new THREE.Mesh(hornGeo, mat('#5a4632'));
  hornL.position.set(-0.17, 1.72, 1.1);
  hornL.rotation.z = 0.4;
  const hornR = hornL.clone();
  hornR.position.x = 0.17;
  hornR.rotation.z = -0.4;
  g.add(torso, hump, head, hornL, hornR);
  for (const [x, z] of [[-0.3, 0.7], [0.3, 0.7], [-0.3, -0.7], [0.3, -0.7]]) {
    const leg = box(0.18, 0.75, 0.18, white);
    leg.position.set(x, 0.37, z);
    g.add(leg);
  }
  return g;
}

// screen: size in screen units (keeps the same size at any distance) instead of metres.
export function makeTextSprite(text, { bg = 'rgba(10,18,48,0.65)', color = '#ffffff', size = 28, scale = 0.012, screen = 0 } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `600 ${size}px system-ui, sans-serif`;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 24;
  const height = size + 18;
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.fillStyle = bg;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(0, 0, width, height, 12);
  else ctx.rect(0, 0, width, height); // older browsers
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, sizeAttenuation: !screen }));
  if (screen) sprite.scale.set((width / height) * screen, screen, 1);
  else sprite.scale.set(width * scale, height * scale, 1);
  return sprite;
}

function disposeSprite(sprite) {
  sprite.material.map.dispose();
  sprite.material.dispose();
}

// A player in the world: character + optional auto-rickshaw + name label + chat bubble.
export class Avatar {
  // looks: { style: 'm' | 'f', skin: 0-4 }
  constructor(name, color, looks = {}) {
    this.group = new THREE.Group();
    this.character = createCharacter(color, looks);
    this.parts = this.character.userData.parts;
    this.auto = createAutoRickshaw();
    this.auto.visible = false;
    this.setEquipped(looks.equipped || {});
    this.group.add(this.character, this.auto);
    this.label = makeTextSprite(name, { size: 30, screen: 0.034 });
    this.label.position.y = 2.15;
    this.group.add(this.label);
    this.bubble = null;
    this.bubbleUntil = 0;
    this.mode = 'w';
    this.time = Math.random() * 10;
  }

  // Shop items: head/face/neck accessories and the auto-rickshaw paint.
  setEquipped(equipped) {
    applyAccessories(this.character, equipped);
    const paint = AUTO_PAINTS[equipped.paint] || AUTO_PAINTS.default;
    this.auto.userData.paint.body.color.set(paint.body);
    this.auto.userData.paint.top.color.set(paint.top);
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    const riding = mode === 'r';
    this.auto.visible = riding;
    // Seated on the driver's seat (about 1.2 m up) behind the handlebar.
    this.character.position.set(0, riding ? 0.35 : 0, riding ? 0.3 : 0);
    this.label.position.y = riding ? 2.75 : 2.15;
  }

  showBubble(text, now) {
    if (this.bubble) {
      this.group.remove(this.bubble);
      disposeSprite(this.bubble);
    }
    const short = text.length > 40 ? text.slice(0, 39) + '…' : text;
    this.bubble = makeTextSprite(short, { bg: 'rgba(255,255,255,0.94)', color: '#111', size: 28, screen: 0.036 });
    this.bubble.position.y = this.label.position.y + 0.45;
    this.group.add(this.bubble);
    this.bubbleUntil = now + 6000;
  }

  update(anim, dt, now, speed = 0) {
    this.time += dt;
    const riding = this.mode === 'r';
    if (riding) for (const w of this.auto.userData.wheels) w.rotation.x += (speed * dt) / 0.35;
    applyPose(this.parts, poseFor(anim, this.time, riding), Math.min(1, dt * (anim === 'jump' ? 18 : 12)));
    // Squash on landing (+1) and stretch on take-off (-1), springing back to normal.
    this.squash = (this.squash || 0) * Math.max(0, 1 - dt * 7);
    const sq = this.squash;
    this.character.scale.set(1 + sq * 0.12, 1 - sq * 0.16, 1 + sq * 0.12);

    if (this.bubble && now > this.bubbleUntil) {
      this.group.remove(this.bubble);
      disposeSprite(this.bubble);
      this.bubble = null;
    }
  }

  dispose() {
    this.group.removeFromParent();
    disposeSprite(this.label);
    if (this.bubble) disposeSprite(this.bubble);
    // Geometries are per-avatar; materials are shared and stay cached.
    this.group.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
  }
}
