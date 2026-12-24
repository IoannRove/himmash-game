import type * as THREE from 'three'

export type Action = { at: THREE.Vector3; label: string; reach: number; run: () => void; ready?: () => boolean; aboard?: boolean }
export const actions: Action[] = []
export type Room = { name: string; door: [number, number]; face: number; entry: THREE.Vector3; yaw: number; step?: number }

let timer = 0
export function say(text: string, seconds = 5) {
  const line = document.querySelector<HTMLElement>('#say')!
  line.textContent = text
  line.classList.add('on')
  clearTimeout(timer)
  timer = window.setTimeout(() => line.classList.remove('on'), seconds * 1000)
}
