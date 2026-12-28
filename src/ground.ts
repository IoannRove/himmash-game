import * as THREE from 'three'
import map from './map.json'
import { LANES } from './botanika'
import type { Snow } from './snow'
import { SNOW_GLSL } from './snow'
import { LOOK } from './looks'
import { ROAD_FACE, ROAD_GLSL } from './road'
import { weather } from './weather'
import { yardPoint } from './yard'
import { aside, HALF, height, MAP_UV, MID, POND, RIVER, WATER, within } from './terrain'
import land from './land.json'
import { scatter } from './props'
import { built, SHELTERS, type Street } from './project'

const SIZE = 5120
const BANKS = 4800
const OUTER = 1700
const DAM = [[-85.4, 591.7], [-98, 609.8], [-110.6, 627.8]]

const GLARE = `#include <lights_fragment_end>
          if (gWet > 0.01 && uLampKey.w >= 0.0) {
            vec3 toEye = normalize(cameraPosition - vW);
            vec3 upward = inverseTransformDirection(normal, viewMatrix);
            vec3 away = reflect(-toEye, normalize(vec3(upward.x * 0.35, 1.0, upward.z * 0.35)));
            vec3 streaks = vec3(0.0);
            for (int i = 0; i < 6; i++) {
              vec2 under = vW.xz + away.xz / max(away.y, 0.035) * 7.0 * (0.5 + 0.24 * float(i));
              vec2 underUv = lampPlace(under);
              vec4 glow = texture2D(uLampMap, underUv);
              float right = 1.0 - min(length(glow.gb) / max(glow.r, 0.001) * 1.5, 1.0);
              streaks += texture2D(uLampTone, underUv).rgb * glow.r * right * right * right * (1.0 - 0.13 * abs(float(i) - 2.0));
            }
            reflectedLight.indirectSpecular += streaks * vec3(1.0, 0.86, 0.72) * (0.02 + 0.98 * pow(1.0 - max(toEye.y, 0.0), 5.0)) * gWet * uHour.x * gGlare;
          }`

function paint(half: number, size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#000'
  g.fillRect(0, 0, size, size)
  g.setTransform(size / (2 * half), 0, 0, size / (2 * half), size / 2 - (MID[0] * size) / (2 * half), size / 2 - (MID[1] * size) / (2 * half))
  g.globalCompositeOperation = 'lighter'
  g.lineCap = g.lineJoin = 'round'
  const trace = (pts: number[][]) => {
    g.beginPath()
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
  }
  for (const b of map.buildings) {
    trace(b.pts)
    g.closePath()
    g.fillStyle = '#00f'
    g.strokeStyle = '#00f'
    g.lineWidth = 1.4
    g.fill()
    g.stroke()
  }
  for (const a of map.areas) {
    trace(a.pts)
    g.closePath()
    g.fillStyle = a.kind === 'parking' ? '#f00' : a.kind === 'wood' ? '#000' : '#00b'
    g.fill()
  }
  const square = [[-8, 15], [80, 15], [82, 31], [-10, 31]].map(([u, v]) => [-3 + u * Math.cos(0.58) + v * Math.sin(0.58), 43 - u * Math.sin(0.58) + v * Math.cos(0.58)])
  trace(square)
  g.closePath()
  g.fillStyle = '#f00'
  g.fill()
  if (LOOK.homes) {
    for (const [color, radius] of [['#0f0', 1], ['#f00', 0.72]] as const) {
      trace(Array.from({ length: 40 }, (_, i) => {
        const [a, wave] = [(i / 40) * Math.PI * 2, 1 + Math.sin(i * 1.7) * 0.09 + Math.sin(i * 0.63) * 0.12]
        const p = yardPoint(Math.cos(a) * 17 * radius * wave, 10.5 + Math.sin(a) * 9 * radius * wave)
        return [p.x, p.z]
      }))
      g.closePath()
      g.fillStyle = color
      g.fill()
    }
  }
  for (const r of map.roads) {
    const walk = r.kind === 'footway' || r.kind === 'path' || r.kind === 'steps'
    trace(r.pts)
    g.strokeStyle = r.kind === 'path' ? '#00a' : walk ? '#0f0' : '#f00'
    g.lineWidth = r.width
    const tight = (r as Street).widths
    if (tight) for (let i = 1; i < r.pts.length; i++) {
      trace(r.pts.slice(i - 1, i + 1))
      g.lineWidth = Math.min(tight[i - 1], tight[i])
      g.stroke()
    } else g.stroke()
    if (r.name === 'улица Грибоедова') {
      g.save()
      g.translate(0, 0)
      g.strokeStyle = '#0f0'
      g.lineWidth = 2.4
      for (const side of [-1, 1]) {
        g.beginPath()
        r.pts.forEach((p, i) => {
          const a = r.pts[Math.max(0, i - 1)]
          const b = r.pts[Math.min(r.pts.length - 1, i + 1)]
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
          const x = p[0] - ((b[1] - a[1]) / l) * side * Math.max(8.2, r.width / 2 + 2.2)
          const y = p[1] + ((b[0] - a[0]) / l) * side * Math.max(8.2, r.width / 2 + 2.2)
          i ? g.lineTo(x, y) : g.moveTo(x, y)
        })
        g.stroke()
      }
      g.restore()
    }
  }
  return canvas
}

const side = 2 * HALF
const streets: Street[] = map.roads.filter((r) => !['footway', 'path', 'steps'].includes(r.kind))

function survey() {
  const way = new Float32Array(side * side * 4)
  const best = new Float32Array(side * side).fill(1e9)
  const owner = new Int32Array(side * side).fill(-1)
  const wide = new Float32Array(side * side)
  const cross = new Float32Array(side * side)
  const ends = new Map<string, number[]>()
  streets.forEach((r, n) => { for (const p of [r.pts[0], r.pts.at(-1)!]) ends.set(p.join(), [...(ends.get(p.join()) ?? []), n]) })
  const taken = new Set<number>()
  const segments: { a: number[]; d: number[]; len: number; half: number; full: number; main: boolean; from: number; chain: number; first: boolean; last: boolean }[] = []
  streets.forEach((road, n) => {
    if (taken.has(n)) return
    taken.add(n)
    let line = road.pts.map((p, i) => [p[0], p[1], (road.widths?.[i] ?? road.width) / 2, road.main || road.width >= 8 ? 1 : 0, road.width / 2])
    for (let turn = 0; turn < 2; turn++) {
      for (let grown = true; grown;) {
        grown = false
        const [tip, before] = [line.at(-1)!, line.at(-2)!]
        for (const k of ends.get(`${tip[0]},${tip[1]}`) ?? []) {
          const next = streets[k]
          if (taken.has(k) || Math.abs(next.width / 2 - tip[2]) > 0.8) continue
          const pts = next.pts[0].join() === `${tip[0]},${tip[1]}` ? next.pts : [...next.pts].reverse()
          const bend = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) - Math.atan2(tip[1] - before[1], tip[0] - before[0])
          if (Math.cos(bend) < 0.75) continue
          taken.add(k)
          line = [...line, ...pts.slice(1).map((p, i) => [p[0], p[1], (next.widths ? (pts === next.pts ? next.widths[i + 1] : [...next.widths].reverse()[i + 1]) : next.width) / 2, next.main || next.width >= 8 ? 1 : 0, next.width / 2])]
          grown = true
          break
        }
      }
      line.reverse()
    }
    let from = 0
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 0.01) continue
      segments.push({ a, d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len, half: Math.min(a[2], b[2]), full: Math.min(a[4], b[4]), main: !!(a[3] && b[3]), from, chain: n, first: i === 1, last: i === line.length - 1 })
      from += len
    }
  })
  const [left, top] = [MID[0] - HALF, MID[1] - HALF]
  for (const pass of [0, 1]) segments.forEach((g, n) => {
    const reach = g.half + (pass ? 3.5 : 7)
    const [ex, ez] = [g.a[0] + g.d[0] * g.len, g.a[1] + g.d[1] * g.len]
    for (let j = Math.max(0, Math.floor(Math.min(g.a[1], ez) - reach - top)); j < Math.min(side, Math.max(g.a[1], ez) + reach - top); j++) for (let i = Math.max(0, Math.floor(Math.min(g.a[0], ex) - reach - left)); i < Math.min(side, Math.max(g.a[0], ex) + reach - left); i++) {
      const [x, z] = [left + i + 0.5 - g.a[0], top + j + 0.5 - g.a[1]]
      const along = x * g.d[0] + z * g.d[1]
      const t = Math.max(0, Math.min(g.len, along))
      const gap = Math.hypot(x - g.d[0] * t, z - g.d[1] * t)
      if (gap > reach) continue
      const k = j * side + i
      if (g.main) way[k * 4 + 2] = Math.max(way[k * 4 + 2], 1 - THREE.MathUtils.smoothstep(gap - g.half, 0.5, 7))
      if (!pass) {
        const score = gap < g.full + 0.4 ? gap * 0.5 - g.full * 10 - 100 : gap - g.full
        if (score >= best[k]) continue
        best[k] = score
        owner[k] = n
        wide[k] = g.half
        way[k * 4] = g.from + ((g.first && along < 0) || (g.last && along > g.len) ? along : t)
        way[k * 4 + 1] = gap * (x * g.d[1] - z * g.d[0] < 0 ? -1 : 1)
        continue
      }
      const main = segments[owner[k]]
      if (main.chain !== g.chain && Math.abs(main.d[0] * g.d[0] + main.d[1] * g.d[1]) < 0.9) cross[k] = Math.max(cross[k], 1 - Math.max(0, gap - g.half) / 3.5)
    }
  })
  for (const [x, z, sign, reach] of [...SHELTERS.map(([x, z]) => [x, z, 1, 15]), ...DAM.map(([x, z]) => [x, z, -1, 24])]) {
    for (let j = Math.ceil(z - top - reach); j < z - top + reach; j++) for (let i = Math.ceil(x - left - reach); i < x - left + reach; i++) {
      const k = (j * side + i) * 4 + 3
      way[k] = sign * Math.max(sign * way[k], 1 - THREE.MathUtils.smoothstep(Math.hypot(left + i + 0.5 - x, top + j + 0.5 - z), reach * 0.3, reach))
    }
  }
  return { way, wide, cross }
}

export function createGround(scene: THREE.Scene, snow: Snow) {
  const inner = paint(HALF, SIZE)
  const pixels = inner.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, SIZE, SIZE).data
  const grid = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < grid.length; i++) {
    grid[i] = (pixels[i * 4] > 100 ? 1 : 0) | (pixels[i * 4 + 1] > 100 ? 2 : 0) | (pixels[i * 4 + 2] > 100 ? 4 : 0)
  }
  const at = (x: number, z: number) => {
    const px = Math.floor(((x - MID[0] + HALF) / (2 * HALF)) * SIZE)
    const py = Math.floor(((z - MID[1] + HALF) / (2 * HALF)) * SIZE)
    return px < 0 || py < 0 || px >= SIZE || py >= SIZE ? +LANES.some(({ half, n }) => aside(x, z, 20, n) < half) : grid[py * SIZE + px]
  }

  const { way, wide, cross } = survey()
  const wayMap = new THREE.DataTexture(way, side, side, THREE.RGBAFormat, THREE.FloatType)
  wayMap.magFilter = wayMap.minFilter = THREE.LinearFilter
  wayMap.needsUpdate = true
  wayMap.onUpdate = () => { wayMap.image.data = null as unknown as Float32Array<ArrayBuffer>; wayMap.onUpdate = null }

  const packed = new Uint8Array(pixels.buffer)
  for (let y = 0; y < SIZE; y++) {
    const fy = Math.max(0, Math.min(side - 1.001, ((y + 0.5) * side) / SIZE - 0.5))
    const [j, v] = [Math.floor(fy), fy % 1]
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4
      const fx = Math.max(0, Math.min(side - 1.001, ((x + 0.5) * side) / SIZE - 0.5))
      const [k, u] = [j * side + Math.floor(fx), fx % 1]
      packed[i + 2] = wide[k + (u > 0.5 ? 1 : 0) + (v > 0.5 ? side : 0)] * 32
      packed[i + 3] = ((cross[k] * (1 - u) + cross[k + 1] * u) * (1 - v) + (cross[k + side] * (1 - u) + cross[k + side + 1] * u) * v) * 255
    }
  }
  const innerMap = new THREE.DataTexture(packed, SIZE, SIZE)
  innerMap.magFilter = THREE.LinearFilter
  innerMap.minFilter = THREE.LinearMipmapLinearFilter
  innerMap.generateMipmaps = true
  innerMap.anisotropy = 16
  innerMap.needsUpdate = true
  innerMap.onUpdate = () => { innerMap.image.data = null as unknown as Uint8ClampedArray; innerMap.onUpdate = null }

  const noiseSize = 512
  const noise = new Uint8Array(noiseSize * noiseSize * 4)
  for (let channel = 0; channel < 4; channel++) {
    const cells = [6, 24, 96, 170][channel]
    let amplitude = 0.55
    const sum = new Float32Array(noiseSize * noiseSize)
    for (let octave = 0, n = cells; octave < 4 && n <= 512; octave++, n *= 2, amplitude *= 0.5) {
      const lattice = Float32Array.from({ length: n * n }, Math.random)
      for (let y = 0; y < noiseSize; y++) {
        for (let x = 0; x < noiseSize; x++) {
          const fx = (x / noiseSize) * n
          const fy = (y / noiseSize) * n
          const ix = Math.floor(fx)
          const iy = Math.floor(fy)
          const tx = (fx - ix) ** 2 * (3 - 2 * (fx - ix))
          const ty = (fy - iy) ** 2 * (3 - 2 * (fy - iy))
          const ix1 = (ix + 1) % n
          const iy1 = (iy + 1) % n
          const top = lattice[iy * n + ix] * (1 - tx) + lattice[iy * n + ix1] * tx
          const bottom = lattice[iy1 * n + ix] * (1 - tx) + lattice[iy1 * n + ix1] * tx
          sum[y * noiseSize + x] += (top * (1 - ty) + bottom * ty) * amplitude
        }
      }
    }
    for (let i = 0; i < sum.length; i++) noise[i * 4 + channel] = Math.min(255, sum[i] * 255)
  }
  const noiseMap = new THREE.DataTexture(noise, noiseSize, noiseSize)
  noiseMap.wrapS = noiseMap.wrapT = THREE.RepeatWrapping
  noiseMap.magFilter = THREE.LinearFilter
  noiseMap.minFilter = THREE.LinearMipmapLinearFilter
  noiseMap.generateMipmaps = true
  noiseMap.anisotropy = 8
  noiseMap.needsUpdate = true

  const texture = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas)
    t.flipY = false
    t.anisotropy = 16
    return t
  }
  const load = (name: string) => {
    const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/${name}.${name.endsWith('_diff') ? 'webp' : 'jpg'}`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }
  const detail = { uSnow: { value: load(LOOK.bare ? 'brown_mud_leaves_01_diff' : 'snow_02_diff') }, uSnowN: { value: load(LOOK.bare ? 'worn_asphalt_nor' : 'snow_02_nor') }, uTar: { value: load(LOOK.bare ? 'worn_asphalt_diff' : 'road_mix') }, uClod: { value: load('road_clod') }, uClodN: { value: load('road_lump_nor') } }
  const heights = { value: null as THREE.Texture | null }
  const make = (mask: THREE.Texture, kind: 'inner' | 'outer' | 'patch') => {
    const material = new THREE.MeshStandardMaterial({ roughness: 1 })
    const winter = !LOOK.bare && kind !== 'outer'
    material.defines!.CLEAN = ''
    const half = kind === 'outer' ? OUTER : HALF
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, snow.uniforms, detail, { uMask: { value: mask }, uNoise: { value: noiseMap }, uHeight: heights, uWay: { value: wayMap } }, weather)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${kind === 'patch' ? `${SNOW_GLSL}${ROAD_GLSL}` : ''}`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      if (kind === 'patch') {
        shader.vertexShader = shader.vertexShader
          .replace('#include <beginnormal_vertex>', `
            vec2 at = position.xz + uPatch;
            vec3 objectNormal = normalize(vec3(ground(at - vec2(1.0, 0.0)) - ground(at + vec2(1.0, 0.0)), 2.0, ground(at - vec2(0.0, 1.0)) - ground(at + vec2(0.0, 1.0))));`)
          .replace('#include <begin_vertex>', `
            float edge = 1.0 - smoothstep(6.6, 9.3, max(abs(position.x), abs(position.z)));
            ${winter ? 'vec4 w = kinds(at);\n            gRag = mix(0.45, 0.15, gMain);' : ''}
            vec3 transformed = vec3(at.x, ground(at) + surface(at) * edge, at.y);
            ${winter ? `transformed.y += dot(piles(at, w), w) * (1.0 - press(at).r * 0.6) * smoothstep(0.35, 0.65, texture2D(uMask, ${MAP_UV.replace('p -', 'at -')} + ragged(at)).r) * edge;` : ''}`)
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vW; uniform sampler2D uSnow, uSnowN, uTar, uClodN; vec3 gBump; float gWet, gRough, gGlare;
          ${SNOW_GLSL}
          ${ROAD_GLSL}`)
        .replace('#include <map_fragment>', `
          vec2 p = vW.xz;
          ${kind === 'inner' ? 'if (max(abs(p.x - uPatch.x), abs(p.y - uPatch.y)) < 9.25) discard;' : ''}
          vec2 muv = ${kind === 'outer' ? `(p - vec2(${MID.map((v) => v.toFixed(1)).join(', ')})) / ${(2 * half).toFixed(1)} + 0.5` : MAP_UV};
          vec4 n1 = texture2D(uNoise, p / 37.0);
          vec4 n2 = texture2D(uNoise, p / 6.3);
          ${winter ? 'gRag = mix(0.45, 0.15, texture2D(uWay, muv).b);' : ''}
          vec3 k = texture2D(uMask, muv + ${kind === 'outer' ? `(n2.rg - 0.5) * ${(0.5 / half).toFixed(6)}` : 'ragged(p)'}).rgb${kind === 'outer' ? ' * step(max(abs(muv.x - 0.5), abs(muv.y - 0.5)), 0.499)' : ''};
          float road = smoothstep(0.35, 0.65, k.r);
          float walk = smoothstep(0.35, 0.65, k.g) * (1.0 - road);
          vec3 flake = texture2D(uSnow, p / 2.6).rgb;
          ${winter ? '' : `vec3 tar = texture2D(uTar, p / ${LOOK.bare ? '3.1' : '2.3'}).rgb;`}
          float far = length(vViewPosition);
          vec3 white = vec3(0.79, 0.83, 0.89) * (0.72 + 0.42 * flake.r) * (0.95 + 0.1 * n1.g);
          vec3 trodden = white * mix(vec3(0.56, 0.54, 0.52), vec3(0.88), clamp(n2.r * 0.75 + n1.g * 0.45, 0.0, 1.0));
          ${winter ? '' : `
          vec3 slush = mix(vec3(0.26, 0.24, 0.22), vec3(0.42, 0.41, 0.41), n1.g) * (0.75 + 0.6 * tar.g);
          vec3 asphalt = vec3(0.12, 0.115, 0.11) * (0.5 + 1.1 * tar.g);
          vec3 col = mix(mix(white, trodden, walk), mix(slush, asphalt, 0.45), road);`}
          vec3 fine = texture2D(uSnowN, p / 1.9).xyz * 2.0 - 1.0;
          gBump = vec3(fine.x, 0.0, -fine.y) * mix(0.42, ${winter ? '0.0' : '0.24'}, road);
          ${winter ? ROAD_FACE : ''}
          ${kind === 'outer' ? '' : `
          ${winter ? '' : 'vec2 t = press(p);'}
          col = mix(col, col * vec3(0.66, 0.73, 0.85), t.r * (1.0 - road) * 0.8);
          if (walk > 0.1 && far < 26.0) {
            float near = walk * (1.0 - smoothstep(14.0, 26.0, far));
            for (int layer = 0; layer < 2; layer++) {
              vec2 q = p / 0.46 + float(layer) * vec2(0.37, 0.61);
              vec2 h = fract(sin(vec2(dot(floor(q), vec2(127.1, 311.7)), dot(floor(q), vec2(269.5, 183.3))) + float(layer) * 9.0) * 43758.5);
              vec2 l = fract(q) - 0.5 - (h - 0.5) * 0.3;
              float way = n1.r * 9.0 + (h.x - 0.5) * 0.7 + float(layer) * 3.14;
              float c = cos(way), s0 = sin(way);
              l = vec2(c * l.x - s0 * l.y, s0 * l.x + c * l.y);
              l /= vec2(0.1 - 0.035 * exp(-pow((l.y + 0.05) * 14.0, 2.0)) + l.y * 0.06, 0.29);
              float r0 = length(l);
              float print = (1.0 - smoothstep(0.45, 1.05, r0)) * smoothstep(0.3, 0.9, h.y);
              col *= 1.0 - 0.17 * print * near;
              gBump += vec3(l.x, 0.0, l.y) / max(r0, 0.2) * smoothstep(0.45, 0.9, r0) * (1.0 - smoothstep(0.9, 1.35, r0)) * 0.3 * near * smoothstep(0.3, 0.9, h.y);
            }
          }
          float e = 0.028;
          float h0 = surface(p);
          gBump += vec3(h0 - surface(p + vec2(e, 0.0)), 0.0, h0 - surface(p + vec2(0.0, e))) / e * (1.0 - smoothstep(10.0, 40.0, far)) * 0.8;`}
          ${LOOK.bare ? `
          vec3 dirt = flake * flake * 0.75 * (0.6 + 0.7 * n2.b);
          float worn = max(road, walk);
          vec2 q = p / 2.7; vec2 cell = floor(q); vec2 inside = fract(q); float d1 = 9.0; float d2 = 9.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(float(x), float(y)); vec2 h = fract(sin(vec2(dot(cell + o, vec2(127.1, 311.7)), dot(cell + o, vec2(269.5, 183.3)))) * 43758.5);
            float l = length(o + h + (n2.rg - 0.5) * 0.35 - inside); if (l < d1) { d2 = d1; d1 = l; } else d2 = min(d2, l);
          }
          float crack = (1.0 - smoothstep(0.006, 0.03, d2 - d1)) * smoothstep(0.42, 0.55, n1.b);
          col = mix(dirt, mix(tar * vec3(0.62, 0.55, 0.42), dirt * vec3(2.6, 2.2, 1.6), smoothstep(0.56, 0.72, n1.a) * 0.7) * (0.6 + 0.8 * n1.g) * (1.0 - 0.75 * crack), worn);
          gBump *= 2.4;` : ''}
          diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${winter ? 'gRough' : 'mix(0.82, 0.93, road)'};`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);')
      if (winter) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', GLARE)
    }
    material.customProgramCacheKey = () => `ground-${kind}`
    return material
  }

  snow.patch.material = make(innerMap, 'patch')
  const levels = Float32Array.from({ length: (HALF + 1) ** 2 }, (_, i) => height(MID[0] - HALF + (i % (HALF + 1)) * 2, MID[1] - HALF + Math.floor(i / (HALF + 1)) * 2))
  const heightMap = new THREE.DataTexture(levels, HALF + 1, HALF + 1, THREE.RedFormat, THREE.FloatType)
  heightMap.magFilter = heightMap.minFilter = THREE.LinearFilter
  heightMap.needsUpdate = true
  heights.value = heightMap
  const soil = make(innerMap, 'inner')
  for (let row = 0; row < 12; row++) for (let column = 0; column < 12; column++) {
    const tile = new THREE.PlaneGeometry(160, 160, 80, 80).rotateX(-Math.PI / 2).translate(MID[0] - HALF + 80 + column * 160, 0, MID[1] - HALF + 80 + row * 160)
    const [spot, normal] = [tile.getAttribute('position'), tile.getAttribute('normal')]
    for (let i = 0; i < spot.count; i++) {
      const [x, z] = [spot.getX(i), spot.getZ(i)]
      spot.setY(i, height(x, z))
      const n = new THREE.Vector3(height(x - 2, z) - height(x + 2, z), 4, height(x, z - 2) - height(x, z + 2)).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    const mesh = new THREE.Mesh(tile, soil)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const xs = [-11000, -8000, -6400, ...Array.from({ length: 361 }, (_, i) => i * 20 - 5800), 2000, 3500, 6000]
  const zs = [-12000, -9000, -7500, ...Array.from({ length: 416 }, (_, i) => i * 20 - 6900), 2000, 3500, 6000]
  const outer: number[] = []
  const faces: number[] = []
  const plots = new Map<string, number[]>()
  zs.forEach((z, j) => xs.forEach((x, i) => {
    outer.push(x, height(x, z) - (within(x, z, -5) ? 0.15 : 0) - 0.35 * (1 - THREE.MathUtils.smoothstep(aside(x, z, 34), 20, 34)), z)
    if (!i || !j || within((x + xs[i - 1]) / 2, (z + zs[j - 1]) / 2, 10)) return
    const k = j * xs.length + i
    const plot = `${Math.floor(i / 60)},${Math.floor(j / 60)}`
    if (!plots.has(plot)) plots.set(plot, [])
    for (const list of [faces, plots.get(plot)!]) list.push(k - xs.length - 1, k - 1, k, k - xs.length - 1, k, k - xs.length)
  }))
  const surroundings = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(outer, 3)).setIndex(faces)
  surroundings.computeVertexNormals()
  const soilFar = make(texture(paint(OUTER, 2048)), 'outer')
  for (const list of plots.values()) {
    const used = [...new Set(list)]
    const order = new Map(used.map((k, i) => [k, i]))
    const plot = new THREE.BufferGeometry().setIndex(list.map((k) => order.get(k)!))
    for (const name of ['position', 'normal']) plot.setAttribute(name, new THREE.Float32BufferAttribute(used.flatMap((k) => [0, 1, 2].map((n) => surroundings.getAttribute(name).array[k * 3 + n])), 3))
    scene.add(new THREE.Mesh(plot, soilFar))
  }
  const pond = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(POND.map((p) => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb9c4cf, roughness: 0.55 }))
  pond.position.y = WATER
  scene.add(pond)
  const stream = new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.16, metalness: 0.2 })
  stream.defines!.CLEAN = ''
  for (const ring of land.rivers) {
    const river = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2), stream)
    river.position.y = RIVER
    scene.add(river)
  }

  type Heap = { spot: number[]; normal: number[]; uv: number[]; skin: number[]; way: number[]; index: number[] }
  const [heaps, kerbs] = [new Map<string, Heap>(), new Map<string, Heap>()]
  const heapAt = (all: Map<string, Heap>, x: number, z: number) => {
    const key = `${Math.floor(x / 80)},${Math.floor(z / 80)}`
    if (!all.has(key)) all.set(key, { spot: [], normal: [], uv: [], skin: [], way: [], index: [] })
    return all.get(key)!
  }
  const profile = [[-0.42, 0], [-0.3, 0.2], [-0.18, 0.4], [-0.05, 0.62], [0.08, 0.82], [0.22, 0.94], [0.36, 1], [0.51, 0.96], [0.66, 0.86], [0.83, 0.7], [1, 0.52], [1.2, 0.34], [1.4, 0.2], [1.62, 0.09], [1.85, 0]]
  const packs = new Uint8Array(BANKS * BANKS)
  const pack = (x: number, z: number) => {
    const [i, j] = [Math.floor(((x - MID[0] + HALF) / (2 * HALF)) * BANKS), Math.floor(((z - MID[1] + HALF) / (2 * HALF)) * BANKS)]
    return i < 0 || j < 0 || i >= BANKS || j >= BANKS ? -1 : j * BANKS + i
  }
  const swell = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.37 + z * 0.29) * Math.sin(x * 0.11 - z * 0.19)
  const clod = (x: number, z: number) => Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.7 - x * 1.9) * 0.7 + Math.sin(x * 6.7 - z * 5.3) * Math.sin(z * 6.1 + x * 3.1) * 0.3
  const crags = new Float32Array(512 * 512)
  for (let n = 0; n < 26000; n++) {
    const [cx, cz, radius] = [Math.random() * 512, Math.random() * 512, 1 + Math.random() ** 3 * 4]
    for (let j = Math.ceil(cz - radius); j <= cz + radius; j++) for (let i = Math.ceil(cx - radius); i <= cx + radius; i++) {
      const cell = ((j + 512) % 512) * 512 + ((i + 512) % 512)
      crags[cell] = Math.max(crags[cell], Math.sqrt(Math.max(0, radius ** 2 - (i - cx) ** 2 - (j - cz) ** 2)) * 0.052)
    }
  }
  for (const r of streets) {
    const main = r.main || r.width >= 8 ? 1 : 0
    for (const side of [-1, 1]) {
      const line = r.pts.map((p, i) => {
        const [a, b] = [r.pts[Math.max(0, i - 1)], r.pts[Math.min(r.pts.length - 1, i + 1)]]
        const [before, after] = [Math.atan2(p[1] - a[1], p[0] - a[0]), Math.atan2(b[1] - p[1], b[0] - p[0])]
        const [from, to] = [i ? before : after, i < r.pts.length - 1 ? after : before]
        const half = Math.atan2(Math.sin(to - from), Math.cos(to - from)) / 2
        const off = (side * ((r.widths?.[i] ?? r.width) / 2 + 0.02)) / Math.max(0.6, Math.cos(half))
        return [p[0] - Math.sin(from + half) * off, p[1] + Math.cos(from + half) * off, from + half]
      })
      const lay = (run: number[][]) => {
        if (run.length < 12) return
        for (let i = 1; i < run.length; i++) {
          const heap = heapAt(kerbs, run[i][0], run[i][1])
          for (const [from, to, high, low] of [[0, 0, -0.2, 1], [0, 0.16, 1, 1], [0.16, 0.16, 1, -0.2]]) {
            const base = heap.spot.length / 3
            for (const k of [i - 1, i]) for (const [o, h] of [[from, high], [to, low]]) {
              const [x, z, ox, oz] = run[k]
              const lift = (r.kind === 'service' ? 0.13 : 0.23) * (h < 0 ? h : THREE.MathUtils.smoothstep(Math.min(k, run.length - 1 - k), -0.5, 3) * 1.1 - 0.1)
              heap.spot.push(x + ox * o, height(x, z) + lift, z + oz * o)
              heap.normal.push(...(from !== to ? [0, 1, 0] : [ox * (from ? 1 : -1), 0, oz * (from ? 1 : -1)]))
              heap.skin.push(k, main)
            }
            heap.index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
          }
        }
      }
      let run: number[][] = []
      const rail: { x: number; z: number; ox: number; oz: number; open: number }[] = []
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const swing = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]))
        const stones = Math.max(1, Math.round(len))
        for (let n = i > 1 ? 1 : 0; n <= stones; n++) {
          const [x, z, face] = [a[0] + (b[0] - a[0]) * (n / stones), a[1] + (b[1] - a[1]) * (n / stones), a[2] + swing * (n / stones)]
          const [ox, oz] = [-Math.sin(face) * side, Math.cos(face) * side]
          if (within(x, z, 5) && (LOOK.bare || main || swell(x, z) < (r.kind === 'service' ? 0.5 : 0.3)) && !(at(x + ox * 0.5, z + oz * 0.5) & 3) && !(at(x + ox * 0.25, z + oz * 0.25) & 2)) run.push([x, z, ox, oz])
          else {
            lay(run)
            run = []
          }
        }
        if (!LOOK.bare && r.kind !== 'service') {
          const count = Math.max(1, Math.round(len / 0.22))
          for (let n = i > 1 ? 1 : 0; n <= count; n++) {
            const [x, z, face] = [a[0] + (b[0] - a[0]) * (n / count), a[1] + (b[1] - a[1]) * (n / count), a[2] + swing * (n / count)]
            const [ox, oz] = [-Math.sin(face) * side, Math.cos(face) * side]
            const clear = within(x, z, 5) && !SHELTERS.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 6.5) && !built.clearings.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r) && !(at(x + ox * 0.6, z + oz * 0.6) & 7) && !(at(x + ox * 1.1, z + oz * 1.1) & 1) && !(at(x + ox * 1.4, z + oz * 1.4) & 5)
            rail.push({ x, z, ox, oz, open: clear ? 1 : 0 })
          }
        }
      }
      lay(run)
      const tall = r.width > 7.5 ? 0.52 : 0.4
      const rows = rail.map((q, i) => {
        let open = 0
        for (let k = -14; k <= 14; k++) open += (rail[i + k]?.open ?? 0) / 29
        const wave = swell(q.x, q.z)
        const size = Math.max(0, open * 2 - 1) * THREE.MathUtils.smoothstep(wave, 0.12, 0.45) * (0.6 + 0.5 * wave) * tall
        const shift = (Math.sin(q.x * 0.9 + q.z * 0.6) + Math.sin(q.x * 0.31 - q.z * 0.43)) * 0.09 + (1 - wave) * 0.22 + 0.2
        let [arc, last] = [0, [0, 0]]
        return profile.map(([o, h]) => {
          const out = o * (0.7 + size) + shift
          const [x, z] = [q.x + q.ox * out, q.z + q.oz * out]
          const crag = crags[(Math.floor(z / 0.08) & 511) * 512 + (Math.floor(x / 0.08) & 511)] * Math.min(1, size * 5)
          const y = size * h * (1 + clod(x, z) * 0.14) + (h ? crag : 0) - (h ? 0.05 : 0.15)
          const cell = pack(x, z)
          if (cell >= 0 && y > 0.03) packs[cell] = Math.max(packs[cell], Math.min(255, y * 300))
          const place = [o * (0.7 + size), size * h]
          if (o > profile[0][0]) arc += Math.hypot(place[0] - last[0], place[1] - last[1])
          last = place
          return [x, y, z, h, height(x, z), arc, out]
        })
      })
      for (let i = 0; i < rows.length - 1; i++) {
        if (Math.max(...rows[i].map((p) => p[1]), ...rows[i + 1].map((p) => p[1])) < 0.01) continue
        const heap = heapAt(heaps, rail[i].x, rail[i].z)
        const base = heap.spot.length / 3
        for (const k of [i, i + 1]) rows[k].forEach((p, n) => {
          const [a, b, c, e] = [rows[Math.max(0, k - 1)][n], rows[Math.min(rows.length - 1, k + 1)][n], rows[k][Math.max(0, n - 1)], rows[k][Math.min(profile.length - 1, n + 1)]]
          const v = new THREE.Vector3(b[0] - a[0], b[1] + b[4] - a[1] - a[4], b[2] - a[2]).cross(new THREE.Vector3(e[0] - c[0], e[1] + e[4] - c[1] - c[4], e[2] - c[2])).normalize()
          if (v.y < 0) v.negate()
          heap.spot.push(p[0], p[1] + p[4], p[2])
          heap.normal.push(v.x, v.y, v.z)
          heap.uv.push(n / (profile.length - 1), p[3])
          heap.skin.push(k * 0.22, p[5])
          heap.way.push(rail[k].ox, rail[k].oz, main, p[6])
        })
        for (let n = 0; n < profile.length - 1; n++) {
          const [a, b, c, e] = [base + n, base + n + 1, base + n + profile.length, base + n + 1 + profile.length]
          heap.index.push(...(side > 0 ? [a, b, c, b, e, c] : [a, c, b, b, c, e]))
        }
      }
    }
  }
  const granite = new THREE.MeshStandardMaterial({ color: LOOK.bare ? 0xa39e96 : 0xb4aea4, roughness: 0.95, side: THREE.DoubleSide })
  granite.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, weather)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 skin; varying float vStone; uniform vec4 uMain;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvStone = skin.x;\ntransformed.y -= ${LOOK.bare ? '0.0' : '0.28 * skin.y * (uMain.y + uMain.w)'};`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vStone;')
      .replace('#include <map_fragment>', `
        float thin = fwidth(vStone);
        diffuseColor.rgb *= (0.9 + 0.2 * fract(sin(floor(vStone) * 12.9) * 43758.5)) * (1.0 - 0.6 * (1.0 - smoothstep(0.006, 0.012 + thin, abs(fract(vStone + 0.5) - 0.5))) * (1.0 - smoothstep(0.02, 0.15, thin)));`)
  }
  granite.customProgramCacheKey = () => 'granite'

  const drift = new THREE.MeshStandardMaterial({ roughness: 0.92 })
  Object.assign(drift.defines!, { CLEAN: '', USE_UV: '' })
  drift.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detail, snow.uniforms, weather, { uNoise: { value: noiseMap }, uHeight: heights })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 skin; attribute vec4 way; uniform vec4 uMain, uYard; varying vec4 vKind; varying vec2 vSkin; varying vec3 vW; varying float vTall;\n${SNOW_GLSL}\nfloat crushed(vec2 t){ return smoothstep(0.04, 0.62, t.r); }`)
      .replace('#include <beginnormal_vertex>', `
        vKind = mix(uYard, uMain, way.z);
        float tall = dot(vKind, vec4(0.95, 1.25, 0.75, 1.35));
        vec3 objectNormal = normalize(normal * vec3(tall, 1.0, tall));`)
      .replace('#include <begin_vertex>', `
        vSkin = skin;
        float rise = position.y - ground(position.xz);
        vTall = max(rise, 0.0) * tall;
        vec3 transformed = position;
        transformed.xz += way.xy * (max(way.w + dot(vKind, vec4(0.25, -0.3, 0.3, -0.25)), mix(-1.0, 0.15, (vKind.x + vKind.z) * way.z)) - way.w);
        float soil = ground(transformed.xz);
        vec2 squeezed = press(transformed.xz);
        float top = soil + min(rise, 0.0) + vTall;
        transformed.y = min(top, mix(top, soil + 0.035 + vTall * 0.09, crushed(squeezed)) + squeezed.g * 0.05 * step(0.05, vTall));`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vKind; varying vec2 vSkin; varying vec3 vW; varying float vTall; uniform sampler2D uClod, uClodN; uniform float uFresh; vec3 gBump;\n${SNOW_GLSL}\nfloat crushed(vec2 t){ return smoothstep(0.04, 0.62, t.r); }`)
      .replace('#include <map_fragment>', `
        vec4 cloud = texture2D(uNoise, vW.xz / 11.0);
        vec3 lump1 = texture2D(uClod, vSkin / 1.5).rgb;
        vec3 lump2 = texture2D(uClod, vSkin.yx / 0.62 + 0.4).rgb;
        float heft = lump1.b * 0.6 + lump2.b * 0.25 + lump2.g * 0.2;
        float soiled = dot(vKind, vec4(0.5, 0.38, 0.62, 0.66)) - uFresh * 0.25;
        float clean = smoothstep(soiled - 0.3, soiled + 0.35, vUv.y * 0.3 + vUv.x * 0.62 + (cloud.g - 0.5) * 0.7 + (heft - 0.4) * 0.45);
        vec3 dirt = (mat4(vec4(0.3, 0.285, 0.265, 0.0), vec4(0.43, 0.405, 0.375, 0.0), vec4(0.27, 0.262, 0.25, 0.0), vec4(0.33, 0.265, 0.19, 0.0)) * vKind).rgb;
        vec3 pure = (mat4(vec4(0.7, 0.71, 0.73, 0.0), vec4(0.72, 0.735, 0.765, 0.0), vec4(0.62, 0.62, 0.63, 0.0), vec4(0.66, 0.635, 0.6, 0.0)) * vKind).rgb;
        diffuseColor.rgb = mix(dirt, pure, clean) * (0.3 + 1.65 * heft);
        vec3 fold = texture2D(uClodN, vSkin / 1.5).xyz * 2.0 - 1.0;
        vec3 sideways = normalize(vec3(dFdx(vSkin.y) * dFdy(vW.z) - dFdy(vSkin.y) * dFdx(vW.z), 0.0, dFdy(vSkin.y) * dFdx(vW.x) - dFdx(vSkin.y) * dFdy(vW.x)) + 1e-6);
        gBump = (vec3(sideways.z, 0.0, -sideways.x) * fold.x - sideways * fold.y) * (1.0 - smoothstep(25.0, 80.0, length(vViewPosition)));
        float packed = crushed(press(vW.xz));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.47, 0.46, 0.46) * (0.62 + 0.62 * lump2.b), packed * 0.85);
        gBump += vec3(crushed(press(vW.xz + vec2(0.05, 0.0))) - packed, 0.0, crushed(press(vW.xz + vec2(0.0, 0.05))) - packed) * min(vTall, 0.5) * 9.0;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);')
  }
  drift.customProgramCacheKey = () => 'drift'
  for (const [all, material, reach] of [[heaps, drift, 130], [kerbs, granite, 190]] as const) for (const { index, ...shape } of all.values()) {
    const heap = new THREE.BufferGeometry().setIndex(index)
    for (const [name, size] of [['spot', 3], ['normal', 3], ['uv', 2], ['skin', 2], ['way', 4]] as const) {
      if (shape[name].length) heap.setAttribute(name === 'spot' ? 'position' : name, new THREE.Float32BufferAttribute(shape[name], size))
    }
    scatter(scene, heap, material, [new THREE.Matrix4()], false, reach)
  }

  const banks = {
    at: (x: number, z: number) => (packs[pack(x, z)] ?? 0) / 300,
    press: (x: number, z: number, keep: number) => {
      const cell = pack(x, z)
      const tall = (packs[cell] ?? 0) / 300
      if (tall) packs[cell] *= keep
      return tall
    },
  }
  return { at, canvas: inner, banks }
}
