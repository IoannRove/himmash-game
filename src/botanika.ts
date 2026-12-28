import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import route from './botanika.json'
import { signTexture } from './buildings'
import { weather } from './weather'
import { scatter } from './props'
import { aside, height, MID, HALF, within } from './terrain'

type V = [number, number, number]
const UP = new THREE.Vector3(0, 1, 0)
const { smoothstep } = THREE.MathUtils
export const LANES = [{ line: route.street, half: 7.5, n: 0 }, { line: route.avenue, half: 10.8, n: 1 }]

const load = (name: string) => {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/${name}`)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

const COMMON = `
  float grit(vec2 p){ return texture2D(uClod, p / 9.7).g * 0.6 + texture2D(uClod, p.yx / 3.1).b * 0.4; }
  vec3 whiteness(vec2 p){ return vec3(0.79, 0.83, 0.89) * (0.72 + 0.42 * texture2D(uSnow, p / 2.6).r) * 0.998; }`

export function layMaterial() {
  const tex = { uSnow: { value: load('snow_02_diff.webp') }, uSnowN: { value: load('snow_02_nor.jpg') }, uTar: { value: load('road_mix.jpg') }, uClod: { value: load('road_clod.jpg') } }
  const material = new THREE.MeshStandardMaterial({ roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -12 })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, tex, weather)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 lay; varying vec4 vLay; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = lay; vW = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vLay; varying vec3 vW; uniform sampler2D uSnow, uSnowN, uTar, uClod; uniform vec4 uMain; uniform float uFresh; vec3 gBump; float gRough;
        ${COMMON}
        float band(float at, float wide, float v){ float w = fwidth(v); return clamp((wide - abs(v - at)) / max(w, 0.01) + 0.5, 0.0, 1.0); }`)
      .replace('#include <map_fragment>', `
        vec2 p = vW.xz;
        float s = vLay.x, a = abs(vLay.y), half0 = vLay.z;
        float n = grit(p);
        float far = length(vViewPosition);
        vec4 w = uMain / (uMain.x + uMain.y + uMain.z + uMain.w + 1e-4);
        vec3 white = whiteness(p);
        vec3 fine = texture2D(uSnowN, p / 1.9).xyz * 2.0 - 1.0;
        gBump = vec3(fine.x, 0.0, -fine.y) * 0.42;
        gRough = 0.9;
        vec3 col = white;
        if (vLay.w < 0.5) {
          float road = 1.0 - smoothstep(half0 - 0.35, half0 + 0.1, a + (n - 0.5) * 0.9);
          float beyond = a - half0;
          float soot = exp(-max(beyond, 0.0) * 0.8) * (1.0 - uFresh * 0.7);
          col = mix(col, vec3(0.36, 0.34, 0.32) * (0.6 + 0.8 * n), soot * smoothstep(0.25, 0.7, n + 0.15));
          float walk = smoothstep(2.0, 2.5, beyond + (n - 0.5) * 0.5) * (1.0 - smoothstep(4.6, 5.1, beyond + (n - 0.5) * 0.5));
          col = mix(col, white * mix(vec3(0.55, 0.54, 0.53), vec3(0.85), n), walk);
          if (road > 0.001) {
            vec3 tar = texture2D(uTar, p / 2.3).rgb;
            float lane = half0 < 9.0 ? (a < 3.75 ? 1.9 : 5.6) : (a < 7.1 ? 5.3 : 8.9);
            float rut = 1.0 - smoothstep(0.18, 0.62, abs(abs(a - lane) - 0.82) + (n - 0.5) * 0.35);
            float drift = smoothstep(half0 - 1.6, half0 - 0.1, a + (n - 0.5) * 1.3);
            vec3 asphalt = vec3(0.17, 0.165, 0.16) * (0.45 + 1.0 * tar.g);
            vec3 wet = asphalt * 0.42;
            vec3 dry = mix(asphalt, vec3(0.42, 0.42, 0.43), (1.0 - rut) * smoothstep(0.35, 0.8, n) * 0.42);
            vec3 pack = mix(vec3(0.6, 0.62, 0.66) * (0.7 + 0.5 * n), mix(vec3(0.34, 0.33, 0.33), asphalt, smoothstep(0.45, 0.75, n) * 0.7), rut * 0.85);
            vec3 mush = mix(vec3(0.34, 0.31, 0.28) * (0.55 + 0.8 * n), wet, rut * 0.8);
            vec3 paved = wet * w.x + pack * w.y + dry * w.z + mush * w.w;
            paved = mix(paved, vec3(0.45, 0.44, 0.43) * (0.6 + 0.7 * n), drift * 0.8);
            float worn = smoothstep(0.25, 0.6, tar.r * 0.5 + n * 0.6) * (w.x + w.z * 0.9 + w.w * 0.35) * (1.0 - drift);
            float dash = smoothstep(0.02, 0.0, abs(fract(s / 9.0) - 0.17) - 0.165);
            float line = half0 < 9.0 ? band(0.16, 0.06, a) + band(3.75, 0.06, a) * dash : band(3.75, 0.06, a) + band(7.1, 0.06, a) * dash;
            paved = mix(paved, vec3(0.62), clamp(line, 0.0, 1.0) * worn * 0.8);
            col = mix(col, paved, road);
            float shine = w.x * 0.9 + w.w * rut * 0.7;
            gRough = mix(gRough, mix(0.86, 0.2 + 0.25 * n, shine * (1.0 - drift)), road);
            vec3 stone = vec3(tar.g - texture2D(uTar, (p + vec2(0.012, 0.0)) / 2.3).g, 0.0, tar.g - texture2D(uTar, (p + vec2(0.0, 0.012)) / 2.3).g);
            gBump = mix(gBump, stone * 0.8 * (1.0 - smoothstep(12.0, 40.0, far)) * (1.0 - shine * 0.7), road);
          }
        } else {
          float slab = 1.0 - smoothstep(1.32, 1.44, a + (n - 0.5) * 0.25);
          float seam = 1.0 - smoothstep(0.012, 0.03 + fwidth(s), abs(fract(s / 1.9 + 0.5) - 0.5) * 1.9);
          vec3 tar = texture2D(uTar, p / 1.7).rgb;
          vec3 stone = vec3(0.25, 0.245, 0.235) * (0.5 + 0.9 * tar.g) * (1.0 - 0.55 * seam);
          float groove = smoothstep(0.14, 0.05, abs(a - 0.72));
          float lying = smoothstep(0.42, 0.72, n + 0.32 * (w.y + uFresh) + 0.1 * w.z - 0.25 * w.x - groove * 0.35 - 0.1 * (1.0 - smoothstep(0.0, 0.5, a)));
          col = mix(col, mix(stone, white * vec3(0.72, 0.71, 0.7), lying * 0.85) * (1.0 - groove * 0.45), slab);
          gRough = mix(0.9, 0.75 - 0.35 * w.x, slab);
        }
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);')
  }
  return material
}

export function ribbon(line: number[][], profile: (x: number, z: number, off: number) => number, offsets: number[], half: number, kind: number, step: number, plot: number) {
  const out: THREE.BufferGeometry[] = []
  const rows = line.map((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const side = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long]
    return offsets.map((o) => {
      const [x, z] = [p[0] + side[0] * o, p[1] + side[1] * o]
      return [x, height(x, z) + profile(x, z, o), z]
    })
  })
  for (let from = 0; from < rows.length - 1; from += plot) {
    const [spot, normal, lay, index]: number[][] = [[], [], [], []]
    const to = Math.min(rows.length - 1, from + plot)
    for (let i = from; i <= to; i++) rows[i].forEach((p, k) => {
      const [a, b, c, d] = [rows[Math.max(0, i - 1)][k], rows[Math.min(rows.length - 1, i + 1)][k], rows[i][Math.max(0, k - 1)], rows[i][Math.min(offsets.length - 1, k + 1)]]
      const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2])).normalize()
      if (n.y < 0) n.negate()
      spot.push(...p)
      normal.push(n.x, n.y, n.z)
      lay.push(i * step, offsets[k], half, kind)
      if (i === from || !k) return
      const at = (i - from) * offsets.length + k
      index.push(at - offsets.length - 1, at - offsets.length, at, at - offsets.length - 1, at, at - 1)
    })
    out.push(new THREE.BufferGeometry().setIndex(index).setAttribute('position', new THREE.Float32BufferAttribute(spot, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)).setAttribute('lay', new THREE.Float32BufferAttribute(lay, 4)))
  }
  return out
}

const PAINTS = {
  low: [0x7a5a3c, 0x5f6f52, 0x8a4a34, 0xb39a6e, 0x4d6780, 0x9c8f7c, 0x6d4a38],
  brick: [0xa9a49a, 0xb7a68c, 0x9c5a44, 0xbfb9ac, 0xa88a6a],
  panel: [0xc4beb2, 0xb9c0c2, 0xcfc4ad, 0xaeb6ba, 0xc8b49c],
  tower: [0xd8d2c4, 0xb8653f, 0xc9ccd0, 0xd9b878, 0x8f9aa3],
  shop: [0xa8adb2, 0x8b9299, 0xc2bdb2, 0x7f6a58],
}

function facadeMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
  const tex = { uWall: { value: load('concrete_wall_008_diff.webp') }, uBrick: { value: load('brick_wall_006_diff.webp') } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, tex)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 look; attribute vec2 wall; varying vec4 vLook; varying vec2 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look; vWall = wall;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vLook; varying vec2 vWall; uniform sampler2D uWall, uBrick; float gPane; vec3 gLit;
        float dice(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
        float box(vec2 f, vec2 at, vec2 size, vec2 thin){ vec2 d = clamp((size - abs(f - at)) / thin + 0.5, 0.0, 1.0); return d.x * d.y; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        gPane = 0.0; gLit = vec3(0.0);
        float type = vLook.y;
        if (type >= 0.0) {
          vec2 q = vWall;
          float cell = type < 0.5 ? 2.7 : type < 1.5 ? 3.0 : type < 2.5 ? 3.2 : type < 3.5 ? 3.4 : 3.0;
          float tall = type < 0.5 ? 2.9 : type < 3.5 ? 2.9 : 3.9;
          float plinth = type < 0.5 ? 0.35 : type < 3.5 ? 1.1 : 0.0;
          vec3 rough = type > 0.5 && type < 1.5 ? texture2D(uBrick, q / 2.4).rgb * 1.5 : texture2D(uWall, q / 5.5).rgb * 1.35;
          diffuseColor.rgb *= mix(vec3(0.85), rough, 0.75);
          if (type < 0.5) diffuseColor.rgb *= 0.86 + 0.14 * smoothstep(0.03, 0.09, abs(fract(q.y / 0.19) - 0.5) * 0.19 * 2.0);
          diffuseColor.rgb *= 1.0 - 0.3 * exp(-max(q.y, 0.0) * 0.9);
          float count = floor((vLook.z - 0.8) / cell);
          float floors = floor((vLook.w - plinth + 0.3) / tall);
          vec2 g = vec2((q.x - (vLook.z - count * cell) * 0.5) / cell, (q.y - plinth) / tall);
          vec2 thin = max(fwidth(q) / vec2(cell, tall), 0.002);
          float blur = smoothstep(0.35, 1.1, max(thin.x, thin.y));
          vec2 id = floor(g), f = fract(g);
          float panels = type > 1.5 && type < 3.5 ? max(1.0 - smoothstep(0.004, 0.012 + thin.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.004, 0.014 + thin.y, min(f.y, 1.0 - f.y))) * (1.0 - blur) : 0.0;
          diffuseColor.rgb *= 1.0 - 0.3 * panels;
          if (id.x >= 0.0 && id.x < count && id.y >= 0.0 && id.y < floors) {
            float seed = vLook.x;
            float own = dice(vec3(id, seed * 91.0));
            bool shopping = type > 3.5;
            float porch = step(type, 3.5) * step(0.5, type) * step(id.y, 0.5) * step(dice(vec3(floor(id.x / 4.0), seed * 13.0, 3.0)) * 4.0, mod(id.x, 4.0) + 1.0) * step(mod(id.x, 4.0), dice(vec3(floor(id.x / 4.0), seed * 13.0, 3.0)) * 4.0);
            bool balcony = type > 0.5 && type < 3.5 && id.y > 0.5 && dice(vec3(id.x, seed * 57.0, 1.0)) < 0.42 && vLook.z > 9.0;
            vec2 at = vec2(0.5, 0.5), size = shopping ? vec2(0.46, id.y < 0.5 ? 0.4 : 0.26) : type < 0.5 ? vec2(0.2, 0.24) : vec2(0.25, 0.255);
            if (balcony) { at = vec2(0.5, 0.66); size = vec2(0.42, 0.25); }
            if (porch > 0.5) { at = vec2(0.5, 0.3); size = vec2(0.19, 0.42); }
            float frame = box(f, at, size + vec2(0.022, 0.03), thin);
            float pane = box(f, at, size, thin);
            float bars = min(1.0, 1.0 - box(vec2(abs(f.x - at.x), 0.0), vec2(balcony ? size.x * 0.5 : 0.0, 0.0), vec2(0.012, 1.0), vec2(thin.x, 1.0)));
            if (balcony) {
              float slab = box(f, vec2(0.5, 0.21), vec2(0.44, 0.2), thin);
              vec3 sheet = mix(diffuseColor.rgb * 0.8, mix(vec3(0.55, 0.6, 0.62), vec3(0.45, 0.32, 0.22), step(0.6, own)), 0.75) * (0.88 + 0.12 * step(0.5, fract(q.x * 6.0)));
              diffuseColor.rgb = mix(diffuseColor.rgb, sheet, slab);
            }
            vec3 trim = type < 0.5 ? vec3(0.75, 0.78, 0.8) : own > 0.35 ? vec3(0.72, 0.73, 0.74) : vec3(0.34, 0.25, 0.18);
            diffuseColor.rgb = mix(diffuseColor.rgb, trim, frame);
            if (porch > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.1, 0.08), pane);
            else {
              gPane = pane * bars * (1.0 - blur * 0.6);
              float veil = smoothstep(0.1, 0.9, abs(f.x - at.x) / size.x) * step(0.4, own);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.04, 0.05), vec3(0.3, 0.29, 0.27), veil * 0.6), gPane);
              float lit = step(fract(own * 7.3), shopping ? 0.75 : 0.4) * uHour.y;
              vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(0.85, 0.9, 1.0), step(shopping ? 0.35 : 0.8, fract(own * 97.0)));
              gLit = warm * lit * gPane * (0.3 + 0.8 * fract(own * 31.0)) * (1.0 - 0.45 * veil) * 0.85;
            }
          }
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.1, gPane);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gLit;')
  }
  return material
}

export function createBotanika(scene: THREE.Scene, world: RAPIER.World) {
  const ground = layMaterial()
  const swell = (x: number, z: number) => 0.62 + 0.38 * Math.sin(x * 0.31 + z * 0.23) * Math.sin(x * 0.13 - z * 0.17)
  for (const { line, half, n } of LANES) {
    const fine = line.flatMap((p, i) => (i ? [[(p[0] + line[i - 1][0]) / 2, (p[1] + line[i - 1][1]) / 2], p] : [p]))
    const sides = [half, half + 0.35, half + 0.9, half + 1.5, half + 2.2, half + 3.5, half + 4.9, half + 5.7, half + 9, half + 13]
    const offsets = [...[...sides].reverse().map((o) => -o), -half * 0.5, 0, half * 0.5, ...sides]
    const profile = (x: number, z: number, off: number) => {
      const over = Math.abs(off) - half
      const other = LANES[1 - n]
      const flat = n ? 0.03 : 0.02
      if (over <= 0.01) return flat
      if (within(x, z, 1)) return -0.4
      if (aside(x, z, 16, 1 - n) < other.half + 0.6) return -0.5
      const heap = over < 0.4 ? 0.12 : over < 1 ? 0.46 : over < 1.6 ? 0.36 : over < 2.3 ? 0.05 : over < 5 ? 0.04 : over < 6 ? 0.24 : over < 10 ? 0.02 : -0.42
      const rail = aside(x, z, 12, 2)
      return heap > 0.05 ? THREE.MathUtils.lerp(-0.02, heap * swell(x, z), smoothstep(rail, 3.4, 6)) : rail < 5 ? Math.min(heap, -0.02) : heap
    }
    for (const plot of ribbon(fine, profile, offsets, half, 0, 3, 40)) {
      const mesh = new THREE.Mesh(plot, ground)
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  }

  const facade = facadeMaterial()
  const plots = new Map<string, { spot: number[]; normal: number[]; color: number[]; look: number[]; wall: number[] }>()
  const signs: { at: THREE.Vector3; turn: number; long: number; text: string }[] = []
  const tint = new THREE.Color()
  for (const [n, { pts, levels, kind, name }] of route.houses.entries()) {
    const spin = Math.sign(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0))
    const ring = spin > 0 ? pts : [...pts].reverse()
    const area = Math.abs(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2
    const [cx, cz] = [0, 1].map((k) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length)
    const type = kind || area > 9000 ? 4 : levels < 3 ? (area > 260 ? 4 : 0) : levels < 7 ? 1 : levels < 13 ? 2 : 3
    const storeys = area > 9000 ? 3 : levels
    const top = type === 4 ? storeys * 3.9 + 0.7 : type ? 1.1 + storeys * 2.9 + 0.9 : 0.35 + storeys * 2.9
    const base = Math.min(...ring.map((p) => height(p[0], p[1])))
    const foot = Math.max(...ring.map((p) => height(p[0], p[1])))
    const list = PAINTS[(['low', 'brick', 'panel', 'tower', 'shop'] as const)[type]]
    tint.set(list[n % list.length])
    tint.lerp(new THREE.Color().setScalar((tint.r + tint.g + tint.b) / 3), 0.3)
    const key = `${Math.floor(cx / 260)},${Math.floor(cz / 260)}`
    if (!plots.has(key)) plots.set(key, { spot: [], normal: [], color: [], look: [], wall: [] })
    const plot = plots.get(key)!
    const face = (corners: V[], normal: V, tone: THREE.Color, look: number[], wall: number[][]) => {
      for (const k of corners.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
        plot.spot.push(...corners[k])
        plot.normal.push(...normal)
        plot.color.push(tone.r, tone.g, tone.b)
        plot.look.push(...look)
        plot.wall.push(...(wall[k] ?? [0, 0]))
      }
    }
    const wide = (a: number[], b: number[], low: number, high: number, tone: THREE.Color, own: number) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [nx, nz] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]
      face([[b[0], low, b[1]], [a[0], low, a[1]], [a[0], high, a[1]], [b[0], high, b[1]]], [nx, 0, nz], tone, [((n * 37) % 101) / 101, own, len, top], [[0, low - foot], [len, low - foot], [len, high - foot], [0, high - foot]])
    }
    const near = aside(cx, cz, 160) < 159
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.2) return
      wide(a, b, base - 5, foot + top, tint, type)
      if (near && len > 1) world.createCollider(RAPIER.ColliderDesc.cuboid(len / 2, 6, 0.15).setTranslation((a[0] + b[0]) / 2, foot + 5, (a[1] + b[1]) / 2).setRotation(new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(b[1] - a[1], b[0] - a[0]))))
    })
    const plain = tint.clone().multiplyScalar(0.55)
    if (type) {
      const flat = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), [])
      for (const [a, b, c] of flat) face([ring[c], ring[b], ring[a]].map((p) => [p[0], foot + top - 0.35, p[1]] as V), [0, 1, 0], plain, [0, -1, 0, 0], [])
      if (levels > 7) for (const p of ring.filter((_, i) => i % 4 === 0).slice(0, 4)) {
        const [x, z] = [cx + (p[0] - cx) * 0.55, cz + (p[1] - cz) * 0.55]
        const box = [[x - 2.6, z - 1.8], [x + 2.6, z - 1.8], [x + 2.6, z + 1.8], [x - 2.6, z + 1.8]]
        box.forEach((q, i) => wide(q, box[(i + 1) % 4], foot + top - 0.5, foot + top + 2.4, plain, -1))
        face(box.map(([u, v]) => [u, foot + top + 2.4, v] as V).reverse(), [0, 1, 0], plain, [0, -1, 0, 0], [])
      }
    } else {
      const longest = ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).sort(([a, b], [c, d]) => Math.hypot(d[0] - c[0], d[1] - c[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]))[0]
      const turn = Math.atan2(longest[1][1] - longest[0][1], longest[1][0] - longest[0][0])
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      const [u, v] = [ring.map((p) => (p[0] - cx) * c + (p[1] - cz) * s), ring.map((p) => (p[1] - cz) * c - (p[0] - cx) * s)]
      const [u0, u1, v0, v1] = [Math.min(...u) - 0.4, Math.max(...u) + 0.4, Math.min(...v) - 0.4, Math.max(...v) + 0.4]
      const [eave, ridge] = [foot + top - 0.15, foot + top + (v1 - v0) * 0.36]
      const at = (a: number, y: number, b: number): V => [cx + a * c - b * s, y, cz + a * s + b * c]
      const middle = (v0 + v1) / 2
      const lean = new THREE.Vector3(0, (v1 - v0) / 2, ridge - eave).normalize()
      const roof = new THREE.Color([0x5a2f28, 0x3f4a50, 0x6a5a48, 0x2f4a3a][n % 4])
      face([at(u0, eave, v1), at(u1, eave, v1), at(u1, ridge, middle), at(u0, ridge, middle)], [-lean.z * s, lean.y, lean.z * c], roof, [0, -1, 0, 0], [])
      face([at(u1, eave, v0), at(u0, eave, v0), at(u0, ridge, middle), at(u1, ridge, middle)], [lean.z * s, lean.y, -lean.z * c], roof, [0, -1, 0, 0], [])
      face([at(u1 - 0.4, eave, v1), at(u1 - 0.4, eave, v0), at(u1 - 0.4, ridge, middle)], [c, 0, s], tint, [0, -1, 0, 0], [])
      face([at(u0 + 0.4, eave, v0), at(u0 + 0.4, eave, v1), at(u0 + 0.4, ridge, middle)], [-c, 0, -s], tint, [0, -1, 0, 0], [])
    }
    const label = name || type !== 4 || !near ? name : ['ПРОДУКТЫ', 'АПТЕКА', 'ЦВЕТЫ', 'КОФЕ', 'АВТОЗАПЧАСТИ', 'СТОЛОВАЯ', 'РЫБА И РАКИ', 'ШИНОМОНТАЖ', 'ОБУВЬ'][n % 9]
    if (!label || aside(cx, cz, 110) > 109) continue
    const front = ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] })).filter(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 5).sort((p, q) => aside((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, 170) - aside((q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, 170))[0]
    if (!front) continue
    const { a, b } = front
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [nx, nz] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len]
    signs.push({ at: new THREE.Vector3((a[0] + b[0]) / 2 + nx * 0.14, foot + (type > 0 && type < 4 ? 4.2 : Math.min(3.9, top - 0.6)), (a[1] + b[1]) / 2 + nz * 0.14), turn: Math.atan2(nx, nz), long: Math.min(len * 0.8, Math.max(4, label.length * 0.75)), text: label.toUpperCase() })
  }
  for (const plot of plots.values()) {
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['spot', 3], ['normal', 3], ['color', 3], ['look', 4], ['wall', 2]] as const) geometry.setAttribute(name === 'spot' ? 'position' : name, new THREE.Float32BufferAttribute(plot[name], size))
    const mesh = new THREE.Mesh(geometry, facade)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  const boards = new Map<string, THREE.MeshStandardMaterial>()
  for (const { at, turn, long, text } of signs) {
    if (!boards.has(text)) {
      const [back, ink] = [['#a51d1a', '#ffffff'], ['#0f5a3c', '#ffffff'], ['#1d3f8f', '#ffffff'], ['#f0b81e', '#23180a'], ['#e9e6de', '#8c1a18']][boards.size % 5]
      const map = signTexture(text, back, ink, 1024, 128)
      boards.set(text, new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.8 }))
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(long, Math.min(1, long / 7), 0.14), boards.get(text)!)
    board.position.copy(at)
    board.rotation.y = turn
    scene.add(board)
  }

  const steel = new THREE.MeshStandardMaterial({ color: 0x5c6468, roughness: 0.6, metalness: 0.4 })
  const guard = [new THREE.BoxGeometry(3, 0.07, 0.07).translate(0, 1.05, 0), new THREE.BoxGeometry(3, 0.05, 0.05).translate(0, 0.35, 0), ...Array.from({ length: 10 }, (_, i) => new THREE.BoxGeometry(0.03, 0.7, 0.03).translate(-1.35 + i * 0.3, 0.7, 0)), new THREE.BoxGeometry(0.1, 1.2, 0.1).translate(-1.5, 0.5, 0)]
  const rails: THREE.Matrix4[] = []
  for (const [x, z, reach] of [[-2233, -2866, 32], [-3245, -4520, 46], [-3288, -4600, 46]]) route.street.forEach((p, i) => {
    if (!i || Math.hypot(p[0] - x, p[1] - z) > reach) return
    const q = route.street[i - 1]
    const long = Math.hypot(p[0] - q[0], p[1] - q[1])
    const d = [(p[0] - q[0]) / long, (p[1] - q[1]) / long]
    for (const side of [-1, 1]) for (const k of [0.25, 0.75]) {
      const [u, v] = [q[0] + d[0] * long * k - d[1] * side * 12.8, q[1] + d[1] * long * k + d[0] * side * 12.8]
      rails.push(new THREE.Matrix4().makeRotationY(Math.atan2(-d[1], d[0])).setPosition(u, height(u, v), v))
      world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.8, 0.08).setTranslation(u, height(u, v) + 0.6, v).setRotation(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-d[1], d[0]))))
    }
  })
  for (const part of guard) scatter(scene, part, steel, rails, false, 260)

  const [px, pz] = [-3952, -4951]
  const pavilion = new THREE.Group()
  pavilion.position.set(px, height(px, pz), pz)
  pavilion.rotation.y = 0.35
  const glass = new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.08, metalness: 0.2, emissive: 0xffe2b0, emissiveIntensity: 0.35 })
  const red = new THREE.MeshStandardMaterial({ color: 0xc31414, emissive: 0xff1c10, emissiveIntensity: 1.6 })
  const stone = new THREE.MeshStandardMaterial({ color: 0x8e8a84, roughness: 0.85 })
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, turn = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.z = turn
    mesh.castShadow = mesh.receiveShadow = true
    pavilion.add(mesh)
  }
  add(new THREE.BoxGeometry(12, 0.5, 6.4), stone, 0, 0.1, 0)
  add(new THREE.BoxGeometry(11, 2.9, 5.4), glass, 0, 1.75, 0)
  add(new THREE.BoxGeometry(12.4, 0.45, 6.8), stone, 0, 3.4, 0)
  for (let i = 0; i <= 8; i++) for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.12, 2.9, 0.12), steel, -5.5 + i * 1.375, 1.75, side * 2.72)
  const title = signTexture('БОТАНИЧЕСКАЯ', '#17324f', '#ffffff', 1024, 110)
  const plate = new THREE.MeshStandardMaterial({ map: title, emissiveMap: title, emissive: 0xffffff, emissiveIntensity: 0.9 })
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(6.6, 0.7, 0.1).rotateY(side > 0 ? 0 : Math.PI), plate, 0, 3.45, side * 3.45)
  add(new THREE.CylinderGeometry(0.11, 0.14, 6.4, 10), steel, 7.4, 3.2, 2.2)
  for (const [x, turn] of [[-0.62, 0], [0.62, 0], [-0.3, 0.5], [0.3, -0.5]]) add(new THREE.BoxGeometry(0.24, turn ? 1.15 : 1.7, 0.24), red, 7.4 + x, turn ? 7.25 : 7.1, 2.2, turn)
  scene.add(pavilion)
  world.createCollider(RAPIER.ColliderDesc.cuboid(5.6, 2, 2.8).setTranslation(px, height(px, pz) + 1.8, pz).setRotation(new THREE.Quaternion().setFromAxisAngle(UP, 0.35)))

  for (const [x0, z0, x1, z1] of [[-5760, -6860, -5760, 1040], [-5760, -6860, -610, -6860], [-5760, 1040, -610, 1040], [-610, -6860, -610, -880]]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(Math.abs(x1 - x0) / 2 + 1, 90, Math.abs(z1 - z0) / 2 + 1).setTranslation((x0 + x1) / 2, 10, (z0 + z1) / 2))
  }
  const [CELLS, SPAN] = [128, 512]
  const field = new Float32Array((CELLS + 1) ** 2)
  let floor: RAPIER.Collider | null = null
  const middle = new THREE.Vector2(1e9, 0)
  const follow = (x: number, z: number) => {
    if (x > MID[0] - HALF + 160 && within(x, z)) return
    if (Math.hypot(middle.x - x, middle.y - z) < 130) return
    middle.set(Math.round(x / 4) * 4, Math.round(z / 4) * 4)
    for (let i = 0; i <= CELLS; i++) for (let j = 0; j <= CELLS; j++) {
      const [px, pz] = [middle.x - SPAN / 2 + j * 4, middle.y - SPAN / 2 + i * 4]
      field[i + j * (CELLS + 1)] = height(px, pz) - (within(px, pz, 2) ? 6 : 0)
    }
    if (floor) world.removeCollider(floor, true)
    floor = world.createCollider(RAPIER.ColliderDesc.heightfield(CELLS, CELLS, field, { x: SPAN, y: 1, z: SPAN }).setTranslation(middle.x, 0, middle.y).setFriction(1))
  }
  const solid = (x: number, z: number) => within(x, z) || Math.max(Math.abs(x - middle.x), Math.abs(z - middle.y)) < SPAN / 2 - 6
  return { follow, solid }
}
