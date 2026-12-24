import { readFileSync, writeFileSync } from 'node:fs'

const ORIGIN = { lon: 60.69403, lat: 56.75399 }
const NORTH = 111320
const EAST = NORTH * Math.cos((56.75 * Math.PI) / 180)
const BOX = '(56.735,60.625,56.782,60.700)'
const QUERY = `[out:json][timeout:120];(way["building"]${BOX};way["landuse"="forest"]${BOX};way["natural"="wood"]${BOX};relation["natural"~"wood|water"]${BOX};relation["landuse"="forest"]${BOX};way["highway"~"primary|secondary|tertiary|residential|trunk"]${BOX};);out geom;`
const { elements } = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers: { 'User-Agent': 'map-client' } })).json()
const { pond } = JSON.parse(readFileSync('src/terrain.json', 'utf8'))
const known = new Set(JSON.parse(readFileSync('src/map.json', 'utf8')).buildings.map((b) => b.id))

const place = (g) => [(g.lon - ORIGIN.lon) * EAST, -(g.lat - ORIGIN.lat) * NORTH]
const sides = (ring, closed) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]).slice(0, closed ? undefined : -1)
const inside = (list, x, z) => list.reduce((odd, [a, b]) => (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd), false)
const gap = (list, x, z) => Math.sqrt(list.reduce((best, [a, b]) => {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return Math.min(best, (a[0] + dx * t - x) ** 2 + (a[1] + dz * t - z) ** 2)
}, 1e12))
const near = (x, z) => Math.max(Math.abs(x - 350), Math.abs(z - 80)) < 962
let seed = 7
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}

const shore = sides(pond, true)
const [houses, lamps, woods, streets, isles, trees] = [[], [], [], [], [], []]
for (const e of elements) {
  const t = e.tags ?? {}
  const rings = (e.members ? e.members.map((m) => m.geometry) : [e.geometry]).filter(Boolean).map((r) => r.filter(Boolean).map(place))
  if (t.building && !known.has(e.id) && rings[0]) {
    const pts = rings[0].slice(0, -1)
    const [a, b] = sides(pts, true).sort((p, q) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) - Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]))[0]
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0])
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const [u, v] = [pts.map((p) => p[0] * c + p[1] * s), pts.map((p) => p[1] * c - p[0] * s)]
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]
    const [x, z] = [((u0 + u1) * c - (v0 + v1) * s) / 2, ((u0 + u1) * s + (v0 + v1) * c) / 2]
    const levels = Number(t['building:levels']) || (t.building === 'apartments' ? 9 : (u1 - u0) * (v1 - v0) > 400 ? 3 : 1)
    if (near(x, z) || gap(shore, x, z) > (levels > 3 ? 1300 : levels > 1 ? 700 : 240)) continue
    houses.push([x, z, u1 - u0, v1 - v0, turn, levels].map((n, i) => +n.toFixed(i === 4 ? 2 : 0)))
  } else if (t.highway) streets.push([t.highway, rings[0]])
  else if (t.natural === 'wood' || t.landuse === 'forest') woods.push(rings.flatMap((r) => sides(r, !e.members)))
}
for (const e of elements) for (const m of (e.tags?.natural === 'water' && e.members) || []) {
  const ring = m.role === 'inner' && m.geometry ? m.geometry.map(place).slice(0, -1).map((p) => p.map(Math.round)) : []
  if (ring.length > 4 && inside(shore, ...ring[0])) isles.push(ring)
}
for (const [kind, pts] of streets) {
  let next = 0
  for (const [a, b] of sides(pts, false)) {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (; next < long; next += 42) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * next) / long, a[1] + ((b[1] - a[1]) * next) / long]
      if (!near(x, z) && gap(shore, x, z) < (kind === 'residential' ? 200 : 650)) lamps.push([Math.round(x), Math.round(z)])
    }
    next -= long
  }
}
const roads = streets.flatMap(([, pts]) => sides(pts, false))
const plant = (x, z, kind, size) => trees.push([Math.round(x), Math.round(z), kind, +size.toFixed(1)])
for (let x = -2300; x < 1300; x += 11) for (let z = -3300; z < 1200; z += 11) {
  const [px, pz] = [x + rand() * 11, z + rand() * 11]
  const [dice, tall, kin] = [rand(), rand(), rand()]
  if (near(px, pz) || inside(shore, px, pz)) continue
  const far = gap(shore, px, pz)
  if (far > 330 || far < 3) continue
  const wood = woods.some((w) => inside(w, px, pz))
  const homes = houses.some((h) => h[5] < 4 && Math.hypot(h[0] - px, h[1] - pz) < 45)
  const clump = Math.sin(px * 0.013 + pz * 0.021) + Math.sin(px * 0.037 - pz * 0.029) * 0.7
  const chance = wood ? (far < 100 ? 0.85 : 0.3) : homes ? 0.1 : far < 100 ? 0.42 + clump * 0.25 : 0.16 + clump * 0.08
  if (dice > chance || houses.some((h) => Math.hypot(h[0] - px, h[1] - pz) < h[2] / 2 + 3) || gap(roads, px, pz) < 6) continue
  plant(px, pz, wood ? (kin < 0.62 ? 0 : 1) : kin < 0.24 ? 0 : kin < 0.68 ? 1 : 2, wood ? 13 + tall * 8 : 7 + tall * 7)
}
for (const r of isles) {
  const list = sides(r, true)
  const [x0, x1, z0, z1] = [0, 1].flatMap((i) => [Math.min(...r.map((p) => p[i])), Math.max(...r.map((p) => p[i]))])
  for (let x = x0; x < x1; x += 9) for (let z = z0; z < z1; z += 9) {
    const [px, pz, dice, tall] = [x + rand() * 9, z + rand() * 9, rand(), rand()]
    if (inside(list, px, pz) && gap(list, px, pz) > 3 && dice < (woods.some((w) => inside(w, px, pz)) ? 0.75 : 0.16)) plant(px, pz, tall > 0.8 ? 0 : tall > 0.3 ? 1 : 2, 5 + tall * 9)
  }
}
writeFileSync('src/far.json', JSON.stringify({ houses, lamps, isles, trees }))
console.log({ houses: houses.length, high: houses.filter((h) => h[5] > 3).length, lamps: lamps.length, isles: isles.map((r) => [r.length, r[0]]), trees: trees.length, woods: woods.length })
