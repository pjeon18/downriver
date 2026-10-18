// DOWNRIVER — weather. Rain is one variable that touches many systems:
// wet rock and water (shaders), overcast sky (sky.js), crops grow at double
// speed, fish bite faster, snappers hunt wider, the cold makes you hungrier.
// A rainbow hangs over the canyon after a daytime storm.
import * as THREE from "three";
import { G } from "./game.js";
import { W } from "./world.js";
import { toast } from "./hud.js";

export const WX = { rain: false, timer: 40, rainbow: 0 };
let rain = null, bow = null;

const DROPS = 1600;

export function initWeather() {
  // rain: line segments animated entirely in the vertex shader
  const seeds = new Float32Array(DROPS * 2 * 3);
  const ends = new Float32Array(DROPS * 2);
  for (let i = 0; i < DROPS; i++) {
    const sx = Math.random(), sy = Math.random(), sz = Math.random();
    for (let e = 0; e < 2; e++) {
      seeds.set([sx, sy, sz], (i * 2 + e) * 3);
      ends[i * 2 + e] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uOrigin: { value: new THREE.Vector3() }, uWet: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aEnd;
      uniform float uTime, uWet;
      uniform vec3 uOrigin;
      varying float vA;
      void main() {
        vec3 box = vec3(34.0, 24.0, 40.0);
        vec3 p = position * box;
        p.y = mod(p.y - uTime * 16.0 * (0.8 + position.x * 0.4), box.y);
        vec3 w = uOrigin + p - vec3(box.x * 0.5, 4.0, box.z * 0.3);
        // slant with the down-canyon wind; the tail trails up-wind
        w += vec3(-0.12, 0.62, -0.18) * aEnd;
        vA = uWet * (0.5 + position.z * 0.5) * step(0.0, w.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { gl_FragColor = vec4(0.82, 0.88, 0.95, vA * 0.38); }
    `,
  });
  rain = new THREE.LineSegments(geo, mat);
  rain.frustumCulled = false;
  rain.visible = false;
  W.scene.add(rain);

  // rainbow: a faint spectral arc far down the canyon
  const arc = new THREE.Mesh(
    new THREE.TorusGeometry(120, 7, 2, 80, Math.PI),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uA: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uA; varying vec3 vP;
        vec3 spec(float t){ return clamp(vec3(abs(t*6.0-3.0)-1.0, 2.0-abs(t*6.0-2.0), 2.0-abs(t*6.0-4.0)), 0.0, 1.0); }
        void main(){
          float r = length(vP.xy);
          float t = clamp((r - 113.0) / 14.0, 0.0, 1.0);
          float edge = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.82, t);
          gl_FragColor = vec4(spec(1.0 - t) * edge * uA, 1.0);
        }`,
    })
  );
  arc.position.set(0, -30, 300);
  bow = arc;
  bow.visible = false;
  W.scene.add(bow);
}

export function setRain(on, quiet) {
  if (WX.rain === on) return;
  WX.rain = on;
  WX.timer = on ? 70 + Math.random() * 110 : 160 + Math.random() * 260;
  if (!on && W.dayness > 0.6) WX.rainbow = 40;
  if (quiet) return;
  toast(on ? "RAIN — CROPS DRINK DEEP, FISH BITE FAST" : "THE RAIN PASSES");
}

export function updateWeather(dt) {
  // schedule: long dry spells, occasional storms
  WX.timer -= dt;
  if (WX.timer <= 0) {
    const next = !WX.rain && Math.random() < 0.55;
    setRain(next);
    if (!next) WX.timer = WX.rain ? WX.timer : 140 + Math.random() * 200;
    import("./net.js").then((n) => n.broadcastEdit({ op: "weather", rain: WX.rain }));
  }

  W.wet += ((WX.rain ? 1 : 0) - W.wet) * Math.min(1, dt * 0.25);
  if (W.wet < 0.002) W.wet = 0;

  rain.visible = W.wet > 0.02;
  if (rain.visible) {
    const u = rain.material.uniforms;
    u.uTime.value += dt;
    u.uWet.value = W.wet;
    u.uOrigin.value.copy(W.camera.position);
  }

  // rain is good for the garden: planted crops grow at double speed
  if (W.wet > 0.5) {
    for (const s of G.structures) if (s.type === "plot" && s.plantedAt) s.plantedAt -= dt * 1000 * W.wet;
  }

  // rainbow after a daytime storm
  if (WX.rainbow > 0) WX.rainbow -= dt;
  const ba = Math.max(0, Math.min(1, WX.rainbow / 8)) * Math.min(1, (40 - WX.rainbow) / 6) * W.dayness * (1 - W.wet);
  bow.visible = ba > 0.01;
  if (bow.visible) {
    bow.material.uniforms.uA.value = ba * 0.32;
    bow.position.z = G.player.z + 260;
  }
}
