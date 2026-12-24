import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { night } from './looks'

const [HALF, END, FRONT, REAR, WHEEL, FLOOR, CEIL] = [1.25, 5.944, 3.444, -2.706, 0.53, 0.85, 2.96]
const [BOTTOM, TOP, RF, RR, BOWF, BOWR, ARCH, INSET] = [0.38, 3.078, 0.32, 0.24, 0.08, 0.05, 0.66, 0.07]
const DOORS: [number, number][] = [[4.45, 5.35], [-0.35, 1.0], [-5.2, -3.85]]
const LEFT: [number, number][] = [[4.14, 5.48], [2.66, 4.0], [1.15, 2.52], [-0.36, 1.01], [-1.87, -0.5], [-3.38, -2.01], [-5.45, -3.52]]
const RIGHT: [number, number][] = [[2.82, 4.28], [1.18, 2.68], [-2.02, -0.52], [-3.68, -2.18]]
const VENTED = [0, 2, 4, 6]
const [SILL, HEAD] = [1.62, 2.62]
const LAMPS_Z = [-4.7, -3.3, -1.9, -0.5, 0.9, 2.3, 3.7]
const [ROOT, REACH] = [new THREE.Vector3(0, 3.42, -0.55), 6.2]

const rows = (list: number[], side: number) => list.map((z) => ({ side, z }))
const BENCHES = [...rows([3.5, 2.72, 1.94, 1.16, -0.85, -1.65, -2.45, -3.25, -4.05, -4.85, -5.5], 1), ...rows([3.72, 2.94, 2.16, 1.42, -0.85, -1.65, -2.45, -3.25, -5.5], -1)]
const POSTS: [number, number][] = [[-0.78, 4.37], [-0.78, 1.03], [-0.78, -0.43], [-0.78, -3.76], [-0.78, -5.26], [0.34, 2.33], [0.34, -1.25], [-0.34, -2.85], [0.34, -4.45], [0.34, 0.74]]

export const ZIU = {
  half: HALF, nose: END, tail: END,
  front: FRONT, rear: REAR, wheel: WHEEL,
  root: ROOT, reach: REACH, wire: 5.95,
  floor: FLOOR, ceiling: CEIL,
  aisle: 0,
  doors: DOORS,
  walk: [-1.15, -5.75, 1.15, 5.3] as [number, number, number, number],
  blocks: [
    ...BENCHES.map(({ side, z }) => [Math.min(side * 0.3, side * 1.2), z - 0.34, Math.max(side * 0.3, side * 1.2), z + 0.27]),
    [0.52, 0.08, 1.2, 0.62],
    [0.27, 4.05, 1.2, 5.9],
    [-0.85, 5.2, -0.25, 5.75],
    ...POSTS.map(([x, z]) => [x - 0.03, z - 0.03, x + 0.03, z + 0.03]),
  ] as [number, number, number, number][],
  seats: BENCHES.flatMap(({ side, z }) => [0.52, 0.94].map((x) => ({ at: [side * x, 1.3, z] as [number, number, number], turn: 0 }))),
  conductor: { at: [0.76, 1.3, 0.35] as [number, number, number], turn: -Math.PI / 2 },
  driver: { at: [0.74, 1.36, 4.74] as [number, number, number], turn: 0 },
  helm: { at: [0.74, 1.62, 5.12] as [number, number, number], lean: -0.55, size: 0.25 },
}

export type Ziu = {
  group: THREE.Group
  cabin: THREE.Group
  wheels: THREE.Object3D[]
  poles: THREE.Group[]
  helm: THREE.Group
  open(k: number): void
  brake(on: boolean): void
  route(home: boolean): void
}

type Paint = { c: number; r?: number; m?: number; d?: number; e?: number; a?: number }
type Spot = [number, number, number]
type Hole = { u0: number; u1: number; y0: number; y1: number; r: number; arch?: number }

const clamp = THREE.MathUtils.clamp
const mix = THREE.MathUtils.lerp
const step = THREE.MathUtils.smoothstep
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const turn = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(vec(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), vec(1, 1, 1))
const HELM = turn(...ZIU.helm.at, ZIU.helm.lean)
const noise = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}

const bake = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
  let sum = 0
  for (const lz of LAMPS_Z) for (const lx of [-0.56, 0.56]) {
    const [dx, dy, dz] = [lx - x, 2.86 - y, lz - z]
    const d2 = dx * dx + dy * dy + dz * dz
    const facing = Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.sqrt(d2 + 1e-6))
    sum += (0.3 + 0.7 * facing) / (0.55 + d2 * d2 * 0.7)
  }
  const low = 0.3 + 0.7 * step(y, FLOOR - 0.05, 1.9)
  const wall = 1 - 0.25 * step(Math.abs(x), 0.95, 1.2) * (y < 1.6 ? 1 : 0)
  return clamp(0.05 + sum * 0.215, 0, 0.66) * low * wall * (z > 4.25 && x > 0.2 ? 0.3 : 1) * (z > 5.3 ? 0.45 : 1)
}

class Mass {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  s: number[] = []
  uv: number[] = []
  index: number[] = []
  private tint = new THREE.Color()

  constructor(public lit = false) {}

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, paint: Paint, u = 0, v = 0) {
    this.p.push(x, y, z)
    this.n.push(nx, ny, nz)
    this.tint.setHex(paint.c)
    this.c.push(this.tint.r, this.tint.g, this.tint.b, paint.a ?? 1)
    this.s.push(paint.r ?? 0.55, paint.m ?? 0, paint.d ?? 0, paint.e ?? (this.lit ? bake(x, y, z, nx, ny, nz) : 0))
    this.uv.push(u, v)
    return this.p.length / 3 - 1
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, paint: Paint, uv = [0, 0, 1, 1]) {
    const normal = vec(0, 0, 0).subVectors(c, a).cross(vec(0, 0, 0).subVectors(d, b)).normalize()
    const [u0, v0, u1, v1] = uv
    const i = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]].map(([p, u, v]) => this.vert((p as THREE.Vector3).x, (p as THREE.Vector3).y, (p as THREE.Vector3).z, normal.x, normal.y, normal.z, paint, u as number, v as number))
    this.index.push(i[0], i[1], i[2], i[0], i[2], i[3])
  }

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, paint: Paint) {
    const g = geometry.clone().applyMatrix4(matrix)
    const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv]
    const base = this.p.length / 3
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), paint, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0)
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i))
    else for (let i = 0; i < p.count; i++) this.index.push(base + i)
  }

  box(w: number, h: number, d: number, matrix: THREE.Matrix4, paint: Paint, soft = 0) {
    this.add(soft ? new RoundedBoxGeometry(w, h, d, 1, soft) : new THREE.BoxGeometry(w, h, d, this.lit ? Math.ceil(w / 0.3) : 1, this.lit ? Math.ceil(h / 0.3) : 1, this.lit ? Math.ceil(d / 0.3) : 1), matrix, paint)
  }

  rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, paint: Paint, sides = 8, end = radius) {
    const way = vec(0, 0, 0).subVectors(b, a)
    const g = new THREE.CylinderGeometry(end, radius, way.length(), sides, this.lit ? Math.ceil(way.length() / 0.6) : 1)
    const q = new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), way.clone().normalize())
    this.add(g, new THREE.Matrix4().compose(a.clone().addScaledVector(way, 0.5), q, vec(1, 1, 1)), paint)
  }

  tube(points: THREE.Vector3[], radius: number, paint: Paint, sides = 6, closed = false) {
    const count = points.length
    const base = this.p.length / 3
    let side = vec(0, 0, 0)
    for (let i = 0; i < count; i++) {
      const before = points[closed ? (i + count - 1) % count : Math.max(0, i - 1)]
      const after = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)]
      const way = after.clone().sub(before).normalize()
      if (!i) side.set(Math.abs(way.y) < 0.9 ? 0 : 1, Math.abs(way.y) < 0.9 ? 1 : 0, 0)
      side.addScaledVector(way, -side.dot(way)).normalize()
      const other = way.clone().cross(side)
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2
        const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a))
        this.vert(points[i].x + out.x * radius, points[i].y + out.y * radius, points[i].z + out.z * radius, out.x, out.y, out.z, paint)
      }
    }
    for (let i = 0; i < (closed ? count : count - 1); i++) for (let k = 0; k < sides; k++) {
      const [a, b] = [base + i * sides + k, base + i * sides + ((k + 1) % sides)]
      const [c, d] = [base + ((i + 1) % count) * sides + k, base + ((i + 1) % count) * sides + ((k + 1) % sides)]
      this.index.push(a, b, c, b, d, c)
    }
  }

  bent(points: Spot[], radius: number, paint: Paint, sides = 6, bend = 0.08) {
    const path: THREE.Vector3[] = []
    const list = points.map((p) => vec(...p))
    list.forEach((p, i) => {
      if (!i || i === list.length - 1) return path.push(p)
      const [a, b] = [list[i - 1], list[i + 1]]
      const s = p.clone().lerp(a, Math.min(0.45, bend / p.distanceTo(a)))
      const e = p.clone().lerp(b, Math.min(0.45, bend / p.distanceTo(b)))
      for (const t of [0, 0.5, 1]) path.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(e, t * t))
    })
    this.tube(path, radius, paint, sides)
  }

  turned(profile: [number, number][], matrix: THREE.Matrix4, paint: Paint, seg = 24) {
    this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg), matrix, paint)
  }

  smooth(vertices: number, triangles: number) {
    const sum = new Map<number, THREE.Vector3>()
    const point = (i: number) => vec(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2])
    for (let i = triangles; i < this.index.length; i += 3) {
      const [a, b, c] = [this.index[i], this.index[i + 1], this.index[i + 2]]
      const face = point(b).sub(point(a)).cross(point(c).sub(point(a)))
      for (const k of [a, b, c]) sum.set(k, (sum.get(k) ?? vec(0, 0, 0)).add(face))
    }
    for (const [k, n] of sum) if (k >= vertices && n.lengthSq() > 0) this.n.splice(k * 3, 3, ...n.normalize().toArray())
  }

  absorb(other: Mass) {
    const base = this.p.length / 3
    for (const key of ['p', 'n', 'c', 's', 'uv', 'index'] as const) for (const value of other[key]) this[key].push(key === 'index' ? value + base : value)
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4))
    g.setAttribute('skin', new THREE.Float32BufferAttribute(this.s, 4))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    g.computeBoundingSphere()
    return g
  }
}

const halfAt = (y: number) => {
  if (y < 0.5) return 1.238
  if (y < 1.6) return 1.25
  if (y < 2.68) return 1.25 - 0.045 * (y - 1.6)
  const t = Math.min(1, (y - 2.68) / (TOP - 2.68))
  return 1.2014 * Math.pow(Math.max(0, 1 - Math.pow(t, 3.1)), 0.5)
}
const endAt = (y: number, rake: number) => END - rake * clamp((y - 1.45) / 1.25, 0, 1) - 0.42 * Math.pow(clamp((y - 2.9) / (TOP - 2.9), 0, 1), 2) - (y < 0.55 ? (0.55 - y) * 0.25 : 0)

const FLATF = HALF - RF
const FLATR = HALF - RR
const SIDE0 = -END + RR + BOWR
const SIDE1 = END - RF - BOWF
const SPANS = [FLATR, (RR * Math.PI) / 2, SIDE1 - SIDE0, (RF * Math.PI) / 2, FLATF * 2, (RF * Math.PI) / 2, SIDE1 - SIDE0, (RR * Math.PI) / 2, FLATR]
const MARKS = SPANS.reduce((list, span) => [...list, list[list.length - 1] + span], [0])
const AROUND = MARKS[9]

const plan = (u: number, y: number) => {
  let seg = 0
  while (seg < 8 && u > MARKS[seg + 1]) seg++
  const t = clamp((u - MARKS[seg]) / SPANS[seg], 0, 1)
  const flip = seg > 4 || (seg === 4 && t > 0.5) ? -1 : 1
  const w = halfAt(y)
  const front = endAt(y, 0.075)
  const rear = -endAt(y, 0.04)
  const rf = Math.min(RF, w)
  const rr = Math.min(RR, w)
  const k = seg > 4 ? 8 - seg : seg
  const s = seg > 4 ? 1 - t : t
  if (seg === 4) {
    const a = 1 - 2 * t
    return [a * (w - rf), front - BOWF * a * a]
  }
  if (k === 0) return [flip * s * (w - rr), rear + BOWR * s * s]
  if (k === 1) return [flip * (w - rr + rr * Math.sin((s * Math.PI) / 2)), rear + BOWR + rr - rr * Math.cos((s * Math.PI) / 2)]
  if (k === 2) return [flip * w, mix(rear + BOWR + rr, front - BOWF - rf, s)]
  return [flip * (w - rf + rf * Math.cos((s * Math.PI) / 2)), front - BOWF - rf + rf * Math.sin((s * Math.PI) / 2)]
}

const skinAt = (u: number, y: number, off = 0): [THREE.Vector3, THREE.Vector3] => {
  const h = clamp(y, BOTTOM - 0.1, TOP)
  const [x, z] = plan(u, h)
  const [ax, az] = plan(Math.max(0, u - 0.004), h)
  const [bx, bz] = plan(Math.min(AROUND, u + 0.004), h)
  const [cx, cz] = plan(u, h - 0.0012)
  const [dx, dz] = plan(u, h + 0.0012)
  const normal = vec(dx - cx, 0.0024, dz - cz).cross(vec(bx - ax, 0, bz - az)).normalize()
  if (y > TOP - 0.006) normal.set(0, 1, 0)
  return [vec(x, y, z).addScaledVector(normal, off), normal]
}

const atSide = (side: number, z: number) => (side > 0 ? MARKS[2] + z - SIDE0 : MARKS[6] + SIDE1 - z)
const atFront = (x: number) => (Math.abs(x) <= FLATF ? MARKS[4] + FLATF - x : x > 0 ? MARKS[4] - (x - FLATF) * 1.25 : MARKS[5] + (-x - FLATF) * 1.25)
const atRear = (x: number) => (x >= 0 ? x : AROUND + x)

const corner = (h: Hole, u: number) => {
  const d = Math.min(u - h.u0, h.u1 - u)
  return d >= h.r ? 0 : h.r - Math.sqrt(Math.max(0, h.r * h.r - (h.r - Math.max(0, d)) ** 2))
}
const low = (h: Hole, u: number) => (h.arch ? -9 : h.y0 + (h.y0 < 0 ? 0 : corner(h, u)))
const high = (h: Hole, u: number) => (h.arch ? WHEEL + Math.sqrt(Math.max(0, h.arch * h.arch - (u - (h.u0 + h.u1) / 2) ** 2)) : h.y1 - corner(h, u))
const marksOf = (h: Hole) => (h.arch ? range(13).map((i) => (h.u0 + h.u1) / 2 - h.arch! * Math.cos((i / 12) * Math.PI)) : [0, 0.12, 0.45, 1].flatMap((k) => [h.u0 + h.r * k, h.u1 - h.r * k]))

const hole = (u0: number, u1: number, y0: number, y1: number, r = 0.1): Hole => ({ u0: Math.min(u0, u1), u1: Math.max(u0, u1), y0, y1, r })

const WINDOWS = [
  ...LEFT.map(([a, b]) => hole(atSide(1, a), atSide(1, b), SILL, HEAD)),
  ...RIGHT.map(([a, b]) => hole(atSide(-1, a), atSide(-1, b), SILL, HEAD)),
]
const SCREENS = [hole(atFront(1.1), atFront(0.04), 1.52, 2.66, 0.14), hole(atFront(-0.04), atFront(-1.1), 1.52, 2.66, 0.14)]
const BACKS = [hole(atRear(0.05), atRear(1.02), 1.56, 2.62, 0.13), hole(atRear(-1.02), atRear(-0.05), 1.56, 2.62, 0.13)]
const DOORWAYS = DOORS.map(([a, b]) => hole(atSide(-1, a), atSide(-1, b), -9, 2.6, 0.06))
const ARCHES = [1, -1].flatMap((side) => [FRONT, REAR].map((z) => ({ ...hole(atSide(side, z - ARCH), atSide(side, z + ARCH), -9, 9, 0), arch: ARCH })))
const BOARD = hole(atFront(0.57), atFront(-0.57), 2.73, 2.99, 0.02)
const NICHES = [hole(atFront(0.93), atFront(0.63), 0.77, 1.07, 0.06), hole(atFront(-0.63), atFront(-0.93), 0.77, 1.07, 0.06)]
const CUTS = [...WINDOWS, ...SCREENS, ...BACKS, ...DOORWAYS, ...ARCHES, ...NICHES]

const grid = (holes: Hole[], u0: number, u1: number, gap: number) => {
  const list = [u0, u1, ...MARKS, ...holes.flatMap(marksOf)]
  for (let i = 0; i < 9; i++) {
    const n = Math.ceil(SPANS[i] / (i % 2 || i === 4 ? Math.min(gap, 0.085) : gap))
    for (let k = 1; k < n; k++) list.push(MARKS[i] + (SPANS[i] * k) / n)
  }
  return list.filter((u) => u >= u0 - 1e-6 && u <= u1 + 1e-6).sort((a, b) => a - b).filter((u, i, all) => !i || u - all[i - 1] > 1e-4)
}

const patch = (mass: Mass, us: number[], levels: number[], holes: Hole[], off: number | ((u: number, y: number) => number), inward: boolean, paint: (y: number, u: number) => Paint, uv?: (u: number, y: number) => [number, number]) => {
  const cache = new Map<string, number>()
  const vert = (u: number, y: number, tone: Paint) => {
    const key = `${u.toFixed(5)},${y.toFixed(5)},${tone.c},${tone.d}`
    let i = cache.get(key)
    if (i === undefined) {
      const [p, n] = skinAt(u, y, typeof off === 'number' ? off : off(u, y))
      if (inward) n.negate()
      i = mass.vert(p.x, p.y, p.z, n.x, n.y, n.z, tone, ...(uv ? uv(u, y) : [0, 0]))
      cache.set(key, i)
    }
    return i
  }
  for (let s = 0; s < us.length - 1; s++) {
    const [a, b] = [us[s], us[s + 1]]
    const middle = (a + b) / 2
    const active = holes.filter((h) => h.u0 < middle && h.u1 > middle).sort((p, q) => low(p, middle) - low(q, middle))
    let under: [number, number] = [levels[0], levels[0]]
    for (const h of [...active, null]) {
      const over: [number, number] = h ? [low(h, a), low(h, b)] : [levels[levels.length - 1], levels[levels.length - 1]]
      for (let l = 0; l < levels.length - 1; l++) {
        const [y0, y1] = [levels[l], levels[l + 1]]
        const al = clamp(y0, under[0], Math.max(under[0], over[0]))
        const ah = clamp(y1, under[0], Math.max(under[0], over[0]))
        const bl = clamp(y0, under[1], Math.max(under[1], over[1]))
        const bh = clamp(y1, under[1], Math.max(under[1], over[1]))
        if (ah - al < 1e-4 && bh - bl < 1e-4) continue
        const tone = paint((y0 + y1) / 2, middle)
        const [v0, v1, v2, v3] = [vert(a, al, tone), vert(b, bl, tone), vert(a, ah, tone), vert(b, bh, tone)]
        for (const [i, j, k] of inward ? [[v0, v1, v2], [v1, v3, v2]] : [[v0, v2, v1], [v1, v2, v3]]) if (i !== j && j !== k && i !== k) mass.index.push(i, j, k)
      }
      if (h) under = [Math.max(under[0], high(h, a)), Math.max(under[1], high(h, b))]
    }
  }
}

const rim = (h: Hole, grow = 0) => {
  const points: [number, number][] = []
  const [u0, u1, y0, y1, r] = [h.u0 - grow, h.u1 + grow, h.y0 - grow, h.y1 + grow, h.r + grow]
  const arc = (cu: number, cy: number, from: number) => range(4).forEach((i) => points.push([cu + r * Math.cos(from + (i / 3) * (Math.PI / 2)), cy + r * Math.sin(from + (i / 3) * (Math.PI / 2))]))
  const run = (a: [number, number], b: [number, number]) => {
    const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.36)
    for (let i = 1; i < n; i++) points.push([mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)])
  }
  arc(u1 - r, y1 - r, 0)
  run([u1 - r, y1], [u0 + r, y1])
  arc(u0 + r, y1 - r, Math.PI / 2)
  run([u0, y1 - r], [u0, y0 + r])
  arc(u0 + r, y0 + r, Math.PI)
  run([u0 + r, y0], [u1 - r, y0])
  arc(u1 - r, y0 + r, Math.PI * 1.5)
  run([u1, y0 + r], [u1, y1 - r])
  return points
}
const gasket = (mass: Mass, h: Hole, radius: number, off: number, paint: Paint, grow = 0) => mass.tube(rim(h, grow).map(([u, y]) => skinAt(u, y, off)[0]), radius, paint, 3, true)
const reveal = (mass: Mass, h: Hole, from: number, to: number, paint: Paint) => {
  const points = rim(h)
  points.forEach(([u, y], i) => {
    const [v, w] = points[(i + 1) % points.length]
    mass.quad(skinAt(u, y, from)[0], skinAt(v, w, from)[0], skinAt(v, w, to)[0], skinAt(u, y, to)[0], paint)
  })
}
const line = (mass: Mass, u0: number, u1: number, y: number, radius: number, off: number, paint: Paint, skip: Hole[] = CUTS, sides = 3) => {
  let run: THREE.Vector3[] = []
  const us = grid(skip, u0, u1, 0.42)
  for (let i = 0; i < us.length; i++) {
    const blocked = skip.some((h) => us[i] > h.u0 - 0.01 && us[i] < h.u1 + 0.01 && y > low(h, clamp(us[i], h.u0, h.u1)) - 0.03 && y < high(h, clamp(us[i], h.u0, h.u1)) + 0.03)
    if (!blocked) run.push(skinAt(us[i], y, off)[0])
    if (blocked || i === us.length - 1) {
      if (run.length > 1) mass.tube(run, radius, paint, sides)
      run = []
    }
  }
}
const upright = (mass: Mass, u: number, y0: number, y1: number, radius: number, off: number, paint: Paint) => mass.tube(range(5).map((i) => skinAt(u, mix(y0, y1, i / 4), off)[0]), radius, paint, 3)
const rivet = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute([[1, 0], [-0.5, -0.87], [-0.5, 0.87]].flatMap(([x, z], i, all) => [x * 0.012, 0, z * 0.012, all[(i + 1) % 3][0] * 0.012, 0, all[(i + 1) % 3][1] * 0.012, 0, 0.007, 0]), 3))
rivet.computeVertexNormals()
const stud = (mass: Mass, u: number, y: number, paint: Paint) => {
  const [p, n] = skinAt(u, y, 0.001)
  mass.add(rivet, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), n), vec(1, 1, 1)), paint)
}

type Sheet = { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; texture: THREE.CanvasTexture }
type Box = [number, number, number, number]
const sheet = (w: number, h: number): Sheet => {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [w, h]
  const g = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return { canvas, g, texture }
}
const uvOf = ([x, y, w, h]: Box, size: number) => [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size]

const write = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, width: number, color: string, font = '"Oswald", "Arial Narrow", sans-serif', weight = 600) => {
  g.save()
  g.font = `${weight} ${size}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = color
  g.translate(x, y)
  g.scale(Math.min(1, width / g.measureText(text).width), 1)
  g.fillText(text, 0, 0)
  g.restore()
}

const WORDS: Record<string, Box> = { keep: [0, 0, 512, 96], distance: [512, 0, 512, 96], depot: [0, 100, 512, 56], exit: [512, 100, 256, 56], entry: [768, 100, 256, 56], volt: [0, 160, 640, 48], plate: [840, 160, 160, 48] }
const DIGIT = (d: number): Box => [d * 100, 216, 100, 150]
const SCARLET = (d: number): Box => [256 + d * 75, 896, 75, 112]
const BOARDS = (i: number): Box => [(i % 2) * 512, 372 + Math.floor(i / 2) * 130, 512, 128]
const SMALL = (i: number): Box => [i * 128, 892, 128, 128]

function lettering() {
  const out = sheet(1024, 1024)
  const g = out.g
  const stencil = (text: string, [x, y, w, h]: Box, size: number, color: string) => write(g, text, x + w / 2, y + h / 2, size, w - 12, color, '"Times New Roman", serif', 700)
  for (const dx of [-1.5, 1.5]) {
    stencil('СОБЛЮДАЙ', [dx, 0, 512, 96], 90, '#a0281a')
    stencil('ДИСТАНЦИЮ', [512 + dx, 0, 512, 96], 90, '#a0281a')
  }
  write(g, 'ЕМУП ГОРТРАНС', 256, 129, 58, 504, '#163f6b', 'Arial, sans-serif', 700)
  write(g, 'ВЫХОД', 640, 128, 40, 240, '#2a567c', 'Arial, sans-serif', 700)
  write(g, 'ВХОД', 896, 128, 40, 240, '#2a567c', 'Arial, sans-serif', 700)
  g.fillStyle = '#e8e6df'
  g.fillRect(...WORDS.volt)
  write(g, 'ВЫСОКОЕ НАПРЯЖЕНИЕ - ОСТОРОЖНО!', 320, 184, 30, 620, '#b02318', 'Arial, sans-serif', 700)
  g.fillStyle = '#eceae2'
  g.fillRect(...WORDS.plate)
  for (let d = 0; d < 10; d++) stencil(String(d), SCARLET(d), 112, '#b3170f')
  for (let d = 0; d < 10; d++) {
    const [x, y] = DIGIT(d)
    stencil(String(d), [x + 5, y + 6, 100, 150], 156, '#14202e')
    stencil(String(d), [x, y, 100, 150], 156, '#2f6f9e')
  }
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 700; i++) g.fillRect(noise(i, 1) * 1000, 216 + noise(i, 2) * 150, 1 + noise(i, 3) * 4, 1 + noise(i, 4) * 3)
  g.globalCompositeOperation = 'source-over'
  const boards: [string, string, string][] = [['31', 'ХИММАШ', 'Ж/Д ВОКЗАЛ'], ['31', 'Ж/Д ВОКЗАЛ', 'ХИММАШ'], ['36', 'ХИММАШ', 'АКАДЕМИЧЕСКАЯ'], ['36', 'АКАДЕМИЧЕСКАЯ', 'ХИММАШ']]
  boards.forEach(([number, first, second], i) => {
    const [x, y, w, h] = BOARDS(i)
    g.fillStyle = '#d9d8cb'
    g.fillRect(x, y, w, h)
    write(g, number, x + 62, y + h / 2 + 3, 112, 100, '#111210', '"Oswald", sans-serif', 700)
    write(g, first, x + 315, y + 38, 52, 370, '#111210')
    write(g, second, x + 315, y + 94, 48, 370, '#111210')
    g.fillStyle = '#5b584a22'
    for (let k = 0; k < 220; k++) g.fillRect(x + noise(k, i) * w, y + h - noise(k, i + 9) ** 2 * h, 3, 2)
  })
  ;['31', '36'].forEach((number, i) => {
    const [x, y, w, h] = SMALL(i)
    g.fillStyle = '#d9d8cb'
    g.fillRect(x, y, w, h)
    write(g, number, x + w / 2, y + h / 2 + 4, 104, 110, '#111210', '"Oswald", sans-serif', 700)
  })
  return out
}

const NOTES: Record<string, Box> = { talk: [0, 0, 512, 200], fare: [512, 0, 512, 130], seats: [0, 200, 640, 150], exit: [640, 140, 384, 110], nosmoke: [640, 256, 160, 160], cond: [800, 256, 224, 80], dial: [0, 352, 160, 160], dial2: [160, 352, 160, 160], sos: [320, 352, 320, 80], red: [800, 340, 224, 110] }

function papers() {
  const out = sheet(1024, 512)
  const g = out.g
  const card = (name: string, back: string, lines: [string, number, number][], color: string) => {
    const [x, y, w, h] = NOTES[name]
    g.fillStyle = back
    g.fillRect(x, y, w, h)
    g.strokeStyle = color
    g.lineWidth = 4
    g.strokeRect(x + 7, y + 7, w - 14, h - 14)
    for (const [text, at, size] of lines) write(g, text, x + w / 2, y + h * at, size, w - 30, color, '"Oswald", "Arial Narrow", sans-serif', 600)
  }
  card('talk', '#ece6d2', [['РАЗГОВАРИВАТЬ С ВОДИТЕЛЕМ', 0.25, 46], ['ВО ВРЕМЯ ДВИЖЕНИЯ', 0.52, 46], ['ЗАПРЕЩАЕТСЯ', 0.78, 58]], '#8c1f18')
  card('fare', '#f4efdc', [['ПРОЕЗД 45 РУБ.', 0.52, 84]], '#141a24')
  card('seats', '#e5ebe6', [['МЕСТА ДЛЯ ПАССАЖИРОВ', 0.3, 52], ['С ДЕТЬМИ И ИНВАЛИДОВ', 0.7, 52]], '#14497a')
  card('exit', '#e9e4d0', [['ВЫХОД', 0.52, 76]], '#7d1c16')
  card('cond', '#eee8d6', [['КОНДУКТОР', 0.52, 46]], '#1b2030')
  card('sos', '#e8e2cc', [['ЗАПАСНЫЙ ВЫХОД', 0.52, 40]], '#8c1f18')
  card('red', '#b32a1f', [['ОГНЕТУШИТЕЛЬ', 0.52, 38]], '#f3ead8')
  const [nx, ny] = NOTES.nosmoke
  g.fillStyle = '#eee9da'
  g.fillRect(nx, ny, 160, 160)
  g.strokeStyle = '#a6241c'
  g.lineWidth = 16
  g.beginPath()
  g.arc(nx + 80, ny + 80, 62, 0, Math.PI * 2)
  g.moveTo(nx + 36, ny + 36)
  g.lineTo(nx + 124, ny + 124)
  g.stroke()
  g.fillStyle = '#222'
  g.fillRect(nx + 40, ny + 74, 80, 12)
  for (const name of ['dial', 'dial2']) {
    const [x, y] = NOTES[name]
    g.fillStyle = '#0c0d0e'
    g.beginPath()
    g.arc(x + 80, y + 80, 78, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#d8d6c8'
    g.lineWidth = 4
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.75 + (i / 12) * 1.5)
      g.beginPath()
      g.moveTo(x + 80 + Math.cos(a) * 52, y + 80 + Math.sin(a) * 52)
      g.lineTo(x + 80 + Math.cos(a) * 68, y + 80 + Math.sin(a) * 68)
      g.stroke()
    }
    g.strokeStyle = '#ff7b2a'
    g.lineWidth = 6
    g.beginPath()
    g.moveTo(x + 80, y + 80)
    g.lineTo(x + (name === 'dial' ? 40 : 118), y + (name === 'dial' ? 70 : 36))
    g.stroke()
  }
  return out
}

function lino() {
  const out = sheet(256, 1024)
  const g = out.g
  g.fillStyle = '#69726f'
  g.fillRect(0, 0, 256, 1024)
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = ['#707976', '#616a68', '#747d79', '#646d6a'][i % 4]
    g.fillRect(noise(i, 1) * 256, noise(i, 2) * 1024, 2, 2)
  }
  const blot = (x: number, y: number, rx: number, ry: number, color: string) => {
    g.save()
    g.translate(x, y)
    g.scale(rx, ry)
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    fade.addColorStop(0, color)
    fade.addColorStop(1, color.slice(0, 7) + '00')
    g.fillStyle = fade
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }
  for (let i = 0; i < 40; i++) blot(128 + (noise(i, 3) - 0.5) * 36, noise(i, 4) * 1024, 8 + noise(i, 5) * 18, 16 + noise(i, 6) * 40, '#40474630')
  for (const [z0, z1] of DOORS) for (let i = 0; i < 26; i++) {
    const y = (1 - (mix(z0, z1, noise(i, z0)) + 6) / 12) * 1024
    blot(40 + noise(i, 7) * 50, y, 6 + noise(i, 9) * 18, 5 + noise(i, 10) * 16, i % 3 ? '#3c423f99' : '#aab4ba77')
  }
  g.strokeStyle = '#2b231e88'
  g.lineWidth = 2
  for (const y of [90, 362, 660, 930]) {
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(256, y)
    g.stroke()
  }
  return out
}

function frost() {
  const out = sheet(256, 256)
  out.texture.colorSpace = THREE.NoColorSpace
  const g = out.g
  g.fillStyle = '#000'
  g.fillRect(0, 0, 256, 256)
  g.save()
  g.translate(0, 256)
  g.scale(1, 0.75)
  const haze = g.createRadialGradient(0, 0, 0, 0, 0, 235)
  haze.addColorStop(0, 'rgba(255,255,255,0.95)')
  haze.addColorStop(0.45, 'rgba(255,255,255,0.62)')
  haze.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = haze
  g.fillRect(0, -340, 256, 340)
  g.restore()
  g.lineWidth = 0.6
  for (let i = 0; i < 1500; i++) {
    const a = noise(i, 1) * Math.PI / 2
    const d = noise(i, 2) ** 1.5 * 200
    const [x, y] = [Math.cos(a) * d * (1 + noise(i, 5) * 0.15), 256 - Math.sin(a) * d * 0.75]
    g.strokeStyle = `rgba(255,255,255,${(1 - d / 240) * 0.75})`
    g.beginPath()
    for (let k = 0; k < 3; k++) {
      const b = noise(i, 3) * Math.PI + (k * Math.PI) / 3
      const s = 1.5 + noise(i, 4) * 4 * (1 - d / 260)
      g.moveTo(x - Math.cos(b) * s, y - Math.sin(b) * s)
      g.lineTo(x + Math.cos(b) * s, y + Math.sin(b) * s)
    }
    g.stroke()
  }
  return out
}

function evening() {
  const out = sheet(256, 256)
  const g = out.g
  const fade = g.createLinearGradient(0, 0, 0, 256)
  fade.addColorStop(0, '#f2dfae')
  fade.addColorStop(0.35, '#a9a58c')
  fade.addColorStop(1, '#4b4238')
  g.fillStyle = fade
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = '#fff6d8'
  g.fillRect(30, 6, 70, 14)
  g.fillRect(160, 6, 70, 14)
  g.fillStyle = '#c9c7b8'
  g.fillRect(0, 70, 256, 6)
  g.fillRect(118, 0, 6, 256)
  g.fillStyle = '#2a211d'
  for (const [x, y] of [[62, 178], [196, 190]]) {
    g.beginPath()
    g.arc(x, y, 24, 0, Math.PI * 2)
    g.ellipse(x, y + 70, 46, 52, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = '#4a2622'
  g.fillRect(0, 222, 256, 34)
  return out
}

const GRIME = `
varying vec3 vSpot; varying vec4 vSkin;
float grain(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(0.0, 57.0, 21.0, 78.0) + dot(i, vec3(1.0, 57.0, 21.0));
  vec4 l = fract(sin(a) * 43758.5453); vec4 r = fract(sin(a + 1.0) * 43758.5453);
  vec4 m = mix(l, r, f.x); vec2 n = mix(m.xz, m.yw, f.y); return mix(n.x, n.y, f.z); }`
const WEAR = `
float dirty = 0.0;
if (vSkin.z > 0.001) {
  vec3 p = vSpot;
  float along = p.x + p.z;
  float n = grain(p * vec3(2.6, 3.4, 2.6)) * 0.55 + grain(p * 13.0) * 0.3 + grain(p * 47.0) * 0.15;
  float low = 1.0 - smoothstep(0.4, 1.12, p.y + (n - 0.5) * 0.45);
  float salt = smoothstep(0.35, 0.8, grain(p * vec3(9.0, 6.0, 9.0)) * 0.45 + grain(p * 37.0) * 0.3 + grain(p * 97.0) * 0.25);
  vec3 mud = mix(vec3(0.11, 0.09, 0.068), vec3(0.33, 0.31, 0.28), salt * 0.65);
  float spray = max(1.0 - smoothstep(0.1, 1.0, abs(p.z - ${(FRONT - 1.0).toFixed(3)})), 1.0 - smoothstep(0.1, 1.3, abs(p.z - ${(REAR - 1.1).toFixed(3)})));
  spray = max(spray, smoothstep(-5.2, -5.9, p.z)) * (1.0 - smoothstep(0.7, 1.7, p.y + (n - 0.5) * 0.8));
  float amount = clamp(low * low * (0.55 + n * 0.45) + low * 0.12 + spray * n * 0.65, 0.0, 0.86);
  float drip = smoothstep(0.55, 0.9, grain(vec3(along * 21.0, p.y * 1.1, 3.0))) * grain(vec3(along * 4.0, p.y * 2.0, 9.0));
  float streak = drip * (smoothstep(1.0, 1.55, p.y) * (1.0 - smoothstep(1.55, 1.62, p.y)) + smoothstep(2.25, 2.64, p.y) * (1.0 - smoothstep(2.64, 2.68, p.y)) + smoothstep(2.7, 2.9, p.y) * 0.6);
  float arch = min(abs(length(vec2(p.z - ${FRONT.toFixed(3)}, p.y - ${WHEEL.toFixed(2)})) - ${(ARCH + 0.04).toFixed(2)}), abs(length(vec2(p.z + ${(-REAR).toFixed(3)}, p.y - ${WHEEL.toFixed(2)})) - ${(ARCH + 0.04).toFixed(2)}));
  float edge = 9.0;
  ${DOORS.map(([a, b]) => `edge = min(edge, min(abs(p.z - (${a.toFixed(3)})), abs(p.z - (${b.toFixed(3)}))));`).join('\n  ')}
  if (p.x > -1.0 || p.y > 2.66) edge = 9.0;
  float near = max((1.0 - smoothstep(0.0, 0.2, arch)) * 0.6, (1.0 - smoothstep(0.0, 0.06, edge)) * 0.5);
  near = max(near, 1.0 - smoothstep(0.38, 0.55, p.y));
  near = max(near, (1.0 - smoothstep(0.0, 0.07, abs(p.y - 2.69))) * 0.5);
  float r = grain(p * vec3(42.0, 14.0, 42.0)) * 0.6 + grain(p * vec3(90.0, 40.0, 90.0)) * 0.4;
  float rust = smoothstep(0.93 - near * 0.3, 0.99 - near * 0.26, r) * mix(1.0, 0.45, smoothstep(0.5, 0.62, p.y));
  diffuseColor.rgb *= 0.86 + 0.2 * grain(p * vec3(1.3, 2.0, 1.3));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.16, 0.12), streak * 0.55 * vSkin.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075, 0.028, 0.012), vec3(0.2, 0.085, 0.03), grain(p * 33.0)), rust * vSkin.z * 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, mud, amount * vSkin.z);
  dirty = max(amount, rust) * vSkin.z;
}`

function solidMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying vec3 vSpot; varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vSkin = skin;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${GRIME}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${WEAR}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(vSkin.x, 0.95, dirty); metalnessFactor = vSkin.y * (1.0 - dirty);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSkin.w * vec3(1.0, 0.9, 0.73);')
  }
  material.customProgramCacheKey = () => 'ziu-solid'
  return material
}

function glassMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying float vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vOut = dot(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz, mat3(modelMatrix) * vec3(position.x, 0.0, position.z * 0.2));')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vOut;${GRIME.replace(' varying vec4 vSkin;', '')}`)
      .replace('#include <opaque_fragment>', `
        float film = (1.0 - smoothstep(1.6, 1.95, vSpot.y + (grain(vSpot * 7.0) - 0.5) * 0.3)) * (0.5 + 0.5 * grain(vSpot * 41.0));
        float wiped = vSpot.z > 5.6 ? smoothstep(0.62, 0.55, length(vec2(abs(vSpot.x) - 0.52, vSpot.y - 1.55))) : 0.0;
        film *= 1.0 - wiped * 0.85;
        outgoingLight = mix(outgoingLight, outgoingLight + vec3(0.05, 0.048, 0.045), film);
        float glint = smoothstep(0.55, 1.0, sin((vSpot.z + vSpot.x + vSpot.y * 1.4) * 2.3)) * smoothstep(0.2, 1.0, sin((vSpot.z - vSpot.x) * 0.9 + 1.0)) * step(0.0, vOut);
        outgoingLight += vec3(0.16, 0.19, 0.26) * glint * 0.5;
        diffuseColor.a = min(1.0, diffuseColor.a + glint * 0.07);
        vec3 sheen = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        diffuseColor.a = clamp(diffuseColor.a + film * 0.28 + max(sheen.r, max(sheen.g, sheen.b)), 0.0, 1.0);
        if (vOut < 0.0 && vSpot.z < 5.5) {
          float along = vSpot.z < -5.6 ? vSpot.x : vSpot.z;
          float bend = vSpot.y + 0.03 * sin(along * 1.7);
          float tube = smoothstep(0.06, 0.015, abs(bend - 2.45)) * smoothstep(0.3, 0.12, abs(fract((along + 4.7) / 1.4 + 0.5) - 0.5) * 1.4);
          float twin = smoothstep(0.04, 0.01, abs(bend - 2.31)) * smoothstep(0.22, 0.08, abs(fract((along + 4.1) / 1.4 + 0.5) - 0.5) * 1.4);
          float room = smoothstep(1.66, 1.72, bend) * (1.0 - smoothstep(1.8, 1.98, bend)) * smoothstep(-0.2, 0.5, sin(along * 8.0));
          float post = smoothstep(0.02, 0.004, abs(fract(along / 1.3 + 0.21) - 0.5) * 1.3);
          float shine = tube * 0.55 + twin * 0.25 + room * 0.1 + post * 0.12 + 0.035;
          outgoingLight = mix(outgoingLight, mix(vec3(0.42, 0.3, 0.18), vec3(1.25, 1.02, 0.7), tube + twin), shine / (shine + diffuseColor.a * 0.5));
          diffuseColor.a += shine * (1.0 - diffuseColor.a);
        }
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'ziu-glass'
  return material
}

function marksMaterial(map: THREE.Texture) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.4, roughness: 0.5, emissive: 0xffffff, emissiveMap: map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = skin.w;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow;')
  }
  material.customProgramCacheKey = () => 'ziu-marks'
  return material
}

const [WHITE, ROOFING, RUBBER, BLACK, CHROME, STEEL, DARK, RED, AMBER]: Paint[] = [
  { c: 0xd4d6d0, r: 0.38, m: 0.08, d: 1 },
  { c: 0x8f969a, r: 0.55, m: 0.25, d: 0.7 },
  { c: 0x131314, r: 0.72, d: 0.25 },
  { c: 0x1d1e20, r: 0.45, d: 0.6 },
  { c: 0xc6cacc, r: 0.22, m: 0.85 },
  { c: 0x777d82, r: 0.4, m: 0.65, d: 0.5 },
  { c: 0x0b0b0c, r: 0.95 },
  { c: 0x8e1a12, r: 0.3, m: 0.1, d: 0.4 },
  { c: 0xc4660f, r: 0.25, m: 0.1, d: 0.3 },
]

const LIVERIES = [
  { body: 0xd4d6d0, skirt: 0x3d93c4, door: 0xd0d3ce, pole: 0x8b8f93 },
  { body: 0xd2d3cd, skirt: 0x1c4684, door: 0xcdcfca, pole: 0x8a2a22 },
  { body: 0xf8d420, skirt: 0xeabc16, door: 0xf5d020, pole: 0x8b8f93 },
]
type Livery = (typeof LIVERIES)[number]

const OUTER = [0.38, 0.5, 0.945, 1.45, 1.62, 2.1, 2.62, 2.68, 2.74, 2.82, 2.9, 2.95, 2.99, 3.02, 3.045, 3.065, TOP]

function coachwork(livery: Livery) {
  const m = new Mass()
  const fine = new Mass()
  const body = { ...WHITE, c: livery.body, e: livery === LIVERIES[2] ? 0.07 : 0 }
  const skirt = { ...WHITE, c: livery.skirt, r: 0.45 }
  const roof = { ...ROOFING, c: 0xaab0b2 }
  const clear = { ...body, d: 0.15 }
  patch(m, grid(CUTS, 0, AROUND, 0.45), OUTER, CUTS, 0, false, (y) => (y < 0.945 ? skirt : y > 2.91 ? roof : y > 1.3 && livery === LIVERIES[2] ? clear : body))
  const seam = { ...body, c: new THREE.Color(livery.body).multiplyScalar(0.62).getHex() }
  const trim = { ...body, c: new THREE.Color(livery.body).multiplyScalar(0.9).getHex(), r: 0.4 }
  line(fine, 0, AROUND, 0.945, 0.011, 0.002, { ...STEEL, c: 0x8d949a, d: 1 })
  line(fine, 0, AROUND, 1.49, 0.006, 0.001, seam)
  line(fine, 0, AROUND, 1.56, 0.008, 0.003, trim, [...DOORWAYS, ...SCREENS, ...BACKS, ...ARCHES])
  line(fine, 0, AROUND, 2.675, 0.014, 0.008, { ...roof, c: 0x70767a }, [], 6)
  line(fine, 0, AROUND, 2.705, 0.008, 0.014, trim, [])
  line(fine, 0, AROUND, 2.9, 0.007, 0.002, seam, [BOARD])
  line(fine, 0, AROUND, 0.395, 0.017, 0.004, BLACK, [...DOORWAYS, ...ARCHES])
  const joints = [...[5.52, 4.34, 2.74, 1.1, -0.43, -1.94, -3.45, -5.5].map((z) => atSide(1, z)), ...[4.38, 2.76, 1.1, -0.44, -2.1, -3.76, -5.28].map((z) => atSide(-1, z)), atRear(1.1), atRear(-1.1), atFront(1.17), atFront(-1.17)]
  for (const u of joints) {
    const taken = CUTS.filter((h) => u > h.u0 - 0.02 && u < h.u1 + 0.02)
    const top = taken.some((h) => h.arch) ? 1.3 : BOTTOM + 0.02
    if (taken.some((h) => !h.arch)) continue
    upright(fine, u, top, 1.555, 0.0055, 0.001, seam)
    upright(fine, u, 1.56, 2.66, 0.006, 0.001, seam)
    upright(fine, u, 2.72, 2.98, 0.005, 0.001, seam)
    for (let y = top + 0.06; y < 2.64; y += 0.11) stud(fine, u + 0.028, y, trim)
  }
  for (const y of [0.985, 1.455, 2.645, 2.735]) for (let u = 0.05; u < AROUND; u += 0.15) {
    if (CUTS.some((h) => u > h.u0 - 0.04 && u < h.u1 + 0.04 && (h.arch ? y < high(h, clamp(u, h.u0, h.u1)) + 0.08 : y > h.y0 - 0.04 && y < h.y1 + 0.04))) continue
    stud(fine, u, y, y < 0.95 ? skirt : trim)
  }
  const flap = [...[1, -1].flatMap((side) => [[5.5, 4.14], [2.74, 1.66], [1.66, 0.6], [0.6, -0.45], [-0.45, -1.98], [-3.42, -4.5], [-4.5, -5.6]].map(([a, b]) => hole(atSide(side, a), atSide(side, b), 0.34, 0.9, 0.03))), hole(atRear(0.04), atRear(1.0), 0.36, 0.88, 0.04), hole(atRear(-1.0), atRear(-0.04), 0.36, 0.88, 0.04), hole(atFront(0.6), atFront(-0.6), 0.36, 0.72, 0.04)]
  flap.forEach((f, i) => {
    if (DOORWAYS.some((h) => f.u1 > h.u0 && f.u0 < h.u1)) return
    const [a, b] = [f.u0 + 0.008, f.u1 - 0.008]
    const dent = (u: number, y: number) => 0.022 - 0.014 * step(1 - Math.hypot((u - mix(a, b, noise(i, 3))) * 2.2, (y - 0.45 - noise(i, 4) * 0.35) * 3.4), 0, 1) + (noise(i, 5) - 0.5) * 0.01 * ((u - a) / (b - a))
    const [vertices, triangles] = [m.p.length / 3, m.index.length]
    patch(m, grid([], a, b, 0.11), [f.y0 + noise(i, 1) * 0.025, 0.45, 0.55, 0.65, 0.75, f.y1], [], dent, false, () => ({ ...skirt, c: new THREE.Color(livery.skirt).multiplyScalar(0.86 + noise(i, 2) * 0.26).getHex() }))
    m.smooth(vertices, triangles)
    for (const u of [a, b]) fine.tube(range(6).map((k) => skinAt(u, mix(f.y0 + 0.02, f.y1, k / 5), dent(u, mix(f.y0 + 0.02, f.y1, k / 5)) - 0.004)[0]), 0.006, BLACK, 4)
    fine.tube(range(9).map((k) => skinAt(mix(a, b, k / 8), f.y1, dent(mix(a, b, k / 8), f.y1) - 0.002)[0]), 0.007, seam, 4)
    for (let u = a + 0.05; u < b - 0.03; u += 0.14) stud(fine, u, f.y1 - 0.035, { ...skirt, d: 0.8 })
  })
  for (const h of [...WINDOWS, ...SCREENS, ...BACKS]) {
    const screen = !WINDOWS.includes(h)
    gasket(m, h, screen ? 0.026 : 0.018, 0.002, RUBBER)
    gasket(fine, h, 0.009, 0.004, { c: screen ? 0x2a2b2d : 0xa9b0b4, r: 0.35, m: screen ? 0.1 : 0.7, d: 0.4 }, screen ? 0.03 : 0.028)
    reveal(m, h, 0, -INSET, { c: 0x2a2d30, r: 0.6, e: 0.05 })
  }
  WINDOWS.forEach((h, i) => {
    const side = i < LEFT.length ? i : i - LEFT.length + 1
    const bar = { c: 0xb4bcc0, r: 0.3, m: 0.75, d: 0.3 }
    if (!VENTED.includes(side)) return
    m.tube(range(9).map((k) => skinAt(mix(h.u0, h.u1, k / 8), 2.27, -0.012)[0]), 0.019, bar, 6)
    for (const k of [0.36, 0.64]) m.tube(range(4).map((j) => skinAt(mix(h.u0, h.u1, k), 2.27 + j * 0.117, -0.014)[0]), 0.011, bar, 4)
  })
  const driver = WINDOWS[0]
  m.tube(range(4).map((j) => skinAt(mix(driver.u0, driver.u1, 0.52), mix(SILL, 2.27, j / 3), -0.012)[0]), 0.015, BLACK, 4)
  for (const h of DOORWAYS) {
    gasket(m, { ...h, y0: 0.4 }, 0.022, 0.004, RUBBER)
    reveal(m, { ...h, y0: 0.43 }, 0, -INSET, { c: 0x55606a, r: 0.6, d: 0.7, e: 0.06 })
  }
  for (const [z0, z1] of DOORS) {
    const middle = (z0 + z1) / 2
    const wide = z1 - z0 - 0.02
    const tread = { c: 0x3b3a39, r: 0.7, m: 0.3, e: 0.1 }
    const riser = { c: 0x5a636b, r: 0.6, e: 0.08 }
    m.box(0.18, 0.035, wide, turn(-1.08, 0.45, middle), tread)
    m.box(0.015, 0.09, z1 - z0 + 0.02, turn(-1.17, 0.415, middle), riser)
    m.box(0.02, 0.19, wide, turn(-0.99, 0.56, middle), riser)
    m.box(0.25, 0.03, wide, turn(-0.88, 0.655, middle), tread)
    m.box(0.02, 0.18, wide, turn(-0.755, 0.75, middle), riser)
    for (const [x, y] of [[-1.145, 0.47], [-0.995, 0.672], [-0.762, 0.848]]) m.box(0.035, 0.01, wide, turn(x, y, middle), { c: 0xb8961c, r: 0.5, m: 0.3, e: 0.14 })
    for (const z of [z0 - 0.012, z1 + 0.012]) m.box(0.5, 0.44, 0.02, turn(-0.99, 0.64, z), riser)
  }
  for (const h of ARCHES) {
    const u = (h.u0 + h.u1) / 2
    const [p] = skinAt(u, 0.6)
    const side = Math.sign(p.x)
    const arc = (r: number, off: number) => [skinAt(u - r, BOTTOM + 0.01, off)[0], ...range(19).map((i) => skinAt(u - r * Math.cos((i / 18) * Math.PI), WHEEL + r * Math.sin((i / 18) * Math.PI), off)[0]), skinAt(u + r, BOTTOM + 0.01, off)[0]]
    m.tube(arc(ARCH + 0.028, 0.016), 0.038, RUBBER, 6)
    fine.tube(arc(ARCH + 0.085, 0.003), 0.008, seam, 4)
    for (let i = 1; i < 12; i++) stud(fine, u - (ARCH + 0.115) * Math.cos((i / 12) * Math.PI), WHEEL + (ARCH + 0.115) * Math.sin((i / 12) * Math.PI), trim)
    const points = arc(ARCH, 0)
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]]
      m.quad(a, b, b.clone().setX(side * 0.55), a.clone().setX(side * 0.55), DARK)
      m.quad(vec(side * 0.56, 0.3, a.z), vec(side * 0.56, 0.3, b.z), vec(side * 0.56, b.y, b.z), vec(side * 0.56, a.y, a.z), DARK)
    }
  }
  for (const z of [FRONT, REAR]) for (const x of [-1.0, 1.0]) {
    m.box(0.36, 0.48, 0.022, turn(x, 0.47, z - ARCH - 0.03), RUBBER)
    m.box(0.36, 0.03, 0.03, turn(x, 0.71, z - ARCH - 0.03), STEEL)
  }
  const under = { c: 0x17181a, r: 0.85, m: 0.2, d: 0.6 }
  m.box(1.9, 0.06, 2 * END - 0.5, turn(0, 0.62, 0), DARK)
  for (const [x, y, z, w, h, d] of [[-0.55, 0.5, 1.7, 0.7, 0.24, 0.9], [0.75, 0.46, 1.2, 0.6, 0.3, 1.1], [0.7, 0.47, -0.4, 0.7, 0.3, 0.8], [-0.2, 0.52, -1.3, 0.8, 0.22, 0.7], [0.8, 0.5, -4.2, 0.6, 0.26, 0.9], [-0.3, 0.5, 4.6, 1.1, 0.2, 0.5]]) {
    m.box(w, h, d, turn(x, y, z), under)
    for (let k = -0.3; k <= 0.3; k += 0.15) m.box(w + 0.015, 0.012, 0.03, turn(x, y, z + k * d), STEEL)
  }
  for (const z of [FRONT, REAR]) {
    m.rod(vec(-0.95, WHEEL, z), vec(0.95, WHEEL, z), 0.085, under, 10)
    for (const x of [-0.6, 0.6]) m.box(0.1, 0.07, 1.1, turn(x, WHEEL - 0.11, z), under)
  }
  m.add(new THREE.SphereGeometry(0.26, 12, 8), turn(0.05, WHEEL, REAR), under)
  m.rod(vec(0.05, WHEEL, REAR), vec(0.3, 0.55, -0.6), 0.06, STEEL)

  const brow = skinAt(atFront(0), 2.73)[0].z
  m.box(1.2, 0.31, 0.3, turn(0, 2.865, brow - 0.14), body, 0.05)
  const frame = [[-0.55, 2.745], [0.55, 2.745], [0.55, 2.985], [-0.55, 2.985]]
  frame.forEach(([x, y], i) => m.rod(vec(x, y, brow + 0.012), vec(frame[(i + 1) % 4][0], frame[(i + 1) % 4][1], brow + 0.012), 0.017, RUBBER, 6))
  for (const h of NICHES) {
    reveal(m, h, 0, -0.085, { c: 0x6d7377, r: 0.45, m: 0.4, d: 0.8 })
    patch(m, grid([], h.u0, h.u1, 0.08), [h.y0, 0.85, 0.92, 0.99, h.y1], [], -0.085, false, () => ({ c: 0x3a3d40, r: 0.5, m: 0.5 }))
    gasket(m, h, 0.014, 0.004, trim, 0.008)
    const [p, n] = skinAt((h.u0 + h.u1) / 2, 0.92, -0.08)
    const face = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), n), vec(1, 1, 1))
    m.turned([[0, 0.004], [0.035, 0.006], [0.07, 0.022], [0.1, 0.05], [0.115, 0.072]], face, { c: 0xdfe3e6, r: 0.14, m: 0.9, e: 0.1 }, 20)
    m.turned([[0.112, 0.07], [0.118, 0.09], [0.13, 0.096], [0.14, 0.086], [0.142, 0.06]], face, { c: 0xd5d9dc, r: 0.2, m: 0.85, d: 0.3 }, 20)
    m.add(new THREE.TorusGeometry(0.108, 0.007, 3, 20), new THREE.Matrix4().compose(p.clone().addScaledVector(n, 0.075), new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), n), vec(1, 1, 1)), CHROME)
  }
  for (const side of [1, -1]) {
    const square = (x: number, y: number, wide: number, tall: number, paint: Paint, rear: boolean) => {
      const [p, n] = skinAt(rear ? atRear(x) : atFront(x), y, 0.012)
      const face = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), n), vec(1, 1, 1))
      m.box(wide + 0.035, tall + 0.035, 0.036, face, { c: 0x9aa0a4, r: 0.3, m: 0.7, d: 0.6 })
      m.box(wide, tall, 0.06, face, paint, 0.014)
    }
    square(side * 1.06, 0.93, 0.1, 0.13, { ...AMBER, e: 0.12 }, false)
    square(side * 0.86, 2.82, 0.11, 0.05, { c: 0x9a6a20, r: 0.2, e: 0.2 }, false)
    square(side * 0.99, 2.79, 0.13, 0.06, RED, true)
    square(side * 1.06, 1.2, 0.1, 0.13, AMBER, true)
    square(side * 1.06, 1.05, 0.1, 0.13, RED, true)
    square(side * 1.06, 0.9, 0.1, 0.13, { c: 0xc9cdd0, r: 0.2, m: 0.3, d: 0.5 }, true)
    square(side * 0.8, 0.74, 0.07, 0.07, RED, true)
  }
  for (const [side, z] of [[1, 5.66], [-1, 5.62], [1, -0.43], [-1, -2.1]]) {
    const [p] = skinAt(atSide(side, z), 1.32, 0.012)
    m.box(0.03, 0.075, 0.1, turn(p.x, p.y, p.z), AMBER)
  }
  for (const [side, z] of [[1, 2.7], [-1, 2.7], [1, -4.6], [-1, -5.4]]) {
    const [p] = skinAt(atSide(side, z), 0.99, 0.008)
    m.box(0.016, 0.05, 0.09, turn(p.x, p.y, p.z), RED)
  }
  for (const s of [1, -1]) {
    const pivot = skinAt(atFront(s * 0.48), 1.47, 0.035)[0]
    const elbow = skinAt(atFront(s * 0.68), 1.86, 0.06)[0]
    const tip = skinAt(atFront(s * 0.86), 2.12, 0.046)[0]
    m.rod(tip, skinAt(atFront(s * 0.86), 2.12, 0.034)[0], 0.016, BLACK, 5)
    m.rod(pivot.clone().add(vec(0, 0, -0.04)), pivot, 0.028, BLACK)
    m.rod(pivot, elbow, 0.011, BLACK, 6)
    m.rod(pivot.clone().add(vec(s * 0.05, 0, 0)), elbow, 0.006, BLACK, 5)
    m.rod(elbow, tip, 0.008, BLACK, 5)
    m.tube(range(5).map((i) => skinAt(atFront(s * mix(0.76, 0.96, i / 4)), mix(1.82, 2.42, i / 4), 0.034)[0]), 0.012, RUBBER, 4)
  }
  const arm = { c: 0x2a2c2f, r: 0.35, m: 0.6, d: 0.4 }
  for (const s of [1, -1]) {
    const x = skinAt(atFront(s * 1.2), 2.5)[0]
    const low = skinAt(atSide(s, 5.5), 1.75)[0]
    const out = s * 1.47
    const z = END + 0.1
    m.bent([[x.x, 2.52, x.z - 0.04], [out, 2.54, z], [out, 1.82, z], [low.x, low.y, low.z]], 0.017, arm, 6, 0.12)
    m.box(0.11, 0.44, 0.2, turn(out, 2.08, z + 0.01, 0, s * 0.3, 0), BLACK, 0.045)
    m.box(0.02, 0.37, 0.15, turn(out - s * 0.03, 2.08, z - 0.082, 0, s * 0.3 + Math.PI / 2, 0), { c: 0x9fb0bc, r: 0.04, m: 1 })
    for (const y of [2.52, 1.75]) m.box(0.07, 0.09, 0.07, turn(s * 1.2, y, skinAt(atFront(s * 1.2), y)[0].z - 0.02), arm)
  }
  const [hx, hz] = [0, skinAt(atRear(0), 2.82)[0].z]
  m.box(0.4, 0.3, 0.09, turn(hx, 2.82, hz - 0.015), body, 0.03)
  m.box(0.29, 0.22, 0.01, turn(hx, 2.82, hz - 0.062), DARK)
  const rung = { c: livery === LIVERIES[2] ? 0xd8aa14 : 0x6f7679, r: 0.45, m: 0.5, d: 0.8 }
  const climb = [1.0, 1.35, 1.7, 2.05, 2.4, 2.72, 2.95, 3.06]
  for (const s of [-0.25, 0.25]) m.tube([skinAt(atRear(s), 1.0, 0.012)[0], ...climb.map((y) => skinAt(atRear(s), y, 0.12)[0]), vec(s, 3.2, -END + 0.55), vec(s, 3.1, -END + 0.62)], 0.018, rung, 6)
  for (let y = 1.15; y < 2.65; y += 0.245) {
    const [a, b] = [skinAt(atRear(0.25), y, 0.12)[0], skinAt(atRear(-0.25), y, 0.12)[0]]
    m.rod(a, b, 0.013, rung, 6)
  }
  for (const s of [-0.25, 0.25]) for (const y of [1.45, 2.66]) m.rod(skinAt(atRear(s), y)[0], skinAt(atRear(s), y, 0.12)[0], 0.012, rung, 5)
  for (const s of [-0.62, 0.62]) {
    const [p] = skinAt(atRear(s), 1.34)
    m.rod(vec(s, 1.34, p.z + 0.01), vec(s, 1.34, p.z - 0.11), 0.125, { c: 0x25282b, r: 0.4, m: 0.6, d: 0.7 }, 18)
    m.rod(vec(s, 1.34, p.z - 0.11), vec(s, 1.34, p.z - 0.14), 0.05, STEEL, 10)
    m.box(0.07, 0.09, 0.08, turn(s, 1.48, p.z - 0.07), BLACK, 0.015)
  }
  for (const s of [-1, 1]) m.rod(vec(s * 0.8, 0.42, -END + 0.1), vec(s * 0.8, 0.42, -END - 0.04), 0.035, STEEL, 8)

  const lid = { c: 0x9aa0a3, r: 0.55, m: 0.3, d: 0.5 }
  const hood = { c: 0xc3c7c4, r: 0.55, m: 0.15, d: 0.45 }
  const slot = { c: 0x44484b, r: 0.6, m: 0.3 }
  m.box(1.76, 0.07, 2.06, turn(0, 3.08, 0.98), STEEL)
  m.box(1.66, 0.4, 1.92, turn(0, 3.3, 0.98), hood, 0.08)
  m.box(1.72, 0.035, 1.98, turn(0, 3.505, 0.98), hood, 0.015)
  for (const s of [-1, 1]) for (const z of [0.5, 1.46]) {
    m.box(0.02, 0.26, 0.64, turn(s * 0.826, 3.29, z), slot)
    for (let y = 3.19; y < 3.41; y += 0.048) m.box(0.035, 0.016, 0.64, turn(s * 0.835, y, z, 0, 0, s * -0.5), hood)
  }
  for (const s of [-1, 1]) for (const x of [-0.38, 0.38]) {
    const z = 0.98 + s * 0.956
    m.box(0.52, 0.24, 0.02, turn(x, 3.29, z), slot)
    for (let y = 3.21; y < 3.39; y += 0.056) m.box(0.52, 0.018, 0.035, turn(x, y, z + s * 0.009, s * 0.5, 0, 0), hood)
  }
  const base = { c: 0x4a4f53, r: 0.5, m: 0.6, d: 0.6 }
  for (const x of [-0.55, 0.55]) {
    m.box(0.07, 0.06, 1.5, turn(x, 3.1, -0.55), base)
    for (const z of [-1.2, -0.55, 0.1]) m.rod(vec(x, 3.0, z), vec(x, 3.09, z), 0.035, { c: 0x7a3a20, r: 0.3 }, 8)
  }
  m.box(1.3, 0.04, 0.9, turn(0, 3.15, -0.55), base, 0.012)
  for (const x of [-0.3, 0.3]) {
    m.turned([[0.16, 0], [0.17, 0.04], [0.12, 0.07], [0.09, 0.16], [0.11, 0.18], [0.07, 0.24], [0, 0.25]], turn(x, 3.16, -0.55), base, 16)
    for (const s of [-0.09, 0.09]) m.tube(range(33).map((i) => vec(x + s + Math.cos(i * Math.PI / 3.2) * 0.033, 3.245 + Math.sin(i * Math.PI / 3.2) * 0.033, -0.5 - (i / 32) * 0.62)), 0.008, { c: 0x6d7276, r: 0.35, m: 0.7 }, 4)
    m.box(0.26, 0.09, 0.05, turn(x, 3.23, -1.14), base, 0.01)
  }
  const cable = { c: 0x151516, r: 0.6 }
  for (const s of [-1, 1]) {
    m.bent([[s * 0.34, 3.2, -0.3], [s * 0.95, 3.09, -0.05], [s * 0.97, 3.05, 1.9], [s * 0.6, 3.12, 2.4], [s * 0.45, 3.04, 3.6]], 0.028, cable, 6, 0.25)
    m.bent([[s * 0.3, 3.22, -0.75], [s * 0.66, 3.16, -1.3], [s * 0.7, 3.1, -2.6], [s * 0.5, 3.08, -3.4]], 0.022, cable, 6, 0.25)
  }
  for (const [x, z, w, d] of [[0, -2.3, 0.8, 0.7], [0, 3.85, 0.75, 0.6], [0, -3.9, 0.7, 0.7]]) {
    m.box(w, 0.07, d, turn(x, TOP + 0.005, z), lid, 0.025)
    m.box(w + 0.07, 0.025, d + 0.07, turn(x, TOP - 0.018, z), RUBBER)
  }
  const rail = { c: 0x757b80, r: 0.4, m: 0.7, d: 0.4 }
  for (const s of [-1, 1]) {
    m.bent([[s * 0.95, 2.97, -2.7], [s * 0.95, 3.18, -2.9], [s * 0.95, 3.18, -5.35], [s * 0.7, 3.18, -5.55], [0, 3.18, -5.55]], 0.02, rail, 6, 0.2)
    for (const z of [-3.6, -4.45, -5.3]) m.rod(vec(s * 0.95, 2.95, z), vec(s * 0.95, 3.18, z), 0.016, rail, 6)
    m.bent([[s * 0.3, 3.02, -4.7], [s * 0.3, 3.3, -4.7], [s * 0.2, 3.34, -4.7], [s * 0.2, 3.42, -4.7]], 0.016, base, 6, 0.06)
    m.bent([[s * 0.3, 3.3, -4.7], [s * 0.4, 3.34, -4.7], [s * 0.4, 3.42, -4.7]], 0.016, base, 6, 0.05)
  }
  for (const s of [-0.2, 0.2]) m.rod(vec(s, 3.0, -5.4), vec(s, 3.19, -5.55), 0.014, rail, 6)

  const snow = { c: 0xeef2f8, r: 0.9, e: 0.035 }
  const drift = (u: number, y: number) => {
    const [p] = skinAt(u, y)
    const soft = noise(Math.floor(p.x * 3), Math.floor(p.z * 2))
    const wave = Math.sin(p.x * 7 + p.z * 2.3) * Math.sin(p.z * 3.1 - p.x * 2) * 0.5 + 0.5
    const edge = step(y, 2.93 + 0.035 * Math.sin(u * 5) + 0.02 * Math.sin(u * 17), 3.0)
    return -0.004 + edge * (0.035 + 0.04 * wave + soft * 0.012)
  }
  patch(m, grid([], 0, AROUND, 0.24), [2.93, 2.955, 2.98, 3.01, 3.04, 3.065, TOP], [BOARD], drift, false, () => snow)
  for (const [x, y, z, w, d] of [[0, 3.525, 0.98, 1.58, 1.82], [0, 3.125, -3.9, 0.55, 0.55], [0, 3.125, 3.85, 0.6, 0.45], [0, 3.125, -2.3, 0.65, 0.55]]) m.add(new RoundedBoxGeometry(w, 0.05, d, 1, 0.024), turn(x, y, z), snow)
  for (const s of [1, -1]) m.add(new RoundedBoxGeometry(0.1, 0.04, 0.18, 1, 0.019), turn(s * 1.47, 2.315, END + 0.11, 0, s * 0.3, 0), snow)
  const coarse = m.index.length
  m.absorb(fine)
  const full = m.build()
  const lite = new THREE.BufferGeometry().setIndex(full.index)
  for (const [name, attribute] of Object.entries(full.attributes)) lite.setAttribute(name, attribute)
  lite.boundingSphere = full.boundingSphere
  lite.setDrawRange(0, coarse)
  return [full, lite]
}

function wheel(side: number, twin: boolean) {
  const m = new Mass()
  const lay = (x: number) => turn(side * x, 0, 0, 0, 0, -side * Math.PI / 2)
  const tyre = { c: 0x37383b, r: 0.8 }
  const wall = { c: 0x5a5c60, r: 0.65 }
  const groove = { c: 0x0e0e0f, r: 0.95 }
  const packed = { c: 0xb4bac4, r: 0.9 }
  const disc = { c: 0x74797e, r: 0.42, m: 0.45 }
  const worn = { c: 0x8a7c6c, r: 0.55, m: 0.35 }
  const block = new THREE.PlaneGeometry(0.075, 0.03).rotateX(-Math.PI / 2)
  for (const x of twin ? [0.15, -0.16] : [0]) {
    m.turned([[0.305, -0.125], [0.33, -0.14], [0.41, -0.15], [0.485, -0.138], [0.518, -0.108], [0.527, -0.07], [0.51, -0.058], [0.528, -0.044], [0.528, 0.044], [0.51, 0.058], [0.527, 0.07], [0.518, 0.108], [0.485, 0.138], [0.41, 0.15], [0.33, 0.14], [0.305, 0.125]], lay(x), tyre, 36)
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2
      for (const s of [-0.088, 0.088]) m.add(block, turn(side * (x + s * 0.55), Math.sin(a) * 0.5295, Math.cos(a) * 0.5295, Math.PI / 2 - a, s > 0 ? 0.3 : -0.3, 0), noise(i, s + x) > 0.55 ? packed : groove)
    }
    if (twin && x < 0) continue
    m.turned([[0.468, 0.1455], [0.452, 0.161], [0.436, 0.152]], lay(x), wall, 36)
    m.turned([[0.385, 0.15], [0.37, 0.163], [0.355, 0.149]], lay(x), wall, 36)
    m.turned([[0.312, -0.13], [0.3, 0.1], [0.308, 0.135], [0.288, 0.14], [0.27, 0.11]], lay(x), disc, 36)
  }
  const face = twin ? 0.15 : 0
  if (twin) {
    m.turned([[0.272, 0.11], [0.262, 0.085]], lay(face), disc, 36)
    m.turned([[0.262, 0.085], [0.19, -0.035]], lay(face), { c: 0x3c3f43, r: 0.6, m: 0.4 }, 36)
    m.turned([[0.19, -0.035], [0.16, -0.035]], lay(face), disc, 24)
  } else m.turned([[0.272, 0.11], [0.255, 0.07], [0.215, 0.05], [0.19, 0.085], [0.16, 0.095]], lay(face), disc, 24)
  const hub = twin ? -0.047 : 0.092
  m.turned([[0.162, hub - 0.01], [0.155, hub + 0.012], [0.09, hub + 0.014], [0, hub + 0.014]], lay(face), disc, 30)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const [y, z] = [Math.sin(a) * 0.128, Math.cos(a) * 0.128]
    m.rod(vec(side * (face + hub + 0.008), y, z), vec(side * (face + hub + 0.05), y, z), 0.022, worn, 6)
    m.rod(vec(side * (face + hub + 0.05), y, z), vec(side * (face + hub + 0.072), y, z), 0.01, STEEL, 6)
    if (i % 2) m.rod(vec(side * (face + (twin ? 0.02 : 0.052)), Math.sin(a + 0.3) * 0.228, Math.cos(a + 0.3) * 0.228), vec(side * (face + (twin ? 0.035 : 0.064)), Math.sin(a + 0.3) * 0.228, Math.cos(a + 0.3) * 0.228), 0.03, DARK, 10)
  }
  m.turned(twin
    ? [[0.092, -0.035], [0.09, 0.02], [0.08, 0.032], [0.082, 0.045], [0.05, 0.062], [0, 0.068]]
    : [[0.088, 0.1], [0.085, 0.145], [0.098, 0.15], [0.096, 0.165], [0.062, 0.2], [0.03, 0.212], [0, 0.214]], lay(face), worn, 24)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    m.rod(vec(side * (face + (twin ? 0.03 : 0.158)), Math.sin(a) * 0.07, Math.cos(a) * 0.07), vec(side * (face + (twin ? 0.062 : 0.19)), Math.sin(a) * 0.07, Math.cos(a) * 0.07), 0.009, STEEL, 6)
  }
  return m.build()
}

function mast(livery: Livery) {
  const m = new Mass()
  const paint = { c: livery.pole, r: 0.4, m: 0.5 }
  const dark = { c: 0x2a2c2e, r: 0.45, m: 0.6 }
  m.box(0.1, 0.11, 0.22, turn(0, 0.03, 0.06), dark, 0.025)
  m.rod(vec(0, 0.05, 0.08), vec(0, 0.02, 1.5), 0.043, dark, 10)
  m.rod(vec(0, 0.02, 1.5), vec(0, 0, 3.4), 0.034, paint, 10, 0.029)
  m.rod(vec(0, 0, 3.4), vec(0, 0, REACH - 0.55), 0.029, paint, 10, 0.022)
  m.rod(vec(0, 0.11, 0.1), vec(0, 0.05, 1.45), 0.014, dark, 6)
  for (const z of [0.4, 1.0, 1.5]) m.rod(vec(0, 0, z - 0.04), vec(0, 0, z + 0.04), 0.052, dark, 10)
  m.rod(vec(0, 0, REACH - 0.55), vec(0, 0, REACH - 0.3), 0.036, { c: 0x6d3a24, r: 0.3 }, 10)
  for (let z = REACH - 0.52; z < REACH - 0.33; z += 0.05) m.rod(vec(0, 0, z), vec(0, 0, z + 0.015), 0.05, { c: 0x6d3a24, r: 0.3 }, 10)
  m.rod(vec(0, 0, REACH - 0.3), vec(0, 0.0, REACH - 0.08), 0.026, dark, 8)
  m.rod(vec(0, -0.02, REACH - 0.09), vec(0, 0.06, REACH - 0.02), 0.028, dark, 8)
  m.box(0.05, 0.08, 0.09, turn(0, 0.04, REACH - 0.03), dark, 0.015)
  for (const x of [-0.024, 0.024]) m.box(0.012, 0.055, 0.17, turn(x, 0.075, REACH), dark, 0.004)
  m.box(0.03, 0.02, 0.15, turn(0, 0.052, REACH), { c: 0x221c18, r: 0.5, m: 0.4 })
  m.tube(range(9).map((i) => vec(0.038 * Math.sin(i * 1.3), -0.045, 1.5 + i * 0.55)), 0.009, { c: 0x141414, r: 0.6 }, 4)
  return m.build()
}

type Leaf = { jamb: number; way: number; second: boolean; wide: number; solid: THREE.BufferGeometry; glass: THREE.BufferGeometry }

function leaves(livery: Livery) {
  const list: Leaf[] = []
  DOORS.forEach(([z0, z1], door) => {
    const wide = (z1 - z0) / (door ? 4 : 2) - 0.004
    for (const way of door ? [1, -1] : [1]) for (const second of [false, true]) {
      const jamb = way > 0 ? z0 : z1
      const m = new Mass()
      const glass = new Mass()
      const flip = way > 0
      const round = (path: THREE.Path, x0: number, y0: number, x1: number, y1: number, r: number) => {
        path.moveTo(x0 + r, y0)
        path.lineTo(x1 - r, y0).quadraticCurveTo(x1, y0, x1, y0 + r)
        path.lineTo(x1, y1 - r).quadraticCurveTo(x1, y1, x1 - r, y1)
        path.lineTo(x0 + r, y1).quadraticCurveTo(x0, y1, x0, y1 - r)
        path.lineTo(x0, y0 + r).quadraticCurveTo(x0, y0, x0 + r, y0)
      }
      const inset = door ? 0.052 : 0.075
      const panes = [[1.34, 2.46, 0.11]]
      const shape = new THREE.Shape()
      round(shape, 0.004, 0.4, wide - 0.004, 2.575, 0.025)
      for (const [y0, y1, r] of panes) {
        const cut = new THREE.Path()
        round(cut, inset, y0, wide - inset, y1, Math.min(r, (wide - 2 * inset) / 2 - 0.005))
        shape.holes.push(cut)
      }
      const paint = { c: livery.door, r: 0.4, m: 0.1, d: 1, e: livery === LIVERIES[2] ? 0.07 : 0 }
      const push = (mass: Mass, g: THREE.BufferGeometry, tone: Paint) => {
        const from = mass.index.length
        mass.add(g, new THREE.Matrix4(), tone)
        if (flip) for (let i = from; i < mass.index.length; i += 3) [mass.index[i + 1], mass.index[i + 2]] = [mass.index[i + 2], mass.index[i + 1]]
      }
      push(m, new THREE.ExtrudeGeometry(shape, { depth: 0.032, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.016), paint)
      for (const [y0, y1, r] of panes) {
        const ring = new THREE.Path()
        round(ring, inset, y0, wide - inset, y1, Math.min(r, (wide - 2 * inset) / 2 - 0.005))
        const points = ring.getSpacedPoints(22).slice(0, -1)
        for (const t of [-0.018, 0.018]) {
          const from = m.index.length
          m.tube(points.map((p) => vec(p.x, p.y, t)), 0.012, RUBBER, 3, true)
          if (flip) for (let i = from; i < m.index.length; i += 3) [m.index[i + 1], m.index[i + 2]] = [m.index[i + 2], m.index[i + 1]]
        }
        const plane = new THREE.PlaneGeometry(wide - 2 * inset, y1 - y0).translate(wide / 2, (y0 + y1) / 2, 0)
        push(glass, plane, { c: 0x33424a, a: 0.26 })
      }
      for (const t of [-0.02, 0.02]) {
        push(m, new THREE.BoxGeometry(wide - 0.07, 0.014, 0.008).translate(wide / 2, 1.22, t), { ...paint, c: 0x9aa0a2 })
        push(m, new THREE.BoxGeometry(wide - 0.07, 0.6, 0.006).translate(wide / 2, 0.87, t * 0.9), { ...paint, r: 0.5 })
        push(m, new THREE.BoxGeometry(wide - 0.05, 0.14, 0.006).translate(wide / 2, 0.58, t * 1.1), { ...STEEL, d: 1 })
        for (const y of [0.53, 0.63, 1.16, 1.27, 2.52]) for (const a of [0.035, wide - 0.035]) push(m, new THREE.CircleGeometry(0.009, 6).rotateY(t < 0 ? Math.PI : 0).translate(a, y, t * 1.2), CHROME)
      }
      push(m, new THREE.BoxGeometry(0.014, 2.17, 0.05).translate(wide - 0.003, 1.488, 0), RUBBER)
      push(m, new THREE.BoxGeometry(0.012, 2.17, 0.04).translate(0.005, 1.488, 0), RUBBER)
      for (const y of [0.75, 1.55, 2.35]) push(m, new THREE.CylinderGeometry(0.017, 0.017, 0.14, 8).translate(0.008, y, 0.018), STEEL)
      if (second) push(m, new THREE.CylinderGeometry(0.011, 0.011, 0.5, 6).translate(0.05, 1.5, -0.045), CHROME)
      list.push({ jamb, way, second, wide: wide + 0.004, solid: m.build(), glass: glass.build() })
    }
  })
  return list
}

function cockpit() {
  const m = new Mass(true)
  const cream = { c: 0xcfc6a8, r: 0.5 }
  const wall = { c: 0x9db0b9, r: 0.55 }
  const chrome = { c: 0xb9bfc2, r: 0.25, m: 0.55 }
  const bracket = { c: 0x8f9699, r: 0.4, m: 0.5 }
  const frameTone = { c: 0x9ca3a7, r: 0.3, m: 0.55 }
  const hide = { c: 0x4d2420, r: 0.45 }
  const hide2 = { c: 0x5a2a24, r: 0.42 }
  const shell = { c: 0x7d6e58, r: 0.55, d: 0.3 }
  const panel = (w: number) => {
    const [x, y, r] = [w / 2, 0.2725, 0.07]
    const shape = new THREE.Shape()
    shape.moveTo(r - x, -y)
    shape.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, r - y)
    shape.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
    shape.lineTo(r - x, y).quadraticCurveTo(-x, y, -x, y - r)
    shape.lineTo(-x, r - y).quadraticCurveTo(-x, -y, r - x, -y)
    return new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -0.0125)
  }
  const holes = CUTS.filter((h) => !h.arch && !NICHES.includes(h)).map((h) => (DOORWAYS.includes(h) ? { ...h, y1: 2.6 } : h))
  const levels = [FLOOR - 0.02, 1.05, 1.28, 1.5, 1.62, 1.95, 2.28, 2.62, 2.68, 2.78, 2.88, 2.95, 3.0, 3.035, 3.062, TOP]
  patch(m, grid(holes, 0, AROUND, 0.42), levels, holes, -INSET, true, (y) => (y < 2.62 ? wall : cream))
  for (const y of [1.0, 1.555, 2.66]) line(m, 0, AROUND, y, 0.012, -INSET - 0.004, { c: 0x7d8a92, r: 0.35, m: 0.5 }, holes)
  for (const h of [...WINDOWS, ...SCREENS, ...BACKS]) {
    gasket(m, h, 0.018, -INSET - 0.002, { c: 0x17181a, r: 0.7 })
    gasket(m, h, 0.008, -INSET - 0.006, chrome, 0.03)
  }
  for (const { u0, u1, y1, r } of DOORWAYS) {
    const trail: [number, number][] = [[u0, 0.87], [u0, 1.6], [u0, 2.1], [u0, y1 - r], [u0 + r * 0.3, y1 - r * 0.3], [u0 + r, y1], [u1 - r, y1], [u1 - r * 0.3, y1 - r * 0.3], [u1, y1 - r], [u1, 2.1], [u1, 1.6], [u1, 0.87]]
    m.tube(trail.map(([u, y]) => skinAt(u, y, -INSET - 0.004)[0]), 0.016, bracket, 4)
  }
  for (let z = -5.2; z <= 5.3; z += 0.7) m.tube(range(13).map((i) => {
    const a = i / 12
    const y = 2.66 + 0.415 * Math.sin(Math.min(1, Math.min(a, 1 - a) * 2) * Math.PI / 2)
    const u = atSide(a < 0.5 ? 1 : -1, z)
    return skinAt(u, y, -INSET - 0.003)[0]
  }), 0.011, { c: 0xbdb49a, r: 0.45, m: 0.2 }, 4)
  for (const x of [-0.3, 0.3]) for (let z = -5.2; z < 5; z += 1.3) m.box(0.012, 0.008, 1.3, turn(x, 2.999, z + 0.65), { c: 0xbdb49a, r: 0.45 })
  for (const z of [-2.55, 1.6]) {
    for (const x of [-0.38, 0.38]) m.box(0.06, 0.04, 0.82, turn(x, 2.975, z), bracket)
    for (const d of [-0.38, 0.38]) m.box(0.82, 0.04, 0.06, turn(0, 2.975, z + d), bracket)
    m.box(0.7, 0.02, 0.7, turn(0, 2.985, z), { c: 0x8b979b, r: 0.3, m: 0.3 }, 0.008)
  }
  for (const z of LAMPS_Z) for (const x of [-0.56, 0.56]) {
    m.box(0.22, 0.075, 0.4, turn(x, 2.93, z, 0, 0, x * 0.32), { c: 0xd8d2bc, r: 0.4, e: 0.55 }, 0.025)
    for (const d of [-0.175, 0.175]) m.box(0.2, 0.03, 0.035, turn(x * 0.985, 2.885, z + d, 0, 0, x * 0.32), bracket)
  }
  for (const x of [-0.46, 0.46]) {
    m.rod(vec(x, 2.66, -5.6), vec(x, 2.66, 4.14), 0.021, chrome, 8)
    for (const z of [-5.35, -4.1, -2.85, -1.6, -0.35, 0.9, 2.15, 3.4, 4.05]) {
      m.rod(vec(x, 2.66, z), vec(x * 1.04, 2.99, z), 0.016, bracket, 5)
      m.rod(vec(x, 2.66, z - 0.05), vec(x, 2.66, z + 0.05), 0.03, bracket, 6)
      m.rod(vec(x * 1.035, 2.95, z), vec(x * 1.043, 2.99, z), 0.045, bracket, 6)
    }
  }
  for (const [x, z] of POSTS) {
    const top: Spot = Math.abs(x) > 0.5 ? [x * 0.82, 2.93, z] : [x * 1.2, 2.68, z]
    m.bent([[x, Math.abs(x) > 0.5 ? 0.66 : FLOOR, z], [x, 2.45, z], top], 0.019, chrome, 8, 0.2)
    for (const y of [1.0, 1.9, 2.4]) m.rod(vec(x, y, z), vec(x, y + 0.05, z), 0.028, bracket, 6)
    if (Math.abs(x) < 0.5) m.rod(vec(x, FLOOR, z), vec(x, FLOOR + 0.02, z), 0.05, bracket, 10)
  }
  for (const [z0, z1] of DOORS) {
    const middle = (z0 + z1) / 2
    const wide = z1 - z0
    m.box(0.13, 0.26, wide + 0.12, turn(-1.08, 2.75, middle, 0, 0, -0.1), { c: 0xaeb9bb, r: 0.45 }, 0.035)
    for (const z of [z0 + 0.07, z1 - 0.07]) m.box(0.02, 0.16, 0.08, turn(-1.008, 2.75, z, 0, 0, -0.1), bracket)
    for (const z of [z0 - 0.03, z1 + 0.03]) {
      m.bent([[-1.14, 1.15, z], [-1.06, 1.18, z], [-1.06, 2.0, z], [-1.14, 2.03, z]], 0.015, chrome, 6, 0.05)
    }
  }
  const [cushion, back] = ([[new RoundedBoxGeometry(0.405, 0.11, 0.42, 1, 0.045), 1], [new RoundedBoxGeometry(0.405, 0.46, 0.085, 1, 0.04), 2]] as const).map(([g, axis]) => {
    const normal = g.attributes.normal
    return g.setIndex(range(normal.count / 3).filter((t) => range(3).reduce((sum, k) => sum + normal.getComponent(t * 3 + k, axis), 0) > -2.2).flatMap((t) => [t * 3, t * 3 + 1, t * 3 + 2]))
  })
  const chair = (place: THREE.Matrix4, seed: number, wide: number) => {
    const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, paint: Paint) => m.add(g, place.clone().multiply(turn(x, y, z, rx)), paint)
    const p = (x: number, y: number, z: number) => vec(x, y, z).applyMatrix4(place).toArray() as Spot
    const half = wide / 2
    for (const x of wide > 0.6 ? [-0.21, 0.21] : [0]) {
      const skin = noise(seed, x + 3) > 0.5 ? hide : hide2
      part(cushion, x, 1.245 - FLOOR, 0, 0, skin)
      part(back, x, 1.66 - FLOOR, -0.255, -0.12, skin)
      for (const k of [-0.1, 0, 0.1]) part(new THREE.PlaneGeometry(0.006, 0.36), x + k, 1.655 - FLOOR, -0.207, -0.12, { c: 0x2a1210, r: 0.6 })
    }
    part(panel(wide - 0.02), 0, 1.702 - FLOOR, -0.3175, -0.12, shell)
    for (const k of [0, 1]) part(new THREE.PlaneGeometry(0.04 + noise(seed, k) * 0.11, 0.004 + noise(seed, k + 2) * 0.005).rotateZ((noise(seed, k + 8) - 0.5) * 1.4).rotateY(Math.PI), (noise(seed, k + 4) - 0.5) * (wide - 0.2), 1.52 + noise(seed, k + 6) * 0.36 - FLOOR, -0.332 - (noise(seed, k + 6) * 0.36 - 0.182) * 0.12, -0.12, { c: k ? 0x675a47 : 0x93856d, r: 0.6 })
    part(new THREE.BoxGeometry(wide, 0.035, 0.44), 0, 1.175 - FLOOR, 0, 0, { c: 0x4a4c4e, r: 0.5, m: 0.4 })
    m.bent([p(-half, 1.17 - FLOOR, -0.2), p(-half, 1.93 - FLOOR, -0.33), p(-half + 0.08, 1.985 - FLOOR, -0.34), p(half - 0.08, 1.985 - FLOOR, -0.34), p(half, 1.93 - FLOOR, -0.33), p(half, 1.17 - FLOOR, -0.2)], 0.018, frameTone, 5, 0.08)
    for (const x of [-half + 0.03, half - 0.03]) {
      m.bent([p(x, 1.17 - FLOOR, -0.22), p(x, 1.17 - FLOOR, 0.23), p(x, 0.01, 0.19)], 0.016, frameTone, 4, 0.06)
      m.rod(vec(...p(x, 1.17 - FLOOR, -0.18)), vec(...p(x, 0.01, -0.24)), 0.016, frameTone, 4)
    }
  }
  BENCHES.forEach(({ side, z }, i) => chair(turn(side * 0.73, FLOOR, z), i, 0.86))
  chair(turn(ZIU.conductor.at[0] + 0.02, FLOOR, ZIU.conductor.at[2], 0, ZIU.conductor.turn, 0), 40, 0.45)
  for (const s of [1, -1]) for (const z of [FRONT, REAR]) {
    m.box(0.45, 0.36, 2 * ARCH + 0.04, turn(s * 0.97, FLOOR + 0.16, z), { c: 0x55504a, r: 0.7 }, 0.06)
    m.box(0.46, 0.012, 2 * ARCH + 0.05, turn(s * 0.97, FLOOR + 0.345, z), { c: 0x77706a, r: 0.6, m: 0.3 })
  }
  for (const [x, z] of [[1.1, 1.55], [-1.1, 1.75], [1.1, -1.25], [-1.1, -1.25], [1.1, -4.4]]) {
    m.box(0.14, 0.3, 0.7, turn(x, FLOOR + 0.2, z), { c: 0x767f84, r: 0.5, m: 0.4 })
    for (let y = FLOOR + 0.1; y < FLOOR + 0.32; y += 0.04) m.box(0.01, 0.014, 0.6, turn(x - Math.sign(x) * 0.074, y, z), { c: 0x2b2e30, r: 0.7 })
  }
  m.rod(vec(0.38, 0.98, 4.11), vec(0.38, 1.4, 4.11), 0.07, { c: 0x9c1d14, r: 0.3 }, 14)
  m.rod(vec(0.38, 1.4, 4.11), vec(0.38, 1.48, 4.11), 0.03, { c: 0x17181a, r: 0.4 }, 8)
  m.bent([[0.38, 1.45, 4.09], [0.3, 1.46, 4.07], [0.29, 1.15, 4.06]], 0.01, { c: 0x111111, r: 0.6 }, 5, 0.05)
  for (const y of [1.08, 1.32]) m.box(0.16, 0.025, 0.02, turn(0.38, y, 4.17), bracket)

  const screen = (x0: number, x1: number, z: number, openings: [number, number, number, number][], along: boolean) => {
    const shape = new THREE.Shape()
    shape.moveTo(x0, FLOOR)
    shape.lineTo(x1, FLOOR)
    shape.lineTo(x1, 2.86)
    shape.lineTo(x0, 2.93)
    shape.closePath()
    const rings = openings.map(([a, b, y0, y1]) => {
      const path = new THREE.Path()
      const r = 0.11
      path.moveTo(a + r, y0)
      path.lineTo(b - r, y0).quadraticCurveTo(b, y0, b, y0 + r)
      path.lineTo(b, y1 - r).quadraticCurveTo(b, y1, b - r, y1)
      path.lineTo(a + r, y1).quadraticCurveTo(a, y1, a, y1 - r)
      path.lineTo(a, y0 + r).quadraticCurveTo(a, y0, a + r, y0)
      shape.holes.push(path)
      return path
    })
    const place = along ? turn(z, 0, 0, 0, -Math.PI / 2, 0) : turn(0, 0, z)
    m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.02), place, wall)
    for (const ring of rings) for (const t of [-0.022, 0.022]) m.tube(ring.getSpacedPoints(24).slice(0, -1).map((p) => vec(p.x, p.y, t).applyMatrix4(place)), 0.015, { c: 0x17181a, r: 0.7 }, 4, true)
  }
  screen(0.27, 1.17, 4.2, [[0.36, 0.66, 1.52, 2.42], [0.74, 1.08, 1.52, 2.42]], false)
  screen(4.2, 5.3, 0.27, [[4.32, 4.73, 1.5, 2.44], [4.8, 5.21, 1.5, 2.44]], true)
  m.rod(vec(0.275, 0.9, 4.18), vec(0.275, 2.9, 4.18), 0.022, chrome, 8)
  m.rod(vec(0.27, 1.45, 4.155), vec(1.15, 1.45, 4.155), 0.016, chrome, 6)
  m.rod(vec(0.235, 1.75, 4.6), vec(0.235, 1.95, 4.6), 0.012, chrome, 6)

  const dash = { c: 0x2b2d2c, r: 0.55, m: 0.2 }
  m.box(1.02, 0.34, 0.3, turn(0.72, 1.33, 5.56, -0.25, 0, 0), dash, 0.07)
  m.box(1.05, 0.5, 0.2, turn(0.72, 1.02, 5.64), { c: 0x34383a, r: 0.6 }, 0.05)
  m.box(0.62, 0.16, 0.08, turn(0.74, 1.51, 5.5, -0.55, 0, 0), dash, 0.03)
  for (let i = 0; i < 9; i++) m.rod(vec(0.38 + i * 0.033, 1.44, 5.38), vec(0.38 + i * 0.033, 1.47, 5.37), 0.011, { c: i % 3 ? 0xc9c7bd : 0xa3251a, r: 0.3 }, 6)
  m.rod(vec(0.74, 1.62, 5.12), vec(0.74, 1.1, 5.44), 0.032, dash, 8)
  m.box(0.46, 0.13, 0.44, turn(0.74, 1.29, 4.72), { c: 0x2a2523, r: 0.6 }, 0.05)
  m.box(0.46, 0.66, 0.11, turn(0.74, 1.7, 4.47, -0.1, 0, 0), { c: 0x2a2523, r: 0.6 }, 0.045)
  m.rod(vec(0.74, FLOOR, 4.68), vec(0.74, 1.24, 4.68), 0.06, dash, 10)
  for (const x of [0.6, 0.86]) m.box(0.1, 0.02, 0.2, turn(x, 0.98, 5.3, 0.6, 0, 0), dash)
  m.box(0.56, 0.4, 0.46, turn(-0.55, 1.04, 5.47), { c: 0x767d82, r: 0.55, m: 0.2 }, 0.14)
  m.box(0.36, 0.022, 0.3, turn(-0.55, 1.245, 5.47), { c: 0x232220, r: 0.85 }, 0.008)
  for (let x = -0.68; x <= -0.42; x += 0.052) m.box(0.022, 0.17, 0.012, turn(x, 1.02, 5.235), { c: 0x25282a, r: 0.7 })
  m.rod(vec(0.05, FLOOR, 5.55), vec(0.05, 2.7, 5.45), 0.019, chrome, 8)
  m.box(0.34, 0.14, 0.09, turn(0.72, 2.78, 5.5), dash, 0.03)

  const mirror = turn(0.12, 2.5, 5.45, 0, 0.25, 0)
  m.box(0.26, 0.13, 0.03, mirror, dash, 0.012)
  m.box(0.23, 0.1, 0.008, mirror.clone().multiply(turn(0, 0, -0.019)), { c: 0x9fb0bc, r: 0.05, m: 1 })

  const slush = { c: 0x74777b, r: 0.3 }
  for (const [x, z] of [[-0.6, 4.9], [-0.55, 0.3], [-0.62, -4.5], [-0.1, 2.0], [0.12, -1.8]]) for (let i = 0; i < 14; i++) {
    const [dx, dz, r] = [(noise(i, x) - 0.5) * 0.45, (noise(i, z) - 0.5) * 0.8, 0.005 + noise(i, 7) * 0.017]
    m.add(new THREE.SphereGeometry(r, 6, 1, 0, Math.PI * 2, 0, Math.PI / 2), turn(x + dx, FLOOR - 0.001, z + dz, 0, i, 0).scale(vec(1.5, 0.14, 1)), slush)
  }

  const tinsel = [0x9fb6c8, 0x1f6b3a, 0xb52a24, 0xc9a22a]
  const strand = (from: THREE.Vector3, to: THREE.Vector3, sag: number, tone: number) => {
    const points = range(19).map((i) => from.clone().lerp(to, i / 18).add(vec(0, -Math.sin((i / 18) * Math.PI) * sag, 0)))
    m.tube(points, 0.006, { c: tone, r: 0.4, m: 0.4 }, 4)
    const spike = new THREE.ConeGeometry(0.006, 0.05, 3, 1, true).translate(0, 0.025, 0)
    for (let i = 0; i < 50; i++) {
      const p = from.clone().lerp(to, i / 50).add(vec(0, -Math.sin((i / 50) * Math.PI) * sag, 0))
      m.add(spike, turn(p.x, p.y, p.z, noise(i, 1) * 6, noise(i, 2) * 6, noise(i, 3) * 6), { c: tone, r: 0.25, m: 0.6, e: 0.45 })
    }
  }
  strand(vec(0.28, 2.68, 4.15), vec(0.72, 2.68, 4.15), 0.045, tinsel[0])
  strand(vec(0.72, 2.68, 4.15), vec(1.14, 2.68, 4.15), 0.045, tinsel[1])
  strand(vec(0.24, 2.6, 4.18), vec(0.24, 2.6, 5.25), 0.14, tinsel[2])
  strand(vec(-1.05, 2.62, 4.4), vec(-0.46, 2.66, 4.14), 0.09, tinsel[3])
  return m.build()
}

function helm() {
  const m = new Mass(true)
  const black = { c: 0x0d0d0e, r: 0.28 }
  m.add(new THREE.TorusGeometry(ZIU.helm.size, 0.015, 8, 44), HELM.clone().multiply(turn(0, 0, 0, Math.PI / 2)), black)
  for (const a of [0.35, Math.PI - 0.35, -Math.PI / 2]) m.rod(vec(0, -0.03, 0).applyMatrix4(HELM), vec(Math.cos(a) * ZIU.helm.size, 0, -Math.sin(a) * ZIU.helm.size).applyMatrix4(HELM), 0.011, black, 6, 0.008)
  m.turned([[0.05, -0.05], [0.055, -0.02], [0.042, 0.004], [0, 0.01]], HELM, black, 14)
  return m.build().applyMatrix4(HELM.clone().invert())
}

function floorboards() {
  const m = new Mass(true)
  const white = { c: 0xffffff, r: 0.55 }
  const edge = range(241).map((i) => skinAt((i / 240) * atFront(0), FLOOR, -0.015)[0])
  const half = (z: number) => {
    const i = edge.findIndex((p) => p.z >= z)
    if (i < 1) return i ? edge.reduce((a, b) => (b.z > a.z ? b : a)).x : 0
    return mix(edge[i - 1].x, edge[i].x, (z - edge[i - 1].z) / (edge[i].z - edge[i - 1].z || 1))
  }
  const boxed = (z: number) => [FRONT, REAR].some((axle) => Math.abs(z - axle) < ARCH + 0.02)
  const [back, front] = [edge[0].z, edge[240].z]
  const ends = [back, back + 0.04, back + 0.12, back + 0.24, front - 0.34, front - 0.24, front - 0.14, front - 0.07, front - 0.035, front]
  const zs = [...ends, ...DOORS.flat(), ...[FRONT, REAR].flatMap((z) => [z - ARCH - 0.02, z + ARCH + 0.02])].sort((a, b) => a - b)
  for (let i = 0; i < zs.length - 1; i++) {
    const [z0, z1] = [zs[i], zs[i + 1]]
    const middle = (z0 + z1) / 2
    const door = DOORS.some(([a, b]) => middle > a && middle < b)
    const [nx, nz] = [6, Math.ceil((z1 - z0) / 0.3)]
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const [za, zb] = [b, b + 1].map((k) => mix(z0, z1, k / nz))
      const wide = (z: number) => (boxed(middle) ? 0.76 : half(z))
      const at = (k: number, z: number) => vec(mix(door ? -0.755 : -wide(z), wide(z), k / nx), FLOOR, z)
      const [p, q, r, t] = [at(a, zb), at(a + 1, zb), at(a + 1, za), at(a, za)]
      const corners = [p, q, r, t].map((v) => m.vert(v.x, v.y, v.z, 0, 1, 0, white, (v.x + 1.2) / 2.4, (v.z + 6) / 12))
      m.index.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3])
    }
  }
  return m.build()
}

const card = (m: Mass, place: THREE.Matrix4, width: number, box: Box, size: [number, number], paint: Paint) => {
  const [, , w, h] = box
  const height = (width * h) / w
  const p = (x: number, y: number) => vec(x, y, 0).applyMatrix4(place)
  const uv = [box[0] / size[0], 1 - (box[1] + h) / size[1], (box[0] + w) / size[0], 1 - box[1] / size[1]]
  m.quad(p(-width / 2, -height / 2), p(width / 2, -height / 2), p(width / 2, height / 2), p(-width / 2, height / 2), paint, uv)
}

function notices() {
  const m = new Mass(true)
  const white = { c: 0xffffff, r: 0.6 }
  const paper = (at: Spot, facing: number, width: number, name: string, tilt = 0) => card(m, turn(...at, 0, facing, tilt), width, NOTES[name], [1024, 512], white)
  paper([0.72, 2.53, 4.17], Math.PI, 0.5, 'talk')
  paper([0.93, 1.3, 4.17], Math.PI, 0.3, 'fare', 0.02)
  paper([0.62, 1.28, 4.17], Math.PI, 0.16, 'nosmoke')
  paper([0.245, 2.6, 4.75], -Math.PI / 2, 0.36, 'fare', -0.015)
  paper([0.245, 1.3, 4.6], -Math.PI / 2, 0.3, 'red')
  for (const [z0, z1] of DOORS) paper([-1.008, 2.75, (z0 + z1) / 2], Math.PI / 2, 0.42, 'exit', 0)
  for (const [side, z, name, width] of [[1, 2.85, 'seats', 0.46], [-1, 3.55, 'seats', 0.46], [1, -1.35, 'fare', 0.34], [-1, -2.75, 'sos', 0.4], [1, 2.15, 'sos', 0.4]] as const) {
    const [p, n] = skinAt(atSide(side, z), 2.7, -INSET - 0.022)
    n.negate()
    const right = vec(0, 1, 0).cross(n).normalize()
    card(m, new THREE.Matrix4().makeBasis(right, n.clone().cross(right), n).setPosition(p), width, NOTES[name], [1024, 512], white)
  }
  paper([ZIU.conductor.at[0] + 0.22, 1.84, ZIU.conductor.at[2]], -Math.PI / 2, 0.24, 'cond')
  paper([0.62, 1.52, 5.45], Math.PI, 0.11, 'dial')
  paper([0.86, 1.52, 5.45], Math.PI, 0.11, 'dial2')
  return m.build()
}

function ticker() {
  const out = sheet(512, 64)
  const g = out.g
  g.fillStyle = '#0a0202'
  g.fillRect(0, 0, 512, 64)
  write(g, 'ПРОЕЗД 45 РУБ.  С НОВЫМ ГОДОМ!', 256, 34, 44, 500, '#ff2a10', 'Arial, sans-serif', 700)
  g.fillStyle = '#0a0202'
  for (let x = 0; x < 512; x += 5) g.fillRect(x, 0, 1.6, 64)
  for (let y = 0; y < 64; y += 5) g.fillRect(0, y, 512, 1.6)
  return out
}

function glows() {
  const m = new Mass()
  const lamp = (mass: Mass, from: number, r: number, g: number, b: number) => {
    for (let i = from; i < mass.p.length / 3; i++) mass.c.splice(i * 4, 3, r, g, b)
  }
  for (const z of LAMPS_Z) for (const x of [-0.56, 0.56]) {
    const from = m.p.length / 3
    m.add(new RoundedBoxGeometry(0.165, 0.05, 0.31, 1, 0.022), turn(x * 0.985, 2.887, z, 0, 0, x * 0.32), { c: 0xffffff })
    lamp(m, from, 2.05, 1.72, 1.18)
  }
  const bulbs = [[3, 0.3, 0.2], [0.3, 2.6, 0.6], [3, 2, 0.3], [0.4, 0.8, 3.2]]
  const runs: [THREE.Vector3, THREE.Vector3, number][] = [[vec(0.28, 2.665, 4.135), vec(1.14, 2.665, 4.135), 0.035], [vec(0.225, 2.55, 4.2), vec(0.225, 2.55, 5.25), 0.15]]
  runs.forEach(([a, b, sag]) => range(17).forEach((i) => {
    const p = a.clone().lerp(b, (i + 0.5) / 17).add(vec(0, -Math.abs(Math.sin(((i + 0.5) / 17) * Math.PI * 2)) * sag, 0))
    const from = m.p.length / 3
    m.add(new THREE.OctahedronGeometry(0.012, 0), turn(p.x, p.y, p.z), { c: 0xffffff })
    lamp(m, from, ...(bulbs[i % 4] as Spot))
  }))
  return m.build()
}

function panes() {
  const m = new Mass()
  const levels = [1.5, 1.62, 1.75, 1.95, 2.2, 2.45, 2.67]
  for (const h of [...WINDOWS, ...SCREENS, ...BACKS]) {
    const screen = SCREENS.includes(h)
    const tone = { c: screen ? 0x2b3a40 : 0x34454a, a: screen ? 0.15 : 0.21 }
    const us = grid([h], h.u0, h.u1, 0.2)
    for (let i = 0; i < us.length - 1; i++) {
      const [a, b] = [us[i], us[i + 1]]
      const edge = (u: number) => [h.y0 + corner(h, u), h.y1 - corner(h, u)]
      const [[al, ah], [bl, bh]] = [edge(a), edge(b)]
      const ys = [h.y0, ...levels.filter((y) => y > h.y0 + 0.02 && y < h.y1 - 0.02), h.y1]
      for (let l = 0; l < ys.length - 1; l++) {
        const q = [[a, clamp(ys[l], al, ah)], [a, clamp(ys[l + 1], al, ah)], [b, clamp(ys[l], bl, bh)], [b, clamp(ys[l + 1], bl, bh)]].map(([u, y]) => {
          const [p, n] = skinAt(u, y, -0.022)
          return m.vert(p.x, p.y, p.z, n.x, n.y, n.z, tone)
        })
        m.index.push(q[0], q[1], q[2], q[2], q[1], q[3])
      }
    }
  }
  return m.build()
}

function farside() {
  const m = new Mass()
  const white = { c: 0xffffff }
  for (const [k, h] of [...WINDOWS, ...SCREENS, ...BACKS].entries()) {
    const n = Math.ceil((h.u1 - h.u0) / 0.4)
    const [shift, span] = [noise(k, 5), 0.6 + noise(k, 6) * 0.7]
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((k) => mix(h.u0, h.u1, k / n))
      m.quad(skinAt(b, h.y0, -0.05)[0], skinAt(a, h.y0, -0.05)[0], skinAt(a, h.y1, -0.05)[0], skinAt(b, h.y1, -0.05)[0], white, [shift + (i / n) * span, 0, shift + ((i + 1) / n) * span, 1])
    }
  }
  return m.build()
}

function rime() {
  const m = new Mass()
  const white = { c: 0xffffff }
  WINDOWS.forEach((h, i) => {
    const size = 0.3 + noise(i, 8) * 0.1
    for (const [from, way] of [[h.u0, 1], [h.u1, -1]]) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [k, k + 1].map((j) => from + way * (size * 1.3 * j) / 3)
        const [p, q, r, s] = [skinAt(a, h.y0 + 0.012, -0.03)[0], skinAt(b, h.y0 + 0.012, -0.03)[0], skinAt(b, h.y0 + size, -0.03)[0], skinAt(a, h.y0 + size, -0.03)[0]]
        m.quad(p, q, r, s, white, [k / 3, 0, (k + 1) / 3, 1])
      }
    }
  })
  return m.build()
}

function marks(number: string, ref: '31' | '36', home: boolean, yellow: boolean) {
  const m = new Mass()
  const white = { c: 0xffffff, e: 0.02 }
  const lit = { c: 0xffffff, e: 0.62 }
  const stick = (u: number, y: number, width: number, box: Box, paint: Paint, off = 0.008) => {
    const height = (width * box[3]) / box[2]
    const [u0, v0, u1, v1] = uvOf(box, 1024)
    const n = Math.ceil(width / 0.12)
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((k) => u + width / 2 - (width * k) / n)
      m.quad(skinAt(a, y - height / 2, off)[0], skinAt(b, y - height / 2, off)[0], skinAt(b, y + height / 2, off)[0], skinAt(a, y + height / 2, off)[0], paint, [mix(u0, u1, i / n), v0, mix(u0, u1, (i + 1) / n), v1])
    }
  }
  const fleet = (u: number, y: number, tall: number, digit = DIGIT) => [...number].forEach((d, i) => stick(u + (1 - i) * tall * 0.56, y, tall * 0.667, digit(+d), white, 0.015))
  const [px, py, , ph] = WORDS.plate
  if (yellow) {
    stick(atFront(-0.76), 1.31, 0.68, [px + 8, py + 8, ph * 2 - 16, ph - 16], white, 0.01)
    stick(atRear(-0.66), 1.07, 0.48, [px + 8, py + 8, ph * 2 - 16, ph - 16], white, 0.01)
  }
  fleet(atFront(-0.76), 1.27, 0.25, yellow ? SCARLET : DIGIT)
  stick(atFront(-0.76), 1.425, 0.64, WORDS.depot, white, yellow ? 0.014 : 0.008)
  for (const [side, z] of [[1, -4.5], [-1, -1.45], [-1, 2.0]]) {
    fleet(atSide(side, z), 1.2, 0.19)
    stick(atSide(side, z), 1.347, 0.5, WORDS.depot, white)
  }
  fleet(atRear(-0.66), 1.07, 0.19, yellow ? SCARLET : DIGIT)
  stick(atRear(0.59), 2.8, 0.6, WORDS.keep, white)
  stick(atRear(-0.59), 2.8, 0.6, WORDS.distance, white)
  stick(atRear(0.57), 1.02, 0.8, WORDS.volt, white)
  stick(atSide(-1, 4.36), 1.45, 0.17, WORDS.entry, white)
  stick(atSide(-1, -0.45), 1.45, 0.19, WORDS.exit, white)
  stick(atSide(-1, -3.73), 1.45, 0.19, WORDS.exit, white)
  const index = (ref === '31' ? 0 : 2) + (home ? 0 : 1)
  card(m, turn(0, 2.865, skinAt(atFront(0), 2.73)[0].z + 0.015), 0.96, BOARDS(index), [1024, 1024], lit)
  const small = SMALL(ref === '31' ? 0 : 1)
  const rear = skinAt(atRear(0), 2.82)[0].z - 0.069
  card(m, turn(0, 2.82, rear, 0, Math.PI), 0.2, small, [1024, 1024], lit)
  for (const [z, facing] of [[1.45, -1]]) {
    const [p] = skinAt(atSide(facing, z), 2.45, -0.012)
    card(m, turn(p.x, p.y, p.z, 0, (facing * Math.PI) / 2), 0.56, BOARDS(index), [1024, 1024], lit)
  }
  const [p] = skinAt(atFront(-0.85), 1.625, -0.04)
  card(m, turn(p.x, p.y, p.z), 0.18, small, [1024, 1024], { c: 0xffffff, e: 0.3 })
  return m.build()
}

function lamps() {
  const m = new Mass()
  const glow = (from: number, rgb: number[]) => {
    for (let i = from; i < m.p.length / 3; i++) m.c.splice(i * 4, 3, ...rgb)
  }
  const at = (u: number, y: number, off: number, g: THREE.BufferGeometry, rgb: number[]) => {
    const [p, n] = skinAt(u, y, off)
    const from = m.p.length / 3
    m.add(g, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), n), vec(1, 1, 1)), { c: 0xffffff })
    glow(from, rgb)
  }
  const dome = new THREE.SphereGeometry(0.108, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.34)
  const bulb = new THREE.CircleGeometry(0.04, 16)
  for (const h of NICHES) {
    const u = (h.u0 + h.u1) / 2
    const centre = skinAt(u, 0.92, -0.012)[0]
    const from = m.p.length / 3
    at(u, 0.92, -0.012, dome, [1, 0.82, 0.55])
    for (let i = from; i < m.p.length / 3; i++) {
      const reach = Math.hypot(m.p[i * 3] - centre.x, m.p[i * 3 + 1] - centre.y) / 0.108
      const flute = (0.45 + 0.75 * (1 - reach)) * (0.82 + 0.18 * Math.cos(m.p[i * 3] * 210))
      for (let k = 0; k < 3; k++) m.c[i * 4 + k] *= flute
    }
    at(u, 0.92, 0.027, bulb, [3.4, 2.8, 1.8])
  }
  for (const s of [-0.86, 0.86]) at(atFront(s), 2.82, 0.045, new THREE.PlaneGeometry(0.07, 0.025), [2.2, 1.3, 0.3])
  const stop = m.p.length / 3
  for (const s of [-1.06, 1.06]) at(atRear(s), 1.05, 0.047, new THREE.PlaneGeometry(0.07, 0.095), [0.9, 0.03, 0.02])
  for (const s of [-0.99, 0.99]) at(atRear(s), 2.79, 0.047, new THREE.PlaneGeometry(0.1, 0.035), [1.6, 0.05, 0.03])
  return { geometry: m.build(), stop, until: stop + 8 }
}

export function ziuFleet() {
  const solid = solidMaterial()
  const glass = glassMaterial()
  const letters = lettering()
  const notes = papers()
  const floorMap = lino()
  floorMap.texture.wrapS = floorMap.texture.wrapT = THREE.RepeatWrapping
  const ice = frost()
  const dusk = evening()
  dusk.texture.wrapS = THREE.RepeatWrapping
  const red = ticker()
  const painted = marksMaterial(letters.texture)
  const bright = new THREE.MeshBasicMaterial({ vertexColors: true })
  const lit = (map: THREE.Texture, roughness: number) => {
    const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness })
    material.defines!.CLEAN = ''
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = skin.w;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * vec3(1.0, 0.9, 0.73);')
    }
    material.customProgramCacheKey = () => 'ziu-lit'
    return material
  }
  const boards = lit(floorMap.texture, 0.55)
  const posted = lit(notes.texture, 0.6)
  const frosted = new THREE.MeshStandardMaterial({ color: 0xc8d6e6, alphaMap: ice.texture, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x8a96a6, emissiveIntensity: 0.6 })
  frosted.defines!.CLEAN = ''
  const beyond = new THREE.MeshBasicMaterial({ map: dusk.texture, color: 0xb8a890 })
  const led = new THREE.MeshBasicMaterial({ map: red.texture, color: new THREE.Color(3.4, 3.4, 3.4) })

  const shells = new Map<Livery, { body: THREE.BufferGeometry[]; leaves: Leaf[]; mast: THREE.BufferGeometry }>()
  const wheels = [wheel(1, false), wheel(-1, false), wheel(1, true), wheel(-1, true)]
  const inside = cockpit()
  const wheelShape = helm()
  const floor = floorboards()
  const signs = notices()
  const shine = glows()
  const windows = panes()
  const frostGeometry = rime()
  const distant = farside()
  const lights = lamps()
  const led3d = new THREE.PlaneGeometry(0.78, 0.0975)
  const blank = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.5 })
  blank.defines!.CLEAN = ''
  const casing = new RoundedBoxGeometry(0.84, 0.15, 0.05, 1, 0.015)
  const rope = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.8, side: THREE.DoubleSide })
  rope.defines!.CLEAN = ''

  return (number: string, ref: '31' | '36', seed: number): Ziu => {
    const livery = LIVERIES[[0, 1, 0, 2, 1][((seed % 5) + 5) % 5]]
    if (!shells.has(livery)) shells.set(livery, { body: coachwork(livery), leaves: leaves(livery), mast: mast(livery) })
    const shared = shells.get(livery)!
    const group = new THREE.Group()
    const cabin = new THREE.Group()
    group.add(cabin)
    const put = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = group, shadow = false) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }
    const coach = put(shared.body[0], solid, group, true)

    const join = (parts: THREE.BufferGeometry[]) => {
      const out = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', 'color', 'skin', 'uv']) {
        const size = parts[0].attributes[name].itemSize
        const array = new Float32Array(parts.reduce((sum, g) => sum + g.attributes[name].array.length, 0))
        parts.reduce((at, g) => (array.set(g.attributes[name].array, at), at + g.attributes[name].array.length), 0)
        out.setAttribute(name, new THREE.BufferAttribute(array, size))
      }
      const index: number[] = []
      let base = 0
      for (const g of parts) {
        for (let i = 0; i < g.index!.count; i++) index.push(base + g.index!.getX(i))
        base += g.attributes.position.count
      }
      out.setIndex(index)
      return out
    }
    const doors = join(shared.leaves.map((leaf) => leaf.solid))
    const doorGlass = join(shared.leaves.map((leaf) => leaf.glass))
    for (const g of [doors, doorGlass]) {
      g.boundingSphere = new THREE.Sphere(vec(-1.1, 1.5, 0), 6)
      for (const name of ['position', 'normal']) (g.attributes[name] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
    }
    put(doors, solid, group, true)
    put(doorGlass, glass)
    const swing = (k: number) => {
      for (const [target, key] of [[doors, 'solid'], [doorGlass, 'glass']] as const) {
        const position = target.attributes.position.array as Float32Array
        const normal = target.attributes.normal.array as Float32Array
        let at = 0
        for (const leaf of shared.leaves) {
          const angle = k * 1.45
          const way = leaf.way
          const dx = Math.sin(angle) * (leaf.second ? -1 : 1)
          const dz = Math.cos(angle) * way
          const nx = -way * dz
          const nz = way * dx
          const hx = -1.185 + (leaf.second ? Math.sin(angle) * leaf.wide : 0)
          const hz = leaf.jamb + (leaf.second ? way * Math.cos(angle) * leaf.wide : 0)
          const from = leaf[key].attributes.position.array
          const facing = leaf[key].attributes.normal.array
          for (let i = 0; i < from.length; i += 3) {
            position[at] = hx + dx * from[i] + nx * from[i + 2]
            position[at + 1] = from[i + 1]
            position[at + 2] = hz + dz * from[i] + nz * from[i + 2]
            normal[at] = dx * facing[i] + nx * facing[i + 2]
            normal[at + 1] = facing[i + 1]
            normal[at + 2] = dz * facing[i] + nz * facing[i + 2]
            at += 3
          }
        }
        target.attributes.position.needsUpdate = true
        target.attributes.normal.needsUpdate = true
      }
    }
    let opened = 0
    swing(0)

    put(windows, glass)
    const glowing = lights.geometry.clone()
    ;(glowing.attributes.color as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
    put(glowing, bright)
    const signsOut = marks(number, ref, true, livery === LIVERIES[2])
    const signsBack = marks(number, ref, false, livery === LIVERIES[2])
    const lettered = put(signsOut, painted)
    const far = put(distant, beyond)
    far.visible = false
    far.onBeforeRender = () => { beyond.color.setHex(0xb8a890).multiplyScalar(0.25 + 0.75 * night.value) }

    const rolling = [[1.045, FRONT, 0], [-1.045, FRONT, 1], [0.92, REAR, 2], [-0.92, REAR, 3]].map(([x, z, i]) => {
      const mesh = put(wheels[i], solid, group, true)
      mesh.position.set(x, WHEEL, z)
      return mesh
    })

    const tilt = Math.asin((ZIU.wire - ROOT.y) / REACH)
    const poles = [-0.3, 0.3].map((x) => {
      const pole = new THREE.Group()
      pole.position.set(ROOT.x + x, ROOT.y, ROOT.z)
      pole.rotation.set(-tilt, Math.PI, 0, 'YXZ')
      put(shared.mast, solid, pole, true)
      group.add(pole)
      return pole
    })

    const [STEPS, ROUND] = [10, 4]
    const cord = new THREE.BufferGeometry()
    cord.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * (STEPS + 1) * ROUND * 3), 3).setUsage(THREE.DynamicDrawUsage))
    cord.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(2 * (STEPS + 1) * ROUND * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    cord.setIndex([0, 1].flatMap((r) => range(STEPS).flatMap((i) => range(ROUND).flatMap((k) => {
      const at = (j: number, n: number) => r * (STEPS + 1) * ROUND + j * ROUND + (n % ROUND)
      return [at(i, k), at(i, k + 1), at(i + 1, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]
    }))))
    const ropes = put(cord, rope)
    ropes.frustumCulled = false
    const [tip, hook, point] = [vec(0, 0, 0), vec(0, 0, 0), vec(0, 0, 0)]
    const hang = () => {
      const array = cord.attributes.position.array as Float32Array
      let at = 0
      poles.forEach((pole, r) => {
        tip.set(0, -0.05, 4.7).multiply(pole.scale).applyQuaternion(pole.quaternion).add(pole.position)
        hook.set(r ? 0.62 : -0.62, 1.5, -END - 0.08)
        for (let i = 0; i <= STEPS; i++) {
          const t = i / STEPS
          point.copy(tip).lerp(hook, t)
          point.y -= Math.sin(t * Math.PI) * 0.22
          point.z -= Math.sin(t * Math.PI) * 0.1
          for (let k = 0; k < ROUND; k++) {
            const a = (k / ROUND) * Math.PI * 2
            array[at++] = point.x + Math.cos(a) * 0.009
            array[at++] = point.y
            array[at++] = point.z + Math.sin(a) * 0.009
          }
        }
      })
      cord.attributes.position.needsUpdate = true
    }
    hang()
    ropes.onBeforeRender = hang

    put(inside, solid, cabin)
    const column = new THREE.Group()
    column.applyMatrix4(HELM)
    const steering = new THREE.Group()
    put(wheelShape, solid, steering)
    column.add(steering)
    cabin.add(column)
    put(floor, boards, cabin)
    put(signs, posted, cabin)
    put(shine, bright, cabin)
    put(frostGeometry, frosted, cabin)
    const ticking = put(led3d, led, cabin)
    ticking.position.set(0.72, 2.76, 4.14)
    ticking.rotation.y = Math.PI
    const frame = put(casing, blank, cabin)
    frame.position.set(0.72, 2.76, 4.168)

    let braking = false
    const brake = (on: boolean) => {
      if (on === braking) return
      braking = on
      const color = glowing.attributes.color.array as Float32Array
      for (let i = lights.stop; i < lights.until; i++) color.set(on ? [6, 0.25, 0.12] : [0.9, 0.03, 0.02], i * 4)
      glowing.attributes.color.needsUpdate = true
    }
    return {
      group, cabin, wheels: rolling, poles, helm: steering,
      open(k) {
        if (Math.abs(k - opened) < 1e-3) return
        opened = k
        swing(k)
      },
      brake,
      route(home) {
        lettered.geometry = home ? signsOut : signsBack
        far.visible = !cabin.visible
        coach.geometry = shared.body[cabin.visible ? 0 : 1]
      },
    }
  }
}
