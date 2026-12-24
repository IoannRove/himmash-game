import { readFileSync, writeFileSync } from 'node:fs'

const { elements } = JSON.parse(readFileSync('data/osm.json', 'utf8'))
const ORIGIN = { lon: 60.69403, lat: 56.75399 }
const NORTH = 111320
const EAST = NORTH * Math.cos((56.75 * Math.PI) / 180)
const LEVELS = { garages: 1, garage: 1, kiosk: 1, service: 1, kindergarten: 2, school: 3, apartments: 5, house: 1, detached: 1 }
const WIDTH = { primary: 11, secondary: 8.5, tertiary: 8, residential: 7, unclassified: 6, service: 4.6, footway: 2.4, path: 1.6, steps: 2.6 }

const buildings = []
const roads = []
const areas = []
for (const el of elements) {
  if (el.type !== 'way' || !el.tags || !el.geometry) continue
  const pts = el.geometry.map((p) => [
    +((p.lon - ORIGIN.lon) * EAST).toFixed(2),
    +(-(p.lat - ORIGIN.lat) * NORTH).toFixed(2),
  ])
  const t = el.tags
  if (t.building) {
    pts.pop()
    let area = 0
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      area += p[0] * q[1] - q[0] * p[1]
    })
    if (area < 0) pts.reverse()
    const levels = Number(t['building:levels']) || LEVELS[t.building] || (Math.abs(area) / 2 > 250 ? 2 : 1)
    buildings.push({ id: el.id, street: t['addr:street'] ?? '', no: t['addr:housenumber'] ?? '', type: t.building, levels, year: Number(t.start_date) || 0, pts })
  } else if (t.highway && WIDTH[t.highway]) {
    roads.push({ kind: t.highway, name: t.name ?? '', width: WIDTH[t.highway], oneway: t.oneway === 'yes', pts })
  } else {
    const kind = t.amenity === 'parking' ? 'parking' : t.leisure === 'playground' ? 'playground' : t.leisure === 'pitch' ? 'pitch' : t.natural === 'wood' ? 'wood' : null
    if (kind) areas.push({ kind, pts })
  }
}
writeFileSync('src/map.json', JSON.stringify({ buildings, roads, areas }))
console.log({ buildings: buildings.length, roads: roads.length, areas: areas.length })
