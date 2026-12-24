import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LOOK, night } from './looks'
import { height } from './terrain'
import { signTexture, storeys } from './buildings'
import { photo, thing } from './facade'
import { lamps } from './lamps'
import { fronts } from './shops'

const D = [-0.8593, 0.5114]
const DOOR = [152.61 + D[0] * 41.15, 112.5 + D[1] * 41.15]

export function yardPoint(s: number, o: number, y = 0) {
  const [x, z] = [DOOR[0] - D[0] * s + D[1] * o, DOOR[1] - D[1] * s - D[0] * o]
  return new THREE.Vector3(x, height(x, z) + y, z)
}

export function yardPlace(x: number, z: number) {
  const [dx, dz] = [x - DOOR[0], z - DOOR[1]]
  return [-dx * D[0] - dz * D[1], dx * D[1] - dz * D[0]]
}

export async function createYard(scene: THREE.Scene, world: RAPIER.World) {
  const facing = Math.atan2(D[1], -D[0])
  const house = storeys.get('улица Грибоедова 12')!
  const piles = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, s: number, y: number, o: number, turn = 0, at: [number, number] = [s, o]) => {
    const local = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeTranslation(s - at[0], y, o - at[1]))
    const base = yardPoint(at[0], at[1])
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    flat.applyMatrix4(new THREE.Matrix4().makeRotationY(facing).setPosition(base).multiply(local))
    piles.set(material, [...(piles.get(material) ?? []), flat])
  }
  const box = (w: number, h: number, l: number) => new THREE.BoxGeometry(w, h, l)
  const pipe = (r: number, h: number, top = r) => new THREE.CylinderGeometry(top, r, h, 12)
  const solid = (s: number, o: number, w: number, h: number, l: number, turn = 0) => {
    const p = yardPoint(s, o, h / 2)
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(p.x, p.y, p.z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), facing + turn)))
  }
  const plain = (color: number, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, glow = 0) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 16
    map.onUpdate = () => { c.width = c.height = 0 }
    return new THREE.MeshStandardMaterial({ map, roughness: 0.85, ...(glow ? { emissiveMap: map, emissive: 0xffffff, emissiveIntensity: glow } : {}) })
  }
  const load = (name: string, x: number, y: number) => {
    const t = photo(name, 'diff')
    t.repeat.set(x, y)
    return t
  }
  const wood = plain(0x4a3020, 0.9)
  const iron = plain(0x2b2a29, 0.6, 0.5)
  const green = plain(0x4d6a52, 0.7)
  const brick = new THREE.MeshStandardMaterial({ map: load('brick_wall_006', 3, 1), roughness: 0.9 })
  const wall = new THREE.MeshStandardMaterial({ map: load('plastered_wall', 3, 1), color: 0x8ba08a, roughness: 0.9 })

  const rise = house.level - yardPoint(0, 0).y
  put(box(0.62, 0.3, 0.03), new THREE.MeshStandardMaterial({ map: signTexture('ПОДЪЕЗД 3', '#22457a', '#ffffff', 512, 256, 'Oswald') }), 1.72, rise + 2.1, 0.04)

  const fence = plain(0x3f5a3c, 0.85)
  for (let s = -11; s < 14; s += 0.17) if (Math.abs(s) > 2.1) put(box(0.07, 0.5 + (Math.sin(s * 91) + 1) * 0.04, 0.02), fence, s, 0.27, 2.5, Math.sin(s * 37) * 0.06, [s, 2.5])
  for (const [from, to] of [[-11, -2.1], [2.1, 14]]) for (const y of [0.16, 0.42]) put(box(to - from, 0.04, 0.03), fence, (from + to) / 2, y, 2.48)

  const shop: [number, number] = [-13.2, 7.2]
  const angle = 0.42
  const kiosk = (g: THREE.BufferGeometry, m: THREE.Material, s: number, y: number, o: number) => put(g, m, shop[0] + s, y, shop[1] + o, angle, shop)
  const metal = plain(0x3b3632, 0.55, 0.5)
  const trim = plain(0xbdb6a6, 0.8)
  kiosk(box(10, 0.5, 5), plain(0x4b443d, 0.95), 0, 0.2, 0)
  kiosk(box(9.96, 2.3, 4.96), wall, 0, 1.55, 0)
  kiosk(box(9.96, 1.15, 4.96), brick, 0, 3.27, 0)
  kiosk(box(10.06, 0.1, 5.06), trim, 0, 2.7, 0)
  kiosk(box(10.7, 0.16, 5.9), plain(0x5a5048), 0, 3.92, 0.1)
  for (const [w, l, s, o] of [[10.8, 0.06, 0, 3.08], [0.06, 6, -5.4, 0.1], [0.06, 6, 5.4, 0.1]]) kiosk(box(w, 0.3, l), metal, s, 3.95, o)
  for (const s of [-4.9, 4.9]) kiosk(pipe(0.05, 3.7), metal, s, 2, 2.58)
  solid(shop[0], shop[1], 10, 3.9, 5, angle)
  const front = (s: number, y: number, wide: number, tall: number, panes: number) => {
    const at = new THREE.Vector3(s, 0, 2.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
    const p = yardPoint(shop[0], shop[1], y)
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), facing + angle)
    at.applyAxisAngle(new THREE.Vector3(0, 1, 0), facing)
    fronts.push({ matrix: new THREE.Matrix4().compose(p.add(at), turn, new THREE.Vector3(wide, tall, 1)), width: wide, panes, kind: 'food' })
    for (const side of [-1, 1]) {
      kiosk(box(0.09, tall + 0.14, 0.12), trim, s + side * (wide / 2 + 0.02), y, 2.52)
      kiosk(box(wide + 0.12, 0.09, 0.12), trim, s, y + side * (tall / 2 + 0.02), 2.52)
    }
    for (let i = 1; i < panes; i++) kiosk(box(0.06, tall, 0.08), trim, s + (i / panes - 0.5) * wide, y, 2.51)
  }
  front(-2.75, 1.65, 3.6, 1.55, 3)
  front(1.05, 1.65, 1.8, 1.55, 2)
  front(3.35, 1.55, 0.95, 1.9, 1)
  for (const [s, wide] of [[-2.75, 3.6], [1.05, 1.8]]) {
    for (let i = 0; i <= wide / 0.15; i++) kiosk(box(0.014, 1.5, 0.014), iron, s - wide / 2 + i * 0.15, 1.65, 2.62)
    for (const y of [1.05, 1.65, 2.25]) kiosk(box(wide, 0.02, 0.02), iron, s, y, 2.625)
    kiosk(box(wide + 0.3, 0.05, 0.3), trim, s, 0.8, 2.6)
    kiosk(box(wide + 0.4, 0.04, 0.85).rotateX(0.32), new THREE.MeshStandardMaterial({ map: photo('corrugated_iron_02', 'diff'), normalMap: photo('corrugated_iron_02', 'nor'), color: 0x9b5a48, roughness: 0.7 }), s, 2.68, 2.88)
    for (const side of [-1, 1]) kiosk(box(0.03, 0.03, 0.85).rotateX(0.78), iron, s + side * wide * 0.48, 2.45, 2.82)
  }
  for (const side of [-0.52, 0.52]) kiosk(box(0.1, 2.15, 0.12), metal, 3.35 + side, 1.52, 2.53)
  for (const y of [0.52, 1.4, 2.56]) kiosk(box(1.1, 0.1, 0.1), metal, 3.35, y, 2.55)
  kiosk(box(0.04, 0.45, 0.06), trim, 2.98, 1.45, 2.62)
  for (let k = 0; k < 3; k++) kiosk(box(1.7 + k * 0.1, 0.16, 0.9 + k * 0.32), plain(0x7a7268, 0.95), 3.35, 0.38 - k * 0.16, 2.9 + k * 0.16)
  for (const [s, o] of [[2.4, 3.3], [4.3, 3.3]]) kiosk(pipe(0.022, 1.1), iron, s, 0.75, o)
  for (const s of [2.4, 4.3]) kiosk(box(0.04, 0.04, 0.85), iron, s, 1.3, 2.9)
  kiosk(box(5.5, 0.94, 0.14), metal, 0.1, 3.3, 2.58)
  const board = box(5.3, 0.78, 0.1)
  const boardUv = board.getAttribute('uv')
  for (let i = 0; i < 24; i++) if (i < 16 || i > 19) boardUv.setXY(i, 0.01, 0.5)
  const boardMap = signTexture('ПРОДУКТЫ', '#173626', '#f3dfae', 1360, 200)
  kiosk(board, new THREE.MeshStandardMaterial({ map: boardMap, emissiveMap: boardMap, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.6 }), 0.1, 3.3, 2.62)
  for (const s of [-2.2, 0.1, 2.4]) {
    kiosk(box(0.03, 0.03, 0.6).rotateX(-0.3), iron, s, 3.92, 2.95)
    kiosk(new THREE.CylinderGeometry(0.05, 0.13, 0.14, 12, 1, true).rotateX(0.5), iron, s, 3.92, 3.26)
    kiosk(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffdca0, emissiveIntensity: 7 }), s, 3.87, 3.25)
  }
  const note = (text: string, back: string, ink: string, w: number, h: number) => new THREE.MeshStandardMaterial({ map: signTexture(text, back, ink, w, h, 'Oswald'), roughness: 0.8 })
  kiosk(box(0.42, 0.3, 0.02), note('8:00–23:00', '#e8e4d8', '#29405f', 256, 180), 4.35, 1.95, 2.5)
  kiosk(box(0.5, 0.66, 0.02), note('ХЛЕБ', '#a8321f', '#ffe9b0', 256, 338), 4.4, 1.35, 2.5)
  kiosk(box(0.42, 0.56, 0.02), note('МОЛОКО', '#2d5e8c', '#ffffff', 256, 340), -0.35, 1.7, 2.5)
  for (const lean of [-1, 1]) put(box(0.62, 0.95, 0.03).rotateX(lean * 0.24), note('СВЕЖИЙ ХЛЕБ', '#20362b', '#f5e6c0', 256, 392), -7.7, 0.48, 9.9 - lean * 0.12, 0.3, [-7.7, 9.9])

  const till = new THREE.PointLight(0xffd9a0, 14, 11, 1.7)
  till.position.copy(yardPoint(-10.9, 11, 2.5))

  put(pipe(0.05, 2.2), green, -8, 1.1, 13)
  put(pipe(0.05, 2.2), green, -4.4, 1.1, 13)
  put(pipe(0.045, 3.7).rotateZ(Math.PI / 2), green, -6.2, 2.15, 13)
  const carpet = canvas(1024, 640, (g) => {
    g.fillStyle = '#6a0f14'
    g.fillRect(0, 0, 1024, 640)
    const frame = (inset: number, color: string, width: number) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.strokeRect(inset, inset, 1024 - inset * 2, 640 - inset * 2)
    }
    frame(14, '#1c1420', 24)
    frame(40, '#d8a43a', 10)
    frame(78, '#2a1a2c', 50)
    frame(110, '#e2b95c', 6)
    const flower = (x: number, y: number, r: number, petals: number, a: string, b: string) => {
      for (let i = 0; i < petals; i++) {
        g.save()
        g.translate(x, y)
        g.rotate((i / petals) * Math.PI * 2)
        g.fillStyle = i % 2 ? a : b
        g.beginPath()
        g.ellipse(r * 0.6, 0, r * 0.46, r * 0.17, 0, 0, 7)
        g.fill()
        g.restore()
      }
      g.fillStyle = '#f3dfa6'
      g.beginPath()
      g.arc(x, y, r * 0.2, 0, 7)
      g.fill()
    }
    for (let x = 78; x < 1000; x += 62) for (const y of [78, 562]) flower(x, y, 22, 6, '#9c2c24', '#b58f45')
    for (let y = 140; y < 540; y += 62) for (const x of [78, 946]) flower(x, y, 22, 6, '#9c2c24', '#b58f45')
    flower(512, 320, 190, 16, '#cdb87e', '#a8502a')
    flower(512, 320, 104, 12, '#2f5b46', '#f0c35a')
    for (const [x, y] of [[230, 200], [230, 440], [794, 200], [794, 440]]) flower(x, y, 88, 10, '#b58836', '#2f5342')
  })
  carpet.side = THREE.DoubleSide
  const cloth = new THREE.PlaneGeometry(3, 1.75, 24, 8)
  const folds = cloth.getAttribute('position')
  for (let i = 0; i < folds.count; i++) folds.setZ(i, Math.sin(folds.getX(i) * 4) * 0.03 * (1 - folds.getY(i)))
  cloth.computeVertexNormals()
  put(cloth, carpet, -6.2, 1.28, 13.06)

  for (const s of [3.1, 5.7]) for (const lean of [-1, 1]) put(pipe(0.045, 2.6).rotateX(lean * 0.28), plain(0xb0482a, 0.6), s, 1.25, 4.6 + lean * 0.35)
  put(pipe(0.045, 2.8).rotateZ(Math.PI / 2), plain(0xb0482a, 0.6), 4.4, 2.5, 4.6)
  for (const s of [4.05, 4.75]) put(pipe(0.015, 1.9), iron, s, 1.52, 4.6)
  put(box(0.85, 0.05, 0.3), wood, 4.4, 0.56, 4.6)

  solid(7.4, 7, 0.6, 0.9, 0.6)
  const heat = { value: 0 }
  const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.8, 1.15).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: heat },
    vertexShader: 'varying vec2 vUv; varying float vId; void main(){ vUv = uv; vId = float(gl_InstanceID); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uTime; varying vec2 vUv; varying float vId;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 p = vUv; float t = uTime * 1.7 + vId * 9.0;
        float n = noise(vec2(p.x * 5.0 + vId, p.y * 4.0 - t * 2.2)) * 0.6 + noise(vec2(p.x * 11.0, p.y * 9.0 - t * 4.0)) * 0.4;
        float shape = 1.0 - abs(p.x - 0.5 + (n - 0.5) * 0.5 * p.y) * mix(2.6, 7.0, p.y);
        float f = smoothstep(0.0, 0.5, shape - p.y * 0.75 + (n - 0.4) * 0.9) * smoothstep(0.0, 0.08, p.y);
        gl_FragColor = vec4(mix(vec3(2.2, 0.35, 0.04), vec3(4.5, 2.4, 0.7), f * (1.0 - p.y)) * f, f);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), 3)
  for (let i = 0; i < 3; i++) flames.setMatrixAt(i, new THREE.Matrix4().makeRotationY(facing + (i - 1) * 1.05).setPosition(yardPoint(7.4, 7, 0.72)))
  const fire = new THREE.PointLight(0xff7a28, 22, 12, 1.6)
  fire.position.copy(yardPoint(7.4, 7.2, 1.5))

  const animal = (list: [THREE.BufferGeometry, number, number, number, number][]) => mergeGeometries(list.map(([g, x, y, z, color]) => {
    const flat = (g.index ? g.toNonIndexed() : g).translate(x, y, z)
    const tone = new THREE.Color(color)
    const p = flat.getAttribute('position')
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => {
      const k = 0.86 + 0.28 * Math.abs(Math.sin(p.getY(i) * 46 + p.getZ(i) * 30))
      return [tone.r * k, tone.g * k, tone.b * k]
    }).flat(), 3))
    return flat
  }))!
  const ball = (x: number, y: number, z: number) => new THREE.SphereGeometry(1, 16, 12).scale(x, y, z)
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
  fur.defines!.CLEAN = ''
  const cat = new THREE.Mesh(animal([
    [ball(0.1, 0.13, 0.13), 0, 0.12, -0.05, 0xb5662c], [ball(0.075, 0.14, 0.075), 0, 0.2, 0.05, 0xc27434], [ball(0.05, 0.09, 0.03), 0, 0.2, 0.105, 0xe9dcc4],
    [ball(0.07, 0.062, 0.066), 0, 0.37, 0.09, 0xc27434], [ball(0.03, 0.022, 0.025), 0, 0.35, 0.15, 0xe9dcc4], [ball(0.007, 0.006, 0.006), 0, 0.36, 0.175, 0x8a4a44],
    ...[-1, 1].flatMap((k) => [
      [new THREE.ConeGeometry(0.026, 0.06, 4).rotateY(0.8), k * 0.042, 0.44, 0.08, 0xb5662c], [ball(0.011, 0.012, 0.006), k * 0.027, 0.38, 0.148, 0x1d2410],
      [new THREE.CylinderGeometry(0.02, 0.023, 0.2, 8), k * 0.035, 0.1, 0.1, 0xc27434], [ball(0.026, 0.018, 0.036), k * 0.035, 0.015, 0.12, 0xe9dcc4], [ball(0.05, 0.06, 0.09), k * 0.075, 0.06, -0.03, 0xb5662c],
    ] as [THREE.BufferGeometry, number, number, number, number][]),
    [new THREE.TorusGeometry(0.13, 0.019, 8, 18, 2.6).rotateX(Math.PI / 2), 0, 0.022, 0, 0xa85a24],
  ]), fur)
  cat.position.copy(yardPoint(9.1, 6.72, 0.94))
  cat.rotation.y = facing + 0.2
  cat.castShadow = true
  scene.add(cat)

  const cart: [number, number] = [-3.6, 10.2]
  const wagon = (g: THREE.BufferGeometry, m: THREE.Material, s: number, y: number, o: number) => put(g, m, cart[0] + s, y, cart[1] + o, -0.25, cart)
  const boards = [0, 1, 2].map((n) => canvas(1024, 128, (g) => {
    const grain = (count: number, ink: string) => {
      for (let i = 0; i < count; i++) {
        const [x, y, long] = [Math.random() * 1024, Math.random() * 128, 60 + Math.random() * 400]
        g.strokeStyle = ink.replace('%', String(Math.random() * 0.3))
        g.lineWidth = 0.6 + Math.random() * 2
        g.beginPath()
        g.moveTo(x, y)
        g.bezierCurveTo(x + long * 0.3, y + Math.random() * 6 - 3, x + long * 0.6, y + Math.random() * 6 - 3, x + long, y)
        g.stroke()
      }
    }
    g.fillStyle = '#7a5a3c'
    g.fillRect(0, 0, 1024, 128)
    grain(160, 'rgba(38,22,12,%)')
    g.fillStyle = ['#4a6b4c', '#54765a', '#425f45'][n]
    for (let x = 0; x < 1024; x += 4) for (let y = 0; y < 128; y += 4) {
      const wear = Math.sin(x * 0.021 + n * 9) * Math.sin(y * 0.09 + x * 0.008) + Math.random() * 0.9 + (Math.min(y, 124 - y) < 12 ? 0.75 : 0) + (Math.min(x, 1020 - x) < 30 ? 0.7 : 0)
      if (wear < 1.05) g.fillRect(x, y, 4, 4)
    }
    grain(110, 'rgba(14,20,12,%)')
    for (const x of [26, 998]) for (const y of [36, 92]) {
      g.fillStyle = 'rgba(96,48,22,.55)'
      g.fillRect(x - 4, y, 8, 30)
      g.fillStyle = '#2a211c'
      g.beginPath()
      g.arc(x, y, 6, 0, 7)
      g.fill()
    }
  }))
  const rust = plain(0x5a4336, 0.75, 0.45)
  const rubber = plain(0x1b1a19, 0.95)
  for (let i = 0; i < 6; i++) wagon(box(1.9, 0.035, 0.145), boards[i % 3], 0, 0.52, (i - 2.5) * 0.155)
  for (let k = 0; k < 3; k++) {
    for (const o of [-0.475, 0.475]) wagon(box(1.94, 0.118, 0.028), boards[(k + (o > 0 ? 1 : 0)) % 3], 0, 0.605 + k * 0.127, o)
    for (const s of [-0.955, 0.955]) wagon(box(0.92, 0.118, 0.028).rotateY(Math.PI / 2), boards[(k + 2) % 3], s, 0.605 + k * 0.127, 0)
  }
  for (const s of [-0.97, 0.97]) for (const o of [-0.49, 0.49]) {
    wagon(box(0.07, 0.42, 0.012), rust, s - Math.sign(s) * 0.03, 0.73, o + Math.sign(o) * 0.004)
    wagon(box(0.012, 0.42, 0.07), rust, s + Math.sign(s) * 0.004, 0.73, o - Math.sign(o) * 0.03)
    for (const y of [0.6, 0.73, 0.86]) wagon(new THREE.SphereGeometry(0.011, 8, 6), iron, s - Math.sign(s) * 0.03, y, o + Math.sign(o) * 0.012)
  }
  for (const s of [-0.32, 0.32]) for (const o of [-0.495, 0.495]) wagon(box(0.045, 0.42, 0.02), rust, s, 0.72, o)
  for (const o of [-0.3, 0.3]) wagon(box(1.9, 0.06, 0.05), rust, 0, 0.47, o)
  for (const s of [-0.6, 0.15, 0.6]) wagon(box(0.05, 0.04, 0.9), rust, s, 0.45, 0)
  wagon(pipe(0.022, 1.34).rotateX(Math.PI / 2), iron, 0.15, 0.34, 0)
  for (const o of [-0.3, 0.3]) for (const lean of [-0.5, 0.5]) wagon(box(0.035, 0.17, 0.03).rotateZ(lean), rust, 0.15 + lean * 0.12, 0.4, o)
  for (const o of [-0.61, 0.61]) {
    wagon(new THREE.TorusGeometry(0.31, 0.034, 12, 40), rubber, 0.15, 0.34, o)
    wagon(new THREE.CylinderGeometry(0.284, 0.284, 0.045, 36, 1, true).rotateX(Math.PI / 2), rust, 0.15, 0.34, o)
    wagon(new THREE.TorusGeometry(0.278, 0.01, 8, 36), rust, 0.15, 0.34, o + Math.sign(o) * 0.02)
    wagon(pipe(0.042, 0.13).rotateX(Math.PI / 2), iron, 0.15, 0.34, o)
    wagon(pipe(0.022, 0.17).rotateX(Math.PI / 2), rust, 0.15, 0.34, o)
    for (let i = 0; i < 12; i++) wagon(pipe(0.0055, 0.27).translate(0, 0.15, 0).rotateX(i % 2 ? 0.1 : -0.1).rotateZ((i * Math.PI) / 6), rust, 0.15, 0.34, o)
  }
  const shaft = (o: number) => new THREE.CatmullRomCurve3([[-0.7, 0.47, o], [-1.05, 0.5, o], [-1.5, 0.74, o * 0.95], [-1.86, 0.98, o * 0.9], [-1.98, 1, o * 0.9]].map((v) => new THREE.Vector3(...(v as [number, number, number]))))
  for (const o of [-0.33, 0.33]) {
    wagon(new THREE.TubeGeometry(shaft(o), 24, 0.019, 8), rust, 0, 0, 0)
    wagon(box(0.03, 0.46, 0.03), rust, -0.82, 0.24, o)
  }
  wagon(pipe(0.019, 0.6).rotateX(Math.PI / 2), rust, -1.98, 1, 0)
  wagon(pipe(0.027, 0.34).rotateX(Math.PI / 2), rubber, -1.98, 1, 0)
  wagon(pipe(0.013, 0.56).rotateX(Math.PI / 2), rust, -1.5, 0.74, 0)
  const heap = new THREE.PlaneGeometry(1.86, 0.9, 40, 22).rotateX(-Math.PI / 2)
  const bumps = heap.getAttribute('position')
  for (let i = 0; i < bumps.count; i++) {
    const [x, z] = [bumps.getX(i), bumps.getZ(i)]
    bumps.setY(i, 0.29 * Math.sqrt(Math.max(0, 1 - (x / 1.02) ** 2)) * Math.sqrt(Math.max(0, 1 - (z / 0.52) ** 2)) + Math.sin(x * 13 + z * 7) * 0.014 + Math.sin(x * 31 - z * 23) * 0.009)
  }
  heap.computeVertexNormals()
  wagon(heap, new THREE.MeshStandardMaterial({ map: load(LOOK.bare ? 'brown_mud_leaves_01' : 'snow_02', 1.4, 0.7), color: LOOK.bare ? 0xd8c4a2 : 0xffffff, roughness: 0.95 }), 0, 0.73, 0)
  wagon(pipe(0.016, 1.35).rotateZ(1.12).rotateY(0.35), wood, 0.42, 1.14, 0.08)
  wagon(box(0.2, 0.25, 0.012).rotateX(0.3).rotateZ(1.12).rotateY(0.35), rust, 1.05, 0.86, -0.14)

  const snowy = new THREE.MeshStandardMaterial({ normalMap: photo('snow_02', 'nor'), normalScale: new THREE.Vector2(0.45, 0.45), color: 0xf4f7fc, roughness: 0.88, emissive: 0x141a24 })
  snowy.normalMap!.repeat.set(3, 2)
  snowy.defines!.CLEAN = ''
  const lumpy = (geometry: THREE.BufferGeometry, rough: number) => {
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const k = 1 + (Math.sin(x * 17 + y * 11) * Math.sin(z * 13 - y * 7) + Math.sin(x * 41 - z * 29 + y * 37) * 0.45) * rough
      p.setXYZ(i, x * k, y * k, z * k)
    }
    geometry.computeVertexNormals()
    return geometry
  }
  if (!LOOK.bare) {
    for (const [r, s, y, o] of [[0.52, 0, 0.4, 0], [0.37, 0.05, 1.05, 0.02], [0.25, 0.01, 1.53, 0.05]]) put(lumpy(new THREE.SphereGeometry(r, 36, 24), 0.045).scale(1.04, 0.9, 1), snowy, 2.7 + s, y, 9.6 + o)
    put(lumpy(new THREE.SphereGeometry(0.64, 32, 14), 0.07).scale(1, 0.14, 0.95), snowy, 2.7, 0.02, 9.6)
    put(new THREE.ConeGeometry(0.035, 0.26, 10).rotateX(Math.PI / 2 + 0.12), plain(0xd8641a, 0.7), 2.71, 1.52, 9.99)
    for (const k of [-0.08, 0.08]) put(lumpy(new THREE.SphereGeometry(0.028, 8, 6), 0.2), iron, 2.71 + k, 1.6, 9.87)
    for (let k = -2; k <= 2; k++) put(new THREE.SphereGeometry(0.018, 8, 6), iron, 2.71 + k * 0.035, 1.43 + k * k * 0.008, 9.86)
    for (const [y, o] of [[1.17, 10], [1.02, 10], [0.87, 9.97]]) put(lumpy(new THREE.SphereGeometry(0.03, 8, 6), 0.2), iron, 2.74, y, o)
    const bucket = plain(0x6d2a26, 0.45, 0.55)
    const tilt = (g: THREE.BufferGeometry, y: number) => g.translate(0, y, 0).rotateZ(-0.24).rotateX(-0.12)
    put(tilt(new THREE.CylinderGeometry(0.14, 0.19, 0.27, 20), 0.1), bucket, 2.73, 1.66, 9.62)
    put(tilt(new THREE.TorusGeometry(0.19, 0.012, 8, 24).rotateX(Math.PI / 2), -0.025), iron, 2.73, 1.66, 9.62)
    put(tilt(new THREE.TorusGeometry(0.163, 0.007, 8, 24).rotateX(Math.PI / 2), 0.11), iron, 2.73, 1.66, 9.62)
    const wool = plain(0x2f5a46, 1)
    const stripe = plain(0x8c2a22, 1)
    put(new THREE.TorusGeometry(0.215, 0.055, 10, 28).rotateX(Math.PI / 2 + 0.08), wool, 2.71, 1.32, 9.64)
    for (let k = 0; k < 5; k++) put(box(0.11, 0.085, 0.04).rotateZ(0.14).rotateX(-0.24), k % 2 ? stripe : wool, 2.86 + k * 0.012, 1.25 - k * 0.083, 9.87 + k * 0.022)
    const branch = (side: number, points: number[][], r: number) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x * side, y, z)), false, 'catmullrom', 0.1), 12, r, 6), wood, 2.72, 0, 9.62)
    for (const [side, lift] of [[-1, 0], [1, 0.14]]) {
      branch(side, [[0.3, 1.08, 0], [0.55, 1.2 + lift * 0.3, 0.02], [0.74, 1.19 + lift, 0.06], [0.98, 1.34 + lift, 0.05]], 0.022)
      branch(side, [[0.72, 1.19 + lift, 0.06], [0.82, 1.08 + lift, 0.1], [0.94, 1.05 + lift, 0.11]], 0.011)
      branch(side, [[0.53, 1.19 + lift * 0.3, 0.02], [0.6, 1.33 + lift * 0.5, 0], [0.6, 1.44 + lift * 0.6, -0.03]], 0.01)
    }
  }

  const pigeon = (peck: number) => {
    const body = ball(0.052, 0.054, 0.115)
    const p = body.getAttribute('position')
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setXYZ(i, p.getX(i) * (1 + p.getZ(i) * 4), p.getY(i) * (1 + p.getZ(i) * 4) - p.getZ(i) * 0.05, p.getZ(i) * 1.15)
    body.computeVertexNormals()
    const head: [number, number] = peck ? [0.075, 0.175] : [0.235, 0.1]
    const neck = new THREE.Vector3(0, head[0] - 0.13, head[1] - 0.06)
    return animal([
      [body.rotateX(-0.12 + peck * 0.35), 0, 0.125, 0, 0x7d838c],
      [new THREE.CylinderGeometry(0.021, 0.04, neck.length() + 0.02, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), neck.clone().normalize())), 0, 0.13 + neck.y / 2, 0.06 + neck.z / 2, 0x3f6058],
      [ball(0.024, 0.024, 0.028), 0, head[0], head[1], 0x575e69], [new THREE.ConeGeometry(0.007, 0.028, 6).rotateX(Math.PI / 2 + peck * 0.9), 0, head[0] - 0.004 - peck * 0.012, head[1] + 0.034, 0x2c2826],
      [box(0.05, 0.012, 0.09).rotateX(0.1), 0, 0.125 + peck * 0.05, -0.15, 0x3b4048],
      ...[-1, 1].flatMap((k) => [
        [ball(0.014, 0.036, 0.1).rotateX(-0.1 + peck * 0.35), k * 0.047, 0.135, -0.025, 0x969ca5], [box(0.004, 0.045, 0.018), k * 0.061, 0.135, -0.05, 0x2f343b],
        [pipe(0.004, 0.08), k * 0.022, 0.04, 0.005, 0xa8503f], [box(0.02, 0.005, 0.034), k * 0.022, 0.004, 0.014, 0xa8503f], [ball(0.004, 0.004, 0.004), k * 0.021, head[0] + 0.004, head[1] + 0.012, 0xc8641e],
      ] as [THREE.BufferGeometry, number, number, number, number][]),
    ])
  }
  const chance = (n: number) => Math.abs(Math.sin(n * 127.1 + 311.7) * 43758.5) % 1
  const bread = plain(0xc79a5a, 1)
  for (let i = 0; i < 46; i++) put(box(0.022, 0.012, 0.018).rotateY(i * 2.1), bread, -0.9 + Math.cos(i * 2.4) * chance(i) * 0.65, 0.015, 8.6 + Math.sin(i * 2.4) * chance(i) * 0.5)
  const flocks = [0, 1].map((peck) => {
    const flock = new THREE.InstancedMesh(pigeon(peck), fur, 7)
    const home = Array.from({ length: 7 }, (_, i) => {
      const n = i * 2 + peck
      const size = 0.86 + chance(n + 40) * 0.14
      const [angle, far] = [n * 2.4 + chance(n), 0.16 + chance(n + 7) ** 1.6 * 1.25]
      const [s, o] = [-0.9 + Math.cos(angle) * far, 8.6 + Math.sin(angle) * far * 0.75]
      const head = Math.atan2(-0.9 - s, o - 8.6) + facing + (chance(n + 19) - 0.5) * 1.9
      return new THREE.Matrix4().makeRotationY(head).scale(new THREE.Vector3(size, size, size)).setPosition(yardPoint(s, o, 0.018))
    })
    flock.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    home.forEach((m, i) => flock.setMatrixAt(i, m))
    flock.castShadow = flock.receiveShadow = true
    scene.add(flock)
    return { flock, home, peck }
  })
  const dip = new THREE.Matrix4()

  for (const s of [9.6, 14.6]) put(pipe(0.05, 2.3), iron, s, 1.15, 3)
  put(box(5, 0.012, 0.012), iron, 12.1, 2.2, 3)
  const shirt = [[-0.17, -0.62], [0.17, -0.62], [0.17, -0.2], [0.3, -0.3], [0.37, -0.19], [0.18, 0], [0.07, 0], [0, -0.05], [-0.07, 0], [-0.18, 0], [-0.37, -0.19], [-0.3, -0.3], [-0.17, -0.2]]
  const trousers = [[-0.19, 0], [0.19, 0], [0.21, -0.92], [0.06, -0.92], [0, -0.3], [-0.06, -0.92], [-0.21, -0.92]]
  const sheet = [[-0.6, 0], [0.6, 0], [0.6, -1.05], [-0.6, -1.05]]
  const towel = [[-0.24, 0], [0.24, 0], [0.24, -0.8], [-0.24, -0.8]]
  ;([[10.45, sheet, 0xa8a294], [11.45, shirt, 0x6a2420], [12.05, trousers, 0x2d3d52], [12.6, towel, 0x9c7f40], [13.25, shirt, 0x9aa3a0], [13.95, towel, 0x5d7a6a]] as [number, number[][], number][]).forEach(([s, points, color], n) => {
    const wide = Math.max(...points.map((v) => v[0]))
    const long = -Math.min(...points.map((v) => v[1]))
    const fabric = document.createElement('canvas')
    fabric.width = fabric.height = 256
    const f = fabric.getContext('2d')!
    f.fillStyle = f.strokeStyle = `#${color.toString(16).padStart(6, '0')}`
    f.lineJoin = 'round'
    f.lineWidth = 6
    f.beginPath()
    points.forEach(([x, y]) => f.lineTo(((x + wide) / wide / 2) * 244 + 6, (-y / long) * 244 + 6))
    f.closePath()
    f.fill()
    f.stroke()
    f.globalCompositeOperation = 'source-atop'
    f.strokeStyle = 'rgba(0,0,0,.28)'
    f.lineWidth = 3
    f.setLineDash([7, 4])
    f.stroke()
    f.setLineDash([])
    f.fillStyle = 'rgba(255,255,255,.2)'
    if (points === towel) for (const y of [28, 40, 206, 218]) f.fillRect(0, y, 256, 7)
    if (points === sheet) for (let x = 14; x < 256; x += 34) for (let y = 14; y < 256; y += 34) f.fillRect(x, y, 7, 7)
    const print = new THREE.CanvasTexture(fabric)
    print.colorSpace = THREE.SRGBColorSpace
    print.anisotropy = 8
    const linen = new THREE.MeshStandardMaterial({ map: print, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide })
    const cloth = new THREE.PlaneGeometry(wide * 2, long, 24, 10).translate(0, -long / 2, 0)
    const p = cloth.getAttribute('position')
    const normal = cloth.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      const [x, y] = [p.getX(i), p.getY(i)]
      const down = -y / long
      p.setZ(i, Math.sin(x * 15 + n * 2) * 0.045 * down + down * down * 0.05)
      const v = new THREE.Vector3(-Math.cos(x * 15 + n * 2) * 0.67 * down, 0, 1).normalize()
      normal.setXYZ(i, v.x, v.y, v.z)
    }
    put(cloth, linen, s, 2.2, 3)
    for (const side of [-1, 1]) put(box(0.02, 0.07, 0.025), wood, s + side * Math.min(wide * 0.85, 0.5) * (points === shirt ? 0.3 : 1), 2.2, 3)
  })

  const stop: [number, number] = [6.9, 14.4]
  const shelter = (g: THREE.BufferGeometry, m: THREE.Material, s: number, y: number, o: number) => put(g, m, stop[0] + s, y, stop[1] + o, -0.5, stop)
  const mosaic = canvas(1024, 1280, (g) => {
    const plan = document.createElement('canvas')
    plan.width = 128
    plan.height = 160
    const p = plan.getContext('2d', { willReadFrequently: true })!
    p.fillStyle = '#2d5a48'
    p.fillRect(0, 0, 128, 160)
    for (let i = 0; i < 16; i++) {
      p.fillStyle = i % 2 ? '#c8402c' : '#dba63c'
      p.beginPath()
      p.moveTo(64, 160)
      p.arc(64, 160, 190, Math.PI + (i * Math.PI) / 16, Math.PI + ((i + 0.62) * Math.PI) / 16)
      p.fill()
    }
    p.fillStyle = '#e9c25a'
    p.beginPath()
    p.arc(64, 160, 40, 0, 7)
    p.fill()
    p.fillStyle = '#e7e0cb'
    p.beginPath()
    p.moveTo(54, 26)
    p.lineTo(74, 26)
    p.lineTo(74, 56)
    p.lineTo(98, 104)
    p.lineTo(30, 104)
    p.lineTo(54, 56)
    p.fill()
    p.fillStyle = '#2f7fa6'
    p.beginPath()
    p.moveTo(43, 78)
    p.lineTo(85, 78)
    p.lineTo(96, 101)
    p.lineTo(32, 101)
    p.fill()
    p.fillStyle = '#c8402c'
    p.fillRect(50, 20, 28, 7)
    for (const [x, y, r] of [[56, 90, 4], [70, 86, 3], [64, 96, 3]]) {
      p.fillStyle = '#e7e0cb'
      p.beginPath()
      p.arc(x, y, r, 0, 7)
      p.fill()
    }
    const data = p.getImageData(0, 0, 128, 160).data
    g.fillStyle = '#7b7466'
    g.fillRect(0, 0, 1024, 1280)
    for (let y = 0; y < 128; y++) for (let x = 0; x < 102; x++) {
      const i = (Math.floor(y * 1.25) * 128 + Math.floor(x * 1.25)) * 4
      const k = 0.72 + Math.random() * 0.5
      if (Math.random() < 0.015) continue
      g.fillStyle = `rgb(${data[i] * k},${data[i + 1] * k},${data[i + 2] * k})`
      g.fillRect(x * 10 + 1 + Math.random(), y * 10 + 1 + Math.random(), 8, 8)
    }
  })
  const slab = new THREE.MeshStandardMaterial({ map: load('plastered_wall', 1, 1), color: 0xa6cbc4, roughness: 0.9 })
  shelter(box(2, 2.5, 0.22), slab, 0, 1.25, 0)
  shelter(box(1.9, 2.4, 0.02), mosaic, 0, 1.25, 0.12)
  shelter(box(5.2, 0.2, 2.6), slab, 1.9, 2.6, -0.7)
  shelter(box(0.2, 2.5, 2.2), slab, 4.3, 1.25, -0.8)
  shelter(box(3, 0.08, 0.45), wood, 2.4, 0.5, -1.3)
  for (const s of [1.2, 3.6]) shelter(box(0.1, 0.5, 0.4), slab, s, 0.25, -1.3)
  solid(6.9, 14.4, 2, 2.5, 0.4, -0.5)
  shelter(box(1.5, 0.4, 0.05), note('ХИММАШ', '#1f4d86', '#ffffff', 512, 136), 2.4, 2.38, 0.55)
  shelter(box(0.02, 0.86, 0.62), note('РАСПИСАНИЕ', '#ddd8c8', '#2b3440', 256, 356), 4.19, 1.5, -0.04)
  const papers = canvas(1024, 384, (g) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    ;([['#e9e3d2', '#1d2430', 'СНИМУ', 'КВАРТИРУ', 'семья без животных'], ['#e8cf5a', '#2a2216', 'РЕМОНТ', 'ТЕЛЕВИЗОРОВ', 'выезд на дом'], ['#dfe4e6', '#1f3a5c', 'ПРОПАЛ КОТ', 'РЫЖИЙ', 'отзывается на Барсика'], ['#d9745c', '#fff4e0', 'ЁЛКА В ДК', '30 ДЕКАБРЯ', 'начало в 17:00']] as const).forEach(([back, ink, head, big, small], k) => {
      const x = k * 256
      g.fillStyle = back
      g.fillRect(x, 0, 256, 384)
      g.fillStyle = ink
      for (const [text, y, size] of [[head, 70, 50], [big, 140, 46], [small, 212, 24]] as const) {
        g.font = `800 ${size}px "Arial Narrow", Arial, sans-serif`
        g.fillText(text, x + 128, y, 232)
      }
      g.font = '22px "Arial Narrow", Arial, sans-serif'
      for (let i = 0; i < 6; i++) {
        g.fillRect(x + 8 + i * 41, 286, 2, 98)
        g.save()
        g.translate(x + 30 + i * 41, 336)
        g.rotate(-Math.PI / 2)
        g.fillText('3-47-12', 0, 0)
        g.restore()
      }
      g.fillStyle = 'rgba(70,50,30,.16)'
      g.fillRect(x, 260, 256, 124)
    })
  })
  ;[[1.62, -0.5, 0.06], [1.42, -0.92, -0.05], [1.6, -1.34, 0.03], [1.06, -1.3, -0.08]].forEach(([y, o, lean], k) => {
    const sheet = box(0.012, 0.45, 0.3)
    const uv = sheet.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / 4)
    shelter(sheet.rotateX(lean), papers, 4.19, y, o)
  })
  shelter(box(1.3, 0.34, 0.03), note('ОСТАНОВКА «ХИММАШ»', '#e6e0cc', '#1f3b63', 768, 200), 0, 1.9, -0.125)
  shelter(box(0.7, 0.9, 0.02), note('АВТОБУС 33 · 57', '#1f4d86', '#ffffff', 420, 540), 0, 1.15, -0.12)
  const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffb866, emissiveIntensity: 8 })
  shelter(box(0.5, 0.06, 0.16), glow, 2.3, 2.47, -0.6)
  lamps.push({ at: yardPoint(stop[0] + 2.6, stop[1] + 0.2, 2.3), power: 22, reach: 8, tone: [1, 0.74, 0.46] })
  if (!LOOK.bare) {
    const cap = new THREE.BoxGeometry(5.3, 0.16, 2.7, 40, 2, 20)
    const p = cap.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const rim = Math.min(1, (2.65 - Math.abs(x)) * 3 + 0.25, (1.35 - Math.abs(z)) * 3 + 0.25)
      if (y > -0.07) p.setY(i, y * rim + (Math.sin(x * 3.1 + z * 2) * 0.025 + Math.sin(x * 7.7 - z * 5.3) * 0.012) * rim)
    }
    cap.computeVertexNormals()
    shelter(cap, snowy, 1.9, 2.78, -0.7)
  }

  if (LOOK.bare) {
    const curb = plain(0x8a8175, 0.95)
    const tiles = new THREE.MeshStandardMaterial({ map: load('long_white_tiles', 1, 2.3), color: 0xa39482, roughness: 0.9 })
    for (let s = -21.25; s < 22; s += 1.5) {
      put(box(1.5, 0.16, 0.16), curb, s, 0.03, 17.9, 0, [s, 17.9])
      put(box(1.5, 0.07, 3.4), tiles, s, 0.03, 19.7, 0, [s, 19.7])
    }
  }
  const post = plain(0x3a2a20, 0.95)
  for (const [s, o] of [[-17.8, 15.4], [11.6, 8.6], [3.4, 22.8]]) {
    put(pipe(0.17, 8.6, 0.12), post, s, 4.3, o)
    put(box(1.7, 0.1, 0.1), post, s, 7.9, o)
    solid(s, o, 0.34, 8, 0.34)
  }
  put(box(0.1, 0.1, 1.5), iron, 3.4, 7.25, 22)
  put(box(0.3, 0.14, 0.6), iron, 3.4, 7.25, 21.4)
  put(box(0.22, 0.05, 0.46), glow, 3.4, 7.16, 21.4)
  for (const [s, y, o, reach] of [[-17.8, 7.2, 15.4, 1.3], [11.6, 7, 8.6, -1.2]]) {
    put(pipe(0.035, 1.3).rotateZ(Math.PI / 2 - 0.25), iron, s + reach / 2, y, o)
    put(box(0.6, 0.14, 0.3), iron, s + reach, y + 0.15, o)
    put(box(0.46, 0.05, 0.22), glow, s + reach, y + 0.06, o)
  }
  for (const at of [yardPoint(-16.5, 15.4, 7.1), yardPoint(10.4, 8.6, 6.9), yardPoint(3.4, 21.4, 7.1)]) lamps.push({ at, power: 230, reach: 34, tone: [1, 0.62, 0.32] })

  for (const [material, list] of piles) {
    const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => {
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      return g
    })), material)
    mesh.castShadow = !((material as THREE.MeshStandardMaterial).emissiveIntensity > 5)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  await Promise.all(([
    ['Barrel_01', null, [[7.4, 7, 0, 0]]],
    ['wooden_crate_02', null, [[9.1, 6.7, 1.3, 0], [8.95, 6.7, 1.75, 0.45], [-7.4, 12.2, 1.4, 0]]],
    ['painted_wooden_bench', null, [[-3.6, 2.95, 0, 0], [-4.8, 2.95, 0, 0], [3.4, 2.95, 0, 0]]],
    ['old_tyre', null, [[13.2, 6.2, 0.4, 0.3], [6.2, 3.3, 0, 0.3]]],
    ['trashbag', null, [[-8.1, 5.3, 1, 0], [-8.6, 5.6, 2.4, 0], [14, 5.6, 0.3, 0]]],
    ['metal_trash_can', /rust/, [[2.5, 2.7, 0.4, 0], [-7.7, 6.2, 1.2, 0]]],
    ['utility_box_01', null, [[6.6, 0.75, 0, 0]]],
    ['cardboard_box_01', null, [[-8.9, 6.5, 0.6, 0], [9.9, 7.5, 0.4, 0]]],
    ['plastic_crate_01', null, [[-6.6, 11.6, 0.3, 0], [-6.6, 11.6, 0.5, 0.26]]],
    ['wooden_bucket_01', null, [[-2.2, 9.4, 0.8, 0]]],
  ] as [string, RegExp | null, number[][]][]).map(async ([name, only, spots]) => {
    const model = await thing(name, only ?? undefined)
    for (const [s, o, turn, y] of spots) {
      const copy = model.clone()
      copy.position.copy(yardPoint(s, o, y))
      copy.rotation.y = facing + turn
      scene.add(copy)
    }
  }))
  scene.add(flames, fire, till)
  return (time: number) => {
    heat.value = time
    for (const { flock, home, peck } of flocks) {
      home.forEach((m, i) => flock.setMatrixAt(i, dip.makeRotationX(Math.max(0, Math.sin(time * (2.2 + i * 0.23) + i * 2.1 + peck)) ** 6 * (peck ? 0.2 : 0.42)).premultiply(m)))
      flock.instanceMatrix.needsUpdate = true
    }
    fire.intensity = (20 + Math.sin(time * 11) * 3 + Math.sin(time * 23.7) * 3) * (0.2 + 0.8 * night.value)
  }
}
