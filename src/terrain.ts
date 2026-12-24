import * as THREE from 'three'
import data from './terrain.json'
import land from './land.json'

export const HALF = 960
export const MID = [350, 80]
export const MAP_UV = `(p - vec2(${MID.map((v) => v.toFixed(1)).join(', ')})) / ${(2 * HALF).toFixed(1)} + 0.5`
export const WATER = 225.4 - 247.346
export const RIVER = land.river
export const POND = data.pond

const { half, step, rows } = data
const last = rows.length - 1
const side = HALF + 1
const levels = Float32Array.from(new Uint16Array(await (await fetch(`${import.meta.env.BASE_URL}land.bin`)).arrayBuffer()), (v) => v / 1000 + land.low)

const blend = (grid: (i: number, j: number) => number, fx: number, fz: number) => {
  const [i, j] = [Math.floor(fx), Math.floor(fz)]
  const [a, b] = [fx - i, fz - j]
  return (grid(i, j) * (1 - a) + grid(i + 1, j) * a) * (1 - b) + (grid(i, j + 1) * (1 - a) + grid(i + 1, j + 1) * a) * b
}

export const within = (x: number, z: number, margin = 0) => Math.max(Math.abs(x - MID[0]), Math.abs(z - MID[1])) <= HALF - margin

export function height(x: number, z: number) {
  if (within(x, z, 0.01)) return blend((i, j) => levels[j * side + i], (x - MID[0] + HALF) / 2, (z - MID[1] + HALF) / 2)
  const [fx, fz] = [x, z].map((v) => THREE.MathUtils.clamp((v + half) / step, 0, last - 0.001))
  return Math.max(blend((i, j) => rows[j][i], fx, fz) - 247.346, WATER - 0.7)
}

export const SLIDE = new THREE.CatmullRomCurve3([[59, 456], [94, 470.5], [130, 485.5], [165, 500]].map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(116)

export function along(x: number, z: number) {
  let [best, s] = [Infinity, 0]
  for (let i = 0; i < SLIDE.length; i++) {
    const gap = (SLIDE[i].x - x) ** 2 + (SLIDE[i].z - z) ** 2
    if (gap < best) [best, s] = [gap, i]
  }
  const [a, b] = [SLIDE[Math.max(0, s - 1)], SLIDE[Math.min(SLIDE.length - 1, s + 1)]]
  return { s, gap: Math.sqrt(best), side: Math.sign((b.x - a.x) * (z - SLIDE[s].z) - (b.z - a.z) * (x - SLIDE[s].x)) * Math.sqrt(best) }
}

const { smoothstep } = THREE.MathUtils
for (let j = Math.floor((438 - MID[1] + HALF) / 2); j < (518 - MID[1] + HALF) / 2; j++) for (let i = Math.floor((44 - MID[0] + HALF) / 2); i < (182 - MID[0] + HALF) / 2; i++) {
  const [x, z] = [i * 2 - HALF + MID[0], j * 2 - HALF + MID[1]]
  const { s: index, gap, side: flank } = along(x, z)
  const [a, b] = [SLIDE[Math.min(115, index)], SLIDE[Math.min(115, index) + 1]]
  const s = Math.min(115, index) + (x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)
  const clear = smoothstep(s, 22, 34)
  const [near, far] = flank > 0 ? [4.4, 17 - 5 * clear] : [3 + 1.4 * clear, 6 + 5 * clear]
  if (gap > far) continue
  const run = -4.2 - 4.7 * smoothstep(s, 4, 27) - 4.7 * smoothstep(s, 31, 60) - 2.4 * smoothstep(s, 56, 94) - 0.3 * smoothstep(s, 94, 108) + 0.45 * Math.exp(-(((s - 32) / 2) ** 2)) + 0.46 * Math.exp(-(((s - 66) / 2) ** 2)) + 0.8 * smoothstep(s, 110, 116)
  levels[j * side + i] = THREE.MathUtils.lerp(run + 0.4 * clear * smoothstep(gap, 2, 4.4), levels[j * side + i], smoothstep(gap, near, far))
}

export function slope(x: number, z: number, dx: number, dz: number) {
  return Math.atan2(height(x + dx, z + dz) - height(x - dx, z - dz), 2 * Math.hypot(dx, dz))
}
