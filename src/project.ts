import map from './map.json'
import land from './land.json'
import route from './trolley.json'
import trees from './trees.json'
import { ACROSS } from './across'
import { within } from './terrain'

export type StreetEdit = { lanes?: number; lane?: number; bike?: boolean; bus?: boolean }
export type CrossEdit = { x: number; z: number; gone?: boolean; raised?: boolean; narrow?: boolean; isle?: boolean; light?: boolean }
export type NodeEdit = { light?: boolean; ring?: boolean }
export type Project = { name: string; streets: Record<string, StreetEdit>; crossings: CrossEdit[]; nodes: Record<string, NodeEdit>; stops: string[] }

export type Street = {
  kind: string; name: string; width: number; oneway: boolean; pts: number[][]
  /** Carriageway width at each point, set where the street narrows at a crossing */
  widths?: number[]
  /** Cleared like a main street whatever its width */
  main?: boolean
  /** Car lanes in both directions together, bus lanes included */
  lanes?: number
  /** Width of one car lane, metres */
  lane?: number
  bike?: boolean
  bus?: boolean
  ring?: boolean
}
export type Block = { id: string; name: string; kind: string; width: number; oneway: boolean; pts: number[][]; len: number; inside: boolean }
export type Node = { id: string; x: number; z: number; pts: number[][]; name: string; light: boolean; inside: boolean }
export type Crossing = { x: number; z: number; d: number[]; block: string; s: number; width: number; full: number; raised: boolean; narrow: boolean; isle: number; light: boolean; auto: boolean; base: boolean }
export type Strip = { kind: 'crossing' | 'stop' | 'bulb'; pts: number[][]; flat: number; ramp: number; from: number; to: number; tall: number; x: number; z: number; r: number }
export type Ring = { id: string; x: number; z: number; r: number; width: number; arms: number[][] }
export type Stop = { id: string; x: number; z: number; face: number; name: string; block: string; s: number }

export const DRIVE = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified']
export const BIKE = 1.5
export const BUFFER = 0.4
const RANK = ['unclassified', 'residential', 'tertiary', 'secondary', 'primary']
export const SHELTERS: [number, number, number, string][] = [
  [14.5, 183.5, 0.935, 'ДК Химмаш'], [107.7, 110.3, -2.7, 'ДК Химмаш'], [414.1, -1.3, -2.85, 'Бородина'], [519.7, -79.5, 0.38, 'Бородина'], [743.6, -165.4, 0.39, 'Инженерная'],
  [-133, 361, 2.2, 'Орденоносцев'], [-62.9, 487.1, -1.2, 'Улица Косарева'], [-319.6, 805.6, -2.5, 'Улица Димитрова'], [-426, 795.8, -0.4, 'Улица Димитрова'], [-316.3, 872.8, 2.63, 'Улица Димитрова'],
  [331.4, 501.1, 0.12, 'Библиотека № 3'], [459.2, 510.5, 2.9, 'Школа № 105'],
]

export const base = {
  roads: map.roads.map((r) => ({ ...r })) as Street[],
  points: land.points.map((p) => [...p]) as [string, number, number, string, number?][],
  line: route.line.map((p) => [...p]),
  lanes: [...route.lanes],
}
for (const pts of ACROSS) for (const [i, b] of pts.slice(1).entries()) for (const road of base.roads.filter((r) => r.name === 'Инженерная улица')) for (const [k, d] of road.pts.slice(1).entries()) {
  const [a, c] = [pts[i], road.pts[k]]
  const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]]
  const turned = ux * vz - uz * vx
  const [t, q] = [((c[0] - a[0]) * vz - (c[1] - a[1]) * vx) / turned, ((c[0] - a[0]) * uz - (c[1] - a[1]) * ux) / turned]
  if (t >= 0 && t < 1 && q >= 0 && q < 1) base.points.push(['crossing', a[0] + ux * t, a[1] + uz * t, ''])
}

const long = (pts: number[][]) => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
export function along(pts: number[][], s: number) {
  let left = Math.max(0, s)
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len > 0 && (left <= len || i === pts.length - 1)) {
      const t = Math.min(1, left / len)
      return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, d: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] }
    }
    left -= len
  }
  return { x: pts[0][0], z: pts[0][1], d: [1, 0] }
}
export function foot(pts: number[][], x: number, z: number) {
  let [gap, s, from] = [Infinity, 0, 0]
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len === 0) continue
    const t = Math.max(0, Math.min(len, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / len))
    const far = Math.hypot(a[0] + ((b[0] - a[0]) * t) / len - x, a[1] + ((b[1] - a[1]) * t) / len - z)
    if (far < gap) [gap, s] = [far, from + t]
    from += len
  }
  return { gap, s }
}

const degree = new Map<string, number>()
const drive = base.roads.filter((r) => DRIVE.includes(r.kind))
for (const r of drive) r.pts.forEach((p, i) => degree.set(p.join(), (degree.get(p.join()) ?? 0) + (i && i < r.pts.length - 1 ? 2 : 1)))

type Piece = { road: Street; from: number; to: number; block: string }
const pieces: Piece[] = []
for (const road of drive) {
  let from = 0
  for (let i = 1; i < road.pts.length; i++) {
    if (i < road.pts.length - 1 && degree.get(road.pts[i].join())! < 3) continue
    pieces.push({ road, from, to: i, block: '' })
    from = i
  }
}
export const blocks: Block[] = []
{
  const left = new Set(pieces)
  for (const first of pieces) {
    if (!left.delete(first)) continue
    const chain = [first]
    let pts = first.road.pts.slice(first.from, first.to + 1)
    for (let grown = true; grown;) {
      grown = false
      for (const next of left) {
        const add = next.road.pts.slice(next.from, next.to + 1)
        const [head, tail, start, end] = [pts[0], pts.at(-1)!, add[0], add.at(-1)!].map((p) => p.join())
        if (next.road.name !== first.road.name || next.road.oneway !== first.road.oneway || next.road.width !== first.road.width) continue
        if (tail === start && degree.get(tail) === 2) pts = [...pts, ...add.slice(1)]
        else if (head === end && degree.get(head) === 2) pts = [...add, ...pts.slice(1)]
        else if (!first.road.oneway && tail === end && degree.get(tail) === 2) pts = [...pts, ...add.reverse().slice(1)]
        else if (!first.road.oneway && head === start && degree.get(head) === 2) pts = [...add.reverse(), ...pts.slice(1)]
        else continue
        left.delete(next)
        chain.push(next)
        grown = true
        break
      }
    }
    const len = long(pts)
    const mid = along(pts, len / 2)
    const id = `${Math.round(mid.x)}_${Math.round(mid.z)}`
    for (const piece of chain) piece.block = id
    blocks.push({ id, name: first.road.name, kind: first.road.kind, width: first.road.width, oneway: first.road.oneway, pts, len, inside: within(mid.x, mid.z, 10) })
  }
}

export const nodes: Node[] = []
{
  const spots = [...degree].filter(([, n]) => n > 2).map(([key]) => key.split(',').map(Number))
  while (spots.length) {
    const group = [spots.pop()!]
    for (let i = 0; i < group.length; i++) for (let k = spots.length - 1; k >= 0; k--) if (Math.hypot(spots[k][0] - group[i][0], spots[k][1] - group[i][1]) < 24) group.push(...spots.splice(k, 1))
    const [x, z] = [0, 1].map((k) => group.reduce((sum, p) => sum + p[k], 0) / group.length)
    const names = [...new Set(drive.filter((r) => r.pts.some((p) => group.some((g) => g[0] === p[0] && g[1] === p[1]))).sort((a, b) => RANK.indexOf(b.kind) - RANK.indexOf(a.kind)).map((r) => r.name).filter(Boolean))]
    nodes.push({
      id: `${Math.round(x)}_${Math.round(z)}`, x, z, pts: group, name: names.slice(0, 2).join(' и ') || 'Перекрёсток', inside: within(x, z, 30),
      light: base.points.some(([kind, px, pz]) => kind === 'traffic_signals' && group.some((g) => Math.hypot(g[0] - px, g[1] - pz) < 20)),
    })
  }
}

const nearest = (x: number, z: number, reach: number) => blocks.map((block) => ({ block, ...foot(block.pts, x, z) })).filter(({ gap }) => gap < reach).sort((a, b) => a.gap - b.gap)[0]
export const crossings: { x: number; z: number; block: string; s: number; light: boolean }[] = []
for (const [kind, px, pz] of base.points) {
  const hit = kind === 'crossing' && nearest(px, pz, 6)
  if (!hit) continue
  const { x, z } = along(hit.block.pts, hit.s)
  if (!within(x, z, 8) || crossings.some((c) => Math.hypot(c.x - x, c.z - z) < 5)) continue
  crossings.push({ x, z, block: hit.block.id, s: hit.s, light: base.points.some(([k, sx, sz]) => k === 'traffic_signals' && Math.hypot(sx - x, sz - z) < 12 && !nodes.some((n) => n.pts.some((g) => Math.hypot(g[0] - sx, g[1] - sz) < 20))) })
}
export const stops: Stop[] = SHELTERS.flatMap(([x, z, face, name]) => {
  const hit = nearest(x, z, 16)
  return hit ? [{ id: `${Math.round(x)}_${Math.round(z)}`, x, z, face, name, block: hit.block.id, s: hit.s }] : []
})

export const empty = (name = 'Мой проект'): Project => ({ name, streets: {}, crossings: [], nodes: {}, stops: [] })
export const blank = (p: Project) => !Object.keys(p.streets).length && !p.crossings.length && !Object.keys(p.nodes).length && !p.stops.length
export const minWidth = (r: { lanes: number; lane: number; bike: boolean }) => r.lanes * r.lane + (r.bike ? 2 * (BIKE + BUFFER) : 0)

export function shapeOf(block: Block, edit: StreetEdit | undefined) {
  const lanes = edit?.lanes ?? 2
  const lane = edit?.lane ?? block.width / 2
  const [bike, bus] = [!!edit?.bike, !!edit?.bus]
  return { lanes, lane, bike, bus, oneway: block.oneway, width: edit ? minWidth({ lanes, lane, bike }) : block.width }
}

const rooms = new Map<string, number>()
export function roomFor(block: Block) {
  if (rooms.has(block.id)) return rooms.get(block.id)!
  let half = 12
  const others = blocks.filter((b) => b !== block && b.inside)
  for (let s = 6; s < Math.max(7, block.len - 6); s += 4) {
    const p = along(block.pts, s)
    for (const { pts } of map.buildings) {
      if (Math.hypot(pts[0][0] - p.x, pts[0][1] - p.z) > 160) continue
      half = Math.min(half, foot([...pts, pts[0]], p.x, p.z).gap - 2.4)
    }
    for (const [x, z] of [...SHELTERS, [849.3, -315.6], [514.5, -743.5]] as number[][]) if (Math.hypot(x - p.x, z - p.z) < 18) half = Math.min(half, Math.hypot(x - p.x, z - p.z) - 1.6)
    for (const b of others) {
      const hit = foot(b.pts, p.x, p.z)
      if (hit.gap > 20 || hit.s < 14 || hit.s > b.len - 14 || s < 14 || s > block.len - 14) continue
      const q = along(b.pts, hit.s)
      if (Math.abs(q.d[0] * p.d[0] + q.d[1] * p.d[1]) > 0.8) half = Math.min(half, hit.gap - b.width / 2 - 1.2)
    }
  }
  const room = Math.max(block.width, Math.floor(half * 20) / 10)
  rooms.set(block.id, room)
  return room
}

const circles = new Map<string, { r: number; width: number } | null>()
export function ringFor(node: Node) {
  if (circles.has(node.id)) return circles.get(node.id)!
  const spread = Math.max(...node.pts.map((p) => Math.hypot(p[0] - node.x, p[1] - node.z)))
  const arms = drive.filter((r) => foot(r.pts, node.x, node.z).gap < spread + 2)
  const major = arms.some((r) => r.width >= 8) || base.line.some((p) => Math.hypot(p[0] - node.x, p[1] - node.z) < spread + 3)
  const width = major ? 7 : 6
  const wall = Math.min(...map.buildings.filter(({ pts }) => Math.hypot(pts[0][0] - node.x, pts[0][1] - node.z) < 200).map(({ pts }) => foot([...pts, pts[0]], node.x, node.z).gap), 99)
  const shelter = Math.min(...SHELTERS.map(([x, z]) => Math.hypot(x - node.x, z - node.z)), 99)
  const other = Math.min(...nodes.filter((n) => n !== node).map((n) => Math.min(...n.pts.map((p) => Math.hypot(p[0] - node.x, p[1] - node.z)))), 99)
  const most = Math.min(major ? 17 : 12, wall - width / 2 - 2.5, shelter - width / 2 - 3, other - width / 2 - 9)
  const least = Math.max(major ? 12.5 : 9, spread + 2)
  const found = most >= least ? { r: Math.round(Math.max(least, Math.min(most, major ? 15 : 11)) * 10) / 10, width } : null
  circles.set(node.id, found)
  return found
}

export function carLanes(r: { lanes?: number; lane?: number; bike?: boolean; bus?: boolean; oneway: boolean; width: number; ring?: boolean }) {
  if (!r.lanes || !r.lane) return { cars: [r.oneway ? 0 : r.width * 0.25], bus: r.oneway ? 0 : r.width * 0.25 }
  const count = r.oneway ? r.lanes : Math.floor(r.lanes / 2)
  const start = r.oneway ? (-r.lanes * r.lane) / 2 : 0
  const all = Array.from({ length: count }, (_, i) => start + (i + 0.5) * r.lane!)
  return { cars: r.bus && all.length > 1 ? all.slice(0, -1) : all, bus: all.at(-1)! }
}

export function design(p: Project) {
  const rings: Ring[] = nodes.flatMap((n) => {
    const size = p.nodes[n.id]?.ring && ringFor(n)
    return size ? [{ id: n.id, x: n.x, z: n.z, ...size, arms: [] }] : []
  })
  const byId = new Map(blocks.map((b) => [b.id, b]))
  const list: Crossing[] = crossings.map((c) => ({ ...c, base: true, auto: false, raised: false, narrow: false, isle: 0, width: 0, full: 0, d: [1, 0] }))
  for (const e of p.crossings) {
    let c = list.find((o) => Math.hypot(o.x - e.x, o.z - e.z) < 3)
    if (e.gone) {
      if (c) list.splice(list.indexOf(c), 1)
      continue
    }
    if (!c) {
      const hit = nearest(e.x, e.z, 8)
      if (!hit || !within(e.x, e.z, 8)) continue
      c = { ...along(hit.block.pts, hit.s), block: hit.block.id, s: hit.s, light: false, base: false, auto: false, raised: false, narrow: false, isle: 0, width: 0, full: 0 }
      list.push(c)
    }
    Object.assign(c, { raised: !!e.raised, narrow: !!e.narrow, isle: e.isle ? 2 : 0, light: e.light ?? c.light })
  }
  for (const c of list) {
    const block = byId.get(c.block)!
    const shape = shapeOf(block, p.streets[c.block])
    c.d = along(block.pts, c.s).d
    c.full = shape.width
    if (shape.oneway || shape.width < 7) c.isle = 0
    if (c.isle) c.isle = Math.min(2, Math.round((shape.width - 5.6) * 10) / 10)
    if (shape.bike || shape.lanes > 2) c.narrow = false
    const least = shape.oneway ? (block.kind === 'residential' ? 4 : 6) : (block.kind === 'residential' ? 5.5 : 6.2) + c.isle
    if (least > shape.width - 0.8) c.narrow = false
    c.width = c.narrow ? least : shape.width
  }

  const roads: Street[] = []
  const inRing = (x: number, z: number, more = 0) => rings.find((r) => Math.hypot(r.x - x, r.z - z) < r.r + more)
  const clip = (r: Street, ring: Ring, reach: number, arm: boolean) => {
    const out: Street[] = []
    let [pts, widths] = [[] as number[][], [] as number[]]
    const close = () => {
      if (pts.length > 1 && long(pts) > 2.5) out.push({ ...r, pts, ...(r.widths ? { widths } : {}) })
      ;[pts, widths] = [[], []]
    }
    const far = (q: number[]) => Math.hypot(q[0] - ring.x, q[1] - ring.z) - reach
    r.pts.forEach((b, i) => {
      const w = r.widths?.[i] ?? r.width
      if (i) {
        const a = r.pts[i - 1]
        const [dx, dz, ex, ez] = [b[0] - a[0], b[1] - a[1], a[0] - ring.x, a[1] - ring.z]
        const [A, B, C] = [dx * dx + dz * dz, 2 * (dx * ex + dz * ez), ex * ex + ez * ez - reach * reach]
        const D = B * B - 4 * A * C
        if (A > 0 && D > 0) for (const t of [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)]) {
          if (t <= 0 || t >= 1) continue
          const cut = [a[0] + dx * t, a[1] + dz * t]
          if (arm) ring.arms.push(cut)
          const leaving = pts.length > 0
          pts.push(cut)
          widths.push(w)
          if (leaving) close()
        }
      }
      if (far(b) >= 0) {
        pts.push(b)
        widths.push(w)
      } else if (pts.length > 1) close()
    })
    close()
    return out
  }
  for (const road of base.roads) {
    let parts: Street[] = [road]
    if (DRIVE.includes(road.kind)) {
      const own = pieces.filter((q) => q.road === road)
      const touched = (id: string) => !!p.streets[id] || list.some((c) => c.block === id && c.narrow)
      if (own.some((q) => touched(q.block))) {
        parts = []
        let from = 0
        for (const q of own) {
          if (!touched(q.block)) continue
          if (q.from > from) parts.push({ ...road, pts: road.pts.slice(from, q.from + 1) })
          from = q.to
          const block = byId.get(q.block)!
          const shape = shapeOf(block, p.streets[q.block])
          let pts = road.pts.slice(q.from, q.to + 1)
          let widths: number[] | undefined
          const tight = list.filter((c) => c.block === q.block && c.narrow)
          if (tight.length) {
            const rows: number[][] = []
            for (let i = 1; i < pts.length; i++) {
              const [a, b] = [pts[i - 1], pts[i]]
              const len = Math.hypot(b[0] - a[0], b[1] - a[1])
              if (i === 1) rows.push(a)
              const marks = tight.flatMap((c) => {
                const s = ((c.x - a[0]) * (b[0] - a[0]) + (c.z - a[1]) * (b[1] - a[1])) / len
                return Array.from({ length: 25 }, (_, k) => s - 12 + k)
              }).filter((s) => s > 0.3 && s < len - 0.3).sort((m, n) => m - n).filter((s, k, all) => !k || s - all[k - 1] > 0.05)
              for (const s of marks) rows.push([a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len])
              rows.push(b)
            }
            pts = rows
            widths = pts.map(([x, z]) => tight.reduce((w, c) => {
              const far = Math.max(0, Math.min(1, (Math.hypot(x - c.x, z - c.z) - 4.5) / 4))
              return Math.min(w, c.width + (shape.width - c.width) * far * far * (3 - 2 * far))
            }, shape.width))
          }
          parts.push({ ...road, pts, width: shape.width, main: road.width >= 8, ...(widths ? { widths } : {}), ...(p.streets[q.block] ? { lanes: shape.lanes, lane: shape.lane, bike: shape.bike, bus: shape.bus } : {}) })
        }
        if (from < road.pts.length - 1) parts.push({ ...road, pts: road.pts.slice(from) })
      }
    }
    for (const ring of rings) {
      const arm = DRIVE.includes(road.kind) || road.kind === 'service'
      parts = parts.flatMap((part) => (foot(part.pts, ring.x, ring.z).gap < ring.r + ring.width ? clip(part, ring, arm ? ring.r : ring.r + ring.width / 2 + 0.6, arm) : [part]))
    }
    roads.push(...parts)
  }
  for (const ring of rings) {
    const near = nodes.find((n) => n.id === ring.id)!
    const kind = drive.filter((r) => foot(r.pts, near.x, near.z).gap < ring.r).map((r) => r.kind).sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0]
    const turns = ring.arms.map(([x, z]) => Math.atan2(z - ring.z, x - ring.x))
    const pts = [...turns.map((a, i) => ({ a, p: ring.arms[i] })), ...Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2 - Math.PI)
      .filter((a) => !turns.some((t) => Math.abs(Math.atan2(Math.sin(t - a), Math.cos(t - a))) < 0.07)).map((a) => ({ a, p: [ring.x + Math.cos(a) * ring.r, ring.z + Math.sin(a) * ring.r] }))].sort((m, n) => n.a - m.a).map(({ p: q }) => q)
    roads.push({ kind, name: '', width: ring.width, oneway: true, ring: true, main: true, pts: [...pts, pts[0]] })

    const arms = roads.filter((r) => DRIVE.includes(r.kind) && !r.ring && ring.arms.some((a) => [r.pts[0], r.pts.at(-1)!].some((e) => e[0] === a[0] && e[1] === a[1])))
    for (let k = list.length - 1; k >= 0; k--) if (Math.hypot(list[k].x - ring.x, list[k].z - ring.z) < ring.r + ring.width / 2 + 9) list.splice(k, 1)
    const reach = ring.r + ring.width / 2 + 4
    const gates: { a: number; wide: number }[] = []
    for (const r of arms) for (const pts of [r.pts, [...r.pts].reverse()]) {
      if (!ring.arms.some((a) => a[0] === pts[0][0] && a[1] === pts[0][1]) || long(pts) < 14) continue
      const at = along(pts, reach - ring.r)
      const hit = nearest(at.x, at.z, 4)
      gates.push({ a: Math.atan2(at.z - ring.z, at.x - ring.x), wide: r.width / 2 })
      if (!hit || !within(at.x, at.z, 8)) continue
      list.push({ ...along(hit.block.pts, hit.s), block: hit.block.id, s: hit.s, light: false, base: false, auto: true, raised: false, narrow: false, isle: !r.oneway && r.width >= 7 ? Math.min(1.8, r.width - 5.6) : 0, width: r.width, full: r.width })
    }
    gates.sort((m, n) => m.a - n.a)
    gates.forEach((g, i) => {
      const next = gates[(i + 1) % gates.length]
      const from = g.a + (g.wide + 0.3) / reach
      const to = next.a - (next.wide + 0.3) / reach + (i === gates.length - 1 ? Math.PI * 2 : 0)
      const count = Math.ceil((to - from) * 6)
      if (to - from > 0.15) roads.push({ kind: 'footway', name: '', width: 2.4, oneway: false, pts: Array.from({ length: count + 1 }, (_, k) => {
        const a = from + ((to - from) * k) / count
        return [ring.x + Math.cos(a) * reach, ring.z + Math.sin(a) * reach]
      }) })
    })
  }

  const points: [string, number, number, string, number?][] = base.points.filter(([kind, x, z]) => {
    if (kind === 'bus_stop' || !within(x, z)) return true
    if (inRing(x, z, 12)) return false
    if (kind === 'crossing') {
      const hit = crossings.find((c) => Math.hypot(c.x - x, c.z - z) < 7)
      return !hit
    }
    const node = nodes.find((n) => n.pts.some((g) => Math.hypot(g[0] - x, g[1] - z) < 20))
    if (node) return p.nodes[node.id]?.light !== false
    const c = crossings.find((o) => o.light && Math.hypot(o.x - x, o.z - z) < 12)
    return !c
  })
  for (const c of list) {
    points.push(['crossing', c.x, c.z, ''])
    if (c.light) points.push(['traffic_signals', c.x, c.z, ''])
  }
  for (const n of nodes) {
    if (!p.nodes[n.id]?.light || n.light || p.nodes[n.id]?.ring) continue
    const axes: { d: number[]; rank: number; x: number; z: number }[] = []
    for (const b of blocks) for (const pts of [b.pts, [...b.pts].reverse()]) {
      if (!n.pts.some((g) => g[0] === pts[0][0] && g[1] === pts[0][1])) continue
      const at = along(pts, 3)
      if (!axes.some((o) => Math.abs(o.d[0] * at.d[0] + o.d[1] * at.d[1]) > 0.8)) axes.push({ ...at, rank: RANK.indexOf(b.kind) })
    }
    axes.sort((a, b) => b.rank - a.rank).forEach((a, i) => points.push(['traffic_signals', a.x, a.z, '', i ? 1 : 0]))
  }

  const strips: Strip[] = []
  const lay = (kind: Strip['kind'], block: Block, s: number, flat: number, ramp: number, from: number, to: number, tall: number) => {
    const reach = flat + ramp
    const pts = Array.from({ length: Math.ceil(reach * 2) + 1 }, (_, i) => {
      const at = Math.min(reach, -reach + i)
      const q = along(block.pts, Math.max(0.01, Math.min(block.len, s + at)))
      return [q.x, q.z, q.d[0], q.d[1], at]
    })
    const mid = along(block.pts, s)
    strips.push({ kind, pts, flat, ramp, from, to, tall, x: mid.x, z: mid.z, r: Math.hypot(reach, to) + 1 })
  }
  for (const c of list) {
    const block = byId.get(c.block)!
    if (c.raised) lay('crossing', block, c.s, 2.6, 1.6, 0, c.width / 2, 0.13)
    if (c.narrow) lay('bulb', block, c.s, 4.5, 4, c.width / 2, c.full / 2, 0.14)
  }
  const raised = stops.filter((o) => p.stops.includes(o.id))
  for (const o of raised) {
    const block = byId.get(o.block)!
    lay('stop', block, Math.max(18, Math.min(block.len - 18, o.s)), 14, 2.4, 0, shapeOf(block, p.streets[o.block]).width / 2, 0.14)
  }

  let [line, lanes] = [base.line, base.lanes]
  for (const ring of rings) {
    const [next, sides]: [number[][], number[]] = [[], []]
    const out = (q: number[]) => Math.hypot(q[0] - ring.x, q[1] - ring.z) >= ring.r
    let entry: number[] | null = null
    line.forEach((b, i) => {
      const a = line[i - 1]
      if (a && (out(a) !== out(b) || (out(a) && foot([a, b], ring.x, ring.z).gap < ring.r - 0.5))) {
        const [dx, dz, ex, ez] = [b[0] - a[0], b[1] - a[1], a[0] - ring.x, a[1] - ring.z]
        const [A, B, C] = [dx * dx + dz * dz, 2 * (dx * ex + dz * ez), ex * ex + ez * ez - ring.r ** 2]
        const D = Math.max(0, B * B - 4 * A * C)
        for (const [t, leave] of [[(-B - Math.sqrt(D)) / (2 * A), false], [(-B + Math.sqrt(D)) / (2 * A), true]] as const) {
          if (t < 0 || t > 1) continue
          const cut = [a[0] + dx * t, a[1] + dz * t]
          if (!leave) {
            entry = cut
            next.push(cut)
            sides.push(0)
          } else if (entry) {
            const start = Math.atan2(entry[1] - ring.z, entry[0] - ring.x)
            const turn = (start - Math.atan2(cut[1] - ring.z, cut[0] - ring.x) + Math.PI * 4) % (Math.PI * 2)
            const count = Math.max(1, Math.round((turn * ring.r) / 2.5))
            for (let k = 1; k <= count; k++) {
              const angle = start - (turn * k) / count
              next.push([ring.x + Math.cos(angle) * ring.r, ring.z + Math.sin(angle) * ring.r])
              sides.push(k === count ? lanes[Math.min(i - 1, lanes.length - 1)] : 0)
            }
            entry = null
          }
        }
      }
      if (out(b)) {
        next.push(b)
        sides.push(lanes[Math.min(i, lanes.length - 1)])
      }
    })
    ;[line, lanes] = [next, sides.slice(0, -1)]
  }
  const clearings = [...list.filter((c) => c.raised || c.narrow || c.isle || !c.base).map((c) => [c.x, c.z, 6]), ...rings.map((r) => [r.x, r.z, r.r + r.width / 2 + 1.5]), ...raised.map((o) => [o.x, o.z, 16])]
  return { project: p, roads, points, crossings: list, rings, strips, raised, line, lanes, clearings }
}
export type Built = ReturnType<typeof design>

export function felled(b: Built) {
  const wide = b.roads.filter((r) => r.lanes || r.ring)
  return trees.filter(([x, z]) => wide.some((r) => foot(r.pts, x, z).gap < r.width / 2 + 0.8) && !drive.some((r) => foot(r.pts, x, z).gap < r.width / 2 + 0.8))
}

export function pack(p: Project) {
  const data = [p.name, Object.entries(p.streets).map(([id, e]) => [id, e.lanes ?? 0, e.lane ?? 0, +!!e.bike, +!!e.bus]), p.crossings.map((c) => [Math.round(c.x * 10) / 10, Math.round(c.z * 10) / 10, +!!c.gone, +!!c.raised, +!!c.narrow, +!!c.isle, c.light === undefined ? 2 : +c.light]), Object.entries(p.nodes).map(([id, e]) => [id, e.light === undefined ? 2 : +e.light, +!!e.ring]), p.stops]
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export function unpack(text: string): Project | null {
  try {
    if (text.length > 12000) return null
    const [name, streets, cross, junctions, raised] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))))
    const p = empty(String(name).replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 40) || 'Проект')
    for (const [id, lanes, lane, bike, bus] of streets) {
      const block = blocks.find((b) => b.id === id && b.inside)
      if (!block || ![lanes, lane].every(Number.isFinite)) continue
      const edit = { lanes: Math.max(1, Math.min(block.oneway ? 2 : 4, Math.round(lanes))), lane: Math.max(2.75, Math.min(4.25, lane)), bike: !!bike, bus: !!bus }
      if (!block.oneway && edit.lanes % 2) edit.lanes++
      if (minWidth(edit) <= roomFor(block) + 0.05) p.streets[id] = edit
    }
    for (const [x, z, gone, up, narrow, isle, light] of cross.slice(0, 200)) if (Number.isFinite(x) && Number.isFinite(z) && within(x, z, 8)) p.crossings.push({ x, z, gone: !!gone, raised: !!up, narrow: !!narrow, isle: !!isle, ...(light === 2 ? {} : { light: !!light }) })
    for (const [id, light, ring] of junctions) if (nodes.some((n) => n.id === id && n.inside)) p.nodes[id] = { ...(light === 2 ? {} : { light: !!light }), ring: !!ring }
    p.stops = raised.filter((id: unknown) => stops.some((o) => o.id === id))
    return p
  } catch {
    return null
  }
}

const [, , code] = location.hash.match(/^#([^.]*)(?:\.p=([\w-]+))?/) ?? []
export const loaded = code ? unpack(code) : null
export const built = design(loaded ?? empty())
if (loaded) {
  map.roads.splice(0, map.roads.length, ...(built.roads as typeof map.roads))
  land.points.splice(0, land.points.length, ...(built.points as typeof land.points))
  Object.assign(route, { line: built.line, lanes: built.lanes })
} else for (const p of base.points.slice(land.points.length)) land.points.push(p as typeof land.points[number])

export function lift(x: number, z: number) {
  let tall = 0
  for (const t of built.strips) {
    if (Math.abs(x - t.x) > t.r || Math.abs(z - t.z) > t.r) continue
    let best = { far: Infinity, s: 0, side: 0 }
    for (const [px, pz, dx, dz, s] of t.pts) {
      const go = (x - px) * dx + (z - pz) * dz
      if (Math.abs(go) < 0.75 && Math.abs(go) < best.far) best = { far: Math.abs(go), s: s + go, side: Math.abs((z - pz) * dx - (x - px) * dz) }
    }
    if (best.far === Infinity || best.side < t.from - 0.1 || best.side > t.to + 0.25) continue
    const edge = t.kind === 'bulb' ? t.from + (t.to - t.from) * Math.max(0, Math.min(1, (Math.abs(best.s) - t.flat) / t.ramp)) : 0
    if (best.side < edge) continue
    tall = Math.max(tall, t.tall * (t.kind === 'bulb' ? 1 : Math.max(0, Math.min(1, (t.flat + t.ramp - Math.abs(best.s)) / t.ramp))))
  }
  return tall
}

export function steer(x: number, z: number, dx: number, dz: number, lane: number) {
  let out = lane
  for (const c of built.crossings) {
    if (!c.isle && !c.narrow) continue
    const go = Math.abs((x - c.x) * c.d[0] + (z - c.z) * c.d[1])
    if (go > 16 || Math.abs((z - c.z) * c.d[0] - (x - c.x) * c.d[1]) > 5 || Math.abs(dx * c.d[0] + dz * c.d[1]) < 0.8) continue
    const k = Math.max(0, Math.min(1, (16 - go) / 10))
    const moved = c.isle ? c.isle / 2 + (lane * (c.width - c.isle)) / c.full : (lane * c.width) / c.full
    out += (moved - lane) * k * k * (3 - 2 * k)
  }
  return out
}
const reshaped = built.roads.filter((r) => r.lanes || r.widths)
export function busLane(x: number, z: number, dx: number, dz: number, lane: number) {
  const road = reshaped.find((r) => foot(r.pts, x, z).gap < 0.7 && r.pts.slice(1).some((b, i) => {
    const a = r.pts[i]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    return len > 0 && foot([a, b], x, z).gap < 0.7 && Math.abs(((b[0] - a[0]) * dx + (b[1] - a[1]) * dz) / len) > 0.8
  }))
  return steer(x, z, dx, dz, road?.lanes ? carLanes(road).bus : lane)
}
