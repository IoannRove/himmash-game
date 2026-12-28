import * as THREE from 'three'
import type RAPIER from '@dimforge/rapier3d-compat'
import type { Room } from '../actions'
import { atlas, busy, Grid, preparePhysical, zone } from './light'
import { album, Kit } from './kit'
import type { Plan } from './plan'
import { cafe } from './cafe'
import { church } from './church'
import { palace } from './dk'
import { flat } from './flat'
import { gate } from './gate'
import { house } from './house'
import { shop } from './shop'

const FLOOR = -300

export async function createInteriors(world: RAPIER.World, renderer: THREE.WebGLRenderer) {
  preparePhysical()
  await album.decode().catch(() => null)
  const inside = new THREE.Scene()
  inside.background = new THREE.Color(0x020203)
  const grid = new Grid(0xffffff, 1)
  const beams = [2048, 1024].map((size) => {
    const light = new THREE.SpotLight(0xffffff, 0, 30, 1, 0.5, 2)
    light.castShadow = true
    light.shadow.mapSize.set(size, size)
    light.shadow.camera.near = 0.15
    light.shadow.bias = -0.0004
    light.shadow.normalBias = 0.02
    light.shadow.radius = 4
    inside.add(light, light.target)
    return light
  })
  const bulbs = [0, 1].map(() => {
    const light = new THREE.PointLight(0xffffff, 0, 6, 2)
    inside.add(light)
    return light
  })
  inside.add(grid)

  const plans: Plan[] = [house, palace, shop, church, cafe, gate, flat].map((make, i) => make(new THREE.Vector3(-300 + i * 130, FLOOR, 0)))
  const kits = plans.map((plan) => new Kit(world, plan.origin))
  const lit = plans.map(() => null as Promise<Uint16Array<ArrayBuffer> | undefined> | null)
  const fetchLight = (index: number) => lit[index] ??= fetch(`${import.meta.env.BASE_URL}rooms/${plans[index].key}.bin`).then(async (r) => (r.ok && !r.headers.get('content-type')?.includes('html') ? new Uint16Array(await r.arrayBuffer()) : undefined), () => undefined)
  const light = plans.map(() => null as THREE.Data3DTexture | null)
  const pictures = plans.map(() => [] as THREE.WebGLRenderTarget[])
  const count = (plan: Plan) => new THREE.Vector3(...plan.high).sub(new THREE.Vector3(...plan.low)).divideScalar(plan.cell).round()
  const outline = (plan: Plan) => new THREE.Box3(new THREE.Vector3(...plan.low).add(plan.origin), new THREE.Vector3(...plan.high).add(plan.origin))

  const pmrem = new THREE.PMREMGenerator(renderer)
  const cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const blank = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType })
  let empty: THREE.Texture | null = null
  const capture = (index: number) => {
    const eye = new THREE.CubeCamera(0.05, 60, cube)
    empty ??= pmrem.fromCubemap(blank.texture).texture
    inside.environment = empty
    pictures[index] = plans[index].zones.map((z) => {
      eye.position.set(...z.eye).add(plans[index].origin)
      eye.updateMatrixWorld()
      const tone = renderer.toneMapping
      renderer.toneMapping = THREE.NoToneMapping
      busy.value = true
      eye.update(renderer, inside)
      busy.value = false
      renderer.toneMapping = tone
      return pmrem.fromCubemap(cube.texture)
    })
  }

  const fill = new THREE.PointLight(0xffe8cc, 1.6, 4.2, 1.6)
  inside.add(fill)
  let current = -1
  let area = -1
  let time = 0
  const enter = (index: number) => {
    const [plan, kit] = [plans[index], kits[index]]
    if (current >= 0) {
      kits[current].dispose()
      kits[current] = new Kit(world, plans[current].origin)
      light[current]!.dispose()
      pictures[current].forEach((target) => target.dispose())
      pictures[current] = []
    }
    current = index
    area = -1
    if (!kit.group.parent) {
      plan.build(kit)
      kit.finish()
      inside.add(kit.group)
      light[index] = atlas(count(plan))
      fetchLight(index).then((data) => {
        if (!data || !kit.group.parent) return
        light[index]!.dispose()
        light[index] = atlas(count(plan), data)
        if (current === index) grid.texture = light[index]
        pictures[index].forEach((target) => target.dispose())
        pictures[index] = []
      })
    }
    kit.group.visible = true
    grid.texture = light[index]
    grid.intensity = plan.bright
    grid.boundingBox.copy(outline(plan))
    grid.resolution.copy(count(plan))
    beams.forEach((l, i) => {
      const beam = kit.beams[i]
      l.intensity = (beam?.power ?? 0) * plan.bright
      if (!beam) return
      l.color.set(beam.color)
      l.angle = beam.angle
      l.penumbra = beam.soft ?? 0.5
      l.position.set(...beam.at).add(plan.origin)
      l.target.position.set(...beam.to).add(plan.origin)
    })
  }
  const update = (dt: number, hero: THREE.Vector3, eye: THREE.Vector3) => {
    fill.position.set(hero.x + (eye.x - hero.x) * 0.7, hero.y + 2, hero.z + (eye.z - hero.z) * 0.7)
    const index = plans.reduce((best, plan, i) => (Math.abs(plan.origin.x - hero.x) < Math.abs(plans[best].origin.x - hero.x) ? i : best), 0)
    if (index !== current) enter(index)
    const [plan, kit] = [plans[index], kits[index]]
    time += dt
    const local = hero.clone().sub(plan.origin)
    kit.ticks.forEach((tick) => tick(dt, time, local))
    kit.people.forEach((person) => person.animate(dt, 0))
    bulbs.forEach((l, i) => {
      const bulb = kit.bulbs[i]
      l.intensity = (bulb?.power ?? 0) * plan.bright
      if (!bulb) return
      l.color.set(bulb.color)
      l.distance = bulb.reach
      l.position.set(...bulb.at).add(plan.origin)
    })
    if (!pictures[index].length) {
      capture(index)
      area = -1
    }
    const here = Math.max(0, plan.zones.findIndex((z) => local.x >= z.low[0] && local.x <= z.high[0] && local.y >= z.low[1] - 0.3 && local.y <= z.high[1] && local.z >= z.low[2] && local.z <= z.high[2]))
    if (here !== area) {
      area = here
      const z = plan.zones[here]
      for (const [to, from] of [[zone.low, z.low], [zone.high, z.high], [zone.eye, z.eye]] as const) Object.assign(to, { x: from[0] + plan.origin.x, y: from[1] + plan.origin.y, z: from[2] + plan.origin.z })
      inside.environment = pictures[index][here].texture
    }
  }
  const rooms: Room[] = plans.map((plan) => ({ ...plan.room, entry: new THREE.Vector3(...plan.entry).add(plan.origin) }))
  if (import.meta.env.DEV) Object.assign(window, { interiors: { plans, kits, inside, grid, beams, bake: async (index: number) => {
    const { bake } = await import('./bake')
    const plan = plans[index]
    const result = await bake({ group: kits[index].group, box: outline(plan), count: count(plan), beams: kits[index].beams, origin: plan.origin, open: new THREE.Vector3(...plan.entry).add(plan.origin).add(new THREE.Vector3(0, 1.2, 0)), voxel: plan.voxel, blur: plan.zones.length < 3 })
    light[index] = grid.texture = atlas(count(plan), result.data)
    pictures[index] = []
    return result
  } } })
  const warm = async () => { for (const index of plans.keys()) await fetchLight(index) }
  return { inside, rooms, update, warm }
}
