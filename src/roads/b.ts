import type { Road } from '../road'

const road: Road = {
  pile: `
    float drift = run.y + (texture2D(uNoise, vec2(run.x / 210.0, run.y / 90.0)).r - 0.5) * 0.9;
    float a = abs(drift);
    float first = mix(0.78, 1.35, smoothstep(3.0, 3.8, half0));
    float rut = exp(-pow((a - first) / 0.36, 2.0)) + exp(-pow((a - first - 1.45) / 0.36, 2.0)) * smoothstep(3.0, 3.6, half0) * 0.95;
    rut *= street * (0.45 + 0.55 * open) * (1.0 - uFresh * mix(0.5, 0.12, gMain));
    float streak = texture2D(uNoise, vec2(run.x / 74.0, drift / 3.4)).g * whole - 0.5 * whole;
    float thread = texture2D(uNoise, vec2(run.x / 31.0, drift / 3.9) + 0.4).b * whole - 0.5 * whole;
    float clod = texture2D(uClod, p / 2.1).b * 0.6 + texture2D(uClod, p.yx / 0.9 + 0.3).g * 0.4 - 0.42;
    float edge = 1.0 - smoothstep(0.0, 1.3, half0 - abs(run.y));
    float ridge = exp(-pow((a - first - 0.72) / 0.3, 2.0)) * step(3.0, half0);
    h = max(0.0, mix(0.04, 0.043, wide) + uFresh * 0.012 - rut * mix(0.036, 0.05, wide) + streak * 0.034 + thread * 0.02 + clod * (0.012 + 0.05 * (edge + ridge * 0.4)) + edge * 0.03 * open);`,
  face: `
              h -= t.r * 0.004;
              vec4 haul = mix(vec4(0.5), texture2D(uNoise, vec2(run.x / 90.0, run.y / 5.0) + 0.7), whole);
              float level = h + (clods.b - 0.37) * 0.007 + (crumbs.g - 0.5) * 0.005;
              vec3 asphalt = vec3(0.082, 0.079, 0.076) * (0.4 + 1.05 * grain.r);
              vec3 crust = vec3(0.215, 0.2, 0.18) * (0.68 + 0.5 * grain.r);
              vec3 sand = mix(vec3(0.37, 0.33, 0.275), vec3(0.44, 0.415, 0.38), haul.g) * (0.76 + 0.36 * clods.g + 0.22 * flake.r);
              vec3 snow = vec3(0.62, 0.62, 0.63) * (0.55 + 0.25 * flake.r + 0.3 * crumbs.g + 0.4 * clods.b);
              float dusty = clamp(0.35 + (haul.g - 0.5) * 1.6 + wide * 0.25 - uFresh * 0.7, 0.0, 1.0);
              lane = mix(asphalt, crust, smoothstep(-0.004, 0.009, level));
              lane = mix(lane, mix(sand, snow, uFresh * 0.55), smoothstep(0.003, 0.021, level));
              lane = mix(lane, snow * (1.0 + uFresh * 0.12), smoothstep(0.028 - uFresh * 0.012, 0.06 + dusty * 0.035, level)) * (1.0 - t.r * 0.2);
              bump = stone * 0.25 * (1.0 - smoothstep(0.0, 0.01, level)) + lump * 0.32 * smoothstep(0.01, 0.05, level);
              float slick = 1.0 - smoothstep(0.004, 0.022, level);
              wet = slick * 0.7;
              rough = mix(0.86, 0.46, slick);`,
}
export default road
