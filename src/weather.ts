import * as THREE from 'three'

export type Weather = 'frost' | 'snow' | 'grey' | 'thaw'
export type Forecast = 'live' | Weather
type Four = [number, number, number, number]
type Sky = {
  /** shares of the road kinds on the main streets: wet, packed snow, dry, slush */
  main: Four
  /** the same shares in the side streets and yards */
  yard: Four
  /** share of the sky closed by the clouds */
  dull: number
  /** the least density of the haze */
  haze: number
  /** share of the snowflakes in the air */
  fall: number
  /** fresh snow over the packed one */
  fresh: number
  /** slush at the stops and crossings */
  slosh: number
  /** drops from the eaves */
  drip: number
}

export const SKIES: Record<Weather, Sky> = {
  frost: { main: [0, 0, 1, 0], yard: [0, 1, 0, 0], dull: 0, haze: 0, fall: 0.07, fresh: 0, slosh: 0.42, drip: 0 },
  snow: { main: [0, 1, 0, 0], yard: [0, 1, 0, 0], dull: 1, haze: 0.0062, fall: 1, fresh: 1, slosh: 0.36, drip: 0 },
  grey: { main: [0, 0, 0, 1], yard: [0, 1, 0, 0], dull: 1, haze: 0.0022, fall: 0, fresh: 0.25, slosh: 0, drip: 0 },
  thaw: { main: [1, 0, 0, 0], yard: [0, 0, 0, 1], dull: 0.94, haze: 0.0028, fall: 0, fresh: 0, slosh: 0.5, drip: 1 },
}

export const weather = {
  uMain: { value: new THREE.Vector4() }, uYard: { value: new THREE.Vector4() },
  uFall: { value: 0 }, uFresh: { value: 0 }, uSlosh: { value: 0 }, uDrip: { value: 0 },
}

export function settle(sky: Sky) {
  weather.uMain.value.set(...sky.main)
  weather.uYard.value.set(...sky.yard)
  weather.uFall.value = sky.fall
  weather.uFresh.value = sky.fresh
  weather.uSlosh.value = sky.slosh
  weather.uDrip.value = sky.drip
}

const TURNS: Weather[] = ['frost', 'snow', 'grey', 'frost', 'thaw', 'grey', 'snow', 'grey']
let real: Weather | undefined
export const outside = () => real ?? TURNS[Math.floor(Date.now() / 10800000) % TURNS.length]

async function ask() {
  try {
    const answer = await fetch('https://api.open-meteo.com/v1/forecast?latitude=56.77&longitude=60.7&current=weather_code,temperature_2m&hourly=snowfall&past_hours=6&forecast_hours=1', { credentials: 'omit', referrerPolicy: 'no-referrer' })
    const { current: { weather_code: code, temperature_2m: warmth }, hourly: { snowfall } } = await answer.json()
    const fallen = snowfall.reduce((sum: number, v: number) => sum + v, 0)
    if (typeof code !== 'number' || typeof warmth !== 'number') return
    real = warmth > 0.5 ? 'thaw' : code > 50 ? 'snow' : code > 2 || fallen > 0.5 ? 'grey' : 'frost'
  } catch {}
}
ask()
setInterval(ask, 1800000)
