import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import west from './botanika.json'
import { along, HALF, height, MID, SLIDE, WATER, within } from './terrain'
import { Car, CarKind, SPECS } from './car'
import { Person } from './person'
import { isRed, signals, STOPS } from './props'

type Edge = { a: number[]; b: number[]; len: number; lane: number; pace: number; next: Edge[] }

function network(kinds: string[], both: boolean) {
  const starts = new Map<string, Edge[]>()
  const edges: Edge[] = []
  const street = [[-586.87, 715.22], ...west.street.filter((_, i, all) => i % 4 === 0 || i === all.length - 1)]
  const beyond = both ? [] : [{ kind: 'west', width: 21, oneway: false, pts: street }, { kind: 'west', width: 34, oneway: false, pts: [street.at(-1)!, ...west.avenue.filter((_, i) => i % 4 === 3)] }]
  for (const r of [...map.roads, ...beyond]) {
    if (!kinds.includes(r.kind) && r.kind !== 'west') continue
    for (let i = 1; i < r.pts.length; i++) {
      const pairs = r.oneway && !both ? [[r.pts[i - 1], r.pts[i]]] : [[r.pts[i - 1], r.pts[i]], [r.pts[i], r.pts[i - 1]]]
      for (const [a, b] of pairs) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len < 0.1 || (r.kind !== 'west' && (!within(a[0], a[1], 8) || !within(b[0], b[1], 8)))) continue
        const e: Edge = { a, b, len, lane: both ? 0.5 : r.oneway ? 0 : r.width * 0.25, pace: r.kind === 'west' ? 13 : r.kind === 'secondary' ? 10.5 : r.kind === 'tertiary' ? 8.5 : 6.5, next: [] }
        edges.push(e)
        starts.set(a.join(), [...(starts.get(a.join()) ?? []), e])
      }
    }
  }
  for (const e of edges) e.next = (starts.get(e.b.join()) ?? []).filter((n) => n.b.join() !== e.a.join())
  return edges
}

const PAINTS = [0xb8bcc0, 0x20242a, 0x8c1d18, 0xe8e6e0, 0x24425e, 0x57615a, 0x7d7466, 0x3f4a55]

export class Traffic {
  cars: { car: Car; riders: Person[]; edge: Edge; s: number; pace: number; body: RAPIER.RigidBody; yaw: number; wait: number; swerve: number }[] = []
  private edges = network(['secondary', 'tertiary', 'residential'], false)

  constructor(scene: THREE.Scene, private world: RAPIER.World, count: number) {
    const main = this.edges.filter((e) => e.pace > 8 && within(e.a[0], e.a[1]))
    for (let i = 0; i < count; i++) {
      const kind: CarKind = (['sedan', 'vesta', 'logan', 'solaris', 'nine', 'jolion', 'suv', 'sedan', 'gazelle', 'vesta'] as const)[i % 10]
      const pool = i % 4 ? main : this.edges
      const edge = pool[Math.floor((i / count) * pool.length)]
      const car = new Car(kind, PAINTS[i % PAINTS.length], scene)
      const s = SPECS[kind]
      const riders = [1, -1].slice(0, i % 3 ? 1 : 2).map((side) => {
        const rider = new Person(200 + i * 3 + side, scene)
        rider.sit(car, side)
        return rider
      })
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(edge.a[0], 0.8, edge.a[1]))
      world.createCollider(RAPIER.ColliderDesc.cuboid(s.width / 2, 0.55, s.length / 2), body)
      this.cars.push({ car, riders, edge, s: Math.random() * edge.len, pace: 0, body, yaw: Math.atan2(edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]), wait: 0, swerve: 0 })
    }
  }

  update(dt: number, obstacles: THREE.Vector3[], time: number, buses: THREE.Vector3[]) {
    const red = signals.filter((s) => isRed(s.group, time))
    for (const t of this.cars) {
      const p = t.car.group.position
      const fx = Math.sin(t.yaw)
      const fz = Math.cos(t.yaw)
      let target = t.edge.pace
      const ahead = (x: number, z: number, reach: number) => {
        const dx = x - p.x
        const dz = z - p.z
        const along = dx * fx + dz * fz
        if (along > 0.5 && along < reach && Math.abs(dx * fz - dz * fx) < 1.9) target = Math.min(target, Math.max(0, (along - 6.2) * 0.9))
      }
      if (t.wait < 3.5) for (const o of obstacles) ahead(o.x, o.z, 15)
      const held = target < 0.4
      if (held && t.wait < 1.6 && t.wait + dt >= 1.6) dispatchEvent(new CustomEvent('horn', { detail: Math.hypot(p.x - obstacles[0].x, p.z - obstacles[0].z) }))
      t.wait = held ? t.wait + dt : t.wait > 3.5 ? (t.wait + dt > 9 ? 0 : t.wait + dt) : 0
      t.swerve += ((t.wait > 3.5 ? 2.3 : 0) - t.swerve) * Math.min(1, dt * 1.4)
      if (t.wait > 3.5) target = Math.min(target, 2.6)
      for (const b of buses) ahead(b.x, b.z, 17)
      for (const other of this.cars) if (other !== t) ahead(other.car.group.position.x, other.car.group.position.z, 16)
      for (const { x, z, d } of red) {
        const along = (x - p.x) * fx + (z - p.z) * fz
        if (along > 5 && along < 26 && Math.abs((x - p.x) * fz - (z - p.z) * fx) < 5 && Math.abs(d[0] * fx + d[1] * fz) > 0.8) target = Math.min(target, Math.max(0, (along - 8) * 0.7))
      }
      t.pace += THREE.MathUtils.clamp(target - t.pace, -9 * dt, 2.6 * dt)
      t.s += t.pace * dt
      while (t.s > t.edge.len) {
        t.s -= t.edge.len
        const d = [(t.edge.b[0] - t.edge.a[0]) / t.edge.len, (t.edge.b[1] - t.edge.a[1]) / t.edge.len]
        const options = t.edge.next.map((n) => ({ n, dot: ((n.b[0] - n.a[0]) * d[0] + (n.b[1] - n.a[1]) * d[1]) / n.len })).filter((o) => o.dot > -0.3)
        const straight = options.filter((o) => o.dot > 0.85)
        const pool = straight.length && Math.random() < 0.82 ? straight : options
        const lost = Math.hypot(p.x - obstacles[0].x, p.z - obstacles[0].z) > 420
        const far = this.edges.filter((e) => e.pace > 8 && Math.abs(Math.hypot(e.a[0] - obstacles[0].x, e.a[1] - obstacles[0].z) - 300) < 90 && !buses.some((b) => Math.hypot(b.x - e.a[0], b.z - e.a[1]) < 18))
        if (pool.length && (!lost || !far.length)) t.edge = pool[Math.floor(Math.random() * pool.length)].n
        else {
          if (!far.length) far.push(...this.edges)
          t.edge = far[Math.floor(Math.random() * far.length)]
          t.yaw = Math.atan2(t.edge.b[0] - t.edge.a[0], t.edge.b[1] - t.edge.a[1])
          p.set(t.edge.a[0], 0, t.edge.a[1])
        }
      }
      const { a, b, len } = t.edge
      const lane = t.edge.lane + t.swerve
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const ease = Math.min(1, dt * (2.2 + t.pace * 0.35))
      const x = p.x + (a[0] + d[0] * t.s - d[1] * lane - p.x) * (p.lengthSq() === 0 ? 1 : ease)
      const z = p.z + (a[1] + d[1] * t.s + d[0] * lane - p.z) * (p.lengthSq() === 0 ? 1 : ease)
      const want = Math.atan2(d[0], d[1])
      t.yaw += Math.atan2(Math.sin(want - t.yaw), Math.cos(want - t.yaw)) * Math.min(1, dt * (0.8 + t.pace * 0.32))
      const y = height(x, z)
      t.car.pose(x, y, z, t.yaw, t.pace, dt)
      t.body.setNextKinematicTranslation({ x, y: y + 0.8, z })
      t.body.setNextKinematicRotation(t.car.group.quaternion)
    }
  }

  take(car: Car) {
    const i = this.cars.findIndex((t) => t.car === car)
    const [t] = this.cars.splice(i, 1)
    this.world.removeRigidBody(t.body)
    for (const rider of t.riders) {
      rider.group.removeFromParent()
      rider.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
    }
    car.activate(this.world, car.group.position.x, car.group.position.z, t.yaw)
  }
}

type Need = 'home' | 'errand' | 'trip' | 'play' | 'stroll' | 'talk'
type Resident = { person: Person; pace: number; needs: Record<Need, number>; goal: Need; been: number[][]; path: number[][]; step: number; rest: number; v: THREE.Vector3; yaw: number; stuck: number; best: number }

const CELL = 2
const ROW = HALF
const GROWTH: Record<Need, number> = { home: 0.004, errand: 0.005, trip: 0.004, play: 0.006, stroll: 0.006, talk: 0.014 }
const REST: Record<Need, [number, number]> = { home: [20, 60], errand: [15, 50], trip: [20, 60], play: [30, 90], stroll: [6, 25], talk: [20, 50] }

export class Crowd {
  people: Resident[] = []
  private places: { need: Need; at: number[] }[] = []
  private toll = new Float32Array(ROW * ROW)
  private price = new Float32Array(ROW * ROW)
  private parked = new Set<number>()
  private trod: number[][]
  private ball = new RAPIER.Ball(0.38)
  private down = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  private search?: { c: Resident; route: Generator<undefined, number[][]> }
  private turn = 0
  private last = new THREE.Vector3(Infinity, 0, 0)

  constructor(scene: THREE.Scene, private world: RAPIER.World, private ground: (x: number, z: number) => number, count: number, gathering: THREE.Vector3[]) {
    for (const { pts, kind } of map.areas) {
      if (kind === 'parking') continue
      const [xs, zs] = [0, 1].map((k) => pts.map((p) => p[k]))
      for (let x = Math.min(...xs); x < Math.max(...xs); x += CELL) for (let z = Math.min(...zs); z < Math.max(...zs); z += CELL) {
        if (pts.reduce((odd, a, i) => { const b = pts[(i + 1) % pts.length]; return a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd }, false)) this.toll[this.cell(x, z)] = 3.5
      }
    }
    for (const [kinds, half, toll] of [[['path', 'steps'], 0, 1.2], [['footway'], 0, 1], [['residential'], 2, 2.4], [['secondary', 'tertiary', 'primary'], 4, 9]] as const) {
      for (const { a, b, len } of network([...kinds], true)) for (let s = 0; s < len; s += 1) for (let off = -half; off <= half; off += 1) {
        this.toll[this.cell(a[0] + ((b[0] - a[0]) * s - (b[1] - a[1]) * off) / len, a[1] + ((b[1] - a[1]) * s + (b[0] - a[0]) * off) / len)] = toll
      }
    }
    this.trod = network(['footway', 'service'], true).filter(({ a, b }) => a.join() < b.join()).flatMap(({ a, b, len }) => Array.from({ length: Math.ceil(len / 8) }, (_, i) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i * 8) / len))).filter(([x, z]) => along(x, z).gap > 8)
    for (const b of map.buildings) {
      const need: Need = b.type === 'apartments' ? 'home' : 'errand'
      if (!b.street || !within(b.pts[0][0], b.pts[0][1], 20)) continue
      const sides = b.pts.map((p, i) => [p, b.pts[(i + 1) % b.pts.length]]).sort(([a, b], [c, d]) => Math.hypot(d[0] - c[0], d[1] - c[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]))
      for (const [p, q] of sides.slice(0, 2)) {
        const len = Math.hypot(q[0] - p[0], q[1] - p[1])
        this.places.push({ need, at: [(p[0] + q[0]) / 2 + ((q[1] - p[1]) / len) * 4, (p[1] + q[1]) / 2 - ((q[0] - p[0]) / len) * 4] })
      }
    }
    for (const [x, z] of STOPS) this.places.push({ need: 'trip', at: [x, z] })
    for (const a of map.areas) if (a.kind !== 'parking') this.places.push({ need: 'play', at: [0, 1].map((k) => a.pts.reduce((sum, p) => sum + p[k], 0) / a.pts.length) })
    for (const s of [12, 40, 80, 112]) this.places.push({ need: 'play', at: [SLIDE[s].x - 4, SLIDE[s].z + 9] })
    for (const [i, at] of this.trod.entries()) if (i % 5 === 0) this.places.push({ need: 'stroll', at })
    this.places = this.places.filter(({ at: [x, z] }) => along(x, z).gap > 8)
    for (let i = 0; i < count; i++) {
      const person = new Person(i + 1, scene, 0.95 + Math.random() * 0.08)
      const idle = gathering[i]
      const needs = Object.fromEntries(Object.keys(GROWTH).map((need) => [need, Math.random()])) as Record<Need, number>
      const item: Resident = { person, pace: 1 + Math.random() * 0.55, needs, goal: 'stroll', been: [], path: [], step: 0, rest: idle ? 40 + Math.random() * 260 : Math.random() * 4, v: new THREE.Vector3(), yaw: Math.random() * 6.3, stuck: 0, best: Infinity }
      const [x, z] = this.trod[Math.floor(Math.random() * this.trod.length)]
      person.group.position.copy(idle ?? new THREE.Vector3(x, height(x, z), z))
      person.group.rotation.y = item.yaw
      this.people.push(item)
    }
  }

  private cell(x: number, z: number) {
    const [i, j] = [Math.floor((x - MID[0] + HALF) / CELL), Math.floor((z - MID[1] + HALF) / CELL)]
    return i < 0 || j < 0 || i >= ROW || j >= ROW ? 0 : j * ROW + i
  }

  private spot(cell: number) {
    return [(cell % ROW) * CELL + CELL / 2 + MID[0] - HALF, Math.floor(cell / ROW) * CELL + CELL / 2 + MID[1] - HALF]
  }

  private solid(x: number, y: number, z: number) {
    return !!this.world.intersectionWithShape({ x, y: y + 0.9, z }, { x: 0, y: 0, z: 0, w: 1 }, this.ball, RAPIER.QueryFilterFlags.ONLY_FIXED, undefined, undefined, undefined, (c) => c.shape.type !== RAPIER.ShapeType.HeightField)
  }

  private cost(cell: number) {
    if (this.price[cell]) return this.price[cell]
    const [x, z] = this.spot(cell)
    const y = height(x, z)
    const flags = this.ground(x, z)
    const toll = this.toll[cell]
    const steep = Math.max(Math.abs(height(x + 1, z) - height(x - 1, z)), Math.abs(height(x, z + 1) - height(x, z - 1))) / 2
    const shut = (flags & 4 && !toll) || !within(x, z, 10) || y < WATER + 0.3 || steep > 0.6 || this.solid(x, y, z)
    const track = along(x, z)
    return this.price[cell] = shut ? Infinity : track.gap < 5 ? (track.s > 22 && track.s < 35 ? 6 : 30) : flags & 2 ? (toll > 5 ? 2.5 : 1) : toll || (flags & 1 ? 1.4 : 5)
  }

  private fee(cell: number) {
    return this.cost(cell) + (this.parked.has(cell) ? 5 : 0)
  }

  private *route(from: number[], to: number[]): Generator<undefined, number[][]> {
    let goal = this.cell(to[0], to[1])
    const start = this.cell(from[0], from[1])
    if (this.cost(goal) === Infinity) {
      goal = [1, -1, ROW, -ROW, 2, -2, 2 * ROW, -2 * ROW].map((d) => goal + d).find((c) => this.cost(c) < Infinity) ?? goal
      to = this.spot(goal)
    }
    if (this.cost(goal) === Infinity) return []
    const far = (c: number) => Math.hypot((c % ROW) - (goal % ROW), Math.floor(c / ROW) - Math.floor(goal / ROW))
    const [came, spent] = [new Map<number, number>(), new Map([[start, 0]])]
    const heap: [number, number][] = [[far(start), start]]
    const done = new Set<number>()
    while (heap.length && done.size < 7000) {
      const [, here] = heap[0]
      const tail = heap.pop()!
      if (heap.length) {
        let i = 0
        for (;;) {
          let k = 2 * i + 1
          if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++
          if (k >= heap.length || heap[k][0] >= tail[0]) break
          heap[i] = heap[k]
          i = k
        }
        heap[i] = tail
      }
      if (here === goal) {
        const cells = [goal]
        while (came.has(cells[0])) cells.unshift(came.get(cells[0])!)
        const path = [from]
        for (let i = 0; i < cells.length - 1;) {
          const [ax, az] = path.at(-1)!
          let k = i + 1
          for (let j = i + 2; j < cells.length && j < i + 40; j++) {
            const [bx, bz] = j === cells.length - 1 ? to : this.spot(cells[j])
            const len = Math.hypot(bx - ax, bz - az)
            const [dx, dz] = [(bx - ax) / len, (bz - az) / len]
            let sum = 0
            for (let s = 0.5; s < len; s += 1) {
              const [x, z] = [ax + dx * s, az + dz * s]
              sum += Math.max(this.cost(this.cell(x - dz * 0.6, z + dx * 0.6)), this.cost(this.cell(x + dz * 0.6, z - dx * 0.6))) === Infinity ? Infinity : this.fee(this.cell(x, z)) / CELL
            }
            if (sum > (spent.get(cells[j])! - spent.get(cells[i])!) * 1.02 + 0.5) break
            k = j
          }
          i = k
          path.push(i === cells.length - 1 ? to : this.spot(cells[i]))
          yield
        }
        return path
      }
      if (done.has(here)) continue
      done.add(here)
      if (done.size % 40 === 0) yield
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = here + dx + dz * ROW
        if (next < 0 || next >= ROW * ROW || done.has(next) || this.cost(next) === Infinity || (dx && dz && (this.cost(here + dx) === Infinity || this.cost(here + dz * ROW) === Infinity))) continue
        const total = spent.get(here)! + this.fee(next) * Math.hypot(dx, dz)
        if (total >= (spent.get(next) ?? Infinity)) continue
        spent.set(next, total)
        came.set(next, here)
        let i = heap.length
        const item: [number, number] = [total + far(next) * 1.25, next]
        while (i > 0 && heap[(i - 1) >> 1][0] > item[0]) {
          heap[i] = heap[(i - 1) >> 1]
          i = (i - 1) >> 1
        }
        heap[i] = item
      }
    }
    return []
  }

  private decide(c: Resident, hero: THREE.Vector3) {
    const { x, z } = c.person.group.position
    const chats = this.people.filter((o) => o !== c && o.rest > o.person.group.position.distanceTo(c.person.group.position)).map(({ person: { group: { position: p } }, yaw }) => ({ need: 'talk' as Need, at: [p.x + Math.sin(yaw) * 1.2, p.z + Math.cos(yaw) * 1.2] }))
    let best: (typeof this.places)[number] | undefined
    let top = -Infinity
    for (const place of [...chats, ...this.places]) {
      const [dx, dz] = [place.at[0] - x, place.at[1] - z]
      const [far, out] = [Math.hypot(dx, dz), Math.hypot(place.at[0] - hero.x, place.at[1] - hero.z)]
      if (far < (place.need === 'talk' ? 5 : 35) || far > 190 || out > 115 || c.been.some((b) => Math.hypot(b[0] - place.at[0], b[1] - place.at[1]) < 30)) continue
      const want = c.needs[place.need] - far / 260 - Math.max(0, out - 70) / 300 + ((dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) / far) * 0.25 + Math.random() * 0.4
      if (want < top || this.people.filter((o) => o !== c && [o.been.at(-1), o.rest > 0 && [o.person.group.position.x, o.person.group.position.z]].some((b) => b && Math.hypot(b[0] - place.at[0], b[1] - place.at[1]) < 7)).length > 1) continue
      best = place
      top = want
    }
    if (!best) {
      c.rest = 2 + Math.random() * 3
      return
    }
    c.goal = best.need
    c.been = [...c.been.slice(-2), best.at]
    this.search = { c, route: this.route([x, z], best.need === 'talk' ? best.at : best.at.map((v) => v + (Math.random() - 0.5) * 4)) }
  }

  update(dt: number, movers: { p: THREE.Vector3; v: THREE.Vector3 }[], hero: THREE.Vector3) {
    const began = performance.now()
    while (this.search && performance.now() - began < 1) {
      const { c, route } = this.search
      const found = route.next()
      if (!found.done) continue
      this.search = undefined
      c.path = found.value
      c.step = 1
      c.stuck = 0
      c.best = Infinity
      if (!c.path.length) {
        c.needs[c.goal] /= 2
        c.rest = 1 + Math.random() * 2
      }
    }
    const jumped = !(this.last.distanceTo(hero) < 30)
    this.last.copy(hero)
    let moved = false
    let spots: number[][] | undefined
    this.turn = (this.turn + 1) % this.people.length
    for (let n = 0; n < this.people.length; n++) {
      const c = this.people[(n + this.turn) % this.people.length]
      const g = c.person.group
      const p = g.position
      for (const need of Object.keys(GROWTH) as Need[]) c.needs[need] = Math.min(1.5, c.needs[need] + GROWTH[need] * dt)
      if ((jumped || !moved) && Math.hypot(p.x - hero.x, p.z - hero.z) > 135) {
        moved = true
        spots ??= this.trod.filter(([x, z]) => Math.hypot(x - hero.x, z - hero.z) < 133)
        const list = spots
        const room = this.people.filter((o) => Math.hypot(o.person.group.position.x - hero.x, o.person.group.position.z - hero.z) < 135).length < list.length / 5
        const free = room && Array.from({ length: 12 }, () => list[Math.floor(Math.random() * list.length)]).find(([x, z]) => Math.hypot(x - hero.x, z - hero.z) > (jumped ? 12 : 116) && this.cost(this.cell(x, z)) < Infinity && !this.people.some((o) => Math.hypot(o.person.group.position.x - x, o.person.group.position.z - z) < 12))
        if (free) {
          const [x, z] = free
          p.set(x, height(x, z), z)
          c.v.set(0, 0, 0)
          c.path = []
          c.been = []
          c.rest = 0
          if (this.search?.c === c) this.search = undefined
        }
      }
      const want = new THREE.Vector3()
      const walking = c.rest <= 0 && c.step < c.path.length
      let look = c.yaw
      if (c.rest > 0) {
        c.rest -= dt
        const friend = this.people.find((o) => o !== c && o.rest > 0 && o.person.group.position.distanceTo(p) < 2.6)
        if (friend) look = Math.atan2(friend.person.group.position.x - p.x, friend.person.group.position.z - p.z)
      } else if (!walking) {
        if (!this.search) {
          this.parked = new Set(movers.filter(({ v }) => v.length() < 0.3).flatMap(({ p: m }) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => this.cell(m.x + i, m.z + j))))
          this.decide(c, hero)
        }
      } else {
        const [from, to] = [c.path[c.step - 1], c.path[c.step]]
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
        const [dx, dz] = [(to[0] - from[0]) / len, (to[1] - from[1]) / len]
        const final = c.step === c.path.length - 1
        const lane = final ? 0 : 0.45
        want.set(to[0] - dz * lane - p.x, 0, to[1] + dx * lane - p.z)
        const far = want.length()
        const left = (to[0] - p.x) * dx + (to[1] - p.z) * dz
        c.stuck = far < c.best - 0.3 ? 0 : c.stuck + dt
        if (c.stuck === 0) c.best = far
        want.setLength(c.pace)
        if (far < 0.8 || (left < 0 && far < 3)) {
          c.step++
          c.stuck = 0
          c.best = Infinity
          if (final) {
            c.needs[c.goal] = 0
            const [low, high] = REST[c.goal]
            c.rest = low + Math.random() * (high - low)
            const friend = this.people.find((o) => o !== c && o.rest > 0 && o.person.group.position.distanceTo(p) < 2.6)
            if (friend) friend.rest = c.rest = Math.max(friend.rest, c.rest)
            else if (c.goal === 'talk') c.rest = 1
          }
        } else if (c.stuck > 5) c.path = []
      }
      const [hx, hz] = [want.x / c.pace, want.z / c.pace]
      const dodge = (q: THREE.Vector3, v: THREE.Vector3 | undefined, wide: number) => {
        const [dx, dz] = [q.x - p.x, q.z - p.z]
        const gap = Math.hypot(dx, dz)
        if (gap > wide + 2 || gap < 0.01) return
        if (gap < wide && (walking || gap < 0.6)) want.add(new THREE.Vector3(-dx, 0, -dz).multiplyScalar(((wide - gap) * 2) / gap))
        const aside = dz * hx - dx * hz
        if (!walking || dx * hx + dz * hz < 0 || Math.abs(aside) > wide || (v && (c.v.x - v.x) * hx + (c.v.z - v.z) * hz < 0.2)) return
        const side = aside > wide * 0.25 ? -1 : 1
        const way = this.cost(this.cell(p.x - hz * side * 1.5, p.z + hx * side * 1.5)) < Infinity ? side : -side
        want.x -= hz * way * c.pace * 0.7
        want.z += hx * way * c.pace * 0.7
      }
      for (const o of this.people) if (o !== c) dodge(o.person.group.position, o.v, 0.8)
      dodge(hero, undefined, 0.9)
      for (const { p: m, v } of movers) if (v.length() < 1.2) dodge(m, undefined, 1.7)
      const near = Math.hypot(p.x - hero.x, p.z - hero.z) < 60
      if (near && walking && this.solid(p.x + hx * 0.8, p.y, p.z + hz * 0.8)) {
        const side = this.solid(p.x + hx * 0.8 - hz * 0.8, p.y, p.z + hz * 0.8 + hx * 0.8) ? -1 : 1
        want.x += (-hz * side - hx * 0.4) * c.pace
        want.z += (hx * side - hz * 0.4) * c.pace
      }
      if (walking && want.lengthSq() > 0) {
        look = Math.atan2(want.x, want.z)
        want.setLength(c.pace * Math.max(0.25, Math.cos(look - c.yaw)))
      }
      let push = 2.6
      for (const { p: m, v } of movers) {
        const speed = v.length()
        if (speed < 1.2) continue
        const [fx, fz] = [v.x / speed, v.z / speed]
        const ahead = (p.x - m.x) * fx + (p.z - m.z) * fz
        const across = (p.x - m.x) * fz - (p.z - m.z) * fx
        if (ahead < -3 || ahead > 4 + speed * 3 || Math.abs(across) > 5.5) continue
        const toward = want.x * fz - want.z * fx
        if (Math.abs(across) > 2.6) {
          if (toward * across < 0 && (Math.abs(across) - 2.6) / Math.abs(toward) < (ahead + 4) / speed) {
            want.x -= fz * toward
            want.z += fx * toward
            c.stuck = 0
          }
          continue
        }
        let side = Math.sign(across + (c.v.x * fz - c.v.z * fx) * 0.6) || 1
        const out = 2.9 * side - across
        if (this.cost(this.cell(p.x + fz * out, p.z - fx * out)) === Infinity) side = -side
        const need = (2.9 - side * across) / Math.max(0.4, (ahead - 2.5) / speed - 0.3)
        if (toward * side >= need) continue
        want.set(fz, 0, -fx).multiplyScalar(side * THREE.MathUtils.clamp(need, 1, 3.6))
        push = need > 1.9 ? 5.5 : 3
      }
      c.v.add(want.sub(c.v).clampLength(0, push * dt))
      const speed = c.v.length()
      if (speed > 0.04) {
        p.addScaledVector(c.v, dt)
        let floor = height(p.x, p.z)
        if (near) {
          Object.assign(this.down.origin, { x: p.x, y: p.y + 0.4, z: p.z })
          const hit = this.world.castRay(this.down, 1, true, RAPIER.QueryFilterFlags.ONLY_FIXED)
          if (hit?.timeOfImpact) floor = Math.max(floor, p.y + 0.4 - hit.timeOfImpact)
        }
        p.y += (floor - p.y) * Math.min(1, dt * 10)
        if (push !== 2.6 && speed > 0.25) look = Math.atan2(c.v.x, c.v.z)
      }
      c.yaw += THREE.MathUtils.clamp(Math.atan2(Math.sin(look - c.yaw), Math.cos(look - c.yaw)) * 4, -2.4, 2.4) * dt
      g.rotation.y = c.yaw
      c.person.animate(dt, speed)
    }
  }
}
