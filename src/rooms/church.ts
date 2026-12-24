import * as THREE from 'three'
import { say } from '../actions'
import { churchPoint } from '../church'
import { Kit, note, picture, print, rng, Sheet, soil, tone, type Ink, type Rect, type XYZ } from './kit'
import { Mirror } from './light'
import type { Plan } from './plan'
import { act, chat, Flames, night, person, plaster, wood } from './stuff'

const porch = churchPoint(3.3, 0)
const TOP = 7.6
const DRUM = 9.7
const R = 2.7

export const church = (origin: THREE.Vector3): Plan => ({
  key: 'church',
  room: { name: 'храм', door: [porch.x, porch.z], face: Math.atan2(-Math.cos(0.0968), -Math.sin(0.0968)), yaw: 0, step: -0.16 },
  origin,
  entry: [0, 0, 1.5],
  low: [-6.4, -0.2, -0.4],
  high: [6.4, 13, 16.4],
  cell: 0.55,
  voxel: 0.12,
  bright: 2.4,
  zones: [{ low: [-6, 0, 0], high: [6, TOP, 14], eye: [0, 2.4, 7.5] }],
  build,
})

function saint(g: Ink, w: number, h: number, seed: number, kind: 'full' | 'bust' | 'mother' | 'angel') {
  const roll = rng(seed * 97 + 13)
  const gold = g.createLinearGradient(0, 0, w, h)
  for (const [k, c] of [[0, '#d8a640'], [0.35, '#f0cc72'], [0.6, '#c08a2c'], [1, '#8a5c1a']] as [number, string][]) gold.addColorStop(k, c)
  g.fillStyle = gold
  g.fillRect(0, 0, w, h)
  const u = kind === 'full' || kind === 'angel' ? h / 7.4 : h / 3.3
  const [cx, cy] = [w / 2, kind === 'full' || kind === 'angel' ? h * 0.2 : h * 0.36]
  const robe = ['#5a1a1c', '#1f3a5a', '#2c4a30', '#6a3a18', '#3a2048', '#7a5a20'][Math.floor(roll() * 6)]
  const cloak = kind === 'mother' ? '#4a1424' : ['#23405a', '#6a1f1c', '#3a5236', '#8a6430', '#2a2438'][Math.floor(roll() * 5)]
  if (kind === 'full' || kind === 'angel') {
    g.fillStyle = '#4a5a2c'
    g.fillRect(0, h * 0.88, w, h * 0.12)
  }
  if (kind === 'angel') for (const s of [-1, 1]) {
    g.fillStyle = '#8a4a1e'
    g.beginPath()
    g.moveTo(cx + s * u * 0.5, cy + u * 1.1)
    g.bezierCurveTo(cx + s * u * 2.3, cy + u * 0.2, cx + s * u * 1.9, cy + u * 3, cx + s * u * 1.0, cy + u * 4.6)
    g.fill()
    g.strokeStyle = '#e8c060'
    g.lineWidth = 1.2
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(cx + s * u * 0.6, cy + u * (1.3 + k * 0.35)); g.lineTo(cx + s * u * 1.7, cy + u * (1.6 + k * 0.42)); g.stroke() }
  }
  g.strokeStyle = '#8a1f14'
  g.lineWidth = Math.max(1, u * 0.05)
  g.fillStyle = '#f2cf6e'
  g.beginPath()
  g.arc(cx, cy, u * 0.92, 0, 7)
  g.fill()
  g.stroke()
  const low = kind === 'full' || kind === 'angel' ? h * 0.92 : h * 1.1
  const half = kind === 'full' || kind === 'angel' ? u * 1.15 : u * 1.75
  const body = (c: string, s: number, lean: number) => {
    g.fillStyle = c
    g.beginPath()
    g.moveTo(cx - u * 0.35, cy + u * 0.55)
    g.bezierCurveTo(cx - half * s, cy + u * 0.9, cx - half * s, cy + u * 2, cx - half * s * 0.92, low)
    g.lineTo(cx + half * s * 0.92 + lean, low)
    g.bezierCurveTo(cx + half * s, cy + u * 2, cx + half * s, cy + u * 0.9, cx + u * 0.35, cy + u * 0.55)
    g.fill()
  }
  body(cloak, 1, 0)
  g.save()
  g.beginPath()
  g.moveTo(cx - u * 0.3, cy + u * 0.5)
  g.lineTo(cx + u * 0.75, cy + u * 0.8)
  g.lineTo(cx + u * 0.35, low)
  g.lineTo(cx - u * 0.7, low)
  g.clip()
  body(robe, 1, 0)
  g.restore()
  g.lineWidth = Math.max(0.7, u * 0.04)
  for (let k = 0; k < 9; k++) {
    g.strokeStyle = k % 2 ? 'rgba(255,224,150,.55)' : 'rgba(10,4,2,.5)'
    const x = cx + (k / 8 - 0.5) * half * 1.5
    g.beginPath()
    g.moveTo(cx + (x - cx) * 0.45, cy + u * (1 + roll() * 0.4))
    g.bezierCurveTo(x, cy + u * 1.8, x + (roll() - 0.5) * u, cy + u * 3, x + (roll() - 0.5) * u * 0.5, low)
    g.stroke()
  }
  const head = (x: number, y: number, r: number, hair: string, beard: number, veil?: string) => {
    if (veil) {
      g.fillStyle = veil
      g.beginPath()
      g.ellipse(x, y + r * 0.2, r * 1.12, r * 1.45, 0, 0, 7)
      g.fill()
      g.strokeStyle = '#e8c060'
      g.lineWidth = r * 0.08
      g.stroke()
    } else {
      g.fillStyle = hair
      g.beginPath()
      g.ellipse(x, y - r * 0.05, r * 0.86, r * 1.1, 0, 0, 7)
      g.fill()
    }
    const skin = g.createRadialGradient(x, y - r * 0.1, r * 0.1, x, y, r)
    skin.addColorStop(0, '#d89a5c')
    skin.addColorStop(1, '#7a4620')
    g.fillStyle = skin
    g.beginPath()
    g.ellipse(x, y + r * 0.06, r * 0.6, r * 0.86, 0, 0, 7)
    g.fill()
    if (beard) {
      g.fillStyle = hair
      g.beginPath()
      g.moveTo(x - r * 0.56, y + r * 0.25)
      g.quadraticCurveTo(x, y + r * 0.62, x + r * 0.56, y + r * 0.25)
      g.quadraticCurveTo(x + r * 0.5, y + r * (0.9 + beard * 0.4), x, y + r * (1 + beard * 0.6))
      g.quadraticCurveTo(x - r * 0.5, y + r * (0.9 + beard * 0.4), x - r * 0.56, y + r * 0.25)
      g.fill()
    }
    g.strokeStyle = '#2a1206'
    g.lineWidth = Math.max(0.7, r * 0.08)
    for (const s of [-1, 1]) {
      g.beginPath()
      g.arc(x + s * r * 0.25, y + r * 0.05, r * 0.19, 3.5, 5.9)
      g.stroke()
      g.fillStyle = '#1c0c04'
      g.beginPath()
      g.arc(x + s * r * 0.25, y - r * 0.03, r * 0.075, 0, 7)
      g.fill()
    }
    g.beginPath()
    g.moveTo(x, y - r * 0.1)
    g.lineTo(x - r * 0.04, y + r * 0.3)
    g.lineTo(x + r * 0.09, y + r * 0.32)
    g.stroke()
    g.strokeStyle = '#7a2414'
    g.beginPath()
    g.moveTo(x - r * 0.13, y + r * 0.48)
    g.lineTo(x + r * 0.13, y + r * 0.48)
    g.stroke()
  }
  if (kind === 'mother') {
    head(cx, cy, u * 0.62, '#2a1408', 0, '#4a1424')
    g.fillStyle = '#f2cf6e'
    g.beginPath()
    g.arc(cx + u * 0.62, cy + u * 0.95, u * 0.5, 0, 7)
    g.fill()
    g.stroke()
    g.fillStyle = '#c8862c'
    g.beginPath()
    g.ellipse(cx + u * 0.5, cy + u * 1.7, u * 0.5, u * 0.7, 0.2, 0, 7)
    g.fill()
    head(cx + u * 0.62, cy + u * 0.95, u * 0.36, '#5a3010', 0)
  } else {
    head(cx, cy, u * 0.62, ['#3a1c0a', '#8a8074', '#5a3214', '#2a1408'][Math.floor(roll() * 4)], kind === 'angel' ? 0 : roll())
    g.fillStyle = '#b8742e'
    g.beginPath()
    g.ellipse(cx - u * 0.28, cy + u * 1.75, u * 0.17, u * 0.26, 0.3, 0, 7)
    g.fill()
    g.fillStyle = '#7a1a14'
    g.fillRect(cx + u * 0.08, cy + u * 1.6, u * 0.62, u * 0.8)
    g.strokeStyle = '#f0cc72'
    g.lineWidth = u * 0.07
    g.strokeRect(cx + u * 0.08, cy + u * 1.6, u * 0.62, u * 0.8)
    g.beginPath()
    g.moveTo(cx + u * 0.39, cy + u * 1.72)
    g.lineTo(cx + u * 0.39, cy + u * 2.28)
    g.moveTo(cx + u * 0.22, cy + u * 1.92)
    g.lineTo(cx + u * 0.56, cy + u * 1.92)
    g.stroke()
  }
  soil(g, w, h, '40,18,4', 0.35, 0.8, 0, 0.35)
  g.strokeStyle = '#7a1a14'
  g.lineWidth = w * 0.03
  g.strokeRect(w * 0.015, h * 0.012, w * 0.97, h * 0.976)
}

function build(kit: Kit) {
  const paint = kit.paint(0.5)
  const matte = kit.paint(0.92)
  const gold = kit.paint(0.3, 0.92)
  const brass = kit.paint(0.2, 0.92)
  const wax = kit.paint(0.45)
  const G = 0xd89a34
  const Z = 12.9
  const both = { side: THREE.DoubleSide } as const
  const oak = kit.cloth(wood('#7a4a26', '#2c1206'), 1.2, 0.4)
  const wall = kit.cloth(plaster('#e6d3a6', 0.2), 3, 0.92, both)
  const blue = kit.cloth(picture(512, 512, (g, w, h) => {
    g.fillStyle = '#2f5a8c'
    g.fillRect(0, 0, w, h)
    soil(g, w, h, '14,30,64', 0.6, 2, -0.05, 0.4)
    soil(g, w, h, '150,190,220', 0.25, 1, 0, 0.4)
    g.fillStyle = '#e8c060'
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const [cx, cy] = [x * 64 + (y % 2) * 32 + 16, y * 64 + 32]
      g.beginPath()
      for (let k = 0; k < 16; k++) g.lineTo(cx + Math.sin(k * 0.3927) * (k % 2 ? 3 : 9), cy + Math.cos(k * 0.3927) * (k % 2 ? 3 : 9))
      g.fill()
    }
  }), 2.2, 0.9, both)
  const floor = kit.cloth(picture(1024, 1024, (g, w, h) => {
    const roll = rng(17)
    g.fillStyle = '#4a4038'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const t = 0.85 + roll() * 0.3
      const c = (x + y) % 2 ? [186, 164, 132] : [112, 58, 42]
      g.fillStyle = `rgb(${c.map((k) => k * t)})`
      g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124)
    }
    soil(g, w, h, '40,24,14', 0.45, 3)
    soil(g, w, h, '255,240,210', 0.14, 1)
  }), 3.4, 0.24)
  floor.userData.mirror = new Mirror(floor, kit.origin.clone(), new THREE.Vector3(0, 1, 0), 0.4, 0, 12)

  kit.slab(floor, [-6, 6], [-0.2, 0], [0, 16])
  const yard = kit.screen(night(false), 0.8, 0.3)
  for (const s of [-1, 1]) {
    const holes = [2.2, 4.6, 7.9, 11.1]
    const shape = new THREE.Shape().moveTo(0, 0).lineTo(16, 0).lineTo(16, 7.1).lineTo(0, 7.1).lineTo(0, 0)
    for (const z of holes) {
      const hole = new THREE.Path().moveTo(z - 0.45, 1.7).lineTo(z + 0.45, 1.7).lineTo(z + 0.45, 3.5).absarc(z, 3.5, 0.45, 0, Math.PI, false).lineTo(z - 0.45, 1.7)
      shape.holes.push(hole)
    }
    kit.add(wall, new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false, curveSegments: 10 }).rotateY(-Math.PI / 2), [s > 0 ? 6.4 : -6, 0, 0], { tile: [0.33, 0.33] })
    kit.solid([s * 6.2, 0, 8], [0.4, 5.6, 16])
    for (const z of holes) kit.at(s * 6.3, 0, z, (-s * Math.PI) / 2, () => {
      const u = ((z * 0.19 + (s > 0 ? 0.27 : 0)) % 0.5)
      kit.panel(yard, [0, 2.9, -0.5], 3.4, 3.4, { uv: [u, 0, u + 0.5, 1] })
      for (const x of [-0.45, 0, 0.45]) kit.box(paint, [x, 1.7, 0], [0.04, 2.2, 0.05], { c: 0x4a3422 })
      for (let k = 0; k < 5; k++) kit.box(paint, [0, 1.7 + k * 0.45, 0], [0.9, 0.035, 0.05], { c: 0x4a3422 })
      kit.box(matte, [0, 1.6, 0.2], [1.05, 0.08, 0.36], { c: 0xe0d0b0, b: 0.01 })
      for (const x of [-0.56, 0.56]) kit.box(gold, [x, 1.68, 0.32], [0.06, 1.85, 0.03], { c: G, b: 0.01 })
      kit.add(gold, new THREE.TorusGeometry(0.56, 0.03, 6, 18, Math.PI), [0, 3.5, 0.32], { c: G })
    })
    kit.box(oak, [s * 5.94, 0, 8], [0.1, 1.05, 16], { b: 0.01 })
    kit.box(oak, [s * 5.92, 1.05, 8], [0.16, 0.06, 16], { b: 0.012 })
    kit.box(gold, [s * 5.95, 4.05 - 0.2, 8], [0.08, 0.06, 13], { c: G })
    kit.box(blue, [s * 4.65, 7, 6.6], [2.75, 0.1, 13.2])
    kit.box(wall, [s * 4.42, 4.2, Z + 0.12], [3.2, 2.9, 0.12])
    for (const z of [0.1, 3.05, 6.35, 9.45, 12.55]) kit.box(wall, [s * 4.65, 6.72, z], [2.75, 0.28, 0.4], { b: 0.04 })
    for (const x of [3.38, 5.92]) kit.box(gold, [s * x, 6.86, 6.6], [0.14, 0.12, 13], { c: G, b: 0.03 })
  }
  kit.slab(wall, [-6, 6], [0, 8], [-0.4, 0])
  kit.slab(matte, [-6.4, 6.4], [0, 13], [16, 16.4], { c: 0x1a100a })
  const arch = (from: number, to: number, openings: [number, number, number][], low: number, high: number, deep: number) => {
    const shape = new THREE.Shape().moveTo(from, high).lineTo(from, low)
    for (const [c, r, spring] of openings) {
      shape.lineTo(c - r, low)
      shape.lineTo(c - r, spring)
      shape.absarc(c, spring, r, Math.PI, 0, true)
      shape.lineTo(c + r, low)
    }
    shape.lineTo(to, low).lineTo(to, high)
    return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: 20 })
  }
  for (const s of [-1, 1]) {
    kit.add(wall, arch(0, 13.4, [[1.55, 1.2, 3.6], [4.55, 1.2, 3.6], [9.5, 2.55, 4.4]], 3.2, TOP, 0.5).rotateY(-Math.PI / 2), [s > 0 ? 3.3 : -2.8, 0, 0], { tile: [0.33, 0.33] })
    for (const z of [3.05, 6.35, 12.55]) {
      const w = z === 3.05 ? 0.55 : 0.75
      kit.box(wall, [s * 3.05, 0, z], [0.56, 3.5, w], { solid: true })
      kit.box(oak, [s * 3.05, 0, z], [0.64, 1.05, w + 0.08], { b: 0.02 })
      kit.box(gold, [s * 3.05, 3.26, z], [0.68, 0.16, w + 0.12], { c: G, b: 0.03 })
      kit.box(gold, [s * 3.05, 1.05, z], [0.68, 0.06, w + 0.12], { c: G, b: 0.015 })
    }
  }
  kit.add(blue, new THREE.CylinderGeometry(2.8, 2.8, 6.4, 30, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), [0, TOP - 2.8, 3.2], { tile: [4, 3] })
  for (const z of [6.1, 12.3]) kit.add(wall, arch(-2.8, 2.8, [[0, 2.55, 4.55]], 4.5, TOP, 0.5), [0, 0, z], { tile: [0.33, 0.33] })
  for (const z of [6.08, 12.28, 12.82]) kit.add(gold, new THREE.TorusGeometry(2.58, 0.05, 6, 40, Math.PI), [0, 4.55, z], { c: G })
  const plate = new THREE.Shape().moveTo(-2.8, -3.1).lineTo(2.8, -3.1).lineTo(2.8, 3.1).lineTo(-2.8, 3.1).lineTo(-2.8, -3.1)
  plate.holes.push(new THREE.Path().absarc(0, 0, R, 0, Math.PI * 2, true))
  kit.add(wall, new THREE.ShapeGeometry(plate, 48).rotateX(Math.PI / 2), [0, TOP, 9.45], { tile: [0.33, 0.33] })
  const heaven = kit.art(picture(2048, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#f0d080')
    sky.addColorStop(0.16, '#5a86b0')
    sky.addColorStop(0.6, '#24487c')
    sky.addColorStop(1, '#1a3360')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    const roll = rng(8)
    for (let k = 0; k < 260; k++) {
      const [x, y, r] = [roll() * w, 100 + roll() * 200, 2 + roll() * 4]
      g.fillStyle = '#f0cc72'
      g.beginPath()
      for (let i = 0; i < 16; i++) g.lineTo(x + Math.sin(i * 0.3927) * (i % 2 ? r * 0.35 : r * 1.6), y + Math.cos(i * 0.3927) * (i % 2 ? r * 0.35 : r))
      g.fill()
    }
    for (let k = 0; k < 8; k++) {
      g.save()
      g.translate(k * 256 + 44, 236)
      g.beginPath()
      g.moveTo(0, 262)
      g.lineTo(0, 80)
      g.bezierCurveTo(0, 0, 168, 0, 168, 80)
      g.lineTo(168, 262)
      g.clip()
      saint(g, 168, 262, k + 40, 'angel')
      g.restore()
    }
    g.fillStyle = '#d8a640'
    g.fillRect(0, h - 14, w, 14)
    soil(g, w, h, '20,20,30', 0.25, 3)
  }), { roughness: 0.92, side: THREE.DoubleSide })
  kit.add(heaven, new THREE.SphereGeometry(R, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), [0, DRUM, 9.45])
  const drumWall = new THREE.CylinderGeometry(R, R, DRUM - TOP, 48, 1, true)
  kit.add(wall, drumWall, [0, (TOP + DRUM) / 2, 9.45], { tile: [6, 1] })
  for (const y of [TOP - 0.03, DRUM - 0.05]) kit.add(gold, new THREE.TorusGeometry(R - 0.03, 0.07, 6, 60).rotateX(Math.PI / 2), [0, y, 9.45], { c: G })
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.39
    kit.box(kit.glow(0.02, 700), [Math.sin(a + 0.39) * 2.45, DRUM - 0.12, 9.45 + Math.cos(a + 0.39) * 2.45], [0.3, 0.03, 0.1], { c: 0xffe2b4 })
    kit.at(Math.sin(a) * (R - 0.03), 0, 9.45 + Math.cos(a) * (R - 0.03), a + Math.PI, () => {
      kit.box(kit.glow(0.35, 1), [0, TOP + 0.3, 0], [0.52, 1.4, 0.03], { c: 0x3a5a9a })
      for (const x of [-0.29, 0, 0.29]) kit.box(gold, [x, TOP + 0.26, 0.02], [x ? 0.06 : 0.025, 1.5, 0.05], { c: G })
      for (const y of [0.26, 0.75, 1.2, 1.7]) kit.box(gold, [0, TOP + y, 0.02], [0.62, y > 1.5 || y < 0.3 ? 0.06 : 0.025, 0.05], { c: G })
    })
  }

  const sheet = new Sheet(2048, 1034)
  const kinds = ['full', 'bust', 'mother', 'angel'] as const
  const tall = Array.from({ length: 9 }, (_, k) => sheet.draw(200, 420, (g, w, h) => saint(g, w, h, k + 1, k % 4 === 3 ? 'angel' : 'full')))
  const busts = Array.from({ length: 12 }, (_, k) => sheet.draw(160, 200, (g, w, h) => saint(g, w, h, k + 20, k % 5 === 1 ? 'mother' : kinds[1])))
  const big = [0, 1, 2, 3].map((k) => sheet.draw(300, 400, (g, w, h) => saint(g, w, h, k + 70, k === 1 ? 'mother' : 'bust')))
  const carving = sheet.draw(400, 400, (g, w, h) => {
    g.fillStyle = '#7a1a16'
    g.fillRect(0, 0, w, h)
    g.lineWidth = 9
    for (const [ink, off] of [['#5a3208', 3], ['#f0c45c', 0]] as const) {
      g.strokeStyle = g.fillStyle = ink
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        const [cx, cy] = [x * 80 + 40 + off, y * 80 + 40 + off]
        g.beginPath()
        g.arc(cx, cy, 30, 0, 7)
        g.stroke()
        for (let k = 0; k < 4; k++) {
          g.beginPath()
          g.ellipse(cx + Math.cos(k * 1.571 + 0.785) * 16, cy + Math.sin(k * 1.571 + 0.785) * 16, 14, 6, k * 1.571 + 0.785, 0, 7)
          g.fill()
          g.beginPath()
          g.arc(cx + Math.cos(k * 1.571) * 40, cy + Math.sin(k * 1.571) * 40, 7, 0, 7)
          g.fill()
        }
      }
    }
    soil(g, w, h, '30,12,0', 0.4, 1)
  })
  const price = sheet.draw(300, 200, (g, w, h) => {
    g.fillStyle = '#f4ead0'
    g.fillRect(0, 0, w, h)
    print(g, 'СВЕЧИ · ЗАПИСКИ', w / 2, 34, 32, '#5a1a14', { fit: w - 30, font: 'Georgia, serif' })
    for (const [k, line] of ['Свеча малая — сколько не жалко', 'Свеча большая — подумать дважды', 'Записка — разборчиво', 'Тишина — бесплатно'].entries()) print(g, line, 20, 78 + k * 30, 19, '#2a1c12', { align: 'left', weight: 500, font: 'Georgia, serif', fit: w - 40 })
  })
  const art = kit.art(sheet.texture(), { roughness: 0.42 })
  const carve = (at: XYZ, w: number, h: number) => kit.panel(art, at, w, h, { uv: carving })

  kit.slab(oak, [-6, 6], [0, 0.3], [11.2, 16], { solid: true })
  kit.box(floor, [0, 0, 11.05], [5, 0.15, 0.4], { b: 0.01, solid: true })
  kit.solid([0, 0, Z + 0.15], [12, 7, 0.3])
  const glowGate = kit.glow(0.55, 7)
  kit.panel(glowGate, [0, 2.2, 15.2], 3, 3.4, { turn: Math.PI, c: 0xffb45a })
  const Y = 0.3
  const icon = (rect: Rect, x: number, y: number, w: number, h: number, round = false) => kit.at(x, y, Z, Math.PI, () => {
    kit.panel(art, [0, h / 2, 0.03], w, h, { uv: rect })
    for (const s of [-1, 1]) {
      kit.box(gold, [s * (w / 2 + 0.035), -0.04, 0.04], [0.07, h + 0.08, 0.08], { c: G, b: 0.022 })
      kit.box(gold, [0, s > 0 ? h : -0.07, 0.04], [w + 0.14, 0.07, 0.08], { c: G, b: 0.022 })
    }
    if (round) {
      kit.add(gold, new THREE.TorusGeometry(w / 2 + 0.03, 0.045, 6, 20, Math.PI), [0, h, 0.05], { c: G })
      kit.add(art, new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), [0, h, 0.035], { uv: carving })
    }
  })
  const pillar = (x: number, y: number, h: number, r = 0.055) => {
    kit.lathe(gold, [x, y, Z - 0.12], [[r * 1.7, 0], [r * 1.7, 0.05], [r, 0.09], [r * 1.25, h * 0.3], [r, h * 0.33], [r, h - 0.14], [r * 1.7, h - 0.06], [r * 1.7, h]], 12, { c: G })
    kit.cable(gold, Array.from({ length: 16 }, (_, k) => [x + Math.cos(k * 1.1) * r * 1.12, y + 0.12 + (k / 15) * (h - 0.28), Z - 0.12 + Math.sin(k * 1.1) * r * 1.12] as XYZ), 0.013, 0xe8b850, 60)
  }
  const cornice = (x0: number, x1: number, y: number, h = 0.16) => {
    kit.slab(gold, [x0, x1], [y, y + h * 0.4], [Z - 0.2, Z + 0.1], { c: G, b: 0.02, solid: false })
    kit.slab(gold, [x0 - 0.02, x1 + 0.02], [y + h * 0.4, y + h], [Z - 0.28, Z + 0.1], { c: 0xc08428, b: 0.025, solid: false })
  }
  kit.slab(oak, [-6, -0.62], [Y, 4.2], [Z + 0.02, Z + 0.2], { c: 0x8a3a2c })
  kit.slab(oak, [0.62, 6], [Y, 4.2], [Z + 0.02, Z + 0.2], { c: 0x8a3a2c })
  kit.slab(oak, [-2.85, 2.85], [3.1, 6.9], [Z + 0.02, Z + 0.2], { c: 0x8a3a2c })
  for (const s of [-1, 1]) {
    for (const [x, rect] of [[1.15, big[s > 0 ? 0 : 1]], [3.35, big[s > 0 ? 2 : 3]], [5.45, busts[s > 0 ? 4 : 5]]] as [number, Rect][]) {
      icon(rect, s * x, Y + 0.9, x > 5 ? 0.62 : 0.78, x > 5 ? 0.95 : 1.12, true)
      kit.at(s * x, Y, Z, Math.PI, () => { carve([0, 0.4, 0.035], 0.86, 0.66) })
    }
    kit.at(s * 2.25, Y, Z, Math.PI, () => {
      kit.box(gold, [0, 0, 0.02], [0.86, 2.25, 0.06], { c: 0xb87a24, b: 0.02 })
      kit.panel(art, [0, 1.15, 0.055], 0.7, 1.75, { uv: tall[s > 0 ? 3 : 7] })
    })
    kit.at(s * 4.45, Y, Z, Math.PI, () => { kit.panel(art, [0, 1.25, 0.04], 0.74, 1.7, { uv: tall[s > 0 ? 0 : 1] }) })
    for (const x of [0.66, 1.66, 2.82, 3.9, 5.0, 5.9]) pillar(s * x, Y, 2.7)
    kit.at(s * 0.31, Y, Z - 0.02, Math.PI, () => {
      const leaf = new THREE.Shape().moveTo(-0.3, 0).lineTo(0.3, 0).lineTo(0.3, s > 0 ? 1.95 : 2.4).quadraticCurveTo(0, 2.45, -0.3, s > 0 ? 2.4 : 1.95).lineTo(-0.3, 0)
      kit.add(gold, new THREE.ExtrudeGeometry(leaf, { depth: 0.04, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), [0, 0, 0], { c: G })
      carve([0, 0.45, 0.056], 0.5, 0.66)
      kit.panel(art, [0, 1.06, 0.058], 0.36, 0.42, { uv: busts[s > 0 ? 0 : 2] })
      kit.panel(art, [0, 1.6, 0.058], 0.36, 0.42, { uv: busts[s > 0 ? 3 : 1] })
    })
  }
  cornice(-6, 6, Y + 2.72)
  for (let k = -6; k <= 6; k++) if (Math.abs(k) < 4 || Math.abs(k) > 0) icon(busts[(k + 12) % 12], k * 0.83, 3.35, 0.56, 0.66)
  cornice(-6, 6, 4.12)
  for (let k = -3; k <= 3; k++) icon(k ? tall[(k + 9) % 9] : big[0], k * 0.8, 4.45, 0.62, 1.3, true)
  for (let k = -3; k < 4; k++) if (k < 3) pillar((k + 0.5) * 0.8, 4.3, 1.75, 0.03)
  cornice(-2.85, 2.85, 6.16)
  for (const [y, h, w] of [[6.3, 1.1, 0.07], [7.05, 0.07, 0.5], [6.82, 0.07, 0.75]]) kit.box(gold, [0, y, Z - 0.05], [w, h, 0.05], { c: 0xf0bc50, b: 0.012 })
  kit.box(gold, [0, 6.5, Z - 0.05], [0.4, 0.06, 0.05], { c: 0xf0bc50, roll: 0.4 })
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) kit.ball(gold, [s * (0.3 + k * 0.36), 6.42 + Math.sin(k * 1.3) * 0.08, Z - 0.05], [0.13, 0.16 - k * 0.01, 0.04], G, 8)
  const lampada = (x: number, y: number, z: number, top: number, c: number) => {
    for (let k = 0; k < 3; k++) kit.rod(brass, [x + Math.cos(k * 2.09) * 0.05, y, z + Math.sin(k * 2.09) * 0.05], [x, Math.min(y + 0.4, top), z], 0.003, G, 4)
    kit.rod(brass, [x, y + 0.4, z], [x, top, z], 0.004, G, 4)
    kit.lathe(brass, [x, y - 0.1, z], [[0, 0], [0.012, 0.01], [0.04, 0.05], [0.055, 0.1]], 12, { c: G })
    kit.lathe(kit.glow(1.7, 7), [x, y, z], [[0.03, 0], [0.038, 0.05], [0.042, 0.08]], 12, { c })
  }
  for (const s of [-1, 1]) for (const [x, c] of [[1.15, 0xff4a2a], [3.35, 0x5a8aff], [5.45, 0xff4a2a]] as const) lampada(s * x, 1.98, Z - 0.42, 3.02, c)

  for (const s of [-1, 1]) {
    for (let x = 1.7; x < 5.9; x += 0.24) kit.lathe(brass, [s * x, 0.3, 11.35], [[0.03, 0], [0.018, 0.08], [0.026, 0.35], [0.016, 0.6], [0.026, 0.74]], 8, { c: G })
    kit.box(oak, [s * 3.8, 1.04, 11.35], [4.3, 0.06, 0.1], { b: 0.015 })
    kit.solid([s * 3.8, 0.3, 11.35], [4.3, 0.8, 0.08])
  }
  const carpet = (x: number, z: number, w: number, d: number, y = 0) => {
    kit.box(matte, [x, y, z], [w, 0.012, d], { c: 0x6a1218 })
    kit.box(matte, [x, y + 0.002, z], [w - 0.14, 0.012, d - 0.14], { c: 0xc89a48 })
    kit.box(matte, [x, y + 0.004, z], [w - 0.2, 0.012, d - 0.2], { c: 0x861a20 })
  }
  carpet(0, 5.7, 1.6, 10.2)
  carpet(0, 12, 2.4, 1.2, 0.3)

  kit.at(0, 0, 8.6, 0, () => {
    kit.box(oak, [0, 0, 0], [0.62, 0.1, 0.5], { b: 0.015 })
    kit.box(oak, [0, 0.1, 0], [0.5, 0.95, 0.38], { b: 0.02 })
    kit.solid([0, 0, 0], [0.66, 1.2, 0.55])
    kit.box(matte, [0, 0.12, -0.2], [0.44, 0.98, 0.012], { c: 0x8a1a20 })
    for (const y of [0.2, 0.9]) kit.box(gold, [0, y, -0.208], [0.44, 0.03, 0.004], { c: G })
    kit.box(gold, [0, 0.35, -0.209], [0.05, 0.42, 0.004], { c: G })
    kit.box(gold, [0, 0.6, -0.209], [0.24, 0.05, 0.004], { c: G })
    kit.box(oak, [0, 1.06, 0], [0.62, 0.05, 0.56], { tilt: -0.45, b: 0.012 })
    kit.at(0, 1.125, -0.01, Math.PI, () => {
      kit.panel(art, [0, 0.0, 0], 0.38, 0.46, { uv: big[1], tilt: -Math.PI / 2 + 0.45 })
    })
    for (const s of [-1, 1]) {
      kit.lathe(brass, [s * 0.52, 0, 0.1], [[0.12, 0], [0.1, 0.03], [0.02, 0.08], [0.016, 0.5], [0.03, 0.55], [0.016, 0.6], [0.018, 0.95], [0.05, 1.0]], 14, { c: G })
      kit.tube(wax, [s * 0.52, 1.0, 0.1], 0.024, 0.024, 0.32, 10, { c: 0xe8c880 })
    }
  })

  const flames = new Flames(kit, 420, 0.034)
  for (const s of [-1, 1]) flames.light([s * 0.52, 1.32, 8.7])
  const stick = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0035, 0.004, 1, 6).translate(0, 0.5, 0), wax, 420)
  stick.count = 0
  stick.frustumCulled = false
  kit.group.add(stick)
  const place = (x: number, y: number, z: number, h: number) => {
    stick.setMatrixAt(stick.count++, new THREE.Matrix4().makeScale(1, h, 1).setPosition(x, y, z))
    stick.instanceMatrix.needsUpdate = true
    flames.light([x, y + h, z])
  }
  const stand = (x: number, z: number, share: number) => {
    const free: XYZ[] = []
    kit.lathe(brass, [x, 0, z], [[0.24, 0], [0.24, 0.025], [0.1, 0.07], [0.035, 0.12], [0.028, 0.4], [0.055, 0.46], [0.03, 0.52], [0.026, 0.86], [0.07, 0.92], [0.3, 0.95], [0.31, 0.985], [0.29, 0.98], [0, 0.97]], 30, { c: G })
    kit.solid([x, 0, z], [0.5, 1, 0.5])
    kit.lathe(brass, [x, 0.97, z], [[0.05, 0], [0.045, 0.1], [0.06, 0.12], [0, 0.13]], 14, { c: G })
    lampada(x, 1.16, z, 1.16, 0xff3a20)
    for (const [r, n] of [[0.265, 22], [0.2, 16], [0.13, 10]]) for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283
      const at: XYZ = [x + Math.cos(a) * r, 0.985, z + Math.sin(a) * r]
      kit.tube(brass, at, 0.008, 0.008, 0.022, 6, { c: G })
      if (kit.roll() < share) place(at[0], at[1] + 0.01, at[2], 0.05 + kit.roll() * 0.13)
      else free.push(at)
    }
    return free
  }
  const words = chat(['Свеча взялась с третьей спички. Стало теплее, и не только рукам.', 'Огонёк качнулся и выпрямился. Как и ты.', 'За деда, что строил этот район. Горит ровно.', 'Соседняя свеча наклонилась поближе. Вдвоём веселее.'])
  for (const [x, z, share] of [[-1.75, 8.9, 0.62], [1.75, 8.9, 0.5], [-4.5, 9.9, 0.55], [4.5, 9.9, 0.42], [-4.6, 5.2, 0.35]]) {
    const free = stand(x, z, share)
    act(kit, [x, 0, z], 1.15, 'зажечь свечу', () => {
      const at = free.splice(Math.floor(free.length / 2), 1)[0]
      place(at[0], at[1] + 0.01, at[2], 0.19)
      tone([[note('E6'), 0, 0.9], [note('B5'), 0.15, 1.2]], { type: 'sine', gain: 0.03 })
      words()
    }, () => free.length > 0)
  }
  kit.bulbs.push({ at: [-1.75, 1.5, 8.9], color: 0xffb468, power: 2.4, reach: 5 }, { at: [1.75, 1.5, 8.9], color: 0xffb468, power: 2.2, reach: 5 })
  const [left, right] = kit.bulbs
  kit.ticks.push((_, time) => {
    left.power = 2.3 + Math.sin(time * 9) * 0.16 + Math.sin(time * 23) * 0.12
    right.power = 2.1 + Math.sin(time * 8.1 + 2) * 0.16 + Math.sin(time * 19) * 0.12
  })

  const horos = (x: number, y: number, z: number, top: number, rings: [number, number, number][]) => {
    kit.rod(brass, [x, y + 0.9, z], [x, top, z], 0.014, G)
    kit.lathe(brass, [x, y - 0.35, z], [[0, 0], [0.04, 0.03], [0.02, 0.08], [0.12, 0.18], [0.14, 0.26], [0.05, 0.36], [0.04, 0.6], [0.09, 0.7], [0.03, 0.85], [0.03, 1.25]], 18, { c: G })
    for (const [r, h, n] of rings) {
      kit.add(brass, new THREE.TorusGeometry(r, 0.022, 8, 56).rotateX(Math.PI / 2), [x, y + h, z], { c: G })
      kit.add(brass, new THREE.TorusGeometry(r, 0.012, 6, 56).rotateX(Math.PI / 2), [x, y + h + 0.1, z], { c: G })
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283
        const [p, q] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
        kit.rod(brass, [p, y + h, q], [p, y + h + 0.1, q], 0.007, G, 5)
        if (k % 3 === 0) {
          kit.cable(brass, [[x, y + h - 0.1, z], [x + Math.cos(a) * r * 0.55, y + h - 0.2, z + Math.sin(a) * r * 0.55], [p, y + h, q]], 0.012, G, 10)
          kit.rod(brass, [p, y + h + 0.1, q], [x, y + 1.0 + h * 0.3, z], 0.005, G, 4)
        }
        kit.lathe(brass, [p, y + h + 0.1, q], [[0.008, 0], [0.034, 0.02], [0.036, 0.03]], 8, { c: G })
        kit.tube(wax, [p, y + h + 0.12, q], 0.011, 0.011, 0.11, 7, { c: 0xf0dcb0 })
        kit.lathe(kit.glow(4.5, 34), [p, y + h + 0.23, q], [[0.004, 0], [0.013, 0.014], [0.011, 0.03], [0, 0.06]], 7, { c: 0xffdcaa })
      }
    }
  }
  horos(0, 4.7, 9.45, DRUM + R, [[1.35, 0, 24], [0.85, 0.38, 12]])
  horos(0, 4.4, 3.2, TOP, [[0.72, 0, 12]])
  for (const s of [-1, 1]) for (const z of [3.2, 6.4, 9.5]) kit.at(s * 5.86, 3.1, z, (-s * Math.PI) / 2, () => {
    kit.box(brass, [0, -0.14, 0.01], [0.08, 0.3, 0.02], { c: G, b: 0.006 })
    for (const k of [-1, 1]) {
      kit.cable(brass, [[0, -0.05, 0.02], [k * 0.07, -0.1, 0.09], [k * 0.13, 0, 0.11]], 0.008, G, 8)
      kit.tube(wax, [k * 0.13, 0, 0.11], 0.011, 0.011, 0.1, 7, { c: 0xf0dcb0 })
      kit.lathe(kit.glow(4.5, 70), [k * 0.13, 0.1, 0.11], [[0.004, 0], [0.013, 0.014], [0, 0.06]], 7, { c: 0xffdcaa })
    }
  })
  kit.lathe(kit.glow(0.5, 50), [0, TOP - 0.02, 9.45], [[R - 0.16, 0], [R - 0.06, 0]], 40, { c: 0xffe2b4 })
  for (const s of [-1, 1]) for (const z of [1.6, 5, 9.5]) kit.box(kit.glow(0.02, 700), [s * 5.8, 3.98, z], [0.06, 0.03, 1.6], { c: 0xffe2b4 })
  for (const s of [-1, 1]) for (const [k, z] of [3.4, 6.3, 9.5].entries()) kit.at(s * 5.9, 1.35, z, (-s * Math.PI) / 2, () => {
    kit.box(gold, [0, 0, 0.02], [0.84, 1.1, 0.06], { c: G, b: 0.03 })
    kit.panel(art, [0, 0.55, 0.055], 0.68, 0.92, { uv: k === 1 ? big[(k + (s > 0 ? 1 : 3)) % 4] : busts[(k * 3 + (s > 0 ? 1 : 6)) % 12] })
  })

  kit.at(4.3, 0, 1.6, Math.PI, () => {
    kit.box(oak, [0, 0, -0.2], [2.4, 0.95, 0.5], { b: 0.015, solid: true })
    kit.box(oak, [0, 0.95, -0.2], [2.5, 0.04, 0.58], { b: 0.01 })
    kit.box(oak, [0, 0.2, 1.42], [2.4, 2.1, 0.05])
    for (const y of [0.9, 1.35, 1.8]) kit.box(oak, [0, y, 1.3], [2.36, 0.03, 0.22], { b: 0.005 })
    for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) {
      const h = 0.24 + (k % 3) * 0.05
      kit.panel(art, [-1.03 + k * 0.295, [0.93, 1.38, 1.83][r] + h / 2, 1.24], h * 0.78, h, { uv: busts[(r * 5 + k) % 12], tilt: 0.12, turn: Math.PI })
    }
    for (let k = 0; k < 5; k++) {
      kit.box(oak, [-0.95 + k * 0.24, 0.99, -0.28], [0.2, 0.09, 0.16], { b: 0.006 })
      for (let i = 0; i < 22; i++) kit.rod(wax, [-1.03 + k * 0.24 + (i % 11) * 0.016, 1.0, -0.32 + Math.floor(i / 11) * 0.05], [-1.03 + k * 0.24 + (i % 11) * 0.016, 1.16 + k * 0.03, -0.32 + Math.floor(i / 11) * 0.05], 0.0045, 0xe0b05a, 5)
    }
    kit.at(0.65, 1.0, -0.32, Math.PI, () => kit.panel(art, [0, 0.14, 0], 0.42, 0.28, { uv: price, tilt: -0.25 }))
    for (let k = 0; k < 6; k++) kit.box(matte, [0.3 + (k % 2) * 0.05, 0.99 + k * 0.003, -0.15], [0.15, 0.003, 0.21], { c: 0xf4ecd8, turn: k * 0.11 })
  })
  person(kit, 6, [4.3, 0, 1.0], 0)
  act(kit, [4.3, 0, 2.6], 1.3, 'взять свечу', chat(['«Возьми, милый. Сдачу в ящичек, а грусть вон туда, к подсвечнику».', '«Шапку сними. Вот. Теперь и лицо видно, хорошее лицо».', '«Записку пиши разборчиво. В том году кто-то написал “здравия всему Химмашу”, батюшка читал с выражением».']))
  person(kit, 4, [-3.75, 0, 9.0], 0.35, { size: 0.94 })
  person(kit, 1, [2.7, 0, 7.4], -0.15)
  act(kit, [0, 0, 7.6], 0.9, 'постоять в тишине', () => {
    tone([[note('G3'), 0, 4], [note('D4'), 0.6, 4], [note('B4'), 1.2, 4], [note('G4'), 2.4, 4]], { type: 'sine', gain: 0.07 })
    say('Тихо. Только свечи потрескивают да снег сходит с крыши. Город подождёт.')
  })
  act(kit, [0, 0, 9.9], 0.8, 'посмотреть на купол', chat(['Восемь ангелов и двести шестьдесят звёзд. Кто-то лежал на лесах и не ленился.']))
  kit.at(0, 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      kit.box(oak, [s * 0.52, 0, 0.05], [1, 2.6, 0.08], { b: 0.012 })
      for (const [y, h] of [[0.2, 0.9], [1.25, 1.15]]) kit.box(oak, [s * 0.52, y, 0.095], [0.72, h, 0.03], { b: 0.012, c: 0xd0b8a0 })
      kit.add(brass, new THREE.TorusGeometry(0.07, 0.011, 8, 20), [s * 0.14, 1.12, 0.13], { c: G })
      kit.box(oak, [s * 1.1, 0, 0.08], [0.16, 2.75, 0.16], { b: 0.02 })
    }
    kit.box(oak, [0, 2.65, 0.08], [2.4, 0.16, 0.18], { b: 0.02 })
  })

  kit.beams.push(
    { at: [0, 6.6, 9.3], to: [0, 0, 9.5], color: 0xffdcb0, power: 40, angle: 1.0, soft: 0.9 },
    { at: [0, 5.6, 6.6], to: [0, 2.6, 13], color: 0xffe0b8, power: 54, angle: 0.72, soft: 0.9 },
  )
}
