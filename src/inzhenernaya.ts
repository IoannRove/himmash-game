import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import map from './map.json'
import { signTexture } from './buildings'
import { BAY, FLOOR, cells, photo } from './facade'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { scatter } from './props'
import { fronts } from './shops'
import { height } from './terrain'

type Kind = 'solid' | 'steel' | 'ribbed' | 'rubble' | 'glass' | 'glow'
type Edge = { len: number; base: number; count: number; m: THREE.Matrix4; turn: THREE.Quaternion; low: (x: number, z: number) => number }
const UP = new THREE.Vector3(0, 1, 0)
const TILE = 130
const [CHALK, WOOD, PIPE, GRAPHITE] = [0xe6e1d5, 0xb98a55, 0x8d9296, 0x2b3036]
const SOUTHWARD = [[478, -817], [486, -803], [517, -752], [536, -721], [567, -678], [668, -534], [720, -455], [726, -445], [732, -437], [747, -416], [765, -388], [777, -365], [812, -279], [815, -272], [839, -203]]
const NORTHWARD = [[883, -210], [878, -223], [840, -321], [836, -333], [817, -385], [804, -409], [782, -441], [766, -463], [756, -476], [702, -556], [645, -643], [615, -693], [606, -711], [603, -722], [586, -815], [583, -834]]
const STOPS = [[849.3, -315.6, -1.2], [514.5, -743.5, 2.14]]
const PLATES: [number, number, string][] = [
  [56670393, 2, '7'], [56670371, 1, '9'], [56670433, 0, '11'], [136734487, 14, '13'], [56671091, 3, '14'], [56671099, 3, '14А'], [56670425, 0, '15'], [56670424, 1, '17'], [56671109, 0, '20'], [56670423, 1, '21/1'], [56671114, 2, '26'], [56670443, 0, '27'],
  [56671134, 6, '28'], [56671093, 4, '30'], [56670411, 7, '31'], [56670416, 5, '32'], [56670455, 7, '33'], [56670470, 3, '34'], [56670383, 7, '35'], [56670431, 7, '37'], [56670376, 4, '38'], [56658690, 1, '43'], [56659397, 7, '44'], [450103420, 10, '45'],
  [56659380, 4, '46'], [56659407, 5, '48'], [56659402, 0, '50'], [56659456, 4, '52'], [52244935, 4, '54'], [52244707, 0, '56'], [56659386, 0, '58'], [52246973, 1, '67'], [52247029, 1, '71'], [56658697, 1, '75'],
]

export function createInzhenernaya(scene: THREE.Scene, world: RAPIER.World) {
  const soup = new Map<string, { kind: Kind; list: THREE.BufferGeometry[] }>()
  const put = (kind: Kind, source: THREE.BufferGeometry, color: number, m: THREE.Matrix4) => {
    const g = (source.index ? source.toNonIndexed() : source).applyMatrix4(m)
    const c = new THREE.Color(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
    const at = g.getAttribute('position')
    const key = `${kind}|${Math.floor(at.getX(0) / TILE)},${Math.floor(at.getZ(0) / TILE)}`
    if (!soup.has(key)) soup.set(key, { kind, list: [] })
    soup.get(key)!.list.push(g)
  }
  const box = (kind: Kind, m: THREE.Matrix4, [w, h, d]: number[], [x, y, z]: number[], color: number, spin?: THREE.Euler) => {
    const g = new THREE.BoxGeometry(w, h, d)
    if (kind === 'ribbed' || kind === 'rubble') {
      const [at, face, uv] = ['position', 'normal', 'uv'].map((name) => g.getAttribute(name))
      for (let i = 0; i < 24; i++) uv.setXY(i, (Math.abs(face.getX(i)) > 0.5 ? at.getZ(i) : at.getX(i)) / 1.6 + x / 1.6, (Math.abs(face.getY(i)) > 0.5 ? at.getZ(i) : at.getY(i)) / 1.6)
    }
    if (spin) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(spin))
    put(kind, g.translate(x, y, z), color, m)
  }
  const rod = (kind: Kind, m: THREE.Matrix4, from: number[], to: number[], radius: number, color: number, sides = 6) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())
    put(kind, new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), sides, 1, true).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color, m)
  }
  const block = (m: THREE.Matrix4, [w, h, d]: number[], [x, y, z]: number[]) => {
    const [at, turn] = [new THREE.Vector3(), new THREE.Quaternion()]
    m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).decompose(at, turn, new THREE.Vector3())
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(at.x, at.y, at.z).setRotation(turn))
  }
  const edge = (id: number, i: number, count: number, lift = 0): Edge => {
    const { pts } = map.buildings.find((b) => b.id === id)!
    const [p, q] = [pts[i], pts[(i + 1) % pts.length]]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    const n = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len]
    const around = pts.flatMap((a, k) => [0, 0.25, 0.5, 0.75].map((t) => height(a[0] + (pts[(k + 1) % pts.length][0] - a[0]) * t, a[1] + (pts[(k + 1) % pts.length][1] - a[1]) * t)))
    const base = Math.max(...around) - 0.1 + lift + (count > 1 ? 0.7 : 0.2)
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(n[0], n[1]))
    return { len, base, count, turn, m: new THREE.Matrix4().compose(new THREE.Vector3(q[0], base, q[1]), turn, new THREE.Vector3(1, 1, 1)), low: (x, z) => height(q[0] + n[1] * x + n[0] * z, q[1] - n[0] * x + n[1] * z) - base }
  }
  const place = (x: number, z: number, face: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, face), new THREE.Vector3(1, 1, 1))
  const board = (m: THREE.Matrix4, w: number, h: number, [x, y, z]: number[], map: THREE.Texture, glow = 0.5) => {
    const lit = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: LOOK.homes ? glow : glow / 2, roughness: 0.5, alphaTest: 0.35 })
    lit.defines!.CLEAN = ''
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(x, y, z).applyMatrix4(m), lit)
    mesh.geometry.computeBoundingSphere()
    Object.assign(mesh, { boundingSphere: mesh.geometry.boundingSphere })
    mesh.userData.reach = 260
    scene.add(mesh)
  }
  const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const letters = (text: string, ink: string, w: number, h: number) => canvas(w, h, (g) => {
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `${h * 0.86}px "Russo One"`
    g.font = `${Math.min(h * 0.86, (h * 0.86 * w * 0.96) / g.measureText(text).width)}px "Russo One"`
    g.fillText(text, w / 2, h * 0.54)
  })
  const light = (m: THREE.Matrix4, at: number[], power: number, reach: number, tone: [number, number, number]) => lamps.push({ at: new THREE.Vector3(...at).applyMatrix4(m), power, reach, tone })
  const gable = (m: THREE.Matrix4, middle: number, y: number, z: number, wide: number, tall: number, deep: number, color: number) => put('solid', new THREE.ExtrudeGeometry(new THREE.Shape([[-wide / 2, 0], [wide / 2, 0], [0, tall]].map(([x, h]) => new THREE.Vector2(x, h))), { depth: deep, bevelEnabled: false }).translate(middle, y, z), color, m)
  const stairs = (m: THREE.Matrix4, low: number, x: number, z: number, wide: number, color: number) => {
    const count = Math.max(1, Math.round(-low / 0.165))
    for (let k = 1; k <= count; k++) {
      const tall = -low - (k * -low) / count + 0.3
      box('solid', m, [wide, tall, 0.31], [x, low - 0.3 + tall / 2, z + k * 0.31 - 0.155], color)
      block(m, [wide, tall, 0.31], [x, low - 0.3 + tall / 2, z + k * 0.31 - 0.155])
    }
    return count * 0.31
  }

  const roads = map.roads.flatMap((r) => r.pts.slice(1).map((b, i) => ({ a: r.pts[i], b, foot: ['footway', 'path', 'steps'].includes(r.kind), half: r.width / 2 })))
  const gap = (x: number, z: number, { a, b }: { a: number[]; b: number[] }) => {
    const d = [b[0] - a[0], b[1] - a[1]]
    const t = THREE.MathUtils.clamp(((x - a[0]) * d[0] + (z - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2), 0, 1)
    return Math.hypot(x - a[0] - d[0] * t, z - a[1] - d[1] * t)
  }
  const walk = (line: number[][], step: number, visit: (x: number, z: number, d: number[], width: number) => void) => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const count = Math.max(1, Math.round(len / step))
      for (let k = 0; k < count; k++) visit(a[0] + ((b[0] - a[0]) * (k + 0.5)) / count, a[1] + ((b[1] - a[1]) * (k + 0.5)) / count, [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len / count)
    }
  }

  const waves = canvas(1024, 420, (g) => {
    g.strokeStyle = g.fillStyle = '#ffffff'
    g.fillRect(0, 0, 44, 420)
    for (const [y, h] of [[34, 24], [112, 18], [372, 20]]) g.fillRect(0, y, 1024, h)
    g.lineWidth = 11
    for (let i = 0; i < 13; i++) {
      g.beginPath()
      g.arc(84 + i * 76, 85, 25, 0, 7)
      g.stroke()
      for (const side of [-1, 1]) {
        g.beginPath()
        g.moveTo(84 + i * 76 - side * 34, 120)
        g.quadraticCurveTo(84 + i * 76 + side * 82, 246, 84 + i * 76 - side * 34, 376)
        g.stroke()
      }
    }
  })
  const spans: THREE.Matrix4[] = []
  for (const [line, side] of [[SOUTHWARD, 1], [NORTHWARD, 1], [NORTHWARD.slice(2, 7), -1]] as const) walk(line as number[][], 2.5, (cx, cz, d, width) => {
    const off = side * 5.7
    const [x, z] = [cx + d[1] * off, cz - d[0] * off]
    if (roads.some((r) => gap(x, z, r) < (r.foot ? 3.4 : r.half + 1.25))) return
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-d[1], d[0])).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(height(x + d[0], z + d[1]) - height(x - d[0], z - d[1]), 2)))
    spans.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) + 0.44, z), turn, new THREE.Vector3(width / 2.5, 1, 1)))
    world.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, 0.5, 0.05).setTranslation(x, height(x, z) + 0.5, z).setRotation(turn))
  })
  scatter(scene, new THREE.PlaneGeometry(2.5, 1.02), new THREE.MeshStandardMaterial({ color: 0x9a9fa3, alphaMap: waves, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 }), spans, true, 170)

  const tinted = (geometry: THREE.BufferGeometry, color: number) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.deleteAttribute('uv')
    const c = new THREE.Color(color)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
    return g
  }
  const bar = (a: number[], b: number[], thick: number, color: number) => {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    return tinted(new THREE.BoxGeometry(thick, from.distanceTo(to), thick).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color)
  }
  const reachOf = (y: number) => 0.3 - (y / 9) * 0.15
  const corners = (y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * reachOf(y), y, z * reachOf(y)])
  const mast = mergeGeometries([
    ...corners(-0.3).map((a, i) => bar(a, corners(9)[i], 0.06, PIPE)),
    ...Array.from({ length: 13 }, (_, k) => k).flatMap((k) => corners(k * 0.69).map((a, i) => bar(a, corners((k + 1) * 0.69)[(i + (k % 2 ? 1 : 3)) % 4], 0.032, PIPE))),
    tinted(new THREE.BoxGeometry(0.42, 0.08, 0.42).translate(0, 9.02, 0), PIPE), tinted(new THREE.BoxGeometry(0.9, 0.34, 0.9).translate(0, 0.05, 0), 0x9a968e),
    bar([0, 7.2, 0], [0, 6.35, 5.9], 0.05, PIPE), bar([0, 8.6, 0], [0, 6.45, 4.4], 0.022, PIPE),
  ])
  const masts: THREE.Matrix4[] = []
  const wire: number[] = []
  for (const line of [SOUTHWARD, NORTHWARD]) {
    const hang: THREE.Vector3[] = []
    let wait = 9
    walk(line, 1, (x, z, d) => {
      if ((wait -= 1) > 0) return
      const [px, pz] = [x - d[1] * 6.1, z + d[0] * 6.1]
      if (STOPS.some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 6) || lamps.some((l) => l.reach > 20 && Math.hypot(l.at.x - px, l.at.z - pz) < 7) || roads.some((r) => gap(px, pz, r) < (r.foot ? 1.4 : r.half + 0.9))) return
      wait = 34
      masts.push(place(px, pz, Math.atan2(d[1], -d[0])))
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.32, 4, 0.32).setTranslation(px, height(px, pz) + 4, pz))
      hang.push(new THREE.Vector3(x - d[1] * 0.3, height(px, pz) + 6.3, z + d[0] * 0.3))
    })
    for (const p of hang) wire.push(p.x, p.y, p.z, p.x, p.y - 0.33, p.z)
  }
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 })
  scatter(scene, mast, steel, masts, true, 320)
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: 0x15120f })))

  const seat = mergeGeometries([...[-0.85, 0.85].flatMap((x) => [bar([x, 0, -0.2], [x, 0.45, -0.2], 0.07, GRAPHITE), bar([x, 0, 0.2], [x, 0.45, 0.2], 0.07, GRAPHITE), bar([x, 0.45, -0.22], [x, 0.98, -0.36], 0.06, GRAPHITE)]), ...[-0.15, 0, 0.15].map((z) => tinted(new THREE.BoxGeometry(2.1, 0.05, 0.12).translate(0, 0.48, z), 0x3b2c24)), ...[0.68, 0.84, 0.98].map((y) => tinted(new THREE.BoxGeometry(2.1, 0.11, 0.04).translate(0, y, -0.2 - y * 0.16), 0x3b2c24))])
  const bin = mergeGeometries([tinted(new THREE.BoxGeometry(0.44, 0.5, 0.36).translate(0, 0.42, 0), 0x2f7d46), tinted(new THREE.BoxGeometry(0.5, 0.05, 0.42).translate(0, 0.68, 0), 0x276a3b), ...[-0.2, 0.2].map((x) => tinted(new THREE.BoxGeometry(0.04, 0.72, 0.04).translate(x, 0.34, 0), GRAPHITE))])
  const [seats, bins]: THREE.Matrix4[][] = [[], []]
  const open = (x: number, z: number) => !roads.some((r) => r.foot && gap(x, z, r) < 1.9)
  walk([[709, -505], [653, -586], [591, -681]], 27, (x, z, d) => {
    if (!open(x + d[1] * 2.2, z - d[0] * 2.2)) return
    seats.push(place(x + d[1] * 2.2, z - d[0] * 2.2, Math.atan2(-d[1], d[0])))
    bins.push(place(x + d[1] * 2.2 + d[0] * 1.7, z - d[0] * 2.2 + d[1] * 1.7, Math.atan2(-d[1], d[0])))
  })
  walk([[772, -418], [782, -405], [798, -365], [816, -322], [829, -285], [849, -237]], 24, (x, z, d) => {
    if (!open(x - d[1] * 2.2, z + d[0] * 2.2)) return
    seats.push(place(x - d[1] * 2.2, z + d[0] * 2.2, Math.atan2(d[1], -d[0])))
    bins.push(place(x - d[1] * 2.2 + d[0] * 1.7, z + d[0] * 2.2 + d[1] * 1.7, Math.atan2(d[1], -d[0])))
  })
  for (const [x, z] of [[866, -72], [868, 12], [869, 34], [890, -40], [902, 292], [930, 296], [928, 388], [932, 440], [560, -668], [496, -764], [757, -497], [640, -664]]) bins.push(place(x, z, 1.5))
  for (const m of [...seats, ...bins]) block(m, seats.includes(m) ? [2.1, 0.9, 0.5] : [0.5, 0.7, 0.42], [0, 0.4, 0])
  scatter(scene, seat, steel, seats, true, 150)
  scatter(scene, bin, steel, bins, true, 150)

  const poster = signTexture('ЕКАТЕРИНБУРГ', '#2a4fb0', '#ffffff', 256, 400, 'Oswald')
  const plate = canvas(128, 256, (g) => {
    g.fillStyle = '#1d5fae'
    g.fillRect(0, 0, 128, 256)
    g.fillStyle = '#ffffff'
    g.fillRect(16, 16, 96, 88)
    g.fillStyle = '#16181a'
    g.fillRect(32, 34, 64, 44)
    g.fillStyle = '#ffffff'
    g.fillRect(38, 40, 52, 20)
    for (let i = 0; i < 9; i++) g.fillRect(16, 118 + i * 14, 40 + ((i * 37) % 52), 7)
  })
  for (const [x, z, face] of STOPS) {
    const m = place(x, z, face)
    box('steel', m, [5.4, 0.16, 1.9], [0, 2.55, 0.1], GRAPHITE)
    box('steel', m, [5.5, 0.05, 2], [0, 2.44, 0.1], 0x5b6168)
    for (const at of [-2.6, -0.87, 0.87, 2.6]) box('steel', m, [0.1, 2.5, 0.1], [at, 1.25, -0.7], GRAPHITE)
    for (const at of [-2.6, 2.6]) box('steel', m, [0.1, 2.5, 0.1], [at, 1.25, 0.9], GRAPHITE)
    for (const y of [0.5, 2.2]) box('steel', m, [5.2, 0.05, 0.05], [0, y, -0.7], GRAPHITE)
    box('glass', m, [1.65, 1.65, 0.03], [-1.73, 1.35, -0.7], 0x31404a)
    box('glass', m, [1.65, 1.65, 0.03], [1.73, 1.35, -0.7], 0x31404a)
    box('steel', m, [1.2, 1.8, 0.1], [0, 1.4, -0.68], GRAPHITE)
    board(m, 1.1, 1.7, [0, 1.4, -0.62], poster, 0.7)
    for (const y of [0.46, 0.75, 0.9]) box('solid', m, y < 0.5 ? [4.6, 0.06, 0.4] : [4.6, 0.09, 0.04], [0, y, y < 0.5 ? -0.35 : -0.6], 0x3b2c24)
    for (const at of [-1.8, 0, 1.8]) box('steel', m, [0.06, 0.46, 0.34], [at, 0.23, -0.35], GRAPHITE)
    box('solid', m, [0.5, 0.75, 0.5], [3.3, 0.37, 0.4], 0x8b8f92)
    box('glow', m, [4.6, 0.03, 0.08], [0, 2.4, 0.2], 0xf6f2e2)
    rod('steel', m, [-3.9, 0, 0.9], [-3.9, 3.1, 0.9], 0.04, PIPE)
    board(m, 0.62, 1.2, [-3.9, 2.5, 0.95], plate, 0.35)
    board(m.clone().multiply(new THREE.Matrix4().makeTranslation(-3.9, 2.5, 0.85).multiply(new THREE.Matrix4().makeRotationY(Math.PI))), 0.62, 1.2, [0, 0, 0], plate, 0.35)
    block(m, [5.4, 2.6, 0.12], [0, 1.3, -0.7])
    block(m, [4.6, 0.5, 0.4], [0, 0.25, -0.35])
    light(m, [0, 2.3, 0.5], 24, 9, [0.92, 0.95, 1])
  }

  const seeker = place(864.8, -228, 1.13)
  const joint = (from: number[], to: number[], radius: number, color: number) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    put('solid', new THREE.CapsuleGeometry(radius, a.distanceTo(b), 6, 14).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color, seeker)
  }
  const [SWEATER, TROUSERS, SHOE, SKIN] = [0xb3202a, 0xd9a01f, 0x5a6b78, 0xc9beb2]
  box('solid', seeker, [2.9, 0.24, 2.5], [0, 0.08, 0.35], 0x8f8c86)
  joint([0, 0.62, -0.32], [0, 1.02, -0.3], 0.44, SWEATER)
  joint([0, 1.05, -0.3], [0, 1.42, -0.18], 0.41, SWEATER)
  joint([-0.2, 1.62, -0.12], [0.2, 1.62, -0.12], 0.27, SWEATER)
  joint([0, 1.75, -0.08], [0, 1.95, 0], 0.17, SKIN)
  for (const side of [-1, 1]) {
    joint([side * 0.24, 0.5, -0.22], [side * 1.02, 0.52, 0.52], 0.25, TROUSERS)
    joint([side * 1.02, 0.46, 0.54], [side * -0.22, 0.3 + (side > 0 ? 0.12 : 0), 0.98], 0.19, TROUSERS)
    joint([side * -0.36, 0.3 + (side > 0 ? 0.12 : 0), 1.02], [side * -0.72, 0.27 + (side > 0 ? 0.08 : 0), 1.16], 0.15, SHOE)
    joint([side * 0.44, 1.6, -0.1], [side * 0.72, 1.28, 0.4], 0.17, SWEATER)
    joint([side * 0.72, 1.28, 0.4], [side * 0.66, 1.9, 0.52], 0.145, SWEATER)
    joint([side * 0.66, 2, 0.5], [side * 0.63, 2.26, 0.42], 0.11, SKIN)
    for (let k = 0; k < 4; k++) joint([side * 0.64, 2.2, 0.32 + k * 0.08], [side * 0.61, 2.42, 0.34 + k * 0.09], 0.036, SKIN)
  }
  for (let layer = 0; layer < 3; layer++) {
    const own = seeker.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 1.97 + layer * 0.4, 0.16), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, [0.05, 0.42, -0.12][layer], 0.12)), new THREE.Vector3(1, 1, 1)))
    box('solid', own, [1.17, 0.385, 1.17], [0, 0, 0], 0xd9d8d2)
    for (let side = 0; side < 4; side++) for (let k = 0; k < 3; k++) {
      const face = own.clone().multiply(new THREE.Matrix4().makeRotationY((side * Math.PI) / 2))
      box('solid', face, [0.35, 0.34, 0.03], [(k - 1) * 0.385, 0, 0.59], [0xc4202a, 0xe8c21f, 0x1f4a9c, 0xe9e8e2, 0xe0681c, 0x2f8a4a, 0xc4202a][(layer * 5 + side * 3 + k * 2) % 7])
    }
  }
  block(seeker, [2.2, 0.8, 1.8], [0, 0.4, 0.3])
  block(seeker, [1.2, 2.6, 1.2], [0, 1.3, 0])
  light(seeker, [1.5, 3.4, 2.4], 26, 9, [1, 0.9, 0.74])

  const risalit = (e: Edge, x0: number, x1: number, openings: number, tint: number, columns: boolean, pediment: boolean) => {
    const [wide, top, out] = [x1 - x0, e.count * 3.3 + 0.35, 0.3]
    const own = wide / openings
    const wall = new THREE.Color(tint).toArray()
    for (let k = 0; k < openings; k++) for (let f = 0; f < e.count; f++) {
      const seed = Math.abs(Math.sin(x0 * 9.1 + k * 7.3 + f * 3.7 + e.base) * 43758.5) % 1
      cells.push({ kind: 'window', tint: wall, wall: 3, seam: 0, accent: [1, 1, 1], room: (1 + Math.floor(seed * 40)) * (LOOK.homes && seed * 7 % 1 < 0.5 ? 1 : -1), seed, along: x0 + (k + 0.5) * own, m: e.m.clone().multiply(new THREE.Matrix4().makeTranslation(x0 + (k + 0.5) * own, f * 3.3, out)).multiply(new THREE.Matrix4().makeScale(own / BAY, 3.3 / FLOOR, 1)) })
    }
    box('solid', e.m, [wide, 0.5, out], [(x0 + x1) / 2, top - 0.2, out / 2], CHALK)
    box('solid', e.m, [wide + 0.1, 1.9, out + 0.08], [(x0 + x1) / 2, -0.95, out / 2], 0xb0a698)
    for (const x of [x0, x1]) box('solid', e.m, [0.12, top, out], [x, top / 2, out / 2], tint)
    if (columns) for (let k = 0; k <= openings; k++) for (const [w, h, d, y] of [[0.5, top - 0.5, 0.3, (top - 0.5) / 2], [0.68, 0.36, 0.42, 0.18], [0.64, 0.2, 0.4, top - 0.6], [0.74, 0.12, 0.46, top - 0.46]]) box('solid', e.m, [w, h, d], [x0 + k * own, y, out + d / 2], CHALK)
    else for (const x of [x0 + 0.24, x1 - 0.24]) for (let row = 0; row * 0.55 < top - 0.8; row++) box('solid', e.m, [0.5, 0.46, 0.08], [x, 0.28 + row * 0.55, out + 0.03], CHALK)
    if (!pediment) return
    const rise = wide * 0.24
    box('solid', e.m, [wide + 1.2, 0.2, 4], [(x0 + x1) / 2, top + 0.2, out + 0.6 - 2], CHALK)
    gable(e.m, (x0 + x1) / 2, top + 0.28, -4, wide + 0.7, rise, 4 + out, tint)
    const slope = Math.atan2(rise, wide / 2 + 0.35)
    for (const side of [-1, 1]) box('solid', e.m, [Math.hypot(rise, wide / 2 + 0.35) + 0.3, 0.2, 5], [(x0 + x1) / 2 + (side * (wide / 2 + 0.35)) / 2, top + 0.42 + rise / 2, out + 0.65 - 2.5], 0x8a8f93, new THREE.Euler(0, 0, -side * slope))
    put('solid', new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20).rotateX(Math.PI / 2).translate((x0 + x1) / 2, top + 0.3 + rise * 0.42, out + 0.04), CHALK, e.m)
    put('glass', new THREE.CylinderGeometry(0.28, 0.28, 0.1, 20).rotateX(Math.PI / 2).translate((x0 + x1) / 2, top + 0.3 + rise * 0.42, out + 0.05), 0x232a31, e.m)
  }
  const doorway = (e: Edge, x: number, z: number, w: number, color: number) => {
    box('solid', e.m, [w + 0.5, 2.75, 0.1], [x, 1.37, z], CHALK)
    box('solid', e.m, [w, 2.45, 0.1], [x, 1.22, z + 0.04], color)
    box('solid', e.m, [0.03, 2.4, 0.03], [x, 1.2, z + 0.1], 0x2a2320)
    for (const side of [-1, 1]) for (const y of [0.65, 1.75]) box('solid', e.m, [w * 0.34, 0.8, 0.03], [x + side * w * 0.24, y, z + 0.1], new THREE.Color(color).multiplyScalar(0.72).getHex())
    box('steel', e.m, [0.04, 0.3, 0.06], [x + 0.12, 1.1, z + 0.13], 0xc9ccd0)
  }
  const balcony = (e: Edge, x: number, y: number, z: number, wide: number, deep: number) => {
    box('solid', e.m, [wide + 0.2, 0.18, deep + 0.1], [x, y, z + deep / 2], CHALK)
    for (const side of [-1, 1]) {
      box('solid', e.m, [0.2, 0.42, deep * 0.7], [x + side * (wide / 2 - 0.3), y - 0.3, z + deep * 0.35], CHALK)
      box('solid', e.m, [0.2, 0.95, 0.2], [x + side * (wide / 2), y + 0.5, z + deep - 0.05], CHALK)
      box('solid', e.m, [0.16, 0.1, deep], [x + side * (wide / 2), y + 0.98, z + deep / 2], CHALK)
    }
    box('solid', e.m, [wide + 0.2, 0.1, 0.2], [x, y + 0.98, z + deep - 0.05], CHALK)
    for (let k = 1; k * 0.24 < wide; k++) put('solid', new THREE.CylinderGeometry(0.045, 0.075, 0.82, 7).translate(x - wide / 2 + k * 0.24, y + 0.5, z + deep - 0.05), CHALK, e.m)
  }
  const flight = (e: Edge, x: number, z: number, landing: number) => {
    const low = e.low(x, z + 1) - 0.05
    const count = Math.round(-low / 0.165)
    const deep = 1.5
    box('solid', e.m, [landing, -low + 0.3, deep], [x, low / 2 - 0.15, z + deep / 2], 0xb9b3a4)
    block(e.m, [landing, -low + 0.3, deep], [x, low / 2 - 0.15, z + deep / 2])
    put('solid', new THREE.CircleGeometry(0.95, 18, 0, Math.PI).translate(x, low + 0.02, z + deep + 0.02), 0x55504a, e.m)
    for (const side of [-1, 1]) {
      for (let k = 1; k <= count; k++) {
        const tall = -low - (k * -low) / count + 0.3
        const at = [x + side * (landing / 2 + k * 0.31 - 0.155), low - 0.3 + tall / 2, z + deep / 2]
        box('solid', e.m, [0.31, tall, deep], at, k % 2 ? 0xa9a397 : 0xb3ada0)
        block(e.m, [0.31, tall, deep], at)
      }
      const [run, fall] = [count * 0.31, -low]
      const long = Math.hypot(run, fall)
      box('solid', e.m, [long + 0.2, 0.13, 0.26], [x + side * (landing / 2 + run / 2), 0.92 - fall / 2, z + deep - 0.05], CHALK, new THREE.Euler(0, 0, -side * Math.atan2(fall, run)))
      for (let t = 0.12; t < run; t += 0.27) put('solid', new THREE.CylinderGeometry(0.05, 0.085, 0.84, 7).translate(x + side * (landing / 2 + t), 0.44 - (t / run) * fall, z + deep - 0.05), CHALK, e.m)
      for (const [at, y] of [[landing / 2, 0], [landing / 2 + run, -fall]]) box('solid', e.m, [0.32, 1.15, 0.32], [x + side * at, y + 0.55, z + deep - 0.05], CHALK)
    }
    box('solid', e.m, [landing, 0.13, 0.26], [x, 0.92, z + deep - 0.05], CHALK)
    for (let t = 0.3; t < landing - 0.1; t += 0.27) put('solid', new THREE.CylinderGeometry(0.05, 0.085, 0.84, 7).translate(x - landing / 2 + t, 0.44, z + deep - 0.05), CHALK, e.m)
    block(e.m, [landing, 1, 0.2], [x, 0.5, z + deep - 0.05])
  }

  for (const id of [56670455, 56670383, 56670431]) {
    const e = edge(id, 7, 2)
    risalit(e, (e.len * 4) / 11 - 0.3, (e.len * 7) / 11 + 0.3, 3, 0xdcc8a8, true, true)
  }
  const corner = edge(56670411, 7, 2)
  for (const x of [0.35, 3.3]) for (const [w, h, d, y] of [[0.5, 6.4, 0.3, 3.2], [0.66, 0.34, 0.4, 0.17], [0.7, 0.24, 0.42, 6.3]]) box('solid', corner.m, [w, h, d], [x, y, d / 2 + 0.08], CHALK)
  const mint = edge(56671091, 3, 2)
  risalit(mint, mint.len / 2 - 3.4, mint.len / 2 + 3.4, 3, 0xe9ece6, false, true)
  doorway(mint, mint.len / 2, 0.36, 1.5, 0x4a3b33)
  balcony(mint, mint.len / 2, 3.25, 0.3, 2.6, 0.95)
  stairs(mint.m, mint.low(mint.len / 2, 2), mint.len / 2, 0.3, 3, 0x938d84)
  for (const [id, i, lift, tint] of [[52244935, 4, 0, 0xebcfb4], [52244707, 0, 0, 0xf0ecdf]]) {
    const e = edge(id, i, 2, lift)
    risalit(e, e.len / 2 - 3.3, e.len / 2 + 3.3, 3, tint, false, true)
    doorway(e, e.len / 2, 0.36, 1.4, id === 52244935 ? 0xdedbd2 : 0x6a4a35)
    if (id === 52244935) balcony(e, e.len / 2, 3.25, 0.3, 1.5, 0.55)
    if (id === 52244935) box('steel', e.m, [3.3, 0.6, 0.14], [e.len / 2, 3.12, 0.99], 0x163a86)
    if (id === 52244935) board(e.m, 3.24, 0.54, [e.len / 2, 3.12, 1.065], signTexture('ПОЛИЦИЯ', '#1b469e', '#ffffff', 960, 160))
    flight(e, e.len / 2, 0.32, 3)
    light(e.m, [e.len / 2, 2.9, 1.2], 9, 9, [1, 0.88, 0.66])
  }
  for (const [i, count] of [[3, 3], [5, 9], [7, 3]]) {
    const e = edge(56659407, i, 2)
    for (let k = 0; k <= count; k++) for (const [w, h, d, y] of [[0.62, 6.3, 0.16, 3.1], [0.8, 0.9, 0.26, 0.45], [0.8, 0.22, 0.24, 6.1]]) box('solid', e.m, [w, h, d], [THREE.MathUtils.clamp((k * e.len) / count, 0.32, e.len - 0.32), y, d / 2 + 0.05], CHALK)
  }

  const mall = edge(56670468, 2, 2)
  const side = edge(56670468, 1, 2)
  const [SILVER, SCARLET] = [0xaab4bb, 0xcf1f22]
  for (const { m, len } of [mall, side]) {
    box('solid', m, [len, 0.95, 0.22], [len / 2, 3.55, 0.2], SILVER)
    box('solid', m, [len, 0.62, 0.05], [len / 2, 3.92, 0.33], SCARLET)
    box('solid', m, [len, 1.3, 0.22], [len / 2, 6.75, 0.2], SILVER)
    box('glass', m, [len, 2.1, 0.1], [len / 2, 5.2, 0.14], 0x31404c)
    const count = Math.round(len / 1.75)
    for (let k = 0; k <= count; k++) {
      box('solid', m, [0.09, 2.1, 0.16], [THREE.MathUtils.clamp((k * len) / count, 0.05, len - 0.05), 5.15, 0.18], 0xe2e4e4)
      if (k < count && k % 4 === 1) box('solid', m, [len / count, 2.1, 0.14], [((k + 0.5) * len) / count, 5.15, 0.2], SCARLET)
      box('solid', m, [0.02, 1.3, 0.02], [THREE.MathUtils.clamp((k * len) / count, 0.05, len - 0.05), 6.75, 0.315], 0x7d868c)
    }
  }
  const panes = 9
  for (let k = 0; k < panes; k++) {
    const own = mall.len / panes
    const [x, door] = [(k + 0.5) * own, k === 5 || k === 7]
    fronts.push({ matrix: mall.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 1.5, 0.12)).multiply(new THREE.Matrix4().makeScale(own - 0.1, 2.9, 1)), width: own - 0.1, panes: 1, kind: k < 4 ? 'furniture' : k < 6 ? 'beauty' : 'food', room: mall.len / 2, shift: 0 })
    box('steel', mall.m, [0.1, 3, 0.16], [k * own, 1.5, 0.16], 0xe2e4e4)
    if (door) for (const at of [-0.45, 0.45]) {
      box('steel', mall.m, [0.07, 2.3, 0.1], [x + at * 2, 1.15, 0.2], 0xf0f0ee)
      box('steel', mall.m, [0.05, 0.9, 0.06], [x + at * 0.3, 1.1, 0.24], 0xc9ccd0)
    }
    if (door) box('steel', mall.m, [1.9, 0.08, 0.1], [x, 2.3, 0.2], 0xf0f0ee)
  }
  const goods = canvas(1024, 512, (g) => ['РУЧНОЙ ИНСТРУМЕНТ', 'ЭЛЕКТРОИНСТРУМЕНТ', 'САНТЕХНИКА', 'ОСВЕЩЕНИЕ', 'БЕНЗОИНСТРУМЕНТ', 'СИЛОВАЯ ТЕХНИКА', 'САДОВЫЙ ИНВЕНТАРЬ', 'КРЕПЁЖ'].forEach((text, i) => {
    const [x, y] = [(i % 4) * 256, Math.floor(i / 4) * 256]
    g.fillStyle = ['#c9d8e2', '#e2dcc4', '#d4e6ee', '#efe6c8', '#cfd4d6', '#e8d2ca', '#d0e2c4', '#dcd8d0'][i]
    g.fillRect(x, y, 256, 256)
    for (let k = 0; k < 9; k++) {
      g.save()
      g.translate(x + 34 + (k % 3) * 92, y + 92 + Math.floor(k / 3) * 58)
      g.rotate((k * 1.7 + i) % 3)
      g.fillStyle = ['#c4271f', '#2b2f33', '#e0901c', '#5c7f9a', '#3f7a4a'][(k * 3 + i) % 5]
      g.fillRect(-30, -5, 60, 10)
      g.fillStyle = '#6b7278'
      g.fillRect(16, -12, 20, 24)
      g.restore()
    }
    g.fillStyle = '#1f5fae'
    g.fillRect(x, y, 256, 42)
    g.strokeStyle = '#e8c21f'
    g.lineWidth = 8
    g.strokeRect(x + 4, y + 4, 248, 248)
    g.fillStyle = '#ffe14a'
    g.textAlign = 'center'
    g.font = '24px "Russo One"'
    g.fillText(text, x + 128, y + 30, 236)
  }))
  board(mall.m, 9.2, 2.7, [4.7, 1.45, 0.2], goods, 0.32)
  board(mall.m, 7.4, 0.95, [4.4, 3.75, 0.4], letters('БАУМАСТЕР', '#ff5a24', 1024, 128), 1.1)
  board(mall.m, 5, 0.34, [4.4, 3.2, 0.36], letters('ДЛЯ ДОМА И РЕМОНТА', '#f4f4f0', 1024, 72), 0.8)
  board(mall.m, 8.4, 1.25, [12.8, 6.75, 0.38], letters('КИРОВСКИЙ', '#f0201c', 1024, 152), 1.3)
  board(mall.m, 2.4, 0.5, [12.6, 3.2, 0.36], signTexture('ОПТИКА', '#e8c21f', '#1f2226', 512, 110), 0.7)
  board(mall.m, 4, 0.55, [17.6, 3.2, 0.36], signTexture('ПРОДУКТЫ', '#c4201c', '#ffffff', 768, 110), 0.7)
  board(side.m, 6.4, 1.1, [side.len * 0.3, 6.75, 0.38], letters('КИРОВСКИЙ', '#f0201c', 1024, 176), 1.3)
  board(side.m, 4.6, 0.6, [side.len * 0.72, 3.2, 0.36], signTexture('АЛЬФА-БАНК', '#e8e9ea', '#e3201c', 768, 100), 0.8)
  light(mall.m, [5, 3.4, 2.5], 30, 12, [1, 0.94, 0.84])
  light(mall.m, [15, 3.4, 2.5], 30, 12, [1, 0.94, 0.84])
  light(side.m, [side.len * 0.7, 3, 2], 18, 10, [1, 0.94, 0.84])
  const DEEP = 4.6
  const drop = Math.min(mall.low(2, DEEP + 1), mall.low(mall.len - 2, DEEP + 1), mall.low(6, DEEP + 2))
  box('solid', mall.m, [mall.len, -drop + 0.3, DEEP], [mall.len / 2, drop / 2 - 0.15, DEEP / 2], 0x9a968f)
  block(mall.m, [mall.len, -drop + 0.3, DEEP], [mall.len / 2, drop / 2 - 0.15, DEEP / 2])
  for (const [from, to] of [[0, 4.2], [9.4, mall.len]]) {
    box('rubble', mall.m, [to - from, -drop + 0.75, 0.42], [(from + to) / 2, (drop + 0.45) / 2 - 0.1, DEEP + 0.1], 0xfff6ea)
    box('solid', mall.m, [to - from + 0.1, 0.1, 0.56], [(from + to) / 2, 0.36, DEEP + 0.1], 0xb6b2aa)
    block(mall.m, [to - from, 1.2, 0.42], [(from + to) / 2, -0.1, DEEP + 0.1])
  }
  const run = stairs(mall.m, mall.low(6.8, DEEP + 1.5), 6.8, DEEP, 5, 0x938d84)
  for (const x of [4.3, 6.8, 9.3]) {
    rod('steel', mall.m, [x, 0.9, DEEP - 0.6], [x, 0.9, DEEP], 0.03, PIPE)
    rod('steel', mall.m, [x, 0.9, DEEP], [x, 0.9 + drop, DEEP + run], 0.03, PIPE)
    for (const [y, z] of [[0, DEEP - 0.6], [0, DEEP], [drop, DEEP + run]]) rod('steel', mall.m, [x, y - 0.1, z], [x, y + 0.9, z], 0.03, PIPE)
  }

  const store = edge(136734543, 1, 1)
  const [front, windows] = [store.len - 0.6, 15]
  for (let k = 0; k < windows; k++) {
    const own = front / windows
    const x = 0.3 + (k + 0.5) * own
    const door = k === 9
    fronts.push({ matrix: store.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, 1.62, 0.14)).multiply(new THREE.Matrix4().makeScale(own - 0.12, 2.5, 1)), width: own - 0.12, panes: 1, kind: 'food', room: front, shift: front / 2 - (k + 0.5) * own })
    box('steel', store.m, [0.14, 2.6, 0.2], [0.3 + k * own, 1.62, 0.18], 0x8a9096)
    if (!door) for (const [y, tall, color] of [[0.62, 0.2, 0x2f9a35], [0.45, 0.07, 0xd8201f], [0.8, 0.05, 0xd8201f]]) box('solid', store.m, [own - 0.14, tall, 0.02], [x, y, 0.16], color)
    if (door) {
      for (const at of [-1, -0.03, 0.03, 1]) box('steel', store.m, [0.09, 2.35, 0.08], [x + at * 0.85, 1.2, 0.22], 0xf0f0ee)
      box('steel', store.m, [1.8, 0.1, 0.08], [x, 2.35, 0.22], 0xf0f0ee)
      box('solid', store.m, [own, 0.35, 0.06], [x, 0.17, 0.17], 0x8a9096)
      box('solid', store.m, [3.6, 0.5, 1.5], [x, -0.23, 0.9], 0x9a968f)
      block(store.m, [3.6, 0.5, 1.5], [x, -0.23, 0.9])
    }
  }
  box('steel', store.m, [0.14, 2.6, 0.2], [store.len - 0.3, 1.62, 0.18], 0x8a9096)
  box('solid', store.m, [store.len, 0.36, 0.24], [store.len / 2, 0.18, 0.12], 0x8a8d92)
  box('ribbed', store.m, [store.len + 0.5, 1.05, 0.6], [store.len / 2, 3.42, 0.32], 0xe9ebec)
  for (let at = 0.1; at < store.len; at += 0.32) box('solid', store.m, [0.09, 1.05, 0.05], [at, 3.42, 0.64], 0xdde0e2)
  for (let at = 4; at < store.len; at += 11) light(store.m, [at, 2.6, 1.6], 24, 12, [0.94, 1, 0.92])

  const annex = edge(56671093, 0, 5)
  const drops = annex.low(6, 2)
  box('ribbed', annex.m, [10.6, 3 - drops, 2.8], [5.6, (3 + drops) / 2 - 0.2, 1.4], 0x3a2418)
  for (let k = 0; k < 6; k++) box('ribbed', annex.m, [0.9, 2.9 - drops, 2.86], [0.95 + k * 1.86, (3 + drops) / 2 - 0.2, 1.42], 0xe0b81c)
  box('ribbed', annex.m, [11.2, 0.07, 3.4], [5.6, 3.05, 1.5], 0xb9bec2, new THREE.Euler(0.12, 0, 0))
  block(annex.m, [10.6, 3 - drops, 2.8], [5.6, (3 + drops) / 2 - 0.2, 1.4])

  const school = edge(56659397, 7, 4)
  const wing = edge(56659377, 8, 4)
  const flank = edge(56659377, 5, 4)
  const own = school.len / 21
  const TERRACOTTA = 0x9c5a38
  for (let pair = 0; pair < 10; pair++) {
    const x = own * (0.5 + pair * 2 + 1)
    if (pair === 4) {
      box('solid', school.m, [1.5, 13.4, 0.16], [x, 6.7, 0.1], 0x777d83)
      box('solid', school.m, [4.4, 0.24, 2], [x, 3.1, 1], 0xc9c6be)
      doorway(school, x, 0.2, 1.8, 0x3f4750)
      stairs(school.m, school.low(x, 2.5), x, 0.2, 4, 0x938d84)
      continue
    }
    box('solid', school.m, [own * 2 - 0.9, 0.86, 0.09], [x, 0.4, 0.05], 0xf1f1ee)
    for (let f = 0; f < 3; f++) {
      box('ribbed', school.m, [own * 2 - 0.9, 1.52, 0.09], [x, f * 3.4 + 3.6, 0.05], pair === 0 || (pair * 3 + f) % 8 === 5 ? 0xf1f1ee : TERRACOTTA)
      box('ribbed', school.m, [1.2, 1.76, 0.09], [x, f * 3.4 + 1.84, 0.05], f === 1 ? [0x3fa83a, 0xe8b81c, 0xe8b81c, 0x2f8fc4, 0, 0xd8388c, 0x2f8fc4, 0x3fa83a, 0xe8b81c, 0xd8388c][pair] : TERRACOTTA)
    }
  }
  for (const [e, high] of [[school, 14], [wing, 14], [flank, 14]] as const) {
    const count = Math.round(e.len / 2.45)
    for (let k = 0; k <= count; k++) {
      const x = (k * e.len) / count
      for (const z of [0.55, 1.5]) box('steel', e.m, [0.055, high + 0.9 - e.low(x, z), 0.055], [x, (high + 0.9 + e.low(x, z)) / 2, z], PIPE)
      for (let y = 1.9; y < high; y += 2) box('steel', e.m, [0.045, 0.045, 1.15], [x, y, 1], PIPE)
      if (k < count && k % 4 === 1) rod('steel', e.m, [x, 0.2, 1.56], [x + e.len / count, high * 0.5, 1.56], 0.024, 0xa9733f, 4)
    }
    for (let y = 1.9; y < high; y += 2) {
      for (const [z, up] of [[0.55, 0], [1.5, 0], [1.5, 0.55], [1.5, 1.05]]) box('steel', e.m, [e.len + 0.6, 0.045, 0.045], [e.len / 2, y + up, z], up ? 0xa9733f : PIPE)
      const [from, to] = Math.round(y) % 4 === 2 ? [0, e.len] : [e.len * 0.08, e.len * 0.9]
      box('solid', e.m, [to - from, 0.05, 0.86], [(from + to) / 2, y + 0.05, 1.03], WOOD)
      box('solid', e.m, [to - from, 0.18, 0.04], [(from + to) / 2, y + 0.16, 1.47], WOOD)
    }
  }
  for (const [e, from, to, z, roofed] of [[school, -2, school.len + 4, 4.2, true], [wing, -7, wing.len + 6, 7, false], [flank, -7, flank.len + 2, 6, false]] as const) {
    const count = Math.round((to - from) / 2.4)
    for (let k = 0; k < count; k++) {
      const [wide, x] = [(to - from) / count, from + ((k + 0.5) * (to - from)) / count]
      const low = e.low(x, z)
      const at = new THREE.Vector3(x, 0, z).applyMatrix4(e.m)
      if (roads.some((r) => gap(at.x, at.z, r) < (r.foot ? 0 : r.half + 0.8))) continue
      box('ribbed', e.m, [wide + 0.04, 2.15, 0.05], [x, low + 1.1, z], k % 7 === 3 ? 0x9aa2a6 : 0xb4bbbe)
      box('solid', e.m, [0.12, 2.5, 0.12], [x - wide / 2, low + 1.15, z - 0.1], WOOD)
      block(e.m, [wide, 2.2, 0.14], [x, low + 1.1, z])
      if (!roofed) continue
      box('solid', e.m, [0.13, 2.7, 0.13], [x - wide / 2, low + 1.3, z + 1.7], WOOD)
      box('solid', e.m, [wide + 0.05, 0.16, 0.07], [x, low + 2.45, z + 1.7], WOOD)
      box('solid', e.m, [0.08, 0.14, 2.2], [x - wide / 2, low + 2.58, z + 0.85], WOOD, new THREE.Euler(0.08, 0, 0))
      box('ribbed', e.m, [wide + 0.08, 0.05, 2.5], [x, low + 2.7, z + 0.85], 0x6f6357, new THREE.Euler(0.08, 0, 0))
      block(e.m, [0.14, 2.6, 0.14], [x - wide / 2, low + 1.3, z + 1.7])
    }
  }
  const rules = signTexture('СТРОИТЕЛЬСТВО · ШКОЛА №44', '#f0efe8', '#1d4f9c', 1024, 128, 'Oswald')
  board(school.m, 3.6, 0.5, [school.len * 0.44, school.low(school.len * 0.44, 4.2) + 1.7, 4.26], rules, 0.2)
  for (const x of [8, 26, 44, 62]) light(school.m, [x, 2.4, 5.2], 13, 10, [1, 0.86, 0.6])

  const yardFence = (a: number[], b: number[], color: number, gate = false) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const count = Math.max(1, Math.round(len / 2.4))
    for (let k = 0; k < count; k++) {
      const [x, z] = [0, 1].map((n) => a[n] + ((b[n] - a[n]) * (k + 0.5)) / count)
      const m = place(x, z, Math.atan2(-(b[1] - a[1]), b[0] - a[0]))
      box('ribbed', m, [len / count, 2, 0.06], [0, 1.05, 0], color)
      box('steel', m, [len / count + 0.02, 0.07, 0.1], [0, 2.07, 0], new THREE.Color(color).multiplyScalar(0.7).getHex())
      box('steel', m, [0.08, 2.15, 0.08], [-len / count / 2, 1.05, -0.05], GRAPHITE)
      if (gate) box('steel', m, [0.05, 1.9, 0.09], [0, 1.02, 0], new THREE.Color(color).multiplyScalar(0.6).getHex())
      block(m, [len / count, 2, 0.12], [0, 1, 0])
    }
  }
  const [BROWN, BLUE] = [0x3b241d, 0x1c2f8c]
  yardFence([995.6, 895.5], [996.6, 902], BROWN)
  yardFence([996.6, 916.4], [997.6, 926.6], BROWN)
  yardFence([998.4, 935.2], [1002.4, 940.8], BLUE, true)
  yardFence([1002.5, 941.2], [1004.4, 944.8], BROWN)
  yardFence([1004.6, 945.4], [1004.8, 962.6], BROWN)
  yardFence([1004.8, 963.2], [1006.8, 982.6], BLUE)
  yardFence([1007, 996], [1008.6, 1003], BROWN)
  const gas = [[997.6, 893], [998.4, 916], [1000.2, 934], [1005.8, 945], [1006.6, 963], [1008.8, 984], [1010.6, 1002]].map(([x, z], i) => [x, height(x, z) + (i % 3 === 2 ? 4.1 : 3.3), z])
  const flat = new THREE.Matrix4()
  gas.forEach((b, i) => {
    rod('steel', flat, [b[0], b[1] - (i % 3 === 2 ? 4.4 : 3.6), b[2]], b, 0.05, PIPE)
    if (!i) return
    const a = gas[i - 1]
    rod('steel', flat, a, b, 0.055, 0xe0b01c, 8)
    const [x, y, z] = a.map((v, n) => (v + b[n]) / 2)
    rod('steel', flat, [x, height(x, z) - 0.3, z], [x, y, z], 0.045, PIPE)
  })

  for (const [id, i, count, along, y] of [[56658697, 1, 9, 0.71, 3.1], [56671093, 4, 5, 0.41, 3.5], [56670411, 9, 2, 0.99, 3.9], [56670455, 7, 2, 0.095, 3.8]]) {
    const e = edge(id, i, count)
    box('steel', e.m, [0.05, 0.05, 0.7], [e.len * along, y, 0.35], GRAPHITE)
    for (const size of [[0.1, 0.72, 0.24], [0.1, 0.24, 0.72]]) box('glow', e.m, size, [e.len * along, y, 0.95], 0x2fe05a)
  }

  const plates = canvas(1024, 1728, (g) => PLATES.forEach(([, , no], k) => {
    const [x, y] = [(k % 2) * 512, Math.floor(k / 2) * 96]
    g.fillStyle = '#f2f4f5'
    g.fillRect(x, y, 512, 96)
    g.fillStyle = '#1f55a4'
    g.fillRect(x + 5, y + 5, 502, 86)
    g.fillStyle = '#ffffff'
    g.fillRect(x + 384, y + 10, 118, 76)
    g.font = '600 50px Oswald'
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText('ИНЖЕНЕРНАЯ', x + 24, y + 52, 344)
    g.fillStyle = '#1f55a4'
    g.textAlign = 'center'
    g.font = '600 62px Oswald'
    g.fillText(no, x + 443, y + 52, 106)
  }))
  const named = mergeGeometries(PLATES.map(([id, i], k) => {
    const e = edge(id, i, 2, [52244935, 52244707].includes(id) ? 0.8 : 0)
    const g = new THREE.PlaneGeometry(1.6, 0.3).translate(e.len > 12 ? 1.15 : e.len / 2, e.len > 60 || [56671093, 56670376].includes(id) ? 3.62 : 2.98, 0.1).applyMatrix4(e.m)
    const uv = g.getAttribute('uv')
    for (let v = 0; v < 4; v++) uv.setXY(v, ((k % 2) + uv.getX(v)) / 2, 1 - (Math.floor(k / 2) + 1 - uv.getY(v)) / 18)
    return g
  }))
  scene.add(new THREE.Mesh(named, new THREE.MeshStandardMaterial({ map: plates, emissiveMap: plates, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.5 })))

  const iron = { map: photo('corrugated_iron_02', 'diff'), normalMap: photo('corrugated_iron_02', 'nor') }
  const looks: Record<Kind, THREE.Material> = {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }),
    steel,
    ribbed: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2, normalMap: iron.normalMap }),
    rubble: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: photo('concrete_wall_008', 'diff'), normalMap: photo('concrete_wall_008', 'nor') }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.1 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  }
  ;(looks.glass as THREE.MeshStandardMaterial).defines!.CLEAN = ''
  for (const { kind, list } of soup.values()) {
    if (kind !== 'ribbed' && kind !== 'rubble') for (const g of list) g.deleteAttribute('uv')
    const mesh = new THREE.Mesh(mergeGeometries(list), looks[kind])
    mesh.castShadow = kind !== 'glow'
    mesh.receiveShadow = true
    mesh.geometry.computeBoundingSphere()
    Object.assign(mesh, { boundingSphere: mesh.geometry.boundingSphere })
    mesh.userData.reach = 420
    scene.add(mesh)
  }
}
