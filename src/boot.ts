const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const files: [string, number, number][] = JSON.parse($('#files').textContent!)
const first = files.filter(([name]) => /\.(js|glb)$|^land/.test(name))
const total = files.reduce((sum, [, , size]) => sum + size, 0)
const STAGES = 14
const name = $<HTMLInputElement>('#name')
name.value = localStorage.getItem('himmash-name') ?? ''

let loaded = 0
let built = 0
let label = 'Скачиваю район'
const draw = () => {
  if (document.body.classList.contains('failed')) return
  const part = Math.min(1, loaded / total)
  const all = Math.floor((part * 0.6 + Math.min(1, built / STAGES) * 0.4) * 100)
  $('#bar i').style.transform = `scaleX(${all / 100})`
  $('#bar').setAttribute('aria-valuenow', String(all))
  $('#stage').textContent = `${label}, ${all}%`
  $('#bytes').textContent = part < 1 ? `Скачано ${(loaded / 1e6).toFixed(1).replace('.', ',')} из ${(total / 1e6).toFixed(1).replace('.', ',')} МБ` : 'Всё скачано, осталось собрать'
}

export const stage = (text: string) => {
  built++
  label = text
  draw()
  return new Promise((done) => setTimeout(done, 20))
}

const pull = async ([path, size, weight]: [string, number, number]) => {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`)
  const reader = response.body!.getReader()
  let seen = 0
  for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
    const step = Math.min(piece.value.length, size - seen)
    seen += step
    loaded += step / size * weight
    draw()
  }
  loaded += (size - seen) / size * weight
  draw()
}

const open = async () => {
  await Promise.all(first.map(pull))
  const rest = Promise.allSettled(files.filter((f) => !first.includes(f)).map(pull))
  await import('./main')
  await rest
}

draw()
open().then(() => {
  document.body.classList.add('ready')
  for (const button of document.querySelectorAll<HTMLButtonElement>('#start button')) button.disabled = false
  $('form button').textContent = sessionStorage.getItem('himmash-walk') ? 'Выйти на улицу' : 'Выйти во двор'
}, (error) => {
  console.error(error)
  document.body.classList.add('failed')
  $('#stage').textContent = 'Не получилось загрузить игру'
  $('#bytes').textContent = navigator.onLine ? 'Попробуй ещё раз. Если не поможет, открой в свежем Chrome на компьютере.' : 'Нет интернета. Проверь связь и попробуй ещё раз.'
  const button = $<HTMLButtonElement>('form button')
  button.disabled = false
  button.type = 'button'
  button.textContent = 'Загрузить ещё раз'
  button.addEventListener('click', () => location.reload())
})
