import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const ORIGIN = { lon: 60.69403, lat: 56.75399 }
const NORTH = 111320
const EAST = NORTH * Math.cos((56.75 * Math.PI) / 180)
const BOX = '56.745,60.600,56.818,60.705'
const QUERY = `[out:json][timeout:180][bbox:${BOX}];(way["building"];way["railway"="tram"];way["landuse"="forest"];way["natural"="wood"];relation["natural"="wood"];relation["landuse"="forest"];way["highway"~"motorway|trunk|primary|secondary|tertiary|residential"];);out geom;`
const [, , ...saved] = process.argv
const tiles = saved.find((p) => !p.endsWith('.json'))
const maps = saved.filter((p) => p.endsWith('.json'))
const answers = maps.length ? maps.map((p) => JSON.parse(readFileSync(p, 'utf8'))) : [await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: QUERY }), headers: { 'User-Agent': 'map-client' } })).json()]
const elements = [...new Map(answers.flatMap((a) => a.elements).map((e) => [`${e.type}${e.id}`, e])).values()]
const ways = new Map(elements.filter((e) => e.type === 'way' && e.geometry).map((e) => [e.id, e.geometry.map((g) => [(g.lon - ORIGIN.lon) * EAST, -(g.lat - ORIGIN.lat) * NORTH])]))

const smoothstep = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const near = ([ax, az], [bx, bz], x, z) => {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return [ax + dx * t, az + dz * t]
}
const join = (ids) => {
  let line = []
  for (const id of ids) {
    const part = Array.isArray(id) ? id : [...ways.get(id)]
    const gap = (p) => (line.length ? Math.hypot(line.at(-1)[0] - p[0], line.at(-1)[1] - p[1]) : 0)
    if (gap(part.at(-1)) < gap(part[0])) part.reverse()
    line.push(...part.filter((p) => !line.length || gap(p) > 0.3))
  }
  return line
}
const resample = (line, step) => {
  const out = [line[0]]
  let left = step
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    let s = left
    for (; s <= len; s += step) out.push([a[0] + ((b[0] - a[0]) * s) / len, a[1] + ((b[1] - a[1]) * s) / len])
    left = s - len
  }
  return out
}
const soften = (line, reach, closed) => line.map((_, i) => {
  const k = closed ? reach : Math.min(reach, i, line.length - 1 - i)
  const sum = [0, 0]
  for (let n = i - k; n <= i + k; n++) for (const c of [0, 1]) sum[c] += line[(n + line.length) % line.length][c] / (2 * k + 1)
  return sum
})

const south = join([[...ways.get(142460139)].reverse(), 35423937, 49771448, 406956401, 51369449].filter((id) => Array.isArray(id) || ways.has(id)))
const down = [49771449, 145398152, 51095340, 365828779, 36054451, 51379324, 367374530, 38069745, 16994502]
const up = [144133919, 144960763, 414758593, 367065671, 367375783, 366467383, 367379839, 107036412]
const pool = (ids) => ids.flatMap((id) => ways.get(id) ?? []).sort((a, b) => b[1] - a[1])
const [first, second] = [resample(pool(down), 6), pool(up)]
const middle = first.map(([x, z]) => {
  const best = second.slice(1).map((b, i) => near(second[i], b, x, z)).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0]
  return Math.hypot(best[0] - x, best[1] - z) < 45 ? [(best[0] + x) / 2, (best[1] + z) / 2] : [x, z]
})
const west = join([36054473, 35423898, 107036411, 1330341975, 35423899, 131707217, 107036108, 35423942, 51073741, 793821525, 366915560, 178499066, 364948558, 364919003, 84735323, 969133582, 969133583, 142460143, 364412746].filter((id) => ways.has(id)))
const street = soften(resample([...south, ...middle, ...west], 6), 4, false).filter(([x]) => x < -604).map((p) => p.map((v) => +v.toFixed(2)))

const loop = join([188554345, 193978232, 177147617, 436876518, 1289764201, 1289764203, 79800684, ways.get(82083570).slice(0, 2), 1160392414, 1135578231, ways.get(1135578232).slice(-2), ways.get(1135578233).slice(-2), 1213229871, 1135578254, ways.get(79800685).slice(10, 17), 1135578212, 1289764202, 1289764200, 35104143, 436876516, 179273022, 1159457169, 1159457168])
const tram = soften(resample(loop, 1), 3, true).map((p) => p.map((v) => +v.toFixed(2)))
const stops = [
  ['Станция метро «Ботаническая»', -4013.8, -4943.4], ['Бульвар Малахова', -4478, -4858], ['Улица Юлиуса Фучика', -5025, -4855], ['Южная', -4975, -5190], ['Автовокзал', -5075, -5804], ['Южное депо', -4961, -6605],
  ['Автовокзал', -5078, -5804], ['Южная', -4981, -5188], ['Улица Юлиуса Фучика', -5020, -4852], ['Бульвар Малахова', -4471, -4854], ['Станция метро «Ботаническая»', -3937, -4921],
].map(([name, x, z], i, all) => {
  const half = tram.length / 2
  const own = tram.map((p, s) => ({ s, gap: Math.hypot(p[0] - x, p[1] - z) })).filter(({ s }) => (i === 0 || i === all.length - 1 ? true : i < 5 ? s < half : i > 5 ? s > half : true)).sort((a, b) => a.gap - b.gap)[0]
  return { name, s: own.s }
})

const pairs = tram.slice(0, stops[4].s + 780).filter((_, i) => i > stops[2].s + 20)
const back = tram.slice(stops[6].s - 780, stops[8].s)
const avenue = soften(resample(pairs, 6).map(([x, z]) => {
  const twin = back.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best))
  return Math.hypot(twin[0] - x, twin[1] - z) < 12 ? [(x + twin[0]) / 2, (z + twin[1]) / 2] : [x, z]
}), 3, false).map((p) => p.map((v) => +v.toFixed(2)))

const cells = new Map()
for (const line of [street, avenue, tram.filter((_, i) => i % 6 === 0)]) for (const [x, z] of line) {
  const key = `${Math.floor(x / 100)},${Math.floor(z / 100)}`
  cells.set(key, [...(cells.get(key) ?? []), [x, z]])
}
const gap = (x, z, most) => {
  let best = most
  const [ci, cj, reach] = [Math.floor(x / 100), Math.floor(z / 100), Math.ceil(most / 100)]
  for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) for (const p of cells.get(`${i},${j}`) ?? []) best = Math.min(best, Math.hypot(p[0] - x, p[1] - z))
  return best
}

const ZOOM = 14
const photos = new Map()
const decode = (buffer) => {
  const [parts, size] = [[], buffer.readUInt32BE(16)]
  for (let at = 8; at < buffer.length;) {
    const long = buffer.readUInt32BE(at)
    if (buffer.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(buffer.subarray(at + 8, at + 8 + long))
    at += long + 12
  }
  const raw = inflateSync(Buffer.concat(parts))
  const row = size * 3
  const out = new Uint8Array(row * size)
  for (let y = 0; y < size; y++) {
    const kind = raw[y * (row + 1)]
    for (let i = 0; i < row; i++) {
      const [a, b, c] = [i > 2 ? out[y * row + i - 3] : 0, y ? out[(y - 1) * row + i] : 0, y && i > 2 ? out[(y - 1) * row + i - 3] : 0]
      const p = a + b - c
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)]
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][kind]
      out[y * row + i] = raw[y * (row + 1) + 1 + i] + guess
    }
  }
  return out
}
for (let x = 10949; x <= 10956; x++) for (let y = 5033; y <= 5042; y++) {
  const path = `${tiles}/${x}-${y}.png`
  photos.set(`${x},${y}`, decode(tiles && existsSync(path) ? readFileSync(path) : Buffer.from(await (await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ZOOM}/${x}/${y}.png`)).arrayBuffer())))
}
const pixel = (i, j) => {
  const photo = photos.get(`${Math.floor(i / 256)},${Math.floor(j / 256)}`)
  const k = ((j % 256) * 256 + (i % 256)) * 3
  return photo ? photo[k] * 256 + photo[k + 1] + photo[k + 2] / 256 - 32768 : NaN
}
const sea = (x, z) => {
  const [lon, lat] = [x / EAST + ORIGIN.lon, ((-z / NORTH + ORIGIN.lat) * Math.PI) / 180]
  const [u, v] = [((lon + 180) / 360) * 2 ** ZOOM * 256 - 0.5, ((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * 2 ** ZOOM * 256 - 0.5]
  const [i, j] = [Math.floor(u), Math.floor(v)]
  const [a, b] = [u - i, v - j]
  return (pixel(i, j) * (1 - a) + pixel(i + 1, j) * a) * (1 - b) + (pixel(i, j + 1) * (1 - a) + pixel(i + 1, j + 1) * a) * b
}

const LEVEL = 247.346
const [LEFT, TOP, STEP, WIDE, TALL] = [-5800, -6900, 20, 361, 416]
const { rows } = JSON.parse(readFileSync('src/terrain.json', 'utf8'))
const land = JSON.parse(readFileSync('src/land.json', 'utf8'))
const bin = readFileSync('public/land.bin')
const edge = (x, z) => {
  const [i, j] = [Math.round((x + 610) / 2), Math.round((z + 880) / 2)].map((v) => Math.min(960, Math.max(0, v)))
  return bin.readUInt16LE((j * 961 + i) * 2) / 1000 + land.low
}
const known = (i, j) => { const [a, b] = [i * STEP + LEFT + 1400, j * STEP + TOP + 1400].map((v) => v / 20); return a >= 0 && b >= 0 && a <= 140 && b <= 140 ? rows[b][a] - LEVEL : null }
const raw = Float64Array.from({ length: WIDE * TALL }, (_, k) => known(k % WIDE, Math.floor(k / WIDE)) ?? sea((k % WIDE) * STEP + LEFT, Math.floor(k / WIDE) * STEP + TOP) - LEVEL)
let [drift, count] = [0, 0]
for (let k = 0; k < raw.length; k++) {
  const own = known(k % WIDE, Math.floor(k / WIDE))
  if (own === null) continue
  drift += sea((k % WIDE) * STEP + LEFT, Math.floor(k / WIDE) * STEP + TOP) - LEVEL - own
  count++
}
console.log('elevation offset against terrain.json', (drift / count).toFixed(2))
const blur = (grid, sigma) => {
  const reach = Math.ceil((sigma * 2.5) / STEP)
  const pass = (from, dx, dz) => from.map((_, k) => {
    let [sum, weight] = [0, 0]
    for (let n = -reach; n <= reach; n++) {
      const [i, j] = [(k % WIDE) + n * dx, Math.floor(k / WIDE) + n * dz]
      if (i < 0 || j < 0 || i >= WIDE || j >= TALL) continue
      const w = Math.exp(-((n * STEP) ** 2) / (2 * sigma * sigma))
      sum += from[j * WIDE + i] * w
      weight += w
    }
    return sum / weight
  })
  return pass(pass(grid, 1, 0), 0, 1)
}
const [soft, smooth] = [blur(raw, 26), blur(raw, 70)]
const grid = raw.map((h, k) => {
  const [x, z] = [(k % WIDE) * STEP + LEFT, Math.floor(k / WIDE) * STEP + TOP]
  const own = known(k % WIDE, Math.floor(k / WIDE))
  const mask = 1 - smoothstep(gap(x, z, 200), 50, 170)
  let high = own ?? soft[k]
  high += (smooth[k] - high) * mask
  const [ex, ez] = [Math.min(1310, Math.max(-610, x)), Math.min(1040, Math.max(-880, z))]
  const away = Math.hypot(ex - x, ez - z)
  if (mask && away < 120) high += (edge(ex, ez) - smooth[Math.round((ez - TOP) / STEP) * WIDE + Math.round((ex - LEFT) / STEP)]) * mask * (1 - smoothstep(away, 0, 120))
  return Math.max(high, 225.4 - 0.7 - LEVEL)
})
writeFileSync('public/land-far.bin', Buffer.from(Uint16Array.from(grid, (h) => Math.round((h + 100) * 200)).buffer))
const level = (x, z) => grid[Math.round((z - TOP) / STEP) * WIDE + Math.round((x - LEFT) / STEP)]

const taken = new Set(JSON.parse(readFileSync('src/map.json', 'utf8')).buildings.map((b) => b.id))
const houses = []
for (const e of elements) {
  if (!e.tags?.building || taken.has(e.id) || !ways.has(e.id) || ['roof', 'parking', 'garages', 'garage'].includes(e.tags.building)) continue
  const pts = ways.get(e.id).slice(0, -1)
  const [cx, cz] = [0, 1].map((k) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length)
  const area = Math.abs(pts.reduce((sum, p, i) => sum + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2
  const levels = Number(e.tags['building:levels']) || (e.tags.building === 'apartments' ? 9 : area > 1500 ? 2 : area > 420 ? 3 : 1)
  const away = Math.min(...pts.map((p) => gap(p[0], p[1], 600)))
  if (area < 25 || cx > -560 || (Math.max(Math.abs(cx - 350), Math.abs(cz - 80)) < 975) || away > (levels > 4 ? 560 : 190) || cx < -5750 || cz < -6850) continue
  if (away < (levels > 1 ? 9 : 13)) continue
  const name = (e.tags.name ?? '').replace(/^(ТЦ|ТРЦ|Магазин) |[«»"]/g, '')
  houses.push({ kind: ['retail', 'commercial', 'office', 'kindergarten', 'industrial', 'service', 'warehouse'].includes(e.tags.building), levels, name: name.length > 24 || /^(ЖК|ЖД|РП|Жилой|Тяговая|Хозяйственный|ГУ|Общежитие)/.test(name) ? '' : name, pts: pts.map((p) => p.map((v) => +v.toFixed(1))) })
}

let seed = 7
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0
  return seed / 4294967296
}
const woods = elements.filter((e) => e.tags?.natural === 'wood' || e.tags?.landuse === 'forest').map((e) => {
  const rings = e.members ? e.members.filter((m) => m.geometry).map((m) => m.geometry.filter(Boolean).map((g) => [(g.lon - ORIGIN.lon) * EAST, -(g.lat - ORIGIN.lat) * NORTH])) : ways.has(e.id) ? [ways.get(e.id)] : []
  const all = rings.flat()
  return { sides: rings.flatMap((r) => r.slice(1).map((b, i) => [r[i], b])), box: [0, 1].flatMap((k) => all.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [1e9, -1e9])) }
})
const wooded = (x, z) => woods.some(({ sides, box }) => x > box[0] && x < box[1] && z > box[2] && z < box[3] && sides.reduce((odd, [a, b]) => (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd), false))
const yards = new Map()
for (const { pts } of houses) for (const [i, a] of pts.entries()) for (const [x, z] of resample([a, pts[(i + 1) % pts.length]], 4)) yards.set(`${Math.floor(x / 8)},${Math.floor(z / 8)}`, true)
const built = (x, z) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => yards.has(`${Math.floor(x / 8) + a},${Math.floor(z / 8) + b}`)))
const inner = (x, z) => Math.max(Math.abs(x - 350), Math.abs(z - 80)) < 966
const [trees, groves] = [[], []]
for (let x = -5780; x < -600; x += 9) for (let z = -6880; z < 1000; z += 9) {
  const [px, pz] = [x + rand() * 8, z + rand() * 8]
  const away = gap(px, pz, 420)
  if (away >= 420 || inner(px, pz) || !(away < 75 || rand() < 0.36) || !wooded(px, pz) || built(px, pz)) continue
  const old = px > -1400 && pz > -1400
  if (away < 75) { if (away > 15) trees.push([px, pz, rand() < 0.5 ? 0 : 1, 0.85 + rand() * 0.6]) } else if (!old) groves.push([Math.round(px), Math.round(pz), rand() < 0.5 ? 0 : 1, +(8 + rand() * 8).toFixed(1)])
}
for (const [line, off] of [[street, 11.4], [avenue, 14.6]]) for (let i = 4; i < line.length - 4; i++) {
  const [a, b] = [line[i - 1], line[i + 1]]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  for (const side of [-1, 1]) {
    if (rand() < 0.45) continue
    const out = off + 3.6 + rand() * 3
    const [x, z] = [line[i][0] - ((b[1] - a[1]) / len) * side * out, line[i][1] + ((b[0] - a[0]) / len) * side * out]
    if (inner(x, z) || built(x, z) || gap(x, z, 60) < off || tram.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5.5) || trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 6)) continue
    trees.push([x, z, 2 + Math.floor(rand() * 2), 0.65 + rand() * 0.4])
  }
}

const climb = (line) => Math.max(...line.slice(5).map((p, i) => Math.abs(level(...p) - level(...line[i])) / Math.hypot(p[0] - line[i][0], p[1] - line[i][1])))
console.log({ street: street.length * 6, avenue: avenue.length * 6, tram: tram.length, closing: Math.hypot(tram[0][0] - tram.at(-1)[0], tram[0][1] - tram.at(-1)[1]).toFixed(2), stops: stops.map((s) => `${s.name} ${s.s}`), houses: houses.length, trees: trees.length, groves: groves.length, climb: [climb(street), climb(avenue)].map((v) => v.toFixed(3)) })
writeFileSync('src/botanika.json', JSON.stringify({ street, avenue, tram, stops, houses, trees: trees.map(([x, z, k, s]) => [+x.toFixed(1), +z.toFixed(1), k, +s.toFixed(2)]), groves }))
