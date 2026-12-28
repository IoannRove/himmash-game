import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { posts } from './props'
import type { Car } from './car'
import type { Sledge } from './sledge'
import type { Trolley as Bus } from './trolley'
import type { Train } from './tram'

const STATIONS = [
  { name: 'Радио «Химмаш» 96,6: ночной синтвейв', beat: 0.142, bar: 16, gain: 0.5, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62], [45, 57, 60, 64], [41, 57, 60, 65], [50, 57, 62, 65], [40, 56, 59, 64]], lead: [76, 0, 0, 74, 72, 0, 69, 0, 0, 72, 0, 74, 76, 0, 79, 0, 77, 0, 0, 76, 72, 0, 69, 0, 0, 72, 0, 76, 74, 0, 0, 0] },
  { name: 'Ёлка FM: вальс для снегопада', beat: 0.2, bar: 12, gain: 0.42, chords: [[50, 57, 62, 65], [43, 58, 62, 67], [45, 57, 61, 64], [50, 57, 62, 65], [46, 58, 62, 65], [43, 58, 62, 67], [45, 57, 61, 67], [38, 57, 62, 65]], lead: [81, 0, 0, 0, 77, 0, 74, 0, 76, 0, 77, 0, 79, 0, 0, 0, 74, 0, 70, 0, 72, 0, 74, 0] },
]

const PAD = 0.15
const REVS = [[850, 48], [1250, 64], [1850, 48], [2700, 32], [3900, 48]].map(([rpm, cycles], i, all) => ({ rpm, cycles, long: (cycles * 120) / rpm, at: PAD + all.slice(0, i).reduce((sum, [r, c]) => sum + (c * 120) / r + 2 * PAD, 0) }))
const LOOPS = { tyres: 4.5, idle: 8, cruise: 9, compressor: 4, whine: 2.5, howl: 2.5, city: 16 }
const FILES = ['engine', 'exhaust', ...Object.keys(LOOPS), 'snow', 'asphalt', 'tile', 'door', 'open', 'close', 'air', 'start', 'rattle', 'contactor', 'fare', 'purse', 'horn', 'boom', 'gust', 'spark']
const { clamp } = THREE.MathUtils

type Loop = { source: AudioBufferSourceNode; gain: GainNode }
type Voice = { filter: BiquadFilterNode; level: GainNode; pan: StereoPannerNode; far: number; closing: number; blocked: boolean; check: number; loops: Record<string, Loop> }
type Seen = { open: number; pace: number; spark: boolean }

type Trolley = Pick<Bus | Train, 'group' | 'pace' | 'push' | 'open' | 'spark'>

export class Sound {
  private ctx = new AudioContext()
  private mix = this.ctx.createDynamicsCompressor()
  private master = this.ctx.createGain()
  private muffle = this.ctx.createBiquadFilter()
  private world = this.ctx.createGain()
  private send = this.ctx.createGain()
  private cabin = this.ctx.createGain()
  private steps = this.ctx.createGain()
  private ui = this.ctx.createGain()
  private ambience = this.ctx.createGain()
  private rooms: GainNode[] = []
  private radio = this.ctx.createGain()
  private pulse = 0
  private next = 0
  station = 0
  private clips: Record<string, AudioBuffer> = {}
  private noise: AudioBuffer
  private lamp = this.ctx.createGain()
  private hiss = this.ctx.createBiquadFilter()
  private wind = this.ctx.createBiquadFilter()
  private runners = this.ctx.createGain()
  private rush = this.ctx.createGain()
  private side = this.ctx.createStereoPanner()
  private city: Loop | null = null
  private own = this.ctx.createBiquadFilter()
  private intake = this.ctx.createBiquadFilter()
  private pipe = this.ctx.createBiquadFilter()
  private motor = this.ctx.createGain()
  private muffler = this.ctx.createGain()
  private revs: Record<string, Loop> = {}
  private wheels: Record<string, Loop> = {}
  private saloon: Record<string, Loop> = {}
  private floor = this.ctx.createBiquadFilter()
  private cars = new Map<Car, Voice>()
  private road: { car: Car }[] = []
  private buses = new Map<Trolley, Voice>()
  private seen = new Map<Trolley, Seen>()
  private rpm = 850
  private crank = 0
  private ratio = 0
  private shift = 0
  private wake = 0
  private load = 0
  private running = false
  private grit = 0
  private before = 0
  private clock = 0
  private probe = 0
  private reach = Array<number>(8).fill(40)
  private street = 0
  private event = 8
  private rattle = 1
  private eye = new THREE.Vector3()
  private right = new THREE.Vector3()
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
  private aboard: Trolley | null = null
  muted = false
  indoors = false

  constructor(private physics: RAPIER.World) {
    const ctx = this.ctx
    this.mix.threshold.value = -8
    this.mix.knee.value = 6
    this.mix.ratio.value = 20
    this.mix.attack.value = 0.002
    this.mix.release.value = 0.25
    this.master.gain.value = 0.85
    this.mix.connect(this.master).connect(ctx.destination)
    this.muffle.type = this.own.type = this.intake.type = this.pipe.type = this.floor.type = 'lowpass'
    this.muffle.frequency.value = 20000
    this.world.connect(this.muffle).connect(this.mix)
    this.muffle.connect(this.send)
    this.steps.connect(this.send)
    this.steps.connect(this.mix)
    this.cabin.connect(this.mix)
    this.ui.connect(this.mix)
    this.ambience.connect(this.world)
    for (const [long, taps] of [[0.35, []], [1.4, [0.047, 0.082, 0.134]], [0.2, [0.006, 0.011, 0.019]]] as const) {
      const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * long), ctx.sampleRate)
      for (let c = 0; c < 2; c++) {
        const data = impulse.getChannelData(c)
        let soft = 0
        for (let i = 0; i < data.length; i++) {
          soft += (Math.random() * 2 - 1 - soft) * 0.45
          data[i] = soft * Math.exp((-6 * i) / data.length) * Math.min(1, i / (ctx.sampleRate * 0.012))
        }
        for (const [n, at] of taps.entries()) data[Math.floor((at + c * 0.0017 * (n + 1)) * ctx.sampleRate)] += 3 / (n + 2)
      }
      const room = ctx.createConvolver()
      room.buffer = impulse
      const wet = this.amp(room, 0)
      this.send.connect(wet)
      room.connect(this.mix)
      this.rooms.push(wet)
    }
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const small = ctx.createBiquadFilter()
    const cone = ctx.createBiquadFilter()
    small.type = 'highpass'
    small.frequency.value = 190
    cone.type = 'lowpass'
    cone.frequency.value = 5200
    const snowy = ctx.createBufferSource()
    snowy.buffer = this.noise
    snowy.loop = true
    this.hiss.type = 'bandpass'
    this.hiss.Q.value = 0.6
    this.runners.gain.value = this.rush.gain.value = 0
    snowy.connect(this.hiss).connect(this.runners).connect(this.steps)
    snowy.connect(this.wind).connect(this.rush).connect(this.steps)
    snowy.start()
    this.radio.gain.value = 0
    this.radio.connect(small).connect(cone).connect(this.mix)
    this.own.frequency.value = 6500
    this.own.connect(this.cabin)
    this.intake.connect(this.motor).connect(this.own)
    this.pipe.connect(this.muffler).connect(this.own)
    this.motor.gain.value = this.muffler.gain.value = 0
    this.floor.frequency.value = 1100
    this.floor.connect(this.cabin)
    const mains = ctx.createOscillator()
    mains.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 0.3, 1, 0.2, 0.5, 0.1, 0.25, 0, 0.12])))
    mains.frequency.value = 50
    this.lamp.gain.value = 0
    mains.connect(this.lamp).connect(this.side).connect(this.ambience)
    mains.start()
    addEventListener('boom', (e) => {
      const far = (e as CustomEvent<number>).detail
      this.shot('boom', this.world, Math.min(0.9, 45 / (far + 20)), 1, 0, 9, 600 + 9000 / (1 + far / 30), Math.random() - 0.5, far / 340)
    })
    addEventListener('horn', (e) => {
      const far = (e as CustomEvent<number>).detail
      if (far >= 90) return
      const [from] = far ? this.road.map(({ car }) => ({ at: car.group.position, miss: Math.abs(car.group.position.distanceTo(this.eye) - far) + Math.abs(car.speed) })).sort((a, b) => a.miss - b.miss) : []
      const side = from && from.miss < 10 ? clamp(((from.at.x - this.eye.x) * this.right.x + (from.at.z - this.eye.z) * this.right.z) / Math.max(3, far), -1, 1) * 0.85 : 0
      this.shot('horn', far ? this.world : this.cabin, far ? 0.5 / (1 + far / 12) : 0.3, 1, 0, 9, far ? 14000 / (1 + far / 20) : 7000, side)
    })
    addEventListener('thump', (e) => this.shot('snow', this.steps, 0.3 + (e as CustomEvent<number>).detail * 0.5, 0.62, Math.floor(Math.random() * 16) * 0.64, 0.6, 3200))
    addEventListener('bell', (e) => {
      const far = (e as CustomEvent<number>).detail
      if (far > 120) return
      const now = this.ctx.currentTime
      for (const beat of [0, 0.16, 0.32, 0.48]) for (const [ratio, level, long] of [[1, 0.5, 0.5], [2.76, 0.32, 0.32], [5.4, 0.2, 0.16], [8.93, 0.1, 0.08]]) {
        const tone = this.ctx.createOscillator()
        const gain = this.amp(far ? this.world : this.cabin, 0)
        tone.frequency.value = 1180 * ratio
        gain.gain.setValueAtTime((level * 0.32) / (1 + far / 14), now + beat)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + beat + long)
        tone.connect(gain)
        tone.start(now + beat)
        tone.stop(now + beat + long)
      }
    })
    addEventListener('fare', () => this.shot('fare', this.ui, 0.6))
    addEventListener('purse', () => this.shot('purse', this.ui, 0.45))
    document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : ctx.resume()))
    for (const name of FILES) fetch(`${import.meta.env.BASE_URL}sound/${name}.mp3`).then((r) => r.arrayBuffer()).then((bytes) => ctx.decodeAudioData(bytes)).then((clip) => (this.clips[name] = clip)).catch(console.warn)
  }

  private amp(to: AudioNode, value: number) {
    const gain = this.ctx.createGain()
    gain.gain.value = value
    gain.connect(to)
    return gain
  }

  private aim(param: AudioParam, value: number, lag = 0.08) {
    param.setTargetAtTime(value, this.ctx.currentTime, lag)
  }

  private loop(name: string, to: AudioNode, at = PAD, long = LOOPS[name as keyof typeof LOOPS], from = Math.random() * long, rate = 1): Loop {
    const source = this.ctx.createBufferSource()
    const gain = this.amp(to, 0)
    source.buffer = this.clips[name]
    source.loop = true
    source.loopStart = at
    source.loopEnd = at + long
    source.playbackRate.value = rate
    source.connect(gain)
    source.start(0, at + from)
    return { source, gain }
  }

  private stop({ source, gain }: Loop) {
    this.aim(gain.gain, 0, 0.06)
    source.onended = () => gain.disconnect()
    source.stop(this.ctx.currentTime + 0.4)
  }

  private shot(name: string, to: AudioNode, level: number, rate = 1, from = 0, long = 9, cut = 18000, side = 0, delay = 0) {
    if (!this.clips[name] || document.hidden) return
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    const pan = side ? this.ctx.createStereoPanner() : null
    source.buffer = this.clips[name]
    source.playbackRate.value = rate * (0.96 + Math.random() * 0.08)
    gain.gain.value = level * (0.85 + Math.random() * 0.3)
    if (cut < 18000) {
      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = cut
      source.connect(filter).connect(gain)
    } else source.connect(gain)
    if (pan) {
      pan.pan.value = side
      gain.connect(pan).connect(to)
    } else gain.connect(to)
    source.onended = () => {
      gain.disconnect()
      pan?.disconnect()
    }
    source.start(this.ctx.currentTime + delay, from, long)
  }

  private voice(): Voice {
    const pan = this.ctx.createStereoPanner()
    const level = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    level.gain.value = 0
    filter.connect(level).connect(pan).connect(this.world)
    return { filter, level, pan, far: -1, closing: 0, blocked: false, check: 0, loops: {} }
  }

  private drop(voice: Voice) {
    this.aim(voice.level.gain, 0, 0.06)
    for (const loop of Object.values(voice.loops)) this.stop(loop)
    setTimeout(() => voice.pan.disconnect(), 600)
  }

  private cast(x: number, y: number, z: number, long: number) {
    this.ray.origin = this.eye
    this.ray.dir.x = x
    this.ray.dir.y = y
    this.ray.dir.z = z
    return this.physics.castRay(this.ray, long, true, RAPIER.QueryFilterFlags.ONLY_FIXED)?.timeOfImpact ?? long
  }

  private place(voice: Voice, at: THREE.Vector3, dt: number, size: number, limit: number) {
    const [x, y, z] = [at.x - this.eye.x, at.y + 1.6 - this.eye.y, at.z - this.eye.z]
    const far = Math.max(0.5, Math.hypot(x, y, z))
    const moved = voice.far < 0 || Math.abs(far - voice.far) > 4 ? 0 : clamp((far - voice.far) / Math.max(0.008, dt), -30, 30)
    voice.closing += (moved - voice.closing) * Math.min(1, dt * 5)
    voice.far = far
    voice.check -= dt
    if (voice.check <= 0) {
      voice.check = 0.3
      voice.blocked = this.cast(x / far, y / far, z / far, far) < far - 3
    }
    this.aim(voice.level.gain, (Math.min(1, size / far) * clamp((limit - far) / 12, 0, 1)) * (voice.blocked ? 0.4 : 1), 0.1)
    this.aim(voice.filter.frequency, Math.min(voice.blocked ? 1000 : 19000, 19000 * Math.min(1, 6 / far) ** 0.65), 0.1)
    this.aim(voice.pan.pan, ((x * this.right.x + z * this.right.z) / Math.max(3, far)) * 0.85)
    return 343 / (343 + voice.closing)
  }

  private crunch(name: string, level: number, rate: number, cut: number, side: number, count: number, slot: number) {
    let k = Math.floor(Math.random() * (count - 1))
    if (k >= this.before % count) k++
    this.before = k
    this.shot(name, this.steps, level, rate, k * slot, slot - 0.02, cut, side)
  }

  foot(pace: number, cleared: boolean, left: boolean) {
    const run = clamp((pace - 1.4) / 3, 0, 1)
    const side = left ? -0.12 : 0.12
    if (this.indoors) this.crunch('tile', 0.28 + run * 0.14, 0.94 + run * 0.1, 6000, side, 8, 0.4)
    else if (this.aboard) this.crunch('tile', 0.28 + run * 0.14, 0.74, 2200, side, 8, 0.4)
    else if (cleared) this.crunch('asphalt', 0.28 + run * 0.14, 0.96 + run * 0.1, 8000 + run * 6000, side, 8, 0.5)
    else this.crunch('snow', 0.28 + run * 0.14, 0.96 + run * 0.08, 9000 + run * 6000, side, 16, 0.64)
  }

  update(dt: number, camera: THREE.Camera, car: Car | null, gas: number, traffic: { car: Car }[], trolleys: Trolley[], bus: Trolley | null, sledge: Sledge) {
    const now = this.ctx.currentTime
    this.clock += dt
    this.aboard = bus
    this.eye.copy(camera.position)
    this.right.setFromMatrixColumn(camera.matrixWorld, 0)
    this.road = traffic
    this.aim(this.master.gain, this.muted ? 0 : 0.85, 0.03)

    const open = bus ? bus.open : 0
    this.aim(this.muffle.frequency, this.indoors ? 450 : bus ? 650 + open * open * 9000 : car ? 3800 : 20000, 0.15)
    this.aim(this.world.gain, this.indoors ? 0.14 : bus ? 0.32 + open * 0.5 : car ? 0.65 : 1, 0.15)
    this.aim(this.ambience.gain, car ? 1 - this.load * 0.45 : bus ? 0.7 : 1, 0.3)

    this.probe -= dt
    if (this.probe <= 0 && !this.indoors) {
      this.probe = 0.07
      const i = (this.street = (this.street + 1) % 8)
      this.reach[i] = this.cast(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4), 40)
    }
    let walls = 0
    for (const far of this.reach) if (far < 35) walls += 1 / 5
    walls = Math.min(1, walls)
    const boxed = this.indoors || !!bus || !!car
    this.aim(this.rooms[0].gain, boxed ? 0 : 0.12 * (1 - walls), 0.3)
    this.aim(this.rooms[1].gain, this.indoors ? 0 : bus || car ? open * walls * 0.15 : 0.3 * walls, 0.3)
    this.aim(this.rooms[2].gain, this.indoors ? 0.4 : boxed ? 0.18 : 0, 0.3)

    if (!this.city && this.clips.city) this.city = this.loop('city', this.ambience)
    if (this.city) this.aim(this.city.gain.gain, 0.22, 1)
    let post = 49
    let lean = 0
    for (const p of posts) {
      const gap = (p.x - this.eye.x) ** 2 + (p.z - this.eye.z) ** 2
      if (gap < post) [post, lean] = [gap, (p.x - this.eye.x) * this.right.x + (p.z - this.eye.z) * this.right.z]
    }
    this.aim(this.lamp.gain, this.indoors ? 0 : 0.012 * (1 - Math.sqrt(post) / 7), 0.2)
    this.aim(this.side.pan, clamp(lean / 5, -0.8, 0.8), 0.2)
    this.event -= dt
    if (this.event < 0) {
      this.event = 7 + Math.random() * 14
      const side = Math.random() * 1.6 - 0.8
      if (Math.random() < 0.5) this.shot('gust', this.ambience, 0.18 + Math.random() * 0.2, 0.85 + Math.random() * 0.3, 0, 9, 2500, side)
      else if (this.clips.tyres) {
        const far = this.loop('tyres', this.ambience, PAD, LOOPS.tyres, Math.random() * 4, 0.7)
        far.gain.gain.setValueCurveAtTime(new Float32Array([0, 0.02, 0.05, 0.09, 0.07, 0.04, 0.015, 0]), now, 7)
        far.source.onended = () => far.gain.disconnect()
        far.source.stop(now + 7.1)
      }
    }

    this.engine(dt, car, gas)
    this.traffic(dt, traffic)
    this.lines(dt, trolleys, bus)
    this.ride(dt, bus)
    const glide = this.indoors ? 0 : Math.min(1, (sledge.on ? Math.abs(sledge.speed) : sledge.towed ? 1.2 : 0) / 9)
    this.aim(this.hiss.frequency, 700 + glide * 2100, 0.1)
    this.aim(this.runners.gain, sledge.air ? 0 : glide * 0.2 + glide * Math.abs(sledge.steer) * 0.12, 0.05)
    this.aim(this.wind.frequency, 180 + glide * 420, 0.2)
    this.aim(this.rush.gain, sledge.on ? glide * glide * 0.22 : 0, 0.2)

    this.aim(this.radio.gain, car && this.station ? STATIONS[this.station - 1].gain * 0.9 : 0, 0.1)
    if (car && this.station) this.play()
  }

  private engine(dt: number, car: Car | null, gas: number) {
    const v = Math.abs(car?.speed ?? 0)
    if (car && !this.running) {
      this.shot('start', this.cabin, 0.5)
      this.wake = 1.1
      this.ratio = 0
      this.rpm = 900
    }
    if (!car && this.running) for (const [key, { source, gain }] of Object.entries(this.revs)) {
      const now = this.ctx.currentTime
      source.playbackRate.setTargetAtTime(source.playbackRate.value * 0.55, now, 0.2)
      gain.gain.setTargetAtTime(0, now + 0.15, 0.12)
      source.onended = () => gain.disconnect()
      source.stop(now + 0.75)
      delete this.revs[key]
    }
    this.running = !!car
    this.wake = Math.max(0, this.wake - dt)
    this.shift = Math.max(0, this.shift - dt)
    const tops = [9.5, 17, 26, 37, 54]
    const slip = car?.slip ?? 0
    const spin = car?.whirl ?? 0
    const wanted = (4300 * (v + spin)) / tops[this.ratio]
    if (!this.shift && slip < 2.5) {
      if (wanted > (gas ? 3500 : 2500) && this.ratio < 4) [this.ratio, this.shift] = [this.ratio + 1, 0.28]
      else if (this.ratio && wanted < (gas ? 1700 : 1250)) [this.ratio, this.shift] = [this.ratio - 1, 0.18]
    }
    const pull = this.shift || this.wake ? 0 : Math.abs(gas)
    this.load += (pull - this.load) * Math.min(1, dt * 7)
    const target = Math.min(4700, Math.max(850 + Math.sin(this.clock * 3.1) * 14 + Math.sin(this.clock * 7.7) * 9, wanted, this.ratio === 0 && gas ? 1500 : 0))
    this.rpm += (target - this.rpm) * Math.min(1, dt * (target > this.rpm ? 6 : 4))
    this.crank += (dt * this.rpm) / 120

    let low = 0
    while (low < REVS.length - 2 && this.rpm > REVS[low + 1].rpm) low++
    const blend = clamp((Math.log(this.rpm / REVS[low].rpm) / Math.log(REVS[low + 1].rpm / REVS[low].rpm) - 0.4) * 5, 0, 1)
    REVS.forEach((rev, i) => {
      const weight = !car ? 0 : i === low ? Math.cos((blend * Math.PI) / 2) : i === low + 1 ? Math.sin((blend * Math.PI) / 2) : 0
      for (const [name, to] of [['engine', this.intake], ['exhaust', this.pipe]] as const) {
        const key = name + i
        if (weight > 0.001 && !this.revs[key] && this.clips[name]) this.revs[key] = this.loop(name, to, rev.at, rev.long, (this.crank % rev.cycles) * (120 / rev.rpm), this.rpm / rev.rpm)
        const loop = this.revs[key]
        if (!loop) continue
        this.aim(loop.source.playbackRate, this.rpm / rev.rpm, 0.03)
        this.aim(loop.gain.gain, weight, 0.03)
        if (weight <= 0.001 && (!car || (i !== low && i !== low + 1))) {
          this.stop(loop)
          delete this.revs[key]
        }
      }
    })
    const on = car && !this.wake ? 1 : 0
    this.aim(this.intake.frequency, 700 + this.rpm * 0.35 + this.load * (1500 + this.rpm * 0.9), 0.05)
    this.aim(this.pipe.frequency, 500 + this.load * 900 + this.rpm * 0.08, 0.05)
    this.aim(this.motor.gain, on * (0.115 + this.load * 0.215 + Math.min(0.085, this.rpm * 0.000022)), this.wake ? 0.02 : car ? 0.1 : 0.35)
    this.aim(this.muffler.gain, on * (0.215 + this.load * 0.25 + (this.load < 0.2 && this.rpm > 1800 ? 0.085 * Math.random() : 0)), this.wake ? 0.02 : car ? 0.07 : 0.35)

    const slide = car ? clamp((slip - 0.8) * 0.16 + spin * 0.06, 0, 1) : 0
    if (car && !this.wheels.roll && this.clips.tyres) this.wheels = { roll: this.loop('tyres', this.own), skid: this.loop('tyres', this.own) }
    const { roll, skid } = this.wheels
    if (!car && roll) {
      this.stop(roll)
      this.stop(skid)
      this.wheels = {}
    } else if (roll) {
      this.aim(roll.gain.gain, Math.min(0.5, v * 0.02))
      this.aim(roll.source.playbackRate, 0.75 + v * 0.022)
      this.aim(skid.gain.gain, slide * 0.6 * (0.75 + Math.random() * 0.5), 0.05)
      this.aim(skid.source.playbackRate, 1.5 + slide * 0.4)
    }
    this.grit -= dt * (slide * 9 + Math.min(3, v * 0.45))
    if (this.grit < 0) {
      this.grit = 0.6 + Math.random() * 0.8
      if (car && v > 0.4) this.crunch('snow', 0.06 + slide * 0.3, 0.72 + slide * 0.2, 2600 + slide * 3000, Math.random() * 0.6 - 0.3, 16, 0.64)
    }
  }

  private traffic(dt: number, traffic: { car: Car }[]) {
    const near = this.indoors || !this.clips.engine || !this.clips.tyres ? [] : traffic.map(({ car }) => ({ car, far: car.group.position.distanceTo(this.eye) })).filter(({ car, far }) => far < (this.cars.has(car) ? 62 : 55)).sort((a, b) => a.far - b.far).slice(0, this.aboard ? 2 : 3)
    for (const [car, voice] of this.cars) if (!near.some((n) => n.car === car)) {
      this.drop(voice)
      this.cars.delete(car)
    }
    for (const { car } of near) {
      let voice = this.cars.get(car)
      if (!voice) {
        voice = this.voice()
        voice.loops = { tyres: this.loop('tyres', voice.filter) }
        this.cars.set(car, voice)
      }
      const doppler = this.place(voice, car.group.position, dt, 6, 62)
      const v = Math.abs(car.speed)
      if (!voice.loops.motor && voice.far < 30) voice.loops.motor = this.loop('engine', voice.filter, REVS[1].at, REVS[1].long)
      const { motor, tyres } = voice.loops
      if (motor && voice.far > 36) {
        this.stop(motor)
        delete voice.loops.motor
      } else if (motor) {
        this.aim(motor.source.playbackRate, doppler * (0.8 + v * 0.035))
        this.aim(motor.gain.gain, 0.22 + Math.min(0.2, v * 0.02))
      }
      this.aim(tyres.source.playbackRate, doppler * (0.8 + v * 0.02))
      this.aim(tyres.gain.gain, Math.min(0.7, v * 0.05))
    }
  }

  private lines(dt: number, trolleys: Trolley[], bus: Trolley | null) {
    const ready = !this.indoors && this.clips.whine && this.clips.howl && this.clips.tyres && this.clips.compressor
    const near = ready ? trolleys.filter((t) => t !== bus && t.group.position.distanceTo(this.eye) < (this.buses.has(t) ? 82 : 75)).sort((a, b) => a.group.position.distanceToSquared(this.eye) - b.group.position.distanceToSquared(this.eye)).slice(0, bus ? 1 : 2) : []
    for (const [t, voice] of this.buses) if (!near.includes(t)) {
      this.drop(voice)
      this.buses.delete(t)
    }
    for (const t of near) {
      let voice = this.buses.get(t)
      if (!voice) {
        voice = this.voice()
        this.buses.set(t, voice)
      }
      const doppler = this.place(voice, t.group.position, dt, 7, 82)
      if (!voice.loops.tyres && voice.far < 36) voice.loops.tyres = this.loop('tyres', voice.filter)
      const { tyres, pump } = voice.loops
      const drive = Math.min(1, t.pace / 1.2) * (0.45 + 0.55 * Math.min(1, Math.abs(t.push) / 1.1))
      const hertz = 160 + t.pace * 40
      const high = clamp((hertz - 280) / 28, 0, 1)
      for (const [name, base, weight] of [['whine', 220, 1 - high], ['howl', 400, high]] as const) {
        if (weight > 0 && !voice.loops[name]) voice.loops[name] = this.loop(name, voice.filter, PAD, LOOPS[name], Math.random() * LOOPS[name], hertz / base)
        const loop = voice.loops[name]
        if (!loop) continue
        this.aim(loop.source.playbackRate, (doppler * hertz) / base, 0.06)
        this.aim(loop.gain.gain, drive * weight * 0.85)
        if (!weight) {
          this.stop(loop)
          delete voice.loops[name]
        }
      }
      if (tyres && voice.far > 42) {
        this.stop(tyres)
        delete voice.loops.tyres
      } else if (tyres) {
        this.aim(tyres.source.playbackRate, doppler * (0.7 + t.pace * 0.025))
        this.aim(tyres.gain.gain, Math.min(0.85, t.pace * 0.09))
      }
      const pumping = voice.far < 30 && (this.clock + trolleys.indexOf(t) * 13) % 37 < 9
      if (pumping && !pump) voice.loops.pump = this.loop('compressor', voice.filter)
      if (pumping && pump) this.aim(pump.gain.gain, 0.55, 0.3)
      if (!pumping && pump) {
        this.stop(pump)
        delete voice.loops.pump
      }
    }
    for (const t of trolleys) {
      const was = this.seen.get(t)
      if (!was) {
        this.seen.set(t, { open: t.open, pace: t.pace, spark: false })
        continue
      }
      const voice = this.buses.get(t)
      if (t === bus || voice) {
        const to = t === bus ? this.steps : this.world
        const level = voice ? voice.level.gain.value : 0.45
        const side = voice ? voice.pan.pan.value : -0.25
        const cut = voice ? voice.filter.frequency.value : 14000
        if (was.open <= 0.02 && t.open > 0.02) this.shot('open', to, level * 0.8, 1, 0, 9, cut, side)
        if (was.open >= 0.98 && t.open < 0.98) this.shot('close', to, level * 0.8, 1, 0, 9, cut, side)
        if (was.pace > 0.15 && t.pace <= 0.15) this.shot('air', to, level * 0.6, 1, 0, 1.3, cut, side)
        if (was.pace <= 0.02 && t.pace > 0.02) this.shot('air', to, level * 0.35, 1.1, 1.4, 1.1, cut, side)
        for (const step of [0.02, 1.4, 3, 4.6, 6.4]) if (was.pace <= step && t.pace > step) this.shot('contactor', to, level * (t === bus ? 0.25 : 0.5), 0.85 + step * 0.04, 0, 9, t === bus ? 1800 : cut, side)
        if (!was.spark && t.spark.visible) this.shot('spark', this.world, t === bus ? 0.5 : level * 0.8, 1, 0, 9, t === bus ? 9000 : cut, side)
      }
      was.open = t.open
      was.pace = t.pace
      was.spark = t.spark.visible
    }
  }

  private ride(dt: number, bus: Trolley | null) {
    if (bus && !this.saloon.idle && this.clips.idle && this.clips.cruise && this.clips.whine && this.clips.howl) this.saloon = { idle: this.loop('idle', this.cabin), cruise: this.loop('cruise', this.cabin) }
    const { idle, cruise, pump } = this.saloon
    if (!idle) return
    if (!bus) {
      for (const loop of Object.values(this.saloon)) this.stop(loop)
      this.saloon = {}
      return
    }
    const k = Math.min(1, bus.pace / 6)
    this.aim(idle.gain.gain, 0.2 * Math.cos((k * Math.PI) / 2), 0.2)
    this.aim(cruise.gain.gain, 0.27 * Math.sin((k * Math.PI) / 2), 0.2)
    this.aim(cruise.source.playbackRate, 0.86 + bus.pace * 0.022, 0.2)
    const hertz = 160 + bus.pace * 40
    const high = clamp((hertz - 280) / 28, 0, 1)
    const drive = Math.min(1, bus.pace / 1.2) * (0.2 + 0.4 * Math.min(1, Math.abs(bus.push) / 1.1))
    for (const [name, base, weight] of [['whine', 220, 1 - high], ['howl', 400, high]] as const) {
      if (weight > 0 && !this.saloon[name]) this.saloon[name] = this.loop(name, this.floor, PAD, LOOPS[name], Math.random() * LOOPS[name], hertz / base)
      const loop = this.saloon[name]
      if (!loop) continue
      this.aim(loop.source.playbackRate, hertz / base, 0.06)
      this.aim(loop.gain.gain, drive * weight, 0.1)
      if (!weight) {
        this.stop(loop)
        delete this.saloon[name]
      }
    }
    const pumping = bus.pace < 0.3 && this.clock % 37 < 14
    if (pumping && !pump && this.clips.compressor) this.saloon.pump = this.loop('compressor', this.cabin)
    if (pumping && pump) this.aim(pump.gain.gain, 0.25, 0.4)
    if (!pumping && pump) {
      this.stop(pump)
      delete this.saloon.pump
    }
    this.rattle -= dt * bus.pace * 0.22
    if (this.rattle < 0) {
      this.rattle = 0.3 + Math.random()
      this.shot('rattle', this.steps, 0.08 + Math.random() * 0.16, 0.85 + Math.random() * 0.3, Math.floor(Math.random() * 4) * 0.5, 0.45, 9000, Math.random() * 1.2 - 0.6)
    }
  }

  tune() {
    this.station = (this.station + 1) % (STATIONS.length + 1)
    this.pulse = 0
    return STATIONS[this.station - 1]?.name ?? 'Радио выключено'
  }

  private note(midi: number, at: number, long: number, type: OscillatorType, level: number, cut: number) {
    const o = this.ctx.createOscillator()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    o.type = type
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12)
    o.detune.value = (Math.random() - 0.5) * 9
    f.type = 'lowpass'
    f.frequency.setValueAtTime(cut, at)
    f.frequency.exponentialRampToValueAtTime(cut * 0.35, at + long)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0008, at + long)
    o.connect(f).connect(g).connect(this.radio)
    o.start(at)
    o.stop(at + long + 0.02)
  }

  private hit(at: number, frequency: number, long: number, level: number) {
    const s = this.ctx.createBufferSource()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    s.buffer = this.noise
    f.type = 'highpass'
    f.frequency.value = frequency
    g.gain.setValueAtTime(level, at)
    g.gain.exponentialRampToValueAtTime(0.0008, at + long)
    s.connect(f).connect(g).connect(this.radio)
    s.start(at, Math.random() * 1.6, long + 0.02)
  }

  private play() {
    const { beat, bar, chords, lead } = STATIONS[this.station - 1]
    const now = this.ctx.currentTime
    if (this.next < now) this.next = now + 0.05
    while (this.next < now + 0.25) {
      const at = this.next
      const k = this.pulse % bar
      const round = Math.floor(this.pulse / bar)
      const [root, ...chord] = chords[round % chords.length]
      const tune = lead[this.pulse % lead.length]
      if (bar === 16) {
        if (k % 4 === 0) {
          this.note(26, at, 0.16, 'sine', 0.55, 900)
          this.note(38, at, 0.05, 'triangle', 0.35, 1400)
        }
        if (k % 8 === 4) this.hit(at, 1300, 0.17, 0.2)
        if (k % 2) this.hit(at, 7000, 0.035, 0.07)
        if (k % 2 === 0) this.note(root - (k % 4 ? 0 : 12), at, beat * 1.8, 'sawtooth', 0.2, 620)
        this.note(chord[k % 3] + (k % 8 > 4 ? 24 : 12), at, 0.2, 'square', 0.045, 2600)
        if (k === 0) for (const n of chord) this.note(n, at, beat * 15.5, 'sawtooth', 0.04, 1100)
        if (tune && round % 8 > 3) this.note(tune, at, 0.5, 'sawtooth', 0.075, 3000)
      } else {
        if (k === 0 || k === 6) this.note(root, at, 0.9, 'triangle', 0.24, 900)
        if (k % 6 === 2 || k % 6 === 4) for (const n of chord) this.note(n, at, 0.4, 'triangle', 0.055, 1500)
        if (tune) {
          this.note(tune, at, 1.2, 'sine', 0.13, 5000)
          this.note(tune + 12, at, 0.6, 'sine', 0.035, 6000)
        }
        if (k % 6 === 0) this.hit(at, 9000, 0.12, 0.03)
      }
      this.next += beat
      this.pulse++
    }
  }

  door(car = false) {
    this.shot('door', car ? this.cabin : this.steps, car ? 0.7 : 0.45, car ? 1 : 0.86, 0, 9, car ? 9000 : 2500)
  }
}
