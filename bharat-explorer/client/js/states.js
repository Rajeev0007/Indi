// Landmarks and landscapes for all states and union territories (except Delhi, which has its own detailed map).
// Every landmark is built around (0, 0) in local coordinates with its front facing +z (south),
// which is the side players arrive from.
import * as THREE from 'three';
import { makeTextSprite } from './models.js';

// ---------- Small helpers ----------
const materials = new Map();
function M(color, opts) {
  const key = color + (opts ? JSON.stringify(opts) : '');
  if (!materials.has(key)) materials.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return materials.get(key);
}

function put(g, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
// All shapes take the y of their BASE, not their centre.
const box = (g, w, h, d, color, x = 0, y = 0, z = 0) => put(g, new THREE.BoxGeometry(w, h, d), M(color), x, y + h / 2, z);
const cyl = (g, rt, rb, h, color, x = 0, y = 0, z = 0, seg = 16) => put(g, new THREE.CylinderGeometry(rt, rb, h, seg), M(color), x, y + h / 2, z);
const cone = (g, r, h, color, x = 0, y = 0, z = 0, seg = 12) => put(g, new THREE.ConeGeometry(r, h, seg), M(color), x, y + h / 2, z);
const sphere = (g, r, color, x = 0, y = 0, z = 0) => put(g, new THREE.SphereGeometry(r, 16, 10), M(color), x, y + r, z);
const hemi = (g, r, color, x = 0, y = 0, z = 0) => put(g, new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(color), x, y, z);
// Square pyramid (4-sided cone) with edges aligned to the x/z axes. side = width of the square base.
function pyramid(g, side, h, color, x = 0, y = 0, z = 0) {
  const m = cone(g, side / Math.SQRT2, h, color, x, y, z, 4);
  m.rotation.y = Math.PI / 4;
  return m;
}
// Onion dome sitting on y. Returns the y of its tip.
function onion(g, r, color, x = 0, y = 0, z = 0, finial = '#d4af37') {
  const s = sphere(g, r, color, x, y, z);
  s.scale.y = 1.15;
  s.position.y = y + r * 1.1;
  cone(g, r * 0.22, r * 0.9, finial, x, y + r * 2.1, z, 8);
  return y + r * 3;
}
// Triangular roof (gable). The ridge runs along z when alongZ, otherwise along x.
function prism(g, width, height, length, color, x, y, z, alongZ = true) {
  const r = width / Math.sqrt(3);
  const m = put(g, new THREE.CylinderGeometry(r, r, length, 3), M(color), x, 0, z);
  const s = height / (1.5 * r);
  m.scale.z = s; // flattens the triangle (local z becomes world y after the rotation)
  m.rotation.x = -Math.PI / 2;
  if (!alongZ) m.rotation.z = Math.PI / 2;
  m.position.y = y + (r / 2) * s;
  return m;
}
function water(g, w, d, x, z, color = '#3d8fc4', y = 0.08) {
  const m = put(g, new THREE.PlaneGeometry(w, d), M(color), x, y, z);
  m.rotation.x = -Math.PI / 2;
  m.castShadow = false;
  return m;
}
function disc(g, r, color, x = 0, z = 0, y = 0.06, inner = 0) {
  const geo = inner > 0 ? new THREE.RingGeometry(inner, r, 40) : new THREE.CircleGeometry(r, 40);
  const m = put(g, geo, M(color), x, y, z);
  m.rotation.x = -Math.PI / 2;
  m.castShadow = false;
  return m;
}
// Curved arch ceiling between two piers. The opening is 2*halfW wide, the passage runs along z.
function archFill(g, halfW, springY, topY, depth, color, x = 0, z = 0, alongX = false) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, springY);
  shape.lineTo(-halfW, topY);
  shape.lineTo(halfW, topY);
  shape.lineTo(halfW, springY);
  shape.absarc(0, springY, halfW, 0, Math.PI, false);
  const m = put(g, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 }), M(color), x, 0, z);
  if (alongX) {
    m.rotation.y = Math.PI / 2;
    m.position.x = x - depth / 2;
  } else {
    m.position.z = z - depth / 2;
  }
  return m;
}
function flagString(g, x1, z1, x2, z2, y) {
  const colors = ['#2f6fd0', '#ffffff', '#d33a2c', '#2e9b48', '#f2c418'];
  const n = Math.max(4, Math.floor(Math.hypot(x2 - x1, z2 - z1) / 1.6));
  const geo = new THREE.PlaneGeometry(1, 1.2);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const m = put(g, geo, M(colors[i % 5], { side: THREE.DoubleSide }), x1 + (x2 - x1) * t, y - Math.sin(t * Math.PI) * 1.5, z1 + (z2 - z1) * t);
    m.rotation.y = Math.atan2(x2 - x1, z2 - z1) + Math.PI / 2;
    m.castShadow = false;
  }
}
function lighthouse(c, x, z, h = 24) {
  const { g } = c;
  cyl(g, 2, 3, h, '#f5f5f0', x, 0, z);
  cyl(g, 2.8, 2.8, 0.6, '#c0392b', x, h, z);
  put(g, new THREE.CylinderGeometry(1.4, 1.4, 2, 12), c.lamp, x, h + 1.6, z);
  cone(g, 1.8, 2, '#c0392b', x, h + 2.6, z);
  c.circle(x, z, 3.2);
  return h + 4.6;
}
// Half-buried rounded rock or bush.
function mound(g, r, color, x, z, sy = 0.6) {
  const m = put(g, new THREE.SphereGeometry(r, 10, 6), M(color), x, 0, z);
  m.scale.y = sy;
  return m;
}
function simpleFigure(g, color, x, y, z, s = 1) {
  cyl(g, 0.35 * s, 0.45 * s, 1.2 * s, color, x, y, z, 8);
  sphere(g, 0.28 * s, color, x, y + 1.2 * s, z);
}

// ---------- Landmark builders ----------
// Each takes (ctx, params) and returns { core, top }: the footprint radius kept free of trees and houses,
// and the height used for the state name label.

function temple(c, p) {
  const { g } = c;
  const base = p.base ?? 14;
  const color = p.color ?? '#c9a27a';
  box(g, base * 1.8, 3, base * 1.8, p.plinth ?? '#b9a88c');
  c.box(0, 0, base * 1.8, base * 1.8);
  box(g, base, base * 0.5, base, color, 0, 3, 0);
  let y = 3 + base * 0.5;
  const tiers = p.tiers ?? 8;
  const tierH = (p.height - y) / tiers;
  const side = (i) => base * (1 - (i / tiers) * 0.72);
  for (let i = 0; i < tiers; i++) {
    const m = cyl(g, side(i + 1) / Math.SQRT2, side(i) / Math.SQRT2, tierH, color, 0, y, 0, 4);
    m.rotation.y = Math.PI / 4;
    y += tierH;
  }
  cyl(g, side(tiers) * 0.7, side(tiers) * 0.7, 1.6, '#d8c9a8', 0, y, 0);
  y += 1.6;
  cone(g, 0.9, 3.2, p.top ?? '#d4af37', 0, y, 0, 8);
  y += 3.2;
  if (p.porch !== false) {
    const pw = base * (p.bigPorch ? 1.3 : 0.9);
    const pz = base * (p.bigPorch ? 1.25 : 0.85);
    box(g, pw, base * 0.45, pw * 0.9, color, 0, 3, pz);
    pyramid(g, pw * 1.05, base * (p.bigPorch ? 0.9 : 0.5), color, 0, 3 + base * 0.45, pz);
    c.box(0, pz, pw, pw * 0.9);
    // Steps up to the porch.
    box(g, base * 0.5, 1.5, 3, p.plinth ?? '#b9a88c', 0, 0, pz + pw * 0.45 + 1.5);
  }
  if (p.small) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      let sy = 3;
      for (let i = 0; i < 4; i++) {
        const s = base * 0.3 * (1 - i * 0.2);
        const m = cyl(g, (s * 0.8) / Math.SQRT2, s / Math.SQRT2, base * 0.5, color, sx * base * 0.72, sy, sz * base * 0.72, 4);
        m.rotation.y = Math.PI / 4;
        sy += base * 0.5;
      }
      cone(g, 0.5, 1.5, p.top ?? '#d4af37', sx * base * 0.72, sy, sz * base * 0.72, 6);
    }
  }
  if (p.wheels) {
    // Konark: carved stone wheels along both sides of the chariot base, and horses in front.
    const wheelGeo = new THREE.TorusGeometry(2.4, 0.35, 8, 20);
    const hubGeo = new THREE.CylinderGeometry(0.6, 0.6, 0.5, 10);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const z = -base * 0.75 + (k * base * 1.5) / 5;
        const w = put(g, wheelGeo, M('#7a6048'), s * (base * 0.9 + 0.4), 2.6, z);
        w.rotation.y = Math.PI / 2;
        const hub = put(g, hubGeo, M('#7a6048'), s * (base * 0.9 + 0.4), 2.6, z);
        hub.rotation.z = Math.PI / 2;
      }
    }
    for (const hx of [-4, 0, 4]) {
      const hz = base * 2.3;
      box(g, 1.6, 2, 4.5, '#8a6f55', hx, 1.6, hz);
      box(g, 1.2, 2.2, 1.6, '#8a6f55', hx, 3, hz + 2.4);
      for (const [lx, lz] of [[-0.5, -1.6], [0.5, -1.6], [-0.5, 1.6], [0.5, 1.6]]) box(g, 0.4, 1.6, 0.4, '#8a6f55', hx + lx, 0, hz + lz);
      c.box(hx, hz + 0.6, 2, 6);
    }
  }
  return { core: base * 2.6, top: y };
}

function gopuramTower(c, x, z, alongX, w, d, h, colors) {
  const { g } = c;
  const pier = (w - 6) / 2;
  for (const s of [-1, 1]) {
    const off = s * (3 + pier / 2);
    const bx = alongX ? x + off : x;
    const bz = alongX ? z : z + off;
    box(g, alongX ? pier : d, 10, alongX ? d : pier, '#d9cbb0', bx, 0, bz);
    c.box(bx, bz, alongX ? pier : d, alongX ? d : pier);
  }
  box(g, alongX ? w : d, 2, alongX ? d : w, '#d9cbb0', x, 8, z);
  let y = 10;
  const tiers = 7;
  const th = (h - 14) / tiers;
  let f = 1;
  for (let i = 0; i < tiers; i++) {
    f = 1 - i * 0.09;
    box(g, (alongX ? w : d) * f, th, (alongX ? d : w) * f, colors[i % colors.length], x, y, z);
    y += th;
  }
  const r = d * f * 0.35;
  const len = w * f * 0.8;
  const vault = put(g, new THREE.CylinderGeometry(r, r, len, 12), M(colors[0]), x, y + r * 0.5, z);
  if (alongX) vault.rotation.z = Math.PI / 2;
  else vault.rotation.x = Math.PI / 2;
  for (let k = -2; k <= 2; k++) {
    const off = (k * len) / 5;
    cone(g, 0.5, 2, '#d4af37', alongX ? x + off : x, y + r * 1.4, alongX ? z : z + off, 6);
  }
  return y + r * 1.5 + 2;
}

function gopuram(c, p) {
  const { g } = c;
  const S = 110;
  const T = 26; // tower width
  const colors = p.colors;
  disc(g, S * 0.72, '#d6c7a6', 0, 0, 0.05);
  const wallH = 7;
  const all = p.towers === 'all';
  // Walls: each side has a gap in the middle where a gopuram stands (only the front side when towers = 'front').
  const sides = [
    { x: 0, z: S / 2, alongX: true, tower: true },
    { x: 0, z: -S / 2, alongX: true, tower: all },
    { x: S / 2, z: 0, alongX: false, tower: all },
    { x: -S / 2, z: 0, alongX: false, tower: all },
  ];
  let top = 0;
  for (const s of sides) {
    const segs = s.tower ? [[-S / 2, -T / 2], [T / 2, S / 2]] : [[-S / 2, S / 2]];
    for (const [a, b] of segs) {
      const len = b - a;
      const mid = (a + b) / 2;
      const wx = s.alongX ? mid : s.x;
      const wz = s.alongX ? s.z : mid;
      box(g, s.alongX ? len : 2, wallH, s.alongX ? 2 : len, '#cdbd98', wx, 0, wz);
      c.box(wx, wz, s.alongX ? len : 2, s.alongX ? 2 : len);
    }
    if (s.tower) top = Math.max(top, gopuramTower(c, s.x, s.z, s.alongX, T, 14, p.height ?? 50, colors));
  }
  // Inner shrine with a golden roof.
  box(g, 18, 9, 18, p.shrine ?? '#c9b48a', 0, 0, -8);
  if (p.goldenDome) {
    hemi(g, 7, '#e1b12c', 0, 9, -8);
    cone(g, 1, 4, '#e1b12c', 0, 16, -8, 8);
  } else {
    pyramid(g, 18, 12, '#e1b12c', 0, 9, -8);
  }
  c.box(0, -8, 18, 18);
  return { core: S * 0.75, top };
}

function domePalace(c, p) {
  const { g } = c;
  const W = p.size ?? 30;
  const color = p.color;
  box(g, W * 2, 4, W * 2, p.plinth ?? '#e3dccd');
  c.box(0, 0, W * 2, W * 2);
  const mainH = W * 0.72;
  let front;
  if (p.octagon) {
    const R = W * 0.62;
    const m = cyl(g, R, R, mainH, color, 0, 4, 0, 8);
    m.rotation.y = Math.PI / 8;
    front = R * Math.cos(Math.PI / 8);
  } else {
    box(g, W * 1.1, mainH, W * 0.85, color, 0, 4, 0);
    front = W * 0.425;
  }
  box(g, W * 0.34, mainH * 0.75, 0.6, p.door ?? '#7d6b58', 0, 4, front + 0.3);
  let y = 4 + mainH;
  cyl(g, W * 0.26, W * 0.26, W * 0.16, color, 0, y, 0);
  y += W * 0.16;
  const top = onion(g, W * 0.3, p.dome ?? color, 0, y, 0, p.finial ?? '#d4af37');
  if (p.chhatris) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      cyl(g, W * 0.07, W * 0.07, W * 0.12, color, sx * W * 0.38, 4 + mainH, sz * W * 0.3, 8);
      onion(g, W * 0.08, p.dome ?? color, sx * W * 0.38, 4 + mainH + W * 0.12, sz * W * 0.3);
    }
  }
  if (p.sideDomes) {
    for (const s of [-1, 1]) {
      box(g, W * 0.5, mainH * 0.8, W * 0.6, color, s * W * 0.78, 4, 0);
      cyl(g, W * 0.12, W * 0.12, W * 0.12, color, s * W * 0.78, 4 + mainH * 0.8, 0, 12);
      onion(g, W * 0.15, p.dome ?? color, s * W * 0.78, 4 + mainH * 0.8 + W * 0.12, 0);
    }
  }
  if (p.minarets) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const mx = sx * W * 0.92;
      const mz = sz * W * 0.92;
      const mh = W * 1.15;
      cyl(g, 1.1, 1.5, mh, color, mx, 4, mz, 10);
      for (const t of [0.35, 0.7, 1]) cyl(g, 1.9, 1.9, 0.5, color, mx, 4 + mh * t - 0.5, mz, 10);
      onion(g, 1.4, color, mx, 4 + mh, mz);
    }
  }
  if (p.pool) {
    const z0 = W + 6;
    const len = 60;
    box(g, 7, 0.3, len + 1, '#e3dccd', 0, 0, z0 + len / 2);
    water(g, 6, len, 0, z0 + len / 2, '#4f9fd0', 0.32);
    c.box(0, z0 + len / 2, 7, len + 1);
    for (const s of [-1, 1]) water(g, 20, len, s * 14, z0 + len / 2, '#5fa84a', 0.06); // lawns
  }
  if (p.bulbs) {
    // Outline of small lights, switched on at night through the shared lamp material.
    const pts = [];
    const bw = W * 1.1;
    const bd = W * 0.85;
    for (let t = 0; t <= 1.0001; t += 1 / 24) {
      for (const yy of [4.2, 4 + mainH]) {
        pts.push([-bw / 2 + bw * t, yy, bd / 2 + 0.3]);
        pts.push([-bw / 2 + bw * t, yy, -bd / 2 - 0.3]);
      }
    }
    for (let t = 0; t <= 1.0001; t += 1 / 12) {
      pts.push([-bw / 2 - 0.3, 4 + mainH * t, bd / 2 + 0.3]);
      pts.push([bw / 2 + 0.3, 4 + mainH * t, bd / 2 + 0.3]);
    }
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      pts.push([Math.cos(a) * W * 0.27, 4 + mainH + W * 0.16, Math.sin(a) * W * 0.27]);
    }
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 6, 4), c.lamp, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, yy, z], i) => inst.setMatrixAt(i, m.makeTranslation(x, yy, z)));
    g.add(inst);
  }
  return { core: W * 1.5, top };
}

function gateway(c, p) {
  const { g } = c;
  const color = p.color ?? '#c9a77c';
  disc(g, 45, '#cfc3ad', 0, 0, 0.05);
  for (const s of [-1, 1]) {
    box(g, 8, 18, 10, color, s * 8, 0, 0);
    c.box(s * 8, 0, 8, 10);
    box(g, 7, 11, 9, color, s * 15.5, 0, 0);
    c.box(s * 15.5, 0, 7, 9);
    onion(g, 2, color, s * 15.5, 11, 0);
  }
  box(g, 24, 6, 10, color, 0, 18, 0);
  archFill(g, 4, 14, 18, 10, color);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    cyl(g, 1.5, 1.5, 6, color, sx * 11, 24, sz * 4, 10);
    onion(g, 1.6, color, sx * 11, 30, sz * 4);
  }
  const top = onion(g, 3.2, color, 0, 24, 0);
  // Arabian Sea behind the Gateway.
  water(g, 320, 140, 0, -95, '#2f6f9f', 0.07);
  c.box(0, -95, 320, 140);
  box(g, 320, 1.2, 2, '#9c8f7a', 0, 0, -24);
  return { core: 40, boxes: [{ minX: -160, maxX: 160, minZ: -165, maxZ: -22 }], top };
}

function charminar(c, p) {
  const { g } = c;
  const color = p.color ?? '#d8c7a8';
  disc(g, 40, '#cbbd9f', 0, 0, 0.05);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(g, 6, 16, 6, color, sx * 8, 0, sz * 8);
    c.box(sx * 8, sz * 8, 6, 6);
  }
  archFill(g, 5, 11, 16, 22, color);
  archFill(g, 5, 11, 16, 22, color, 0, 0, true);
  box(g, 22, 6, 22, color, 0, 16, 0);
  box(g, 23, 1, 23, '#c4b08d', 0, 22, 0);
  box(g, 18, 4, 18, color, 0, 23, 0);
  let top = 0;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const mx = sx * 11;
    const mz = sz * 11;
    cyl(g, 1.4, 1.9, 46, color, mx, 0, mz, 12);
    for (const t of [16, 30, 40]) cyl(g, 2.4, 2.4, 0.8, '#c4b08d', mx, t, mz, 12);
    top = onion(g, 1.9, color, mx, 46, mz);
    c.circle(mx, mz, 2.2);
  }
  return { core: 30, top };
}

function goldenTemple(c) {
  const { g } = c;
  const gold = '#d4a017';
  box(g, 120, 0.4, 120, '#f2efe8', 0, 0, 0);
  water(g, 80, 80, 0, 0, '#3f7fb0', 0.45);
  // The pool blocks walking, except the causeway from the front.
  c.box(-21.5, 0, 37, 80);
  c.box(21.5, 0, 37, 80);
  c.box(0, -24, 6, 32);
  box(g, 6, 0.6, 32, '#f2efe8', 0, 0, 24);
  box(g, 16, 8, 16, '#f2efe8', 0, 0, 0);
  box(g, 16.4, 6, 16.4, gold, 0, 8, 0);
  box(g, 11, 4, 11, gold, 0, 14, 0);
  const top = onion(g, 4.5, gold, 0, 18, 0, gold);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) onion(g, 1.2, gold, sx * 7, 14, sz * 7, gold);
  c.box(0, 0, 16, 16);
  // Entrance gate with a clock tower at the front.
  for (const s of [-1, 1]) {
    box(g, 12, 12, 8, '#f2efe8', s * 9, 0, 56);
    c.box(s * 9, 56, 12, 8);
  }
  box(g, 30, 4, 8, '#f2efe8', 0, 12, 56);
  onion(g, 2.5, gold, 0, 16, 56, gold);
  return { core: 85, top };
}

function statue(c, p) {
  const { g } = c;
  const H = p.height;
  const color = p.color;
  if (p.pose === 'seated') {
    box(g, 26, 6, 26, '#9c9488');
    c.box(0, 0, 26, 26);
    cyl(g, 12, 10, 4, '#e8a0a0', 0, 6, 0, 16);
    const y0 = 10;
    box(g, H * 0.5, H * 0.14, H * 0.32, color, 0, y0, 0);
    cyl(g, H * 0.13, H * 0.19, H * 0.34, color, 0, y0 + H * 0.14, 0, 16);
    box(g, H * 0.42, H * 0.08, H * 0.18, color, 0, y0 + H * 0.4, 0);
    sphere(g, H * 0.095, color, 0, y0 + H * 0.47, 0);
    sphere(g, H * 0.04, color, 0, y0 + H * 0.47 + H * 0.17, 0);
    for (const s of [-1, 1]) box(g, H * 0.06, H * 0.22, H * 0.07, color, s * H * 0.17, y0 + H * 0.2, H * 0.05);
    return { core: 22, top: y0 + H * 0.72 };
  }
  // Standing figure on a tall pedestal.
  const ped = H * 0.12;
  box(g, 34, ped, 34, '#a59d8f');
  c.box(0, 0, 34, 34);
  let y = ped;
  cyl(g, H * 0.085, H * 0.11, H * 0.42, color, 0, y, 0, 14);
  y += H * 0.42;
  cyl(g, H * 0.115, H * 0.09, H * 0.27, color, 0, y, 0, 14);
  for (const s of [-1, 1]) box(g, H * 0.05, H * 0.28, H * 0.06, color, s * H * 0.135, y - H * 0.03, 0);
  y += H * 0.27;
  box(g, H * 0.26, H * 0.05, H * 0.11, color, 0, y - H * 0.04, 0);
  sphere(g, H * 0.055, color, 0, y, 0);
  return { core: 30, top: y + H * 0.11 };
}

function hawaMahal(c, p) {
  const { g } = c;
  const color = p.color ?? '#e3876a';
  disc(g, 70, '#dcbf9a', 0, 0, 0.05);
  const widths = [52, 44, 34, 22, 12];
  const th = 7;
  const windows = [];
  widths.forEach((w, i) => {
    box(g, w, th, 10, color, 0, i * th, 0);
    for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 3.2) windows.push([x, i * th + th / 2, 5.2]);
    for (const s of [-1, 1]) onion(g, 1, color, s * (w / 2 - 1), (i + 1) * th, 2, '#f6e3d3');
  });
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 2.2, 0.6), M('#f6e3d3'), windows.length);
  const m = new THREE.Matrix4();
  windows.forEach(([x, y, z], i) => inst.setMatrixAt(i, m.makeTranslation(x, y, z)));
  g.add(inst);
  c.box(0, 0, 52, 10);
  box(g, 60, 10, 26, '#d77b60', 0, 0, -20);
  c.box(0, -20, 60, 26);
  const top = onion(g, 1.6, color, 0, 5 * th, 0, '#f6e3d3');
  return { core: 45, top };
}

function monastery(c, p) {
  const { g } = c;
  const wall = '#f2eee6';
  const band = '#8b1e1e';
  const roof = '#d4a017';
  if (p.mound) {
    // Thiksey: buildings climbing a rocky hill.
    cyl(g, 40, 70, 30, '#a88f72', 0, 0, -20, 20);
    c.circle(0, -20, 70);
    const rand = mulberry32(7);
    for (let ring = 0; ring < 3; ring++) {
      const r = 58 - ring * 14;
      const y = 6 + ring * 8;
      for (let a = 0.3; a < Math.PI - 0.3; a += 0.32) {
        const x = Math.cos(a) * r;
        const z = -20 + Math.sin(a) * r * 0.9;
        const h = 6 + rand() * 4;
        box(g, 8, h, 7, wall, x, y, z);
        box(g, 8.2, 1, 7.2, band, x, y + h, z);
      }
    }
    box(g, 22, 12, 16, wall, 0, 30, -20);
    box(g, 22.4, 2, 16.4, band, 0, 42, -20);
    pyramid(g, 18, 5, roof, 0, 44, -20);
    flagString(g, -40, 30, 40, 30, 10);
    for (const x of [-40, 40]) { cyl(g, 0.2, 0.2, 11, '#6b4a2f', x, 0, 30, 6); c.circle(x, 30, 0.4); }
    return { core: 95, top: 49 };
  }
  // Tawang-style monastery: a big assembly hall around a courtyard.
  disc(g, 50, '#cfc6b5', 0, 0, 0.05);
  box(g, 30, 14, 22, wall, 0, 0, -12);
  box(g, 30.4, 2.4, 22.4, band, 0, 14, -12);
  pyramid(g, 26, 7, roof, 0, 16.4, -12);
  cone(g, 1, 3, roof, 0, 23.4, -12, 8);
  c.box(0, -12, 30, 22);
  for (const s of [-1, 1]) {
    box(g, 12, 8, 30, wall, s * 26, 0, 4);
    box(g, 12.2, 1.4, 30.2, band, s * 26, 8, 4);
    c.box(s * 26, 4, 12, 30);
  }
  // White chorten (stupa) in front.
  box(g, 5, 2, 5, wall, 0, 0, 24);
  hemi(g, 2.4, wall, 0, 2, 24);
  cone(g, 0.8, 4, roof, 0, 4.2, 24, 8);
  c.box(0, 24, 5, 5);
  flagString(g, -20, 34, 20, 34, 8);
  for (const x of [-20, 20]) { cyl(g, 0.2, 0.2, 9, '#6b4a2f', x, 0, 34, 6); c.circle(x, 34, 0.4); }
  return { core: 45, top: 27 };
}

function church(c, p) {
  const { g } = c;
  const color = p.color;
  disc(g, 45, '#cfc6b5', 0, 0, 0.05);
  const W = 22;
  box(g, 18, 15, 44, color, 0, 0, -22);
  prism(g, 19, 7, 45, p.roof ?? '#8e4a32', 0, 15, -22);
  box(g, W + 4, 22, 3, color, 0, 0, 1.5);
  c.box(0, -20, W + 4, 48);
  for (const yy of [7.5, 15]) box(g, W + 4.4, 0.6, 3.4, p.trim ?? '#f2efe8', 0, yy, 1.5);
  box(g, 5, 7, 0.6, '#4a3528', 0, 0, 3.2);
  box(g, 12, 5, 3, color, 0, 22, 1.5);
  box(g, 6, 3, 3, color, 0, 27, 1.5);
  let top = 30;
  if (p.towers) {
    for (const s of [-1, 1]) {
      box(g, 6, 30, 6, color, s * 15, 0, 1);
      pyramid(g, 6.4, 8, p.roof ?? '#8e4a32', s * 15, 30, 1);
      c.box(s * 15, 1, 6, 6);
    }
    top = 38;
  }
  box(g, 0.5, 4, 0.5, '#d4af37', 0, 30, 1.5);
  box(g, 2.4, 0.5, 0.5, '#d4af37', 0, 32.4, 1.5);
  return { core: 50, top: top + 4 };
}

function lake(c, p) {
  const { g } = c;
  const r = p.r ?? 85;
  disc(g, r + 8, '#cdbb8f', 0, -20, 0.05);
  disc(g, r, p.color ?? '#3d7ea6', 0, -20, 0.08);
  c.circle(0, -20, r);
  const rand = mulberry32(11);
  if (p.items === 'houseboats') {
    for (let a = 0.35; a < Math.PI - 0.3; a += 0.42) {
      const x = Math.cos(a) * (r - 12);
      const z = -20 + Math.sin(a) * (r - 12);
      const b = new THREE.Group();
      b.position.set(x, 0, z);
      b.rotation.y = a;
      box(b, 4.4, 1.6, 18, '#6b4a2f');
      box(b, 3.8, 2.6, 13, '#efe3c8', 0, 1.6, 0);
      box(b, 4.6, 0.5, 14, '#7a3d2a', 0, 4.2, 0);
      g.add(b);
    }
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      const rr = rand() * (r - 25);
      const s = new THREE.Group();
      s.position.set(Math.cos(a) * rr, 0, -20 + Math.sin(a) * rr);
      s.rotation.y = rand() * Math.PI;
      box(s, 1.3, 0.6, 7, '#5a3b25');
      box(s, 1.4, 0.15, 3, ['#d33a2c', '#f2c418', '#2e9b48'][i % 3], 0, 2, 0);
      for (const z of [-1.4, 1.4]) box(s, 0.12, 1.5, 0.12, '#5a3b25', 0, 0.5, z);
      g.add(s);
    }
  } else if (p.items === 'phumdis') {
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const rr = 10 + rand() * (r - 25);
      const outer = 6 + rand() * 9;
      disc(g, outer, '#6f9a3a', Math.cos(a) * rr, -20 + Math.sin(a) * rr, 0.14, outer * (0.35 + rand() * 0.3));
      if (i % 4 === 0) {
        const hx = Math.cos(a) * rr + outer * 0.65;
        const hz = -20 + Math.sin(a) * rr;
        cyl(g, 1.6, 1.6, 2, '#a9875a', hx, 0.1, hz, 8);
        cone(g, 2.4, 2, '#7a6a45', hx, 2.1, hz, 8);
      }
    }
  }
  return { core: r + 28, top: 18 };
}

function falls(c, p) {
  const { g } = c;
  const W = p.width;
  const H = p.height;
  const rock = p.rock ?? '#6e6259';
  box(g, W + 50, H, 40, rock, 0, 0, -50);
  c.box(0, -50, W + 50, 40);
  water(g, W, 40, 0, -50, p.water, H + 0.1);
  const sheetMat = M(p.water, { transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const segments = p.horseshoe ? 5 : 1;
  for (let i = 0; i < segments; i++) {
    const t = segments === 1 ? 0 : i / (segments - 1) - 0.5;
    const sw = W / segments + 1;
    const sheet = put(g, new THREE.PlaneGeometry(sw, H), sheetMat, t * (W - sw), H / 2, -29.6 + Math.abs(t) * -6 + (p.horseshoe ? 3 : 0));
    sheet.rotation.y = p.horseshoe ? -t * 0.9 : 0;
    sheet.castShadow = false;
  }
  const poolR = W * 0.5 + 12;
  disc(g, poolR + 5, '#9c9488', 0, -15, 0.05);
  disc(g, poolR, p.pool ?? '#4f8fb5', 0, -15, 0.08);
  c.circle(0, -15, poolR);
  const mist = put(g, new THREE.SphereGeometry(W * 0.3, 12, 8), M('#ffffff', { transparent: true, opacity: 0.35, depthWrite: false }), 0, 3, -26);
  mist.scale.set(1.6, 0.5, 0.8);
  mist.castShadow = false;
  // River flowing away to the east.
  const riverLen = 220;
  water(g, riverLen, 16, poolR + riverLen / 2 - 4, -15, p.pool ?? '#4f8fb5', 0.08);
  c.box(poolR + riverLen / 2 - 4, -15, riverLen, 16);
  for (let i = 0; i < 8; i++) {
    const rx = -poolR - 6 + (i % 4) * 3;
    const rz = -10 + i * 3;
    mound(g, 2 + (i % 3), rock, rx, rz);
    c.circle(rx, rz, 2 + (i % 3));
  }
  return {
    core: Math.max(W / 2 + 45, poolR + 20),
    boxes: [{ minX: -(W + 50) / 2, maxX: poolR + riverLen, minZ: -70, maxZ: -5 }],
    top: H + 10,
  };
}

function rootBridge(c) {
  const { g } = c;
  water(g, 300, 14, 0, 0, '#4f8fb5', 0.08);
  c.box(-76.5, 0, 147, 14);
  c.box(76.5, 0, 147, 14);
  for (let i = -6; i <= 6; i++) {
    const z = i * 2;
    const y = 0.6 + (1 - (i / 6) ** 2) * 1.2;
    box(g, 3, 0.4, 2.1, '#5a4030', 0, y - 0.4, z);
  }
  for (const s of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const z = i * 2;
      const y = 1.8 + (1 - (i / 6) ** 2) * 1.6;
      box(g, 0.3, 0.3, 2.1, '#4a3528', s * 1.7, y, z);
    }
  }
  for (const [x, z] of [[-6, -14], [6, -14], [-6, 14], [6, 14]]) {
    cyl(g, 1.8, 2.6, 18, '#4a3528', x, 0, z, 10);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const root = cyl(g, 0.3, 0.6, 7, '#4a3528', x + Math.cos(a) * 2.5, -1, z + Math.sin(a) * 2.5, 6);
      root.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
    }
    put(g, new THREE.IcosahedronGeometry(9, 0), M('#2f6f30', { flatShading: true }), x, 22, z);
    c.circle(x, z, 2.8);
  }
  for (let i = 0; i < 12; i++) {
    const x = -40 + i * 7;
    if (Math.abs(x) < 12) continue;
    mound(g, 1.5, '#5d7a4a', x, 8 + (i % 3) * 2, 0.5);
  }
  return { core: 35, boxes: [{ minX: -150, maxX: 150, minZ: -7, maxZ: 7 }], top: 32 };
}

function stupa(c) {
  const { g } = c;
  disc(g, 36, '#cbbd9f', 0, 0, 0.05);
  cyl(g, 20, 20, 4, '#bba88a', 0, 0, 0, 32);
  hemi(g, 17, '#c9b79a', 0, 4, 0);
  box(g, 5, 3, 5, '#bba88a', 0, 20.5, 0);
  cyl(g, 0.4, 0.4, 6, '#9c8a6e', 0, 23.5, 0, 6);
  [3, 2.2, 1.4].forEach((r, i) => cyl(g, r, r, 0.4, '#9c8a6e', 0, 25 + i * 1.6, 0, 12));
  c.circle(0, 0, 20.5);
  for (const yy of [1.4, 2.8]) {
    const ring = put(g, new THREE.TorusGeometry(25, 0.3, 6, 48), M('#bba88a'), 0, yy, 0);
    ring.rotation.x = Math.PI / 2;
  }
  // Four carved gateways (toranas).
  for (const [x, z, alongX] of [[0, 27, true], [0, -27, true], [27, 0, false], [-27, 0, false]]) {
    for (const s of [-1, 1]) {
      const px = alongX ? x + s * 3 : x;
      const pz = alongX ? z : z + s * 3;
      box(g, 1, 9, 1, '#b39d7c', px, 0, pz);
      c.circle(px, pz, 0.8);
    }
    for (const yy of [6.5, 7.8, 9.1]) box(g, alongX ? 9 : 1, 0.8, alongX ? 1 : 9, '#b39d7c', x, yy, z);
  }
  return { core: 35, top: 30 };
}

function pagoda(c) {
  const { g } = c;
  disc(g, 22, '#8c8579', 0, 0, 0.05);
  box(g, 12, 2, 12, '#7d776e');
  box(g, 9, 7, 9, '#6b4a2f', 0, 2, 0);
  box(g, 2.4, 3.5, 0.4, '#3a2a1a', 0, 2, 4.6);
  let y = 9;
  for (const [side, h] of [[13, 3], [10.5, 3], [8, 3]]) {
    pyramid(g, side, h, '#4e3b2a', 0, y, 0);
    y += h - 0.6;
    if (side > 8) { box(g, side * 0.55, 2, side * 0.55, '#6b4a2f', 0, y, 0); y += 2; }
  }
  cone(g, 1.6, 5, '#c9a227', 0, y, 0, 10);
  c.box(0, 0, 12, 12);
  return { core: 20, top: y + 5 };
}

function nagaVillage(c) {
  const { g } = c;
  disc(g, 60, '#b9a57e', 0, 0, 0.05);
  const houses = [[-30, -35], [0, -40], [30, -35], [-46, 0], [46, 0]];
  for (const [x, z] of houses) {
    box(g, 9, 4, 15, '#a9875a', x, 0, z);
    prism(g, 11, 6, 17, '#7a6a45', x, 4, z, true);
    for (const s of [-1, 1]) {
      const horn = cyl(g, 0.15, 0.25, 3, '#3a2a1a', x + s * 0.8, 9, z + 8.4, 6);
      horn.rotation.z = s * -0.6;
    }
    c.box(x, z, 9, 15);
  }
  // Log drum under a shed.
  for (const [x, z] of [[-9, -10], [9, -10], [-9, -2], [9, -2]]) { cyl(g, 0.3, 0.3, 5, '#5a4030', x, 0, z, 6); c.circle(x, z, 0.4); }
  prism(g, 21, 3, 11, '#7a6a45', 0, 5, -6, false);
  const drum = put(g, new THREE.CylinderGeometry(1.1, 1.3, 15, 12), M('#6b4a2f'), 0, 1.6, -6);
  drum.rotation.z = Math.PI / 2;
  // Totem poles with hornbills.
  for (const x of [-16, 16]) {
    cyl(g, 0.5, 0.6, 8, '#5a4030', x, 0, 12, 8);
    box(g, 1, 1, 2, '#1d1d1d', x, 8, 12);
    const beak = cone(g, 0.3, 1.4, '#f2c418', x, 8.5, 13.6, 6);
    beak.rotation.x = Math.PI / 2;
    c.circle(x, 12, 0.7);
  }
  flagString(g, -30, 20, 30, 20, 6);
  return { core: 62, top: 14 };
}

function kaziranga(c) {
  const { g } = c;
  // Entrance gate.
  for (const s of [-1, 1]) { box(g, 1.2, 7, 1.2, '#6b4a2f', s * 6, 0, 0); c.circle(s * 6, 0, 0.9); }
  box(g, 14, 1.4, 1.4, '#6b4a2f', 0, 7, 0);
  // Tea garden rows on the west side.
  const bushes = [];
  for (let x = -150; x <= -40; x += 5) for (let z = -90; z <= 90; z += 3.2) bushes.push([x, z]);
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1.3, 8, 6), M('#3f8f3a'), bushes.length);
  const m = new THREE.Matrix4();
  bushes.forEach(([x, z], i) => inst.setMatrixAt(i, m.makeScale(1, 0.6, 1).setPosition(x, 0.7, z)));
  inst.castShadow = true;
  g.add(inst);
  // One-horned rhinos and tall grass on the east side.
  for (const [x, z, r] of [[60, -30, 0.5], [85, 10, -0.8], [70, 45, 2.2]]) {
    const rh = new THREE.Group();
    rh.position.set(x, 0, z);
    rh.rotation.y = r;
    box(rh, 2.4, 2, 4.6, '#7d7a78', 0, 1.1, 0);
    box(rh, 1.4, 1.3, 1.8, '#7d7a78', 0, 1.3, 3);
    cone(rh, 0.3, 1, '#d8d2c4', 0, 2.5, 3.6, 6);
    for (const [lx, lz] of [[-0.8, -1.6], [0.8, -1.6], [-0.8, 1.6], [0.8, 1.6]]) box(rh, 0.6, 1.1, 0.6, '#6d6a68', lx, 0, lz);
    g.add(rh);
    c.circle(x, z, 3);
  }
  for (let i = 0; i < 40; i++) {
    const x = 40 + (i % 8) * 14 + (i % 3);
    const z = -90 + Math.floor(i / 8) * 40 + (i % 5) * 3;
    cone(g, 1.5, 5, '#a7b84a', x, 0, z, 5);
  }
  // Watchtower.
  for (const [x, z] of [[96, -56], [104, -56], [96, -64], [104, -64]]) { cyl(g, 0.3, 0.3, 8, '#5a4030', x, 0, z, 6); c.circle(x, z, 0.4); }
  box(g, 10, 0.6, 10, '#6b4a2f', 100, 8, -60);
  pyramid(g, 11, 3, '#7a6a45', 100, 11, -60);
  return {
    core: 25,
    boxes: [{ minX: -152, maxX: -38, minZ: -92, maxZ: 92 }, { minX: 38, maxX: 140, minZ: -95, maxZ: 75 }],
    top: 14,
  };
}

function sarovar(c) {
  const { g } = c;
  box(g, 176, 0.5, 76, '#e8e2d6', 0, 0, -25);
  water(g, 160, 60, 0, -25, '#3f7fb0', 0.55);
  c.box(0, -25, 160, 60);
  box(g, 14, 1, 14, '#e8e2d6', 0, 0, -25);
  box(g, 9, 6, 9, '#f2efe8', 0, 1, -25);
  onion(g, 3.2, '#f2efe8', 0, 7, -25);
  // Krishna and Arjuna's chariot from the Bhagavad Gita.
  const bronze = '#b08d57';
  const ch = new THREE.Group();
  ch.position.set(0, 0, 30);
  box(ch, 5, 2.4, 7, bronze, 0, 1.2, 0);
  for (const s of [-1, 1]) {
    const w = put(ch, new THREE.TorusGeometry(1.6, 0.25, 6, 16), M(bronze), s * 2.8, 1.7, -1);
    w.rotation.y = Math.PI / 2;
  }
  simpleFigure(ch, bronze, 0, 3.6, -1.5, 1.4);
  simpleFigure(ch, bronze, 0, 3.6, 2, 1.2);
  for (const hx of [-2.4, -0.8, 0.8, 2.4]) {
    box(ch, 1, 1.6, 3.4, '#f2efe8', hx, 1.4, 7);
    box(ch, 0.8, 1.6, 1, '#f2efe8', hx, 2.6, 8.8);
  }
  g.add(ch);
  c.box(0, 34, 8, 18);
  return { core: 50, boxes: [{ minX: -88, maxX: 88, minZ: -63, maxZ: 43 }], top: 16 };
}

function backwaters(c) {
  const { g } = c;
  water(g, 420, 40, 0, -40, '#2f7f6f', 0.08);
  c.box(0, -40, 420, 40);
  for (const [x, z, r] of [[-60, -40, 0], [20, -46, 0.1], [90, -34, -0.1]]) {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.rotation.y = Math.PI / 2 + r;
    box(b, 4, 1.5, 20, '#5a3b25');
    const roof = put(b, new THREE.CylinderGeometry(2.4, 2.4, 13, 12, 1, false, 0, Math.PI), M('#a07a45', { side: THREE.DoubleSide }), 0, 1.5, 0);
    roof.rotation.x = Math.PI / 2;
    roof.rotation.z = Math.PI / 2;
    g.add(b);
  }
  // Chinese fishing nets on the bank.
  for (const x of [-120, -100]) {
    for (const s of [-1, 1]) {
      const pole = cyl(g, 0.2, 0.3, 14, '#5a4030', x + s * 2, 0, -18, 6);
      pole.rotation.x = -0.5;
    }
    const net = put(g, new THREE.PlaneGeometry(10, 10), M('#e8e2d6', { transparent: true, opacity: 0.4, side: THREE.DoubleSide }), x, 9, -26);
    net.rotation.x = -1;
    c.circle(x, -18, 3);
  }
  // Kerala house with a sloping tiled roof.
  box(g, 14, 4, 10, '#f2efe8', 40, 0, 10);
  pyramid(g, 17, 5, '#b5523a', 40, 4, 10);
  c.box(40, 10, 14, 10);
  return { core: 50, boxes: [{ minX: -210, maxX: 210, minZ: -60, maxZ: -15 }], top: 14 };
}

function fort(c, p) {
  const { g } = c;
  const S = 90;
  const H = 10;
  const color = p.color ?? '#9c8f7a';
  disc(g, 55, '#c9bfa8', 0, 0, 0.05);
  const wall = (x, z, w, d) => { box(g, w, H, d, color, x, 0, z); c.box(x, z, w, d); };
  wall(0, -S / 2, S, 3);
  wall(-S / 2, 0, 3, S);
  wall(S / 2, 0, 3, S);
  const half = (S - 10) / 2;
  wall(-(5 + half / 2), S / 2, half, 3);
  wall(5 + half / 2, S / 2, half, 3);
  box(g, 14, 3, 4, color, 0, H, S / 2);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    cyl(g, 6, 6.5, H + 2, color, x * S / 2, 0, z * S / 2, 10);
    c.circle(x * S / 2, z * S / 2, 6.5);
  }
  // Portuguese-era church inside the fort.
  box(g, 12, 9, 22, '#f5f2ea', 0, 0, -18);
  prism(g, 12.5, 5, 23, '#b5523a', 0, 9, -18);
  box(g, 14, 14, 2, '#f5f2ea', 0, 0, -6);
  box(g, 0.5, 3, 0.5, '#d4af37', 0, 14, -6);
  box(g, 2, 0.5, 0.5, '#d4af37', 0, 15.6, -6);
  c.box(0, -16, 14, 24);
  return { core: 70, top: 22 };
}

function cellularJail(c) {
  const { g } = c;
  const brick = '#b5653f';
  disc(g, 80, '#cfc3ad', 0, 0, 0.05);
  const tower = cyl(g, 6, 6, 26, brick, 0, 0, 0, 8);
  tower.rotation.y = Math.PI / 8;
  cyl(g, 4, 4, 4, '#f2efe8', 0, 26, 0, 8);
  pyramid(g, 7, 3, '#7a3d2a', 0, 30, 0);
  c.circle(0, 0, 6.2);
  const cells = [];
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1]]) {
    const cx = dx * 36;
    const cz = dz * 36;
    const alongX = dx !== 0;
    box(g, alongX ? 60 : 10, 12, alongX ? 10 : 60, brick, cx, 0, cz);
    box(g, alongX ? 61 : 11, 1, alongX ? 11 : 61, '#7a3d2a', cx, 12, cz);
    c.box(cx, cz, alongX ? 60 : 10, alongX ? 10 : 60);
    for (let i = 0; i < 18; i++) {
      for (const floor of [2, 6, 10]) {
        const t = -27 + i * 3.2;
        for (const s of [-1, 1]) {
          cells.push(alongX ? [cx + t, floor, cz + s * 5.05] : [cx + s * 5.05, floor, cz + t]);
        }
      }
    }
  }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 1.4, 0.9), M('#2b1d16'), cells.length);
  const m = new THREE.Matrix4();
  cells.forEach(([x, y, z], i) => inst.setMatrixAt(i, m.makeTranslation(x, y, z)));
  g.add(inst);
  return { core: 75, top: 34 };
}

function colonial(c) {
  const { g } = c;
  water(g, 360, 120, 0, -170, '#2f6f9f', 0.07);
  c.box(0, -170, 360, 120);
  box(g, 360, 0.3, 14, '#8a8a8a', 0, 0, -103);
  for (let i = 0; i < 30; i++) mound(g, 1.4 + (i % 3) * 0.5, '#6e6259', -170 + i * 11.7, -111);
  const top = lighthouse(c, 45, -88, 26);
  box(g, 3, 3, 3, '#9c9488', 0, 0, -88);
  simpleFigure(g, '#5a5048', 0, 3, -88, 1.8);
  c.box(0, -88, 3, 3);
  const colors = ['#f2c94c', '#f5f1e6', '#f2a65a', '#f2c94c', '#e9d3a3'];
  for (let i = 0; i < 12; i++) {
    const x = -132 + i * 24;
    if (Math.abs(x) < 20) continue;
    for (const z of [-60, -20]) {
      const h = 8 + (i % 3) * 2;
      box(g, 18, h, 12, colors[(i + (z > -40 ? 1 : 0)) % colors.length], x, 0, z);
      box(g, 18.4, 1, 12.4, '#ffffff', x, h, z);
      sphere(g, 1.6, '#d63384', x - 6, h - 1, z + 6);
      c.box(x, z, 18, 12);
    }
  }
  return { core: 20, boxes: [{ minX: -180, maxX: 180, minZ: -230, maxZ: -10 }], top };
}

function lagoon(c) {
  const { g } = c;
  disc(g, 95, '#41c4c4', 0, -70, 0.08);
  disc(g, 60, '#2aa1b8', 0, -80, 0.1);
  c.circle(0, -70, 95);
  const top = lighthouse(c, 70, 20, 22);
  for (const [x, z] of [[-30, 10], [-50, 25], [-15, 32], [20, 28]]) {
    cyl(g, 3, 3, 3, '#e9d3a3', x, 0, z, 10);
    cone(g, 4.4, 3, '#a07a45', x, 3, z, 10);
    c.circle(x, z, 3.2);
  }
  for (const [x, z, r] of [[-10, -18, 0.3], [12, -16, -0.4]]) {
    const b = box(g, 1.6, 0.9, 7, ['#d33a2c', '#2f6fd0'][x > 0 ? 1 : 0], x, 0, z);
    b.rotation.y = r;
  }
  return { core: 45, boxes: [{ minX: -95, maxX: 95, minZ: -165, maxZ: 25 }], top };
}

function openHand(c) {
  const { g } = c;
  const metal = '#9aa3ab';
  disc(g, 30, '#bdb8ae', 0, 0, 0.05);
  cyl(g, 0.8, 1, 16, '#8a8a8a', 0, 0, 0, 10);
  c.circle(0, 0, 1.2);
  const hand = new THREE.Group();
  hand.position.set(0, 16, 0);
  box(hand, 7, 7, 0.8, metal, 0, 0, 0);
  for (let i = 0; i < 4; i++) box(hand, 1.3, 5 - Math.abs(i - 1.5) * 0.6, 0.8, metal, -2.4 + i * 1.6, 7, 0);
  const thumb = box(hand, 1.3, 4, 0.8, metal, 4.2, 2, 0);
  thumb.rotation.z = -0.7;
  hand.rotation.y = 0.4;
  g.add(hand);
  // Rock Garden sculptures.
  const mosaic = ['#d33a2c', '#2f6fd0', '#f2c418', '#f2efe8', '#2e9b48'];
  for (let i = 0; i < 18; i++) {
    const x = -95 + (i % 6) * 7;
    const z = -40 + Math.floor(i / 6) * 8;
    simpleFigure(g, mosaic[i % mosaic.length], x, 0, z, 1.1);
    c.circle(x, z, 0.6);
  }
  for (let i = 0; i < 6; i++) mound(g, 2.5, '#8c8579', -110 + i * 4, -56, 0.7);
  c.box(-100, -56, 26, 5);
  // Concrete Assembly building with its hyperbolic tower.
  box(g, 40, 14, 30, '#b8b3a8', 70, 0, -40);
  cyl(g, 6, 8, 12, '#b8b3a8', 70, 14, -40, 20);
  box(g, 44, 1.5, 8, '#a8a398', 70, 12, -21);
  c.box(70, -40, 40, 30);
  return { core: 30, boxes: [{ minX: -120, maxX: 95, minZ: -62, maxZ: 25 }], top: 26 };
}

const BUILDERS = {
  temple, gopuram, domePalace, gateway, charminar, goldenTemple, statue, hawaMahal, monastery, church,
  lake, falls, rootBridge, stupa, pagoda, nagaVillage, kaziranga, sarovar, backwaters, fort, cellularJail,
  colonial, lagoon, openHand,
};

// ---------- What each state looks like ----------
const GOPURAM_COLORS = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71', '#e67e22', '#9b59b6'];

export const STATE_VISUALS = {
  'andhra-pradesh': { terrain: 'plain', build: ['gopuram', { towers: 'front', colors: ['#f5f0e6', '#e9d9a6'], goldenDome: true, height: 44 }] },
  'arunachal-pradesh': { terrain: 'snowhill', build: ['monastery', {}] },
  assam: { terrain: 'green', build: ['kaziranga', {}] },
  bihar: { terrain: 'plain', build: ['temple', { color: '#b7a07a', height: 52, base: 14, small: true, tiers: 9 }] },
  chhattisgarh: { terrain: 'forest', build: ['falls', { width: 110, height: 28, water: '#c9b08a', pool: '#8a7a5a', horseshoe: true }] },
  goa: { terrain: 'coast', build: ['church', { color: '#a65a3a', roof: '#7a3d2a', trim: '#e9d3a3' }] },
  gujarat: { terrain: 'dry', build: ['statue', { height: 120, color: '#7a6a52', pose: 'standing' }] },
  haryana: { terrain: 'farm', build: ['sarovar', {}] },
  'himachal-pradesh': { terrain: 'snowhill', trees: 'pine-dense', build: ['pagoda', {}] },
  jharkhand: { terrain: 'forest', build: ['falls', { width: 26, height: 60, water: '#dbe9f2', pool: '#4f8fb5' }] },
  karnataka: { terrain: 'plain', build: ['domePalace', { color: '#e2cfa3', dome: '#b8463a', size: 32, sideDomes: true, chhatris: true, bulbs: true, plinth: '#cbbd9f' }] },
  kerala: { terrain: 'tropical', build: ['backwaters', {}] },
  'madhya-pradesh': { terrain: 'dry', build: ['stupa', {}] },
  maharashtra: { terrain: 'city', build: ['gateway', { color: '#c9a77c' }] },
  manipur: { terrain: 'hill', build: ['lake', { items: 'phumdis', color: '#4a8a9a', r: 90 }] },
  meghalaya: { terrain: 'hill', build: ['rootBridge', {}] },
  mizoram: { terrain: 'hill', build: ['church', { color: '#f5f5f5', roof: '#c0392b', towers: true }] },
  nagaland: { terrain: 'hill', build: ['nagaVillage', {}] },
  odisha: { terrain: 'coast', build: ['temple', { color: '#8a6f55', plinth: '#7a6048', height: 30, base: 18, tiers: 5, bigPorch: true, wheels: true, top: '#8a6f55' }] },
  punjab: { terrain: 'farm', build: ['goldenTemple', {}] },
  rajasthan: { terrain: 'desert', build: ['hawaMahal', {}] },
  sikkim: { terrain: 'snowhill', build: ['statue', { height: 40, color: '#d4a017', pose: 'seated' }] },
  'tamil-nadu': { terrain: 'plain', trees: 'palm', build: ['gopuram', { towers: 'all', colors: GOPURAM_COLORS, height: 52 }] },
  telangana: { terrain: 'city', build: ['charminar', {}] },
  tripura: { terrain: 'green', build: ['domePalace', { color: '#f7f7f5', dome: '#eeeeee', size: 30, sideDomes: true, pool: true, plinth: '#e8e8e8' }] },
  'uttar-pradesh': { terrain: 'plain', build: ['domePalace', { color: '#f4f1ea', dome: '#f7f5f0', size: 32, octagon: true, minarets: true, chhatris: true, pool: true }] },
  uttarakhand: { terrain: 'snow', build: ['temple', { color: '#8d8a85', plinth: '#7d7a75', height: 26, base: 12, tiers: 6, top: '#c9a227' }] },
  'west-bengal': { terrain: 'city', build: ['domePalace', { color: '#f5f3ee', dome: '#f5f3ee', size: 32, chhatris: true, pool: true, finial: '#2b2b2b' }] },
  'andaman-nicobar': { terrain: 'beach', build: ['cellularJail', {}] },
  chandigarh: { terrain: 'city', build: ['openHand', {}] },
  'dnh-daman-diu': { terrain: 'coast', build: ['fort', { color: '#9c8f7a' }] },
  'jammu-kashmir': { terrain: 'snowhill', trees: 'chinar', build: ['lake', { items: 'houseboats', color: '#3d7ea6', r: 90 }] },
  ladakh: { terrain: 'colddesert', build: ['monastery', { mound: true }] },
  lakshadweep: { terrain: 'beach', build: ['lagoon', {}] },
  puducherry: { terrain: 'coast', build: ['colonial', {}] },
};

// ---------- Landscapes ----------
const TERRAINS = {
  plain: { ground: '#a9b870', trees: 'broad', treeCount: 70, houses: 26 },
  green: { ground: '#6fae4f', trees: 'broad', treeCount: 100, houses: 16 },
  forest: { ground: '#4f8a3c', trees: 'broad', treeCount: 170, houses: 8 },
  hill: { ground: '#6f9a4f', trees: 'pine', treeCount: 90, houses: 18, roofs: true, mountains: 'green' },
  snowhill: { ground: '#7d9c6a', trees: 'pine', treeCount: 70, houses: 12, roofs: true, mountains: 'snowcap' },
  snow: { ground: '#e6ecf0', trees: 'pine', treeCount: 30, houses: 8, roofs: true, mountains: 'snow' },
  colddesert: { ground: '#c9b79a', trees: 'none', treeCount: 0, houses: 14, mountains: 'brown', houseColors: ['#f2efe8', '#e9e3d6'] },
  desert: { ground: '#e3c48c', trees: 'broad', treeCount: 12, houses: 16, dunes: 22, houseColors: ['#e8b48a', '#d9a066', '#f0d0a0', '#e3876a'] },
  dry: { ground: '#c8b67f', trees: 'broad', treeCount: 35, houses: 22 },
  coast: { ground: '#b5bc7a', trees: 'palm', treeCount: 80, houses: 20 },
  tropical: { ground: '#5f9e45', trees: 'palm', treeCount: 130, houses: 12 },
  beach: { ground: '#efe0b9', trees: 'palm', treeCount: 70, houses: 8 },
  city: { ground: '#b5b08f', trees: 'broad', treeCount: 25, houses: 55, tall: true },
  farm: { ground: '#8fae4a', trees: 'broad', treeCount: 25, houses: 10, fields: 16 },
};
const HOUSE_COLORS = ['#e8d5b7', '#f2c6a0', '#d9a5a5', '#c8d6e5', '#f5e6ca', '#ffd8a8', '#d4e09b', '#f6bd60', '#b5c99a', '#f7a072'];
const ROOF_COLORS = ['#b5523a', '#2e7d32', '#1e5fa8', '#7a3d2a'];

export function terrainFor(id) {
  return TERRAINS[STATE_VISUALS[id]?.terrain] || TERRAINS.plain;
}

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- Building a state ----------
function makeCtx(world, group, cx, cz) {
  return {
    g: group,
    lamp: world.lampMaterial,
    box: (x, z, w, d) => world.addBox(cx + x, cz + z, w, d),
    circle: (x, z, r) => world.addCircle(cx + x, cz + z, r),
  };
}

function welcomeArch(c, state, z) {
  const { g } = c;
  for (const s of [-1, 1]) {
    box(g, 1.6, 9, 1.6, s < 0 ? '#ff9933' : '#138808', s * 12, 0, z);
    c.circle(s * 12, z, 1.1);
  }
  box(g, 26, 1.4, 1.4, '#f5f5f5', 0, 8.5, z);
  const sign = makeTextSprite(`Welcome to ${state.name}`, { size: 34, scale: 0.03, bg: 'rgba(255,255,255,0.9)', color: '#1a1a1a' });
  sign.position.set(0, 11.5, z);
  g.add(sign);
}

// Adds trees, houses, mountains, dunes and fields around a landmark. Positions are pushed to `out`
// so the world can draw them with a few instanced meshes.
function decorate(state, terrain, visuals, result, out) {
  const rand = mulberry32(hashString(state.id));
  const R = state.radius;
  const placed = [];
  const inCoreBox = (x, z, r) => (result.boxes || []).some(
    (b) => x > b.minX - r - 6 && x < b.maxX + r + 6 && z > b.minZ - r - 6 && z < b.maxZ + r + 6,
  );
  const free = (x, z, r) => {
    if (Math.hypot(x, z) < result.core + r + 8) return false;
    if (inCoreBox(x, z, r)) return false;
    if (z > -10 && Math.abs(x) < 30 + r) return false; // path from the arrival point to the landmark
    for (const o of placed) if (Math.hypot(x - o.x, z - o.z) < r + o.r + 2) return false;
    return true;
  };
  const tryPlace = (minD, maxD, r, attempts = 25) => {
    for (let i = 0; i < attempts; i++) {
      const a = rand() * Math.PI * 2;
      const d = minD + rand() * (maxD - minD);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (free(x, z, r)) {
        placed.push({ x, z, r });
        return { x, z };
      }
    }
    return null;
  };

  if (terrain.mountains && !state.island) {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + rand() * 0.3;
      const r = 40 + rand() * 35;
      const d = R * 0.95 + rand() * R * 0.2;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (z > 0 && Math.abs(x) < 110) continue; // keep the southern entrance open
      placed.push({ x, z, r });
      out.mountains.push({ x: state.x + x, z: state.z + z, r, h: 70 + rand() * 110, type: terrain.mountains });
    }
  }
  for (let i = 0; i < (terrain.fields || 0); i++) {
    const a = rand() * Math.PI * 2;
    const d = R * 0.45 + rand() * R * 0.45;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (z > -10 && Math.abs(x) < 60) continue;
    out.fields.push({ x: state.x + x, z: state.z + z, w: 30 + rand() * 30, d: 20 + rand() * 25, color: rand() < 0.5 ? '#e6c229' : '#7cbf3a' });
  }
  for (let i = 0; i < (terrain.dunes || 0); i++) {
    const r = 10 + rand() * 12;
    const p = tryPlace(R * 0.35, R * 0.95, r);
    if (p) out.dunes.push({ x: state.x + p.x, z: state.z + p.z, r });
  }
  const houseColors = terrain.houseColors || HOUSE_COLORS;
  for (let i = 0; i < terrain.houses; i++) {
    const w = 6 + rand() * 7;
    const d = 6 + rand() * 7;
    const h = terrain.tall ? 8 + rand() * 18 : 4 + rand() * 5;
    const p = tryPlace(R * 0.3, R * 0.85, Math.hypot(w, d) / 2);
    if (!p) continue;
    out.houses.push({
      x: state.x + p.x, z: state.z + p.z, w, d, h,
      color: houseColors[Math.floor(rand() * houseColors.length)],
      roof: terrain.roofs ? ROOF_COLORS[Math.floor(rand() * ROOF_COLORS.length)] : null,
    });
  }
  const treeType = visuals.trees === 'pine-dense' ? 'pine' : visuals.trees || terrain.trees;
  const treeCount = visuals.trees === 'pine-dense' ? 160 : terrain.treeCount;
  if (treeType !== 'none') {
    for (let i = 0; i < treeCount; i++) {
      const p = tryPlace(R * 0.2, R * 0.98, 1.5, 8);
      if (!p) continue;
      out.trees.push({ x: state.x + p.x, z: state.z + p.z, type: treeType, s: 0.8 + rand() * 0.7, rot: rand() * Math.PI * 2 });
    }
  }
}

// Builds one state into `parent` (defaults to the world). Returns { group, ...landmark info }.
export function buildState(world, state, out, parent = world.root) {
  const visuals = STATE_VISUALS[state.id];
  if (!visuals) throw new Error(`No visuals for state ${state.id}`);
  const terrain = terrainFor(state.id);
  const group = new THREE.Group();
  group.position.set(state.x, 0, state.z);
  parent.add(group);
  const c = makeCtx(world, group, state.x, state.z);

  disc(group, state.radius, terrain.ground, 0, 0, 0.02);
  const [name, params] = visuals.build;
  const result = BUILDERS[name](c, params);
  welcomeArch(c, state, state.radius * 0.7 - 30);
  decorate(state, terrain, visuals, result, out);

  const label = makeTextSprite(state.name, { size: 44, scale: 0.07, bg: 'rgba(255,153,51,0.85)', color: '#1a1a1a' });
  label.position.set(0, result.top + 12, 0);
  group.add(label);
  return { ...result, group };
}

// Draws decorations (trees, houses, mountains, ...) with a handful of instanced meshes, into `parent`.
export function buildDecorations(world, out, parent = world.root) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const color = new THREE.Color();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const add = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };

  // Houses.
  if (out.houses.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const houses = add(new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), out.houses.length));
    out.houses.forEach((h, i) => {
      houses.setMatrixAt(i, m.makeScale(h.w, h.h, h.d).setPosition(h.x, 0, h.z));
      houses.setColorAt(i, color.set(h.color));
      world.addBox(h.x, h.z, h.w, h.d);
    });
    const roofed = out.houses.filter((h) => h.roof);
    if (roofed.length) {
      const rgeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
      rgeo.rotateY(Math.PI / 4);
      rgeo.translate(0, 0.5, 0);
      const roofs = add(new THREE.InstancedMesh(rgeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), roofed.length));
      roofed.forEach((h, i) => {
        roofs.setMatrixAt(i, m.makeScale(h.w * 1.15, 3, h.d * 1.15).setPosition(h.x, h.h, h.z));
        roofs.setColorAt(i, color.set(h.roof));
      });
    }
  }

  // Trees.
  const byType = (t) => out.trees.filter((tr) => tr.type === t);
  const broad = [...byType('broad'), ...byType('chinar')];
  if (broad.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 3, 6);
    trunkGeo.translate(0, 1.5, 0);
    const trunks = add(new THREE.InstancedMesh(trunkGeo, M('#6b4a2f'), broad.length));
    const leaves = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), broad.length));
    broad.forEach((t, i) => {
      trunks.setMatrixAt(i, m.makeScale(t.s, t.s, t.s).setPosition(t.x, 0, t.z));
      leaves.setMatrixAt(i, m.makeScale(t.s, t.s * 0.9, t.s).setPosition(t.x, 4.2 * t.s, t.z));
      leaves.setColorAt(i, t.type === 'chinar' ? color.setHSL(0.03 + (i % 5) * 0.012, 0.65, 0.45) : color.setHSL(0.27 + (i % 7) * 0.012, 0.5, 0.33));
      world.addCircle(t.x, t.z, 0.45 * t.s);
    });
  }
  const pines = byType('pine');
  if (pines.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2, 6);
    trunkGeo.translate(0, 1, 0);
    const coneGeo = new THREE.ConeGeometry(2.2, 6, 7);
    coneGeo.translate(0, 5, 0);
    const trunks = add(new THREE.InstancedMesh(trunkGeo, M('#5a4030'), pines.length));
    const tops = add(new THREE.InstancedMesh(coneGeo, M('#2f5d3a', { flatShading: true }), pines.length));
    pines.forEach((t, i) => {
      m.makeScale(t.s, t.s * 1.3, t.s).setPosition(t.x, 0, t.z);
      trunks.setMatrixAt(i, m);
      tops.setMatrixAt(i, m);
      world.addCircle(t.x, t.z, 0.4 * t.s);
    });
  }
  const palms = byType('palm');
  if (palms.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.35, 8, 6);
    trunkGeo.translate(0, 4, 0);
    const frondGeo = new THREE.BoxGeometry(0.9, 0.12, 4.2);
    frondGeo.translate(0, 0, 2.1);
    const trunks = add(new THREE.InstancedMesh(trunkGeo, M('#8a6a45'), palms.length));
    const fronds = add(new THREE.InstancedMesh(frondGeo, M('#3d8b3d'), palms.length * 6));
    const e = new THREE.Euler();
    palms.forEach((t, i) => {
      trunks.setMatrixAt(i, m.makeScale(t.s, t.s, t.s).setPosition(t.x, 0, t.z));
      for (let k = 0; k < 6; k++) {
        e.set(0.45, t.rot + (k / 6) * Math.PI * 2, 0, 'YXZ');
        q.setFromEuler(e);
        pos.set(t.x, 8 * t.s, t.z);
        scl.set(t.s, t.s, t.s);
        fronds.setMatrixAt(i * 6 + k, m.compose(pos, q, scl));
      }
      world.addCircle(t.x, t.z, 0.35 * t.s);
    });
  }

  // Mountains (with snow caps on high ones).
  if (out.mountains.length) {
    const geo = new THREE.ConeGeometry(1, 1, 9);
    geo.translate(0, 0.5, 0);
    const mats = { green: '#5d7a4a', snowcap: '#6f6a62', snow: '#d9e2e8', brown: '#8f7a62' };
    const mtns = add(new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), out.mountains.length));
    const capped = out.mountains.filter((mt) => mt.type !== 'green');
    const caps = capped.length ? add(new THREE.InstancedMesh(geo, M('#f7fbff', { flatShading: true }), capped.length)) : null;
    out.mountains.forEach((mt, i) => {
      mtns.setMatrixAt(i, m.makeScale(mt.r, mt.h, mt.r).setPosition(mt.x, 0, mt.z));
      mtns.setColorAt(i, color.set(mats[mt.type]));
      world.addCircle(mt.x, mt.z, mt.r * 0.85);
    });
    capped.forEach((mt, i) => {
      // The top 35% of the cone, slightly larger so it sits on the surface.
      const f = 0.35;
      caps.setMatrixAt(i, m.makeScale(mt.r * f * 1.04, mt.h * f, mt.r * f * 1.04).setPosition(mt.x, mt.h * (1 - f) + 0.05, mt.z));
    });
  }

  // Sand dunes and farm fields.
  if (out.dunes.length) {
    const dunes = add(new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#d9b779'), out.dunes.length));
    out.dunes.forEach((d, i) => {
      dunes.setMatrixAt(i, m.makeScale(d.r, d.r * 0.3, d.r * 0.7).setPosition(d.x, 0, d.z));
      world.addCircle(d.x, d.z, d.r * 0.6);
    });
  }
  if (out.fields.length) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const fields = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), out.fields.length);
    fields.receiveShadow = true;
    out.fields.forEach((f, i) => {
      fields.setMatrixAt(i, m.makeScale(f.w, 1, f.d).setPosition(f.x, 0.04, f.z));
      fields.setColorAt(i, color.set(f.color));
    });
    parent.add(fields);
  }
}
