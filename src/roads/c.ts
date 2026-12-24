import type { Road } from '../road'

const road: Road = {
  pile: `
    float gutter = 1.0 - smoothstep(0.0, 0.2 + texture2D(uNoise, p / 41.0).g * 0.7, half0 - abs(run.y));
    float clod = texture2D(uClod, p / 1.9).b * 0.7 + texture2D(uClod, p.yx / 0.8 + 0.3).g * 0.4;
    h = max(0.0, gutter * 1.1 * open + (clod - 0.46) * 1.2 - 0.55) * 0.07;`,
  face: `
              float drift = run.y + (texture2D(uNoise, vec2(run.x / 170.0, run.y / 90.0)).r - 0.5) * 0.5;
              float a = abs(drift);
              float tyre = (exp(-pow((a - 1.35) / 0.5, 2.0)) + exp(-pow((a - 2.8) / 0.5, 2.0)) * smoothstep(3.2, 3.8, half0)) * mix(0.4, 1.0, open) * street;
              float streak = mix(0.5, texture2D(uNoise, vec2(run.x / 66.0, drift / 3.6)).g, whole);
              float thread = mix(0.5, texture2D(uNoise, vec2(run.x / 27.0, drift / 2.6) + 0.4).b, whole);
              float thick = smoothstep(0.0005, 0.01, h);
              float solid = street * open * whole;
              vec2 slab = vec2(run.x / 11.0, (run.y + 20.0) / 2.6);
              vec2 luck = fract(sin(vec2(dot(floor(slab), vec2(127.1, 311.7)), dot(floor(slab), vec2(269.5, 183.3)))) * 43758.5);
              vec2 rim = abs(fract(slab) - 0.5 - (luck - 0.5) * 0.3) * vec2(11.0, 2.6) - vec2(0.7 + luck.x * 2.6, 0.45 + luck.y * 0.45);
              float seam = max(rim.x, rim.y) + (n2.a - 0.5) * 0.05;
              float mended = step(0.8, fract(luck.x * 7.0 + luck.y * 3.0)) * solid;
              float mend = mended * (1.0 - smoothstep(-0.015, 0.015, seam));
              float joint = abs(fract(run.x / 19.0 + (n2.g - 0.5) * 0.045) - 0.5) * 19.0;
              float split = (1.0 - smoothstep(0.004, 0.02, abs(run.y - 2.05 * sign(run.y) + (texture2D(uNoise, vec2(run.x / 26.0, 0.3)).g - 0.5) * 0.3 + (n2.b - 0.5) * 0.09))) * smoothstep(0.47, 0.5, texture2D(uNoise, vec2(run.x / 150.0, 0.7)).g) * wide;
              float crack = max(1.0 - smoothstep(0.008, 0.03, joint), split) * solid * (1.0 - smoothstep(16.0, 50.0, far));
              float sealed = (1.0 - smoothstep(0.045, 0.06, joint + (n2.b - 0.5) * 0.05)) * step(0.5, fract(floor(run.x / 19.0 + 0.5) * 0.37)) * solid;
              vec3 asphalt = vec3(0.205, 0.2, 0.193) * (0.5 + 0.75 * grain.r) * (0.83 + 0.33 * texture2D(uNoise, p.yx / 14.0 + 0.31).g);
              asphalt *= mix(1.0, 0.62 + 0.12 * luck.x, mend) * (1.0 - 0.3 * mended * (1.0 - smoothstep(0.012, 0.03, abs(seam))));
              float salt = clamp(0.5 - tyre * 0.42 + (streak - 0.5) * 1.3 + (thread - 0.5) * 0.5 + (n1.g - 0.5) * 0.5 + (1.0 - smoothstep(0.1, 1.4, -gap)) * 0.4 * wide, 0.0, 1.0) * (0.55 + 0.7 * grain.r) * (1.0 - mend * 0.5);
              asphalt = mix(asphalt, vec3(0.52, 0.51, 0.5), salt * 0.5) * (1.0 - tyre * 0.1);
              float paint = step(4.0, half0) * (1.0 - smoothstep(0.055, 0.07, abs(run.y))) * step(fract(run.x / 8.0), 0.36) * open;
              asphalt = mix(asphalt, vec3(0.6, 0.6, 0.585), paint * smoothstep(0.28, 0.5, grain.r * 0.8 + (streak - 0.5) * 0.5) * 0.85);
              asphalt = mix(asphalt, vec3(0.045), max(crack * 0.75, sealed * 0.8));
              vec3 rest = mix(vec3(0.27, 0.262, 0.25), vec3(0.55, 0.55, 0.555), smoothstep(0.003, 0.03, h)) * (0.66 + 0.45 * clods.b + 0.3 * crumbs.g);
              lane = mix(asphalt, rest, thick) * (1.0 - t.r * 0.05);
              bump = stone * 0.5 * (1.0 - thick) + lump * 0.45 * thick;
              wet = (1.0 - thick) * tyre * 0.25;
              rough = 0.88 - wet * 0.5;`,
}
export default road
