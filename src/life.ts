import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import { height, within } from './terrain'
import { Car, CarKind, SPECS } from './car'
import { Person } from './person'
import { isRed, signals } from './props'

type Edge = { a: number[]; b: number[]; len: number; lane: number; pace: number; next: Edge[] }

function network(kinds: string[], both: boolean) {
  const starts = new Map<string, Edge[]>()
  const edges: Edge[] = []
  for (const r of map.roads) {
    if (!kinds.includes(r.kind)) continue
    for (let i = 1; i < r.pts.length; i++) {
      const pairs = r.oneway && !both ? [[r.pts[i - 1], r.pts[i]]] : [[r.pts[i - 1], r.pts[i]], [r.pts[i], r.pts[i - 1]]]
      for (const [a, b] of pairs) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (len < 0.1 || !within(a[0], a[1], 8) || !within(b[0], b[1], 8)) continue
        const e: Edge = { a, b, len, lane: both ? 0.5 : r.oneway ? 0 : r.width * 0.25, pace: r.kind === 'secondary' ? 10.5 : r.kind === 'tertiary' ? 8.5 : 6.5, next: [] }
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
    const main = this.edges.filter((e) => e.pace > 8)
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

export class Crowd {
  people: { person: Person; edge: Edge; s: number; pace: number; panic: number; push: THREE.Vector3; yaw: number }[] = []

  private edges: Edge[]
  private busy: Edge[]

  constructor(scene: THREE.Scene, count: number, gathering: THREE.Vector3[]) {
    const edges = this.edges = network(['footway'], true)
    this.busy = network(['secondary', 'tertiary'], true)
    for (let i = 0; i < count; i++) {
      const edge = edges[Math.floor(Math.random() * edges.length)]
      const person = new Person(i + 1, scene, 0.95 + Math.random() * 0.08)
      const idle = gathering[i]
      const item = { person, edge, s: Math.random() * edge.len, pace: idle ? 0 : 1 + Math.random() * 0.55, panic: 0, push: new THREE.Vector3(), yaw: Math.random() * 6.3 }
      if (idle) {
        person.group.position.copy(idle)
        person.group.rotation.y = item.yaw
      }
      this.people.push(item)
    }
  }

  update(dt: number, threats: { p: THREE.Vector3; v: number }[], hero: THREE.Vector3) {
    for (const c of this.people) {
      const g = c.person.group
      for (const t of threats) {
        const dx = g.position.x - t.p.x
        const dz = g.position.z - t.p.z
        const gap = Math.hypot(dx, dz)
        if (t.v > 3 && gap < 3 + t.v * 0.42) {
          c.panic = 1.6
          c.push.set(dx / (gap || 1), 0, dz / (gap || 1)).multiplyScalar(5.2)
        }
      }
      if (c.panic > 0) {
        c.panic -= dt
        g.position.addScaledVector(c.push, dt)
        c.yaw = Math.atan2(c.push.x, c.push.z)
        g.rotation.y = c.yaw
        c.person.animate(dt, 5.2)
        continue
      }
      if (c.pace === 0) {
        c.person.animate(dt, 0)
        continue
      }
      if (Math.hypot(g.position.x - hero.x, g.position.z - hero.z) > 135) {
        const near = this.edges.filter((e) => Math.abs(Math.hypot(e.a[0] - hero.x, e.a[1] - hero.z) - 80) < 38)
        const street = near.filter((e) => this.busy.some((b) => Math.hypot(b.a[0] - e.a[0], b.a[1] - e.a[1]) < 16))
        const close = street.length && Math.random() < 0.75 ? street : near
        if (close.length) {
          c.edge = close[Math.floor(Math.random() * close.length)]
          c.s = 0
          g.position.set(c.edge.a[0], 0, c.edge.a[1])
        }
      }
      c.s += c.pace * dt
      while (c.s > c.edge.len) {
        c.s -= c.edge.len
        const back = { ...c.edge, a: c.edge.b, b: c.edge.a }
        c.edge = c.edge.next.length ? c.edge.next[Math.floor(Math.random() * c.edge.next.length)] : { ...back, next: c.edge.next }
        if (!c.edge.next.length) c.s = Math.min(c.s, c.edge.len * 0.5)
      }
      const { a, b, len, lane } = c.edge
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const x = a[0] + d[0] * c.s - d[1] * lane
      const z = a[1] + d[1] * c.s + d[0] * lane
      if (g.position.lengthSq() === 0) g.position.set(x, 0, z)
      const step = Math.min(1, dt * 3)
      g.position.x += (x - g.position.x) * step
      g.position.z += (z - g.position.z) * step
      g.position.y = height(g.position.x, g.position.z)
      const want = Math.atan2(d[0], d[1])
      c.yaw += Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)) * Math.min(1, dt * 5)
      g.rotation.y = c.yaw
      c.person.animate(dt, c.pace)
    }
  }
}
