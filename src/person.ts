import * as THREE from 'three'
import { CABINS, type CarKind } from './car'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Snow } from './snow'
import { air, LOOK } from './looks'

const base = `${import.meta.env.BASE_URL}people/`
const loader = new GLTFLoader()
const pictures = new THREE.TextureLoader()
const names = ['Male_Adult_10', 'Male_Adult_04', 'Female_Adult_04', 'Male_Adult_07', 'Female_Adult_07', 'Male_Adult_18', 'Female_Adult_14', 'Male_Adult_20']
const [moves, ...avatars] = await Promise.all([
  loader.loadAsync(`${base}moves.glb`),
  ...names.map(async (name) => {
    const { scene } = await loader.loadAsync(`${base}${name}.glb`)
    const parts: Record<string, THREE.SkinnedMesh> = {}
    scene.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return
      const part = (o.material as THREE.Material).name
      const map = pictures.load(`${base}${name}_${part}${name === names[0] && part === 'body' && !LOOK.bare ? '_winter' : ''}.webp`)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 4
      o.material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, alphaTest: part === 'opacity' ? 0.25 : 0, alphaToCoverage: part === 'opacity', side: part === 'opacity' ? THREE.DoubleSide : THREE.FrontSide, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: LOOK.lamps ? 0.11 : 0 })
      o.material.defines!.CLEAN = ''
      o.material.color.setScalar(part === 'head' ? 1.25 : 1.8)
      o.castShadow = o.receiveShadow = true
      parts[part] = o
    })
    return { scene, parts, female: name.startsWith('Female'), hooded: name === 'Male_Adult_18' }
  }),
])
for (const a of moves.animations) a.tracks = a.tracks.filter((t) => !t.name.startsWith('MotionExtraction'))
const clip = (name: string) => moves.animations.find((a) => a.name === name)!

const HATS = [0x20242c, 0x7c1420, 0x34506e, 0x8d8a80, 0x2d4d3a, 0xc9c4ba]
const knit = HATS.map((color) => {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 1 })
  material.defines!.CLEAN = ''
  return material
})
const cap = new THREE.SphereGeometry(11.6, 20, 12, 0, 6.3, 0, 1.5).scale(0.88, 1.12, 1.02)
const brim = new THREE.TorusGeometry(10.4, 1.7, 8, 22).rotateX(Math.PI / 2).scale(0.88, 1.7, 1.02)

const { smoothstep, lerp, clamp } = THREE.MathUtils
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

enum Cloth { quilt, nylon, knit, wool, leather, strands, pile, zip }
enum Dye { main, accent, lining, fur, hat, pompom, gloves, boots, sole, scarf, metal, bag, tape }
const TILE = [[16, 8], [44, 44], [8, 8], [9, 9], [14, 14], [9, 1], [7, 7], [2.4, 1.6]]

const SIDE = 256
const dice = Float32Array.from({ length: 4096 }, (_, i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) })
const noise = (x: number, y: number, px: number, py: number, seed = 0) => {
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [x - ix, y - iy]
  const [ax, bx, ay, by] = [((ix % px) + px) % px, (((ix + 1) % px) + px) % px, ((iy % py) + py) % py, (((iy + 1) % py) + py) % py]
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)]
  const at = (a: number, b: number) => dice[(a * 73 + b * 179 + seed * 541) & 4095]
  return lerp(lerp(at(ax, ay), at(bx, ay), u), lerp(at(ax, by), at(bx, by), u), v)
}
const RELIEF: ((x: number, y: number) => [number, number, number])[] = [
  (x, y) => {
    const seam = Math.min(y, 1 - y)
    const pull = Math.exp(-seam * 5.5)
    const gather = Math.abs(noise(x * 26 + noise(x * 5, y * 4, 5, 4, 3) * 1.6, y * 2, 26, 2, 1) - 0.5) * 2
    const crease = noise(x * 11 + noise(x * 6, y * 6, 6, 6, 4) * 1.8, y * 4, 11, 4, 2)
    const puff = Math.sqrt(Math.sin(Math.PI * y))
    return [puff * 0.55 + gather * pull * 0.5 + crease * 0.17 * (1 - pull) + noise(x * 40, y * 20, 40, 20, 5) * 0.02, 0.78 + 0.22 * Math.min(1, seam * 9) + gather * pull * 0.12, 0.5 + crease * 0.1]
  },
  (x, y) => {
    const bend = noise(x * 3, y * 3, 3, 3, 7) * 1.5
    const fold = noise(x * 3 + bend, y * 9 + bend * 1.4, 3, 9, 8)
    const small = noise(x * 8 + bend * 2, y * 20 + bend, 8, 20, 9)
    return [fold * 1.5 + small * 0.3 + noise(x * 128, y * 128, 128, 128, 10) * 0.012, 0.88 + fold * 0.14, 0.72]
  },
  (x, y) => {
    const rib = Math.abs(Math.sin(Math.PI * x * 10))
    const lean = Math.abs(((x * 10) % 1) - 0.5)
    const stitch = Math.sin(2 * Math.PI * (y * 16 + lean * 1.2))
    return [Math.sqrt(rib) * 0.24 + stitch * 0.045 * rib + noise(x * 60, y * 60, 60, 60, 11) * 0.03, 0.62 + 0.36 * Math.sqrt(rib) + stitch * 0.05, 0.96]
  },
  (x, y) => {
    const felt = noise(x * 40 + noise(x * 9, y * 9, 9, 9, 12) * 4, y * 40, 40, 40, 13)
    const fibre = noise(x * 100 + y * 30, y * 24, 100, 24, 14)
    return [felt * 0.05 + fibre * 0.022 + noise(x * 5, y * 5, 5, 5, 16) * 0.12, 0.82 + (felt - 0.5) * 0.26 + (fibre - 0.5) * 0.24 + 0.12, 0.97]
  },
  (x, y) => {
    const bend = noise(x * 5, y * 5, 5, 5, 17) * 2
    const crease = noise(x * 6 + bend, y * 9 + bend, 6, 9, 18)
    return [crease * 0.16 + noise(x * 60, y * 60, 60, 60, 19) * 0.022, 0.84 + crease * 0.16 + noise(x * 4, y * 4, 4, 4, 20) * 0.1, 0.62 + crease * 0.12]
  },
  (x, y) => {
    const strand = noise(x * 52 + Math.sin(y * 3 + noise(x * 7, 0, 7, 1, 21) * 6) * 1.4, y * 1.5, 52, 2, 22)
    const reach = 0.55 + noise(x * 13, 0, 13, 1, 23) * 0.55
    return [0, 0.5 + y * 0.42 + (strand - 0.5) * 0.5, clamp((strand * 1.25 + 0.42 - (y / reach) ** 1.6) * 0.9, 0, 1)]
  },
  (x, y) => {
    const curl = noise(x * 13 + noise(x * 8, y * 8, 8, 8, 24) * 2.2, y * 13 + noise(x * 8, y * 8, 8, 8, 25) * 2.2, 13, 13, 26)
    const tuft = noise(x * 34, y * 34, 34, 34, 27)
    return [curl * 0.55 + tuft * 0.12, 0.6 + curl * 0.36 + tuft * 0.14, 1]
  },
  (x, y) => {
    const tooth = Math.abs(x - 0.5) < 0.17 ? ((y * 4 + (x > 0.5 ? 0.5 : 0)) % 1 < 0.55 ? 1 : 0) : 0
    return [tooth * 0.12, tooth ? 2.1 : 0.62, tooth ? 0.32 : 0.85]
  },
]
const weave = new Uint8Array(SIDE * SIDE * 4 * RELIEF.length)
if (!LOOK.bare) RELIEF.forEach((relief, layer) => {
  const cells = Array.from({ length: SIDE * SIDE }, (_, i) => relief(((i % SIDE) + 0.5) / SIDE, (Math.floor(i / SIDE) + 0.5) / SIDE))
  const [w, h] = TILE[layer]
  cells.forEach(([, tone, rough], i) => {
    const [x, y] = [i % SIDE, Math.floor(i / SIDE)]
    const slope = V(cells[y * SIDE + ((x + SIDE - 1) % SIDE)][0] - cells[y * SIDE + ((x + 1) % SIDE)][0], cells[((y + SIDE - 1) % SIDE) * SIDE + x][0] - cells[((y + 1) % SIDE) * SIDE + x][0], 2 / SIDE)
    slope.set(slope.x / w, slope.y / h, slope.z).normalize()
    weave.set([slope.x * 127 + 128, slope.y * 127 + 128, clamp(tone * 100, 0, 255), rough * 255], (layer * SIDE * SIDE + i) * 4)
  })
})
const fabric = new THREE.DataArrayTexture(weave, SIDE, SIDE, RELIEF.length)
Object.assign(fabric, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })

const dyed = (colors: number[]) => {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, alphaTest: 0.01, side: THREE.DoubleSide })
  material.defines!.CLEAN = ''
  const dye = { value: colors.map((c) => { const { r, g, b } = new THREE.Color(c); return new THREE.Color(1 - (1 - r) ** 1.5, 1 - (1 - g) ** 1.5, 1 - (1 - b) ** 1.5) }) }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uDye: dye, uFabric: { value: fabric } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cloth; varying vec3 vCloth; varying vec2 vWeave;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = cloth; vWeave = uv;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uDye[${colors.length}]; uniform sampler2DArray uFabric; varying vec3 vCloth; varying vec2 vWeave; vec4 thread; int cloth;`)
      .replace('#include <map_fragment>', `
        cloth = int(vCloth.x + 0.5);
        thread = texture(uFabric, vec3(vWeave, float(cloth)));
        if (cloth == ${Cloth.strands} && thread.a < 0.42) discard;
        float graze = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float fuzz = cloth == ${Cloth.knit} || cloth == ${Cloth.wool} || cloth == ${Cloth.pile} || cloth == ${Cloth.strands} ? 0.7 : 0.12;
        diffuseColor.rgb = uDye[int(vCloth.y + 0.5)] * thread.b * 2.55 * vCloth.z * (1.0 + fuzz * graze * graze * graze);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = cloth == ${Cloth.strands} ? 1.0 : thread.a;`)
      .replace('#include <normal_fragment_maps>', `
        if (cloth != ${Cloth.strands}) {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 s0 = dFdx(vWeave), s1 = dFdy(vWeave);
          vec3 across = cross(q1, normal), along = cross(normal, q0);
          vec3 T = across * s0.x + along * s1.x, B = across * s0.y + along * s1.y;
          float size = max(dot(T, T), dot(B, B));
          vec2 lean = (thread.rg * 255.0 - 128.0) / 127.0;
          normal = normalize(normal * sqrt(max(0.05, 1.0 - dot(lean, lean))) + (T * lean.x + B * lean.y) * (size > 0.0 ? inversesqrt(size) : 0.0) * faceDirection);
        } else normal = normalize(vNormal);`)
  }
  material.customProgramCacheKey = () => 'winter clothes'
  return material
}

type Outfit = {
  hem: number; fit: number; cloth: Cloth; chamber?: number; flare?: number; belt?: boolean; yoke?: number; placket?: boolean; stripes?: boolean; buttons?: boolean; furry?: boolean
  hood?: 'up' | 'down'; ruff?: boolean; hat?: 'knit' | 'pompom' | 'ushanka' | 'beret'; scarf?: boolean; bag?: 'pack' | 'carry' | 'tote'; mitts?: Cloth; tone: number; dyes: number[][]
}
const OUTFITS: Outfit[] = [
  { hem: 82, fit: 3, cloth: Cloth.quilt, chamber: 8.6, hood: 'down', hat: 'knit', mitts: Cloth.leather, tone: 1.8, dyes: [
    [0x660f19, 0x660f19, 0x16171b, 0, 0x1a1d23, 0, 0x1b1b1f, 0x7a5230, 0x1d1b1a, 0, 0xb9bcc2, 0, 0],
    [0x2b3038, 0x2b3038, 0x16171b, 0, 0x8a2a26, 0, 0x1b1b1f, 0x3a2f28, 0x1d1b1a, 0, 0xb9bcc2, 0, 0],
    [0x1f3a5c, 0x1f3a5c, 0x16171b, 0, 0x9a978c, 0, 0x1b1b1f, 0x5a3d26, 0x1d1b1a, 0, 0xb9bcc2, 0, 0]] },
  { hem: 70, fit: 3.2, cloth: Cloth.nylon, flare: 1.5, placket: true, hood: 'down', ruff: true, hat: 'knit', bag: 'pack', mitts: Cloth.knit, tone: 1.6, dyes: [
    [0x5a5f3e, 0x4d5236, 0x2a2119, 0xb39a78, 0xc08a2c, 0, 0x2a2c30, 0x2b2725, 0x151515, 0, 0x8f8a7c, 0x22272f, 0],
    [0x2c3a4e, 0x263244, 0x1a1c22, 0x8d8578, 0x8b2a26, 0, 0x2a2c30, 0x3a2c22, 0x151515, 0, 0x8f8a7c, 0x5a4a34, 0]] },
  { hem: 56, fit: 2.6, cloth: Cloth.quilt, chamber: 9.4, flare: 1.5, belt: true, hood: 'up', ruff: true, bag: 'tote', mitts: Cloth.leather, tone: 1.5, dyes: [
    [0xb9a791, 0x9b876f, 0x4a4038, 0xd9c7ad, 0, 0, 0x5b3a28, 0, 0, 0, 0xc8a45c, 0x5b3322, 0],
    [0x7a86a8, 0x66708f, 0x2d3140, 0xe2ddd6, 0, 0, 0x2a2c33, 0, 0, 0, 0xc6c8cc, 0x1f1f24, 0]] },
  { hem: 62, fit: 2.4, cloth: Cloth.wool, flare: 1, buttons: true, hat: 'knit', scarf: true, mitts: Cloth.leather, tone: 1.7, dyes: [
    [0x2c3038, 0x2c3038, 0x15161a, 0, 0x5d6067, 0, 0x2a1d15, 0x4a2f1e, 0x1a1614, 0x9b2f2c, 0x17171a, 0, 0],
    [0x5a4c3f, 0x5a4c3f, 0x1d1915, 0, 0x23262d, 0, 0x1a1a1c, 0x231d1a, 0x141212, 0x3c5a72, 0x1c1815, 0, 0]] },
  { hem: 86, fit: 2.8, cloth: Cloth.quilt, chamber: 6.6, yoke: 128, hat: 'pompom', scarf: true, bag: 'pack', mitts: Cloth.knit, tone: 1.8, dyes: [
    [0xd8d9d6, 0x2f8f88, 0x2a4a4c, 0xeceae4, 0xe3dfd6, 0xf0eee8, 0x2f8f88, 0, 0, 0x2f8f88, 0xd0d4d8, 0xb04a5a, 0],
    [0xc9567a, 0x4a2f52, 0x2e2034, 0xeceae4, 0x4a2f52, 0xe9d9e0, 0x4a2f52, 0, 0, 0xd9cfd6, 0xd0d4d8, 0x3b3f4a, 0]] },
  { hem: 80, fit: 3.4, cloth: Cloth.nylon, yoke: 126, stripes: true, mitts: Cloth.leather, tone: 1.6, dyes: [
    [0xc8541a, 0x23324a, 0x16181d, 0, 0, 0, 0x8a6a3a, 0x2c2826, 0x141414, 0, 0x9a9da2, 0, 0xd9dcda],
    [0x2b4568, 0x1b2433, 0x16181d, 0, 0, 0, 0x4a4a48, 0x2c2826, 0x141414, 0, 0x9a9da2, 0, 0xd9dcda]] },
  { hem: 60, fit: 2, cloth: Cloth.wool, flare: 2.5, belt: true, buttons: true, hat: 'beret', scarf: true, bag: 'tote', mitts: Cloth.leather, tone: 1.6, dyes: [
    [0xa87a4c, 0xa87a4c, 0x2e2118, 0, 0x7a1f2c, 0, 0x4a1d20, 0, 0, 0xcfc4b0, 0x3a2a1c, 0x4a1d20, 0],
    [0x86383f, 0x86383f, 0x241416, 0, 0xcdc6ba, 0, 0x1d1c1f, 0, 0, 0x8a8c92, 0x231a1a, 0x1d1c1f, 0]] },
  { hem: 72, fit: 3.2, cloth: Cloth.leather, flare: 1.2, furry: true, hat: 'ushanka', bag: 'carry', mitts: Cloth.leather, tone: 1.6, dyes: [
    [0x6d4326, 0x6d4326, 0xc9b48e, 0xd2bf9b, 0x3a2a1e, 0x4c3626, 0x2b2019, 0x2b2623, 0x171514, 0, 0x2a1c12, 0xd6dce4, 0],
    [0x3b3230, 0x3b3230, 0x9c9184, 0xa89c8c, 0x24262b, 0x6a6764, 0x201c1a, 0x2b2623, 0x171514, 0, 0x191514, 0x3f7a52, 0]] },
  { hem: 80, fit: 2.8, cloth: Cloth.nylon, yoke: 124, hood: 'down', hat: 'pompom', scarf: true, mitts: Cloth.knit, tone: 1.8, dyes: [
    [0x1f3f6e, 0xd8d6cf, 0x181b22, 0xeae6da, 0xd8d6cf, 0x1f3f6e, 0x1f2229, 0x3a3432, 0x181818, 0x23262e, 0xc4c8ce, 0, 0],
    [0x2a6a4a, 0x1d2126, 0x181b22, 0xeae6da, 0x1d2126, 0xe0a030, 0x1f2229, 0x3a3432, 0x181818, 0xb8892c, 0xc4c8ce, 0, 0]] },
  { hem: 81, fit: 3.2, cloth: Cloth.quilt, chamber: 11, yoke: 126, hood: 'down', hat: 'knit', mitts: Cloth.knit, tone: 1.6, dyes: [
    [0xb07a1e, 0x23262c, 0x1a1b1f, 0, 0x23262c, 0, 0x2a2c30, 0x5a3d26, 0x1a1816, 0, 0x9da0a5, 0, 0],
    [0x3e4a44, 0x3e4a44, 0x1a1b1f, 0, 0xa8a49a, 0, 0x2a2c30, 0x2c2826, 0x1a1816, 0, 0x9da0a5, 0, 0]] },
  { hem: 86, fit: 2.8, cloth: Cloth.quilt, chamber: 8, hood: 'down', ruff: true, hat: 'knit', mitts: Cloth.knit, tone: 1.7, dyes: [
    [0xd6d2ca, 0xd6d2ca, 0x6d665c, 0xc4a98a, 0xb58d94, 0, 0xb58d94, 0, 0, 0, 0xd0b070, 0, 0],
    [0x23262c, 0x23262c, 0x3a1c20, 0x9a9088, 0x9b2b38, 0, 0x9b2b38, 0, 0, 0, 0xc0c4c8, 0, 0]] },
  { hem: 74, fit: 3.2, cloth: Cloth.nylon, flare: 1.4, placket: true, hood: 'up', ruff: true, mitts: Cloth.leather, tone: 1.6, dyes: [
    [0x1f2a40, 0x1a2336, 0x7a3018, 0x6f6558, 0, 0, 0x1c1c1f, 0x4a3524, 0x161413, 0, 0x8a8e95, 0, 0],
    [0x6a6255, 0x5c5549, 0x2a2722, 0xa89a86, 0, 0, 0x1c1c1f, 0x2b2725, 0x161413, 0, 0x8a8e95, 0, 0]] },
  { hem: 58, fit: 2.6, cloth: Cloth.quilt, chamber: 7.6, flare: 1.6, belt: true, hood: 'down', ruff: true, hat: 'knit', mitts: Cloth.leather, tone: 1.6, dyes: [
    [0x274a3c, 0x1d392e, 0x182019, 0xb8a68e, 0xcfc8ba, 0, 0x2a211c, 0, 0, 0, 0xc6a35a, 0, 0],
    [0x6b2434, 0x561c29, 0x24161a, 0x5c5048, 0x4a4650, 0, 0x231c1c, 0, 0, 0, 0xc6a35a, 0, 0]] },
  { hem: 64, fit: 3, cloth: Cloth.quilt, chamber: 9, mitts: Cloth.knit, bag: 'carry', tone: 1.6, dyes: [
    [0x23262d, 0x23262d, 0x14151a, 0, 0, 0, 0x2a2c30, 0x2c2826, 0x141414, 0, 0x8e9299, 0xc9b23a, 0],
    [0x4d5a63, 0x4d5a63, 0x14151a, 0, 0, 0, 0x2a2c30, 0x2c2826, 0x141414, 0, 0x8e9299, 0xb84a3a, 0]] },
  { hem: 74, fit: 2.6, cloth: Cloth.leather, flare: 2, belt: true, furry: true, hat: 'pompom', mitts: Cloth.leather, tone: 1.7, dyes: [
    [0xa8835e, 0x8f6d4b, 0xd9ccb4, 0xe0d5c0, 0xd8d0c2, 0xb9a287, 0x6b4a32, 0, 0, 0, 0x6b4a32, 0, 0],
    [0x5e6a78, 0x4d5865, 0xd4d2cd, 0xdedbd4, 0x4d5865, 0xc6c4c0, 0x2c3038, 0, 0, 0, 0x3a4048, 0, 0]] },
  { hem: 79, fit: 3.2, cloth: Cloth.nylon, stripes: true, hood: 'down', hat: 'knit', mitts: Cloth.leather, tone: 1.5, dyes: [
    [0x26416b, 0x26416b, 0x171a20, 0, 0x23252b, 0, 0x7a5a30, 0x2b2623, 0x141414, 0, 0x9a9da2, 0, 0xd9dcda],
    [0x52571f, 0x52571f, 0x171a20, 0, 0x2f3a2c, 0, 0x4a4a48, 0x2b2623, 0x141414, 0, 0x9a9da2, 0, 0xd9dcda]] },
]

const SHAPES = [
  { rows: [[44, 19, -12, 12], [70, 19, -13, 12], [86, 18.6, -14, 11.8], [98, 18.4, -14.5, 12.8], [110, 18.1, -13.8, 13], [122, 18.6, -13, 13.8], [132, 20, -13, 14], [139, 20.8, -12, 13.8], [144, 20.2, -10.2, 13.2], [148, 16.4, -8.8, 11.8], [151, 11.4, -8.6, 9.8], [154, 9, -8.6, 8.8], [165, 8.6, -8.6, 8.6]],
    neck: 151, collar: 5.5, tilt: 0.16, waist: 104, crown: V(0, -0.8, 167.6), rx: 10.3, ry: 12.5, top: 17.5, hood: V(0, 0.5, 169.5) },
  { rows: [[44, 17, -8.5, 10.5], [70, 18, -9.5, 12], [80, 18, -10, 13], [92, 18.6, -12, 15.8], [98, 17.2, -12, 15], [104, 15.6, -11.2, 13], [112, 14.4, -10.8, 12.4], [118, 14.3, -11.5, 13.2], [126, 15.6, -12.8, 15], [133, 17, -10.8, 15.5], [138, 17.4, -7.5, 15], [142, 14.6, -4.4, 14.2], [145, 10.4, -2.2, 13.4], [148, 8, -1.4, 12.8], [160, 7.8, -1.4, 12.8]],
    neck: 144.5, collar: 5, tilt: 0.14, waist: 105, crown: V(0, 4, 160.4), rx: 9.4, ry: 10.9, top: 17, hood: V(0, 5, 162.5) },
]

function sew(avatar: (typeof avatars)[number], o: Outfit) {
  const shape = SHAPES[+avatar.female]
  const { body, head, opacity } = avatar.parts
  const bones = body.skeleton.bones.map((b) => b.name.replace('Bip01_', ''))
  const joint = (name: string) => new THREE.Vector3().setFromMatrixPosition(body.skeleton.boneInverses[bones.indexOf(name)].clone().invert())
  const place = body.geometry.getAttribute('position')
  const facing = body.geometry.getAttribute('normal')
  const chart = body.geometry.getAttribute('uv')
  const [ties, pulls] = [body.geometry.getAttribute('skinIndex'), body.geometry.getAttribute('skinWeight')]
  const share = Array.from({ length: place.count }, (_, i) => {
    const out: Record<string, number> = {}
    for (let k = 0; k < 4; k++) out[bones[ties.getComponent(i, k)]] = (out[bones[ties.getComponent(i, k)]] ?? 0) + pulls.getComponent(i, k)
    return out
  })
  const sum = (i: number, kind: RegExp) => Object.entries(share[i]).reduce((s, [bone, w]) => s + (kind.test(bone) ? w : 0), 0)
  const hand = share.map((_, i) => sum(i, /Hand|Finger/))
  const arm = share.map((_, i) => sum(i, /UpperArm|Forearm|Hand|Finger/))
  const skull = share.map((_, i) => sum(i, /Head|Neck|Jaw|Eye|Lip|Mouth|Cheek|Nose/))
  const anchors = share.map((s, i) => ({ s, i, p: new THREE.Vector3().fromBufferAttribute(place, i) })).filter(({ i, p }) => i % 2 === 0 && hand[i] < 0.4 && skull[i] < 0.3 && p.z > 60)

  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const cloth: number[] = []
  const skinIndex: number[] = []
  const skinWeight: number[] = []
  const index: number[] = []

  type Pull = Record<string, number>
  const nearest = (p: THREE.Vector3): Pull => {
    const out: Pull = {}
    for (const a of anchors) {
      const d = p.distanceToSquared(a.p)
      if (d > 260) continue
      const w = 1 / (d + 6) ** 3
      for (const bone in a.s) out[bone] = (out[bone] ?? 0) + a.s[bone] * w
    }
    const all = Object.values(out).reduce((x, y) => x + y, 0)
    for (const bone in out) out[bone] /= all
    return out
  }
  const blend = (a: Pull, b: Pull, t: number) => {
    const out: Pull = {}
    for (const bone in a) out[bone] = a[bone] * (1 - t)
    for (const bone in b) out[bone] = (out[bone] ?? 0) + b[bone] * t
    return out
  }
  const hang = (p: THREE.Vector3): Pull => {
    if (p.z > shape.neck) return blend(nearest(p), { Neck: 0.6, Spine2: 0.4 }, smoothstep(p.z, shape.neck - 2, shape.neck + 6))
    if (p.z > 94) return nearest(p)
    const left = smoothstep(p.x, -8, 8)
    return blend(nearest(V(p.x, p.y, Math.max(p.z, 88))), { L_Thigh: left, R_Thigh: 1 - left }, smoothstep(94 - p.z, 0, 20) * 0.96)
  }
  const drape = (z: number) => {
    const r = shape.rows
    let k = 0
    while (k < r.length - 2 && z > r[k + 1][0]) k++
    const t = clamp((z - r[k][0]) / (r[k + 1][0] - r[k][0]), 0, 1)
    const pick = (c: number) => {
      const [a, b, d, e] = [r[Math.max(0, k - 1)][c], r[k][c], r[k + 1][c], r[Math.min(r.length - 1, k + 2)][c]]
      return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a)))
    }
    return [pick(1), pick(2), pick(3)]
  }
  type Skin = { points: THREE.Vector3[][]; normals: THREE.Vector3[][]; keys: number[]; wrap: boolean }
  const slopes = (points: THREE.Vector3[][], wrap: boolean) => points.map((row, i) => row.map((_, j) => {
    const n = row.length - 1
    const a = row[j === 0 ? (wrap ? n - 1 : 0) : j - 1]
    const b = row[j === n ? (wrap ? 1 : n) : j + 1]
    const c = points[Math.max(0, i - 1)][j]
    const d = points[Math.min(points.length - 1, i + 1)][j]
    return b.clone().sub(a).cross(d.clone().sub(c)).normalize()
  }))
  const lay = (points: THREE.Vector3[][], normals: THREE.Vector3[][], kind: Cloth, slot: Dye | ((i: number, j: number) => Dye), chartAt: (i: number, j: number) => [number, number], tie: (p: THREE.Vector3, i: number, j: number) => Pull, tone: (i: number, j: number) => number = () => 1, flip = false) => {
    const start = position.length / 3
    const n = points[0].length
    points.forEach((row, i) => row.forEach((p, j) => {
      position.push(p.x, p.y, p.z)
      normal.push(...normals[i][j].clone().multiplyScalar(flip ? -1 : 1).toArray())
      uv.push(...chartAt(i, j))
      cloth.push(kind, typeof slot === 'number' ? slot : slot(i, j), tone(i, j))
      const top = Object.entries(tie(p, i, j)).sort((a, b) => b[1] - a[1]).slice(0, 4)
      const all = top.reduce((s, [, w]) => s + w, 0)
      for (let k = 0; k < 4; k++) {
        skinIndex.push(top[k] ? bones.indexOf(top[k][0]) : 0)
        skinWeight.push(top[k] ? top[k][1] / all : 0)
      }
      if (i === points.length - 1 || j === n - 1) return
      const a = start + i * n + j
      index.push(...(flip ? [a, a + n, a + 1, a + 1, a + n, a + n + 1] : [a, a + 1, a + n, a + 1, a + n + 1, a + n]))
    }))
  }
  const tube = (rows: number, cols: number, at: (t: number, a: number) => THREE.Vector3, kind: Cloth, slot: Dye, tie: (p: THREE.Vector3, i: number, j: number) => Pull, tiles: [number, number], tone?: (i: number, j: number) => number, wrap = true, flip = false) => {
    const points = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i / rows, wrap && j === cols ? 0 : j / cols)))
    lay(points, slopes(points, wrap), kind, slot, (i, j) => [(j / cols) * tiles[0], (i / rows) * tiles[1]], tie, tone, flip)
    return points
  }
  const touch = (skin: Skin, turn: number, key: number) => {
    let r = 0
    while (r < skin.keys.length - 2 && key > skin.keys[r + 1]) r++
    const f = clamp((key - skin.keys[r]) / (skin.keys[r + 1] - skin.keys[r]), 0, 1)
    const u = (((turn % 1) + 1) % 1) * (skin.points[0].length - 1)
    const c = Math.floor(u)
    const [spot, up] = [skin.points, skin.normals].map((g) => g[r][c].clone().lerp(g[r][c + 1], u - c).lerp(g[r + 1][c].clone().lerp(g[r + 1][c + 1], u - c), f))
    return [spot, up.normalize()]
  }
  const strip = (skin: Skin, path: number[][], steps: number, wide: number, lift: number, kind: Cloth, slot: Dye, tie: (p: THREE.Vector3) => Pull, calm = 2) => {
    const spots = Array.from({ length: steps + 1 }, (_, i) => {
      const t = (i / steps) * (path.length - 1)
      const [k, f] = [Math.min(path.length - 2, Math.floor(t)), t - Math.min(path.length - 2, Math.floor(t))]
      return touch(skin, lerp(path[k][0], path[k + 1][0], f), lerp(path[k][1], path[k + 1][1], f))
    })
    let line = spots.map(([p]) => p)
    for (let n = 0; n < calm; n++) line = line.map((p, i) => (i && i < steps ? p.clone().multiplyScalar(2).add(line[i - 1]).add(line[i + 1]).divideScalar(4) : p))
    line = line.map((p, i) => p.clone().addScaledVector(spots[i][1], Math.max(0, spots[i][0].clone().sub(p).dot(spots[i][1]))))
    const points = line.map((p, i) => {
      const run = line[Math.min(steps, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize()
      const over = run.clone().cross(spots[i][1]).normalize()
      return [[-0.5, -0.5], [-0.46, 0.75], [0, 1], [0.46, 0.75], [0.5, -0.5]].map(([x, y]) => p.clone().addScaledVector(over, x * wide).addScaledVector(spots[i][1], y > 0 ? y * lift : y))
    })
    let far = 0
    const along = line.map((p, i) => (far += i ? p.distanceTo(line[i - 1]) : 0) / TILE[kind][1])
    lay(points, slopes(points, false), kind, slot, (i, j) => [kind === Cloth.zip ? [0, 0.04, 0.5, 0.96, 1][j] : (j / 4) * (wide / TILE[kind][0]), along[i]], (_, i) => tie(spots[i][0]), (_, j) => (j === 0 || j === 4 ? 0.45 : 1))
  }
  const patch = (skin: Skin, [a0, a1]: number[], [k0, k1]: number[], cols: number, lift: number, kind: Cloth, slot: Dye, tie: (p: THREE.Vector3) => Pull, steps = 0) => {
    const inner = steps ? Array.from({ length: steps + 1 }, (_, i) => lerp(k0, k1, i / steps)) : [k0, ...skin.keys.filter((k) => k > k0 + 0.6 && k < k1 - 0.6), k1]
    const keys = [k0, ...inner, k1]
    const turns = [a0, ...Array.from({ length: cols + 1 }, (_, j) => lerp(a0, a1, j / cols)), a1]
    const feet: THREE.Vector3[][] = []
    const points = keys.map((key, i) => {
      feet.push([])
      return turns.map((turn, j) => {
        const edge = i === 0 || j === 0 || i === keys.length - 1 || j === turns.length - 1
        const [spot, up] = touch(skin, turn, key)
        feet[i].push(spot)
        return spot.clone().addScaledVector(up, edge ? -0.25 : lift)
      })
    })
    const wide = points[1].reduce((s, p, j, row) => s + (j ? p.distanceTo(row[j - 1]) : 0), 0) / TILE[kind][0]
    const tall = Math.abs(k1 - k0) / TILE[kind][1]
    lay(points, slopes(points, false), kind, slot, (i, j) => [kind === Cloth.zip ? j / (turns.length - 1) : (j / (turns.length - 1)) * wide, ((keys[i] - k0) / (k1 - k0)) * tall], (_, i, j) => tie(feet[i][j]), (i, j) => (i === 0 || j === 0 || i === keys.length - 1 || j === turns.length - 1 ? 0.45 : 1))
  }
  const ruff = (path: THREE.Vector3[], out: THREE.Vector3[], ahead: THREE.Vector3[], reach: number, fan: number[], slot: Dye, tie: (p: THREE.Vector3) => Pull) => {
    let run = 0
    const loop = path[0].distanceTo(path.at(-1)!) < 0.1 || path.length < 8
    const along = path.map((p, i) => (run += i ? p.distanceTo(path[i - 1]) : 0) / TILE[Cloth.strands][0])
    fan.forEach((angle, k) => {
      const lean = path.map((_, i) => out[i].clone().multiplyScalar(Math.cos(angle)).addScaledVector(ahead[i], Math.sin(angle)))
      const far = path.map((_, i) => reach * (0.86 + 0.3 * noise(i * 0.7 + k * 3.1, k, 64, 64, 30)) * (loop ? 1 : 0.35 + 0.65 * (1 - Math.abs((i / (path.length - 1)) * 2 - 1) ** 7)))
      const points = [0, 0.5, 1].map((t) => path.map((p, i) => p.clone().addScaledVector(lean[i], t * far[i]).add(V(0, 0, -t * t * reach * 0.14))))
      lay(points, points.map(() => lean.map((d, i) => d.clone().addScaledVector(out[i], 0.4).normalize())), Cloth.strands, slot, (i, j) => [along[j] + k * 0.37, 0.02 + i * 0.48], tie, (i) => 0.62 + i * 0.26)
    })
  }

  const COLS = 36
  const { neck, collar } = shape
  const step = o.chamber ?? 6
  const count = Math.round((neck - o.hem) / step)
  const pitch = (neck - o.hem) / count
  const keys = Array.from({ length: count }, (_, c) => (o.chamber ? [0, 0.22, 0.78] : [0, 0.5]).map((f) => o.hem + (c + f) * pitch)).flat()
  keys.push(neck, neck + collar * 0.3, neck + collar * 0.75, neck + collar)
  const jacket: Skin = { points: [], normals: [], keys, wrap: true }
  const frame = keys.map((z) => Array.from({ length: COLS + 1 }, (_, j) => {
    const a = ((j % COLS) / COLS) * Math.PI * 2
    const [w, f, b] = drape(z)
    const skirt = Math.max(0, 92 - z) / 30
    const cinch = o.belt ? Math.exp(-(((z - shape.waist) / 6) ** 2)) * 1.3 : 0
    const grow = o.fit * (z > neck ? 0.62 : 1) + skirt * (o.flare ?? 0) - cinch
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** (z > neck - 6 ? 1 : 0.88)
    const y = (f + b) / 2 - round(Math.cos(a)) * ((b - f) / 2 + grow)
    return V(round(Math.sin(a)) * (w + grow), y, z + smoothstep(z, neck - 8, neck + 3) * (y - (f + b) / 2) * shape.tilt)
  }))
  jacket.normals = slopes(frame, true)
  jacket.points = frame.map((row, i) => row.map((p, j) => {
    const f = (((keys[i] - o.hem) / pitch) % 1 + 1) % 1
    const puffed = o.chamber && keys[i] < neck - 0.01 ? Math.sqrt(Math.sin(Math.PI * f)) * Math.min(1.7, o.chamber * 0.19) : o.chamber ? 0.9 : 0
    const tuck = j % COLS === 0 ? 0.3 : (j + 1) % COLS < 3 ? 0.85 : 1
    const lump = (noise((j % COLS) * 0.55, i * 0.37, 20, 64, 31) - 0.5) * (o.chamber ? 0.8 : 1.1) * smoothstep(neck - keys[i], 0, 14)
    return p.clone().addScaledVector(jacket.normals[i][j], puffed * tuck + lump)
  }))
  jacket.normals = slopes(jacket.points, true)
  const around = Math.round(118 / TILE[o.cloth][0])
  const tall = o.chamber ? pitch : TILE[o.cloth][1]
  const yoke = o.yoke ? keys.findIndex((k, i) => k >= o.yoke! && i % (o.chamber ? 3 : 1) === 0) : keys.length - 1
  for (const [a, b, slot] of [[0, yoke, Dye.main], [yoke, keys.length - 1, Dye.accent]]) if (b > a) {
    lay(jacket.points.slice(a, b + 1), jacket.normals.slice(a, b + 1), o.cloth, slot, (i, j) => [(j / COLS) * around, (keys[a + i] - o.hem) / tall], hang, (i, j) => {
      const key = keys[a + i]
      const side = Math.abs(Math.sin((j / COLS) * Math.PI * 2)) ** 3
      return (1 - 0.35 * side * smoothstep(key, 104, 122) * smoothstep(140 - key, 0, 8)) * (o.chamber && Math.abs(((key - o.hem) / pitch + 0.5) % 1 - 0.5) < 0.02 ? 0.72 : 1)
    })
  }
  const inside = (rows: THREE.Vector3[], deltas: [number, number][], slot: Dye, kind: Cloth) => {
    const middle = rows.reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(rows.length)
    const points = deltas.map(([inward, z]) => rows.map((p) => p.clone().add(V(middle.x - p.x, middle.y - p.y, 0).normalize().multiplyScalar(inward)).add(V(0, 0, z))))
    lay(points, slopes(points, true), kind, slot, (i, j) => [(j / COLS) * Math.round(60 / TILE[kind][0]), i * 0.4], hang, (i) => [0.22, 0.6, 0.9][deltas[0][0] ? i : 2 - i])
  }
  inside(jacket.points.at(-1)!, [[0, 0], [1.7, 0.2], [2.1, -5]], o.furry ? Dye.fur : Dye.lining, o.furry ? Cloth.pile : Cloth.nylon)
  inside(jacket.points[0], [[0, 0], [1.4, 0.3], [2, 9]].reverse() as [number, number][], Dye.lining, Cloth.nylon)

  if (o.furry) {
    strip(jacket, [[0, o.hem], [0, neck + collar * 0.5]], 16, 8, 1.2, Cloth.pile, Dye.fur, hang)
    patch(jacket, [0, 0.9999], [o.hem - 0.1, o.hem + 6], COLS, 0.9, Cloth.pile, Dye.fur, hang, 3)
    const wide = shape.rows.find((r) => r[0] >= neck)!
    tube(8, 26, (t, a) => {
      const s = lerp(-3.02, 3.02, a)
      const full = Math.max(0.12, 1 - Math.abs(a * 2 - 1) ** 9) ** 0.5
      const back = (Math.cos(s) + 1) / 2
      const q = t * Math.PI * 1.25 - 0.25
      const r = 3 + (Math.sin(q) * lerp(3.4, 6.2, back) + (noise(a * 20, t * 6, 64, 64, 33) - 0.5) * 0.7) * full
      return V(Math.sin(s) * (wide[1] + r), (wide[2] + wide[3]) / 2 + Math.cos(s) * ((wide[3] - wide[2]) / 2 + r), neck + 1.6 + Math.cos(q) * 4.6 * full + back * 1.4 - Math.cos(s) * -1.2)
    }, Cloth.pile, Dye.fur, (p) => blend(nearest(p), { Neck: 0.4, Spine2: 0.6 }, 0.6), [8, 2.4], (i) => [0.5, 0.75, 1, 1, 1, 1, 0.9, 0.7, 0.45][i], false)
  }
  if (o.placket) {
    strip(jacket, [[0.002, o.hem + 0.5], [0.002, neck + collar * 0.85]], 16, 6.4, 0.9, o.cloth, Dye.accent, hang)
    for (const side of [1, -1]) {
      for (const [z, w, h] of [[98, 0.1, 15], [125, 0.085, 11]]) {
        patch(jacket, [side * 0.155 - w / 2, side * 0.155 + w / 2], [z - h, z], 4, 1.1, o.cloth, Dye.main, hang, 4)
        patch(jacket, [side * 0.155 - w / 2 - 0.004, side * 0.155 + w / 2 + 0.004], [z - 3.8, z + 1], 4, 1.8, o.cloth, Dye.accent, hang, 2)
      }
    }
    for (let z = o.hem + 8; z < neck; z += 14) patch(jacket, [-0.0055, 0.0055], [z, z + 1.3], 1, 1.3, Cloth.leather, Dye.metal, hang, 1)
  } else if (o.buttons) {
    patch(jacket, [0.024, 0.028], [o.hem, neck - 14], 1, 0.35, o.cloth, Dye.main, hang)
    for (const side of [1, -1]) {
      patch(jacket, [side * 0.17 - 0.06, side * 0.17 + 0.06], [93, 97.5], 4, 0.7, o.cloth, Dye.main, hang, 2)
      for (let z = o.hem + 22; z < neck - 18; z += 14) patch(jacket, [side * 0.045 - 0.008, side * 0.045 + 0.008], [z, z + 2], 2, 0.6, Cloth.leather, Dye.metal, hang, 2)
      const lapel = Array.from({ length: 9 }, (_, i) => i / 8)
      const points = lapel.map((t) => [0, 0.35, 0.7, 1].map((u) => {
        const turn = side * lerp(lerp(0.012, 0.075, t), lerp(0.03, 0.2 - Math.abs(t - 0.62) * 0.12, Math.min(1, t * 1.7)), u)
        const [spot, up] = touch(jacket, turn, lerp(neck - 24, neck + collar * 0.5, t))
        return spot.addScaledVector(up, u === 1 ? 0.1 : 1.1)
      }))
      lay(points, slopes(points, false), o.cloth, Dye.main, (i, j) => [j * 0.4, i * 0.35], hang, (_, j) => (j === 3 ? 0.5 : 1), side < 0)
    }
  } else if (!o.furry) {
    strip(jacket, [[0, o.hem + 0.4], [0, neck + collar * 0.98]], 30, 2.3, 0.6, Cloth.zip, Dye.lining, hang, 3)
    for (const side of [1, -1]) strip(jacket, [[side * 0.165, 94], [side * 0.145, 109]], 8, 1.7, 0.5, Cloth.zip, Dye.lining, hang, 3)
    patch(jacket, [-0.004, 0.004], [neck - 1, neck + 2.4], 1, 1, Cloth.leather, Dye.metal, hang, 1)
    if (!o.stripes) patch(jacket, [0.1, 0.135], [128, 130.6], 2, 0.55, Cloth.wool, Dye.metal, hang, 1)
  }
  if (o.stripes) for (const z of [97, 112]) {
    patch(jacket, [0, 0.9999], [z, z + 5], COLS, 0.5, Cloth.leather, Dye.tape, hang, 1)
  }
  if (o.stripes) for (const side of [1, -1]) strip(jacket, [[0.13, 117], [0.135, 128], [0.15, 139], [0.19, neck - 4], [0.25, neck - 0.8], [0.32, neck - 3], [0.36, 139], [0.37, 128], [0.37, 117]].map(([a, z]) => [a * side, z]), 24, 5, 0.6, Cloth.leather, Dye.tape, hang)
  if (o.belt) {
    patch(jacket, [0, 0.9999], [shape.waist - 2.2, shape.waist + 2.2], COLS, 0.5, o.cloth === Cloth.quilt ? Cloth.nylon : o.cloth, Dye.accent, hang, 2)
    patch(jacket, [-0.026, 0.026], [shape.waist - 2.8, shape.waist + 2.8], 3, 1.2, Cloth.leather, Dye.metal, hang, 2)
    patch(jacket, [0.03, 0.058], [shape.waist - 19, shape.waist + 1], 2, 1, o.cloth === Cloth.quilt ? Cloth.nylon : o.cloth, Dye.accent, hang)
  }

  for (const side of ['L', 'R']) {
    const [shoulder, elbow, wrist, finger] = ['UpperArm', 'Forearm', 'Hand', 'Finger2'].map((b) => joint(`${side}_${b}`))
    const first = elbow.clone().sub(shoulder)
    const second = wrist.clone().sub(elbow)
    const [long, short] = [first.length(), second.length()]
    first.normalize()
    second.normalize()
    const [from, to] = [-9, long + short - 1.5]
    const rings = Math.round((to - 2) / (o.chamber ? o.chamber * 0.92 : 6))
    const hop = (to - 2) / rings
    const spots = [from, -5, -1.5, ...Array.from({ length: rings }, (_, c) => (o.chamber ? [0, 0.25, 0.75] : [0, 0.5]).map((f) => 2 + (c + f) * hop)).flat(), to]
    const RING = 16
    const slim = avatar.female ? 0.87 : 1
    const fat = o.fit - 3
    const middle = spots.map((s) => {
      const q = smoothstep(s, long - 8, long + 8)
      return shoulder.clone().add(V(0, 0, -1.6 * smoothstep(14 - s, 0, 14))).addScaledVector(first, Math.min(s, long)).lerp(elbow.clone().addScaledVector(second, Math.max(0, s - long)), q)
    })
    const sleeve: Skin = { points: [], normals: [], keys: spots, wrap: true }
    sleeve.points = spots.map((s, i) => {
      const q = smoothstep(s, long - 8, long + 8)
      const d = first.clone().lerp(second, q).normalize()
      const A = V(0, 0, 1).addScaledVector(d, -d.z).normalize()
      const B = d.clone().cross(A)
      const k = clamp(s / (long + short), 0, 1)
      const f = (((s - 2) / hop) % 1 + 1) % 1
      const r = (s < 0 ? lerp(4, 8, Math.sqrt(1 - (s / from) ** 2)) : lerp(8, 7.3, smoothstep(k, 0, 0.32)) - smoothstep(k, 0.35, 0.95) * 1.8) * slim + fat * 0.6
      const puffed = o.chamber && s >= 2 && s < to - 0.1 ? Math.sqrt(Math.sin(Math.PI * f)) * Math.min(1.25, o.chamber * 0.15) : 0
      const cuff = s > to - 3 ? 1.5 : 0
      return Array.from({ length: RING + 1 }, (_, j) => {
        const a = ((j % RING) / RING) * Math.PI * 2 + Math.PI
        const lump = (noise((j % RING) * 0.6, i * 0.45, 32, 64, side === 'L' ? 34 : 35) - 0.5) * (o.chamber ? 0.6 : 1.1) * smoothstep(to - s, 0, 8)
        return middle[i].clone().addScaledVector(A, Math.cos(a) * (r + puffed + lump - cuff)).addScaledVector(B, Math.sin(a) * (r * 1.04 + puffed + lump - cuff))
      })
    })
    sleeve.normals = slopes(sleeve.points, true)
    const wrap = Math.round(46 / TILE[o.cloth][0])
    const reach = o.chamber ? hop : TILE[o.cloth][1]
    const split = o.yoke ? spots.findIndex((s, i) => s > 11 && (i - 3) % (o.chamber ? 3 : 1) === 0) : 0
    for (const [a, b, slot] of [[0, split, Dye.accent], [split, spots.length - 1, Dye.main]]) if (b > a) {
      lay(sleeve.points.slice(a, b + 1), sleeve.normals.slice(a, b + 1), o.cloth, slot, (i, j) => [(j / RING) * wrap, (spots[a + i] - 2) / reach], nearest, (i) => (o.chamber && spots[a + i] >= 2 && Math.abs(((spots[a + i] - 2) / hop + 0.5) % 1 - 0.5) < 0.02 ? 0.72 : 1))
    }
    const end = sleeve.points.at(-1)!
    const trim = [[0, 0], [0.5, 0.5], [0.4, 3.6], [-0.7, 3.6], [-0.9, 0]].map(([out, on]) => end.map((p) => p.clone().addScaledVector(p.clone().sub(middle.at(-1)!).normalize(), out + (o.furry && on > 0 ? 0.9 : 0)).addScaledVector(second, on)))
    lay(trim, slopes(trim, true), o.furry ? Cloth.pile : Cloth.knit, o.furry ? Dye.fur : o.yoke ? Dye.accent : Dye.lining, (i, j) => [(j / RING) * 4, i * 0.3], nearest, (i) => [0.7, 1, 1, 0.5, 0.2][i])
    if (o.stripes) for (const s of [19, long + 11]) patch(sleeve, [0, 0.9999], [s, s + 4.6], RING, 0.5, Cloth.leather, Dye.tape, nearest, 2)

    const picked = new Map<number, number>()
    const own = body.geometry.index!
    const palm = (i: number) => new THREE.Vector3().fromBufferAttribute(place, i).sub(elbow).dot(second) > short - 2.5 && arm[i] > 0.9 && Math.sign(place.getX(i)) === Math.sign(shoulder.x)
    for (let t = 0; t < own.count; t += 3) {
      const tri = [0, 1, 2].map((k) => own.getX(t + k))
      if (!tri.every(palm)) continue
      for (const i of tri) {
        if (!picked.has(i)) {
          picked.set(i, position.length / 3)
          const n = new THREE.Vector3().fromBufferAttribute(facing, i)
          position.push(...new THREE.Vector3().fromBufferAttribute(place, i).addScaledVector(n, o.mitts === Cloth.knit ? 0.5 : 0.35).toArray())
          normal.push(...n.toArray())
          uv.push(chart.getX(i) * (o.mitts === Cloth.knit ? 5 : 3), chart.getY(i) * (o.mitts === Cloth.knit ? 5 : 3))
          cloth.push(o.mitts!, Dye.gloves, 1)
          for (let k = 0; k < 4; k++) {
            skinIndex.push(ties.getComponent(i, k))
            skinWeight.push(pulls.getComponent(i, k))
          }
        }
        index.push(picked.get(i)!)
      }
    }

    if (o.bag === 'carry' && side === 'R' || o.bag === 'tote' && side === 'L') {
      const down = finger.clone().sub(wrist).normalize()
      const ahead = V(0, -1, 0).addScaledVector(down, down.y).normalize()
      const out = down.clone().cross(ahead).multiplyScalar(side === 'L' ? 1 : -1)
      const grip = finger.clone().addScaledVector(down, 2).addScaledVector(out, 1)
      const soft = o.bag === 'carry'
      const [w, thick, tallness, drop] = soft ? [16, 7, 34, 9] : [15, 5.5, 24, 13]
      const lift = V(0, 0, 0).crossVectors(ahead, out).dot(down) > 0 ? 1 : -1
      tube(soft ? 9 : 6, 20, (t, a) => {
        const s = a * Math.PI * 2 * lift
        const flat = soft ? lerp(0.25, 1, smoothstep(t, 0, 0.5)) : lerp(0.55, 1, t)
        const close = t > 0.92 ? 0.1 : 1
        const crumple = soft ? 1 + (noise(a * 9, t * 5, 9, 64, 36) - 0.5) * 0.3 : 1
        return grip.clone().addScaledVector(down, drop + Math.min(t, 0.92) * tallness).addScaledVector(ahead, Math.sign(Math.sin(s)) * Math.abs(Math.sin(s)) ** 0.6 * w * (soft ? lerp(0.8, 1, t) : 1) * close).addScaledVector(out, Math.sign(Math.cos(s)) * Math.abs(Math.cos(s)) ** 0.7 * thick * flat * crumple * close)
      }, soft ? Cloth.nylon : Cloth.leather, Dye.bag, () => ({ [`${side}_Hand`]: 1 }), soft ? [2, 1] : [5, 2], (i) => (i === 0 ? 0.6 : 1))
      for (const flank of [1, -1]) tube(10, 5, (t, a) => {
        const s = (t - 0.5) * 2
        const arch = grip.clone().addScaledVector(down, (drop + 1.5) * Math.abs(s) ** 1.7 - 1).addScaledVector(ahead, s * w * 0.55).addScaledVector(out, flank * thick * 0.25 * Math.abs(s))
        return arch.addScaledVector(out, Math.cos(a * Math.PI * 2) * 0.35).addScaledVector(down, Math.sin(a * Math.PI * 2) * 0.35)
      }, Cloth.leather, Dye.bag, () => ({ [`${side}_Hand`]: 1 }), [1, 3], () => 0.8)
    }

    if (!avatar.female) {
      const [ankle, toe] = [joint(`${side}_Foot`), joint(`${side}_Toe0`)]
      const ahead = V(toe.x - ankle.x, toe.y - ankle.y, 0).normalize()
      const across = V(-ahead.y, ahead.x, 0)
      const last = [[0.1, 5, -2, 1], [0.1, 19, -8.2, 5], [1.2, 19.8, -8.9, 5.5], [2.6, 19.9, -8.9, 5.5], [2.8, 19.1, -8.3, 5.15], [4.6, 19, -8.4, 5.3], [6.6, 17, -8.3, 5.1], [8.2, 13, -8.1, 4.9], [9.8, 9, -7, 4.4], [12, 6.4, -6.2, 4.1], [16, 5.4, -5.6, 4]]
      const points = last.map(([z, front, heel, w]) => Array.from({ length: 21 }, (_, j) => {
        const a = ((j % 20) / 20) * Math.PI * 2
        const [c, s] = [Math.cos(a), Math.sin(a)]
        const f = (front + heel) / 2 + Math.sign(c) * Math.abs(c) ** 0.85 * ((front - heel) / 2)
        return V(ankle.x, ankle.y, z).addScaledVector(ahead, f).addScaledVector(across, Math.sign(s) * Math.abs(s) ** 0.8 * w * (1 + 0.1 * Math.sin((f / 20) * 3)))
      }))
      const n = slopes(points, true)
      const tread = (p: THREE.Vector3): Pull => {
        const f = p.clone().sub(ankle).dot(ahead)
        return blend(blend({ [`${side}_Foot`]: 1 }, { [`${side}_Toe0`]: 1 }, smoothstep(f, 9, 15) * (p.z < 9 ? 1 : 0.4)), { [`${side}_Calf`]: 1 }, smoothstep(p.z, 9, 16) * 0.8)
      }
      lay(points.slice(0, 5), n.slice(0, 5), Cloth.leather, Dye.sole, (i, j) => [j * 0.35, i * 0.2], tread, (i) => (i < 2 ? 0.6 : 1))
      lay(points.slice(4), n.slice(4), Cloth.leather, Dye.boots, (i, j) => [j * 0.17, last[i + 4][0] / 14], tread, (i) => (i === 0 ? 0.6 : 1))
      const boot: Skin = { points: points.slice(4), normals: n.slice(4), keys: last.slice(4).map(([z]) => z), wrap: true }
      patch(boot, [-0.05, 0.05], [6.4, 13], 2, 0.35, Cloth.leather, Dye.sole, tread, 4)
      for (const z of [6.9, 8, 9.2, 10.6]) patch(boot, [-0.085, 0.085], [z, z + 0.45], 3, 0.8, Cloth.knit, Dye.gloves, tread, 1)
      patch(boot, [0.4, 0.6], [2.9, 6.5], 4, 0.3, Cloth.leather, Dye.sole, tread, 2)
    }
  }

  const crest = { Head: 1 }
  const [cx, cz] = [shape.crown.y, shape.crown.z]
  if (o.hat) {
    const beret = o.hat === 'beret'
    const warm = o.hat === 'ushanka'
    const profile = beret
      ? [[0, 0, 0], [0.9, 0.03, 0.3], [2.6, 0.06, 2.4], [5, 0.24, 5], [7.4, 0.3, 7], [9.8, 0.2, 9], [11.4, -0.1, 11], [12.2, -0.5, 12], [12.4, -0.999, 12.4]]
      : warm
        ? [[4, 0.05, 0], [8, 0.07, 4], [12, 0, 8], [14.6, -0.22, 12], [15.6, -0.6, 14], [15.8, -0.999, 16]]
        : [[0.3, -0.03, 0], [0, 0.035, 0.6], [2, 0.075, 2], [5, 0.075, 5], [6.4, 0.05, 6.4], [6.2, 0, 6.8], [9, 0, 9], [12, -0.09, 12], [14.8, -0.28, 14.8], [16.6, -0.55, 17], [17.5, -0.8, 19], [17.8, -0.999, 21]]
    const HATCOLS = 28
    const points = profile.map(([z, wide]) => Array.from({ length: HATCOLS + 1 }, (_, j) => {
      const a = ((j % HATCOLS) / HATCOLS) * Math.PI * 2
      const y = -Math.cos(a) * shape.ry * (1 + wide)
      const tilt = 0.36 * (1 - z / 26)
      return V(Math.sin(a) * shape.rx * (1 + wide) + (beret ? z * 0.16 : 0), cx + y + (beret ? z * 0.1 : z > 7 ? (z - 7) * 0.09 : 0), cz + z * (shape.top / 17.5) - y * tilt + (beret ? Math.sin(a + 0.6) * z * 0.16 : 0) + (z > 14 ? (noise(j * 0.5, z, 14, 64, 37) - 0.5) * 0.8 : 0))
    }))
    lay(points, slopes(points, true), beret ? Cloth.wool : warm ? Cloth.leather : Cloth.knit, Dye.hat, (i, j) => [(j / HATCOLS) * (beret ? 7 : warm ? 5 : 8), profile[i][2] / (beret ? 9 : warm ? 14 : 8)], () => crest, (i) => (beret || warm ? 1 : i === 0 ? 0.4 : i === 4 || i === 5 ? 0.62 : 1))
    if (o.hat === 'pompom') {
      const top = points.at(-1)![0].clone().add(V(0, 0, 3))
      tube(6, 12, (t, a) => top.clone().add(V(Math.sin(a * 6.2832) * Math.sin(t * Math.PI), -Math.cos(a * 6.2832) * Math.sin(t * Math.PI), -Math.cos(t * Math.PI)).multiplyScalar(3.4)), Cloth.pile, Dye.pompom, () => crest, [3, 1.5], (i) => 0.65 + i * 0.07)
      for (const [A, B, C] of [[V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], [V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)]]) {
        const ring = Array.from({ length: 15 }, (_, i) => A.clone().multiplyScalar(Math.cos((i / 14) * 6.2832)).addScaledVector(B, Math.sin((i / 14) * 6.2832)))
        ruff(ring.map((d) => top.clone().addScaledVector(d, 2.7)), ring, ring.map(() => C), 2.6, [-0.35, 0.35], Dye.pompom, () => crest)
      }
    }
    if (warm) {
      const band = Array.from({ length: 29 }, (_, j) => ((j % 28) / 28) * Math.PI * 2)
      const flap = [[-1, 0], [-1.2, 1.1], [1.6, 2.3], [5.2, 2.6], [8, 1.9], [8.6, 0.4]].map(([z, out]) => band.map((a) => {
        const ear = Math.abs(Math.sin(a)) ** 4
        const y = -Math.cos(a) * (shape.ry + out)
        return V(Math.sin(a) * (shape.rx + out + ear * 0.6), cx + y, cz + z * (1 + ear * 0.35) + ear * 0.6 - y * 0.34 + Math.max(0, Math.cos(a)) ** 3 * 1.4)
      }))
      lay(flap, slopes(flap, true), Cloth.pile, Dye.pompom, (i, j) => [(j / 28) * 9, i * 0.32], () => crest, (i) => [0.45, 0.7, 1, 1, 1, 0.8][i])
      const rim = flap[3]
      const away = band.map((a) => V(Math.sin(a), -Math.cos(a), 0))
      ruff(rim, away, band.map(() => V(0, 0, 1)), 2.1, [-1, -0.45, 0.1, 0.65, 1.2], Dye.pompom, () => crest)
    }
  }

  if (o.hood === 'down') {
    const R = drape(neck + 1)
    const path = (a: number) => lerp(-2.15, 2.15, a)
    const size = (a: number) => lerp(0.06, 0.95, Math.cos((path(a) / 2.15) * 1.5) ** 0.6)
    const cut = [[1, -4.5], [4.4, -10], [8, -11.4], [10.4, -8], [10.9, -3], [9.6, 0.6], [7.9, 1.4], [6.8, -0.8], [5.4, -3.6]]
    const at = (row: number, a: number) => {
      const s = path(a)
      const k = size(a)
      const [r, z] = cut[row]
      const wave = (noise(a * 7, row * 0.6, 64, 64, 38) - 0.5) * 1.4
      return V(Math.sin(s) * (R[0] + o.fit * 0.5 + r * k * 0.8 + wave * k), (R[1] + R[2]) / 2 + Math.cos(s) * ((R[2] - R[1]) / 2 + o.fit * 0.5 + r * k * 0.82 + wave * k), neck + 3.4 + z * k * (1 + 0.5 * Math.max(0, Math.cos(s)) ** 5 * (z < -2 ? 1 : 0)) + (1 - k) * 0.6 + Math.cos(s) * 1.6)
    }
    const tie = (p: THREE.Vector3) => blend(nearest(V(p.x * 0.8, p.y * 0.8, Math.min(p.z, neck - 1))), { Spine2: 0.8, Neck: 0.2 }, 0.55)
    const points = cut.map((_, row) => Array.from({ length: 25 }, (_, j) => at(row, j / 24)))
    const n = slopes(points, false)
    lay(points.slice(0, 6), n.slice(0, 6), o.cloth, o.yoke ? Dye.accent : Dye.main, (i, j) => [(j / 24) * (o.chamber ? 5 : 1.6), o.chamber ? i * 0.4 : i * 0.1], tie, (i) => [0.5, 0.75, 0.95, 1, 1, 1][i], true)
    lay(points.slice(5), n.slice(5), Cloth.nylon, Dye.lining, (i, j) => [j * 0.06, i * 0.1], tie, (i) => [0.9, 0.7, 0.4, 0.15][i], true)
    if (o.ruff) {
      const rim = points[5]
      const out = rim.map((_, j) => V(Math.sin(path(j / 24)), Math.cos(path(j / 24)), 0))
      ruff(rim, out, rim.map(() => V(0, 0, 1)), 5.6, [-0.7, -0.25, 0.2, 0.65, 1.1, 1.55, 2.05], Dye.fur, tie)
    }
  }
  if (o.hood === 'up') {
    const c = shape.hood
    const [w, h, front, back] = avatar.female ? [11.6, 13.6, 11.5, 14] : [12.4, 14.7, 12.4, 14]
    const at = (t: number, a: number, grow: number) => {
      const s = lerp(-2.45, 2.45, a)
      const q = Math.sqrt(Math.max(0, 1 - Math.max(0, t - 0.3) ** 2 / 0.49)) * lerp(0.93, 1, smoothstep(t, 0, 0.25))
      const low = Math.max(0, -Math.cos(s))
      return V(Math.sin(s) * (w + grow) * lerp(q, 1, low * 0.55 * (1 - t ** 4)), c.y + lerp(-front, back + grow, t) - low * (1 - t) * 1.5 + low * t * -2, c.z + Math.cos(s) * (h + grow) * lerp(q, 1, low) - low * t * 5 - (1 - Math.abs(Math.cos(s))) * t)
    }
    const tie = (p: THREE.Vector3) => blend({ Head: 0.94, Neck: 0.06 }, { Neck: 0.55, Spine2: 0.45 }, smoothstep(c.z - 6 - p.z, 0, 11))
    const outer = Array.from({ length: 10 }, (_, i) => Array.from({ length: 25 }, (_, j) => at(i / 9, j / 24, 0.4 + (noise(j * 0.4, i * 0.6, 64, 64, 39) - 0.5) * 0.9)))
    lay(outer, slopes(outer, false), o.cloth, Dye.main, (i, j) => [(j / 24) * (o.chamber ? 4 : 1.4), i * (o.chamber ? 0.34 : 0.07)], tie)
    const inner = Array.from({ length: 6 }, (_, i) => Array.from({ length: 25 }, (_, j) => at(i / 9, j / 24, -0.9)))
    lay(inner, slopes(inner, false), Cloth.nylon, Dye.lining, (i, j) => [j * 0.06, i * 0.07], tie, (i) => [0.8, 0.55, 0.35, 0.22, 0.15, 0.1][i], true)
    const rim = outer[0]
    const out = rim.map((p) => V(p.x, 0, p.z - c.z).normalize())
    if (o.ruff) ruff(rim, out, rim.map(() => V(0, -1, 0)), 5.4, [-0.5, -0.05, 0.4, 0.8, 1.2, 1.65, 2.1], Dye.fur, tie)
  }

  if (o.scarf) {
    const R = drape(neck + 1)
    const tie = (p: THREE.Vector3) => blend(nearest(V(p.x, p.y, Math.min(p.z, neck - 2))), { Neck: 0.5, Spine2: 0.5 }, 0.7)
    for (const [turn, drop, grow, thick] of [[0.3, 0, 1.6, 2.9], [-0.35, -3.6, 3.4, 3.1]]) tube(28, 8, (t, a) => {
      const s = t * Math.PI * 2
      const q = a * Math.PI * 2
      const f = thick * (1 + (noise(t * 12, a * 3, 12, 3, 40) - 0.5) * 0.5)
      const r = grow + o.fit * 0.4 + Math.cos(q) * f * 0.75
      const y = -Math.cos(s) * ((R[2] - R[1]) / 2 + r)
      return V(Math.sin(s) * (R[0] + r), (R[1] + R[2]) / 2 + y - (drop ? Math.max(0, Math.cos(s)) * 1.2 : 0), neck + 3.4 + drop + Math.sin(q) * f * 1.15 + y * shape.tilt * 1.1 + Math.sin(s + turn) * 0.9)
    }, Cloth.knit, Dye.scarf, tie, [2, 9], undefined, true, true)
    strip(jacket, [[0.085, neck - 38], [0.075, neck - 1]], 14, 9.5, 2.2, Cloth.knit, Dye.scarf, hang)
    const hemline = Array.from({ length: 6 }, (_, j) => touch(jacket, 0.085, neck - 38)[0].add(V((j - 2.5) * 1.8, -1.3 + (j - 2.5) * 0.35, 1)))
    ruff(hemline, hemline.map(() => V(0, -0.1, -1)), hemline.map(() => V(0, -1, 0)), 4.5, [0, 0.12], Dye.scarf, hang)
  }

  if (o.bag === 'pack') {
    const back = drape(125)[2] + o.fit + (o.chamber ? 1 : 0)
    const low = avatar.female ? 101 : 103
    const tie = (p: THREE.Vector3): Pull => blend({ Spine: 0.3, Spine1: 0.7 }, { Spine2: 1 }, smoothstep(p.z, 108, 134))
    const box = (z0: number, tallness: number, w: number, y0: number, deep: number, kind: Cloth) => tube(10, 20, (row, a) => {
      const s = a * Math.PI * 2
      const t = (1 - Math.cos(row * Math.PI)) / 2
      const q = clamp(t, 0.004, 0.996)
      const cap = Math.min(1, (1 - Math.abs(q * 2 - 1) ** 5) ** 0.5)
      return V(Math.sign(Math.sin(s)) * Math.abs(Math.sin(s)) ** 0.55 * w * cap, y0 + deep / 2 - Math.sign(Math.cos(s)) * Math.abs(Math.cos(s)) ** 0.7 * (deep / 2) * cap, z0 + t * tallness)
    }, kind, Dye.bag, tie, [2, 1], (i) => (i < 2 ? 0.7 : 1))
    for (const [points, z, h] of [[box(low, 44, 14.5, back - 3.5, 14.5, Cloth.nylon), low + 28, 11], [box(low + 3, 20, 11.5, back + 8, 6.5, Cloth.nylon), low + 14, 5]] as [THREE.Vector3[][], number, number][]) {
      const shell: Skin = { points, normals: slopes(points, true), keys: points.map((row) => row[0].z), wrap: true }
      strip(shell, [[0.26, z], [0.33, z + h * 0.8], [0.42, z + h], [0.58, z + h], [0.67, z + h * 0.8], [0.74, z]], 20, 1.7, 0.35, Cloth.zip, Dye.metal, tie)
    }
    for (const side of [1, -1]) {
      strip(jacket, [[0.46, 108], [0.38, 109], [0.3, 111], [0.225, 115], [0.17, 121], [0.145, 129], [0.15, neck - 10], [0.19, neck - 4], [0.25, neck - 0.8], [0.33, neck - 2.6], [0.39, neck - 8], [0.42, neck - 15]].map(([a, z]) => [a * side, z]), 24, 4.4, 1.1, Cloth.nylon, Dye.bag, hang, 4)
    }
  }

  for (let i = 0; i < index.length; i++) {
    const [at, next, last] = [index[i], index[i - (i % 3) + ((i + 1) % 3)], index[i - (i % 3) + ((i + 2) % 3)]].map((v) => v * 3)
    if (Math.hypot(normal[at], normal[at + 1], normal[at + 2]) > 1e-6) continue
    const from = Math.hypot(normal[next], normal[next + 1], normal[next + 2]) > 1e-6 ? next : last
    for (let k = 0; k < 3; k++) normal[at + k] = normal[from + k]
  }
  const garment = new THREE.BufferGeometry()
  garment.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  garment.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  garment.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  garment.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 3))
  garment.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
  garment.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4))
  garment.setIndex(index)

  const squeezed = place.clone()
  const flush = new Float32Array(place.count * 3).fill(1)
  const nose = V(0, 99, 0)
  const faceIndex = head.geometry.index!
  const ridge = shape.crown.z - 3
  for (let k = 0; k < faceIndex.count; k++) {
    const p = new THREE.Vector3().fromBufferAttribute(place, faceIndex.getX(k))
    if (p.y < nose.y && Math.abs(p.z - ridge) < 6) nose.copy(p)
  }
  for (let i = 0; i < place.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(place, i)
    if (skull[i] > 0.3) {
      const cold = Math.max(Math.exp(-p.distanceToSquared(nose) / 5), ...[1, -1].map((side) => 0.75 * Math.exp(-p.distanceToSquared(V(side * 4.8, nose.y + 4.6, nose.z - 0.4)) / 7)))
      flush.set([1 + cold * 0.05, 1 - cold * 0.16, 1 - cold * 0.13], i * 3)
      const above = p.z - (cz - (p.y - cx) * 0.36)
      const room = o.hood === 'up' ? 1.12 : 1
      if (o.hat && above > 1.2 || o.hood === 'up' && (p.y > nose.y + 6 || p.z > cz + 9)) {
        const r = Math.hypot(p.x / (shape.rx * room), (p.y - cx) / (shape.ry * room), Math.max(0, above - 6) / (shape.top * room - 8))
        if (r > 0.94) p.set((p.x * 0.94) / r, cx + ((p.y - cx) * 0.94) / r, p.z - (above > 6 ? (above - 6) * (1 - 0.94 / r) : 0))
      } else if (p.z < neck + collar + 5 && p.y > (o.scarf || o.hood === 'down' ? shape.crown.y - 1 : 99)) {
        const [w, f, b] = drape(neck + 4)
        const r = Math.hypot(p.x / w, (p.y - (f + b) / 2) / ((b - f) / 2))
        if (r > 1) p.set(p.x / r, (f + b) / 2 + (p.y - (f + b) / 2) / r, p.z)
      }
      if (o.hat && p.y > cx + 8.6) p.y = cx + 8.6 + (p.y - cx - 8.6) * 0.12
      squeezed.setXYZ(i, p.x, p.y, p.z)
    } else if (!avatar.female && p.z < 17) squeezed.setXYZ(i, p.x + facing.getX(i) * 0.9, p.y + facing.getY(i) * 0.9, p.z)
  }
  const bare = (g: THREE.BufferGeometry, hidden: (i: number) => boolean) => {
    const out = new THREE.BufferGeometry()
    for (const name in g.attributes) out.setAttribute(name, g.getAttribute(name))
    out.setAttribute('position', squeezed)
    const own = g.index!
    const [shown, rest]: [number[], number[]] = [[], []]
    for (let t = 0; t < own.count; t += 3) {
      const tri = [0, 1, 2].map((k) => own.getX(t + k))
      ;(tri.every(hidden) ? rest : shown).push(...tri)
    }
    out.setIndex([...shown, ...rest])
    out.setDrawRange(0, shown.length)
    return out
  }
  const covered = (i: number) => arm[i] > 0.5 || (place.getZ(i) > o.hem + 5 && !(avatar.hooded && (skull[i] > 0.2 || place.getZ(i) > neck - 2))) || (!avatar.female && place.getZ(i) < 22 && chart.getY(i) < 0.42)
  const under = (i: number) => {
    const above = place.getZ(i) - (cz - (place.getY(i) - cx) * 0.36)
    return place.getZ(i) < neck - 3 || (!!o.hat && above > 2.4) || (o.hood === 'up' && place.getY(i) > nose.y + 12)
  }
  const face = bare(head.geometry, under)
  face.setAttribute('color', new THREE.BufferAttribute(flush, 3))
  return { body: bare(body.geometry, covered), head: face, opacity: opacity && bare(opacity.geometry, (i) => under(i) || (!!o.hat && place.getY(i) > cx + 9)), garment }
}

const sewn = new Map<number, ReturnType<typeof sew>>()
const cloths = new Map<string, THREE.MeshStandardMaterial>()
const trousers = new Map<string, THREE.MeshStandardMaterial>()
const skins = new Map<THREE.Material, THREE.MeshStandardMaterial>()
const bounds = new THREE.Sphere(V(0, 0, 95), 190)

const PUFFS = 240
const puff = new THREE.BufferGeometry()
const spot = new THREE.BufferAttribute(new Float32Array(PUFFS * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage)
const drift = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage)
puff.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3))
puff.setAttribute('spot', spot)
puff.setAttribute('drift', drift)
const now = { value: 0 }
const vapour = new THREE.Points(puff, new THREE.ShaderMaterial({
  uniforms: { now, tint: air.uVapour, high: { value: 760 } }, transparent: true, depthWrite: false,
  vertexShader: `
    attribute vec4 spot; attribute vec3 drift; uniform float now, high; varying float vAge; varying float vSeed;
    void main(){
      vAge = (now - spot.w) / 1.9;
      vSeed = fract(spot.w * 7.3);
      vec4 mv = viewMatrix * vec4(spot.xyz + drift * (1.0 - exp(-vAge * 2.2)) + vec3(0.0, 0.1 * vAge, 0.0), 1.0);
      gl_Position = vAge > 1.0 || vAge < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      gl_PointSize = (0.06 + 0.3 * sqrt(max(vAge, 0.0))) * high * projectionMatrix[1][1] * 0.5 / max(0.2, -mv.z);
    }`,
  fragmentShader: `
    uniform vec3 tint; varying float vAge; varying float vSeed;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float cloud(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
    void main(){
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float n = cloud(p * 2.2 + vSeed * 40.0 + vAge) * 0.65 + cloud(p * 5.0 + vSeed * 90.0) * 0.35;
      float a = smoothstep(1.0, 0.1, length(p) + (n - 0.5) * 0.9) * smoothstep(0.0, 0.16, vAge) * (1.0 - vAge) * (1.0 - vAge) * 0.46;
      gl_FragColor = vec4(tint, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}))
vapour.frustumCulled = false
vapour.onBeforeRender = (renderer) => {
  now.value = performance.now() / 1000
  ;(vapour.material as THREE.ShaderMaterial).uniforms.high.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height
}
let nextPuff = 0

const aim = (bone: THREE.Object3D, child: THREE.Object3D, to: THREE.Vector3) => {
  const now = child.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize()
  const own = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  bone.quaternion.premultiply(own.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(now, to)).multiply(own))
}

export class Person {
  group = new THREE.Group()
  private mixer: THREE.AnimationMixer
  private acts: THREE.AnimationAction[]
  private phase = Math.random()
  private blend = 0
  private posed = false
  private feet: { foot: THREE.Object3D; toe: THREE.Object3D; down: boolean; x: number; z: number }[]
  private arms: { bone: THREE.Object3D; rest: THREE.Quaternion; out: THREE.Quaternion }[] = []
  private face: THREE.Object3D
  private breath = Math.random() * 3
  private outdoors: boolean
  private stood = new Map<THREE.Object3D, THREE.Quaternion>()
  private hands: { arm: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D; tip: THREE.Object3D; way: number }[] = []

  constructor(look: number, scene: THREE.Scene, height = 1) {
    const avatar = avatars[look % avatars.length]
    const model = clone(avatar.scene)
    this.group.add(model)
    model.updateMatrixWorld(true)
    this.face = model.getObjectByName('Bip01_Head')!
    this.outdoors = !LOOK.bare && scene.isScene
    if (this.outdoors) {
      const key = look % OUTFITS.length
      const outfit = OUTFITS[key]
      const turn = Math.floor(look / OUTFITS.length)
      const dye = `${key}.${turn % outfit.dyes.length}.${turn % 3}`
      if (!sewn.has(key)) sewn.set(key, sew(avatar, outfit))
      if (!cloths.has(dye)) {
        const colors = [...outfit.dyes[turn % outfit.dyes.length]]
        cloths.set(dye, dyed(colors))
      }
      const parts = sewn.get(key)!
      const meshes: THREE.SkinnedMesh[] = []
      model.traverse((o) => { if (o instanceof THREE.SkinnedMesh) meshes.push(o) })
      const skeleton = meshes[0].skeleton
      for (const mesh of meshes) {
        const part = Object.entries(avatar.parts).find(([, own]) => own.material === mesh.material)![0] as 'body' | 'head' | 'opacity'
        const plain = mesh.material as THREE.MeshStandardMaterial
        mesh.geometry = parts[part]!
        mesh.skeleton = skeleton
        mesh.boundingSphere = bounds
        if (part === 'head') {
          if (!skins.has(plain)) {
            const skin = plain.clone()
            skin.defines!.CLEAN = ''
            skin.vertexColors = true
            skin.roughness = 0.66
            if (avatar === avatars[0]) skin.color.setRGB(1.2, 1.09, 1.22)
            skins.set(plain, skin)
          }
          mesh.material = skins.get(plain)!
        }
        if (part === 'body') {
          if (!trousers.has(dye)) {
            const legs = plain.clone()
            legs.defines!.CLEAN = ''
            legs.color.setScalar(outfit.tone * [1, 0.72, 1.2][turn % 3])
            trousers.set(dye, legs)
          }
          mesh.material = trousers.get(dye)!
        }
      }
      const coat = new THREE.SkinnedMesh(parts.garment, cloths.get(dye)!)
      coat.boundingSphere = bounds
      coat.castShadow = coat.receiveShadow = true
      meshes[0].parent!.add(coat)
      coat.bind(skeleton, meshes[0].bindMatrix)
      this.arms = [['L', 1], ['R', -1]].map(([side, way]) => {
        const bone = model.getObjectByName(`Bip01_${side}_UpperArm`)!
        const own = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
        const out = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (way as number) * (outfit.bag === 'carry' || outfit.bag === 'tote' ? 0.17 : 0.13))
        return { bone, rest: bone.quaternion.clone(), out: own.clone().invert().multiply(out).multiply(own) }
      })
    } else if (look % 4 !== 1 && !LOOK.bare) {
      const hat = new THREE.Group()
      hat.add(new THREE.Mesh(cap, knit[look % knit.length]), new THREE.Mesh(brim, knit[look % knit.length]))
      hat.position.copy(this.face.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, 13.6, 1.2))
      hat.rotation.x = -0.16
      hat.updateMatrixWorld(true)
      this.face.attach(hat)
    }
    model.scale.setScalar(0.01)
    this.mixer = new THREE.AnimationMixer(model)
    this.acts = ['m_idle', avatar.female ? 'f_walk_neutral' : 'm_walk_neutral', 'm_run_neutral'].map((name) => this.mixer.clipAction(clip(name)).play())
    this.feet = ['L', 'R'].map((side) => ({ foot: model.getObjectByName(`Bip01_${side}_Foot`)!, toe: model.getObjectByName(`Bip01_${side}_Toe0`)!, down: false, x: 0, z: 0 }))
    this.acts[0].time = Math.random() * this.acts[0].getClip().duration
    this.group.scale.setScalar(height)
    let fresh = true
    this.group.updateMatrixWorld = (force) => {
      if (!fresh && !this.group.visible) return
      fresh = false
      THREE.Group.prototype.updateMatrixWorld.call(this.group, force)
    }
    scene.add(this.group)
    if (scene.children.length > 1) this.animate(0, 0)
  }

  sit(car: { kind: CarKind; near: THREE.Group; steer: number; grip?: THREE.Vector3; helm?: { at: THREE.Vector3; lean: number; size: number } }, side = 1) {
    const c = CABINS[car.kind]
    const [x, hip, z] = [side * (c.drive ?? 0.36), c.floor + 0.3, c.seat - 0.1]
    const bone = (name: string) => this.group.getObjectByName(`Bip01_${name}`)!
    if (!this.hands.length) this.hands = [['L', 1], ['R', -1]].map(([s, way]) => ({ arm: bone(`${s}_UpperArm`), fore: bone(`${s}_Forearm`), hand: bone(`${s}_Hand`), tip: bone(`${s}_Finger2`), way: way as number }))
    if (this.group.parent !== car.near) {
      this.stand()
      this.group.removeFromParent()
      this.group.visible = true
      this.group.position.set(0, 0, 0)
      this.group.rotation.set(0, 0, 0)
      this.group.scale.setScalar(1)
      for (const act of this.acts) act.weight = act === this.acts[0] ? 1 : 0
      this.mixer.update(0)
      this.group.traverse((o) => { if (/^Bip01/.test(o.name)) this.stood.set(o, o.quaternion.clone()) })
      this.group.updateMatrixWorld(true)
      for (const [name, angle] of [['Pelvis', -0.3], ['Spine1', 0.06], ['Neck', 0.2]] as const) {
        const b = bone(name)
        const own = b.parent!.getWorldQuaternion(new THREE.Quaternion())
        b.quaternion.premultiply(own.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), angle)).multiply(own))
      }
      for (const [s, way] of [['L', 1], ['R', -1]] as const) {
        aim(bone(`${s}_Thigh`), bone(`${s}_Calf`), (car.grip ? V(way * (side > 0 ? 0.24 : 0.5), 0.3, 0.95) : V(way * 0.13, 0.12, 1)).normalize())
        aim(bone(`${s}_Calf`), bone(`${s}_Foot`), (car.grip ? V(0, -0.97, 0.15) : V(way * 0.02, -0.72, 0.66)).normalize())
        aim(bone(`${s}_Foot`), bone(`${s}_Toe0`), V(way * 0.12, 0.1, 1).normalize())
      }
      const seat = bone('L_Thigh').getWorldPosition(new THREE.Vector3()).add(bone('R_Thigh').getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5)
      const crown = this.face.getWorldPosition(new THREE.Vector3()).y + 0.2 - seat.y
      const fit = Math.min(1, (c.top - 0.03 - hip) / crown)
      this.group.scale.setScalar(fit)
      this.group.position.set(x, hip, z).addScaledVector(seat, -fit)
      car.near.add(this.group)
      this.group.updateWorldMatrix(true, true)
    } else if (side < 0) return
    const { lean, size } = car.helm ?? { lean: car.grip ? 0.42 : -0.42, size: 0.18 }
    const wheel = car.helm?.at ?? car.grip ?? new THREE.Vector3(x, c.dash - 0.02, c.front - 0.56)
    const turned = car.near.getWorldQuaternion(new THREE.Quaternion())
    for (const { arm, fore, hand, tip, way } of this.hands) {
      const a = Math.PI / 2 - way * 1.25 - (car.steer / 0.62) * 1.7
      const to = side > 0 ? V(Math.cos(a) * size, Math.sin(a) * size, 0).applyAxisAngle(V(1, 0, 0), -lean).add(wheel).add(car.helm ? V(way * 0.02, -0.009, -0.073) : V(0, 0.01, -0.05)) : V(x + way * 0.13, hip + 0.15, z + 0.4)
      car.near.localToWorld(to)
      const [from, elbow, wrist] = [arm, fore, hand].map((b) => b.getWorldPosition(new THREE.Vector3()))
      const [upper, lower] = [from.distanceTo(elbow), elbow.distanceTo(wrist)]
      const line = to.clone().sub(from)
      const far = Math.min(line.length(), (upper + lower) * 0.995)
      line.normalize()
      const bend = Math.acos(clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1))
      const down = V(way * 0.45, -1, -0.1).applyQuaternion(turned)
      down.addScaledVector(line, -down.dot(line)).normalize()
      aim(arm, fore, line.clone().multiplyScalar(Math.cos(bend)).addScaledVector(down, Math.sin(bend)))
      aim(fore, hand, to.clone().sub(fore.getWorldPosition(new THREE.Vector3())).normalize())
      aim(hand, tip, V(-way * 0.35, car.helm ? 0.6 : side > 0 ? 0.45 : -0.2, 1).normalize().applyQuaternion(turned))
    }
  }

  stand() {
    for (const [bone, turn] of this.stood) bone.quaternion.copy(turn)
    this.stood.clear()
  }

  animate(dt: number, speed: number, grounded = true) {
    this.blend += (Math.min(speed / 1.1, 1) - this.blend) * Math.min(1, dt * 8)
    const run = THREE.MathUtils.smoothstep(speed, 2, 3.4)
    if (grounded) this.phase = (this.phase + (dt * speed) / THREE.MathUtils.lerp(1.5, 2.1 + speed * 0.18, run)) % 1
    if (!this.group.visible && this.posed) return
    this.posed = true
    const [idle, walk, sprint] = this.acts
    idle.time = (idle.time + dt) % idle.getClip().duration
    walk.time = this.phase * walk.getClip().duration
    sprint.time = this.phase * sprint.getClip().duration
    idle.weight = 1 - this.blend
    walk.weight = this.blend * (1 - run)
    sprint.weight = this.blend * run
    for (const a of this.arms) a.bone.quaternion.copy(a.rest)
    this.mixer.update(0)
    for (const a of this.arms) {
      a.rest.copy(a.bone.quaternion)
      a.bone.quaternion.premultiply(a.out)
    }
    this.breath -= dt * (1 + run)
    if (this.outdoors && this.breath < 0 && !vapour.parent && (this.group.parent as THREE.Scene)?.isScene) this.group.parent!.add(vapour)
    if (this.outdoors && this.breath < 0 && this.group.parent === vapour.parent) {
      this.breath = 2.6 + Math.random() * 0.9
      const e = this.face.matrixWorld.elements
      const [sin, cos] = [Math.sin(this.group.rotation.y), Math.cos(this.group.rotation.y)]
      spot.setXYZW(nextPuff, e[12] + sin * 0.13, e[13] + 0.035, e[14] + cos * 0.13, performance.now() / 1000)
      drift.setXYZ(nextPuff, sin * (0.22 + speed * 0.5), -0.03, cos * (0.22 + speed * 0.5))
      spot.needsUpdate = drift.needsUpdate = true
      nextPuff = (nextPuff + 1) % PUFFS
    }
  }

  prints(snow: Snow) {
    let fell = 0
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
    this.feet.forEach((f, i) => {
      f.foot.getWorldPosition(a)
      f.toe.getWorldPosition(b)
      const down = b.y - this.group.position.y < 0.055
      if (down && !f.down && Math.hypot(b.x - f.x, b.z - f.z) > 0.12) {
        snow.foot(a.x + (b.x - a.x) * 0.65, a.z + (b.z - a.z) * 0.65, Math.atan2(b.x - a.x, b.z - a.z), i === 0)
        fell = i ? -1 : 1
        f.x = b.x
        f.z = b.z
      }
      f.down = down
    })
    return fell
  }
}
