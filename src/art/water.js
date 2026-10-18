// DOWNRIVER — the river. Stylised, readable water: deep teal channel,
// turquoise shallows, foam that hugs the walls and banks and streams
// downstream, sun glints, sky-tinted grazing angles.
import * as THREE from "three";
import { NOISE_GLSL } from "./noise.js";

export function waterMaterial(landings) {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.2).normalize() },
      uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
      uAmb: { value: new THREE.Color(0.8, 0.75, 0.7) },
      uSky: { value: new THREE.Color(0.95, 0.85, 0.7) },
      uNight: { value: 0 },
      uWet: { value: 0 },
      uLand: { value: landings.map((L) => new THREE.Vector2(L.z0, L.z1)) },
    },
  ]);

  return new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW;
      varying float vWave;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        float w = sin(wp.x * 0.9 + uTime * 2.1) * 0.5
                + sin(wp.z * 0.55 + uTime * 2.7) * 0.35
                + sin((wp.x + wp.z) * 0.33 + uTime * 1.2) * 0.4;
        wp.y += w * 0.045;
        vWave = w;
        vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uNight, uWet;
      uniform vec3 uSunDir, uSunCol, uAmb, uSky;
      uniform vec2 uLand[3];
      varying vec3 vW;
      varying float vWave;
      #include <fog_pars_fragment>
      ${NOISE_GLSL}

      // distance (m) to the nearest edge: canyon walls or a landing's bank
      float edgeDist(vec3 p) {
        float d = min(15.0 - p.x, p.x + 15.0);
        for (int i = 0; i < 3; i++) {
          vec2 L = uLand[i];
          float inz = step(L.x - 2.0, p.z) * step(p.z, L.y + 2.0);
          float bank = p.x + 7.5 + (dr_noise(vec2(p.z * 0.6, 3.0)) - 0.5) * 0.9;
          d = mix(d, min(d, max(bank, 0.0)), inz);
        }
        return d;
      }

      void main() {
        vec3 p = vW;
        float t = uTime;
        float ed = edgeDist(p);
        float shallow = smoothstep(4.5, 0.4, ed);

        // flow: coordinates stretched along the river, advected downstream
        vec2 fp = vec2(p.x * 0.42, p.z * 0.11 - t * 0.55);
        float flow = dr_fbm(fp + dr_fbm(fp * 1.7 + t * 0.08) * 0.8);
        float fine = dr_noise(vec2(p.x * 1.6, p.z * 0.5 - t * 2.2));

        vec3 deep = vec3(0.035, 0.27, 0.34);
        vec3 mid  = vec3(0.07, 0.48, 0.55);
        vec3 shal = vec3(0.2, 0.6, 0.6);
        vec3 col = mix(deep, mid, smoothstep(0.25, 0.75, flow));
        col = mix(col, shal, shallow * 0.85);

        // perturbed normal from the analytic wave + flow detail
        vec3 n = normalize(vec3(
          (fine - 0.5) * 0.35 + cos(p.x * 0.9 + t * 2.1) * 0.04,
          1.0,
          (flow - 0.5) * 0.45 + cos(p.z * 0.55 + t * 2.7) * 0.03));
        vec3 v = normalize(cameraPosition - p);

        // lighting: ambient + sun wrap, so the water sits in the same light as the rock
        float ndl = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
        vec3 lit = col * (uAmb * 0.62 + uSunCol * ndl * 0.38);

        // fresnel: grazing angles pick up the sky
        float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
        lit = mix(lit, uSky * (0.55 + 0.25 * (1.0 - uNight)), fres * 0.55);

        // sun glints
        vec3 h = normalize(uSunDir + v);
        float spec = pow(clamp(dot(n, h), 0.0, 1.0), 220.0) * (1.0 - uWet * 0.7);
        lit += uSunCol * spec * 2.2;

        // downstream foam streaks — stronger in the shallows and rapids
        float streak = dr_noise(vec2(p.x * 0.9, p.z * 0.22 - t * 1.4));
        float streak2 = dr_noise(vec2(p.x * 2.1 + 4.0, p.z * 0.6 - t * 2.6));
        float foam = smoothstep(0.78, 0.86, streak * 0.65 + streak2 * 0.45) * (0.35 + shallow * 0.5);

        // shore foam: a broken lace band where water meets rock or sand
        float lace = dr_noise(vec2(p.z * 1.3 - t * 0.9, p.x * 1.3 + t * 0.4));
        float band = smoothstep(0.75, 0.15, ed + (lace - 0.5) * 0.6);
        float ring = smoothstep(0.08, 0.0, abs(ed - 0.9 - sin(t * 1.3 + p.z * 0.4) * 0.25)) * 0.5;
        foam = max(foam, max(band, ring * step(0.4, lace)));

        // rain pocks
        float pock = smoothstep(0.93, 1.0, dr_noise(p.xz * 6.0 + floor(t * 9.0) * 3.1)) * uWet;
        foam = max(foam, pock * 0.6);

        vec3 foamCol = mix(vec3(0.93, 0.97, 0.96), uSky, 0.15) * (uAmb * 0.6 + uSunCol * 0.5);
        lit = mix(lit, foamCol, clamp(foam, 0.0, 1.0) * 0.85);

        // night: moonlit teal
        lit = mix(lit, lit * vec3(0.45, 0.6, 0.85), uNight * 0.35);

        gl_FragColor = vec4(lit, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}
