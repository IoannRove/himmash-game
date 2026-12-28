import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { night } from './looks'

type Spot = [number, number, number]
type Place = { at: Spot; turn: number }

const [HALF, WHEEL, FLOOR, CEIL, BOTTOM, TOP, INSET] = [1.25, 0.35, 0.9, 2.95, 0.34, 3.05, 0.06]
const [SILL, HEAD, BELT, TUCK, LENGTH] = [1.6, 2.53, 0.7, 5.6, 6.95]
const BOGIES: [number, number] = [3.2, -3.2]
const DOORS: [number, number][] = [[4.5, 5.72], [0.08, 1.4], [-5.72, -4.5]]
const LEFT: [number, number][] = [[4.2, 5.72], [2.57, 4.09], [0.94, 2.46], [-0.69, 0.83], [-2.32, -0.8], [-3.95, -2.43], [-5.58, -4.06]]
const RIGHT: [number, number][] = [[2.96, 4.38], [1.52, 2.88], [-1.44, -0.05], [-2.9, -1.52], [-4.38, -2.98]]
const LAMPS_Z = [-5.7, -4.3, -2.9, -1.5, -0.1, 1.3, 2.7, 4.1]
const [WALL, WELL, MAST, PIVOT] = [5.2, -0.74, 3.1, 3.4]

const DOUBLES = [4.28, 3.5, 2.72, 1.94, -0.62, -1.4, -2.18, -2.96, -3.74, -4.52]
const SINGLES = [3.62, 2.86, 2.1, -0.72, -1.48, -2.24, -3.0, -3.76]
const TAIL = [-0.64, -0.21, 0.22, 0.65]
const POSTS: [number, number][] = [[-0.7, 4.42], [-0.7, 1.49], [-0.7, -0.02], [-0.7, -4.41], [-0.7, -5.82], [0.27, 3.16], [0.27, 1.5], [0.27, -0.24], [0.27, -1.82], [0.27, -3.38], [0.27, -4.92]]

export const TATRA: {
  half: number; nose: number; tail: number
  floor: number; ceiling: number; wire: number
  bogies: [number, number]
  wheel: number
  coupling: number
  doors: [number, number][]
  walk: [number, number, number, number]
  aisle: number
  blocks: [number, number, number, number][]
  seats: Place[]
  driver: Place
  helm: { at: Spot; lean: number; size: number }
  eye: Spot
  conductor: Place
  hitch: [number, number]
} = {
  half: HALF, nose: 7.05, tail: 7.05,
  floor: FLOOR, ceiling: CEIL, wire: 5.6,
  bogies: BOGIES,
  wheel: WHEEL,
  coupling: 15,
  doors: DOORS,
  walk: [-1.13, -5.78, 1.13, 5.06],
  aisle: -0.22,
  blocks: [
    ...DOUBLES.map((z): [number, number, number, number] => [0.32, z - 0.3, 1.2, z + 0.24]),
    ...SINGLES.map((z): [number, number, number, number] => [-1.2, z - 0.3, -0.72, z + 0.24]),
    [0.5, 0.5, 1.2, 1.02],
    [-0.9, -6.6, 0.9, -5.86],
    ...POSTS.map(([x, z]): [number, number, number, number] => [x - 0.03, z - 0.03, x + 0.03, z + 0.03]),
  ],
  seats: [
    ...DOUBLES.flatMap((z) => [0.53, 0.96].map((x): Place => ({ at: [x, 1.36, z], turn: 0 }))),
    ...SINGLES.map((z): Place => ({ at: [-0.95, 1.36, z], turn: 0 })),
    ...TAIL.map((x): Place => ({ at: [x, 1.36, -6.12], turn: 0 })),
  ],
  driver: { at: [0.3, 1.4, 5.66], turn: 0 },
  helm: { at: [0.3, 1.6, 6.1], lean: -0.2, size: 0.24 },
  eye: [0.3, 2.14, 5.76],
  conductor: { at: [0.76, 1.36, 0.76], turn: -Math.PI / 2 },
  hitch: [0.5, 7.5],
}

export type Tatra = {
  group: THREE.Group
  cabin: THREE.Group
  bogies: THREE.Group[]
  axles: THREE.Group[]
  open: (doors: number) => void
  brake: (on: boolean) => void
  blink: (side: -1 | 0 | 1, on: boolean) => void
  beam: (on: boolean) => void
  route: (text: string) => void
  panto: (height: number) => void
  dials: (speed: number, amps: number) => void
  pedals: (go: number, stop: number) => void
}

type Paint = { c: number; r?: number; m?: number; d?: number; e?: number; a?: number }
type Hole = { u0: number; u1: number; y0: number; y1: number; r: number; cut?: boolean }

const clamp = THREE.MathUtils.clamp
const mix = THREE.MathUtils.lerp
const step = THREE.MathUtils.smoothstep
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const turn = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(vec(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), vec(1, 1, 1))
const noise = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}

const bake = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
  let sum = 0
  for (const lz of LAMPS_Z) {
    const [dx, dy, dz] = [-x, 2.84 - y, lz - z]
    const d2 = dx * dx + dy * dy + dz * dz
    const facing = Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.sqrt(d2 + 1e-6))
    sum += (0.3 + 0.7 * facing) / (0.6 + d2 * d2 * 0.55)
  }
  const low = 0.34 + 0.66 * step(y, FLOOR - 0.05, 1.95)
  const wall = 1 - 0.2 * step(Math.abs(x), 0.95, 1.2) * (y < 1.6 ? 1 : 0)
  return clamp(0.05 + sum * 0.36, 0, 0.66) * low * wall * (z > WALL ? 0.32 : 1)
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


  prism(outline: [number, number][], y0: number, y1: number, paint: Paint) {
    const area = outline.reduce((sum, [x, z], i) => sum + x * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * z, 0)
    const points = area > 0 ? [...outline].reverse() : outline
    const [top, base] = [y1, y0].map((y) => points.map(([x, z]) => vec(x, y, z)))
    points.forEach((_, i) => {
      const j = (i + 1) % points.length
      this.quad(base[i], base[j], top[j], top[i], paint)
    })
    for (let i = 1; i < points.length - 1; i++) {
      this.quad(top[0], top[i], top[i + 1], top[i + 1], paint)
      this.quad(base[0], base[i + 1], base[i], base[i], paint)
    }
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

const curve = (table: [number, number][]) => (y: number) => {
  const last = table.length - 1
  let i = 0
  while (i < last - 1 && y > table[i + 1][0]) i++
  const [[a, p], [b, q]] = [table[i], table[i + 1]]
  const slope = (k: number) => {
    const [l, r] = [table[Math.max(0, k - 1)], table[Math.min(last, k + 1)]]
    return (r[1] - l[1]) / (r[0] - l[0])
  }
  const t = clamp((y - a) / (b - a), 0, 1)
  const [t2, t3] = [t * t, t * t * t]
  return (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * (b - a) * slope(i) + (3 * t2 - 2 * t3) * q + (t3 - t2) * (b - a) * slope(i + 1)
}
const side = curve([[0.3, 1.215], [0.7, 1.246], [1.1, 1.25], [1.6, 1.247], [2.1, 1.23], [2.6, 1.205]])
const halfAt = (y: number) => (y < 2.6 ? side(y) : 1.205 * Math.sqrt(Math.max(0, 1 - ((Math.min(y, TOP) - 2.6) / (TOP - 2.6)) ** 2.5)))
const lean = [
  curve([[0.3, 0.1], [0.55, 0.03], [0.75, 0], [1.1, 0.005], [1.45, 0.045], [1.75, 0.105], [2.2, 0.205], [2.6, 0.3], [2.8, 0.37], [2.93, 0.47], [3.0, 0.6], [3.035, 0.75], [TOP, 1.05]]),
  curve([[0.3, 0.08], [0.55, 0.03], [0.75, 0], [1.1, 0.003], [1.45, 0.03], [1.75, 0.07], [2.2, 0.14], [2.6, 0.22], [2.8, 0.3], [2.93, 0.41], [3.0, 0.55], [3.035, 0.7], [TOP, 1.0]]),
]

const [RING, STEP] = (() => {
  const quarter = (power: number) => {
    const points = range(115).map((i) => [0, i * 0.05]).filter(([, z]) => z < TUCK)
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * (Math.PI / 2)
      points.push([Math.cos(a) ** (2 / power), TUCK + (LENGTH - TUCK) * Math.sin(a) ** (2 / power)])
    }
    return points.map(([k, z]) => [(HALF - 0.13 * Math.max(0, (z - 3.7) / 1.9) ** 1.7) * (z < TUCK ? 1 : k), z])
  }
  const [front, rear] = [quarter(2.75), quarter(2.9)]
  const path = [
    ...rear.map(([x, z]) => [-x, -z]),
    ...[...rear].reverse().slice(1).map(([x, z]) => [x, -z]),
    ...front.slice(1),
    ...[...front].reverse().slice(1).map(([x, z]) => [-x, z]),
  ]
  const out: [number, number][] = [[path[0][0], path[0][1]]]
  const total = path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0)
  const gap = total / Math.round(total * 100)
  let left = gap
  for (let i = 1; i < path.length; i++) {
    const [[ax, az], [bx, bz]] = [path[i - 1], path[i]]
    const size = Math.hypot(bx - ax, bz - az)
    let at = left
    for (; at <= size; at += gap) out.push([mix(ax, bx, at / size), mix(az, bz, at / size)])
    left = at - size
  }
  if (out.length <= Math.round(total * 100)) out.push([path[path.length - 1][0], path[path.length - 1][1]])
  return [out, gap] as const
})()
const AROUND = (RING.length - 1) * STEP
const BACK = RING.reduce((best, p, i) => (p[1] < RING[best][1] ? i : best), 0)
const FORE = RING.reduce((best, p, i) => (p[1] > RING[best][1] ? i : best), 0)

const ring = (u: number) => {
  const t = clamp(u / STEP, 0, RING.length - 1.001)
  const [i, k] = [Math.floor(t), t % 1]
  return [mix(RING[i][0], RING[i + 1][0], k), mix(RING[i][1], RING[i + 1][1], k)]
}
const plan = (u: number, y: number) => {
  const [x, z] = ring(u)
  return [(x * halfAt(y)) / HALF, z - Math.sign(z) * lean[z > 0 ? 0 : 1](y) * clamp((Math.abs(z) - 5.1) / 1.85, 0, 1) ** 1.4]
}
const skinAt = (u: number, y: number, off = 0): [THREE.Vector3, THREE.Vector3] => {
  const h = clamp(y, BOTTOM - 0.02, TOP)
  const [x, z] = plan(u, h)
  const [ax, az] = plan(Math.max(0, u - 0.02), h)
  const [bx, bz] = plan(Math.min(AROUND, u + 0.02), h)
  const [cx, cz] = plan(u, h - 0.002)
  const [dx, dz] = plan(u, Math.min(TOP, h + 0.002))
  const normal = vec(dx - cx, Math.min(TOP, h + 0.002) - h + 0.002, dz - cz).cross(vec(bx - ax, 0, bz - az)).normalize()
  if (y > TOP - 0.004) normal.set(0, 1, 0)
  return [vec(x, y, z).addScaledVector(normal, off), normal]
}

const seek = (from: number, to: number, axis: number, value: number) => {
  const up = RING[to][axis] > RING[from][axis]
  let [a, b] = [from, to]
  while (b - a > 1) {
    const middle = (a + b) >> 1
    if (RING[middle][axis] < value === up) a = middle
    else b = middle
  }
  return (a + clamp((value - RING[a][axis]) / (RING[b][axis] - RING[a][axis]), 0, 1)) * STEP
}
const atSide = (way: number, z: number) => (way > 0 ? seek(BACK, FORE, 1, z) : z < 0 ? seek(0, BACK, 1, z) : seek(FORE, RING.length - 1, 1, z))
const atFront = (x: number) => seek(FORE - 130, FORE + 130, 0, x)
const atRear = (x: number) => seek(BACK - 130, BACK + 130, 0, x)

const corner = (h: Hole, u: number) => {
  const d = Math.min(u - h.u0, h.u1 - u)
  return d >= h.r ? 0 : h.r - Math.sqrt(Math.max(0, h.r * h.r - (h.r - Math.max(0, d)) ** 2))
}
const low = (h: Hole, u: number) => (h.cut ? -9 : h.y0 + (h.y0 < 0 ? 0 : corner(h, u)))
const high = (h: Hole, u: number) => (h.cut ? mix(BOTTOM, h.y1, step(Math.min(u - h.u0, h.u1 - u), 0, h.r)) : h.y1 - corner(h, u))
const marksOf = (h: Hole) => (h.cut ? [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1] : [0, 0.08, 0.35, 1]).flatMap((k) => [h.u0 + h.r * k, h.u1 - h.r * k])
const hole = (u0: number, u1: number, y0: number, y1: number, r = 0.1): Hole => ({ u0: Math.min(u0, u1), u1: Math.max(u0, u1), y0, y1, r })

const WINDOWS = [
  ...LEFT.map(([a, b]) => hole(atSide(1, a), atSide(1, b), SILL, HEAD)),
  ...RIGHT.map(([a, b]) => hole(atSide(-1, a), atSide(-1, b), SILL, HEAD)),
]
const SCREEN = hole(atSide(1, 5.87), atSide(-1, 5.87), 1.64, 2.6, 0.17)
const BACKS = [hole(atRear(-0.6), atRear(0.6), 1.62, 2.56, 0.13), hole(atRear(0.72), atSide(1, -5.84), 1.62, 2.54, 0.12), hole(atSide(-1, -5.87), atRear(-0.72), 1.62, 2.54, 0.12)]
const PANES = [...WINDOWS, SCREEN, ...BACKS]
const DOORWAYS = DOORS.map(([a, b]) => hole(atSide(-1, a), atSide(-1, b), -9, 2.56, 0.05))
const cutout = (u0: number, u1: number, y1: number, r: number) => ({ ...hole(u0, u1, -9, y1, r), cut: true })
const WELLS = [
  ...[[1.76, 4.64], [-4.64, -1.76]].map(([a, b]) => cutout(atSide(1, a), atSide(1, b), 0.655, 0.2)),
  ...[[1.76, 4.45], [-4.45, -1.76]].map(([a, b]) => cutout(atSide(-1, a), atSide(-1, b), 0.655, 0.2)),
]
const MOUTHS = [cutout(atFront(0.66), atFront(-0.66), 0.655, 0.05), cutout(atRear(-0.66), atRear(0.66), 0.655, 0.05)]
const CUTS = [...PANES, ...DOORWAYS, ...WELLS, ...MOUTHS]

const grid = (holes: Hole[], u0: number, u1: number, gap: number) => {
  const list = [u0, u1, ...holes.flatMap(marksOf)]
  for (let u = u0; u < u1; u += Math.abs(ring(u)[1]) > 5.7 ? Math.min(gap, 0.11) : Math.abs(ring(u)[1]) > 3.9 ? Math.min(gap, 0.26) : gap) list.push(u)
  return list.filter((u) => u >= u0 - 1e-6 && u <= u1 + 1e-6).sort((a, b) => a - b).filter((u, i, all) => !i || u - all[i - 1] > 1e-4)
}

const patch = (mass: Mass, us: number[], rows: (u: number) => number[], holes: Hole[], off: number | ((u: number, y: number) => number), inward: boolean, paint: (row: number, u: number) => Paint, uv?: (u: number, y: number) => [number, number]) => {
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
    const [la, lb] = [rows(a), rows(b)]
    const middle = (a + b) / 2
    const active = holes.filter((h) => h.u0 < middle && h.u1 > middle).sort((p, q) => low(p, middle) - low(q, middle))
    let under: [number, number] = [la[0], lb[0]]
    for (const h of [...active, null]) {
      const over: [number, number] = h ? [low(h, a), low(h, b)] : [la[la.length - 1], lb[lb.length - 1]]
      for (let l = 0; l < la.length - 1; l++) {
        const [al, ah] = [la[l], la[l + 1]].map((y) => clamp(y, under[0], Math.max(under[0], over[0])))
        const [bl, bh] = [lb[l], lb[l + 1]].map((y) => clamp(y, under[1], Math.max(under[1], over[1])))
        if (ah - al < 1e-4 && bh - bl < 1e-4) continue
        const tone = paint(l, middle)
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
  const arc = (cu: number, cy: number, from: number) => range(7).forEach((i) => points.push([cu + r * Math.cos(from + (i / 6) * (Math.PI / 2)), cy + r * Math.sin(from + (i / 6) * (Math.PI / 2))]))
  const run = (a: [number, number], b: [number, number]) => {
    const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / (Math.abs(ring(h.u0)[1]) > 5.7 ? 0.1 : 0.3))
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
    mass.quad(skinAt(v, w, from)[0], skinAt(u, y, from)[0], skinAt(u, y, to)[0], skinAt(v, w, to)[0], paint)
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
const upright = (mass: Mass, u: number, y0: number, y1: number, radius: number, off: number, paint: Paint) => mass.tube(range(6).map((i) => skinAt(u, mix(y0, y1, i / 5), off)[0]), radius, paint, 3)
const sweep = (mass: Mass, us: number[], profile: [number, number][], paint: Paint, inward = false) => {
  for (let s = 0; s < us.length - 1; s++) for (let k = 0; k < profile.length - 1; k++) {
    const [[y0, o0], [y1, o1]] = [profile[k], profile[k + 1]]
    const [a, b, c, d] = [skinAt(us[s], y0, o0)[0], skinAt(us[s + 1], y0, o0)[0], skinAt(us[s + 1], y1, o1)[0], skinAt(us[s], y1, o1)[0]]
    if (inward) mass.quad(a, b, c, d, paint)
    else mass.quad(b, a, d, c, paint)
  }
}
const face = (u: number, y: number, off: number) => {
  const [p, n] = skinAt(u, y, off)
  const right = vec(0, 1, 0).cross(n).normalize()
  return new THREE.Matrix4().makeBasis(right, n.clone().cross(right), n).setPosition(p)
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

const card = (m: Mass, place: THREE.Matrix4, width: number, box: Box, size: [number, number], paint: Paint) => {
  const [, , w, h] = box
  const height = (width * h) / w
  const p = (x: number, y: number) => vec(x, y, 0).applyMatrix4(place)
  const uv = [box[0] / size[0], 1 - (box[1] + h) / size[1], (box[0] + w) / size[0], 1 - box[1] / size[1]]
  m.quad(p(-width / 2, -height / 2), p(width / 2, -height / 2), p(width / 2, height / 2), p(-width / 2, height / 2), paint, uv)
}

const DIGIT = (d: number): Box => [d * 100, 0, 100, 150]
const HEAVY = (d: number): Box => [1000 + d * 100, 0, 100, 150]
const WORDS: Record<string, Box> = { depot: [0, 160, 900, 64], keep: [900, 160, 900, 64], volt: [0, 232, 760, 56], entry: [780, 232, 260, 56], exit: [1060, 232, 260, 56], order: [1340, 232, 130, 130], stop: [1480, 232, 260, 130], round: [0, 384, 640, 640], band: [660, 384, 1388, 300], panel: [660, 700, 1388, 324] }

function khokhloma(g: CanvasRenderingContext2D, [x, y, w, h]: Box, seed: number, flowers: number) {
  g.fillStyle = '#140b08'
  g.fillRect(x, y, w, h)
  g.lineCap = 'round'
  const at = (i: number, k: number) => x + noise(i, k + seed) * w
  const up = (i: number, k: number) => y + noise(i, k + seed) * h
  const leaf = (px: number, py: number, angle: number, size: number, tone: string) => {
    g.save()
    g.translate(px, py)
    g.rotate(angle)
    g.fillStyle = tone
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(size * 0.5, -size * 0.42, size, 0)
    g.quadraticCurveTo(size * 0.5, size * 0.42, 0, 0)
    g.fill()
    g.strokeStyle = '#7a4a10'
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(size * 0.85, 0)
    g.stroke()
    g.restore()
  }
  for (let i = 0; i < (w * h) / 5200; i++) {
    const [px, py, r, a] = [at(i, 1), up(i, 2), 16 + noise(i, seed) * 26, noise(i, 4 + seed) * 6.28]
    g.strokeStyle = i % 3 ? '#e0a326' : '#b9791a'
    g.lineWidth = 4
    g.beginPath()
    for (let k = 0; k <= 22; k++) {
      const t = k / 22
      const [qx, qy] = [px + Math.cos(a + t * 5.4) * r * (1 - t * 0.75), py + Math.sin(a + t * 5.4) * r * (1 - t * 0.75)]
      if (k) g.lineTo(qx, qy)
      else g.moveTo(qx, qy)
    }
    g.stroke()
    for (let k = 0; k < 4; k++) leaf(px + Math.cos(a + k) * r, py + Math.sin(a + k) * r, a + k * 1.3, 20 + noise(i, k) * 16, ['#e2a828', '#c8261a', '#5d7a22', '#efc04a'][(i + k) % 4])
  }
  for (let i = 0; i < (w * h) / 6400; i++) {
    const [px, py] = [at(i, 11), up(i, 12)]
    for (let k = 0; k < 5; k++) {
      const [bx, by, r] = [px + Math.cos(k * 1.26) * 13, py + Math.sin(k * 1.26) * 13, 8.5]
      g.fillStyle = '#c21d14'
      g.beginPath()
      g.arc(bx, by, r, 0, 6.3)
      g.fill()
      g.fillStyle = '#ffb27a'
      g.beginPath()
      g.arc(bx - 3, by - 3, 2.2, 0, 6.3)
      g.fill()
    }
  }
  for (let i = 0; i < flowers; i++) {
    const [px, py, r] = [x + ((i + 0.5) / flowers) * w, y + h * (0.5 + (i % 2 ? 0.16 : -0.14)), h * 0.24]
    for (const [k, tone] of [[1, '#d9291c'], [0.68, '#f0b32e'], [0.5, '#a5150f']] as const) for (let p = 0; p < 9; p++) {
      const a = (p / 9) * Math.PI * 2 + k
      g.fillStyle = tone
      g.strokeStyle = '#f3c65a'
      g.lineWidth = k === 1 ? 3 : 0.01
      g.beginPath()
      g.ellipse(px + Math.cos(a) * r * k * 0.66, py + Math.sin(a) * r * k * 0.66, r * k * 0.42, r * k * 0.27, a, 0, 6.3)
      g.fill()
      g.stroke()
    }
    g.fillStyle = '#f6cf62'
    g.beginPath()
    g.arc(px, py, r * 0.2, 0, 6.3)
    g.fill()
  }
}

function lettering() {
  const out = sheet(2048, 1024)
  const g = out.g
  for (let d = 0; d < 10; d++) {
    write(g, String(d), d * 100 + 50, 82, 158, 84, '#fff', '"Oswald", "Arial Narrow", sans-serif', 400)
    write(g, String(d), 1000 + d * 100 + 50, 82, 160, 88, '#fff', 'Arial, sans-serif', 700)
  }
  const plain = (name: string, text: string, size: number, color = '#fff') => {
    const [x, y, w, h] = WORDS[name]
    write(g, text, x + w / 2, y + h / 2 + 2, size, w - 10, color, 'Arial, sans-serif', 700)
  }
  plain('depot', 'ЕМУП ГОРТРАНС · ЮЖНОЕ ДЕПО', 54)
  plain('keep', 'НЕ УВЕРЕН — НЕ ОБГОНЯЙ!', 60)
  plain('entry', 'ВХОД', 50)
  plain('exit', 'ВЫХОД', 50)
  for (const [name, back, tone, text, size] of [['volt', '#e8e6df', '#b02318', 'ВЫСОКОЕ НАПРЯЖЕНИЕ — ОСТОРОЖНО!', 34], ['order', '#f4f2ea', '#181a1c', '2', 110], ['stop', '#f0c51e', '#181a1c', 'НЕ СТОЙ НА ПУТИ', 34]] as const) {
    const [x, y, w, h] = WORDS[name]
    g.fillStyle = back
    g.fillRect(x, y, w, h)
    g.strokeStyle = tone
    g.lineWidth = 4
    g.strokeRect(x + 5, y + 5, w - 10, h - 10)
    write(g, text, x + w / 2, y + h / 2 + 4, size, w - 24, tone, 'Arial, sans-serif', 700)
  }
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 900; i++) g.fillRect(noise(i, 1) * 2048, noise(i, 2) * 226, 1 + noise(i, 3) * 4, 1 + noise(i, 4) * 3)
  g.globalCompositeOperation = 'source-over'
  const [rx, ry, rw] = WORDS.round
  g.save()
  g.beginPath()
  g.arc(rx + rw / 2, ry + rw / 2, rw / 2 - 12, 0, 6.3)
  g.clip()
  khokhloma(g, WORDS.round, 3, 0)
  for (const [fx, fy, r] of [[0.3, 0.28, 0.2], [0.72, 0.3, 0.17], [0.24, 0.72, 0.18], [0.7, 0.74, 0.2]]) for (const [k, tone] of [[1, '#d9291c'], [0.66, '#f0b32e'], [0.46, '#a5150f']] as const) for (let p = 0; p < 9; p++) {
    const a = (p / 9) * Math.PI * 2 + k
    g.fillStyle = tone
    g.strokeStyle = '#f3c65a'
    g.lineWidth = 2
    g.beginPath()
    g.ellipse(rx + (fx + Math.cos(a) * r * k * 0.62) * rw, ry + (fy + Math.sin(a) * r * k * 0.62) * rw, r * k * 0.42 * rw, r * k * 0.27 * rw, a, 0, 6.3)
    g.fill()
    g.stroke()
  }
  g.restore()
  g.strokeStyle = '#e8b23a'
  g.lineWidth = 10
  g.beginPath()
  g.arc(rx + rw / 2, ry + rw / 2, rw / 2 - 12, 0, 6.3)
  g.stroke()
  for (const [name, flowers] of [['band', 5], ['panel', 6]] as const) {
    g.save()
    g.beginPath()
    g.rect(...WORDS[name])
    g.clip()
    khokhloma(g, WORDS[name], flowers, flowers)
    const [x, y, w, h] = WORDS[name]
    g.fillStyle = '#e8b23a'
    for (const k of [0, h - 9]) g.fillRect(x, y + k, w, 9)
    g.restore()
  }
  return out
}

const PLATES: Record<string, Box> = { board: [0, 0, 512, 128], box: [0, 132, 256, 124], small: [260, 132, 128, 124] }

function plates(route: string, terminal: string) {
  const out = sheet(512, 256)
  const g = out.g
  for (const [name, back] of [['board', '#e3e1d4'], ['box', '#f1ead0'], ['small', '#e9e7dc']]) {
    const [x, y, w, h] = PLATES[name]
    g.fillStyle = back
    g.fillRect(x, y, w, h)
    g.fillStyle = '#5b584a1c'
    for (let k = 0; k < 160; k++) g.fillRect(x + noise(k, 1) * w, y + h - noise(k, 9) ** 2 * h, 3, 2)
  }
  const heading = '"Oswald", "Arial Narrow", sans-serif'
  write(g, route, 62, 68, 108, 104, '#111210', heading, 700)
  g.fillStyle = '#111210'
  g.fillRect(122, 14, 3, 100)
  const words = terminal.split(' ')
  const cut = terminal.length > 14 && words.length > 1 ? Math.ceil(words.length / 2) : words.length
  const lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')].filter(Boolean)
  lines.forEach((text, i) => write(g, text.toUpperCase(), 318, lines.length > 1 ? 40 + i * 50 : 67, lines.length > 1 ? 46 : 60, 366, '#111210'))
  write(g, route, 128, 200, 122, 230, '#15140f', heading, 700)
  write(g, route, 324, 200, 96, 112, '#111210', heading, 700)
  return out
}

const NOTES: Record<string, Box> = {
  talk: [0, 0, 512, 160], fare: [512, 0, 512, 150], seats: [0, 164, 560, 130], lean: [564, 154, 460, 90], exit: [564, 248, 220, 80], sos: [788, 248, 236, 80],
  line: [0, 332, 1024, 170], rules: [0, 508, 256, 340], nosmoke: [260, 508, 150, 150], cond: [414, 508, 240, 80], fine: [414, 592, 240, 66], phone: [260, 662, 394, 90], cross: [260, 756, 92, 92],
  speed: [660, 508, 256, 256], amps: [660, 768, 200, 200], volts: [864, 768, 160, 160], calendar: [0, 852, 170, 172], icon: [174, 852, 140, 172], desk: [318, 852, 336, 60], pay: [318, 916, 336, 108], red: [920, 508, 104, 104], bell: [920, 616, 104, 60], tag: [920, 680, 104, 60],
}

function papers() {
  const out = sheet(1024, 1024)
  const g = out.g
  const card = (name: string, back: string, lines: [string, number, number][], color: string) => {
    const [x, y, w, h] = NOTES[name]
    g.fillStyle = back
    g.fillRect(x, y, w, h)
    g.strokeStyle = color
    g.lineWidth = 3
    g.strokeRect(x + 6, y + 6, w - 12, h - 12)
    for (const [text, at, size] of lines) write(g, text, x + w / 2, y + h * at, size, w - 28, color)
  }
  card('talk', '#ece6d2', [['С ВОДИТЕЛЕМ НЕ РАЗГОВАРИВАТЬ', 0.32, 44], ['ВО ВРЕМЯ ДВИЖЕНИЯ', 0.7, 44]], '#8c1f18')
  card('fare', '#f4efdc', [['СТОИМОСТЬ ОДНОЙ ПОЕЗДКИ', 0.24, 38], ['45 ₽', 0.66, 82]], '#141a24')
  card('seats', '#e5ebe6', [['МЕСТА ДЛЯ ПАССАЖИРОВ', 0.3, 46], ['С ДЕТЬМИ И ИНВАЛИДОВ', 0.7, 46]], '#14497a')
  card('lean', '#f3f0e4', [['НЕ ПРИСЛОНЯТЬСЯ', 0.54, 56]], '#b02318')
  card('exit', '#e9e4d0', [['ВЫХОД', 0.54, 52]], '#7d1c16')
  card('sos', '#e8e2cc', [['ЗАПАСНЫЙ ВЫХОД', 0.54, 34]], '#8c1f18')
  card('cond', '#eee8d6', [['КОНДУКТОР', 0.54, 42]], '#1b2030')
  card('fine', '#f7f4ec', [['ШТРАФ ЗА БЕЗБИЛЕТНЫЙ ПРОЕЗД', 0.54, 26]], '#a5211a')
  card('phone', '#d8c39c', [['УВАЖАЕМЫЕ ПАССАЖИРЫ!', 0.3, 30], ['ПЕРЕДАВАЙТЕ ЗА ПРОЕЗД', 0.7, 30]], '#2c241a')
  card('pay', '#1f5fa8', [['ОПЛАТА КАРТОЙ', 0.3, 36], ['ПРИЛОЖИТЕ ЗДЕСЬ', 0.7, 34]], '#f2f6fa')
  card('red', '#b32a1f', [['СТОП', 0.54, 40]], '#f7eee0')
  card('bell', '#d9d4c4', [['ЗВОНОК', 0.54, 26]], '#20242a')
  card('tag', '#d9d4c4', [['ДВЕРИ', 0.54, 26]], '#20242a')
  card('line', '#f6f3e8', [['БОТАНИЧЕСКАЯ — ЮЖНОЕ ДЕПО', 0.17, 32]], '#1c3f73')
  const stops = ['Станция метро «Ботаническая»', 'Бульвар Малахова', 'Улица Юлиуса Фучика', 'Южная', 'Автовокзал', 'Южное депо']
  g.fillStyle = '#c4281c'
  g.fillRect(80, 407, 864, 7)
  stops.forEach((name, i) => {
    const x = 80 + (i / 5) * 864
    g.fillStyle = '#f6f3e8'
    g.strokeStyle = '#c4281c'
    g.lineWidth = 6
    g.beginPath()
    g.arc(x, 410, 11, 0, 6.3)
    g.fill()
    g.stroke()
    const words = name.split(' ')
    const lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : words
    lines.forEach((text, k) => write(g, text, clamp(x, 88, 936), 440 + k * 25, 22, 158, '#1a1d22', 'Arial, sans-serif', 700))
  })
  const [px, py, pw, ph] = NOTES.rules
  g.fillStyle = '#f2f1ea'
  g.fillRect(px, py, pw, ph)
  write(g, 'ПРАВИЛА', px + pw / 2, py + 26, 26, 220, '#1c2128', 'Arial, sans-serif', 700)
  write(g, 'пользования трамваем', px + pw / 2, py + 50, 18, 220, '#1c2128', 'Arial, sans-serif', 700)
  g.fillStyle = '#5a5f66'
  for (let i = 0; i < 34; i++) for (let k = 0, x = px + 16; k < 9 && x < px + pw - 30; k++) {
    const size = 8 + noise(i, k) * 26
    if (i % 8 !== 7) g.fillRect(x, py + 72 + i * 7.6, Math.min(size, px + pw - 16 - x), 3)
    x += size + 5
  }
  const [nx, ny] = NOTES.nosmoke
  g.fillStyle = '#eee9da'
  g.fillRect(nx, ny, 150, 150)
  g.fillStyle = '#222'
  g.fillRect(nx + 34, ny + 70, 76, 11)
  g.strokeStyle = '#a6241c'
  g.lineWidth = 14
  g.beginPath()
  g.arc(nx + 75, ny + 75, 58, 0, 6.3)
  g.moveTo(nx + 34, ny + 34)
  g.lineTo(nx + 116, ny + 116)
  g.stroke()
  const [cx, cy] = NOTES.cross
  g.fillStyle = '#f4f4ee'
  g.fillRect(cx, cy, 92, 92)
  g.fillStyle = '#1c8a4a'
  g.fillRect(cx + 36, cy + 14, 20, 64)
  g.fillRect(cx + 14, cy + 36, 64, 20)
  const dial = (name: string, unit: string, labels: string[], parts: number) => {
    const [x, y, w] = NOTES[name]
    const r = w / 2
    g.fillStyle = '#0b0c0d'
    g.beginPath()
    g.arc(x + r, y + r, r - 1, 0, 6.3)
    g.fill()
    g.strokeStyle = '#e9e6d6'
    const count = (labels.length - 1) * parts
    for (let i = 0; i <= count; i++) {
      const a = Math.PI * (0.75 + (i / count) * 1.5)
      g.lineWidth = i % parts ? w / 110 : w / 55
      g.beginPath()
      g.moveTo(x + r + Math.cos(a) * r * (i % parts ? 0.82 : 0.74), y + r + Math.sin(a) * r * (i % parts ? 0.82 : 0.74))
      g.lineTo(x + r + Math.cos(a) * r * 0.92, y + r + Math.sin(a) * r * 0.92)
      g.stroke()
    }
    labels.forEach((text, i) => {
      const a = Math.PI * (0.75 + (i / (labels.length - 1)) * 1.5)
      write(g, text, x + r + Math.cos(a) * r * 0.56, y + r + Math.sin(a) * r * 0.56, w * 0.115, w * 0.2, '#f1eee0', 'Arial, sans-serif', 700)
    })
    write(g, unit, x + r, y + r * 1.6, w * 0.1, w * 0.36, '#e4b23a', 'Arial, sans-serif', 700)
  }
  dial('speed', 'км/ч', ['0', '10', '20', '30', '40', '50', '60', '70'], 5)
  dial('amps', 'А', ['400', '200', '0', '200', '400'], 4)
  dial('volts', 'В', ['0', '200', '400', '600', '800'], 4)
  const [kx, ky, kw] = NOTES.calendar
  g.fillStyle = '#f7f6f0'
  g.fillRect(kx, ky, kw, 172)
  g.fillStyle = '#28538f'
  g.fillRect(kx, ky, kw, 56)
  write(g, '2027', kx + kw / 2, ky + 30, 40, 130, '#f7f6f0')
  write(g, 'ЯНВАРЬ', kx + kw / 2, ky + 70, 18, 130, '#a5211a')
  for (let d = 0; d < 31; d++) write(g, String(d + 1), kx + 18 + ((d + 4) % 7) * 22, ky + 90 + Math.floor((d + 4) / 7) * 15, 13, 20, (d + 4) % 7 > 4 ? '#c4281c' : '#2a2d33', 'Arial, sans-serif', 700)
  const [ix, iy, iw, ih] = NOTES.icon
  g.fillStyle = '#c79a34'
  g.fillRect(ix, iy, iw, ih)
  g.fillStyle = '#8a5a1c'
  g.fillRect(ix + 9, iy + 9, iw - 18, ih - 18)
  g.fillStyle = '#e4bb55'
  g.beginPath()
  g.arc(ix + 70, iy + 66, 42, 0, 6.3)
  g.fill()
  g.fillStyle = '#5a1f1c'
  g.beginPath()
  g.ellipse(ix + 70, iy + 150, 48, 62, 0, 0, 6.3)
  g.fill()
  g.fillStyle = '#6e4526'
  g.beginPath()
  g.ellipse(ix + 70, iy + 68, 21, 28, 0, 0, 6.3)
  g.fill()
  g.fillStyle = '#b98654'
  g.beginPath()
  g.ellipse(ix + 70, iy + 66, 14, 20, 0, 0, 6.3)
  g.fill()
  const [dx, dy, dw] = NOTES.desk
  g.fillStyle = '#3a3f42'
  g.fillRect(dx, dy, dw, 60)
  ;['СВЕТ', 'ФАРЫ', 'ОБОГР', 'ПЕСОК', 'ПАНТ', 'МОТОР', 'РЕЛЬС', 'СТЕКЛО'].forEach((text, i) => write(g, text, dx + 21 + i * 42, dy + 30, 15, 38, '#e9e7da', 'Arial, sans-serif', 700))
  return out
}

function lino() {
  const out = sheet(256, 1536)
  const g = out.g
  g.fillStyle = '#5c6462'
  g.fillRect(0, 0, 256, 1536)
  for (let i = 0; i < 12000; i++) {
    g.fillStyle = ['#636c69', '#545c5a', '#69726f', '#585f5e'][i % 4]
    g.fillRect(noise(i, 1) * 256, noise(i, 2) * 1536, 2, 2)
  }
  g.fillStyle = '#2b302f55'
  for (let x = 1; x < 256; x += 4) g.fillRect(x, 0, 1.4, 1536)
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
  const across = (x: number) => ((x + 1.25) / 2.5) * 256
  const along = (z: number) => (1 - (z + 7) / 14) * 1536
  for (let i = 0; i < 90; i++) blot(across(TATRA.aisle) + (noise(i, 3) - 0.5) * 60, noise(i, 4) * 1536, 8 + noise(i, 5) * 20, 16 + noise(i, 6) * 46, i % 4 ? '#33393850' : '#8a7c6a40')
  for (const [z0, z1] of DOORS) for (let i = 0; i < 40; i++) blot(across(-0.6 + noise(i, 7) * 0.7), along(mix(z0, z1, noise(i, z0 + 3))), 6 + noise(i, 9) * 20, 5 + noise(i, 10) * 18, i % 3 ? '#2f343299' : '#9fa9b066')
  g.strokeStyle = '#a9aeb0'
  g.lineWidth = 2.5
  for (const x of [-0.7, 0.3]) {
    g.beginPath()
    g.moveTo(across(x), 0)
    g.lineTo(across(x), 1536)
    g.stroke()
  }
  g.strokeStyle = '#23201c99'
  for (const z of [5.1, 2.4, -0.6, -3.1, -5.7]) {
    g.beginPath()
    g.moveTo(0, along(z))
    g.lineTo(256, along(z))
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
  float low = 1.0 - smoothstep(0.36, 1.05, p.y + (n - 0.5) * 0.45);
  float salt = smoothstep(0.35, 0.8, grain(p * vec3(9.0, 6.0, 9.0)) * 0.45 + grain(p * 37.0) * 0.3 + grain(p * 97.0) * 0.25);
  vec3 mud = mix(vec3(0.11, 0.09, 0.068), vec3(0.33, 0.31, 0.28), salt * 0.65);
  float bogie = abs(abs(p.z) - ${BOGIES[0].toFixed(2)});
  float spray = (1.0 - smoothstep(0.9, 2.1, bogie)) * 0.8;
  spray = max(spray, smoothstep(-6.0, -6.8, p.z)) * (1.0 - smoothstep(0.62, 1.5, p.y + (n - 0.5) * 0.8));
  float amount = clamp(low * low * (0.5 + n * 0.45) + low * 0.1 + spray * n * 0.6, 0.0, 0.84);
  float drip = smoothstep(0.55, 0.9, grain(vec3(along * 21.0, p.y * 1.1, 3.0))) * grain(vec3(along * 4.0, p.y * 2.0, 9.0));
  float streak = drip * (smoothstep(1.0, 1.52, p.y) * (1.0 - smoothstep(1.52, 1.6, p.y)) * 0.8 + smoothstep(2.2, 2.56, p.y) * (1.0 - smoothstep(2.6, 2.64, p.y)) + smoothstep(2.64, 2.9, p.y) * 0.6);
  float edge = 9.0;
  ${DOORS.map(([a, b]) => `edge = min(edge, min(abs(p.z - (${a.toFixed(3)})), abs(p.z - (${b.toFixed(3)}))));`).join('\n  ')}
  if (p.x > -1.0 || p.y > 2.62) edge = 9.0;
  float lip = (1.0 - smoothstep(0.0, 0.1, abs(p.y - 0.67))) * (1.0 - smoothstep(1.35, 1.5, bogie));
  float near = max(lip * 0.7, (1.0 - smoothstep(0.0, 0.06, edge)) * 0.5);
  near = max(near, 1.0 - smoothstep(0.34, 0.46, p.y));
  near = max(near, (1.0 - smoothstep(0.0, 0.05, abs(p.y - 2.64))) * 0.4);
  float r = grain(p * vec3(42.0, 14.0, 42.0)) * 0.6 + grain(p * vec3(90.0, 40.0, 90.0)) * 0.4;
  float rust = smoothstep(0.95 - near * 0.28, 1.0 - near * 0.24, r) * mix(1.0, 0.45, smoothstep(0.42, 0.56, p.y));
  diffuseColor.rgb *= 0.88 + 0.18 * grain(p * vec3(1.3, 2.0, 1.3));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.16, 0.12), min(0.8, streak * 0.55 * vSkin.z));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.075, 0.028, 0.012), vec3(0.2, 0.085, 0.03), grain(p * 33.0)), min(0.92, rust * vSkin.z * 0.92));
  diffuseColor.rgb = mix(diffuseColor.rgb, mud, min(0.9, amount * vSkin.z));
  dirty = min(1.0, max(amount, rust) * vSkin.z);
}`

function solidMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying vec3 vSpot; varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vSkin = skin;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;${GRIME}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${WEAR}`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(vSkin.x, 0.95, dirty); metalnessFactor = vSkin.y * (1.0 - dirty);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSkin.w * vec3(1.0, 0.9, 0.73) * (vSkin.w > 1.0 ? 1.0 : mix(0.45, 1.0, uNight));')
  }
  material.customProgramCacheKey = () => 'tatra-solid'
  return material
}

function glassMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying float vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vOut = dot(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz, mat3(modelMatrix) * vec3(position.x, 0.0, position.z * 0.2));')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight; varying float vOut;${GRIME.replace(' varying vec4 vSkin;', '')}`)
      .replace('#include <opaque_fragment>', `
        float film = (1.0 - smoothstep(1.6, 1.95, vSpot.y + (grain(vSpot * 7.0) - 0.5) * 0.3)) * (0.5 + 0.5 * grain(vSpot * 41.0));
        float wiped = vSpot.z > 6.2 ? smoothstep(0.78, 0.7, length(vec2(abs(vSpot.x - 0.05) - 0.3, vSpot.y - 1.6))) : 0.0;
        film *= 1.0 - wiped * 0.9;
        outgoingLight = mix(outgoingLight, outgoingLight + vec3(0.05, 0.048, 0.045), film);
        float glint = smoothstep(0.55, 1.0, sin((vSpot.z + vSpot.x + vSpot.y * 1.4) * 2.3)) * smoothstep(0.2, 1.0, sin((vSpot.z - vSpot.x) * 0.9 + 1.0)) * step(0.0, vOut);
        outgoingLight += vec3(0.16, 0.19, 0.26) * glint * 0.4;
        diffuseColor.a = min(1.0, diffuseColor.a + glint * 0.06);
        vec3 sheen = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        diffuseColor.a = clamp(diffuseColor.a + film * 0.24 + max(sheen.r, max(sheen.g, sheen.b)), 0.0, 1.0);
        if (vOut < 0.0 && vSpot.z < ${WALL.toFixed(2)}) {
          float along = vSpot.z < -6.2 ? vSpot.x : vSpot.z;
          float bend = vSpot.y + 0.03 * sin(along * 1.7);
          float tube = smoothstep(0.05, 0.012, abs(bend - 2.36)) * smoothstep(0.34, 0.16, abs(fract((along + 5.7) / 1.4 + 0.5) - 0.5) * 1.4);
          float room = smoothstep(1.66, 1.72, bend) * (1.0 - smoothstep(1.8, 1.98, bend)) * smoothstep(-0.2, 0.5, sin(along * 8.0));
          float post = smoothstep(0.02, 0.004, abs(fract(along / 1.52 + 0.21) - 0.5) * 1.5);
          float shine = (tube * 0.5 + room * 0.08 + post * 0.1 + 0.03) * mix(0.25, 1.0, uNight);
          outgoingLight = mix(outgoingLight, mix(vec3(0.42, 0.3, 0.18), vec3(1.25, 1.02, 0.7), tube), shine / (shine + diffuseColor.a * 0.5));
          diffuseColor.a += shine * (1.0 - diffuseColor.a);
        }
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'tatra-glass'
  return material
}

function paperMaterial(map: THREE.Texture, roughness: number, decal: boolean) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness, ...(decal ? { alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : {}) })
  material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = skin.w;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * vec3(1.0, 0.9, 0.73) * mix(0.45, 1.0, uNight);')
  }
  material.customProgramCacheKey = () => `tatra-paper-${decal}`
  return material
}

const [RUBBER, BLACK, CHROME, STEEL, DARK, RED, AMBER]: Paint[] = [
  { c: 0x131314, r: 0.72, d: 0.25 },
  { c: 0x1d1e20, r: 0.45, d: 0.6 },
  { c: 0xc6cacc, r: 0.22, m: 0.85 },
  { c: 0x777d82, r: 0.4, m: 0.65, d: 0.5 },
  { c: 0x0b0b0c, r: 0.95 },
  { c: 0x8e1a12, r: 0.2, m: 0.05, d: 0.3 },
  { c: 0xc4660f, r: 0.2, m: 0.05, d: 0.25 },
]

const LIVERIES = [
  { low: 0xdccfa6, belt: 0x9c1521, high: 0xdfd3ab, cornice: 0xdfd3ab, roof: 0xb4b2a4, bumper: 0x96141f, door: 0xd9cda6, ink: 0xe3d6a8, dirt: 0.75, digit: DIGIT },
  { low: 0xcfc29b, belt: 0x8c1a20, high: 0xd2c69f, cornice: 0xd2c69f, roof: 0x9a9b94, bumper: 0x7c1a1e, door: 0xc9bc94, ink: 0xf0ead6, dirt: 1.3, digit: HEAVY },
  { low: 0xe9ad0c, belt: 0xefb40e, high: 0xefb40e, cornice: 0xb5231a, roof: 0xa8a9a2, bumper: 0xb36a22, door: 0xe8ad10, ink: 0xb01c14, dirt: 0.8, digit: DIGIT },
]
type Livery = (typeof LIVERIES)[number]

const ROWS = [BOTTOM, 0.5, BELT, 0.85, 1.05, 1.25, 0, SILL, 1.8, 2.1, HEAD, 2.62, 2.68, 2.74, 2.8, 2.86, 2.91, 2.95, 2.98, 3.005, 3.025, 3.04, TOP]
const waist = (u: number) => mix(1.565, 1.455, step(Math.abs(ring(u)[1]), 5.75, 6.4))
const rows = (u: number) => ROWS.map((y) => y || waist(u))
const around = (from: number, to: number, gap: number) => grid([], from, to, gap)

function coachwork(livery: Livery) {
  const m = new Mass()
  const coat = (c: number, r = 0.34): Paint => ({ c, r, m: 0.06, d: livery.dirt })
  const [skirt, belt, high, cornice, roof] = [coat(livery.low, 0.4), coat(livery.belt, 0.3), coat(livery.high), coat(livery.cornice), coat(livery.roof, 0.55)]
  const shade = (paint: Paint, k: number): Paint => ({ ...paint, c: new THREE.Color(paint.c).multiplyScalar(k).getHex() })
  patch(m, grid(CUTS, 0, AROUND, 0.5), rows, CUTS, 0, false, (row) => (row < 2 ? skirt : row < 6 ? belt : row < 11 ? high : row < 17 ? cornice : roof))
  patch(m, grid([...WELLS, ...MOUTHS, ...DOORWAYS], 0, AROUND, 0.6), () => [BOTTOM, 0.5, 0.66, 0.84], [...WELLS, ...MOUTHS, ...DOORWAYS], -0.02, true, () => ({ c: 0x1c1b1a, r: 0.9, d: 0.5 }))

  const seam = shade(high, 0.55)
  line(m, 0, AROUND, BELT, 0.009, 0.001, shade(skirt, 0.8), [...WELLS, ...DOORWAYS])
  const us = grid(DOORWAYS, 0, AROUND, 0.5)
  for (const [a, b] of us.slice(1).map((u, k) => [us[k], u])) {
    if (DOORWAYS.some((h) => (a + b) / 2 > h.u0 && (a + b) / 2 < h.u1)) continue
    m.quad(skinAt(b, waist(b) - 0.012, 0.005)[0], skinAt(a, waist(a) - 0.012, 0.005)[0], skinAt(a, waist(a) + 0.012, 0.005)[0], skinAt(b, waist(b) + 0.012, 0.005)[0], shade(high, 0.92))
    m.quad(skinAt(b, waist(b) - 0.012, 0)[0], skinAt(a, waist(a) - 0.012, 0)[0], skinAt(a, waist(a) - 0.012, 0.005)[0], skinAt(b, waist(b) - 0.012, 0.005)[0], seam)
  }
  sweep(m, around(atSide(-1, -5.8), AROUND, 0.5).filter((u) => u < atSide(1, 5.8)), [[2.6, 0], [2.6, 0.022], [2.622, 0.03], [2.634, 0.022], [2.634, 0]], shade(cornice, 0.95))
  for (const [a, b] of [[0, atSide(-1, -5.8)], [atSide(-1, 5.8), AROUND]]) sweep(m, around(a, b, 0.5), [[2.6, 0], [2.6, 0.022], [2.622, 0.03], [2.634, 0.022], [2.634, 0]], shade(cornice, 0.95))
  line(m, 0, AROUND, BOTTOM + 0.012, 0.013, 0.002, shade(skirt, 0.6), [...DOORWAYS, ...WELLS, ...MOUTHS])

  for (const z of [5.3, 1.05, 0.0, -1.25]) for (const way of [1, -1]) {
    const u = atSide(way, z)
    if (CUTS.some((h) => (h.cut || h.y0 < 0) && u > h.u0 && u < h.u1)) continue
    upright(m, u, BOTTOM + 0.02, BELT, 0.006, 0.001, shade(skirt, 0.45))
  }
  for (const [way, z] of [[1, 4.15], [1, 2.52], [1, 0.88], [1, -0.75], [1, -2.38], [1, -4.0], [-1, 1.46], [-1, -1.48], [-1, -2.94]]) upright(m, atSide(way, z), 0.72, 1.54, 0.004, 0.001, shade(belt, 0.6))
  for (const [way, a, b] of [[1, 1.72, 0.92], [1, 0.9, -0.55], [1, -0.57, -1.72], [-1, -0.1, -1.72]]) {
    const [u0, u1] = [atSide(way, a), atSide(way, b)].sort((p, q) => p - q)
    for (const y of [0.45, 0.5, 0.55, 0.6]) sweep(m, [u0 + 0.05, (u0 + u1) / 2, u1 - 0.05], [[y - 0.012, 0], [y, 0.008], [y + 0.012, 0]], skirt)
    for (const k of [0.15, 0.5, 0.85]) {
      m.add(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 8).rotateX(Math.PI / 2), face(mix(u0, u1, k), 0.655, 0.004), STEEL)
      m.box(0.09, 0.025, 0.018, face(mix(u0, u1, k), 0.69, 0.006), shade(skirt, 0.7))
    }
  }

  for (const h of PANES) {
    const large = h === SCREEN || BACKS.includes(h)
    gasket(m, h, large ? 0.024 : 0.019, 0.001, RUBBER)
    reveal(m, h, 0, -INSET, { c: 0x202224, r: 0.6, e: 0.05 })
  }
  for (const x of [0.66, -0.66]) {
    const u = atFront(x)
    sweep(m, [u - 0.022, u, u + 0.022], [[1.64, -0.02], [1.64, 0.008], [2.6, 0.008], [2.6, -0.02]], RUBBER)
    for (const s of [-0.024, 0.024]) m.tube(range(6).map((i) => skinAt(u + s, mix(1.64, 2.6, i / 5), 0)[0]), 0.009, RUBBER, 4)
    m.tube(range(6).map((i) => skinAt(u, mix(1.65, 2.59, i / 5), -0.02)[0]), 0.022, RUBBER, 5)
  }
  const bar = { c: 0x26282a, r: 0.5, m: 0.2, d: 0.3 }
  const metal = { c: 0xa3a9ac, r: 0.35, m: 0.7, d: 0.3 }
  WINDOWS.forEach((h, i) => {
    const middle = (h.u0 + h.u1) / 2
    if (!i) {
      m.tube(range(5).map((j) => skinAt(middle + 0.1, mix(SILL, HEAD, j / 4), -0.012)[0]), 0.019, bar, 5)
      m.tube(range(5).map((j) => skinAt(mix(h.u0, middle, j / 4), 2.12, -0.012)[0]), 0.014, bar, 5)
      return
    }
    m.tube(range(7).map((k) => skinAt(mix(h.u0, h.u1, k / 6), 2.13, -0.01)[0]), 0.019, bar, 6)
    m.tube(range(7).map((k) => skinAt(mix(h.u0 + 0.03, h.u1 - 0.03, k / 6), 2.165, -0.022)[0]), 0.01, metal, 5)
    for (const s of [-0.014, 0.014]) m.tube(range(4).map((j) => skinAt(middle + s, mix(2.13, HEAD, j / 3), -0.016)[0]), 0.011, s > 0 ? metal : bar, 4)
    for (const s of [-0.1, 0.1]) m.box(0.05, 0.02, 0.014, face(middle + s, 2.2, -0.012), metal)
  })

  for (const h of DOORWAYS) {
    gasket(m, { ...h, y0: 0.36 }, 0.016, 0.003, RUBBER)
    reveal(m, { ...h, y0: 0.36 }, 0, -INSET, { ...coat(livery.high, 0.5), e: 0.05 })
  }
  for (const [z0, z1] of DOORS) {
    const [x0, x1] = [z0, z1].map((z) => skinAt(atSide(-1, z), 0.5, -0.01)[0].x)
    const tread = { c: 0x3b3a39, r: 0.7, m: 0.3, e: 0.1 }
    const riser = { c: 0x5a5f5f, r: 0.6, e: 0.08 }
    const edge = { c: 0xb8961c, r: 0.5, m: 0.3, e: 0.14 }
    m.prism([[x0, z0], [-1.0, z0], [-1.0, z1], [x1, z1]], 0.37, 0.42, tread)
    m.prism([[x0 - 0.004, z0], [x0 + 0.04, z0], [x1 + 0.04, z1], [x1 - 0.004, z1]], 0.421, 0.426, edge)
    m.prism([[-1.0, z0], [WELL, z0], [WELL, z1], [-1.0, z1]], 0.61, 0.655, tread)
    m.prism([[-1.004, z0], [-0.965, z0], [-0.965, z1], [-1.004, z1]], 0.656, 0.661, edge)
    for (let i = 1; i < 6; i++) {
      m.prism([[mix(x0, -1, i / 6), z0], [mix(x0, -1, i / 6) + 0.012, z0], [mix(x1, -1, i / 6) + 0.012, z1], [mix(x1, -1, i / 6), z1]], 0.42, 0.425, { c: 0x5c5b59, r: 0.45, m: 0.5, e: 0.08 })
      m.prism([[mix(-1, WELL, i / 6), z0], [mix(-1, WELL, i / 6) + 0.012, z0], [mix(-1, WELL, i / 6) + 0.012, z1], [mix(-1, WELL, i / 6), z1]], 0.655, 0.66, { c: 0x5c5b59, r: 0.45, m: 0.5, e: 0.08 })
    }
    m.quad(vec(-1.0, 0.4, z0), vec(-1.0, 0.4, z1), vec(-1.0, 0.61, z1), vec(-1.0, 0.61, z0), riser)
    m.quad(vec(WELL, 0.63, z0), vec(WELL, 0.63, z1), vec(WELL, FLOOR, z1), vec(WELL, FLOOR, z0), riser)
    m.quad(vec(x0, 0.38, z0), vec(WELL, 0.38, z0), vec(WELL, FLOOR, z0), vec(x0, FLOOR, z0), riser)
    m.quad(vec(WELL, 0.38, z1), vec(x1, 0.38, z1), vec(x1, FLOOR, z1), vec(WELL, FLOOR, z1), riser)
    m.quad(vec(x0, 0.362, z0), vec(x1, 0.362, z1), vec(WELL, 0.362, z1), vec(WELL, 0.362, z0), DARK)
  }

  const beam = (us: number[]) => {
    sweep(m, us, [[0.665, -0.01], [0.655, 0.07], [0.672, 0.095], [0.7, 0.095], [0.71, 0.082], [0.755, 0.082], [0.765, 0.095], [0.79, 0.095], [0.806, 0.07], [0.8, -0.01]], coat(livery.bumper, 0.35))
    for (const u of [us[0], us[us.length - 1]]) m.box(0.09, 0.15, 0.1, face(u, 0.732, 0.045), coat(livery.bumper, 0.35), 0.02)
  }
  beam(around(atSide(1, 6.05), atSide(-1, 6.05), 0.1))
  beam(around(atSide(-1, -6.2), atSide(1, -6.2), 0.1))
  line(m, atSide(1, 6.05), atSide(-1, 6.05), 0.732, 0.008, 0.085, shade(coat(livery.bumper), 0.7), [])

  for (const s of [1, -1]) {
    const z = skinAt(atFront(s * 0.56), 1.02)[0].z - 0.015
    const at = turn(s * 0.66, 1.02, z, Math.PI / 2)
    m.turned([[0.118, -0.2], [0.126, 0.02], [0.132, 0.045], [0.128, 0.062], [0.116, 0.066]], at, { c: 0x17181a, r: 0.55, d: 0.4 }, 32)
    m.turned([[0.117, 0.058], [0.119, 0.072], [0.112, 0.08], [0.102, 0.078], [0.099, 0.062]], at, { ...CHROME, r: 0.14, m: 0.95 }, 32)
    m.turned([[0.101, 0.066], [0.085, 0.05], [0.06, 0.03], [0.03, 0.016], [0, 0.012]], at, { c: 0xe6e9eb, r: 0.1, m: 0.95, e: 0.06 }, 28)
  }
  const glassy = { c: 0x5b1410, r: 0.2, d: 0.3 }
  for (const s of [1, -1]) for (const [y, paint] of [[1.3, AMBER], [1.14, RED], [0.98, glassy]] as const) {
    const at = face(atRear(s * 0.78), y, 0).multiply(turn(0, 0, 0, Math.PI / 2))
    m.turned([[0.072, -0.02], [0.075, 0.025], [0.068, 0.034], [0.06, 0.03]], at, { c: 0x2a2c2e, r: 0.4, d: 0.5 }, 22)
    m.turned([[0.06, 0.02], [0.056, 0.034], [0.035, 0.044], [0, 0.047]], at, paint, 20)
  }
  for (const s of [1, -1]) {
    const pod = face(atSide(s, 6.32), 1.3, 0.004)
    m.add(new THREE.SphereGeometry(1, 18, 10).scale(0.05, 0.085, 0.022), pod, { c: 0xb9bcbc, r: 0.3, m: 0.6, d: 0.4 })
    const back = face(atRear(s * 0.42), 0.88, 0.006)
    m.box(0.1, 0.1, 0.012, back.multiply(turn(0, 0, 0, 0, 0, Math.PI / 4)), { c: 0xa01a10, r: 0.15, m: 0.2, d: 0.3, e: 0.05 })
  }
  for (const [way, z] of [[1, 5.4], [1, 0.05], [1, -5.4], [-1, 2.2], [-1, -2.2]]) m.box(0.09, 0.045, 0.014, face(atSide(way, z), 0.86, 0.006), { c: 0xd07a14, r: 0.15, m: 0.2, d: 0.4, e: 0.04 })

  for (const [px, bx, tx] of [[0.32, 0.2, -0.02], [-0.3, -0.38, -0.6]]) {
    const blade = (t: number, off: number) => skinAt(atFront(mix(bx, tx, t)), mix(1.76, 2.38, t), off)[0]
    const pivot = skinAt(atFront(px), 1.585, 0.035)[0]
    m.turned([[0.026, -0.04], [0.03, 0], [0.022, 0.026], [0, 0.03]], face(atFront(px), 1.585, 0.022).multiply(turn(0, 0, 0, Math.PI / 2)), BLACK, 12)
    m.rod(pivot, blade(0.45, 0.056), 0.009, BLACK, 6, 0.006)
    m.rod(pivot.clone().add(vec(-0.045, 0.012, 0)), blade(0.5, 0.05), 0.005, BLACK, 5)
    m.tube(range(9).map((i) => blade(i / 8, 0.03)), 0.008, RUBBER, 4)
    m.tube(range(9).map((i) => blade(i / 8, 0.042)), 0.005, STEEL, 4)
    m.box(0.022, 0.09, 0.022, face(atFront(mix(bx, tx, 0.47)), mix(1.76, 2.38, 0.47), 0.05), BLACK, 0.005)
  }
  const arm = { c: 0x2a2c2f, r: 0.35, m: 0.6, d: 0.4 }
  const mirror = { c: 0xb4c2cc, r: 0.03, m: 1 }
  const eave = skinAt(atSide(-1, 6.3), 2.62, 0.01)[0]
  m.bent([eave.toArray() as Spot, [-1.22, 2.7, 6.75], [-1.3, 2.62, 6.95], [-1.3, 2.1, 6.95]], 0.012, arm, 6, 0.1)
  for (const [y, tall] of [[2.42, 0.2], [2.12, 0.26]]) {
    m.box(0.19, tall, 0.05, turn(-1.3, y, 6.955, 0, 0.35, 0), BLACK, 0.024)
    m.box(0.16, tall - 0.04, 0.006, turn(-1.292, y, 6.93, 0, 0.35, 0), mirror)
  }
  const foot = skinAt(atSide(1, 5.98), 1.58, 0.01)[0]
  m.bent([foot.toArray() as Spot, [1.27, 1.6, 6.1], [1.33, 1.72, 6.16], [1.33, 2.1, 6.16]], 0.011, arm, 6, 0.08)
  m.box(0.18, 0.27, 0.045, turn(1.33, 1.98, 6.17, 0, -0.35, 0), BLACK, 0.022)
  m.box(0.155, 0.235, 0.006, turn(1.323, 1.98, 6.147, 0, -0.35, 0), mirror)

  const front = skinAt(atFront(0), 2.72)[0].z
  const box = turn(0, 2.82, front - 0.1, -0.3)
  m.box(0.64, 0.28, 0.24, box, cornice, 0.05)
  const pane = box.clone().multiply(turn(0, 0, 0.122))
  m.box(0.54, 0.22, 0.012, pane, RUBBER, 0.005)
  const stern = skinAt(atRear(0), 2.72)[0].z
  m.box(0.46, 0.26, 0.24, turn(0, 2.82, stern + 0.1, 0.3), cornice, 0.05)
  m.box(0.36, 0.19, 0.012, turn(0, 2.82, stern + 0.1, 0.3).multiply(turn(0, 0, -0.122)), RUBBER, 0.005)
  for (const [at, way] of [[atFront, 1], [atRear, -1]] as const) m.tube(range(13).map((i) => {
    const x = mix(-0.92, 0.92, i / 12)
    return skinAt(at(x), 2.665 - 0.05 * Math.abs(x) ** 3, i % 12 ? 0.045 : 0.004)[0]
  }), way > 0 ? 0.013 : 0.011, shade(cornice, 0.85), 6)
  m.box(0.34, 0.2, 0.2, turn(0.05, 3.12, 6.12, -0.08), cornice, 0.03)
  m.box(0.3, 0.16, 0.05, turn(0.05, 3.125, 6.235, -0.08), { ...shade(cornice, 0.35) }, 0.01)
  m.turned([[0.068, 0.03], [0.04, 0.008], [0, 0]], turn(0.05, 3.125, 6.245, Math.PI / 2 - 0.08), { c: 0xd9dcde, r: 0.15, m: 0.9 }, 18)
  m.box(0.24, 0.08, 0.14, turn(0.05, 3.03, 6.08), shade(cornice, 0.7))

  const wood = { c: 0x6f675a, r: 0.85, d: 0.3 }
  for (const x of [-0.6, -0.72, 0.6, 0.72]) for (const [z, long] of [[3.1, 3.3], [-1.6, 5.4]]) m.box(0.095, 0.024, long, turn(x, 3.045, z), wood)
  for (const s of [-1, 1]) for (const z of [4.6, 3.8, 3.0, 2.2, 1.6, 0.9, 0, -0.9, -1.8, -2.7, -3.6, -4.2]) m.box(0.26, 0.07, 0.03, turn(s * 0.66, 2.995, z), STEEL)
  const vent = { c: 0xb6b9b4, r: 0.55, m: 0.2, d: 0.6 }
  const slot = { c: 0x3c4042, r: 0.6, m: 0.3 }
  for (const z of [0.45, -1.45, -3.35]) {
    m.box(0.8, 0.17, 1.35, turn(0, 3.1, z), vent, 0.05)
    m.box(0.86, 0.022, 1.41, turn(0, 3.19, z), vent, 0.01)
    for (const s of [-1, 1]) {
      m.box(0.012, 0.09, 1.15, turn(s * 0.401, 3.11, z), slot)
      for (let y = 3.075; y < 3.16; y += 0.028) m.box(0.026, 0.008, 1.15, turn(s * 0.407, y, z, 0, 0, s * -0.5), vent)
    }
  }
  m.box(0.74, 0.2, 0.9, turn(0, 3.14, -4.75), { c: 0x7d8280, r: 0.5, m: 0.4, d: 0.5 }, 0.015)
  for (let i = 0; i < 11; i++) m.box(0.66, 0.014, 0.03, turn(0, 3.245, -5.12 + i * 0.074), slot)
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) m.box(0.012, 0.12, 0.045, turn(s * 0.374, 3.14, -5.08 + i * 0.094), slot)
  const frame = { c: 0x9c2a1d, r: 0.45, m: 0.35, d: 0.3 }
  const pot = { c: 0x6a2f1d, r: 0.25 }
  for (const s of [-1, 1]) {
    m.box(0.055, 0.055, 1.5, turn(s * 0.52, 3.27, MAST), frame)
    for (const z of [MAST - 0.66, MAST + 0.66]) m.turned([[0.05, 0], [0.052, 0.02], [0.034, 0.035], [0.05, 0.05], [0.034, 0.07], [0.05, 0.085], [0.034, 0.105], [0.04, 0.15], [0.05, 0.16], [0, 0.16]], turn(s * 0.52, 3.09, z), pot, 14)
    for (const z of [MAST - 0.28, MAST + 0.28]) m.box(0.07, 0.17, 0.09, turn(s * 0.52, 3.36, z), frame, 0.01)
    m.rod(vec(s * 0.2, 3.36, MAST - 0.27), vec(s * 0.2, 3.36, MAST + 0.27), 0.03, { c: 0x3c3f42, r: 0.4, m: 0.6 }, 10)
    for (let i = 0; i < 12; i++) m.add(new THREE.TorusGeometry(0.034, 0.006, 3, 8), turn(s * 0.2, 3.36, MAST - 0.22 + i * 0.04), STEEL)
  }
  for (const z of [MAST - 0.72, MAST + 0.72]) m.box(1.09, 0.05, 0.055, turn(0, 3.27, z), frame)
  m.bent([[0.52, 3.24, MAST - 0.6], [0.62, 3.16, MAST - 0.85], [0.52, 3.1, 1.6], [0.52, 3.1, -4.2], [0.3, 3.12, -4.4]], 0.02, { c: 0x151516, r: 0.6 }, 6, 0.15)
  m.bent([[-0.52, 3.24, MAST - 0.6], [-0.56, 3.12, MAST - 0.95], [-0.5, 3.1, 1.5], [-0.42, 3.1, 1.3]], 0.016, { c: 0x151516, r: 0.6 }, 6, 0.1)
  m.turned([[0.05, 0], [0.055, 0.05], [0.04, 0.06], [0.055, 0.075], [0.04, 0.09], [0.055, 0.105], [0.04, 0.12], [0.03, 0.17], [0, 0.18]], turn(-0.4, 3.04, 1.42), pot, 14)
  for (const s of [-1, 1]) for (const z of [5.3, -5.6]) m.bent([[s * 0.55, 2.98, z - 0.07], [s * 0.6, 3.07, z - 0.07], [s * 0.6, 3.07, z + 0.07], [s * 0.55, 2.98, z + 0.07]], 0.01, STEEL, 5, 0.03)
  m.bent([[0.3, 3.0, 5.6], [0.3, 3.3, 5.5], [0.3, 3.62, 5.4]], 0.006, BLACK, 5, 0.1)
  m.rod(vec(0.3, 2.99, 5.6), vec(0.3, 3.05, 5.6), 0.022, BLACK, 8)

  const under = { c: 0x17181a, r: 0.85, m: 0.2, d: 0.6 }
  m.box(1.82, 0.05, 10.9, turn(0.19, 0.83, 0), DARK)
  m.box(1.6, 0.05, 0.62, turn(0, 0.83, 6.05), DARK)
  m.box(1.6, 0.05, 0.62, turn(0, 0.83, -6.05), DARK)
  for (const [x, y, z, w, h, d] of [[0.72, 0.6, 0.95, 0.75, 0.36, 1.2], [0.75, 0.6, -0.6, 0.7, 0.38, 1.4], [-0.72, 0.6, -0.8, 0.7, 0.36, 1.3], [0, 0.66, 0, 0.5, 0.24, 2.6]]) {
    m.box(w, h, d, turn(x, y, z), under, 0.02)
    for (let k = -0.4; k <= 0.4; k += 0.2) m.box(w + 0.015, 0.014, 0.03, turn(x, y, z + k * d), STEEL)
  }
  for (const s of [1, -1]) {
    m.box(1.56, 0.36, 0.04, turn(0.07, 0.62, s * 5.62), DARK)
    for (const x of [-0.42, 0.42]) m.box(0.1, 0.12, 1.3, turn(x, 0.72, s * 6.15), under)
    m.box(1.3, 0.1, 0.12, turn(0, 0.72, s * 6.72), under)
    m.box(0.34, 0.2, 0.3, turn(0, 0.56, s * 6.3), under, 0.02)
    for (const y of [0.16, 0.26]) m.box(1.9, 0.055, 0.03, turn(0, y, s * 5.32), { c: 0x6b5a44, r: 0.85, d: 0.5 })
    for (const x of [-0.66, 0, 0.85]) m.box(0.04, 0.62, 0.03, turn(x, 0.5, s * 5.35), under)
  }

  const snow = { c: 0xeef2f8, r: 0.9, e: 0.03 }
  const drift = (u: number, y: number) => {
    const [p] = skinAt(u, y)
    const wave = Math.sin(p.x * 7 + p.z * 2.3) * Math.sin(p.z * 3.1 - p.x * 2) * 0.5 + 0.5
    return -0.006 + step(y, 2.985 + 0.014 * Math.sin(u * 5) + 0.01 * Math.sin(u * 17), 3.03) * (0.024 + 0.03 * wave)
  }
  patch(m, around(0, AROUND, 0.3), () => [2.975, 2.99, 3.005, 3.02, 3.035, 3.044, TOP], [], drift, false, () => snow)
  for (const [x, y, z, w, d] of [[0, 3.21, 0.45, 0.8, 1.32], [0, 3.21, -1.45, 0.78, 1.34], [0, 3.21, -3.35, 0.8, 1.3], [0, 3.27, -4.75, 0.6, 0.7], [0.05, 3.232, 6.1, 0.3, 0.16], [0, 2.955, front - 0.12, 0.5, 0.12], [0, 2.945, stern + 0.12, 0.36, 0.12]]) m.box(w, 0.045, d, turn(x, y, z), snow, 0.021)
  for (const way of [atFront, atRear]) for (let i = 0; i < 30; i++) {
    const x = (noise(i, 21) - 0.5) * 1.9
    m.add(new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.03 + noise(i, 22) * 0.09, 0.006 + noise(i, 23) * 0.016, 0.03), face(way(x), 0.804, 0.036), snow)
  }
  return m.build()
}

function couplers(folded: boolean) {
  const m = new Mass()
  const grey = { c: 0xa2a5a3, r: 0.4, m: 0.55, d: 0.7 }
  const black = { c: 0x26282a, r: 0.5, m: 0.4, d: 0.5 }
  const [height, reach] = TATRA.hitch
  const head = (at: THREE.Matrix4) => {
    const p = (x: number, y: number, z: number) => vec(x, y, z).applyMatrix4(at)
    m.box(0.15, 0.13, 0.2, at.clone().multiply(turn(0, 0, -0.12)), grey, 0.02)
    m.box(0.2, 0.17, 0.035, at.clone().multiply(turn(0, 0, -0.02)), grey, 0.012)
    m.box(0.06, 0.08, 0.06, at.clone().multiply(turn(0.055, 0, 0.0)), black, 0.01)
    m.rod(p(-0.05, 0.05, -0.12), p(-0.05, 0.13, -0.12), 0.016, STEEL, 8)
    m.rod(p(-0.05, 0.13, -0.12), p(0.03, 0.15, -0.12), 0.01, STEEL, 6)
    m.bent([p(0.07, 0.02, -0.2), p(0.13, 0.06, -0.26), p(0.1, 0.1, -0.44)].map((v) => v.toArray() as Spot), 0.013, black, 5, 0.05)
  }
  const straight = (way: number) => {
    const root = turn(0, 0, 0, 0, way > 0 ? 0 : Math.PI)
    const p = (x: number, y: number, z: number) => vec(x, y, z).applyMatrix4(root)
    m.rod(p(0, height, 6.3), p(0, height, reach - 0.2), 0.048, grey, 14)
    m.box(0.13, 0.1, 0.16, root.clone().multiply(turn(0, height, 6.86)), grey, 0.02)
    m.rod(p(0, height - 0.1, 6.45), p(0, height + 0.1, 6.45), 0.05, black, 12)
    for (const s of [-1, 1]) m.rod(p(s * 0.24, height + 0.13, 6.7), p(s * 0.03, height + 0.02, 6.98), 0.012, STEEL, 6)
    head(root.clone().multiply(turn(0, height, reach)))
    m.bent([p(0.16, 0.58, 6.6), p(0.2, 0.36, 6.95), p(0.12, 0.5, reach - 0.2)].map((v) => v.toArray() as Spot), 0.014, black, 6, 0.12)
  }
  straight(-1)
  if (folded) {
    m.rod(vec(0, height, 6.3), vec(0, height - 0.01, 6.98), 0.048, grey, 14)
    m.rod(vec(0, height - 0.11, 7.02), vec(0, height + 0.1, 7.02), 0.042, black, 12)
    for (const y of [-0.06, 0.06]) m.box(0.13, 0.025, 0.2, turn(0, height + y, 6.99), grey, 0.008)
    m.rod(vec(0, height, 7.04), vec(-0.42, height - 0.03, 7.12), 0.042, grey, 14)
    head(turn(-0.62, height - 0.04, 7.15, 0, -Math.PI / 2 + 0.18, 0))
    m.bent([[-0.3, height + 0.02, 7.1], [-0.3, 0.62, 7.09], [-0.24, 0.68, 7.02]], 0.007, STEEL, 5, 0.04)
    m.bent([[0.2, 0.6, 6.7], [0.24, 0.4, 6.95], [0.3, 0.6, 6.98]], 0.015, black, 6, 0.08)
  } else straight(1)
  for (const s of [1, -1]) {
    m.rod(vec(0.42, 0.58, s * 6.76), vec(0.42, 0.58, s * 6.96), 0.05, black, 14)
    m.rod(vec(0.42, 0.58, s * 6.96), vec(0.42, 0.58, s * 6.975), 0.056, STEEL, 14)
    m.bent([[-0.42, 0.62, s * 6.78], [-0.42, 0.5, s * 6.96], [-0.3, 0.44, s * 6.88], [-0.26, 0.62, s * 6.75]], 0.016, black, 6, 0.06)
  }
  return m.build()
}

function truck() {
  const m = new Mass()
  const paint = { c: 0x33363a, r: 0.7, m: 0.35, d: 0.9 }
  const rusty = { c: 0x5a4334, r: 0.85, m: 0.3, d: 0.6 }
  const bright = { c: 0x8d8f90, r: 0.35, m: 0.75, d: 0.5 }
  for (const s of [1, -1]) {
    m.bent([[s * 0.52, 0.36, -1.12], [s * 0.52, 0.42, -0.75], [s * 0.52, 0.5, -0.45], [s * 0.52, 0.5, 0.45], [s * 0.52, 0.42, 0.75], [s * 0.52, 0.36, 1.12]], 0.062, paint, 8, 0.2)
    m.box(0.13, 0.05, 1.0, turn(s * 0.52, 0.565, 0), paint, 0.015)
    for (const z of [-0.95, 0.95]) {
      m.rod(vec(s * 0.46, WHEEL, z), vec(s * 0.66, WHEEL, z), 0.12, paint, 14)
      m.rod(vec(s * 0.66, WHEEL, z), vec(s * 0.69, WHEEL, z), 0.085, bright, 12)
    }
    for (const z of [-0.22, 0.22]) {
      m.tube(range(37).map((i) => vec(s * 0.78 + Math.cos((i / 6) * Math.PI) * 0.075, 0.42 + (i / 36) * 0.32, z + Math.sin((i / 6) * Math.PI) * 0.075)), 0.015, rusty, 4)
      m.rod(vec(s * 0.78, 0.4, z), vec(s * 0.78, 0.76, z), 0.035, { c: 0x202224, r: 0.6 }, 10)
    }
    m.box(0.3, 0.045, 0.72, turn(s * 0.72, 0.395, 0), paint, 0.012)
    m.box(0.3, 0.05, 0.72, turn(s * 0.7, 0.765, 0), paint, 0.012)
    m.box(0.085, 0.1, 0.86, turn(s * 0.797, 0.125, 0), rusty, 0.02)
    for (const z of [-0.36, -0.12, 0.12, 0.36]) m.box(0.1, 0.05, 0.13, turn(s * 0.797, 0.055, z), bright, 0.008)
    for (const z of [-0.3, 0.3]) {
      m.rod(vec(s * 0.797, 0.17, z), vec(s * 0.76, 0.39, z), 0.018, bright, 8)
      m.box(0.05, 0.09, 0.06, turn(s * 0.797, 0.2, z), paint, 0.01)
    }
    m.bent([[s * 0.8, 0.18, 0.1], [s * 0.9, 0.24, 0.05], [s * 0.86, 0.4, 0]], 0.012, { c: 0x141414, r: 0.7 }, 5, 0.06)
    for (const z of [-1, 1]) {
      m.bent([[s * 0.66, 0.72, z * 1.15], [s * 0.76, 0.5, z * 1.36], [s * 0.8, 0.11, z * 1.31]], 0.017, rusty, 6, 0.12)
      m.box(0.13, 0.16, 0.14, turn(s * 0.64, 0.72, z * 1.12), paint, 0.015)
      m.rod(vec(s * 0.36, 0.45, z * 0.22), vec(s * 0.36, 0.5, z * 0.7), 0.13, paint, 14)
    }
  }
  m.box(1.5, 0.12, 0.34, turn(0, 0.66, 0), paint, 0.03)
  m.rod(vec(0, 0.6, 0), vec(0, 0.8, 0), 0.17, bright, 20)
  for (const z of [-1.12, 1.12]) m.rod(vec(-0.52, 0.36, z), vec(0.52, 0.36, z), 0.045, paint, 10)
  for (const [s, z] of [[1, 0.45], [-1, -0.45]]) {
    m.rod(vec(s * 0.26, 0.42, z - 0.3), vec(s * 0.26, 0.42, z + 0.3), 0.2, paint, 18)
    for (const k of [-0.18, 0, 0.18]) m.add(new THREE.TorusGeometry(0.201, 0.01, 3, 14), turn(s * 0.26, 0.42, z + k), paint)
    m.rod(vec(s * 0.26, 0.42, z + (z > 0 ? 0.3 : -0.3)), vec(s * 0.12, WHEEL, z > 0 ? 0.86 : -0.86), 0.035, bright, 8)
    m.rod(vec(s * 0.26, 0.42, z - Math.sign(z) * 0.34), vec(s * 0.26, 0.42, z - Math.sign(z) * 0.38), 0.17, bright, 22)
    m.box(0.12, 0.16, 0.09, turn(s * 0.26, 0.6, z - Math.sign(z) * 0.36), rusty, 0.015)
  }
  return m.build()
}

function axle() {
  const m = new Mass()
  const worn = { c: 0x77797a, r: 0.36, m: 0.85 }
  const cast = { c: 0x4a4540, r: 0.8, m: 0.35 }
  const paint = { c: 0x5c5148, r: 0.75, m: 0.2 }
  for (const s of [1, -1]) {
    const lay = turn(s * 0.797, 0, 0, 0, 0, (-s * Math.PI) / 2)
    m.turned([[0.29, -0.055], [0.366, -0.055], [0.376, -0.045], [0.374, -0.034], [0.357, -0.024]], lay, worn, 30)
    m.turned([[0.357, -0.024], [0.352, -0.012], [WHEEL, 0.045]], lay, worn, 30)
    m.turned([[WHEEL, 0.045], [0.344, 0.051], [0.29, 0.051]], lay, cast, 30)
    m.turned([[0.29, 0.051], [0.285, 0.036], [0.262, 0.034], [0.258, 0.044], [0.185, 0.05], [0.178, 0.036], [0.12, 0.03], [0.116, 0.062], [0.095, 0.074], [0, 0.076]], lay, paint, 26)
    m.turned([[0.29, -0.055], [0.27, -0.035], [0.1, -0.03]], lay, cast, 26)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const at = (r: number, x: number, k = a) => vec(s * (0.797 + x), Math.sin(k) * r, Math.cos(k) * r)
      m.rod(at(0.222, 0.044), at(0.222, 0.062), 0.017, { c: 0x7b7269, r: 0.5, m: 0.5 }, 5)
      if (i % 2) m.rod(at(0.148, 0.03, a + 0.26), at(0.148, 0.038, a + 0.26), 0.02, DARK, 6)
    }
    for (let i = 0; i < 6; i++) m.rod(vec(s * 0.87, Math.sin(i * 1.047) * 0.07, Math.cos(i * 1.047) * 0.07), vec(s * 0.882, Math.sin(i * 1.047) * 0.07, Math.cos(i * 1.047) * 0.07), 0.01, STEEL, 5)
  }
  m.rod(vec(-0.76, 0, 0), vec(0.76, 0, 0), 0.06, cast, 14)
  m.add(new THREE.SphereGeometry(0.19, 12, 7).scale(0.9, 1, 1), turn(0.12, 0, 0), cast)
  m.rod(vec(-0.44, 0, 0), vec(-0.4, 0, 0), 0.24, { c: 0x7d7a76, r: 0.4, m: 0.7 }, 24)
  return m.build()
}

const [ARM, FORE_ARM] = [1.36, 1.56]
function scissors() {
  const paint = { c: 0xa02a1c, r: 0.42, m: 0.3 }
  const dark = { c: 0x34373a, r: 0.45, m: 0.6 }
  const lower = new Mass()
  for (const s of [-1, 1]) {
    lower.rod(vec(s * 0.44, 0, 0), vec(s * 0.37, 0, ARM), 0.03, paint, 10, 0.022)
    lower.rod(vec(s * 0.42, 0, 0.35), vec(s * -0.02, 0, 0.02), 0.012, paint, 6)
    lower.box(0.06, 0.1, 0.07, turn(s * 0.47, 0, 0), dark, 0.012)
  }
  lower.rod(vec(-0.54, 0, 0), vec(0.54, 0, 0), 0.032, paint, 12)
  lower.rod(vec(-0.41, 0, ARM), vec(0.41, 0, ARM), 0.017, paint, 10)
  for (const s of [-1, 1]) lower.rod(vec(s * 0.36, 0, ARM), vec(s * 0.41, 0, ARM), 0.034, dark, 10)
  const upper = new Mass()
  for (const s of [-1, 1]) {
    upper.rod(vec(s * 0.35, 0, 0), vec(s * 0.24, 0, FORE_ARM), 0.019, paint, 8, 0.015)
    upper.rod(vec(s * 0.345, 0, 0.06), vec(s * -0.26, 0, FORE_ARM * 0.8), 0.009, paint, 6)
  }
  upper.rod(vec(-0.27, 0, FORE_ARM * 0.8), vec(0.27, 0, FORE_ARM * 0.8), 0.01, paint, 6)
  upper.rod(vec(-0.3, 0, FORE_ARM), vec(0.3, 0, FORE_ARM), 0.014, dark, 8)
  const head = new Mass()
  for (const z of [-0.13, 0.13]) {
    head.bent([[-0.86, -0.17, z], [-0.72, -0.05, z], [-0.5, 0.0, z], [0.5, 0.0, z], [0.72, -0.05, z], [0.86, -0.17, z]], 0.013, paint, 8, 0.12)
    head.box(0.98, 0.022, 0.05, turn(0, 0.019, z), { c: 0x3a2f28, r: 0.4, m: 0.5 }, 0.006)
  }
  for (const s of [-1, 1]) {
    head.rod(vec(s * 0.4, -0.005, -0.13), vec(s * 0.4, -0.005, 0.13), 0.01, paint, 6)
    head.bent([[s * 0.26, -0.1, 0], [s * 0.26, -0.04, 0], [s * 0.4, -0.02, 0]], 0.012, dark, 6, 0.03)
    head.rod(vec(s * 0.26, -0.1, -0.06), vec(s * 0.26, -0.1, 0.06), 0.02, dark, 8)
  }
  const [low, up] = [lower.build(), upper.build()]
  return [low, low, up, up, head.build()]
}

const rounded = (x0: number, y0: number, x1: number, y1: number, r: number, path: THREE.Path = new THREE.Path()) => {
  path.moveTo(x0 + r, y0)
  path.lineTo(x1 - r, y0).quadraticCurveTo(x1, y0, x1, y0 + r)
  path.lineTo(x1, y1 - r).quadraticCurveTo(x1, y1, x1 - r, y1)
  path.lineTo(x0 + r, y1).quadraticCurveTo(x0, y1, x0, y1 - r)
  path.lineTo(x0, y0 + r).quadraticCurveTo(x0, y0, x0 + r, y0)
  return path
}
const trace = (path: THREE.Path, z: number, place = new THREE.Matrix4()) => path.getPoints(4).slice(0, -1).map((p) => vec(p.x, p.y, z).applyMatrix4(place))

const FLAPS = DOORS.flatMap(([z0, z1]) => {
  const [a, b] = [z0, z1].map((z) => skinAt(atSide(-1, z), 1.2, -0.058)[0].setY(0))
  const wide = a.distanceTo(b) / 4
  const along = b.clone().sub(a).normalize()
  return [1, -1].flatMap((way) => [false, true].map((second) => ({ hinge: way > 0 ? a : b, along, inside: vec(along.z, 0, -along.x), wide, way, second })))
})
const LIDS = DOORS.map(([z0, z1]) => {
  const [p] = skinAt(atSide(-1, (z0 + z1) / 2), 2.66, -INSET)
  return turn(p.x + 0.075, 2.67, (z0 + z1) / 2, 0, z1 > 5 ? 0.09 : z1 < 0 ? -0.09 : 0, -0.32)
})
const flapAt = ({ hinge, along, inside, wide, way, second }: (typeof FLAPS)[number], k: number) => {
  const [c, s] = [Math.cos(k * 1.43), Math.sin(k * 1.43)]
  const axis = along.clone().multiplyScalar(c).addScaledVector(inside, s * way * (second ? -1 : 1))
  const at = hinge.clone()
  if (second) at.addScaledVector(along, c * way * wide).addScaledVector(inside, s * wide)
  return new THREE.Matrix4().makeBasis(axis, vec(0, 1, 0), axis.clone().cross(vec(0, 1, 0))).setPosition(at)
}

function flaps(livery: Livery) {
  const paint = { c: livery.door, r: 0.36, m: 0.06, d: livery.dirt }
  return FLAPS.map(({ wide, way, second }) => {
    const [m, glass] = [new Mass(), new Mass()]
    const [x0, x1] = way > 0 ? [0.003, wide - 0.003] : [0.003 - wide, -0.003]
    const place = new THREE.Matrix4()
    const shape = new THREE.Shape()
    rounded(x0, 0.435, x1, 2.55, 0.02, shape)
    const holes = [[0.78, 1.36], [1.5, 2.44]].map(([y0, y1]) => rounded(x0 + 0.052, y0, x1 - 0.052, y1, 0.085))
    shape.holes.push(...holes)
    m.add(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -0.015), place, paint)
    for (const path of holes) for (const z of [-0.016, 0.016]) m.tube(trace(path, z), 0.011, RUBBER, 3, true)
    for (const [y0, y1] of [[0.78, 1.36], [1.5, 2.44]]) glass.add(new THREE.PlaneGeometry(x1 - x0 - 0.1, y1 - y0 + 0.004).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), place, { c: 0x33424a, a: 0.26 })
    const middle = (x0 + x1) / 2
    for (const z of [-0.017, 0.017]) {
      m.box(x1 - x0 - 0.05, 0.16, 0.005, turn(middle, 0.56, z), { c: 0x8a8d8c, r: 0.45, m: 0.6, d: 1 })
      m.box(x1 - x0 - 0.06, 0.012, 0.008, turn(middle, 0.7, z), { ...paint, c: 0xb9ad88 })
      for (const y of [0.5, 0.62]) for (const x of [x0 + 0.045, x1 - 0.045]) m.rod(vec(x, y, z - Math.sign(z) * 0.002), vec(x, y, z + Math.sign(z) * 0.005), 0.007, CHROME, 5)
    }
    for (const x of [x0, x1]) m.box(0.012, 2.1, 0.038, turn(x, 1.49, 0), RUBBER)
    const hinge = way > 0 ? x0 : x1
    for (const y of [0.62, 1.43, 2.36]) m.rod(vec(hinge, y - 0.06, 0.02), vec(hinge, y + 0.06, 0.02), 0.013, STEEL, 6)
    if (second) m.bent([[middle, 1.2, -0.015], [middle, 1.2, -0.07], [middle, 1.66, -0.07], [middle, 1.66, -0.015]], 0.011, CHROME, 7, 0.04)
    return { solid: m.build(), glass: glass.build() }
  })
}

const BINNACLE = turn(0.3, 1.735, 6.57, 0.36)
const GAUGES: [string, number, number][] = [['speed', 0, 0.17], ['amps', 0.165, 0.125], ['volts', -0.165, 0.125]]
const gauge = (x: number, off: number) => BINNACLE.clone().multiply(turn(x, 0, -0.052 - off, 0, Math.PI, 0))
const deskAt = (z: number) => 1.555 + (z - 6.16) * 0.12
const innerNose = (x: number, y: number) => skinAt(atFront(x), y, -INSET - 0.012)[0].z

function shellSeat() {
  const line: [number, number, number][] = [[0.226, -0.03, 0.17], [0.214, -0.004, 0.192], [0.16, 0, 0.207], [0.08, -0.008, 0.21], [-0.02, -0.012, 0.21], [-0.11, 0, 0.208], [-0.172, 0.036, 0.204], [-0.205, 0.092, 0.2], [-0.217, 0.13, 0.197], [-0.228, 0.172, 0.193], [-0.245, 0.25, 0.182], [-0.262, 0.34, 0.165], [-0.276, 0.42, 0.147], [-0.283, 0.46, 0.13]]
  const columns = [-1, -0.8, -0.56, -0.28, 0, 0.28, 0.56, 0.8, 1]
  const at = (i: number, c: number, deep: number) => {
    const [z, y, half] = line[i]
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]
    const [dz, dy] = [b[0] - a[0], b[1] - a[1]]
    const size = Math.hypot(dz, dy)
    const [nz, ny] = [dy / size, -dz / size]
    const lift = (0.034 * Math.abs(c) ** 3.2 + 0.01 * c * c) * [0, 0.35, 0.8, 1][Math.min(i, 3)] - deep
    return vec(c * half, y + ny * lift, z + nz * lift)
  }
  const position: number[] = []
  const index: number[] = []
  for (const deep of [0, 0.011]) {
    const base = position.length / 3
    for (let i = 0; i < line.length; i++) for (const c of columns) position.push(...at(i, c, deep).toArray())
    for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < 8; k++) {
      if (i === 8 && k > 1 && k < 6) continue
      const [a, b, c, d] = [base + i * 9 + k, base + i * 9 + k + 1, base + (i + 1) * 9 + k, base + (i + 1) * 9 + k + 1]
      index.push(...(deep ? [a, c, b, b, c, d] : [a, b, c, b, d, c]))
    }
  }
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  const rows = range(line.length)
  const edge = [...rows.map((i) => at(i, -1, 0.005)), ...columns.slice(1, -1).map((c) => at(line.length - 1, c, 0.005)), ...[...rows].reverse().map((i) => at(i, 1, 0.005)), ...[...columns].reverse().slice(1, -1).map((c) => at(0, c, 0.005))]
  const slot = [...columns.slice(2, 7).map((c) => at(9, c, 0.005)), ...columns.slice(2, 7).reverse().map((c) => at(8, c, 0.005))]
  return { shape, edge, slot }
}

const VAULT = range(120).map((i) => skinAt(atSide(1, 0), mix(2.6, TOP - 0.002, i / 119), -INSET)[0])
const vault = (x: number) => VAULT.reduce((best, p) => (Math.abs(p.x - Math.abs(x)) < Math.abs(best.x - Math.abs(x)) ? p : best)).y

function saloon() {
  const m = new Mass(true)
  const beige = { c: 0xb8956a, r: 0.5 }
  const deep = { c: 0xa58259, r: 0.55 }
  const cream = { c: 0xd9d2bd, r: 0.55 }
  const chrome = { c: 0xb9bfc2, r: 0.25, m: 0.55 }
  const bracket = { c: 0x8f9699, r: 0.4, m: 0.5 }
  const grey = { c: 0x4b5357, r: 0.6 }
  const black = { c: 0x17181a, r: 0.6 }
  const holes = [...PANES, ...DOORWAYS]
  patch(m, grid(holes, 0, AROUND, 0.42), () => [FLOOR - 0.02, 1.05, 1.25, 1.45, 1.55, SILL, 1.85, 2.15, HEAD, 2.6, 2.66, 2.74, 2.82, 2.89, 2.94, 2.98, 3.01, 3.032, TOP], holes, -INSET, true, (row) => (row < 1 ? grey : row < 9 ? beige : cream))
  const trail = around(0, AROUND, 0.42)
  const runs = (skip: Hole[]) => {
    const out: number[][] = [[]]
    for (const u of grid(skip, 0, AROUND, 0.42)) {
      if (skip.some((h) => u > h.u0 + 1e-3 && u < h.u1 - 1e-3)) {
        if (out[out.length - 1].length) out.push([])
      } else out[out.length - 1].push(u)
    }
    return out.filter((run) => run.length > 1)
  }
  for (const run of runs(DOORWAYS)) {
    sweep(m, run, [[1.545, -INSET], [1.55, -INSET - 0.05], [1.575, -INSET - 0.055], [1.588, -INSET - 0.04], [1.588, -INSET]], deep, true)
    sweep(m, run, [[1.0, -INSET], [1.0, -INSET - 0.012], [1.04, -INSET - 0.012], [1.04, -INSET]], bracket, true)
  }
  sweep(m, trail, [[2.59, -INSET], [2.592, -INSET - 0.02], [2.62, -INSET - 0.024], [2.632, -INSET]], deep, true)
  for (const h of PANES) {
    gasket(m, h, 0.019, -INSET - 0.002, black)
    gasket(m, h, 0.007, -INSET - 0.008, { c: 0x2f3133, r: 0.5 }, 0.014)
  }
  for (const h of DOORWAYS) {
    const points: [number, number][] = [[h.u0, 0.88], [h.u0, 1.6], [h.u0, 2.5], [h.u0 + 0.05, 2.56], [h.u1 - 0.05, 2.56], [h.u1, 2.5], [h.u1, 1.6], [h.u1, 0.88]]
    m.tube(points.map(([u, y]) => skinAt(u, y, -INSET - 0.004)[0]), 0.015, bracket, 5)
  }
  for (const [way, list] of [[1, LEFT], [-1, RIGHT]] as const) for (const [a, b] of list) for (const z of [a - 0.04, b + 0.04]) for (const y of [1.12, 1.3, 1.48]) m.box(0.014, 0.014, 0.006, face(atSide(way, z), y, -INSET - 0.002), bracket)
  for (const z of [...range(8).map((i) => -5.05 + i * 1.4), 5.9]) m.tube(range(17).map((i) => {
    const a = i / 16
    return skinAt(atSide(a < 0.5 ? 1 : -1, z), 2.63 + 0.42 * Math.sin(Math.min(a, 1 - a) * Math.PI), -INSET - 0.002)[0]
  }), 0.011, { c: 0xc3bca6, r: 0.45 }, 5)
  for (const s of [-1, 1]) {
    m.box(0.09, 0.02, 10.9, turn(s * 0.36, 2.965, -0.35), { c: 0xc9c2ac, r: 0.5 }, 0.006)
    for (let z = -5.5; z < 5; z += 0.35) m.box(0.012, 0.004, 0.012, turn(s * 0.36, 2.954, z), bracket)
  }
  for (const z of LAMPS_Z) {
    m.box(0.3, 0.05, 0.66, turn(0, 2.962, z), { c: 0xc9c4b2, r: 0.4, e: 0.3 }, 0.015)
    for (const d of [-0.32, 0.32]) m.box(0.27, 0.05, 0.03, turn(0, 2.925, z + d), bracket, 0.008)
    for (const s of [-1, 1]) m.box(0.012, 0.03, 0.62, turn(s * 0.135, 2.935, z), bracket)
  }
  for (const z of [-3.6, 2.0]) {
    m.tube(trace(rounded(-0.31, -0.3, 0.31, 0.3, 0.06), 0, turn(0, 2.972, z, Math.PI / 2)), 0.017, bracket, 5, true)
    m.box(0.58, 0.016, 0.56, turn(0, 2.975, z), { c: 0xb9b5a6, r: 0.4 }, 0.006)
    m.bent([[-0.1, 2.968, z], [-0.1, 2.93, z], [0.1, 2.93, z], [0.1, 2.968, z]], 0.008, black, 6, 0.02)
    m.box(0.05, 0.02, 0.07, turn(0.24, 2.96, z), { c: 0xa3251a, r: 0.35 }, 0.006)
  }
  for (const s of [-1, 1]) for (const z of [-4.3, -1.5, 1.3]) m.turned([[0.078, 0], [0.072, 0.012], [0.052, 0.018], [0, 0.012]], face(atSide(s, z), 2.9, -INSET).multiply(turn(0, 0, 0, -Math.PI / 2)), { c: 0xaeb1ac, r: 0.4, m: 0.3 }, 18)

  for (const x of [0.27, -0.7]) {
    m.rod(vec(x, 2.6, -5.85), vec(x, 2.6, x > 0 ? 5.18 : 4.42), 0.017, chrome, 9)
    for (const z of [-5.82, -4.41, -3.38, -1.82, -0.24, 1.5, 3.16, 4.4]) {
      m.rod(vec(x, 2.6, z), vec(x, vault(x), z), 0.012, bracket, 6)
      m.rod(vec(x, vault(x) - 0.03, z), vec(x, vault(x) + 0.03, z), 0.032, bracket, 10)
      m.rod(vec(x, 2.6, z - 0.035), vec(x, 2.6, z + 0.035), 0.026, bracket, 8)
    }
    for (let z = -5.2; z < 4.3; z += 0.62) {
      if (POSTS.some(([px, pz]) => px === x && Math.abs(pz - z) < 0.2)) continue
      const swing = (noise(z, x) - 0.5) * 0.12
      const place = turn(x, 2.6, z, swing)
      m.box(0.024, 0.16, 0.006, place.clone().multiply(turn(0, -0.09, 0)), black)
      m.tube([[0, -0.165], [0.062, -0.28], [-0.062, -0.28]].map(([a, b]) => vec(0, b, a).applyMatrix4(place)), 0.008, { c: 0xd4cdb8, r: 0.35 }, 6, true)
    }
  }
  POSTS.forEach(([x, z], i) => {
    m.rod(vec(x, FLOOR, z), vec(x, vault(x), z), 0.017, chrome, 10)
    m.turned([[0.045, 0], [0.043, 0.012], [0.022, 0.03]], turn(x, FLOOR, z), bracket, 14)
    m.rod(vec(x, 2.565, z), vec(x, 2.635, z), 0.026, bracket, 10)
    if (i > 5 && i % 2) return
    const inward = x > 0 ? 0 : Math.PI / 2
    m.box(0.052, 0.085, 0.05, turn(x, 1.98, z, 0, inward), { c: 0xc9a514, r: 0.4 }, 0.01)
    m.rod(vec(x, 1.985, z).add(vec(Math.sin(inward) * 0.02, 0, Math.cos(inward) * -0.02)), vec(x, 1.985, z).add(vec(Math.sin(inward) * 0.034, 0, Math.cos(inward) * -0.034)), 0.016, { c: 0xb3190f, r: 0.3, e: 0.3 }, 14)
  })
  const rail = { c: 0xa9865c, r: 0.4 }
  for (const [z0, z1] of DOORS) {
    for (const z of [z0 - 0.08, z1 + (z1 > 5 ? -2 : 0.09)]) {
      if (z < z0 - 0.5) continue
      const { x } = skinAt(atSide(-1, z), 1.4, -INSET + 0.005)[0]
      m.rod(vec(x, 1.72, z), vec(-0.7, 1.72, z), 0.016, rail, 8)
      m.rod(vec(-0.7, 1.69, z), vec(-0.7, 1.75, z), 0.025, rail, 10)
      m.box(-0.75 - x, 0.62, 0.014, turn((x - 0.75) / 2, 1.3, z), beige, 0.004)
      m.rod(vec(x, 1.0, z), vec(-0.7, 1.0, z), 0.012, rail, 6)
    }
    const lid = LIDS[DOORS.findIndex(([z]) => z === z0)]
    const long = z1 - z0
    m.box(0.11, 0.2, long + 0.1, lid, beige, 0.02)
    for (const z of [0.1 - long / 2, long / 2 - 0.1]) m.box(0.01, 0.12, 0.05, lid.clone().multiply(turn(0.055, 0, z)), bracket)
    m.box(0.02, 0.04, 0.03, lid.clone().multiply(turn(0.06, 0.05, long / 2 - 0.18)), { c: 0xa3251a, r: 0.3, e: 0.2 }, 0.008)
  }

  const { shape, edge, slot } = shellSeat()
  const seat = (x: number, z: number, way: number, seed: number) => {
    const place = turn(x, 1.36, z, 0, way)
    const old = noise(seed, 2.7) > 0.8
    const paint = old ? { c: 0x565e62, r: 0.42 } : { c: noise(seed, 5) > 0.5 ? 0xa31622 : 0x94131d, r: 0.28 }
    m.add(shape, place, paint)
    m.tube(edge.map((p) => p.clone().applyMatrix4(place)), 0.0075, { c: old ? 0x8a9092 : 0xb8626a, r: 0.5 }, 5, true)
    m.tube(slot.map((p) => p.clone().applyMatrix4(place)), 0.0065, paint, 4, true)
    m.bent([[-0.15, -0.06, -0.2], [-0.15, 0.1, -0.245], [-0.14, 0.3, -0.283], [-0.12, 0.47, -0.303], [-0.085, 0.575, -0.315], [0.085, 0.575, -0.315], [0.12, 0.47, -0.303], [0.14, 0.3, -0.283], [0.15, 0.1, -0.245], [0.15, -0.06, -0.2]].map((p) => vec(p[0], p[1], p[2]).applyMatrix4(place).toArray() as Spot), 0.0135, { c: 0xa9adae, r: 0.32, m: 0.6 }, 8, 0.05)
    for (const k of [0, 1, 2]) {
      const t = noise(seed, k + 11)
      m.add(new THREE.PlaneGeometry(0.02 + noise(seed, k) * 0.05, 0.004).rotateZ((noise(seed, k + 4) - 0.5) * 2).rotateX(-0.2), place.clone().multiply(turn((t - 0.5) * 0.24, 0.24 + noise(seed, k + 7) * 0.16, -0.2405 - (noise(seed, k + 7) * 0.16) * 0.2)), { c: 0xc98c8c, r: 0.6 })
    }
    for (const s of [-0.12, 0.12]) m.box(0.03, 0.05, 0.34, place.clone().multiply(turn(s, -0.045, -0.01)), black)
  }
  const heater = (x: number, z: number, w: number, d: number) => {
    m.box(w, 0.385, d, turn(x, FLOOR + 0.2, z), grey, 0.012)
    m.box(w + 0.02, 0.014, d + 0.02, turn(x, FLOOR + 0.398, z), { c: 0x5d6569, r: 0.5, m: 0.2 }, 0.004)
    const inner = x > 0 ? -1 : 1
    for (let y = FLOOR + 0.09; y < FLOOR + 0.3; y += 0.034) m.box(0.008, 0.012, d - 0.12, turn(x + (inner * w) / 2, y, z, 0, 0, inner * 0.5), { c: 0x23282a, r: 0.7 })
    for (const s of [-1, 1]) m.box(0.01, 0.02, 0.05, turn(x + (inner * w) / 2, FLOOR + 0.35, z + s * d * 0.32), bracket)
  }
  DOUBLES.forEach((z, i) => {
    heater(0.775, z - 0.02, 0.82, 0.42)
    for (const [k, x] of [0.53, 0.96].entries()) seat(x, z, 0, i * 2 + k)
  })
  SINGLES.forEach((z, i) => {
    heater(-0.95, z - 0.02, 0.4, 0.42)
    seat(-0.95, z, 0, 40 + i)
  })
  m.box(1.72, 0.385, 0.54, turn(0, FLOOR + 0.2, -6.13), grey, 0.012)
  TAIL.forEach((x, i) => seat(x, -6.12, 0, 60 + i))
  heater(0.8, 0.76, 0.42, 0.46)
  seat(TATRA.conductor.at[0], TATRA.conductor.at[2], TATRA.conductor.turn, 77)
  m.box(0.2, 0.26, 0.12, turn(0.55, 1.5, 0.52), { c: 0x5b3a22, r: 0.6 }, 0.03)
  m.bent([[0.5, 1.62, 0.52], [0.5, 1.8, 0.52], [0.6, 1.8, 0.52], [0.6, 1.62, 0.52]], 0.008, black, 6, 0.04)

  const [vx, vz] = [-0.7, 1.49]
  m.box(0.13, 0.2, 0.07, turn(vx + 0.02, 1.72, vz - 0.07, 0.15), { c: 0x1b2430, r: 0.35 }, 0.02)
  m.box(0.1, 0.075, 0.008, turn(vx + 0.02, 1.757, vz - 0.102, 0.15), { c: 0x2f86c9, r: 0.2, e: 0.9 }, 0.003)
  m.rod(vec(vx + 0.05, 1.655, vz - 0.1), vec(vx + 0.05, 1.655, vz - 0.108), 0.012, { c: 0x2fae4e, r: 0.3, e: 0.9 }, 12)
  m.box(0.05, 0.06, 0.06, turn(vx, 1.72, vz - 0.03), black)
  m.box(0.1, 0.16, 0.08, turn(-0.7, 1.72, -0.09, 0, 0.1), { c: 0xb94a16, r: 0.45 }, 0.015)
  m.box(0.05, 0.012, 0.03, turn(-0.7, 1.8, -0.12), black)

  const thick = { depth: 0.036, bevelEnabled: false, curveSegments: 6 }
  const inner = range(60).map((i) => mix(FLOOR, TOP - 0.004, Math.sin(((i / 59) * Math.PI) / 2))).map((y) => skinAt(atSide(1, WALL), y, -INSET + 0.006)[0])
  const crown = inner.filter((p) => p.y > 2.55)
  const beside = (x: number) => crown.reduce((best, p) => (Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best)).y
  const wall = new THREE.Shape()
  wall.moveTo(-0.04, FLOOR)
  for (const p of inner) wall.lineTo(p.x, p.y)
  for (const p of [...crown].reverse()) if (p.x < 0.62) wall.lineTo(-p.x, p.y)
  wall.lineTo(-0.62, beside(0.62))
  wall.lineTo(-0.62, 2.36)
  wall.quadraticCurveTo(-0.62, 2.42, -0.56, 2.42)
  wall.lineTo(-0.1, 2.42)
  wall.quadraticCurveTo(-0.04, 2.42, -0.04, 2.36)
  wall.closePath()
  m.add(new THREE.ExtrudeGeometry(wall, thick), turn(0, 0, WALL - 0.018), beige)
  const slant = skinAt(atSide(-1, 5.8), 1.4, -INSET)[0]
  const width = Math.hypot(slant.x + 0.62, slant.z - WALL)
  const screen = turn(-0.62, 0, WALL, 0, Math.PI + Math.atan2(slant.z - WALL, -0.62 - slant.x))
  const leaf = new THREE.Shape([[0, FLOOR], [width, FLOOR], [width, 2.62], [width * 0.8, 2.72], [width * 0.45, 2.86], [0, beside(0.62)]].map(([x, y]) => new THREE.Vector2(x, y)))
  const eye = rounded(width * 0.36, 1.5, width * 0.8, 2.42, 0.1)
  leaf.holes.push(eye)
  m.add(new THREE.ExtrudeGeometry(leaf, thick).translate(0, 0, -0.018), screen, beige)
  for (const z of [-0.02, 0.02]) m.tube(trace(eye, z, screen), 0.014, black, 5, true)
  for (const x of [-0.05, -0.61]) for (const z of [WALL - 0.022, WALL + 0.022]) m.rod(vec(x, FLOOR, z), vec(x, 2.38, z), 0.012, deep, 6)
  const flat = (path: THREE.Path, radius: number, paint: Paint) => m.tube(trace(path, WALL - 0.02), radius, paint, 5, true)
  flat(rounded(0.36, 1.46, 1.02, 2.42, 0.09), 0.009, deep)
  m.box(0.6, 0.9, 0.008, turn(0.69, 1.94, WALL - 0.021), { c: 0xb18e63, r: 0.45 }, 0.003)
  for (const x of [0.48, 0.9]) m.box(0.06, 0.02, 0.014, turn(x, 2.425, WALL - 0.024), deep)
  flat(rounded(0.03, 1.42, 0.27, 1.86, 0.05), 0.008, deep)
  m.box(0.44, 0.4, 0.05, turn(0.7, 1.16, WALL - 0.04), beige, 0.008)
  m.tube(trace(rounded(0.5, 0.98, 0.9, 1.34, 0.01), WALL - 0.066), 0.005, deep, 4, true)
  m.rod(vec(0.56, 1.16, WALL - 0.064), vec(0.56, 1.16, WALL - 0.078), 0.014, bracket, 10)
  m.rod(vec(1.13, 1.9, WALL - 0.07), vec(-0.02, 1.9, WALL - 0.07), 0.016, rail, 8)
  for (const x of [1.1, 0.33, 0.0]) {
    m.rod(vec(x, 1.9, WALL - 0.07), vec(x, 1.9, WALL - 0.015), 0.012, rail, 6)
    m.box(0.05, 0.08, 0.012, turn(x, 1.9, WALL - 0.024), rail, 0.004)
  }
  m.rod(vec(0.86, 2.62, WALL - 0.018), vec(0.86, 2.62, WALL - 0.034), 0.098, deep, 30)
  for (let r = 0; r < 4; r++) for (let i = 0; i < r * 6 + 1; i++) m.rod(vec(0.86 + Math.cos((i / (r * 6 || 1)) * 6.283) * r * 0.023, 2.62 + Math.sin((i / (r * 6 || 1)) * 6.283) * r * 0.023, WALL - 0.03), vec(0.86 + Math.cos((i / (r * 6 || 1)) * 6.283) * r * 0.023, 2.62 + Math.sin((i / (r * 6 || 1)) * 6.283) * r * 0.023, WALL - 0.0352), 0.0055, black, 6)
  m.tube(trace(rounded(-0.005, 1.94, 0.3, 2.4, 0.004), WALL - 0.028), 0.012, { c: 0x9a774c, r: 0.5 }, 4, true)
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) m.box(0.02, 0.012, 0.004, turn(0.32 - i * 0.07, 2.62 + k * 0.022, WALL - 0.02), black)
  for (const [k, x] of [[0, 1.12], [1, 0.32], [2, -0.02]]) for (let i = 0; i < 8; i++) m.box(0.013, 0.013, 0.006, turn(x + (k ? 0 : -0.02), 1.02 + i * 0.2, WALL - 0.02), deep)
  m.bent([[0.1, 1.2, 0.02], [0.1, 1.2, 0.07], [0.1, 1.9, 0.07], [0.1, 1.9, 0.02]].map(([x, y, z]) => vec(x, y, z).applyMatrix4(screen).toArray() as Spot), 0.014, rail, 7, 0.04)

  const dash = { c: 0x34393b, r: 0.5, m: 0.25 }
  const panel = { c: 0x474e51, r: 0.45, m: 0.3 }
  const knob = { c: 0x0f1011, r: 0.35 }
  const columns = range(21).map((i) => mix(-0.99, 0.99, i / 20))
  const lipZ = (x: number) => Math.min(6.16, innerNose(x, 1.56) - 0.04)
  for (let i = 0; i < 20; i++) {
    const [a, b] = [columns[i], columns[i + 1]]
    const p = (x: number, t: number) => {
      const z = mix(lipZ(x), innerNose(x, 1.6), t)
      return vec(x, deskAt(z), z)
    }
    for (let k = 0; k < 4; k++) m.quad(p(b, k / 4), p(a, k / 4), p(a, (k + 1) / 4), p(b, (k + 1) / 4), panel)
    const [q, r] = [p(a, 0), p(b, 0)]
    m.quad(q, r, r.clone().add(vec(0, -0.09, 0.02)), q.clone().add(vec(0, -0.09, 0.02)), dash)
    const knees = (a + b) / 2 > 0.0 && (a + b) / 2 < 0.7
    const back = (x: number) => (knees ? 6.56 : lipZ(x) + 0.04)
    m.quad(vec(b, FLOOR, Math.min(back(b), innerNose(b, 1))), vec(a, FLOOR, Math.min(back(a), innerNose(a, 1))), vec(a, 1.48, Math.min(back(a), innerNose(a, 1.4))), vec(b, 1.48, Math.min(back(b), innerNose(b, 1.4))), dash)
  }
  m.tube(columns.map((x) => vec(x, deskAt(lipZ(x)), lipZ(x))), 0.016, { c: 0x1c1e1f, r: 0.5 }, 8)
  for (const x of [0.0, 0.7]) m.box(0.012, 0.6, 0.4, turn(x, 1.19, 6.38), dash)
  m.box(0.72, 0.26, 0.1, BINNACLE, { c: 0x25292a, r: 0.45, m: 0.3 }, 0.03)
  m.box(0.74, 0.02, 0.17, BINNACLE.clone().multiply(turn(0, 0.128, -0.04)), knob, 0.008)
  m.box(0.6, 0.12, 0.08, turn(0.3, 1.635, 6.62), dash)
  for (const [, x, size] of GAUGES) m.add(new THREE.TorusGeometry(size / 2 + 0.004, 0.0065, 8, 30), gauge(x, 0.004), CHROME)
  for (const [k, tone] of [0x2fae4e, 0xd7a21a, 0xc4281c, 0x2f6fc9, 0xd7a21a, 0xc4281c].entries()) {
    const at = gauge(-0.25 + k * 0.1, 0).multiply(turn(0, 0.098, 0, Math.PI / 2))
    m.turned([[0.013, 0], [0.013, 0.006], [0.009, 0.008]], at, CHROME, 12)
    m.turned([[0.009, 0.007], [0.006, 0.012], [0, 0.013]], at, { c: tone, r: 0.2, e: k === 0 ? 0.98 : 0.35 }, 12)
  }
  const toggles = (x0: number, z: number, count: number, gap: number, seed: number) => range(count).forEach((i) => {
    const x = x0 - i * gap
    const y = deskAt(z)
    const up = noise(i, seed) > 0.5 ? 1 : -1
    m.turned([[0.013, 0], [0.012, 0.006], [0.006, 0.008]], turn(x, y, z), CHROME, 10)
    m.rod(vec(x, y + 0.005, z), vec(x, y + 0.034, z + up * 0.012), 0.0035, CHROME, 7, 0.0055)
  })
  toggles(0.655, 6.31, 8, 0.05, 3)
  toggles(0.655, 6.24, 8, 0.05, 5)
  toggles(-0.1, 6.42, 5, 0.05, 9)
  for (let i = 0; i < 7; i++) m.turned([[0.011, 0], [0.011, 0.005], [0.007, 0.01], [0, 0.012]], turn(0.63 - i * 0.05, deskAt(6.42), 6.42), { c: [0xc4281c, 0xd7a21a, 0x2fae4e][i % 3], r: 0.2, e: i % 3 === 2 ? 0.98 : 0.3 }, 12)
  for (let i = 0; i < 3; i++) for (const [k, tone] of [0x2a8f46, 0xa8231a].entries()) {
    const at = turn(-0.12 - i * 0.075, deskAt(6.24 + k * 0.07), 6.24 + k * 0.07)
    m.turned([[0.023, 0], [0.023, 0.008], [0.018, 0.01]], at, CHROME, 16)
    m.turned([[0.018, 0.008], [0.017, 0.02], [0.012, 0.024], [0, 0.025]], at, { c: tone, r: 0.3, e: 0.25 }, 16)
  }
  m.turned([[0.03, 0], [0.028, 0.02], [0.014, 0.024], [0.014, 0.04], [0.036, 0.048], [0.034, 0.062], [0, 0.07]], turn(0.78, deskAt(6.25), 6.25), { c: 0x191a1b, r: 0.3 }, 22)
  m.turned([[0.032, 0], [0.03, 0.025], [0.012, 0.03], [0, 0.03]], turn(0.86, deskAt(6.32), 6.32), knob, 18)
  m.rod(vec(0.86, deskAt(6.32) + 0.02, 6.32), vec(0.83, deskAt(6.32) + 0.05, 6.23), 0.008, CHROME, 8)
  m.add(new THREE.SphereGeometry(0.017, 12, 8), turn(0.83, deskAt(6.32) + 0.05, 6.23), knob)
  m.tube(range(10).map((i) => vec(-0.02 + Math.sin(i / 3) * 0.05, deskAt(6.45) + i * 0.028, 6.45 - i * 0.018)), 0.006, { c: 0x2b2e30, r: 0.4, m: 0.5 }, 7)
  m.rod(vec(-0.013, 1.835, 6.29), vec(-0.013, 1.865, 6.25), 0.015, knob, 12)
  m.box(0.24, 0.1, 0.16, turn(-0.52, 1.66, 6.47, 0.25), { c: 0x1d2022, r: 0.4 }, 0.012)
  m.box(0.12, 0.045, 0.006, turn(-0.49, 1.672, 6.386, 0.25), { c: 0x3a8a5a, r: 0.2, e: 0.7 })
  for (let i = 0; i < 4; i++) m.rod(vec(-0.44 - i * 0.045, 1.625, 6.4), vec(-0.44 - i * 0.045, 1.622, 6.388), 0.008, bracket, 8)
  m.box(0.16, 0.06, 0.05, turn(-0.72, 1.6, 6.3, 0, 0.4), knob, 0.02)
  m.tube(range(24).map((i) => vec(-0.66 + Math.cos(i * 1.2) * 0.012, 1.56 - i * 0.012, 6.12 + Math.sin(i * 1.2) * 0.012)), 0.004, knob, 5)

  m.box(0.76, 0.05, 0.42, turn(0.35, 0.95, 6.36, -0.22), { c: 0x2b2f30, r: 0.7, m: 0.2 })
  for (let i = 0; i < 9; i++) m.box(0.7, 0.006, 0.01, turn(0.35, 0.938 + i * 0.0094, 6.18 + i * 0.042, -0.22), bracket)
  m.box(0.08, 0.02, 0.2, turn(0.6, 1.02, 6.36, -0.4), { c: 0x6f7476, r: 0.4, m: 0.6 }, 0.006)
  m.box(0.4, 0.5, 0.24, turn(-0.72, 1.16, 5.98, 0, -0.35), { c: 0x6c7476, r: 0.5, m: 0.2 }, 0.02)
  for (let i = 0; i < 9; i++) m.box(0.3, 0.014, 0.012, turn(-0.76, 1.0 + i * 0.036, 5.866, 0, -0.35), black)
  const cloth = { c: 0x3a3230, r: 0.85 }
  m.turned([[0.21, 0], [0.2, 0.02], [0.07, 0.04], [0.06, 0.14], [0.06, 0.34]], turn(0.3, FLOOR, 5.62), dash, 20)
  m.box(0.46, 0.11, 0.46, turn(0.3, 1.335, 5.66), cloth, 0.045)
  m.box(0.45, 0.56, 0.1, turn(0.3, 1.7, 5.4, -0.12), cloth, 0.045)
  m.box(0.27, 0.16, 0.08, turn(0.3, 2.06, 5.35, -0.12), cloth, 0.035)
  m.box(0.4, 0.02, 0.4, turn(0.3, 1.27, 5.66), dash)
  for (const s of [-1, 1]) m.rod(vec(0.3 + s * 0.23, 1.32, 5.5), vec(0.3 + s * 0.21, 1.66, 5.4), 0.012, bracket, 8)
  m.box(0.52, 0.2, 0.012, turn(0.4, 2.53, innerNose(0.4, 2.53) - 0.09, 0.5), { c: 0x2f5a46, r: 0.35 }, 0.004)
  m.rod(vec(0.12, 2.62, innerNose(0.12, 2.62) - 0.06), vec(0.68, 2.62, innerNose(0.68, 2.62) - 0.06), 0.009, bracket, 8)
  m.box(0.3, 0.12, 0.2, turn(-0.3, 2.74, 6.05), { c: 0x54595a, r: 0.45, m: 0.3 }, 0.015)
  for (let i = 0; i < 6; i++) m.rod(vec(-0.19 - i * 0.045, 2.72, 5.95), vec(-0.19 - i * 0.045, 2.72, 5.93), 0.01, i % 2 ? knob : { c: 0xc9c2a8, r: 0.4 }, 8)
  m.box(0.54, 0.62, 0.05, turn(0.72, 2.0, WALL + 0.045), { c: 0x8c7452, r: 0.5 }, 0.01)
  for (let i = 0; i < 10; i++) for (const y of [2.2, 1.98, 1.76]) m.box(0.028, 0.06, 0.03, turn(0.93 - i * 0.046, y, WALL + 0.08), i % 4 ? { c: 0xd9d4c4, r: 0.4 } : knob, 0.004)
  m.rod(vec(-0.6, 2.33, WALL + 0.03), vec(-0.04, 2.33, WALL + 0.03), 0.008, chrome, 8)
  for (let i = 0; i < 7; i++) m.tube(range(8).map((k) => vec(-0.58 + i * 0.022 + Math.sin(k + i) * 0.006, mix(2.33, 1.05, k / 7), WALL + 0.036 + (i % 2) * 0.03)), 0.017, { c: i % 2 ? 0xb89a2a : 0xa68a22, r: 0.9 }, 5)
  const slush = { c: 0x7a7e84, r: 0.25 }
  for (const [x, z] of [[-0.5, 4.9], [-0.5, 0.7], [-0.5, -5.0], [-0.2, 2.6], [-0.25, -2.4]]) for (let i = 0; i < 16; i++) {
    const r = 0.005 + noise(i, 7) * 0.017
    m.add(new THREE.SphereGeometry(r, 7, 1, 0, Math.PI * 2, 0, Math.PI / 2), turn(x + (noise(i, x) - 0.5) * 0.4, FLOOR - 0.001, z + (noise(i, z) - 0.5) * 0.9, 0, i, 0).scale(vec(1.5, 0.14, 1)), slush)
  }
  return m.build()
}

function moving() {
  const needle = new Mass()
  needle.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.014, -0.0035, 0, 0.056, -0.0008, 0, 0.056, 0.0008, 0, -0.014, 0.0035, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)).setIndex([0, 1, 2, 0, 2, 3]), new THREE.Matrix4(), { c: 0xff7a26, r: 0.4, e: 0.95 })
  needle.rod(vec(0, 0, -0.002), vec(0, 0, 0.004), 0.009, { c: 0x1a1b1c, r: 0.4 }, 14)
  const pedal = new Mass()
  pedal.box(0.095, 0.02, 0.21, turn(0, 0.02, 0.105), { c: 0x6f7476, r: 0.4, m: 0.6, e: 0.06 }, 0.006)
  for (let i = 0; i < 7; i++) pedal.box(0.08, 0.008, 0.012, turn(0, 0.034, 0.025 + i * 0.027), { c: 0x141516, r: 0.8 })
  pedal.rod(vec(-0.055, 0.01, 0), vec(0.055, 0.01, 0), 0.01, { c: 0x3a3d3f, r: 0.5, m: 0.5 }, 8)
  const [thin, plate] = [needle.build(), pedal.build()]
  return [thin, thin, thin, plate, plate]
}

function floorboards() {
  const m = new Mass(true)
  const white = { c: 0xffffff, r: 0.5 }
  const edge = around(BACK * STEP, FORE * STEP, 0.2).map((u) => skinAt(u, FLOOR, -0.03)[0])
  const half = (z: number) => {
    const i = Math.max(1, edge.findIndex((p) => p.z >= z))
    return mix(edge[i - 1].x, edge[i].x, clamp((z - edge[i - 1].z) / (edge[i].z - edge[i - 1].z || 1), 0, 1))
  }
  const [back, front] = [edge[0].z + 0.002, edge[edge.length - 1].z - 0.002]
  const zs = [back, back + 0.02, back + 0.06, back + 0.14, back + 0.3, back + 0.6, front - 0.6, front - 0.3, front - 0.14, front - 0.06, front - 0.02, front, ...DOORS.flat()].sort((a, b) => a - b)
  for (const [z0, z1] of zs.slice(1).map((z, i) => [zs[i], z])) {
    const door = DOORS.some(([a, b]) => (z0 + z1) / 2 > a && (z0 + z1) / 2 < b)
    const [nx, nz] = [6, Math.ceil((z1 - z0) / 0.3)]
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const at = (k: number, n: number) => {
        const z = mix(z0, z1, n / nz)
        return vec(mix(door ? WELL : -half(z), half(z), k / nx), FLOOR, z)
      }
      const corners = [at(a, b + 1), at(a + 1, b + 1), at(a + 1, b), at(a, b)].map((v) => m.vert(v.x, v.y, v.z, 0, 1, 0, white, (v.x + 1.25) / 2.5, (v.z + 7) / 14))
      m.index.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3])
    }
  }
  return m.build()
}

function notices() {
  const m = new Mass(true)
  const white = { c: 0xffffff, r: 0.6 }
  const paper = (at: Spot, facing: number, width: number, name: string, tilt = 0) => card(m, turn(...at, 0, facing, tilt), width, NOTES[name], [1024, 1024], white)
  const skin = (way: number, z: number, y: number, width: number, name: string) => {
    const [p, n] = skinAt(atSide(way, z), y, -INSET - 0.012)
    n.negate()
    const right = vec(0, 1, 0).cross(n).normalize()
    card(m, new THREE.Matrix4().makeBasis(right, n.clone().cross(right), n).setPosition(p), width, NOTES[name], [1024, 1024], white)
  }
  const front = WALL - 0.03
  paper([0.42, 2.66, front], Math.PI, 0.4, 'talk', 0.01)
  paper([0.42, 2.5, front], Math.PI, 0.28, 'fine')
  paper([0.15, 2.17, front], Math.PI, 0.27, 'rules')
  paper([0.15, 1.64, front], Math.PI, 0.2, 'sos', 0.02)
  paper([0.62, 2.2, front], Math.PI, 0.32, 'fare', -0.012)
  paper([0.9, 2.2, front], Math.PI, 0.13, 'nosmoke')
  paper([-0.34, 2.52, front], Math.PI, 0.44, 'phone')
  paper([0.0, 2.55, front], Math.PI, 0.09, 'cross')
  paper([0.7, 1.24, WALL - 0.068], Math.PI, 0.28, 'pay')
  skin(1, 3.33, 2.72, 0.92, 'line')
  skin(1, -3.18, 2.72, 0.92, 'line')
  skin(1, 0.06, 2.71, 0.4, 'fare')
  skin(1, 1.7, 2.7, 0.44, 'seats')
  skin(-1, 3.66, 2.7, 0.44, 'seats')
  skin(-1, -2.2, 2.72, 0.86, 'line')
  skin(-1, -3.7, 2.7, 0.36, 'sos')
  skin(1, -1.56, 2.7, 0.36, 'sos')
  skin(1, 0.885, 1.95, 0.1, 'red')
  for (const lid of LIDS) for (const [z, name] of [[0.3, 'exit'], [-0.2, 'lean']] as const) card(m, lid.clone().multiply(turn(0.057, 0, z, 0, Math.PI / 2)), name === 'exit' ? 0.26 : 0.42, NOTES[name], [1024, 1024], white)
  paper([-0.69, 1.72, -0.132], Math.PI, 0.085, 'pay')
  skin(1, 0.86, 1.42, 0.3, 'cond')
  for (const [name, x, size] of GAUGES) {
    const [left, top, wide] = NOTES[name]
    const disc = new THREE.CircleGeometry(size / 2, 40)
    const uv = disc.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (left + uv.getX(i) * wide) / 1024, 1 - (top + (1 - uv.getY(i)) * wide) / 1024)
    m.add(disc, gauge(x, 0.003), { ...white, e: 0.42 })
  }
  const label = new THREE.Matrix4().makeBasis(vec(-1, 0, 0), vec(0, 0.12, 1).normalize(), vec(0, 1, -0.12).normalize())
  card(m, label.clone().setPosition(0.48, deskAt(6.275) + 0.002, 6.275), 0.4, NOTES.desk, [1024, 1024], { ...white, e: 0.12 })
  card(m, label.clone().setPosition(-0.195, deskAt(6.365) + 0.002, 6.365), 0.09, NOTES.tag, [1024, 1024], { ...white, e: 0.12 })
  card(m, label.clone().setPosition(0.78, deskAt(6.31) + 0.002, 6.31), 0.07, NOTES.bell, [1024, 1024], { ...white, e: 0.12 })
  paper([0.72, 1.71, innerNose(0.72, 1.7) - 0.07], Math.PI - 0.5, 0.075, 'icon')
  paper([0.98, 1.86, 5.92], -Math.PI / 2 - 0.25, 0.12, 'calendar')
  return m.build()
}

function tubes() {
  const m = new Mass()
  for (const z of LAMPS_Z) m.add(new RoundedBoxGeometry(0.235, 0.05, 0.6, 1, 0.022), turn(0, 2.93, z), { c: 0xffffff })
  return m.build()
}

function panes() {
  const m = new Mass()
  for (const h of PANES) {
    const tone = { c: h === SCREEN ? 0x2b3a40 : 0x34454a, a: h === SCREEN ? 0.12 : 0.2 }
    const us = grid([h], h.u0, h.u1, 0.2)
    for (const [a, b] of us.slice(1).map((u, i) => [us[i], u])) {
      const [[al, ah], [bl, bh]] = [a, b].map((u) => [h.y0 + corner(h, u), h.y1 - corner(h, u)])
      const ys = [h.y0, ...[1.7, 1.8, 1.95, 2.2, 2.45].filter((y) => y < h.y1 - 0.02), h.y1]
      for (let l = 0; l < ys.length - 1; l++) {
        const q = [[a, clamp(ys[l], al, ah)], [a, clamp(ys[l + 1], al, ah)], [b, clamp(ys[l], bl, bh)], [b, clamp(ys[l + 1], bl, bh)]].map(([u, y]) => {
          const [p, n] = skinAt(u, y, -0.018)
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
  for (const [k, h] of [...PANES, ...DOORWAYS.map((d) => ({ ...d, y0: FLOOR }))].entries()) {
    const n = Math.ceil((h.u1 - h.u0) / 0.3)
    const [shift, span] = [noise(k, 5), 0.6 + noise(k, 6) * 0.7]
    const off = h.y0 === FLOOR ? -0.12 : -0.05
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((j) => mix(h.u0, h.u1, j / n))
      m.quad(skinAt(b, h.y0, off)[0], skinAt(a, h.y0, off)[0], skinAt(a, h.y1, off)[0], skinAt(b, h.y1, off)[0], white, [shift + (i / n) * span, 0, shift + ((i + 1) / n) * span, 1])
    }
  }
  return m.build()
}

function rime() {
  const m = new Mass()
  const white = { c: 0xffffff }
  WINDOWS.forEach((h, i) => {
    const size = 0.34 + noise(i, 8) * 0.14
    for (const [from, way] of [[h.u0, 1], [h.u1, -1]]) for (let k = 0; k < 4; k++) {
      const [a, b] = [k, k + 1].map((j) => from + (way * ((h.u1 - h.u0) / 2) * j) / 4)
      m.quad(skinAt(a, h.y0 + 0.012, -0.028)[0], skinAt(b, h.y0 + 0.012, -0.028)[0], skinAt(b, h.y0 + size, -0.028)[0], skinAt(a, h.y0 + size, -0.028)[0], white, [k / 4.6, 0, (k + 1) / 4.6, 1])
    }
  })
  return m.build()
}

function marks(number: string, livery: Livery) {
  const m = new Mass()
  const ink = { c: livery.ink, e: 0.02 }
  const white = { c: 0xffffff, e: 0.02 }
  const stick = (u: number, y: number, width: number, box: Box, paint: Paint, off = 0.005) => {
    const height = (width * box[3]) / box[2]
    const [x, top, w, h] = box
    const n = Math.ceil(width / 0.1)
    for (let i = 0; i < n; i++) {
      const [a, b] = [i, i + 1].map((k) => u + width / 2 - (width * k) / n)
      m.quad(skinAt(a, y - height / 2, off)[0], skinAt(b, y - height / 2, off)[0], skinAt(b, y + height / 2, off)[0], skinAt(a, y + height / 2, off)[0], paint, [(x + (w * i) / n) / 2048, 1 - (top + h) / 1024, (x + (w * (i + 1)) / n) / 2048, 1 - top / 1024])
    }
  }
  const digits = (u: number, y: number, tall: number, paint = ink) => [...number].forEach((d, i) => stick(u + ((number.length - 1) / 2 - i) * tall * 0.58, y, tall * 0.667, livery.digit(+d), paint, 0.008))
  const heavy = livery.digit === HEAVY
  digits(atFront(0), heavy ? 1.24 : 1.03, heavy ? 0.24 : 0.21)
  digits(atRear(heavy ? -0.4 : 0), heavy ? 1.12 : 1.2, heavy ? 0.24 : 0.2)
  for (const [way, z] of heavy ? [[1, 5.0], [1, -4.85], [-1, 3.7], [-1, -3.7]] : [[1, 4.95], [1, -4.8], [-1, 2.2], [-1, -3.7]]) digits(atSide(way, z), heavy ? 1.36 : 1.2, heavy ? 0.22 : 0.17)
  const yellow = livery === LIVERIES[2]
  stick(atSide(1, 1.6), 1.44, 1.2, WORDS.depot, { ...ink, c: yellow ? 0x7c1510 : livery.ink })
  stick(atRear(0), 1.515, 0.9, WORDS.keep, { ...ink, c: yellow ? 0x7c1510 : 0x8c1a20 })
  stick(atRear(0), 1.4, 0.42, WORDS.volt, white)
  for (const [z, name] of [[4.42, 'entry'], [1.45, 'exit'], [-4.42, 'exit']] as const) stick(atSide(-1, z), 1.5, 0.14, WORDS[name], { ...ink, c: yellow ? 0x7c1510 : livery.ink })
  card(m, face(atSide(1, 4.62), 1.78, -0.032), 0.2, WORDS.order, [2048, 1024], { ...white, e: 0.1 })
  if (yellow) {
    const [x, top, w, h] = WORDS.round
    const [size, centre] = [0.73, atFront(-0.7)]
    patch(m, around(centre - size / 2, centre + size / 2, 0.06), () => range(9).map((i) => 0.812 + (size * i) / 8), [], 0.004, false, () => white, (u, y) => [(x + ((centre + size / 2 - u) / size) * w) / 2048, 1 - (top + h * (1 - (y - 0.812) / size)) / 1024])
    for (const [name, y0, y1, long] of [['band', 0.372, 0.688, 1.46], ['panel', 0.715, 1.055, 1.46]] as const) {
      const [bx, by, bw, bh] = WORDS[name]
      const skip = [...DOORWAYS, ...WELLS, ...MOUTHS]
      for (const [from, to] of [[atSide(1, -6.3), atSide(1, 6.02)], [0, atSide(-1, -6.3)], [atFront(name === 'band' ? -0.7 : -1.08), AROUND]]) for (let a = from; a < to - 0.02; a += long) {
        const b = Math.min(to, a + long)
        patch(m, grid(skip, a, b, 0.3), () => [y0, 0.45, 0.6, y1].filter((y, i) => !i || y > y0).sort((p, q) => p - q), skip, 0.0035, false, () => white, (u, y) => [(bx + 2 + ((a + long - u) / long) * (bw - 4)) / 2048, 1 - (by + 1 + (bh - 2) * (1 - (y - y0) / (y1 - y0))) / 1024])
      }
    }
  }
  return m.build()
}

function signs() {
  const m = new Mass()
  const put = (place: THREE.Matrix4, width: number, name: string, e: number) => card(m, place, width, PLATES[name], [512, 256], { c: 0xffffff, e })
  const front = skinAt(atFront(0), 2.72)[0].z
  put(turn(0, 2.82, front - 0.1, -0.3).multiply(turn(0, 0, 0.13)), 0.42, 'box', 1.5)
  put(turn(0, 2.82, skinAt(atRear(0), 2.72)[0].z + 0.1, 0.3).multiply(turn(0, 0, -0.13, 0, Math.PI)), 0.32, 'box', 1.3)
  put(turn(-0.33, 1.755, innerNose(-0.33, 1.75) - 0.02, -0.16, -0.05), 0.56, 'board', 0.25)
  for (const [way, z] of [[-1, 3.7], [1, 3.5], [-1, -3.7]]) put(face(atSide(way, z), 2.36, -0.036), 0.58, 'board', 0.35)
  put(turn(0.36, 1.76, skinAt(atRear(0.36), 1.76, -0.05)[0].z, 0, Math.PI), 0.17, 'small', 0.25)
  return m.build()
}

function lamps() {
  const m = new Mass()
  const spans: Record<string, [number, number]> = {}
  const part = (name: string, draw: () => void) => {
    const from = m.p.length / 3
    draw()
    spans[name] = [from, m.p.length / 3]
  }
  part('beam', () => {
    for (const s of [1, -1]) m.turned([[0.099, 0], [0.085, 0.012], [0.055, 0.022], [0, 0.026]], turn(s * 0.66, 1.02, skinAt(atFront(s * 0.56), 1.02)[0].z + 0.047, Math.PI / 2), { c: 0xb9c0c2, r: 0.08, m: 0.55 }, 28)
  })
  part('roof', () => m.turned([[0.066, 0], [0, 0.012]], turn(0.05, 3.125, 6.27, Math.PI / 2 - 0.08), { c: 0xb9c0c2, r: 0.08, m: 0.5 }, 18))
  const amber = { c: 0xe07a10, r: 0.18 }
  for (const [name, s] of [['left', 1], ['right', -1]] as const) part(name, () => {
    m.add(new THREE.SphereGeometry(1, 16, 8).scale(0.04, 0.072, 0.02), face(atSide(s, 6.32), 1.3, 0.012), amber)
    m.turned([[0.058, 0.036], [0.034, 0.047], [0, 0.05]], face(atRear(s * 0.78), 1.3, 0).multiply(turn(0, 0, 0, Math.PI / 2)), amber, 18)
    m.turned([[0.009, 0.008], [0, 0.015]], turn(0.3 + s * 0.05, deskAt(6.47), 6.47), { c: 0x2fae4e, r: 0.2 }, 10)
  })
  const ruby = { c: 0xa00a04, r: 0.15 }
  part('stop', () => { for (const s of [1, -1]) m.turned([[0.058, 0.036], [0.034, 0.047], [0, 0.05]], face(atRear(s * 0.78), 1.14, 0).multiply(turn(0, 0, 0, Math.PI / 2)), ruby, 18) })
  part('tail', () => {
    for (const s of [1, -1]) {
      m.turned([[0.058, 0.036], [0.034, 0.047], [0, 0.05]], face(atRear(s * 0.78), 0.98, 0).multiply(turn(0, 0, 0, Math.PI / 2)), ruby, 18)
      m.box(0.09, 0.04, 0.03, face(atRear(s * 0.8), 2.66, 0.012), ruby, 0.01)
    }
  })
  part('open', () => m.turned([[0.012, 0.006], [0, 0.016]], turn(-0.345, deskAt(6.24), 6.24), { c: 0xd7281c, r: 0.2 }, 12))
  return { geometry: m.build(), spans }
}

function rig(parts: THREE.BufferGeometry[], centre: THREE.Vector3, reach: number) {
  const geometry = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color', 'skin', 'uv']) {
    const array = new Float32Array(parts.reduce((sum, g) => sum + g.attributes[name].array.length, 0))
    parts.reduce((at, g) => (array.set(g.attributes[name].array, at), at + g.attributes[name].array.length), 0)
    geometry.setAttribute(name, new THREE.BufferAttribute(array, parts[0].attributes[name].itemSize))
  }
  const index: number[] = []
  let base = 0
  for (const g of parts) {
    for (let i = 0; i < g.index!.count; i++) index.push(base + g.index!.getX(i))
    base += g.attributes.position.count
  }
  geometry.setIndex(index)
  geometry.boundingSphere = new THREE.Sphere(centre, reach)
  const [position, normal] = ['position', 'normal'].map((name) => (geometry.attributes[name] as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage))
  const pose = (places: THREE.Matrix4[]) => {
    let at = 0
    parts.forEach((g, n) => {
      const e = places[n].elements
      const [p, q] = [g.attributes.position.array, g.attributes.normal.array]
      for (let i = 0; i < p.length; i += 3, at += 3) for (let k = 0; k < 3; k++) {
        position.array[at + k] = e[k] * p[i] + e[4 + k] * p[i + 1] + e[8 + k] * p[i + 2] + e[12 + k]
        normal.array[at + k] = e[k] * q[i] + e[4 + k] * q[i + 1] + e[8 + k] * q[i + 2]
      }
    })
    position.needsUpdate = normal.needsUpdate = true
  }
  return { geometry, pose }
}

export function tatraFleet(): (number: string, route: string, livery: number, tail?: boolean) => Tatra {
  const solid = solidMaterial()
  const glass = glassMaterial()
  const floorMap = lino()
  const ice = frost()
  const dusk = evening()
  dusk.texture.wrapS = THREE.RepeatWrapping
  const painted = paperMaterial(lettering().texture, 0.45, true)
  const boards = paperMaterial(floorMap.texture, 0.5, false)
  const posted = paperMaterial(papers().texture, 0.6, false)
  const bright = new THREE.MeshBasicMaterial()
  const frosted = new THREE.MeshStandardMaterial({ color: 0xc8d6e6, alphaMap: ice.texture, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6, emissive: 0x8a96a6, emissiveIntensity: 0.5 })
  frosted.defines!.CLEAN = ''
  const beyond = new THREE.MeshBasicMaterial({ map: dusk.texture })
  const printed = new Map<string, THREE.Material>()

  const shells = new Map<Livery, { body: THREE.BufferGeometry; flaps: { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry }[] }>()
  const kits = [couplers(true), couplers(false)]
  const [bogie, wheels] = [truck(), axle()]
  const [inside, floor, posts, shine, windows, cold, distant, titles, lights] = [saloon(), floorboards(), notices(), tubes(), panes(), rime(), farside(), signs(), lamps()]
  const [masts, needles] = [scissors(), moving()]

  return (number, route, look, tail = false) => {
    const livery = LIVERIES[look]
    if (!shells.has(livery)) shells.set(livery, { body: coachwork(livery), flaps: flaps(livery) })
    const shared = shells.get(livery)!
    const [group, cabin] = [new THREE.Group(), new THREE.Group()]
    group.add(cabin)
    const put = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = group, shadow = false) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }
    const coach = put(shared.body, solid, group, true)
    put(kits[tail ? 1 : 0], solid, group, true)
    put(windows, glass)
    put(marks(number, livery), painted)
    const plate = put(titles, painted)
    const far = put(distant, beyond)
    coach.onBeforeRender = () => {
      far.visible = !cabin.visible
      beyond.color.setHex(0xb8a890).multiplyScalar(0.25 + 0.75 * night.value)
      bright.color.setRGB(2.05, 1.76, 1.24).multiplyScalar(0.42 + 0.58 * night.value)
    }

    const leaves = rig(shared.flaps.map((leaf) => leaf.solid), vec(-1.1, 1.5, 0), 6.2)
    const leafGlass = rig(shared.flaps.map((leaf) => leaf.glass), vec(-1.1, 1.5, 0), 6.2)
    put(leaves.geometry, solid, group, true)
    put(leafGlass.geometry, glass)
    const mast = rig(masts, vec(0, 4.4, MAST), 2.4)
    put(mast.geometry, solid, group, true)
    const inner = rig(needles, vec(0.3, 1.4, 6.4), 0.8)
    put(inner.geometry, solid, cabin)

    const glowing = lights.geometry.clone()
    const skin = (glowing.attributes.skin as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
    put(glowing, solid)
    const glow = (name: string, power: number) => {
      const [from, to] = lights.spans[name]
      if (skin.getW(from) === power) return
      for (let i = from; i < to; i++) skin.setW(i, power)
      skin.needsUpdate = true
    }

    const axles: THREE.Group[] = []
    const bogies = BOGIES.map((z) => {
      const frame = new THREE.Group()
      frame.position.z = z
      put(bogie, solid, frame, true)
      for (const d of [0.95, -0.95]) {
        const pair = new THREE.Group()
        pair.position.set(0, WHEEL, d)
        put(wheels, solid, pair, true)
        frame.add(pair)
        axles.push(pair)
      }
      group.add(frame)
      return frame
    })

    put(inside, solid, cabin)
    put(floor, boards, cabin)
    put(posts, posted, cabin)
    put(shine, bright, cabin)
    put(cold, frosted, cabin)

    let opened = -1
    const open = (k: number) => {
      if (Math.abs(k - opened) < 1e-3) return
      opened = k
      const places = FLAPS.map((flap) => flapAt(flap, k))
      leaves.pose(places)
      leafGlass.pose(places)
      glow('open', k > 0.02 ? 3 : 0.1)
    }
    let raised = -1
    const panto = (height: number) => {
      const rise = clamp((tail ? 0 : height) - 0.03 - PIVOT, 0.16, 2.6)
      if (Math.abs(rise - raised) < 1e-3) return
      raised = rise
      const [dz, dy] = [0.1 - 0.28, rise]
      const span = Math.hypot(dz, dy)
      const along = (ARM * ARM - FORE_ARM * FORE_ARM + span * span) / (2 * span)
      const wide = Math.sqrt(Math.max(0, ARM * ARM - along * along))
      const [ez, ey] = [(dz * along + dy * wide) / span, (dy * along - dz * wide) / span]
      const sides = [0, Math.PI].map((way) => turn(0, PIVOT, MAST, 0, way))
      mast.pose([
        ...sides.map((side) => side.clone().multiply(turn(0, 0, 0.28, -Math.atan2(ey, ez)))),
        ...sides.map((side) => side.clone().multiply(turn(0, ey, 0.28 + ez, -Math.atan2(dy - ey, dz - ez)))),
        turn(0, PIVOT + rise, MAST),
      ])
    }
    const state = { speed: 0, amps: 0, go: 0, stop: 0 }
    const settle = () => {
      const sweep = (k: number) => -Math.PI * (0.75 + 1.5 * clamp(k, 0, 1))
      inner.pose([
        ...[state.speed / 70, (state.amps + 1) / 2, 0.72].map((k, i) => gauge(GAUGES[i][1], 0.007).multiply(turn(0, 0, 0, 0, 0, sweep(k)))),
        ...[[0.17, state.go], [0.43, state.stop]].map(([x, k]) => turn(x, 0.965, 6.27, -0.62 + k * 0.34)),
      ])
    }
    const label = (text: string) => {
      const key = `${route}|${text}`
      if (!printed.has(key)) printed.set(key, paperMaterial(plates(route, text).texture, 0.5, false))
      plate.material = printed.get(key)!
    }
    open(0)
    panto(0)
    settle()
    label('Южное депо')
    glow('beam', 0.02)
    glow('tail', 1.6)
    return {
      group, cabin, bogies, axles, open, panto,
      brake: (on) => glow('stop', on ? 2.6 : 0.12),
      blink(side, on) {
        glow('right', on && side > 0 ? 3.5 : 0.1)
        glow('left', on && side < 0 ? 3.5 : 0.1)
      },
      beam: (on) => {
        glow('beam', on && !tail ? 7 : 0.02)
        glow('roof', on && !tail ? 3 : 0.02)
      },
      route: label,
      dials(speed, amps) {
        Object.assign(state, { speed, amps })
        settle()
      },
      pedals(go, stop) {
        Object.assign(state, { go, stop })
        settle()
      },
    }
  }
}
