import * as THREE from 'three'
import { hour, LOOK } from './looks'
import { HALF, height, MID } from './terrain'

const SIZE = 2 * HALF
const FAR = { x: -5760, z: -6900, step: 4, wide: 1300 }
const ROW = SIZE + FAR.wide
export const LAMP_GLSL = `
vec2 lampPlace(vec2 p){
  vec2 near = p - vec2(${MID.map((v) => v.toFixed(1)).join(', ')}) + ${HALF.toFixed(1)};
  vec2 away = (p - vec2(${FAR.x.toFixed(1)}, ${FAR.z.toFixed(1)})) / ${FAR.step.toFixed(1)};
  bool inner = min(near.x, near.y) > 0.0 && max(near.x, near.y) < ${SIZE.toFixed(1)};
  return (inner ? clamp(near, 0.5, ${(SIZE - 0.5).toFixed(1)}) : clamp(away, vec2(0.5), vec2(${(FAR.wide - 0.5).toFixed(1)}, ${(SIZE - 0.5).toFixed(1)})) + vec2(${SIZE.toFixed(1)}, 0.0)) / vec2(${ROW.toFixed(1)}, ${SIZE.toFixed(1)});
}`
export type Lamp = { at: THREE.Vector3; power: number; reach: number; tone: [number, number, number] }
export const lamps: Lamp[] = []
export const lampMaps = { uLampMap: { value: null as THREE.Texture | null }, uLampTone: { value: null as THREE.Texture | null } }
const key = { x: 0, y: 0, z: 0, w: 0 }

THREE.ShaderChunk.lights_pars_begin += `
#if defined(STANDARD) && NUM_LIGHT_PROBE_GRIDS == 0
  uniform sampler2D uLampMap, uLampTone; uniform vec4 uLampKey; uniform vec2 uHour;
  ${LAMP_GLSL}
#endif`
THREE.ShaderChunk.lights_fragment_end += `
#if defined(STANDARD) && NUM_LIGHT_PROBE_GRIDS == 0
  if (uLampKey.w >= 0.0) {
    vec3 lampAt = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition;
    vec2 lampUv = lampPlace(lampAt.xz);
    vec4 lamp = texture2D(uLampMap, lampUv);
    if (lamp.r > 0.001) {
      vec3 lampWay = vec3(lamp.g, 0.0, lamp.b) / lamp.r;
      float rise = lamp.a / lamp.r - lampAt.y;
      lampWay.y = clamp(rise / 7.0, -0.9, 1.0) * (1.15 - length(lampWay.xz) * 0.6);
      float facing = max(dot(inverseTransformDirection(geometryNormal, viewMatrix), normalize(lampWay + 1e-4)) * 0.8 + 0.2, 0.0);
      float high = max(-rise, 0.0) / 4.0;
      float own = 1.0 - 0.75 * uLampKey.w * (1.0 - smoothstep(9.0, 30.0, distance(lampAt.xz, uLampKey.xz)));
      reflectedLight.indirectDiffuse += texture2D(uLampTone, lampUv).rgb * lamp.r * facing * own / (1.0 + high * high) * BRDF_Lambert(material.diffuseColor) * uHour.x;
    }
  }
#endif`

export function lightDistrict(scene: THREE.Scene) {
  const sum = new Float32Array(ROW * SIZE * 4)
  const tone = new Float32Array(ROW * SIZE * 4)
  for (const { at, power, reach, tone: color } of LOOK.lamps ? lamps : []) {
    const rise = Math.max(1.6, at.y - height(at.x, at.z))
    for (const [left, top, step, wide, from] of [[MID[0] - HALF, MID[1] - HALF, 1, SIZE, 0], [FAR.x, FAR.z, FAR.step, FAR.wide, SIZE]]) for (let j = Math.max(0, Math.floor((at.z - top - reach) / step)); j < Math.min(SIZE, (at.z - top + reach) / step); j++) for (let i = Math.max(0, Math.floor((at.x - left - reach) / step)); i < Math.min(wide, (at.x - left + reach) / step); i++) {
      const dx = at.x - left - (i + 0.5) * step
      const dz = at.z - top - (j + 0.5) * step
      const flat = Math.sqrt(dx * dx + dz * dz)
      if (flat > reach) continue
      const long = Math.sqrt(flat * flat + rise * rise)
      const e = (power / (long * long + 30)) * (1 - (flat / reach) ** 2) ** 2
      const k = (j * ROW + i + from) * 4
      sum[k] += e
      sum[k + 1] += (e * dx) / long
      sum[k + 2] += (e * dz) / long
      sum[k + 3] += e * at.y
      tone[k] += color[0] * e
      tone[k + 1] += color[1] * e
      tone[k + 2] += color[2] * e
    }
  }
  for (let k = 0; k < sum.length; k += 4) if (sum[k]) for (let n = 0; n < 3; n++) tone[k + n] /= sum[k]
  const half = new Uint16Array(sum.length)
  for (let i = 0; i < sum.length; i++) if (sum[i]) half[i] = THREE.DataUtils.toHalfFloat(sum[i])
  const bytes = new Uint8Array(tone.length)
  for (let i = 0; i < tone.length; i++) if (tone[i]) bytes[i] = Math.round(tone[i] * 255)
  const [map, hue] = [new THREE.DataTexture(half, ROW, SIZE, THREE.RGBAFormat, THREE.HalfFloatType), new THREE.DataTexture(bytes, ROW, SIZE, THREE.RGBAFormat)]
  for (const t of [map, hue]) {
    t.minFilter = t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    t.onUpdate = () => { t.image.data = null as unknown as Uint8Array<ArrayBuffer>; t.onUpdate = null }
  }
  key.w = LOOK.lamps ? 0 : -1
  lampMaps.uLampMap.value = map
  lampMaps.uLampTone.value = hue
  Object.assign(THREE.ShaderLib.physical.uniforms, { ...lampMaps, uLampKey: { value: key }, uHour: { value: hour } })
  if (!LOOK.lamps) return { light: null, update: () => {} }

  const light = new THREE.SpotLight(0xffb877, 0, 46, 1.2, 0.7, 1.25)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.camera.near = 0.6
  light.shadow.bias = -0.0006
  light.shadow.normalBias = 0.03
  light.shadow.radius = 3
  scene.add(light, light.target)
  const street = lamps.filter((l) => l.reach > 20)
  const halos = new THREE.Points(new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(street.flatMap(({ at }) => [at.x, at.y + 0.2, at.z]), 3))
    .setAttribute('tone', new THREE.Float32BufferAttribute(street.flatMap((l) => l.tone), 3)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uHour: { value: hour } },
    vertexShader: `uniform vec2 uHour; attribute vec3 tone; varying vec3 vTone; varying float vCore;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_Position.z -= 0.0006 * gl_Position.w;
        float size = projectionMatrix[1][1] * 1500.0 / max(-mv.z, 1.0);
        gl_PointSize = clamp(size, 11.0, 420.0);
        vCore = clamp(size / 11.0, 0.35, 1.0);
        vTone = tone * uHour.x * exp(mv.z / 700.0) * smoothstep(3.0, 14.0, -mv.z);
      }`,
    fragmentShader: `varying vec3 vTone; varying float vCore;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float soft = max(1.0 - d, 0.0);
        gl_FragColor = vec4(vTone * (pow(soft, 3.0) * 0.42 + smoothstep(0.17, 0.05, d) * 4.0) * vCore, 1.0);
      }`,
  }))
  halos.frustumCulled = false
  scene.add(halos)
  let chosen = street[0]
  const update = (eye: THREE.Vector3, dt: number) => {
    const best = street.reduce((a, b) => (a.at.distanceToSquared(eye) < b.at.distanceToSquared(eye) ? a : b))
    if (best !== chosen && best.at.distanceTo(eye) < chosen.at.distanceTo(eye) - 2.5) {
      key.w = Math.max(0, key.w - dt * 3)
      if (!key.w) chosen = best
    } else key.w = Math.min(1, key.w + dt * 2.2)
    light.position.copy(chosen.at)
    light.target.position.copy(chosen.at).setY(chosen.at.y - 7)
    light.intensity = 62 * key.w * hour.x
    light.shadow.autoUpdate = hour.x > 0
    if (!light.shadow.map) light.shadow.needsUpdate = true
    key.x = chosen.at.x
    key.z = chosen.at.z
  }
  return { light, update }
}
