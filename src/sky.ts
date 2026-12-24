import * as THREE from 'three'
import { LOOK, rgb } from './looks'

export const SUN = new THREE.Vector3(...LOOK.sun).normalize()

export function createSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: SUN }, disc: { value: 0 }, time: { value: 0 }, look: { value: [...LOOK.horizon, ...LOOK.mid, LOOK.top, ...LOOK.cloud].map((c) => new THREE.Vector3(...c)) }, clouds: { value: new THREE.Vector2(...LOOK.clouds) }, glow: { value: LOOK.glow } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      uniform vec3 sun; uniform float disc; uniform float time; uniform vec3 look[8]; uniform vec2 clouds; uniform float glow; varying vec3 vDir;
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
        if (d.y < 0.0) c = mix(horizon, vec3(0.16,0.14,0.16), 1.0 - smoothstep(-0.12, 0.0, d.y));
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
  scene.environment = pmrem.fromScene(envScene, 0.02, 0.1, 10).texture
  scene.environmentIntensity = LOOK.env
  pmrem.dispose()
  material.uniforms.disc.value = LOOK.disc
  scene.add(dome)
  scene.fog = new THREE.FogExp2(rgb(LOOK.fog), LOOK.haze)

  const light = new THREE.DirectionalLight(rgb(LOOK.light), LOOK.power)
  light.castShadow = LOOK.power > 1
  light.shadow.mapSize.set(4096, 4096)
  light.shadow.camera.left = light.shadow.camera.bottom = -95
  light.shadow.camera.right = light.shadow.camera.top = 95
  light.shadow.camera.near = 10
  light.shadow.camera.far = 620
  light.shadow.bias = -0.0004
  light.shadow.normalBias = 0.06
  scene.add(light, light.target)
  const bounce = new THREE.HemisphereLight(rgb(LOOK.hemi[0]), rgb(LOOK.hemi[1]), LOOK.hemi[2])
  scene.add(bounce)

  return (focus: THREE.Vector3, time: number) => {
    const step = 190 / light.shadow.mapSize.x * 8
    light.target.position.set(Math.round(focus.x / step) * step, focus.y, Math.round(focus.z / step) * step)
    light.position.copy(light.target.position).addScaledVector(SUN, 300)
    material.uniforms.time.value = time
  }
}
