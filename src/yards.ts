import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import type { createGround } from './ground'
import { lamps } from './lamps'
import { scatter } from './props'
import { height, slope, within } from './terrain'

const [RED, BLUE, YELLOW, GREEN, WOOD, STEEL, WHITE] = [0xb32a24, 0x2456a0, 0xd9a21e, 0x2f7d46, 0x7a5a3c, 0x6d7378, 0xd8dadb]
const UP = new THREE.Vector3(0, 1, 0)

const paint = (geometry: THREE.BufferGeometry, color: number) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const c = new THREE.Color(color)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, tilt = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), color)
const tube = (from: number[], to: number[], radius: number, color: number) => {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())
  const at = a.clone().add(b).multiplyScalar(0.5)
  return paint(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 8).applyQuaternion(turn).translate(at.x, at.y, at.z), color)
}

export function createYards(scene: THREE.Scene, world: RAPIER.World, ground: ReturnType<typeof createGround>) {
  const slide = mergeGeometries([
    ...[-0.5, 0.5].flatMap((x) => [tube([x, 0, -0.5], [x, 2.9, -0.5], 0.05, BLUE), tube([x, 0, 0.5], [x, 2.9, 0.5], 0.05, BLUE), box(0.06, 0.3, 3.3, x * 0.7, 1, 2, RED, 0.58), tube([x, 1.6, -0.5], [x * 1.1, 0, -1.9], 0.035, YELLOW)]),
    box(1.1, 0.07, 1.1, 0, 1.7, 0, WOOD), box(0.66, 0.04, 3.3, 0, 0.9, 2, STEEL, 0.58),
    ...[0, 1, 2, 3, 4].map((i) => tube([-0.5, 0.3 + i * 0.3, -1.65 + i * 0.26], [0.5, 0.3 + i * 0.3, -1.65 + i * 0.26], 0.03, YELLOW)),
    box(1.4, 0.05, 0.85, 0, 3.15, -0.36, RED, -0.62), box(1.4, 0.05, 0.85, 0, 3.15, 0.36, RED, 0.62),
    box(0.05, 0.5, 1, -0.52, 2.1, 0, GREEN), box(0.05, 0.5, 1, 0.52, 2.1, 0, GREEN),
  ])
  const swing = mergeGeometries([
    ...[-1.6, 1.6].flatMap((x) => [tube([x, 0, -0.9], [x, 2.4, 0], 0.045, RED), tube([x, 0, 0.9], [x, 2.4, 0], 0.045, RED)]),
    tube([-1.7, 2.4, 0], [1.7, 2.4, 0], 0.045, YELLOW),
    ...[-0.8, 0.8].flatMap((x) => [tube([x - 0.24, 2.4, 0], [x - 0.24, 0.52, 0.12], 0.014, STEEL), tube([x + 0.24, 2.4, 0], [x + 0.24, 0.52, 0.12], 0.014, STEEL), box(0.56, 0.05, 0.28, x, 0.5, 0.12, WOOD)]),
  ])
  const sandbox = mergeGeometries([
    ...[-1.3, 1.3].flatMap((k) => [box(2.8, 0.34, 0.12, 0, 0.17, k, YELLOW), box(0.12, 0.34, 2.8, k, 0.17, 0, GREEN), box(2.9, 0.05, 0.3, 0, 0.36, k, WOOD)]),
    tube([0, 0, 0], [0, 2, 0], 0.07, WHITE), paint(new THREE.ConeGeometry(1.25, 0.6, 14).translate(0, 2.2, 0), RED),
    ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.5, 1).translate(Math.cos(i * 1.26) * 0.7, 2.27, Math.sin(i * 1.26) * 0.7), WHITE)),
  ])
  const arch = mergeGeometries([
    ...[-0.6, 0.6].map((x, k) => paint(new THREE.TorusGeometry(1.5, 0.045, 7, 22, Math.PI).rotateY(Math.PI / 2).translate(x, 0, 0), k ? BLUE : RED)),
    ...Array.from({ length: 9 }, (_, i) => (i + 1) * 0.314).map((a, i) => tube([-0.6, Math.sin(a) * 1.5, Math.cos(a) * 1.5], [0.6, Math.sin(a) * 1.5, Math.cos(a) * 1.5], 0.03, [YELLOW, GREEN, RED][i % 3])),
  ])
  const carousel = mergeGeometries([
    paint(new THREE.CylinderGeometry(1.05, 1.05, 0.07, 20).translate(0, 0.32, 0), BLUE), tube([0, 0, 0], [0, 1, 0], 0.07, STEEL),
    paint(new THREE.TorusGeometry(0.95, 0.028, 6, 24).rotateX(Math.PI / 2).translate(0, 0.98, 0), YELLOW),
    ...[0, 1, 2, 3, 4, 5].map((i) => tube([Math.cos(i * 1.047) * 0.95, 0.32, Math.sin(i * 1.047) * 0.95], [Math.cos(i * 1.047) * 0.95, 0.98, Math.sin(i * 1.047) * 0.95], 0.025, RED)),
  ])
  const seat = mergeGeometries([...[-0.7, 0.7].map((x) => box(0.08, 0.45, 0.4, x, 0.22, 0, STEEL)), ...[-0.13, 0, 0.13].map((z) => box(1.8, 0.04, 0.1, 0, 0.47, z, WOOD)), box(1.8, 0.1, 0.04, 0, 0.75, -0.25, WOOD, -0.2), box(1.8, 0.1, 0.04, 0, 0.92, -0.28, WOOD, -0.2)])
  const rail = mergeGeometries([...[0, 1, 2, 3, 4, 5, 6].map((i) => box(0.09, 0.62, 0.03, -0.87 + i * 0.29, 0.4, 0, [YELLOW, GREEN, BLUE, RED][i % 4])), box(2, 0.05, 0.04, 0, 0.24, -0.03, STEEL), box(2, 0.05, 0.04, 0, 0.6, -0.03, STEEL), tube([-1, 0, 0], [-1, 0.75, 0], 0.03, STEEL)])
  const hoarding = mergeGeometries([box(2.02, 0.95, 0.05, 0, 0.72, 0, WHITE), box(2.02, 0.25, 0.06, 0, 0.13, 0, BLUE), box(2.02, 0.07, 0.09, 0, 1.22, 0, RED), box(0.08, 1.2, 0.12, -1, 0.6, -0.08, STEEL)])
  const goal = mergeGeometries([tube([-0.9, 0, 0], [-0.9, 1.2, 0], 0.04, RED), tube([0.9, 0, 0], [0.9, 1.2, 0], 0.04, RED), tube([-0.9, 1.2, 0], [0.9, 1.2, 0], 0.04, RED), tube([-0.9, 1.2, 0], [-0.9, 0, -0.9], 0.025, WHITE), tube([0.9, 1.2, 0], [0.9, 0, -0.9], 0.025, WHITE), tube([-0.9, 0.03, -0.9], [0.9, 0.03, -0.9], 0.025, WHITE)])
  const mast = mergeGeometries([paint(new THREE.CylinderGeometry(0.05, 0.08, 6.4, 8).translate(0, 3.2, 0), STEEL), box(0.7, 0.05, 0.05, 0, 6.35, 0.05, STEEL), box(0.34, 0.24, 0.12, -0.22, 6.45, 0.14, 0x202326, 0.6), box(0.34, 0.24, 0.12, 0.22, 6.45, 0.14, 0x202326, 0.6)])

  const spots: Record<string, THREE.Matrix4[]> = { slide: [], swing: [], sandbox: [], arch: [], carousel: [], seat: [], rail: [], hoarding: [], goal: [], mast: [] }
  const put = (kind: string, x: number, z: number, face: number, half?: [number, number, number]) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, face)
    spots[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.03, z), turn, new THREE.Vector3(1, 1, 1)))
    if (half) world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x, height(x, z) + half[1], z).setRotation(turn))
  }
  const inside = (pts: number[][], x: number, z: number) => pts.slice(1).reduce((odd, b, i) => (b[1] > z !== pts[i][1] > z && x < ((pts[i][0] - b[0]) * (z - b[1])) / (pts[i][1] - b[1]) + b[0] ? !odd : odd), false)

  for (const { kind, pts } of map.areas) {
    if (kind === 'parking' || !pts.every((p) => within(p[0], p[1], 12))) continue
    const edges = pts.slice(1).map((b, i) => ({ a: pts[i], b, len: Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]) }))
    const spin = Math.sign(edges.reduce((sum, { a, b }) => sum + a[0] * b[1] - b[0] * a[1], 0))
    const long = [...edges].sort((p, q) => q.len - p.len)[0]
    const face = Math.atan2(long.b[0] - long.a[0], long.b[1] - long.a[1])
    const [cx, cz] = [0, 1].map((k) => pts.slice(1).reduce((sum, p) => sum + p[k], 0) / (pts.length - 1))
    for (const { a, b, len } of edges) {
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const count = Math.max(1, Math.round(len / 2))
      for (let k = 0; k < count; k++) {
        const s = ((k + 0.5) / count) * len
        const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
        if (ground.at(x, z) & 1 || (len > 9 && k === count >> 1)) continue
        const turn = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-d[1] * spin, d[0] * spin)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope(x, z, d[0] * spin, d[1] * spin)))
        spots[kind === 'pitch' ? 'hoarding' : 'rail'].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.03, z), turn, new THREE.Vector3(len / count / 2, 1, 1)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(len / count / 2, kind === 'pitch' ? 0.62 : 0.4, 0.05).setTranslation(x, height(x, z) + (kind === 'pitch' ? 0.62 : 0.4), z).setRotation(turn))
      }
    }
    for (const p of kind === 'pitch' ? pts.slice(1) : [[cx + (long.a[0] - cx) * 0.8, cz + (long.a[1] - cz) * 0.8]]) {
      const [x, z] = [cx + (p[0] - cx) * 1.05, cz + (p[1] - cz) * 1.05]
      if (ground.at(x, z) & 1) continue
      const aim = Math.atan2(cx - x, cz - z)
      put('mast', x, z, aim, [0.08, 3.2, 0.08])
      lamps.push({ at: new THREE.Vector3(x + Math.sin(aim) * 0.6, height(x, z) + 6.3, z + Math.cos(aim) * 0.6), power: kind === 'pitch' ? 110 : 95, reach: 19, tone: kind === 'pitch' ? [0.86, 0.94, 1] : [1, 0.78, 0.5] })
    }
    if (kind === 'pitch') {
      const half = edges.reduce((best, { a, b }) => Math.max(best, Math.abs(((a[0] + b[0]) / 2 - cx) * Math.sin(face) + ((a[1] + b[1]) / 2 - cz) * Math.cos(face))), 0) - 2
      for (const side of [-1, 1]) put('goal', cx + Math.sin(face) * half * side, cz + Math.cos(face) * half * side, face + (side > 0 ? Math.PI : 0), [0.9, 0.6, 0.06])
      continue
    }
    const things: [string, [number, number, number]][] = [['slide', [0.6, 1.4, 1.6]], ['swing', [1.7, 1.2, 0.3]], ['sandbox', [1.4, 0.2, 1.4]], ['arch', [0.6, 0.7, 1.4]], ['carousel', [1, 0.5, 1]], ['seat', [0.9, 0.45, 0.3]], ['seat', [0.9, 0.45, 0.3]]]
    const taken: number[][] = []
    for (let gz = -24; gz <= 24 && things.length; gz += 5.2) for (let gx = -24; gx <= 24 && things.length; gx += 5.2) {
      const [x, z] = [cx + gx * Math.cos(face) + gz * Math.sin(face), cz - gx * Math.sin(face) + gz * Math.cos(face)]
      if (![[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]].every(([dx, dz]) => inside(pts, x + dx, z + dz)) || ground.at(x, z) & 3 || taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < 5)) continue
      const [thing, size] = things.shift()!
      taken.push([x, z])
      put(thing, x, z, face + (taken.length % 2) * (Math.PI / 2), size)
    }
  }
  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
  for (const [kind, geometry] of Object.entries({ slide, swing, sandbox, arch, carousel, seat, rail, hoarding, goal, mast })) scatter(scene, geometry, enamel, spots[kind], true, 170)
  scatter(scene, mergeGeometries([-0.22, 0.22].map((x) => new THREE.BoxGeometry(0.28, 0.18, 0.02).rotateX(0.6).translate(x, 6.41, 0.2))), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xfff0d8, emissiveIntensity: 9 }), spots.mast, false, 500)
}
