import * as THREE from 'three'
import { say } from '../actions'
import { DK_ANGLE, dkPoint } from '../dk'
import { hiss, Kit, note, picture, print, rng, Sheet, soil, tone, type Ink, type XYZ } from './kit'
import { Mirror } from './light'
import type { Plan } from './plan'
import { act, chat, curtain, fir, frame, lights, marble, night, person, plaster, weave, wood } from './stuff'

const porch = dkPoint(28, 2.7)
const H = 5
const T = 7.2
const S = 1.05

export const palace = (origin: THREE.Vector3): Plan => ({
  key: 'dk',
  room: { name: 'ДК «Химмаш»', door: [porch.x, porch.z], face: DK_ANGLE, yaw: 0, step: 0.34 },
  origin,
  entry: [0, 0, 1.9],
  low: [-9.4, -0.2, -0.4],
  high: [12.4, 7.4, 28.8],
  cell: 0.48,
  voxel: 0.12,
  bright: 1.25,
  zones: [
    { low: [-9, 0, 0], high: [9, H, 10.2], eye: [0, 1.9, 4.2] },
    { low: [-9, 0, 10.2], high: [9, T, 28.6], eye: [0, 3, 20] },
  ],
  build,
})

function mosaic(w: number, h: number, draw: (g: Ink) => void) {
  const small = document.createElement('canvas')
  small.width = w
  small.height = h
  const s = small.getContext('2d', { willReadFrequently: true })!
  draw(s)
  const data = s.getImageData(0, 0, w, h).data
  return (g: Ink, W: number, HH: number) => {
    const roll = rng(9)
    const k = W / w
    g.fillStyle = '#4a4238'
    g.fillRect(0, 0, W, HH)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const t = 0.78 + roll() * 0.44
      g.fillStyle = `rgb(${data[i] * t},${data[i + 1] * t},${data[i + 2] * t})`
      g.save()
      g.translate((x + 0.5) * k, (y + 0.5) * k)
      g.rotate((roll() - 0.5) * 0.35)
      g.fillRect(-k * 0.42, -k * 0.42, k * (0.76 + roll() * 0.12), k * (0.76 + roll() * 0.12))
      g.restore()
    }
  }
}

function build(kit: Kit) {
  kit.cuts = [10.3]
  const paint = kit.paint(0.5)
  const gloss = kit.paint(0.18)
  const matte = kit.paint(0.92)
  const brass = kit.paint(0.22, 0.9)
  const black = kit.paint(0.06)
  const steel = kit.paint(0.3, 0.85)
  const cream = kit.cloth(plaster('#e6cfa8', 0.12), 4, 0.9)
  const white = kit.cloth(plaster('#efe6d6', 0.1), 4, 0.92)
  const serpentine = kit.cloth(marble('#3f5a48', '16,30,22', { size: 512, veins: 34, spots: 0.7 }), 1.7, 0.16)
  const rose = kit.cloth(marble('#a5765c', '74,36,26', { size: 512, veins: 30, spots: 0.6, slabs: 1, seam: 'rgba(30,14,8,.6)' }), 1.25, 0.2)
  const stone = kit.cloth(picture(1024, 1024, (g, w, h) => {
    const [pale, dark] = [marble('#cbbfaa', '120,96,70', { veins: 40, spots: 0.35 }), marble('#5a3a30', '24,12,10', { size: 512, veins: 20 })].map((t) => t.image as HTMLCanvasElement)
    g.drawImage(pale, 0, 0, w, h)
    const roll = rng(4)
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = `rgba(${roll() > 0.5 ? '255,248,235' : '70,46,26'},${roll() * 0.16})`
      g.fillRect(x * 256, y * 256, 256, 256)
    }
    for (let y = 0; y <= 4; y++) for (let x = 0; x <= 4; x++) {
      g.save()
      g.translate(x * 256, y * 256)
      g.rotate(Math.PI / 4)
      g.beginPath()
      g.rect(-46, -46, 92, 92)
      g.clip()
      g.drawImage(dark, (x % 4) * 60, (y % 4) * 60, 200, 200, -70, -70, 140, 140)
      g.restore()
    }
    g.fillStyle = 'rgba(40,28,18,.55)'
    for (let k = 0; k < 4; k++) {
      g.fillRect(k * 256, 0, 2, h)
      g.fillRect(0, k * 256, w, 2)
    }
    soil(g, w, h, '60,40,24', 0.2, 4)
  }), 3.2, 0.17)
  stone.userData.mirror = new Mirror(stone, new THREE.Vector3(0, 0, 0).add(kit.origin), new THREE.Vector3(0, 1, 0), 0.5, 0, 9)
  const velvet = kit.cloth(weave('#b01e30', { size: 256, strength: 0.18 }), 0.5, 0.75)
  const oak = kit.cloth(wood('#a8743c', '#4a260c', { planks: 6 }), 1.2, 0.35)
  const walnut = kit.cloth(wood('#6a3c20', '#220e04'), 1.4, 0.3)

  kit.slab(stone, [-9, 9], [-0.2, 0], [0, 10.2])
  kit.slab(white, [-9.3, 12.3], [H, H + 0.2], [-0.3, 10.2])
  kit.slab(cream, [-9.3, -9], [0, H], [-0.3, 10.2])
  for (const [y, z] of [[[0, H], [-0.3, 2.2]], [[0, H], [8, 10.2]], [[0, 0.95], [2.2, 8]], [[3.1, H], [2.2, 8]]] as [[number, number], [number, number]][]) kit.slab(cream, [9, 9.3], y, z)
  for (const [x, y] of [[[-9, -1.7], [0, H]], [[1.7, 9], [0, H]], [[-1.7, 1.7], [3.2, H]]] as [[number, number], [number, number]][]) kit.slab(cream, x, y, [10, 10.4])
  const face = (x: number, z: number, w: number, turn: number, high = 1.25) => kit.at(x, 0, z, turn, () => {
    kit.box(rose, [0, 0, 0.02], [w, high, 0.04])
    kit.box(serpentine, [0, 0, 0.035], [w, 0.16, 0.07], { b: 0.01 })
    kit.box(serpentine, [0, high, 0.03], [w, 0.05, 0.08], { b: 0.012 })
    for (const [y, h, d] of [[H - 0.5, 0.06, 0.06], [H - 0.34, 0.14, 0.12], [H - 0.2, 0.08, 0.22], [H - 0.12, 0.12, 0.3]]) kit.box(white, [0, y, d / 2], [w, h, d], { b: 0.02 })
  })
  face(-9, 5.1, 10.2, Math.PI / 2)
  face(9, 1.1, 2.2, -Math.PI / 2)
  face(9, 9.1, 2.2, -Math.PI / 2)
  face(-5.35, 10, 7.3, Math.PI)
  face(5.35, 10, 7.3, Math.PI)
  for (const z of [0.12, 4.9, 9.85]) for (const s of [-1, 1]) if (s < 0 || z !== 4.9) kit.box(rose, [s * 8.93, 0, z], [0.14, H - 0.5, 0.5], { b: 0.02 })
  for (const x of [-4.6, 4.6]) kit.slab(white, [x - 0.26, x + 0.26], [H - 0.34, H], [0, 10], { b: 0.03, solid: false })
  for (const z of [2.4, 5, 7.6]) kit.slab(white, [-9, 9], [H - 0.3, H], [z - 0.24, z + 0.24], { b: 0.03, solid: false })
  for (const x of [-6.8, 0, 6.8]) for (const z of [1.2, 3.7, 6.3, 8.8]) {
    kit.box(white, [x, H - 0.05, z], [x ? 3.4 : 8, 0.05, 1.7], { b: 0.02 })
    if (x) kit.box(kit.glow(1.35, 2.4), [x, H - 0.065, z], [2.6, 0.02, 0.9], { c: 0xffdca8 })
  }
  for (const x of [-4.6, 4.6]) for (const z of [2.4, 5, 7.6]) {
    kit.box(serpentine, [x, 0, z], [0.86, 0.14, 0.86], { b: 0.02 })
    kit.lathe(serpentine, [x, 0.14, z], [[0.4, 0], [0.42, 0.05], [0.36, 0.12], [0.31, 0.16], [0.31, 0.3], [0.3, 2.2], [0.27, H - 0.95], [0.29, H - 0.93]], 28, { tile: [2, 2.4] })
    kit.lathe(white, [x, H - 0.86, z], [[0.28, 0], [0.31, 0.03], [0.28, 0.06], [0.3, 0.16], [0.42, 0.34], [0.4, 0.38]], 28)
    for (let k = 0; k < 8; k++) kit.ball(white, [x + Math.cos(k * 0.785) * 0.34, H - 0.6, z + Math.sin(k * 0.785) * 0.34], [0.07, 0.11, 0.07], 0xffffff, 8)
    kit.box(white, [x, H - 0.49, z], [0.9, 0.12, 0.9], { b: 0.02 })
    kit.solid([x, 0, z], [0.62, H, 0.62])
  }

  const outside = kit.screen(night(false), 0.9, 0.35)
  kit.panel(outside, [0, 2.6, -1.9], 26, 11)
  const pane = new THREE.MeshStandardMaterial({ color: 0x8fa3a8, roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, vertexColors: true })
  const alu = kit.paint(0.35, 0.6)
  kit.solid([0, 0, -0.1], [18, H, 0.12])
  kit.panel(pane, [0, H / 2, -0.06], 18, H)
  for (let k = 0; k <= 12; k++) kit.box(alu, [-9 + k * 1.5, 0, -0.05], [k % 2 ? 0.06 : 0.11, H, 0.12], { c: 0xa8a49c, b: 0.01 })
  for (const y of [0, 2.45, 3.7, H - 0.12]) kit.box(alu, [0, y, -0.05], [18, 0.1, 0.12], { c: 0xa8a49c, b: 0.01 })
  for (const x of [-2.25, -0.75, 0.75, 2.25]) {
    kit.box(alu, [x, 0.02, -0.02], [1.38, 0.28, 0.07], { c: 0x9a968e, b: 0.01 })
    for (const s of [-1, 1]) kit.rod(brass, [x + s * 0.5, 0.95, 0.09], [x + s * 0.5, 1.5, 0.09], 0.016, 0xd8b060, 10)
  }
  kit.box(matte, [0, 0.001, 0.75], [5.6, 0.022, 1.1], { c: 0x2a2a2c, b: 0.008 })
  const runner = kit.cloth(picture(256, 512, (g, w, h) => {
    g.drawImage(weave('#8a1822', { size: 256, strength: 0.25 }).image as HTMLCanvasElement, 0, 0)
    g.drawImage(weave('#8a1822', { size: 256, strength: 0.25 }).image as HTMLCanvasElement, 0, 256)
    for (const x of [14, w - 22]) { g.fillStyle = '#c9a050'; g.fillRect(x, 0, 8, h); g.fillStyle = '#2a4a34'; g.fillRect(x + (x < 99 ? 14 : -10), 0, 5, h) }
  }), 1, 0.95)
  const strip = (z0: number, z1: number, w: number, y = 0) => {
    kit.box(matte, [0, y, (z0 + z1) / 2], [w, 0.012, z1 - z0], { c: 0x5a1018 })
    kit.panel(runner, [0, y + 0.0135, (z0 + z1) / 2], w, z1 - z0, { tilt: -Math.PI / 2, tile: [1, (z1 - z0) / 2.4] })
  }
  strip(1.4, 23.0, 1.9)

  const sheet = new Sheet(2048, 1204)
  const panelA = sheet.draw(1000, 520, mosaic(125, 65, (g) => {
    const sky = g.createRadialGradient(92, 14, 3, 80, 26, 90)
    sky.addColorStop(0, '#ffe08a')
    sky.addColorStop(0.2, '#e89a3a')
    sky.addColorStop(0.55, '#b5502a')
    sky.addColorStop(1, '#2a4a6e')
    g.fillStyle = sky
    g.fillRect(0, 0, 125, 65)
    for (let k = 0; k < 20; k++) {
      g.strokeStyle = k % 2 ? 'rgba(255,226,140,.5)' : 'rgba(160,52,30,.45)'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(92, 14)
      g.lineTo(92 + Math.cos(k * 0.33) * 130, 14 + Math.sin(k * 0.33) * 130)
      g.stroke()
    }
    g.fillStyle = '#1f3a52'
    for (const [x, w, h] of [[2, 8, 34], [12, 6, 44], [20, 12, 26], [100, 7, 30], [110, 9, 40]]) g.fillRect(x, 65 - h, w, h)
    g.fillStyle = '#3f7a8a'
    for (const [x, h] of [[4, 34], [13, 44], [102, 30], [112, 40]]) g.fillRect(x, 65 - h, 2, h)
    const man = (x: number, coat: string, skin: string, helmet: string) => {
      g.fillStyle = coat
      g.beginPath()
      g.moveTo(x - 15, 65)
      g.lineTo(x - 10, 36)
      g.lineTo(x + 10, 36)
      g.lineTo(x + 15, 65)
      g.fill()
      g.fillStyle = skin
      g.fillRect(x - 3, 30, 6, 8)
      g.beginPath()
      g.ellipse(x, 25, 6.5, 8.5, 0, 0, 7)
      g.fill()
      g.fillStyle = helmet
      g.beginPath()
      g.ellipse(x, 21, 7.8, 6.5, 0, 3.1, 6.35)
      g.fill()
      g.fillRect(x - 9, 20, 18, 2)
    }
    man(48, '#24486a', '#d99a68', '#e0a52a')
    man(74, '#e8e0cc', '#e0aa7a', '#7a2a1c')
    g.strokeStyle = '#d99a68'
    g.lineWidth = 4.5
    g.beginPath()
    g.moveTo(82, 40)
    g.lineTo(92, 26)
    g.stroke()
    g.fillStyle = '#5ac0c8'
    g.beginPath()
    g.moveTo(90, 12)
    g.lineTo(94, 12)
    g.lineTo(94, 18)
    g.lineTo(100, 28)
    g.lineTo(84, 28)
    g.lineTo(90, 18)
    g.fill()
    g.strokeStyle = '#d99a68'
    g.beginPath()
    g.moveTo(40, 40)
    g.lineTo(30, 28)
    g.stroke()
    g.strokeStyle = '#e8e4da'
    g.lineWidth = 1.4
    for (let k = 0; k < 3; k++) {
      g.beginPath()
      g.ellipse(29, 18, 13, 4.5, k * 1.047, 0, 7)
      g.stroke()
    }
    g.fillStyle = '#e8402a'
    g.beginPath()
    g.arc(29, 18, 3, 0, 7)
    g.fill()
  }))
  const panelB = sheet.draw(1000, 520, mosaic(125, 65, (g) => {
    g.fillStyle = '#24506a'
    g.fillRect(0, 0, 125, 65)
    for (let k = 0; k < 7; k++) {
      g.fillStyle = ['#2f6a80', '#3f8a92', '#79b5a5', '#d8c48a', '#e09a44', '#c25a30', '#7a2a24'][k]
      g.beginPath()
      g.moveTo(0, 20 + k * 6)
      g.bezierCurveTo(30, 6 + k * 7, 70, 40 + k * 4, 125, 14 + k * 7)
      g.lineTo(125, 65)
      g.lineTo(0, 65)
      g.fill()
    }
    const dancer = (x: number, y: number, dress: string, lean: number) => {
      g.save()
      g.translate(x, y)
      g.rotate(lean)
      g.fillStyle = dress
      g.beginPath()
      g.moveTo(-3, -4)
      g.lineTo(3, -4)
      g.lineTo(13, 18)
      g.lineTo(-13, 18)
      g.fill()
      g.fillStyle = '#e0aa7a'
      g.beginPath()
      g.arc(0, -10, 4.2, 0, 7)
      g.fill()
      g.strokeStyle = '#e0aa7a'
      g.lineWidth = 2.4
      g.beginPath()
      g.moveTo(-17, -16)
      g.lineTo(0, -2)
      g.lineTo(17, -16)
      g.stroke()
      g.fillRect(-4, 18, 2.4, 9)
      g.fillRect(2, 18, 2.4, 9)
      g.restore()
    }
    dancer(30, 32, '#b5241f', -0.12)
    dancer(62, 28, '#efe6d0', 0)
    dancer(94, 32, '#e0a52a', 0.12)
    g.strokeStyle = '#ffe6a0'
    g.lineWidth = 1.6
    for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(0, 4 + k * 2.4); g.bezierCurveTo(40, -6 + k * 2.4, 80, 16 + k * 2.4, 125, 3 + k * 2.4); g.stroke() }
    g.fillStyle = '#ffe6a0'
    for (const [x, y] of [[16, 5], [48, 6], [80, 10], [110, 8]]) { g.beginPath(); g.ellipse(x, y + 4, 2.6, 2, -0.4, 0, 7); g.fill(); g.fillRect(x + 1.8, y - 5, 1.2, 9) }
  }))
  const posters = ([['ЩЕЛКУНЧИК', '29 декабря · 18:00', '#16224e', '#ffd98a', 'сказка в двух действиях'], ['ГОЛОСА ХИММАША', 'хор ветеранов труда', '#6e1622', '#fff0d0', 'вход свободный, петь можно'], ['ЁЛКА ДЛЯ ДЕТЕЙ', '3–7 января', '#0f4a3a', '#ffe27a', 'подарки по спискам профкома'], ['РОК-ЁЛКА', '31.12 · после курантов', '#17141c', '#ff5a3a', 'группа «Прокатный стан»']] as string[][]).map(([title, sub, back, ink, small], n) => sheet.draw(330, 470, (g, w, h) => {
    const shade = g.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, back)
    shade.addColorStop(1, '#08080c')
    g.fillStyle = shade
    g.fillRect(0, 0, w, h)
    const roll = rng(n + 60)
    g.fillStyle = ink
    for (let k = 0; k < 70; k++) {
      g.globalAlpha = roll() * 0.7
      g.beginPath()
      g.arc(roll() * w, roll() * h * 0.7, roll() * 2.6, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
    if (n === 0) {
      g.fillStyle = '#b5241f'
      g.fillRect(120, 190, 90, 120)
      g.fillStyle = '#efe4d0'
      g.fillRect(132, 128, 66, 64)
      g.fillStyle = '#17141c'
      g.fillRect(126, 72, 78, 60)
      g.fillRect(146, 150, 10, 10)
      g.fillRect(174, 150, 10, 10)
      g.fillRect(140, 172, 50, 14)
      g.fillStyle = '#e8c050'
      for (let k = 0; k < 4; k++) g.fillRect(132, 204 + k * 24, 66, 6)
      g.fillStyle = '#1f3a6a'
      g.fillRect(128, 310, 34, 60)
      g.fillRect(168, 310, 34, 60)
    } else if (n === 1) for (let k = 0; k < 9; k++) {
      const [x, y] = [48 + (k % 5) * 58 + (k > 4 ? 28 : 0), k > 4 ? 270 : 210]
      g.fillStyle = k % 2 ? '#e8d8c0' : '#2a3a6a'
      g.fillRect(x - 20, y + 16, 40, 90)
      g.fillStyle = '#e0aa80'
      g.beginPath()
      g.arc(x, y, 17, 0, 7)
      g.fill()
      g.fillStyle = '#5a1a14'
      g.beginPath()
      g.ellipse(x, y + 7, 5, 6, 0, 0, 7)
      g.fill()
      g.fillStyle = '#cfcac2'
      g.beginPath()
      g.arc(x, y - 5, 17, 3.1, 6.3)
      g.fill()
    } else if (n === 2) {
      for (let k = 0; k < 4; k++) {
        g.fillStyle = ['#1f7a4a', '#23855a', '#1a6a42', '#2a9060'][k]
        g.beginPath()
        g.moveTo(165, 80 + k * 50)
        g.lineTo(70 - k * 14 + 40, 190 + k * 55)
        g.lineTo(260 + k * 14 - 40, 190 + k * 55)
        g.fill()
      }
      for (let k = 0; k < 16; k++) { g.fillStyle = ['#e8402a', '#ffd24a', '#5ac0ff'][k % 3]; g.beginPath(); g.arc(120 + roll() * 90, 170 + roll() * 170, 8, 0, 7); g.fill() }
    } else {
      g.strokeStyle = ink
      g.lineWidth = 16
      g.beginPath()
      g.moveTo(90, 330)
      g.lineTo(240, 120)
      g.stroke()
      g.fillStyle = ink
      g.beginPath()
      g.ellipse(110, 310, 56, 40, -0.9, 0, 7)
      g.ellipse(150, 268, 38, 32, -0.9, 0, 7)
      g.fill()
      g.fillStyle = '#17141c'
      g.beginPath()
      g.arc(130, 290, 15, 0, 7)
      g.fill()
    }
    print(g, title, w / 2, 44, 46, ink, { fit: w - 30, weight: 800, font: 'Oswald, "Arial Narrow", sans-serif' })
    print(g, sub, w / 2, h - 62, 28, ink, { fit: w - 40 })
    print(g, small, w / 2, h - 26, 18, '#d8d2c8', { fit: w - 40, weight: 400 })
  }))
  const sign = (text: string, w: number, h: number, back: string, ink: string) => sheet.draw(w, h, (g) => {
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
    g.strokeStyle = ink
    g.lineWidth = 3
    g.strokeRect(5, 5, w - 10, h - 10)
    print(g, text, w / 2, h / 2 + 2, h * 0.56, ink, { fit: w - 40, font: 'Oswald, "Arial Narrow", sans-serif', weight: 600 })
  })
  const nameHall = sign('ЗРИТЕЛЬНЫЙ ЗАЛ', 640, 96, '#5a1018', '#f0cf80')
  const nameCoats = sign('ГАРДЕРОБ', 420, 90, '#4a2a16', '#f0cf80')
  const rules = sheet.draw(300, 200, (g, w, h) => {
    g.fillStyle = '#f2ead6'
    g.fillRect(0, 0, w, h)
    print(g, 'ВЕЩИ БЕЗ ПЕТЕЛЬКИ', w / 2, 40, 28, '#7a1a1c', { fit: w - 30 })
    print(g, 'вешаются на совесть', w / 2, 76, 24, '#2a2420', { fit: w - 40, weight: 500 })
    print(g, 'За забытые валенки', w / 2, 128, 22, '#2a2420', { weight: 500 })
    print(g, 'администрация благодарит', w / 2, 158, 22, '#2a2420', { weight: 500 })
  })
  const numbers = sheet.draw(500, 100, (g, w, h) => {
    g.clearRect(0, 0, w, h)
    for (let k = 0; k < 10; k++) {
      g.fillStyle = '#efe6d0'
      g.beginPath()
      g.arc(25 + k * 50, 50, 21, 0, 7)
      g.fill()
      print(g, String(101 + k * 7), 25 + k * 50, 52, 20, '#5a1018')
    }
  })
  const art = kit.art(sheet.texture())

  for (const [x, rect] of [[5.5, panelA], [-5.5, panelB]] as const) kit.at(x, 0, 9.99, Math.PI, () => {
    kit.panel(art, [0, 2.95, 0.03], 5.6, 2.9, { uv: rect })
    for (const s of [-1, 1]) {
      kit.box(brass, [s * 2.84, 1.46, 0.03], [0.08, 2.98, 0.06], { c: 0xb08a4a, b: 0.015 })
      kit.box(brass, [0, 2.95 + s * 1.49 - 0.04, 0.03], [5.76, 0.08, 0.06], { c: 0xb08a4a, b: 0.015 })
    }
  })
  posters.forEach((rect, k) => frame(kit, art, rect, [-8.955, 2.15, 1.15 + k * 0.98], 0.8, 1.14, { turn: Math.PI / 2, border: 0.045, c: 0xb08a4a, metal: true }))
  kit.at(0, 0, 9.98, Math.PI, () => {
    for (const s of [-1, 1]) kit.box(walnut, [s * 1.79, 0, -0.2], [0.2, 3.3, 0.5], { b: 0.02 })
    kit.box(walnut, [0, 3.2, -0.2], [3.8, 0.22, 0.5], { b: 0.02 })
    kit.panel(art, [0, 3.78, 0.05], 2.9, 0.43, { uv: nameHall })
    kit.box(brass, [0, 3.52, 0.02], [3.05, 0.52, 0.04], { c: 0xb08a4a, b: 0.01 })
    for (const s of [-1, 1]) curtain(kit, velvet, [s * 1.38, 0.03, -0.02], 0.62, 3.1, 5, 0.06, { tile: [2, 6] })
    curtain(kit, velvet, [0, 2.68, 0.02], 3.3, 0.5, 17, 0.05, { tile: [6, 1] })
    for (const s of [-1, 1]) kit.cable(brass, [[s * 1.1, 1.25, 0.08], [s * 1.36, 1.1, 0.13], [s * 1.66, 1.35, 0.06]], 0.022, 0xd8b060)
  })

  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.55, vertexColors: true, depthWrite: false })
  const chandelier = (x: number, top: number, z: number, size: number, tiers: number, power: number) => {
    const low = top - 1.15 * size
    kit.rod(brass, [x, top, z], [x, low, z], 0.022 * size, 0xd8a850, 10)
    kit.lathe(brass, [x, top - 0.12 * size, z], [[0.03, 0], [0.16 * size, 0.08 * size], [0.18 * size, 0.12 * size]], 20, { c: 0xd8a850 })
    kit.lathe(brass, [x, low - 0.14 * size, z], [[0, 0], [0.05 * size, 0.04 * size], [0.1 * size, 0.14 * size], [0.05 * size, 0.24 * size], [0.03 * size, 0.4 * size]], 16, { c: 0xd8a850 })
    for (let t = 0; t < tiers; t++) {
      const r = (0.85 - t * 0.26) * size
      const y = low + t * 0.34 * size
      kit.add(brass, new THREE.TorusGeometry(r, 0.02 * size, 8, 44).rotateX(Math.PI / 2), [x, y, z], { c: 0xd8a850 })
      const n = Math.round(14 - t * 4)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283
        const [p, q] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
        if (k % 2 === 0) kit.cable(brass, [[x, y + 0.12 * size, z], [x + Math.cos(a) * r * 0.5, y - 0.05 * size, z + Math.sin(a) * r * 0.5], [p, y, q]], 0.009 * size, 0xd8a850, 8)
        kit.tube(brass, [p, y, q], 0.03 * size, 0.045 * size, 0.05 * size, 8, { c: 0xd8a850 })
        kit.lathe(kit.glow(3.4, power), [p, y + 0.05 * size, q], [[0.02 * size, 0], [0.045 * size, 0.05 * size], [0.03 * size, 0.12 * size], [0, 0.17 * size]], 8, { c: 0xffd59a })
      }
      const drops = Math.round(44 - t * 10)
      for (let k = 0; k < drops; k++) {
        const a = (k / drops) * 6.283
        for (let d = 0; d < 3; d++) kit.add(glass, new THREE.OctahedronGeometry(0.022 * size), [x + Math.cos(a) * r, y - (0.05 + d * 0.055) * size, z + Math.sin(a) * r], { scale: [0.7, 1.35, 0.7], turn: a })
      }
      for (let k = 0; k < drops; k++) for (let d = 1; d < 5; d++) {
        const [a, m] = [(k / drops) * 6.283, d / 5]
        if (t < tiers - 1) kit.add(glass, new THREE.OctahedronGeometry(0.014 * size), [x + Math.cos(a) * r * (1 - m * 0.42), y + m * 0.34 * size - Math.sin(m * 3.14) * 0.09 * size, z + Math.sin(a) * r * (1 - m * 0.42)], {})
      }
    }
  }
  chandelier(0, H - 0.05, 3.7, 1.05, 3, 9)
  chandelier(0, H - 0.05, 7.6 - 1.3, 1.05, 3, 9)
  chandelier(0, T - 0.05, 16.8, 1.9, 3, 9)
  const sconce = (x: number, y: number, z: number, turn: number) => kit.at(x, y, z, turn, () => {
    kit.box(brass, [0, -0.12, 0.015], [0.09, 0.26, 0.03], { c: 0xd8a850, b: 0.01 })
    for (const s of [-1, 1]) {
      kit.cable(brass, [[0, -0.02, 0.03], [s * 0.07, -0.08, 0.11], [s * 0.13, 0, 0.12]], 0.009, 0xd8a850, 8)
      kit.lathe(kit.glow(2.4, 7), [s * 0.13, 0, 0.12], [[0.02, 0], [0.055, 0.05], [0.045, 0.13], [0.05, 0.15]], 10, { c: 0xffcf92 })
    }
  })
  for (const s of [-1, 1]) {
    sconce(s * 2.25, 2.35, 9.96, Math.PI)
    for (const z of [12.4, 15.4, 18.4, 21.4]) sconce(s * 8.9, 2.9, z, (-s * Math.PI) / 2)
  }

  const silver = new THREE.MeshStandardMaterial({ color: 0xe6ebea, roughness: 0.02, metalness: 1, vertexColors: true })
  silver.userData.mirror = new Mirror(silver, new THREE.Vector3(-8.94, 0, 0).add(kit.origin), new THREE.Vector3(1, 0, 0), 0.6, 0, 0)
  kit.at(-8.96, 0, 7.05, Math.PI / 2, () => {
    kit.panel(silver, [0, 2.0, 0.02], 2.2, 3)
    for (const s of [-1, 1]) {
      kit.box(brass, [s * 1.17, 0.36, 0.05], [0.16, 3.28, 0.1], { c: 0xc8963e, b: 0.035 })
      kit.box(brass, [0, 2 + s * 1.57 - 0.08, 0.05], [2.5, 0.16, 0.1], { c: 0xc8963e, b: 0.035 })
    }
    for (let k = 0; k < 9; k++) kit.ball(brass, [(k - 4) * 0.14, 3.68 + Math.cos((k - 4) * 0.42) * 0.12, 0.06], [0.08, 0.1, 0.05], 0xc8963e, 10)
    kit.box(serpentine, [0, 0.0, 0.2], [2.5, 0.36, 0.38], { b: 0.02, solid: true })
  })
  act(kit, [-8, 0, 7.05], 1.3, 'посмотреться в зеркало', chat(['Шапка набок, нос красный, взгляд честный. Настоящий химмашевец.', 'Зеркало помнит три поколения танцоров. Ты пока на разминке.', 'Причёска держится. На шапке, на морозе и на характере.']))

  const bench = (x: number, z: number, turn: number) => kit.at(x, 0, z, turn, () => {
    kit.box(velvet, [0, 0.36, 0], [1.6, 0.13, 0.5], { b: 0.05 })
    kit.box(walnut, [0, 0.3, 0], [1.5, 0.06, 0.42], { b: 0.01 })
    for (const a of [-0.65, 0.65]) for (const b of [-0.16, 0.16]) kit.tube(brass, [a, 0, b], 0.018, 0.028, 0.3, 10, { c: 0xd8a850 })
    kit.solid([0, 0, 0], [1.6, 0.48, 0.5])
  })
  bench(-8.35, 2.6, Math.PI / 2)
  bench(-8.35, 4.9, Math.PI / 2)
  bench(7.9, 9.5, Math.PI)
  for (const s of [-1, 1]) for (const [k, z] of [[0, 8.0], [1, 9.3]] as const) {
    kit.lathe(brass, [s * 1.35, 0, z], [[0, 0], [0.16, 0], [0.15, 0.02], [0.03, 0.05], [0.022, 0.1], [0.022, 0.92], [0.04, 0.94], [0.045, 0.98], [0, 1.02]], 18, { c: 0xd8a850 })
    kit.solid([s * 1.35, 0, z], [0.12, 1, 0.12])
    if (k) kit.cable(velvet, [[s * 1.35, 0.9, 8], [s * 1.35, 0.62, 8.65], [s * 1.35, 0.9, 9.3]], 0.024, 0xffffff, 14)
  }

  kit.at(9, 0, 5.1, -Math.PI / 2, () => {
    kit.box(walnut, [0, 0.9, 0.02], [5.8, 0.06, 0.62], { b: 0.02 })
    kit.box(rose, [0, 0, 0.16], [5.8, 0.9, 0.06])
    kit.solid([0, 0, 0], [5.8, 1.05, 0.6])
    kit.solid([0, 1, -0.1], [5.8, 2.4, 0.1])
    for (const s of [-1, 1]) kit.box(walnut, [s * 2.9, 0.9, -0.12], [0.16, 2.3, 0.4], { b: 0.015 })
    kit.box(walnut, [0, 3.08, -0.12], [5.96, 0.16, 0.4], { b: 0.015 })
    kit.panel(art, [0, 3.5, 0.03], 2.4, 0.52, { uv: nameCoats })
    kit.panel(art, [2.1, 1.35, 0.24], 0.6, 0.4, { uv: rules, tilt: -0.3 })
    kit.lathe(brass, [-0.7, 0.96, 0.1], [[0, 0], [0.06, 0], [0.055, 0.015], [0.045, 0.05], [0.02, 0.065], [0.008, 0.07], [0.012, 0.085], [0, 0.09]], 16, { c: 0xe0b860 })
    kit.box(matte, [1.1, 0.96, 0.06], [0.42, 0.03, 0.3], { c: 0x2a4a3a, b: 0.006 })
    for (let k = 0; k < 10; k++) kit.tube(gloss, [0.98 + (k % 5) * 0.06, 0.99, -0.01 + Math.floor(k / 5) * 0.09], 0.024, 0.024, 0.006, 12, { c: 0xf0e6d0 })
  })
  kit.slab(rose, [9.3, 12.2], [-0.2, 0], [1.6, 8.6])
  kit.slab(cream, [12.1, 12.3], [0, H], [1.6, 8.6])
  kit.slab(cream, [9.3, 12.3], [0, H], [1.5, 1.7])
  kit.slab(cream, [9.3, 12.3], [0, H], [8.5, 8.7])
  kit.box(kit.glow(1.8, 5), [10.7, 3.6, 5.1], [0.16, 0.05, 4.6], { c: 0xffe4bc })
  kit.box(paint, [10.7, 3.65, 5.1], [0.26, 0.06, 4.8], { c: 0xe8e2d4 })
  const cloths = [0x20242c, 0x3a2a24, 0x5a1f26, 0x2f3f34, 0x6a5a48, 0x1a1f3a, 0x7a6a5a, 0x3a3a3e, 0x8a3a2a, 0x46506a]
  for (const x of [10.35, 11.1, 11.8]) {
    for (const y of [1.86, 1.2]) kit.rod(steel, [x, y + 0.02, 1.8], [x, y + 0.02, 8.4], 0.016, 0xb8bcc0, 8)
    for (let z = 1.95; z < 8.4; z += 0.115) {
      kit.cable(steel, [[x - 0.02, 1.88, z], [x - 0.09, 1.86, z], [x - 0.1, 1.92, z]], 0.005, 0xc8ccd0, 4)
      const n = Math.floor(kit.roll() * 10)
      kit.panel(art, [x - 0.022, 1.95, z], 0.05, 0.05, { uv: [numbers[0] + ((numbers[2] - numbers[0]) * n) / 10, numbers[1], numbers[0] + ((numbers[2] - numbers[0]) * (n + 1)) / 10, numbers[3]], turn: -Math.PI / 2 })
      if (kit.roll() < 0.24) continue
      const [c, h] = [cloths[Math.floor(kit.roll() * 10)], 0.75 + kit.roll() * 0.4]
      kit.box(matte, [x - 0.09, 1.84 - h, z], [0.44 + kit.roll() * 0.08, h, 0.09], { c, b: 0.035, turn: (kit.roll() - 0.5) * 0.2 })
      kit.box(matte, [x - 0.33, 1.72 - h * 0.6, z], [0.1, h * 0.55, 0.08], { c, b: 0.03, tilt: 0.05 })
      if (kit.roll() < 0.35) kit.ball(matte, [x - 0.09, 1.99, z], [0.12, 0.075, 0.1], cloths[Math.floor(kit.roll() * 10)], 10)
    }
  }
  person(kit, 6, [9.75, 0, 4.1], -Math.PI / 2)
  act(kit, [8.35, 0, 4.4], 1.3, 'сдать куртку', chat(['«Петельки нет? Повешу за совесть. Номерок 238, не потеряй, как в прошлом году».', '«Без шапки не выпущу. Мама звонила».', '«Валенки твои с 2009-го лежат. Забирать будем или в музей?»']))

  kit.at(5.6, 0, 8.55, Math.PI + 0.35, () => {
    const lac = kit.paint(0.05)
    const body = new THREE.Shape().moveTo(-0.74, 0).lineTo(0.74, 0).lineTo(0.74, 0.35).bezierCurveTo(0.74, 0.9, 0.3, 0.95, 0.12, 1.3).bezierCurveTo(-0.02, 1.62, -0.35, 1.75, -0.58, 1.62).bezierCurveTo(-0.72, 1.5, -0.74, 1.3, -0.74, 1.1).lineTo(-0.74, 0)
    const slice = (y: number, h: number, c: number, m: THREE.Material = lac, s = 1) => kit.add(m, new THREE.ExtrudeGeometry(body, { depth: h, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }).rotateX(-Math.PI / 2), [0, y, -0.1], { c, scale: [s, 1, s] })
    slice(0.62, 0.3, 0x0b0b0d)
    slice(0.9, 0.012, 0xb08a40, brass, 0.95)
    kit.at(-0.75, 0.94, -0.1, 0, () => kit.tilt(0, 0, 0, [0, 0, 0.62], () => kit.add(lac, new THREE.ExtrudeGeometry(body, { depth: 0.018, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2).translate(0.75, 0, 0), [0, 0, 0], { c: 0x0b0b0d })))
    kit.rod(lac, [0.5, 0.94, -0.7], [0.32, 1.52, -0.7], 0.012, 0x0b0b0d)
    for (let k = 0; k < 26; k++) kit.rod(steel, [-0.55 + k * 0.04, 0.925, -0.3], [-0.6 + k * 0.025, 0.925, -0.6 - (26 - k) * 0.034], 0.0018, 0xd8c090, 3)
    kit.box(lac, [0, 0.6, 0.02], [1.48, 0.09, 0.28], { c: 0x0b0b0d, b: 0.01 })
    for (const s of [-1, 1]) kit.box(lac, [s * 0.71, 0.66, 0.02], [0.07, 0.16, 0.28], { c: 0x0b0b0d, b: 0.012 })
    kit.box(gloss, [0, 0.69, 0.055], [1.33, 0.022, 0.16], { c: 0xf4f0e4 })
    for (let k = 0; k < 51; k++) {
      kit.box(matte, [-0.65 + k * 0.026, 0.712, 0.055], [0.0015, 0.001, 0.16], { c: 0x3a3a3a })
      if (![2, 6].includes(k % 7)) kit.box(gloss, [-0.637 + k * 0.026 + 0.013 - 0.013, 0.712, 0.02], [0.013, 0.014, 0.095], { c: 0x0c0c0e, b: 0.002 })
    }
    kit.box(lac, [0, 0.93, -0.16], [0.72, 0.24, 0.012], { c: 0x0b0b0d, tilt: -0.25, b: 0.004 })
    for (const s of [-1, 1]) kit.box(matte, [s * 0.11, 0.96, -0.13], [0.21, 0.26, 0.004], { c: 0xf4f0e4, tilt: -0.25 })
    for (const [x, z] of [[-0.62, -0.15], [0.62, -0.15], [-0.35, -1.45]]) {
      kit.lathe(lac, [x, 0, z], [[0.03, 0], [0.034, 0.05], [0.05, 0.12], [0.035, 0.2], [0.06, 0.5], [0.075, 0.64]], 14, { c: 0x0b0b0d })
      kit.ball(brass, [x, 0.03, z], 0.032, 0xd8a850, 8)
    }
    for (const x of [-0.05, 0, 0.05]) kit.box(brass, [x, 0.06, -0.12], [0.028, 0.012, 0.1], { c: 0xd8a850, b: 0.004 })
    kit.box(lac, [0, 0.05, -0.2], [0.2, 0.6, 0.03], { c: 0x0b0b0d })
    kit.box(velvet, [0, 0.45, 0.68], [0.62, 0.08, 0.36], { b: 0.03, c: 0x3a3a3a })
    for (const a of [-0.27, 0.27]) for (const b of [0.54, 0.82]) kit.box(lac, [a, 0, b], [0.04, 0.46, 0.04], { c: 0x0b0b0d })
    kit.solid([0, 0, -0.65], [1.5, 1, 1.5])
    kit.solid([0, 0, 0.68], [0.6, 0.5, 0.36])
  })
  let tune = 0
  const tunes = [
    [['E5', 0], ['G5', 1], ['G5', 2], ['A5', 3], ['G5', 4], ['E5', 5], ['F5', 6], ['D5', 7], ['D5', 8], ['E5', 9], ['C5', 10]],
    [['A4', 0], ['C5', 1], ['E5', 2], ['A5', 3], ['G#5', 4.5], ['E5', 5], ['F5', 6], ['D5', 7], ['B4', 8], ['C5', 9], ['A4', 10]],
    [['C5', 0], ['D5', 0.5], ['E5', 1], ['G5', 2], ['E5', 3], ['C5', 3.5], ['A4', 4], ['C5', 5], ['D5', 6], ['G4', 7], ['C5', 9]],
  ] as [string, number][][]
  act(kit, [5.6, 0, 7.75], 1.6, 'сыграть на рояле', () => {
    const line = tunes[tune % 3].map(([n, t]) => [note(n), t * 0.3, 1.5] as [number, number, number])
    const bass = [0, 3, 6, 9].flatMap((t, k) => [[note(['C3', 'A3', 'F3', 'C3'][k]), t * 0.3, 1.8], [note(['G3', 'E4', 'C4', 'G3'][k]), (t + 1) * 0.3, 1.2], [note(['E4', 'A4', 'A3', 'E4'][k]), (t + 2) * 0.3, 1.2]] as [number, number, number][])
    tone(line, { gain: 0.13 })
    tone(bass, { gain: 0.05 })
    say(['«Вальс проходной», опус первый. Гардеробщица утирает слезу номерком.', 'Рояль расстроен. Да и ты от него недалеко ушёл.', 'Аплодисменты! Правда, это радиатор.'][tune++ % 3])
  })

  const glowTree = fir(kit, [-6.7, 0, 8.3], 4.1, { glow: 6 })
  kit.solid([-6.7, 0, 8.3], [1.3, 3.5, 1.3])
  kit.lathe(velvet, [-6.7, 0, 8.3], [[1.05, 0], [1.0, 0.04], [0.5, 0.14], [0.1, 0.2]], 26, { tile: [6, 1] })
  for (let k = 0; k < 9; k++) {
    const a = k * 0.72 + 0.4
    const [s, r] = [0.24 + (k % 3) * 0.08, 0.95 + (k % 2) * 0.28]
    const [x, z] = [-6.7 + Math.cos(a) * r, 8.3 - Math.abs(Math.sin(a)) * r]
    kit.box(gloss, [x, 0.05, z], [s, s * 0.75, s * 0.8], { c: [0xc21a22, 0x1f5a8a, 0x2f7a3e, 0xd8a02c][k % 4], b: 0.006, turn: k })
    for (const [a1, b1] of [[0.14, 1.012], [1.012, 0.14]]) kit.box(gloss, [x, 0.052, z], [s * a1, s * 0.75 + 0.004, s * 0.8 * b1], { c: 0xf0e0b0, turn: k })
  }
  act(kit, [-5.6, 0, 7.4], 1.5, 'раз, два, три, ёлочка, гори', () => {
    glowTree.mode = (glowTree.mode + 1) % 3
    tone([[note('G5'), 0, 0.4], [note('C6'), 0.12, 0.6], [note('E6'), 0.24, 0.9]], { gain: 0.06 })
    say(['Ёлочка горит ровно, как план по валу.', 'Ёлочка побежала огоньками. Электрик ДК не виноват, он только включил.', 'Ёлочка мигает азбукой Морзе. Кажется, просит чаю.'][glowTree.mode])
  })
  person(kit, 2, [-3.3, 0, 6.6], 2.4)
  person(kit, 5, [-2.5, 0, 6.9], -1.9)
  act(kit, [-2.9, 0, 6.5], 1.3, 'подслушать разговор', chat(['«Говорят, после капремонта люстру вернут». «Так вот же она». «Значит, вернули!»', '«Ты билет взял?» «У меня абонемент с 1986 года».']))
  const bunting: XYZ[] = []
  for (const s of [-1, 1]) for (let k = 0; k <= 40; k++) bunting.push([s * 4.6 * (1 - k / 40), H - 0.42 - Math.sin((k / 40) * 3.14) * 0.5, 5])
  lights(kit, bunting, { size: 0.02, power: 5, colors: [0xffb14a, 0xff5a3a, 0xffe0a0], mode: 0 })

  const floor = kit.cloth(wood('#5a3622', '#1c0c04', { planks: 7 }), 1.1, 0.4)
  kit.slab(floor, [-9, 9], [-0.2, 0], [10.2, 23.6])
  kit.slab(white, [-9.3, 9.3], [T, T + 0.2], [10.2, 28.8])
  for (const s of [-1, 1]) {
    kit.slab(cream, s < 0 ? [-9.3, -9] : [9, 9.3], [0, T], [10.2, 28.8])
    kit.at(s * 9, 0, 0, 0, () => {
      for (let z = 10.9; z < 23.4; z += 1.5) {
        kit.box(walnut, [-s * 0.04, 0.12, z + 0.45], [0.08, 2.2, 1.3], { b: 0.02 })
        for (let k = 0; k < 9; k++) kit.box(walnut, [-s * 0.1, 0.2, z - 0.1 + k * 0.137], [0.05, 2.04, 0.05], { b: 0.008, c: 0xc8b0a0 })
        kit.box(velvet, [-s * 0.03, 2.45, z + 0.45], [0.05, 3.3, 1.2], { b: 0.02, c: 0xd0a090 })
        kit.box(brass, [-s * 0.05, 2.4, z + 0.45], [0.05, 0.04, 1.34], { c: 0xb08a4a, b: 0.01 })
        kit.box(brass, [-s * 0.05, 5.78, z + 0.45], [0.05, 0.04, 1.34], { c: 0xb08a4a, b: 0.01 })
      }
      for (const [y, h, d] of [[T - 0.55, 0.08, 0.1], [T - 0.36, 0.16, 0.2], [T - 0.18, 0.18, 0.36]]) kit.box(white, [(-s * d) / 2, y, 16.9], [d, h, 13.4], { b: 0.03 })
    })
  }
  kit.slab(cream, [-9, 9], [H, T], [10.2, 10.4])
  for (const s of [-1, 1]) {
    kit.box(walnut, [s * 5.4, 0, 10.43], [7, 1.15, 0.06], { b: 0.01 })
    kit.box(brass, [s * 5.4, 1.15, 10.45], [7, 0.05, 0.09], { c: 0xb08a4a, b: 0.012 })
    for (let k = 0; k < 4; k++) {
      kit.box(walnut, [s * (2.7 + k * 1.75), 1.5, 10.43], [1.5, 3.9, 0.05], { b: 0.012 })
      kit.box(velvet, [s * (2.7 + k * 1.75), 1.6, 10.46], [1.3, 3.7, 0.03], { b: 0.01, c: 0xd0a090 })
    }
  }
  for (const x of [-1.6, -0.5, 0.6, 1.7]) {
    kit.box(walnut, [x, 5.35, 10.42], [0.62, 0.46, 0.06], { b: 0.012 })
    kit.box(kit.glow(x === 0.6 ? 2.4 : 0.12, 1), [x, 5.42, 10.455], [0.46, 0.32, 0.006], { c: x === 0.6 ? 0xffe8c0 : 0x5a6a90 })
  }
  for (const z of [12.4, 14.6, 19, 21.2]) kit.slab(white, [-9, 9], [T - 0.24, T], [z - 0.16, z + 0.16], { b: 0.03, solid: false })
  for (const x of [-5, 5]) kit.slab(white, [x - 0.16, x + 0.16], [T - 0.24, T], [10.4, 23.6], { b: 0.03, solid: false })
  for (const x of [-7, 7]) for (const z of [11.4, 13.5, 16.8, 20.1, 22.4]) kit.lathe(kit.glow(1.6, 36), [x, T - 0.06, z], [[0, 0], [0.2, 0.01], [0.24, 0.05]], 20, { c: 0xffdfb4 })
  kit.lathe(white, [0, T - 0.14, 16.8], [[0.3, 0], [0.5, 0.05], [1.3, 0.04], [1.5, 0], [1.7, 0.1], [1.75, 0.14]], 40)

  for (let row = 0; row < 8; row++) for (const s of [-1, 1]) {
    const z = 12.9 + row * 1.03
    kit.solid([s * 4.75, 0, z - 0.02], [7.0, 0.86, 0.5])
    for (let k = 0; k <= 12; k++) {
      const x = s * (1.35 + k * 0.57)
      kit.box(walnut, [x, 0.58, z + 0.06], [0.055, 0.03, 0.4], { b: 0.01 })
      kit.box(paint, [x, 0, z], [0.03, 0.58, 0.3], { c: 0x1c1a1a })
      if (k === 12) continue
      const m = x + s * 0.285
      const up = kit.roll() < 0.8
      kit.box(velvet, [m, 0.44, z - 0.1], [0.5, 0.56, 0.085], { b: 0.03, tilt: -0.16 })
      kit.box(walnut, [m, 0.4, z - 0.15], [0.49, 0.6, 0.018], { b: 0.006, tilt: -0.16 })
      if (up) kit.box(velvet, [m, 0.4, z + 0.05], [0.48, 0.42, 0.1], { b: 0.035, tilt: -0.2, c: 0xe8d8d8 })
      else kit.box(velvet, [m, 0.38, z + 0.13], [0.48, 0.1, 0.44], { b: 0.035 })
    }
  }

  kit.slab(walnut, [-9, 9], [0, S - 0.02], [23.5, 23.6])
  kit.slab(oak, [-9, 9], [S - 0.1, S], [23.42, 28.6])
  kit.solid([0, 0, 26.1], [18, S, 5])
  kit.slab(paint, [-9, 9], [0, T], [28.5, 28.7], { c: 0x17151a })
  for (let k = 0; k < 13; k++) kit.box(walnut, [-8.4 + k * 1.4, 0.1, 23.49], [1.2, 0.72, 0.03], { b: 0.012, c: 0xc0a898 })
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) kit.box(oak, [s * 7.6, 0, 23.4 - (5 - k) * 0.28 - 0.14 + 0.14], [1.3, ((k + 1) * S) / 6, 0.29], { b: 0.008 })
  for (const s of [-1, 1]) kit.solid([s * 7.6, S / 2 - 0.13, 22.7], [1.3, 0.2, 2.0], { tilt: -Math.atan2(S, 1.7) })
  const portal = 6.5
  for (const s of [-1, 1]) {
    kit.slab(cream, s < 0 ? [-9, -portal] : [portal, 9], [S, T], [24.1, 24.4])
    kit.box(brass, [s * (portal + 0.06), S, 24.05], [0.24, 4.7, 0.16], { c: 0xc0903c, b: 0.04 })
    kit.box(rose, [s * (portal + 0.42), S, 24.06], [0.4, 4.9, 0.1], { b: 0.02 })
    curtain(kit, velvet, [s * (portal - 0.75), S + 0.03, 24.65], 2.0, 4.7, 11, 0.11, { tile: [4, 9] })
    curtain(kit, velvet, [s * (portal - 1.2), S + 0.03, 25.9], 1.6, 4.9, 8, 0.1, { tile: [3, 9], c: 0x8a6a6a })
    curtain(kit, velvet, [s * (portal - 1.1), S + 0.03, 27.2], 1.5, 4.9, 8, 0.1, { tile: [3, 9], c: 0x7a5a5a })
  }
  kit.slab(cream, [-portal, portal], [5.7, T], [24.1, 24.4])
  kit.box(brass, [0, 5.6, 24.05], [portal * 2 + 0.36, 0.24, 0.16], { c: 0xc0903c, b: 0.04 })
  for (let k = 0; k < 7; k++) {
    const x = (k - 3) * 1.83
    const g = new THREE.PlaneGeometry(1.86, 1, 30, 8)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [a, b] = [p.getX(i) / 0.93, 0.5 - p.getY(i)]
      p.setY(i, 5.68 - b * (0.65 + 0.55 * (1 - a * a)))
      p.setZ(i, 24.5 - 0.09 * Math.sin((b * 5 + (1 - a * a) * 1.6) * 3.14) - (1 - a * a) * 0.08)
    }
    g.computeVertexNormals()
    kit.add(velvet, g.rotateY(0).scale(1, 1, 1), [x, 0, 0], { tile: [4, 2] })
    const under = new THREE.PlaneGeometry(1.86, 1, 30, 8)
    const q = under.getAttribute('position')
    for (let i = 0; i < q.count; i++) {
      const [a, b] = [q.getX(i) / 0.93, 0.5 - q.getY(i)]
      q.setXYZ(i, -q.getX(i), 5.68 - b * (0.65 + 0.55 * (1 - a * a)), 24.47 - 0.09 * Math.sin((b * 5 + (1 - a * a) * 1.6) * 3.14) - (1 - a * a) * 0.08)
    }
    under.computeVertexNormals()
    kit.add(velvet, under, [x, 0, 0], { tile: [4, 2] })
    for (let i = 0; i < 26; i++) {
      const a = (i / 25) * 2 - 1
      kit.rod(brass, [x + a * 0.93, 5.68 - (0.65 + 0.55 * (1 - a * a)), 24.42 - (1 - a * a) * 0.06], [x + a * 0.93, 5.6 - (0.65 + 0.55 * (1 - a * a)), 24.42 - (1 - a * a) * 0.06], 0.012, 0xd8a840, 4)
    }
  }

  const back = kit.screen(picture(1024, 420, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#0a1138')
    sky.addColorStop(0.6, '#2a2f7a')
    sky.addColorStop(1, '#7a3f8a')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const roll = rng(31)
    for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(255,255,255,${roll()})`; g.fillRect(roll() * w, roll() * h * 0.7, 1.6, 1.6) }
    g.fillStyle = '#10143a'
    for (let k = 0; k < 24; k++) {
      const [x, tall, wide] = [k * 44 - 10, 50 + roll() * 120, 30 + roll() * 26]
      g.fillRect(x, h - 40 - tall, wide, tall + 40)
      for (let i = 0; i < 12; i++) { g.fillStyle = roll() > 0.45 ? '#ffcf7a' : '#1c2250'; g.fillRect(x + 5 + (i % 3) * 9, h - 34 - tall + Math.floor(i / 3) * 16, 5, 7) }
      g.fillStyle = '#10143a'
    }
    for (const x of [140, 176, 860]) {
      g.fillRect(x, h - 270, 16, 270)
      for (let k = 0; k < 9; k++) {
        g.fillStyle = `rgba(190,190,230,${0.18 - k * 0.018})`
        g.beginPath()
        g.arc(x + 10 + k * 14, h - 276 - k * 9, 10 + k * 5, 0, 7)
        g.fill()
      }
      g.fillStyle = '#10143a'
    }
    g.fillStyle = '#dfe6ff'
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 32) g.lineTo(x, h - 34 - Math.sin(x * 0.013) * 14)
    g.lineTo(w, h)
    g.fill()
    print(g, 'С НОВЫМ ГОДОМ, ХИММАШ!', w / 2, 92, 74, '#ffe9a6', { font: '"Russo One", sans-serif', weight: 400, fit: 780 })
    print(g, '2027', w / 2, 205, 150, '#ffffff', { font: '"Arial Black", Arial, sans-serif', weight: 900 })
  }), 0.95, 1.2)
  kit.panel(back, [0, 3.5, 28.42], 11.4, 4.7, { turn: Math.PI })
  const stars: XYZ[] = []
  for (let k = 0; k < 24; k++) for (let y = 0; y < 13; y++) stars.push([-5.6 + k * 0.487, 5.7 - y * 0.34 - (k % 2) * 0.17, 28.3])
  lights(kit, stars, { size: 0.016, power: 6, colors: [0xfff0c8, 0xffffff, 0xbfd8ff], mode: 2 })

  const wood2 = kit.paint(0.12)
  kit.box(matte, [0, S, 26.9], [3, 0.3, 2.1], { c: 0x1c1c1f, solid: true })
  const drum = (x: number, y: number, z: number, r: number, h: number, tilt = 0, face = 0xf0ece2) => kit.tilt(x, y, z, [tilt, 0, 0], () => {
    kit.tube(wood2, [0, 0, 0], r, r, h, 28, { c: 0x9a1420 })
    kit.tube(matte, [0, h, 0], r * 0.96, r * 0.96, 0.004, 28, { c: face })
    for (const k of [0, h - 0.02]) kit.add(steel, new THREE.TorusGeometry(r, 0.01, 6, 30).rotateX(1.571), [0, k + 0.01, 0], { c: 0xd8dce0 })
    for (let k = 0; k < 8; k++) kit.box(steel, [Math.cos(k * 0.785) * r * 1.02, h * 0.3, Math.sin(k * 0.785) * r * 1.02], [0.016, h * 0.4, 0.016], { c: 0xd8dce0 })
  })
  const D = S + 0.3
  kit.tilt(0, D + 0.3, 26.5, [Math.PI / 2, 0, 0], () => {
    kit.tube(wood2, [0, -0.2, 0], 0.29, 0.29, 0.42, 32, { c: 0x9a1420 })
    for (const k of [-0.2, 0.22]) kit.add(steel, new THREE.TorusGeometry(0.29, 0.016, 6, 34).rotateX(1.571), [0, k, 0], { c: 0xd8dce0 })
  })
  kit.panel(kit.art(picture(256, 256, (g, w) => {
    g.fillStyle = '#f0ece2'
    g.fillRect(0, 0, w, w)
    print(g, 'ПРОКАТНЫЙ', w / 2, 104, 44, '#9a1420', { font: '"Russo One", sans-serif', fit: 200 })
    print(g, 'СТАН', w / 2, 154, 60, '#17171a', { font: '"Russo One", sans-serif' })
  }, true, false)), [0, D + 0.3, 26.295], 0.4, 0.4, { turn: Math.PI })
  drum(-0.22, D + 0.62, 26.6, 0.14, 0.2, -0.35)
  drum(0.18, D + 0.62, 26.6, 0.15, 0.22, -0.35)
  drum(0.62, D + 0.24, 26.95, 0.2, 0.36)
  drum(-0.55, D + 0.52, 27.0, 0.18, 0.14, -0.1)
  for (const [x, y, z, r, t] of [[-0.85, 1.0, 26.6, 0.24, 0.25], [0.85, 1.05, 26.55, 0.26, 0.3], [-0.95, 0.82, 27.1, 0.18, 0.05]]) {
    kit.rod(steel, [x, D, z], [x, D + y, z], 0.011, 0xc8ccd0)
    kit.add(kit.paint(0.2, 0.95), new THREE.ConeGeometry(r, 0.03, 30, 1, true), [x, D + y, z], { tilt: -t, c: 0xd8a83a })
    for (let k = 0; k < 3; k++) kit.rod(steel, [x, D + 0.25, z], [x + Math.cos(k * 2.09) * 0.22, D, z + Math.sin(k * 2.09) * 0.22], 0.008, 0xc8ccd0, 5)
  }
  kit.tube(matte, [0.1, D, 27.35], 0.17, 0.17, 0.48, 20, { c: 0x1a1a1c })
  let hits = 0
  act(kit, [0, S, 25.7], 1.5, 'дать соло на барабанах', () => {
    for (const [t, f, g] of [[0, 160, 0.7], [0.25, 260, 0.5], [0.5, 1800, 0.4], [0.62, 1800, 0.35], [0.75, 160, 0.7], [1, 320, 0.5], [1.12, 240, 0.5], [1.25, 160, 0.7], [1.5, 1800, 0.5]]) hiss(f > 1000 ? 0.18 : 0.28, f, { start: t, gain: g, q: f > 1000 ? 0.6 : 5 })
    hiss(1.8, 7000, { start: 1.5, gain: 0.25, q: 0.4 })
    say(['Соло «Кузнечно-прессовый цех, вторая смена». Зал встаёт. Потому что пустой.', 'Участковый из сорок четвёртой уже пишет объяснительную за тебя.', 'Тарелки звенят ещё полминуты. Акустика строилась на века.'][hits++ % 3])
  })
  const amp = (x: number, z: number, w: number, h: number, turn: number) => kit.at(x, S, z, turn, () => {
    kit.box(matte, [0, 0, 0], [w, h, 0.36], { c: 0x17171a, b: 0.02, solid: true })
    kit.box(matte, [0, 0.05, 0.175], [w - 0.08, h - 0.28, 0.02], { c: 0x3a3630 })
    kit.box(brass, [0, h - 0.18, 0.182], [w - 0.08, 0.11, 0.01], { c: 0xb8a060 })
    for (let k = 0; k < 6; k++) kit.add(gloss, new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10).rotateX(1.571), [-w / 2 + 0.12 + k * 0.08, h - 0.125, 0.195], { c: 0x111113 })
    kit.ball(kit.glow(4, 0.5), [w / 2 - 0.1, h - 0.125, 0.19], 0.009, 0xff2a1a, 6)
  })
  amp(-2.6, 27.3, 0.78, 1.2, Math.PI + 0.2)
  amp(2.6, 27.3, 0.7, 0.75, Math.PI - 0.2)
  amp(3.5, 27.0, 0.7, 0.75, Math.PI - 0.35)
  for (const s of [-1, 1]) {
    kit.box(matte, [s * 7.2, S, 23.85], [0.62, 1.1, 0.5], { c: 0x17171a, b: 0.02, solid: true })
    kit.box(matte, [s * 7.2, S + 1.1, 23.85], [0.56, 0.75, 0.42], { c: 0x17171a, b: 0.02, solid: true })
    for (const [y, r] of [[0.52, 0.22], [1.38, 0.15], [1.7, 0.06]]) {
      kit.add(matte, new THREE.CylinderGeometry(r, r, 0.02, 24).rotateX(1.571), [s * 7.2, S + y, y < 1 ? 23.598 : 23.64], { c: 0x2c2c30 })
      kit.add(gloss, new THREE.SphereGeometry(r * 0.36, 14, 8), [s * 7.2, S + y, y < 1 ? 23.6 : 23.64], { c: 0x0c0c0e, scale: [1, 1, 0.4] })
    }
    kit.tilt(s * 1.9, S, 24.25, [0.62, 0, 0], () => kit.box(matte, [0, -0.05, 0], [0.55, 0.36, 0.3], { c: 0x1a1a1d, b: 0.02 }))
  }
  const guitar = (x: number, z: number, c: number, turn: number) => kit.at(x, S, z, turn, () => kit.tilt(0, 0.12, 0, [-0.2, 0, 0], () => {
    const g = new THREE.Shape().moveTo(0, 0).bezierCurveTo(0.2, -0.02, 0.21, 0.16, 0.12, 0.22).bezierCurveTo(0.1, 0.26, 0.17, 0.36, 0.15, 0.42).bezierCurveTo(0.12, 0.4, 0.08, 0.34, 0.03, 0.36).lineTo(-0.03, 0.36).bezierCurveTo(-0.08, 0.34, -0.12, 0.42, -0.15, 0.42).bezierCurveTo(-0.17, 0.36, -0.1, 0.26, -0.12, 0.22).bezierCurveTo(-0.21, 0.16, -0.2, -0.02, 0, 0)
    kit.add(black, new THREE.ExtrudeGeometry(g, { depth: 0.03, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 }), [0, 0, 0], { c })
    kit.box(walnut, [0, 0.34, 0.035], [0.05, 0.62, 0.02])
    kit.box(black, [0, 0.95, 0.03], [0.075, 0.16, 0.016], { c, b: 0.004 })
    for (let k = 0; k < 6; k++) kit.rod(steel, [-0.018 + k * 0.007, 0.1, 0.052], [-0.018 + k * 0.007, 0.97, 0.05], 0.0009, 0xe0e0e0, 3)
    for (const y of [0.13, 0.22]) kit.box(gloss, [0, y, 0.044], [0.08, 0.03, 0.01], { c: 0x101012 })
  }))
  guitar(-1.75, 26.4, 0xb5301c, Math.PI + 0.3)
  guitar(1.8, 26.3, 0x1f4a7a, Math.PI - 0.25)
  kit.at(-2.9, S, 25.6, Math.PI + 0.5, () => {
    for (const s of [-1, 1]) kit.rod(steel, [-0.35, 0, s * 0.16], [0.35, 0.82, -s * 0.05], 0.013, 0x2a2a2c)
    kit.box(matte, [0, 0.82, 0], [1.15, 0.09, 0.32], { c: 0x17171a, b: 0.012 })
    kit.box(gloss, [0, 0.911, 0.08], [1.05, 0.006, 0.14], { c: 0xf0ece2 })
    for (let k = 0; k < 40; k++) if (![2, 6].includes(k % 7)) kit.box(gloss, [-0.5 + k * 0.026, 0.917, 0.05], [0.012, 0.008, 0.08], { c: 0x0c0c0e })
    kit.solid([0, 0, 0], [1.1, 0.95, 0.3])
  })
  const mic = (x: number, z: number) => {
    kit.tube(steel, [x, S, z], 0.15, 0.14, 0.02, 20, { c: 0x1c1c1f })
    kit.rod(steel, [x, S, z], [x, S + 1.45, z], 0.011, 0xb8bcc0)
    kit.rod(steel, [x, S + 1.45, z], [x, S + 1.52, z - 0.14], 0.014, 0x1c1c1f)
    kit.ball(kit.paint(0.35, 0.8), [x, S + 1.54, z - 0.18], [0.027, 0.027, 0.034], 0xb0b4b8, 12)
  }
  mic(0, 24.7)
  mic(1.5, 24.95)
  let sung = 0
  act(kit, [0, S, 24.95], 0.95, 'спеть в микрофон', () => {
    tone([[note('A4'), 0, 0.5], [note('C5'), 0.4, 0.5], [note('E5'), 0.8, 0.9], [note('D5'), 1.6, 0.4], [note('C5'), 2, 0.4], [note('A4'), 2.4, 1.2]], { type: 'sawtooth', gain: 0.045 })
    tone([[2600, 3.4, 0.9]], { type: 'sine', gain: 0.05 })
    say(['«Раз, раз. Химмаш, вас слышно?» Фонит, но с душой.', 'Ты взял ноту. Нота просит вернуть.', 'Уборщица крикнула «бис» и попросила ноги поднять.'][sung++ % 3])
  })
  fir(kit, [4.5, S, 26.2], 2.9, { glow: 5, mode: 1 })
  kit.solid([4.5, S, 26.2], [0.9, 2.5, 0.9])

  const truss = (y: number, z: number) => {
    for (const a of [-0.13, 0.13]) for (const b of [-0.13, 0.13]) kit.rod(steel, [-6, y + a, z + b], [6, y + a, z + b], 0.018, 0x8a8e92, 6)
    for (let k = 0; k < 24; k++) kit.rod(steel, [-6 + k * 0.5, y + (k % 2 ? 0.13 : -0.13), z - 0.13], [-5.5 + k * 0.5, y + (k % 2 ? -0.13 : 0.13), z - 0.13], 0.009, 0x8a8e92, 4)
    for (const x of [-5.5, 5.5]) kit.rod(steel, [x, y, z], [x, T, z], 0.012, 0x8a8e92)
  }
  truss(6.45, 21.6)
  const hazes: { mesh: THREE.Mesh; base: number; phase: number }[] = []
  const lampHead = (x: number, y: number, z: number, to: XYZ, color: number, haze = 0.09) => {
    const from = new THREE.Vector3(x, y, z)
    const way = new THREE.Vector3(...to).sub(from)
    const long = way.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way.clone().normalize())
    const e = new THREE.Euler().setFromQuaternion(q)
    kit.tilt(x, y, z, [e.x, e.y, e.z], () => {
      kit.add(matte, new THREE.CylinderGeometry(0.11, 0.09, 0.3, 16).rotateX(1.571), [0, 0, -0.02], { c: 0x17171a })
      kit.add(kit.glow(6, 1.5), new THREE.CircleGeometry(0.095, 20), [0, 0, 0.135], { c: color })
      for (const s of [-1, 1]) kit.box(matte, [s * 0.13, -0.05, -0.02], [0.015, 0.24, 0.04], { c: 0x17171a })
    })
    const wide = long * 0.13
    const g = new THREE.CylinderGeometry(0.1, wide, long, 28, 1, true).translate(0, -long / 2, 0).rotateX(-Math.PI / 2)
    const c = new Float32Array(g.getAttribute('position').count * 4)
    const tint = new THREE.Color(color)
    for (let i = 0; i < c.length / 4; i++) c.set([tint.r, tint.g, tint.b, g.getAttribute('position').getZ(i) < long / 2 ? 1 : 0], i * 4)
    g.setAttribute('color', new THREE.BufferAttribute(c, 4))
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uPower: { value: haze } },
      vertexShader: 'attribute vec4 color; varying vec4 vTint; varying vec3 vN, vP; void main(){ vTint = color; vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uPower; varying vec4 vTint; varying vec3 vN, vP; void main(){ float edge = abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vTint.rgb * vTint.a * uPower * edge * edge * smoothstep(0.3, 2.5, -vP.z), 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }))
    mesh.position.copy(from)
    mesh.quaternion.copy(q)
    mesh.userData.moving = true
    kit.group.add(mesh)
    hazes.push({ mesh, base: haze, phase: x })
  }
  for (const [x, to, c] of [[-4.5, [-2.4, S, 26.4], 0xff5a3a], [-2.2, [0.5, S, 26.8], 0xffd9a0], [0, [0, S, 25], 0xfff0d8], [2.2, [-0.5, S, 26.6], 0x4a7aff], [4.5, [2.4, S, 26.4], 0xc05aff]] as [number, XYZ, number][]) lampHead(x, 6.25, 21.6, to, c)
  for (let k = 0; k < 6; k++) lampHead(-5 + k * 2, 5.9, 25.2, [-4 + k * 1.6, S, 27.4], [0xff3a2a, 0x3a6aff, 0xffb84a, 0x3affb0, 0xff4ab0, 0x5a8aff][k], 0.07)
  kit.ticks.push((_, time) => {
    for (const h of hazes) (h.mesh.material as THREE.ShaderMaterial).uniforms.uPower.value = 1.8 * h.base * (0.75 + 0.35 * Math.sin(time * 0.7 + h.phase))
  })
  person(kit, 7, [-1.6, S, 25.4], Math.PI - 0.3)
  act(kit, [-1.6, S, 24.9], 1, 'поговорить с гитаристом', chat(['«Мы “Прокатный стан”. Играем тяжёлое, потому что лёгкое пресс не берёт».', '«Басист в пробке на Грибоедова. Там пробка из одной машины, но она его».', '«Медляк? Есть один. Называется “Ночная смена”».']))
  act(kit, [1.15, 0, 17], 1.1, 'сесть в пятый ряд', chat(['Кресло скрипнуло голосом народного артиста.', 'Отсюда видно всё. Даже то, что гитарист в тапках.', 'Под сиденьем нашёлся билет: «Огонёк передовиков, 1979». Действителен, если улыбнуться.']))

  kit.beams.push(
    { at: [0, 4.7, 4.95], to: [0, 0, 4.95], color: 0xffd2a0, power: 22, angle: 1.38, soft: 0.6 },
    { at: [0, 6.2, 19.6], to: [0, 1.4, 25.6], color: 0xffe2c0, power: 260, angle: 0.36, soft: 0.7 },
  )
}
