import * as THREE from 'three'
import map from './map.json'
import type { Snow } from './snow'
import { SNOW_GLSL } from './snow'
import { LOOK } from './looks'
import { yardPoint } from './yard'
import { HALF, height, MAP_UV, MID, POND, RIVER, slope, WATER, within } from './terrain'
import land from './land.json'
import { scatter, STOPS } from './props'

const SIZE = 5120
const BANKS = 4800
const OUTER = 1700

const RELIEF_GLSL = `
vec3 relief(vec3 p, float h){
  vec3 dx = dFdx(p), dy = dFdy(p);
  float hx = dFdx(h), hy = dFdy(h);
  float area = dx.x * dy.z - dx.z * dy.x;
  vec2 way = vec2(hx * dy.z - hy * dx.z, hy * dx.x - hx * dy.x) / (abs(area) < 1e-9 ? 1e-9 : area);
  return vec3(-way.x, 0.0, -way.y) / max(1.0, length(way) / 1.4);
}`

const WINTER = `
          vec4 plan = texture2D(uMask, muv);
          vec2 run = texture2D(uWay, muv).rg;
          vec2 t = press(p);
          float half0 = plan.b * 7.97;
          float wander = run.y + (n1.r - 0.5) * 0.7;
          float a = abs(wander);
          float gap = abs(run.y) - half0;
          float street = step(0.5, half0) * (1.0 - smoothstep(0.3, 1.0, gap));
          float busy = smoothstep(3.0, 4.4, half0) * street;
          float junction = plan.a * street;
          float first = 0.78 + 0.57 * smoothstep(3.3, 4.0, half0);
          float tyre = exp(-pow((a - first) / 0.4, 2.0)) + exp(-pow((a - first - 1.45) / 0.42, 2.0)) * smoothstep(2.6, 3.4, half0) * (0.45 + 0.55 * busy);
          tyre = mix(min(tyre, 1.0) * street, 0.75 * busy, junction * 0.7);
          float torn = smoothstep(1.3, 1.9, length(vec2(dFdx(run.x), dFdy(run.x))) / max(max(length(dFdx(p)), length(dFdy(p))), 1e-4));
          vec4 long1 = mix(texture2D(uNoise, vec2(run.x / 61.0, wander / 7.0)), texture2D(uNoise, p / 21.0), torn);
          vec4 long2 = mix(texture2D(uNoise, vec2(run.x / 17.0, wander / 3.3) + 0.37), texture2D(uNoise, p / 7.7 + 0.37), torn);
          vec3 lumps = texture2D(uTar, p / 1.45 + 0.21).rgb;
          float level = mix(1.08, 0.5, busy) - tyre * mix(0.42, 0.55, busy) + (exp(-a * a * 4.0) * 0.12 - exp(-run.y * run.y * 22.0) * 0.52) * busy * (1.0 - junction) + smoothstep(half0 - 1.3, half0 - 0.05, abs(run.y)) * 0.62 * busy * (1.0 - junction * 0.6);
          float grainy = (long1.g - 0.5) * 1.5 + (long2.g - 0.5) * 0.9 + (n2.g - 0.5) * 0.5 + (lumps.b - 0.4) * 0.38 + (tar.g - 0.45) * 0.3;
          float amount = level + grainy - t.r * 0.3 * busy + t.g * 0.12;
          float soft = 0.07 + smoothstep(15.0, 130.0, far) * 0.3;
          float thick = smoothstep(0.5 - soft, 0.5 + soft, amount);
          float film = smoothstep(-0.05, 0.55, amount) * (1.0 - t.r * 0.5);
          float grit = smoothstep(0.52, 0.8, tar.g);
          float bed = mix(texture2D(uTar, vec2(wander / 3.3, run.x / 4.3)).r, texture2D(uTar, p / 3.8).r, torn);
          bed = mix(max(bed, 0.33), bed, smoothstep(0.5, 0.6, n1.g));
          float close = 1.0 - smoothstep(20.0, 45.0, far);
          vec2 slab = vec2(run.x / 9.0, (run.y + 20.0) / 2.3);
          vec2 spot = floor(slab);
          vec2 luck = fract(sin(vec2(dot(spot, vec2(127.1, 311.7)), dot(spot, vec2(269.5, 183.3)))) * 43758.5);
          vec2 rim = abs(fract(slab) - 0.5 - (luck - 0.5) * 0.3) * vec2(9.0, 2.3) - vec2(0.6 + luck.x * 2.2, 0.35 + luck.y * 0.5);
          float seam = max(rim.x, rim.y) + (n2.g - 0.5) * 0.22;
          float patched = step(0.8, fract(luck.x * 7.0 + luck.y * 3.0)) * street * (1.0 - junction) * (1.0 - torn);
          vec3 asphalt = vec3(0.088, 0.084, 0.082) * (0.35 + 1.55 * bed);
          asphalt *= mix(1.0, 0.68, patched * (1.0 - smoothstep(-0.02, 0.02, seam)));
          asphalt *= 1.0 - 0.4 * patched * (1.0 - smoothstep(0.015, 0.04, abs(seam))) * close;
          float joint = abs(fract(run.x / 13.0 + (n2.r - 0.5) * 0.09) - 0.5) * 13.0;
          asphalt *= 1.0 - 0.55 * (1.0 - smoothstep(0.015, 0.05, joint)) * street * step(0.42, n1.b) * close * (1.0 - torn);
          float paint = step(4.1, half0) * (1.0 - smoothstep(0.065, 0.09, abs(run.y))) * step(fract(run.x / 9.0), 0.5) * smoothstep(0.36, 0.54, long2.g * 0.6 + tar.g * 0.45) * (1.0 - junction) * (1.0 - torn);
          asphalt = mix(asphalt, vec3(0.2, 0.185, 0.165) * (0.55 + 0.9 * tar.g), film * (0.35 + 0.4 * long1.b));
          asphalt = mix(asphalt, vec3(0.42, 0.41, 0.38), paint * 0.85);
          asphalt *= 1.0 - 0.16 * smoothstep(0.1, 0.48, amount) * (1.0 - thick);
          float fresh = clamp(0.62 - busy * 0.42 + (n1.b - 0.5) * 1.3 + (amount - 0.9) * 0.5 - tyre * 0.5 * (1.0 - busy), 0.0, 1.0);
          vec3 crust = mix(vec3(0.29, 0.272, 0.25), vec3(0.6, 0.6, 0.61), fresh) * (0.5 + 0.55 * lumps.b + 0.5 * flake.r);
          crust = mix(vec3(0.19, 0.178, 0.165) * (0.6 + 0.8 * lumps.b), crust, smoothstep(0.42, 0.85, amount + (lumps.b - 0.4) * 0.35));
          crust *= 1.0 - grit * 0.35;
          crust *= 1.0 - (1.0 - busy) * (tyre * 0.3 * smoothstep(0.35, 0.6, long2.g) + t.r * 0.22);
          float shelf = exp(-max(gap, 0.0) * 0.55) * step(0.5, half0) * (0.35 + 0.65 * smoothstep(2.0, 4.0, half0));
          float splash = shelf * smoothstep(0.25, 0.75, n2.g * 0.6 + n1.r * 0.3 + lumps.b * 0.3);
          white = mix(white, vec3(0.36, 0.335, 0.31) * (0.55 + 0.9 * lumps.b), splash * 0.8);
          trodden = mix(vec3(0.34, 0.32, 0.3), vec3(0.6, 0.6, 0.61), smoothstep(0.3, 0.7, n2.r * 0.45 + n1.g * 0.45 + lumps.b * 0.15)) * (0.55 + 0.6 * flake.r) * (1.0 - grit * 0.3);
          vec3 col = mix(mix(white, trodden, walk), mix(asphalt, crust, thick), road);
          float lump = road * thick * (0.35 + 0.65 * lumps.b) * mix(0.022, 0.016, busy) + road * (1.0 - thick) * bed * 0.0025 + (walk * 0.005 + splash * 0.03 * (1.0 - road)) * lumps.b;
          gWet = road * (1.0 - thick) * (1.0 - film * 0.6);
          gRough = mix(0.88, 0.6, gWet);
`

const SHEEN = `#include <lights_fragment_end>
          if (gWet > 0.01 && uLampKey.w >= 0.0) {
            vec2 sheenUv = ${MAP_UV.replace('p -', 'vW.xz -')};
            vec4 glow = texture2D(uLampMap, sheenUv);
            if (glow.r > 0.001) {
              vec3 toEye = normalize(cameraPosition - vW);
              vec3 toLamp = normalize(vec3(glow.g, 0.0, glow.b) / glow.r * 1.2 + vec3(0.0, 0.45, 0.0));
              vec3 upward = inverseTransformDirection(normal, viewMatrix);
              float shine = pow(max(dot(normalize(toEye + toLamp), upward), 0.0), 14.0) * (0.03 + 0.5 * pow(1.0 - max(toEye.y, 0.0), 4.0));
              reflectedLight.indirectSpecular += texture2D(uLampTone, sheenUv).rgb * vec3(1.0, 0.88, 0.78) * glow.r * shine * gWet * 0.5;
            }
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
    g.stroke()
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
          const x = p[0] - ((b[1] - a[1]) / l) * side * 8.2
          const y = p[1] + ((b[0] - a[0]) / l) * side * 8.2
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
const streets = map.roads.filter((r) => !['footway', 'path', 'steps'].includes(r.kind))

function survey() {
  const way = new Float32Array(side * side * 2)
  const best = new Float32Array(side * side).fill(1e9)
  const owner = new Int32Array(side * side).fill(-1)
  const wide = new Float32Array(side * side)
  const cross = new Float32Array(side * side)
  const ends = new Map<string, number[]>()
  streets.forEach((r, n) => { for (const p of [r.pts[0], r.pts.at(-1)!]) ends.set(p.join(), [...(ends.get(p.join()) ?? []), n]) })
  const taken = new Set<number>()
  const segments: { a: number[]; d: number[]; len: number; half: number; from: number; chain: number; first: boolean; last: boolean }[] = []
  streets.forEach((road, n) => {
    if (taken.has(n)) return
    taken.add(n)
    let line = road.pts.map((p) => [p[0], p[1], road.width / 2])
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
          line = [...line, ...pts.slice(1).map((p) => [p[0], p[1], next.width / 2])]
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
      segments.push({ a, d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len, half: Math.min(a[2], b[2]), from, chain: n, first: i === 1, last: i === line.length - 1 })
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
      if (!pass) {
        const score = gap < g.half + 0.4 ? gap * 0.5 - g.half * 10 - 100 : gap - g.half
        if (score >= best[k]) continue
        best[k] = score
        owner[k] = n
        wide[k] = g.half
        way[k * 2] = g.from + ((g.first && along < 0) || (g.last && along > g.len) ? along : t)
        way[k * 2 + 1] = gap * (x * g.d[1] - z * g.d[0] < 0 ? -1 : 1)
        continue
      }
      const main = segments[owner[k]]
      if (main.chain !== g.chain && Math.abs(main.d[0] * g.d[0] + main.d[1] * g.d[1]) < 0.9) cross[k] = Math.max(cross[k], 1 - Math.max(0, gap - g.half) / 3.5)
    }
  })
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
    return px < 0 || py < 0 || px >= SIZE || py >= SIZE ? 0 : grid[py * SIZE + px]
  }

  const { way, wide, cross } = survey()
  const wayMap = new THREE.DataTexture(way, side, side, THREE.RGFormat, THREE.FloatType)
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
  const detail = { uSnow: { value: load(LOOK.bare ? 'brown_mud_leaves_01_diff' : 'snow_02_diff') }, uSnowN: { value: load(LOOK.bare ? 'worn_asphalt_nor' : 'snow_02_nor') }, uTar: { value: load(LOOK.bare ? 'worn_asphalt_diff' : 'road_mix') } }
  const heights = { value: null as THREE.Texture | null }
  const make = (mask: THREE.Texture, kind: 'inner' | 'outer' | 'patch') => {
    const material = new THREE.MeshStandardMaterial({ roughness: 1 })
    const winter = !LOOK.bare && kind !== 'outer'
    material.defines!.CLEAN = ''
    const half = kind === 'outer' ? OUTER : HALF
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, snow.uniforms, detail, { uMask: { value: mask }, uNoise: { value: noiseMap }, uHeight: heights, uWay: { value: wayMap } })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${kind === 'patch' ? SNOW_GLSL : ''}`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      if (kind === 'patch') {
        shader.vertexShader = shader.vertexShader
          .replace('#include <beginnormal_vertex>', `
            vec2 at = position.xz + uPatch;
            vec3 objectNormal = normalize(vec3(ground(at - vec2(1.0, 0.0)) - ground(at + vec2(1.0, 0.0)), 2.0, ground(at - vec2(0.0, 1.0)) - ground(at + vec2(0.0, 1.0))));`)
          .replace('#include <begin_vertex>', `
            float edge = 1.0 - smoothstep(6.6, 9.3, max(abs(position.x), abs(position.z)));
            vec3 transformed = vec3(at.x, ground(at) + surface(at) * edge, at.y);`)
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vW; uniform sampler2D uSnow, uSnowN, uTar, uWay; vec3 gBump; float gWet, gRough;
          ${SNOW_GLSL}
          ${RELIEF_GLSL}`)
        .replace('#include <map_fragment>', `
          vec2 p = vW.xz;
          ${kind === 'inner' ? 'if (max(abs(p.x - uPatch.x), abs(p.y - uPatch.y)) < 9.25) discard;' : ''}
          vec2 muv = ${kind === 'outer' ? `(p - vec2(${MID.map((v) => v.toFixed(1)).join(', ')})) / ${(2 * half).toFixed(1)} + 0.5` : MAP_UV};
          vec4 n1 = texture2D(uNoise, p / 37.0);
          vec4 n2 = texture2D(uNoise, p / 6.3);
          vec3 k = texture2D(uMask, muv + ${kind === 'outer' ? `(n2.rg - 0.5) * ${(0.5 / half).toFixed(6)}` : 'ragged(p)'}).rgb;
          float road = smoothstep(0.35, 0.65, k.r);
          float walk = smoothstep(0.35, 0.65, k.g) * (1.0 - road);
          vec3 flake = texture2D(uSnow, p / 2.6).rgb;
          vec3 tar = texture2D(uTar, p / ${LOOK.bare ? '3.1' : '2.3'}).rgb;
          float far = length(vViewPosition);
          vec3 white = vec3(0.79, 0.83, 0.89) * (0.72 + 0.42 * flake.r) * (0.95 + 0.1 * n1.g);
          vec3 trodden = white * mix(vec3(0.56, 0.54, 0.52), vec3(0.88), clamp(n2.r * 0.75 + n1.g * 0.45, 0.0, 1.0));
          ${winter ? WINTER : `
          vec3 slush = mix(vec3(0.26, 0.24, 0.22), vec3(0.42, 0.41, 0.41), n1.g) * (0.75 + 0.6 * tar.g);
          vec3 asphalt = vec3(0.12, 0.115, 0.11) * (0.5 + 1.1 * tar.g);
          vec3 col = mix(mix(white, trodden, walk), mix(slush, asphalt, 0.45), road);`}
          vec3 fine = texture2D(uSnowN, p / 1.9).xyz * 2.0 - 1.0;
          gBump = vec3(fine.x, 0.0, -fine.y) * mix(0.42, ${winter ? '0.3 * thick' : '0.24'}, road);
          ${kind === 'outer' ? '' : `
          ${winter ? '' : 'vec2 t = press(p);'}
          col = mix(col, col * vec3(0.66, 0.73, 0.85), t.r * (1.0 - road) * 0.8);
          ${winter ? 'gBump += relief(vW, lump) * (1.0 - smoothstep(12.0, 45.0, far));' : ''}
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
      if (winter) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', SHEEN)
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
  const lines = [-6000, -3500, -2000, ...Array.from({ length: 141 }, (_, i) => i * 20 - 1400), 2000, 3500, 6000]
  const outer: number[] = []
  const faces: number[] = []
  lines.forEach((z, j) => lines.forEach((x, i) => {
    outer.push(x, height(x, z) - (within(x, z, -5) ? 0.15 : 0), z)
    if (!i || !j || within((x + lines[i - 1]) / 2, (z + lines[j - 1]) / 2, 10)) return
    const k = j * lines.length + i
    faces.push(k - lines.length - 1, k - 1, k, k - lines.length - 1, k, k - lines.length)
  }))
  const surroundings = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(outer, 3)).setIndex(faces)
  surroundings.computeVertexNormals()
  const far = new THREE.Mesh(surroundings, make(texture(paint(OUTER, 2048)), 'outer'))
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
  scene.add(far)

  const curb: THREE.Matrix4[] = []
  const heaps = new Map<string, { spot: number[]; normal: number[]; uv: number[]; index: number[] }>()
  const profile = [[-0.42, 0], [-0.3, 0.2], [-0.18, 0.4], [-0.05, 0.62], [0.08, 0.82], [0.22, 0.94], [0.36, 1], [0.51, 0.96], [0.66, 0.86], [0.83, 0.7], [1, 0.52], [1.2, 0.34], [1.4, 0.2], [1.62, 0.09], [1.85, 0]]
  const packs = new Uint8Array(BANKS * BANKS)
  const pack = (x: number, z: number) => {
    const [i, j] = [Math.floor(((x - MID[0] + HALF) / (2 * HALF)) * BANKS), Math.floor(((z - MID[1] + HALF) / (2 * HALF)) * BANKS)]
    return i < 0 || j < 0 || i >= BANKS || j >= BANKS ? -1 : j * BANKS + i
  }
  const swell = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.37 + z * 0.29) * Math.sin(x * 0.11 - z * 0.19)
  const clod = (x: number, z: number) => Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.7 - x * 1.9) * 0.7 + Math.sin(x * 6.7 - z * 5.3) * Math.sin(z * 6.1 + x * 3.1) * 0.3
  const up = new THREE.Vector3(0, 1, 0)
  for (const r of streets) {
    for (const side of [-1, 1]) {
      const line = r.pts.map((p, i) => {
        const [a, b] = [r.pts[Math.max(0, i - 1)], r.pts[Math.min(r.pts.length - 1, i + 1)]]
        const [before, after] = [Math.atan2(p[1] - a[1], p[0] - a[0]), Math.atan2(b[1] - p[1], b[0] - p[0])]
        const [from, to] = [i ? before : after, i < r.pts.length - 1 ? after : before]
        const half = Math.atan2(Math.sin(to - from), Math.cos(to - from)) / 2
        const off = (side * (r.width / 2 + 0.02)) / Math.max(0.6, Math.cos(half))
        return [p[0] - Math.sin(from + half) * off, p[1] + Math.cos(from + half) * off, from + half]
      })
      let run: THREE.Matrix4[] = []
      let carry = 0
      const rail: { x: number; z: number; ox: number; oz: number; open: number }[] = []
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
        const turn = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(d[0], d[1]))
        if (!LOOK.bare && r.kind !== 'service') {
          const count = Math.max(1, Math.round(len / 0.22))
          const swing = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]))
          for (let n = i > 1 ? 1 : 0; n <= count; n++) {
            const [x, z, face] = [a[0] + (b[0] - a[0]) * (n / count), a[1] + (b[1] - a[1]) * (n / count), a[2] + swing * (n / count)]
            const [ox, oz] = [-Math.sin(face) * side, Math.cos(face) * side]
            const clear = within(x, z, 5) && !STOPS.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 6.5) && !(at(x + ox * 0.6, z + oz * 0.6) & 7) && !(at(x + ox * 1.1, z + oz * 1.1) & 1) && !(at(x + ox * 1.4, z + oz * 1.4) & 5)
            rail.push({ x, z, ox, oz, open: clear ? 1 : 0 })
          }
        }
        let s = 0.5 + carry
        for (; s < len + 0.3; s += 1) {
          const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
          const [ox, oz] = [-d[1] * side, d[0] * side]
          const lean = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -slope(x, z, d[0], d[1])))
          if (within(x, z, 5) && (LOOK.bare || swell(x, z) < (r.kind === 'service' ? 0.5 : 0.3)) && !(at(x + ox * 0.5, z + oz * 0.5) & 3) && !(at(x + ox * 0.25, z + oz * 0.25) & 2)) {
            run.push(new THREE.Matrix4().compose(new THREE.Vector3(x + ox * 0.08, height(x, z) + (LOOK.bare ? 0.05 : r.kind === 'service' ? 0.02 : 0.08), z + oz * 0.08), lean, new THREE.Vector3(1, 1, 1)))
            if (i < line.length - 1 || s + 1 < len + 0.3) continue
          }
          if (run.length > 11) {
            for (const [k, drop] of [[0, 0.24], [1, 0.12], [2, 0.05], [run.length - 3, 0.05], [run.length - 2, 0.12], [run.length - 1, 0.24]]) run[k].elements[13] -= drop
            curb.push(...run)
          }
          run = []
        }
        carry = s - 0.5 - len
      }
      const tall = r.width > 7.5 ? 0.52 : 0.4
      const rows = rail.map((q, i) => {
        let open = 0
        for (let k = -14; k <= 14; k++) open += (rail[i + k]?.open ?? 0) / 29
        const wave = swell(q.x, q.z)
        const size = Math.max(0, open * 2 - 1) * THREE.MathUtils.smoothstep(wave, 0.12, 0.45) * (0.6 + 0.5 * wave) * tall
        const shift = (Math.sin(q.x * 0.9 + q.z * 0.6) + Math.sin(q.x * 0.31 - q.z * 0.43)) * 0.09 + (1 - wave) * 0.22
        return profile.map(([o, h]) => {
          const out = o * (0.7 + size) + shift
          const [x, z] = [q.x + q.ox * out, q.z + q.oz * out]
          const y = size * h * (1 + clod(x, z) * 0.32) - (h ? 0.05 : 0.15)
          const cell = pack(x, z)
          if (cell >= 0 && y > 0.03) packs[cell] = Math.max(packs[cell], Math.min(255, y * 300))
          return [x, y, z, h, height(x, z)]
        })
      })
      for (let i = 0; i < rows.length - 1; i++) {
        if (Math.max(...rows[i].map((p) => p[1]), ...rows[i + 1].map((p) => p[1])) < 0.01) continue
        const key = `${Math.floor(rail[i].x / 80)},${Math.floor(rail[i].z / 80)}`
        if (!heaps.has(key)) heaps.set(key, { spot: [], normal: [], uv: [], index: [] })
        const heap = heaps.get(key)!
        const base = heap.spot.length / 3
        for (const k of [i, i + 1]) rows[k].forEach((p, n) => {
          const [a, b, c, e] = [rows[Math.max(0, k - 1)][n], rows[Math.min(rows.length - 1, k + 1)][n], rows[k][Math.max(0, n - 1)], rows[k][Math.min(profile.length - 1, n + 1)]]
          const v = new THREE.Vector3(b[0] - a[0], b[1] + b[4] - a[1] - a[4], b[2] - a[2]).cross(new THREE.Vector3(e[0] - c[0], e[1] + e[4] - c[1] - c[4], e[2] - c[2])).normalize()
          if (v.y < 0) v.negate()
          heap.spot.push(p[0], p[1] + p[4], p[2])
          heap.normal.push(v.x, v.y, v.z)
          heap.uv.push(n / (profile.length - 1), p[3])
        })
        for (let n = 0; n < profile.length - 1; n++) {
          const [a, b, c, e] = [base + n, base + n + 1, base + n + profile.length, base + n + 1 + profile.length]
          heap.index.push(...(side > 0 ? [a, b, c, b, e, c] : [a, c, b, b, c, e]))
        }
      }
    }
  }
  const stone = new THREE.BoxGeometry(0.16, 0.22, 1.03)
  if (LOOK.bare) {
    const facing = stone.getAttribute('normal')
    for (let i = 0; i < facing.count; i++) if (Math.abs(facing.getX(i)) > 0.5) facing.setXYZ(i, facing.getX(i) * 0.45, 0.89, 0)
  }
  scatter(scene, stone, new THREE.MeshStandardMaterial({ color: LOOK.bare ? 0xa39e96 : 0x8b867e, roughness: 0.95 }), curb, false, 190)

  const drift = new THREE.MeshStandardMaterial({ roughness: 0.92 })
  Object.assign(drift.defines!, { CLEAN: '', USE_UV: '' })
  drift.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, detail, snow.uniforms, { uNoise: { value: noiseMap }, uHeight: heights })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vTall;\n${SNOW_GLSL}\nfloat crushed(vec2 t){ return smoothstep(0.04, 0.62, t.r); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float soil = ground(position.xz);
        vec2 squeezed = press(position.xz);
        vTall = max(position.y - soil, 0.0);
        transformed.y = min(position.y, mix(position.y, soil + 0.035 + vTall * 0.09, crushed(squeezed)) + squeezed.g * 0.05 * step(0.05, vTall));`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vTall; uniform sampler2D uTar; vec3 gBump;\n${SNOW_GLSL}\nfloat crushed(vec2 t){ return smoothstep(0.04, 0.62, t.r); }`)
      .replace('#include <map_fragment>', `
        vec3 big = texture2D(uTar, vW.xz / 2.6).rgb;
        vec3 small = texture2D(uTar, vW.zx / 0.93 + 0.4).rgb;
        vec4 cloud = texture2D(uNoise, vW.xz / 11.0);
        float mass = big.b * 0.65 + small.b * 0.35;
        float clean = smoothstep(0.25, 0.85, vUv.y * 0.62 + vUv.x * 0.22 + (cloud.g - 0.5) * 0.9 + (mass - 0.4) * 0.5);
        diffuseColor.rgb = mix(vec3(0.33, 0.31, 0.285), vec3(0.68, 0.68, 0.7), clean) * (0.52 + 1.0 * mass) * (1.0 - 0.3 * smoothstep(0.55, 0.8, small.g));
        vec2 slant = vec2(texture2D(uTar, (vW.xz + vec2(0.05, 0.0)) / 2.6).b, texture2D(uTar, (vW.xz + vec2(0.0, 0.05)) / 2.6).b);
        gBump = vec3(big.b - slant.x, 0.0, big.b - slant.y) * 1.5 * (1.0 - smoothstep(18.0, 60.0, length(vViewPosition)));
        float packed = crushed(press(vW.xz));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.47, 0.46, 0.46) * (0.62 + 0.62 * small.b), packed * 0.85);
        gBump += vec3(crushed(press(vW.xz + vec2(0.05, 0.0))) - packed, 0.0, crushed(press(vW.xz + vec2(0.0, 0.05))) - packed) * min(vTall, 0.5) * 9.0;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);')
  }
  drift.customProgramCacheKey = () => 'drift'
  for (const { spot, normal, uv, index } of heaps.values()) {
    const heap = new THREE.BufferGeometry().setIndex(index)
      .setAttribute('position', new THREE.Float32BufferAttribute(spot, 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    scatter(scene, heap, drift, [new THREE.Matrix4()], false, 130)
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
