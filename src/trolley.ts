import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import route from './trolley.json'
import { built, busLane, lift, loaded } from './project'
import { height } from './terrain'
import { posts, signals, isRed } from './props'
import { Person } from './person'
import { CABINS, type Car } from './car'
import { ZIU, ziuFleet, type Ziu } from './ziu'

const UP = new THREE.Vector3(0, 1, 0)

export const track = (() => {
  const raw: number[][] = []
  route.lanes.forEach((lane, i) => {
    const [a, b] = [route.line[i], route.line[i + 1]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = raw.length ? raw[raw.length - 1][2] : 0; s < len; s += 1) {
      const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
      const off = loaded ? busLane(x, z, d[0], d[1], lane) : lane
      raw.push([x - d[1] * off, z + d[0] * off, s + 1 - len])
    }
  })
  let line = raw.map(([x, z]) => [x, z])
  for (let pass = 0; pass < 2; pass++) line = line.map((_, i) => {
    const reach = Math.min(5, i, line.length - 1 - i)
    const near = line.slice(i - reach, i + reach + 1)
    return [0, 1].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length)
  })
  return line
})()
const END = track.length - 1
const spot = (s: number) => {
  const t = THREE.MathUtils.clamp(s, 0, END - 0.001)
  const [i, k] = [Math.floor(t), t % 1]
  return [track[i][0] + (track[i + 1][0] - track[i][0]) * k, track[i][1] + (track[i + 1][1] - track[i][1]) * k]
}
const stops: number[] = []
for (const [x, z] of route.stops) {
  const gap = (i: number) => Math.hypot(track[i][0] - x, track[i][1] - z)
  let at = (stops.at(-1) ?? 0) + 20
  while (at < END && gap(at) > 9) at++
  while (at < END && gap(at + 1) < gap(at)) at++
  stops.push(at)
}
const TERMINAL = stops[6]
export const NAMES = ['Улица Димитрова', 'Улица Косарева', 'ДК Химмаш', 'Улица Бородина', 'Инженерная улица', 'Дагестанская улица', 'Химмаш', 'Инженерная улица', 'Улица Бородина', 'ДК Химмаш', 'Улица Пархоменко']
export const LAST = stops.length - 1
const paces = track.map((_, i) => {
  const [a, b, c] = [spot(i - 6), spot(i), spot(i + 6)]
  const bend = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.atan2(c[0] - b[0], c[1] - b[1])
  return Math.min(10, Math.sqrt(1.3 / Math.max(0.001, Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) / 6)))
})
for (let i = END - 1; i >= 0; i--) paces[i] = Math.min(paces[i], Math.sqrt(paces[i + 1] ** 2 + 2.2))
const wireAt = (s: number) => {
  const [x, z] = spot(s)
  return new THREE.Vector3(x, [-12, -4, 4, 12].reduce((sum, k) => sum + height(...(spot(s + k) as [number, number])) / 4, 0) + ZIU.wire, z)
}

export function hangWires(scene: THREE.Scene) {
  const wire: number[] = []
  const nodes = Array.from({ length: Math.floor(END / 4) }, (_, i) => {
    const [at, next] = [wireAt(i * 4), wireAt(i * 4 + 1)]
    return { at, side: next.sub(at).setY(0).normalize().cross(UP) }
  })
  nodes.slice(1).forEach(({ at, side }, i) => {
    for (const k of [-0.3, 0.3]) wire.push(...nodes[i].at.clone().addScaledVector(nodes[i].side, k).toArray(), ...at.clone().addScaledVector(side, k).toArray())
  })
  for (const post of posts) {
    const near = nodes.filter(({ at }) => Math.hypot(at.x - post.x, at.z - post.z) < 11).sort((a, b) => a.at.distanceTo(post) - b.at.distanceTo(post))
    const other = near[0] && near.find(({ side }) => side.dot(near[0].side) < -0.8)
    for (const node of [near[0], other]) {
      if (!node) continue
      const [a, b] = [-0.3, 0.3].map((k) => node.at.clone().addScaledVector(node.side, k))
      wire.push(post.x, post.y + 7.1, post.z, node.at.x, node.at.y + 0.42, node.at.z, a.x, a.y, a.z, node.at.x, node.at.y + 0.42, node.at.z, b.x, b.y, b.z, node.at.x, node.at.y + 0.42, node.at.z)
    }
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)), new THREE.LineBasicMaterial({ color: 0x15120f })))
}

type Chair = { at: [number, number, number]; turn: number }
export type Rider = { person: Person; seat: number }
export type Remote = { x: number; z: number; yaw: number; pace: number; steer: number; doors: boolean; off: boolean; served: number; until: number; id: string; since: number }
export type Trolley = Pick<Ziu, 'group' | 'cabin' | 'wheels' | 'poles'> & { driver: Person; grasp: Parameters<Person['sit']>[0] } & { ziu: Ziu; chairs: THREE.Group[]; riders: Rider[]; conductor: Person; post: THREE.Group; spark: THREE.Mesh; body: RAPIER.RigidBody; s: number; pace: number; push: number; open: number; wait: number; served: number; stuck: number; ref: string; x: number; z: number; yaw: number; steer: number; roll: number; doors: boolean; off: boolean; drift: [number, number, number]; pilot: { gas: number; turn: number; brake: boolean } | null; remote: Remote | null }

const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const railed = (s: number) => {
  const [[ax, az], [bx, bz]] = [spot(s + ZIU.front), spot(s + ZIU.rear)]
  const k = -ZIU.rear / (ZIU.front - ZIU.rear)
  return { x: bx + (ax - bx) * k, z: bz + (az - bz) * k, yaw: Math.atan2(ax - bx, az - bz) }
}
const [REACH, TOP] = [5, 16]
const hull = new RAPIER.Cuboid(ZIU.half - 0.05, 0.95, ZIU.nose - 0.05)

export class Trolleys {
  list: Trolley[] = []
  spots: THREE.Vector3[] = []

  constructor(scene: THREE.Scene, private world: RAPIER.World) {
    const build = ziuFleet()
    const flash = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 11, 18) })
    const dot = new THREE.IcosahedronGeometry(0.07, 1)
    const { floor, seat, drive } = CABINS.gazelle
    const fleet: [string, '31' | '36', number][] = [['186', '31', stops[2] - 130], ['112', '36', stops[5] - 90], ['104', '31', stops[8] - 120], ['289', '36', stops[9] + 420], ['078', '31', stops[1] - 260]]
    fleet.forEach(([number, ref, s], n) => {
      const ziu = build(number, ref, n)
      const { group, cabin, wheels, poles } = ziu
      const chair = ({ at, turn }: Chair, side: number) => {
        const near = new THREE.Group()
        near.position.set(-side * drive!, -floor - 0.3, 0.1 - seat).applyAxisAngle(UP, turn).add(new THREE.Vector3(...at))
        near.rotation.y = turn
        group.add(near)
        return near
      }
      const chairs = ZIU.seats.map((place) => chair(place, -1))
      const riders = Array.from({ length: 6 }, (_, i) => {
        const person = new Person(700 + n * 7 + i, scene)
        const seat = Math.floor(((i + 0.5 + (n % 3) * 0.25) / 6.6) * chairs.length)
        person.sit({ kind: 'gazelle', near: chairs[seat], steer: 0 }, -1)
        return { person, seat }
      })
      const driver = new Person(760 + n, scene)
      const near = chair(ZIU.driver, 1)
      const grasp = { kind: 'gazelle' as const, near, steer: 0, helm: { at: new THREE.Vector3(...ZIU.helm.at).sub(near.position), lean: -Math.PI / 2 - ZIU.helm.lean, size: ZIU.helm.size } }
      driver.sit(grasp)
      const post = chair(ZIU.conductor, -1)
      const conductor = new Person(780 + n, scene)
      conductor.sit({ kind: 'gazelle', near: post, steer: 0 }, -1)
      const spark = new THREE.Mesh(dot, flash)
      spark.visible = false
      group.add(spark)
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
      world.createCollider(RAPIER.ColliderDesc.cuboid(ZIU.half, 1.3, (ZIU.nose + ZIU.tail) / 2).setTranslation(0, 0, (ZIU.nose - ZIU.tail) / 2), body)
      scene.add(group)
      this.list.push({ ziu, group, cabin, wheels, poles, chairs, riders, conductor, driver, grasp, post, spark, body, s, pace: 0, push: 0, open: 0, wait: 0, served: -1, stuck: 0, ref, ...railed(s), steer: 0, roll: 0, doors: false, off: false, drift: [0, 0, 0], pilot: null, remote: null })
      this.spots.push(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3())
    })
  }

  follow(n: number, s: number, x: number, z: number, lead: boolean) {
    const t = this.list[n]
    if (lead || t.pilot || t.remote || Math.abs(s - t.s) <= 4 || s <= 0 || s >= END) return
    const [px, pz] = spot(s)
    if (Math.hypot(px - x, pz - z) < 9) t.s = s
  }

  next(t: Trolley) {
    const ahead = stops.map((at, i) => ({ at, i })).filter(({ at }) => at > t.s + 6).sort((a, b) => a.at - b.at)[0]
    return { name: ahead ? NAMES[ahead.i] : '', gap: ahead ? ahead.at - t.s - 5 : 0 }
  }

  stand(t: Trolley) {
    return stops.findIndex((at) => Math.abs(at - t.s - 5) < 9)
  }

  gap(t: Trolley) {
    const [[x, z], [nx, nz]] = [spot(t.s + ZIU.root.z), spot(t.s + ZIU.root.z + 1)]
    const root = [t.x + Math.sin(t.yaw) * ZIU.root.z, t.z + Math.cos(t.yaw) * ZIU.root.z]
    const facing = Math.cos(t.yaw - Math.atan2(nx - x, nz - z)) > 0.35
    return facing ? Math.hypot(root[0] - x, root[1] - z) : Infinity
  }

  rail(t: Trolley, s = t.s) {
    Object.assign(t, railed(s), { s, pace: 0, steer: 0, off: false })
  }

  release(t: Trolley) {
    const home = railed(t.s)
    t.pilot = t.remote = null
    t.off = this.gap(t) > REACH
    t.drift = [t.x - home.x, t.z - home.z, turned(t.yaw - home.yaw)]
    t.pace = t.doors ? 0 : Math.max(0, t.pace)
    const here = this.stand(t)
    t.wait = here < 0 ? 1 : 5
    if (here >= 0) t.served = here
    t.doors = false
  }

  doorstep(t: Trolley, z: number) {
    const from = new THREE.Vector3(0, 1.4, z).applyMatrix4(t.group.matrixWorld)
    const [right, left] = [-1, 1].map((side) => new THREE.Vector3(side * (ZIU.half + 0.75), 0, z).applyMatrix4(t.group.matrixWorld))
    const way = right.clone().setY(from.y).sub(from)
    return this.world.castRay(new RAPIER.Ray(from, way), 1.2, true, RAPIER.QueryFilterFlags.ONLY_FIXED) ? left : right
  }

  private touching(t: Trolley, x: number, z: number, yaw: number) {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(t.group.rotation.x, yaw, t.group.rotation.z, 'YXZ'))
    const found = new Set<number>()
    this.world.intersectionsWithShape({ x, y: t.group.position.y + 1.65, z }, turn, hull, (collider) => {
      found.add(collider.handle)
      return true
    }, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, t.body, (collider) => collider.shape.type !== RAPIER.ShapeType.HeightField)
    return found
  }

  private advance(t: Trolley, x: number, z: number, yaw: number) {
    const [a, b] = [spot(t.s), spot(t.s + 1)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    Object.assign(t, { x, z, yaw })
    t.s = THREE.MathUtils.clamp(t.s + ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / len, 1, END - 1)
  }

  private drive(t: Trolley, dt: number) {
    const { gas, turn, brake } = t.pilot!
    const live = !t.off && !t.doors && t.open < 0.05
    const before = t.pace
    const against = gas !== 0 && Math.abs(t.pace) > 0.2 && Math.sign(gas) !== Math.sign(t.pace)
    if (brake || t.doors) t.pace -= Math.sign(t.pace) * Math.min(Math.abs(t.pace), 5 * dt)
    else if (against) t.pace -= Math.sign(t.pace) * Math.min(Math.abs(t.pace), 3.2 * dt)
    else if (gas && live) t.pace += gas > 0 ? 1.7 * (1 - t.pace / TOP) * dt : -0.9 * Math.max(0, 1 + t.pace / 2.5) * dt
    else t.pace -= Math.sign(t.pace) * Math.min(Math.abs(t.pace), (0.15 + Math.abs(t.pace) * 0.02) * dt)
    const base = ZIU.front - ZIU.rear
    const aim = turn * Math.min(0.62, Math.atan((2.2 * base) / Math.max(1, t.pace ** 2)))
    t.steer += THREE.MathUtils.clamp(aim - t.steer, -0.8 * dt, 0.8 * dt)
    if (t.pace) {
      const yaw = t.yaw + ((t.pace * Math.tan(t.steer)) / base) * dt
      const x = t.x + ZIU.rear * Math.sin(t.yaw) + t.pace * Math.sin(t.yaw) * dt - ZIU.rear * Math.sin(yaw)
      const z = t.z + ZIU.rear * Math.cos(t.yaw) + t.pace * Math.cos(t.yaw) * dt - ZIU.rear * Math.cos(yaw)
      const held = this.touching(t, t.x, t.z, t.yaw)
      if ((t.pace < 0 && t.s < 9) || [...this.touching(t, x, z, yaw)].some((handle) => !held.has(handle))) t.pace = 0
      else this.advance(t, x, z, yaw)
    }
    if (t.s > END - 8) {
      const { pace } = t
      this.rail(t, 9)
      t.pace = pace
      t.served = -1
    }
    t.push = (t.pace - before) / dt
    t.ziu.brake(brake || against || Math.abs(t.pace) < 0.2)
    if (!t.off && this.gap(t) > REACH) {
      t.off = true
      return true
    }
    return false
  }

  private shadow(t: Trolley, dt: number, now: number) {
    const r = t.remote!
    if (now > r.until) r.pace = 0
    r.x += Math.sin(r.yaw) * r.pace * dt
    r.z += Math.cos(r.yaw) * r.pace * dt
    const ease = Math.hypot(r.x - t.x, r.z - t.z) > 15 ? 1 : Math.min(1, dt * 5)
    t.push = (r.pace - t.pace) / 0.3
    t.pace = r.pace
    t.steer = r.steer
    this.advance(t, t.x + Math.sin(t.yaw) * t.pace * dt + (r.x - t.x) * ease, t.z + Math.cos(t.yaw) * t.pace * dt + (r.z - t.z) * ease, t.yaw + turned(r.yaw - t.yaw) * ease)
    Object.assign(t, { doors: r.doors, off: r.off, served: r.served })
    t.ziu.brake(t.push < -0.5 || Math.abs(t.pace) < 0.2)
  }

  private follows(t: Trolley, dt: number, obstacles: THREE.Vector3[], traffic: { car: Car }[], red: typeof signals, boarded: Trolley | null) {
    const hero = obstacles[0]
    const nose = spot(t.s + ZIU.nose)
    const f = spot(t.s + ZIU.nose + 1)
    const len = Math.hypot(f[0] - nose[0], f[1] - nose[1]) || 1
    const [fx, fz] = [(f[0] - nose[0]) / len, (f[1] - nose[1]) / len]
    let target = Math.min(paces[Math.min(END, Math.floor(t.s + ZIU.front))], 10)
    const next = stops.findIndex((at, i) => i !== t.served && at - t.s - 5 > -1.5 && at - t.s - 5 < 60)
    if (next >= 0) {
      const gap = stops[next] - t.s - 5
      target = Math.min(target, Math.sqrt(Math.max(0, 2 * gap)))
      if (gap < 0.25) {
        target = 0
        if (t.pace < 0.15) {
          t.served = next
          t.wait = stops[next] === TERMINAL ? 16 : 9
        }
      }
    }
    if (t.wait > 0) {
      t.wait -= dt
      target = 0
    }
    if (t.off) {
      target = 0
      if (t.group.position.distanceTo(hero) > 130) {
        t.off = false
        t.drift = [0, 0, 0]
      }
    }
    const block = (x: number, z: number, wide: number) => {
      for (const reach of [0, 6, 12]) {
        const [px, pz] = spot(t.s + ZIU.nose + reach)
        if (Math.hypot(x - px, z - pz) > 9) continue
        const [dx, dz] = [x - nose[0], z - nose[1]]
        const along = dx * fx + dz * fz
        if (along > -0.5 && along < 15 && Math.hypot(x - spot(t.s + ZIU.nose + along)[0], z - spot(t.s + ZIU.nose + along)[1]) < wide) target = Math.min(target, Math.max(0, (along - 3.4) * 0.8))
      }
    }
    for (const o of obstacles) if (o !== hero || t !== boarded) block(o.x, o.z, 1.9)
    if (t.stuck < 7) for (const { car } of traffic) block(car.group.position.x, car.group.position.z, 1.9)
    this.list.forEach((other, k) => { if (other !== t) block(this.spots[k * 3].x, this.spots[k * 3].z, 1.9) })
    for (const { x, z, d } of red) {
      const along = (x - nose[0]) * fx + (z - nose[1]) * fz
      if (along > 0 && along < 26 && Math.abs((x - nose[0]) * fz - (z - nose[1]) * fx) < 5 && Math.abs(d[0] * fx + d[1] * fz) > 0.8) target = Math.min(target, Math.max(0, (along - 3) * 0.6))
    }
    for (const o of built.strips) {
      const along = (o.x - nose[0]) * fx + (o.z - nose[1]) * fz
      if (o.kind !== 'bulb' && along > -o.flat - 10 && along < 34 + o.flat && Math.abs((o.x - nose[0]) * fz - (o.z - nose[1]) * fx) < 8) target = Math.min(target, Math.sqrt(25 + Math.max(0, along - o.flat - 3) * 5))
    }
    for (const r of built.rings) target = Math.min(target, Math.sqrt(30 + Math.max(0, Math.hypot(r.x - nose[0], r.z - nose[1]) - r.r - 4) * 5))
    t.stuck = target < 0.3 && t.wait <= 0 ? t.stuck + dt : t.stuck > 7 && t.stuck < 11 ? t.stuck + dt : 0
    t.ziu.brake(target < t.pace - 0.2 || t.pace < 0.2)
    const before = t.pace
    t.pace = Math.max(0, t.pace + THREE.MathUtils.clamp(target - t.pace, -3.2 * dt, 1.15 * dt))
    t.push = (t.pace - before) / dt
    t.s += t.pace * dt
    if (t.s > END - 8) {
      t.s = 8
      t.served = -1
    }
    const home = railed(t.s)
    t.drift = t.drift.map((d) => d * Math.exp((-t.pace * dt) / 7)) as Trolley['drift']
    t.x = home.x + t.drift[0]
    t.z = home.z + t.drift[1]
    t.yaw = home.yaw + t.drift[2]
    const [p, q] = [spot(t.s + ZIU.front), spot(t.s + ZIU.front + 2.5)]
    t.steer = turned(Math.atan2(q[0] - p[0], q[1] - p[1]) - home.yaw) * 1.2
  }

  update(dt: number, obstacles: THREE.Vector3[], traffic: { car: Car }[], time: number, boarded: Trolley | null) {
    const red = signals.filter((s) => isRed(s.group, time))
    const hero = obstacles[0]
    this.list.forEach((t, n) => {
      let snapped = false
      if (t.pilot) snapped = this.drive(t, dt)
      else if (t.remote) this.shadow(t, dt, time * 1000)
      else this.follows(t, dt, obstacles, traffic, red, boarded)
      const { yaw } = t
      const [[ax, az], [bx, bz]] = [ZIU.front, ZIU.rear].map((far) => [t.x + Math.sin(yaw) * far, t.z + Math.cos(yaw) * far])
      const [ay, by] = [height(ax, az) + lift(ax, az), height(bx, bz) + lift(bx, bz)]
      const base = Math.hypot(ax - bx, az - bz) || 1
      const k = -ZIU.rear / (ZIU.front - ZIU.rear)
      const [cx, cz] = [Math.cos(yaw), -Math.sin(yaw)]
      const [mx, mz] = [bx + (ax - bx) * k, bz + (az - bz) * k]
      t.group.position.set(mx, by + (ay - by) * k, mz)
      t.group.rotation.set(-Math.atan2(ay - by, base), yaw, Math.atan2(height(mx + cx, mz + cz) - height(mx - cx, mz - cz), 2) + Math.sin(time * 2.1 + n) * 0.004 * Math.min(1, t.pace / 4), 'YXZ')
      t.group.updateMatrixWorld()
      t.body.setNextKinematicTranslation(t.group.position.clone().add(new THREE.Vector3(0, 1.75, 0)))
      t.body.setNextKinematicRotation(t.group.quaternion)
      for (const [i, z] of [-4.4, 0, 4.4].entries()) this.spots[n * 3 + i].set(0, 0, z).applyMatrix4(t.group.matrixWorld)
      const aim = THREE.MathUtils.clamp(t.steer, -0.62, 0.62)
      t.roll += (t.pace * dt) / ZIU.wheel
      t.wheels.forEach((w, i) => {
        w.rotation.set(0, 0, 0)
        if (i < 2) w.rotation.y = aim
        w.rotateX(t.roll)
      })
      t.open += THREE.MathUtils.clamp(((t.pilot || t.remote ? t.doors : t.off || t.wait > 1.3) ? 1 : 0) - t.open, -dt * 1.1, dt * 1.1)
      t.ziu.open(THREE.MathUtils.smoothstep(t.open, 0, 1))
      const far = t.group.position.distanceTo(hero)
      if (far < 60 && Math.abs(aim - t.grasp.steer) > 0.003) {
        t.grasp.steer += (aim - t.grasp.steer) * Math.min(1, dt * 4)
        t.ziu.helm.rotation.y = (t.grasp.steer / 0.62) * 1.7
        if (!t.pilot && !t.remote) t.driver.sit(t.grasp)
      }
      t.cabin.visible = far < 60
      t.driver.group.visible = !t.pilot && !t.remote
      for (const { person } of t.riders) person.group.visible = far < 110
      t.conductor.group.visible = far < 110
      t.ziu.route(t.s < TERMINAL - 4)
      const aside = Math.min(REACH, t.pilot || t.remote || Math.abs(t.drift[0]) + Math.abs(t.drift[1]) > 0.05 ? this.gap(t) : 0)
      t.poles.forEach((pole, i) => {
        if (t.off) {
          pole.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02, Math.PI + (i ? -0.05 : 0.05), 0, 'YXZ')), Math.min(1, dt * 4))
          pole.scale.z = 1
          return
        }
        const root = pole.position.clone().applyMatrix4(t.group.matrixWorld)
        const back = t.s + ZIU.root.z - Math.sqrt(ZIU.reach ** 2 - (ZIU.wire - ZIU.root.y) ** 2 - aside ** 2)
        const [tip, on] = [wireAt(back), wireAt(back + 1)]
        const side = on.sub(tip).setY(0).normalize().cross(UP)
        tip.addScaledVector(side, i ? -0.3 : 0.3)
        pole.quaternion.copy(t.group.quaternion).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(tip, root, UP)))
        pole.scale.z = root.distanceTo(tip) / ZIU.reach
        if (!i) t.spark.position.copy(t.group.worldToLocal(tip))
      })
      t.spark.visible = snapped || (!t.off && t.pace > 3 && Math.random() < dt * 0.9)
    })
  }
}
