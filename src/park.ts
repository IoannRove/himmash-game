import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LOOK } from './looks'
import land from './land.json'
import map from './map.json'
import { lamps } from './lamps'
import { photo } from './facade'
import { scatter } from './props'
import { Person } from './person'
import { height, POND, WATER } from './terrain'

type Kind = 'wood' | 'log' | 'paint' | 'concrete' | 'deck' | 'snow' | 'glow' | 'spark' | 'room' | 'sign' | 'lattice' | 'reed' | 'needle' | 'track' | 'ice' | 'fine' | 'ember' | 'bank' | 'mark' | 'small' | 'bead' | 'hull'
type V = [number, number, number]

const UP = new THREE.Vector3(0, 1, 0)
export const LEVEL = WATER + 1.9
const WIDE = 3.2
const [DARK, BROWN, HONEY, RED, STEEL, BLACK, WHITE, ROOF, WARM, BLUE, YELLOW, GREEN] = [0x6a4836, 0x8d5a3c, 0xb98250, 0xb3261e, 0x6d7378, 0x23262a, 0xe4e2dc, 0x4b2326, 0xffb466, 0x2459a8, 0xe0b01c, 0x2f5d3a]
const HARBOUR = 993268496

export const shoreline = (() => {
  const guide = new THREE.CatmullRomCurve3([[-277, -38], [-262, -56], [-246, -75], [-234, -95], [-224, -115], [-216, -134], [-210, -154], [-208, -176], [-207, -197], [-200, -215], [-186, -230], [-166, -240], [-144, -249], [-116, -259], [-92, -268], [-66, -276], [-42, -284], [-20, -293], [-6, -304], [1, -318]].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
  const count = Math.round(guide.getLength() / 2)
  const spots = guide.getSpacedPoints(count).map((p, i) => {
    const d = guide.getTangentAt(i / count)
    let edge = -14
    for (let t = -14; t < 14; t += 0.25) if (height(p.x + d.z * t, p.z - d.x * t) > LEVEL - 0.12) edge = t
    return { p, n: [d.z, -d.x], edge }
  })
  const near = (list: number[], i: number, room: number) => list.slice(Math.max(0, i - room), i + room + 1)
  let edges = spots.map((s) => s.edge)
  edges = edges.map((_, i) => Math.max(...near(edges, i, 2)))
  for (let k = 0; k < 4; k++) edges = edges.map((_, i) => near(edges, i, 3).reduce((a, b) => a + b, 0) / near(edges, i, 3).length)
  const curve = new THREE.CatmullRomCurve3(spots.map(({ p, n }, i) => new THREE.Vector3(p.x + n[0] * edges[i], 0, p.z + n[1] * edges[i])), false, 'centripetal')
  const steps = Math.round(curve.getLength() / 2)
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [p, d] = [curve.getPointAt(i / steps), curve.getTangentAt(i / steps)]
    return { x: p.x, z: p.z, dx: d.x, dz: d.z }
  })
})()
export const across = (i: number, out: number): [number, number] => {
  const s = shoreline[THREE.MathUtils.clamp(i, 0, shoreline.length - 1)]
  return [s.x + s.dz * out, s.z - s.dx * out]
}
const nearest = (x: number, z: number) => shoreline.reduce((best, s, i) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(shoreline[best].x - x, shoreline[best].z - z) ? i : best), 0)

export const COURSE = [...shoreline.filter((_, i) => i % 9 === 0).map((s) => [s.x + s.dz * 80, s.z - s.dx * 80]).slice(0, -4), [-128, -372], [-122, -412], [-70, -438], [10, -468], [90, -474], [160, -500], [206, -560], [226, -630], [212, -700], [178, -740], [172, -800], [196, -850]]
export const TENTS: [number, number, number, number][] = []
const TRAILS = [
  [[-276, -36], across(0, 1)],
  [[-205, -76], [-218, -82], across(nearest(-236, -92), 0)],
  [[-176, -123], [-194, -128], across(nearest(-214, -138), 0)],
  [[-153, -171], [-172, -184], across(nearest(-204, -204), 0)],
  [[-112, -190], [-120, -214], [-119, -238], across(nearest(-118, -257), 0)],
  [[0, -256], [-5, -276], across(nearest(-14, -298), 0)],
  [across(shoreline.length - 1, 1), [9, -330], [11, -350], [-4, -371], [-28, -386], [-52, -389], [-70, -386]],
  [[67, -294], [42, -318], [22, -338], [11, -350]],
  [[-28, -386], [-20, -404], [14, -416], [60, -418]],
  [[276, -797], [258, -803], [242, -800], [222, -791], [207, -785], [207, -765], [208, -746], [215, -734], [238, -732]],
  [[276, -797], [277, -770], [279, -752], [293, -753]],
  [[-254, -20], [-251, -36], [-243, -50], [-231, -62], [-218, -74], [-211, -79]],
  [[-166, -180], [-158, -200], [-146, -217], [-130, -224], [-119.5, -228], [-104, -233], [-84, -239], [-64, -236], [-48, -237], [-37, -227]],
  [[312, -732], [306, -748], [305, -768], [302, -788], [303, -806], [296, -819], [287, -822]],
  [[302.5, -588], [296, -589], [288.5, -590]],
  [[311.9, -731.5], [303, -743], [292.6, -753.1]],
  [[321.5, -489.8], [300, -491.4], [280.4, -492.5]],
] as number[][][]
const ACROSS = [
  [[470.5, -804.6], [500, -789], [530.95, -779.53]],
  [[510.66, -744.54], [516.54, -751.64], [530.95, -779.53]],
  [[528.49, -716.23], [536.41, -720.87], [553, -731], [569.15, -741.49]],
  [[607.6, -731], [594, -729.6], [578.81, -730.37]],
  [[586.76, -636.53], [609.2, -653.7]],
  [[634.5, -671.2], [609.2, -653.7]],
  [[662.52, -524.6], [683.1, -541.7]],
  [[707.8, -558], [683.1, -541.7]],
  [[767.72, -369.16], [781, -372], [794.3, -375]],
  [[848, -334], [816.14, -322.28]],
]
const GATES: [number, number, number, number][] = [[306, -739.2, -0.61, -0.79], [374.6, -595.4, -1, 0.04], [316, -490.2, -1, -0.07]]
for (const pts of ACROSS) for (const [i, b] of pts.slice(1).entries()) for (const road of map.roads.filter((r) => r.name === 'Инженерная улица')) for (const [k, d] of road.pts.slice(1).entries()) {
  const [a, c] = [pts[i], road.pts[k]]
  const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]]
  const turned = ux * vz - uz * vx
  const [t, q] = [((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / turned, ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / turned]
  if (t < 0 || t >= 1 || q < 0 || q >= 1) continue
  const [x, z, long] = [a[0] + ux * t, a[1] + uz * t, Math.hypot(ux, uz)]
  land.points.push(['crossing', x, z, ''])
  GATES.push([x + (ux / long) * 6.6, z + (uz / long) * 6.6, ux / long, uz / long])
}
TRAILS.push(...ACROSS)
const GUIDES: [number, number, number, number, string][] = [
  [470.5, -823.5, 451, -816, 'pond'], [449, -819, 359, -757, 'pond'], [356, -760.5, 312, -731.5, 'pond'],
  [531.8, -713, 500.8, -700, 'pond'], [491, -708, 458, -687.5, 'pond'], [375.5, -644, 378, -600, 'pond'], [374.5, -599, 302.5, -593, 'pond'],
  [583.5, -631.8, 565.5, -616.8, 'pond'], [543, -619, 462.7, -566, 'pond'], [452, -527, 401, -555, 'pond'], [404, -546, 381.5, -516, 'pond'], [369.5, -496, 321.5, -491, 'pond'],
  [508.2, -752, 531, -779.5, 'alley2'], [474.5, -807.5, 531, -779.5, 'alley2'], [765.5, -372.5, 794.3, -375, 'alley2'], [590, -636.4, 609.2, -653.7, 'alley2'], [609, -728, 578.8, -729, 'alley2'], [636, -674.5, 609.2, -653.7, 'alley2'], [666, -522.5, 683, -541.7, 'alley2'],
]
for (const pts of TRAILS) map.roads.push({ name: '', kind: 'footway', width: 2.2, oneway: false, pts })
map.buildings.splice(0, map.buildings.length, ...map.buildings.filter((b) => b.id !== HARBOUR))

export type Swing = { at: THREE.Vector3; yaw: number; bench: boolean; floor: number }
export type Run = { starts: THREE.Vector3[]; way: THREE.Vector3; level: (x: number, z: number) => number; hold: (at: THREE.Vector3) => void; drag: (at: THREE.Vector3) => number }
export type Role = 'photo' | 'watch' | 'fish' | 'warm' | 'pat' | 'throw' | 'chin' | 'trade'
export type Guest = { look: number; at: THREE.Vector3; yaw: number; role: Role; size: number }
export type Seat = { at: THREE.Vector3; yaw: number }
export const play = {
  rink: { x: 0, z: 0, w: 26, l: 46 },
  swings: [] as Swing[],
  runs: [] as Run[],
  guests: [] as Guest[],
  holes: [] as Seat[],
  logs: [] as Seat[],
  fire: new THREE.Vector3(),
  tubes: new THREE.Vector3(),
  skates: new THREE.Vector3(),
  counter: [] as THREE.Vector3[],
}
const TREE = [290, -808]
const CAPE = [-54, -396]
const GYM = [316, -688]
const CAFE = [-240, -61]
const TUBING = [287, -590]
const SNOWMEN: [number, number, number][] = [[-259.5, -48.5, -0.9], [-158.4, -169, -1], [530, -762, -1], [310, -755, 0.6], [150, -372, 0.5], [279, -520, 1.2]]
const ROTUNDAS: [number, number, number][] = [[-141, -210, 2.6], [543.5, -788, -1.3], [55, -318, 0.9]]
const FORT = [314, -771]
const LOGS: [number, number, number][] = [[-149, -203, 0.5], [-101, -226, 1.9], [-72, -246, 0.3], [541, -770, 0.8], [321, -757, 2.2], [92, -324, 0.6], [226, -422, 1.1], [287, -545, 1.7]]
const SKI = shoreline.map((_, i) => i).filter((i) => i % 3 === 0 && i > nearest(-206, -186)).map((i) => across(i, -11))
const LOOP = [[262, -432], [274, -446], [289, -466], [292, -492], [298, -522], [306, -552], [313, -580], [315, -612], [316, -650], [317, -690], [318, -722]]
export const PARK_CLEAR: [number, number, number][] = [
  ...shoreline.filter((_, i) => i % 2 === 0).map((s): [number, number, number] => [s.x + s.dz * 1.6, s.z - s.dx * 1.6, 3.6]),
  ...TRAILS.flatMap((pts) => pts.slice(1).flatMap((b, i) => Array.from({ length: Math.ceil(Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]) / 4) }, (_, k, all = Math.ceil(Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]) / 4)): [number, number, number] => [pts[i][0] + ((b[0] - pts[i][0]) * k) / all, pts[i][1] + ((b[1] - pts[i][1]) * k) / all, 1.9]))),
  [-256, -23, 4.5], [-262, -27, 4.5], [-268, -31, 4.5], [-274, -35, 4],
  [TREE[0], TREE[1], 9], [CAPE[0], CAPE[1], 17], [-34, -400, 13], [-28, -375, 8], [GYM[0], GYM[1], 8], [CAFE[0], CAFE[1], 6],
  [269, -782, 13], [272, -735, 14], [272, -757, 9], [292, -780, 9], [297, -765, 8],
  ...SNOWMEN.map(([x, z]): [number, number, number] => [x, z, 2.6]), ...ROTUNDAS.map(([x, z]): [number, number, number] => [x, z, 5]), ...LOGS.map(([x, z]): [number, number, number] => [x, z, 2.7]),
  ...[...SKI.slice(1).map((b, i) => [SKI[i], b]), ...LOOP.slice(1).map((b, i) => [LOOP[i], b])].flatMap(([a, b], _, __, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)) => Array.from({ length: n }, (_, k): [number, number, number] => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 1.5])),
  [FORT[0], FORT[1], 5.5], [519.4, -762.6, 1.8], [TUBING[0] - 1, TUBING[1], 7.5], [TUBING[0] + 6, TUBING[1], 4],
  ...GUIDES.map(([x, z]): [number, number, number] => [x, z, 2.4]),
  [200, -777, 6], [200, -762, 6], [201, -747, 6], [206, -735, 6], [217, -727, 6], [231, -727, 6], [213, -793, 6], [229, -799, 6],
]

export async function createPark(scene: THREE.Scene, world: RAPIER.World) {
  let seed = 41
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const canvas = (w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c.getContext('2d')!
  }
  const texture = (g: CanvasRenderingContext2D, color = true) => {
    const t = new THREE.CanvasTexture(g.canvas)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 16
    if (color) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const Y = (x: number, z: number) => Math.max(height(x, z), WATER)

  const buckets = new Map<string, { kind: Kind; list: THREE.BufferGeometry[] }>()
  const color = new THREE.Color()
  const add = (kind: Kind, geometry: THREE.BufferGeometry, tint: number, matrix?: THREE.Matrix4) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (matrix) g.applyMatrix4(matrix)
    const at = g.getAttribute('position')
    color.set(tint)
    const paint = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) color.toArray(paint, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(paint, 3))
    const block = { fine: 180, small: 80, bead: 80, mark: 80 }[kind as string] ?? 270
    const key = `${kind},${Math.floor((at.getX(0) + 20) / block)},${Math.floor(at.getZ(0) / block)}`
    if (!buckets.has(key)) buckets.set(key, { kind, list: [] })
    buckets.get(key)!.list.push(g)
  }
  const timber = (w: number, h: number, d: number, kind: Kind, open = false) => {
    const g = new THREE.BoxGeometry(w, h, d)
    const uv = g.getAttribute('uv')
    const [a, b] = [rand(), rand()]
    for (let i = 0; i < 24; i++) {
      const [along, high] = i < 8 ? [d, h] : i < 16 ? [w, d] : [w, h]
      const [u, v] = [uv.getX(i) * along, uv.getY(i) * high]
      if (kind === 'log' || kind === 'concrete' || kind === 'lattice') uv.setXY(i, u, v)
      else uv.setXY(i, (high > along ? v : u) * 0.5 + a, (high > along ? u : v) * 0.8 + b)
    }
    if (open) g.setIndex(Array.from(g.index!.array).filter((_, i) => i < 12 || i >= 24))
    return g
  }
  const place = (x: number, y: number, z: number, yaw = 0) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw)
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, new THREE.Vector3(1, 1, 1))
    const point = (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(frame)
    return {
      point,
      yaw,
      box: (kind: Kind, w: number, h: number, d: number, px: number, py: number, pz: number, tint = WHITE, rx = 0, ry = 0, rz = 0, open = false) => add(kind, timber(w, h, d, kind, open), tint, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(px, py, pz).premultiply(frame)),
      tube: (kind: Kind, from: V, to: V, r: number, tint: number, sides = 6, r1 = r) => {
        const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
        const long = a.distanceTo(b)
        const g = new THREE.CylinderGeometry(r1, r, long, sides, 1, r < 0.03)
        const uv = g.getAttribute('uv')
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * long * 0.5, uv.getX(i) * r * 5)
        add(kind, g, tint, new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.sub(a).normalize()), new THREE.Vector3(1, 1, 1)).premultiply(frame))
      },
      put: (kind: Kind, geometry: THREE.BufferGeometry, tint = WHITE) => add(kind, geometry, tint, frame),
      solid: (w: number, h: number, d: number, px: number, py: number, pz: number, pitch = 0, roll = 0) => {
        const c = point(px, py, pz)
        const q = turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(c.x, c.y, c.z).setRotation(q))
      },
      light: (px: number, py: number, pz: number, power: number, reach: number, tone: V = [1, 0.7, 0.4]) => lamps.push({ at: point(px, py, pz), power, reach, tone }),
    }
  }
  type Place = ReturnType<typeof place>
  const settle = (g: THREE.BufferGeometry, which: (i: number) => boolean) => {
    const [at, normal] = [g.getAttribute('position'), g.getAttribute('normal')]
    for (let i = 0; i < at.count; i++) if (which(i)) {
      const [x, z] = [at.getX(i), at.getZ(i)]
      normal.setXYZ(i, ...(new THREE.Vector3(height(x - 1.5, z) - height(x + 1.5, z), 3, height(x, z - 1.5) - height(x, z + 1.5)).normalize().toArray()))
    }
  }
  const surface = (kind: Kind, rows: { a: V; b: V; v: number }[], u: [number, number] = [0, 1], tint = WHITE, level: (i: number) => boolean = () => false) => {
    for (let from = 0; from < rows.length - 1; from += 24) {
      const part = rows.slice(from, from + 25)
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(part.flatMap(({ a, b }) => [...a, ...b]), 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(part.flatMap(({ v }) => [u[0], v, u[1], v]), 2))
      g.setIndex(part.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]))
      g.computeVertexNormals()
      settle(g, level)
      add(kind, g, tint)
    }
  }
  const smooth = (pts: number[][], step: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    const count = Math.ceil(curve.getLength() / step)
    return Array.from({ length: count + 1 }, (_, i) => ({ p: curve.getPointAt(i / count), d: curve.getTangentAt(i / count), s: (i / count) * curve.getLength() }))
  }

  const grain = canvas(512, 512)
  grain.fillStyle = '#c4c4c4'
  grain.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 900; i++) {
    const v = rand()
    grain.fillStyle = v < 0.6 ? `rgba(40,34,30,${0.04 + rand() * 0.2})` : `rgba(255,250,244,${0.05 + rand() * 0.2})`
    grain.fillRect(rand() * 512 - 60, rand() * 512, 60 + rand() * 460, 1 + rand() * 2.4)
  }
  for (let i = 0; i < 16; i++) {
    const [x, y] = [rand() * 512, rand() * 512]
    for (let r = 9; r > 0; r -= 2) {
      grain.fillStyle = r % 4 === 1 ? 'rgba(50,38,30,.5)' : 'rgba(190,176,160,.5)'
      grain.beginPath()
      grain.ellipse(x, y, r * 2, r * 0.8, 0, 0, 7)
      grain.fill()
    }
  }
  const siding = canvas(512, 512)
  const bump = canvas(512, 512)
  for (let k = 0; k < 8; k++) for (let y = 0; y < 64; y++) {
    const round = Math.sqrt(Math.max(0, 1 - ((y - 32) / 33) ** 2))
    siding.fillStyle = `rgb(${[1, 0.99, 0.97].map((c) => c * (60 + 150 * round ** 0.7 - (y > 32 ? 26 : 0) * (1 - round))).join(',')})`
    siding.fillRect(0, k * 64 + y, 512, 1)
    bump.fillStyle = `rgb(${[1, 1, 1].map(() => 255 * round).join(',')})`
    bump.fillRect(0, k * 64 + y, 512, 1)
  }
  siding.globalAlpha = 0.5
  siding.globalCompositeOperation = 'multiply'
  siding.drawImage(grain.canvas, 0, 0)
  siding.globalAlpha = 1
  siding.globalCompositeOperation = 'source-over'

  const plank = canvas(1024, 2048)
  for (let k = 0; k < 46; k++) {
    const [y, tone] = [(k * 2048) / 46, 0.78 + rand() * 0.34]
    plank.fillStyle = `rgb(${98 * tone},${77 * tone},${64 * tone})`
    plank.fillRect(0, y, 1024, 45)
    for (let i = 0; i < 26; i++) {
      plank.fillStyle = `rgba(${rand() < 0.5 ? '34,20,14' : '188,140,108'},${0.05 + rand() * 0.16})`
      plank.fillRect(rand() * 900 - 100, y + rand() * 42, 200 + rand() * 700, 1 + rand() * 2)
    }
    plank.fillStyle = '#120c0a'
    plank.fillRect(0, y, 1024, 5)
    plank.fillStyle = 'rgba(210,170,140,.3)'
    plank.fillRect(0, y + 5, 1024, 2)
    for (const x of [60, 512, 964]) {
      plank.fillStyle = 'rgba(20,16,14,.8)'
      plank.fillRect(x, y + 14, 5, 5)
      plank.fillRect(x, y + 31, 5, 5)
    }
  }
  const drift = (g: CanvasRenderingContext2D, x: number, y: number, r: number, squash: number, alpha: number) => {
    for (const shift of [-g.canvas.height, 0, g.canvas.height]) {
      const soft = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r)
      soft.addColorStop(0, `rgba(206,216,230,${alpha})`)
      soft.addColorStop(0.7, `rgba(198,208,224,${alpha * 0.75})`)
      soft.addColorStop(1, 'rgba(196,206,222,0)')
      g.save()
      g.translate(x, y + shift)
      g.scale(1, squash)
      g.fillStyle = soft
      g.beginPath()
      g.arc(0, 0, r, 0, 7)
      g.fill()
      g.restore()
    }
  }
  for (let i = 0; i < 150; i++) {
    const side = i % 2 ? 1 : -1
    drift(plank, 512 + side * (512 - rand() ** 1.6 * 200), rand() * 2048, 40 + rand() * 100, 1.6 + rand(), 0.75)
  }
  for (let i = 0; i < 46; i++) {
    const [x, y] = [120 + rand() * 780, rand() * 2048]
    for (let k = 0; k < 9; k++) drift(plank, x + (rand() - 0.5) * 210, y + (rand() - 0.5) * 340, 30 + rand() * 90, 0.6 + rand() * 1.6, 0.05 + rand() * 0.14)
  }
  for (let i = 0; i < 5200; i++) {
    plank.fillStyle = `rgba(214,224,238,${0.1 + rand() * 0.5})`
    plank.fillRect(rand() * 1024, rand() * 2048, 1 + rand() * 5, 1 + rand() * 3)
  }
  for (let k = 0; k < 46; k++) {
    plank.fillStyle = 'rgba(20,14,12,.5)'
    plank.fillRect(170, (k * 2048) / 46, 690, 3)
  }

  const rooms = canvas(2048, 512)
  for (let k = 0; k < 4; k++) {
    const x = k * 512
    const wall = rooms.createLinearGradient(0, 0, 0, 512)
    wall.addColorStop(0, ['#f0b060', '#d98f48', '#f2c078', '#e09a58'][k])
    wall.addColorStop(0.7, ['#a8622c', '#8f4f26', '#b06f38', '#9c5a30'][k])
    wall.addColorStop(1, '#4c2814')
    rooms.fillStyle = wall
    rooms.fillRect(x, 0, 512, 512)
    rooms.fillStyle = 'rgba(70,34,14,.28)'
    for (let y = 20; y < 400; y += 34) rooms.fillRect(x, y, 512, 5)
    for (const [lx, ly] of [[130, 90], [380, 90]]) {
      const lamp = rooms.createRadialGradient(x + lx, ly, 4, x + lx, ly, 130)
      lamp.addColorStop(0, '#fffdf0')
      lamp.addColorStop(0.16, '#ffe9b0')
      lamp.addColorStop(1, 'rgba(255,200,110,0)')
      rooms.fillStyle = lamp
      rooms.fillRect(x, 0, 512, 240)
      rooms.fillStyle = '#5a2c14'
      rooms.fillRect(x + lx - 2, 0, 4, 60)
    }
    for (let i = 0; i < 3; i++) {
      const px = x + 90 + i * 150 + rand() * 30
      if ((i + k) % 3 !== 1) {
        rooms.fillStyle = ['#3a2c40', '#5c2420', '#22343c'][(i + k) % 3]
        rooms.beginPath()
        rooms.moveTo(px - 46, 430)
        rooms.bezierCurveTo(px - 50, 330, px - 40, 312, px - 12, 304)
        rooms.lineTo(px + 12, 304)
        rooms.bezierCurveTo(px + 40, 312, px + 50, 330, px + 46, 430)
        rooms.fill()
        rooms.fillStyle = '#a06a48'
        rooms.fillRect(px - 8, 288, 16, 20)
        rooms.beginPath()
        rooms.ellipse(px, 272, 16, 21, 0, 0, 7)
        rooms.fill()
        rooms.fillStyle = ['#2a1a12', '#4a2c18', '#191514'][(i + k) % 3]
        rooms.beginPath()
        rooms.ellipse(px, 262, 18, 17, 0, Math.PI, 0)
        rooms.fill()
        rooms.fillRect(px - 17, 258, 34, 6)
      }
    }
    rooms.fillStyle = '#5b2f18'
    rooms.fillRect(x + 20, 400, 470, 22)
    for (let i = 0; i < 9; i++) {
      rooms.fillStyle = ['#e8dcc0', '#7f1d1d', '#d9a441', '#39583a'][i % 4]
      rooms.fillRect(x + 50 + i * 48, 372 + (i % 3) * 8, 12 + (i % 2) * 8, 30 - (i % 3) * 8)
    }
  }

  const board = canvas(2048, 2048)
  const regions: Record<string, [number, number, number, number]> = {}
  let [penX, penY, row] = [0, 0, 0]
  const sign = (name: string, w: number, h: number, back: string, draw: (g: CanvasRenderingContext2D) => void) => {
    if (penX + w > 2048) [penX, penY, row] = [0, penY + row + 4, 0]
    board.save()
    board.translate(penX, penY)
    board.beginPath()
    board.rect(0, 0, w, h)
    board.clip()
    board.fillStyle = back
    board.fillRect(0, 0, w, h)
    board.textAlign = 'center'
    board.textBaseline = 'middle'
    draw(board)
    board.restore()
    regions[name] = [penX / 2048, 1 - (penY + h) / 2048, w / 2048, h / 2048]
    penX += w + 4
    row = Math.max(row, h)
  }
  const words = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, ink: string, font = 'Oswald', align: CanvasTextAlign = 'center', max = 4000) => {
    g.font = `600 ${size}px "${font}", Arial, sans-serif`
    g.fillStyle = ink
    g.textAlign = align
    g.fillText(text, x, y, max)
  }
  sign('gate', 1500, 220, '#3a2118', (g) => {
    g.strokeStyle = '#d9a15c'
    g.lineWidth = 6
    g.strokeRect(14, 14, 1472, 192)
    words(g, 'НАБЕРЕЖНАЯ ХИММАША', 750, 92, 104, '#ffe3b0', 'Russo One', 'center', 1400)
    words(g, 'НИЖНЕ-ИСЕТСКИЙ ПРУД', 750, 172, 42, '#d9a15c')
  })
  sign('station', 1300, 190, '#1d4f7c', (g) => {
    words(g, 'ЛОДОЧНАЯ СТАНЦИЯ', 650, 100, 120, '#ffffff', 'Russo One', 'center', 1200)
    g.fillStyle = '#e8c13a'
    g.fillRect(0, 172, 1300, 18)
  })
  sign('arbour', 1000, 150, '#4a2a1b', (g) => words(g, 'БЕСЕДКИ НА ХИММАШЕ', 500, 80, 84, '#ffd890', 'Russo One', 'center', 930))
  sign('coffee', 900, 170, '#143a34', (g) => words(g, 'КОФЕ · ЧАЙ · ПЫШКИ', 450, 90, 92, '#ffe2a8', 'Russo One', 'center', 830))
  sign('menu', 300, 460, '#1c1f1e', (g) => {
    words(g, 'МЕНЮ', 150, 46, 50, '#ffe2a8')
    ;[['Чай', '60'], ['Капучино', '170'], ['Какао', '150'], ['Морс', '90'], ['Глинтвейн б/а', '190'], ['Пышки 5 шт', '140'], ['Пирожок', '80']].forEach(([a, b], i) => {
      words(g, a, 20, 112 + i * 48, 30, '#f2efe6', 'Oswald', 'left')
      words(g, b, 280, 112 + i * 48, 30, '#ffcf70', 'Oswald', 'right')
    })
  })
  sign('ice', 420, 560, '#f4f4f2', (g) => {
    g.fillStyle = '#c8201c'
    g.fillRect(0, 0, 420, 120)
    words(g, 'ОСТОРОЖНО', 210, 62, 66, '#ffffff')
    g.strokeStyle = '#c8201c'
    g.lineWidth = 22
    g.beginPath()
    g.arc(210, 270, 104, 0, 7)
    g.stroke()
    g.fillStyle = '#20242a'
    g.beginPath()
    g.arc(206, 208, 18, 0, 7)
    g.fill()
    g.lineWidth = 17
    g.strokeStyle = '#20242a'
    g.lineCap = 'round'
    for (const line of [[206, 232, 208, 286], [208, 286, 180, 336], [208, 286, 242, 332], [207, 244, 170, 268], [207, 244, 248, 262]]) {
      g.beginPath()
      g.moveTo(line[0], line[1])
      g.lineTo(line[2], line[3])
      g.stroke()
    }
    g.strokeStyle = '#c8201c'
    g.beginPath()
    g.moveTo(138, 196)
    g.lineTo(284, 344)
    g.stroke()
    words(g, 'ТОНКИЙ ЛЁД', 210, 430, 64, '#20242a')
    words(g, 'Выезд автомобилей запрещён', 210, 482, 30, '#20242a')
    words(g, 'Телефон спасателей 112', 210, 526, 34, '#c8201c')
  })
  sign('plan', 900, 620, '#20463f', (g) => {
    g.save()
    g.translate(306, 604)
    g.scale(0.62, 0.62)
    g.fillStyle = '#5f8f62'
    g.fillRect(-420, -880, 1240, 820)
    g.fillStyle = '#a9d3ea'
    g.beginPath()
    POND.forEach((p) => g.lineTo(p[0], p[1]))
    g.fill()
    g.lineCap = 'round'
    g.strokeStyle = '#f0e2bd'
    for (const r of map.roads) {
      g.lineWidth = r.kind === 'footway' ? 5 : 9
      g.beginPath()
      r.pts.forEach((p) => g.lineTo(p[0], p[1]))
      g.stroke()
    }
    g.strokeStyle = '#d2461e'
    g.lineWidth = 11
    g.beginPath()
    shoreline.forEach((s) => g.lineTo(s.x, s.z))
    g.stroke()
    for (const [x, z] of [[-262, -56], CAPE, [235, -760], TREE]) {
      g.fillStyle = '#d2461e'
      g.beginPath()
      g.arc(x, z, 21, 0, 7)
      g.fill()
    }
    g.restore()
    g.fillStyle = '#20463f'
    g.fillRect(0, 0, 900, 88)
    words(g, 'ПАРК И НАБЕРЕЖНАЯ', 450, 46, 58, '#ffffff', 'Russo One')
    g.fillStyle = '#20463f'
    g.fillRect(620, 87, 280, 533)
    ;['Набережная', 'Каток', 'Мыс', 'Лодочная станция', 'Беседки', 'Новогодняя ёлка'].forEach((t, i) => words(g, t, 650, 150 + i * 62, 34, '#f4ecd4', 'Oswald', 'left', 236))
  })
  for (const [name, text, back] of [['way1', '←  ДК ХИММАШ  350 м', '#7a4a30'], ['way2', 'МЫС  500 м  →', '#2c5f56'], ['way3', 'ЛОДОЧНАЯ СТАНЦИЯ  1 км  →', '#1d4f7c'], ['way4', 'КАТОК  →', '#8f2a22']]) sign(name, 620, 96, back, (g) => words(g, text, 310, 50, 50, '#ffffff', 'Oswald', 'center', 580))
  sign('fire', 420, 280, '#e9dfc8', (g) => {
    words(g, 'МЕСТО ДЛЯ КОСТРА', 210, 60, 46, '#7a2a18')
    ;['Огонь тушим водой', 'Мусор забираем с собой', 'Деревья не рубим'].forEach((t, i) => words(g, t, 210, 128 + i * 52, 34, '#33271f'))
  })
  sign('rent', 420, 280, '#f2efe6', (g) => {
    words(g, 'ПРОКАТ', 210, 52, 56, '#1d4f7c', 'Russo One')
    ;['Коньки      200 ₽/час', 'Тюбинг      150 ₽/час', 'Лыжи         250 ₽/час', 'Лодки — с мая'].forEach((t, i) => words(g, t, 210, 112 + i * 44, 34, '#2a2f34'))
  })

  sign('trail', 620, 200, '#2c5f56', (g) => {
    words(g, 'ЛЕСНАЯ ТРОПА', 310, 62, 72, '#ffffff', 'Russo One', 'center', 580)
    words(g, 'набережная 90 м  ·  беседка 60 м', 310, 144, 40, '#ffe2a8', 'Oswald', 'center', 580)
  })
  sign('alley', 620, 200, '#7a4a30', (g) => {
    words(g, 'ПАРКОВАЯ ДОРОЖКА', 310, 62, 60, '#ffffff', 'Russo One', 'center', 580)
    words(g, 'берегите птиц: в кормушку — семечки', 310, 144, 38, '#ffe2a8', 'Oswald', 'center', 580)
  })
  sign('tubing', 620, 200, '#1d4f7c', (g) => {
    words(g, 'ГОРКА', 310, 66, 96, '#ffffff', 'Russo One')
    words(g, 'съезжаем по одному, ждём, пока внизу свободно', 310, 152, 34, '#ffe2a8', 'Oswald', 'center', 590)
  })
  for (const [name, text, back] of [['pond', 'ПАРК У ПРУДА', '#2c5f56'], ['alley2', 'ПАРК, АЛЛЕЯ', '#7a4a30']]) for (const way of ['left', 'right']) sign(name + way, 620, 130, back, (g) => {
    g.strokeStyle = '#ffffff'
    g.lineWidth = 5
    g.strokeRect(8, 8, 604, 114)
    words(g, way === 'left' ? `←  ${text}` : `${text}  →`, 310, 69, 66, '#ffffff', 'Oswald', 'center', 570)
  })
  sign('ski', 620, 200, '#8f2a22', (g) => {
    words(g, 'ЛЫЖНЯ', 310, 66, 92, '#ffffff', 'Russo One')
    words(g, 'пешком по лыжне не ходим', 310, 150, 42, '#ffe2a8', 'Oswald', 'center', 580)
  })

  const net = canvas(256, 256)
  net.strokeStyle = '#ffffff'
  net.lineWidth = 13
  for (let i = -4; i < 9; i++) for (const lean of [-1, 1]) {
    net.beginPath()
    net.moveTo(i * 64 - lean * 32, -32)
    net.lineTo(i * 64 + lean * 256, 256)
    net.moveTo(i * 64, lean < 0 ? 256 : 0)
    net.lineTo(i * 64 + 256, lean < 0 ? 0 : 256)
    net.stroke()
  }
  const reeds = canvas(2048, 1024)
  reeds.lineCap = reeds.lineJoin = 'round'
  for (let n = 0; n < 4; n++) {
    reeds.save()
    reeds.beginPath()
    reeds.rect(n * 512 + 4, 0, 504, 1024)
    reeds.clip()
    for (let i = 0; i < 40; i++) {
      const spread = (rand() + rand() + rand()) / 1.5 - 1
      const x = n * 512 + 256 + spread * 215
      const tall = (330 + rand() * 640) * (1 - Math.abs(spread) * 0.38)
      const lean = spread * 70 + (rand() - 0.5) * 110
      const [tx, ty] = [x + lean, 1024 - tall]
      const at = (t: number) => [x + lean * t * t, 1024 - tall * t]
      reeds.strokeStyle = `hsl(${34 + rand() * 12} ${12 + rand() * 14}% ${36 + rand() * 32}%)`
      reeds.lineWidth = 2.6 + rand() * 2.2
      reeds.beginPath()
      reeds.moveTo(x, 1024)
      if (i % 5 === 0) {
        const [bx, by] = at(0.45 + rand() * 0.3)
        const fall = (rand() < 0.5 ? -1 : 1) * (70 + rand() * 90)
        reeds.quadraticCurveTo(x, (1024 + by) / 2, bx, by)
        reeds.lineTo(bx + fall, by + 30 + rand() * 130)
        reeds.stroke()
        reeds.strokeStyle = 'rgba(226,234,246,.95)'
        reeds.lineWidth = 3
        reeds.beginPath()
        reeds.moveTo(bx, by - 3)
        reeds.lineTo(bx + fall * 0.5, by + 12)
        reeds.stroke()
        continue
      }
      reeds.quadraticCurveTo(x, 1024 - tall * 0.5, tx, ty)
      reeds.stroke()
      for (let k = 0; k < 2; k++) {
        const [lx, ly] = at(0.3 + rand() * 0.45)
        const out = (rand() < 0.5 ? -1 : 1) * (40 + rand() * 70)
        reeds.lineWidth = 2 + rand() * 2.4
        reeds.beginPath()
        reeds.moveTo(lx, ly)
        reeds.quadraticCurveTo(lx + out * 0.5, ly - 60, lx + out, ly - 10 + rand() * 60)
        reeds.stroke()
      }
      if (i % 4 === 1) {
        reeds.strokeStyle = `hsl(24 30% ${22 + rand() * 8}%)`
        reeds.lineWidth = 11
        reeds.beginPath()
        reeds.moveTo(tx, ty + 14)
        reeds.lineTo(tx - lean * 0.08, ty + 74)
        reeds.stroke()
      } else {
        for (let k = 0; k < 16; k++) {
          const q = k / 16
          reeds.strokeStyle = `hsl(${30 + rand() * 12} ${10 + rand() * 10}% ${42 + rand() * 26}%)`
          reeds.lineWidth = 2.2
          reeds.beginPath()
          reeds.moveTo(tx - lean * 0.12 * q, ty + 90 * q)
          reeds.lineTo(tx - lean * 0.12 * q + (lean > 0 ? 1 : -1) * (8 + q * 26) * (0.5 + rand() * 0.6), ty + 90 * q + 22)
          reeds.stroke()
        }
      }
      reeds.strokeStyle = 'rgba(230,238,250,.95)'
      reeds.lineWidth = i % 4 === 1 ? 10 : 7
      reeds.beginPath()
      reeds.moveTo(tx - 2, ty + 3)
      reeds.lineTo(tx + (lean > 0 ? 7 : -7), ty + 13)
      reeds.stroke()
    }
    reeds.restore()
  }
  const branch = canvas(256, 256)
  for (let i = 0; i < 520; i++) {
    const r = Math.sqrt(rand()) * 112
    const a = rand() * 6.3
    branch.save()
    branch.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r)
    branch.rotate(1.57 + (rand() - 0.5) * 1.7)
    branch.fillStyle = rand() < 0.12 ? '#dfe8f2' : `hsl(${140 + rand() * 20} 40% ${12 + rand() * 16}%)`
    branch.beginPath()
    branch.ellipse(0, 0, 17, 2.1, 0, 0, 7)
    branch.fill()
    branch.restore()
  }

  const tracks = canvas(1024, 1024)
  for (const [x0, tone] of [[0, 214], [512, 196]]) {
    const base = tracks.createLinearGradient(x0, 0, x0 + 512, 0)
    base.addColorStop(0, `rgba(${tone},${tone + 8},${tone + 18},0)`)
    base.addColorStop(0.12, `rgba(${tone},${tone + 8},${tone + 18},.9)`)
    base.addColorStop(0.88, `rgba(${tone},${tone + 8},${tone + 18},.9)`)
    base.addColorStop(1, `rgba(${tone},${tone + 8},${tone + 18},0)`)
    tracks.fillStyle = base
    tracks.fillRect(x0, 0, 512, 1024)
  }
  tracks.fillStyle = 'rgba(120,134,158,.3)'
  for (let x = 70; x < 270; x += 13) tracks.fillRect(x, 0, 5, 1024)
  for (const x of [312, 372, 412, 452]) {
    tracks.fillStyle = 'rgba(84,98,126,.85)'
    tracks.fillRect(x, 0, 13, 1024)
    tracks.fillStyle = 'rgba(244,248,255,.9)'
    tracks.fillRect(x + 13, 0, 5, 1024)
  }
  for (let i = 0; i < 90; i++) {
    const x = 610 + rand() * 300
    tracks.fillStyle = `rgba(96,110,138,${0.25 + rand() * 0.35})`
    for (const shift of [-1024, 0, 1024]) {
      tracks.beginPath()
      tracks.ellipse(x, i * 11.4 + shift, 13, 20, 0, 0, 7)
      tracks.ellipse(x, i * 11.4 + shift + 30, 9, 11, 0, 0, 7)
      tracks.fill()
    }
  }

  const marks = canvas(2048, 1024)
  const oval = (x: number, y: number, w: number, h: number, turn: number, alpha: number) => {
    for (const shift of [-1024, 0, 1024]) for (const [off, tone, soft] of [[4, '246,250,255', 0.45], [0, '92,106,136', 1]] as const) {
      marks.fillStyle = `rgba(${tone},${alpha * soft})`
      marks.beginPath()
      marks.ellipse(x + off, y + off + shift, w, h, turn, 0, 7)
      marks.fill()
    }
  }
  for (const x of [66, 158]) for (const [off, wide, tone] of [[-5, 34, 'rgba(240,246,255,.4)'], [0, 22, 'rgba(104,120,154,.6)'], [7, 8, 'rgba(80,94,128,.45)']] as const) {
    marks.fillStyle = tone
    marks.fillRect(x + off, 0, wide, 1024)
  }
  for (let i = 0; i < 4; i++) oval(i % 2 ? 24 : 232, i * 256 + 60, 9, 11, 0, 0.8)
  for (let i = 0; i < 2; i++) for (const [x, y, w, h] of [[352, 90, 15, 34], [416, 100, 15, 34], [380, 236, 11, 15], [390, 310, 11, 15]]) oval(x + (rand() - 0.5) * 16, i * 512 + y + (rand() - 0.5) * 24, w, h, (rand() - 0.5) * 0.3, 0.6)
  for (let i = 0; i < 4; i++) {
    const x = 640 + (i % 2 ? 44 : -44) + (rand() - 0.5) * 14
    oval(x, i * 256 + 90, 27, 40, (i % 2 ? 1 : -1) * 0.14, 0.85)
    oval(x, i * 256 + 148, 20, 26, 0, 0.85)
  }
  const glide = marks.createLinearGradient(768, 0, 1024, 0)
  for (const [k, alpha] of [[0, 0], [0.14, 0.75], [0.86, 0.75], [1, 0]]) glide.addColorStop(k, `rgba(150,170,204,${alpha})`)
  marks.fillStyle = glide
  marks.fillRect(768, 0, 256, 1024)
  for (let i = 0; i < 46; i++) {
    marks.fillStyle = rand() < 0.5 ? `rgba(240,246,255,${rand() * 0.4})` : `rgba(80,94,126,${rand() * 0.34})`
    marks.fillRect(800 + rand() * 190, 0, 2 + rand() * 6, 1024)
  }
  const worn = marks.createRadialGradient(1536, 512, 80, 1536, 512, 500)
  for (const [k, alpha] of [[0, 0.6], [0.55, 0.36], [1, 0]]) worn.addColorStop(k, `rgba(140,154,184,${alpha})`)
  marks.fillStyle = worn
  marks.fillRect(1024, 0, 1024, 1024)
  for (let i = 0; i < 260; i++) {
    const [a, r] = [rand() * 6.3, rand() ** 0.7 * 440]
    for (const heel of [0, 1]) {
      marks.fillStyle = `rgba(84,97,128,${(0.35 + rand() * 0.4) * (1 - r / 500)})`
      marks.beginPath()
      marks.ellipse(1536 + Math.cos(a) * r + Math.sin(i) * heel * 20, 512 + Math.sin(a) * r + Math.cos(i) * heel * 20, heel ? 7 : 9, heel ? 8 : 14, -i, 0, 7)
      marks.fill()
    }
  }

  const rink = canvas(1024, 1024)
  rink.fillStyle = '#5f7688'
  rink.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 130; i++) drift(rink, rand() * 1024, rand() * 1024, 30 + rand() * 170, 0.7 + rand() * 0.6, 0.05 + rand() * 0.13)
  for (let i = 0; i < 700; i++) {
    rink.strokeStyle = `rgba(${rand() < 0.8 ? '226,238,248' : '30,44,58'},${0.08 + rand() * 0.34})`
    rink.lineWidth = 0.8 + rand() * 1.5
    rink.beginPath()
    rink.arc(rand() * 1400 - 180, rand() * 1400 - 180, 40 + rand() * 480, rand() * 6, rand() * 6 + 0.4)
    rink.stroke()
  }

  const slabs = canvas(1024, 1024)
  slabs.fillStyle = '#85837e'
  slabs.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 5200; i++) {
    slabs.fillStyle = `rgba(${rand() < 0.5 ? '52,50,48' : '190,188,182'},${0.03 + rand() * 0.14})`
    slabs.fillRect(rand() * 1024, rand() * 1024, 1 + rand() * 9, 1 + rand() * 7)
  }
  for (let i = 0; i < 60; i++) {
    const [x, y] = [rand() * 1024, 250 + rand() * 300]
    slabs.fillStyle = `rgba(44,40,36,${0.06 + rand() * 0.12})`
    slabs.fillRect(x, y, 3 + rand() * 16, 120 + rand() * 300)
  }
  for (const [x, y, w, h] of [[0, 366, 1024, 9], [0, 236, 1024, 7], [0, 610, 1024, 9], [0, 366, 6, 658], [512, 366, 6, 658], [256, 236, 3, 130], [768, 236, 3, 130]]) {
    slabs.fillStyle = '#34312f'
    slabs.fillRect(x, y, w, h)
    slabs.fillStyle = 'rgba(206,216,230,.8)'
    for (let i = 0; i < 26; i++) slabs.fillRect(w > h ? rand() * 1024 : x, w > h ? y : y + rand() * h, w > h ? 12 + rand() * 60 : w, w > h ? h : 8 + rand() * 40)
  }
  for (let i = 0; i < 6; i++) {
    slabs.strokeStyle = 'rgba(24,22,22,.8)'
    slabs.lineWidth = 2
    slabs.beginPath()
    let [x, y] = [rand() * 1024, 380]
    for (let k = 0; k < 16; k++) slabs.lineTo((x += (rand() - 0.5) * 40), (y += rand() * 44))
    slabs.stroke()
  }
  slabs.fillStyle = '#c4ccda'
  slabs.fillRect(0, 0, 1024, 236)
  for (let i = 0; i < 150; i++) {
    const [x, y, r] = [rand() * 1024, 250 + rand() ** 1.7 * 420, 12 + rand() * 46]
    for (let k = 0; k < r * 5; k++) {
      const [a, d] = [rand() * 6.3, rand() ** 0.6 * r]
      slabs.fillStyle = `rgba(${200 + rand() * 24},${208 + rand() * 24},${224 + rand() * 20},${0.5 + rand() * 0.5})`
      slabs.beginPath()
      slabs.ellipse((x + Math.cos(a) * d * 1.15 + 1024) % 1024, y + Math.sin(a) * d, 1.4 + rand() * 4.4 * (1 - d / r / 1.4), 1.2 + rand() * 3.6 * (1 - d / r / 1.4), a, 0, 7)
      slabs.fill()
    }
  }

  const clean = (options: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(options)
    m.defines!.CLEAN = ''
    return m
  }
  const grainMap = texture(grain)
  const roomMap = texture(rooms)
  const boardMap = texture(board)
  const embers = clean({ color: 0x2a0f06, emissive: 0xff5a14, emissiveIntensity: 3 })
  const sparks = new THREE.MeshBasicMaterial({ vertexColors: true })
  const materials: Record<Kind, [THREE.Material, number, boolean]> = {
    wood: [new THREE.MeshStandardMaterial({ map: grainMap, vertexColors: true, roughness: 0.75 }), 330, true],
    fine: [new THREE.MeshStandardMaterial({ map: grainMap, vertexColors: true, roughness: 0.7 }), 90, true],
    log: [new THREE.MeshStandardMaterial({ map: texture(siding), bumpMap: texture(bump, false), bumpScale: 3, vertexColors: true, roughness: 0.6 }), 420, true],
    paint: [new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), 300, true],
    concrete: [new THREE.MeshStandardMaterial({ map: photo('concrete_wall_008', 'diff'), color: new THREE.Color(1.3, 1.45, 1.95), vertexColors: true, roughness: 0.92 }), 200, false],
    snow: [clean({ map: photo('snow_02', 'diff'), normalMap: photo('snow_02', 'nor'), normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.9 }), 200, false],
    deck: [clean({ map: texture(plank), roughness: 0.72 }), 280, false],
    glow: [new THREE.MeshBasicMaterial({ vertexColors: true }), 520, false],
    spark: [sparks, 520, false],
    bead: [sparks, 230, false],
    room: [clean({ color: 0x0d0c0b, map: roomMap, emissiveMap: roomMap, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.08 }), 420, false],
    sign: [clean({ map: boardMap, emissiveMap: boardMap, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.6 }), 150, false],
    lattice: [clean({ alphaMap: texture(net, false), alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }), 130, true],
    reed: [clean({ map: texture(reeds), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95 }), 170, false],
    needle: [clean({ map: texture(branch), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }), 420, true],
    track: [clean({ map: texture(tracks), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 }), 160, false],
    ice: [clean({ map: texture(rink), roughness: 0.16, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 220, false],
    ember: [embers, 160, false],
    mark: [clean({ map: texture(marks), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 }), 120, false],
    small: [clean({ vertexColors: true, roughness: 0.7 }), 110, false],
    hull: [clean({ vertexColors: true, roughness: 0.55 }), 260, true],
    bank: [clean({ map: texture(slabs), roughness: 0.94, side: THREE.DoubleSide }), 420, false],
  }
  ;(materials.glow[0] as THREE.MeshBasicMaterial).color.setScalar(2.6)
  materials.snow[0].onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vec3(0.79, 0.83, 0.89) * (0.72 + 0.42 * pow(texture2D(map, vMapUv).r, 0.45));')
  }
  materials.reed[0].onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec2 spread = fwidth(vMapUv) * vec2(2048.0, 1024.0);
      diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.5 * max(0.0, log2(max(spread.x, spread.y)))));`)
  }
  sparks.color.setScalar(2.2)

  const bulb = (kind: Kind, p: THREE.Vector3, size: number, tint: number) => add(kind, new THREE.SphereGeometry(size, 7, 5).translate(p.x, p.y, p.z), tint)
  const garland = (a: THREE.Vector3, b: THREE.Vector3, sag: number, step = 0.75, colors = [WARM], kind: Kind = 'glow') => {
    const long = a.distanceTo(b)
    const count = Math.max(4, Math.round(long / step))
    const at = (k: number) => a.clone().lerp(b, k / count).add(new THREE.Vector3(0, -sag * 4 * (k / count) * (1 - k / count), 0))
    const world0 = place(0, 0, 0)
    for (let k = 0; k < count; k += 2) world0.tube('fine', at(k).toArray(), at(Math.min(count, k + 2)).toArray(), 0.009, BLACK, 3)
    for (let k = 1; k < count; k++) bulb(kind, at(k).add(new THREE.Vector3(0, -0.07, 0)), 0.035, colors[k % colors.length])
  }
  const picture = (at: Place, name: string, w: number, h: number, x: number, y: number, z: number, yaw = 0, tilt = 0) => {
    const g = new THREE.PlaneGeometry(w, h)
    const [u, v, du, dv] = regions[name]
    const uv = g.getAttribute('uv')
    for (let i = 0; i < 4; i++) uv.setXY(i, u + uv.getX(i) * du, v + uv.getY(i) * dv)
    at.put('sign', g.rotateX(tilt).rotateY(yaw).translate(x, y, z))
  }
  const glazing = (at: Place, w: number, h: number, x: number, y: number, z: number, yaw = 0, k = Math.floor(rand() * 4)) => {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.getAttribute('uv')
    const span = Math.min(0.24, 0.25 * Math.max(0.35, w / h / 1.4))
    for (let i = 0; i < 4; i++) uv.setXY(i, k * 0.25 + 0.005 + uv.getX(i) * span, uv.getY(i))
    at.put('room', g.rotateY(yaw).translate(x, y, z))
  }

  const lantern = (x: number, z: number, y: number, power = 118) => {
    const p = place(x, y, z)
    p.tube('paint', [0, 0, 0], [0, 0.5, 0], 0.085, BLACK, 8)
    p.tube('paint', [0, 0.5, 0], [0, 4, 0], 0.05, BLACK, 8, 0.036)
    p.tube('paint', [0, 3.92, 0], [0, 4.02, 0], 0.07, BLACK, 8, 0.3)
    p.tube('paint', [0, 4.02, 0], [0, 4.09, 0], 0.34, BLACK, 16, 0.31)
    p.put('glow', new THREE.RingGeometry(0.07, 0.31, 16).rotateX(Math.PI / 2).translate(0, 4.012, 0), WARM)
    p.put('glow', new THREE.CylinderGeometry(0.345, 0.345, 0.03, 16, 1, true).translate(0, 4.035, 0), WARM)
    p.solid(0.16, 4, 0.16, 0, 2, 0)
    p.light(0, 3.9, 0, power, 17.5)
  }
  const bench = (x: number, z: number, y: number, yaw: number) => {
    const p = place(x, y, z, yaw)
    for (const s of [-0.75, 0.75]) {
      p.box('paint', 0.06, 0.44, 0.06, s, 0.22, 0.2, BLACK)
      p.box('paint', 0.06, 0.86, 0.06, s, 0.43, -0.22, BLACK, -0.16)
      p.box('paint', 0.06, 0.05, 0.5, s, 0.42, 0, BLACK)
      p.box('paint', 0.05, 0.04, 0.44, s, 0.65, 0, BLACK)
    }
    for (const k of [-0.18, -0.06, 0.06, 0.18]) p.box('wood', 1.9, 0.045, 0.1, 0, 0.465, k, HONEY)
    for (const k of [0, 1, 2]) p.box('wood', 1.9, 0.09, 0.035, 0, 0.6 + k * 0.125, -0.235 - k * 0.02, HONEY, -0.16)
    p.solid(1.9, 0.9, 0.5, 0, 0.45, 0)
  }
  const bin = (x: number, z: number, y: number) => {
    const p = place(x, y, z, 0.4)
    p.tube('paint', [0, 0.05, 0], [0, 0.72, 0], 0.2, 0x33383c, 10, 0.22)
    p.tube('paint', [0, 0.72, 0], [0, 0.76, 0], 0.235, BLACK, 10)
    for (let i = 0; i < 10; i++) p.box('fine', 0.07, 0.6, 0.025, Math.sin(i * 0.628) * 0.23, 0.38, Math.cos(i * 0.628) * 0.23, BROWN, 0, i * 0.628)
    p.solid(0.44, 0.76, 0.44, 0, 0.38, 0)
  }
  const railing = (a: [number, number], b: [number, number], y: number, tint = DARK) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const p = place((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]))
    const spans = Math.max(1, Math.round(long / 2))
    for (let k = 0; k <= spans; k++) p.box('wood', 0.1, 1.12, 0.1, -long / 2 + (k / spans) * long, 0.56, 0, tint)
    p.box('wood', long + 0.08, 0.05, 0.15, 0, 1.13, 0, tint)
    p.box('wood', long, 0.09, 0.04, 0, 0.98, 0, tint)
    p.box('wood', long, 0.09, 0.04, 0, 0.16, 0, tint)
    const slats = Math.round(long / 0.155)
    for (let k = 1; k < slats; k++) p.box('fine', 0.07, 0.82, 0.024, -long / 2 + (k / slats) * long, 0.57, 0.02, tint, 0, 0, 0, true)
    p.solid(long, 1.2, 0.12, 0, 0.6, 0)
  }
  const platform = (p: Place, x0: number, x1: number, z0: number, z1: number, top: number, bed: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, top, (z0 + z1) / 2)
    const uv = g.getAttribute('uv')
    const at = g.getAttribute('position')
    for (let i = 0; i < 4; i++) uv.setXY(i, at.getZ(i) / 3.2 + 0.3, at.getX(i) / 6.4)
    p.put('deck', g)
    p.box('wood', x1 - x0, 0.26, z1 - z0, (x0 + x1) / 2, top - 0.14, (z0 + z1) / 2, DARK)
    p.solid(x1 - x0, 0.3, z1 - z0, (x0 + x1) / 2, top - 0.15, (z0 + z1) / 2)
    const [nx, nz] = [Math.max(1, Math.round((x1 - x0) / 3)), Math.max(1, Math.round((z1 - z0) / 3))]
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) p.tube('wood', [x0 + 0.15 + (i / nx) * (x1 - x0 - 0.3), bed, z0 + 0.15 + (j / nz) * (z1 - z0 - 0.3)], [x0 + 0.15 + (i / nx) * (x1 - x0 - 0.3), top - 0.2, z0 + 0.15 + (j / nz) * (z1 - z0 - 0.3)], 0.11, DARK, 7)
  }

  const last = shoreline.length - 1
  const views = [[-262, -58], [-211, -158], [-120, -259], [-2, -308]].map(([x, z]) => THREE.MathUtils.clamp(nearest(x, z), 3, last - 3))
  const exits = [[-229, -108], [-204, -208], [-62, -278]].map(([x, z]) => nearest(x, z))
  surface('deck', shoreline.map((_, i) => ({ a: [across(i, WIDE)[0], LEVEL, across(i, WIDE)[1]] as V, b: [across(i, 0)[0], LEVEL, across(i, 0)[1]] as V, v: (i * 2) / 6.4 })))
  surface('wood', shoreline.map((_, i) => ({ a: [across(i, WIDE)[0], LEVEL - 0.34, across(i, WIDE)[1]] as V, b: [across(i, WIDE)[0], LEVEL + 0.005, across(i, WIDE)[1]] as V, v: i })), [0, 0.3], DARK)
  surface('snow', shoreline.map((_, i) => ({ a: [across(i, 0.12)[0], LEVEL + 0.05 + rand() * 0.07, across(i, 0.12)[1]] as V, b: [across(i, -1.5)[0], LEVEL - 0.02 + rand() * 0.1, across(i, -1.5)[1]] as V, v: i })))
  const verge = shoreline.map((_, i) => [-1.4, -3, -4.6, -6, -6.9].map((out) => height(...across(i, out))))
  const lawn = [-1.4, -3, -4.6, -6, -6.9].map((out, k) => shoreline.map((_, i): V => {
    const list = verge.slice(Math.max(0, i - 2), i + 3).map((row) => row[k])
    const level = list.reduce((sum, v) => sum + v, 0) / list.length
    return [across(i, out)[0], k === 0 ? LEVEL + 0.04 : k === 4 ? Math.min(...list) - 0.3 : k === 3 ? level + 0.05 : Math.max(Math.max(...list) + 0.06, LEVEL + [0, -0.02, -0.12][k]), across(i, out)[1]]
  }))
  for (const k of [0, 1, 2, 3]) surface('snow', shoreline.map((_, i) => ({ a: lawn[k][i], b: lawn[k + 1][i], v: i * 0.77 })), [k * 0.6, (k + 1) * 0.6], WHITE, (i) => k > 0 || i % 2 === 1)
  for (let i = 0; i < last; i++) {
    const [a, b] = [across(i, WIDE), across(i + 1, WIDE)]
    const s = shoreline[i]
    const yaw = Math.atan2(-s.dz, s.dx)
    const p = place(s.x, 0, s.z, yaw)
    if (i % 2 === 0) {
      p.solid(4.5, 0.3, WIDE + 2.4, 2, LEVEL - 0.15, -WIDE / 2 + 1.2)
      p.tube('wood', [0, WATER - 0.2, -WIDE + 0.25], [0, LEVEL - 0.1, -WIDE + 0.25], 0.12, DARK, 7)
      p.tube('wood', [0, WATER - 0.2, -WIDE / 2], [0, LEVEL - 0.1, -WIDE / 2], 0.12, DARK, 6)
      p.box('wood', 0.14, 0.2, WIDE - 0.2, 0, LEVEL - 0.24, -WIDE / 2, DARK)
      if (i % 4 === 0) p.tube('wood', [0, WATER + 0.1, -WIDE + 0.25], [3.9, LEVEL - 0.35, -WIDE + 0.25], 0.055, DARK, 5)
    }
    if (views.some((v) => i >= v - 2 && i < v + 2) || exits.some((v) => i === v)) continue
    railing(a, b, LEVEL)
  }
  const posts: THREE.Vector3[] = []
  for (let i = 1; i < last; i += 10) {
    const [x, z] = across(i, 0.32)
    lantern(x, z, LEVEL, 128)
    posts.push(new THREE.Vector3(x, LEVEL + 3.85, z))
    if (i + 5 < last) {
      const [bx, bz] = across(i + 4, 0.55)
      const s = shoreline[i + 4]
      bench(bx, bz, LEVEL, Math.atan2(-s.dz, s.dx) + Math.PI)
      if (i % 20 === 1) bin(...across(i + 6, 0.4), LEVEL)
    }
  }
  posts.slice(1).forEach((p, i) => garland(posts[i], p, 0.75, 0.9))

  for (const e of exits) {
    const s = shoreline[e]
    const p = place(s.x, 0, s.z, Math.atan2(-s.dz, s.dx))
    for (let k = 0; k < 9; k++) p.box('wood', 1.8, 0.07, 0.34, 1, LEVEL - 0.12 - k * 0.21, -WIDE - 0.2 - k * 0.32, BROWN)
    for (const x of [0.06, 1.94]) {
      p.box('wood', 0.08, 0.24, 3.5, x, LEVEL - 1.02, -WIDE - 1.5, DARK, -0.582)
      p.box('wood', 0.07, 0.07, 3.4, x, LEVEL + 0.02, -WIDE - 1.45, DARK, -0.582)
      for (const k of [0, 1, 2]) p.box('wood', 0.08, 1.1, 0.08, x, LEVEL + 0.42 - k * 0.92, -WIDE - 0.1 - k * 1.4, DARK)
      p.solid(0.08, 1, 3.5, x, LEVEL - 0.45, -WIDE - 1.5, -0.582)
    }
    p.solid(1.8, 0.12, 3.8, 1, LEVEL - 1.02, -WIDE - 1.5, -0.582)
    p.tube('paint', [-0.4, LEVEL, -WIDE - 0.12], [-0.4, LEVEL + 2.3, -WIDE - 0.12], 0.035, STEEL)
    p.box('paint', 0.66, 0.88, 0.03, -0.4, LEVEL + 1.95, -WIDE - 0.16, STEEL)
    picture(p, 'ice', 0.62, 0.84, -0.4, LEVEL + 1.95, -WIDE - 0.13)
  }

  const pergola = (p: Place, x0: number, x1: number, z0: number, z1: number, y: number) => {
    for (const x of [x0, x1]) for (const z of [z0, z1]) {
      p.box('wood', 0.16, 2.6, 0.16, x, y + 1.3, z, BROWN)
      p.box('wood', 0.09, 0.85, 0.09, x + (x === x0 ? 0.28 : -0.28), y + 2.25, z, BROWN, 0, 0, x === x0 ? -0.78 : 0.78)
      p.solid(0.18, 2.6, 0.18, x, y + 1.3, z)
    }
    for (const z of [z0, z1]) p.box('wood', x1 - x0 + 0.9, 0.2, 0.1, (x0 + x1) / 2, y + 2.66, z, BROWN)
    const beams = Math.round((x1 - x0) / 0.5)
    for (let i = 0; i <= beams; i++) p.box('wood', 0.07, 0.16, z1 - z0 + 0.9, x0 + (i / beams) * (x1 - x0), y + 2.82, (z0 + z1) / 2, HONEY)
    for (const z of [z0, z1]) garland(p.point(x0, y + 2.55, z), p.point(x1, y + 2.55, z), 0.16, 0.36)
    garland(p.point(x0, y + 2.6, z0), p.point(x1, y + 2.6, z1), 0.3, 0.4)
    garland(p.point(x1, y + 2.6, z0), p.point(x0, y + 2.6, z1), 0.3, 0.4)
    p.light((x0 + x1) / 2, y + 2.5, (z0 + z1) / 2, 62, 11)
  }
  const swing = (p: Place, x: number, z: number, top: number, floor: number, bench = true) => play.swings.push({ at: p.point(x, top, z), yaw: p.yaw, bench, floor: p.point(x, floor, z).y })
  const guest = (look: number, at: THREE.Vector3, yaw: number, role: Role, size = 1) => play.guests.push({ look, at, yaw, role, size })
  const porch = (p: Place, x: number, z: number, wide: number) => {
    for (let k = 1; k < 6; k++) {
      const q = p.point(x, 0, z + k * 0.32 - 0.16)
      if (-k * 0.17 < Y(q.x, q.z) - q.y + 0.02) return
      p.box('concrete', wide, 0.5, 0.34, x, -k * 0.17 - 0.25, z + k * 0.32 - 0.16, 0xa8a49c)
      p.solid(wide, 0.5, 0.34, x, -k * 0.17 - 0.25, z + k * 0.32 - 0.16)
    }
  }
  views.forEach((v, k) => {
    const s = shoreline[v]
    const p = place(s.x, 0, s.z, Math.atan2(-s.dz, s.dx))
    const [half, deep] = [4.05, 4.4]
    platform(p, -half, half, -WIDE - deep, -WIDE + 0.1, LEVEL, WATER - 0.2)
    const corner = (x: number, z: number): [number, number] => {
      const q = p.point(x, 0, z)
      return [q.x, q.z]
    }
    const ends = k === 1 ? [[-half, 0.9], [2.9, half]] : [[-half, half]]
    for (const [a, b] of ends) railing(corner(a, -WIDE - deep + 0.08), corner(b, -WIDE - deep + 0.08), LEVEL)
    for (const x of [-half + 0.06, half - 0.06]) railing(corner(x, -WIDE - deep + 0.08), corner(x, -WIDE), LEVEL)
    if (k === 1) {
      for (let i = 0; i < 9; i++) p.box('wood', 2, 0.07, 0.34, 1.9, LEVEL - 0.12 - i * 0.21, -WIDE - deep - 0.2 - i * 0.32, BROWN)
      p.solid(2, 0.12, 3.8, 1.9, LEVEL - 1.02, -WIDE - deep - 1.5, -0.582)
      for (const x of [0.85, 2.95]) {
        p.box('wood', 0.08, 0.24, 3.5, x, LEVEL - 1.02, -WIDE - deep - 1.5, DARK, -0.582)
        p.box('wood', 0.07, 0.07, 3.4, x, LEVEL + 0.02, -WIDE - deep - 1.45, DARK, -0.582)
        for (const i of [0, 1, 2]) p.box('wood', 0.08, 1.1, 0.08, x, LEVEL + 0.42 - i * 0.92, -WIDE - deep - 0.1 - i * 1.4, DARK)
      }
      for (const x of [-3, -1]) p.box('wood', 1.7, 0.06, 0.4, x, LEVEL + 0.45, -WIDE - deep + 0.6, HONEY)
      for (const x of [-3.7, -2.3, -1.7, -0.3]) p.box('wood', 0.1, 0.44, 0.34, x, LEVEL + 0.22, -WIDE - deep + 0.6, DARK)
    }
    if (k > 1) {
      pergola(p, -3.2, 3.2, -WIDE - 3.6, -WIDE - 0.9, LEVEL)
      swing(p, -1.5, -WIDE - 2.2, LEVEL + 2.55, LEVEL)
      swing(p, 1.5, -WIDE - 2.2, LEVEL + 2.55, LEVEL)
    }
    if (k === 0) {
      const stroke = (x: number, x0: number, y0: number, x1: number, y1: number) => {
        const long = Math.hypot(x1 - x0, y1 - y0)
        const [cx, cy, lean] = [x + (x0 + x1) / 2, (y0 + y1) / 2 + LEVEL + 0.42, Math.atan2(y1 - y0, x1 - x0)]
        p.box('paint', long + 0.16, 0.2, 0.3, cx, cy, -WIDE - 3.5, RED, 0, 0, lean)
        p.box('glow', long + 0.04, 0.09, 0.02, cx, cy, -WIDE - 3.34, 0xff6a4a, 0, 0, lean)
        p.box('glow', long + 0.04, 0.09, 0.02, cx, cy, -WIDE - 3.66, 0xff6a4a, 0, 0, lean)
      }
      const glyphs: Record<string, number[][]> = {
        Х: [[0, 0, 0.72, 1.4], [0, 1.4, 0.72, 0]], И: [[0, 0, 0, 1.4], [0.74, 0, 0.74, 1.4], [0, 0.06, 0.74, 1.34]],
        М: [[0, 0, 0, 1.4], [0.86, 0, 0.86, 1.4], [0, 1.36, 0.43, 0.6], [0.86, 1.36, 0.43, 0.6]], А: [[0, 0, 0.4, 1.4], [0.8, 0, 0.4, 1.4], [0.16, 0.42, 0.64, 0.42]],
        Ш: [[0, 0, 0, 1.4], [0.46, 0, 0.46, 1.4], [0.92, 0, 0.92, 1.4], [0, 0.02, 0.92, 0.02]],
      }
      let pen = -3.08
      for (const letter of 'ХИММАШ') {
        for (const [x0, y0, x1, y1] of glyphs[letter]) stroke(pen, x0, y0, x1, y1)
        pen += { Х: 1.02, И: 1.04, М: 1.16, А: 1.08, Ш: 1 }[letter]!
      }
      p.box('concrete', 6.7, 0.32, 0.7, 0.05, LEVEL + 0.16, -WIDE - 3.5, 0xb8b4ac)
      p.solid(6.7, 1.9, 0.6, 0.05, LEVEL + 0.95, -WIDE - 3.5)
      p.light(0, LEVEL + 1.4, -WIDE - 2.4, 34, 7, [1, 0.32, 0.2])
      guest(4, p.point(0.4, LEVEL, -WIDE - 0.6), p.yaw + Math.PI, 'photo')
    }
    if (k === 1) guest(3, p.point(-1.6, LEVEL, -WIDE - deep + 1.4), Math.PI + p.yaw, 'watch')
  })

  const board3 = (x: number, z: number, yaw: number, y = Y(x, z)) => {
    const p = place(x, y - 0.1, z, yaw)
    for (const s of [-0.95, 0.95]) p.box('wood', 0.12, 2.5, 0.12, s, 1.25, 0, DARK)
    p.box('wood', 1.9, 1.3, 0.05, 0, 1.55, 0, DARK)
    picture(p, 'plan', 1.7, 1.17, 0, 1.55, 0.032)
    picture(p, 'plan', 1.7, 1.17, 0, 1.55, -0.032, Math.PI)
    for (const s of [-1, 1]) p.box('wood', 2.4, 0.05, 0.5, 0, 2.62, s * 0.2, ROOF, s * 0.5)
    p.solid(2, 2.4, 0.16, 0, 1.2, 0)
    p.box('glow', 1.5, 0.02, 0.03, 0, 2.38, 0.14, WARM)
  }
  const pointer = (x: number, z: number, y = Y(x, z)) => {
    const p = place(x, y, z, 0.3)
    p.tube('wood', [0, -0.2, 0], [0, 2.9, 0], 0.075, DARK, 8)
    ;['way1', 'way2', 'way3', 'way4'].forEach((name, i) => {
      const turned = place(x, y, z, 0.3 + [0.2, -0.35, 0.05, -0.8][i])
      turned.box('wood', 1.5, 0.25, 0.04, 0.2, 2.65 - i * 0.29, 0.1, BROWN)
      picture(turned, name, 1.46, 0.226, 0.2, 2.65 - i * 0.29, 0.122)
    })
    p.solid(0.16, 2.9, 0.16, 0, 1.45, 0)
  }

  const stair = { from: [-262, -27], to: [-276, -36] }
  const run = Math.hypot(stair.to[0] - stair.from[0], stair.to[1] - stair.from[1])
  const lean = [(stair.to[0] - stair.from[0]) / run, (stair.to[1] - stair.from[1]) / run]
  const slab = Math.atan2(-lean[1], lean[0])
  for (let k = 0; k < 11; k++) {
    const [x, z] = [stair.from[0] + lean[0] * (k + 0.5) * (run / 11), stair.from[1] + lean[1] * (k + 0.5) * (run / 11)]
    const p = place(x, height(x, z), z, slab)
    p.box('concrete', run / 11 + 0.04, 0.3, 2.5, 0, 0.02, 0, 0xc2beb4)
    p.solid(run / 11 + 0.04, 0.3, 2.5, 0, 0.02, 0)
    p.box('paint', 0.05, 0.31, 2.5, run / 22, 0.02, 0, 0x8d8a84)
    for (const s of [-1.3, 1.3]) {
      if (k % 2 === 0) p.tube('paint', [0, 0, s], [0, 1.1, s], 0.025, STEEL)
      if (k < 10) {
        const [nx, nz] = [x + lean[0] * (run / 11), z + lean[1] * (run / 11)]
        const drop = height(nx, nz) - height(x, z)
        for (const h of [0.6, 1.1]) p.tube('paint', [0, h, s], [run / 11, h + drop, s], 0.025, STEEL)
      }
    }
  }
  const gate = place(stair.from[0] - lean[0] * 0.5, height(-262, -27), stair.from[1] - lean[1] * 0.5, slab)
  for (const s of [-1.9, 1.9]) {
    gate.box('concrete', 0.7, 0.7, 0.7, 0, 0.25, s, 0xb8b4ac)
    for (const e of [-0.14, 0.14]) gate.box('wood', 0.16, 3.6, 0.16, e, 2.3, s, BROWN)
    gate.box('wood', 0.5, 0.1, 0.1, 0, 1.4, s, DARK)
    gate.solid(0.6, 4, 0.6, 0, 2, s)
    gate.box('glow', 0.05, 2.6, 0.05, 0, 2.2, s, WARM)
  }
  gate.box('wood', 0.52, 0.82, 4.9, 0, 3.75, 0, DARK)
  gate.box('wood', 0.8, 0.09, 5.3, 0, 4.22, 0, BROWN)
  picture(gate, 'gate', 4.5, 0.68, -0.27, 3.75, 0, -Math.PI / 2)
  picture(gate, 'gate', 4.5, 0.68, 0.27, 3.75, 0, Math.PI / 2)
  garland(gate.point(0.12, 3.3, -1.8), gate.point(0.12, 3.3, 1.8), 0.25, 0.3)
  gate.light(0.6, 3.6, 0, 88, 15)
  board3(-268.6, -36.4, slab + Math.PI / 2 + 0.5)
  pointer(...across(4, 0.35), LEVEL)

  const face = Math.atan2(-(across(nearest(...(CAFE as [number, number])), 0)[0] - CAFE[0]) * -1, across(nearest(...(CAFE as [number, number])), 0)[1] - CAFE[1])
  const cafe = place(CAFE[0], Y(CAFE[0], CAFE[1]) + 0.35, CAFE[1], face)
  cafe.box('concrete', 5, 1.4, 3, 0, -0.7, 0, 0xa8a49c)
  cafe.box('log', 4.8, 0.95, 2.6, 0, 0.475, 0, 0x458f7c)
  cafe.box('log', 4.8, 1.7, 1.1, 0, 1.75, -0.74, 0x458f7c)
  cafe.box('log', 0.5, 1.7, 1.6, -2.15, 1.75, 0.5, 0x458f7c)
  cafe.box('log', 0.5, 1.7, 1.6, 2.15, 1.75, 0.5, 0x458f7c)
  for (const x of [-1.27, 1.27]) glazing(cafe, 1.27, 1.5, x, 1.72, 1.2, 0, 1)
  glazing(cafe, 1.6, 1.5, 0, 1.72, -0.17, 0, 2)
  cafe.box('glow', 0.9, 0.05, 0.12, 0, 2.5, 0.3, WARM)
  guest(14, cafe.point(0, 0, 0.45), cafe.yaw, 'trade')
  play.counter.push(...[-0.85, 0.85, 2].map((x) => cafe.point(x, 0, 2)).map((q) => q.setY(Y(q.x, q.z))))
  cafe.box('wood', 4.2, 0.07, 0.5, 0, 0.98, 1.42, HONEY)
  for (const x of [-1.9, -0.63, 0.63, 1.9]) cafe.box('paint', 0.07, 1.55, 0.08, x, 1.74, 1.24, WHITE)
  cafe.box('wood', 5.5, 0.16, 3.9, 0, 2.72, 0.3, DARK, 0.07)
  cafe.box('paint', 5, 0.62, 0.08, 0, 3.12, 2, 0x143a34)
  picture(cafe, 'coffee', 3.2, 0.6, 0, 3.13, 2.045)
  picture(cafe, 'menu', 0.62, 0.95, -2.15, 1.75, 1.32)
  garland(cafe.point(-2.6, 2.6, 2.1), cafe.point(2.6, 2.6, 2.1), 0.14, 0.3)
  cafe.solid(5, 2.8, 2.8, 0, 1.4, 0)
  cafe.solid(5, 1.4, 3, 0, -0.7, 0)
  cafe.light(0, 2.4, 2.6, 78, 12)
  for (const x of [-2.4, 2.4]) cafe.box('paint', 0.12, 2.6, 0.06, x, 1.3, -1.31, WHITE)
  cafe.box('paint', 4.9, 0.1, 0.07, 0, 0.05, -1.32, WHITE)
  glazing(cafe, 1.7, 1, -0.85, 1.65, -1.33, Math.PI, 2)
  for (const x of [-1.72, -0.85, 0.02]) cafe.box('paint', 0.07, 1.06, 0.07, x, 1.65, -1.34, WHITE)
  for (const y of [1.12, 2.18]) cafe.box('paint', 1.81, 0.07, 0.09, -0.85, y, -1.34, WHITE)
  cafe.box('wood', 1.9, 0.06, 0.22, -0.85, 1.06, -1.4, HONEY)
  cafe.box('wood', 0.92, 2.02, 0.06, 1.35, 1.01, -1.33, BROWN)
  for (const x of [0.86, 1.84]) cafe.box('paint', 0.08, 2.1, 0.09, x, 1.05, -1.34, WHITE)
  cafe.box('paint', 1.06, 0.08, 0.09, 1.35, 2.09, -1.34, WHITE)
  glazing(cafe, 0.5, 0.55, 1.35, 1.6, -1.37, Math.PI, 0)
  cafe.box('paint', 0.04, 0.16, 0.05, 1.04, 1.05, -1.39, STEEL)
  cafe.box('paint', 0.3, 0.08, 0.24, 1.35, 2.34, -1.42, BLACK)
  cafe.box('glow', 0.22, 0.04, 0.18, 1.35, 2.29, -1.43, WARM)
  picture(cafe, 'coffee', 2.3, 0.4, -0.85, 2.44, -1.335, Math.PI)
  cafe.light(0.4, 2.3, -2.3, 56, 10)
  if (!LOOK.bare) cafe.put('snow', new RoundedBoxGeometry(5.56, 0.2, 3.96, 3, 0.1).rotateX(0.07).translate(0, 2.87, 0.3))
  for (const [x, z] of [[-3.6, 2.7], [3.4, 3.1]]) {
    const q = cafe.point(x, 0, z)
    const t = place(q.x, Y(q.x, q.z), q.z)
    t.tube('paint', [0, 0, 0], [0, 1.08, 0], 0.04, BLACK)
    t.tube('wood', [0, 1.08, 0], [0, 1.13, 0], 0.36, HONEY, 14)
    t.tube('paint', [0, 0, 0], [0, 0.03, 0], 0.24, BLACK, 12)
    t.tube('paint', [0.1, 1.13, 0.05], [0.1, 1.24, 0.05], 0.03, RED, 8, 0.04)
    t.solid(0.6, 1.1, 0.6, 0, 0.55, 0)
  }

  const ribbon = (pts: number[][], wide: number, u: [number, number], lift = 0.03) => surface('track', smooth(pts, 2.5).map(({ p, d, s }) => {
    const [ax, az, bx, bz] = [p.x + (d.z * wide) / 2, p.z - (d.x * wide) / 2, p.x - (d.z * wide) / 2, p.z + (d.x * wide) / 2]
    return { a: [ax, WATER + lift, az] as V, b: [bx, WATER + lift, bz] as V, v: s / 4 }
  }), u)
  ribbon(COURSE, 4.2, [0, 0.499])

  const RINK = play.rink = { x: across(views[1], 0)[0] - 27, z: across(views[1], 0)[1] - 4, w: 26, l: 46 }
  const field = new THREE.Shape()
  const curl = 6
  field.moveTo(-RINK.w / 2 + curl, -RINK.l / 2).lineTo(RINK.w / 2 - curl, -RINK.l / 2).absarc(RINK.w / 2 - curl, -RINK.l / 2 + curl, curl, -Math.PI / 2, 0, false).lineTo(RINK.w / 2, RINK.l / 2 - curl).absarc(RINK.w / 2 - curl, RINK.l / 2 - curl, curl, 0, Math.PI / 2, false).lineTo(-RINK.w / 2 + curl, RINK.l / 2).absarc(-RINK.w / 2 + curl, RINK.l / 2 - curl, curl, Math.PI / 2, Math.PI, false).lineTo(-RINK.w / 2, -RINK.l / 2 + curl).absarc(-RINK.w / 2 + curl, -RINK.l / 2 + curl, curl, Math.PI, Math.PI * 1.5, false)
  const plate = new THREE.ShapeGeometry(field, 8)
  const plateUv = plate.getAttribute('uv')
  for (let i = 0; i < plateUv.count; i++) plateUv.setXY(i, plateUv.getX(i) / 12, plateUv.getY(i) / 12)
  add('ice', plate.rotateX(-Math.PI / 2).translate(RINK.x, WATER + 0.02, RINK.z), WHITE)
  const heap = (x: number, y: number, z: number, w: number, h: number, l: number, yaw: number) => {
    const g = new THREE.SphereGeometry(1, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2)
    const at = g.getAttribute('position')
    const phase = rand() * 9
    for (let i = 0; i < at.count; i++) {
      const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)]
      const rough = 1 + 0.16 * Math.sin(px * 5 + pz * 7 + phase) + 0.1 * Math.sin(pz * 13 + phase * 2)
      at.setXYZ(i, px * w * rough, py * h * rough, pz * l)
    }
    g.computeVertexNormals()
    place(x, y - 0.03, z, yaw).put('snow', g)
  }
  const rim = field.getSpacedPoints(70)
  rim.forEach((q, i) => {
    const r = rim[(i + 1) % rim.length]
    if (Math.hypot(RINK.x + q.x - across(views[1], 8)[0], RINK.z - q.y - across(views[1], 8)[1]) < 3.4) return
    heap(RINK.x + q.x * 1.03, WATER, RINK.z - q.y * 1.02, 0.55 + rand() * 0.35, 0.3 + rand() * 0.28, 1.35, Math.atan2(r.x - q.x, -(r.y - q.y)))
  })
  const masts: THREE.Vector3[][] = [[], []]
  for (let k = 0; k < 5; k++) for (const side of [0, 1]) {
    const [x, z] = [RINK.x + (side ? 1 : -1) * (RINK.w / 2 + 0.9), RINK.z - RINK.l / 2 + 4 + k * ((RINK.l - 8) / 4)]
    const p = place(x, WATER, z)
    p.tube('wood', [0, -0.3, 0], [0, 4.6, 0], 0.09, BROWN, 7, 0.07)
    p.solid(0.18, 4.6, 0.18, 0, 2.3, 0)
    masts[side].push(new THREE.Vector3(x, WATER + 4.45, z))
    if (k % 2 === 0) {
      p.tube('paint', [0, 4.5, 0], [side ? -0.6 : 0.6, 4.55, 0], 0.03, BLACK)
      p.box('paint', 0.36, 0.09, 0.26, side ? -0.6 : 0.6, 4.5, 0, BLACK)
      p.box('glow', 0.3, 0.02, 0.2, side ? -0.6 : 0.6, 4.448, 0, 0xffe2b8)
      p.light(side ? -2 : 2, 4.4, 0, 105, 17, [1, 0.82, 0.6])
    }
  }
  for (let k = 0; k < 5; k++) {
    garland(masts[0][k], masts[1][k], 1.1, 0.8, k % 2 ? [WARM] : [WARM, 0xff4a3a, 0x59b8ff, 0x6ade7a])
    if (k < 4) for (const side of [0, 1]) garland(masts[side][k], masts[side][k + 1], 0.6, 0.8)
  }
  for (const end of [-1, 1]) {
    const p = place(RINK.x, WATER, RINK.z + end * (RINK.l / 2 - 5), end > 0 ? Math.PI : 0)
    for (const s of [-0.9, 0.9]) {
      p.tube('paint', [s, 0, 0], [s, 1.2, 0], 0.04, RED, 8)
      p.tube('paint', [s, 1.2, 0], [s, 0.03, -0.9], 0.025, WHITE)
    }
    p.tube('paint', [-0.9, 1.2, 0], [0.9, 1.2, 0], 0.04, RED, 8)
    p.tube('paint', [-0.9, 0.03, -0.9], [0.9, 0.03, -0.9], 0.025, WHITE)
    p.solid(1.8, 1.2, 0.9, 0, 0.6, -0.5)
    const mesh = new THREE.PlaneGeometry(1.8, 1.5)
    const uv = mesh.getAttribute('uv')
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 2.2)
    p.put('lattice', mesh.rotateX(0.64).translate(0, 0.6, -0.45), WHITE)
  }
  ribbon([across(exits[0], 6.8), [across(exits[0], 6.8)[0] - 8, across(exits[0], 6.8)[1] - 6], [-262, -118], [-276, -132]], 1.7, [0.5, 1], 0.035)
  ribbon([across(views[1], 11), [RINK.x + 13, RINK.z + 4]], 2.4, [0.5, 1], 0.035)
  ribbon([across(exits[1], 6.8), [-222, -222], [-236, -244], [-250, -262]], 1.6, [0.5, 1], 0.035)
  ribbon([across(exits[2], 6.8), [-72, -298], [-88, -320], [-104, -352]], 1.6, [0.5, 1], 0.035)

  const stall = place(RINK.x + 16.6, WATER, RINK.z + 6.5, -0.9)
  for (const x of [-0.7, 0.7]) for (const z of [-0.25, 0.25]) stall.box('wood', 0.07, 0.8, 0.07, x, 0.4, z, DARK)
  stall.box('wood', 1.7, 0.06, 0.7, 0, 0.83, 0, HONEY)
  for (let i = 0; i < 5; i++) {
    const [x, tint] = [-0.62 + i * 0.31, [BLACK, WHITE, 0x2a3f6a, WHITE, BLACK][i]]
    stall.box('small', 0.1, 0.2, 0.12, x, 1.0, -0.06, tint)
    stall.box('small', 0.1, 0.09, 0.24, x, 0.945, 0.02, tint)
    stall.box('small', 0.012, 0.05, 0.28, x, 0.885, 0.02, 0xc8d0d6)
  }
  for (const x of [-0.95, 0.95]) stall.box('wood', 0.08, 2.3, 0.08, x, 1.15, -1.1, DARK)
  stall.box('wood', 2, 0.72, 0.05, 0, 1.95, -1.1, DARK)
  picture(stall, 'rent', 0.96, 0.64, 0, 1.95, -1.07)
  stall.solid(1.7, 0.9, 0.7, 0, 0.45, 0)
  stall.solid(2, 2.3, 0.1, 0, 1.15, -1.1)
  play.skates.copy(stall.point(0, 0, 0.9))
  guest(7, stall.point(0, 0, -0.62), stall.yaw, 'trade')

  const hole = (x: number, z: number) => {
    const p = place(x, WATER, z)
    p.put('paint', new THREE.CircleGeometry(0.11, 14).rotateX(-Math.PI / 2).translate(0, 0.045, 0), 0x05080c)
    p.put('snow', new THREE.TorusGeometry(0.19, 0.075, 6, 14).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0.02, 0))
  }
  const crate = (x: number, z: number, yaw: number, tint: number) => {
    const p = place(x, WATER, z, yaw)
    p.box('paint', 0.5, 0.36, 0.32, 0, 0.2, 0, tint)
    p.box('paint', 0.54, 0.05, 0.36, 0, 0.4, 0, BLACK)
    p.tube('fine', [-0.2, 0.42, 0], [0.2, 0.42, 0], 0.015, BLACK, 4)
  }
  const rod = (x: number, z: number, yaw: number) => {
    const p = place(x, WATER, z, yaw)
    p.box('wood', 0.03, 0.18, 0.12, 0, 0.09, 0.3, HONEY)
    p.tube('fine', [0, 0.16, 0.4], [0, 0.42, -0.02], 0.007, RED, 4)
    p.tube('fine', [0, 0.42, -0.02], [0, 0.03, 0], 0.004, WHITE, 3)
  }
  const auger = (x: number, z: number) => {
    const p = place(x, WATER, z)
    p.tube('paint', [0, -0.05, 0], [0.05, 1.05, 0], 0.018, BLUE)
    for (let i = 0; i < 9; i++) p.put('paint', new THREE.CylinderGeometry(0.075, 0.075, 0.012, 9).rotateX(0.3).translate(i * 0.0025, 0.04 + i * 0.055, 0), BLUE)
    p.tube('paint', [0.05, 1.05, 0], [0.22, 1.05, 0], 0.014, BLACK)
    p.tube('paint', [0.22, 1.05, 0], [0.24, 1.32, 0], 0.016, BLACK)
  }
  const sled = (x: number, z: number, yaw: number) => {
    const p = place(x, WATER, z, yaw)
    const g = new THREE.BoxGeometry(0.6, 0.24, 1.3, 1, 1, 6)
    const at = g.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const k = Math.max(0, at.getZ(i) - 0.3)
      at.setXYZ(i, at.getX(i) * (at.getY(i) > 0 ? 1 : 0.8) * (1 - k * 0.4), at.getY(i) + k * 0.3 + 0.13, at.getZ(i))
    }
    g.computeVertexNormals()
    p.put('paint', g, 0x2a5a2c)
    p.box('paint', 0.36, 0.26, 0.5, 0, 0.32, -0.2, 0xc56a1c)
    p.tube('fine', [0, 0.3, 0.7], [0.3, 0.02, 1.7], 0.01, YELLOW, 4)
  }
  const camp = (x: number, z: number, yaw: number, big: boolean) => {
    const p = place(x, WATER, z, yaw)
    const at = (px: number, pz: number): [number, number] => {
      const q = p.point(px, 0, pz)
      return [q.x, q.z]
    }
    for (const [px, pz] of [[0, 0], [1.4, 0.5], [-1.7, 0.3], [2.6, -1.5], [-3.2, -1], [0.4, -2.6]]) hole(...at(px, pz))
    rod(...at(0, 0), yaw)
    crate(...at(1.4, 1.25), yaw, 0x4a7a3c)
    play.holes.push({ at: p.point(1.4, 0, 0.5), yaw: yaw + Math.PI })
    rod(...at(-1.7, 0.3), yaw + 0.4)
    crate(...at(0, 0.75), yaw, 0x3f6f9c)
    crate(...at(-1.7, 1.1), yaw + 0.3, 0x8d2f24)
    auger(...at(0.75, 0.9))
    sled(...at(2.6, 1.6), yaw + 0.8)
    if (big) {
      TENTS.push([...at(4.6, -2.8), yaw - 0.5, 0], [...at(-5.4, -3.4), yaw + 0.6, 1])
    }
    const q = at(0.75, -0.4)
    const lamp = place(q[0], WATER, q[1])
    lamp.tube('paint', [0, 0, 0], [0, 0.2, 0], 0.06, BLACK, 8)
    lamp.tube('glow', [0, 0.05, 0], [0, 0.17, 0], 0.064, 0xffd9a0, 8)
    lamp.light(0, 1.3, 0, 30, 7, [1, 0.74, 0.46])
    guest(9, p.point(0, 0, 0.75), yaw + Math.PI, 'fish')
    if (big) guest(5, p.point(-1.7, 0, 1.1), yaw + Math.PI + 0.3, 'fish')
  }
  camp(-279, -134, 0.9, true)
  camp(-108, -358, 0.3, false)
  TENTS.push([-252, -266, 1.1, 0])
  hole(-250, -264)
  sled(-249.4, -267.4, 0.4)

  const [cx, cz] = CAPE
  const pit = (x: number, z: number, lit: boolean) => {
    const p = place(x, Y(x, z), z)
    for (let i = 0; i < 11; i++) p.put('concrete', new THREE.IcosahedronGeometry(0.2 + (i % 3) * 0.03, 0).scale(1, 0.75, 1).rotateY(i).translate(Math.cos(i * 0.571) * 0.72, 0.13, Math.sin(i * 0.571) * 0.72), 0x8f8a84)
    p.put('paint', new THREE.CircleGeometry(0.62, 14).rotateX(-Math.PI / 2).translate(0, 0.2, 0), 0x16110f)
    for (let i = 0; i < 6; i++) p.tube('wood', [Math.cos(i * 1.05) * 0.46, 0.2, Math.sin(i * 1.05) * 0.46], [Math.cos(i * 1.05 + 2.6) * 0.06, 0.62, Math.sin(i * 1.05 + 2.6) * 0.06], 0.05, 0x2a1a12)
    if (!lit) return
    for (let i = 0; i < 9; i++) p.put('ember', new THREE.TetrahedronGeometry(0.1 + (i % 3) * 0.03).rotateX(i).translate(Math.cos(i * 0.7) * 0.28, 0.24, Math.sin(i * 0.7) * 0.28))
    for (let i = 0; i < 7; i++) p.put('ember', new THREE.ConeGeometry(0.09, 0.42 + (i % 3) * 0.16, 5).rotateX((i % 2) * 0.16).translate(Math.cos(i * 0.9) * 0.17, 0.48 + (i % 3) * 0.08, Math.sin(i * 0.9) * 0.17))
    p.light(0, 1.4, 0, 72, 13, [1, 0.5, 0.2])
  }
  const picnic = (x: number, z: number, yaw: number, y = Y(x, z)) => {
    const p = place(x, y, z, yaw)
    for (const k of [-0.3, -0.1, 0.1, 0.3]) p.box('wood', 2, 0.05, 0.18, 0, 0.76, k, HONEY)
    for (const s of [-0.7, 0.7]) {
      p.box('wood', 0.09, 0.8, 0.09, s, 0.36, 0.42, BROWN, -0.55)
      p.box('wood', 0.09, 0.8, 0.09, s, 0.36, -0.42, BROWN, 0.55)
      p.box('wood', 0.09, 0.09, 1.7, s, 0.42, 0, BROWN)
    }
    for (const k of [-0.74, 0.74]) p.box('wood', 2, 0.05, 0.28, 0, 0.47, k, HONEY)
    p.solid(2, 0.8, 1.7, 0, 0.4, 0)
  }
  pit(cx, cz, true)
  play.fire.set(cx, Y(cx, cz) + 0.2, cz)
  pit(cx + 24, cz - 8, false)
  for (const a of [0.4, 2.2, 4]) {
    const [x, z] = [cx + Math.cos(a) * 2.3, cz + Math.sin(a) * 2.3]
    const p = place(x, Y(x, z) + 0.2, z, -a + Math.PI / 2)
    p.tube('wood', [-0.95, 0, 0], [0.95, 0, 0], 0.2, 0x5c4636, 10)
    p.solid(1.9, 0.4, 0.4, 0, 0, 0)
    play.logs.push({ at: p.point(0, 0.2, 0), yaw: Math.atan2(cx - x, cz - z) })
  }
  guest(6, new THREE.Vector3(cx + 0.5, Y(cx + 0.5, cz + 1.6), cz + 1.6), Math.atan2(-0.5, -1.6), 'warm')
  picnic(cx + 7, cz - 5, 0.4)
  picnic(cx + 16, cz + 3, -0.3)
  picnic(cx + 28, cz - 5, 0.9)
  for (const [x, z] of [[cx - 5, cz + 6], [cx + 9, cz + 3], [cx + 23, cz + 7], [cx + 37, cz + 2], [cx + 31, cz - 12]]) lantern(x, z, Y(x, z), 124)
  bin(cx + 11, cz + 1, Y(cx + 11, cz + 1))
  const rules = place(cx + 4, Y(cx + 4, cz + 4.5), cz + 4.5, 0.5)
  for (const s of [-0.5, 0.5]) rules.box('wood', 0.09, 1.7, 0.09, s, 0.85, 0, DARK)
  rules.box('wood', 1.2, 0.78, 0.05, 0, 1.35, 0, DARK)
  picture(rules, 'fire', 1.1, 0.72, 0, 1.35, 0.03)

  const slideTop = [-26, -373]
  const hill = place(slideTop[0], Y(slideTop[0], slideTop[1]), slideTop[1], Math.atan2(-9, 24))
  const [rise, drop] = [1.7, Y(slideTop[0], slideTop[1]) + 1.7 - WATER]
  const chute = 15
  const tilt = Math.atan2(drop - 0.1, chute)
  const sheet = Math.hypot(chute, drop)
  hill.box('wood', 2, 0.1, 2, 0, rise, -1, BROWN)
  for (const x of [-0.95, 0.95]) for (const z of [-1.95, -0.05]) hill.box('wood', 0.14, rise + 1.3, 0.14, x, (rise + 0.7) / 2 - 0.1, z, BROWN)
  for (const x of [-0.95, 0.95]) for (const h of [0.5, 0.95]) hill.box('wood', 0.05, 0.12, 2, x, rise + h, -1, HONEY)
  hill.box('wood', 1.6, 0.09, sheet, 0, rise - drop / 2, chute / 2, BROWN, tilt)
  hill.put('ice', new THREE.PlaneGeometry(1.4, sheet).rotateX(-Math.PI / 2 + tilt).translate(0, rise - drop / 2 + 0.07, chute / 2))
  for (const x of [-0.8, 0.8]) {
    hill.box('wood', 0.07, 0.34, sheet, x, rise - drop / 2 + 0.16, chute / 2, HONEY, tilt)
    hill.solid(0.07, 0.4, sheet, x, rise - drop / 2 + 0.16, chute / 2, tilt)
    for (const k of [0.25, 0.5, 0.75]) hill.box('wood', 0.1, drop * (1 - k), 0.1, x, rise - drop * k - (drop * (1 - k)) / 2, chute * k, DARK)
  }
  hill.solid(1.6, 0.1, sheet, 0, rise - drop / 2, chute / 2, tilt)
  hill.solid(2, 0.1, 2, 0, rise, -1)
  for (const x of [-0.78, 0.78]) hill.box('wood', 0.07, 0.24, 2.75, x, rise / 2 - 0.02, -3.02, BROWN, -0.68)
  for (let i = 0; i < 8; i++) hill.box('wood', 1.5, 0.06, 0.28, 0, rise - i * 0.21, -2.1 - i * 0.26, HONEY)
  hill.solid(1.5, 0.1, 2.9, 0, rise / 2, -3, -0.68)
  hill.put('ice', new THREE.PlaneGeometry(2.4, 14).rotateX(-Math.PI / 2).translate(0, WATER + 0.02 - Y(slideTop[0], slideTop[1]), chute + 6.5))
  const base = Y(slideTop[0], slideTop[1])
  const inside = (x: number, z: number) => {
    const [dx, dz] = [x - slideTop[0], z - slideTop[1]]
    return [Math.cos(hill.yaw) * dx - Math.sin(hill.yaw) * dz, Math.sin(hill.yaw) * dx + Math.cos(hill.yaw) * dz]
  }
  play.runs.push({
    starts: [hill.point(0, rise, 0)],
    way: hill.point(0, 0, 1).sub(hill.point(0, 0, 0)),
    level: (x, z) => {
      const along = inside(x, z)[1]
      return along < chute ? base + rise + 0.1 - (drop * Math.max(0, along)) / chute : Math.max(height(x, z), WATER) + 0.03
    },
    hold: (at) => {
      const [side, along] = inside(at.x, at.z)
      if (along < chute) at.copy(hill.point(THREE.MathUtils.clamp(side, -0.35, 0.35), at.y - base, along))
    },
    drag: (at) => {
      const [side, along] = inside(at.x, at.z)
      return along < chute + 13 && Math.abs(side) < 1.2 ? 0.025 : 0.12
    },
  })
  garland(hill.point(-0.95, rise + 1.05, 0), hill.point(-0.95, rise - drop + 1.4, chute), 0.2, 0.45, [RED, YELLOW, 0x4aa3ff, 0x5ad070])
  const [lx, lz] = [hill.point(3.2, 0, 1).x, hill.point(3.2, 0, 1).z]
  lantern(lx, lz, Y(lx, lz), 95)

  const trunks: { x: number; y: number; z: number; size: number }[] = []
  for (const o of scene.children) {
    if (!(o instanceof THREE.InstancedMesh) || o.userData.from !== 80) continue
    const e = o.instanceMatrix.array
    for (let i = 0; i < o.count; i++) trunks.push({ x: e[i * 16 + 12], y: e[i * 16 + 13], z: e[i * 16 + 14], size: e[i * 16 + 5] })
  }
  const wooded = (x: number, z: number, room: number) => trunks.some((t) => Math.hypot(t.x - x, t.z - z) < room)
  const walk = (pts: number[][], gap: number, first: number) => {
    let next = first
    let index = 0
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      while (next < len) {
        const at = (s: number, off: number): [number, number] => [a[0] + d[0] * s - d[1] * off, a[1] + d[1] * s + d[0] * off]
        const [x, z] = at(next, 1.75)
        if (wooded(x, z, 0.8)) {
          next += 0.7
          continue
        }
        if (!lamps.some((l) => Math.hypot(l.at.x - x, l.at.z - z) < 12)) lantern(x, z, Y(x, z), 118)
        if (index % 2 === 0 && len > 9) {
          const seat = [5, 6, 4, 7, 3, 8].map((s) => Math.min(len - 1, next + s)).find((s) => !wooded(...at(s, 2.2), 1.6))
          if (seat === undefined) {
            next += gap
            continue
          }
          const [bx, bz] = at(seat, 2)
          const g = place(bx, Y(bx, bz), bz, Math.atan2(-d[1], d[0]))
          g.box('concrete', 2.6, 0.1, 1.3, 0, 0.06, 0.1, 0xb8b4ac)
          bench(bx, bz, Y(bx, bz) + 0.08, Math.atan2(-d[1], d[0]) + Math.PI)
          bin(...at(seat + 1.6, 1.9), Y(...at(seat + 1.6, 1.9)))
        }
        index++
        next += gap
      }
      next -= len
    }
  }
  walk([[-205, -76], [-190, -102], [-176, -123], [-165, -145], [-153, -171]], 21, 8)
  walk([[29, -265], [41, -269], [67, -294], [90, -309], [131, -348], [161, -366], [181, -388], [214, -406], [244, -419], [278, -465], [280, -492], [302, -585], [303, -593], [304, -635], [305, -705], [293, -753], [276, -797], [287, -822], [312, -864]], 21, 12)
  walk(TRAILS[6], 21, 12)
  walk(TRAILS[9].slice(1, 6), 21, 4)
  walk(TRAILS[3].slice(0, 3), 20, 14)
  walk(TRAILS[4].slice(0, 3), 20, 14)
  walk(TRAILS[11], 19, 14)
  walk(TRAILS[12], 17, 7)
  walk(TRAILS[13], 19, 11)
  walk([[516.5, -751.6], [531, -779.5], [538.4, -808.5], [542.4, -813.7], [550.3, -822], [570.3, -843.9]], 19, 9)
  walk([[578.8, -730.4], [569.2, -741.5], [556.5, -777], [542.4, -813.7]], 24, 14)
  board3(34, -270.5, 2.6)
  board3(297.4, -748, -1.2)
  pointer(9.2, -353.5)

  const gym = place(GYM[0], Y(GYM[0], GYM[1]), GYM[1], 0.1)
  const bar = (x0: number, x1: number, z: number, h: number, tint: number) => {
    for (const x of [x0, x1]) {
      gym.tube('paint', [x, -0.3, z], [x, h + 0.12, z], 0.055, BLACK, 8)
      gym.solid(0.12, h, 0.12, x, h / 2, z)
    }
    gym.tube('paint', [x0, h, z], [x1, h, z], 0.022, tint, 8)
  }
  bar(-3, -1.6, 0, 2.4, YELLOW)
  bar(-1.6, -0.2, 0, 2.1, YELLOW)
  bar(-0.2, 2.4, 0, 2.5, YELLOW)
  bar(-0.2, 2.4, -1.3, 2.5, YELLOW)
  for (let i = 1; i < 8; i++) gym.tube('paint', [-0.2 + i * 0.325, 2.5, 0], [-0.2 + i * 0.325, 2.5, -1.3], 0.018, YELLOW)
  bar(3.4, 5.2, 0, 1.25, YELLOW)
  bar(3.4, 5.2, 0.6, 1.25, YELLOW)
  gym.box('wood', 1.5, 0.06, 0.36, -2.6, 0.5, 2.4, HONEY, 0, 0, 0.28)
  for (const x of [-3.2, -2]) gym.box('paint', 0.07, 0.6, 0.3, x, 0.2, 2.4, BLACK)
  guest(12, gym.point(-2.3, 0, -0.06), gym.yaw, 'chin')
  lantern(GYM[0] - 0.5, GYM[1] + 4.4, Y(GYM[0] - 0.5, GYM[1] + 4.4), 100)

  const roofed = (p: Place, w: number, d: number, y: number, pitch: number, over: number, tint: number) => {
    const [a, b, h] = [w / 2 + over, d / 2 + over, (Math.min(w, d) / 2 + over) * pitch]
    const ridge = Math.max(0, (w - d) / 2)
    const g = new THREE.BufferGeometry()
    const [A, B, C, D, E, F] = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-ridge, h, 0], [ridge, h, 0]].map(([x, z0, z]) => [x, z0 + y, z])
    const tris = [A, B, F, A, F, E, B, C, F, C, D, E, C, E, F, D, A, E]
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(tris.flatMap(([x, , z]) => [x, z]), 2))
    g.computeVertexNormals()
    p.put('paint', g, tint)
    for (const s of [-1, 1]) {
      p.box('paint', 2 * a, 0.2, 0.05, 0, y - 0.06, s * b, tint)
      p.box('paint', 0.05, 0.2, 2 * b, s * a, y - 0.06, 0, tint)
    }
    p.box('wood', 2 * a - 0.1, 0.04, 2 * b - 0.1, 0, y - 0.1, 0, HONEY)
  }
  const trim = (p: Place, x: number, z: number, y0: number, y1: number, sx: number, sz: number) => {
    for (let y = y0 + 0.1, i = 0; y < y1; y += 0.2, i++) {
      p.box('fine', i % 2 ? 0.2 : 0.13, 0.17, 0.05, x - sx * 0.07, y, z + sz * 0.03, WHITE)
      p.box('fine', 0.05, 0.17, i % 2 ? 0.2 : 0.13, x + sx * 0.03, y, z - sz * 0.07, WHITE)
    }
  }
  const windowed = (p: Place, x: number, y: number, z: number, w: number, h: number, yaw: number, panes: number) => {
    const m = new THREE.Matrix4().makeRotationY(yaw)
    const t = (dx: number, dy: number, dz: number) => new THREE.Vector3(dx, dy, dz).applyMatrix4(m).add(new THREE.Vector3(x, y, z))
    glazing(p, w, h, ...(t(0, 0, 0.02).toArray() as V), yaw)
    for (let i = 0; i <= panes; i++) {
      const c = t(-w / 2 + (i / panes) * w, 0, 0.045)
      p.box('paint', 0.075, h + 0.08, 0.06, c.x, c.y, c.z, WHITE, 0, yaw)
    }
    for (const dy of [-h / 2, h * 0.22, h / 2]) {
      const c = t(0, dy, 0.045)
      p.box('paint', w + 0.08, dy === h * 0.22 ? 0.045 : 0.085, 0.06, c.x, c.y, c.z, WHITE, 0, yaw)
    }
  }
  const arbour = (x: number, z: number, size: number, tint: number, closed: boolean) => {
    const yaw = Math.atan2(236 - x, -757 - z)
    const y = Math.max(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => Y(x + i * size * 0.4, z + j * size * 0.4)))) + 0.28
    const p = place(x, y, z, yaw)
    const h = size / 2
    p.box('concrete', size + 0.5, 2.2, size + 0.5, 0, -1.1, 0, 0x9c978e)
    p.solid(size + 0.5, 2.2, size + 0.5, 0, -1.1, 0)
    porch(p, 0, size / 2 + 0.25, 1.4)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box('wood', 0.2, 2.6, 0.2, sx * (h - 0.1), 1.3, sz * (h - 0.1), tint)
    for (const [yawSide, door] of [[0, true], [Math.PI / 2, false], [Math.PI, false], [-Math.PI / 2, false]] as [number, boolean][]) {
      const [c, s] = [Math.cos(yawSide), Math.sin(yawSide)]
      const wall = (kind: Kind, w: number, tall: number, d: number, px: number, py: number, tone: number, inset = 0) => {
        const [ox, oz] = [px * c + (h - 0.08 - inset) * s, -px * s + (h - 0.08 - inset) * c]
        p.box(kind, w, tall, d, ox, py, oz, tone, 0, yawSide)
        if (kind === 'log') p.solid(yawSide % Math.PI ? d : w, 2.5, yawSide % Math.PI ? w : d, ox, 1.25, oz)
      }
      const part = door ? (size - 1.3) / 2 : size
      const spots = door ? [-(size - part) / 2, (size - part) / 2] : [0]
      for (const px of spots) {
        wall('log', part - 0.1, 0.88, 0.14, px, 0.44, tint)
        wall('wood', part, 0.06, 0.24, px, 0.9, DARK)
        const w = part - 0.36
        if (closed) {
          const q = [px * c + (h - 0.02) * s, -px * s + (h - 0.02) * c]
          windowed(p, q[0], 1.62, q[1], w, 1.3, yawSide, Math.max(1, Math.round(w / 0.95)))
        } else {
          const mesh = new THREE.PlaneGeometry(w, 1.36)
          const uv = mesh.getAttribute('uv')
          for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w * 1.3, uv.getY(i) * 1.8)
          const q = [px * c + (h - 0.08) * s, -px * s + (h - 0.08) * c]
          if (!door) p.put('lattice', mesh.rotateY(yawSide).translate(q[0], 1.61, q[1]), tint)
        }
      }
      wall('wood', size, 0.3, 0.16, 0, 2.46, tint)
      if (closed) wall('wood', size - 0.1, 2.4, 0.06, 0, 1.2, tint, 0.08)
      if (door && closed) {
        p.box('paint', 1.1, 2.1, 0.07, 0, 1.08, h - 0.1, WHITE)
        glazing(p, 0.84, 1.75, 0, 1.18, h - 0.055)
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) trim(p, sx * h, sz * h, 0.05, 2.5, sx, sz)
    roofed(p, size, size, 2.72, 0.42, 0.75, ROOF)
    if (!closed) {
      picnic(...[p.point(0, 0, -0.3).x, p.point(0, 0, -0.3).z] as [number, number], yaw + Math.PI / 2, y)
      p.tube('fine', [0, 2.6, 0], [0, 2.15, 0], 0.01, BLACK, 3)
      p.put('glow', new THREE.SphereGeometry(0.05, 10, 8).translate(0, 2.22, 0), WARM)
    } else p.solid(1.3, 2.5, 0.14, 0, 1.25, h - 0.08)
    for (const s of [-1, 1]) garland(p.point(s * (h + 0.7), 2.55, h + 0.7), p.point(s * (h + 0.7), 2.55, -h - 0.7), 0.1, 0.42)
    garland(p.point(-h - 0.7, 2.55, h + 0.7), p.point(h + 0.7, 2.55, h + 0.7), 0.1, 0.42)
    p.light(0, 2.4, h + 1.2, 64, 12)
    const grill = p.point(h - 0.7, 0, h + 1.5)
    if (!closed) {
      const b = place(grill.x, Y(grill.x, grill.z), grill.z, yaw)
      b.box('paint', 0.9, 0.24, 0.36, 0, 0.82, 0, BLACK)
      for (const sx of [-0.4, 0.4]) for (const sz of [-0.14, 0.14]) b.tube('paint', [sx, 0, sz], [sx, 0.75, sz], 0.018, BLACK, 5)
      b.solid(0.9, 0.95, 0.36, 0, 0.47, 0)
    }
  }
  arbour(200.6, -777.5, 5.2, 0x5c3626, false)
  arbour(200.8, -762, 5.2, 0x5c3626, false)
  arbour(201.4, -747, 5.2, 0x5c3626, false)
  arbour(206.4, -735.4, 5, 0x54301f, true)
  arbour(218, -727.6, 5.4, 0x3d2519, true)
  arbour(232, -727.4, 5.6, 0x3d2519, false)
  arbour(212.6, -793, 5.2, 0x5c3626, false)
  arbour(228.6, -799.4, 6, 0x9a4428, true)

  const hut = place(269, Y(272, -782) + 0.3, -782.5, Math.atan2(-0.961, 0.277))
  const [HL, HW, HH] = [8.6, 3.7, 2.9]
  hut.box('concrete', HL * 2 + 0.4, 2.4, HW * 2 + 0.4, 0, -1.2, 0, 0x9c978e)
  hut.box('log', HL * 2, HH, HW * 2, 0, HH / 2, 0, BROWN)
  hut.solid(HL * 2, 6, HW * 2, 0, 1, 0)
  const gable = 2
  for (const s of [-1, 1]) {
    const slope = Math.atan2(gable, HW)
    hut.box('paint', HL * 2 + 1.4, 0.09, Math.hypot(gable, HW) + 0.9, 0, HH + gable / 2 - 0.17, s * (HW / 2 + 0.36), ROOF, s * slope)
    hut.box('wood', HL * 2 + 1.3, 0.05, Math.hypot(gable, HW) + 0.8, 0, HH + gable / 2 - 0.26, s * (HW / 2 + 0.36), HONEY, s * slope)
    const end = new THREE.BufferGeometry()
    const [x, tri] = [s * HL, s > 0 ? [[HW, 0], [-HW, 0], [0, gable]] : [[-HW, 0], [HW, 0], [0, gable]]]
    end.setAttribute('position', new THREE.Float32BufferAttribute(tri.flatMap(([z, y]) => [x, HH + y, z]), 3))
    end.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(([z, y]) => [z, y]), 2))
    end.computeVertexNormals()
    hut.put('log', end, BROWN)
    windowed(hut, s * HL, 1.6, 0, 1.6, 1.2, (s * Math.PI) / 2, 2)
    for (const z of [-1, 1]) trim(hut, s * HL, z * HW, 0.05, HH, s, z)
  }
  for (const x of [-6.6, -3.9, 3.9, 6.6]) windowed(hut, x, 1.6, HW, 1.5, 1.25, 0, 2)
  for (const x of [-5.5, 0, 5.5]) windowed(hut, x, 1.6, -HW, 1.5, 1.25, Math.PI, 2)
  windowed(hut, 1.6, 1.62, HW, 1.8, 1.25, 0, 2)
  hut.box('paint', 1.05, 2.12, 0.08, -0.6, 1.08, HW + 0.03, WHITE)
  glazing(hut, 0.8, 1.3, -0.6, 1.4, HW + 0.08)
  platform(hut, -3, 3.4, HW, HW + 1.9, 0, -1.6)
  porch(hut, 0, HW + 1.9, 2.2)
  for (const x of [-2.8, 3.2]) hut.box('wood', 0.15, 2.6, 0.15, x, 1.3, HW + 1.7, BROWN)
  hut.box('paint', 6.9, 0.08, 2.4, 0.2, 2.72, HW + 1.05, ROOF, 0.16)
  hut.box('wood', 6.4, 0.75, 0.08, 0.2, 3.05, HW + 2.18, DARK)
  picture(hut, 'station', 4.7, 0.68, 0.2, 3.05, HW + 2.23)
  picture(hut, 'rent', 0.84, 0.56, 2.95, 1.7, HW + 0.05)
  garland(hut.point(-HL, 2.75, HW + 0.5), hut.point(-3, 2.6, HW + 0.8), 0.12, 0.34)
  garland(hut.point(3.4, 2.6, HW + 0.8), hut.point(HL, 2.75, HW + 0.5), 0.12, 0.34)
  hut.light(0, 2.5, HW + 2.8, 88, 15)
  hut.light(-7, 2.5, HW + 2, 40, 10)
  hut.light(7, 2.5, HW + 2, 40, 10)

  const inn = place(273, WATER + 2.75, -734.5, 0.367)
  const [IL, IW] = [8.4, 2.9]
  platform(inn, -13, 9.6, -5.6, 3.4, 0, -4)
  for (let i = 0; i < 6; i++) inn.tube('wood', [-12.8 + i * 3, -2.9, -5.5], [-10.4 + i * 3, -0.3, -5.5], 0.07, DARK, 5)
  const world2 = (x: number, z: number): [number, number] => [inn.point(x, 0, z).x, inn.point(x, 0, z).z]
  railing(world2(-12.9, 3.3), world2(-12.9, -5.5), WATER + 2.75, 0x5b3524)
  railing(world2(-12.9, -5.5), world2(3, -5.5), WATER + 2.75, 0x5b3524)
  railing(world2(5, -5.5), world2(9.5, -5.5), WATER + 2.75, 0x5b3524)
  railing(world2(-12.9, 3.3), world2(-7.9, 3.3), WATER + 2.75, 0x5b3524)
  inn.box('log', IL * 2, 2.8, IW * 2, 1, 1.4, 0.2, 0x5a3323)
  inn.solid(IL * 2, 4, IW * 2, 1, 2, 0.2)
  for (const s of [-1, 1]) {
    const slope = Math.atan2(1.7, IW)
    inn.box('paint', IL * 2 + 1.4, 0.09, Math.hypot(1.7, IW) + (s < 0 ? 0.8 : 0.5), 1, 2.8 + 0.85 - 0.12, 0.2 + s * (IW / 2 + (s < 0 ? 0.32 : 0.2)), ROOF, s * slope)
    const [x, tri] = [1 + s * IL, s > 0 ? [[IW, 0], [-IW, 0], [0, 1.7]] : [[-IW, 0], [IW, 0], [0, 1.7]]]
    const end = new THREE.BufferGeometry()
    end.setAttribute('position', new THREE.Float32BufferAttribute(tri.flatMap(([z, y]) => [x, 2.8 + y, 0.2 + z]), 3))
    end.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(([z, y]) => [z, y]), 2))
    end.computeVertexNormals()
    inn.put('log', end, 0x5a3323)
    for (const z of [-1, 1]) trim(inn, 1 + s * IL, 0.2 + z * IW, 0.05, 2.7, s, z)
  }
  for (const x of [-5.8, -3.2, -0.6, 5.2, 7.8]) windowed(inn, x, 1.55, 0.2 - IW, 2.1, 1.5, Math.PI, 3)
  windowed(inn, 1 - IL, 1.55, 0.2, 3.4, 1.5, -Math.PI / 2, 4)
  inn.box('paint', 1.7, 2.15, 0.08, 2.3, 1.08, 0.2 - IW - 0.03, WHITE)
  for (const x of [1.87, 2.73]) glazing(inn, 0.7, 1.75, x, 1.16, 0.2 - IW - 0.08, Math.PI)
  inn.box('wood', 5, 0.8, 0.08, 1.4, 3.25, -IW - 0.62, DARK)
  picture(inn, 'arbour', 4.5, 0.68, 1.4, 3.25, -IW - 0.67, Math.PI)
  for (let i = 0; i < 4; i++) {
    const [x, z] = [-11 + i * 3.4, i ? -4.3 : -1.6]
    if (i !== 3) picnic(...world2(x, z), i ? 0.367 : 0.367 + Math.PI / 2, WATER + 2.75)
  }
  for (const [a, b] of [[-12.8, -7.6], [-7.6, -2.4], [-2.4, 2.8]]) garland(inn.point(a, 2.5, -5.4), inn.point(b, 2.5, -5.4), 0.3, 0.4)
  for (const x of [-12.8, -7.6, -2.4, 2.8]) inn.box('wood', 0.12, 2.6, 0.12, x, 1.3, -5.42, BROWN)
  inn.light(-6, 2.5, -4.4, 70, 13)
  inn.light(3, 2.5, -4.6, 70, 13)
  inn.light(-12, 2.5, 0, 46, 11)
  for (let i = 0; i < 4; i++) inn.box('wood', 2, 0.08, 0.36, 4, -0.1 - i * 0.16, -5.8 - i * 0.34, BROWN)
  inn.solid(2, 0.1, 2.2, 4, -0.42, -6.5, -0.46)

  const jetty = (ax: number, az: number, bx: number, bz: number) => {
    const long = Math.hypot(bx - ax, bz - az)
    const p = place((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax))
    platform(p, -long / 2, long / 2, -1.1, 1.1, WATER + 0.8, WATER - 0.3)
    for (let k = 1; k < 5; k++) {
      p.box('concrete', 0.34, 0.5, 1.8, -long / 2 - k * 0.32 + 0.16, WATER + 0.55 - k * 0.17, 0, 0xa8a49c)
      p.solid(0.34, 0.5, 1.8, -long / 2 - k * 0.32 + 0.16, WATER + 0.55 - k * 0.17, 0)
    }
    for (let k = 0; k < long / 4; k++) p.tube('paint', [-long / 2 + 2 + k * 4 - 1.4, WATER + 0.28, 0], [-long / 2 + 2 + k * 4 + 1.4, WATER + 0.28, 0], 0.36, 0x39424a, 10)
    for (let k = 0; k <= long / 5; k++) {
      p.tube('paint', [-long / 2 + 0.3 + k * 5, WATER + 0.8, 1], [-long / 2 + 0.3 + k * 5, WATER + 1.8, 1], 0.03, STEEL)
      if (k + 1 <= long / 5) for (const h of [1.3, 1.78]) p.tube('paint', [-long / 2 + 0.3 + k * 5, WATER + h, 1], [-long / 2 + 5.3 + k * 5, WATER + h, 1], 0.025, STEEL)
    }
    return p
  }
  jetty(230, -788.5, 236, -752)
  jetty(246.5, -791, 254, -757)
  lantern(235.6, -752.8, WATER + 0.8, 80)
  lantern(253.4, -757.8, WATER + 0.8, 80)

  const hull = (p: Place, x: number, y: number, z: number, yaw: number, tint: number, low: number, flipped: boolean) => {
    const keel: V[] = []
    const [rows, ribs] = [9, 7]
    const at: number[] = []
    const shade: number[] = []
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= ribs; j++) {
      const k = i / rows
      const wide = 0.72 * Math.min(1, 1.12 - (k * 1.02) ** 3.2) * (k < 0.12 ? 0.86 + k : 1)
      const a = (j / ribs) * Math.PI
      const deep = 0.46 * (1 - Math.max(0, k - 0.7) * 1.3)
      if (!j) keel.push([0, -deep + Math.max(0, k - 0.6) * 0.32, k * 4 - 2])
      at.push(-Math.cos(a) * wide * (0.82 + 0.18 * Math.abs(Math.cos(a))), -(Math.max(0, Math.sin(a)) ** 0.6) * deep + Math.max(0, k - 0.6) * 0.32, k * 4 - 2)
      shade.push(j === 0 || j === ribs ? tint : low)
    }
    const faces: number[] = []
    for (let i = 0; i < rows; i++) for (let j = 0; j < ribs; j++) {
      const n = i * (ribs + 1) + j
      faces.push(n, n + 1, n + ribs + 1, n + 1, n + ribs + 2, n + ribs + 1)
    }
    const shell = new THREE.BufferGeometry()
    shell.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    shell.setAttribute('uv', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 3 !== 1), 2))
    shell.setIndex(faces)
    shell.computeVertexNormals()
    const inside = shell.clone()
    inside.setIndex(faces.map((_, i) => faces[i - (i % 3) + (2 - (i % 3))]))
    inside.computeVertexNormals()
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, flipped ? Math.PI : 0, 'YXZ')), new THREE.Vector3(1, 1, 1))
    p.put('hull', shell.applyMatrix4(m), low)
    p.put('hull', inside.scale(0.97, 0.97, 0.99).applyMatrix4(m), WHITE)
    const edge = Array.from({ length: rows + 1 }, (_, i) => [at.slice(i * (ribs + 1) * 3, i * (ribs + 1) * 3 + 3), at.slice((i * (ribs + 1) + ribs) * 3, (i * (ribs + 1) + ribs) * 3 + 3)])
    for (let i = 0; i < rows; i++) for (const s of [0, 1]) p.tube('hull', new THREE.Vector3(...edge[i][s] as V).applyMatrix4(m).toArray(), new THREE.Vector3(...edge[i + 1][s] as V).applyMatrix4(m).toArray(), 0.045, tint, 5)
    const spine = keel.map((q) => new THREE.Vector3(...q).applyMatrix4(m))
    for (let i = 0; i < rows; i++) {
      p.tube('hull', spine[i].toArray(), spine[i + 1].toArray(), 0.035, tint, 5)
    }
    if (flipped && !LOOK.bare) {
      const crown: number[] = []
      for (let i = 1; i < rows; i++) for (let j = 0; j <= 6; j++) {
        const [k, a] = [i / rows, Math.PI * (0.24 + (j / 6) * 0.52)]
        const wide = 0.72 * Math.min(1, 1.12 - (k * 1.02) ** 3.2) * (k < 0.12 ? 0.86 + k : 1)
        const lift = 0.004 + (Math.sin((j / 6) * Math.PI) * Math.sin(k * Math.PI)) ** 0.5 * (0.11 + 0.025 * Math.sin(i * 2.3 + x + z))
        crown.push(-Math.cos(a) * wide * (0.82 + 0.18 * Math.abs(Math.cos(a))), -(Math.sin(a) ** 0.6) * 0.46 * (1 - Math.max(0, k - 0.7) * 1.3) + Math.max(0, k - 0.6) * 0.32 - lift, k * 4 - 2)
      }
      const cap = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(crown, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(crown.filter((_, i) => i % 3 !== 1), 2))
      cap.setIndex(Array.from({ length: (rows - 2) * 6 }, (_, q) => Math.floor(q / 6) * 7 + (q % 6)).flatMap((n) => [n, n + 1, n + 7, n + 1, n + 8, n + 7]))
      cap.computeVertexNormals()
      p.put('snow', cap.applyMatrix4(m), WHITE)
    }
    if (!flipped) for (const k of [-0.9, 0.5]) p.put('wood', new THREE.BoxGeometry(1.25, 0.04, 0.26).translate(0, -0.12, k).applyMatrix4(m), HONEY)
  }
  const quay = place(0, 0, 0)
  for (let i = 0; i < 8; i++) {
    const [x, z] = [270.6 + i * 0.62, -769 + i * 2]
    const y = Y(x, z)
    const p = place(x, y, z, 1.94)
    for (const k of [-1.1, 1.1]) {
      p.box('wood', 1.7, 0.12, 0.14, 0, i === 4 ? 0.48 : 0.56, k, BROWN)
      for (const s of [-0.66, 0.66]) for (const t of [-0.16, 0.16]) p.tube('wood', [s * 1.14, -0.05, k + t], [s, i === 4 ? 0.48 : 0.56, k], 0.045, BROWN, 5)
    }
    hull(p, 0, i === 4 ? 1 : 0.64, 0, 0, [YELLOW, YELLOW, RED, WHITE, YELLOW, 0x3a78b8, YELLOW, RED][i], [GREEN, GREEN, 0x7c1c18, 0xc9bfa6, GREEN, 0x23486e, GREEN, 0x7c1c18][i], i !== 4)
    p.solid(1.5, 1.1, 4, 0, 0.55, 0)
  }
  lantern(277.9, -760.4, Y(277.9, -760.4), 70)
  lantern(268.4, -756.5, Y(268.4, -756.5), 60)
  hull(quay, 238.4, WATER + 0.22, -768, 0.16, RED, 0x8a201a, false)
  hull(quay, 257.8, WATER + 0.22, -765, -0.2, YELLOW, GREEN, false)
  hull(quay, 240, WATER + 0.22, -760, 0.2, YELLOW, GREEN, false)

  const corners = [[250, -718], [248, -722], [244, -737], [222, -738], [215, -743], [210, -778], [250, -793], [254, -790], [268, -752], [249, -739], [257, -724], [262, -718]]
  const sides = corners.slice(1).map((q, i) => [q[0] - corners[i][0], q[1] - corners[i][1]].map((v) => v / Math.hypot(q[0] - corners[i][0], q[1] - corners[i][1])))
  const miters = corners.map((_, i) => {
    const [a, b] = [sides[Math.max(0, i - 1)], sides[Math.min(sides.length - 1, i)]]
    const wide = 1 + a[0] * b[0] + a[1] * b[1]
    return [(a[1] + b[1]) / wide, -(a[0] + b[0]) / wide]
  })
  const edge = sides.flatMap((d, i) => {
    const long = Math.hypot(corners[i + 1][0] - corners[i][0], corners[i + 1][1] - corners[i][1])
    const parts = Math.ceil(long / 0.5)
    return Array.from({ length: parts + (i === sides.length - 1 ? 1 : 0) }, (_, k) => ({ i, t: k / parts, long, d }))
  })
  const arcs = edge.map(({ i, t, long }) => t * long + edge.filter((e) => e.t === 0 && e.i < i).reduce((sum, e) => sum + e.long, 0))
  const brink = (n: number, out: number): [number, number] => {
    const { i, t } = edge[n]
    const [a, b] = [i, i + 1].map((k) => [corners[k][0] + miters[k][0] * out, corners[k][1] + miters[k][1] * out])
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  const wave = (n: number, k: number) => Math.sin(arcs[n] * 0.9 + k * 2.1) * 0.5 + Math.sin(arcs[n] * 2.3 + k * 4.7) * 0.3 + Math.sin(arcs[n] * 5.1 + k) * 0.2
  const strand = (kind: Kind, rows: (n: number) => [number, number, number][], solid: boolean) => {
    const across1 = rows(0).length
    const [at, uv, index]: number[][] = [[], [], []]
    edge.forEach((_, n) => rows(n).forEach(([out, up, v], k) => {
      const [x, z] = brink(n, out)
      at.push(x, up, z)
      uv.push(...(kind === 'snow' ? [x / 2.6, z / 2.6] : [arcs[n] / 4.6, 1 - v / 1.3]))
      if (n && k) index.push((n - 1) * across1 + k - 1, n * across1 + k - 1, (n - 1) * across1 + k, n * across1 + k - 1, n * across1 + k, (n - 1) * across1 + k)
    }))
    if (solid) world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(at), new Uint32Array(index)))
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(index)
    g.computeVertexNormals()
    settle(g, (i) => across1 === 7 && i % 7 > 3)
    add(kind, g, WHITE)
  }
  const land = [1.95, 2.5, 3.2, 3.8, 4.6, 0.35, 1.1, 1.6].map((out) => edge.map((_, n) => {
    const list = [-3, -2, -1, 0, 1, 2, 3].map((k) => brink(THREE.MathUtils.clamp(n + k, 0, edge.length - 1), out)).map(([x, z]) => height(x, z) - WATER)
    return out !== 4.6 ? Math.max(...list) : Math.min(...list)
  }).map((_, n, all) => all.slice(Math.max(0, n - 3), n + 4).reduce((sum, v) => sum + v, 0) / all.slice(Math.max(0, n - 3), n + 4).length))
  const curb = edge.map((_, n) => WATER + Math.max(1.04, land[7][n] + 0.2))
  strand('bank', (n) => [[-0.7, WATER - 0.1, 0.28], [0.35, WATER + Math.max(0.44, land[5][n] + 0.2), 0.45], [1.1, Math.min(curb[n] - 0.1, WATER + Math.max(0.8, land[6][n] + 0.2)), 0.68], [1.6, curb[n], 0.84]], true)
  strand('concrete', (n) => [[1.6, -0.14, 0], [1.56, -0.02, 0.1], [1.58, 0.16, 0.3], [1.98, 0.18, 0.7], [2, -0.04, 0.9]].map(([out, up, v]) => [out, curb[n] + up, v]), true)
  strand('snow', (n) => [
    [-2.1, WATER - 0.12, 0], [-1.3 + wave(n, 1) * 0.35, WATER + 0.08, 0], [-0.6, WATER + 0.2 + wave(n, 2) * 0.07, 0], [-0.05, WATER + Math.max(0.38, land[5][n] * 0.6 + 0.26) + wave(n, 3) * 0.08, 0], [0.5 + wave(n, 4) * 0.3, WATER + Math.max(0.36, land[5][n] + 0.1), 0],
  ], false)
  strand('snow', (n) => [
    [1.74 + wave(n, 5) * 0.1, curb[n] + 0.11, 0], [1.8 + wave(n, 5) * 0.1, curb[n] + 0.23 + wave(n, 6) * 0.02, 0], [2.05, Math.max(WATER + land[0][n] + 0.2, curb[n] + 0.32 + wave(n, 6) * 0.04), 0], [2.5, Math.max(WATER + land[1][n] + 0.24, curb[n] + 0.38 + wave(n, 7) * 0.05), 0],
    [3.2, Math.max(WATER + land[2][n] + 0.22, curb[n] + 0.28 + wave(n, 8) * 0.05), 0], [3.8, WATER + land[3][n] + 0.14, 0], [4.6, WATER + land[4][n] - 0.45, 0],
  ], true)
  for (const [x, z] of [[196.4, -789], [194.6, -770], [197, -756], [199.6, -738], [210.6, -725.6], [224.4, -724.8], [240, -800], [221, -800]]) {
    for (let i = 0; i < 7; i++) {
      const [bx, bz, r] = [x + (rand() - 0.5) * 7 - 1, z + (rand() - 0.5) * 7, 0.35 + rand() * 0.75]
      const g = new THREE.IcosahedronGeometry(r, 1)
      const at = g.getAttribute('position')
      for (let k = 0; k < at.count; k++) {
        const n = 0.8 + 0.22 * Math.sin(at.getX(k) * 5 / r + at.getY(k) * 7 / r) + 0.1 * Math.sin(at.getZ(k) * 11 / r)
        at.setXYZ(k, at.getX(k) * n, at.getY(k) * n * 0.72, at.getZ(k) * n)
      }
      g.computeVertexNormals()
      if (height(bx, bz) < WATER + 0.8) place(bx, Y(bx, bz) + r * 0.2, bz, rand() * 6).put('concrete', g, 0x8d8b88)
    }
  }

  const line = [0.36, 0.932]
  for (let s = 0; s < 40; s += 0.17) {
    if (s > 17 && s < 18.6) continue
    const [x, z] = [281.4 + line[0] * s, -795 + line[1] * s]
    const p = place(x, Y(x, z), z, Math.atan2(-line[1], line[0]))
    p.box('fine', 0.09, 0.95, 0.025, 0, 0.55, 0, WHITE, 0, 0, 0, true)
    if (Math.round(s / 0.17) % 12 === 0) {
      p.box('fine', 0.09, 1.1, 0.09, 0, 0.52, -0.06, WHITE)
      if (s < 38 && !(s > 14.9 && s < 18)) {
        const drop2 = Y(x + line[0] * 2.04, z + line[1] * 2.04) - Y(x, z)
        for (const h of [0.3, 0.82]) p.box('fine', 2.04, 0.08, 0.03, 1.02, h + drop2 / 2, -0.03, WHITE, 0, 0, Math.atan2(drop2, 2.04))
        p.solid(2.04, 1, 0.08, 1.02, 0.5, 0)
      }
    }
  }
  const yard = (s: number, off: number) => {
    const [x, z] = [281.4 + line[0] * s + line[1] * off, -795 + line[1] * s - line[0] * off]
    return place(x, Y(x, z), z, Math.atan2(-line[1], line[0]))
  }
  for (const s of [22, 27.6]) {
    const p = yard(s, 4)
    for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.8]) p.tube('paint', [x, 0, z], [x, 2.1, z * 0.12], 0.05, BLUE, 7)
    p.tube('paint', [-1.3, 2.12, 0], [1.3, 2.12, 0], 0.055, YELLOW, 7)
    for (const x of [-1.2, 1.2]) p.solid(0.12, 2.1, 1.5, x, 1.05, 0)
    swing(p, 0, 0, 2.1, 0, false)
  }
  const logs = yard(11.4, 3.4)
  for (const x of [-1.4, 1.4]) {
    logs.tube('wood', [x, -0.2, -0.75], [x, 2.25, 0], 0.09, 0x54382a, 8)
    logs.tube('wood', [x, -0.2, 0.75], [x, 2.25, 0], 0.09, 0x54382a, 8)
    logs.solid(0.2, 2.2, 1.4, x, 1.1, 0)
  }
  logs.tube('wood', [-1.7, 2.3, 0], [1.7, 2.3, 0], 0.11, 0x54382a, 8)
  for (const s of [-1, 1]) logs.box('wood', 3.5, 0.06, 0.95, 0, 2.52, s * 0.4, ROOF, s * 0.45)
  swing(logs, 0, 0, 2.45, 0)
  const seesaw = yard(33.6, 3.6)
  seesaw.box('paint', 0.3, 0.5, 0.3, 0, 0.25, 0, GREEN)
  seesaw.box('wood', 2.8, 0.07, 0.24, 0, 0.58, 0, YELLOW, 0, 0, 0.2)
  for (const x of [-1.05, 1.05]) seesaw.tube('paint', [x, 0.58 + x * 0.2, 0], [x, 0.95 + x * 0.2, 0], 0.02, RED)
  seesaw.solid(2.8, 0.6, 0.3, 0, 0.3, 0)
  const [mx, mz] = [yard(25, 7).point(0, 0, 0).x, yard(25, 7).point(0, 0, 0).z]
  lantern(mx, mz, Y(mx, mz), 95)

  const fir = place(TREE[0], Y(TREE[0], TREE[1]) - 0.1, TREE[1])
  const tall = 9.5
  fir.tube('wood', [0, 0, 0], [0, tall - 0.4, 0], 0.2, 0x4a382c, 8, 0.03)
  for (let i = 0; i < 230; i++) {
    const y = (i / 230) ** 0.9
    const r = (1 - y) * 2.5 * (0.55 + rand() * 0.45)
    const size = 0.5 + (1 - y) * 1.35
    const g = new THREE.PlaneGeometry(size, size).rotateX(-1.1 + rand() * 0.45).rotateY(1.57 - i * 2.4).translate(Math.cos(i * 2.4) * r, 0.7 + y * (tall - 1), Math.sin(i * 2.4) * r)
    const [n, at] = [g.getAttribute('normal'), g.getAttribute('position')]
    for (let k = 0; k < 4; k++) n.setXYZ(k, ...(new THREE.Vector3(at.getX(k), 0.05 + Math.hypot(at.getX(k), at.getZ(k)) * 0.55, at.getZ(k)).normalize().toArray()))
    fir.put('needle', g)
  }
  for (let i = 0; i < 400; i++) {
    const y = i / 400
    const a = y * 9 * Math.PI * 2
    const r = (1 - y) * 2.62 + 0.12
    bulb('spark', fir.point(Math.cos(a) * r, 0.75 + y * (tall - 1.1), Math.sin(a) * r), 0.05, [WARM, 0xffd9a0, WARM, 0xff3b30, WARM, 0x3f9dff, WARM, 0x4ad46a][i % 8])
  }
  for (let i = 0; i < 70; i++) {
    const y = 0.04 + (i / 70) * 0.88
    fir.put('paint', new THREE.SphereGeometry(0.11, 8, 6).translate(Math.cos(i * 2.4) * ((1 - y) * 2.5), 0.6 + y * (tall - 1.1), Math.sin(i * 2.4) * ((1 - y) * 2.5)), [RED, 0xd9a520, 0x2f66b8][i % 3])
  }
  for (let k = 0; k < 5; k++) fir.box('glow', 0.13, 0.42, 0.06, Math.sin(k * 1.2566) * 0.2, tall + 0.15 + Math.cos(k * 1.2566) * 0.2, 0, 0xff4a30, 0, 0, -k * 1.2566)
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2
    fir.box('paint', 1.1, 0.75, 0.07, Math.cos(a) * 3.2, 0.36, Math.sin(a) * 3.2, k % 2 ? 0x2c5aa8 : 0xd8dee6, 0, -a + Math.PI / 2)
  }
  fir.solid(6, 2, 6, 0, 1, 0)
  for (const a of [0.6, 2.7, 4.8]) fir.light(Math.cos(a) * 4, 2.6, Math.sin(a) * 4, 58, 13, a > 2 && a < 3 ? [1, 0.5, 0.36] : [1, 0.74, 0.46])
  const gifts: [number, number, number, number, number][] = [[1.4, 2, 0.6, RED, YELLOW], [2.3, 1, 0.45, BLUE, WHITE], [-1.8, 1.6, 0.7, 0x2f8a4a, RED], [0.3, -2.4, 0.5, YELLOW, RED]]
  for (const [x, z, s, tint, bow] of gifts) {
    fir.box('paint', s, s, s, x, 0.1 + s / 2, z, tint, 0, x)
    fir.box('paint', s + 0.02, s + 0.02, 0.09, x, 0.1 + s / 2, z, bow, 0, x)
    fir.box('paint', 0.09, s + 0.02, s + 0.02, x, 0.1 + s / 2, z, bow, 0, x)
  }

  const above = (x: number, z: number) => Y(x, z) + (height(x, z) < WATER + 0.1 ? 0.035 : 0.2)
  const lanes = map.roads.flatMap((r) => r.pts.slice(1).map((b, i) => ({ a: r.pts[i], b, half: r.width / 2 })))
  const beside = (x: number, z: number, room: number) => lanes.some(({ a, b, half }) => {
    if (x < Math.min(a[0], b[0]) - 9 || x > Math.max(a[0], b[0]) + 9 || z < Math.min(a[1], b[1]) - 9 || z > Math.max(a[1], b[1]) + 9) return false
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < half + room
  })
  const lay = (pts: number[][], wide: number, lane: number, long: number, level = above) => {
    let part: { a: V; b: V; v: number }[] = []
    const finish = () => {
      if (part.length > 2) surface('mark', part, [(lane + 0.01) / 8, (lane + 0.99) / 8])
      part = []
    }
    for (const { p, d, s } of smooth(pts, 1)) {
      if (level === above && beside(p.x, p.z, 0.1)) {
        finish()
        continue
      }
      const [ax, az, bx, bz] = [p.x + (d.z * wide) / 2, p.z - (d.x * wide) / 2, p.x - (d.z * wide) / 2, p.z + (d.x * wide) / 2]
      part.push({ a: [ax, level(ax, az), az], b: [bx, level(bx, bz), bz], v: s / long })
    }
    finish()
  }
  const trample = (x: number, z: number, r: number) => {
    const g = new THREE.PlaneGeometry(2 * r, 2 * r, 8, 8).rotateX(-Math.PI / 2).rotateY(rand() * 6).translate(x, 0, z)
    const [at, uv] = [g.getAttribute('position'), g.getAttribute('uv')]
    for (let i = 0; i < at.count; i++) {
      at.setY(i, above(at.getX(i), at.getZ(i)))
      uv.setX(i, 0.5 + uv.getX(i) / 2)
    }
    g.computeVertexNormals()
    add('mark', g, WHITE)
  }
  const ball = (p: Place, x: number, y: number, z: number, w: number, h: number, d: number, tint: number, kind: Kind = 'small', turn = 0) => p.put(kind, new THREE.SphereGeometry(1, 7, 5).scale(w, h, d).rotateX(turn).translate(x, y, z), tint)
  const finch = (p: Place, x: number, y: number, z: number, yaw: number, red = true) => {
    const at = p.point(x, y, z)
    const b = place(at.x, at.y, at.z, yaw)
    ball(b, 0, 0.055, 0, 0.042, 0.045, 0.066, 0x7e8794, 'small', -0.5)
    ball(b, 0, 0.05, 0.022, 0.038, 0.042, 0.045, red ? 0xc8322a : 0xd8b23a, 'small', -0.5)
    ball(b, 0, 0.105, 0.042, 0.03, 0.028, 0.03, 0x14161a)
    b.box('small', 0.035, 0.012, 0.09, 0, 0.032, -0.085, 0x16181c, 0.35)
  }
  const feeder = (t: { x: number; y: number; z: number }, x: number, z: number, tint: number) => {
    const p = place(t.x, t.y, t.z, Math.atan2(x - t.x, z - t.z))
    p.box('small', 0.05, 0.05, 0.75, 0, 1.98, 0.36, 0x6a4a34)
    for (const [dx, dz] of [[-0.14, 0.52], [0.14, 0.52], [-0.14, 0.74], [0.14, 0.74]]) p.box('small', 0.022, 0.26, 0.022, dx, 1.55, dz, 0x8a6242)
    p.box('small', 0.4, 0.025, 0.34, 0, 1.42, 0.63, 0x9a7048)
    for (const s of [-1, 1]) {
      p.box('small', 0.27, 0.022, 0.42, s * 0.115, 1.735, 0.63, tint, 0, 0, -s * 0.62)
      p.box('snow', 0.27, 0.05, 0.4, s * 0.115, 1.77, 0.63, WHITE, 0, 0, -s * 0.62)
      p.box('small', 0.4, 0.045, 0.02, 0, 1.45, 0.63 + s * 0.17, 0x8a6242)
    }
    p.tube('small', [0, 1.8, 0.63], [0, 1.98, 0.63], 0.008, 0x2a2a2a, 3)
    ball(p, 0, 1.435, 0.63, 0.13, 0.02, 0.1, 0x3a2c1c)
    finch(p, -0.09, 1.44, 0.66, 2.2 + rand())
    finch(p, 0.14, 1.475, 0.8, rand() * 6)
    finch(p, 0.16, 2.0, 0.3, 1.2, false)
    const g = p.point(0.7, 0, 1.5)
    if (!wooded(g.x, g.z, 0.5)) for (const k of [0, 1]) finch(place(g.x + k * 0.36, above(g.x, g.z) - 0.02, g.z + k * 0.2), 0, 0, 0, k * 2.4)
  }
  const shine = (t: { x: number; y: number; z: number; size: number }, tones: number[]) => {
    const p = place(t.x, t.y, t.z, rand() * 6)
    const r = 0.23 * t.size
    const wind = (k: number): V => [Math.cos(k * 0.52) * (r * (1.3 - k * 0.0036) + 0.07), 0.45 + k * 0.026, Math.sin(k * 0.52) * (r * (1.3 - k * 0.0036) + 0.07)]
    for (let k = 0; k < 104; k += 2) {
      p.tube('small', wind(k), wind(k + 2), 0.007, 0x17201a, 3)
      p.put('bead', new THREE.OctahedronGeometry(0.034).translate(...wind(k + 1)), tones[(k / 2) % tones.length])
    }
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4
      const [low, out] = [(2.7 + i * 0.42) * t.size, (2.4 - i * 0.14) * t.size]
      for (let k = 1; k < 9; k++) {
        const q = k / 9
        p.put('bead', new THREE.OctahedronGeometry(0.036).translate(Math.cos(a + q * 0.2) * out * q + (rand() - 0.5) * 0.4, low + q * 1.7 * t.size - q * q * 0.35 + (rand() - 0.5) * 0.4, Math.sin(a + q * 0.2) * out * q + (rand() - 0.5) * 0.4), tones[(k + i) % tones.length])
      }
    }
    p.light(0, 2.4, 0, 34, 9, [1, 0.72, 0.42])
  }
  const snowman = (x: number, z: number, yaw: number, n: number) => {
    const p = place(x, Y(x, z) + 0.1, z, yaw)
    const lump = (y: number, r: number) => {
      const g = new THREE.SphereGeometry(r, 14, 10)
      const at = g.getAttribute('position')
      for (let i = 0; i < at.count; i++) {
        const k = 1 + 0.035 * Math.sin(at.getX(i) * 9 / r + n) * Math.sin(at.getY(i) * 7 / r) + 0.02 * Math.sin(at.getZ(i) * 13 / r)
        at.setXYZ(i, at.getX(i) * k, at.getY(i) * k * 0.93, at.getZ(i) * k)
      }
      g.computeVertexNormals()
      p.put('snow', g.translate(0, y, 0))
    }
    lump(0.42, 0.52)
    lump(1.13, 0.38)
    lump(1.66, 0.26)
    for (const s of [-1, 1]) {
      ball(p, s * 0.09, 1.72, 0.235, 0.024, 0.026, 0.02, 0x101012)
      p.tube('small', [s * 0.3, 1.2, 0.04], [s * 0.82, 1.5 + n % 2 * 0.14, 0.12], 0.018, 0x3a2a1e, 5, 0.01)
      for (const k of [-0.12, 0.04, 0.16]) p.tube('small', [s * 0.76, 1.47 + n % 2 * 0.12, 0.11], [s * 0.92, 1.56 + k + n % 2 * 0.12, 0.14 + k], 0.008, 0x3a2a1e, 3)
    }
    p.tube('small', [0, 1.66, 0.23], [0, 1.63, 0.5], 0.034, 0xd8661c, 7, 0.004)
    for (let k = 0; k < 5; k++) ball(p, (k - 2) * 0.045, 1.55 + Math.abs(k - 2) * 0.014, 0.228, 0.011, 0.011, 0.01, 0x101012)
    for (const y of [0.98, 1.14, 1.29]) ball(p, 0, y, 0.365 - Math.abs(y - 1.13) * 0.14, 0.026, 0.026, 0.016, 0x101012)
    const wool = [0xa8261e, 0x2459a8, 0x2f7a4a][n % 3]
    p.put('small', new THREE.TorusGeometry(0.235, 0.06, 6, 14).rotateX(Math.PI / 2).translate(0, 1.44, 0), wool)
    p.box('small', 0.12, 0.42, 0.04, 0.13, 1.24, 0.35, wool, 0.12, 0.2, 0.1)
    if (n % 2) {
      p.tube('small', [0, 1.86, -0.02], [0.02, 2.14, -0.05], 0.2, 0x6f7b84, 12, 0.15)
      p.put('small', new THREE.TorusGeometry(0.2, 0.014, 4, 14).rotateX(Math.PI / 2).translate(0, 1.87, -0.02), 0x58636b)
    } else {
      p.put('small', new THREE.SphereGeometry(0.25, 12, 6, 0, 6.3, 0, 1.5).translate(0, 1.75, -0.02), wool)
      p.put('small', new THREE.TorusGeometry(0.245, 0.045, 6, 14).rotateX(Math.PI / 2 - 0.1).translate(0, 1.79, -0.01), 0xe0dcd2)
      ball(p, 0, 2.05, -0.02, 0.07, 0.07, 0.07, 0xe0dcd2)
    }
    p.solid(0.8, 1.8, 0.8, 0, 0.9, 0)
    trample(x, z, 2.8)
  }
  const sledge = (x: number, z: number, yaw: number, tint: number, y = above(x, z)) => {
    const p = place(x, y, z, yaw)
    for (const s of [-0.17, 0.17]) {
      const bend: V[] = [[s, 0.02, -0.42], [s, 0.02, 0.32], [s, 0.08, 0.46], [s, 0.2, 0.5], [s, 0.27, 0.42]]
      bend.slice(1).forEach((b, i) => p.tube('small', bend[i], b, 0.013, 0xaeb6bc, 5))
      for (const k of [-0.3, 0.26]) p.tube('small', [s, 0.02, k], [s * 0.94, 0.23, k], 0.012, 0xaeb6bc, 5)
      p.tube('small', [s, 0.23, -0.4], [s, 0.23, 0.42], 0.012, 0xaeb6bc, 5)
    }
    for (let k = 0; k < 6; k++) p.box('small', 0.4, 0.018, 0.09, 0, 0.25, -0.34 + k * 0.13, k % 2 ? tint : 0xe0b84a)
    p.tube('small', [-0.17, 0.2, 0.5], [0.05, 0.03, 0.95], 0.007, 0xd8d2c4, 3)
    p.tube('small', [0.17, 0.2, 0.5], [0.05, 0.03, 0.95], 0.007, 0xd8d2c4, 3)
  }
  const windfall = (x: number, z: number, yaw: number) => {
    const p = place(x, Y(x, z), z, yaw)
    const tilt = height(p.point(1.9, 0, 0).x, p.point(1.9, 0, 0).z) - height(p.point(-1.9, 0, 0).x, p.point(-1.9, 0, 0).z)
    p.tube('wood', [-1.9, 0.3 - tilt / 2, 0.06], [0.2, 0.3, -0.05], 0.25, 0xa08872, 10, 0.21)
    p.tube('wood', [0.15, 0.3, -0.05], [2, 0.26 + tilt / 2, 0.12], 0.21, 0xa08872, 10, 0.15)
    p.tube('small', [-1.93, 0.3 - tilt / 2, 0.06], [-1.89, 0.3 - tilt / 2, 0.06], 0.225, 0xb8925e, 10)
    for (const [a, len, up] of [[-0.7, 0.5, 0.45], [0.5, 0.7, 0.4], [1.3, 0.55, 0.5]]) p.tube('wood', [a, 0.3, 0.08], [a + 0.25, 0.3 + up, len], 0.05, 0xa08872, 6, 0.02)
    const cap = new THREE.CylinderGeometry(0.2, 0.27, 3.7, 8, 6, true, Math.PI * 1.12, Math.PI * 0.76).rotateZ(-Math.PI / 2 + tilt / 3.9)
    const at = cap.getAttribute('position')
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + 0.05 + 0.03 * Math.sin(at.getX(i) * 4))
    cap.computeVertexNormals()
    p.put('snow', cap.translate(0.05, 0.31, 0))
    const base = p.point(-2.5, 0, 0.5)
    const stump = place(base.x, Y(base.x, base.z), base.z)
    stump.tube('wood', [0, -0.2, 0], [0, 0.5, 0], 0.32, 0xa08872, 10, 0.25)
    stump.put('snow', new THREE.SphereGeometry(1, 10, 4, 0, 6.3, 0, 1.57).scale(0.29, 0.2, 0.29).translate(0, 0.48, 0))
    finch(stump, 0.05, 0.66, 0, yaw)
    p.solid(3.9, 0.5, 0.45, 0, 0.25, 0)
  }
  const rotunda = (x: number, z: number, yaw: number) => {
    const y = Math.max(...[0, 1, 2, 3, 4, 5].map((k) => Y(x + Math.cos(k) * 2.3, z + Math.sin(k) * 2.3))) + 0.22
    const p = place(x, y, z, yaw)
    p.tube('concrete', [0, -1.4, 0], [0, 0, 0], 2.55, 0x9c978e, 16)
    p.tube('small', [0, 0, 0], [0, 0.02, 0], 2.4, 0x7a5638, 16)
    p.solid(4.2, 1.4, 4.2, 0, -0.7, 0)
    p.solid(1.6, 1.4, 0.5, 0, -0.7, 2.3)
    porch(p, 0, 2.5, 1.6)
    for (let i = 0; i < 8; i++) {
      const [a, b] = [(i - 0.5) * (Math.PI / 4), (i + 0.5) * (Math.PI / 4)].map((v): V => [Math.sin(v) * 2.2, 0, Math.cos(v) * 2.2])
      const [mx, mz, turn] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2, i * (Math.PI / 4)]
      p.tube('small', a, [a[0], 2.5, a[2]], 0.075, 0xd8d4c8, 8)
      p.box('small', 1.72, 0.2, 0.1, mx, 2.42, mz, 0xd8d4c8, 0, turn)
      garland(p.point(a[0] * 1.24, 2.45, a[2] * 1.24), p.point(b[0] * 1.24, 2.45, b[2] * 1.24), 0.09, 0.36, [WARM], 'bead')
      if (i === 0) continue
      for (const h of [0.16, 0.86]) p.box('small', 1.6, 0.07, 0.08, mx, h, mz, 0x3f6f5c, 0, turn)
      for (let k = -3; k < 4; k++) p.box('small', 0.05, 0.66, 0.035, mx + Math.cos(turn) * k * 0.21, 0.51, mz - Math.sin(turn) * k * 0.21, 0x3f6f5c, 0, turn)
      p.box('small', 1.45, 0.05, 0.4, mx * 0.86, 0.45, mz * 0.86, 0x9a6a3e, 0, turn)
      if (i % 4) p.solid(i % 2 ? 0.9 : 0.12, 0.95, i % 2 ? 0.9 : 1.7, mx, 0.47, mz)
      else p.solid(1.7, 0.95, 0.12, mx, 0.47, mz)
    }
    p.tube('small', [0, 2.5, 0], [0, 3.75, 0], 2.85, 0x54382a, 8, 0.05)
    p.put('snow', new THREE.LatheGeometry([[0.01, 1.52], [0.5, 1.36], [1.6, 0.86], [2.6, 0.36], [2.9, 0.16], [2.93, 0.02], [2.8, -0.03]].reverse().map(([r, h]) => new THREE.Vector2(r, h)), 20).translate(0, 2.52, 0))
    ball(p, 0, 4.12, 0, 0.13, 0.13, 0.13, 0xd9a520)
    p.tube('small', [0, 2.55, 0], [0, 2.2, 0], 0.012, BLACK, 3)
    p.put('glow', new THREE.SphereGeometry(0.14, 10, 8).translate(0, 2.1, 0), WARM)
    p.light(0, 2.2, 0, 130, 16)
  }
  const plate2 = (name: string, x: number, z: number, yaw: number) => {
    const p = place(x, Y(x, z), z, yaw)
    for (const s of [-0.8, 0.8]) p.box('wood', 0.1, 2.1, 0.1, s, 1, 0, DARK)
    p.box('wood', 1.7, 0.6, 0.05, 0, 1.65, 0, DARK)
    picture(p, name, 1.62, 0.52, 0, 1.65, 0.03)
    picture(p, name, 1.62, 0.52, 0, 1.65, -0.03, Math.PI)
    p.box('wood', 1.95, 0.05, 0.26, 0, 2.08, 0, DARK)
    p.solid(1.8, 2, 0.14, 0, 1, 0)
  }

  for (const [x, z, tx, tz, name] of GUIDES) {
    const p = place(x, Y(x, z), z, Math.atan2(z - tz, tx - x))
    p.tube('paint', [0, -0.2, 0], [0, 3.1, 0], 0.045, STEEL, 8)
    p.box('paint', 2.76, 0.62, 0.04, 1.2, 2.8, 0, STEEL)
    picture(p, `${name}right`, 2.68, 0.562, 1.2, 2.8, 0.024)
    picture(p, `${name}left`, 2.68, 0.562, 1.2, 2.8, -0.024, Math.PI)
    p.solid(0.12, 3, 0.12, 0, 1.5, 0)
  }
  for (const [n, [x, z, dx, dz]] of GATES.entries()) for (const off of [-4, -2.4, -0.8, 0.8, 2.4, 4, ...(n < 3 ? [-10.4, -8.8, -7.2, -5.6, 5.6, 7.2, 8.8, 10.4] : [])]) {
    const [px, pz] = [x - dz * off, z + dx * off]
    const post = new THREE.Vector3(px, 0, pz)
    if (map.roads.some((r) => r.name === 'Инженерная улица' && r.pts.slice(1).some(([bx, bz], i) => new THREE.Line3(new THREE.Vector3(r.pts[i][0], 0, r.pts[i][1]), new THREE.Vector3(bx, 0, bz)).closestPointToPoint(post, true, new THREE.Vector3()).distanceTo(post) < r.width / 2 + 0.5))) continue
    const p = place(px, Y(px, pz), pz)
    p.tube('paint', [0, -0.2, 0], [0, 0.72, 0], 0.13, 0x9a968e, 10, 0.1)
    p.tube('paint', [0, 0.5, 0], [0, 0.6, 0], 0.112, RED, 10, 0.108)
    p.solid(0.26, 0.8, 0.26, 0, 0.4, 0)
  }
  SNOWMEN.forEach(([x, z, yaw], n) => snowman(x, z, yaw, n))
  ROTUNDAS.forEach((spot) => rotunda(...spot))
  LOGS.forEach((spot) => windfall(...spot))
  sledge(-257.6, -47.2, 0.7, RED)
  sledge(-160.1, -170.6, 2.2, 0x2f7a4a)
  sledge(531.8, -764.2, 0.4, BLUE)
  sledge(307.7, -756.2, 1.9, RED)
  plate2('trail', -163.2, -183.6, 1.2)
  plate2('alley', 519.4, -762.6, 0.35)
  plate2('ski', SKI[2][0] + 2.2, SKI[2][1] - 0.6, 1.1)
  plate2('ski', 264.6, -430, 0.6)
  lay(SKI, 0.95, 0, 4.4)
  lay(LOOP, 0.95, 0, 4.4)
  lay([[-252.6, -37], [-255, -44], [-258, -47.4]], 0.6, 2, 3)
  lay([[-154.6, -167.6], [-157.6, -168.6]], 0.6, 2, 3)
  lay([[523, -764], [528, -763]], 0.6, 2, 3)
  lay([[305.6, -752], [309, -755]], 0.6, 2, 3)
  lay([[304, -776], [308, -774], [312, -773]], 0.6, 2, 3)
  for (const pts of [
    [[-274, -44], [-262, -44], [-247, -57], [-233, -70]], [[-182, -172], [-176, -192], [-160, -206], [-138, -201], [-118, -208]], [[-150, -231], [-128, -236], [-98, -240], [-72, -230]],
    [[322, -742], [312, -764], [310, -782], [318, -798]], [[518, -760], [534, -770], [548, -768], [560, -758]], [[548, -800], [560, -812], [566, -830]], [[292, -704], [296, -676], [289, -650], [291, -626]],
  ]) lay(pts, 0.6, 1, 2.6)

  const bastion = place(FORT[0], Y(FORT[0], FORT[1]) + 0.12, FORT[1], -1.2)
  for (let row1 = 0; row1 < 4; row1++) for (let k = 0; k < 13; k++) {
    if (row1 === 3 && k % 2) continue
    const a = (k + (row1 % 2) / 2 - 6.5) * 0.255
    bastion.box('snow', 0.62 + rand() * 0.03, 0.29, 0.36, Math.sin(a) * 2.4, 0.13 + row1 * 0.3, Math.cos(a) * 2.4, WHITE, (rand() - 0.5) * 0.05, a + (rand() - 0.5) * 0.06)
  }
  for (const a of [-1.1, -0.35, 0.35, 1.1]) bastion.solid(1.7, 1.1, 0.4, Math.sin(a) * 2.4, 0.55, Math.cos(a) * 2.4)
  bastion.tube('small', [1.1, 0, 2.05], [1.1, 2.5, 2.05], 0.02, 0x8a6242, 5)
  bastion.box('small', 0.24, 0.3, 0.012, 1.22, 2.32, 2.05, RED, 0, 0.2)
  bastion.box('small', 0.26, 0.28, 0.012, 1.45, 2.29, 2.02, RED, 0, -0.12, -0.08)
  for (const [k, [x, y, z]] of [[-0.3, 0.08, 0.7], [-0.13, 0.08, 0.7], [0.04, 0.08, 0.7], [-0.21, 0.08, 0.85], [-0.04, 0.08, 0.85], [-0.21, 0.22, 0.75], [-0.05, 0.22, 0.76], [-0.13, 0.35, 0.77]].entries()) bastion.put('snow', new THREE.IcosahedronGeometry(0.09, 1).rotateY(k).translate(x, y, z))
  trample(FORT[0], FORT[1], 3.6)

  const lowest = 39
  const chutes = (x: number, z: number) => {
    const near1 = [-1.5, 0, 1.5].map((k) => Y(x + k, z))
    const i = TUBING[0] - x
    const taper = THREE.MathUtils.clamp(Math.min(i / 2.5, (lowest - 1 - i) / 5), 0, 1)
    const u = (((z - TUBING[1] + 4.2) / 2.8) % 1 + 1) % 1
    return Math.max(near1[1], (near1[0] + near1[1] + near1[2]) / 3) + THREE.MathUtils.lerp(0.05, 0.21, THREE.MathUtils.clamp((near1[1] - WATER) / 0.8, 0, 1)) + Math.abs(u * 2 - 1) ** 4 * 0.42 * taper
  }
  const cols = [-5.1, ...Array.from({ length: 25 }, (_, k) => -4.2 + k * 0.35), 5.1]
  const grid = Array.from({ length: lowest }, (_, i) => cols.map((c, k): V => {
    const [x, z] = [TUBING[0] - i, TUBING[1] + c]
    return [x, k && k < cols.length - 1 && i && i < lowest - 1 ? chutes(x, z) : Y(x, z) - 0.25, z]
  }))
  const slide = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(grid.flat(2), 3)).setAttribute('uv', new THREE.Float32BufferAttribute(grid.flat().flatMap(([x, , z]) => [x / 2.6, z / 2.6]), 2))
  slide.setIndex(grid.slice(1).flatMap((_, i) => cols.slice(1).flatMap((_, k) => {
    const [a, b] = [i * cols.length + k, (i + 1) * cols.length + k]
    return [a, b, a + 1, a + 1, b, b + 1]
  })))
  slide.computeVertexNormals()
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(grid.flat(2)), new Uint32Array(slide.index!.array)))
  add('snow', slide, WHITE)
  for (const c of [-2.8, 0, 2.8]) lay([[TUBING[0] - 1.5, TUBING[1] + c], [TUBING[0] - 12, TUBING[1] + c], [TUBING[0] - 24, TUBING[1] + c], [TUBING[0] - lowest + 4, TUBING[1] + c]], 1.9, 3, 6, (x, z) => chutes(x, z) + 0.03)
  for (const side of [-1, 1]) {
    const tops = [2, -7, -16, -25, -35].map((x, k) => {
      const [px, pz] = [TUBING[0] + x, TUBING[1] + side * 5.9]
      const p = place(px, Y(px, pz), pz)
      p.tube('small', [0, -0.3, 0], [0, 4.7, 0], 0.07, 0x7a5638, 7, 0.045)
      p.solid(0.14, 4.6, 0.14, 0, 2.3, 0)
      if ((k + (side + 1) / 2) % 2 === 0) {
        p.box('small', 0.34, 0.08, 0.3, 0, 4.72, -side * 0.2, BLACK)
        p.box('glow', 0.28, 0.02, 0.24, 0, 4.67, -side * 0.2, 0xffdca8)
        p.light(0, 4.4, -side * 1.6, 160, 18, [1, 0.8, 0.56])
      }
      return p.point(0, 4.55, 0)
    })
    tops.slice(1).forEach((b, k) => garland(tops[k], b, 0.45, 0.6, [0xff4a3a, WARM, 0x59b8ff, WARM, 0x6ade7a, YELLOW], 'bead'))
  }
  const tyre = (x: number, y: number, z: number, tint: number, other: number, lean = 0) => {
    const p = place(x, y, z, rand() * 6)
    for (let k = 0; k < 6; k++) p.put('small', new THREE.TorusGeometry(0.37, 0.17, 7, 4, 1.0472).rotateX(Math.PI / 2).rotateY(k * 1.0472).rotateX(lean).translate(0, 0.17, 0), k % 2 ? tint : other)
    p.put('small', new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12).rotateX(lean).translate(0, 0.1, 0), 0x1c1e22)
    p.box('small', 0.16, 0.05, 0.05, 0.4, 0.36, 0, 0x17181a)
  }
  const [topX, topZ] = [TUBING[0] + 4.2, TUBING[1] + 3.6]
  for (const k of [0, 1, 2]) tyre(topX, above(topX, topZ) + k * 0.33, topZ, [RED, BLUE, 0x2f8a4a][k], [YELLOW, 0xd8dee6, 0xe07a24][k])
  tyre(topX + 1.1, above(topX + 1.1, topZ), topZ + 0.5, 0x8a3a9a, YELLOW)
  play.tubes.set(topX - 0.9, Y(topX - 0.9, topZ), topZ)
  play.runs.push({
    starts: [-2.8, 0, 2.8].map((c) => new THREE.Vector3(TUBING[0] - 1.2, chutes(TUBING[0] - 1.2, TUBING[1] + c), TUBING[1] + c)),
    way: new THREE.Vector3(-1, 0, 0),
    level: (x, z) => (x < TUBING[0] - 0.5 && x > TUBING[0] - lowest + 1.5 && Math.abs(z - TUBING[1]) < 4.9 ? chutes(x, z) : Y(x, z)) + 0.03,
    hold: (at) => { if (at.x > TUBING[0] - lowest) at.z = THREE.MathUtils.clamp(at.z, TUBING[1] - 4, TUBING[1] + 4) },
    drag: (at) => (at.x > TUBING[0] - lowest ? 0.03 : 0.11),
  })
  sledge(TUBING[0] + 1.4, TUBING[1] - 4.9, -1.2, BLUE)
  trample(TUBING[0] + 3.6, TUBING[1] + 0.4, 5)
  plate2('tubing', TUBING[0] + 4.6, TUBING[1] - 3.9, Math.PI / 2 + 0.3)
  const stood = (x: number, z: number) => new THREE.Vector3(x, Y(x, z) + 0.03, z)
  guest(24, stood(529.2, -762.6), 0.7, 'pat', 0.72)
  guest(3, stood(527.4, -764.8), 1, 'watch')
  guest(4, stood(-260.2, -48), 2.1, 'pat', 0.75)
  const [inner, outer] = [bastion.point(0, 0, 0.6), bastion.point(1.2, 0, 11)]
  guest(16, stood(inner.x, inner.z), bastion.yaw + 0.1, 'throw', 0.8)
  guest(21, stood(outer.x, outer.z), bastion.yaw + 0.1 + Math.PI, 'throw', 0.76)

  const closest = (x: number, z: number, from = 0) => trunks.reduce((best, t) => {
    const gap = Math.hypot(t.x - x, t.z - z)
    return gap > from && gap < Math.hypot(best.x - x, best.z - z) ? t : best
  }, { x: 1e6, y: 0, z: 1e6, size: 1 })
  const GOLD = [WARM, 0xffd9a0]
  for (const [x, z, tones] of [[-262, -40, GOLD], [-163.2, -164.4, GOLD], [-240, -47, [0x9fd0ff, 0xe6f2ff]], [-147, -196, GOLD], [-133, -215, [0x9fd0ff, 0xe6f2ff]], [-97, -238, GOLD], [-52, -242, GOLD], [316, -752, GOLD], [324, -766, [0x9fd0ff, 0xe6f2ff]], [534, -757, GOLD], [536, -793, [0x9fd0ff, 0xe6f2ff]], [560, -790, GOLD], [294, -584, GOLD]] as [number, number, number[]][]) shine(closest(x, z), tones)
  for (const [x, z, tint] of [[-168, -172, RED], [-153, -204, 0x2f7a4a], [-246, -54, BLUE], [533, -774, RED], [519, -765, YELLOW], [310, -750, 0x2f7a4a]]) feeder(closest(x, z), x, z, tint)

  for (const [pts, off] of [[TRAILS[11], 3], [TRAILS[12], 3], [TRAILS[12].slice(0, 5), -3], [TRAILS[13].slice(1, 5), 3.5]] as [number[][], number][]) {
    let from: (typeof trunks)[number] | null = null
    for (const { p, d, s } of smooth(pts, 1)) {
      if (Math.round(s) % 9) continue
      const t = closest(p.x + d.z * off, p.z - d.x * off)
      if (Math.hypot(t.x - p.x, t.z - p.z) > 6) continue
      if (from && from !== t && Math.hypot(t.x - from.x, t.z - from.z) < 17) garland(new THREE.Vector3(from.x, from.y + 3.5, from.z), new THREE.Vector3(t.x, t.y + 3.5, t.z), 0.55, 0.75, GOLD, 'bead')
      from = t
    }
  }

  let turn = 0
  for (const pts of [
    [[-119.5, -228], [-104, -233], [-84, -239], [-64, -236], [-48, -237], [-37, -227]],
    [[41, -269], [67, -294], [90, -309], [131, -348], [161, -366], [181, -388], [214, -406], [244, -419], [278, -465], [280, -492], [302, -585], [303, -593], [304, -635], [305, -705], [293, -753]],
    [[67, -294], [42, -318], [22, -338]], [[538.4, -808.5], [550.3, -822], [570.3, -843.9]], [[591.4, -681.4], [569.2, -741.5], [556.5, -777], [542.4, -813.7]], [[320, -880], [342, -806], [358, -757]],
  ]) {
    let next = 9
    for (const { p: q, d, s } of smooth(pts, 1)) {
      if (s < next) continue
      const side = turn % 2 ? 1 : -1
      const [x, z] = [q.x + d.z * side * 5.5, q.z - d.x * side * 5.5]
      if (beside(x, z, 2)) continue
      const t = closest(q.x, q.z, 2.4)
      const near2 = Math.hypot(t.x - q.x, t.z - q.z) < 7
      if (turn % 4 === 0 && near2) feeder(t, q.x, q.z, [RED, BLUE, 0x2f7a4a, YELLOW][(turn / 4) % 4])
      else if (turn % 4 === 1 && !wooded(x, z, 2.6) && Math.hypot(x - TUBING[0] - 6, z - TUBING[1]) > 12) windfall(x, z, Math.atan2(-d.z, d.x) + 0.5)
      else if (turn % 4 === 2) lay([[q.x + d.z * side * 1.6, q.z - d.x * side * 1.6], [x + d.x * 5, z + d.z * 5], [x + d.z * side * 9 + d.x * 3, z - d.x * side * 9 + d.z * 3], [x + d.z * side * 13 + d.x * 11, z - d.x * side * 13 + d.z * 11]], 0.6, 1, 2.6)
      else if (turn % 4 === 3 && near2) shine(t, GOLD)
      else continue
      turn++
      next = s + 15
    }
  }

  const beat = smooth(TRAILS[12], 2)
  const owner = new Person(11, scene)
  const dog = new THREE.Group()
  const coat = (parts: [number, number, number, number, number, number, number, number][]) => new THREE.Mesh(mergeGeometries(parts.map(([w, h, d, x, y, z, tint, lean]) => {
    const g = new THREE.SphereGeometry(1, 12, 9).scale(w, h, d).rotateX(lean).translate(x, y, z).toNonIndexed()
    const at = g.getAttribute('position')
    color.set(tint)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => color.toArray().map((c) => c * (0.88 + 0.24 * Math.abs(Math.sin(at.getY(i) * 60 + at.getZ(i) * 44))))).flat(), 3))
    return g
  }))!, materials.small[0])
  dog.add(coat([
    [0.13, 0.15, 0.3, 0, 0.5, -0.05, 0x3c4048, 0], [0.145, 0.17, 0.18, 0, 0.51, 0.16, 0x3c4048, 0], [0.1, 0.12, 0.2, 0, 0.42, 0.12, 0xd6d2c8, 0], [0.09, 0.11, 0.17, 0, 0.63, 0.29, 0x3c4048, -0.8],
    [0.09, 0.088, 0.1, 0, 0.76, 0.38, 0x3c4048, 0], [0.066, 0.06, 0.06, 0, 0.74, 0.44, 0xd6d2c8, 0], [0.04, 0.036, 0.085, 0, 0.725, 0.52, 0xd6d2c8, 0.1], [0.018, 0.015, 0.014, 0, 0.735, 0.6, 0x0c0c0e, 0],
    [0.024, 0.055, 0.016, -0.05, 0.85, 0.36, 0x2a2d33, -0.1], [0.024, 0.055, 0.016, 0.05, 0.85, 0.36, 0x2a2d33, -0.1], [0.01, 0.01, 0.006, -0.038, 0.785, 0.468, 0x101012, 0], [0.01, 0.01, 0.006, 0.038, 0.785, 0.468, 0x101012, 0],
    [0.045, 0.045, 0.15, 0, 0.66, -0.36, 0x3c4048, 0.9], [0.045, 0.05, 0.1, 0, 0.77, -0.3, 0xd6d2c8, -0.5], [0.098, 0.03, 0.1, 0, 0.635, 0.29, 0xc8541a, 0.7],
  ]))
  const paws = [[-0.075, 0.19], [0.075, 0.19], [-0.075, -0.22], [0.075, -0.22]].map(([x, z]) => {
    const paw = coat([[0.045, 0.14, 0.055, 0, -0.08, 0, 0x3c4048, 0], [0.028, 0.15, 0.03, 0, -0.27, 0.005, 0xd6d2c8, 0], [0.034, 0.022, 0.046, 0, -0.41, 0.018, 0xd6d2c8, 0]])
    paw.position.set(x, 0.44, z)
    dog.add(paw)
    return paw
  })
  const leash = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.28, 0.86, 0.1), new THREE.Vector3(-0.5, 0.45, 0.6), new THREE.Vector3(-0.62, 0.66, 1.12)), 10, 0.008, 4), new THREE.MeshStandardMaterial({ color: 0xc8541a, roughness: 0.8 }))
  dog.position.set(-0.62, 0, 0.86)
  const pair = new THREE.Group()
  pair.add(owner.group, dog, leash)
  const stroll = new THREE.LOD()
  stroll.addLevel(pair, 0).addLevel(new THREE.Object3D(), 70)
  stroll.position.set(beat[0].p.x, Y(beat[0].p.x, beat[0].p.z), beat[0].p.z)
  scene.add(stroll)

  const clump = (x: number, z: number, thick: number) => {
    const y = Y(x, z)
    for (let k = 0; k < 3 + (thick > 0.6 ? 1 : 0); k++) {
      const [wide, high, n] = [0.8 + rand() * 0.7, (1.05 + rand() * 1.15) * (0.7 + thick * 0.4), Math.floor(rand() * 4)]
      const g = new THREE.PlaneGeometry(wide, high).translate(0, high / 2 - 0.05, (rand() - 0.5) * 0.7).rotateX((rand() - 0.5) * 0.16).rotateY(rand() * 0.7 + k * 1.05)
      const [normal, uv] = [g.getAttribute('normal'), g.getAttribute('uv')]
      for (let i = 0; i < 4; i++) {
        normal.setXYZ(i, 0.2, 0.9, 0.3)
        uv.setX(i, (n + uv.getX(i)) / 4)
      }
      add('reed', g.translate(x + (rand() - 0.5) * 0.6, y, z + (rand() - 0.5) * 0.6), WHITE)
    }
    if (rand() < 0.5) heap(x, y, z, 0.5 + rand() * 0.5, 0.12 + rand() * 0.14, 0.4 + rand() * 0.5, rand() * 6)
  }
  for (let i = 0; i < POND.length; i++) {
    const [a, b] = [POND[i], POND[(i + 1) % POND.length]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (Math.min(a[0], b[0]) < -345 || Math.max(a[0], b[0]) > 360 || Math.max(a[1], b[1]) > 12 || Math.min(a[1], b[1]) < -875 || len > 150) continue
    for (let s = 0; s < len; s += 0.75) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len]
      const patchy = Math.sin(x * 0.11 + z * 0.07) + 0.6 * Math.sin(x * 0.31 - z * 0.23)
      if (patchy < 0.1 || (x > 188 && x < 282 && z < -720 && z > -806)) continue
      const [px, pz] = [x + (rand() - 0.5) * 6, z + (rand() - 0.5) * 6]
      const thick = Math.sin(px * 0.9 + pz * 0.5) * 0.5 + Math.sin(pz * 1.3 - px * 0.4) * 0.35 + 0.35
      if (thick < rand() * 0.5 || (Math.abs(pz - TUBING[1]) < 7.5 && px > 240 && px < 290)) continue
      if (height(px, pz) > WATER + 0.5) continue
      const k = nearest(px, pz)
      const reach = (px - shoreline[k].x) * shoreline[k].dz - (pz - shoreline[k].z) * shoreline[k].dx
      const apart = Math.hypot(px - shoreline[k].x, pz - shoreline[k].z)
      if (apart < 12 && (reach < WIDE + 0.8 || [...views, ...exits].some((v) => Math.abs(v - k) < 5))) continue
      if (Math.hypot(px - hill.point(0, 0, 14).x, pz - hill.point(0, 0, 14).z) < 9) continue
      clump(px, pz, Math.min(1, thick))
    }
  }

  const pond = new THREE.ShapeGeometry(new THREE.Shape(POND.map((p) => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2).translate(0, WATER, 0)
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(pond.getAttribute('position').array), new Uint32Array(pond.index!.array)))

  for (const { kind, list } of buckets.values()) {
    const [material, reach, shadow] = materials[kind]
    scatter(scene, mergeGeometries(list)!, material, [new THREE.Matrix4()], shadow, reach)
  }

  let [last1, gone] = [0, 0]
  return (time: number) => {
    const dt = Math.min(0.1, time - last1)
    last1 = time
    if (stroll.getCurrentLevel() === 0) {
      gone += dt * 0.95
      const long = beat.at(-1)!.s
      const s = Math.abs((((gone % (2 * long)) + 2 * long) % (2 * long)) - long)
      const n = Math.min(beat.length - 2, Math.floor((s / long) * (beat.length - 1)))
      const [a, b] = [beat[n], beat[n + 1]]
      const t = (s - a.s) / (b.s - a.s)
      const [x, z] = [a.p.x + (b.p.x - a.p.x) * t, a.p.z + (b.p.z - a.p.z) * t]
      const back = gone % (2 * long) < long ? -1 : 1
      const want = Math.atan2(a.d.x * back, a.d.z * back)
      stroll.rotation.y += Math.atan2(Math.sin(want - stroll.rotation.y), Math.cos(want - stroll.rotation.y)) * Math.min(1, dt * 3)
      stroll.position.set(x, Y(x, z) + 0.03, z)
      owner.animate(dt, 0.95)
      paws.forEach((paw, i) => { paw.rotation.x = Math.sin(time * 9 + (i === 0 || i === 3 ? 0 : 3.14)) * 0.5 })
      dog.position.y = Math.abs(Math.sin(time * 9)) * 0.018
    }
    embers.emissiveIntensity = 2.6 + Math.sin(time * 9.1) * 0.5 + Math.sin(time * 23.7) * 0.4
    sparks.color.setScalar(1.9 + Math.sin(time * 1.7) * 0.5)
  }
}
