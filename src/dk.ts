import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import map from './map.json'
import { signTexture } from './buildings'
import { lamps } from './lamps'
import { BAY, cells, FLOOR, photo, thing } from './facade'
import { LOOK } from './looks'
import { height } from './terrain'
import { fronts } from './shops'

export const DK_ID = 51155984
export const DK_ANGLE = 0.58
export const BASE = 0.32

export function dkPoint(u: number, v: number, y = 0) {
  return new THREE.Vector3(u, y, v).applyAxisAngle(new THREE.Vector3(0, 1, 0), DK_ANGLE).add(new THREE.Vector3(-3, 0, 43))
}

export async function createDk(scene: THREE.Scene, world: RAPIER.World) {
  const root = new THREE.Group()
  root.position.set(-3, 0, 43)
  root.rotation.y = DK_ANGLE
  scene.add(root)
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), DK_ANGLE)

  const stoneCanvas = document.createElement('canvas')
  stoneCanvas.width = stoneCanvas.height = 2048
  const g = stoneCanvas.getContext('2d')!
  g.fillStyle = '#b9b2a4'
  g.fillRect(0, 0, 2048, 2048)
  for (let y = 0; y < 80; y++) {
    const shift = y % 2 ? -26 : 0
    for (let x = shift, k = y; x < 2048; k++) {
      const wide = (k * 7) % 3 ? 48 : 34
      const tone = 0.9 + Math.random() * 0.13
      const warm = Math.random() * 10
      g.fillStyle = `rgb(${(214 + warm * 0.6) * tone},${209 * tone},${(198 - warm * 0.6) * tone})`
      g.fillRect(x + 0.5, y * 25.6 + 0.8, wide - 1, 24.2)
      x += wide
    }
  }
  for (let i = 0; i < 260; i++) {
    const [x, y, r] = [Math.random() * 2048, Math.random() * 2048, 40 + Math.random() * 170]
    const blot = g.createRadialGradient(x, y, 0, x, y, r)
    const ink = i % 2 ? '255,248,232' : '74,60,46'
    blot.addColorStop(0, `rgba(${ink},${0.05 + Math.random() * 0.11})`)
    blot.addColorStop(1, `rgba(${ink},0)`)
    g.fillStyle = blot
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 90; i++) {
    const drip = g.createLinearGradient(0, 0, 0, 200 + Math.random() * 900)
    drip.addColorStop(0, `rgba(70,52,38,${Math.random() * 0.2})`)
    drip.addColorStop(1, 'rgba(70,52,38,0)')
    g.fillStyle = drip
    g.fillRect(Math.random() * 2048, 0, 5 + Math.random() * 30, 2048)
  }
  const stoneMap = new THREE.CanvasTexture(stoneCanvas)
  stoneMap.wrapS = stoneMap.wrapT = THREE.RepeatWrapping
  stoneMap.colorSpace = THREE.SRGBColorSpace
  stoneMap.anisotropy = 16
  stoneMap.onUpdate = () => { stoneCanvas.width = stoneCanvas.height = 0 }
  const stone = new THREE.MeshStandardMaterial({ map: stoneMap, roughness: 0.8 })
  const plaster = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/plastered_wall_diff.webp`)
  plaster.wrapS = plaster.wrapT = THREE.RepeatWrapping
  plaster.colorSpace = THREE.SRGBColorSpace
  plaster.anisotropy = 8
  const concrete = new THREE.MeshStandardMaterial({ map: plaster, color: 0xcfc6bc, roughness: 0.9 })
  const frame = new THREE.MeshStandardMaterial({ color: 0xb9b6b0, roughness: 0.45, metalness: 0.4 })
  const lobby = document.createElement('canvas')
  lobby.width = 2048
  lobby.height = 1024
  const l = lobby.getContext('2d')!
  const hall0 = l.createLinearGradient(0, 0, 0, 1024)
  hall0.addColorStop(0, '#e6b878')
  hall0.addColorStop(0.5, '#b98548')
  hall0.addColorStop(1, '#8a5a30')
  l.fillStyle = hall0
  l.fillRect(0, 0, 2048, 1024)
  for (let i = 0; i < 9; i++) {
    const x = 114 + i * 228
    l.fillStyle = 'rgba(90,54,28,.55)'
    l.fillRect(x - 100, 60, 34, 900)
    l.fillStyle = 'rgba(255,240,205,.16)'
    l.fillRect(x - 66, 60, 8, 900)
    const lamp = l.createRadialGradient(x, 210, 6, x, 210, 150)
    lamp.addColorStop(0, '#fffbe8')
    lamp.addColorStop(0.18, '#fff0c4')
    lamp.addColorStop(1, 'rgba(255,220,150,0)')
    l.fillStyle = lamp
    l.fillRect(x - 160, 50, 320, 320)
  }
  l.fillStyle = 'rgba(60,34,18,.75)'
  l.fillRect(0, 560, 2048, 26)
  for (let x = 0; x < 2048; x += 22) l.fillRect(x, 480, 5, 80)
  for (let i = 0; i < 12; i++) if (![4, 5, 6, 7].includes(i)) for (const [y, h] of [[0, 560], [586, 438]]) {
    if ((i * 5 + y) % 3 === 0) continue
    const x = i * 170.7
    for (let k = 0; k < 168; k += 3) {
      const fold = 0.6 + 0.4 * Math.sin(k * 0.3 + Math.sin(k * 0.07 + i) * 2)
      l.fillStyle = `rgba(${108 * fold + 40},${120 * fold + 40},${92 * fold + 26},.8)`
      l.fillRect(x + k, y, 3, h)
    }
  }
  const lobbyMap = new THREE.CanvasTexture(lobby)
  lobbyMap.colorSpace = THREE.SRGBColorSpace
  lobbyMap.anisotropy = 16
  const glow = new THREE.MeshStandardMaterial({ color: 0x47575a, emissiveMap: lobbyMap, emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.08 })
  glow.defines!.CLEAN = ''
  const glass = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.06, metalness: 0.2, emissive: 0xffb868, emissiveIntensity: 0.34 })
  const dimGlass = new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.05, metalness: 0.3 })
  const chalk = new THREE.MeshStandardMaterial({ color: 0xd6d2c8, roughness: 0.8 })
  const rust = new THREE.MeshStandardMaterial({ map: photo('corrugated_iron_02', 'diff'), color: 0xb07a58, roughness: 0.8 })

  const box = (material: THREE.Material, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, solid = false) => {
    const geometry = new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0)
    if (material === stone || material === concrete) {
      const uv = geometry.getAttribute('uv')
      const position = geometry.getAttribute('position')
      const normal = geometry.getAttribute('normal')
      for (let i = 0; i < uv.count; i++) {
        const side = Math.abs(normal.getX(i)) > 0.5
        uv.setXY(i, ((side ? position.getZ(i) : position.getX(i)) + u0) / 15, (position.getY(i) + (y0 + y1) / 2) / 15)
      }
    }
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    if (solid) {
      const c = dkPoint((u0 + u1) / 2, (v0 + v1) / 2, (y0 + y1) / 2)
      world.createCollider(RAPIER.ColliderDesc.cuboid((u1 - u0) / 2, (y1 - y0) / 2, (v1 - v0) / 2).setTranslation(c.x, c.y, c.z).setRotation(turn))
    }
    return mesh
  }

  const H = BASE + 10.6
  const paving = new THREE.MeshStandardMaterial({ map: photo('concrete_wall_008', 'diff'), color: 0xe6ded0, roughness: 0.9 })
  for (const [u0, u1, v1] of [[-1, 12, 5.2], [12.1, 22, 5.6], [22.1, 34.2, 6], [34.3, 40, 4.6]]) for (let u = u0; u < u1 - 0.1; u += 2) for (let v = -0.7; v < v1 - 0.1; v += 1.5) box(paving, u + 0.01, Math.min(u1, u + 1.98), 0, BASE + Math.sin(u * 3 + v * 7) * 0.012, v, v + 1.48)
  const floor = dkPoint(19.5, 2.5, BASE / 2)
  world.createCollider(RAPIER.ColliderDesc.cuboid(20.5, BASE / 2, 3.3).setTranslation(floor.x, floor.y, floor.z).setRotation(turn))
  box(paving, 22.1, 34.2, 0, BASE / 2, 6, 6.4, true)

  box(stone, 0, 69.3, 0, H, -13, -0.7, true)
  box(stone, 11.35, 11.6, 0, H, -0.7, 0.05)
  box(stone, 0, 11.6, H - 0.1, H, -0.7, 0)
  const tar = new THREE.MeshStandardMaterial({ color: 0x67625b, roughness: 0.95 })
  box(tar, -0.4, 69.7, H, H + 0.22, -13.2, 0.3)
  box(rust, -0.45, 69.75, H - 0.06, H + 0.16, 0.24, 0.36)
  for (const [u, v, wide, y] of [[10.4, -11.6, 0.9, H], [14, -11.3, 0.7, H], [48, -7, 0.7, H], [52, -7.6, 0.7, H], [17.6, -25.3, 1.7, H - 1.4], [19.9, -17.4, 1.9, H - 1.4]]) {
    box(concrete, u - wide / 2, u + wide / 2, y, y + 0.8, v - wide / 3, v + wide / 3)
    box(rust, u - wide * 0.8, u + wide * 0.8, y + 0.85, y + 1, v - wide * 0.6, v + wide * 0.6)
  }
  box(concrete, 36.5, 41.5, H, H + 0.9, -10.6, -7.4)
  box(tar, 36.3, 41.7, H + 0.9, H + 1.05, -10.8, -7.2)

  const [L, R, T] = [12, 36.4, BASE + 9.5]
  const F = 1.5
  for (const u of [L, R]) box(stone, u - 0.45, u + 0.45, 0, T, -0.7, F + 0.12, true)
  box(chalk, L - 0.6, R + 0.6, T, T + 0.62, -0.7, F + 0.4)
  box(tar, L - 0.65, R + 0.65, T + 0.62, T + 0.7, -0.7, F + 0.45)
  box(stone, L, R, 0, BASE + 0.35, F - 0.5, F)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(R - L - 0.9, T - BASE - 0.35), glow)
  screen.position.set((L + R) / 2, (T + BASE + 0.35) / 2, F - 0.5)
  root.add(screen)
  const pane = new THREE.MeshStandardMaterial({ color: 0x8fa3a0, roughness: 0.04, metalness: 0.5, transparent: true, opacity: 0.16, depthWrite: false })
  box(pane, L + 0.45, R - 0.45, BASE + 0.35, T, F - 0.06, F - 0.05)
  world.createCollider(RAPIER.ColliderDesc.cuboid((R - L) / 2, T / 2, 1).setTranslation(...dkPoint((L + R) / 2, F - 1.05, T / 2).toArray()).setRotation(turn))
  const [bays, rows] = [12, [0, 1.65, 2.45, 4.1, 4.95, 6.6, 7.4, 9.15]]
  for (let i = 0; i <= bays; i++) {
    const u = L + 0.45 + (i / bays) * (R - L - 0.9)
    box(frame, u - (i % 3 ? 0.035 : 0.07), u + (i % 3 ? 0.035 : 0.07), BASE + 0.35, T, F - 0.16, F + 0.04)
    if (i < bays) box(frame, u + 1.33, u + 1.37, BASE + 0.35 + 2.45, T, F - 0.12, F)
  }
  for (const y of rows) box(frame, L + 0.45, R - 0.45, BASE + 0.35 + y - 0.035, BASE + 0.35 + y + 0.035, F - 0.14, F + 0.03)

  const [C0, C1] = [22.4, 33.6]
  const crust = new THREE.Mesh(new THREE.BoxGeometry(C1 - C0 - 0.5, 0.06, 4.3).rotateX(-Math.atan2(0.7, 4.4)), rust)
  crust.position.set((C0 + C1) / 2, BASE + 3.36, F + 2.2)
  root.add(crust)
  for (let i = 0; i < 6; i++) box(frame, C0 + 1 + i * 1.62, C0 + 1.08 + i * 1.62, BASE, BASE + 2.5, F + 0.02, F + 0.14)
  for (let i = 0; i < 5; i++) {
    const u = C0 + 1.08 + i * 1.62
    box(i === 1 || i === 3 ? frame : glass, u, u + 1.54, BASE + 0.05, BASE + 2.4, F + 0.02, F + 0.07)
    if (i === 1 || i === 3) for (const k of [0.1, 0.82]) {
      box(glass, u + k, u + k + 0.6, BASE + 0.35, BASE + 2.1, F + 0.06, F + 0.09)
      box(chalk, u + (k < 0.5 ? 0.68 : 0.8), u + (k < 0.5 ? 0.71 : 0.83), BASE + 0.9, BASE + 1.4, F + 0.09, F + 0.15)
    }
  }
  const roof = new THREE.Shape().moveTo(0, 0).lineTo(4.4, 0.75).lineTo(4.4, 1.12).lineTo(0, 0.42).lineTo(0, 0)
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(roof, { depth: C1 - C0, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(C1, 0, 0), chalk)
  slab.position.set(0, BASE + 2.55, F)
  slab.castShadow = slab.receiveShadow = true
  root.add(slab)
  for (const u of [C0, C1]) {
    const side = new THREE.Shape().moveTo(0, 0).lineTo(1.7, 0).lineTo(3.1, 3.1).lineTo(0, 2.6).lineTo(0, 0)
    const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(side, { depth: 0.22, bevelEnabled: false }).rotateY(-Math.PI / 2), chalk)
    wing.position.set(u + 0.11, BASE, F)
    wing.castShadow = wing.receiveShadow = true
    root.add(wing)
    const p = dkPoint(u, F + 0.85, 1.5)
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.11, 1.5, 0.85).setTranslation(p.x, p.y, p.z).setRotation(turn))
  }
  for (let i = 0; i < 6; i++) box(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 4 }), C0 + 1.2 + i * 1.75, C0 + 1.55 + i * 1.75, BASE + 2.86, BASE + 2.92, F + 1.9, F + 2.25)
  for (const y of [0, 0.95]) box(rust, C0 + 0.6, C1 - 0.6, BASE + 3.72 + y, BASE + 3.78 + y, F + 4.12, F + 4.18)
  for (let i = 0; i < 9; i++) box(rust, C0 + 0.6 + i * 1.24, C0 + 0.65 + i * 1.24, BASE + 3.5, BASE + 4.7, F + 4.05, F + 4.1)
  'ДК ХИММАШ'.split('').forEach((letter, i) => {
    if (letter === ' ') return
    const t = signTexture(letter, '#000000', '#ffffff', 256, 256)
    for (let k = 0; k < 4; k++) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), new THREE.MeshStandardMaterial({ alphaMap: t, alphaTest: 0.62, color: k < 3 ? 0x5a1a12 : 0xff5a3c, emissive: 0xff3d22, emissiveIntensity: k < 3 ? 0 : 2.4, side: THREE.DoubleSide }))
      sign.position.set(C0 + 1.35 + i * 1.07, BASE + 4.28, F + 4.16 + k * 0.035)
      root.add(sign)
    }
  })

  const banner = signTexture('С НОВЫМ 2027 ГОДОМ, ХИММАШ!', '#1c2f66', '#ffe27a', 1800, 300, 'Oswald')
  box(new THREE.MeshStandardMaterial({ map: banner, emissiveMap: banner, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.7 }), 21.6, 33.4, BASE + 5.45, BASE + 7.4, F + 0.06, F + 0.1)

  const carving = new THREE.PlaneGeometry(11.4, H - 0.15, 230, 230)
  const depth = document.createElement('canvas')
  depth.width = depth.height = 512
  const dg = depth.getContext('2d', { willReadFrequently: true })!
  dg.drawImage(await new THREE.ImageLoader().loadAsync(`${import.meta.env.BASE_URL}tex/relief_depth.png`), 0, 0, 512, 512)
  const deep = dg.getImageData(0, 0, 512, 512).data
  const pos = carving.getAttribute('position')
  const uv = carving.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const [x, y] = [Math.min(511, Math.floor(uv.getX(i) * 512)), Math.min(511, Math.floor((1 - uv.getY(i)) * 512))]
    pos.setZ(i, (deep[(y * 512 + x) * 4] / 255) * 0.5)
  }
  carving.computeVertexNormals()
  const art = photo('relief', 'diff')
  art.anisotropy = 16
  const relief = new THREE.Mesh(carving, new THREE.MeshStandardMaterial({ map: art, roughness: 0.9 }))
  relief.material.defines!.CLEAN = ''
  relief.position.set(5.7, H / 2 - 0.05, -0.69)
  relief.castShadow = relief.receiveShadow = true
  root.add(relief)
  box(stone, -0.06, 0, 0, H, -13, -0.66)
  const shopSign = signTexture('МЕБЕЛЬ', '#e8e4da', '#a02a3c', 1024, 200, 'Oswald')
  const tall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.9).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: shopSign, emissiveMap: shopSign, emissive: 0xffffff, emissiveIntensity: 0.3 }))
  tall.position.set(-0.12, 5.2, -1.6)
  root.add(tall)
  box(glow, -0.1, -0.05, 0.9, H - 1.6, -5.6, -2.4)
  for (let i = 0; i <= 3; i++) box(frame, -0.18, -0.08, 0.9, H - 1.6, -5.6 + i * 1.05, -5.53 + i * 1.05)
  for (let i = 0; i <= 5; i++) box(frame, -0.17, -0.08, 0.9 + i * 1.66, 0.97 + i * 1.66, -5.6, -2.4)

  const rooms = document.createElement('canvas')
  rooms.width = 1024
  rooms.height = 448
  const r = rooms.getContext('2d')!
  ;([['#ffd08a', '#8a4a24', '#7c2e26'], ['#f4dfb0', '#9a7a4a', '#3f5a48'], ['#d9a466', '#5a3420', '#b98a3a'], ['#cfd6cc', '#6a7470', '#6d5a7a']] as const).forEach(([top, low, drape], k) => {
    const x = k * 256
    const wall = r.createRadialGradient(x + 90 + k * 25, 90, 10, x + 128, 200, 330)
    wall.addColorStop(0, top)
    wall.addColorStop(1, low)
    r.fillStyle = wall
    r.fillRect(x, 0, 256, 448)
    r.fillStyle = 'rgba(70,40,20,.5)'
    r.fillRect(x + (k % 2 ? 30 : 150), 250, 76, 198)
    r.fillStyle = '#fff6da'
    r.beginPath()
    r.arc(x + 90 + k * 25, 96, 15, 0, 7)
    r.fill()
    for (let i = 0; i < 256; i += 3) {
      r.fillStyle = `rgba(255,248,230,${0.12 + 0.12 * Math.sin(i * 0.28 + k)})`
      r.fillRect(x + i, k === 2 ? 250 : 0, 3, 448)
    }
    const hang = [[62, 34], [40, 78], [96, 0], [52, 52]][k]
    hang.forEach((wide, side) => {
      for (let i = 0; i < wide; i += 3) {
        const fold = 0.62 + 0.38 * Math.sin(i * 0.33 + side * 2 + k)
        const at = side ? x + 253 - i : x + i
        r.fillStyle = drape
        r.fillRect(at, 0, 3, 448)
        r.fillStyle = `rgba(0,0,0,${0.55 * (1 - fold)})`
        r.fillRect(at, 0, 3, 448)
      }
    })
    r.fillStyle = drape
    if (k % 2 === 0) for (let i = 0; i < 256; i += 32) {
      r.beginPath()
      r.ellipse(x + i + 16, 24, 19, 30, 0, 0, 7)
      r.fill()
    }
    r.fillStyle = 'rgba(30,36,18,.82)'
    if (k !== 1) for (let i = 0; i < 16; i++) {
      r.beginPath()
      r.ellipse(x + (k === 2 ? 70 : 180) + Math.sin(i * 2.4) * 30, 390 + Math.cos(i * 1.7) * 32, 17, 8, i * 0.9, 0, 7)
      r.fill()
    }
    r.fillStyle = 'rgba(70,34,20,.9)'
    if (k !== 1) r.fillRect(x + (k === 2 ? 50 : 160), 418, 42, 30)
    const shade = r.createLinearGradient(0, 0, 0, 448)
    shade.addColorStop(0, 'rgba(40,20,8,.35)')
    shade.addColorStop(0.2, 'rgba(40,20,8,0)')
    shade.addColorStop(0.8, 'rgba(40,20,8,0)')
    shade.addColorStop(1, 'rgba(40,20,8,.3)')
    r.fillStyle = shade
    r.fillRect(x, 0, 256, 448)
  })
  const roomMap = new THREE.CanvasTexture(rooms)
  roomMap.colorSpace = THREE.SRGBColorSpace
  roomMap.anisotropy = 16
  const homely = new THREE.MeshStandardMaterial({ color: 0x14181c, emissiveMap: roomMap, emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.08 })
  homely.defines!.CLEAN = ''
  let panes = 0
  const opening = (u: number, wide: number, y: number, high: number, lit: boolean, parts: number) => {
    const pane = box(lit ? homely : dimGlass, u, u + wide, y, y + high, -0.69, -0.66)
    if (lit) {
      const room = [0, 2, 1, 3, 0, 1, 2][panes++ % 7]
      const uv = pane.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setX(i, (room + uv.getX(i)) / 4)
    }
    for (const v of [-0.04, wide - 0.04]) box(concrete, u + v, u + v + 0.08, y - 0.04, y + high + 0.04, -0.7, -0.5)
    box(concrete, u - 0.12, u + wide + 0.12, y + high + 0.04, y + high + 0.2, -0.7, -0.5)
    for (let k = 0; k <= parts; k++) box(chalk, u + (k / parts) * wide - 0.04, u + (k / parts) * wide + 0.04, y, y + high, -0.68, -0.58)
    for (const v of [0, high * 0.68, high]) box(chalk, u, u + wide, y + v - 0.04, y + v + 0.04, -0.68, -0.58)
    box(concrete, u - 0.1, u + wide + 0.1, y - 0.12, y - 0.04, -0.7, -0.42)
  }
  for (let i = 0; i < 5; i++) {
    opening(38 + i * 3.7, 1.6, 1.5, 2.1, i % 2 === 0, 2)
    opening(38 + i * 3.7, 1.6, 5.9, 3.1, i % 3 !== 1, 2)
    box(concrete, 39.75 + i * 3.7, 39.95 + i * 3.7, 0.6, H - 0.5, -0.7, -0.52)
  }
  for (let i = 0; i < 4; i++) opening(57.6 + i * 2.75, 1.85, 5.9, 3.1, i % 2 === 1, 2)
  const goods = signTexture('МАГАЗИН ПРОМЫШЛЕННЫХ ТОВАРОВ', '#e6e2d8', '#2b3c6b', 1500, 110, 'Oswald')
  box(stone, 63, 76.4, 0, 3.4, -7, 3, true)
  const signboard = box(new THREE.MeshStandardMaterial({ map: goods, emissiveMap: goods, emissive: 0xffffff, emissiveIntensity: 0.35 }), 62.6, 76.8, 3.4, 4.3, -7.2, 3.5)
  box(tar, 62.9, 76.5, 4.24, 4.36, -6.9, 3.2)
  box(new THREE.MeshStandardMaterial({ color: 0x6c6d6b, roughness: 0.8 }), 76.36, 76.46, 0, 3.4, -7, 3.04)
  const bazaar = signTexture('КИТАЙ-ГОРОД', '#e4e0d6', '#a8382c', 1024, 110, 'Oswald')
  box(new THREE.MeshStandardMaterial({ map: bazaar, emissiveMap: bazaar, emissive: 0xffffff, emissiveIntensity: 0.3 }), 54.6, 62.6, 3.45, 4.3, -0.7, -0.58)
  const signUv = signboard.geometry.getAttribute('uv')
  for (let i = 0; i < signUv.count; i++) if (i < 16 || i > 19) signUv.setXY(i, 0.008, 0.5)
  fronts.push({ matrix: new THREE.Matrix4().compose(dkPoint(68.4, 3.03, 1.75), turn, new THREE.Vector3(8, 2.3, 1)), width: 8, panes: 5, kind: 'furniture' })
  for (let i = 0; i <= 5; i++) box(frame, 64.4 + i * 1.6 - 0.04, 64.4 + i * 1.6 + 0.04, 0.6, 2.9, 3, 3.12)
  const posters: [string, string, string][] = [['НОВОГОДНЯЯ ЁЛКА', '#8d1f3f', '#ffe3a3'], ['ТАНЦЫ · ХОР · ТЕАТР', '#1f5c57', '#f6efd9'], ['КИНО В 19:00', '#26264f', '#ff9e6b']]
  posters.forEach(([text, back, ink], i) => {
    const t = signTexture(text, back, ink, 512, 340, 'Oswald')
    box(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.4 }), 13.2 + i * 2.9, 15.7 + i * 2.9, BASE + 0.75, BASE + 2.4, F + 0.05, F + 0.1)
  })
  for (const [u, v, power] of [[5.5, 10, 210], [15, 9, 90], [28, 9, 80], [42, 8, 90], [54, 8, 90], [68, 9, 90]]) lamps.push({ at: dkPoint(u, v, 5.5), power, reach: 19, tone: [1, 0.72, 0.44] })

  const outline = map.buildings.find((o) => o.id === DK_ID)!.pts.filter((p) => {
    const v = (p[0] + 3) * Math.sin(DK_ANGLE) + (p[1] - 43) * Math.cos(DK_ANGLE)
    return v < -5
  })
  const hall = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], -p[1]))), { depth: H - 1.4, bevelEnabled: false }).rotateX(-Math.PI / 2)
  const cap = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p[0], -p[1])))).rotateX(-Math.PI / 2), tar)
  cap.position.y = H - 1.4
  cap.receiveShadow = true
  scene.add(cap)
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
    const bays = Math.max(1, Math.round(len / 3.4))
    const face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(d[1], -d[0]))
    const cell = (kind: string, along: number, y: number, wide: number, tall: number, room: number) => cells.push({
      kind, tint: [0.86, 0.78, 0.66], wall: 1, seam: 0, accent: [0.3, 0.2, 0.15], room, seed: ((along * 7.31 + y) % 1), along: -along,
      m: new THREE.Matrix4().compose(new THREE.Vector3(p[0] + d[0] * along, y, p[1] + d[1] * along), face, new THREE.Vector3(wide / BAY, tall / FLOOR, 1)),
    })
    cell('blank', len / 2, -0.6, len, 1.8, 1)
    cell('blank', len / 2, 9.2, len, H - 10.6, 1)
    if (Math.abs(len - 30.9) < 0.6 && p[0] > 30) {
      for (let k = 0; k < bays; k++) {
        cell('blank', ((k + 0.5) / bays) * len, 1.2, len / bays, 3.2, 1)
        cell(k > 5 ? 'blank' : 'window', ((k + 0.5) / bays) * len, 4.4, len / bays, 4.8, (2 + k * 5) * (k % 3 ? -1 : 1))
      }
      return
    }
    for (let k = 0; k < bays; k++) for (const f of [0, 1]) cell(len > 5 && k % 4 !== 3 ? 'window' : 'blank', ((k + 0.5) / bays) * len, 1.2 + f * 4, len / bays, 4, (1 + ((k * 5 + f * 3 + i) % 40)) * ((k * 3 + f + i) % 4 ? -1 : 1))
  })
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(hall.getAttribute('position').array), Uint32Array.from({ length: hall.getAttribute('position').count }, (_, i) => i)))

  const sand = new THREE.MeshStandardMaterial({ map: stoneMap, color: 0xe6dac6, roughness: 0.9 })
  box(sand, 8.7, 25.9, H - 1.5, H + 7.8, -42.5, -30.8)
  box(tar, 8.5, 26.1, H + 7.8, H + 8, -42.7, -30.6)
  for (const lean of [-1, 1]) {
    const sail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.18, 7), tar)
    sail.position.set(17.5 + lean * 2.5, H + 9.7, -37)
    sail.rotation.z = lean * 0.24
    sail.castShadow = true
    root.add(sail)
  }
  box(dimGlass, 14.4, 20.6, H + 8, H + 9.1, -40, -34)
  for (const u of [10.5, 13, 16, 19.4]) box(chalk, u, u + 0.4, H + 6.2, H + 8.2, -30.7, -30.4)
  for (let i = 0; i < 11; i++) box(rust, 11.5 + (i % 4) * 3.7 + (i > 3 ? 1.2 : 0), 12 + (i % 4) * 3.7 + (i > 3 ? 1.2 : 0), H + 0.9 + Math.floor(i / 4) * 1.9, H + 1.05 + Math.floor(i / 4) * 1.9, -30.8, -30.65)
  const grey = new THREE.MeshStandardMaterial({ color: 0x8fa0a6, roughness: 0.6 })
  const scarlet = new THREE.MeshStandardMaterial({ color: 0xb3261f, roughness: 0.7 })
  const M = H - 1.4
  box(grey, 4.8, 7.8, M, M + 3.2, -33.4, -31.2)
  box(grey, 30.6, 33.8, M + 0.8, M + 3.4, -30.2, -28)
  for (const v of [-31, -29.6, -28.2]) box(scarlet, 27.4, 33.9, M + 0.4, M + 0.8, v - 0.12, v + 0.12)
  for (const u of [27.6, 30.4, 33.7]) box(scarlet, u - 0.1, u + 0.1, M, M + 1.6, -28.3, -28.1)
  for (const [k, w] of [[0, 0], [1, 0], [0, 1], [1, 1]]) box(frame, 28.6 + k, 28.68 + k, M, M + 12, -32 + w, -31.92 + w)
  for (let i = 0; i < 11; i++) for (const w of [0, 1]) {
    box(frame, 28.6, 29.68, M + 1 + i, M + 1.07 + i, -32 + w, -31.93 + w)
    box(frame, w ? 29.6 : 28.6, w ? 29.68 : 28.68, M + 1.5 + i, M + 1.56 + i, -32, -30.92)
  }
  for (let i = 0; i < 6; i++) box(chalk, 28.3 + (i % 3) * 0.6, 28.55 + (i % 3) * 0.6, M + 9.6 + (i > 2 ? 0.4 : 0), M + 11.8, i > 2 ? -32.4 : -30.8, i > 2 ? -32.2 : -30.6)
  const entry = new THREE.PointLight(0xffb070, 16, 26, 1.6)
  entry.position.set(28, BASE + 1.9, 6.4)
  root.add(entry)

  const ground = (u: number, v: number, y = 0) => {
    const p = dkPoint(u, v)
    return p.setY(height(p.x, p.z) + y)
  }
  const chance = (n: number) => Math.abs(Math.sin(n * 91.7 + 47.3) * 43758.5) % 1
  const tree = ground(36, 41)
  const sprig = document.createElement('canvas')
  sprig.width = sprig.height = 512
  const t = sprig.getContext('2d')!
  t.lineCap = 'round'
  const needles = (x0: number, y0: number, x1: number, y1: number, long: number) => {
    const [dx, dy] = [x1 - x0, y1 - y0]
    const size = Math.hypot(dx, dy)
    for (let k = 0; k < size; k += 2.2) for (const side of [-1, 1]) {
      const [x, y] = [x0 + (dx * k) / size, y0 + (dy * k) / size]
      const turn = Math.atan2(dy, dx) + side * (0.75 + Math.random() * 0.4)
      const reach = long * (1 - (k / size) * 0.45) * (0.7 + Math.random() * 0.5)
      t.strokeStyle = `hsl(${118 + Math.random() * 30} ${28 + Math.random() * 22}% ${14 + Math.random() * 22}%)`
      t.lineWidth = 3
      t.beginPath()
      t.moveTo(x, y)
      t.lineTo(x + Math.cos(turn) * reach, y + Math.sin(turn) * reach)
      t.stroke()
    }
  }
  needles(256, 505, 256, 20, 46)
  for (let k = 0; k < 6; k++) for (const side of [-1, 1]) {
    const y = 455 - k * 66 + side * 9
    needles(256, y, 256 + side * (200 - k * 24), y - 70 - k * 4, 34)
  }
  if (!LOOK.bare) for (let i = 0; i < 170; i++) {
    const y = 40 + Math.random() * 420
    t.fillStyle = `rgba(232,240,252,${0.35 + Math.random() * 0.45})`
    t.beginPath()
    t.ellipse(256 + (Math.random() - 0.5) * (80 + y * 0.6), y, 4 + Math.random() * 11, 3 + Math.random() * 5, Math.random() * 3, 0, 7)
    t.fill()
  }
  const sprigMap = new THREE.CanvasTexture(sprig)
  sprigMap.colorSpace = THREE.SRGBColorSpace
  sprigMap.anisotropy = 8
  const frond = new THREE.PlaneGeometry(1, 1, 2, 4).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  const bend = frond.getAttribute('position')
  for (let i = 0; i < bend.count; i++) bend.setY(i, -(bend.getZ(i) ** 2) * 0.16 - Math.abs(bend.getX(i)) * 0.28)
  frond.computeVertexNormals()
  const green = new THREE.MeshStandardMaterial({ map: sprigMap, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.9, emissive: 0xffa85a, emissiveMap: sprigMap, emissiveIntensity: 0.16 })
  green.defines!.CLEAN = ''
  const spread = (y: number) => 3.7 * Math.max(0, 1 - (y - 1) / 10.6) + 0.22
  const limbs: THREE.Matrix4[] = []
  for (let row = 0, y = 1.45; y < 11.4; row++, y += 0.36) {
    const count = Math.round(spread(y) * 6) + 6
    for (let k = 0; k < count; k++) {
      const n = row * 37 + k
      const long = spread(y) * (0.86 + chance(n) * 0.28)
      const at = new THREE.Vector3(tree.x, tree.y + y + (chance(n + 3) - 0.5) * 0.3, tree.z)
      const aim = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22 + chance(n + 5) * 0.26, ((k + chance(n + 9) * 0.6) / count) * Math.PI * 2 + row * 0.8, (chance(n + 11) - 0.5) * 0.5, 'YXZ'))
      limbs.push(new THREE.Matrix4().compose(at, aim, new THREE.Vector3(Math.max(0.55, long * 0.68), Math.max(0.55, long * 0.68), long)))
    }
  }
  const crown = new THREE.InstancedMesh(frond, green, limbs.length)
  limbs.forEach((m, i) => crown.setMatrixAt(i, m))
  crown.castShadow = crown.receiveShadow = true
  scene.add(crown)
  const core = new THREE.Mesh(new THREE.ConeGeometry(1.7, 10, 18, 1, true).translate(tree.x, tree.y + 6.4, tree.z), new THREE.MeshStandardMaterial({ color: 0x0f2416, roughness: 1, side: THREE.DoubleSide }))
  const bark = photo('bark_brown_02', 'diff')
  bark.repeat.set(2, 2)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3, 14).translate(tree.x, tree.y + 1.4, tree.z), new THREE.MeshStandardMaterial({ map: bark, roughness: 0.95 }))
  trunk.castShadow = true
  scene.add(core, trunk)
  world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.36).setTranslation(tree.x, tree.y + 2, tree.z))

  const posts = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + 0.25
    return new THREE.Vector3(tree.x + Math.cos(a) * 6, 0, tree.z + Math.sin(a) * 6)
  }).map((p) => p.setY(height(p.x, p.z) + 3))
  const lit: [THREE.Vector3, number, number][] = []
  for (let i = 0; i < 520; i++) {
    const k = i / 520
    const y = 1.3 + 9.9 * k ** 0.86
    const a = k * Math.PI * 2 * 9
    const far = spread(y) * 0.98 + 0.08
    lit.push([new THREE.Vector3(tree.x + Math.cos(a) * far, tree.y + y - 0.14 + Math.abs(Math.sin(i * 0.45)) * -0.16, tree.z + Math.sin(a) * far), i % 9 ? 0xffb347 : [0xff4030, 0x4fd0ff, 0x6cff6c][(i / 9) % 3], 0.042])
  }
  posts.forEach((from, i) => {
    const to = posts[(i + 1) % posts.length]
    for (let k = 1; k < 22; k++) lit.push([from.clone().lerp(to, k / 22).setY(from.y + ((to.y - from.y) * k) / 22 - Math.sin((k / 22) * Math.PI) * 0.6), [0xffb347, 0xff5038, 0xffd36a, 0x58c8ff][k % 4], 0.06])
  })
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), lit.length)
  lit.forEach(([at, color, size], i) => {
    bulbs.setMatrixAt(i, new THREE.Matrix4().makeScale(size, size, size).setPosition(at))
    bulbs.setColorAt(i, new THREE.Color(color).multiplyScalar(3.2))
  })
  scene.add(bulbs)
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.75, emissive: 0x2a1408 }), 110)
  for (let i = 0; i < 110; i++) {
    const y = 1.5 + 9 * (i / 110) ** 0.9
    const [a, far, size] = [i * 2.39996, spread(y) * 0.95 + 0.04, 0.17 - (y / 11) * 0.08]
    balls.setMatrixAt(i, new THREE.Matrix4().makeScale(size, size, size).setPosition(tree.x + Math.cos(a) * far, tree.y + y - 0.3, tree.z + Math.sin(a) * far))
    balls.setColorAt(i, new THREE.Color([0xd62a24, 0xf0b73c, 0x2f62c8, 0xd9dde4][i % 4]))
  }
  scene.add(balls)
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i / 10) * Math.PI * 2), Math.cos((i / 10) * Math.PI * 2)).multiplyScalar(i % 2 ? 0.25 : 0.62)))
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06).rotateY(DK_ANGLE).translate(tree.x, tree.y + 12.1, tree.z), new THREE.MeshStandardMaterial({ color: 0x7a1408, emissive: 0xff3a1c, emissiveIntensity: 3.4 }))
  scene.add(top)

  const wrapped: THREE.BufferGeometry[] = []
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + chance(i) * 0.4
    const [w, h, l, far] = [0.45 + chance(i + 1) * 0.4, 0.3 + chance(i + 2) * 0.4, 0.4 + chance(i + 3) * 0.35, 2.7 + chance(i + 4) * 0.7]
    for (const [bw, bh, bl, color] of [[w, h, l, [0xa8281f, 0x23608a, 0x2c6b3c, 0xc8962c][i % 4]], [w + 0.015, h + 0.015, 0.08, 0xeadfc4], [0.08, h + 0.02, l + 0.02, 0xeadfc4]]) {
      const piece = new THREE.BoxGeometry(bw, bh, bl).rotateY(a * 2.3).translate(tree.x + Math.cos(a) * far, tree.y + h / 2, tree.z + Math.sin(a) * far)
      const tone = new THREE.Color(color)
      piece.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: piece.getAttribute('position').count }, () => [tone.r, tone.g, tone.b]).flat(), 3))
      wrapped.push(piece)
    }
  }
  const gifts = new THREE.Mesh(mergeGeometries(wrapped), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }))
  gifts.castShadow = gifts.receiveShadow = true
  scene.add(gifts)

  const metal = new THREE.MeshStandardMaterial({ map: photo('concrete_wall_008', 'diff'), color: 0x6c6862, roughness: 0.75 })
  const stands = posts.map((p) => new THREE.CylinderGeometry(0.05, 0.08, 3.05, 8).translate(p.x, p.y - 1.5, p.z))
  const heads: THREE.BufferGeometry[] = []
  for (const [u, v] of [[-7, 31], [4, 30], [-3, 47]]) {
    const foot = ground(u, v)
    stands.push(new THREE.CylinderGeometry(0.09, 0.15, 6.4, 12).translate(foot.x, foot.y + 3.2, foot.z), new THREE.CylinderGeometry(0.2, 0.26, 0.5, 12).translate(foot.x, foot.y + 0.25, foot.z), new THREE.ConeGeometry(0.42, 0.28, 16).translate(foot.x, foot.y + 6.62, foot.z))
    heads.push(new THREE.CylinderGeometry(0.25, 0.14, 0.3, 16).translate(foot.x, foot.y + 6.33, foot.z))
    world.createCollider(RAPIER.ColliderDesc.cylinder(3.2, 0.16).setTranslation(foot.x, foot.y + 3.2, foot.z))
    lamps.push({ at: foot.clone().setY(foot.y + 6.1), power: 170, reach: 24, tone: [1, 0.7, 0.42] })
  }
  const poles = new THREE.Mesh(mergeGeometries(stands), metal)
  poles.castShadow = poles.receiveShadow = true
  const globes = new THREE.Mesh(mergeGeometries(heads), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffc27a, emissiveIntensity: 5 }))
  scene.add(poles, globes)
  for (const [u, v, power] of [[36, 36, 120], [31, 43, 80], [41, 43, 80]]) lamps.push({ at: ground(u, v, 3.6), power, reach: 17, tone: [1, 0.66, 0.34] })

  const bench = await thing('painted_wooden_bench')
  for (const part of bench.children as THREE.Mesh[]) {
    const seats = new THREE.Mesh(mergeGeometries([[29.2, 39], [42.8, 39], [36, 49]].map(([u, v]) => {
      const p = ground(u, v)
      return part.geometry.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(Math.atan2(tree.x - p.x, tree.z - p.z)).setPosition(p))
    })), part.material)
    seats.castShadow = seats.receiveShadow = true
    scene.add(seats)
  }
  for (const [u, v] of [[29.2, 39], [42.8, 39], [36, 49]]) {
    const p = ground(u, v, 0.45)
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.45, 0.55).setTranslation(p.x, p.y, p.z))
  }

  const alike = new Map<THREE.Material, THREE.Mesh[]>()
  for (const o of root.children) if (o instanceof THREE.Mesh) alike.set(o.material, [...(alike.get(o.material) ?? []), o])
  for (const [material, meshes] of alike) {
    if (meshes.length < 2) continue
    const whole = new THREE.Mesh(mergeGeometries(meshes.map((mesh) => {
      mesh.updateMatrix()
      return (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry).applyMatrix4(mesh.matrix)
    })), material)
    whole.castShadow = whole.receiveShadow = true
    root.remove(...meshes)
    root.add(whole)
  }
}
