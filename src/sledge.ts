import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Person } from './person'
import type { Snow } from './snow'
import { along, height, SLIDE } from './terrain'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const pipe = (points: number[][], radius: number, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => V(x, y, z)), closed, 'catmullrom', 0.35), points.length * 8, radius, 10, closed)
const merge = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))
const both = (make: (side: number) => THREE.BufferGeometry) => [make(1), make(-1)]
const plank = (points: number[][], half: number, thick: number) => {
  const curve = new THREE.CatmullRomCurve3(points.map(([y, z]) => V(0, y, z)))
  const g = new THREE.BoxGeometry(1, 1, 1, 6, 1, 36)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) + 0.5
    const [at, way] = [curve.getPointAt(t), curve.getTangentAt(t)]
    const taper = Math.min(1, 0.45 + 3.6 * Math.min(t, 1 - t))
    const [u, v] = [p.getX(i) * 2, p.getY(i)]
    const lift = v * thick + Math.abs(u) ** 6 * thick * 0.9 * (v > 0 ? 1 : 0)
    p.setXYZ(i, u * half * taper, at.y + way.z * lift, at.z - way.y * lift)
  }
  g.computeVertexNormals()
  return g
}

const clean = (look: THREE.MeshStandardMaterialParameters) => {
  const m = new THREE.MeshStandardMaterial(look)
  m.defines!.CLEAN = ''
  return m
}
const red = clean({ color: 0xd8161b, roughness: 0.32, metalness: 0.15 })
const cherry = clean({ color: 0xc80f16, roughness: 0.48 })
const black = clean({ color: 0x17181a, roughness: 0.55 })
const vinyl = clean({ color: 0x0f1012, roughness: 0.38 })
const steel = clean({ color: 0xb9bdc2, roughness: 0.3, metalness: 0.9 })

const STEM = V(0, 0.36, 0.5)
const LEAN = -0.5
const frame = merge([
  ...both((s) => pipe([[s * 0.13, 0.36, -0.34], [s * 0.2, 0.33, -0.44], [s * 0.255, 0.2, -0.47], [s * 0.265, 0.09, -0.4]], 0.014)),
  ...both((s) => pipe([[s * 0.13, 0.35, 0.02], [s * 0.21, 0.26, 0.04], [s * 0.262, 0.09, 0.08]], 0.013)),
  ...both((s) => pipe([[s * 0.265, 0.075, -0.5], [s * 0.268, 0.075, -0.1], [s * 0.262, 0.08, 0.16], [s * 0.2, 0.1, 0.29], [s * 0.05, 0.13, 0.33]], 0.014)),
  ...both((s) => pipe([[s * 0.13, 0.36, -0.36], [s * 0.12, 0.35, 0.05], [s * 0.05, 0.31, 0.3], [s * 0.02, 0.3, 0.48]], 0.015)),
  pipe([[0, 0.13, 0.33], [0, 0.2, 0.42], [0, 0.28, 0.49]], 0.016),
  ...both((s) => pipe([[s * 0.13, 0.37, -0.36], [s * 0.135, 0.5, -0.43], [s * 0.12, 0.62, -0.46]], 0.012)),
  new THREE.CylinderGeometry(0.03, 0.03, 0.17, 18).rotateX(LEAN).translate(STEM.x, STEM.y, STEM.z),
  new RoundedBoxGeometry(0.17, 0.012, 0.13, 2, 0.005).rotateX(-0.12).translate(0, 0.155, 0.25),
])
const plastic = merge([
  ...both((s) => plank([[0.16, -0.66], [0.06, -0.58], [0.02, -0.44], [0.018, 0.05], [0.03, 0.2], [0.13, 0.33]], 0.052, 0.022).translate(s * 0.265, 0, 0)),
  ...both((s) => new THREE.CylinderGeometry(0.02, 0.02, 0.12, 14).rotateZ(Math.PI / 2).translate(s * 0.15, 0.17, 0.25)),
  ...both((s) => new THREE.BoxGeometry(0.03, 0.05, 0.09).translate(s * 0.265, 0.065, -0.4)),
  ...both((s) => new THREE.BoxGeometry(0.03, 0.05, 0.09).translate(s * 0.262, 0.065, 0.08)),
])
const cushion = merge([
  new RoundedBoxGeometry(0.33, 0.065, 0.58, 4, 0.028).translate(0, 0.4, -0.13),
  new RoundedBoxGeometry(0.36, 0.03, 0.61, 3, 0.012).translate(0, 0.37, -0.13),
  new RoundedBoxGeometry(0.32, 0.23, 0.045, 5, 0.022).rotateX(-0.16).translate(0, 0.68, -0.475),
])
const bolts = merge([...both((s) => new THREE.SphereGeometry(0.011, 8, 6).translate(s * 0.29, 0.07, -0.4)), ...both((s) => new THREE.SphereGeometry(0.011, 8, 6).translate(s * 0.286, 0.07, 0.08))])
const fork = merge([
  new THREE.CylinderGeometry(0.019, 0.019, 0.58, 14).translate(0, 0.01, 0),
  new THREE.CylinderGeometry(0.026, 0.021, 0.1, 14).translate(0, -0.2, 0),
  new THREE.CylinderGeometry(0.036, 0.03, 0.07, 16).translate(0, 0.13, 0),
  new THREE.TorusGeometry(0.15, 0.017, 10, 40).scale(1.12, 0.86, 1).rotateX(Math.PI / 2 + 0.12).translate(0, 0.32, -0.01),
  new RoundedBoxGeometry(0.3, 0.022, 0.055, 2, 0.01).translate(0, 0.31, 0),
  new RoundedBoxGeometry(0.09, 0.04, 0.1, 3, 0.015).translate(0, 0.305, 0),
])
const ski = plank([[0.13, -0.17], [0.03, -0.11], [0.016, 0], [0.018, 0.16], [0.07, 0.27], [0.15, 0.34]], 0.062, 0.02)
const cleat = new THREE.BoxGeometry(0.04, 0.09, 0.09).translate(0, 0.055, 0.02)

export function buildSledge() {
  const group = new THREE.Group()
  const turn = new THREE.Group()
  const [front, rear] = [new THREE.Group(), new THREE.Group()]
  const add = (parent: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  add(group, frame, red)
  add(group, plastic, black)
  add(group, cushion, vinyl)
  add(group, bolts, steel)
  turn.position.copy(STEM)
  turn.rotation.order = 'XYZ'
  turn.rotation.x = LEAN
  add(turn, fork, black)
  const blade = new THREE.Group()
  blade.position.set(0, -0.245, 0).add(V(0, -0.115, 0).applyAxisAngle(V(1, 0, 0), -LEAN))
  blade.rotation.x = -LEAN
  add(blade, ski, cherry)
  add(blade, cleat, cherry)
  turn.add(blade)
  front.position.set(-0.45, 0.52 - 1, -0.12 - 0.45)
  rear.position.set(0.45, 0.54 - 1, -0.33 - 0.45)
  group.add(turn, front, rear)
  return { group, turn, front, rear, grip: V(0.45, 1.04, 0.96) }
}

export class Sledge {
  parts = buildSledge()
  group = this.parts.group
  on = false
  towed = false
  mate: Person | null = null
  speed = 0
  yaw = 0
  air = 0
  held = false
  pilot: { turn: number; brake: boolean } | null = null
  private v = new THREE.Vector3()
  private at = new THREE.Vector3()
  steer = 0
  private up = V(0, 1, 0)
  private rope = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1, 6).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.9 }))
  private trail: THREE.Vector3[] = []
  private run = 0
  private static packed = false
  private ball = new RAPIER.Ball(0.27)

  constructor(scene: THREE.Scene, private world: RAPIER.World, public hero: Person, private leave: (at: THREE.Vector3, yaw: number) => void) {
    scene.add(this.group, this.rope)
    this.reset()
  }

  reset(side = 0) {
    const [a, b] = [SLIDE[4], SLIDE[8]]
    this.yaw = Math.atan2(b.x - a.x, b.z - a.z)
    this.at.set(a.x - Math.cos(this.yaw) * side, 0, a.z + Math.sin(this.yaw) * side)
    this.at.y = height(this.at.x, this.at.z)
    this.v.set(0, 0, 0)
    this.steer = this.speed = this.air = 0
    this.towed = false
    this.trail = []
  }

  sit() {
    this.on = true
    this.towed = false
    this.v.set(0, 0, 0)
  }

  rise() {
    this.on = false
    this.air = 0
    this.hero.stand()
    this.leave(this.at.clone().add(V(Math.cos(this.yaw) * 0.75, 0, -Math.sin(this.yaw) * 0.75)), this.yaw)
  }

  step(dt: number, push: number, turn: number, brake: boolean, walker: THREE.Vector3) {
    const { at, v } = this
    if (!this.on) {
      const line = V(walker.x - at.x, 0, walker.z - at.z)
      const far = line.length()
      if (far > 7) this.towed = false
      if (far > 70 && !this.mate) this.reset()
      if (this.towed && far > 1.75) {
        at.addScaledVector(line, (far - 1.75) / far)
        const turned = Math.atan2(line.x, line.z) - this.yaw
        this.yaw += Math.atan2(Math.sin(turned), Math.cos(turned)) * Math.min(1, dt * 6)
      }
      at.y = height(at.x, at.z)
      this.speed = 0
      return
    }
    if (this.held) return
    const { s, gap } = along(at.x, at.z)
    this.steer += (turn - this.steer) * Math.min(1, dt * 7)
    const way = V(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    const ground = height(at.x, at.z)
    if (!this.air) {
      const [gx, gz] = [(height(at.x + 0.6, at.z) - height(at.x - 0.6, at.z)) / 1.2, (height(at.x, at.z + 0.6) - height(at.x, at.z - 0.6)) / 1.2]
      const hold = 9.81 / (1 + gx * gx + gz * gz)
      v.x -= gx * hold * dt
      v.z -= gz * hold * dt
      let ahead = v.x * way.x + v.z * way.z
      const slip = V(v.x - way.x * ahead, 0, v.z - way.z * ahead).multiplyScalar(Math.exp(-dt * (brake ? 3 : 5.5)))
      const drag = 9.81 * ((!push && Math.abs(ahead) < 0.25 ? 0.07 : 0.014) + 0.1 * Math.max(THREE.MathUtils.smoothstep(gap, 3.4, 5.5), 3.2 * THREE.MathUtils.smoothstep(s, 97, 103) * (1 - THREE.MathUtils.smoothstep(gap, 6, 9))) + (brake ? 0.32 : 0)) + 0.005 * ahead * ahead + Math.abs(this.steer) * Math.min(1, Math.abs(ahead) / 4) * 0.45
      ahead = Math.sign(ahead) * Math.max(0, Math.abs(ahead) - drag * dt)
      const rise = gx * way.x + gz * way.z
      if (push > 0 && ahead < 2.4 && rise < 0.05) ahead += 3.2 * dt
      if (push < 0 && ahead > -0.7 && ahead < 0.4 && rise > -0.05) ahead -= 2.4 * dt
      this.yaw += this.steer * dt * ahead / (1.9 + Math.abs(ahead) * 0.42)
      way.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      v.set(way.x * ahead + slip.x, v.y, way.z * ahead + slip.z)
    } else this.yaw += this.steer * dt * 0.5
    const flat = Math.hypot(v.x, v.z)
    if (flat > 0.3) {
      const hit = this.world.castShape(V(at.x, at.y + 0.5, at.z), { x: 0, y: 0, z: 0, w: 1 }, { x: v.x / flat, y: 0, z: v.z / flat }, this.ball, 0, 0.45 + flat * dt, true, undefined, undefined, undefined, undefined, (c) => c.shape.type !== RAPIER.ShapeType.HeightField)
      if (hit) {
        if (flat > 2.5 && !this.pilot) dispatchEvent(new CustomEvent('thump', { detail: 1 }))
        v.set(-v.x * 0.25, 0, -v.z * 0.25)
      }
    }
    at.x += v.x * dt
    at.z += v.z * dt
    const floor = height(at.x, at.z)
    const climb = (floor - ground) / dt
    const fly = at.y + (v.y - 9.81 * dt) * dt
    if (fly > floor + (this.air ? 0 : 0.015)) {
      v.y -= 9.81 * dt
      at.y = fly
      this.air += dt
    } else {
      if (this.air > 0.12 && !this.pilot) dispatchEvent(new CustomEvent('thump', { detail: Math.min(1, this.air * 1.6) }))
      v.y = THREE.MathUtils.clamp(climb, -8, 4)
      at.y = floor
      this.air = 0
    }
    this.speed = v.x * way.x + v.z * way.z
  }

  place(dt: number, snow: Snow, hand: THREE.Vector3) {
    const { group, at, parts } = this
    if (!Sledge.packed) for (let i = 0; i < 114; i += 3) {
      const [a, b] = [i, i + 3].map((n) => {
        const p = SLIDE[Math.min(n, 116)]
        return [p.x, p.z]
      })
      snow.wheel(a[0], a[1], b[0], b[1], i, 1, 3.6)
    }
    Sledge.packed = true
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    const slope = V(height(at.x - 0.45, at.z) - height(at.x + 0.45, at.z), 0.9, height(at.x, at.z - 0.45) - height(at.x, at.z + 0.45)).normalize()
    this.up.lerp(this.air > 0.08 ? V(-s * 0.06, 1, -c * 0.06).normalize() : slope, Math.min(1, dt * 11)).normalize()
    const side = V(c, 0, -s).addScaledVector(this.up, -this.up.dot(V(c, 0, -s))).normalize()
    group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, this.up, side.clone().cross(this.up)))
    group.position.copy(at).y += 0.035
    parts.turn.rotation.y = this.steer * 0.55
    group.updateMatrixWorld(true)
    parts.front.position.z = this.mate ? -0.41 : -0.57
    parts.grip.z = this.mate ? 0.8 : 0.96
    if (this.on) this.hero.sit({ kind: 'gazelle', near: parts.front, steer: -this.steer * 0.2, grip: parts.grip })
    if (this.mate) this.mate.sit({ kind: 'gazelle', near: parts.rear, steer: 0, grip: parts.grip }, -1)
    this.rope.visible = this.towed
    if (this.towed) {
      const nose = V(0, 0.2, 0.36).applyMatrix4(group.matrixWorld)
      const line = hand.clone().sub(nose)
      this.rope.position.copy(nose)
      this.rope.scale.y = line.length()
      this.rope.quaternion.setFromUnitVectors(V(0, 1, 0), line.normalize())
    }
    const marks = [V(0.265, 0, -0.3), V(-0.265, 0, -0.3), V(0, 0, 0.5)].map((p) => p.applyMatrix4(group.matrixWorld))
    const moved = this.trail.length ? marks[0].distanceTo(this.trail[0]) : Infinity
    if (moved < 0.16) return
    if (moved < 3 && !this.air) marks.forEach((p, i) => snow.wheel(this.trail[i].x, this.trail[i].z, p.x, p.z, this.run, 0.8, 0.07))
    this.run += Math.min(moved, 3)
    this.trail = marks
    const flat = Math.hypot(this.v.x, this.v.z)
    if (this.on && flat > 3 && !this.air) snow.burst(marks[2].x, marks[2].y + 0.03, marks[2].z, this.v.x * 0.45, this.v.z * 0.45, Math.ceil(flat * 0.35 + Math.abs(this.steer) * flat * 0.6), 0.5 + flat * 0.07)
  }
}
