import * as THREE from 'three'
import { say } from '../actions'
import { hiss, Kit, note, picture, print, rng, Sheet, soil, tone, type XYZ } from './kit'
import type { Plan } from './plan'
import { act, chat, lights, night, person, plaster, rug, tiles, wood } from './stuff'

const H = 2.9

export const cafe = (origin: THREE.Vector3): Plan => ({
  key: 'cafe',
  room: { name: 'шаурма «Вкус Востока»', door: [-6.63, 187.89], face: 2.39, yaw: 0, step: -2.7 },
  origin,
  entry: [1.9, 0, 1.3],
  low: [-3.9, -0.2, -0.4],
  high: [3.9, 3.16, 6.88],
  cell: 0.3,
  voxel: 0.07,
  bright: 2.7,
  zones: [{ low: [-3.5, 0, 0], high: [3.5, H, 6.5], eye: [0, 1.7, 2.4] }],
  build,
})

function build(kit: Kit) {
  const paint = kit.paint(0.5)
  const gloss = kit.paint(0.2)
  const matte = kit.paint(0.92)
  const steel = kit.cloth(picture(256, 256, (g, w, h) => {
    g.fillStyle = '#c4c8ca'
    g.fillRect(0, 0, w, h)
    const roll = rng(4)
    for (let k = 0; k < 500; k++) {
      g.fillStyle = `rgba(${roll() > 0.5 ? '255,255,255' : '40,44,48'},${roll() * 0.16})`
      g.fillRect(roll() * w - 60, roll() * h, 40 + roll() * 160, 1)
    }
  }), 0.6, 0.32, { metalness: 0.85 })
  const chrome = kit.paint(0.15, 0.95)
  const wall = kit.cloth(plaster('#d8b27a', 0.3), 2.6, 0.9)
  const oak = kit.cloth(wood('#8a5a30', '#33180a', { planks: 4 }), 0.9, 0.45)
  const floor = kit.cloth(tiles(5, ['#8a6a50', '#7a5a42', '#94745a'], '#3f3228', { dirt: 0.3, gap: 3, pattern: (x, y) => (x * 3 + y * 7) % 3 }), 1.7, 0.32)
  const white = kit.cloth(tiles(6, ['#e6e8e4', '#dfe2dd'], '#9a9c96', { dirt: 0.3, gap: 3, bond: 0.5 }), 0.9, 0.14)
  const zellige = kit.cloth(picture(512, 512, (g, w, h) => {
    g.fillStyle = '#e8dcc0'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const [cx, cy] = [x * 128 + 64, y * 128 + 64]
      for (const [r, c] of [[60, '#1f5a7a'], [48, '#e8dcc0'], [42, '#c8502a'], [28, '#e0a83a'], [16, '#1f5a7a']] as const) {
        g.fillStyle = c
        g.beginPath()
        for (let k = 0; k < 16; k++) g.lineTo(cx + Math.cos(k * 0.3927) * r * (k % 2 ? 0.76 : 1), cy + Math.sin(k * 0.3927) * r * (k % 2 ? 0.76 : 1))
        g.fill()
      }
      g.fillStyle = '#2a7a5a'
      g.save()
      g.translate(x * 128, y * 128)
      g.rotate(0.785)
      g.fillRect(-14, -14, 28, 28)
      g.restore()
    }
    g.fillStyle = 'rgba(60,40,20,.5)'
    for (let k = 0; k <= 4; k++) { g.fillRect(k * 128 - 1, 0, 2, h); g.fillRect(0, k * 128 - 1, w, 2) }
    soil(g, w, h, '60,40,20', 0.3, 1)
  }), 0.8, 0.2)

  kit.slab(floor, [-3.5, 3.5], [-0.2, 0], [0, 6.5])
  kit.slab(matte, [-3.7, 3.7], [H, H + 0.2], [-0.2, 6.7], { c: 0x3a2a20 })
  for (let k = 0; k < 6; k++) kit.box(oak, [0, H - 0.14, 0.6 + k * 0.85], [7, 0.14, 0.13], { b: 0.01, c: 0x8a7060 })
  kit.slab(wall, [-3.7, -3.5], [0, H], [-0.2, 6.7])
  kit.slab(wall, [3.5, 3.7], [0, H], [-0.2, 6.7])
  kit.slab(white, [-3.5, 3.5], [0, H], [6.5, 6.7])
  for (const [x, y] of [[[-3.5, -2.9], [0, H]], [[-2.9, 0.7], [0, 0.85]], [[-2.9, 0.7], [2.35, H]], [[0.7, 1.4], [0, H]], [[1.4, 2.4], [2.15, H]], [[2.4, 3.5], [0, H]]] as [[number, number], [number, number]][]) kit.slab(wall, x, y, [-0.2, 0])
  for (const s of [-1, 1]) {
    kit.box(zellige, [s * 3.47, 0, 1.75], [0.05, 1.05, 3.5])
    kit.box(oak, [s * 3.46, 1.05, 1.75], [0.08, 0.07, 3.5], { b: 0.01 })
  }
  kit.panel(kit.screen(night(), 0.9, 0.35), [-1.1, 1.9, -1.6], 11, 5.5)
  const pane = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, vertexColors: true })
  kit.panel(pane, [-1.1, 1.6, -0.1], 3.6, 1.5)
  for (const x of [-2.87, -1.1, 0.67]) kit.box(gloss, [x, 0.85, -0.1], [0.07, 1.5, 0.08], { c: 0xe8e8e4, b: 0.01 })
  for (const y of [0.85, 2.29]) kit.box(gloss, [-1.1, y, -0.1], [3.6, 0.07, 0.08], { c: 0xe8e8e4, b: 0.01 })
  kit.box(gloss, [-1.1, 0.82, 0.04], [3.7, 0.04, 0.28], { c: 0xe8e4da, b: 0.01 })
  kit.at(1.9, 0, -0.06, 0, () => {
    kit.box(gloss, [0, 0, 0], [0.96, 2.12, 0.06], { c: 0xe8e8e4, b: 0.01, solid: true })
    kit.box(kit.paint(0.05), [0, 0.95, 0.031], [0.7, 1.05, 0.006], { c: 0x14202a })
    kit.box(chrome, [-0.39, 0.95, 0.06], [0.03, 0.2, 0.05], { b: 0.01 })
    kit.box(gloss, [0, 0.45, 0.035], [0.7, 0.32, 0.01], { c: 0xdcdcd8, b: 0.004 })
  })
  kit.box(matte, [1.9, 0.002, 0.65], [0.95, 0.02, 0.6], { c: 0x2a2a2c, b: 0.006 })

  const sheet = new Sheet(2048, 770)
  const menu = sheet.draw(900, 380, (g, w, h) => {
    g.fillStyle = '#14100c'
    g.fillRect(0, 0, w, h)
    print(g, 'ВКУС ВОСТОКА', w / 2, 36, 44, '#ffb03a', { font: '"Russo One", sans-serif', weight: 400 })
    const list = [['Шаурма классическая', '230'], ['Шаурма «Химмаш XXL»', '320'], ['Шаурма без лука (зачем?)', '230'], ['Шаверма (для гостей из СПб)', '250'], ['Самса с мясом', '120'], ['Лагман', '260'], ['Плов по пятницам', '280'], ['Лепёшка из тандыра', '50'], ['Чай с чабрецом', '40'], ['Айран', '70'], ['Соус острый', '30'], ['Соус очень острый', '0']]
    list.forEach(([name, cost], k) => {
      const [x, y] = [k < 6 ? 30 : 470, 92 + (k % 6) * 48]
      print(g, name, x, y, 26, '#f4ead8', { align: 'left', weight: 600, fit: 310 })
      print(g, `${cost} ₽`, x + 400, y, 28, '#ffd24a', { align: 'right', weight: 800 })
      g.fillStyle = 'rgba(255,255,255,.14)'
      g.fillRect(x, y + 20, 400, 1)
    })
  })
  const food = [0, 1, 2].map((n) => sheet.draw(280, 200, (g, w, h) => {
    const back = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, 170)
    back.addColorStop(0, ['#f0a83a', '#e0502a', '#6ab04a'][n])
    back.addColorStop(1, '#3a140a')
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
    const roll = rng(n + 4)
    g.save()
    g.translate(w / 2, h * 0.47)
    if (n === 0) {
      g.rotate(-0.4)
      g.fillStyle = '#e0b878'
      g.beginPath()
      g.ellipse(0, 0, 98, 34, 0, 0, 7)
      g.fill()
      for (let k = 0; k < 40; k++) { g.fillStyle = ['#7a3a18', '#5a9a2a', '#c8301e', '#f4ecd8', '#8a4a20'][k % 5]; g.beginPath(); g.ellipse(76 + roll() * 30, (roll() - 0.5) * 52, 11, 6, roll() * 3, 0, 7); g.fill() }
      for (let k = 0; k < 12; k++) { g.fillStyle = 'rgba(120,60,20,.5)'; g.beginPath(); g.ellipse(-70 + roll() * 120, (roll() - 0.5) * 40, 10, 4, 0.2, 0, 7); g.fill() }
    } else if (n === 1) for (let k = 0; k < 3; k++) {
      g.fillStyle = ['#c88a3a', '#d89a4a', '#b87a2e'][k]
      g.beginPath()
      g.moveTo(-90 + k * 60, 46)
      g.lineTo(-34 + k * 60, -46)
      g.lineTo(30 + k * 60, 46)
      g.fill()
      g.fillStyle = '#2a1a0c'
      for (let i = 0; i < 14; i++) g.fillRect(-60 + k * 60 + roll() * 60, 10 + roll() * 30, 3, 3)
    } else {
      g.fillStyle = '#f0f0ea'
      g.beginPath()
      g.ellipse(0, 10, 104, 62, 0, 0, 7)
      g.fill()
      for (let k = 0; k < 260; k++) { g.fillStyle = ['#f0c860', '#e8b040', '#e07a2a', '#7a4420'][k % 4]; g.beginPath(); g.ellipse((roll() - 0.5) * 150 * Math.sqrt(roll()), (roll() - 0.5) * 80, 6, 3, roll() * 3, 0, 7); g.fill() }
    }
    g.restore()
    print(g, ['ШАУРМА', 'САМСА', 'ПЛОВ'][n], w / 2, h - 24, 34, '#fff', { font: '"Russo One", sans-serif', weight: 400 })
  }))
  const wifi = sheet.draw(260, 180, (g, w, h) => {
    g.fillStyle = '#f6f0e0'
    g.fillRect(0, 0, w, h)
    print(g, 'ПАРОЛЬ ОТ WI-FI:', w / 2, 34, 24, '#2a2420')
    print(g, 'сначала_закажи', w / 2, 82, 30, '#b8301e', { fit: w - 24 })
    print(g, 'В долг не даём даже себе', w / 2, 142, 20, '#2a2420', { weight: 500, fit: w - 20 })
  })
  const tapestry = sheet.draw(620, 380, (g, w, h) => rug(g, w, h, '#7a2a1a', '#1f2f3a'))
  const cans = ['КОЛОКОЛА', 'ТАРХУН', 'АЙРАН', 'ЧАЙ ЛИМОН', 'ВОДА'].map((t, k) => sheet.draw(120, 90, (g, w, h) => {
    g.fillStyle = ['#8a1a14', '#1f8a3a', '#e8f0f4', '#e0a82a', '#4aa0d8'][k]
    g.fillRect(0, 0, w, h)
    print(g, t, w / 2, h / 2, 30, k === 2 ? '#1f4a8a' : '#fff', { fit: w - 12, weight: 800 })
  }))
  const art = kit.art(sheet.texture(), { roughness: 0.5 })
  const lit = kit.screen((art.map as THREE.Texture), 1.25, 1.6)

  const Z = 3.75
  kit.at(-0.9, 0, Z, Math.PI, () => {
    kit.box(oak, [0, 0, 0], [5.2, 0.98, 0.5], { solid: true })
    kit.solid([0, 1, -0.1], [5.2, 0.6, 0.4])
    for (let k = 0; k < 11; k++) kit.box(oak, [-2.4 + k * 0.48, 0.06, 0.255], [0.44, 0.86, 0.02], { b: 0.006, c: k % 2 ? 0xe0d0c0 : 0xb8a898 })
    kit.box(steel, [0, 0.98, -0.02], [5.26, 0.045, 0.62], { b: 0.01 })
    const glass = new THREE.MeshStandardMaterial({ color: 0xc8dce0, roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, vertexColors: true })
    kit.box(glass, [-1.2, 1.03, 0.24], [2.3, 0.36, 0.012])
    kit.box(glass, [-1.2, 1.38, 0.08], [2.3, 0.012, 0.33])
    for (const x of [-2.35, -0.05]) kit.box(chrome, [x, 1.025, 0.24], [0.02, 0.37, 0.02], {})
    for (let k = 0; k < 7; k++) {
      const x = -2.16 + k * 0.32
      kit.box(chrome, [x, 1.02, 0.06], [0.3, 0.07, 0.24], { c: 0xd0d4d6, b: 0.01 })
      for (let i = 0; i < 34; i++) kit.box(matte, [x + (kit.roll() - 0.5) * 0.24, 1.075 + kit.roll() * 0.03, 0.06 + (kit.roll() - 0.5) * 0.18], [0.045, 0.008, k === 1 ? 0.045 : 0.014], { turn: kit.roll() * 3, tilt: kit.roll() * 0.6, c: [[0xd8e8b0, 0xc8dc98], [0xd8321e, 0xe84a2a], [0x4a8a2a, 0x7ab84a], [0xe87a1e, 0xf08a2a], [0x8a2a5a, 0xf0e0f0], [0xe8c02a, 0xf0d04a], [0x8a4a20, 0x6a3414]][k][i % 2] })
    }
    kit.box(gloss, [1.35, 1.025, 0.0], [0.3, 0.05, 0.34], { c: 0x17191c, b: 0.01 })
    kit.box(gloss, [1.35, 1.09, -0.08], [0.3, 0.2, 0.03], { c: 0x17191c, b: 0.008, tilt: -0.25 })
    for (let k = 0; k < 4; k++) kit.lathe(gloss, [0.35 + k * 0.1, 1.025, 0.1], [[0, 0], [0.034, 0], [0.036, 0.13], [0.012, 0.16], [0.005, 0.21], [0, 0.21]], 12, { c: [0xf4f0e4, 0xc8281a, 0xe0a02a, 0x5a8a2a][k] })
    kit.box(steel, [0.95, 1.025, 0.02], [0.2, 0.12, 0.13], { b: 0.006 })
    for (let k = 0; k < 9; k++) kit.box(matte, [0.95, 1.05 + k * 0.012, 0.02], [0.17, 0.01, 0.12], { c: 0xf6f4ee, turn: (kit.roll() - 0.5) * 0.1 })
    kit.lathe(gloss, [1.95, 1.025, 0.02], [[0, 0], [0.11, 0], [0.12, 0.03], [0.13, 0.05], [0.12, 0.05], [0, 0.02]], 20, { c: 0x1f5a7a })
    for (let k = 0; k < 7; k++) kit.tilt(1.95 + Math.cos(k * 0.9) * 0.05, 1.07 + k * 0.01, 0.02 + Math.sin(k * 0.9) * 0.04, [0, k, 0], () => kit.add(matte, new THREE.ConeGeometry(0.07, 0.05, 3), [0, 0, 0], { c: k % 2 ? 0xc8883a : 0xb8742c }))
  })

  const spit = (x: number, thick: number) => kit.at(x, 0, 5.75, Math.PI, () => {
    kit.box(steel, [0, 0.98, -0.18], [0.5, 1.05, 0.14], { b: 0.01 })
    kit.box(kit.glow(2.4, 2.4), [0, 1.12, -0.106], [0.36, 0.8, 0.008], { c: 0xff5a18 })
    for (let k = 0; k < 9; k++) kit.box(steel, [0, 1.13 + k * 0.095, -0.098], [0.38, 0.012, 0.012])
    kit.box(steel, [0, 0.98, 0.1], [0.52, 0.03, 0.5], { b: 0.01 })
    kit.box(steel, [0, 2.0, 0.05], [0.5, 0.04, 0.4], { b: 0.01 })
    const g = new THREE.CylinderGeometry(1, 1, 0.68, 30, 26).translate(0, 0, 0)
    const p = g.getAttribute('position')
    const colors = new Float32Array(p.count * 3)
    const roll = rng(9)
    const tone2 = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      const [a, y] = [Math.atan2(p.getZ(i), p.getX(i)), p.getY(i) / 0.68 + 0.5]
      const layer = Math.sin(y * 92) * 0.006
      const r = Math.hypot(p.getX(i), p.getZ(i)) * (thick * (0.62 + y * 0.42 - (y > 0.94 ? (y - 0.94) * 4 : 0)) + layer + Math.sin(a * 5 + y * 9) * 0.006 + (roll() - 0.5) * 0.008)
      p.setX(i, Math.cos(a) * r)
      p.setZ(i, Math.sin(a) * r)
      tone2.set([0x9a5226, 0x7a3a18, 0xb86a34, 0x5a2810, 0xa85c2a][Math.floor(roll() * 5)])
      colors.set([tone2.r, tone2.g, tone2.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.computeVertexNormals()
    const meat = kit.mesh(g, kit.paint(0.34), [0, 1.46, 0.1])
    kit.rod(chrome, [0, 1.0, 0.1], [0, 2.02, 0.1], 0.009)
    kit.ticks.push((dt) => { meat.rotation.y += dt * 0.7 })
  })
  kit.slab(steel, [-3.5, 1.7], [0, 0.94], [5.55, 6.48], { b: 0.01 })
  kit.box(steel, [-0.9, 0.94, 6.0], [5.2, 0.04, 0.98], { b: 0.01 })
  spit(-0.1, 0.19)
  spit(-0.75, 0.15)
  kit.at(-2.0, 0, 6.0, Math.PI, () => {
    kit.box(gloss, [0, 0.98, 0], [0.9, 0.14, 0.6], { c: 0x2a2c2e, b: 0.02 })
    kit.box(kit.paint(0.35, 0.4), [0, 1.12, 0.02], [0.82, 0.015, 0.5], { c: 0x1a1a1c })
    kit.tilt(0, 1.16, -0.25, [-0.9, 0, 0], () => kit.box(steel, [0, 0, 0.25], [0.84, 0.05, 0.5], { b: 0.012 }))
    for (let k = 0; k < 3; k++) kit.tilt(-0.24 + k * 0.24, 1.165, 0.04, [Math.PI / 2, 0, 0.1 * k], () => kit.add(matte, new THREE.CapsuleGeometry(0.036, 0.24, 6, 12), [0, 0, 0], { c: 0xe0b880 }))
    for (let k = 0; k < 4; k++) kit.box(kit.glow(3, 0.3), [-0.3 + k * 0.2, 1.05, 0.302], [0.012, 0.012, 0.004], { c: k ? 0xff3a1a : 0x3aff5a })
  })
  kit.at(1.1, 0, 6.05, Math.PI, () => {
    kit.lathe(chrome, [0, 0.98, 0], [[0, 0], [0.13, 0], [0.1, 0.04], [0.06, 0.08], [0.15, 0.2], [0.17, 0.34], [0.14, 0.46], [0.06, 0.5], [0.05, 0.56], [0, 0.57]], 26, { c: 0xe0a848 })
    kit.lathe(gloss, [0, 1.55, 0], [[0, 0], [0.05, 0], [0.085, 0.06], [0.05, 0.12], [0.02, 0.14], [0, 0.15]], 18, { c: 0x1f4a7a })
    for (const s of [-1, 1]) kit.cable(chrome, [[s * 0.15, 1.36, 0], [s * 0.24, 1.38, 0], [s * 0.23, 1.26, 0], [s * 0.15, 1.24, 0]], 0.011, 0xe0a848, 12)
    kit.rod(chrome, [0, 1.12, 0.12], [0, 1.1, 0.22], 0.011, 0xe0a848)
    kit.box(chrome, [0, 1.12, 0.19], [0.012, 0.05, 0.012], { c: 0xe0a848 })
  })
  kit.box(steel, [-0.9, 2.1, 6.15], [3.4, 0.42, 0.66], { b: 0.03 })
  kit.box(kit.glow(2.4, 6), [-0.9, 2.092, 6.05], [2.6, 0.01, 0.1], { c: 0xfff0d8 })
  kit.at(-0.9, 2.42, Z + 0.05, Math.PI, () => {
    kit.box(gloss, [0, -0.3, -0.05], [4.4, 0.66, 0.08], { c: 0x17120e, b: 0.01 })
    kit.panel(lit, [0.9, 0.03, -0.006], 1.5, 0.62, { uv: menu })
    food.forEach((rect, k) => kit.panel(lit, [-1.72 + k * 0.84, 0.03, -0.006], 0.8, 0.6, { uv: rect }))
    for (const x of [-1.9, 1.9]) kit.rod(paint, [x, 0.3, -0.05], [x, 0.5, -0.05], 0.01, 0x17120e)
  })

  kit.at(2.95, 0, 5.4, Math.PI, () => {
    kit.box(gloss, [0, 0, -0.1], [0.78, 1.98, 0.6], { c: 0x9a1a14, b: 0.02, solid: true })
    kit.box(kit.glow(0.3, 3), [0, 0.2, 0.205], [0.66, 1.5, 0.004], { c: 0xe8f4ff })
    kit.box(kit.glow(1.1, 1), [0, 1.76, 0.205], [0.7, 0.17, 0.01], { c: 0xffd8a0 })
    for (let r = 0; r < 4; r++) {
      kit.box(steel, [0, 0.22 + r * 0.37, 0.28], [0.64, 0.01, 0.14])
      for (let k = 0; k < 7; k++) {
        const [x, n] = [-0.27 + k * 0.09, (r * 2 + (k >> 1)) % 5]
        kit.lathe(gloss, [x, 0.23 + r * 0.37, 0.29], [[0, 0], [0.034, 0.005], [0.034, 0.17], [0.014, 0.23], [0.014, 0.27], [0, 0.27]], 10, { c: [0x3a0a08, 0x1f8a3a, 0xf0f0ea, 0xb8701a, 0x9ac8e0][n] })
        kit.add(art, new THREE.CylinderGeometry(0.0352, 0.0352, 0.085, 10, 1, true, -1.57, 3.14), [x, 0.23 + r * 0.37 + 0.1, 0.29], { uv: cans[n] })
      }
    }
    for (const s of [-1, 1]) kit.box(kit.glow(2.4, 6), [s * 0.325, 0.24, 0.35], [0.012, 1.46, 0.012], { c: 0xf4f8ff })
    kit.box(pane, [0, 0.2, 0.38], [0.7, 1.54, 0.01])
    for (const s of [-1, 1]) kit.box(gloss, [s * 0.36, 0.16, 0.3], [0.05, 1.6, 0.18], { c: 0x17191c })
  })

  const table = (x: number, z: number, turn: number, fill: number) => kit.at(x, 0, z, turn, () => {
    kit.box(oak, [0, 0.73, 0], [0.76, 0.035, 0.7], { b: 0.012 })
    kit.solid([0, 0, 0], [0.76, 0.76, 0.7])
    kit.lathe(paint, [0, 0, 0], [[0, 0], [0.24, 0], [0.22, 0.02], [0.035, 0.05], [0.03, 0.73]], 18, { c: 0x17191c })
    kit.box(steel, [0.05, 0.765, -0.22], [0.11, 0.09, 0.08], { b: 0.006 })
    kit.box(matte, [0.05, 0.78, -0.22], [0.09, 0.1, 0.05], { c: 0xf6f4ee })
    for (const k of [0, 1]) kit.lathe(gloss, [-0.1 - k * 0.06, 0.765, -0.23], [[0, 0], [0.02, 0], [0.018, 0.07], [0, 0.08]], 10, { c: k ? 0x2a2a2c : 0xf0f0ea })
    if (fill) {
      kit.box(gloss, [0.1, 0.765, 0.1], [0.34, 0.012, 0.24], { c: 0x7a2a1a, b: 0.006, turn: 0.1 })
      kit.tilt(0.1, 0.81, 0.1, [Math.PI / 2, 0, 1.2], () => {
        kit.add(matte, new THREE.CapsuleGeometry(0.035, 0.17, 6, 12), [0, 0, 0], { c: 0xe0b880 })
        kit.tube(gloss, [0, -0.13, 0], 0.04, 0.041, 0.13, 14, { c: 0xe8eaec })
      })
      kit.lathe(gloss, [-0.18, 0.765, 0.08], [[0, 0], [0.028, 0], [0.034, 0.08], [0.031, 0.08], [0.026, 0.03], [0, 0.03]], 14, { c: 0xe8b0a0 })
      kit.tube(kit.paint(0.05), [-0.18, 0.83, 0.08], 0.03, 0.03, 0.002, 12, { c: 0x8a3208 })
    }
    for (const s of [-1, 1]) kit.at(0, 0, s * 0.62, s > 0 ? Math.PI : 0, () => {
      kit.box(oak, [0, 0.44, 0], [0.38, 0.03, 0.36], { b: 0.01 })
      for (const a of [-0.16, 0.16]) for (const b of [-0.15, 0.15]) kit.rod(paint, [a, 0, b], [a, b < 0 ? 0.88 : 0.44, b], 0.012, 0x17191c)
      kit.box(oak, [0, 0.68, -0.155], [0.36, 0.2, 0.018], { b: 0.008 })
      kit.solid([0, 0, 0], [0.36, 0.7, 0.34])
    })
  })
  table(-2.85, 1.15, 0, 1)
  table(-1.0, 1.05, 0, 0)
  kit.at(-3.49, 1.72, 2.15, Math.PI / 2, () => {
    kit.panel(art, [0, 0.1, 0.012], 1.9, 1.16, { uv: tapestry })
    kit.rod(paint, [-1.0, 0.7, 0.02], [1.0, 0.7, 0.02], 0.014, 0x8a5a2a)
  })
  kit.panel(art, [3.49, 1.6, 1.2], 0.42, 0.29, { uv: wifi, turn: -Math.PI / 2 })
  kit.lathe(gloss, [3.2, 0, 0.5], [[0, 0], [0.13, 0], [0.18, 0.3], [0.19, 0.32], [0.16, 0.32], [0, 0.28]], 18, { c: 0xa85a2a })
  for (let k = 0; k < 16; k++) {
    const a = k * 2.4
    const l = 0.35 + (k % 4) * 0.09
    kit.add(matte, new THREE.ConeGeometry(0.035, l, 4).translate(0, l / 2, 0).scale(1, 1, 0.25), [3.2, 0.3, 0.5], { turn: a, tilt: 0.25 + (k % 3) * 0.22, c: [0x2f6a34, 0x3a7a3a, 0x255a2c][k % 3] })
  }

  const lamp = (x: number, z: number, c: number, r = 0.15, y = 2.0) => {
    kit.rod(paint, [x, y + r * 1.6, z], [x, H, z], 0.004, 0x17120e, 4)
    kit.lathe(kit.glow(1.3, 10), [x, y, z], [[0, 0], [r * 0.5, r * 0.12], [r, r * 0.75], [r * 0.8, r * 1.3], [r * 0.3, r * 1.6]], 16, { c })
    for (let k = 0; k < 8; k++) kit.cable(chrome, [[x, y - 0.005, z], [x + Math.cos(k * 0.785) * r * 0.55, y + r * 0.1, z + Math.sin(k * 0.785) * r * 0.55], [x + Math.cos(k * 0.785) * r * 1.02, y + r * 0.75, z + Math.sin(k * 0.785) * r * 1.02], [x + Math.cos(k * 0.785) * r * 0.32, y + r * 1.6, z + Math.sin(k * 0.785) * r * 0.32]], 0.004, 0xc8923a, 10)
    kit.lathe(chrome, [x, y + r * 1.55, z], [[r * 0.34, 0], [r * 0.2, r * 0.3], [0, r * 0.45]], 12, { c: 0xc8923a })
  }
  lamp(-2.85, 1.15, 0xffbe80)
  lamp(-1.0, 1.05, 0xffa468, 0.13)
  lamp(1.0, 2.3, 0xffd098, 0.16, 2.2)
  lamp(2.7, 2.6, 0x4ab0c0, 0.12, 2.15)
  const spots: XYZ[] = []
  for (let k = 0; k <= 44; k++) spots.push([-2.95 + (k / 44) * 3.7, 2.36 - Math.abs(Math.sin((k / 44) * 12.56)) * 0.12, 0.03])
  lights(kit, spots, { size: 0.012, power: 5, mode: 0 })

  person(kit, 0, [-1.55, 0, 4.75], Math.PI + 0.15)
  person(kit, 3, [-2.35, 0, 2.55], 0.6)
  let ate = 0
  act(kit, [-0.8, 0, 3.1], 1.25, 'купить шаурму', () => {
    hiss(1.6, 3800, { gain: 0.16, q: 0.6 })
    hiss(0.12, 1500, { start: 1.7, gain: 0.4 })
    say(['«Брат, как себе делаю». Хрустит, течёт, счастье по локоть.', '«Острый?» «Чуть-чуть». Чуть-чуть оказалось мнением повара.', '«Третья бесплатно, если первые две были сегодня». Живот голосует против, душа за.'][ate++ % 3], 6)
  })
  act(kit, [1.1, 0, 3.2], 1, 'налить чаю с чабрецом', () => {
    hiss(1.4, 900, { gain: 0.12, q: 2 })
    say('Чай горячий, стакан тонкий, пальцы терпеливые.')
  })
  act(kit, [2.7, 0, 4.5], 1, 'выбрать лимонад', chat(['Тархун. Цвет как у подъезда, вкус как у детства.', 'Айран: для тех, кто взял «очень острый».']))
  act(kit, [-2.35, 0, 1.95], 0.8, 'поговорить с посетителем', chat(['«Я после смены. Тут плов по пятницам, а я по четвергам прихожу, занимаю».', '«Попросил без лука. Повар плакал сильнее, чем от лука».']))
  act(kit, [2.95, 0, 1.2], 0.8, 'подключиться к Wi-Fi', () => {
    tone([[note('E5'), 0, 0.15], [note('A5'), 0.14, 0.3]], { type: 'sine', gain: 0.08 })
    say('Пароль принят: «сначала_закажи». Сеть честная, как и хозяин.')
  })
  kit.beams.push(
    { at: [-0.4, 2.7, 2.0], to: [-0.6, 0, 2.3], color: 0xffd8ac, power: 7, angle: 1.3, soft: 0.8 },
    { at: [-0.9, 2.6, 4.7], to: [-0.9, 0.9, 5.4], color: 0xffe8c8, power: 3, angle: 1.2, soft: 0.8 },
  )
  kit.bulbs.push({ at: [-0.4, 1.5, 5.3], color: 0xffa060, power: 0.5, reach: 3 })
}
