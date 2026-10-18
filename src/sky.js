// DOWNRIVER — sky dome, sun/moon day cycle, clouds, stars.
// Owns: scene fog color, hemisphere + directional light, tone exposure.
// Rain (W.wet, from weather.js) pulls everything toward a soft overcast.
import * as THREE from "three";
import { K, G } from "./game.js";
import { W } from "./world.js";
import { vnoise } from "./art/noise.js";

export const SKY = { dayness: 1, night: 0, phase: 0.34 };

let dome, domeU, clouds = [], cloudMat;

// key colours across a day. sunI/hemiI are tuned for the post pipeline.
const STOPS = [
  { t: 0.00, zen: 0x101a33, hor: 0x2c3a5e, fog: 0x26324f, sunC: 0x9fb2ff, sunI: 0.45, hemiI: 0.42, expo: 1.05 },
  { t: 0.22, zen: 0x141e3a, hor: 0x34406a, fog: 0x2b3554, sunC: 0x9fb2ff, sunI: 0.45, hemiI: 0.42, expo: 1.05 },
  { t: 0.285, zen: 0x55688f, hor: 0xffad78, fog: 0xd99d6e, sunC: 0xffb36e, sunI: 1.5, hemiI: 0.6, expo: 1.0 },
  { t: 0.36, zen: 0x86b2c8, hor: 0xf6d7ae, fog: 0xe8c99c, sunC: 0xffe2b8, sunI: 2.4, hemiI: 0.85, expo: 1.0 },
  { t: 0.50, zen: 0x7fb3cc, hor: 0xf3dfbe, fog: 0xead3ad, sunC: 0xfff0d8, sunI: 2.8, hemiI: 0.95, expo: 0.98 },
  { t: 0.64, zen: 0x86b0c6, hor: 0xf6d5a8, fog: 0xe9c79a, sunC: 0xffdcb0, sunI: 2.4, hemiI: 0.85, expo: 1.0 },
  { t: 0.715, zen: 0x5c5f92, hor: 0xff905a, fog: 0xd98c62, sunC: 0xffa056, sunI: 1.5, hemiI: 0.55, expo: 1.02 },
  { t: 0.78, zen: 0x141e3a, hor: 0x34406a, fog: 0x2b3554, sunC: 0x9fb2ff, sunI: 0.45, hemiI: 0.42, expo: 1.05 },
  { t: 1.00, zen: 0x101a33, hor: 0x2c3a5e, fog: 0x26324f, sunC: 0x9fb2ff, sunI: 0.45, hemiI: 0.42, expo: 1.05 },
];
const OVERCAST = { zen: new THREE.Color(0x8d9aa3), hor: new THREE.Color(0xb7b2a6), fog: new THREE.Color(0xa9a59b) };

const cA = new THREE.Color(), cB = new THREE.Color();
function seg(phase) {
  let i = 0;
  while (STOPS[i + 1].t < phase) i++;
  const a = STOPS[i], b = STOPS[i + 1];
  return [a, b, (phase - a.t) / (b.t - a.t || 1)];
}
function sample(phase, key, out) {
  const [a, b, f] = seg(phase);
  cA.set(a[key]); cB.set(b[key]);
  return out.copy(cA).lerp(cB, f);
}
function num(phase, key) {
  const [a, b, f] = seg(phase);
  return a[key] + (b[key] - a[key]) * f;
}

function cloudGeo(seed) {
  const parts = [];
  const n = 6 + Math.floor(vnoise(seed, 1) * 5);
  for (let i = 0; i < n; i++) {
    const r = 3 + vnoise(seed + i, 2) * 3.4;
    const g = new THREE.IcosahedronGeometry(r, 1);
    const x = (i - n / 2) * 3.1 + (vnoise(seed, i) - 0.5) * 2;
    const y = (1 - Math.abs(i - n / 2) / n) * 2.4 + vnoise(seed + 3, i) * 1.2;
    g.translate(x, y, (vnoise(seed + 7, i) - 0.5) * 5);
    parts.push(g);
  }
  // merge
  let count = 0;
  for (const p of parts) count += p.attributes.position.count;
  const pos = new Float32Array(count * 3);
  let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o); o += p.attributes.position.array.length; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  // flat bottoms, lit crowns
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    let y = pos[i * 3 + 1];
    if (y < 0.2) { y = 0.2 + (y - 0.2) * 0.12; pos[i * 3 + 1] = y; }
    const k = THREE.MathUtils.clamp((y - 0.2) / 5, 0, 1);
    col[i * 3] = 0.78 + k * 0.22; col[i * 3 + 1] = 0.76 + k * 0.24; col[i * 3 + 2] = 0.78 + k * 0.2;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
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
    wet: { value: 0 },
    uTime: { value: 0 },
  };
  dome = new THREE.Mesh(
    new THREE.SphereGeometry(470, 32, 16),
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
        uniform float sunGlow, night, wet, uTime;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.5));
          // warm haze band hugging the horizon
          col = mix(col, horizonColor * 1.06, smoothstep(0.18, 0.0, abs(d.y - 0.03)) * 0.5);
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          float disc = smoothstep(0.9993, 0.9997, sd);
          col += sunColor * (disc * 3.0 + pow(sd, 18.0) * 0.35 + pow(sd, 4.0) * 0.1) * sunGlow * (1.0 - wet * 0.85);
          if (night > 0.01) {
            vec3 cell = floor(d * 260.0);
            float hsh = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            float star = step(0.9965, hsh) * night * smoothstep(0.05, 0.3, d.y) * (1.0 - wet);
            col += vec3(1.0, 0.97, 0.9) * star * (0.5 + 0.5 * sin(uTime * 1.6 + hsh * 40.0));
            // the milky band
            float band = smoothstep(0.25, 0.0, abs(d.x * 0.7 + d.z * 0.3 - 0.1)) * smoothstep(0.1, 0.6, d.y);
            col += vec3(0.16, 0.18, 0.26) * band * night * 0.35 * (1.0 - wet);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  dome.renderOrder = -1;
  W.scene.add(dome);

  cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.92, fog: false, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(cloudGeo(i * 13.1), cloudMat);
    m.position.set(-60 + (i % 4) * 40 + Math.sin(i * 13) * 10, 62 + (i % 5) * 9, (i / 16) * 520 - 60);
    m.scale.set(1.6, 0.8 + (i % 3) * 0.15, 1.1);
    m.userData.speed = 0.8 + (i % 3) * 0.35;
    W.scene.add(m);
    clouds.push(m);
  }
}

const fogCol = new THREE.Color(), tmp = new THREE.Color(), white = new THREE.Color(0xfff2dd);

export function updateSky(dt) {
  G.dayT = (G.dayT + dt) % K.DAY_LEN;
  const phase = G.dayT / K.DAY_LEN;
  SKY.phase = phase;
  const wet = W.wet || 0;

  const a = (phase - 0.25) * Math.PI * 2;
  const el = Math.sin(a), az = Math.cos(a);
  SKY.dayness = THREE.MathUtils.smoothstep(el, -0.08, 0.22);
  SKY.night = 1 - SKY.dayness;
  W.nightFactor = SKY.night;
  W.dayness = SKY.dayness;
  // dawn low water: bars surface, snappers sleep — the safe hour
  W.lowWater = phase > 0.25 && phase < 0.40;
  if (G.dayT < dt * 1.5 && dt > 0) { G.dayCount++; G.dirty = true; } // wrapped: new day

  const p = G.player;
  // sun anchored to a QUANTIZED player position — a continuously tracking
  // sun makes every shadow crawl while you walk
  const ax = Math.round(p.x / 12) * 12;
  const azp = Math.round(p.z / 12) * 12;
  const lift = Math.max(Math.abs(el), 0.12);
  W.sun.position.set(ax + az * 60 + 34, lift * 85 + 10, azp + 26);
  W.sun.target.position.set(ax, 0, azp);
  W.sun.intensity = num(phase, "sunI") * (1 - wet * 0.72);
  sample(phase, "sunC", W.sun.color);
  W.hemi.intensity = num(phase, "hemiI") * (1 + wet * 0.25);
  W.hemi.color.copy(sample(phase, "zen", tmp)).lerp(white, SKY.dayness * 0.75);
  W.hemi.groundColor.set(0xd58a55).multiplyScalar(0.3 + SKY.dayness * 0.7);
  if (W.bounce) W.bounce.intensity = (0.15 + SKY.dayness * 0.3) * (1 - wet * 0.5);
  W.renderer.toneMappingExposure = num(phase, "expo");

  sample(phase, "fog", fogCol);
  fogCol.lerp(tmp.copy(OVERCAST.fog).multiplyScalar(0.35 + SKY.dayness * 0.65), wet * 0.75);
  W.scene.fog.color.copy(fogCol);
  W.scene.fog.near = 60 - wet * 30;
  W.scene.fog.far = 250 - wet * 110;

  sample(phase, "zen", domeU.topColor.value).lerp(tmp.copy(OVERCAST.zen).multiplyScalar(0.3 + SKY.dayness * 0.7), wet * 0.8);
  sample(phase, "hor", domeU.horizonColor.value).lerp(tmp.copy(OVERCAST.hor).multiplyScalar(0.3 + SKY.dayness * 0.7), wet * 0.8);
  sample(phase, "sunC", domeU.sunColor.value);
  domeU.sunDir.value.copy(W.sun.position).sub(W.sun.target.position).normalize();
  domeU.sunGlow.value = 0.2 + SKY.dayness;
  domeU.night.value = SKY.night;
  domeU.wet.value = wet;
  domeU.uTime.value += dt;
  dome.position.copy(W.camera.position);

  cloudMat.opacity = 0.6 + SKY.dayness * 0.32;
  cloudMat.color.setHex(0xffffff)
    .lerp(tmp.set(0x2e3858), SKY.night * 0.85)
    .lerp(tmp.set(0x8a8f96), wet * 0.6);
  for (const c of clouds) {
    c.position.z += c.userData.speed * (1 + wet) * dt;
    if (c.position.z > 470) c.position.z = -70;
  }
}
