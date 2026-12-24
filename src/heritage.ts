import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { lamps } from './lamps'
import { LOOK } from './looks'
import map from './map.json'
import { fronts, SHOPS } from './shops'
import { height } from './terrain'

export const OFFICE = 51155987
export const SCHOOL = 51063124

type Kind = 'plaster' | 'brick' | 'stone' | 'pebble' | 'slate' | 'snow' | 'glass' | 'print'
type Point = [number, number]
type Side = { x: number; z: number; turn: number; len: number }
type Hole = { x: number; y: number; w: number; h: number }
type Quad = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const wobble = (x: number, z: number) => Math.sin(x * 1.7 + z * 0.9) * 0.4 + Math.sin(x * 0.6 - z * 2.3 + 1.7) * 0.35 + Math.sin(x * 4.1 + z * 3.3) * 0.25
const ROOMS = { film: 0, filmLit: 1, dim: 2, lace: 3, laceLit: 4, bars: 5, amber: 6, lamp: 7 }
const PRINTS = { club: [0, 0, 1024, 228], left: [0, 240, 640, 128], right: [0, 380, 640, 128], grib: [660, 240, 360, 100], kos: [660, 350, 360, 130], office: [0, 520, 360, 230], school: [380, 520, 300, 230], poster: [700, 500, 200, 330] }

export function createHeritage(scene: THREE.Scene, world: RAPIER.World) {
  let seed = 1827
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const paint = (w: number, h: number, metres: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    if (metres) t.wrapS = t.wrapT = THREE.RepeatWrapping
    if (metres) t.repeat.setScalar(1 / metres)
    t.anisotropy = 16
    t.onUpdate = () => { c.width = c.height = 0 }
    return t
  }
  const blots = (g: CanvasRenderingContext2D, count: number, ink: string, strength: number) => {
    for (let i = 0; i < count; i++) {
      const [x, y, r, alpha] = [random() * 1024, random() * 1024, 20 + random() * 120, random() * strength]
      for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
        if (x + dx + r < 0 || x + dx - r > 1024 || y + dy + r < 0 || y + dy - r > 1024) continue
        const blot = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        blot.addColorStop(0, `rgba(${ink},${alpha})`)
        blot.addColorStop(1, `rgba(${ink},0)`)
        g.fillStyle = blot
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
  const grit = (g: CanvasRenderingContext2D, count: number, dark: string, light: string, alpha: number) => {
    for (let i = 0; i < count; i++) {
      g.fillStyle = `rgba(${i % 2 ? dark : light},${random() * alpha})`
      g.fillRect(random() * 1024, random() * 1024, 2 + random() * 5, 1 + random() * 3)
    }
  }
  const bricks = paint(1024, 1024, 2, (g) => {
    g.fillStyle = '#b4b0ae'
    g.fillRect(0, 0, 1024, 1024)
    for (let row = 0; row < 26; row++) for (let i = 0; i < 9; i++) {
      const tone = 226 + random() * 29
      g.fillStyle = `rgb(${tone},${tone},${tone})`
      g.fillRect(i * 128 - (row % 2) * 64 + 3 + random() * 2, row * 39.385 + 3 + random() * 1.5, 121 - random() * 3, 33.5 - random() * 2)
    }
    blots(g, 60, '60,50,50', 0.13)
    grit(g, 7000, '70,60,60', '255,255,255', 0.14)
  })
  const boulders = paint(1024, 1024, 2.4, (g) => {
    const [high, wide] = [1024 / 12, 1024 / 6]
    g.fillStyle = '#85878b'
    g.fillRect(0, 0, 1024, 1024)
    for (let row = 0; row < 12; row++) for (let i = 0; i < 7; i++) {
      const tone = 184 + random() * 30
      const [x, y] = [i * wide - (row % 2) * wide * 0.5, row * high]
      const face = g.createLinearGradient(0, y, 0, y + high)
      face.addColorStop(0, `rgb(${tone + 16},${tone + 16},${tone + 18})`)
      face.addColorStop(0.3, `rgb(${tone},${tone},${tone + 2})`)
      face.addColorStop(1, `rgb(${tone - 20},${tone - 20},${tone - 18})`)
      g.fillStyle = face
      g.fillRect(x + 4, y + 4, wide - 8, high - 8)
      for (let k = 0; k < 10; k++) {
        g.fillStyle = `rgba(${k % 2 ? '70,70,74' : '255,255,255'},${random() * 0.2})`
        g.fillRect(x + 8 + random() * (wide - 70), y + 8 + random() * (high - 26), 14 + random() * 44, 3 + random() * 9)
      }
    }
    grit(g, 5000, '70,70,74', '255,255,255', 0.12)
  })
  const panes = [0, 1].map((late) => paint(2048, 512, 0, (g) => {
    for (let i = 0; i < 8; i++) {
      g.save()
      g.translate(i * 256, 0)
      g.beginPath()
      g.rect(0, 0, 256, 512)
      g.clip()
      const lit = [1, 4, 6].includes(i)
      const air = g.createLinearGradient(0, 0, 0, 512)
      const [high, low] = late ? (lit ? ['#8a5522', '#ffc67a'] : ['#040404', '#0a0806']) : ['#1b232b', '#36424c']
      air.addColorStop(0, high)
      air.addColorStop(0.6, low)
      air.addColorStop(1, high)
      g.fillStyle = air
      g.fillRect(0, 0, 256, 512)
      if (i < 2) {
        g.fillStyle = late ? (lit ? '#e0a458' : '#080706') : '#a9b0ac'
        g.fillRect(0, 172, 256, 340)
        for (let k = 0; k < 90; k++) {
          g.fillStyle = `rgba(${late ? '90,50,16' : '236,240,236'},${random() * 0.12})`
          g.fillRect(random() * 256, 172 + random() * 330, 10 + random() * 40, 6 + random() * 50)
        }
      }
      if (i > 2 && i < 6) for (const s of [0, 1]) for (let k = 0; k < 15; k++) {
        const x = s ? 256 - k * 8 : k * 8
        g.fillStyle = late ? `rgba(${lit ? '255,222,168' : '18,14,10'},${0.14 + (k % 3) * 0.1})` : `rgba(216,222,224,${0.2 + (k % 3) * 0.13})`
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x + (s ? -9 : 9), 0)
        g.lineTo(x + (s ? 18 : -18) * (k / 15), 512)
        g.lineTo(x + (s ? 7 : -7), 512)
        g.fill()
      }
      if (i > 2 && i < 6) {
        g.strokeStyle = late ? 'rgba(26,18,12,.8)' : 'rgba(206,208,206,.75)'
        g.lineWidth = 3.5
        for (let row = 0; row < 6; row++) for (let k = 0; k < 4; k++) {
          g.beginPath()
          g.arc(32 + k * 64, row * 85 + 43, 32, (k + row) % 2 ? 0 : Math.PI, (k + row) % 2 ? Math.PI : 0)
          g.stroke()
        }
      }
      if (i === 6 && !late) {
        g.fillStyle = 'rgba(108,66,48,.75)'
        g.fillRect(0, 0, 256, 512)
      }
      if (i === 7) {
        g.fillStyle = late ? '#ffdca0' : '#e8dcc0'
        g.fillRect(0, 0, 256, 512)
      }
      g.restore()
    }
  }))
  const [right, left] = SHOPS['улица Грибоедова 9']
  const prints = paint(1024, 1024, 0, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const plate = (name: keyof typeof PRINTS, back: string, edge: string) => {
      const [x, y, w, h] = PRINTS[name]
      g.fillStyle = back
      g.fillRect(x, y, w, h)
      g.strokeStyle = edge
      g.lineWidth = 6
      g.strokeRect(x + 5, y + 5, w - 10, h - 10)
    }
    const line = (text: string, ink: string, size: number, x: number, y: number, wide: number, font = 'Oswald') => {
      g.fillStyle = ink
      g.font = `600 ${size}px "${font}", Arial, sans-serif`
      g.fillText(text, x, y, wide)
    }
    plate('club', '#e8ecf0', '#e8ecf0')
    const sky = g.createLinearGradient(0, 60, 0, 228)
    sky.addColorStop(0, 'rgba(60,124,190,0)')
    sky.addColorStop(0.55, '#3f82bf')
    sky.addColorStop(1, '#215f9e')
    g.fillStyle = sky
    g.fillRect(0, 60, 1024, 168)
    g.save()
    g.transform(1, 0, -0.16, 1, 20, 0)
    g.lineWidth = 14
    g.strokeStyle = '#f6f4f0'
    g.font = '132px "Russo One", Arial, sans-serif'
    g.strokeText('Чкаловский', 560, 82, 760)
    line('Чкаловский', '#7c2a26', 132, 560, 82, 760, 'Russo One')
    g.restore()
    line('СПОРТИВНО-ТЕХНИЧЕСКИЙ КЛУБ', '#ffffff', 52, 512, 190, 960)
    g.fillStyle = '#7c2a26'
    g.beginPath()
    g.moveTo(40, 20)
    g.lineTo(150, 20)
    g.lineTo(150, 92)
    g.lineTo(95, 146)
    g.lineTo(40, 92)
    g.fill()
    g.fillStyle = '#e8ecf0'
    g.fillRect(88, 30, 14, 88)
    g.fillRect(56, 56, 78, 14)
    for (const [name, shop] of [['left', left], ['right', right]] as const) {
      plate(name, shop[1], 'rgba(255,255,255,.5)')
      line(shop[0], shop[2], 84, 320, (name === 'left' ? 240 : 380) + 68, 570, 'Russo One')
    }
    plate('grib', '#1f4f9c', '#ffffff')
    line('улица Грибоедова', '#ffffff', 36, 800, 292, 230)
    line('9', '#ffffff', 70, 966, 292, 60)
    plate('kos', '#f2f3f2', '#24406e')
    line('улица', '#24406e', 34, 780, 386, 200)
    line('Косарева', '#24406e', 50, 780, 438, 200)
    g.fillStyle = '#24406e'
    g.fillRect(898, 350, 122, 130)
    line('1А', '#ffffff', 74, 958, 418, 100)
    plate('office', '#8d9296', '#60666a')
    line('КОНТОРА', '#23282c', 40, 180, 562, 320)
    line('НИЖНЕ-ИСЕТСКОГО', '#23282c', 34, 180, 606, 320)
    line('ЖЕЛЕЗОДЕЛАТЕЛЬНОГО', '#23282c', 34, 180, 646, 320)
    line('ЗАВОДА', '#23282c', 34, 180, 684, 320)
    line('1-я половина XIX в.', '#23282c', 28, 180, 722, 320)
    plate('school', '#1d2230', '#8d8258')
    line('ЗДАНИЕ', '#d8c890', 40, 530, 566, 260)
    line('УЧИЛИЩА', '#d8c890', 48, 530, 624, 260)
    line('1914 г.', '#d8c890', 44, 530, 692, 260)
    plate('poster', '#a3211c', '#e4b84a')
    line('КАФЕ', '#ffd98a', 62, 800, 560, 170, 'Russo One')
    line('БАР', '#ffd98a', 62, 800, 626, 170, 'Russo One')
    g.fillStyle = '#e4b84a'
    g.fillRect(730, 672, 140, 6)
    line('ОБЕДЫ', '#ffffff', 40, 800, 720, 160)
    line('БАНКЕТЫ', '#ffffff', 40, 800, 776, 160)
  })
  const snowy = paint(1024, 1024, 5, (g) => {
    g.fillStyle = '#f1f3f7'
    g.fillRect(0, 0, 1024, 1024)
    blots(g, 90, '196,206,224', 0.3)
    grit(g, 9000, '190,202,222', '255,255,255', 0.3)
  })
  const kit: Record<Kind, THREE.MeshStandardMaterial> = {
    plaster: new THREE.MeshStandardMaterial({ roughness: 0.9, map: paint(1024, 1024, 5, (g) => {
      g.fillStyle = '#f3f1ee'
      g.fillRect(0, 0, 1024, 1024)
      blots(g, 80, '130,112,96', 0.12)
      blots(g, 50, '255,255,255', 0.3)
      grit(g, 9000, '110,100,92', '255,255,255', 0.1)
    }) }),
    brick: new THREE.MeshStandardMaterial({ roughness: 0.72, map: bricks, bumpMap: bricks, bumpScale: 1.4 }),
    stone: new THREE.MeshStandardMaterial({ roughness: 0.93, map: boulders }),
    pebble: new THREE.MeshStandardMaterial({ roughness: 0.9, map: paint(1024, 1024, 1.6, (g) => {
      g.fillStyle = '#34332f'
      g.fillRect(0, 0, 1024, 1024)
      for (let i = 0; i < 620; i++) {
        const [x, y, rx, ry, turn, tone] = [random() * 1024, random() * 1024, 18 + random() * 20, 14 + random() * 13, random() * 3, 96 + random() * 90]
        for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) for (const [k, shade] of [[1, 0.45], [0.86, 0.85], [0.5, 1.08]]) {
          g.fillStyle = `rgb(${tone * shade},${tone * shade * 0.98},${tone * shade * 0.9})`
          g.beginPath()
          g.ellipse(x + dx, y + dy - (1 - k) * 8, rx * k, ry * k, turn, 0, 7)
          g.fill()
        }
      }
    }) }),
    slate: new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(1024, 1024, 4.8, (g) => {
      for (let i = 0; i < 32; i++) {
        const wave = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0)
        for (const [k, tone] of [[0, '#55575a'], [0.35, '#94958f'], [0.6, '#a2a29c'], [1, '#55575a']] as const) wave.addColorStop(k, tone)
        g.fillStyle = wave
        g.fillRect(i * 32, 0, 33, 1024)
      }
      blots(g, 40, '40,42,38', 0.3)
    }) }),
    snow: new THREE.MeshStandardMaterial({ roughness: 0.92, map: snowy }),
    glass: new THREE.MeshStandardMaterial({ roughness: 0.14, metalness: 0.1, map: panes[0], emissiveMap: panes[1], emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 1 : 0.1 }),
    print: new THREE.MeshStandardMaterial({ roughness: 0.5, map: prints, emissiveMap: prints, emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 0.14 : 0.02 }),
  }
  for (const material of Object.values(kit)) {
    material.vertexColors = true
    material.defines!.CLEAN = ''
  }

  const raise = (id: number, first: number, last: number, step: number, floor: number) => {
    const { pts } = map.buildings.find((b) => b.id === id)!
    const [from, to] = [pts[first], pts[last]]
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0])
    const group = new THREE.Group()
    group.position.set(from[0], floor, from[1])
    group.rotation.y = -angle
    group.updateMatrixWorld(true)
    scene.add(group)
    const outline = pts.map((_, i) => {
      const [x, z] = pts[(first + i * step + pts.length) % pts.length]
      const p = group.worldToLocal(V(x, floor, z))
      return [p.x, p.z] as Point
    })
    const parts = new Map<Kind, THREE.BufferGeometry[]>()
    const place = (x: number, y: number, z: number, side?: Side) => {
      const p = V(x, y, z)
      if (side) p.applyAxisAngle(V(0, 1, 0), side.turn).add(V(side.x, 0, side.z))
      return p
    }
    const ground = (x: number, z: number, side?: Side) => {
      const p = group.localToWorld(place(x, 0, z, side))
      return height(p.x, p.z) - floor
    }
    const put = (kind: Kind, color: number, source: THREE.BufferGeometry, side?: Side) => {
      const geometry = source.index ? source.toNonIndexed() : source
      if (side) geometry.rotateY(side.turn).translate(side.x, 0, side.z)
      const p = geometry.getAttribute('position')
      const tone = new THREE.Color(color)
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, () => [tone.r, tone.g, tone.b]).flat(), 3))
      if (kind !== 'glass' && kind !== 'print') {
        const uv = new Float32Array(p.count * 2)
        const [a, b, c] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)]
        for (let i = 0; i < p.count; i += 3) {
          a.fromBufferAttribute(p, i)
          b.fromBufferAttribute(p, i + 1).sub(a)
          c.fromBufferAttribute(p, i + 2).sub(a)
          b.cross(c)
          const [nx, ny, nz] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)]
          for (let k = i; k < i + 3; k++) uv.set(ny > nx && ny > nz ? (nx > nz ? [p.getZ(k), p.getX(k)] : [p.getX(k), p.getZ(k)]) : nx > nz ? [p.getZ(k), p.getY(k)] : [p.getX(k), p.getY(k)], k * 2)
        }
        geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      }
      if (!parts.has(kind)) parts.set(kind, [])
      parts.get(kind)!.push(geometry)
    }
    const sheet = (quads: Quad[], crease = 0) => {
      const [at, normal] = [[] as number[], [] as number[]]
      for (const [a, b, c, d, n] of quads) {
        const way = c.clone().sub(a).cross(d.clone().sub(b)).dot(n) > 0
        for (const [p, q, r] of way ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]]) {
          const face = q.clone().sub(p).cross(r.clone().sub(p))
          if (face.lengthSq() < 1e-10) continue
          face.normalize()
          for (const v of [p, q, r]) {
            at.push(v.x, v.y, v.z)
            normal.push(face.x, face.y, face.z)
          }
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
      return crease ? toCreasedNormals(geometry, crease) : geometry
    }
    const box = (kind: Kind, color: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, side?: Side) => put(kind, color, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), side)
    const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, side?: Side) => {
      const p = group.localToWorld(place((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, side))
      const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (side?.turn ?? 0) - angle)
      world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(p.x, p.y, p.z).setRotation(turn))
    }
    const rod = (color: number, a: THREE.Vector3, b: THREE.Vector3, radius: number) => put('plaster', color, new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2))
    const sides = outline.map(([x, z], i): Side => {
      const [bx, bz] = outline[(i + 1) % outline.length]
      return { x, z, turn: Math.atan2(z - bz, bx - x), len: Math.hypot(bx - x, bz - z) }
    })
    const wall = (kind: Kind, color: number, side: Side, x0: number, x1: number, y0: number, y1: number, holes: Hole[] = [], depth = 0.2) => {
      const cut = (all: number[]) => all.sort((a, b) => a - b).filter((v, i) => !i || v - all[i - 1] > 1e-4)
      const xs = cut([x0, x1, ...holes.flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2])])
      const ys = cut([y0, y1, ...holes.flatMap((h) => [h.y, h.y + h.h])])
      const quads: Quad[] = []
      for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
        const [x, y] = [(xs[i] + xs[i - 1]) / 2, (ys[j] + ys[j - 1]) / 2]
        if (holes.some((h) => Math.abs(x - h.x) < h.w / 2 && y > h.y && y < h.y + h.h)) continue
        quads.push([V(xs[i - 1], ys[j - 1], 0), V(xs[i], ys[j - 1], 0), V(xs[i], ys[j], 0), V(xs[i - 1], ys[j], 0), V(0, 0, 1)])
      }
      for (const h of holes) {
        for (const s of [-1, 1]) quads.push([V(h.x + (s * h.w) / 2, h.y, 0), V(h.x + (s * h.w) / 2, h.y + h.h, 0), V(h.x + (s * h.w) / 2, h.y + h.h, -depth), V(h.x + (s * h.w) / 2, h.y, -depth), V(-s, 0, 0)])
        for (const [y, s] of [[h.y, 1], [h.y + h.h, -1]]) quads.push([V(h.x - h.w / 2, y, 0), V(h.x + h.w / 2, y, 0), V(h.x + h.w / 2, y, -depth), V(h.x - h.w / 2, y, -depth), V(0, s, 0)])
      }
      put(kind, color, sheet(quads), side)
    }
    const mitres = (path: Point[]) => path.map((p, i) => {
      const [o, q] = [path[(i + path.length - 1) % path.length], path[(i + 1) % path.length]]
      const [a, b] = [[p[0] - o[0], p[1] - o[1]], [q[0] - p[0], q[1] - p[1]]].map(([x, z]) => [-z / Math.hypot(x, z), x / Math.hypot(x, z)])
      const k = 1 / (1 + a[0] * b[0] + a[1] * b[1])
      return [(a[0] + b[0]) * k, (a[1] + b[1]) * k]
    })
    const ring = (kind: Kind, color: number, path: Point[], profile: Point[]) => {
      const way = mitres(path)
      const quads: Quad[] = []
      path.forEach((p, i) => {
        const j = (i + 1) % path.length
        const q = path[j]
        const long = Math.hypot(q[0] - p[0], q[1] - p[1])
        const out = [(p[1] - q[1]) / long, (q[0] - p[0]) / long]
        for (let k = 1; k < profile.length; k++) {
          const [[o0, y0], [o1, y1]] = [profile[k - 1], profile[k]]
          const at = (e: number, o: number, y: number) => V(path[e][0] + way[e][0] * o, y, path[e][1] + way[e][1] * o)
          const n = V(out[0] * (y1 - y0), o0 - o1, out[1] * (y1 - y0)).normalize()
          quads.push([at(i, o0, y0), at(j, o0, y0), at(j, o1, y1), at(i, o1, y1), n])
        }
      })
      put(kind, color, sheet(quads))
    }
    const drift = (x0: number, x1: number, z0: number, z1: number, y: number, thick: number, side?: Side) => {
      const count = Math.max(2, Math.min(24, Math.round((x1 - x0) / 0.45)))
      const quads: Quad[] = []
      const rows: Point[] = [[0, 0.9], [0.5, 1], [0.86, 0.72], [1, 0]]
      const at = (i: number, k: number) => {
        const x = x0 + ((x1 - x0) * i) / count
        const own = thick * (0.8 + wobble(x * 2 + (side?.x ?? 0), z0 + (side?.z ?? 0)) * 0.35) * (i && i < count ? 1 : 0.35)
        return V(x, y + own * rows[k][1], z0 + (z1 - z0) * rows[k][0])
      }
      for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) quads.push([at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), V(0, 1, 0.4)])
      for (const [i, s] of [[0, -1], [count, 1]]) for (let k = 0; k < 3; k++) quads.push([at(i, k), at(i, k + 1), at(i, k + 1).setY(y), at(i, k).setY(y), V(s, 0, 0)])
      put('snow', 0xe6ebf2, sheet(quads, 1.1), side)
    }
    const pane = (x: number, y: number, w: number, h: number, z: number, tile: keyof typeof ROOMS, side?: Side) => {
      const geometry = new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, z)
      const uv = geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setX(i, (ROOMS[tile] + 0.02 + uv.getX(i) * 0.96) / 8)
      put('glass', 0xffffff, geometry, side)
    }
    const sign = (name: keyof typeof PRINTS, x: number, y: number, w: number, z: number, side?: Side) => {
      const [u, v, wide, tall] = PRINTS[name]
      const h = (w * tall) / wide
      box('plaster', 0x8d9296, x - w / 2 - 0.02, x + w / 2 + 0.02, y - h / 2 - 0.02, y + h / 2 + 0.02, z - 0.05, z - 0.004, side)
      const geometry = new THREE.PlaneGeometry(w, h).translate(x, y, z)
      const uv = geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * wide) / 1024, 1 - (v + (1 - uv.getY(i)) * tall) / 1024)
      put('print', 0xffffff, geometry, side)
    }
    const roof = (path: Point[], hips: Point[][], eaves: number, pitch: number, over: number, cell: number, thick: number) => {
      const gap = ([x, z]: Point, shape: Point[]) => shape.reduce((least, [ax, az], i) => {
        const [bx, bz] = shape[(i + 1) % shape.length]
        return Math.min(least, ((x - ax) * (bz - az) - (z - az) * (bx - ax)) / Math.hypot(bx - ax, bz - az))
      }, 1e6)
      const rise = (x: number, z: number) => eaves + Math.max(0, ...hips.map((hip) => gap([x, z], hip))) * pitch
      const top = (x: number, z: number) => rise(x, z) + thick * (1 + wobble(x * 0.5, z * 0.5) * 0.25)
      const [at, normal] = [[] as number[], [] as number[]]
      const [xs, zs] = [0, 1].map((k) => path.map((p) => p[k]))
      for (let x = Math.min(...xs); x < Math.max(...xs); x += cell) for (let z = Math.min(...zs); z < Math.max(...zs); z += cell) {
        if (Math.max(...hips.map((hip) => gap([x + cell / 2, z + cell / 2], hip))) < 0.55 + cell * 0.6) continue
        for (const [i, j] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
          const [px, pz] = [x + i * cell, z + j * cell]
          at.push(px, top(px, pz), pz)
          const n = V(top(px - 0.4, pz) - top(px + 0.4, pz), 0.8, top(px, pz - 0.4) - top(px, pz + 0.4)).normalize()
          normal.push(n.x, n.y, n.z)
        }
      }
      const field = new THREE.BufferGeometry()
      field.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      field.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      field.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
      put('snow', 0xe6ebf2, field)
      const way = mitres(path)
      const quads: Quad[] = []
      path.forEach((p, i) => {
        const j = (i + 1) % path.length
        const q = path[j]
        const count = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.55))
        const spot = (k: number, row: number) => {
          const t = k / count
          const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
          const slip = Math.max(0, wobble(x * 0.8, z * 0.8) - 0.2) * 0.3
          const [off, deep] = [[over - 0.02 - slip, 0], [over - 0.07 - slip, 0.7], [over - 0.3 - slip, 1], [-0.45, 1], [-1.5, 1]][row]
          const [px, pz] = [x + (way[i][0] * (1 - t) + way[j][0] * t) * off, z + (way[i][1] * (1 - t) + way[j][1] * t) * off]
          return V(px, eaves - off * pitch + thick * deep * (1 + wobble(px * 0.5, pz * 0.5) * 0.25), pz)
        }
        for (let k = 0; k < count; k++) for (let row = 0; row < 4; row++) quads.push([spot(k, row), spot(k + 1, row), spot(k + 1, row + 1), spot(k, row + 1), V(0, 1, 0)])
      })
      put('snow', 0xe6ebf2, sheet(quads, 1))
    }
    const finish = () => {
      for (const [kind, list] of parts) {
        const mesh = new THREE.Mesh(mergeGeometries(list), kit[kind])
        mesh.castShadow = kind !== 'glass' && kind !== 'print'
        mesh.receiveShadow = true
        group.add(mesh)
      }
    }
    return { group, outline, sides, place, ground, put, sheet, box, block, rod, wall, ring, drift, pane, sign, roof, finish }
  }

  const office = raise(OFFICE, 2, 1, -1, -9.62)
  {
    const { outline, sides, ground, put, box, block, rod, wall, ring, drift, pane, sign, roof } = office
    const [PINK, WHITE, CREAM, OCHRE, STONE, TIN] = [0xe2c4b2, 0xd9d7d3, 0xe2d2b8, 0xceb18c, 0xc0c3c8, 0x4a4e52]
    const [front] = sides
    const middle = front.len / 2
    const half = 3.62
    const windows = [-7.55, -6.05, -4.55, 4.55, 6.05, 7.55].map((x) => ({ x: middle + x, y: 0.66, w: 1.08, h: 1.86 }))
    const inner = [-2.15, 2.15].map((x) => ({ x: middle + x, y: 0.66, w: 0.92, h: 1.86 }))
    const door = { x: middle, y: 0, w: 1.3, h: 2.5 }
    const glaze = (side: Side, { x, y, w, h }: Hole, tile: keyof typeof ROOMS) => {
      pane(x, y, w, h, -0.19, tile, side)
      for (const s of [-1, 1]) box('plaster', 0xf1f1ee, x + (s * w) / 2 - (s > 0 ? 0.06 : 0), x + (s * w) / 2 + (s > 0 ? 0 : 0.06), y, y + h, -0.19, -0.13, side)
      for (const [a, b] of [[0, 0.06], [h * 0.64, h * 0.64 + 0.07], [h - 0.06, h]]) box('plaster', 0xf1f1ee, x - w / 2 + 0.06, x + w / 2 - 0.06, y + a, y + b, -0.19, -0.13, side)
      box('plaster', 0xc9cccf, x - w / 2 - 0.04, x + w / 2 + 0.04, y - 0.05, y, -0.13, 0.07, side)
      drift(x - w / 2, x + w / 2, -0.12, 0.07, y, 0.06, side)
    }
    wall('plaster', PINK, front, 0, middle - half, 0, 3.3, windows.slice(0, 3))
    wall('plaster', PINK, front, middle + half, front.len, 0, 3.3, windows.slice(3))
    wall('plaster', WHITE, front, middle - half, middle + half, 0, 3.75, [...inner, door])
    windows.forEach((hole, i) => glaze(front, hole, (['film', 'filmLit', 'film', 'dim', 'dim', 'filmLit'] as const)[i]))
    inner.forEach((hole, i) => glaze(front, hole, i ? 'filmLit' : 'dim'))
    for (const hole of [windows[3], windows[4], inner[0]]) sign('poster', hole.x, hole.y + 0.6, 0.66, -0.12, front)
    sides.slice(1).forEach((side, i) => {
      const holes = (i === 1 ? [3, 6.2, 9.4, 12.6, 15.8] : [side.len / 2 - 1.6, side.len / 2 + 1.6]).map((x) => ({ x, y: 0.75, w: 1.08, h: 1.86 }))
      wall('plaster', PINK, side, 0, side.len, 0, 3.3, holes)
      holes.forEach((hole, k) => glaze(side, hole, k === 1 ? 'filmLit' : 'film'))
    })
    ring('stone', STONE, outline, [[0.07, -2], [0.07, -0.06], [0, 0]])
    ring('plaster', WHITE, outline, [[0.015, 3.3], [0.015, 3.75]])
    for (const s of [-1, 1]) {
      const x = middle + s * (half - 0.24)
      box('plaster', WHITE, x - 0.26, x + 0.26, -1.6, 3.16, 0, 0.12)
      box('plaster', WHITE, x - 0.33, x + 0.33, 3.16, 3.3, 0, 0.19)
    }

    const [corner, far] = [outline[1], outline[2]]
    const belt: Point[] = [outline[0], [middle - half, 0], [middle - half, 2.52], [middle + half, 2.52], [middle + half, 0], corner, far, outline[3]]
    ring('plaster', CREAM, belt, [[0, 3.74], [0.08, 3.74], [0.08, 3.86], [0.2, 3.94], [0.2, 4]])
    ring('plaster', OCHRE, belt, [[0.2, 4], [0.36, 4.02], [0.36, 4.14]])
    ring('plaster', CREAM, belt, [[0.36, 4.14], [0.46, 4.2], [0.46, 4.3], [0, 4.36]])
    box('plaster', WHITE, middle - half, middle + half, 3.3, 3.76, 1.72, 2.52)
    for (const s of [-1, 1]) box('plaster', WHITE, middle + s * half - (s > 0 ? 0.7 : 0), middle + s * half + (s > 0 ? 0 : 0.7), 3.3, 3.76, 0, 1.72)
    box('plaster', 0xdad8d3, middle - half + 0.05, middle + half - 0.05, 3.7, 3.8, 0, 2.4)
    const gable = (color: number, wide: number, low: number, up: number, thick: number, z0: number, z1: number) => {
      const shape = new THREE.Shape().moveTo(-wide, low).lineTo(wide, low).lineTo(0, low + up)
      if (thick) shape.lineTo(-wide, low).holes.push(new THREE.Path().moveTo(-wide + (thick * wide) / up, low + 0.001).lineTo(0, low + up - thick).lineTo(wide - (thick * wide) / up, low + 0.001))
      put('plaster', color, new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }).translate(middle, 0, z0))
    }
    gable(WHITE, 3.9, 4.3, 1.4, 0, 0, 2.46)
    gable(CREAM, 4.08, 4.3, 1.52, 0.42, 2.46, 2.64)
    gable(OCHRE, 4.08, 4.3, 1.52, 0.3, 2.64, 2.8)
    gable(CREAM, 4.08, 4.3, 1.52, 0.17, 0.05, 2.98)
    for (const s of [-1, 1]) {
      const slope = Math.atan2(1.52, 4.08)
      const long = Math.hypot(1.52, 4.08)
      const side = { x: middle, z: 0, turn: 0, len: 0 }
      const cover = (kind: Kind, color: number, thick: number, z1: number, lift: number) => {
        const slab = new THREE.BoxGeometry(long - 0.06, thick, z1, 12, 1, 5).translate(0, thick / 2 + lift, z1 / 2)
        const p = slab.getAttribute('position')
        if (kind === 'snow') for (let i = 0; i < p.count; i++) if (p.getY(i) > thick * 0.9) p.setY(i, lift + thick * (0.75 + wobble(p.getX(i) + s * 5, p.getZ(i)) * 0.3) * (p.getZ(i) > z1 - 0.05 ? 0.6 : 1))
        slab.rotateZ(-s * slope).translate((s * 4.08) / 2, 4.3 + 0.76, 0.02)
        if (kind === 'snow') slab.computeVertexNormals()
        put(kind, color, slab, side)
      }
      cover('plaster', TIN, 0.04, 3.02, 0)
      cover('snow', 0xe6ebf2, 0.12, 2.92, 0.04)
    }

    const inset = outline.map(([x, z], i): Point => {
      const [sx, sz] = [i === 0 || i === 3 ? 1 : -1, i < 2 ? -1 : 1]
      return [x + sx * 0.36, z + sz * 0.36]
    })
    ring('plaster', WHITE, outline, [[-0.06, 4.3], [-0.06, 5.02], [-0.02, 5.05]])
    ring('plaster', TIN, outline, [[-0.02, 5.05], [0, 5.05], [0, 5.09], [-0.36, 5.12], [-0.36, 4.6]])
    ring('snow', 0xe6ebf2, outline, [[-0.03, 5.09], [-0.07, 5.15], [-0.18, 5.19], [-0.3, 5.18], [-0.36, 5.1]])
    ring('snow', 0xe6ebf2, outline, [[0.44, 4.3], [0.4, 4.36], [0.2, 4.42], [-0.06, 4.44]])
    roof(inset, [inset], 4.82, 0.24, -0.02, 0.5, 0.1)
    box('plaster', WHITE, middle - half, middle + half, 4.3, 6.5, -3.6, -0.05)
    box('plaster', TIN, middle - half - 0.1, middle + half + 0.1, 6.5, 6.56, -3.7, 0.08)
    drift(middle - half - 0.06, middle + half + 0.06, -3.68, 0.06, 6.56, 0.15)
    for (const s of [-1, 1]) {
      const x = middle + s * half
      const wing = new THREE.Shape().moveTo(0, 5).lineTo(s * 0.9, 5).quadraticCurveTo(s * 0.12, 5.1, 0, 6.05)
      put('plaster', WHITE, new THREE.ExtrudeGeometry(wing, { depth: 0.28, bevelEnabled: false, curveSegments: 6 }).translate(x, 0, -0.36))
    }
    for (const [x, z] of [[4.2, -6.4], [15.6, -5]]) {
      box('stone', 0xa06a58, x - 0.28, x + 0.28, 5, 6.9, z - 0.28, z + 0.28)
      box('plaster', TIN, x - 0.36, x + 0.36, 6.9, 6.96, z - 0.36, z + 0.36)
      drift(x - 0.34, x + 0.34, z - 0.34, z + 0.34, 6.96, 0.12)
    }

    const slab = Math.max(...[-3, 0, 3].map((x) => ground(middle + x, 2.1))) + 0.07
    box('plaster', 0x9b9994, middle - 3.9, middle + 3.9, -2.2, slab, 0, 2.75)
    block(middle - 3.9, middle + 3.9, -2.2, slab, 0, 2.75)
    for (const s of [-1, 1]) drift(middle + s * 2.45 - 1.4, middle + s * 2.45 + 1.4, 2.3, 2.74, slab, 0.12)
    for (const x of [-3.18, -1.2, 1.2, 3.18]) {
      const shaft = (color: number, points: Point[]) => put('plaster', color, new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 22).translate(middle + x, 0, 2.1))
      shaft(0x9a9b9d, [[0.415, slab], [0.412, slab + 0.72]])
      shaft(WHITE, [[0.41, slab + 0.72], [0.405, slab + 1.4], [0.385, slab + 2.2], [0.35, 2.4], [0.325, 2.94]])
      shaft(WHITE, [[0.325, 2.94], [0.36, 2.96], [0.36, 3], [0.325, 3.02], [0.33, 3.08], [0.47, 3.19]])
      box('plaster', WHITE, middle + x - 0.5, middle + x + 0.5, 3.19, 3.31, 1.6, 2.6)
      const p = office.group.localToWorld(V(middle + x, 1.2, 2.1))
      world.createCollider(RAPIER.ColliderDesc.cylinder(2.1, 0.41).setTranslation(p.x, p.y, p.z))
    }
    box('plaster', 0xa9a7a2, middle - 1.3, middle + 1.3, slab, 0, 0, 1.15)
    block(middle - 1.3, middle + 1.3, slab - 0.2, 0, 0, 1.15)
    const steps = Math.round(-ground(middle, 3.2) / 0.16)
    for (let i = 1; i < steps; i++) {
      const [y, z] = [-i * 0.16, 1.15 + (i - 1) * 0.3]
      box('plaster', i % 2 ? 0xb8b5ae : 0xaeaba4, middle - 0.76, middle + 0.76, -2.2, y, z, z + 0.3)
      block(middle - 0.76, middle + 0.76, -2.2, y, z, z + 0.3)
      for (const s of [-1, 1]) {
        box('plaster', 0x33363a, middle + s * 0.66 - 0.1, middle + s * 0.66 + 0.1, y - 0.15, y + 0.006, z + 0.02, z + 0.306)
        drift(middle + s * 0.6 - 0.14, middle + s * 0.6 + 0.14, z, z + 0.24, y, 0.07)
      }
    }
    for (const s of [-1, 1]) {
      const [x, end] = [middle + s * 0.74, 1.15 + (steps - 1) * 0.3]
      const [a, b] = [V(x, 0.92, 1.05), V(x, 1.02 - steps * 0.16, end)]
      rod(0x2a2c2f, a, b, 0.025)
      rod(0x2a2c2f, V(x, 0, 1.05), a, 0.022)
      rod(0x2a2c2f, V(x, 0.1 - steps * 0.16, end), b, 0.022)
      rod(0x2a2c2f, V(x, 0.92, 0), a, 0.025)
      const lantern = V(middle + s * 0.98, 2.66, 0.3)
      rod(0x17181a, V(lantern.x, 2.92, 0), V(lantern.x, 2.96, 0.3), 0.02)
      rod(0x17181a, V(lantern.x, 2.96, 0.3), V(lantern.x, 2.84, 0.3), 0.015)
      put('plaster', 0x17181a, new THREE.ConeGeometry(0.15, 0.12, 6).translate(lantern.x, 2.86, 0.3))
      box('plaster', 0x17181a, lantern.x - 0.06, lantern.x + 0.06, 2.5, 2.54, 0.24, 0.36)
      for (let k = 0; k < 4; k++) pane(0, 2.54, 0.15, 0.26, 0.075, 'lamp', { x: lantern.x, z: 0.3, turn: (k * Math.PI) / 2, len: 0 })
    }
    box('plaster', 0x2b1d18, door.x - 0.6, door.x + 0.6, 0, 2.42, -0.2, -0.13)
    for (const s of [-1, 1]) box('plaster', 0x3a2a24, door.x + s * 0.62 - 0.05, door.x + s * 0.62 + 0.05, 0, 2.5, -0.2, -0.06)
    box('plaster', 0x3a2a24, door.x - 0.6, door.x + 0.6, 2.42, 2.5, -0.2, -0.06)
    for (const [y0, y1] of [[0.2, 1], [1.16, 2.2]]) box('plaster', 0x38261f, door.x - 0.42, door.x + 0.42, y0, y1, -0.13, -0.11)
    box('plaster', 0xb9bcc0, door.x + 0.42, door.x + 0.48, 1, 1.2, -0.13, -0.05)
    sign('kos', front.len - 0.82, 2.62, 0.72, 0.03, front)
    sign('office', front.len - 0.82, 2.1, 0.8, 0.03, front)
    block(-0.05, front.len + 0.05, -2.2, 5.05, -10.4, 0)
    lamps.push({ at: office.group.localToWorld(V(middle, 2.7, 1)), power: 46, reach: 12, tone: [1, 0.72, 0.42] })
    office.finish()
  }

  const school = raise(SCHOOL, 0, 9, -1, -4.1)
  {
    const { group, outline, sides, ground, put, sheet, box, block, rod, wall, ring, drift, pane, sign, roof } = school
    const [RED, DEEP, WHITE, STONE, TIN] = [0x7a2433, 0x5c1a27, 0xe8e7e4, 0xdde1e8, 0x565a5e]
    const [front, street] = sides
    const [x0, x1, OUT] = [10.2, 15.7, 1.4]
    const middle = (x0 + x1) / 2
    const porch: Side = { x: 0, z: OUT, turn: 0, len: 0 }
    const blade = (side: Side, x: number, top: number, wide = 0.48, tall = 1.45) => {
      box('brick', WHITE, x - wide / 2, x + wide / 2, top - tall * 0.66, top, 0, 0.1, side)
      box('brick', WHITE, x - wide * 0.62, x + wide * 0.62, top - tall * 0.84, top - tall * 0.66, 0, 0.14, side)
      box('brick', WHITE, x - wide * 0.5, x + wide * 0.5, top - tall, top - tall * 0.84, 0, 0.09, side)
      box('plaster', 0xb9b5b2, x - wide * 0.12, x + wide * 0.12, top - tall * 0.58, top - tall * 0.22, 0.1, 0.103, side)
      box('plaster', 0xb9b5b2, x - wide * 0.2, x + wide * 0.2, top - tall * 0.48, top - tall * 0.32, 0.1, 0.104, side)
    }
    const glaze = (side: Side, { x, y, w, h }: Hole, tile: keyof typeof ROOMS, narrow = false) => {
      pane(x, y, w, h, -0.15, tile, side)
      for (const s of [-1, 1]) box('plaster', WHITE, x + (s * w) / 2 - (s > 0 ? 0.11 : 0.02), x + (s * w) / 2 + (s > 0 ? 0.02 : 0.11), y, y + h, -0.15, 0.03, side)
      box('plaster', WHITE, x - w / 2 + 0.11, x + w / 2 - 0.11, y + h - 0.11, y + h, -0.15, 0.03, side)
      box('plaster', WHITE, x - w / 2 + 0.11, x + w / 2 - 0.11, y, y + 0.07, -0.15, -0.04, side)
      if (!narrow) box('plaster', WHITE, x - 0.045, x + 0.045, y, y + h - 0.1, -0.15, -0.06, side)
      for (const [k, thick] of [[0.35, 0.05], [0.67, 0.1]]) box('plaster', WHITE, x - w / 2 + 0.1, x + w / 2 - 0.1, y + h * k, y + h * k + thick, -0.15, -0.07, side)
      const edge = w / 2 + (narrow ? 0.1 : 0.2)
      box('brick', WHITE, x - edge, x + edge, y - 0.12, y, -0.05, 0.17, side)
      box('brick', WHITE, x - edge + 0.04, x + edge - 0.04, y - 0.36, y - 0.12, 0, 0.12, side)
      for (const s of [-1, 1]) box('brick', WHITE, x + s * (edge - 0.13) - 0.09, x + s * (edge - 0.13) + 0.09, y - 0.47, y - 0.36, 0, 0.1, side)
      drift(x - edge + 0.02, x + edge - 0.02, -0.05, 0.16, y, 0.07, side)
    }
    const hole = (x: number): Hole => ({ x, y: 1, w: 1.32, h: 2.42 })

    const wings = [2, 5.15, 8.3, 17.6, 20.7, 23.8, 26.9].map(hole)
    wall('brick', RED, front, 0, x0, 0, 3.92, wings.slice(0, 3))
    wall('brick', RED, front, x1, front.len, 0, 3.92, wings.slice(3))
    wings.forEach((w, i) => glaze(front, w, (['lace', 'bars', 'laceLit', 'laceLit', 'bars', 'lace', 'bars'] as const)[i]))
    for (const x of [0.42, 3.575, 6.725, 9.85, 16.05, 19.15, 22.25, 25.35, 28.7]) blade(front, x, 3.92)

    const rows = [10.5, 13.5, 16.5, 21, 24, 27].map(hole)
    wall('brick', RED, street, 0, street.len, 0, 3.92, rows.filter((_, i) => i !== 2))
    rows.forEach((w, i) => i !== 2 && glaze(street, w, (['bars', 'lace', 'dim', 'laceLit', 'bars', 'lace'] as const)[i]))
    box('plaster', 0xd9d9d6, 15.8, 17.2, 0.95, 3.46, 0, 0.08, street)
    for (const x of [0.45, 8.9, 12, 15, 18.2, 19.5, 22.5, 25.5, 28.6, 31.8, 34.9]) blade(street, x, 3.92)
    box('plaster', 0xdadbd8, 6.6, 7.5, 2.9, 3.5, 0.12, 0.45, street)
    put('plaster', 0x6a6d70, new THREE.CylinderGeometry(0.22, 0.22, 0.02, 14).rotateX(Math.PI / 2).translate(6.95, 3.2, 0.46), street)
    drift(6.6, 7.5, 0.12, 0.44, 3.5, 0.12, street)
    sign('grib', 1.35, 2.5, 0.95, 0.04, street)

    sides.slice(2).forEach((side, k) => {
      const count = Math.floor((side.len - 0.8) / 3.3)
      const pitch = side.len / Math.max(1, count)
      const list = Array.from({ length: count }, (_, i) => hole((i + 0.5) * pitch)).filter(({ x }) => ground(x, 0.4, side) < 0.75)
      wall('brick', RED, side, 0, side.len, 0, 3.92, list)
      list.forEach((w, i) => glaze(side, w, (['lace', 'bars', 'laceLit', 'dim'] as const)[(i * 3 + k) % 4]))
      for (let i = 0; i <= count; i++) blade(side, i === 0 ? 0.35 : i === count ? side.len - 0.35 : i * pitch, 3.92)
    })
    ring('stone', STONE, outline, [[0.08, -3], [0.08, -0.08], [0, 0]])
    for (const x of [3.6, 6.8, 17.6, 20.8, 24, 27]) box('plaster', 0x1a1b1d, x - 0.14, x + 0.14, -0.3, -0.14, 0.05, 0.085)
    ring('plaster', WHITE, outline, [[0, 3.9], [0.07, 3.9], [0.07, 4.08], [0.16, 4.14], [0.16, 4.26], [0.3, 4.3]])
    const [E, PITCH, OVER] = [4.42, 0.24, 0.48]
    const plane = (off: number) => E - off * PITCH
    ring('slate', 0xffffff, outline, [[0.1, plane(OVER) - 0.06], [OVER, plane(OVER) - 0.06], [OVER, plane(OVER)], [-1.6, plane(-1.6)]])
    const [a, b, c, d, e, f, , h, i, j] = outline
    roof(outline, [
      [a, b, [b[0] + (c[0] - b[0]) * (h[1] / c[1]), h[1]], [j[0], h[1]]],
      [a, [i[0], 0], i, j],
      [[f[0], 0], b, c, [f[0], c[1]]],
      [e, [c[0] + 0.25, e[1]], c, d],
    ], E, PITCH, OVER, 0.6, 0.14)
    for (const [x, z] of [[5, -14], [24.5, -11], [23.6, -30]]) {
      const gap = Math.min(x, front.len - x, -z)
      const y = E + Math.min(gap, 4.4) * PITCH
      box('brick', 0x9a4a3c, x - 0.3, x + 0.3, y - 0.8, y + 1.5, z - 0.3, z + 0.3)
      box('plaster', TIN, x - 0.38, x + 0.38, y + 1.5, y + 1.56, z - 0.38, z + 0.38)
      drift(x - 0.36, x + 0.36, z - 0.36, z + 0.36, y + 1.56, 0.12)
    }

    const narrow = [-1.68, 1.68].map((x) => ({ x: middle + x, y: 0.95, w: 0.68, h: 2.62 }))
    const door = { x: middle, y: 0, w: 1.72, h: 3.6 }
    wall('brick', RED, porch, x0, x1, 0, 4.1, [...narrow, door])
    for (const [x, turn] of [[x0, -Math.PI / 2], [x1, Math.PI / 2]]) {
      const flank: Side = { x, z: turn < 0 ? 0 : OUT, turn, len: OUT }
      wall('brick', RED, flank, 0, OUT, 0, 4.1)
      blade(flank, turn < 0 ? OUT - 0.32 : 0.32, 4.1, 0.46, 1.5)
      box('stone', STONE, 0, OUT, -3, -0.02, -0.3, 0.09, flank)
    }
    narrow.forEach((w) => glaze(porch, w, 'bars', true))
    box('stone', STONE, x0 - 0.09, x1 + 0.09, -3, -0.02, OUT - 0.4, OUT + 0.09)
    for (const s of [-1, 1]) {
      blade(porch, middle + s * 2.42, 4.1, 0.52, 1.6)
      blade(porch, middle + s * 1.09, 4.1, 0.26, 1.5)
    }
    const cap = (y0: number, y1: number, out: number, color = WHITE) => box('plaster', color, x0 - out, x1 + out, y0, y1, -1.6, OUT + out)
    cap(4.08, 4.32, 0.08)
    cap(4.32, 4.4, 0.18)
    cap(4.4, 4.54, 0.3)
    cap(4.54, 4.58, 0.42, TIN)
    drift(x0 - 0.36, x1 + 0.36, -1.6, OUT + 0.38, 4.58, 0.12)
    box('brick', RED, x0 + 0.3, x1 - 0.3, 4.58, 5.46, OUT - 0.35, OUT - 0.05)
    box('plaster', TIN, x0 + 0.3, x1 - 0.3, 5.46, 5.5, OUT - 0.4, OUT)
    drift(x0 + 1.1, x1 - 1.1, OUT - 0.39, OUT - 0.02, 5.5, 0.11)
    for (const s of [-1, 1]) {
      const x = middle + s * 2.2
      const stack = (y0: number, y1: number, half: number, color = RED) => box('brick', color, x - half, x + half, y0, y1, OUT - 0.2 - half, OUT - 0.2 + half)
      stack(4.58, 5.5, 0.36)
      stack(5.5, 5.58, 0.41)
      stack(5.58, 5.66, 0.46)
      stack(5.66, 5.88, 0.51)
      box('plaster', DEEP, x - 0.07, x + 0.07, 4.9, 5.26, OUT + 0.155, OUT + 0.165)
      box('plaster', TIN, x - 0.57, x + 0.57, 5.88, 5.93, OUT - 0.77, OUT + 0.37)
      drift(x - 0.54, x + 0.54, OUT - 0.75, OUT + 0.35, 5.93, 0.17)
    }
    sign('club', middle, 5.12, 3.1, OUT + 0.02)
    rod(0x55585c, V(middle, 4.5, OUT + 0.3), V(middle, 5.6, OUT + 0.95), 0.03)
    put('plaster', 0x3a3d40, new THREE.SphereGeometry(0.2, 12, 8).scale(0.8, 0.45, 1.5).translate(middle, 5.61, OUT + 1.15))
    sign('left', 8.3, 3.7, 2.1, 0.09, front)
    sign('right', 17.6, 3.7, 2.1, 0.09, front)
    sign('school', 19.15, 1.95, 0.62, 0.04, front)

    box('plaster', WHITE, middle - 0.86, middle + 0.86, 2.2, 2.34, OUT - 0.2, OUT - 0.02)
    pane(middle, 2.3, 1.72, 1.3, OUT - 0.16, 'amber')
    for (const x of [-0.81, 0, 0.81]) box('plaster', WHITE, middle + x - 0.05, middle + x + 0.05, 2.3, 3.6, OUT - 0.18, OUT - 0.05)
    box('plaster', WHITE, middle - 0.86, middle + 0.86, 3.5, 3.6, OUT - 0.18, OUT - 0.04)
    for (const s of [-1, 1]) {
      const x = middle + s * 0.43
      for (const e of [-1, 1]) box('plaster', WHITE, x + e * 0.36 - 0.06, x + e * 0.36 + 0.06, 0, 2.2, OUT - 0.16, OUT - 0.06)
      box('plaster', WHITE, x - 0.3, x + 0.3, 0, 0.8, OUT - 0.16, OUT - 0.08)
      box('plaster', 0xd2d3d2, x - 0.22, x + 0.22, 0.14, 0.68, OUT - 0.08, OUT - 0.07)
      box('plaster', WHITE, x - 0.3, x + 0.3, 2.08, 2.2, OUT - 0.16, OUT - 0.08)
      box('plaster', 0x9a9da0, middle + s * 0.09 - 0.015, middle + s * 0.09 + 0.015, 1, 1.26, OUT - 0.06, OUT - 0.02)
    }
    const turned = new THREE.Quaternion().setFromRotationMatrix(group.matrixWorld)
    fronts.push({ matrix: new THREE.Matrix4().compose(group.localToWorld(V(middle, 1.44, OUT - 0.14)), turned, V(1.6, 1.32, 1)), width: 1.6, panes: 2, kind: left[3] })

    const LAND = OUT + 0.75
    box('plaster', 0xa5a29b, middle - 1.05, middle + 1.05, -3, -0.03, OUT, LAND)
    block(middle - 1.05, middle + 1.05, -3, -0.03, OUT, LAND)
    const steps = Math.round(-ground(middle, LAND + 2) / 0.165)
    const end = LAND + (steps - 1) * 0.31
    for (let k = 1; k < steps; k++) {
      const [y, z] = [-k * 0.165, LAND + (k - 1) * 0.31]
      const wide = 1.05 + k * 0.05
      box('plaster', k % 2 ? 0xaeaaa2 : 0xa39f97, middle - wide, middle + wide, -3, y, z, z + 0.31)
      block(middle - wide, middle + wide, -3, y, z, z + 0.31)
      for (const s of [-1, 1]) drift(middle + s * (wide - 0.2) - 0.24, middle + s * (wide - 0.2) + 0.24, z, z + 0.27, y, 0.09)
    }
    const count = 14
    for (const s of [-1, 1]) {
      const spot = (k: number, a: number, lift = 0) => {
        const t = k / count
        const z = OUT + 0.05 + (end - OUT + 0.1) * t
        const x = middle + s * (1.28 + t * t * 0.85)
        const crest = 0.5 * (1 - t) + (ground(x, end) + 0.62) * t - Math.max(0, t - 0.86) * 2.4
        const [r, low] = [0.34, ground(x, z) - 0.3]
        const y = a < 0 || a > 1 ? low : crest - r * 0.8 + Math.sin(a * Math.PI) * r * 0.8 + lift
        return V(x + -Math.cos(THREE.MathUtils.clamp(a, 0, 1) * Math.PI) * (r + (lift ? -0.03 : 0)), y, z)
      }
      const around = [-1, 0, 0.17, 0.34, 0.5, 0.66, 0.83, 1, 2]
      const [quads, white]: Quad[][] = [[], []]
      for (let k = 0; k < count; k++) for (let a = 1; a < around.length; a++) {
        const n = V((a < 3 ? -1 : a > 6 ? 1 : 0), a > 2 && a < 7 ? 1 : 0, 0)
        quads.push([spot(k, around[a - 1]), spot(k + 1, around[a - 1]), spot(k + 1, around[a]), spot(k, around[a]), n])
        if (a > 2 && a < 7 && k < count - 1) white.push([spot(k, around[a - 1], 0.02 + 0.07 * Math.sin((a - 3) * 0.78)), spot(k + 1, around[a - 1], 0.02 + 0.07 * Math.sin((a - 3) * 0.78)), spot(k + 1, around[a], 0.02 + 0.07 * Math.sin((a - 2) * 0.78)), spot(k, around[a], 0.02 + 0.07 * Math.sin((a - 2) * 0.78)), n])
      }
      for (let a = 2; a < around.length - 1; a++) quads.push([spot(count, around[a - 1]), spot(count, around[a]), spot(count, around[a]).setY(-3), spot(count, around[a - 1]).setY(-3), V(0, 0, 1)])
      put('pebble', 0xffffff, sheet(quads, 1))
      put('snow', 0xe6ebf2, sheet(white, 1))
      for (let k = 0; k < count; k += 2) {
        const [a, b] = [spot(k, 0.5), spot(k + 2, 0.5)]
        block(Math.min(a.x, b.x) - 0.32, Math.max(a.x, b.x) + 0.32, -3, (a.y + b.y) / 2, a.z, b.z)
      }
    }

    const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)))
    const solid = new THREE.ExtrudeGeometry(shape, { depth: 7.4, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -3, 0).applyMatrix4(group.matrixWorld)
    world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(solid.getAttribute('position').array), Uint32Array.from({ length: solid.getAttribute('position').count }, (_, k) => k)))
    block(x0, x1, -3, 4.5, -0.5, OUT)
    lamps.push({ at: group.localToWorld(V(middle, 4.9, OUT + 1.2)), power: 70, reach: 15, tone: [1, 0.74, 0.46] })
    school.finish()
  }
}
