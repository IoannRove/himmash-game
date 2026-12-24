import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const [, , url, scenario, seconds = '40', cap = '3000'] = process.argv
const dir = mkdtempSync(tmpdir() + '/game-test-')
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-port=9377', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--use-angle=metal', '--enable-gpu', '--window-size=1496,760', '--mute-audio', '--hide-scrollbars', ...(process.env.FREE ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), 'about:blank',
], { stdio: 'ignore', detached: true })
let peak = 0
let done = false
const kill = (why) => {
  if (done) return
  done = true
  try { process.kill(-chrome.pid, 'SIGKILL') } catch {}
  console.log(`END ${why}; peak ${peak} MB`)
  setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }) } catch {} process.exit(0) }, 500)
}
const started = Date.now()
const units = { B: 1 / 2 ** 20, K: 1 / 1024, M: 1, G: 1024 }
let line = ''
const guard = () => {
  if (done) return
  try {
    const pids = execSync(`pgrep -g ${chrome.pid}`).toString().trim().split('\n')
    const out = execSync(`top -l 1 -stats pid,mem ${pids.map((p) => `-pid ${p}`).join(' ')}`).toString()
    const sizes = [...out.matchAll(/^\s*(\d+)\s+(\d+)([BKMG])/gm)].map((m) => Math.round(m[2] * units[m[3]]))
    const sum = sizes.reduce((a, b) => a + b, 0)
    peak = Math.max(peak, sum)
    line += `${((Date.now() - started) / 1000).toFixed(0)}s:${sum} `
    globalThis.sizes = sizes
    if (sum > +cap) { console.log(line); return kill(`MEMORY LIMIT ${sum} MB, sizes ${sizes}`) }
  } catch (e) { return kill('guard failed ' + e.message.slice(0, 200)) }
  if (Date.now() - started > +seconds * 1000) { console.log(line); return kill('TIME LIMIT') }
  setTimeout(guard, 250)
}
setTimeout(guard, 400)
process.on('SIGTERM', () => kill('stopped'))
process.on('SIGINT', () => kill('stopped'))
process.on('uncaughtException', (e) => { console.log(e); kill('error') })

let target
for (let i = 0; i < 40 && !target; i++) {
  await new Promise((r) => setTimeout(r, 250))
  try { target = (await (await fetch('http://127.0.0.1:9377/json')).json()).find((t) => t.type === 'page') } catch {}
}
const socket = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => { socket.onopen = r })
let id = 0
const waits = new Map()
socket.onmessage = ({ data }) => {
  const m = JSON.parse(data)
  if (m.id) return waits.get(m.id)?.(m.result ?? m.error)
  if (m.method === 'Runtime.exceptionThrown') console.log('EXCEPTION', JSON.stringify(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 600))
  if (m.method === 'Runtime.consoleAPICalled' && !JSON.stringify(m.params.args).includes('MotionExtraction') && ['error', 'warning'].includes(m.params.type)) console.log('CONSOLE', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 900))
}
const send = (method, params = {}) => new Promise((r) => { waits.set(++id, r); socket.send(JSON.stringify({ id, method, params })) })
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true })
  return r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception?.description ?? '').slice(0, 400) : r.result?.value
}
const shot = async (path) => {
  await run('document.querySelector("vite-error-overlay")?.remove()')
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 })
  writeFileSync(path, Buffer.from(r.data, 'base64'))
}
await send('Runtime.enable')
await send('Page.enable')
if (process.env.INJECT) await send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(process.env.INJECT, 'utf8') })
await send('Page.navigate', { url })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
await new Function('run', 'shot', 'wait', 'log', 'send', `return (async()=>{${readFileSync(scenario, 'utf8')}})()`)(run, shot, wait, console.log, send)
console.log(line)
kill('scenario finished')
