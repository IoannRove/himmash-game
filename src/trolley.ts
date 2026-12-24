import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import route from './trolley.json'
import { height } from './terrain'
import { posts, signals, isRed } from './props'
import { Person } from './person'
import type { Car } from './car'

const UP = new THREE.Vector3(0, 1, 0)
const [HALF, NOSE, FRONT, REAR, WHEEL, WIRE] = [1.25, 5.85, 3.7, -2.25, 0.5, 5.95]
const ROOT = new THREE.Vector3(0, 3.42, 0.7)
const [WHITE, SKIRT, RUBBER, GREY, LEAF, RED] = [0xe9ebea, 0x2f9fd0, 0x17181a, 0x8b8f92, 0x6f6b66, 0xb8283a]
const DOORS = [[4.62, 5.42], [0.2, 1.6], [-5.1, -3.7]]
const RIGHT = [[-3.52, -2.3], [-2.15, -1.05], [-0.9, 0.05], [1.75, 3.0], [3.15, 4.47]]
const LEFT = [[-5.45, -4.3], [-4.05, -2.85], [-2.7, -1.5], [-1.35, -0.15], [0, 1.2], [1.35, 2.55], [2.7, 3.9], [4.05, 5.45]]

const track = (() => {
  const raw: number[][] = []
  route.lanes.forEach((lane, i) => {
    const [a, b] = [route.line[i], route.line[i + 1]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = raw.length ? raw[raw.length - 1][2] : 0; s < len; s += 1) raw.push([a[0] + d[0] * s - d[1] * lane, a[1] + d[1] * s + d[0] * lane, s + 1 - len])
  })
  let line = raw.map(([x, z]) => [x, z])
  for (let pass = 0; pass < 2; pass++) line = line.map((_, i) => {
    const reach = Math.min(5, i, line.length - 1 - i)
    const near = line.slice(i - reach, i + reach + 1)
    return [0, 1].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length)
  })
  return line
})()
const END = track.length - 1
const spot = (s: number) => {
  const t = THREE.MathUtils.clamp(s, 0, END - 0.001)
  const [i, k] = [Math.floor(t), t % 1]
  return [track[i][0] + (track[i + 1][0] - track[i][0]) * k, track[i][1] + (track[i + 1][1] - track[i][1]) * k]
}
const stops = route.stops.map(([x, z]) => track.reduce((best, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(track[best][0] - x, track[best][1] - z) ? i : best), 0))
const TERMINAL = stops[6]
const paces = track.map((_, i) => {
  const [a, b, c] = [spot(i - 6), spot(i), spot(i + 6)]
  const bend = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.atan2(c[0] - b[0], c[1] - b[1])
  return Math.min(10, Math.sqrt(1.3 / Math.max(0.001, Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) / 6)))
})
for (let i = END - 1; i >= 0; i--) paces[i] = Math.min(paces[i], Math.sqrt(paces[i + 1] ** 2 + 2.2))
const wireAt = (s: number) => {
  const [x, z] = spot(s)
  return new THREE.Vector3(x, [-12, -4, 4, 12].reduce((sum, k) => sum + height(...(spot(s + k) as [number, number])) / 4, 0) + WIRE, z)
}

export function hangWires(scene: THREE.Scene) {
  const wire: number[] = []
  const nodes = Array.from({ length: Math.floor(END / 4) }, (_, i) => {
    const [at, next] = [wireAt(i * 4), wireAt(i * 4 + 1)]
    return { at, side: next.sub(at).setY(0).normalize().cross(UP) }
  })
  nodes.slice(1).forEach(({ at, side }, i) => {
    for (const k of [-0.3, 0.3]) wire.push(...nodes[i].at.clone().addScaledVector(nodes[i].side, k).toArray(), ...at.clone().addScaledVector(side, k).toArray())
  })
  for (const post of posts) {
    const near = nodes.filter(({ at }) => Math.hypot(at.x - post.x, at.z - post.z) < 11).sort((a, b) => a.at.distanceTo(post) - b.at.distanceTo(post))
    const other = near[0] && near.find(({ side }) => side.dot(near[0].side) < -0.8)
    for (const node of [near[0], other]) {
      if (!node) continue
      const [a, b] = [-0.3, 0.3].map((k) => node.at.clone().addScaledVector(node.side, k))
      wire.push(post.x, post.y + 7.1, post.z, node.at.x, node.at.y + 0.42, node.at.z, a.x, a.y, a.z, node.at.x, node.at.y + 0.42, node.at.z, b.x, b.y, b.z, node.at.x, node.at.y + 0.42, node.at.z)
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: 0x15120f })))
}

const ATLAS = 2048
function skinTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = ATLAS
  const g = c.getContext('2d')!
  const m = ATLAS / 12
  const seams = (from: number, wide: number, top: number, list: number[]) => {
    g.fillStyle = 'rgba(60,66,70,.35)'
    for (const x of list) g.fillRect(from + x, top, 2, 2.6 * m)
    g.fillRect(from, top + (3.2 - 1.42) * m, wide, 2)
    g.fillRect(from, top + (3.2 - 2.62) * m, wide, 2)
  }
  const paint = (from: number, top: number, wide: number, tall: number, scale: number) => {
    g.fillStyle = '#e6e9e8'
    g.fillRect(from, top, wide, tall)
    g.fillStyle = '#2b9ccd'
    g.fillRect(from, top + (3.2 - 0.76) * scale, wide, tall)
    for (let i = 0; i < 5200; i++) {
      const [x, h, r] = [from + Math.random() * wide, Math.random() ** 2.2 * 1.6, 0.6 + Math.random() ** 3 * 5]
      g.fillStyle = `rgba(${82 + Math.random() * 40},${76 + Math.random() * 34},${68 + Math.random() * 30},${0.06 + Math.random() * 0.13})`
      g.fillRect(x, top + (2.85 - h) * scale, r, r * (0.8 + Math.random() * 2.4))
    }
    const mud = g.createLinearGradient(0, top + 1.9 * scale, 0, top + 2.85 * scale)
    mud.addColorStop(0, 'rgba(96,88,78,0)')
    mud.addColorStop(1, 'rgba(96,88,78,.45)')
    g.fillStyle = mud
    g.fillRect(from, top + 1.9 * scale, wide, tall - 1.9 * scale)
    for (let i = 0; i < 60; i++) {
      const x = from + Math.random() * wide
      const run = g.createLinearGradient(0, top + 0.5 * scale, 0, top + (1 + Math.random()) * scale)
      run.addColorStop(0, 'rgba(110,98,84,.16)')
      run.addColorStop(1, 'rgba(110,98,84,0)')
      g.fillStyle = run
      g.fillRect(x, top + 0.5 * scale, 1 + Math.random() * 4, 1.5 * scale)
    }
  }
  for (const top of [0, 550]) {
    g.save()
    g.beginPath()
    g.rect(0, top, ATLAS, 546)
    g.clip()
    paint(0, top, ATLAS, 546, m)
    seams(0, ATLAS, top, Array.from({ length: 9 }, (_, i) => (1 + i * 1.28) * m))
    g.restore()
  }
  for (const from of [0, 720]) {
    g.save()
    g.beginPath()
    g.rect(from, 1104, 700, 900)
    g.clip()
    paint(from, 1104, 700, 900, 270)
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const tinted = (source: THREE.BufferGeometry, color: number) => {
  const g = source.index ? source.toNonIndexed() : source
  g.deleteAttribute('uv')
  const c = new THREE.Color(color)
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color)
const rod = (a: number[], b: number[], r: number, color: number) => {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
  return tinted(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color)
}
const rounded = <T extends THREE.Path>(path: T, x0: number, y0: number, x1: number, y1: number, r: number) => {
  path.moveTo(x0 + r, y0)
  path.lineTo(x1 - r, y0)
  path.quadraticCurveTo(x1, y0, x1, y0 + r)
  path.lineTo(x1, y1 - r)
  path.quadraticCurveTo(x1, y1, x1 - r, y1)
  path.lineTo(x0 + r, y1)
  path.quadraticCurveTo(x0, y1, x0, y1 - r)
  path.lineTo(x0, y0 + r)
  path.quadraticCurveTo(x0, y0, x0 + r, y0)
  return path
}
const wrap = (g: THREE.BufferGeometry, left: number, top: number, scale: number, middle: number) => {
  const [at, uv] = [g.getAttribute('position'), g.getAttribute('uv')]
  for (let i = 0; i < at.count; i++) uv.setXY(i, (left + (at.getX(i) + middle) * scale) / ATLAS, 1 - (top + (3.2 - at.getY(i)) * scale) / ATLAS)
  return g
}

function shape() {
  const skin: THREE.BufferGeometry[] = []
  const solid: THREE.BufferGeometry[] = []
  const glass: THREE.BufferGeometry[] = []
  const inside: THREE.BufferGeometry[] = []
  const wall = (windows: number[][], doors: number[][], way: number, top: number) => {
    const s = new THREE.Shape()
    const edge = NOSE - 0.1
    s.moveTo(-edge, 0.4)
    const cuts = [...doors.map(([a, b]) => ({ a, b, door: true })), ...[FRONT, REAR].map((z) => ({ a: z * way - 0.62, b: z * way + 0.62, door: false }))].sort((p, q) => p.a - q.a)
    for (const { a, b, door } of cuts) {
      s.lineTo(a, 0.4)
      if (door) {
        s.lineTo(a, 2.5)
        s.lineTo(b, 2.5)
        s.lineTo(b, 0.4)
      } else for (let k = 0; k <= 14; k++) s.lineTo((a + b) / 2 - Math.cos((k / 14) * Math.PI) * 0.62, 0.4 + Math.sin((k / 14) * Math.PI) * 0.72)
    }
    s.lineTo(edge, 0.4)
    s.lineTo(edge, 2.74)
    s.lineTo(-edge, 2.74)
    s.closePath()
    for (const [a, b] of windows) s.holes.push(rounded(new THREE.Path(), a, 1.5, b, 2.42, 0.13))
    const g = wrap(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false, curveSegments: 5 }), 0, top, ATLAS / 12, 6)
    const turn = (part: THREE.BufferGeometry) => part.translate(0, 0, HALF - 0.05).rotateY((-way * Math.PI) / 2)
    skin.push(turn(g))
    for (const [a, b] of windows) {
      glass.push(turn(new THREE.PlaneGeometry(b - a, 0.92).translate((a + b) / 2, 1.96, 0.02)))
      const rim = rounded(new THREE.Shape(), a - 0.035, 1.465, b + 0.035, 2.455, 0.15)
      rim.holes.push(rounded(new THREE.Path(), a, 1.5, b, 2.42, 0.13))
      solid.push(turn(tinted(new THREE.ExtrudeGeometry(rim, { depth: 0.012, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, 0.05), RUBBER)))
      solid.push(turn(box(b - a, 0.022, 0.02, (a + b) / 2, 2.14, 0.03, GREY)))
    }
  }
  wall(RIGHT, DOORS, 1, 0)
  wall(LEFT.map(([a, b]) => [-b, -a]), [], -1, 550)

  const mask = (rear: boolean) => {
    const s = new THREE.Shape()
    const half = HALF - 0.1
    s.moveTo(-half, 0.48)
    s.lineTo(half, 0.48)
    s.lineTo(half, 2.66)
    s.quadraticCurveTo(half, 2.96, half - 0.3, 2.98)
    s.lineTo(-half + 0.3, 2.98)
    s.quadraticCurveTo(-half, 2.96, -half, 2.66)
    s.closePath()
    const panes = rear ? [[-0.98, 0.98]] : [[-1.1, -0.04], [0.04, 1.1]]
    const [low, high] = rear ? [1.62, 2.36] : [1.46, 2.38]
    for (const [a, b] of panes) s.holes.push(rounded(new THREE.Path(), a - 0.0, low, b, high, 0.16))
    const turn = (part: THREE.BufferGeometry) => part.rotateY(rear ? Math.PI : 0)
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelThickness: 0.1, bevelSize: 0.1, bevelOffset: 0, bevelSegments: 4, curveSegments: 6 }).translate(0, 0, NOSE - 0.16)
    skin.push(turn(wrap(g, rear ? 720 : 0, 1104, 270, 1.296)))
    for (const [a, b] of panes) {
      glass.push(turn(new THREE.PlaneGeometry(b - a, high - low).translate((a + b) / 2, (low + high) / 2, NOSE - 0.1)))
      const rim = rounded(new THREE.Shape(), a + 0.03, low + 0.03, b - 0.03, high - 0.03, 0.14)
      rim.holes.push(rounded(new THREE.Path(), a + 0.075, low + 0.075, b - 0.075, high - 0.075, 0.12))
      solid.push(turn(tinted(new THREE.ExtrudeGeometry(rim, { depth: 0.03, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, NOSE - 0.1), RUBBER)))
    }
  }
  mask(false)
  mask(true)

  const roof = new THREE.Shape()
  roof.moveTo(-HALF, 2.7)
  for (let k = 0; k <= 6; k++) roof.lineTo(-HALF + 0.36 - Math.cos((k / 12) * Math.PI) * 0.36, 2.74 + Math.sin((k / 12) * Math.PI) * 0.33)
  roof.quadraticCurveTo(0, 3.16, HALF - 0.36, 3.07)
  for (let k = 6; k >= 0; k--) roof.lineTo(HALF - 0.36 + Math.cos((k / 12) * Math.PI) * 0.36, 2.74 + Math.sin((k / 12) * Math.PI) * 0.33)
  roof.lineTo(HALF, 2.7)
  roof.closePath()
  solid.push(tinted(new THREE.ExtrudeGeometry(roof, { depth: 2 * NOSE - 0.24, bevelEnabled: false }).translate(0, 0, -NOSE + 0.12), WHITE))
  solid.push(box(1.5, 0.2, 2.6, 0, 3.2, -3.1, 0xc9cccb), box(1.3, 0.24, 1.1, 0, 3.2, 3.2, 0xc9cccb), box(0.9, 0.24, 0.9, 0, 3.2, ROOT.z, 0x3a3d40))
  for (const x of [-0.95, 0.95]) solid.push(box(0.05, 0.05, 9.4, x, 3.16, -0.4, 0x9ea2a3))
  solid.push(box(2.3, 0.36, 4.7, 0, 0.6, 0.72, 0x1b1c1e), box(2.3, 0.36, 2.7, 0, 0.6, -4.35, 0x1b1c1e), box(2.3, 0.36, 1.2, 0, 0.6, 5.0, 0x1b1c1e))
  solid.push(box(2.36, 0.16, 0.08, 0, 0.5, NOSE + 0.02, SKIRT), box(2.36, 0.16, 0.08, 0, 0.5, -NOSE - 0.02, SKIRT), box(0.05, 0.96, 0.05, 0, 1.92, NOSE - 0.06, WHITE))
  for (const side of [-1, 1]) {
    solid.push(tinted(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20).rotateX(Math.PI / 2).translate(side * 0.86, 0.98, NOSE + 0.01), 0x9fa4a6))
    solid.push(rod([side * 0.12, 1.42, NOSE + 0.04], [side * 0.62, 1.86, NOSE + 0.05], 0.012, RUBBER), rod([side * 0.44, 1.76, NOSE + 0.055], [side * 0.8, 1.92, NOSE + 0.055], 0.016, RUBBER))
    solid.push(rod([side * 1.2, 2.3, NOSE - 0.1], [side * 1.42, 2.24, NOSE + 0.14], 0.014, RUBBER), box(0.2, 0.36, 0.05, side * 1.46, 2.04, NOSE + 0.14, RUBBER))
    solid.push(rod([side * 0.55, 3.1, -NOSE + 0.1], [side * 0.55, 1.05, -NOSE - 0.07], 0.018, 0x5c6063))
  }
  solid.push(box(1.66, 0.36, 0.04, 0, 2.7, NOSE + 0.005, 0x2a2d30))

  inside.push(box(2.4, 0.05, 11.4, 0, 0.8, 0, 0x33302c), box(2.36, 0.03, 11.3, 0, 2.68, 0, 0x9d9482))
  for (const x of [-0.6, 0.6]) inside.push(box(0.14, 0.03, 9.6, x, 2.655, -0.4, 0xfff0d0))
  for (let z = -4.7; z < 3.2; z += 0.78) for (const x of [0.98, 0.52, ...(DOORS.some(([a, b]) => z > a - 0.5 && z < b + 0.4) ? [] : [-0.98])]) inside.push(box(0.42, 0.09, 0.42, x, 1.24, z, 0x5b2a20), box(0.42, 0.56, 0.07, x, 1.54, z - 0.22, 0x5b2a20), box(0.3, 0.38, 0.3, x, 1.0, z, 0x2a2826))
  for (const [x, z] of [[-0.55, 1.75], [-0.55, 0.05], [-0.55, -3.6], [0.25, 3.3], [0.25, 0.9], [0.25, -1.8], [0.25, -4.6]]) inside.push(rod([x, 0.82, z], [x, 2.67, z], 0.018, 0x9a9a92))
  for (const x of [-0.55, 0.25]) inside.push(rod([x, 2.35, -5.2], [x, 2.35, 3.6], 0.016, 0x9a9a92))
  inside.push(box(1.1, 1.1, 0.04, 0.65, 1.35, 4.05, 0x4a453d), box(2.1, 0.34, 0.5, 0, 1.28, 5.42, 0x1f2022))
  const wheel = tinted(new THREE.TorusGeometry(0.23, 0.018, 8, 24).rotateX(-1.05).translate(0.62, 1.56, 5.16), RUBBER)
  return { skin: mergeGeometries(skin.map((g) => g.index ? g.toNonIndexed() : g)), solid: mergeGeometries([...solid, wheel]), glass: mergeGeometries(glass), inside: mergeGeometries(inside) }
}

function plates(number: string, ref: string) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  const line = (text: string, x: number, y: number, wide: number, size: number, color: string, font = 'Oswald') => {
    g.font = `600 ${size}px ${font}`
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, x + wide / 2, y, wide * 0.94)
  }
  g.clearRect(0, 0, 1024, 512)
  for (const [i, to] of ['ХИММАШ', ref === '31' ? 'Ж/Д ВОКЗАЛ' : 'АКАДЕМИЧЕСКАЯ'].entries()) {
    g.fillStyle = '#17130c'
    g.fillRect(0, i * 170, 1024, 166)
    line(ref, 0, i * 170 + 88, 240, 150, '#ffb63d')
    line(to, 240, i * 170 + 88, 784, 118, '#ffb63d')
  }
  line(number, 0, 430, 420, 130, '#2492c9', '"Arial Black", Arial')
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

type Trolley = { group: THREE.Group; wheels: THREE.Object3D[]; leaves: { pivot: THREE.Group; way: number }[]; poles: THREE.Group[]; people: THREE.Group; boards: THREE.Mesh[]; tails: THREE.MeshBasicMaterial; spark: THREE.Mesh; body: RAPIER.RigidBody; s: number; pace: number; open: number; wait: number; served: number; stuck: number; ref: string }

export class Trolleys {
  list: Trolley[] = []
  spots: THREE.Vector3[] = []

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    const { skin, solid, glass, inside } = shape()
    const standard = (options: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(options)
      m.defines!.CLEAN = ''
      return m
    }
    const paint = standard({ map: skinTexture(), roughness: 0.48, metalness: 0.05 })
    const plain = standard({ vertexColors: true, roughness: 0.6 })
    const pane = standard({ color: 0x20303a, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
    const cosy = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.3, 1) })
    const lampLit = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 2) })
    const amber = standard({ color: 0xd26a12, roughness: 0.4, emissive: 0x6a2a00 })
    const flash = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 11, 18) })
    const tyre = mergeGeometries([
      tinted(new THREE.CylinderGeometry(WHEEL, WHEEL, 0.28, 26).rotateZ(Math.PI / 2), 0x141414),
      tinted(new THREE.CylinderGeometry(0.28, 0.28, 0.3, 18).rotateZ(Math.PI / 2), 0x74787a),
      ...Array.from({ length: 8 }, (_, i) => box(0.34, 0.05, 0.05, 0, Math.sin(i * 0.785) * 0.2, Math.cos(i * 0.785) * 0.2, 0x4a4d4f)),
    ])
    const halo = document.createElement('canvas')
    halo.width = halo.height = 128
    const g = halo.getContext('2d')!
    const glow = g.createRadialGradient(64, 88, 2, 64, 70, 56)
    glow.addColorStop(0, 'rgba(255,206,140,.17)')
    glow.addColorStop(0.5, 'rgba(255,206,140,.06)')
    glow.addColorStop(1, 'rgba(255,206,140,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, 128, 128)
    const pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(halo), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })

    const fleet: [string, string, number][] = [['494', '31', stops[2] - 130], ['471', '36', stops[5] - 90], ['508', '31', stops[8] - 120], ['462', '36', stops[9] + 420], ['517', '31', stops[1] - 260]]
    fleet.forEach(([number, ref, s], n) => {
      const group = new THREE.Group()
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow = false, parent: THREE.Object3D = group) => {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.castShadow = mesh.receiveShadow = shadow
        parent.add(mesh)
        return mesh
      }
      add(skin, paint, true)
      add(solid, plain, true)
      add(inside, cosy)
      add(glass, pane).renderOrder = 2
      const print = new THREE.MeshBasicMaterial({ map: plates(number, ref) })
      const label = standard({ map: print.map, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      const plate = (u0: number, v0: number, u1: number, v1: number, w: number, h: number) => {
        const p = new THREE.PlaneGeometry(w, h)
        const uv = p.getAttribute('uv')
        for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? 1 - v0 : 1 - v1)
        return p
      }
      const boards = [0, 1].map((i) => add(mergeGeometries([
        plate(0, i / 3.01, 1, i / 3.01 + 0.323, 1.56, 0.28).translate(0, 2.7, NOSE + 0.028),
        plate(0, i / 3.01, 1, i / 3.01 + 0.323, 1.0, 0.18).rotateY(-Math.PI / 2).translate(-HALF - 0.012, 2.6, 3.8),
      ]), print))
      const digits = [0, 0.7, 0.41, 0.98] as const
      add(mergeGeometries([
        plate(...digits, 0.54, 0.2).translate(-0.82, 1.28, NOSE + 0.012),
        plate(...digits, 0.46, 0.17).rotateY(Math.PI).translate(0.7, 1.3, -NOSE - 0.012),
        plate(...digits, 0.5, 0.18).rotateY(-Math.PI / 2).translate(-HALF - 0.012, 1.2, 4.25),
        plate(...digits, 0.5, 0.18).rotateY(Math.PI / 2).translate(HALF + 0.012, 1.2, 4.95),
      ]), label)
      add(mergeGeometries([-0.86, 0.86].map((x) => new THREE.CircleGeometry(0.135, 20).translate(x, 0.98, NOSE + 0.04))), lampLit)
      const tails = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.05, 0.03) })
      add(mergeGeometries([-0.95, 0.95].map((x) => new THREE.PlaneGeometry(0.16, 0.26).rotateY(Math.PI).translate(x, 1.0, -NOSE - 0.02))), tails)
      add(mergeGeometries([...[-1.12, 1.12].map((x) => new THREE.BoxGeometry(0.13, 0.17, 0.06).translate(x, 1.0, NOSE + 0.01)), ...[-1.12, 1.12].map((x) => new THREE.BoxGeometry(0.12, 0.16, 0.05).translate(x, 1.3, -NOSE - 0.01))]), amber)
      const beam = add(new THREE.PlaneGeometry(6, 12).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.07, NOSE + 5.6), pool)
      beam.renderOrder = 1

      const wheels = [[-1, FRONT], [1, FRONT], [-1, REAR], [1, REAR]].map(([side, z]) => {
        const w = add(tyre, plain, true)
        w.position.set(side * 1.07, WHEEL, z)
        return w
      })
      const leaves = DOORS.flatMap(([a, b]) => {
        const half = (b - a) / 2
        return [[a, 1], [b, -1]].map(([z, way]) => {
          const pivot = new THREE.Group()
          pivot.position.set(-HALF + 0.05, 0, z)
          const frame = rounded(new THREE.Shape(), 0.01, 0.42, half - 0.01, 2.48, 0.03)
          frame.holes.push(rounded(new THREE.Path(), 0.08, 1.35, half - 0.08, 2.36, 0.07))
          frame.holes.push(rounded(new THREE.Path(), 0.08, 0.68, half - 0.08, 1.2, 0.07))
          const leaf = tinted(new THREE.ExtrudeGeometry(frame, { depth: 0.035, bevelEnabled: false, curveSegments: 4 }), LEAF)
          const panes = mergeGeometries([[1.35, 2.36], [0.68, 1.2]].map(([low, high]) => new THREE.PlaneGeometry(half - 0.16, high - low).translate(half / 2, (low + high) / 2, 0.02)))
          for (const part of [leaf, panes]) part.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, way), UP, new THREE.Vector3(-way, 0, 0)))
          add(leaf, plain, false, pivot)
          add(panes, pane, false, pivot).renderOrder = 2
          group.add(pivot)
          return { pivot, way }
        })
      })
      const poles = [-0.3, 0.3].map((x) => {
        const pole = new THREE.Group()
        pole.position.set(x, ROOT.y, ROOT.z)
        add(mergeGeometries([rod([0, 0, 0], [0, 0, 3.2], 0.036, RED), rod([0, 0, 3.2], [0, 0, 6.2], 0.024, RED), box(0.05, 0.09, 0.2, 0, 0.02, 6.2, RUBBER), rod([0, -0.1, -0.3], [0, 0, 0.8], 0.03, GREY)]), plain, true, pole)
        group.add(pole)
        return pole
      })
      const spark = add(new THREE.IcosahedronGeometry(0.07, 1), flash)
      spark.visible = false

      const people = new THREE.Group()
      group.add(people)
      const seats = [[0.17, 0.45, 4.35, 1], [1.43, 0.24, -1.25 + 0.78 * (n % 3), -1], [0.97, 0.24, 1.09, -1], [-0.53, 0.24, 2.65 - 6.2, -1], [1.43, 0.24, -4.37, -1]].slice(0, 5 - (n % 2))
      seats.forEach(([x, y, z, side], i) => {
        const near = new THREE.Group()
        near.position.set(x, y, z)
        people.add(near)
        new Person(700 + n * 7 + i, scene).sit({ kind: 'gazelle', near, steer: 0 }, side)
      })
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
      world.createCollider(RAPIER.ColliderDesc.cuboid(HALF, 1.3, NOSE), body)
      scene.add(group)
      this.list.push({ group, wheels, leaves, poles, people, boards, tails, spark, body, s, pace: 0, open: 0, wait: 0, served: -1, stuck: 0, ref })
      this.spots.push(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3())
    })
  }

  update(dt: number, obstacles: THREE.Vector3[], traffic: { car: Car }[], time: number) {
    const red = signals.filter((s) => isRed(s.group, time))
    const hero = obstacles[0]
    this.list.forEach((t, n) => {
      const nose = spot(t.s + NOSE)
      const f = spot(t.s + NOSE + 1)
      const len = Math.hypot(f[0] - nose[0], f[1] - nose[1]) || 1
      const [fx, fz] = [(f[0] - nose[0]) / len, (f[1] - nose[1]) / len]
      let target = Math.min(paces[Math.min(END, Math.floor(t.s + FRONT))], 10)
      const next = stops.findIndex((at, i) => i !== t.served && at - t.s - 5 > -1.5 && at - t.s - 5 < 60)
      if (next >= 0) {
        const gap = stops[next] - t.s - 5
        target = Math.min(target, Math.sqrt(Math.max(0, 2 * gap)))
        if (gap < 0.25) {
          target = 0
          if (t.pace < 0.15) {
            t.served = next
            t.wait = stops[next] === TERMINAL ? 16 : 7.5
            dispatchEvent(new CustomEvent('doors', { detail: t.group.position.distanceTo(hero) }))
          }
        }
      }
      if (t.wait > 0) {
        t.wait -= dt
        target = 0
        if (t.wait < 1.3 && t.wait + dt >= 1.3) dispatchEvent(new CustomEvent('doors', { detail: t.group.position.distanceTo(hero) }))
      }
      const block = (x: number, z: number, wide: number) => {
        for (const reach of [0, 6, 12]) {
          const [px, pz] = spot(t.s + NOSE + reach)
          if (Math.hypot(x - px, z - pz) > 9) continue
          const [dx, dz] = [x - nose[0], z - nose[1]]
          const along = dx * fx + dz * fz
          if (along > -0.5 && along < 15 && Math.hypot(x - spot(t.s + NOSE + along)[0], z - spot(t.s + NOSE + along)[1]) < wide) target = Math.min(target, Math.max(0, (along - 3.4) * 0.8))
        }
      }
      for (const o of obstacles) block(o.x, o.z, 1.9)
      if (t.stuck < 7) for (const { car } of traffic) block(car.group.position.x, car.group.position.z, 1.9)
      this.list.forEach((other, k) => { if (other !== t) block(this.spots[k * 3].x, this.spots[k * 3].z, 1.9) })
      for (const { x, z, d } of red) {
        const along = (x - nose[0]) * fx + (z - nose[1]) * fz
        if (along > 0 && along < 26 && Math.abs((x - nose[0]) * fz - (z - nose[1]) * fx) < 5 && Math.abs(d[0] * fx + d[1] * fz) > 0.8) target = Math.min(target, Math.max(0, (along - 3) * 0.6))
      }
      t.stuck = target < 0.3 && t.wait <= 0 ? t.stuck + dt : t.stuck > 7 && t.stuck < 11 ? t.stuck + dt : 0
      t.tails.color.setRGB(target < t.pace - 0.2 || t.pace < 0.2 ? 6 : 1.6, 0.05, 0.03)
      t.pace = Math.max(0, t.pace + THREE.MathUtils.clamp(target - t.pace, -3.2 * dt, 1.15 * dt))
      t.s += t.pace * dt
      if (t.s > END - 8) {
        t.s = 8
        t.served = -1
      }
      const [[ax, az], [bx, bz]] = [spot(t.s + FRONT), spot(t.s + REAR)]
      const [ay, by] = [height(ax, az), height(bx, bz)]
      const base = Math.hypot(ax - bx, az - bz) || 1
      const yaw = Math.atan2(ax - bx, az - bz)
      const k = -REAR / (FRONT - REAR)
      const [cx, cz] = [Math.cos(yaw), -Math.sin(yaw)]
      const [mx, mz] = [bx + (ax - bx) * k, bz + (az - bz) * k]
      t.group.position.set(mx, by + (ay - by) * k, mz)
      t.group.rotation.set(-Math.atan2(ay - by, base), yaw, Math.atan2(height(mx + cx, mz + cz) - height(mx - cx, mz - cz), 2) + Math.sin(time * 2.1 + n) * 0.004 * Math.min(1, t.pace / 4), 'YXZ')
      t.group.updateMatrixWorld()
      t.body.setNextKinematicTranslation(t.group.position.clone().add(new THREE.Vector3(0, 1.75, 0)))
      t.body.setNextKinematicRotation(t.group.quaternion)
      for (const [i, z] of [-4.4, 0, 4.4].entries()) this.spots[n * 3 + i].set(0, 0, z).applyMatrix4(t.group.matrixWorld)
      t.wheels.forEach((w, i) => {
        w.rotation.set(0, 0, 0)
        if (i < 2) {
          const [p, q] = [spot(t.s + FRONT), spot(t.s + FRONT + 2.5)]
          const lean = Math.atan2(q[0] - p[0], q[1] - p[1]) - yaw
          w.rotation.y = Math.atan2(Math.sin(lean), Math.cos(lean)) * 1.2
        }
        w.rotateX(t.s / WHEEL)
      })
      t.open += THREE.MathUtils.clamp((t.wait > 1.3 ? 1 : 0) - t.open, -dt * 1.1, dt * 1.1)
      for (const { pivot, way } of t.leaves) pivot.rotation.y = way * THREE.MathUtils.smoothstep(t.open, 0, 1) * 1.45
      const far = t.group.position.distanceTo(hero)
      t.people.visible = far < 110
      const homeward = t.s < TERMINAL - 4
      t.boards[0].visible = homeward
      t.boards[1].visible = !homeward
      t.poles.forEach((pole, i) => {
        const root = pole.position.clone().applyMatrix4(t.group.matrixWorld)
        const back = t.s + ROOT.z - 5.62
        const [tip, on] = [wireAt(back), wireAt(back + 1)]
        const side = on.sub(tip).setY(0).normalize().cross(UP)
        tip.addScaledVector(side, i ? -0.3 : 0.3)
        pole.quaternion.copy(t.group.quaternion).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(tip, root, UP)))
        pole.scale.z = root.distanceTo(tip) / 6.2
        if (!i) t.spark.position.copy(t.group.worldToLocal(tip))
      })
      t.spark.visible = t.pace > 3 && Math.random() < dt * 0.9
    })
  }
}
