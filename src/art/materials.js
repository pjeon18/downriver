// DOWNRIVER — shared materials. Every rock surface (sculpted walls, the build
// band, ledges, cobbles) uses the same world-space strata shader, so bands of
// sediment run continuously across geometry boundaries like real sandstone.
import * as THREE from "three";
import { NOISE_GLSL } from "./noise.js";

// uniforms shared by reference across every rock / grass material
export const SHARED = {
  uTime: { value: 0 },
  uWater: { value: 0 },  // current river level (waterline stain follows it)
  uWet: { value: 0 },    // 0..1 rain wetness
  uStrata: { value: null },
};

// ---------------------------------------------------------------- strata palette
// Bottom → top of a 38 m wall: oxblood mudstone, red siltstone, orange
// sandstones with pale seams, cream Navajo-style cap.
const ANCHORS = [
  [0.00, "#8e4128"], [0.06, "#a24c2d"], [0.14, "#b65a33"], [0.22, "#c4683b"],
  [0.30, "#cf7845"], [0.38, "#d9874f"], [0.46, "#cd7848"], [0.54, "#df9760"],
  [0.62, "#e6a66d"], [0.70, "#ebb47a"], [0.80, "#efc28a"], [0.90, "#f3cf9c"],
  [1.00, "#f5d8ac"],
];

function buildStrataTexture() {
  const N = 512;
  const data = new Uint8Array(N * 4);
  const c = new THREE.Color(), d = new THREE.Color();
  const srgb = { r: 0, g: 0, b: 0 };
  let seed = 91;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // per-band variation: walk the column in irregular beds
  let i = 0;
  while (i < N) {
    const bed = 3 + Math.floor(rnd() * 14);
    const t = i / (N - 1);
    let k = 0;
    while (k < ANCHORS.length - 2 && ANCHORS[k + 1][0] < t) k++;
    const [t0, c0] = ANCHORS[k], [t1, c1] = ANCHORS[k + 1];
    c.set(c0).lerp(d.set(c1), (t - t0) / (t1 - t0));
    const kind = rnd();
    if (kind < 0.12) c.offsetHSL(0, -0.08, 0.1);       // pale ash seam
    else if (kind < 0.22) c.multiplyScalar(0.8);       // dark iron seam
    else c.offsetHSL((rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05);
    // THREE.Color holds linear values; the texture is sRGB-tagged, so store sRGB bytes
    c.getRGB(srgb, THREE.SRGBColorSpace);
    for (let j = 0; j < bed && i < N; j++, i++) {
      data[i * 4] = Math.round(srgb.r * 255);
      data[i * 4 + 1] = Math.round(srgb.g * 255);
      data[i * 4 + 2] = Math.round(srgb.b * 255);
      data[i * 4 + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
SHARED.uStrata.value = buildStrataTexture();

const ROCK_FN = /* glsl */ `
  uniform sampler2D uStrata;
  uniform float uWater;
  uniform float uWet;
  uniform float uTint;
  varying vec3 vRockWorld;
  ${NOISE_GLSL}
  vec3 rockColor(vec3 wp, vec3 wn) {
    // strata height, warped so beds dip and swell along the canyon
    float warp = (dr_fbm(vec2(wp.z * 0.022, wp.x * 0.05)) - 0.5) * 3.2 + sin(wp.z * 0.011) * 1.6;
    float h = wp.y + warp;
    vec3 c = texture2D(uStrata, vec2(clamp(h / 40.0, 0.0, 1.0), 0.5)).rgb;
    // fine cross-bedding lines
    float lines = smoothstep(0.86, 1.0, abs(sin(h * 4.1 + dr_noise(wp.zy * 0.6) * 1.7)));
    c *= 1.0 - lines * 0.07;
    // desert varnish: dark vertical streaks hanging under the ledges
    float streak = dr_fbm(vec2(wp.z * 0.55 + wp.x * 0.3, wp.y * 0.035));
    float varnish = smoothstep(0.6, 0.86, streak) * smoothstep(34.0, 4.0, wp.y);
    c = mix(c, c * vec3(0.66, 0.58, 0.54), varnish * 0.45);
    // grain at two scales + broad mottling so long faces never look printed
    c *= 0.94 + 0.08 * dr_noise(wp.zy * 2.6 + wp.x) + 0.04 * dr_noise(wp.zy * 9.0);
    c *= 0.9 + 0.2 * dr_fbm(vec2(wp.z * 0.07, wp.y * 0.11));
    // vertical joints: hairline cracks at irregular spacing, broken by the beds
    float jz = wp.z * 0.42 + (dr_noise(vec2(wp.y * 0.2, wp.z * 0.05)) - 0.5) * 1.3;
    float jd = min(fract(jz), 1.0 - fract(jz));
    float jOn = step(0.5, dr_hash(vec2(floor(jz), floor(h * 0.35))));
    c *= 1.0 - smoothstep(0.03, 0.0, jd) * jOn * 0.32;
    // lichen: rare grey-green blooms on the upper walls
    float lich = smoothstep(0.74, 0.8, dr_fbm(wp.zy * 0.32 + 9.0)) * smoothstep(6.0, 14.0, wp.y);
    c = mix(c, vec3(0.58, 0.57, 0.45), lich * 0.55);
    // keep saturation in check (sunlit sandstone reads peach, not red)
    c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 0.9);
    // horizontal surfaces collect pale dust
    float up = clamp(abs(wn.y), 0.0, 1.0);
    c = mix(c, vec3(0.80, 0.62, 0.42), smoothstep(0.62, 0.9, up) * 0.55);
    // waterline: wet dark band + mineral stain just above
    float above = wp.y - uWater;
    c *= mix(0.5, 1.0, smoothstep(-0.1, 1.2, above));
    c = mix(c, c * vec3(0.78, 0.72, 0.66), smoothstep(2.6, 1.0, above) * 0.5);
    // rain darkens everything a touch
    c *= 1.0 - uWet * 0.28;
    return c * uTint;
  }
`;

const ROCK_VERT = /* glsl */ `
  vec4 drRockW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    drRockW = instanceMatrix * drRockW;
  #endif
  vRockWorld = (modelMatrix * drRockW).xyz;
`;

// tint: overall multiplier (shadowed far wall reads slightly cooler/darker)
export function rockMaterial({ tint = 1, flat = true, roughness = 0.94 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0, flatShading: flat });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uStrata = SHARED.uStrata;
    sh.uniforms.uWater = SHARED.uWater;
    sh.uniforms.uWet = SHARED.uWet;
    sh.uniforms.uTint = { value: tint };
    sh.vertexShader = "varying vec3 vRockWorld;\n" + sh.vertexShader.replace(
      "#include <worldpos_vertex>", "#include <worldpos_vertex>\n" + ROCK_VERT);
    sh.fragmentShader = ROCK_FN + sh.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       vec3 drN = normalize(cross(dFdx(vRockWorld), dFdy(vRockWorld)));
       diffuseColor.rgb *= rockColor(vRockWorld, drN);`);
    // wet rock gets a little sheen
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.45, uWet * 0.7);");
  };
  m.customProgramCacheKey = () => "rock" + tint;
  return m;
}

// vertex-coloured faceted surfaces (sand, foliage, cobbles, props)
export function vcMaterial({ roughness = 0.9, flat = true, side = THREE.FrontSide } = {}) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, flatShading: flat, side });
}

// instanced grass: wind sway in the vertex shader, normals forced up so the
// blades light like the ground they grow from
export function grassMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SHARED.uTime;
    sh.uniforms.uWet = SHARED.uWet;
    sh.vertexShader = "uniform float uTime;\nuniform float uWet;\n" + sh.vertexShader
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.0, 1.0, 0.0);")
      .replace("#include <begin_vertex>", `
        vec3 transformed = vec3(position);
        vec4 drRoot = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float drGust = sin(uTime * 1.3 + drRoot.z * 0.21) * 0.5 + 0.5;
        float drW = sin(uTime * (2.1 + uWet) + drRoot.x * 0.9 + drRoot.z * 0.45) * (0.55 + drGust * 0.6);
        float drH = position.y * position.y * 2.2;
        transformed.x += drW * drH * (0.22 + uWet * 0.15);
        transformed.z += drW * drH * 0.12;
      `);
  };
  m.customProgramCacheKey = () => "grass";
  return m;
}

// paint a geometry's vertex colours from a function(x,y,z,nx,ny,nz) -> THREE.Color
export function paint(geo, fn) {
  const p = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const cols = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    fn(c, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), i);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  return geo;
}
