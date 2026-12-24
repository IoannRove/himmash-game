import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const RANGE = 47

type Patch = { at: THREE.Vector3; r: number; from: number; count: number }
type Tile = { sphere: THREE.Sphere; patches: Patch[] }
type Pool = { mesh: THREE.InstancedMesh; m: Float32Array; c: Float32Array | null; tiles: Tile[]; reach: number; from: number; shown: Patch[]; casts: boolean; ids?: THREE.InstancedBufferAttribute; first?: number }

export const pools: Pool[] = []
const limited: THREE.Mesh[] = []

export function fuse(scene: THREE.Scene) {
  scene.updateMatrixWorld(true)
  const groups = new Map<string, THREE.Mesh[]>()
  const plain = THREE.Material.prototype.onBeforeCompile
  const visit = (o: THREE.Object3D) => {
    if (o instanceof THREE.LOD || !o.visible) return
    o.children.forEach(visit)
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o instanceof THREE.SkinnedMesh || o.children.length || o.userData.reach || o.renderOrder || !o.frustumCulled) return
    const material = o.material as THREE.Material
    const geometry = o.geometry as THREE.BufferGeometry
    if (Array.isArray(o.material) || !(material instanceof THREE.MeshStandardMaterial) || material.transparent || material.onBeforeCompile !== plain || o.matrixWorld.determinant() < 0) return
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    const middle = geometry.boundingSphere!.center.clone().applyMatrix4(o.matrixWorld)
    if (geometry.boundingSphere!.radius * o.matrixWorld.getMaxScaleOnAxis() > 60) return
    const shape = Object.entries(geometry.attributes).map(([name, a]) => `${name}${a.itemSize}${a.normalized}${a.array.constructor.name}`).sort()
    const key = [material.uuid, o.castShadow, o.receiveShadow, !!geometry.index, ...shape, Math.floor(middle.x / 130), Math.floor(middle.z / 130)].join()
    groups.set(key, [...(groups.get(key) ?? []), o])
  }
  visit(scene)
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const [first] = list
    const mesh = new THREE.Mesh(mergeGeometries(list.map((o) => o.geometry.clone().applyMatrix4(o.matrixWorld))), first.material)
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    for (const o of list) o.removeFromParent()
    scene.add(mesh)
  }
}

export function pool(scene: THREE.Scene) {
  const groups = new Map<string, THREE.InstancedMesh[]>()
  scene.traverse((o) => {
    if (!o.userData.reach || !(o as THREE.InstancedMesh).boundingSphere) return
    const mesh = o as THREE.InstancedMesh
    const key = [mesh.geometry.uuid, (mesh.material as THREE.Material).uuid, mesh.castShadow, mesh.userData.reach, mesh.userData.from].join()
    groups.set(key, [...(groups.get(key) ?? []), mesh])
  })
  const [spot, scale] = [new THREE.Vector3(), new THREE.Vector3()]
  const [matrix, turn] = [new THREE.Matrix4(), new THREE.Quaternion()]
  for (const list of groups.values()) {
    const [first] = list
    if (list.length < 2) {
      limited.push(first)
      continue
    }
    const total = list.reduce((sum, o) => sum + o.count, 0)
    const own = first.geometry.boundingSphere ?? (first.geometry.computeBoundingSphere(), first.geometry.boundingSphere!)
    const [m, c] = [new Float32Array(total * 16), first.instanceColor ? new Float32Array(total * 3) : null]
    let used = 0
    const tiles = list.map((o) => {
      const cells = new Map<string, number[]>()
      const source = o.instanceMatrix.array
      for (let i = 0; i < o.count; i++) {
        const key = `${Math.floor(source[i * 16 + 12] / 32)},${Math.floor(source[i * 16 + 14] / 32)}`
        cells.set(key, [...(cells.get(key) ?? []), i])
      }
      const patches = [...cells.values()].map((members) => {
        const from = used
        const box = new THREE.Box3()
        const middles = members.map((i) => {
          m.set(source.subarray(i * 16, i * 16 + 16), used * 16)
          if (c) c.set(o.instanceColor!.array.subarray(i * 3, i * 3 + 3), used * 3)
          used++
          matrix.fromArray(source, i * 16).decompose(spot, turn, scale)
          const middle = own.center.clone().applyMatrix4(matrix)
          box.expandByPoint(middle)
          return { middle, r: own.radius * Math.max(scale.x, scale.y, scale.z) }
        })
        const at = box.getCenter(new THREE.Vector3())
        return { at, r: middles.reduce((most, { middle, r }) => Math.max(most, middle.distanceTo(at) + r), 0), from, count: members.length }
      })
      return { sphere: o.boundingSphere!, patches }
    })
    const mesh = new THREE.InstancedMesh(first.geometry, first.material, total)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    if (c) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3).setUsage(THREE.DynamicDrawUsage)
    mesh.receiveShadow = first.receiveShadow
    mesh.frustumCulled = mesh.visible = false
    mesh.boundingSphere = tiles.reduce((all, { sphere }) => all.union(sphere), tiles[0].sphere.clone())
    for (const o of list) {
      o.removeFromParent()
      o.dispose()
    }
    scene.add(mesh)
    pools.push({ mesh, m, c, tiles, reach: first.userData.reach, from: first.userData.from ?? -1e9, shown: [], casts: first.castShadow })
  }
}

const wide = new THREE.PerspectiveCamera()
const cone = new THREE.Frustum()
const seen = { at: new THREE.Vector3(1e6, 0, 0), way: new THREE.Vector3(), fov: 0 }
const way = new THREE.Vector3()
const ball = new THREE.Sphere()

export function cull(camera: THREE.PerspectiveCamera) {
  const eye = camera.position
  camera.getWorldDirection(way)
  if (seen.at.distanceTo(eye) < 2 && seen.way.dot(way) > 0.996 && Math.abs(seen.fov - camera.fov) < 3) return
  seen.at.copy(eye)
  seen.way.copy(way)
  seen.fov = camera.fov
  const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
  wide.fov = Math.min(150, camera.fov + 18)
  wide.aspect = Math.tan(Math.min(1.5, Math.atan(tall * camera.aspect) + 0.16)) / Math.tan(THREE.MathUtils.degToRad(wide.fov / 2))
  wide.far = 6000
  wide.updateProjectionMatrix()
  wide.position.copy(eye)
  wide.quaternion.copy(camera.quaternion)
  wide.updateMatrixWorld()
  cone.setFromProjectionMatrix(wide.projectionMatrix.clone().multiply(wide.matrixWorldInverse))
  for (const o of limited) {
    const sphere = (o as THREE.InstancedMesh).boundingSphere!
    const gap = sphere.center.distanceTo(eye) - sphere.radius
    o.visible = gap < o.userData.reach && gap >= (o.userData.from ?? -1e9)
  }
  for (const p of pools) {
    const list: Patch[] = []
    for (const { sphere, patches } of p.tiles) {
      const gap = sphere.center.distanceTo(eye) - sphere.radius
      if (gap >= p.reach || gap < p.from) continue
      for (const patch of patches) if (cone.intersectsSphere(ball.set(patch.at, patch.r + 2.2))) list.push(patch)
    }
    if (list.length === p.shown.length && list.every((patch, i) => patch === p.shown[i])) continue
    p.shown = list
    const [matrices, colors] = [p.mesh.instanceMatrix, p.mesh.instanceColor]
    let n = 0
    for (const { from, count } of [...list].sort((a, b) => a.at.distanceToSquared(eye) - b.at.distanceToSquared(eye))) {
      if (p.ids) for (let i = 0; i < count; i++) p.ids.array[n + i] = p.first! + from + i
      else matrices.array.set(p.m.subarray(from * 16, (from + count) * 16), n * 16)
      colors?.array.set(p.c!.subarray(from * 3, (from + count) * 3), n * 3)
      n += count
    }
    p.mesh.count = n
    p.mesh.visible = n > 0
    for (const part of p.ids ? [p.ids] : [matrices, colors]) {
      if (!part || !n) continue
      part.clearUpdateRanges()
      part.addUpdateRange(0, n * part.itemSize)
      part.needsUpdate = true
    }
  }
}

export function stillShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, light: THREE.SpotLight | THREE.DirectionalLight) {
  const [STILL, COPY, TWIN] = light instanceof THREE.SpotLight ? [1, 2, 3] : [1, 4, 5]
  const twins = new Map<Pool, THREE.InstancedMesh>()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.castShadow || o instanceof THREE.SkinnedMesh || o.userData.sheet) return
    for (let up = o.parent; up; up = up.parent) if (up instanceof THREE.LOD) return
    o.layers.set(STILL)
  })
  camera.layers.enable(STILL)
  const fixed = light.clone()
  fixed.shadow.autoUpdate = false
  fixed.shadow.camera.updateProjectionMatrix()
  fixed.shadow.camera.layers.mask = (1 << STILL) | (1 << TWIN)
  light.shadow.camera.layers.mask = 1 | (1 << COPY)
  const { x: size } = light.shadow.mapSize
  fixed.shadow.map = new THREE.WebGLRenderTarget(size, size)
  fixed.shadow.map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType)
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  sheet.customDepthMaterial = new THREE.ShaderMaterial({
    uniforms: { tStill: { value: fixed.shadow.map.depthTexture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tStill; varying vec2 vUv; void main(){ gl_FragDepth = texture2D(tStill, vUv).r; gl_FragColor = vec4(1.0); }',
  })
  sheet.castShadow = true
  sheet.userData.sheet = true
  sheet.frustumCulled = false
  sheet.layers.set(COPY)
  scene.add(sheet)
  const cast = renderer.shadowMap.render
  renderer.shadowMap.render = (lights, target, eye) => cast.call(renderer.shadowMap, target === scene ? [fixed, ...lights] : lights, target, eye)
  const last = new THREE.Vector3(1e6, 0, 0)
  return () => {
    if (!light.shadow.autoUpdate || last.equals(light.position)) return
    last.copy(light.position)
    fixed.position.copy(light.position)
    fixed.target.position.copy(light.target.position)
    fixed.updateMatrixWorld()
    fixed.target.updateMatrixWorld()
    fixed.shadow.needsUpdate = true
    fixed.shadow.updateMatrices(fixed)
    for (const p of pools) {
      if (!p.casts) continue
      twins.get(p)?.removeFromParent()
      twins.get(p)?.dispose()
      twins.delete(p)
      const list = p.tiles.flatMap(({ patches }) => patches.filter(({ at, r }) => (light instanceof THREE.SpotLight ? Math.hypot(at.x - last.x, at.z - last.z) < RANGE + r : fixed.shadow.getFrustum().intersectsSphere(ball.set(at, r)))))
      if (!list.length) continue
      const twin = new THREE.InstancedMesh(p.mesh.geometry, p.mesh.material, list.reduce((sum, { count }) => sum + count, 0))
      let n = 0
      for (const { from, count } of list) {
        twin.instanceMatrix.array.set(p.m.subarray(from * 16, (from + count) * 16), n * 16)
        n += count
      }
      twin.castShadow = true
      twin.frustumCulled = false
      twin.boundingSphere = p.mesh.boundingSphere
      twin.layers.set(TWIN)
      scene.add(twin)
      twins.set(p, twin)
    }
  }
}
