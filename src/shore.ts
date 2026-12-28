import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import far from './far.json'
import { photo } from './facade'
import { lamps } from './lamps'
import { air, LOOK } from './looks'
import { COURSE, TENTS } from './park'
import { Person } from './person'
import { scatter } from './props'
import west from './botanika.json'
import { aside, height, POND, WATER, within } from './terrain'

type V = [number, number, number]

const QUEST = [[-330, 60], [-400, 160], [-370, 290], [-290, 370], [-260, 480], [-300, 590], [-390, 520], [-420, 390], [-350, 220], [-320, 70]]
const CAMPS: [number, number, number, number, number][] = [
  [-341, 440, 0.5, 1, 2], [-462, 262, 1.4, 2, 3], [-486, 452, 1.7, 0, 1], [-440, 78, 0.9, 1, 1], [-352, 20, 0.7, 2, 0],
  [-322, -262, 0.8, 0, 2], [-196, -402, 0.4, 1, 1], [52, -548, -0.3, 2, 2], [118, -676, -0.9, 0, 1], [-404, -86, 1.2, 1, 1],
]
const VEIL = `
  uniform vec3 uTone, uAway, uToward; uniform vec2 uSunWay; uniform float uHaze;
  vec3 veil(vec3 d){
    float toward = clamp(0.5 + 0.5 * dot(d.xz, uSunWay) / max(length(d.xz), 1e-4), 0.0, 1.0);
    return mix(uAway, uToward, pow(toward, 2.2));
  }
  float haze(float gap){ return 1.0 - exp(-gap * gap * uHaze * uHaze); }`

export function createShore(scene: THREE.Scene, world: RAPIER.World) {
  let seed = 90317
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const canvas = (w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c.getContext('2d')!
  }
  const texture = (g: CanvasRenderingContext2D, color = true) => {
    const t = new THREE.CanvasTexture(g.canvas)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    if (color) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const edges = POND.map((a, i) => [a, POND[(i + 1) % POND.length]])
  const wet = (x: number, z: number) => edges.reduce((odd, [a, b]) => (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd), false)
  const gap = (list: number[][][], x: number, z: number) => Math.sqrt(list.reduce((best, [a, b]) => {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
    const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    return Math.min(best, (a[0] + dx * t - x) ** 2 + (a[1] + dz * t - z) ** 2)
  }, 1e12))
  const isles = far.isles.map((ring) => {
    const mid = [0, 1].map((i) => ring.reduce((s, p) => s + p[i], 0) / ring.length)
    return { ring, mid, wide: Math.max(...ring.map((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]))) }
  })
  const land = (x: number, z: number) => {
    for (const { mid, wide } of isles) {
      const d = Math.hypot(x - mid[0], z - mid[1])
      if (d < wide + 4) return WATER + 0.9 * (1 - (d / (wide + 4)) ** 4)
    }
    return Math.max(height(x, z), WATER + (wet(x, z) ? -0.4 : Math.min(gap(edges, x, z) * 0.045, 9)))
  }

  const veiled = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, options: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({
    uniforms: { ...air, ...uniforms }, vertexShader: `varying vec3 vAt;\n${vertexShader}`, fragmentShader: `varying vec3 vAt;\nuniform vec2 uHour;\n${VEIL}\n${fragmentShader}`, ...options,
  })

  const [bank, faces]: number[][] = [[], []]
  const spots = new Map<string, number>()
  const spot = (x: number, z: number) => {
    const key = `${x},${z}`
    if (!spots.has(key)) {
      spots.set(key, bank.length / 3)
      bank.push(x, land(x, z) + 0.35, z)
    }
    return spots.get(key)!
  }
  for (const [x0, x1, z0, z1, step] of [[-1400, 1400, -1400, 1400, 20], [-2400, -1400, -3400, 1400, 40], [-1400, 1400, -3400, -1400, 40]]) {
    for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) {
      const [cx, cz] = [x + step / 2, z + step / 2]
      if (within(cx, cz, -step / 2) || aside(cx, cz, 340) < (wet(cx, cz) ? 60 : 339) || gap(edges, cx, cz) > (wet(cx, cz) ? step : 380)) continue
      const [a, b, c, d] = [spot(x, z), spot(x, z + step), spot(x + step, z + step), spot(x + step, z)]
      faces.push(a, b, c, a, c, d)
    }
  }
  for (const { ring, mid } of isles) {
    const from = bank.length / 3
    bank.push(mid[0], WATER + 1.1, mid[1])
    for (const k of [0.7, 1]) for (const p of ring) bank.push(mid[0] + (p[0] - mid[0]) * k, WATER + (k < 1 ? 0.9 : -0.1), mid[1] + (p[1] - mid[1]) * k)
    ring.forEach((_, i) => {
      const [j, n] = [(i + 1) % ring.length, ring.length]
      faces.push(from, from + 1 + j, from + 1 + i, from + 1 + i, from + 1 + j, from + 1 + n + i, from + 1 + j, from + 1 + n + j, from + 1 + n + i)
    })
  }
  const slope = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bank, 3)).setIndex(faces)
  slope.computeVertexNormals()
  const shoreland = new THREE.Mesh(slope, veiled({}, `
    varying vec3 vN;
    void main(){ vAt = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, `
    varying vec3 vN;
    void main(){
      vec3 d = vAt - cameraPosition;
      float patchy = 0.86 + 0.1 * sin(vAt.x * 0.071 + sin(vAt.z * 0.043) * 2.0) + 0.08 * sin(vAt.z * 0.13 + vAt.x * 0.05);
      gl_FragColor = vec4(mix(uTone * 1.5 * patchy * (0.8 + 0.2 * abs(vN.y)), veil(d), haze(length(d))), 1.0);
    }`, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }))
  scene.add(shoreland)

  const forest = canvas(1024, 512)
  const twig = (x: number, y: number, a: number, long: number, thick: number, droop: number, tone: string) => {
    if (long < 7) return
    const [nx, ny] = [x + Math.cos(a) * long, y - Math.sin(a) * long]
    forest.strokeStyle = tone
    forest.lineWidth = Math.max(1.6, thick)
    forest.beginPath()
    forest.moveTo(x, y)
    forest.quadraticCurveTo(x + Math.cos(a) * long * 0.5, y - Math.sin(a) * long * 0.5 - 2, nx, ny)
    forest.stroke()
    for (let i = 0; i < 3; i++) twig(nx, ny, a + (rand() - 0.5) * 1.5 - droop * (a > 1.57 ? -0.2 : 0.2), long * (0.62 + rand() * 0.2), thick * 0.62, droop, tone)
  }
  const cell = (n: number, draw: () => void) => {
    forest.save()
    forest.translate(n * 256, 0)
    forest.beginPath()
    forest.rect(2, 0, 252, 512)
    forest.clip()
    draw()
    forest.restore()
  }
  forest.lineCap = 'round'
  cell(0, () => {
    forest.fillStyle = '#2a2a2a'
    forest.fillRect(124, 60, 8, 452)
    for (let i = 0; i < 520; i++) {
      const y = 14 + rand() * 440
      const wide = 8 + ((y - 10) / 440) ** 0.8 * 104 * (0.6 + 0.4 * Math.abs(Math.sin(y * 0.11)))
      const side = rand() < 0.5 ? -1 : 1
      const out = rand() * wide
      forest.strokeStyle = rand() < 0.26 ? '#d8d8d8' : rand() < 0.5 ? '#343434' : '#565656'
      forest.lineWidth = 3 + rand() * 7
      forest.beginPath()
      forest.moveTo(128 + side * out * 0.5, y)
      forest.lineTo(128 + side * out, y + 6 + out * 0.2)
      forest.stroke()
    }
  })
  cell(1, () => {
    forest.fillStyle = '#4a4a4a'
    forest.beginPath()
    forest.moveTo(120, 512)
    forest.lineTo(126, 120)
    forest.lineTo(133, 120)
    forest.lineTo(138, 512)
    forest.fill()
    for (let k = 0; k < 13; k++) {
      const [x, y, r] = [128 + (rand() - 0.5) * 150 * (0.35 + k / 13), 40 + k * 17 + rand() * 10, 26 + rand() * 26]
      for (let i = 0; i < 40; i++) {
        const [a, d] = [rand() * 6.3, Math.sqrt(rand()) * r]
        forest.fillStyle = Math.sin(a) < -0.5 && rand() < 0.5 ? '#cccccc' : rand() < 0.5 ? '#333333' : '#545454'
        forest.beginPath()
        forest.ellipse(x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 0.6, 8, 3.6, (rand() - 0.5) * 1.4, 0, 7)
        forest.fill()
      }
      forest.strokeStyle = '#404040'
      forest.lineWidth = 5
      forest.beginPath()
      forest.moveTo(128, y + 40)
      forest.lineTo(x, y + 6)
      forest.stroke()
    }
  })
  cell(2, () => twig(128, 512, 1.57, 128, 13, 1, '#6e6e6e'))
  cell(3, () => { for (let i = 0; i < 7; i++) twig(104 + i * 8, 512, 0.9 + i * 0.22, 84 + rand() * 40, 7, 0, '#585858') })

  const trees = [...far.trees.filter(([x, z]) => aside(x, z, 40) > 39), ...west.groves]
  const wood = new THREE.InstancedBufferGeometry()
  wood.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, 0, 0, -1, 0, 0, 1, 0, 1, 1, 0, 1, -1], 3))
  wood.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  wood.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(trees.flatMap(([x, z, kind, tall]) => [x, land(x, z) - 0.3, z, tall])), 4))
  wood.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(trees.flatMap(([x, z, kind], i) => [kind ? kind + 1 : Math.abs(x + z) % 2, i % 6.28])), 2))
  wood.instanceCount = trees.length
  const grove = new THREE.Mesh(wood, veiled({ tree: { value: texture(forest, false) } }, `
    attribute vec4 aTree; attribute vec2 aKind; varying vec2 vUv; varying float vHigh;
    void main(){
      float across = position.x + position.z;
      float wide = aTree.w * (aKind.x > 2.5 ? 0.42 : 0.25);
      vec3 p = vec3(position.x * cos(aKind.y) - position.z * sin(aKind.y), 0.0, position.x * sin(aKind.y) + position.z * cos(aKind.y)) * wide;
      vAt = aTree.xyz + vec3(p.x, position.y * aTree.w * (aKind.x > 2.5 ? 0.8 : 1.0), p.z);
      vUv = vec2((aKind.x + 0.5 + across * 0.49) * 0.25, position.y);
      vHigh = position.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
    }`, `
    uniform sampler2D tree; varying vec2 vUv; varying float vHigh;
    void main(){
      vec4 t = texture2D(tree, vUv);
      vec2 size = fwidth(vUv) * vec2(1024.0, 512.0);
      if (t.a * (1.0 + 0.5 * max(0.0, log2(max(size.x, size.y)))) < 0.4) discard;
      vec3 d = vAt - cameraPosition;
      gl_FragColor = vec4(mix(uTone * (0.16 + 0.95 * t.r * t.r) * (0.75 + 0.35 * vHigh), veil(d), haze(length(d))), 1.0);
    }`, { side: THREE.DoubleSide }))
  grove.frustumCulled = false
  scene.add(grove)

  const skyline = canvas(2048, 128)
  for (let x = -20; x < 2048; x += 5 + rand() * 9) {
    const [tall, wide, keen] = [40 + rand() * 60 + Math.sin(x * 0.012) * 16, 7 + rand() * 9, rand()]
    skyline.fillStyle = '#ffffff'
    skyline.beginPath()
    if (keen < 0.6) {
      skyline.moveTo(x - wide, 128)
      skyline.lineTo(x, 128 - tall)
      skyline.lineTo(x + wide, 128)
    } else skyline.ellipse(x, 128 - tall * 0.55, wide * 1.1, tall * 0.4, 0, 0, 7)
    skyline.fill()
  }
  skyline.fillRect(0, 84, 2048, 44)
  const [wall, wallUv, wallFaces]: number[][] = [[], [], []]
  for (const [back, tall] of [[430, 1], [1000, 1.7]]) {
    let arc = 0
    let previous: number[] | null = null
    for (let k = 0; k <= 200; k++) {
      const a = (k / 200) * Math.PI * 2
      const d = [Math.cos(a), Math.sin(a)]
      let reach = 0
      for (let r = 200; r < 2700; r += 40) if (wet(-450 + d[0] * r, -900 + d[1] * r)) reach = r
      const [x, z] = [-450 + d[0] * (reach + back), -900 + d[1] * (reach + back)]
      if (within(x, z, -60) || (z > 900 && x > -700) || aside(x, z, 420) < 419) {
        previous = null
        continue
      }
      const west = Math.max(0, -d[0] * 0.8 + d[1] * 0.2)
      const y = land(x, z) - 3
      const top = y + (17 + west * 26 + 7 * Math.sin(a * 9) * west + 4 * Math.sin(a * 23)) * tall
      if (previous) {
        arc += Math.hypot(x - previous[0], z - previous[1])
        wallFaces.push(...[-2, -1, 0, -1, 1, 0].map((n) => wall.length / 3 + n))
      }
      wall.push(x, y, z, x, top, z)
      wallUv.push(arc / 320, (y - top) / 14 + 1, arc / 320, 1)
      previous = [x, z]
    }
  }
  const curtain = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2)).setIndex(wallFaces)
  const ridge = texture(skyline, false)
  ridge.wrapT = THREE.ClampToEdgeWrapping
  scene.add(new THREE.Mesh(curtain, veiled({ ridge: { value: ridge } }, `
    varying vec2 vUv;
    void main(){ vAt = position; vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, `
    uniform sampler2D ridge; varying vec2 vUv;
    void main(){
      if (vUv.y > 0.34 && texture2D(ridge, vUv).a < 0.4) discard;
      vec3 d = vAt - cameraPosition;
      gl_FragColor = vec4(mix(uTone * 0.3, veil(d), min(haze(length(d)), 0.86)), 1.0);
    }`, { side: THREE.DoubleSide })))

  const [walls, looks, panes]: number[][] = [[], [], []]
  const quad = (pts: V[], shade: number, wide: number, tall: number, mark: number, kind: number) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      walls.push(...pts[k])
      looks.push(shade, kind)
      panes.push(k === 1 || k === 2 ? wide : 0, k > 1 ? tall : 0, mark)
    }
  }
  type Glow = { at: V; size: number; power: number; tone: V }
  const glows: Glow[] = []
  far.houses.forEach(([x, z, w, d, turn, levels], n) => {
    if (x < -560 && aside(x, z, 600) < (levels > 4 ? 560 : 190)) return
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const y = land(x, z) - 0.6
    const [low, tall] = [levels < 3, levels < 3 ? 2.9 + levels * 0.9 : levels * 2.95 + 1.2]
    const at = (u: number, up: number, v: number): V => [x + (u * c - v * s) / 2, y + up, z + (u * s + v * c) / 2]
    const tint = low ? 0.55 + ((n * 37) % 10) * 0.05 : 0.9 + ((n * 53) % 10) * 0.04
    for (const [u0, v0, u1, v1, shade] of [[-w, d, w, d, 1], [w, d, w, -d, 0.82], [w, -d, -w, -d, 1], [-w, -d, -w, d, 0.82]]) {
      quad([at(u0, 0, v0), at(u1, 0, v1), at(u1, tall, v1), at(u0, tall, v0)], tint * shade, Math.hypot(u1 - u0, v1 - v0) / 2, tall, n + u0 * 0.01 + v1 * 0.013, low ? 1 : 2)
    }
    if (low) {
      const [a, b, up] = [w + 0.9, d + 0.9, tall + Math.min(w, d) * 0.38]
      quad([at(-a, tall - 0.2, b), at(a, tall - 0.2, b), at(a, up, 0), at(-a, up, 0)], 1.7, 0, 0, n, 0)
      quad([at(a, tall - 0.2, -b), at(-a, tall - 0.2, -b), at(-a, up, 0), at(a, up, 0)], 1.55, 0, 0, n, 0)
      for (const e of [-1, 1]) quad([at(e * w, tall, d), at(e * w, tall, -d), at(e * w, up, 0), at(e * w, up, 0)], tint * 0.8, 0, 0, n, 0)
      const shore = edges.reduce((best, [p]) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best), POND[0])
      const [dx, dz] = [shore[0] - x, shore[1] - z]
      const [long, reach] = [Math.hypot(dx, dz), Math.max(w, d) / 2 + 0.4]
      if ((n * 7) % 10 < 5 && long < 220) glows.push({ at: [x + (dx / long) * reach, y + 1.9, z + (dz / long) * reach], size: 3.2, power: 0.9 + ((n * 13) % 10) * 0.1, tone: n % 7 ? [1, 0.6, 0.27] : [0.85, 0.88, 1] })
    } else {
      quad([at(-w, tall, d), at(w, tall, d), at(w, tall, -d), at(-w, tall, -d)], 1.6, 0, 0, n, 0)
      if (levels > 17) glows.push({ at: at(0, tall + 2, 0), size: 5, power: 1.3, tone: [1, 0.08, 0.04] })
    }
  })
  const town = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(walls, 3)).setAttribute('aLook', new THREE.Float32BufferAttribute(looks, 2)).setAttribute('aPane', new THREE.Float32BufferAttribute(panes, 3))
  scene.add(new THREE.Mesh(town, veiled({}, `
    attribute vec2 aLook; attribute vec3 aPane; varying vec2 vLook; varying vec3 vPane;
    void main(){ vAt = position; vLook = aLook; vPane = aPane; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, `
    varying vec2 vLook; varying vec3 vPane;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
    void main(){
      vec3 d = vAt - cameraPosition;
      vec3 col = uTone * vLook.x * 0.72;
      float dim = haze(length(d));
      col = mix(col, veil(d), dim);
      if (vLook.y > 0.5) {
        vec2 step2 = vLook.y > 1.5 ? vec2(3.1, 2.95) : vec2(2.7, 3.4);
        vec2 q = vPane.xy / step2;
        vec2 wide = min(fwidth(q), 1.0);
        vec2 f = abs(fract(q) - vec2(0.5, 0.52));
        vec2 cover = clamp((vec2(0.25, 0.23) - f) / max(wide, 0.02) + 0.5, 0.0, 1.0);
        float pane = mix(cover.x * cover.y, 0.22, smoothstep(0.5, 1.0, max(wide.x, wide.y)));
        float dice = hash(vec3(floor(q), floor(vPane.z)));
        float lit = step(dice, (vLook.y > 1.5 ? 0.42 : 0.22) * uHour.y);
        vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(0.8, 0.85, 1.0), step(0.8, fract(dice * 97.0)));
        col += warm * lit * pane * (0.35 + 0.9 * fract(dice * 31.0)) * ${(LOOK.windows * 0.62).toFixed(3)} * (1.0 - dim * 0.8);
      }
      gl_FragColor = vec4(col, 1.0);
    }`, { side: THREE.DoubleSide })))

  far.lamps.filter(([x, z]) => aside(x, z, 60) > 59).forEach(([x, z], i) => glows.push({ at: [x, land(x, z) + 8, z], size: 9, power: 1.5 + (i % 5) * 0.16, tone: i % 9 ? [1, 0.62, 0.3] : [1, 0.86, 0.66] }))
  const halo = new THREE.InstancedBufferGeometry()
  halo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  halo.setIndex([0, 1, 2, 0, 2, 3])
  const shine = (LOOK.windows > 0.5 ? glows : [])
  halo.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(shine.flatMap((g) => [...g.at, g.size])), 4))
  halo.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(shine.flatMap((g) => g.tone.map((c) => c * g.power))), 3))
  halo.instanceCount = shine.length
  const lights = new THREE.Mesh(halo, veiled({}, `
    attribute vec4 aSpot; attribute vec3 aTone; varying vec2 vQ; varying vec3 vTone; varying float vCore;
    void main(){
      vec4 mv = viewMatrix * vec4(aSpot.xyz, 1.0);
      float size = max(aSpot.w, -mv.z * 0.007);
      vCore = max(0.38 / size, 0.11);
      mv.xy += position.xy * size;
      mv.z += 2.0;
      vAt = aSpot.xyz; vQ = position.xy; vTone = aTone;
      gl_Position = projectionMatrix * mv;
    }`, `
    varying vec2 vQ; varying vec3 vTone; varying float vCore;
    void main(){
      float r = length(vQ);
      if (r > 1.0) discard;
      float core = exp(-r * r / (vCore * vCore));
      float ring = 0.045 * pow(1.0 - r, 2.5) + 0.03 * pow(1.0 - r, 6.0);
      gl_FragColor = vec4(vTone * uHour.x * (core * 1.5 + ring) * exp(-haze(length(vAt - cameraPosition)) * 0.65), 1.0);
    }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  lights.frustumCulled = false
  scene.add(lights)

  if (LOOK.bare) return

  const SIZE = 512
  const relief = new Uint8Array(SIZE * SIZE * 4)
  const lattice = (nx: number, ny: number) => {
    const dots = Float32Array.from({ length: nx * ny }, rand)
    return (u: number, v: number) => {
      const [x, y] = [(((u % 1) + 1) % 1) * nx, (((v % 1) + 1) % 1) * ny]
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const [a, b] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
      const at = (p: number, q: number) => dots[(q % ny) * nx + (p % nx)]
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    }
  }
  const [bend, broad, rows, fine, tiny, wide1, wide2] = [lattice(5, 5), lattice(4, 11), lattice(8, 26), lattice(15, 48), lattice(34, 90), lattice(5, 7), lattice(13, 19)]
  const crest = (n: number) => 1 - Math.abs(2 * n - 1)
  const swell = new Float32Array(SIZE * SIZE)
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [u, v] = [i / SIZE, j / SIZE]
    const w = v + (bend(u, v) - 0.5) * 0.09
    swell[j * SIZE + i] = broad(u, w) * 0.4 + crest(rows(u, w)) ** 1.6 * 0.42 * (0.35 + bend(u + 0.4, v)) + crest(fine(u, w)) * 0.13 + tiny(u, w) * 0.07
    relief[(j * SIZE + i) * 4 + 3] = 255 * (wide1(u, v) * 0.68 + wide2(u, v) * 0.32)
  }
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const k = j * SIZE + i
    relief[k * 4] = 255 * swell[k]
    relief[k * 4 + 1] = THREE.MathUtils.clamp(128 + 1500 * (swell[j * SIZE + ((i + 1) % SIZE)] - swell[j * SIZE + ((i + SIZE - 1) % SIZE)]), 0, 255)
    relief[k * 4 + 2] = THREE.MathUtils.clamp(128 + 1500 * (swell[((j + 1) % SIZE) * SIZE + i] - swell[((j + SIZE - 1) % SIZE) * SIZE + i]), 0, 255)
  }
  const waves = new THREE.DataTexture(relief, SIZE, SIZE)
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping
  waves.magFilter = THREE.LinearFilter
  waves.minFilter = THREE.LinearMipmapLinearFilter
  waves.generateMipmaps = true
  waves.anisotropy = 16
  waves.needsUpdate = true

  const hazed = (material: THREE.MeshStandardMaterial, extra: (shader: THREE.WebGLProgramParametersWithUniforms) => void = () => {}, key = 'plain') => {
    material.defines!.CLEAN = ''
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, air)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 placed = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            placed = instanceMatrix * placed;
          #endif
          vAt = (modelMatrix * placed).xyz;`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${VEIL}`)
        .replace('#include <fog_fragment>', `
          vec3 sight = vAt - cameraPosition;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, veil(sight) * 0.5, haze(length(sight) * 1.25));`)
      extra(shader)
    }
    material.customProgramCacheKey = () => `shore-${key}`
    return material
  }

  const pond = scene.children.find((o) => (o as THREE.Mesh).geometry?.type === 'ShapeGeometry' && o.position.y === WATER) as THREE.Mesh
  pond.receiveShadow = true
  pond.material = hazed(new THREE.MeshStandardMaterial({ roughness: 1 }), (shader) => {
    Object.assign(shader.uniforms, { uWaves: { value: waves }, uSnow: { value: photo('snow_02', 'diff') }, uGrain: { value: photo('snow_02', 'nor') } })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWaves, uSnow, uGrain; vec3 gBump; float gBare;')
      .replace('#include <map_fragment>', `
        vec2 p = vAt.xz;
        float gone = length(vAt - cameraPosition);
        vec2 along = vec2(p.x * 0.86 - p.y * 0.51, p.x * 0.51 + p.y * 0.86);
        vec4 near = texture2D(uWaves, along / 11.0);
        vec4 mid = texture2D(uWaves, vec2(along.x * 0.97 + along.y * 0.24, along.y * 0.97 - along.x * 0.24) / 47.0);
        vec4 wide = texture2D(uWaves, along / 290.0);
        float swept = wide.a * 0.62 + mid.a * 0.38;
        gBare = smoothstep(0.575, 0.66, swept + (near.r - 0.5) * 0.22);
        float grit = texture2D(uSnow, p / 2.6).r;
        vec3 crust = vec3(0.79, 0.83, 0.89) * (0.72 + 0.42 * grit) * (0.8 + 0.34 * near.r) * (0.84 + 0.36 * mid.r) * (0.86 + 0.3 * wide.r);
        vec3 glaze = vec3(0.24, 0.31, 0.38) * (0.7 + 0.6 * mid.r) + vec3(0.34) * smoothstep(0.55, 0.75, near.r);
        vec2 q = along / 19.0 + (near.gb - 0.5) * 0.12;
        vec2 seam = abs(fract(q + sin(q.yx * 2.3) * 0.35) - 0.5);
        glaze += vec3(0.4) * (1.0 - smoothstep(0.0, 0.006 + gone * 0.0002, min(seam.x, seam.y))) * (1.0 - smoothstep(30.0, 90.0, gone));
        diffuseColor.rgb = mix(crust, glaze, gBare);
        vec3 grain = texture2D(uGrain, p / 1.9).xyz * 2.0 - 1.0;
        vec2 tilt = (near.gb - 0.5) * 0.95 * (1.0 - smoothstep(60.0, 260.0, gone)) + (mid.gb - 0.5) * 0.7;
        tilt = vec2(tilt.x * 0.86 + tilt.y * 0.51, tilt.y * 0.86 - tilt.x * 0.51);
        gBump = -vec3(tilt.x, 0.0, tilt.y) * mix(1.0, 0.12, gBare) + vec3(grain.x, 0.0, -grain.y) * 0.34 * (1.0 - gBare) * (1.0 - smoothstep(20.0, 90.0, gone));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.3, gBare);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gBump, 0.0)).xyz);')
  }, 'ice')

  const prints = canvas(1024, 1024)
  const lane = (n: number, tone: number, soft: number) => {
    const fade = prints.createLinearGradient(n * 256, 0, n * 256 + 256, 0)
    for (const [at, a] of [[0, 0], [soft, 0.85], [1 - soft, 0.85], [1, 0]]) fade.addColorStop(at, `rgba(${tone},${tone + 9},${tone + 20},${a})`)
    prints.fillStyle = fade
    prints.fillRect(n * 256, 0, 256, 1024)
  }
  lane(0, 176, 0.2)
  for (let y = 0; y < 1024; y += 16) {
    prints.fillStyle = y % 32 ? 'rgba(108,120,146,.5)' : 'rgba(226,232,244,.4)'
    prints.fillRect(84, y, 88, 9)
    prints.fillStyle = 'rgba(96,108,134,.4)'
    prints.fillRect(y % 32 ? 92 : 120, y, 20, 14)
  }
  for (const x of [40, 204]) {
    prints.fillStyle = 'rgba(88,102,130,.85)'
    prints.fillRect(x, 0, 11, 1024)
    prints.fillStyle = 'rgba(245,249,255,.85)'
    prints.fillRect(x + 11, 0, 4, 1024)
  }
  lane(1, 206, 0.3)
  for (const x of [336, 412]) {
    prints.fillStyle = 'rgba(84,98,128,.9)'
    prints.fillRect(x, 0, 15, 1024)
    prints.fillStyle = 'rgba(247,250,255,.9)'
    prints.fillRect(x + 15, 0, 6, 1024)
  }
  const stamp = (x: number, y: number, lean: number, size: number, alpha: number) => {
    for (const shift of [-1024, 0, 1024]) {
      prints.save()
      prints.translate(x, y + shift)
      prints.rotate(lean)
      prints.scale(size, size)
      prints.fillStyle = 'rgba(243,247,255,.5)'
      prints.beginPath()
      prints.ellipse(3, 3, 17, 34, 0, 0, 7)
      prints.fill()
      prints.fillStyle = `rgba(74,86,114,${alpha})`
      prints.beginPath()
      prints.ellipse(0, -9, 13, 19, 0, 0, 7)
      prints.ellipse(0, 19, 10, 12, 0, 0, 7)
      prints.fill()
      prints.restore()
    }
  }
  for (let i = 0; i < 8; i++) stamp(640 + (i % 2 ? 26 : -26) + (rand() - 0.5) * 8, i * 128 + 40, (rand() - 0.5) * 0.25, 1, 0.85)
  lane(3, 186, 0.32)
  for (let i = 0; i < 70; i++) stamp(896 + (rand() + rand() - 1) * 84, i * 14.7, (rand() < 0.5 ? 0 : 3.14) + (rand() - 0.5) * 0.5, 0.86, 0.3 + rand() * 0.3)

  const trails: THREE.BufferGeometry[] = []
  const paths: number[][][] = []
  const trail = (pts: number[][], kind: number, wide: number, lift = 0.03) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    const count = Math.ceil(curve.getLength() / 5)
    const [at, uv, index, normal]: number[][] = [[], [], [], []]
    for (let i = 0; i <= count; i++) {
      const [p, d] = [curve.getPointAt(i / count), curve.getTangentAt(i / count)]
      for (const s of [0, 1]) {
        at.push(p.x + d.z * wide * (0.5 - s), WATER + lift, p.z - d.x * wide * (0.5 - s))
        uv.push((kind + 0.01 + s * 0.98) / 4, ((i / count) * curve.getLength()) / 5.6)
        normal.push(0, 1, 0)
      }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    }
    trails.push(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(index))
    paths.push(...pts.slice(1).map((b, i) => [pts[i], b]))
  }
  trail([[-300, 170], [-352, 250], [-436, 256], [-520, 330], [-590, 300], [-655, 330]], 0, 1.3)
  trail([[-243, -118], [-300, -170], [-316, -256], [-300, -420], [-216, -560], [-60, -640], [96, -684], [150, -760], [140, -880]], 0, 1.3)
  trail([[-316, -256], [-430, -330], [-560, -520], [-700, -760], [-880, -980], [-1080, -1100]], 0, 1.3)
  trail([[-404, -78], [-470, -30], [-590, 60], [-730, 120]], 0, 1.3, 0.034)
  trail([[-262, -112], [-330, -130], [-398, -90], [-446, 70], [-470, 250], [-494, 446], [-500, 560], [-470, 590]], 1, 1.7, 0.036)
  trail([[8, -452], [40, -520], [20, -700], [-80, -900], [-300, -1040], [-440, -960]], 1, 1.7, 0.036)
  trail([[-210, -440], [-420, -600], [-470, -690], [-640, -800], [-1000, -860]], 1, 1.7, 0.032)
  trail([[-300, 172], [-322, 260], [-338, 430]], 2, 1.2, 0.04)
  trail([[-338, 446], [-400, 452], [-480, 452]], 2, 1.2, 0.04)
  trail([[-372, 148], [-430, 210], [-458, 254]], 3, 1.5, 0.04)
  trail([[-392, 84], [-416, 82], [-436, 80]], 3, 1.4, 0.04)
  trail([[-332, -2], [-344, 10], [-352, 16]], 3, 1.4, 0.04)
  trail([[-104, -352], [-150, -376], [-192, -400]], 3, 1.4, 0.04)
  trail([[62, -452], [58, -500], [54, -542]], 3, 1.4, 0.04)
  trail([[190, -640], [160, -660], [124, -674]], 3, 1.4, 0.04)
  trail([[-244, -126], [-280, -190], [-318, -254]], 3, 1.5, 0.038)

  const patch = canvas(512, 512)
  const base = patch.createRadialGradient(256, 256, 40, 256, 256, 250)
  for (const [at, a] of [[0, 0.8], [0.55, 0.55], [1, 0]]) base.addColorStop(at, `rgba(186,196,210,${a})`)
  patch.fillStyle = base
  patch.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 620; i++) {
    const [a, r] = [rand() * 6.3, rand() ** 0.75 * 236]
    patch.save()
    patch.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r)
    patch.rotate(rand() * 6.3)
    patch.fillStyle = `rgba(82,94,122,${(0.2 + rand() * 0.4) * (1 - r / 260)})`
    patch.beginPath()
    patch.ellipse(0, 0, 3.6, 8, 0, 0, 7)
    patch.fill()
    patch.restore()
  }

  const colors: Record<string, THREE.Color> = {}
  const solids: THREE.BufferGeometry[] = []
  const cloth: THREE.BufferGeometry[] = []
  const bright: THREE.BufferGeometry[] = []
  const trodden: THREE.BufferGeometry[] = []
  const place = (x: number, z: number, yaw = 0, y = WATER) => {
    const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    const put = (geometry: THREE.BufferGeometry, tint: number, list = solids) => {
      const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(frame)
      const c = (colors[tint] ??= new THREE.Color(tint))
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
      list.push(g)
    }
    return {
      put,
      point: (px: number, py: number, pz: number) => new THREE.Vector3(px, py, pz).applyMatrix4(frame),
      box: (w: number, h: number, d: number, px: number, py: number, pz: number, tint: number, rx = 0, ry = 0, rz = 0) => put(new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(px, py, pz)), tint),
      bar: (from: V, to: V, r: number, tint: number, sides = 6, r1 = r, list = solids) => {
        const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
        put(new THREE.CylinderGeometry(r1, r, a.distanceTo(b), sides).applyMatrix4(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1))), tint, list)
      },
      solid: (w: number, h: number, d: number, py: number) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y + py, z).setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw))),
    }
  }

  const [weave, inner] = [canvas(2048, 512), canvas(2048, 512)]
  for (const [n, [a, b, glow]] of ([['#c8521c', '#8a3412', '#ff9a4a'], ['#2a66a4', '#1b4470', '#8fc0ff'], ['#3f6d3a', '#28492a', '#d8ea8a'], ['#39424c', '#232a32', '#000000']] as const).entries()) for (const part of [0, 1]) {
    const x = (n * 2 + part) * 256
    weave.fillStyle = a
    weave.fillRect(x, 0, 256, 512)
    weave.fillStyle = b
    weave.fillRect(x, 400, 256, 112)
    for (let i = 0; i < 500; i++) {
      weave.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.04)'
      weave.fillRect(x + rand() * 236, rand() * 512, 20, 1 + rand() * 2)
    }
    const light = inner.createRadialGradient(x + 128, 330, 10, x + 128, 330, 300)
    light.addColorStop(0, glow)
    light.addColorStop(0.4, n === 3 ? '#000000' : `${glow}b0`)
    light.addColorStop(1, n === 3 ? '#000000' : `${glow}30`)
    inner.fillStyle = '#000000'
    inner.fillRect(x, 0, 256, 512)
    inner.fillStyle = light
    inner.fillRect(x, 0, 256, 512)
    const shadow = inner.createLinearGradient(0, 400, 0, 512)
    shadow.addColorStop(0, 'rgba(0,0,0,.15)')
    shadow.addColorStop(1, 'rgba(0,0,0,.85)')
    inner.fillStyle = shadow
    inner.fillRect(x, 400, 256, 112)
    for (const g of [weave, inner]) {
      g.strokeStyle = 'rgba(0,0,0,.6)'
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(x + 6, 6)
      g.lineTo(x + 250, 506)
      g.moveTo(x + 250, 6)
      g.lineTo(x + 6, 506)
      g.stroke()
      g.strokeRect(x + 3, 3, 250, 506)
      g.fillStyle = '#111111'
      g.beginPath()
      g.arc(x + 128, 256, 9, 0, 7)
      g.fill()
      if (part) {
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(x + 62, 500)
        g.quadraticCurveTo(x + 60, 110, x + 130, 104)
        g.quadraticCurveTo(x + 196, 110, x + 194, 500)
        g.stroke()
        g.fillStyle = 'rgba(20,18,16,.75)'
        g.fillRect(x + 98, 170, 62, 58)
      }
    }
    if (!part && n < 3) {
      inner.fillStyle = 'rgba(10,6,4,.62)'
      inner.beginPath()
      inner.ellipse(x + 150, 288, 21, 26, 0, 0, 7)
      inner.ellipse(x + 154, 372, 44, 66, 0.12, 0, 7)
      inner.ellipse(x + 116, 420, 50, 22, 0.2, 0, 7)
      inner.fill()
      inner.lineWidth = 4
      inner.strokeStyle = 'rgba(10,6,4,.62)'
      inner.beginPath()
      inner.moveTo(x + 130, 372)
      inner.lineTo(x + 78, 350)
      inner.lineTo(x + 66, 470)
      inner.stroke()
    }
  }
  const tent = (x: number, z: number, yaw: number, kind: number) => {
    const p = place(x, z, yaw)
    const [w, h] = [1.02, 1.95]
    for (const a of [0, 1, 2, 3]) {
      const side = new THREE.PlaneGeometry(2 * w, h, 6, 6)
      const [at, uv] = [side.getAttribute('position'), side.getAttribute('uv')]
      for (let i = 0; i < at.count; i++) {
        const [u, v] = [Math.abs(at.getX(i) / w), Math.abs(at.getY(i) / (h / 2))]
        at.setZ(i, w + 0.34 * (1 - u) * (1 - v) - 0.05 * Math.sin(u * 3.14))
        uv.setXY(i, (kind * 2 + (a ? 0 : 1) + 0.01 + uv.getX(i) * 0.98) / 8, uv.getY(i))
      }
      side.computeVertexNormals()
      p.put(side.translate(0, h / 2, 0).rotateY((a * Math.PI) / 2), 0xffffff, cloth)
      const [sx, sz] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][a]
      p.bar([sx * w, 0, sz * w], [sx * w, h, sz * w], 0.018, 0x15171a, 5)
      p.bar([sx * w, h * 0.55, sz * w], [sx * (w + 1.2), 0, sz * (w + 1.2)], 0.006, 0xd8d8d0, 3)
      p.put(new THREE.SphereGeometry(1, 9, 4, 0, 6.3, 0, 1.57).scale(1.15, 0.2, 0.3).translate(0, -0.03, 1.2).rotateY((a * Math.PI) / 2 + (a ? 0 : 0.5)), 0xc9d4e2)
    }
    const roof = new THREE.ConeGeometry(w * 1.43, 0.3, 4, 3).rotateY(Math.PI / 4).translate(0, h + 0.15, 0).toNonIndexed()
    const uv = roof.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (kind * 2 + 0.1 + uv.getX(i) * 0.8) / 8, 0.72 + uv.getY(i) * 0.2)
    p.put(roof, 0xffffff, cloth)
    p.solid(2.1, 2, 2.1, 1)
    if (kind < 3) lamps.push({ at: p.point(0, 1.1, 0), power: 30, reach: 9, tone: [[1, 0.56, 0.26], [0.62, 0.78, 1], [0.9, 0.9, 0.5]][kind] as V })
  }
  const hole = (x: number, z: number) => {
    const p = place(x, z)
    p.put(new THREE.CircleGeometry(0.11, 12).rotateX(-Math.PI / 2).translate(0, 0.05, 0), 0x05080c)
    p.put(new THREE.TorusGeometry(0.2, 0.085, 5, 12).rotateX(Math.PI / 2).scale(1, 0.8, 1).translate(0, 0.02, 0), 0xb4c0ce)
  }
  const rod = (x: number, z: number, yaw: number) => {
    const p = place(x, z, yaw)
    p.box(0.03, 0.18, 0.12, 0, 0.09, 0.3, 0xb98250)
    p.bar([0, 0.16, 0.4], [0, 0.42, -0.02], 0.007, 0xc8301f, 4)
    p.bar([0, 0.42, -0.02], [0, 0.03, 0], 0.003, 0xe4e2dc, 3)
  }
  const sledge = (x: number, z: number, yaw: number, tint: number, load: boolean) => {
    const p = place(x, z, yaw)
    const g = new THREE.BoxGeometry(0.62, 0.26, 1.5, 1, 1, 7)
    const at = g.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const k = Math.max(0, at.getZ(i) - 0.35)
      at.setXYZ(i, at.getX(i) * (at.getY(i) > 0 ? 1 : 0.8) * (1 - k * 0.4), at.getY(i) + k * 0.36 + 0.14, at.getZ(i))
    }
    g.computeVertexNormals()
    p.put(g, tint)
    p.bar([-0.2, 0.36, 0.75], [0, 0.04, 1.9], 0.008, 0xd8c23a, 4)
    p.bar([0.2, 0.36, 0.75], [0, 0.04, 1.9], 0.008, 0xd8c23a, 4)
    if (!load) return
    p.box(0.44, 0.3, 0.36, 0, 0.42, -0.4, 0x3f6f9c)
    p.box(0.46, 0.05, 0.38, 0, 0.59, -0.4, 0xd8dee4)
    p.bar([-0.22, 0.36, 0.05], [0.22, 0.36, 0.05], 0.13, 0x4b5a34, 8)
    p.bar([0.12, 0.3, -0.6], [0.1, 0.42, 0.8], 0.02, 0x2459a8, 5)
  }
  const drill = (x: number, z: number) => {
    const p = place(x, z)
    p.bar([0, -0.05, 0], [0.05, 1.05, 0], 0.018, 0x2459a8)
    for (let i = 0; i < 9; i++) p.put(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 8).rotateX(0.3).translate(i * 0.0025, 0.04 + i * 0.055, 0), 0x2459a8)
    p.bar([0.05, 1.05, 0], [0.22, 1.05, 0], 0.014, 0x15171a)
    p.bar([0.22, 1.05, 0], [0.24, 1.32, 0], 0.016, 0x15171a)
  }
  const mobile = (x: number, z: number, yaw: number) => {
    const p = place(x, z, yaw)
    const hood = new THREE.Shape([[-1.35, 0.42], [-1.4, 0.72], [-0.2, 0.74], [0.1, 0.98], [0.42, 1], [1.12, 0.72], [1.22, 0.5], [1, 0.34], [-1.2, 0.34]].map(([a, b]) => new THREE.Vector2(a, b)))
    p.put(new THREE.ExtrudeGeometry(hood, { depth: 0.56, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 }).translate(0, 0, -0.28).rotateY(-Math.PI / 2), 0xb8741c)
    p.box(0.44, 0.16, 1.15, 0, 0.82, -0.72, 0x17181a)
    p.box(0.42, 0.34, 0.12, 0, 0.98, -1.3, 0x17181a, -0.2)
    p.box(0.52, 0.32, 1.9, 0, 0.18, -0.55, 0x111214)
    for (let i = 0; i < 9; i++) p.box(0.54, 0.35, 0.04, 0, 0.18, -1.42 + i * 0.21, 0x202225)
    for (const z0 of [-1.48, 0.4]) p.bar([-0.26, 0.19, z0], [0.26, 0.19, z0], 0.17, 0x111214, 12)
    for (const s of [-0.42, 0.42]) {
      p.box(0.13, 0.03, 1.15, s, 0.04, 1, 0x2a2d31)
      p.box(0.13, 0.03, 0.4, s, 0.12, 1.72, 0x2a2d31, -0.45)
      p.bar([s, 0.06, 0.95], [s * 0.6, 0.55, 0.75], 0.03, 0x3a3e43)
      p.bar([s * 0.2, 1.02, 0.12], [s * 1.02, 1.18, -0.1], 0.018, 0x17181a)
      p.box(0.2, 0.05, 1, s * 0.94, 0.28, -0.4, 0x202225)
    }
    p.box(0.6, 0.34, 0.03, 0, 1.13, 0.36, 0x39424c, -0.75)
    p.put(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12).rotateX(Math.PI / 2 - 0.2).translate(0, 0.78, 1.1), 0xe4e2dc)
    p.put(new THREE.SphereGeometry(1, 8, 3, 0, 6.3, 0, 1.57).scale(0.24, 0.06, 0.5).translate(0, 0.9, -0.8), 0xc9d4e2)
    p.solid(0.9, 1.1, 2.7, 0.55)
  }
  const fisher = (x: number, z: number, yaw: number, look: number) => {
    const p = place(x, z, yaw)
    p.box(0.5, 0.36, 0.32, 0, 0.2, 0, 0x6d3a24)
    p.box(0.54, 0.05, 0.36, 0, 0.4, 0, 0x17181a)
    const [near, distant] = [new Person(look, scene), new THREE.Group()]
    near.group.rotation.y = yaw
    near.animate(0.4, 0)
    near.group.position.y = -0.46
    for (const side of ['L', 'R']) {
      near.group.getObjectByName(`Bip01_${side}_Thigh`)!.rotateZ(1.45)
      near.group.getObjectByName(`Bip01_${side}_Calf`)!.rotateZ(-1.5)
    }
    const [body, dark] = [new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 1 })]
    const shape = (g: THREE.BufferGeometry, m: THREE.Material) => distant.add(new THREE.Mesh(g, m))
    shape(new THREE.CapsuleGeometry(0.21, 0.36, 3, 8).rotateX(0.2).translate(0, 0.78, 0), body)
    shape(new THREE.SphereGeometry(0.13, 8, 6).translate(0, 1.22, 0.08), dark)
    for (const s of [-0.12, 0.12]) shape(new THREE.CapsuleGeometry(0.09, 0.3, 2, 6).rotateX(1.5).translate(s, 0.5, 0.26), dark)
    for (const s of [-0.12, 0.12]) shape(new THREE.CapsuleGeometry(0.075, 0.3, 2, 6).translate(s, 0.24, 0.46), dark)
    distant.rotation.y = yaw
    const lod = new THREE.LOD()
    lod.position.set(x, WATER, z)
    lod.addLevel(near.group, 0).addLevel(distant, 55).addLevel(new THREE.Object3D(), 420)
    scene.add(lod)
  }

  for (const spot of TENTS) tent(...spot)
  CAMPS.forEach(([x, z, yaw, kind, size], n) => {
    const p = place(x, z, yaw)
    const at = (px: number, pz: number): [number, number] => {
      const q = p.point(px, 0, pz)
      return [q.x, q.z]
    }
    trodden.push(new THREE.PlaneGeometry(13 + size * 3, 13 + size * 3).rotateX(-Math.PI / 2).rotateY(n * 1.3).translate(x, WATER + 0.025, z))
    if (size) tent(...at(0, 0), yaw + 0.4, kind)
    if (size > 1) tent(...at(-5.2, -1.8), yaw - 0.3, (kind + 1) % 3)
    if (size > 2) tent(...at(4.9, -3.4), yaw + 1.1, 3)
    for (const [hx, hz] of [[2.6, 2.9], [3.7, 1.8], [-2.2, 3.4], [-3.4, 1.6], [1.1, 5.2], [5.6, 0.4]]) hole(...at(hx, hz))
    rod(...at(2.6, 2.9), yaw + 3.14)
    rod(...at(-2.2, 3.4), yaw + 2.7)
    drill(...at(3.3, 3.1))
    sledge(...at(-3.1, -2.9), yaw + n, n % 2 ? 0x2a5a2c : 0xa3301e, true)
    if (n % 3 === 0) mobile(...at(5.6, 4.2), yaw + 0.7)
    const lamp = place(...at(1.7, 2.6))
    lamp.bar([0, 0, 0], [0, 0.2, 0], 0.06, 0x17181a, 8)
    lamp.bar([0, 0.05, 0], [0, 0.17, 0], 0.066, 0xffd9a0, 8, 0.066, bright)
    lamps.push({ at: lamp.point(0, 1.3, 0), power: 24, reach: 7, tone: [1, 0.74, 0.46] })
    if (n < 5) fisher(...at(2.6, 3.7), yaw + 3.14, [9, 5, 9, 5, 9][n])
  })
  for (const [x, z, yaw] of [[-300, 178, 1], [-252, -120, 0.4], [150, -752, 2]]) sledge(x, z, yaw, 0x2a5a2c, false)

  const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 }
  const show = (list: THREE.BufferGeometry[], material: THREE.Material, shadow = false) => {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, material)
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  show(trails, hazed(new THREE.MeshStandardMaterial({ map: texture(prints), ...flat })))
  show(trodden, hazed(new THREE.MeshStandardMaterial({ map: texture(patch), ...flat })))
  show(solids, hazed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })), true)
  show(cloth, hazed(new THREE.MeshStandardMaterial({ map: texture(weave), emissiveMap: texture(inner), emissive: 0xffffff, emissiveIntensity: LOOK.lamps ? 0.42 : 0.05, side: THREE.DoubleSide, roughness: 0.8 })), true)
  show(bright, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.6, 2.6, 2.6) }))

  const ridgeShape = new THREE.PlaneGeometry(2, 2, 9, 7).rotateX(-Math.PI / 2)
  const dune = ridgeShape.getAttribute('position')
  for (let i = 0; i < dune.count; i++) {
    const [u, v] = [dune.getX(i), dune.getZ(i)]
    const wind = u < 0.35 ? (u + 1) / 1.35 : 1 - THREE.MathUtils.smoothstep(u, 0.35, 1)
    const bow = u + v * v * 0.35
    dune.setXYZ(i, bow, wind ** 1.5 * Math.max(0, 1 - v * v) ** 1.5 - 0.05 - (Math.abs(u) > 0.99 || Math.abs(v) > 0.99 ? 0.25 : 0), v * (1 - 0.2 * u))
  }
  ridgeShape.computeVertexNormals()
  const route = QUEST.map((a, i) => [a, QUEST[(i + 1) % QUEST.length]])
  const course = COURSE.slice(1).map((b, i) => [COURSE[i], b])
  const drifts: THREE.Matrix4[] = []
  for (let i = 0; drifts.length < 620 && i < 9000; i++) {
    const [x, z] = i % 3 ? [-560 + rand() * 390, -330 + rand() * 900] : [-330 + rand() * 560, -860 + rand() * 520]
    const size = 1 + rand() ** 2 * 2.6
    if (Math.sin(x * 0.05 + z * 0.031) + Math.sin(z * 0.083 - x * 0.021) < rand() * 1.4 - 0.5) continue
    if (!wet(x, z) || height(x, z) > WATER - 0.5 || gap(edges, x, z) < 3 + size || gap(route, x, z) < 13 + size || gap(course, x, z) < 4 + size || gap(paths, x, z) < 2 + size) continue
    if ([...CAMPS, ...TENTS].some((c) => Math.hypot(c[0] - x, c[1] - z) < 12) || Math.hypot(x + 237, z + 162) < 34) continue
    drifts.push(new THREE.Matrix4().compose(new THREE.Vector3(x, WATER, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.54 + (rand() - 0.5) * 0.5), new THREE.Vector3(size, 0.1 + size * 0.075 + rand() * 0.06, size * (0.9 + rand() * 1.1))))
  }
  scatter(scene, ridgeShape, hazed(new THREE.MeshStandardMaterial({ color: new THREE.Color(1.3, 1.36, 1.46), map: photo('snow_02', 'diff'), normalMap: photo('snow_02', 'nor'), roughness: 0.95 })), drifts, false, 230)
}
