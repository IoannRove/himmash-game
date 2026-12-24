import a from './roads/a'
import b from './roads/b'
import c from './roads/c'
import d from './roads/d'
import { MAP_UV } from './terrain'

export type Road = {
  /** GLSL body that sets `h`: metres of snow or slush lying over the asphalt */
  pile: string
  /** GLSL body that sets `lane`, `bump`, `wet` and `rough` */
  face: string
}

const KINDS = Object.entries({ x: a, y: b, z: c, w: d })

const PLAN = (uv: string) => `
  vec4 plan = texture2D(uMask, ${uv});
  vec2 run = texture2D(uWay, ${uv}).rg;
  float whole = 1.0 - smoothstep(1.3, 2.4, max(abs(texture2D(uWay, ${uv} + 0.00036).r - run.x), abs(texture2D(uWay, ${uv} - 0.00036).r - run.x)));
  float half0 = plan.b * 7.97;
  float street = step(0.5, half0);
  float wide = smoothstep(2.6, 3.3, half0);
  float open = 1.0 - plan.a;`

export const ROAD_GLSL = `
uniform sampler2D uWay, uClod; uniform vec4 uMain, uYard; uniform float uFresh, uSlosh;
vec4 kinds(vec2 p){
  vec2 uv = ${MAP_UV};
  vec2 zone = texture2D(uWay, uv).ba;
  vec4 dice = texture2D(uNoise, p / 9.0);
  gMain = smoothstep(0.1, 0.9, zone.x + (dice.g - 0.5) * 3.0 * zone.x * (1.0 - zone.x));
  vec4 w = mix(uYard, uMain, gMain);
  float busy = max(zone.y, texture2D(uMask, uv).a * gMain * 0.75);
  w = mix(w, vec4(0.0, 0.0, 0.0, 1.0), uSlosh * smoothstep(0.25, 0.75, busy + (dice.r - 0.5) * 0.8 * step(0.02, busy)));
  w = smoothstep(0.2, 0.8, w + (dice.gbar - 0.5) * 3.0 * w * (1.0 - w));
  return w / (w.x + w.y + w.z + w.w + 1e-4);
}
vec4 piles(vec2 p, vec4 w){
  vec2 uv = ${MAP_UV};${PLAN('uv')}
  vec4 all = vec4(0.0);
  ${KINDS.map(([k, road]) => `if (w.${k} > 0.004) { float h; ${road.pile} all.${k} = h; }`).join('\n  ')}
  return all;
}`

export const ROAD_FACE = `
          vec4 w = kinds(p);
          vec2 t = press(p);
          ${PLAN('muv')}
          float gap = abs(run.y) - half0;
          vec3 clods = texture2D(uClod, p / 1.7).rgb;
          float shelf = exp(-max(gap, 0.0) * 0.75) * street * wide * (1.0 - uFresh * 0.8);
          white = mix(white, (mat4(vec4(0.42, 0.405, 0.385, 0.0), vec4(0.52, 0.505, 0.485, 0.0), vec4(0.38, 0.37, 0.355, 0.0), vec4(0.38, 0.34, 0.29, 0.0)) * w).rgb * (0.65 + 0.7 * clods.b), shelf * smoothstep(0.3, 0.75, n2.g * 0.5 + clods.b * 0.5) * 0.78);
          trodden = mix((mat4(vec4(0.36, 0.345, 0.33, 0.0), vec4(0.42, 0.405, 0.385, 0.0), vec4(0.36, 0.35, 0.335, 0.0), vec4(0.36, 0.33, 0.29, 0.0)) * w).rgb, vec3(0.6, 0.6, 0.605), smoothstep(0.3, 0.7, n2.r * 0.45 + n1.g * 0.55 + uFresh * 0.25)) * (0.62 + 0.55 * flake.r);
          vec3 col = mix(white, trodden, walk);
          gRough = 0.88;
          if (road > 0.001) {
            vec3 grain = texture2D(uClod, p / 1.35).rgb;
            vec3 crumbs = texture2D(uClod, p.yx / 0.79 + 0.2).rgb;
            vec3 lump = texture2D(uClodN, p / 1.7).xyz * 2.0 - 1.0;
            lump = vec3(lump.x, 0.0, -lump.y);
            vec3 stone = vec3(grain.r - texture2D(uClod, (p + vec2(0.01, 0.0)) / 1.35).r, 0.0, grain.r - texture2D(uClod, (p + vec2(0.0, 0.01)) / 1.35).r);
            float near = (1.0 - smoothstep(mix(4.0, 11.0, wide), mix(26.0, 60.0, wide), far)) * mix(0.25 + n1.g, 1.0, wide);
            vec4 deep = piles(p, w);
            vec3 paved = vec3(0.0), relief = vec3(0.0);
            float moist = 0.0, coarse = 0.0;
            ${KINDS.map(([k, road]) => `if (w.${k} > 0.004) {
              float h = deep.${k};
              vec3 lane, bump = vec3(0.0); float wet, rough;
              ${road.face}
              paved += lane * w.${k}; relief += bump * w.${k}; moist += wet * w.${k}; coarse += rough * w.${k};
            }`).join('\n            ')}
            float ice = max(-texture2D(uWay, muv).a, 0.0) * smoothstep(0.42, 0.62, n1.g * 0.6 + n2.r * 0.4) * (1.0 - uFresh * 0.7);
            paved = mix(paved, vec3(0.2, 0.225, 0.25) * (0.75 + 0.5 * grain.r), ice * 0.7);
            relief *= 1.0 - ice * 0.8;
            col = mix(col, paved, road);
            gWet = road * mix(moist, 0.5, ice);
            gRough = mix(0.88, mix(coarse, 0.14, ice), road);
            gGlare = dot(w, vec4(1.1, 0.5, 0.3, 0.6));
            gBump = mix(gBump, relief * near, road);
            if (far < 45.0) {
              vec2 d = vec2(0.035, 0.0);
              float here = dot(deep, w) * (1.0 - t.r * 0.6);
              gBump += vec3(here - dot(piles(p + d.xy, w), w) * (1.0 - press(p + d.xy).r * 0.6), 0.0, here - dot(piles(p + d.yx, w), w) * (1.0 - press(p + d.yx).r * 0.6)) / d.x * road * (1.0 - ice * 0.7) * (1.0 - smoothstep(mix(6.0, 18.0, wide), mix(28.0, 45.0, wide), far));
            }
          }`
