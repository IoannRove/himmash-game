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

export function slope(x: number, z: number, dx: number, dz: number) {
  return Math.atan2(height(x + dx, z + dz) - height(x - dx, z - dz), 2 * Math.hypot(dx, dz))
}
