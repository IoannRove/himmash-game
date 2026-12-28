import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import route from './botanika.json'
import { say } from './actions'
import { LANES, layMaterial, ribbon } from './botanika'
import { signTexture } from './buildings'
import { CABINS, type Car } from './car'
import { night } from './looks'
import { Person } from './person'
import { scatter } from './props'
import { FARE } from './ride'
import { TATRA, tatraFleet, type Tatra } from './tatra'
import { aside, height } from './terrain'

const UP = new THREE.Vector3(0, 1, 0)
const { clamp } = THREE.MathUtils
const LINE = route.tram
const SPAN = LINE.length
const TOP = 16.7
const round = (s: number) => ((s % SPAN) + SPAN) % SPAN
const spot = (s: number) => {
  const t = round(s)
  const [i, k] = [Math.floor(t), t % 1]
  const [a, b] = [LINE[i], LINE[(i + 1) % SPAN]]
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
}
const course = (s: number) => {
  const [a, b] = [spot(s - 0.7), spot(s + 0.7)]
  return Math.atan2(b[0] - a[0], b[1] - a[1])
}
const beside = (s: number, right: number) => {
  const [[x, z], yaw] = [spot(s), course(s)]
  return [x - Math.cos(yaw) * right, z + Math.sin(yaw) * right]
}
const levels = LINE.map((_, i) => [-4, -2, 0, 2, 4].reduce((sum, k) => sum + height(...(spot(i + k) as [number, number])) / 5, 0) + 0.078)
const rise = (s: number) => {
  const t = round(s)
  const i = Math.floor(t)
  return levels[i] + (levels[(i + 1) % SPAN] - levels[i]) * (t % 1)
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const paces = LINE.map((_, i) => Math.min(12.5, Math.sqrt(1.05 / Math.max(0.001, Math.abs(wrap(course(i + 5) - course(i - 5))) / 10))))
for (let pass = 0; pass < 2; pass++) for (let i = SPAN - 1; i >= 0; i--) paces[i] = Math.min(paces[i], Math.sqrt(paces[(i + 1) % SPAN] ** 2 + 1.9))
const HALTS = route.stops
const DEPOT = HALTS.findIndex((h) => h.name === 'Южное депо')
const PLATFORM = 33

export function layRails(scene: THREE.Scene, world: RAPIER.World) {
  const bed = layMaterial()
  const line = [...LINE.filter((_, i) => i % 2 === 0), LINE[0]]
  const shoulder = (x: number, z: number, off: number) => {
    const a = Math.abs(off)
    if (a < 1.5) return 0.05
    if (LANES.some(({ half, n }) => aside(x, z, 20, n) < half + 0.8)) return -0.4
    return a < 2 ? 0.03 : a < 6 ? 0 : -0.4
  }
  for (const plot of ribbon(line, shoulder, [-10, -5, -1.9, -1.45, -0.7, 0, 0.7, 1.45, 1.9, 5, 10], 1.45, 1, 2, 60)) {
    const mesh = new THREE.Mesh(plot, bed)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const steel = new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.24, metalness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -24 })
  steel.defines!.CLEAN = ''
  for (const side of [-0.797, 0.797]) for (const plot of ribbon(line, (_x, _z, off) => (Math.abs(off - side) < 0.036 ? 0.078 : 0.02), [side - 0.042, side - 0.035, side + 0.035, side + 0.042], 0, 1, 2, 60)) {
    plot.computeBoundingSphere()
    scatter(scene, plot, steel, [new THREE.Matrix4()], false, 330)
  }

  const wire: number[] = []
  const poles: THREE.Matrix4[] = []
  const arms: THREE.Matrix4[] = []
  const posts: number[] = []
  for (let s = 6; s < SPAN - 12; s += 34) {
    const off = Array.from({ length: 24 }, (_, i) => 2.7 + i * 0.5).find((o) => {
      const [x, z] = beside(s, o)
      const halt = HALTS.some((h) => { const d = h.s + 2 - s; return d > -2 && d < PLATFORM + 5 }) && o < 4.6
      return !halt && !LANES.some(({ half, n }) => aside(x, z, 20, n) < half + 0.5) && !LINE.some((p, i) => (i % 2 === 0) && Math.hypot(p[0] - x, p[1] - z) < 2.3)
    })
    if (off === undefined) continue
    const [x, z] = beside(s, off)
    const [cx, cz] = spot(s)
    const top = rise(s) + TATRA.wire
    const turn = course(s)
    poles.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(1, 1, 1)))
    world.createCollider(RAPIER.ColliderDesc.cylinder(4, 0.15).setTranslation(x, height(x, z) + 4, z))
    if (off < 6) arms.push(new THREE.Matrix4().compose(new THREE.Vector3((x + cx) / 2, top + 0.75, (z + cz) / 2), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(off + 0.4, 1, 1)))
    else wire.push(x, height(x, z) + 7.6, z, cx, top + 0.75, cz)
    wire.push(cx, top + 0.75, cz, cx, top, cz, x, height(x, z) + 7.9, z, (x + cx) / 2, top + 0.77, (z + cz) / 2)
    posts.push(s)
  }
  for (let s = 0; s < SPAN; s += 3) {
    const [[ax, az], [bx, bz]] = [spot(s), spot(s + 3)]
    wire.push(ax, rise(s) + TATRA.wire, az, bx, rise(s + 3) + TATRA.wire, bz)
    const i = posts.findIndex((p) => p > s)
    const [from, to] = [posts[i - 1], posts[i]]
    if (from === undefined || to === undefined || to - from > 70) continue
    const sag = (at: number) => 0.75 - Math.sin((clamp(at - from, 0, to - from) / (to - from)) * Math.PI) * 0.45
    wire.push(ax, rise(s) + TATRA.wire + sag(s), az, bx, rise(s + 3) + TATRA.wire + sag(s + 3), bz)
    if (s % 9 === 0) wire.push(ax, rise(s) + TATRA.wire + sag(s), az, ax, rise(s) + TATRA.wire, az)
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: 0x15120f })))
  const iron = new THREE.MeshStandardMaterial({ color: 0x6d7470, roughness: 0.7, metalness: 0.2 })
  scatter(scene, new THREE.CylinderGeometry(0.1, 0.16, 8.2, 10).translate(0, 4.1, 0), iron, poles, true, 420)
  scatter(scene, new THREE.CylinderGeometry(0.16, 0.22, 0.7, 10).translate(0, 0.35, 0), iron, poles, false, 120)
  scatter(scene, new THREE.CylinderGeometry(0.035, 0.035, 1, 8).rotateZ(Math.PI / 2), iron, arms, false, 260)

  const slab = new THREE.MeshStandardMaterial({ color: 0x8f8c86, roughness: 0.95 })
  const edge = new THREE.MeshStandardMaterial({ color: 0xd8b13a, roughness: 0.9 })
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.08, transparent: true, opacity: 0.32, side: THREE.DoubleSide })
  const paint = new THREE.MeshStandardMaterial({ color: 0x9c1f1c, roughness: 0.55 })
  const wood = new THREE.MeshStandardMaterial({ color: 0x7d5a3a, roughness: 0.85 })
  const white = new THREE.MeshStandardMaterial({ color: 0xb9babb, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -20 })
  white.defines!.CLEAN = ''
  const badge = document.createElement('canvas')
  badge.width = badge.height = 256
  const g = badge.getContext('2d')!
  g.fillStyle = '#1d56a8'
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = '#ffffff'
  g.fillRect(44, 34, 168, 188)
  g.fillStyle = '#14181c'
  g.beginPath()
  g.roundRect(84, 84, 88, 104, 14)
  g.fill()
  g.fillRect(74, 194, 108, 7)
  g.fillRect(100, 62, 56, 6)
  g.beginPath()
  g.moveTo(112, 84)
  g.lineTo(100, 66)
  g.lineTo(108, 62)
  g.lineTo(124, 84)
  g.fill()
  g.fillStyle = '#ffffff'
  g.fillRect(94, 98, 68, 34)
  for (const x of [102, 154]) {
    g.beginPath()
    g.arc(x, 164, 7, 0, 7)
    g.fill()
  }
  const picture = new THREE.CanvasTexture(badge)
  picture.colorSpace = THREE.SRGBColorSpace
  picture.anisotropy = 8
  const tag = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: 0xffffff, emissiveIntensity: 0.25, side: THREE.DoubleSide })
  for (const [n, { name, s }] of HALTS.entries()) {
    const wide = n === DEPOT ? 1.5 : 2.5
    for (let k = 0; k < PLATFORM; k += 1.5) {
      const at = s + 1 - k
      const [x, z] = beside(at, 1.42 + wide / 2)
      const floor = rise(at) + 0.06
      const piece = new THREE.Mesh(new THREE.BoxGeometry(wide, 0.5, 1.62), slab)
      piece.position.set(x, floor, z)
      piece.rotation.y = course(at)
      piece.receiveShadow = true
      const [ex, ez] = beside(at, 1.52)
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 1.62), edge)
      rim.position.set(ex, floor + 0.006, ez)
      rim.rotation.y = course(at)
      scene.add(piece, rim)
      world.createCollider(RAPIER.ColliderDesc.cuboid(wide / 2, 0.25, 0.85).setTranslation(x, floor, z).setRotation(piece.quaternion))
    }
    const turn = course(s - 12)
    const shelter = new THREE.Group()
    const [x, z] = beside(s - 12, 1.42 + wide - 0.55)
    shelter.position.set(x, rise(s - 12) + 0.31, z)
    shelter.rotation.y = turn
    const put = (geometry: THREE.BufferGeometry, material: THREE.Material, px: number, py: number, pz: number) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(px, py, pz)
      mesh.castShadow = material !== glass
      mesh.receiveShadow = true
      shelter.add(mesh)
    }
    if (n !== DEPOT) {
      put(new THREE.BoxGeometry(1.7, 0.1, 5.2), paint, 0.3, 2.5, 0)
      put(new THREE.BoxGeometry(0.05, 2, 4.9), glass, -0.45, 1.3, 0)
      for (const pz of [-2.45, 0, 2.45]) put(new THREE.BoxGeometry(0.08, 2.5, 0.08), iron, -0.45, 1.25, pz)
      for (const pz of [-2.45, 2.45]) put(new THREE.BoxGeometry(0.75, 2, 0.05), glass, -0.05, 1.3, pz)
      for (const pz of [0, 0.13, 0.26]) put(new THREE.BoxGeometry(0.1, 0.04, 2.6), wood, -0.3 + pz, 0.5, -0.4)
      for (const pz of [-1.4, 0.6]) put(new THREE.BoxGeometry(0.34, 0.48, 0.06), iron, -0.17, 0.24, pz)
      put(new THREE.CylinderGeometry(0.17, 0.14, 0.6, 12), iron, -0.1, 0.3, 1.7)
    }
    const map = signTexture(name.replace('Станция метро ', 'М '), '#f4f1ea', '#1b2f52', 1024, 110)
    const plate = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.35 })
    put(new THREE.CylinderGeometry(0.04, 0.05, 3.3, 8), iron, -0.35, 1.65, 11.6)
    put(new THREE.BoxGeometry(0.05, 0.75, 0.75), tag, -0.35, 2.95, 11.6)
    put(new THREE.BoxGeometry(0.06, 0.36, 3.2), plate, -0.42, n === DEPOT ? 1.6 : 2.25, n === DEPOT ? 9.5 : 0)
    scene.add(shelter)
    for (let o = 4.4; o < 13; o += 0.95) {
      const [px, pz] = beside(s + 3.4, o)
      if (!LANES.some(({ half, n: k }) => aside(px, pz, 20, k) < half)) continue
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 3).rotateX(-Math.PI / 2), white)
      stripe.position.set(px, height(px, pz) + 0.045, pz)
      stripe.rotation.y = course(s + 3.4)
      stripe.receiveShadow = true
      scene.add(stripe)
    }
  }
}

type Wagon = { it: Tatra; back: number; chairs: THREE.Group[]; body: RAPIER.RigidBody }
type Rider = { person: Person; wagon: number; seat: number }
type Walker = { person: Person; stop: number; home: THREE.Vector3; to: THREE.Vector3 | null; board: { train: Train; door: number } | null }
export type Train = {
  wagons: Wagon[]; group: THREE.Group; driver: Person; conductor: Person; grasp: Parameters<Person['sit']>[0]; post: THREE.Group; riders: Rider[]; spark: THREE.Mesh
  s: number; pace: number; push: number; open: number; doors: boolean; wait: number; next: number; served: number; stuck: number; swapped: boolean; hint: number
}

export class Trams {
  list: Train[] = []
  spots: THREE.Vector3[] = []
  train: Train | null = null
  role: 'walk' | 'drive' = 'walk'
  seat = -1
  wagon = 0
  inside = true
  private x = 0
  private z = 0
  private turn = 0
  private paid = false
  private asked = false
  private since = -1
  private rode = 0
  private go = 0
  private halt = 0
  private stride = 0
  private folk: Walker[] = []

  constructor(private scene: THREE.Scene, world: RAPIER.World, private hero: Person, private pay: (sum: number) => boolean, private leave: (at: THREE.Vector3, yaw: number, floor?: number) => void) {
    const build = tatraFleet()
    const flash = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 11, 18) })
    const dot = new THREE.IcosahedronGeometry(0.07, 1)
    const { floor, seat, drive } = CABINS.gazelle
    const fleet: [string[], string, number, number][] = [[['335', '336'], '4', 0, HALTS[0].s - 90], [['537'], '9', 2, HALTS[3].s + 60], [['209', '315'], '4', 1, HALTS[DEPOT].s - 160], [['567'], '9', 0, HALTS[7].s + 40]]
    fleet.forEach(([numbers, ref, livery, s], n) => {
      const chair = (group: THREE.Group, { at, turn }: { at: [number, number, number]; turn: number }, side: number) => {
        const near = new THREE.Group()
        near.position.set(-side * drive!, -floor - 0.3, 0.1 - seat).applyAxisAngle(UP, turn).add(new THREE.Vector3(...at))
        near.rotation.y = turn
        group.add(near)
        return near
      }
      const wagons = numbers.map((number, k) => {
        const it = build(number, ref, livery, k > 0)
        const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
        world.createCollider(RAPIER.ColliderDesc.cuboid(TATRA.half, 1.35, (TATRA.nose + TATRA.tail) / 2), body)
        it.panto(k ? 0 : TATRA.wire)
        it.beam(!k)
        scene.add(it.group)
        this.spots.push(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3())
        return { it, back: k * TATRA.coupling, chairs: TATRA.seats.map((place) => chair(it.group, place, -1)), body }
      })
      const riders = wagons.flatMap(({ chairs }, wagon) => Array.from({ length: wagon ? 4 : 7 }, (_, i) => {
        const person = new Person(800 + n * 20 + wagon * 10 + i, scene)
        const place = Math.floor(((i + 0.5 + (n % 3) * 0.2) / (wagon ? 4.6 : 7.6)) * chairs.length)
        person.sit({ kind: 'gazelle', near: chairs[place], steer: 0 }, -1)
        return { person, wagon, seat: place }
      }))
      const { group } = wagons[0].it
      const near = chair(group, TATRA.driver, 1)
      const grasp = { kind: 'gazelle' as const, near, steer: 0, helm: { at: new THREE.Vector3(...TATRA.helm.at).sub(near.position), lean: TATRA.helm.lean, size: TATRA.helm.size } }
      const driver = new Person(880 + n, scene)
      driver.sit(grasp)
      const post = chair(group, TATRA.conductor, -1)
      const conductor = new Person(890 + n, scene)
      conductor.sit({ kind: 'gazelle', near: post, steer: 0 }, -1)
      const spark = new THREE.Mesh(dot, flash)
      spark.visible = false
      group.add(spark)
      const next = HALTS.findIndex((h) => h.s - TATRA.nose > s)
      this.list.push({ wagons, group, driver, conductor, grasp, post, riders, spark, s, pace: 0, push: 0, open: 0, doors: false, wait: 0, next, served: -1, stuck: 0, swapped: false, hint: 0 })
    })
    this.folk = Array.from({ length: 10 }, (_, i) => ({ person: new Person(900 + i, scene, 0.95 + (i % 4) * 0.025), stop: -1, home: new THREE.Vector3(), to: null, board: null }))
    for (const { person } of this.folk) person.group.visible = false
  }

  get on() { return !!this.train }
  get driving() { return !!this.train && this.role === 'drive' }
  get floor() { return this.train ? this.train.wagons[this.wagon].it.group : null }

  state() {
    return this.train ? [this.list.indexOf(this.train), +this.train.s.toFixed(1), this.role === 'drive' ? 1e6 : Math.round(this.rode)] : null
  }

  follow(n: number, s: number, aboard: number, x: number, z: number) {
    const t = this.list[n]
    if (!t || (t === this.train && (this.role === 'drive' || this.rode > aboard))) return
    const [px, pz] = spot(s)
    if (Math.hypot(px - x, pz - z) > 26) return
    const gap = round(s - t.s + SPAN / 2) - SPAN / 2
    if (Math.abs(gap) < 4) return
    t.s = round(s)
    t.next = this.after(t)
  }

  call() {
    const [t] = [...this.list].sort((a, b) => round(HALTS[0].s - TATRA.nose - a.s) - round(HALTS[0].s - TATRA.nose - b.s))
    if (round(HALTS[0].s - t.s) < 220) return
    const s = HALTS[0].s - 110
    if (this.list.some((o) => o !== t && round(o.s - s + 60) < 160)) return
    Object.assign(t, { s, pace: 5, next: 0, wait: 0, doors: false, open: 0, swapped: false })
  }

  private after(t: Train) {
    return HALTS.map((h, i) => ({ i, gap: round(h.s - TATRA.nose - t.s + 3) })).filter(({ i, gap }) => i !== t.served || gap > 20).sort((a, b) => a.gap - b.gap)[0].i
  }

  private local(at: THREE.Vector3, wagon = this.wagon) {
    return at.applyMatrix4(this.train!.wagons[wagon].it.group.matrixWorld)
  }

  offer(foot: THREE.Vector3) {
    const t = this.train
    if (t) {
      if (this.role === 'drive') return { label: t.pace > 0.2 ? 'двери (только на стоянке)' : t.doors ? 'закрыть двери' : 'открыть двери', run: () => this.gates() }
      if (this.seat >= 0) return this.paid ? { label: 'встать', run: () => this.rise() } : { label: `оплатить проезд, ${FARE} ₽`, run: () => this.settle() }
      if (!this.wagon && this.z > TATRA.walk[3] - 0.9 && this.x > TATRA.walk[0] + 0.45) return { label: 'сесть за пульт и вести трамвай', run: () => this.drive() }
      if (t.open > 0.7 && this.x < TATRA.walk[0] + 0.45 && TATRA.doors.some(([a, b]) => this.z > a - 0.2 && this.z < b + 0.2) && this.rode > 2) return { label: 'выйти', run: () => this.exit() }
      if (!this.paid && t.pace > 0.5) return { label: `оплатить проезд, ${FARE} ₽`, run: () => this.settle() }
      const seat = TATRA.seats.map(({ at }, i) => ({ i, gap: Math.hypot(at[0] - this.x, at[2] - this.z) })).filter(({ i, gap }) => gap < 0.95 && !t.riders.some((r) => r.wagon === this.wagon && r.seat === i)).sort((a, b) => a.gap - b.gap)[0]
      return seat && { label: 'сесть', run: () => this.sit(seat.i) }
    }
    for (const train of this.list) {
      if (train.open < 0.6) continue
      for (const [wagon, { it }] of train.wagons.entries()) {
        const door = TATRA.doors.findIndex(([a, b]) => new THREE.Vector3(-TATRA.half - 0.45, 0, (a + b) / 2).applyMatrix4(it.group.matrixWorld).distanceTo(foot) < 1.5)
        if (door >= 0) return { label: `войти в трамвай, проезд ${FARE} ₽${wagon ? '' : ', спереди место вагоновожатого'}`, run: () => this.enter(train, wagon, door) }
      }
    }
  }

  private enter(train: Train, wagon: number, door: number) {
    const [a, b] = TATRA.doors[door]
    Object.assign(this, { train, wagon, seat: -1, role: 'walk', x: TATRA.aisle, z: clamp((a + b) / 2, TATRA.walk[1], TATRA.walk[3]), turn: Math.PI / 2, paid: false, asked: false, since: train.served, rode: 0 })
    if (!wagon) say('Кабина впереди: подойди к ней и нажми E, чтобы вести трамвай. Или садись и катайся.', 6)
  }

  private settle() {
    if (!this.pay(FARE)) return say(`Кондуктор: «Нет ${FARE} рублей? Тогда выходишь на следующей». Можно сесть за пульт и заработать: вагоновожатому проезд бесплатно.`, 7)
    this.paid = true
    say(`Билет ${Array.from({ length: 6 }, () => Math.floor(Math.random() * 10)).join('')}. Кондуктор: «Держимся за поручни, на стрелках качает».`, 5)
  }

  private sit(seat: number) {
    this.seat = seat
    this.hero.sit({ kind: 'gazelle', near: this.train!.wagons[this.wagon].chairs[seat], steer: 0 }, -1)
  }

  private rise() {
    this.seat = -1
    this.hero.stand()
    this.hero.group.scale.setScalar(1)
  }

  private drive() {
    const t = this.train!
    this.role = 'drive'
    this.go = this.halt = 0
    t.driver.group.visible = false
    this.hero.sit(t.grasp)
    if (!t.wait) t.next = this.after(t)
    say('Вагоновожатый: «Веди, я покурю». W: ход, S: тормоз, пробел: экстренный, E: двери, H: звонок, V: вид, F: встать.', 9)
  }

  private yield() {
    const t = this.train!
    this.role = 'walk'
    this.rise()
    this.x = TATRA.aisle
    this.z = TATRA.walk[3] - 0.4
    this.turn = Math.PI
    this.paid = true
    t.driver.group.visible = true
    t.next = this.after(t)
    t.wait = t.doors ? 5 : 0
    t.stuck = 0
  }

  private gates() {
    const t = this.train!
    if (t.pace > 0.2) return say('На ходу двери не открыть. Останови трамвай.', 3)
    t.doors = !t.doors
    if (!t.doors) return say(`Осторожно, двери закрываются. Следующая остановка: ${HALTS[t.next].name}.`, 4)
    const miss = round(HALTS[t.next].s - TATRA.nose - t.s + SPAN / 2) - SPAN / 2
    if (Math.abs(miss) > 7) return say(Math.abs(miss) < 40 ? `До платформы ${Math.round(Math.abs(miss))} м. Пассажиры прыгают в сугроб и ругаются.` : 'Здесь не остановка.', 4)
    const wage = Math.abs(miss) < 1.5 ? 60 : 35
    this.pay(-wage)
    say(`${HALTS[t.next].name}. ${wage === 60 ? 'Точно по меткам' : `Мимо метки на ${Math.abs(miss).toFixed(1).replace('.', ',')} м`}, +${wage} ₽`, 4)
    t.served = t.next
    t.swapped = false
    t.next = (t.next + 1) % HALTS.length
  }

  exit() {
    const t = this.train
    if (!t) return
    if (this.role === 'drive') return t.pace > 0.3 ? say('Сначала останови трамвай.', 3) : this.yield()
    if (t.open < 0.6) return say('Двери закрыты. Выйти можно на остановке.', 3)
    if (this.seat >= 0) this.rise()
    const [a, b] = [...TATRA.doors].sort((p, q) => Math.abs(p[0] + p[1] - this.z * 2) - Math.abs(q[0] + q[1] - this.z * 2))[0]
    const at = this.local(new THREE.Vector3(-TATRA.half - 0.75, 0, (a + b) / 2))
    const yaw = this.floor!.rotation.y - Math.PI / 2
    this.train = null
    this.leave(at, yaw, Math.max(height(at.x, at.z), at.y + 0.24))
  }

  bell() {
    dispatchEvent(new CustomEvent('bell', { detail: 0 }))
  }

  step(dt: number, forward: number, right: number, hard: boolean, yaw: number) {
    const t = this.train
    if (!t) return
    this.rode += dt
    if (this.role === 'drive') {
      this.go += clamp(Math.max(0, forward) - this.go, -dt * 4, dt * 1.6)
      this.halt += clamp((hard ? 2.2 : Math.max(0, -forward)) - this.halt, -dt * 5, dt * (hard ? 6 : 2.2))
      if (t.doors && forward > 0 && t.hint <= 0) {
        say('Сначала закрой двери: клавиша E.', 3)
        t.hint = 4
      }
      return
    }
    if (this.seat < 0) {
      const way = new THREE.Vector3(-right, 0, forward).applyAxisAngle(UP, yaw).clampLength(0, 1).multiplyScalar(1.7).applyAxisAngle(UP, -this.floor!.rotation.y)
      const free = (x: number, z: number) => {
        const doorway = (t.open > 0.7 || x > this.x) && x < TATRA.walk[0] && x > -TATRA.half - 0.2 && TATRA.doors.some(([a, b]) => z > a + 0.15 && z < b - 0.15)
        return (doorway || (x >= TATRA.walk[0] && x <= TATRA.walk[2] && z >= TATRA.walk[1] && z <= TATRA.walk[3])) && !TATRA.blocks.some(([x0, z0, x1, z1]) => x > x0 - 0.15 && x < x1 + 0.15 && z > z0 - 0.15 && z < z1 + 0.15)
      }
      if (free(this.x + way.x * dt, this.z)) this.x += way.x * dt
      if (free(this.x, this.z + way.z * dt)) this.z += way.z * dt
      this.stride = way.length()
      if (way.lengthSq() > 0.05) this.turn += wrap(Math.atan2(way.x, way.z) - this.turn) * Math.min(1, dt * 10)
      if (this.x < -TATRA.half + 0.05) return this.exit()
    }
    if (this.paid) return
    const { conductor } = t
    if (!this.asked && t.pace > 0.5) {
      this.asked = true
      say(`Кондуктор: «Кто вошёл, за проезд передаём! ${FARE} рублей».`, 5)
      if (!this.wagon) {
        conductor.stand()
        t.group.add(conductor.group)
        conductor.group.scale.setScalar(1)
        conductor.group.position.set(TATRA.aisle, TATRA.floor, TATRA.conductor.at[2])
      }
    }
    if (this.asked && t.open > 0.9 && t.served !== this.since) {
      say('Кондуктор: «Зайцев не возим. Выходим, выходим!»', 5)
      this.exit()
    }
  }

  private announce(t: Train) {
    if (t !== this.train || this.role === 'drive') return
    if (t.doors) say(`${HALTS[t.served].name}.`, 3)
    else say(`Осторожно, двери закрываются. Следующая остановка: ${HALTS[t.next].name}.`, 4)
  }

  private swap(t: Train) {
    t.swapped = true
    this.folk.filter((f) => f.stop === t.served && !f.to && !f.board).slice(0, 4).forEach((f, i) => {
      const door = i % TATRA.doors.length
      const [a, b] = TATRA.doors[door]
      f.board = { train: t, door }
      f.to = new THREE.Vector3(-TATRA.half - 0.35, 0, (a + b) / 2).applyMatrix4(t.group.matrixWorld)
    })
  }

  private people(dt: number, hero: THREE.Vector3) {
    const near = HALTS.map((h, i) => ({ i, at: beside(h.s - 10, 2.6) })).sort((a, b) => Math.hypot(a.at[0] - hero.x, a.at[1] - hero.z) - Math.hypot(b.at[0] - hero.x, b.at[1] - hero.z)).slice(0, 2).map(({ i }) => i)
    const groups = [this.folk.slice(0, 5), this.folk.slice(5)]
    for (const group of groups) {
      if (near.includes(group[0].stop) || group.some(({ person, board, stop }) => board || (stop >= 0 && person.group.position.distanceTo(hero) < 90))) continue
      const stop = near.find((i) => groups.every(([f]) => f.stop !== i))
      if (stop === undefined) continue
      group.forEach((f, i) => {
        const s = HALTS[stop].s - 2.5 - i * 4.3 - (i % 2)
        const [x, z] = beside(s, stop === DEPOT ? 2.3 : 2.3 + ((i * 7) % 4) * 0.22)
        f.stop = stop
        f.home.set(x, rise(s) + 0.31, z)
        f.to = null
        f.person.group.position.copy(f.home)
        f.person.group.rotation.set(0, course(s) + Math.PI / 2 + ((i * 5) % 7) * 0.12 - 0.4, 0)
      })
    }
    for (const f of this.folk) {
      const { group } = f.person
      const far = group.position.distanceTo(hero)
      group.visible = far < 110
      if (f.board && f.to && f.board.train.open < 0.6) {
        f.board = null
        f.to = f.home.clone()
      }
      if (f.to) {
        const way = f.to.clone().sub(group.position)
        const flat = Math.hypot(way.x, way.z)
        if (flat > 0.12) {
          group.position.x += (way.x / flat) * Math.min(flat, 1.5 * dt)
          group.position.z += (way.z / flat) * Math.min(flat, 1.5 * dt)
          group.rotation.y += wrap(Math.atan2(way.x, way.z) - group.rotation.y) * Math.min(1, dt * 8)
          f.person.animate(dt, 1.5)
          continue
        }
        f.to = null
        if (f.board) {
          const { train, door } = f.board
          f.board = null
          const out = train.riders.filter((r) => !r.wagon)[door]
          if (!out) continue
          const [entering, leaving] = [f.person, out.person]
          leaving.stand()
          leaving.group.scale.setScalar(1)
          this.scene.add(leaving.group)
          leaving.group.position.copy(entering.group.position)
          leaving.group.rotation.set(0, train.group.rotation.y - Math.PI / 2, 0)
          entering.sit({ kind: 'gazelle', near: train.wagons[0].chairs[out.seat], steer: 0 }, -1)
          out.person = entering
          f.person = leaving
          f.to = f.home.clone()
          train.riders.push(train.riders.splice(train.riders.indexOf(out), 1)[0])
        }
      } else if (far < 45) f.person.animate(dt, 0)
    }
  }

  update(dt: number, obstacles: THREE.Vector3[], traffic: { car: Car }[], time: number) {
    const hero = obstacles[0]
    this.people(dt, hero)
    let n = 0
    for (const t of this.list) {
      const mine = t === this.train
      const steered = mine && this.role === 'drive'
      const nose = t.s + TATRA.nose
      const ahead = this.list.filter((o) => o !== t).map((o) => round(o.s - o.wagons.at(-1)!.back - TATRA.tail - nose)).reduce((a, b) => Math.min(a, b), SPAN)
      const before = t.pace
      t.hint -= dt
      if (steered) {
        const safe = paces[Math.floor(round(t.s + 6))]
        const pull = t.doors || t.open > 0.05 ? 0 : this.go
        t.pace += (pull * 1.3 * Math.min(1, 8 / Math.max(1, t.pace)) - this.halt * 1.45 - (t.pace > 0.01 ? 0.035 + t.pace * 0.006 : 0) - (t.pace > safe + 2.5 ? 1.5 : 0)) * dt
        t.pace = clamp(t.pace, 0, TOP)
        if (t.pace > safe + 1.5 && t.hint <= 0) {
          say(`Кривая. Безопасно ${Math.round(safe * 3.6)} км/ч, сбрось ход.`, 3)
          t.hint = 6
        }
        if (ahead < 1.2 || ahead > SPAN - 6) t.pace = 0
        else if (ahead < 45 && t.pace > 4 && t.hint <= 0) {
          say('Впереди трамвай.', 2)
          t.hint = 5
        }
        const past = round(nose - HALTS[t.next].s + SPAN / 2) - SPAN / 2
        if (past > 14 && past < 60) {
          say(`Проехали остановку «${HALTS[t.next].name}». Пассажиры стучат в кабину.`, 4)
          t.next = (t.next + 1) % HALTS.length
        }
        if (t.doors && t.open > 0.95 && !t.swapped && t.served >= 0) this.swap(t)
      } else {
        let target = Math.min(paces[Math.floor(round(t.s + 3))], paces[Math.floor(round(t.s + TATRA.nose))], t.wagons.length > 1 ? paces[Math.floor(round(t.s - TATRA.coupling))] + 1 : TOP)
        const gap = round(HALTS[t.next].s - nose + 3) - 3
        if (gap < 90) target = Math.min(target, Math.sqrt(Math.max(0, 1.9 * gap)))
        if (gap < 0.35 && t.pace < 0.2 && t.wait <= 0) {
          t.served = t.next
          t.next = (t.next + 1) % HALTS.length
          t.wait = t.served === 0 || t.served === DEPOT ? 20 : 13
          t.swapped = false
          t.doors = true
          this.announce(t)
        }
        if (t.wait > 0) {
          target = 0
          t.wait -= dt
          if (t.doors && t.open > 0.95 && !t.swapped) this.swap(t)
          if (t.wait < 1.6 && t.doors) {
            if (this.folk.some((f) => f.board?.train === t)) t.wait = 1.6
            else {
              t.doors = false
              this.announce(t)
            }
          }
        }
        if (ahead < 70) target = Math.min(target, Math.sqrt(1.7 * Math.max(0, ahead - 4)))
        const [nx, nz] = spot(nose)
        const block = (x: number, z: number) => {
          if (Math.hypot(x - nx, z - nz) > 36) return
          for (let reach = 0; reach < 34; reach += 1.5) {
            const [px, pz] = spot(nose + reach)
            if (Math.hypot(x - px, z - pz) < 1.75) return void (target = Math.min(target, Math.sqrt(1.8 * Math.max(0, reach - 3.5))))
          }
        }
        for (const o of obstacles) if (o !== hero || !mine) block(o.x, o.z)
        if (t.stuck < 8) for (const { car } of traffic) block(car.group.position.x, car.group.position.z)
        const held = target < 0.3 && t.wait <= 0
        if (held && t.stuck < 1.5 && t.stuck + dt >= 1.5) dispatchEvent(new CustomEvent('bell', { detail: t.group.position.distanceTo(hero) }))
        t.stuck = held ? t.stuck + dt : t.stuck > 8 && t.stuck < 13 ? t.stuck + dt : 0
        if (t.open > 0.05) target = 0
        t.pace = Math.max(0, t.pace + clamp(target - t.pace, -2.4 * dt, 1.05 * dt))
      }
      t.push = (t.pace - before) / dt
      t.s = round(t.s + t.pace * dt)
      t.open += clamp(+t.doors - t.open, -dt * 0.8, dt * 0.8)
      const far = t.group.position.distanceTo(hero)
      const bend = wrap(course(t.s + 22) - course(t.s + 4))
      const side = t.open > 0.05 && !t.doors ? -1 : Math.abs(bend) > 0.35 ? (bend < 0 ? 1 : -1) : 0
      t.wagons.forEach(({ it, back, body }, k) => {
        const s = t.s - back
        const [f, r] = TATRA.bogies.map((z) => spot(s + z))
        const [fy, ry] = TATRA.bogies.map((z) => rise(s + z))
        const yaw = Math.atan2(f[0] - r[0], f[1] - r[1])
        const old = it.group.rotation.y
        const rock = Math.min(1, t.pace / 9)
        it.group.position.set((f[0] + r[0]) / 2, (fy + ry) / 2 + Math.sin(time * 9.3 + k) * 0.004 * rock, (f[1] + r[1]) / 2)
        it.group.rotation.set(-Math.atan2(fy - ry, TATRA.bogies[0] - TATRA.bogies[1]) + t.push * 0.0035, yaw, (Math.sin(time * 2.3 + k * 2) * 0.004 + Math.sin(time * 5.1) * 0.0022) * rock, 'YXZ')
        it.group.updateMatrixWorld()
        if (mine && k === this.wagon) this.drift += wrap(yaw - old)
        body.setNextKinematicTranslation(it.group.position.clone().add(new THREE.Vector3(0, 1.75, 0)))
        body.setNextKinematicRotation(it.group.quaternion)
        for (const z of [-4.6, 0, 4.6]) this.spots[n++].set(0, 0, z).applyMatrix4(it.group.matrixWorld)
        const gone = it.group.position.distanceTo(hero)
        it.group.visible = gone < 900
        it.cabin.visible = gone < 60
        if (gone > 260) return
        it.bogies.forEach((b, i) => { b.rotation.y = wrap(course(s + TATRA.bogies[i]) - yaw) })
        for (const axle of it.axles) axle.rotation.x = s / TATRA.wheel
        it.open(THREE.MathUtils.smoothstep(t.open, 0, 1))
        it.brake(steered ? this.halt > 0.1 || t.pace < 0.05 : t.push < -0.25 || t.pace < 0.05)
        it.blink(side as -1 | 0 | 1, time % 0.8 < 0.45)
        if (k || gone > 30) return
        it.dials(t.pace * 3.6, clamp(t.push / 1.4, -1, 1))
        it.pedals(steered ? this.go : clamp(t.push, 0, 1), steered ? Math.min(1, this.halt) : clamp(-t.push, 0, 1))
      })
      const goal = t.s > HALTS[0].s - 30 && t.s < HALTS[DEPOT].s ? 'Южное депо' : 'Ботаническая'
      if (t.group.userData.goal !== goal) {
        t.group.userData.goal = goal
        for (const { it } of t.wagons) it.route(goal)
      }
      const clerk = t.conductor.group
      clerk.visible = far < 110
      if (clerk.parent === t.group) {
        const post = TATRA.conductor.at[2]
        const owed = mine && !this.paid && !this.wagon
        const goal = owed ? clamp(this.z + (this.z > clerk.position.z ? -0.8 : 0.8), TATRA.walk[1], TATRA.walk[3]) : post
        const gap = goal - clerk.position.z
        const pace = Math.abs(gap) > 0.12 ? 1.1 : 0
        clerk.position.z += clamp(gap, -pace * dt, pace * dt)
        clerk.rotation.set(0, pace ? (gap > 0 ? 0 : Math.PI) : Math.atan2(this.x - clerk.position.x, this.z - clerk.position.z), 0)
        t.conductor.animate(dt, pace)
        if (!owed && !pace) t.conductor.sit({ kind: 'gazelle', near: t.post, steer: 0 }, -1)
      }
      for (const { person } of t.riders) person.group.visible = far < 110
      if (!steered) t.driver.group.visible = far < 110
      t.spark.position.set(0, TATRA.wire, 0)
      t.spark.visible = t.pace > 3 && Math.random() < dt * 0.7
    }
  }

  drift = 0

  place(dt: number) {
    const t = this.train!
    const at = this.local(new THREE.Vector3(this.x, TATRA.floor, this.z))
    if (this.role === 'drive') return this.local(new THREE.Vector3(...TATRA.driver.at).setY(TATRA.floor), 0)
    if (this.seat >= 0) return this.local(new THREE.Vector3(...TATRA.seats[this.seat].at).setY(TATRA.floor))
    const { group } = this.hero
    if (group.parent !== this.scene) this.scene.add(group)
    group.position.copy(at)
    group.quaternion.copy(t.wagons[this.wagon].it.group.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.turn))
    this.hero.animate(dt, this.stride)
    return at
  }

  aim(camera: THREE.PerspectiveCamera, yaw: number, pitch: number) {
    const car = this.floor!
    const ahead = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    if (this.role === 'drive' && this.inside) {
      this.hero.group.visible = false
      camera.position.copy(this.local(new THREE.Vector3(...TATRA.eye), 0))
      camera.lookAt(camera.position.clone().add(ahead))
      return
    }
    this.hero.group.visible = true
    if (this.role === 'drive') {
      const focus = this.local(new THREE.Vector3(0, 2.7, 1.5), 0)
      camera.position.copy(focus).addScaledVector(ahead, -15)
      camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z) + 0.5, car.position.y + 6.8 * Math.max(0, Math.cos(wrap(yaw - car.rotation.y))) ** 6)
      camera.lookAt(focus)
      return
    }
    const eye = this.seat < 0 ? new THREE.Vector3(this.x, TATRA.floor + 1.55, this.z) : new THREE.Vector3(...TATRA.seats[this.seat].at).setY(TATRA.floor + 1.32)
    const focus = this.local(eye.clone())
    const back = ahead.clone().negate().applyQuaternion(car.quaternion.clone().invert())
    const [low, high] = [[-TATRA.half + 0.17, TATRA.floor + 0.3, TATRA.walk[1] - 0.1], [TATRA.half - 0.17, TATRA.ceiling - 0.12, TATRA.walk[3] + 0.1]]
    const reach = Math.max(0.05, Math.min(2.2, ...back.toArray().map((d, k) => (Math.abs(d) < 1e-4 ? 9 : ((d > 0 ? high : low)[k] - eye.toArray()[k]) / d))))
    camera.position.copy(focus).addScaledVector(ahead, -reach)
    camera.lookAt(camera.position.clone().add(ahead))
    this.hero.group.visible = reach > 0.75
  }

  glow(dome: THREE.PointLight, beam: THREE.SpotLight) {
    dome.position.copy(this.local(new THREE.Vector3(0, TATRA.ceiling - 0.25, this.role === 'drive' ? TATRA.driver.at[2] - 0.4 : this.z)))
    dome.distance = 5
    dome.intensity = (this.role === 'drive' ? 0.5 : 2.2) * night.value
    if (this.role !== 'drive') return
    beam.position.copy(this.local(new THREE.Vector3(0, 0.95, TATRA.nose + 0.1), 0))
    beam.target.position.copy(this.local(new THREE.Vector3(0, 0.1, TATRA.nose + 16), 0))
    beam.intensity = 70 * (0.25 + 0.75 * night.value)
  }

  tip() {
    const t = this.train!
    const offer = this.offer(new THREE.Vector3())
    if (this.role !== 'drive') return offer ? `E: ${offer.label}` : ''
    const gap = Math.round(round(HALTS[t.next].s - TATRA.nose - t.s + 20) - 20)
    return `${HALTS[t.next].name}: ${gap} м${t.pace < 0.2 ? ` · E: ${offer!.label}` : ''}`
  }
}
