import type { Snow } from './snow'
import { height, slope } from './terrain'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'

type Paint = 'paint' | 'trim' | 'glass'
type View = 'side' | 'front' | 'rear' | 'top' | 'wrap'
type Style = { c: number; r?: number; m?: number; l?: number; g?: number; a?: number }
type Line = number[][]
type Soft = [Line, number]
type Bulge = { view: 'side' | 'front' | 'rear' | 'top'; shape?: Line; hub?: number[]; depth: number; soft: number }
type Form = {
  top: Soft; front: Soft; rear: Soft; plan: Soft; side: Soft; lift?: Soft; crown: Soft; sweep?: Soft
  bow: [number, number, number, number]; round: { front: number; rear: number; side: number; nose: number; tail: number; floor: number }
  floor: Soft; core: { x: number; y: number[]; z: [number, number] }; bulges?: Bulge[]
}

const LAMP = { low: 1, day: 2, tail: 3, stop: 4, back: 5, dash: 6, turn: 7 }
const TAU = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = THREE.MathUtils.clamp
const spread = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)

function rounded(points: Line, radius = 0.02, closed = true) {
  return points.flatMap((p, i) => {
    const r = p[2] ?? radius
    if (!closed && (i === 0 || i === points.length - 1) || r === 0) return [[p[0], p[1]]]
    const a = points[(i + points.length - 1) % points.length]
    const b = points[(i + 1) % points.length]
    const [la, lb] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(b[0] - p[0], b[1] - p[1])]
    const [ka, kb] = [Math.min(r / la, 0.48), Math.min(r / lb, 0.48)]
    const [s, e] = [[mix(p[0], a[0], ka), mix(p[1], a[1], ka)], [mix(p[0], b[0], kb), mix(p[1], b[1], kb)]]
    const steps = r > 0.05 ? 4 : 3
    return spread(0, 1, steps).map((t) => [0, 1].map((k) => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * p[k] + t * t * e[k]))
  })
}

function within2(shape: Line) {
  const n = shape.length
  const [x0, x1] = [Math.min(...shape.map((p) => p[0])), Math.max(...shape.map((p) => p[0]))]
  const [y0, y1] = [Math.min(...shape.map((p) => p[1])), Math.max(...shape.map((p) => p[1]))]
  const flat = Float64Array.from(shape.flat())
  return (x: number, y: number) => {
    const far = Math.max(x0 - x, x - x1, y0 - y, y - y1)
    if (far > 0.12) return far
    let best = 1e9
    let sign = 1
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ay = flat[i * 2 + 1]
      const by = flat[j * 2 + 1]
      const ex = flat[j * 2] - flat[i * 2]
      const ey = by - ay
      const wx = x - flat[i * 2]
      const wy = y - ay
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12)))
      const dx = wx - ex * t
      const dy = wy - ey * t
      best = Math.min(best, dx * dx + dy * dy)
      const c1 = y >= ay
      const c2 = y < by
      const c3 = ex * wy > ey * wx
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign
    }
    return sign * Math.sqrt(best)
  }
}

function curve([points, smooth]: Soft) {
  const sorted = [...points].sort((a, b) => a[0] - b[0])
  const [from, to] = [sorted[0][0] - 0.1, sorted[sorted.length - 1][0] + 0.1]
  const count = 1024
  const step = (to - from) / (count - 1)
  let values = new Float64Array(count)
  let k = 0
  for (let i = 0; i < count; i++) {
    const t = from + i * step
    while (k < sorted.length - 2 && t > sorted[k + 1][0]) k++
    const [a, b] = [sorted[k], sorted[Math.min(k + 1, sorted.length - 1)]]
    values[i] = b === a ? a[1] : mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1))
  }
  const reach = Math.max(1, Math.round(smooth / step / 2))
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float64Array(count)
    let sum = 0
    for (let i = -reach; i <= reach; i++) sum += values[clamp(i, 0, count - 1)]
    for (let i = 0; i < count; i++) {
      next[i] = sum / (reach * 2 + 1)
      sum += values[Math.min(count - 1, i + reach + 1)] - values[Math.max(0, i - reach)]
    }
    values = next
  }
  const read = (t: number) => {
    const f = clamp((t - from) / step, 0, count - 1.001)
    const i = Math.floor(f)
    return values[i] + (values[i + 1] - values[i]) * (f - i)
  }
  const steep = (t: number) => (read(t + 0.006) - read(t - 0.006)) / 0.012
  return { read, steep }
}

const meet = (a: number, b: number, r: number) => (a > -r && b > -r ? Math.hypot(a + r, b + r) - r : Math.max(a, b))

class Shell {
  private top; private front; private rear; private plan; private side; private lift; private crown; private sweep; private floor
  private bulges: { view: string; inside: (x: number, y: number) => number; depth: number; soft: number }[]

  constructor(public form: Form) {
    this.top = curve(form.top)
    this.front = curve(form.front)
    this.rear = curve(form.rear)
    this.plan = curve(form.plan)
    this.side = curve(form.side)
    this.lift = curve(form.lift ?? [[[0, 0], [1, 0]], 0.01])
    this.crown = curve(form.crown)
    this.sweep = curve(form.sweep ?? [[[0, 0], [1, 0]], 0.01])
    this.floor = curve(form.floor)
    this.bulges = (form.bulges ?? []).map((b) => ({ view: b.view, depth: b.depth, soft: b.soft, inside: b.hub ? (x: number, y: number) => Math.hypot(x - b.hub![0], y - b.hub![1]) - b.hub![2] : within2(b.shape!) }))
  }

  value(px: number, y: number, z: number) {
    const x = Math.abs(px)
    const { bow, round } = this.form
    const wide = this.plan.read(z)
    const u = Math.min(1.3, x / wide)
    let side = x - wide + this.side.read(y - this.lift.read(z))
    const zt = z + this.sweep.read(z) * u * u
    let top = (y - this.top.read(zt) + this.crown.read(z) * u ** 2.4) / Math.hypot(1, this.top.steep(zt))
    let front = (z - this.front.read(y) + bow[0] * u ** bow[2]) / Math.hypot(1, this.front.steep(y))
    let rear = (this.rear.read(y) + bow[1] * u ** bow[3] - z) / Math.hypot(1, this.rear.steep(y))
    for (const b of this.bulges) {
      if (b.view === 'side') { if (side > -0.2) side -= b.depth * (1 - THREE.MathUtils.smoothstep(b.inside(z, y), -b.soft, b.soft)) }
      else if (b.view === 'front') { if (front > -0.2) front -= b.depth * (1 - THREE.MathUtils.smoothstep(b.inside(x, y), -b.soft, b.soft)) }
      else if (b.view === 'rear') { if (rear > -0.2) rear -= b.depth * (1 - THREE.MathUtils.smoothstep(b.inside(x, y), -b.soft, b.soft)) }
      else if (top > -0.2) top -= b.depth * (1 - THREE.MathUtils.smoothstep(b.inside(x, z), -b.soft, b.soft))
    }
    const body = meet(meet(top, front, round.nose), rear, round.tail)
    const around = z > 0 ? mix(round.side, round.front, THREE.MathUtils.smoothstep(front, -0.5, -0.05)) : mix(round.side, round.rear, THREE.MathUtils.smoothstep(rear, -0.5, -0.05))
    return meet(meet(body, side, around), this.floor.read(z) - y, round.floor)
  }

  normal(p: number[], e = 0.004) {
    const [x, y, z] = p
    const f = (a: number, b: number, c: number) => this.value(x + a, y + b, z + c)
    const n = [f(e, 0, 0) - f(-e, 0, 0), f(0, e, 0) - f(0, -e, 0), f(0, 0, e) - f(0, 0, -e)]
    if (Math.abs(x) < 1e-4) n[0] = 0
    const len = Math.hypot(...n) || 1
    return n.map((v) => v / len)
  }

  hit(o: number[], d: number[]) {
    let t = 0
    let last = 0
    for (let i = 0; i < 60; i++) {
      const f = this.value(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t)
      if (f > -2e-4) break
      last = t
      t += Math.max(-f * 0.8, 0.0015)
    }
    let [a, b] = [last, t]
    for (let i = 0; i < 9; i++) {
      const m = (a + b) / 2
      if (this.value(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) a = m
      else b = m
    }
    return [o[0] + d[0] * b, o[1] + d[1] * b, o[2] + d[2] * b]
  }

  around(u: number) {
    const { x, z } = this.form.core
    const bend = 0.32 * Math.PI / 2
    const s = Math.abs(u)
    const flip = Math.sign(u) || 1
    if (s < x) return [flip * s, z[1], 0, 1]
    if (s < x + bend) return [flip * x, z[1], flip * Math.sin((s - x) / 0.32), Math.cos((s - x) / 0.32)]
    const run = s - x - bend
    const long = z[1] - z[0]
    if (run < long) return [flip * x, z[1] - run, flip, 0]
    if (run < long + bend) return [flip * x, z[0], flip * Math.cos((run - long) / 0.32), -Math.sin((run - long) / 0.32)]
    return [flip * Math.max(0, x - (run - long - bend)), z[0], 0, -1]
  }

  at(view: View, u: number, v: number) {
    const { x, y, z } = this.form.core
    if (view === 'side') return this.hit([0, Math.min(v, this.top.read(u) - 0.012), u], [1, 0, 0])
    if (view === 'front') return this.hit([u, v, Math.min(z[1], this.front.read(v) - 0.4)], [0, 0, 1])
    if (view === 'rear') return this.hit([u, v, Math.max(z[0], this.rear.read(v) + 0.4)], [0, 0, -1])
    if (view === 'top') return this.hit([u, y[y.length - 1], v], [0, 1, 0])
    const [ox, oz, dx, dz] = this.around(u)
    return this.hit([ox, v, oz], [dx, 0, dz])
  }
}

class Skin {
  p: number[] = []
  n: number[] = []
  tri: number[] = []
  tag: string[] = []
  slim = false

  constructor(public shell: Shell, q: number, public fine: boolean, public open = false) {
    const { x, y, z } = shell.form.core
    const bend = 0.32 * Math.PI / 2
    const count = (v: number) => Math.max(1, Math.round(v / q))
    const long = z[1] - z[0]
    const us = [...spread(0, x, count(9)), ...spread(x, x + bend, count(10)).slice(1), ...spread(x + bend, x + bend + long, count(long / (open ? 0.11 : 0.08))).slice(1), ...spread(x + bend + long, x + 2 * bend + long, count(10)).slice(1), ...spread(x + 2 * bend + long, 2 * x + 2 * bend + long, count(9)).slice(1)]
    const rows = [
      ...(open ? [] : spread(-1.35, 0, count(4)).map((e) => [y[0], e, 0])), ...(open ? [[y[0], 0, 0]] : []),
      ...(fine ? y : [y[0], y[y.length - 1]]).slice(1).map((v) => [v, 0, 0]),
      ...spread(0, Math.PI / 2, count(9)).slice(1).map((e) => [y[y.length - 1], e, 0]), ...spread(0, 1, count(5)).slice(1).map((t) => [y[y.length - 1], Math.PI / 2, t]),
    ]
    for (const u of us) {
      const [ox, oz, dx, dz] = shell.around(u)
      const inner = clamp(oz, z[0] + x * 0.6, z[1] - x * 0.6)
      for (const [oy, e, t] of rows) {
        const p = shell.hit([ox * (1 - t), oy, mix(oz, inner, t)], [dx * Math.cos(e), Math.sin(e), dz * Math.cos(e)])
        this.push(p)
      }
    }
    const m = rows.length
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < m - 1; j++) {
      const [a, b, c, d] = [i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1]
      const span = (e: number, f: number) => Math.hypot(this.p[e * 3] - this.p[f * 3], this.p[e * 3 + 1] - this.p[f * 3 + 1], this.p[e * 3 + 2] - this.p[f * 3 + 2])
      if (span(a, c) < span(b, d)) this.face(a, b, c), this.face(a, c, d)
      else this.face(a, b, d), this.face(b, c, d)
    }
    this.tag = Array(this.tri.length / 3).fill('paint')
  }

  private push(p: number[]) {
    if (Math.abs(p[0]) < 1e-5) p[0] = 0
    this.p.push(...p)
    this.n.push(...this.shell.normal(p))
    return this.p.length / 3 - 1
  }

  private face(a: number, b: number, c: number) {
    const [A, B, C] = [a, b, c].map((i) => this.p.slice(i * 3, i * 3 + 3))
    const area = Math.hypot((B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]))
    if (area > 1e-8) this.tri.push(a, b, c)
  }

  private between(a: number, b: number, t: number) {
    const { p, n } = this
    const at = [0, 1, 2].map((k) => mix(p[a * 3 + k], p[b * 3 + k], t))
    for (let i = 0; i < 2; i++) {
      const f = this.shell.value(at[0], at[1], at[2])
      const s = Math.abs(f) < 0.05 ? f : 0
      for (let k = 0; k < 3; k++) at[k] -= mix(n[a * 3 + k], n[b * 3 + k], t) * s
    }
    return this.push(at)
  }

  cut(test: (x: number, y: number, z: number, i: number) => number, tag: string, from: string[], fineness = 0.03) {
    const step = fineness * 1.2
    const s: number[] = []
    const read = (i: number) => (s[i] ??= test(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2], i))
    const length = (a: number, b: number) => {
      const x = this.p[a * 3] - this.p[b * 3]
      const y = this.p[a * 3 + 1] - this.p[b * 3 + 1]
      const z = this.p[a * 3 + 2] - this.p[b * 3 + 2]
      return Math.sqrt(x * x + y * y + z * z)
    }
    const probe = (v: number[], k: number[]) => test(this.p[v[0] * 3] * k[0] + this.p[v[1] * 3] * k[1] + this.p[v[2] * 3] * k[2], this.p[v[0] * 3 + 1] * k[0] + this.p[v[1] * 3 + 1] * k[1] + this.p[v[2] * 3 + 1] * k[2], this.p[v[0] * 3 + 2] * k[0] + this.p[v[1] * 3 + 2] * k[1] + this.p[v[2] * 3 + 2] * k[2], v[0])
    for (let pass = 0; pass < (this.fine ? 5 : 1); pass++) {
      const mids = new Map<number, number>()
      const open = new Set<number>()
      const total = this.p.length / 3
      const key = (a: number, b: number) => Math.min(a, b) * 1e6 + Math.max(a, b)
      const tolerance = this.fine ? 0.0022 : 0.03
      for (let i = 0; i < this.tri.length; i += 3) {
        if (!from.includes(this.tag[i / 3])) continue
        const [a, b, c] = [this.tri[i], this.tri[i + 1], this.tri[i + 2]]
        const long = Math.max(length(a, b), length(b, c), length(c, a))
        if (long < step || Math.min(Math.abs(read(a)), Math.abs(read(b)), Math.abs(read(c))) > long) continue
        const v = [a, b, c]
        const near = v.map(read)
        const inside = near.filter((d) => d < 0).length
        let rough = false
        if (inside === 0 || inside === 3) rough = [[0.34, 0.33, 0.33], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]].some((k) => { const d = probe(v, k); return d < -tolerance !== inside > 0 && Math.abs(d) > tolerance })
        else {
          const lone = near.findIndex((d) => (d < 0) === (inside === 1))
          const [s, t] = [near[lone] / (near[lone] - near[(lone + 1) % 3]), near[lone] / (near[lone] - near[(lone + 2) % 3])]
          const weights = [[1 - s, s, 0], [1 - t, 0, t], [1 - (s + t) / 2, s / 2, t / 2]].map((w) => { const k = [0, 0, 0]; w.forEach((x, n) => { k[(lone + n) % 3] = x }); return k })
          rough = weights.some((k) => Math.abs(probe(v, k)) > tolerance)
        }
        if (rough) for (let k = 0; k < 3; k++) if (length(v[k], v[(k + 1) % 3]) > step * 0.6) open.add(key(v[k], v[(k + 1) % 3]))
      }
      if (!open.size) break
      const mid = (a: number, b: number) => {
        const k = key(a, b)
        if (!open.has(k)) return -1
        if (!mids.has(k)) mids.set(k, this.between(a, b, 0.5))
        return mids.get(k)!
      }
      if (total > 60000) break
      const [tri, tags] = [[] as number[], [] as string[]]
      for (let i = 0; i < this.tri.length; i += 3) {
        const v = [this.tri[i], this.tri[i + 1], this.tri[i + 2]]
        const m = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])]
        const cuts = m.filter((k) => k >= 0).length
        const add = (...f: number[]) => { tri.push(...f); for (let k = 0; k < f.length / 3; k++) tags.push(this.tag[i / 3]) }
        if (!cuts) add(...v)
        else if (cuts === 3) add(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2])
        else {
          const r = cuts === 1 ? m.findIndex((k) => k >= 0) : (m.findIndex((k) => k < 0) + 1) % 3
          const [A, B, C] = [v[r], v[(r + 1) % 3], v[(r + 2) % 3]]
          if (cuts === 1) add(A, m[r], C, m[r], B, C)
          else add(m[r], B, m[(r + 1) % 3], A, m[r], m[(r + 1) % 3], A, m[(r + 1) % 3], C)
        }
      }
      this.tri = tri
      this.tag = tags
    }
    const seams = new Map<number, number>()
    const [tri, tags] = [[] as number[], [] as string[]]
    const cross = (a: number, b: number) => {
      const k = Math.min(a, b) * 1e6 + Math.max(a, b)
      if (!seams.has(k)) seams.set(k, this.between(a, b, clamp(read(a) / (read(a) - read(b)), 0.001, 0.999)))
      return seams.get(k)!
    }
    for (let i = 0; i < this.tri.length; i += 3) {
      const own = this.tag[i / 3]
      const [a, b, c] = [this.tri[i], this.tri[i + 1], this.tri[i + 2]]
      if (!from.includes(own)) { tri.push(a, b, c); tags.push(own); continue }
      const count = +(read(a) < 0) + +(read(b) < 0) + +(read(c) < 0)
      if (count === 0 || count === 3) { tri.push(a, b, c); tags.push(count ? tag : own); continue }
      const v = [a, b, c]
      const inside = v.map((k) => read(k) < 0)
      const lone = inside.findIndex((k) => k === (count === 1))
      const [A, B, C] = [v[lone], v[(lone + 1) % 3], v[(lone + 2) % 3]]
      const [ab, ac] = [cross(A, B), cross(A, C)]
      tri.push(A, ab, ac, ab, B, C, ab, C, ac)
      const [one, two] = count === 1 ? [tag, own] : [own, tag]
      tags.push(one, two, two)
    }
    this.tri = tri
    this.tag = tags
  }
}

function thin(skin: Skin, spare: number, bend: number) {
  const { p, n, tri, tag } = skin
  const rings: number[][] = Array.from({ length: p.length / 3 }, () => [])
  for (let t = 0; t < tag.length; t++) for (let k = 0; k < 3; k++) rings[tri[t * 3 + k]].push(t)
  const at = (i: number, k: number) => p[i * 3 + k]
  const dead = new Uint8Array(tag.length)
  const others = (t: number, v: number) => { const k = tri[t * 3] === v ? 0 : tri[t * 3 + 1] === v ? 1 : 2; return [tri[t * 3 + ((k + 1) % 3)], tri[t * 3 + ((k + 2) % 3)]] }
  for (let pass = 0; pass < 4; pass++) for (let v = 0; v < rings.length; v++) {
    const ring = rings[v]
    if (!ring.length) continue
    const under = n[v * 3 + 1] < -0.96
    const hidden = ring.every((t) => tag[t] === 'ledge' || tag[t] === 'well' || tag[t] === 'cowl')
    const [flat, turn] = under ? [0.012, 0.9] : hidden ? [0.008, 0.95] : [spare, bend]
    const near = new Map<number, number[]>()
    for (const t of ring) for (const u of others(t, v)) near.has(u) ? near.get(u)!.push(t) : near.set(u, [t])
    const special = [...near].filter(([, ts]) => ts.length !== 2 || tag[ts[0]] !== tag[ts[1]]).map(([u]) => u)
    if (special.length !== 0 && special.length !== 2) continue
    if (special.length) {
      const [a, b] = special
      const d = [0, 1, 2].map((k) => at(b, k) - at(a, k))
      const w = [0, 1, 2].map((k) => at(v, k) - at(a, k))
      const len = Math.hypot(...d)
      const s = (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / (len * len)
      if (s <= 0 || s >= 1 || Math.hypot(...w.map((x, k) => x - d[k] * s)) > flat) continue
    }
    const goals = (special.length ? special : [...near.keys()]).map((u) => [u, (at(u, 0) - at(v, 0)) ** 2 + (at(u, 1) - at(v, 1)) ** 2 + (at(u, 2) - at(v, 2)) ** 2]).sort((a, b) => a[1] - b[1])
    for (const [u] of goals) {
      const rim = new Set(rings[u].flatMap((t) => others(t, u)))
      let common = 0
      for (const k of near.keys()) if (rim.has(k)) common++
      if (common !== near.get(u)!.length) continue
      let covered = special.length > 0
      let fine = true
      for (const t of ring) {
        const [b, c] = others(t, v)
        if (b === u || c === u) continue
        const ex = at(b, 0) - at(u, 0)
        const ey = at(b, 1) - at(u, 1)
        const ez = at(b, 2) - at(u, 2)
        const fx = at(c, 0) - at(u, 0)
        const fy = at(c, 1) - at(u, 1)
        const fz = at(c, 2) - at(u, 2)
        const mx = ey * fz - ez * fy
        const my = ez * fx - ex * fz
        const mz = ex * fy - ey * fx
        const area = Math.sqrt(mx * mx + my * my + mz * mz)
        const longest = Math.sqrt(Math.max(ex * ex + ey * ey + ez * ez, fx * fx + fy * fy + fz * fz, (ex - fx) ** 2 + (ey - fy) ** 2 + (ez - fz) ** 2))
        const face = (i: number) => (mx * n[i * 3] + my * n[i * 3 + 1] + mz * n[i * 3 + 2]) / area
        if (longest > 0.6 || area < longest * longest * 0.03 || Math.min(face(u), face(b), face(c), face(v)) < 0.72) { fine = false; break }
        const wx = at(v, 0) - at(u, 0)
        const wy = at(v, 1) - at(u, 1)
        const wz = at(v, 2) - at(u, 2)
        const off = Math.abs(wx * mx + wy * my + wz * mz) / area
        const s = ((wy * fz - wz * fy) * mx + (wz * fx - wx * fz) * my + (wx * fy - wy * fx) * mz) / (area * area)
        const r = ((ey * wz - ez * wy) * mx + (ez * wx - ex * wz) * my + (ex * wy - ey * wx) * mz) / (area * area)
        if (s < -0.01 || r < -0.01 || s + r > 1.01) continue
        const bx = n[u * 3] * (1 - s - r) + n[b * 3] * s + n[c * 3] * r
        const by = n[u * 3 + 1] * (1 - s - r) + n[b * 3 + 1] * s + n[c * 3 + 1] * r
        const bz = n[u * 3 + 2] * (1 - s - r) + n[b * 3 + 2] * s + n[c * 3 + 2] * r
        const same = (bx * n[v * 3] + by * n[v * 3 + 1] + bz * n[v * 3 + 2]) / Math.sqrt(bx * bx + by * by + bz * bz)
        if (off > flat || same < turn) { fine = false; break }
        covered = true
      }
      if (!fine || !covered) continue
      for (const t of ring) {
        const [b, c] = others(t, v)
        if (b === u || c === u) {
          dead[t] = 1
          const third = b === u ? c : b
          rings[third] = rings[third].filter((x) => x !== t)
          rings[u] = rings[u].filter((x) => x !== t)
        } else {
          for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === v) tri[t * 3 + k] = u
          rings[u].push(t)
        }
      }
      rings[v] = []
      break
    }
  }
  skin.tri = tri.filter((_, i) => !dead[Math.floor(i / 3)])
  skin.tag = tag.filter((_, i) => !dead[i])
}

class Sheet {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  s: number[] = []
  index: number[] = []

  add(p: number[], n: number[], tri: number[], style: Style, twin = true) {
    const color = new THREE.Color(style.c)
    for (const side of twin ? [1, -1] : [1]) {
      const base = this.p.length / 3
      for (let i = 0; i < p.length; i += 3) {
        this.p.push(p[i] * side, p[i + 1], p[i + 2])
        this.n.push(n[i] * side, n[i + 1], n[i + 2])
        this.c.push(color.r, color.g, color.b, style.a ?? 1)
        this.s.push(style.r ?? 0.6, style.m ?? 0, style.l ?? 0, style.g ?? 1)
      }
      for (let i = 0; i < tri.length; i += 3) side > 0 ? this.index.push(base + tri[i], base + tri[i + 1], base + tri[i + 2]) : this.index.push(base + tri[i], base + tri[i + 2], base + tri[i + 1])
    }
  }

  build(plain: boolean) {
    const { index, n } = this
    for (let i = 0; i < index.length; i++) {
      const [at, next, last] = [index[i], index[i - (i % 3) + ((i + 1) % 3)], index[i - (i % 3) + ((i + 2) % 3)]].map((v) => v * 3)
      if (Math.hypot(n[at], n[at + 1], n[at + 2]) > 1e-6) continue
      const from = Math.hypot(n[next], n[next + 1], n[next + 2]) > 1e-6 ? next : last
      for (let k = 0; k < 3; k++) n[at + k] = n[from + k]
      if (!n[at] && !n[at + 1] && !n[at + 2]) n[at + 1] = 1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    if (!plain) {
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4))
      g.setAttribute('skin', new THREE.Float32BufferAttribute(this.s, 4))
    }
    g.setIndex(this.index)
    return g
  }
}

const RUBBER: Style = { c: 0x0c0c0d, r: 0.75 }
const PLASTIC: Style = { c: 0x17181a, r: 0.62 }
const GAP: Style = { c: 0x030303, r: 1 }
const CHROME: Style = { c: 0xd4d7da, r: 0.12, m: 1 }
const SILVER: Style = { c: 0x9da1a5, r: 0.32, m: 0.85 }
const CLOTH: Style = { c: 0x1b1c1f, r: 0.95 }

export type Decal = { name: string; view: View; u: number; v: number; w: number; h: number; lift?: number; shell?: string }

class Workshop {
  sheets: Record<Paint, Sheet> = { paint: new Sheet(), trim: new Sheet(), glass: new Sheet() }
  snow = new Sheet()
  decals: { name: string; quad: THREE.Matrix4; w: number; h: number }[] = []
  skins = new Map<string, Skin>()

  constructor(public q: number, private cabin?: Cabin) {}

  get fine() { return this.q < 2 }

  shell(name: string, form: Form, open = false) {
    const skin = new Skin(new Shell(form), this.q, this.fine, open)
    this.skins.set(name, skin)
    const { cabin } = this
    const lower = this.skins.get('lower')!
    if (this.fine && cabin && name === 'cabin') {
      lower.cut((x, y, z, i) => Math.max(skin.shell.value(x, y + 0.02, z) + 0.006, 0.4 - lower.n[i * 3 + 1], cabin.rear ? -9 : cabin.back - z), 'ledge', ['paint'], 0.09)
      lower.cut((x, y, z, i) => Math.max(skin.shell.value(x, y, z) - 0.045, 0.4 - lower.n[i * 3 + 1], cabin.front - 0.25 - z, x - cabin.half - 0.02), 'cowl', ['paint'], 0.07)
      lower.cut((x, _, z) => Math.max(x - cabin.half, z - cabin.front, cabin.back - z), 'well', ['ledge'], 0.08)
    }
    if (this.fine) for (const b of form.bulges ?? []) if (b.soft <= 0.035) {
      const inside = b.hub ? (x: number, y: number) => Math.hypot(x - b.hub![0], y - b.hub![1]) - b.hub![2] : within2(b.shape!)
      for (const edge of b.soft > 0.011 ? [-b.soft * 1.3, 0, b.soft * 1.3] : [-b.soft * 1.2, b.soft * 1.2]) skin.cut((x, y, z, i) => {
        const away = b.view === 'side' ? 0.35 - skin.n[i * 3] : b.view === 'top' ? 0.3 - skin.n[i * 3 + 1] : b.view === 'front' ? 0.3 - skin.n[i * 3 + 2] : 0.3 + skin.n[i * 3 + 2]
        const d = (b.view === 'side' ? inside(z, y) : b.view === 'top' ? inside(x, z) : inside(x, y)) - edge
        return away > 0 ? Math.max(0.2, d) : d
      }, 'paint', ['paint'], 0.05)
    }
    return skin
  }

  cut(name: string, view: 'side' | 'front' | 'rear' | 'top', shape: Line, tag: string, { grow = 0, step = 0.03, from = ['paint'], radius = 0.02, limit = undefined as undefined | ((x: number, y: number, z: number) => number) } = {}) {
    const skin = this.skins.get(name)!
    const inside = within2(rounded(shape, radius))
    const guard = (x: number, y: number, z: number, i: number) => view === 'side' ? inside(z, y) : view === 'front' ? (skin.n[i * 3 + 2] > 0.02 ? inside(x, y) : Math.max(0.05, inside(x, y))) : view === 'rear' ? (skin.n[i * 3 + 2] < -0.02 ? inside(x, y) : Math.max(0.05, inside(x, y))) : skin.n[i * 3 + 1] > 0.05 ? inside(x, z) : Math.max(0.05, inside(x, z))
    skin.cut((x, y, z, i) => limit ? Math.max(guard(x, y, z, i) - grow, limit(x, y, z)) : guard(x, y, z, i) - grow, tag, from, step)
  }

  slice(name: string, test: (x: number, y: number, z: number) => number, tag: string, from = ['paint'], step = 0.03) {
    this.skins.get(name)!.cut(test, tag, from, step)
  }

  emit(name: string, tag: string, to: Paint, style: Style, { sink = 0 as number, along = undefined as number[] | undefined, wall = undefined as Style | undefined, back = false, wallTo = 'trim' as Paint, cap = true } = {}) {
    if (!this.fine && to === 'glass') return
    const skin = this.skins.get(name)!
    if (!skin.slim) thin(skin, name === 'lining' ? 0.008 : this.fine ? 0.001 : 0.028, name === 'lining' ? 0.97 : this.fine ? 0.9992 : 0.955)
    skin.slim = true
    if (!this.fine) [sink, wall] = [0, undefined]
    const map = new Map<number, number>()
    const [p, n, tri] = [[] as number[], [] as number[], [] as number[]]
    const edges = new Map<number, [number, number]>()
    const shift = (i: number) => along ? along.map((v) => v * sink) : [0, 1, 2].map((k) => -skin.n[i * 3 + k] * sink)
    for (let i = 0; i < skin.tri.length; i += 3) {
      if (skin.tag[i / 3] !== tag) continue
      const v = [skin.tri[i], skin.tri[i + 1], skin.tri[i + 2]]
      for (const k of v) if (!map.has(k)) {
        map.set(k, map.size)
        const d = shift(k)
        for (let a = 0; a < 3; a++) { p.push(skin.p[k * 3 + a] + d[a]); n.push(skin.n[k * 3 + a] * (back ? -1 : 1)) }
      }
      const f = v.map((k) => map.get(k)!)
      back ? tri.push(f[0], f[2], f[1]) : tri.push(...f)
      for (let k = 0; k < 3; k++) edges.set(v[k] * 1e6 + v[(k + 1) % 3], [v[k], v[(k + 1) % 3]])
    }
    if (cap) this.sheets[to].add(p, n, tri, style)
    if (!wall) return
    const [wp, wn, wt] = [[] as number[], [] as number[], [] as number[]]
    for (const [a, b] of edges.values()) {
      if (edges.has(b * 1e6 + a) || Math.abs(skin.p[a * 3]) + Math.abs(skin.p[b * 3]) < 2e-4) continue
      const [A, B] = [a, b].map((i) => skin.p.slice(i * 3, i * 3 + 3))
      const [da, db] = [shift(a), shift(b)]
      const e = B.map((v, k) => v - A[k])
      const m = [da[1] * e[2] - da[2] * e[1], da[2] * e[0] - da[0] * e[2], da[0] * e[1] - da[1] * e[0]].map((v) => -v)
      const len = Math.hypot(...m) || 1
      const base = wp.length / 3
      wp.push(...A, ...B, ...B.map((v, k) => v + db[k]), ...A.map((v, k) => v + da[k]))
      for (let k = 0; k < 4; k++) wn.push(m[0] / len, m[1] / len, m[2] / len)
      wt.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    this.sheets[wallTo].add(wp, wn, wt, wall)
  }

  path(name: string, view: View, points: Line, step = 0.05, radius = 0.03, closed = false) {
    const { shell } = this.skins.get(name)!
    const line = rounded(points, radius, closed)
    if (closed) line.push(line[0])
    const dense = line.flatMap((p, i) => {
      if (!i) return [p]
      const a = line[i - 1]
      const n = Math.max(1, Math.round(Math.hypot(p[0] - a[0], p[1] - a[1]) / step))
      return spread(0, 1, n).slice(1).map((t) => [mix(a[0], p[0], t), mix(a[1], p[1], t)])
    })
    return dense.map(([u, v]) => { const p = shell.at(view, u, v); return { p, n: shell.normal(p) } })
  }

  rail(name: string, view: View, points: Line, style: Style, { w = 0.02, h = 0.008, step = 0.09, radius = 0.03, closed = false, lift = 0, twin = true, to = 'trim' as Paint, normal = undefined as number[] | undefined } = {}) {
    if (!this.fine) return
    const path = this.path(name, view, points, step, radius, closed)
    const kept = [path[0]]
    for (let from = 0; from < path.length - 1;) {
      let to = Math.min(path.length - 1, from + 7)
      for (; to > from + 1; to--) {
        const [a, b] = [path[from], path[to]]
        const d = a.p.map((v, k) => b.p[k] - v)
        const long = Math.hypot(...d)
        if (long > 0.45 || a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] < 0.997) continue
        if (path.slice(from + 1, to).every(({ p }) => { const e = p.map((v, k) => v - a.p[k]); const s = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / (long * long); return Math.hypot(...e.map((v, k) => v - d[k] * s)) < 0.0011 })) break
      }
      kept.push(path[to])
      from = to
    }
    this.sweep(kept, style, w, h, lift, twin, to, normal, closed)
  }

  sweep(path: { p: number[]; n: number[] }[], style: Style, w: number, h: number, lift = 0, twin = true, to: Paint = 'trim', normal?: number[], closed = false, taper = 0.55) {
    const [p, n, tri] = [[] as number[], [] as number[], [] as number[]]
    const flat = h <= 0.002
    const section = flat ? [[-0.5, 0.0], [0.5, 0.0]] : [[-0.5, -0.35], [-0.34, 1], [0.34, 1], [0.5, -0.35]]
    const lean = flat ? [[0, 1], [0, 1]] : [[-0.95, 0.3], [-0.5, 0.87], [0.5, 0.87], [0.95, 0.3]]
    const m = section.length
    path.forEach((at, i) => {
      const a = path[closed && i === 0 ? path.length - 2 : Math.max(0, i - 1)].p
      const b = path[closed && i === path.length - 1 ? 1 : Math.min(path.length - 1, i + 1)].p
      const N = new THREE.Vector3(...((normal ?? at.n) as [number, number, number]))
      const T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      const B = new THREE.Vector3().crossVectors(N, T).normalize()
      const squeeze = !closed && !flat && (i === 0 || i === path.length - 1) ? taper : 1
      section.forEach(([s, t], k) => {
        const [x, y] = [s * w * squeeze, lift + (flat ? h : t * h * (squeeze < 0.6 ? 0.3 : 1))]
        p.push(at.p[0] + B.x * x + N.x * y, at.p[1] + B.y * x + N.y * y, at.p[2] + B.z * x + N.z * y)
        n.push(B.x * lean[k][0] + N.x * lean[k][1], B.y * lean[k][0] + N.y * lean[k][1], B.z * lean[k][0] + N.z * lean[k][1])
      })
    })
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < m - 1; k++) {
      const a = i * m + k
      tri.push(a, a + m, a + 1, a + 1, a + m, a + m + 1)
    }
    this.sheets[to].add(p, n, tri, style, twin)
  }

  mesh(g: THREE.BufferGeometry, style: Style, twin = true, to: Paint = 'trim') {
    const flat = g.index ? g : (g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i)), g)
    this.sheets[to].add([...flat.getAttribute('position').array], [...flat.getAttribute('normal').array], [...flat.index!.array], style, twin)
  }

  lump(size: number[], at: number[], style: Style, { power = 3, turn = [0, 0, 0], twin = true, to = 'trim' as Paint, detail = 1, taper = 0 } = {}) {
    if (!this.fine && [...size].sort((a, b) => a - b)[1] < 0.13) return
    const [cols, rows] = this.fine ? [Math.round(11 * detail), Math.round(7 * detail)] : [5, 4]
    const g = new THREE.SphereGeometry(1, cols, rows)
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')]
    const bend = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const s = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (-1 / power)
      const slim = 1 - taper * (y * s + 1) / 2
      p.setXYZ(i, x * s * size[0] / 2 * slim, y * s * size[1] / 2, z * s * size[2] / 2 * slim)
      const m = new THREE.Vector3(bend(x * s, power - 1) / size[0], bend(y * s, power - 1) / size[1], bend(z * s, power - 1) / size[2]).normalize()
      n.setXYZ(i, m.x, m.y, m.z)
    }
    this.mesh(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')).setPosition(at[0], at[1], at[2])), style, twin, to)
  }

  block(size: number[], at: number[], style: Style, { turn = [0, 0, 0], twin = true, to = 'trim' as Paint } = {}) {
    if (!this.fine && !style.l && [...size].sort((a, b) => a - b)[1] < 0.13) return
    this.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')).setPosition(at[0], at[1], at[2])), style, twin, to)
  }

  turned(profile: Line, at: number[], style: Style, { seg = 24, twin = true, turn = [0, 0, 0], to = 'trim' as Paint } = {}) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), this.fine ? seg : 8).rotateX(Math.PI / 2)
    this.mesh(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], 'YXZ')).setPosition(at[0], at[1], at[2])), style, twin, to)
  }

  bowl(at: number[], r: number, style: Style, bulb: Style, { depth = 0.05, turn = [0, 0, 0], twin = true, seg = 18 } = {}) {
    if (!this.fine) return this.block([r * 1.7, r * 1.7, 0.02], [at[0], at[1], at[2] + 0.05], bulb, { twin, turn })
    this.turned(spread(0, 1, 4).map((t) => [r * Math.sqrt(1 - t) + 0.001, -t * depth]), at, style, { seg, turn, twin })
    this.turned([[r * 0.24, -depth * 0.75], [r * 0.24, -depth * 0.35], [r * 0.12, -depth * 0.28], [0, -depth * 0.28]], at, bulb, { seg: 8, turn, twin })
  }

  badge(name: string, view: View, u: number, v: number, w: number, h: number, shell = 'lower', lift = 0.004) {
    if (!this.fine) return
    const s = this.skins.get(shell)!.shell
    const p = s.at(view, u, v)
    const n = new THREE.Vector3(...(s.normal(p) as [number, number, number]))
    const up = new THREE.Vector3(0, 1, 0)
    const x = new THREE.Vector3().crossVectors(up, n).normalize()
    const y = new THREE.Vector3().crossVectors(n, x)
    if (name !== 'plate') for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, 1], [0, -1]]) {
      const q = s.at(view, u + a * w / 2, v + b * h / 2)
      const out = (q[0] - p[0]) * n.x + (q[1] - p[1]) * n.y + (q[2] - p[2]) * n.z
      if (out < 0.03) lift = Math.max(lift, out + 0.004)
    }
    this.decals.push({ name, w, h, quad: new THREE.Matrix4().makeBasis(x, y, n).setPosition(p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift) })
  }
}

export type CarKind = 'nine' | 'sedan' | 'suv' | 'gazelle' | 'vesta' | 'logan' | 'solaris' | 'jolion'
type Spec = { house: [number, number]; length: number; width: number; tall: number; belt: number; shift: number; axle: number; radius: number; track: number; clearance: number; mass: number; force: number; top: number }

export const SPECS: Record<CarKind, Spec> = {
  nine: { house: [-1.25, 0.3], length: 4.0, width: 1.65, tall: 1.4, belt: 0.9, shift: 0.01, axle: 1.23, radius: 0.285, track: 0.7, clearance: 0.26, mass: 950, force: 4700, top: 43 },
  sedan: { house: [-1.15, 0.35], length: 4.26, width: 1.7, tall: 1.5, belt: 0.98, shift: -0.05, axle: 1.238, radius: 0.295, track: 0.712, clearance: 0.27, mass: 1250, force: 5200, top: 52 },
  suv: { house: [-1.35, 0.1], length: 3.74, width: 1.68, tall: 1.64, belt: 1.02, shift: -0.02, axle: 1.1, radius: 0.345, track: 0.72, clearance: 0.38, mass: 1700, force: 7000, top: 50 },
  gazelle: { house: [-2.6, 0.9], length: 5.6, width: 2.07, tall: 2.7, belt: 1.3, shift: -0.1, axle: 1.572, radius: 0.35, track: 0.86, clearance: 0.36, mass: 2100, force: 6400, top: 34 },
  vesta: { house: [-1.2, 0.35], length: 4.44, width: 1.78, tall: 1.5, belt: 1, shift: -0.02, axle: 1.318, radius: 0.316, track: 0.762, clearance: 0.27, mass: 1280, force: 5600, top: 52 },
  logan: { house: [-1.2, 0.35], length: 4.27, width: 1.74, tall: 1.52, belt: 1, shift: -0.05, axle: 1.315, radius: 0.305, track: 0.735, clearance: 0.27, mass: 1180, force: 5100, top: 50 },
  solaris: { house: [-1.2, 0.35], length: 4.37, width: 1.7, tall: 1.47, belt: 0.98, shift: -0.05, axle: 1.285, radius: 0.305, track: 0.745, clearance: 0.27, mass: 1200, force: 5600, top: 52 },
  jolion: { house: [-1.7, 0.3], length: 4.47, width: 1.84, tall: 1.64, belt: 1.1, shift: -0.02, axle: 1.35, radius: 0.345, track: 0.785, clearance: 0.34, mass: 1500, force: 6600, top: 52 },
}

type Cabin = { half: number; floor: number; belt: number; front: number; back: number; dash: number; seat: number; drive?: number; rear?: number; top: number }
export const CABINS: Record<CarKind, Cabin> = {
  nine: { half: 0.7, floor: 0.3, belt: 0.9, front: 0.95, back: -1.3, dash: 0.93, seat: -0.05, rear: -0.85, top: 1.38 },
  sedan: { half: 0.72, floor: 0.3, belt: 0.97, front: 1.05, back: -1.4, dash: 1.0, seat: -0.05, rear: -0.88, top: 1.46 },
  suv: { half: 0.69, floor: 0.45, belt: 1.05, front: 0.62, back: -1.5, dash: 1.09, seat: -0.35, rear: -1.05, top: 1.58, drive: 0.33 },
  gazelle: { half: 0.94, floor: 0.7, belt: 1.4, front: 1.5, back: 0.12, dash: 1.44, seat: 0.55, top: 2.3, drive: 0.45 },
  vesta: { half: 0.74, floor: 0.3, belt: 1.03, front: 1.1, back: -1.5, dash: 1.06, seat: -0.05, rear: -0.95, top: 1.47 },
  logan: { half: 0.73, floor: 0.3, belt: 0.98, front: 1.08, back: -1.4, dash: 1.01, seat: -0.05, rear: -0.92, top: 1.48 },
  solaris: { half: 0.71, floor: 0.29, belt: 0.98, front: 1.1, back: -1.45, dash: 1.0, seat: -0.06, rear: -0.92, top: 1.43 },
  jolion: { half: 0.77, floor: 0.38, belt: 1.08, front: 1.05, back: -1.45, dash: 1.12, seat: -0.05, rear: -1.0, top: 1.56, drive: 0.37 },
}

const GLASS: Style = { c: 0x080b0d, r: 0.04, a: 0.24 }
const TINT: Style = { c: 0x050607, r: 0.04, a: 0.3 }
const LENS: Style = { c: 0xdfe6ea, r: 0.03, a: 0.1 }
const DARKLAMP: Style = { c: 0x15171a, r: 0.35, m: 0.5 }
const MIRROR: Style = { c: 0xa4aeb6, r: 0.1, m: 1 }
const RED: Style = { c: 0x9c0a08, r: 0.1, l: LAMP.tail, g: 1 }
const STOP: Style = { c: 0xb50d09, r: 0.1, l: LAMP.stop, g: 1 }
const AMBER: Style = { c: 0xd8630f, r: 0.1, l: LAMP.turn, g: 0.6 }
const WHITE: Style = { c: 0xd9dcdc, r: 0.1, l: LAMP.back, g: 1 }
const BULB: Style = { c: 0xfff0d8, r: 0.2, l: LAMP.low, g: 1 }
const REFLECT: Style = { c: 0xd9dde0, r: 0.14, m: 1, l: LAMP.low, g: 0.12 }
const DAY: Style = { c: 0xf4f7ff, r: 0.2, l: LAMP.day, g: 1 }

function arches(w: Workshop, name: string, hubs: number[][], radius: number, lip = 0.022, style?: Style) {
  for (const [z, y, r = radius] of hubs) {
    const shape = [...spread(-0.35, Math.PI + 0.35, 28).map((a) => [z + Math.cos(a) * r, y + Math.sin(a) * r, 0]), [z - r * 0.93, -0.2, 0], [z + r * 0.93, -0.2, 0]]
    w.cut(name, 'side', shape, 'void', { step: 0.06, from: [...new Set(w.skins.get(name)!.tag)].filter((t) => t !== 'void'), radius: 0 })
    if (!w.fine) { w.block([0.3, r * 1.2, r * 1.8], [(w.skins.get(name)!.shell.at('side', z, y + r * 0.9)[0]) - 0.26, y + r * 0.35, z], RUBBER); continue }
    const wide = w.skins.get(name)!.shell.at('side', z, y + r + 0.03)[0]
    const arc = spread(0.06, Math.PI - 0.06, 18)
    const [p, n, tri] = [[] as number[], [] as number[], [] as number[]]
    arc.forEach((a, i) => {
      const [c, s] = [Math.cos(a), Math.sin(a)]
      for (const x of [wide - lip - 0.012, wide - 0.34]) { p.push(x, y + s * r, z + c * r); n.push(0, -s, -c) }
      p.push(wide - 0.34, y - 0.05, z)
      n.push(1, 0, 0)
      if (!i) return
      const b = i * 3
      tri.push(b - 3, b - 2, b, b, b - 2, b + 1, b - 2, b + 2, b + 1)
    })
    w.sheets.trim.add(p, n, tri, style ?? { c: 0x08080a, r: 0.95 })
  }
  w.emit(name, 'void', 'trim', RUBBER, { sink: lip + 0.02, along: [-1, 0, 0], wall: RUBBER, cap: false })
}

function glasshouse(w: Workshop, side: Line[], wind: Line, back: Line, { tint = [GLASS, TINT], frame = 0.018, radius = 0.03, surround = RUBBER, lining = { c: 0x5a5a5c, r: 1 } as Style } = {}) {
  const base = wind[0][1]
  if (w.fine) w.cut('cabin', 'front', [[-0.1, base], [wind[1][0] + 0.2, base], [wind[1][0] + 0.2, base - 0.4], [-0.1, base - 0.4]], 'cowl', { step: 0.12, radius: 0, limit: (_x, _y, z) => side[0][0][0] + 0.05 - z })
  const panes: [View, Line, Style][] = [...side.map((s, i) => ['side', s, i ? tint[1] : tint[0]] as [View, Line, Style]), ['front', wind, tint[0]], ['rear', back, tint[1]]]
  panes.forEach(([view, shape, style], i) => {
    const grow = view === 'side' ? frame : 0.024
    if (w.fine) w.cut('cabin', view as 'side', shape, 'frame', { grow, step: 0.07, radius: radius + grow, from: ['paint', 'cowl'] })
    w.cut('cabin', view as 'side', shape, `glass${i}`, { step: 0.07, radius, from: w.fine ? ['frame'] : ['paint'] })
    if (w.fine) w.emit('cabin', `glass${i}`, 'glass', style, { sink: view === 'side' ? 0.007 : 0.003, wall: surround })
    else w.emit('cabin', `glass${i}`, 'trim', { c: 0x0a0d10, r: 0.06, m: 0.4 })
  })
  w.emit('cabin', 'frame', 'trim', surround)
  if (w.fine) w.emit('cabin', 'cowl', 'trim', PLASTIC)
  if (w.fine) {
    w.skins.set('lining', new Skin(w.skins.get('cabin')!.shell, 2.2, true, true))
    for (const [view, shape] of panes) w.cut('lining', view as 'side', shape, 'hole', { grow: -0.01, radius, step: 0.08 })
    w.emit('lining', 'paint', 'trim', lining, { back: true, sink: 0.02 })
    w.emit('lining', 'hole', 'trim', RUBBER, { cap: false, sink: 0.02, wall: RUBBER })
    w.skins.delete('lining')
  }
  w.emit('cabin', 'paint', 'paint', { c: 0xffffff })
}

function saloon(w: Workshop, { half, floor, belt, front, back, dash, seat, drive = 0.36, rear = 0, top }: Cabin) {
  if (!w.fine) return
  if (!rear) half -= 0.014
  const [TUB, SOFT, HARD, WEAVE]: Style[] = [{ c: 0x242528, r: 0.95 }, { c: 0x2a2b2e, r: 0.85 }, { c: 0x1a1b1d, r: 0.6 }, { c: 0x3d4047, r: 0.95 }]
  const quad = (q: number[][], m: number[], style = TUB, twin = true) => w.sheets.trim.add(q.flat(), [m, m, m, m].flat(), [0, 1, 2, 0, 2, 3], style, twin)
  quad([[0, floor, front], [half, floor, front], [half, floor, back], [0, floor, back]], [0, 1, 0], { c: 0x17181a, r: 1 })
  quad([[half, floor, back], [half, floor, front], [half, belt, front], [half, belt, back]], [-1, 0, 0])
  quad([[0, floor, back], [half, floor, back], [half, belt, back], [0, belt, back]], [0, 0, 1])
  quad([[half, floor, front], [0, floor, front], [0, belt, front], [half, belt, front]], [0, 0, -1])
  w.emit('lower', 'cowl', 'trim', PLASTIC)
  w.emit('lower', 'ledge', 'trim', SOFT)
  w.emit('lower', 'well', 'trim', SOFT, { cap: false, sink: 0.24, along: [0, -1, 0], wall: TUB })
  const { shell } = w.skins.get('cabin')!
  if (rear) {
    const tail = w.skins.get('lower')!.shell.at('rear', half - 0.12, belt - 0.05)[2] + 0.12
    quad([[0, belt - 0.05, back], [half - 0.02, belt - 0.05, back], [half - 0.12, belt - 0.05, tail], [0, belt - 0.05, tail]], [0, 1, 0])
  }
  else {
    quad([[half - 0.002, belt, back], [half - 0.002, belt, front], [half + 0.045, belt, front], [half + 0.045, belt, back]], [0, 1, 0], SOFT)
    const roof = shell.at('top', 0, back)[1] - 0.03
    const edge = [belt - 0.12, 1.8, 2.2, 2.4, 2.52, 2.6, roof].map((y) => [shell.at('side', back, y)[0] - 0.012, y, back])
    edge.slice(1).forEach((b, i) => quad([[0, edge[i][1], back], edge[i], b, [0, b[1], back]], [0, 0, 1], { c: 0x4a4c50, r: 0.8 }))
  }

  w.lump([half * 2 - 0.04, 0.24, 0.42], [0, dash - 0.12, front - 0.2], SOFT, { power: 5, twin: false, detail: 1.1 })
  w.block([half * 2 - 0.16, 0.012, 0.01], [0, dash - 0.165, front - 0.41], SILVER, { twin: false })
  const set = (at: number[], lean: number) => {
    const place = new THREE.Matrix4().makeRotationX(lean).setPosition(at[0], at[1], at[2])
    const on = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(place).toArray()
    return {
      box: (size: number[], x: number, y: number, z: number, style: Style) => w.block(size, on(x, y, z), style, { turn: [lean, 0, 0], twin: false }),
      knob: (r: number, x: number, y: number, z: number, style: Style) => w.turned([[r, 0], [r * 0.85, 0.018], [0, 0.018]], on(x, y, z), style, { turn: [-lean, Math.PI, 0], twin: false, seg: 8 }),
      face: (name: string, wide: number, high: number, x: number, y: number, z: number) => w.decals.push({ name, w: wide, h: high, quad: place.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(x, y, z)) }),
    }
  }
  const binnacle = set([drive, dash + 0.035, front - 0.39], 0.25)
  binnacle.box([0.33, 0.125, 0.07], 0, 0, 0, HARD)
  binnacle.box([0.35, 0.014, 0.12], 0, 0.068, -0.03, SOFT)
  for (const s of [1, -1]) binnacle.box([0.014, 0.13, 0.1], s * 0.168, 0, -0.02, SOFT)
  binnacle.face('dials', 0.312, 0.104, 0, 0, -0.037)
  const stack = set([0, dash - 0.17, front - 0.395], 0.12)
  stack.box([0.24, 0.3, 0.07], 0, 0, 0, HARD)
  stack.face('radio', 0.2, 0.07, 0, 0.004, -0.0365)
  for (const x of [-0.07, 0, 0.07]) {
    stack.knob(0.024, x, -0.082, -0.035, { c: 0x3a3d40, r: 0.45 })
    stack.box([0.004, 0.02, 0.004], x, -0.073, -0.054, { c: 0xe8e8e8, r: 0.5 })
  }
  const vents = set([0, dash - 0.09, front - 0.408], 0.12)
  for (const x of [-half + 0.15, -0.056, 0.056, half - 0.12]) {
    vents.box([0.1, 0.06, 0.03], x, 0.003, x * x < 0.01 ? -0.025 : 0, { c: 0x050506, r: 0.9 })
    for (const y of [-0.016, 0.003, 0.022]) vents.box([0.092, 0.005, 0.012], x, y, x * x < 0.01 ? -0.041 : -0.016, { c: 0x4b4e52, r: 0.5 })
  }
  w.block([0.34, 0.11, 0.02], [-drive, dash - 0.235, front - 0.385], HARD, { twin: false, turn: [0.35, 0, 0] })
  w.block([0.07, 0.014, 0.014], [-drive, dash - 0.205, front - 0.39], SILVER, { twin: false, turn: [0.35, 0, 0] })

  const hub = new THREE.Matrix4().makeRotationX(0.42).setPosition(drive, dash - 0.02, front - 0.56)
  w.mesh(new THREE.TorusGeometry(0.18, 0.014, 5, 24).applyMatrix4(hub), { c: 0x101011, r: 0.5 }, false)
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) w.block([0.16, 0.034, 0.014], new THREE.Vector3(Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.006).applyMatrix4(hub).toArray(), HARD, { twin: false, turn: [0.42, 0, a] })
  w.lump([0.13, 0.1, 0.045], [drive, dash - 0.02, front - 0.56], HARD, { twin: false, turn: [0.42, 0, 0], detail: 0.7 })
  w.turned([[0.026, 0], [0.034, 0.2]], [drive, dash - 0.03, front - 0.55], HARD, { twin: false, turn: [0.42, 0, 0], seg: 8 })
  for (const s of [1, -1]) w.block([0.15, 0.012, 0.018], [drive + s * 0.11, dash - 0.02, front - 0.5], HARD, { twin: false, turn: [0.42, 0, s * 0.2] })
  for (const x of [-0.13, 0, 0.1]) w.block([0.055, 0.075, 0.014], [drive + x, floor + 0.13, front - 0.2], SILVER, { twin: false, turn: [-0.5, 0, 0] })

  w.block([0.2, 0.18, front - seat + 0.15], [0, floor + 0.09, (front + seat) / 2 - 0.1], SOFT, { twin: false })
  const stick = [0, floor + 0.17, front - 0.62]
  w.lump([0.12, 0.09, 0.13], [stick[0], stick[1] + 0.035, stick[2]], { c: 0x0d0d0e, r: 0.9 }, { twin: false, power: 2.4, taper: 0.7, detail: 0.6 })
  w.turned([[0.009, 0], [0.007, 0.21]], stick, SILVER, { twin: false, turn: [-Math.PI / 2 - 0.16, 0, 0], seg: 6 })
  w.lump([0.045, 0.06, 0.045], [0, stick[1] + 0.225, stick[2] - 0.036], { c: 0x0b0b0c, r: 0.35 }, { twin: false, power: 2.4, detail: 0.7 })
  w.block([0.032, 0.03, 0.24], [-0.02, floor + 0.235, seat + 0.1], { c: 0x0d0d0e, r: 0.6 }, { twin: false, turn: [-0.22, 0, 0] })

  for (const [z, long] of [[seat + 0.32, 0.74], ...(rear ? [[rear + 0.2, 0.5]] : [])]) {
    w.block([0.016, 0.17, long], [half - 0.008, belt - 0.15, z], WEAVE)
    w.lump([0.08, 0.06, long * 0.62], [half - 0.035, belt - 0.27, z - 0.04], SOFT, { power: 5, detail: 0.55 })
    w.block([0.02, 0.024, 0.11], [half - 0.022, belt - 0.1, z + long * 0.32], { c: 0x6a6d70, r: 0.45, m: 0.5 })
    w.block([0.045, 0.13, long * 0.8], [half - 0.02, floor + 0.12, z], HARD)
  }
  w.turned([[0.075, 0], [0.068, 0.012], [0, 0.004]], [half - 0.002, floor + 0.27, seat + 0.64], { c: 0x0b0b0c, r: 0.7 }, { turn: [0, -Math.PI / 2, 0], seg: 12 })

  for (const [z, wide] of [[seat, 0.48], ...(rear ? [[rear, 0.62]] : [])]) {
    const high = top - belt > 0.8 ? belt + 0.05 : belt
    w.lump([wide, 0.16, 0.5], [drive, floor + 0.2, z], CLOTH, { power: 4, detail: 0.7 })
    w.lump([wide, high - floor - 0.08, 0.13], [drive, (high + floor) / 2 + 0.12, z - 0.29], CLOTH, { power: 4, turn: [-0.2, 0, 0], detail: 0.75 })
    w.block([wide * 0.5, (high - floor) * 0.62, 0.012], [drive, (high + floor) / 2 + 0.12 + Math.sin(0.2) * 0.064, z - 0.29 + Math.cos(0.2) * 0.064], WEAVE, { turn: [-0.2, 0, 0] })
    w.lump([0.26, 0.17, 0.09], [drive, high + 0.15, z - 0.36], CLOTH, { power: 3.5, turn: [-0.15, 0, 0], detail: 0.8 })
  }
  const view = [0, top - 0.13, shell.at('front', 0, top - 0.13)[2] - 0.07]
  w.lump([0.24, 0.065, 0.03], view, RUBBER, { twin: false, power: 5, detail: 0.8 })
  w.block([0.215, 0.05, 0.004], [0, view[1], view[2] - 0.015], { c: 0x8f9aa3, r: 0.12, m: 1 }, { twin: false })
}

function tyre(w: Workshop, radius: number, wide: number, rim: number, x = 0) {
  const h = wide / 2
  const side = (s: number): Line => [[rim - 0.01, s * (h - 0.02)], [mix(rim, radius, 0.35), s * h * 1.02], [radius - 0.016, s * (h - 0.008)], [radius, s * (h - 0.034)]]
  const profile = [...side(-1), [radius - 0.007, -h * 0.3], [radius + 0.002, -h * 0.24], [radius + 0.002, h * 0.24], [radius - 0.007, h * 0.3], ...side(1).reverse()]
  w.turned(profile, [x, 0, 0], { c: 0x18181a, r: 0.92 }, { seg: 26, twin: false, turn: [0, Math.PI / 2, 0] })
}

function rim(w: Workshop, radius: number, wide: number, look: { kind: 'steel' | 'cover' | 'alloy' | 'dish' | 'hub'; spokes?: number; tone?: Style; dark?: Style; split?: number; twist?: number; bend?: number; root?: number; tip?: number; offset?: number }) {
  const turn = [0, Math.PI / 2, 0]
  const o = { twin: false, turn }
  const out = wide / 2 - 0.018 + (look.offset ?? 0)
  const tone = look.tone ?? SILVER
  const dark = look.dark ?? { c: 0x101113, r: 0.6, m: 0.3 }
  w.turned([[radius - 0.018, -wide * 0.3], [radius - 0.02, out - 0.03], [radius - 0.012, out - 0.004], [radius, out + 0.004], [radius + 0.008, out - 0.002]].reverse(), [0, 0, 0], tone, { ...o, seg: 24 })
  const radial = (from: number, to: number, a0: number, a1: number, w0: number, w1: number, x0: number, x1: number, thick: number, style: Style) => {
    const path = spread(0, 1, 2).map((t) => {
      const [r, a, x] = [mix(from, to, t), mix(a0, a1, t ** 1.4), mix(x0, x1, Math.sin(t * Math.PI / 2))]
      return { p: [x, Math.sin(a) * r, Math.cos(a) * r], n: [1, 0, 0], w: mix(w0, w1, t) }
    })
    const [p, n, tri] = [[] as number[], [] as number[], [] as number[]]
    path.forEach((at, i) => {
      const [a, b] = [path[Math.max(0, i - 1)].p, path[Math.min(2, i + 1)].p]
      const [ty, tz] = [b[1] - a[1], b[2] - a[2]]
      const len = Math.hypot(ty, tz)
      const [by, bz] = [-tz / len, ty / len]
      for (const [s, x, nb, nx] of [[-0.5, -thick, -1, 0], [-0.5, -0.004, -0.8, 0.6], [-0.36, 0, 0, 1], [0.36, 0, 0, 1], [0.5, -0.004, 0.8, 0.6], [0.5, -thick, 1, 0]]) {
        p.push(at.p[0] + x, at.p[1] + by * s * at.w, at.p[2] + bz * s * at.w)
        n.push(nx, by * nb, bz * nb)
      }
      if (i) for (let k = 0; k < 5; k++) { const c = (i - 1) * 6 + k; tri.push(c, c + 6, c + 1, c + 1, c + 6, c + 7) }
    })
    w.sheets.trim.add(p, n, tri, style, false)
  }
  const bolts = (r: number, x: number, count: number, size: number, style: Style) => { for (let i = 0; i < count; i++) w.turned([[size, x - 0.006], [size, x + 0.006], [0, x + 0.009]], [0, Math.sin((i / count) * TAU) * r, Math.cos((i / count) * TAU) * r], style, { ...o, seg: 6 }) }
  const n = look.spokes ?? 5
  if (look.kind === 'steel') {
    w.turned([[radius - 0.016, out - 0.05], [radius * 0.86, out - 0.045], [radius * 0.78, out - 0.02], [radius * 0.6, out - 0.012], [radius * 0.52, out - 0.03], [radius * 0.42, out - 0.034], [radius * 0.36, out - 0.012], [0, out - 0.01]], [0, 0, 0], tone, { ...o, seg: 24 })
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU
      radial(radius * 0.68, radius * 0.84, a, a, radius * 1.5 / n, radius * 1.9 / n, out - 0.012, out - 0.026, 0.004, { c: 0x050506, r: 1 })
    }
    bolts(radius * 0.47, out - 0.03, 4, 0.011, SILVER)
    w.turned([[radius * 0.2, out - 0.02], [radius * 0.2, out + 0.004], [radius * 0.15, out + 0.012], [0, out + 0.013]], [0, 0, 0], dark, { ...o, seg: 14 })
    return
  }
  if (look.kind === 'dish' || look.kind === 'hub') {
    const s = look.kind === 'hub' ? 1 : -1
    const deep = s > 0 ? out - 0.02 : -0.03
    w.turned([[radius - 0.016, deep - 0.03], [radius * 0.82, deep - 0.012], [radius * 0.66, deep + 0.012 * s], [radius * 0.5, deep + 0.02 * s], [radius * 0.46, deep + 0.015], [radius * 0.4, deep + 0.045], [radius * 0.24, deep + 0.05], [radius * 0.22, deep + 0.075], [0, deep + 0.08]], [0, 0, 0], tone, { ...o, seg: 24 })
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      radial(radius * 0.7, radius * 0.82, a, a, radius * 0.17, radius * 0.17, deep + 0.012 * s + 0.004, deep + 0.002, 0.004, { c: 0x050506, r: 1 })
    }
    bolts(radius * 0.43, deep + 0.03, 6, 0.013, { c: 0x6b6660, r: 0.6, m: 0.6 })
    return
  }
  if (look.kind === 'alloy') w.turned([[0, -0.02], [radius * 0.68, -0.02], [radius * 0.68, -0.035]], [0, 0, 0], { c: 0x6f6a64, r: 0.45, m: 0.9 }, { ...o, seg: 20 })
  w.turned([[0, look.kind === 'alloy' ? -0.045 : out - 0.045], [radius - 0.016, look.kind === 'alloy' ? -0.05 : out - 0.04]], [0, 0, 0], dark, { ...o, seg: 20 })
  const gap = TAU / n
  for (let i = 0; i < n; i++) {
    const a = i * gap
    const bend = look.bend ?? 0
    const [root, tip] = [(look.root ?? 0.5) * radius * 0.3, (look.tip ?? 0.5) * radius]
    if (look.split) for (const s of [-1, 1]) radial(radius * 0.18, radius * 0.985, a + s * 0.12 * gap, a + s * look.split * gap + bend, root, tip, out - 0.012, out - 0.006, 0.03, tone)
    else radial(radius * 0.18, radius * 0.985, a, a + bend, root, tip, out - 0.012, out - 0.006, 0.03, tone)
  }
  w.turned([[radius * 0.3, out - 0.035], [radius * 0.27, out - 0.008], [radius * 0.17, out - 0.006], [radius * 0.15, out - 0.001], [0, out]], [0, 0, 0], tone, { ...o, seg: 18 })
  if (look.kind === 'alloy') bolts(radius * 0.225, out - 0.008, 5, 0.009, { c: 0x2a2a2c, r: 0.5, m: 0.8 })
}

const builders: Partial<Record<CarKind, (w: Workshop) => void>> = {}

builders.nine = (w) => {
  w.shell('lower', {
    top: [[[2.1, 0.8], [1.86, 0.838], [1.41, 0.912], [0.93, 0.97], [0.8, 0.98], [0.62, 0.95], [0.4, 0.918], [-1.6, 0.918], [-2.0, 0.905]], 0.03],
    front: [[[0.3, 1.8], [0.35, 1.85], [0.37, 1.93], [0.45, 1.985], [0.5, 2.012], [0.626, 2.0], [0.632, 1.945], [0.65, 1.935], [0.766, 1.91], [0.81, 1.875], [0.9, 1.8]], 0.012],
    rear: [[[0.3, -1.8], [0.345, -1.9], [0.44, -1.965], [0.5, -1.98], [0.596, -1.975], [0.603, -1.925], [0.744, -1.915], [0.9, -1.9], [0.95, -1.89]], 0.012],
    plan: [[[2.0, 0.772], [1.6, 0.798], [1.0, 0.812], [-1.2, 0.812], [-1.7, 0.798], [-1.98, 0.78]], 0.2],
    side: [[[0.18, 0.09], [0.28, 0.035], [0.42, 0.008], [0.55, 0], [0.732, 0.01], [0.75, 0.02], [0.93, 0.072]], 0.02],
    crown: [[[2, 0.02], [1.8, 0.025], [0.9, 0.05], [0.4, 0.0], [-2, 0.0]], 0.2],
    bow: [0.07, 0.045, 2.6, 2.6], round: { front: 0.05, rear: 0.04, side: 0.03, nose: 0.015, tail: 0.015, floor: 0.03 },
    floor: [[[2, 0.335], [1.6, 0.3], [1.1, 0.235], [-1.1, 0.235], [-1.6, 0.3], [-2, 0.335]], 0.1],
    core: { x: 0.5, y: [0.42, 0.5, 0.56, 0.597, 0.604, 0.626, 0.634, 0.69, 0.732, 0.75], z: [-1.55, 1.5] },
    bulges: [
      { view: 'side', shape: [[1.52, 0.2], [2.3, 0.2], [2.3, 0.632], [1.52, 0.632]], depth: 0.014, soft: 0.006 },
      { view: 'side', shape: [[-1.55, 0.2], [-2.3, 0.2], [-2.3, 0.602], [-1.55, 0.602]], depth: 0.014, soft: 0.006 },
      { view: 'side', hub: [1.23, 0.285, 0.375], depth: 0.016, soft: 0.022 }, { view: 'side', hub: [-1.23, 0.285, 0.375], depth: 0.016, soft: 0.022 },
      { view: 'top', shape: [[-0.6, 1.7], [0.6, 1.7], [0.52, 0.95], [-0.52, 0.95]], depth: 0.008, soft: 0.02 },
      { view: 'rear', shape: [[-0.32, 0.615], [0.32, 0.615], [0.32, 0.74], [-0.32, 0.74]], depth: -0.014, soft: 0.011 },
    ],
  })
  w.shell('cabin', {
    top: [[[1.2, 0.77], [0.86, 0.985], [0.29, 1.382], [0, 1.4], [-0.72, 1.406], [-1.12, 1.375], [-1.2, 1.345], [-1.9, 0.92], [-2.1, 0.8]], 0.05],
    front: [[[0, 1.5], [2, 1.5]], 0.1], rear: [[[0, -1.875], [2, -1.875]], 0.1],
    plan: [[[0.95, 0.738], [0.3, 0.74], [-1, 0.738], [-1.9, 0.72]], 0.1],
    side: [[[0.8, 0.12], [0.9, 0.03], [0.925, 0], [1.15, 0.07], [1.36, 0.155], [1.45, 0.2]], 0.03],
    crown: [[[1, 0], [0.4, 0.01], [0, 0.03], [-1.1, 0.03], [-1.9, 0]], 0.2], sweep: [[[0.9, 0.07], [0.3, 0.05], [-0.1, 0], [-1, 0], [-1.25, -0.04], [-1.9, -0.05]], 0.1],
    bow: [0, 0, 2, 2], round: { front: 0.035, rear: 0.03, side: 0.04, nose: 0.02, tail: 0.02, floor: 0.01 },
    floor: [[[-2, 0.6], [2, 0.6]], 0.1], core: { x: 0.3, y: [0.87, 1.1], z: [-1.1, 0.2] },
  }, true)
  const inFront = (y: number, z: number) => Math.max(y - 0.629, 1.52 - z)
  w.slice('lower', (_, y, z) => inFront(y, z), 'bumper')
  w.slice('lower', (_, y, z) => Math.max(y - 0.6, z + 1.55), 'bumper')
  w.cut('lower', 'front', [[-0.1, 0.65], [0.355, 0.65], [0.3, 0.786], [-0.1, 0.786]], 'grille', { step: 0.02, radius: 0.012 })
  w.cut('lower', 'front', [[0.365, 0.648], [0.678, 0.648], [0.672, 0.772], [0.312, 0.784]], 'lamp', { step: 0.02, radius: 0.012 })
  w.slice('lower', (x, y, z) => Math.max(0.65 - y, y - 0.772, 0.684 - x, 1.775 - z), 'turn', ['paint'], 0.02)
  w.cut('lower', 'rear', [[0.4, 0.61], [0.655, 0.61], [0.655, 0.74], [0.4, 0.74]], 'red', { step: 0.02, radius: 0.008 })
  w.cut('lower', 'rear', [[0.43, 0.622], [0.565, 0.622], [0.565, 0.662], [0.43, 0.662]], 'white', { step: 0.02, radius: 0.004, from: ['red'] })
  w.slice('lower', (x, y, z) => Math.max(0.61 - y, y - 0.74, 0.662 - x, z + 1.8), 'amber', ['paint'], 0.02)
  arches(w, 'lower', [[1.23, 0.285], [-1.23, 0.285]], 0.345)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.rail('lower', 'side', [[0.845, 0.425], [-0.84, 0.425]], PLASTIC, { w: 0.036, h: 0.01, step: 0.3 })
  w.emit('lower', 'bumper', 'trim', { c: 0x1b1c1e, r: 0.7 })
  w.emit('lower', 'grille', 'trim', { c: 0x0a0a0b, r: 0.8 }, { sink: 0.03, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', { c: 0xb9bdc0, r: 0.25, m: 0.9, l: LAMP.low, g: 0.05 }, { sink: 0.05, along: [0, 0, -1], wall: SILVER })
  w.emit('lower', 'turn', 'trim', { ...AMBER, l: LAMP.day, g: 0.1 })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'white', 'trim', WHITE)
  w.emit('lower', 'amber', 'trim', AMBER)
  w.bowl([0.5, 0.712, 1.9], 0.058, REFLECT, BULB, { depth: 0.045 })
  for (const y of [0.678, 0.705, 0.732, 0.759]) w.rail('lower', 'front', [[-0.34 + (y - 0.65) * 0.35, y], [0.34 - (y - 0.65) * 0.35, y]], { c: 0x1a1b1d, r: 0.5 }, { w: 0.012, h: 0.012, lift: -0.02, twin: false, step: 0.1 })
  w.rail('lower', 'rear', [[0.72, 0.744], [0.4, 0.744], [0.4, 0.606]], RUBBER, { w: 0.008, h: 0.004 })
  w.rail('lower', 'top', [[0, 1.862], [0.6, 1.845], [0.694, 1.8], [0.7, 1.4], [0.69, 0.86]], GAP, { w: 0.007, h: 0.0025, radius: 0.03 })
  w.rail('lower', 'side', [[0.735, 0.915], [0.745, 0.7], [0.735, 0.285], [-0.205, 0.285], [-0.215, 0.6], [-0.2, 0.915]], GAP, { w: 0.007, h: 0.0025, radius: 0.04 })
  w.rail('lower', 'side', [[-0.205, 0.285], [-0.74, 0.285], [-0.86, 0.46], [-0.98, 0.68], [-1.03, 0.915]], GAP, { w: 0.007, h: 0.0025, radius: 0.05 })
  w.rail('lower', 'rear', [[0, 0.602], [0.665, 0.606], [0.7, 0.75], [0.69, 0.9]], GAP, { w: 0.007, h: 0.0025 })
  w.rail('lower', 'side', [[1.86, 0.74], [-1.9, 0.742]], { c: 0x0a0a0a, r: 0.9 }, { w: 0.003, h: 0.0012, step: 0.12 })
  w.rail('lower', 'wrap', [[-0.97, 0.56], [0.97, 0.56]], { c: 0x232427, r: 0.6 }, { w: 0.012, h: 0.006, twin: false })
  for (const z of [-0.08, -0.88]) w.lump([0.026, 0.034, 0.17], [w.skins.get('lower')!.shell.at('side', z, 0.835)[0] + 0.008, 0.835, z], PLASTIC, { power: 5, detail: 0.7 })
  glasshouse(w, [[[0.585, 0.94], [0.215, 1.285], [0.13, 1.318], [-0.13, 1.33], [-0.165, 0.94]], [[-0.24, 0.94], [-0.205, 1.33], [-0.8, 1.322], [-0.9, 1.25], [-0.985, 0.94]], [[-1.055, 0.955], [-0.955, 1.26], [-0.93, 1.312], [-1.12, 1.3], [-1.5, 1.0], [-1.45, 0.955]]],
    [[-0.1, 0.975], [0.615, 0.975], [0.49, 1.345], [-0.1, 1.365]], [[-0.1, 1.0], [0.565, 1.0], [0.49, 1.325], [-0.1, 1.335]])
  w.rail('cabin', 'side', [[0.56, 1.145], [0.25, 1.355], [-1.12, 1.355], [-1.42, 1.19]], { c: 0x0c0c0d, r: 0.7 }, { w: 0.012, h: 0.008, radius: 0.06 })
  w.rail('cabin', 'side', [[-0.2, 0.92], [-0.168, 1.34]], RUBBER, { w: 0.05, h: 0.004 })
  w.lump([0.2, 0.125, 0.085], [0.865, 0.985, 0.56], PLASTIC, { power: 4.5, turn: [0, 0.12, 0] })
  w.block([0.165, 0.095, 0.004], [0.866, 0.985, 0.516], MIRROR, { turn: [0, 0.12, 0] })
  w.lump([0.09, 0.07, 0.06], [0.765, 0.95, 0.57], PLASTIC, { detail: 0.6 })
  for (const [x, l] of [[0.52, 0.56], [-0.06, 0.54]]) {
    w.rail('cabin', 'front', [[x, 0.985], [x - l, 1.0]], RUBBER, { w: 0.012, h: 0.014, lift: 0.006, twin: false })
    w.rail('cabin', 'front', [[x, 0.972], [x - l * 0.45, 0.994]], RUBBER, { w: 0.014, h: 0.01, lift: 0.02, twin: false })
  }
  w.rail('cabin', 'rear', [[0.02, 0.985], [0.38, 1.07]], RUBBER, { w: 0.013, h: 0.014, lift: 0.014, twin: false })
  w.lump([1.3, 0.03, 0.07], [0, 0.925, -1.9], PLASTIC, { power: 5, twin: false })
  for (const z of [1.23, -1.23]) w.block([0.17, 0.2, 0.012], [0.715, 0.2, z - 0.36], RUBBER, { turn: [0.08, 0, 0] })
  if (w.fine) pipe(w, -0.42, 0.305, -1.82)
  saloon(w, CABINS.nine)
  w.badge('ladaold', 'front', 0, 0.718, 0.1, 0.052, 'lower', -0.004)
  w.badge('samara', 'rear', 0.5, 0.83, 0.17, 0.03)
  w.badge('ladatext', 'rear', -0.5, 0.83, 0.13, 0.03)
  w.badge('plate', 'front', 0, 0.535, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.676, 0.52, 0.112, 'lower', 0.01)
}

const SEAM = { w: 0.007, h: 0.0025, radius: 0.04 }

function mirror(w: Workshop, [x, y, z]: number[], [a, b, c]: number[], shell: Paint, foot: number[], blink = false) {
  w.lump([a, b, c], [x, y, z], { c: shell === 'paint' ? 0xffffff : 0x17181a, r: 0.55 }, { power: 3.2, turn: [0, 0.16, 0], to: shell, detail: 1.1 })
  w.lump([a * 0.96, b * 0.92, 0.02], [x - 0.006, y, z - c * 0.42], PLASTIC, { power: 5, turn: [0, 0.12, 0] })
  w.block([a * 0.84, b * 0.76, 0.004], [x - 0.007, y, z - c * 0.42 - 0.011], MIRROR, { turn: [0, 0.12, 0] })
  w.lump([x - foot[0] + 0.04, 0.045, 0.09], [(x + foot[0]) / 2 - a * 0.2, foot[1], foot[2]], PLASTIC, { power: 3, detail: 0.7, turn: [0, 0, 0.2] })
  if (blink) w.block([a * 0.55, 0.012, 0.006], [x + a * 0.15, y - b * 0.08, z + c * 0.47], { ...AMBER, g: 0.3 }, { turn: [0, 0.35, 0] })
}

function handle(w: Workshop, z: number, y: number, to: Paint = 'paint') {
  const x = w.skins.get('lower')!.shell.at('side', z, y)[0]
  w.lump([0.012, 0.075, 0.12], [x, y - 0.004, z], { c: 0x0b0b0c, r: 0.8 }, { power: 2.4, detail: 0.7 })
  w.lump([0.026, 0.03, 0.2], [x + 0.022, y + 0.004, z], { c: to === 'paint' ? 0xffffff : 0x17181a, r: 0.55 }, { power: 3.5, to, detail: 0.8 })
}

function wipers(w: Workshop, y: number, [a, b]: number[][], lift = 0.05) {
  for (const [x, l] of [a, b]) {
    w.rail('cabin', 'front', [[x, y + 0.012], [x - l * 0.5, y + 0.012 + lift * 0.35], [x - l, y + lift * 0.6]], RUBBER, { w: 0.013, h: 0.016, lift: 0.006, twin: false })
    w.rail('cabin', 'front', [[x + 0.05, y - 0.02], [x - l * 0.45, y + 0.012 + lift * 0.3]], RUBBER, { w: 0.016, h: 0.012, lift: 0.02, twin: false })
  }
}

function flaps(w: Workshop, x: number, hubs: number[][], wide = 0.18, tall = 0.2) {
  if (w.fine) for (const [z, r] of hubs) w.block([wide, tall, 0.012], [x, 0.11 + tall / 2, z - r], RUBBER, { turn: [0.08, 0, 0] })
}

function pipe(w: Workshop, x: number, y: number, z: number, r = 0.022) {
  if (!w.fine) return
  z += 0.07
  w.turned([[r * 0.8, -0.5], [r, -0.5], [r, 0.18], [r * 0.8, 0.18]].reverse(), [x, y, z], { c: 0x6a625a, r: 0.6, m: 0.7 }, { twin: false, seg: 12, turn: [0, Math.PI, 0] })
  w.turned([[r * 0.8, 0.0], [0, 0.0]], [x, y, z - 0.14], { c: 0x020202, r: 1 }, { twin: false, seg: 12, turn: [0, Math.PI, 0] })
}

const HUGE = 9
const OPEN: Pick<Form, 'front' | 'rear' | 'floor' | 'bow'> = { front: [[[0, HUGE], [3, HUGE]], 0.1], rear: [[[0, -HUGE], [3, -HUGE]], 0.1], floor: [[[-3, 0.5], [3, 0.5]], 0.1], bow: [0, 0, 2, 2] }

builders.sedan = (w) => {
  const hubs = [[1.238, 0.295], [-1.238, 0.295]]
  w.shell('lower', {
    top: [[[2.2, 0.7], [2.03, 0.775], [1.98, 0.8], [1.75, 0.895], [1.4, 0.98], [1.05, 1.03], [0.9, 1.02], [0.6, 0.985], [-0.3, 0.985], [-1.1, 1.03], [-1.4, 1.085], [-1.6, 1.105], [-1.9, 1.105], [-2.0, 1.095], [-2.2, 1.06]], 0.06],
    front: [[[0.2, 1.86], [0.29, 1.96], [0.36, 2.04], [0.42, 2.062], [0.5, 2.064], [0.6, 2.05], [0.7, 2.03], [0.77, 2.0], [0.9, 1.9]], 0.03],
    rear: [[[0.24, -1.85], [0.3, -1.96], [0.42, -2.055], [0.6, -2.07], [0.68, -2.05], [0.71, -2.02], [0.8, -2.0], [1.0, -1.975], [1.09, -1.985], [1.15, -1.98]], 0.03],
    plan: [[[2.1, 0.79], [1.7, 0.835], [1.2, 0.848], [0.4, 0.845], [-1.2, 0.85], [-1.7, 0.842], [-2.05, 0.8]], 0.25],
    side: [[[0.16, 0.12], [0.24, 0.045], [0.33, 0.012], [0.47, 0], [0.6, 0.004], [0.74, 0.02], [0.82, 0.026], [0.93, 0.055], [1.03, 0.1]], 0.04],
    lift: [[[1.6, -0.03], [0.6, 0], [-1.0, 0.045], [-2, 0.07]], 0.3],
    crown: [[[2, 0.03], [1.7, 0.07], [1.0, 0.075], [0.6, 0.02], [0, 0], [-1.1, 0], [-1.6, 0.035], [-2, 0.045]], 0.2],
    bow: [0.3, 0.22, 3.2, 4.5], round: { front: 0.06, rear: 0.06, side: 0.05, nose: 0.03, tail: 0.03, floor: 0.04 },
    floor: [[[2.05, 0.27], [1.6, 0.24], [1, 0.225], [-1, 0.225], [-1.6, 0.26], [-2.05, 0.33]], 0.15],
    core: { x: 0.45, y: [0.42, 0.5, 0.59, 0.67, 0.7], z: [-1.6, 1.52] },
    bulges: [
      { view: 'side', hub: [1.238, 0.295, 0.385], depth: 0.02, soft: 0.05 }, { view: 'side', hub: [-1.238, 0.295, 0.385], depth: 0.022, soft: 0.05 },
      { view: 'side', shape: [[0.72, 0.555], [-0.83, 0.575], [-0.86, 0.6], [-0.83, 0.622], [0.72, 0.602]], depth: 0.006, soft: 0.006 },
      { view: 'top', shape: [[-0.5, 1.95], [0.5, 1.95], [0.6, 1.05], [-0.6, 1.05]], depth: 0.012, soft: 0.03 },
      { view: 'rear', shape: [[-0.42, 0.78], [0.42, 0.78], [0.38, 0.965], [-0.38, 0.965]], depth: -0.022, soft: 0.01 },
      { view: 'rear', shape: [[-0.9, 0.3], [0.9, 0.3], [0.9, 0.69], [-0.9, 0.69]], depth: 0.012, soft: 0.01 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[1.35, 0.85], [1.03, 1.04], [0.3, 1.415], [0.12, 1.465], [-0.2, 1.494], [-0.55, 1.5], [-0.88, 1.472], [-1.06, 1.42], [-1.52, 1.11], [-1.9, 0.88]], 0.09],
    plan: [[[1.1, 0.75], [0.5, 0.768], [-0.6, 0.768], [-1.2, 0.735], [-1.6, 0.68]], 0.2],
    side: [[[0.85, 0.12], [0.955, 0.03], [0.985, 0], [1.18, 0.075], [1.4, 0.185], [1.5, 0.26]], 0.03],
    crown: [[[1, 0], [0.4, 0.015], [0, 0.045], [-0.9, 0.045], [-1.5, 0]], 0.2],
    sweep: [[[1.1, 0.3], [0.3, 0.14], [0, 0.02], [-0.7, 0], [-1.0, -0.12], [-1.5, -0.17]], 0.15],
    round: { front: 0.04, rear: 0.04, side: 0.05, nose: 0.02, tail: 0.02, floor: 0.01 },
    core: { x: 0.28, y: [0.93, 1.12], z: [-0.8, 0] },
  }, true)
  w.cut('lower', 'front', [[-0.1, 0.765], [0.35, 0.765], [0.44, 0.745], [0.36, 0.655], [0.32, 0.625], [-0.1, 0.612]], 'grille', { step: 0.02, radius: 0.012 })
  w.cut('lower', 'front', [[0.375, 0.652], [0.46, 0.628], [0.64, 0.652], [0.79, 0.715], [0.845, 0.83], [0.78, 0.862], [0.66, 0.84], [0.48, 0.752]], 'lamp', { step: 0.02, radius: 0.025, limit: (_, y, z) => 1.56 - z + (0.86 - y) * 0.6 })
  w.cut('lower', 'front', [[-0.1, 0.6], [0.315, 0.6], [0.41, 0.482], [0.76, 0.492], [0.775, 0.42], [0.66, 0.362], [0.45, 0.335], [-0.1, 0.328]], 'mouth', { step: 0.025, radius: 0.02 })
  w.cut('lower', 'rear', [[0.485, 0.965], [0.66, 1.0], [0.88, 1.01], [0.88, 0.7], [0.74, 0.715], [0.545, 0.735]], 'red', { step: 0.02, radius: 0.025, limit: (_, y, z) => z + 1.74 - (0.98 - y) * 0.35 })
  w.cut('lower', 'rear', [[0.53, 0.795], [0.68, 0.8], [0.7, 0.862], [0.515, 0.885]], 'white', { step: 0.015, radius: 0.012, from: ['red'] })
  w.cut('lower', 'rear', [[0.515, 0.9], [0.7, 0.875], [0.76, 0.93], [0.76, 0.985], [0.5, 0.95]], 'stop', { step: 0.015, radius: 0.012, from: ['red'] })
  w.slice('lower', (x, y, z) => Math.max(y - 0.385 - x * 0.03, z + 1.8, 0.335 - y), 'under')
  arches(w, 'lower', hubs, 0.358)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'under', 'trim', PLASTIC)
  w.emit('lower', 'grille', 'trim', { c: 0x070708, r: 0.9 }, { sink: 0.045, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'mouth', 'trim', { c: 0x0b0b0c, r: 0.85 }, { sink: 0.03, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', DARKLAMP, { sink: 0.06, along: [0, 0, -1], wall: DARKLAMP })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'stop', 'trim', STOP)
  w.emit('lower', 'white', 'trim', WHITE)
  w.bowl([0.62, 0.752, 1.9], 0.07, REFLECT, BULB, { turn: [0, 0.12, 0] })
  w.bowl([0.475, 0.7, 1.965], 0.045, REFLECT, { ...DAY, g: 0.5 }, { turn: [0, 0.08, 0] })
  w.bowl([0.735, 0.782, 1.8], 0.042, { ...REFLECT, c: 0xe0b080, l: 0 }, { ...AMBER, g: 0.2 }, { turn: [0, 0.4, 0] })
  w.rail('lower', 'front', [[0.47, 0.645], [0.64, 0.668], [0.76, 0.72]], DAY, { w: 0.012, h: 0.006, lift: -0.02, step: 0.03 })
  for (const [y, x] of [[0.735, 0.4], [0.692, 0.375], [0.65, 0.335]]) w.rail('lower', 'front', [[-x, y + 0.012], [0, y - 0.004], [x, y + 0.012]], { c: 0x202124, r: 0.45 }, { w: 0.024, h: 0.026, lift: -0.028, twin: false, radius: 0.2 })
  for (const y of [0.37, 0.4, 0.43]) w.rail('lower', 'front', [[-0.42, y], [0.42, y]], { c: 0x1a1b1d, r: 0.6 }, { w: 0.01, h: 0.016, lift: -0.026, twin: false })
  w.rail('lower', 'front', [[0.335, 0.62], [0.325, 0.578], [0.42, 0.492], [0.7, 0.498]], CHROME, { w: 0.02, h: 0.01, step: 0.025, radius: 0.05 })
  w.rail('lower', 'front', [[0.45, 0.46], [0.72, 0.468]], PLASTIC, { w: 0.02, h: 0.02, lift: -0.02 })
  w.bowl([0.66, 0.428, 1.905], 0.036, { ...MIRROR, l: 0 }, { ...DAY, l: 0 }, { turn: [0, 0.2, 0] })
  w.rail('lower', 'top', [[0, 2.01], [0.36, 1.975], [0.62, 1.84], [0.735, 1.62], [0.755, 1.35], [0.72, 1.0]], GAP, SEAM)
  w.rail('lower', 'side', [[0.71, 0.97], [0.845, 0.75], [0.84, 0.55], [0.8, 0.3], [-0.19, 0.285], [-0.2, 0.6], [-0.185, 1.0]], GAP, SEAM)
  w.rail('lower', 'side', [[-0.19, 0.285], [-0.72, 0.3], [-0.84, 0.42], [-0.95, 0.63], [-1.14, 0.83], [-1.165, 0.95], [-1.13, 1.04]], GAP, { ...SEAM, radius: 0.09 })
  w.rail('lower', 'side', [[-1.55, 0.66], [-2.0, 0.695]], GAP, SEAM)
  w.rail('lower', 'rear', [[0, 0.692], [0.5, 0.7], [0.533, 0.735], [0.474, 0.965], [0.6, 1.02], [0.64, 1.06]], GAP, SEAM)
  w.rail('lower', 'top', [[0.645, -1.85], [0.68, -1.75], [0.66, -1.5]], GAP, SEAM)
  w.rail('lower', 'rear', [[-0.4, 0.985], [0.4, 0.985]], { c: 0xffffff }, { w: 0.03, h: 0.018, to: 'paint', twin: false })
  handle(w, -0.06, 0.835)
  handle(w, -0.985, 0.87)
  glasshouse(w, [
    [[0.63, 0.99], [0.42, 1.16], [0.21, 1.3], [0.03, 1.375], [-0.225, 1.4], [-0.15, 1.0]],
    [[-0.28, 1.005], [-0.315, 1.4], [-0.62, 1.396], [-0.9, 1.362], [-0.945, 1.34], [-1.085, 1.032]],
    [[-1.135, 1.045], [-1.02, 1.29], [-1.12, 1.225], [-1.31, 1.08]]],
    [[-0.1, 1.045], [0.59, 1.045], [0.665, 1.075], [0.525, 1.39], [0.49, 1.42], [-0.1, 1.44]], [[-0.1, 1.15], [0.575, 1.15], [0.495, 1.385], [-0.1, 1.42]], { radius: 0.03 })
  w.rail('cabin', 'side', [[-0.215, 1.0], [-0.27, 1.41]], RUBBER, { w: 0.075, h: 0.003 })
  w.rail('cabin', 'side', [[-1.11, 1.02], [-0.965, 1.36]], RUBBER, { w: 0.035, h: 0.003 })
  w.rail('cabin', 'top', [[0.52, 0.1], [0.53, -0.4], [0.515, -0.95]], { c: 0x101011, r: 0.8 }, { w: 0.014, h: 0.003 })
  mirror(w, [0.93, 1.05, 0.66], [0.23, 0.15, 0.13], 'paint', [0.76, 1.0, 0.68], true)
  wipers(w, 1.065, [[0.56, 0.6], [-0.05, 0.55]])
  w.sweep([[0, 1.485, -0.02], [0, 1.545, -0.1], [0, 1.62, -0.2]].map((p) => ({ p, n: [1, 0, 0] })), RUBBER, 0.01, 0.01, 0, false)
  flaps(w, 0.72, [[1.238, 0.37], [-1.238, 0.37]])
  pipe(w, -0.45, 0.325, -1.9)
  saloon(w, CABINS.sedan)
  w.badge('ladanew', 'front', 0, 0.695, 0.2, 0.11, 'lower', 0.004)
  w.badge('ladawide', 'rear', 0, 1.012, 0.56, 0.036, 'lower', 0.004)
  w.badge('granta', 'rear', 0.43, 0.755, 0.15, 0.03)
  w.badge('plate', 'front', 0, 0.515, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.865, 0.52, 0.112, 'lower', 0.01)
}

builders.suv = (w) => {
  const hubs = [[1.1, 0.345], [-1.1, 0.345]]
  w.shell('lower', {
    top: [[[1.75, 0.95], [1.65, 0.985], [1.56, 1.035], [1.05, 1.085], [0.63, 1.105], [0.5, 1.1], [0.36, 1.06], [-1.5, 1.06], [-1.75, 1.05], [-1.95, 1.03]], 0.04],
    front: [[[0.4, 1.5], [0.5, 1.6], [0.6, 1.655], [0.862, 1.66], [0.868, 1.672], [0.975, 1.668], [1.0, 1.64], [1.06, 1.55]], 0.01],
    rear: [[[0.4, -1.72], [0.5, -1.82], [0.62, -1.845], [0.82, -1.872], [0.9, -1.872], [1.06, -1.8], [1.2, -1.74]], 0.03],
    plan: [[[1.7, 0.765], [1.4, 0.785], [0.8, 0.795], [-1.2, 0.795], [-1.6, 0.785], [-1.9, 0.765]], 0.2],
    side: [[[0.36, 0.075], [0.45, 0.028], [0.58, 0.004], [0.7, 0], [0.86, 0.01], [0.88, 0.016], [0.895, 0.03], [1.02, 0.05], [1.1, 0.07]], 0.018],
    crown: [[[1.7, 0.01], [1.5, 0.02], [0.7, 0.04], [0.4, 0], [-2, 0]], 0.2],
    bow: [0.035, 0.05, 3, 3], round: { front: 0.035, rear: 0.045, side: 0.035, nose: 0.015, tail: 0.03, floor: 0.03 },
    floor: [[[1.7, 0.47], [1.4, 0.42], [1, 0.37], [-1, 0.37], [-1.4, 0.42], [-1.9, 0.5]], 0.1],
    core: { x: 0.46, y: [0.56, 0.62, 0.7, 0.8, 0.862, 0.868, 0.885, 0.895], z: [-1.42, 1.25] },
    bulges: [
      { view: 'side', hub: [1.1, 0.36, 0.445], depth: 0.032, soft: 0.02 }, { view: 'side', hub: [-1.1, 0.36, 0.455], depth: 0.032, soft: 0.02 },
      { view: 'top', shape: [[-0.42, 1.5], [0.42, 1.5], [0.5, 0.75], [-0.5, 0.75]], depth: 0.012, soft: 0.014 },
      { view: 'rear', shape: [[-0.33, 0.63], [0.33, 0.63], [0.33, 0.815], [-0.33, 0.815]], depth: -0.02, soft: 0.008 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[0.75, 0.93], [0.54, 1.135], [0.15, 1.555], [0.03, 1.598], [-0.4, 1.612], [-1, 1.6], [-1.37, 1.562], [-1.7, 1.51]], 0.07],
    rear: [[[0.9, -1.875], [1.4, -1.6], [1.5, -1.545], [1.7, -1.44]], 0.05],
    plan: [[[0.7, 0.722], [0.1, 0.735], [-1.2, 0.735], [-1.75, 0.712]], 0.1],
    side: [[[0.95, 0.12], [1.045, 0.03], [1.07, 0], [1.3, 0.062], [1.5, 0.125], [1.62, 0.18]], 0.025],
    crown: [[[0.7, 0], [0.1, 0.02], [-1.4, 0.03]], 0.2], sweep: [[[0.6, 0.1], [0.1, 0.06], [-0.2, 0], [-1.6, 0]], 0.1],
    bow: [0, 0.06, 2, 2.4], round: { front: 0.045, rear: 0.045, side: 0.055, nose: 0.02, tail: 0.05, floor: 0.01 },
    core: { x: 0.3, y: [1.015, 1.12, 1.25], z: [-1.2, -0.05] },
  }, true)
  w.cut('lower', 'front', [[-0.1, 0.605], [0.715, 0.605], [0.72, 0.85], [-0.1, 0.85]], 'panel', { step: 0.03, radius: 0.03 })
  w.cut('lower', 'front', [[-0.1, 0.635], [0.45, 0.635], [0.44, 0.825], [-0.1, 0.825]], 'grille', { step: 0.02, radius: 0.02, from: ['panel'] })
  w.cut('lower', 'front', spread(0, TAU, 20).slice(1).map((a) => [0.59 + Math.cos(a) * 0.098, 0.73 + Math.sin(a) * 0.098, 0]), 'lamp', { step: 0.02, from: ['panel'] })
  w.cut('lower', 'front', [[0.47, 0.882], [0.71, 0.882], [0.71, 0.962], [0.47, 0.962]], 'day', { step: 0.02, radius: 0.012 })
  w.cut('lower', 'rear', [[0.58, 0.6], [0.722, 0.6], [0.722, 0.935], [0.6, 0.935]], 'red', { step: 0.02, radius: 0.02 })
  w.slice('lower', (x, y) => Math.max(0.655 - x, y - 0.8, 0.695 - y), 'amber', ['red'], 0.03)
  w.slice('lower', (x, y) => Math.max(0.65 - x, y - 0.69), 'white', ['red'], 0.03)
  w.slice('lower', (x, y) => Math.max(0.78 - y, x - 9), 'stop', ['red'], 0.03)
  w.slice('lower', (_, y, z) => Math.max(y - 0.46, Math.abs(z) - 0.8), 'sill', ['paint'], 0.05)
  arches(w, 'lower', [[1.1, 0.36, 0.408], [-1.1, 0.36, 0.418]], 0.41, 0.03)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'sill', 'trim', { c: 0x141416, r: 0.85 })
  w.emit('lower', 'panel', 'trim', { c: 0x141517, r: 0.55 })
  w.emit('lower', 'grille', 'trim', { c: 0x060607, r: 0.9 }, { sink: 0.04, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', SILVER, { sink: 0.012, along: [0, 0, -1], wall: CHROME, cap: false })
  w.emit('lower', 'day', 'trim', { c: 0xc9cccd, r: 0.12, m: 0.4, l: LAMP.day, g: 0.35 })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'stop', 'trim', STOP)
  w.emit('lower', 'amber', 'trim', AMBER)
  w.emit('lower', 'white', 'trim', WHITE)
  w.bowl([0.59, 0.73, 1.644], 0.096, REFLECT, BULB, { depth: 0.06, seg: 22 })
  for (const y of spread(0.655, 0.805, 5)) w.rail('lower', 'front', [[-0.44, y], [0.44, y]], { c: 0x1c1d1f, r: 0.5 }, { w: 0.016, h: 0.014, lift: -0.016, twin: false, step: 0.3 })
  w.rail('lower', 'front', [[0.592, 0.882], [0.592, 0.962]], RUBBER, { w: 0.01, h: 0.003 })
  w.rail('lower', 'front', [[0.47, 0.882], [0.71, 0.882], [0.71, 0.962], [0.47, 0.962]], RUBBER, { w: 0.01, h: 0.004, closed: true, radius: 0.012 })
  w.rail('lower', 'rear', [[0.578, 0.6], [0.728, 0.6], [0.728, 0.94], [0.597, 0.94]], RUBBER, { w: 0.012, h: 0.005, closed: true, radius: 0.02 })
  const bar = (z0: number, y: number, s: number) => {
    const line = [[0, z0, 0, 1], [0.35, z0 - 0.004, 0.02, 1], [0.6, z0 - 0.018, 0.1, 1]]
    w.sweep(line.map(([x, z, nx]) => ({ p: [x, y, z * s], n: [nx, 0, s] })), s > 0 ? { c: 0x8f9499, r: 0.35, m: 0.7 } : { c: 0x1a1b1d, r: 0.6 }, 0.105, 0.035, 0, true, 'trim', undefined, false, 1)
    w.sweep([[0.56, z0 - 0.012, 0.1, 1], [0.7, z0 - 0.035, 0.3, 1], [0.78, z0 - 0.075, 0.8, 0.7], [0.812, z0 - 0.16, 1, 0.1], [0.818, z0 - 0.33, 1, 0]].map(([x, z, nx, nz]) => { const l = Math.hypot(nx, nz); return { p: [x, y, z * s], n: [nx / l, 0, (nz / l) * s] } }), PLASTIC, 0.125, 0.042, 0, true, 'trim', undefined, false, 0.85)
    w.block([1.2, 0.06, 0.12], [0, y, (z0 - 0.07) * s], { c: 0x0d0d0e, r: 0.9 }, { twin: false })
  }
  bar(1.755, 0.555, 1)
  bar(1.945, 0.565, -1)
  w.rail('lower', 'top', [[0, 1.6], [0.7, 1.585], [0.72, 1.3], [0.7, 0.6]], GAP, SEAM)
  w.rail('lower', 'side', [[0.5, 1.06], [0.465, 0.9], [0.455, 0.42], [-0.53, 0.42], [-0.545, 0.75], [-0.54, 1.06]], GAP, { ...SEAM, radius: 0.07 })
  w.rail('lower', 'side', [[1.64, 0.888], [-1.84, 0.888]], { c: 0x0a0a0a, r: 0.9 }, { w: 0.004, h: 0.002, step: 0.15 })
  w.rail('lower', 'rear', [[0, 0.612], [0.55, 0.614], [0.575, 0.75], [0.562, 1.05]], GAP, SEAM)
  w.block([0.012, 0.035, 0.085], [w.skins.get('lower')!.shell.at('side', 1.47, 0.85)[0], 0.85, 1.47], { ...AMBER, l: 0 })
  w.lump([0.7, 0.045, 0.05], [0, 0.85, -1.885], PLASTIC, { power: 5, twin: false })
  const hx = w.skins.get('lower')!.shell.at('side', -0.42, 0.955)[0]
  w.lump([0.02, 0.05, 0.15], [hx, 0.955, -0.42], PLASTIC, { power: 5, detail: 0.7 })
  w.lump([0.022, 0.022, 0.11], [hx + 0.014, 0.963, -0.42], SILVER, { power: 4, detail: 0.6 })
  glasshouse(w, [[[0.345, 1.1], [0.13, 1.42], [0.06, 1.485], [-0.43, 1.495], [-0.465, 1.085]], [[-0.585, 1.085], [-0.565, 1.475], [-1.27, 1.468], [-1.33, 1.42], [-1.41, 1.11], [-1.38, 1.085]]],
    [[-0.1, 1.15], [0.585, 1.15], [0.635, 1.175], [0.545, 1.5], [0.52, 1.52], [-0.1, 1.535]], [[-0.1, 1.1], [0.55, 1.1], [0.49, 1.465], [-0.1, 1.475]], { radius: 0.045, frame: 0.016 })
  w.rail('cabin', 'side', [[0.52, 1.06], [0.13, 1.525], [-0.52, 1.535], [-0.545, 1.06]], GAP, { ...SEAM, radius: 0.05 })
  w.rail('cabin', 'side', [[0.5, 1.09], [0.07, 1.525], [-0.1, 1.55], [-1.4, 1.54]], { c: 0x1a1b1c, r: 0.6 }, { w: 0.014, h: 0.012, radius: 0.09 })
  w.rail('cabin', 'rear', [[0.575, 1.07], [0.52, 1.5], [0, 1.52]], GAP, SEAM)
  w.rail('cabin', 'side', [[0.17, 1.09], [0.17, 1.39]], RUBBER, { w: 0.014, h: 0.004 })
  for (let i = 0; i < 4; i++) w.rail('cabin', 'side', [[-1.5 + i * 0.013, 1.21 + i * 0.05], [-1.445 + i * 0.013, 1.2 + i * 0.05]].map(([z, y]) => [z + 0.012, y]), RUBBER, { w: 0.034, h: 0.008 })
  mirror(w, [0.93, 1.17, 0.33], [0.24, 0.17, 0.12], 'trim', [0.74, 1.1, 0.34])
  wipers(w, 1.17, [[0.5, 0.45], [-0.05, 0.45]], 0.04)
  w.rail('cabin', 'rear', [[-0.02, 1.085], [0.3, 1.24]], RUBBER, { w: 0.014, h: 0.014, lift: 0.014, twin: false })
  flaps(w, 0.7, [[1.1, 0.43], [-1.1, 0.43]], 0.2, 0.27)
  pipe(w, 0.45, 0.4, -1.8, 0.024)
  w.lump([0.9, 0.22, 0.5], [0, 0.4, 1.15], RUBBER, { power: 5, twin: false })
  w.lump([1.3, 0.08, 0.08], [0, 0.345, -1.1], RUBBER, { twin: false, power: 5 })
  saloon(w, CABINS.suv)
  w.badge('ladanew', 'front', 0, 0.73, 0.18, 0.1, 'lower', 0.012)
  w.badge('ladawide', 'rear', 0, 0.99, 0.42, 0.032, 'lower', 0.005)
  w.badge('niva', 'rear', 0.44, 0.83, 0.12, 0.04, 'lower', 0.004)
  w.badge('plate', 'front', 0, 0.555, 0.52, 0.112, 'lower', 0.15)
  w.badge('plate', 'rear', 0, 0.735, 0.52, 0.112, 'lower', 0.012)
}

const GREY: Style = { c: 0x3a3c40, r: 0.6 }

builders.gazelle = (w) => {
  const hubs = [[1.572, 0.35], [-1.572, 0.35]]
  w.shell('lower', {
    top: [[[2.7, 0.8], [2.5, 0.98], [2.34, 1.17], [2.2, 1.315], [1.8, 1.44], [1.62, 1.46], [1.3, 1.31], [-3.1, 1.31]], 0.07],
    front: [[[0.28, 2.38], [0.34, 2.47], [0.42, 2.535], [0.6, 2.555], [0.74, 2.55], [0.9, 2.52], [1.05, 2.44], [1.2, 2.33], [1.4, 2.12]], 0.05],
    rear: [[[0.34, -2.9], [0.37, -2.98], [0.56, -2.985], [0.572, -2.925], [1.31, -2.89], [1.5, -2.88]], 0.012],
    plan: [[[2.6, 0.93], [2.2, 0.99], [1.7, 1.02], [1, 1.03], [-2.9, 1.03]], 0.3],
    side: [[[0.28, 0.07], [0.36, 0.025], [0.5, 0.004], [0.75, 0], [0.92, 0.006], [0.95, 0.016], [1.31, 0.03], [1.45, 0.05]], 0.03],
    crown: [[[2.5, 0.04], [2.2, 0.09], [1.7, 0.1], [1.3, 0.0], [-3, 0]], 0.2],
    bow: [0.42, 0.03, 2.7, 4], round: { front: 0.06, rear: 0.03, side: 0.015, nose: 0.04, tail: 0.01, floor: 0.03 },
    floor: [[[2.5, 0.3], [2, 0.3], [1.5, 0.34], [-2.2, 0.36], [-2.9, 0.38]], 0.1],
    core: { x: 0.6, y: [0.5, 0.572, 0.65, 0.78, 0.92, 0.95, 1.05, 1.18], z: [-2.55, 1.75] },
    bulges: [
      { view: 'side', hub: [1.572, 0.35, 0.475], depth: 0.016, soft: 0.03 }, { view: 'side', hub: [-1.572, 0.35, 0.56], depth: 0.03, soft: 0.02 },
      { view: 'front', shape: [[-0.42, 1.2], [0.42, 1.2], [0.4, 0.5], [-0.4, 0.5]], depth: 0.012, soft: 0.03 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[2.0, 1.26], [1.69, 1.53], [0.86, 2.255], [0.66, 2.44], [0.36, 2.63], [0.1, 2.7], [-0.6, 2.735], [-2.6, 2.74], [-2.9, 2.735]], 0.18],
    rear: [[[1.2, -2.892], [2.45, -2.82], [2.75, -2.79]], 0.1],
    plan: [[[1.75, 0.96], [1.3, 0.985], [0.6, 1.0], [-2.9, 1.0]], 0.3],
    side: [[[1.2, 0.1], [1.285, 0.02], [1.31, 0], [1.95, 0.045], [2.2, 0.075], [2.24, 0.095], [2.55, 0.15], [2.78, 0.25]], 0.03],
    crown: [[[1.7, 0], [0.8, 0.02], [0, 0.06], [-2.9, 0.06]], 0.2], sweep: [[[1.8, 0.3], [0.9, 0.16], [0.3, 0.1], [-0.2, 0], [-3, 0]], 0.2],
    bow: [0, 0.03, 2, 4], round: { front: 0.06, rear: 0.03, side: 0.09, nose: 0.02, tail: 0.05, floor: 0.01 }, floor: [[[-3, 0.8], [3, 0.8]], 0.1],
    core: { x: 0.5, y: [1.27, 1.32, 1.6, 1.9, 2.2, 2.24], z: [-2.5, 0.35] },
    bulges: [{ view: 'side', shape: [[0.12, 1.42], [0.12, 2.12], [-0.95, 2.12], [-0.95, 1.42]], depth: -0.01, soft: 0.012 }, { view: 'side', shape: [[-1.05, 1.42], [-1.05, 2.12], [-2.62, 2.12], [-2.62, 1.42]], depth: -0.01, soft: 0.011 }],
  }, true)
  w.cut('lower', 'front', [[-0.1, 1.17], [0.49, 1.14], [0.515, 1.02], [0.45, 0.82], [-0.1, 0.82]], 'grille', { step: 0.025, radius: 0.03 })
  w.cut('lower', 'front', [[-0.1, 0.665], [0.43, 0.665], [0.38, 0.49], [-0.1, 0.48]], 'mouth', { step: 0.025, radius: 0.03 })
  w.cut('lower', 'front', [[0.555, 0.9], [0.565, 1.06], [0.62, 1.165], [0.74, 1.225], [0.9, 1.255], [0.945, 1.19], [0.9, 1.03], [0.78, 0.915], [0.65, 0.87]], 'lamp', { step: 0.02, radius: 0.03, limit: (_, y, z) => 1.98 - z + (1.2 - y) * 0.5 })
  w.slice('lower', (x, y, z) => Math.max(1.572 - z, y - 0.72 - Math.max(0, z - 1.86) * 0.34 - (x < 0.56 && z > 2.2 ? 0.02 : 0)), 'bumper')
  w.slice('lower', (_, y, z) => Math.max(y - 0.566, z + 2.72), 'bumper')
  w.slice('lower', (x, y, z) => Math.max(z + 2.85, 0.905 - x), 'corner', ['paint'], 0.04)
  w.slice('cabin', (x, y, z) => Math.max(z + 2.78 + (y - 1.3) * -0.03, 0.905 - (y - 1.3) * 0.1 - x), 'corner', ['paint'], 0.05)
  w.slice('lower', (x, y, z) => Math.max(z + 2.83, 0.92 - x, 0.74 - y, y - 1.292), 'red', ['paint', 'corner'], 0.03)
  w.slice('lower', (_, y) => Math.max(0.94 - y, y - 1.04), 'white', ['red'], 0.04)
  w.slice('lower', (_, y) => 1.1 - y, 'stop', ['red'], 0.04)
  if (w.fine) w.cut('cabin', 'side', [[1.46, 1.4], [1.235, 1.42], [1.14, 1.66]], 'sail', { radius: 0.02 })
  w.emit('cabin', 'sail', 'trim', RUBBER)
  arches(w, 'lower', [[1.572, 0.35, 0.44], [-1.572, 0.35, 0.47]], 0.45)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'bumper', 'trim', GREY)
  w.emit('lower', 'corner', 'trim', GREY)
  w.emit('cabin', 'corner', 'trim', GREY)
  w.emit('lower', 'grille', 'trim', { c: 0x070708, r: 0.9 }, { sink: 0.05, along: [0, 0, -1], wall: PLASTIC })
  if (!w.fine) w.block([0.94, 0.33, 0.03], [0, 1.0, 2.44], { c: 0x070708, r: 0.9 }, { twin: false, turn: [-0.32, 0, 0] })
  w.emit('lower', 'mouth', 'trim', { c: 0x0a0a0b, r: 0.9 }, { sink: 0.04, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', { c: 0x8d9296, r: 0.3, m: 0.8 }, { sink: 0.07, along: [0, 0, -1], wall: SILVER })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'white', 'trim', WHITE)
  w.emit('lower', 'stop', 'trim', STOP)
  w.bowl([0.665, 0.985, 2.325], 0.075, REFLECT, BULB, { turn: [0, 0.12, 0] })
  w.bowl([0.78, 1.125, 2.14], 0.055, REFLECT, { ...DAY, g: 0.5 }, { turn: [0, 0.2, 0] })
  for (const y of [0.86, 0.915, 0.97, 1.025, 1.08, 1.13]) w.rail('lower', 'front', [[-0.4 - (y - 0.83) * 0.25, y], [0, y + 0.01], [0.4 + (y - 0.83) * 0.25, y]], { c: 0x1d1e21, r: 0.45 }, { w: 0.028, h: 0.022, lift: -0.026, twin: false, step: 0.14, radius: 0.1 })
  for (const y of [0.52, 0.565, 0.61]) w.rail('lower', 'front', [[-0.38, y], [0.38, y]], { c: 0x1d1e21, r: 0.6 }, { w: 0.012, h: 0.014, lift: -0.03, twin: false, step: 0.2 })
  w.bowl([0.68, 0.6, 2.3], 0.042, { ...MIRROR, l: 0 }, { ...DAY, l: 0 }, { turn: [0, 0.35, 0] })
  w.turned([[0.06, 0.012], [0.045, 0.012], [0.045, -0.04]], [0.68, 0.6, 2.32], PLASTIC, { turn: [0, 0.35, 0], seg: 14 })
  w.rail('lower', 'top', [[0, 2.31], [0.42, 2.29], [0.62, 2.1], [0.8, 1.88]], GAP, SEAM)
  const seam = { ...SEAM, w: 0.009 }
  w.rail('lower', 'side', [[1.2, 1.36], [1.18, 1.1], [1.1, 0.72], [1.08, 0.36], [0.22, 0.36], [0.215, 1.3]], GAP, seam)
  w.rail('cabin', 'side', [[0.215, 1.3], [0.235, 2.2], [0.86, 2.2], [1.45, 1.44]], GAP, { ...seam, radius: 0.12 })
  w.rail('cabin', 'side', [[-1.0, 1.31], [-1.0, 2.62]], GAP, seam)
  w.rail('lower', 'side', [[-1.0, 1.31], [-1.0, 0.36]], GAP, seam)
  w.rail('cabin', 'side', [[0.24, 2.24], [-2.78, 2.24]], GAP, { ...seam, w: 0.006, step: 0.4 })
  w.rail('lower', 'side', [[0.1, 1.25], [-2.7, 1.25]], { c: 0x2c2d30, r: 0.6 }, { w: 0.005, h: 0.002, step: 0.4 })
  w.rail('lower', 'rear', [[0, 1.31], [0, 0.58], [0.895, 0.58], [0.9, 1.31]], GAP, seam)
  w.rail('cabin', 'rear', [[0, 1.3], [0, 2.66], [0.76, 2.62], [0.895, 1.31]], GAP, seam)
  for (const [y, n] of [[0.68, 'lower'], [1.36, 'cabin'], [2.0, 'cabin']] as const) { const p = w.skins.get(n)!.shell.at('rear', 0.9 - Math.max(0, y - 1.3) * 0.1, y); w.block([0.12, 0.07, 0.018], [p[0], y, p[2] - 0.006], { c: 0xb8b8b4, r: 0.5 }) }
  w.rail('cabin', 'rear', [[0.68, 1.45], [0.62, 2.2], [0.08, 2.24], [0.08, 1.45]], { c: 0xffffff }, { w: 0.03, h: 0.01, to: 'paint', closed: true, radius: 0.08 })
  w.lump([0.2, 0.09, 0.05], [-0.03, 1.2, -2.905], PLASTIC, { twin: false, power: 4 })
  w.block([0.24, 0.035, 0.012], [0, 2.38, -2.832], { ...STOP, c: 0x7a0a08 }, { twin: false })
  for (const x of [0.78]) w.block([0.1, 0.045, 0.012], [x, 0.47, -2.99], { ...RED, l: 0 })
  for (const [z, y] of [[-0.35, 0.72], [-2.35, 0.75]]) w.block([0.012, 0.04, 0.085], [w.skins.get('lower')!.shell.at('side', z, y)[0] + 0.004, y, z], AMBER)
  w.block([0.012, 0.055, 0.09], [w.skins.get('lower')!.shell.at('side', 1.33, 1.14)[0] + 0.002, 1.14, 1.33], { c: 0x2a2b2d, r: 0.5 })
  for (const z of [0.36, 0.02]) { const x = w.skins.get('lower')!.shell.at('side', z, 1.24)[0]; w.lump([0.025, 0.075, 0.17], [x, 1.24, z], PLASTIC, { power: 3 }); w.lump([0.025, 0.035, 0.13], [x + 0.018, 1.245, z], PLASTIC, { power: 4, detail: 0.6 }) }
  glasshouse(w, [[[1.2, 1.47], [1.12, 1.62], [0.86, 2.03], [0.79, 2.09], [0.35, 2.11], [0.33, 1.44], [0.9, 1.41]]], [[-0.1, 1.55], [0.68, 1.55], [0.87, 1.58], [0.72, 2.2], [0.66, 2.225], [-0.1, 2.255]], [[-0.1, 5], [0.1, 5], [0.1, 5.1]], { radius: 0.05, lining: { c: 0x3a3a3c, r: 1 } })
  w.rail('cabin', 'side', [[0.98, 1.44], [0.98, 1.85]], RUBBER, { w: 0.02, h: 0.004 })
  mirror(w, [1.19, 1.66, 1.2], [0.2, 0.34, 0.13], 'trim', [0.97, 1.5, 1.24])
  wipers(w, 1.57, [[0.72, 0.72], [-0.02, 0.7]], 0.08)
  w.sweep([[0, 2.35, 0.68], [0, 2.45, 0.78], [0, 2.62, 0.84]].map((p) => ({ p, n: [1, 0, 0] })), RUBBER, 0.01, 0.01, 0, false)
  flaps(w, 0.86, [[1.572, 0.46], [-1.572, 0.5]], 0.28, 0.26)
  w.block([1.5, 0.14, 3.6], [0, 0.43, -0.5], RUBBER, { twin: false })
  w.block([1.2, 0.1, 0.1], [0, 0.35, -1.572], RUBBER, { twin: false })
  saloon(w, CABINS.gazelle)
  w.badge('gaz', 'front', 0, 1.055, 0.13, 0.155, 'lower', 0.006)
  w.badge('gazelle', 'side', 1.28, 1.02, 0.34, 0.06, 'lower', 0.004)
  w.badge('gazelle', 'rear', 0.52, 1.12, 0.36, 0.06, 'lower', 0.004)
  w.badge('next', 'rear', -0.6, 1.12, 0.17, 0.045, 'lower', 0.004)
  w.badge('plate', 'front', 0, 0.75, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0.46, 0.93, 0.52, 0.112, 'lower', 0.01)
}

builders.vesta = (w) => {
  w.shell('lower', {
    top: [[[2.3, 0.75], [2.12, 0.825], [2.0, 0.892], [1.7, 0.978], [1.4, 1.035], [1.15, 1.07], [1.0, 1.06], [0.7, 1.04], [-0.3, 1.05], [-1.1, 1.1], [-1.5, 1.15], [-1.75, 1.165], [-2.02, 1.165], [-2.14, 1.16], [-2.18, 1.13], [-2.3, 1.08]], 0.05],
    front: [[[0.2, 2.04], [0.27, 2.13], [0.32, 2.19], [0.42, 2.2], [0.6, 2.2], [0.72, 2.185], [0.82, 2.12], [0.9, 2.02]], 0.03],
    rear: [[[0.26, -2.0], [0.34, -2.13], [0.42, -2.225], [0.56, -2.235], [0.68, -2.21], [0.78, -2.12], [0.86, -2.1], [0.98, -2.115], [1.1, -2.135], [1.2, -2.135]], 0.04],
    plan: [[[2.2, 0.83], [1.8, 0.87], [1.3, 0.888], [0.4, 0.878], [-1.2, 0.888], [-1.7, 0.878], [-2.2, 0.83]], 0.25],
    side: [[[0.18, 0.12], [0.26, 0.05], [0.34, 0.016], [0.45, 0.004], [0.62, 0], [0.8, 0.02], [0.93, 0.05], [1.05, 0.105], [1.15, 0.16]], 0.04],
    lift: [[[1.6, -0.05], [0.6, 0], [-1, 0.045], [-2, 0.09]], 0.3],
    crown: [[[2.1, 0.04], [1.7, 0.09], [1.1, 0.08], [0.7, 0.02], [0, 0], [-1.1, 0], [-1.7, 0.04], [-2.1, 0.06]], 0.2],
    bow: [0.42, 0.34, 3.2, 4], round: { front: 0.06, rear: 0.06, side: 0.05, nose: 0.03, tail: 0.03, floor: 0.04 },
    floor: [[[2.1, 0.235], [1.7, 0.22], [1, 0.215], [-1, 0.215], [-1.7, 0.26], [-2.2, 0.34]], 0.15],
    core: { x: 0.47, y: [0.42, 0.52, 0.6, 0.7, 0.76], z: [-1.7, 1.62] },
    bulges: [
      { view: 'side', hub: [1.318, 0.316, 0.41], depth: 0.018, soft: 0.05 }, { view: 'side', hub: [-1.318, 0.316, 0.41], depth: 0.02, soft: 0.05 },
      { view: 'side', shape: [[1.5, 0.93], [0.78, 0.9], [0.42, 0.79], [0.78, 0.67], [1.5, 0.5]], depth: -0.015, soft: 0.034 },
      { view: 'side', shape: [[-0.42, 0.79], [-0.85, 0.93], [-1.6, 0.97], [-1.6, 0.52], [-0.85, 0.67]], depth: -0.015, soft: 0.034 },
      { view: 'top', shape: [[-0.42, 2.1], [0.42, 2.1], [0.62, 1.2], [-0.62, 1.2]], depth: 0.014, soft: 0.034 },
      { view: 'rear', shape: [[-0.44, 0.72], [0.44, 0.72], [0.4, 0.93], [-0.4, 0.93]], depth: -0.018, soft: 0.012 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[1.4, 0.92], [1.07, 1.085], [0.34, 1.437], [0.1, 1.49], [-0.28, 1.513], [-0.69, 1.513], [-1.1, 1.46], [-1.4, 1.35], [-1.76, 1.17], [-2.1, 0.99]], 0.1],
    plan: [[[1.1, 0.765], [0.5, 0.78], [-0.6, 0.782], [-1.2, 0.755], [-1.8, 0.7]], 0.2],
    side: [[[0.9, 0.12], [1.015, 0.03], [1.05, 0], [1.25, 0.09], [1.42, 0.2], [1.5, 0.28]], 0.03],
    lift: [[[0.8, 0], [-0.2, 0.01], [-1.2, 0.07], [-1.8, 0.1]], 0.2],
    crown: [[[1, 0], [0.4, 0.015], [0, 0.045], [-0.9, 0.045], [-1.6, 0]], 0.2],
    sweep: [[[1.1, 0.34], [0.35, 0.16], [0, 0.02], [-0.7, 0], [-1.1, -0.14], [-1.7, -0.2]], 0.15],
    round: { front: 0.04, rear: 0.04, side: 0.055, nose: 0.02, tail: 0.02, floor: 0.01 },
    core: { x: 0.28, y: [0.99, 1.12], z: [-0.95, 0] },
  }, true)
  w.cut('lower', 'front', [[-0.1, 0.795], [0.36, 0.79], [0.445, 0.755], [0.395, 0.68], [0.37, 0.61], [-0.1, 0.6]], 'grille', { step: 0.02, radius: 0.015 })
  w.cut('lower', 'front', [[0.41, 0.7], [0.475, 0.775], [0.62, 0.86], [0.8, 0.94], [0.885, 0.93], [0.87, 0.83], [0.78, 0.745], [0.6, 0.7]], 'lamp', { step: 0.02, radius: 0.02, limit: (_, y, z) => 1.66 - z + (0.92 - y) * 0.7 })
  w.cut('lower', 'front', [[-0.1, 0.61], [0.36, 0.61], [0.42, 0.475], [0.5, 0.385], [0.66, 0.372], [0.62, 0.32], [-0.1, 0.27]], 'mouth', { step: 0.025, radius: 0.02 })
  w.cut('lower', 'front', [[0.535, 0.44], [0.79, 0.432], [0.8, 0.585], [0.62, 0.56], [0.5, 0.5]], 'pocket', { step: 0.02, radius: 0.025 })
  w.cut('lower', 'rear', [[0.31, 0.945], [0.52, 0.985], [0.9, 1.05], [0.9, 0.8], [0.72, 0.805], [0.5, 0.835], [0.37, 0.87]], 'red', { step: 0.02, radius: 0.02, limit: (_, y, z) => z + 1.72 - (y - 0.8) * -0.5 })
  w.cut('lower', 'rear', [[0.4, 0.9], [0.55, 0.905], [0.55, 0.955], [0.36, 0.935]], 'white', { step: 0.015, radius: 0.01, from: ['red'] })
  w.cut('lower', 'rear', [[0.58, 0.93], [0.88, 0.95], [0.88, 1.0], [0.58, 0.965]], 'stop', { step: 0.015, radius: 0.01, from: ['red'], limit: (_, __, z) => z + 1.85 })
  w.cut('lower', 'rear', [[-0.1, 0.5], [0.4, 0.5], [0.5, 0.52], [0.8, 0.52], [0.76, 0.42], [0.46, 0.4], [-0.1, 0.42]], 'skirt', { step: 0.025, radius: 0.02 })
  arches(w, 'lower', [[1.318, 0.316], [-1.318, 0.316]], 0.378)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'grille', 'trim', { c: 0x060607, r: 0.9 }, { sink: 0.04, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'mouth', 'trim', { c: 0x0b0b0c, r: 0.8 }, { sink: 0.025, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'pocket', 'trim', { c: 0x0b0b0c, r: 0.8 }, { sink: 0.03, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'skirt', 'trim', PLASTIC, { sink: 0.01, along: [0, 0, 1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', DARKLAMP, { sink: 0.05, along: [0, 0, -1], wall: DARKLAMP })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'stop', 'trim', STOP)
  w.emit('lower', 'white', 'trim', WHITE)
  w.rail('lower', 'front', [[0.47, 0.765], [0.62, 0.845], [0.755, 0.9]], DAY, { w: 0.014, h: 0.008, lift: -0.016, step: 0.04 })
  w.rail('lower', 'front', [[0.755, 0.9], [0.75, 0.8], [0.7, 0.745]], DAY, { w: 0.01, h: 0.008, lift: -0.016, step: 0.04 })
  w.bowl([0.63, 0.775, 1.99], 0.043, REFLECT, BULB, { turn: [0, 0.12, 0] })
  w.bowl([0.73, 0.815, 1.86], 0.04, REFLECT, BULB, { turn: [0, 0.3, 0] })
  for (const y of spread(0.635, 0.765, 5)) w.rail('lower', 'front', [[-0.4, y], [0.4, y]], { c: 0x1a1b1d, r: 0.45 }, { w: 0.009, h: 0.012, lift: -0.02, twin: false, step: 0.12 })
  for (const x of spread(0.13, 0.37, 4)) w.rail('lower', 'front', [[x, 0.625], [x, 0.775]], { c: 0x1a1b1d, r: 0.45 }, { w: 0.007, h: 0.011, lift: -0.02 })
  w.rail('lower', 'front', [[-0.44, 0.757], [-0.36, 0.735], [0, 0.72], [0.36, 0.735], [0.44, 0.757]], CHROME, { w: 0.012, h: 0.012, lift: -0.006, twin: false, step: 0.07 })
  for (const y of [0.33, 0.37, 0.41]) w.rail('lower', 'front', [[-0.42, y], [0.42, y]], { c: 0x202124, r: 0.6 }, { w: 0.01, h: 0.014, lift: -0.02, twin: false })
  w.rail('lower', 'front', [[0.4, 0.665], [0.385, 0.6], [0.5, 0.405], [0.8, 0.41]], CHROME, { w: 0.024, h: 0.012, step: 0.03, radius: 0.05 })
  w.rail('lower', 'front', [[-0.62, 0.29], [0, 0.272], [0.62, 0.29]], { c: 0x18191b, r: 0.5 }, { w: 0.025, h: 0.02, twin: false })
  w.bowl([0.69, 0.5, 2.005], 0.034, { ...MIRROR, l: 0 }, { ...DAY, l: 0 }, { turn: [0, 0.2, 0] })
  w.rail('lower', 'rear', [[0.5, 0.495], [0.745, 0.498], [0.735, 0.445], [0.52, 0.43]], CHROME, { w: 0.011, h: 0.008, closed: true, radius: 0.02 })
  w.rail('lower', 'rear', [[0.52, 0.965], [0.79, 1.0]], { c: 0xd01c12, r: 0.1, l: LAMP.tail, g: 2.5 }, { w: 0.012, h: 0.003 })
  w.rail('lower', 'top', [[0, 2.085], [0.4, 2.03], [0.62, 1.9], [0.75, 1.66], [0.77, 1.4], [0.74, 1.1]], GAP, SEAM)
  w.rail('lower', 'side', [[0.82, 1.04], [0.885, 0.93], [0.89, 0.6], [0.875, 0.32], [-0.17, 0.31], [-0.175, 0.6], [-0.15, 1.05]], GAP, SEAM)
  w.rail('lower', 'side', [[-0.17, 0.31], [-0.72, 0.33], [-0.86, 0.46], [-1.0, 0.66], [-1.21, 0.9], [-1.22, 1.02], [-1.18, 1.1]], GAP, { ...SEAM, radius: 0.09 })
  w.rail('lower', 'side', [[0.86, 0.38], [-0.78, 0.42]], { c: 0x1a1a1c, r: 0.8 }, { w: 0.004, h: 0.002, step: 0.2 })
  w.rail('lower', 'rear', [[0, 0.705], [0.5, 0.71], [0.54, 0.76], [0.565, 0.96], [0.62, 1.1]], GAP, SEAM)
  w.rail('lower', 'side', [[-1.62, 0.74], [-1.98, 0.77]], GAP, SEAM)
  w.rail('lower', 'top', [[0.64, -1.94], [0.67, -1.9], [0.65, -1.7]], GAP, SEAM)
  handle(w, -0.02, 0.945)
  handle(w, -1.03, 0.995)
  glasshouse(w, [
    [[0.575, 1.075], [0.44, 1.18], [0.2, 1.33], [0.02, 1.4], [-0.21, 1.428], [-0.14, 1.085]],
    [[-0.27, 1.085], [-0.3, 1.432], [-0.6, 1.432], [-0.92, 1.398], [-1.0, 1.32], [-1.04, 1.13]],
    [[-1.095, 1.135], [-1.065, 1.32], [-1.13, 1.365], [-1.42, 1.2], [-1.3, 1.135]]],
    [[-0.1, 1.11], [0.6, 1.11], [0.675, 1.135], [0.51, 1.42], [0.47, 1.44], [-0.1, 1.46]], [[-0.1, 1.2], [0.58, 1.2], [0.49, 1.4], [-0.1, 1.44]], { radius: 0.03 })
  w.rail('cabin', 'side', [[-0.205, 1.09], [-0.255, 1.435]], RUBBER, { w: 0.075, h: 0.003 })
  w.rail('cabin', 'side', [[-1.07, 1.13], [-1.03, 1.35]], RUBBER, { w: 0.045, h: 0.003 })
  mirror(w, [0.965, 1.14, 0.63], [0.23, 0.14, 0.14], 'paint', [0.79, 1.075, 0.65], true)
  wipers(w, 1.13, [[0.56, 0.62], [-0.06, 0.55]])
  w.lump([0.04, 0.05, 0.15], [0, 1.5, -0.95], RUBBER, { twin: false, power: 2, detail: 0.8 })
  flaps(w, 0.77, [[1.318, 0.39], [-1.318, 0.39]])
  saloon(w, CABINS.vesta)
  w.badge('ladanew', 'front', 0, 0.715, 0.22, 0.12, 'lower', 0.008)
  w.badge('ladawide', 'rear', 0, 1.02, 0.6, 0.038, 'lower', 0.004)
  w.badge('vesta', 'rear', 0.42, 0.755, 0.14, 0.028)
  w.badge('plate', 'front', 0, 0.5, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.86, 0.52, 0.112, 'lower', 0.012)
}

builders.logan = (w) => {
  w.shell('lower', {
    top: [[[2.1, 0.72], [1.93, 0.81], [1.76, 0.882], [1.48, 0.96], [1.145, 1.02], [1.0, 1.01], [0.7, 0.985], [-1.0, 1.02], [-1.35, 1.1], [-1.6, 1.135], [-1.95, 1.135], [-2.03, 1.12], [-2.2, 1.06]], 0.05],
    front: [[[0.2, 1.93], [0.28, 2.03], [0.36, 2.07], [0.5, 2.095], [0.63, 2.085], [0.645, 2.045], [0.74, 1.99], [0.82, 1.93], [0.92, 1.8]], 0.02],
    rear: [[[0.26, -1.95], [0.32, -2.04], [0.45, -2.09], [0.56, -2.125], [0.69, -2.12], [0.705, -2.06], [0.9, -2.035], [1.06, -2.02], [1.18, -2.02]], 0.02],
    plan: [[[2.05, 0.81], [1.7, 0.845], [1.2, 0.862], [0.4, 0.858], [-1.2, 0.862], [-1.7, 0.852], [-2.1, 0.81]], 0.25],
    side: [[[0.16, 0.11], [0.25, 0.04], [0.36, 0.012], [0.55, 0], [0.72, 0.008], [0.84, 0.026], [0.95, 0.06], [1.05, 0.1]], 0.05],
    lift: [[[1.6, -0.02], [0.6, 0], [-1, 0.03], [-2, 0.09]], 0.3],
    crown: [[[2, 0.03], [1.7, 0.06], [1.1, 0.07], [0.7, 0.02], [0, 0], [-1, 0], [-1.6, 0.03], [-2, 0.05]], 0.2],
    bow: [0.25, 0.2, 3.2, 4.2], round: { front: 0.06, rear: 0.06, side: 0.05, nose: 0.03, tail: 0.03, floor: 0.04 },
    floor: [[[2.05, 0.27], [1.6, 0.24], [1, 0.225], [-1, 0.225], [-1.6, 0.25], [-2.1, 0.32]], 0.15],
    core: { x: 0.47, y: [0.42, 0.5, 0.56, 0.63, 0.645, 0.69, 0.705, 0.74], z: [-1.62, 1.55] },
    bulges: [
      { view: 'side', hub: [1.315, 0.305, 0.395], depth: 0.016, soft: 0.05 }, { view: 'side', hub: [-1.315, 0.305, 0.395], depth: 0.016, soft: 0.05 },
      { view: 'side', shape: [[1.62, 0.49], [2.3, 0.49], [2.3, 0.637], [1.62, 0.637]], depth: 0.014, soft: 0.007 },
      { view: 'side', shape: [[-1.62, 0.55], [-2.3, 0.55], [-2.3, 0.697], [-1.62, 0.697]], depth: 0.014, soft: 0.007 },
      { view: 'top', shape: [[-0.36, 2.0], [0.36, 2.0], [0.66, 1.1], [-0.66, 1.1]], depth: 0.012, soft: 0.03 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[1.35, 0.85], [1.06, 1.01], [0.36, 1.42], [0.12, 1.495], [-0.3, 1.524], [-0.75, 1.51], [-1.03, 1.45], [-1.2, 1.36], [-1.56, 1.13], [-1.9, 0.9]], 0.09],
    plan: [[[1.1, 0.765], [0.5, 0.78], [-0.6, 0.78], [-1.2, 0.755], [-1.6, 0.71]], 0.2],
    side: [[[0.85, 0.12], [0.955, 0.03], [0.985, 0], [1.2, 0.065], [1.4, 0.155], [1.53, 0.24]], 0.03],
    crown: [[[1, 0], [0.4, 0.015], [0, 0.045], [-0.9, 0.045], [-1.5, 0]], 0.2],
    sweep: [[[1.1, 0.24], [0.3, 0.12], [0, 0.02], [-0.8, 0], [-1.1, -0.1], [-1.5, -0.14]], 0.15],
    round: { front: 0.04, rear: 0.045, side: 0.055, nose: 0.02, tail: 0.02, floor: 0.01 },
    core: { x: 0.28, y: [0.935, 1.12], z: [-0.8, 0] },
  }, true)
  w.cut('lower', 'front', [[-0.38, 0.775], [0.38, 0.775], [0.2, 0.685], [0, 0.65], [-0.2, 0.685]], 'grille', { step: 0.02, radius: 0.03 })
  w.cut('lower', 'front', [[0.415, 0.655], [0.8, 0.665], [0.83, 0.835], [0.74, 0.85], [0.545, 0.812]], 'lamp', { step: 0.02, radius: 0.025, limit: (_, __, z) => 1.7 - z })
  w.cut('lower', 'front', [[-0.1, 0.44], [0.47, 0.44], [0.43, 0.345], [-0.1, 0.34]], 'mouth', { step: 0.025, radius: 0.02 })
  w.slice('lower', (_, y, z) => Math.max(0.495 - y, y - 0.638, 1.6 - z), 'band', ['paint'], 0.03)
  w.slice('lower', (_, y, z) => Math.max(0.555 - y, y - 0.698, z + 1.6), 'band', ['paint'], 0.03)
  w.cut('lower', 'rear', [[0.575, 0.712], [0.9, 0.712], [0.9, 1.0], [0.8, 1.115], [0.675, 1.105]], 'red', { step: 0.02, radius: 0.02, limit: (_, __, z) => z + 1.9 })
  w.slice('lower', (_, y) => Math.max(0.82 - y, y - 0.95), 'amber', ['red'], 0.03)
  w.slice('lower', (x, y) => Math.max(0.735 - y, y - 0.82, x - 0.72), 'white', ['red'], 0.03)
  w.slice('lower', (_, y) => 0.96 - y, 'stop', ['red'], 0.03)
  arches(w, 'lower', [[1.315, 0.305], [-1.315, 0.305]], 0.366)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'band', 'trim', { c: 0x1f2022, r: 0.65 })
  w.emit('lower', 'grille', 'trim', { c: 0x070708, r: 0.9 }, { sink: 0.035, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'mouth', 'trim', { c: 0x090909, r: 0.9 }, { sink: 0.035, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', { c: 0xa9aeb2, r: 0.28, m: 0.85, l: LAMP.low, g: 0.03 }, { sink: 0.055, along: [0, 0, -1], wall: SILVER })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'stop', 'trim', STOP)
  w.emit('lower', 'amber', 'trim', AMBER)
  w.emit('lower', 'white', 'trim', WHITE)
  w.bowl([0.6, 0.735, 1.945], 0.066, REFLECT, BULB, { turn: [0, 0.1, 0] })
  w.bowl([0.74, 0.755, 1.82], 0.045, REFLECT, { ...AMBER, g: 0.2 }, { turn: [0, 0.35, 0] })
  for (const [y, x] of [[0.755, 0.3], [0.73, 0.25], [0.705, 0.18]]) w.rail('lower', 'front', [[-x, y], [x, y]], { c: 0x1c1d1f, r: 0.5 }, { w: 0.01, h: 0.014, lift: -0.02, twin: false })
  w.rail('lower', 'front', [[-0.4, 0.785], [-0.2, 0.678], [0, 0.642], [0.2, 0.678], [0.4, 0.785]], CHROME, { w: 0.02, h: 0.012, twin: false, step: 0.04, radius: 0.12 })
  for (const y of [0.365, 0.39, 0.415]) w.rail('lower', 'front', [[-0.42, y], [0.42, y]], { c: 0x202124, r: 0.6 }, { w: 0.008, h: 0.012, lift: -0.025, twin: false })
  w.bowl([0.645, 0.38, 1.99], 0.045, { ...MIRROR, l: 0 }, { ...DAY, l: 0 }, { turn: [0, 0.15, 0] })
  w.rail('lower', 'rear', [[0.566, 0.712], [0.67, 1.112]], RUBBER, { w: 0.006, h: 0.003 })
  w.rail('lower', 'rear', [[0, 0.705], [0.55, 0.71], [0.655, 1.08], [0.67, 1.13]], GAP, SEAM)
  w.rail('lower', 'top', [[0, 1.96], [0.4, 1.9], [0.6, 1.72], [0.75, 1.35], [0.765, 1.0]], GAP, SEAM)
  w.rail('lower', 'side', [[0.76, 0.98], [0.835, 0.85], [0.84, 0.6], [0.8, 0.28], [-0.15, 0.275], [-0.155, 0.6], [-0.14, 1.0]], GAP, SEAM)
  w.rail('lower', 'side', [[-0.15, 0.275], [-0.78, 0.285], [-0.9, 0.42], [-1.0, 0.62], [-1.13, 0.8], [-1.14, 1.04]], GAP, { ...SEAM, radius: 0.07 })
  w.rail('lower', 'side', [[0.78, 0.56], [-0.08, 0.565]], PLASTIC, { w: 0.045, h: 0.012, step: 0.3 })
  w.rail('lower', 'side', [[-0.22, 0.566], [-0.9, 0.572]], PLASTIC, { w: 0.045, h: 0.012, step: 0.3 })
  handle(w, -0.04, 0.87, 'trim')
  handle(w, -1.02, 0.9, 'trim')
  w.block([0.012, 0.035, 0.07], [w.skins.get('lower')!.shell.at('side', 0.96, 0.8)[0], 0.8, 0.96], { ...AMBER, l: 0 })
  glasshouse(w, [
    [[0.6, 0.99], [0.4, 1.19], [0.23, 1.33], [0.08, 1.395], [-0.195, 1.42], [-0.115, 1.0]],
    [[-0.26, 1.0], [-0.305, 1.42], [-0.66, 1.415], [-0.88, 1.37], [-1.0, 1.24], [-1.07, 1.03]]],
    [[-0.1, 1.05], [0.62, 1.05], [0.685, 1.08], [0.565, 1.41], [0.53, 1.435], [-0.1, 1.455]], [[-0.1, 1.18], [0.59, 1.18], [0.53, 1.41], [-0.1, 1.44]], { radius: 0.045 })
  w.rail('cabin', 'side', [[-0.13, 0.99], [-0.25, 1.46]], GAP, SEAM)
  w.rail('cabin', 'side', [[-1.14, 1.0], [-1.06, 1.3], [-0.88, 1.43], [-0.6, 1.462], [-0.25, 1.462]], GAP, { ...SEAM, radius: 0.1 })
  mirror(w, [0.95, 1.06, 0.68], [0.22, 0.15, 0.13], 'trim', [0.78, 1.0, 0.7])
  wipers(w, 1.07, [[0.58, 0.62], [-0.04, 0.55]])
  w.sweep([[0, 1.49, 0.12], [0, 1.6, 0.0], [0, 1.72, -0.16]].map((p) => ({ p, n: [1, 0, 0] })), RUBBER, 0.008, 0.008, 0, false)
  flaps(w, 0.745, [[1.315, 0.38], [-1.315, 0.38]])
  pipe(w, 0.5, 0.325, -1.95)
  saloon(w, CABINS.logan)
  w.badge('renault', 'front', 0, 0.71, 0.085, 0.115, 'lower', 0.012)
  w.badge('renault', 'rear', 0, 1.0, 0.065, 0.088)
  w.badge('logan', 'rear', 0.42, 1.02, 0.17, 0.036)
  w.badge('plate', 'front', 0, 0.545, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.44, 0.52, 0.112, 'lower', 0.012)
}

builders.solaris = (w) => {
  w.shell('lower', {
    top: [[[2.2, 0.7], [2.06, 0.77], [1.95, 0.83], [1.7, 0.92], [1.4, 0.99], [1.14, 1.035], [1.0, 1.03], [0.7, 0.99], [-0.3, 1.02], [-1.1, 1.06], [-1.5, 1.09], [-1.7, 1.105], [-1.98, 1.1], [-2.1, 1.105], [-2.2, 1.07]], 0.06],
    front: [[[0.18, 1.96], [0.26, 2.06], [0.34, 2.12], [0.5, 2.145], [0.62, 2.13], [0.74, 2.07], [0.84, 1.96]], 0.04],
    rear: [[[0.24, -1.98], [0.32, -2.12], [0.44, -2.195], [0.62, -2.21], [0.7, -2.17], [0.76, -2.13], [0.92, -2.09], [1.04, -2.12], [1.12, -2.14]], 0.03],
    plan: [[[2.1, 0.77], [1.7, 0.828], [1.2, 0.848], [0.4, 0.845], [-1.2, 0.852], [-1.7, 0.838], [-2.2, 0.77]], 0.25],
    side: [[[0.16, 0.12], [0.24, 0.05], [0.32, 0.018], [0.44, 0.004], [0.56, 0.006], [0.7, 0.022], [0.8, 0.014], [0.835, 0.012], [0.86, 0.022], [0.96, 0.07], [1.04, 0.115]], 0.025],
    lift: [[[1.7, -0.07], [1.0, -0.03], [0.4, 0], [-1, 0.07], [-2, 0.1]], 0.3],
    crown: [[[2, 0.03], [1.7, 0.08], [1.1, 0.085], [0.7, 0.02], [0, 0], [-1.1, 0], [-1.6, 0.04], [-2.1, 0.05]], 0.2],
    bow: [0.36, 0.3, 3, 4], round: { front: 0.06, rear: 0.06, side: 0.05, nose: 0.035, tail: 0.03, floor: 0.04 },
    floor: [[[2.1, 0.235], [1.7, 0.22], [1, 0.21], [-1, 0.21], [-1.7, 0.25], [-2.2, 0.32]], 0.15],
    core: { x: 0.45, y: [0.42, 0.52, 0.62, 0.7], z: [-1.68, 1.58] },
    bulges: [
      { view: 'side', hub: [1.285, 0.305, 0.4], depth: 0.018, soft: 0.05 }, { view: 'side', hub: [-1.285, 0.305, 0.4], depth: 0.022, soft: 0.05 },
      { view: 'top', shape: [[-0.32, 2.05], [0.32, 2.05], [0.6, 1.15], [-0.6, 1.15]], depth: 0.014, soft: 0.034 },
      { view: 'rear', shape: [[-0.34, 0.735], [0.34, 0.735], [0.38, 0.9], [-0.38, 0.9]], depth: -0.022, soft: 0.012 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[1.4, 0.9], [1.12, 1.045], [0.3, 1.4], [0.05, 1.45], [-0.3, 1.468], [-0.65, 1.46], [-1.0, 1.4], [-1.3, 1.28], [-1.66, 1.1], [-2.0, 0.93]], 0.12],
    plan: [[[1.1, 0.74], [0.5, 0.758], [-0.6, 0.76], [-1.2, 0.73], [-1.8, 0.66]], 0.2],
    side: [[[0.85, 0.12], [0.965, 0.03], [0.995, 0], [1.2, 0.095], [1.38, 0.21], [1.47, 0.29]], 0.03],
    lift: [[[0.8, -0.01], [-0.2, 0.02], [-1.2, 0.075], [-1.8, 0.09]], 0.2],
    crown: [[[1, 0], [0.4, 0.015], [0, 0.045], [-0.9, 0.045], [-1.6, 0]], 0.2],
    sweep: [[[1.1, 0.34], [0.35, 0.16], [0, 0.02], [-0.7, 0], [-1.1, -0.14], [-1.6, -0.2]], 0.15],
    round: { front: 0.04, rear: 0.04, side: 0.055, nose: 0.02, tail: 0.02, floor: 0.01 },
    core: { x: 0.27, y: [0.935, 1.1], z: [-0.8, 0] },
  }, true)
  w.cut('lower', 'front', [[-0.1, 0.775], [0.2, 0.775], [0.42, 0.735], [0.3, 0.655], [0.2, 0.618], [-0.1, 0.612]], 'grille', { step: 0.02, radius: 0.025 })
  w.cut('lower', 'front', [[0.43, 0.68], [0.5, 0.755], [0.62, 0.84], [0.74, 0.92], [0.88, 0.96], [0.86, 0.82], [0.78, 0.72], [0.62, 0.66], [0.48, 0.65]], 'lamp', { step: 0.02, radius: 0.025, limit: (_, y, z) => 1.44 - z + (0.94 - y) * 1.5 })
  w.cut('lower', 'front', [[-0.1, 0.475], [0.42, 0.49], [0.53, 0.45], [0.44, 0.33], [-0.1, 0.31]], 'mouth', { step: 0.025, radius: 0.035 })
  w.cut('lower', 'front', [[0.6, 0.5], [0.78, 0.545], [0.8, 0.48], [0.72, 0.4], [0.62, 0.43]], 'fog', { step: 0.02, radius: 0.025 })
  w.cut('lower', 'rear', [[0.465, 0.8], [0.5, 0.95], [0.66, 0.99], [0.9, 1.04], [0.9, 0.93], [0.78, 0.8], [0.6, 0.775]], 'red', { step: 0.02, radius: 0.02, limit: (_, y, z) => z + 1.56 + Math.abs(y - 0.99) * 1.7 })
  w.cut('lower', 'rear', [[0.5, 0.81], [0.62, 0.8], [0.75, 0.835], [0.72, 0.875], [0.52, 0.862]], 'white', { step: 0.015, radius: 0.012, from: ['red'] })
  w.cut('lower', 'rear', [[0.5, 0.45], [0.74, 0.5], [0.72, 0.43], [0.56, 0.42]], 'reflex', { step: 0.02, radius: 0.015 })
  arches(w, 'lower', [[1.285, 0.305], [-1.285, 0.305]], 0.366)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'grille', 'trim', { c: 0x070708, r: 0.9 }, { sink: 0.04, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'mouth', 'trim', { c: 0x090909, r: 0.9 }, { sink: 0.04, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'fog', 'trim', { c: 0xb9bec2, r: 0.2, m: 0.8, l: LAMP.day, g: 0.05 }, { sink: 0.012, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', { c: 0x74797e, r: 0.28, m: 0.8 }, { sink: 0.06, along: [0, 0, -1], wall: SILVER })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'white', 'trim', WHITE)
  w.emit('lower', 'reflex', 'trim', { ...RED, g: 0.2 })
  w.bowl([0.6, 0.74, 1.965], 0.058, REFLECT, BULB, { turn: [0, 0.12, 0] })
  w.bowl([0.72, 0.82, 1.77], 0.045, REFLECT, { ...DAY, g: 0.4 }, { turn: [0, 0.25, 0] })
  w.rail('lower', 'front', [[0.49, 0.665], [0.63, 0.678], [0.75, 0.73], [0.78, 0.77]], DAY, { w: 0.013, h: 0.008, lift: -0.016, step: 0.04 })
  for (const [y, x] of [[0.755, 0.27], [0.724, 0.36], [0.69, 0.32], [0.655, 0.25]]) w.rail('lower', 'front', [[-x, y + 0.01], [0, y - 0.004], [x, y + 0.01]], CHROME, { w: 0.013, h: 0.014, lift: -0.014, twin: false, step: 0.08, radius: 0.2 })
  w.rail('lower', 'front', [[-0.43, 0.74], [-0.3, 0.645], [-0.18, 0.607], [0.18, 0.607], [0.3, 0.645], [0.43, 0.74]], CHROME, { w: 0.014, h: 0.01, twin: false, step: 0.04, radius: 0.06 })
  for (const y of [0.35, 0.39, 0.43]) w.rail('lower', 'front', [[-0.44, y], [0.44, y]], { c: 0x202124, r: 0.6 }, { w: 0.01, h: 0.014, lift: -0.026, twin: false })
  w.rail('lower', 'top', [[0, 2.055], [0.28, 2.02], [0.55, 1.86], [0.7, 1.55], [0.735, 1.3], [0.71, 1.08]], GAP, SEAM)
  w.rail('lower', 'side', [[0.75, 0.97], [0.84, 0.8], [0.84, 0.55], [0.8, 0.29], [-0.17, 0.28], [-0.18, 0.6], [-0.15, 1.01]], GAP, SEAM)
  w.rail('lower', 'side', [[-0.17, 0.28], [-0.72, 0.3], [-0.85, 0.44], [-0.98, 0.64], [-1.2, 0.86], [-1.22, 0.98], [-1.18, 1.06]], GAP, { ...SEAM, radius: 0.09 })
  w.rail('lower', 'side', [[-1.56, 0.68], [-1.98, 0.71]], GAP, SEAM)
  w.rail('lower', 'rear', [[0, 0.705], [0.44, 0.715], [0.455, 0.8], [0.492, 0.955], [0.6, 1.02], [0.62, 1.06]], GAP, SEAM)
  handle(w, -0.03, 0.895)
  handle(w, -1.02, 0.955)
  glasshouse(w, [
    [[0.58, 1.0], [0.4, 1.135], [0.18, 1.27], [0.02, 1.34], [-0.21, 1.376], [-0.13, 1.02]],
    [[-0.265, 1.022], [-0.305, 1.385], [-0.6, 1.382], [-0.9, 1.335], [-1.0, 1.29], [-1.0, 1.065]],
    [[-1.045, 1.075], [-1.045, 1.25], [-1.12, 1.215], [-1.32, 1.11], [-1.26, 1.085]]],
    [[-0.1, 1.07], [0.57, 1.07], [0.635, 1.1], [0.485, 1.37], [0.45, 1.395], [-0.1, 1.415]], [[-0.1, 1.15], [0.54, 1.15], [0.455, 1.35], [-0.1, 1.39]], { radius: 0.028 })
  w.rail('cabin', 'side', [[-0.2, 1.02], [-0.258, 1.385]], RUBBER, { w: 0.075, h: 0.003 })
  w.rail('cabin', 'side', [[-1.022, 1.06], [-1.022, 1.29]], RUBBER, { w: 0.03, h: 0.003 })
  mirror(w, [0.92, 1.065, 0.68], [0.22, 0.14, 0.14], 'paint', [0.75, 1.01, 0.7], true)
  wipers(w, 1.09, [[0.55, 0.62], [-0.05, 0.52]])
  w.sweep([[0, 1.45, -0.72], [0, 1.52, -0.86], [0, 1.6, -1.0]].map((p) => ({ p, n: [1, 0, 0] })), RUBBER, 0.01, 0.01, 0, false)
  flaps(w, 0.75, [[1.285, 0.38], [-1.285, 0.38]])
  pipe(w, -0.5, 0.325, -2.02)
  saloon(w, CABINS.solaris)
  w.badge('hyundai', 'front', 0, 0.705, 0.15, 0.08, 'lower', 0.012)
  w.badge('hyundai', 'rear', 0, 0.99, 0.12, 0.064, 'lower', 0.006)
  w.badge('plate', 'front', 0, 0.54, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.82, 0.52, 0.112, 'lower', 0.01)
}

builders.jolion = (w) => {
  w.shell('lower', {
    top: [[[2.3, 0.88], [2.16, 0.95], [2.0, 1.0], [1.7, 1.065], [1.3, 1.12], [1.02, 1.15], [0.9, 1.14], [0.7, 1.1], [-0.5, 1.12], [-1.4, 1.17], [-2.1, 1.19], [-2.3, 1.17]], 0.06],
    front: [[[0.26, 2.06], [0.34, 2.16], [0.42, 2.215], [0.6, 2.235], [0.8, 2.22], [0.92, 2.18], [1.02, 2.08]], 0.04],
    rear: [[[0.36, -2.03], [0.42, -2.14], [0.52, -2.22], [0.66, -2.235], [0.74, -2.2], [0.8, -2.15], [0.9, -2.12], [1.04, -2.13], [1.16, -2.1], [1.25, -2.08]], 0.035],
    plan: [[[2.2, 0.85], [1.8, 0.9], [1.3, 0.92], [0.4, 0.905], [-1.2, 0.918], [-1.7, 0.91], [-2.2, 0.86]], 0.25],
    side: [[[0.24, 0.1], [0.32, 0.03], [0.42, 0.008], [0.6, 0], [0.78, 0.01], [0.9, 0.022], [0.94, 0.03], [1.06, 0.075], [1.16, 0.13]], 0.03],
    lift: [[[1.8, -0.06], [0.6, 0], [-1, 0.03], [-2, 0.05]], 0.3],
    crown: [[[2.1, 0.03], [1.7, 0.07], [1.1, 0.07], [0.7, 0.01], [-2.2, 0]], 0.2],
    bow: [0.36, 0.3, 3.2, 4], round: { front: 0.06, rear: 0.06, side: 0.045, nose: 0.04, tail: 0.03, floor: 0.04 },
    floor: [[[2.15, 0.33], [1.7, 0.3], [1, 0.285], [-1, 0.285], [-1.7, 0.33], [-2.2, 0.42]], 0.15],
    core: { x: 0.5, y: [0.5, 0.6, 0.72, 0.82, 0.9], z: [-1.72, 1.65] },
    bulges: [
      { view: 'side', hub: [1.35, 0.345, 0.44], depth: 0.02, soft: 0.05 }, { view: 'side', hub: [-1.35, 0.345, 0.44], depth: 0.024, soft: 0.05 },
      { view: 'side', shape: [[0.8, 0.47], [-0.75, 0.5], [-0.95, 0.72], [0.85, 0.62]], depth: -0.014, soft: 0.034 },
      { view: 'top', shape: [[-0.48, 2.1], [0.48, 2.1], [0.68, 1.2], [-0.68, 1.2]], depth: 0.016, soft: 0.034 },
      { view: 'rear', shape: [[-0.36, 0.77], [0.36, 0.77], [0.36, 0.925], [-0.36, 0.925]], depth: -0.022, soft: 0.012 },
    ],
  })
  w.shell('cabin', {
    ...OPEN,
    top: [[[1.35, 1.0], [1.0, 1.165], [0.25, 1.52], [0.0, 1.58], [-0.4, 1.608], [-0.9, 1.6], [-1.4, 1.56], [-1.8, 1.5], [-2.1, 1.44]], 0.1],
    rear: [[[1.0, -2.14], [1.15, -2.07], [1.44, -1.86], [1.49, -1.88], [1.56, -1.84]], 0.03],
    plan: [[[1.1, 0.8], [0.5, 0.815], [-1.2, 0.812], [-2.0, 0.77]], 0.2],
    side: [[[0.95, 0.12], [1.075, 0.03], [1.11, 0], [1.3, 0.075], [1.5, 0.18], [1.6, 0.26]], 0.03],
    lift: [[[0.8, 0], [-0.4, 0.015], [-1.6, 0.05]], 0.2],
    crown: [[[1, 0], [0.4, 0.015], [0, 0.04], [-1.6, 0.04]], 0.2],
    sweep: [[[1.1, 0.32], [0.35, 0.16], [0, 0.02], [-2, 0]], 0.15],
    bow: [0, 0.16, 2, 2.6], round: { front: 0.04, rear: 0.05, side: 0.055, nose: 0.02, tail: 0.03, floor: 0.01 },
    core: { x: 0.3, y: [1.05, 1.15, 1.24], z: [-1.5, -0.05] },
  }, true)
  w.cut('lower', 'front', [[-0.1, 0.94], [0.42, 0.935], [0.56, 0.86], [0.545, 0.7], [0.44, 0.5], [-0.1, 0.49]], 'grille', { step: 0.02, radius: 0.03 })
  w.cut('lower', 'front', [[0.6, 0.845], [0.66, 0.935], [0.8, 0.975], [0.92, 1.0], [0.9, 0.92], [0.8, 0.86], [0.7, 0.825]], 'lamp', { step: 0.02, radius: 0.018, limit: (_, y, z) => 1.6 - z + (0.99 - y) * 1.2 })
  w.cut('lower', 'front', [[0.66, 0.79], [0.86, 0.83], [0.85, 0.75], [0.72, 0.48], [0.64, 0.45]], 'pocket', { step: 0.02, radius: 0.02, limit: (_, __, z) => 1.74 - z })
  w.cut('lower', 'front', [[-0.1, 0.44], [0.5, 0.44], [0.62, 0.4], [0.5, 0.35], [-0.1, 0.34]], 'mouth', { step: 0.025, radius: 0.02 })
  w.cut('lower', 'rear', [[0.4, 1.02], [0.5, 1.105], [0.95, 1.13], [0.95, 0.93], [0.8, 0.79], [0.7, 0.8], [0.68, 0.95], [0.5, 0.965]], 'red', { step: 0.02, radius: 0.018, limit: (_, y, z) => z + 1.75 + Math.abs(y - 1.05) * 0.8 })
  w.cut('lower', 'rear', [[0.71, 0.82], [0.79, 0.81], [0.88, 0.93], [0.71, 0.95]], 'stop', { step: 0.02, radius: 0.01, from: ['red'] })
  w.cut('lower', 'rear', [[0.45, 0.985], [0.6, 0.975], [0.6, 1.01], [0.45, 1.02]], 'white', { step: 0.02, radius: 0.006, from: ['red'] })
  w.slice('lower', (_, y, z) => Math.max(y - 0.53 - Math.max(0, Math.abs(z) - 2.1), z + 1.72), 'skirt', ['paint'], 0.03)
  w.slice('lower', (_, y, z) => Math.max(y - 0.355, Math.abs(z) - 1.0), 'skirt', ['paint'], 0.05)
  arches(w, 'lower', [[1.35, 0.345], [-1.35, 0.345]], 0.4)
  w.emit('lower', 'paint', 'paint', { c: 0xffffff })
  w.emit('lower', 'skirt', 'trim', PLASTIC)
  w.emit('lower', 'grille', 'trim', { c: 0x060607, r: 0.9 }, { sink: 0.045, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'pocket', 'trim', { c: 0x0b0b0c, r: 0.7 }, { sink: 0.02, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'mouth', 'trim', { c: 0x0b0b0c, r: 0.8 }, { sink: 0.025, along: [0, 0, -1], wall: PLASTIC })
  w.emit('lower', 'lamp', 'glass', LENS)
  w.emit('lower', 'lamp', 'trim', DARKLAMP, { sink: 0.04, along: [0, 0, -1], wall: DARKLAMP })
  w.emit('lower', 'red', 'trim', RED)
  w.emit('lower', 'stop', 'trim', STOP)
  w.emit('lower', 'white', 'trim', WHITE)
  w.rail('lower', 'front', [[0.64, 0.87], [0.68, 0.925], [0.77, 0.95], [0.83, 0.965]], DAY, { w: 0.012, h: 0.008, lift: -0.014, step: 0.04 })
  w.bowl([0.71, 0.885, 1.96], 0.028, REFLECT, BULB, { turn: [0, 0.2, 0] })
  w.bowl([0.775, 0.905, 1.88], 0.028, REFLECT, BULB, { turn: [0, 0.3, 0] })
  w.rail('lower', 'front', [[0.835, 0.8], [0.8, 0.68], [0.7, 0.475]], DAY, { w: 0.016, h: 0.012, lift: -0.008, step: 0.05 })
  for (const y of [0.56, 0.61, 0.66, 0.71, 0.76]) w.rail('lower', 'front', [[0.655, y + 0.01], [0.7 + (y - 0.5) * 0.42, y + 0.02]], CHROME, { w: 0.008, h: 0.01, lift: -0.012 })
  for (const y of spread(0.535, 0.9, 7)) { const x = y > 0.86 ? 0.5 : y > 0.7 ? 0.535 : 0.44 + (y - 0.5) * 0.48; w.rail('lower', 'front', [[-x, y + 0.012], [0, y], [x, y + 0.012]], CHROME, { w: 0.014, h: 0.018, lift: -0.026, twin: false, step: 0.1, radius: 0.2 }) }
  w.rail('lower', 'front', [[0, 0.482], [0.445, 0.49], [0.555, 0.7], [0.575, 0.865], [0.43, 0.945]], CHROME, { w: 0.014, h: 0.01, step: 0.05, radius: 0.03 })
  w.rail('lower', 'front', [[0.46, 0.405], [0.6, 0.41], [0.76, 0.46]], CHROME, { w: 0.034, h: 0.012, step: 0.05 })
  w.rail('lower', 'rear', [[-0.56, 0.47], [0, 0.462], [0.56, 0.47]], SILVER, { w: 0.045, h: 0.014, twin: false })
  w.rail('lower', 'rear', [[0.45, 1.06], [0.8, 1.08]], { c: 0xd01c12, r: 0.1, l: LAMP.tail, g: 2.5 }, { w: 0.014, h: 0.003 })
  for (const y of [0.83, 0.86, 0.89, 0.92]) w.rail('lower', 'rear', [[0.715, y], [0.79 + (y - 0.83) * 0.7, y]], { c: 0x5a0705, r: 0.2 }, { w: 0.007, h: 0.003 })
  w.rail('lower', 'top', [[0, 2.13], [0.45, 2.07], [0.68, 1.9], [0.8, 1.6], [0.8, 1.1]], GAP, SEAM)
  w.rail('lower', 'side', [[0.8, 1.09], [0.86, 0.9], [0.86, 0.6], [0.82, 0.4], [-0.2, 0.4], [-0.215, 0.7], [-0.19, 1.11]], GAP, SEAM)
  w.rail('lower', 'side', [[-0.2, 0.4], [-0.78, 0.41], [-0.9, 0.55], [-1.03, 0.75], [-1.24, 0.96], [-1.26, 1.13]], GAP, { ...SEAM, radius: 0.09 })
  w.rail('lower', 'rear', [[0, 0.72], [0.6, 0.725], [0.655, 0.8], [0.66, 0.95], [0.64, 1.16]], GAP, SEAM)
  w.rail('lower', 'side', [[-1.72, 0.74], [-1.92, 0.755]], GAP, SEAM)
  handle(w, -0.05, 0.985)
  handle(w, -1.08, 1.01)
  glasshouse(w, [
    [[0.6, 1.12], [0.42, 1.255], [0.18, 1.4], [0.0, 1.465], [-0.24, 1.492], [-0.165, 1.13]],
    [[-0.29, 1.13], [-0.335, 1.498], [-0.7, 1.498], [-1.0, 1.48], [-1.09, 1.42], [-1.15, 1.155]],
    [[-1.205, 1.16], [-1.15, 1.42], [-1.22, 1.462], [-1.5, 1.42], [-1.68, 1.27], [-1.5, 1.175]]],
    [[-0.1, 1.2], [0.62, 1.2], [0.705, 1.23], [0.56, 1.49], [0.52, 1.515], [-0.1, 1.54]], [[-0.1, 1.2], [0.55, 1.2], [0.64, 1.25], [0.55, 1.425], [-0.1, 1.44]], { radius: 0.03 })
  w.rail('cabin', 'side', [[-0.23, 1.13], [-0.285, 1.495]], RUBBER, { w: 0.08, h: 0.003 })
  w.rail('cabin', 'side', [[-1.18, 1.16], [-1.12, 1.44]], RUBBER, { w: 0.05, h: 0.003 })
  w.rail('cabin', 'side', [[0.62, 1.102], [-0.2, 1.112], [-1.5, 1.155], [-1.72, 1.275], [-1.52, 1.437], [-1.2, 1.482]], CHROME, { w: 0.012, h: 0.008, radius: 0.05 })
  w.rail('cabin', 'top', [[0.56, 0.06], [0.585, -0.1], [0.59, -0.8], [0.57, -1.4], [0.545, -1.55]], SILVER, { w: 0.022, h: 0.035, step: 0.12 })
  w.lump([1.14, 0.05, 0.4], [0, 1.49, -1.83], { c: 0xffffff }, { power: 5, twin: false, to: 'paint', turn: [-0.1, 0, 0] })
  w.block([0.36, 0.014, 0.01], [0, 1.478, -2.026], STOP, { twin: false })
  mirror(w, [0.985, 1.19, 0.63], [0.23, 0.16, 0.14], 'paint', [0.82, 1.11, 0.66], true)
  wipers(w, 1.215, [[0.58, 0.62], [-0.05, 0.55]])
  w.rail('cabin', 'rear', [[-0.02, 1.195], [0.3, 1.24]], RUBBER, { w: 0.014, h: 0.014, lift: 0.012, twin: false })
  w.lump([0.04, 0.055, 0.16], [0, 1.6, -1.35], { c: 0xffffff }, { twin: false, power: 2, to: 'paint', detail: 0.8 })
  flaps(w, 0.79, [[1.35, 0.42], [-1.35, 0.42]], 0.2, 0.22)
  saloon(w, CABINS.jolion)
  w.badge('haval', 'front', 0, 0.875, 0.3, 0.05, 'lower', 0.004)
  w.badge('haval', 'rear', 0, 1.03, 0.5, 0.05, 'lower', 0.004)
  w.badge('jolion', 'rear', 0.55, 0.75, 0.16, 0.03)
  w.badge('plate', 'front', 0, 0.56, 0.52, 0.112, 'lower', 0.012)
  w.badge('plate', 'rear', 0, 0.845, 0.52, 0.112, 'lower', 0.012)
}


const SMUT = `
varying vec3 vSpot;
float grain(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 a = vec4(0.0, 57.0, 21.0, 78.0) + dot(i, vec3(1.0, 57.0, 21.0));
  vec4 l = fract(sin(a) * 43758.5453); vec4 r = fract(sin(a + 1.0) * 43758.5453);
  vec4 m = mix(l, r, f.x); vec2 n = mix(m.xz, m.yw, f.y); return mix(n.x, n.y, f.z); }
float grime(vec3 p){
  float n = grain(p * vec3(3.0, 1.6, 3.0)) * 0.6 + grain(p * vec3(31.0, 9.0, 31.0)) * 0.4;
  float low = 1.0 - smoothstep(0.3, 0.95, p.y + (n - 0.5) * 0.22);
  return clamp(low * low * (0.62 + n * 0.4) + 0.05 * n, 0.0, 0.92);
}`

const spot = (shader: { vertexShader: string; fragmentShader: string }) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${SMUT}`)
}

const coat = (color: number, clean: boolean) => {
  const material = new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.04 })
  if (clean) material.defines!.CLEAN = ''
  material.onBeforeCompile = (shader) => {
    spot(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dirt = grime(vSpot);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.185, 0.165), dirt);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, dirt); metalnessFactor *= 1.0 - dirt;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - dirt * 0.95;')
  }
  return material
}

type Lights = 'off' | 'on' | 'stop' | 'back'
const levels: Record<Lights, number[]> = { off: [0, 0, 0, 0, 0, 0, 0, 0], on: [0, 7, 3.2, 1.6, 0.35, 0, 0.6, 0], stop: [0, 7, 3.2, 1.9, 6, 0, 0.6, 0], back: [0, 7, 3.2, 1.6, 0.35, 3, 0.6, 0] }
const trim = (lights: Lights, clean: boolean) => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  if (clean) material.defines = { ...material.defines, CLEAN: '' }
  material.onBeforeCompile = (shader) => {
    spot(shader)
    shader.uniforms.glow = { value: levels[lights] }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSkin; uniform float glow[8];')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dirt = grime(vSpot) * (vSkin.z > 0.5 ? 0.35 : 0.8) * step(0.0, vSpot.y) * (1.0 - step(0.9, vSkin.x) * 0.85);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.135), dirt);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(vSkin.x, 0.95, dirt); metalnessFactor = vSkin.y * (1.0 - dirt);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vSkin.z > 0.5) totalEmissiveRadiance += vColor.rgb * glow[int(vSkin.z + 0.5)] * vSkin.w * (0.72 + 0.28 * sin(vSpot.x * 420.0) * sin(vSpot.y * 420.0)) * (1.0 - dirt);')
  }
  return material
}

const pane = (clean: boolean) => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false })
  if (clean) material.defines = { ...material.defines, CLEAN: '' }
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin; varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSkin;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = vSkin.x;')
      .replace('#include <opaque_fragment>', `
        vec3 sheen = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        diffuseColor.a = clamp(diffuseColor.a + max(sheen.r, max(sheen.g, sheen.b)), 0.0, 1.0);
        ${THREE.ShaderChunk.normal_fragment_maps.includes('snowCap') ? `#if !defined(CLEAN) && NUM_LIGHT_PROBE_GRIDS == 0
          diffuseColor.a = max(diffuseColor.a, snowCap);
        #endif` : ''}
        #include <opaque_fragment>`)
  }
  return material
}

const SHEET = [2048, 1024]
const marks: Record<string, [number, number, number, number]> = { dials: [0, 466, 396, 132], radio: [400, 466, 376, 132], ladaold: [0, 600, 256, 128], ladatext: [256, 600, 256, 60], samara: [512, 600, 340, 60], ladanew: [0, 740, 360, 200], ladawide: [860, 600, 900, 90], granta: [380, 740, 340, 70], vesta: [380, 820, 340, 70], niva: [380, 900, 340, 110], renault: [740, 740, 150, 200], logan: [900, 740, 300, 70], hyundai: [900, 820, 240, 130], solaris: [1160, 740, 360, 70], haval: [1160, 820, 420, 80], jolion: [1160, 910, 340, 70], gaz: [1600, 720, 160, 200], next: [1780, 720, 260, 70], gazelle: [1600, 930, 420, 80], blank: [1780, 800, 200, 90] }

function sheet() {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = SHEET
  const g = canvas.getContext('2d')!
  const pick = (list: string, n: number) => list[Math.floor(Math.abs(Math.sin(n * 91.7 + 3.1) * 9973)) % list.length]
  for (let i = 0; i < 16; i++) {
    const [x, y] = [(i % 4) * 512, Math.floor(i / 4) * 116]
    g.fillStyle = '#0b0b0b'
    g.fillRect(x, y, 512, 112)
    g.fillStyle = '#e9e9e4'
    g.beginPath()
    g.roundRect(x + 5, y + 5, 502, 102, 10)
    g.fill()
    g.strokeStyle = g.fillStyle = '#121212'
    g.lineWidth = 3
    g.beginPath()
    g.roundRect(x + 9, y + 9, 494, 94, 8)
    g.moveTo(x + 386, y + 9)
    g.lineTo(x + 386, y + 103)
    g.stroke()
    const letters = 'АВЕКМНОРСТУХ'
    const write = (text: string, cx: number, base: number, size: number, wide: number) => {
      g.save()
      g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`
      g.textAlign = 'center'
      g.translate(cx, base)
      g.scale(wide / g.measureText(text).width, 1)
      g.fillText(text, 0, 0)
      g.restore()
    }
    write(pick(letters, i * 7 + 1), x + 46, y + 88, 82, 46)
    for (let k = 0; k < 3; k++) write(pick('0123456789', i * 13 + k * 5 + 2), x + 108 + k * 56, y + 91, 104, 46)
    for (let k = 0; k < 2; k++) write(pick(letters, i * 17 + k * 11 + 4), x + 285 + k * 56, y + 88, 82, 46)
    const region = ['96', '66', '196', '96', '196', '66', '96', '196'][i % 8]
    write(region, x + 445, y + 68, 74, region.length * 30)
    write('RUS', x + 424, y + 96, 27, 48)
    ;['#ffffff', '#1c3f94', '#c8202f'].forEach((c, k) => { g.fillStyle = c; g.fillRect(x + 456, y + 76 + k * 7, 34, 7) })
  }
  const metal = (x: number, y: number, h: number) => {
    const fade = g.createLinearGradient(x, y, x, y + h)
    fade.addColorStop(0, '#ffffff')
    fade.addColorStop(0.5, '#a9adb1')
    fade.addColorStop(1, '#e2e4e6')
    return fade
  }
  const word = (name: string, text: string, font: string, gap = 0) => {
    const [x, y, w, h] = marks[name]
    g.save()
    g.font = font
    g.letterSpacing = `${gap}px`
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillStyle = metal(x, y, h)
    g.translate(x + w / 2, y + h / 2)
    g.scale(Math.min(1.6, (w - 8) / g.measureText(text).width), 1)
    g.fillText(text, gap / 2, 0)
    g.restore()
  }
  word('ladatext', 'LADA', 'italic 900 52px Arial')
  word('samara', 'SAMARA', '900 46px Arial')
  word('ladawide', 'LADA', '800 88px Arial', 150)
  word('granta', 'GRANTA', '900 58px Arial')
  word('vesta', 'VESTA', '900 58px Arial')
  word('niva', 'NIVA', 'italic 900 100px Arial')
  word('logan', 'LOGAN', '900 58px Arial')
  word('solaris', 'SOLARIS', '700 58px Arial')
  word('haval', 'HAVAL', '900 74px Arial', 34)
  word('jolion', 'JOLION', '800 58px Arial')
  word('next', 'NEXT', 'italic 900 60px Arial')
  word('gazelle', 'ГАЗель', 'italic 900 72px Arial')
  const ship = (name: string, ring: number) => {
    const [x, y, w, h] = marks[name]
    g.save()
    g.translate(x + w / 2, y + h / 2)
    g.fillStyle = metal(0, -h / 2, h)
    g.beginPath()
    g.ellipse(0, 0, w / 2 - 2, h / 2 - 2, 0, 0, TAU)
    g.fill()
    g.fillStyle = '#17191c'
    g.beginPath()
    g.ellipse(0, 0, w / 2 - ring, h / 2 - ring * 0.8, 0, 0, TAU)
    g.fill()
    g.scale(h / 200, h / 200)
    g.fillStyle = metal(0, -70, 140)
    g.beginPath()
    g.moveTo(-88, 30)
    g.bezierCurveTo(-60, 78, 50, 80, 96, 22)
    g.bezierCurveTo(60, 40, 10, 48, -22, 40)
    g.bezierCurveTo(-2, 8, 6, -28, 2, -66)
    g.bezierCurveTo(-34, -40, -52, -4, -54, 34)
    g.bezierCurveTo(-66, 36, -78, 34, -88, 30)
    g.fill()
    g.beginPath()
    g.moveTo(16, -66)
    g.bezierCurveTo(64, -66, 78, -20, 34, 26)
    g.lineTo(18, 30)
    g.bezierCurveTo(40, -10, 40, -40, 16, -50)
    g.fill()
    g.restore()
  }
  ship('ladaold', 12)
  ship('ladanew', 18)
  const at = (name: string, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = marks[name]
    g.save()
    g.translate(x + w / 2, y + h / 2)
    g.fillStyle = g.strokeStyle = metal(0, -h / 2, h)
    draw(w / 2 - 6, h / 2 - 6)
    g.restore()
  }
  at('renault', (w, h) => {
    g.lineWidth = 24
    g.lineJoin = 'miter'
    g.beginPath()
    g.moveTo(0, -h + 20); g.lineTo(w - 14, 0); g.lineTo(0, h - 20); g.lineTo(-w + 14, 0); g.closePath()
    g.stroke()
  })
  at('hyundai', (w, h) => {
    g.lineWidth = 13
    g.beginPath()
    g.ellipse(0, 0, w - 6, h - 6, 0, 0, TAU)
    g.stroke()
    g.lineWidth = 20
    g.beginPath()
    g.moveTo(-34, h * 0.72); g.bezierCurveTo(-50, 20, -40, -20, -46, -h * 0.68)
    g.moveTo(46, h * 0.68); g.bezierCurveTo(40, 20, 50, -20, 34, -h * 0.72)
    g.moveTo(-48, 12); g.bezierCurveTo(-10, 10, 10, -10, 48, -12)
    g.stroke()
  })
  at('gaz', (w, h) => {
    g.beginPath()
    g.moveTo(-w, -h); g.lineTo(w, -h); g.lineTo(w, h * 0.3); g.quadraticCurveTo(w * 0.8, h * 0.8, 0, h); g.quadraticCurveTo(-w * 0.8, h * 0.8, -w, h * 0.3); g.closePath()
    g.fill()
    g.fillStyle = '#20242a'
    g.beginPath()
    g.moveTo(-w + 12, -h + 12); g.lineTo(w - 12, -h + 12); g.lineTo(w - 12, h * 0.28); g.quadraticCurveTo(w * 0.7, h * 0.7, 0, h - 14); g.quadraticCurveTo(-w * 0.7, h * 0.7, -w + 12, h * 0.28); g.closePath()
    g.fill()
    g.fillStyle = metal(0, -h, h * 2)
    g.beginPath()
    g.moveTo(-w * 0.6, h * 0.45); g.quadraticCurveTo(-w * 0.2, h * 0.1, -w * 0.15, -h * 0.35); g.lineTo(-w * 0.45, -h * 0.75); g.lineTo(0, -h * 0.5); g.lineTo(w * 0.5, -h * 0.8); g.lineTo(w * 0.25, -h * 0.3); g.lineTo(w * 0.62, -h * 0.05); g.lineTo(w * 0.2, h * 0.05); g.quadraticCurveTo(w * 0.35, h * 0.4, w * 0.1, h * 0.68); g.closePath()
    g.fill()
  })
  const label = (text: string, x: number, y: number, size: number, color: string) => {
    g.font = `700 ${size}px Arial, sans-serif`
    g.fillStyle = color
    g.fillText(text, x, y)
  }
  at('dials', () => {
    g.fillStyle = '#0b0c0e'
    g.fillRect(-198, -66, 396, 132)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [cx, steps, each, needle] of [[-122, 9, 20, 0], [122, 8, 1, 0.13]]) {
      g.lineWidth = 3
      g.strokeStyle = '#8d959c'
      g.beginPath()
      g.arc(cx, 0, 61, 0, TAU)
      g.stroke()
      for (let i = 0; i <= steps * 2; i++) {
        const a = Math.PI * (0.75 + (1.5 * i) / (steps * 2))
        const [c, d] = [Math.cos(a), Math.sin(a)]
        g.lineWidth = i % 2 ? 2 : 4
        g.strokeStyle = each === 1 && i > 12 ? '#ff3b26' : '#f2f5f7'
        g.beginPath()
        g.moveTo(cx + c * 57, d * 57)
        g.lineTo(cx + c * (i % 2 ? 51 : 47), d * (i % 2 ? 51 : 47))
        g.stroke()
        if (i % 2 === 0) label(String((i / 2) * each), cx + c * 36, d * 36, each === 1 ? 15 : 12, '#f2f5f7')
      }
      const a = Math.PI * (0.75 + 1.5 * needle)
      g.lineWidth = 5
      g.strokeStyle = '#ff4a1f'
      g.beginPath()
      g.moveTo(cx - Math.cos(a) * 10, -Math.sin(a) * 10)
      g.lineTo(cx + Math.cos(a) * 48, Math.sin(a) * 48)
      g.stroke()
      g.fillStyle = '#25282b'
      g.beginPath()
      g.arc(cx, 0, 9, 0, TAU)
      g.fill()
    }
    label('км/ч', -122, 50, 12, '#aab2b8')
    label('x1000', 122, 50, 12, '#aab2b8')
    g.fillStyle = '#7fb4ff'
    g.fillRect(-50, 14, 100, 40)
    label('186 420', 0, 26, 19, '#0d1a2c')
    label('-14°C', 0, 44, 15, '#0d1a2c')
    label('F', 46, -38, 14, '#f2f5f7')
    label('E', -46, -38, 14, '#ff3b26')
    for (let i = 0; i < 7; i++) {
      g.fillStyle = i < 5 ? '#f2f5f7' : '#454b50'
      g.fillRect(-35 + i * 10.5, -44, 7, 12)
    }
    label('◄', -22, -10, 20, '#2fd05c')
    label('►', 22, -10, 20, '#2fd05c')
  })
  at('radio', () => {
    g.fillStyle = '#111214'
    g.fillRect(-188, -66, 376, 132)
    g.fillStyle = '#ffa648'
    g.fillRect(-116, -52, 232, 56)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    label('FM 102.5', 0, -23, 44, '#2a1200')
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#34383c'
      g.fillRect(-115 + i * 39, 16, 34, 34)
      label(String(i + 1), -98 + i * 39, 34, 21, '#ffc080')
    }
    for (const x of [-152, 152]) {
      g.fillStyle = '#5b6066'
      g.beginPath()
      g.arc(x, -14, 28, 0, TAU)
      g.fill()
      g.fillStyle = '#25282b'
      g.beginPath()
      g.arc(x, -14, 22, 0, TAU)
      g.fill()
      g.fillStyle = '#ffc080'
      g.fillRect(x - 2, -35, 4, 14)
    }
    label('VOL', -152, 32, 16, '#c9ced2')
    label('TUNE', 152, 32, 16, '#c9ced2')
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

const badges = (clean: boolean, map: THREE.Texture, glow: number) => {
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.42, metalness: 0.25, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.05 })
  if (clean) material.defines = { ...material.defines, CLEAN: '' }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glow = { value: glow }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vMapUv.y > 0.4155 && vMapUv.y < 0.5449) totalEmissiveRadiance += texture2D(map, vMapUv).rgb * glow;')
  }
  return material
}

type Built = { paint: THREE.BufferGeometry; trim: THREE.BufferGeometry; glass: THREE.BufferGeometry; snow: THREE.BufferGeometry; wheels: THREE.BufferGeometry[]; far: THREE.BufferGeometry[]; decals: Workshop['decals']; plates: Map<number, THREE.BufferGeometry> }
const cache = new Map<CarKind, Built>()
const rims: Record<CarKind, (w: Workshop, rear: boolean) => void> = {
  nine: (w) => { tyre(w, 0.285, 0.17, 0.168); rim(w, 0.168, 0.17, { kind: 'steel', spokes: 8, tone: { c: 0x8f9396, r: 0.42, m: 0.7 }, dark: RUBBER }) },
  sedan: (w) => { tyre(w, 0.295, 0.185, 0.182); rim(w, 0.182, 0.185, { kind: 'cover', spokes: 8, root: 0.62, tip: 0.5, tone: { c: 0xa3a7ab, r: 0.4, m: 0.55 } }) },
  suv: (w) => { tyre(w, 0.345, 0.185, 0.205); rim(w, 0.205, 0.185, { kind: 'steel', spokes: 12, tone: { c: 0x1b1c1e, r: 0.4, m: 0.4 }, dark: { c: 0x202123, r: 0.5 } }) },
  gazelle: (w, rear) => { tyre(w, 0.35, 0.2, 0.205); if (rear) w.turned([[0.2, -0.09], [0.335, -0.1], [0.35, -0.07], [0.35, 0.07], [0.335, 0.1], [0.2, 0.09]], [-0.235, 0, 0], { c: 0x18181a, r: 0.92 }, { seg: 18, twin: false, turn: [0, Math.PI / 2, 0] }); rim(w, 0.205, 0.2, { kind: rear ? 'dish' : 'hub', tone: { c: 0xa9adb0, r: 0.45, m: 0.5 } }) },
  vesta: (w) => { tyre(w, 0.316, 0.195, 0.195); rim(w, 0.195, 0.195, { kind: 'cover', spokes: 5, split: 0.3, bend: 0.08, root: 0.55, tip: 0.36, tone: { c: 0xb4b8bb, r: 0.32, m: 0.7 } }) },
  logan: (w) => { tyre(w, 0.305, 0.185, 0.182); rim(w, 0.182, 0.185, { kind: 'cover', spokes: 6, root: 0.9, tip: 0.62, tone: { c: 0xb0b4b7, r: 0.4, m: 0.55 } }) },
  solaris: (w) => { tyre(w, 0.305, 0.185, 0.19); rim(w, 0.19, 0.185, { kind: 'cover', spokes: 6, root: 0.7, tip: 0.66, bend: 0.05, tone: { c: 0xb0b4b8, r: 0.35, m: 0.65 } }) },
  jolion: (w) => { tyre(w, 0.345, 0.215, 0.222); rim(w, 0.222, 0.215, { kind: 'alloy', spokes: 5, split: 0.24, bend: 0.3, root: 0.5, tip: 0.26, tone: { c: 0xc4c8cb, r: 0.2, m: 0.95 } }) },
}

function blanket(near: Workshop) {
  const out = new Sheet()
  const bare = new Map([...near.skins].map(([name, skin]) => [name, new Skin(new Shell({ ...skin.shell.form, bulges: skin.shell.form.bulges?.filter((b) => b.view !== 'top') }), 2.2, true, skin.open)]))
  for (const [name, thick, steep] of [['lower', 0.062, 0.87], ['cabin', 0.08, 0.925]] as const) {
    const skin = bare.get(name)!
    const inner = bare.get(name === 'lower' ? 'cabin' : 'lower')!
    const level = (x: number, y: number, z: number) => Math.max((steep - skin.shell.normal([x, y, z])[1] + Math.sin(x * 7 + z * 9) * 0.015) * 0.6, 0.6 - y, name === 'lower' ? -0.02 - inner.shell.value(x, y + 0.02, z) : -9)
    skin.cut(level, 'snow', ['paint'], 0.14)
    const map = new Map<number, number>()
    const [p, tri] = [[] as number[], [] as number[]]
    for (let i = 0; i < skin.tri.length; i += 3) {
      if (skin.tag[i / 3] !== 'snow') continue
      const v = [skin.tri[i], skin.tri[i + 1], skin.tri[i + 2]]
      for (const k of v) if (!map.has(k)) { map.set(k, map.size); p.push(skin.p[k * 3], skin.p[k * 3 + 1], skin.p[k * 3 + 2]) }
      tri.push(...v.map((k) => map.get(k)!))
    }
    const deep = [...map.keys()].map((k) => clamp(-level(skin.p[k * 3], skin.p[k * 3 + 1], skin.p[k * 3 + 2]) / 0.03, 0.12, 1) ** 0.5)
    const uses = new Map<number, number>()
    for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const [a, b] = [tri[i + k], tri[i + ((k + 1) % 3)]]; const e = Math.min(a, b) * 1e6 + Math.max(a, b); uses.set(e, (uses.get(e) ?? 0) + 1) }
    const rim = new Set<number>()
    for (const [e, n] of uses) if (n === 1) for (const k of [Math.floor(e / 1e6), e % 1e6]) if (p[k * 3] > 1e-4) rim.add(k)
    for (let k = 0; k < p.length / 3; k++) p[k * 3 + 1] += rim.has(k) ? -0.006 : deep[k] * thick * (0.75 + 0.35 * Math.sin(p[k * 3] * 5 + p[k * 3 + 2] * 3.7) * Math.cos(p[k * 3 + 2] * 6))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setIndex(tri)
    g.computeVertexNormals()
    const n = [...g.getAttribute('normal').array]
    for (let k = 0; k < p.length / 3; k++) if (p[k * 3] < 1e-4) n[k * 3] = 0
    out.add(p, n, tri, { c: 0xffffff })
  }
  return out.build(true)
}

function build(kind: CarKind) {
  const cached = cache.get(kind)
  if (cached) return cached
  const [near, far] = [new Workshop(kind === 'gazelle' ? 1.5 : 1.22, CABINS[kind]), new Workshop(kind === 'gazelle' ? 5.2 : kind === 'jolion' ? 5.7 : 4.2)]
  const make = builders[kind] ?? builders.nine!
  make(near)
  make(far)
  const s = SPECS[kind]
  for (const z of [1, -1]) far.mesh(new THREE.CylinderGeometry(s.radius, s.radius, 0.19, 10).rotateZ(Math.PI / 2).translate(s.track, s.radius, z * s.axle), RUBBER), far.mesh(new THREE.CylinderGeometry(s.radius * 0.6, s.radius * 0.6, 0.2, 8).rotateZ(Math.PI / 2).translate(s.track, s.radius, z * s.axle), { c: 0x77797c, r: 0.5, m: 0.4 })
  for (const d of near.decals.filter((d) => d.name === 'plate')) far.mesh(new THREE.PlaneGeometry(d.w, d.h).applyMatrix4(d.quad), { c: 0xc9c9c4, r: 0.5 }, false)
  const wheels = [false, true].map((rear) => { const w = new Workshop(1.4); rims[kind](w, rear); return w.sheets.trim.build(false) })
  const built: Built = { paint: near.sheets.paint.build(true), trim: near.sheets.trim.build(false), glass: near.sheets.glass.build(false), snow: blanket(near), wheels, far: [far.sheets.paint.build(true), far.sheets.trim.build(false)], decals: near.decals, plates: new Map() }
  cache.set(kind, built)
  return built
}

function plates(built: Built, n: number) {
  if (!built.plates.has(n)) {
    const quads = built.decals.map((d) => {
      const g = new THREE.PlaneGeometry(d.w, d.h).applyMatrix4(d.quad)
      const [x, y, w, h] = d.name === 'plate' ? [(n % 4) * 512, Math.floor(n / 4) * 116, 512, 112] : marks[d.name]
      const uv = g.getAttribute('uv')
      for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET[0], 1 - (y + (1 - uv.getY(i)) * h) / SHEET[1])
      return g
    })
    built.plates.set(n, mergeGeometries(quads))
  }
  return built.plates.get(n)!
}

const once = <T>(make: () => T) => { let made: T | undefined; return () => (made ??= make()) }
const both = <T>(make: (clean: boolean) => T) => { const made = new Map<boolean, T>(); return (clean: boolean) => { if (!made.has(clean)) made.set(clean, make(clean)); return made.get(clean)! } }
const atlas = once(sheet)
const glassLook = both(pane)
const badgeLook = { off: both((clean) => badges(clean, atlas(), 0)), on: both((clean) => badges(clean, atlas(), 0.55)) }
const trims = new Map<string, THREE.MeshStandardMaterial>()
const trimLook = (lights: Lights, clean: boolean) => { const k = lights + clean; if (!trims.has(k)) trims.set(k, trim(lights, clean)); return trims.get(k)! }
const coats = new Map<string, THREE.MeshPhysicalMaterial>()
const paintLook = (color: number, clean: boolean) => { const k = `${color}${clean}`; if (!coats.has(k)) coats.set(k, coat(color, clean)); return coats.get(k)! }
const snowLook = once(() => new THREE.MeshStandardMaterial({ color: 0xc7d1e0, roughness: 0.95 }))
let serial = 0

const under = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const pool = new Uint8Array(64 * 64 * 4)
for (let i = 0; i < 4096; i++) {
  const [x, z] = [Math.abs((i % 64) / 31.5 - 1), Math.abs(Math.floor(i / 64) / 31.5 - 1)]
  pool[i * 4 + 3] = 215 * (1 - THREE.MathUtils.smoothstep(x, 0.5, 1)) * (1 - THREE.MathUtils.smoothstep(z, 0.72, 1))
}
const poolMap = new THREE.DataTexture(pool, 64, 64)
poolMap.magFilter = poolMap.minFilter = THREE.LinearFilter
poolMap.needsUpdate = true
const dusk = new THREE.MeshBasicMaterial({ map: poolMap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })

const herds = new Map<THREE.Object3D, Map<string, THREE.InstancedMesh>>()
const HERD = 90
const own = new THREE.Color()

export function herd(scene: THREE.Scene, cars: Car[], eye: THREE.Vector3, glow?: THREE.Vector3) {
  if (!herds.has(scene)) herds.set(scene, new Map())
  const flock = herds.get(scene)!
  for (const mesh of flock.values()) {
    mesh.count = 0
    mesh.castShadow = false
  }
  for (const car of cars) {
    if (car.group.parent !== scene) continue
    const gap = car.group.position.distanceTo(eye)
    car.group.visible = gap < 260
    car.near.visible = gap < (car.near.visible ? 45 : 42.3)
    if (!car.group.visible || car.near.visible) continue
    car.group.updateMatrix()
    for (const part of ['paint', 'trim']) {
      const key = `${car.kind}${part}${!car.snowy}${part === 'trim' ? car.lights : ''}`
      let mesh = flock.get(key)
      if (!mesh) {
        mesh = new THREE.InstancedMesh(build(car.kind).far[part === 'paint' ? 0 : 1], part === 'paint' ? paintLook(0xffffff, !car.snowy) : trimLook(car.lights, !car.snowy), HERD)
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        if (part === 'paint') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(HERD * 3), 3).setUsage(THREE.DynamicDrawUsage)
        mesh.frustumCulled = false
        mesh.receiveShadow = true
        mesh.count = 0
        flock.set(key, mesh)
        scene.add(mesh)
      }
      if (mesh.count === HERD) continue
      mesh.setMatrixAt(mesh.count, car.group.matrix)
      if (part === 'paint') mesh.setColorAt(mesh.count, own.set(car.color))
      if (glow && glow.distanceTo(car.group.position) < 50) mesh.castShadow = true
      mesh.count++
    }
  }
  for (const mesh of flock.values()) {
    mesh.visible = mesh.count > 0
    for (const part of [mesh.instanceMatrix, mesh.instanceColor]) {
      if (!part || !mesh.count) continue
      part.clearUpdateRanges()
      part.addUpdateRange(0, mesh.count * part.itemSize)
      part.needsUpdate = true
    }
  }
}

export type Banks = { at: (x: number, z: number) => number; press: (x: number, z: number, keep: number) => number }

export class Car {
  private trail: { x: number; z: number; run: number }[] = []
  private parts: THREE.Mesh[] = []
  lights: Lights = 'off'
  private idle = 0
  private plate: number
  private seen = new THREE.Vector3(1e6, 0, 0)
  private rested = false
  group = new THREE.Group()
  near = new THREE.Group()
  wheels: THREE.Group[] = []
  body: RAPIER.RigidBody | null = null
  vehicle: RAPIER.DynamicRayCastVehicleController | null = null
  pilot: { gas: number; turn: number } | null = null
  locked = false
  speed = 0
  steer = 0
  spin = 0
  slip = 0
  whirl = 0

  constructor(public kind: CarKind, public color: number, scene: THREE.Scene, public snowy = false) {
    const built = build(kind)
    const s = SPECS[kind]
    this.plate = Math.floor(Math.abs(Math.sin(++serial * 12.9898) * 43758.5453)) % 16
    const add = (shape: THREE.BufferGeometry, part: string, parent: THREE.Object3D, casts = false) => {
      const mesh = new THREE.Mesh(shape)
      mesh.name = part
      mesh.receiveShadow = part !== 'glass'
      mesh.castShadow = casts
      parent.add(mesh)
      this.parts.push(mesh)
      return mesh
    }
    const near = this.near
    add(built.paint, 'paint', near, true)
    add(built.trim, 'trim', near, true)
    add(plates(built, this.plate), 'badge', near)
    add(built.glass, 'glass', near).renderOrder = 1
    if (snowy) add(built.snow, 'snow', near)
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const wheel = new THREE.Group()
      wheel.position.set(x * s.track, s.radius, z * s.axle)
      if (x < 0) add(built.wheels[z > 0 ? 0 : 1], 'wheel', wheel, true).rotation.y = Math.PI
      else add(built.wheels[z > 0 ? 0 : 1], 'wheel', wheel, true)
      near.add(wheel)
      this.wheels.push(wheel)
    }
    const gloom = new THREE.Mesh(under, dusk)
    gloom.scale.set(s.width * 1.22, 1, s.length * 1.1)
    gloom.position.y = 0.035
    near.add(gloom)
    near.updateMatrixWorld = (force) => { if (near.visible) THREE.Group.prototype.updateMatrixWorld.call(near, force) }
    this.group.add(near)
    this.dress()
    scene.add(this.group)
  }

  private dress() {
    const clean = !this.snowy
    for (const mesh of this.parts) {
      if (mesh.name === 'paint') mesh.material = paintLook(this.color, clean)
      else if (mesh.name === 'glass') mesh.material = glassLook(clean)
      else if (mesh.name === 'badge') mesh.material = badgeLook[this.lights === 'off' ? 'off' : 'on'](clean)
      else if (mesh.name === 'snow') { mesh.material = snowLook(); mesh.visible = this.snowy }
      else mesh.material = trimLook(mesh.name === 'wheel' ? 'off' : this.lights, clean)
    }
  }

  private shine(lights: Lights) {
    if (lights === this.lights) return
    this.lights = lights
    for (const mesh of this.parts) {
      if (mesh.name === 'trim') mesh.material = trimLook(lights, !this.snowy)
      if (mesh.name === 'badge') mesh.material = badgeLook[lights === 'off' ? 'off' : 'on'](!this.snowy)
    }
  }

  brush() {
    this.snowy = false
    this.lights = 'on'
    this.idle = 0
    this.dress()
  }

  tracks(snow: Snow, reach: number, banks: Banks) {
    if (this.seen.distanceToSquared(this.group.position) < reach * reach * 0.06) return
    this.seen.copy(this.group.position)
    this.group.updateWorldMatrix(false, false)
    const s = SPECS[this.kind]
    const p = new THREE.Vector3()
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.group.quaternion)
    const way = Math.sign(this.speed) || 1
    this.wheels.forEach((wheel, i) => {
      p.copy(wheel.position).applyMatrix4(this.group.matrixWorld)
      const last = this.trail[i]
      const gap = last ? Math.hypot(p.x - last.x, p.z - last.z) : Infinity
      if (gap < reach) return
      const touching = !this.vehicle || this.vehicle.wheelIsInContact(i)
      const bank = gap < 4 ? banks.press(p.x, p.z, 0.2) : 0
      if (touching && gap < 4) snow.wheel(last.x, last.z, p.x, p.z, last.run, 1, bank > 0.08 ? 0.34 : 0.19)
      this.trail[i] = { x: p.x, z: p.z, run: last && gap < 4 ? last.run + gap : 0 }
      if (gap > 4 || reach > 0.3) return
      if (bank > 0.08) snow.burst(p.x, p.y + 0.05, p.z, forward.x * this.speed * 0.4, forward.z * this.speed * 0.4, Math.ceil(bank * (10 + Math.abs(this.speed) * 3)), 1 + Math.abs(this.speed) * 0.16)
      const fling = i > 1 ? this.slip * 1.6 + this.whirl * 2.4 : this.slip * 0.7
      if (touching && Math.abs(this.speed) + fling > 3) {
        const throwBack = -way * Math.min(5, Math.abs(this.speed) * 0.22 + this.whirl * 0.9)
        snow.puff(p.x + forward.x * throwBack * 0.12, p.y - 0.2, p.z + forward.z * throwBack * 0.12, forward.x * throwBack, forward.z * throwBack, Math.ceil(Math.abs(this.speed) * 0.35 + Math.min(9, fling)))
      }
    })
    const nose = s.length / 2 - 0.45
    p.set(0, 0.2, way * nose).applyMatrix4(this.group.matrixWorld)
    const last = this.trail[4]
    const gap = last ? Math.hypot(p.x - last.x, p.z - last.z) : Infinity
    if (gap < reach) return
    this.trail[4] = { x: p.x, z: p.z, run: 0 }
    const deep = Math.max(...[-0.4, 0, 0.4].map((k) => banks.at(p.x + forward.z * k * s.width, p.z - forward.x * k * s.width)))
    if (gap > 4 || deep < s.clearance * 0.7) return
    snow.wheel(last.x, last.z, p.x, p.z, 0, Math.min(0.85, 0.35 + deep), s.width * 0.86)
    for (const k of [-0.4, 0, 0.4]) banks.press(p.x + forward.z * k * s.width, p.z - forward.x * k * s.width, 0.5)
    if (reach < 0.3) snow.burst(p.x, p.y + 0.1, p.z, forward.x * this.speed * 0.6, forward.z * this.speed * 0.6, Math.ceil(deep * (14 + Math.abs(this.speed) * 4)), 1.4 + Math.abs(this.speed) * 0.2)
  }

  activate(world: RAPIER.World, x: number, z: number, yaw: number, y = height(x, z)) {
    const s = SPECS[this.kind]
    this.deactivate(world)
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + 0.64, z)
      .setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).setAngularDamping(1.1).setLinearDamping(0.05)
      .setAdditionalMassProperties(s.mass, { x: 0, y: -0.28, z: 0 }, { x: s.mass * 1.5, y: s.mass * 1.6, z: s.mass * 1.2 }, { x: 0, y: 0, z: 0, w: 1 }))
    for (const [y0, y1, wide, long, z] of [[s.clearance + 0.06, s.belt, s.width, s.length, s.shift], [s.belt - 0.1, s.tall, s.width * 0.8, s.house[1] - s.house[0], (s.house[1] + s.house[0]) / 2]]) {
      world.createCollider(RAPIER.ColliderDesc.roundCuboid(wide / 2 - 0.1, (y1 - y0) / 2 - 0.1, long / 2 - 0.1, 0.1)
        .setTranslation(0, (y0 + y1) / 2 - 0.62, z).setDensity(0.01).setFriction(0.1).setRestitution(0.1), this.body)
    }
    this.vehicle = world.createVehicleController(this.body)
    this.wheels.forEach((_, i) => {
      const v = this.vehicle!
      v.addWheel({ x: (i % 2 ? -1 : 1) * (s.width / 2 - 0.055), y: -0.1, z: (i < 2 ? 1 : -1) * s.axle }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.28, s.radius)
      v.setWheelSuspensionStiffness(i, 26)
      v.setWheelSuspensionCompression(i, 2.4)
      v.setWheelSuspensionRelaxation(i, 3.2)
      v.setWheelMaxSuspensionTravel(i, 0.22)
      v.setWheelFrictionSlip(i, 1)
      v.setWheelSideFrictionStiffness(i, 0.85)
    })
  }

  deactivate(world: RAPIER.World) {
    if (this.vehicle) world.removeVehicleController(this.vehicle)
    if (this.body) world.removeRigidBody(this.body)
    this.vehicle = this.body = null
    this.rested = false
  }

  drive(dt: number, gas: number, turn: number, handbrake: boolean, banks: Banks) {
    const v = this.vehicle
    if (!v) return
    const s = SPECS[this.kind]
    const q = this.body!.rotation()
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w))
    const flow = this.body!.linvel() as THREE.Vector3
    this.speed = ahead.dot(flow)
    const pace = Math.abs(this.speed)
    const aside = flow.x * ahead.z - flow.z * ahead.x
    this.slip = Math.abs(aside)
    const drift = this.speed > 2.5 ? Math.atan2(aside, this.speed) : 0
    const sliding = THREE.MathUtils.smoothstep(Math.abs(drift), 0.1, 0.3)
    this.whirl += ((gas > 0 ? gas * (sliding * 2.2 + Math.max(0, 1 - pace / 5) * 1.6) : 0) - this.whirl) * Math.min(1, dt * 6)
    const limit = 0.62 / (1 + pace * 0.055) + sliding * 0.3
    const aim = THREE.MathUtils.clamp(turn * limit + drift * sliding * 0.62, -0.72, 0.72)
    this.steer += (aim - this.steer) * Math.min(1, dt * (7 + sliding * 4))
    const opposite = gas !== 0 && Math.sign(gas) !== Math.sign(this.speed) && pace > 1.2
    const fade = Math.max(0, 1 - pace / (gas < 0 ? 9 : s.top))
    const loose = handbrake ? 0.28 : 0.86 - sliding * (gas > 0 ? 0.46 : 0.1) - (gas > 0 && turn && pace > 6 ? 0.18 : 0)
    let drag = 0
    for (let i = 0; i < 4; i++) {
      v.setWheelSteering(i, i < 2 ? this.steer : 0)
      v.setWheelEngineForce(i, opposite || (handbrake && i > 1) ? 0 : gas * s.force * (i > 1 ? 0.36 : 0.2) * fade)
      v.setWheelBrake(i, handbrake && i > 1 ? s.mass * 0.026 : opposite ? s.mass * 0.016 : gas === 0 ? s.mass * 0.0012 : 0)
      v.setWheelFrictionSlip(i, i < 2 ? 1.06 - (gas > 0 ? sliding * 0.4 : 0) : loose)
      const spot = this.wheels[i].position.clone().setZ(this.wheels[i].position.z + Math.sign(this.speed) * 0.3).applyQuaternion(this.group.quaternion).add(this.group.position)
      const bank = pace > 0.4 ? banks.at(spot.x, spot.z) : 0
      if (bank < 0.06) continue
      drag += bank
      this.body!.applyImpulseAtPoint({ x: 0, y: s.mass * 9.8 * Math.min(0.34, bank * 0.8) * dt, z: 0 }, spot, true)
    }
    if (drag) {
      const slow = Math.min(0.5, drag * (0.5 + pace * 0.07) * dt) * s.mass
      this.body!.applyImpulse({ x: -flow.x * slow, y: 0, z: -flow.z * slow }, true)
    }
    if (sliding && gas > 0 && !opposite) {
      const push = (s.force * 0.85 * sliding * fade * dt) / Math.max(1, Math.hypot(flow.x, flow.z))
      this.body!.applyImpulse({ x: flow.x * push, y: 0, z: flow.z * push }, true)
    }
    if (sliding && pace > 2.5) {
      const whip = this.body!.angvel().y
      const into = -turn * Math.sign(drift)
      const hold = gas > 0 ? Math.sign(drift) * (into < 0 ? 0 : 0.28 + into * 0.42) : 0
      const wanted = THREE.MathUtils.clamp((drift - hold) * 3.2, -2, 2) + (gas > 0 ? -Math.sign(drift) * Math.max(0, into) * 0.45 : 0)
      const share = gas > 0 ? 4.5 : Math.abs(drift) > 0.8 ? 3 : 0
      this.body!.applyTorqueImpulse({ x: 0, y: (wanted - whip) * s.mass * 1.6 * share * sliding * dt, z: 0 }, true)
    }
    if (gas !== 0 || turn !== 0) this.body!.wakeUp()
    this.idle = gas === 0 && turn === 0 && handbrake && Math.abs(this.speed) < 0.3 ? this.idle + dt : 0
    if (this.idle > 1.2) this.shine('off')
    else if (this.lights !== 'off' || gas !== 0) this.shine(gas < 0 && this.speed < 0.8 ? 'back' : opposite || handbrake ? 'stop' : 'on')
    v.updateVehicle(dt, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS | RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC)
  }

  sync() {
    if (!this.body || !this.vehicle) return
    const still = this.body.isSleeping()
    if (still && this.rested) return
    this.rested = still
    const p = this.body.translation()
    const r = this.body.rotation()
    this.group.quaternion.set(r.x, r.y, r.z, r.w)
    const s = SPECS[this.kind]
    const rise = 0.334 - s.radius
    this.group.position.set(p.x, p.y, p.z).add(new THREE.Vector3(0, rise - 0.62, 0).applyQuaternion(this.group.quaternion))
    this.wheels.forEach((wheel, i) => {
      wheel.position.y = 0.52 - rise - (this.vehicle!.wheelSuspensionLength(i) ?? 0.28)
      wheel.rotation.set(this.vehicle!.wheelRotation(i) ?? 0, this.vehicle!.wheelSteering(i) ?? 0, 0, 'YXZ')
    })
  }

  pose(x: number, y: number, z: number, yaw: number, speed: number, dt: number) {
    this.shine(speed < 0.3 || speed < this.speed - dt * 0.8 ? 'stop' : 'on')
    this.speed = speed
    this.spin += (speed * dt) / SPECS[this.kind].radius
    this.group.position.set(x, y, z)
    const [fx, fz] = [Math.sin(yaw) * 1.3, Math.cos(yaw) * 1.3]
    this.group.rotation.set(-slope(x, z, fx, fz), yaw, -slope(x, z, -fz, fx), 'YXZ')
    this.wheels.forEach((wheel) => { wheel.rotation.x = this.spin })
  }
}
