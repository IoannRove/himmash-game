import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import map from './map.json'
import trees from './trees.json'
import plan from './courtyards.json'
import type { createGround } from './ground'
import { entrances } from './buildings'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { scatter } from './props'
import { height, slope, within } from './terrain'

const UP = new THREE.Vector3(0, 1, 0)
const [IRON, STEEL, WOOD, PLANK, SNOW, GREEN, BLUE, RED, YELLOW, RUBBER, ZINC] = [0x23272b, 0x747b80, 0x6e4a2c, 0x7d6650, 0xc9cdd6, 0x3b6b4c, 0x3a6488, 0x9a3a30, 0xc99a22, 0x17181a, 0x8b9197]

const gone = new Set(plan.cleared)
trees.splice(0, trees.length, ...trees.filter((_, i) => !gone.has(i)))
for (const [width, pts] of plan.paths as [number, number[][]][]) map.roads.push({ name: '', kind: 'footway', width, oneway: false, pts })
for (const pts of plan.playgrounds) map.areas.push({ kind: 'playground', pts })
map.buildings.find((b) => b.id === 406943442)!.pts = plan.home

const paint = (geometry: THREE.BufferGeometry, color: number) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const c = new THREE.Color(color)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, tilt = 0, spin = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(tilt).rotateY(spin).translate(x, y, z), color)
const tube = (from: number[], to: number[], radius: number, color: number, sides = 6) => {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  return paint(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color)
}
const field = (nx: number, nz: number, at: (u: number, v: number) => [number, number, number], color: number) => {
  const [spots, faces]: number[][] = [[], []]
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    spots.push(...at(i / nx, j / nz))
    if (i < nx && j < nz) faces.push(i * (nz + 1) + j, i * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j, (i + 1) * (nz + 1) + j, i * (nz + 1) + j + 1, (i + 1) * (nz + 1) + j + 1)
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((spots.length / 3) * 2), 2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return paint(g, color)
}
const cloth = (w: number, h: number, x: number, y: number, z: number, color: number, sway: number) => {
  const g = new THREE.BoxGeometry(w, h, 0.02, 8, 3, 1)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 9 + sway) * 0.05 * (0.5 - p.getY(i) / h))
  g.computeVertexNormals()
  return paint(g.translate(x, y - h / 2, z), color)
}

const drift = (wide: number, tall: number, long: number, wild: number) => field(14, 18, (u, v) => {
  const [far, a] = [u, v * Math.PI * 2]
  const [x, z] = [Math.cos(a) * far, Math.sin(a) * far]
  const lumpy = 1 + 0.2 * Math.sin(x * 5 + z * 3 + wild) + 0.13 * Math.sin(z * 11 - x * 7 + wild) + (v < 1 ? 0.06 * Math.sin(x * 23 + z * 19) : 0.06 * Math.sin(far * 23))
  return [x * wide, (0.5 + 0.5 * Math.cos(far * Math.PI)) ** 0.8 * tall * lumpy - 0.05, z * long]
}, SNOW)

const buried = (color: number) => {
  const roof = (v: number) => THREE.MathUtils.lerp(0.98, 1.5, THREE.MathUtils.smoothstep(v, 0.24, 0.4) * (1 - THREE.MathUtils.smoothstep(v, 0.76, 0.92)))
  const cabin = new THREE.Shape([[-1.25, 0.88], [-0.62, 1.42], [0.86, 1.42], [1.62, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)))
  return mergeGeometries([
    paint(new THREE.BoxGeometry(1.7, 0.5, 4.3, 1, 1, 1).translate(0, 0.62, 0), color), box(1.74, 0.16, 4.36, 0, 0.42, 0, 0x1b1d20),
    paint(new THREE.ExtrudeGeometry(cabin, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -0.75).rotateY(-Math.PI / 2), 0x14181d),
    ...[-0.75, 0.76].flatMap((x) => [box(0.02, 0.5, 0.08, x, 1.15, 0.12, color), box(0.02, 0.06, 1.6, x, 1.41, 0.1, color)]),
    ...[-1, 1].flatMap((x) => [-1.35, 1.35].map((z) => paint(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12).rotateZ(Math.PI / 2).translate(x * 0.77, 0.3, z), RUBBER))),
    ...[-0.6, 0.6].flatMap((x) => [box(0.34, 0.14, 0.04, x, 0.72, -2.16, 0xb9c0c4), box(0.3, 0.14, 0.04, x, 0.74, 2.16, 0x6a1712)]), box(0.5, 0.11, 0.03, 0, 0.5, 2.18, 0xc9ccd0),
    field(12, 26, (u, v) => {
      const [x, z] = [(u - 0.5) * 2, (v - 0.5) * 2]
      const top = roof(v)
      const rim = Math.max(Math.abs(x) ** 5, Math.abs(z) ** 9)
      const narrow = THREE.MathUtils.lerp(0.87, 0.77, (top - 0.98) / 0.52)
      return [x * narrow, top - 0.1 + 0.24 * Math.sqrt(Math.max(0, 1 - rim)) + 0.02 * Math.sin(x * 7 + z * 9) * (1 - rim), z * 2.17]
    }, SNOW),
    ...[-1, 1].map((x) => drift(0.55, 0.34, 2.5, x).translate(x * 1.02, 0, 0)),
  ])
}

const things = () => {
  const bar = (x: number, tall: number) => [tube([x, 0, 0], [x, tall, 0], 0.045, GREEN), tube([x, tall, -0.55], [x, tall, 0.55], 0.03, GREEN)]
  const wires = [-0.45, 0, 0.45].map((z) => tube([-2.6, 1.97, z], [2.6, 1.97, z], 0.006, STEEL, 3))
  const rack = mergeGeometries([...bar(-2.6, 2), ...bar(2.6, 2), ...wires, cloth(1.5, 1.1, -1.5, 1.97, -0.45, 0xb9b4aa, 1), cloth(0.5, 0.85, -0.2, 1.97, -0.45, 0x8a3b34, 2), cloth(0.5, 0.85, 0.45, 1.97, -0.45, 0x4d6a80, 3), cloth(0.44, 0.95, 1.7, 1.97, 0, 0x2f3f57, 4), cloth(1.3, 1, -1.1, 1.97, 0.45, 0xa9b2a6, 5), cloth(0.6, 0.7, 0.9, 1.97, 0.45, 0xa08a4c, 6)])
  const carpet = mergeGeometries([
    ...[-1.6, 1.6].flatMap((x) => [tube([x, 0, 0], [x, 1.75, 0], 0.045, BLUE), tube([x, 1.2, 0], [x * 0.78, 1.75, 0], 0.03, BLUE)]), tube([-1.7, 1.75, 0], [1.7, 1.75, 0], 0.045, BLUE), tube([-1.6, 1.25, 0.4], [1.6, 1.25, 0.4], 0.035, BLUE),
    ...[-1.6, 1.6].map((x) => tube([x, 1.25, 0], [x, 1.25, 0.4], 0.03, BLUE)),
    ...[0.055, -0.055].flatMap((z) => [cloth(1.9, 1.15, 0.2, 1.8, z, 0x5d1a1c, 1), cloth(1.5, 0.8, 0.2, 1.63, z * 1.35, 0x86543a, 1), cloth(0.9, 0.42, 0.2, 1.45, z * 1.7, 0x3a2030, 1)]),
  ])
  const shed = (color: number) => mergeGeometries([
    box(3.36, 0.7, 2.96, 0, -0.2, 0, 0x55534f), box(3.36, 2.1, 2.9, 0, 1.15, 0, color), ...Array.from({ length: 16 }, (_, i) => box(0.19, 2.1, 0.03, -1.58 + i * 0.211, 1.15, 1.46, new THREE.Color(color).multiplyScalar(0.8 + ((i * 7) % 5) * 0.08).getHex())),
    box(1.1, 1.85, 0.06, 0.4, 1.08, 1.5, 0x4d3a2a), ...[0.5, 1.6].map((y) => box(1.1, 0.1, 0.03, 0.4, y, 1.54, 0x3a2b20)), box(0.1, 0.13, 0.05, 0.86, 1.1, 1.56, 0xa8a49c),
    box(3.5, 0.08, 3.5, 0, 2.38, 0.05, 0x3f3b38, 0.1), box(3.46, 0.2, 3.42, 0, 2.5, 0.05, SNOW, 0.1),
  ])
  const hood = new THREE.Shape([[-1.52, 0], [-1.52, 1.55], ...Array.from({ length: 9 }, (_, i) => [-Math.cos((i / 8) * Math.PI) * 1.52, 1.55 + Math.sin((i / 8) * Math.PI) * 0.62]), [1.52, 0]].map(([x, y]) => new THREE.Vector2(x, y)))
  const shell = (color: number) => mergeGeometries([
    paint(new THREE.ExtrudeGeometry(hood, { depth: 5.4, bevelEnabled: false }).translate(0, -0.1, -2.7), color),
    ...Array.from({ length: 11 }, (_, i) => box(2.8, 0.03, 0.05, 0, 0.18 + i * 0.16, 2.71, new THREE.Color(color).multiplyScalar(0.62).getHex())),
    ...[-2, -0.7, 0.7, 2].flatMap((z) => [-1, 1].map((x) => box(0.05, 1.6, 0.1, x * 1.53, 0.8, z, new THREE.Color(color).multiplyScalar(0.7).getHex()))),
    box(0.3, 0.1, 0.06, 0, 1.0, 2.76, ZINC), box(0.12, 0.12, 0.06, 0, 0.2, 2.76, YELLOW),
    field(8, 10, (u, v) => [-Math.cos(u * Math.PI) * 1.42, 1.5 + Math.sin(u * Math.PI) * 0.82, (v - 0.5) * 5.3], SNOW),
  ])
  const brick = (tone: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 3, 2, 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i)
      v.multiplyScalar(1 - 0.17 * Math.max(0, v.length() - 0.55))
      p.setXYZ(i, v.x * 0.86, v.y * 0.4, v.z * 0.52)
    }
    g.computeVertexNormals()
    return paint(g, tone)
  }
  const blocks: THREE.BufferGeometry[] = []
  for (let row = 0; row < 4; row++) for (let i = 0; i < 22; i++) {
    const a = ((i + (row % 2) * 0.5) / 22) * Math.PI * 2
    if (Math.abs(a - Math.PI / 2) < 0.42 || (row === 3 && i % 2)) continue
    const wild = Math.sin(i * 12.9 + row * 78.2)
    blocks.push(brick(new THREE.Color(SNOW).multiplyScalar(0.92 + wild * 0.08).getHex()).rotateX(wild * 0.06).rotateY(-a + Math.PI / 2 + wild * 0.09).translate(Math.cos(a) * 2.7, 0.08 + row * 0.33, Math.sin(a) * 2))
  }
  const fort = mergeGeometries([...blocks, tube([-1.9, 0.2, -1.1], [-1.9, 2.7, -1.1], 0.025, WOOD), cloth(0.7, 0.42, -1.54, 2.68, -1.1, 0xa8261e, 1), ...Array.from({ length: 9 }, (_, i) => paint(new THREE.IcosahedronGeometry(0.1, 1).translate(0.9 + (i % 3) * 0.19, i < 6 ? 0.1 : 0.27, -0.9 + Math.floor(i / 3) * 0.18 - (i > 5 ? 0.25 : 0)), SNOW))])
  const hill = (u: number, v: number): [number, number, number] => {
    const [x, z] = [(u - 0.5) * 6.2, (v - 0.5) * 8.6]
    const along = z < -1.9 ? THREE.MathUtils.smoothstep(z, -4.2, -2.1) : 1 - THREE.MathUtils.smoothstep(z, -0.9, 4.2)
    const side = 1 - THREE.MathUtils.smoothstep(Math.abs(x) + Math.sin(z * 2.1) * 0.15, 0.85, 3)
    const groove = z > -1 ? 0.16 * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 0.45, 0.72)) : 0
    return [x, Math.max(0, 2.05 * along * side * (1 + 0.05 * Math.sin(x * 5 + z * 3))) - groove * along - 0.06, z]
  }
  const mound = mergeGeometries([
    field(24, 32, (u, v) => hill(u, v), SNOW),
    field(4, 24, (u, v) => { const [, y, z] = hill(0.5, 0.385 + v * 0.6); return [(u - 0.5) * 0.95, y + 0.035 + Math.abs(u - 0.5) * 0.12, z] }, 0x7f9db4),
    ...Array.from({ length: 8 }, (_, i) => box(1.1, 0.07, 0.3, 0, 0.2 + i * 0.25, -4.1 + i * 0.27, PLANK)), ...[-0.62, 0.62].flatMap((x) => [tube([x, 0.1, -4.1], [x, 0.95, -4.1], 0.04, WOOD), tube([x, 1.8, -2.1], [x, 2.9, -2.1], 0.04, WOOD), tube([x, 0.95, -4.1], [x, 2.9, -2.1], 0.035, WOOD), tube([x, 2.9, -2.1], [x, 2.75, -1.1], 0.035, WOOD), tube([x, 1.8, -1.1], [x, 2.75, -1.1], 0.04, WOOD)]),
  ])
  const snowman = mergeGeometries([
    ...[[0.52, 0.42], [0.38, 1.1], [0.25, 1.6]].map(([r, y]) => paint(new THREE.SphereGeometry(r, 16, 12).translate(0, y, 0), SNOW)), paint(new THREE.ConeGeometry(0.035, 0.26, 7).rotateX(Math.PI / 2).translate(0, 1.6, 0.35), 0xc8641e),
    ...[-0.09, 0.09].map((x) => paint(new THREE.SphereGeometry(0.028, 6, 5).translate(x, 1.68, 0.225), IRON)), ...[1.25, 1.1, 0.95].map((y) => paint(new THREE.SphereGeometry(0.028, 6, 5).translate(0, y, 0.36), IRON)),
    paint(new THREE.CylinderGeometry(0.17, 0.21, 0.24, 12).translate(0, 1.88, 0), 0x3d4f63), paint(new THREE.TorusGeometry(0.24, 0.05, 6, 16).rotateX(Math.PI / 2).translate(0, 1.4, 0), RED), box(0.1, 0.45, 0.05, 0.14, 1.18, 0.33, RED, -0.1),
    ...[-1, 1].flatMap((k) => [tube([k * 0.3, 1.2, 0], [k * 0.85, 1.55, 0.1], 0.016, WOOD, 4), tube([k * 0.7, 1.46, 0.07], [k * 0.78, 1.7, 0.07], 0.01, WOOD, 4)]),
  ])
  const table = mergeGeometries([
    box(1.7, 0.06, 0.85, 0, 0.76, 0, WOOD), ...[-0.65, 0.65].map((x) => box(0.09, 0.76, 0.6, x, 0.38, 0, GREEN)),
    ...[-0.85, 0.85].flatMap((z) => [box(1.7, 0.05, 0.3, 0, 0.45, z, WOOD), ...[-0.65, 0.65].map((x) => box(0.08, 0.45, 0.24, x, 0.22, z, GREEN))]), box(1.6, 0.07, 0.76, 0, 0.82, 0, SNOW), ...[-0.85, 0.85].map((z) => box(1.6, 0.06, 0.26, 0, 0.5, z, SNOW)),
  ])
  const swingbench = mergeGeometries([
    ...[-1.1, 1.1].flatMap((x) => [tube([x, 0, -0.7], [x, 2.1, 0], 0.04, BLUE), tube([x, 0, 0.7], [x, 2.1, 0], 0.04, BLUE)]), tube([-1.2, 2.1, 0], [1.2, 2.1, 0], 0.04, BLUE), box(2.4, 0.05, 1.3, 0, 2.2, 0, GREEN, 0.08),
    ...[-0.8, 0.8].flatMap((x) => [tube([x, 2.1, 0], [x, 0.55, 0.2], 0.012, STEEL, 4), tube([x, 2.1, 0], [x, 0.95, -0.28], 0.012, STEEL, 4)]), ...[-0.12, 0.02, 0.16].map((z) => box(1.7, 0.035, 0.11, 0, 0.53, z, WOOD)), ...[0.72, 0.88, 1.02].map((y) => box(1.7, 0.1, 0.03, 0, y, -0.24 - (y - 0.7) * 0.15, WOOD)),
  ])
  const tyres = mergeGeometries([-1.6, -0.8, 0, 0.8, 1.6].flatMap((x, i) => [paint(new THREE.TorusGeometry(0.3, 0.1, 7, 14, Math.PI).translate(x, 0.02, 0), [RED, YELLOW, BLUE, GREEN, 0xb8b8b0][i])]))
  const trailer = mergeGeometries([box(1.5, 0.08, 2.1, 0, 0.55, 0, ZINC), ...[-0.75, 0.75].map((x) => box(0.04, 0.35, 2.1, x, 0.75, 0, ZINC)), ...[-1.05, 1.05].map((z) => box(1.5, 0.35, 0.04, 0, 0.75, z, ZINC)), ...[-0.85, 0.85].map((x) => paint(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 12).rotateZ(Math.PI / 2).translate(x, 0.29, 0), RUBBER)), tube([0, 0.5, -1], [0, 0.42, -2.1], 0.035, IRON), drift(0.72, 0.4, 1, 1).translate(0, 0.72, 0)]).rotateY(Math.PI / 2)
  const booth = mergeGeometries([
    box(5, 3.6, 3.6, 0, 1.2, 0, 0xa79a84), box(5.1, 0.7, 3.7, 0, 0, 0, 0x55534f), box(5.4, 0.16, 4, 0, 3.06, 0, 0x4a4c4e), box(5.3, 0.22, 3.9, 0, 3.24, 0, SNOW),
    ...[-1.3, 1.3].flatMap((x) => [box(1.4, 2.1, 0.08, x, 1.4, 1.82, 0x4d5b60), ...[0, 1, 2, 3].map((i) => box(1, 0.035, 0.1, x, 1.9 + i * 0.1, 1.84, IRON))]), box(0.4, 0.3, 0.02, 0, 1.9, 1.82, 0xd8b01c), paint(new THREE.BoxGeometry(0.03, 0.26, 0.02).rotateZ(0.5).translate(0, 1.9, 1.835), IRON),
  ])
  const bins = mergeGeometries([
    box(6.4, 0.5, 2.6, 0, -0.12, 0, 0x8b8b88), box(6.4, 1.8, 0.06, 0, 1, -1.28, BLUE), ...[-3.2, 3.2].map((x) => box(0.06, 1.8, 2.6, x, 1, 0, BLUE)), box(6.7, 0.07, 3, 0, 2.2, 0, 0x5b4636, 0.08), box(6.6, 0.16, 2.9, 0, 2.31, 0, SNOW, 0.08), ...[-3.15, 3.15].map((x) => box(0.08, 2.1, 0.08, x, 1.05, 1.25, STEEL)),
    ...[-2.25, -0.75, 0.75, 2.25].flatMap((x, i) => [box(1.25, 1, 1, x, 0.75, -0.45, [0x3f5d7a, 0x4a6b52, 0x4a6b52, 0x9a6a2c][i]), box(1.32, 0.08, 1.08, x, 1.28, -0.45, [0x2c4156, 0x35503b, 0x35503b, 0x6f4a1c][i], 0.06)]),
    box(0.7, 0.45, 0.5, -2.4, 0.36, 0.75, 0x1f2226), box(0.6, 0.75, 0.45, 2.5, 0.5, 0.9, 0x9a7a4c), paint(new THREE.IcosahedronGeometry(0.3, 1).scale(1, 0.8, 1).translate(-1.5, 0.34, 0.8), 0x24303a),
  ])
  return { rack, carpet, shed0: shed(0x8f7860), shed1: shed(0x6f8272), shell0: shell(0x8b9197), shell1: shell(0x7a9080), shell2: shell(0x98826f), buried0: buried(0x7a2a24), buried1: buried(0x3e5870), buried2: buried(0x9a9c9e), buried3: buried(0x2f4438), fort, mound, snowman, table, swingbench, tyres, trailer, booth, bins, heap: drift(2.1, 1.35, 1.7, 0) }
}
const BULK: Record<string, [number, number, number]> = { shed: [1.7, 1.2, 1.5], shell: [1.55, 1.1, 2.75], buried: [0.9, 0.75, 2.2], snowman: [0.5, 0.95, 0.5], table: [0.85, 0.4, 0.45], booth: [2.6, 1.6, 1.9], bins: [3.2, 1.1, 1.3], carpet: [1.65, 0.9, 0.1], swingbench: [1.1, 1, 0.3], trailer: [1.05, 0.5, 0.8] }

export function createCourtyards(scene: THREE.Scene, world: RAPIER.World, ground: ReturnType<typeof createGround>) {
  const shapes: Record<string, THREE.BufferGeometry> = {
    ...things(),
    bench: mergeGeometries([...[-0.7, 0.7].flatMap((x) => [box(0.07, 0.6, 0.42, x, 0.15, 0, IRON), box(0.06, 0.55, 0.05, x, 0.68, -0.23, IRON, -0.18)]), ...[-0.15, 0, 0.15].map((z) => box(1.75, 0.045, 0.12, 0, 0.46, z, WOOD)), ...[0.66, 0.84].map((y) => box(1.75, 0.11, 0.03, 0, y, -0.2 - (y - 0.5) * 0.18, WOOD)), box(1.6, 0.06, 0.34, 0, 0.51, 0.02, SNOW)]),
    urn: mergeGeometries([paint(new THREE.CylinderGeometry(0.2, 0.15, 0.62, 10, 1, true).translate(0, 0.3, 0), 0x5b5f5c), paint(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 10).translate(0, 0.52, 0), 0x2a2c2e), paint(new THREE.TorusGeometry(0.2, 0.02, 5, 12).rotateX(Math.PI / 2).translate(0, 0.61, 0), IRON)]),
    broom: mergeGeometries([tube([0, 0.02, 0.32], [0, 1.45, 0], 0.017, PLANK, 5), box(0.42, 0.42, 0.025, 0, 0.2, 0.29, 0x5d6a72, -0.22)]),
    ridge: drift(0.75, 0.62, 1.25, 2),
    picket0: mergeGeometries([...Array.from({ length: 8 }, (_, i) => box(0.09, 0.62 + (i % 3) * 0.02, 0.025, -0.875 + i * 0.25, 0.4, 0, GREEN)), ...[0.24, 0.56].map((y) => box(2, 0.045, 0.035, 0, y, -0.03, GREEN))]),
    picket1: mergeGeometries([tube([-1, 0, 0], [-1, 0.72, 0], 0.028, BLUE), tube([-1, 0.68, 0], [1, 0.68, 0], 0.022, BLUE), tube([-1, 0.28, 0], [1, 0.28, 0], 0.018, BLUE), ...[-0.6, -0.2, 0.2, 0.6].map((x) => tube([x, 0.28, 0], [x, 0.68, 0], 0.012, 0xb8b8b0, 4))]),
    sconce: mergeGeometries([tube([0, 2.42, -0.2], [0, 2.42, 0.2], 0.02, IRON), paint(new THREE.CylinderGeometry(0.05, 0.17, 0.1, 10).translate(0, 2.4, 0.2), IRON)]),
    lantern: mergeGeometries([paint(new THREE.CylinderGeometry(0.075, 0.13, 7.2, 8).translate(0, 3.5, 0), 0x77746c), tube([0, 6.9, 0], [0, 7.35, 1.35], 0.035, STEEL), box(0.3, 0.12, 0.6, 0, 7.4, 1.6, 0x3b3f43), box(0.32, 0.5, 0.2, 0, 1.4, 0.12, 0x5d6468)]),
    post: mergeGeometries([paint(new THREE.CylinderGeometry(0.09, 0.16, 8.8, 8).translate(0, 4.3, 0), 0x8b8880), tube([0, 8.5, 0], [0, 8.85, 1.85], 0.045, STEEL), box(0.26, 0.12, 0.62, 0, 8.93, 1.95, 0x55524e)]),
    boards: mergeGeometries([...Array.from({ length: 13 }, (_, i) => box(0.145, 1.72 + Math.sin(i * 5.3) * 0.03, 0.025, -0.925 + i * 0.154, 0.86, Math.sin(i * 9.1) * 0.006, new THREE.Color(0x6f5a46).multiplyScalar(0.8 + ((i * 5) % 7) * 0.06).getHex())), ...[0.4, 1.35].map((y) => box(2, 0.08, 0.05, 0, y, -0.05, 0x4d3d30)), box(0.1, 2.1, 0.1, -1, 0.8, -0.07, 0x4d3d30), box(1.96, 0.07, 0.09, 0, 1.76, 0, SNOW)]),
    gate: mergeGeometries([...[-1.62, 1.62, 2.72].map((x) => box(0.16, 2.6, 0.16, x, 1, 0, 0x4a4f52)), ...[-0.79, 0.79].flatMap((x) => [box(1.5, 1.85, 0.04, x, 1.02, 0, 0x3f5b4c), ...[0.3, 1.02, 1.74].map((y) => box(1.5, 0.05, 0.06, x, y, 0.02, 0x2c4036)), box(0.05, 1.85, 0.06, x * 1.9, 1.02, 0.02, 0x2c4036)]), box(0.94, 1.85, 0.04, 2.17, 1.02, 0, 0x3f5b4c), box(0.94, 0.05, 0.06, 2.17, 1.02, 0.02, 0x2c4036), box(0.05, 0.16, 0.06, 1.8, 1.1, 0.05, ZINC), box(0.3, 0.22, 0.12, 2.17, 1.35, 0.07, 0x3a5c86), box(3.5, 0.1, 0.24, 0, 2.32, 0, 0x4a4f52), box(3.5, 0.1, 0.26, 0, 2.42, 0, SNOW), tube([2.72, 2.3, 0], [2.72, 2.75, 0.3], 0.025, IRON)]),
  }
  const spots: Record<string, THREE.Matrix4[]> = Object.fromEntries(Object.keys(shapes).map((name) => [name, []]))
  const put = (kind: string, x: number, z: number, face: number, half?: [number, number, number], lean = 0, size = 1) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, face).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lean))
    spots[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), turn, new THREE.Vector3(size, size, size)))
    if (half) world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x, height(x, z) + half[1], z).setRotation(turn))
  }

  const plain = (name: string) => LOOK.bare && ['fort', 'mound', 'snowman', 'heap', 'buried'].includes(name)
  plan.things.forEach(([kind, x, z, face], i) => {
    if (typeof kind !== 'string' || typeof x !== 'number' || typeof z !== 'number' || typeof face !== 'number' || plain(kind)) return
    const kinds = { shed: 2, shell: 3, buried: 4 }[kind]
    put(kinds ? `${kind}${(kind === 'buried' ? i : Math.floor(i / 2)) % kinds}` : kind, x, z, face, BULK[kind])
    if ((kind === 'shed' || kind === 'shell') && i % 2) {
      const front = BULK[kind][2] + 0.1
      const [lx, lz] = [x + Math.sin(face) * front, z + Math.cos(face) * front]
      put('sconce', lx, lz, face)
      lamps.push({ at: new THREE.Vector3(lx + Math.sin(face), height(lx, lz) + 2.3, lz + Math.cos(face)), power: 34, reach: 12, tone: [1, 0.78, 0.5] })
    }
    if (kind === 'lantern') {
      const [lx, lz] = [x + Math.sin(face) * 1.6, z + Math.cos(face) * 1.6]
      lamps.push({ at: new THREE.Vector3(lx, height(lx, lz) + 7.2, lz), power: 190, reach: 30, tone: [1, 0.72, 0.44] })
      world.createCollider(RAPIER.ColliderDesc.cylinder(3.5, 0.12).setTranslation(x, height(x, z) + 3.5, z))
    }
    if (kind === 'mound' || kind === 'heap') {
      const p = shapes[kind].getAttribute('position')
      const turn = new THREE.Quaternion().setFromAxisAngle(UP, face)
      const points = Array.from({ length: kind === 'mound' ? 24 * 32 * 6 : 14 * 18 * 6 }, (_, k) => new THREE.Vector3().fromBufferAttribute(p, k).toArray()).filter((v, k) => k % 7 === 0 && v[1] > -0.1).flat()
      const hull = RAPIER.ColliderDesc.convexHull(new Float32Array(points))
      if (hull) world.createCollider(hull.setTranslation(x, height(x, z), z).setRotation(turn).setFriction(kind === 'mound' ? 0.4 : 1))
    }
    if (kind === 'fort') for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2 + 0.28
      if (Math.abs(a - Math.PI / 2) < 0.5) continue
      const at = new THREE.Vector3(Math.cos(a) * 2.7, 0, Math.sin(a) * 2).applyAxisAngle(UP, face)
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.75, 0.6, 0.23).setTranslation(x + at.x, height(x, z) + 0.6, z + at.z).setRotation(new THREE.Quaternion().setFromAxisAngle(UP, face - a + Math.PI / 2)))
    }
  })

  entrances.forEach(({ x, z, n }, i) => {
    const at = (side: number, out: number): [number, number] => [x + n[0] * out + n[1] * side, z + n[1] * out - n[0] * side]
    const face = Math.atan2(n[0], n[1])
    const free = (side: number, out: number, bits = 7) => within(...at(side, out), 8) && !(ground.at(...at(side, out)) & bits)
    for (const side of [-1, 1]) {
      const spot = at(side * 2.35, 2.9)
      if ((i + side) % 5 && free(side * 2.35, 2.2, 5) && free(side * 2.35, 3.6, 5)) put('bench', ...spot, face - (side * Math.PI) / 2, [0.88, 0.45, 0.25])
      if (!LOOK.bare && (i * 3 + side) % 4 && free(side * 2.75, 5.4) && free(side * 2.75, 6.6)) put('ridge', ...at(side * 2.6, 5.9), face + side * 0.12, undefined, 0, 0.8 + ((i * 7) % 5) * 0.1)
      for (let k = 0; k < 4; k++) {
        const along = side * (4.3 + k * 2)
        const [wx, wz] = at(along, 0)
        if (![-0.9, 0, 0.9].every((d) => free(along + d, 4.1) && free(along + d, 2)) || entrances.some((e, j) => j !== i && Math.hypot(e.x - wx, e.z - wz) < 3)) break
        put(`picket${Math.floor(i / 4) % 2}`, ...at(along, 4.1), face, undefined, slope(...at(along, 4.1), n[1], -n[0]))
      }
    }
    if (free(1.75, 1.9, 5)) put('urn', ...at(1.85, 1.85), 0)
    if (i % 3 === 0 && free(-1.95, 0.6, 1)) put('broom', ...at(-1.95, 0.22), face)
  })

  for (const r of map.roads.filter((r) => r.kind === 'primary')) {
    let next = 8
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      for (; next < len; next += 27) {
        for (const off of [r.width / 2 + 1, -r.width / 2 - 1]) {
          const [x, z] = [a[0] + d[0] * next - d[1] * off, a[1] + d[1] * next + d[0] * off]
          if (!within(x, z, 6) || ground.at(x, z) & 5 || spots.post.some((m) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 24)) continue
          const face = Math.atan2(d[1] * Math.sign(off), -d[0] * Math.sign(off))
          put('post', x, z, face)
          lamps.push({ at: new THREE.Vector3(x + Math.sin(face) * 1.95, height(x, z) + 8.6, z + Math.cos(face) * 1.95), power: 230, reach: 34, tone: [1, 0.62, 0.32] })
          world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.16).setTranslation(x, height(x, z) + 4, z))
          break
        }
      }
      next -= len
    }
  }

  const main = map.roads.filter((r) => r.kind === 'primary').flatMap((r) => r.pts.slice(1).flatMap((b, i) => Array.from({ length: 20 }, (_, k) => [r.pts[i][0] + ((b[0] - r.pts[i][0]) * k) / 20, r.pts[i][1] + ((b[1] - r.pts[i][1]) * k) / 20])))
  for (const plot of plan.plots) {
    const walls = plot.map((a, i) => {
      const b = plot[(i + 1) % 4]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      return { a, b, len, d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], gap: Math.min(...main.map((p) => Math.hypot(p[0] - x, p[1] - z))) }
    })
    const open = walls.reduce((best, w) => (w.gap < best.gap ? w : best))
    for (const w of walls) {
      const face = Math.atan2(w.d[1], -w.d[0])
      const count = Math.round(w.len / 2)
      const door = w === open ? Math.floor(count * 0.35) : -9
      const span = w.len / count
      for (let k = 0; k < count; k++) {
        const s = ((k + 0.5) / count) * w.len
        const [x, z] = [w.a[0] + w.d[0] * s, w.a[1] + w.d[1] * s]
        if (ground.at(x, z) & 7 || (k >= door && k < door + 2)) continue
        put('boards', x, z, face, [w.len / count / 2, 0.9, 0.06])
      }
      if (door < 0) continue
      const s = (door + 1) * span + 0.55 * (span / 2.26)
      const [x, z] = [w.a[0] + w.d[0] * s, w.a[1] + w.d[1] * s]
      put('gate', x, z, face, [2.2, 1, 0.08])
      spots.gate.at(-1)!.scale(new THREE.Vector3(span / 2.26, 1, 1))
      lamps.push({ at: new THREE.Vector3(x + Math.sin(face) * 0.9, height(x, z) + 2.7, z + Math.cos(face) * 0.9), power: 34, reach: 13, tone: [1, 0.78, 0.5] })
    }
  }

  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  const REACH: Record<string, number> = { lantern: 340, post: 340, urn: 70, broom: 45, bench: 110, picket0: 110, picket1: 110, ridge: 120, boards: 260, gate: 260, rack: 150, carpet: 150, snowman: 160, table: 120, tyres: 110 }
  for (const [kind, geometry] of Object.entries(shapes)) scatter(scene, geometry, enamel, spots[kind], !['urn', 'broom', 'ridge', 'tyres'].includes(kind), REACH[kind] ?? 200)
  const glow = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffbf72, emissiveIntensity: LOOK.lamps ? 9 : 0 })
  glow.userData.look = true
  scatter(scene, new THREE.BoxGeometry(0.22, 0.05, 0.48).translate(0, 7.32, 1.6), glow, spots.lantern, false, 700)
  scatter(scene, new THREE.BoxGeometry(0.2, 0.05, 0.5).translate(0, 8.85, 1.95), glow, spots.post, false, 700)
  scatter(scene, new THREE.SphereGeometry(0.075, 8, 6).translate(0, 2.33, 0.2), glow, spots.sconce, false, 300)
  scatter(scene, new THREE.SphereGeometry(0.1, 8, 6).translate(2.72, 2.72, 0.34), glow, spots.gate, false, 400)
}
