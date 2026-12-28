import map from './map.json'
import { along, blocks, BIKE, BUFFER, carLanes, design, DRIVE, foot, nodes, ringFor, roomFor, shapeOf, stops, type Built, type Project, type Street } from './project'
import { within } from './terrain'

type Link = { from: number; to: number; len: number; pace: number; lanes: number; time: number; cap: number; flow: number; wait: number; keys: string[]; block: string; way: number; end: 'light' | 'ring' | 'yield' | 'major' | 'free'; street: Street }
export type Result = {
  links: Link[]; flow: Map<string, number>; turns: Map<string, Map<string, number>>; load: Map<string, number>
  /** Average car trip in the morning peak, seconds */
  trip: number
  /** Trolleybus run along the district, seconds */
  bus: number
  /** Seconds a pedestrian waits and metres they cross, average over the crossings */
  wait: number
  across: number
  /** Speed of cars at crossings, km/h */
  pace: number
  cross: Map<string, { wait: number; across: number; pace: number }>
}

const FREE: Record<string, number> = { primary: 55, secondary: 50, tertiary: 45, residential: 35, unclassified: 30 }
const RANK: Record<string, number> = { primary: 4, secondary: 3, tertiary: 2, residential: 1, unclassified: 0 }
const GREEN = 14 / 34
const CYCLE = 34
const PEAK = 0.3
const CARS = 0.4174

const homes = map.buildings.flatMap((b) => {
  const area = Math.abs(b.pts.reduce((sum, p, i) => { const q = b.pts[(i + 1) % b.pts.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
  const [x, z] = [0, 1].map((k) => b.pts.reduce((sum, p) => sum + p[k], 0) / b.pts.length)
  const people = ['apartments', 'residential'].includes(b.type) ? (area * b.levels * 0.7) / 27 : ['house', 'detached'].includes(b.type) ? 3 : 0
  const pull = b.type === 'industrial' ? area * 0.02 : b.type === 'school' ? 45 : b.type === 'kindergarten' ? 25 : b.type === 'hospital' ? 40 : 0
  return people || pull ? [{ x, z, people, pull }] : []
})
export const people = Math.round(homes.reduce((sum, h) => sum + h.people, 0))
const EXITS: [number, number, number][] = [[-805, 533, 5], [467.8, 1521.8, 1.6], [2621, -838, 1.4], [1240, -942, 1], [2817, 150, 0.4]]

const owners = new Map<string, string>()
const sizes = new Map(blocks.map((b) => [b.id, b.len]))
const speed = (r: Street, width: number) => FREE[r.kind] - Math.max(0, 3.6 - (r.lane ?? Math.min(4.25, r.width / 2))) * 9 - Math.max(0, r.width - width) * 1.6
const queue = (flow: number, cap: number) => {
  const x = Math.min(3, flow / cap)
  return 225 * (x - 1 + Math.sqrt((x - 1) ** 2 + (32 * x) / cap))
}

export function simulate(built: Built): Result {
  const degree = new Map<string, number>()
  const streets = built.roads.filter((r) => DRIVE.includes(r.kind))
  for (const r of streets) r.pts.forEach((p, i) => degree.set(p.join(), (degree.get(p.join()) ?? 0) + (i && i < r.pts.length - 1 ? 2 : 1)))
  const index = new Map<string, number>()
  const spots: number[][] = []
  const node = (p: number[]) => {
    const key = p.join()
    if (!index.has(key)) {
      index.set(key, spots.length)
      spots.push(p)
    }
    return index.get(key)!
  }
  const lights = built.points.filter(([kind]) => kind === 'traffic_signals')
  const links: Link[] = []
  for (const r of streets) {
    let from = 0
    for (let i = 1; i < r.pts.length; i++) {
      if (i < r.pts.length - 1 && degree.get(r.pts[i].join()) === 2) continue
      const pts = r.pts.slice(from, i + 1)
      from = i
      const len = pts.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0)
      const mid = along(pts, len / 2)
      const place = `${mid.x.toFixed(1)},${mid.z.toFixed(1)}`
      if (!owners.has(place)) owners.set(place, blocks.map((b) => ({ id: b.id, gap: foot(b.pts, mid.x, mid.z).gap })).sort((a, b) => a.gap - b.gap)[0].id)
      const block = r.ring ? '' : owners.get(place)!
      for (const row of r.oneway ? [pts] : [pts, [...pts].reverse()]) {
        const to = row.at(-1)!
        const slow = built.crossings.filter((c) => foot(row, c.x, c.z).gap < 0.7)
        const signal = lights.some(([, x, z]) => Math.hypot(x - to[0], z - to[1]) < 6)
        const midway = slow.some((c) => c.light)
        const rise = built.strips.filter((t) => t.kind !== 'bulb' && foot(row, t.x, t.z).gap < 0.7).length
        const pace = (r.ring ? 24 : Math.max(18, speed(r, r.width))) / 3.6
        links.push({
          from: node(row[0]), to: node(to), len, pace, street: r, block, way: row === pts ? 1 : -1, wait: 0, flow: 0, time: len / pace, keys: row.slice(1).map((p, k) => `${row[k].join()}|${p.join()}`),
          lanes: carLanes(r).cars.length * (!r.lanes && r.oneway && r.width >= 8 ? 2 : 1), cap: 1e9, end: r.ring || (degree.get(to.join()) ?? 0) < 3 ? 'free' : signal ? 'light' : 'major',
        })
        const link = links.at(-1)!
        link.time += rise * 2.4 + slow.filter((c) => c.narrow || c.isle).length * 0.6 + (midway ? ((CYCLE * (1 - GREEN) ** 2) / 2) * 0.6 : 0)
      }
    }
  }
  const out: number[][] = spots.map(() => [])
  const into: number[][] = spots.map(() => [])
  links.forEach((l, i) => {
    out[l.from].push(i)
    into[l.to].push(i)
  })
  for (const list of into) {
    const top = Math.max(...list.map((i) => RANK[links[i].street.kind]))
    const circle = list.some((i) => links[i].street.ring)
    for (const i of list) {
      const l = links[i]
      if (circle && !l.street.ring) l.end = 'ring'
      else if (l.end === 'major' && RANK[l.street.kind] < top) l.end = 'yield'
      else if (l.end === 'major' && list.length > 2 && list.every((k) => RANK[links[k].street.kind] === top)) l.end = 'yield'
      l.cap = (l.end === 'light' ? 1800 * GREEN : 1500) * l.lanes
    }
  }

  const reach = spots.map(([x, z]) => within(x, z, -500))
  const seat = (x: number, z: number) => spots.map((p, i) => ({ i, far: Math.hypot(p[0] - x, p[1] - z) })).filter(({ i }) => out[i].length && into[i].length && reach[i]).sort((a, b) => a.far - b.far)[0].i
  const births = new Float64Array(spots.length)
  const pulls = new Map<number, number>()
  for (const h of homes) {
    const i = seat(h.x, h.z)
    births[i] += h.people * CARS * PEAK
    if (h.pull) pulls.set(i, (pulls.get(i) ?? 0) + h.pull)
  }
  const leaving = births.reduce((a, b) => a + b, 0)
  const pulled = [...pulls.values()].reduce((a, b) => a + b, 0) || 1
  const gates = EXITS.map(([x, z, weight]) => ({ i: spots.map((p, i) => ({ i, far: Math.hypot(p[0] - x, p[1] - z) })).filter(({ i }) => out[i].length && into[i].length).sort((a, b) => a.far - b.far)[0].i, weight }))
  const heavy = gates.reduce((sum, g) => sum + g.weight, 0)
  const targets = new Map<number, number>([...pulls].map(([i, v]) => [i, (0.3 * v) / pulled]))
  for (const g of gates) targets.set(g.i, (targets.get(g.i) ?? 0) + (0.7 * g.weight) / heavy)
  const guests = new Map(gates.map((g) => [g.i, (leaving * 0.45 * g.weight) / heavy]))

  const turns = new Map<number, Map<number, number>>()
  let [spent, served] = [0, 0]
  const ROUNDS = 24
  for (let round = 1; round <= ROUNDS; round++) {
    const load = new Float64Array(links.length)
    const bends = new Map<number, Map<number, number>>()
    ;[spent, served] = [0, 0]
    for (const [goal, share] of targets) {
      const far = new Float64Array(spots.length).fill(Infinity)
      const next = new Int32Array(spots.length).fill(-1)
      far[goal] = 0
      const order: number[] = []
      const heap: [number, number][] = [[0, goal]]
      const done = new Uint8Array(spots.length)
      while (heap.length) {
        const top = heap[0]
        const tail = heap.pop()!
        if (heap.length) {
          let i = 0
          for (;;) {
            let k = 2 * i + 1
            if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++
            if (k >= heap.length || heap[k][0] >= tail[0]) break
            heap[i] = heap[k]
            i = k
          }
          heap[i] = tail
        }
        const [, here] = top
        if (done[here]) continue
        done[here] = 1
        order.push(here)
        for (const i of into[here]) {
          const l = links[i]
          const total = far[here] + l.time + l.wait
          if (total >= far[l.from]) continue
          far[l.from] = total
          next[l.from] = i
          let k = heap.length
          const item: [number, number] = [total, l.from]
          while (k > 0 && heap[(k - 1) >> 1][0] > total) {
            heap[k] = heap[(k - 1) >> 1]
            k = (k - 1) >> 1
          }
          heap[k] = item
        }
      }
      const sum = new Float64Array(spots.length)
      for (const i of order) if (i !== goal) {
        sum[i] = births[i] * share + (guests.get(i) ?? 0) * share
        spent += sum[i] * far[i]
        served += sum[i]
      }
      for (let k = order.length - 1; k > 0; k--) {
        const here = order[k]
        const i = next[here]
        load[i] += sum[here]
        sum[links[i].to] += sum[here]
        const then = next[links[i].to]
        if (then >= 0) {
          if (!bends.has(i)) bends.set(i, new Map())
          bends.get(i)!.set(then, (bends.get(i)!.get(then) ?? 0) + sum[here])
        }
      }
    }
    const k = 1 / round
    links.forEach((l, i) => { l.flow += (load[i] - l.flow) * k })
    for (const [i, all] of bends) {
      if (!turns.has(i)) turns.set(i, new Map())
      for (const j of all.keys()) if (!turns.get(i)!.has(j)) turns.get(i)!.set(j, 0)
    }
    for (const [i, all] of turns) for (const [j, v] of all) all.set(j, v + ((bends.get(i)?.get(j) ?? 0) - v) * k)
    links.forEach((l) => {
      let cap = l.cap
      if (l.end === 'ring') cap = 1130 * Math.exp(-0.001 * into[l.to].filter((i) => links[i].street.ring).reduce((sum, i) => sum + links[i].flow, 0))
      if (l.end === 'yield') {
        const rival = into[l.to].filter((i) => links[i] !== l && links[i].from !== l.to && (links[i].end === 'major' || links[i].end === 'yield')).reduce((sum, i) => sum + links[i].flow * (links[i].end === 'major' ? 1 : 0.5), 0) + 1
        cap = Math.max(60, (rival * Math.exp((-rival * 6.2) / 3600)) / (1 - Math.exp((-rival * 3.3) / 3600))) * l.lanes
      }
      const red = l.end === 'light' ? (CYCLE * (1 - GREEN) ** 2) / 2 / (1 - Math.min(0.95, l.flow / l.cap) * GREEN) : 0
      l.wait = l.end === 'free' ? 0 : red + queue(l.flow, cap) + (l.end === 'yield' ? 3 : l.end === 'ring' ? 2 : 0)
      if (l.end !== 'light' && l.end !== 'free') l.cap = cap
    })
  }

  const flow = new Map<string, number>()
  const load = new Map<string, number>()
  for (const l of links) if (l.block) {
    flow.set(l.block, (flow.get(l.block) ?? 0) + l.flow * Math.min(1, l.len / sizes.get(l.block)!))
    load.set(l.block, Math.max(load.get(l.block) ?? 0, l.flow / Math.min(l.cap, 1500 * l.lanes)))
  }
  const cross = new Map<string, { wait: number; across: number; pace: number }>()
  for (const c of built.crossings) {
    const near = links.filter((l) => l.block === c.block)
    const volume = flow.get(c.block) ?? 0
    const part = c.isle ? (c.width - c.isle) / 2 : c.width
    const gap = part / 1.2 + 2
    const rate = Math.max(1, c.isle ? volume / 2 : volume) / 3600
    const yields = c.raised ? 0.75 : c.narrow || c.isle ? 0.6 : 0.45
    const free = Math.min(60, (Math.exp(rate * gap) - rate * gap - 1) / rate)
    const wait = c.light ? (CYCLE - 14) ** 2 / (2 * CYCLE) + 1 : free * (1 - yields) * (c.isle ? 2 : 1) + (c.raised ? 0.5 : 1)
    const street = near[0]?.street
    const pace = Math.min(c.raised ? 22 : 99, street ? Math.max(18, speed(street, c.width)) - (c.isle ? 4 : 0) : 40)
    cross.set(`${Math.round(c.x)}_${Math.round(c.z)}`, { wait, across: part, pace })
  }
  const all = [...cross.values()]
  const mean = (key: 'wait' | 'across' | 'pace') => all.reduce((sum, c) => sum + c[key], 0) / (all.length || 1)
  let bus = 0
  for (let i = 1; i < built.line.length; i++) {
    const [a, b] = [built.line[i - 1], built.line[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const link = links.filter((l) => Math.abs(spots[l.from][0] - x) < 900).map((l) => {
      const p = [spots[l.from], spots[l.to]]
      return { l, gap: foot(l.street.pts, x, z).gap, dot: (p[1][0] - p[0][0]) * (b[0] - a[0]) + (p[1][1] - p[0][1]) * (b[1] - a[1]) }
    }).filter(({ gap, dot }) => gap < 2.5 && dot >= 0).sort((m, n) => m.gap - n.gap || foot([spots[m.l.from], spots[m.l.to]], x, z).gap - foot([spots[n.l.from], spots[n.l.to]], x, z).gap)[0]?.l
    if (!link) {
      bus += len / 8
      continue
    }
    const part = Math.min(1, len / link.len)
    const red = link.end === 'light' ? (CYCLE * (1 - GREEN) ** 2) / 2 : 0
    bus += (len / Math.min(link.pace, 10)) + part * (link.street.bus ? red : link.wait) + part * (link.time - link.len / link.pace)
  }
  bus += built.line.length ? 11 * 22 - built.raised.length * 4 : 0
  const names = new Map<string, Map<string, number>>()
  for (const [i, bends] of turns) names.set(links[i].keys.at(-1)!, new Map([...bends].map(([j, v]) => [links[j].keys[0], v])))
  return { links, flow, turns: names, load, trip: spent / served, bus, wait: mean('wait'), across: mean('across'), pace: mean('pace'), cross }
}

export type Advice = { title: string; why: string; at: number[]; block: string; next: Project; result: Result; score: number }

export async function advise(p: Project, now: Result, stale: () => boolean, only?: { block?: string; node?: string; cross?: { x: number; z: number } }): Promise<Advice[]> {
  const built = design(p)
  const tries: Omit<Advice, 'result' | 'score'>[] = []
  const copy = () => structuredClone(p)
  const cross = (x: number, z: number, edit: object) => {
    const next = copy()
    const old = next.crossings.find((c) => Math.hypot(c.x - x, c.z - z) < 3)
    if (old) Object.assign(old, edit)
    else next.crossings.push({ x, z, ...edit })
    return next
  }
  const busy = (id: string) => Math.round((now.flow.get(id) ?? 0) / 10) * 10
  for (const c of built.crossings) {
    if (c.auto || (only && only.block !== c.block && !(only.cross && Math.hypot(only.cross.x - c.x, only.cross.z - c.z) < 3))) continue
    const block = blocks.find((b) => b.id === c.block)!
    const m = now.cross.get(`${Math.round(c.x)}_${Math.round(c.z)}`)!
    const where = { at: [c.x, c.z], block: c.block }
    if (!c.raised && !c.light && m.pace > 32) tries.push({ ...where, title: 'Поднять переход', why: `Машины подъезжают к переходу примерно на ${Math.round(m.pace)} км/ч. На приподнятом они притормозят до 22.`, next: cross(c.x, c.z, { raised: true, narrow: c.narrow, isle: !!c.isle }) })
    if (!c.isle && !c.light && !block.oneway && c.width >= 8 && busy(c.block) > 200) tries.push({ ...where, title: 'Поставить островок безопасности', why: `Нужно перейти ${c.width.toFixed(1).replace('.', ',')} м за один раз, машин около ${busy(c.block)} в час. С островком дорога делится на две части.`, next: cross(c.x, c.z, { isle: true, raised: c.raised, narrow: c.narrow }) })
    if (!c.narrow && !block.oneway && c.width >= 7) tries.push({ ...where, title: 'Сузить дорогу у перехода', why: `Переход длиной ${c.width.toFixed(1).replace('.', ',')} м станет короче, пешехода лучше видно из-за припаркованных машин.`, next: cross(c.x, c.z, { narrow: true, raised: c.raised, isle: !!c.isle }) })
  }
  for (const n of nodes) {
    if (!n.inside || (only && only.node !== n.id && !n.pts.some((g) => blocks.some((b) => b.id === only.block && [b.pts[0], b.pts.at(-1)!].some((e) => e[0] === g[0] && e[1] === g[1]))))) continue
    if (p.nodes[n.id]?.ring) continue
    const inner = now.links.filter((l) => l.end !== 'free' && n.pts.some((g) => Math.hypot(l.street.pts[0][0] - g[0], l.street.pts[0][1] - g[1]) < 0.1 || Math.hypot(l.street.pts.at(-1)![0] - g[0], l.street.pts.at(-1)![1] - g[1]) < 0.1 || foot(l.street.pts, g[0], g[1]).gap < 0.1))
    const wait = Math.max(0, ...inner.map((l) => l.wait))
    const block = blocks.find((b) => [b.pts[0], b.pts.at(-1)!].some((e) => n.pts.some((g) => g[0] === e[0] && g[1] === e[1])))!
    const where = { at: [n.x, n.z], block: block.id }
    const lit = p.nodes[n.id]?.light ?? n.light
    const change = (edit: object) => {
      const next = copy()
      next.nodes[n.id] = { ...next.nodes[n.id], ...edit }
      return next
    }
    if ((lit || wait > 18) && ringFor(n)) tries.push({ ...where, title: 'Сделать кольцо', why: `${n.name}: худшее ожидание сейчас около ${Math.round(wait)} с. На кольце едут медленнее, но не стоят на красном.`, next: change({ ring: true, light: undefined }) })
    if (lit && wait < 25) tries.push({ ...where, title: 'Убрать светофор', why: `${n.name}: машин мало, а на красном всё равно стоят.`, next: change({ light: false }) })
    if (!lit && wait > 30) tries.push({ ...where, title: 'Поставить светофор', why: `${n.name}: со второстепенной улицы ждут около ${Math.round(wait)} с.`, next: change({ light: true }) })
  }
  for (const b of blocks) {
    if (!b.inside || b.len < 60 || (only && only.block !== b.id)) continue
    const shape = shapeOf(b, p.streets[b.id])
    const where = { at: Object.values(along(b.pts, b.len / 2)).slice(0, 2) as number[], block: b.id }
    const change = (edit: object) => {
      const next = copy()
      next.streets[b.id] = { lanes: shape.lanes, lane: shape.lane, bike: shape.bike, bus: shape.bus, ...edit }
      return next
    }
    const room = roomFor(b)
    const cost = 2 * (BIKE + BUFFER)
    if (!shape.bike && shape.lane >= 3.5 && shape.lanes * 3 + cost <= room) tries.push({ ...where, title: 'Сузить полосы и сделать велодорожку', why: `Полосы по ${shape.lane.toFixed(2).replace('.', ',')} м подталкивают разгоняться. Хватит 3 м, остальное можно отдать велосипедам.`, next: change({ lane: 3, bike: true }) })
    const trolley = built.line.some((q) => foot(b.pts, q[0], q[1]).gap < 1)
    const full = now.load.get(b.id) ?? 0
    if (trolley && !shape.bus && full > 0.6) {
      const lanes = b.oneway ? 2 : 4
      if (lanes * 3.25 <= room) tries.push({ ...where, title: 'Дать троллейбусу свою полосу', why: `Улица загружена на ${Math.round(full * 100)}%, троллейбус стоит вместе со всеми.`, next: change({ lanes, lane: 3.25, bus: true, bike: false }) })
    }
    if (built.crossings.filter((c) => c.block === b.id).length === 0 && b.len > 220 && RANK[b.kind] > 1) {
      const at = along(b.pts, b.len / 2)
      tries.push({ ...where, title: 'Добавить переход', why: `На этом участке ${Math.round(b.len)} м без единого перехода.`, next: cross(at.x, at.z, { raised: true, isle: true }) })
    }
    for (const o of stops) if (o.block === b.id && !p.stops.includes(o.id) && trolley) tries.push({ ...where, at: [o.x, o.z], title: 'Сделать венскую остановку', why: `«${o.name}»: люди сядут с дороги вровень с тротуаром, машины у остановки поедут тише.`, next: { ...copy(), stops: [...p.stops, o.id] } })
  }
  const weigh = (r: Result, t: { block: string }) => {
    const crossed = (q: Result) => [...q.cross.values()].reduce((sum, c) => sum + c.wait * 0.6 + c.across * 1.2 + c.pace * 0.35, 0) / (q.cross.size || 1)
    return (crossed(now) - crossed(r)) * now.cross.size * (0.5 + Math.min(1.5, (now.flow.get(t.block) ?? 0) / 600)) + (now.trip - r.trip) * 1.5 + (now.bus - r.bus) * 0.6
  }
  const rough = only ? tries : [...new Map(tries.sort((a, b) => (now.flow.get(b.block) ?? 0) - (now.flow.get(a.block) ?? 0)).map((t) => [`${t.title}${Math.round(t.at[0] / 200)}${Math.round(t.at[1] / 200)}`, t])).values()].slice(0, 40)
  const rated: Advice[] = []
  for (const t of rough) {
    await new Promise((done) => setTimeout(done, 0))
    if (stale()) return []
    const result = simulate(design(t.next))
    const extra = /велодорожку/.test(t.title) ? 6 : /венскую/.test(t.title) ? 5 : /Добавить/.test(t.title) ? 12 : 0
    rated.push({ ...t, result, score: weigh(result, t) + extra })
  }
  const ranked = rated.filter((t) => t.score > 0.5).sort((a, b) => b.score - a.score)
  const seen = new Map<string, number>()
  return ranked.filter((t) => {
    seen.set(t.title, (seen.get(t.title) ?? 0) + 1)
    return seen.get(t.title)! <= (only ? 1 : 2)
  }).slice(0, only ? 3 : 6)
}
