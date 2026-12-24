import * as THREE from 'three'
import { say } from '../actions'
import { album, hiss, Kit, note, picture, print, rng, Sheet, soil, tone, type XYZ } from './kit'
import type { Plan } from './plan'
import { act, cat, chat, fir, frame, night, notice, person, plaster, radiator } from './stuff'

const H = 3.6

export const gate = (origin: THREE.Vector3): Plan => ({
  key: 'gate',
  room: { name: 'заводская проходная', door: [1106.6, -291], face: -Math.PI / 2, yaw: 0, step: -4.34 },
  origin,
  entry: [0, 0, 1.4],
  low: [-6.4, -0.2, -0.4],
  high: [6.4, 8.8, 23.6],
  cell: 0.5,
  voxel: 0.12,
  bright: 1.8,
  zones: [{ low: [-6, 0, 0], high: [6, H, 9], eye: [0, 1.9, 4.2] }],
  build,
})

function build(kit: Kit) {
  kit.cuts = [9.1]
  const paint = kit.paint(0.5)
  const gloss = kit.paint(0.2)
  const matte = kit.paint(0.92)
  const steel = kit.paint(0.28, 0.88)
  const iron = kit.paint(0.5, 0.6)
  const wall = kit.cloth(plaster('#d2ccb8', 0.3), 3, 0.9)
  const green = kit.cloth(plaster('#5d7f74', 0.3), 3, 0.35)
  const terrazzo = kit.cloth(picture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8a8378'
    g.fillRect(0, 0, w, h)
    const roll = rng(21)
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = ['#c8c0b0', '#5a544c', '#a86a50', '#3a3834', '#e0d8c8', '#77706a'][Math.floor(roll() * 6)]
      const [x, y, r] = [roll() * w, roll() * h, 1 + roll() ** 2 * 7]
      g.beginPath()
      for (let a = 0; a < 5; a++) g.lineTo(x + Math.cos(a * 1.257 + roll()) * r, y + Math.sin(a * 1.257 + roll()) * r)
      g.fill()
    }
    g.fillStyle = '#b89a4a'
    for (let k = 0; k < 2; k++) { g.fillRect(k * 512, 0, 5, h); g.fillRect(0, k * 512, w, 5) }
    soil(g, w, h, '30,24,18', 0.5, 4)
    soil(g, w, h, '220,214,200', 0.2, 2)
  }), 3, 0.24)

  kit.slab(terrazzo, [-6, 6], [-0.2, 0], [0, 9])
  kit.slab(wall, [-6.2, 6.2], [H, H + 0.2], [-0.2, 9.2])
  for (const s of [-1, 1]) {
    kit.slab(wall, s < 0 ? [-6.2, -6] : [6, 6.2], [0, H], [-0.2, 9.2])
    kit.box(green, [s * 5.99, 0, 4.5], [0.03, 1.55, 9])
    kit.box(paint, [s * 5.98, 1.55, 4.5], [0.03, 0.03, 9], { c: 0x2a3a34 })
  }
  kit.slab(wall, [-6, 6], [0, H], [-0.2, 0])
  kit.box(green, [0, 0, 0.01], [12, 1.55, 0.03])
  kit.slab(wall, [-6, 6], [0, 0.9], [9, 9.2])
  kit.box(green, [0, 0, 8.985], [12, 0.9, 0.03])
  kit.slab(wall, [-6, 6], [3.2, H], [9, 9.2])
  kit.solid([0, 0, 9.1], [12, H, 0.2])
  const pane = new THREE.MeshStandardMaterial({ color: 0x9fb4b0, roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false, vertexColors: true })
  kit.panel(pane, [0, 2.05, 9.08], 12, 2.3)
  for (let k = 0; k <= 5; k++) kit.box(paint, [-6 + k * 2.4, 0.9, 9.08], [0.05, 2.3, 0.08], { c: 0x3f4a48 })
  kit.box(paint, [0, 0.88, 8.95], [12, 0.05, 0.3], { c: 0xd8d2c2, b: 0.012 })
  for (const x of [-0.72, 0.72]) kit.box(paint, [x, 0, 0.06], [1.36, 2.5, 0.08], { c: 0x4a3826, b: 0.012 })
  const yard = kit.screen(night(false), 0.8, 0.2)
  for (const [x, u] of [[-0.72, 0.02], [0.72, 0.4]]) kit.panel(yard, [x, 1.7, 0.103], 0.9, 1.1, { uv: [u, 0.04, u + 0.36, 0.92] })
  for (const s of [-1, 1]) kit.rod(steel, [s * 0.16, 0.95, 0.15], [s * 0.16, 1.35, 0.15], 0.016, 0xc8a860)
  kit.box(matte, [0, 0.002, 1.0], [2.6, 0.02, 1.4], { c: 0x26282a, b: 0.006 })

  const sheet = new Sheet(2048, 1428)
  const faces = Array.from({ length: 10 }, (_, k) => sheet.draw(170, 230, (g, w, h) => {
    const cell = [0, 2, 3, 4, 1, 5, 7, 6, 2, 4][k]
    if (!album.naturalWidth) return
    if (k > 7) { g.translate(w, 0); g.scale(-1, 1) }
    g.drawImage(album, cell * 240, 0, 240, 324, 0, 0, w, h)
  }))
  const trades = ['токарь 6 разряда', 'крановщица', 'сварщик', 'мастер участка', 'технолог', 'слесарь-сборщик', 'кузнец', 'инженер', 'термист', 'диспетчер']
  const plates = trades.map((t, k) => sheet.draw(250, 56, (g, w, h) => {
    g.fillStyle = '#f2ead2'
    g.fillRect(0, 0, w, h)
    print(g, ['Железнов И. П.', 'Высотина М. А.', 'Искрин Г. Н.', 'Планов О. Е.', 'Чертёжная Л. В.', 'Гайкин С. С.', 'Молотов-Ковалёв Р.', 'Формулин А. Д.', 'Жарков П. Т.', 'Голосова Н. И.'][k], w / 2, 19, 21, '#1c1a16', { fit: w - 16 })
    print(g, t, w / 2, 42, 16, '#5a1a14', { weight: 500 })
  }))
  const honour = sheet.draw(1100, 120, (g, w, h) => {
    g.fillStyle = '#7a1218'
    g.fillRect(0, 0, w, h)
    print(g, 'ДОСКА ПОЧЁТА', w / 2, h / 2 + 4, 84, '#f0c860', { font: 'Oswald, "Arial Narrow", sans-serif', weight: 600 })
  })
  const hands = sheet.draw(360, 500, (g, w, h) => {
    g.fillStyle = '#e8d8b0'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#b8281c'
    g.beginPath()
    g.moveTo(0, h)
    g.lineTo(0, 250)
    g.lineTo(w, 130)
    g.lineTo(w, h)
    g.fill()
    g.fillStyle = '#26303a'
    for (let k = 0; k < 14; k++) { g.save(); g.translate(180, 300); g.rotate(k * 0.4488); g.fillRect(-15, -128, 30, 34); g.restore() }
    g.beginPath()
    g.arc(180, 300, 104, 0, 7)
    g.fill()
    g.fillStyle = '#b8281c'
    g.beginPath()
    g.arc(180, 300, 38, 0, 7)
    g.fill()
    g.fillStyle = '#f0d0a0'
    for (const [x, l] of [[118, 90], [146, 118], [176, 126], [206, 110]]) { g.beginPath(); g.roundRect(x, 340 - l, 25, l + 30, 12); g.fill() }
    g.beginPath()
    g.roundRect(116, 330, 118, 100, 26)
    g.fill()
    g.save()
    g.translate(240, 372)
    g.rotate(0.7)
    g.beginPath()
    g.roundRect(-14, -60, 28, 84, 14)
    g.fill()
    g.restore()
    print(g, 'БЕРЕГИ РУКИ!', w / 2, 52, 58, '#26303a', { font: 'Oswald, "Arial Narrow", sans-serif', weight: 600, fit: w - 30 })
    print(g, 'ими ещё оливье резать', w / 2, h - 30, 26, '#f4e8c8', { fit: w - 40 })
    soil(g, w, h, '70,44,20', 0.35, 2)
  })
  const helmet = sheet.draw(360, 500, (g, w, h) => {
    g.fillStyle = '#244a5a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e0a52a'
    g.beginPath()
    g.ellipse(180, 236, 118, 100, 0, 3.1, 6.33)
    g.fill()
    g.beginPath()
    g.roundRect(46, 230, 268, 24, 12)
    g.fill()
    g.fillStyle = '#e8b890'
    g.fillRect(96, 254, 168, 100)
    g.beginPath()
    g.ellipse(180, 352, 84, 58, 0, 0, 7)
    g.fill()
    g.fillStyle = '#1c1c20'
    for (const x of [142, 218]) { g.beginPath(); g.arc(x, 292, 10, 0, 7); g.fill() }
    g.lineWidth = 7
    g.beginPath()
    g.arc(180, 336, 34, 0.3, 2.84)
    g.stroke()
    print(g, 'НАДЕНЬ КАСКУ', w / 2, 62, 56, '#f4e8c8', { font: 'Oswald, "Arial Narrow", sans-serif', weight: 600, fit: w - 30 })
    print(g, 'шапка с помпоном не считается', w / 2, h - 40, 25, '#f4e8c8', { fit: w - 40 })
    soil(g, w, h, '10,20,24', 0.4, 2)
  })
  const passes = sheet.draw(420, 110, (g, w, h) => {
    g.fillStyle = '#1f3f6a'
    g.fillRect(0, 0, w, h)
    print(g, 'БЮРО ПРОПУСКОВ', w / 2, 40, 44, '#fff', { fit: w - 30, font: 'Oswald, "Arial Narrow", sans-serif', weight: 600 })
    print(g, 'предъяви пропуск в развёрнутом виде', w / 2, 84, 20, '#d8e4f0', { weight: 500 })
  })
  const rules = sheet.draw(300, 220, (g, w, h) => notice(g, w, h, 'НА ТЕРРИТОРИИ', ['Не бегать: пресс быстрее.', 'Не свистеть: премия услышит.', 'Котов не увольнять.', '31.12 короткий день. Кроме печи.']))
  const digits = sheet.draw(320, 110, (g, w, h) => {
    g.fillStyle = '#0a0a0c'
    g.fillRect(0, 0, w, h)
    print(g, '23:51  −20°', w / 2, h / 2 + 4, 66, '#ff3a20', { font: '"Courier New", monospace', fit: w - 20 })
  })
  const screens = [0, 1, 2, 3].map((k) => sheet.draw(180, 120, (g, w, h) => {
    g.fillStyle = '#161c20'
    g.fillRect(0, 0, w, h)
    const roll = rng(k + 3)
    g.fillStyle = '#5a666a'
    g.beginPath()
    g.moveTo(0, h)
    g.lineTo(60 + k * 10, 50)
    g.lineTo(130, 50)
    g.lineTo(w, h)
    g.fill()
    for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(150,170,175,${0.1 + roll() * 0.4})`; g.fillRect(roll() * w, 10 + roll() * 60, 14 + roll() * 30, 20 + roll() * 30) }
    print(g, `КАМ ${k + 1}  23:51`, 6, 12, 13, '#dfe8ea', { align: 'left' })
    if (k === 2) { g.fillStyle = '#0c0e10'; g.beginPath(); g.ellipse(100, 88, 14, 8, 0, 0, 7); g.arc(114, 80, 6, 0, 7); g.fill() }
  }))
  const art = kit.art(sheet.texture(), { roughness: 0.5 })
  const lit = kit.screen(art.map as THREE.Texture, 1.6, 0.8)

  kit.at(-5.97, 0, 5.3, Math.PI / 2, () => {
    kit.box(matte, [0, 0.95, 0.03], [4.6, 2.2, 0.05], { c: 0x7a1218 })
    for (const s of [-1, 1]) kit.box(steel, [s * 2.32, 0.92, 0.05], [0.06, 2.26, 0.08], { c: 0xc89a4a, b: 0.01 })
    for (const y of [0.9, 3.14]) kit.box(steel, [0, y, 0.05], [4.7, 0.06, 0.08], { c: 0xc89a4a, b: 0.01 })
    kit.panel(art, [0, 2.92, 0.062], 3.2, 0.35, { uv: honour })
    faces.forEach((rect, k) => {
      const [x, y] = [-1.8 + (k % 5) * 0.9, k < 5 ? 2.3 : 1.42]
      frame(kit, art, rect, [x, y, 0.056], 0.46, 0.6, { border: 0.022, c: 0xc89a4a, metal: true })
      kit.panel(art, [x, y - 0.39, 0.062], 0.52, 0.115, { uv: plates[k] })
    })
    kit.box(paint, [0, 0.55, 0.2], [4.6, 0.05, 0.34], { c: 0x4a3020, b: 0.01 })
    for (let k = 0; k < 5; k++) {
      const x = -1.9 + k * 0.95
      kit.lathe(gloss, [x, 0.6, 0.2], [[0, 0], [0.07, 0], [0.1, 0.14], [0.09, 0.15], [0, 0.12]], 14, { c: 0xa85a2a })
      for (let i = 0; i < 9; i++) kit.add(matte, new THREE.ConeGeometry(0.035, 0.2, 4).translate(0, 0.1, 0).scale(1, 1, 0.3), [x, 0.72, 0.2], { turn: i * 2.4, tilt: 0.3 + (i % 3) * 0.35, c: [0x2f6a34, 0x3f7a3a][i % 2] })
    }
    kit.solid([0, 0, 0.2], [4.6, 0.8, 0.36])
  })
  frame(kit, art, hands, [5.965, 1.95, 1.7], 0.78, 1.08, { turn: -Math.PI / 2, border: 0.03, c: 0x3f4a48 })
  frame(kit, art, helmet, [5.965, 1.95, 2.75], 0.78, 1.08, { turn: -Math.PI / 2, border: 0.03, c: 0x3f4a48 })
  frame(kit, art, rules, [-3.4, 1.9, 0.02], 0.9, 0.66, { border: 0.025, c: 0x3f4a48 })
  radiator(kit, [-3.4, 0, 0.12], 12, 0, 0x5d7f74)
  radiator(kit, [3.4, 0, 0.12], 12, 0, 0x5d7f74)

  for (let k = 0; k < 4; k++) {
    const x = -4.0 + k * 1.35
    kit.box(steel, [x, 0, 5.0], [0.24, 0.98, 1.2], { b: 0.03, c: 0xb8bcbe, solid: true })
    kit.box(gloss, [x, 0.98, 5.0], [0.26, 0.03, 1.24], { c: 0x17191c, b: 0.01 })
    kit.box(gloss, [x, 1.005, 4.6], [0.13, 0.03, 0.18], { c: 0x2a2d30, b: 0.008 })
    kit.box(kit.glow(3.5, 0.8), [x, 1.034, 4.6], [0.05, 0.003, 0.08], { c: k === 3 ? 0xff2a1a : 0x2aff5a })
    kit.box(kit.glow(3.5, 0.8), [x, 0.8, 4.398], [0.1, 0.06, 0.004], { c: k === 3 ? 0xff2a1a : 0x2aff5a })
  }
  const spins: { group: THREE.Group; want: number }[] = []
  const locks: ReturnType<Kit['solid']>[] = []
  for (let k = 0; k < 3; k++) {
    const x = -4.0 + k * 1.35 + 0.12
    kit.tube(steel, [x + 0.02, 0.8, 5.0], 0.09, 0.09, 0.14, 16, { c: 0x9a9ea0 })
    const group = kit.part([x + 0.09, 0.84, 5.0], (p) => p.tilt(0, 0, 0, [0, 0, -0.62], () => {
      for (let a = 0; a < 3; a++) p.rod(steel, [0.02, 0, 0], [0.4, Math.cos(a * 2.094 - 2.09) * 0.5, Math.sin(a * 2.094 - 2.09) * 0.5], 0.019, 0xd0d4d6, 12)
      p.ball(steel, [0, 0, 0], 0.075, 0xb0b4b6, 16)
    }))
    spins.push({ group, want: 0 })
    locks.push(kit.solid([x + 0.5, 0, 5], [1, 1, 0.08]))
    const free = chat(['Пик. Турникет признал своего. Стаж пошёл.', 'Вертушка щёлкнула: «Опоздание — ноль минут, подвиг».', 'Прошёл. Теперь назад только со сменой или через «я забыл термос».'])
    act(kit, [x + 0.5, 0, 4.4], 0.75, 'приложить пропуск', () => {
      tone([[1760, 0, 0.12], [2350, 0.13, 0.2]], { type: 'square', gain: 0.035 })
      hiss(0.12, 700, { start: 0.35, gain: 0.5 })
      spins[k].want += (Math.PI * 2) / 3
      locks[k].setEnabled(false)
      setTimeout(() => { if (kit.group.parent) locks[k].setEnabled(true) }, 9000)
      free()
    })
    act(kit, [x + 0.5, 0, 5.7], 0.6, 'выйти через турникет', () => {
      spins[k].want -= (Math.PI * 2) / 3
      hiss(0.12, 700, { gain: 0.5 })
      locks[k].setEnabled(false)
      setTimeout(() => { if (kit.group.parent) locks[k].setEnabled(true) }, 9000)
    })
  }
  kit.ticks.push((dt) => spins.forEach((s) => { s.group.rotation.x += (s.want - s.group.rotation.x) * Math.min(1, dt * 5) }))
  kit.box(steel, [-5.1, 0.95, 5], [1.9, 0.05, 0.05], { c: 0xb8bcbe })
  kit.box(steel, [-5.1, 0.45, 5], [1.9, 0.04, 0.04], { c: 0xb8bcbe })
  kit.solid([-5.1, 0, 5], [1.9, 1, 0.08])

  kit.at(3.6, 0, 5.2, 0, () => {
    const [W, D] = [4.6, 2.6]
    for (const [x, z, w, d] of [[0, -D / 2, W, 0.08], [-W / 2, 0, 0.08, D], [0, D / 2, W, 0.08]]) {
      kit.box(paint, [x, 0, z], [w, 0.95, d], { c: 0x8a6a44 })
      kit.box(paint, [x, 0.95, z], [w + 0.06, 0.05, d + 0.1], { c: 0x5a4028, b: 0.01 })
      kit.box(pane, [x, 1, z], [w, 1.5, Math.min(d, 0.012) + (d > 1 ? d - 0.01 : 0)].map((v, i) => (i === 0 && w < 1 ? 0.012 : v)) as XYZ)
      kit.box(paint, [x, 2.5, z], [w + 0.04, 0.3, d + 0.04], { c: 0x8a6a44 })
      kit.solid([x, 0, z], [w, 2.8, d])
    }
    for (const x of [-W / 2, -0.8, 0.8]) for (const z of [-D / 2, D / 2]) kit.box(paint, [x, 1, z], [0.07, 1.5, 0.09], { c: 0x5a4028 })
    kit.panel(art, [-0.05, 2.65, -D / 2 - 0.063], 1.5, 0.39, { uv: passes, turn: Math.PI })
    kit.box(paint, [-0.05, 0.98, -D / 2 - 0.14], [0.9, 0.035, 0.3], { c: 0x5a4028, b: 0.01 })
    kit.box(paint, [0.1, 0.72, -0.75], [3.8, 0.04, 0.62], { c: 0xa88458, b: 0.01 })
    screens.forEach((rect, k) => kit.at(-1.15 + k * 0.5, 0.76, -0.6, -0.1 + k * 0.05, () => {
      kit.box(gloss, [0, 0.06, 0], [0.46, 0.33, 0.04], { c: 0x17191c, b: 0.01 })
      kit.box(gloss, [0, 0, 0], [0.16, 0.08, 0.12], { c: 0x17191c })
      kit.panel(lit, [0, 0.225, 0.022], 0.42, 0.28, { uv: rect })
    }))
    kit.box(gloss, [1.05, 0.76, -0.8], [0.22, 0.07, 0.2], { c: 0x9a1a14, b: 0.02 })
    kit.box(gloss, [1.05, 0.84, -0.8], [0.24, 0.035, 0.055], { c: 0x9a1a14, b: 0.014 })
    kit.lathe(gloss, [-1.55, 0.76, -0.85], [[0, 0], [0.045, 0], [0.05, 0.2], [0.03, 0.24], [0.034, 0.3], [0, 0.31]], 16, { c: 0x2a5a4a })
    kit.lathe(gloss, [-1.4, 0.76, -0.95], [[0, 0], [0.036, 0], [0.04, 0.09], [0.036, 0.09], [0.032, 0.02], [0, 0.02]], 14, { c: 0xf0ece0 })
    kit.rod(steel, [1.5, 0.76, -0.8], [1.5, 1.12, -0.8], 0.01, 0x2a4a3a)
    kit.lathe(kit.glow(1.7, 9), [1.5, 1.08, -0.8], [[0.1, 0], [0.07, 0.09], [0.02, 0.11]], 14, { c: 0x4ad08a })
    kit.box(paint, [1.4, 0, 0.95], [0.9, 1.7, 0.4], { c: 0x7a8a88, b: 0.01 })
    for (let k = 0; k < 28; k++) kit.box(steel, [-2.0 + (k % 7) * 0.12, 1.9 - Math.floor(k / 7) * 0.16, 1.24], [0.035, 0.08, 0.012], { c: k % 3 ? 0xc8a860 : 0xc0c4c6 })
    kit.box(kit.glow(1.6, 14), [0, 2.74, 0], [2.4, 0.03, 0.14], { c: 0xfff0d0 })
    kit.box(paint, [0, 2.8, 0], [W + 0.1, 0.04, D + 0.1], { c: 0x8a6a44 })
    cat(kit, [0.62, 0.77, -0.85], Math.PI - 0.3, { coat: 0xc87a34, lying: true })
    const small = fir(kit, [-1.95, 1, -1.42], 0.55, { glow: 4 })
    small.mode = 1
  })
  person(kit, 5, [3.4, 0, 5.15], Math.PI - 0.1, { hat: true })
  act(kit, [3.5, 0, 3.2], 1.2, 'поговорить с вахтёром', chat(['«Стой, кто идёт? А, ты. Проходи, но я тебя запомнил. Я всех запомнил с 1983 года».', '«На третьей камере кот. Он у нас в штате, дератизатор второго разряда».', '«Завод стоит? Это ты стоишь. А завод работает».', '«С наступающим! Салат в термосе. Не спрашивай как».']))
  act(kit, [-5.0, 0, 3.6], 1.5, 'изучить доску почёта', chat(['Гайкин, Железнов, Искрин. С такими фамилиями другого пути и не было.', 'Высотина М. А., крановщица. Смотрит сверху вниз даже с фотографии.', 'Одно место будто для тебя оставлено. Осталось тридцать лет стажа.']))
  act(kit, [5.1, 0, 2.2], 1, 'прочитать плакат', chat(['«Береги руки! Ими ещё оливье резать». Агитация, проверенная праздниками.', '«Шапка с помпоном не считается». Обидно, но справедливо.']))

  for (const x of [-3.6, 0, 3.6]) for (const z of [1.6, 4.4, 7.4]) {
    kit.box(paint, [x, H - 0.1, z], [1.4, 0.08, 0.32], { c: 0xe0e2de, b: 0.01 })
    kit.box(kit.glow(2.4, 5), [x, H - 0.115, z], [1.3, 0.02, 0.22], { c: 0xf0f6e8 })
  }
  kit.box(gloss, [0, 2.75, 0.1], [1.3, 0.46, 0.1], { c: 0x0c0c0e, b: 0.012 })
  kit.panel(lit, [0, 2.98, 0.153], 1.2, 0.41, { uv: digits })
  kit.lathe(gloss, [-1.3, 2.9, 8.9], [[0, 0], [0.05, 0.02], [0.16, 0.14], [0.17, 0.16]], 18, { c: 0x9aa09c, tilt: -1.2 })
  fir(kit, [-5.1, 0, 8.0], 2.4, { glow: 5 })
  kit.solid([-5.1, 0, 8.0], [0.8, 2, 0.8])

  const FL = -0.9
  const concrete = kit.cloth(plaster('#7a766c', 0.45), 4, 0.6)
  const Z1 = 23
  kit.slab(concrete, [-6.2, 6.2], [FL - 0.05, FL], [9.2, Z1], { solid: false })
  for (const s of [-1, 1]) kit.slab(concrete, s < 0 ? [-6.3, -6.1] : [6.1, 6.3], [FL, 8.6], [9.2, Z1], { solid: false, c: 0xb0a890 })
  kit.slab(concrete, [-6.3, 6.3], [FL, 8.6], [Z1, Z1 + 0.2], { solid: false, c: 0xb0a890 })
  kit.slab(concrete, [-6.3, 6.3], [8.5, 8.7], [9, Z1 + 0.2], { solid: false, c: 0x6a665e })
  kit.slab(concrete, [-6.3, 6.3], [H + 0.2, 8.6], [9, 9.2], { solid: false })
  for (let z = 11; z < Z1; z += 3) {
    for (const s of [-1, 1]) {
      kit.box(iron, [s * 5.85, FL, z], [0.36, 7.4, 0.36], { c: 0x4a5a5c })
      for (let k = 0; k < 9; k++) kit.box(iron, [s * 5.66, FL + 0.4 + k * 0.8, z], [0.03, 0.62, 0.06], { c: 0x3a4648, tilt: k % 2 ? 0.5 : -0.5 })
    }
    kit.box(iron, [0, 7.9, z], [12, 0.12, 0.16], { c: 0x4a5a5c })
    kit.box(iron, [0, 7.1, z], [12, 0.12, 0.16], { c: 0x4a5a5c })
    for (let k = 0; k < 12; k++) kit.rod(iron, [-6 + k, k % 2 ? 7.15 : 7.95, z], [-5 + k, k % 2 ? 7.95 : 7.15, z], 0.035, 0x4a5a5c, 5)
  }
  for (const s of [-1, 1]) kit.box(iron, [s * 5.5, 5.8, 16.2], [0.24, 0.4, 13.6], { c: 0x4a5a5c })
  const crane = kit.part([0, 5.9, 14], (p) => {
    p.box(p.paint(0.45), [0, 0.3, 0], [11, 0.55, 0.4], { c: 0xd8a01e, b: 0.02 })
    for (const s of [-1, 1]) p.box(iron, [s * 5.4, 0.22, 0], [0.3, 0.3, 1.6], { c: 0x2a2d30 })
    for (let k = 0; k < 9; k++) p.box(p.paint(0.45), [-4.8 + k * 1.2, 0.42, -0.203], [0.34, 0.3, 0.004], { c: 0x17191c, roll: 0.5 })
    p.box(iron, [1.5, -0.1, 0], [0.8, 0.4, 0.7], { c: 0x8a2a1a })
    for (const x of [1.35, 1.65]) p.rod(iron, [x, 0, 0], [x, -2.4, 0], 0.014, 0x1c1c1e, 5)
    p.box(iron, [1.5, -2.75, 0], [0.34, 0.4, 0.2], { c: 0xd8a01e, b: 0.03 })
    p.add(iron, new THREE.TorusGeometry(0.15, 0.045, 8, 16, 4.6), [1.5, -2.95, 0], { c: 0x2a2d30, roll: 2.4 })
    p.box(p.paint(0.5), [-4.2, -1.3, 0], [1.1, 1.4, 1.1], { c: 0x6a8a90, b: 0.03 })
    p.box(p.glow(1.2, 0), [-4.2, -0.8, -0.553], [0.9, 0.6, 0.006], { c: 0xffd890 })
  })
  kit.ticks.push((_, time) => { crane.position.z = 15.5 + Math.sin(time * 0.14) * 3.6 })
  const lathe = (x: number, z: number, turn: number) => kit.at(x, FL, z, turn, () => {
    kit.box(iron, [0, 0, 0], [2.5, 0.7, 0.7], { c: 0x3f6a58, b: 0.03 })
    kit.box(iron, [-0.95, 0.7, 0], [0.65, 0.6, 0.62], { c: 0x4a7a66, b: 0.04 })
    kit.box(steel, [0.35, 0.7, 0], [1.9, 0.1, 0.4], { c: 0xa0a4a6 })
    kit.add(steel, new THREE.CylinderGeometry(0.2, 0.2, 0.14, 22).rotateZ(1.571), [-0.55, 1.02, 0], { c: 0xb0b4b6 })
    kit.add(steel, new THREE.CylinderGeometry(0.07, 0.07, 1.1, 18).rotateZ(1.571), [0, 1.02, 0], { c: 0xd0d4d6 })
    kit.box(iron, [0.95, 0.8, 0], [0.35, 0.36, 0.36], { c: 0x4a7a66, b: 0.04 })
    kit.box(iron, [0.3, 0.8, 0.24], [0.4, 0.2, 0.5], { c: 0x4a7a66, b: 0.02 })
    kit.cable(iron, [[-0.3, 1.3, -0.2], [-0.1, 1.9, -0.1], [0.1, 1.5, 0.1]], 0.014, 0x1c1c1e, 10)
    kit.lathe(kit.glow(3, 12), [0.1, 1.42, 0.1], [[0.09, 0], [0.03, 0.1]], 12, { c: 0xffd8a0 })
    for (let k = 0; k < 24; k++) kit.box(steel, [(kit.roll() - 0.5) * 2, 0.001, 0.5 + kit.roll() * 0.4], [0.05, 0.02, 0.012], { turn: kit.roll() * 3, c: 0x8a9ab0 })
  })
  lathe(-3.4, 12, 0.1)
  lathe(-3.4, 15.2, 0.1)
  lathe(-3.4, 18.4, 0.1)
  kit.at(3.3, FL, 15.5, 0, () => {
    kit.box(iron, [0, 0, 0], [2.7, 0.8, 2], { c: 0x36444a, b: 0.04 })
    for (const s of [-1, 1]) kit.box(iron, [s * 1.05, 0.8, 0], [0.5, 4.4, 1.3], { c: 0x4a5f66, b: 0.05 })
    kit.box(iron, [0, 4.6, 0], [2.8, 1.3, 1.6], { c: 0x4a5f66, b: 0.06 })
    kit.box(paint, [0, 5.1, -0.81], [1.8, 0.3, 0.012], { c: 0xc8a02a })
    kit.box(iron, [0, 0.8, 0], [1.5, 0.25, 1.2], { c: 0x2a2d30 })
    kit.box(kit.glow(5, 6), [0, 1.05, 0], [0.8, 0.24, 0.5], { c: 0xff5a14, b: 0.04 })
    const ram = kit.part([0, 2.6, 0], (p) => {
      p.box(steel, [0, 0.4, 0], [0.5, 1.9, 0.5], { c: 0xb0b4b6 })
      p.box(iron, [0, 0, 0], [1.45, 0.5, 1.1], { c: 0x2a2d30, b: 0.03 })
    })
    let beat = 0
    kit.ticks.push((dt, _, hero) => {
      const was = beat
      beat = (beat + dt / 5.5) % 1
      ram.position.y = beat < 0.1 ? 2.6 - (beat / 0.1) ** 2 * 1.3 : beat < 0.55 ? 1.3 + ((beat - 0.1) / 0.45) * 1.3 : 2.6
      if (was < 0.1 && beat >= 0.1) hiss(0.5, 90, { gain: Math.min(1, 8 / Math.max(4, 16 - hero.z)), q: 2, type: 'lowpass' })
    })
  })
  for (const [x, z, n] of [[4.8, 11, 5], [-1.2, 20.6, 7]]) for (let k = 0; k < n; k++) kit.add(steel, new THREE.CylinderGeometry(0.16, 0.16, 2.2, 14).rotateX(1.571), [x + (k % 3) * 0.34 - (k > 2 ? 0 : 0.17), FL + 0.16 + Math.floor(k / 3) * 0.29, z], { c: 0x8a7a70 })
  kit.box(kit.glow(4.5, 5), [2.6, FL + 0.7, Z1 - 0.06], [1.6, 1.4, 0.06], { c: 0xff6a1a })
  kit.box(iron, [2.6, FL, Z1 - 0.3], [2.8, 0.7, 0.5], { c: 0x3a2a24 })
  for (const s of [-1, 1]) kit.box(iron, [2.6 + s * 1.1, FL, Z1 - 0.3], [0.6, 3, 0.5], { c: 0x5a4034 })
  kit.box(iron, [2.6, FL + 2.1, Z1 - 0.3], [2.8, 1, 0.5], { c: 0x5a4034 })
  for (const x of [-3, 3]) for (const z of [11.6, 15, 18.4, 21.6]) {
    kit.rod(iron, [x, 7.1, z], [x, 6.8, z], 0.02, 0x2a2d30, 5)
    kit.lathe(iron, [x, 6.5, z], [[0.3, 0], [0.2, 0.18], [0.06, 0.32]], 18, { c: 0x3a4648 })
    kit.lathe(kit.glow(6, 130), [x, 6.5, z], [[0, 0], [0.22, 0.02]], 16, { c: 0xffe4c0 })
  }
  const sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5, 1.6) }), 60)
  sparks.frustumCulled = false
  sparks.userData.moving = true
  kit.group.add(sparks)
  const flying = Array.from({ length: 60 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: Math.random() }))
  const dummy = new THREE.Object3D()
  kit.ticks.push((dt, time) => {
    const on = Math.sin(time * 0.9) > -0.2
    flying.forEach((s, i) => {
      s.t -= dt
      if (s.t <= 0) {
        s.t = 0.4 + Math.random() * 0.7
        s.p.set(-0.6, on ? FL + 0.9 : -50, 17.6)
        s.v.set((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.7) * 4)
      }
      s.v.y -= 9.8 * dt
      s.p.addScaledVector(s.v, dt)
      dummy.position.copy(s.p)
      dummy.lookAt(s.p.clone().add(s.v))
      dummy.updateMatrix()
      sparks.setMatrixAt(i, dummy.matrix)
    })
    sparks.instanceMatrix.needsUpdate = true
  })
  kit.box(iron, [-0.6, FL, 17.7], [1.2, 0.85, 0.8], { c: 0x3a3634 })
  person(kit, 0, [-0.6, FL, 18.6], Math.PI)
  act(kit, [0.8, 0, 8.2], 1.6, 'смотреть, как работает пресс', chat(['Бум. Пол вздрогнул, чай у вахтёра вздрогнул, ты тоже. Пресс доволен.', 'Заготовка светится, как мандарин под фонарём. Руками не брать.', 'Сварщик машет. Наверное, «С Новым годом». Или «закрой глаза».']))
  act(kit, [0.4, 0, 0.9], 0.6, 'сверить часы', () => {
    tone([[note('A5'), 0, 0.1], [note('A5'), 1, 0.1], [note('A6'), 2, 0.4]], { type: 'sine', gain: 0.08 })
    say('23:51. Успеваешь ко второму тосту.')
  })
  kit.beams.push(
    { at: [0, 3.45, 3.6], to: [0, 0, 3.8], color: 0xf2f6e8, power: 12, angle: 1.36, soft: 0.7 },
    { at: [3.3, 7.6, 12.2], to: [1.5, FL, 16], color: 0xffe2bc, power: 150, angle: 0.75, soft: 0.8 },
  )
}
