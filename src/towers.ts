import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'
import { LOOK } from './looks'
import { height } from './terrain'
import { signTexture } from './buildings'
import { photo } from './facade'
import { lamps } from './lamps'
import { fronts } from './shops'

type Piece = { a: THREE.Vector2; b: THREE.Vector2; na: THREE.Vector2; nb: THREE.Vector2; code: string }
type Side = [string, number] | [string[], number, number]

const YELLOW = '#d2b077'
const BASE = '#a5705c'
const PALETTE: Record<string, string> = {
  Y: YELLOW, y: YELLOW, l: '#935f52', C: '#d6d2c8', D: '#d6d2c8', V: '#d0ccc2', v: '#d0ccc2', X: BASE, x: BASE,
  O: '#c49a6a', k: '#d6c795', K: '#d6c795', Z: '#7d858c',
}
function outline(start: THREE.Vector2, sides: { dir: THREE.Vector2; parts: Side[] }[]) {
  const pieces: Piece[] = []
  const at = start.clone()
  for (const { dir, parts } of sides) {
    const out = new THREE.Vector2(dir.y, -dir.x)
    for (const [code, span, rise] of parts) {
      if (typeof code === 'string') {
        const b = at.clone().addScaledVector(dir, span)
        pieces.push({ a: at.clone(), b, na: out, nb: out, code })
        at.copy(b)
        continue
      }
      const radius = (span * span / 4 + rise! * rise!) / (2 * rise!)
      const half = rise! > span / 2 ? Math.PI - Math.asin(span / 2 / radius) : Math.asin(span / 2 / radius)
      const center = at.clone().addScaledVector(dir, span / 2).addScaledVector(out, rise! - radius)
      const spoke = (k: number) => {
        const angle = -half + (2 * half * k) / code.length
        return out.clone().multiplyScalar(Math.cos(angle)).addScaledVector(dir, Math.sin(angle))
      }
      code.forEach((c, k) => pieces.push({
        a: center.clone().addScaledVector(spoke(k), radius), b: center.clone().addScaledVector(spoke(k + 1), radius), na: spoke(k), nb: spoke(k + 1), code: c,
      }))
      at.addScaledVector(dir, span)
    }
  }
  return pieces
}

function glazing(frame: string, dark: string, light: string, rows: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const [x, y] = [i * 128, j * 128]
    g.fillStyle = frame
    g.fillRect(x, y, 128, 128)
    for (let r = 0; r < rows; r++) for (let p = 0; p < 4; p++) {
      const shade = g.createLinearGradient(0, y, 0, y + 128)
      const curtain = Math.random() < 0.12
      shade.addColorStop(0, curtain ? '#b9b2a4' : light)
      shade.addColorStop(1, curtain ? '#8f897d' : dark)
      g.fillStyle = shade
      g.fillRect(x + p * 32 + 3, y + (r * 128) / rows + 4, 27, 128 / rows - 8)
    }
  }
  const night = document.createElement('canvas')
  night.width = night.height = 1024
  const n = night.getContext('2d')!
  n.fillStyle = '#000'
  n.fillRect(0, 0, 1024, 1024)
  if (LOOK.windows > 0.5) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    if (Math.random() > (LOOK.homes ? 0.36 : 0.12)) continue
    const tone = ['#ffb468', '#ffd29a', '#e8d8c4', '#ffa860', '#c9d8ea'][Math.floor(Math.random() * 5)]
    for (let r = 0; r < rows; r++) for (let p = 0; p < 4; p++) {
      n.globalAlpha = 0.35 + Math.random() * 0.4
      n.fillStyle = tone
      n.fillRect(i * 128 + p * 32 + 3, j * 128 + (r * 128) / rows + 4, 27, 128 / rows - 8)
    }
  }
  return [c, night].map((image) => {
    const t = new THREE.CanvasTexture(image)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 16
    return t
  })
}

function normalFrom(height: HTMLCanvasElement, strength: number) {
  const { width: w, height: h } = height
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w
    const down = ((y + 1) % h) * w
    for (let x = 0; x < w; x++) {
      const dx = (src[(y * w + ((x + w - 1) % w)) * 4] - src[(y * w + ((x + 1) % w)) * 4]) * strength
      const dy = (src[(down + x) * 4] - src[(up + x) * 4]) * strength
      const l = Math.hypot(dx, dy, 255)
      const i = (y * w + x) * 4
      out[i] = 127.5 + (dx / l) * 127.5
      out[i + 1] = 127.5 + (dy / l) * 127.5
      out[i + 2] = (255 / l) * 255
      out[i + 3] = 255
    }
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out.buffer), w, h), 0, 0)
  return c
}

function wallMaterials(renderer: THREE.WebGLRenderer) {
  const s = { floor: 2.9, bay: 3.1, win: [1.75, 1.55], lit: 0.42, scale: 2.4, strength: 0.6 }
  const N = 8
  const px = 2048
  const cell = px / N
  const mx = cell / s.bay
  const my = cell / s.floor
  const layers = [1, 0.5, 0.5, 0.5].map((scale) => {
    const c = document.createElement('canvas')
    c.width = c.height = px * scale
    c.getContext('2d', { willReadFrequently: true })!.scale(scale, scale)
    return c
  })
  const [color, height, orm, glow] = layers.map((c) => c.getContext('2d', { willReadFrequently: true })!)
  color.fillStyle = '#f1efea'
  height.fillStyle = '#b0b0b0'
  orm.fillStyle = 'rgb(255,225,0)'
  glow.fillStyle = '#000'
  for (const g of [color, height, orm, glow]) g.fillRect(0, 0, px, px)
  for (let i = 0; i < 9000; i++) {
    const r = 4 + Math.random() * 40
    color.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,225,0.022)' : 'rgba(40,25,10,0.014)'
    color.fillRect(Math.random() * px - r, Math.random() * px - r, r * 2, r * 3)
  }
  const blankColor = document.createElement('canvas')
  const blankHeight = document.createElement('canvas')
  blankColor.width = blankColor.height = blankHeight.width = blankHeight.height = px / 4
  blankColor.getContext('2d')!.drawImage(layers[0], 0, 0, px / 2, px / 2, 0, 0, px / 4, px / 4)
  blankHeight.getContext('2d')!.drawImage(layers[1], 0, 0, px / 4, px / 4, 0, 0, px / 4, px / 4)

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x0 = i * cell
      const y0 = j * cell
      const narrow = (i * 5 + 1) % 4 === 0 ? 0.62 : 1
      const w = s.win[0] * mx * narrow
      const h = s.win[1] * my
      const x = x0 + (cell - w) / 2
      const y = y0 + cell - 0.85 * my - h
      const streak = color.createLinearGradient(0, y + h, 0, y + h + my * 0.75)
      streak.addColorStop(0, 'rgba(35,25,18,0.34)')
      streak.addColorStop(1, 'rgba(35,25,18,0)')
      color.fillStyle = streak
      color.fillRect(x - 3, y + h, w + 6, my * 0.75)
      color.fillStyle = '#8f8b86'
      color.fillRect(x - 6, y + h, w + 12, 6)
      height.fillStyle = '#ff0000'
      height.fillRect(x - 6, y + h, w + 12, 6)
      const wood = Math.random() < 0.12
      color.fillStyle = wood ? '#6d4a31' : '#dcdad6'
      color.fillRect(x, y, w, h)
      height.fillStyle = '#500000'
      height.fillRect(x, y, w, h)
      orm.fillStyle = 'rgb(255,110,0)'
      orm.fillRect(x, y, w, h)
      const lit = Math.random() < s.lit * (LOOK.homes ? 1.05 : 0.5)
      const tint = ['255,176,92', '255,196,120', '255,162,84', '240,222,200', '255,206,140', '255,184,104', '214,224,240'][Math.floor(Math.random() * 7)]
      const panes = narrow < 1 ? 1 : i % 2 ? 3 : 2
      const f = 6
      for (let p = 0; p < panes; p++) {
        const pw = (w - f * (panes + 1)) / panes
        const pxx = x + f + p * (pw + f)
        const py = y + f
        const ph = h - f * 2
        const dark = color.createLinearGradient(0, py, 0, py + ph)
        dark.addColorStop(0, '#5d6b80')
        dark.addColorStop(1, '#2b333f')
        color.fillStyle = dark
        color.fillRect(pxx, py, pw, ph)
        orm.fillStyle = 'rgb(255,30,0)'
        orm.fillRect(pxx, py, pw, ph)
        height.fillStyle = '#300000'
        height.fillRect(pxx, py, pw, ph)
        if (lit) {
          const warm = glow.createLinearGradient(0, py, 0, py + ph)
          warm.addColorStop(0, `rgba(${tint},0.95)`)
          warm.addColorStop(1, `rgba(${tint},0.45)`)
          glow.fillStyle = warm
          glow.fillRect(pxx, py, pw, ph)
        }
        if (Math.random() < 0.65 && (p === 0 || p === panes - 1)) {
          for (let c = 0; c < pw * 0.62; c += 5) {
            const cx = p === 0 ? pxx + c : pxx + pw - c - 5
            color.fillStyle = `rgba(190,180,165,${0.25 + (c % 10) * 0.03})`
            color.fillRect(cx, py, 5, ph)
            glow.fillStyle = `rgba(0,0,0,${0.28 + (c % 10) * 0.03})`
            glow.fillRect(cx, py, 5, ph)
          }
        }
      }
    }
  }
  const wrap = (canvas: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(canvas)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.onUpdate = () => { canvas.width = canvas.height = 0 }
    return t
  }
  const ormMap = wrap(layers[2], false)
  const windows = new THREE.MeshStandardMaterial({
    map: wrap(layers[0], true), normalMap: wrap(normalFrom(layers[1], 1.4), false), roughnessMap: ormMap,
    emissiveMap: wrap(layers[3], true), emissive: 0xffffff, emissiveIntensity: 1.7, vertexColors: true,
  })
  const blank = new THREE.MeshStandardMaterial({
    map: wrap(blankColor, true), normalMap: wrap(normalFrom(blankHeight, 1.4), false), roughness: 0.9, vertexColors: true,
  })
  const [wall, relief] = ['diff', 'disp'].map((part) => {
    const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/brick_wall_003_${part}.${part === 'diff' ? 'webp' : 'jpg'}`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    return { value: t }
  })
  for (const [material, cells] of [[windows, 8], [blank, 4]] as const) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uWall: wall, uRelief: relief })
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uWall, uRelief;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          vec2 wallUv = vMapUv * ${(cells * s.scale).toFixed(2)};
          float bare = smoothstep(0.6, 0.8, roughnessFactor);
          vec3 stone = texture2D(uWall, wallUv).rgb / textureLod(uWall, wallUv, 12.0).rgb;
          diffuseColor.rgb *= mix(vec3(1.0), stone, bare * ${s.strength.toFixed(2)});`)
        .replace('#include <normal_fragment_maps>', `
          float deep = texture2D(uRelief, wallUv).r;
          vec3 dent = vec3(deep - texture2D(uRelief, wallUv + vec2(0.002, 0.0)).r, deep - texture2D(uRelief, wallUv + vec2(0.0, 0.002)).r, 0.0);
          #include <normal_fragment_maps>
          normal = normalize(normal + tbn * dent * bare * ${(s.strength * 2.2).toFixed(2)});`)
    }
    material.customProgramCacheKey = () => `wall-${cells}`
  }
  return { windows, blank }
}

let shared: Record<string, THREE.Material> | null = null
function materials(renderer: THREE.WebGLRenderer) {
  if (shared) return shared
  const wall = wallMaterials(renderer)
  const inside = panes()
  const glass = ([map, emissiveMap]: THREE.Texture[]) => new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.24, metalness: 0.1 })
  const gleam = <T extends THREE.Material>(material: T) => {
    const before = material.onBeforeCompile
    material.onBeforeCompile = (shader, context) => {
      before.call(material, shader, context)
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 toward = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.6) * uHour.x * ${LOOK.homes ? '0.055' : '0.0'} * (0.3 + 1.1 * max(dot(toward, normalize(vec3(-0.72, -0.25, 0.6))), 0.0) + 0.35 * max(toward.x, 0.0));`)
    }
    material.customProgramCacheKey = () => `gleam${material.uuid}`
    return material
  }
  return (shared = {
    windows: wall.windows, blank: gleam(wall.blank),
    band: gleam(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })),
    red: glass(glazing('#7c3b2c', '#2c2b2e', '#5a6470', 1)),
    grey: glass(glazing('#6d757c', '#3b444c', '#8b98a3', 2)),
    pane: new THREE.MeshStandardMaterial({ map: inside[0], emissiveMap: inside[1], emissive: 0xffffff, emissiveIntensity: 1.15, vertexColors: true, roughness: 0.12, metalness: 0.15 }),
    frame: gleam(new THREE.MeshStandardMaterial({ color: FRAME, roughness: 0.6 })),
    white: gleam(new THREE.MeshStandardMaterial({ color: 0xe6e5e1, roughness: 0.55 })),
    pale: gleam(new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.9 })),
    felt: new THREE.MeshStandardMaterial({ color: 0x5c5a58, roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.2 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x4a2923, roughness: 0.7 }),
    slim: glass(glazing('#7b7f80', '#3f484f', '#8b98a3', 1)),
  })
}

function raise(pieces: Piece[], y0: number, floors: number, low: number, lowColor: string, renderer: THREE.WebGLRenderer, skip = (_: Piece) => false) {
  const floor = 2.95
  const top = y0 + floors * floor
  const soup: Record<string, { p: number[]; n: number[]; t: number[]; c: number[] }> = { band: { p: [], n: [], t: [], c: [] } }
  const quad = (key: string, s: Piece, bottom: number, up: number, uv: number[], color: string, out = 0) => {
    const g = (soup[key] ??= { p: [], n: [], t: [], c: [] })
    const c = new THREE.Color(color)
    const corner = (end: boolean, y: number, u: number, v: number) => {
      const [p, n] = end ? [s.b, s.nb] : [s.a, s.na]
      g.p.push(p.x + n.x * out, y, p.y + n.y * out)
      g.n.push(n.x, 0, n.y)
      g.t.push(u, v)
      g.c.push(c.r, c.g, c.b)
    }
    for (const [end, high] of [[true, false], [false, false], [false, true], [true, false], [false, true], [true, true]] as const) corner(end, high ? up : bottom, end ? uv[0] : uv[1], high ? uv[3] : uv[2])
  }
  const cap = (s: Piece, y: number, out: number, color: string) => {
    const g = (soup.band ??= { p: [], n: [], t: [], c: [] })
    const c = new THREE.Color(color)
    const [a, b] = [s.a.clone().addScaledVector(s.na, out), s.b.clone().addScaledVector(s.nb, out)]
    for (const p of [s.b, s.a, a, s.b, a, b]) {
      g.p.push(p.x, y, p.y)
      g.n.push(0, 1, 0)
      g.t.push(0, 0)
      g.c.push(c.r, c.g, c.b)
    }
  }
  const plans = pieces.map(({ code }) => ('ygk'.includes(code) ? 'x' : 'X').repeat(low) + code.repeat(floors - low))
  pieces.forEach((s, i) => {
    const len = s.a.distanceTo(s.b)
    const cell = [1, 2, 4, 5, 6, 0][i % 6]
    quad('blank', s, y0 - 4, y0, [0, len / 12, 0, 0.36], lowColor)
    if (skip(s)) return
    const plan = plans[i]
    for (let from = 0, to = 0; from < floors; from = to) {
      while (to < floors && plan[to] === plan[from]) to++
      const code = plan[from]
      const color = 'xX'.includes(code) ? lowColor : PALETTE[code]
      const [y1, y2] = [y0 + from * floor, y0 + to * floor]
      if ('xykvXYOV'.includes(code)) {
        const windows = 'xykv'.includes(code)
        quad(windows ? 'windows' : 'blank', s, y1, y2, windows ? [cell / 8, (cell + 1) / 8, from / 8, to / 8] : [0, len / 12, (from * floor) / 11, (to * floor) / 11], color)
        continue
      }
      for (let f = from; f < to; f++) {
        const y = y0 + f * floor
        const [u, v] = [((i * 3 + f * 5) % 8) / 8, f / 8]
        if (code === 'Z') quad('grey', s, y + 0.2, y + floor, [(i % 8) / 8, (i % 8) / 8 + 0.125, v, v + 0.125], '#ffffff', 0.05)
        else quad(code === 'K' ? 'slim' : code === 'D' ? 'grey' : 'red', s, y + 1.1, y + floor - 0.1, [u, u + 0.125, v, v + 0.125], '#ffffff', 0.02)
        const band = code === 'Z' ? 0.2 : 1.15
        quad('band', s, y - 0.12, y + band, [0, 1, 0, 1], color, 0.16)
        cap(s, y + band, 0.16, color)
        cap(s, y - 0.12, 0.16, color)
      }
    }
    quad('blank', s, top, top + 1.1, [0, len / 12, 0, 0.1], PALETTE[plan[floors - 1]])
  })
  const group = new THREE.Group()
  const look = materials(renderer)
  for (const [key, g] of Object.entries(soup)) {
    const shape = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute(g.t, 2)).setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3))
    group.add(new THREE.Mesh(shape, look[key]))
  }
  const roof = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pieces.map((s) => new THREE.Vector2(s.a.x, -s.a.y)))).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5c5a58, roughness: 0.95 }))
  roof.position.y = top + 0.5
  group.add(roof)
  return { group, top }
}

const finish = (group: THREE.Group) => group.traverse((o) => { o.castShadow = o.receiveShadow = true })

type Spot = [number, number]
type Facade = { from: THREE.Vector2; along: THREE.Vector2; out: THREE.Vector2 }
type Hole = { at: number; wide: number; tall?: number; low?: number }
type Rack = { band: string; glazed: number; back: string; crown?: number }

const FLOOR = 2.95
const FLOORS = 25
const OCHRE = '#c4a468'
const BRICK = '#8f5343'
const STONE = '#c6c0b2'
const RUST = '#935042'
const JOINT = '#d9cba4'
const FRAME = '#6e2a20'

function panes() {
  const [day, night] = ['#1b2027', '#000000'].map((fill) => {
    const c = document.createElement('canvas')
    c.width = c.height = 1024
    const g = c.getContext('2d')!
    g.fillStyle = fill
    g.fillRect(0, 0, 1024, 1024)
    return g
  })
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const [x, y] = [i * 128, j * 128]
    const lit = j < 3
    const sky = day.createLinearGradient(0, y, 0, y + 128)
    sky.addColorStop(0, '#66758a')
    sky.addColorStop(0.55, '#36404c')
    sky.addColorStop(1, '#20262d')
    day.fillStyle = sky
    day.fillRect(x, y, 128, 128)
    if (lit && LOOK.windows > 0.5) {
      const tone = ['255,178,96', '255,198,124', '255,166,88', '242,224,202', '255,208,142', '255,186,108', '206,220,240', '255,190,130'][i]
      const warm = night.createRadialGradient(x + 64, y + 22, 4, x + 64, y + 40, 110)
      warm.addColorStop(0, `rgba(${tone},1)`)
      warm.addColorStop(1, `rgba(${tone},.42)`)
      night.fillStyle = warm
      night.fillRect(x, y, 128, 128)
      night.fillStyle = 'rgba(30,14,6,.55)'
      if (i % 3 === 0) night.fillRect(x + 20 + i * 5, y + 74, 34, 54)
      if (i % 3 === 1) night.fillRect(x + 78, y + 48, 24, 80)
    }
    const drape = Math.random()
    if (drape > 0.72) continue
    const cloth = ['214,206,190', '196,178,150', '172,120,96', '206,212,216'][Math.floor(Math.random() * 4)]
    for (const side of drape < 0.2 ? [0] : [0, 1]) for (let k = 0; k < (drape < 0.2 ? 128 : 34); k += 6) {
      const px = side ? x + 122 - k : x + k
      day.fillStyle = `rgba(${cloth},${0.5 + (k % 12) * 0.03})`
      day.fillRect(px, y, 6, 128)
      night.fillStyle = `rgba(60,28,10,${0.32 + (k % 12) * 0.025})`
      if (lit) night.fillRect(px, y, 6, 128)
    }
  }
  return [day, night].map(({ canvas }) => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 16
    return t
  })
}

export function slabTower(corner: number[], next: number[], y0: number, renderer: THREE.WebGLRenderer, drum: boolean, ruddy: boolean) {
  const e = new THREE.Vector2(next[0] - corner[0], next[1] - corner[1]).normalize()
  const s = new THREE.Vector2(-e.y, e.x)
  const spot = (x: number, z: number) => new THREE.Vector2(corner[0], corner[1]).addScaledVector(e, x).addScaledVector(s, z)
  const [LONG, DEEP] = [30.7, 21]
  const south: Facade = { from: spot(0, DEEP), along: e, out: s }
  const east: Facade = { from: spot(LONG, DEEP), along: s.clone().negate(), out: e }
  const north: Facade = { from: spot(LONG, 0), along: e.clone().negate(), out: s.clone().negate() }
  const west: Facade = { from: spot(0, 0), along: s, out: e.clone().negate() }
  const place = (f: Facade, [u, d]: Spot) => f.from.clone().addScaledVector(f.along, u).addScaledVector(f.out, d)
  const top = y0 + FLOORS * FLOOR
  const soup: Record<string, { p: number[]; n: number[]; t: number[]; c: number[] }> = {}
  const bars: THREE.Matrix4[] = []
  const frames: Record<string, { wide: number; tall: number; list: THREE.Matrix4[] }> = {}

  const put = (key: string, a: THREE.Vector2, b: THREE.Vector2, y1: number, y2: number, color: string, shade = 1, uv?: number[], round?: THREE.Vector2) => {
    const g = (soup[key] ??= { p: [], n: [], t: [], c: [] })
    const c = new THREE.Color(color).multiplyScalar(shade)
    const n = new THREE.Vector2(a.y - b.y, b.x - a.x).normalize()
    const run = a.x * (e.x + s.x) + a.y * (e.y + s.y)
    const [u1, u2, v1, v2] = uv ?? [run / 12, (run + a.distanceTo(b)) / 12, y1 / 11, y2 / 11]
    for (const [end, high] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = end ? b : a
      const m = round ? p.clone().sub(round).normalize() : n
      g.p.push(p.x, high ? y2 : y1, p.y)
      g.n.push(m.x, 0, m.y)
      g.t.push(end ? u2 : u1, high ? v2 : v1)
      g.c.push(c.r, c.g, c.b)
    }
  }
  const lid = (points: THREE.Vector2[], y: number, up: boolean, color: string, shade = 1) => {
    const g = (soup.band ??= { p: [], n: [], t: [], c: [] })
    const c = new THREE.Color(color).multiplyScalar(shade)
    for (let i = 1; i + 1 < points.length; i++) for (const q of up ? [points[0], points[i], points[i + 1]] : [points[0], points[i + 1], points[i]]) {
      g.p.push(q.x, y, q.y)
      g.n.push(0, up ? 1 : -1, 0)
      g.t.push(q.x / 3, q.y / 3)
      g.c.push(c.r, c.g, c.b)
    }
  }
  const bar = (a: THREE.Vector2, b: THREE.Vector2, y1: number, y2: number, thick: number) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(a.y - b.y, b.x - a.x))
    bars.push(new THREE.Matrix4().compose(new THREE.Vector3((a.x + b.x) / 2, (y1 + y2) / 2, (a.y + b.y) / 2), turn, new THREE.Vector3(a.distanceTo(b) + thick, y2 - y1, thick)))
  }
  const glass = (a: THREE.Vector2, b: THREE.Vector2, y1: number, y2: number, chance: number) => {
    const row = Math.random() < chance * (LOOK.homes ? 1 : 0.4) ? Math.floor(Math.random() * 3) : 3 + Math.floor(Math.random() * 5)
    const [u, v] = [Math.floor(Math.random() * 8) / 8, 1 - (row + 1) / 8]
    put('pane', a, b, y1, y2, '#ffffff', 1, [u + 0.004, u + 0.121, v + 0.004, v + 0.121])
  }
  const wall = (f: Facade, from: Spot, to: Spot, k0: number, k1: number, color: string, holes: Hole[] = [], shade = 1, round?: THREE.Vector2) => {
    const [a, b] = [place(f, from), place(f, to)]
    const way = b.clone().sub(a)
    const long = way.length()
    way.normalize()
    const out = new THREE.Vector2(-way.y, way.x)
    const at = (x: number, d = 0) => a.clone().addScaledVector(way, x).addScaledVector(out, d)
    if (!holes.length) put('blank', a, b, y0 + k0 * FLOOR, y0 + k1 * FLOOR, color, shade, undefined, round)
    for (let k = k0; k < k1; k++) {
      const y = y0 + k * FLOOR
      if (k > 1 && (color === OCHRE || color === STONE)) put('band', at(0, 0.015), at(long, 0.015), y - 0.05, y + 0.05, color === OCHRE ? JOINT : '#d8d3c8', shade)
      if (!holes.length) continue
      const front = at(long / 2, 0.6)
      if (!k && height(front.x, front.y) > y + 0.7) {
        put('blank', a, b, y, y + FLOOR, color, shade)
        continue
      }
      let x = 0
      for (const { at: middle, wide, tall = 1.6, low = 0.85 } of holes) {
        const [x1, x2, y1, y2] = [middle - wide / 2, middle + wide / 2, y + low, y + low + tall]
        put('blank', at(x), at(x1), y, y + FLOOR, color, shade)
        put('blank', at(x1), at(x2), y, y1, color, shade)
        put('blank', at(x1), at(x2), y2, y + FLOOR, color, shade)
        put('blank', at(x1), at(x1, -0.24), y1, y2, color, shade * 0.62)
        put('blank', at(x2, -0.24), at(x2), y1, y2, color, shade * 0.62)
        lid([at(x1, -0.24), at(x1), at(x2), at(x2, -0.24)], y2, false, color, shade * 0.45)
        glass(at(x1, -0.2), at(x2, -0.2), y1, y2, 0.44)
        const center = at(middle, -0.17)
        ;(frames[`${wide}x${tall}`] ??= { wide, tall, list: [] }).list.push(new THREE.Matrix4().compose(new THREE.Vector3(center.x, (y1 + y2) / 2, center.y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(out.x, out.y)), new THREE.Vector3(1, 1, 1)))
        x = x2
      }
      put('blank', at(x), at(long), y, y + FLOOR, color, shade)
    }
  }
  const rack = (f: Facade, path: Spot[], k0: number, k1: number, { band, glazed, back, crown }: Rack) => {
    const line = path.map((p) => place(f, p))
    const [first, last] = [line[0], line[line.length - 1]]
    const inner = line.map((p, i) => {
      if (i === 0 || i === line.length - 1) return p.clone()
      const [a, b] = [line[i - 1], line[i + 1]]
      return p.clone().addScaledVector(new THREE.Vector2(a.y - b.y, b.x - a.x).normalize(), -0.16)
    })
    const chord = last.clone().sub(first)
    const span = chord.length()
    chord.normalize()
    const face = new THREE.Vector2(-chord.y, chord.x).multiplyScalar(0.03)
    for (let k = k0; k < k1; k++) {
      const y = y0 + k * FLOOR
      const brow = k === crown
      const [low, high] = [y + (brow ? 0.25 : 1.05), y + 2.72]
      put('blank', first, last, y, y + FLOOR, back, 0.72)
      for (let x = 0.5; x + 1.6 < span; x += 2.7) glass(first.clone().addScaledVector(chord, x).add(face), first.clone().addScaledVector(chord, x + 1.5).add(face), y + 0.3, y + 2.35, 0.4)
      lid(line, y - 0.14, false, '#b9b2a4', k === k0 ? 0.6 : 0.42)
      lid(line, y + 0.02, true, '#8a857b', 0.6)
      const open = Array.from({ length: Math.ceil(line.length / 3) }, () => Math.random() > glazed)
      for (let i = 0; i + 1 < line.length; i++) {
        const [a, b, c, d] = [line[i], line[i + 1], inner[i], inner[i + 1]]
        put('blank', a, b, y - 0.14, low, brow ? FRAME : band)
        put('blank', d, c, y, low, band, 0.5)
        lid([c, a, b, d], low, true, band)
        put('band', a, b, y + FLOOR - 0.24, y + FLOOR - 0.14, FRAME)
        bar(c, d, low, low + 0.07, 0.08)
        bar(c, d, high - 0.05, high + 0.02, 0.08)
        bar(c, c, low, high, 0.075)
        if (open[Math.floor(i / 3)] && !brow) continue
        bar(c, d, y + 2.2, y + 2.25, 0.05)
        const half = c.clone().lerp(d, 0.5)
        if (c.distanceTo(d) > 0.8) bar(half, half, low, high, 0.045)
        glass(c, d, low, high, 0.16)
      }
    }
    lid(line, y0 + k1 * FLOOR - 0.14, false, '#b9b2a4', 0.42)
  }
  const bend = (from: number, to: number, rise: number) => {
    const [half, middle] = [(to - from) / 2, (to + from) / 2]
    const radius = (half * half + rise * rise) / (2 * rise)
    const depth = (u: number) => Math.sqrt(Math.max(0, radius ** 2 - (u - middle) ** 2)) - radius + rise
    const arc = (a: number, b: number) => {
      const steps = Math.ceil((b - a) / 0.85)
      return Array.from({ length: steps + 1 }, (_, i) => a + ((b - a) * i) / steps).map((u): Spot => [u, depth(u)])
    }
    return { depth, arc, hub: [middle, rise - radius] as Spot, radius }
  }
  const curve = (f: Facade, arc: ReturnType<typeof bend>, us: number[], k0: number, k1: number, color: string, wide = 0) => {
    for (let i = 0; i + 1 < us.length; i++) {
      const [a, b]: Spot[] = [[us[i], arc.depth(us[i])], [us[i + 1], arc.depth(us[i + 1])]]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (wide && long > wide + 0.3) wall(f, a, b, k0, k1, color, [{ at: long / 2, wide }])
      else wall(f, a, b, k0, k1, color, [], 1, place(f, arc.hub))
    }
  }
  const boxed = (f: Facade, u0: number, u1: number, d: number, color: string) => {
    const line = ([[u0, d], [u0 + 0.35, d + 0.6], [u1 - 0.35, d + 0.6], [u1, d]] as Spot[]).map((p) => place(f, p))
    const [a, b] = [line[1].clone().lerp(line[0], 0.45), line[2].clone().lerp(line[3], 0.45)]
    for (let k = 1; k < FLOORS; k++) {
      const y = y0 + k * FLOOR
      for (let i = 0; i < 3; i++) put('blank', line[i], line[i + 1], y - 0.42, y + 0.84, k < 2 ? BRICK : color)
      lid(line, y - 0.42, false, color, 0.45)
      lid(line, y + 0.84, true, color)
      glass(a, b, y + 0.86, y + FLOOR - 0.44, 0.5)
      glass(line[0], a, y + 0.86, y + FLOOR - 0.44, 0.2)
      glass(b, line[3], y + 0.86, y + FLOOR - 0.44, 0.2)
      const center = a.clone().lerp(b, 0.5).addScaledVector(f.out, 0.03)
      const wide = Math.round(a.distanceTo(b) * 100) / 100
      ;(frames[`${wide}x1.65`] ??= { wide, tall: 1.65, list: [] }).list.push(new THREE.Matrix4().compose(new THREE.Vector3(center.x, y + 1.685, center.y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(f.out.x, f.out.y)), new THREE.Vector3(1, 1, 1)))
    }
  }
  const nose = (u0: number, u1: number, d: number): Spot[] => [[u0, 0], [u0 + 0.2, d * 0.45], [u0 + (u1 - u0) * 0.42, d * 0.78], [u0 + (u1 - u0) * 0.76, d], [u1, 0]]
  const lower = (f: Facade, from: Spot, to: Spot, holes: Hole[]) => {
    wall(f, from, to, 0, 2, BRICK, holes)
    wall(f, from, to, 2, FLOORS, OCHRE, holes)
  }
  const ribs = (f: Facade, u0: number, u1: number, floors: number[]) => {
    for (const k of floors) put('blank', place(f, [u0, 0.02]), place(f, [u1, 0.02]), y0 + k * FLOOR + 0.85, y0 + k * FLOOR + 2.45, RUST)
  }
  const plate = (f: Facade, points: Spot[], y: number, up: boolean, color: string, shade: number) => lid(points.map((p) => place(f, p)), y, up, color, shade)

  for (const [k0, k1, color] of [[0, 2, BRICK], [2, 17, OCHRE], [17, 20, ruddy ? BRICK : OCHRE], [20, FLOORS, OCHRE]] as const) wall(south, [0, 0], [3.6, 0], k0, k1, color, [{ at: 1.9, wide: 1.5 }])
  const bay = bend(3.6, 14.4, 2.4)
  wall(south, [3.6, 0], [14.4, 0], 0, 1, BRICK)
  wall(south, [3.6, 0], [8, -1.7], 1, 4, BRICK, [{ at: 2.6, wide: 1.5 }], 0.92)
  wall(south, [8, -1.7], [8, 1.5], 1, 4, '#a9603f', [], 0.8)
  wall(south, [8, 1.5], [8.5, 1.5], 1, 4, '#a9603f')
  wall(south, [8.5, 1.5], [8.5, -1.2], 1, 4, '#a9603f', [], 0.6)
  wall(south, [8.5, -1.2], [11.6, -1.2], 1, 4, BRICK, [], 0.7)
  rack(south, [[8.5, 0.9], [9.6, 1.15], [10.8, 1.1], [11.8, 0.85]], 1, 4, { band: RUST, glazed: 0.8, back: BRICK })
  wall(south, [11.8, 0.85], [14.4, 0], 1, 4, BRICK, [{ at: 1.35, wide: 1.5 }])
  plate(south, [[3.6, 0], [14.4, 0], [11.6, -1.2], [8, -1.7]], y0 + 4 * FLOOR - 0.02, false, STONE, 0.4)
  plate(south, [[3.6, 0], [11.6, 0], [11.6, -1.9], [3.6, -1.9]], y0 + 17 * FLOOR - 0.02, false, STONE, 0.4)
  rack(south, [...bay.arc(3.6, 11.6), [11.6, 0]], 4, 11, { band: STONE, glazed: 0.6, back: BRICK, crown: 10 })
  for (const [k0, k1] of [[4, 10], [17, 23]]) {
    const [u, d] = [9.1, bay.depth(9.1)]
    const [y1, y2] = [y0 + k0 * FLOOR - 0.14, y0 + k1 * FLOOR]
    put('blank', place(south, [u, d + 0.1]), place(south, [u + 0.32, d + 0.1]), y1, y2, STONE)
    put('blank', place(south, [u, d - 0.1]), place(south, [u, d + 0.1]), y1, y2, STONE, 0.7)
    put('blank', place(south, [u + 0.32, d + 0.1]), place(south, [u + 0.32, d - 0.1]), y1, y2, STONE, 0.7)
  }
  curve(south, bay, [11.6, 11.9, 13.95, 14.4], 4, 17, STONE, 1.5)
  plate(south, [[11.6, 0], [11.6, bay.depth(11.6)], [13, bay.depth(13)], [14.4, 0]], y0 + 4 * FLOOR, false, STONE, 0.5)
  wall(south, [3.6, 0], [7.9, 0.5], 11, 17, OCHRE, [{ at: 2.5, wide: 1.5 }])
  plate(south, [[3.6, 0], ...bay.arc(3.6, 11.6), [11.6, -1.9], [3.6, -1.9]], y0 + 11 * FLOOR, true, '#8a857b', 0.7)
  wall(south, [7.9, 0.5], [8.3, 0.5], 11, 17, '#e4dcc8')
  wall(south, [8.3, 0.5], [8.3, -1.9], 11, 17, OCHRE, [], 0.5)
  wall(south, [8.3, -1.9], [11.6, -1.9], 11, 17, BRICK, [], 0.6)
  wall(south, [11.6, -1.9], [11.6, bay.depth(11.6)], 11, 17, STONE, [], 0.62)
  rack(south, [[8.3, -0.5], [9.2, 0.3], [10.6, 0.45], [11.6, -0.3]], 11, 17, { band: RUST, glazed: 0.6, back: BRICK })
  rack(south, [...bay.arc(3.6, 9), ...[10.4, 11.9, 13.4, 14.9, 16.4, 17.9, 19.4, 20.9, 22.4].map((u): Spot => [u, 2.4 - (u - 9) * 0.1]), [23.3, 0]], 17, 19, { band: STONE, glazed: 0.7, back: BRICK })
  rack(south, [...bay.arc(3.6, 11.6), [11.6, 0]], 19, 23, { band: STONE, glazed: 0.7, back: BRICK })
  curve(south, bay, [11.6, 11.9, 13.95, 14.4], 19, 23, STONE, 1.5)
  curve(south, bay, bay.arc(3.6, 14.4).map(([u]) => u), 23, FLOORS, STONE)
  wall(south, [14.4, 0], [20, 0], 0, 2, BRICK, [{ at: 2.8, wide: 1.5 }])
  wall(south, [14.4, 0], [20, 0], 2, 17, OCHRE, [{ at: 2.8, wide: 1.5 }])
  ribs(south, 14.45, 16.35, [4, 5, 6, 7])
  ribs(south, 18.05, 19.95, [4, 5, 6, 7])
  wall(south, [14.4, 0], [14.4, 1.7], 19, FLOORS, OCHRE, [], 0.8)
  wall(south, [14.4, 1.7], [20, 1.4], 19, FLOORS, OCHRE, [{ at: 2.8, wide: 1.5 }])
  wall(south, [20, 1.4], [20, 0], 19, FLOORS, OCHRE, [], 0.7)
  wall(south, [20, 0], [23.3, 0], 0, 1, BRICK, [{ at: 1.6, wide: 1.5 }])
  rack(south, nose(20, 23.3, 1.7), 1, 9, { band: STONE, glazed: 0.75, back: BRICK })
  rack(south, nose(20, 23.3, 1.7), 9, 17, { band: RUST, glazed: 0.75, back: BRICK })
  rack(south, nose(20, 23.3, 1.5), 19, 23, { band: STONE, glazed: 0.75, back: BRICK })
  wall(south, [20, 0], [23.3, 0], 23, FLOORS, STONE)
  lower(south, [23.3, 0], [30.7, 0], [{ at: 1.9, wide: 1.5 }])
  ribs(south, 26.2, 27.7, [16, 17, 18])
  boxed(south, 27.7, 30.5, 0, OCHRE)

  lower(east, [0, 0], [4.6, 0], [])
  rack(east, nose(0.9, 4.4, 1.6), 1, 9, { band: STONE, glazed: 0.75, back: BRICK })
  rack(east, nose(0.9, 4.4, 1.6), 9, 19, { band: RUST, glazed: 0.75, back: BRICK })
  rack(east, nose(0.9, 4.4, 1.6), 19, 23, { band: STONE, glazed: 0.75, back: BRICK })
  lower(east, [4.6, 0], [7.8, 0], [{ at: 1.7, wide: 1.5 }])
  const rear = bend(7.8, 15.6, 1.8)
  wall(east, [7.8, 0], [15.6, 0], 0, 1, BRICK, [{ at: 2, wide: 1.5 }, { at: 5.8, wide: 1.5 }])
  curve(east, rear, [7.8, 8.4, 10.6, 11.2, 12.2, 12.8, 15, 15.6], 1, FLOORS, STONE, 1.5)
  plate(east, rear.arc(7.8, 15.6), y0 + FLOOR, false, STONE, 0.5)
  lower(east, [15.6, 0], [21, 0], [{ at: 1.4, wide: 0.9 }])
  boxed(east, 18, 20.8, 0, OCHRE)

  lower(north, [0, 0], [5.6, 0], [{ at: 1.6, wide: 1.5 }, { at: 4.2, wide: 0.9 }])
  const back = bend(5.6, 13.8, 2.2)
  wall(north, [5.6, 0], [13.8, 0], 0, 1, BRICK, [{ at: 2.2, wide: 1.5 }, { at: 6, wide: 1.5 }])
  rack(north, back.arc(5.6, 13.8), 1, 23, { band: STONE, glazed: 0.25, back: '#8d7f6a' })
  curve(north, back, back.arc(5.6, 13.8).map(([u]) => u), 23, FLOORS, STONE)
  wall(north, [13.8, 0], [17.2, 0], 0, 1, BRICK)
  rack(north, nose(13.8, 17.2, 1.3), 1, 23, { band: RUST, glazed: 0.7, back: BRICK })
  wall(north, [13.8, 0], [17.2, 0], 23, FLOORS, OCHRE)
  lower(north, [17.2, 0], [23.6, 0], [{ at: 1.6, wide: 0.9 }, { at: 4.4, wide: 1.5 }])
  for (const [k0, k1, color] of [[0, 2, BRICK], [2, FLOORS, OCHRE]] as const) {
    wall(north, [23.6, 0], [23.6, 1.3], k0, k1, color, [], 0.8)
    wall(north, [23.6, 1.3], [30.7, 1.3], k0, k1, color, [{ at: 2.2, wide: 1.5 }])
    wall(north, [30.7, 1.3], [30.7, 0], k0, k1, color)
  }
  boxed(north, 27.8, 30.6, 1.3, OCHRE)

  lower(west, [0, 0], [3.4, 0], [{ at: 1.7, wide: 1.5 }])
  const barrel = bend(3.4, 12.6, 2.3)
  wall(west, [3.4, 0], [12.6, 0], 0, 1, BRICK, [{ at: 3, wide: 1.9, tall: 2 }])
  curve(west, barrel, [3.4, 3.8, 4.3, 4.9, 7.4, 7.9, 8.5], 1, FLOORS, STONE, 1.9)
  plate(west, barrel.arc(3.4, 12.6), y0 + FLOOR - 0.14, false, STONE, 0.5)
  rack(west, [[8.5, 0], ...barrel.arc(8.5, 12.6)], 1, 8, { band: STONE, glazed: 0.95, back: BRICK })
  plate(west, [...barrel.arc(8.5, 12.6), [8.5, 0]], y0 + 8 * FLOOR, true, '#8a857b', 0.7)
  wall(west, [8.5, barrel.depth(8.5)], [8.5, 0], 8, 18, STONE, [], 0.65)
  wall(west, [8.5, 0], [12.6, 0], 8, 18, BRICK, [], 0.75)
  rack(west, [[8.5, 0], [8.5, 1.3], [9.4, 1.4], [10.6, 1.6], [11.7, 1.9], [12.6, 0]], 8, 18, { band: RUST, glazed: 0.85, back: BRICK })
  curve(west, barrel, barrel.arc(8.5, 12.6).map(([u]) => u), 18, FLOORS, STONE)
  lower(west, [12.6, 0], [21, 0], [{ at: 2.3, wide: 0.9 }])

  const rim = ([
    ...bay.arc(3.6, 14.4).map((p) => [south, p]), ...[[14.4, 1.7], [20, 1.4], [20, 0], [30.7, 0]].map((p) => [south, p]),
    ...rear.arc(7.8, 15.6).map((p) => [east, p]), [east, [21, 0]],
    ...back.arc(5.6, 13.8).map((p) => [north, p]), ...[[23.6, 0], [23.6, 1.3], [30.7, 1.3], [30.7, 0]].map((p) => [north, p]),
    ...barrel.arc(3.4, 12.6).map((p) => [west, p]), [west, [21, 0]],
  ] as [Facade, Spot][]).map(([f, p]) => place(f, p))
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length]
    if (a.distanceTo(b) < 0.05) return
    put('blank', a, b, top, top + 1.1, STONE)
    put('blank', b, a, top + 0.3, top + 1.1, STONE, 0.7)
  })
  for (const [f, u] of [[south, LONG], [east, DEEP], [north, LONG], [west, DEEP]] as const) put('blank', place(f, [0, 0]), place(f, [u, 0]), y0 - 4, y0, BRICK, 0.8)
  put('blank', place(north, [23.6, 1.3]), place(north, [30.7, 1.3]), y0 - 4, y0, BRICK, 0.8)

  const group = new THREE.Group()
  const look = materials(renderer)
  for (const [key, g] of Object.entries(soup)) {
    const shape = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3))
      .setAttribute('uv', new THREE.Float32BufferAttribute(g.t, 2)).setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3))
    group.add(new THREE.Mesh(shape, look[key]))
  }
  const crowd = (geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length)
    list.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  crowd(new THREE.BoxGeometry(1, 1, 1), look.frame, bars)
  for (const { wide, tall, list } of Object.values(frames)) {
    const cuts = wide < 1 ? [] : wide < 1.7 ? [0.12] : [-wide / 6, wide / 6]
    const parts = [[0, tall / 2 - 0.04, wide, 0.08], [0, 0.04 - tall / 2, wide, 0.08], [0.04 - wide / 2, 0, 0.08, tall], [wide / 2 - 0.04, 0, 0.08, tall], ...cuts.map((x) => [x, 0, 0.1, tall])]
      .map(([x, y, w, h]) => new THREE.BoxGeometry(w, h, 0.08).translate(x, y, 0))
    parts.push(new THREE.BoxGeometry(wide + 0.12, 0.05, 0.3).translate(0, -tall / 2 - 0.02, 0.09))
    crowd(mergeGeometries(parts), look.white, list)
  }
  const roof = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(rim.map((p) => new THREE.Vector2(p.x, -p.y)))).rotateX(-Math.PI / 2), look.felt)
  roof.position.y = top + 0.3
  group.add(roof)
  const hub = place(south, bay.hub)
  const size = bay.radius
  if (drum) {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(size, size, 4.4, 56), look.pale)
    shell.position.set(hub.x, top + 2.2, hub.y)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(size - 0.3, size - 0.3, 0.1, 56), look.felt)
    cap.position.set(hub.x, top + 4.4, hub.y)
    group.add(shell, cap)
    const slits: THREE.Matrix4[] = []
    for (let k = 0; k < 40; k++) if (k % 5 < 3) slits.push(new THREE.Matrix4().compose(new THREE.Vector3(hub.x + Math.sin((k * Math.PI) / 20) * size, top + 2.5, hub.y + Math.cos((k * Math.PI) / 20) * size), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (k * Math.PI) / 20), new THREE.Vector3(0.7, 1.5, 0.1)))
    crowd(new THREE.BoxGeometry(1, 1, 1), look.dark, slits)
  } else {
    const steel = [1.2, 2.6, 4].map((y) => new THREE.TorusGeometry(size, 0.2, 6, 48).rotateX(Math.PI / 2).translate(hub.x, top + y, hub.y).toNonIndexed())
    for (let k = 0; k < 20; k++) {
      const [x, z] = [hub.x + Math.cos((k * Math.PI) / 10) * size, hub.y + Math.sin((k * Math.PI) / 10) * size]
      steel.push(new THREE.BoxGeometry(0.28, 4.2, 0.28).translate(x, top + 2.1, z).toNonIndexed())
      if (k < 10) steel.push(new THREE.BoxGeometry(size * 2, 0.18, 0.18).rotateY((-k * Math.PI) / 10).translate(hub.x, top + 4, hub.y).toNonIndexed())
    }
    group.add(new THREE.Mesh(mergeGeometries(steel), look.steel))
  }
  const block = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 3.6), look.pale)
  const middle = spot(22, 9)
  block.position.set(middle.x, top + 1.5, middle.y)
  block.rotation.y = Math.atan2(-e.y, e.x)
  group.add(block)
  finish(group)
  const ring = ([[south, [0, 0]], [south, [6.4, 0]], [south, [6.4, 2]], [south, [12.9, 2]], [south, [12.9, 0]], [east, [0, 0]], [north, [0, 0]], [north, [23.6, 0]], [north, [23.6, 1.3]], [north, [30.7, 1.3]], [west, [0, 0]]] as [Facade, Spot][]).map(([f, p]) => place(f, p))
  return { group, pieces: ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] })) }
}

export function roundTower(center: THREE.Vector2, y0: number, renderer: THREE.WebGLRenderer, photo: THREE.Texture | null) {
  const e = new THREE.Vector2(0.96, 0.28)
  const s = new THREE.Vector2(-e.y, e.x)
  const radius = 13.5
  const half = 10.8
  const reach = Math.sqrt(radius ** 2 - half ** 2)
  const ring = 'kkkOkkZZkOkkOkZZkkOkkk'.split('')
  const start = center.clone().addScaledVector(e, reach).addScaledVector(s, -half)
  const pieces = outline(start, [
    { dir: e, parts: [['k', 3.6], ['k', 16 - reach - 3.6]] },
    { dir: s, parts: [['O', 3.6], [['K', 'Z', 'Z', 'Z', 'K'], half * 2 - 7.2, 1.7], ['O', 3.6]] },
    { dir: e.clone().negate(), parts: [['k', 3.6], ['k', 16 - reach - 3.6]] },
    { dir: s.clone().negate(), parts: [[ring, half * 2, radius + reach]] },
  ])
  const face = pieces.slice(2, 9)
  const { group, top } = raise(pieces, y0, 24, 3, '#84735f', renderer, (p) => !!photo && face.includes(p))
  if (photo) {
    const total = face.reduce((a, p) => a + p.a.distanceTo(p.b), 0)
    const floors = 18.5
    const [p, n, t]: number[][] = [[], [], []]
    let along = 0
    for (const f of face) {
      const [u0, u1] = [1 - along / total, 1 - (along + f.a.distanceTo(f.b)) / total]
      along += f.a.distanceTo(f.b)
      for (const [y1, y2, v1, v2] of [[top - floors * 2.95, top, 0, 1], [y0, top - floors * 2.95, 0.5 / floors, (24.5 - floors) / floors]]) {
        for (const [end, high] of [[1, 0], [0, 0], [0, 1], [1, 0], [0, 1], [1, 1]]) {
          const [q, m] = end ? [f.b, f.nb] : [f.a, f.na]
          p.push(q.x, high ? y2 : y1, q.y)
          n.push(m.x, 0, m.y)
          t.push(1 - (end ? 1 - u1 : 1 - u0), high ? v2 : v1)
        }
      }
    }
    group.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)), new THREE.MeshStandardMaterial({ map: photo, roughness: 0.8 })))
  }
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 4.4, 48, 1, false), new THREE.MeshStandardMaterial({ color: PALETTE.O, roughness: 0.9 }))
  crown.position.set(center.x, top + 2.2, center.y)
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 5.6, 2.4, 32), new THREE.MeshStandardMaterial({ color: 0x8b8d8e, roughness: 0.7 }))
  dome.position.set(center.x, top + 5.5, center.y)
  group.add(crown, dome)
  finish(group)
  return { group, pieces }
}

export async function flattenPhoto(url: string, corners: number[][], width: number, tall: number) {
  const image = new Image()
  image.src = url
  await image.decode()
  const source = document.createElement('canvas')
  source.width = image.width
  source.height = image.height
  const from = source.getContext('2d')!
  from.drawImage(image, 0, 0)
  const pixels = from.getImageData(0, 0, image.width, image.height).data
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3]
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3]
  const det = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / det
  const h = (dx1 * dy3 - dx3 * dy1) / det
  const c = document.createElement('canvas')
  c.width = width
  c.height = tall
  const out = new ImageData(width, tall)
  for (let y = 0; y < tall; y++) for (let x = 0; x < width; x++) {
    const [u, v] = [x / width, y / tall]
    const w = g * u + h * v + 1
    const sx = Math.round(((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w)
    const sy = Math.round(((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w)
    out.data.set(pixels.subarray((sy * image.width + sx) * 4, (sy * image.width + sx) * 4 + 4), (y * width + x) * 4)
  }
  c.getContext('2d')!.putImageData(out, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 16
  return t
}

export const TOWER_PHOTO: [string, number[][], number, number] = [`${import.meta.env.BASE_URL}tex/tower.webp`, [[557, 292], [1384, 338], [1895, 2372], [332, 2372]], 768, 2048]

const SITES = [[[-171.55, 207.38], [-142.08, 216.04]], [[-215.4, 141.83], [-185.93, 150.5]], [[-234.26, 71.85], [-204.79, 80.51]], [[-224.47, 12.84], [-194.98, 21.5]]]
const level = (a: number[], b: number[]) => {
  const e = new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize()
  const foot = new THREE.Vector2(a[0], a[1]).addScaledVector(e, 9.65).addScaledVector(new THREE.Vector2(-e.y, e.x), 27)
  return height(foot.x, foot.y) + 0.75
}

export async function createTowers(scene: THREE.Scene, world: RAPIER.World, renderer: THREE.WebGLRenderer) {
  const built = [
    ...SITES.map(([a, b], i) => slabTower(a, b, level(a, b), renderer, i > 1, i === 0 || i === 3)),
    roundTower(new THREE.Vector2(-192, -23.5), height(-186, -20) + 0.5, renderer, await flattenPhoto(...TOWER_PHOTO)),
  ]
  const [round, floor] = [built[built.length - 1].pieces, height(-186, -20) + 0.5]
  const [plinth, brackets, bulbs, cellars]: THREE.BufferGeometry[][] = [[], [], [], []]
  round.forEach(({ a, b }, i) => {
    const long = a.distanceTo(b)
    const n = new THREE.Vector2(b.y - a.y, a.x - b.x).normalize()
    const middle = a.clone().add(b).multiplyScalar(0.5)
    const turn = Math.atan2(n.x, n.y)
    const low = Math.min(height(a.x + n.x * 0.5, a.y + n.y * 0.5), height(b.x + n.x * 0.5, b.y + n.y * 0.5)) - 0.6
    const tall = Math.max(floor + 0.35 - low, 1.5)
    plinth.push(new THREE.BoxGeometry(long + 0.06, tall, 0.16).rotateY(turn).translate(middle.x, low + tall / 2, middle.y))
    const eave = floor + 0.35
    brackets.push(new THREE.BoxGeometry(long + 0.1, 0.07, 0.3).rotateY(turn).translate(middle.x + n.x * 0.04, eave, middle.y + n.y * 0.04))
    for (let y = eave - 0.95; y > low + 0.7; y -= 0.95) brackets.push(new THREE.BoxGeometry(long + 0.06, 0.02, 0.17).rotateY(turn).translate(middle.x, y, middle.y))
    if (long > 1.5 && eave - low > 2.2) {
      brackets.push(new THREE.BoxGeometry(1.12, 0.58, 0.2).rotateY(turn).translate(middle.x, eave - 0.5, middle.y))
      if (i % 2) cellars.push(new THREE.BoxGeometry(0.98, 0.44, 0.22).rotateY(turn).translate(middle.x, eave - 0.5, middle.y))
    }
    if (i % 3) return
    const [x, y, z] = [middle.x + n.x * 0.42, Math.max(low + 4, floor + 2.6), middle.y + n.y * 0.42]
    brackets.push(new THREE.BoxGeometry(0.1, 0.1, 0.45).rotateY(turn).translate(middle.x + n.x * 0.2, y + 0.18, middle.y + n.y * 0.2), new THREE.CylinderGeometry(0.06, 0.2, 0.14, 12).translate(x, y + 0.12, z))
    bulbs.push(new THREE.SphereGeometry(0.11, 10, 8).translate(x, y, z))
    lamps.push({ at: new THREE.Vector3(middle.x + n.x * 1.3, y, middle.y + n.y * 1.3), power: 40, reach: 15, tone: [1, 0.8, 0.54] })
  })
  for (const [list, material] of [[plinth, new THREE.MeshStandardMaterial({ color: 0x8d8982, roughness: 0.95 })], [brackets, new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.5 })], [bulbs, new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffe0b0, emissiveIntensity: 8 })], [cellars, new THREE.MeshStandardMaterial({ color: 0x20160c, emissive: 0xffb765, emissiveIntensity: 0.7 })]] as const) {
    const mesh = new THREE.Mesh(mergeGeometries([...list]), material)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const cream = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.85 })
  const paving = new THREE.MeshStandardMaterial({ map: photo('concrete_wall_008', 'diff'), normalMap: photo('concrete_wall_008', 'nor'), color: 0xd2ccc0, roughness: 0.92 })
  const snow = new THREE.MeshStandardMaterial({ normalMap: photo('snow_02', 'nor'), normalScale: new THREE.Vector2(0.45, 0.45), color: 0xf4f7fc, roughness: 0.88, emissive: 0x10141c })
  snow.defines!.CLEAN = ''
  const nosing = new THREE.MeshStandardMaterial({ color: 0x34302c, roughness: 0.8 })
  const downlight = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b8, emissiveIntensity: 5 })
  const porches = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const tiled = (geometry: THREE.BoxGeometry) => {
    const uv = geometry.getAttribute('uv')
    const { width, height: tall, depth } = geometry.parameters
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (i < 8 ? depth : width)) / 1.6, (uv.getY(i) * (i >= 8 && i < 16 ? depth : tall)) / 1.6)
    return geometry
  }
  const ruddle = new THREE.MeshStandardMaterial({ map: photo('brick_wall_003', 'diff'), color: 0xb0604a, roughness: 0.9 })
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9ea2, roughness: 0.4, metalness: 0.6 })
  const signs = [['MEDLINE', '#f3f3f1', '#c22a2f'], ['ПРОДУКТЫ', '#1f6a3a', '#ffffff'], ['СТУДИЯ-С', '#f1efe9', '#1f5c86'], ['АПТЕКА', '#e9eef0', '#1f8a3c']]
  SITES.forEach(([a, b], i) => {
    const e = new THREE.Vector2(b[0] - a[0], b[1] - a[1]).normalize()
    const s = new THREE.Vector2(-e.y, e.x)
    const y0 = level(a, b)
    const door = new THREE.Vector2(a[0], a[1]).addScaledVector(s, 21).addScaledVector(e, 9.65)
    const porch = new THREE.Group()
    porch.position.set(door.x, y0, door.y)
    porch.rotation.y = Math.atan2(s.x, s.y)
    porch.updateMatrix()
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry
      porches.set(material, [...(porches.get(material) ?? []), flat.translate(x, y, z).applyMatrix4(porch.matrix)])
    }
    const drop = 0.75
    const end = door.clone().addScaledVector(e, 11.2).addScaledVector(s, 4.15)
    const fall = y0 - height(end.x, end.y)
    const tilt = Math.atan2(fall, 6.5)
    add(tiled(new THREE.BoxGeometry(9.4, drop + 1, 5)), paving, 0, -(drop + 1) / 2 + 0.06, 2.5)
    const flights = 5
    const rise = drop / flights
    for (let f = 1; f <= flights; f++) add(tiled(new THREE.BoxGeometry(3, drop + 1, 0.32)), paving, 0, -(drop + 1) / 2 + 0.06 - f * rise, 5 + f * 0.32 - 0.16)
    for (const x of [-3.6, 3.6]) add(new THREE.CylinderGeometry(0.28, 0.28, 3.2, 20), cream, x, 1.6, 4.1)
    const deck = new THREE.Shape().moveTo(-4.6, 0).lineTo(4.6, 0).lineTo(4.6, 3.4).quadraticCurveTo(0, 6.4, -4.6, 3.4).lineTo(-4.6, 0)
    add(new THREE.ExtrudeGeometry(deck, { depth: 0.85, bevelEnabled: false, curveSegments: 20 }).rotateX(Math.PI / 2), cream, 0, 4.05, 0)
    for (const h of [0.5, 0.95]) {
      add(new THREE.BoxGeometry(0.05, 0.05, 4.8), steel, -4.55, h, 2.5)
      add(new THREE.BoxGeometry(0.05, 0.05, 3.3), steel, 4.55, h, 1.7)
      for (const x of [-3.05, 3.05]) add(new THREE.BoxGeometry(3, 0.05, 0.05), steel, x, h, 4.9)
      for (const z of [3.45, 4.85]) add(new THREE.BoxGeometry(6.55, 0.05, 0.05).rotateZ(-tilt), steel, 7.8, h - fall / 2, z)
    }
    for (const [x, z] of [[-4.55, 0.2], [-4.55, 2.5], [-4.55, 4.85], [4.55, 0.2], [4.55, 1.8], [4.55, 3.4], [4.55, 4.85]]) add(new THREE.BoxGeometry(0.05, 1, 0.05), steel, x, 0.5, z)
    for (const k of [0.33, 0.66, 1]) for (const z of [3.45, 4.85]) add(new THREE.BoxGeometry(0.05, 1, 0.05), steel, 4.6 + 6.5 * k, 0.48 - fall * k, z)
    add(tiled(new THREE.BoxGeometry(6.6, 1.5, 1.5)).rotateZ(-tilt), paving, 7.9, 0.05 - fall / 2 - 0.75, 4.15)
    for (const x of [-1.55, 1.55]) for (const h of [0.5, 0.95]) add(new THREE.BoxGeometry(0.05, 0.05, Math.hypot(flights * 0.32, drop)).rotateX(Math.atan2(drop, flights * 0.32)), steel, x, h - drop / 2, 5 + flights * 0.16)
    for (const x of [-1.55, 1.55]) for (const k of [0, 0.5, 1]) add(new THREE.BoxGeometry(0.05, 1, 0.05), steel, x, 0.47 - drop * k, 5 + flights * 0.32 * k)
    for (const x of [-1.9, 1.9]) add(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 16), downlight, x, 3.18, 3)
    const face = signTexture(signs[i][0], signs[i][1], signs[i][2], 900, 130, 'Oswald')
    add(new THREE.PlaneGeometry(4.6, 0.66), new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.45 }), 0, 3.62, 4.93)
    for (const x of [-3.14, 3.14]) add(tiled(new THREE.BoxGeometry(0.2, 3.2, 2.05)), ruddle, x, 1.6, 1.02)
    add(tiled(new THREE.BoxGeometry(6.5, 0.65, 0.2)), ruddle, 0, 2.93, 1.95)
    for (const x of [-3, -1, 1, 3]) add(new THREE.BoxGeometry(0.1, 2.5, 0.14), steel, x, 1.3, 2.02)
    add(new THREE.BoxGeometry(6.1, 0.1, 0.14), steel, 0, 2.55, 2.02)
    for (let f = 0; f <= flights; f++) add(new THREE.BoxGeometry(3, 0.035, 0.07), nosing, 0, 0.05 - f * rise, 4.975 + f * 0.32)
    if (!LOOK.bare) {
      for (const x of [-3.15, 3.15]) add(tiled(new THREE.BoxGeometry(3, 0.07, 4.7)), snow, x, 0.09, 2.45)
      add(tiled(new THREE.BoxGeometry(3.3, 0.04, 0.9)), snow, 0, 0.07, 0.75)
      for (let f = 1; f <= flights; f++) for (const side of [-1, 1]) {
        const wide = 0.62 + Math.sin(f * 2.7 + side + i) * 0.14
        const drift = new THREE.BoxGeometry(wide, 0.06, 0.24, 14, 1, 3)
        const p = drift.getAttribute('position')
        for (let k = 0; k < p.count; k++) {
          const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)]
          const inner = Math.max(0, (-side * x) / wide - 0.2) / 0.3
          p.setXYZ(k, x + side * inner * (0.14 + Math.sin(z * 31 + f * 5) * 0.11), y > 0 ? y * (1 - inner * 0.7) + Math.sin(x * 19 + z * 27 + f) * 0.009 : y, z + Math.sin(x * 13 + f * 3 + side) * 0.018)
        }
        drift.computeVertexNormals()
        add(drift, snow, side * (1.5 - wide / 2), 0.085 - f * rise, 5 + f * 0.32 - 0.2)
      }
      const cap = new THREE.ExtrudeGeometry(deck, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 20 }).rotateX(Math.PI / 2)
      cap.getAttribute('uv').array.forEach((value, k, all) => { (all as Float32Array)[k] = value / 1.6 })
      add(cap, snow, 0, 4.22, 0)
    }
    for (const x of [-1.95, 1.95]) {
      const foot = 5 + flights * 0.32 + 0.25
      add(new THREE.CylinderGeometry(0.05, 0.07, 0.9, 8), steel, x, 0.45 - drop, foot)
      add(new THREE.CylinderGeometry(0.1, 0.08, 0.18, 12), downlight, x, 0.98 - drop, foot)
      add(new THREE.ConeGeometry(0.16, 0.1, 12), nosing, x, 1.12 - drop, foot)
    }
    porch.updateMatrixWorld(true)
    fronts.push({ matrix: porch.matrixWorld.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 1.3, 2), new THREE.Quaternion(), new THREE.Vector3(6, 2.5, 1))), width: 6, panes: 3, kind: 'parcels' })
    const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(porch.matrixWorld)
    lamps.push({ at: at(0, 3, 4.5), power: 60, reach: 17, tone: [1, 0.84, 0.62] })
    for (const x of [-3, 3]) lamps.push({ at: at(x, 1.5 - drop, 5.6 + flights * 0.32), power: 36, reach: 11, tone: [1, 0.7, 0.42] })
    const slab = at(0, -0.44, 2.5)
    world.createCollider(RAPIER.ColliderDesc.cuboid(4.7, 0.5, 2.5).setTranslation(slab.x, slab.y, slab.z).setRotation(porch.quaternion))
    const ramp = at(7.9, 0.05 - fall / 2 - 0.25, 4.15)
    world.createCollider(RAPIER.ColliderDesc.cuboid(3.3, 0.25, 0.75).setTranslation(ramp.x, ramp.y, ramp.z).setRotation(porch.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -tilt))))
    const long = flights * 0.32
    const middle = at(0, 0.06 - drop / 2 - 0.1, 5 + long / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, 0.1, Math.hypot(long, drop) / 2).setTranslation(middle.x, middle.y, middle.z).setRotation(porch.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan2(drop, long)))))
  })

  for (const [material, list] of porches) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material)
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }

  const smoke = new THREE.MeshStandardMaterial({ color: 0x5a3424, roughness: 0.25, transparent: true, opacity: 0.62, side: THREE.DoubleSide, emissive: 0xffb070, emissiveIntensity: 0.05 })
  const rib = new THREE.MeshStandardMaterial({ color: 0xd8d5cc, roughness: 0.6 })
  for (const [x, z, turn] of [[-182, 188, 1.29], [-226, 118, 1.29]]) {
    const y = height(x, z)
    const ramp = new THREE.Group()
    ramp.position.set(x, y, z)
    ramp.rotation.y = turn
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 20, 28, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), smoke)
    ramp.add(shell)
    for (let i = 0; i <= 8; i++) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(3.44, 0.07, 6, 28, Math.PI), rib)
      hoop.position.z = -10 + i * 2.5
      ramp.add(hoop)
    }
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(tiled(new THREE.BoxGeometry(0.3, 1.4, 20.2)), paving)
      wall.position.set(side * 3.45, -0.3, 0)
      ramp.add(wall)
    }
    const gate = new THREE.Mesh(new THREE.CircleGeometry(3.35, 28, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.8, side: THREE.DoubleSide }))
    gate.position.z = -7
    ramp.add(gate)
    ramp.traverse((o) => { o.receiveShadow = true; o.castShadow = o !== shell })
    scene.add(ramp)
    world.createCollider(RAPIER.ColliderDesc.cuboid(3.4, 1.7, 10).setTranslation(x, y + 1.7, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)))
    lamps.push({ at: new THREE.Vector3(x + Math.sin(turn) * 9, y + 2.6, z + Math.cos(turn) * 9), power: 40, reach: 14, tone: [1, 0.72, 0.44] })
  }
  for (const { group, pieces } of built) {
    scene.add(group)
    const points = pieces.flatMap((p) => [p.a.x, -40, p.a.y, p.a.x, 80, p.a.y])
    const n = pieces.length
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(pieces.flatMap((_, i) => {
      const [a, b, c, d] = [i * 2, ((i + 1) % n) * 2, ((i + 1) % n) * 2 + 1, i * 2 + 1]
      return [a, b, c, a, c, d]
    }))))
  }
}
