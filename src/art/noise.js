// Deterministic value noise for terrain sculpting (JS side) and the matching
// GLSL source for shaders. Same lattice hash on both sides is not required —
// the shaders only add surface detail, geometry lives in JS.

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}

export const smooth = (y, h, w) => {
  const t = Math.min(1, Math.max(0, (y - (h - w)) / (2 * w)));
  return t * t * (3 - 2 * t);
};

export const NOISE_GLSL = /* glsl */ `
  float dr_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float dr_noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(dr_hash(i), dr_hash(i + vec2(1.0, 0.0)), f.x),
               mix(dr_hash(i + vec2(0.0, 1.0)), dr_hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float dr_fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * dr_noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return s / 0.9375;
  }
`;
