import * as THREE from 'three'
import type { Beam } from './kit'
import { rng } from './kit'

type Request = { group: THREE.Object3D; box: THREE.Box3; count: THREE.Vector3; beams: Beam[]; origin: THREE.Vector3; open: THREE.Vector3; voxel: number; blur: boolean; ambient?: number }

const SIDE = 128
const linear = (c: number) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

export async function bake({ group, box, count, beams, origin, open, voxel, blur, ambient = 0 }: Request) {
  const roll = rng(4242)
  const low = box.min.clone().subScalar(voxel * 3)
  const size = box.max.clone().addScalar(voxel * 3).sub(low).divideScalar(voxel).ceil()
  const [nx, ny, nz] = size.toArray()
  const total = nx * ny * nz
  const slot = new Int32Array(total).fill(-1)
  const list: number[] = []
  const albedo: number[] = []
  const weight: number[] = []
  const lights = new Map<string, { flux: number[]; area: number; n: number[]; spots: number[] }>()

  const images = new Map<THREE.Texture, Uint8ClampedArray>()
  const sample = (t: THREE.Texture, u: number, v: number) => {
    if (!images.has(t)) {
      const c = document.createElement('canvas')
      c.width = c.height = SIDE
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.drawImage(t.image as CanvasImageSource, 0, 0, SIDE, SIDE)
      images.set(t, g.getImageData(0, 0, SIDE, SIDE).data)
    }
    const wrap = (k: number) => Math.floor((k - Math.floor(k)) * SIDE) % SIDE
    const at = ((t.flipY ? SIDE - 1 - wrap(v) : wrap(v)) * SIDE + wrap(u)) * 4
    const d = images.get(t)!
    return [linear(d[at] / 255), linear(d[at + 1] / 255), linear(d[at + 2] / 255)]
  }

  group.updateMatrixWorld(true)
  const [a, b, c, ab, ac, p] = Array.from({ length: 6 }, () => new THREE.Vector3())
  group.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.InstancedMesh).isInstancedMesh || o.userData.moving || o.userData.hidden) return
    const material = mesh.material as THREE.MeshStandardMaterial
    if (material.transparent || !material.color) return
    const lamp = !material.isMeshStandardMaterial
    const power = lamp ? (material.userData.bake as number ?? 1) : 0
    const at = mesh.geometry.getAttribute('position')
    const uv = mesh.geometry.getAttribute('uv')
    const color = material.vertexColors ? mesh.geometry.getAttribute('color') : null
    const index = mesh.geometry.index!
    for (let t = 0; t < index.count; t += 3) {
      const [i, j, k] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]
      a.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld)
      b.fromBufferAttribute(at, j).applyMatrix4(mesh.matrixWorld)
      c.fromBufferAttribute(at, k).applyMatrix4(mesh.matrixWorld)
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      const normal = ab.clone().cross(ac)
      const area = normal.length() / 2
      if (area < 1e-9) continue
      normal.normalize()
      const steps = Math.max(1, Math.ceil(Math.max(ab.length(), ac.length(), b.distanceTo(c)) / (voxel * 0.55)))
      const share = area / (((steps + 1) * (steps + 2)) / 2)
      for (let q = 0; q <= steps; q++) for (let r = 0; r <= steps - q; r++) {
        const [s1, s2] = [q / steps, r / steps]
        p.copy(a).addScaledVector(ab, s1).addScaledVector(ac, s2).addScaledVector(normal, -voxel * 0.02).sub(low).divideScalar(voxel).floor()
        if (p.x < 0 || p.y < 0 || p.z < 0 || p.x >= nx || p.y >= ny || p.z >= nz) continue
        const cell = p.x + nx * (p.y + ny * p.z)
        let id = slot[cell]
        if (id < 0) {
          id = slot[cell] = list.length
          list.push(cell)
          albedo.push(0, 0, 0)
          weight.push(0)
        }
        let look = material.map && uv ? sample(material.map, uv.getX(i) * (1 - s1 - s2) + uv.getX(j) * s1 + uv.getX(k) * s2, uv.getY(i) * (1 - s1 - s2) + uv.getY(j) * s1 + uv.getY(k) * s2) : [1, 1, 1]
        look = [look[0] * material.color.r * (color ? color.getX(i) : 1), look[1] * material.color.g * (color ? color.getY(i) : 1), look[2] * material.color.b * (color ? color.getZ(i) : 1)]
        const base = lamp ? [0.7, 0.7, 0.7] : look
        for (let n = 0; n < 3; n++) albedo[id * 3 + n] += base[n] * share
        weight[id] += share
        const shine = lamp ? look.map((l) => l * power) : material.emissiveIntensity && material.emissive.getHex() ? [material.emissive.r, material.emissive.g, material.emissive.b].map((e) => e * material.emissiveIntensity) : null
        if (shine && Math.max(...shine) > 0) {
          const key = [p.x, p.y, p.z].map((k) => Math.floor(k / 5)).join()
          const light = lights.get(key) ?? { flux: [0, 0, 0], area: 0, n: [0, 0, 0], spots: [] }
          lights.set(key, light)
          for (let n = 0; n < 3; n++) light.flux[n] += shine[n] * share
          light.area += share
          normal.toArray().forEach((n, k) => { light.n[k] += n * share })
          if (light.spots.length < 90 && roll() < 0.4 || !light.spots.length) light.spots.push(a.x + ab.x * s1 + ac.x * s2, a.y + ab.y * s1 + ac.y * s2, a.z + ab.z * s1 + ac.z * s2)
        }
      }
    }
  })
  const faces = list.length
  for (let i = 0; i < faces; i++) for (let n = 0; n < 3; n++) albedo[i * 3 + n] = Math.min(0.85, albedo[i * 3 + n] / weight[i])
  const lamps = [...lights.values()].filter((l) => Math.max(...l.flux) > 0)

  const free = new Uint8Array(total)
  const start = open.clone().sub(low).divideScalar(voxel).floor()
  const queue = [start.x + nx * (start.y + ny * start.z)]
  free[queue[0]] = 1
  const hop = [1, -1, nx, -nx, nx * ny, -nx * ny]
  while (queue.length) {
    const cell = queue.pop()!
    const [x, y, z] = [cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / nx / ny)]
    for (let f = 0; f < 6; f++) {
      if ((f === 0 && x === nx - 1) || (f === 1 && !x) || (f === 2 && y === ny - 1) || (f === 3 && !y) || (f === 4 && z === nz - 1) || (f === 5 && !z)) continue
      const next = cell + hop[f]
      if (!free[next] && slot[next] < 0) {
        free[next] = 1
        queue.push(next)
      }
    }
  }

  let hitFace = 0
  const trace = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number) => {
    let [x, y, z] = [Math.floor(ox), Math.floor(oy), Math.floor(oz)]
    const [sx, sy, sz] = [dx > 0 ? 1 : -1, dy > 0 ? 1 : -1, dz > 0 ? 1 : -1]
    const [ix, iy, iz] = [Math.abs(1 / (dx || 1e-9)), Math.abs(1 / (dy || 1e-9)), Math.abs(1 / (dz || 1e-9))]
    let tx = (dx > 0 ? x + 1 - ox : ox - x) * ix
    let ty = (dy > 0 ? y + 1 - oy : oy - y) * iy
    let tz = (dz > 0 ? z + 1 - oz : oz - z) * iz
    for (;;) {
      let t: number
      if (tx < ty && tx < tz) { t = tx; tx += ix; x += sx; hitFace = sx > 0 ? 1 : 0 }
      else if (ty < tz) { t = ty; ty += iy; y += sy; hitFace = sy > 0 ? 3 : 2 }
      else { t = tz; tz += iz; z += sz; hitFace = sz > 0 ? 5 : 4 }
      if (t > far) return -1
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return -1
      const id = slot[x + nx * (y + ny * z)]
      if (id >= 0) return id
    }
  }

  const E = new Float32Array(faces * 18)
  const direct = new Float32Array(faces * 18)
  const sides = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  const cones = beams.map((s) => {
    const at = new THREE.Vector3(...s.at).add(origin)
    return { at: at.clone().sub(low).divideScalar(voxel), way: new THREE.Vector3(...s.to).add(origin).sub(at).normalize(), inner: Math.cos(s.angle * (1 - (s.soft ?? 0.5))), outer: Math.cos(s.angle), color: new THREE.Color(s.color).multiplyScalar(s.power) }
  })
  const lampLight = (ox: number, oy: number, oz: number, shots: number, some: number, take: (dx: number, dy: number, dz: number, r: number, g: number, b: number) => void) => {
    const many = Math.min(some, lamps.length)
    const stride = lamps.length / many
    const shift = roll()
    for (let one = 0; one < many; one++) {
      const lamp = lamps[Math.floor((one + shift) * stride) % lamps.length]
      const long = Math.hypot(...lamp.n)
      for (let k = 0; k < shots; k++) {
        const n = Math.floor((roll() * lamp.spots.length) / 3) * 3
        let [dx, dy, dz] = [(lamp.spots[n] - low.x) / voxel - ox, (lamp.spots[n + 1] - low.y) / voxel - oy, (lamp.spots[n + 2] - low.z) / voxel - oz]
        const d = Math.hypot(dx, dy, dz) || 1e-6
        dx /= d; dy /= d; dz /= d
        const facing = Math.max(0, -(dx * lamp.n[0] + dy * lamp.n[1] + dz * lamp.n[2])) + (lamp.area - long) / 4
        const metres = Math.max(d * voxel, 0.25)
        const gain = facing / lamp.area / (metres * metres) / shots * stride
        if (gain * Math.max(...lamp.flux) < 1e-6) continue
        if (d > 2.6 && trace(ox, oy, oz, dx, dy, dz, d - 2.2) >= 0) continue
        take(dx, dy, dz, lamp.flux[0] * gain, lamp.flux[1] * gain, lamp.flux[2] * gain)
      }
    }
  }
  const seen: number[] = []
  let began = performance.now()
  const rest = async () => {
    if (performance.now() - began < 60) return
    await new Promise((r) => setTimeout(r))
    began = performance.now()
  }
  for (let i = 0; i < faces; i++) {
    const cell = list[i]
    const [x, y, z] = [cell % nx, Math.floor(cell / nx) % ny, Math.floor(cell / nx / ny)]
    for (let f = 0; f < 6; f++) {
      const [nX, nY, nZ] = sides[f]
      if (x + nX < 0 || y + nY < 0 || z + nZ < 0 || x + nX >= nx || y + nY >= ny || z + nZ >= nz || !free[cell + hop[f]]) continue
      seen.push(i * 6 + f)
      const at = (i * 6 + f) * 3
      const [ox, oy, oz] = [x + 0.5 + nX, y + 0.5 + nY, z + 0.5 + nZ]
      lampLight(ox, oy, oz, 1, 28, (dx, dy, dz, r, g, b) => {
        const cos = dx * nX + dy * nY + dz * nZ
        if (cos <= 0) return
        direct[at] += r * cos
        direct[at + 1] += g * cos
        direct[at + 2] += b * cos
      })
      for (const cone of cones) {
        let [dx, dy, dz] = [cone.at.x - ox, cone.at.y - oy, cone.at.z - oz]
        const d = Math.hypot(dx, dy, dz)
        dx /= d; dy /= d; dz /= d
        const cos = dx * nX + dy * nY + dz * nZ
        const inside = THREE.MathUtils.smoothstep(-(dx * cone.way.x + dy * cone.way.y + dz * cone.way.z), cone.outer, cone.inner)
        if (cos <= 0 || inside <= 0 || (d > 3 && trace(ox, oy, oz, dx, dy, dz, d - 2.5) >= 0)) continue
        const gain = (cos * inside) / (d * voxel) ** 2
        direct[at] += cone.color.r * gain
        direct[at + 1] += cone.color.g * gain
        direct[at + 2] += cone.color.b * gain
      }
    }
    if (i % 500 === 0) await rest()
  }
  E.set(direct)
  for (let bounce = 0; bounce < 4; bounce++) {
    const next = new Float32Array(direct)
    const rays = 28
    for (let q = 0; q < seen.length; q++) {
      const code = seen[q]
      const f = code % 6
      const cell = list[Math.floor(code / 6)]
      const [nX, nY, nZ] = sides[f]
      const [ox, oy, oz] = [(cell % nx) + 0.5 + nX, (Math.floor(cell / nx) % ny) + 0.5 + nY, Math.floor(cell / nx / ny) + 0.5 + nZ]
      let [r, g, bl] = [0, 0, 0]
      const spin = roll()
      for (let k = 0; k < rays; k++) {
        const [h, turn] = [Math.sqrt((k + 0.5) / rays), (k * 0.618034 + spin) * 6.28318]
        const [u, w, up] = [Math.cos(turn) * h, Math.sin(turn) * h, Math.sqrt(1 - h * h)]
        const hit = f < 2 ? trace(ox, oy, oz, nX * up, u, w, 1e5) : f < 4 ? trace(ox, oy, oz, u, nY * up, w, 1e5) : trace(ox, oy, oz, u, w, nZ * up, 1e5)
        if (hit < 0) { r += ambient; g += ambient; bl += ambient; continue }
        const from = (hit * 6 + hitFace) * 3
        r += E[from] * albedo[hit * 3]
        g += E[from + 1] * albedo[hit * 3 + 1]
        bl += E[from + 2] * albedo[hit * 3 + 2]
      }
      next[code * 3] += r / rays
      next[code * 3 + 1] += g / rays
      next[code * 3 + 2] += bl / rays
      if (q % 2000 === 0) await rest()
    }
    E.set(next)
  }

  const [cx, cy, cz] = count.toArray()
  const probes = cx * cy * cz
  const sh = new Float32Array(probes * 27)
  let state = new Uint8Array(probes)
  const step = box.max.clone().sub(box.min).divide(count).divideScalar(voxel)
  const lean = box.min.clone().sub(low).divideScalar(voxel)
  const gather = (at: number, dx: number, dy: number, dz: number, r: number, g: number, b: number) => {
    const basis = [0.282095, dy * 0.488603, dz * 0.488603, dx * 0.488603, dx * dy * 1.092548, dy * dz * 1.092548, (3 * dz * dz - 1) * 0.315392, dx * dz * 1.092548, (dx * dx - dy * dy) * 0.546274]
    for (let n = 0; n < 9; n++) {
      sh[at + n * 3] += r * basis[n]
      sh[at + n * 3 + 1] += g * basis[n]
      sh[at + n * 3 + 2] += b * basis[n]
    }
  }
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const id = i + cx * (j + cy * k)
    const centre = [lean.x + (i + 0.5) * step.x, lean.y + (j + 0.5) * step.y, lean.z + (k + 0.5) * step.z]
    let best = 1e9
    let spot: number[] | null = null
    const reach = [step.x, step.y, step.z].map((s) => Math.floor(s * 0.5))
    for (let z = -reach[2]; z <= reach[2]; z++) for (let y = -reach[1]; y <= reach[1]; y++) for (let x = -reach[0]; x <= reach[0]; x++) {
      const [px, py, pz] = [Math.floor(centre[0]) + x, Math.floor(centre[1]) + y, Math.floor(centre[2]) + z]
      if (px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz || !free[px + nx * (py + ny * pz)]) continue
      const d = x * x + y * y + z * z
      if (d < best) {
        best = d
        spot = [px + 0.5, py + 0.5, pz + 0.5]
      }
    }
    if (!spot) continue
    if (!best) spot = centre
    state[id] = 1
    const rays = 220
    const share = (4 * Math.PI) / rays
    const spin = roll()
    for (let q = 0; q < rays; q++) {
      const up = 1 - (2 * (q + 0.5)) / rays
      const flat = Math.sqrt(1 - up * up)
      const turn = (q * 0.618034 + spin) * 6.28318
      const [dx, dy, dz] = [Math.cos(turn) * flat, up, Math.sin(turn) * flat]
      const hit = trace(spot[0], spot[1], spot[2], dx, dy, dz, 1e5)
      if (hit < 0) { if (ambient) gather(id * 27, dx, dy, dz, (ambient * share) / Math.PI, (ambient * share) / Math.PI, (ambient * share) / Math.PI); continue }
      const from = (hit * 6 + hitFace) * 3
      const gain = share / Math.PI
      gather(id * 27, dx, dy, dz, E[from] * albedo[hit * 3] * gain, E[from + 1] * albedo[hit * 3 + 1] * gain, E[from + 2] * albedo[hit * 3 + 2] * gain)
    }
    lampLight(spot[0], spot[1], spot[2], 4, 1e9, (dx, dy, dz, r, g, b) => gather(id * 27, dx, dy, dz, r, g, b))
    if (id % 40 === 0) await rest()
  }
  if (blur) for (const [hopTo, along, size2] of [[1, 0, cx], [cx, 1, cy], [cx * cy, 2, cz]]) {
    const before = sh.slice()
    for (let id = 0; id < probes; id++) {
      if (!state[id]) continue
      const place = [id % cx, Math.floor(id / cx) % cy, Math.floor(id / cx / cy)][along]
      const near = [place > 0 && state[id - hopTo] ? id - hopTo : id, place < size2 - 1 && state[id + hopTo] ? id + hopTo : id]
      for (let n = 0; n < 27; n++) sh[id * 27 + n] = before[id * 27 + n] * 0.5 + (before[near[0] * 27 + n] + before[near[1] * 27 + n]) * 0.25
    }
  }
  for (let pass = 0; pass < 10; pass++) {
    const after = state.slice()
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      const id = i + cx * (j + cy * k)
      if (state[id]) continue
      let near = 0
      for (let z = Math.max(0, k - 1); z <= Math.min(cz - 1, k + 1); z++) for (let y = Math.max(0, j - 1); y <= Math.min(cy - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(cx - 1, i + 1); x++) {
        const other = x + cx * (y + cy * z)
        if (!state[other]) continue
        const w = 1 / (Math.abs(x - i) + Math.abs(y - j) + Math.abs(z - k))
        near += w
        for (let n = 0; n < 27; n++) sh[id * 27 + n] += sh[other * 27 + n] * w
      }
      if (!near) continue
      for (let n = 0; n < 27; n++) sh[id * 27 + n] /= near
      after[id] = 1
    }
    state = after
  }
  const bright: number[] = []
  for (let id = 0; id < probes; id++) if (state[id]) bright.push((sh[id * 27] * 0.3 + sh[id * 27 + 1] * 0.6 + sh[id * 27 + 2] * 0.1) * 0.886227)
  bright.sort((x, y) => x - y)

  const deep = cz + 2
  const out = new Uint16Array(cx * cy * deep * 7 * 4)
  for (let part = 0; part < 7; part++) for (let k = 0; k < deep; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const from = (i + cx * (j + cy * Math.min(cz - 1, Math.max(0, k - 1)))) * 27
    const to = (i + cx * (j + cy * (k + part * deep))) * 4
    for (let n = 0; n < 4; n++) {
      const c = part * 4 + n
      out[to + n] = c < 27 ? THREE.DataUtils.toHalfFloat(sh[from + c] * (c >= 12 ? 0.8 : 1)) : 0
    }
  }
  return { data: out, stats: { voxels: faces, sides: seen.length, lamps: lamps.length, median: bright[bright.length >> 1], low: bright[Math.floor(bright.length * 0.1)], high: bright[Math.floor(bright.length * 0.95)] } }
}
