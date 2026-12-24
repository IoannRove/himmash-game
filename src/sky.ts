import * as THREE from 'three'
import { LIVE, LOOK, rgb, type Look } from './looks'

export function createSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const toward = new THREE.Vector3(...LOOK.sun).normalize()
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: toward.clone() }, under: { value: new THREE.Vector3(0.16, 0.14, 0.16) }, disc: { value: 0 }, time: { value: 0 }, look: { value: [...LOOK.horizon, ...LOOK.mid, LOOK.top, ...LOOK.cloud].map((c) => new THREE.Vector3(...c)) }, clouds: { value: new THREE.Vector2(...LOOK.clouds) }, glow: { value: LOOK.glow } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 sun; uniform float disc; uniform float time; uniform vec3 look[8]; uniform vec2 clouds; uniform float glow; uniform vec3 under; varying vec3 vDir;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<6;i++){ s += a*noise(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        float toward = clamp(0.5 + 0.5 * dot(d.xz, normalize(sun.xz)) / max(length(d.xz), 1e-4), 0.0, 1.0);
        vec3 horizon = mix(look[0], look[1], pow(toward, 2.2));
        vec3 mid = mix(look[2], look[3], pow(toward, 1.6));
        vec3 top = look[4];
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        c = mix(c, top, smoothstep(0.12, 0.75, h));
        vec2 q = d.xz / (h + 0.13);
        float n = fbm(q * vec2(0.75, 1.5) + time * 0.004);
        float cover = smoothstep(clouds.x, clouds.y, n) * smoothstep(0.015, 0.16, h);
        float edge = fbm(q * vec2(0.75, 1.5) + normalize(sun.xz) * 0.22 + time * 0.004);
        float lit = clamp((n - edge) * 3.0 + 0.55, 0.0, 1.0);
        vec3 cloud = mix(look[5], mix(look[6], look[7], pow(toward,2.0)), lit);
        c = mix(c, cloud, cover * 0.88);
        float s = max(dot(d, sun), 0.0);
        c += glow * (vec3(1.5,0.62,0.22) * pow(s, 24.0) * 0.55 + vec3(2.0,1.0,0.4) * pow(s, 350.0));
        c += disc * vec3(26.0,15.0,7.0) * smoothstep(0.99965, 0.99985, s) * (1.0 - cover * 0.7);
        if (d.y < 0.0) c = mix(horizon, under, 1.0 - smoothstep(-0.12, 0.0, d.y));
        gl_FragColor = vec4(clamp(c, 0.0, 40.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material)
  dome.frustumCulled = false
  dome.renderOrder = -10

  const envScene = new THREE.Scene()
  envScene.add(dome)
  const pmrem = new THREE.PMREMGenerator(renderer)
  let surround = pmrem.fromScene(envScene, 0.02, 0.1, 10)
  scene.environment = surround.texture
  scene.environmentIntensity = LOOK.env
  material.uniforms.disc.value = LOOK.disc
  scene.add(dome)
  const fog = new THREE.FogExp2(rgb(LOOK.fog), LOOK.haze)
  scene.fog = fog

  const light = new THREE.DirectionalLight(rgb(LOOK.light), LOOK.power)
  light.castShadow = LIVE || LOOK.power > 1
  light.shadow.mapSize.setScalar(LIVE ? 2048 : 4096)
  const half = LIVE ? 68 : 95
  light.shadow.camera.left = light.shadow.camera.bottom = -half
  light.shadow.camera.right = light.shadow.camera.top = half
  light.shadow.camera.near = 10
  light.shadow.camera.far = 620
  light.shadow.bias = LIVE ? -0.0001 : -0.0004
  light.shadow.normalBias = LIVE ? 0.04 : 0.06
  scene.add(light, light.target)
  const bounce = new THREE.HemisphereLight(rgb(LOOK.hemi[0]), rgb(LOOK.hemi[1]), LOOK.hemi[2])
  scene.add(bounce)

  const [right, up, centre] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const beam = toward.clone()
  const texel = 2 * half / light.shadow.mapSize.x
  const cell = Math.round(8 / texel) * texel
  const drawn: number[] = []
  let waited = 0
  const update = (focus: THREE.Vector3, time: number) => {
    right.set(beam.z, 0, -beam.x).normalize()
    up.crossVectors(beam, right)
    centre.set(0, 0, 0)
    for (const axis of [right, up, beam]) centre.addScaledVector(axis, Math.round(focus.dot(axis) / cell) * cell)
    light.target.position.copy(centre)
    light.position.copy(centre).addScaledVector(beam, 300)
    material.uniforms.time.value = time
  }
  const paint = (look: Look, from: number[], under: number[], shadow: number, dt: number, settled: boolean) => {
    const uniforms = material.uniforms
    const colors = [...look.horizon, ...look.mid, look.top, ...look.cloud]
    colors.forEach((c, i) => uniforms.look.value[i].set(...c))
    uniforms.clouds.value.set(...look.clouds)
    uniforms.glow.value = look.glow
    uniforms.sun.value.set(...look.sun).normalize()
    uniforms.under.value.fromArray(under)
    beam.fromArray(from).normalize()
    fog.color.setRGB(...look.fog)
    fog.density = look.haze
    light.color.setRGB(...look.light)
    light.intensity = look.power
    light.shadow.intensity = shadow
    light.shadow.autoUpdate = shadow > 0
    if (!light.shadow.map) light.shadow.needsUpdate = true
    bounce.color.setRGB(...look.hemi[0])
    bounce.groundColor.setRGB(...look.hemi[1])
    bounce.intensity = look.hemi[2]
    scene.environmentIntensity = look.env
    const shape = [...colors.flat(), ...look.clouds, look.glow, ...uniforms.sun.value.toArray(), ...under]
    const drift = shape.reduce((most, v, i) => Math.max(most, Math.abs(v - (drawn[i] ?? 1e3)) / (0.08 + Math.abs(v))), 0)
    waited += dt
    uniforms.disc.value = look.disc
    if (drift < (settled ? 0.004 : 0.03) || waited < 0.12) return
    waited = 0
    drawn.splice(0, drawn.length, ...shape)
    uniforms.disc.value = 0
    const fresh = pmrem.fromScene(envScene.add(dome), 0.02, 0.1, 10)
    scene.add(dome)
    surround.dispose()
    surround = fresh
    scene.environment = fresh.texture
    uniforms.disc.value = look.disc
  }
  return { light, update, paint }
}
