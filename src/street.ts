import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { height, within } from './terrain'
import { along, BIKE, BUFFER, built, DRIVE, foot, lift, loaded, type Street } from './project'
import { scatter } from './props'

const UP = new THREE.Vector3(0, 1, 0)

export function createStreet(scene: THREE.Scene, world: RAPIER.World) {
  if (!loaded) return
  let seed = 7
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const paint = (size: number, draw: (g: CanvasRenderingContext2D) => void, across = size) => {
    const canvas = document.createElement('canvas')
    canvas.width = across
    canvas.height = size
    draw(canvas.getContext('2d')!)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const paver = (tones: string[], joint: string) => {
    const t = paint(512, (g) => {
      g.fillStyle = joint
      g.fillRect(0, 0, 512, 512)
      for (let row = 0; row < 16; row++) for (let k = -1; k < 8; k++) {
        const x = k * 64 + (row % 2) * 32
        g.fillStyle = tones[Math.floor(random() * tones.length)]
        g.fillRect(x + 1.5, row * 32 + 1.5, 61, 29)
        g.fillStyle = `rgba(255,255,255,${random() * 0.07})`
        g.fillRect(x + 1.5, row * 32 + 1.5, 61, 4)
      }
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = random() > 0.45 ? `rgba(225,230,238,${random() * 0.34})` : `rgba(20,16,14,${random() * 0.25})`
        g.beginPath()
        g.ellipse(random() * 512, random() * 512, 1 + random() * 8, 1 + random() * 4, random() * 3, 0, 7)
        g.fill()
      }
    })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }
  const flat = (map: THREE.Texture | null, color = 0xffffff, order = 3, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const material = new THREE.MeshStandardMaterial({ map, color, roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order, ...extra })
    material.defines!.CLEAN = ''
    return material
  }
  const brick = flat(paver(['#7d4a3c', '#86503f', '#74443a', '#8e5a47', '#6d4238'], '#4b3a35'))
  const slate = flat(paver(['#8d8a84', '#97948d', '#827f7a', '#a09c94'], '#5f5c58'))
  const granite = new THREE.MeshStandardMaterial({ color: 0xb4aea4, roughness: 0.95, side: THREE.DoubleSide })
  granite.defines!.CLEAN = ''
  const tactile = flat(paint(128, (g) => {
    g.fillStyle = '#c79a1e'
    g.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
      g.fillStyle = '#e2b838'
      g.beginPath()
      g.arc(16 + i * 32, 16 + k * 32, 9, 0, 7)
      g.fill()
    }
  }), 0xffffff, 5)
  tactile.map!.wrapS = tactile.map!.wrapT = THREE.RepeatWrapping
  const worn = paint(512, (g) => {
    g.fillStyle = '#e4e4e4'
    g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(0,0,0,${random() * 0.42})`
      g.fillRect(random() * 512, random() * 512, 1 + random() * 7, 2 + random() * 22)
    }
  })
  worn.wrapS = worn.wrapT = THREE.RepeatWrapping
  const chalk = flat(null, 0xf1ead6, 6, { alphaMap: worn, transparent: true, depthWrite: false, roughness: 0.8 })
  const track = flat(null, 0x8c2f28, 4, { alphaMap: worn, transparent: true, depthWrite: false, roughness: 0.82 })

  type Sheet = { spot: number[]; uv: number[]; index: number[] }
  const sheet = (): Sheet => ({ spot: [], uv: [], index: [] })
  const close = (s: Sheet, material: THREE.Material, solid: boolean, reach = 190) => {
    if (!s.index.length) return
    for (let i = 0; i < s.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => s.index[i + k] * 3)
      if ((s.spot[b + 2] - s.spot[a + 2]) * (s.spot[c] - s.spot[a]) - (s.spot[b] - s.spot[a]) * (s.spot[c + 2] - s.spot[a + 2]) < 0) [s.index[i + 1], s.index[i + 2]] = [s.index[i + 2], s.index[i + 1]]
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s.spot, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2)).setIndex(s.index)
    g.computeVertexNormals()
    scatter(scene, g, material, [new THREE.Matrix4()], false, reach)
    if (solid) world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(s.spot), new Uint32Array(s.index)).setFriction(1))
  }
  const quad = (s: Sheet, rows: number[][][]) => {
    const wide = rows[0].length
    const from = s.spot.length / 3
    for (const row of rows) for (const [x, y, z, u, v] of row) {
      s.spot.push(x, y, z)
      s.uv.push(u, v)
    }
    for (let i = 1; i < rows.length; i++) for (let k = 1; k < wide; k++) {
      const [a, b, c, d] = [from + (i - 1) * wide + k - 1, from + (i - 1) * wide + k, from + i * wide + k - 1, from + i * wide + k]
      s.index.push(a, b, c, b, d, c)
    }
  }

  for (const t of built.strips.filter((o) => o.kind !== 'bulb')) {
    const top = sheet()
    const teeth = sheet()
    const guide = sheet()
    const steps = Math.max(4, Math.round(t.to * 2))
    const marks = [...new Set([...t.pts.map((p) => p[4]), -t.flat, t.flat])].sort((a, b) => a - b)
    const row = (s: number) => {
      const p = t.pts.reduce((best, q) => (Math.abs(q[4] - s) < Math.abs(best[4] - s) ? q : best))
      return { x: p[0] + p[2] * (s - p[4]), z: p[1] + p[3] * (s - p[4]), dx: p[2], dz: p[3] }
    }
    const tall = (s: number) => t.tall * Math.max(0, Math.min(1, (t.flat + t.ramp - Math.abs(s)) / t.ramp))
    quad(top, marks.map((s) => {
      const p = row(s)
      return Array.from({ length: steps + 3 }, (_, k) => {
        const skirt = k === 0 || k === steps + 2
        const o = -t.to + (Math.max(0, Math.min(steps, k - 1)) / steps) * 2 * t.to
        const [x, z] = [p.x - p.dz * o, p.z + p.dx * o]
        return [x, height(x, z) + (skirt ? -0.1 : tall(s) + 0.025), z, s / 1.6, o / 1.6]
      })
    }))
    close(top, t.kind === 'stop' ? slate : brick, true)
    for (const end of [-1, 1]) for (let o = -t.to + 0.5; o < t.to - 0.3; o += 1) {
      const [near, far] = [row(end * (t.flat + t.ramp * 0.95)), row(end * (t.flat + 0.1))]
      const at = (p: typeof near, off: number, s: number) => {
        const [x, z] = [p.x - p.dz * off, p.z + p.dx * off]
        return [x, height(x, z) + tall(s) + 0.034, z, x / 3, z / 3]
      }
      const [a, b, c] = [at(near, o - 0.36, t.flat + t.ramp * 0.95), at(near, o + 0.36, t.flat + t.ramp * 0.95), at(far, o, t.flat + 0.1)]
      const from = teeth.spot.length / 3
      for (const [x, y, z, u, v] of [a, b, c]) {
        teeth.spot.push(x, y, z)
        teeth.uv.push(u, v)
      }
      teeth.index.push(from, from + 1, from + 2)
    }
    close(teeth, chalk, false, 120)
    const stop = t.kind === 'stop' && built.raised.reduce((best, o) => (Math.hypot(o.x - t.x, o.z - t.z) < Math.hypot(best.x - t.x, best.z - t.z) ? o : best))
    if (stop) {
      const mid = row(0)
      const side = (stop.z - mid.z) * mid.dx - (stop.x - mid.x) * mid.dz > 0 ? 1 : -1
      quad(guide, Array.from({ length: Math.floor(t.flat * 2) }, (_, i) => {
        const p = row(-t.flat + 0.5 + i)
        return [t.to - 0.55, t.to - 0.12].map((o, k) => {
          const [x, z] = [p.x - p.dz * o * side, p.z + p.dx * o * side]
          return [x, height(x, z) + t.tall + 0.04, z, k, i * 2.3]
        })
      }))
      close(guide, tactile, false, 120)
    }
  }

  const zinc = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.5, metalness: 0.5 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e31, roughness: 0.5, metalness: 0.3 })
  const bollards: THREE.Matrix4[] = []
  const put = (list: THREE.Matrix4[], x: number, z: number, turn: number, up = 0, size = 1) => list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) + up, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(size, size, size)))

  for (const t of built.strips.filter((o) => o.kind === 'bulb')) {
    const [top, rim, guide] = [sheet(), sheet(), sheet()]
    for (const side of [-1, 1]) {
      const rows = t.pts.map(([x, z, dx, dz, s]) => {
        const k = Math.max(0, Math.min(1, (Math.abs(s) - t.flat) / t.ramp))
        const inner = t.from + (t.to - t.from) * k * k * (3 - 2 * k)
        return [inner, inner + 0.16, t.to + 0.45].map((o) => {
          const [px, pz] = [x - dz * o * side, z + dx * o * side]
          return [px, height(px, pz) + t.tall, pz, s / 1.6, o / 1.6]
        })
      })
      quad(top, rows.map((r) => [r[1], r[2]]))
      quad(rim, rows.map((r) => [[r[0][0], r[0][1] - t.tall - 0.15, r[0][2], r[0][3], 0], r[0], r[1]]))
      quad(rim, rows.map((r) => [r[2], [r[2][0], r[2][1] - t.tall - 0.1, r[2][2], r[2][3], 0]]))
      quad(guide, t.pts.filter((p) => Math.abs(p[4]) < 2.1).map(([x, z, dx, dz, s]) => [0.35, 0.95].map((o, k) => {
        const [px, pz] = [x - dz * (t.from + o) * side, z + dx * (t.from + o) * side]
        return [px, height(px, pz) + t.tall + 0.012, pz, s * 1.6, k]
      })))
      for (const [x, z, dx, dz, s] of t.pts) if (Math.abs(s) > 2.6 && Math.abs(s) < t.flat + 0.6 && Math.round(Math.abs(s) - 2.6) % 2 === 0) put(bollards, x - dz * (t.from + 0.4) * side, z + dx * (t.from + 0.4) * side, 0, t.tall)
    }
    close(top, slate, true)
    close(rim, granite, true)
    close(guide, tactile, false, 120)
  }
  for (const m of bollards) world.createCollider(RAPIER.ColliderDesc.cylinder(0.45, 0.07).setTranslation(m.elements[12], m.elements[13] + 0.45, m.elements[14]))
  scatter(scene, new THREE.CylinderGeometry(0.055, 0.065, 0.9, 10).translate(0, 0.45, 0), dark, bollards, true, 130)
  scatter(scene, new THREE.CylinderGeometry(0.058, 0.058, 0.12, 10).translate(0, 0.74, 0), new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.4 }), bollards, false, 130)

  const signs: Record<string, { list: THREE.Matrix4[]; draw: (g: CanvasRenderingContext2D) => void; up: number }> = {
    pass: { list: [], up: 1.05, draw: (g) => {
      g.fillStyle = '#1d4fa8'
      g.beginPath()
      g.arc(128, 128, 122, 0, 7)
      g.fill()
      g.translate(128, 128)
      g.rotate(-Math.PI / 4)
      g.fillStyle = '#ffffff'
      g.fillRect(-14, -70, 28, 100)
      g.beginPath()
      g.moveTo(-52, 18)
      g.lineTo(52, 18)
      g.lineTo(0, 88)
      g.fill()
    } },
    circle: { list: [], up: 2.9, draw: (g) => {
      g.fillStyle = '#1d4fa8'
      g.beginPath()
      g.arc(128, 128, 122, 0, 7)
      g.fill()
      g.translate(128, 128)
      for (let i = 0; i < 3; i++) {
        g.rotate((Math.PI * 2) / 3)
        g.strokeStyle = g.fillStyle = '#ffffff'
        g.lineWidth = 22
        g.beginPath()
        g.arc(0, 0, 66, 0.35, 1.75)
        g.stroke()
        g.save()
        g.rotate(0.35)
        g.beginPath()
        g.moveTo(38, 8)
        g.lineTo(96, 8)
        g.lineTo(64, -42)
        g.fill()
        g.restore()
      }
    } },
    give: { list: [], up: 2.2, draw: (g) => {
      for (const [color, k] of [['#c4202a', 1], ['#f4f4f0', 0.66]] as const) {
        g.fillStyle = color
        g.beginPath()
        g.moveTo(128 - 122 * k, 98 - 72 * k)
        g.lineTo(128 + 122 * k, 98 - 72 * k)
        g.lineTo(128, 98 + 140 * k)
        g.fill()
      }
    } },
    lane: { list: [], up: 2.9, draw: (g) => {
      g.fillStyle = '#1d4fa8'
      g.fillRect(6, 6, 244, 244)
      g.fillStyle = '#ffffff'
      g.fillRect(56, 60, 144, 100)
      g.fillStyle = '#1d4fa8'
      g.fillRect(70, 74, 116, 40)
      g.fillStyle = '#ffffff'
      for (const x of [86, 170]) {
        g.beginPath()
        g.arc(x, 166, 14, 0, 7)
        g.fill()
      }
      g.font = '56px Oswald'
      g.textAlign = 'center'
      g.fillText('А', 128, 234)
    } },
    bike: { list: [], up: 2.9, draw: (g) => {
      g.fillStyle = '#1d4fa8'
      g.beginPath()
      g.arc(128, 128, 122, 0, 7)
      g.fill()
      g.strokeStyle = '#ffffff'
      g.lineWidth = 11
      for (const x of [78, 178]) {
        g.beginPath()
        g.arc(x, 152, 34, 0, 7)
        g.stroke()
      }
      g.beginPath()
      g.moveTo(78, 152)
      g.lineTo(104, 96)
      g.lineTo(162, 96)
      g.lineTo(178, 152)
      g.moveTo(104, 96)
      g.lineTo(128, 152)
      g.lineTo(162, 96)
      g.moveTo(128, 152)
      g.lineTo(78, 152)
      g.moveTo(92, 82)
      g.lineTo(116, 82)
      g.moveTo(162, 96)
      g.lineTo(154, 74)
      g.lineTo(176, 74)
      g.stroke()
    } },
  }

  const isles: THREE.Matrix4[] = []
  const studs: THREE.Matrix4[] = []
  const rounded = (wide: number, len: number) => {
    const r = Math.min(wide / 2 - 0.02, 0.8)
    const shape = new THREE.Shape()
    shape.moveTo(-wide / 2, 0)
    shape.lineTo(-wide / 2, len - r)
    shape.absarc(-wide / 2 + r, len - r, r, Math.PI, Math.PI / 2, true)
    shape.lineTo(wide / 2 - r, len)
    shape.absarc(wide / 2 - r, len - r, r, Math.PI / 2, 0, true)
    shape.lineTo(wide / 2, 0)
    return shape
  }
  for (const c of built.crossings) {
    if (!c.isle) continue
    const wide = c.isle
    for (const end of [-1, 1]) {
      const turn = Math.atan2(c.d[0] * end, c.d[1] * end)
      const [x, z] = [c.x + c.d[0] * end * 1.7, c.z + c.d[1] * end * 1.7]
      const len = 3.2
      const lean = Math.atan2(height(x + c.d[0] * end * len, z + c.d[1] * end * len) - height(x, z), len)
      const place = new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z), z), new THREE.Quaternion().setFromAxisAngle(UP, turn).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -lean)), new THREE.Vector3(1, 1, 1))
      isles.push(place)
      const body = new THREE.ExtrudeGeometry(rounded(wide, len), { depth: 0.45, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(0, 0.17, 0)
      const cap = new THREE.ShapeGeometry(rounded(wide - 0.34, len - 0.17), 8).rotateX(Math.PI / 2).translate(0, 0.178, 0.02)
      cap.setIndex([...cap.index!.array].reverse())
      const spots = cap.getAttribute('position')
      cap.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: spots.count }, (_, i) => [spots.getX(i) / 1.6, spots.getZ(i) / 1.6]).flat(), 2))
      cap.computeVertexNormals()
      scatter(scene, body, granite, [place], true, 190)
      scatter(scene, cap, slate, [place], false, 190)
      const q = new THREE.Quaternion().setFromRotationMatrix(place)
      const mid = new THREE.Vector3(0, 0, len / 2).applyMatrix4(place)
      world.createCollider(RAPIER.ColliderDesc.cuboid(wide / 2, 0.17, len / 2).setTranslation(mid.x, mid.y, mid.z).setRotation(q))
      const tip = new THREE.Vector3(0, 0.17, len - 0.55).applyMatrix4(place)
      signs.pass.list.push(new THREE.Matrix4().compose(tip, new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(1, 1, 1)))
      studs.push(new THREE.Matrix4().compose(tip, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)))
    }
  }
  scatter(scene, new THREE.CylinderGeometry(0.04, 0.045, 1.05, 8).translate(0, 0.52, 0), zinc, studs, true, 160)
  scatter(scene, new THREE.CylinderGeometry(0.075, 0.09, 0.5, 10).translate(0, 0.25, 0), new THREE.MeshStandardMaterial({ color: 0xe8b81a, roughness: 0.5 }), studs, false, 130)

  const stems: THREE.Matrix4[] = []
  const shevrons: THREE.Matrix4[] = []
  const yields = sheet()
  for (const ring of built.rings) {
    const inner = ring.r - ring.width / 2
    const apron = inner - 1.5
    const disc = (r0: number, r1: number, y0: number, y1: number, s: Sheet, reach = 1) => quad(s, Array.from({ length: 65 }, (_, i) => {
      const a = (-i / 64) * Math.PI * 2
      return [[r1, y1], [r0, y0]].map(([r, y]) => {
        const [x, z] = [ring.x + Math.cos(a) * r, ring.z + Math.sin(a) * r]
        return [x, height(x, z) + y, z, (a * ring.r) / reach / 1.6, r / 1.6]
      })
    }))
    const [setts, rim, mound] = [sheet(), sheet(), sheet()]
    disc(inner - 0.12, inner, 0.09, 0.09, rim)
    disc(inner, inner, 0.09, -0.12, rim)
    disc(apron, inner - 0.12, 0.13, 0.09, setts)
    disc(apron, apron, 0.38, 0.1, rim)
    disc(apron - 0.2, apron, 0.38, 0.38, rim)
    const rings = 7
    quad(mound, Array.from({ length: rings + 1 }, (_, k) => {
      const r = (apron - 0.2) * (1 - k / rings)
      return Array.from({ length: 41 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2
        const [x, z] = [ring.x + Math.cos(a) * r, ring.z + Math.sin(a) * r]
        const bump = k && k < rings ? Math.sin(x * 1.7 + z) * Math.sin(z * 1.3 - x * 0.6) * 0.07 : 0
        return [x, height(x, z) + 0.36 + 0.5 * Math.sin((k / rings) * Math.PI * 0.5) + bump, z, x / 3, z / 3]
      })
    }))
    close(setts, slate, true)
    close(rim, granite, true)
    close(mound, new THREE.MeshStandardMaterial({ color: 0xc9d2de, roughness: 0.92 }), true, 320)
    world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.35).setTranslation(ring.x, height(ring.x, ring.z) + 2.4, ring.z))

    for (const road of built.roads) {
      if (!DRIVE.includes(road.kind) || road.ring) continue
      for (const pts of [road.pts, [...road.pts].reverse()]) {
        if (!ring.arms.some((a) => a[0] === pts[0][0] && a[1] === pts[0][1])) continue
        const incoming = !road.oneway || pts !== road.pts
        const face = Math.atan2(pts[0][1] - ring.z, pts[0][0] - ring.x)
        for (const o of [-0.12, 0.12]) put(shevrons, ring.x + Math.cos(face + o) * (apron - 0.55), ring.z + Math.sin(face + o) * (apron - 0.55), Math.PI / 2 - face - o, 0.45)
        if (!incoming) continue
        const at = along(pts, ring.width / 2 + 1.1)
        const lanes = road.oneway ? [-road.width / 2, road.width / 2] : [-road.width / 2, -0.2]
        for (let o = lanes[0] + 0.5; o < lanes[1] - 0.2; o += 0.75) {
          const from = yields.spot.length / 3
          for (const [side, go] of [[-0.24, 0.55], [0.24, 0.55], [0, 0]]) {
            const [x, z] = [at.x - at.d[1] * (o + side) + at.d[0] * go, at.z + at.d[0] * (o + side) + at.d[1] * go]
            yields.spot.push(x, height(x, z) + 0.026, z)
            yields.uv.push(x / 3, z / 3)
          }
          yields.index.push(from, from + 1, from + 2)
        }
        const post = along(pts, ring.width / 2 + 3)
        const off = -road.width / 2 - 0.9
        const [x, z] = [post.x - post.d[1] * off, post.z + post.d[0] * off]
        const turn = Math.atan2(post.d[0], post.d[1])
        for (const list of [signs.circle.list, signs.give.list, stems]) put(list, x, z, turn)
        world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, 0.06).setTranslation(x, height(x, z) + 1.5, z))
      }
    }
  }
  close(yields, chalk, false, 120)
  const arrows = paint(128, (g) => {
    g.fillStyle = '#c4202a'
    g.fillRect(0, 0, 384, 128)
    g.strokeStyle = '#f6f6f2'
    g.lineWidth = 26
    for (const x of [40, 150, 260]) {
      g.beginPath()
      g.moveTo(x, 8)
      g.lineTo(x + 56, 64)
      g.lineTo(x, 120)
      g.stroke()
    }
  }, 384)
  scatter(scene, new THREE.BoxGeometry(1.5, 0.5, 0.05).translate(0, 0.75, 0), zinc, shevrons, true, 220)
  scatter(scene, new THREE.PlaneGeometry(1.5, 0.5).translate(0, 0.75, 0.03), new THREE.MeshStandardMaterial({ map: arrows, emissiveMap: arrows, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.4 }), shevrons, false, 220)
  scatter(scene, new THREE.CylinderGeometry(0.035, 0.035, 0.8, 8).translate(0, 0.3, -0.05), zinc, shevrons, false, 160)

  const drives = built.roads.filter((r) => DRIVE.includes(r.kind) || r.kind === 'service')
  const posts: THREE.Matrix4[] = []
  const icons: THREE.Matrix4[] = []
  const letters: THREE.Matrix4[] = []
  const stripe = (s: Sheet, r: Street, off: number, wide: number, from: number, to: number, up: number) => {
    const count = Math.max(1, Math.ceil((to - from) / 1.5))
    quad(s, Array.from({ length: count + 1 }, (_, i) => {
      const at = from + ((to - from) * i) / count
      const p = along(r.pts, at)
      const q = along(r.pts, at + 1.2)
      const [mx, mz] = [p.d[0] + q.d[0], p.d[1] + q.d[1]]
      const len = Math.hypot(mx, mz)
      return [off - wide / 2, off + wide / 2].map((o) => {
        const [x, z] = [p.x - (mz / len) * o, p.z + (mx / len) * o]
        return [x, height(x, z) + lift(x, z) * 1.12 + up, z, o / 2, at / 2]
      })
    }))
  }
  for (const r of built.roads) {
    if (!r.lanes || !r.lane || r.ring) continue
    const len = r.pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0)
    if (len < 12) continue
    const [red, white] = [sheet(), sheet()]
    const mouths = (side: number) => drives.filter((o) => o !== r).flatMap((o) => [o.pts[0], o.pts.at(-1)!].flatMap((e) => {
      const hit = foot(r.pts, e[0], e[1])
      if (hit.gap > 1 || hit.s < 3 || hit.s > len - 3) return []
      const next = e === o.pts[0] ? o.pts[1] : o.pts.at(-2)!
      const p = along(r.pts, hit.s)
      return ((next[1] - p.z) * p.d[0] - (next[0] - p.x) * p.d[1]) * side > 0 ? [{ s: hit.s, half: o.width / 2 + 1.4 }] : []
    }))
    const [head, tail] = [r.pts[0], r.pts.at(-1)!].map((e) => (drives.some((o) => o !== r && (o.name !== r.name || o.ring) && foot(o.pts, e[0], e[1]).gap < 0.6) ? 6 : 0.2))
    if (r.bike) for (const side of [-1, 1]) {
      const off = side * (r.width / 2 - BIKE / 2 - 0.05)
      const gate = side * (r.width / 2 - BIKE - BUFFER / 2)
      const gaps = mouths(side)
      stripe(red, r, off, BIKE - 0.1, head, len - tail, 0.024)
      stripe(white, r, side * (r.width / 2 - BIKE - 0.04), 0.1, head, len - tail, 0.028)
      stripe(white, r, side * (r.width / 2 - BIKE - BUFFER + 0.02), 0.1, head, len - tail, 0.028)
      for (let s = head + 2; s < len - tail - 1; s += 4) {
        const p = along(r.pts, s)
        const [x, z] = [p.x - p.d[1] * gate, p.z + p.d[0] * gate]
        if (gaps.some((g) => Math.abs(g.s - s) < g.half) || built.crossings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 3.4) || built.raised.some((o) => Math.hypot(o.x - x, o.z - z) < 15) || !within(x, z, 6)) continue
        put(posts, x, z, 0, lift(x, z))
      }
      for (let s = head + 8; s < len - tail - 6; s += 42) {
        const p = along(r.pts, s)
        const [x, z] = [p.x - p.d[1] * off, p.z + p.d[0] * off]
        const go = r.oneway || side > 0 ? 1 : -1
        put(icons, x, z, Math.atan2(p.d[0] * go, p.d[1] * go), 0.036 + lift(x, z))
      }
      const first = along(r.pts, Math.min(len / 2, 14))
      const edge = side * (r.width / 2 + 0.8)
      const [x, z] = [first.x - first.d[1] * edge, first.z + first.d[0] * edge]
      const turn = Math.atan2(-first.d[0] * side, -first.d[1] * side)
      for (const list of [signs.bike.list, stems]) put(list, x, z, turn)
    }
    const count = r.oneway ? r.lanes : r.lanes / 2
    for (const side of r.oneway ? [1] : [-1, 1]) for (let k = 1; k < count; k++) {
      const off = r.oneway ? -r.lanes * r.lane / 2 + k * r.lane : side * k * r.lane
      if (r.bus && k === count - 1) stripe(white, r, off, 0.16, head + 4, len - tail - 4, 0.028)
      else if (!r.oneway) for (let s = head; s < len - tail - 3; s += 8) stripe(white, r, off, 0.12, s, s + 3, 0.028)
    }
    if (r.bus) for (const side of r.oneway ? [1] : [-1, 1]) {
      const off = side * (r.oneway ? (r.lanes * r.lane) / 2 - r.lane / 2 : (count - 0.5) * r.lane)
      for (let s = head + 12; s < len - tail - 8; s += 46) {
        const p = along(r.pts, s)
        const [x, z] = [p.x - p.d[1] * off, p.z + p.d[0] * off]
        const go = side > 0 ? 1 : -1
        put(letters, x, z, Math.atan2(p.d[0] * go, p.d[1] * go), 0.036 + lift(x, z))
      }
      const first = along(r.pts, side > 0 ? Math.min(len / 2, 16) : Math.max(len / 2, len - 16))
      const edge = side * (r.width / 2 + 0.8)
      const [x, z] = [first.x - first.d[1] * edge, first.z + first.d[0] * edge]
      for (const list of [signs.lane.list, stems]) put(list, x, z, Math.atan2(-first.d[0] * side, -first.d[1] * side))
    }
    close(red, track, false, 260)
    close(white, chalk, false, 160)
  }
  scatter(scene, new THREE.CylinderGeometry(0.04, 0.045, 0.75, 8).translate(0, 0.375, 0), new THREE.MeshStandardMaterial({ color: 0xd9541e, roughness: 0.55 }), posts, true, 130)
  scatter(scene, new THREE.CylinderGeometry(0.046, 0.046, 0.1, 8).translate(0, 0.6, 0), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, emissive: 0xffffff, emissiveIntensity: 0.06, roughness: 0.35 }), posts, false, 130)
  const sign = (draw: (g: CanvasRenderingContext2D) => void) => flat(paint(256, draw), 0xffffff, 8, { transparent: true, depthWrite: false })
  scatter(scene, new THREE.PlaneGeometry(1.15, 1.7).rotateX(-Math.PI / 2).rotateY(Math.PI), sign((g) => {
    g.translate(128, 128)
    g.scale(1.1, 0.95)
    g.translate(-128, -128)
    g.strokeStyle = '#efe9d8'
    g.lineWidth = 11
    for (const x of [72, 184]) {
      g.beginPath()
      g.arc(x, 158, 38, 0, 7)
      g.stroke()
    }
    g.beginPath()
    g.moveTo(72, 158)
    g.lineTo(100, 92)
    g.lineTo(166, 92)
    g.lineTo(184, 158)
    g.moveTo(100, 92)
    g.lineTo(130, 158)
    g.lineTo(166, 92)
    g.moveTo(130, 158)
    g.lineTo(72, 158)
    g.moveTo(86, 76)
    g.lineTo(114, 76)
    g.moveTo(166, 92)
    g.lineTo(156, 66)
    g.lineTo(182, 66)
    g.stroke()
  }), icons, false, 90)
  scatter(scene, new THREE.PlaneGeometry(1.7, 3.2).rotateX(-Math.PI / 2).rotateY(Math.PI), sign((g) => {
    g.fillStyle = '#efe9d8'
    g.font = '270px Oswald'
    g.textAlign = 'center'
    g.fillText('А', 128, 232)
  }), letters, false, 110)

  scatter(scene, new THREE.CylinderGeometry(0.035, 0.04, 3.3, 8).translate(0, 1.65, 0), zinc, stems, true, 160)
  for (const { list, draw, up } of Object.values(signs)) {
    const face = paint(256, draw)
    const back = paint(256, (g) => {
      g.save()
      draw(g)
      g.restore()
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = '#7d8286'
      g.fillRect(0, 0, 256, 256)
    })
    const size = up < 2 ? 0.5 : 0.68
    scatter(scene, new THREE.PlaneGeometry(size, size).translate(0, up, 0.05), new THREE.MeshStandardMaterial({ map: face, alphaTest: 0.5, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.4 }), list, false, 170)
    scatter(scene, new THREE.PlaneGeometry(size, size).rotateY(Math.PI).translate(0, up, 0.04), new THREE.MeshStandardMaterial({ map: back, alphaTest: 0.5, roughness: 0.55, metalness: 0.3 }), list, false, 120)
  }
}
