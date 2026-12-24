import * as THREE from 'three'
import '../lamps'
import '../snow'

type Spot = { x: number; y: number; z: number }
export const zone: { low: Spot; high: Spot; eye: Spot } = { low: { x: 0, y: 0, z: 0 }, high: { x: 1, y: 1, z: 1 }, eye: { x: 0, y: 0, z: 0 } }

THREE.ShaderChunk.envmap_common_pars_fragment += `
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined(USE_ENVMAP) && defined(STANDARD)
  uniform vec3 uZoneLow, uZoneHigh, uZoneEye;
  vec3 withinZone(vec3 way){
    vec3 at = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition;
    vec3 far = max((uZoneHigh - at) / way, (uZoneLow - at) / way);
    return at + way * max(min(far.x, min(far.y, far.z)), 0.0) - uZoneEye;
  }
#endif`
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );', `
      #if NUM_LIGHT_PROBE_GRIDS > 0 && defined(STANDARD)
        reflectVec = withinZone(reflectVec);
      #endif
      vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );`)
THREE.ShaderChunk.lights_fragment_maps = `
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( RE_IndirectDiffuse )
  vec3 baked = irradiance;
#endif
${THREE.ShaderChunk.lights_fragment_maps}
#if NUM_LIGHT_PROBE_GRIDS > 0 && defined( RE_IndirectDiffuse )
  irradiance = baked;
#endif`

export function preparePhysical() {
  Object.assign(THREE.ShaderLib.physical.uniforms, { uZoneLow: { value: zone.low }, uZoneHigh: { value: zone.high }, uZoneEye: { value: zone.eye } })
}

export class Grid extends THREE.Light {
  isLightProbeGrid = true
  texture: THREE.Data3DTexture | null = null
  boundingBox = new THREE.Box3()
  resolution = new THREE.Vector3(1, 1, 1)
  priority = 0
}

export function atlas(count: THREE.Vector3, data?: Uint16Array<ArrayBuffer>) {
  const [nx, ny, nz] = count.toArray()
  const size = nx * ny * (nz + 2) * 28
  if (!data || data.length !== size) {
    data = new Uint16Array(size)
    const dim = THREE.DataUtils.toHalfFloat(1.2)
    for (let i = 0; i < nx * ny * (nz + 2); i++) data.fill(dim, i * 4, i * 4 + 3)
  }
  const t = new THREE.Data3DTexture(data, nx, ny, (nz + 2) * 7)
  t.format = THREE.RGBAFormat
  t.type = THREE.HalfFloatType
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

export const busy = { value: false }

export class Mirror {
  private target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  private matrix = { value: new THREE.Matrix4() }
  private map = { value: this.target.texture as THREE.Texture }
  private eye = new THREE.PerspectiveCamera()

  constructor(material: THREE.MeshStandardMaterial, private point: THREE.Vector3, private normal: THREE.Vector3, private share = 0.5, ripple = 0, blur = 5) {
    material.customProgramCacheKey = () => `mirror${ripple}|${blur}`
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uMirror: this.map, uMirrorAt: this.matrix })
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uMirrorAt; varying vec4 vMirror;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMirror = uMirrorAt * modelMatrix * vec4(transformed, 1.0);')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMirror; varying vec4 vMirror;')
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          vec2 mirrorAt = vMirror.xy / vMirror.w + (normal - normalize(vNormal)).xy * ${ripple.toFixed(3)};
          radiance = textureLod(uMirror, mirrorAt, roughnessFactor * ${blur.toFixed(1)}).rgb;`)
    }
  }

  dispose() { this.target.dispose() }

  attach(mesh: THREE.Object3D) {
    mesh.onBeforeRender = (renderer, scene, camera) => {
      if (busy.value || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return
      const from = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
      const gap = from.clone().sub(this.point).dot(this.normal)
      if (gap <= 0) return
      const way = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))
      const eye = this.eye
      eye.position.copy(from).addScaledVector(this.normal, -2 * gap)
      eye.up.copy(up.reflect(this.normal))
      eye.lookAt(eye.position.clone().add(way.reflect(this.normal)))
      eye.near = (camera as THREE.PerspectiveCamera).near
      eye.far = (camera as THREE.PerspectiveCamera).far
      eye.updateMatrixWorld()
      eye.projectionMatrix.copy((camera as THREE.PerspectiveCamera).projectionMatrix)
      this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.normal, this.point).applyMatrix4(eye.matrixWorldInverse)
      const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const p = eye.projectionMatrix.elements
      const q = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
      clip.multiplyScalar(2 / clip.dot(q))
      p[2] = clip.x
      p[6] = clip.y
      p[10] = clip.z + 1 - 0.003
      p[14] = clip.w
      const before = renderer.getRenderTarget()
      const size = before ? [before.width, before.height] : renderer.getDrawingBufferSize(new THREE.Vector2()).toArray()
      this.target.setSize(Math.ceil(size[0] * this.share), Math.ceil(size[1] * this.share))
      const shadows = renderer.shadowMap.autoUpdate
      busy.value = true
      mesh.visible = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(this.target)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(before)
      renderer.shadowMap.autoUpdate = shadows
      mesh.visible = true
      busy.value = false
    }
  }
}
