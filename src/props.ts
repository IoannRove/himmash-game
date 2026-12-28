import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import trees from './trees.json'
import { LOOK } from './looks'
import { PARK_CLEAR } from './park'
import { lamps as lights } from './lamps'
import { yardPlace, yardPoint } from './yard'
import { along, aside, height, SLIDE, slope, within } from './terrain'
import west from './botanika.json'
import land from './land.json'
import { built, felled, lift, loaded, SHELTERS, type Street } from './project'
import { dkPoint } from './dk'
import { signTexture } from './buildings'

type Ground = { at: (x: number, z: number) => number }

export const wind = { value: 0 }
export const posts: THREE.Vector3[] = []

let seed = 7
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function twigTexture(kind: 'twig' | 'droop' | 'needle') {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.lineCap = 'round'
  const grow = (x: number, y: number, angle: number, length: number, width: number) => {
    if (length < 24) return
    const bend = angle + (random() - 0.5) * 0.25
    const [ex, ey] = [x + Math.sin(bend) * length, y - Math.cos(bend) * length]
    g.strokeStyle = kind === 'droop' ? '#4a3631' : `hsl(${24 + random() * 10} 16% ${15 + random() * 8}%)`
    g.lineWidth = width
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(ex, ey)
    g.stroke()
    if (Math.abs(Math.sin(bend)) > 0.45 && width > 2.6) {
      g.strokeStyle = 'rgba(236,241,248,0.95)'
      g.lineWidth = width * 0.55
      g.beginPath()
      g.moveTo(x, y - width * 0.5)
      g.lineTo(ex, ey - width * 0.5)
      g.stroke()
    }
    const sag = kind === 'droop' ? Math.sign(Math.sin(angle) || 1) * 0.22 : 0
    grow(ex, ey, bend + (random() - 0.5) * 0.2 + sag, length * 0.84, Math.max(1.5, width * 0.8))
    if (random() < 0.92) grow(ex, ey, bend + 0.3 + random() * 0.4, length * 0.68, Math.max(1.4, width * 0.62))
    if (random() < 0.92) grow(ex, ey, bend - 0.3 - random() * 0.4, length * 0.68, width * 0.66)
  }
  if (kind !== 'needle') grow(256, 512, 0, 104, 5.5)
  else for (let i = 0; i < 1100; i++) {
    const r = Math.sqrt(random()) * 215
    const a = random() * 6.3
    g.save()
    g.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r * 0.92)
    g.rotate(Math.PI / 2 + (random() - 0.5) * 1.6)
    g.fillStyle = random() < 0.24 ? '#e6ecf4' : `hsl(${135 + random() * 25} 22% ${11 + random() * 13}%)`
    g.beginPath()
    g.ellipse(0, 0, 24, 2.6, 0, 0, 7)
    g.fill()
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function foliage(texture: THREE.Texture, sway: number, clean: boolean) {
  const material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9 })
  if (clean) {
    material.defines!.CLEAN = ''
    material.color.set(0xffdcc0)
    material.envMapIntensity = 0.55
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float push = sin(uWind * 1.3 + root.x * 0.4 + position.y * 0.7) + 0.5 * sin(uWind * 3.1 + root.z + position.x * 2.0);
        transformed.xz += push * ${sway.toFixed(3)} * position.y * 0.1;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 spread = fwidth(vMapUv) * 512.0;
        diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + 0.35 * max(0.0, log2(max(spread.x, spread.y)))));`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nif (length(vViewPosition) < 1.6) discard;')
  }
  material.customProgramCacheKey = () => `foliage-${sway}`
  return material
}

const UP = new THREE.Vector3(0, 1, 0)
const TREES = 80
const POST: [number, number, number, string] = [926.9, 375.4, 1.65, 'Улица Академика Губкина']

function limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides: number) {
  const length = from.distanceTo(to)
  const g = new THREE.CylinderGeometry(r1, r0, length, sides, 1, true)
  const uv = g.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 8)), uv.getY(i) * length * 0.7)
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
}

function bole(spine: THREE.CatmullRomCurve3, tall: number, thick: number, from: number, to: number, grow: number, rows: number, sides: number) {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, rows, true)
  const [spot, uv, normal] = [g.getAttribute('position'), g.getAttribute('uv'), g.getAttribute('normal')]
  for (let i = 0; i < spot.count; i++) {
    const y = from + (to - from) * (spot.getY(i) + 0.5)
    const c = spine.getPoint(THREE.MathUtils.clamp(y / tall, 0, 1))
    const a = Math.atan2(spot.getZ(i), spot.getX(i))
    const r = thick * grow * (1 - 0.86 * Math.max(0, y / tall)) * (1 + 0.5 * Math.exp(-Math.max(0, y) * 4.5) * (1 + 0.35 * Math.sin(a * 5))) * (1 + 0.04 * Math.sin(a * 3 + y * 1.7))
    spot.setXYZ(i, c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r)
    normal.setXYZ(i, Math.cos(a), 0.05, Math.sin(a))
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(thick * 8)), y * 0.7)
  }
  return g
}

function card(at: THREE.Vector3, along: THREE.Vector3, size: number, center: number) {
  const g = new THREE.PlaneGeometry(size, size).translate(0, size * 0.47, 0).rotateY(random() * 6.3)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize())).translate(at.x, at.y, at.z)
  const position = g.getAttribute('position')
  const n = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    n.set(position.getX(i), (position.getY(i) - center) * 0.6 + 0.9, position.getZ(i)).normalize()
    g.getAttribute('normal').setXYZ(i, n.x, n.y, n.z)
  }
  return g
}

function bareTree(birch: boolean) {
  const wood: THREE.BufferGeometry[] = []
  const twigs: THREE.BufferGeometry[] = []
  const tall = birch ? 9.4 : 8.6
  const thick = birch ? 0.13 : 0.23
  const spine = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(i ? (random() - 0.5) * 0.35 : 0, (i / 5) * tall, i ? (random() - 0.5) * 0.35 : 0))
  const curve = new THREE.CatmullRomCurve3(spine)
  curve.curveType = 'catmullrom'
  wood.push(bole(curve, tall, thick, -0.25, tall, 1, 14, 10))
  twigs.push(card(spine[5], UP, 2.6, 6), card(spine[5], UP, 2.6, 6), card(spine[4], UP, 3, 6))
  const count = birch ? 17 : 15
  for (let i = 0; i < count; i++) {
    const y = birch ? 2.6 + (i / count) * 6.2 : 2.3 + (i / count) * 5.6
    const from = curve.getPoint(y / tall)
    const a = i * 2.4 + random() * 0.7
    const rise = birch ? 0.75 : 0.95 + (y / tall) * 0.7
    const reach = (birch ? 2.1 : 2.9) * (1.12 - (y / tall) * 0.6) * (0.8 + random() * 0.4)
    const way = new THREE.Vector3(Math.cos(a), rise, Math.sin(a)).normalize()
    const mid = from.clone().addScaledVector(way, reach * 0.55)
    const end = mid.clone().add(new THREE.Vector3(way.x, way.y * 1.25, way.z).multiplyScalar(reach * 0.5))
    const r = thick * 0.42 * (1.15 - (y / tall) * 0.6)
    wood.push(limb(from, mid, r, r * 0.62, 4), limb(mid, end, r * 0.62, r * 0.25, 3))
    const out = birch ? new THREE.Vector3(way.x, -0.15, way.z) : new THREE.Vector3(way.x, way.y + 0.25, way.z)
    twigs.push(card(end, out, birch ? 2.4 : 2.8, 6), card(mid, way.clone().add(new THREE.Vector3(random() - 0.5, 0.2, random() - 0.5)), 2.5, 6), card(from.clone().lerp(mid, 0.7), way.clone().add(new THREE.Vector3(random() - 0.5, 0.5, random() - 0.5)), 2, 6))
  }
  return [mergeGeometries(twigs), mergeGeometries(wood), bole(curve, tall, thick, -0.25, 1.15, 1.045, 4, 10)]
}

export function scatter(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[], shadow = true, reach = TREES, from = -1e9) {
  const cells = new Map<string, THREE.Matrix4[]>()
  for (const m of list) {
    const key = `${Math.floor(m.elements[12] / 95)},${Math.floor(m.elements[14] / 95)}`
    cells.set(key, [...(cells.get(key) ?? []), m])
  }
  for (const cell of cells.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, cell.length)
    cell.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    mesh.userData.reach = reach
    mesh.userData.from = from
    scene.add(mesh)
  }
}

export const signals: { x: number; z: number; d: number[]; group: number }[] = []
const bulbs: THREE.MeshStandardMaterial[][] = [[], []]
export const isRed = (group: number, time: number) => (time + group * 17) % 34 > 14
export function switchSignals(time: number) {
  bulbs.forEach(([red, amber, green], group) => {
    const t = (time + group * 17) % 34
    red.emissiveIntensity = t > 17 ? 2.2 : 0.05
    amber.emissiveIntensity = (t > 14 && t <= 17) || t > 32.5 ? 2 : 0.05
    green.emissiveIntensity = t <= 11 || (t <= 14 && t % 1 < 0.5) ? 1.8 : 0.05
  })
}

export function createProps(scene: THREE.Scene, world: RAPIER.World, ground: Ground, renderer: THREE.WebGLRenderer) {
  const spots: Record<string, THREE.Matrix4[]> = { birch: [], poplar: [], aspen: [], spruce: [], bush: [] }
  const clear = [...built.rings.map((r) => [r.x, r.z, r.r + r.width / 2 + 1.5]), ...SLIDE.map(({ x, z }) => [x, z, 3.7]), [-190, 186, 7], [-182, 188, 7], [-174, 190, 7], [-234, 116, 7], [-226, 118, 7], [-218, 120, 7], [-166, 238, 9], [-210, 172, 9], [-229, 102, 9], [-219, 43, 9], [0, 181, 9], [8, 189, 9], [-9, 174, 8], [112, 104, 6], [-203, 748, 5], [-206, 743.5, 4], [-208.5, 739, 3], ...SHELTERS.map(([x, z]) => [x, z, 4.5]), ...PARK_CLEAR]
  const paths = map.roads.filter((r) => ['footway', 'path', 'steps'].includes(r.kind)).flatMap((r) => r.pts.slice(1).map((b, i) => [r.pts[i][0], r.pts[i][1], b[0], b[1], Math.max(r.width / 2 + 0.6, 1.7)]))
  const taken: [number, number][] = []
  const nearby = new Map<string, number[][]>()
  for (const path of paths) for (let i = Math.floor((Math.min(path[0], path[2]) - 25) / 40); i <= Math.floor((Math.max(path[0], path[2]) + 25) / 40); i++) for (let j = Math.floor((Math.min(path[1], path[3]) - 25) / 40); j <= Math.floor((Math.max(path[1], path[3]) + 25) / 40); j++) {
    if (!nearby.has(`${i},${j}`)) nearby.set(`${i},${j}`, [])
    nearby.get(`${i},${j}`)!.push(path)
  }
  const plant = (kind: string, x: number, z: number, scale: number, y = height(x, z)) => {
    if (!within(x, z, 4)) return
    for (const c of clear) if ((c[0] - x) * (c[0] - x) + (c[1] - z) * (c[1] - z) < c[2] * c[2]) return
    taken.push([x, z])
    spots[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6.3), new THREE.Vector3(scale, scale * (0.88 + random() * 0.3), scale)))
    if (kind !== 'bush') world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.2 * scale).setTranslation(x, y + 2, z))
  }
  const free = (x: number, z: number, room: number) => {
    for (let a = 0; a < 6; a++) if (ground.at(x + Math.cos(a * 1.05) * room, z + Math.sin(a * 1.05) * room)) return false
    if (ground.at(x, z)) return false
    const local = new THREE.Vector3(x + 3, 0, z - 43).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.58)
    if (local.x > -9 && local.x < 80 && local.z > -14 && local.z < 42) return false
    for (const t of taken) if ((t[0] - x) * (t[0] - x) + (t[1] - z) * (t[1] - z) < room * room * 3.61) return false
    return true
  }
  for (const r of built.rings) spots.spruce.push(new THREE.Matrix4().compose(new THREE.Vector3(r.x, height(r.x, r.z) + 0.45, r.z), new THREE.Quaternion(), new THREE.Vector3(0.9, 0.9, 0.9)))
  for (const u of [43.2, 45.8, 55.6]) {
    const p = dkPoint(u, 4.6)
    plant('spruce', p.x, p.z, u === 45.8 ? 1.25 : 1.08)
  }
  for (const [u, v] of [[60, 44], [64, 47], [68, 43], [72, 46], [76, 42], [79, 35]]) {
    const p = dkPoint(u, v)
    if (!(ground.at(p.x, p.z) & 5)) plant('bush', p.x, p.z, 1.5)
  }
  if (LOOK.homes) for (const [s, o, size] of [[-6.6, 3.4, 0.75], [8.6, 3.9, 0.7], [15.5, 9, 0.9]]) {
    const p = yardPoint(s, o)
    plant('aspen', p.x, p.z, size)
  }
  const cut = new Set(felled(built))
  for (const tree of trees) {
    if (cut.has(tree)) continue
    const [mapX, mapZ, tall] = tree
    let [x, z] = [mapX, mapZ]
    for (const path of nearby.get(`${Math.floor(mapX / 40)},${Math.floor(mapZ / 40)}`) ?? []) {
      const [ax, az, bx, bz, room] = path
      if (x < Math.min(ax, bx) - 3 || x > Math.max(ax, bx) + 3 || z < Math.min(az, bz) - 3 || z > Math.max(az, bz) + 3) continue
      const along = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1), 0, 1)
      const [nx, nz] = [x - ax - (bx - ax) * along, z - az - (bz - az) * along]
      const gap = Math.hypot(nx, nz)
      if (gap < room) [x, z] = gap > 0.05 ? [x + (nx / gap) * (room - gap), z + (nz / gap) * (room - gap)] : [x - ((bz - az) / (Math.hypot(bx - ax, bz - az) || 1)) * room, z + ((bx - ax) / (Math.hypot(bx - ax, bz - az) || 1)) * room]
    }
    if (ground.at(x, z) & 3) continue
    if (x > 1064 && x < 1084 && z > -278 && z < -258) {
      if (tall > 8) plant('spruce', x, z, 0.95)
      continue
    }
    const [s, o] = yardPlace(x, z)
    if (LOOK.homes && s > -21 && s < 15 && o > 0 && o < 27) continue
    const local = new THREE.Vector3(x + 3, 0, z - 43).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.58)
    if (local.x > -9 && local.x < 80 && local.z > -14 && local.z < 14) continue
    if (tall < 4) plant('bush', x, z, 0.8 + random() * 0.5)
    else if (x > 1005 && x < 1106 && z > -330 && z < -254) plant('spruce', x, z, 0.9 + tall / 22)
    else plant(random() < (x < -120 && z > 640 ? 0.4 : tall > 9 ? 0.12 : 0.3) ? 'birch' : random() < 0.5 ? 'poplar' : 'aspen', x, z, tall / 10)
  }

  for (const [x, z, kind, size] of west.trees) spots[['birch', 'spruce', 'poplar', 'aspen'][kind]].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6.3), new THREE.Vector3(size, size, size)))

  const barkMap = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/bark_brown_02_diff.webp`)
  barkMap.colorSpace = THREE.SRGBColorSpace
  const paper = document.createElement('canvas')
  paper.width = paper.height = 256
  const pg = paper.getContext('2d')!
  pg.fillStyle = '#d9d5cd'
  pg.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 90; i++) {
    pg.fillStyle = `rgba(38,32,30,${0.35 + random() * 0.6})`
    pg.fillRect(random() * 256, random() * 256, 8 + random() * 46, 1 + random() * (i % 9 ? 3 : 14))
  }
  const birchMap = new THREE.CanvasTexture(paper)
  birchMap.colorSpace = THREE.SRGBColorSpace
  for (const t of [barkMap, birchMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping
  const bark = new THREE.MeshStandardMaterial({ map: barkMap, color: 0xb9b2ab, roughness: 0.95, emissive: 0xffe0c0, emissiveMap: barkMap, emissiveIntensity: LOOK.lamps ? 0.035 : 0 })
  const white = new THREE.MeshStandardMaterial({ map: birchMap, roughness: 0.85 })
  const twig = foliage(twigTexture('twig'), 0.05, true)
  const droop = foliage(twigTexture('droop'), 0.09, true)
  const needle = foliage(twigTexture('needle'), 0.03, false)
  const needles = mergeGeometries(Array.from({ length: 120 }, (_, i) => {
    const y = i / 120
    const r = (1 - y) * 2.4 * (0.5 + random() * 0.5)
    const size = 0.34 + (1 - y) * 1.9
    const g = new THREE.PlaneGeometry(size, size).rotateX(-1.05 + random() * 0.5).rotateY(1.57 - i * 2.4).translate(Math.cos(i * 2.4) * r, 0.7 + y * 10.6, Math.sin(i * 2.4) * r)
    const [n, position] = [g.getAttribute('normal'), g.getAttribute('position')]
    for (let k = 0; k < 4; k++) n.setXYZ(k, ...new THREE.Vector3(position.getX(k), 0.05 + Math.hypot(position.getX(k), position.getZ(k)) * 0.55, position.getZ(k)).normalize().toArray())
    return g
  }))
  const shrub = mergeGeometries(Array.from({ length: 11 }, () => card(new THREE.Vector3((random() - 0.5) * 0.7, 0, (random() - 0.5) * 0.7), new THREE.Vector3(random() - 0.5, 1.1, random() - 0.5), 1.3 + random() * 0.6, 0.5)))
  const trunk = limb(new THREE.Vector3(), new THREE.Vector3(0, 3.2, 0), 0.17, 0.1, 9)
  const [poplar, aspen, birch] = [bareTree(false), bareTree(false), bareTree(true)]
  const booth = new THREE.Scene()
  const lens = new THREE.OrthographicCamera(-6, 6, 12.6, -0.2, 0.1, 40)
  lens.position.z = 20
  for (const [name, leaves, leafMap, wood, woodMap] of [['poplar', poplar[0], twig.map, poplar[1], barkMap], ['aspen', aspen[0], twig.map, aspen[1], barkMap], ['birch', birch[0], droop.map, birch[1], birchMap], ['spruce', needles, needle.map, trunk, barkMap]] as const) {
    const photo = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 })
    booth.clear()
    booth.add(new THREE.Mesh(leaves, new THREE.MeshBasicMaterial({ map: leafMap, alphaTest: 0.3, side: THREE.DoubleSide })), new THREE.Mesh(wood, new THREE.MeshBasicMaterial({ map: woodMap, color: 0xb9b2ab })))
    renderer.setRenderTarget(photo)
    renderer.setClearColor(0x2a211e, 0)
    renderer.clear()
    renderer.render(booth, lens)
    renderer.setRenderTarget(null)
    photo.texture.anisotropy = 8
    const cross = mergeGeometries([0, 1].map((k) => new THREE.PlaneGeometry(12, 12.8).translate(0, 6.2, 0).rotateY(k * Math.PI / 2)))
    const up = cross.getAttribute('normal')
    for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0)
    const flat = foliage(photo.texture, 0.02, true)
    if (name === 'spruce') flat.color.set(0xffffff)
    scatter(scene, cross, flat, spots[name], false, 560, TREES)
  }
  scatter(scene, poplar[0], twig, spots.poplar)
  scatter(scene, poplar[1], bark, spots.poplar)
  scatter(scene, aspen[0], twig, spots.aspen)
  scatter(scene, aspen[1], bark, spots.aspen)
  if (LOOK.bare) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const lg = c.getContext('2d')!
    for (let i = 0; i < 46; i++) {
      lg.save()
      lg.translate(24 + random() * 208, 24 + random() * 208)
      lg.rotate(random() * 6.3)
      lg.fillStyle = `hsl(${46 + random() * 40} ${34 + random() * 30}% ${26 + random() * 30}%)`
      lg.beginPath()
      lg.moveTo(-15, 0)
      lg.quadraticCurveTo(0, -13, 17, 0)
      lg.quadraticCurveTo(0, 13, -15, 0)
      lg.fill()
      lg.restore()
    }
    const leafMap = new THREE.CanvasTexture(c)
    leafMap.colorSpace = THREE.SRGBColorSpace
    const leaf = foliage(leafMap, 0.07, false)
    leaf.side = THREE.DoubleSide
    const source = aspen[0].getAttribute('position')
    const [crown, sparse] = [[620, 1], [130, 2.1]].map(([cards, scale]) => mergeGeometries(Array.from({ length: cards }, () => {
      const [i, k] = [Math.floor(random() * (source.count / 4)) * 4, random()]
      const [a, b] = [0, 3].map((v) => new THREE.Vector3().fromBufferAttribute(source, i + v))
      const p = a.lerp(b, 0.15 + k * 0.7).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.1))
      const size = (0.55 + random() * 0.45) * scale
      const g = new THREE.PlaneGeometry(size, size).rotateX(random() * 3).rotateY(random() * 6.3).translate(p.x, p.y, p.z)
      const normal = new THREE.Vector3(p.x, (p.y - 5.5) * 0.7 + 0.5, p.z).normalize()
      for (let v = 0; v < 4; v++) g.getAttribute('normal').setXYZ(v, normal.x, normal.y, normal.z)
      return g
    })))
    const here = yardPoint(0, 8)
    const close = (m: THREE.Matrix4) => Math.hypot(m.elements[12] - here.x, m.elements[14] - here.z) < 45
    const leafy = [...spots.aspen, ...spots.poplar]
    scatter(scene, crown, leaf, leafy.filter(close))
    scatter(scene, sparse, leaf, leafy.filter((m) => !close(m)))
    const litter: THREE.Matrix4[] = []
    for (let i = 0; i < 900; i++) {
      const p = yardPoint(-14 + random() * 28, 2 + random() ** 1.5 * 19, 0.012)
      litter.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.57 + (random() - 0.5) * 0.4, 0, random() * 6.3)), new THREE.Vector3(1, 1, 1).multiplyScalar(0.5 + random() * 0.7)))
    }
    const single = new THREE.PlaneGeometry(0.16, 0.16)
    const suv = single.getAttribute('uv')
    for (let i = 0; i < 4; i++) suv.setXY(i, 0.4 + suv.getX(i) * 0.16, 0.4 + suv.getY(i) * 0.16)
    scatter(scene, single, new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }), litter, false)
  }
  const chalk = new THREE.MeshStandardMaterial({ color: 0x9d988c, roughness: 0.95 })
  const streets = map.roads.filter((r) => ['secondary', 'tertiary', 'residential'].includes(r.kind)).flatMap((r) => r.pts.slice(1).flatMap((b, i) => Array.from({ length: Math.ceil(Math.hypot(b[0] - r.pts[i][0], b[1] - r.pts[i][1]) / 8) }, (_, k, n = Math.ceil(Math.hypot(b[0] - r.pts[i][0], b[1] - r.pts[i][1]) / 8)) => [r.pts[i][0] + ((b[0] - r.pts[i][0]) * k) / n, r.pts[i][1] + ((b[1] - r.pts[i][1]) * k) / n])))
  const curbs = new Map<string, number[][]>()
  for (const p of streets) {
    const key = `${Math.floor(p[0] / 15)},${Math.floor(p[1] / 15)}`
    if (!curbs.has(key)) curbs.set(key, [])
    curbs.get(key)!.push(p)
  }
  for (const [cuff, list] of [[aspen[2], spots.aspen], [poplar[2], spots.poplar]] as const) scatter(scene, cuff, chalk, list.filter((m) => {
    const [i, j] = [Math.floor(m.elements[12] / 15), Math.floor(m.elements[14] / 15)]
    return [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => curbs.get(`${i + a},${j + b}`)?.some(([x, z]) => Math.hypot(x - m.elements[12], z - m.elements[14]) < 15)))
  }), false, 55)
  scatter(scene, birch[0], droop, spots.birch)
  scatter(scene, birch[1], white, spots.birch)
  scatter(scene, needles, needle, spots.spruce)
  scatter(scene, trunk, bark, spots.spruce)

  const lamps: THREE.Matrix4[] = []
  for (const r of map.roads) {
    const main = r.name === 'улица Грибоедова'
    if (!main && !['secondary', 'tertiary', 'residential', 'service'].includes(r.kind)) continue
    let next = main ? 12 : 16
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      for (let gap = 6; next < len; next += gap) {
        gap = 6
        const swap = main && !r.oneway && Math.round(next / 23) % 2 ? -1 : 1
        const off = swap * (r.width / 2 + 0.9) * (ground.at(a[0] + d[0] * next - d[1] * (r.width / 2 + 0.9), a[1] + d[1] * next + d[0] * (r.width / 2 + 0.9)) & 5 ? -1 : 1)
        const x = a[0] + d[0] * next - d[1] * off
        const z = a[1] + d[1] * next + d[0] * off
        if (!within(x, z, 6) || along(x, z).gap < 6 || ground.at(x, z) & 5 || lamps.some((m) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < (main ? 20 : 24))) continue
        if (LOOK.homes && Math.hypot(x - yardPoint(0, 10).x, z - yardPoint(0, 10).z) < 24) continue
        gap = main ? (r.oneway ? 32 : 23) : 38
        lamps.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(d[1], -d[0]) + (off < 0 ? Math.PI : 0)), new THREE.Vector3(1, 1, 1)))
        world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.16).setTranslation(x, height(x, z) + 4, z))
      }
      next -= len
    }
  }
  posts.push(...lamps.map((m) => new THREE.Vector3().setFromMatrixPosition(m)))
  for (const [line, off] of [[west.street, 8.7], [west.avenue, 12]] as const) for (let i = 5; i < line.length - 3; i += 5) {
    const side = (i / 5) % 2 ? 1 : -1
    const d = [line[i + 1][0] - line[i - 1][0], line[i + 1][1] - line[i - 1][1]].map((v) => v / Math.hypot(line[i + 1][0] - line[i - 1][0], line[i + 1][1] - line[i - 1][1]))
    const [x, z] = [line[i][0] - d[1] * off * side, line[i][1] + d[0] * off * side]
    if (within(x, z) || aside(x, z, 6, 2) < 2.6 || aside(x, z, 14, off > 9 ? 0 : 1) < (off > 9 ? 8 : 11.4)) continue
    lamps.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(d[1], -d[0]) + (side < 0 ? Math.PI : 0)), new THREE.Vector3(1, 1, 1)))
    world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.16).setTranslation(x, height(x, z) + 4, z))
  }
  for (const [u, v] of [[14, 14], [45, 14], [72, 14], [24, 32], [54, 32]]) {
    const p = dkPoint(u, v)
    lamps.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.58), new THREE.Vector3(1, 0.85, 1)))
    world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.16).setTranslation(p.x, 4, p.z))
  }
  for (const [s, side] of [[37, -6], [84, 6.5]]) {
    const [p, q] = [SLIDE[s], SLIDE[s + 1]]
    const at = new THREE.Vector3(p.x - (q.z - p.z) * side, 0, p.z + (q.x - p.x) * side)
    at.y = height(at.x, at.z)
    lamps.push(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(p.x - at.x, p.z - at.z)), new THREE.Vector3(1, 0.8, 1)))
    world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.16).setTranslation(at.x, at.y + 4, at.z))
  }
  for (const m of lamps) lights.push({ at: new THREE.Vector3(0, 8.6, 1.95).applyMatrix4(m), power: 230, reach: 34, tone: [1, 0.62, 0.32] })
  const pole = mergeGeometries([
    new THREE.CylinderGeometry(0.09, 0.16, 8.6, 8).translate(0, 4.3, 0),
    new THREE.CylinderGeometry(0.045, 0.045, 1.9, 6).rotateX(1.35).translate(0, 8.75, 0.85),
  ])
  const head = new THREE.BoxGeometry(0.26, 0.12, 0.62).translate(0, 8.93, 1.95)
  const bulb = new THREE.BoxGeometry(0.2, 0.05, 0.5).translate(0, 8.85, 1.95)
  for (const [geometry, material] of [
    [pole, new THREE.MeshStandardMaterial({ color: 0x8b8880, roughness: 0.85 })],
    [head, new THREE.MeshStandardMaterial({ color: 0x55524e, roughness: 0.6 })],
    [bulb, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb45e, emissiveIntensity: 9 })],
  ] as const) scatter(scene, geometry, material, lamps, geometry === pole, geometry === bulb ? 700 : 320)
  const wire: number[] = []
  const sparks: THREE.Matrix4[] = []
  if (!LOOK.bare) lamps.forEach((m, i) => {
    const [a, aim] = [new THREE.Vector3().setFromMatrixPosition(m), new THREE.Vector3().setFromMatrixColumn(m, 2)]
    const b = lamps.slice(i + 1).map((other) => new THREE.Vector3().setFromMatrixPosition(other)).filter((p) => p.distanceTo(a) > 14 && p.distanceTo(a) < 48 && p.clone().sub(a).setY(0).normalize().dot(aim) > 0.93)[0]
    if (!b) return
    const count = Math.round(a.distanceTo(b) / 0.4)
    for (let k = 0; k < count; k++) {
      const [p, q] = [k, k + 1].map((n) => a.clone().lerp(b, n / count).add(new THREE.Vector3(0, 7.2 - Math.sin((n / count) * Math.PI) * 1.1, 0)))
      wire.push(...p.toArray(), ...q.toArray())
      sparks.push(new THREE.Matrix4().makeTranslation(p.x, p.y - 0.06, p.z))
    }
  })
  scatter(scene, new THREE.OctahedronGeometry(0.045), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffd08a, emissiveIntensity: 7 }), sparks, false, 260)
  for (let i = 1; i < lamps.length - 5; i++) {
    const a = new THREE.Vector3().setFromMatrixPosition(lamps[i - 1])
    const b = new THREE.Vector3().setFromMatrixPosition(lamps[i])
    if (a.distanceTo(b) > 48) continue
    for (const h of [7.6, 7.9]) for (let k = 0; k < 10; k++) for (const t of [k / 10, (k + 1) / 10]) {
      wire.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + h - Math.sin(t * Math.PI) * 0.7, a.z + (b.z - a.z) * t)
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: 0x15120f })))

  for (const [id, text, back, ink] of [[758174394, 'ЛЮКС ВОДА', '#1b3f9c', '#ffffff']] as const) {
    const kiosk = map.buildings.find((b) => b.id === id)!
    const floor = Math.max(...kiosk.pts.map((p) => height(p[0], p[1])))
    const water = signTexture(text, back, ink, 1024, 128)
    kiosk.pts.forEach((p, i) => {
      const q = kiosk.pts[(i + 1) % kiosk.pts.length]
      const len = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (len < 3) return
      const n = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len]
      const board = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.18), new THREE.MeshStandardMaterial({ map: water, emissiveMap: water, emissive: 0xffffff, emissiveIntensity: 0.9 }))
      board.position.set((p[0] + q[0]) / 2 + n[0] * 0.1, floor + 3.4, (p[1] + q[1]) / 2 + n[1] * 0.1)
      board.rotation.y = Math.atan2(n[0], n[1])
      scene.add(board)
    })
  }

  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.55, metalness: 0.3 })
  const curb = new THREE.MeshStandardMaterial({ color: 0x6f7274, roughness: 0.95 })
  const pane = new THREE.MeshStandardMaterial({ color: 0x9fb4bb, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.2, depthWrite: false })
  const advert = ['ЯРМАРКА|НА ХИММАШЕ', 'ЕКАТЕРИНБУРГ|ЗИМА 2027', 'КАТОК|У ДК'].map((text, i) => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 400
    const g = c.getContext('2d')!
    const back = g.createLinearGradient(0, 0, 256, 400)
    back.addColorStop(0, ['#d8325f', '#2a4fb0', '#1f8f86'][i])
    back.addColorStop(1, ['#6a1f7a', '#123062', '#17406a'][i])
    g.fillStyle = back
    g.fillRect(0, 0, 256, 400)
    g.fillStyle = 'rgba(255,255,255,.16)'
    for (let k = 0; k < 7; k++) g.fillRect(0, 150 + k * 34, 40 + ((k * 67) % 190), 14)
    g.fillStyle = '#ffffff'
    g.textAlign = 'center'
    text.split('|').forEach((line, k) => {
      g.font = '40px Oswald, Arial'
      g.font = `${Math.min(46, (40 * 220) / g.measureText(line).width)}px Oswald, Arial`
      g.fillText(line, 128, 70 + k * 52)
    })
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.55 })
  })
  for (const [x, z, face, name] of [...SHELTERS, POST]) {
    const stop = new THREE.Group()
    stop.position.set(x, height(x, z), z)
    stop.rotation.y = face
    const add = (w: number, h: number, d: number, px: number, py: number, pz: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
      mesh.position.set(px, py, pz)
      mesh.castShadow = material !== pane
      mesh.receiveShadow = true
      stop.add(mesh)
    }
    const plate = document.createElement('canvas')
    plate.width = 256
    plate.height = 384
    const pg = plate.getContext('2d')!
    pg.fillStyle = '#1b4fa3'
    pg.fillRect(0, 0, 256, 384)
    pg.fillStyle = '#ffffff'
    pg.fillRect(28, 28, 200, 190)
    pg.fillRect(14, 300, 228, 70)
    pg.fillStyle = '#16181a'
    pg.beginPath()
    pg.roundRect(66, 58, 124, 120, 14)
    pg.fill()
    for (const wheel of [82, 150]) pg.fillRect(wheel, 176, 24, 16)
    pg.fillStyle = '#ffffff'
    pg.fillRect(78, 74, 100, 48)
    for (const lamp of [80, 158]) pg.fillRect(lamp, 146, 18, 12)
    pg.textAlign = 'center'
    pg.font = '40px Oswald, Arial'
    pg.font = `${Math.min(44, (40 * 230) / pg.measureText(name).width)}px Oswald, Arial`
    pg.fillText(name, 128, 270)
    pg.fillStyle = '#16181a'
    for (let k = 0; k < 3; k++) pg.fillRect(26, 312 + k * 18, 120 + ((k * 53) % 80), 8)
    const print = new THREE.CanvasTexture(plate)
    print.colorSpace = THREE.SRGBColorSpace
    print.anisotropy = 8
    add(0.62, 0.93, 0.04, -3.9, 2.55, 0.9, new THREE.MeshStandardMaterial({ map: print, emissiveMap: print, emissive: 0xffffff, emissiveIntensity: 0.22 }))
    add(0.07, 3.4, 0.07, -3.9, 1.4, 0.86, dark)
    if (name === POST[3]) {
      scene.add(stop)
      continue
    }
    add(5.6, 0.16, 2, 0, 2.55, 0.1, dark)
    add(6, 0.8, 2.4, 0, -0.34, 0.2, curb)
    for (const px of [-2.7, -0.9, 0.9, 2.7]) add(0.09, 2.5, 0.09, px, 1.25, -0.75, dark)
    for (const px of [-2.7, 2.7]) add(0.09, 2.5, 0.09, px, 1.25, 0.95, dark)
    add(5.3, 2.1, 0.03, 0, 1.4, -0.75, pane)
    add(0.03, 2.1, 1.6, -2.7, 1.4, 0.1, pane)
    add(0.1, 1.9, 1.3, 2.7, 1.4, 0.1, dark)
    add(0.12, 1.75, 1.15, 2.7, 1.4, 0.1, advert[0])
    advert.slice(1).forEach((m, i) => add(1.1, 1.7, 0.06, i * 1.8, 1.4, -0.7, m))
    add(3.2, 0.06, 0.4, -0.6, 0.5, -0.4, dark)
    for (const y of [0.78, 0.94]) add(3.2, 0.09, 0.04, -0.6, y, -0.6, dark)
    for (const px of [-2, 0.8]) add(0.06, 0.48, 0.36, px, 0.25, -0.4, dark)
    add(0.45, 0.8, 0.45, 3.6, 0.4, 0.3, dark)
    scene.add(stop)
    lights.push({ at: new THREE.Vector3(x, height(x, z) + 2.4, z), power: 22, reach: 9, tone: [0.9, 0.95, 1] })
    world.createCollider(RAPIER.ColliderDesc.cuboid(2.75, 1.3, 0.1).setTranslation(x - Math.sin(face) * 0.75, height(x, z) + 1.3, z - Math.cos(face) * 0.75).setRotation(stop.quaternion))
  }

  const lace = document.createElement('canvas')
  lace.width = 1024
  lace.height = 512
  const lg = lace.getContext('2d')!
  lg.scale(4, 4)
  lg.strokeStyle = '#ffffff'
  lg.lineWidth = 7
  lg.strokeRect(3, 6, 250, 116)
  for (let i = 0; i < 4; i++) {
    lg.beginPath()
    lg.arc(32 + i * 64, 122, 44, Math.PI, 0)
    lg.stroke()
    lg.beginPath()
    lg.arc(64 + i * 64, 6, 30, 0, Math.PI)
    lg.stroke()
    lg.beginPath()
    lg.moveTo(32 + i * 64, 6)
    lg.lineTo(32 + i * 64, 122)
    lg.stroke()
  }
  const laceMap = new THREE.CanvasTexture(lace)
  laceMap.anisotropy = 8
  const panels: THREE.Matrix4[] = []
  for (const r of map.roads) {
    if (r.name !== 'улица Грибоедова') continue
    for (const side of r.oneway ? [1] : [1, -1]) for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const off = side * (r.width / 2 + (r.oneway ? 0.55 : 1.9))
      if (!r.oneway && (a[1] > 560 || a[1] < 180)) continue
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-d[1], d[0]))
      for (let s = 1; s < len - 0.5; s += 2) {
        const x = a[0] + d[0] * s + d[1] * off
        const z = a[1] + d[1] * s - d[0] * off
        if (!within(x, z, 6) || SHELTERS.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 7.5) || built.clearings.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r) || ground.at(x, z) || ground.at(x + d[0], z + d[1]) || ground.at(x - d[0], z - d[1]) || panels.some((m) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 1.85)) continue
        const y = height(x, z)
        const lean = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope(x, z, d[0], d[1])))
        if (r.oneway && Math.sin(x * 0.09 + z * 0.13) > -0.3) spots.bush.push(new THREE.Matrix4().compose(new THREE.Vector3(x + d[1] * 1.1, height(x + d[1] * 1.1, z - d[0] * 1.1) - 0.05, z - d[0] * 1.1), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6), new THREE.Vector3(0.7, 0.55 + random() * 0.3, 0.7)))
        panels.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.52, z), lean, new THREE.Vector3(1, 1, 1)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.5, 0.05).setTranslation(x, y + 0.5, z).setRotation(lean))
      }
    }
  }
  scatter(scene, new THREE.PlaneGeometry(2, 0.95), new THREE.MeshStandardMaterial({ color: 0x8f959a, alphaMap: laceMap, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.2 }), panels, true, 160)

  scatter(scene, shrub, twig, spots.bush, false)

  const barsCanvas = document.createElement('canvas')
  barsCanvas.width = barsCanvas.height = 512
  const bg = barsCanvas.getContext('2d')!
  bg.fillStyle = '#ffffff'
  for (let i = 0; i < 16; i++) {
    bg.fillRect(12 + i * 32, 22, 8, 490)
    bg.beginPath()
    bg.moveTo(8 + i * 32, 26)
    bg.lineTo(16 + i * 32, 0)
    bg.lineTo(24 + i * 32, 26)
    bg.fill()
  }
  for (const y of [60, 430]) bg.fillRect(0, y, 512, 16)
  bg.fillRect(0, 0, 14, 512)
  const barsMap = new THREE.CanvasTexture(barsCanvas)
  barsMap.anisotropy = 8
  const spans: Record<string, THREE.Matrix4[]> = { fence: [], wall: [], retaining_wall: [] }
  const own = [[-297, 838, 60], [-110, 615, 62], [1112, -262, 48], [-3, 43, 60]]
  for (const { kind, pts } of land.walls) for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 0.6) continue
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-d[1], d[0]))
    const count = Math.max(1, Math.round(len / 2.5))
    if (kind === 'fence' && panels.some((m) => Math.hypot(m.elements[12] - (a[0] + b[0]) / 2, m.elements[14] - (a[1] + b[1]) / 2) < 7)) continue
    for (let k = 0; k < count; k++) {
      const s = ((k + 0.5) / count) * len
      const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
      if (!within(x, z, 6) || along(x, z).gap < 8 || own.some(([ox, oz, r]) => Math.hypot(ox - x, oz - z) < r) || ground.at(x, z) & 7 || (ground.at(x + d[0] * 1.2, z + d[1] * 1.2) | ground.at(x - d[0] * 1.2, z - d[1] * 1.2)) & 2) continue
      const lean = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope(x, z, d[0], d[1])))
      const tall = kind === 'fence' ? 1.7 : kind === 'wall' ? 2.2 : 0.9
      spans[kind].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), lean, new THREE.Vector3(len / count / 2.5, 1, 1)))
      world.createCollider(RAPIER.ColliderDesc.cuboid(len / count / 2, tall / 2, 0.08).setTranslation(x, height(x, z) + tall / 2, z).setRotation(lean))
    }
  }
  scatter(scene, new THREE.PlaneGeometry(2.5, 1.7).translate(0, 0.86, 0), new THREE.MeshStandardMaterial({ color: 0x2c3a35, alphaMap: barsMap, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.4 }), spans.fence, true, 130)
  const slabs = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/concrete_wall_008_diff.webp`)
  slabs.colorSpace = THREE.SRGBColorSpace
  const block = new THREE.MeshStandardMaterial({ map: slabs, color: 0xd6d2ca, roughness: 0.95 })
  const plate = mergeGeometries([new THREE.BoxGeometry(2.46, 2.2, 0.14).translate(0, 1.1, 0), new THREE.BoxGeometry(0.22, 2.35, 0.24).translate(-1.25, 1.17, 0)])
  scatter(scene, plate, block, spans.wall, true, 220)
  scatter(scene, new THREE.BoxGeometry(2.52, 1.3, 0.4).translate(0, 0.25, 0), block, spans.retaining_wall, true, 220)

  const drive = map.roads.filter((r) => ['primary', 'secondary', 'tertiary', 'residential', ...(loaded ? ['unclassified'] : [])].includes(r.kind))
  const beside = (x: number, z: number) => {
    let best = { gap: 1e9, d: [1, 0], width: 7, x, z, name: '' }
    for (const r of drive as Street[]) for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const t = THREE.MathUtils.clamp((x - a[0]) * d[0] + (z - a[1]) * d[1], 0, len)
      const [px, pz] = [a[0] + d[0] * t, a[1] + d[1] * t]
      const gap = Math.hypot(px - x, pz - z)
      if (gap < best.gap) best = { gap, d, width: r.widths?.[i] ?? r.width, x: px, z: pz, name: r.name }
    }
    return best
  }
  const board = document.createElement('canvas')
  board.width = board.height = 256
  const cg = board.getContext('2d')!
  cg.fillStyle = '#d9e021'
  cg.fillRect(0, 0, 256, 256)
  cg.fillStyle = '#1458b8'
  cg.fillRect(26, 26, 204, 204)
  cg.fillStyle = '#ffffff'
  cg.beginPath()
  cg.moveTo(128, 46)
  cg.lineTo(212, 204)
  cg.lineTo(44, 204)
  cg.fill()
  cg.strokeStyle = cg.fillStyle = '#101418'
  cg.lineWidth = 11
  cg.lineCap = 'round'
  cg.beginPath()
  cg.arc(130, 92, 9, 0, 7)
  cg.fill()
  for (const [x0, y0, x1, y1] of [[128, 108, 124, 146], [124, 146, 104, 184], [124, 146, 146, 184], [127, 114, 106, 134], [127, 114, 150, 132]]) {
    cg.beginPath()
    cg.moveTo(x0, y0)
    cg.lineTo(x1, y1)
    cg.stroke()
  }
  for (let i = 0; i < 4; i++) cg.fillRect(70 + i * 32, 192, 18, 9)
  const crossMap = new THREE.CanvasTexture(board)
  crossMap.colorSpace = THREE.SRGBColorSpace
  const poles: Record<string, THREE.Matrix4[]> = { crossing: [], signal: [] }
  const zebra: THREE.Matrix4[] = []
  const heads: THREE.Matrix4[][] = [[], []]
  for (const [kind, x, z, , turn] of land.points as [string, number, number, string, number?][]) {
    if (kind === 'bus_stop' || !within(x, z, 8)) continue
    const road = beside(x, z)
    if (road.gap > 6) continue
    if (kind === 'crossing' && !zebra.some((m) => Math.hypot(m.elements[12] - road.x, m.elements[14] - road.z) < 5)) {
      const count = Math.floor(road.width / 0.95)
      for (let i = 0; i < count; i++) {
        const o = (i - (count - 1) / 2) * 0.95
        const isle = built.crossings.find((c) => Math.hypot(c.x - road.x, c.z - road.z) < 1)?.isle ?? 0
        if (isle && Math.abs(o) < isle / 2 + 0.2) continue
        const [px, pz] = [road.x - road.d[1] * o, road.z + road.d[0] * o]
        zebra.push(new THREE.Matrix4().compose(new THREE.Vector3(px, height(px, pz) + 0.022 + lift(px, pz) * 1.2, pz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(road.d[0], road.d[1])).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -slope(px, pz, road.d[0], road.d[1]))), new THREE.Vector3(1, 1, 1)))
      }
    }
    const group = turn ?? (/Грибоедова|Инженерная/.test(road.name) ? 0 : 1)
    if (kind !== 'crossing') signals.push({ x: road.x, z: road.z, d: road.d, group })
    for (const side of [-1, 1]) {
      const off = road.width / 2 + 1
      const [px, pz] = [road.x - road.d[1] * off * side + road.d[0] * side * 1.6, road.z + road.d[0] * off * side + road.d[1] * side * 1.6]
      if (ground.at(px, pz) & 5) continue
      const list = poles[kind === 'crossing' ? 'crossing' : 'signal']
      if (list.some((m) => Math.hypot(m.elements[12] - px, m.elements[14] - pz) < 5)) continue
      list.push(new THREE.Matrix4().compose(new THREE.Vector3(px, height(px, pz) + lift(px, pz), pz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(road.d[0] * side, road.d[1] * side)), new THREE.Vector3(1, 1, 1)))
      if (kind !== 'crossing') heads[group].push(list.at(-1)!)
      world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.08).setTranslation(px, height(px, pz) + 1.5, pz))
    }
  }
  const worn = document.createElement('canvas')
  worn.width = 64
  worn.height = 512
  const og = worn.getContext('2d')!
  og.fillStyle = '#dcdcdc'
  og.fillRect(0, 0, 64, 512)
  for (let i = 0; i < 900; i++) {
    og.fillStyle = `rgba(0,0,0,${random() * 0.5})`
    og.fillRect(random() * 64, random() * 512, 1 + random() * 7, 2 + random() * 26)
  }
  const chalked = new THREE.MeshStandardMaterial({ color: 0xf1ead6, alphaMap: new THREE.CanvasTexture(worn), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.8 })
  chalked.defines!.CLEAN = ''
  const swept = new THREE.MeshStandardMaterial({ color: 0x24262a, alphaMap: chalked.alphaMap, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.9 })
  swept.defines!.CLEAN = ''
  scatter(scene, new THREE.PlaneGeometry(1.05, 4.2).rotateX(-Math.PI / 2), swept, zebra, false, 120)
  scatter(scene, new THREE.PlaneGeometry(0.46, 3.6).rotateX(-Math.PI / 2), chalked, zebra, false, 120)

  const signs: [string, THREE.Matrix4[], (g: CanvasRenderingContext2D) => void][] = [
    ['stop', [], (g) => {
      g.fillStyle = '#c4202a'
      g.beginPath()
      g.arc(128, 128, 122, 0, 7)
      g.fill()
      g.fillStyle = '#1d4fa8'
      g.beginPath()
      g.arc(128, 128, 94, 0, 7)
      g.fill()
      g.strokeStyle = '#c4202a'
      g.lineWidth = 26
      g.beginPath()
      g.moveTo(58, 58)
      g.lineTo(198, 198)
      g.stroke()
    }],
    ['pace', [], (g) => {
      g.fillStyle = '#c4202a'
      g.beginPath()
      g.arc(128, 128, 122, 0, 7)
      g.fill()
      g.fillStyle = '#f4f4f0'
      g.beginPath()
      g.arc(128, 128, 94, 0, 7)
      g.fill()
      g.fillStyle = '#16181a'
      g.font = '124px Oswald'
      g.textAlign = 'center'
      g.fillText('40', 128, 174)
    }],
    ['major', [], (g) => {
      g.translate(128, 128)
      g.rotate(Math.PI / 4)
      g.fillStyle = '#f4f4f0'
      g.fillRect(-88, -88, 176, 176)
      g.fillStyle = '#e8a412'
      g.fillRect(-62, -62, 124, 124)
    }],
  ]
  let turnOf = 0
  for (const r of drive.filter((r) => /Грибоедова|Орденоносцев|Инженерная/.test(r.name))) for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 26) continue
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = 13; s < len - 8; s += 74) {
      const [x, z] = [a[0] + d[0] * s - d[1] * (r.width / 2 + 1.1), a[1] + d[1] * s + d[0] * (r.width / 2 + 1.1)]
      if (!within(x, z, 8) || ground.at(x, z) & 5 || SHELTERS.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 8) || lamps.some((m) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 3)) continue
      signs[turnOf++ % 3][1].push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-d[0], -d[1])), new THREE.Vector3(1, 1, 1)))
      world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.06).setTranslation(x, height(x, z) + 1.5, z))
    }
  }
  const zinc = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.5, metalness: 0.5 })
  const coal = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.5 })
  const stem = new THREE.CylinderGeometry(0.035, 0.04, 3.3, 8).translate(0, 1.65, 0)
  scatter(scene, stem, zinc, [...poles.crossing, ...poles.signal, ...signs.flatMap((sign) => sign[1])], true, 160)
  for (const [, list, draw] of signs) {
    const disc = document.createElement('canvas')
    disc.width = disc.height = 256
    draw(disc.getContext('2d')!)
    const discMap = new THREE.CanvasTexture(disc)
    const tin = document.createElement('canvas')
    tin.width = tin.height = 256
    const ig = tin.getContext('2d')!
    ig.drawImage(disc, 0, 0)
    ig.globalCompositeOperation = 'source-in'
    ig.fillStyle = '#7d8286'
    ig.fillRect(0, 0, 256, 256)
    ig.globalCompositeOperation = 'source-atop'
    ig.fillStyle = '#5c6165'
    for (const y of [84, 160]) ig.fillRect(0, y, 256, 12)
    const tinMap = new THREE.CanvasTexture(tin)
    tinMap.colorSpace = THREE.SRGBColorSpace
    discMap.colorSpace = THREE.SRGBColorSpace
    discMap.anisotropy = 8
    scatter(scene, new THREE.PlaneGeometry(0.68, 0.68).translate(0, 2.9, 0.05), new THREE.MeshStandardMaterial({ map: discMap, alphaTest: 0.5, emissiveMap: discMap, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.4 }), list, false, 170)
    scatter(scene, new THREE.PlaneGeometry(0.66, 0.66).rotateY(Math.PI).translate(0, 2.9, 0.04), new THREE.MeshStandardMaterial({ map: tinMap, alphaTest: 0.5, roughness: 0.55, metalness: 0.3 }), list, false, 120)
  }
  scatter(scene, mergeGeometries([new THREE.PlaneGeometry(0.9, 0.9).translate(0, 2.75, 0.05), new THREE.PlaneGeometry(0.9, 0.9).rotateY(Math.PI).translate(0, 2.75, -0.05)]), new THREE.MeshStandardMaterial({ map: crossMap, emissiveMap: crossMap, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.4 }), poles.crossing, false, 190)
  scatter(scene, mergeGeometries([new THREE.BoxGeometry(0.34, 1, 0.24).translate(0, 2.9, 0.1), ...[0, 1, 2].map((k) => new THREE.CylinderGeometry(0.15, 0.15, 0.2, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 3.21 - k * 0.31, 0.3))]), coal, poles.signal, true, 190)
  heads.forEach((list, group) => [0xff0a05, 0xff8a08, 0x08f070].forEach((color, k) => {
    const lens = new THREE.MeshStandardMaterial({ color: 0x101010, emissive: color })
    lens.userData.look = true
    bulbs[group].push(lens)
    scatter(scene, new THREE.CircleGeometry(0.115, 18).translate(0, 3.21 - k * 0.31, 0.225), lens, list, false, 320)
  }))

  for (const [x, z, text, back, ink] of [[-196, 697, 'С НОВЫМ|2027 ГОДОМ!', '#b51f2a', '#ffffff'], [-108, 452, 'ХИММАШ|НАШ РАЙОН', '#1c4f9a', '#ffffff'], [-128, 402, 'ШИНОМОНТАЖ|ОРДЕНОНОСЦЕВ 1', '#e7b81c', '#1a1a1a'], [862, -92, 'УРАЛХИММАШ|ПРИГЛАШАЕТ НА РАБОТУ', '#17406a', '#ffffff']] as const) {
    const road = beside(x, z)
    const face = document.createElement('canvas')
    face.width = 1024
    face.height = 512
    const fg = face.getContext('2d')!
    const wash = fg.createLinearGradient(0, 0, 1024, 512)
    wash.addColorStop(0, back)
    wash.addColorStop(1, '#0d1420')
    fg.fillStyle = wash
    fg.fillRect(0, 0, 1024, 512)
    fg.fillStyle = 'rgba(255,255,255,.08)'
    for (let i = 0; i < 9; i++) {
      fg.beginPath()
      fg.arc(700 + random() * 300, random() * 512, 30 + random() * 130, 0, 7)
      fg.fill()
    }
    fg.fillStyle = ink
    text.split('|').forEach((line, i) => {
      fg.font = '120px "Russo One"'
      fg.font = `${Math.min(i ? 84 : 130, (120 * 900) / fg.measureText(line).width)}px "Russo One"`
      fg.fillText(line, 60, 220 + i * 130)
    })
    const faceMap = new THREE.CanvasTexture(face)
    faceMap.colorSpace = THREE.SRGBColorSpace
    faceMap.anisotropy = 8
    const stand = new THREE.Group()
    stand.position.set(x, height(x, z), z)
    stand.rotation.y = Math.atan2(road.d[0], road.d[1]) + 0.25
    const poster = new THREE.MeshStandardMaterial({ map: faceMap, emissiveMap: faceMap, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.6 })
    for (const [geometry, material] of [
      [new THREE.PlaneGeometry(5.8, 2.8).translate(0, 4.6, 0.16), poster], [new THREE.PlaneGeometry(5.8, 2.8).rotateY(Math.PI).translate(0, 4.6, -0.16), poster],
      [new THREE.BoxGeometry(6.1, 3.1, 0.3).translate(0, 4.6, 0), zinc], [new THREE.CylinderGeometry(0.16, 0.2, 3.2, 12).translate(0, 1.6, 0), zinc], [new THREE.BoxGeometry(1.3, 0.4, 1.3).translate(0, 0.1, 0), block],
    ] as const) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = mesh.receiveShadow = true
      stand.add(mesh)
    }
    scene.add(stand)
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.6, 0.25).setTranslation(x, height(x, z) + 1.6, z))
  }

  const seats: THREE.Matrix4[] = []
  const main = map.roads.filter((r) => r.name === 'улица Грибоедова').flatMap((r) => r.pts)
  for (const r of map.roads) {
    if (r.kind !== 'footway') continue
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      for (let s = 9; s < len - 4; s += 19) {
        const [x, z] = [a[0] + d[0] * s + d[1] * 1.75, a[1] + d[1] * s - d[0] * 1.75]
        if (!free(x, z, 0.6) || !main.some((p) => Math.hypot(p[0] - x, p[1] - z) < 45)) continue
        taken.push([x, z])
        const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-d[1], d[0]))
        seats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), turn, new THREE.Vector3(1, 1, 1)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(0.9, 0.4, 0.25).setTranslation(x, height(x, z) + 0.4, z).setRotation(turn))
      }
    }
  }
  const slats = mergeGeometries([0, 1, 2, 3, 4, 5].map((k) => new THREE.BoxGeometry(1.8, 0.035, 0.1).rotateX(k > 2 ? 1.35 : 0).translate(0, k > 2 ? 0.58 + (k - 3) * 0.13 : 0.46, k > 2 ? -0.24 - (k - 3) * 0.03 : -0.12 + k * 0.13)))
  const irons = mergeGeometries([
    ...[-0.75, 0.75].flatMap((u) => [new THREE.BoxGeometry(0.05, 0.46, 0.42).translate(u, 0.23, 0), new THREE.BoxGeometry(0.05, 0.5, 0.05).translate(u, 0.68, -0.27)]),
    new THREE.CylinderGeometry(0.2, 0.16, 0.6, 10).toNonIndexed().translate(1.5, 0.32, 0).toNonIndexed(),
  ].map((g) => (g.index ? g.toNonIndexed() : g)))
  for (const [geometry, material] of [[slats, new THREE.MeshStandardMaterial({ color: 0x5c2a20, roughness: 0.6 })], [irons, new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.5 })]] as const) scatter(scene, geometry, material, seats)
}
