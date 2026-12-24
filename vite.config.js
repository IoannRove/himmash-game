import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const LATER = /^(rooms\/.*\.bin|sound\/|start\.webp|people\/Male_Adult_10_body\.webp|things\/exterior|tex\/(asphalt_snow|brown_mud|long_white|worn_asphalt))/
const weigh = (name, data) => [name, data.length, /\.(webp|jpg|png)$/.test(name) ? data.length : gzipSync(data).length]

export default {
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 8000 },
  plugins: [{
    name: 'first-load',
    transformIndexHtml: {
      order: 'post',
      handler: (html, { bundle }) => {
        const code = Object.values(bundle ?? {}).filter((f) => f.type === 'chunk' && f.name === 'main').map((f) => weigh(f.fileName, Buffer.from(f.code)))
        const files = readdirSync('public', { recursive: true, withFileTypes: true })
          .filter((f) => f.isFile() && !f.name.startsWith('.'))
          .map((f) => `${f.parentPath}/${f.name}`.slice('public/'.length))
          .filter((name) => !LATER.test(name))
          .map((name) => weigh(name, readFileSync(`public/${name}`)))
        return html.replace('"FILES"', JSON.stringify([...code, ...files]))
      },
    },
  }],
}
