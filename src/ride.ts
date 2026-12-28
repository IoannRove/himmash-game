import * as THREE from 'three'
import { say } from './actions'
import type { Person } from './person'
import { LAST, NAMES, type Trolley, type Trolleys } from './trolley'
import { ZIU } from './ziu'

export const FARE = 45
const { clamp } = THREE.MathUtils
const UP = new THREE.Vector3(0, 1, 0)

export class Ride {
  bus: Trolley | null = null
  seat = -1
  aboard = 0
  staff = false
  helm = false
  taken = 0
  x = 0
  z = 0
  turn = 0
  paid = false
  private asked = false
  private since = -1
  private waited = 0
  private clerk = 0
  private shut = true

  constructor(private hero: Person, private trolleys: Trolleys, private pay: (sum: number) => boolean, private leave: (at: THREE.Vector3, yaw: number) => void) {}

  offer(foot: THREE.Vector3) {
    const { bus } = this
    if (bus && this.helm) {
      if (Math.abs(bus.pace) > 0.2) return
      if (bus.off) return this.trolleys.gap(bus) < 4.6 ? { label: 'поставить штанги на провода', run: () => { bus.off = false } } : undefined
      return { label: bus.doors ? 'закрыть двери' : 'открыть двери', run: () => this.doors() }
    }
    if (bus) {
      if (!this.paid && !this.staff && bus.conductor.group.parent === bus.group && Math.abs(this.clerk - this.z) < 1.3) return { label: `оплатить проезд, ${FARE} ₽`, run: () => this.settle() }
      if (this.seat >= 0) return { label: 'встать', run: () => this.rise() }
      if (bus.open > 0.7 && ZIU.doors.some(([a, b]) => this.z > a - 0.2 && this.z < b + 0.2) && this.x < ZIU.walk[0] + 0.45) return { label: 'выйти', run: () => this.exit() }
      if (this.seat < 0 && this.z > 4 && !this.staff && !bus.remote) return { label: 'сесть за руль', run: () => this.steer(bus) }
      const seat = ZIU.seats.map(({ at }, i) => ({ i, gap: Math.hypot(at[0] - this.x, at[2] - this.z) })).filter(({ i, gap }) => gap < 0.95 && !bus.riders.some((r) => r.seat === i)).sort((a, b) => a.gap - b.gap)[0]
      return seat && { label: 'сесть', run: () => this.sit(seat.i) }
    }
    for (const t of this.trolleys.list) {
      if (t.open < 0.6 || t.served === LAST) continue
      const door = ZIU.doors.findIndex(([a, b]) => new THREE.Vector3(-ZIU.half - 0.4, 0, (a + b) / 2).applyMatrix4(t.group.matrixWorld).distanceTo(foot) < 1.5)
      if (door >= 0) return { label: `войти в троллейбус ${t.ref}, проезд ${FARE} ₽`, run: () => this.enter(t, door) }
    }
  }

  near(foot: THREE.Vector3) {
    if (this.staff) return
    return this.trolleys.list.map((t) => ({ t, at: t.group.worldToLocal(foot.clone()) })).find(({ t, at }) => !t.remote && Math.abs(at.x) < ZIU.half + 1.6 && Math.abs(at.z - ZIU.driver.at[2]) < 1.8 && Math.abs(at.y) < 2)?.t
  }

  steer(bus: Trolley) {
    if (this.seat >= 0) this.rise()
    if (this.bus !== bus) this.aboard = 0
    this.bus = bus
    this.helm = this.paid = true
    this.taken = Date.now()
    this.x = ZIU.driver.at[0]
    this.z = ZIU.driver.at[2]
    bus.pilot = { gas: 0, turn: 0, brake: false }
    bus.doors = false
    bus.wait = 0
    this.hero.sit(bus.grasp)
    say('Ты за рулём. W и S: ход и тормоз, A и D: руль, пробел: резкий тормоз. На остановке E: двери. Не уезжай далеко от проводов, штанги слетят. F: выйти.', 9)
  }

  yield() {
    this.helm = false
    this.x = 0
    this.z = 3.9
    this.waited = this.bus!.wait
    this.since = this.bus!.served
    this.shut = !this.bus!.doors
    this.rise()
    say('За руль уже сел друг. Ты теперь пассажир.', 4)
  }

  private doors() {
    const bus = this.bus!
    bus.doors = !bus.doors
    const here = this.trolleys.stand(bus)
    if (bus.doors && here >= 0) bus.served = here
    this.announce(bus)
  }

  private announce(bus: Trolley) {
    const { name, gap } = this.trolleys.next(bus)
    if (!bus.doors) return say(name ? `Осторожно, двери закрываются. Следующая остановка: ${name}, ${Math.round(gap / 10) * 10} м.` : 'Осторожно, двери закрываются. Дальше новый круг.', 5)
    const here = this.trolleys.stand(bus)
    if (here >= 0) say(`${NAMES[here]}.`, 3)
  }

  enter(bus: Trolley, door: number) {
    const [a, b] = ZIU.doors[door]
    this.bus = bus
    this.x = ZIU.walk[0] + 0.12
    this.z = clamp((a + b) / 2, ZIU.walk[1], ZIU.walk[3])
    this.turn = Math.PI / 2
    this.seat = -1
    this.aboard = 0
    this.paid = this.asked = false
    this.since = bus.served
    this.waited = bus.wait
    this.shut = !bus.doors
    this.clerk = ZIU.conductor.at[2]
  }

  private settle() {
    if (!this.pay(FARE)) return say(`Кондуктор: «Нет ${FARE} рублей? Тогда на следующей выходишь». Заработать можно на делах: жёлтые точки на карте, клавиша M.`, 7)
    this.paid = true
    const ticket = Array.from({ length: 6 }, () => Math.floor(Math.random() * 10))
    const lucky = ticket[0] + ticket[1] + ticket[2] === ticket[3] + ticket[4] + ticket[5]
    say(`Билет ${ticket.join('')}. ${lucky ? 'Счастливый! Загадывай желание и ешь.' : 'Кондуктор: «Проходим в салон, не стоим в дверях».'}`, 5)
  }

  sit(seat: number) {
    this.seat = seat
    this.hero.sit({ kind: 'gazelle', near: this.bus!.chairs[seat], steer: 0 }, -1)
  }

  rise() {
    this.seat = -1
    this.hero.stand()
    this.hero.group.scale.setScalar(1)
    this.bus!.group.parent!.add(this.hero.group)
  }

  exit() {
    const { bus } = this
    if (!bus) return
    if (this.helm && Math.abs(bus.pace) > 1) return say('Сначала остановись.', 3)
    if (!this.helm && bus.open < 0.6) return say('Двери закрыты. Выйти можно на остановке.', 3)
    if (this.seat >= 0) this.rise()
    if (this.helm) {
      this.helm = false
      this.hero.stand()
      this.trolleys.release(bus)
    }
    const [a, b] = [...ZIU.doors].sort((p, q) => Math.abs(p[0] + p[1] - this.z * 2) - Math.abs(q[0] + q[1] - this.z * 2))[0]
    const at = this.trolleys.doorstep(bus, (a + b) / 2)
    this.bus = null
    this.leave(at, bus.group.rotation.y - Math.PI / 2)
  }

  step(dt: number, wish: THREE.Vector3) {
    for (const t of this.trolleys.list) {
      if (t === this.bus && !this.paid && !this.staff) continue
      const { group } = t.conductor
      if (group.parent !== t.group) continue
      const gap = ZIU.conductor.at[2] - group.position.z
      if (Math.abs(gap) < 0.1) t.conductor.sit({ kind: 'gazelle', near: t.post, steer: 0 }, -1)
      else {
        group.position.z += clamp(gap, -dt, dt)
        group.rotation.y = gap > 0 ? 0 : Math.PI
        t.conductor.animate(dt, 1)
      }
    }
    const { bus } = this
    if (!bus) return
    this.aboard += dt
    if (this.helm) return

    if (this.seat < 0) {
      const way = wish.clone().applyAxisAngle(UP, -bus.group.rotation.y)
      const free = (x: number, z: number) => {
        const doorway = (bus.open > 0.7 || x > this.x) && x < ZIU.walk[0] && x > -ZIU.half - 0.2 && ZIU.doors.some(([a, b]) => z > a + 0.15 && z < b - 0.15)
        return (doorway || (x >= ZIU.walk[0] && x <= ZIU.walk[2] && z >= ZIU.walk[1] && z <= ZIU.walk[3])) && !ZIU.blocks.some(([x0, z0, x1, z1]) => x > x0 - 0.16 && x < x1 + 0.16 && z > z0 - 0.16 && z < z1 + 0.16)
      }
      if (free(this.x + way.x * dt, this.z)) this.x += way.x * dt
      if (free(this.x, this.z + way.z * dt)) this.z += way.z * dt
      if (way.lengthSq() > 0.05) {
        const lean = Math.atan2(way.x, way.z) - this.turn
        this.turn += Math.atan2(Math.sin(lean), Math.cos(lean)) * Math.min(1, dt * 10)
      }
      if (this.x < -ZIU.half + 0.05) return this.exit()
    }

    if (!this.paid && !this.staff && (bus.pace > 0.5 || this.asked)) {
      const { group } = bus.conductor
      if (group.parent !== bus.group) {
        bus.conductor.stand()
        bus.group.add(group)
        group.scale.setScalar(1)
        group.position.set(ZIU.aisle, ZIU.floor, ZIU.conductor.at[2])
      }
      const side = this.z > group.position.z ? -0.8 : 0.8
      const gap = clamp(this.z + side, ZIU.walk[1], ZIU.walk[3]) - group.position.z
      const pace = Math.abs(gap) > 0.12 ? 1.1 : 0
      group.position.z += clamp(gap, -pace * dt, pace * dt)
      group.rotation.set(0, pace ? (gap > 0 ? 0 : Math.PI) : Math.atan2(this.x - group.position.x, this.z - group.position.z), 0)
      bus.conductor.animate(dt, pace)
      this.clerk = group.position.z
      if (!pace && !this.asked) {
        this.asked = true
        say(`Кондуктор: «Кто вошёл, за проезд передаём! ${FARE} рублей».`, 5)
      }
    }

    if (bus.remote && this.shut === bus.doors) this.announce(bus)
    this.shut = !bus.doors
    if (bus.wait > this.waited + 1) {
      if (bus.served === LAST) say(`${NAMES[LAST]}. Дальше троллейбус уходит из района, выходи здесь.`, 5)
      else say(`${NAMES[bus.served]}.`, 3)
    }
    if (this.waited > 1.3 && bus.wait <= 1.3) say(`Осторожно, двери закрываются. Следующая остановка: ${this.trolleys.next(bus).name}.`, 4)
    this.waited = bus.wait
    if (bus.open < 0.9) return
    if (!bus.remote && bus.served === LAST && bus.wait < 3) return this.exit()
    if (this.asked && !this.paid && !this.staff && bus.served !== this.since) {
      say('Кондуктор: «Зайцев не возим. Выходим, выходим!»', 5)
      this.exit()
    }
  }

  place(dt: number, pace: number) {
    const { bus, hero } = this
    if (!bus) return null
    const at = new THREE.Vector3(this.x, ZIU.floor, this.z).applyMatrix4(bus.group.matrixWorld)
    if (this.helm) hero.sit(bus.grasp)
    if (this.helm || this.seat >= 0) return at
    hero.group.position.copy(at)
    hero.group.quaternion.copy(bus.group.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.turn))
    hero.animate(dt, pace)
    return at
  }

  view(focus: THREE.Vector3, back: THREE.Vector3) {
    const local = this.bus!.group.worldToLocal(focus.clone())
    const way = back.clone().applyQuaternion(this.bus!.group.quaternion.clone().invert())
    const [low, high] = [[-ZIU.half + 0.16, ZIU.floor + 0.3, ZIU.walk[1] - 0.1], [ZIU.half - 0.16, ZIU.ceiling - 0.12, ZIU.walk[3] + 0.1]]
    return Math.max(0, Math.min(2.3, ...way.toArray().map((d, k) => (Math.abs(d) < 1e-4 ? 9 : ((d > 0 ? high : low)[k] - local.toArray()[k]) / d))))
  }
}
