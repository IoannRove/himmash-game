import * as THREE from 'three'
import { Person } from '../person'
import { actions, say } from '../actions'
import { grain, Kit, picture, print, rng, soil, type Ink, type Rect, type XYZ } from './kit'

export const act = (kit: Kit, at: XYZ, reach: number, label: string, run: () => void, ready?: () => boolean) => {
  const action = { at: kit.spot(...at), reach, label, run, ready }
  actions.push(action)
  kit.acts.push(action)
  return action
}
export const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
export const chat = (lines: string[], seconds = 6) => {
  let k = 0
  return () => say(lines[k++ % lines.length], seconds)
}

const base = (g: Ink, w: number, h: number, color: string) => {
  g.fillStyle = color
  g.fillRect(0, 0, w, h)
}

export const plaster = (color: string, dirt = 0.4, size = 512) => picture(size, size, (g, w, h) => {
  base(g, w, h, color)
  soil(g, w, h, '60,48,34', dirt * 0.22, 2, 0.02, 0.4)
  soil(g, w, h, '255,252,240', 0.22, 1, 0.02, 0.35)
  soil(g, w, h, '40,32,24', dirt * 0.12, 0.5, 0.08, 0.3)
  grain(g, w, h, 0.05)
})

export function wood(color: string, dark: string, { size = 512, knots = 4, planks = 0, contrast = 1 } = {}) {
  return picture(size, size, (g, w, h) => {
    const roll = rng(size + knots * 7 + planks + color.length * 31 + parseInt(color.slice(1), 16) % 997)
    base(g, w, h, color)
    const field = (x0: number, x1: number, shade: number) => {
      g.save()
      g.beginPath()
      g.rect(x0, 0, x1 - x0, h)
      g.clip()
      g.fillStyle = `rgba(${shade > 0 ? '255,235,205' : '20,8,0'},${Math.abs(shade)})`
      g.fillRect(x0, 0, x1 - x0, h)
      const wave = roll() * 50
      g.strokeStyle = dark
      for (let i = 0, x = x0 - 30; x < x1 + 30; i++, x += 1.5 + roll() * 5) {
        g.globalAlpha = (0.06 + roll() * 0.28) * contrast
        g.lineWidth = 0.5 + roll() * 2.2
        g.beginPath()
        for (let y = 0; y <= h; y += h / 16) {
          const bend = Math.sin((y / h) * 6.283 + wave) * 7 + Math.sin((y / h) * 12.566 + i * 0.05 + wave) * 4
          y ? g.lineTo(x + bend, y) : g.moveTo(x + bend, y)
        }
        g.stroke()
      }
      g.restore()
    }
    if (planks) for (let k = 0; k < planks; k++) {
      field((k * w) / planks, ((k + 1) * w) / planks, (roll() - 0.5) * 0.22)
      g.fillStyle = 'rgba(15,6,0,.55)'
      g.fillRect((k * w) / planks, 0, 2, h)
      const y = roll() * h
      g.fillRect((k * w) / planks, y, w / planks, 2)
    } else field(0, w, 0)
    for (let k = 0; k < knots; k++) {
      const [x, y, r] = [roll() * w, roll() * h, 4 + roll() * 9]
      g.strokeStyle = dark
      for (let i = 0; i < 6; i++) {
        g.globalAlpha = 0.22 * contrast
        g.beginPath()
        g.ellipse(x, y, r * (0.3 + i * 0.3), r * (0.6 + i * 0.7), 0, 0, 7)
        g.stroke()
      }
    }
    g.globalAlpha = 1
    grain(g, w, h, 0.04)
  })
}

export const parquet = () => picture(1024, 1024, (g, w, h) => {
  const roll = rng(91)
  base(g, w, h, '#3a2010')
  const [long, wide] = [w / 4, w / 16]
  const plank = (x: number, y: number, a: number, b: number, along: boolean) => {
    const tone = roll()
    g.fillStyle = `rgb(${142 + tone * 46},${88 + tone * 34},${44 + tone * 20})`
    g.fillRect(x + 1, y + 1, a - 2, b - 2)
    g.save()
    g.beginPath()
    g.rect(x + 1, y + 1, a - 2, b - 2)
    g.clip()
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(60,28,8,${0.05 + roll() * 0.2})`
      g.lineWidth = 0.5 + roll() * 2
      const s = roll() * Math.min(a, b)
      g.beginPath()
      if (along) { g.moveTo(x, y + s); g.lineTo(x + a, y + s + roll() * 8 - 4) } else { g.moveTo(x + s, y); g.lineTo(x + s + roll() * 8 - 4, y + b) }
      g.stroke()
    }
    g.restore()
  }
  for (let k = -8; k < 32; k++) for (let m = -4; m < 6; m++) {
    const [x, y] = [k * wide + m * 2 * long, k * wide]
    for (const [dx, dy] of [[0, 0], [-w, 0], [w, 0], [0, -h], [0, h]]) {
      if (x + dx > w || x + dx + long < 0) continue
      const s = roll
      s()
      plank(x + dx, y + dy, long, wide, true)
      plank(x + dx + long - wide + wide, y + dy - long + wide, wide, long, false)
    }
  }
  soil(g, w, h, '30,14,4', 0.35, 2)
})

export const tiles = (count: number, colors: string[], grout = '#8a8478', { size = 512, dirt = 0.25, gap = 2, pattern = (x: number, y: number) => (x + y) % colors.length, bond = 0, rows = count } = {}) => picture(size, size, (g, w, h) => {
  const roll = rng(33)
  base(g, w, h, grout)
  const [s, t] = [w / count, h / rows]
  for (let y = 0; y < rows; y++) for (let x = -1; x < count; x++) {
    const left = x * s + (y % 2 ? bond * s : 0)
    g.fillStyle = colors[pattern(((x % count) + count) % count, y)]
    g.fillRect(left + gap / 2, y * t + gap / 2, s - gap, t - gap)
    g.fillStyle = `rgba(${roll() > 0.5 ? '255,255,255' : '0,0,0'},${roll() * 0.07})`
    g.fillRect(left + gap / 2, y * t + gap / 2, s - gap, t - gap)
    g.fillStyle = 'rgba(255,255,255,.12)'
    g.fillRect(left + gap / 2, y * t + gap / 2, s - gap, 1)
  }
  soil(g, w, h, '50,38,26', dirt, 2)
  grain(g, w, h, 0.03)
})

export const marble = (color: string, vein: string, { size = 1024, slabs = 0, seam = 'rgba(0,0,0,.4)', veins = 26, spots = 0.3 } = {}) => picture(size, size, (g, w, h) => {
  const roll = rng(size + veins)
  base(g, w, h, color)
  soil(g, w, h, vein, spots, 4, -0.05, 0.4)
  soil(g, w, h, '255,255,255', 0.25, 2, 0, 0.4)
  for (let i = 0; i < veins; i++) {
    let [x, y, turn] = [roll() * w, roll() * h, roll() * 6.28]
    const deep = 0.1 + roll() * 0.45
    for (let k = 0; k < 70; k++) {
      const [a, b] = [x, y]
      turn += (roll() - 0.5) * 0.7
      x += Math.cos(turn) * 12
      y += Math.sin(turn) * 12
      g.strokeStyle = `rgba(${vein},${deep * (0.4 + roll() * 0.6)})`
      g.lineWidth = 0.6 + roll() * 2.4
      for (const [dx, dy] of [[0, 0], [-w, 0], [w, 0], [0, h], [0, -h]]) {
        g.beginPath()
        g.moveTo(a + dx, b + dy)
        g.lineTo(x + dx, y + dy)
        g.stroke()
      }
    }
  }
  if (slabs) for (let k = 0; k < slabs; k++) {
    for (let m = 0; m < slabs; m++) {
      g.fillStyle = `rgba(${roll() > 0.5 ? '255,250,240' : '30,20,10'},${roll() * 0.13})`
      g.fillRect((k * w) / slabs, (m * h) / slabs, w / slabs, h / slabs)
    }
    g.fillStyle = seam
    g.fillRect((k * w) / slabs, 0, 2, h)
    g.fillRect(0, (k * h) / slabs, w, 2)
  }
  grain(g, w, h, 0.03)
})

export const weave = (color: string, { size = 256, ribs = 0, strength = 0.25 } = {}) => picture(size, size, (g, w, h) => {
  const roll = rng(12)
  base(g, w, h, color)
  for (let y = 0; y < h; y += 2) for (let x = (y / 2) % 2 ? 0 : 2; x < w; x += 4) {
    g.fillStyle = `rgba(${roll() > 0.45 ? '0,0,0' : '255,255,255'},${roll() * strength})`
    g.fillRect(x, y, 2, 2)
  }
  if (ribs) for (let k = 0; k < ribs; k++) {
    const shade = g.createLinearGradient((k * w) / ribs, 0, ((k + 1) * w) / ribs, 0)
    shade.addColorStop(0, 'rgba(0,0,0,.55)')
    shade.addColorStop(0.45, 'rgba(255,255,255,.12)')
    shade.addColorStop(1, 'rgba(0,0,0,.55)')
    g.fillStyle = shade
    g.fillRect((k * w) / ribs, 0, w / ribs, h)
  }
  soil(g, w, h, '0,0,0', 0.25, 1)
})

export const wallpaper = (color: string, ink: string, light: string, repeat = 4) => picture(512, 512, (g, w, h) => {
  base(g, w, h, color)
  const s = w / repeat
  const bloom = (x: number, y: number) => {
    g.save()
    g.translate(x, y)
    g.strokeStyle = g.fillStyle = ink
    g.lineWidth = s * 0.018
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(0, s * 0.42)
      g.bezierCurveTo(side * s * 0.36, s * 0.24, side * s * 0.34, -s * 0.1, 0, -s * 0.2)
      g.stroke()
      for (let k = 0; k < 4; k++) {
        g.beginPath()
        g.ellipse(side * s * (0.075 + (k % 2) * 0.03), s * (0.3 - k * 0.085), s * 0.02, s * (0.075 - k * 0.006), side * 0.85, 0, 7)
        g.fill()
      }
      g.fillRect(-s * 0.006, -s * 0.02, s * 0.012, s * 0.42)
    }
    g.fillStyle = light
    for (let k = 0; k < 5; k++) {
      g.beginPath()
      g.ellipse(Math.sin((k - 2) * 0.55) * s * 0.1, -s * 0.12 - Math.cos((k - 2) * 0.55) * s * 0.09, s * 0.03, s * 0.09, (k - 2) * 0.55, 0, 7)
      g.fill()
    }
    g.restore()
  }
  for (let y = -1; y <= repeat; y++) for (let x = -1; x <= repeat; x++) {
    bloom(x * s + s / 2, y * s + s / 2)
    bloom(x * s, y * s)
  }
  soil(g, w, h, '70,50,20', 0.12, 2)
  grain(g, w, h, 0.035)
})

export function rug(g: Ink, w: number, h: number, field = '#7a1519', edge = '#1d1a35') {
  const inks = ['#d9b26a', '#e8dcc0', '#2b3f6e', '#a8322a', '#3d5a3a']
  base(g, w, h, edge)
  const bands = [[0, '#e8dcc0', 0.012], [0.014, '#7a1519', 0.02], [0.036, edge, 0.075], [0.112, '#d9b26a', 0.01], [0.124, field, 1]] as [number, string, number][]
  const m = Math.min(w, h)
  for (const [at, color] of bands) {
    g.fillStyle = color
    g.fillRect(at * m, at * m, w - 2 * at * m, h - 2 * at * m)
  }
  const star = (x: number, y: number, r: number, k: number) => {
    for (const [scale, ink] of [[1, inks[k % 5]], [0.72, inks[(k + 2) % 5]], [0.42, inks[(k + 1) % 5]]] as [number, string][]) {
      g.fillStyle = ink
      g.beginPath()
      for (let i = 0; i < 16; i++) {
        const [a, q] = [(i / 16) * 6.283, r * scale * (i % 2 ? 0.7 : 1)]
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q)
      }
      g.fill()
    }
  }
  const step = m * 0.075
  const across = Math.round((w - m * 0.15) / step)
  const down = Math.round((h - m * 0.15) / step)
  for (let k = 0; k <= across; k++) for (const y of [m * 0.075, h - m * 0.075]) star(m * 0.075 + (k * (w - m * 0.15)) / across, y, step * 0.38, k)
  for (let k = 1; k < down; k++) for (const x of [m * 0.075, w - m * 0.075]) star(x, m * 0.075 + (k * (h - m * 0.15)) / down, step * 0.38, k)
  const roll = rng(8)
  for (let y = m * 0.17; y < h - m * 0.15; y += m * 0.062) for (let x = m * 0.17; x < w - m * 0.15; x += m * 0.062) star(x, y, m * 0.014, Math.floor(roll() * 5))
  const many = Math.max(1, Math.round(Math.max(w, h) / m / 0.8))
  for (let k = 0; k < many; k++) {
    const [x, y] = w > h ? [((k + 0.5) / many) * (w - m * 0.3) + m * 0.15, h / 2] : [w / 2, ((k + 0.5) / many) * (h - m * 0.3) + m * 0.15]
    for (const [scale, ink] of [[0.29, '#d9b26a'], [0.275, edge], [0.2, '#e8dcc0'], [0.185, '#a8322a'], [0.1, '#d9b26a'], [0.085, edge]] as [number, string][]) {
      g.fillStyle = ink
      g.beginPath()
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * 6.283
        const r = m * scale * (1 + 0.13 * Math.cos(a * 8)) * (1 + 0.1 * Math.cos(a * 2) * (w > h ? 1 : -1))
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      g.fill()
    }
    for (let i = 0; i < 12; i++) star(x + Math.cos((i / 12) * 6.283) * m * 0.235, y + Math.sin((i / 12) * 6.283) * m * 0.235, m * 0.022, i)
  }
  for (let y = 0; y < h; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.05 + (y % 4) * 0.03})`
    g.fillRect(0, y, w, 1)
  }
  soil(g, w, h, '0,0,0', 0.28, 1)
}

export const night = (town = true) => picture(1024, 512, (g, w, h) => {
  const roll = rng(19)
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#0a0d1c')
  sky.addColorStop(0.55, '#231d30')
  sky.addColorStop(0.7, '#46323a')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  for (const [x, wide, tall, tone] of (town ? [[-20, 250, 250, '#1c1a24'], [250, 200, 190, '#211d26'], [470, 330, 280, '#19171f'], [820, 240, 220, '#1f1b25']] : []) as [number, number, number, string][]) {
    g.fillStyle = tone
    g.fillRect(x, h * 0.78 - tall, wide, tall + 20)
    g.fillStyle = '#c9d2e4'
    g.fillRect(x - 3, h * 0.78 - tall - 4, wide + 6, 5)
    for (let a = x + 12; a < x + wide - 18; a += 26) for (let b = h * 0.78 - tall + 14; b < h * 0.78 - 14; b += 28) {
      if (roll() < 0.5) continue
      g.fillStyle = `hsla(${[38, 44, 30, 210, 48][Math.floor(roll() * 5)]},${50 + roll() * 40}%,${46 + roll() * 28}%,${0.45 + roll() * 0.55})`
      g.fillRect(a, b, 14, 15)
      g.fillStyle = 'rgba(0,0,0,.5)'
      g.fillRect(a + 6, b, 1.5, 15)
    }
  }
  const snow = g.createLinearGradient(0, h * 0.76, 0, h)
  snow.addColorStop(0, '#5a5468')
  snow.addColorStop(1, '#a58c7c')
  g.fillStyle = snow
  g.fillRect(0, h * 0.77, w, h)
  if (!town) {
    for (let i = 0; i < 90; i++) {
      const [x, tall] = [i * 11.6 + roll() * 9, 26 + roll() * 46]
      g.fillStyle = '#1a1822'
      g.beginPath()
      g.moveTo(x - 13, h * 0.79)
      g.lineTo(x, h * 0.78 - tall)
      g.lineTo(x + 13, h * 0.79)
      g.fill()
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `hsla(${32 + roll() * 16},90%,${62 + roll() * 24}%,${0.4 + roll() * 0.6})`
      g.fillRect(roll() * w, h * 0.735 + roll() * 24, 3, 3)
    }
    for (const [x, tall] of [[70, 210], [290, 160], [335, 115], [505, 230], [745, 180], [795, 125], [985, 200]]) for (let k = 0; k < 420; k++) {
      const t = k / 420
      const [side, reach] = [roll() < 0.5 ? -1 : 1, (3 + t * tall * 0.23) * (0.35 + roll() * 0.75)]
      const [a, b] = [x + side * reach * roll() * 0.3, h * 0.83 - tall * (1 - t) + roll() * 6]
      g.strokeStyle = roll() < 0.13 + 0.1 * (1 - t) ? 'rgba(168,178,204,.75)' : `rgb(${12 + roll() * 12},${22 + roll() * 16},${24 + roll() * 12})`
      g.lineWidth = 1.5 + roll() * 3
      g.beginPath()
      g.moveTo(a, b)
      g.quadraticCurveTo(a + side * reach * 0.55, b + reach * 0.1, a + side * reach, b + reach * 0.45)
      g.stroke()
    }
  }
  for (const x of [180, 610, 900]) {
    const halo = g.createRadialGradient(x, h * 0.46, 1, x, h * 0.46, 90)
    halo.addColorStop(0, 'rgba(255,226,170,1)')
    halo.addColorStop(0.08, 'rgba(255,190,110,.7)')
    halo.addColorStop(1, 'rgba(255,160,80,0)')
    g.fillStyle = '#15131a'
    g.fillRect(x - 2, h * 0.46, 4, h * 0.36)
    g.fillStyle = halo
    g.fillRect(x - 90, h * 0.46 - 90, 180, 180)
  }
  g.strokeStyle = '#0d0b11'
  const branch = (x: number, y: number, a: number, r: number, n: number) => {
    const [p, q] = [x + Math.cos(a) * r, y + Math.sin(a) * r]
    g.lineWidth = n * 0.9
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(p, q)
    g.stroke()
    if (n > 1) for (let k = 0; k < 3; k++) branch(p, q, a + (roll() - 0.5) * 1.3, r * 0.74, n - 1)
  }
  for (const x of town ? [90, 430, 760] : []) branch(x, h * 0.86, -1.57, 62, 6)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(235,240,255,${0.2 + roll() * 0.6})`
    g.beginPath()
    g.arc(roll() * w, roll() * h, 0.6 + roll() * 1.5, 0, 7)
    g.fill()
  }
}, true, false)

export function snowfall(kit: Kit, [x, y, z]: XYZ, [w, h, d]: XYZ, turn = 0, count = 160) {
  const at = new Float32Array(count * 3)
  const pace = Float32Array.from({ length: count }, () => 0.35 + Math.random() * 0.45)
  for (let i = 0; i < count; i++) at.set([(Math.random() - 0.5) * w, Math.random() * h, (Math.random() - 0.5) * d], i * 3)
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage))
  const points = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe6f5, size: 0.022, transparent: true, opacity: 0.85, depthWrite: false }))
  points.frustumCulled = false
  points.position.set(x, y, z)
  points.rotation.y = turn
  kit.group.add(points)
  kit.ticks.push((dt, time) => {
    for (let i = 0; i < count; i++) {
      at[i * 3 + 1] -= pace[i] * dt
      at[i * 3] += Math.sin(time * 0.8 + i) * dt * 0.06
      if (at[i * 3 + 1] < 0) at[i * 3 + 1] = h
    }
    g.getAttribute('position').needsUpdate = true
  })
}

const BULBS = [0xff3b1f, 0x2fd14a, 0x2f6bff, 0xffc12e, 0xff3fb4]
export function lights(kit: Kit, spots: XYZ[], { size = 0.014, power = 5, colors = BULBS, mode = 0 } = {}) {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5), new THREE.MeshBasicMaterial(), spots.length)
  const tones = spots.map((_, i) => new THREE.Color(colors[i % colors.length]).multiplyScalar(power))
  const m = new THREE.Matrix4()
  spots.forEach((p, i) => {
    mesh.setMatrixAt(i, m.makeScale(size, size, size).setPosition(...p))
    mesh.setColorAt(i, tones[i])
  })
  mesh.frustumCulled = false
  const state = { mode, on: true }
  let last = -1
  const c = new THREE.Color()
  kit.ticks.push((_, time) => {
    const beat = Math.floor(time * 8)
    if (beat === last) return
    last = beat
    for (let i = 0; i < spots.length; i++) {
      const k = i % colors.length
      const level = !state.on ? 0.02 : state.mode === 0 ? 0.3 + 0.7 * Math.max(0, Math.sin(time * 1.1 + k * 1.3)) : state.mode === 1 ? (Math.floor(time * 3) % colors.length === k ? 1 : 0.06) : Math.random() < 0.3 ? 1 : 0.12
      mesh.setColorAt(i, c.copy(tones[i]).multiplyScalar(level))
    }
    mesh.instanceColor!.needsUpdate = true
  })
  kit.group.add(mesh)
  return state
}

const needles = () => picture(256, 256, (g, w) => {
  const roll = rng(3)
  g.clearRect(0, 0, w, w)
  const twig = (x: number, y: number, a: number, long: number, size: number) => {
    const steps = Math.round(long / 2.2)
    g.strokeStyle = '#3c2a18'
    g.lineWidth = 2.2
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long)
    g.stroke()
    for (let k = 0; k < steps; k++) for (const s of [-1, 1]) {
      const [p, q] = [x + (Math.cos(a) * long * k) / steps, y + (Math.sin(a) * long * k) / steps]
      const lean = a + s * (0.75 + roll() * 0.35)
      const l = size * (0.7 + roll() * 0.5) * (1 - (k / steps) * 0.45)
      g.strokeStyle = `hsl(${128 + roll() * 26},${34 + roll() * 22}%,${22 + roll() * 24}%)`
      g.lineWidth = 1.7
      g.beginPath()
      g.moveTo(p, q)
      g.lineTo(p + Math.cos(lean) * l, q + Math.sin(lean) * l)
      g.stroke()
    }
  }
  twig(128, 254, -1.57, 236, 24)
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) twig(128, 226 - k * 30, -1.57 + s * 0.92, 104 - k * 12, 19)
}, true, false)

export function fir(kit: Kit, [x, y, z]: XYZ, high: number, { mode = 0, glow = 5, count = 1 } = {}) {
  const material = new THREE.MeshStandardMaterial({ map: needles(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true })
  const roll = rng(Math.round(high * 100) + 3)
  const spots: XYZ[] = []
  const wide = high * 0.33
  kit.tube(kit.paint(0.95), [x, y, z], 0.018 * high, 0.006 * high, high * 0.96, 8, { c: 0x3b2817 })
  const rings = Math.round(high * 9)
  for (let r = 0; r < rings; r++) {
    const t = r / rings
    const reach = wide * (1 - t) ** 0.86 + 0.07 * high * 0.3
    const many = Math.round((9 + reach * 9) * count)
    for (let k = 0; k < many; k++) {
      const a = (k / many) * 6.283 + r * 0.7 + roll() * 0.3
      const long = reach * (0.86 + roll() * 0.28)
      const g = new THREE.PlaneGeometry(long * 0.78 + 0.08, long, 1, 2).translate(0, long / 2, 0).rotateX(1.95 - t * 0.6 + roll() * 0.2)
      kit.add(material, g, [x, y + high * (0.1 + t * 0.87), z], { turn: a, c: new THREE.Color().setHSL(0.34, 0.08, 0.8 + roll() * 0.2).getHex() })
    }
    const n = Math.round(3 + reach * 9)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + r * 1.9
      const d = reach * (0.8 + roll() * 0.15)
      spots.push([x + Math.sin(a) * d, y + high * (0.1 + t * 0.87) - d * 0.3 + roll() * 0.03, z + Math.cos(a) * d])
    }
  }
  const shiny = kit.paint(0.12, 0.85)
  const balls = Math.round(26 * high ** 0.7)
  for (let k = 0; k < balls; k++) {
    const t = ((k * 0.618) % 1) * 0.86
    const d = wide * (1 - t) ** 0.86 * 0.96
    const a = k * 2.4
    const r = (0.028 + (k % 3) * 0.008) * Math.min(1.7, high / 2)
    kit.ball(shiny, [x + Math.sin(a) * d, y + high * (0.1 + t * 0.87) - d * 0.4 - r, z + Math.cos(a) * d], r, [0xc21a22, 0xd9a02c, 0x1f56b8, 0xc9ccd2, 0x8a1f7a][k % 5], 12)
  }
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const [a, r] = [(i / 10) * 6.283 + 1.571, high * (i % 2 ? 0.022 : 0.052)]
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  kit.add(kit.glow(2.4, 2), new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: false }), [x, y + high * 1.0, z - 0.01], { c: 0xff4a2a })
  return lights(kit, spots, { size: 0.008 + 0.0022 * high, power: glow, mode })
}

export function radiator(kit: Kit, at: XYZ, sections: number, turn = 0, c = 0xd8d2c2) {
  const iron = kit.paint(0.42)
  kit.at(...at, turn, () => {
    for (let k = 0; k < sections; k++) {
      const x = (k - (sections - 1) / 2) * 0.092
      for (const z of [-0.04, 0.04]) kit.box(iron, [x, 0.12, z], [0.05, 0.52, 0.052], { b: 0.02, c })
      for (const y of [0.1, 0.58]) kit.box(iron, [x, y, 0], [0.09, 0.075, 0.13], { b: 0.03, c })
    }
    const half = (sections * 0.092) / 2
    for (const y of [0.14, 0.62]) kit.rod(iron, [half, y, 0], [half + 0.3, y, 0], 0.014, c)
    kit.rod(iron, [half + 0.3, -0.1, 0], [half + 0.3, 2.45, 0], 0.017, c)
  })
}

export function person(kit: Kit, look: number, [x, y, z]: XYZ, turn: number, { size = 1, hat = false } = {}) {
  const who = new Person(look, kit.group as unknown as THREE.Scene, size)
  who.group.position.set(x, y, z)
  who.group.rotation.y = turn
  if (!hat) who.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) o.visible = false })
  kit.people.push(who)
  kit.solid([x, y, z], [0.45, 1.8, 0.45])
  return who
}

const wick = new THREE.LatheGeometry([[0, 0], [0.28, 0.1], [0.42, 0.3], [0.32, 0.62], [0.1, 0.9], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 7)
export class Flames {
  mesh: THREE.InstancedMesh
  spots: XYZ[] = []
  constructor(kit: Kit, limit: number, private size = 0.03) {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3.4, 0.9), transparent: true, opacity: 0.92, depthWrite: false })
    this.mesh = new THREE.InstancedMesh(wick, material, limit)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    kit.group.add(this.mesh)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    kit.ticks.push((_, time) => {
      this.spots.forEach((p, i) => {
        const flick = 1 + 0.13 * Math.sin(time * 9 + i * 2.1) + 0.1 * Math.sin(time * 23 + i * 5)
        e.set(Math.sin(time * 3 + i) * 0.09, 0, Math.sin(time * 4.1 + i * 1.7) * 0.09)
        this.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(...p), q.setFromEuler(e), new THREE.Vector3(this.size * 0.42, this.size * flick, this.size * 0.42)))
      })
      this.mesh.count = this.spots.length
      this.mesh.instanceMatrix.needsUpdate = true
    })
  }
  light(at: XYZ) { this.spots.push(at) }
}

export function cat(kit: Kit, at: XYZ, turn: number, { coat = 0x4a4642, light = 0xe2d8c8, lying = false } = {}) {
  const fur = kit.paint(0.95)
  const body = kit.part(at, (k) => {
    if (lying) {
      k.ball(fur, [0, 0.085, 0], [0.12, 0.09, 0.2], coat, 16)
      k.ball(fur, [0.02, 0.07, -0.12], [0.11, 0.075, 0.1], coat, 14)
      k.ball(fur, [0, 0.14, 0.2], [0.068, 0.06, 0.062], coat, 14)
      k.ball(fur, [0, 0.118, 0.25], [0.034, 0.024, 0.026], light)
      for (const s of [-1, 1]) {
        k.add(fur, new THREE.ConeGeometry(0.025, 0.055, 4).rotateY(0.78), [s * 0.04, 0.208, 0.19], { c: coat })
        k.ball(fur, [s * 0.05, 0.02, 0.2], [0.024, 0.02, 0.07], light)
        k.ball(kit.paint(0.2), [s * 0.026, 0.148, 0.256], [0.011, 0.004, 0.005], 0x16180c)
      }
      k.cable(fur, [[0.06, 0.03, -0.2], [0.16, 0.03, -0.14], [0.18, 0.03, 0.02], [0.13, 0.03, 0.12]], 0.02, coat)
    } else {
      k.ball(fur, [0, 0.12, -0.05], [0.1, 0.13, 0.13], coat, 16)
      k.ball(fur, [0, 0.2, 0.05], [0.075, 0.14, 0.075], coat, 14)
      k.ball(fur, [0, 0.2, 0.1], [0.05, 0.09, 0.03], light)
      k.ball(fur, [0, 0.37, 0.09], [0.07, 0.062, 0.066], coat, 16)
      k.ball(fur, [0, 0.35, 0.15], [0.032, 0.022, 0.025], light)
      k.ball(fur, [0, 0.36, 0.176], [0.007, 0.006, 0.006], 0x8a4a44)
      for (const s of [-1, 1]) {
        k.add(fur, new THREE.ConeGeometry(0.026, 0.06, 4).rotateY(0.8), [s * 0.042, 0.44, 0.08], { c: coat })
        k.ball(kit.paint(0.2), [s * 0.027, 0.38, 0.146], [0.013, 0.014, 0.007], 0x9fae3a)
        k.ball(kit.paint(0.2), [s * 0.027, 0.38, 0.152], [0.004, 0.011, 0.004], 0x0c0e08)
        k.tube(fur, [s * 0.035, 0, 0.1], 0.023, 0.02, 0.2, 8, { c: coat })
        k.ball(fur, [s * 0.035, 0.015, 0.12], [0.026, 0.018, 0.036], light)
        k.ball(fur, [s * 0.075, 0.06, -0.03], [0.05, 0.06, 0.09], coat)
      }
      k.cable(fur, [[0, 0.03, -0.16], [0.12, 0.025, -0.12], [0.15, 0.025, 0.02], [0.1, 0.025, 0.13]], 0.019, coat)
    }
  })
  body.rotation.y = turn
  kit.ticks.push((_, time) => { body.scale.y = 1 + Math.sin(time * 2.2) * 0.012 })
  return body
}

export function curtain(kit: Kit, material: THREE.Material, [x, y, z]: XYZ, w: number, h: number, folds: number, deep = 0.05, o: { turn?: number; c?: number; tile?: [number, number] } = {}) {
  const g = new THREE.PlaneGeometry(w, h, folds * 6, 4).translate(0, h / 2, 0)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / w + 0.5
    p.setZ(i, Math.sin(t * folds * 6.283) * deep + Math.sin(t * folds * 2.9 + 1) * deep * 0.5)
    p.setX(i, p.getX(i) + Math.sin(t * folds * 6.283 + 1) * deep * 0.3)
  }
  g.computeVertexNormals()
  kit.add(material, g, [x, y, z], o)
}

export const portrait = (g: Ink, w: number, h: number, seed: number, { back = '#8fa3b0', coat = '#2b3140', sepia = false } = {}) => {
  const roll = rng(seed * 131 + 7)
  const sky = g.createLinearGradient(0, 0, w, h)
  sky.addColorStop(0, back)
  sky.addColorStop(1, '#3c4650')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  const [cx, cy, r] = [w * 0.5, h * 0.4, w * 0.19]
  const skin = ['#d9ab8a', '#c99676', '#e0b595', '#cfa080'][Math.floor(roll() * 4)]
  const hair = ['#3a2a1e', '#6a5a4c', '#1f1a17', '#a09a92', '#5a3a22'][Math.floor(roll() * 5)]
  const lady = roll() > 0.6
  if (lady) {
    g.fillStyle = hair
    g.beginPath()
    g.ellipse(cx, cy, r * 1.35, r * 1.6, 0, 0, 7)
    g.fill()
  }
  g.fillStyle = coat
  g.beginPath()
  g.moveTo(w * 0.05, h)
  g.quadraticCurveTo(w * 0.1, h * 0.72, w * 0.38, h * 0.67)
  g.lineTo(w * 0.62, h * 0.67)
  g.quadraticCurveTo(w * 0.9, h * 0.72, w * 0.95, h)
  g.fill()
  g.fillStyle = skin
  g.fillRect(cx - r * 0.45, cy + r * 0.8, r * 0.9, r * 1.1)
  g.fillStyle = '#eceae4'
  g.beginPath()
  g.moveTo(cx - r * 0.7, h * 0.67)
  g.lineTo(cx, h * 0.82)
  g.lineTo(cx + r * 0.7, h * 0.67)
  g.fill()
  if (!lady) {
    g.fillStyle = ['#7a1a22', '#1f3a5a', '#2c4a34'][Math.floor(roll() * 3)]
    g.fillRect(cx - r * 0.14, h * 0.71, r * 0.28, h * 0.29)
  }
  const face = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r * 1.6)
  face.addColorStop(0, '#f0cbaa')
  face.addColorStop(0.5, skin)
  face.addColorStop(1, '#7a5038')
  g.fillStyle = face
  g.beginPath()
  g.ellipse(cx, cy, r, r * 1.3, 0, 0, 7)
  g.fill()
  g.fillStyle = hair
  g.beginPath()
  g.ellipse(cx, cy - r * 0.72, r * 1.06, r * 0.72, 0, 3.1, 6.35)
  g.fill()
  for (const s of [-1, 1]) {
    g.fillStyle = '#f4f0ea'
    g.beginPath()
    g.ellipse(cx + s * r * 0.4, cy - r * 0.05, r * 0.17, r * 0.09, 0, 0, 7)
    g.fill()
    g.fillStyle = '#2a211c'
    g.beginPath()
    g.arc(cx + s * r * 0.4, cy - r * 0.05, r * 0.08, 0, 7)
    g.fill()
    g.fillRect(cx + s * r * 0.4 - r * 0.2, cy - r * 0.27, r * 0.4, r * 0.07)
  }
  g.strokeStyle = 'rgba(90,50,34,.6)'
  g.lineWidth = r * 0.07
  g.beginPath()
  g.moveTo(cx, cy)
  g.lineTo(cx - r * 0.1, cy + r * 0.42)
  g.lineTo(cx + r * 0.1, cy + r * 0.44)
  g.stroke()
  g.strokeStyle = '#8a3c34'
  g.beginPath()
  g.arc(cx, cy + r * 0.52, r * 0.32, 0.5, 2.64)
  g.stroke()
  if (roll() > 0.7 && !lady) {
    g.fillStyle = hair
    g.fillRect(cx - r * 0.35, cy + r * 0.52, r * 0.7, r * 0.16)
  }
  if (sepia) {
    g.globalCompositeOperation = 'color'
    g.fillStyle = '#8a6a48'
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'source-over'
  }
}

export function frame(kit: Kit, art: THREE.Material, rect: Rect, at: XYZ, w: number, h: number, { turn = 0, border = 0.04, deep = 0.03, c = 0x5a3a20, metal = false } = {}) {
  const side = kit.paint(metal ? 0.3 : 0.45, metal ? 0.8 : 0)
  kit.at(...at, turn, () => {
    kit.panel(art, [0, 0, deep * 0.4], w, h, { uv: rect })
    for (const s of [-1, 1]) {
      kit.box(side, [s * (w / 2 + border / 2), -h / 2 - border, deep / 2], [border, h + border * 2, deep], { b: border * 0.25, c })
      kit.box(side, [0, s * (h / 2 + border / 2) - border / 2, deep / 2], [w, border, deep], { b: border * 0.25, c })
    }
  })
}

export const notice = (g: Ink, w: number, h: number, title: string, lines: string[], back = '#f4f1e6', ink = '#1f2226') => {
  base(g, w, h, back)
  print(g, title, w / 2, h * 0.14, h * 0.13, ink, { fit: w * 0.88, weight: 800 })
  lines.forEach((line, k) => print(g, line, w * 0.07, h * (0.32 + (k * 0.6) / Math.max(lines.length, 4)), h * 0.075, ink, { align: 'left', weight: 500, fit: w * 0.86 }))
}
