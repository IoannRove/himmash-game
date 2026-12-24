import type { createDaytime, Mode } from './daytime'
import type { Sound } from './sound'
import { LIVE } from './looks'
import type { Forecast } from './weather'

export function createSettings(daytime: ReturnType<typeof createDaytime>, keys: Set<string>, sound: () => Sound | null, sharper: () => number, quality: number) {
  const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
  const panel = $<HTMLDialogElement>('#settings')
  const times = [...panel.querySelectorAll<HTMLButtonElement>('#times button')]
  const skies = [...panel.querySelectorAll<HTMLButtonElement>('#skies button')]
  const clock = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Yekaterinburg', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
  let muted = localStorage.getItem('himmash-muted') === '1'
  const show = () => {
    $('#local').textContent = clock.format(Date.now())
    for (const button of times) button.setAttribute('aria-pressed', String(LIVE && button.value === daytime.mode))
    for (const button of skies) button.setAttribute('aria-pressed', String(LIVE && button.value === daytime.forecast))
    $('#sound').textContent = `Звук: ${muted ? 'выключен' : 'включён'} · N`
    $('#graphics').textContent = `Графика: ${quality ? 'высокая' : 'быстрая'} · G`
  }
  const api = {
    get muted() { return muted },
    open() {
      if (panel.open) return
      keys.clear()
      document.exitPointerLock()
      show()
      panel.showModal()
    },
    sound() {
      muted = !muted
      localStorage.setItem('himmash-muted', muted ? '1' : '0')
      const playing = sound()
      if (playing) playing.muted = muted
      show()
    },
    quality() {
      quality = sharper()
      show()
    },
  }
  for (const button of times) {
    button.disabled = !LIVE
    button.addEventListener('click', () => {
      daytime.choose(button.value as Mode)
      show()
    })
  }
  for (const button of skies) {
    button.disabled = !LIVE
    button.addEventListener('click', () => {
      daytime.turn(button.value as Forecast)
      show()
    })
  }
  for (const button of document.querySelectorAll('#gear, #setup')) button.addEventListener('click', () => api.open())
  $('#sound').addEventListener('click', () => api.sound())
  $('#graphics').addEventListener('click', () => api.quality())
  $('#close').addEventListener('click', () => panel.close())
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.code === 'KeyO') panel.close()
    if (e.code === 'KeyN' && !e.repeat) api.sound()
    if (e.code === 'KeyG' && !e.repeat) api.quality()
  })
  panel.addEventListener('close', () => {
    keys.clear()
    ;(document.activeElement as HTMLElement | null)?.blur()
  })
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyO' && !e.repeat && (e.target as HTMLElement).tagName !== 'INPUT') api.open()
  })
  setInterval(() => panel.open && show(), 1000)
  return api
}
