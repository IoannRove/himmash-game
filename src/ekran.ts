import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { height } from './terrain'

export const EKRAN_ID = 51063191
const ANGLE = -0.912
const ORIGIN = [-94.49, 291.01]
const BASE = -6.65
const HALL = [38.3, 0.8, -18.27, 8.5]
const LOW = 4.4
const SIGN = [1024, 512]
const STILL = [2048, 1024]
const OBELISK = [-203, 748]

type Vec = [number, number, number]
type Kind = 'pale' | 'red' | 'paint' | 'glass' | 'signs' | 'still' | 'letters'
type Face = { x: number; z: number; dx: number; dz: number; long: number }
type Hole = { s: number; y: number; w: number; h: number; pane: number }
type Region = [number, number, number, number]
type Soup = { p: number[]; n: number[]; t: number[]; c: number[] }

const SNOW = '#d3d9e2'
const TROD = '#a9aeb6'
const CONCRETE = '#8f8c86'
const WHITE = '#e4e3df'
const DARK = '#1c1d1f'
const ZINC = '#7d868d'
const RUST = '#6e4630'

export function createEkran(scene: THREE.Scene, world: RAPIER.World) {
  let seed = 51
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 16
    t.onUpdate = () => { c.width = c.height = 0 }
    return t
  }
  const masonry = (joint: string, tones: number[][], wear: string) => {
    const t = paint(1024, 1024, (g) => {
      g.fillStyle = joint
      g.fillRect(0, 0, 1024, 1024)
      for (let row = 0; row < 32; row++) for (let i = 0; i < 8; i++) {
        const [r, gr, b] = tones[Math.floor(random() * tones.length)]
        const k = 0.93 + random() * 0.12
        const x = i * 128 + (row % 2) * 64
        g.fillStyle = `rgb(${r * k},${gr * k},${b * k})`
        for (const at of [x, x - 1024]) g.fillRect(at + 4, row * 32 + 4, 120, 24)
        g.fillStyle = `rgba(${wear},${random() * 0.22})`
        for (const at of [x, x - 1024]) g.fillRect(at + 3 + random() * 60, row * 32 + 3 + random() * 14, 20 + random() * 40, 3 + random() * 9)
      }
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = `rgba(${i % 2 ? '40,34,30' : '255,250,240'},${random() * 0.12})`
        g.fillRect(random() * 1024, random() * 1024, 1 + random() * 4, 1 + random() * 3)
      }
    })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / 2.08, 1 / 2.4)
    return t
  }
  const words = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, font = 'Oswald', wide = 1e4) => {
    g.font = `600 ${size}px "${font}"`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.fillText(text, x, y, wide)
  }

  const boards = paint(SIGN[0], SIGN[1], (g) => {
    g.fillStyle = '#2a1512'
    g.fillRect(0, 0, 1024, 300)
    words(g, 'БАНКЕТНЫЙ ЗАЛ', 540, 78, 104, '#f2ece4')
    words(g, 'КАФЕ', 470, 228, 112, '#f2ece4')
    g.strokeStyle = '#c98a3a'
    g.lineWidth = 7
    for (const [x, y] of [[96, 74], [790, 224]]) {
      g.beginPath()
      g.arc(x, y, 46, 0, 7)
      g.stroke()
      g.beginPath()
      g.arc(x, y - 6, 20, 0, Math.PI)
      g.moveTo(x, y + 14)
      g.lineTo(x, y + 30)
      g.moveTo(x - 14, y + 30)
      g.lineTo(x + 14, y + 30)
      g.stroke()
    }
    g.fillStyle = '#e6d21c'
    g.fillRect(0, 304, 700, 208)
    words(g, 'центр культуры', 350, 344, 42, '#1f2a5c')
    words(g, '«ЭКРАН»', 350, 410, 84, '#1a1c22', 'Russo One')
    words(g, 'друзей принять готов!', 350, 478, 42, '#1f2a5c')
  })
  const prints = paint(STILL[0], STILL[1], (g) => {
    const lawn = g.createLinearGradient(0, 0, 1536, 0)
    for (const [k, tone] of [[0, '#7cc42a'], [0.3, '#cfe6d8'], [0.62, '#dceaf0'], [1, '#6cbf2c']] as const) lawn.addColorStop(k, tone)
    g.fillStyle = lawn
    g.fillRect(0, 0, 1536, 560)
    words(g, 'ЦЕНТР КУЛЬТУРЫ «ЭКРАН»', 768, 66, 76, '#5a5a14')
    words(g, 'КРУЖКИ · КОНЦЕРТЫ · ПРАЗДНИКИ', 768, 508, 60, '#3f5a14')
    ;['#b0126e', '#7fae1c', '#c9b414', '#b8161c'].forEach((tone, i) => {
      const x = 96 + i * 366
      g.fillStyle = tone
      g.fillRect(x, 134, 250, 290)
      g.strokeStyle = '#33363c'
      g.lineWidth = 6
      g.strokeRect(x, 134, 250, 290)
      g.strokeStyle = 'rgba(255,255,255,.85)'
      g.lineWidth = 7
      g.lineCap = 'round'
      const line = (...pts: number[][]) => {
        g.beginPath()
        pts.forEach(([a, b], k) => (k ? g.lineTo(x + a, 134 + b) : g.moveTo(x + a, 134 + b)))
        g.stroke()
      }
      if (i === 0) {
        line([98, 250], [92, 160], [70, 50], [92, 44], [118, 140], [146, 42], [168, 50], [150, 160], [172, 176], [160, 250])
        line([92, 165], [140, 172], [138, 200], [96, 196])
      }
      if (i === 1) {
        line([125, 240], [125, 130])
        for (const s of [-1, 1]) {
          g.beginPath()
          g.moveTo(x + 125, 304)
          g.quadraticCurveTo(x + 125 + s * 30, 194, x + 125 + s * 96, 204)
          g.quadraticCurveTo(x + 125 + s * 80, 290, x + 125, 304)
          g.stroke()
        }
      }
      if (i === 2) {
        line([110, 220], [110, 80], [180, 60], [180, 200])
        for (const [a, b] of [[88, 222], [158, 202]]) {
          g.beginPath()
          g.ellipse(x + a, 134 + b, 24, 17, -0.3, 0, 7)
          g.stroke()
        }
      }
      if (i === 3) {
        line([24, 190], [90, 150], [150, 170], [112, 184], [190, 130], [206, 146], [150, 216], [90, 232], [24, 236])
        line([60, 90], [110, 60], [150, 86], [200, 60])
      }
    })
    g.fillStyle = '#13291f'
    g.fillRect(1540, 0, 504, 504)
    for (let i = 0; i < 520; i++) {
      g.strokeStyle = `rgba(${i % 3 ? '70,112,88' : '176,204,180'},${random() * 0.3})`
      g.lineWidth = 1 + random() * 2
      const [x, y] = [1544 + random() * 470, 4 + random() * 470]
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + random() * 28, y + random() * 26)
      g.stroke()
    }
    ;['Воспитанникам', 'Нижнеисетского', 'детского дома', 'погибшим', 'на фронтах', 'Великой', 'Отечественной', 'войны', '1941 – 1945 гг.'].forEach((line, i) => {
      g.font = '600 44px Georgia, serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = '#d9a63e'
      g.letterSpacing = '3px'
      g.fillText(line.toUpperCase(), 1792, 44 + i * 51 + (i === 8 ? 12 : 0), 450)
      g.letterSpacing = '0px'
    })
    g.fillStyle = '#6f7a74'
    for (const x of [1560, 2024]) for (const y of [20, 484]) g.fillRect(x - 5, y - 5, 10, 10)
    const stone = (x: number, y: number, w: number, h: number) => {
      g.fillStyle = '#c9c8c2'
      g.fillRect(x, y, w, h)
      for (let i = 0; i < 5200; i++) {
        g.fillStyle = `rgba(${['120,118,112', '240,240,236', '150,144,134'][i % 3]},${random() * 0.13})`
        g.fillRect(x + random() * (w - 16), y + random() * (h - 4), 4 + random() * 12, 1 + random() * 2)
      }
    }
    stone(0, 566, 440, 458)
    stone(446, 566, 440, 458)
    ;['Воспитанникам', 'Нижне-Исетского', 'детского дома,', 'погибшим на', 'фронтах Великой', 'Отечественной войны.', '1941 – 1945 гг.'].forEach((line, i) => words(g, line.toUpperCase(), 666, 626 + i * 56, 40, '#4a4a46', 'Oswald', 420))
    g.fillStyle = '#e9e8e4'
    g.fillRect(900, 566, 300, 458)
    words(g, 'ВХОД', 1050, 620, 70, '#7a1c18')
    for (let i = 0; i < 9; i++) {
      g.fillStyle = '#6a6c70'
      g.fillRect(940, 690 + i * 30, 120 + random() * 100, 9)
    }
  })
  const room = paint(1024, 256, (g) => {
    g.fillStyle = '#c98f4c'
    g.fillRect(0, 0, 1024, 256)
    for (let k = 0; k < 4; k++) {
      const x = k * 256
      const glow = g.createRadialGradient(x + 128, 50, 5, x + 128, 70, 210)
      glow.addColorStop(0, '#fff2cc')
      glow.addColorStop(0.5, k === 3 ? '#c6d4d8' : '#e2ad66')
      glow.addColorStop(1, '#7a4c22')
      g.fillStyle = glow
      g.fillRect(x, 0, 256, 256)
      if (k === 0) for (let i = 0; i < 18; i++) {
        g.fillStyle = `rgba(96,44,30,${0.35 + (i % 3) * 0.16})`
        g.fillRect(x + (i < 9 ? i * 9 : 256 - (i - 8) * 9), 0, 7, 256)
      }
      if (k === 1) for (let i = 0; i < 9; i++) {
        g.fillStyle = ['#d8344a', '#e8c020', '#2f6fb4', '#e06a24', '#3e9a5a'][i % 5]
        g.fillRect(x + 10 + i * 27, 70 + (i % 3) * 12, 22, 110)
      }
      if (k === 2) for (let i = 0; i < 5; i++) {
        g.fillStyle = '#4a2c18'
        g.fillRect(x + 16 + i * 50, 186, 34, 70)
        g.fillRect(x + 6 + i * 50, 178, 46, 9)
      }
    }
  })
  const plain = (material: THREE.MeshStandardMaterial) => {
    material.defines!.CLEAN = ''
    return material
  }
  const kit: Record<Kind, THREE.MeshStandardMaterial> = {
    pale: plain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, map: masonry('#6f685c', [[196, 184, 164], [204, 193, 173], [187, 176, 157], [200, 184, 160]], '236,230,216') })),
    red: plain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: masonry('#4d423c', [[164, 84, 54], [178, 94, 60], [146, 72, 48], [170, 88, 62]], '70,36,28') })),
    paint: plain(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })),
    glass: plain(new THREE.MeshStandardMaterial({ color: 0x24303a, roughness: 0.1, metalness: 0.15, emissiveMap: room, emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 1.05 : 0.2 })),
    signs: plain(new THREE.MeshStandardMaterial({ map: boards, roughness: 0.92, emissiveMap: boards, emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 0.7 : 0 })),
    still: plain(new THREE.MeshStandardMaterial({ map: prints, roughness: 0.6 })),
    letters: plain(new THREE.MeshStandardMaterial({ color: 0xa82434, roughness: 0.5, emissive: 0xff0508, emissiveIntensity: LOOK.lamps ? 1.05 : 0 })),
  }

  let soups = {} as Record<Kind, Soup>
  const fresh = () => { soups = Object.fromEntries(Object.keys(kit).map((k) => [k, { p: [], n: [], t: [], c: [] }])) as unknown as Record<Kind, Soup> }
  const build = (root: THREE.Group) => {
    scene.add(root)
    for (const [kind, { p, n, t, c }] of Object.entries(soups)) {
      if (!p.length) continue
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
      const mesh = new THREE.Mesh(geometry, kit[kind as Kind])
      mesh.castShadow = !['glass', 'signs'].includes(kind)
      mesh.receiveShadow = true
      root.add(mesh)
    }
  }
  const poly = (kind: Kind, points: Vec[], color = '#ffffff', uv?: number[][]) => {
    const soup = soups[kind]
    const tint = new THREE.Color(color)
    const n = [0, 0, 0]
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      n[0] += (a[1] - b[1]) * (a[2] + b[2])
      n[1] += (a[2] - b[2]) * (a[0] + b[0])
      n[2] += (a[0] - b[0]) * (a[1] + b[1])
    })
    const long = Math.hypot(...n)
    if (long < 1e-8) return
    const [nx, ny, nz] = n.map((v) => v / long)
    const flat = Math.hypot(nx, nz)
    for (let i = 1; i + 1 < points.length; i++) for (const k of [0, i, i + 1]) {
      const [x, y, z] = points[k]
      soup.p.push(x, y, z)
      soup.n.push(nx, ny, nz)
      soup.t.push(...(uv ? uv[k] : flat < 0.5 ? [x, z] : [(x * nz - z * nx) / flat, y]))
      soup.c.push(tint.r, tint.g, tint.b)
    }
  }
  const face = (a: number[], b: number[]): Face => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    return { x: a[0], z: a[1], dx: (b[0] - a[0]) / long, dz: (b[1] - a[1]) / long, long }
  }
  const at = (f: Face, s: number, y: number, o: number): Vec => [f.x + f.dx * s - f.dz * o, y, f.z + f.dz * s + f.dx * o]
  const box = (kind: Kind, color: string, f: Face, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, top = color) => {
    const q = (tone: string, ...list: Vec[]) => poly(kind, list.map((p) => at(f, ...p)), tone)
    q(color, [s0, y0, o1], [s1, y0, o1], [s1, y1, o1], [s0, y1, o1])
    q(color, [s1, y0, o0], [s0, y0, o0], [s0, y1, o0], [s1, y1, o0])
    q(color, [s1, y0, o1], [s1, y0, o0], [s1, y1, o0], [s1, y1, o1])
    q(color, [s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0])
    q(top, [s0, y1, o1], [s1, y1, o1], [s1, y1, o0], [s0, y1, o0])
    q(color, [s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1])
  }
  const beam = (color: string, a: Vec, b: Vec, r: number, sides = 4) => {
    const way = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const side = new THREE.Vector3(0, Math.abs(way.y) > 0.9 ? 0 : 1, Math.abs(way.y) > 0.9 ? 1 : 0).cross(way).normalize()
    const up = way.clone().cross(side)
    const spot = (p: Vec, i: number): Vec => {
      const [c, s] = [Math.cos(((i + 0.5) / sides) * 2 * Math.PI) * r, Math.sin(((i + 0.5) / sides) * 2 * Math.PI) * r]
      return [p[0] + side.x * c + up.x * s, p[1] + side.y * c + up.y * s, p[2] + side.z * c + up.z * s]
    }
    for (let i = 0; i < sides; i++) poly('paint', [spot(a, i), spot(a, i + 1), spot(b, i + 1), spot(b, i)], color)
  }
  const stamp = (kind: 'signs' | 'still', [x, y, w, h]: Region, corners: Vec[]) => {
    const [W, H] = kind === 'signs' ? SIGN : STILL
    const [l, r, t, b] = [(x + 1) / W, (x + w - 1) / W, 1 - (y + 1) / H, 1 - (y + h - 1) / H]
    poly(kind, corners, '#ffffff', [[l, b], [r, b], [r, t], [l, t]])
  }
  const poster = (kind: 'signs' | 'still', region: Region, f: Face, s0: number, s1: number, y0: number, y1: number, o: number) => stamp(kind, region, [at(f, s0, y0, o), at(f, s1, y0, o), at(f, s1, y1, o), at(f, s0, y1, o)])
  const pane = (f: Face, k: number, s0: number, s1: number, y0: number, y1: number, o: number) => poly('glass', [at(f, s0, y0, o), at(f, s1, y0, o), at(f, s1, y1, o), at(f, s0, y1, o)], '#ffffff', [[k / 4 + 0.004, 0.02], [k / 4 + 0.246, 0.02], [k / 4 + 0.246, 0.98], [k / 4 + 0.004, 0.98]])
  const wall = (kind: Kind, f: Face, y0: number, y1: number, holes: Hole[], s0 = 0, s1 = f.long, depth = 0.22, frame = WHITE) => {
    const cuts = [s0, s1, ...holes.flatMap((h) => [h.s - h.w / 2, h.s + h.w / 2])].sort((a, b) => a - b)
    const q = (...list: Vec[]) => poly(kind, list.map((p) => at(f, ...p)))
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, b] = [cuts[i], cuts[i + 1]]
      const h = holes.find((h) => Math.abs((a + b) / 2 - h.s) < h.w / 2)
      if (!h) {
        q([a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0])
        continue
      }
      const [low, top] = [h.y, h.y + h.h]
      q([a, y0, 0], [b, y0, 0], [b, low, 0], [a, low, 0])
      q([a, top, 0], [b, top, 0], [b, y1, 0], [a, y1, 0])
      q([a, top, -depth], [b, top, -depth], [b, top, 0], [a, top, 0])
      q([a, low, 0], [a, low, -depth], [a, top, -depth], [a, top, 0])
      q([b, low, -depth], [b, low, 0], [b, top, 0], [b, top, -depth])
      pane(f, h.pane, a, b, low, top, -depth)
      for (const [l, r] of [[a, a + 0.08], [b - 0.08, b], [h.s + h.w * 0.14 - 0.04, h.s + h.w * 0.14 + 0.04]]) box('paint', frame, f, l, r, low, top, -depth, -depth + 0.07)
      for (const y of [low, top - 0.08]) box('paint', frame, f, a, b, y, y + 0.08, -depth, -depth + 0.07)
      box('paint', ZINC, f, a - 0.05, b + 0.05, low - 0.05, low + 0.015, -depth, 0.09, SNOW)
    }
  }

  fresh()
  const root = new THREE.Group()
  root.position.set(ORIGIN[0], BASE, ORIGIN[1])
  root.rotation.y = -ANGLE
  const place = (u: number, v: number, y = 0) => new THREE.Vector3(ORIGIN[0] + u * Math.cos(ANGLE) - v * Math.sin(ANGLE), BASE + y, ORIGIN[1] + u * Math.sin(ANGLE) + v * Math.cos(ANGLE))
  const floor = (u: number, v: number) => {
    const p = place(u, v)
    return height(p.x, p.z) - BASE
  }
  const solid = (outline: number[][], y0: number, y1: number) => world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(outline.flatMap(([u, v]) => [y0, y1].flatMap((y) => place(u, v, y).toArray()))))!)

  const [U, V, W, TOP] = HALL
  const street = face([0, V], [U, V])
  const front = face([U, V], [U, W])
  const yard = face([U, W], [0, W])
  const end = face([0, W], [0, V])
  const upper = (s: number): Hole => ({ s, y: 4.95, w: 1.1, h: 1.5, pane: 3 })
  wall('pale', street, -5, TOP, [upper(34.5), upper(36.3)], 0, U, 0.22, '#3b2c26')
  wall('pale', front, LOW - 0.6, TOP, [])
  wall('pale', yard, -5, TOP, [])
  wall('pale', end, -5, TOP, [])
  const steps = Array.from({ length: 9 }, (_, i) => i)
  for (const f of [street, yard, end]) {
    const stop = f === street ? 30.5 : f === yard ? f.long - 9 : f.long
    const from = f === yard ? 10.1 : 0
    const parts = steps.map((i) => (i / 8) * (f === yard ? f.long - from : stop) + from)
    for (let i = 0; i + 1 < parts.length; i++) {
      const [a, b] = [parts[i], parts[i + 1]]
      const [ya, yb] = [a, b].map((s) => { const p = at(f, s, 0, 0); return floor(p[0], p[2]) })
      poly('paint', [at(f, a, ya - 1, 0.05), at(f, b, yb - 1, 0.05), at(f, b, yb + 0.75, 0.05), at(f, a, ya + 0.75, 0.05)], i % 3 === 1 ? '#8b7c66' : '#938671')
      poly('paint', [at(f, a, ya + 0.75, 0.05), at(f, b, yb + 0.75, 0.05), at(f, b, yb + 0.79, 0), at(f, a, ya + 0.79, 0)], SNOW)
    }
  }
  for (let row = 0; row < 8; row++) for (let i = 0; i < 11; i++) {
    const [s, y] = [1.2 + i * 3.9 + (row % 2) * 1.95 - row * 0.12, TOP - 1.05 - row * 1.24]
    if (s < 0.4 || s > U - 0.5 || y < floor(s, V) + 1 || (s > 29.6 && y < LOW + 0.2) || (s > 33.6 && y > 4.6 && y < 6.8)) continue
    poly('red', [at(street, s - 0.19, y, 0.012), at(street, s + 0.19, y, 0.012), at(street, s + 0.19, y + 0.24, 0.012), at(street, s - 0.19, y + 0.24, 0.012)], '#ffd0b0')
  }
  for (const f of [street, front, yard, end]) {
    box('paint', DARK, f, -0.04, f.long + 0.04, TOP - 0.24, TOP, 0, 0.1)
    box('paint', ZINC, f, -0.22, f.long + 0.22, TOP, TOP + 0.16, -0.3, 0.22, SNOW)
  }
  const slab = (outline: number[][], y: number, color: string, lift: number) => {
    const rim = outline.map(([u, v]) => new THREE.Vector2(u, v))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(rim, [])) poly('paint', (rim[b].clone().sub(rim[a]).cross(rim[c].clone().sub(rim[a])) > 0 ? [c, b, a] : [a, b, c]).map((i): Vec => [rim[i].x, y + lift, rim[i].y]), color)
    if (lift) outline.forEach((a, i) => {
      const f = face(a, outline[(i + 1) % outline.length])
      poly('paint', [at(f, 0, y, 0), at(f, f.long, y, 0), at(f, f.long, y + lift, 0), at(f, 0, y + lift, 0)], color)
    })
  }
  slab([[0.2, V - 0.2], [U - 0.2, V - 0.2], [U - 0.2, W + 0.2], [0.2, W + 0.2]], TOP, SNOW, 0.1)
  for (const [s, o] of [[8, -5], [20, -9], [30, -6]]) {
    box('red', '#ffffff', street, s, s + 0.9, TOP, TOP + 1, o, o + 0.7)
    box('paint', ZINC, street, s - 0.1, s + 1, TOP + 1, TOP + 1.08, o - 0.1, o + 0.8, SNOW)
  }
  for (const [f, s] of [[street, 0.35], [front, 12.2], [yard, 0.5], [yard, 29], [end, 12]] as [Face, number][]) {
    const p = at(f, s, 0, 0)
    const foot = f === front ? LOW : floor(p[0], p[2]) + 0.35
    beam('#75706a', at(f, s, foot, 0.16), at(f, s, TOP - 0.1, 0.16), 0.065, 6)
  }
  box('paint', '#2f5f8c', front, 13.6, 14.5, LOW + 0.05, LOW + 1.95, 0, 0.05)
  for (const s of [15, 31]) {
    const p = at(yard, s, 0, 0)
    const low = floor(p[0], p[2]) + 0.1
    box('paint', '#5b3a2e', yard, s - 0.95, s + 0.95, low, low + 2.2, 0, 0.09)
    box('paint', '#402820', yard, s - 0.02, s + 0.02, low, low + 2.2, 0.09, 0.1)
    box('paint', CONCRETE, yard, s - 1.2, s + 1.2, low - 1, low, 0, 1.1, SNOW)
    box('paint', CONCRETE, yard, s - 1.2, s + 1.2, low + 2.5, low + 2.62, 0, 1, SNOW)
  }
  for (let y = -2.4; y < TOP; y += 0.4) beam(RUST, at(end, 15.2, y, 0.18), at(end, 15.75, y, 0.18), 0.016)
  for (const s of [15.2, 15.75]) beam(RUST, at(end, s, -2.6, 0.18), at(end, s, TOP + 0.9, 0.18), 0.026)

  const shed = floor(4.5, 3)
  box('paint', '#9b9689', street, 2, 3.6, shed - 1, shed + 2.3, 0, 2.1, SNOW)
  box('red', '#d8c4b8', street, 3.6, 7.4, shed - 1, shed + 2.05, 0, 2.5)
  box('paint', RUST, street, 4.2, 6.8, shed, shed + 1.85, 2.5, 2.55)
  box('paint', DARK, street, 5.48, 5.52, shed, shed + 1.85, 2.55, 2.56)
  box('paint', '#4c4038', street, 3.5, 7.6, shed + 2.05, shed + 2.2, 0, 2.75, SNOW)
  box('paint', SNOW, street, 3.55, 7.5, shed + 2.2, shed + 2.38, 0, 2.65)

  const ring = [[30.52, V], [30.52, 2.74], [40.9, 2.26], [44.2, -13.08], [41.52, -27.72], [33.73, -27.53], [33.17, -22.62], [28.22, -22.6], [28.22, W]]
  const [side, south, east, north, back, notch, rear, tail] = ring.slice(1).map((b, i) => face(ring[i], b))
  const window = (s: number, pane: number, w = 1.1): Hole => ({ s, y: 0.95, w, h: 1.7, pane })
  wall('red', side, -3, LOW, [])
  wall('red', south, -3, LOW, [window(1.7, 0), window(4.9, 0), window(8.1, 2)])
  wall('red', east, -3, LOW, [window(12.7, 1, 1.5), window(14.8, 2, 0.9)])
  wall('red', north, -3, LOW, [window(2.2, 1, 1.5), window(5.6, 2, 1.5), window(9, 0, 1.5), window(12.4, 0, 1.5)])
  wall('red', back, -4, LOW, [window(2, 3), window(5.6, 3)])
  wall('red', notch, -4, LOW, [])
  wall('red', rear, -4, LOW, [window(2.4, 3)])
  wall('red', tail, -4, LOW, [])
  slab(ring, LOW, SNOW, 0.14)
  for (const [f, list] of [[south, [0.35, 2.85, 3.75, 6.05, 6.95, 9.9]], [east, [0.25, 11.7, 13.95, 15.4]], [north, [0.3, 3.6, 4.2, 7, 7.6, 10.4, 11, 14.5]]] as [Face, number[]][]) for (const s of list) box('red', '#e6d2c8', f, s - 0.2, s + 0.2, -2, 3.3, 0, 0.13)
  for (const f of [side, south, east, north]) {
    const from = f === side ? 0 : -0.24
    box('paint', '#4d4a46', f, from, f.long + 0.24, 3.25, LOW + 0.1, 0, 0.16)
    for (let i = 0; i < 6; i++) box('paint', i % 2 ? '#dcdad4' : WHITE, f, from, f.long + 0.24, 3.28 + i * 0.2, 3.465 + i * 0.2, 0.16, 0.24)
    box('paint', ZINC, f, from, f.long + 0.27, LOW + 0.08, LOW + 0.18, -0.1, 0.28, SNOW)
  }
  for (const f of [back, notch, rear, tail]) box('paint', ZINC, f, 0, f.long, LOW, LOW + 0.18, -0.1, 0.15, SNOW)
  poster('signs', [0, 0, 1024, 150], south, 2.3, south.long + 0.26, 3.2, 4.5, 0.262)
  poster('signs', [0, 154, 1024, 146], east, -0.26, 7.6, 3.2, 4.5, 0.262)
  poster('signs', [0, 304, 700, 208], east, 8.6, 12.4, 3.24, 4.5, 0.27)
  for (const [f, a, b] of [[south, 2.3, south.long + 0.26], [east, -0.26, 7.6], [east, 8.6, 12.4]] as [Face, number, number][]) {
    box('paint', DARK, f, a, b, 3.16, 3.2, 0.2, 0.29)
    box('paint', DARK, f, a, b, 4.5, 4.54, 0.2, 0.29)
  }
  poster('still', [0, 0, 1536, 560], east, 0.55, 8.45, 0.32, 3.18, 0.16)
  for (const s of [1.5, 4.5, 7.5, 13.5]) {
    beam(ZINC, at(east, s, LOW + 0.1, 0.1), at(east, s, LOW + 0.42, 0.35), 0.02)
    box('paint', WHITE, east, s - 0.12, s + 0.12, LOW + 0.36, LOW + 0.52, 0.3, 0.5)
  }

  for (const s of [9.15, 10.35, 11.55]) box('paint', WHITE, east, s - 0.05, s + 0.05, 0, 2.95, 1.25, 1.35)
  for (const y of [0, 2.2, 2.85]) box('paint', WHITE, east, 9.1, 11.6, y, y + 0.1, 1.25, 1.35)
  for (const [a, b, k] of [[9.2, 10.3, 2], [10.4, 11.5, 2]]) {
    pane(east, k, a, b, 0.1, 2.2, 1.29)
    pane(east, k, a, b, 2.3, 2.85, 1.29)
    box('paint', WHITE, east, a, a + 0.09, 0.1, 2.2, 1.28, 1.34)
    box('paint', WHITE, east, b - 0.09, b, 0.1, 2.2, 1.28, 1.34)
    box('paint', WHITE, east, a, b, 0.1, 0.55, 1.28, 1.34)
  }
  beam(DARK, at(east, 10.18, 0.85, 1.4), at(east, 10.18, 1.4, 1.4), 0.018)
  beam(DARK, at(east, 10.52, 0.85, 1.4), at(east, 10.52, 1.4, 1.4), 0.018)
  poster('still', [900, 566, 300, 458], east, 9.45, 9.95, 1.15, 1.85, 1.3)
  const flat = (s: number, o: number) => [at(east, s, 0, o)[0], at(east, s, 0, o)[2]]
  for (const f of [face(flat(9.1, 0), flat(9.1, 1.35)), face(flat(11.6, 1.35), flat(11.6, 0))]) {
    pane(f, 3, 0, f.long, 0.6, 2.9, -0.02)
    box('paint', WHITE, f, 0, f.long, 0, 0.65, -0.05, 0)
    box('paint', WHITE, f, 0, f.long, 2.85, 2.95, -0.05, 0)
    box('paint', WHITE, f, 0.62, 0.7, 0.6, 2.9, -0.05, 0)
  }
  box('paint', '#c9c8c4', east, 9, 11.7, 2.95, 3.12, 0, 1.45, SNOW)
  solid([flat(9.1, 0), flat(9.1, 1.35), flat(11.6, 1.35), flat(11.6, 0)], 0, 3)

  const spread = (o: number) => {
    const a = at(south, 0, 0, o)
    const [c, d] = [at(east, 0, 0, o), at(east, 14, 0, o)]
    const k = ((c[0] - a[0]) * east.dz - (c[2] - a[2]) * east.dx) / (south.dx * east.dz - south.dz * east.dx)
    const last = at(east, 14, 0, 0)
    return [[a[0], a[2]], [a[0] + south.dx * k, a[2] + south.dz * k], [d[0], d[2]], [last[0], last[2]], [40.9, 2.26], [30.52, 2.74]]
  }
  for (let i = 0; i < 9; i++) {
    const rim = spread(2.5 + i * 0.34)
    const y = -i * 0.155
    for (const k of [0, 1, 2, 5]) {
      const f = face(rim[k], rim[(k + 1) % 6])
      poly('paint', [at(f, 0, y - 0.5, 0), at(f, f.long, y - 0.5, 0), at(f, f.long, y, 0), at(f, 0, y, 0)], i % 2 ? '#8a8781' : CONCRETE)
    }
    const inner = i ? spread(2.5 + (i - 1) * 0.34) : [rim[5], rim[4], rim[3]]
    if (!i) slab(rim, 0, '#b4b9c1', 0)
    else for (const k of [0, 1]) poly('paint', [rim[k], rim[k + 1], inner[k + 1], inner[k]].map(([u, v]): Vec => [u, y, v]), i % 2 ? '#b9bec6' : TROD)
    solid(rim, y - 0.6, y)
  }
  poly('paint', [at(east, 9.1, 0.012, 2.48), at(east, 11.6, 0.012, 2.48), at(east, 11.6, 0.012, 1.35), at(east, 9.1, 0.012, 1.35)], '#8d8f93')
  for (const s of [8.6, 12.1]) {
    beam(ZINC, at(east, s, 0, 2.35), at(east, s, 0.95, 2.35), 0.025, 6)
    const p = at(east, s, 0, 4.2)
    const low = floor(p[0], p[2])
    beam(ZINC, at(east, s, low, 4.2), at(east, s, low + 0.95, 4.2), 0.025, 6)
    beam(ZINC, at(east, s, 0.95, 2.35), at(east, s, low + 0.95, 4.2), 0.025, 6)
  }

  box('red', '#ffffff', east, 14.6, 18.2, LOW, LOW + 1.5, -5.2, -3)
  box('paint', ZINC, east, 14.5, 18.3, LOW + 1.5, LOW + 1.6, -5.3, -2.9, SNOW)
  box('paint', SNOW, east, 14.55, 18.25, LOW + 1.6, LOW + 1.74, -5.25, -2.95)

  const deck = TOP + 0.16
  const line = -0.5
  for (let i = 0; i <= 28; i++) {
    const s = 10 + i * 0.8
    const high = s > 17 ? deck + 1.05 : deck + 0.72
    beam(i % 3 ? '#a8a49c' : RUST, at(street, s, TOP, line), at(street, s, high, line), 0.025)
    if (i % 2) continue
    beam('#6d6a66', at(street, s, TOP, line - 1.5), at(street, s, high, line), 0.022)
    if (i < 28) beam('#6d6a66', at(street, s, TOP + 0.1, line), at(street, s + 0.8, high, line), 0.018)
    if (s > 17) beam('#6d6a66', at(street, s, TOP, line - 1.7), at(street, s, deck + 2, line - 0.05), 0.022)
  }
  for (let i = 0; i < 19; i++) {
    const [a, b] = [17 + i * 0.83, 17.8 + i * 0.83]
    box('paint', i % 4 === 1 ? '#a5785a' : '#d9d4c8', street, a, b + 0.03, deck + 0.98, deck + 1.1, line - 0.03, line + 0.05, SNOW)
    box('paint', i % 5 === 2 ? '#a5785a' : '#d9d4c8', street, a, b + 0.03, deck + 0.46, deck + 0.6, line - 0.03, line + 0.05, SNOW)
  }
  box('paint', '#a3303a', street, 10, 17, deck + 0.3, deck + 0.42, line - 0.03, line + 0.05, SNOW)
  box('paint', '#a8a49c', street, 10, 17, deck + 0.7, deck + 0.75, line - 0.03, line + 0.02, SNOW)
  ;['#e0cf62', '#d99a4a', '#cdbfd8', '#b85a86', '#a3303a', '#cdbfd8', '#4a7ab0', '#e0cf62'].forEach((tone, i) => {
    const s = 11.4 + i * 2.7
    const y = s > 17 ? deck + 0.53 : deck + 0.36
    poly('paint', [at(street, s, y - 0.17, line + 0.08), at(street, s + 0.32, y, line + 0.08), at(street, s, y + 0.17, line + 0.08)], tone)
  })

  const outlines = (pts: number[][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const crescent = new THREE.Shape()
  crescent.absellipse(0.62, 0.8, 0.64, 0.8, 2.62, -2.62, true, 0)
  crescent.absellipse(0.62, 0.8, 0.27, 0.42, -2.3, 2.3, false, 0)
  const bowl = outlines([[0.05, 0], [0.42, 0], [0.42, 0.5], [0.75, 0.5]])
  bowl.absarc(0.75, 1.05, 0.55, -Math.PI / 2, Math.PI / 2, false)
  bowl.lineTo(0.05, 1.6)
  const eye = new THREE.Path()
  eye.moveTo(0.42, 0.84)
  eye.absarc(0.74, 1.05, 0.21, -Math.PI / 2, Math.PI / 2, false)
  eye.lineTo(0.42, 1.26)
  bowl.holes.push(eye)
  const peak = outlines([[-0.08, 0], [0.32, 0], [0.43, 0.32], [0.87, 0.32], [0.98, 0], [1.38, 0], [0.86, 1.6], [0.44, 1.6]])
  peak.holes.push(new THREE.Path([[0.53, 0.62], [0.65, 1.02], [0.77, 0.62]].map(([x, y]) => new THREE.Vector2(x, y))))
  const glyphs: [number, THREE.Shape[]][] = [
    [18, [outlines([[0.3, 0.05], [1, 0.05], [1, 0.32], [0.3, 0.32]])]],
    [19.6, [crescent, outlines([[0.3, 0.66], [0.95, 0.66], [0.95, 0.94], [0.3, 0.94]])]],
    [22.3, [outlines([[0, 0], [0.4, 0], [0.4, 0.55], [0.55, 0.7], [0.9, 0], [1.36, 0], [0.82, 0.96], [1.34, 1.6], [0.88, 1.6], [0.4, 1], [0.4, 1.6], [0, 1.6]])]],
    [25, [bowl]],
    [27.7, [peak]],
    [30.4, [outlines([[0, 0], [0.4, 0], [0.4, 0.6], [0.9, 0.6], [0.9, 0], [1.3, 0], [1.3, 1.6], [0.9, 1.6], [0.9, 0.96], [0.4, 0.96], [0.4, 1.6], [0, 1.6]])]],
    [32, [outlines([[0.1, 0.05], [0.8, 0.05], [0.8, 0.32], [0.1, 0.32]])]],
  ]
  for (const [middle, shapes] of glyphs) for (const shape of shapes) {
    const cut = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: false, curveSegments: 9 }).getAttribute('position')
    for (let i = 0; i < cut.count; i += 3) poly('letters', [0, 1, 2].map((k): Vec => at(street, middle - 0.65 + cut.getX(i + k), deck + 1.12 + cut.getY(i + k) * 1.06, line - 0.12 + cut.getZ(i + k))))
  }
  for (const s of [19, 22.4, 25.4, 27.4, 30.5]) box('paint', SNOW, street, s - 0.1, s + 0.25, deck + 1.1, deck + 1.15, line - 0.14, line + 0.12)
  build(root)

  solid([[0, V], [U, V], [U, W], [0, W]], -5, TOP + 0.1)
  solid(ring.slice(1, 6), -4, LOW + 0.14)
  solid([[28.22, W], [34, W], [34, -22.6], [28.22, -22.6]], -4, LOW + 0.14)
  solid([[2, V], [7.4, V], [7.4, V + 2.5], [2, V + 2.2]], shed - 1, shed + 2.2)
  if (LOOK.lamps) lamps.push(
    { at: place(47, -7.6, 3.6), power: 60, reach: 15, tone: [1, 0.8, 0.55] },
    { at: place(37, 6, 3.6), power: 34, reach: 12, tone: [1, 0.8, 0.55] },
    { at: place(25, 6, 9), power: 60, reach: 16, tone: [1, 0.16, 0.1] },
  )

  fresh()
  const stand = new THREE.Group()
  const ground = height(OBELISK[0], OBELISK[1])
  const turn = Math.atan2(0.515, -0.857)
  stand.position.set(OBELISK[0], ground, OBELISK[1])
  stand.rotation.y = -turn
  const square = (r: number) => [[-r, r], [r, r], [r, -r], [-r, -r]]
  const tier = (kind: 'paint' | 'still', color: string, r0: number, r1: number, y0: number, y1: number) => square(1).forEach((a, i) => {
    const b = square(1)[(i + 1) % 4]
    const corners: Vec[] = [[a[0] * r0, y0, a[1] * r0], [b[0] * r0, y0, b[1] * r0], [b[0] * r1, y1, b[1] * r1], [a[0] * r1, y1, a[1] * r1]]
    if (kind === 'still') stamp('still', [0, 566, 440, 458], corners)
    else poly('paint', corners, color)
  })
  const lid = (r: number, y: number, color: string) => poly('paint', square(r).map(([x, z]): Vec => [x, y, z]), color)
  tier('paint', '#131416', 0.86, 0.86, -0.4, 0.34)
  tier('paint', '#202225', 0.86, 0.8, 0.34, 0.4)
  tier('paint', '#131416', 0.8, 0.8, 0.4, 0.52)
  tier('paint', '#26282b', 0.8, 0.7, 0.52, 0.6)
  lid(0.86, 0.341, '#202225')
  lid(0.7, 0.6, '#26282b')
  tier('still', '', 0.64, 0.4, 0.6, 4.7)
  tier('paint', '#8d8e8a', 0.43, 0.43, 4.7, 4.98)
  tier('paint', SNOW, 0.43, 0.3, 4.98, 5.06)
  lid(0.3, 5.06, SNOW)
  const lean = (y: number) => 0.64 - ((y - 0.6) / 4.1) * 0.24
  stamp('still', [1540, 0, 504, 504], [[-0.31, 1.72, lean(1.72) + 0.05], [0.31, 1.72, lean(1.72) + 0.05], [0.31, 2.34, lean(2.34) + 0.05], [-0.31, 2.34, lean(2.34) + 0.05]])
  stamp('still', [446, 566, 440, 458], [[0.36, 1.6, -lean(1.6) - 0.004], [-0.36, 1.6, -lean(1.6) - 0.004], [-0.36, 2.35, -lean(2.35) - 0.004], [0.36, 2.35, -lean(2.35) - 0.004]])
  for (const [x0, x1, y0, y1] of [[-0.32, 0.32, 1.7, 1.72], [-0.32, 0.32, 2.34, 2.36]]) {
    const f = face([x0, 0], [x1, 0])
    box('paint', '#18241e', f, 0, f.long, y0, y1, lean(y0) - 0.03, lean(y0) + 0.05)
  }
  for (const s of [-0.31, 0.31]) {
    const rim: Vec[] = [[s, 1.72, lean(1.72)], [s, 1.72, lean(1.72) + 0.05], [s, 2.34, lean(2.34) + 0.05], [s, 2.34, lean(2.34)]]
    poly('paint', s < 0 ? rim : rim.reverse(), '#18241e')
  }
  beam('#8d8e8a', [0, 5, 0], [0, 5.2, 0], 0.03)
  const star = Array.from({ length: 10 }, (_, i): [number, number] => {
    const r = i % 2 ? 0.155 : 0.39
    return [Math.sin((i / 5) * Math.PI) * r, 5.5 + Math.cos((i / 5) * Math.PI) * r]
  })
  star.forEach(([x, y], i) => {
    const [p, q] = star[(i + 1) % 10]
    poly('paint', [[0, 5.5, 0.11], [p, q, 0], [x, y, 0]], i % 2 ? '#b9bcc0' : '#8f9398')
    poly('paint', [[0, 5.5, -0.11], [x, y, 0], [p, q, 0]], i % 2 ? '#8f9398' : '#b9bcc0')
  })
  const drop = (x: number, z: number) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    return height(OBELISK[0] + x * c - z * s, OBELISK[1] + x * s + z * c) - ground
  }
  const posts = [[-2.2, 2.2], [0, 2.2], [2.2, 2.2], [2.2, 0], [2.2, -2.2], [0, -2.2], [-2.2, -2.2], [-2.2, 0]]
  posts.forEach(([x, z], i) => {
    const [p, q] = posts[(i + 1) % 8]
    const [a, b] = [drop(x, z), drop(p, q)]
    beam('#17181a', [x, a - 0.3, z], [x, a + 0.62, z], 0.075, 8)
    beam('#26282b', [x, a + 0.58, z], [x, a + 0.64, z], 0.095, 8)
    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * 2 * Math.PI
      const next = ((k + 1) / 6) * 2 * Math.PI
      poly('paint', [[x + Math.cos(next) * 0.08, a + 0.64, z + Math.sin(next) * 0.08], [x + Math.cos(angle) * 0.08, a + 0.64, z + Math.sin(angle) * 0.08], [x, a + 0.76, z]], SNOW)
    }
    const link = (k: number): Vec => [x + (p - x) * k, a + (b - a) * k + 0.5 - 0.22 * (1 - (2 * k - 1) ** 2), z + (q - z) * k]
    for (let k = 0; k < 8; k++) beam('#202225', link(k / 8), link((k + 1) / 8), k % 2 ? 0.014 : 0.021, 4)
    const c = place(0, 0)
    c.set(x, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn)
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.4, 0.09).setTranslation(OBELISK[0] + c.x, ground + a + 0.3, OBELISK[1] + c.z))
  })
  const bloom = (x: number, y: number, z: number, r: number, color: string) => {
    for (let k = 0; k < 5; k++) {
      const [a, b] = [(k / 5) * 2 * Math.PI, ((k + 1) / 5) * 2 * Math.PI]
      const [p, q]: Vec[] = [[x + Math.cos(b) * r, y + Math.sin(b) * r, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z]]
      poly('paint', [q, p, [x, y, z + r * 0.8]], color)
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 2 * Math.PI
    const [x, y, z] = [-0.22 + Math.sin(a) * 0.27, 0.62 + Math.cos(a) * 0.38, 0.92 - Math.cos(a) * 0.05]
    for (const [near, far, tone] of [[-0.12, 0.3, '#1c4428'], [0.14, 0.42, '#2c6038']] as const) poly('paint', [[-0.22 + Math.sin(a + far) * 0.22, 0.62 + Math.cos(a + far) * 0.32, z + 0.03], [-0.22 + Math.sin(a + near) * 0.37, 0.62 + Math.cos(a + near) * 0.49, z], [-0.22 + Math.sin(a - 0.25) * 0.2, 0.62 + Math.cos(a - 0.25) * 0.3, z]], tone)
    if (i % 2) bloom(x, y, z + 0.03, 0.058, i % 4 === 1 ? '#c41a22' : '#e8e4da')
  }
  const badge = Array.from({ length: 10 }, (_, i): Vec => {
    const r = i % 2 ? 0.09 : 0.22
    return [-0.22 + Math.sin((i / 5) * Math.PI) * r, 0.62 + Math.cos((i / 5) * Math.PI) * r, 0.95]
  })
  badge.forEach((p, i) => poly('paint', [[-0.22, 0.62, 1], badge[(i + 1) % 10], p], i % 2 ? '#c8161e' : '#a50f17'))
  for (let i = 0; i < 9; i++) {
    const [x, z] = [0.22 + (i % 5) * 0.13, 0.98 + Math.floor(i / 5) * 0.14]
    const y = drop(x, z) + 0.16 + (i % 3) * 0.05
    bloom(x, y, z, 0.075, i % 4 === 3 ? '#e8e4da' : '#cf1822')
    beam('#2c5a34', [x, y, z], [x + 0.05, y - 0.16, z - 0.08], 0.008, 3)
  }
  build(stand)
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.86, 0.5, 0.86).setTranslation(OBELISK[0], ground + 0.05, OBELISK[1]).setRotation(stand.quaternion))
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.6, 2.4, 0.6).setTranslation(OBELISK[0], ground + 2.6, OBELISK[1]).setRotation(stand.quaternion))
}
