// The game's look: cel-shaded ("toon") materials with soft light bands, used by every model.
import * as THREE from 'three';

// Four light bands: shadow, mid, light, highlight.
const bands = new Uint8Array([150, 200, 235, 255]);
export const GRADIENT = new THREE.DataTexture(bands, bands.length, 1, THREE.RedFormat);
GRADIENT.minFilter = THREE.NearestFilter;
GRADIENT.magFilter = THREE.NearestFilter;
GRADIENT.generateMipmaps = false;
GRADIENT.needsUpdate = true;

// Drop-in replacement for MeshLambertMaterial / MeshStandardMaterial options.
export function toon(color, opts = {}) {
  const { flatShading, roughness, metalness, ...rest } = opts;
  void flatShading; void roughness; void metalness;
  return new THREE.MeshToonMaterial({ color, gradientMap: GRADIENT, ...rest });
}

// Cel-style dark outline ("inverted hull"): a slightly bigger, inside-out, dark copy of each mesh.
// Used on characters and items so they stand out from the world. Cheap and works on phones.
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: '#1b1424', side: THREE.BackSide });
// Graphics quality, set once at start: 'high' | 'medium' | 'low'.
export const settings = { quality: 'high' };

export function addOutline(root, thickness = 0.03) {
  if (settings.quality === 'low') return;
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline && !o.material.userData?.noOutline && !o.material.transparent) meshes.push(o); });
  for (const m of meshes) {
    m.geometry.computeBoundingSphere();
    const r = m.geometry.boundingSphere?.radius || 1;
    const hull = new THREE.Mesh(m.geometry, OUTLINE_MAT);
    hull.userData.isOutline = true;
    // Same thickness on small and big parts: scale relative to the part's size.
    const k = 1 + thickness / Math.max(r * Math.max(m.scale.x, m.scale.y, m.scale.z), 0.02);
    hull.scale.setScalar(k);
    hull.position.copy(m.geometry.boundingSphere.center).multiplyScalar(1 - k);
    hull.castShadow = false;
    hull.raycast = () => {};
    m.add(hull);
  }
}

// Mark a material so addOutline never outlines meshes using it.
export function noOutline(material) {
  material.userData.noOutline = true;
  return material;
}

// ---------- Painted surface textures (made in code, no image files) ----------
const texCache = new Map();
function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
function makeSurface(kind) {
  if (typeof document === 'undefined' || !document.createElement('canvas').getContext) return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  if (!x || !x.fillRect) return null;
  const r = rng(kind.length * 977 + 13);
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, size, size);
  const dot = (cx, cy, rad, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill(); };
  if (kind === 'grass') {
    for (let i = 0; i < 60; i++) dot(r() * size, r() * size, 10 + r() * 26, `rgba(${r() < 0.5 ? '0,40,0' : '255,255,200'},${0.04 + r() * 0.05})`);
    for (let i = 0; i < 900; i++) {
      const px = r() * size; const py = r() * size; const h = 3 + r() * 5;
      x.strokeStyle = r() < 0.5 ? 'rgba(20,70,10,0.22)' : 'rgba(255,255,210,0.28)';
      x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - h); x.stroke();
    }
  } else if (kind === 'stone') {
    const t = size / 4;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const off = gy % 2 ? t / 2 : 0;
        const v = 225 + Math.floor(r() * 30);
        x.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
        x.fillRect(gx * t + off + 2, gy * t + 2, t - 4, t - 4);
        if (off) x.fillRect(off - t + 2, gy * t + 2, t - 4, t - 4);
      }
    }
    x.globalCompositeOperation = 'destination-over';
    x.fillStyle = '#b9b0a4';
    x.fillRect(0, 0, size, size);
    x.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 400; i++) dot(r() * size, r() * size, r() * 1.4, 'rgba(0,0,0,0.12)');
  } else if (kind === 'asphalt') {
    for (let i = 0; i < 2500; i++) dot(r() * size, r() * size, r() * 1.3, r() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.18)');
  } else if (kind === 'water') {
    for (let i = 0; i < 70; i++) {
      x.strokeStyle = `rgba(255,255,255,${0.12 + r() * 0.18})`;
      x.lineWidth = 2;
      const px = r() * size; const py = r() * size; const w = 10 + r() * 24;
      x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + w / 2, py - 4, px + w, py); x.stroke();
    }
  } else {
    for (let i = 0; i < 80; i++) dot(r() * size, r() * size, 6 + r() * 18, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`);
    for (let i = 0; i < 600; i++) dot(r() * size, r() * size, r() * 1.2, 'rgba(0,0,0,0.1)');
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Guess the surface type from a ground colour.
export function surfaceKind(color) {
  const c = new THREE.Color(color);
  const hsl = {};
  c.getHSL(hsl);
  if (hsl.h > 0.5 && hsl.h < 0.62 && hsl.s > 0.3) return 'water';
  if (hsl.l < 0.3 && hsl.s < 0.2) return 'asphalt';
  if (hsl.h > 0.15 && hsl.h < 0.45 && hsl.s > 0.18) return 'grass';
  if (hsl.s < 0.3 && hsl.l > 0.6) return 'stone';
  return 'soil';
}

// A material for a flat ground piece that is `w` x `d` metres, with the texture tiled every `tile` metres.
const flatCache = new Map();
export function groundMaterial(color, w, d, { tile, ...opts } = {}) {
  const kind = surfaceKind(color);
  if (!texCache.has(kind)) texCache.set(kind, makeSurface(kind));
  const base = texCache.get(kind);
  const t = tile || { grass: 12, stone: 6, asphalt: 8, water: 14, soil: 14 }[kind];
  // meters: geometry UVs are already in metres (ShapeGeometry), so tile by 1/t.
  const rx = opts.meters ? 1 / t : Math.max(1, Math.round(w / t));
  const ry = opts.meters ? 1 / t : Math.max(1, Math.round(d / t));
  delete opts.meters;
  const key = `${color}|${rx}|${ry}|${JSON.stringify(opts)}`;
  if (flatCache.has(key)) return flatCache.get(key);
  const mat = toon(color, opts);
  if (base) {
    const tex = base.clone();
    tex.repeat.set(rx, ry);
    tex.needsUpdate = true;
    mat.map = tex;
  }
  flatCache.set(key, mat);
  return mat;
}
