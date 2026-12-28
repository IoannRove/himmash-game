import * as THREE from 'three'
import { LAMP_GLSL, lampMaps } from './lamps'
import map from './map.json'
import { air, hour, LOOK } from './looks'
import { HALF, height, MAP_UV, MID, within } from './terrain'
import { weather } from './weather'

const SPAN = 48
const CELL = 4
const COUNT = 512
const PATCH = 9.6
const GRAINS = 1600

THREE.ShaderChunk.normal_fragment_maps += `
#if defined(STANDARD) && !defined(CLEAN) && NUM_LIGHT_PROBE_GRIDS == 0
  float snowCap = ${LOOK.bare ? '0.0 * ' : ''}smoothstep(0.5, 0.78, inverseTransformDirection(normal, viewMatrix).y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88), snowCap);
  roughnessFactor = mix(roughnessFactor, 0.9, snowCap);
  metalnessFactor *= 1.0 - snowCap;
#endif`

export const SNOW_GLSL = `
uniform sampler2D uMask, uNoise, uHeight, uFine, uCoarse; uniform vec2 uCenter, uPatch;
float gRag = 0.15, gMain = 0.0;
vec2 press(vec2 p){
  vec2 d = abs(p - uCenter);
  return mix(texture2D(uCoarse, ${MAP_UV}).rg * 0.8, texture2D(uFine, p / ${SPAN.toFixed(1)}).rg, 1.0 - smoothstep(17.0, 19.5, max(d.x, d.y)));
}
float cover(vec3 k){${LOOK.bare ? '\n  return 0.0;' : ''}
  float road = smoothstep(0.02, 0.42, k.r);
  return mix(mix(0.17, 0.06, smoothstep(0.1, 0.8, k.g)), mix(0.035, 0.008, smoothstep(0.4, 0.5, k.b)), road);
}
vec2 ragged(vec2 p){ return (texture2D(uNoise, p / 23.0).rg - 0.5) * ${(1.9 / (2 * HALF)).toFixed(6)} * gRag; }
float surface(vec2 p){
  vec2 t = press(p);
  float s = cover(texture2D(uMask, ${MAP_UV} + ragged(p)).rgb);
  return s * (1.0 - t.r * 0.86) + t.g * min(s, 0.1) * 0.4 + (texture2D(uNoise, p / 9.0).r - 0.5) * s * 0.35 * (1.0 - t.r);
}
float ground(vec2 p){ return texture2D(uHeight, (${MAP_UV}) * ${(HALF / (HALF + 1)).toFixed(6)} + ${(0.5 / (HALF + 1)).toFixed(6)}).r; }`

export class Snow {
  uniforms = { uFine: { value: null as THREE.Texture | null }, uCoarse: { value: null as THREE.Texture | null }, uCenter: { value: new THREE.Vector2() }, uPatch: { value: new THREE.Vector2(1e5, 1e5) } }
  patch: THREE.Mesh
  private fine = new THREE.WebGLRenderTarget(2048, 2048, { format: THREE.RGFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping })
  private coarse = new THREE.WebGLRenderTarget(6144, 6144, { format: THREE.RGFormat, depthBuffer: false })
  private cell = [1e6, 1e6]
  private used = 0
  private position = new Float32Array(COUNT * 8)
  private shape = new Float32Array(COUNT * 16)
  private stamps = new THREE.InstancedBufferGeometry()
  private view = { value: new THREE.Vector4() }
  private stampScene = new THREE.Scene()
  private wipeScene = new THREE.Scene()
  private wipe = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uCoarse: this.uniforms.uCoarse, uCenter: this.uniforms.uCenter }, blending: THREE.NoBlending, depthTest: false,
    vertexShader: 'varying vec2 vP; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xy; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `
      uniform sampler2D uCoarse; uniform vec2 uCenter; varying vec2 vP;
      void main(){
        vec2 w = uCenter + mod(vP * ${SPAN.toFixed(1)} - uCenter + ${(SPAN / 2).toFixed(1)}, ${SPAN.toFixed(1)}) - ${(SPAN / 2).toFixed(1)};
        gl_FragColor = texture2D(uCoarse, ${MAP_UV.replace('p -', 'w -')}) * 0.8;
      }`,
  }))
  private camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1)
  private flakes: THREE.Points
  private drops: THREE.Points
  private time = { value: 0 }
  private spray = { p: new Float32Array(GRAINS * 3).fill(-999), v: new Float32Array(GRAINS * 3), life: new Float32Array(GRAINS * 2), next: 0, points: new THREE.Points() }

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.uniforms.uFine.value = this.fine.texture
    this.uniforms.uCoarse.value = this.coarse.texture
    this.stamps.setAttribute('position', new THREE.BufferAttribute(this.position, 2).setUsage(THREE.DynamicDrawUsage))
    this.stamps.setAttribute('shape', new THREE.BufferAttribute(this.shape, 4).setUsage(THREE.DynamicDrawUsage))
    this.stamps.setAttribute('shift', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1]), 2))
    this.stamps.setIndex(Array.from({ length: COUNT }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat())
    this.stamps.boundingSphere = new THREE.Sphere()
    const mesh = new THREE.Mesh(this.stamps, new THREE.ShaderMaterial({
      uniforms: { view: this.view, uCenter: this.uniforms.uCenter }, depthTest: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `
        attribute vec4 shape; attribute vec2 shift; uniform vec4 view; varying vec4 vS; varying vec2 vW;
        void main(){
          vS = shape;
          vW = position.xy;
          vec2 p = (position.xy - view.xy) / view.z;
          gl_Position = vec4((p + shift) * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: `
        uniform vec4 view; uniform vec2 uCenter; varying vec4 vS; varying vec2 vW;
        float blob(vec2 p, vec2 c, vec2 r){ return length((p - c) / r); }
        void main(){
          vec2 away = abs(vW - uCenter);
          if (view.w < 0.5 && max(away.x, away.y) > 24.0) discard;
          vec2 q = vS.xy;
          float d, tread;
          if (vS.z < 0.5) {
            d = min(blob(q, vec2(0.04, 0.28), vec2(0.62, 0.52)), blob(q, vec2(0.0, -0.52), vec2(0.5, 0.3)));
            d = min(d, blob(q, vec2(0.0, -0.1), vec2(0.4, 0.5)));
            tread = 0.86 + 0.14 * step(0.45, fract(q.y * 5.0 + abs(q.x)));
          } else {
            d = abs(q.x) / 0.72;
            tread = 0.92 - 0.1 * smoothstep(0.1, 0.5, abs(q.x));
          }
          float inside = 1.0 - smoothstep(0.86, 1.02, d);
          float rim = smoothstep(0.95, 1.12, d) * (1.0 - smoothstep(1.12, 1.4, d));
          gl_FragColor = vec4(inside * tread * vS.w, rim * vS.w, 0.0, 1.0);
        }`,
    }))
    mesh.frustumCulled = false
    this.stampScene.add(mesh)
    this.wipeScene.add(this.wipe)

    const flakeCount = 22000
    const flakes = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: flakeCount * 3 }, Math.random), 3))
    this.flakes = new THREE.Points(flakes, new THREE.ShaderMaterial({
      uniforms: { uHour: { value: hour }, uTone: air.uTone, uFall: weather.uFall, time: this.time, uLampMap: lampMaps.uLampMap, uLampTone: lampMaps.uLampTone }, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float time, uFall; uniform vec2 uHour; uniform vec3 uTone; varying float vA; varying vec3 vLight; uniform sampler2D uLampMap, uLampTone;
        ${LAMP_GLSL}
        void main(){
          vec3 box = vec3(36.0, 20.0, 36.0);
          float dice = fract(position.x * 173.0 + position.z * 91.0);
          float storm = smoothstep(0.1, 0.9, uFall);
          vec3 fall = vec3(0.35, -1.1 - fract(position.x * 91.0) * 0.7, 0.2) * time + vec3(sin(time * 0.9 + position.y * 40.0), 0.0, cos(time * 0.7 + position.x * 40.0)) * 0.35;
          vec3 w = cameraPosition + mod(position * box + fall - cameraPosition, box) - box * 0.5;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.3 + pow(fract(position.y * 57.0), 2.0) * 0.8) * projectionMatrix[1][1] * 26.0 / -mv.z * mix(0.7, 1.7, storm), 1.2, 11.0);
          if (dice > uFall) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          vec4 lamp = texture2D(uLampMap, lampPlace(w.xz));
          float above = max(w.y - lamp.a / max(lamp.r, 0.001) - 0.3, 0.0);
          vLight = vec3(0.075, 0.085, 0.13) + texture2D(uLampTone, lampPlace(w.xz)).rgb * min(lamp.r, 1.5) * 1.1 * exp(-above * 0.9);
          vA = smoothstep(18.0, 8.0, -mv.z) * smoothstep(0.4, 1.4, -mv.z) * mix(pow(abs(sin(time * 2.0 + dice * 900.0)), 6.0), 1.0, max(storm, uHour.x));
          vLight = mix(uTone * 1.5 + mix(0.5, 0.35, storm), vLight, uHour.x);
        }`,
      fragmentShader: 'varying float vA; varying vec3 vLight; void main(){ vec2 g = gl_PointCoord - 0.5; float d = length(vec2(g.x * 1.9 + g.y * 0.45, g.y)); gl_FragColor = vec4(vLight, smoothstep(0.5, 0.1, d) * min(0.75 * vA, 1.0)); }',
    }))
    this.flakes.frustumCulled = false
    const eaves: number[] = []
    for (const { pts, levels } of map.buildings) for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const spin = Math.sign(pts.reduce((sum, p, k) => sum + p[0] * pts[(k + 1) % pts.length][1] - pts[(k + 1) % pts.length][0] * p[1], 0))
      for (let s = 0.5; s < len; s += 0.45) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * s + (b[1] - a[1]) * spin * 0.55) / len, a[1] + ((b[1] - a[1]) * s - (b[0] - a[0]) * spin * 0.55) / len]
        eaves.push(x, height(x, z), z, Math.min(5, levels) * 3 + 0.8)
      }
    }
    this.drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Float32Array(eaves), 4), 3, 0)), new THREE.ShaderMaterial({
      uniforms: { uTone: air.uTone, uDrip: weather.uDrip, time: this.time }, transparent: true, depthWrite: false,
      vertexShader: `
        uniform float time, uDrip; attribute float top; varying float vA;
        void main(){
          float seed = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5);
          float t = fract(time / (1.9 + seed * 1.2) + seed * 7.0) * (1.9 + seed * 1.2);
          float y = top - 4.9 * t * t;
          vec4 mv = viewMatrix * vec4(position.x, position.y + y, position.z, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = uDrip * step(0.0, y) * step(seed, 0.8) * smoothstep(45.0, 20.0, -mv.z);
          gl_PointSize = clamp(projectionMatrix[1][1] * 230.0 / -mv.z, 9.0, 60.0);
          if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uTone; varying float vA; void main(){ vec2 g = (gl_PointCoord - 0.5) * vec2(7.0, 1.0); gl_FragColor = vec4(mix(uTone * 0.3, uTone * 1.6 + 0.3, gl_PointCoord.y), smoothstep(0.5, 0.2, length(g)) * 0.85 * vA); }',
    }))
    this.drops.geometry.setAttribute('top', new THREE.InterleavedBufferAttribute((this.drops.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute).data, 1, 3))
    this.drops.frustumCulled = false
    const spray = this.spray.points
    spray.geometry.setAttribute('position', new THREE.BufferAttribute(this.spray.p, 3).setUsage(THREE.DynamicDrawUsage))
    spray.geometry.setAttribute('life', new THREE.BufferAttribute(this.spray.life, 2).setUsage(THREE.DynamicDrawUsage))
    spray.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uHour: { value: hour } },
      vertexShader: `attribute vec2 life; varying float vA; varying float vSeed;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float grain = step(0.72, life.y);
          gl_PointSize = mix(0.22 + life.x * (0.85 + life.y * 0.5), 0.045, grain) * projectionMatrix[1][1] * 700.0 / -mv.z;
          vA = pow(max(1.0 - life.x, 0.0), 1.6) * mix(0.075, 0.55, grain) * smoothstep(0.0, 0.08, life.x);
          vSeed = life.y;
        }`,
      fragmentShader: `uniform vec2 uHour; varying float vA; varying float vSeed;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float edge = 0.4 + 0.1 * sin(atan(p.y, p.x) * 3.0 + vSeed * 40.0) * sin(atan(p.y, p.x) * 5.0 - vSeed * 17.0);
          gl_FragColor = vec4(mix(vec3(0.82, 0.84, 0.9), vec3(0.34, 0.31, 0.28), uHour.x), smoothstep(edge, 0.0, length(p)) * vA);
        }`,
    })
    spray.frustumCulled = false
    scene.add(this.flakes, this.drops, spray)
    this.patch = new THREE.Mesh(new THREE.PlaneGeometry(2 * PATCH, 2 * PATCH, 320, 320).rotateX(-Math.PI / 2))
    this.patch.frustumCulled = false
    this.patch.receiveShadow = true
    scene.add(this.patch)
  }

  private quad(corners: number[], shapes: number[]) {
    if (this.used === COUNT) return
    this.position.set(corners, this.used * 8)
    this.shape.set(shapes, this.used * 16)
    this.used++
  }

  foot(x: number, z: number, yaw: number, left: boolean, strength = 1) {
    const [fx, fz] = [Math.sin(yaw) * 0.21, Math.cos(yaw) * 0.21]
    const [sx, sz] = [Math.cos(yaw) * 0.1, -Math.sin(yaw) * 0.1]
    const s = left ? 1 : -1
    this.quad([x - fx - sx, z - fz - sz, x - fx + sx, z - fz + sz, x + fx + sx, z + fz + sz, x + fx - sx, z + fz - sz], [-s * 1.3, -1.3, 0, strength, s * 1.3, -1.3, 0, strength, s * 1.3, 1.3, 0, strength, -s * 1.3, 1.3, 0, strength])
  }

  wheel(ax: number, az: number, bx: number, bz: number, along: number, strength = 1, half = 0.19) {
    const len = Math.hypot(bx - ax, bz - az)
    const [dx, dz] = [(bx - ax) / len, (bz - az) / len]
    const [sx, sz] = [dz * half, -dx * half]
    const [px, pz] = [dx * 0.03, dz * 0.03]
    this.quad([ax - px - sx, az - pz - sz, ax - px + sx, az - pz + sz, bx + px + sx, bz + pz + sz, bx + px - sx, bz + pz - sz], [-1.4, along, 1, strength, 1.4, along, 1, strength, 1.4, along + len, 1, strength, -1.4, along + len, 1, strength])
  }

  puff(x: number, y: number, z: number, vx: number, vz: number, amount: number) {
    const s = this.spray
    for (let i = 0; i < amount; i++) {
      const k = (s.next++ % GRAINS) * 3
      s.p.set([x + (Math.random() - 0.5) * 0.2, y, z + (Math.random() - 0.5) * 0.2], k)
      s.v.set([vx + (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 1.6, vz + (Math.random() - 0.5) * 1.2], k)
      s.life.set([0, Math.random()], (k / 3) * 2)
    }
  }

  burst(x: number, y: number, z: number, vx: number, vz: number, amount: number, lift: number) {
    const s = this.spray
    for (let i = 0; i < Math.min(26, amount); i++) {
      const k = (s.next++ % GRAINS) * 3
      s.p.set([x + (Math.random() - 0.5) * 0.7, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.7], k)
      s.v.set([vx + (Math.random() - 0.5) * (1.4 + lift), (0.4 + Math.random()) * lift, vz + (Math.random() - 0.5) * (1.4 + lift)], k)
      s.life.set([0, 0.55 + Math.random() * 0.45], (k / 3) * 2)
    }
  }

  update(focus: THREE.Vector3, dt: number, time: number, detailed: boolean) {
    this.time.value = time
    this.drops.visible = weather.uDrip.value > 0
    const s = this.spray
    for (let i = 0; i < GRAINS * 3; i += 3) {
      if (s.p[i + 1] < -900) continue
      const n = (i / 3) * 2
      const heavy = s.life[n + 1] > 0.72
      s.life[n] += dt * (heavy ? 1.6 : 0.95)
      s.v[i + 1] -= (heavy ? 6 : 1.3) * dt
      if (!heavy) for (let k = 0; k < 3; k++) s.v[i + k] *= Math.exp(-1.8 * dt)
      for (let k = 0; k < 3; k++) s.p[i + k] += s.v[i + k] * dt
      if (s.life[n] > 1 || (heavy && s.v[i + 1] < -0.5 && s.p[i + 1] < height(s.p[i], s.p[i + 2]) + 0.05)) s.p[i + 1] = -999
    }
    s.points.geometry.getAttribute('position').needsUpdate = s.points.geometry.getAttribute('life').needsUpdate = true

    const renderer = this.renderer
    const target = renderer.getRenderTarget()
    const clear = renderer.autoClear
    renderer.autoClear = false
    const cell = [Math.round(focus.x / CELL), Math.round(focus.z / CELL)]
    const size = SPAN / CELL
    this.uniforms.uCenter.value.set(cell[0] * CELL, cell[1] * CELL)
    renderer.setRenderTarget(this.fine)
    for (const axis of [0, 1]) {
      const from = this.cell[axis]
      const moved = Math.min(size, Math.abs(cell[axis] - from))
      for (let i = 0; i < moved; i++) {
        const line = cell[axis] > from ? cell[axis] + size / 2 - 1 - i : cell[axis] - size / 2 + i
        const at = ((((line % size) + size) % size) + 0.5) / size
        this.wipe.position.set(axis ? 0.5 : at, axis ? at : 0.5, 0)
        this.wipe.scale.set(axis ? 1 : 1 / size, axis ? 1 / size : 1, 1)
        renderer.render(this.wipeScene, this.camera)
      }
    }
    this.cell = cell
    if (this.used) {
      this.stamps.setDrawRange(0, this.used * 6)
      this.stamps.getAttribute('position').needsUpdate = this.stamps.getAttribute('shape').needsUpdate = true
      this.view.value.set(Math.floor(focus.x / SPAN) * SPAN, Math.floor(focus.z / SPAN) * SPAN, SPAN, 0)
      this.stamps.instanceCount = 9
      renderer.render(this.stampScene, this.camera)
      this.view.value.set(MID[0] - HALF, MID[1] - HALF, 2 * HALF, 1)
      this.stamps.instanceCount = 1
      renderer.setRenderTarget(this.coarse)
      renderer.render(this.stampScene, this.camera)
      this.used = 0
    }
    renderer.setRenderTarget(target)
    renderer.autoClear = clear
    const grid = (2 * PATCH) / 320
    this.patch.visible = detailed && within(focus.x, focus.z, PATCH)
    if (this.patch.visible) this.uniforms.uPatch.value.set(Math.round(focus.x / grid) * grid, Math.round(focus.z / grid) * grid)
    else this.uniforms.uPatch.value.set(1e5, 1e5)
  }
}
