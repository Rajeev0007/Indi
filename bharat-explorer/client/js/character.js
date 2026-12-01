// Built-in human character: smooth body with joints (hips, knees, shoulders, elbows), a face,
// and Indian outfits. Two styles: 'm' (kurta-pajama) and 'f' (anarkali kurti with dupatta).
import * as THREE from 'three';
import { toon, addOutline } from './style.js';

export const SKIN_TONES = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'];
export const STYLES = ['m', 'f'];
// Hip height so the feet touch the ground: knee drop (0.34 + 0.6*0.075) + foot drop (0.34 + 1.3*0.06 + 0.03) + half the shoe.
export const HIP_HEIGHT = 0.865;

const cache = new Map();
function mat(color, roughness = 0.85) {
  const key = color + roughness;
  if (!cache.has(key)) cache.set(key, toon(color));
  return cache.get(key);
}

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Smooth body shape made by spinning a profile of [radius, height] points.
function lathe(profile, material, depth = 0.72) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const m = mesh(new THREE.LatheGeometry(pts, 20), material);
  m.scale.z = depth;
  return m;
}

// A two-part limb: upper segment from the pivot, a joint, and a lower segment.
function limb({ upperLen, lowerLen, upperR, lowerR, upperMat, lowerMat, end }) {
  const pivot = new THREE.Group();
  pivot.add(mesh(new THREE.CapsuleGeometry(upperR, upperLen, 4, 10), upperMat, 0, -upperLen / 2 - upperR * 0.3, 0));
  const joint = new THREE.Group();
  joint.position.y = -upperLen - upperR * 0.6;
  pivot.add(joint);
  joint.add(mesh(new THREE.CapsuleGeometry(lowerR, lowerLen, 4, 10), lowerMat, 0, -lowerLen / 2 - lowerR * 0.3, 0));
  if (end) {
    end.position.y += -lowerLen - lowerR * 1.3 - 0.03;
    joint.add(end);
  }
  return { pivot, joint };
}

export function createCharacter(color, { style = 'm', skin = 2 } = {}) {
  const female = style === 'f';
  const skinMat = mat(SKIN_TONES[skin] || SKIN_TONES[2], 0.7);
  const outfit = mat(color, 0.9);
  const trim = mat(female ? '#f5d76e' : '#f3efe4', 0.6);
  const bottoms = mat(female ? '#f3efe4' : '#f4f1e8', 0.9);
  const hairMat = mat('#16110d', 0.5);
  const shoeMat = mat(female ? '#b8862f' : '#6b4226', 0.6);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Legs: hip -> knee -> foot (mojari shoes).
  const legs = [-1, 1].map((s) => {
    const foot = mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8), shoeMat, 0, 0, 0.05);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.1, 1, 0.75);
    const l = limb({ upperLen: 0.34, lowerLen: 0.34, upperR: 0.075, lowerR: 0.06, upperMat: bottoms, lowerMat: bottoms, end: foot });
    l.pivot.position.set(s * 0.095, HIP_HEIGHT, 0);
    body.add(l.pivot);
    return l;
  });

  // Torso and long kurta / flared anarkali.
  const torsoProfile = female
    ? [[0.001, 0.48], [0.34, 0.48], [0.27, 0.7], [0.17, 0.98], [0.15, 1.05], [0.18, 1.22], [0.185, 1.33], [0.15, 1.43], [0.06, 1.47], [0.001, 1.47]]
    : [[0.001, 0.58], [0.24, 0.58], [0.22, 0.8], [0.19, 1.0], [0.2, 1.22], [0.215, 1.36], [0.17, 1.45], [0.06, 1.49], [0.001, 1.49]];
  body.add(lathe(torsoProfile, outfit));
  // Embroidered neckline and hem.
  const neck = mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), trim, 0, 1.455, 0.01);
  neck.rotation.x = Math.PI / 2;
  body.add(neck);
  const hem = mesh(new THREE.TorusGeometry(female ? 0.335 : 0.235, 0.012, 6, 28), trim, 0, female ? 0.49 : 0.59, 0);
  hem.rotation.x = Math.PI / 2;
  hem.scale.y = 0.72;
  body.add(hem);
  if (!female) {
    // Kurta placket with buttons.
    body.add(mesh(new THREE.BoxGeometry(0.035, 0.22, 0.01), trim, 0, 1.32, 0.15));
  } else {
    // Dupatta draped over the shoulders.
    const dupatta = mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 20, Math.PI), mat('#f5d76e', 0.8), 0, 1.36, 0.02);
    dupatta.rotation.set(0.35, 0, Math.PI);
    dupatta.scale.z = 0.7;
    body.add(dupatta);
  }

  // Neck and head. The head is drawn a little larger than life for a friendly, stylised look.
  body.add(mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.12, 10), skinMat, 0, 1.53, 0));
  const head = new THREE.Group();
  head.position.y = 1.72;
  head.scale.setScalar(1.38);
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.11, 24, 18), skinMat);
  skull.scale.set(0.92, 1.04, 0.96);
  head.add(skull);
  // Jaw: a softer, slightly narrower chin.
  const jaw = mesh(new THREE.SphereGeometry(0.085, 16, 12), skinMat, 0, -0.045, 0.012);
  jaw.scale.set(0.95, 0.8, 0.95);
  head.add(jaw);
  const white = mat('#ffffff', 0.4);
  const iris = mat(female ? '#3b2314' : '#2b1a10', 0.3);
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blush = new THREE.MeshBasicMaterial({ color: '#ff8a80', transparent: true, opacity: 0.35, depthWrite: false });
  const lash = mat('#120c09');
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.024, 14, 10), white, s * 0.04, 0.008, 0.083);
    eye.scale.set(1, 1.15, 0.6);
    head.add(eye);
    const pupil = mesh(new THREE.SphereGeometry(0.0145, 12, 10), iris, s * 0.04, 0.004, 0.096);
    pupil.scale.set(1, 1.2, 0.5);
    head.add(pupil);
    head.add(mesh(new THREE.SphereGeometry(0.0045, 6, 4), shine, s * 0.04 + 0.006, 0.013, 0.1)); // eye highlight
    const lid = mesh(new THREE.BoxGeometry(0.05, 0.007, 0.012), lash, s * 0.04, 0.034, 0.093);
    lid.rotation.z = s * -0.08;
    head.add(lid);
    if (female) {
      const flick = mesh(new THREE.BoxGeometry(0.014, 0.005, 0.01), lash, s * 0.066, 0.036, 0.088);
      flick.rotation.z = s * 0.5;
      head.add(flick);
    }
    const brow = mesh(new THREE.BoxGeometry(0.04, 0.009, 0.01), hairMat, s * 0.04, 0.056, 0.098);
    brow.rotation.z = s * -0.15;
    head.add(brow);
    const cheek = mesh(new THREE.CircleGeometry(0.018, 12), blush, s * 0.062, -0.026, 0.094);
    cheek.rotation.y = s * 0.5;
    head.add(cheek);
    head.add(mesh(new THREE.SphereGeometry(0.022, 8, 6), skinMat, s * 0.1, 0.0, 0)); // ears
  }
  const nose = mesh(new THREE.SphereGeometry(0.013, 8, 6), skinMat, 0, -0.018, 0.105);
  nose.scale.set(0.9, 1.1, 1);
  head.add(nose);
  // Smile.
  const smile = mesh(new THREE.TorusGeometry(0.02, 0.0045, 6, 12, Math.PI), mat(female ? '#b0414a' : '#7a3434'), 0, -0.047, 0.098);
  smile.rotation.z = Math.PI;
  head.add(smile);

  // Hair.
  const hairCap = mesh(new THREE.SphereGeometry(0.12, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat, 0, 0.014, -0.01);
  hairCap.scale.set(0.95, 1.08, 1.02);
  head.add(hairCap);
  const back = mesh(new THREE.SphereGeometry(0.115, 16, 12), hairMat, 0, female ? -0.02 : 0.005, -0.03);
  back.scale.set(0.97, female ? 1.08 : 0.88, 0.9);
  head.add(back);
  if (female) {
    head.add(mesh(new THREE.SphereGeometry(0.009, 8, 6), mat('#c0392b', 0.4), 0, 0.044, 0.108)); // bindi
    // Middle parting with two soft side sweeps.
    for (const s of [-1, 1]) {
      const sweep = mesh(new THREE.SphereGeometry(0.06, 12, 8), hairMat, s * 0.06, 0.07, 0.05);
      sweep.scale.set(1.1, 0.55, 0.9);
      sweep.rotation.z = s * 0.4;
      head.add(sweep);
    }
    const bun = mesh(new THREE.SphereGeometry(0.05, 12, 10), hairMat, 0, -0.03, -0.12);
    head.add(bun);
    const braid = mesh(new THREE.CapsuleGeometry(0.032, 0.36, 4, 8), hairMat, 0, -0.27, -0.12);
    braid.rotation.x = 0.1;
    head.add(braid);
    const flowers = mat('#fff8e1');
    for (let i = 0; i < 5; i++) {
      const a = -0.9 + i * 0.45;
      head.add(mesh(new THREE.SphereGeometry(0.012, 6, 4), flowers, Math.sin(a) * 0.055, -0.03 + Math.cos(a) * 0.04, -0.15));
    }
    for (const s of [-1, 1]) {
      const ring = mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), mat('#d4af37'), s * 0.102, -0.038, 0.01);
      ring.rotation.y = Math.PI / 2;
      head.add(ring);
    }
  } else {
    // Side-swept quiff at the front.
    for (const [x, y, z, r, rz] of [[-0.045, 0.1, 0.06, 0.05, 0.5], [0.0, 0.115, 0.055, 0.055, 0.1], [0.045, 0.105, 0.045, 0.045, -0.4]]) {
      const tuft = mesh(new THREE.SphereGeometry(r, 10, 8), hairMat, x, y, z);
      tuft.scale.set(1.2, 0.7, 1);
      tuft.rotation.z = rz;
      head.add(tuft);
    }
    for (const s of [-1, 1]) {
      const side = mesh(new THREE.BoxGeometry(0.02, 0.06, 0.06), hairMat, s * 0.108, 0.03, -0.01);
      head.add(side);
    }
  }

  // Arms: shoulder -> elbow -> hand, in full kurta sleeves (women: three-quarter sleeves).
  const arms = [-1, 1].map((s) => {
    const hand = mesh(new THREE.SphereGeometry(0.05, 10, 8), skinMat);
    hand.scale.set(0.8, 1.1, 0.6);
    const l = limb({ upperLen: 0.22, lowerLen: 0.2, upperR: 0.05, lowerR: 0.042, upperMat: outfit, lowerMat: female ? skinMat : outfit, end: hand });
    l.pivot.position.set(s * 0.215, 1.4, 0);
    l.pivot.rotation.z = s * 0.08;
    body.add(l.pivot);
    if (female) {
      const bangle = mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12), mat('#d4af37', 0.3), 0, -0.17, 0);
      bangle.rotation.x = Math.PI / 2;
      l.joint.add(bangle);
    }
    return l;
  });

  addOutline(root, 0.012);
  root.userData.parts = {
    body, head,
    legL: legs[0].pivot, legR: legs[1].pivot, kneeL: legs[0].joint, kneeR: legs[1].joint,
    armL: arms[0].pivot, armR: arms[1].pivot, elbowL: arms[0].joint, elbowR: arms[1].joint,
  };
  return root;
}

// Target joint angles for each animation at time t. Missing values mean 0.
export function poseFor(anim, t, riding) {
  const p = {};
  if (riding) {
    p.legL = p.legR = -1.45;
    p.kneeL = p.kneeR = 1.45;
    p.armL = p.armR = -0.75;
    p.elbowL = p.elbowR = -0.5;
    return p;
  }
  switch (anim) {
    case 'walk':
    case 'run': {
      const run = anim === 'run';
      const s = Math.sin(t * (run ? 11 : 7.5));
      const amp = run ? 0.85 : 0.5;
      p.legL = s * amp;
      p.legR = -s * amp;
      p.kneeL = Math.max(0, -s) * amp * 1.4 + 0.05;
      p.kneeR = Math.max(0, s) * amp * 1.4 + 0.05;
      p.armL = -s * amp * 0.7;
      p.armR = s * amp * 0.7;
      p.elbowL = p.elbowR = run ? -1.2 : -0.25;
      p.bodyX = run ? 0.12 : 0.03;
      p.bob = Math.abs(Math.cos(t * (run ? 11 : 7.5))) * (run ? 0.05 : 0.025);
      break;
    }
    case 'jump':
      p.armLz = -2.2;
      p.armRz = 2.2;
      p.elbowL = p.elbowR = -0.4;
      p.legL = -0.6;
      p.legR = 0.2;
      p.kneeL = 1.1;
      p.kneeR = 0.6;
      break;
    case 'namaste':
      p.armL = p.armR = -0.55;
      p.armLz = 0.35;
      p.armRz = -0.35;
      p.elbowL = p.elbowR = -1.75;
      p.headX = 0.25;
      p.bodyX = 0.12;
      break;
    case 'wave':
      p.armRz = 2.5;
      p.elbowR = -0.6 + Math.sin(t * 9) * 0.4;
      p.headY = 0.15;
      break;
    case 'dance': {
      const s = Math.sin(t * 6);
      p.armLz = -2.3 + s * 0.3;
      p.armRz = 2.3 + s * 0.3;
      p.elbowL = p.elbowR = -0.7;
      p.legL = s * 0.25;
      p.legR = -s * 0.25;
      p.kneeL = p.kneeR = 0.25;
      p.bodyY = s * 0.5;
      p.bob = Math.abs(s) * 0.06;
      break;
    }
    default: {
      // Idle: gentle breathing.
      p.bob = Math.sin(t * 2) * 0.006;
      p.armLz = 0.04;
      p.armRz = -0.04;
    }
  }
  return p;
}

export function applyPose(parts, pose, k) {
  const ease = (obj, axis, target) => { obj.rotation[axis] += ((target || 0) - obj.rotation[axis]) * k; };
  ease(parts.legL, 'x', pose.legL);
  ease(parts.legR, 'x', pose.legR);
  ease(parts.kneeL, 'x', pose.kneeL);
  ease(parts.kneeR, 'x', pose.kneeR);
  ease(parts.armL, 'x', pose.armL);
  ease(parts.armR, 'x', pose.armR);
  ease(parts.armL, 'z', (pose.armLz || 0) - 0.08);
  ease(parts.armR, 'z', (pose.armRz || 0) + 0.08);
  ease(parts.elbowL, 'x', pose.elbowL);
  ease(parts.elbowR, 'x', pose.elbowR);
  ease(parts.body, 'x', pose.bodyX);
  ease(parts.body, 'y', pose.bodyY);
  ease(parts.head, 'x', pose.headX);
  ease(parts.head, 'y', pose.headY);
  parts.body.position.y += ((pose.bob || 0) - parts.body.position.y) * k;
}

// ---------- Accessories from the shop ----------
// equipped: { head?, face?, neck? } item ids. Rebuilds the accessory meshes each call.
export function applyAccessories(root, equipped = {}) {
  const parts = root.userData.parts;
  for (const old of root.userData.accessories || []) {
    old.removeFromParent();
    old.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
  const added = [];
  const onHead = (obj) => { parts.head.add(obj); added.push(obj); };
  const onBody = (obj) => { parts.body.add(obj); added.push(obj); };

  const head = equipped.head;
  if (head === 'topi') {
    const g = new THREE.Group();
    const cap = mesh(new THREE.BoxGeometry(0.2, 0.065, 0.25), mat('#fafafa', 0.8), 0, 0.105, -0.005);
    cap.rotation.x = -0.12;
    g.add(cap);
    const ridge = mesh(new THREE.BoxGeometry(0.012, 0.025, 0.25), mat('#e9e9e9', 0.8), 0, 0.14, -0.005);
    ridge.rotation.x = -0.12;
    g.add(ridge);
    onHead(g);
  } else if (head === 'pagdi' || head === 'pagdi-blue' || head === 'safa-gold') {
    const color = { pagdi: '#e8590c', 'pagdi-blue': '#1e5fa8', 'safa-gold': '#d4af37' }[head];
    const stripe = { pagdi: '#f6c90e', 'pagdi-blue': '#f5f5f5', 'safa-gold': '#c0392b' }[head];
    const g = new THREE.Group();
    [[0.055, 0.112, color], [0.085, 0.11, stripe], [0.112, 0.102, color], [0.137, 0.088, color]].forEach(([y, r, c]) => {
      const t = mesh(new THREE.TorusGeometry(r, 0.03, 8, 24), mat(c, 0.75), 0, y, -0.006);
      t.rotation.x = Math.PI / 2 + 0.12;
      t.scale.set(1, 1.08, 1);
      g.add(t);
    });
    const top = mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(color, 0.75), 0, 0.1, -0.012);
    top.scale.y = 0.6;
    g.add(top);
    const tail = mesh(new THREE.BoxGeometry(0.06, 0.2, 0.015), mat(color, 0.75), 0, -0.02, -0.12);
    tail.rotation.x = 0.15;
    g.add(tail);
    onHead(g);
  } else if (head === 'gajra') {
    const g = new THREE.Group();
    const flower = mat('#fffdf0', 0.5);
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.15 + (i / 10) * Math.PI * 0.7;
      g.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), flower, Math.cos(a) * 0.1, -0.025 - Math.sin(a) * 0.01, -0.085 - Math.sin(a) * 0.035));
    }
    onHead(g);
  }

  if (equipped.face === 'sunglasses') {
    const g = new THREE.Group();
    const lens = mat('#111418', 0.15);
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.045, 0.028, 0.01), lens, s * 0.039, 0.012, 0.116));
    g.add(mesh(new THREE.BoxGeometry(0.03, 0.006, 0.008), lens, 0, 0.02, 0.117));
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.006, 0.006, 0.1), lens, s * 0.09, 0.02, 0.07));
    onHead(g);
  }

  if (equipped.neck === 'garland') {
    const g = new THREE.Group();
    const orange = mat('#f39c12', 0.7);
    const yellow = mat('#f6d743', 0.7);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      // A loop that hangs lower at the front.
      const y = 1.44 - (Math.cos(a) * 0.5 + 0.5) * 0.18;
      g.add(mesh(new THREE.SphereGeometry(0.028, 8, 6), i % 2 ? orange : yellow, Math.sin(a) * 0.15, y, Math.cos(a) * 0.12 + 0.02));
    }
    onBody(g);
  }
  root.userData.accessories = added;
}

export const AUTO_PAINTS = {
  default: { body: '#1f8a3b', top: '#f5c518' },
  'paint-pink': { body: '#e84393', top: '#ffeaa7' },
  'paint-blue': { body: '#0984e3', top: '#dfe6e9' },
  'paint-tricolour': { body: '#138808', top: '#ff9933' },
  'paint-gold': { body: '#1d1d1d', top: '#d4af37' },
};
