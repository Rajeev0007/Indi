// Sky, sun, moon, clouds and lighting. Follows the real time in India (IST, UTC+5:30).
import * as THREE from 'three';
import { toon, noOutline } from './style.js';

export function istHours(date = new Date()) {
  const utc = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  return (utc + 5.5) % 24;
}

export function formatIst(hours) {
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix} IST`;
}

// [sun elevation, top colour, horizon colour] keyframes, from deep night to noon.
const PALETTE = [
  [-0.35, '#050a24', '#14204a'],
  [-0.12, '#0f1a4a', '#3a3f7a'],
  [0.0, '#3a4a9a', '#ff8a5c'],
  [0.12, '#4f86d6', '#ffc58a'],
  [0.35, '#3f8fe0', '#bfe3ff'],
  [1.0, '#2f7fdc', '#d6efff'],
];
const tmpA = new THREE.Color();
const tmpB = new THREE.Color();
function paletteAt(e, top, horizon) {
  let i = 0;
  while (i < PALETTE.length - 2 && e > PALETTE[i + 1][0]) i++;
  const [e0, t0, h0] = PALETTE[i];
  const [e1, t1, h1] = PALETTE[i + 1];
  const k = THREE.MathUtils.clamp((e - e0) / (e1 - e0), 0, 1);
  top.copy(tmpA.set(t0)).lerp(tmpB.set(t1), k);
  horizon.copy(tmpA.set(h0)).lerp(tmpB.set(h1), k);
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always at the far plane
}`;
const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunSize;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
  // Below the horizon fade to the horizon colour (hidden by fog anyway).
  col = mix(col, horizonColor * 0.9, step(d.y, 0.0));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 900.0 / sunSize) * 1.6 + pow(s, 12.0) * 0.35); // disc + glow
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, { shadows, shadowSize = 2048 }) {
    this.scene = scene;
    this.top = new THREE.Color();
    this.horizon = new THREE.Color();
    scene.fog = new THREE.Fog(this.horizon.clone(), 200, 900);

    this.uniforms = {
      topColor: { value: this.top },
      horizonColor: { value: this.horizon },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color('#fff1c9') },
      sunSize: { value: 1 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1000, 32, 16),
      noOutline(new THREE.ShaderMaterial({
        uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
      })),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this.dome = dome;
    scene.add(dome);

    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#b89a70', 1.4);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#fff4e0', 2.6);
    this.sun.castShadow = shadows;
    if (shadows) {
      this.sun.shadow.mapSize.set(shadowSize, shadowSize);
      const c = this.sun.shadow.camera;
      c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.near = 1; c.far = 600;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.06;
      this.sun.shadow.intensity = 0.55; // soft, see-through shadows
    }
    scene.add(this.sun, this.sun.target);

    this.stars = this._stars();
    scene.add(this.stars);
    this.clouds = this._clouds();
    scene.add(this.clouds);
    this.night = 0;
    this.time = 0;
  }

  _stars() {
    const count = 1200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.92 + 0.08);
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * 900;
      positions[i * 3 + 1] = Math.cos(phi) * 900;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * 900;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = noOutline(new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  // Puffy low-poly clouds in a ring around the player, drifting slowly.
  _clouds() {
    const group = new THREE.Group();
    const mat = noOutline(toon('#ffffff', { transparent: true, opacity: 0.95, fog: false }));
    this.cloudMat = mat;
    const geo = new THREE.IcosahedronGeometry(1, 1);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const cloud = new THREE.Group();
      const puffs = 4 + Math.floor(rand() * 4);
      for (let k = 0; k < puffs; k++) {
        const m = new THREE.Mesh(geo, mat);
        const s = 14 + rand() * 16;
        m.scale.set(s * 1.4, s * 0.8, s);
        m.position.set((k - puffs / 2) * 16 + rand() * 6, rand() * 6, rand() * 12 - 6);
        cloud.add(m);
      }
      const a = (i / 26) * Math.PI * 2 + rand() * 0.2;
      const d = 450 + rand() * 300;
      cloud.position.set(Math.cos(a) * d, 160 + rand() * 120, Math.sin(a) * d);
      cloud.userData.speed = 2 + rand() * 3;
      group.add(cloud);
    }
    return group;
  }

  // Returns the night factor (0 = full day, 1 = full night).
  update(hours, center, dt = 0.016) {
    this.time += dt;
    const angle = ((hours - 6) / 12) * Math.PI; // 6:00 sunrise, 18:00 sunset
    const elevation = Math.sin(angle);
    paletteAt(elevation, this.top, this.horizon);
    this.scene.fog.color.copy(this.horizon);

    const night = THREE.MathUtils.clamp((0.1 - elevation) / 0.3, 0, 1);
    this.night = night;

    // Sun by day, moon (opposite side, dim and blue) by night.
    const dir = new THREE.Vector3(Math.cos(angle), Math.abs(elevation) + 0.12, 0.35).normalize();
    if (elevation < 0) dir.x = -dir.x;
    this.uniforms.sunDir.value.copy(dir);
    this.uniforms.sunColor.value.set(elevation < 0 ? '#c9d6ff' : elevation < 0.25 ? '#ffb070' : '#fff1c9');
    this.uniforms.sunSize.value = elevation < 0 ? 0.7 : 1;
    this.sun.position.copy(center).addScaledVector(dir, 300);
    this.sun.target.position.copy(center);
    this.sun.color.set(elevation < 0 ? '#8fa8ff' : elevation < 0.25 ? '#ffb27a' : '#fff1d6');
    this.sun.intensity = elevation < 0 ? 0.45 : 0.8 + Math.min(elevation, 0.5) * 3.4;
    this.hemi.intensity = 0.55 + (1 - night) * 1.0;
    this.hemi.color.copy(this.top).lerp(tmpA.set('#fff6e8'), 0.7);
    this.dome.position.copy(center);
    this.stars.material.opacity = night;
    this.stars.position.copy(center);

    // Clouds: tinted by the time of day, slowly drifting around the player.
    this.cloudMat.color.copy(tmpA.set('#ffffff')).lerp(this.horizon, 0.35).lerp(tmpB.set('#3a4370'), night * 0.7);
    this.clouds.position.set(center.x, 0, center.z);
    for (const c of this.clouds.children) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 800) c.position.x -= 1600;
    }
    return night;
  }
}
