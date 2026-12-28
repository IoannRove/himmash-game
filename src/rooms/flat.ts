import * as THREE from 'three'
import { entrances } from '../buildings'
import { height } from '../terrain'
import { Kit, print, Sheet, type XYZ } from './kit'
import type { Plan } from './plan'
import { act, night, radiator } from './stuff'

type Span = [number, number]
const RISE = 1.4 / 9
const BASE = RISE * 6
const STOREY = RISE * 18
const HOME = BASE + STOREY * 4
const HIGH = 2.5
const TOP = HOME + HIGH

export const flat = (origin: THREE.Vector3): Plan => {
  const { x, z, n } = entrances.find((e) => e.no === 'улица Грибоедова 2')!
  const door: [number, number] = [x + n[0] * 1.35, z + n[1] * 1.35]
  return {
    key: 'flat',
    room: { name: 'подъезд 4 на Грибоедова, 2', door, face: Math.atan2(n[0], n[1]), yaw: 0, step: height(...door) },
    origin,
    entry: [-0.5, 0, 0.7],
    low: [-1.6, -0.2, -0.6],
    high: [10, 15, 12.2],
    cell: 0.4,
    voxel: 0.08,
    bright: 2.2,
    zones: [
      { low: [1.48, HOME, 0], high: [4.06, TOP, 2.39], eye: [2.8, HOME + 1.5, 1.2] },
      { low: [1.48, HOME, 2.39], high: [3.06, TOP, 4.33], eye: [2.4, HOME + 1.5, 3.6] },
      { low: [1.29, HOME, 4.33], high: [4.06, TOP, 5.61], eye: [2.8, HOME + 1.5, 5] },
      { low: [3.06, HOME, 2.39], high: [4.06, TOP, 4.33], eye: [3.55, HOME + 1.5, 3.4] },
      { low: [4.06, HOME, 0], high: [7.14, TOP, 5.61], eye: [5.6, HOME + 1.5, 2.8] },
      { low: [7.14, HOME, 0], high: [9.5, TOP, 4.47], eye: [8.3, HOME + 1.5, 2.2] },
      { low: [7.14, HOME, 4.47], high: [9.5, TOP, 5.8], eye: [7.75, HOME + 1.5, 5] },
      { low: [7.18, HOME, 5.8], high: [9.5, TOP, 11.6], eye: [8.3, HOME + 1.5, 9] },
      { low: [-1.1, 0, 0], high: [1.29, TOP, 5.61], eye: [0, HOME + 1.5, 4.7] },
    ],
    build,
  }
}

function build(kit: Kit) {
  const matte = kit.paint(0.9)
  const paint = kit.paint(0.55)
  const gloss = kit.paint(0.22)
  const steel = kit.paint(0.35, 0.8)
  const [WALL, CEMENT, FLOOR, WHITE, WOOD, IRON] = [0xd9d6cf, 0x9a9894, 0xb0aba2, 0xe9e8e4, 0x8f8578, 0x55595c]
  const slab = (x: Span, y: Span, z: Span, c = WALL) => kit.slab(matte, x, y, z, { c })

  slab([-1.3, 1.48], [-0.2, 0], [-0.5, 3.92], CEMENT)
  slab([-1.3, -1.1], [0, TOP], [-0.5, 5.99])
  slab([1.1, 1.48], [0, HOME], [-0.5, 5.99])
  slab([1.1, 1.48], [HOME, TOP], [-0.5, 4.6])
  slab([1.1, 1.48], [HOME, TOP], [5.49, 5.99])
  slab([1.1, 1.48], [HOME + 2.08, TOP], [4.6, 5.49])
  slab([-1.1, 1.1], [0, TOP], [5.61, 5.99])
  slab([-1.1, -0.7], [0, TOP], [-0.5, 0])
  slab([0.7, 1.1], [0, TOP], [-0.5, 0])
  for (let n = 0; n < 5; n++) slab([-0.7, 0.7], [n ? BASE + STOREY * n + 0.7 : 0, n < 4 ? BASE + STOREY * n + 2.3 : TOP], [-0.5, 0])
  slab([-1.3, 9.7], [TOP, TOP + 0.1], [-0.5, 5.99], WHITE)
  slab([6.98, 9.7], [TOP, TOP + 0.1], [5.99, 12.11], WHITE)

  const flight = (x: number, z: number, y: number, dir: number, steps: number) => {
    const run = 2.42 / 9
    const [long, tall] = [steps * run, steps * RISE]
    const [slope, d] = [Math.atan2(tall, long), Math.hypot(long, tall)]
    for (let k = 0; k < steps; k++) kit.box(matte, [x, y + k * RISE - 0.02, z + dir * (k + 0.5) * run], [1.055, RISE + 0.02, run + 0.03], { c: CEMENT, b: 0.01 })
    kit.box(matte, [x, y + tall / 2 - 0.19, z + (dir * long) / 2], [1.055, 0.12, d], { tilt: -dir * slope, c: WALL })
    kit.solid([x, y + tall / 2 - 0.1, z + (dir * long) / 2], [1.055, 0.2, d + 0.1], { tilt: -dir * slope })
    const side = Math.sign(x) * 0.045
    for (let k = 0; k <= steps * 2; k++) kit.box(paint, [side, y + (tall * k) / (steps * 2), z + (dir * long * k) / (steps * 2)], [0.014, 0.9, 0.014], { c: IRON })
    kit.rod(gloss, [side, y + 0.92, z], [side, y + tall + 0.92, z + dir * long], 0.024, WOOD, 8)
    kit.solid([side, y + tall / 2, z + (dir * long) / 2], [0.04, 0.95, d], { tilt: -dir * slope })
  }
  flight(-0.57, 3.92 - 14.52 / 9, 0, 1, 6)
  slab([-0.04, 1.1], [0, 1.64], [2.307, 2.38])
  slab([-0.04, 0.04], [0, BASE], [2.38, 3.92])

  const signs = new Sheet(1024, 256)
  const numbers = [1, 2, 3, 4, 5].map((n) => signs.draw(190, 100, (g, w, h) => {
    g.fillStyle = '#d9d6cf'
    g.fillRect(0, 0, w, h)
    print(g, `${n} этаж`, w / 2, h / 2, 48, '#55595c')
  }))
  const art = kit.art(signs.texture())
  const lamp = (x: number, y: number, z: number, power: number) => kit.tube(kit.glow(3, power), [x, y - 0.07, z], 0.13, 0.13, 0.07, 16, { c: 0xfff0de })
  const outside = kit.screen(night(), 0.8, 0.4)
  const pane = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false, vertexColors: true })
  const window = (x: Span, y: Span) => {
    const [middle, w, h] = [(x[0] + x[1]) / 2, x[1] - x[0], y[1] - y[0]]
    kit.panel(pane, [middle, y[0] + h / 2, -0.25], w, h)
    for (const at of [x[0] + 0.035, middle, x[1] - 0.035]) kit.box(gloss, [at, y[0], -0.25], [0.07, h, 0.08], { c: WHITE })
    for (const at of [y[0], y[1] - 0.07]) kit.box(gloss, [middle, at, -0.25], [w, 0.07, 0.08], { c: WHITE })
    kit.box(gloss, [middle, y[0] - 0.04, 0], [w + 0.1, 0.04, 0.4], { c: WHITE })
    kit.solid([middle, y[0], -0.25], [w, h, 0.08])
  }
  const leaf = (k: Kit) => {
    k.box(paint, [0, 0.01, 0], [0.81, 2.05, 0.05], { c: WOOD, b: 0.006 })
    for (const s of [-1, 1]) k.rod(steel, [-0.33, 1.02, s * 0.05], [-0.22, 1.02, s * 0.05], 0.011)
  }

  for (let n = 1; n <= 5; n++) {
    const y = BASE + (n - 1) * STOREY
    slab([-1.1, 1.1], [y - 0.2, y], [3.92, 5.61], CEMENT)
    kit.panel(art, [0, y + 2.3, 5.59], 0.57, 0.3, { uv: numbers[n - 1], turn: Math.PI })
    lamp(0, n < 5 ? y + STOREY - 0.2 : TOP, 4.75, 16)
    for (const x of [-0.6, 0.6]) kit.at(x, y, 5.58, Math.PI, () => leaf(kit))
    kit.at(-1.08, y, 5.045, Math.PI / 2, () => leaf(kit))
    if (n === 5) continue
    kit.at(1.08, y, 5.045, -Math.PI / 2, () => leaf(kit))
    slab([-1.1, 1.1], [y + 1.2, y + 1.4], [0, 1.5], CEMENT)
    flight(0.57, 3.92, y, -1, 9)
    flight(-0.57, 1.5, y + 1.4, 1, 9)
    window([-0.7, 0.7], [y + 2.3, y + 3.5])
    kit.panel(outside, [0, y + 3.1, -1.8], 3.2, STOREY)
  }
  for (let k = 0; k <= 8; k++) kit.box(paint, [0.048 + k * 0.128, HOME, 3.94], [0.014, 0.9, 0.014], { c: IRON })
  kit.rod(gloss, [0.045, HOME + 0.92, 3.94], [1.1, HOME + 0.92, 3.94], 0.024, WOOD, 8)
  kit.solid([0.57, HOME, 3.94], [1.055, 0.95, 0.04])
  kit.box(paint, [-0.5, 0, 0.03], [0.95, 2.1, 0.06], { c: IRON, b: 0.006 })
  kit.rod(steel, [-0.14, 1, 0.1], [-0.14, 1.25, 0.1], 0.012)
  lamp(0, BASE + 1.2, 0.6, 12)

  const hinge = kit.part([1.145, HOME, 5.46], (k) => k.at(0, 0, -0.415, Math.PI / 2, () => leaf(k)))
  const shut = kit.solid([1.145, HOME, 5.045], [0.06, 2.08, 0.89])
  let open = false
  kit.ticks.push((dt) => { hinge.rotation.y += ((open ? -1.5 : 0) - hinge.rotation.y) * Math.min(1, dt * 4) })
  act(kit, [0.8, HOME, 5], 1, 'открыть дверь в квартиру', () => {
    open = true
    shut.setEnabled(false)
  }, () => !open)

  kit.at(0, HOME, 0, 0, () => {
    slab([1.48, 9.7], [-0.2, 0], [-0.5, 5.99], FLOOR)
    slab([1.1, 1.48], [-0.01, 0.004], [4.6, 5.49], FLOOR)
    slab([6.98, 9.7], [-0.2, 0], [5.99, 12.11], FLOOR)
    slab([9.5, 9.7], [0, HIGH], [-0.5, 12.11])
    slab([6.98, 7.18], [0, HIGH], [5.99, 12.11])
    const [kitchen, living, bedroom]: Span[] = [[1.95, 3.32], [4.5, 6.7], [7.68, 9.08]]
    for (const x of [[1.48, kitchen[0]], [kitchen[1], living[0]], [living[1], bedroom[0]], [bedroom[1], 9.5]] as Span[]) slab(x, [0, HIGH], [-0.5, 0])
    const bay = (x: Span) => {
      slab(x, [0, 0.8], [-0.5, 0])
      slab(x, [2.25, HIGH], [-0.5, 0])
      window(x, [0.8, 2.25])
      radiator(kit, [(x[0] + x[1]) / 2, 0, 0.1], 7)
    }
    for (const x of [kitchen, living, bedroom]) bay(x)
    kit.panel(outside, [5.5, 1.8, -2.2], 17, 5)
    kit.at(8.34, 0, 11.6, Math.PI, () => {
      const pane: Span = [-0.89, 0.49]
      for (const x of [[-1.16, pane[0]], [pane[1], 1.16]] as Span[]) slab(x, [0, HIGH], [-0.5, 0])
      bay(pane)
      kit.panel(outside, [0, 1.8, -2.2], 10, 5)
    })

    const walls: [Span, Span][] = [
      [[4.02, 4.1], [0, 4.36]],
      [[1.48, 3.09], [2.36, 2.42]],
      [[3.03, 3.09], [2.42, 4.3]],
      [[1.48, 2.02], [4.3, 4.36]],
      [[2.72, 3.09], [4.3, 4.36]],
      [[7.1, 7.18], [0, 4.62]],
      [[7.1, 7.18], [5.55, 5.61]],
      [[7.18, 7.28], [4.43, 4.51]],
      [[8.04, 9.5], [4.43, 4.51]],
      [[8.31, 8.355], [5.22, 5.61]],
      [[1.48, 7.38], [5.61, 5.99]],
      [[8.31, 9.5], [5.61, 5.99]],
      [[8.31, 8.355], [5.99, 6.43]],
      [[8.31, 9.5], [7.09, 7.17]],
    ]
    for (const [x, z] of walls) slab(x, [0, HIGH], z)
    const openings: [Span, Span][] = [
      [[3.09, 4.02], [2.36, 2.42]],
      [[2.02, 2.72], [4.3, 4.36]],
      [[3.09, 4.02], [4.3, 4.36]],
      [[4.02, 4.1], [4.36, 5.61]],
      [[7.1, 7.18], [4.62, 5.55]],
      [[7.28, 8.04], [4.43, 4.51]],
      [[8.31, 8.355], [4.51, 5.22]],
      [[7.38, 8.31], [5.61, 5.99]],
      [[8.31, 8.355], [6.43, 7.09]],
    ]
    for (const [x, z] of openings) slab(x, [2.05, HIGH], z)
    for (const [x, z, power] of [[2.7, 1.2, 8], [2.3, 3.4, 5], [2.8, 5, 5], [3.55, 3.4, 4], [5.6, 2.8, 12], [8.34, 2.2, 10], [7.75, 5.05, 4], [8.34, 9.2, 11]]) lamp(x, HIGH, z, power)

    kit.box(gloss, [1.78, 0, 0.42], [0.55, 0.85, 0.55], { c: WHITE, b: 0.01, solid: true })
    for (const [x, z] of [[1.65, 0.29], [1.91, 0.29], [1.65, 0.55], [1.91, 0.55]]) kit.tube(steel, [x, 0.85, z], 0.08, 0.08, 0.015, 14, { c: IRON })
    const basin = ([x, y, z]: XYZ, [w, h, d]: XYZ) => {
      kit.box(gloss, [x, y, z], [w, h, d], { c: WHITE, b: 0.02, solid: true })
      kit.box(gloss, [x, y + h, z], [w - 0.12, 0.004, d - 0.12], { c: 0xb9bcbc })
      kit.rod(steel, [x - w / 2 + 0.05, y + h, z], [x - w / 2 + 0.05, y + h + 0.2, z], 0.012)
      kit.rod(steel, [x - w / 2 + 0.05, y + h + 0.2, z], [x - w / 2 + 0.2, y + h + 0.17, z], 0.012)
    }
    basin([1.76, 0, 1.8], [0.5, 0.85, 0.6])
    basin([2.23, 0, 2.77], [1.45, 0.56, 0.68])
    basin([1.7, 0.62, 3.37], [0.4, 0.18, 0.48])
    kit.box(gloss, [1.58, 0.4, 3.9], [0.18, 0.4, 0.36], { c: WHITE, b: 0.03 })
    kit.lathe(gloss, [1.88, 0, 3.9], [[0.1, 0], [0.09, 0.18], [0.19, 0.38], [0.19, 0.42], [0, 0.42]], 18, { c: WHITE })
    kit.solid([1.78, 0, 3.9], [0.58, 0.42, 0.38])
  })
  kit.beams.push({ at: [5.6, TOP - 0.15, 2.8], to: [5.6, HOME, 2.6], color: 0xffe4c4, power: 2, angle: 1.3, soft: 0.8 })
  kit.beams.push({ at: [0, TOP - 0.15, 4.75], to: [0, HOME, 4.6], color: 0xffe4c4, power: 1.5, angle: 1.2, soft: 0.8 })
}
