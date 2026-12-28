import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { joinRoom, getRelaySockets, type Room, type MessageAction } from 'trystero'
import { Car, CarKind, SPECS } from './car'
import { Person } from './person'
import { loaded, pack, unpack } from './project'
import type { Ride } from './ride'
import { buildSledge } from './sledge'
import { inside, slope } from './terrain'
import { track, type Trolleys } from './trolley'
import type { Trams } from './tram'
import { ZIU } from './ziu'

export type State = { t: number; name: string; x: number; y: number; z: number; yaw: number; speed: number; car: CarKind | null; color: number; room: number; from: number[] | null; air: boolean; bus: number[] | null; sled: boolean; helm: number[] | null; tram: number[] | null }

const RELAYS = ['wss://relay.snort.social', 'wss://relay.primal.net', 'wss://relay.dwadziesciajeden.pl', 'wss://nostr.hifish.org', 'wss://soloco.nl', 'wss://relay.nostrhub.fr', 'wss://nostr.sathoarder.com', 'wss://nostr.data.haus']
const LIMIT = 12
const WORDS = ['sneg', 'kedr', 'dvor', 'iney', 'sani', 'fonar', 'elka', 'lampa']
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789'

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const clean = (text: unknown, long: number) => (typeof text === 'string' ? text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim().slice(0, long) : '')

type Remote = {
  states: State[]
  offset: number
  jitter: number
  time: number
  state: State
  person: Person
  sled?: ReturnType<typeof buildSledge>
  car: Car | null
  model: Car | null
  body: RAPIER.RigidBody | null
  built: number
  taken: { car: Car; home: THREE.Vector3; turn: THREE.Quaternion } | null
  label: THREE.Sprite
  drawn: string
  text: string
  until: number
  said: number[]
  horned: number
  map: number[]
}

export class Friends {
  remote = new Map<string, Remote>()
  private room: Room | null = null
  private states!: MessageAction<State>
  private words!: MessageAction<string>
  private horns!: MessageAction<number>
  private plans!: MessageAction<string>
  host = false
  private colors: number[]
  private me = new THREE.Vector3()
  private inside = -1
  private driving: Car | null = null
  private clock = 0
  private panel = 0
  private born = performance.now()
  private blocked = 0
  private visit = -1
  private sent: number[] = []

  constructor(private scene: THREE.Scene, private indoors: THREE.Scene, private rooms: { door: number[] }[], private world: RAPIER.World, private cars: Car[], colors: number[], keys: Set<string>, private trolleys: Trolleys, private ride: Ride, private trams: Trams) {
    this.colors = [...new Set(colors)]
    const link = new URL(location.href)
    let [code] = link.hash.slice(1).split('.')
    const own: string[] = JSON.parse(localStorage.getItem('himmash-rooms') ?? '[]')
    this.host = own.includes(code)
    if (!/^[a-z]+-[a-z2-9]{26}$/.test(code)) {
      code = `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${[...crypto.getRandomValues(new Uint8Array(26))].map((n) => LETTERS[n % LETTERS.length]).join('')}`
      link.hash = code + link.hash.slice(1).replace(/^[^.]*/, '')
      history.replaceState(null, '', link)
      localStorage.setItem('himmash-rooms', JSON.stringify([code, ...own].slice(0, 30)))
      this.host = true
    }
    addEventListener('hashchange', () => location.reload())
    for (const button of document.querySelectorAll<HTMLButtonElement>('.invite')) button.addEventListener('click', () => {
      button.blur()
      this.invite()
    })
    const input = $<HTMLInputElement>('#chat')
    const close = () => {
      input.value = ''
      input.classList.remove('on')
      input.blur()
    }
    input.addEventListener('blur', close)
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.isComposing) return
      if (e.code === 'Escape') close()
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return
      const text = clean(input.value, 120)
      close()
      this.sent = this.sent.filter((at) => performance.now() - at < 8000)
      if (!text) return
      if (this.sent.length >= 5) return this.note('', 'Не так быстро, подожди пару секунд.')
      this.sent.push(performance.now())
      this.words?.send(text)
      this.note($<HTMLInputElement>('#name').value.trim() || 'Сосед', text)
    })
    addEventListener('keydown', (e) => {
      if (!$('#hud').classList.contains('on') || e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return
      if (e.code === 'KeyI') this.invite()
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return
      e.preventDefault()
      keys.clear()
      input.classList.add('on')
      input.focus()
    })

    try {
      this.room = joinRoom({ appId: 'himmash-game-district-v1', identity: 'none', password: code, relayConfig: { urls: RELAYS, warnOnRelayFailure: false } }, code)
    } catch (error) {
      console.warn(error)
      return
    }
    this.states = this.room.makeAction<State>('state')
    this.words = this.room.makeAction<string>('say')
    this.horns = this.room.makeAction<number>('horn')
    for (const action of [this.states, this.words, this.horns]) action.onReceive(({ byteLength }) => byteLength <= 800)
    this.plans = this.room.makeAction<string>('plan')
    this.plans.onReceive(({ byteLength }) => byteLength <= 14000)
    this.room.onPeerJoin(({ peerId }) => {
      if (this.host) this.plans.send(loaded ? pack(loaded) : '', { target: peerId })
    })
    this.plans.onMessage((text) => {
      if (this.host || typeof text !== 'string') return
      const next = text ? unpack(text) : null
      if ((text && !next) || (next ? pack(next) : '') === (loaded ? pack(loaded) : '')) return
      this.note('', next ? `Друг перестроил район: «${next.name}». Загружаю его.` : 'Друг вернул район как сейчас. Загружаю его.')
      sessionStorage.setItem('himmash-walk', JSON.stringify([this.me.x, this.me.z]))
      setTimeout(() => { location.hash = code + (next ? `.p=${pack(next)}` : '') }, 1500)
    })
    this.room.onError((error) => {
      if (error.code === 'peer-connect-failed') this.blocked = performance.now()
    })
    this.room.onPeerLeave(({ peerId }) => this.drop(peerId))
    this.states.onMessage((data, { peerId }) => this.receive(peerId, data))
    this.words.onMessage((data, { peerId }) => {
      const r = this.remote.get(peerId)
      const text = clean(data, 120)
      const now = performance.now()
      if (!r || !text) return
      r.said = r.said.filter((at) => now - at < 8000)
      if (r.said.length >= 5) return
      r.said.push(now)
      r.text = text
      r.until = now + 7000
      this.note(r.state.name, text)
    })
    this.horns.onMessage((_, { peerId }) => {
      const r = this.remote.get(peerId)
      const now = performance.now()
      if ((!r?.car && !r?.state.helm) || now - r.horned < 700) return
      r.horned = now
      dispatchEvent(new CustomEvent('horn', { detail: r.label.position.distanceTo(this.me) }))
    })
  }

  private invite() {
    navigator.clipboard.writeText(location.href).then(
      () => this.note('', 'Ссылка скопирована. Отправь её друзьям.'),
      () => this.note('', `Скопируй ссылку: ${location.href}`),
    )
  }

  private note(name: string, text: string) {
    const log = $('#log')
    const line = document.createElement('div')
    const who = document.createElement('b')
    who.textContent = name ? `${name}: ` : ''
    line.append(who, text)
    log.append(line)
    while (log.children.length > 6) log.firstChild!.remove()
    setTimeout(() => line.remove(), 14000)
    const start = $('#invited')
    if (!name) start.textContent = text
  }

  rebuild(plan: string) {
    if (this.host) this.plans?.send(plan)
    const code = this.host ? location.hash.slice(1).split('.')[0] : ''
    setTimeout(() => { location.hash = code + (plan ? `.p=${plan}` : '') || 'new' }, 400)
  }

  honk() {
    this.horns?.send(0)
  }

  next() {
    const list = [...this.remote.values()]
    if (!list.length) return null
    const r = list[++this.visit % list.length]
    const side = r.state.room < 0 ? (r.car ? 3.6 : 1.2) : 0
    return { name: r.state.name, x: r.map[0] + Math.cos(r.state.yaw) * side, z: r.map[1] - Math.sin(r.state.yaw) * side, yaw: r.state.yaw }
  }

  private receive(id: string, data: State) {
    if (!data || typeof data !== 'object') return
    const { t, x, y, z, yaw, speed, color, room, car, from, air, bus, sled, helm, tram } = data
    if (![t, x, y, z, yaw, speed, color, room].every((v) => Number.isFinite(v))) return
    if (t < 0 || t > 1e10) return
    if (!Number.isInteger(room) || room < -1 || room >= this.rooms.length) return
    if (room < 0 ? !inside(x, z) || y < -60 || y > 250 : Math.abs(x) > 600 || Math.abs(z) > 100 || y < -320 || y > -270) return
    if (car !== null && !(typeof car === 'string' && Object.hasOwn(SPECS, car))) return
    const state: State = {
      t, x, y, z, room, car, air: air === true, sled: sled === true, name: clean(data.name, 18) || 'Сосед',
      yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), speed: THREE.MathUtils.clamp(speed, -70, 70), color: this.colors.includes(color) ? color : this.colors[0],
      from: Array.isArray(from) && from.length === 2 && from.every((v) => Number.isFinite(v)) ? [from[0], from[1]] : null,
      bus: car === null && room < 0 && Array.isArray(bus) && bus.length === 7 && bus.every((v) => Number.isFinite(v)) && this.trolleys.list[bus[0]] && Math.abs(bus[3]) < 2 && Math.abs(bus[4]) < 8 && (bus[6] === -1 || !!ZIU.seats[bus[6]]) ? bus : null,
      helm: Array.isArray(helm) && helm.length === 9 && helm.every((v) => Number.isFinite(v)) && inside(helm[0], helm[1]) && Math.abs(helm[3]) < 20 && Math.abs(helm[4]) < 1 ? helm : null,
      tram: car === null && room < 0 && Array.isArray(tram) && tram.length === 3 && tram.every((v) => Number.isFinite(v)) ? tram : null,
    }
    const late = performance.now() - t
    let r = this.remote.get(id)
    if (!r) {
      if (this.remote.size >= LIMIT) return
      const look = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7)
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 256
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false }))
      label.center.set(0.5, 0)
      label.scale.set(0.28, 0.14, 1)
      const person = new Person(100 + look, this.scene)
      person.group.position.set(x, y, z)
      this.scene.add(label)
      r = { states: [state], offset: late, jitter: 20, time: t - 150, state, person, car: null, model: null, body: null, built: 0, taken: null, label, drawn: '', text: '', until: 0, said: [], horned: 0, map: room < 0 ? [x, z] : this.rooms[room].door }
      this.remote.set(id, r)
      this.note('', `${state.name} теперь в районе`)
      return
    }
    if (t < r.state.t + 30) return
    const led = r.state.helm && r.state.bus ? this.trolleys.list[r.state.bus[0]] : null
    const steered = state.helm && state.bus ? this.trolleys.list[state.bus[0]] : null
    if (led?.remote?.id === id && led !== steered) this.trolleys.release(led)
    if (steered?.pilot && state.helm![8] < this.ride.taken) {
      steered.pilot = null
      this.ride.yield()
    }
    if (steered && !steered.pilot && (!steered.remote || steered.remote.id === id || state.helm![8] < steered.remote.since)) {
      const [px, pz, turn, pace, steer, doors, off, served, since] = state.helm!
      if (!steered.remote || Math.hypot(px - steered.x, pz - steered.z) > 15) steered.s = THREE.MathUtils.clamp(state.bus![1], 1, track.length - 2)
      steered.remote = { x: px, z: pz, yaw: turn, pace, steer, doors: !!doors, off: !!off, served, until: performance.now() + 1500, id, since }
    }
    if (state.tram) this.trams.follow(state.tram[0], state.tram[1], state.tram[2], x, z)
    if (state.bus) this.trolleys.follow(state.bus[0], state.bus[1], x, z, this.ride.bus === this.trolleys.list[state.bus[0]] && this.ride.aboard > state.bus[2])
    r.offset = Math.min(r.offset + 0.5, late)
    r.jitter += (late - r.offset - r.jitter) * 0.08
    r.state = state
    r.states.push(state)
    if (r.states.length > 40) r.states.shift()
  }

  private drop(id: string) {
    const r = this.remote.get(id)
    if (!r) return
    r.person.group.removeFromParent()
    r.sled?.group.removeFromParent()
    r.person.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
    r.label.removeFromParent()
    r.label.material.map!.dispose()
    r.label.material.dispose()
    r.model?.group.removeFromParent()
    if (r.body) this.world.removeRigidBody(r.body)
    if (r.taken) this.giveBack(r.taken.car, r.taken.home, r.taken.turn)
    for (const t of this.trolleys.list) if (t.remote?.id === id) this.trolleys.release(t)
    this.remote.delete(id)
    this.note('', `${r.state.name} вышел из игры`)
  }

  private giveBack(car: Car, at: THREE.Vector3, turn: THREE.Quaternion) {
    const way = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
    car.group.position.copy(at)
    car.group.quaternion.copy(turn)
    this.scene.add(car.group)
    car.activate(this.world, at.x, at.z, Math.atan2(way.x, way.z), at.y)
  }

  step(dt: number) {
    const now = performance.now()
    for (const r of this.remote.values()) {
      const target = now - r.offset - THREE.MathUtils.clamp(90 + r.jitter * 3, 110, 350)
      r.time += dt * 1000
      r.time += (target - r.time) * (Math.abs(target - r.time) > 500 ? 1 : 0.04)
      while (r.states.length > 2 && r.states[1].t <= r.time) r.states.shift()
      const a = r.states[0]
      const b = r.states[1] ?? a
      const span = b.t - a.t
      const jump = a.room !== b.room || a.car !== b.car || Math.hypot(b.x - a.x, b.z - a.z) > 12
      const reach = span > 0 && span < 500 && Math.abs(b.speed) > 0.2 && !jump ? 1 + 250 / span : 1
      let k = span > 0 ? THREE.MathUtils.clamp((r.time - a.t) / span, 0, reach) : 1
      if (jump) k = k < 1 ? 0 : 1
      const s = k < 1 ? a : b
      const x = a.x + (b.x - a.x) * k
      const y = a.y + (b.y - a.y) * Math.min(1, k)
      const z = a.z + (b.z - a.z) * k
      const yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * Math.min(1, k)
      const speed = a.speed + (b.speed - a.speed) * Math.min(1, k)

      if (s.car && now - r.built > 1000 && (!r.model || r.model.kind !== s.car || r.model.color !== s.color || !r.car)) {
        const fresh = !r.model || r.model.kind !== s.car || r.model.color !== s.color || Math.hypot(r.model.group.position.x - x, r.model.group.position.z - z) > 8
        const home = s.from && this.cars.find((c) => c !== this.driving && c !== this.cars[0] && !c.pilot && c.group.parent === this.scene && c.kind === s.car && c.color === s.color && Math.hypot(c.group.position.x - s.from![0], c.group.position.z - s.from![1]) < 3)
        if (fresh && r.model) {
          if (r.taken) this.giveBack(r.taken.car, r.model.group.position, r.model.group.quaternion)
          r.taken = null
        }
        if (home) {
          if (r.taken) this.giveBack(r.taken.car, r.taken.home, r.taken.turn)
          r.taken = { car: home, home: home.group.position.clone(), turn: home.group.quaternion.clone() }
          home.group.removeFromParent()
          home.deactivate(this.world)
        }
        r.model?.group.removeFromParent()
        if (r.body) this.world.removeRigidBody(r.body)
        r.model = r.car = new Car(s.car, s.color, this.scene)
        r.model.pose(x, y, z, yaw, speed, dt)
        const spec = SPECS[s.car]
        r.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + 0.8, z))
        r.body.setRotation(r.model.group.quaternion, false)
        this.world.createCollider(RAPIER.ColliderDesc.cuboid(spec.width / 2, 0.55, spec.length / 2), r.body).setEnabled(false)
        r.built = now
      }
      if (!s.car && r.car) {
        const left = r.car.group
        r.model = new Car(r.car.kind, r.car.color, this.scene)
        r.model.group.position.copy(left.position)
        r.model.group.quaternion.copy(left.quaternion)
        left.removeFromParent()
        r.car = null
      }
      if (r.body) {
        const collider = r.body.collider(0)
        const at = r.body.translation()
        if (r.car) {
          const snap = Math.hypot(x - at.x, z - at.z) > 6
          r.car.pose(x, y, z, yaw, speed, dt)
          if (snap) {
            collider.setEnabled(false)
            r.body.setTranslation({ x, y: y + 0.8, z }, false)
            r.body.setRotation(r.car.group.quaternion, false)
          } else {
            r.body.setNextKinematicTranslation({ x, y: y + 0.8, z })
            r.body.setNextKinematicRotation(r.car.group.quaternion)
          }
        }
        const gap = r.model!.group.position
        if (!collider.isEnabled() && Math.hypot(gap.x - this.me.x, gap.z - this.me.z) > 3.6 && this.cars.every((c) => !c.body || Math.hypot(c.group.position.x - gap.x, c.group.position.z - gap.z) > 5.5)) collider.setEnabled(true)
      }

      const trolley = s.bus && !r.car ? this.trolleys.list[s.bus[0]] : null
      const place = s.room < 0 ? this.scene : this.indoors
      if (r.label.parent !== place) place.add(r.label)
      const chair = trolley?.chairs[s.bus![6]]
      const helm = trolley?.remote && s.helm ? trolley.grasp : null
      const sled = s.sled && !r.car && !trolley && s.room < 0 ? r.sled ??= buildSledge() : null
      if (sled) {
        this.scene.add(sled.group)
        sled.group.position.set(x, y, z)
        sled.group.rotation.set(-slope(x, z, Math.sin(yaw) * 0.45, Math.cos(yaw) * 0.45), yaw, 0, 'YXZ')
      } else r.sled?.group.removeFromParent()
      if (!r.car && !chair && !helm && !sled && r.person.group.parent !== place) {
        r.person.stand()
        r.person.group.scale.setScalar(1)
        place.add(r.person.group)
      }
      const here = s.room === this.inside
      r.person.group.visible = here
      r.label.visible = here
      if (r.car) r.person.sit(r.car)
      else if (helm) r.person.sit(helm)
      else if (chair) r.person.sit({ kind: 'gazelle', near: chair, steer: 0 }, -1)
      else if (sled) r.person.sit({ kind: 'gazelle', near: sled.front, steer: 0, grip: sled.grip })
      else {
        r.person.group.position.set(x, y, z)
        r.person.group.rotation.set(0, yaw, 0)
        if (trolley) {
          r.person.group.position.set(s.bus![3], ZIU.floor, s.bus![4]).applyMatrix4(trolley.group.matrixWorld)
          r.person.group.rotation.set(0, trolley.group.rotation.y + s.bus![5], 0)
        }
        r.person.animate(dt, Math.abs(speed), !s.air)
      }
      r.label.position.set(x, y + (r.car ? SPECS[r.car.kind].tall + 0.4 : 2.05), z)
      r.map = s.room < 0 ? [x, z] : this.rooms[s.room].door
    }
  }

  update(dt: number, mine: Omit<State, 't' | 'name'> | null, driving: Car | null, me: { x: number; y: number; z: number }) {
    const now = performance.now()
    this.me.set(me.x, me.y, me.z)
    this.driving = driving
    this.inside = mine?.room ?? -1
    this.clock = Math.min(this.clock + dt, 0.15)
    if (mine && this.clock >= 1 / 14) {
      this.clock %= 1 / 14
      this.states?.send({ t: Math.round(now), name: $<HTMLInputElement>('#name').value.trim().slice(0, 18) || 'Сосед', ...mine })
    }
    for (const r of this.remote.values()) {
      const text = now < r.until ? r.text : ''
      const drawn = `${r.state.name}\n${text}`
      if (drawn === r.drawn) continue
      r.drawn = drawn
      const canvas = r.label.material.map!.image as HTMLCanvasElement
      const g = canvas.getContext('2d')!
      g.clearRect(0, 0, 512, 256)
      g.textAlign = 'center'
      g.lineJoin = 'round'
      g.font = '700 46px Arial'
      g.lineWidth = 9
      g.strokeStyle = 'rgba(20,10,25,0.85)'
      g.strokeText(r.state.name, 256, 236, 500)
      g.fillStyle = '#ffd9a8'
      g.fillText(r.state.name, 256, 236, 500)
      if (text) {
        g.font = '600 32px Arial'
        const lines = ['']
        for (const word of text.split(/\s+/).flatMap((w) => w.match(/.{1,22}/gu) ?? [])) {
          const longer = `${lines.at(-1)} ${word}`.trim()
          if (g.measureText(longer).width <= 470) lines[lines.length - 1] = longer
          else lines.push(word)
        }
        if (lines.length > 4) lines.splice(3, Infinity, `${lines[3]}…`)
        const wide = Math.max(...lines.map((l) => g.measureText(l).width)) + 36
        const top = 178 - lines.length * 38
        g.fillStyle = 'rgba(22,11,20,0.86)'
        g.beginPath()
        g.roundRect(256 - wide / 2, top, wide, lines.length * 38 + 16, 14)
        g.fill()
        g.fillStyle = '#fff1e2'
        lines.forEach((line, i) => g.fillText(line, 256, top + 38 + i * 38, 480))
      }
      r.label.material.map!.needsUpdate = true
    }

    if (now - this.panel < 500) return
    this.panel = now
    const open = Object.values(getRelaySockets()).some((socket) => socket.readyState === 1)
    const count = this.room ? Object.keys(this.room.getPeers()).length : 0
    const status = !this.room ? 'Этот браузер не даёт связаться с друзьями. Можно играть одному.'
      : count ? `Друзей на связи: ${count}`
      : this.blocked && now - this.blocked < 30000 ? 'Сеть не даёт соединиться с другом напрямую.'
      : open ? 'Комната открыта, друзей пока нет'
      : now - this.born < 12000 ? 'Подключаюсь…'
      : 'Нет связи с серверами встречи. Можно играть одному.'
    $('#net').textContent = status
    $('#status').textContent = status
    $('#players').replaceChildren(...[...this.remote.values()].map((r) => {
      const line = document.createElement('div')
      line.textContent = this.inside < 0 ? `${r.state.name} · ${Math.round(Math.hypot(r.map[0] - this.me.x, r.map[1] - this.me.z))} м` : r.state.name
      return line
    }))
    $('#go').hidden = !this.remote.size
  }
}
