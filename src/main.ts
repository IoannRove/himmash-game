import './project'
import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { createSky } from './sky'
import { createGround } from './ground'
import { Snow } from './snow'
import { HALF, height, MID, POND, within } from './terrain'
import { createChurch } from './church'
import { createStefan } from './stefan'
import { createMosque, MOSQUE_IDS } from './mosque'
import { createHeritage, OFFICE, SCHOOL } from './heritage'
import { createEkran, EKRAN_ID } from './ekran'
import { createDam } from './dam'
import { createFactory } from './factory'
import { switchSignals } from './props'
import { cull, fuse, pool, stillShadows } from './batch'
import { createYards } from './yards'
import { createCourtyards } from './courtyards'
import { createCourts } from './courts'
import { createPark } from './park'
import { createShore } from './shore'
import { createBotanika } from './botanika'
import { createFun } from './fun'
import { createInzhenernaya } from './inzhenernaya'
import { createInteriors } from './interiors'
import { createQuests } from './quests'
import { actions, say, type Room } from './actions'
import map from './map.json'
import west from './botanika.json'
import { createBuildings } from './buildings'
import { createTowers } from './towers'
import { createDk, BASE, dkPoint, DK_ID } from './dk'
import { createProps, wind } from './props'
import { CABINS, Car, CarKind, herd } from './car'
import { Person } from './person'
import { Crowd, Traffic } from './life'
import { Friends } from './net'
import { Sound } from './sound'
import '@fontsource/russo-one/cyrillic.css'
import '@fontsource/russo-one/latin.css'
import '@fontsource/oswald/cyrillic-600.css'
import '@fontsource/oswald/latin-600.css'
import { LIVE, LOOK, night } from './looks'
import { createDaytime } from './daytime'
import { createSettings } from './settings'
import { createFacades } from './facade'
import { lampMaps, lightDistrict } from './lamps'
import { addShopfronts } from './shops'
import { SHELTERS } from './project'
import { createEditor } from './editor'
import { createStreet } from './street'
import { createYard, yardPoint } from './yard'
import { stage } from './boot'
import { hangWires, track, Trolleys } from './trolley'
import { Ride } from './ride'
import { layRails, Trams } from './tram'
import { Sledge } from './sledge'
import { ZIU } from './ziu'

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!

await RAPIER.init()
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
world.mapNewSoftBodies = () => {}
const cells = HALF + 5
const field = new Float32Array((cells + 1) ** 2)
for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) field[i + j * (cells + 1)] = height(MID[0] + j * 2 - cells, MID[1] + i * 2 - cells)
world.createCollider(RAPIER.ColliderDesc.heightfield(cells, cells, field, { x: 2 * cells, y: 1, z: 2 * cells }).setTranslation(MID[0], 0, MID[1]).setFriction(1))
for (const [x, z, w, d] of [[HALF, 0, 1, HALF], [-HALF, -177.5, 1, 782.5], [-HALF, 802.5, 1, 157.5], [0, HALF, HALF, 1], [0, -HALF, HALF, 1]]) {
  world.createCollider(RAPIER.ColliderDesc.cuboid(w, 50, d).setTranslation(MID[0] + x, 10, MID[1] + z))
}

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = LOOK.exposure
document.body.prepend(renderer.domElement)

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 5000)

const context = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, kind: string, options?: object) => RenderingContext | null
HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, options?: object) {
  return context.call(this, kind, kind === '2d' ? { ...options, willReadFrequently: true } : options)
} as typeof HTMLCanvasElement.prototype.getContext
const sent = new WeakSet<THREE.Texture>()
const photos = new Map<string, typeof THREE.Texture.prototype.source>()
const upload = async (next: string) => {
  const waiting = new Map<unknown, Set<THREE.Texture>>()
  scene.traverse((o) => {
    for (const material of [(o as THREE.Mesh).material ?? []].flat()) for (const texture of Object.values(material)) {
      if (!(texture instanceof THREE.Texture) || !texture.image || sent.has(texture)) continue
      sent.add(texture)
      if (texture.image instanceof HTMLImageElement) {
        if (!photos.has(texture.image.src)) photos.set(texture.image.src, texture.source)
        texture.source = photos.get(texture.image.src)!
      }
      if (!waiting.has(texture.image)) waiting.set(texture.image, new Set())
      waiting.get(texture.image)!.add(texture)
    }
  })
  for (const [image, textures] of waiting) {
    for (const texture of textures) renderer.initTexture(texture)
    if (image instanceof HTMLCanvasElement) image.width = image.height = 0
  }
  renderer.getContext().flush()
  await stage(next)
}

await stage('Насыпаю снег')
const { light: sun, update: updateSky, paint } = createSky(renderer, scene)
const snow = new Snow(renderer, scene)
const ground = createGround(scene, snow)
await Promise.all(['Russo One', 'Oswald'].map((font) => document.fonts.load(`600 40px "${font}"`, 'ПродуктыOzon')))
await stage('Строю дома')
createBuildings(scene, world, new Set([DK_ID, ...MOSQUE_IDS, OFFICE, SCHOOL, EKRAN_ID, 56670467, 405901471, 90315300, 159009226, 976185087, 56670395, ...map.buildings.filter((b) => b.street === 'улица Орденоносцев' && b.levels === 25).map((b) => b.id)]))
await upload('Ставлю башни и ДК')
await createTowers(scene, world, renderer)
await createDk(scene, world)
await upload('Строю церковь')
await createChurch(scene, world)
createStefan(scene, world)
createMosque(scene, world)
createHeritage(scene, world)
createEkran(scene, world)
const updateDam = await createDam(scene, world)
await upload('Строю завод')
await createFactory(scene, world)
await upload('Расставляю фонари и остановки')
createProps(scene, world, ground, renderer)
createStreet(scene, world)
await upload('Чищу дворы')
createYards(scene, world, ground)
createCourtyards(scene, world, ground)
createCourts(scene, world, ground)
createInzhenernaya(scene, world)
await upload('Сажаю парк')
const updatePark = await createPark(scene, world)
createShore(scene, world)
const botanika = createBotanika(scene, world)
await upload('Обживаю двор')
const updateYard = LOOK.homes ? await createYard(scene, world) : null
await upload('Открываю магазины')
addShopfronts(scene)
const interiors = await createInteriors(world, renderer)
await stage('Вставляю окна')
const updateFacades = await createFacades(scene)
const { light: street, update: updateLamps } = lightDistrict(scene)
for (const { value } of Object.values(lampMaps)) renderer.initTexture(value!)
scene.traverse((o) => {
  const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
  if (material?.isMeshStandardMaterial && material.emissiveIntensity && !material.userData.look) {
    material.userData.look = true
    material.emissiveIntensity *= LOOK.windows
  }
  if ((o as THREE.Points).isPoints) o.visible = LOOK.flakes
})
fuse(scene)
pool(scene)
const updateStill = street && stillShadows(renderer, scene, camera, street)
const updateShade = LIVE ? stillShadows(renderer, scene, camera, sun) : null

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LOOK.ao ? 2 : 4 }))
if (LOOK.ao) composer.renderTarget2.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
const shade = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
const covering = new THREE.ShaderMaterial({
  uniforms: { tDepth: { value: null as THREE.Texture | null }, uInverse: { value: camera.projectionMatrixInverse }, uProject: { value: camera.projectionMatrix } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDepth; uniform mat4 uInverse, uProject; varying vec2 vUv;
    vec3 place(vec2 uv){ vec4 p = uInverse * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main(){
      vec3 p = place(vUv);
      float far = -p.z;
      float dark = 0.0;
      if (far < 260.0) {
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        vec2 grid = mod(floor(gl_FragCoord.xy), 4.0);
        float spin = fract((grid.x * 4.0 + grid.y) * 0.618034) * 6.2831;
        for (int ring = 0; ring < 2; ring++) {
          float reach = ring == 0 ? 0.45 : 2.2;
          for (int i = 0; i < 8; i++) {
            float a = spin + float(i) * 2.39996;
            float r = reach * sqrt((float(i) + 0.5) / 8.0);
            vec3 d = place(vUv + vec2(cos(a), sin(a)) * r * vec2(uProject[0][0], uProject[1][1]) * 0.5 / far) - p;
            float l = length(d);
            dark += max(dot(d / max(l, 1e-4), n) - 0.14 - far * 0.0012, 0.0) * smoothstep(reach * 2.0, reach * 0.6, l) * 0.125;
          }
        }
        dark *= 1.0 - smoothstep(140.0, 260.0, far);
      }
      gl_FragColor = vec4(dark, far, 0.0, 1.0);
    }`,
})
const cover = new FullScreenQuad(covering)
class Occlusion extends ShaderPass {
  render(...[r, write, read, dt, mask]: Parameters<ShaderPass['render']>) {
    covering.uniforms.tDepth.value = read.depthTexture
    r.setRenderTarget(shade)
    cover.render(r)
    super.render(r, write, read, dt, mask)
  }
}
const occlusion = new Occlusion({
  uniforms: { tDiffuse: { value: null }, tShade: { value: null }, uAo: { value: LOOK.ao } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse, tShade; uniform float uAo; varying vec2 vUv;
    void main(){
      ivec2 size = textureSize(tShade, 0);
      ivec2 at = ivec2(floor(vUv * vec2(size) - 0.5));
      float own = texelFetch(tShade, clamp(ivec2(vUv * vec2(size)), ivec2(0), size - 1), 0).g;
      vec2 sum = vec2(0.0);
      for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) {
        vec2 s = texelFetch(tShade, clamp(at + ivec2(x, y), ivec2(0), size - 1), 0).rg;
        sum += vec2(s.r, 1.0) * (0.001 + step(abs(s.g - own), 0.25 + own * 0.04));
      }
      float dark = sum.r / sum.g;
      vec4 c = texture2D(tDiffuse, vUv);
      c.rgb *= mix(vec3(1.0), pow(vec3(clamp(1.0 - dark * 0.9, 0.0, 1.0)), vec3(1.0, 0.97, 0.9)), uAo);
      gl_FragColor = isnan(dot(c, c)) || isinf(dot(c, c)) ? vec4(0.0, 0.0, 0.0, 1.0) : c;
    }`,
})
occlusion.uniforms.tShade.value = shade.texture
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), LOOK.bloom, 0.75, 1.35)
const view = new RenderPass(scene, camera)
composer.addPass(view)
if (LOOK.ao) composer.addPass(occlusion)
composer.addPass(bloom)
const output = new OutputPass()
Object.assign(output.uniforms, { uTime: { value: 0 }, uShade: { value: LOOK.shade }, uBright: { value: LOOK.bright }, uGrade: { value: [LOOK.saturation, LOOK.contrast, LOOK.vignette, LOOK.grain] } })
output.material.fragmentShader = output.material.fragmentShader
  .replace('void main()', 'uniform float uTime; uniform vec3 uShade, uBright; uniform vec4 uGrade;\nvoid main()')
  .replace(/}\s*$/, `
      vec3 c = gl_FragColor.rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = max(mix(vec3(l), c, uGrade.x), 0.0);
      c = mix(c * uShade, c * uBright, smoothstep(0.08, 0.6, l));
      c = mix(c, c * c * (3.0 - 2.0 * c), uGrade.y);
      float d = distance(vUv, vec2(0.5));
      c *= 1.0 - smoothstep(0.45, 0.95, d) * uGrade.z;
      c += (fract(sin(dot(vUv * 917.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * uGrade.w;
      gl_FragColor = vec4(c, 1.0);
    }`)
output.needsSwap = LOOK.ao > 0
composer.addPass(output)
if (LOOK.ao) Object.assign(composer.renderTarget1, { samples: 0, depthBuffer: false })

let quality = +(localStorage.getItem('himmash-quality') ?? 1)
let scale = 1
const resize = () => {
  const w = innerWidth
  const h = innerHeight
  const ratio = quality ? Math.min(devicePixelRatio, LOOK.ao ? 1.25 : 1.5) * scale : 0.8 * Math.min(1, scale + 0.2)
  renderer.setPixelRatio(ratio)
  renderer.setSize(w, h)
  composer.setPixelRatio(ratio)
  composer.setSize(w, h)
  shade.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2))
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

await stage('Прогреваю машины')
const cars: Car[] = []
const park = (kind: CarKind, color: number, u: number, v: number, turn: number, snowy = true) => {
  const p = dkPoint(u, v)
  const car = new Car(kind, color, scene, snowy)
  car.activate(world, p.x, p.z, 0.58 + turn)
  cars.push(car)
  return car
}
const mine = park('nine', 0x7c1420, 26, 22, Math.PI / 2, false)
park('sedan', 0xb9bdc1, 5, 21, 0.1)
park('sedan', 0x1f252c, 11, 21, 0)
park('nine', 0x2d4d3a, 47, 21, 0)
park('suv', 0xe5e3dd, 53, 21, Math.PI)
park('sedan', 0x34506e, 59, 21, 0)
park('suv', 0x3b3531, -3, 21, Math.PI)

if (LOOK.homes) {
  const p = yardPoint(11.6, 8.8)
  const car = new Car('nine', 0x5f7358, scene, !LOOK.bare)
  car.activate(world, p.x, p.z, Math.atan2(0.5114, 0.8593) - 1.35)
  cars.push(car)
}
const crowded = (x: number, z: number, yaw: number) => cars.some((c) => {
  const p = c.group.position
  if (Math.hypot(p.x - x, p.z - z) > 6) return false
  const way = new THREE.Vector3(0, 0, 1).applyQuaternion(c.group.quaternion)
  return [-1.7, 0, 1.7].some((a) => [-1.7, 0, 1.7].some((b) => Math.hypot(x + Math.sin(yaw) * a - p.x - way.x * b, z + Math.cos(yaw) * a - p.z - way.z * b) < 2.25))
})
const kinds: CarKind[] = ['sedan', 'nine', 'vesta', 'suv', 'logan', 'solaris', 'sedan', 'jolion', 'gazelle', 'vesta']
const colors = [0xe5e3dd, 0x1f252c, 0xb9bdc1, 0x5a6066, 0x6f1d1d, 0x34506e, 0x8d8a80]
const main = map.roads.filter((r) => /Грибоедова|Орденоносцев/.test(r.name)).flatMap((r) => r.pts)
for (const { kind, pts } of map.areas) {
  if (kind !== 'parking') continue
  const sides = pts.slice(1).map((b, i) => ({ a: pts[i], b, len: Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]) }))
  const spin = Math.sign(sides.reduce((sum, { a, b }) => sum + a[0] * b[1] - b[0] * a[1], 0))
  const full = cars.length + 13
  for (const { a, b, len } of sides) for (let s = 1.8; s < len - 1.5; s += 2.9) {
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    const [x, z] = [a[0] + d[0] * s - d[1] * spin * 2.6, a[1] + d[1] * s + d[0] * spin * 2.6]
    if (track.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3.6)) continue
    const n = Math.round(Math.abs(x * 3 + z * 7))
    if (n % 4 === 0 || cars.length > full || !within(x, z, 12) || !main.some((p) => Math.hypot(p[0] - x, p[1] - z) < 130) || [-2, 0, 2].some((k) => ground.at(x - d[1] * k, z + d[0] * k) & 4) || crowded(x, z, Math.atan2(-d[1], d[0]))) continue
    const car = new Car(kinds[n % kinds.length], colors[(n >> 1) % 7], scene, n % 5 > 0)
    car.activate(world, x, z, Math.atan2(-d[1], d[0]) + (n % 3 ? Math.PI : 0))
    car.sync()
    cars.push(car)
  }
}
map.roads.filter((r) => r.kind === 'service').forEach((r, n) => {
  for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (len < 16 || !within(a[0], a[1], 12) || !main.some((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) < 130) || cars.length > 125) continue
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    for (let s = 6; s < len - 6; s += 6.5) {
      const [x, z] = [a[0] + d[0] * s - d[1] * (r.width / 2 + 0.7), a[1] + d[1] * s + d[0] * (r.width / 2 + 0.7)]
      if (track.some((p) => Math.hypot(p[0] - x, p[1] - z) < 3.6)) continue
      if ((n + i + Math.round(s)) % 3 === 0 || [-2.4, 0, 2.4].some((k) => ground.at(x + d[0] * k - d[1], z + d[1] * k + d[0]) || cars.some((c) => Math.hypot(c.group.position.x - x, c.group.position.z - z) < 6)) || crowded(x, z, Math.atan2(d[0], d[1]))) continue
      const car = new Car(kinds[(n + i + Math.round(s)) % kinds.length], colors[(n * 3 + Math.round(s)) % 7], scene, true)
      car.activate(world, x, z, Math.atan2(d[0], d[1]))
      car.sync()
      cars.push(car)
    }
  }
})

const gathering = [[24, 7.4], [25.3, 7.9], [24.6, 8.8], [32, 4], [33, 4.6], [58, 5], [59.2, 5.4], [20, 9.5]].map(([u, v]) => {
  const p = dkPoint(u, v, BASE + 0.012)
  return u > 30 && u < 40 ? p : p.setY(height(p.x, p.z))
})
if (LOOK.homes) gathering.unshift(...[[-1.6, 5.4], [6.4, 7.6], [8.2, 8], [-3.6, 2.2], [-8.6, 9.6]].map(([s, o]) => yardPoint(s, o)))
gathering.push(...SHELTERS.flatMap(([x, z, face], i) => [[-1.3, 0.5], [0.6, 1.2], [1.7, 0.3]].slice(0, 2 + (i % 2)).map(([s, o]) => {
  const [px, pz] = [x + Math.cos(face) * s + Math.sin(face) * o, z - Math.sin(face) * s + Math.cos(face) * o]
  return new THREE.Vector3(px, height(px, pz) + 0.05, pz)
})))
await stage('Зову соседей')
const spawn = dkPoint(29, 21.5)
const walk: number[] | null = JSON.parse(sessionStorage.getItem('himmash-walk') ?? 'null')
const start = walk ? new THREE.Vector3(walk[0], 0, walk[1]) : spawn
const traffic = new Traffic(scene, world, 44, start)
const trolleys = new Trolleys(scene, world)
hangWires(scene)
layRails(scene, world)
const crowd = new Crowd(scene, world, ground.at, 56, gathering)

const hero = new Person(0, scene)
const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, walk ? height(start.x, start.z) + 1.1 : 0.92, start.z))
const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.3), body)
const walker = world.createCharacterController(0.03)
walker.enableAutostep(0.36, 0.2, false)
walker.enableSnapToGround(0.35)
walker.setMaxSlopeClimbAngle(0.85)

const headlight = new THREE.SpotLight(0xffe0b0, 0, 48, 0.55, 0.7, 1.5)
scene.add(headlight, headlight.target)
const dome = new THREE.PointLight(0xffd9a8, 0, 1.35, 1.2)
scene.add(dome)

const keys = new Set<string>()
const leave = (at: THREE.Vector3, turn: number, floor = height(at.x, at.z)) => {
  body.setTranslation({ x: at.x, y: floor + 0.95, z: at.z }, true)
  body.setNextKinematicTranslation({ x: at.x, y: floor + 0.95, z: at.z })
  capsule.setEnabled(true)
  velocity.set(0, 0, 0)
  fall = 0
  facing = turn
  hero.group.scale.setScalar(1)
  hero.group.rotation.set(0, facing, 0)
  scene.add(hero.group)
}
const trams = new Trams(scene, world, hero, (sum) => quests.pay(sum), leave)
const ride = new Ride(hero, trolleys, (sum) => quests.pay(sum), leave)
const sledge = new Sledge(scene, world, hero, leave)
const second = new Sledge(scene, world, hero, leave)
second.group.visible = false
const fun = createFun({
  scene, world, hero, leave, pay: (sum) => quests.pay(sum), free: () => !driving && !room && !ride.bus && !sledge.on && !trams.on,
  foot: () => new THREE.Vector3().copy(body.translation()).add(new THREE.Vector3(0, -0.88, 0)),
})
const friends = new Friends(scene, interiors.inside, interiors.rooms, world, cars, [...cars, ...traffic.cars.map((t) => t.car)].map((c) => c.color), keys, trolleys, ride, trams)
let taken: number[] | null = null
let driving: Car | null = null
let sound: Sound | null = null
let playing = false
let yaw = walk?.[2] ?? 0.58 + Math.PI
let pitch = 0.1
let facing = yaw
let fall = 0
let grounded = true
let look = 0
const velocity = new THREE.Vector3()

const nearest = () => {
  const p = body.translation()
  return [...cars, ...traffic.cars.map((t) => t.car)]
    .map((car) => ({ car, gap: Math.hypot(car.group.position.x - p.x, car.group.position.z - p.z) }))
    .filter((c) => c.gap < 3.6 && c.car.group.parent && !c.car.locked).sort((a, b) => a.gap - b.gap)[0]?.car
}
let room: Room | null = null
let busy = false
const pass = (target: Room | null) => {
  if (busy) return
  busy = true
  keys.clear()
  $('#fade').classList.add('on')
  sound?.door()
  setTimeout(() => {
    const [x, z] = target ? [0, 0] : room!.door
    const to = target ? target.entry : new THREE.Vector3(x, room!.step ?? height(x, z), z)
    body.setTranslation({ x: to.x, y: to.y + 0.95, z: to.z }, true)
    body.setNextKinematicTranslation({ x: to.x, y: to.y + 0.95, z: to.z })
    yaw = facing = target ? target.yaw : room!.face
    pitch = 0.1
    velocity.set(0, 0, 0)
    fall = 0
    room = target
    view.scene = target ? interiors.inside : scene
    view.scene.add(hero.group)
    if (sound) sound.indoors = !!target
    if (target) say(target.name, 3)
    setTimeout(() => {
      $('#fade').classList.remove('on')
      busy = false
    }, 180)
  }, 320)
}
const mount = () => {
  sledge.sit()
  capsule.setEnabled(false)
  velocity.set(0, 0, 0)
  look = 0
}
const reachable = () => {
  const p = body.translation()
  const foot = new THREE.Vector3(p.x, p.y - 0.88, p.z)
  if (driving || busy) return undefined
  if (ride.helm) return ride.offer(foot)
  if (fun.on) return fun.offer()
  if (trams.on) return trams.offer(foot)
  const act = actions.filter((a) => !!a.aboard === !!ride.bus && (!a.ready || a.ready()) && a.at.distanceTo(foot) < a.reach).sort((a, b) => a.at.distanceTo(foot) - b.at.distanceTo(foot))[0]
  if (sledge.on) return { label: 'слезть со снегоката', run: () => sledge.rise() }
  if (act) return act
  if (!room && !ride.bus && sledge.group.position.distanceTo(foot) < 1.6) return { label: `сесть на снегокат, F: ${sledge.towed ? 'бросить верёвку' : 'взять за верёвку'}`, run: () => mount() }
  const trip = room ? undefined : ride.offer(foot) ?? trams.offer(foot)
  if (trip || ride.bus) return trip
  if (room) return room.entry.distanceTo(foot) < 1.7 ? { label: 'выйти на улицу', run: () => pass(null) } : undefined
  const door = interiors.rooms.find((r) => Math.hypot(r.door[0] - p.x, r.door[1] - p.z) < 2.3)
  return door && { label: `войти: ${door.name}`, run: () => pass(door) }
}
const toggleCar = () => {
  if (room || busy) return
  if (fun.on) return fun.rise()
  if (trams.on) return trams.exit()
  if (ride.bus) return ride.exit()
  if (sledge.on) return sledge.rise()
  if (!driving && (sledge.towed || sledge.group.position.distanceTo(place()) < 1.6)) return void (sledge.towed = !sledge.towed)
  if (driving) {
    const from = driving.group.position.clone()
    from.y = Math.max(from.y, height(from.x, from.z)) + 0.9
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(driving.group.quaternion).setY(0).normalize()
    const left = new THREE.Vector3(front.z, 0, -front.x)
    const ways = [left.clone().multiplyScalar(1.75), left.clone().multiplyScalar(-1.75), front.clone().multiplyScalar(-3.4), front.clone().multiplyScalar(3.4)]
    const open = ways.find((way) => !world.castRay(new RAPIER.Ray(from, way), 1 + 0.4 / way.length(), true, RAPIER.QueryFilterFlags.ONLY_FIXED)) ?? ways[0]
    const side = from.add(open)
    body.setTranslation({ x: side.x, y: Math.max(side.y + 0.2, height(side.x, side.z) + 0.95), z: side.z }, true)
    capsule.setEnabled(true)
    facing = Math.atan2(side.x - driving.group.position.x, side.z - driving.group.position.z)
    driving = null
    taken = null
    hero.stand()
    hero.group.scale.setScalar(1)
    hero.group.rotation.set(0, facing, 0)
    scene.add(hero.group)
  } else {
    const bus = ride.near(place())
    if (bus) {
      ride.steer(bus)
      capsule.setEnabled(false)
      velocity.set(0, 0, 0)
      look = 0
      return sound?.door(true)
    }
    const car = nearest()
    if (!car) return
    taken = cars.includes(car) ? [car.group.position.x, car.group.position.z] : null
    if (!cars.includes(car)) {
      traffic.take(car)
      cars.push(car)
    }
    driving = car
    car.brush()
    capsule.setEnabled(false)
  }
  sound?.door(true)
}

addEventListener('keydown', (e) => {
  if (!playing || e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return
  if (e.code === 'Space') e.preventDefault()
  keys.add(e.code)
  if (e.code === 'KeyF') toggleCar()
  if (e.code === 'KeyT' && driving && sound) say(sound.tune(), 3)
  if (e.code === 'KeyH' && trams.driving) trams.bell()
  if (e.code === 'KeyV' && trams.driving) trams.inside = !trams.inside
  if (e.code === 'KeyH' && (driving || ride.helm)) {
    dispatchEvent(new CustomEvent('horn', { detail: 0 }))
    friends.honk()
  }
  if (e.code === 'KeyP') {
    const to = friends.next()
    if (!to) say('Пока некуда: позови друзей по ссылке.', 3)
    else if (quests.busy()) say('Сначала закончи дело или отложи его клавишей X.')
    else if (room) say('Сначала выйди на улицу.')
    else if (ride.bus) say('Сначала выйди из троллейбуса.')
    else if (trams.on) say('Сначала выйди из трамвая.')
    else if (sledge.on) say('Сначала слезь со снегоката.')
    else if (fun.on) say('Сначала встань: клавиша F.')
    else {
      if (driving) driving.activate(world, to.x, to.z, to.yaw)
      else body.setTranslation({ x: to.x, y: height(to.x, to.z) + 1.1, z: to.z }, true)
      yaw = to.yaw
      say(`Ты рядом: ${to.name}`, 3)
    }
  }
  if (e.code === 'KeyE') reachable()?.run()
  if (e.code === 'KeyN') settings.sound()
  if (e.code === 'KeyB') editor.show()
  if (e.code === 'KeyM' || (e.code === 'Escape' && atlas.canvas.classList.contains('on'))) atlas.canvas.classList.toggle('on')
  const stop = STOPS[(Number(e.code.replace('Digit', '')) + 9) % 10]
  if (stop && atlas.canvas.classList.contains('on')) {
    atlas.canvas.classList.remove('on')
    if (quests.busy()) say('Такси подождёт: сначала закончи дело или отложи его клавишей X.')
    else if (room) say('Сначала выйди на улицу.')
    else if (ride.bus) say('Сначала выйди из троллейбуса.')
    else if (trams.on) say('Сначала выйди из трамвая.')
    else if (sledge.on) say('Сначала слезь со снегоката.')
    else if (fun.on) say('Сначала встань: клавиша F.')
    else {
      const [name, x, z, face] = stop
      if (driving) driving.activate(world, x, z, face)
      else body.setTranslation({ x, y: height(x, z) + 1.1, z }, true)
      yaw = face
      pitch = 0.12
      if (stop === STOPS[9]) trams.call()
      say(name, 3)
    }
  }
  if (e.code === 'KeyR' && ride.helm) trolleys.rail(ride.bus!)
  if (e.code === 'KeyR' && driving) {
    const p = driving.group.position
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(driving.group.quaternion)
    driving.activate(world, p.x, p.z, Math.atan2(f.x, f.z), Math.max(p.y, height(p.x, p.z)))
  }
  if (e.code === 'KeyG') settings.quality()
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== renderer.domElement) return
  yaw -= e.movementX * 0.0024
  pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.0018, -0.35, 1.1)
  look = 1.6
})
renderer.domElement.addEventListener('click', () => playing && Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {}))

const button = $<HTMLButtonElement>('form button')
const nameInput = $<HTMLInputElement>('#name')
$('form').addEventListener('submit', (e) => {
  e.preventDefault()
  if (playing) return
  button.blur()
  localStorage.setItem('himmash-name', nameInput.value)
  nameInput.blur()
  playing = true
  sessionStorage.removeItem('himmash-walk')
  mine.body!.wakeUp()
  sound = new Sound(world)
  sound.muted = settings.muted
  $('#start').classList.add('off')
  $('#hud').classList.add('on')
  Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {})
})

HTMLCanvasElement.prototype.getContext = context as typeof HTMLCanvasElement.prototype.getContext
const mini = $<HTMLCanvasElement>('#map').getContext('2d')!
const atlas = $<HTMLCanvasElement>('#atlas').getContext('2d')!
const STOPS: [string, number, number, number][] = [
  ['ДК «Химмаш»', spawn.x, spawn.z, -2.6], ['Церковь на горке', -262, 768, -1.2], ['Плотинка', -92, 603, 2.6], ['Поворот на Орденоносцев', -98, 392, 3.3],
  ['Башни на Орденоносцев', -269.5, 128.7, 3.43], ['Набережная', -270, -30, 2.4], ['Лодочная станция', 281, -752, 3.3], ['Инженерная улица', 870.6, -118, 0.25], ['Проходная «Уралхиммаша»', 1082, -258, 2.4], ['Ботаника, трамвай', -4030, -4931.5, 2.6],
]
const plan = document.createElement('canvas')
plan.width = plan.height = 2 * HALF
const pg = plan.getContext('2d', { willReadFrequently: true })!
pg.drawImage(ground.canvas, 0, 0, 2 * HALF, 2 * HALF)
ground.canvas.width = ground.canvas.height = 0
const image = pg.getImageData(0, 0, 2 * HALF, 2 * HALF)
for (let i = 0; i < image.data.length; i += 4) {
  const [r, g, b] = image.data.subarray(i, i + 3)
  const c = r > 100 ? [214, 196, 188] : g > 100 ? [120, 104, 108] : b > 200 ? [92, 66, 84] : [46, 38, 44]
  image.data.set(c, i)
}
pg.putImageData(image, 0, 0)
pg.setTransform(1, 0, 0, 1, HALF - MID[0], HALF - MID[1])
pg.fillStyle = '#35506b'
pg.beginPath()
for (const [x, z] of POND) pg.lineTo(x, z)
pg.fill()
pg.setTransform(1, 0, 0, 1, 0, 0)

const beyond = { street: new Path2D(), avenue: new Path2D(), tram: new Path2D(), houses: new Path2D() }
for (const line of ['street', 'avenue', 'tram'] as const) west[line].forEach(([x, z], i) => (i ? beyond[line].lineTo(x, z) : beyond[line].moveTo(x, z)))
beyond.tram.closePath()
for (const { pts } of west.houses) {
  pts.forEach(([x, z], i) => (i ? beyond.houses.lineTo(x, z) : beyond.houses.moveTo(x, z)))
  beyond.houses.closePath()
}
const sketch = (g: CanvasRenderingContext2D, thin: number) => {
  g.fillStyle = '#5c4254'
  g.fill(beyond.houses)
  for (const [path, color, wide] of [[beyond.street, '#d6c4bc', 15], [beyond.avenue, '#d6c4bc', 21], [beyond.tram, '#e2564a', thin]] as const) {
    g.strokeStyle = color
    g.lineWidth = wide
    g.stroke(path)
  }
}
const editor = createEditor({
  me: () => (room ? { x: room.door[0], z: room.door[1], yaw: room.face } : { x: place().x, z: place().z, yaw }),
  walk: (x, z, turn) => {
    if (quests.busy()) return say('Сначала закончи дело или отложи его клавишей X.')
    if (room) return say('Сначала выйди на улицу.')
    if (ride.bus) return say('Сначала выйди из троллейбуса.')
    if (trams.on) return say('Сначала выйди из трамвая.')
    if (sledge.on) return say('Сначала слезь со снегоката.')
    if (fun.on) return say('Сначала встань: клавиша F.')
    if (driving) driving.activate(world, x, z, turn)
    else body.setTranslation({ x, y: height(x, z) + 1.1, z }, true)
    yaw = turn
    pitch = 0.12
  },
  rebuild: (plan) => friends.rebuild(plan),
  host: () => friends.host,
  toggle: () => keys.clear(),
})

const STEP = 1 / 60
const obstacles: THREE.Vector3[] = []
const fleet: Car[] = []
const nose = new THREE.Vector3()
const beacon = new THREE.Vector3()
let slow = 0
let fast = 0
let floor = 0
let tried = { fps: 0, scale: 1 }
let bank = 0
let stride = 0
let left = false
let last = performance.now()
let frames = 0
let tick = 0
const shown = { dial: '', tip: '' }
let since = last

const place = () => {
  const { x, y, z } = body.translation()
  return driving ? driving.group.position : sledge.on ? sledge.group.position : new THREE.Vector3(x, y - 0.88, z)
}

function step(dt: number) {
  const pressed = (...codes: string[]) => codes.some((c) => keys.has(c))
  const forward = +pressed('KeyW', 'ArrowUp') - +pressed('KeyS', 'ArrowDown')
  const right = +pressed('KeyD', 'ArrowRight') - +pressed('KeyA', 'ArrowLeft')
  for (const car of cars) {
    const { x, z } = car.group.position
    car.body?.setEnabled(car === driving || botanika.solid(x, z))
    if (car === driving) car.drive(dt, forward, -right, pressed('Space'), ground.banks)
    else if (car.pilot) car.drive(dt, car.pilot.gas, car.pilot.turn, false, ground.banks)
    else if (car.body && !car.body.isSleeping()) car.drive(dt, 0, 0, true, ground.banks)
  }
  const at = place()
  if (!room) {
    botanika.follow(at.x, at.z)
    obstacles.length = 0
    obstacles.push(at)
    for (const car of cars) obstacles.push(car.group.position)
    for (const { person } of crowd.people) obstacles.push(person.group.position)
    for (const r of friends.remote.values()) if (!r.state.bus && !r.state.tram) obstacles.push(r.car ? r.car.group.position : r.person.group.position)
    traffic.update(dt, obstacles, performance.now() / 1000, [...trolleys.spots, ...trams.spots], driving || ride.bus || trams.on ? crowd.people.map((c) => c.person.group.position) : [at, ...crowd.people.map((c) => c.person.group.position)])
    if (ride.helm) ride.bus!.pilot = { gas: forward, turn: -right, brake: pressed('Space') }
    const course = ride.bus?.group.rotation.y ?? 0
    trolleys.update(dt, obstacles.filter((o) => o === at || !cars.some((car) => car.group.position === o)), [...traffic.cars, ...cars.filter((car) => car !== driving).map((car) => ({ car }))], performance.now() / 1000, ride.bus)
    if (ride.bus && !ride.helm) yaw += Math.atan2(Math.sin(ride.bus.group.rotation.y - course), Math.cos(ride.bus.group.rotation.y - course))
    trams.update(dt, obstacles.filter((o) => o === at || !cars.some((car) => car.group.position === o)), [...traffic.cars, ...cars.map((car) => ({ car }))], performance.now() / 1000)
    yaw += trams.drift
    trams.drift = 0
    crowd.update(dt, [...cars.map((car) => ({ p: car.group.position, v: new THREE.Vector3(0, 0, car.speed).applyQuaternion(car.group.quaternion) })), ...[sledge, second].filter((s) => s.on).map((s) => ({ p: s.group.position, v: new THREE.Vector3(Math.sin(s.yaw) * s.speed, 0, Math.cos(s.yaw) * s.speed) })), ...traffic.cars.map(({ car, yaw: way, pace: v }) => ({ p: car.group.position, v: new THREE.Vector3(Math.sin(way) * v, 0, Math.cos(way) * v) })), ...trolleys.list.map((t) => ({ p: t.group.position, v: new THREE.Vector3(Math.sin(t.group.rotation.y) * t.pace, 0, Math.cos(t.group.rotation.y) * t.pace) }))], at)
  }

  if (!driving && !sledge.on && !fun.on && !trams.on) {
    const wish = new THREE.Vector3(-right, 0, forward).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + 0)
    if (wish.lengthSq() > 0) wish.normalize()
    wish.multiplyScalar(pressed('ShiftLeft', 'ShiftRight') ? 4.8 : 1.6).multiplyScalar(room || ground.at(body.translation().x, body.translation().z) ? 1 : 0.8)
    if (ride.bus) wish.clampLength(0, 2.4)
    if (room || ride.bus || !fun.skate(dt, velocity, wish, pressed('Space'))) velocity.lerp(ride.seat < 0 && !ride.helm ? wish : wish.set(0, 0, 0), Math.min(1, dt * 9))
    if (wish.lengthSq() > 0 && !ride.bus) {
      const want = Math.atan2(wish.x, wish.z)
      facing += Math.atan2(Math.sin(want - facing), Math.cos(want - facing)) * Math.min(1, dt * 10)
    }
    if (grounded && !ride.bus && pressed('Space')) {
      fall = 4.3
      grounded = false
    }
    if (ride.bus) capsule.setEnabled(false)
    fall = grounded ? -0.4 : fall - 11 * dt
    walker.computeColliderMovement(capsule, { x: velocity.x * dt, y: fall * dt, z: velocity.z * dt })
    const move = walker.computedMovement()
    grounded = !!ride.bus || (fall <= 0 && walker.computedGrounded())
    const p = body.translation()
    if (!ride.bus) body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z })
  }
  if (!room) {
    ride.step(dt, velocity)
    if (ride.bus || trams.on) sledge.towed = false
    sledge.step(dt, forward, -right, pressed('Space'), at)
    if (second.group.visible) second.step(dt, 1, second.pilot?.turn ?? 0, !!second.pilot?.brake, second.group.position)
  }
  fun.step(dt, forward, -right)
  trams.step(dt, forward, right, pressed('Space'), yaw)
  friends.step(dt)
  world.timestep = dt
  world.step()
}

function frame(now: number) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  bank += dt
  fun.loosen()
  while (bank >= STEP) {
    step(STEP)
    bank -= STEP
  }
  for (const car of cars) car.sync()
  fleet.length = 0
  fleet.push(...cars)
  for (const { car } of traffic.cars) fleet.push(car)
  const pace = Math.hypot(velocity.x, velocity.z)
  const seen = ride.place(dt, pace)
  if (seen) body.setTranslation({ x: seen.x, y: seen.y + 0.88, z: seen.z }, true)
  if (!room) sledge.place(dt, snow, hero.group.position.clone().add(new THREE.Vector3(-Math.sin(facing) * 0.12, 0.86, -Math.cos(facing) * 0.12)))
  if (!room && second.group.visible) second.place(dt, snow, second.group.position)
  if (sledge.on) {
    body.setTranslation({ x: sledge.group.position.x, y: sledge.group.position.y + 0.88, z: sledge.group.position.z }, true)
    facing = sledge.yaw
  }
  if (fun.on) {
    const at = fun.place()
    body.setTranslation({ x: at.x, y: at.y + 0.88, z: at.z }, true)
    capsule.setEnabled(false)
    velocity.set(0, 0, 0)
    facing = fun.course ?? facing
  }
  if (trams.on) {
    const at = trams.place(dt)
    body.setTranslation({ x: at.x, y: at.y + 0.88, z: at.z }, true)
    capsule.setEnabled(false)
    velocity.set(0, 0, 0)
  }
  const p = body.translation()
  if (!driving && !ride.bus && !sledge.on && !fun.on && !trams.on) {
    hero.group.position.set(p.x, p.y - 0.88, p.z)
    hero.group.rotation.y = facing
  }
  if (driving) hero.sit(driving)
  else if (!ride.bus && !sledge.on && !fun.on && !trams.on) fun.animate(dt, pace, grounded)

  const focus = new THREE.Vector3()
  let distance = room ? 2.5 : 3.6
  if (driving) {
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(driving.group.quaternion)
    look = Math.max(0, look - dt)
    if (look === 0) {
      const want = Math.atan2(f.x, f.z) + (driving.speed < -2 ? Math.PI : 0)
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 3)
      pitch += (0.17 - pitch) * Math.min(1, dt * 2)
    }
    focus.copy(driving.group.position).add(new THREE.Vector3(0, 1.25, 0))
    distance = 5.6 + Math.abs(driving.speed) * 0.05
    headlight.position.copy(driving.group.position).addScaledVector(f, 2.1).add(new THREE.Vector3(0, 0.75, 0))
    headlight.target.position.copy(headlight.position).addScaledVector(f, 12).add(new THREE.Vector3(0, -1.2, 0))
    body.setTranslation({ x: driving.group.position.x, y: driving.group.position.y + 1, z: driving.group.position.z }, false)
  } else if (sledge.on) {
    look = Math.max(0, look - dt)
    if (look === 0) {
      yaw += Math.atan2(Math.sin(sledge.yaw - yaw), Math.cos(sledge.yaw - yaw)) * Math.min(1, dt * 3.5)
      pitch += (0.2 - pitch) * Math.min(1, dt * 2)
    }
    focus.copy(sledge.group.position).add(new THREE.Vector3(0, 1.1, 0))
    distance = 3.1 + Math.abs(sledge.speed) * 0.07
  } else if (fun.on) {
    look = Math.max(0, look - dt)
    if (look === 0 && fun.course !== null) yaw += Math.atan2(Math.sin(fun.course - yaw), Math.cos(fun.course - yaw)) * Math.min(1, dt * 3)
    focus.copy(fun.place()).add(new THREE.Vector3(0, 1.1, 0))
  } else if (ride.helm) {
    const bus = ride.bus!
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(bus.group.quaternion)
    look = Math.max(0, look - dt)
    if (look === 0) {
      yaw += Math.atan2(Math.sin(bus.yaw - yaw), Math.cos(bus.yaw - yaw)) * Math.min(1, dt * 3)
      pitch += (0.2 - pitch) * Math.min(1, dt * 2)
    }
    facing = bus.yaw
    focus.copy(bus.group.position).add(new THREE.Vector3(0, 2.7, 0))
    distance = 13.5
    headlight.position.copy(bus.group.position).addScaledVector(f, ZIU.nose + 0.2).add(new THREE.Vector3(0, 1, 0))
    headlight.target.position.copy(headlight.position).addScaledVector(f, 12).add(new THREE.Vector3(0, -1.2, 0))
  } else if (ride.bus) focus.set(-Math.cos(yaw) * 0.2, ride.seat < 0 ? 1.55 : 1.35, Math.sin(yaw) * 0.2).add(ride.seat < 0 ? seen! : new THREE.Vector3(...ZIU.seats[ride.seat].at).setY(ZIU.floor).applyMatrix4(ride.bus.group.matrixWorld))
  else focus.copy(hero.group.position).add(new THREE.Vector3(-Math.cos(yaw) * 0.42, 1.52, Math.sin(yaw) * 0.42))
  headlight.intensity = driving || ride.helm ? 38 * (0.3 + 0.7 * night.value) : 0
  dome.intensity = (driving ? 0.7 : ride.bus ? 2.2 : 0) * night.value
  dome.distance = ride.bus ? 5 : 1.35
  if (seen) dome.position.set(0, ZIU.ceiling - 0.25, ride.z).applyMatrix4(ride.bus!.group.matrixWorld)
  if (driving) dome.position.set(0, CABINS[driving.kind].top - 0.16, CABINS[driving.kind].seat + 0.42).applyQuaternion(driving.group.quaternion).add(driving.group.position)
  const back = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
  const inside = !!ride.bus && !ride.helm
  if (inside) distance = ride.view(focus, back) + 0.2
  const hit = inside ? null : world.castRay(new RAPIER.Ray(focus, back), distance, true, undefined, undefined, capsule, driving?.body ?? ride.bus?.body ?? body)
  camera.position.copy(focus).addScaledVector(back, Math.max(inside ? 0.05 : 0.5, (hit ? hit.timeOfImpact : distance) - 0.2))
  if (hit) camera.position.y += (1 - hit.timeOfImpact / distance) * (driving || ride.helm ? 2 : 0.55)
  hero.group.visible = !!driving || ride.helm || camera.position.distanceTo(focus) > (ride.bus ? 0.75 : 0.95)
  if (!room) camera.position.y = Math.max(height(camera.position.x, camera.position.z) + 0.25, camera.position.y)
  if (!room) for (const { group } of fleet) {
    const dx = camera.position.x - group.position.x
    const dz = camera.position.z - group.position.z
    if (group === driving?.group || dx * dx + dz * dz > 11.56) continue
    const f = nose.set(0, 0, 1).applyQuaternion(group.quaternion)
    if (Math.abs(dx * f.x + dz * f.z) < 2.7 && Math.abs(dx * f.z - dz * f.x) < 1.25) camera.position.y = Math.max(camera.position.y, group.position.y + 2)
  }
  camera.lookAt(focus)
  camera.fov += (62 + (driving ? Math.min(16, Math.abs(driving.speed) * 0.5) : sledge.on ? Math.min(18, Math.abs(sledge.speed) * 1.7) : Math.min(14, fun.speed * 1.5)) - camera.fov) * Math.min(1, dt * 4)
  if (trams.on) {
    trams.aim(camera, yaw, pitch)
    trams.glow(dome, headlight)
    focus.copy(camera.position)
  }
  if (!playing) {
    const eye = dkPoint(12 + Math.sin(now * 0.00007) * 6, 41, 1.7)
    camera.position.copy(eye)
    camera.lookAt(dkPoint(31, 0, 7.2))
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()

  daytime.update(dt, !!room)
  if (room) interiors.update(dt, hero.group.position, camera.position)
  else {
    for (const { person } of crowd.people) person.group.visible = person.group.position.distanceTo(camera.position) < 110
    for (const r of friends.remote.values()) if (r.car) fleet.push(r.car)
    wind.value = now / 1000
    const near = (p: THREE.Vector3) => p.distanceTo(focus)
    fun.frame(dt, camera.position)
    if (!driving && !ride.bus && !sledge.on && !fun.on && !trams.on) {
      const fell = hero.prints(snow)
      if (fell) sound?.foot(pace, !!ground.at(p.x, p.z), fell > 0)
    }
    for (const person of [...crowd.people.map((c) => c.person), ...[...friends.remote.values()].filter((r) => !r.car).map((r) => r.person)]) if (near(person.group.position) < 24) person.prints(snow)
    for (const car of fleet) car.tracks(snow, near(car.group.position) < 30 ? 0.14 : 0.7, ground.banks)
    snow.update(playing ? focus : camera.position, dt, now / 1000, !!quality)
    updateFacades(camera.position)
    cull(camera)
    switchSignals(now / 1000)
    updateDam?.(now / 1000)
    updatePark(now / 1000)
    updateLamps(playing ? focus : camera.position, dt)
    updateStill?.()
    herd(scene, fleet, camera.position, street ? beacon.copy(night.value ? street.position : focus) : undefined)
    updateYard?.(now / 1000)
    updateSky(playing ? focus : dkPoint(30, 10), now / 1000)
    updateShade?.()
  }
  if (playing) quests.update(dt)
  const speed = driving ? driving.speed : ride.helm ? ride.bus!.pace : sledge.on ? sledge.speed : pace
  friends.update(dt, !playing ? null : { x: driving ? driving.group.position.x : p.x, y: driving ? driving.group.position.y : p.y - 0.88, z: driving ? driving.group.position.z : p.z, yaw: driving ? Math.atan2(2 * (driving.group.quaternion.w * driving.group.quaternion.y + driving.group.quaternion.x * driving.group.quaternion.z), 1 - 2 * (driving.group.quaternion.x ** 2 + driving.group.quaternion.y ** 2)) : facing, speed, car: driving?.kind ?? null, color: driving?.color ?? 0, room: room ? interiors.rooms.indexOf(room) : -1, from: taken, air: !driving && !grounded, bus: ride.bus && [trolleys.list.indexOf(ride.bus), ride.bus.s, ride.aboard, ride.x, ride.z, ride.turn, ride.seat], sled: sledge.on, helm: ride.helm ? [ride.bus!.x, ride.bus!.z, ride.bus!.yaw, ride.bus!.pace, ride.bus!.steer, +ride.bus!.doors, +ride.bus!.off, ride.bus!.served, ride.taken] : null, tram: trams.state() }, driving, driving ? driving.group.position : room ? { x: room.door[0], y: 0, z: room.door[1] } : p)
  if (room || (ride.bus && ride.seat < 0)) {
    stride += pace * dt
    if (stride > (pace > 3 ? 1.1 : 0.72)) {
      stride = 0
      left = !left
      sound?.foot(pace, true, left)
    }
  }
  const [ahead, astern] = [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']].map((codes) => codes.some((c) => keys.has(c)))
  const gas = driving && (driving.speed > 1 ? ahead : ahead || astern) ? 1 : 0
  sound?.update(dt, camera, driving, gas, traffic.cars, [...trolleys.list, ...trams.list], ride.bus ?? trams.train, sledge)

  frames++
  if (now - since > 500) {
    const fps = (frames * 1000) / (now - since)
    $('#fps').textContent = `${Math.round(fps)} к/с`
    slow = playing && !document.hidden && fps > 4 && fps < 50 ? slow + 1 : 0
    fast = playing && fps > 57 ? fast + 1 : 0
    if (slow === 6 && floor < 1e9) {
      slow = 0
      const useless = tried.scale > scale && fps < tried.fps * 1.06
      const before = scale
      if (useless) scale = tried.scale
      else if (scale > 0.6) {
        tried = { fps, scale }
        scale = Math.max(0.6, scale * 0.86)
      }
      floor = useless ? 1e9 : floor + 40
      if (scale !== before) resize()
    }
    if (fast > 40 + floor && scale < 1) {
      fast = 0
      tried = { fps: 0, scale: 1 }
      scale = Math.min(1, scale / 0.86)
      resize()
    }
    frames = 0
    since = now
  }

  if (!editor.open) composer.render()

  tick++
  if (tick % 6 === 0) {
    const dial = driving || ride.helm || trams.driving ? `${Math.round(Math.abs(trams.train?.pace ?? speed) * 3.6)}<small>км/ч</small>` : ''
    if (dial !== shown.dial) $('#speed').innerHTML = shown.dial = dial
    const offer = reachable()
    const ahead = ride.helm ? trolleys.next(ride.bus!) : null
    const tip = trams.on ? trams.tip() : ahead && ride.bus!.off ? `Штанги слетели. ${offer ? `E: ${offer.label}, ` : Math.abs(ride.bus!.pace) > 0.2 ? 'Остановись. ' : ''}R: вернуться на линию` : ahead && !offer ? `Следующая: ${ahead.name || 'новый круг'}${ahead.name ? `, ${Math.max(0, Math.round(ahead.gap))} м` : ''}` : offer ? `E: ${offer.label}` : !driving && !room && !ride.bus && !sledge.on && (sledge.towed || ride.near(place()) || nearest()) ? `F: ${sledge.towed ? 'бросить верёвку' : ride.near(place()) ? 'сесть за руль троллейбуса' : 'сесть в машину'}` : ''
    if (tip !== shown.tip) $('#tip').textContent = shown.tip = tip
  }
  if (atlas.canvas.classList.contains('on')) {
    const { x: hx, z: hz } = driving ? driving.group.position : p
    const away = !room && !within(hx, hz)
    const [left, top, span] = away ? [-6700, -7050, 8300] : [MID[0] - HALF, MID[1] - HALF, 2 * HALF]
    const on = (x: number, z: number) => [((x - left) / span) * 1500, ((z - top) / span) * 1500]
    atlas.fillStyle = '#2e262c'
    atlas.fillRect(0, 0, 1500, 1500)
    atlas.save()
    atlas.scale(1500 / span, 1500 / span)
    atlas.translate(-left, -top)
    if (away) sketch(atlas, 14)
    atlas.drawImage(plan, MID[0] - HALF, MID[1] - HALF, 2 * HALF, 2 * HALF)
    atlas.restore()
    const pin = (x: number, z: number, color: string, r: number) => {
      const [u, v] = on(x, z)
      atlas.fillStyle = color
      atlas.strokeStyle = '#160b14'
      atlas.lineWidth = 4
      atlas.beginPath()
      atlas.arc(u, v, r, 0, 7)
      atlas.stroke()
      atlas.fill()
    }
    if (away) for (const { group } of trams.list) pin(group.position.x, group.position.z, '#ffd34a', 9)
    for (const { door } of interiors.rooms) pin(...door, '#7fc8ff', 8)
    for (const spot of quests.givers()) pin(...spot, '#ffd34a', 12)
    for (const r of friends.remote.values()) pin(r.map[0], r.map[1], '#7fe0c3', 11)
    const aim = quests.target()
    if (aim) pin(...aim, '#ff7a45', 16)
    pin(mine.group.position.x, mine.group.position.z, '#ff4d3a', 9)
    atlas.font = '36px Oswald'
    atlas.textBaseline = 'middle'
    STOPS.forEach(([name, x, z], i) => {
      if (away && i < 9 && i % 8) return
      const [u, v] = away ? on(x, z) : on(x, z).map((k) => THREE.MathUtils.clamp(k, 24, 1400))
      const text = `${(i + 1) % 10}  ${name}`
      const wide = atlas.measureText(text).width + 24
      const left = u + 20 + wide > 1490 ? u - 20 - wide : u + 20
      atlas.fillStyle = '#160b14e6'
      atlas.fillRect(left, v - 28, wide, 56)
      atlas.fillStyle = '#ffe6c8'
      atlas.fillText(text, left + 12, v + 2)
      if (away || within(x, z)) pin(x, z, '#ffe6c8', 7)
    })
    const at = driving ? driving.group.position : p
    const [u, v] = on(...(room ? room.door : [at.x, at.z] as [number, number]))
    atlas.save()
    atlas.translate(u, v)
    atlas.rotate(-yaw)
    atlas.fillStyle = '#ffffff'
    atlas.strokeStyle = '#160b14'
    atlas.beginPath()
    atlas.moveTo(0, 22)
    atlas.lineTo(14, -14)
    atlas.lineTo(0, -7)
    atlas.lineTo(-14, -14)
    atlas.closePath()
    atlas.stroke()
    atlas.fill()
    atlas.restore()
    atlas.fillStyle = '#160b14e6'
    atlas.fillRect(0, 1436, 1500, 64)
    atlas.fillStyle = '#ffe6c8'
    atlas.fillText('Цифра: такси.  Жёлтое: дела.  Голубое: можно войти.  Красное: твоя «девятка».  M: закрыть', 30, 1470)
  }
  if (tick % 2) return
  mini.setTransform(1, 0, 0, 1, 0, 0)
  mini.fillStyle = '#2e262c'
  mini.fillRect(0, 0, 420, 420)
  mini.translate(210, 250)
  mini.rotate(yaw + Math.PI)
  mini.scale(1.5, 1.5)
  const cx = driving ? driving.group.position.x : room ? room.door[0] : p.x
  const cz = driving ? driving.group.position.z : room ? room.door[1] : p.z
  mini.save()
  mini.scale(2, 2)
  mini.translate(-cx, -cz)
  if (cx < MID[0] - HALF + 300) sketch(mini, 2.4)
  mini.restore()
  mini.drawImage(plan, -(cx - MID[0] + HALF) * 2, -(cz - MID[1] + HALF) * 2, 4 * HALF, 4 * HALF)
  const dot = (x: number, z: number, color: string, r: number) => {
    mini.fillStyle = color
    mini.beginPath()
    mini.arc((x - cx) * 2, (z - cz) * 2, r, 0, 7)
    mini.fill()
  }
  for (const [x, z] of quests.givers()) dot(x, z, '#ffd34a', 5)
  const goal = quests.target()
  if (goal) {
    const far = Math.max(1, Math.hypot(goal[0] - cx, goal[1] - cz) / 62)
    dot(cx + (goal[0] - cx) / far, cz + (goal[1] - cz) / far, '#ffb04a', 9)
  }
  dot(mine.group.position.x, mine.group.position.z, '#ff7a45', 5)
  for (const r of friends.remote.values()) dot(r.map[0], r.map[1], '#7fe0c3', 6)
  mini.rotate(-(driving ? yaw : facing) + 0)
  mini.fillStyle = '#ffffff'
  mini.beginPath()
  mini.moveTo(0, 9)
  mini.lineTo(6, -6)
  mini.lineTo(-6, -6)
  mini.fill()
}

const quests = createQuests({ scene, snow, hero: place, ride, sledge, second, car: () => driving, indoors: () => !!room, world, cars, traffic: () => traffic.cars.map((t) => t.car.group.position) })
await upload('Почти готово')
const daytime = createDaytime(scene, renderer, paint, bloom, output, occlusion.uniforms.uAo)
const settings = createSettings(daytime, keys, () => sound, () => {
  quality = 1 - quality
  localStorage.setItem('himmash-quality', String(quality))
  resize()
  return quality
}, quality)
scene.traverse((o) => {
  const { geometry } = o as THREE.Mesh
  if (!(o instanceof THREE.Mesh) || o.name === 'track' || geometry.hasAttribute('skinIndex')) return
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  for (const part of [...Object.values(geometry.attributes), geometry.index, (o as THREE.InstancedMesh).instanceMatrix]) {
    if (part instanceof THREE.BufferAttribute && part.usage === THREE.StaticDrawUsage) part.onUpload(function (this: { array: THREE.TypedArray | null }) { this.array = null })
  }
})
requestAnimationFrame(frame)
interiors.warm()

if (import.meta.env.DEV) Object.assign(window, { game: { RAPIER, world, ground, hero, composer, keys, cars, mine, body, traffic, trolleys, ride, sledge, second, fun, daytime, crowd, friends, renderer, camera, scene, toggleCar, quests, step, trams, botanika, rooms: interiors.rooms, pass, say, get driving() { return driving }, get sound() { return sound }, get playing() { return playing }, set playing(v: boolean) { playing = v; $('#start').classList.toggle('off', v); $('#hud').classList.toggle('on', v) }, view: (y: number, p: number) => { yaw = y; pitch = p; look = 3 } } })
