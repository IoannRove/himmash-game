import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { height } from './terrain'

const ANGLE = 0.0968
const ORIGIN = [-319.315, 835.44]
type Point = [number, number]
type Side = { x: number; z: number; turn: number; round?: number }
type Hole = { x: number; y: number; w: number; h: number; flat?: boolean }

export function churchPoint(u: number, v: number, y = 0) {
  return new THREE.Vector3(ORIGIN[0] + u * Math.cos(ANGLE) - v * Math.sin(ANGLE), y, ORIGIN[1] + u * Math.sin(ANGLE) + v * Math.cos(ANGLE))
}

export function createChurch(scene: THREE.Scene, world: RAPIER.World) {
  const ground = (u: number, v: number) => {
    const p = churchPoint(u, v)
    return height(p.x, p.z)
  }
  const rim: Point[] = [[0, -5], [0, 5], [10, 10], [10, -10], [18, 10], [22, 13], [26, 12], [30, 10], [35, 7], [41, 7], [47, 0], [41, -7], [30, -10], [22, -13]]
  const BASE = Math.max(...rim.map(([u, v]) => ground(u, v))) + 1.15
  const FOOT = Math.min(...rim.map(([u, v]) => ground(u, v))) - BASE - 0.6
  const root = new THREE.Group()
  root.position.set(ORIGIN[0], BASE, ORIGIN[1])
  root.rotation.y = -ANGLE
  scene.add(root)
  const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ANGLE)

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
  const blots = (g: CanvasRenderingContext2D, size: number, count: number, ink: string, strength: number) => {
    for (let i = 0; i < count; i++) {
      const [x, y, r] = [Math.random() * size, Math.random() * size, size * (0.02 + Math.random() * 0.11)]
      const alpha = Math.random() * strength
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue
        const blot = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
        blot.addColorStop(0, `rgba(${ink},${alpha})`)
        blot.addColorStop(1, `rgba(${ink},0)`)
        g.fillStyle = blot
        g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
      }
    }
  }
  const stucco = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#efece4'
    g.fillRect(0, 0, 1024, 1024)
    blots(g, 1024, 150, '150,142,128', 0.06)
    blots(g, 1024, 90, '255,255,255', 0.2)
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,112,100' : '255,255,255'},${Math.random() * 0.09})`
      g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 5, 1 + Math.random() * 3)
    }
  }

  const tones = [[-7, 0.3, 4.5, 26], [5, -0.6, 11, 24], [15, -0.6, 16.5, 46], [23, -0.6, 19.5, 40], [33, -0.6, 16, 46], [42, -0.6, 13, 34], [53, -0.4, 3, 44], [14.3, 7.6, 9.6, 34], [5.2, 8.4, 1.5, 30], [23.5, 9, 1.5, 24], [18.6, 15.9, 4.4, 17], [10, 15.9, 4.4, 17], [14.3, 18.3, 0, 17], [18, 25.5, 3.6, 15], [10.6, 25.5, 3.6, 15], [27, 16.6, 5.4, 20], [37.2, 16.6, 5.4, 20], [32.1, 12, 17, 60]]
  const flood = { value: tones.map(([u, y, v, power]) => new THREE.Vector4(u, y, v, LOOK.lamps ? power : 0)) }
  const lit = (material: THREE.MeshStandardMaterial, roof = false) => {
    if (roof) Object.assign(material.defines!, { CLEAN: '', ROOF: '' })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFlood = flood
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec4 uFlood[${tones.length}];\nvoid main() {`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 seen = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition - vec3(${ORIGIN[0].toFixed(3)}, ${BASE.toFixed(3)}, ${ORIGIN[1].toFixed(3)});
        vec3 facing3 = inverseTransformDirection(normal, viewMatrix);
        mat2 back = mat2(${Math.cos(ANGLE).toFixed(6)}, ${(-Math.sin(ANGLE)).toFixed(6)}, ${Math.sin(ANGLE).toFixed(6)}, ${Math.cos(ANGLE).toFixed(6)});
        seen.xz = back * seen.xz;
        facing3.xz = back * facing3.xz;
        #ifdef ROOF
          float drift = smoothstep(0.84, 0.94, facing3.y + (texture2D(map, vMapUv * 0.23, 5.0).g - 0.13) * 1.3) * ${LOOK.bare ? '0.0' : '0.92'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), drift);
          roughnessFactor = mix(roughnessFactor, 0.9, drift);
          metalnessFactor *= 1.0 - drift;
        #else
          diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(-0.2, 1.1, seen.y));
        #endif
        if (seen.z < 0.0) { seen.z = -seen.z; facing3.z = -facing3.z; }
        float glare = 0.0;
        for (int i = 0; i < ${tones.length}; i++) {
          vec3 way = uFlood[i].xyz - seen;
          float far2 = dot(way, way);
          glare += max(dot(facing3, way) / sqrt(far2) * 0.96 + 0.04, 0.0) * uFlood[i].w / (far2 + 9.0);
        }
        totalEmissiveRadiance += diffuseColor.rgb * glare * vec3(1.0, 0.76, 0.48) * 0.3 * uHour.x;`)
    }
    return material
  }

  const white = lit(new THREE.MeshStandardMaterial({ map: paint(1024, 1024, 6, stucco), roughness: 0.88 }))
  const rustic = lit(new THREE.MeshStandardMaterial({ roughness: 0.88, map: paint(1024, 1024, 3.36, (g) => {
    stucco(g)
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(70,64,56,.62)'
      g.fillRect(0, i * 128 + 56, 1024, 9)
      g.fillStyle = 'rgba(60,54,48,.25)'
      g.fillRect(0, i * 128 + 65, 1024, 5)
      g.fillStyle = 'rgba(255,255,255,.75)'
      g.fillRect(0, i * 128 + 70, 1024, 4)
    }
  }) }))
  const green = lit(new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide, map: paint(1024, 1024, 4.8, (g) => {
    g.fillStyle = '#1f7a45'
    g.fillRect(0, 0, 1024, 1024)
    blots(g, 1024, 60, '12,60,34', 0.4)
    blots(g, 1024, 60, '96,170,120', 0.35)
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(8,40,22,.7)'
      g.fillRect(i * 128, 0, 5, 1024)
      g.fillStyle = 'rgba(150,215,170,.5)'
      g.fillRect(i * 128 + 5, 0, 4, 1024)
      g.fillStyle = 'rgba(8,40,22,.4)'
      g.fillRect(i * 128, (i * 331) % 1024, 128, 4)
    }
  }) }), true)
  const gold = lit(new THREE.MeshStandardMaterial({ color: 0xe0a63a, roughness: 0.24, metalness: 0.92 }))
  gold.defines!.CLEAN = ''
  const granite = lit(new THREE.MeshStandardMaterial({ roughness: 0.5, map: paint(1024, 1024, 2.4, (g) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const tone = 0.86 + Math.random() * 0.24
      g.fillStyle = `rgb(${126 * tone},${92 * tone},${76 * tone})`
      g.fillRect(x * 256, y * 256, 256, 256)
    }
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = ['rgba(40,28,24,.5)', 'rgba(190,150,128,.45)', 'rgba(94,62,52,.5)', 'rgba(214,190,172,.3)'][i % 4]
      g.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 3, 2 + Math.random() * 3)
    }
    g.fillStyle = 'rgba(38,28,24,.75)'
    for (let i = 0; i < 4; i++) {
      g.fillRect(i * 256, 0, 4, 1024)
      g.fillRect(0, i * 256, 1024, 4)
    }
  }) }))
  const iron = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.55, metalness: 0.5 })
  const concrete = new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(1024, 1024, 2.4, (g) => {
    for (let y = 0; y < 16; y++) {
      const tone = 0.88 + Math.random() * 0.2
      g.fillStyle = `rgb(${150 * tone},${147 * tone},${141 * tone})`
      g.fillRect(0, y * 64, 1024, 64)
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(${Math.random() < 0.55 ? '52,48,44' : '205,202,196'},${Math.random() * 0.08})`
        g.fillRect(Math.random() * 1024 - 100, y * 64 + Math.random() * 64, 80 + Math.random() * 500, 1 + Math.random() * 3)
      }
      g.fillStyle = 'rgba(40,37,34,.26)'
      g.fillRect(0, y * 64, 1024, 2)
    }
    blots(g, 1024, 50, '44,40,36', 0.3)
  }) })
  const rubble = new THREE.MeshStandardMaterial({ roughness: 0.95, map: paint(1024, 1024, 2.6, (g) => {
    g.fillStyle = '#2b2825'
    g.fillRect(0, 0, 1024, 1024)
    for (let row = 0, y = 0; row < 11; row++) {
      const high = [104, 78, 118, 84, 96, 70, 112, 90, 102, 80, 90][row]
      for (let x = 0, k = row; x < 1024; k++) {
        const wide = Math.min(1024 - x, [150, 96, 210, 120, 176, 84, 134][(k * 5 + row * 3) % 7])
        const tone = 58 + Math.random() * 44
        const edge = [[0, 0.1], [0.08, 0], [0.5, 0.03], [0.93, 0], [1, 0.14], [0.98, 0.6], [1, 0.9], [0.9, 1], [0.45, 0.96], [0.07, 1], [0, 0.86], [0.02, 0.4]].map(([a, b]) => [x + 5 + (wide - 10) * a + (Math.random() - 0.5) * 9, y + 5 + (high - 10) * b + (Math.random() - 0.5) * 9])
        g.fillStyle = `rgb(${tone + 7},${tone + 2},${tone - 3})`
        g.beginPath()
        edge.forEach(([a, b]) => g.lineTo(a, b))
        g.fill()
        for (let i = 0; i < 26; i++) {
          g.fillStyle = `rgba(${i % 2 ? '20,18,16' : '170,160,148'},${Math.random() * 0.22})`
          g.fillRect(x + 12 + Math.random() * (wide - 40), y + 12 + Math.random() * (high - 28), 6 + Math.random() * 30, 2 + Math.random() * 7)
        }
        x += wide
      }
      y += high
    }
    blots(g, 1024, 80, '20,18,16', 0.3)
  }) })
  const hall = paint(256, 512, 1, (g) => {
    const air = g.createLinearGradient(0, 0, 0, 512)
    air.addColorStop(0, '#b06a24')
    air.addColorStop(0.45, '#ffc46a')
    air.addColorStop(0.75, '#c4782c')
    air.addColorStop(1, '#5a2f12')
    g.fillStyle = air
    g.fillRect(0, 0, 256, 512)
    for (let i = 0; i < 9; i++) {
      const [x, y] = [30 + i * 25, 200 + Math.abs(4 - i) * -9]
      const flame = g.createRadialGradient(x, y, 1, x, y, 40)
      flame.addColorStop(0, '#fffbe0')
      flame.addColorStop(1, 'rgba(255,220,130,0)')
      g.fillStyle = flame
      g.fillRect(x - 40, y - 40, 80, 80)
    }
    g.fillStyle = 'rgba(70,32,12,.55)'
    for (const x of [18, 100, 186]) g.fillRect(x, 330, 46, 182)
  })
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2733, roughness: 0.08, metalness: 0.2, emissiveMap: hall, emissive: 0xffffff, emissiveIntensity: 0.18 + (LOOK.lamps ? 1.1 : 0) })
  glass.defines!.CLEAN = ''
  const wood = new THREE.MeshStandardMaterial({ roughness: 0.55, map: paint(512, 1024, 1, (g) => {
    g.fillStyle = '#7c4218'
    g.fillRect(0, 0, 512, 1024)
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '50,22,6' : '186,112,52'},${Math.random() * 0.2})`
      g.fillRect(Math.random() * 512, Math.random() * 1024, 1 + Math.random() * 2, 60 + Math.random() * 300)
    }
    for (const x of [0, 256]) for (let r = 0; r < 5; r++) for (const c of [0, 1]) {
      const [px, py] = [x + 24 + c * 110, 40 + r * 194]
      g.fillStyle = 'rgba(38,16,4,.75)'
      g.fillRect(px, py, 96, 164)
      g.fillStyle = '#9a5a26'
      g.fillRect(px + 9, py + 11, 80, 146)
      g.fillStyle = 'rgba(255,196,124,.35)'
      g.fillRect(px + 9, py + 11, 80, 5)
      g.fillStyle = 'rgba(60,26,8,.5)'
      g.fillRect(px + 24, py + 34, 50, 100)
      g.fillStyle = '#a8662e'
      g.fillRect(px + 28, py + 40, 42, 90)
    }
    g.fillStyle = '#2a1206'
    g.fillRect(253, 0, 6, 1024)
    g.fillStyle = '#d9b25a'
    g.fillRect(232, 500, 8, 60)
    g.fillRect(272, 500, 8, 60)
  }) })
  const icon = new THREE.MeshStandardMaterial({ roughness: 0.5, map: paint(512, 512, 1, (g) => {
    g.fillStyle = '#efece4'
    g.fillRect(0, 0, 512, 512)
    g.fillStyle = '#a3221c'
    g.font = '600 74px Oswald'
    g.textAlign = 'center'
    g.fillText('ХРАМ', 256, 92)
    g.fillRect(146, 122, 220, 300)
    g.fillStyle = '#d6a440'
    g.fillRect(160, 136, 192, 272)
    g.fillStyle = '#e9c878'
    g.beginPath()
    g.arc(244, 226, 62, 0, 7)
    g.fill()
    g.fillStyle = '#6e1a1c'
    g.beginPath()
    g.ellipse(244, 330, 78, 104, 0, Math.PI, 0)
    g.lineTo(322, 408)
    g.lineTo(166, 408)
    g.fill()
    g.beginPath()
    g.arc(244, 228, 46, 0, 7)
    g.fill()
    g.fillStyle = '#c98f5c'
    g.beginPath()
    g.ellipse(246, 234, 25, 32, 0.14, 0, 7)
    g.fill()
    g.fillStyle = '#e9c878'
    g.beginPath()
    g.arc(306, 300, 32, 0, 7)
    g.fill()
    g.fillStyle = '#c98f5c'
    g.beginPath()
    g.ellipse(306, 302, 17, 21, 0, 0, 7)
    g.fill()
    g.fillStyle = '#c4762c'
    g.fillRect(280, 324, 56, 84)
  }) })
  const lantern = new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffb45e, emissiveIntensity: LOOK.lamps ? 4 : 0.3 })
  icon.emissiveMap = icon.map
  icon.emissive.setHex(0xffffff)
  icon.emissiveIntensity = LOOK.lamps ? 0.1 : 0
  for (const map of [wood.map!, icon.map!, hall]) map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping

  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const own = [glass, wood, icon] as THREE.Material[]
  const put = (material: THREE.Material, source: THREE.BufferGeometry, side?: Side) => {
    const geometry = source.index ? source.toNonIndexed() : source
    const [p, n] = [geometry.getAttribute('position'), geometry.getAttribute('normal')]
    if (side?.round) for (let i = 0; i < p.count; i++) {
      const [r, a] = [side.round + p.getZ(i), p.getX(i) / side.round]
      const [s, c] = [Math.sin(a), Math.cos(a)]
      p.setXYZ(i, r * s, p.getY(i), r * c)
      n.setXYZ(i, n.getX(i) * c + n.getZ(i) * s, n.getY(i), n.getZ(i) * c - n.getX(i) * s)
    }
    if (side) geometry.rotateY(side.turn).translate(side.x, 0, side.z)
    if (!own.includes(material)) {
      const uv = new Float32Array(p.count * 2)
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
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
    parts.set(material, [...(parts.get(material) ?? []), geometry])
  }
  const mesh = (quads: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3][], crease = 0) => {
    const [at, normal] = [[] as number[], [] as number[]]
    for (const [a, b, c, d, n] of quads) {
      const way = c.clone().sub(a).cross(d.clone().sub(b)).dot(n) > 0
      for (const [p, q, r] of way ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]]) {
        if (q.clone().sub(p).cross(r.clone().sub(p)).lengthSq() < 1e-10) continue
        for (const v of [p, q, r]) {
          at.push(v.x, v.y, v.z)
          normal.push(n.x, n.y, n.z)
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
    return crease ? toCreasedNormals(geometry, crease) : geometry
  }
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const box = (material: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, side?: Side) => put(material, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, side?.round ? Math.max(1, Math.ceil((x1 - x0) / 0.35)) : 1).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), side)
  const crown = (hole: Hole, x: number) => hole.y + hole.h + (hole.flat ? 0 : Math.sqrt(Math.max(0, (hole.w / 2) ** 2 - (x - hole.x) ** 2)))
  const wall = (material: THREE.Material, side: Side, x0: number, x1: number, y0: number, top: number | ((x: number) => number), holes: Hole[] = [], depth = 0.32, extra: number[] = []) => {
    const roof = typeof top === 'number' ? () => top : top
    const cuts = [x0, x1, ...extra]
    for (const h of holes) for (let i = 0; i <= 12; i++) if (!h.flat || i % 12 === 0) cuts.push(h.x - (Math.cos((i / 12) * Math.PI) * h.w) / 2)
    if (side.round) for (let x = x0; x < x1; x += 0.36) cuts.push(x)
    const xs = cuts.sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 1e-4)
    const quads: Parameters<typeof mesh>[0] = []
    for (let i = 0; i + 1 < xs.length; i++) {
      const [a, b] = [xs[i], xs[i + 1]]
      let [ya, yb] = [y0, y0]
      for (const h of holes.filter((h) => (a + b) / 2 > h.x - h.w / 2 && (a + b) / 2 < h.x + h.w / 2).sort((p, q) => p.y - q.y)) {
        const [ta, tb] = [crown(h, a), crown(h, b)]
        quads.push([V(a, ya, 0), V(b, yb, 0), V(b, h.y, 0), V(a, h.y, 0), V(0, 0, 1)])
        quads.push([V(a, h.y, 0), V(b, h.y, 0), V(b, h.y, -depth), V(a, h.y, -depth), V(0, 1, 0)])
        quads.push([V(a, ta, 0), V(b, tb, 0), V(b, tb, -depth), V(a, ta, -depth), V(tb - ta, a - b, 0).normalize()])
        ya = ta
        yb = tb
      }
      quads.push([V(a, ya, 0), V(b, yb, 0), V(b, roof(b), 0), V(a, roof(a), 0), V(0, 0, 1)])
      quads.push([V(a, roof(a), 0), V(b, roof(b), 0), V(b, roof(b), -depth), V(a, roof(a), -depth), V(roof(a) - roof(b), b - a, 0).normalize()])
    }
    for (const h of holes) for (const s of [-1, 1]) {
      const x = h.x + (s * h.w) / 2
      quads.push([V(x, h.y, 0), V(x, h.y + h.h, 0), V(x, h.y + h.h, -depth), V(x, h.y, -depth), V(-s, 0, 0)])
    }
    put(material, mesh(quads), side)
  }
  const ring = (material: THREE.Material, path: Point[], profile: Point[], closed = true) => {
    const count = path.length
    const way = (i: number) => {
      const [a, b] = [path[(i + count) % count], path[(i + 1 + count) % count]]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      return [(a[1] - b[1]) / long, (b[0] - a[0]) / long]
    }
    const mitre = path.map((_, i) => {
      const [p, q] = [closed || i ? way(i - 1) : way(i), closed || i < count - 1 ? way(i) : way(i - 1)]
      const k = 1 / (1 + p[0] * q[0] + p[1] * q[1])
      return [(p[0] + q[0]) * k, (p[1] + q[1]) * k]
    })
    const quads: Parameters<typeof mesh>[0] = []
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const j = (i + 1) % count
      const n = way(i)
      const spot = (k: number, [out, y]: Point) => V(path[k][0] + mitre[k][0] * out, y, path[k][1] + mitre[k][1] * out)
      for (let k = 0; k + 1 < profile.length; k++) {
        const [a, b] = [profile[k], profile[k + 1]]
        const [run, rise] = [b[0] - a[0], b[1] - a[1]]
        quads.push([spot(i, a), spot(j, a), spot(j, b), spot(i, b), V(n[0] * rise, -run, n[1] * rise).normalize()])
      }
    }
    put(material, mesh(quads, 0.55))
  }
  const blocks = (material: THREE.Material, path: Point[], closed: boolean, step: number, w: number, y0: number, y1: number, z0: number, z1: number) => {
    const last = closed ? path.length : path.length - 1
    let total = 0
    for (let i = 0; i < last; i++) total += Math.hypot(path[(i + 1) % path.length][0] - path[i][0], path[(i + 1) % path.length][1] - path[i][1])
    const smooth = path.length > 9
    let walked = 0
    let next = smooth ? total / Math.round(total / step) / 2 : 0
    for (let i = 0; i < last; i++) {
      const [a, b] = [path[i], path[(i + 1) % path.length]]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      const side = (s: number): Side => ({ x: a[0] + ((b[0] - a[0]) * s) / long, z: a[1] + ((b[1] - a[1]) * s) / long, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) })
      if (smooth) for (; next < walked + long; next += total / Math.round(total / step)) box(material, -w / 2, w / 2, y0, y1, z0, z1, side(next - walked))
      else {
        const n = Math.round((long + 2 * z1 - w) / step)
        for (let k = 0; k <= n; k++) box(material, -w / 2, w / 2, y0, y1, z0, z1, side(-z1 + w / 2 + (k / n) * (long + 2 * z1 - w)))
      }
      walked += long
    }
  }
  const rect = (x0: number, x1: number, z0: number, z1: number): Point[] => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]
  const arc = (x: number, z: number, r: number, from: number, to: number, n: number): Point[] => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.sin(from + ((to - from) * i) / n), z + r * Math.cos(from + ((to - from) * i) / n)])
  const lathe = (material: THREE.Material, x: number, z: number, profile: Point[], n = 32, turn = 0) => {
    const path = arc(x, z, 1, turn, turn + Math.PI * 2, n).slice(0, n)
    const quads: Parameters<typeof mesh>[0] = []
    for (let i = 0; i < n; i++) {
      const [a, b] = [path[i], path[(i + 1) % n]]
      const spot = (p: Point, [r, y]: Point) => V(x + (p[0] - x) * r, y, z + (p[1] - z) * r)
      const m = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z]
      for (let k = 0; k + 1 < profile.length; k++) {
        const [p, q] = [profile[k], profile[k + 1]]
        quads.push([spot(a, p), spot(b, p), spot(b, q), spot(a, q), V(m[0] * (q[1] - p[1]), p[0] - q[0], m[1] * (q[1] - p[1])).normalize()])
      }
    }
    put(material, mesh(quads, n < 13 ? 0.3 : 0.6))
  }

  const pane = (side: Side, h: Hole, across: number, z = -0.3) => {
    const shape = new THREE.Shape().moveTo(-h.w / 2, 0).lineTo(h.w / 2, 0).lineTo(h.w / 2, h.h)
    if (!h.flat) shape.absarc(0, h.h, h.w / 2, 0, Math.PI, false)
    else shape.lineTo(-h.w / 2, h.h)
    const tall = h.h + (h.flat ? 0 : h.w / 2)
    const sheet = new THREE.ShapeGeometry(shape, 14)
    const [p, uv] = [sheet.getAttribute('position'), sheet.getAttribute('uv')]
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / h.w + 0.5, p.getY(i) / tall)
    put(glass, sheet.translate(h.x, h.y, z), side)
    for (let i = 0; i <= across; i++) {
      const x = -h.w / 2 + (i / across) * h.w
      const fat = i % across ? 0.022 : 0.05
      const c = THREE.MathUtils.clamp(x, -h.w / 2 + fat, h.w / 2 - fat)
      box(white, h.x + c - fat, h.x + c + fat, h.y, crown(h, h.x + (i % across ? x : c)), z, z + 0.07, side)
    }
    const rows = Math.max(1, Math.round(h.h / 0.44))
    for (let i = 0; i <= rows; i++) {
      const fat = i % rows ? 0.02 : 0.045
      box(white, h.x - h.w / 2, h.x + h.w / 2, h.y + (i / rows) * h.h - (i ? fat : 0), h.y + (i / rows) * h.h + fat * (i ? 1 : 2), z, z + 0.075, side)
    }
    if (!h.flat && h.w > 0.9) {
      const y = h.w * 0.27
      const x = Math.sqrt((h.w / 2) ** 2 - y * y)
      box(white, h.x - x, h.x + x, h.y + h.h + y - 0.02, h.y + h.h + y + 0.02, z, z + 0.07, side)
    }
    if (!h.flat) band(side, h.x, h.y + h.h, h.w / 2 - 0.07, h.w / 2 + 0.02, z, z + 0.08)
  }
  const band = (side: Side, x: number, y: number, r0: number, r1: number, z0: number, z1: number, material: THREE.Material = white) => {
    const shape = new THREE.Shape().absarc(0, 0, r1, 0, Math.PI, false)
    shape.absarc(0, 0, r0, Math.PI, 0, true)
    put(material, new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false, curveSegments: 10 }).translate(x, y, z0), side)
  }
  const brow = (side: Side, holes: Hole[], x0: number, x1: number, grow = 0.3, key = false) => {
    let from = x0
    for (const h of [...holes].sort((a, b) => a.x - b.x)) {
      const [y, r] = [h.y + h.h, h.w / 2 + grow]
      band(side, h.x, y, r - 0.16, r, 0, 0.09)
      band(side, h.x, y, r, r + 0.09, 0, 0.15)
      for (const s of [-1, 1]) box(white, h.x + s * (r - 0.03) - 0.13, h.x + s * (r - 0.03) + 0.13, y - 0.17, y, 0, 0.13, side)
      if (h.x - r - 0.1 > from) box(white, from, h.x - r - 0.09, y - 0.13, y, 0, 0.1, side)
      from = h.x + r + 0.09
      box(white, h.x - h.w / 2 - 0.12, h.x + h.w / 2 + 0.12, h.y - 0.14, h.y, -0.02, 0.13, side)
      if (key) {
        const stone = new THREE.Shape().moveTo(-0.13, 0).lineTo(0.13, 0).lineTo(0.2, 0.62).lineTo(-0.2, 0.62)
        put(white, new THREE.ExtrudeGeometry(stone, { depth: 0.22, bevelEnabled: false }).translate(h.x, y + h.w / 2 + 0.04, 0), side)
        box(white, h.x - 0.27, h.x + 0.27, y + h.w / 2 + 0.66, y + h.w / 2 + 0.76, 0, 0.29, side)
      }
    }
    if (x1 > from) box(white, from, x1, holes[0].y + holes[0].h - 0.13, holes[0].y + holes[0].h, 0, 0.1, side)
  }
  const gable = (side: Side, w: number, y: number, rise: number, back: number, eye: number, teeth = 0) => {
    const chevron = (half: number, up: number, thick: number, z0: number, z1: number, material: THREE.Material) => {
      const k = (thick * half) / up
      const shape = new THREE.Shape().moveTo(-half, y).lineTo(0, y + up).lineTo(half, y).lineTo(half - k, y).lineTo(0, y + up - thick).lineTo(k - half, y)
      put(material, new THREE.ExtrudeGeometry(shape, { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), side)
    }
    const k = rise / w
    put(white, new THREE.ShapeGeometry(new THREE.Shape().moveTo(-w, y).lineTo(w, y).lineTo(0, y + rise)), side)
    chevron(w, rise, 0.36, 0, 0.2, white)
    chevron(w + 0.16, rise + 0.16 * k, 0.24, 0, 0.42, white)
    chevron(w + 0.28, rise + 0.28 * k, 0.16, 0, 0.56, white)
    chevron(w + 0.36, rise + 0.36 * k, 0.1, -back, 0.64, green)
    if (teeth) for (const s of [-1, 1]) for (let i = 1; i <= teeth; i++) {
      const x = (i / (teeth + 1)) * w
      put(white, new THREE.BoxGeometry(0.17, 0.16, 0.24).rotateZ(-s * Math.atan(k)).translate(s * x, y + rise - x * k - 0.36, 0.3), side)
    }
    if (eye) {
      const o = y + rise * 0.4
      put(glass, new THREE.CircleGeometry(eye, 24).translate(0, o, 0.03), side)
      put(white, new THREE.TorusGeometry(eye + 0.05, 0.1, 8, 28).translate(0, o, 0.04), side)
      for (const turn of [0, Math.PI / 2]) put(white, new THREE.BoxGeometry(eye * 2, 0.05, 0.05).rotateZ(turn).translate(0, o, 0.05), side)
    }
  }
  const cross = (x: number, y: number, z: number, tall: number) => {
    const t = tall * 0.035
    const bar = (wide: number, at: number, lean = 0) => {
      put(gold, new THREE.BoxGeometry(t * 1.6, t * 2, wide * tall).rotateX(lean).translate(x, y + at * tall, z))
      if (!lean) for (const s of [-1, 1]) put(gold, new THREE.OctahedronGeometry(t * 1.9).translate(x, y + at * tall, z + (s * wide * tall) / 2))
    }
    put(gold, new THREE.BoxGeometry(t * 1.6, tall, t * 2).translate(x, y + tall / 2, z))
    put(gold, new THREE.OctahedronGeometry(t * 1.9).translate(x, y + tall, z))
    bar(0.26, 0.84)
    bar(0.56, 0.66)
    bar(0.34, 0.34, 0.45)
    put(gold, new THREE.TorusGeometry(tall * 0.13, t * 0.6, 6, 20, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(x, y + tall * 0.2, z))
  }
  const cupola = (x: number, y: number, z: number, s: number) => {
    lathe(white, x, z, [[0.95, 0], [0.95, 0.16], [0.7, 0.22], [0.66, 1.05], [0.8, 1.12], [0.92, 1.26], [0.92, 1.34], [0, 1.36]].map(([r, h]) => [r * s, y + h * s]), 20)
    lathe(gold, x, z, [[0.99, 1.32], [0.99, 1.37], [0.86, 1.5], [0.62, 1.74], [0.36, 1.92], [0.22, 2], [0.19, 2.1], [0.29, 2.18], [0.35, 2.32], [0.29, 2.5], [0.13, 2.68], [0.05, 2.84], [0, 2.9]].map(([r, h]) => [r * s, y + h * s]), 20)
    cross(x, y + 2.8 * s, z, 1.15 * s)
  }
  const cornice = (path: Point[], y: number, closed: boolean, out: number, high: number) => {
    ring(white, path, [[0, y - high * 1.7], [0.07, y - high * 1.7], [0.07, y - high * 1.52], [0.02, y - high * 1.48]], closed)
    ring(white, path, [[0, y - high], [0.1, y - high * 0.94], [0.14, y - high * 0.66], [out * 0.55, y - high * 0.6], [out * 0.62, y - high * 0.42], [out * 0.92, y - high * 0.36], [out * 0.92, y - high * 0.12], [out, y - high * 0.06], [out, y], [-0.4, y + 0.03]], closed)
    ring(green, path, [[out + 0.05, y - 0.03], [out + 0.05, y + 0.02], [-0.3, y + 0.07]], closed)
  }

  const turns = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 }

  const porch: Side = { x: 4.7, z: 0, turn: turns.west }
  const entry: Hole = { x: 0, y: 0, w: 2.1, h: 3.05, flat: true }
  wall(white, porch, -4.5, 4.5, 0, 5.05, [entry], 0.35)
  put(wood, new THREE.PlaneGeometry(2.1, 3.05).translate(0, 1.525, -0.3), porch)
  for (const s of [-1, 1]) box(white, s * 1.13 - 0.18, s * 1.13 + 0.18, 0, 3.05, 0, 0.1, porch)
  box(white, -1.31, 1.31, 3.05, 3.4, 0, 0.1, porch)
  box(white, -1.45, 1.45, 3.4, 3.52, 0, 0.26, porch)
  put(icon, new THREE.PlaneGeometry(1, 1).translate(0, 4.06, 0.02), porch)
  band(porch, 0, 3.56, 1.06, 1.22, 0, 0.08)
  band(porch, 0, 3.56, 1.22, 1.34, 0, 0.16)
  box(white, -0.15, 0.15, 4.66, 5.03, 0, 0.24, porch)
  for (const s of [-1, 1]) {
    for (const d of [2.32, 4.12]) {
      box(white, s * d - 0.36, s * d + 0.36, 0, 5.05, 0, 0.16, porch)
      lathe(white, 0.72, s * d, [[0.52, 0], [0.52, 0.12], [0.46, 0.14], [0.49, 0.22], [0.42, 0.3], [0.4, 0.34], [0.4, 1.7], [0.34, 4.6], [0.38, 4.62], [0.38, 4.69], [0.34, 4.72], [0.35, 4.8], [0.43, 4.9]], 20)
      box(white, 0.27, 1.17, 4.9, 5.05, s * d - 0.45, s * d + 0.45)
    }
    const side: Side = { x: 7.4, z: s * 4.5, turn: s > 0 ? turns.south : turns.north }
    const h: Hole = { x: 0, y: 1.1, w: 1.05, h: 1.9 }
    wall(white, side, -3, 3, 0, 5.05, [h])
    pane(side, h, 3)
    brow(side, [h], -2.4, 2.4)
    for (const x of [-2.35, 2.35]) box(white, x - 0.36, x + 0.36, 0, 5.05, 0, 0.1, side)
  }
  box(white, 0.25, 10.4, 5.05, 5.3, -4.55, 4.55)
  const beam = rect(0.3, 10.4, -4.55, 4.55)
  ring(white, beam, [[-0.6, 5.05], [0, 5.05], [0, 5.33], [0.05, 5.33], [0.05, 5.6], [0.1, 5.62], [0.1, 5.7], [0, 5.72]])
  cornice(beam, 6.55, true, 0.62, 0.62)
  ring(white, beam, [[0, 5.7], [0, 6]])
  blocks(white, beam, true, 0.46, 0.2, 6.1, 6.24, 0.08, 0.5)
  gable({ x: 0.3, z: 0, turn: turns.west }, 4.75, 6.58, 1.62, 10.3, 0, 11)

  for (const s of [-1, 1]) {
    const [out, wing] = [s > 0 ? turns.south : turns.north, 10.05]
    const front: Side = { x: 14, z: s * wing, turn: out }
    const three: Hole[] = [-2.3, 0, 2.3].map((x) => ({ x, y: 1.2, w: 1.15, h: 2.05 }))
    wall(rustic, front, -3.9, 4.2, 0, 6.2, three)
    three.forEach((h) => pane(front, h, 3))
    brow(front, three, -3.9, 4)
    const west: Side = { x: 10.1, z: 0, turn: turns.west }
    const slope = (x: number) => 6.2 + (wing - Math.abs(x)) * 0.19
    const [w0, w1] = s > 0 ? [4.4, wing] : [-wing, -4.4]
    wall(rustic, west, w0, w1, 0, slope)
    for (const [thick, z, up, material] of [[0.3, 0.12, -0.36, white], [0.2, 0.34, -0.18, white], [0.07, 0.42, 0, green]] as const) {
      const line = new THREE.Shape()
      const [a, b] = [s < 0 ? w0 - 0.5 : w0, s > 0 ? w1 + 0.5 : w1]
      line.moveTo(a, slope(a) + up).lineTo(b, slope(b) + up).lineTo(b, slope(b) + up + thick).lineTo(a, slope(a) + up + thick)
      put(material, new THREE.ExtrudeGeometry(line, { depth: z + 0.05, bevelEnabled: false }).translate(0, 0, -0.05), west)
    }
    const eave: Point[] = s > 0 ? [[10.1, wing], [18.6, wing]] : [[18.6, -wing], [10.1, -wing]]
    cornice(eave, 6.2, false, 0.45, 0.5)
    for (const [u0, u1, v0, y0, v1, y1] of [[10, 26, 10.4, 6.2, 4, 7.36], [18, 26, 4, 7.36, 0, 8.05]]) put(green, mesh([[V(u0, y0, s * v0), V(u1, y0, s * v0), V(u1, y1, s * v1), V(u0, y1, s * v1), V(0, 1, s * 0.18).normalize()]]))
    const lunette: Side = { x: 20.6, z: s * 5.2, turn: out }
    put(glass, new THREE.CircleGeometry(0.85, 20, 0, Math.PI).translate(0, 7.35, 0), lunette)
    band(lunette, 0, 7.35, 0.8, 1.05, -0.2, 0.1)
    for (const a of [0.8, 1.57, 2.34]) put(white, new THREE.BoxGeometry(0.85, 0.05, 0.06).translate(0.42, 0, 0).rotateZ(a).translate(0, 7.35, 0.02), lunette)
    band(lunette, 0, 7.35, 1.03, 1.12, -3.4, 0.2, green)

    for (const [u, v, r, angle, dome] of [[21.9, 8.8, 4.15, 1.02, 2.2], [29.5, 6.95, 3.65, 0.98, 2]]) {
      const apse: Side = { x: u, z: s * v, turn: out, round: r }
      const holes: Hole[] = [-angle, 0, angle].map((a) => ({ x: a * r, y: 1.15, w: 1.2, h: 2.15 }))
      const half = (Math.PI / 2) * r
      wall(white, apse, -half, half, 0, 6.2, holes)
      holes.forEach((h) => pane(apse, h, 3))
      brow(apse, holes, -half, half)
      box(white, -half, half, 0.62, 0.74, 0, 0.07, apse)
      cornice(arc(u, s * v, r, out - Math.PI / 2, out + Math.PI / 2, 24), 6.2, false, 0.42, 0.5)
      lathe(green, u, s * v, Array.from({ length: 11 }, (_, i) => [(r + 0.44) * Math.cos((i / 10) * 1.5708), 6.22 + dome * Math.sin((i / 10) * 1.5708)]), 40)
      cupola(u, 6.2 + dome - 0.12, s * v, 0.95)
      put(granite, new THREE.CylinderGeometry(r + 0.14, r + 0.14, -FOOT, 40).translate(u, FOOT / 2, s * v))
    }
  }

  const T = 14.3
  for (const turn of Object.values(turns)) {
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)]
    const low: Side = { x: T + dx * 4.25, z: dz * 4.25, turn }
    wall(white, low, -4.25, 4.25, 5.8, 9.2)
    if (dz) gable({ x: T + dx * 4.55, z: dz * 4.55, turn }, 3.75, 7.2, 1.55, 1, 0.42)
    const high: Side = { x: T + dx * 3.9, z: dz * 3.9, turn }
    const moon: Hole = { x: 0, y: 12.55, w: 1.7, h: 0.02 }
    const square: Hole = { x: 0, y: 10.35, w: 1.25, h: 1.5, flat: true }
    wall(white, high, -3.9, 3.9, 9.2, 14.6, [moon, square])
    pane(high, moon, 4)
    pane(high, square, 4)
    band(high, 0, 12.55, 0.98, 1.16, 0, 0.09)
    band(high, 0, 12.55, 1.16, 1.27, 0, 0.16)
    box(white, -1.35, 1.35, 12.4, 12.55, 0, 0.16, high)
    for (const s of [-1, 1]) {
      box(white, s * 1.12 - 0.13, s * 1.12 + 0.13, 10.05, 12.4, 0, 0.08, high)
      box(white, s * 3.5 - 0.4, s * 3.5 + 0.4, 9.45, 13.4, 0, 0.07, high)
    }
    box(white, -1.4, 1.4, 9.92, 10.07, 0, 0.18, high)
  }
  ring(white, rect(T - 4.25, T + 4.25, -4.25, 4.25), [[0, 8.85], [0.12, 8.9], [0.16, 9.02], [0.32, 9.08], [0.32, 9.2], [-0.36, 9.3]])
  const shaft = rect(T - 3.9, T + 3.9, -3.9, 3.9)
  ring(white, shaft, [[0, 9.2], [0.12, 9.2], [0.12, 9.42], [0, 9.46]])
  ring(white, shaft, [[0, 13.4], [0.1, 13.42], [0.1, 13.6], [0.02, 13.64]])
  ring(white, shaft, [[0, 14.2], [0.14, 14.24], [0.18, 14.42], [0.62, 14.72], [0.7, 14.74], [0.7, 15], [0.78, 15.04], [0.86, 15.2], [0.86, 15.3], [-0.5, 15.4]])
  blocks(white, shaft, true, 0.52, 0.24, 14.44, 14.72, 0.1, 0.64)
  ring(green, shaft, [[0.9, 15.27], [0.9, 15.32], [-0.5, 15.43]])
  ring(white, rect(T - 3.45, T + 3.45, -3.45, 3.45), [[0, 15.3], [0, 15.95], [0.08, 15.98], [0.08, 16.08], [-3.4, 16.12]])

  lathe(white, T, 0, [[3.42, 16.05], [3.42, 16.25], [3.2, 16.4], [3.2, 16.62], [2.95, 16.66]], 48)
  for (let k = 0; k < 4; k++) {
    const side: Side = { x: T, z: 0, turn: (k * Math.PI) / 2, round: 2.95 }
    const h: Hole = { x: 0, y: 16.95, w: 2, h: 3.95 }
    const half = (Math.PI / 4) * 2.95
    wall(white, side, -half, half, 16.6, 23.9, [h], 0.5)
    band(side, 0, h.y + h.h, 1.04, 1.2, 0, 0.08)
    band(side, 0, h.y + h.h, 1.2, 1.3, 0, 0.14)
    for (const s of [-1, 1]) {
      box(white, s * 1.14 - 0.12, s * 1.14 + 0.12, 16.95, 21, 0, 0.07, side)
      box(white, s * 1.17 - 0.17, s * 1.17 + 0.17, 20.86, 21.02, 0, 0.13, side)
      const a = (k * Math.PI) / 2 + s * (Math.PI / 4 - 0.17)
      lathe(white, T + 3.08 * Math.sin(a), 3.08 * Math.cos(a), [[0.33, 16.6], [0.33, 16.74], [0.27, 16.82], [0.24, 16.9], [0.2, 22.5], [0.25, 22.54], [0.22, 22.6], [0.32, 22.76], [0.32, 22.9]], 14)
    }
    const inner = arc(T, 0, 2.45, (k * Math.PI) / 2 + 0.42, (k * Math.PI) / 2 + Math.PI / 2 - 0.42, 8)
    ring(white, inner.reverse(), [[0, 16.6], [0, 23.5]], false)
    box(iron, -0.98, 0.98, 17.9, 17.94, -0.3, -0.26, side)
    for (let i = -4; i <= 4; i++) box(iron, i * 0.22 - 0.012, i * 0.22 + 0.012, 16.95, 17.92, -0.29, -0.265, side)
  }
  lathe(white, T, 0, [[0.05, 16.9], [2.7, 16.9]], 32)
  put(white, new THREE.CircleGeometry(2.7, 32).rotateX(Math.PI / 2).translate(T, 22.25, 0))
  lathe(white, T, 0, [[2.95, 22.85], [3.36, 22.9], [3.36, 23.25], [3.42, 23.28], [3.42, 23.4], [3.3, 23.42], [3.3, 24.05], [3.42, 24.12], [3.46, 24.25], [3.82, 24.35], [3.86, 24.6], [3.98, 24.7], [3.98, 24.85], [3, 24.92]], 44)
  blocks(white, arc(T, 0, 3.3, 0, Math.PI * 2, 56), false, 0.42, 0.18, 24.18, 24.34, 0.1, 0.48)
  lathe(gold, T, 0, [[4.02, 24.82], [4.02, 24.88], [3.3, 25.16], [2.72, 25.35], [2.72, 25.5], [2.58, 25.54], [2.52, 26], [2.28, 26.6], [1.86, 27.2], [1.36, 27.62], [1.02, 27.8], [0.98, 27.92], [0.82, 28], [0.7, 28.4], [0.5, 29.9], [0.3, 32.3], [0.13, 34.6], [0.1, 34.7], [0.22, 34.8], [0.27, 34.95], [0.22, 35.1], [0.08, 35.2], [0, 35.25]], 40)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const rib = new THREE.CatmullRomCurve3([[2.6, 25.55], [2.54, 26], [2.3, 26.6], [1.88, 27.2], [1.38, 27.62], [1.04, 27.8]].map(([r, y]) => V(T + r * Math.sin(a), y, r * Math.cos(a))))
    put(gold, new THREE.TubeGeometry(rib, 7, 0.035, 4))
  }
  cross(T, 35.15, 0, 2.15)
  lathe(gold, T, 0, [[0.86, 19.35], [0.9, 19.4], [0.74, 19.6], [0.58, 20], [0.5, 20.4], [0.42, 20.6], [0.2, 20.72], [0, 20.75]], 20)
  for (const [x, z, r] of [[1.35, 0.9, 0.34], [-1.3, 0.95, 0.28], [1.3, -0.95, 0.3], [-1.35, -0.9, 0.24]]) lathe(gold, T + x, z, [[r, 19.8], [r * 0.8, 19.8 + r * 0.4], [r * 0.55, 19.8 + r * 1.2], [0, 19.8 + r * 1.5]], 14)
  box(granite, T - 2.4, T + 2.4, 20.75, 20.95, -0.1, 0.1)
  for (const x of [-1.32, 1.32]) box(granite, T + x - 0.07, T + x + 0.07, 20.6, 20.75, -2, 2)
  for (const [x, z, y] of [[1.35, 0.9, 20.3], [-1.3, 0.95, 20.2], [1.3, -0.95, 20.25], [-1.35, -0.9, 20.15]]) box(granite, T + x - 0.02, T + x + 0.02, y, 20.65, z - 0.02, z + 0.02)

  const [C, W] = [32.1, 6.72]
  for (const turn of Object.values(turns)) {
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)]
    const face: Side = { x: C + dx * W, z: dz * W, turn }
    if (dz) {
      const doorAt = 2.05 * dz
      const windows: Hole[] = [-3.05, 0, 3.05].map((x) => ({ x, y: 7.05, w: 1.2, h: 2.1 }))
      const door: Hole = { x: doorAt, y: 0, w: 1.5, h: 2.35 }
      const low: Hole = { x: 4.95 * dz, y: 1.15, w: 1.15, h: 2.2 }
      wall(white, face, -W, W, 0, 13.4, [...windows, door, low])
      windows.forEach((h) => pane(face, h, 3))
      brow(face, windows, -W, W, 0.26, true)
      pane(face, low, 3)
      brow(face, [low], Math.min(low.x - 1, low.x + 1), Math.max(low.x - 1, low.x + 1))
      put(wood, new THREE.PlaneGeometry(1.5, 2.35).translate(doorAt, 1.175, -0.28), face)
      put(iron, new THREE.CircleGeometry(0.75, 20, 0, Math.PI).translate(doorAt, 2.35, -0.28), face)
      brow(face, [door], doorAt - 1, doorAt + 1, 0.22)
      const canopy = new THREE.Shape().absarc(0, 0, 1.12, 0.1, Math.PI - 0.1, false)
      canopy.absarc(0, 0, 1.05, Math.PI - 0.1, 0.1, true)
      put(iron, new THREE.ExtrudeGeometry(canopy, { depth: 1, bevelEnabled: false, curveSegments: 10 }).translate(doorAt, 2.4, 0.1), face)
      const steps = Math.max(3, Math.round(-(ground(C + dx * W + 2.05, dz * (W + 3)) - BASE) / 0.17))
      box(granite, doorAt - 1.5, doorAt + 1.5, FOOT, 0, 0, 1.7, face)
      for (let i = 0; i < steps; i++) box(granite, doorAt - 1.2, doorAt + 1.2, FOOT, -0.17 * (i + 1), 1.7, 2 + i * 0.31, face)
      for (const s of [-1, 1]) {
        for (let i = 0; i <= 9; i++) box(iron, doorAt + s * 1.4 - 0.015, doorAt + s * 1.4 + 0.015, 0, 0.95, 0.15 + i * 0.165, 0.18 + i * 0.165, face)
        box(iron, doorAt + s * 1.4 - 0.03, doorAt + s * 1.4 + 0.03, 0.95, 1, 0.1, 1.68, face)
      }
      const [flat, ramp] = [churchPoint(C + 2.05, dz * (W + 0.85), BASE + FOOT / 2), Math.atan(0.17 / 0.31)]
      world.createCollider(RAPIER.ColliderDesc.cuboid(1.5, -FOOT / 2, 0.85).setTranslation(flat.x, flat.y, flat.z).setRotation(spin))
      const long = Math.hypot(steps * 0.31, steps * 0.17)
      const mid = churchPoint(C + 2.05, dz * (W + 1.7 + steps * 0.155 - 0.1 * Math.sin(ramp)), BASE - steps * 0.085 - 0.1 * Math.cos(ramp))
      world.createCollider(RAPIER.ColliderDesc.cuboid(1.2, 0.1, long / 2).setTranslation(mid.x, mid.y, mid.z).setRotation(spin.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), dz * ramp))))
    } else wall(white, face, -W, W, 0, 13.4)
    for (const s of [-1, 1]) box(white, s * (W - 0.45) - 0.42, s * (W - 0.45) + 0.42, 6.5, 10.7, 0, 0.08, face)
    gable({ x: C + dx * (W + 0.12), z: dz * (W + 0.12), turn }, 4.8, 13.5, 2.1, 5.2, 0.5)
  }
  const cube = rect(C - W, C + W, -W, W)
  ring(white, cube, [[0, 5.95], [0.12, 6], [0.16, 6.14], [0.34, 6.2], [0.34, 6.32], [0, 6.42]])
  ring(white, cube, [[0, 10.7], [0.14, 10.74], [0.14, 10.92], [0.24, 10.96], [0.24, 11.06], [0, 11.1]])
  ring(white, cube, [[0, 11.5], [0.06, 11.5], [0.06, 11.6], [0, 11.62]])
  ring(white, cube, [[0, 12.35], [0.14, 12.4], [0.18, 12.6], [0.36, 12.66], [0.4, 12.86], [0.66, 12.94], [0.66, 13.2], [0.78, 13.3], [0.78, 13.45], [0, 13.52]])
  ring(green, cube, [[0.83, 13.42], [0.83, 13.48], [-0.4, 14.5], [-1.5, 16.1], [-2.8, 17.4], [-3.7, 18.1], [-4.3, 18.4]])
  lathe(white, C, 0, [[3.05, 18.1], [3.05, 18.6], [2.75, 18.68]], 8, Math.PI / 8)
  for (let k = 0; k < 8; k++) {
    const [turn, reach] = [(k * Math.PI) / 4, 2.45]
    const side: Side = { x: C + Math.sin(turn) * reach, z: Math.cos(turn) * reach, turn }
    const half = reach * Math.tan(Math.PI / 8)
    const h: Hole = { x: 0, y: 19.35, w: 0.86, h: 1.85 }
    wall(white, side, -half, half, 18.6, 22.8, [h], 0.22)
    pane(side, h, 2, -0.2)
    band(side, 0, h.y + h.h, 0.5, 0.64, 0, 0.09)
    box(white, -0.6, 0.6, 19.2, 19.35, -0.02, 0.12, side)
    for (const s of [-1, 1]) box(white, s * (half - 0.12) - 0.12, s * (half - 0.12) + 0.12, 18.7, 22.6, 0, 0.07, side)
  }
  const eight = (r: number) => r / Math.cos(Math.PI / 8)
  lathe(white, C, 0, ([[2.45, 22.55], [2.56, 22.6], [2.56, 22.8], [2.7, 22.85], [2.95, 23.05], [2.95, 23.25], [3.05, 23.3], [3.05, 23.45], [2, 23.5]] as Point[]).map(([r, y]) => [eight(r), y]), 8, Math.PI / 8)
  lathe(gold, C, 0, ([[3.09, 23.42], [3.09, 23.5], [2.5, 23.72], [2.34, 23.9], [2.3, 24.3], [2.05, 24.75], [1.55, 25.2], [1.0, 25.48], [0.86, 25.55]] as Point[]).map(([r, y]) => [eight(r), y]), 8, Math.PI / 8)
  lathe(white, C, 0, [[1.0, 25.4], [1.0, 25.6], [0.74, 25.66], [0.68, 26.35], [0.86, 26.45], [0.95, 26.6]], 20)
  lathe(gold, C, 0, [[1.0, 26.56], [1.0, 26.63], [0.74, 26.8], [0.5, 27], [0.34, 27.1], [0.46, 27.22], [0.56, 27.45], [0.46, 27.75], [0.22, 28.05], [0.08, 28.3], [0, 28.4]], 20)
  cross(C, 28.25, 0, 1.8)

  const [E, R] = [40.2, 6.4]
  const altar: Side = { x: E, z: 0, turn: turns.east, round: R }
  const half = (Math.PI / 2) * R
  const five: Hole[] = [-1.36, -0.78, 0, 0.78, 1.36].map((a) => ({ x: a * R, y: 1.15, w: 1.2, h: 2.4 }))
  const niche: Hole = { x: 0, y: 0.95, w: 1.7, h: 2.6 }
  wall(white, altar, -half, half, 0, 6.35, [...five.filter((h) => h.x), niche], 0.32)
  five.filter((h) => h.x).forEach((h) => pane(altar, h, 3))
  brow(altar, [...five.filter((h) => h.x), { ...niche, y: 1.15, h: 2.4 }], -half, half)
  box(white, -0.9, 0.9, 0.9, 4.5, -0.32, -0.12, altar)
  box(white, -half, half, 0.62, 0.74, 0, 0.07, altar)
  for (const s of [-1, 1]) wall(white, { x: 39.5, z: s * R, turn: s > 0 ? 0 : Math.PI }, -0.75, 0.75, 0, 6.35)
  const curve: Point[] = [[38.7, R], ...arc(E, 0, R, 0, Math.PI, 36), [38.7, -R]]
  cornice(curve, 6.35, false, 0.5, 0.55)
  lathe(green, E, 0, Array.from({ length: 13 }, (_, i) => [(R + 0.52) * Math.cos((i / 12) * 1.5708), 6.38 + 3.1 * Math.sin((i / 12) * 1.5708)]), 48)
  box(green, 38.6, E, 6.36, 6.46, -R - 0.5, R + 0.5)
  cupola(E + 1.2, 9.2, 0, 1.15)

  put(granite, new THREE.CylinderGeometry(R + 0.15, R + 0.15, -FOOT, 48).translate(E, FOOT / 2, 0))
  for (const [u0, u1, v] of [[-0.1, 10.2, 4.95], [9.95, 26.2, 10.2], [26, 39, 6.86], [38, 40.2, 6.55]]) box(granite, u0, u1, FOOT, 0, -v, v)
  const skirt: Point[] = [[0, 0], [0.09, 0], [0.09, 0.3], [0, 0.36]]
  ring(white, rect(10.1, 26, -10.05, 10.05), skirt)
  for (const path of [[[4.7, 1.32], [4.7, 4.5], [10.2, 4.5]], [[10.2, -4.5], [4.7, -4.5], [4.7, -1.32]], [[25.4, W], [33.3, W]], [[35, W], [38.82, W], [38.82, -W], [35, -W]], [[33.3, -W], [25.4, -W]]] as Point[][]) ring(white, path, skirt, false)

  const drop = BASE - Math.min(ground(-3, 0), ground(-4.5, 0))
  const count = Math.max(4, Math.round(drop / 0.155))
  const rise = drop / count
  for (let i = 0; i < count; i++) {
    const wide = i < count - 3 ? 1.75 : 2.7 + (i - count + 3) * 0.12
    box(granite, -0.1 - (i + 1) * 0.33, -0.1, FOOT, -rise * (i + 1) + rise * 0.02, -wide, wide)
    box(granite, -0.13 - (i + 1) * 0.33, -0.1 - i * 0.33, -rise * (i + 1) - 0.035 + rise * 0.02, -rise * (i + 1) + 0.012, -wide - 0.01, wide + 0.01)
  }
  const cheek = -0.1 - (count - 3) * 0.33
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [1.75, 2.75] : [-2.75, -1.75]
    box(granite, cheek, -0.05, FOOT, 0.12, a, b)
    box(granite, cheek - 0.06, 0, 0.12, 0.2, a - 0.06, b + 0.06)
    const [x, z] = [cheek + 0.45, s * 2.25]
    lathe(iron, x, z, [[0.2, 0.2], [0.2, 0.32], [0.12, 0.42], [0.09, 0.62], [0.13, 0.68], [0.06, 0.76], [0.045, 1.9], [0.1, 1.94], [0.06, 2], [0.16, 2.08]], 10)
    lathe(lantern, x, z, [[0.13, 2.08], [0.21, 2.5]], 6)
    lathe(iron, x, z, [[0.27, 2.5], [0.27, 2.54], [0.12, 2.68], [0.05, 2.72], [0.04, 2.84], [0, 2.86]], 6)
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * 6.283
      put(iron, new THREE.CylinderGeometry(0.012, 0.012, 0.44, 4).rotateZ(-0.18).rotateY(t).translate(x + Math.cos(t) * 0.175, 2.29, z - Math.sin(t) * 0.175))
    }
    const rail = (x0: number, z0: number, x1: number, z1: number, y: number) => {
      const long = Math.hypot(x1 - x0, z1 - z0)
      const side: Side = { x: x0, z: z0, turn: Math.atan2(z0 - z1, x1 - x0) }
      box(iron, 0, long, y + 0.95, y + 1, -0.025, 0.025, side)
      box(iron, 0, long, y + 0.12, y + 0.15, -0.015, 0.015, side)
      for (let i = 0; i <= Math.round(long / 0.14); i++) box(iron, (i * long) / Math.round(long / 0.14) - 0.01, (i * long) / Math.round(long / 0.14) + 0.01, y + (i % 7 ? 0.13 : 0), y + 0.96, -0.01, 0.01, side)
      for (let i = 0; i < Math.floor(long / 0.42); i++) for (const [h, r] of [[0.38, 0.12], [0.68, 0.09]]) put(iron, new THREE.TorusGeometry(r, 0.012, 4, 12).translate(0.21 + i * 0.42, y + h, 0), side)
    }
    rail(cheek + 0.6, s * 1.9, -0.05, s * 1.9, 0.2)
    rail(1.2, s * 4.35, 4.6, s * 4.35, 0)
    rail(0.45, s * 2.75, 0.45, s * 3.7, 0)
    const c = churchPoint(cheek / 2, s * 2.25, BASE + (FOOT + 0.2) / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid(-cheek / 2, (0.2 - FOOT) / 2, 0.5).setTranslation(c.x, c.y, c.z).setRotation(spin))
    const r = churchPoint(2.9, s * 4.35, BASE + 0.5)
    world.createCollider(RAPIER.ColliderDesc.cuboid(1.7, 0.5, 0.05).setTranslation(r.x, r.y, r.z).setRotation(spin))
    for (const d of [2.32, 4.12]) {
      const p = churchPoint(0.72, s * d, BASE + 2.5)
      world.createCollider(RAPIER.ColliderDesc.cylinder(2.5, 0.42).setTranslation(p.x, p.y, p.z))
    }
    for (const [u, v, radius] of [[21.9, 8.8, 4.3], [29.5, 6.95, 3.8]]) {
      const p = churchPoint(u, s * v, BASE + (6.2 + FOOT) / 2)
      world.createCollider(RAPIER.ColliderDesc.cylinder((6.2 - FOOT) / 2, radius).setTranslation(p.x, p.y, p.z))
    }
  }
  const pitch = Math.atan(rise / 0.33)
  const run = count * 0.33
  const slab = churchPoint(-0.1 - run / 2 + 0.1 * Math.sin(pitch), 0, BASE - drop / 2 - 0.1 * Math.cos(pitch))
  world.createCollider(RAPIER.ColliderDesc.cuboid(Math.hypot(run, drop) / 2, 0.1, 1.75).setTranslation(slab.x, slab.y, slab.z).setRotation(spin.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), pitch))))
  for (const [u0, u1, v, top] of [[-0.1, 4.7, 4.95, 0], [4.7, 10.2, 4.95, 6.5], [9.95, 26.2, 10.1, 6.2], [25.4, 39, 6.8, 13.4], [10.4, 18.2, 3.9, 15.3]]) {
    const p = churchPoint((u0 + u1) / 2, 0, BASE + (top + FOOT) / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid((u1 - u0) / 2, (top - FOOT) / 2, v).setTranslation(p.x, p.y, p.z).setRotation(spin))
  }
  const end = churchPoint(E, 0, BASE + (6.3 + FOOT) / 2)
  world.createCollider(RAPIER.ColliderDesc.cylinder((6.3 - FOOT) / 2, R + 0.12).setTranslation(end.x, end.y, end.z))

  const local = (x: number, z: number): Point => {
    const [dx, dz] = [x - ORIGIN[0], z - ORIGIN[1]]
    return [dx * Math.cos(ANGLE) + dz * Math.sin(ANGLE), dz * Math.cos(ANGLE) - dx * Math.sin(ANGLE)]
  }
  const solid = (x: number, y: number, z: number, hx: number, hy: number, hz: number, turn: number) => {
    const p = churchPoint(x, z, BASE + y)
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(p.x, p.y, p.z).setRotation(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn - ANGLE)))
  }
  const pillar = (x: number, z: number, turn: number, tall = 2.75, w = 0.29) => {
    const y = ground(x, z) - BASE
    const side: Side = { x, z, turn }
    box(concrete, -w, w, y - 0.8, y + tall, -w, w, side)
    box(concrete, -w - 0.07, w + 0.07, y + tall, y + tall + 0.12, -w - 0.07, w + 0.07, side)
    box(concrete, -w - 0.05, w + 0.05, y - 0.8, y + 0.35, -w - 0.05, w + 0.05, side)
    solid(x, y + tall / 2, z, w, tall / 2, w, turn)
  }
  const fence = (from: [number, number], to: [number, number], grille: (i: number, n: number) => boolean, last: boolean) => {
    const [a, b] = [local(...from), local(...to)]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.round(long / 3.5)
    const turn = Math.atan2(a[1] - b[1], b[0] - a[0])
    for (let i = 0; i < n; i++) {
      const at = (k: number) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      const [x, z] = at(i + 0.5)
      const y = ground(x, z) - BASE
      const w = long / n / 2 - 0.27
      pillar(at(i)[0], at(i)[1], turn)
      if (last && i === n - 1) pillar(at(n)[0], at(n)[1], turn)
      const h: Hole = { x: 0, y: y + 1.12, w: 1.9, h: 0.12 }
      const arch = (k: number) => y + Math.max(1.8, 1.24 + Math.sqrt(Math.max(0, 1.26 ** 2 - k * k)))
      const bend = Array.from({ length: 13 }, (_, k) => -1.13 + (k / 12) * 2.26)
      for (const back of [0, Math.PI]) {
        const face: Side = { x: x + Math.sin(turn + back) * 0.13, z: z + Math.cos(turn + back) * 0.13, turn: turn + back }
        wall(concrete, face, -w, w, y - 0.8, arch, [h], 0.13, bend)
        band(face, 0, y + 1.24, 0.95, 1.06, 0, 0.05, concrete)
        box(concrete, -w, w, y + 0.98, y + 1.1, 0, 0.05, face)
      }
      const side: Side = { x, z, turn }
      for (let k = -4; k <= 4; k++) box(iron, k * 0.2 - 0.012, k * 0.2 + 0.012, h.y, crown(h, k * 0.2), -0.012, 0.012, side)
      box(iron, -0.94, 0.94, y + 1.5, y + 1.53, -0.02, 0.02, side)
      if (grille(i, n)) {
        for (let k = 0; k <= 24; k++) {
          const p = -w + (k / 24) * 2 * w
          box(iron, p - 0.013, p + 0.013, y + 0.1, y + 2.3 + (k % 2) * 0.12, 0.42, 0.446, side)
        }
        for (const r of [0.25, 1.95, 2.2]) box(iron, -w - 0.27, w + 0.27, y + r, y + r + 0.045, 0.41, 0.455, side)
      }
      solid(x, y + 1.1, z, w + 0.3, 1.1, 0.16, turn)
    }
  }
  fence([-329.9, 842], [-303.5, 859.6], () => false, false)
  fence([-303.5, 859.6], [-291.7, 866.6], (i, n) => i >= n - 2, true)
  fence([-281.6, 872.5], [-271.4, 878.4], (i) => i < 2, true)

  const [g0, g1] = [local(-288.6, 868.4), local(-291.7, 866.6)]
  const across = Math.atan2(g1[1] - g0[1], g0[0] - g1[0])
  const gate: Side = { x: (g0[0] + g1[0]) / 2, z: (g0[1] + g1[1]) / 2, turn: across }
  const sill = ground(gate.x, gate.z) - BASE
  for (const back of [0, Math.PI]) {
    const face: Side = { x: gate.x + Math.sin(across + back) * 0.45, z: gate.z + Math.cos(across + back) * 0.45, turn: across + back }
    wall(concrete, face, -1.8, 1.8, sill - 0.8, (x) => sill + (Math.abs(x) < 1.1 ? 4.7 : 4.1), [{ x: 0, y: sill - 0.05, w: 2, h: 2.4 }], 0.45, [-1.1, -1.099, 1.099, 1.1])
    band(face, 0, sill + 2.35, 1, 1.2, 0, 0.08, concrete)
  }
  for (const s of [-1, 1]) {
    box(concrete, s * 1.8 - 0.01, s * 1.8 + 0.01, sill - 0.8, sill + 4.1, -0.45, 0.45, gate)
    solid(gate.x + s * 1.4 * Math.cos(across), sill + 2, gate.z - s * 1.4 * Math.sin(across), 0.4, 2, 0.45, across)
  }
  pillar(...local(-288, 868.8), across, 3, 0.32)
  pillar(...local(-282.2, 872.15), across, 3, 0.32)
  for (const [x, z, swing] of [[-287.7, 868.95, 1.15], [-282.5, 872, Math.PI - 1.25]]) {
    const [u, v] = local(x, z)
    const y = ground(u, v) - BASE
    const leaf: Side = { x: u, z: v, turn: across + swing }
    for (let k = 0; k <= 18; k++) box(iron, 0.05 + k * 0.145, 0.078 + k * 0.145, y + 0.12, y + 2 + Math.sin((k / 18) * 1.57) * 0.35, -0.014, 0.014, leaf)
    for (const r of [0.2, 1.15, 1.9]) box(iron, 0, 2.7, y + r, y + r + 0.05, -0.025, 0.025, leaf)
    solid(u + 1.35 * Math.cos(leaf.turn), y + 1, v - 1.35 * Math.sin(leaf.turn), 1.35, 1, 0.04, leaf.turn)
  }

  const lawn: Point[] = [[-340.5, 834], [-346.5, 830.3], [-347.2, 827.6], [-326, 813.4], [-311, 803.8]]
  for (let i = 0; i + 1 < lawn.length; i++) {
    const [a, b] = [local(...lawn[i]), local(...lawn[i + 1])]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(long / 2.2))
    const turn = Math.atan2(a[1] - b[1], b[0] - a[0])
    const at = (k: number) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
    for (let k = 0; k < n; k++) {
      const [x, z] = at(k + 0.5)
      const [y0, y1] = [k, k + 1].map((e) => ground(at(e)[0], at(e)[1]) - BASE + 0.8)
      const w = long / n / 2 + 0.02
      const side: Side = { x, z, turn }
      const quads: Parameters<typeof mesh>[0] = [[V(-w, y0, -0.25), V(w, y1, -0.25), V(w, y1, 0.25), V(-w, y0, 0.25), V(0, 1, 0)]]
      for (const s of [-1, 1]) {
        quads.push([V(-w, y0 - 1.8, s * 0.25), V(w, y1 - 1.8, s * 0.25), V(w, y1, s * 0.25), V(-w, y0, s * 0.25), V(0, 0, s)])
        const y = s < 0 ? y0 : y1
        quads.push([V(s * w, y - 1.8, -0.25), V(s * w, y - 1.8, 0.25), V(s * w, y, 0.25), V(s * w, y, -0.25), V(s, 0, 0)])
      }
      put(rubble, mesh(quads), side)
      solid(x, (y0 + y1) / 2 - 0.4, z, w, 0.4, 0.25, turn)
    }
  }

  for (const [material, list] of parts) {
    const whole = new THREE.Mesh(mergeGeometries(list), material)
    whole.castShadow = material !== glass && material !== lantern && material !== icon
    whole.receiveShadow = true
    root.add(whole)
  }
  const glow = new THREE.PointLight(0xffb878, LOOK.lamps ? 14 : 0, 12, 1.7)
  glow.position.set(2.7, 4.3, 0)
  root.add(glow)
  for (const [u, v, y, power] of [[-6, 0, 3, 70], [14, 18, 4, 60], [33, 17, 4, 60], [51, 3, 4, 50], [14, -18, 3.5, 45], [33, -17, 3.5, 45]]) lamps.push({ at: churchPoint(u, v, BASE + y), power, reach: 17, tone: [1, 0.78, 0.52] })
}
