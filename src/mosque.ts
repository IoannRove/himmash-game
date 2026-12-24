import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { height } from './terrain'

export const MOSQUE_IDS = [95516543, 95516562, 1020029587, 1455401947]

const ANGLE = Math.atan2(6.92, 10.59)
const ORIGIN = [-102 - 0.35 * Math.cos(ANGLE), 946 - 0.35 * Math.sin(ANGLE)]
type Vec = [number, number, number]
type Face = { x: number; z: number; turn: number }
type Hole = { s: number; y: number; w: number; h: number; arch?: boolean }
type Soup = { p: number[]; n: number[]; t: number[]; c: number[] }

const WHITE = '#eceae4'
const STONE = '#ffffff'
const GREY = '#8d8b87'
const PINK = '#d9a79c'
const TEAL = '#0b8a77'
const IRON = '#23272a'

export function mosquePoint(u: number, v: number, y = 0) {
  return new THREE.Vector3(ORIGIN[0] + u * Math.cos(ANGLE) - v * Math.sin(ANGLE), y, ORIGIN[1] + u * Math.sin(ANGLE) + v * Math.cos(ANGLE))
}

export function createMosque(scene: THREE.Scene, world: RAPIER.World) {
  const root = new THREE.Group()
  root.position.set(ORIGIN[0], 0, ORIGIN[1])
  root.rotation.y = -ANGLE
  scene.add(root)
  const ground = (u: number, v: number) => {
    const p = mosquePoint(u, v)
    return height(p.x, p.z)
  }
  let seed = 95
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
  const panes = (lit: boolean) => paint(2048, 512, 1, (g) => {
    g.fillStyle = lit ? '#000000' : '#efeeea'
    g.fillRect(0, 0, 2048, 512)
    for (let i = 0; i < 8; i++) {
      const [x, arched] = [i * 256, i < 4]
      const glow = [0.9, 0.15, 0.7, 0.03][i % 4]
      const air = g.createLinearGradient(0, 0, 0, 512)
      air.addColorStop(0, lit ? `rgba(255,206,132,${glow})` : '#4b5964')
      air.addColorStop(0.55, lit ? `rgba(236,164,82,${glow})` : '#26303a')
      air.addColorStop(1, lit ? `rgba(120,70,30,${glow})` : '#171d23')
      g.save()
      g.beginPath()
      if (arched) {
        g.moveTo(x + 24, 486)
        g.lineTo(x + 24, 136)
        g.ellipse(x + 128, 136, 104, 112, 0, Math.PI, 2 * Math.PI)
        g.lineTo(x + 232, 486)
      } else g.rect(x + 20, 34, 216, 444)
      g.clip()
      g.fillStyle = air
      g.fillRect(x, 0, 256, 512)
      for (let k = 0; k < 9; k++) {
        g.fillStyle = lit ? `rgba(255,232,190,${glow * 0.14})` : `rgba(214,222,226,${0.1 + (k % 3) * 0.05})`
        g.fillRect(x + 24 + k * 24, 150, 9, 340)
      }
      g.fillStyle = lit ? '#000000' : '#efeeea'
      g.fillRect(x, arched ? 136 : 190, 256, 18)
      if (!arched) g.fillRect(x + 120, 190, 14, 330)
      g.restore()
    }
  })
  const [day, dark] = [panes(false), panes(true)]
  const looks = {
    brick: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: paint(1024, 1024, 2.08, (g) => {
      g.fillStyle = '#b39a8c'
      g.fillRect(0, 0, 1024, 1024)
      for (let row = 0; row < 26; row++) for (let k = -1; k < 8; k++) {
        const tone = 0.86 + ((row * 37 + ((k + 8) % 8) * 61) % 23) / 80
        g.fillStyle = `rgb(${166 * tone},${90 * tone},${68 * tone})`
        g.fillRect(k * 128 + (row % 2) * 64 + 3, row * 39.385 + 3, 122, 33.4)
      }
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = `rgba(${random() < 0.5 ? '60,18,10' : '236,170,140'},${random() * 0.14})`
        g.fillRect(random() * 1024, random() * 1024, 3 + random() * 12, 2 + random() * 4)
      }
    }) }),
    slate: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, map: paint(1024, 1024, 2.4, (g) => {
      g.fillStyle = '#36503f'
      g.fillRect(0, 0, 1024, 1024)
      for (let row = 0; row < 16; row++) for (let k = -1; k < 12; k++) {
        const [x, y, tone] = [k * 85.33 + (row % 2) * 42.67, row * 64, 0.84 + ((row * 29 + ((k + 12) % 12) * 53) % 19) / 60]
        g.fillStyle = `rgb(${76 * tone},${108 * tone},${86 * tone})`
        g.beginPath()
        g.moveTo(x + 3, y)
        g.lineTo(x + 82, y)
        g.lineTo(x + 82, y + 34)
        g.lineTo(x + 62, y + 59)
        g.lineTo(x + 23, y + 59)
        g.lineTo(x + 3, y + 34)
        g.fill()
      }
      for (let i = 0; i < 16000; i++) {
        g.fillStyle = `rgba(${random() < 0.5 ? '14,30,20' : '146,182,156'},${random() * 0.22})`
        g.fillRect(random() * 1024, random() * 1024, 2, 2)
      }
    }) }),
    sheet: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2, side: THREE.DoubleSide, map: paint(512, 512, 1.2, (g) => {
      g.fillStyle = '#f4f4f4'
      g.fillRect(0, 0, 512, 512)
      for (let i = 0; i < 6; i++) {
        g.fillStyle = 'rgba(0,0,0,.34)'
        g.fillRect(i * 85.33, 0, 9, 512)
        g.fillStyle = 'rgba(0,0,0,.14)'
        g.fillRect(i * 85.33 + 9, 0, 22, 512)
      }
    }) }),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide, shadowSide: THREE.BackSide }),
    foil: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.17, metalness: 0.72 }),
    glass: new THREE.MeshStandardMaterial({ map: day, roughness: 0.14, metalness: 0.1, emissiveMap: dark, emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 1.05 : 0.05 }),
  }
  const DUST = { brick: '1.0', slate: '0.44', sheet: '0.46', plain: '1.0', foil: '0.25', glass: '0.0' }
  type Kind = keyof typeof looks
  for (const kind of Object.keys(looks) as Kind[]) {
    const material: THREE.MeshStandardMaterial = looks[kind]
    material.defines = { ...material.defines, CLEAN: '', DUST: LOOK.bare ? '0.0' : DUST[kind] }
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `
        float crumb(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cloud(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(crumb(i), crumb(i + vec2(1.0, 0.0)), f.x), mix(crumb(i + vec2(0.0, 1.0)), crumb(i + 1.0), f.x), f.y);
        }
        void main() {`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 spot = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition;
        float upward = inverseTransformDirection(normal, viewMatrix).y;
        float heap = cloud(spot.xz * 0.55) * 0.6 + cloud(spot.xz * 1.9) * 0.28 + cloud(spot.xz * 7.0) * 0.12;
        float drift = DUST > 0.0 ? smoothstep(0.7, 0.93, upward) * smoothstep(0.93 - DUST, 1.07 - DUST, heap + step(0.99, DUST)) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), drift);
        roughnessFactor = mix(roughnessFactor, 0.9, drift);
        metalnessFactor *= 1.0 - drift;`)
    }
  }
  const soups = Object.fromEntries(Object.keys(looks).map((k) => [k, { p: [], n: [], t: [], c: [] }])) as unknown as Record<Kind, Soup>
  const tints = new Map<string, THREE.Color>()
  let lift = 0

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
      soup.p.push(x, y + lift, z)
      soup.n.push(...(normals?.[k] ?? [nx, ny, nz]))
      if (uv) soup.t.push(...uv[k])
      else if (flat < 0.05) soup.t.push(x, z)
      else soup.t.push((x * nz - z * nx) / flat, Math.abs(ny) > 0.1 ? y / flat : y)
      soup.c.push(tint.r, tint.g, tint.b)
    }
  }
  const roof = (kind: Kind, points: Vec[], color = STONE) => {
    let turn = 0
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      turn += a[2] * b[0] - a[0] * b[2]
    })
    poly(kind, turn > 0 ? points : [...points].reverse(), color)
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
  const slat = (kind: Kind, color: string, f: Face, [s0, y0]: number[], [s1, y1]: number[], w: number, o0: number, o1: number) => {
    const long = Math.hypot(s1 - s0, y1 - y0)
    const [a, b] = [((y0 - y1) / long) * w / 2, ((s1 - s0) / long) * w / 2]
    const rim = [[s0 - a, y0 - b], [s1 - a, y1 - b], [s1 + a, y1 + b], [s0 + a, y0 + b]]
    poly(kind, rim.map(([s, y]) => at(f, s, y, o1)), color)
    rim.forEach(([s, y], i) => {
      const [t, z] = rim[(i + 1) % 4]
      poly(kind, [at(f, s, y, o0), at(f, t, z, o0), at(f, t, z, o1), at(f, s, y, o1)], color)
    })
  }
  const crown = (h: Hole, s: number) => h.y + h.h + (h.arch ? Math.sqrt(Math.max(0, (h.w / 2) ** 2 - (s - h.s) ** 2)) : 0)
  const wall = (kind: Kind, color: string, f: Face, s0: number, s1: number, y0: number, y1: number, holes: Hole[], depth: number) => {
    const cuts = [s0, s1, ...holes.flatMap((h) => Array.from({ length: h.arch ? 13 : 2 }, (_, i) => h.s - (Math.cos((i / (h.arch ? 12 : 1)) * Math.PI) * h.w) / 2))].sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 1e-4)
    const q = (...list: Vec[]) => poly(kind, list.map((p) => at(f, ...p)), color)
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
  const lathe = (kind: Kind, color: string, x: number, z: number, profile: number[][], sides: number, smooth = false) => {
    const step = (2 * Math.PI) / sides
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i - 0.5) * step, (i + 0.5) * step]
      let run = 0
      for (let k = 0; k + 1 < profile.length; k++) {
        const [[r, y], [q, t]] = [profile[k], profile[k + 1]]
        const next = run + Math.hypot(q - r, t - y)
        const wide = Math.max(...profile.map(([w]) => w))
        const tilt = (j: number, way: number): Vec => {
          const [p, s] = [profile[Math.max(0, j - 1)], profile[Math.min(profile.length - 1, j + 1)]]
          const long = Math.hypot(s[1] - p[1], s[0] - p[0])
          return [(Math.sin(way) * (s[1] - p[1])) / long, (p[0] - s[0]) / long, (Math.cos(way) * (s[1] - p[1])) / long]
        }
        poly(kind, [[x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x + Math.sin(b) * q, t, z + Math.cos(b) * q], [x + Math.sin(a) * q, t, z + Math.cos(a) * q]], color,
          smooth ? [[a * wide, run], [b * wide, run], [b * wide, next], [a * wide, next]] : undefined, smooth ? [tilt(k, a), tilt(k, b), tilt(k + 1, b), tilt(k + 1, a)] : undefined)
        run = next
      }
    }
  }
  const dome = (kind: Kind, color: string, x: number, z: number, y: number, r: number, h: number, sides: number, rings: number) =>
    lathe(kind, color, x, z, Array.from({ length: rings + 1 }, (_, i) => [r * Math.cos((i / rings) * Math.PI * 0.5), y + h * Math.sin((i / rings) * Math.PI * 0.5)]), sides, true)
  const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ANGLE)
  const solid = (u0: number, u1: number, y0: number, y1: number, v0: number, v1: number) => {
    const p = mosquePoint((u0 + u1) / 2, (v0 + v1) / 2, lift + (y0 + y1) / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid((u1 - u0) / 2, (y1 - y0) / 2, (v1 - v0) / 2).setTranslation(p.x, p.y, p.z).setRotation(spin))
  }
  const south = (x: number, z: number): Face => ({ x, z, turn: 0 })
  const north = (x: number, z: number): Face => ({ x, z, turn: Math.PI })
  const west = (x: number, z: number): Face => ({ x, z, turn: -Math.PI / 2 })
  const east = (x: number, z: number): Face => ({ x, z, turn: Math.PI / 2 })

  const FOOT = -3.4
  const EAVE = 6.6
  const HALL = 5.2
  const WING = 9.1
  let count = 0
  const windows = (f: Face, list: [number, number, number, number, boolean?][], sill = WHITE) => list.map(([s, y, w, h, square]): Hole => {
    const tile = [0, 1, 2, 3, 2, 0, 1][count++ % 7] + (square ? 4 : 0)
    const [l, r, t] = [s - w / 2, s + w / 2, y + h]
    poly('glass', [at(f, l, y, -0.14), at(f, r, y, -0.14), at(f, r, t, -0.14), at(f, l, t, -0.14)], STONE, [[tile / 8, 0], [(tile + 1) / 8, 0], [(tile + 1) / 8, 1], [tile / 8, 1]])
    box('plain', sill, f, l - 0.08, r + 0.08, y - 0.1, y, -0.14, 0.1)
    return { s, y, w, h: square ? h : h - w / 2, arch: !square }
  })

  lift = 1.25
  for (const side of [-1, 1]) {
    const face = side < 0 ? west : east
    const v = (s: number) => -side * s
    const span = (a: number, b: number): [number, number] => (side < 0 ? [a, b] : [-b, -a])
    const hall = face(side * HALL, 0)
    const door: Hole = { s: 9.05, y: -1, w: 1.35, h: 2.3 }
    wall('brick', STONE, hall, ...span(-0.4, 10.7), FOOT, EAVE, [
      ...windows(hall, [0.85, 2.9, 4.95, 6.95].flatMap((s): [number, number, number, number, boolean?][] => [[v(s), 3.72, 1, 1.9], [v(s), 0.77, 1, 1.27, true]])),
      ...(side < 0 ? [door] : []),
    ], 0.16)
    if (side < 0) {
      box('plain', '#7a3f24', hall, 8.38, 9.72, -1, 1.3, -0.16, -0.08)
      for (const s of [8.71, 9.39]) for (const y of [-0.82, 0.22]) box('plain', '#93512f', hall, s - 0.24, s + 0.24, y, y + 0.86, -0.08, -0.05)
      box('plain', '#4c2413', hall, 9.035, 9.065, -1, 1.3, -0.08, -0.06)
      for (const s of [8.98, 9.12]) box('foil', '#d8d2c2', hall, s - 0.015, s + 0.015, 0, 0.3, -0.06, -0.02)
      for (const [a, b, y0, y1] of [[8.3, 8.4, -1, 1.38], [9.7, 9.8, -1, 1.38], [8.3, 9.8, 1.28, 1.38]]) box('plain', WHITE, hall, a, b, y0, y1, -0.12, 0.03)
    }
    const front = face(side * WING, 0)
    wall('brick', STONE, front, ...span(-8.85, -0.4), FOOT, EAVE, windows(front, [-6.2, -3.05].flatMap((s): [number, number, number, number][] => [[v(s), 3.68, 1.05, 1.93], [v(s), 0.02, 1.05, 1.93]])), 0.16)
    const back = south(0, -0.4)
    wall('brick', STONE, back, ...(side < 0 ? [-WING, -HALL] : [HALL, WING]) as [number, number], FOOT, EAVE, [], 0.1)
    const end = north(0, -8.85)
    wall('brick', STONE, end, ...(side < 0 ? [HALL, WING] : [-WING, -HALL]) as [number, number], FOOT, EAVE, windows(end, [6.3, 7.9].flatMap((s): [number, number, number, number][] => [[-side * s, 3.68, 0.95, 1.93], [-side * s, 0.02, 0.95, 1.93]])), 0.16)
    const jut = face(side * HALL, 0)
    wall('brick', STONE, jut, ...span(-9.35, -8.85), FOOT, EAVE, [], 0.1)
    const middle = north(0, -9.35)
    wall('brick', STONE, middle, ...(side < 0 ? [1.8, HALL] : [-HALL, -1.8]) as [number, number], FOOT, EAVE, windows(middle, [[-side * 3.6, 1.9, 0.7, 2.7]]), 0.16)
    wall('brick', STONE, face(side * 1.8, 0), ...span(-11.05, -9.35), FOOT, EAVE, [], 0.1)
    for (const [x, z] of [[WING + 0.06, -8.7], [WING + 0.06, -0.55], [HALL + 0.06, 1.85], [HALL + 0.06, 10.55]]) box('plain', WHITE, south(side * x, z), -0.055, 0.055, -1.4, EAVE - 0.1, -0.055, 0.055)
  }
  wall('brick', STONE, north(0, -11.05), -1.8, 1.8, FOOT, EAVE, [], 0.1)
  wall('brick', STONE, south(0, 10.7), -HALL, HALL, FOOT, EAVE, [], 0.1)
  const rim = [[-HALL, 10.7], [HALL, 10.7], [HALL, -0.4], [WING, -0.4], [WING, -8.85], [HALL, -8.85], [HALL, -9.35], [1.8, -9.35], [1.8, -11.05], [-1.8, -11.05], [-1.8, -9.35], [-HALL, -9.35], [-HALL, -8.85], [-WING, -8.85], [-WING, -0.4], [-HALL, -0.4]]
  const spread = (d: number) => rim.map(([x, z]) => [x + Math.sign(x) * d, z + (z > -0.5 ? d : -d)])
  const [skin, lip] = [spread(0.05), spread(0.45)]
  const sole = skin.map(([x, z]) => ground(x, z) - lift + 0.4)
  rim.forEach((a, i) => {
    const k = (i + 1) % rim.length
    const [p, q] = [skin[i], skin[k]]
    poly('plain', [[p[0], FOOT, p[1]], [q[0], FOOT, q[1]], [q[0], sole[k], q[1]], [p[0], sole[i], p[1]]], GREY)
    poly('plain', [[p[0], sole[i], p[1]], [q[0], sole[k], q[1]], [rim[k][0], sole[k] + 0.04, rim[k][1]], [a[0], sole[i] + 0.04, a[1]]], GREY)
    const strip = (p: number[], q: number[], y0: number, r: number[], s: number[], y1: number, color: string) => poly('plain', [[p[0], y0, p[1]], [q[0], y0, q[1]], [s[0], y1, s[1]], [r[0], y1, r[1]]], color)
    strip(a, rim[k], EAVE - 0.16, lip[i], lip[k], EAVE - 0.16, '#b9b4aa')
    strip(lip[i], lip[k], EAVE - 0.16, lip[i], lip[k], EAVE + 0.02, WHITE)
  })

  const hip = (kind: Kind, color: string, x0: number, x1: number, z0: number, z1: number, y: number, pitch: number) => {
    const r = Math.min(x1 - x0, z1 - z0) / 2
    const top = y + r * pitch
    const [a, b]: Vec[] = x1 - x0 > z1 - z0 ? [[x0 + r, top, z0 + r], [x1 - r, top, z0 + r]] : [[x0 + r, top, z0 + r], [x0 + r, top, z1 - r]]
    const wide = x1 - x0 > z1 - z0
    const [nw, ne, se, sw]: Vec[] = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]
    roof(kind, wide ? [nw, ne, b, a] : [nw, ne, a], color)
    roof(kind, wide ? [se, sw, a, b] : [se, sw, b], color)
    roof(kind, wide ? [ne, se, b] : [ne, se, b, a], color)
    roof(kind, wide ? [sw, nw, a] : [sw, nw, a, b], color)
  }
  const PITCH = 0.34
  hip('slate', STONE, -WING - 0.45, WING + 0.45, -9.3, 0.05, EAVE, PITCH)
  hip('slate', STONE, -HALL - 0.45, HALL + 0.45, -9.8, 0.6, EAVE, PITCH)
  roof('slate', [[-2.25, EAVE, -11.5], [2.25, EAVE, -11.5], [2.25, EAVE + 0.8, -8.6], [-2.25, EAVE + 0.8, -8.6]])
  for (const s of [-1, 1]) roof('slate', [[s * 2.25, EAVE, -11.5], [s * 2.25, EAVE + 0.8, -8.6], [s * 2.25, EAVE, -8.6]])
  const HEART = 3.9
  const [WIDE, BELT] = [4.88, 8]
  const reach = (a: number): Vec => {
    const [dx, dz] = [Math.sin(a), Math.cos(a)]
    const k = Math.min((HALL + 0.45) / Math.max(1e-6, Math.abs(dx)), (dz > 0 ? 11.15 - HEART : HEART + 1.8) / Math.max(1e-6, Math.abs(dz)))
    return [dx * k, EAVE, HEART + dz * k]
  }
  const corners = [Math.atan2(HALL + 0.45, 11.15 - HEART), Math.atan2(HALL + 0.45, -HEART - 1.8)]
  const sweep = [...Array.from({ length: 160 }, (_, i) => ((i - 80) * Math.PI) / 80), ...corners, ...corners.map((a) => -a)].sort((a, b) => a - b)
  sweep.forEach((a, i) => {
    const b = i + 1 < sweep.length ? sweep[i + 1] : Math.PI
    roof('slate', [reach(a), reach(b), [Math.sin(b) * WIDE, BELT, HEART + Math.cos(b) * WIDE], [Math.sin(a) * WIDE, BELT, HEART + Math.cos(a) * WIDE]])
  })
  const LEAF = '#2f7a4c'
  lathe('plain', LEAF, 0, HEART, [[WIDE, BELT - 0.4], [WIDE, BELT], [WIDE + 0.14, BELT + 0.02], [WIDE + 0.14, BELT + 0.1], [WIDE + 0.03, BELT + 0.12], [WIDE + 0.03, BELT + 0.72], [WIDE + 0.16, BELT + 0.74], [WIDE + 0.16, BELT + 0.82], [WIDE - 0.1, BELT + 0.84]], 60)
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * 2 * Math.PI
    const f: Face = { x: Math.sin(a) * (WIDE + 0.06), z: HEART + Math.cos(a) * (WIDE + 0.06), turn: a }
    const tile = 4 + [0, 2, 1, 0, 2][i % 5]
    poly('glass', [at(f, -0.34, BELT + 0.17, 0), at(f, 0.34, BELT + 0.17, 0), at(f, 0.34, BELT + 0.68, 0), at(f, -0.34, BELT + 0.68, 0)], STONE, [[(tile + 0.08) / 8, 0.07], [(tile + 0.46) / 8, 0.07], [(tile + 0.46) / 8, 0.58], [(tile + 0.08) / 8, 0.58]])
    for (const s of [-0.36, 0.36]) box('plain', WHITE, f, s - 0.035, s + 0.035, BELT + 0.14, BELT + 0.71, -0.02, 0.03)
    for (const y of [BELT + 0.14, BELT + 0.66]) box('plain', WHITE, f, -0.36, 0.36, y, y + 0.05, -0.02, 0.03)
  }
  dome('slate', STONE, 0, HEART, BELT + 0.8, WIDE + 0.06, 5.4, 64, 22)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI + 0.39
    const spot = (k: number, s: number): Vec => {
      const b = (k / 18) * Math.PI * 0.485
      const r = (WIDE + 0.11) * Math.cos(b)
      return [Math.sin(a) * r + Math.cos(a) * s, BELT + 0.8 + 5.46 * Math.sin(b), HEART + Math.cos(a) * r - Math.sin(a) * s]
    }
    for (let k = 0; k < 18; k++) poly('slate', [spot(k, -0.13), spot(k, 0.13), spot(k + 1, 0.13), spot(k + 1, -0.13)], k % 2 ? '#a8b8ac' : '#cfdcd2')
  }
  for (const [x, y] of [[-4.95, 7.55], [0, 8.05], [4.95, 7.55]]) dome('slate', STONE, x, -4.65, y, 1.75, 0.95, 24, 7)

  const SILVER = '#dfe3e6'
  const finial = (x: number, z: number, y: number, ball: number, tip: number, r: number) => {
    lathe('foil', SILVER, x, z, [[0.16, y - 0.1], [0.07, y + 0.35], [0.055, ball - r]], 8, true)
    lathe('foil', SILVER, x, z, Array.from({ length: 9 }, (_, i) => [Math.max(0.01, r * Math.sin((i / 8) * Math.PI)), ball - r * Math.cos((i / 8) * Math.PI)]), 14, true)
    lathe('foil', SILVER, x, z, [[0.07, ball + r * 0.8], [0.03, tip - 0.6]], 8, true)
    const [R, d, q] = [0.32, 0.12, 0.25]
    const open = Math.acos((R * R + d * d - q * q) / (2 * R * d))
    const inner = Math.atan2(R * Math.sin(open), R * Math.cos(open) - d)
    const f = west(x, z)
    const way = Math.PI * 0.28
    const pair = (i: number) => {
      const [a, b] = [open + (i / 22) * 2 * (Math.PI - open), inner + (i / 22) * 2 * (Math.PI - inner)]
      return [[R * Math.cos(a + way), R * Math.sin(a + way)], [d * Math.cos(way) + q * Math.cos(b + way), d * Math.sin(way) + q * Math.sin(b + way)]].map(([s, h]) => [s, tip - R + h])
    }
    for (let i = 0; i < 22; i++) {
      const [[a, b], [c, e]] = [pair(i), pair(i + 1)]
      for (const o of [-0.025, 0.025]) {
        const face = [a, c, e, b].map(([s, h]) => at(f, s, h, o))
        poly('foil', o > 0 ? face : face.reverse(), SILVER)
      }
      poly('foil', [at(f, a[0], a[1], 0.025), at(f, a[0], a[1], -0.025), at(f, c[0], c[1], -0.025), at(f, c[0], c[1], 0.025)], SILVER)
      poly('foil', [at(f, b[0], b[1], -0.025), at(f, b[0], b[1], 0.025), at(f, e[0], e[1], 0.025), at(f, e[0], e[1], -0.025)], SILVER)
    }
  }
  finial(0, HEART, 14.2, 15.27, 16.65, 0.17)

  const TOWER = -8.98
  const flank = (r: number) => r * Math.cos(Math.PI / 8)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI
    const side = (r: number): Face => ({ x: Math.sin(a) * flank(r), z: TOWER + Math.cos(a) * flank(r), turn: a })
    const half = (r: number) => r * Math.sin(Math.PI / 8)
    const shaft = side(2.2)
    const slits = i % 2 ? [] : windows(shaft, [[0, 12.05, 0.52, 1.9]], '#8f4a33')
    wall('brick', STONE, shaft, -half(2.2), half(2.2), 5.6, 16.75, slits, 0.16)
    const gable = (f: Face, w: number, y0: number, y1: number, peak: number) => {
      const line = [[-w, y0], [-w, y1], [0, peak], [w, y1], [w, y0]]
      for (let k = 0; k < 4; k++) slat('brick', '#ffe9df', f, line[k], line[k + 1], 0.11, -0.02, 0.07)
    }
    gable(shaft, 0.55, 7.1, 8.9, 9.7)
    if (slits.length) gable(shaft, 0.42, 11.95, 13.95, 14.75)
    const lantern = side(1.85)
    const doorway = i === 0
    wall('brick', STONE, lantern, -half(1.85), half(1.85), 17.1, 20.95, doorway ? [{ s: 0, y: 17.25, w: 0.62, h: 1.5, arch: true }] : [], 0.16)
    if (doorway) box('plain', WHITE, lantern, -0.33, 0.33, 17.25, 19.1, -0.2, -0.14)
    gable(lantern, 0.45, 17.4, 19.6, 20.4)
    const edge = side(3)
    for (const y of [17.65, 18.32]) box('plain', TEAL, edge, -half(3), half(3), y, y + 0.05, -0.05, 0)
    for (let k = 0; k <= 12; k++) box('plain', TEAL, edge, (k / 6 - 1) * half(3) - 0.014, (k / 6 - 1) * half(3) + 0.014, 17.2, 18.34, -0.04, -0.012)
  }
  lathe('plain', WHITE, 0, TOWER, [[2.1, 16.4], [2.35, 16.45], [2.45, 16.7], [3.05, 16.85], [3.12, 16.9], [3.12, 17.22], [1.7, 17.24]], 8)
  lathe('brick', STONE, 0, TOWER, [[1.85, 20.7], [2.05, 20.8], [2.05, 21.15], [1.93, 21.3], [1.93, 21.75], [2.12, 21.95], [2.12, 22.25], [1.6, 22.27]], 8)
  lathe('slate', STONE, 0, TOWER, [[1.98, 22.24], [1.72, 22.6], [1.02, 24.55], [0.05, 27.5]], 8)
  finial(0, TOWER, 27.4, 28.16, 29.95, 0.16)

  const apse = [[-2.5, 10.7], [-1.5, 12.95], [1.5, 12.95], [2.5, 10.7]]
  const eaves = [[-2.95, 10.7], [-1.78, 13.35], [1.78, 13.35], [2.95, 10.7]]
  for (let i = 0; i < 3; i++) {
    const [[ax, az], [bx, bz]] = [apse[i], apse[i + 1]]
    const f: Face = { x: (ax + bx) / 2, z: (az + bz) / 2, turn: Math.atan2(az - bz, bx - ax) }
    const half = Math.hypot(bx - ax, bz - az) / 2
    wall('brick', STONE, f, -half, half, FOOT, 5.3, windows(f, [[0, 1.84, 0.82, 2.2]]), 0.16)
    box('plain', GREY, f, -half, half, FOOT, -1.1, -0.05, 0.05)
    const [[cx, cz], [dx, dz]] = [eaves[i], eaves[i + 1]]
    poly('plain', [[cx, 5.14, cz], [dx, 5.14, dz], [dx, 5.32, dz], [cx, 5.32, cz]], WHITE)
    poly('plain', [[ax, 5.14, az], [bx, 5.14, bz], [dx, 5.14, dz], [cx, 5.14, cz]], '#b9b4aa')
    roof('slate', [[cx, 5.3, cz], [dx, 5.3, dz], [0, 6.35, 10.7]])
  }

  const STEP = 9.05
  box('plain', '#a9a6a0', west(-HALL, STEP), -1.35, 1.35, FOOT, -1, 0, 1.95)
  box('plain', '#a9a6a0', west(-HALL, STEP), -1, 1, FOOT, -1.17, 1.95, 2.3)
  for (const s of [-0.99, 0.99]) {
    const post = west(-HALL - 1.55, STEP + s)
    box('plain', WHITE, post, -0.17, 0.17, -1, -0.72, -0.17, 0.17)
    box('plain', WHITE, post, -0.115, 0.115, -0.72, 0.95, -0.115, 0.115)
    box('plain', WHITE, post, -0.18, 0.18, 0.95, 1.2, -0.18, 0.18)
    box('plain', PINK, west(-HALL, STEP + s), -0.15, 0.15, 1.2, 2.2, 0, 1.7)
  }
  wall('plain', WHITE, west(-HALL - 1.72, STEP), -0.85, 0.85, 1.1, 2.2, [{ s: 0, y: 1.1, w: 1.62, h: 0.02, arch: true }], 0.3)
  const hood = west(-HALL, STEP)
  const [low, high] = [2.2, 2.55]
  poly('sheet', [at(hood, -1.6, low, 2.25), at(hood, 1.6, low, 2.25), at(hood, 1, high, 1.75), at(hood, -1, high, 1.75)], TEAL)
  poly('sheet', [at(hood, 1.6, low, 2.25), at(hood, 1.6, low, 0), at(hood, 1, high, 0), at(hood, 1, high, 1.75)], TEAL)
  poly('sheet', [at(hood, -1.6, low, 0), at(hood, -1.6, low, 2.25), at(hood, -1, high, 1.75), at(hood, -1, high, 0)], TEAL)
  box('plain', WHITE, hood, -1.6, 1.6, low - 0.1, low, 0, 2.25)
  const EMERALD = '#0d8a55'
  lathe('plain', WHITE, -HALL - 0.98, STEP, [[1, 2.4], [1, 2.72], [0.8, 2.74]], 8)
  dome('foil', EMERALD, -HALL - 0.98, STEP, 2.7, 0.88, 1.03, 28, 10)

  solid(-HALL, HALL, FOOT, EAVE, -9.35, 10.7)
  solid(-WING, WING, FOOT, EAVE, -8.85, -0.4)
  solid(-1.8, 1.8, FOOT, EAVE, -11.05, -9.35)
  solid(-2, 2, FOOT, 5.3, 10.7, 12.95)
  solid(-HALL - 1.95, -HALL, FOOT, -1, STEP - 1.35, STEP + 1.35)
  for (const s of [-0.99, 0.99]) solid(-HALL - 1.7, -HALL - 1.4, -1, 2.2, STEP + s - 0.15, STEP + s + 0.15)

  lift = -0.55
  const PORCH = { x0: -0.55, x1: 2.75, z0: -13.45, z1: -11.05 }
  const gate = west(PORCH.x0, 0)
  wall('brick', STONE, gate, PORCH.z0, PORCH.z1, -2.6, 2.6, [{ s: -12.2, y: -1, w: 1.15, h: 1.85, arch: true }], 0.16)
  box('plain', '#6b3820', gate, -12.8, -11.6, -1, 1.5, -0.2, -0.12)
  for (const x of [-12.48, -11.92]) for (const y of [-0.85, 0.15]) box('plain', '#85492b', gate, x - 0.19, x + 0.19, y, y + 0.85, -0.12, -0.09)
  box('plain', '#3f1e10', gate, -12.215, -12.185, -1, 1.45, -0.12, -0.1)
  slat('plain', IRON, gate, [-12.95, 1.62], [-11.45, 1.62], 0.07, 0, 0.75)
  const slit = north(0, PORCH.z0)
  wall('brick', STONE, slit, -PORCH.x1, -PORCH.x0, -2.6, 2.6, windows(slit, [[-1.1, 0.2, 0.7, 1.7]]), 0.16)
  const flankEast = east(PORCH.x1, 0)
  wall('brick', STONE, flankEast, -PORCH.z1, -PORCH.z0, -2.6, 2.6, [], 0.1)
  const awning: Vec[] = [[PORCH.x0 - 0.45, 2.6, PORCH.z1], [PORCH.x0 - 0.45, 2.6, PORCH.z0 - 0.45], [PORCH.x1 + 0.45, 2.6, PORCH.z0 - 0.45], [PORCH.x1 + 0.45, 2.6, PORCH.z1]]
  const inset: Vec[] = [[PORCH.x0 + 0.2, 3.05, PORCH.z1], [PORCH.x0 + 0.2, 3.05, PORCH.z0 + 0.15], [PORCH.x1 - 0.2, 3.05, PORCH.z0 + 0.15], [PORCH.x1 - 0.2, 3.05, PORCH.z1]]
  for (let i = 0; i < 3; i++) {
    roof('sheet', [awning[i], awning[i + 1], inset[i + 1], inset[i]], TEAL)
    const [[ax, , az], [bx, , bz]] = [awning[i], awning[i + 1]]
    poly('plain', [[bx, 2.48, bz], [ax, 2.48, az], [ax, 2.62, az], [bx, 2.62, bz]], WHITE)
  }
  roof('sheet', inset, TEAL)
  lathe('plain', WHITE, 1.1, -11.95, [[1.42, 2.85], [1.42, 3.2], [1.2, 3.22]], 8)
  dome('foil', EMERALD, 1.1, -11.95, 3.18, 1.28, 1.6, 32, 11)
  solid(PORCH.x0, PORCH.x1, -2.6, 2.6, PORCH.z0, PORCH.z1)

  lift = 1.4
  const arch = west(14.55, 0)
  const bay: Hole = { s: 17.45, y: -3, w: 4.6, h: 5.3, arch: true }
  const wickets: Hole[] = [13.45, 21.45].map((s) => ({ s, y: -3, w: 0.95, h: 4.55, arch: true }))
  for (const f of [arch, east(15.65, 0)]) {
    const flip = f === arch ? 1 : -1
    const place = (list: Hole[]) => list.map((h) => ({ ...h, s: h.s * flip }))
    const run = (a: number, b: number): [number, number] => (flip > 0 ? [a, b] : [-b, -a])
    wall('plain', WHITE, f, ...run(14.25, 20.65), -3, 5.75, place([bay]), flip > 0 ? 1.1 : 0.01)
    wall('plain', WHITE, f, ...run(12.45, 14.25), -3, 2.6, place([wickets[0]]), flip > 0 ? 1.1 : 0.01)
    wall('plain', WHITE, f, ...run(20.65, 22.45), -3, 2.6, place([wickets[1]]), flip > 0 ? 1.1 : 0.01)
    for (const [a, b, y0, y1] of [[14.2, 14.5, -3, 5.75], [20.4, 20.7, -3, 5.75], [14.5, 20.4, 5.35, 5.75]]) box('plain', WHITE, f, ...run(a, b), y0, y1, -0.05, 0.1)
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i / 16) * Math.PI, ((i + 1) / 16) * Math.PI]
      slat('plain', WHITE, f, [17.45 * flip + 2.42 * Math.cos(a), 2.3 + 2.42 * Math.sin(a)], [17.45 * flip + 2.42 * Math.cos(b), 2.3 + 2.42 * Math.sin(b)], 0.2, -0.05, 0.07)
    }
  }
  const across = south(15.1, 0)
  for (const [a, b, y] of [[12.45, 22.45, 2.6], [14.2, 20.7, 5.75]]) for (const z of [a, b]) {
    const f = z === a ? north(15.1, z) : south(15.1, z)
    wall('plain', WHITE, f, -0.55, 0.55, y < 3 ? -3 : 2.6, y, [], 0.1)
  }
  box('plain', WHITE, across, -0.68, 0.68, 5.75, 5.95, 14.08, 20.82)
  for (const [a, b] of [[12.1, 14.2], [20.7, 22.8]]) {
    roof('sheet', [[14.15, 2.6, a], [15.1, 2.95, a], [15.1, 2.95, b], [14.15, 2.6, b]], TEAL)
    roof('sheet', [[15.1, 2.95, a], [16.05, 2.6, a], [16.05, 2.6, b], [15.1, 2.95, b]], TEAL)
    for (const z of [a, b]) poly('plain', [[14.15, 2.6, z], [15.1, 2.95, z], [16.05, 2.6, z]], WHITE)
  }
  for (const [a, b, y] of [[12.45, 12.97, 2.6], [13.93, 15.15, 5.75], [19.75, 20.97, 5.75], [21.93, 22.45, 2.6]]) solid(14.55, 15.65, -3, y, a, b)
  solid(14.55, 15.65, 4.6, 5.9, 14.2, 20.7)

  const [CREAM, OCHRE, CONCRETE] = ['#e8dfc4', '#d2a63a', '#b8b2a4']
  lift = 1.4
  hip('sheet', TEAL, -17.7, -5.6, 17.9, 27.9, 2.7, 0.42)
  hip('sheet', TEAL, -8.5, 7.8, 21.4, 28.4, 2.4, 0.34)
  for (const [x0, x1, z0, z1, y] of [[-17.35, -5.95, 18.25, 27.55, 2.7], [-6, 7.45, 21.75, 28.05, 2.4]]) {
    box('plain', CONCRETE, west(x0, 0), z0, z1, -1.4, y, -0.35, 0)
    box('plain', OCHRE, north(0, z0), -x1, -x0, -1.4, y, -0.35, 0)
    box('plain', CREAM, south(0, z1), x0, x1, -1.4, y, -0.35, 0)
    box('plain', OCHRE, east(x1, 0), -z1, -z0, -1.4, y, -0.35, 0)
    box('plain', WHITE, south(0, 0), x0 - 0.35, x1 + 0.35, y - 0.12, y - 0.01, z0 - 0.35, z1 + 0.35)
    solid(x0, x1, -1.4, y, z0, z1)
  }
  for (const [x, z, w] of [[-14.5, 18.25, 1.3], [-8.5, 18.25, 1.3], [2, 21.75, 1.4], [5, 21.75, 1.4]]) {
    windows({ ...north(x, z - 0.17) }, [[0, 0.6, w, 1.2, true]])
  }
  const entry = { x0: -3.6, x1: -1.5, z0: 20, z1: 21.75 }
  for (const [f, w] of [[north((entry.x0 + entry.x1) / 2, entry.z0), 1.05], [west(entry.x0, (entry.z0 + entry.z1) / 2), 0.87], [east(entry.x1, (entry.z0 + entry.z1) / 2), 0.87]] as [Face, number][]) {
    box('plain', WHITE, f, -w, w, -1, 1.5, -0.08, 0)
    windows({ ...f, x: f.x + Math.sin(f.turn) * 0.16, z: f.z + Math.cos(f.turn) * 0.16 }, [[0, -0.6, w * 1.6, 1.95, true]])
  }
  for (let i = 0; i < 8; i++) {
    const [a, b] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI]
    const bend = (t: number, z: number): Vec => [(entry.x0 + entry.x1) / 2 - Math.cos(t) * 1.2, 1.5 + Math.sin(t) * 0.5, z]
    roof('sheet', [bend(a, entry.z0 - 0.3), bend(b, entry.z0 - 0.3), bend(b, entry.z1), bend(a, entry.z1)], TEAL)
    poly('plain', [bend(b, entry.z0 - 0.02), bend(a, entry.z0 - 0.02), [(entry.x0 + entry.x1) / 2, 1.5, entry.z0 - 0.02]], WHITE)
  }
  solid(entry.x0, entry.x1, -1, 1.5, entry.z0, entry.z1)
  roof('sheet', [[-18.4, 1.5, 14.3], [-11, 1.75, 14.3], [-11, 2.35, 18.2], [-18.4, 2.1, 18.2]], TEAL)
  for (const [x, z] of [[-18.1, 14.6], [-14.7, 14.6], [-11.3, 14.6]]) {
    box('plain', '#6d5138', south(x, z), -0.06, 0.06, -1.6, 1.58, -0.06, 0.06)
    solid(x - 0.08, x + 0.08, -1.6, 1.6, z - 0.08, z + 0.08)
  }
  box('plain', '#1d59b8', west(-18.05, 0), 14.6, 18.2, -1, 0.35, -0.04, 0.02)
  solid(-18.1, -18, -1, 0.35, 14.6, 18.2)

  lift = 1.5
  roof('sheet', [[-44.1, 2.25, 15.3], [-44.1, 2.25, 24.2], [-40.8, 3.3, 24.2], [-40.8, 3.3, 15.3]], TEAL)
  roof('sheet', [[-40.8, 3.3, 15.3], [-40.8, 3.3, 24.2], [-37.5, 2.25, 24.2], [-37.5, 2.25, 15.3]], TEAL)
  const porter: [Face, number][] = [[west(-43.7, 19.75), 4.1], [east(-37.9, 19.75), 4.1], [north(-40.8, 15.65), 2.9], [south(-40.8, 23.85), 2.9]]
  porter.forEach(([f, half], i) => {
    box('plain', CREAM, f, -half, half, -0.95, 2.3, -0.35, 0)
    box('plain', GREY, f, -half - 0.05, half + 0.05, -2, -0.9, -0.05, 0.06)
    if (i > 1) poly('plain', [at(f, -half, 2.3, 0), at(f, half, 2.3, 0), at(f, 0, 3.24, 0)], CREAM)
    if (i === 2) windows({ ...f, z: f.z - 0.17 }, [[0.6, 0.1, 1, 1.2, true]])
  })
  for (const s of [-2, 2]) box('plain', '#c9bfa2', porter[0][0], s - 0.03, s + 0.03, -0.9, 2.2, 0, 0.02)
  box('plain', '#3a1d12', porter[0][0], -0.5, 0.5, -0.9, 1.25, 0, 0.05)
  box('plain', '#7a5c42', porter[0][0], -0.65, 0.65, -2, -1, 0, 0.9)
  solid(-43.7, -37.9, -2, 2.3, 15.65, 23.85)

  lift = 0.35
  const [ridge, eave] = [3.8, 2.1]
  roof('sheet', [[-48.3, ridge, -8], [-23.4, ridge, -8], [-23.4, eave, -1.9], [-44.4, eave, -1.9]], TEAL)
  roof('sheet', [[-48.3, ridge, -8], [-23.4, ridge, -8], [-23.4, eave, -14], [-52, eave, -14]], TEAL)
  roof('sheet', [[-52, eave, -14], [-48.3, ridge, -8], [-46.4, 3.35, 9.2], [-51.2, eave, 9.2]], TEAL)
  roof('sheet', [[-48.3, ridge, -8], [-44.4, eave, -1.9], [-43.4, eave, 9.2], [-46.4, 3.35, 9.2]], TEAL)
  const TIMBER = '#8b6f56'
  const column = (x: number, z: number, top: number) => {
    const y = ground(x, z) - lift
    box('plain', TIMBER, south(x, z), -0.06, 0.06, y - 0.4, top, -0.06, 0.06)
    solid(x - 0.08, x + 0.08, y - 0.4, top, z - 0.08, z + 0.08)
  }
  for (let i = 0; i < 9; i++) column(-43.6 + i * 2.48, -2.2, eave + 0.05)
  for (let i = 0; i < 4; i++) column(-44 + i * 0.13, 0.6 + i * 2.75, eave + 0.05)
  for (let i = 0; i < 9; i++) column(-47 + i * 2.93, -8, ridge - 0.1)
  for (const y of [0.35, 0.85]) {
    box('plain', TIMBER, south(0, -2.2), -43.6, -26, y - 0.9, y - 0.82, -0.03, 0.03)
  }
  const fence = (a: number[], b: number[], y0: number, y1: number, color: string) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    box('sheet', color, { x: a[0], z: a[1], turn: Math.atan2(a[1] - b[1], b[0] - a[0]) }, 0, long, y0, y1, -0.03, 0.03)
  }
  fence([-51.6, -13.6], [-23.8, -13.6], -2.6, 1.2, '#5d5348')
  solid(-51.6, -23.8, -2.6, 1.2, -13.7, -13.5)
  fence([-51.6, -13.6], [-50.9, 8.9], -2.6, 1.6, '#d9c48c')
  solid(-51.6, -50.9, -2.6, 1.6, -13.6, 8.9)

  lift = 0
  roof('sheet', [[-21.2, 2.15, -14.4], [-12.9, 2.75, -14.4], [-12.9, 2.85, -9.6], [-21.2, 2.25, -9.6]], TEAL)
  for (const [f, half] of [[west(-20.8, -12), 2.1], [east(-13.3, -12), 2.1], [north(-17.05, -14.1), 3.75], [south(-17.05, -9.9), 3.75]] as [Face, number][]) box('plain', '#cda04a', f, -half, half, -2.6, 2.2, -0.35, 0)
  windows(west(-20.97, -12), [[0, 0.1, 1.2, 1.1, true]])
  box('plain', '#2c5f4c', south(-15, -9.9), -0.5, 0.5, -1.9, 0.9, 0, 0.05)
  solid(-20.8, -13.3, -2.6, 2.2, -14.1, -9.9)

  const wash = { x0: -58.9, x1: -52.6, z0: 1.5, z1: 6.3 }
  const lodge: [Face, number][] = [[west(wash.x0, 3.9), 2.4], [east(wash.x1, 3.9), 2.4], [north(-55.75, wash.z0), 3.15], [south(-55.75, wash.z1), 3.15]]
  lodge.forEach(([f, half], i) => {
    wall('brick', STONE, f, -half, half, -0.1, 2.7, i ? [] : windows(f, [[-0.75, 0.9, 0.9, 1, true], [0.85, 0.9, 0.9, 1, true]]), 0.16)
    box('plain', '#54504c', f, -half, half, -1.8, -0.1, -0.05, 0.05)
    box('plain', '#9aa1a6', f, -half - 0.15, half + 0.15, 2.62, 2.78, -0.2, 0.15)
  })
  box('plain', '#9aa1a6', south(-55.75, 3.9), -3.1, 3.1, 2.7, 2.76, -2.35, 2.35)
  lathe('foil', '#b9c2c8', -55.75, 3.9, [[1.75, 2.7], [1.75, 3.1]], 28, true)
  dome('foil', '#b9c2c8', -55.75, 3.9, 3.1, 1.75, 1.85, 28, 9)
  solid(wash.x0, wash.x1, -1.8, 2.75, wash.z0, wash.z1)

  for (const [x, z, h] of [[-8.4, 2.45, 2.7], [-8.2, 5.9, 2.5], [-3.9, 13.6, 3.1], [3.9, 14, 3.1]]) {
    lift = ground(x, z)
    box('plain', '#3b2b20', south(x, z), -0.05, 0.05, -0.2, 0.5, -0.05, 0.05)
    for (let k = 0; k < 7; k++) {
      const [y, r, turn] = [0.25 + (k / 7) * (h - 0.35), 0.95 * (1 - k / 7.6) * (h / 2.8), k * 0.7]
      for (let i = 0; i < 9; i++) {
        const [a, b, c] = [i - 0.5, i, i + 0.5].map((q) => turn + (q / 9) * 2 * Math.PI)
        const top: Vec = [x, y + h * 0.24, z]
        const tip: Vec = [x + Math.sin(b) * r, y - 0.08, z + Math.cos(b) * r]
        const notch = (q: number): Vec => [x + Math.sin(q) * r * 0.62, y + 0.06, z + Math.cos(q) * r * 0.62]
        poly('plain', [notch(a), tip, top], (k * 5 + i * 3) % 7 < 2 ? '#c3ced8' : k % 2 ? '#5d7a74' : '#6d8b84')
        poly('plain', [tip, notch(c), top], (k * 3 + i * 5) % 8 < 2 ? '#b4c0cc' : k % 2 ? '#4a6862' : '#577670')
      }
    }
    solid(x - 0.12, x + 0.12, 0, h * 0.7, z - 0.12, z + 0.12)
  }

  for (const kind of Object.keys(looks) as Kind[]) {
    const soup = soups[kind]
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(soup.p, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(soup.n, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(soup.t, 2))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(soup.c, 3))
    const mesh = new THREE.Mesh(geometry, looks[kind])
    mesh.name = `mosque-${kind}`
    mesh.castShadow = kind !== 'glass'
    mesh.receiveShadow = true
    root.add(mesh)
  }

  for (const [u, v, y, power, reach] of [[-8.6, 9.05, 3.2, 34, 13], [-2.4, -12.4, 2.4, 24, 10], [13.6, 14, 5.2, 34, 15], [-1.5, 19.6, 3.6, 22, 11]]) {
    lamps.push({ at: mosquePoint(u, v, y), power, reach, tone: [1, 0.78, 0.5] })
  }
}
