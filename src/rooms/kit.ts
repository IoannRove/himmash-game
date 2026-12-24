import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { actions, type Action } from '../actions'
import type { Person } from '../person'

export type Ink = CanvasRenderingContext2D
export type XYZ = [number, number, number]
export type Rect = [number, number, number, number]
export type Beam = { at: XYZ; to: XYZ; color: number; power: number; angle: number; soft?: number }
export type Bulb = { at: XYZ; color: number; power: number; reach: number }
type Options = { c?: number; b?: number; solid?: boolean; turn?: number; tilt?: number; roll?: number }
type Pile = { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }

export const flags = { keep: false }

export const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

const CLOUD = 256
let clouds: Float32Array | null = null
function cloud() {
  if (clouds) return clouds
  const out = new Float32Array(CLOUD * CLOUD)
  const roll = rng(77)
  for (let step = 64, gain = 0.5; step >= 1; step /= 2, gain *= 0.56) {
    const n = CLOUD / step
    const grid = Float32Array.from({ length: n * n }, () => roll() - 0.5)
    for (let y = 0; y < CLOUD; y++) for (let x = 0; x < CLOUD; x++) {
      const [fx, fy] = [x / step, y / step]
      const [i, j] = [Math.floor(fx), Math.floor(fy)]
      const [a, b] = [fx - i, fy - j].map((k) => k * k * (3 - 2 * k))
      const at = (u: number, v: number) => grid[((j + v) % n) * n + ((i + u) % n)]
      out[y * CLOUD + x] += gain * ((at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b)
    }
  }
  return (clouds = out)
}

const stains = new Map<string, HTMLCanvasElement>()
export function stain(ink: string, low: number, high: number) {
  const key = `${ink}|${low}|${high}`
  if (stains.has(key)) return stains.get(key)!
  const field = cloud()
  const c = document.createElement('canvas')
  c.width = c.height = CLOUD
  const g = c.getContext('2d')!
  const [r, gr, b] = ink.split(',').map(Number)
  const image = g.createImageData(CLOUD, CLOUD)
  for (let i = 0; i < field.length; i++) image.data.set([r, gr, b, Math.max(0, Math.min(1, (field[i] - low) / (high - low))) * 255], i * 4)
  g.putImageData(image, 0, 0)
  stains.set(key, c)
  return c
}

export function soil(g: Ink, w: number, h: number, ink: string, alpha: number, scale = 1, low = 0, high = 0.35, squash = 1) {
  g.save()
  g.globalAlpha = alpha
  const c = stain(ink, low, high)
  const [sx, sy] = [CLOUD * scale, CLOUD * scale * squash]
  for (let x = 0; x < w; x += sx) for (let y = 0; y < h; y += sy) g.drawImage(c, x, y, sx, sy)
  g.restore()
}

export function grain(g: Ink, w: number, h: number, alpha: number) {
  const key = 'grain'
  if (!stains.has(key)) {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const s = c.getContext('2d')!
    const image = s.createImageData(256, 256)
    const roll = rng(5)
    for (let i = 0; i < image.data.length; i += 4) image.data.set([0, 0, 0].fill(roll() > 0.5 ? 255 : 0).concat(roll() * 255), i)
    s.putImageData(image, 0, 0)
    stains.set(key, c)
  }
  g.save()
  g.globalAlpha = alpha
  for (let x = 0; x < w; x += 256) for (let y = 0; y < h; y += 256) g.drawImage(stains.get(key)!, x, y)
  g.restore()
}

export function picture(w: number, h: number, draw: (g: Ink, w: number, h: number) => void, color = true, repeat = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  if (color) t.colorSpace = THREE.SRGBColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (!flags.keep) t.onUpdate = () => { c.width = c.height = 0; t.onUpdate = null }
  return t
}

export function print(g: Ink, text: string, x: number, y: number, size: number, ink: string, { font = '"Arial Narrow", Arial, sans-serif', weight = 700, fit = 0, align = 'center' as CanvasTextAlign } = {}) {
  g.fillStyle = ink
  g.textAlign = align
  g.textBaseline = 'middle'
  g.font = `${weight} ${size}px ${font}`
  const wide = g.measureText(text).width
  if (fit && wide > fit) g.font = `${weight} ${(size * fit) / wide}px ${font}`
  g.fillText(text, x, y)
}

export class Sheet {
  canvas = document.createElement('canvas')
  g: Ink
  private x = 2
  private y = 2
  private row = 0
  constructor(public w: number, public h: number) {
    this.canvas.width = w
    this.canvas.height = h
    this.g = this.canvas.getContext('2d')!
  }
  draw(w: number, h: number, paint: (g: Ink, w: number, h: number) => void): Rect {
    if (this.x + w + 2 > this.w) {
      this.x = 2
      this.y += this.row + 4
      this.row = 0
    }
    if (this.y + h > this.h && import.meta.env.DEV) console.error('sheet is full', this.w, this.h, this.y + h)
    const g = this.g
    g.save()
    g.translate(this.x, this.y)
    g.beginPath()
    g.rect(-1, -1, w + 2, h + 2)
    g.clip()
    paint(g, w, h)
    g.restore()
    const rect: Rect = [(this.x + 0.5) / this.w, 1 - (this.y + h - 0.5) / this.h, (this.x + w - 0.5) / this.w, 1 - (this.y + 0.5) / this.h]
    this.x += w + 4
    this.row = Math.max(this.row, h)
    return rect
  }
  texture() {
    const t = new THREE.CanvasTexture(this.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    if (!flags.keep) t.onUpdate = () => { this.canvas.width = this.canvas.height = 0; t.onUpdate = null }
    return t
  }
}

const corners = Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1])
const flatFaces: number[] = []
const bevelFaces: number[] = []
{
  const spot = (id: number) => new THREE.Vector3(...corners[Math.floor(id / 3)].map((s, k) => s * (k === id % 3 ? 1 : 0.8)))
  const face = (out: number[], ids: number[]) => {
    for (let k = 2; k < ids.length; k++) {
      const tri = [ids[0], ids[k - 1], ids[k]]
      const [a, b, c] = tri.map(spot)
      if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().add(b).add(c)) < 0) tri.reverse()
      out.push(...tri)
    }
  }
  for (let axis = 0; axis < 3; axis++) for (const s of [0, 1]) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
    face(flatFaces, [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => ((s << axis) | (a << u) | (b << v)) * 3 + axis))
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) {
    const [u, v] = [(k + 1) % 3, (k + 2) % 3]
    const c = ((i & 1) << u) | ((i >> 1) << v)
    face(bevelFaces, [c * 3 + u, (c | (1 << k)) * 3 + u, (c | (1 << k)) * 3 + v, c * 3 + v])
  }
  for (let c = 0; c < 8; c++) face(bevelFaces, [c * 3, c * 3 + 1, c * 3 + 2])
  bevelFaces.push(...flatFaces)
}

const v = new THREE.Vector3()
const tint = new THREE.Color()
const normals = new THREE.Matrix3()

export class Kit {
  group = new THREE.Group()
  ticks: ((dt: number, time: number, hero: THREE.Vector3) => void)[] = []
  people: Person[] = []
  acts: Action[] = []
  private walls: RAPIER.Collider[] = []
  beams: Beam[] = []
  bulbs: Bulb[] = []
  private m = new THREE.Matrix4()
  private piles = new Map<THREE.Material, Pile>()
  private palette = new Map<string, THREE.Material>()
  roll = rng(1234)
  cuts: number[] = []

  constructor(public world: RAPIER.World, public origin: THREE.Vector3) {
    this.group.position.copy(origin)
  }

  at(x: number, y: number, z: number, turn: number, build: () => void) {
    const before = this.m.clone()
    this.m.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z))
    build()
    this.m.copy(before)
  }
  tilt(x: number, y: number, z: number, euler: XYZ, build: () => void) {
    const before = this.m.clone()
    this.m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...euler)).setPosition(x, y, z))
    build()
    this.m.copy(before)
  }
  spot(x: number, y: number, z: number) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.m).add(this.origin)
  }

  paint(roughness = 0.6, metalness = 0) {
    const key = `paint${roughness}|${metalness}`
    if (!this.palette.has(key)) this.palette.set(key, new THREE.MeshStandardMaterial({ roughness, metalness, vertexColors: true }))
    return this.palette.get(key)!
  }
  glow(power: number, bake = 1) {
    const key = `glow${power}|${bake}`
    if (!this.palette.has(key)) {
      const material = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(power, power, power) })
      material.userData.bake = bake
      this.palette.set(key, material)
    }
    return this.palette.get(key)!
  }
  cloth(map: THREE.Texture, metres: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    const material = new THREE.MeshStandardMaterial({ map, roughness, vertexColors: true, ...extra })
    material.userData.metres = metres
    return material
  }
  art(map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) {
    return new THREE.MeshStandardMaterial({ map, roughness: 0.6, vertexColors: true, ...extra })
  }
  screen(map: THREE.Texture, power: number, bake = 1) {
    const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, color: new THREE.Color(power, power, power) })
    material.userData.bake = bake
    return material
  }

  private pile(material: THREE.Material) {
    if (!this.piles.has(material)) this.piles.set(material, { p: [], n: [], u: [], c: [], i: [] })
    return this.piles.get(material)!
  }

  box(material: THREE.Material, [x, y, z]: XYZ, [w, h, d]: XYZ, o: Options = {}) {
    const pile = this.pile(material)
    const local = o.turn || o.tilt || o.roll
      ? this.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.tilt ?? 0, o.turn ?? 0, o.roll ?? 0, 'YXZ')).setPosition(x, y + h / 2, z))
      : this.m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y + h / 2, z))
    normals.setFromMatrix4(local)
    tint.set(o.c ?? 0xffffff)
    const half = [w / 2, h / 2, d / 2]
    const b = Math.min(o.b ?? 0, w * 0.45, h * 0.45, d * 0.45)
    const metres = (material.userData.metres as number) || 1
    const first = pile.p.length / 3
    const shift = [x, y + h / 2, z]
    for (let c = 0; c < 8; c++) for (let axis = 0; axis < 3; axis++) {
      const at = corners[c].map((s, k) => s * (half[k] - (k === axis ? 0 : b)))
      v.set(at[0], at[1], at[2]).applyMatrix4(local)
      pile.p.push(v.x, v.y, v.z)
      v.set(0, 0, 0).setComponent(axis, corners[c][axis]).applyMatrix3(normals)
      pile.n.push(v.x, v.y, v.z)
      const e = at.map((k, i) => k + shift[i])
      const flat = axis === 0 ? [e[2], e[1]] : axis === 1 ? [e[0], e[2]] : [e[0], e[1]]
      pile.u.push(flat[0] / metres, flat[1] / metres)
      pile.c.push(tint.r, tint.g, tint.b)
    }
    for (const k of b ? bevelFaces : flatFaces) pile.i.push(first + k)
    if (o.solid) this.collide(local, RAPIER.ColliderDesc.cuboid(half[0], half[1], half[2]))
  }
  slab(material: THREE.Material, x: [number, number], y: [number, number], z: [number, number], o: Options = {}) {
    this.box(material, [(x[0] + x[1]) / 2, y[0], (z[0] + z[1]) / 2], [x[1] - x[0], y[1] - y[0], z[1] - z[0]], { solid: true, ...o })
  }
  private collide(matrix: THREE.Matrix4, shape: RAPIER.ColliderDesc) {
    const [p, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
    matrix.decompose(p, q, s)
    p.add(this.origin)
    const wall = this.world.createCollider(shape.setTranslation(p.x, p.y, p.z).setRotation(q))
    this.walls.push(wall)
    return wall
  }
  solid([x, y, z]: XYZ, [w, h, d]: XYZ, o: { tilt?: number; roll?: number; turn?: number } = {}) {
    return this.collide(this.m.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.tilt ?? 0, o.turn ?? 0, o.roll ?? 0, 'YXZ')).setPosition(x, y + h / 2, z)), RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2))
  }

  add(material: THREE.Material, geometry: THREE.BufferGeometry, [x, y, z]: XYZ = [0, 0, 0], o: { c?: number; turn?: number; tilt?: number; roll?: number; scale?: number | XYZ; uv?: Rect; tile?: [number, number] } = {}) {
    const pile = this.pile(material)
    const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.tilt ?? 0, o.turn ?? 0, o.roll ?? 0, 'YXZ'))
    if (o.scale) local.scale(typeof o.scale === 'number' ? new THREE.Vector3(o.scale, o.scale, o.scale) : new THREE.Vector3(...o.scale))
    local.setPosition(x, y, z).premultiply(this.m)
    normals.getNormalMatrix(local)
    tint.set(o.c ?? 0xffffff)
    const [p, n, u, c] = ['position', 'normal', 'uv', 'color'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute | undefined)
    const first = pile.p.length / 3
    for (let k = 0; k < p!.count; k++) {
      v.fromBufferAttribute(p!, k).applyMatrix4(local)
      pile.p.push(v.x, v.y, v.z)
      v.fromBufferAttribute(n!, k).applyMatrix3(normals).normalize()
      pile.n.push(v.x, v.y, v.z)
      const [a, b] = u ? [u.getX(k), u.getY(k)] : [0, 0]
      if (o.uv) pile.u.push(o.uv[0] + a * (o.uv[2] - o.uv[0]), o.uv[1] + b * (o.uv[3] - o.uv[1]))
      else pile.u.push(a * (o.tile?.[0] ?? 1), b * (o.tile?.[1] ?? 1))
      pile.c.push(tint.r * (c ? c.getX(k) : 1), tint.g * (c ? c.getY(k) : 1), tint.b * (c ? c.getZ(k) : 1))
    }
    const order = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: p!.count }, (_, k) => k)
    if (local.determinant() < 0) order.reverse()
    for (const k of order) pile.i.push(first + k)
    geometry.dispose()
  }
  tube(material: THREE.Material, [x, y, z]: XYZ, low: number, high: number, h: number, sides = 12, o: Parameters<Kit['add']>[3] & { open?: boolean; solid?: boolean } = {}) {
    if (o.solid) this.solid([x, y, z], [Math.max(low, high) * 1.8, h, Math.max(low, high) * 1.8])
    this.add(material, new THREE.CylinderGeometry(high, low, h, sides, 1, !!o.open).translate(0, h / 2, 0), [x, y, z], o)
  }
  rod(material: THREE.Material, from: XYZ, to: XYZ, r: number, c = 0xffffff, sides = 7) {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    const long = a.distanceTo(b)
    const g = new THREE.CylinderGeometry(r, r, long, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
    this.add(material, g, a.add(b).multiplyScalar(0.5).toArray(), { c })
  }
  lathe(material: THREE.Material, at: XYZ, profile: [number, number][], sides = 20, o: Parameters<Kit['add']>[3] = {}) {
    this.add(material, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), at, o)
  }
  ball(material: THREE.Material, at: XYZ, r: number | XYZ, c = 0xffffff, sides = 12) {
    this.add(material, new THREE.SphereGeometry(1, sides, Math.max(4, Math.round(sides * 0.6))), at, { c, scale: r })
  }
  panel(material: THREE.Material, at: XYZ, w: number, h: number, o: Parameters<Kit['add']>[3] = {}) {
    this.add(material, new THREE.PlaneGeometry(w, h), at, o)
  }
  cable(material: THREE.Material, points: XYZ[], r: number, c = 0x222222, parts = 16) {
    this.add(material, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), parts, r, 5), [0, 0, 0], { c })
  }

  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, at: XYZ, turn = 0) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.rotation.y = turn
    mesh.applyMatrix4(this.m)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.userData.moving = true
    this.group.add(mesh)
    return mesh
  }
  part(turnAt: XYZ, build: (kit: Kit) => void) {
    const inner = new Kit(this.world, new THREE.Vector3())
    inner.palette = this.palette
    inner.walls = this.walls
    inner.roll = this.roll
    build(inner)
    inner.finish()
    inner.group.position.set(...turnAt)
    inner.group.applyMatrix4(this.m)
    inner.group.traverse((o) => { o.userData.moving = true })
    this.group.add(inner.group)
    return inner.group
  }

  finish() {
    for (const [material, pile] of this.piles) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pile.p, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(pile.n, 3))
      if ((material as THREE.MeshStandardMaterial).map || (material as THREE.MeshStandardMaterial).bumpMap) g.setAttribute('uv', new THREE.Float32BufferAttribute(pile.u, 2))
      g.setAttribute('color', new THREE.Float32BufferAttribute(pile.c, 3))
      if (!flags.keep) for (const name in g.attributes) (g.attributes[name] as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = new Float32Array(0) })
      const parts = Array.from({ length: this.cuts.length + 1 }, () => [] as number[])
      for (let k = 0; k < pile.i.length; k += 3) {
        const z = (pile.p[pile.i[k] * 3 + 2] + pile.p[pile.i[k + 1] * 3 + 2] + pile.p[pile.i[k + 2] * 3 + 2]) / 3
        parts[this.cuts.filter((cut) => z > cut).length].push(pile.i[k], pile.i[k + 1], pile.i[k + 2])
      }
      for (const part of parts) {
        if (!part.length) continue
        const piece = new THREE.BufferGeometry()
        for (const name in g.attributes) piece.setAttribute(name, g.attributes[name])
        piece.setIndex(part)
        const box = new THREE.Box3()
        for (const k of part) box.expandByPoint(v.fromArray(pile.p, k * 3))
        piece.boundingBox = box
        piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
        const mesh = new THREE.Mesh(piece, material)
        const lit = (material as THREE.MeshStandardMaterial).isMeshStandardMaterial
        mesh.castShadow = lit && !material.transparent && !material.userData.flat
        mesh.receiveShadow = lit
        if (material.transparent) mesh.renderOrder = 2
        material.userData.mirror?.attach(mesh)
        this.group.add(mesh)
      }
    }
    this.piles.clear()
  }

  dispose() {
    for (const wall of this.walls) this.world.removeCollider(wall, false)
    for (const action of this.acts) actions.splice(actions.indexOf(action), 1)
    for (const person of this.people) this.group.remove(person.group)
    this.group.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.geometry) return
      mesh.geometry.dispose()
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose()
      const material = mesh.material as THREE.MeshStandardMaterial
      material.map?.dispose()
      material.userData.mirror?.dispose()
      material.dispose()
    })
    this.group.removeFromParent()
  }
}

export const album = new Image()
album.src = `${import.meta.env.BASE_URL}rooms/faces.jpg`

let audio: AudioContext | null = null
export function tone(list: [frequency: number, start: number, length: number][], { type = 'triangle' as OscillatorType, gain = 0.16, decay = 1 } = {}) {
  audio ??= new AudioContext()
  const now = audio.currentTime + 0.03
  for (const [frequency, start, length] of list) for (const [k, level] of [[1, 1], [2, 0.35], [3, 0.12]]) {
    const o = audio.createOscillator()
    const g = audio.createGain()
    o.type = type
    o.frequency.value = frequency * k
    g.gain.setValueAtTime(0, now + start)
    g.gain.linearRampToValueAtTime(gain * level, now + start + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0006, now + start + length * decay)
    o.connect(g).connect(audio.destination)
    o.start(now + start)
    o.stop(now + start + length * decay + 0.05)
  }
}
export function hiss(length: number, frequency: number, { gain = 0.2, q = 0.8, start = 0, type = 'bandpass' as BiquadFilterType } = {}) {
  audio ??= new AudioContext()
  const now = audio.currentTime + 0.02 + start
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate)
  buffer.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1 })
  const s = audio.createBufferSource()
  const f = audio.createBiquadFilter()
  const g = audio.createGain()
  s.buffer = buffer
  f.type = type
  f.frequency.value = frequency
  f.Q.value = q
  g.gain.setValueAtTime(gain, now)
  g.gain.exponentialRampToValueAtTime(0.0006, now + length)
  s.connect(f).connect(g).connect(audio.destination)
  s.start(now)
}
export const note = (name: string) => {
  const [, letter, sharp, octave] = name.match(/([A-G])(#?)(\d)/)!
  return 440 * 2 ** (({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 } as Record<string, number>)[letter] / 12 + (sharp ? 1 : 0) / 12 + Number(octave) - 4)
}
