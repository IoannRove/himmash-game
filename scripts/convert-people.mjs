import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync } from 'node:fs'
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { mergeGroups, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

globalThis.window = globalThis
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buffer) => {
      this.result = buffer
      this.onloadend()
    })
  }
}

const source = process.argv[2]
const target = 'public/people'
mkdirSync(target, { recursive: true })
const loader = new FBXLoader()
const parse = (path) => loader.parse(new Uint8Array(readFileSync(path)).buffer, '')
const save = async (name, scene, animations = []) => {
  const data = await new GLTFExporter().parseAsync(scene, { binary: true, animations })
  writeFileSync(`${target}/${name}.glb`, new Uint8Array(data))
  console.log(name, Math.round(data.byteLength / 1024), 'KB')
}

for (const name of readdirSync(`${source}/people`).filter((n) => n.includes('_Adult_'))) {
  const folder = `${source}/people/${name}`
  const model = parse(`${folder}/${name}.fbx`)
  model.traverse((o) => {
    if (!o.isMesh) return
    for (const extra of Object.keys(o.geometry.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(extra)) o.geometry.deleteAttribute(extra)
    o.geometry = mergeGroups(mergeVertices(o.geometry, 0.0005))
    o.material = o.material.map((m) => Object.assign(new THREE.MeshStandardMaterial(), { name: m.name.split('_').pop() }))
  })
  model.children.filter((o) => o.isLight).forEach((o) => model.remove(o))
  const box = new THREE.Box3().setFromObject(model)
  console.log(name, 'height', (box.max.y - box.min.y).toFixed(1))
  await save(name, model)
  for (const file of readdirSync(folder)) {
    const part = file.match(/_(body|head|opacity)_color\.(jpg|png)$/)
    if (part) copyFileSync(`${folder}/${file}`, `${target}/${name}_${part[1]}.${part[2]}`)
  }
}

const clips = ['m_walk_neutral', 'm_run_neutral', 'f_walk_neutral', 'm_idle'].map((name) => {
  const model = parse(`${source}/anim/${name}.fbx`)
  const clip = model.animations[0]
  clip.name = name
  model.children.filter((o) => o.isLight).forEach((o) => model.remove(o))
  clip.tracks = clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position')
  for (const t of clip.tracks) if (t.name === 'Bip01.position') {
    console.log(name, clip.duration.toFixed(2), Array.from(t.values.slice(0, 3)), Array.from(t.values.slice(-3)))
    for (let i = 0; i < t.values.length; i += 3) {
      t.values[i] = 0
      t.values[i + 2] = 0
    }
  }
  return { model, clip }
})
await save('moves', clips[0].model, clips.map((c) => c.clip))
