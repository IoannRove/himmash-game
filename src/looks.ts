import * as THREE from 'three'

type RGB = [number, number, number]
export type Look = {
  sun: RGB; light: RGB; power: number; env: number; hemi: [RGB, RGB, number]
  horizon: [RGB, RGB]; mid: [RGB, RGB]; top: RGB; clouds: [number, number]; cloud: [RGB, RGB, RGB]; glow: number; disc: number
  fog: RGB; haze: number; exposure: number; bloom: number; windows: number; lamps: number; flakes: boolean
  shade: RGB; bright: RGB; saturation: number; contrast: number; vignette: number; grain: number; ao: number; homes?: boolean; bare?: boolean
}

const now: Look = {
  sun: [-0.661, 0.2, 0.734], light: [1, 0.78, 0.55], power: 4.1, env: 1.15, hemi: [[0.58, 0.68, 0.9], [0.6, 0.6, 0.66], 0.5],
  horizon: [[0.6, 0.63, 0.74], [1.45, 0.86, 0.48]], mid: [[0.4, 0.5, 0.7], [0.88, 0.68, 0.62]], top: [0.13, 0.25, 0.5], clouds: [0.48, 0.78], cloud: [[0.46, 0.48, 0.58], [0.92, 0.76, 0.74], [1.7, 1.12, 0.74]], glow: 1, disc: 1,
  fog: [0.7, 0.68, 0.74], haze: 0.0014, exposure: 0.92, bloom: 0.34, windows: 1, lamps: 0, flakes: true,
  shade: [0.94, 0.95, 1.1], bright: [1.05, 1, 0.95], saturation: 1, contrast: 0.25, vignette: 0.45, grain: 0.016, ao: 0,
}

export const LOOKS: Record<string, Look> = {
  now,
  day: { ...now,
    sun: [-0.62, 0.42, 0.66], light: [1, 0.93, 0.84], power: 4.6, env: 0.75, hemi: [[0.5, 0.66, 1], [0.7, 0.72, 0.78], 0.35],
    horizon: [[0.62, 0.74, 0.9], [0.86, 0.88, 0.92]], mid: [[0.3, 0.5, 0.82], [0.42, 0.6, 0.86]], top: [0.07, 0.2, 0.52], clouds: [0.58, 0.9], cloud: [[0.62, 0.68, 0.78], [1, 1, 1.02], [1.2, 1.17, 1.1]], glow: 0.12, disc: 1,
    fog: [0.68, 0.77, 0.88], haze: 0.0008, exposure: 0.74, bloom: 0.1, windows: 0.12, flakes: false,
    shade: [0.97, 0.99, 1.04], bright: [1.01, 1, 0.98], saturation: 1.08, contrast: 0.3, vignette: 0.15, grain: 0.012, ao: 1 },
  sunset: { ...now,
    sun: [-0.76, 0.115, 0.64], light: [1, 0.55, 0.28], power: 6, env: 0.95, hemi: [[0.62, 0.5, 0.95], [0.75, 0.5, 0.55], 0.45],
    horizon: [[0.66, 0.42, 0.62], [2.1, 0.8, 0.3]], mid: [[0.4, 0.34, 0.68], [1.35, 0.55, 0.46]], top: [0.12, 0.16, 0.46], clouds: [0.42, 0.72], cloud: [[0.42, 0.28, 0.48], [1.25, 0.55, 0.6], [2.4, 0.95, 0.45]], glow: 1.2, disc: 1,
    fog: [0.86, 0.52, 0.5], haze: 0.0019, exposure: 0.8, bloom: 0.42, windows: 1.3, flakes: false,
    shade: [0.9, 0.9, 1.16], bright: [1.08, 0.99, 0.92], saturation: 1.28, contrast: 0.45, vignette: 0.35, grain: 0.012, ao: 1 },
  evening: { ...now,
    sun: [0.4, 0.6, 0.6], light: [0.4, 0.55, 1], power: 0.22, env: 0.34, hemi: [[0.3, 0.42, 0.85], [0.3, 0.3, 0.42], 0.22],
    horizon: [[0.2, 0.24, 0.42], [0.42, 0.3, 0.4]], mid: [[0.09, 0.13, 0.3], [0.14, 0.15, 0.32]], top: [0.018, 0.035, 0.11], clouds: [0.5, 0.85], cloud: [[0.1, 0.11, 0.2], [0.16, 0.16, 0.28], [0.24, 0.2, 0.3]], glow: 0, disc: 0,
    fog: [0.13, 0.16, 0.28], haze: 0.0034, exposure: 1.15, bloom: 0.5, windows: 1.5, lamps: 260, flakes: true,
    shade: [0.92, 0.96, 1.14], bright: [1.05, 1, 0.93], saturation: 1.1, contrast: 0.4, vignette: 0.4, grain: 0.02, ao: 0.8 },
  yard: { ...now,
    sun: [0.5, 0.7, -0.5], light: [0.35, 0.45, 0.9], power: 0.12, env: 0.5, hemi: [[0.36, 0.42, 0.66], [0.5, 0.42, 0.4], 0.62],
    horizon: [[0.12, 0.1, 0.12], [0.2, 0.13, 0.1]], mid: [[0.022, 0.028, 0.06], [0.03, 0.03, 0.06]], top: [0.006, 0.01, 0.03], clouds: [0.5, 0.9], cloud: [[0.02, 0.022, 0.04], [0.04, 0.035, 0.05], [0.05, 0.04, 0.05]], glow: 0, disc: 0,
    fog: [0.035, 0.034, 0.052], haze: 0.0032, exposure: 1, bloom: 0.42, windows: 1.25, lamps: 40, flakes: true,
    shade: [0.98, 0.97, 1.05], bright: [1.03, 1, 0.92], saturation: 0.92, contrast: 0.4, vignette: 0.45, grain: 0.022, ao: 1, homes: true },
  overcast: { ...now,
    sun: [-0.4, 0.8, 0.45], light: [0.92, 0.95, 1], power: 0.75, env: 0.95, hemi: [[0.8, 0.84, 0.9], [0.6, 0.61, 0.64], 0.55],
    horizon: [[0.7, 0.72, 0.75], [0.74, 0.75, 0.76]], mid: [[0.58, 0.61, 0.66], [0.62, 0.64, 0.67]], top: [0.44, 0.48, 0.54], clouds: [0.2, 0.9], cloud: [[0.5, 0.53, 0.58], [0.66, 0.68, 0.72], [0.76, 0.77, 0.79]], glow: 0, disc: 0,
    fog: [0.66, 0.69, 0.73], haze: 0.0034, exposure: 0.8, bloom: 0.12, windows: 0.7, flakes: true,
    shade: [0.97, 1, 1.03], bright: [1, 1, 0.99], saturation: 0.72, contrast: 0.35, vignette: 0.3, grain: 0.045, ao: 1.15 },
}

LOOKS.autumn = { ...LOOKS.yard, bare: true, flakes: false, exposure: 1.3 }

const asked = new URLSearchParams(location.search).get('look')
export const LIVE = !asked
export const LOOK = LOOKS[asked ?? 'yard'] ?? LOOKS.yard
export const rgb = (c: RGB) => new THREE.Color(...c)

export const night = { value: LOOK.lamps ? 1 : 0 }
export const hour = { x: 1, y: 1 }
export const air = {
  uHour: { value: hour }, uTone: { value: new THREE.Color() }, uAway: { value: new THREE.Color() }, uToward: { value: new THREE.Color() }, uSunWay: { value: new THREE.Vector2() }, uHaze: { value: 0 },
  uPlume: { value: new THREE.Color() }, uWarm: { value: new THREE.Color() }, uVapour: { value: new THREE.Color() },
}
export function breathe(look: Pick<Look, 'fog' | 'horizon' | 'sun' | 'haze'>) {
  air.uTone.value.setRGB(...look.fog)
  air.uAway.value.setRGB(...look.horizon[0])
  air.uToward.value.setRGB(...look.horizon[1])
  air.uSunWay.value.set(look.sun[0], look.sun[2]).normalize()
  air.uHaze.value = look.haze * 0.3
  air.uPlume.value.setRGB(...look.fog).multiplyScalar(2.6).add(new THREE.Color(0.06, 0.05, 0.046))
  air.uWarm.value.setRGB(...look.fog).multiplyScalar(0.6).add(new THREE.Color(0.24, 0.15, 0.1))
  air.uVapour.value.setRGB(...look.fog).lerp(new THREE.Color(0.62, 0.64, 0.7), 0.7)
}
breathe(LOOK)
