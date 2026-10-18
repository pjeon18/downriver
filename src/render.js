// DOWNRIVER — frame pipeline. HDR multisampled scene → (GTAO) → bloom →
// tone map → colour grade + vignette. Three quality tiers so laptops hold
// framerate; the choice persists per browser.
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

const QKEY = "downriver-quality";
export const R = { composer: null, quality: "high", gtao: null, bloom: null, grade: null };

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uWarm: { value: 1 },
    uNight: { value: 0 },
    uWet: { value: 0 },
    uVig: { value: 0.3 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uWarm, uNight, uWet, uVig;
    varying vec2 vUv;
    vec3 sat(vec3 c, float s) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return mix(vec3(l), c, s); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // split-tone: warm highlights, faintly cool shadows (cooler at night/rain)
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = mix(vec3(0.98, 0.99, 1.03), vec3(0.9, 0.96, 1.12), max(uNight, uWet * 0.6));
      vec3 highTint = mix(vec3(1.0), vec3(1.04, 1.0, 0.94), uWarm * (1.0 - uWet));
      c *= mix(shadowTint, highTint, smoothstep(0.15, 0.8, l));
      // gentle S-curve + saturation
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      c = sat(c, 1.08 - uWet * 0.22 - uNight * 0.1);
      // warm sky glow at the top of frame (sun spill over the rim)
      c += vec3(0.05, 0.03, 0.0) * smoothstep(0.45, 1.0, vUv.y) * (1.0 - uNight) * (1.0 - uWet);
      // vignette, feathered wide
      vec2 d = vUv - 0.5;
      c *= 1.0 - uVig * smoothstep(0.35, 0.95, length(d * vec2(1.15, 1.0)));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
};

export function loadQuality() {
  let q = null;
  try { q = localStorage.getItem(QKEY); } catch (e) { /* storage blocked */ }
  if (q !== "low" && q !== "medium" && q !== "high") {
    // sensible default: high on big-GPU desktops, medium elsewhere
    q = devicePixelRatio > 1.5 && innerWidth < 900 ? "medium" : "high";
  }
  return q;
}

export function initRender(renderer, scene, camera) {
  R.quality = loadQuality();
  R.scene = scene; R.camera = camera; R.renderer = renderer;
  build();
}

function build() {
  const { renderer, scene, camera } = R;
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  const q = R.quality;
  const pr = q === "low" ? 1 : Math.min(devicePixelRatio, q === "high" ? 2 : 1.5);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  renderer.shadowMap.type = q === "low" ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

  if (R.composer) R.composer.dispose();
  R.gtao = R.bloom = R.grade = null;
  if (q === "low") { R.composer = null; return; }

  const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, rt);
  comp.setPixelRatio(pr);
  comp.setSize(w, h);
  comp.addPass(new RenderPass(scene, camera));
  if (q === "high") {
    const ao = new GTAOPass(scene, camera, w, h);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    comp.addPass(ao);
    R.gtao = ao;
  }
  R.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.55, 0.92);
  comp.addPass(R.bloom);
  comp.addPass(new OutputPass());
  R.grade = new ShaderPass(GradeShader);
  comp.addPass(R.grade);
  R.composer = comp;
}

export function setQuality(q) {
  R.quality = q;
  try { localStorage.setItem(QKEY, q); } catch (e) { /* storage blocked */ }
  build();
}

export function resizeRender() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return;
  R.camera.aspect = w / h;
  R.camera.updateProjectionMatrix();
  R.renderer.setSize(w, h);
  if (R.composer) R.composer.setSize(w, h);
}

export function renderFrame(night, wet) {
  if (R.grade) {
    R.grade.uniforms.uNight.value = night;
    R.grade.uniforms.uWet.value = wet;
  }
  if (R.bloom) R.bloom.strength = 0.26 + night * 0.25;
  if (R.composer) R.composer.render();
  else R.renderer.render(R.scene, R.camera);
}
