import type { Road } from '../road'

const road: Road = {
  pile: `
    float gutter = 1.0 - smoothstep(0.0, 0.35 + texture2D(uNoise, p / 34.0).g * 1.3, half0 - abs(run.y));
    float clod = texture2D(uClod, p / 2.3).b * 0.7 + texture2D(uClod, p.yx / 1.1 + 0.3).g * 0.4;
    h = max(0.0, gutter * 1.25 * open + (clod - 0.46) * 1.1 - 0.42) * 0.1;`,
  face: `
              float drift = run.y + (texture2D(uNoise, vec2(run.x / 170.0, run.y / 90.0)).r - 0.5) * 0.5;
              float a = abs(drift);
              float tyre = (exp(-pow((a - 1.35) / 0.42, 2.0)) + exp(-pow((a - 2.8) / 0.42, 2.0)) * smoothstep(3.2, 3.8, half0)) * mix(0.5, 1.0, open);
              float streak = mix(0.5, texture2D(uNoise, vec2(run.x / 58.0, drift / 3.1)).g, whole);
              float thread = mix(0.5, texture2D(uNoise, vec2(run.x / 23.0, drift / 2.3) + 0.4).b, whole);
              float broad = 0.1 + 0.37 * texture2D(uNoise, p.yx / 11.0 + 0.31).g;
              float thick = smoothstep(0.001, 0.012, h);
              float hollow = n1.g * 0.55 + broad * 0.7 + tyre * 0.1 + (1.0 - smoothstep(0.3, 1.5, -gap)) * 0.13;
              float pool = smoothstep(0.63, 0.67, hollow) * wide * open * (1.0 - thick);
              float damp = smoothstep(0.52, 0.64, hollow);
              float film = clamp(0.62 - tyre * 0.6 + (streak - 0.5) * 1.5 + (thread - 0.5) * 0.7, 0.0, 1.0) * (1.0 - pool);
              vec3 asphalt = vec3(0.046, 0.046, 0.048) * (0.45 + 0.95 * grain.r) * (0.78 + 0.75 * broad);
              asphalt = mix(asphalt, vec3(0.115, 0.112, 0.107) * (0.6 + 0.7 * grain.r), film * 0.5);
              float paint = step(4.0, half0) * (1.0 - smoothstep(0.055, 0.075, abs(run.y))) * step(fract(run.x / 8.0), 0.36) * open * smoothstep(0.2, 0.45, grain.r * 0.75 + thread * 0.25 - 0.12);
              asphalt = mix(asphalt, vec3(0.44, 0.44, 0.43), paint * 0.62) * (1.0 - damp * 0.3 - pool * 0.25);
              vec3 slush = mix(vec3(0.2, 0.19, 0.175), vec3(0.47, 0.465, 0.46), smoothstep(0.004, 0.05, h + (clods.b - 0.4) * 0.03)) * (0.62 + 0.55 * clods.b + 0.35 * crumbs.g);
              lane = mix(asphalt, slush, thick) * (1.0 - t.r * 0.12);
              bump = stone * 0.3 * (1.0 - thick) * (1.0 - pool) * (1.0 - damp * 0.6) + lump * 0.55 * thick;
              wet = (1.0 - thick) * (0.5 + 0.35 * damp + 0.5 * pool - film * 0.3);
              rough = mix(mix(mix(0.5, 0.36, damp) + film * 0.22, 0.07, pool), 0.62, thick);`,
}
export default road
