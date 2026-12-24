import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { photo } from './facade'
import { lamps } from './lamps'
import { LOOK } from './looks'
import { album } from './rooms/kit'
import map from './map.json'
import { Person } from './person'
import { height } from './terrain'

const STEPS = [
  [[1066, -243], [1079, -243.9], [1090, -248], [1099, -258], [1103, -272], [1104.4, -283], [1105.86, -290.5]],
  [[1067.18, -294.6], [1078, -297.6], [1090, -294.6], [1105.86, -290.5]],
  [[1078.17, -290.2], [1083, -276], [1086.6, -263], [1090, -248]],
  [[1052, -224.4], [1050.6, -238], [1057, -242.4], [1066, -243]],
]
for (const pts of STEPS) map.roads.push({ name: '', kind: 'footway', width: 1.7, oneway: false, pts })
map.roads.push({ name: '', kind: 'service', width: 3.6, oneway: false, pts: [[1040, -250], [1050, -246], [1071, -246], [1081, -250]] })

const YELLOW = 0xe6cf8a
const WHITE = 0xe9e6de
const GREY = 0x8b8a86
const STEEL = 0x8d9296
const IRON = 0x34373a
const BROWN = 0x2c1d17
const RED = 0xa8301f

export async function createFactory(scene: THREE.Scene, world: RAPIER.World) {
  const base = height(1106.5, -291) + 0.02
  const roll = (n: number) => Math.abs((Math.sin(n * 127.1) * 43758.5453) % 1)

  const even = async (name: string, wide: number, high: number, amount: number, dirty: boolean) => {
    const image = await new THREE.ImageLoader().loadAsync(`${import.meta.env.BASE_URL}tex/${name}_diff.webp`)
    const c = document.createElement('canvas')
    c.width = wide
    c.height = high
    const g = c.getContext('2d', { willReadFrequently: true })!
    for (let x = 0; x < wide; x += 1024) for (let y = 0; y < high; y += 1024) g.drawImage(image, x, y, 1024, 1024)
    const data = g.getImageData(0, 0, wide, high)
    const mean = [0, 0, 0]
    for (let i = 0; i < data.data.length; i += 404) for (let k = 0; k < 3; k++) mean[k] += (data.data[i + k] * 404) / data.data.length
    for (let i = 0; i < data.data.length; i += 4) for (let k = 0; k < 3; k++) data.data[i + k] = 238 * (1 - amount + (amount * data.data[i + k]) / mean[k])
    g.putImageData(data, 0, 0)
    if (dirty) {
      const meter = wide / 45
      for (let i = 0; i < 420; i++) {
        const [x, y] = [Math.random() * wide, high - (Math.random() < 0.5 ? 7.4 : Math.random() < 0.6 ? 5 : 1.7) * meter]
        const [long, thick] = [(0.3 + Math.random() ** 2 * 3) * meter, (0.02 + Math.random() * 0.12) * meter]
        const drip = g.createLinearGradient(0, y, 0, y + long)
        drip.addColorStop(0, `rgba(84,70,50,${0.05 + Math.random() * 0.16})`)
        drip.addColorStop(1, 'rgba(84,70,50,0)')
        g.fillStyle = drip
        g.fillRect(x, y, thick, long)
      }
      const splash = g.createLinearGradient(0, high - 2.4 * meter, 0, high)
      splash.addColorStop(0, 'rgba(70,62,52,0)')
      splash.addColorStop(1, 'rgba(70,62,52,.62)')
      g.fillStyle = splash
      g.fillRect(0, high - 2.4 * meter, wide, 2.4 * meter)
      for (let i = 0; i < 46; i++) {
        const [x, y, r] = [Math.random() * wide, high - (0.8 + Math.random() ** 1.6 * 7) * meter, (0.1 + Math.random() * 0.45) * meter]
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,252,240,.35)' : 'rgba(150,140,122,.45)'
        g.beginPath()
        for (let a = 0; a < 6.28; a += 0.4) g.lineTo(x + Math.cos(a) * r * (0.5 + Math.random() * 0.6), y + Math.sin(a) * r * (0.35 + Math.random() * 0.4))
        g.fill()
      }
      g.strokeStyle = 'rgba(60,50,38,.4)'
      for (let i = 0; i < 26; i++) {
        g.lineWidth = 0.6 + Math.random()
        g.beginPath()
        let [x, y] = [Math.random() * wide, Math.random() * high]
        for (let k = 0; k < 14; k++) g.lineTo((x += (Math.random() - 0.5) * 14), (y += Math.random() * 14))
        g.stroke()
      }
    }
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }

  const rooms = document.createElement('canvas')
  rooms.width = 2048
  rooms.height = 1024
  const r = rooms.getContext('2d')!
  r.fillStyle = '#04060a'
  r.fillRect(0, 0, 2048, 1024)
  for (let n = 0; n < 24; n++) {
    r.save()
    r.translate((n % 8) * 256, Math.floor(n / 8) * 256)
    r.beginPath()
    r.rect(0, 0, 256, 256)
    r.clip()
    if (n < 8) {
      const cool = n % 3 === 1
      const wall = r.createLinearGradient(0, 0, 0, 256)
      wall.addColorStop(0, cool ? '#c9d3cc' : '#ecc98a')
      wall.addColorStop(1, cool ? '#5d675f' : '#7a5730')
      r.fillStyle = wall
      r.fillRect(0, 0, 256, 256)
      r.fillStyle = cool ? '#a3aea8' : '#c69f63'
      r.beginPath()
      r.moveTo(0, 0)
      r.lineTo(256, 0)
      r.lineTo(206, 52)
      r.lineTo(50, 52)
      r.fill()
      r.fillStyle = cool ? '#f7fffb' : '#fff3cf'
      for (const x of [78, 150]) {
        r.beginPath()
        r.moveTo(x, 14)
        r.lineTo(x + 40, 14)
        r.lineTo(x + 34, 38)
        r.lineTo(x + 8, 38)
        r.fill()
      }
      r.fillStyle = 'rgba(66,42,24,.85)'
      r.fillRect(20 + roll(n) * 110, 100, 78, 156)
      r.fillStyle = 'rgba(30,20,14,.6)'
      for (let i = 0; i < 4; i++) r.fillRect(24 + roll(n) * 110, 108 + i * 34, 70, 26)
      for (let i = 0; i < 18; i++) {
        r.fillStyle = `hsl(${roll(n + i) * 360} 24% ${40 + roll(i) * 30}%)`
        r.fillRect(26 + roll(n) * 110 + (i % 6) * 11, 112 + Math.floor(i / 6) * 34, 8, 22)
      }
      if (n % 2) for (let y = 0; y < 256 * roll(n + 3); y += 9) {
        r.fillStyle = 'rgba(232,226,205,.88)'
        r.fillRect(0, y, 256, 6)
      }
      else for (let x = 0; x < 256; x += 3) if (x < 46 || x > 206) {
        const fold = 0.6 + 0.4 * Math.sin(x * 0.4)
        r.fillStyle = `rgb(${200 * fold},${170 * fold},${120 * fold})`
        r.fillRect(x, 0, 3, 256)
      }
      r.strokeStyle = '#2c4a24'
      r.lineWidth = 5
      for (let k = 0; k < 6; k++) {
        r.beginPath()
        r.moveTo(196, 252)
        r.quadraticCurveTo(196 + (k - 3) * 8, 214, 190 + (k - 2.5) * 15, 204 + Math.abs(k - 3) * 9)
        r.stroke()
      }
    } else if (n < 16) {
      const sky = r.createLinearGradient(0, 0, 60, 256)
      sky.addColorStop(0, '#2b3547')
      sky.addColorStop(1, '#10151e')
      r.fillStyle = sky
      r.fillRect(0, 0, 256, 256)
      if (n % 3) for (let x = 0; x < 256; x += 3) if (n % 2 || x < 60 || x > 190) {
        const fold = 0.6 + 0.4 * Math.sin(x * 0.35 + n)
        r.fillStyle = `rgb(${92 * fold},${86 * fold},${76 * fold})`
        r.fillRect(x, 0, 3, 256)
      }
    } else {
      const lit = [16, 18, 21, 23].includes(n)
      for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) {
        const k = roll(n * 50 + i * 9 + j)
        const glow = lit ? 0.5 + k * 0.4 - Math.abs(j - 2) * 0.05 : 0.05 + k * 0.05
        r.fillStyle = k < 0.07 ? '#1a1512' : `rgb(${255 * glow},${196 * glow},${lit ? 112 * glow : 220 * glow})`
        r.fillRect(i * 42.7 + 2.5, j * 32 + 2.5, 37.7, 27)
      }
    }
    r.restore()
  }
  const hall = r.createLinearGradient(0, 768, 0, 1024)
  hall.addColorStop(0, '#d9a765')
  hall.addColorStop(1, '#5e3b20')
  r.fillStyle = hall
  r.fillRect(0, 768, 1024, 256)
  for (let i = 0; i < 8; i++) {
    r.fillStyle = 'rgba(70,42,24,.7)'
    r.fillRect(i * 128 + 8, 800, 30, 224)
    const lamp = r.createRadialGradient(i * 128 + 78, 812, 3, i * 128 + 78, 812, 56)
    lamp.addColorStop(0, '#fffbe6')
    lamp.addColorStop(0.25, '#ffeab4')
    lamp.addColorStop(1, 'rgba(255,220,150,0)')
    r.fillStyle = lamp
    r.fillRect(i * 128 + 14, 768, 128, 120)
  }
  r.fillStyle = '#3b3d40'
  for (let i = 0; i < 12; i++) r.fillRect(40 + i * 84, 930, 40, 94)
  const roomMap = new THREE.CanvasTexture(rooms)
  roomMap.colorSpace = THREE.SRGBColorSpace
  roomMap.anisotropy = 8

  const [ink, light] = [0, 1].map(() => document.createElement('canvas'))
  ink.width = ink.height = light.width = light.height = 2048
  const g = ink.getContext('2d')!
  g.fillStyle = '#777'
  g.fillRect(0, 0, 2048, 2048)
  const label = (text: string, x: number, y: number, w: number, h: number, back: string, color: string, font = '"Russo One"', size = 0.62) => {
    g.fillStyle = back
    g.fillRect(x, y, w, h)
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const lines = text.split('\n')
    let px = (h / lines.length) * size
    g.font = `600 ${px}px ${font}`
    px *= Math.min(1, (w * 0.9) / Math.max(...lines.map((line) => g.measureText(line).width)))
    g.font = `600 ${px}px ${font}`
    lines.forEach((line, i) => g.fillText(line, x + w / 2, y + ((i + 0.54) / lines.length) * h))
  }
  label('УРАЛХИММАШ', 0, 0, 1024, 220, '#5d1c17', '#f0dcae')
  label('ХИММАШСЕРВИС', 0, 224, 1024, 180, '#e0521c', '#fff6e4')
  label('БУФЕТ', 0, 408, 512, 120, '#1c3f8f', '#ffffff', 'Oswald')
  label('ДОСКА ПОЧЁТА', 0, 532, 1024, 84, '#1f3f7a', '#f2e6c4', 'Oswald', 0.74)
  label('БЮРО\nПРОПУСКОВ\n8:00 – 17:00', 520, 408, 200, 120, '#24407c', '#ffffff', 'Oswald', 0.72)
  label('ОХРАНЯЕМАЯ\nТЕРРИТОРИЯ', 724, 408, 300, 120, '#15171a', '#d9cda8', 'Oswald', 0.7)
  label('СТОЙ!\nПРЕДЪЯВИ\nПРОПУСК', 0, 1300, 320, 240, '#e9e6dd', '#a3241a', 'Oswald', 0.74)
  label('А 317 КМ 196', 1640, 0, 400, 100, '#eceee8', '#16181b', 'Oswald', 0.78)
  for (const [i, color] of ['#e8e8ea', '#2546a0', '#b3221d'].entries()) {
    g.fillStyle = color
    g.fillRect(1030, i * 128, 600, 128)
  }
  await album.decode().catch(() => {})
  for (let i = 0; i < 8; i++) {
    const [x, y] = [i * 254, 640]
    g.fillStyle = '#5a6a74'
    g.fillRect(x, y, 250, 340)
    if (album.naturalWidth) g.drawImage(album, [0, 2, 3, 4, 6, 7, 5, 1][i] * 240, 0, 240, 282, x, y, 250, 294)
    g.fillStyle = 'rgba(255,190,110,.12)'
    g.fillRect(x, y, 250, 294)
    g.fillStyle = '#eceae4'
    g.fillRect(x, y + 292, 250, 48)
    g.fillStyle = '#23262c'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '600 30px Oswald'
    g.fillText(['Железнов И. П.', 'Высотина М. А.', 'Искрин Г. Н.', 'Планов О. Е.', 'Чертёжная Л. В.', 'Гайкин С. С.', 'Формулин А. Д.', 'Жарков П. Т.'][i], x + 125, y + 317, 228)
    g.strokeStyle = '#e5e2da'
    g.lineWidth = 10
    g.strokeRect(x + 5, y + 5, 240, 330)
  }
  for (let i = 0; i < 2; i++) {
    const [x, y] = [150 + i * 300, 1140]
    g.fillStyle = '#4a3216'
    g.fillRect(x - 150, y - 150, 300, 300)
    for (let k = 0; k < 24; k++) {
      g.fillStyle = k % 2 ? '#c99b3f' : '#94702c'
      g.beginPath()
      g.moveTo(x, y)
      g.arc(x, y, 146, (k * Math.PI) / 12, ((k + 1) * Math.PI) / 12)
      g.fill()
    }
    g.fillStyle = i ? '#a32a20' : '#ddd6c0'
    g.beginPath()
    g.arc(x, y, 96, 0, 7)
    g.fill()
    g.fillStyle = i ? '#ecc45c' : '#a32a20'
    g.beginPath()
    for (let k = 0; k < 10; k++) g.lineTo(x + Math.sin((k * Math.PI) / 5) * (k % 2 ? 32 : 84), y - Math.cos((k * Math.PI) / 5) * (k % 2 ? 32 : 84))
    g.fill()
  }
  const l = light.getContext('2d')!
  l.filter = 'none'
  for (const [x, y, w, h, power] of [[0, 0, 1024, 404, 1], [0, 408, 512, 120, 0.8], [0, 532, 2048, 460, 0.3], [0, 990, 600, 300, 0.3], [1030, 0, 600, 384, 0.12]]) {
    l.globalAlpha = 1
    l.fillStyle = '#000'
    l.fillRect(x, y, w, h)
    l.globalAlpha = power
    l.drawImage(ink, x, y, w, h, x, y, w, h)
  }
  const [signMap, signGlow] = [ink, light].map((c) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 16
    return t
  })

  const steel = { roughness: 0.55, metalness: 0.25, vertexColors: true }
  const front = new THREE.MeshStandardMaterial({ map: await even('worn_plaster_wall', 4096, 1024, 0.13, true), roughness: 0.92, vertexColors: true })
  const paint = new THREE.MeshStandardMaterial({ map: await even('worn_plaster_wall', 1024, 1024, 0.13, false), roughness: 0.9, vertexColors: true })
  const metal = new THREE.MeshStandardMaterial(steel)
  const brick = new THREE.MeshStandardMaterial({ map: await even('brick_wall_003', 1024, 1024, 1, false), normalMap: photo('brick_wall_003', 'nor'), roughness: 0.94, vertexColors: true })
  const rough = new THREE.MeshStandardMaterial({ map: await even('concrete_wall_008', 1024, 1024, 0.8, false), normalMap: photo('concrete_wall_008', 'nor'), roughness: 0.96, vertexColors: true })
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.07, metalness: 0.1, emissiveMap: roomMap, emissive: 0xffffff, emissiveIntensity: 0.62 })
  const signs = new THREE.MeshStandardMaterial({ map: signMap, emissiveMap: signGlow, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6, side: THREE.DoubleSide })
  const shine = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffe2b0, emissiveIntensity: 1.5 })
  const alarm = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff0800, emissiveIntensity: 2.6 })
  const chalk = new THREE.MeshStandardMaterial({ color: 0xe4e2dc, roughness: 0.75, vertexColors: true })
  const drift = new THREE.MeshStandardMaterial({ color: 0xc3ccd8, normalMap: photo('snow_02', 'nor'), roughness: 0.95 })
  for (const m of [glass, signs, shine, alarm, chalk, drift]) m.defines!.CLEAN = ''
  const wide = new Map<THREE.Material, number>([[paint, 3], [rough, 2.6], [brick, 2], [drift, 2]])

  let far = false
  let frame = new THREE.Matrix4()
  const move = (x: number, y: number, z: number, yaw = 0) => {
    frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
  }
  const parts = [new Map<THREE.Material, THREE.BufferGeometry[]>(), new Map<THREE.Material, THREE.BufferGeometry[]>()]
  const put = (material: THREE.Material, geometry: THREE.BufferGeometry, tone = 0xffffff, bright = 1) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry
    const [p, n, uv] = ['position', 'normal', 'uv'].map((name) => flat.getAttribute(name))
    const color = new THREE.Color(tone).multiplyScalar(bright)
    flat.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, () => [color.r, color.g, color.b]).flat(), 3))
    const scale = wide.get(material)
    if (scale || material === front) for (let i = 0; i < p.count; i += 3) {
      const [nx, ny, nz] = [0, 1, 2].map((k) => Math.abs(n.getComponent(i, k) + n.getComponent(i + 1, k) + n.getComponent(i + 2, k)))
      for (let k = i; k < i + 3; k++) {
        const [a, b] = ny > nx && ny > nz ? [p.getX(k), p.getZ(k)] : nx > nz ? [p.getZ(k), p.getY(k)] : [p.getX(k), p.getY(k)]
        uv.setXY(k, scale ? a / scale : a / 45, scale ? b / scale : b / 11.25)
      }
    }
    flat.applyMatrix4(frame)
    const list = parts[far ? 1 : 0]
    list.set(material, [...(list.get(material) ?? []), flat])
  }
  const box = (material: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tone = 0xffffff, bright = 1) =>
    put(material, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), tone, bright)
  const bar = (material: THREE.Material, from: number[], to: number[], thick: number, tone = 0xffffff, sides = 8) => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    put(material, new THREE.CylinderGeometry(thick, thick, a.distanceTo(b), sides).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), tone)
  }
  const picture = (material: THREE.Material, w: number, h: number, [x0, y0, x1, y1]: number[], size: number[], at: number[], yaw = 0) => {
    const plane = new THREE.PlaneGeometry(w, h)
    const uv = plane.getAttribute('uv')
    for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) ? x1 : x0) / size[0], 1 - (uv.getY(i) ? y0 : y1) / size[1])
    put(material, plane.rotateY(yaw).translate(at[0], at[1], at[2]))
  }
  const atlas = [2048, 2048]
  const cell = (n: number) => [(n % 8) * 256 + 3, Math.floor(n / 8) * 256 + 3, (n % 8) * 256 + 253, Math.floor(n / 8) * 256 + 253]
  const solid = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const at = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).applyMatrix4(frame)
    world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(at.x, at.y, at.z).setRotation(new THREE.Quaternion().setFromRotationMatrix(frame)))
  }
  const lamp = (x: number, y: number, z: number, power: number, reach = 17, tone: [number, number, number] = [1, 0.74, 0.46]) => lamps.push({ at: new THREE.Vector3(x, y, z).applyMatrix4(frame), power, reach, tone })
  const column = (x: number, y: number, z: number, high: number, radius: number) => {
    const c = radius
    const profile = [[0, 0], [c * 1.32, 0], [c * 1.36, c * 0.18], [c * 1.3, c * 0.36], [c * 1.06, c * 0.42], [c * 1.02, c * 0.7], [c, high * 0.33], [c * 0.93, high * 0.7], [c * 0.83, high - c * 1.1], [c * 0.92, high - c * 1.05], [c * 0.92, high - c * 0.92], [c * 0.84, high - c * 0.88], [c * 0.86, high - c * 0.6], [c * 1.16, high - c * 0.32], [c * 1.18, high - c * 0.24]]
    put(paint, new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a, b)), 24).translate(x, y, z), WHITE)
    box(paint, x - c * 1.42, x + c * 1.42, y - c * 0.3, y + 0.01, z - c * 1.42, z + c * 1.42, WHITE)
    box(paint, x - c * 1.26, x + c * 1.26, y + high - c * 0.24, y + high, z - c * 1.26, z + c * 1.26, WHITE)
  }

  const [LONG, DEEP] = [44.9, 17.95]
  const window = (u: number, y: number, w: number, h: number, room: number) => {
    picture(glass, w, h, cell(room), [2048, 1024], [u, y + h / 2, -0.2])
    for (const x of [-w / 2 + 0.045, w / 2 - 0.045, w * 0.12]) box(metal, u + x - 0.045, u + x + 0.045, y, y + h, -0.19, -0.11, WHITE)
    for (const v of [0.045, h - 0.045]) box(metal, u - w / 2, u + w / 2, y + v - 0.045, y + v + 0.045, -0.19, -0.11, WHITE)
    box(metal, u - w / 2, u + w * 0.12, y + h * 0.7 - 0.035, y + h * 0.7 + 0.035, -0.19, -0.11, WHITE)
    box(paint, u - w / 2 - 0.12, u + w / 2 + 0.12, y - 0.12, y, -0.1, 0.13, WHITE)
  }
  const upper = [2.7, 6.2, 8.7, 11.2, 13.7, 16.3, 18.8, 21.25, 23.65, 26.1, 28.6, 31.2, 33.7, 36.2, 38.7, 42.2]
  const lower = [2.7, 6.2, 8.7, 13.4, 28.6, 31.2, 36.2, 38.7]
  type Hole = [number, number, number, number]
  const walls: { at: [number, number, number]; long: number; holes: Hole[]; doors: Hole[] }[] = [
    { at: [1108.05, -313.5, -Math.PI / 2], long: LONG, holes: [...upper.map((u): Hole => [u, 5, 1.45, 1.95]), ...lower.map((u): Hole => [u, 1.55, 1.45, 1.9])], doors: [[11.1, 0.55, 1.15, 2.2], [33.7, 0.7, 1.15, 2.25], [42.4, 0.35, 1.9, 2.5], [22.45, 0.42, 7.5, 3.3]] },
    { at: [1108.05, -268.6, 0], long: DEEP, holes: [[4.2, 5, 1.3, 1.9], [11.8, 5, 1.3, 1.9], [11.8, 1.55, 1.3, 1.8]], doors: [] },
    { at: [1126, -268.6, Math.PI / 2], long: LONG, holes: Array.from({ length: 28 }, (_, i): Hole => [2.8 + (i % 14) * 3.02, i < 14 ? 1.55 : 5, 1.45, 1.9]), doors: [] },
    { at: [1126, -313.5, Math.PI], long: DEEP, holes: [3, 7, 11, 15].flatMap((u): Hole[] => [[u, 5, 1.45, 1.9], [u, 1.55, 1.45, 1.9]]), doors: [] },
  ]
  walls.forEach(({ at: [x, z, yaw], long, holes, doors }, side) => {
    move(x, base, z, yaw)
    const shape = new THREE.Shape([[0, -1.6], [long, -1.6], [long, 8], [0, 8]].map(([a, b]) => new THREE.Vector2(a, b)))
    for (const [u, y, w, h] of [...holes, ...doors]) shape.holes.push(new THREE.Path([[u - w / 2, y], [u - w / 2, y + h], [u + w / 2, y + h], [u + w / 2, y]].map(([a, b]) => new THREE.Vector2(a, b))))
    put(front, new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }).translate(0, 0, -0.4), YELLOW)
    holes.forEach(([u, y, w, h], i) => window(u, y, w, h, roll(i * 3.7 + side * 11) < 0.36 ? Math.floor(roll(i + side) * 8) : 8 + Math.floor(roll(i * 1.7 + side) * 8)))
    const gaps = [0, ...doors.flatMap(([u, , w]) => [u - w / 2, u + w / 2]).sort((a, b) => a - b), long]
    for (let i = 0; i < gaps.length; i += 2) {
      box(rough, gaps[i], gaps[i + 1], -1.6, 0.82, -0.01, 0.1, 0x86847f)
      box(rough, gaps[i], gaps[i + 1], 0.82, 0.9, -0.01, 0.14, 0x9a9892)
    }
    for (const u of side % 2 ? [0.35, long - 0.35] : [0.35, 4.75, 14.95, 29.95, long - 4.75, long - 0.35]) {
      box(paint, u - 0.36, u + 0.36, 0.9, 7.4, 0, 0.13, WHITE)
      box(paint, u - 0.42, u + 0.42, 7.1, 7.4, 0, 0.19, WHITE)
      box(paint, u - 0.42, u + 0.42, 0.9, 1.15, 0, 0.18, WHITE)
    }
    box(paint, 0, long, 7.4, 7.72, 0, 0.09, WHITE)
  })
  move(1108.05, base, -313.5, -Math.PI / 2)
  for (const [y0, y1, d] of [[7.72, 7.92, 0.2], [7.92, 8.06, 0.32], [8.06, 8.36, 0.56], [8.36, 8.5, 0.68]]) box(paint, -d, LONG + d, y0, y1, -DEEP - d, d, WHITE)
  for (let u = -0.2; u < LONG + 0.3; u += 0.42) box(paint, u, u + 0.2, 7.94, 8.07, 0.3, 0.5, WHITE)
  box(metal, -0.72, LONG + 0.72, 8.5, 8.54, -DEEP - 0.72, 0.72, 0x5a4a40)
  solid(0, LONG, -1.6, 9, -DEEP, 0)

  const gable = [[-6.4, 8.54], [0.3, 8.54], [-0.42, 11], [-0.7, 11.05], [-6.4, 9.2]].map(([a, b]) => new THREE.Vector2(a, b))
  put(metal, new THREE.ExtrudeGeometry(new THREE.Shape(gable), { depth: LONG, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(LONG, 0, 0), 0x1d1411)
  for (const u of [-0.12, LONG]) put(paint, new THREE.ExtrudeGeometry(new THREE.Shape(gable), { depth: 0.12, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(u + 0.12, 0, 0), 0xd9d2bd)
  for (let i = 0; i < 15; i++) {
    const y = 8.62 + i * 0.16
    put(metal, new THREE.BoxGeometry(LONG, 0.115, 0.05).rotateX(-0.12).translate(LONG / 2, y + 0.06, 0.3 - ((y - 8.54) / 2.46) * 0.72 + 0.01), i % 3 ? BROWN : 0x3a2820)
  }
  for (let u = 0; u <= LONG; u += LONG / 20) bar(metal, [u, 8.56, 0.34], [u, 11, -0.38], 0.035, 0x1d1411, 5)
  box(metal, 0, LONG, 11, 11.07, -0.75, -0.36, 0x3a2820)
  const strokes: Record<string, number[][]> = {
    У: [[0.1, 1.55, 0.52, 0.68], [0.95, 1.55, 0.36, 0], [0.12, 0.09, 0.42, 0.09]],
    Р: [[0.11, 0, 0.11, 1.55], [0.11, 1.44, 0.62, 1.44], [0.11, 0.7, 0.62, 0.7]],
    А: [[0.1, 0, 0.47, 1.55], [0.95, 0, 0.58, 1.55], [0.26, 0.42, 0.79, 0.42], [0.42, 1.45, 0.63, 1.45]],
    Л: [[0.08, 0, 0.54, 1.5], [0.52, 1.44, 0.95, 1.44], [0.94, 0, 0.94, 1.55]],
    Х: [[0.08, 0, 0.97, 1.55], [0.97, 0, 0.08, 1.55]],
    И: [[0.11, 0, 0.11, 1.55], [0.94, 0, 0.94, 1.55], [0.13, 0.12, 0.92, 1.43]],
    М: [[0.11, 0, 0.11, 1.55], [1.09, 0, 1.09, 1.55], [0.13, 1.48, 0.6, 0.55], [1.07, 1.48, 0.6, 0.55]],
    Ш: [[0.11, 0, 0.11, 1.55], [0.62, 0, 0.62, 1.55], [1.13, 0, 1.13, 1.55], [0.11, 0.11, 1.13, 0.11]],
  }
  'УРАЛХИММАШ'.split('').forEach((letter, i) => {
    const [u, y] = [12.6 + i * 2.3, 9]
    for (const [x0, y0, x1, y1] of strokes[letter]) for (const [material, wide, deep, out, tone] of [[metal, 0.3, 0.34, 0.55, 0x4a4640], [shine, 0.22, 0.02, 0.732, 0xffffff]] as const) {
      const long = Math.hypot(x1 - x0, y1 - y0) - (material === shine ? 0.06 : 0)
      put(material, new THREE.BoxGeometry(long, wide, deep).rotateZ(Math.atan2(y1 - y0, x1 - x0)).scale(1.14, 1.14, 1).translate(u + (x0 + x1) * 0.57, y + (y0 + y1) * 0.57, out), tone)
    }
    if (letter === 'Р') {
      for (const [material, r0, r1, deep, out, tone] of [[metal, 0.22, 0.52, 0.34, 0.38, 0x4a4640], [shine, 0.26, 0.48, 0.02, 0.722, 0xffffff]] as const) {
        const bow = new THREE.Shape().absarc(0, 0, r1, -Math.PI / 2, Math.PI / 2, false)
        bow.absarc(0, 0, r0, Math.PI / 2, -Math.PI / 2, true)
        put(material, new THREE.ExtrudeGeometry(bow, { depth: deep, bevelEnabled: false, curveSegments: 10 }).scale(1.14, 1.14, 1).translate(u + 0.71, y + 1.22, out), tone)
      }
    }
    for (const x of [0.25, 0.85]) bar(metal, [u + x, y + 0.7, 0.4], [u + x, y + 0.5, -0.1], 0.025, 0x1d1411, 5)
  })
  for (const y of [8.96, 10.84]) box(metal, 12.3, 34.8, y - 0.03, y + 0.03, 0.34, 0.4, 0x1d1411)
  for (let i = 0; i < 2; i++) {
    const u = 5.6 + i * 2.1
    put(metal, new THREE.CylinderGeometry(0.76, 0.76, 0.2, 28).rotateX(Math.PI / 2).translate(u, 9.9, 0.42), 0x6b4d20)
    picture(signs, 1.46, 1.46, [i * 300, 990, 300 + i * 300, 1290], atlas, [u, 9.9, 0.53])
    bar(metal, [u, 9.6, 0.4], [u, 9.4, -0.1], 0.03, 0x1d1411, 5)
  }
  for (const u of [8, 16.5, 24, 31.5, 38]) {
    bar(metal, [u, 11, -0.6], [u, 11.7, 0.6], 0.025, STEEL, 6)
    bar(metal, [u, 11.7, 0.6], [u, 11.75, 1.5], 0.025, STEEL, 6)
    box(metal, u - 0.16, u + 0.16, 11.62, 11.74, 1.4, 1.75, 0x55585c)
    box(shine, u - 0.12, u + 0.12, 11.6, 11.62, 1.44, 1.7)
  }
  bar(metal, [33, 8.6, -3], [33, 16.5, -3], 0.04, STEEL, 6)
  for (const y of [14.6, 15.4, 16.1]) bar(metal, [32.3, y, -3], [33.7, y, -3], 0.015, STEEL, 4)
  for (const [u, v] of [[8, -10], [20, -13], [32, -9], [40, -13]]) box(brick, u, u + 1.1, 8.5, 10.1, v, v + 0.8, 0xb98a72)

  const [P0, P1, PT] = [18.7, 26.2, 3.72]
  for (const u of [P0, 21.05, 23.3, P1 - 0.55]) {
    box(rough, u, u + 0.55, -0.4, PT, -0.1, 0.62, 0x9d9c98)
    box(rough, u - 0.05, u + 0.6, 0.3, 0.62, -0.1, 0.68, 0x83827e)
  }
  box(rough, P0 - 0.15, P1 + 0.15, PT, PT + 0.55, -0.1, 0.85, 0x9d9c98)
  box(rough, P0 - 0.3, P1 + 0.3, PT + 0.55, PT + 0.68, -0.1, 1.02, 0xb0afaa)
  box(metal, 20.3, 24.6, PT + 0.68, PT + 1.62, 0.36, 0.66, 0x3a120f)
  picture(signs, 4.2, 0.86, [0, 0, 1024, 220], atlas, [22.45, PT + 1.15, 0.675])
  picture(glass, 7.4, 3.4, [2, 770, 1022, 1022], [2048, 1024], [22.45, 2, -1.3])
  for (const [u, w] of [[19.25, 1.8], [21.6, 1.7], [23.85, 1.8]]) {
    box(metal, u, u + w, 2.86, 2.96, -0.12, 0.02, IRON)
    for (const x of [0.03, w / 2, w - 0.03]) box(metal, u + x - 0.035, u + x + 0.035, 0.42, PT, -0.12, 0.02, IRON)
    for (const s of [0, 1]) {
      const x = u + s * (w / 2)
      box(metal, x + 0.05, x + w / 2 - 0.05, 0.44, 0.72, -0.1, -0.02, IRON)
      box(metal, x + 0.05, x + w / 2 - 0.05, 2.72, 2.86, -0.1, -0.02, IRON)
      bar(metal, [u + w / 2 + (s ? 0.12 : -0.12), 1.15, 0.06], [u + w / 2 + (s ? 0.12 : -0.12), 1.9, 0.06], 0.02, 0xc9ccd0)
    }
    box(shine, u + 0.3, u + w - 0.3, PT - 0.06, PT - 0.02, 0.1, 0.3)
  }
  for (let i = 0; i < 3; i++) box(rough, P0 - 0.6 - i * 0.05, P1 + 0.6 + i * 0.05, -0.6, 0.42 - i * 0.15, -0.1, 1.9 + i * 0.34, 0x8f8d88)
  solid(P0 - 0.6, P1 + 0.6, -0.6, 0.12, 0, 2.55)
  solid(P0 - 0.6, P1 + 0.6, -0.6, 0.27, 0, 2.2)
  solid(P0 - 0.6, P1 + 0.6, -0.6, 0.42, 0, 1.9)
  for (const u of [P0 - 0.4, 22.45, P1 + 0.4]) {
    bar(metal, [u, 1.32, 1.1], [u, 0.95, 2.6], 0.025, STEEL)
    bar(metal, [u, 0.4, 1.1], [u, 1.32, 1.1], 0.025, STEEL)
    bar(metal, [u, 0, 2.6], [u, 0.95, 2.6], 0.025, STEEL)
  }
  picture(signs, 0.9, 0.62, [520, 408, 720, 528], atlas, [27.35, 2.3, 0.03])

  for (const [u, floor, w, h, tone] of [[11.1, 0.55, 1.15, 2.2, 0x23262b], [33.7, 0.7, 1.15, 2.25, 0x331c12], [42.4, 0.35, 1.9, 2.5, 0x17120f]]) {
    box(metal, u - w / 2, u + w / 2, floor, floor + h, -0.3, -0.16, tone)
    for (const s of w > 1.5 ? [-1, 1] : [0]) for (const [y0, y1] of [[0.18, 0.95], [1.1, h - 0.16]]) box(metal, u + s * w * 0.25 - (s ? 0.36 : 0.44), u + s * w * 0.25 + (s ? 0.36 : 0.44), floor + y0, floor + y1, -0.17, -0.135, tone, 1.5)
    box(metal, u - 0.02, u + 0.02, floor + 0.02, floor + h, -0.165, -0.13, 0x0c0a09)
    bar(metal, [u + 0.2, floor + 0.95, -0.08], [u + 0.2, floor + 1.25, -0.08], 0.018, 0xb9bcc0)
    for (let i = 0; i < 3; i++) box(rough, u - w / 2 - 0.35, u + w / 2 + 0.35, -0.6, floor - i * floor / 3, 0, 1.15 + i * 0.3, 0x8f8d88)
    solid(u - w / 2 - 0.35, u + w / 2 + 0.35, -0.6, floor / 3, 0, 1.75)
    solid(u - w / 2 - 0.35, u + w / 2 + 0.35, -0.6, floor * 0.67, 0, 1.45)
    solid(u - w / 2 - 0.35, u + w / 2 + 0.35, -0.6, floor, 0, 1.15)
    for (const s of [-1, 1]) {
      const x = u + s * (w / 2 + 0.3)
      bar(metal, [x, floor + 0.95, 0.05], [x, floor + 0.95, 1.1], 0.022, STEEL)
      bar(metal, [x, floor + 0.95, 1.1], [x, 0.95, 1.85], 0.022, STEEL)
      for (const [y, v] of [[floor, 0.1], [floor, 1.1], [0, 1.85]]) bar(metal, [x, y, v], [x, y + 0.95, v], 0.022, STEEL)
    }
    box(metal, u - w / 2 - 0.4, u + w / 2 + 0.4, floor + h + 0.32, floor + h + 0.37, 0, 0.95, 0x4a3a34)
    for (const s of [-1, 1]) bar(metal, [u + s * (w / 2 + 0.3), floor + h + 0.32, 0.9], [u + s * (w / 2 + 0.3), floor + h - 0.05, 0.02], 0.018, IRON, 5)
    put(shine, new THREE.SphereGeometry(0.09, 12, 8).translate(u, floor + h + 0.2, 0.18))
    lamp(u, floor + h + 0.1, 1.2, 26, 9)
  }
  box(metal, 9.1, 14.9, 3.72, 4.62, 0.05, 0.32, 0x6b2a12)
  picture(signs, 5.7, 0.86, [0, 224, 1024, 404], atlas, [12, 4.17, 0.33])
  put(metal, new THREE.BoxGeometry(2.6, 0.05, 1.5).rotateX(0.62).translate(16.45, 3.35, 0.62), 0x1f45a3)
  for (const s of [-1.3, 1.3]) put(metal, new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0.45], [1.24, -0.45], [1.24, -0.7], [0, -0.7]].map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.03, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(16.45 + s, 3.35, 0), 0x18357f)
  picture(signs, 2.6, 0.32, [0, 440, 512, 500], atlas, [16.45, 2.78, 1.25])
  box(metal, 15.4, 17.5, 0.95, 2.6, 0, 0.05, IRON)
  picture(glass, 1.95, 1.5, cell(2), [2048, 1024], [16.45, 1.78, 0.06])
  picture(signs, 0.62, 0.42, [724, 408, 1024, 528], atlas, [39.95, 2.5, 0.03])
  picture(signs, 0.5, 0.36, [520, 408, 720, 528], atlas, [34.75, 2.4, 0.03])

  for (const [u, y] of [[7.45, 5.1], [9.95, 5.5], [15.1, 5.3], [20.05, 5.2], [22.45, 5.6], [27.35, 5.2], [30.1, 5.5], [32.5, 5.1], [34.95, 5.6], [35.1, 4.75], [37.45, 5.3], [32.45, 1.75], [37.45, 2.5]]) {
    box(metal, u - 0.42, u + 0.42, y, y + 0.58, 0.14, 0.46, 0xc9c7bf)
    put(metal, new THREE.CircleGeometry(0.23, 18).translate(u - 0.1, y + 0.29, 0.463), 0x1c1d1f)
    for (const k of [0.08, 0.16, 0.24]) put(metal, new THREE.TorusGeometry(k, 0.008, 3, 18).translate(u - 0.1, y + 0.29, 0.47), 0xa9a8a2)
    for (let i = 0; i < 5; i++) box(metal, u + 0.2, u + 0.36, y + 0.12 + i * 0.08, y + 0.14 + i * 0.08, 0.455, 0.468, 0x77766f)
    for (const s of [-0.28, 0.28]) {
      box(metal, u + s - 0.02, u + s + 0.02, y - 0.05, y, 0, 0.44, IRON)
      box(metal, u + s - 0.02, u + s + 0.02, y - 0.3, y, 0, 0.03, IRON)
    }
    bar(metal, [u + 0.44, y + 0.2, 0.2], [u + 0.5, y + 0.9, 0.03], 0.02, 0xd8d6ce, 5)
  }
  for (const u of [0.95, 17.95, 29.46, 40.65]) {
    bar(metal, [u, 0.5, 0.12], [u, 7.5, 0.12], 0.055, 0xb9b39f)
    bar(metal, [u, 0.5, 0.12], [u, 0.25, 0.35], 0.055, 0xb9b39f)
    bar(metal, [u, 7.5, 0.12], [u, 8.2, 0.55], 0.055, 0xb9b39f)
    for (const y of [1.6, 3.8, 6]) box(metal, u - 0.08, u + 0.08, y, y + 0.05, 0, 0.18, 0x8a8574)
  }
  for (const u of [16.9, 28, 38]) {
    for (const [a, b] of [[-0.18, 0.4], [0.18, 0.4], [-0.18, 0.12], [0.18, 0.12]]) bar(metal, [u + a, 6.95, b], [u + a, 7.55, b], 0.014, IRON, 4)
    box(metal, u - 0.2, u + 0.2, 7.55, 7.6, 0.08, 0.44, IRON)
    box(metal, u - 0.12, u + 0.12, 7.05, 7.4, 0.16, 0.36, 0x55524a)
  }
  bar(metal, [29.8, 4.25, 0.04], [LONG, 4.32, 0.04], 0.015, 0x3b352a, 4)
  bar(metal, [0, 4.6, 0.04], [18, 4.5, 0.04], 0.015, 0x3b352a, 4)
  lamp(5, 5.5, 5, 70)
  lamp(12.5, 4.4, 2.5, 55, 12, [1, 0.6, 0.35])
  lamp(22.4, 3.4, 3.2, 120, 16, [1, 0.82, 0.58])
  lamp(32, 6, 6, 70)
  lamp(41, 6, 5, 90)
  lamp(24, 10.4, 3.5, 60, 19, [1, 0.86, 0.66])

  const line = 1108.9
  move(line, height(line, -266), -268.5, -Math.PI / 2)
  box(paint, 0, 4.5, -0.8, 2.5, -0.35, 0, 0xded3ad)
  box(paint, 0, 4.5, 2.5, 2.62, -0.45, 0.1, WHITE)
  box(paint, 0, 4.5, 2.62, 2.75, -0.38, 0.03, WHITE)
  box(rough, 0, 4.5, -0.8, 0.35, -0.4, 0.06, 0x8f8d88)
  for (const u of [0.25, 2.2, 4.2]) box(paint, u - 0.2, u + 0.2, 0.35, 2.5, 0, 0.07, WHITE)
  solid(0, 4.5, -0.8, 2.7, -0.4, 0.06)

  const statues = [1, 3].map((look, k) => {
    const stage = new THREE.Scene()
    const { group } = new Person(look, stage)
    stage.updateMatrixWorld(true)
    const bone = (name: string) => group.getObjectByName(`Bip01_${name}`)!
    const spot = (name: string) => bone(name).getWorldPosition(new THREE.Vector3())
    const aim = (from: string, to: string, x: number, y: number, z: number) => {
      const turn = new THREE.Quaternion().setFromUnitVectors(spot(to).sub(spot(from)).normalize(), new THREE.Vector3(x, y, z).normalize())
      const own = bone(from)
      own.quaternion.copy(own.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turn).multiply(own.getWorldQuaternion(new THREE.Quaternion())))
      stage.updateMatrixWorld(true)
    }
    for (const [from, to, x, y, z] of ([
      [['L_UpperArm', 'L_Forearm', 0.62, -0.75, -0.15], ['L_Forearm', 'L_Hand', -0.72, -0.5, 0.42], ['L_Hand', 'L_Finger2', -0.8, -0.3, 0.3], ['R_UpperArm', 'R_Forearm', -0.32, -0.93, 0.05], ['R_Forearm', 'R_Hand', -0.05, -0.75, 0.6], ['L_Thigh', 'L_Calf', 0.16, -0.97, 0.2], ['L_Calf', 'L_Foot', 0.04, -0.99, -0.1], ['R_Thigh', 'R_Calf', -0.06, -1, 0], ['R_Calf', 'R_Foot', -0.02, -1, -0.02], ['Neck', 'Head', 0.1, 0.98, 0.1]],
      [['L_UpperArm', 'L_Forearm', 0.34, -0.92, 0.08], ['L_Forearm', 'L_Hand', -0.35, 0.3, 0.88], ['R_UpperArm', 'R_Forearm', -0.6, -0.76, -0.2], ['R_Forearm', 'R_Hand', 0.7, -0.52, 0.42], ['R_Hand', 'R_Finger2', 0.8, -0.3, 0.3], ['R_Thigh', 'R_Calf', -0.16, -0.97, 0.18], ['R_Calf', 'R_Foot', -0.04, -0.99, -0.1], ['L_Thigh', 'L_Calf', 0.06, -1, 0], ['L_Calf', 'L_Foot', 0.02, -1, -0.02], ['Neck', 'Head', -0.1, 0.98, 0.12]],
    ] as [string, string, number, number, number][][])[k]) aim(from, to, x, y, z)
    const skins: THREE.BufferGeometry[] = []
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || (o.material as THREE.MeshStandardMaterial).alphaTest) return
      const shell = new THREE.BufferGeometry()
      const count = o.geometry.getAttribute('position').count
      const place = new Float32Array(count * 3)
      const v = new THREE.Vector3()
      for (let i = 0; i < count; i++) o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).toArray(place, i * 3)
      shell.setAttribute('position', new THREE.BufferAttribute(place, 3))
      shell.setIndex(o.geometry.index ?? Array.from({ length: count }, (_, i) => i))
      const smooth = mergeVertices(shell, 0.0005)
      smooth.computeVertexNormals()
      smooth.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(smooth.getAttribute('position').count * 2), 2))
      skins.push(smooth)
    })
    return { skins, right: spot('R_Hand'), left: spot('L_Hand'), hips: spot('Pelvis'), chest: spot('Spine2'), head: spot('Head') }
  })

  for (const [k, z] of [-262.35, -252.55].entries()) {
    const ground = height(1108.6, z)
    move(1108.3, ground, z, -Math.PI / 2)
    box(rough, -1.75, 1.75, -1, 0.28, -3.3, 0.12, 0x9a9892)
    box(paint, -1.5, 1.5, 0.28, 4.1, -3.05, -2.75, YELLOW, 1.05)
    for (const s of [-1.42, 1.42]) box(paint, s - 0.19, s + 0.19, 0.28, 4.1, -3.12, -2.62, WHITE)
    for (const s of [-1.22, 1.22]) for (const v of [-0.38, -2.2]) column(s, 0.4, v, 3.72, 0.25)
    box(paint, -1.55, 1.55, 4.1, 4.42, -3.1, -0.08, WHITE)
    box(paint, -1.62, 1.62, 4.42, 4.5, -3.17, -0.01, WHITE)
    box(paint, -1.52, 1.52, 4.5, 4.76, -3.08, -0.1, WHITE)
    for (let i = 0; i < 15; i++) box(paint, -1.6 + i * 0.22, -1.49 + i * 0.22, 4.7, 4.8, -0.1, 0.12, WHITE)
    for (const [y0, y1, d] of [[4.76, 4.84, 0.16], [4.84, 4.98, 0.3], [4.98, 5.06, 0.38]]) box(paint, -1.55 - d, 1.55 + d, y0, y1, -3.1 - d, -0.08 + d, WHITE)
    box(paint, -1.5, 1.5, 5.06, 5.36, -3.05, -0.2, WHITE)
    box(paint, -1.05, 1.05, 5.36, 5.72, -2.7, -0.12, WHITE)
    box(paint, -1.1, 1.1, 5.72, 5.78, -2.75, -0.06, WHITE)
    box(paint, -1.55, 1.55, 5.36, 5.42, -3.1, -0.15, WHITE)
    box(rough, -0.52, 0.52, 0.28, 0.72, -1.95, -0.92, 0xc4c1ba)
    box(paint, -0.44, 0.44, 0.72, 0.84, -1.87, -1, WHITE)
    solid(-1.7, 1.7, -1, 5.5, -3.2, 0)
    put(shine, new THREE.SphereGeometry(0.1, 12, 8).translate(0, 3.9, -0.55))
    bar(metal, [0, 4.1, -0.55], [0, 3.98, -0.55], 0.03, IRON, 6)
    lamp(-1, 3.1, 2.6, 60, 9, [1, 0.88, 0.7])

    const { skins, right, left, hips, chest, head } = statues[k]
    frame.multiply(new THREE.Matrix4().makeTranslation(0, 0.83, -1.42)).scale(new THREE.Vector3(1.26, 1.26, 1.26))
    for (const skin of skins) put(chalk, skin)
    if (k) {
      const peak = new THREE.SphereGeometry(0.138, 24, 10).scale(0.98, 0.36, 1.1).rotateX(0.1)
      put(chalk, peak.translate(head.x, head.y + 0.185, head.z + 0.015))
      put(chalk, new THREE.CylinderGeometry(0.105, 0.115, 0.016, 16, 1, false, -1.1, 2.2).rotateX(0.16).translate(head.x, head.y + 0.152, head.z + 0.052))
      bar(chalk, [left.x - 0.02, left.y - 0.12, left.z + 0.04], [left.x + 0.02, left.y + 0.34, left.z + 0.1], 0.022)
      for (const s of [-1, 1]) put(chalk, new THREE.BoxGeometry(0.036, 0.075, 0.045).rotateZ(s * 0.3).translate(left.x + 0.02 + s * 0.036, left.y + 0.385, left.z + 0.1))
      box(chalk, left.x - 0.04, left.x + 0.08, left.y + 0.31, left.y + 0.37, left.z + 0.075, left.z + 0.125)
    } else {
      const apron = new THREE.CylinderGeometry(0.205, 0.27, 0.72, 20, 6, true, -1.25, 2.5).scale(1, 1, 0.82)
      const p = apron.getAttribute('position')
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 46) * 0.012 * (0.5 - p.getY(i)))
      apron.computeVertexNormals()
      put(chalk, apron.translate(hips.x, hips.y - 0.28, hips.z))
      put(chalk, new THREE.CylinderGeometry(0.17, 0.205, 0.46, 18, 1, true, -0.75, 1.5).scale(1, 1, 0.92).translate(chest.x, hips.y + 0.3, hips.z + 0.02))
      put(chalk, new THREE.TorusGeometry(0.2, 0.02, 6, 26).rotateX(Math.PI / 2).scale(1, 1, 0.86).translate(hips.x, hips.y + 0.08, hips.z))
      bar(chalk, [right.x, right.y + 0.3, right.z + 0.1], [right.x - 0.05, 0.12, right.z + 0.16], 0.021)
      box(chalk, right.x - 0.14, right.x + 0.05, 0, 0.15, right.z + 0.08, right.z + 0.24)
    }
  }

  const railing = (z0: number, z1: number, x: number, high: number) => {
    const [long, y] = [z1 - z0, height(x, (z0 + z1) / 2)]
    move(x, y, z0, -Math.PI / 2)
    const count = Math.round(long / 0.155)
    for (let i = 0; i <= count; i++) {
      const u = (i / count) * long
      box(metal, u - 0.014, u + 0.014, 0.15, high, -0.014, 0.014, 0x9b9a92)
      if (i % 2 === 0) put(metal, new THREE.ConeGeometry(0.036, 0.2, 4).translate(u, high + 0.1, 0), 0x9b9a92)
    }
    for (const v of [0.3, high - 0.78, high - 0.28]) box(metal, 0, long, v - 0.03, v + 0.03, -0.03, 0.03, 0x9b9a92)
    const [unit, low] = [0.5, high - 0.72]
    const keys = Math.floor(long / unit)
    for (let i = 0; i < keys; i++) {
      const u = (long - keys * unit) / 2 + i * unit
      for (const [a, b, c, d] of [[0, 0.04, 0, 0.36], [0, 0.4, 0.32, 0.36], [0.36, 0.4, 0.09, 0.36], [0.14, 0.4, 0.09, 0.13], [0.14, 0.18, 0.09, 0.25], [0, 0.5, 0, 0.04]]) box(metal, u + a, u + b, low + c, low + d, 0.02, 0.05, 0xa9a79e)
    }
    solid(0, long, -0.5, high, -0.06, 0.06)
  }
  const [iron, gate] = [1110.9, [-260.75, -254.15]]
  railing(gate[0], -257.47, iron, 2.75)
  railing(-257.43, gate[1], iron, 2.75)
  move(iron, height(iron, -257.45), -257.45, -Math.PI / 2)
  for (const u of [-3.3, -0.06, 0.06, 3.3]) box(metal, u - 0.05, u + 0.05, -0.2, 2.9, -0.05, 0.05, 0x85847c)
  picture(signs, 0.62, 0.46, [0, 1300, 320, 1540], atlas, [-1.4, 1.5, 0.06])
  railing(-250.85, -246.3, iron, 2.6)
  const pillars = [-246, -240, -234, -228, -222]
  pillars.forEach((z, i) => {
    const y = height(iron, z)
    move(iron, y, z, -Math.PI / 2)
    box(paint, -0.48, 0.48, -0.6, 0.35, -0.48, 0.48, 0xc9c5ba)
    box(paint, -0.4, 0.4, 0.35, 2.55, -0.4, 0.4, WHITE)
    for (const [d, y0, y1] of [[0.46, 2.55, 2.66], [0.53, 2.66, 2.78], [0.42, 2.78, 2.9]]) box(paint, -d, d, y0, y1, -d, d, WHITE)
    solid(-0.48, 0.48, -0.6, 2.8, -0.48, 0.48)
    if (i === 4) return
    box(rough, 0.4, 5.6, -0.8, 0.4, -0.14, 0.14, 0x9a9892)
    for (let u = 0.55; u < 5.5; u += 0.14) box(metal, u - 0.012, u + 0.012, 0.4, 2.25, -0.012, 0.012, 0x4d5150)
    for (const v of [0.55, 1.4, 2.1]) box(metal, 0.4, 5.6, v - 0.025, v + 0.025, -0.025, 0.025, 0x4d5150)
    solid(0.4, 5.6, -0.6, 2.3, -0.1, 0.1)
  })
  for (const [z0, z1, up] of [[-250.85, -222, 2.9], [-260.7, -254.2, 3.1]]) {
    move(iron, 0, z0, -Math.PI / 2)
    const turns = Math.round((z1 - z0) / 0.42)
    const path = Array.from({ length: turns * 9 + 1 }, (_, i) => {
      const [u, a] = [(i / (turns * 9)) * (z1 - z0), (i / 9) * Math.PI * 2]
      return new THREE.Vector3(u + Math.sin(a * 0.5) * 0.12, height(iron, z0 + u) + up + 0.05 + Math.sin(a) * 0.27, Math.cos(a) * 0.27)
    })
    path.slice(1).forEach((p, i) => bar(metal, path[i].toArray(), p.toArray(), 0.008, 0x9a9c9e, 3))
    for (let u = 0; u < z1 - z0; u += 3) bar(metal, [u, height(iron, z0 + u) + up - 1.1, 0], [u, height(iron, z0 + u) + up + 0.35, 0], 0.02, 0x6b6e70, 5)
  }

  move(1115.5, height(1115.5, -260), -260, -Math.PI / 2)
  box(paint, -1.3, 1.3, -0.4, 2.6, -2.4, 0, 0xd8d2c2)
  box(metal, -1.55, 1.55, 2.6, 2.75, -2.65, 0.25, 0x3f4a55)
  picture(glass, 1.7, 1.1, cell(1), [2048, 1024], [0, 1.65, 0.02])
  picture(glass, 1.7, 1.1, cell(0), [2048, 1024], [1.32, 1.65, -1.2], Math.PI / 2)
  for (const x of [-0.85, 0, 0.85]) box(metal, x - 0.035, x + 0.035, 1.1, 2.2, 0.01, 0.06, WHITE)
  for (const y of [1.1, 2.2]) box(metal, -0.88, 0.88, y - 0.035, y + 0.035, 0.01, 0.07, WHITE)
  solid(-1.3, 1.3, -0.4, 2.7, -2.4, 0)
  box(metal, 1.75, 2.05, -0.3, 1.05, -0.4, -0.1, 0xd8b021)
  for (let i = 0; i < 9; i++) box(metal, 2.05 + i * 0.52, 2.57 + i * 0.52, 0.86, 0.98, -0.3, -0.24, i % 2 ? RED : WHITE)
  lamp(1.6, 3, 1.4, 50, 13)

  const heart = [1050.6, -290.5]
  const flat = height(heart[0], heart[1])
  move(heart[0], flat, heart[1])
  for (const [radius, count, gaps, high] of [[6.3, 40, 0, 0.3], [16.1, 84, 4, 0.22], [18.9, 96, 4, 0.22]]) for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2
    if (gaps && Math.min(...[0, 1, 2, 3, 4].map((k) => Math.abs(a - (k * Math.PI) / 2))) < 2 / radius) continue
    const [x, z] = [Math.cos(a) * radius, Math.sin(a) * radius]
    const y = height(heart[0] + x, heart[1] + z) - flat
    put(rough, new THREE.BoxGeometry(((Math.PI * 2) / count) * radius - 0.02, high + 0.4, 0.2).rotateY(-a - Math.PI / 2).translate(x, y + (high - 0.4) / 2 + roll(i) * 0.02, z), i % 7 ? 0xb9b7b0 : 0xa09d95)
  }
  const mound = new THREE.CircleGeometry(6.2, 64, 0).rotateX(-Math.PI / 2)
  put(drift, mound.translate(0, 0.16, 0))
  put(drift, new THREE.SphereGeometry(4.6, 40, 10, 0, 6.3, 0, 0.62).scale(1, 0.42, 1).translate(0, -1.2, 0))
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4
    const d = 1.8 + roll(i) * 3.6
    for (let k = 0; k < 5; k++) bar(metal, [Math.cos(a) * d, 0.1, Math.sin(a) * d], [Math.cos(a) * d + (roll(i + k) - 0.5) * 0.4, 0.45 + roll(k * i) * 0.3, Math.sin(a) * d + (roll(i * 3 + k) - 0.5) * 0.4], 0.008, 0x4a3524, 3)
  }

  const legs = [0, 1, 2].map((i) => Math.PI / 2 + (i * Math.PI * 2) / 3)
  put(rough, new THREE.CylinderGeometry(1.35, 1.5, 0.75, 6).translate(0, 0.35, 0), 0xa9a7a0)
  for (const a of legs) {
    const at = (d: number, y: number) => [Math.cos(a) * d, y, Math.sin(a) * d]
    bar(metal, at(0.95, 0.6), at(0.42, 4.4), 0.1, 0xa9adb0, 12)
    bar(metal, at(0.42, 4.4), at(0.42, 11.4), 0.1, 0xa9adb0, 12)
    bar(metal, at(0.42, 11.4), at(0.95, 12.3), 0.07, 0xa9adb0, 10)
    bar(metal, at(0.95, 12.3), at(0.1, 12), 0.05, 0xa9adb0, 8)
  }
  for (const y of [2.6, 4.4, 6.7, 9, 11.4]) put(metal, new THREE.CylinderGeometry(0.6, 0.6, 0.09, 3).translate(0, y, 0), 0x8f9498)
  for (let y = 4.4; y < 11; y += 2.3) for (const [i, a] of legs.entries()) {
    const b = legs[(i + 1) % 3]
    bar(metal, [Math.cos(a) * 0.42, y, Math.sin(a) * 0.42], [Math.cos(b) * 0.42, y + 2.3, Math.sin(b) * 0.42], 0.025, 0x8f9498, 6)
  }
  bar(metal, [0, 11.4, 0], [0, 16.4, 0], 0.045, 0xc4c8ca, 10)
  put(metal, new THREE.SphereGeometry(0.1, 12, 8).translate(0, 16.45, 0), 0xc9a13c)
  const cloth = new THREE.PlaneGeometry(2.6, 1.7, 20, 8).translate(1.32, 15.4, 0)
  const [q, w] = [cloth.getAttribute('position'), cloth.getAttribute('uv')]
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i)
    w.setXY(i, (1040 + w.getX(i) * 570) / 2048, 1 - (4 + (1 - w.getY(i)) * 376) / 2048)
    q.setXYZ(i, x * 0.93, q.getY(i) - x * x * 0.07 + Math.sin(x * 2.4) * 0.05, Math.sin(x * 3.1 + q.getY(i) * 0.7) * 0.17 * Math.min(1, x))
  }
  cloth.computeVertexNormals()
  put(signs, cloth.rotateY(0.5))
  for (let i = 0; i < 8; i++) {
    const [x, yaw] = [(i - 3.5) * 1.06, i % 2 ? 0.3 : -0.3]
    for (const s of [0, Math.PI]) {
      const out = s ? -0.04 : 0.04
      picture(signs, 1, 1.36, [i * 254 + 1, 641, i * 254 + 249, 979], atlas, [x + Math.sin(yaw) * out, 3.05, 0.75 + Math.cos(yaw) * out], yaw + s)
    }
    put(metal, new THREE.BoxGeometry(1.05, 1.42, 0.05).rotateY(yaw).translate(x, 3.05, 0.75), 0x5c6166)
  }
  box(metal, -4.4, 4.4, 3.84, 4.24, 0.7, 0.8, 0x1f3f7a)
  for (const s of [0, Math.PI]) picture(signs, 4.6, 0.38, [0, 532, 1024, 616], atlas, [0, 4.04, 0.75 + (s ? -0.06 : 0.06)], s)
  for (const y of [2.28, 3.82]) box(metal, -4.4, 4.4, y - 0.04, y + 0.04, 0.71, 0.79, 0x8f9498)
  for (const x of [-4.3, 4.3]) bar(metal, [x, 0, 0.75], [x, 4.24, 0.75], 0.06, 0x8f9498)
  for (const s of [-1, 1]) bar(metal, [s * 0.36, 2.6, -0.2], [s * 1, 2.28, 0.75], 0.04, 0x8f9498)
  solid(-1.3, 1.3, -0.5, 6, -1.3, 1.3)
  solid(-4.4, 4.4, 1.9, 4.2, 0.6, 0.9)
  for (const s of [-1, 1]) {
    for (const v of [4.4, -3]) {
      box(metal, s * 2.4 - 0.18, s * 2.4 + 0.18, 0.2, 0.5, v - 0.12, v + 0.12, IRON)
      box(shine, s * 2.4 - 0.14, s * 2.4 + 0.14, 0.5, 0.52, v - 0.09, v + 0.09)
    }
    lamp(s * 2.6, 1.7, 5, 60, 12, [1, 0.88, 0.7])
  }
  lamp(0, 2, -4, 60, 13, [1, 0.88, 0.7])

  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4
    const [x, z] = [heart[0] + Math.cos(a) * 14.9, heart[1] + Math.sin(a) * 14.9]
    move(x, height(x, z), z, -a - Math.PI / 2)
    for (const s of [-0.8, 0.8]) {
      box(rough, s - 0.09, s + 0.09, -0.3, 0.42, -0.24, 0.24, 0xa5a29a)
      put(metal, new THREE.BoxGeometry(0.06, 0.55, 0.06).rotateX(-0.2).translate(s, 0.68, -0.27), IRON)
    }
    for (const v of [-0.17, -0.02, 0.13]) box(metal, -1.05, 1.05, 0.42, 0.47, v - 0.06, v + 0.06, 0x6d4a2c)
    for (const y of [0.64, 0.82]) put(metal, new THREE.BoxGeometry(2.1, 0.12, 0.04).rotateX(-0.2).translate(0, y, -0.22 - (y - 0.6) * 0.25), 0x6d4a2c)
    solid(-1.05, 1.05, -0.3, 0.9, -0.3, 0.24)
    if (i % 2) continue
    put(rough, new THREE.CylinderGeometry(0.27, 0.2, 0.62, 14, 1, true).translate(1.6, 0.31, 0), 0xb0ada5)
    put(metal, new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14).translate(1.6, 0.45, 0), 0x15130f)
    put(metal, new THREE.CylinderGeometry(0.09, 0.13, 0.7, 12).translate(-1.7, 0.35, 0), IRON)
    bar(metal, [-1.7, 0.6, 0], [-1.7, 3.6, 0], 0.045, IRON, 10)
    put(metal, new THREE.CylinderGeometry(0.3, 0.12, 0.12, 14).translate(-1.7, 4.02, 0), IRON)
    put(shine, new THREE.SphereGeometry(0.17, 16, 12).translate(-1.7, 3.8, 0))
    lamp(-1.7, 3.8, 0, 85)
  }

  for (const [x, z, yaw, reach] of [[1106.3, -265.2, -Math.PI / 2, 19], [1106.2, -304.5, -Math.PI / 2, 19], ...(LOOK.bare ? [] : [[1088.9, -274, Math.PI / 2, 22], [1088.9, -309, Math.PI / 2, 22], [1057.4, -240.9, Math.PI, 22], [1088, -242.2, Math.PI, 22], [1029, -242.4, Math.PI, 22]])]) {
    move(x, height(x, z), z, yaw)
    put(metal, new THREE.CylinderGeometry(0.055, 0.11, 8.6, 12).translate(0, 4.2, 0), 0x8a8f93)
    put(metal, new THREE.CylinderGeometry(0.14, 0.16, 1, 12).translate(0, 0.4, 0), 0x777c80)
    const arc = Array.from({ length: 7 }, (_, i) => [0, 8.4 + Math.sin((i / 6) * 1.35) * 1.1, (1 - Math.cos((i / 6) * 1.35)) * 2.2])
    arc.slice(1).forEach((p, i) => bar(metal, arc[i], p, 0.045, 0x8a8f93, 8))
    box(metal, -0.14, 0.14, 9.42, 9.55, 1.65, 2.35, 0x6a6e72)
    box(shine, -0.1, 0.1, 9.4, 9.42, 1.75, 2.25)
    lamp(0, 7.5, 2, 190, reach)
    solid(-0.15, 0.15, -0.5, 8, -0.15, 0.15)
  }

  for (const [i, [x, z, a, long]] of ([[1098.8, -262.4, 0.3, 2.3], [1100.4, -267.6, -0.5, 1.5], [1099.2, -273.6, 1.2, 1.7], [1101.4, -279.2, 0.1, 1.2], [1099.1, -284.6, 1.45, 2.2], [1099.3, -296.6, 1.65, 2.2], [1100.6, -301.2, 0.9, 1.3]] as number[][]).entries()) {
    move(x, height(x, z), z, a)
    const block = new THREE.BoxGeometry(long, 0.85, 0.8, 9, 5, 5)
    const p = block.getAttribute('position')
    for (let k = 0; k < p.count; k++) {
      const [px, py, pz] = [p.getX(k), p.getY(k), p.getZ(k)]
      const worn = 0.95 - 0.16 * (Math.abs((px / long) * 2) ** 6 + Math.abs(py / 0.425) ** 6 + Math.abs(pz / 0.4) ** 6 > 1.5 ? 1 : 0) - roll(Math.round(px * 40) + Math.round(py * 60) * 7 + Math.round(pz * 50) * 13 + i) * 0.09
      p.setXYZ(k, px * (0.5 + worn / 2), py * worn, pz * worn)
    }
    block.computeVertexNormals()
    put(rough, block.translate(0, 0.33, 0), [0xc9c6bd, 0xbdb7aa, 0xd2cfc6][i % 3])
    for (const s of [-1, 1]) put(metal, new THREE.TorusGeometry(0.09, 0.012, 4, 10, Math.PI).translate(s * long * 0.27, 0.72, 0), 0x5b3a26)
    solid(-long / 2, long / 2, -0.2, 0.74, -0.38, 0.38)
  }

  for (const [x, z, size, high] of [[1100.6, -308.6, 3.4, 1.9], [1103.4, -311, 2.4, 1.3], [1106.2, -270.6, 1.1, 0.5], [1106.3, -299.3, 1.2, 0.55], [1106.4, -276.7, 0.9, 0.4], [1105.8, -316.6, 2, 0.8], ...(LOOK.bare ? [] : [[1087.6, -318.6, 2.8, 1.5], [1085.4, -315.4, 1.7, 0.8], [1096.8, -245.4, 2.6, 1.5], [1099.6, -243.4, 1.8, 0.9], [1036, -245, 3, 1.6], [1032.6, -246.4, 2, 0.9], [1089.2, -283.8, 1, 0.5], [1089.3, -302, 1.2, 0.55], [1018, -246.2, 2.2, 1]])]) {
    move(x, height(x, z), z)
    const pile = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2)
    const p = pile.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)]
      const bump = 1 + 0.12 * Math.sin(a * 5 + x) * Math.cos(c * 6 + z) + 0.06 * Math.sin(a * 17 + b * 11) * Math.sin(c * 15 + x) + 0.03 * Math.sin(a * 41) * Math.sin(c * 37 + b * 23)
      p.setXYZ(i, a * size * bump, (b ** 1.35) * high * bump - 0.05, c * size * 0.8 * bump)
    }
    const heap = mergeVertices(pile.deleteAttribute('normal').deleteAttribute('uv'), 0.001)
    heap.computeVertexNormals()
    heap.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(heap.getAttribute('position').count * 2), 2))
    put(drift, heap)
    if (high > 1) for (const [k, s] of [[0.78, 0.5], [0.45, 0.85]]) solid(-size * k, size * k, -0.3, high * s, -size * k * 0.75, size * k * 0.75)
  }

  if (!LOOK.bare) {
    const sheet = document.createElement('canvas')
    sheet.width = 1024
    sheet.height = 512
    const k = sheet.getContext('2d')!
    k.fillStyle = '#0a0c10'
    k.fillRect(0, 0, 1024, 512)
    const cabin = (x: number, w: number, h: number, heads: number[][]) => {
      const wall = k.createLinearGradient(0, 0, 0, h)
      wall.addColorStop(0, '#e9dcae')
      wall.addColorStop(0.5, '#a58d5c')
      wall.addColorStop(1, '#4e4230')
      k.fillStyle = wall
      k.fillRect(x, 0, w, h)
      k.fillStyle = '#fff8de'
      k.fillRect(x, 8, w, 9)
      for (const [px, tall, tone] of heads) {
        k.fillStyle = '#3a2f34'
        k.beginPath()
        k.roundRect(x + px - 30, h - 58, 60, 70, 14)
        k.fill()
        if (!tall) continue
        k.fillStyle = ['#23303c', '#5a2826', '#2c3a2c', '#1f2126'][tone]
        k.beginPath()
        k.ellipse(x + px, h - 8, 31, 50, 0, 0, 7)
        k.fill()
        k.fillStyle = '#b98562'
        k.beginPath()
        k.ellipse(x + px, h - 72, 13, 17, 0, 0, 7)
        k.fill()
        k.fillStyle = ['#17181c', '#6b1f24', '#2b3f58', '#3b3b3b'][(tone + 1) % 4]
        k.beginPath()
        k.ellipse(x + px, h - 82, 16, 13, 0, 0, 7)
        k.fill()
      }
      k.fillStyle = '#2a2723'
      for (let i = 0; i < 4; i++) k.fillRect(x + ((i + 0.5) * w) / 4, 0, 4, h)
    }
    cabin(0, 768, 160, [[60, 1, 0], [170, 0, 0], [270, 1, 1], [360, 1, 3], [470, 0, 0], [560, 1, 2], [680, 0, 0]])
    cabin(780, 244, 160, [[60, 1, 3], [180, 0, 0]])
    const plate = (text: string, x: number, y: number, w: number, h: number, back: string, ink: string, size: number) => {
      k.fillStyle = back
      k.fillRect(x, y, w, h)
      k.fillStyle = ink
      k.textAlign = 'center'
      k.textBaseline = 'middle'
      k.font = `600 ${size}px "Oswald", Arial, sans-serif`
      k.fillText(text, x + w / 2, y + h / 2 + 3, w - 16)
    }
    plate('СЛУЖЕБНЫЙ', 0, 170, 420, 76, '#17130c', '#ffb43c', 58)
    plate('ПИРОЖКИ · ЧАЙ · КОФЕ', 430, 170, 590, 90, '#8c241c', '#fff0d0', 62)
    k.fillStyle = '#e2b56c'
    k.fillRect(0, 270, 512, 242)
    k.fillStyle = '#fff3cf'
    k.fillRect(0, 276, 512, 16)
    for (let shelf = 0; shelf < 3; shelf++) {
      k.fillStyle = '#6d4526'
      k.fillRect(0, 350 + shelf * 60, 512, 7)
      for (let i = 0; i < 17; i++) {
        k.fillStyle = [`#b3261e`, '#d9a441', '#39583a', '#e8dcc0', '#8a5a30'][(i * 7 + shelf * 3) % 5]
        k.fillRect(8 + i * 30, 350 + shelf * 60 - 16 - ((i * 5) % 4) * 7, 20, 16 + ((i * 5) % 4) * 7)
      }
    }
    k.fillStyle = '#7c3a3a'
    k.beginPath()
    k.ellipse(330, 512, 62, 96, 0, 0, 7)
    k.fill()
    k.fillStyle = '#c08a66'
    k.beginPath()
    k.ellipse(330, 398, 26, 32, 0, 0, 7)
    k.fill()
    k.fillStyle = '#f2efe6'
    k.beginPath()
    k.ellipse(330, 376, 30, 18, 0, 0, 7)
    k.fill()
    const painted = new THREE.CanvasTexture(sheet)
    painted.colorSpace = THREE.SRGBColorSpace
    painted.anisotropy = 8
    const cosy = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.12, emissiveMap: painted, emissive: 0xffffff, emissiveIntensity: 0.6 })
    cosy.defines!.CLEAN = ''
    const size = [1024, 512]

    const depot = height(1060, -246)
    move(1060.5, depot + 0.03, -246)
    const arch = (x: number) => Array.from({ length: 9 }, (_, i) => [x + 0.52 * Math.cos((i / 8) * Math.PI), 0.44 + 0.52 * Math.sin((i / 8) * Math.PI)])
    const side = new THREE.Shape([[3.5, 0.44], [3.62, 0.9], [3.5, 1.55], [3.3, 2.62], [3.05, 2.82], [-3.35, 2.82], [-3.6, 2.6], [-3.65, 0.6], [-3.5, 0.44], ...arch(-1.75).reverse(), ...arch(1.95).reverse()].map(([a, b]) => new THREE.Vector2(a, b)))
    put(metal, new THREE.ExtrudeGeometry(side, { depth: 2.24, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 }).translate(0, 0, -1.12), 0xc9ccc8)
    box(metal, -3.4, 3.2, 0.42, 0.62, -1.05, 1.05, 0x16181b)
    for (const s of [-1, 1]) {
      const out = s * 1.215
      const turned = s > 0 ? 0 : Math.PI
      box(metal, -3.55, 3.45, 1.02, 1.3, Math.min(out, out - s * 0.02), Math.max(out, out - s * 0.02), 0x24528c)
      box(metal, -3.4, 3.12, 1.5, 2.46, Math.min(out, out - s * 0.02), Math.max(out, out - s * 0.02), 0x111316)
      for (let i = 0; i < 6; i++) if (s < 0 || i !== 5) picture(cosy, 0.98, 0.84, [i * 128 + 6, 4, i * 128 + 122, 156], size, [-2.86 + i * 1.09, 1.98, out + s * 0.012], turned)
      if (s > 0) {
        box(metal, 2.12, 3.04, 0.5, 2.5, 1.2, 1.235, 0x2f5f9a)
        for (const x of [2.36, 2.8]) picture(cosy, 0.36, 1.5, [x < 2.5 ? 640 : 700, 4, x < 2.5 ? 690 : 750, 156], size, [x, 1.68, 1.245])
      }
      for (const x of [-1.75, 1.95]) {
        put(metal, new THREE.CylinderGeometry(0.46, 0.46, 0.3, 20).rotateX(Math.PI / 2).translate(x, 0.42, s * 1.13), 0x15161a)
        put(metal, new THREE.CylinderGeometry(0.25, 0.27, 0.05, 14).rotateX(Math.PI / 2).translate(x, 0.42, s * 1.29), 0x9a9ea0)
        put(metal, new THREE.TorusGeometry(0.52, 0.045, 5, 14, Math.PI).translate(x, 0.44, s * 1.22), 0x1b1d20)
      }
      put(metal, new THREE.CylinderGeometry(0.15, 0.15, 0.05, 14).rotateZ(Math.PI / 2).translate(3.63, 0.92, s * 0.86), 0x8f9498)
      put(shine, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14).rotateZ(Math.PI / 2).translate(3.65, 0.92, s * 0.86))
      box(metal, -3.75, -3.69, 0.72, 1.36, s * 0.93 - 0.14, s * 0.93 + 0.14, 0x16181b)
      put(alarm, new THREE.BoxGeometry(0.04, 0.3, 0.2).translate(-3.76, 0.91, s * 0.93))
      put(metal, new THREE.BoxGeometry(0.04, 0.17, 0.2).translate(-3.76, 1.21, s * 0.93), 0xd98a22)
      box(metal, -3.62, -3.56, 0.14, 0.42, s * 1.05 - 0.2, s * 1.05 + 0.2, 0x0d0e10)
      bar(metal, [3.3, 2.2, s * 1.2], [3.62, 2.3, s * 1.42], 0.018, 0x16181b, 5)
      box(metal, 3.56, 3.62, 1.85, 2.3, s * 1.42 - 0.1, s * 1.42 + 0.1, 0x16181b)
    }
    const screen = new THREE.PlaneGeometry(2.1, 0.92)
    const pane = screen.getAttribute('uv')
    for (let i = 0; i < 4; i++) pane.setXY(i, (784 + pane.getX(i) * 236) / 1024, 1 - (4 + (1 - pane.getY(i)) * 152) / 512)
    put(cosy, screen.rotateX(-0.185).rotateY(Math.PI / 2).translate(3.53, 1.98, 0))
    box(metal, -3.76, -3.68, 1.45, 2.4, -0.92, 0.92, 0x0e1013)
    picture(cosy, 1.6, 0.76, [404, 4, 534, 156], size, [-3.775, 1.92, 0], -Math.PI / 2)
    for (const y of [0.74, 1.34]) box(metal, -3.75, -3.69, y - 0.015, y + 0.015, -0.7, 0.7, 0x2a2d31)
    for (const z of [-0.7, 0.7]) box(metal, -3.75, -3.69, 0.74, 1.34, z - 0.015, z + 0.015, 0x2a2d31)
    for (let i = 0; i < 4; i++) box(metal, -3.74, -3.69, 1.14 + i * 0.045, 1.16 + i * 0.045, -0.5, 0.5, 0x16181b)
    box(metal, -3.75, -3.69, 0.8, 1.02, -0.32, 0.32, 0x2a2d31)
    picture(signs, 0.56, 0.14, [1640, 0, 2040, 100], atlas, [-3.76, 0.91, 0], -Math.PI / 2)
    put(drift, new RoundedBoxGeometry(6.2, 0.16, 2.08, 3, 0.08).translate(-0.15, 2.9, 0))
    picture(cosy, 1.3, 0.24, [2, 172, 418, 244], size, [3.42, 2.6, 0], Math.PI / 2)
    box(metal, 3.55, 3.74, 0.4, 0.62, -1.15, 1.15, 0x24282d)
    box(metal, -3.92, -3.68, 0.36, 0.68, -1.23, 1.23, 0x1b1d20)
    solid(-3.7, 3.7, 0.1, 2.9, -1.2, 1.2)
    lamp(6, 0.9, 0, 46, 10, [1, 0.88, 0.68])
    lamp(0, 1.9, 2, 20, 6, [1, 0.82, 0.56])

    move(1069.5, height(1069.5, -242), -241.8, Math.PI)
    for (const x of [-1.9, 1.9]) for (const z of [-0.65, 0.65]) box(metal, x - 0.04, x + 0.04, -0.2, 2.45, z - 0.04, z + 0.04, 0x2c4f78)
    box(metal, -2.2, 2.2, 2.45, 2.56, -0.95, 1.05, 0x2c4f78)
    for (const y of [0.5, 1.1, 1.7, 2.3]) box(metal, -1.9, 1.9, y - 0.02, y + 0.02, -0.68, -0.64, 0x2c4f78)
    for (let i = 0; i < 19; i++) box(metal, -1.88 + i * 0.2, -1.7 + i * 0.2, 0.15, 2.35, -0.7, -0.685, 0x8fa3b4)
    for (const v of [-0.4, -0.25, -0.1]) box(metal, -1.6, 1.6, 0.46, 0.5, v - 0.055, v + 0.055, 0x7a5230)
    for (const x of [-1.4, 0, 1.4]) box(metal, x - 0.03, x + 0.03, -0.1, 0.46, -0.42, -0.1, 0x2a2d31)
    solid(-1.95, 1.95, 0, 2.5, -0.75, -0.6)
    solid(-1.6, 1.6, 0, 0.5, -0.5, 0)
    box(shine, -0.7, 0.7, 2.42, 2.45, -0.05, 0.05)
    lamp(0, 2.2, 0.6, 38, 8, [1, 0.86, 0.66])

    move(1078.4, height(1078.4, -240.4), -240.6, Math.PI)
    box(metal, -1.5, 1.5, -0.2, 2.5, -1.1, 1, 0x7f2a22)
    box(metal, -1.75, 1.75, 2.5, 2.62, -1.3, 1.45, 0x3a1c18)
    box(metal, -1.5, 1.5, 2.62, 3.08, 0.98, 1.06, 0x8c241c)
    picture(cosy, 2.9, 0.42, [432, 172, 1018, 258], size, [0, 2.85, 1.075])
    picture(cosy, 2.4, 1.1, [2, 272, 510, 510], size, [0, 1.62, 1.015])
    for (const x of [-1.22, 0.3, 1.22]) box(metal, x - 0.03, x + 0.03, 1.05, 2.2, 1.0, 1.05, WHITE)
    for (const y of [1.05, 2.2]) box(metal, -1.25, 1.25, y - 0.035, y + 0.035, 1.0, 1.06, WHITE)
    box(metal, -1.35, 1.35, 0.96, 1.01, 1, 1.32, 0xb98250)
    solid(-1.5, 1.5, -0.2, 2.6, -1.1, 1)
    lamp(0, 2, 2, 60, 10, [1, 0.8, 0.52])

    const beads = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2) })
    for (const [x, z, size2, turns] of [[1072, -267, 0.95, 9], [1074, -272, 0.95, 8], [1032.3, -272, 1.16, 8]]) {
      move(x, height(x, z), z)
      for (let i = 0; i < 300; i++) {
        const v = (i + 0.5) / 300
        const a = Math.sqrt(v) * turns * Math.PI * 2 + x
        const r = ((1 - v * 0.82) * 2.75 - 0.05 + Math.sin(a * 3.3) * 0.14) * size2
        put(beads, new THREE.OctahedronGeometry(0.075).translate(Math.cos(a) * r, (0.75 + v * 8.5) * size2 - Math.abs(Math.sin(a * 5)) * 0.1, Math.sin(a) * r), i % 7 === 3 ? 0x5fa8ff : 0xffb760)
      }
      lamp(3.6, 2.4, 1.5, 44, 10, [1, 0.72, 0.42])
      lamp(-3.2, 2.4, -2, 44, 10, [1, 0.72, 0.42])
    }

    for (const [look, x, z, yaw] of [[4, 1100.8, -284.6, 0.7], [11, 1101.9, -283.5, -2.3], [7, 1100.6, -283, 2], [2, 1067.2, -243.4, 3.1], [14, 1070.8, -243.6, 2.6], [9, 1078.6, -243.4, 0.1]]) {
      const lod = new THREE.LOD()
      lod.position.set(x, height(x, z), z)
      const person = new Person(look, scene)
      person.group.rotation.y = yaw
      person.animate(0.4, 0)
      lod.addLevel(person.group, 0).addLevel(new THREE.Object3D(), 85)
      scene.add(lod)
    }
  }

  move(1049.65, height(1050, -344), -345.35)
  box(rough, -8.6, 8.6, -0.8, 0.92, -0.2, 3.5, 0xa3a09a)
  box(rough, -8.75, 8.75, 0.92, 1.05, -0.2, 3.65, 0xb9b6ae)
  solid(-8.7, 8.7, -0.8, 1.05, -0.2, 3.65)
  for (let i = 0; i < 6; i++) {
    box(rough, -4, 4, -0.8, 0.88 - i * 0.175, 3.6, 3.95 + i * 0.34, 0xaeaba4)
    solid(-4, 4, -0.8, 0.88 - i * 0.175, 3.6, 3.95 + i * 0.34)
  }
  for (const s of [-1, 1]) {
    box(rough, s * 4.3 - 0.3, s * 4.3 + 0.3, -0.8, 1.05, 3.5, 5.8, 0xa3a09a)
    solid(s * 4.3 - 0.3, s * 4.3 + 0.3, -0.8, 1.05, 3.5, 5.8)
    put(paint, new THREE.LatheGeometry([[0, 0], [0.26, 0], [0.2, 0.1], [0.12, 0.2], [0.3, 0.42], [0.42, 0.66], [0.38, 0.7], [0, 0.62]].map(([a, b]) => new THREE.Vector2(a, b)), 18).translate(s * 4.3, 1.05, 5.4), WHITE)
  }
  for (const x of [-6.9, -2.3, 2.3, 6.9]) {
    column(x, 1.2, 2.6, 9.5, 0.56)
    solid(x - 0.55, x + 0.55, 1, 10.6, 2.05, 3.15)
    box(paint, x - 0.5, x + 0.5, 1.05, 10.7, -0.1, 0.22, WHITE)
  }
  box(paint, -8, 8, 10.7, 11.25, -1, 3.3, WHITE)
  box(paint, -8.08, 8.08, 11.25, 11.35, -1, 3.38, WHITE)
  box(paint, -7.95, 7.95, 11.35, 11.95, -1, 3.25, 0xe3d6ac)
  for (let x = -7.9; x < 8; x += 0.44) box(paint, x, x + 0.22, 11.93, 12.08, 3.2, 3.55, WHITE)
  for (const [y0, y1, d] of [[12.05, 12.17, 0.3], [12.17, 12.35, 0.6], [12.35, 12.45, 0.7]]) box(paint, -8 - d, 8 + d, y0, y1, -1, 3.3 + d, WHITE)
  const roof = new THREE.Shape([[-8.2, 12.45], [8.2, 12.45], [0, 15.3]].map(([a, b]) => new THREE.Vector2(a, b)))
  const eye = new THREE.Path().absarc(0, 13.55, 0.72, 0, Math.PI * 2)
  roof.holes.push(eye)
  put(paint, new THREE.ExtrudeGeometry(roof, { depth: 9, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -5.9), 0xe3d6ac)
  picture(glass, 1.5, 1.5, cell(0), [2048, 1024], [0, 13.55, 2.85])
  put(paint, new THREE.TorusGeometry(0.8, 0.12, 8, 32).translate(0, 13.55, 3.12), WHITE)
  for (const [a, b] of [[1.44, 0.07], [0.07, 1.44]]) box(metal, -a / 2, a / 2, 13.55 - b / 2, 13.55 + b / 2, 2.88, 2.95, WHITE)
  for (const s of [-1, 1]) {
    const [run, tilt] = [Math.hypot(8.8, 3.06), Math.atan2(3.06, 8.8)]
    for (const [thick, out, lift] of [[0.22, 3.85, 0.1], [0.14, 3.55, -0.08]]) put(paint, new THREE.BoxGeometry(run, thick, out + 5.9).rotateZ(-s * tilt).translate(s * 4.4, 13.95 + lift, (out - 5.9) / 2), WHITE)
  }
  box(paint, -1.35, 1.35, 1.05, 4.6, 0, 0.3, WHITE)
  box(paint, -1.6, 1.6, 4.6, 4.85, 0, 0.6, WHITE)
  box(metal, -1, 1, 1.05, 3.5, 0.28, 0.36, 0x3a2115)
  for (const s of [-0.5, 0.5]) for (const [y0, y1] of [[1.25, 1.95], [2.1, 3.35]]) box(metal, s - 0.38, s + 0.38, y0, y1, 0.36, 0.39, 0x4c2d1c)
  picture(glass, 1.9, 0.85, cell(4), [2048, 1024], [0, 4.02, 0.32])
  put(shine, new THREE.SphereGeometry(0.2, 14, 10).translate(0, 9.6, 1.5))
  bar(metal, [0, 9.8, 1.5], [0, 10.7, 1.5], 0.02, IRON, 5)
  lamp(0, 4.5, 5.5, 120, 18, [1, 0.8, 0.55])
  for (const s of [-1, 1]) lamp(s * 6, 5, 6, 60, 16, [1, 0.8, 0.55])

  far = true
  const [CLAY, ROSE, UMBER, FELT] = [0xad8672, 0xc9a198, 0x8c6557, 0x5b5a57]
  const halls: [number, number, number, number, number, number, number][] = [
    [1164, 1228, -276, -131, 17, CLAY, 0], [1228, 1390, -276, -214, 12, CLAY, 3], [1228, 1390, -214, -165, 9.5, CLAY, 2], [1228, 1390, -165, -131, 11, UMBER, 1],
    [1162, 1192, -372, -314, 14, ROSE, 0], [1192, 1388, -395, -314, 8.5, ROSE, 1], [1233, 1352, -117, -7, 8.5, CLAY, 4], [1161, 1233, -19, -2, 15, UMBER, 0], [1221, 1252, 14, 76, 8, 0xe2e3e2, 0], [1207, 1321, -483, -436, 13, 0xe4e2dd, 0],
  ]
  halls.forEach(([x0, x1, z0, z1, high, tone, lanterns], n) => {
    const y = Math.max(height(x0, z1), height(x1, z1), height(x0, z0))
    move(x0, y, z1)
    const [wide, deep, sheet] = [x1 - x0, z1 - z0, n > 7]
    box(sheet ? metal : brick, 0, wide, -9, high, -deep, 0, tone)
    box(rough, -0.4, wide + 0.4, high, high + 0.35, -deep - 0.4, 0.4, sheet ? 0xb9bcbd : FELT)
    solid(0, wide, -9, high, -deep, 0)
    for (let k = 0; k < lanterns; k++) {
      const v = (-deep * (k + 0.5)) / lanterns
      box(rough, 6, wide - 6, high + 0.3, high + 2.4, v - 3, v + 3, FELT)
      for (const s of [-1, 1]) for (let u = 12; u < wide - 8; u += 14) picture(glass, 12, 1.3, cell(16 + ((u + k) % 5)), [2048, 1024], [u, high + 1.35, v + s * 3.05], s > 0 ? 0 : Math.PI)
    }
    if (sheet) return
    const tall = n === 0
    const rows = tall ? [[3, 8], [12.6, 1.7]] : n === 4 ? [[3.4, 6.4]] : n === 7 ? [[0.8, 1.9], [4.4, 1.9], [8, 1.9], [11.6, 1.9]] : [[high - 3.2, 1.5]]
    const [gap, w] = tall || n === 4 ? [4.3, 2] : n === 7 ? [3.3, 1.9] : [6.4, 2.4]
    for (const [yaw, long] of [[0, wide], [-Math.PI / 2, deep], [Math.PI, wide]]) {
      if (yaw && n && n !== 4 && n !== 6 || yaw === Math.PI && !tall) continue
      const count = Math.floor((long - 3) / gap)
      for (let k = 0; k < count; k++) for (const [y0, h] of rows) {
        const u = (long * (k + 0.5)) / count
        const at = (out: number): [number, number] => yaw === 0 ? [u, out] : yaw === Math.PI ? [u, -deep - out] : [-out, -u]
        const pale = yaw < 0 || n === 7 || n === 4
        const trim = new THREE.PlaneGeometry(w + 0.5, h + 0.5).rotateY(yaw).translate(at(0.05)[0], y0 + h / 2, at(0.05)[1])
        put(paint, trim, pale ? 0xdcd6ca : tall ? 0x4d6a58 : 0x7d4a3c)
        picture(glass, w, h, cell(16 + Math.floor(roll(k * 3 + y0 + n * 7 + yaw) * 8)), [2048, 1024], [at(0.09)[0], y0 + h / 2, at(0.09)[1]], yaw)
        if (h > 3) for (let v = 1.6; v < h; v += 1.6) put(metal, new THREE.PlaneGeometry(w, 0.12).rotateY(yaw).translate(at(0.12)[0], y0 + v, at(0.12)[1]), pale ? 0xdcd6ca : 0x4d6a58)
      }
    }
  })
  far = false
  for (const [x0, x1, z0, z1, high, floors, first, red] of [[975, 992.2, -115.2, -61, 38, 12, 1, 0], [1003.7, 1097.4, -47, -32.7, 18.2, 5, 0, 1]]) {
    const y = Math.max(height(x0, z1), height(x1, z1), height(x0, z0), height(x1, z0))
    move(x0, y, z1)
    const [wide, deep, floor] = [x1 - x0, z1 - z0, (high - 1.6) / floors]
    box(paint, 0, wide, -5, high, -deep, 0, 0xe3dccb)
    box(rough, -0.2, wide + 0.2, high, high + 0.3, -deep - 0.2, 0.2, FELT)
    box(brick, -0.25, red ? 7 : wide + 0.25, -5, high + 2, -deep - 0.25, red ? 0.25 : 7 - deep, 0xa05a48)
    box(rough, wide * 0.4, wide * 0.7, high, high + 2.6, -deep * 0.6, -deep * 0.4, 0xd8d2c4)
    solid(0, wide, -5, high, -deep, 0)
    for (const side of [0, 1]) for (let f = first; f < floors; f++) {
      const long = red ? wide - 9 : deep - 9
      const count = Math.floor(long / 3.6)
      for (let k = 0; k < count; k++) {
        if (red && side && f < 3) continue
        const u = (long * (k + 0.5)) / count
        const room = roll(k * 5 + f * 11 + side * 3 + red) < 0.14 ? Math.floor(roll(k + f) * 8) : 8 + Math.floor(roll(k * 1.7 + f) * 8)
        const at = red ? [8 + u, 0.8 + f * floor + 1, side ? -deep - 0.06 : 0.06] : [side ? wide + 0.06 : -0.06, 0.8 + f * floor + 1, -1.5 - u]
        picture(glass, 2.7, 1.8, cell(room), [2048, 1024], at, red ? side * Math.PI : side ? Math.PI / 2 : -Math.PI / 2)
        if (!red) box(paint, at[0] - 0.3, at[0] + 0.3, f * floor + 0.8, (f + 1) * floor + 0.8, at[2] + 1.55, at[2] + 1.95, 0xeee8da)
        else box(metal, at[0] - 0.04, at[0] + 0.04, at[1] - 0.9, at[1] + 0.9, at[2] - 0.03, at[2] + 0.03, WHITE)
      }
      if (!red) for (const u of [4.6, 12.4]) if (side) picture(glass, 1.6, 1.7, cell(8 + ((f * 3 + u) & 7)), [2048, 1024], [u, 1.8 + f * floor, 0.06])
    }
  }
  far = true
  move(1164, height(1164, -131), -131)
  for (const u of [24, 45]) {
    box(rough, u, u + 8.5, 17, 20, -138, -3, FELT)
    box(brick, u, u + 8.5, 17, 19.8, -3, -2.9, 0xd8c6ac)
  }
  put(metal, new THREE.CylinderGeometry(0.45, 0.45, 21, 10).translate(11, 8.5, 1), 0xb9bcbd)
  for (const v of [-20, -70, -120]) {
    box(metal, -1.3, 0, 7.35, 7.42, v - 0.03, v + 0.03, IRON)
    box(shine, -1.5, -1.1, 7.25, 7.33, v - 0.2, v + 0.2)
    lamp(-5, 6.5, v, 95, 18, [1, 0.72, 0.44])
  }
  move(1192, height(1192, -314), -314)
  for (let k = 0; k < 6; k++) put(paint, new THREE.CylinderGeometry(2.6, 2.6, 1.2, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).translate(9 + k * 13, 8.6, -0.4), ROSE)
  move(1207, Math.max(height(1207, -436), height(1321, -436), height(1207, -483)), -436)
  for (const [x0, x1, y0, y1] of [[-0.12, 114.12, 10.6, 13.1], [-0.12, 19, 4.4, 8.6], [51, 65, 5, 9.4], [66, 114.12, 5, 9.4]]) box(metal, x0, x1, y0, y1, x0 < 0 ? -47.1 : -20, 0.12, 0xc02a32)

  const tops: THREE.Vector4[] = []
  for (const [x, z, high, foot] of [[1436, -373, 82, 4.2], [1461, -469, 50, 2.6]]) {
    const y = height(x, z)
    move(x, y, z)
    const thick = (v: number) => foot * (1 - 0.48 * (v / high))
    const rings = Math.round(high / 5)
    for (let i = 0; i < rings; i++) {
      const [a, b] = [(i / rings) * high, ((i + 1) / rings) * high]
      const striped = i >= rings - 5
      put(brick, new THREE.CylinderGeometry(thick(b), thick(a), b - a, 28, 1, true).translate(0, (a + b) / 2, 0), striped ? ((rings - i) % 2 ? 0xa63a34 : 0xd9d3c9) : 0x9a8578)
      if (i % 2) put(metal, new THREE.TorusGeometry(thick(b) + 0.03, 0.07, 5, 28).rotateX(Math.PI / 2).translate(0, b, 0), 0x3b3430)
    }
    put(brick, new THREE.CylinderGeometry(foot * 1.25, foot * 1.3, 4, 28).translate(0, 0.8, 0), 0x7f4a3e)
    put(metal, new THREE.CylinderGeometry(thick(high) + 0.12, thick(high) + 0.12, 0.9, 28, 1, true).translate(0, high - 0.4, 0), 0x4a4440)
    put(metal, new THREE.CylinderGeometry(thick(high) - 0.05, thick(high) - 0.05, 0.05, 28).translate(0, high - 0.3, 0), 0x0c0b0a)
    for (const v of [high * 0.55, high - 3]) {
      const reach = thick(v) + 0.9
      put(metal, new THREE.CylinderGeometry(reach, reach, 0.08, 24).translate(0, v, 0), 0x45484a)
      for (const up of [0.6, 1.1]) put(metal, new THREE.TorusGeometry(reach, 0.03, 4, 24).rotateX(Math.PI / 2).translate(0, v + up, 0), 0x45484a)
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.6
        put(alarm, new THREE.SphereGeometry(0.34, 12, 8).translate(Math.cos(a) * reach, v + 1.35, Math.sin(a) * reach))
      }
    }
    for (const s of [-0.25, 0.25]) bar(metal, [-thick(0) - 0.15, 3, s], [-thick(high) - 0.15, high, s], 0.035, 0x3b3430, 4)
    solid(-foot, foot, -2, high, -foot, foot)
    tops.push(new THREE.Vector4(x, y + high, z, thick(high)))
  }

  const lift = height(1141, -285) + 3.45
  move(1141, lift, 0)
  for (let z = -326; z <= -236; z += 9) {
    const y = height(1141, z) - lift
    for (const s of [-1.3, 1.3]) box(metal, s - 0.13, s + 0.13, y - 0.5, 2.6, z - 0.13, z + 0.13, 0x5d6468)
    for (const v of [1.1, 2.4]) box(metal, -1.7, 1.7, v - 0.13, v + 0.13, z - 0.12, z + 0.12, 0x5d6468)
    bar(metal, [-1.3, 1.1, z], [1.3, y + 1.5, z], 0.05, 0x5d6468, 5)
  }
  for (const [x, y, thick, tone] of [[-0.95, 2.95, 0.42, 0xb7bcc0], [0.15, 2.82, 0.3, 0xa58a3a], [1.05, 2.9, 0.36, 0xb7bcc0], [-0.7, 1.5, 0.26, 0x7d5140], [0.5, 1.45, 0.22, 0x5f7f92]]) {
    bar(metal, [x, y, -329], [x, y, -233], thick, tone, 12)
    for (const z of [-329, -233]) {
      put(metal, new THREE.SphereGeometry(thick, 12, 8).translate(x, y, z), tone)
      bar(metal, [x, y, z], [x, height(1141, z) - lift - 0.5, z], thick, tone, 12)
    }
    for (let z = -326; z < -233; z += 6) put(metal, new THREE.TorusGeometry(thick + 0.02, 0.035, 4, 12).translate(x, y, z), 0x6d7276)
  }

  parts.forEach((list, i) => {
    for (const [material, geometries] of list) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material)
      mesh.castShadow = !i && material !== glass && material !== shine && !(material instanceof THREE.MeshBasicMaterial)
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  })

  const PUFFS = 34
  const steam = new THREE.BufferGeometry()
  steam.setAttribute('position', new THREE.Float32BufferAttribute(tops.flatMap((p) => Array.from({ length: PUFFS }, () => [p.x, p.y, p.z]).flat()), 3))
  steam.setAttribute('puff', new THREE.Float32BufferAttribute(tops.flatMap((p, k) => Array.from({ length: PUFFS }, (_, i) => [i / PUFFS, roll(i + k * 40), p.w]).flat()), 3))
  const clock = { value: 0 }
  const lens = { value: 1 }
  const fog = new THREE.Color(...LOOK.fog)
  const plume = new THREE.Points(steam, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock, lens, tint: { value: fog.clone().multiplyScalar(2.6).add(new THREE.Color(0.06, 0.05, 0.046)) }, warm: { value: fog.clone().multiplyScalar(0.6).add(new THREE.Color(0.24, 0.15, 0.1)) } },
    vertexShader: `
      attribute vec3 puff; uniform float clock, lens; varying float vA, vTurn, vAge;
      void main(){
        float age = fract(puff.x + clock * 0.022);
        vAge = age;
        vTurn = puff.y * 6.28 + age * 2.0;
        float wave = puff.y * 30.0;
        vec3 p = position + vec3(38.0 * age * age + 16.0 * age, 26.0 * pow(age, 0.72), -14.0 * age) + vec3(sin(wave), cos(wave * 1.7) * 0.6, cos(wave)) * age * 3.6;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(puff.z * (2.3 + 13.0 * pow(age, 0.8)) * (0.8 + puff.y * 0.5) * lens * projectionMatrix[1][1] * 0.5 / max(-mv.z, 1.0), 500.0);
        vA = smoothstep(0.0, 0.04, age) * pow(1.0 - age, 1.6);
      }`,
    fragmentShader: `
      uniform vec3 tint, warm; varying float vA, vTurn, vAge;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        vec2 s = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * q;
        float cloud = noise(s * 5.0 + vTurn * 9.0) * 0.6 + noise(s * 11.0 + vTurn * 5.0) * 0.4;
        float a = smoothstep(0.5, 0.08, length(q) + (cloud - 0.5) * 0.28) * vA * 0.6;
        gl_FragColor = vec4(mix(tint, warm, smoothstep(-0.2, 0.45, q.y + (cloud - 0.5) * 0.5) * (1.0 - vAge * 0.6)), a);
      }`,
  }))
  plume.frustumCulled = false
  plume.onBeforeRender = (renderer) => {
    clock.value = performance.now() / 1000
    lens.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y
  }
  scene.add(plume)
}
