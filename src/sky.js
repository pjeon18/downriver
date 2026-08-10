// DOWNRIVER — sky dome, sun/moon day cycle, clouds, stars.
// Owns: scene fog color, hemisphere + directional light, tone exposure.
import * as THREE from "three";
import { K, G } from "./game.js";
import { W } from "./world.js";

export const SKY = { dayness: 1, night: 0, phase: 0.34 };

let dome, domeU, clouds = [];

const STOPS = [
  { t: 0.00, zen: 0x1a2340, hor: 0x39456b, fog: 0x2b3554, sunC: 0xa8b6ff, sunI: 0.34, hemiI: 0.46, expo: 0.98 },
  { t: 0.22, zen: 0x1a2340, hor: 0x39456b, fog: 0x2b3554, sunC: 0xa8b6ff, sunI: 0.34, hemiI: 0.46, expo: 0.98 },
  { t: 0.29, zen: 0x5f7396, hor: 0xffb987, fog: 0xd9a877, sunC: 0xffc07a, sunI: 1.00, hemiI: 0.62, expo: 1.02 },
  { t: 0.40, zen: 0xa9cbd8, hor: 0xf2e2c0, fog: 0xe7d3ac, sunC: 0xfff0d0, sunI: 1.60, hemiI: 1.05, expo: 1.08 },
  { t: 0.60, zen: 0xa9cbd8, hor: 0xf2e2c0, fog: 0xe7d3ac, sunC: 0xfff0d0, sunI: 1.60, hemiI: 1.05, expo: 1.08 },
  { t: 0.71, zen: 0x6b6a9e, hor: 0xff9e63, fog: 0xd99a70, sunC: 0xffb066, sunI: 0.95, hemiI: 0.55, expo: 1.04 },
  { t: 0.78, zen: 0x1a2340, hor: 0x39456b, fog: 0x2b3554, sunC: 0xa8b6ff, sunI: 0.34, hemiI: 0.46, expo: 0.98 },
  { t: 1.00, zen: 0x1a2340, hor: 0x39456b, fog: 0x2b3554, sunC: 0xa8b6ff, sunI: 0.34, hemiI: 0.46, expo: 0.98 },
];

const cA = new THREE.Color(), cB = new THREE.Color();
function seg(phase) {
  let i = 0;
  while (STOPS[i + 1].t < phase) i++;
  const a = STOPS[i], b = STOPS[i + 1];
  return [a, b, (phase - a.t) / (b.t - a.t || 1)];
}
function sample(phase, key, out) { // colors
  const [a, b, f] = seg(phase);
  cA.set(a[key]); cB.set(b[key]);
  return out.copy(cA).lerp(cB, f);
}
function num(phase, key) { // scalars
  const [a, b, f] = seg(phase);
  return a[key] + (b[key] - a[key]) * f;
}

export function initSky() {
  W.scene.background = null;

  domeU = {
    topColor: { value: new THREE.Color(0xa9cbd8) },
    horizonColor: { value: new THREE.Color(0xf2e2c0) },
    sunDir: { value: new THREE.Vector3(0.5, 0.5, 0) },
    sunColor: { value: new THREE.Color(0xfff0d0) },
    sunGlow: { value: 1 },
    night: { value: 0 },
    uTime: { value: 0 },
  };
  dome = new THREE.Mesh(
    new THREE.SphereGeometry(340, 28, 14),
    new THREE.ShaderMaterial({
      uniforms: domeU,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 topColor, horizonColor, sunDir, sunColor;
        uniform float sunGlow, night, uTime;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          col += sunColor * (pow(sd, 650.0) * 2.4 + pow(sd, 22.0) * 0.30) * sunGlow;
          if (night > 0.01) {
            vec3 cell = floor(d * 220.0);
            float hsh = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            float star = step(0.997, hsh) * night * smoothstep(0.03, 0.25, d.y);
            col += vec3(1.0, 0.98, 0.9) * star * (0.45 + 0.55 * sin(uTime * 1.6 + hsh * 40.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  dome.renderOrder = -1;
  W.scene.add(dome);

  // low-poly clouds drifting downstream, high above the rim
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const n = 2 + (i % 2);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + Math.sin(i * 7 + j * 3) * 1.5), mat);
      puff.position.set(j * 5 - n * 2.2, Math.sin(j * 5) * 0.8, Math.sin(j * 9) * 2);
      puff.scale.y = 0.42;
      g.add(puff);
    }
    g.position.set(-30 + (i % 3) * 28 + Math.sin(i * 13) * 8, 58 + (i % 4) * 7, (i / 9) * 400);
    g.userData.speed = 0.9 + (i % 3) * 0.4;
    W.scene.add(g);
    clouds.push(g);
  }
  SKY.cloudMat = mat;
}

const fogCol = new THREE.Color(), tmp = new THREE.Color();

export function updateSky(dt) {
  G.dayT = (G.dayT + dt) % K.DAY_LEN;
  const phase = G.dayT / K.DAY_LEN;
  SKY.phase = phase;

  const a = (phase - 0.25) * Math.PI * 2;
  const el = Math.sin(a), az = Math.cos(a);
  SKY.dayness = THREE.MathUtils.smoothstep(el, -0.08, 0.22);
  SKY.night = 1 - SKY.dayness;
  W.nightFactor = SKY.night;
  // dawn low water: bars surface, snappers sleep — the safe hour
  W.lowWater = phase > 0.25 && phase < 0.40;
  if (G.dayT < dt * 1.5 && dt > 0) { G.dayCount++; G.dirty = true; } // wrapped: new day

  const p = G.player;
  // sun (or moon) anchored to a QUANTIZED player position — a continuously
  // tracking sun makes every shadow crawl while you walk
  const ax = Math.round(p.x / 12) * 12;
  const azp = Math.round(p.z / 12) * 12;
  const lift = Math.max(Math.abs(el), 0.1);
  W.sun.position.set(ax + az * 60 + 30, lift * 80 + 8, azp + 24);
  W.sun.target.position.set(ax, 0, azp);
  W.sun.intensity = num(phase, "sunI");
  sample(phase, "sunC", W.sun.color);
  W.hemi.intensity = num(phase, "hemiI");
  W.hemi.color.copy(sample(phase, "zen", tmp)).lerp(new THREE.Color(0xfff2dd), SKY.dayness * 0.8);
  W.hemi.groundColor.set(0xc78a55).multiplyScalar(0.3 + SKY.dayness * 0.7);
  W.renderer.toneMappingExposure = num(phase, "expo");

  sample(phase, "fog", fogCol);
  W.scene.fog.color.copy(fogCol);

  sample(phase, "zen", domeU.topColor.value);
  sample(phase, "hor", domeU.horizonColor.value);
  sample(phase, "sunC", domeU.sunColor.value);
  domeU.sunDir.value.set(az * 0.7 + 0.35, Math.max(el, -0.2), 0.25).normalize();
  domeU.sunGlow.value = 0.25 + SKY.dayness;
  domeU.night.value = SKY.night;
  domeU.uTime.value += dt;

  dome.position.copy(W.camera.position);

  SKY.cloudMat.opacity = 0.55 + SKY.dayness * 0.35;
  SKY.cloudMat.color.setHex(0xffffff).lerp(new THREE.Color(0x36415f), SKY.night * 0.9);
  for (const c of clouds) {
    c.position.z += c.userData.speed * dt;
    if (c.position.z > 400) c.position.z = -20;
  }
}
