import * as THREE from 'three'
import { pools } from './batch'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

export const BAY = 3.048
export const FLOOR = 2.9
const NEAR = 78
const CELLS = 8
type Tone = [number, number, number]
export type Cell = { kind: string; m: THREE.Matrix4; tint: number[]; wall: number; seam: number; accent: number[]; room: number; along: number; seed: number }
export const cells: Cell[] = []

const WALL = 0
const PANE = 1
const PAINT = 2
const ACCENT = 3
const SHEET = 4
const BULB = 5
const FAR_PANE = 6
const FRAME = 7
const PLATE = 8
export const GLYPHS = ' 0123456789АБВЕГк/-'
const DRESS = 150
const DRESSING = ['pipe', 'block', 'unit', 'plate']

function rooms() {
  const c = document.createElement('canvas')
  c.width = c.height = 2048
  const g = c.getContext('2d')!
  const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)]
  for (let n = 0; n < CELLS * CELLS; n++) {
    g.save()
    g.translate((n % CELLS) * 256, Math.floor(n / CELLS) * 256)
    g.beginPath()
    g.rect(0, 0, 256, 256)
    g.clip()
    if (n < 32) {
      const [hue, warm] = pick([[34, 30], [40, 34], [44, 26], [28, 32], [36, 20], [48, 22], [205, 18], [330, 14], [110, 14], [45, 10]])
      const screen = n === 7 || n === 23
      const wall = g.createRadialGradient(128, screen ? 150 : 60, 8, 128, 100, 220)
      wall.addColorStop(0, screen ? 'hsl(214 62% 62%)' : `hsl(${hue} ${warm}% 66%)`)
      wall.addColorStop(1, screen ? 'hsl(224 50% 9%)' : `hsl(${hue} ${warm}% 24%)`)
      g.fillStyle = wall
      g.fillRect(0, 0, 256, 256)
      g.fillStyle = `hsl(${hue} ${warm}% 24% / .12)`
      if (n % 2) for (let x = 0; x < 256; x += 12) g.fillRect(x, 0, 5, 256)
      g.fillStyle = `hsl(${hue} 14% 84% / ${screen ? 0.08 : 0.5})`
      g.fillRect(0, 0, 256, 34)
      const left = 34 + Math.random() * 90
      const wood = `hsl(${20 + Math.random() * 14} ${16 + Math.random() * 20}% ${14 + Math.random() * 26}%)`
      if (screen) {
        g.fillStyle = '#10131c'
        g.fillRect(74, 108, 112, 70)
        g.fillStyle = '#bcd6ff'
        g.fillRect(79, 113, 102, 60)
        g.fillStyle = 'rgba(40,80,170,.55)'
        for (let i = 0; i < 5; i++) g.fillRect(79 + Math.random() * 70, 126 + Math.random() * 30, 12 + Math.random() * 26, 47)
      } else if (n === 15 || n === 31) {
        for (let i = 0; i < 5; i++) {
          g.fillStyle = `hsl(140 26% ${15 + i * 2}%)`
          g.beginPath()
          g.moveTo(128, 70 + i * 24)
          g.lineTo(98 - i * 11, 122 + i * 28)
          g.lineTo(158 + i * 11, 122 + i * 28)
          g.fill()
        }
        for (let i = 0; i < 46; i++) {
          const k = Math.random()
          g.fillStyle = pick(['#fff0b8', '#ff9a7a', '#9ed0ff', '#ffd84a'])
          g.fillRect(126 + (Math.random() - 0.5) * 130 * k, 80 + k * 150, 5, 5)
        }
      } else if (n % 8 === 0) {
        g.fillStyle = '#58302c'
        g.fillRect(60, 88, 136, 72)
        g.strokeStyle = '#94764e'
        g.lineWidth = 5
        g.strokeRect(69, 97, 118, 54)
        for (let i = 0; i < 3; i++) {
          g.fillStyle = '#94764e'
          g.beginPath()
          g.ellipse(94 + i * 34, 124, 10, 15, 0, 0, 7)
          g.fill()
        }
      } else if (n % 8 === 2 || n % 8 === 6) {
        g.fillStyle = wood
        g.fillRect(left, 70, 104, 186)
        g.fillStyle = 'rgba(0,0,0,.35)'
        for (const x of [0, 51, 102]) g.fillRect(left + x, 70, 2, 186)
        g.fillStyle = 'rgba(255,240,210,.6)'
        for (const x of [45, 57]) g.fillRect(left + x, 150, 3, 16)
      } else if (n % 8 === 3) {
        g.fillStyle = `hsl(${pick([38, 150, 205, 20])} 16% 62%)`
        g.fillRect(20, 62, 216, 58)
        g.fillRect(20, 176, 216, 80)
        g.fillStyle = 'rgba(0,0,0,.28)'
        for (let x = 20; x < 240; x += 43) g.fillRect(x, 62, 2, 58)
        g.fillRect(20, 118, 216, 4)
        g.fillRect(20, 172, 216, 5)
      } else if (n % 8 === 4 || n === 25) {
        g.fillStyle = wood
        g.fillRect(70, 86, 74, 54)
        g.fillStyle = `hsl(${Math.random() * 360} 16% 58%)`
        g.fillRect(76, 92, 62, 42)
        g.fillStyle = `hsl(${Math.random() * 360} 14% 30%)`
        g.fillRect(36, 186, 180, 70)
      } else {
        g.fillStyle = wood
        g.fillRect(left, 78, 92, 178)
        g.fillStyle = 'rgba(20,10,5,.6)'
        for (let i = 0; i < 4; i++) g.fillRect(left + 6, 88 + i * 34, 80, 26)
        for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) {
          g.fillStyle = `hsl(${350 + Math.random() * 60} 18% ${22 + Math.random() * 26}%)`
          g.fillRect(left + 8 + k * 8.6, 94 + i * 34 + Math.random() * 6, 6, 20)
        }
      }
      if (!screen) {
        const x = 128 + (n % 3 - 1) * 26
        g.fillStyle = '#4a3420'
        g.fillRect(x - 2, 30, 4, 22)
        const lamp = g.createRadialGradient(x, 60, 3, x, 60, 62)
        lamp.addColorStop(0, '#fffbe6')
        lamp.addColorStop(n % 2 ? 0.1 : 0.17, '#ffeebb')
        lamp.addColorStop(n % 2 ? 0.16 : 0.23, 'rgba(255,225,160,.3)')
        lamp.addColorStop(1, 'rgba(255,225,160,0)')
        g.fillStyle = lamp
        g.fillRect(x - 88, 0, 176, 140)
      }
    } else if (n === 32) {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '700 56px "Arial Narrow", Arial, sans-serif'
      g.fillStyle = '#fff'
      ;[...GLYPHS].forEach((letter, i) => g.fillText(letter, (i % 5) * 51.2 + 25.6, Math.floor(i / 5) * 64 + 34, 46))
    } else if (n === 33 || n === 38) {
      g.lineJoin = 'round'
      g.textAlign = 'center'
      g.font = 'italic 700 92px "Marker Felt", Arial, sans-serif'
      const lines = n === 33 ? ['ХИММ', 'АШ 96'] : ['ЛЕНА +', 'САША']
      lines.forEach((text, i) => {
        g.lineWidth = 13
        g.strokeStyle = n === 33 ? '#23262e' : '#a5382c'
        g.strokeText(text, 128, 108 + i * 104, 236)
        if (n === 33) {
          g.fillStyle = '#8fa9b8'
          g.fillText(text, 128, 108 + i * 104, 236)
        }
      })
    } else if (n === 34 || n === 36) {
      g.restore()
      g.save()
      g.translate((n % CELLS) * 256, Math.floor(n / CELLS) * 256)
      g.beginPath()
      g.rect(0, 0, 512, 256)
      g.clip()
      const [sky, ray, dark, light] = n === 34 ? ['#7f9cab', '#c9b27c', '#8c4a3c', '#e2dccb'] : ['#a8785c', '#d3b780', '#3f5a66', '#d9d0bb']
      g.fillStyle = sky
      g.fillRect(8, 8, 496, 240)
      g.fillStyle = ray
      for (let i = 0; i < 13; i++) {
        const a = -Math.PI * (i / 12) - 0.06
        g.beginPath()
        g.moveTo(256, 236)
        g.lineTo(256 + Math.cos(a) * 520, 236 + Math.sin(a) * 520)
        g.lineTo(256 + Math.cos(a + 0.13) * 520, 236 + Math.sin(a + 0.13) * 520)
        g.fill()
      }
      g.beginPath()
      g.arc(256, 236, 74, Math.PI, 0)
      g.fill()
      g.fillStyle = dark
      if (n === 34) {
        g.beginPath()
        ;[[0, 256], [0, 196], [70, 168], [130, 200], [206, 150], [272, 204], [350, 160], [430, 206], [512, 176], [512, 256]].forEach(([x, y]) => g.lineTo(x, y))
        g.fill()
        g.fillStyle = light
        g.font = '700 58px Arial, sans-serif'
        g.textAlign = 'center'
        g.fillText('МИРУ МИР', 256, 244, 420)
        for (const [x, y, size] of [[150, 84, 1], [344, 62, 0.8], [250, 48, 0.6]]) {
          g.beginPath()
          g.moveTo(x - 60 * size, y - 26 * size)
          g.quadraticCurveTo(x - 20 * size, y - 30 * size, x, y)
          g.quadraticCurveTo(x + 24 * size, y - 44 * size, x + 66 * size, y - 40 * size)
          g.quadraticCurveTo(x + 34 * size, y - 8 * size, x + 30 * size, y + 10 * size)
          g.quadraticCurveTo(x, y + 26 * size, x - 34 * size, y + 14 * size)
          g.quadraticCurveTo(x - 20 * size, y, x - 60 * size, y - 26 * size)
          g.fill()
        }
      } else {
        for (const [x, w, h] of [[20, 130, 60], [150, 90, 88], [240, 120, 52], [360, 130, 76], [60, 14, 170], [100, 14, 150], [390, 16, 186], [440, 12, 140]]) g.fillRect(x, 248 - h, w, h)
        g.fillStyle = light
        for (let x = 34; x < 480; x += 26) g.fillRect(x, 212, 14, 16)
        g.lineWidth = 9
        g.strokeStyle = light
        for (const [x, y] of [[67, 66], [397, 50]]) {
          g.beginPath()
          g.moveTo(x, y)
          g.bezierCurveTo(x + 24, y - 30, x + 50, y + 14, x + 88, y - 22)
          g.stroke()
        }
      }
    } else if (n > 39) {
      const drape = (x0: number, x1: number, y0: number, y1: number, h: number, s: number, l: number, alpha: number) => {
        for (let x = x0; x < x1; x += 2) {
          const fold = 0.72 + 0.28 * Math.sin(x * 0.36 + Math.sin(x * 0.11 + n) * 2.2)
          g.fillStyle = `hsl(${h} ${s}% ${l * fold}% / ${alpha})`
          g.clearRect(x, y0, 2, y1 - y0)
          g.fillRect(x, y0, 2, y1 - y0)
        }
      }
      const plan = ['TLR', 'L', 'T', 'B', 'WT', 'TRp', 'b', 'k', 'l', 'Lw', 'C', 'TLRg', 'S', 'tR', 'Ts', 'wT', 'R', 'bL', 'kp', 'Wl', 'Tb', 'LRc', 'Sg', 'Lp'][n - 40]
      const [h, s, l] = [[12, 24, 50], [350, 18, 46], [130, 12, 44], [38, 30, 58], [28, 28, 46], [205, 16, 50], [48, 22, 64], [20, 14, 66], [270, 10, 48], [42, 10, 72]][(n * 7) % 10]
      const wide = 40 + ((n * 37) % 34)
      if (plan.includes('T')) drape(0, 256, 0, 256, 42, 14, 46, 0.5)
      if (plan.includes('t')) drape(0, 150, 0, 256, 42, 14, 46, 0.5)
      if (plan.includes('w')) {
        g.fillStyle = '#2c211a'
        g.fillRect(166, 40, 90, 216)
        g.fillStyle = '#1a130f'
        g.fillRect(209, 48, 3, 208)
        g.fillStyle = '#4a3a2c'
        g.fillRect(186, 14, 46, 26)
      }
      if (plan.includes('l')) {
        const glow = g.createRadialGradient(186, 118, 6, 186, 118, 84)
        glow.addColorStop(0, 'rgba(190,140,70,.45)')
        glow.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = glow
        g.fillRect(100, 30, 156, 180)
        g.fillStyle = '#3a2a1e'
        g.fillRect(184, 130, 4, 126)
        g.fillStyle = '#ffe2ae'
        g.beginPath()
        ;[[168, 94], [204, 94], [216, 134], [156, 134]].forEach(([x, y]) => g.lineTo(x, y))
        g.fill()
      }
      if (plan.includes('L')) drape(0, wide, 0, 256, h, s, l, 0.96)
      if (plan.includes('R')) drape(256 - wide, 256, 0, 256, h, s, l, 0.96)
      if (plan.includes('W')) drape(0, 150, 0, 256, h, s, l, 0.96)
      if (plan.includes('C')) {
        drape(0, 121, 0, 256, h, s, l, 0.96)
        drape(136, 256, 0, 256, h, s, l, 0.96)
      }
      if (plan.includes('k')) {
        drape(0, 256, 0, 46, h, s, l, 0.96)
        drape(0, 256, 140, 256, 44, 8, 50, 0.6)
      }
      if (plan.includes('S')) {
        g.fillStyle = `hsl(${h} ${s}% ${l}% / .96)`
        g.fillRect(0, 0, 256, 118)
        g.fillStyle = 'rgba(40,30,24,.5)'
        g.fillRect(0, 112, 256, 6)
      }
      if (/[Bb]/.test(plan)) for (let y = 0; y < (plan.includes('B') ? 256 : 120); y += 9) {
        g.fillStyle = `hsl(40 8% ${54 + (y % 27)}% / .96)`
        g.fillRect(0, y, 256, 6)
      }
      if (plan.includes('g')) for (let i = 0; i < 34; i++) {
        const x = 6 + (i / 33) * 244
        const y = 26 + Math.abs(Math.sin((i / 33) * Math.PI * 3)) * 40
        g.fillStyle = ['#fff2b0', '#ffb08a', '#b8dcff', '#d8ffc0'][i % 4]
        g.beginPath()
        g.arc(x, y, 5, 0, 7)
        g.fill()
      }
      if (plan.includes('s')) {
        g.fillStyle = '#ffdc8c'
        g.beginPath()
        for (let i = 0; i < 10; i++) g.lineTo(128 + Math.sin((i / 10) * Math.PI * 2) * (i % 2 ? 17 : 42), 92 - Math.cos((i / 10) * Math.PI * 2) * (i % 2 ? 17 : 42))
        g.fill()
      }
      if (plan.includes('c')) {
        g.fillStyle = '#17130f'
        g.beginPath()
        g.ellipse(120, 232, 20, 28, 0, 0, 7)
        g.ellipse(120, 196, 14, 13, 0, 0, 7)
        g.fill()
        for (const x of [109, 124]) g.fillRect(x, 178, 7, 14)
        g.fillRect(136, 246, 34, 6)
      }
      if (plan.includes('p')) for (let i = 0; i < 1 + (n % 3); i++) {
        const x = 70 + i * 52 + ((n * 13) % 20)
        g.fillStyle = ['#6a4434', '#7d7a74', '#4a5560'][(i + n) % 3]
        g.fillRect(x - 9, 230, 18, 26)
        g.strokeStyle = '#34462c'
        g.lineWidth = 4
        for (let k = 0; k < 7; k++) {
          g.beginPath()
          g.moveTo(x, 232)
          g.quadraticCurveTo(x + (k - 3) * 5, 206, x + (k - 3) * (7 + i * 2), 192 + Math.abs(k - 3) * 9 - i * 14)
          g.stroke()
        }
      }
    }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.onUpdate = () => { c.width = c.height = 0 }
  return t
}

function stains() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 210; i++) {
    const [x, y] = [Math.random() * 1024, Math.random() < 0.6 ? Math.random() * 40 : Math.random() * 900]
    const [long, wide] = [40 + Math.random() ** 2 * 460, 3 + Math.random() * 12]
    const ink = Math.random() < 0.4 ? '122,66,34' : '52,42,36'
    for (let k = 1; k <= 4; k++) {
      const drip = g.createLinearGradient(0, y, 0, y + long * (1.2 - k * 0.2))
      drip.addColorStop(0, `rgba(${ink},0)`)
      drip.addColorStop(0.08, `rgba(${ink},${0.03 + Math.random() * 0.06})`)
      drip.addColorStop(1, `rgba(${ink},0)`)
      g.fillStyle = drip
      g.fillRect(x - (wide * (5 - k)) / 4, y, (wide * (5 - k)) / 2, long)
    }
  }
  for (let i = 0; i < 260; i++) {
    const [x, y, r] = [Math.random() * 1024, Math.random() ** 2 * 1024, 12 + Math.random() * 60]
    const blot = g.createRadialGradient(x, y, 0, x, y, r)
    blot.addColorStop(0, `rgba(48,38,32,${Math.random() * 0.1})`)
    blot.addColorStop(1, 'rgba(48,38,32,0)')
    g.fillStyle = blot
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

async function layers(part: 'diff' | 'nor') {
  const names = ['concrete_wall_008', 'brick_wall_003', 'brick_wall_006', 'worn_plaster_wall', 'corrugated_iron_02']
  const data = new Uint8Array(1024 * 1024 * 4 * names.length)
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d', { willReadFrequently: true })!
  for (const [i, name] of names.entries()) {
    const image = await new THREE.ImageLoader().loadAsync(`${import.meta.env.BASE_URL}tex/${name}_${part}.${part === 'diff' ? 'webp' : 'jpg'}`)
    g.drawImage(image, 0, 0, 1024, 1024)
    const pixels = g.getImageData(0, 0, 1024, 1024).data
    if (part === 'diff' && name === 'brick_wall_006') for (let k = 0; k < pixels.length; k += 4) {
      const grey = pixels[k] * 0.3 + pixels[k + 1] * 0.59 + pixels[k + 2] * 0.11
      for (const [channel, warm] of [1.08, 1.02, 0.94].entries()) pixels[k + channel] = (grey + (pixels[k + channel] - grey) * 0.6) * warm
    }
    data.set(pixels, i * 1024 * 1024 * 4)
  }
  const t = new THREE.DataArrayTexture(data, 1024, 1024, names.length)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (part === 'diff') t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  t.onUpdate = () => { t.image.data = null as unknown as Uint8Array<ArrayBuffer>; t.onUpdate = null }
  return t
}

const sheets = new Map<string, THREE.Texture[]>()
export function photo(name: string, part: 'diff' | 'nor') {
  const url = `${import.meta.env.BASE_URL}tex/${name}_${part}.${part === 'diff' ? 'webp' : 'jpg'}`
  if (!sheets.has(url)) sheets.set(url, [new THREE.TextureLoader().load(url, () => sheets.get(url)!.forEach((copy) => { copy.needsUpdate = true }))])
  const t = sheets.get(url)![0].clone()
  sheets.get(url)!.push(t)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  if (part === 'diff') t.colorSpace = THREE.SRGBColorSpace
  return t
}

const loader = new GLTFLoader()
export async function thing(name: string, only?: RegExp) {
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}things/${name}/${name}.gltf`)
  const group = new THREE.Group()
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || (only && !only.test(o.name))) return
    const mesh = new THREE.Mesh(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
  const box = new THREE.Box3().setFromObject(group)
  const middle = box.getCenter(new THREE.Vector3())
  for (const mesh of group.children as THREE.Mesh[]) mesh.geometry.translate(-middle.x, -box.min.y, -middle.z)
  return group
}

const DARK: Tone = [0.09, 0.075, 0.065]
const OPENINGS: Record<string, [number, number, number]> = { window: [1.75, 0.82, 1.5], cooler: [1.75, 0.82, 1.5], grille: [1.75, 0.82, 1.5], kitchen: [1.3, 0.82, 1.5], stair: [1.25, 0.3, 1.2] }
const BALCONIES = ['bars', 'sheet', 'planks', 'barsWash', 'sheetWash', 'sheetGlazed', 'planksGlazed']

function module(kind: string, fine: boolean) {
  const list: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry, role: number, x: number, y: number, z: number, tone: Tone = [1, 1, 1]) => {
    const flat = (g.index ? g.toNonIndexed() : g).translate(x, y, z)
    const count = flat.getAttribute('position').count
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tone).flat(), 3))
    flat.setAttribute('aRole', new THREE.Float32BufferAttribute(new Float32Array(count).fill(role), 1))
    list.push(flat)
  }
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
  const plane = (w: number, h: number) => new THREE.PlaneGeometry(w, h)
  const balcony = BALCONIES.includes(kind)
  const hole = balcony ? [2.05, 0.1, 2.2] : OPENINGS[kind]
  if (kind === 'pipe') put(new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true), ACCENT, 0, 0, 0)
  if (kind === 'block') put(box(1, 1, 1), ACCENT, 0, 0, 0)
  if (kind === 'plate') {
    put(box(1, 1, 0.03), PAINT, 0, 0, 0, [0.3, 0.3, 0.3])
    put(plane(1, 1), PLATE, 0, 0, 0.017)
  }
  if (!DRESSING.includes(kind) && (!hole || !fine)) put(plane(BAY, FLOOR), WALL, 0, FLOOR / 2, 0)
  if (hole) {
    const [w, y0, h] = hole
    if (!fine) {
      if (!kind.endsWith('Glazed')) put(plane(w, h), FAR_PANE, 0, y0 + h / 2, 0.02)
    } else {
      const deep = 0.2
      const side = (BAY - w) / 2
      for (const s of [-1, 1]) {
        put(plane(side, FLOOR), WALL, s * (w / 2 + side / 2), FLOOR / 2, 0)
        put(plane(deep, h).rotateY(-s * Math.PI / 2), WALL, s * w / 2, y0 + h / 2, -deep / 2)
      }
      put(plane(w, y0), WALL, 0, y0 / 2, 0)
      put(plane(w, FLOOR - y0 - h), WALL, 0, (FLOOR + y0 + h) / 2, 0)
      put(plane(w, deep).rotateX(Math.PI / 2), WALL, 0, y0 + h, -deep / 2)
      put(plane(w, deep).rotateX(-Math.PI / 2), WALL, 0, y0, -deep / 2)
      put(plane(w, h), PANE, 0, y0 + h / 2, -deep + 0.02)
      const bar = (x: number, y: number, bw: number, bh: number) => put(box(bw, bh, 0.07), FRAME, x, y, -deep + 0.05)
      for (const s of [-1, 1]) bar(s * (w / 2 - 0.035), y0 + h / 2, 0.07, h)
      for (const y of [y0 + 0.035, y0 + h - 0.035]) bar(0, y, w, 0.07)
      if (balcony) {
        bar(-0.3, y0 + h / 2, 0.09, h)
        bar(0.35, y0 + 0.72, 1.25, 0.09)
        put(box(1.2, 0.64, 0.05), FRAME, 0.36, y0 + 0.36, -deep + 0.05)
      } else {
        bar(w * 0.14, y0 + h / 2, 0.07, h)
        bar(-w * 0.18, y0 + h * 0.7, w * 0.64, 0.055)
        put(box(w + 0.16, 0.035, 0.2), PAINT, 0, y0 - 0.01, 0.05, [0.42, 0.42, 0.4])
      }
    }
  }
  if (balcony) {
    const [out, wide] = [1.05, BAY - 0.16]
    const edge = out - 0.03
    put(box(wide, 0.15, out), PAINT, 0, 0.02, out / 2, [0.34, 0.31, 0.28])
    if (!fine) {
      put(plane(wide, 0.98), kind.startsWith('sheet') ? SHEET : ACCENT, 0, 0.6, edge)
      for (const s of [-1, 1]) put(plane(out, 0.98).rotateY(s * Math.PI / 2), ACCENT, s * wide / 2, 0.6, out / 2)
      if (kind.endsWith('Glazed')) {
        put(plane(wide, 1.55), FAR_PANE, 0, 1.87, edge)
        for (const s of [-1, 1]) put(plane(out, 1.55).rotateY(s * Math.PI / 2), FAR_PANE, s * wide / 2, 1.87, out / 2)
        put(box(wide + 0.1, 0.05, out + 0.1), PAINT, 0, 2.67, out / 2, [0.3, 0.26, 0.23])
      }
    } else {
      const rail = (g: THREE.BufferGeometry, x: number, y: number, z: number) => put(g, PAINT, x, y, z, DARK)
      rail(box(wide, 0.05, 0.06), 0, 1.1, edge)
      for (const s of [-1, 1]) {
        rail(box(0.05, 0.05, out), s * wide / 2, 1.1, out / 2)
        rail(box(0.05, 1.05, 0.05), s * wide / 2, 0.57, edge)
      }
      if (kind.startsWith('bars')) {
        rail(box(wide, 0.03, 0.03), 0, 0.16, edge)
        for (let i = 1; i < 24; i++) rail(box(0.018, 0.95, 0.018), (i / 24 - 0.5) * wide, 0.62, edge)
        for (const s of [-1, 1]) for (let i = 1; i < 8; i++) rail(box(0.018, 1, 0.018), s * wide / 2, 0.58, (i / 8) * out)
      } else for (const [w, d, x, z] of [[wide, 0.03, 0, edge], [0.03, out, -wide / 2, out / 2], [0.03, out, wide / 2, out / 2]]) {
        if (kind.startsWith('sheet')) put(box(w, 0.95, d), SHEET, x, 0.6, z)
        else for (let i = 0; i < 7; i++) {
          const k = 0.78 + ((i * 37) % 10) * 0.04
          put(box(w, 0.125, d), ACCENT, x, 0.2 + i * 0.137, z, [k, k, k])
        }
      }
      if (kind.endsWith('Glazed')) {
        for (const [w, d, x, z, turn, parts] of [[wide, 0, 0, edge, 0, 5], [out, 1, -wide / 2, out / 2, -Math.PI / 2, 2], [out, 1, wide / 2, out / 2, Math.PI / 2, 2]]) {
          put(plane(w, 1.5).rotateY(turn), PANE, x, 1.88, z)
          for (let i = 0; i <= parts; i++) put(box(0.055, 1.5, 0.055), FRAME, x + (d ? 0 : (i / parts - 0.5) * w), 1.88, z + (d ? (i / parts - 0.5) * w : 0))
          for (const y of [1.16, 2.2, 2.62]) put(d ? box(0.05, 0.045, w) : box(w, 0.045, 0.05), FRAME, x, y, z)
        }
        put(box(wide + 0.12, 0.05, out + 0.12), PAINT, 0, 2.67, out / 2, [0.3, 0.26, 0.23])
      } else {
        for (const [x, y, w, h, tone] of [[-1.05, 0.62, 0.5, 0.95, [0.3, 0.2, 0.12]], [0.95, 0.5, 0.6, 0.7, [0.16, 0.2, 0.22]], [1.1, 1.05, 0.35, 0.4, [0.42, 0.33, 0.2]]] as [number, number, number, number, Tone][]) put(box(w, h, 0.4), PAINT, x, y, 0.35, tone)
        if (kind.endsWith('Wash')) {
          for (const s of [-1, 1]) rail(box(0.02, 0.02, 0.35), s * wide * 0.46, 1.74, edge + 0.1)
          rail(box(wide * 0.94, 0.01, 0.01), 0, 1.74, edge + 0.16)
          for (const [x, w, h, tone] of [[-1.05, 0.62, 0.85, [0.5, 0.47, 0.4]], [-0.42, 0.34, 0.6, [0.34, 0.07, 0.06]], [0.12, 0.6, 0.72, [0.46, 0.44, 0.42]], [0.72, 0.4, 0.66, [0.13, 0.19, 0.27]], [1.15, 0.3, 0.5, [0.5, 0.38, 0.17]]] as [number, number, number, Tone][]) {
            const cloth = new THREE.PlaneGeometry(w, h, 8, 3)
            const p = cloth.getAttribute('position')
            for (let i = 0; i < p.count; i++) {
              const down = 0.5 - p.getY(i) / h
              p.setXYZ(i, p.getX(i) * (1 - down * 0.12), p.getY(i) + (1 - down) * Math.cos(p.getX(i) * 12 / w) * 0.012, Math.sin(p.getX(i) * 22 + x * 9) * 0.035 * down)
            }
            cloth.computeVertexNormals()
            const rear = cloth.clone().rotateY(Math.PI)
            put(cloth, PAINT, x, 1.74 - h / 2, edge + 0.165, tone)
            put(rear, PAINT, x, 1.74 - h / 2, edge + 0.155, tone)
          }
        }
      }
    }
  }
  if ((kind === 'cooler' || kind === 'unit') && fine) {
    put(box(0.8, 0.55, 0.3), PAINT, 1.02, 0.42, 0.24, [0.5, 0.49, 0.45])
    put(new THREE.CircleGeometry(0.21, 20), PAINT, 0.92, 0.42, 0.395, [0.05, 0.05, 0.05])
    for (const r of [0.07, 0.14, 0.21]) put(new THREE.TorusGeometry(r, 0.007, 4, 20), PAINT, 0.92, 0.42, 0.4, [0.42, 0.41, 0.38])
    for (let i = 0; i < 3; i++) put(box(0.42, 0.008, 0.008).rotateZ(i * 1.047), PAINT, 0.92, 0.42, 0.402, [0.42, 0.41, 0.38])
    for (let i = 0; i < 6; i++) put(box(0.17, 0.012, 0.01), PAINT, 1.29, 0.27 + i * 0.06, 0.393, [0.2, 0.2, 0.19])
    for (const s of [-0.28, 0.28]) put(box(0.04, 0.04, 0.4), PAINT, 1.02 + s, 0.12, 0.2, DARK)
    put(box(0.05, 0.9, 0.04), PAINT, 1.36, 0.95, 0.03, [0.5, 0.49, 0.45])
  }
  if (kind === 'grille' && fine) {
    const [w, y0, h] = OPENINGS.grille
    const [x, y] = [-w / 2 + 0.05, y0 + 0.04]
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * (Math.PI / 2)
      const long = Math.min(w / Math.max(Math.cos(a), 0.001), h / Math.max(Math.sin(a), 0.001)) - 0.08
      put(box(long, 0.018, 0.018).translate(long / 2, 0, 0).rotateZ(a), PAINT, x, y, 0.02, DARK)
    }
    for (const r of [0.45, 0.85]) put(new THREE.TorusGeometry(r, 0.009, 4, 14, Math.PI / 2), PAINT, x, y, 0.02, DARK)
  }
  if (kind === 'grille' || kind === 'door') put(box(BAY, 0.045, 0.045), PAINT, 0, FLOOR - 0.13, 0.12, [0.45, 0.29, 0.07])
  if (kind === 'stair' || kind === 'door') for (const s of [-1, 1]) {
    put(new THREE.CylinderGeometry(0.055, 0.055, FLOOR, fine ? 10 : 4, 1, true), PAINT, s * (BAY / 2 - 0.1), FLOOR / 2, 0.08, [0.2, 0.15, 0.12])
    if (fine) put(box(0.17, 0.05, 0.13), PAINT, s * (BAY / 2 - 0.1), 1.2, 0.06, [0.12, 0.09, 0.07])
  }
  if (kind === 'door') {
    const low = -0.7
    for (const s of [-1, 1]) put(box(0.5, 2.8, 0.1), ACCENT, s * 1.1, low + 1.4, 0.05)
    put(box(1.7, 0.48, 0.1), ACCENT, 0, low + 2.56, 0.05)
    put(box(1.7, 2.32, 0.04), PAINT, 0, low + 1.16, 0.02, [0.05, 0.035, 0.03])
    for (const [x, w] of [[-0.27, 1.1], [0.57, 0.5]]) {
      put(box(w, 2.24, 0.05), PAINT, x, low + 1.15, 0.05, [0.17, 0.09, 0.055])
      if (fine) for (const [y, h] of [[0.62, 0.9], [1.66, 0.96]]) {
        put(box(w - 0.18, h, 0.02), PAINT, x, low + y, 0.08, [0.14, 0.072, 0.045])
        for (const s of [-1, 1]) put(box(0.02, h, 0.03), PAINT, x + s * (w / 2 - 0.09), low + y, 0.085, [0.22, 0.12, 0.075])
        for (const s of [-1, 1]) put(box(w - 0.18, 0.02, 0.03), PAINT, x, low + y + s * h / 2, 0.085, [0.22, 0.12, 0.075])
      }
    }
    put(box(3, 0.13, 1.5), PAINT, 0, low + 2.98, 0.75, [0.22, 0.19, 0.17])
    put(box(3.06, 0.05, 1.56), PAINT, 0, low + 3.06, 0.75, [0.12, 0.08, 0.07])
    put(new THREE.SphereGeometry(0.09, fine ? 14 : 5, fine ? 10 : 4), BULB, 0, low + 2.62, 0.2)
    if (fine) {
      put(box(0.035, 0.36, 0.05), PAINT, 0.16, low + 1.12, 0.11, [0.55, 0.52, 0.46])
      put(box(0.16, 0.25, 0.04), PAINT, 0.57, low + 1.45, 0.1, [0.4, 0.42, 0.43])
      for (let i = 0; i < 9; i++) put(box(0.026, 0.026, 0.02), PAINT, 0.53 + (i % 3) * 0.04, low + 1.39 + Math.floor(i / 3) * 0.04, 0.12, [0.05, 0.06, 0.07])
      put(box(0.09, 0.03, 0.02), PAINT, 0.57, low + 1.53, 0.12, [0.03, 0.1, 0.05])
      for (const [x, y, w, h, tone] of [[-1.12, 1.55, 0.21, 0.29, [0.62, 0.6, 0.54]], [-1.05, 1.22, 0.15, 0.21, [0.6, 0.5, 0.2]], [1.12, 1.6, 0.3, 0.42, [0.5, 0.49, 0.45]], [1.08, 1.2, 0.15, 0.21, [0.62, 0.6, 0.56]], [-0.42, 1.75, 0.15, 0.21, [0.6, 0.58, 0.52]]] as [number, number, number, number, Tone][]) put(box(w, h, 0.006), PAINT, x, low + y, 0.104, tone)
      put(new THREE.CylinderGeometry(0.1, 0.13, 0.05, 14).rotateX(Math.PI / 2), PAINT, 0, low + 2.62, 0.12, DARK)
      for (const s of [-1, 1]) put(box(0.05, 0.05, 1.35).rotateX(-0.42), PAINT, s * 1.35, low + 3.35, 0.68, DARK)
    }
  }
  return mergeGeometries(list)!
}

const spot = { value: new THREE.Vector3() }
const ledger = { value: null as THREE.Texture | null }

async function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93, emissive: 0xffffff, emissiveIntensity: 0.8, vertexColors: true })
  const extra = { uWalls: { value: await layers('diff') }, uBumps: { value: await layers('nor') }, uRooms: { value: rooms() }, uStains: { value: stains() }, uSpot: spot, uCells: ledger }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, extra)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aRole; uniform vec3 uSpot;
        #ifdef FAR
          attribute float iCell; uniform highp sampler2D uCells; vec4 iWall, iAccent, iAt; mat4 cellMatrix;
          vec4 cellRow(int k){ int at = int(iCell + 0.5) * 6 + k; return texelFetch(uCells, ivec2(at % 1536, at / 1536), 0); }
          #define instanceMatrix cellMatrix
        #else
          attribute vec4 iWall, iAccent, iAt;
        #endif
        varying vec2 vIn, vWallAt; varying vec3 vRay, vSide; flat varying float vRole, vPick; flat varying vec4 vWall, vAcc, vOwn;`)
      .replace('#include <uv_vertex>', `
        #ifdef FAR
          vec4 along = cellRow(0), rise = cellRow(1), away = cellRow(2);
          cellMatrix = mat4(vec4(along.xyz, 0.0), vec4(rise.xyz, 0.0), vec4(away.xyz, 0.0), vec4(along.w, rise.w, away.w, 1.0));
          iWall = cellRow(3); iAccent = cellRow(4); iAt = cellRow(5);
        #endif
        #include <uv_vertex>`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spotAt = instanceMatrix * vec4(position, 1.0);
        vRole = aRole; vWall = iWall; vAcc = iAccent; vOwn = iAt;
        vec3 origin = instanceMatrix[3].xyz - normalize(instanceMatrix[0].xyz) * iAt.x;
        vPick = floor(iAt.x / 3.05) * 7.0 + floor(origin.y / 2.85) * 11.0 + floor(origin.x * 0.5) * 5.0 + floor(origin.z * 0.5) * 3.0;
        vIn = aRole == 1.0 || aRole == 6.0 || aRole == 8.0 ? uv : vec2(position.x / ${BAY} + 0.5, position.y / ${FLOOR});
        vWallAt = vec2(iAt.x + position.x * length(instanceMatrix[0].xyz) + position.z, spotAt.y);
        vec3 way = spotAt.xyz - cameraPosition;
        vec3 right = normalize(instanceMatrix[0].xyz);
        vRay = vec3(dot(way, right), way.y, dot(way, normalize(instanceMatrix[2].xyz)));
        vSide = (viewMatrix * vec4(right, 0.0)).xyz;
        #ifdef FAR
          if (iWall.w < 4.5 && distance(instanceMatrix[3].xyz, uSpot) < ${NEAR.toFixed(1)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #else
          if (iWall.w < 4.5 && distance(instanceMatrix[3].xyz, uSpot) >= ${NEAR.toFixed(1)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        #endif`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uWalls, uBumps; uniform sampler2D uRooms, uStains;
        varying vec2 vIn, vWallAt; varying vec3 vRay, vSide; flat varying float vRole, vPick; flat varying vec4 vWall, vAcc, vOwn;
        vec3 shine = vec3(0.0); vec3 dent = vec3(0.0, 0.0, 1.0);
        vec4 room(float n, vec2 at){ return textureGrad(uRooms, vec2((mod(n, 8.0) + clamp(at.x, 0.02, 0.98)) / 8.0, 1.0 - (floor(n / 8.0) + 1.0 - clamp(at.y, 0.02, 0.98)) / 8.0), dFdx(vIn) / 8.0, dFdy(vIn) / 8.0); }
        vec4 dice(float n){ return fract(sin(vec4(n, n + 1.7, n + 3.1, n + 5.3) * vec4(12.9898, 78.233, 39.425, 57.131)) * 4375.5453); }
        float cloud(vec2 p){ vec2 c = floor(p), f = p - c; f *= f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(c, vec2(12.99, 78.23)), dot(c + vec2(1.0, 0.0), vec2(12.99, 78.23)), dot(c + vec2(0.0, 1.0), vec2(12.99, 78.23)), dot(c + 1.0, vec2(12.99, 78.23)))) * 437.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
        vec4 poster(vec2 cell, float wide, vec2 at, vec2 size){ vec2 k = vec2(wide, 1.0) / 8.0; vec2 inside = step(vec2(0.01), at) * step(at, vec2(0.99)); return textureGrad(uRooms, vec2(cell.x / 8.0, 1.0 - (cell.y + 1.0) / 8.0) + clamp(at, 0.01, 0.99) * k, dFdx(vWallAt) / size * k, dFdy(vWallAt) / size * k) * inside.x * inside.y; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 frame = fract(vOwn.y * 7.3) < 0.62 ? vec3(0.6, 0.58, 0.53) : vec3(0.15, 0.08, 0.045);
        if (vRole < 0.5) {
          vec2 at = vWallAt / (vWall.w == 2.0 ? 1.7 : vWall.w == 1.0 ? 1.35 : 3.0);
          vec3 stone = texture(uWalls, vec3(at, vWall.w)).rgb / max(textureLod(uWalls, vec3(at, vWall.w), 9.0).rgb, 0.02);
          dent = texture(uBumps, vec3(at, vWall.w)).xyz * 2.0 - 1.0;
          dent.xy *= vWall.w == 3.0 ? 0.5 : 1.0;
          float gable = step(3.5, vOwn.z);
          float joints = vOwn.z - gable * 4.0;
          float tall = mod(vAcc.w, 100.0);
          vec2 spot = vec2(vAcc.y + vWallAt.x, vWallAt.y - vAcc.z);
          vec3 dirt = texture2D(uStains, gable > 0.5 ? vec2(vWallAt.x / 11.0 + vAcc.x, spot.y / max(tall, 1.0)) : vec2(vWallAt.x / 9.0 + vOwn.y, vIn.y)).rgb;
          stone = mix(vec3(1.0), stone, vWall.w == 3.0 ? 0.2 : 1.0);
          float panel = joints == 1.0 ? 1.0 : 0.0;
          float tone = 0.88 + 0.22 * fract(vOwn.y * 31.7) * panel;
          if (joints == 2.0) {
            vec2 block = vec2(vWallAt.x / 1.1, vWallAt.y / 0.46);
            block.x += 0.5 * mod(floor(block.y), 2.0);
            vec2 joint = min(fract(block), 1.0 - fract(block)) * vec2(1.1, 0.46);
            float soft = 0.012 + length(fwidth(vWallAt)) * 0.6;
            tone = (0.93 + 0.12 * fract(sin(dot(floor(block), vec2(12.99, 78.23))) * 437.5)) * (1.0 - 0.55 * (1.0 - smoothstep(soft * 0.5, soft, min(joint.x, joint.y))) * min(1.0, 0.03 / soft));
          }
          diffuseColor.rgb = vWall.rgb * stone * tone * mix(vec3(1.0), dirt * dirt, vOwn.w);
          vec2 rim = min(vIn, 1.0 - vIn) * vec2(${BAY}, ${FLOOR});
          float wide = 0.014 + length(fwidth(vWallAt)) * 0.7;
          diffuseColor.rgb *= 1.0 - panel * 0.8 * (1.0 - smoothstep(wide * 0.5, wide, min(rim.x, rim.y))) * min(1.0, 0.024 / wide);
          if (gable > 0.5) {
            float blur = 0.015 + length(fwidth(vWallAt));
            float grit = cloud(spot * 7.0) - 0.5;
            vec4 luck = dice(vAcc.x * 91.7), more = dice(vAcc.x * 53.3 + 7.0);
            vec3 fresh = mix(vec3(1.0), stone, 0.6);
            float mortar = cloud(spot * 0.8 + vAcc.x * 60.0) * 0.72 + cloud(spot * 3.1) * 0.28;
            float ragged = 0.07 * max(0.0, 1.0 - spot.y / 2.5) + 0.05 * max(0.0, 1.0 - min(spot.x, vAcc.y - spot.x) / 1.2);
            if (vWall.w == 3.0 && luck.x < 0.7) {
              float bare = smoothstep(0.775, 0.79, mortar + ragged);
              vec3 brick = texture(uWalls, vec3(vWallAt / 1.35, 1.0)).rgb;
              diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.45 * smoothstep(0.75, 0.782, mortar + ragged)), vec3(0.5, 0.25, 0.17) * brick / max(textureLod(uWalls, vec3(vWallAt, 1.0), 9.0).rgb, 0.02), bare);
            }
            if (luck.y < 0.3) diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.3, 0.33, 0.33), vec3(0.42, 0.3, 0.22), step(0.15, luck.y)) * fresh * dirt, smoothstep(0.0, blur, 1.75 + luck.z * 0.5 + grit * 0.05 - spot.y));
            if (vAcc.w > 100.0) {
              float wide = min(vAcc.y - 1.4, 11.0);
              vec4 art = poster(vec2(vAcc.w < 200.0 ? 2.0 : 4.0, 4.0), 2.0, (spot - vec2(vAcc.y * 0.5, tall * 0.56)) / vec2(wide, wide * 0.5) + 0.5, vec2(wide, wide * 0.5));
              float worn = smoothstep(0.2, 0.52, cloud(spot * 1.7 + 9.0) * 0.6 + cloud(spot * 8.0) * 0.4);
              diffuseColor.rgb = mix(diffuseColor.rgb, art.rgb * art.rgb * fresh * dirt * 1.1, art.a * worn * 0.8);
            }
            if (more.y < 0.45) {
              vec4 tag = poster(vec2(more.y < 0.22 ? 1.0 : 6.0, 4.0), 1.0, (spot - vec2(1.6 + more.z * (vAcc.y - 6.0), -0.1)) / vec2(3.0, 1.7), vec2(3.0, 1.7));
              diffuseColor.rgb = mix(diffuseColor.rgb, tag.rgb * fresh * 0.7, tag.a * 0.8);
            }
            for (int i = 0; i < 8; i++) {
              vec4 r = dice(vAcc.x * 377.0 + float(i) * 4.37);
              vec4 q = dice(vAcc.x * 131.0 + float(i) * 9.71);
              bool low = i < 3;
              vec2 half_ = low ? vec2(0.6 + r.z * 1.1, 0.35 + r.w * 0.4) : vec2(0.4 + 1.5 * r.z * r.z, 0.35 + r.w * 0.9);
              vec2 middle = vec2(r.x * vAcc.y, low ? 0.2 + r.y * 1.1 : r.y * tall);
              vec2 gap = half_ - abs(spot - middle) + grit * (i > 5 ? 0.5 : 0.08);
              vec3 coat = i > 5 ? vec3(0.44, 0.43, 0.4) : vWall.rgb * (0.66 + 0.55 * q.x) * mix(vec3(1.06, 1.0, 0.9), vec3(0.93, 1.0, 1.05), q.y);
              diffuseColor.rgb = mix(diffuseColor.rgb, coat * fresh * mix(vec3(1.0), dirt, 0.6), smoothstep(0.0, blur, min(gap.x, gap.y)) * step(q.z, 0.72) * 0.85);
            }
            vec4 slab = dice(vOwn.y * 23.0 + 3.0);
            diffuseColor.rgb *= mix(vec3(1.0), (0.62 + 0.5 * slab.y) * mix(vec3(1.05, 1.0, 0.92), vec3(0.94, 1.0, 1.05), slab.z), panel * step(slab.x, 0.34));
            float mastic = 0.045 + 0.05 * cloud(vWallAt * 5.0);
            vec4 cellLuck = dice(vOwn.y * 71.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, cellLuck.y < 0.6 ? vec3(0.11, 0.11, 0.12) : vec3(0.56, 0.55, 0.52), panel * step(cellLuck.x, 0.7) * smoothstep(0.0, blur, mastic - min(rim.x, rim.y)));
          }
        } else if (vRole < 1.5 || (vRole > 5.5 && vRole < 6.5)) {
          diffuseColor.rgb = vec3(0.03, 0.035, 0.04);
          float lit = step(0.0, vAcc.w) * step(fract(vOwn.y * 91.7), uHour.y);
          float own = mod(abs(vAcc.w) - 1.0, 32.0);
          vec2 pane = vec2(fract(vOwn.y * 57.3) < 0.5 ? 1.0 - vIn.x : vIn.x, vIn.y);
          vec3 mood = (0.7 + 0.5 * fract(vOwn.y * 41.3)) * (fract(vOwn.y * 13.7) < 0.24 ? vec3(0.86, 0.97, 1.08) : vec3(1.04, 0.97, 0.86));
          vec2 slide = clamp(vRay.xy / max(-vRay.z, 0.05), -1.6, 1.6) * vec2(0.2, 0.2);
          vec3 back = room(own, 0.5 + (pane - 0.5) * 0.62 + slide * 0.9).rgb * mood * mix(0.018, 1.0, lit);
          vec4 cloth = room(40.0 + mod(vPick, 24.0), pane);
          shine = mix(back, cloth.rgb / max(cloth.a, 0.02) * mix(0.03, 0.62, lit) * mix(vec3(1.0), mood, 0.7), cloth.a);
          if (vRole > 5.5) {
            vec2 rim = min(vIn, 1.0 - vIn);
            if (min(rim.x * 1.2, rim.y) < 0.045 || abs(vIn.x - 0.64) < 0.02 || (vIn.x < 0.64 && abs(vIn.y - 0.7) < 0.018)) { diffuseColor.rgb = frame; shine = vec3(0.0); }
          }
        } else if (vRole > 2.5 && vRole < 4.5) {
          diffuseColor.rgb = vAcc.rgb * vColor.rgb;
          if (vRole > 3.5) {
            vec3 iron = texture(uWalls, vec3(vWallAt / 1.2, 4.0)).rgb;
            diffuseColor.rgb *= iron / max(textureLod(uWalls, vec3(vWallAt, 4.0), 9.0).rgb, 0.02);
            dent = texture(uBumps, vec3(vWallAt / 1.2, 4.0)).xyz * 2.0 - 1.0;
          }
          diffuseColor.rgb *= mix(vec3(1.0), texture2D(uStains, vWallAt / 5.0).rgb, 0.7);
        } else if (vRole > 7.5) {
          bool blue = vAcc.y > 0.5;
          vec2 at = vec2((vIn.x - 0.5) * (vAcc.x + 0.9) + vAcc.x * 0.5, (vIn.y - 0.5) * 1.14 + 0.5);
          float n = floor(at.x);
          float glyph = mod(floor(vAcc.w / pow(20.0, n) + 0.001), 20.0);
          float ink = n < 0.0 || n >= vAcc.x || at.y < 0.0 || at.y > 1.0 ? 0.0 : room(32.0, vec2((mod(glyph, 5.0) + clamp((at.x - n - 0.5) * 0.74 + 0.5, 0.02, 0.98)) / 5.0, 1.0 - (floor(glyph / 5.0) + 1.0 - at.y) / 4.0)).a;
          vec2 rim = min(vIn, 1.0 - vIn) * vec2(vAcc.x + 0.9, 2.0);
          ink = max(ink, step(0.04, min(rim.x, rim.y)) * step(min(rim.x, rim.y), 0.11));
          diffuseColor.rgb = mix(blue ? vec3(0.03, 0.08, 0.26) : vec3(0.72, 0.72, 0.69), blue ? vec3(0.8) : vec3(0.03, 0.06, 0.2), ink);
          shine = diffuseColor.rgb * 0.22;
        } else if (vRole > 6.5) diffuseColor.rgb = frame;
        else if (vRole > 4.5) shine = vec3(9.0, 8.2, 6.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRole == 1.0 || vRole == 6.0 ? 0.12 : roughness;')
      .replace('#include <normal_fragment_maps>', `
        if (vRole < 0.5 || vRole == 4.0) normal = normalize(normal * dent.z + vSide * dent.x * 1.2 + (viewMatrix * vec4(0.0, dent.y * 1.2, 0.0, 0.0)).xyz);
        ${THREE.ShaderChunk.normal_fragment_maps.replace('snowCap = ', 'snowCap = smoothstep(0.3, 0.6, inverseTransformDirection(normalize(vNormal), viewMatrix).y) * ')}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = shine * emissive;')
  }
  return m
}

export async function createFacades(scene: THREE.Scene) {
  const close = await material()
  const distant = close.clone()
  distant.onBeforeCompile = close.onBeforeCompile
  distant.defines = { ...distant.defines, FAR: '' }
  const build = (shape: THREE.BufferGeometry, size: number) => {
    const geometry = new THREE.BufferGeometry()
    for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute)
    const mesh = new THREE.InstancedMesh(geometry, close, size)
    for (const name of ['iWall', 'iAccent', 'iAt']) mesh.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(size * 4), 4))
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const write = (mesh: THREE.InstancedMesh, i: number, c: Cell) => {
    mesh.setMatrixAt(i, c.m)
    mesh.geometry.getAttribute('iWall').setXYZW(i, c.tint[0], c.tint[1], c.tint[2], c.wall)
    mesh.geometry.getAttribute('iAccent').setXYZW(i, c.accent[0], c.accent[1], c.accent[2], c.room)
    mesh.geometry.getAttribute('iAt').setXYZW(i, c.along, c.seed, c.seam, c.wall === 2 ? 0.35 : 0.8)
  }
  const total = cells.reduce((sum, c) => sum + +!DRESSING.includes(c.kind), 0)
  const deep = Math.ceil((total * 6) / 1536)
  const rows = new Float32Array(1536 * deep * 4)
  const at = new THREE.Vector3()
  let placed = 0
  const groups = [...new Set(cells.map((c) => c.kind))].map((kind) => {
    const list = cells.filter((c) => c.kind === kind)
    if (DRESSING.includes(kind)) return { list, reach: DRESS, fine: build(module(kind, true), Math.min(list.length, 2600)) }
    const sectors = new Map<string, Cell[]>()
    for (const c of list) {
      const key = `${Math.floor(c.m.elements[12] / 40)},${Math.floor(c.m.elements[14] / 40)}`
      if (!sectors.has(key)) sectors.set(key, [])
      sectors.get(key)!.push(c)
    }
    const m = new Float32Array(list.length * 16)
    const first = placed
    const tiles = [...sectors.values()].map((sector) => {
      const from = placed - first
      const box = new THREE.Box3()
      for (const c of sector) {
        const e = c.m.elements
        rows.set([e[0], e[1], e[2], e[12], e[4], e[5], e[6], e[13], e[8], e[9], e[10], e[14], c.tint[0], c.tint[1], c.tint[2], c.wall, c.accent[0], c.accent[1], c.accent[2], c.room, c.along, c.seed, c.seam, c.wall === 2 ? 0.35 : 0.8], placed * 24)
        m.set(e, (placed - first) * 16)
        box.expandByPoint(at.set(e[12], e[13], e[14]))
        placed++
      }
      const sphere = new THREE.Sphere(box.getCenter(new THREE.Vector3()), box.max.distanceTo(box.min) / 2 + 9)
      return { sphere, patches: [{ at: sphere.center, r: sphere.radius, from, count: sector.length }] }
    })
    const shape = module(kind, false)
    const ids = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1).setUsage(THREE.DynamicDrawUsage)
    const mesh = new THREE.InstancedMesh(shape.setAttribute('iCell', ids), distant, 1)
    mesh.frustumCulled = mesh.visible = false
    mesh.receiveShadow = true
    mesh.boundingSphere = tiles.reduce((all, { sphere }) => all.union(sphere), tiles[0].sphere.clone())
    scene.add(mesh)
    pools.push({ mesh, m, c: null, tiles, reach: 620, from: -1e9, shown: [], casts: true, ids, first })
    return { list, reach: NEAR, fine: build(module(kind, true), Math.min(list.length, 2600)) }
  })
  for (const { fine } of groups) for (const part of [fine.instanceMatrix, ...['iWall', 'iAccent', 'iAt'].map((name) => fine.geometry.getAttribute(name) as THREE.BufferAttribute)]) part.setUsage(THREE.DynamicDrawUsage)
  const last = new THREE.Vector3(1e6, 0, 0)
  const table = new THREE.DataTexture(rows, 1536, deep, THREE.RGBAFormat, THREE.FloatType)
  table.needsUpdate = true
  table.onUpdate = () => { table.image.data = null as unknown as Float32Array<ArrayBuffer>; table.onUpdate = null }
  ledger.value = table
  return (eye: THREE.Vector3) => {
    if (last.distanceTo(eye) < 6) return
    last.copy(eye)
    spot.value.copy(eye)
    for (const { list, reach, fine } of groups) {
      let n = 0
      for (const c of list) {
        const e = c.m.elements
        at.set(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z)
        if (n < 2600 && at.lengthSq() < reach * reach && at.x * e[8] + at.z * e[10] < 8) write(fine, n++, c)
      }
      fine.count = n
      fine.instanceMatrix.needsUpdate = true
      for (const name of ['iWall', 'iAccent', 'iAt']) fine.geometry.getAttribute(name).needsUpdate = true
    }
  }
}
