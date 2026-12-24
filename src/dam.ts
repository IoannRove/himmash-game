import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lamps } from './lamps'
import { photo } from './facade'
import { height, RIVER } from './terrain'

type Kind = 'plaster' | 'trim' | 'concrete' | 'parapet' | 'paint' | 'decal' | 'glass' | 'lamp' | 'ice' | 'water' | 'foam'

const UP = new THREE.Vector3(0, 1, 0)
const STATION = [-105.8, 599.2]
const ROAD = [[-64, 558.2], [-70.23, 567.58], [-85.43, 591.68], [-110.57, 627.82], [-154.4, 688.6]]
const RUST = 0x5a3426
const IRON = 0x2a2c2f

export function createDam(scene: THREE.Scene, world: RAPIER.World) {
  let seed = 20261223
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
    t.anisotropy = 16
    if (color) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const blot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, squash = 1) => {
    const phase = rand() * 9
    g.beginPath()
    for (let a = 0; a < 6.28; a += 0.22) {
      const k = r * (0.72 + 0.2 * Math.sin(a * 3 + phase) + 0.14 * Math.sin(a * 7 + phase * 2) + rand() * 0.16)
      g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k * squash)
    }
    g.closePath()
    g.fill()
  }

  const pink = canvas(1024, 2048)
  const relief = canvas(1024, 2048)
  pink.fillStyle = '#bd8c7e'
  pink.fillRect(0, 0, 1024, 2048)
  relief.fillStyle = '#909090'
  relief.fillRect(0, 0, 1024, 2048)
  for (let i = 0; i < 420; i++) {
    pink.fillStyle = `rgba(${rand() < 0.5 ? '206,142,122' : '132,70,60'},${0.03 + rand() * 0.07})`
    blot(pink, rand() * 1024, rand() * 2048, 30 + rand() * 130, 0.6)
  }
  for (let y = 0; y < 2048; y += 102.4) {
    pink.fillStyle = 'rgba(70,36,32,.42)'
    pink.fillRect(0, y, 1024, 4)
    pink.fillStyle = 'rgba(232,190,174,.16)'
    pink.fillRect(0, y + 4, 1024, 3)
  }
  for (let i = 0; i < 70; i++) {
    const [x, y, long] = [rand() * 1024, rand() * 500, 200 + rand() * 900]
    const drip = pink.createLinearGradient(0, y, 0, y + long)
    drip.addColorStop(0, `rgba(48,34,32,${0.08 + rand() * 0.16})`)
    drip.addColorStop(1, 'rgba(48,34,32,0)')
    pink.fillStyle = drip
    pink.fillRect(x, y, 4 + rand() * 22, long)
  }
  for (let i = 0; i < 95; i++) {
    const low = rand() ** 2.2
    const [x, y, r] = [rand() * 1024, 2030 - low * 480, (1.15 - low) * (16 + rand() * 72)]
    pink.fillStyle = 'rgba(78,50,44,.5)'
    blot(pink, x + 3, y - 4, r * 1.05, 0.62)
    pink.fillStyle = ['#8d8176', '#7c4335', '#9d8f80', '#6f3b31', '#a55e4c'][i % 5]
    blot(pink, x, y, r, 0.6)
    relief.fillStyle = 'rgba(96,96,96,.7)'
    blot(relief, x, y, r, 0.6)
  }
  const soil = pink.createLinearGradient(0, 1700, 0, 2048)
  soil.addColorStop(0, 'rgba(40,32,28,0)')
  soil.addColorStop(1, 'rgba(48,40,36,.42)')
  pink.fillStyle = soil
  pink.fillRect(0, 1700, 1024, 348)
  for (let i = 0; i < 30000; i++) {
    const [x, y, r] = [rand() * 1024, rand() * 2048, 1.5 + rand() * 3]
    const v = rand()
    pink.fillStyle = v < 0.5 ? `rgba(60,24,20,${0.1 + v * 0.3})` : `rgba(255,214,196,${(v - 0.5) * 0.36})`
    pink.fillRect(x, y, r, r * 0.8)
    relief.fillStyle = v < 0.5 ? 'rgba(30,30,30,.4)' : 'rgba(235,235,235,.42)'
    relief.fillRect(x, y, r, r)
  }

  const chalk = canvas(512, 512)
  chalk.fillStyle = '#cfcac0'
  chalk.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 260; i++) {
    chalk.fillStyle = `rgba(${['96,88,78', '240,238,232', '120,104,88'][i % 3]},${0.04 + rand() * 0.1})`
    blot(chalk, rand() * 512, rand() * 512, 4 + rand() * 46, 0.7)
  }
  for (let i = 0; i < 44; i++) {
    chalk.fillStyle = `rgba(62,54,46,${0.05 + rand() * 0.12})`
    chalk.fillRect(rand() * 512, 0, 1 + rand() * 7, 512)
  }
  for (let i = 0; i < 26; i++) {
    chalk.fillStyle = i % 2 ? '#a88f80' : '#8f877c'
    blot(chalk, rand() * 512, rand() * 512, 2 + rand() * 9)
  }

  const metal = canvas(512, 512)
  metal.fillStyle = '#d6d6d6'
  metal.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 1500; i++) {
    metal.fillStyle = `rgba(${['70,44,30', '255,250,244', '30,28,26'][i % 3]},${0.05 + rand() * 0.13})`
    blot(metal, rand() * 512, rand() * 512, 1 + rand() * 13, 1.3)
  }

  const walls = canvas(4096, 1024)
  for (const row of [0, 1]) {
    const top = row * 512
    walls.save()
    walls.beginPath()
    walls.rect(0, top, 4096, 512)
    walls.clip()
    walls.fillStyle = row ? '#7f7c76' : '#c4c1ba'
    walls.fillRect(0, top, 4096, 512)
    for (let i = 0; i < 700; i++) {
      walls.fillStyle = `rgba(${(row ? ['172,168,160', '64,62,58', '198,196,190', '92,86,76'] : ['238,237,232', '122,118,110', '214,206,192', '98,92,82'])[i % 4]},${0.05 + rand() * 0.14})`
      blot(walls, rand() * 4096, top + rand() * 512, 10 + rand() * 100, 0.5)
    }
    for (let i = 0; i < 170; i++) {
      const long = 60 + rand() * 420
      const drip = walls.createLinearGradient(0, top, 0, top + long)
      drip.addColorStop(0, `rgba(40,36,30,${0.1 + rand() * 0.28})`)
      drip.addColorStop(1, 'rgba(40,36,30,0)')
      walls.fillStyle = drip
      walls.fillRect(rand() * 4096, top, 3 + rand() * 26, long)
    }
    if (row) {
      walls.lineCap = walls.lineJoin = 'round'
      for (const [x, wide, a, b] of [[240, 700, '#4f7f98', '#a9c4cc'], [2050, 860, '#3f7a86', '#c9d6d2'], [3380, 420, '#7c6a94', '#b6b2c2']] as [number, number, string, string][]) {
        walls.globalAlpha = 0.62
        for (let i = 0; i < 26; i++) {
          walls.fillStyle = i % 3 ? a : b
          blot(walls, x + rand() * wide, top + 130 + rand() * 260, 30 + rand() * 76, 0.8)
        }
        walls.globalAlpha = 0.8
        for (let i = 0; i < 7; i++) {
          walls.strokeStyle = i % 2 ? '#1e2c38' : b
          walls.lineWidth = 7 + rand() * 9
          walls.beginPath()
          let [px, py] = [x + rand() * wide, top + 120 + rand() * 260]
          walls.moveTo(px, py)
          for (let k = 0; k < 5; k++) {
            const [qx, qy] = [px + (rand() - 0.4) * 190, top + 90 + rand() * 320]
            walls.bezierCurveTo(px + 60, py - 90, qx - 60, qy + 90, qx, qy)
            px = qx
            py = qy
          }
          walls.stroke()
        }
      }
    }
    walls.globalAlpha = 0.78
    for (const [text, x, y, size, ink, tilt] of (row
      ? [['УРАЛ', 1180, 330, 230, '#23272b', -0.05], ['КИТ', 1690, 300, 150, '#a8322c', 0.06], ['ОМА', 3040, 340, 210, '#1f5d3c', -0.08], ['2007', 3860, 280, 120, '#23272b', 0.03]]
      : [['ХИММАШ', 330, 330, 210, '#2b2c2e', -0.03], ['КОТ', 1720, 320, 170, '#383a3c', 0.05], ['НИНА + САША', 2440, 300, 120, '#8f3b46', -0.02], ['РЕКА', 3420, 330, 190, '#33506a', 0.04]]) as [string, number, number, number, string, number][]) {
      walls.save()
      walls.translate(x, top + y)
      walls.rotate(tilt)
      walls.font = `${size}px "Russo One", Arial, sans-serif`
      walls.strokeStyle = ink
      walls.lineWidth = 9
      walls.strokeText(text, 0, 0)
      walls.restore()
    }
    walls.globalAlpha = 1
    for (let i = 0; i < 150; i++) {
      const edge = i % 3 === 0
      const [x, y, r] = [rand() * 4096, top + (edge ? rand() * 26 : 512 - rand() ** 2 * 260), 6 + rand() * (edge ? 32 : 50)]
      walls.fillStyle = 'rgba(38,34,30,.55)'
      blot(walls, x + 2, y - 4, r, 0.6)
      walls.fillStyle = row ? '#6a655c' : ['#8b857a', '#9b9080', '#78736a'][i % 3]
      blot(walls, x, y, r * 0.94, 0.58)
    }
    for (let k = 0; k < 6; k++) {
      walls.fillStyle = 'rgba(28,26,24,.75)'
      walls.fillRect(k * 682.7 + 3, top, 7, 512)
      walls.fillStyle = 'rgba(28,26,24,.16)'
      walls.fillRect(k * 682.7 - 26, top, 66, 512)
    }
    walls.strokeStyle = 'rgba(30,28,26,.55)'
    walls.lineWidth = 2
    for (let i = 0; i < 34; i++) {
      walls.beginPath()
      let [x, y] = [rand() * 4096, top]
      walls.moveTo(x, y)
      while (y < top + 512 && rand() > 0.07) walls.lineTo((x += (rand() - 0.5) * 44), (y += 18 + rand() * 26))
      walls.stroke()
    }
    walls.restore()
  }

  const art = canvas(1024, 1024)
  art.translate(256, 256)
  art.fillStyle = '#6b3f2f'
  art.beginPath()
  for (const [x, y] of [[-250, -40], [-130, -66], [-96, -128], [96, -128], [130, -66], [250, -40], [226, 62], [120, 78], [84, 132], [-84, 132], [-120, 78], [-226, 62]]) art.lineTo(x, y)
  art.fill()
  art.strokeStyle = '#9a5b40'
  art.lineWidth = 9
  art.stroke()
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    art.fillStyle = i % 2 ? '#5c2f22' : '#74402c'
    art.fillRect(side * 176 - 50, -36 + i * 22, 100, 11)
  }
  art.fillStyle = '#1c1210'
  art.beginPath()
  art.arc(0, 0, 112, 0, 7)
  art.fill()
  for (let a = 0; a < 36; a++) {
    art.save()
    art.rotate((a / 36) * Math.PI * 2)
    art.fillStyle = ['#b9762f', '#9a5a26', '#c98c3d'][a % 3]
    art.beginPath()
    art.ellipse(0, -98, 15, 7, a % 2 ? 0.7 : -0.7, 0, 7)
    art.fill()
    art.restore()
  }
  art.fillStyle = '#b3241d'
  art.strokeStyle = '#e09a50'
  art.lineWidth = 6
  art.beginPath()
  for (let i = 0; i < 10; i++) {
    const [r, a] = [i % 2 ? 31 : 78, (i / 10) * Math.PI * 2 - Math.PI / 2]
    art.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  art.closePath()
  art.fill()
  art.stroke()
  art.setTransform(1, 0, 0, 1, 512, 0)
  art.fillStyle = '#8d9190'
  art.fillRect(0, 0, 512, 1024)
  for (let i = 0; i < 260; i++) {
    art.fillStyle = `rgba(${['92,58,40', '196,200,198', '60,62,62'][i % 3]},${0.06 + rand() * 0.16})`
    blot(art, rand() * 512, rand() * 1024, 5 + rand() * 46, 1.4)
  }
  for (const x of [4, 128, 250, 262, 384, 500]) {
    art.fillStyle = 'rgba(30,30,30,.65)'
    art.fillRect(x, 0, x > 240 && x < 270 ? 6 : 4, 1024)
    art.fillStyle = 'rgba(220,224,222,.35)'
    art.fillRect(x + 6, 0, 3, 1024)
  }
  for (const y of [10, 250, 500, 750, 1008]) {
    art.fillStyle = 'rgba(40,38,36,.5)'
    art.fillRect(0, y, 512, 6)
    for (let x = 14; x < 512; x += 31) art.fillRect(x, y + 12, 5, 5)
  }
  const mud = art.createLinearGradient(0, 760, 0, 1024)
  mud.addColorStop(0, 'rgba(84,48,30,0)')
  mud.addColorStop(1, 'rgba(84,48,30,.75)')
  art.fillStyle = mud
  art.fillRect(0, 760, 512, 264)
  art.fillStyle = '#222'
  art.fillRect(276, 520, 16, 90)
  art.setTransform(1, 0, 0, 1, 0, 512)
  art.fillStyle = '#d8a818'
  art.fillRect(4, 4, 248, 248)
  art.strokeStyle = '#1c1a14'
  art.lineWidth = 8
  art.strokeRect(14, 14, 228, 228)
  art.fillStyle = '#1c1a14'
  art.textAlign = 'center'
  art.font = '600 46px Oswald, Arial, sans-serif'
  art.fillText('ОХРАННАЯ', 128, 84)
  art.fillText('ЗОНА', 128, 140)
  art.font = '600 30px Oswald, Arial, sans-serif'
  art.fillText('НЕ ВХОДИТЬ', 128, 200)
  art.fillStyle = '#d9d9d4'
  art.fillRect(260, 4, 248, 120)
  art.fillStyle = '#15171a'
  art.font = '600 100px Oswald, Arial, sans-serif'
  art.fillText('16', 384, 100)
  for (let i = 0; i < 9; i++) {
    art.fillStyle = i % 2 ? '#17181a' : '#d8d6cf'
    art.beginPath()
    art.moveTo(260, 260 + i * 28)
    art.lineTo(340, 232 + i * 28)
    art.lineTo(340, 260 + i * 28)
    art.lineTo(260, 288 + i * 28)
    art.fill()
  }

  const room = canvas(512, 256)
  room.fillStyle = '#04060a'
  room.fillRect(0, 0, 256, 256)
  const dusk = room.createLinearGradient(0, 0, 256, 256)
  dusk.addColorStop(0, '#1a222c')
  dusk.addColorStop(0.5, '#0a0e14')
  dusk.addColorStop(1, '#05070a')
  room.fillStyle = dusk
  room.fillRect(0, 0, 256, 256)
  const warm = room.createRadialGradient(400, 60, 8, 384, 110, 190)
  warm.addColorStop(0, '#ffe2a6')
  warm.addColorStop(0.25, '#d6913f')
  warm.addColorStop(1, '#4a2710')
  room.fillStyle = warm
  room.fillRect(256, 0, 256, 256)
  room.fillStyle = 'rgba(40,22,12,.55)'
  for (const x of [286, 440]) room.fillRect(x, 0, 20, 256)
  room.fillRect(256, 170, 256, 12)

  const flow = canvas(512, 512)
  flow.fillStyle = 'rgba(196,212,222,.34)'
  flow.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 1500; i++) {
    const [x, y, long] = [rand() * 512, rand() * 512, 60 + rand() * 260]
    flow.fillStyle = `rgba(${i % 4 ? '236,243,248' : '120,146,160'},${0.05 + rand() * 0.2})`
    for (const lift of [0, -512]) flow.fillRect(x, y + lift, 1 + rand() * 6, long)
  }
  const suds = canvas(512, 512)
  const lace = suds.createImageData(512, 512)
  const swells = Array.from({ length: 44 }, (_, i) => [Math.round((rand() - 0.5) * (5 + i * 1.3)), Math.round((rand() - 0.5) * (5 + i * 1.3)), rand() * 6.28, 1 / (1 + i * 0.05)])
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    let [a, b] = [0, 0]
    for (const [i, [fx, fy, phase, power]] of swells.entries()) {
      const wave = Math.sin(((x * fx + y * fy) / 512) * Math.PI * 2 + phase + (i > 9 ? a * 0.5 : 0)) * power
      if (i % 2) a += wave
      else b += wave
    }
    const thread = Math.max(0, 1 - Math.abs(a) / 0.7, 1 - Math.abs(b) / 0.5)
    const patch = THREE.MathUtils.smoothstep(a + b * 0.6, -2.5, 4)
    lace.data.set([232, 240, 245, 255 * Math.min(1, thread * (0.16 + patch * 0.5) + patch ** 2 * 0.62 + rand() * 0.06)], (y * 512 + x) * 4)
  }
  suds.putImageData(lace, 0, 0)
  const flowMap = texture(flow)
  const sudsMap = texture(suds)
  const roomMap = texture(room)

  const materials: Record<Kind, THREE.MeshStandardMaterial> = {
    plaster: new THREE.MeshStandardMaterial({ map: texture(pink), bumpMap: texture(relief, false), bumpScale: 1.1, vertexColors: true, roughness: 0.96 }),
    trim: new THREE.MeshStandardMaterial({ map: texture(chalk), vertexColors: true, roughness: 0.88 }),
    concrete: new THREE.MeshStandardMaterial({ map: photo('concrete_wall_008', 'diff'), normalMap: photo('concrete_wall_008', 'nor'), color: 0xe4ebff, vertexColors: true, roughness: 0.94 }),
    parapet: new THREE.MeshStandardMaterial({ map: texture(walls), vertexColors: true, roughness: 0.94 }),
    paint: new THREE.MeshStandardMaterial({ map: texture(metal), vertexColors: true, roughness: 0.62, metalness: 0.35 }),
    decal: new THREE.MeshStandardMaterial({ map: texture(art), alphaTest: 0.5, vertexColors: true, roughness: 0.7, metalness: 0.15 }),
    glass: new THREE.MeshStandardMaterial({ map: roomMap, emissiveMap: roomMap, emissive: 0xffffff, emissiveIntensity: 0.55, vertexColors: true, roughness: 0.08, metalness: 0.2 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff0d8, emissive: 0xffc27a, emissiveIntensity: 3.2, vertexColors: true }),
    ice: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22 }),
    water: new THREE.MeshStandardMaterial({ map: flowMap, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.3, side: THREE.DoubleSide }),
    foam: new THREE.MeshStandardMaterial({ map: sudsMap, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55 }),
  }
  for (const kind of ['decal', 'glass', 'lamp', 'ice', 'water', 'foam'] as Kind[]) materials[kind].defines!.CLEAN = ''

  const frame = (x: number, y: number, z: number, turn: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(1, 1, 1))
  const base = height(STATION[0], STATION[1])
  const house = frame(STATION[0], base, STATION[1], Math.atan2(15.87, 10.73))
  const along = Math.atan2(36.14, 25.14)
  const bank = frame(ROAD[2][0], 0, ROAD[2][1], along)
  const parts = new Map<Kind, THREE.BufferGeometry[]>()
  const put = (kind: Kind, geometry: THREE.BufferGeometry, at: THREE.Matrix4, tint = 0xffffff, ownUv = false) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')]
    const color = new THREE.Color(tint)
    if (!g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 4).map((_, i) => (i % 4 === 3 ? 1 : color.toArray()[i % 4])), 4))
    if (!ownUv) {
      const uv = new Float32Array(p.count * 2)
      const [wide, tall] = kind === 'plaster' ? [4.6, 9.2] : kind === 'concrete' ? [3, 3] : [1.6, 1.6]
      for (let i = 0; i < p.count; i++) {
        const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs)
        const flat = ny > 0.75
        uv[i * 2] = (nx > nz && !flat ? p.getZ(i) + 1.3 : p.getX(i)) / wide
        uv[i * 2 + 1] = (flat ? p.getZ(i) : p.getY(i)) / tall
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    }
    parts.set(kind, [...(parts.get(kind) ?? []), g.applyMatrix4(at)])
  }
  const box = (kind: Kind, at: THREE.Matrix4, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tint?: number) =>
    put(kind, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), at, tint)
  const sweep = (kind: Kind, at: THREE.Matrix4, points: number[][], normal: number[], wide: number, deep: number, tint?: number) => {
    const line = points.map((p) => new THREE.Vector3(...p))
    const face = new THREE.Vector3(...normal)
    const rings = line.map((p, i) => {
      const side = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).cross(face).normalize().multiplyScalar(wide / 2)
      const lift = face.clone().multiplyScalar(deep / 2)
      return [p.clone().add(side).add(lift), p.clone().add(side).sub(lift), p.clone().sub(side).sub(lift), p.clone().sub(side).add(lift)]
    })
    const out: number[] = []
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < 4; k++) {
      const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][(k + 1) % 4], rings[i][(k + 1) % 4], rings[i][k]]
      for (const v of [a, c, b, a, d, c]) out.push(v.x, v.y, v.z)
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
    g.computeVertexNormals()
    put(kind, g, at, tint)
  }
  const solid = (at: THREE.Matrix4, x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(at)
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(p.x, p.y, p.z).setRotation(new THREE.Quaternion().setFromRotationMatrix(at)))
  }
  const octagon = (kind: Kind, x: number, z: number, half: number, cut: number, y0: number, y1: number, tint?: number, top = half) => {
    const shape = new THREE.Shape([[1, 1 - cut], [1 - cut, 1], [cut - 1, 1], [-1, 1 - cut], [-1, cut - 1], [cut - 1, -1], [1 - cut, -1], [1, cut - 1]].map(([a, b]) => new THREE.Vector2(a * half, b * half)))
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.001) p.setXYZ(i, (p.getX(i) * top) / half, p.getY(i), (p.getZ(i) * top) / half)
    g.computeVertexNormals()
    put(kind, g.translate(x, y0, z), house, tint)
  }

  const [L, W, wall] = [9.58, 3.49, 2.92]
  box('concrete', house, -L - 0.12, L + 0.12, -1.6, 0.16, -W - 0.12, W + 0.12, 0xc4c4c8)
  box('plaster', house, -L + 0.6, L - 0.6, 4.3, 7.9, -wall, wall)
  box('plaster', house, -L + 0.9, L - 0.9, 0, 4.4, -wall + 0.5, wall - 0.5, 0xa89890)
  solid(house, 0, 4, 0, L, 5, W)
  for (const u of [-L + 1, 0, L - 1]) for (const v of [-W + 1, W - 1]) {
    const half = u ? 1 : 0.92
    octagon('plaster', u, v, half + 0.07, 0.2, 0, 0.7, 0xd8ccc4)
    octagon('plaster', u, v, half, 0.2, 0.7, 7.96)
    octagon('trim', u, v, half + 0.05, 0.22, 7.9, 8.02)
    octagon('trim', u, v, half + 0.06, 0.24, 8.02, 8.2, undefined, half + 0.24)
    octagon('trim', u, v, half + 0.26, 0.26, 8.2, 8.42)
    octagon('paint', u, v, half + 0.31, 0.26, 8.42, 8.47, 0x4a3028)
    octagon('paint', u, v, half + 0.31, 0.26, 8.47, 8.86, 0x5e4038, 0.12)
  }
  put('paint', new THREE.CylinderGeometry(0.01, 3.9, 0.5, 4, 1).rotateY(Math.PI / 4).scale(2.7, 1, 0.86).translate(0, 8.2, 0), house, 0x4e342b)

  const facade = (at: THREE.Matrix4, u0: number, u1: number, plane: number, count: number, radius: number, lit: number[], door: boolean) => {
    const [mid, wide] = [(u0 + u1) / 2, u1 - u0]
    for (const [y0, y1, out] of [[7.02, 7.14, 0.1], [7.14, 7.5, 0.05], [7.5, 7.6, 0.13], [7.6, 7.72, 0.22], [7.72, 7.88, 0.34]]) box('trim', at, u0, u1, y0, y1, plane - 0.1, plane + out)
    box('paint', at, u0, u1, 7.88, 7.94, plane - 0.8, plane + 0.4, 0x4a3028)
    for (let u = u0 + 0.16; u < u1 - 0.1; u += 0.3) box('trim', at, u, u + 0.13, 7.6, 7.71, plane + 0.2, plane + 0.3)
    for (const [y0, y1, out] of [[4.98, 5.1, 0.12], [5.1, 5.2, 0.2], [5.2, 5.26, 0.12]]) box('trim', at, u0, u1, y0, y1, plane - 0.1, plane + out)
    const pitch = wide / count
    for (let i = 0; i <= count; i++) {
      const u = u0 + i * pitch
      for (const k of i === 0 ? [1.4] : i === count ? [-1.4] : [-1, 0, 1]) {
        const at0 = u + k * pitch * 0.075
        box('trim', at, at0 - pitch * 0.028, at0 + pitch * 0.028, 5.26, 7.02, plane - 0.05, plane + 0.1)
      }
      if (i && i < count) for (const y of [5.26, 6.9]) box('trim', at, u - pitch * 0.125, u + pitch * 0.125, y, y + 0.12, plane - 0.05, plane + 0.13)
    }
    for (let i = 0; i < count; i++) {
      const [u, y] = [u0 + (i + 0.5) * pitch, 6.13]
      const ring = [[radius * 0.7, 0], [radius * 0.7, 0.13], [radius * 0.76, 0.17], [radius * 0.84, 0.17], [radius * 0.86, 0.13], [radius * 0.96, 0.12], [radius, 0.08], [radius, 0]].reverse().map(([r, h]) => new THREE.Vector2(r, h))
      put('trim', new THREE.LatheGeometry(ring, 40).rotateX(Math.PI / 2).translate(u, y, plane), at)
      const disc = new THREE.CircleGeometry(radius * 0.72, 32)
      const uv = disc.getAttribute('uv')
      for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 0.48 + (lit.includes(i) ? 0.51 : 0.01))
      put('glass', disc.translate(u, y, plane + 0.02), at, 0xffffff, true)
      const r = radius * 0.71
      for (const lean of [-1, 1]) for (let k = -5; k <= 5; k++) {
        const off = (k / 6) * r
        const half = Math.sqrt(r * r - off * off)
        const [dx, dy] = [Math.SQRT1_2, lean * Math.SQRT1_2]
        sweep('paint', at, [[u - dy * off - dx * half, y + dx * off - dy * half, plane + 0.07], [u - dy * off + dx * half, y + dx * off + dy * half, plane + 0.07]], [0, 0, 1], 0.02, 0.02, 0x121314)
      }
    }
    const [a, b] = [u0 + (door ? 0.24 : 0.16), u1 - (door ? 0.24 : 0.16)]
    for (const side of [0, 1]) box('plaster', at, side ? b : u0, side ? u1 : a, 0, 4.02, plane - 0.7, plane)
    for (const side of [0, 1]) box('trim', at, side ? b - 0.12 : u0, side ? u1 : a + 0.12, 3.98, 4.3, plane - 0.3, plane + 0.14)
    box('trim', at, u0, u1, 4.18, 4.4, plane - 0.5, plane + 0.18)
    box('trim', at, u0, u1, 4.4, 4.47, plane - 0.3, plane + 0.24)
    if (door) {
      box('trim', at, a, b, 2.95, 4.2, plane - 0.6, plane - 0.16)
      const leaf = new THREE.PlaneGeometry(b - a, 2.85)
      const uv = leaf.getAttribute('uv')
      for (let k = 0; k < 4; k++) uv.setX(k, 0.5 + uv.getX(k) * 0.5)
      put('decal', leaf.translate(mid, 1.55, plane - 0.14), at, 0xffffff, true)
      for (const x of [a, mid - 0.02, b - 0.06]) box('paint', at, x, x + 0.06, 0.14, 2.96, plane - 0.16, plane - 0.09, 0x6d706e)
      const sign = new THREE.PlaneGeometry(0.42, 0.42)
      const s = sign.getAttribute('uv')
      for (let k = 0; k < 4; k++) s.setXY(k, s.getX(k) * 0.25, 0.25 + s.getY(k) * 0.25)
      put('decal', sign.translate(mid - (b - a) * 0.26, 2.15, plane - 0.1), at, 0xffffff, true)
      put('lamp', new THREE.SphereGeometry(0.12, 14, 10).translate(mid, 3.58, plane - 0.04), at)
      box('paint', at, mid - 0.09, mid + 0.09, 3.66, 3.72, plane - 0.16, plane + 0.05, 0x2a2b2c)
      return
    }
    const panes = wide > 5 ? 3 : 1
    for (let i = 0; i < panes; i++) {
      const u = a + ((i + 0.5) / panes) * (b - a)
      const [half, y0, y1] = [0.55, 3.08, 3.94]
      const pane = new THREE.PlaneGeometry(half * 2, y1 - y0)
      const uv = pane.getAttribute('uv')
      for (let k = 0; k < 4; k++) uv.setX(k, uv.getX(k) * 0.48 + (lit.includes(i + 10) ? 0.51 : 0.01))
      put('glass', pane.translate(u, (y0 + y1) / 2, plane - 0.46), at, 0xffffff, true)
      for (let k = 0; k <= 3; k++) box('trim', at, u - half + (k / 3) * half * 2 - 0.03, u - half + (k / 3) * half * 2 + 0.03, y0, y1, plane - 0.48, plane - 0.41, 0xa09a90)
      for (const y of [y0, y1 - 0.05]) box('trim', at, u - half, u + half, y, y + 0.05, plane - 0.48, plane - 0.4, 0xa09a90)
    }
    const bars = Math.round((b - a) / 0.145)
    for (let i = 1; i < bars; i++) {
      const u = a + (i / bars) * (b - a) + Math.sin(i * 7.7) * 0.008
      const tall = 3.42 + Math.sin(i * 3.1) * 0.05
      const wideBar = i % 10 === 0 ? 0.035 : 0.014
      box('paint', at, u - wideBar, u + wideBar, 0.1, tall, plane - 0.2, plane - 0.2 + wideBar * 2, i % 4 ? RUST : 0x6b4030)
      put('paint', new THREE.ConeGeometry(wideBar + 0.014, 0.22, 4).translate(u, tall + 0.1, plane - 0.2 + wideBar), at, RUST)
    }
    for (const y of [0.32, 1.72, 3.12]) box('paint', at, a, b, y, y + 0.06, plane - 0.22, plane - 0.14, RUST)
    if (panes === 3) {
      const badge = new THREE.PlaneGeometry(1.5, 1.5)
      const uv = badge.getAttribute('uv')
      for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) * 0.5, 0.5 + uv.getY(k) * 0.5)
      for (const k of [0, 1, 2]) put('decal', badge.clone().translate(mid, 1.78, plane - 0.12 + k * 0.02), at, k < 2 ? 0x443028 : 0xffffff, true)
    }
  }
  const turned = (turn: number) => house.clone().multiply(new THREE.Matrix4().makeRotationY(turn))
  facade(house, 0.9, L - 1.98, wall, 3, 0.78, [1], false)
  facade(house, -L + 1.98, -0.9, wall, 3, 0.78, [0, 11], false)
  facade(turned(Math.PI), 0.9, L - 1.98, wall, 3, 0.78, [2], false)
  facade(turned(Math.PI), -L + 1.98, -0.9, wall, 3, 0.78, [], false)
  facade(turned(Math.PI / 2), -W + 1.98, W - 1.98, L - 0.6, 2, 0.6, [1], true)
  facade(turned(-Math.PI / 2), -W + 1.98, W - 1.98, L - 0.6, 2, 0.6, [], false)
  for (const u of [-L + 1, 0, L - 1]) {
    sweep('paint', house, [[u, 4.85, W - 0.02], [u, 4.98, W + 0.22], [u, 4.92, W + 0.42]], [1, 0, 0], 0.04, 0.04, IRON)
    put('paint', new THREE.CylinderGeometry(0.06, 0.2, 0.16, 14).translate(u, 4.88, W + 0.44), house, 0x2a3230)
    put('lamp', new THREE.SphereGeometry(0.075, 12, 8).translate(u, 4.79, W + 0.44), house)
    lamps.push({ at: new THREE.Vector3(u, 4.6, W + 1.3).applyMatrix4(house), power: 34, reach: 13, tone: [1, 0.7, 0.4] })
  }
  lamps.push({ at: new THREE.Vector3(L + 1.4, 3.5, 0).applyMatrix4(house), power: 24, reach: 11, tone: [1, 0.78, 0.52] })

  const fence = (at: THREE.Matrix4, x0: number, x1: number, y: number, z: number, waves: boolean, posts: boolean) => {
    const count = Math.round((x1 - x0) / 2.6)
    for (let i = 0; i < count; i++) {
      const [a, b] = [x0 + (i / count) * (x1 - x0), x0 + ((i + 1) / count) * (x1 - x0)]
      for (const [h, t, d] of [[0.12, 0.05, 0.05], [0.8, 0.035, 0.04], [1.0, 0.07, 0.11]]) box('paint', at, a, b, y + h - t / 2, y + h + t / 2, z - d / 2, z + d / 2, IRON)
      const cells = Math.round((b - a) / (waves ? 0.34 : 0.2))
      const cell = (b - a) / cells
      for (const side of [-1, 1]) {
        if (waves) {
          sweep('paint', at, Array.from({ length: cells * 6 + 1 }, (_, k) => [a + (k / 6) * cell, y + 0.46 + side * Math.sin((k / 6) * Math.PI) * 0.31, z + side * 0.012]), [0, 0, 1], 0.03, 0.03, IRON)
          continue
        }
        for (let c = 0; c < cells; c++) sweep('paint', at, Array.from({ length: 9 }, (_, k) => [a + (c + 0.5) * cell + side * Math.sin((k / 8) * Math.PI * 2) * cell * 0.42, y + 0.13 + (k / 8) * 0.66, z + side * 0.01]), [0, 0, 1], 0.026, 0.03, IRON)
      }
      for (let c = 0; c < cells; c++) box('paint', at, a + (c + 0.5) * cell - 0.03, a + (c + 0.5) * cell + 0.03, y + 0.86, y + 0.92, z - 0.015, z + 0.015, IRON)
      if (posts || i) {
        box('paint', at, a - 0.07, a + 0.07, y, y + 1.06, z - 0.08, z + 0.08, IRON)
        box('paint', at, a - 0.1, a + 0.1, y, y + 0.16, z - 0.11, z + 0.11, IRON)
        box('paint', at, a - 0.1, a + 0.1, y + 1.04, y + 1.09, z - 0.11, z + 0.11, IRON)
      }
    }
  }

  const parapet = (points: number[][], row: number, tall: number, thick: number, start: number) => {
    const profile = [[-0.5, -1.4], [-0.5, tall - 0.05], [-0.4, tall], [0.4, tall], [0.5, tall - 0.05], [0.5, -1.4]]
    const [out, uvs] = [[] as number[], [] as number[]]
    let [run, last] = [start, [] as { p: THREE.Vector3; uv: number[] }[]]
    points.slice(1).forEach((b, i) => {
      const a = points[i]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      const d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      const steps = Math.round(long / 0.4)
      for (let k = i ? 1 : 0; k <= steps; k++) {
        const s = (k / steps) * long
        const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
        const ground = Math.max(...[-0.9, 0, 0.9].map((o) => height(x - d[1] * o, z + d[0] * o)))
        const chip = rand() < 0.13 ? rand() * 0.13 : rand() * 0.015
        const ring = profile.map(([side, up], n) => {
          const o = side * thick * (n > 0 && n < 5 ? 1 - chip * 0.7 : 1.06) + (up < 0 ? 0 : (rand() - 0.5) * 0.012)
          return { p: new THREE.Vector3(x - d[1] * o, ground + up - (n === (k % 2 ? 1 : 4) || n === (k % 2 ? 2 : 3) ? chip : 0), z + d[0] * o), uv: [((row ? 1 : -1) * (run + s)) / 24, 1 - (row + 1) / 2 + THREE.MathUtils.clamp(((n === 2 || n === 3 ? up - 0.02 : up) + 0.12) / (tall + 0.14), 0.01, 0.985) / 2] }
        })
        if (last.length) for (let n = 0; n < 5; n++) for (const v of [last[n], last[n + 1], ring[n], last[n + 1], ring[n + 1], ring[n]]) {
          out.push(...v.p.toArray())
          uvs.push(...v.uv)
        }
        if ((!last.length || (i === points.length - 2 && k === steps))) for (const n of last.length ? [[0, 5, 1], [5, 4, 1], [1, 4, 2], [4, 3, 2]] : [[0, 1, 5], [5, 1, 4], [1, 2, 4], [4, 2, 3]]) for (const m of n) {
          out.push(...ring[m].p.toArray())
          uvs.push(run / 24 + profile[m][0] * 0.02, ring[m].uv[1])
        }
        last = ring
      }
      run += long
      const count = Math.max(1, Math.round(long / 4))
      for (let k = 0; k < count; k++) {
        const s = ((k + 0.5) / count) * long
        const [x, z] = [a[0] + d[0] * s, a[1] + d[1] * s]
        const half = long / count / 2
        const low = Math.max(...[-0.9, 0, 0.9].map((o) => height(x - d[1] * o, z + d[0] * o)))
        const rise = height(x + d[0] * half, z + d[1] * half) - height(x - d[0] * half, z - d[1] * half)
        const lean = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-d[1], d[0])).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(rise, half * 2)))
        world.createCollider(RAPIER.ColliderDesc.cuboid(half, tall / 2 + 0.2, thick / 2).setTranslation(x, low + tall / 2 - 0.2, z).setRotation(lean))
      }
    })
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    g.computeVertexNormals()
    put('parapet', g, new THREE.Matrix4(), 0xffffff, true)
  }

  const EDGE = 8.1
  const curb = ROAD.map((p, i) => {
    const [a, b, c] = [ROAD[Math.max(0, i - 1)], p, ROAD[Math.min(ROAD.length - 1, i + 1)]]
    const normals = [[a, b], [b, c]].filter(([q, r]) => q !== r).map(([q, r]) => {
      const long = Math.hypot(r[0] - q[0], r[1] - q[1])
      return new THREE.Vector2((r[1] - q[1]) / long, -(r[0] - q[0]) / long)
    })
    const n = normals.reduce((s, v) => s.add(v), new THREE.Vector2()).normalize()
    const k = EDGE / n.dot(normals[normals.length - 1].clone().normalize())
    return [p[0] + n.x * k, p[1] + n.y * k]
  })
  const spot = (t: number, o: number) => {
    const p = new THREE.Vector3(-t, 0, o).applyMatrix4(bank)
    return [p.x, p.z]
  }
  parapet([curb[0], curb[1], curb[2], spot(1.2, EDGE)], 1, 1.1, 0.34, 0)
  parapet([spot(33.2, EDGE), spot(36.5, EDGE)], 1, 1.1, 0.36, 21.2)
  parapet([spot(38, EDGE), curb[3], curb[4]], 1, 1.1, 0.34, 9)
  const crest = height(...(spot(15, 6) as [number, number]))
  fence(bank, -33.05, -1.35, crest + 0.16, EDGE, false, true)
  solid(bank, -17.2, crest + 0.55, EDGE, 16, 0.65, 0.1)
  box('concrete', bank, -33.2, -1.2, crest - 0.9, crest + 0.16, EDGE - 0.17, EDGE + 0.4, 0xdfe2e8)
  box('concrete', bank, -33.2, -1.2, crest - 0.4, crest + 0.025, 5.6, EDGE, 0xb4b6bc)
  solid(bank, -17.2, crest - 0.6, 6.95, 16, 0.625, 1.35)

  const pond = [[-86, 553], [-92.2, 558.3], [-99.7, 563.6], [-106.6, 567.3], [-110.8, 571.8], [-112.2, 575]]
  parapet(pond, 0, 0.98, 0.36, 0)
  parapet([[-120.2, 586.1], [-135.1, 605.2], [-139.2, 612.6], [-171.6, 658.4]], 0, 0.98, 0.36, 5)
  const [gx, gz] = [-120.2 + 112.2, 586.1 - 575]
  const reach = Math.hypot(gx, gz)
  const shore = height(-116.2, 580.5)
  const quay = frame(-112.2, shore, 575, Math.atan2(-gz, gx))
  box('concrete', quay, 0, reach, -1.5, 0.16, -0.24, 0.24, 0xe2e4ea)
  solid(quay, reach / 2, 0.5, 0, reach / 2, 0.7, 0.12)
  for (const [i, x] of [0, reach * 0.36, reach * 0.42, reach].entries()) {
    box('trim', quay, x - 0.26, x + 0.26, -1, 1.06, -0.26, 0.26, 0xb4b0a8)
    box('trim', quay, x - 0.33, x + 0.33, 1.06, 1.17, -0.33, 0.33, 0xb4b0a8)
    box('trim', quay, x - 0.32, x + 0.32, 0, 0.24, -0.32, 0.32, 0xa39e94)
    if (i !== 2) put('trim', new THREE.SphereGeometry(0.24, 22, 16).translate(x, 1.37, 0), quay, 0xb4b0a8)
    solid(quay, x, 0.6, 0, 0.3, 0.6, 0.3)
  }
  fence(quay, 0.26, reach * 0.36 - 0.26, 0.12, 0, true, false)
  fence(quay, reach * 0.42 + 0.26, reach - 0.26, 0.12, 0, true, false)

  for (const [x, z, w, h, d] of [[2.2, 1.7, 1.1, 1.35, 0.7], [3.5, 1.8, 0.8, 1.6, 0.6], [6.2, 1.6, 1.5, 0.9, 0.9]]) {
    box('concrete', quay, x - w / 2 - 0.12, x + w / 2 + 0.12, -0.5, 0.12, -z - d / 2 - 0.12, -z + d / 2 + 0.12, 0xc8cad0)
    box('paint', quay, x - w / 2, x + w / 2, 0.12, h, -z - d / 2, -z + d / 2, 0x6f7673)
    box('paint', quay, x - w / 2 - 0.05, x + w / 2 + 0.05, h, h + 0.05, -z - d / 2 - 0.05, -z + d / 2 + 0.05, 0x565c5a)
    for (const k of [-1, 1]) box('paint', quay, x + k * w * 0.24 - w * 0.21, x + k * w * 0.24 + w * 0.21, 0.2, h - 0.08, -z - d / 2 - 0.02, -z - d / 2, 0x7b8280)
    box('paint', quay, x + 0.03, x + 0.06, h * 0.5, h * 0.5 + 0.16, -z - d / 2 - 0.05, -z - d / 2, 0x222426)
    solid(quay, x, h / 2, -z, w / 2, h / 2, d / 2)
  }

  const mast = frame(-103, height(-103, 575), 575, 0.62)
  const spread = (y: number) => 0.4 - (y / 12.4) * 0.22
  const levels = Array.from({ length: 21 }, (_, i) => 0.3 + 12 * (i / 20) ** 0.92)
  for (const a of [-1, 1]) for (const b of [-1, 1]) sweep('paint', mast, [[a * spread(-0.4), -0.4, b * spread(-0.4)], [a * spread(12.4), 12.4, b * spread(12.4)]], [0, 0, 1], 0.075, 0.075, 0x5b4030)
  for (let i = 1; i < levels.length; i++) for (let side = 0; side < 4; side++) {
    const at = mast.clone().multiply(new THREE.Matrix4().makeRotationY((side * Math.PI) / 2))
    const [y0, y1, k] = [levels[i - 1], levels[i], (i + side) % 2 ? 1 : -1]
    sweep('paint', at, [[-k * spread(y0), y0, spread(y0)], [k * spread(y1), y1, spread(y1)]], [0, 0, 1], 0.05, 0.02, 0x6a4632)
    sweep('paint', at, [[k * spread(y0), y0, spread(y0) - 0.03], [-k * spread(y1), y1, spread(y1) - 0.03]], [0, 0, 1], 0.05, 0.02, 0x4f382c)
    if (i % 5 === 1) box('paint', at, -spread(y0), spread(y0), y0 - 0.03, y0 + 0.03, spread(y0) - 0.02, spread(y0) + 0.02, 0x5b4030)
  }
  box('concrete', mast, -0.6, 0.6, -0.8, 0.12, -0.6, 0.6, 0xd0d2d8)
  box('paint', mast, -0.8, 0.8, 11.7, 11.8, -0.05, 0.05, 0x4f382c)
  for (const x of [-0.7, 0, 0.7]) put('trim', new THREE.CylinderGeometry(0.05, 0.07, 0.2, 8).translate(x, 11.9, 0), mast, 0xc8d0d0)
  solid(mast, 0, 6, 0, 0.42, 6, 0.42)

  for (const [t, o, plate] of [[-5.5, -6.6, 1], [34.6, 6.5, 0]]) {
    const [x, z] = spot(t, o)
    const pole = frame(x, height(x, z), z, along)
    const ring = [[0.36, -0.4], [0.36, 0.12], [0.31, 0.16], [0.33, 0.3], [0.26, 0.42], [0.28, 0.52], [0.18, 0.68], [0.16, 0.74]].map(([r, h]) => new THREE.Vector2(r, h))
    put('paint', new THREE.LatheGeometry(ring, 20).toNonIndexed(), pole, 0x54382c)
    put('concrete', new THREE.CylinderGeometry(0.1, 0.155, 9.4, 14).translate(0, 5.3, 0), pole, 0xd6d8de)
    for (const y of [5.3, 6.4, 9.1]) put('paint', new THREE.CylinderGeometry(0.15, 0.15, 0.09, 12).translate(0, y, 0), pole, 0x5a3426)
    box('paint', pole, -0.75, 0.75, 9.3, 9.4, -0.05, 0.05, 0x4f382c)
    for (const k of [-0.65, 0.65]) put('trim', new THREE.CylinderGeometry(0.05, 0.07, 0.18, 8).translate(k, 9.48, 0), pole, 0xc8d0d0)
    solid(pole, 0, 4, 0, 0.17, 4, 0.17)
    if (!plate) continue
    for (const [y, w, h, u0, v0, uw, vh] of [[2.6, 0.24, 0.12, 0.254, 0.38, 0.242, 0.116], [1.3, 0.3, 1.1, 0.254, 0, 0.078, 0.23]]) {
      const tag = new THREE.PlaneGeometry(w, h)
      const uv = tag.getAttribute('uv')
      for (let k = 0; k < 4; k++) uv.setXY(k, u0 + uv.getX(k) * uw, v0 + uv.getY(k) * vh)
      put('decal', tag.translate(0, y, 0.165), pole, 0xffffff, true)
    }
    const top = new THREE.Vector3(0.65, 9.55, 0).applyMatrix4(pole)
    for (const [end, sag] of [[new THREE.Vector3(L - 1, 7.4, W).applyMatrix4(house), 0.5], [new THREE.Vector3(-0.7, 12, 0).applyMatrix4(mast), 0.4], [new THREE.Vector3(0.65, 9.55, 0).applyMatrix4(frame(...(() => { const [a, b] = spot(34.6, 6.5); return [a, height(a, b), b] as [number, number, number] })(), along)), 1.1]] as [THREE.Vector3, number][]) {
      sweep('paint', new THREE.Matrix4(), Array.from({ length: 13 }, (_, k) => {
        const p = top.clone().lerp(end, k / 12)
        return [p.x, p.y - Math.sin((k / 12) * Math.PI) * sag, p.z]
      }), [0, 1, 0], 0.022, 0.022, 0x0c0c0d)
    }
  }

  const [bx, bz] = spot(35.4, 7.3)
  const bin = frame(bx, height(bx, bz), bz, along)
  for (const [y0, y1, a, b] of [[0.12, 0.72, 0.17, 0.23], [0.72, 0.78, 0.26, 0.26]]) put('paint', new THREE.CylinderGeometry(b * 1.41, a * 1.41, y1 - y0, 4, 1).rotateY(Math.PI / 4).translate(0, (y0 + y1) / 2, 0), bin, 0x2f7a44)
  for (const x of [-0.29, 0.25]) box('paint', bin, x, x + 0.04, 0, 0.66, -0.03, 0.03, 0x24382a)
  solid(bin, 0, 0.4, 0, 0.27, 0.4, 0.25)

  const [sx, sz] = spot(37.25, EDGE)
  const top = height(sx, sz) + 0.04
  for (let i = 0; i < 9; i++) {
    const o = EDGE - 0.2 + i * 0.42
    const [x, z] = spot(37.25, o + 0.2)
    const y = Math.max(top - i * 0.16, height(x, z) + 0.05)
    box('concrete', bank, -37.95, -36.55, y - 0.9, y, o, o + 0.46, i % 2 ? 0xe0e2e8 : 0xc8cad0)
    solid(bank, -37.25, y - 0.45, o + 0.23, 0.7, 0.45, 0.23)
  }
  for (const x of [-38, -36.5]) sweep('paint', bank, [[x, top - 0.3, EDGE + 0.35], [x, top + 0.9, EDGE + 0.35], [x, top + 0.9 - 1.25, EDGE + 3.4], [x, top - 2, EDGE + 3.4]], [1, 0, 0], 0.045, 0.045, 0x3f5a48)

  const gate = frame(...(() => { const [x, z] = spot(-9, -6.6); return [x, height(x, z), z] as [number, number, number] })(), along)
  for (const x of [0, 4.6]) box('paint', gate, x - 0.09, x + 0.09, -0.4, x ? 1.15 : 0.95, -0.09, 0.09, 0x4a3a30)
  sweep('paint', gate, [[-0.4, 0.88, 0], [4.6, 1.05, 0]], [0, 0, 1], 0.08, 0.08, 0x54382c)
  sweep('paint', gate, [[0, 0.8, 0], [4.6, 0.45, 0]], [0, 0, 1], 0.05, 0.05, 0x54382c)
  for (const [x0, y0, x1, y1] of [[2.9, 0.6, 3.5, 1], [3.5, 1, 4.1, 0.5], [4.1, 0.5, 4.55, 1]]) sweep('paint', gate, [[x0, y0, 0], [x1, y1, 0]], [0, 0, 1], 0.04, 0.04, 0x54382c)
  solid(gate, 2.3, 0.5, 0, 2.4, 0.5, 0.08)

  const [deck, front, sill] = [crest - 1.95, 10.4, RIVER + 1.15]
  const gates = [-18.7, -14.65, -10.6]
  const [span, lintel] = [1.45, RIVER + 2.95]
  box('concrete', bank, -26.4, -4.2, RIVER - 2, crest - 0.02, 7.7, 9.2, 0xc9ccd4)
  box('concrete', bank, -26.4, -4.2, lintel, deck, 8.4, front, 0xd4d7de)
  box('concrete', bank, -26.5, -4.1, deck, deck + 0.16, 8.4, front + 0.22, 0xe4e7ee)
  for (const [a, b] of [[-26.4, gates[0] - span], [gates[0] + span, gates[1] - span], [gates[1] + span, gates[2] - span], [gates[2] + span, -4.2]]) {
    box('concrete', bank, a, b, RIVER - 2, lintel, 8.4, front, 0xbfc2ca)
    const [m, half] = [(a + b) / 2, Math.min(0.55, (b - a) / 2 - 0.12)]
    if (b - a < 2) {
      const nose = new THREE.CylinderGeometry(half, half * 1.15, sill + 0.7 - RIVER + 1.6, 14, 1, false, -Math.PI / 2, Math.PI)
      put('concrete', nose.translate(m, (sill + 0.7 + RIVER - 1.6) / 2, front + 1.7), bank, 0xa9acb4)
      box('concrete', bank, m - half, m + half, RIVER - 1.6, sill + 0.7, front, front + 1.72, 0xb0b3ba)
    }
  }
  for (const [i, x] of gates.entries()) {
    box('paint', bank, x - span, x + span, sill + 0.42 + (i === 1 ? 0.1 : 0), deck - 0.4, 9.55, 9.65, 0x4c4a44)
    for (let y = sill + 0.6; y < lintel; y += 0.4) box('paint', bank, x - span, x + span, y, y + 0.09, 9.65, 9.8, 0x5a4a3c)
    for (const k of [-1.1, -0.35, 0.35, 1.1]) box('paint', bank, x + k - 0.04, x + k + 0.04, sill + 0.5, lintel + 0.4, 9.65, 9.76, 0x54483c)
    for (const side of [-1, 1]) box('paint', bank, x + side * span - 0.08, x + side * span + 0.08, sill, lintel, 9.5, 9.95, 0x3b2f28)
    for (const k of [-0.8, 0.8]) {
      box('paint', bank, x + k - 0.05, x + k + 0.05, deck, deck + 1.25, 9.55, 9.65, 0x5a4a3c)
      put('paint', new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8).translate(x + k * 0.5, deck + 0.95, 9.6), bank, 0x6a6660)
    }
    box('paint', bank, x - 0.95, x + 0.95, deck + 1.2, deck + 1.34, 9.45, 9.75, 0x5a4a3c)
    box('paint', bank, x - 0.24, x + 0.24, deck + 1.34, deck + 1.68, 9.42, 9.78, 0x5f7480)
    put('paint', new THREE.TorusGeometry(0.24, 0.022, 6, 20).translate(x, deck + 1.52, 9.88), bank, 0x8d2f26)
    for (const turn of [0, 1, 2]) box('paint', bank.clone().multiply(new THREE.Matrix4().makeTranslation(x, deck + 1.52, 9.88)).multiply(new THREE.Matrix4().makeRotationZ((turn * Math.PI) / 3)), -0.23, 0.23, -0.012, 0.012, -0.012, 0.012, 0x8d2f26)
    const apron = new THREE.BoxGeometry(span * 2, 1, 6.4).rotateX(0.27).translate(x, sill - 1.32, front + 2.1)
    put('ice', apron, bank, 0x232a2e)
    box('ice', bank, x - span, x + span, RIVER - 1, sill, 8.4, front, 0x232a2e)
    for (const layer of [0, 1]) {
      const sheet = new THREE.PlaneGeometry(span * 2 - 0.05, 1, 22, 26)
      const p = sheet.getAttribute('position')
      const uv = sheet.getAttribute('uv')
      const shade = new Float32Array(p.count * 4)
      for (let k = 0; k < p.count; k++) {
        const s = 0.5 - p.getY(k)
        const o = 9.6 + s * 4.9
        const across = p.getX(k)
        const drop = Math.max(0, s - 0.18) / 0.82
        const ripple = Math.sin(across * 9 + s * 7 + i * 2) * 0.05 + Math.sin(across * 23 - s * 11) * 0.03
        p.setXYZ(k, x + across * (1 + drop * 0.12), THREE.MathUtils.lerp(sill + 0.36, RIVER + 0.06, Math.min(1, drop ** 1.55 * 1.1)) + ripple * (0.3 + drop) + layer * 0.07 * drop, o)
        uv.setXY(k, (across + layer * 0.7 + i * 0.37) / 2.4, 1 - s * (1.5 + layer * 0.4))
        shade.set([0.62 + drop * 0.38, 0.72 + drop * 0.28, 0.78 + drop * 0.22, Math.min(1, 0.75 + drop) * (s > 0.92 ? (1 - s) / 0.08 : 1)], k * 4)
      }
      sheet.setAttribute('color', new THREE.BufferAttribute(shade, 4))
      sheet.computeVertexNormals()
      put('water', sheet, bank, 0xffffff, true)
    }
    const churn = new THREE.PlaneGeometry(1, 1, 30, 16)
    const lumps = churn.getAttribute('position')
    const flecks = churn.getAttribute('uv')
    const blend = new Float32Array(lumps.count * 4)
    for (let k = 0; k < lumps.count; k++) {
      const [a, b] = [lumps.getX(k) * 2, 0.5 - lumps.getY(k)]
      const dome = Math.max(0, 1 - Math.abs(a) ** 4) * Math.sin(Math.min(1, b * 1.5 + 0.12) * Math.PI)
      const rough = Math.abs(Math.sin(a * 11 + i) * Math.cos(b * 17 + a * 5)) * 0.5 + rand() * 0.5
      lumps.setXYZ(k, x + a * (span + 0.45 + b * 0.5), RIVER + 0.04 + dome * (0.14 + rough * 0.42), front + 2.9 + b * 3)
      flecks.setXY(k, a * 0.7 + i * 0.3, 1 - b * 0.9)
      const edge = Math.max(0, 1 - Math.abs(a) ** 6) * Math.min(1, b * 6) * (1 - b) ** 0.7
      blend.set([1, 1, 1, Math.min(1, edge * (0.75 + rough * 0.8))], k * 4)
    }
    churn.setAttribute('color', new THREE.BufferAttribute(blend, 4))
    churn.computeVertexNormals()
    put('water', churn, bank, 0xffffff, true)
    for (let k = 0; k < 11; k++) {
      const long = 0.15 + rand() * 0.75
      put('ice', new THREE.ConeGeometry(0.03 + long * 0.055, long, 7).rotateX(Math.PI).translate(x - span + 0.15 + k * 0.26 + rand() * 0.1, lintel - long / 2 + 0.03, front - 0.05 - rand() * 0.1), bank, 0xbfd3de)
    }
  }
  for (let k = 0; k < 60; k++) {
    const long = 0.12 + rand() ** 2 * 0.8
    put('ice', new THREE.ConeGeometry(0.025 + long * 0.05, long, 6).rotateX(Math.PI).translate(-26 + k * 0.36 + rand() * 0.2, deck - long / 2 + 0.02, front + 0.18), bank, 0xc9dae3)
  }
  for (const y of [0.55, 1.05]) box('paint', bank, -26.2, -4.4, deck + y + 0.12, deck + y + 0.16, front + 0.06, front + 0.1, 0x6b6f70)
  for (let x = -26.2; x < -4.3; x += 1.98) box('paint', bank, x - 0.025, x + 0.025, deck, deck + 1.2, front + 0.055, front + 0.105, 0x6b6f70)

  for (const side of [-1, 1]) {
    const [x0, x1] = side > 0 ? [-6.7, -4.4] : [-21.8, -23.2]
    const wing = new THREE.BufferGeometry()
    const out: number[] = []
    const ends = [[x0, front - 0.3, deck + 0.16], [x0 + (x1 - x0) * 0.5, 15.5, deck - (side > 0 ? 0.9 : 0.05)], [x1, 21, RIVER + (side > 0 ? 1.15 : 2.3)]]
    for (let i = 1; i < 3; i++) {
      const [[ax, az, ay], [bx2, bz2, by]] = [ends[i - 1], ends[i]]
      const w = side * 0.7
      const long = Math.hypot(bx2 - ax, bz2 - az)
      const roof = (ay + by) / 2
      solid(bank.clone().multiply(new THREE.Matrix4().makeTranslation((ax + bx2 + w) / 2, 0, (az + bz2) / 2)).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(bx2 - ax, bz2 - az))), 0, (roof + RIVER - 1) / 2, 0, 0.35, (roof - RIVER + 1) / 2, long / 2)
      const [a0, a1, b0, b1] = [[ax, az], [ax + w, az], [bx2, bz2], [bx2 + w, bz2]]
      const low = RIVER - 2
      const quad = (p: number[], q: number[], r: number[], s: number[]) => out.push(...(side > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r]).flat())
      quad([a0[0], ay, a0[1]], [a0[0], low, a0[1]], [b0[0], low, b0[1]], [b0[0], by, b0[1]])
      quad([a0[0], ay, a0[1]], [b0[0], by, b0[1]], [b1[0], by, b1[1]], [a1[0], ay, a1[1]])
      quad([a1[0], ay, a1[1]], [b1[0], by, b1[1]], [b1[0], low, b1[1]], [a1[0], low, a1[1]])
      if (i === 2) quad([b0[0], by, b0[1]], [b0[0], low, b0[1]], [b1[0], low, b1[1]], [b1[0], by, b1[1]])
    }
    wing.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
    wing.computeVertexNormals()
    put('concrete', wing, bank, 0xcfd2d9)
    const shelf = new THREE.Shape()
    const inner: number[][] = []
    for (let o = front + 1.5; o < 30; o += 0.7) {
      const edge = THREE.MathUtils.lerp(x0, x1, Math.min(1.7, (o - front) / 10.6))
      shelf.lineTo(edge + side * 0.3, o)
      inner.push([edge - side * (0.25 + (o - front) * 0.085 + Math.sin(o * 2.1) * 0.22 + rand() * 0.4), o])
    }
    for (const p of inner.reverse()) shelf.lineTo(p[0], p[1])
    const ice = new THREE.ExtrudeGeometry(shelf, { depth: 0.14, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.05, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, RIVER + 0.16, 0)
    put('ice', ice, bank, 0xdfe8ee)
  }

  const pool = new THREE.PlaneGeometry(1, 1, 36, 44)
  const p = pool.getAttribute('position')
  const shade = new Float32Array(p.count * 4)
  const spread2 = pool.getAttribute('uv')
  for (let k = 0; k < p.count; k++) {
    const s = 0.5 - p.getY(k)
    const o = front + 1.6 + s * 22
    const across = p.getX(k) * 2
    const x = -15.1 + across * (7.9 + s * 3)
    const near = Math.min(...gates.map((q) => Math.abs(x - q)))
    const boil = Math.max(0, 1 - Math.abs(s - 0.1) / 0.13) * Math.max(0, 1 - near / 2.3)
    p.setXYZ(k, x, RIVER + 0.05 + boil * (0.22 + Math.abs(Math.sin(k * 12.9)) * 0.34), o)
    spread2.setXY(k, x / 5, 1 - o / 7)
    const fade = (1 - s) ** 1.5 * Math.max(0, 1 - Math.abs(across) ** 6) * Math.min(1, 0.25 + 1.4 * Math.max(0, 1 - near / (1.7 + s * 5)))
    shade.set([0.92, 0.96, 1, Math.min(1, fade * 1.3 + boil)], k * 4)
  }
  pool.setAttribute('color', new THREE.BufferAttribute(shade, 4))
  pool.computeVertexNormals()
  put('foam', pool, bank, 0xffffff, true)

  for (let i = 0; i < 74; i++) {
    const side = i % 2 ? 1 : -1
    const o = 13.5 + rand() * 17
    const mid = i % 9 === 0
    const r = (mid ? 0.4 : 0.25) + rand() * 0.6
    const rock = new THREE.SphereGeometry(r, 13, 9)
    const q = rock.getAttribute('position')
    for (let k = 0; k < q.count; k++) {
      const [x, y, z] = [q.getX(k), q.getY(k), q.getZ(k)]
      const bump = 0.9 + 0.13 * Math.sin((x * 3.1) / r + i) * Math.cos((z * 2.7) / r + i * 2) + 0.05 * Math.sin((y * 6 + x * 4) / r)
      q.setXYZ(k, x * bump * 1.25, y * bump * 0.72, z * bump)
    }
    rock.computeVertexNormals()
    const edge = side > 0 ? -5.6 + (o - front) * 0.2 : -22.4 - (o - front) * 0.13
    put('concrete', rock.rotateY(rand() * 6).translate(mid ? -19 + rand() * 8 : edge - side * rand() ** 2 * 2.3, RIVER + r * 0.12 + 0.03, mid ? 18 + rand() * 9 : o), bank, [0xa4a6ab, 0x85878c, 0xb6b4b2][i % 3])
  }
  for (const x of [-24.6, -6]) {
    const at = [x, crest - 0.5, 9.42]
    box('paint', bank, x - 0.18, x + 0.18, at[1] - 0.1, at[1] + 0.1, 9.2, at[2], 0x2c2f30)
    box('lamp', bank, x - 0.14, x + 0.14, at[1] - 0.07, at[1] + 0.07, at[2], at[2] + 0.02)
    lamps.push({ at: new THREE.Vector3(x + (x < -15 ? 4 : -4), crest - 0.9, 12.6).applyMatrix4(bank), power: 46, reach: 16, tone: [1, 0.82, 0.6] })
  }

  for (const [kind, geometries] of parts) {
    for (const g of geometries) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    const mesh = new THREE.Mesh(mergeGeometries(geometries), materials[kind])
    const thin = kind === 'water' || kind === 'foam' || kind === 'glass' || kind === 'lamp'
    mesh.castShadow = !thin
    mesh.receiveShadow = true
    scene.add(mesh)
  }

  return (time: number) => {
    flowMap.offset.y = (time * 0.85) % 1
    sudsMap.offset.y = (time * 0.11) % 1
  }
}
