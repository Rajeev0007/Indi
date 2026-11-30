// Day/night cycle that follows the real time in India (IST, UTC+5:30).
import * as THREE from 'three';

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

const DAY = new THREE.Color('#8ccbf0');
const SUNSET = new THREE.Color('#f08a4b');
const NIGHT = new THREE.Color('#0a1230');

export class Sky {
  constructor(scene, { shadows }) {
    this.scene = scene;
    this.color = new THREE.Color();
    scene.background = this.color;
    scene.fog = new THREE.Fog(this.color, 180, 750);

    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#6b5b3e', 1.2);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight('#fff4e0', 2.2);
    this.sun.castShadow = shadows;
    if (shadows) {
      this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera;
      c.left = -90; c.right = 90; c.top = 90; c.bottom = -90; c.near = 1; c.far = 500;
      this.sun.shadow.bias = -0.0005;
    }
    scene.add(this.sun, this.sun.target);

    this.stars = this._stars();
    scene.add(this.stars);
    this.night = 0;
  }

  _stars() {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.9 + 0.1);
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * 700;
      positions[i * 3 + 1] = Math.cos(phi) * 700;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * 700;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    return new THREE.Points(geo, mat);
  }

  // Returns the night factor (0 = full day, 1 = full night).
  update(hours, center) {
    const angle = ((hours - 6) / 12) * Math.PI; // 6:00 sunrise, 18:00 sunset
    const elevation = Math.sin(angle);

    if (elevation >= 0.3) this.color.copy(DAY);
    else if (elevation >= 0) this.color.copy(SUNSET).lerp(DAY, elevation / 0.3);
    else if (elevation >= -0.2) this.color.copy(NIGHT).lerp(SUNSET, (elevation + 0.2) / 0.2);
    else this.color.copy(NIGHT);
    this.scene.fog.color.copy(this.color);

    const night = THREE.MathUtils.clamp((0.1 - elevation) / 0.3, 0, 1);
    this.night = night;

    // Sun by day, moon (opposite side, dim and blue) by night.
    const dir = new THREE.Vector3(Math.cos(angle), Math.abs(elevation) + 0.15, 0.35).normalize();
    if (elevation < 0) dir.x = -dir.x;
    this.sun.position.copy(center).addScaledVector(dir, 250);
    this.sun.target.position.copy(center);
    this.sun.color.set(elevation < 0 ? '#8fa8ff' : elevation < 0.25 ? '#ffc58f' : '#fff4e0');
    this.sun.intensity = elevation < 0 ? 0.35 : 0.6 + Math.min(elevation, 0.5) * 3.2;
    this.hemi.intensity = 0.35 + (1 - night) * 0.9;
    this.stars.material.opacity = night;
    this.stars.position.copy(center);
    return night;
  }
}
