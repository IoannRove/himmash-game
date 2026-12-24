import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { actions, say } from './actions'
import { across, LEVEL, play, shoreline, type Guest, type Run, type Seat, type Swing } from './park'
import { Person } from './person'
import { height, WATER } from './terrain'

type World = { scene: THREE.Scene; world: RAPIER.World; hero: Person; pay: (sum: number) => boolean; foot: () => THREE.Vector3; free: () => boolean; leave: (at: THREE.Vector3, yaw: number, floor?: number) => void }
type Seated = { near: THREE.Group; label: string; run: () => void; exit: () => { at: THREE.Vector3; yaw: number }; step?: (dt: number, push: number, turn: number) => void; glider?: Glider }

const { clamp, lerp } = THREE.MathUtils
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const [TUBE, SKATES, TEA, PIE] = [150, 200, 60, 80]
const HOUR = 3600
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
const floorAt = (x: number, z: number) => Math.max(height(x, z), WATER)

const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 })
paint.defines!.CLEAN = ''
const model = (parts: [THREE.BufferGeometry, number][]) => {
  const mesh = new THREE.Mesh(mergeGeometries(parts.map(([source, tint]) => {
    const g = source.index ? source.toNonIndexed() : source
    g.deleteAttribute('uv')
    const color = new THREE.Color(tint).toArray()
    return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => color).flat(), 3))
  })), paint)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
const stick = (a: THREE.Vector3, b: THREE.Vector3, r: number) => new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6)
  .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)

const bent = new Map<THREE.Object3D, THREE.Quaternion>()
const bend = (person: Person, name: string, angle: number, axis = V(1, 0, 0)) => {
  const bone = person.group.getObjectByName(`Bip01_${name}`)!
  if (!bent.has(bone)) bent.set(bone, bone.quaternion.clone())
  const own = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  const turn = new THREE.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(person.group.getWorldQuaternion(new THREE.Quaternion())), angle)
  bone.quaternion.premultiply(own.clone().invert().multiply(turn).multiply(own))
}
const glide = (person: Person, phase: number, effort: number) => {
  bend(person, 'Spine', 0.42 * effort + 0.12)
  for (const [side, way] of [['L', 1], ['R', -1]] as const) {
    const push = Math.max(0, Math.sin(phase) * way) * effort
    bend(person, `${side}_Thigh`, 0.75 * push - 0.5 * (effort - push))
    bend(person, `${side}_Thigh`, way * 0.42 * push, V(0, 0, 1))
    bend(person, `${side}_Calf`, 0.75 * (effort - push) + 0.1)
    bend(person, `${side}_UpperArm`, Math.sin(phase) * way * -0.75 * effort)
    bend(person, `${side}_Forearm`, -0.55 * effort)
  }
}
const seatIn = (parent: THREE.Object3D, hip: THREE.Vector3, yaw: number, size = 1) => {
  const near = new THREE.Group()
  near.scale.setScalar(size)
  near.rotation.y = yaw
  near.position.copy(hip).sub(V(-0.45, 1, 0.45).multiplyScalar(size).applyAxisAngle(V(0, 1, 0), yaw))
  parent.add(near)
  return near
}
const settle = (person: Person, near: THREE.Group) => person.sit({ kind: 'gazelle', near, steer: 0 }, -1)

class Glider {
  group = new THREE.Group()
  at = V(0, 0, 0)
  v = V(0, 0, 0)
  yaw = 0
  course = 0
  near: THREE.Group
  private spin = 0
  private ball = new RAPIER.Ball(0.27)

  constructor(scene: THREE.Scene, private world: RAPIER.World, public run: Run, look: THREE.Mesh, hip: number, size = 1) {
    this.group.add(look)
    this.near = seatIn(this.group, V(0, hip, -0.1), 0, size)
    scene.add(this.group)
  }

  get speed() { return Math.hypot(this.v.x, this.v.z) }

  start(from: THREE.Vector3) {
    this.at.copy(from)
    this.v.copy(this.run.way).multiplyScalar(1.7)
    this.yaw = this.course = Math.atan2(this.v.x, this.v.z)
    this.spin = 0
  }

  step(dt: number, push: number, turn: number) {
    const { at, v, run } = this
    const [gx, gz] = this.lean()
    v.x -= gx * 9 * dt
    v.z -= gz * 9 * dt
    const speed = this.speed
    if (speed > 0.3) this.course = Math.atan2(v.x, v.z)
    v.multiplyScalar(Math.max(0, speed - (9.81 * run.drag(at) + 0.013 * speed * speed) * dt) / (speed || 1))
    const smooth = run.drag(at) < 0.05
    if (push > 0 && speed < 1.4 && smooth) v.add(V(Math.sin(this.course), 0, Math.cos(this.course)).multiplyScalar(2.6 * dt))
    v.add(V(Math.cos(this.course), 0, -Math.sin(this.course)).multiplyScalar(turn * Math.min(speed, 4) * 0.6 * dt))
    this.spin += (turn * 2.4 - this.spin * 0.8) * dt
    this.yaw += this.spin * dt * Math.min(1, speed / 2)
    const flat = this.speed
    if (!smooth && flat > 0.05 && this.world.castShape(V(at.x, at.y + 0.5, at.z), { x: 0, y: 0, z: 0, w: 1 }, { x: v.x / flat, y: 0, z: v.z / flat }, this.ball, 0, 0.45 + flat * dt, true, undefined, undefined, undefined, undefined, (c) => c.shape.type !== RAPIER.ShapeType.HeightField)) v.multiplyScalar(-0.25)
    const want = at.clone().addScaledVector(v, dt)
    const before = at.clone()
    at.copy(want)
    run.hold(at)
    if (Math.hypot(at.x - want.x, at.z - want.z) > 1e-4) v.set((at.x - before.x) / dt, 0, (at.z - before.z) / dt)
    at.y = run.level(at.x, at.z)
    this.place()
  }

  private lean() {
    const { at, run } = this
    return [(run.level(at.x + 0.3, at.z) - run.level(at.x - 0.3, at.z)) / 0.6, (run.level(at.x, at.z + 0.3) - run.level(at.x, at.z - 0.3)) / 0.6]
  }

  place() {
    const [gx, gz] = this.lean()
    this.group.position.copy(this.at)
    this.group.quaternion.setFromUnitVectors(V(0, 1, 0), V(-gx, 1, -gz).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw))
  }

  follow(dt: number, walker: THREE.Vector3) {
    const line = V(walker.x - this.at.x, 0, walker.z - this.at.z)
    const far = line.length()
    if (far > 1.5) {
      this.at.addScaledVector(line, (far - 1.5) / far)
      const off = Math.atan2(line.x, line.z) - this.yaw
      this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 5)
    }
    this.at.y = this.run.level(this.at.x, this.at.z)
    this.place()
  }
}

const doughnut = (tint: number, other: number) => model([
  ...Array.from({ length: 6 }, (_, k): [THREE.BufferGeometry, number] => [new THREE.TorusGeometry(0.38, 0.17, 10, 6, Math.PI / 3).rotateX(Math.PI / 2).rotateY((k * Math.PI) / 3).translate(0, 0.17, 0), k % 2 ? tint : other]),
  [new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16).translate(0, 0.12, 0), 0x1c1e22],
  [new THREE.BoxGeometry(0.05, 0.05, 0.2).translate(0.46, 0.33, 0), 0x17181a], [new THREE.BoxGeometry(0.05, 0.05, 0.2).translate(-0.46, 0.33, 0), 0x17181a],
])
const hang = (bench: boolean) => {
  const [steel, honey] = [0x4a5056, 0xb98250]
  if (!bench) return model([
    ...[-0.27, 0.27].map((x): [THREE.BufferGeometry, number] => [stick(V(x, 0, 0), V(x, -1.57, 0), 0.012), steel]),
    [new THREE.BoxGeometry(0.64, 0.05, 0.3).translate(0, -1.58, 0), 0xb3261e],
  ])
  return model([
    ...[-0.62, 0.62].flatMap((x) => [-0.22, 0.22].map((z): [THREE.BufferGeometry, number] => [stick(V(x, 0, 0), V(x, -1.95, z), 0.012), 0x23262a])),
    ...[-0.18, -0.06, 0.06, 0.18].map((z): [THREE.BufferGeometry, number] => [new THREE.BoxGeometry(1.44, 0.04, 0.1).translate(0, -1.97, z), honey]),
    ...[0, 1, 2].map((k): [THREE.BufferGeometry, number] => [new THREE.BoxGeometry(1.44, 0.09, 0.03).rotateX(0.16).translate(0, -1.78 + k * 0.13, 0.26 + k * 0.03), honey]),
  ])
}

export function createFun({ scene, world, hero, pay, foot, free, leave }: World) {
  let clock = 0
  let on: Seated | null = null
  const loosen = () => {
    for (const [bone, turn] of bent) bone.quaternion.copy(turn)
    bent.clear()
  }
  const take = (seated: Seated) => {
    loosen()
    on = seated
    settle(hero, seated.near)
  }
  const rise = () => {
    if (!on) return
    loosen()
    const { at, yaw } = on.exit()
    on = null
    hero.stand()
    leave(at, yaw, at.y)
  }
  const cast: { person: Person; far: () => THREE.Vector3; live: (dt: number) => void }[] = []

  const swings = play.swings.map((spot: Swing, i) => {
    const [group, arm] = [new THREE.Group(), new THREE.Group()]
    group.position.copy(spot.at)
    group.rotation.y = spot.yaw
    arm.add(hang(spot.bench))
    group.add(arm)
    scene.add(group)
    const long = spot.bench ? 1.97 : 1.57
    const kid = i === 5
    const near = seatIn(arm, V(0, 0.1 - long, spot.bench ? 0.06 : 0), Math.PI, kid ? 0.74 : 1)
    const s = { a: 0, w: 0, push: 0, long, arm, group }
    const front = V(-Math.sin(spot.yaw), 0, -Math.cos(spot.yaw))
    const at = V(spot.at.x, spot.floor, spot.at.z)
    if (kid) {
      const person = new Person(25, scene, 0.74)
      settle(person, near)
      cast.push({ person, far: () => spot.at, live: () => { s.push = Math.abs(s.a) < 0.55 ? 1 : 0 } })
    } else actions.push({
      at, label: 'сесть на качели', reach: 1.5, ready: free, run: () => take({
        near, label: 'слезть с качелей. W: раскачаться, S: притормозить', run: rise,
        exit: () => ({ at: at.clone().addScaledVector(front, 0.95), yaw: Math.atan2(front.x, front.z) }),
        step: (_, push) => { s.push = push },
      }),
    })
    return s
  })

  const [snowRun, boardRun] = [play.runs[1], play.runs[0]]
  const tube = new Glider(scene, world, snowRun, doughnut(0xb3261e, 0xe0b01c), 0.42)
  const board = new Glider(scene, world, boardRun, model([[new THREE.CylinderGeometry(0.36, 0.3, 0.05, 20).translate(0, 0.03, 0), 0xe07a24], [new THREE.TorusGeometry(0.09, 0.02, 6, 12).rotateY(Math.PI / 2).translate(0, 0.08, 0.34), 0xe07a24]]), 0.2)
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.9 }))
  scene.add(rope)
  let [towed, tubePaid, skatesPaid] = [false, -HOUR, -HOUR]
  tube.group.visible = board.group.visible = rope.visible = false
  const slide = (glider: Glider, from: THREE.Vector3) => {
    glider.group.visible = true
    glider.start(from)
    glider.step(1 / 60, 0, 0)
    take({
      near: glider.near, glider, label: glider === tube ? 'встать с ватрушки' : 'встать с ледянки', run: rise,
      exit: () => {
        const side = V(Math.cos(glider.course), 0, -Math.sin(glider.course))
        const way = [0.7, -0.7, 0].find((k) => !k || !world.castRay(new RAPIER.Ray(V(glider.at.x, glider.at.y + 0.6, glider.at.z), side.clone().multiplyScalar(Math.sign(k))), 1.05, true))!
        const at = glider.at.clone().addScaledVector(side, way)
        if (glider === board) board.group.visible = false
        at.y = Math.max(glider.run.level(at.x, at.z), glider.at.y)
        return { at, yaw: glider.course }
      },
      step: (dt, push, turn) => {
        const fast = glider.speed
        glider.step(dt, push, turn)
        if (fast >= 0.4 && glider.speed < 0.4) dispatchEvent(new CustomEvent('thump', { detail: 0.4 }))
      },
    })
  }
  actions.push({
    at: play.tubes, reach: 2, ready: free,
    get label() { return towed ? 'вернуть ватрушку' : clock - tubePaid < HOUR ? 'взять ватрушку' : `взять ватрушку, ${TUBE} ₽ в час` },
    run: () => {
      if (!towed && clock - tubePaid >= HOUR) {
        if (!pay(TUBE)) return say(`Нужно ${TUBE} ₽. Заработать можно на делах: жёлтые точки на карте.`, 5)
        tubePaid = clock
      }
      towed = !towed
      tube.group.visible = towed
      tube.at.copy(play.tubes)
      say(towed ? 'Ватрушка твоя на час. Подойди к любому жёлобу сверху и садись.' : 'Ватрушку вернул. До конца часа можно взять снова бесплатно.', 5)
    },
  })
  for (const from of snowRun.starts) actions.push({ at: from, label: 'съехать на ватрушке', reach: 1.7, ready: () => free() && towed, run: () => slide(tube, from) })
  actions.push({ at: boardRun.starts[0], label: 'съехать с ледяной горки', reach: 1.7, ready: free, run: () => slide(board, boardRun.starts[0]) })

  let skates = false
  const blades: THREE.Mesh[] = []
  const shoe = (person: Person) => ['L', 'R'].map((side) => {
    const sole = person.group.getObjectByName(`Bip01_${side}_Foot`)!
    const blade = model([[new THREE.BoxGeometry(0.012, 0.07, 0.3).translate(0, -0.02, 0.06), 0xd6dde2], [new THREE.BoxGeometry(0.1, 0.09, 0.27).translate(0, 0.055, 0.05), 0x1c1f24]])
    person.group.updateMatrixWorld(true)
    const at = sole.getWorldPosition(V(0, 0, 0))
    blade.position.set(at.x, person.group.getWorldPosition(V(0, 0, 0)).y, at.z)
    person.group.getWorldQuaternion(blade.quaternion)
    blade.updateMatrixWorld(true)
    sole.attach(blade)
    return blade
  })
  const shed = () => {
    skates = false
    for (const blade of blades.splice(0)) {
      blade.removeFromParent()
      blade.geometry.dispose()
    }
  }
  const { rink } = play
  const onIce = ({ x, y, z }: THREE.Vector3) => Math.abs(x - rink.x) < rink.w / 2 - 0.2 && Math.abs(z - rink.z) < rink.l / 2 - 0.2 && y < WATER + 1
  actions.push({
    at: play.skates, reach: 1.6, ready: free,
    get label() { return skates ? 'вернуть коньки' : clock - skatesPaid < HOUR ? 'надеть коньки' : `взять коньки, ${SKATES} ₽ в час` },
    run: () => {
      if (skates) return shed()
      if (clock - skatesPaid >= HOUR) {
        if (!pay(SKATES)) return say(`Прокатчик: «Без ${SKATES} рублей коньки не дам». Заработать можно на делах: жёлтые точки на карте.`, 5)
        skatesPaid = clock
      }
      skates = true
      loosen()
      blades.push(...shoe(hero))
      say('Прокатчик: «Сорок второй, наточены вчера». На льду: W ехать, Shift разогнаться, пробел тормозить.', 6)
    },
  })

  const bucket: { grams: number } = { grams: 0 }
  const holding = { mesh: null as THREE.Mesh | null, left: 0 }
  const cup = model([[new THREE.CylinderGeometry(0.042, 0.03, 0.11, 12), 0xe8e2d4], [new THREE.CylinderGeometry(0.037, 0.037, 0.004, 12).translate(0, 0.052, 0), 0x6a3414]])
  const pasty = model([[new THREE.SphereGeometry(0.06, 10, 7).scale(1.4, 0.55, 0.8), 0xc98a42]])
  cup.visible = pasty.visible = false
  scene.add(cup, pasty)
  const treat = (mesh: THREE.Mesh, price: number, label: string, lines: string[]) => ({
    label: `${label}, ${price} ₽`, reach: 1.15, ready: free, run: () => {
      if (!pay(price)) return say(`Продавщица: «В долг не наливаю, милый. С тебя ${price} рублей».`, 5)
      if (holding.mesh) holding.mesh.visible = false
      Object.assign(holding, { mesh, left: 26 })
      say(`Продавщица: «${pick(lines)}»`, 5)
    },
  })
  actions.push(
    { at: play.counter[0], ...treat(cup, TEA, 'купить чай', ['Осторожно, кипяток! Лимон внутри.', 'С чабрецом, сама собирала на Уктусе.', 'Грейся. На катке сегодня лёд хороший.', 'Держи двумя руками, стаканчик тонкий.']) },
    { at: play.counter[1], ...treat(pasty, PIE, 'купить пирожок', ['С картошкой последний отдаю!', 'Горячий, только из печки. Кусай с уголка.', 'С капустой. Рыбакам на лёд десяток унесли.', 'Чай к нему возьмёшь? Шестьдесят рублей.']) },
    {
      at: play.counter[2], reach: 1, ready: () => free() && bucket.grams > 0,
      get label() { return `сдать улов, ${(bucket.grams / 1000).toFixed(1)} кг` },
      run: () => {
        const sum = Math.ceil(bucket.grams * 0.3)
        bucket.grams = 0
        pay(-sum)
        say(`Продавщица: «Ух ты, свежая! На уху пойдёт». +${sum} ₽`, 5)
      },
    },
  )

  const catchLook = model([[new THREE.SphereGeometry(0.1, 10, 8).scale(0.45, 1.5, 0.8), 0x8fa07a], [new THREE.ConeGeometry(0.07, 0.12, 4).scale(0.3, 1, 1).translate(0, -0.18, 0), 0xb8502c]])
  catchLook.visible = false
  scene.add(catchLook)
  const FISH: [string, number, number, number][] = [['Ёрш', 30, 80, 5], ['Окунь', 90, 380, 6], ['Плотва', 80, 260, 5], ['Подлещик', 250, 700, 3], ['Щука', 900, 2600, 1]]
  let shown = 0
  for (const hole of play.holes as Seat[]) {
    const rod = new THREE.Group()
    const butt = V(0, 0.16, 0.4)
    const pole = model([
      [stick(V(0, 0, 0), V(0, 0.3, -0.42), 0.01), 0xb3261e], [stick(V(0, 0.3, -0.42), V(0, -0.14, -0.4), 0.004), 0xe4e2dc],
      [new THREE.BoxGeometry(0.03, 0.18, 0.12).translate(0, -0.07, -0.1), 0xb98250],
    ])
    rod.add(pole)
    rod.rotation.y = hole.yaw - Math.PI
    rod.position.copy(hole.at).add(butt.applyAxisAngle(V(0, 1, 0), rod.rotation.y))
    scene.add(rod)
    const way = V(Math.sin(hole.yaw), 0, Math.cos(hole.yaw))
    const near = seatIn(scene, hole.at.clone().addScaledVector(way, -0.75).setY(WATER + 0.52), hole.yaw)
    const bite = { wait: 0, left: 0 }
    actions.push({
      at: hole.at.clone().addScaledVector(way, -0.75).setY(WATER), label: 'порыбачить', reach: 1.5, ready: free, run: () => {
        bite.wait = 3 + Math.random() * 5
        bite.left = 0
        say('Жди, пока кивок не дёрнется, и сразу подсекай клавишей E.', 6)
        const seated: Seated = {
          near, label: 'подсечь. F: закончить рыбалку',
          exit: () => {
            pole.rotation.x = 0
            return { at: hole.at.clone().addScaledVector(way, -0.75).add(V(way.z, 0, -way.x).multiplyScalar(0.8)).setY(WATER), yaw: hole.yaw }
          },
          run: () => {
            const lucky = bite.left > 0
            bite.wait = 3.5 + Math.random() * 7
            bite.left = 0
            if (!lucky) return say(pick(['Рано! Спугнул. Сосед качает головой.', 'Пусто. Дёргай, только когда кивок клюнет.']), 3)
            let ticket = Math.random() * FISH.reduce((sum, f) => sum + f[3], 0)
            const [name, low, high] = FISH.find((f) => (ticket -= f[3]) < 0)!
            const grams = Math.round((low + Math.random() ** 1.6 * (high - low)) / 10) * 10
            bucket.grams += grams
            shown = 2.6
            catchLook.scale.setScalar(0.7 + Math.cbrt(grams / 400) * 0.6)
            catchLook.position.copy(hole.at)
            dispatchEvent(new CustomEvent('thump', { detail: 0.2 }))
            say(`${name}, ${grams} г! Улов: ${(bucket.grams / 1000).toFixed(1)} кг. Продавщица в кафе на набережной купит.`, 5)
          },
          step: (dt) => {
            if (bite.left > 0) {
              bite.left -= dt
              if (bite.left <= 0) {
                bite.wait = 3 + Math.random() * 6
                say('Сорвалась! Подсекай быстрее.', 3)
              }
            } else if ((bite.wait -= dt) < 0) {
              bite.left = 1.3
              dispatchEvent(new CustomEvent('thump', { detail: 0.1 }))
            }
            seated.label = bite.left > 0 ? 'КЛЮЁТ! ПОДСЕКАЙ!' : 'подсечь. F: закончить рыбалку'
            pole.rotation.x = bite.left > 0 ? -0.3 + Math.sin(clock * 34) * 0.2 : Math.sin(clock * 1.7) * 0.02
          },
        }
        take(seated)
      },
    })
  }

  let heat = 0
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.1, 0.22), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
  const flames = Array.from({ length: 7 }, (_, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1, 7, 1, true).translate(0, 0.5, 0), flame)
    cone.position.copy(play.fire).add(V(Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 0.05, Math.sin(i * 2.4) * 0.09 * Math.sqrt(i)))
    scene.add(cone)
    return cone
  })
  const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.PointsMaterial({ color: new THREE.Color(4, 1.6, 0.4), size: 0.035, transparent: true, depthWrite: false }))
  sparks.position.copy(play.fire)
  sparks.frustumCulled = false
  scene.add(sparks)
  actions.push({
    at: play.fire, label: 'подбросить дров', reach: 1.6, ready: () => free() && heat < 0.4, run: () => {
      heat = 1
      say(pick(['Занялось! Искры до самых сосен.', 'Берёзовые, сухие. Сразу теплее.', 'Угли проснулись. Садись на бревно, грейся.']), 4)
    },
  })
  for (const { at, yaw } of play.logs) {
    const way = V(Math.sin(yaw), 0, Math.cos(yaw))
    const near = seatIn(scene, at.clone().addScaledVector(way, -0.34).add(V(0, 0.12, 0)), yaw)
    actions.push({
      at: at.clone().addScaledVector(way, -0.3).add(V(0, -0.4, 0)), label: 'сесть у костра', reach: 1.25, ready: free, run: () => {
        say(pick(['Тепло. Пахнет дымом и печёной картошкой.', 'Дрова трещат, лёд на пруду гудит. Хорошо.', 'Лицу жарко, спине холодно: всё как надо.']), 5)
        take({ near, label: 'встать от костра', run: rise, exit: () => {
          const spot = at.clone().addScaledVector(way, -0.8)
          return { at: spot.setY(floorAt(spot.x, spot.z)), yaw }
        } })
      },
    })
  }

  const ball = model([[new THREE.IcosahedronGeometry(0.07, 1), 0xf2f6fc]])
  const phone = model([[new THREE.BoxGeometry(0.075, 0.15, 0.01), 0x101216]])
  scene.add(ball, phone)
  const grip = (person: Person, mesh: THREE.Mesh, lift: number, ahead = 0.05) => {
    const way = V(0, 0, 1).applyQuaternion(person.group.getWorldQuaternion(new THREE.Quaternion()))
    mesh.position.copy(person.group.getObjectByName('Bip01_R_Finger2')!.getWorldPosition(V(0, 0, 0))).addScaledVector(way, ahead).add(V(0, lift, 0))
    mesh.rotation.y = Math.atan2(way.x, way.z)
  }
  const rivals = play.guests.filter((g) => g.role === 'throw')
  play.guests.forEach((g: Guest, n) => {
    const person = new Person(g.look, scene, g.size)
    person.group.position.copy(g.at)
    person.group.rotation.y = g.yaw
    if (g.role === 'fish') settle(person, seatIn(scene, g.at.clone().add(V(0, 0.52, 0)), g.yaw))
    cast.push({
      person, far: () => g.at, live: (dt) => {
        const t = clock + n * 1.7
        if (g.role !== 'fish') person.animate(dt, 0)
        const both = (upper: number, lower: number, sway = 0) => {
          for (const [side, way] of [['L', 1], ['R', -1]] as const) {
            bend(person, `${side}_UpperArm`, upper + way * sway)
            bend(person, `${side}_Forearm`, lower)
          }
        }
        if (g.role === 'watch' || g.role === 'trade') bend(person, 'Head', Math.sin(t * 0.5) * 0.5, V(0, 1, 0))
        if (g.role === 'warm') both(-0.75 + Math.sin(t * 1.3) * 0.08, -0.7)
        if (g.role === 'pat') {
          bend(person, 'Spine', 0.35)
          both(-0.9, -0.5, Math.sin(t * 5) * 0.28)
        }
        if (g.role === 'photo') {
          both(-0.95, -1.1)
          grip(person, phone, 0.05)
        }
        if (g.role === 'fish') {
          const jerk = Math.max(0, Math.sin(t * 0.9) - 0.75) * 4
          bend(person, 'R_UpperArm', -0.3 * jerk)
          bend(person, 'Head', 0.25 - 0.4 * jerk)
        }
        if (g.role === 'chin') {
          const up = Math.sin(t * 0.13) > -0.3 ? 0.5 - 0.5 * Math.cos(t * 1.9) : 0
          const upper = lerp(2.98, 1.45, up)
          both(-upper, upper - 3.05)
          person.group.position.y = g.at.y + 0.3 + 0.4 * up
          for (const side of ['L', 'R']) bend(person, `${side}_Calf`, 0.7)
        }
        if (g.role === 'throw') {
          const beat = (clock / 1.9 + rivals.indexOf(g) * 0.5) % 1
          const target = rivals[1 - rivals.indexOf(g)].at
          bend(person, 'R_UpperArm', beat < 0.28 ? -2.6 * (beat / 0.28) : -2.6 * Math.max(0, 1 - (beat - 0.28) / 0.1))
          if (beat >= 0.3 && beat < 0.78) {
            const k = (beat - 0.3) / 0.48
            ball.position.copy(g.at).lerp(target, k).add(V(0, 1.35 + Math.sin(k * Math.PI) * 1.5 - k * 0.4, 0))
          }
        }
      },
    })
  })

  for (let i = 0; i < 4; i++) {
    const person = new Person([9, 14, 27, 20][i], scene, [1, 0.97, 0.78, 1][i])
    let [turn, phase, shift] = [i * 1.6, i, 0]
    const pace = [3.6, 2.9, 2.2, 4.3][i]
    const lane = [0.94, 0.72, 0.5, 0.82][i]
    shoe(person)
    cast.push({
      person, far: () => person.group.position, live: (dt) => {
        const [a, b] = [(rink.w / 2 - 2) * lane + shift, (rink.l / 2 - 8.5) * lane + shift]
        const way = V(-Math.sin(turn) * a, 0, Math.cos(turn) * b)
        const { x, z } = foot()
        const [dx, dz] = [x - person.group.position.x, z - person.group.position.z]
        const ahead = (dx * way.x + dz * way.z) / way.length()
        const blocked = ahead > -0.5 && ahead < 4 && Math.hypot(dx, dz) < 4
        shift += ((blocked ? (Math.hypot((x - rink.x) / a, (z - rink.z) / b) > 1 ? -1.6 : 1.6) : 0) - shift) * Math.min(1, dt * 2)
        turn += (pace * (blocked && ahead < 1.2 && Math.hypot(dx, dz) < 1.2 ? 0.15 : 1) * dt) / way.length()
        phase += dt * (1.6 + pace * 0.55)
        person.group.position.set(rink.x + Math.cos(turn) * a, WATER + 0.075, rink.z + Math.sin(turn) * b)
        person.group.rotation.y = Math.atan2(way.x, way.z)
        person.animate(dt, 0)
        glide(person, phase, 0.85)
      },
    })
    person.group.position.set(rink.x, WATER, rink.z)
  }

  for (const [n, lane] of [[0, 0], [1, 2]]) {
    const person = new Person([16, 28][n], scene, 0.78)
    const ring = new Glider(scene, world, snowRun, doughnut([0x2459a8, 0x2f8a4a][n], [0xd8dee6, 0xe07a24][n]), 0.4, 0.78)
    const from = snowRun.starts[lane]
    const side = Math.sign(from.z - snowRun.starts[1].z) * 7.4
    const top = V(from.x + 1.4, 0, from.z)
    let [state, rest, leg] = ['wait', 2 + n * 5, 0]
    let path: THREE.Vector3[] = []
    const queue = () => {
      person.group.position.set(top.x, floorAt(top.x, top.z), top.z)
      ring.at.set(top.x - 0.9, 0, top.z)
      ring.follow(0, person.group.position)
    }
    queue()
    cast.push({
      person, far: () => ring.at, live: (dt) => {
        ring.group.visible = person.group.visible
        if (state === 'ride') {
          ring.step(dt, 0, Math.sin(clock * 0.9 + n) * 0.4)
          if (ring.speed > 0.25) return
          state = 'walk'
          leg = 0
          person.stand()
          person.group.scale.setScalar(0.78)
          scene.add(person.group)
          person.group.position.copy(ring.at)
          path = [V(ring.at.x + 2, 0, snowRun.starts[1].z + side), V(from.x + 3, 0, snowRun.starts[1].z + side), top]
          return
        }
        if (state === 'walk') {
          const { position } = person.group
          const line = path[leg].clone().sub(position).setY(0)
          if (line.length() < 0.3) {
            if (++leg === path.length) {
              state = 'wait'
              rest = 4 + Math.random() * 6
            }
            return person.animate(dt, 0)
          }
          position.addScaledVector(line.normalize(), 1.35 * dt)
          position.y = Math.max(floorAt(position.x, position.z), snowRun.level(position.x, position.z) - 0.03)
          const off = Math.atan2(line.x, line.z) - person.group.rotation.y
          person.group.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 6)
          person.animate(dt, 1.35)
          ring.follow(dt, position)
          return
        }
        person.animate(dt, 0)
        const busy = on?.glider === tube && Math.abs(tube.at.z - from.z) < 2
        if (busy || (rest -= dt) > 0) return
        state = 'ride'
        ring.start(from)
        loosen()
        settle(person, ring.near)
      },
    })
  }

  const walkway = shoreline.slice(5, -6).map((_, i) => i + 5)
  for (let i = 0; i < 5; i++) {
    const person = new Person([17, 22, 10, 30, 13][i], scene, 0.96 + i * 0.015)
    let [at, way, rest] = [walkway[Math.floor(((i + 0.5) / 5) * walkway.length)] as number, i % 2 ? 1 : -1, 0]
    const pace = 1.05 + i * 0.09
    const spot = () => {
      const [a, b] = [Math.floor(at), Math.floor(at) + 1].map((k) => across(k, way > 0 ? 1.15 : 2.35))
      return V(lerp(a[0], b[0], at % 1), LEVEL + 0.01, lerp(a[1], b[1], at % 1))
    }
    person.group.position.copy(spot())
    cast.push({
      person, far: () => person.group.position, live: (dt) => {
        const here = foot()
        if (person.group.position.distanceTo(here) > 85) {
          const middle = shoreline.reduce((best, s, k) => (Math.hypot(s.x - here.x, s.z - here.z) < Math.hypot(shoreline[best].x - here.x, shoreline[best].z - here.z) ? k : best), 0)
          const side = Math.random() < 0.5 ? 1 : -1
          at = clamp(middle + side * (24 + Math.random() * 12), walkway[0], walkway.at(-1)! - 1)
          way = -side
          person.group.position.copy(spot())
        }
        if (rest > 0) {
          rest -= dt
          const s = shoreline[Math.floor(at)]
          const off = Math.atan2(s.dz, -s.dx) - person.group.rotation.y
          person.group.rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 3)
          return person.animate(dt, 0)
        }
        if (Math.random() < dt / 24) rest = 4 + Math.random() * 6
        at += (way * pace * dt) / 2
        if (at < walkway[0] || at > walkway.at(-1)! - 1) {
          at = clamp(at, walkway[0], walkway.at(-1)! - 1)
          way = -way
        }
        const { position, rotation } = person.group
        const line = spot().sub(position)
        position.addScaledVector(line, Math.min(1, dt * 4))
        const off = Math.atan2(line.x, line.z) - rotation.y
        rotation.y += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 5)
        person.animate(dt, pace)
      },
    })
  }

  let [stride, wanted] = [0, 0]
  return {
    loosen,
    rise,
    get on() { return !!on },
    get speed() { return on?.glider?.speed ?? 0 },
    get course() { return on?.glider && on.glider.speed > 1 ? on.glider.course : null },
    offer: () => ({ label: on!.label, run: () => on?.run() }),

    skate(dt: number, v: THREE.Vector3, wish: THREE.Vector3, brake: boolean) {
      wanted = wish.length()
      if (!onIce(foot())) return false
      if (skates && brake) v.multiplyScalar(Math.exp(-dt * 3))
      else if (wanted > 0) {
        const top = !skates ? Math.min(wanted, 2.6) : wanted > 3 ? 7.4 : 3.6
        v.add(wish.clone().multiplyScalar(top / wanted).sub(v).clampLength(0, (skates ? 4.6 : 2.1) * dt))
      } else v.multiplyScalar(Math.exp(-dt * (skates ? 0.25 : 0.65)))
      return true
    },

    step(dt: number, push: number, turn: number) {
      clock += dt
      on?.step?.(dt, push, turn)
      for (const s of swings) {
        if (s.push || s.w || s.a) {
          const pump = s.push > 0 && Math.abs(s.a) < 0.85 ? 1.15 * (Math.sign(s.w) || 1) : 0
          s.w += (-(9.81 / s.long) * Math.sin(s.a) + pump - s.w * (s.push < 0 ? 1.8 : 0.16)) * dt
          s.a = clamp(s.a + s.w * dt, -1, 1)
          if (!s.push && Math.abs(s.a) + Math.abs(s.w) < 0.004) s.a = s.w = 0
        }
        s.arm.rotation.x = s.a
        s.push = 0
      }
      const at = foot()
      if (towed && on?.glider !== tube) {
        if (free() && Math.hypot(at.x - play.tubes.x, at.z - play.tubes.z) < 110) tube.follow(dt, at)
        else {
          towed = tube.group.visible = false
          say('Ватрушка осталась на горке. До конца часа она твоя.', 4)
        }
      }
      if (skates && (!free() || Math.hypot(at.x - rink.x, at.z - rink.z) > 48)) {
        shed()
        say('Коньки вернул в прокат. До конца часа они твои.', 4)
      }
      heat = Math.max(0, heat - dt / 40)
    },

    animate(dt: number, pace: number, grounded: boolean) {
      const ice = onIce(foot())
      if (skates) {
        hero.group.position.y += 0.045
        stride += dt * (1.4 + pace * 0.6)
        hero.animate(dt, ice ? 0 : pace, grounded)
        if (ice) glide(hero, stride, wanted ? Math.min(1, 0.3 + pace * 0.2) : Math.min(0.3, pace * 0.1))
      } else hero.animate(dt, ice ? Math.min(pace, wanted) : pace, grounded)
      if (holding.left <= 0 || !holding.mesh) return
      const sip = clamp(Math.sin(holding.left * 0.9) * 3 - 1.6, 0, 1)
      bend(hero, 'R_UpperArm', -0.35 - 0.55 * sip)
      bend(hero, 'R_Forearm', -1.25 - 0.55 * sip)
    },

    place() {
      on!.near.updateWorldMatrix(true, false)
      return on!.near.localToWorld(V(-0.45, 1, 0.45)).add(V(0, -0.45, 0))
    },

    frame(dt: number, eye: THREE.Vector3) {
      for (const { person, far, live } of cast) {
        const gap = far().distanceTo(eye)
        person.group.visible = gap < 75
        if (gap < 75 || far() === person.group.position) live(dt)
      }
      if (holding.mesh) {
        holding.left -= dt
        holding.mesh.visible = holding.left > 0 && !on && free() && hero.group.visible
        if (holding.mesh.visible) grip(hero, holding.mesh, 0.04, 0.02)
        if (holding.left <= 0) holding.mesh = null
      }
      shown -= dt
      catchLook.visible = shown > 0
      if (shown > 0) {
        catchLook.position.y = WATER + 0.3 + Math.min(0.45, (2.6 - shown) * 1.5)
        catchLook.rotation.z = Math.sin(clock * 22) * 0.35
      }
      rope.visible = towed && on?.glider !== tube && free()
      if (rope.visible) {
        const nose = V(0, 0.2, 0.5).applyQuaternion(tube.group.quaternion).add(tube.at)
        const line = hero.group.position.clone().add(V(0, 0.82, 0)).sub(nose)
        rope.position.copy(nose)
        rope.scale.y = line.length()
        rope.quaternion.setFromUnitVectors(V(0, 1, 0), line.normalize())
      }
      if (play.fire.distanceTo(eye) > 160) return
      flames.forEach((cone, i) => {
        cone.scale.set(1 + heat * 0.7, (0.55 + 0.3 * Math.sin(clock * (7 + i) + i * 2) + 0.12 * Math.sin(clock * 23 + i)) * (1 + heat * 0.7), 1 + heat * 0.7)
        cone.rotation.set(Math.sin(clock * 3 + i) * 0.14, clock * (i % 2 ? 1 : -1), Math.cos(clock * 2.6 + i) * 0.14)
      })
      const spots = sparks.geometry.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < spots.count; i++) {
        const k = (clock * (0.35 + (i % 5) * 0.07) + i * 0.137) % 1
        spots.setXYZ(i, Math.sin(i * 7 + k * 5) * (0.1 + k * 0.5), 0.3 + k * (1.6 + heat * 2.4), Math.cos(i * 11 + k * 4) * (0.1 + k * 0.5))
      }
      spots.needsUpdate = true
    },
  }
}
