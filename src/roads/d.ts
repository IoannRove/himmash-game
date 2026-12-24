import type { Road } from '../road'

const road: Road = {
  pile: `
    float drift = run.y + (texture2D(uNoise, vec2(run.x / 150.0, run.y / 80.0)).r - 0.5) * 1.1;
    float a = abs(drift);
    float first = mix(0.78, 1.35, smoothstep(3.0, 3.8, half0));
    float rut = exp(-pow((a - first) / 0.3, 4.0)) + exp(-pow((a - first - 1.45) / 0.3, 4.0)) * smoothstep(3.0, 3.6, half0) * 0.9;
    rut *= street * (0.5 + 0.5 * open);
    float berm = exp(-pow((a - first - 0.44) / 0.14, 2.0)) + exp(-pow((a - first + 0.44) / 0.14, 2.0));
    float comb = texture2D(uNoise, vec2(run.x / 52.0, drift / 4.6)).g * whole - 0.5 * whole;
    float clod = texture2D(uClod, p / 1.9).b * 0.55 + texture2D(uClod, p.yx / 1.3 + 0.3).g * 0.55 - 0.47;
    float crumb = texture2D(uClod, p / 0.67 + 0.6).b - 0.37;
    float edge = 1.0 - smoothstep(0.0, 1.2, half0 - abs(run.y));
    float loose = 1.0 - min(rut, 1.0) * 0.8;
    h = max(0.0, 0.034 - rut * 0.045 + berm * 0.02 * open * street + comb * 0.05 + (clod * 0.13 + crumb * 0.03) * loose * (0.45 + 1.1 * texture2D(uNoise, p / 7.0 + 0.2).r) * mix(0.6, 1.0, wide) + edge * 0.04 * open);`,
  face: `
              h *= 1.0 - t.r * 0.45;
              vec4 haul = mix(vec4(0.5), texture2D(uNoise, vec2(run.x / 80.0, run.y / 6.0) + 0.7), whole);
              float pool = (1.0 - smoothstep(0.001, 0.006, h)) * smoothstep(0.5, 0.58, n1.g * 0.7 + n2.r * 0.35) * street;
              vec3 mire = vec3(0.135, 0.104, 0.074) * (0.6 + 0.75 * grain.r);
              vec3 mash = mix(vec3(0.27, 0.205, 0.138), vec3(0.37, 0.298, 0.217), haul.g) * (0.55 + 0.75 * clods.g + 0.3 * crumbs.b);
              vec3 crown = mix(vec3(0.44, 0.37, 0.285), vec3(0.6, 0.57, 0.53), clamp(0.55 - wide * 0.45 + (n2.g - 0.5) * 1.4, 0.0, 1.0)) * (0.6 + 0.6 * clods.b + 0.25 * crumbs.g);
              lane = mix(mix(mire, mash, smoothstep(0.002, 0.022, h)), crown, smoothstep(0.045, 0.095, h + (haul.r - 0.5) * 0.02));
              lane *= mix(1.0, 0.55, pool) * (1.0 - t.r * 0.26);
              bump = lump * (1.0 - pool) * mix(0.12, 0.38, smoothstep(0.004, 0.03, h));
              float sodden = 1.0 - smoothstep(0.004, 0.05, h);
              wet = mix(0.12, 0.75, sodden);
              rough = mix(mix(0.72, 0.42, sodden), 0.06, pool);`,
}
export default road
