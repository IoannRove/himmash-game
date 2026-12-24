import * as THREE from 'three'
import { say } from '../actions'
import { yardPoint } from '../yard'
import { hiss, Kit, note, picture, print, rng, Sheet, soil, stain, tone, type XYZ } from './kit'
import type { Plan } from './plan'
import { act, cat, chat, curtain, fir, frame, lights, night, notice, parquet, person, pick, plaster, portrait, radiator, rug, snowfall, tiles, wallpaper, weave, wood } from './stuff'

type Span = [number, number]
const porch = yardPoint(0, 1.35)

export const house = (origin: THREE.Vector3): Plan => ({
  key: 'house',
  room: { name: 'подъезд на Грибоедова, 12', door: [porch.x, porch.z], face: Math.atan2(0.5114, 0.8593), yaw: 0, step: 1.48 },
  origin,
  entry: [0.8, 0, 1],
  low: [-3.7, -0.15, -0.35],
  high: [2.24, 7.11, 14.83],
  cell: 0.33,
  voxel: 0.08,
  bright: 2.2,
  zones: [
    { low: [-1.7, 1, 7], high: [2.1, 3.7, 10.25], eye: [0.8, 2.3, 8.6] },
    { low: [-3.5, 1, 7], high: [0, 3.7, 10.25], eye: [-1.7, 2.4, 8.8] },
    { low: [-3.5, 1, 10.3], high: [2.05, 3.7, 14.7], eye: [-0.6, 2.4, 12.6] },
    { low: [-1.7, -0.1, 0], high: [1.7, 6.9, 6.85], eye: [0.7, 2.6, 4.4] },
  ],
  build,
})

function build(kit: Kit) {
  kit.cuts = [6.9]
  const slab = (m: THREE.Material, x: Span, y: Span, z: Span, c = 0xffffff, solid = true) => kit.box(m, [(x[0] + x[1]) / 2, y[0], (z[0] + z[1]) / 2], [x[1] - x[0], y[1] - y[0], z[1] - z[0]], { c, solid })
  const paint = kit.paint(0.55)
  const gloss = kit.paint(0.22)
  const matte = kit.paint(0.9)
  const steel = kit.paint(0.35, 0.8)
  const chrome = kit.paint(0.12, 0.95)
  const chalk = kit.cloth(plaster('#cfc8b8', 0.75), 2.6, 0.95)
  const oil = kit.cloth(picture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#4d7458'
    g.fillRect(0, 0, w, h)
    soil(g, w, h, '20,40,28', 0.5, 3, -0.02, 0.4)
    soil(g, w, h, '170,200,160', 0.18, 1.5, 0, 0.4)
    const roll = rng(6)
    for (let k = 0; k < 60; k++) {
      const [x, y, r] = [roll() * w, roll() * h, 3 + roll() ** 3 * 34]
      g.fillStyle = roll() > 0.4 ? '#a9b5a0' : '#87684a'
      g.beginPath()
      for (let a = 0; a < 6.28; a += 0.5) g.lineTo(x + Math.cos(a) * r * (0.4 + roll() * 0.7), y + Math.sin(a) * r * (0.3 + roll() * 0.6))
      g.fill()
      g.strokeStyle = 'rgba(12,26,16,.5)'
      g.stroke()
    }
    for (let k = 0; k < 150; k++) {
      g.strokeStyle = `rgba(${roll() > 0.5 ? '200,215,195' : '15,30,20'},${roll() * 0.4})`
      g.lineWidth = 0.6 + roll() * 1.4
      const [x, y] = [roll() * w, roll() * h]
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (roll() - 0.5) * 120, y + (roll() - 0.5) * 50)
      g.stroke()
    }
  }), 3, 0.3)
  const cement = kit.cloth(plaster('#8d8880', 0.8), 2, 0.85)
  const metlakh = kit.cloth(tiles(10, ['#a5572f', '#c9a65f', '#a5572f', '#7a4022'], '#5d5448', { dirt: 0.55, pattern: (x, y) => ((x + y) % 2 ? 1 : (x * 3 + y) % 7 ? 0 : 3) }), 1.05, 0.5)

  slab(cement, [-1.6, 1.6], [-0.2, 0], [0, 2.7])
  slab(metlakh, [-1.6, 1.6], [0.78, 1], [4.4, 6.8])
  slab(metlakh, [-1.6, 1.6], [2.42, 2.6], [0, 1.5])
  slab(metlakh, [-1.6, 1.6], [3.98, 4.2], [4.4, 6.8])
  kit.box(chalk, [0, 2.405, 0.75], [3.2, 0.018, 1.5])
  kit.box(chalk, [0, 3.965, 5.6], [3.2, 0.018, 2.4])
  slab(chalk, [-1.8, 1.8], [6.9, 7.1], [-0.2, 7])
  slab(chalk, [1.6, 1.8], [-0.2, 7], [-0.2, 7])
  slab(chalk, [-1.8, -1.6], [-0.2, 7], [-0.2, 7])
  slab(chalk, [-1.6, 1.6], [-0.2, 3.5], [-0.2, 0])
  slab(chalk, [-1.6, 1.6], [4.95, 7], [-0.2, 0])
  for (const s of [-1, 1]) slab(chalk, s < 0 ? [-1.6, -0.75] : [0.75, 1.6], [3.5, 4.95], [-0.2, 0])
  slab(chalk, [-1.6, 0.24], [0.8, 3.98], [6.8, 7])
  slab(chalk, [1.16, 1.6], [0.8, 3.98], [6.8, 7])
  slab(chalk, [0.24, 1.16], [3.06, 3.98], [6.8, 7])
  slab(chalk, [-1.6, 1.6], [4.2, 6.9], [6.8, 7])

  const dado = (x: number, side: number, points: [number, number][]) => {
    for (const [m, lift, off, c] of [[oil, 0, 0.012, 0xffffff], [paint, 0.022, 0.006, 0x20301f]] as [THREE.Material, number, number, number][]) {
      const half = points.length / 2
      const shape = new THREE.Shape(points.map(([z, y], k) => new THREE.Vector2(z, y + (k >= half ? lift : 0))))
      kit.add(m, new THREE.ShapeGeometry(shape).scale(1, 1, 1), [x + side * off, 0, 0], { turn: -Math.PI / 2, tile: [1 / 3, 1 / 3], c, scale: [1, 1, side < 0 ? 1 : -1] })
    }
  }
  const strip = (path: [number, number][]) => [...path, ...[...path].reverse().map(([z, y]) => [z, y + 1.5] as [number, number])]
  for (const flip of [false, true]) {
    const wall = (path: [number, number][]) => {
      const shape = strip(path)
      dado(flip ? -1.6 : 1.6, flip ? 1 : -1, shape)
    }
    if (!flip) wall([[0, 0], [2.6, 0], [4.4, 1], [6.8, 1]])
    else {
      wall([[0, 0], [2.6, 0]])
      wall([[1.5, 2.6], [4.4, 1], [6.8, 1]])
    }
    wall([[0, 2.6], [1.5, 2.6]])
    if (!flip) wall([[1.5, 2.6], [4.4, 4.2], [6.8, 4.2]])
    else wall([[4.4, 4.2], [6.8, 4.2]])
  }
  const flat = (x: Span, y: number, z: number, side: number, high = 1.5) => {
    kit.box(oil, [(x[0] + x[1]) / 2, y, z + side * 0.006], [x[1] - x[0], high, 0.012])
    kit.box(paint, [(x[0] + x[1]) / 2, y + high, z + side * 0.004], [x[1] - x[0], 0.022, 0.008], { c: 0x20301f })
  }
  flat([-1.6, 0.25], 0, 0, 1)
  flat([1.35, 1.6], 0, 0, 1)
  flat([-1.6, 1.6], 2.6, 0, 1, 0.88)
  for (const y of [1, 4.2]) {
    flat([-1.6, -1.22], y, 6.8, -1)
    flat([-0.28, 0.22], y, 6.8, -1)
    flat([1.18, 1.6], y, 6.8, -1)
  }

  const flight = (x: number, z: number, y: number, dir: number, steps: number, rise: number, run: number, wide = 1.48) => {
    for (let k = 0; k < steps; k++) {
      kit.box(cement, [x, y + k * rise - 0.02, z + dir * (k + 0.5) * run], [wide, rise + 0.02, run + 0.03], { b: 0.012, c: 0xd8d2c8 })
      for (const s of [-1, 1]) kit.box(paint, [x + s * (wide / 2 - 0.05), y + k * rise + 0.001, z + dir * (k + 0.5) * run], [0.1, rise, run + 0.034], { c: 0x6d3222 })
    }
    const [long, tall] = [steps * run, steps * rise]
    const slope = Math.atan2(tall, long)
    const d = Math.hypot(long, tall)
    const at: XYZ = [x, y + tall / 2 - 0.17 - 0.02, z + (dir * long) / 2]
    kit.box(chalk, at, [wide, 0.12, d], { tilt: -dir * slope, c: 0xe8e2d4 })
    kit.solid([x, y + tall / 2 - 0.1, z + (dir * long) / 2], [wide, 0.2, d + 0.1], { tilt: -dir * slope })
  }
  flight(0.8, 2.6, 0, 1, 6, 1 / 6, 0.3)
  flight(-0.8, 4.4, 1, -1, 10, 0.16, 0.29)
  flight(0.8, 1.5, 2.6, 1, 10, 0.16, 0.29)
  flight(-0.8, 4.4, 4.2, -1, 10, 0.16, 0.29)

  slab(chalk, [-1.6, 0.02], [0, 1.93], [2.6, 2.72])
  slab(chalk, [-0.06, 0.04], [0, 1.2], [2.72, 4.4], 0xffffff)
  flat([-1.6, 0.02], 0, 2.6, -1)
  kit.box(paint, [-0.85, 0, 2.59], [0.8, 1.62, 0.03], { c: 0x5b6259, b: 0.006 })
  kit.box(steel, [-0.53, 0.86, 2.56], [0.06, 0.07, 0.025], { b: 0.01, c: 0x8f8a80 })
  kit.box(paint, [-0.6, 0.93, 2.57], [0.2, 0.025, 0.012], { c: 0x3c403b })

  const rail = (x: number, from: [number, number], to: [number, number], guard = true) => {
    const n = Math.max(2, Math.round(Math.abs(to[0] - from[0]) / 0.145))
    for (let k = 0; k <= n; k++) {
      const [z, y] = [from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]
      kit.box(paint, [x, y, z], [0.014, 0.9, 0.014], { c: 0x2f4a38 })
    }
    for (const [h, r, c] of [[0.93, 0.026, 0x5a2a1a], [0.9, 0.012, 0x2f4a38], [0.12, 0.01, 0x2f4a38]]) kit.rod(h > 0.92 ? gloss : paint, [x, from[1] + h, from[0]], [x, to[1] + h, to[0]], r, c, 8)
    if (guard) {
      const slope = Math.atan2(to[1] - from[1], to[0] - from[0])
      kit.solid([x, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2], [0.04, 0.95, Math.hypot(to[0] - from[0], to[1] - from[1])], { tilt: -slope })
    }
  }
  rail(0.05, [2.6, 0], [4.4, 1])
  rail(-0.05, [4.4, 1.05], [1.5, 2.65])
  rail(0.05, [1.5, 2.65], [4.4, 4.25])
  for (let x = -1.5; x <= -0.05; x += 0.12) kit.rod(paint, [x, 4.2, 4.42], [x, 6.2, 4.42], 0.008, 0x3a3d40)
  for (const y of [4.3, 5.2, 6.2]) kit.rod(paint, [-1.6, y, 4.42], [0, y, 4.42], 0.014, 0x3a3d40)
  kit.solid([-0.8, 4.2, 4.42], [1.6, 2, 0.06])
  slab(chalk, [-0.1, 0.1], [2.42, 2.6], [1.4, 1.5], 0xffffff, false)

  const paper = new Sheet(2048, 1024)
  const boxes = paper.draw(420, 330, (g, w, h) => {
    g.fillStyle = '#28456e'
    g.fillRect(0, 0, w, h)
    for (let n = 0; n < 15; n++) {
      const [x, y] = [(n % 5) * 84, Math.floor(n / 5) * 110]
      g.fillStyle = ['#30527f', '#2c4b76', '#34588a'][n % 3]
      g.fillRect(x + 3, y + 3, 78, 104)
      g.strokeStyle = '#132440'
      g.lineWidth = 2
      g.strokeRect(x + 4, y + 4, 76, 102)
      g.fillStyle = '#0b1220'
      g.fillRect(x + 16, y + 18, 52, 7)
      for (let k = 0; k < 3; k++) g.fillRect(x + 32 + k * 8, y + 80, 4, 4)
      print(g, String(31 + n), x + 42, y + 48, 26, '#e8e2cf', { weight: 800 })
      g.fillStyle = '#b8b2a2'
      g.beginPath()
      g.arc(x + 62, y + 74, 4, 0, 7)
      g.fill()
      if (n % 4 === 1) { g.fillStyle = '#efe9da'; g.fillRect(x + 20, y + 8, 40, 14) }
    }
    soil(g, w, h, '10,12,20', 0.5, 1)
    soil(g, w, h, '110,60,30', 0.45, 0.6, 0.12, 0.3)
  })
  const board = paper.draw(360, 260, (g, w, h) => {
    g.fillStyle = '#7a5a34'
    g.fillRect(0, 0, w, h)
    const note = (x: number, y: number, a: number, b: number, lean: number, title: string, lines: string[], back: string) => {
      g.save()
      g.translate(x, y)
      g.rotate(lean)
      notice(g, a, b, title, lines, back)
      g.fillStyle = '#b22'
      g.beginPath()
      g.arc(a / 2, 5, 4, 0, 7)
      g.fill()
      g.restore()
    }
    note(12, 14, 150, 112, -0.03, 'УВАЖАЕМЫЕ ЖИЛЬЦЫ!', ['31 декабря горячая вода', 'БУДЕТ. Просим не звонить', 'в диспетчерскую просто так.', 'Администрация'], '#fbf7ea')
    note(182, 10, 165, 96, 0.02, 'НЕ КУРИТЬ', ['дым идёт в 44 квартиру,', 'а там астматик и участковый'], '#ffe9a8')
    note(20, 140, 140, 104, 0.04, 'ПРОПАЛ КОТ', ['Серый, толстый, наглый.', 'Зовут Прораб. Кто нашёл,', 'покормите: он голодный', '(врёт)'], '#f1f1f4')
    note(180, 122, 166, 124, -0.02, 'ОТДАМ САНКИ', ['советские, вечные.', 'Самовывоз с 1 этажа', 'кв. 41, спросить Аркадия'], '#dff0e2')
  })
  const signs = ['41', '42', '43', '44', '45', '46'].map((n) => paper.draw(60, 44, (g, w, h) => {
    g.fillStyle = '#efe6cf'
    g.beginPath()
    g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7)
    g.fill()
    print(g, n, w / 2, h / 2 + 2, 30, '#1a1a1c', { weight: 800 })
  }))
  const floors = ['1', '2'].map((n) => paper.draw(120, 120, (g, w) => {
    g.fillStyle = '#cfc8b8'
    g.fillRect(0, 0, w, w)
    print(g, n, w / 2, w / 2 + 6, 104, '#8d2b22', { weight: 800 })
    print(g, 'этаж', w / 2, w - 12, 22, '#8d2b22')
  }))
  const meter = paper.draw(100, 140, (g, w, h) => {
    g.fillStyle = '#1d1e20'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e8e4d8'
    g.fillRect(10, 12, 80, 66)
    g.fillStyle = '#101012'
    g.fillRect(18, 22, 64, 18)
    print(g, '04271,8', 50, 32, 16, '#f0f0ee', { weight: 700 })
    print(g, 'СО-И446 · 1987', 50, 52, 9, '#333')
    g.fillStyle = '#b32'
    g.fillRect(26, 62, 44, 3)
  })
  const scrawl = paper.draw(420, 250, (g, w, h) => {
    g.fillStyle = '#4d7458'
    g.fillRect(0, 0, w, h)
    g.save()
    g.rotate(-0.05)
    print(g, 'ЦОЙ ЖИВ', 150, 80, 62, '#16181a', { font: '"Comic Sans MS", "Marker Felt", cursive', weight: 700 })
    print(g, 'Лена + Витя = Химмаш', 200, 150, 30, '#e9e4d2', { font: '"Marker Felt", cursive', weight: 400 })
    print(g, 'УРАЛМАШ КРУЧЕ', 190, 200, 26, '#2a3f86', { font: '"Marker Felt", cursive', weight: 400 })
    g.strokeStyle = '#a3231c'
    g.lineWidth = 4
    g.beginPath()
    g.moveTo(80, 206)
    g.lineTo(300, 194)
    g.stroke()
    g.restore()
  })
  const tear = paper.draw(140, 200, (g, w, h) => {
    g.fillStyle = '#b5261f'
    g.fillRect(0, 0, w, 40)
    g.fillStyle = '#fbf7ec'
    g.fillRect(0, 40, w, h)
    print(g, 'ДЕКАБРЬ 2026', w / 2, 22, 19, '#fff')
    print(g, '31', w / 2, 112, 104, '#b5261f', { weight: 800 })
    print(g, 'четверг', w / 2, 180, 22, '#333')
  })
  const scene = paper.draw(360, 230, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#d9c99a')
    sky.addColorStop(0.5, '#a9b38a')
    sky.addColorStop(1, '#3c4a28')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const roll = rng(77)
    for (let k = 0; k < 34; k++) {
      const [x, t] = [roll() * w, 3 + roll() * 12]
      g.fillStyle = `rgba(${60 + roll() * 40},${36 + roll() * 20},${18},${0.5 + roll() * 0.5})`
      g.fillRect(x, -5, t, h * (0.72 + roll() * 0.25))
      g.fillStyle = `rgba(${40 + roll() * 40},${70 + roll() * 30},${34},.5)`
      for (let i = 0; i < 9; i++) {
        g.beginPath()
        g.ellipse(x + (roll() - 0.5) * 70, roll() * h * 0.45, 26, 6, 0, 0, 7)
        g.fill()
      }
    }
    for (const [x, y, s] of [[150, 176, 1], [205, 188, 0.6], [240, 170, 0.62], [120, 196, 0.55]]) {
      g.fillStyle = '#3a2414'
      g.beginPath()
      g.ellipse(x, y, 34 * s, 20 * s, 0, 0, 7)
      g.ellipse(x + 30 * s, y - 14 * s, 14 * s, 12 * s, 0, 0, 7)
      g.fill()
      for (const d of [-20, -6, 12, 24]) g.fillRect(x + d * s, y, 8 * s, 32 * s)
    }
    soil(g, w, h, '30,20,8', 0.4, 1)
  })
  const faces = [1, 2, 3].map((n) => paper.draw(120, 160, (g, w, h) => portrait(g, w, h, n * 5, { sepia: n !== 3 })))
  const books = [0, 1].map((n) => paper.draw(460, 120, (g, w, h) => {
    g.fillStyle = '#140d08'
    g.fillRect(0, 0, w, h)
    const roll = rng(40 + n)
    const names = ['ПУШКИН', 'ЧЕХОВ', 'БАЖОВ', 'МАМИН-СИБИРЯК', 'ДЮМА', 'СЛЕСАРНОЕ ДЕЛО', 'ГОГОЛЬ', 'ШОЛОХОВ', 'КУЛИНАРИЯ', 'ТОЛСТОЙ', 'СТРУГАЦКИЕ', 'ЕСЕНИН']
    for (let x = 2, k = n * 4, run = 0, tone = 0; x < w - 14;) {
      if (!run) { run = 1 + Math.floor(roll() * 6); tone = Math.floor(roll() * 6); k++ }
      run--
      const [wide, tall] = [13 + tone * 1.5 + roll() * 2, 88 + tone * 4]
      g.fillStyle = ['#5a1a1c', '#1f3f5a', '#2c4a34', '#7a5a2a', '#3a2a4a', '#8a8272'][tone]
      g.fillRect(x, h - tall, wide, tall)
      g.fillStyle = 'rgba(224,184,90,.85)'
      g.fillRect(x, h - tall + 8, wide, 2)
      g.fillRect(x, h - 12, wide, 2)
      g.save()
      g.translate(x + wide / 2, h - tall / 2)
      g.rotate(-1.571)
      print(g, names[k % 12], 0, 1, 9, '#e8c878', { fit: 58 })
      g.restore()
      const round = g.createLinearGradient(x, 0, x + wide, 0)
      round.addColorStop(0, 'rgba(0,0,0,.5)')
      round.addColorStop(0.4, 'rgba(255,255,255,.12)')
      round.addColorStop(1, 'rgba(0,0,0,.5)')
      g.fillStyle = round
      g.fillRect(x, h - tall, wide, tall)
      x += wide + 0.6
    }
  }))
  const clock = paper.draw(150, 150, (g, w) => {
    g.fillStyle = '#efe7d2'
    g.fillRect(0, 0, w, w)
    for (let k = 1; k <= 12; k++) print(g, String(k), w / 2 + Math.sin(k * 0.5236) * 56, w / 2 - Math.cos(k * 0.5236) * 56, 18, '#2a1a10', { weight: 700 })
    g.strokeStyle = '#1a1210'
    g.lineCap = 'round'
    for (const [a, l, t] of [[-0.09, 34, 6], [-0.25, 50, 4]]) {
      g.lineWidth = t
      g.beginPath()
      g.moveTo(w / 2, w / 2)
      g.lineTo(w / 2 + Math.sin(a) * l, w / 2 - Math.cos(a) * l)
      g.stroke()
    }
  })
  const labels = [['ШПРОТЫ', '#1d1d20', '#e8c050'], ['ИКРА', '#b3261f', '#ffe9b0'], ['ЧАЙ СО СЛОНОМ', '#e0a52a', '#2a1a0c'], ['СПИЧКИ', '#2b5a8a', '#f4efdf']].map(([text, back, ink]) => paper.draw(120, 80, (g, w, h) => {
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
    g.strokeStyle = ink
    g.lineWidth = 3
    g.strokeRect(6, 6, w - 12, h - 12)
    print(g, text, w / 2, h / 2, 26, ink, { fit: w - 24, weight: 800 })
  }))
  const art = kit.art(paper.texture())

  kit.at(-1.6, 0.95, 1.85, Math.PI / 2, () => {
    kit.box(paint, [0, 0, 0.07], [1.26, 0.98, 0.14], { c: 0x2a4a74, b: 0.008, solid: true })
    kit.panel(art, [0, 0.49, 0.142], 1.25, 0.97, { uv: boxes })
    for (let k = 0; k < 3; k++) kit.box(matte, [-0.4 + k * 0.33, 0.98, 0.07 + k * 0.01], [0.21, 0.004 + k * 0.004, 0.13], { turn: 0.2 * k, c: [0xe9e2cc, 0xd8453a, 0xf2efe6][k] })
  })
  kit.at(1.6, 1.62, 1.75, -Math.PI / 2, () => {
    kit.box(paint, [0, -0.36, 0.012], [1.02, 0.74, 0.024], { c: 0x4a3420 })
    kit.panel(art, [0, 0.01, 0.026], 0.98, 0.7, { uv: board })
  })
  kit.panel(art, [-0.55, 0.88, 0.014], 0.95, 0.56, { uv: scrawl })
  kit.panel(art, [0, 2.02, 6.79], 0.24, 0.24, { uv: floors[0], turn: Math.PI })
  kit.at(1.59, 5.95, 5.6, -Math.PI / 2, () => kit.panel(art, [0, 0, 0], 0.24, 0.24, { uv: floors[1] }))

  const leather = kit.cloth(picture(512, 512, (g, w, h) => {
    g.fillStyle = '#8a8a8a'
    g.fillRect(0, 0, w, h)
    for (let y = -1; y < 5; y++) for (let x = -1; x < 5; x++) {
      const [cx, cy] = [(x + (y % 2 ? 0.5 : 0)) * 128 + 64, y * 128 + 64]
      const puff = g.createRadialGradient(cx - 12, cy - 16, 4, cx, cy, 84)
      puff.addColorStop(0, 'rgba(255,255,255,.4)')
      puff.addColorStop(0.7, 'rgba(120,120,120,.1)')
      puff.addColorStop(1, 'rgba(0,0,0,.55)')
      g.fillStyle = puff
      g.beginPath()
      g.moveTo(cx, cy - 84)
      g.lineTo(cx + 64, cy)
      g.lineTo(cx, cy + 84)
      g.lineTo(cx - 64, cy)
      g.fill()
    }
    g.fillStyle = '#e8c878'
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      g.beginPath()
      g.arc((x + (y % 2 ? 0 : 0.5)) * 128, y * 128 + 64, 5, 0, 7)
      g.fill()
    }
    soil(g, w, h, '0,0,0', 0.25, 1)
  }), 0.62, 0.38)
  const veneer = kit.cloth(wood('#8a5a34', '#3a1c0a', { contrast: 1.1 }), 1.3, 0.3)
  const dark = kit.cloth(wood('#8a4c2a', '#32140a', { knots: 1 }), 1.1, 0.14)
  const door = (style: number, sign: number, c: number, jamb = 0x5c3a24) => {
    for (const s of [-1, 1]) kit.box(paint, [s * 0.49, 0, 0.03], [0.09, 2.13, 0.08], { c: jamb, b: 0.01 })
    kit.box(paint, [0, 2.06, 0.03], [1.07, 0.09, 0.08], { c: jamb, b: 0.01 })
    leaf(style, c)
    kit.panel(art, [0, 1.62, 0.052], 0.1, 0.074, { uv: signs[sign] })
    kit.box(gloss, [0.66, 1.2, 0.012], [0.05, 0.075, 0.024], { c: 0xe6dfcc, b: 0.008 })
    kit.ball(gloss, [0.66, 1.238, 0.026], [0.012, 0.012, 0.006], 0x2a2a2c)
  }
  const leaf = (style: number, c: number, k = kit) => {
    k.box(style === 0 ? leather : style === 1 ? veneer : style === 2 ? paint : k.paint(0.42, 0.35), [0, 0.01, 0.01], [0.9, 2.05, 0.06], { c, b: 0.008 })
    if (style === 1) for (const [y, h] of [[0.2, 0.62], [0.98, 0.9]]) for (const s of [-1, 1]) k.box(veneer, [s * 0.2, y, 0.035], [0.3, h, 0.03], { c: 0xd0b090, b: 0.014 })
    if (style === 3) {
      k.box(k.paint(0.42, 0.35), [0, 0.18, 0.036], [0.72, 0.74, 0.02], { c, b: 0.01 })
      k.box(k.paint(0.42, 0.35), [0, 1.04, 0.036], [0.72, 0.86, 0.02], { c, b: 0.01 })
    }
    k.ball(chrome, [0, 1.5, 0.046], [0.014, 0.014, 0.01], 0xc8b070)
    for (const y of [0.98, 1.16]) k.box(steel, [-0.38, y, 0.045], [0.045, 0.1, 0.014], { c: 0xbfa060, b: 0.004 })
    k.rod(chrome, [-0.38, 1.04, 0.05], [-0.38, 1.04, 0.09], 0.01, 0xc8a860)
    k.rod(chrome, [-0.38, 1.04, 0.088], [-0.27, 1.035, 0.088], 0.01, 0xc8a860)
  }
  const mat = (z: number, c: number) => kit.box(matte, [0, 0, z], [0.72, 0.014, 0.44], { c, b: 0.006 })
  kit.at(1.6, 1, 5.55, -Math.PI / 2, () => { door(0, 0, 0x7a2a20); mat(0.36, 0x5a3a2a) })
  kit.at(-1.6, 1, 5.55, Math.PI / 2, () => { door(3, 3, 0x565c62, 0x3a3e42); mat(0.36, 0x2d4a3a) })
  kit.at(-0.75, 1, 6.8, Math.PI, () => { door(2, 2, 0x6b3a22); mat(0.36, 0x6d6658) })
  kit.at(0.7, 1, 6.8, Math.PI, () => {
    for (const s of [-1, 1]) kit.box(paint, [s * 0.5, 0, 0.02], [0.09, 2.13, 0.08], { c: 0x4a2a18, b: 0.01 })
    kit.box(paint, [0, 2.06, 0.02], [1.09, 0.09, 0.08], { c: 0x4a2a18, b: 0.01 })
    kit.box(gloss, [0.62, 1.2, 0.012], [0.05, 0.075, 0.024], { c: 0xe6dfcc, b: 0.008 })
    mat(0.38, 0x8a2f26)
  })
  const hinge = kit.part([1.15, 1, 6.83], (k) => k.at(-0.45, 0, 0, Math.PI, () => {
    leaf(1, 0xffffff, k)
    k.panel(art, [0, 1.62, 0.052], 0.1, 0.074, { uv: signs[1] })
    const fluff = kit.paint(0.95)
    for (let a = 0; a < 26; a++) {
      const t = (a / 26) * 6.283
      k.ball(fluff, [Math.cos(t) * 0.13, 1.33 + Math.sin(t) * 0.13, 0.065], [0.036, 0.036, 0.026], a % 2 ? 0x1f5a30 : 0x2f7a3e, 6)
      if (a % 5 === 0) k.ball(gloss, [Math.cos(t) * 0.13, 1.33 + Math.sin(t) * 0.13, 0.092], 0.014, 0xc21a22, 8)
    }
  }))
  let swing = 0
  let open = false
  const shut = kit.solid([0.7, 1, 6.83], [0.92, 2.05, 0.08])
  kit.ticks.push((dt) => {
    swing += ((open ? 1 : 0) - swing) * Math.min(1, dt * 4)
    hinge.rotation.y = -swing * 1.75
  })
  const chime = () => { tone([[note('E5'), 0, 0.5], [note('C5'), 0.42, 0.8]], { gain: 0.14 }) }
  act(kit, [0.7, 1, 6.1], 0.95, 'позвонить в сорок вторую', () => {
    chime()
    open = true
    shut.setEnabled(false)
    setTimeout(() => say('«Открыто! Разувайся, оливье стынет!» Оливье, строго говоря, и должен быть холодным.', 6), 700)
  }, () => !open)
  const ring = (lines: string[]) => {
    const talk = chat(lines)
    return () => {
      hiss(0.6, 2400, { gain: 0.12, q: 9 })
      setTimeout(talk, 800)
    }
  }
  act(kit, [1.3, 1, 5.45], 0.55, 'позвонить в дверь', ring(['За дверью: «Санки заберите, тогда поговорим».', 'За дверью: «Мы уже отдали показания счётчика!»', 'За дверью долго шаркают тапки, смотрят в глазок и шаркают обратно.']))
  act(kit, [-1.1, 1, 5.55], 0.75, 'позвонить в дверь', ring(['Строгий голос: «Участковый на дежурстве. А вы курили на лестнице?»', 'Кто-то кашляет. Очень осуждающе.']))
  act(kit, [-0.75, 1, 6.25], 0.7, 'позвонить в дверь', ring(['Тишина. На двери пахнет жареной картошкой и покоем.', '«Кто там?» «Сто грамм», — подсказывает эхо подъезда.']))

  kit.at(0, 2.35, 6.8, Math.PI, () => {
    kit.box(paint, [0, -0.02, 0.05], [0.4, 0.62, 0.1], { c: 0x6a7274, b: 0.01 })
    for (const s of [-1, 1]) kit.panel(art, [s * 0.095, 0.29, 0.102], 0.15, 0.21, { uv: meter })
    for (let k = 0; k < 4; k++) kit.box(gloss, [-0.14 + k * 0.09, 0.05, 0.1], [0.05, 0.08, 0.03], { c: k % 2 ? 0x1a1a1c : 0xd8d2c4, b: 0.005 })
  })
  kit.cable(matte, [[0.1, 2.98, 6.77], [0.14, 3.3, 6.77], [0.1, 3.6, 6.77], [0.16, 3.97, 6.77]], 0.012, 0x1c1c1e)
  kit.cable(matte, [[-0.1, 2.98, 6.77], [-0.3, 3.2, 6.77], [-0.9, 3.24, 6.77], [-1.58, 3.22, 6.77]], 0.009, 0xd8d4ca)
  kit.rod(paint, [-1.52, 0.8, 6.7], [-1.52, 6.9, 6.7], 0.022, 0xc9a02c)
  kit.rod(paint, [1.52, 0.8, 6.72], [1.52, 6.9, 6.72], 0.05, 0x7c8a78, 12)
  radiator(kit, [-1.52, 0, 0.62], 8, Math.PI / 2, 0x55785c)
  radiator(kit, [0, 2.6, 0.11], 9, 0, 0x55785c)

  const outside = kit.screen(night(), 0.8, 0.4)
  const pane = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false, vertexColors: true })
  const window = (w: number, h: number, parts: number[], tone = 0xe8e4da, view = true) => {
    if (view) kit.panel(outside, [0, h / 2 + 0.25, -1.5], w * 3.4, h * 2.6)
    kit.panel(pane, [0, h / 2, -0.06], w, h)
    for (const s of [-1, 1]) {
      kit.box(gloss, [s * (w / 2 - 0.03), 0, -0.05], [0.07, h, 0.08], { c: tone, b: 0.01 })
      kit.box(gloss, [0, s > 0 ? h - 0.06 : 0, -0.05], [w, 0.07, 0.08], { c: tone, b: 0.01 })
    }
    for (const p of parts) for (const s of [-1, 1]) kit.box(gloss, [p * w + s * 0.028, 0.04, -0.05], [0.05, h - 0.08, 0.07], { c: tone, b: 0.008 })
    kit.box(gloss, [0, -0.05, 0.06], [w + 0.2, 0.045, 0.3], { c: tone, b: 0.012 })
  }
  kit.at(0, 3.5, 0, 0, () => {
    window(1.5, 1.45, [0], 0x9db39c)
    kit.lathe(gloss, [-0.45, -0.005, 0.1], [[0, 0], [0.06, 0], [0.082, 0.13], [0.09, 0.14], [0.078, 0.14], [0.074, 0.12], [0, 0.12]], 14, { c: 0xa0522d })
    for (let k = 0; k < 9; k++) kit.cable(matte, [[-0.45, 0.1, 0.1], [-0.45 + Math.sin(k * 2.4) * 0.05, 0.28, 0.1 + Math.cos(k * 2.4) * 0.05], [-0.45 + Math.sin(k * 2.4) * 0.17, 0.24 + (k % 3) * 0.08, 0.1 + Math.cos(k * 2.4) * 0.1]], 0.006, 0x5f6a34, 6)
    kit.tube(steel, [0.42, -0.005, 0.1], 0.042, 0.042, 0.1, 14, { c: 0xb8a050 })
    for (let k = 0; k < 5; k++) kit.rod(matte, [0.42 + Math.sin(k) * 0.02, 0.06, 0.1], [0.42 + Math.sin(k * 2) * 0.05, 0.12, 0.1 + Math.cos(k * 2) * 0.05], 0.004, 0xe8dcc0, 5)
  })
  snowfall(kit, [0, 3.2, -0.8], [2.4, 2.2, 0.8])

  kit.at(0.8, 0, 0, 0, () => {
    kit.box(kit.paint(0.45, 0.4), [0, 0, 0.03], [1, 2.1, 0.06], { c: 0x4a3f38, b: 0.006 })
    for (const s of [-1, 1]) kit.box(paint, [s * 0.55, 0, 0.03], [0.1, 2.2, 0.1], { c: 0x3a332e })
    kit.box(paint, [0, 2.1, 0.03], [1.2, 0.1, 0.1], { c: 0x3a332e })
    kit.box(steel, [-0.42, 0.95, 0.07], [0.05, 0.3, 0.02], { c: 0xb9b5aa, b: 0.004 })
    kit.rod(chrome, [-0.42, 1.02, 0.12], [-0.42, 1.2, 0.12], 0.012)
    kit.box(gloss, [0.36, 1.2, 0.01], [0.09, 0.09, 0.03], { c: 0x22252a, b: 0.01 })
    kit.ball(kit.glow(3, 0.4), [0.36, 1.245, 0.045], [0.012, 0.012, 0.006], 0x22ff55)
    kit.tube(paint, [0, 2.0, 0.09], 0.02, 0.02, 0.3, 8, { roll: 1.571, c: 0x2a2624 })
  })
  kit.box(matte, [0.8, 0.002, 0.85], [0.95, 0.02, 0.6], { c: 0x24262a, b: 0.008 })
  const wet = new THREE.MeshStandardMaterial({ map: picture(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.drawImage(stain('18,14,10', -0.05, 0.25), 0, 0, w, w) }, true, false), transparent: true, opacity: 0.8, roughness: 0.12, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 })
  for (const [x, z, s] of [[0.7, 1.4, 2], [-0.6, 1.5, 1.7]]) kit.panel(wet, [x, 0.004, z], s, s, { tilt: -Math.PI / 2 })

  const lamp = (x: number, y: number, z: number, glow: THREE.Material, c: number) => {
    kit.tube(paint, [x, y - 0.03, z], 0.09, 0.09, 0.03, 16, { c: 0x9a958a })
    kit.add(glow, new THREE.SphereGeometry(0.1, 16, 8, 0, 6.283, Math.PI / 2, Math.PI / 2).scale(1, 0.75, 1), [x, y - 0.03, z], { c })
  }
  const yellow = kit.glow(4, 52)
  lamp(0.1, 2.41, 0.75, yellow, 0xffd9a0)
  lamp(0, 3.97, 5.6, yellow, 0xffe0b0)
  lamp(0, 6.9, 5.6, yellow, 0xffe6c0)
  lamp(0, 6.9, 0.8, kit.glow(3, 70), 0xffe6c0)
  kit.beams.push({ at: [0, 3.84, 5.6], to: [0, 0.5, 5.2], color: 0xffd9a0, power: 5, angle: 1.35, soft: 0.8 })

  const sled = (x: number, y: number, z: number) => kit.tilt(x, y, z, [0, 0, 1.42], () => {
    for (const s of [-1, 1]) kit.cable(steel, [[-0.38, 0.18, s * 0.15], [-0.44, 0.08, s * 0.15], [-0.32, 0, s * 0.15], [0.1, 0, s * 0.15], [0.42, 0.01, s * 0.15]], 0.011, 0x9a9ea2)
    for (let k = 0; k < 5; k++) kit.box(paint, [0, 0.17, -0.13 + k * 0.065], [0.74, 0.018, 0.045], { c: [0xc23a2a, 0xe0b23a, 0x2f6a9a, 0xe0b23a, 0xc23a2a][k], b: 0.005 })
    for (const a of [-0.25, 0.25]) for (const s of [-1, 1]) kit.rod(steel, [a, 0, s * 0.15], [a, 0.17, s * 0.13], 0.01, 0x9a9ea2)
  })
  sled(1.42, 1.44, 4.75)
  for (const [x, z, h, c] of [[-1.35, 1.95, 0.3, 0xa88452], [-1.32, 1.98, 0.22, 0xb8925c]] as const) kit.box(matte, [x, c === 0xb8925c ? 0.3 : 0, z + 0.25], [0.42, h, 0.36], { turn: c % 7 / 20, c, b: 0.005 })
  const tom = cat(kit, [-1.2, 1.02, 6.35], 2.4, { coat: 0x55534f })
  act(kit, [-1.2, 1, 6.35], 0.95, 'погладить кота', () => {
    hiss(1.8, 60, { gain: 0.9, q: 3 })
    say(pick(['Кот Прораб принимает работу: «Мрр. Гладь дальше, замечаний нет».', 'Прораб щурится. Объявление врало: не голодный, а недооценённый.', 'Кот делает вид, что платит за отопление.']))
    tom.rotation.y += 0.3
  })
  act(kit, [-1.1, 0, 1.85], 1, 'проверить почтовый ящик', chat(['Квитанция, реклама натяжных потолков и открытка: «С Новым годом! Тётя Зина. Ответ на твоё письмо 1994 года».', 'Больше писем нет. Ящик 37 приоткрыт: там живёт запасной ключ от подвала и паук Валера.']))
  act(kit, [1.1, 0, 2.4], 0.75, 'почитать объявления', chat(['«Пропал кот. Серый, толстый, наглый. Покормите: он голодный (врёт)».', '«Горячая вода 31 декабря БУДЕТ». Подчёркнуто дважды, и кто-то дописал: «Ха-ха».']))

  kit.at(0, 1, 0, 0, () => home(kit, { slab, paint, gloss, matte, steel, chrome, dark, veneer, art, window, chalk, paper: { tear, scene, faces, books, clock, labels, meter } }))
}

type Set = {
  slab: (m: THREE.Material, x: Span, y: Span, z: Span, c?: number, solid?: boolean) => void
  window: (w: number, h: number, parts: number[], tone?: number, view?: boolean) => void
  paint: THREE.Material; gloss: THREE.Material; matte: THREE.Material; steel: THREE.Material; chrome: THREE.Material; dark: THREE.Material; veneer: THREE.Material; art: THREE.Material; chalk: THREE.Material
  paper: { tear: Rect4; scene: Rect4; clock: Rect4; meter: Rect4; faces: Rect4[]; books: Rect4[]; labels: Rect4[] }
}
type Rect4 = [number, number, number, number]

function home(kit: Kit, { slab, window, paint, gloss, matte, steel, chrome, dark, veneer, art, chalk, paper }: Set) {
  const TOP = 2.65
  const floor = kit.cloth(parquet(), 1.9, 0.28)
  const lino = kit.cloth(tiles(8, ['#b9a27a', '#8a6a48'], '#6d573c', { dirt: 0.4, gap: 1 }), 1.6, 0.4)
  const gold = kit.cloth(wallpaper('#d8c08c', '#c4a566', '#ead9ae'), 1.15, 0.75)
  const hallway = kit.cloth(wallpaper('#c9b9a0', '#b09c7c', '#d9ccb4', 3), 0.62, 0.8)
  const mint = kit.cloth(wallpaper('#cfdcc6', '#a9c0a0', '#eef0d8', 6), 1.2, 0.7)
  const glaze = kit.cloth(tiles(6, ['#e8ecea'], '#a9aca6', { dirt: 0.15, gap: 3 }), 0.9, 0.12)
  const ceiling = kit.cloth(plaster('#e4ded0', 0.2), 3, 0.95)

  slab(chalk, [-3.6, 2.2], [-0.22, -0.02], [6.9, 14.8])
  slab(chalk, [-3.6, 2.2], [TOP + 0.01, 2.95], [7, 14.8])
  slab(chalk, [1.6, 2.2], [-0.1, TOP], [6.8, 10.35])
  slab(chalk, [2, 2.2], [-0.1, TOP], [10.35, 14.8])
  slab(chalk, [-3.6, -1.8], [-0.1, TOP], [6.8, 7])
  slab(chalk, [-0.12, 0], [-0.1, TOP], [7, 8.5])
  slab(chalk, [-0.12, 0], [-0.1, TOP], [9.4, 10.2])
  slab(chalk, [-0.12, 0], [2.08, TOP], [8.5, 9.4])
  slab(chalk, [-3.6, 0.15], [-0.1, TOP], [10.2, 10.35])
  slab(chalk, [1.2, 2.2], [-0.1, TOP], [10.2, 10.35])
  slab(chalk, [0.15, 1.2], [2.12, TOP], [10.2, 10.35])
  const [KW, LW]: [Span, Span] = [[8, 9.4], [-1.75, 0.35]]
  slab(chalk, [-3.6, -3.2], [-0.1, 0.9], [7, 10.2])
  slab(chalk, [-3.6, -3.2], [2.25, TOP], [7, 10.2])
  slab(chalk, [-3.6, -3.2], [0.9, 2.25], [7, KW[0]])
  slab(chalk, [-3.6, -3.2], [0.9, 2.25], [KW[1], 10.2])
  slab(chalk, [-3.6, -3.4], [-0.1, TOP], [10.35, 14.8])
  slab(chalk, [-3.4, 2], [-0.1, 0.85], [14.4, 14.8])
  slab(chalk, [-3.4, 2], [2.3, TOP], [14.4, 14.8])
  slab(chalk, [-3.4, LW[0]], [0.85, 2.3], [14.4, 14.8])
  slab(chalk, [LW[1], 2], [0.85, 2.3], [14.4, 14.8])
  slab(lino, [-3.2, 1.6], [-0.03, 0.002], [6.98, 10.22])
  slab(floor, [-3.4, 2], [-0.03, 0.002], [10.2, 14.4])
  slab(ceiling, [-3.4, 2], [TOP, TOP + 0.02], [7, 14.4], 0xffffff, false)
  const line = (m: THREE.Material, x: Span, y: Span, z: Span) => slab(m, x, y, z, 0xffffff, false)
  const t = 0.008
  line(hallway, [1.6 - t, 1.6], [0, TOP], [7, 10.2])
  line(hallway, [0, t], [0, TOP], [7, 8.5])
  line(hallway, [0, t], [0, TOP], [9.4, 10.2])
  line(hallway, [0, t], [2.08, TOP], [8.5, 9.4])
  line(hallway, [0, 0.24], [0, TOP], [7, 7 + t])
  line(hallway, [1.16, 1.6], [0, TOP], [7, 7 + t])
  line(hallway, [0.2, 1.16], [2.06, TOP], [7, 7 + t])
  line(hallway, [0, 0.15], [0, TOP], [10.2 - t, 10.2])
  line(hallway, [1.2, 1.6], [0, TOP], [10.2 - t, 10.2])
  line(hallway, [0.15, 1.2], [2.12, TOP], [10.2 - t, 10.2])
  line(mint, [-3.2, -0.12], [1.55, TOP], [7, 7 + t])
  line(glaze, [-3.2, -0.12], [0, 1.55], [7, 7 + t * 1.5])
  line(mint, [-3.2, -0.12], [0, TOP], [10.2 - t, 10.2])
  line(mint, [-0.12 - t, -0.12], [0, TOP], [7, 8.5])
  line(mint, [-0.12 - t, -0.12], [0, TOP], [9.4, 10.2])
  line(mint, [-0.12 - t, -0.12], [2.08, TOP], [8.5, 9.4])
  line(mint, [-3.2, -3.2 + t], [0, 0.88], [7, 10.2])
  line(mint, [-3.2, -3.2 + t], [2.25, TOP], [7, 10.2])
  line(mint, [-3.2, -3.2 + t], [0.88, 2.25], [7, KW[0]])
  line(mint, [-3.2, -3.2 + t], [0.88, 2.25], [KW[1], 10.2])
  line(gold, [2 - t, 2], [0, TOP], [10.35, 14.4])
  line(gold, [-3.4, -3.4 + t], [0, TOP], [10.35, 14.4])
  line(gold, [-3.4, 0.15], [0, TOP], [10.35, 10.35 + t])
  line(gold, [1.2, 2], [0, TOP], [10.35, 10.35 + t])
  line(gold, [0.15, 1.2], [2.12, TOP], [10.35, 10.35 + t])
  line(gold, [-3.4, 2], [0, 0.83], [14.4 - t, 14.4])
  line(gold, [-3.4, 2], [2.3, TOP], [14.4 - t, 14.4])
  line(gold, [-3.4, LW[0]], [0.83, 2.3], [14.4 - t, 14.4])
  line(gold, [LW[1], 2], [0.83, 2.3], [14.4 - t, 14.4])
  const skirting = (x: number, z: number, w: number, turn: number) => kit.at(x, 0, z, turn, () => {
    kit.box(paint, [0, 0, 0.014], [w, 0.075, 0.018], { c: 0x6d4022, b: 0.006 })
    kit.box(paint, [0, TOP - 0.055, 0.022], [w, 0.05, 0.035], { c: 0xefe9dc, b: 0.014 })
  })
  skirting(2, 12.4, 4.1, -Math.PI / 2)
  skirting(-3.4, 12.4, 4.1, Math.PI / 2)
  skirting(-1.6, 10.35, 3.5, 0)
  skirting(-0.7, 14.4, 5.4, Math.PI)
  skirting(1.6, 8.6, 3.2, -Math.PI / 2)
  skirting(-1.66, 10.2, 3, Math.PI)
  for (const [x, z, w, turn] of [[-0.06, 8.95, 0.9, Math.PI / 2], [0.675, 10.275, 1.05, 0]]) kit.at(x, 0, z, turn, () => {
    for (const s of [-1, 1]) kit.box(paint, [s * (w / 2 + 0.01), 0, 0], [0.08, 2.12, 0.18], { c: 0xe4dccb, b: 0.012 })
    kit.box(paint, [0, 2.06, 0], [w + 0.1, 0.08, 0.18], { c: 0xe4dccb, b: 0.012 })
  })

  const sheet = new Sheet(1024, 1024)
  const wallRug = sheet.draw(1016, 600, (g, w, h) => rug(g, w, h))
  const floorRug = sheet.draw(620, 400, (g, w, h) => rug(g, w, h, '#4a2a1c', '#3a1216'))
  const cloth = sheet.draw(380, 400, (g, w, h) => {
    g.fillStyle = '#ece4d2'
    g.fillRect(0, 0, w, h)
    for (let k = 0; k < 14; k++) for (let m = 0; m < 14; m++) {
      if ((k + m) % 2) continue
      const [x, y] = [k * 28 + 14, m * 29 + 14]
      g.fillStyle = (k * 3 + m) % 5 ? '#c23a34' : '#3a6a42'
      for (let a = 0; a < 5; a++) {
        g.beginPath()
        g.ellipse(x + Math.cos(a * 1.257) * 6, y + Math.sin(a * 1.257) * 6, 4.5, 3, a * 1.257, 0, 7)
        g.fill()
      }
    }
    soil(g, w, h, '80,60,30', 0.15, 1)
  })
  const carpet = kit.cloth(sheet.texture(), 1, 0.98)
  kit.box(carpet, [1.975, 0.95, 12.15], [0.02, 1.62, 2.75], { c: 0x3a1216 })
  kit.at(1.96, 1.76, 12.15, -Math.PI / 2, () => {
    kit.panel(carpet, [0, 0, 0], 2.74, 1.62, { uv: wallRug })
    for (let k = 0; k < 69; k++) kit.box(matte, [-1.36 + k * 0.04, -0.85, 0], [0.012, 0.05, 0.006], { c: 0xd8ccb0 })
  })
  kit.box(matte, [-0.6, 0, 12.5], [3, 0.012, 1.95], { c: 0x3a1216 })
  kit.panel(carpet, [-0.6, 0.014, 12.5], 2.98, 1.93, { uv: floorRug, tilt: -Math.PI / 2 })

  const velour = kit.cloth(weave('#7a4a34', { strength: 0.3 }), 0.35, 0.85)
  kit.at(1.96, 0, 12.15, -Math.PI / 2, () => {
    kit.solid([0, 0, 0.45], [2.1, 0.46, 0.85])
    kit.solid([0, 0, 0.12], [2.1, 0.9, 0.22])
    kit.box(velour, [0, 0.1, 0.46], [2.02, 0.2, 0.8], { b: 0.03, c: 0xb09080 })
    for (const s of [-1, 1]) {
      kit.box(velour, [s * 0.5, 0.28, 0.5], [0.98, 0.19, 0.74], { b: 0.06 })
      kit.box(velour, [s * 0.5, 0.42, 0.17], [0.98, 0.5, 0.2], { b: 0.07, tilt: -0.14 })
      kit.box(velour, [s * 1.08, 0.08, 0.46], [0.17, 0.52, 0.84], { b: 0.05, c: 0xc8a898 })
      kit.box(dark, [s * 1.08, 0.6, 0.48], [0.18, 0.025, 0.78], { b: 0.01 })
    }
    kit.box(velour, [-0.72, 0.48, 0.42], [0.42, 0.4, 0.14], { b: 0.065, tilt: -0.5, turn: 0.3, c: 0xd8c070 })
    kit.box(velour, [0.7, 0.48, 0.4], [0.4, 0.38, 0.14], { b: 0.065, tilt: -0.45, turn: -0.35, c: 0x70a090 })
    const plaid = kit.paint(0.98)
    for (let k = 0; k < 9; k++) kit.box(plaid, [0.15 + k * 0.062, 0.465, 0.52], [0.062, 0.022, 0.78], { c: [0x8a1f2a, 0x1f2f4a, 0xd8ccb0][k % 3], b: 0.004 })
  })

  const crystal = new THREE.MeshStandardMaterial({ color: 0xdfe9ee, roughness: 0.05, metalness: 0.25, transparent: true, opacity: 0.42, vertexColors: true, depthWrite: false })
  const goblet = (x: number, y: number, z: number, s: number, m: THREE.Material = crystal, c = 0xffffff) => kit.lathe(m, [x, y, z], ([[0, 0], [0.035, 0], [0.032, 0.006], [0.006, 0.014], [0.005, 0.06], [0.012, 0.072], [0.034, 0.1], [0.036, 0.14], [0.031, 0.17]] as [number, number][]).map(([a, b]) => [a * s, b * s]), 10, { c })
  const vase = (x: number, y: number, z: number, s: number, m: THREE.Material = crystal, c = 0xffffff) => kit.lathe(m, [x, y, z], ([[0, 0], [0.05, 0], [0.055, 0.02], [0.035, 0.07], [0.07, 0.16], [0.085, 0.25], [0.105, 0.28]] as [number, number][]).map(([a, b]) => [a * s, b * s]), 14, { c })
  kit.at(-3.39, 0, 12.0, Math.PI / 2, () => {
    kit.solid([0, 0, 0.24], [3.3, 2.25, 0.46])
    const D = 0.44
    kit.box(dark, [0, 0, D / 2], [3.26, 0.09, D - 0.04], { c: 0x9a8a80 })
    for (const x of [-1.63, -0.82, 0.4, 1.63]) kit.box(dark, [x, 0.09, D / 2], [0.022, 2.12, D], { b: 0.003 })
    for (const y of [0.09, 0.78, 2.19]) kit.box(dark, [0, y, D / 2], [3.26, 0.022, D], { b: 0.003 })
    kit.box(dark, [0, 0.09, 0.012], [3.26, 2.1, 0.02], { c: 0xb0a090 })
    const front = (x: number, w: number, y: number, h: number) => {
      kit.box(dark, [x, y, D + 0.008], [w - 0.01, h, 0.018], { b: 0.005 })
      kit.box(dark, [x, y + 0.05, D + 0.02], [w - 0.11, h - 0.1, 0.008], { b: 0.003, c: 0xd0b0a0 })
      kit.ball(steel, [x + w * 0.36, y + h * 0.5, D + 0.035], 0.012, 0xd8b060, 8)
    }
    for (const x of [-1.43, -1.02, 0.6, 1.02, 1.43]) front(x, x === 0.6 ? 0.4 : 0.41, 0.12, 0.65)
    for (const x of [-0.51, -0.21, 0.1]) for (const y of [0.12, 0.34, 0.56]) front(x, 0.31, y, 0.2)
    for (const x of [1.02, 1.43]) front(x, 0.41, 0.82, 1.36)
    for (const y of [1.22, 1.55, 1.88]) kit.box(pane2, [-1.225, y, D / 2], [0.79, 0.008, D - 0.06])
    for (const x of [-1.42, -1.03]) kit.panel(pane2, [x, 1.5, D - 0.01], 0.39, 1.35)
    kit.box(steel, [-1.225, 0.8, D], [0.008, 1.38, 0.014], { c: 0xd8b060 })
    for (let r = 0; r < 4; r++) for (let k = 0; k < (r === 3 ? 4 : 6); k++) {
      const [x, y] = [-1.55 + k * (r === 3 ? 0.21 : 0.13), [0.805, 1.23, 1.56, 1.89][r]]
      if (r === 3) vase(x, y, 0.2, 0.78)
      else if (r === 1) {
        kit.lathe(gloss, [x, y, 0.24], [[0, 0], [0.02, 0], [0.038, 0.03], [0.042, 0.06], [0.04, 0.06], [0.035, 0.03], [0, 0.01]], 12, { c: 0xf2efe6 })
        kit.add(gloss, new THREE.TorusGeometry(0.0405, 0.0025, 4, 14).rotateX(1.571), [x, y + 0.058, 0.24], { c: 0xc89a3a })
        kit.lathe(gloss, [x, y, 0.1], [[0, 0.0], [0.01, 0.02], [0.05, 0.075], [0.052, 0.08], [0, 0.1]], 12, { c: 0x2a4a9a, tilt: 1.35 })
      } else {
        goblet(x, y, 0.28, 1)
        goblet(x + 0.05, y, 0.14, 1.15)
      }
    }
    for (const [y, n] of [[1.62, 0], [1.93, 1]] as const) {
      kit.box(dark, [-0.21, y - 0.02, D / 2 - 0.05], [1.2, 0.02, D - 0.1])
      kit.box(matte, [-0.21, y, 0.2], [1.1, 0.24, 0.24], { c: 0x3a2a20 })
      kit.panel(art, [-0.21, y + 0.12, 0.322], 1.1, 0.24, { uv: paper.books[n] })
    }
    kit.box(gloss, [-0.21, 0.802, 0.24], [0.5, 0.03, 0.2], { c: 0x121214, b: 0.008 })
    kit.box(gloss, [-0.21, 0.86, 0.26], [1.06, 0.63, 0.04], { c: 0x0c0c0e, b: 0.008 })
    kit.box(gloss, [-0.21, 0.82, 0.24], [0.1, 0.06, 0.03], { c: 0x121214 })
    kit.box(art, [0.28, 0.8, 0.38], [0.05, 0.02, 0.15], { c: 0x222222 })
    kit.lathe(gloss, [0.34, 0.8, 0.2], [[0, 0], [0.03, 0], [0.035, 0.05], [0.02, 0.09], [0.028, 0.12], [0.015, 0.16], [0, 0.17]], 10, { c: 0xd89a3a })
    vase(1.25, 2.21, 0.22, 1.25, gloss, 0x2a4a9a)
    kit.box(matte, [-1.2, 2.21, 0.22], [0.6, 0.18, 0.3], { c: 0xa88452, b: 0.005 })
    kit.box(matte, [-0.4, 2.21, 0.22], [0.5, 0.13, 0.32], { c: 0x3f5a6a, b: 0.02 })
  })

  const show = document.createElement('canvas')
  show.width = 320
  show.height = 192
  const g = show.getContext('2d')!
  const film = new THREE.CanvasTexture(show)
  film.colorSpace = THREE.SRGBColorSpace
  const telly = kit.screen(film, 1.5)
  let power = true
  const flakes = Array.from({ length: 46 }, () => [Math.random() * 320, Math.random() * 192, 0.5 + Math.random()])
  let shown = -1
  const drawShow = (time: number) => {
    if (Math.floor(time * 12) === shown) return
    shown = Math.floor(time * 12)
    film.needsUpdate = true
    if (!power) {
      g.fillStyle = '#050506'
      g.fillRect(0, 0, 320, 192)
      return
    }
    const part = Math.floor(time / 9) % 3
    const sky = g.createLinearGradient(0, 0, 0, 192)
    for (const [k, c] of (part === 0 ? [[0, '#0b1a5a'], [1, '#3a4fc0']] : part === 1 ? [[0, '#5a0f2a'], [1, '#d8792a']] : [[0, '#123a3a'], [1, '#2a9a8a']]) as [number, string][]) sky.addColorStop(k, c)
    g.fillStyle = sky
    g.fillRect(0, 0, 320, 192)
    if (part === 0) {
      g.fillStyle = '#8a1f1f'
      g.fillRect(130, 60, 60, 110)
      g.fillStyle = '#b5382a'
      g.beginPath()
      g.moveTo(134, 60)
      g.lineTo(160, 14)
      g.lineTo(186, 60)
      g.fill()
      g.fillStyle = '#ffd24a'
      g.beginPath()
      g.arc(160, 84, 20, 0, 7)
      g.fill()
      g.fillRect(157, 4, 6, 10)
      g.strokeStyle = '#1a1208'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(160, 84)
      g.lineTo(160 + Math.sin(-0.1) * 15, 84 - Math.cos(0.1) * 15)
      g.moveTo(160, 84)
      g.lineTo(157, 72)
      g.stroke()
      g.fillStyle = '#dfe6f8'
      g.fillRect(0, 168, 320, 24)
    } else {
      for (let k = 0; k < 3; k++) {
        const x = part === 1 ? 90 + k * 70 : 160 + (k - 1) * 90
        const y = 120 + Math.abs(Math.sin(time * 5 + k)) * -12
        g.fillStyle = ['#e8d8f0', '#1a1a2a', '#d8b02a'][k]
        g.beginPath()
        g.moveTo(x - 26, 192)
        g.lineTo(x - 15, y)
        g.lineTo(x + 15, y)
        g.lineTo(x + 26, 192)
        g.fill()
        g.fillStyle = '#e8b890'
        g.beginPath()
        g.arc(x, y - 16, 13, 0, 7)
        g.fill()
        g.fillStyle = ['#d8a03a', '#1a120c', '#5a2a14'][k]
        g.beginPath()
        g.arc(x, y - 21, 13, 3.1, 6.3)
        g.fill()
        g.strokeStyle = '#e8b890'
        g.lineWidth = 6
        g.beginPath()
        g.moveTo(x + 13, y + 8)
        g.lineTo(x + 30, y - 6 + Math.sin(time * 6 + k) * 14)
        g.stroke()
      }
      for (let k = 0; k < 6; k++) {
        g.fillStyle = `hsla(${(time * 60 + k * 60) % 360},90%,65%,.25)`
        g.beginPath()
        g.moveTo(k * 64, 0)
        g.lineTo(k * 64 + Math.sin(time + k) * 90 - 30, 192)
        g.lineTo(k * 64 + Math.sin(time + k) * 90 + 30, 192)
        g.fill()
      }
    }
    g.fillStyle = '#fff'
    for (const f of flakes) {
      f[1] = (f[1] + f[2] * 2) % 192
      g.fillRect(f[0] + Math.sin(time + f[2] * 9) * 5, f[1], 2, 2)
    }
    g.fillStyle = 'rgba(10,14,40,.75)'
    g.fillRect(0, 164, 320, 28)
    print(g, ['ДО НОВОГО ГОДА 00:04:27', 'НОВОГОДНИЙ ОГОНЁК', 'ПОЁТ ВЕСЬ ХИММАШ'][part], 160, 179, 17, '#ffe9a0', { fit: 300 })
  }
  drawShow(0)
  kit.at(-3.39, 0, 12.0, Math.PI / 2, () => kit.panel(telly, [-0.21, 1.175, 0.284], 1.02, 0.58))
  kit.bulbs.push({ at: [-2.7, 2.2, 12.2], color: 0x7f9cff, power: 1.2, reach: 4.5 })
  const beam = kit.bulbs[0]
  kit.ticks.push((_, time) => {
    drawShow(time)
    beam.power = power ? 1.1 + Math.sin(time * 7) * 0.12 + Math.sin(time * 2.3) * 0.2 : 0
  })
  act(kit, [-2.5, 0, 12.1], 1, 'щёлкнуть телевизор', () => {
    power = !power
    shown = -1
    hiss(0.12, 3000, { gain: 0.3 })
    if (power) tone([[note('G4'), 0, 0.3], [note('C5'), 0.2, 0.3], [note('E5'), 0.4, 0.3], [note('G5'), 0.6, 0.7]], { gain: 0.07 })
    say(power ? 'До Нового года четыре минуты. Уже два часа как четыре минуты.' : 'Тишина. Слышно, как в сорок третьей режут салат.')
  })

  const snowy = (x: number, z: number, turn: number, w: number, h: number, parts: number[]) => kit.at(x, 0.9, z, turn, () => window(w, h, parts))
  kit.at((LW[0] + LW[1]) / 2, 0.85, 14.4, Math.PI, () => window(LW[1] - LW[0], 1.45, [-0.17, 0.2]))
  snowy(-3.2, (KW[0] + KW[1]) / 2, Math.PI / 2, KW[1] - KW[0], 1.35, [0.1])
  snowfall(kit, [-0.7, 1.6, 15.2], [3.4, 2.3, 0.9])
  snowfall(kit, [-4, 1.6, 8.7], [0.9, 2.2, 2.4])
  radiator(kit, [-0.7, 0, 14.31], 12, Math.PI, 0xe8e2d4)
  radiator(kit, [-3.1, 0, 9.1], 7, Math.PI / 2, 0xe8e2d4)
  const tulle = new THREE.MeshStandardMaterial({ map: picture(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w)
    g.fillStyle = 'rgba(255,255,255,.34)'
    for (let k = 0; k < 256; k += 4) { g.fillRect(k, 0, 1.6, w); g.fillRect(0, k, w, 1.6) }
    g.fillStyle = 'rgba(255,255,255,.75)'
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let a = 0; a < 6; a++) {
      g.beginPath()
      g.ellipse(x * 64 + 32 + Math.cos(a * 1.047) * 11 + (y % 2) * 32, y * 64 + 32 + Math.sin(a * 1.047) * 11, 9, 4, a * 1.047, 0, 7)
      g.fill()
    }
  }), transparent: true, opacity: 0.8, roughness: 0.9, side: THREE.DoubleSide, vertexColors: true, depthWrite: false })
  const drape = kit.cloth(weave('#7d2f34', { strength: 0.2 }), 0.4, 0.85, { side: THREE.DoubleSide })
  curtain(kit, tulle, [-0.7, 0.12, 14.16], 2.5, 2.38, 15, 0.025, { turn: Math.PI, tile: [5, 5] })
  for (const s of [-1, 1]) curtain(kit, drape, [-0.7 + s * 1.36, 0.05, 14.13], 0.5, 2.46, 5, 0.05, { turn: Math.PI, tile: [2, 7] })
  kit.rod(kit.paint(0.3, 0.6), [-2.4, 2.53, 14.13], [1, 2.53, 14.13], 0.016, 0xb08a4a, 10)
  const gingham = kit.cloth(tiles(8, ['#e9e2d0', '#c8574a'], '#dcb0a0', { gap: 0, dirt: 0.05 }), 0.5, 0.9, { side: THREE.DoubleSide })
  for (const s of [-1, 1]) curtain(kit, gingham, [-3.08, 1.18, 8.7 + s * 0.52], 0.42, 1.3, 4, 0.03, { turn: Math.PI / 2, tile: [2, 5] })
  curtain(kit, gingham, [-3.05, 2.28, 8.7], 1.6, 0.24, 13, 0.02, { turn: Math.PI / 2, tile: [6, 1] })
  kit.rod(paint, [-3.07, 2.5, 7.85], [-3.07, 2.5, 9.55], 0.012, 0xe8e2d4)

  const garlandState = fir(kit, [1.32, 0, 13.7], 2.05, { glow: 4 })
  kit.solid([1.32, 0, 13.7], [0.7, 2, 0.7])
  kit.lathe(matte, [1.32, 0, 13.7], [[0.3, 0], [0.32, 0.03], [0.24, 0.1], [0.12, 0.16], [0, 0.17]], 18, { c: 0xe6e8ee })
  for (const [x, z, s, c, r] of [[0.92, 13.45, 0.24, 0xc21a22, 0x1], [1.62, 13.25, 0.3, 0x1f5a8a, 0x2], [1.2, 13.2, 0.18, 0x2f7a3e, 0x3]]) {
    kit.box(gloss, [x, 0, z], [s, s * 0.7, s * 0.8], { c, b: 0.006, turn: r })
    kit.box(gloss, [x, -0.002, z], [s * 0.14, s * 0.7 + 0.006, s * 0.8 + 0.004], { c: 0xe8c860, turn: r })
    kit.box(gloss, [x, -0.002, z], [s + 0.004, s * 0.7 + 0.006, s * 0.13], { c: 0xe8c860, turn: r })
  }
  act(kit, [1.32, 0, 13.5], 1, 'переключить гирлянду', () => {
    garlandState.mode = (garlandState.mode + 1) % 3
    say(['Режим «романтика».', 'Режим «дискотека в ДК, 1998».', 'Режим «пробки вот-вот выбьет».'][garlandState.mode], 3)
  })
  const tinsel: XYZ[] = []
  for (let k = 0; k <= 60; k++) tinsel.push([-2.35 + (k / 60) * 3.3, 2.44 - Math.abs(Math.sin((k / 60) * 9.42)) * 0.16, 14.02])
  lights(kit, tinsel, { size: 0.011, power: 5, colors: [0xffb14a, 0xffd890, 0xff9a3a], mode: 0 })

  kit.at(-0.6, 0, 12.45, 0, () => {
    kit.solid([0, 0, 0], [1.5, 0.76, 0.84])
    kit.box(veneer, [0, 0.72, 0], [1.5, 0.03, 0.84], { b: 0.008 })
    for (const x of [-0.68, 0.68]) for (const z of [-0.35, 0.35]) kit.box(veneer, [x, 0, z], [0.05, 0.72, 0.05])
    kit.box(carpet, [0, 0.751, 0], [1.56, 0.006, 0.9], { c: 0xece4d2 })
    kit.panel(carpet, [0, 0.76, 0], 1.55, 0.89, { uv: cloth, tilt: -Math.PI / 2 })
    for (const s of [-1, 1]) {
      kit.panel(carpet, [0, 0.64, s * 0.452], 1.56, 0.24, { uv: [cloth[0], cloth[1], cloth[2], cloth[1] + (cloth[3] - cloth[1]) * 0.27], turn: s > 0 ? 0 : Math.PI })
      kit.panel(carpet, [s * 0.782, 0.64, 0], 0.9, 0.24, { uv: [cloth[0], cloth[1], cloth[2] - 0.12, cloth[1] + (cloth[3] - cloth[1]) * 0.27], turn: (s * Math.PI) / 2 })
    }
    const Y = 0.762
    const plate = (x: number, z: number, r = 0.115, c = 0xf4f1ea) => {
      kit.lathe(gloss, [x, Y, z], [[0, 0.004], [r * 0.6, 0.004], [r, 0.018], [r, 0.022], [r * 0.62, 0.01], [0, 0.009]], 22, { c })
      kit.add(gloss, new THREE.TorusGeometry(r * 0.98, 0.0022, 4, 26).rotateX(1.571), [x, Y + 0.0215, z], { c: 0xc89a3a })
    }
    for (const [x, z] of [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3], [0, 0.31]]) {
      plate(x, z)
      const s = Math.sign(z)
      kit.box(chrome, [x + 0.145, Y, z], [0.013, 0.004, 0.17], { c: 0xd8dade })
      kit.box(chrome, [x + 0.145, Y, z - s * 0.075], [0.022, 0.004, 0.045], { c: 0xd8dade, b: 0.002 })
      goblet(x + 0.1, Y, z - s * 0.14, 0.95)
      kit.lathe(kit.paint(0.08), [x + 0.1, Y + 0.075, z - s * 0.14], [[0, 0], [0.024, 0.014], [0.031, 0.036], [0, 0.037]], 10, { c: 0xc9a04a })
    }
    const bowl = (x: number, z: number, r: number, m: THREE.Material = crystal, c = 0xffffff) => kit.lathe(m, [x, Y, z], [[0, 0], [r * 0.5, 0], [r * 0.9, r * 0.45], [r, r * 0.7], [r * 0.96, r * 0.7], [r * 0.84, r * 0.45], [0, r * 0.1]], 20, { c })
    const roll = kit.roll
    bowl(-0.1, -0.02, 0.15)
    for (let k = 0; k < 330; k++) {
      const a = roll() * 6.283
      const d = Math.sqrt(roll()) * 0.125
      kit.box(matte, [-0.1 + Math.cos(a) * d, Y + 0.05 + (1 - (d / 0.13) ** 2) * 0.075 - roll() * 0.02, -0.02 + Math.sin(a) * d], [0.012, 0.011, 0.012], { turn: roll() * 3, tilt: roll(), c: [0xf0e6b8, 0xf4efd8, 0x5f9a3a, 0xe07a2a, 0xe8a0a0, 0xf4efd8][k % 6] })
    }
    kit.ball(matte, [-0.1, Y + 0.075, -0.02], [0.12, 0.05, 0.12], 0xe9dfb8, 16)
    bowl(0.27, 0.02, 0.13)
    for (let k = 0; k < 17; k++) {
      const layer = k < 9 ? 0 : k < 14 ? 1 : 2
      const a = k * 2.4
      const d = [0.075, 0.045, 0.014][layer]
      kit.ball(kit.paint(0.45), [0.27 + Math.cos(a) * d, Y + 0.075 + layer * 0.042, 0.02 + Math.sin(a) * d], [0.029, 0.0255, 0.029], [0xf0781a, 0xf5861f, 0xe96c12][k % 3], 12)
      kit.ball(matte, [0.27 + Math.cos(a) * d, Y + 0.1005 + layer * 0.042, 0.02 + Math.sin(a) * d], [0.004, 0.002, 0.004], 0x4a6a2a, 6)
    }
    kit.box(gloss, [-0.52, Y, 0.0], [0.26, 0.014, 0.17], { c: 0xf4f1ea, b: 0.01 })
    for (const [k, c] of [[0, 0xe8c8b8], [1, 0xf4efe0], [2, 0xe07a2a], [3, 0x8a1a4a]]) kit.box(matte, [-0.52, Y + 0.014 + k * 0.013, 0], [0.22 - k * 0.012, 0.014, 0.13 - k * 0.012], { c, b: 0.005 })
    kit.box(gloss, [0.55, Y, 0.03], [0.24, 0.012, 0.17], { c: 0xe9eef2, b: 0.01 })
    for (let k = 0; k < 6; k++) {
      const [x, z] = [0.48 + (k % 3) * 0.072, -0.01 + Math.floor(k / 3) * 0.08]
      kit.box(matte, [x, Y + 0.012, z], [0.058, 0.014, 0.062], { c: 0xe0b878, b: 0.005 })
      kit.box(matte, [x, Y + 0.026, z], [0.05, 0.004, 0.054], { c: 0xf6ecb0 })
      kit.box(kit.paint(0.15), [x, Y + 0.03, z], [0.042, 0.008, 0.046], { c: 0xe0421a, b: 0.004 })
    }
    const bottle = (x: number, z: number, h: number, r: number, c: number, cap: number, label: Rect4 | null) => {
      kit.lathe(kit.paint(0.08), [x, Y, z], ([[0, 0], [r, 0.004], [r, h * 0.52], [r * 0.4, h * 0.72], [r * 0.34, h * 0.76]] as [number, number][]), 18, { c })
      kit.lathe(kit.paint(0.3, 0.6), [x, Y + h * 0.7, z], [[r * 0.44, 0], [r * 0.38, h * 0.08], [r * 0.42, h * 0.26], [r * 0.36, h * 0.3], [0, h * 0.3]], 14, { c: cap })
      if (label) kit.add(art, new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * 0.26, 14, 1, true, -1.1, 2.2), [x, Y + h * 0.27, z], { uv: label, turn: Math.PI })
    }
    bottle(0.02, -0.24, 0.32, 0.043, 0x1f3a22, 0xd8b04a, paper.labels[2])
    bottle(-0.26, 0.2, 0.29, 0.036, 0xdfe6ea, 0xc21a22, paper.labels[3])
    kit.tube(kit.paint(0.25, 0.7), [0.2, Y, -0.22], 0.05, 0.05, 0.026, 18, { c: 0xc8a04a })
    kit.panel(art, [0.2, Y + 0.0275, -0.22], 0.066, 0.044, { uv: paper.labels[0], tilt: -Math.PI / 2 })
    const star = (x: number, z: number, turn: number) => {
      kit.at(x, 0, z, turn, () => {
        kit.box(veneer, [0, 0.42, 0], [0.4, 0.035, 0.38], { b: 0.01 })
        for (const a of [-0.17, 0.17]) for (const b of [-0.16, 0.16]) kit.box(veneer, [a, 0, b], [0.032, b < 0 ? 0.88 : 0.42, 0.032], { b: 0.004 })
        for (const y of [0.55, 0.68, 0.8]) kit.box(veneer, [0, y, -0.165], [0.33, 0.06, 0.014], { b: 0.004 })
        kit.box(velour, [0, 0.455, 0.01], [0.37, 0.035, 0.34], { b: 0.014, c: 0xc89070 })
      })
      kit.solid([x, 0, z], [0.38, 0.8, 0.38])
    }
    star(-0.45, -0.68, 0.05)
    star(0.42, -0.72, -0.14)
    star(-0.42, 0.72, Math.PI + 0.1)
  })
  act(kit, [-0.35, 0, 12.45], 1.35, 'взять мандарин', chat(['Мандарин пахнет ёлкой, детством и абхазской таможней.', 'Второй мандарин. Диатез подождёт до января.', 'Третий, и бабушка уже кладёт тебе с собой.']))
  act(kit, [-1.05, 0, 12.45], 1.1, 'попробовать оливье', chat(['Горошек, колбаса, майонез. Рецепт не менялся с пуска первого цеха.', 'Положили ещё. Ты не просил. Это не обсуждается.']))

  const chandelier = (x: number, z: number) => {
    const brass = kit.paint(0.25, 0.85)
    kit.rod(brass, [x, TOP, z], [x, 2.28, z], 0.008, 0xc89a4a)
    kit.lathe(brass, [x, 2.2, z], [[0, 0], [0.03, 0.02], [0.05, 0.05], [0.02, 0.09], [0.012, 0.12]], 12, { c: 0xc89a4a })
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.283
      const [p, q] = [x + Math.cos(a) * 0.24, z + Math.sin(a) * 0.24]
      kit.cable(brass, [[x, 2.25, z], [x + Math.cos(a) * 0.12, 2.18, z + Math.sin(a) * 0.12], [p, 2.24, q]], 0.006, 0xc89a4a, 8)
      kit.lathe(kit.glow(1.9, 24), [p, 2.23, q], [[0.02, 0], [0.05, 0.03], [0.066, 0.08], [0.058, 0.12]], 12, { c: 0xffdfb0 })
      for (let i = 0; i < 6; i++) kit.ball(crystal, [p + Math.cos(i) * 0.05, 2.2 - (i % 2) * 0.015, q + Math.sin(i) * 0.05], [0.007, 0.016, 0.007], 0xffffff, 6)
    }
  }
  chandelier(-0.6, 12.45)
  kit.beams.unshift({ at: [-0.6, 3.05, 12.45], to: [-0.6, 0.9, 12.45], color: 0xffdcb0, power: 2.1, angle: 1.36, soft: 0.7 })

  kit.at(-2.75, 0, 13.85, 2.5, () => {
    kit.solid([0, 0, 0], [0.75, 0.85, 0.75])
    kit.box(velour, [0, 0.12, 0.03], [0.6, 0.28, 0.62], { b: 0.05, c: 0xa8c0a0 })
    kit.box(velour, [0, 0.3, -0.26], [0.62, 0.62, 0.17], { b: 0.07, c: 0xa8c0a0, tilt: -0.15 })
    for (const s of [-1, 1]) {
      kit.box(velour, [s * 0.35, 0.1, 0.02], [0.12, 0.44, 0.64], { b: 0.045, c: 0x98b090 })
      kit.box(dark, [s * 0.35, 0.54, 0.03], [0.1, 0.02, 0.5], { b: 0.008 })
    }
    kit.box(matte, [0, 0.41, 0.06], [0.3, 0.05, 0.26], { c: 0xb8a8c8, b: 0.02, turn: 0.2 })
    for (let k = 0; k < 2; k++) kit.rod(steel, [-0.1 + k * 0.03, 0.46, -0.05], [0.12 - k * 0.12, 0.5, 0.18], 0.003, 0xd0d4d8, 5)
    kit.ball(matte, [0.12, 0.5, 0.12], 0.045, 0xc84a5a, 12)
  })

  kit.at(-1.6, 0, 10.36, 0, () => {
    frame(kit, art, paper.scene, [0, 1.62, 0], 0.92, 0.6, { border: 0.055, c: 0xb08a4a, metal: true })
    paper.faces.forEach((face, k) => frame(kit, art, face, [0.86 + k * 0.3, 1.52 + (k % 2) * 0.2, 0], 0.17, 0.23, { border: 0.022 }))
    kit.box(dark, [-1.05, 1.35, 0.07], [0.32, 0.62, 0.13], { b: 0.012 })
    kit.panel(art, [-1.05, 1.8, 0.137], 0.22, 0.22, { uv: paper.clock })
    const swinging = kit.part([-1.05, 1.62, 0.145], (k) => {
      k.rod(chrome, [0, 0, 0], [0, -0.17, 0], 0.003, 0xd8b060)
      k.add(chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.006, 16).rotateX(1.571), [0, -0.18, 0], { c: 0xd8b060 })
    })
    kit.ticks.push((_, time) => { swinging.rotation.z = Math.sin(time * 4.4) * 0.22 })
    kit.box(veneer, [0, 0, 0.24], [1.15, 0.7, 0.4], { b: 0.008, solid: true })
    for (const s of [-1, 1]) kit.box(veneer, [s * 0.28, 0.06, 0.445], [0.54, 0.6, 0.016], { b: 0.004, c: 0xe0c0a0 })
    kit.box(pane2, [-0.15, 0.71, 0.24], [0.7, 0.4, 0.3])
    kit.box(kit.paint(0.05), [-0.15, 0.72, 0.24], [0.68, 0.33, 0.28], { c: 0x0f3a42 })
    kit.box(kit.glow(1.6, 2), [-0.15, 1.115, 0.24], [0.6, 0.012, 0.05], { c: 0xc8f0ff })
    kit.box(gloss, [-0.15, 1.11, 0.24], [0.72, 0.05, 0.32], { c: 0x1a1a1c, b: 0.01 })
    kit.lathe(gloss, [0.42, 0.7, 0.2], [[0, 0], [0.05, 0], [0.012, 0.03], [0.012, 0.22], [0, 0.22]], 12, { c: 0x8a5a2a })
    kit.lathe(kit.glow(1.1, 4), [0.42, 0.89, 0.2], [[0.12, 0], [0.07, 0.16]], 18, { c: 0xff9a50 })
  })

  kit.at(-1.66, 0, 7.02, 0, () => {
    const enamel = kit.paint(0.16)
    kit.solid([0, 0, 0.3], [2.98, 0.92, 0.6])
    kit.box(enamel, [1.15, 0.02, 0.31], [0.6, 1.62, 0.6], { b: 0.07, c: 0xeae6da })
    kit.solid([1.15, 0, 0.31], [0.6, 1.65, 0.6])
    kit.box(chrome, [0.93, 0.95, 0.625], [0.03, 0.2, 0.04], { b: 0.012, c: 0xd8dade })
    kit.box(gloss, [1.15, 1.42, 0.612], [0.2, 0.05, 0.012], { c: 0x9a1f24, b: 0.004 })
    kit.box(matte, [1.15, 0.52, 0.609], [0.59, 0.008, 0.008], { c: 0x8a867c })
    for (const [x, y, c] of [[1.05, 1.2, 0xd8a02a], [1.28, 1.16, 0x2a7a4a], [1.22, 1.3, 0x2a4a9a], [1.3, 0.8, 0xc23a2a]]) kit.box(gloss, [x, y, 0.614], [0.055, 0.045, 0.008], { c, b: 0.003, turn: 0.04 })
    kit.panel(art, [1.12, 1.03, 0.614], 0.1, 0.13, { uv: paper.faces[2] })
    kit.box(gloss, [1.15, 1.64, 0.3], [0.46, 0.26, 0.34], { c: 0xe2ded4, b: 0.012 })
    kit.box(gloss, [1.09, 1.67, 0.472], [0.3, 0.2, 0.008], { c: 0x101214 })
    kit.box(enamel, [0.5, 0.02, 0.3], [0.52, 0.84, 0.56], { b: 0.01, c: 0xf0eee6 })
    kit.box(kit.paint(0.1), [0.5, 0.28, 0.585], [0.42, 0.3, 0.012], { c: 0x17181a, b: 0.004 })
    kit.rod(chrome, [0.3, 0.64, 0.61], [0.7, 0.64, 0.61], 0.01, 0xd8dade)
    for (let k = 0; k < 5; k++) kit.add(gloss, new THREE.CylinderGeometry(0.02, 0.022, 0.03, 12).rotateX(1.571), [0.32 + k * 0.09, 0.75, 0.595], { c: 0x1a1a1c })
    kit.box(gloss, [0.5, 0.86, 0.3], [0.52, 0.012, 0.56], { c: 0x2a2c2e, b: 0.004 })
    for (const x of [0.37, 0.63]) for (const z of [0.18, 0.42]) {
      kit.add(steel, new THREE.TorusGeometry(0.045, 0.009, 6, 18).rotateX(1.571), [x, 0.88, z], { c: 0x3a3a3c })
      for (let a = 0; a < 4; a++) kit.box(steel, [x, 0.885, z], [0.21, 0.01, 0.01], { turn: a * 0.785, c: 0x1c1c1e })
    }
    for (let a = 0; a < 18; a++) kit.add(kit.glow(3, 1), new THREE.ConeGeometry(0.006, 0.02, 5), [0.37 + Math.cos(a * 0.349) * 0.052, 0.888, 0.42 + Math.sin(a * 0.349) * 0.052], { c: 0x3a7aff })
    kit.lathe(enamel, [0.37, 0.897, 0.42], [[0, 0], [0.095, 0], [0.1, 0.03], [0.09, 0.1], [0.055, 0.14], [0.05, 0.145], [0.03, 0.16], [0, 0.165]], 20, { c: 0xb3241f })
    kit.ball(gloss, [0.37, 1.072, 0.42], 0.014, 0x141416)
    kit.cable(enamel, [[0.45, 0.96, 0.42], [0.5, 0.98, 0.42], [0.53, 1.03, 0.42]], 0.014, 0xb3241f, 8)
    kit.cable(steel, [[0.29, 1.03, 0.42], [0.31, 1.13, 0.42], [0.43, 1.13, 0.42], [0.45, 1.03, 0.42]], 0.006, 0x1c1c1e, 12)
    for (const x of [0.33, 0.39]) kit.ball(gloss, [x, 0.98, 0.517], [0.012, 0.012, 0.004], 0xf4efe0, 6)
    kit.tube(kit.paint(0.3, 0.6), [0.63, 0.897, 0.18], 0.1, 0.1, 0.13, 22, { c: 0xb8bcc0 })
    kit.tube(kit.paint(0.3, 0.6), [0.63, 1.027, 0.18], 0.102, 0.03, 0.02, 22, { c: 0xc8ccd0 })
    const cup = (x: number, w: number, y: number, h: number, d: number, c = 0xe6ddc6) => {
      kit.box(paint, [x, y, d / 2], [w, h, d], { c: 0xd2c8b0 })
      kit.box(paint, [x, y + 0.01, d + 0.008], [w - 0.012, h - 0.02, 0.016], { c, b: 0.004 })
      kit.box(chrome, [x + w * 0.32, y + (y > 1 ? 0.08 : h - 0.16), d + 0.024], [0.012, 0.09, 0.014], { c: 0xc8ccd0, b: 0.003 })
    }
    cup(0, 0.44, 0.06, 0.78, 0.54)
    cup(-0.44, 0.44, 0.06, 0.78, 0.54)
    cup(-0.95, 0.52, 0.06, 0.78, 0.54)
    kit.box(dark, [-0.48, 0.84, 0.29], [1.48, 0.035, 0.6], { b: 0.01, c: 0xe8d8c8 })
    kit.box(steel, [-0.05, 0.856, 0.3], [0.46, 0.024, 0.42], { c: 0xc4c8cc, b: 0.008 })
    kit.box(steel, [-0.05, 0.861, 0.3], [0.36, 0.021, 0.32], { c: 0x4a4e52 })
    kit.cable(chrome, [[-0.05, 0.88, 0.1], [-0.05, 1.12, 0.1], [-0.05, 1.18, 0.2], [-0.05, 1.12, 0.29]], 0.011, 0xd8dade)
    for (const x of [0.52, 0, -0.44, -0.95]) if (x < 0.4 && x < -0.2) cup(x, x === -0.95 ? 0.52 : 0.44, 1.55, 0.72, 0.3)
    kit.box(enamel, [0, 1.42, 0.13], [0.36, 0.72, 0.24], { b: 0.02, c: 0xeeeade })
    kit.box(kit.paint(0.1), [0, 1.56, 0.252], [0.09, 0.06, 0.006], { c: 0x121214 })
    kit.box(kit.glow(2.2, 1), [0, 1.572, 0.254], [0.05, 0.014, 0.004], { c: 0x3a7aff })
    kit.add(gloss, new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12).rotateX(1.571), [0, 1.48, 0.262], { c: 0x2a2a2c })
    kit.tube(kit.paint(0.3, 0.7), [0, 2.14, 0.13], 0.055, 0.055, 0.5, 14, { c: 0xc4c8cc })
    kit.cable(paint, [[-0.1, 1.42, 0.08], [-0.1, 1.2, 0.05], [-0.1, 0.9, 0.05]], 0.009, 0xc9a02c, 8)
    kit.rod(paint, [-1.48, 1.32, 0.04], [0.2, 1.32, 0.04], 0.011, 0xc9a02c)
    for (let k = 0; k < 5; k++) kit.tube(enamel, [-0.6 - k * 0.085, 0.875, 0.12], 0.032, 0.032, 0.09, 14, { c: k % 2 ? 0xc23a2a : 0xf0e8d4 })
    kit.box(veneer, [-0.95, 0.875, 0.32], [0.34, 0.018, 0.22], { turn: 0.15 })
    kit.box(matte, [-1.0, 0.893, 0.32], [0.17, 0.09, 0.1], { turn: 0.25, c: 0x8a5a2a, b: 0.03 })
    kit.box(steel, [-0.82, 0.895, 0.33], [0.2, 0.003, 0.03], { turn: 0.5, c: 0xd8dce0 })
    kit.lathe(crystal, [-1.3, 0.875, 0.2], [[0, 0], [0.055, 0], [0.057, 0.15], [0.042, 0.18], [0.045, 0.2]], 16)
    kit.lathe(kit.paint(0.3), [-1.3, 0.88, 0.2], [[0, 0], [0.05, 0], [0.052, 0.14], [0, 0.14]], 14, { c: 0x6a7a2a })
  })
  act(kit, [-1.29, 0, 7.75], 0.85, 'поставить чайник', () => {
    hiss(3.2, 5200, { gain: 0.07, q: 1.5 })
    tone([[1900, 2.4, 1.6]], { type: 'sine', gain: 0.05 })
    say('Чайник засвистел раньше, чем ты спросил. Он тут за старшего.')
  })
  kit.at(-2.45, 0, 9.55, 0, () => {
    kit.solid([0, 0, 0], [0.95, 0.75, 0.72])
    kit.box(gloss, [0, 0.72, 0], [0.95, 0.028, 0.72], { c: 0xe8dcc0, b: 0.01 })
    kit.panel(carpet, [0, 0.75, 0], 0.93, 0.7, { uv: cloth, tilt: -Math.PI / 2 })
    for (const x of [-0.42, 0.42]) for (const z of [-0.3, 0.3]) kit.tube(chrome, [x, 0, z], 0.016, 0.016, 0.72, 10)
    for (const [x, z] of [[-0.22, -0.12], [0.24, 0.08]]) {
      kit.lathe(gloss, [x, 0.753, z], [[0, 0], [0.04, 0], [0.07, 0.012], [0, 0.008]], 16, { c: 0xf2efe6 })
      kit.lathe(gloss, [x, 0.763, z], [[0, 0], [0.026, 0], [0.042, 0.04], [0.045, 0.065], [0.042, 0.065], [0.036, 0.045], [0, 0.04]], 16, { c: 0xf2efe6 })
      kit.tube(kit.paint(0.05), [x, 0.812, z], 0.038, 0.038, 0.002, 14, { c: 0x7a2a08 })
    }
    kit.box(art, [0.02, 0.753, -0.22], [0.13, 0.09, 0.07], { c: 0xe0a52a, turn: 0.3 })
    kit.at(0.02, 0.798, -0.22, 0.3, () => kit.panel(art, [0, 0, 0.036], 0.13, 0.09, { uv: paper.labels[2] }))
    kit.lathe(gloss, [0, 0.753, 0.16], [[0, 0], [0.05, 0], [0.09, 0.04], [0.095, 0.045], [0, 0.02]], 18, { c: 0x2a4a9a })
    for (let k = 0; k < 9; k++) kit.add(matte, new THREE.TorusGeometry(0.02, 0.009, 6, 12).rotateX(1.571), [Math.cos(k * 2.4) * 0.05 * (k < 6 ? 1 : 0.3), 0.785 + (k < 6 ? 0 : 0.016), 0.16 + Math.sin(k * 2.4) * 0.05 * (k < 6 ? 1 : 0.3)], { c: 0xc8924a })
    for (const [x, z] of [[0.05, -0.62], [0.75, 0.05]]) {
      kit.box(gloss, [x, 0.42, z], [0.33, 0.04, 0.33], { c: 0xe8dcc0, b: 0.012 })
      for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) kit.tube(chrome, [x + a, 0, z + b], 0.011, 0.011, 0.42, 8)
      kit.solid([x, 0, z], [0.33, 0.46, 0.33])
    }
  })
  kit.at(-1.4, 0, 10.19, Math.PI, () => {
    kit.panel(art, [0.35, 1.6, 0.004], 0.24, 0.34, { uv: paper.tear })
    kit.box(gloss, [-0.3, 1.45, 0.07], [0.3, 0.19, 0.11], { c: 0x6a3a1c, b: 0.015 })
    kit.box(matte, [-0.36, 1.475, 0.128], [0.15, 0.14, 0.006], { c: 0xc8b890 })
    kit.add(gloss, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 14).rotateX(1.571), [-0.21, 1.54, 0.13], { c: 0xe8dcc0 })
    kit.box(paint, [-0.3, 1.42, 0.08], [0.6, 0.02, 0.17], { c: 0xe4dccb, b: 0.005 })
  })
  act(kit, [-1.1, 0, 9.75], 0.8, 'включить радио', () => {
    tone([[note('C4'), 0, 0.25], [note('E4'), 0.25, 0.25], [note('G4'), 0.5, 0.25], [note('A4'), 0.75, 0.5], [note('G4'), 1.25, 0.25], [note('E4'), 1.5, 0.25], [note('F4'), 1.75, 0.25], [note('D4'), 2, 0.25], [note('C4'), 2.25, 0.8]], { type: 'square', gain: 0.05 })
    say('«Говорит Екатеринбург. В городе минус двадцать, на Химмаше, как всегда, на градус холоднее».')
  })

  const flatLamp = (x: number, z: number, r: number, power: number) => {
    kit.lathe(kit.glow(1.7, power), [x, TOP - 0.1, z], [[0, 0], [r * 0.6, 0.01], [r, 0.05], [r, 0.09]], 20, { c: 0xffe6c4 })
    kit.tube(paint, [x, TOP - 0.02, z], r * 1.05, r * 1.05, 0.02, 20, { c: 0xc8a050 })
  }
  flatLamp(-1.7, 8.7, 0.16, 26)
  flatLamp(0.8, 8.6, 0.11, 34)
  kit.at(1.59, 0, 7.75, -Math.PI / 2, () => {
    kit.box(veneer, [0, 1.6, 0.02], [0.95, 0.12, 0.022], { b: 0.004 })
    for (let k = 0; k < 5; k++) kit.cable(steel, [[-0.38 + k * 0.19, 1.68, 0.03], [-0.38 + k * 0.19, 1.62, 0.09], [-0.38 + k * 0.19, 1.67, 0.11]], 0.006, 0xc8a860, 6)
    const coat = (x: number, h: number, c: number, w = 0.2) => {
      kit.box(matte, [x, 1.66 - h, 0.13], [w, h, 0.15], { c, b: 0.06 })
      for (const s of [-1, 1]) kit.box(matte, [x + s * w * 0.55, 1.6 - h * 0.62, 0.13], [0.085, h * 0.6, 0.1], { c, b: 0.035, roll: s * 0.07 })
    }
    coat(-0.36, 0.95, 0x2a3040)
    coat(-0.1, 1.1, 0x5a2a2a)
    coat(0.16, 0.8, 0x4a5a3a)
    kit.box(veneer, [0, 1.86, 0.13], [0.98, 0.02, 0.26], { b: 0.004 })
    kit.ball(matte, [-0.25, 1.94, 0.13], [0.13, 0.085, 0.12], 0x3a2a1c, 12)
    kit.box(matte, [0.2, 1.88, 0.13], [0.24, 0.1, 0.18], { c: 0x7a1f2a, b: 0.04 })
    kit.box(veneer, [0, 0.02, 0.16], [0.95, 0.03, 0.28], { b: 0.005 })
    for (let k = 0; k < 6; k++) {
      const [x, c] = [-0.38 + Math.floor(k / 2) * 0.3 + (k % 2) * 0.115, [0x1a1a1c, 0x4a2a1a, 0x8a8478][Math.floor(k / 2)]]
      kit.box(matte, [x, 0.05, 0.16], [0.085, 0.055, 0.26], { c, b: 0.025 })
      kit.box(matte, [x, 0.08, 0.09], [0.08, k < 2 ? 0.24 : 0.09, 0.11], { c, b: 0.03 })
    }
  })
  kit.at(1.59, 0, 9.35, -Math.PI / 2, () => {
    kit.box(dark, [0, 0.85, 0.012], [0.52, 1.1, 0.024], { b: 0.008 })
    kit.box(kit.paint(0.03, 1), [0, 0.89, 0.026], [0.45, 1.02, 0.004], { c: 0xdfe4e6 })
    kit.box(veneer, [0, 0.7, 0.12], [0.6, 0.025, 0.24], { b: 0.006 })
    kit.box(gloss, [0.12, 0.725, 0.12], [0.18, 0.06, 0.16], { c: 0xb3241f, b: 0.02 })
    kit.box(gloss, [0.12, 0.79, 0.12], [0.21, 0.035, 0.05], { c: 0xb3241f, b: 0.015 })
    kit.cable(gloss, [[0.02, 0.8, 0.12], [-0.08, 0.72, 0.16], [-0.12, 0.6, 0.2], [0, 0.55, 0.2], [0.06, 0.7, 0.18]], 0.005, 0x1a1a1c)
  })
  kit.box(matte, [0.7, 0.003, 7.42], [0.8, 0.014, 0.5], { c: 0x4a6a4a, b: 0.006 })
  for (const [x, z, t, c] of [[0.5, 7.4, 0.2, 0x2a4a7a], [0.61, 7.42, 0.1, 0x2a4a7a], [0.95, 7.36, -0.4, 0xc2607a], [1.05, 7.4, -0.2, 0xc2607a]]) kit.box(matte, [x, 0.014, z], [0.09, 0.045, 0.24], { c, b: 0.02, turn: t })

  person(kit, 4, [0.95, 0, 11.35], -2.1, { size: 0.93 })
  person(kit, 1, [-1.35, 0, 8.85], 2.7)
  act(kit, [0.95, 0, 11.35], 1.1, 'поздравить бабушку', chat(['«С наступающим, милый! Худой-то какой! Садись, я три часа горошек ровняла».', '«Дед мой пресс на Химмаше запускал. Как бахнет, весь район вздрагивал. А сейчас петарды эти…»', '«Возьми с собой баночку. Две. И контейнеры верни, я все помню».']))
  act(kit, [-1.35, 0, 8.85], 0.9, 'спросить про жизнь', chat(['«Жизнь как газовая колонка: то горячо, то пшик. Но гудит же».', '«Смену сдал, шампанское в морозилку поставил. Главное не забыть, как в прошлом году».']))
}
const pane2 = new THREE.MeshStandardMaterial({ color: 0xa9bcc4, roughness: 0.03, transparent: true, opacity: 0.14, depthWrite: false, vertexColors: true })
