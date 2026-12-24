import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import type { createGround } from './ground'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { scatter } from './props'
import { height, slope, within } from './terrain'

const UP = new THREE.Vector3(0, 1, 0)
const [IRON, STEEL, WOOD, SNOW, GREEN, YELLOW, CREAM] = [0x23272b, 0x747b80, 0x6e4a2c, 0xe4e6ea, 0x2f6b45, 0xc99a22, 0xb9ab8c]

const paint = (geometry: THREE.BufferGeometry, color: number) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  const c = new THREE.Color(color)
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  return g
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number, tilt = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), color)
const pipe = (r: number, h: number, x: number, y: number, z: number, color: number, top = r) => paint(new THREE.CylinderGeometry(top, r, h, 12).translate(x, y, z), color)

function board(w: number, h: number, back: string, front: string, lines: string[]) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = back
  g.fillRect(0, 0, w, h)
  g.fillStyle = front
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const size = Math.min((h / lines.length) * 0.72, (w * 1.55) / Math.max(...lines.map((l) => l.length)))
  g.font = `${size}px Oswald`
  lines.forEach((l, i) => g.fillText(l, w / 2, (h * (i + 0.5)) / lines.length))
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function createCourts(scene: THREE.Scene, world: RAPIER.World, ground: ReturnType<typeof createGround>) {
  const snow = LOOK.bare ? 0 : 1
  const lantern = mergeGeometries([
    pipe(0.13, 0.5, 0, 0.25, 0, IRON), pipe(0.065, 4, 0, 2.2, 0, IRON, 0.045), pipe(0.12, 0.1, 0, 1.2, 0, IRON), pipe(0.17, 0.08, 0, 4.2, 0, IRON), pipe(0.27, 0.1, 0, 4.78, 0, IRON, 0.05),
    ...(snow ? [pipe(0.25, 0.07, 0, 4.86, 0, SNOW, 0.09)] : []),
  ])
  const glow = new THREE.CylinderGeometry(0.2, 0.12, 0.46, 12).translate(0, 4.48, 0)
  const bench = mergeGeometries([
    ...[-0.75, 0.75].flatMap((x) => [box(0.07, 0.44, 0.48, x, 0.22, 0, IRON), box(0.07, 0.62, 0.06, x, 0.7, -0.27, IRON, -0.2), box(0.07, 0.05, 0.46, x, 0.66, 0, IRON)]),
    ...[-0.18, -0.06, 0.06, 0.18].map((z) => box(1.9, 0.04, 0.1, 0, 0.46, z, WOOD)), ...[0.62, 0.76, 0.9].map((y) => box(1.9, 0.1, 0.03, 0, y, -0.2 - (y - 0.4) * 0.2, WOOD)),
    ...(snow ? [box(1.8, 0.09, 0.4, 0, 0.52, 0.02, SNOW), box(1.86, 0.05, 0.06, 0, 0.98, -0.31, SNOW)] : []),
    pipe(0.19, 0.55, 1.45, 0.4, 0, IRON, 0.22), pipe(0.03, 0.2, 1.45, 0.08, 0, IRON), ...(snow ? [pipe(0.21, 0.08, 1.45, 0.7, 0, SNOW, 0.1)] : []),
  ])
  const low = mergeGeometries([
    ...[-0.98, 0.98].map((x) => box(0.05, 0.62, 0.05, x, 0.31, 0, GREEN)), ...[0.56, 0.2].map((y) => box(2, 0.035, 0.035, 0, y, 0, GREEN)),
    ...[-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((x) => box(0.02, 0.38, 0.02, x, 0.38, 0, YELLOW)),
  ])
  const pile = new THREE.BufferGeometry()
  const rings = 14
  const [place, faces]: number[][] = [[], []]
  for (let r = 0; r <= rings; r++) for (let k = 0; k <= 36; k++) {
    const [far, a] = [r / rings, (k % 36) * (Math.PI / 18)]
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far]
    const lumpy = 1 + 0.2 * Math.sin(x * 5 + z * 3) + 0.13 * Math.sin(z * 11 - x * 7) + 0.07 * Math.sin(x * 23 + z * 19)
    place.push(x * 1.7, (0.5 + 0.5 * Math.cos(far * Math.PI)) ** 0.8 * 1.05 * lumpy - 0.02, z * 1.4)
    if (r < rings && k < 36) faces.push(r * 37 + k, r * 37 + k + 1, r * 37 + k + 37, r * 37 + k + 1, r * 37 + k + 38, r * 37 + k + 37)
  }
  pile.setAttribute('position', new THREE.Float32BufferAttribute(place, 3))
  pile.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((place.length / 3) * 2), 2))
  pile.setIndex(faces)
  pile.computeVertexNormals()

  const bins = mergeGeometries([
    box(6.4, 0.12, 2.6, 0, 0.06, 0, 0x8b8b88), box(6.4, 1.9, 0.08, 0, 1.05, -1.3, GREEN), box(0.08, 1.9, 2.6, -3.2, 1.05, 0, GREEN), box(0.08, 1.9, 2.6, 3.2, 1.05, 0, GREEN),
    box(6.7, 0.07, 3, 0, 2.3, 0, 0x5b4636, 0.08), ...[-3.15, 3.15].flatMap((x) => [box(0.08, 2.2, 0.08, x, 1.1, 1.25, STEEL)]),
    ...[-2.25, -0.75, 0.75, 2.25].flatMap((x, i) => [box(1.25, 1.02, 1.02, x, 0.76, -0.45, [0x2a5b9c, 0x2f6b45, 0x2f6b45, 0xc07a1c][i]), box(1.32, 0.08, 1.1, x, 1.3, -0.45, [0x1c3f70, 0x204c31, 0x204c31, 0x8a5611][i], 0.06), ...[-0.5, 0.5].map((k) => pipe(0.08, 0.1, x + k, 0.18, 0, IRON))]),
    ...(snow ? [box(6.6, 0.16, 2.9, 0, 2.41, 0, SNOW, 0.08)] : []),
    box(0.9, 0.55, 0.6, -2.4, 0.4, 0.75, 0x17191c), box(0.6, 0.4, 0.5, -1.7, 0.32, 0.8, 0x2b3a4a), box(0.75, 0.8, 0.5, 2.5, 0.5, 0.9, 0x9a7a4c),
  ])
  const station = mergeGeometries([
    box(5, 3, 3.6, 0, 1.5, 0, CREAM), box(5.2, 0.4, 3.8, 0, 0.2, 0, 0x55534f), box(5.5, 0.18, 4.1, 0, 3.08, 0, 0x4a4c4e), ...(snow ? [box(5.4, 0.22, 4, 0, 3.28, 0, SNOW)] : []),
    ...[-1.3, 1.3].flatMap((x) => [box(1.5, 2.2, 0.08, x, 1.3, 1.82, 0x4d5b60), box(0.03, 2.2, 0.1, x, 1.3, 1.83, IRON), ...[0, 1, 2, 3, 4].map((i) => box(0.55, 0.035, 0.1, x - 0.37, 1.8 + i * 0.09, 1.84, IRON))]),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => box(0.05, 0.05, 0.9, 2.53, 2 + i * 0.09, 0, IRON)),
  ])
  const kiosk = mergeGeometries([
    box(4.2, 0.25, 2.5, 0, 0.12, 0, 0x4a4b4c), box(4, 0.85, 2.3, 0, 0.67, 0, 0xb23324), box(4, 0.55, 2.3, 0, 2.55, 0, 0xb23324), box(4, 1.25, 0.1, 0, 1.7, -1.1, 0xb23324),
    ...[-1.95, 1.95].flatMap((x) => [box(0.1, 1.25, 2.3, x, 1.7, 0, 0xb23324)]), ...[-0.65, 0.65].map((x) => box(0.07, 1.25, 0.08, x, 1.7, 1.12, 0xe6e2d8)),
    box(4.5, 0.12, 3.2, 0, 2.9, 0.3, 0x3c3e41), box(3.9, 0.05, 0.4, 0, 1.1, 1.3, 0xc9c5ba), box(3.8, 0.04, 0.3, 0, 1.55, -0.85, 0xc9c5ba), box(3.8, 0.04, 0.3, 0, 1.95, -0.85, 0xc9c5ba),
    ...Array.from({ length: 34 }, (_, i) => box(0.09 + (i % 3) * 0.03, 0.2 + (i % 4) * 0.04, 0.1, -1.8 + (i % 17) * 0.225, (i < 17 ? 1.57 : 1.97) + 0.12, -0.82, [0xc22b22, 0xe0a31f, 0x2c6bb0, 0x2f8a4a, 0xe8e6df, 0x7a3d92][(i * 5) % 6])),
    ...(snow ? [box(4.4, 0.2, 3.1, 0, 3.05, 0.3, SNOW)] : []), box(0.7, 1.7, 0.05, 1.5, 0.95, 1.9, 0x1b2a22),
    box(0.95, 2.05, 0.06, 1.1, 1.28, -1.17, 0x8c8f90), box(0.83, 1.93, 0.06, 1.1, 1.28, -1.19, 0x6f7478), box(0.05, 0.16, 0.08, 0.78, 1.25, -1.24, IRON), box(1.2, 0.18, 0.5, 1.1, 0.09, -1.45, 0x6b6c6c),
    ...[-1.9, -1.1, -0.3, 0.4, 1.8].map((x) => box(0.05, 2.5, 0.03, x, 1.5, -1.16, 0x8c281c)), box(0.42, 0.56, 0.16, -0.72, 1.5, -1.24, 0xa9adae), box(0.03, 1.1, 0.03, -0.72, 2.3, -1.18, IRON),
    box(0.62, 0.85, 0.02, -1.5, 1.6, -1.18, 0xd9d2bd), box(0.5, 0.22, 0.02, -1.5, 1.86, -1.195, 0x2c6bb0), ...[1.55, 1.45, 1.35].map((y) => box(0.46, 0.04, 0.02, -1.5, y, -1.195, 0x55585a)), box(0.7, 0.45, 0.32, -0.2, 2.45, -1.32, 0xc9ccca),
  ])

  const spots: Record<string, THREE.Matrix4[]> = { lantern: [], bench: [], low: [], bins: [], station: [], kiosk: [], heap: [] }
  const put = (kind: string, x: number, z: number, face: number, half?: [number, number, number], size = new THREE.Vector3(1, 1, 1)) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, face)
    spots[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - 0.04, z), turn, size))
    if (half) world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setTranslation(x, height(x, z) + half[1], z).setRotation(turn))
  }
  const free = (x: number, z: number, r: number) => within(x, z, 8) && [[-182, 188], [-226, 118]].every(([tx, tz]) => [-10, -5, 0, 5, 10].every((k) => Math.hypot(tx + 0.961 * k - x, tz + 0.277 * k - z) > r + 4)) && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => !(ground.at(x + dx, z + dz) & 7))

  const street = map.roads.find((r) => r.name === 'улица Орденоносцев')!
  let run = 0
  for (let i = 1; i < street.pts.length; i++) {
    const [a, b] = [street.pts[i - 1], street.pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = 1; s < len; s += 2, run += 2) for (const side of [1, -1]) {
      const at = (off: number) => [a[0] + d[0] * s + d[1] * side * off, a[1] + d[1] * s - d[0] * side * off]
      const face = Math.atan2(-d[1] * side, d[0] * side)
      const [fx, fz] = at(street.width / 2 + 5.4)
      if (free(fx, fz, 1.2)) {
        const turn = new THREE.Quaternion().setFromAxisAngle(UP, face).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope(fx, fz, Math.cos(face), -Math.sin(face))))
        spots.low.push(new THREE.Matrix4().compose(new THREE.Vector3(fx, height(fx, fz) - 0.04, fz), turn, new THREE.Vector3(1, 1, 1)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.32, 0.05).setTranslation(fx, height(fx, fz) + 0.3, fz).setRotation(turn))
      }
      const [lx, lz] = at(street.width / 2 + 4.4)
      if (run % 24 === (side > 0 ? 4 : 16) && free(lx, lz, 0.4)) {
        put('lantern', lx, lz, face, [0.1, 2, 0.1])
        lamps.push({ at: new THREE.Vector3(lx, height(lx, lz) + 4.4, lz), power: 62, reach: 15, tone: [1, 0.74, 0.44] })
      }
      const [bx, bz] = at(street.width / 2 + 4.5)
      if (run % 24 === (side > 0 ? 10 : 22) && free(bx, bz, 0.8)) put('bench', bx, bz, face, [1, 0.45, 0.3])
    }
  }
  const settle = (kind: string, x: number, z: number, face: number, half: [number, number, number]) => {
    for (let r = 0; r < 26; r += 1.5) for (let k = 0; k < 16; k++) {
      const [px, pz] = [x + Math.cos(k * 0.393) * r, z + Math.sin(k * 0.393) * r]
      if (!free(px, pz, half[0] + 0.7) || !free(px, pz, (half[0] + 0.7) * 0.7)) continue
      put(kind, px, pz, face, half)
      return [px, pz]
    }
    return null
  }
  const kiosks = [settle('kiosk', -262, 172, -1.2, [2, 1.4, 1.2]), settle('kiosk', -257, 36, -1.5, [2, 1.4, 1.2])]
  for (const spot of kiosks) if (spot) lamps.push({ at: new THREE.Vector3(spot[0] - 2.4, height(spot[0], spot[1]) + 2.6, spot[1]), power: 90, reach: 13, tone: [1, 0.86, 0.66] })
  settle('station', -243, 122, 0.3, [2.5, 1.6, 1.8])
  settle('station', -158, 206, 1.8, [2.5, 1.6, 1.8])
  for (const k of [-2.55, 2.55]) put('station', 80.7 + k * 0.955, 486.9 - k * 0.296, 0.3 + Math.PI, [2.5, 1.6, 1.8])
  settle('bins', -215, 152, 0.2, [3.2, 1.1, 1.3])
  settle('bins', -186, 60, 1.6, [3.2, 1.1, 1.3])
  if (snow) for (const [x, z, k] of [[-252, 97, 1.5], [-230, 210, 1.7], [-212, 250, 1.4], [-262, 142, 1.3], [-256, 22, 1.5], [-206, 298, 1.6]]) {
    for (let r = 0; r < 18; r += 2) {
      const [px, pz] = [x + Math.cos(r * 2.4) * r, z + Math.sin(r * 2.4) * r]
      if (!free(px, pz, 3.2)) continue
      put('heap', px, pz, x, [1.9, 0.8, 1.6], new THREE.Vector3(1.6 * k, 1.35 * k, 1.5 * k))
      break
    }
  }
  const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })
  for (const [kind, geometry] of Object.entries({ lantern, bench, low, bins, station, kiosk })) scatter(scene, geometry, enamel, spots[kind], true, kind === 'low' ? 130 : 240)
  const shine = (color: number, power: number) => {
    const m = new THREE.MeshStandardMaterial({ color: 0, emissive: color, emissiveIntensity: power })
    m.userData.look = true
    return m
  }
  scatter(scene, glow, shine(0xffc987, LOOK.lamps ? 5 : 0), spots.lantern, false, 340)
  scatter(scene, new THREE.PlaneGeometry(3.7, 0.08).rotateX(Math.PI / 2).translate(0, 2.26, 0), shine(0xfff0d0, 6), spots.kiosk, false, 200)
  scatter(scene, new THREE.PlaneGeometry(3.7, 1.15).translate(0, 1.7, -1.03), new THREE.MeshStandardMaterial({ color: 0xd8cba8, emissive: 0xffd9a0, emissiveIntensity: 0.7 }), spots.kiosk, false, 200)
  spots.kiosk.forEach((m, i) => {
    const map = board(1024, 150, i ? '#1c6b3c' : '#b23324', '#fff6e0', [i ? 'ЦВЕТЫ 24 ЧАСА' : 'ШАУРМА · КОФЕ'])
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.52).translate(0, 2.55, 1.17), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.2 }))
    sign.applyMatrix4(m)
    const list = board(400, 1000, '#16241c', '#f1ead2', i ? ['РОЗЫ', 'ТЮЛЬПАНЫ', 'БУКЕТЫ', 'ЁЛКИ', 'КРУГЛОСУТОЧНО'] : ['ШАУРМА', 'БОЛЬШАЯ 260', 'СРЕДНЯЯ 210', 'ЧАЙ 40', 'КОФЕ 90'])
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.55).translate(1.5, 0.98, 1.93), new THREE.MeshStandardMaterial({ map: list, emissiveMap: list, emissive: 0xffffff, emissiveIntensity: 0.25 }))
    menu.applyMatrix4(m)
    scene.add(sign, menu)
  })
  const plate = board(512, 256, '#e8c21a', '#17181a', ['ТП-4712', 'НЕ ВЛЕЗАЙ, УБЬЁТ'])
  scatter(scene, new THREE.PlaneGeometry(0.7, 0.35).translate(0, 2.35, 1.83), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.5 }), spots.station, false, 60)
  if (snow) scatter(scene, pile, new THREE.MeshStandardMaterial({ color: 0xb4afa9, roughness: 1 }), spots.heap, true, 260)
}
