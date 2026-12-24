const STATIONS = [
  { name: 'Радио «Химмаш» 96,6: ночной синтвейв', beat: 0.142, bar: 16, gain: 0.5, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62], [45, 57, 60, 64], [41, 57, 60, 65], [50, 57, 62, 65], [40, 56, 59, 64]], lead: [76, 0, 0, 74, 72, 0, 69, 0, 0, 72, 0, 74, 76, 0, 79, 0, 77, 0, 0, 76, 72, 0, 69, 0, 0, 72, 0, 76, 74, 0, 0, 0] },
  { name: 'Ёлка FM: вальс для снегопада', beat: 0.2, bar: 12, gain: 0.42, chords: [[50, 57, 62, 65], [43, 58, 62, 67], [45, 57, 61, 64], [50, 57, 62, 65], [46, 58, 62, 65], [43, 58, 62, 67], [45, 57, 61, 67], [38, 57, 62, 65]], lead: [81, 0, 0, 0, 77, 0, 74, 0, 76, 0, 77, 0, 79, 0, 0, 0, 74, 0, 70, 0, 72, 0, 74, 0] },
]

export class Sound {
  private ctx = new AudioContext()
  private radio = this.ctx.createGain()
  private pulse = 0
  private next = 0
  station = 0
  private master = this.ctx.createGain()
  private engine = this.ctx.createGain()
  private tone = this.ctx.createBiquadFilter()
  private motor: AudioBufferSourceNode | null = null
  private body: AudioBufferSourceNode | null = null
  private boost = this.ctx.createGain()
  private passing = this.ctx.createGain()
  private hum = this.ctx.createBiquadFilter()
  private other: AudioBufferSourceNode | null = null
  private clips: Record<string, AudioBuffer> = {}
  private tyres = this.ctx.createGain()
  private scrape = this.ctx.createGain()
  private rpm = 850
  private gear = 0
  private shift = 0
  private wake = 0
  private load = 0
  private running = false
  private grit = 0
  private whine = this.ctx.createGain()
  private coils: OscillatorNode[] = []
  private before = 0
  private noise: AudioBuffer
  private wind = this.ctx.createGain()
  muted = false
  indoors = false

  constructor() {
    this.master.gain.value = 0.55
    this.master.connect(this.ctx.destination)
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 17, this.ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    addEventListener('boom', (e) => this.boom((e as CustomEvent<number>).detail))
    addEventListener('horn', (e) => this.horn((e as CustomEvent<number>).detail))
    addEventListener('doors', (e) => this.doors((e as CustomEvent<number>).detail))
    this.radio.gain.value = 0
    const speaker = this.ctx.createBiquadFilter()
    speaker.type = 'lowpass'
    speaker.frequency.value = 6200
    this.radio.connect(speaker).connect(this.master)
    this.engine.gain.value = this.passing.gain.value = 0
    this.tone.type = this.hum.type = 'lowpass'
    this.tone.Q.value = 0.4
    this.hum.frequency.value = 700
    this.tone.connect(this.engine).connect(this.master)
    this.boost.gain.value = 0.5
    this.boost.connect(this.engine)
    this.hum.connect(this.passing).connect(this.master)
    const muffle = this.ctx.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = 900
    this.whine.gain.value = 0
    muffle.connect(this.whine).connect(this.master)
    for (const level of [0.5, 0.22, 0.12]) {
      const coil = this.ctx.createOscillator()
      const part = this.ctx.createGain()
      part.gain.value = level
      coil.type = 'sine'
      coil.connect(part).connect(muffle)
      coil.start()
      this.coils.push(coil)
    }
    for (const name of ['motor', 'body', 'start', 'door', 'steps']) fetch(`${import.meta.env.BASE_URL}sound/${name}.wav`).then((r) => r.arrayBuffer()).then((data) => this.ctx.decodeAudioData(data)).then((clip) => {
      this.clips[name] = clip
      if (name === 'motor') {
        this.motor = this.loop(clip, this.tone)
        this.other = this.loop(clip, this.hum)
      }
      if (name === 'body') this.body = this.loop(clip, this.boost)
    }).catch(console.warn)
    for (const [gain, frequency, q] of [[this.tyres, 620, 0.35], [this.scrape, 1150, 0.5], [this.wind, 260, 0.3]] as const) {
      const source = this.ctx.createBufferSource()
      const filter = this.ctx.createBiquadFilter()
      source.buffer = this.noise
      source.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = frequency
      filter.Q.value = q
      gain.gain.value = gain === this.wind ? 0.045 : 0
      source.connect(filter).connect(gain).connect(this.master)
      source.start()
    }
  }

  private loop(clip: AudioBuffer, to: AudioNode) {
    const source = this.ctx.createBufferSource()
    source.buffer = clip
    source.loop = true
    source.connect(to)
    source.start(0, Math.random() * clip.duration)
    return source
  }

  private clip(name: string, level: number, rate = 1, from = 0, long = 9, cut = 16000, side = 0) {
    if (!this.clips[name]) return
    const s = this.ctx.createBufferSource()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    const pan = this.ctx.createStereoPanner()
    s.buffer = this.clips[name]
    s.playbackRate.value = rate
    f.type = 'lowpass'
    f.frequency.value = cut
    g.gain.value = level
    pan.pan.value = side
    s.connect(f).connect(g).connect(pan).connect(this.master)
    s.start(0, from, long)
  }

  private crunch(level: number, rate: number, cut: number, side = 0, long = 0.62) {
    let k = Math.floor(Math.random() * 15)
    if (k >= this.before) k++
    this.before = k
    this.clip('steps', level * (0.8 + Math.random() * 0.4), rate * (0.93 + Math.random() * 0.14), k * 0.64, long, cut, side)
  }

  foot(pace: number, cleared: boolean, left: boolean) {
    const run = Math.min(1, Math.max(0, (pace - 1.4) / 3))
    if (this.indoors) this.crunch(0.5 + run * 0.4, 0.8, 330, left ? -0.1 : 0.1, 0.16)
    else this.crunch((cleared ? 0.34 : 0.55) + run * 0.5, (cleared ? 1.12 : 0.96) + run * 0.08, cleared ? 5200 : 9000 + run * 4000, left ? -0.12 : 0.12)
  }

  update(dt: number, driving: boolean, speed: number, gas: number, slip: number, spin: number, passer: { far: number; speed: number }, electric: { far: number; speed: number }) {
    const now = this.ctx.currentTime
    const v = Math.abs(speed)
    if (driving && !this.running) {
      this.clip('start', 0.9)
      this.wake = 0.95
      this.gear = 0
      this.rpm = 700
    }
    this.running = driving
    this.wake = Math.max(0, this.wake - dt)
    this.shift = Math.max(0, this.shift - dt)
    const tops = [9.5, 17, 26, 37, 54]
    const wheel = v + spin
    const wanted = (4300 * wheel) / tops[this.gear]
    if (!this.shift && slip < 2.5) {
      if (wanted > (gas ? 3500 : 2500) && this.gear < 4) [this.gear, this.shift] = [this.gear + 1, 0.28]
      else if (this.gear && wanted < (gas ? 1700 : 1250)) [this.gear, this.shift] = [this.gear - 1, 0.18]
    }
    const pull = this.shift || this.wake ? 0 : Math.abs(gas)
    this.load += (pull - this.load) * Math.min(1, dt * 7)
    const target = Math.min(4700, Math.max(850 + Math.sin(now * 3.1) * 14 + Math.sin(now * 7.7) * 9, wanted, this.gear === 0 && gas ? 1500 : 0))
    this.rpm += (target - this.rpm) * Math.min(1, dt * (target > this.rpm ? 6 : 4))
    const rate = this.rpm / 2050
    this.motor?.playbackRate.setTargetAtTime(rate, now, 0.03)
    this.body?.playbackRate.setTargetAtTime(rate * 1.58, now, 0.03)
    this.tone.frequency.setTargetAtTime(420 + this.rpm * 0.22 + this.load * (700 + this.rpm * 0.45), now, 0.05)
    this.boost.gain.setTargetAtTime(0.22 + this.load * 0.4, now, 0.06)
    this.engine.gain.setTargetAtTime(driving && !this.wake ? 0.3 + this.load * 0.32 + Math.min(0.14, this.rpm * 0.00003) : 0, now, this.wake ? 0.02 : 0.12)
    this.other?.playbackRate.setTargetAtTime(0.55 + ((passer.speed % 7) / 7) * 0.45 + passer.speed * 0.02, now, 0.12)
    this.passing.gain.setTargetAtTime(this.indoors ? 0 : (0.34 * Math.min(1, 0.45 + passer.speed * 0.06)) / (1 + (passer.far / 7) ** 2), now, 0.12)
    this.radio.gain.setTargetAtTime(driving && this.station ? STATIONS[this.station - 1].gain : 0, now, 0.1)
    if (driving && this.station) this.play()
    const hiss = this.indoors ? 0 : (0.05 * Math.min(1, passer.speed / 12)) / (1 + (passer.far / 9) ** 2) + (0.12 * Math.min(1, electric.speed / 9)) / (1 + (electric.far / 11) ** 2)
    this.coils.forEach((coil, i) => coil.frequency.setTargetAtTime(48 + electric.speed * [21, 42.4, 63.9][i] + Math.sin(now * (5 + i)) * 2, now, 0.1))
    this.whine.gain.setTargetAtTime(this.indoors ? 0 : (0.09 * Math.min(1, 0.12 + electric.speed / 6)) / (1 + (electric.far / 10) ** 2), now, 0.15)
    this.tyres.gain.setTargetAtTime(hiss + (driving ? Math.min(0.17, v * 0.0062) : 0), now, 0.08)
    const slide = driving ? Math.min(1, Math.max(0, slip - 0.8) * 0.16 + spin * 0.06) : 0
    this.scrape.gain.setTargetAtTime(slide * 0.15 * (0.75 + Math.random() * 0.5), now, 0.05)
    this.grit -= dt * (slide * 9 + (driving ? Math.min(3, v * 0.45) : 0))
    if (this.grit < 0) {
      this.grit = 0.6 + Math.random() * 0.8
      if (driving && v > 0.4) this.crunch(0.1 + slide * 0.5, 0.72 + slide * 0.2, 2600 + slide * 3000, Math.random() * 0.6 - 0.3)
    }
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, now, 0.05)
    this.wind.gain.setTargetAtTime(this.indoors ? 0.006 : 0.045, now, 0.2)
  }

  private doors(far: number) {
    if (this.indoors || far > 60) return
    const now = this.ctx.currentTime
    const level = 0.3 / (1 + (far / 9) ** 2)
    const s = this.ctx.createBufferSource()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    s.buffer = this.noise
    f.type = 'bandpass'
    f.frequency.setValueAtTime(4200, now)
    f.frequency.exponentialRampToValueAtTime(1700, now + 0.8)
    f.Q.value = 0.5
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(level, now + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.9)
    s.connect(f).connect(g).connect(this.master)
    s.start(now, Math.random() * 10, 1)
    setTimeout(() => this.clip('door', level * 1.6, 0.7), 750)
  }

  private boom(far: number) {
    const now = this.ctx.currentTime + far / 340
    const s = this.ctx.createBufferSource()
    const f = this.ctx.createBiquadFilter()
    const g = this.ctx.createGain()
    s.buffer = this.noise
    f.type = 'lowpass'
    f.frequency.setValueAtTime(900, now)
    f.frequency.exponentialRampToValueAtTime(70, now + 0.9)
    g.gain.setValueAtTime(0, this.ctx.currentTime)
    g.gain.setValueAtTime(Math.min(0.9, 70 / (far + 20)), now)
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.3)
    s.connect(f).connect(g).connect(this.master)
    s.start(now, Math.random() * 15, 1.4)
  }

  private horn(far: number) {
    if (far > 60 || this.indoors) return
    const now = this.ctx.currentTime
    for (const pitch of [392, 494]) for (const start of [0, 0.32]) {
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.type = 'sawtooth'
      o.frequency.value = pitch
      g.gain.setValueAtTime(0, now + start)
      g.gain.linearRampToValueAtTime(0.05 / (1 + far / 14), now + start + 0.02)
      g.gain.linearRampToValueAtTime(0, now + start + (start ? 0.5 : 0.2))
      o.connect(g).connect(this.master)
      o.start(now + start)
      o.stop(now + start + 0.6)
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
    s.start(at, Math.random() * 15, long + 0.02)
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
    this.clip('door', car ? 1 : 0.7, car ? 1 : 0.86, 0, 9, car ? 9000 : 1500)
  }
}
