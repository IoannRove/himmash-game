import * as THREE from 'three'
import type { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { breathe, hour, LIVE, LOOKS, night, type Look } from './looks'
import type { createSky } from './sky'
import { outside, settle, SKIES, type Forecast } from './weather'

export type Mode = 'live' | 'morning' | 'noon' | 'sunset' | 'night' | 'fast'
type Key = { alt: number; look: Look; lamps: number; lit: number; shine: number }

const yard = LOOKS.yard
const KEYS: Key[] = [
  { alt: -8, look: yard, lamps: 1, lit: 1, shine: 1 },
  { alt: -5, lamps: 1, lit: 1, shine: 1, look: { ...yard,
    light: [0.4, 0.52, 1], power: 0.25, env: 0.55, hemi: [[0.34, 0.46, 0.86], [0.4, 0.4, 0.5], 0.6],
    horizon: [[0.17, 0.21, 0.4], [0.5, 0.28, 0.3]], mid: [[0.06, 0.11, 0.3], [0.11, 0.13, 0.32]], top: [0.015, 0.035, 0.12], cloud: [[0.06, 0.08, 0.17], [0.12, 0.11, 0.2], [0.3, 0.17, 0.22]],
    fog: [0.11, 0.14, 0.27], haze: 0.0028, exposure: 1.05, shade: [0.93, 0.96, 1.12], saturation: 1.05 } },
  { alt: -1, lamps: 0.8, lit: 0.85, shine: 0.85, look: { ...LOOKS.sunset,
    power: 0.5, env: 0.8, hemi: [[0.55, 0.55, 0.95], [0.7, 0.52, 0.6], 0.55],
    horizon: [[0.42, 0.34, 0.56], [1.35, 0.55, 0.3]], mid: [[0.2, 0.24, 0.52], [0.7, 0.4, 0.45]], top: [0.07, 0.12, 0.34], cloud: [[0.22, 0.18, 0.34], [0.75, 0.36, 0.46], [1.5, 0.6, 0.34]], glow: 0.9,
    fog: [0.45, 0.34, 0.45], haze: 0.0019, exposure: 0.98, bloom: 0.38, windows: 1 } },
  { alt: 3, lamps: 0, lit: 0.4, shine: 0.45, look: { ...LOOKS.sunset,
    light: [1, 0.6, 0.33], power: 4, env: 0.85, hemi: [[0.55, 0.56, 0.98], [0.72, 0.6, 0.66], 0.55],
    horizon: [[0.66, 0.54, 0.7], [1.7, 0.82, 0.4]], mid: [[0.36, 0.44, 0.76], [1, 0.62, 0.55]], top: [0.1, 0.19, 0.5], glow: 0.9,
    fog: [0.74, 0.6, 0.64], haze: 0.0014, exposure: 0.8, bloom: 0.26, saturation: 1.14, contrast: 0.36, vignette: 0.25 } },
  { alt: 10, lamps: 0, lit: 0.12, shine: 0.16, look: { ...LOOKS.day,
    light: [1, 0.86, 0.66], power: 4.8, env: 0.95, hemi: [[0.56, 0.69, 1], [0.8, 0.8, 0.86], 0.62],
    horizon: [[0.66, 0.76, 0.92], [1.08, 0.94, 0.8]], mid: [[0.32, 0.52, 0.85], [0.55, 0.66, 0.85]], glow: 0.3, fog: [0.71, 0.76, 0.86], haze: 0.0009, exposure: 0.74, bloom: 0.12 } },
  { alt: 30, look: { ...LOOKS.day, power: 2.7, env: 0.7, exposure: 0.68, bloom: 0.08 }, lamps: 0, lit: 0.07, shine: 0.14 },
]

const blend = <T>(a: T, b: T, k: number): T => (typeof a === 'number' ? a + ((b as number) - a) * k
  : Array.isArray(a) ? a.map((v, i) => blend(v, (b as unknown[])[i], k))
  : typeof a === 'object' ? Object.fromEntries(Object.entries(a as object).map(([name, v]) => [name, blend(v, (b as Record<string, unknown>)[name], k)]))
  : a) as T

function sunAt(time: number) {
  const rad = Math.PI / 180
  const days = time / 86400000 + 2440587.5 - 2451545
  const g = (357.529 + 0.98560028 * days) * rad
  const long = (280.459 + 0.98564736 * days + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad
  const tilt = (23.439 - 3.6e-7 * days) * rad
  const dec = Math.asin(Math.sin(tilt) * Math.sin(long))
  const turn = ((18.697374558 + 24.06570982441908 * days) * 15 + 60.7) * rad - Math.atan2(Math.cos(tilt) * Math.sin(long), Math.cos(long))
  const lat = 56.77 * rad
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(turn))
  const azimuth = Math.atan2(-Math.cos(dec) * Math.sin(turn), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(turn))
  return { alt: alt / rad, azimuth: azimuth / rad }
}

const sky = (time: number) => {
  const sun = sunAt(time)
  const next = KEYS.findIndex((key) => key.alt > sun.alt)
  const [a, b] = next < 0 ? [KEYS[KEYS.length - 1], KEYS[KEYS.length - 1]] : next === 0 ? [KEYS[0], KEYS[0]] : [KEYS[next - 1], KEYS[next]]
  const mix = blend(a, b, a === b ? 0 : (sun.alt - a.alt) / (b.alt - a.alt))
  const step = (v: number) => Math.round(v * 4) / 4
  const way = (alt: number) => {
    const [up, round] = [THREE.MathUtils.degToRad(alt), THREE.MathUtils.degToRad(step(sun.azimuth))]
    return new THREE.Vector3(Math.cos(up) * Math.sin(round), Math.sin(up), -Math.cos(up) * Math.cos(round))
  }
  const moon = new THREE.Vector3(...yard.sun).normalize()
  const risen = THREE.MathUtils.smoothstep(sun.alt, -8, -5)
  return {
    look: { ...mix.look, sun: moon.clone().lerp(way(step(sun.alt)), risen).normalize().toArray(), disc: THREE.MathUtils.smoothstep(sun.alt, -1.5, 0.5) },
    beam: moon.clone().lerp(way(Math.max(2.5, step(sun.alt))), risen).normalize().toArray() as number[],
    under: blend([0.5, 0.54, 0.64], [0.16, 0.14, 0.16], mix.lamps),
    shadow: THREE.MathUtils.smoothstep(sun.alt, 0, 3.5),
    lamps: mix.lamps, lit: mix.lit, shine: mix.shine,
  }
}

const cover = (look: Look, lamps: number, dull: number, haze: number): Look => {
  const [r, g, b] = look.fog
  const mist = r * 0.3 + g * 0.55 + b * 0.15
  const sheet = (k: number) => [mist * 0.95 + lamps * 0.05, mist + lamps * 0.04, mist * 1.07 + lamps * 0.038].map((v) => v * k) as [number, number, number]
  const { lerp } = THREE.MathUtils
  return { ...blend(look, { ...look,
    light: [0.92, 0.95, 1], power: look.power * 0.02, env: lerp(0.95, look.env, lamps), hemi: blend([sheet(1.1), sheet(0.85), 0.75], look.hemi, lamps),
    horizon: [sheet(1.02), sheet(1.05)], mid: [sheet(0.9), sheet(0.94)], top: sheet(0.74), clouds: [0.2, 0.9], cloud: [sheet(0.78), sheet(0.96), sheet(1.06)], glow: 0, disc: 0,
    fog: sheet(1), exposure: lerp(0.66, look.exposure, lamps), shade: blend([0.94, 1, 1.07], look.shade, lamps), bright: blend([0.98, 1, 1.02], look.bright, lamps), saturation: look.saturation * 0.85 }, dull), haze: Math.max(look.haze, haze) }
}

export function createDaytime(scene: THREE.Scene, renderer: THREE.WebGLRenderer, paint: ReturnType<typeof createSky>['paint'], bloom: UnrealBloomPass, output: OutputPass, ao: { value: number }) {
  const glows = new Map<THREE.MeshStandardMaterial, number>()
  const bulbs = new Map<THREE.PointLight, number>()
  scene.traverse((o) => {
    if (o instanceof THREE.PointLight && o.intensity) bulbs.set(o, o.intensity)
    for (const material of [(o as THREE.Mesh).material ?? []].flat() as THREE.MeshStandardMaterial[]) {
      if (material.isMeshStandardMaterial && material.emissiveIntensity && material.emissive.getHex()) glows.set(material, material.emissiveIntensity)
    }
  })
  const posed = () => {
    const today = Math.floor((Date.now() + 5 * 3600000) / 86400000) * 86400000 - 5 * 3600000
    const day = Array.from({ length: 288 }, (_, i) => ({ time: today + i * 300000, alt: sunAt(today + i * 300000).alt }))
    const noon = day.reduce((a, b) => (a.alt > b.alt ? a : b))
    if (mode === 'morning') return day.find((m) => m.alt > 4)!.time
    if (mode === 'noon') return noon.time
    if (mode === 'sunset') return day.find((m) => m.time > noon.time && m.alt < 2.5)!.time
    return today
  }
  let mode = (localStorage.getItem('himmash-time') ?? 'live') as Mode
  let started = Date.now()
  let pinned = posed()
  const target = () => sky(mode === 'live' ? Date.now() : mode === 'fast' ? started + (Date.now() - started) * 60 : pinned)
  let shown = target()
  let from = shown
  let passed = 2
  let lit = 1
  let forecast = (localStorage.getItem('himmash-weather') ?? 'live') as Forecast
  const wanted = () => SKIES[forecast === 'live' ? outside() : forecast]
  let goal = wanted()
  let air = goal
  let before = goal
  let turned = 1
  settle(goal)

  const update = (dt: number, indoors: boolean) => {
    if (!LIVE) return
    if (wanted() !== goal) {
      before = air
      goal = wanted()
      turned = 0
    }
    turned = Math.min(1, turned + dt / 14)
    air = turned < 1 ? blend(before, goal, THREE.MathUtils.smoothstep(turned, 0, 1)) : goal
    settle(air)
    passed = Math.min(2, passed + dt)
    shown = passed < 2 ? blend(from, target(), THREE.MathUtils.smoothstep(passed, 0, 2)) : target()
    const open = cover(shown.look, shown.lamps, air.dull, air.haze)
    const look = indoors ? yard : open
    hour.x = night.value = indoors ? 1 : shown.lamps
    hour.y = indoors ? 1 : shown.lit
    const shine = indoors ? 1 : shown.shine
    if (Math.abs(shine - lit) > 0.004 || (shine === 1 && lit !== 1)) {
      lit = shine
      for (const [material, base] of glows) material.emissiveIntensity = base * (base > 1.5 && !material.emissiveMap ? shine ** 2.5 : shine)
      for (const [light, base] of bulbs) light.intensity = base * (0.25 + 0.75 * shine)
    }
    renderer.toneMappingExposure = look.exposure
    bloom.strength = look.bloom
    output.uniforms.uShade.value = look.shade
    output.uniforms.uBright.value = look.bright
    output.uniforms.uGrade.value = [look.saturation, look.contrast, look.vignette, look.grain]
    ao.value = look.ao
    breathe(open)
    paint(open, shown.beam, shown.under, shown.shadow * (1 - air.dull * 0.88), dt, passed === 2 && turned === 1)
  }
  update(1, false)
  return {
    update,
    get mode() { return mode },
    get forecast() { return forecast },
    turn(next: Forecast) {
      forecast = next
      localStorage.setItem('himmash-weather', next)
    },
    choose(next: Mode) {
      from = shown
      passed = 0
      mode = next
      started = Date.now()
      pinned = posed()
      localStorage.setItem('himmash-time', next)
    },
  }
}
