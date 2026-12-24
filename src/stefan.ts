import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { height } from './terrain'

const ANGLE = -0.0367
const ORIGIN = [480.23, 102.27]
const BASE = -2.57
type Vec = [number, number, number]
type Face = { x: number; z: number; turn: number }
type Hole = { s: number; y: number; w: number; h: number; arch?: true }
type Region = [number, number, number, number]
type Soup = { p: number[]; n: number[]; t: number[]; c: number[] }

const BLUE = '#a6cddb'
const TRIM = '#dcd8cc'
const SNOW = '#cfd6e0'
const RED = '#8e2f1a'
const DARK = '#17191b'
const ZINC = '#8d949a'
const STONE = '#ffffff'

export function stefanPoint(u: number, v: number, y = 0) {
  return new THREE.Vector3(ORIGIN[0] + u * Math.cos(ANGLE) - v * Math.sin(ANGLE), y, ORIGIN[1] + u * Math.sin(ANGLE) + v * Math.cos(ANGLE))
}

export function createStefan(scene: THREE.Scene, world: RAPIER.World) {
  const root = new THREE.Group()
  root.position.set(ORIGIN[0], BASE, ORIGIN[1])
  root.rotation.y = -ANGLE
  scene.add(root)
  const floor = (u: number, v: number) => {
    const p = stefanPoint(u, v)
    return height(p.x, p.z) - BASE
  }
  let seed = 33
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  const paint = (w: number, h: number, metres: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 16
    t.repeat.setScalar(1 / metres)
    t.onUpdate = () => { c.width = c.height = 0 }
    return t
  }
  const blots = (g: CanvasRenderingContext2D, count: number, ink: string, strength: number, small: number, large: number) => {
    for (let i = 0; i < count; i++) {
      const [x, y, r, alpha] = [random() * 1024, random() * 1024, small + random() * (large - small), strength * (0.4 + random() * 0.6)]
      for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
        if (x + dx + r < 0 || x + dx - r > 1024 || y + dy + r < 0 || y + dy - r > 1024) continue
        const blot = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        blot.addColorStop(0, `rgba(${ink},${alpha})`)
        blot.addColorStop(0.6, `rgba(${ink},${alpha * 0.8})`)
        blot.addColorStop(1, `rgba(${ink},0)`)
        g.fillStyle = blot
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }

  const murals = paint(2048, 2048, 1, (g) => {
    const INK = '#3a1a14'
    const inside = ([x, y, w, h]: Region, draw: () => void) => {
      g.save()
      g.beginPath()
      g.rect(x, y, w, h)
      g.clip()
      g.translate(x, y)
      draw()
      g.restore()
    }
    const block = (color: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }
    const disc = (color: string, x: number, y: number, rx: number, ry = rx, ink = 0, tilt = 0) => {
      g.beginPath()
      g.ellipse(x, y, rx, ry, tilt, 0, 7)
      g.fillStyle = color
      g.fill()
      if (!ink) return
      g.strokeStyle = INK
      g.lineWidth = ink
      g.stroke()
    }
    const shape = (color: string, points: number[][], ink = 3) => {
      g.beginPath()
      points.forEach((q, i) => {
        if (!i) g.moveTo(q[0], q[1])
        else if (q.length === 4) g.quadraticCurveTo(q[0], q[1], q[2], q[3])
        else g.lineTo(q[0], q[1])
      })
      g.closePath()
      g.fillStyle = color
      g.fill()
      if (!ink) return
      g.strokeStyle = INK
      g.lineWidth = ink
      g.stroke()
    }
    const lines = (color: string, width: number, list: number[][]) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.lineCap = 'round'
      for (const [x0, y0, cx, cy, x1, y1] of list) {
        g.beginPath()
        g.moveTo(x0, y0)
        g.quadraticCurveTo(cx, cy, x1, y1)
        g.stroke()
      }
    }
    const letters = (text: string, x: number, y: number, size: number, color = INK) => {
      g.fillStyle = color
      g.font = `bold ${size}px Georgia, serif`
      g.textAlign = 'center'
      g.fillText(text, x, y)
    }
    const visage = (x: number, y: number, r: number, hair: string, beard: string | null) => {
      if (beard) shape(beard, [[x - r * 0.62, y + r * 0.1], [x - r * 0.7, y + r * 1.1, x - r * 0.2, y + r * 1.6], [x, y + r * 1.85, x + r * 0.2, y + r * 1.6], [x + r * 0.7, y + r * 1.1, x + r * 0.62, y + r * 0.1]], r * 0.05)
      disc('#d59a62', x, y, r * 0.62, r * 0.9, r * 0.05)
      disc('#eab880', x - r * 0.06, y - r * 0.34, r * 0.38, r * 0.3)
      disc('#eab880', x - r * 0.3, y + r * 0.22, r * 0.15, r * 0.2)
      disc('#eab880', x + r * 0.28, y + r * 0.22, r * 0.15, r * 0.2)
      lines(INK, r * 0.07, [[x - r * 0.46, y - r * 0.16, x - r * 0.28, y - r * 0.32, x - r * 0.08, y - r * 0.16], [x + r * 0.46, y - r * 0.16, x + r * 0.28, y - r * 0.32, x + r * 0.08, y - r * 0.16], [x - r * 0.02, y - r * 0.14, x - r * 0.1, y + r * 0.2, x - r * 0.1, y + r * 0.3], [x - r * 0.12, y + r * 0.32, x, y + r * 0.38, x + r * 0.1, y + r * 0.32]])
      for (const s of [-1, 1]) {
        disc('#f6e7cc', x + s * r * 0.27, y - r * 0.04, r * 0.15, r * 0.075)
        disc('#20100c', x + s * r * 0.27, y - r * 0.04, r * 0.07)
      }
      if (beard) shape(beard, [[x - r * 0.36, y + r * 0.56], [x, y + r * 0.32, x + r * 0.36, y + r * 0.56], [x, y + r * 0.5, x - r * 0.36, y + r * 0.56]], r * 0.03)
      else lines('#9a3524', r * 0.09, [[x - r * 0.16, y + r * 0.5, x, y + r * 0.55, x + r * 0.16, y + r * 0.5]])
      shape(hair, [[x - r * 0.66, y + r * 0.14], [x - r * 0.86, y - r * 1.1, x, y - r * 1.12], [x + r * 0.86, y - r * 1.1, x + r * 0.66, y + r * 0.14], [x + r * 0.5, y - r * 0.62, x, y - r * 0.68], [x - r * 0.5, y - r * 0.62, x - r * 0.66, y + r * 0.14]], r * 0.05)
    }
    const leaf = (x: number, y: number, r: number, turn: number) => {
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.86
        const long = r * (1.08 - Math.abs(i - 2) * 0.12)
        shape('#efece0', [[0, 0], [Math.cos(a - 0.62) * long * 0.8, Math.sin(a - 0.62) * long * 0.8, Math.cos(a) * long, Math.sin(a) * long], [Math.cos(a + 0.62) * long * 0.8, Math.sin(a + 0.62) * long * 0.8, 0, 0]], 0)
        lines('#4a4d40', 2, [[0, 0, 0, 0, Math.cos(a) * long * 0.75, Math.sin(a) * long * 0.75]])
      }
      g.restore()
    }
    const grapes = (x: number, y: number, r: number) => {
      for (const [a, b] of [[-1.7, -1], [0, -1.1], [1.7, -1], [-0.9, 0.3], [0.9, 0.3], [0, 1.6]]) disc('#e3ac35', x + a * r, y + b * r, r * 0.92, r * 0.92, 2)
    }

    inside([0, 0, 1000, 1080], () => {
      block('#e8b49c', 0, 0, 1000, 1080)
      block('#e9e4d6', 236, 0, 528, 1080)
      for (const x of [58, 768]) {
        block('#efece0', x, 6, 174, 1070)
        block('#43463b', x + 8, 12, 158, 1058)
        const mid = x + 87
        lines('#efece0', 5, Array.from({ length: 11 }, (_, i) => [mid, i * 100 - 20, mid + (i % 2 ? 90 : -90), i * 100 + 30, mid, i * 100 + 80]))
        for (let i = 0; i < 8; i++) {
          if (i === 4) continue
          const y = 74 + i * 132
          leaf(mid, y + 14, 60, i % 2 ? 0.35 : -0.35)
          if (i !== 3) grapes(mid + (i % 2 ? 26 : -26), y + 78, 15)
          lines('#efece0', 4, [[mid - 62, y + 60, mid - 80, y + 100, mid - 50, y + 100], [mid + 62, y - 20, mid + 80, y + 20, mid + 50, y + 26]])
        }
        const y = 610
        for (const [a, b] of [[0, -34], [0, 34], [-34, 0], [34, 0]]) disc('#e2a02c', mid + a, y + b, 27, 27, 3)
        block('#e2a02c', mid - 34, y - 34, 68, 68)
        for (const s of [-1, 1]) for (const t of [-1, 1]) disc('#43463b', mid + s * 40, y + t * 40, 12)
        lines('#7a3c14', 6, [[mid - 44, y, mid, y, mid + 44, y], [mid, y - 44, mid, y, mid, y + 44]])
      }
      block('#4a1b22', 252, 8, 496, 500)
      shape('#efeadb', [[262, 14], [500, 40, 738, 14], [700, 150, 690, 300], [500, 400, 310, 300], [300, 150, 262, 14]])
      for (const s of [-1, 1]) {
        const at = (k: number) => 500 + s * k
        shape('#efeadb', [[at(236), 14], [at(200), 200, at(226), 430], [at(196), 380], [at(188), 440], [at(166), 390], [at(182), 240, at(150), 260], [at(200), 130, at(236), 14]])
        lines('#6e4a3a', 4, [[at(228), 40, at(192), 180, at(206), 400], [at(222), 40, at(176), 170, at(186), 300], [at(214), 40, at(160), 160, at(160), 260]])
        shape('#d99a32', [[at(150), 256], [at(214), 226], [at(222), 262], [at(154), 292]])
        lines('#8a2a1c', 4, [[at(152), 270, at(180), 262, at(216), 240]])
      }
      shape('#d99a32', [[350, 286], [500, 352, 650, 286], [652, 312], [500, 380, 348, 312]])
      disc('#e6a92e', 500, 158, 118, 118, 5)
      disc('#f1c553', 500, 158, 104)
      for (const [x, y, w, h] of [[478, 44, 44, 60], [386, 136, 60, 44], [554, 136, 60, 44]]) block('#dc8f24', x, y, w, h)
      letters('О', 500, 82, 32)
      letters('Ѡ', 410, 170, 32)
      letters('Н', 590, 170, 32)
      for (const s of [-1, 1]) shape('#5a2c16', [[500 + s * 30, 70], [500 + s * 92, 110, 500 + s * 74, 210], [500 + s * 70, 250, 500 + s * 104, 296], [500 + s * 66, 296, 500 + s * 46, 262], [500 + s * 30, 200, 500 + s * 30, 70]])
      visage(500, 164, 82, '#5a2c16', '#6b3718')
      lines('#8a5128', 3, [-1, 1].flatMap((s) => [[500 + s * 62, 120, 500 + s * 78, 190, 500 + s * 66, 270], [500 + s * 52, 110, 500 + s * 62, 200, 500 + s * 60, 262]]))
      letters('ІС', 318, 66, 40)
      letters('ХС', 682, 66, 40)
      letters('НЕРУКОТВОРНЫЙ ОБРАЗ', 500, 318, 15)
      g.beginPath()
      g.arc(500, 560, 264, Math.PI, 0)
      g.fillStyle = '#efeadb'
      g.fill()
      g.strokeStyle = INK
      g.lineWidth = 4
      g.stroke()
      block('#efeadb', 236, 560, 528, 520)
      g.font = 'bold 60px Georgia, serif'
      const words = 'ХРИСТОСЪ ВОСКРЕСЕ!'
      const wide = [...words].map((s) => g.measureText(s).width * 0.88)
      const total = wide.reduce((a, b) => a + b, 0)
      let gone = 0
      wide.forEach((w, i) => {
        const a = ((gone + w / 2) / total - 0.5) * 2.84
        gone += w
        g.save()
        g.translate(500 + Math.sin(a) * 208, 560 - Math.cos(a) * 208)
        g.rotate(a)
        g.scale(0.86, 1)
        letters(words[i], 0, 2, 58, '#7c1f1a')
        g.restore()
      })
      block('#6a7431', 296, 560, 408, 520)
      g.beginPath()
      g.arc(500, 560, 194, Math.PI, 0)
      g.fillStyle = '#c99e35'
      g.fill()
      g.lineWidth = 4
      g.stroke()
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.08 + i * 0.105)
        for (const r of [70, 118, 164]) disc(i % 2 ? '#e3bd55' : '#8f6b1c', 500 + Math.cos(a) * r, 556 - Math.sin(a) * r, 16, 11, 2, a)
      }
      lines('#7a5a18', 4, Array.from({ length: 7 }, (_, i) => [500, 556, 420 + i * 27, 470, 500 + Math.cos(Math.PI * (0.1 + i * 0.133)) * 180, 556 - Math.sin(Math.PI * (0.1 + i * 0.133)) * 180]))
    })

    const panel = (title: [string, string], size: number, figure: () => void) => () => {
      block('#4a2022', 0, 0, 400, 1000)
      block('#e0aa2e', 14, 62, 372, 846)
      block('#eebf45', 24, 72, 352, 400)
      block('#6d7a2c', 14, 745, 372, 163)
      for (const [y, count] of [[32, 6], [954, 6]]) for (let i = 0; i < count; i++) {
        const x = 34 + i * 66.4
        lines('#efece0', 4, [[x - 26, y + 14, x, y - 26, x + 26, y + 14]])
        if (y > 500 && i % 2 === 0) grapes(x, y, 11)
        else for (const a of [-1.3, 0, 1.3]) disc('#efece0', x + Math.sin(a) * 13, y - Math.cos(a) * 11, 8, 13, 0, a)
      }
      letters(title[0], 66, 150, size, '#7c1f1a')
      letters(title[1], 336, 150, size, '#7c1f1a')
      figure()
      g.strokeStyle = '#efece0'
      g.lineWidth = 4
      g.strokeRect(12, 60, 376, 850)
    }
    inside([1010, 0, 400, 1000], panel(['МР', 'ѲУ'], 28, () => {
      shape('#d9a03a', [[90, 880], [300, 850], [340, 892], [120, 906]])
      disc('#f3cf62', 190, 170, 86, 86, 5)
      shape('#1f7f8c', [[120, 480], [90, 700, 104, 868], [200, 900, 268, 862], [280, 700, 262, 470]])
      lines('#74c3c9', 6, [[140, 520, 118, 700, 132, 860], [172, 520, 156, 700, 172, 872], [206, 520, 200, 700, 212, 872], [238, 520, 240, 700, 246, 862]])
      lines('#0d4550', 5, [[156, 520, 138, 700, 150, 866], [222, 520, 220, 700, 230, 868]])
      shape('#6b1a24', [[190, 92], [112, 100, 112, 220], [40, 300, 62, 470], [70, 580, 96, 660], [140, 600, 150, 520], [230, 560, 300, 640], [330, 480, 290, 330], [272, 250, 262, 210], [266, 98, 190, 92]])
      lines('#a8434a', 5, [[130, 240, 80, 360, 98, 560], [150, 260, 110, 400, 124, 580], [250, 270, 290, 400, 284, 600]])
      lines('#e3ac35', 6, [[132, 226, 122, 110, 190, 106], [190, 106, 252, 110, 248, 212], [68, 480, 80, 590, 98, 648]])
      visage(190, 180, 56, '#6b1a24', null)
      disc('#f3cf62', 298, 258, 48, 48, 4)
      shape('#d9622a', [[262, 300], [236, 380, 250, 470], [300, 500, 336, 450], [346, 360, 322, 300]])
      lines('#f3b25c', 5, [[276, 320, 256, 400, 270, 470], [306, 320, 320, 400, 306, 470]])
      visage(296, 264, 32, '#6b3718', null)
      shape('#d59a62', [[120, 420], [170, 380, 248, 402], [250, 420], [180, 420, 130, 446]])
      shape('#d59a62', [[196, 470], [260, 452, 312, 476], [310, 492], [250, 480, 200, 490]])
      disc('#7c1f1a', 150, 880, 26, 10, 3)
      disc('#7c1f1a', 226, 878, 26, 10, 3)
    }))
    inside([1420, 0, 400, 1000], panel(['СТЕФАНЪ', 'ПЕРМСКІЙ'], 15, () => {
      disc('#f3cf62', 200, 172, 88, 88, 5)
      shape('#e8dfcd', [[118, 480], [96, 700, 110, 870], [200, 896, 292, 870], [304, 700, 282, 480]])
      lines('#9a8d74', 5, [[140, 640, 128, 760, 138, 866], [262, 640, 274, 760, 264, 866]])
      shape('#efe9dc', [[150, 270], [64, 320, 66, 560], [80, 650, 112, 690], [200, 720, 290, 690], [330, 640, 334, 560], [336, 320, 250, 270], [200, 300, 150, 270]])
      for (let y = 330; y < 680; y += 52) for (let x = 92; x < 330; x += 52) {
        if (Math.abs(x - 200) < 30) continue
        block('#a92a22', x - 5, y - 16, 10, 32)
        block('#a92a22', x - 16, y - 5, 32, 10)
      }
      shape('#7fa36a', [[172, 290], [228, 290], [236, 850], [164, 850]])
      for (let y = 340; y < 840; y += 74) {
        block('#e3ac35', 172, y - 26, 56, 6)
        block('#7c1f1a', 194, y - 14, 12, 44)
        block('#7c1f1a', 180, y, 40, 12)
      }
      shape('#d9622a', [[250, 560], [300, 540, 322, 600], [310, 700, 250, 700]])
      for (let y = 580; y < 690; y += 24) for (let x = 262; x < 312; x += 22) block('#f3cf62', x, y, 9, 9)
      visage(200, 182, 56, '#d9d2c4', '#d9d2c4')
      shape('#d9d2c4', [[166, 214], [160, 300, 200, 350], [240, 300, 234, 214], [200, 240, 166, 214]])
      lines('#8e8676', 3, [[184, 240, 180, 290, 198, 336], [216, 240, 220, 290, 202, 336]])
      shape('#7c1f1a', [[250, 420], [318, 400], [330, 520], [262, 540]])
      block('#e3ac35', 284, 430, 10, 86)
      block('#e3ac35', 268, 462, 44, 10)
      shape('#d59a62', [[96, 440], [120, 380, 146, 372], [156, 392], [150, 440, 120, 476]])
      shape('#d59a62', [[252, 520], [292, 530, 306, 512], [300, 556], [262, 556]])
      disc('#4a2022', 160, 874, 26, 10, 3)
      disc('#4a2022', 240, 874, 26, 10, 3)
    }))

    inside([0, 1090, 290, 950], () => {
      g.beginPath()
      g.moveTo(0, 950)
      g.lineTo(0, 160)
      g.arc(145, 160, 145, Math.PI, 0)
      g.lineTo(290, 950)
      g.fillStyle = '#7b6440'
      g.fill()
      g.clip()
      block('#5fa39a', 0, 700, 290, 130)
      block('#5a2520', 0, 826, 290, 124)
      for (const s of [-1, 1]) {
        const at = (k: number) => 145 + s * k
        shape('#e9e2d2', [[at(40), 220], [at(96), 130, at(128), 210], [at(140), 460, at(98), 700], [at(110), 480, at(60), 330]], 5)
        lines('#a8763c', 6, [[at(70), 220, at(122), 330, at(112), 520], [at(88), 200, at(134), 300, at(122), 460], [at(56), 260, at(102), 380, at(104), 620]])
      }
      disc('#e6a92e', 145, 160, 72, 72, 5)
      disc('#f1c553', 145, 160, 60)
      shape('#f1ede2', [[100, 232], [40, 330, 74, 470], [60, 700, 44, 880], [145, 920, 246, 880], [230, 700, 216, 470], [250, 330, 190, 232], [145, 262, 100, 232]], 5)
      lines('#7d3a2c', 6, [[96, 300, 80, 420, 128, 480], [194, 300, 210, 420, 162, 480], [98, 500, 80, 700, 74, 872], [126, 500, 118, 700, 112, 884], [166, 500, 172, 700, 180, 884], [194, 500, 212, 700, 218, 872], [145, 520, 146, 700, 146, 890]])
      lines('#c79a5e', 5, [[112, 500, 98, 700, 92, 876], [180, 500, 192, 700, 200, 876], [120, 280, 100, 380, 120, 440]])
      visage(145, 172, 46, '#6b3718', null)
      shape('#d59a62', [[96, 400], [130, 360, 168, 372], [168, 392], [130, 396, 108, 428]])
      shape('#d59a62', [[196, 420], [160, 400, 140, 420], [140, 438], [180, 430, 196, 446]])
      block('#3a1a14', 141, 300, 8, 96)
      block('#3a1a14', 122, 322, 46, 8)
      block('#e0aa2e', 46, 868, 198, 16)
      letters('АГГЕЛЪ', 62, 72, 20, '#efece0')
      letters('ГДНЬ', 226, 72, 20, '#efece0')
    })

    inside([300, 1090, 600, 945], () => {
      block('#b8691f', 0, 0, 600, 945)
      for (let i = 0; i < 500; i++) block(`rgba(${random() < 0.5 ? '92,42,8' : '232,160,82'},${random() * 0.22})`, random() * 600, random() * 945, 1 + random() * 2, 60 + random() * 260)
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.05 + i * 0.15)
        shape('#a45a18', [[300 + Math.cos(a) * 90, 280 - Math.sin(a) * 90], [300 + Math.cos(a) * 250, 280 - Math.sin(a) * 250], [300 + Math.cos(a + 0.4) * 250, 280 - Math.sin(a + 0.4) * 250], [300 + Math.cos(a + 0.4) * 90, 280 - Math.sin(a + 0.4) * 90]], 5)
      }
      block('#d08a3a', 0, 284, 600, 30)
      block('#6a3208', 0, 312, 600, 8)
      for (const [x, y, w, h] of [[291, 90, 18, 180], [262, 122, 76, 16], [276, 98, 48, 14]]) block('#1d0f08', x, y, w, h)
      shape('#1d0f08', [[266, 196], [334, 222], [334, 238], [266, 212]], 0)
      for (const x of [22, 314]) for (let i = 0; i < 5; i++) {
        const y = 338 + i * 120
        block('#5e2b08', x + 28, y, 206, 104)
        block('#c67a2c', x + 36, y + 8, 190, 88)
        block('#8a4712', x + 58, y + 22, 146, 60)
        disc('#d99a4a', x + 131, y + 52, 34, 22, 3)
        lines('#5e2b08', 4, [[x + 84, y + 52, x + 131, y + 20, x + 178, y + 52], [x + 84, y + 52, x + 131, y + 84, x + 178, y + 52]])
      }
      block('#2a1206', 296, 320, 8, 625)
      for (const x of [272, 316]) {
        block('#e9c258', x, 580, 12, 96)
        disc('#f3d67c', x + 6, 580, 11)
        disc('#f3d67c', x + 6, 676, 11)
      }
    })

    inside([910, 1090, 480, 805], () => {
      block('#4a2110', 0, 0, 480, 805)
      for (const s of [-1, 1]) {
        g.save()
        g.beginPath()
        g.rect(s < 0 ? 26 : 250, 26, 204, 756)
        g.clip()
        for (let i = -4; i < 26; i++) {
          const y = i * 40
          shape(['#7a3c1a', '#6b3214', '#86461f', '#5e2a10'][(i + 8) % 4], [[240, y + 210], [240 + s * 230, y - 20], [240 + s * 230, y + 18], [240, y + 248]], 3)
        }
        g.restore()
      }
      for (let i = 0; i < 260; i++) block(`rgba(${random() < 0.5 ? '30,12,4' : '180,104,52'},${random() * 0.18})`, random() * 480, random() * 805, 1 + random() * 2, 30 + random() * 120)
      block('#8e5226', 214, 26, 52, 756)
      block('#8e5226', 96, 170, 288, 30)
      block('#1d0c04', 237, 0, 6, 805)
    })

    for (const [x, sign] of [[1400, 'Х'], [1710, 'В']] as const) inside([x, 1010, 300, 268], () => {
      block('#5d97c9', 0, 0, 300, 268)
      for (const k of [0, 226]) {
        block('#a9cf62', k, 0, 74, 268)
        block('#4f9a4a', k + 10, 0, 54, 268)
        lines('#d6e88a', 4, [[k + 37, 0, k + 37, 134, k + 37, 268]])
        for (let i = 0; i < 9; i++) for (const s of [-1, 1]) disc('#2d6b34', k + 37 + s * 13, 18 + i * 30, 13, 6, 0, s * -0.7)
      }
      g.lineCap = 'round'
      if (sign === 'Х') {
        lines('#6e1418', 40, [[104, 58, 150, 90, 190, 214], [194, 56, 146, 130, 104, 212]])
        lines('#d8262c', 30, [[104, 58, 150, 90, 190, 214], [194, 56, 146, 130, 104, 212]])
        lines('#d8262c', 12, [[104, 58, 82, 76, 108, 92], [190, 214, 216, 212, 206, 186]])
      } else {
        lines('#6e1418', 40, [[126, 52, 122, 130, 126, 216], [128, 56, 212, 74, 132, 124], [132, 126, 232, 160, 128, 214]])
        lines('#d8262c', 30, [[126, 52, 122, 130, 126, 216], [128, 56, 212, 74, 132, 124], [132, 126, 232, 160, 128, 214]])
        lines('#d8262c', 12, [[126, 216, 92, 222, 96, 196]])
      }
    })

    inside([1400, 1290, 300, 500], () => {
      g.strokeStyle = '#17191b'
      g.lineWidth = 4
      for (let x = -1; x < 8; x++) for (const s of [-1, 1]) {
        g.beginPath()
        for (let y = -10; y <= 510; y += 5) g.lineTo(x * 43 + 21 + s * 21.5 * Math.cos((y / 50) * Math.PI), y)
        g.stroke()
      }
      g.lineWidth = 16
      g.strokeRect(2, 2, 296, 496)
    })
    inside([1710, 1290, 330, 330], () => {
      for (let i = 0; i < 900; i++) {
        const [r, a] = [Math.sqrt(random()) * 136, random() * 6.3]
        g.save()
        g.translate(165 + Math.cos(a) * r, 165 + Math.sin(a) * r)
        g.rotate(Math.PI / 2 + (random() - 0.5) * 1.6)
        disc(random() < 0.3 ? '#dfe6ee' : `hsl(${125 + random() * 30} 26% ${12 + random() * 13}%)`, 0, 0, 19, 2.4)
        g.restore()
      }
    })
    inside([1710, 1630, 150, 180], () => {
      block('#c9962e', 0, 0, 150, 180)
      block('#f1d27a', 12, 12, 126, 156)
      disc('#e6a92e', 75, 66, 42, 42, 2)
      shape('#2f5d8c', [[75, 100], [20, 120, 22, 168], [128, 168], [130, 120, 75, 100]], 2)
      visage(75, 70, 27, '#6b3718', '#6b3718')
    })
    inside([1870, 1630, 150, 180], () => {
      block('#eceae2', 0, 0, 150, 180)
      letters('РАСПИСАНІЕ', 75, 26, 16, '#7c1f1a')
      for (let i = 0; i < 14; i++) block('#55544f', 14, 40 + i * 9, 60 + random() * 62, 3)
    })
    inside([1400, 1800, 420, 240], () => {
      block('#a9aaa6', 0, 0, 420, 240)
      for (const [x, y, w, h, c] of [[16, 14, 84, 110, '#efece4'], [116, 20, 70, 92, '#e8d98a'], [202, 12, 92, 120, '#efece4'], [310, 24, 90, 74, '#cfe0ea'], [24, 140, 70, 84, '#efece4'], [112, 130, 110, 90, '#f1efe8'], [310, 116, 84, 106, '#efece4']] as const) {
        block(c, x, y, w, h)
        for (let i = 0; i < h / 10 - 2; i++) block('#6b6a66', x + 8, y + 12 + i * 10, (w - 16) * (0.5 + random() * 0.5), 3)
      }
    })
  })

  const panes = [document.createElement('canvas'), document.createElement('canvas')].map((c, night) => {
    c.width = 1024
    c.height = 512
    const g = c.getContext('2d')!
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(i * 256, 0)
      const air = g.createLinearGradient(0, 0, 0, 512)
      const tone = night ? [['#4a2c12', '#e0a050'], ['#6e4218', '#ffc878'], ['#050404', '#0c0806'], ['#5c3a1a', '#f0b468']][i] : [['#28313a', '#3a454f'], ['#303a44', '#46525c'], ['#20282f', '#2e373f'], ['#2c363f', '#3e4a54']][i]
      air.addColorStop(0, tone[0])
      air.addColorStop(0.35, tone[1])
      air.addColorStop(1, tone[0])
      g.fillStyle = air
      g.fillRect(0, 0, 256, 512)
      for (const s of [0, 1]) for (let k = 0; k < 13; k++) {
        const x = s ? 256 - k * 8 : k * 8
        g.fillStyle = night ? `rgba(${i === 2 ? '20,14,10' : '255,214,150'},${0.12 + (k % 3) * 0.1})` : `rgba(222,228,232,${0.28 + (k % 3) * 0.14})`
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x + (s ? -9 : 9), 0)
        g.lineTo(x + (s ? 14 : -14) * (k / 13), 512)
        g.lineTo(x + (s ? 5 : -5), 512)
        g.fill()
      }
      g.restore()
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    t.onUpdate = () => { c.width = c.height = 0 }
    return t
  })

  const kit = {
    plaster: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: paint(1024, 1024, 6, (g) => {
      g.fillStyle = '#f4f4f2'
      g.fillRect(0, 0, 1024, 1024)
      blots(g, 60, '196,204,208', 0.28, 40, 190)
      blots(g, 40, '255,255,255', 0.5, 40, 160)
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = `rgba(${random() < 0.5 ? '110,116,120' : '255,255,255'},${random() * 0.1})`
        g.fillRect(random() * 1024, random() * 1024, 2 + random() * 5, 1 + random() * 3)
      }
    }) }),
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map: paint(1024, 1024, 2.4, (g) => {
      g.fillStyle = '#8d8478'
      g.fillRect(0, 0, 1024, 1024)
      const tones = ['#a56a48', '#8a5f45', '#b58a62', '#9a7b5e', '#7f6552', '#b0705a', '#c09a70', '#8f7c6a']
      for (let row = 0; row < 11; row++) for (let i = 0; i < 9; i++) {
        const [x, y] = [(i + (row % 2) * 0.5 + (random() - 0.5) * 0.3) * 113.8, (row + 0.5 + (random() - 0.5) * 0.2) * 93]
        const [rx, ry, turn] = [44 + random() * 18, 34 + random() * 14, random() * 6]
        const edge = Array.from({ length: 7 }, (_, k) => [Math.cos(turn + k * 0.9) * rx * (0.82 + random() * 0.32), Math.sin(turn + k * 0.9) * ry * (0.82 + random() * 0.32)])
        const tone = tones[Math.floor(random() * 8)]
        const spots = Array.from({ length: 12 }, () => [(random() - 0.5) * rx, (random() - 0.5) * ry, 4 + random() * 18, 2 + random() * 6, random() * 0.25])
        for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
          g.fillStyle = tone
          g.strokeStyle = 'rgba(46,38,32,.7)'
          g.lineWidth = 5
          g.beginPath()
          edge.forEach(([a, b]) => g.lineTo(x + a + dx, y + b + dy))
          g.closePath()
          g.stroke()
          g.fill()
          spots.forEach(([a, b, w, h, alpha], k) => {
            g.fillStyle = `rgba(${k % 2 ? '50,36,28' : '232,206,176'},${alpha})`
            g.fillRect(x + a + dx, y + b + dy, w, h)
          })
        }
      }
    }) }),
    slate: new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(1024, 1024, 7.2, (g) => {
      for (let i = 0; i < 48; i++) {
        const wave = g.createLinearGradient(i * 21.334, 0, (i + 1) * 21.334, 0)
        for (const [k, tone] of [[0, '#4e5052'], [0.3, '#8c8d8b'], [0.6, '#9a9a97'], [1, '#4e5052']] as const) wave.addColorStop(k, tone)
        g.fillStyle = wave
        g.fillRect(i * 21.334, 0, 22, 1024)
      }
      for (let i = 0; i < 5; i++) {
        g.fillStyle = 'rgba(28,29,31,.55)'
        g.fillRect(0, i * 204.8, 1024, 6)
      }
      if (LOOK.bare) return
      blots(g, 150, '205,212,222', 0.95, 60, 170)
      for (let i = 0; i < 48; i++) {
        g.fillStyle = 'rgba(120,130,146,.16)'
        g.fillRect(i * 21.334, 0, 6, 1024)
      }
    }) }),
    boards: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, map: paint(1024, 1024, 1.6, (g) => {
      for (let i = 0; i < 10; i++) {
        const tone = 214 + random() * 40
        g.fillStyle = `rgb(${tone},${tone * 0.96},${tone * 0.92})`
        g.fillRect(i * 102.4, 0, 103, 1024)
        for (let k = 0; k < 90; k++) {
          g.fillStyle = `rgba(${random() < 0.6 ? '40,16,8' : '255,236,210'},${random() * 0.2})`
          g.fillRect(i * 102.4 + random() * 98, random() * 1024, 1 + random() * 3, 60 + random() * 360)
        }
        for (let k = 0; k < 2; k++) {
          g.fillStyle = 'rgba(36,14,8,.5)'
          g.beginPath()
          g.ellipse(i * 102.4 + 20 + random() * 60, random() * 1024, 7, 12, 0, 0, 7)
          g.fill()
        }
        g.fillStyle = 'rgba(18,6,4,.85)'
        g.fillRect(i * 102.4, 0, 6, 1024)
      }
    }) }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55, side: THREE.DoubleSide }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe8b04a, roughness: 0.2, metalness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ map: panes[0], roughness: 0.12, metalness: 0.1, emissiveMap: panes[1], emissive: 0xffffff, emissiveIntensity: 0.05 + (LOOK.lamps ? 0.6 : 0) }),
    mural: new THREE.MeshStandardMaterial({ map: murals, roughness: 0.75, alphaTest: 0.4, side: THREE.DoubleSide }),
    lantern: new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffb45e, emissiveIntensity: LOOK.lamps ? 4 : 0.3 }),
  }
  for (const m of [kit.slate, kit.gold, kit.glass, kit.mural, kit.lantern]) m.defines = { ...m.defines, CLEAN: '' }
  type Kind = keyof typeof kit
  const soups = Object.fromEntries(Object.keys(kit).map((k) => [k, { p: [], n: [], t: [], c: [] }])) as unknown as Record<Kind, Soup>
  const tints = new Map<string, THREE.Color>()

  const poly = (kind: Kind, points: Vec[], color = STONE, uv?: number[][], normals?: Vec[]) => {
    if (!tints.has(color)) tints.set(color, new THREE.Color(color))
    const tint = tints.get(color)!
    const soup = soups[kind]
    const n = [0, 0, 0]
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      n[0] += (a[1] - b[1]) * (a[2] + b[2])
      n[1] += (a[2] - b[2]) * (a[0] + b[0])
      n[2] += (a[0] - b[0]) * (a[1] + b[1])
    })
    const long = Math.hypot(...n)
    if (long < 1e-7) return
    const [nx, ny, nz] = n.map((v) => v / long)
    const flat = Math.hypot(nx, nz)
    for (let i = 1; i + 1 < points.length; i++) for (const k of [0, i, i + 1]) {
      const [x, y, z] = points[k]
      soup.p.push(x, y, z)
      soup.n.push(...(normals?.[k] ?? [nx, ny, nz]))
      if (uv) soup.t.push(...uv[k])
      else if (flat < 0.3) soup.t.push(x, z)
      else soup.t.push((x * nz - z * nx) / flat, Math.abs(ny) > 0.1 ? (y / flat) : y)
      soup.c.push(tint.r, tint.g, tint.b)
    }
  }
  const at = (f: Face, s: number, y: number, o: number): Vec => [f.x + s * Math.cos(f.turn) + o * Math.sin(f.turn), y, f.z - s * Math.sin(f.turn) + o * Math.cos(f.turn)]
  const box = (kind: Kind, color: string, f: Face, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number) => {
    const q = (...list: Vec[]) => poly(kind, list.map((p) => at(f, ...p)), color)
    q([s0, y0, o1], [s1, y0, o1], [s1, y1, o1], [s0, y1, o1])
    q([s1, y0, o0], [s0, y0, o0], [s0, y1, o0], [s1, y1, o0])
    q([s1, y0, o1], [s1, y0, o0], [s1, y1, o0], [s1, y1, o1])
    q([s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0])
    q([s0, y1, o1], [s1, y1, o1], [s1, y1, o0], [s0, y1, o0])
    q([s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1])
  }
  const beam = (kind: Kind, color: string, a: Vec, b: Vec, r: number, sides = 6) => {
    const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const side = new THREE.Vector3(0, Math.abs(way.y) > 0.9 ? 0 : 1, Math.abs(way.y) > 0.9 ? 1 : 0).cross(way).normalize()
    const up = way.clone().cross(side)
    const rim = Array.from({ length: sides }, (_, i) => side.clone().multiplyScalar(Math.cos((i / sides) * 2 * Math.PI)).addScaledVector(up, Math.sin((i / sides) * 2 * Math.PI)))
    const spot = (p: Vec, i: number): Vec => [p[0] + rim[i % sides].x * r, p[1] + rim[i % sides].y * r, p[2] + rim[i % sides].z * r]
    const normal = (i: number) => rim[i % sides].toArray() as Vec
    for (let i = 0; i < sides; i++) poly(kind, [spot(a, i), spot(a, i + 1), spot(b, i + 1), spot(b, i)], color, undefined, [normal(i), normal(i + 1), normal(i + 1), normal(i)])
  }
  const stamp = (f: Face, [x, y, w, h]: Region, s0: number, s1: number, y0: number, y1: number, o: number, cut = [0, 0, 1, 1]) => {
    const u = (k: number) => (x + 1 + k * (w - 2)) / 2048
    const v = (k: number) => 1 - (y + h - 1 - k * (h - 2)) / 2048
    poly('mural', [at(f, s0, y0, o), at(f, s1, y0, o), at(f, s1, y1, o), at(f, s0, y1, o)], STONE, [[u(cut[0]), v(cut[1])], [u(cut[2]), v(cut[1])], [u(cut[2]), v(cut[3])], [u(cut[0]), v(cut[3])]])
  }
  const crown = (h: Hole, s: number) => h.y + h.h + (h.arch ? Math.sqrt(Math.max(0, (h.w / 2) ** 2 - (s - h.s) ** 2)) : 0)
  const wall = (color: string, f: Face, s0: number, s1: number, y0: number, y1: number, holes: Hole[], depth: number) => {
    const cuts = [s0, s1, ...holes.flatMap((h) => Array.from({ length: h.arch ? 15 : 2 }, (_, i) => h.s - (Math.cos((i / (h.arch ? 14 : 1)) * Math.PI) * h.w) / 2))].sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 1e-4)
    const q = (...list: Vec[]) => poly('plaster', list.map((p) => at(f, ...p)), color)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]]
      let [ya, yb] = [y0, y0]
      for (const h of holes.filter((h) => Math.abs((a + b) / 2 - h.s) < h.w / 2).sort((p, r) => p.y - r.y)) {
        const [ta, tb] = [crown(h, a), crown(h, b)]
        q([a, ya, 0], [b, yb, 0], [b, h.y, 0], [a, h.y, 0])
        q([a, h.y, 0], [b, h.y, 0], [b, h.y, -depth], [a, h.y, -depth])
        q([a, ta, -depth], [b, tb, -depth], [b, tb, 0], [a, ta, 0])
        ;[ya, yb] = [ta, tb]
      }
      q([a, ya, 0], [b, yb, 0], [b, y1, 0], [a, y1, 0])
    }
    for (const h of holes) {
      const [l, r, t] = [h.s - h.w / 2, h.s + h.w / 2, h.y + h.h]
      q([l, h.y, 0], [l, h.y, -depth], [l, t, -depth], [l, t, 0])
      q([r, h.y, -depth], [r, h.y, 0], [r, t, 0], [r, t, -depth])
    }
  }
  const ring = (kind: Kind, color: string, path: number[][], profile: number[][]) => {
    const n = path.length
    const way = path.map((a, i) => {
      const b = path[(i + 1) % n]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [(a[1] - b[1]) / long, (b[0] - a[0]) / long]
    })
    const mitre = way.map((q, i) => {
      const p = way[(i + n - 1) % n]
      const k = 1 / (1 + p[0] * q[0] + p[1] * q[1])
      return [(p[0] + q[0]) * k, (p[1] + q[1]) * k]
    })
    const spot = (i: number, [o, y]: number[]): Vec => [path[i % n][0] + mitre[i % n][0] * o, y, path[i % n][1] + mitre[i % n][1] * o]
    for (let i = 0; i < n; i++) for (let k = 0; k + 1 < profile.length; k++) poly(kind, [spot(i, profile[k]), spot(i + 1, profile[k]), spot(i + 1, profile[k + 1]), spot(i, profile[k + 1])], color)
  }
  const lathe = (kind: Kind, color: string, x: number, z: number, profile: number[][], sides: number) => {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / sides) * 2 * Math.PI)
      for (let k = 0; k + 1 < profile.length; k++) {
        const [[r, y], [q, t]] = [profile[k], profile[k + 1]]
        poly(kind, [[x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x + Math.sin(b) * q, t, z + Math.cos(b) * q], [x + Math.sin(a) * q, t, z + Math.cos(a) * q]], color)
      }
    }
  }
  const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ANGLE)
  const solid = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, tilt?: THREE.Quaternion) => {
    const p = stefanPoint((u0 + u1) / 2, (v0 + v1) / 2, BASE + (y0 + y1) / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid((u1 - u0) / 2, (y1 - y0) / 2, (v1 - v0) / 2).setTranslation(p.x, p.y, p.z).setRotation(tilt ? spin.clone().multiply(tilt) : spin))
  }

  const [W, N, S, R, C] = [13.2, -7.9, 7.9, 6.8, 5.3]
  const FOOT = -1.5
  const TOP = 7.3
  const outline = [[-W, S], [-R, S], [-R, C], [R, C], [R, S], [W, S], [W, N], [-W, N]]
  const south: Face = { x: 0, z: C, turn: 0 }
  const west: Face = { x: -W, z: 0, turn: -Math.PI / 2 }
  const east: Face = { x: W, z: 0, turn: Math.PI / 2 }
  const north: Face = { x: 0, z: N, turn: Math.PI }
  const [LOW, HIGH] = [1, 4.95]

  let count = 0
  const windows = (f: Face, list: [number, number, number, number, boolean?][]) => list.map(([s, y, w, h, wide]): Hole => {
    const [l, r, t] = [s - w / 2, s + w / 2, y + h]
    const tile = [0, 1, 3, 1, 2, 0, 3][count++ % 7]
    poly('glass', [at(f, l, y, -0.15), at(f, r, y, -0.15), at(f, r, t, -0.15), at(f, l, t, -0.15)], STONE, [[tile / 4, 0], [(tile + 1) / 4, 0], [(tile + 1) / 4, 1], [tile / 4, 1]])
    for (const [a, b] of [[l, l + 0.07], [r - 0.07, r]]) box('plaster', TRIM, f, a, b, y, t, -0.15, -0.07)
    for (const [a, b] of [[y, y + 0.07], [t - 0.07, t], [y + h * 0.68, y + h * 0.68 + 0.09]]) box('plaster', TRIM, f, l, r, a, b, -0.15, -0.08)
    if (w > 0.9) box('plaster', TRIM, f, s - 0.035, s + 0.035, y, y + h * 0.68, -0.15, -0.08)
    if (!wide) box('plaster', TRIM, f, l - 0.14, r + 0.14, y - 0.11, y, -0.1, 0.13)
    if (y < 3) stamp(f, [1400, 1290, 300, 500], l, r, y, t, 0.02, [0, 0, Math.min(1, w / 1.2), 1])
    return { s, y, w, h }
  })

  wall(BLUE, south, -R, R, -0.02, TOP, [...windows(south, [[-5.75, LOW, 1.15, 2], [-2.9, LOW, 1.15, 2], [2.9, LOW, 1.15, 2], [5.75, LOW, 1.15, 2], ...[-5.5, -2.75, 0, 2.75, 5.5].map((s): [number, number, number, number] => [s, HIGH, 1.1, 1.8])]), { s: 0, y: 0, w: 1.7, h: 2.8 }], 0.2)
  for (const s of [-1, 1]) {
    const front: Face = { x: s * 10, z: S, turn: 0 }
    const triple = (y: number, h: number): [number, number, number, number, boolean][] => [[-1.23, y, 0.68, h, true], [0, y, 1.1, h, true], [1.23, y, 0.68, h, true]]
    wall(BLUE, front, -3.2, 3.2, -0.02, TOP, windows(front, [...triple(LOW, 2), ...triple(HIGH, 1.8)]), 0.2)
    for (const y of [LOW, HIGH]) box('plaster', TRIM, front, -1.95, 1.95, y - 0.13, y, -0.1, 0.16)
    const bend = [[-2.15, 3.5], [-1.05, 3.5], [0, 4], [1.05, 3.5], [2.15, 3.5]]
    for (const [y0, y1, o] of [[0, 0.16, 0.12], [0.16, 0.3, 0.21], [0.3, 0.37, 0.27]]) {
      for (let i = 0; i < 4; i++) {
        const [[a, p], [b, q]] = [bend[i], bend[i + 1]]
        poly('plaster', [at(front, a, p + y0, o), at(front, b, q + y0, o), at(front, b, q + y1, o), at(front, a, p + y1, o)], TRIM)
        poly('plaster', [at(front, a, p + y1, o), at(front, b, q + y1, o), at(front, b, q + y1, 0), at(front, a, p + y1, 0)], TRIM)
        poly('plaster', [at(front, a, p + y0, 0), at(front, b, q + y0, 0), at(front, b, q + y0, o), at(front, a, p + y0, o)], TRIM)
      }
      for (const [k, d] of [[0, -1], [4, 1]]) {
        const [a, p] = bend[k]
        const [n, m] = d < 0 ? [0, o] : [o, 0]
        poly('plaster', [at(front, a, p + y0, n), at(front, a, p + y0, m), at(front, a, p + y1, m), at(front, a, p + y1, n)], TRIM)
      }
    }
    wall(BLUE, { x: s * R, z: (S + C) / 2, turn: (-s * Math.PI) / 2 }, -1.3, 1.3, -0.02, TOP, [], 0.2)
  }
  wall(BLUE, west, N, S, -0.02, TOP, windows(west, [[4.75, LOW, 1.25, 2], [-2.1, LOW, 1.15, 2], [-4.3, LOW, 1.15, 2], [-6.5, LOW, 1.15, 2], [4.75, HIGH, 1.15, 1.8], [-2.1, HIGH, 1.15, 1.8], [-6.5, HIGH, 1.15, 1.8]]), 0.2)
  wall(BLUE, east, -S, -N, -0.02, TOP, windows(east, [-5.6, -1.9, 1.9, 5.6].flatMap((s): [number, number, number, number][] => [[s, LOW, 1.15, 2], [s, HIGH, 1.15, 1.8]])), 0.2)
  wall(BLUE, north, -W, W, -0.02, TOP, windows(north, [-11.2, -8.4, -5.6, -2.8, 0, 2.8, 5.6, 8.4, 11.2].flatMap((s): [number, number, number, number][] => [[s, LOW, 1.15, 2], [s, HIGH, 1.15, 1.8]])), 0.2)
  ring('stone', STONE, outline, [[0.09, FOOT], [0.09, -0.06], [0, 0]])
  ring('plaster', TRIM, outline, [[0, 6.86], [0.06, 6.86], [0.06, 7], [0.14, 7.12], [0.6, 7.16], [0.6, 7.3], [0.68, 7.38], [0.68, 7.54]])
  if (!LOOK.bare) ring('plaster', SNOW, outline, [[0.6, 7.53], [0.71, 7.53], [0.73, 7.62], [0.66, 7.68], [0.5, 7.69]])

  const [E, K, eave] = [0.68, 0.37, 7.54]
  const [half, mid] = [(C - N) / 2 + E, (C + N) / 2]
  const [ridge, inner] = [W + E - half, R - E]
  const wing = (W + E - inner) / 2
  const slate = (points: number[][], along: 0 | 1) => poly('slate', points.map(([u, v, rise]) => [u, eave + rise * K, v]), STONE, points.map((p) => [p[along], p[2] * 1.07]))
  const [front, back, hip] = [C + E, N - E, W + E - wing]
  slate([[-inner, front, 0], [inner, front, 0], [hip, front - wing, wing], [ridge, mid, half], [-ridge, mid, half], [-hip, front - wing, wing]], 0)
  slate([[W + E, back, 0], [-W - E, back, 0], [-ridge, mid, half], [ridge, mid, half]], 0)
  slate([[W + E, S + E, 0], [W + E, back, 0], [ridge, mid, half], [hip, front - wing, wing], [hip, S + E - wing, wing]], 1)
  slate([[-W - E, back, 0], [-W - E, S + E, 0], [-hip, S + E - wing, wing], [-hip, front - wing, wing], [-ridge, mid, half]], 1)
  slate([[inner, S + E, 0], [W + E, S + E, 0], [hip, S + E - wing, wing]], 0)
  slate([[-W - E, S + E, 0], [-inner, S + E, 0], [-hip, S + E - wing, wing]], 0)
  slate([[inner, front, 0], [inner, S + E, 0], [hip, S + E - wing, wing], [hip, front - wing, wing]], 1)
  slate([[-inner, S + E, 0], [-inner, front, 0], [-hip, front - wing, wing], [-hip, S + E - wing, wing]], 1)
  const top = eave + half * K
  for (const [a, b] of [[[-ridge, top, mid], [ridge, top, mid]], ...[-1, 1].flatMap((s) => [[[s * hip, eave + wing * K, front - wing], [s * hip, eave + wing * K, S + E - wing]], [[s * ridge, top, mid], [s * (W + E), eave, back]], [[s * hip, eave + wing * K, front - wing], [s * ridge, top, mid]], ...[inner, W + E].map((x) => [[s * hip, eave + wing * K, S + E - wing], [s * x, eave, S + E]])])] as [Vec, Vec][]) beam('metal', ZINC, a, b, 0.07, 5)

  const attic: Face = { x: 0, z: 3.4, turn: 0 }
  const sill = eave + (front - 3.4) * K
  box('plaster', TRIM, attic, -0.75, 0.75, sill - 0.2, sill + 0.85, -2, 0)
  for (const s of [-0.36, 0.36]) {
    box('boards', '#6b6257', attic, s - 0.29, s + 0.29, sill + 0.1, sill + 0.75, 0, 0.02)
    for (let i = 0; i < 6; i++) box('plaster', TRIM, attic, s - 0.29, s + 0.29, sill + 0.13 + i * 0.105, sill + 0.17 + i * 0.105, 0, 0.06)
  }
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-1, 0] : [0, 1]
    const y = (k: number) => sill + 1.2 - Math.abs(k) * 0.35
    poly('plaster', [at(attic, a, y(a), 0.25), at(attic, b, y(b), 0.25), at(attic, b, y(b), -2.6), at(attic, a, y(a), -2.6)], SNOW)
    poly('plaster', [at(attic, a, y(a) - 0.1, 0.25), at(attic, b, y(b) - 0.1, 0.25), at(attic, b, y(b), 0.25), at(attic, a, y(a), 0.25)], SNOW)
  }
  poly('plaster', [at(attic, -0.9, sill + 0.8, 0), at(attic, 0.9, sill + 0.8, 0), at(attic, 0, sill + 1.12, 0)], TRIM)
  for (const [u, v] of [[-6.4, -0.6], [6.2, -0.9]]) {
    const stack: Face = { x: u, z: v, turn: 0 }
    box('stone', '#d9b8a4', stack, -0.42, 0.42, top - 0.9, top + 0.75, -0.3, 0.3)
    box('plaster', '#b5aca2', stack, -0.5, 0.5, top + 0.75, top + 0.88, -0.38, 0.38)
  }
  beam('metal', DARK, [-4.8, top - 0.1, mid], [-4.8, top + 3.4, mid], 0.025, 4)
  beam('metal', DARK, [4.4, top - 0.1, mid], [4.4, top + 2.6, mid], 0.025, 4)

  for (const [u, v, du, dv] of [[-R + 0.14, C + 0.14, 0.3, 0.42], [R - 0.14, C + 0.14, -0.3, 0.42], [-W - 0.12, S - 0.25, -0.44, 0.3], [W + 0.12, S - 0.25, 0.44, 0.3], [-W - 0.12, N + 0.3, -0.44, 0], [W + 0.12, N + 0.3, 0.44, 0]]) {
    beam('metal', ZINC, [u, -0.55, v], [u, 6.55, v], 0.065, 8)
    beam('metal', ZINC, [u, 6.55, v], [u + du, 7.25, v + dv], 0.065, 8)
    beam('metal', ZINC, [u, -0.55, v], [u - du * 0.2, -0.75, v + 0.22], 0.065, 8)
    lathe('metal', ZINC, u + du, v + dv, [[0.065, 7.2], [0.15, 7.45], [0.15, 7.6]], 8)
  }

  const P: Region = [0, 0, 1000, 1080]
  stamp(south, P, -2.2, -0.85, 0, 4.75, 0.012, [0, 0, 1.35 / 4.4, 1])
  stamp(south, P, 0.85, 2.2, 0, 4.75, 0.012, [1 - 1.35 / 4.4, 0, 1, 1])
  stamp(south, P, -0.85, 0.85, 2.8, 4.75, 0.012, [1.35 / 4.4, 2.8 / 4.75, 1 - 1.35 / 4.4, 1])
  stamp(south, [910, 1090, 480, 805], -0.85, 0.85, 0, 2.8, -0.19)
  stamp(south, [1010, 0, 400, 1000], -5.12, -3.52, 0.93, 4.78, 0.012)
  stamp(south, [1420, 0, 400, 1000], 3.52, 5.12, 0.93, 4.78, 0.012)
  beam('metal', DARK, at(south, 0, 3.6, 0), at(south, 0, 3.57, 0.4), 0.018)
  beam('metal', DARK, at(south, 0, 3.57, 0.4), at(south, 0, 3.4, 0.4), 0.012, 4)
  lathe('metal', DARK, 0, C + 0.4, [[0.13, 3.27], [0.13, 3.29], [0.02, 3.4]], 6)
  lathe('lantern', STONE, 0, C + 0.4, [[0.05, 3.04], [0.09, 3.27]], 6)
  lathe('metal', DARK, 0, C + 0.4, [[0, 2.99], [0.07, 3.04]], 6)

  const steps = (f: Face, s0: number, s1: number, from: number, tread: number, low: number, color: string, riser: string) => {
    const n = Math.max(2, Math.round(-low / 0.17))
    for (let i = 0; i < n; i++) {
      const y = (low * i) / n
      box('stone', riser, f, s0, s1, FOOT, y - 0.05, 0, from + i * tread)
      box('plaster', color, f, s0, s1, y - 0.05, y, 0, from + i * tread + 0.03)
    }
    return n
  }
  const porchLow = floor(0, C + 2.4)
  const flights = steps(south, -1.75, 1.75, 1.05, 0.3, porchLow, '#a79f94', STONE)
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-2.95, -1.75] : [1.75, 2.95]
    box('stone', STONE, south, a, b, FOOT, -0.12, 0, 2.1)
    box('plaster', '#b3aba0', south, a - 0.05, b + 0.05, -0.12, -0.02, 0, 2.16)
    solid(a, b, FOOT, 0, C, C + 2.15)
    const [c, d] = s < 0 ? [-6.7, -3.3] : [3.3, 6.7]
    const lid = [[c, 0.32, 0.02], [c, 0.02, 1.7], [d, 0.02, 1.7], [d, 0.32, 0.02]].map(([k, y, o]) => at(south, k, y, o))
    poly('metal', lid, ZINC)
    poly('plaster', [[c, -0.03, 1.72], [d, -0.03, 1.72], [d, 0.09, 1.72], [c, 0.09, 1.72]].map(([k, y, o]) => at(south, k, y, o)), LOOK.bare ? ZINC : SNOW)
    poly('plaster', [[c, 0.09, 1.72], [d, 0.09, 1.72], [d, 0.4, 0], [c, 0.4, 0]].map(([k, y, o]) => at(south, k, y, o)), LOOK.bare ? ZINC : SNOW)
    box('stone', STONE, south, c, d, FOOT, -0.62, 0, 1.55)
    for (const k of [c + 0.15, (c + d) / 2, d - 0.15]) beam('metal', DARK, at(south, k, -0.7, 1.5), at(south, k, 0.06, 1.5), 0.03)
    solid(c, d, FOOT, 0.2, C, C + 1.65)
  }
  const ramp = (length: number, drop: number, wide: number, u: number, v: number, axis: THREE.Vector3, sign: number) => {
    const pitch = Math.atan(drop / length)
    const long = Math.hypot(length, drop) / 2
    const p = stefanPoint(u, v, BASE - drop / 2 - 0.1)
    world.createCollider(RAPIER.ColliderDesc.cuboid(axis.x ? wide : long, 0.1, axis.x ? long : wide).setTranslation(p.x, p.y, p.z).setRotation(spin.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axis, pitch * sign))))
  }
  solid(-1.75, 1.75, FOOT, 0, C, C + 0.95)
  ramp(flights * 0.3 + 0.1, -porchLow, 1.75, 0, C + 0.95 + flights * 0.15, new THREE.Vector3(1, 0, 0), 1)

  const M = 1.2
  const D = 2.3
  const cube: Face = { x: -W, z: M, turn: -Math.PI / 2 }
  const porch: Face = { x: -W - D, z: M, turn: -Math.PI / 2 }
  const FLAT = 4.2
  wall(BLUE, porch, -2.1, 2.1, -0.02, FLAT, [{ s: 0, y: 0, w: 2, h: 2.15, arch: true }], 0.4)
  stamp(porch, [300, 1090, 600, 945], -1, 1, 0, 3.15, -0.39)
  for (let i = 0; i < 16; i++) {
    const spot = (k: number, r: number): Vec => at(porch, -Math.cos((k / 16) * Math.PI) * r, 2.15 + Math.sin((k / 16) * Math.PI) * r, 0.012)
    poly('plaster', [spot(i, 1), spot(i + 1, 1), spot(i + 1, 1.2), spot(i, 1.2)], '#454a2a')
  }
  for (const s of [-1, 1]) {
    poly('plaster', [at(porch, s * 1.1 - 0.1, 0, 0.012), at(porch, s * 1.1 + 0.1, 0, 0.012), at(porch, s * 1.1 + 0.1, 2.15, 0.012), at(porch, s * 1.1 - 0.1, 2.15, 0.012)], '#454a2a')
    stamp(porch, [0, 1090, 290, 950], s * 1.65 - 0.42, s * 1.65 + 0.42, 0.02, 2.85, 0.014, s < 0 ? [0, 0, 1, 1] : [1, 0, 0, 1])
    const flank: Face = { x: -W - D / 2, z: M + s * 2.1, turn: s > 0 ? 0 : Math.PI }
    wall(BLUE, flank, -D / 2, D / 2, -0.02, FLAT, [{ s: 0, y: 1.9, w: 0.5, h: 0.75, arch: true }], 0.14)
    poly('plaster', [at(flank, -0.25, 1.9, -0.14), at(flank, 0.25, 1.9, -0.14), at(flank, 0.25, 2.95, -0.14), at(flank, -0.25, 2.95, -0.14)], '#93c3d5')
    box('stone', STONE, flank, -D / 2, D / 2, FOOT, -0.02, -0.1, 0.09)
  }
  box('stone', STONE, porch, -2.19, 2.19, FOOT, -0.02, -0.1, 0.09)
  box('plaster', '#a3a09a', cube, -2.1, 2.1, FLAT - 0.06, FLAT, 0, D)
  solid(-W - D, -W, FOOT, FLAT, M - 2.1, M + 2.1)

  const skew = (f: Face, s0: number, s1: number, y0: number, y1: number, o: number, sign: number) => {
    const list = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]
    for (const [q, order] of [[o, [0, 1, 2, 3]], [o - 0.05, [3, 2, 1, 0]]] as const) poly('boards', order.map((k) => at(f, list[k][0], list[k][1], q)), RED, order.map((k) => [(list[k][0] * sign + list[k][1]) * 0.7071, (list[k][1] - list[k][0] * sign) * 0.7071]))
  }
  const [RAIL, BEAM, EAVE, PEAK] = [5.3, 6.35, 6.72, 8.12]
  const lift = (s: number) => PEAK - (Math.abs(s) * (PEAK - EAVE)) / 2.7
  for (const s of [-1, 1]) {
    const flank: Face = { x: -W - D / 2, z: M + s * 2.05, turn: s > 0 ? 0 : Math.PI }
    skew(flank, -D / 2, 0, FLAT, RAIL, 0.05, s)
    skew(flank, 0, D / 2, FLAT, RAIL, 0.05, -s)
    box('boards', RED, flank, -D / 2, D / 2, RAIL - 0.04, RAIL + 0.06, -0.06, 0.08)
    box('boards', RED, flank, -0.06, 0.06, FLAT, RAIL, -0.04, 0.09)
    box('boards', RED, flank, -D / 2, D / 2, BEAM, lift(2.1) - 0.06, -0.02, 0.05)
    for (const o of [D - 0.1, 0.1]) box('boards', RED, { x: -W - o, z: M + s * 2.03, turn: 0 }, -0.1, 0.1, FLAT, BEAM + 0.1, -0.1, 0.1)
    skew(porch, s < 0 ? -2.1 : 0, s < 0 ? 0 : 2.1, FLAT, RAIL, 0, s)
    stamp(porch, s < 0 ? [1400, 1010, 300, 268] : [1710, 1010, 300, 268], s * 1.03 - 0.5, s * 1.03 + 0.5, FLAT + 0.12, FLAT + 1, 0.03)
    const [a, b] = s < 0 ? [-2.7, 0] : [0, 2.7]
    const roof = (o: number, k: number, drop: number) => at(cube, k, lift(k) - drop, o)
    poly('metal', [roof(D + 0.65, a, 0), roof(D + 0.65, b, 0), roof(-1.4, b, 0), roof(-1.4, a, 0)], '#4a4e52')
    poly('boards', [roof(-1.4, a, 0.09), roof(-1.4, b, 0.09), roof(D + 0.65, b, 0.09), roof(D + 0.65, a, 0.09)], '#6e2716')
    poly('boards', [roof(D + 0.65, a, 0.14), roof(D + 0.65, b, 0.14), roof(D + 0.65, b, 0), roof(D + 0.65, a, 0)], '#54201a')
    if (!LOOK.bare) {
      poly('plaster', [roof(D + 0.63, a, -0.14), roof(D + 0.63, b, -0.14), roof(-1.4, b, -0.14), roof(-1.4, a, -0.14)], SNOW)
      poly('plaster', [roof(D + 0.67, a, 0), roof(D + 0.67, b, 0), roof(D + 0.63, b, -0.14), roof(D + 0.63, a, -0.14)], SNOW)
      const side = [roof(-1.4, s * 2.72, 0), roof(D + 0.65, s * 2.72, 0), roof(D + 0.63, s * 2.7, -0.14), roof(-1.4, s * 2.7, -0.14)]
      poly('plaster', s < 0 ? side : side.reverse(), SNOW)
    }
  }
  box('boards', RED, porch, -2.1, 2.1, RAIL - 0.04, RAIL + 0.06, -0.08, 0.06)
  box('boards', RED, porch, -0.07, 0.07, FLAT, RAIL, -0.06, 0.04)
  for (const o of [0, -0.06]) {
    const gable = [[-2.1, BEAM], [2.1, BEAM], [2.1, lift(2.1) - 0.09], [0, PEAK - 0.09], [-2.1, lift(2.1) - 0.09]].map(([s, y]) => at(porch, s, y, o))
    poly('boards', o ? gable.reverse() : gable, RED)
  }
  box('boards', '#5e2114', porch, -2.1, 2.1, BEAM - 0.1, BEAM + 0.02, -0.12, 0.04)
  poly('boards', [at(cube, -2.1, BEAM + 0.04, 0), at(cube, 2.1, BEAM + 0.04, 0), at(cube, 2.1, BEAM + 0.04, D), at(cube, -2.1, BEAM + 0.04, D)], '#3a1810')
  beam('boards', '#5e2114', at(cube, -2, 6.2, 1.2), at(cube, 2, 6.2, 1.2), 0.06)
  for (const [s, r] of [[-1.15, 0.2], [-0.45, 0.26], [0.45, 0.33], [1.25, 0.22]]) {
    const [x, , z] = at(cube, s, 0, 1.2)
    lathe('metal', '#8a6a34', x, z, [[r, 6.1 - r * 1.75], [r * 0.82, 6.1 - r * 1.4], [r * 0.55, 6.1 - r * 0.6], [r * 0.45, 6.1 - r * 0.15], [0, 6.1]], 12)
  }

  const [cx, , cz] = at(cube, 0, 0, 1.25)
  lathe('metal', '#9aa3aa', cx, cz, [[0.27, PEAK - 0.35], [0.27, PEAK + 0.42], [0.33, PEAK + 0.46]], 16)
  lathe('gold', STONE, cx, cz, [[0.3, PEAK + 0.44], [0.45, PEAK + 0.62], [0.51, PEAK + 0.8], [0.47, PEAK + 0.98], [0.3, PEAK + 1.16], [0.16, PEAK + 1.28], [0.09, PEAK + 1.42], [0.06, PEAK + 1.56]], 8)
  lathe('metal', DARK, cx, cz, [[0.04, PEAK + 1.52], [0.11, PEAK + 1.6], [0.04, PEAK + 1.7]], 10)
  const cross: Face = { x: cx, z: cz, turn: -Math.PI / 2 }
  const up = PEAK + 1.68
  box('gold', STONE, cross, -0.055, 0.055, up, up + 1.5, -0.035, 0.035)
  box('gold', STONE, cross, -0.36, 0.36, up + 0.98, up + 1.09, -0.035, 0.035)
  box('gold', STONE, cross, -0.17, 0.17, up + 1.22, up + 1.32, -0.035, 0.035)
  for (const o of [-0.035, 0.035]) {
    const bar = [[-0.22, up + 0.52], [0.22, up + 0.32], [0.22, up + 0.42], [-0.22, up + 0.62]].map(([s, y]) => at(cross, s, y, o))
    poly('gold', o < 0 ? bar.reverse() : bar)
  }

  const deck = floor(-W - D - 2.6, M)
  const rise = -deck / 5
  box('stone', '#c9c0b4', porch, -1.85, 1.85, FOOT, 0, 0, 0.9)
  for (let i = 1; i < 3; i++) box('plaster', '#a79f94', porch, -1.85, 1.85, FOOT, -i * rise, 0, 0.9 + i * 0.32)
  for (let i = 3; i < 5; i++) {
    const [wide, deep, y] = [i === 3 ? 2.35 : 2.75, i === 3 ? 0.55 : 0.95, -i * rise]
    const rim = Array.from({ length: 17 }, (_, k) => [-Math.cos((k / 16) * Math.PI) * wide, 1.5 + Math.sin((k / 16) * Math.PI) ** 0.8 * deep])
    poly('plaster', rim.map(([s, o]) => at(porch, s, y, o)), '#b3aca2')
    for (let k = 0; k < 16; k++) poly('plaster', [at(porch, rim[k][0], FOOT, rim[k][1]), at(porch, rim[k + 1][0], FOOT, rim[k + 1][1]), at(porch, rim[k + 1][0], y, rim[k + 1][1]), at(porch, rim[k][0], y, rim[k][1])], '#8f887e')
  }
  solid(-W - D - 0.85, -W - D, FOOT, 0, M - 1.85, M + 1.85)
  ramp(1.6, -deck, 1.85, -W - D - 0.85 - 0.8, M, new THREE.Vector3(0, 0, 1), 1)
  const arcs = Array.from({ length: 13 }, (_, i) => {
    const s = -2.3 + (i / 12) * 4.6
    return [s, 3.12 + 0.75 * (1 - (s / 2.3) ** 2)]
  })
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-2.3, -1.85] : [1.85, 2.3]
    box('plaster', '#bdb5aa', porch, a, b, FOOT, 0.02, 0, 1.6)
    solid(-W - D - 1.6, -W - D, FOOT, 0.95, s < 0 ? M - 2.3 : M + 1.85, s < 0 ? M - 1.85 : M + 2.3)
    const k = s * 2.1
    beam('metal', DARK, at(porch, k, 0, 1.5), at(porch, k, 3.2, 1.5), 0.045, 6)
    for (const y of [0.16, 0.88]) beam('metal', DARK, at(porch, k, y, 0.05), at(porch, k, y, 1.5), 0.02, 4)
    for (let i = 1; i < 10; i++) beam('metal', DARK, at(porch, k, 0.02, i * 0.15), at(porch, k, 0.88, i * 0.15), 0.011, 4)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 8; j++) {
      const ringed = (e: number) => at(porch, k, 0.52 + Math.sin((e / 8) * 2 * Math.PI) * 0.14, 0.38 + i * 0.4 + Math.cos((e / 8) * 2 * Math.PI) * 0.14)
      beam('metal', DARK, ringed(j), ringed(j + 1), 0.01, 3)
    }
    beam('metal', DARK, at(porch, k, 2.7, 0.02), at(porch, k, 3.12, 0.6), 0.02, 4)
  }
  for (let i = 0; i < 12; i++) {
    const [[a, p], [b, q]] = [arcs[i], arcs[i + 1]]
    poly('metal', [at(porch, a, p, 1.85), at(porch, b, q, 1.85), at(porch, b, q, 0), at(porch, a, p, 0)], DARK)
    if (!LOOK.bare) poly('plaster', [at(porch, a, p + 0.09, 1.83), at(porch, b, q + 0.09, 1.83), at(porch, b, q + 0.12, 0), at(porch, a, p + 0.12, 0)], SNOW)
    if (!LOOK.bare) poly('plaster', [at(porch, a, p, 1.86), at(porch, b, q, 1.86), at(porch, b, q + 0.09, 1.83), at(porch, a, p + 0.09, 1.83)], SNOW)
    for (const o of [0.05, 1.5, 1.84]) beam('metal', DARK, at(porch, a, p - 0.03, o), at(porch, b, q - 0.03, o), 0.022, 4)
    if (i > 0 && i < 11) beam('metal', DARK, at(porch, a, p - 0.03, 1.5), at(porch, b, 3.14, 1.5), 0.012, 3)
  }
  beam('metal', DARK, at(porch, -2.1, 3.14, 1.5), at(porch, 2.1, 3.14, 1.5), 0.02, 4)
  const [lx, , lz] = at(porch, 0, 0, 1)
  lathe('lantern', STONE, lx, lz, [[0.07, 3.36], [0.13, 3.44], [0.13, 3.52], [0.04, 3.58]], 8)

  const local = (x: number, z: number) => {
    const [dx, dz] = [x - ORIGIN[0], z - ORIGIN[1]]
    return [dx * Math.cos(ANGLE) + dz * Math.sin(ANGLE), dz * Math.cos(ANGLE) - dx * Math.sin(ANGLE)]
  }
  const well = local(507, 104.6)
  const soil = floor(well[0], well[1])
  const spring: Face = { x: well[0], z: well[1] + 1.35, turn: 0 }
  for (const [turn, half] of [[0, 1.5], [Math.PI / 2, 1.5], [Math.PI, 1.5], [-Math.PI / 2, 1.5]]) {
    const side: Face = { x: well[0], z: well[1], turn }
    for (let i = 0; i < 9; i++) box('plaster', i % 2 ? '#74301d' : '#843a25', side, -half - 0.07, half + 0.07, soil - 0.2 + i * 0.235, soil + 0.02 + i * 0.235, half - 0.24, half - (i % 2) * 0.012)
  }
  for (const [r0, y0, r1, y1] of [[2.15, 1.72, 1.72, 2.12], [1.72, 2.12, 0.07, 5]]) for (let i = 0; i < 4; i++) {
    const side: Face = { x: well[0], z: well[1], turn: (i * Math.PI) / 2 }
    poly('metal', [at(side, -r0, soil + y0, r0), at(side, r0, soil + y0, r0), at(side, r1, soil + y1, r1), at(side, -r1, soil + y1, r1)], '#87909a')
    for (const k of [-0.36, 0.36]) beam('metal', '#7d858c', at(side, k * r0, soil + y0, r0), at(side, k * r1, soil + y1, r1), 0.016, 4)
    beam('metal', '#7d858c', at(side, r0, soil + y0, r0), at(side, r1, soil + y1, r1), 0.03, 4)
  }
  poly('boards', [[-2.12, -2.12], [2.12, -2.12], [2.12, 2.12], [-2.12, 2.12]].map(([a, b]): Vec => [well[0] + a, soil + 1.74, well[1] + b]), '#7a5a40')
  const mast: Face = { x: well[0], z: well[1], turn: 0 }
  box('boards', '#a98a62', mast, -0.06, 0.06, soil + 4.8, soil + 7.5, -0.06, 0.06)
  box('boards', '#a98a62', mast, -0.8, 0.8, soil + 6.65, soil + 6.78, -0.05, 0.07)
  box('boards', '#a98a62', mast, -0.45, 0.45, soil + 7.1, soil + 7.22, -0.05, 0.07)
  beam('boards', '#a98a62', at(mast, -0.48, soil + 6.05, 0.02), at(mast, 0.48, soil + 5.7, 0.02), 0.07, 4)
  const sheet = 0.16
  box('metal', '#87909a', spring, -1.45, 1.45, soil - 0.1, soil + 0.95, sheet, sheet + 0.02)
  box('stone', '#a87a5a', spring, -0.55, 0.55, soil - 0.1, soil + 0.42, sheet + 0.02, sheet + 0.6)
  box('plaster', '#c3dbe6', spring, -0.47, 0.47, soil + 0.42, soil + 0.44, sheet + 0.06, sheet + 0.52)
  beam('metal', '#6a5a48', at(spring, 0, soil + 1.02, sheet), at(spring, 0, soil + 0.98, sheet + 0.32), 0.028)
  beam('plaster', '#c3dbe6', at(spring, 0, soil + 0.96, sheet + 0.31), at(spring, 0, soil + 0.43, sheet + 0.33), 0.022, 5)
  for (const s of [-0.42, 0.42]) stamp(spring, [1710, 1630, 150, 180], s - 0.13, s + 0.13, soil + 1.4, soil + 1.7, sheet + 0.01)
  for (const s of [-0.95, 0.85]) stamp(spring, [1870, 1630, 150, 180], s - 0.17, s + 0.17, soil + 1.02, soil + 1.42, sheet + 0.01)
  box('metal', DARK, spring, -0.22, 0.22, soil + 1.38, soil + 1.68, sheet - 0.01, sheet + 0.01)
  solid(well[0] - 1.6, well[0] + 1.6, soil - 0.5, soil + 4, well[1] - 1.6, well[1] + 1.6)
  solid(well[0] - 0.6, well[0] + 0.6, soil - 0.5, soil + 0.45, well[1] + 1.5, well[1] + 2.15)
  box('plaster', '#aaa59b', { x: well[0] - 2.75, z: well[1] + 1.2, turn: 0 }, -0.85, 0.85, soil + 0.36, soil + 0.46, -0.22, 0.22)
  for (const s of [-0.6, 0.6]) box('stone', '#c9c0b4', { x: well[0] - 2.75, z: well[1] + 1.2, turn: 0 }, s - 0.15, s + 0.15, soil - 0.2, soil + 0.36, -0.2, 0.2)
  solid(well[0] - 3.6, well[0] - 1.9, soil - 0.3, soil + 0.46, well[1] + 0.98, well[1] + 1.42)

  const [left, right] = [local(476.5, 124.45), local(481.35, 123.94)]
  for (const [s, [u, v]] of [[-1, left], [1, right]] as const) {
    const y = floor(u, v)
    box('metal', DARK, { x: u, z: v, turn: 0 }, -0.07, 0.07, y - 0.4, y + 2.15, -0.07, 0.07)
    const leaf: Face = { x: u, z: v, turn: Math.PI / 2 - s * 0.14 }
    for (const h of [0.2, 1, 1.9]) beam('metal', DARK, at(leaf, 0, y + h, 0), at(leaf, 2.3, y + h, 0), 0.024, 4)
    for (let k = 0; k <= 16; k++) beam('metal', DARK, at(leaf, k * 0.144, y + 0.14, 0), at(leaf, k * 0.144, y + 1.98, 0), k % 16 ? 0.011 : 0.03, 4)
    solid(u - 0.18, u + 0.18, y - 0.3, y + 1.9, v - 2.3, v)
  }
  const [bu, bv] = local(493, 123.4)
  const board: Face = { x: bu, z: bv, turn: 0 }
  const low = floor(bu, bv)
  for (const s of [-0.85, 0.85]) box('boards', '#3f86b0', board, s - 0.05, s + 0.05, low - 0.3, low + 2.1, -0.05, 0.05)
  box('boards', '#8a7a66', board, -0.8, 0.8, low + 0.75, low + 1.85, -0.03, 0.02)
  stamp(board, [1400, 1800, 420, 240], -0.76, 0.76, low + 0.8, low + 1.8, 0.03)
  box('boards', '#3f86b0', board, -1.1, 1.1, low + 2.08, low + 2.16, -0.35, 0.4)
  solid(bu - 0.9, bu + 0.9, low - 0.3, low + 2.1, bv - 0.1, bv + 0.1)

  const spruce = (u: number, v: number, tall: number, wide: number, festive = false) => {
    const y = floor(u, v)
    const cards = Math.round(30 + tall * 12)
    beam('boards', '#4a382c', [u, y - 0.2, v], [u, y + tall * 0.6, v], 0.02 + tall * 0.012, 6)
    const [N0, N1, V0, V1] = [1712 / 2048, 2038 / 2048, 1 - 1618 / 2048, 1 - 1292 / 2048]
    for (let i = 0; i < cards; i++) {
      const k = i / cards
      const r = (1 - k) * wide * (0.45 + random() * 0.4)
      const size = (0.12 + (1 - k) * 0.52) * wide * 0.95
      const a = i * 2.4
      const [ox, oz] = [Math.cos(a), Math.sin(a)]
      const [px, py, pz] = [u + ox * r, y + tall * 0.05 + k * tall * 0.93, v + oz * r]
      const [out, sink] = [size * 0.85, size * (0.3 + random() * 0.25)]
      const points: Vec[] = [[px - oz * size - ox * out, py + sink, pz + ox * size - oz * out], [px - oz * size + ox * out, py - sink, pz + ox * size + oz * out], [px + oz * size + ox * out, py - sink, pz - ox * size + oz * out], [px + oz * size - ox * out, py + sink, pz - ox * size - oz * out]]
      poly('mural', points, STONE, [[N0, V1], [N0, V0], [N1, V0], [N1, V1]], points.map(([x, , z]) => new THREE.Vector3((x - u) / wide, 0.7, (z - v) / wide).normalize().toArray() as Vec))
    }
    const p = stefanPoint(u, v, BASE + y + tall * 0.25)
    if (tall > 2) world.createCollider(RAPIER.ColliderDesc.cylinder(tall * 0.25 + 0.2, wide * 0.3).setTranslation(p.x, p.y, p.z))
    if (!festive) return
    const spot = (k: number, a: number): Vec => [u + Math.cos(a) * (1 - k) * wide * 0.98, y + tall * (0.08 + k * 0.9), v + Math.sin(a) * (1 - k) * wide * 0.98]
    for (let i = 0; i < 90; i++) {
      const [a, b] = [i, i + 1].map((n) => spot(n / 95, n * 0.36))
      a[1] += Math.sin(i * 1.4) * 0.07
      b[1] += Math.sin((i + 1) * 1.4) * 0.07
      beam('metal', '#d9b64a', a, b, 0.045, 4)
    }
    const tones = ['#c22a2a', '#2f62b8', '#3f9a4a', '#c23a8e', '#e0b23a', '#c9d3dc']
    for (let i = 0; i < 70; i++) {
      const [x, h, z] = spot(random() * 0.92, random() * 6.3)
      const r = 0.06 + random() * 0.05
      if (i % 2) lathe('metal', tones[i % 6], x, z, [[0, h - r], [r * 0.8, h - r * 0.6], [r, h], [r * 0.8, h + r * 0.6], [0, h + r]], 6)
      else lathe('lantern', STONE, x, z, [[0, h - 0.035], [0.035, h], [0, h + 0.035]], 4)
    }
  }
  spruce(-19.2, 7.6, 7.6, 1.75, true)
  spruce(-3.9, 10.2, 3.4, 1)
  spruce(5.6, 10.6, 3, 0.95)
  spruce(-14.6, -3.6, 1.8, 0.65)
  for (const [u, v, tall] of [[-12.6, 9.2, 1.5], [-11.2, 9.3, 1.9], [-9.7, 9.1, 1.4], [-8.4, 9.4, 1.7], [8.2, 9.2, 1.4], [11.6, 9.3, 1.6]]) spruce(u, v, tall, 0.36)
  for (const s of [-1, 1]) spruce(s * 2.42, C + 0.42, 2.9, 0.34)

  solid(-W, W, FOOT, TOP + 0.3, N, C)
  for (const s of [-1, 1]) solid(s < 0 ? -W : R, s < 0 ? -R : W, FOOT, TOP + 0.3, C, S)

  for (const [kind, soup] of Object.entries(soups) as [Kind, Soup][]) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(soup.p, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(soup.n, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(soup.t, 2))
    if (kit[kind].vertexColors) geometry.setAttribute('color', new THREE.Float32BufferAttribute(soup.c, 3))
    const mesh = new THREE.Mesh(geometry, kit[kind])
    mesh.castShadow = !['glass', 'lantern', 'gold'].includes(kind)
    mesh.receiveShadow = true
    mesh.name = `stefan-${kind}`
    root.add(mesh)
  }
  for (const [u, v, y, power, reach] of [[0, 9.5, 3.4, 70, 17], [-18, 1.2, 3.4, 70, 16], [-10, 12.5, 4.5, 45, 15], [10, 12.5, 4.5, 45, 15], [well[0], well[1] + 3.4, 3, 32, 11], [0, 21, 3.4, 34, 13]]) lamps.push({ at: stefanPoint(u, v, BASE + y), power, reach, tone: [1, 0.78, 0.52] })
}
