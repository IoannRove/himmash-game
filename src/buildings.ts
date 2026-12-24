import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import RAPIER from '@dimforge/rapier3d-compat'
import map from './map.json'
import { height as ground, within } from './terrain'
import { LOOK } from './looks'
import { SHOPS, fronts } from './shops'
import { BAY, FLOOR, GLYPHS, cells } from './facade'
import { lamps } from './lamps'

type Style = 'nine' | 'silicate' | 'plaster' | 'brick' | 'tower' | 'stalin' | 'public' | 'cabin'

const STYLES: Record<Style, { floor: number; bay: number; wall: number; seam: number }> = {
  silicate: { floor: 2.8, bay: 3.1, wall: 1, seam: 0 },
  plaster: { floor: 2.9, bay: 3.1, wall: 3, seam: 0 },
  brick: { floor: 2.8, bay: 3.2, wall: 2, seam: 0 },
  tower: { floor: 2.9, bay: 3.1, wall: 1, seam: 0 },
  stalin: { floor: 3.3, bay: 3.3, wall: 3, seam: 0 },
  nine: { floor: 2.8, bay: 3.1, wall: 0, seam: 1 },
  public: { floor: 3.4, bay: 3.4, wall: 3, seam: 0 },
  cabin: { floor: 2.6, bay: 2.7, wall: 4, seam: 0 },
}

export function signTexture(text: string, background: string, ink: string, width = 1024, height = 160, font = 'Russo One') {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')!
  g.fillStyle = background
  g.fillRect(0, 0, width, height)
  const shade = g.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0, 'rgba(255,255,255,.12)')
  shade.addColorStop(1, 'rgba(0,0,0,.22)')
  g.fillStyle = shade
  g.fillRect(0, 0, width, height)
  g.strokeStyle = 'rgba(0,0,0,.45)'
  g.lineWidth = height * 0.05
  g.strokeRect(0, 0, width, height)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  let size = height * 0.66
  g.font = `${size}px "${font}", Arial, sans-serif`
  size *= Math.min(1, (width * 0.88) / g.measureText(text).width)
  g.font = `${size}px "${font}", Arial, sans-serif`
  const box = g.measureText(text)
  const y = height / 2 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2
  g.fillStyle = 'rgba(0,0,0,.42)'
  for (let i = Math.ceil(height * 0.035); i > 0; i--) g.fillText(text, width / 2 + i, y + i)
  g.fillStyle = ink
  g.fillText(text, width / 2, y)
  for (let i = 0; i < width / 9; i++) {
    const [x, long] = [Math.random() * width, Math.random() * height * 0.7]
    const drip = g.createLinearGradient(0, 0, 0, long)
    drip.addColorStop(0, `rgba(40,30,22,${Math.random() * 0.22})`)
    drip.addColorStop(1, 'rgba(40,30,22,0)')
    g.fillStyle = drip
    g.fillRect(x, 0, 1 + Math.random() * 5, long)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

type House = { cabin?: true; wall?: number; seam?: number; belt?: true; plinth?: [string, number]; crown?: string; sides?: Record<number, House>; panel?: true; style?: Style; tint?: string; rows?: string; ends?: string; balcony?: number[]; frame?: number; lift?: number; levels?: number; lower?: [number, string, number?, number?]; blank?: number; west?: string; flats?: true; yard?: number; lit?: true; front?: Record<number, string>; quoins?: true; keys?: 'fan' | 'arch'; iron?: true; columns?: Record<number, [number, number, number, boolean]>; gates?: Record<number, number[]>; stripe?: string; strips?: string; band?: string; portico?: number; portal?: number; glazed?: Record<number, number>; booth?: number; porch?: [number, string]; depot?: string }
const WHITE = [0xe9e6de, 0xe2ddd0, 0xe6e3da, 0xd9d6cf]
const WOOD = [0x8a5a34, 0x6e4a33, 0xa87a48, 0xe2ddd0]
const BRICK: House = { tint: '#dfae86', wall: 1, rows: 'wllwwbwwllwwbwwllwwb', ends: 'xwwx', balcony: [0x70757a, 0x5f6469, 0xe9e6de], crown: '#8c3226', plinth: ['#8f8d8a', 0] }
const RUST = [0x7a3a30, 0x8a4a3a, 0x5f3a34]
const PANEL: House = { style: 'nine', wall: 0, seam: 1, tint: '#a9aaa5', rows: 'wlwwllwwlw', ends: 'xxsxx', stripe: '#4b2c22', balcony: [0x9a9a94, 0x7d7f7c, 0xc4bfb2], plinth: ['#77756f', 0] }
const RED: House = { style: 'nine', wall: 2, seam: 0, tint: '#c98f62', rows: 'wlwwllwwlw', ends: 'xxxx', strips: '#c2976a', balcony: WHITE, plinth: ['#3b3a39', 2] }
const FLANK: House = { tint: '#c4664a', rows: 'xxxx' }
const AVENUE: House = { style: 'nine', wall: 0, seam: 1, tint: '#a59b8c', rows: 'wwllwwwwllw', ends: 'xwwx', balcony: [0xe4e2dc, 0xc9c6bd, 0xb7b2a6, 0xe9e6de], plinth: ['#8d8880', 0] }
const YELLOW: House = { style: 'plaster', levels: 4, tint: '#ead8a0', ends: 'xwwx', balcony: [0xe9e6de, 0x8a3f2c, 0xcfcac0, 0xe2ddd0], plinth: ['#84888d', 0] }
const SILICATE: House = { style: 'silicate', wall: 1, tint: '#dccba4', ends: 'xwwx', balcony: [0xe9e6de, 0x5a4636, 0xd8d4ca, 0xb9a98c, 0x8d8f90], plinth: ['#a5a5a3', 0] }
const PORTICO: House = { style: 'stalin', tint: '#dcc8a8', front: { 7: 'wwwwwwwwwww' }, balcony: WHITE, plinth: ['#b0a698', 0] }
const PANEL5: House = { style: 'silicate', wall: 0, seam: 1, tint: '#cfcdc6', balcony: WHITE, plinth: ['#77756f', 0] }
const PANEL9: House = { style: 'nine', wall: 0, seam: 1, tint: '#cfc8b8', rows: 'wlwwllwwlw', ends: 'xwwx', balcony: WHITE, plinth: ['#77756f', 0] }
const SLAB: House = { wall: 0, seam: 1, tint: '#d8d0be', balcony: WHITE, plinth: ['#8d8880', 0] }
const YELLOWISH: House = { ...SILICATE, tint: '#d3c09a' }
const TOWERBRICK: House = { wall: 1, tint: '#d3c09a', balcony: WHITE, plinth: ['#8d8880', 0] }
const RENDER: House = { style: 'plaster', wall: 3, tint: '#e6d9b8', balcony: WHITE, plinth: ['#8a857d', 0] }
const CREAM: House = { wall: 0, seam: 1, tint: '#d9cdb0', rows: 'sswlwlwlwss' }
const TOWERS: House = { style: 'nine', wall: 2, seam: 0, tint: '#c8684c', rows: 'wxwwxw', ends: 'xx', stripe: '#a9503a', balcony: WHITE, plinth: ['#3b3a39', 2] }
const HOUSES: Record<string, House> = {
  'Инженерная улица 1': { cabin: true, tint: '#7a4a3a', wall: 2, crown: '#3f5a50' },
  'Инженерная улица 1А': { cabin: true, tint: '#6b4438', wall: 2, crown: '#a9adb0' },
  'Инженерная улица 3': { cabin: true, tint: '#e9e6de', wall: 4, crown: '#3d2a26' },
  'Инженерная улица 3А': { cabin: true, tint: '#dcb87c', wall: 1, crown: '#6e2430' },
  'Инженерная улица 7': { ...PANEL, tint: '#aaa294', front: { 2: 'wwwwbwwwbwwwwbw', 3: 'wwwbwwwwbwwwww' }, rows: 'wwbwwwwbwwww', ends: 'wwww', balcony: WHITE, plinth: ['#b3afa6', 1] },
  'Инженерная улица 9': { ...SILICATE, tint: '#e2d8c4', front: { 1: 'wwbwwwbwwbwwwwbwwbwwwbwwbwwwbww' }, crown: '#b9ae98' },
  'Инженерная улица 11': { ...SILICATE, tint: '#e0d6c2', front: { 0: 'wwbwwbwwwbwwwbwwbww' }, plinth: ['#8b8071', 1] },
  'Инженерная улица 12': { ...SILICATE, tint: '#e4dccb' },
  'Инженерная улица 13': { style: 'brick', wall: 1, tint: '#d9b283', front: { 14: 'wbw', 1: 'lll', 16: 'xb', 12: 'x' }, rows: 'wwlwwwlwwlww', ends: 'wbw', balcony: [0xe9e6de, 0x44515c, 0x3f4a54, 0xd8d8d4], plinth: ['#7f8479', 1] },
  'Инженерная улица 14': { style: 'stalin', tint: '#e4e4d6', quoins: true, front: { 3: 'wwwwwwwwwwww' }, balcony: WHITE, plinth: ['#cfd3d2', 0] },
  'Инженерная улица 14А': { style: 'stalin', tint: '#cdd6a8', front: { 3: 'wwbwwwbww' }, balcony: WHITE, plinth: ['#9a9a90', 0] },
  'Инженерная улица 15': { style: 'stalin', tint: '#e4d7bd', front: { 0: 'wwwwwwwwwbw', 5: 'wbwwww' }, iron: true, balcony: RUST, plinth: ['#74716c', 0] },
  'Инженерная улица 17': { ...SILICATE, tint: '#d8c79c', lower: [1, '#d8c79c', 1], belt: true, front: { 1: 'wbwwbwwbwbw' }, balcony: WHITE, plinth: ['#8f8d86', 0] },
  'Инженерная улица 19': { ...SILICATE, tint: '#ddd6c8', front: { 1: 'ww', 2: 'wbwwbwwwbwwbwwwbw', 3: 'wbw' } },
  136734543: { style: 'public', wall: 3, tint: '#a9adb1', plinth: ['#8a8d92', 0] },
  'Инженерная улица 19А': { style: 'nine', tint: '#dcd5c4', rows: 'wllwwllw', front: { 1: 'x', 3: 'llllx', 4: 'xwx', 5: 'x', 6: 'llwwll' }, balcony: [0xe9e6de, 0xd8c08a, 0xb9b5ae, 0x8a6a4a] },
  'Инженерная улица 20': { style: 'stalin', tint: '#ebe6da', quoins: true, front: { 0: 'wwbwwwbwwwbww', 1: 'wbwwwbwwwbww' }, balcony: WHITE, plinth: ['#d2cec4', 0] },
  'Инженерная улица 21 к1': { style: 'plaster', panel: true, tint: '#ddd7c6', front: { 1: 'wwbwwwbwwbwwwbwwbwwwbww' }, rows: 'wwbwwwbw', ends: 'xwwx', balcony: [0xe9e6de, 0xcfc9b8, 0x8a8478], plinth: ['#8d8a84', 0] },
  'Инженерная улица 21 к2': { style: 'plaster', panel: true, tint: '#ddd8c8', rows: 'wwbwwwbw', ends: 'xwwx', balcony: WHITE, plinth: ['#8d8a84', 0] },
  'Инженерная улица 21 к3': { style: 'plaster', panel: true, tint: '#e6e0d2', rows: 'wwbwwwbw', ends: 'xwwx', balcony: WHITE, plinth: ['#8d8a84', 0] },
  'Инженерная улица 26': { ...SILICATE, tint: '#e8e2d2', front: { 2: 'wwbwwbwwwbwwbwwwbwww' }, balcony: [0xe9e6de, 0x9fb0bc, 0xd8d4ca, 0x7f8a90] },
  'Инженерная улица 27': { ...PANEL, tint: '#d8ceb6', front: { 0: 'wwlx', 1: 'xxxw', 2: 'xxxx', 3: 'wllw' }, ends: 'wlw', balcony: [0xe2ddd0, 0xd5cbb4, 0xc4a888], plinth: ['#6f7a70', 1] },
  56670412: { ...PANEL, flats: true, tint: '#d8ceb4', front: { 0: 'wwllwwlwwllw' }, rows: 'wwllwwlw', ends: 'xwwx', balcony: [0xe2ddd0, 0xd5cbb4, 0xc4a888], plinth: ['#6f7a70', 1] },
  56670468: { style: 'public', levels: 2, tint: '#ddd4ba', wall: 3, plinth: ['#8b8d8e', 0] },
  'Инженерная улица 28': { style: 'brick', wall: 2, tint: '#c65a3c', front: { 6: 'wwwwblwwlwwwblwwlwwwblwwlwwbw', 0: 'wwlwwwlwwwlwwwlw' }, gates: { 6: [0.115] }, rows: 'wwblwwwlww', ends: 'wbw', balcony: [0xe9e6de, 0xc9c0a4, 0xb8ac8c, 0xd8d4ca], plinth: ['#96938d', 1], sides: { 0: { tint: '#e4e0d4', wall: 1 }, 4: { tint: '#e4e0d4', wall: 1 } } },
  'Инженерная улица 28А': { ...SILICATE, tint: '#e2dac8', lower: [1, '#bd7f78'] },
  'Инженерная улица 30': { ...SILICATE, tint: '#e0d2b4', lower: [1, '#8f9295', 3], front: { 4: 'wbwwwbwwwbwwwwbww' }, sides: { 0: { lower: [1, '#d9b21f', 4] } }, plinth: ['#777a7e', 0] },
  'Инженерная улица 32': { ...YELLOW, tint: '#e8e2d0', front: { 5: 'wwbwwwbwwwbwwbwwwbwwwbw' } },
  'Инженерная улица 32А': YELLOW,
  'Инженерная улица 33': PORTICO,
  'Инженерная улица 34': { ...YELLOW, front: { 3: 'wwwbwwbwwwbwwbwwwbwwwbww' } },
  'Инженерная улица 35': PORTICO,
  'Инженерная улица 36': { ...SILICATE, levels: 4, tint: '#d9c9a2' },
  'Инженерная улица 37': PORTICO,
  56670411: { ...PORTICO, front: { 9: 'wbwbw', 7: 'wwbwww', 6: 'wwwwww' } },
  'Инженерная улица 38': { ...YELLOW, flats: true, front: { 4: 'wwwwbwwwbwwbw' } },
  'Инженерная улица 41А': { tint: '#e6d9b8' },
  'Инженерная улица 43': { ...AVENUE, front: { 1: 'lllwwwwlllwwwwlllwwwwlllwwwwll', 3: 'wwwwwwwwwwwwwwwwwwwwwwwwwwwwww' }, tint: '#d3cbb8', plinth: ['#b56a4e', 0] },
  56659377: { style: 'public', levels: 4, tint: '#cfd0cc', wall: 3, sides: { 5: { tint: '#c98a5c', wall: 2 } }, plinth: ['#8b8d8e', 0] },
  56659397: { style: 'public', levels: 4, tint: '#eeeeea', wall: 3, front: { 7: 'wwwwwwwwwwwwwwwwwwwww' }, plinth: ['#8b8d8e', 0] },
  56659463: { style: 'public', levels: 3, tint: '#ded4b8', wall: 3, plinth: ['#8b8d8e', 0] },
  'Инженерная улица 45': { style: 'tower', flats: true, levels: 10, wall: 1, tint: '#e6cc92', crown: '#8a4650', lower: [1, '#5c3026', 3, 2], sides: Object.fromEntries([1, 3, 5, 7, 9].map((i) => [i, { tint: '#dcdcda' }])), front: { 0: 'x', 1: 'lll', 2: 'x', 3: 'lll', 4: 'w', 5: 'll', 6: 'wxw', 7: 'l', 8: 'wxw', 9: 'l', 10: 'wwllxww' }, balcony: [0xdcdcda, 0xd0d1d0], plinth: ['#4a2a22', 0] },
  'Инженерная улица 46': { style: 'stalin', tint: '#eae1c6', front: { 4: 'wwbwwwwb', 3: 'bwwwwb' }, iron: true, balcony: RUST, plinth: ['#8c8f92', 0] },
  'Инженерная улица 48': { style: 'stalin', tint: '#dc9a76', front: { 3: 'www', 5: 'wwwwwwwww', 7: 'www' }, plinth: ['#a08b7a', 0] },
  'Инженерная улица 50': { style: 'stalin', tint: '#ead090', front: { 0: 'bwbwwbwwbw' }, balcony: WOOD, plinth: ['#8f8d88', 0] },
  'Инженерная улица 52': { style: 'stalin', tint: '#eceae2', front: { 4: 'wbwwwwwwb', 5: 'bwww' }, iron: true, balcony: RUST, plinth: ['#8f8d88', 0] },
  'Инженерная улица 54': { style: 'stalin', lift: 0, tint: '#ebcfb4', front: { 4: 'wwwwwwwwwww' }, plinth: ['#a9a296', 0] },
  'Инженерная улица 56': { style: 'stalin', lift: 0, tint: '#f0ecdf', front: { 0: 'wwwwwww' }, plinth: ['#a9a59a', 0] },
  'Инженерная улица 58': { style: 'stalin', tint: '#ebcf9e', front: { 0: 'wbwwwwwbw' }, balcony: WOOD, plinth: ['#8f8d88', 0] },
  'Инженерная улица 67': { ...AVENUE, tint: '#d9d3c5', front: { 1: 'wwlllwwwwllwwlllwwwwllwwlllwwww', 3: 'wllwwllwwllwwllwwllwwllwwllwwllw' } },
  'Инженерная улица 67А': { tint: '#d8d2c2' },
  'Инженерная улица 69': { ...PANEL, tint: '#b8b2a4', rows: 'wwbwwwwbwwww' },
  'Инженерная улица 71': { ...AVENUE, tint: '#d8ccb0', front: { 1: 'lllwwwllwwwwlllwwwllwwwwlllwww', 3: 'wwwwwwwwwwwwwwwwwwwwwwwwwwwwwww' } },
  'Инженерная улица 71А': { tint: '#d8d2c2' },
  'Инженерная улица 73': { ...PANEL, tint: '#b8b2a4', rows: 'wwbwwwwbwwww' },
  'Инженерная улица 75': { ...AVENUE, front: { 1: 'wwlllwwwwllwwlllwwwwllwwlllwwww' } },
  'Инженерная улица 75/1': { tint: '#5f7f98', wall: 4 },
  136735148: { tint: '#c4603f', wall: 2 },
  136735292: { tint: '#c4603f', wall: 2 },
  1000061: { style: 'nine', wall: 3, seam: 0, tint: '#eceef0', rows: 'wwxwwwxw', ends: 'xwwx', plinth: ['#3a3d42', 0], sides: { 0: { tint: '#7a7f88' } } },
  1000062: { style: 'nine', wall: 3, seam: 0, tint: '#eceef0', rows: 'wwxwwxww', ends: 'xwwx', plinth: ['#3a3d42', 0] },
  'улица Грибоедова 2': { style: 'silicate', wall: 3, tint: '#eceae3', balcony: [0xe9e6de, 0x9a5a42, 0xcfc4b0], plinth: ['#8f8d8a', 0] },
  'улица Грибоедова 4': { style: 'silicate', wall: 3, tint: '#efeeea', rows: 'wbwwwbww', ends: 'xwwx', balcony: [0xa05c48, 0xe9e6de, 0x8a5a48], plinth: ['#8f8d8a', 0] },
  'улица Грибоедова 6': { style: 'silicate', wall: 3, tint: '#eeece4', lower: [1, '#e3cd93', 3], rows: 'wbwwwbww', ends: 'xwwx', balcony: [0xe9e6de, 0xd8c070, 0xcfc4b0], plinth: ['#8a8680', 0] },
  'улица Грибоедова 2А': { ...RED, wall: 1, tint: '#e0b686', rows: 'llwwwll', yard: 0, sides: { 1: { ...FLANK, wall: 2 }, 3: { ...FLANK, wall: 2 } } },
  'улица Грибоедова 4А': { ...RED, wall: 1, tint: '#e0b686', rows: 'llwwwll', sides: { 0: { ...FLANK, wall: 2 }, 2: { ...FLANK, wall: 2 } } },
  'улица Грибоедова 6А': { ...RED, tint: '#c4664a', rows: 'llwwwll', sides: { 0: FLANK, 2: FLANK } },
  'улица Грибоедова 1к1': { lift: -1.8, style: 'public', tint: '#e4e2dc', wall: 0, plinth: ['#6a6d70', 0], glazed: { 1: 0 }, sides: { 2: { plinth: ['#5c9455', 0] }, 3: { plinth: ['#5c9455', 0] } } },
  428687208: { style: 'public', tint: '#1f2124', wall: 4, plinth: ['#2a2b2d', 0], gates: { 1: [0.125, 0.375] } },
  'улица Грибоедова 18': { style: 'stalin', lift: -1.2, tint: '#b9c5bb', lower: [1, '#8fa798', 3, 2], quoins: true, keys: 'fan', iron: true, balcony: RUST, front: { 1: 'webbwewbewwbbwewbw' }, plinth: ['#7c8a80', 2] },
  'улица Грибоедова 19': { style: 'stalin', lift: -0.8, tint: '#e6d7a0', lower: [1, '#8d8983', 3, 2], quoins: true, keys: 'fan', balcony: WOOD, front: { 5: 'wwbewbbwebwbbwebew' }, plinth: ['#77736f', 0] },
  'улица Грибоедова 20': { style: 'plaster', tint: '#e6b862', lower: [1, '#e3d3a4', 3], belt: true, front: { 2: 'wbbwwwbbwwwbbwwwbbwwwbbwwwbbwwwbbw' }, ends: 'xwwx', balcony: [0xe9e6de, 0xb9bec2, 0x7a5a42], lift: -1.2, plinth: ['#8a857d', 0] },
  'улица Грибоедова 21': { style: 'stalin', lift: -0.2, tint: '#ebdeae', lower: [2, '#a29b91', 3, 2], front: { 3: 'bwwbwwwwbwwwwbwbwbwwwwbwwwwwwb' }, balcony: WHITE, gates: { 3: [0.55] }, plinth: ['#8a857f', 0] },
  'улица Грибоедова 22': { style: 'stalin', lift: -1.2, tint: '#c8d2c5', lower: [1, '#5fa8a6', 3, 2], quoins: true, keys: 'fan', front: { 3: 'webwwebewbbwewbbwe' }, balcony: WHITE, plinth: ['#4d8d8b', 0] },
  'улица Грибоедова 23': { style: 'stalin', lift: -0.2, tint: '#e8dca8', lower: [1, '#a89f93', 3, 2], quoins: true, keys: 'fan', front: { 1: 'webewbbwwewbbwebew' }, balcony: WHITE, plinth: ['#8f8b88', 0] },
  'улица Грибоедова 24': { style: 'stalin', lift: -0.6, tint: '#d6ddd1', lower: [1, '#b2d4c7', 3, 2], keys: 'arch', front: { 1: 'wewbwbewbwbwewwwbwbww' }, columns: { 1: [0.762, 0.905, 4, false] }, balcony: WHITE, plinth: ['#a8aaa4', 0] },
  'улица Грибоедова 25': { style: 'stalin', lift: -0.2, tint: '#ebdfae', lower: [1, '#a39f99', 3, 2], keys: 'arch', front: { 3: 'bbbwbbwewbbwwewbbwweww' }, columns: { 3: [0.004, 0.136, 4, true] }, balcony: WHITE, plinth: ['#c9c6be', 0] },
  'улица Грибоедова 26': { style: 'stalin', lift: -0.9, tint: '#ebe1b8', lower: [1, '#a5a4a0', 3, 2], front: { 1: 'wewbwwwwwbwbwwwwbebw' }, columns: { 1: [0.35, 0.55, 5, false] }, balcony: WHITE, plinth: ['#c2c0b9', 0] },
  'улица Грибоедова 27': { style: 'stalin', tint: '#dddcca', lower: [1, '#bccdb6', 3], keys: 'arch', front: { 2: 'wwewbbwewwbbwewbbwweww' }, balcony: WHITE, plinth: ['#8f8d89', 0] },
  'улица Грибоедова 28': { style: 'stalin', lift: -2, tint: '#ebe0b2', lower: [1, '#8d8d8d', 3, 2], keys: 'arch', front: { 0: 'wbwwewbwbwewbwwew', 2: 'wbw', 5: 'wbw' }, columns: { 2: [0.04, 0.96, 4, false], 5: [0.04, 0.96, 4, false] }, balcony: WHITE, plinth: ['#6f6f6f', 0] },
  'улица Грибоедова 29': { style: 'stalin', tint: '#e8dba6', lower: [1, '#a5a19a', 3, 2], front: { 1: 'wwewbbwewbbwewwwwbbbw', 0: 'wwbbbwwbwwbwwbwwbw' }, columns: { 1: [0.81, 0.952, 4, false], 0: [0.111, 0.278, 4, false] }, balcony: WHITE, plinth: ['#a06a60', 0] },
  'улица Грибоедова 30': { style: 'stalin', lift: -0.9, flats: true, levels: 4, tint: '#e8dfb6', lower: [1, '#d9cfab', 3], front: { 2: 'wwbwwbwwbww' }, balcony: WHITE },
  'улица Грибоедова 19А': { style: 'nine', wall: 3, seam: 0, tint: '#e2ded6', stripe: '#9c4e3c', crown: '#9c4a36', rows: 'swwwssswl', ends: 'swws', front: { 2: 'sssss', 3: 'swwwwssswwwlll' }, balcony: WHITE, plinth: ['#77756f', 0] },
  'улица Грибоедова 20А': { ...PANEL, wall: 1, seam: 0, tint: '#ead596', stripe: '#b0925a', front: { 2: 'wwwwwllllwww', 3: 'ssssss' }, rows: 'wwllwwwwllww', ends: 'wwww', balcony: WHITE, plinth: ['#8d8880', 0] },
  'улица Грибоедова 24 кА': { ...PANEL, ends: 'xsxsx', stripe: '#6e3a30' },
  'улица Грибоедова 26А': { ...PANEL, ends: 'xsxsx', stripe: '#6e3a30' },
  'улица Грибоедова 32': { lift: -2, levels: 4, tint: '#eadfae', band: '#c2703f', portal: 1, plinth: ['#b0786a', 0] },
  'улица Грибоедова 32/20': { tint: '#e2d8b2' },
  'улица Грибоедова 34': { tint: '#e8e2d4', wall: 3, crown: '#d8cda6', plinth: ['#8a857d', 0] },
  'Торговая улица 2': { levels: 3, tint: '#f0ebdc', portico: 8, plinth: ['#8b8984', 2] },
  1445643238: { tint: '#a3a7ab', wall: 0, plinth: ['#4a4d52', 0] },
  'улица Грибоедова 1': { style: 'nine', wall: 2, seam: 0, tint: '#cf765c', balcony: WHITE, plinth: ['#8a8680', 0] },
  'улица Грибоедова 8': { style: 'plaster', tint: '#ebe8df', balcony: WHITE, plinth: ['#8a8680', 0] },
  'улица Грибоедова 11': { style: 'nine', wall: 2, seam: 0, tint: '#c4664a', balcony: WHITE, plinth: ['#8a8680', 0], sides: { 19: { tint: '#e6dcc6', wall: 0 }, 20: { tint: '#e6dcc6', wall: 0 }, 21: { tint: '#e6dcc6', wall: 0 }, 22: { tint: '#e6dcc6', wall: 0 }, 23: { tint: '#e6dcc6', wall: 0 }, 24: { tint: '#e6dcc6', wall: 0 }, 25: { tint: '#e6dcc6', wall: 0 }, 26: { tint: '#e6dcc6', wall: 0 }, 30: { tint: '#e6dcc6', wall: 0 }, 32: { tint: '#e6dcc6', wall: 0 }, 34: { tint: '#e6dcc6', wall: 0 } } },
  'улица Грибоедова 17': { style: 'silicate', tint: '#d3b98e', lower: [1, '#a39a8f', 3], belt: true, rows: 'wwwbwwwwbwwwbwwwwbwww', ends: 'wwww', balcony: WHITE, plinth: ['#c8c6c3', 2], lift: 0.8 },
  'улица Грибоедова 7': { tint: '#e3c39c' },
  'улица Грибоедова 10': { style: 'silicate', wall: 3, tint: '#ece9e0', rows: 'wwbwwlwwbwwlwwbwwww', ends: 'xwwx', balcony: [0xe9e6de, 0x7a5a42, 0xcfc4b0], lift: 0.9, plinth: ['#8f8d8a', 0], sides: { 3: BRICK, 4: { ...BRICK, lower: [1, '#5f9e4c', 3] }, 5: { ...BRICK, lower: [1, '#5f9e4c', 3] }, 6: BRICK } },
  'улица Грибоедова 11А': { style: 'brick', tint: '#ffffff' },
  'улица Грибоедова 12': { panel: true, style: 'plaster', tint: '#e9cfa2', rows: 'wbwwwbww', ends: 'xwwx', balcony: WHITE },
  'улица Грибоедова 14': { style: 'silicate', tint: '#d6bf9a', rows: 'wwwbbwwbbwwbbwwww', lower: [2, '#ecd394', 3, 2], belt: true, ends: 'xwwx', balcony: WHITE, plinth: ['#b98f80', 0], front: { 1: 'wwwwwwwwwwwwwwwww' }, sides: { 2: { ends: 'xllx' } } },
  'улица Грибоедова 15': { style: 'plaster', tint: '#f2e4b4', rows: 'wwbwwbwwwbwwbwwbwwwbww', ends: 'wbw', balcony: [0xe9e6de, 0x9a6a3c, 0x7a4a2c, 0xc9b98a], belt: true, lower: [0, '#f2e4b4'], plinth: ['#8b827e', 0], lift: 0.5 },
  'улица Грибоедова 16': { style: 'silicate', tint: '#d8c094', lower: [1, '#eee2ce', 3], belt: true, rows: 'wwbwwbwwbwwwbwwbww', ends: 'xwwx', balcony: [0xe9e6de, 0xe2ddd0, 0x8fa3b0, 0xc9b06a], plinth: ['#bdb9b2', 2] },
  'Угловой переулок 2': { style: 'plaster', tint: '#ecd9a2', rows: 'bwwbwwwb', ends: 'xxwx', balcony: WOOD, frame: 0x7a5333 },
  'Угловой переулок 4': { style: 'silicate', tint: '#d8c8a6', rows: 'wbwwbwww', ends: 'xxxx', balcony: WHITE },
  'Профсоюзная улица 18': { style: 'plaster', tint: '#dcb48c', rows: 'wwbwwbww', ends: 'xwwx', balcony: [0x5d3626, 0x7a4a34, 0x8f8a82], lift: 0.6 },
  'Профсоюзная улица 20': { style: 'plaster', tint: '#e6cf9c', lower: [1, '#b98372'], rows: 'wwbwwbww', ends: 'xwwx', balcony: [0x5d3626, 0x7a4a34, 0x8f8a82], lift: 0.6 },
  'Профсоюзная улица 43': { tint: '#c9b8a4', wall: 3, lit: true, plinth: ['#8d8982', 0] },
  406943442: { cabin: true, tint: '#8a6a44', wall: 4, crown: '#5a3a34' },
  'Профсоюзная улица 49': { style: 'nine', tint: '#d8ccb4', rows: 'wlwwllww', ends: 'xwx', balcony: [0xb9b5ae, 0xc9c5bc, 0x8c7a68], crown: '#7a3b2e' },
  'улица Бородина 11А': { style: 'silicate', tint: '#e0cfa8', rows: 'wllwwllw', ends: 'rrrr', balcony: [0x5a6066, 0x6a6e70, 0x4c5258, 0xb7b2a6], front: { 9: 'xxxx', 10: 'll', 11: 'x', 12: 'll', 13: 'x', 14: 'll', 15: 'x', 16: 'ww', 17: 'x', 18: 'll' }, sides: { 9: { tint: '#c4664a', wall: 2 }, 16: { tint: '#b89a7c', wall: 1 } } },
  'улица Грибоедова 12Б': { style: 'silicate', tint: '#cdc9c1', rows: 'wllwwllw', blank: 0, balcony: [0xcfccc4, 0xa9a59c, 0xb98f55], front: { 1: 'wxxxxxw', 2: 'wwwlwww' }, sides: { 1: { tint: '#e4dcc4' } } },
  'Профсоюзная улица 14': { ...TOWERS, sides: { 0: CREAM, 2: CREAM, 4: CREAM, 6: CREAM } },
  'Профсоюзная улица 12': { ...TOWERS, rows: 'wxw', ends: 'x', sides: Object.fromEntries([3, 5, 7, 13, 15, 25, 27, 29, 35, 37].map((i) => [i, { ...CREAM, rows: 'wlw' }])) },
  'улица Косарева 1Б': { ...RED, tint: '#c4664a', sides: { 3: FLANK, 5: FLANK } },
  'Исетская улица 10': { ...PANEL9, crown: '#7a3b2e', balcony: [0xe9e6de, 0xb7b2a6, 0xe2ddd0, 0x6e4a3a] },
  'Исетская улица 14': { ...SLAB, tint: '#e4dcc8', front: { 1: 'xxwxx', 3: 'xxwxx' } },
  'Исетская улица 16': { ...SLAB, front: { 0: 'xxwxx', 2: 'xxwxx' } },
  'Профсоюзная улица 53': { ...SLAB, front: { 0: 'xxwxx', 2: 'xxwxx' } },
  'Профсоюзная улица 57': { ...SLAB, front: { 0: 'xxwxxx', 3: 'xxwxx' } },
  'Профсоюзная улица 61': { ...SLAB, style: 'nine', tint: '#e0d6bc', rows: 'wlwwllwwlwlw', ends: 'xxwxx' },
  'Профсоюзная улица 83': { ...SLAB, style: 'nine', tint: '#d9d6cd', stripe: '#a9654c', rows: 'wllwwllwwlw', ends: 'wllw', front: { 3: 'wswllw', 4: 'sswllwllwlw' }, balcony: [0xd8d4ca, 0xb9bec2, 0xe9e6de] },
  'улица Грибоедова 3': { wall: 3, tint: '#c9958a', lower: [1, '#c8bba8'] },
  'улица Академика Губкина 75': { ...SILICATE, tint: '#d6c29a', crown: '#5a4636' },
  'улица Академика Губкина 74': { ...PANEL5, tint: '#dcdcd6', balcony: [0x9a9a94, 0x8d8f90, 0xc4bfb2] },
  'улица Черняховского 40': { ...SLAB, style: 'nine', tint: '#dccfb4', rows: 'llwllwwllwllw', ends: 'xwwx', balcony: WHITE },
  'улица Черняховского 46': YELLOWISH,
  'улица Черняховского 31': { ...YELLOWISH, tint: '#b9aa90', crown: '#8a4a38' },
  'улица Альпинистов 24Б': { ...YELLOWISH, tint: '#d6c8a6', balcony: [0x5a4636, 0x4a3a30, 0x8d8f90] },
  'улица Альпинистов 24А': { ...SILICATE, tint: '#dcc8a4' },
  'Профсоюзная улица 51': PANEL5,
  'Профсоюзная улица 55': PANEL5,
  'Профсоюзная улица 59': PANEL5,
  'Профсоюзная улица 63': PANEL5,
  'Профсоюзная улица 77': PANEL5,
  'Профсоюзная улица 79': PANEL5,
  'Профсоюзная улица 81': PANEL5,
  'улица Бородина 3': PANEL5,
  'улица Бородина 5': { ...PANEL5, ends: 'xwwx' },
  'улица Бородина 6': PANEL5,
  'улица Бородина 6А': PANEL5,
  'улица Бородина 6Б': PANEL5,
  'улица Бородина 8': PANEL5,
  'улица Бородина 9 к1': PANEL5,
  'улица Бородина 9 к2': PANEL5,
  'улица Бородина 9 к3': { ...PANEL5, sides: { 3: { ends: 'wwww' } } },
  'улица Бородина 11': PANEL5,
  'улица Бородина 13': PANEL5,
  'улица Косарева 3': PANEL5,
  'улица Черняховского 41А': PANEL9,
  'улица Черняховского 45А': PANEL9,
  'улица Косарева 7': PANEL9,
  'Дагестанская улица 2': PANEL9,
  'Дагестанская улица 4': PANEL9,
  'Водная улица 15': PANEL9,
  'Водная улица 19': PANEL9,
  'Водная улица 21': PANEL9,
  'Водная улица 13А': PANEL9,
  'улица Многостаночников 15А': SLAB,
  'улица Бородина 4': YELLOWISH,
  'улица Бородина 4А': YELLOWISH,
  'улица Бородина 4Б': YELLOWISH,
  'улица Бородина 15Б': YELLOWISH,
  'улица Бородина 18': YELLOWISH,
  'улица Бородина 21': YELLOWISH,
  'улица Бородина 31': YELLOWISH,
  'улица Альпинистов 1Б': YELLOWISH,
  'улица Альпинистов 2А': YELLOWISH,
  'улица Альпинистов 18': { ...SILICATE, wall: 2, tint: '#b85a42', rows: 'wllwwllw', ends: 'wwww', balcony: WHITE, plinth: ['#6a4a42', 0] },
  'улица Альпинистов 20 к1': YELLOWISH,
  'Профсоюзная улица 22': YELLOWISH,
  'Профсоюзная улица 24': YELLOWISH,
  'улица Черняховского 26': YELLOWISH,
  'улица Черняховского 29': YELLOWISH,
  'улица Черняховского 48': YELLOWISH,
  'улица Черняховского 51': YELLOWISH,
  'улица Косарева 1': YELLOWISH,
  'улица Косарева 5': YELLOWISH,
  'улица Косарева 17': { ...SILICATE, tint: '#dfd8c6', sides: { 0: { tint: '#cf9c84' }, 2: { tint: '#cf9c84' } } },
  'улица Косарева 19': { ...SILICATE, tint: '#dfd8c6', sides: { 0: { tint: '#cf9c84' }, 2: { tint: '#cf9c84' } } },
  'улица Академика Губкина 81': YELLOWISH,
  'улица Академика Губкина 81А': YELLOWISH,
  'улица Академика Губкина 81Б': { ...SILICATE, tint: '#d99568', balcony: WHITE },
  'Водная улица 17': { ...YELLOWISH, wall: 2, tint: '#c4664a' },
  'улица Многостаночников 22': { ...SILICATE, wall: 2, tint: '#b85a42', rows: 'wllw', ends: 'ww', balcony: WHITE, plinth: ['#6a4a42', 0] },
  'Славянская улица 54': YELLOWISH,
  'улица Бородина 15': { ...YELLOWISH, tint: '#a89877', lower: [1, '#a8847a'] },
  'улица Бородина 11В': { ...SILICATE, style: 'nine', tint: '#e0cfa8', rows: 'wllwwllw', balcony: [0x5a6066, 0x6a6e70, 0x4c5258, 0xb7b2a6], front: { 9: 'xxxx', 10: 'll', 11: 'x', 12: 'll', 13: 'x', 14: 'ww', 15: 'x', 16: 'll', 17: 'x', 18: 'll' }, sides: { 9: { tint: '#c4664a', wall: 2 }, 14: { tint: '#b89a7c', wall: 1 } } },
  'улица Косарева 15': { ...SILICATE, style: 'nine', tint: '#d3c09a', rows: 'wllwwllw' },
  'улица Косарева 11 -52': TOWERBRICK,
  'улица Черняховского 43': { style: 'tower', wall: 3, tint: '#e8e6e0', stripe: '#c4a47a', front: { 0: 'wsssllllsssw', 2: 'wsssllllsssw' }, sides: { 1: { rows: 'wwllww' }, 3: { rows: 'wwllww' } }, balcony: [0xf0efea, 0xe4e2dc], plinth: ['#8d8880', 0] },
  'Водная улица 13': TOWERBRICK,
  'улица Зои Космодемьянской 42А': TOWERBRICK,
  'улица Бородина 24': RENDER,
  'улица Альпинистов 2': RENDER,
  'улица Альпинистов 4': RENDER,
  'улица Альпинистов 6': RENDER,
  'улица Альпинистов 8': RENDER,
  'улица Черняховского 52': RENDER,
  'Торговая улица 5': { style: 'brick', wall: 2, levels: 4, tint: '#9a6258', plinth: ['#8a857d', 0], sides: { 1: { wall: 3, tint: '#e8e4da' }, 3: { wall: 3, tint: '#e8e4da' } } },
  'Дагестанская улица 10': { tint: '#ecd088' },
  'Хибиногорский переулок 29': { ...YELLOWISH, flats: true, levels: 4, tint: '#d9c9a2', crown: '#8c3226' },
  56658681: { booth: 3, wall: 2, tint: '#a9573f', plinth: ['#8b8780', 0] },
  173173795: { booth: 1, wall: 2, tint: '#b0654a', plinth: ['#8b8780', 0] },
  1235735248: { booth: 0, wall: 2, tint: '#a35340', plinth: ['#8b8780', 0] },
  'улица Косарева 9': { porch: [6, 'ШКОЛА № 105'] },
  'улица Бородина 1': { porch: [4, 'ШКОЛА № 132'] },
  'Торговая улица 4': { gates: { 3: [0.3, 0.7] }, depot: 'ПОЖАРНАЯ ЧАСТЬ № 6' },
  'улица Альпинистов 27': { porch: [5, 'ЛИЦЕЙ № 135'], style: 'public', flats: true, tint: '#e6e2d4', rows: 'wwwwwwww', ends: 'wwww', plinth: ['#8b8d8e', 0], sides: { 6: { tint: '#c4664a', wall: 2, rows: 'xxxx', ends: 'xxxx' } } },
  56658740: { style: 'plaster', tint: '#d9a46c', plinth: ['#8a857d', 0] },
  56658759: { style: 'nine', wall: 0, seam: 1, tint: '#d2d0c8', stripe: '#a8674c', rows: 'wllwwllwwl', ends: 'wwww', front: { 0: 'xxwxx', 1: 'wllwwllwwlss', 2: 'll', 3: 'ssll' }, balcony: WHITE, plinth: ['#77756f', 0] },
  56670446: { levels: 4, tint: '#b8644a', wall: 2, crown: '#e6e0d2', plinth: ['#b8b4ac', 0] },
  'улица Академика Губкина 79 к1': { style: 'stalin', flats: true, tint: '#a9bf8e', plinth: ['#8a857d', 0] },
  56671126: { tint: '#e8e5dd', wall: 3, plinth: ['#8a857d', 0] },
  'улица Академика Губкина 79': { levels: 3, tint: '#e8e3d2', wall: 3, plinth: ['#8a857d', 0] },
  'улица Академика Губкина 76': { tint: '#c4664a', wall: 2, plinth: ['#8a5a4c', 0] },
  'улица Зои Космодемьянской 46Б': { style: 'public', flats: true, wall: 3, tint: '#bfc9cf', front: { 0: 'x', 1: 'x', 2: 'x', 3: 'xxwxx', 4: 'x' }, plinth: ['#8b8d8e', 0] },
  'улица Зои Космодемьянской 46А': { tint: '#d2c4a6' },
  'улица Зои Космодемьянской 43': { style: 'stalin', flats: true, tint: '#e6d4a6', balcony: WHITE, plinth: ['#8a857d', 0] },
  'улица Зои Космодемьянской 46': { tint: '#eae4d2' },
  'улица Зои Космодемьянской 45': { style: 'stalin', flats: true, tint: '#e8e4da', plinth: ['#8a857d', 0] },
  'улица Зои Космодемьянской 44/2': { style: 'tower', wall: 3, tint: '#e8e8e4', front: { 1: 'xllllx', 3: 'xllllx' }, balcony: [0xdcdcda, 0xbfc0c2, 0x8a8c90], plinth: ['#77756f', 0] },
  'Славянская улица 29': { tint: '#eeeade' },
  'улица Грибоедова 14А': { tint: '#f0e8d4', wall: 3, sides: { 2: { tint: '#e2bea4' } } },
  'улица Бородина 7': { ...PANEL5, tint: '#d9d3c4', ends: 'xllx' },
  1164914388: { levels: 3, tint: '#e6dcc0', wall: 3, plinth: ['#8a857d', 0] },
  'улица Многостаночников 21': { style: 'public', levels: 4, tint: '#e6bcae', wall: 3, plinth: ['#8b8d8e', 0] },
  'улица Альпинистов 1А': { tint: '#efece4', wall: 3, plinth: ['#8a857d', 0] },
}

for (const z of [-433.5, -440.4]) map.roads.push({ kind: 'driveway', name: '', width: 7, oneway: false, pts: [[1007.3, z], [1015.2, z]] })
for (const pts of [[[459.7, -288.5], [461.4, -286], [507.1, -316.9]], [[310.5, 413.5], [314.6, 422]]]) map.roads.push({ kind: 'footway', name: '', width: 2.4, oneway: false, pts })

const RAISED = [
  { id: 993374399, street: '', no: '', type: 'kiosk', levels: 1, year: 0, pts: [[521.22, -729.12], [518.91, -727.94], [515.53, -733.91], [517.74, -735.13]] },
  { id: 1000061, street: 'улица Альпинистов', no: '61', type: 'apartments', levels: 10, year: 2023, pts: [[691, -468], [679, -460], [648, -506], [660, -514]] },
  { id: 1000062, street: 'улица Альпинистов', no: '61 к1', type: 'apartments', levels: 24, year: 2023, pts: [[698.6, -467], [711.7, -446], [688, -431], [674, -452]] },
]

const CABINS = ['#7d6a4f', '#8c7a5c', '#6f7f78', '#5f6f63', '#9a8a68', '#7a5a48', '#a39a86', '#61727c', '#8f6a4a', '#b0a489', '#6b5646', '#86908a']
const MATT = new THREE.MeshStandardMaterial({ roughness: 0.9 })
const STEEL = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 })
const GLASS = new THREE.MeshStandardMaterial({ roughness: 0.12 })
const cube = () => new THREE.BoxGeometry(1, 1, 1)
const prism = (points: [number, number][], depth = 1) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false })
const KIT: Record<string, { shape: () => THREE.BufferGeometry; look: THREE.MeshStandardMaterial; size: number; reach: number; shadow: boolean }> = {
  slab: { shape: cube, look: MATT, size: 95, reach: 260, shadow: true },
  trim: { shape: cube, look: MATT, size: 95, reach: 160, shadow: false },
  door: { shape: cube, look: STEEL, size: 95, reach: 260, shadow: true },
  chimney: { shape: cube, look: MATT, size: 240, reach: 700, shadow: true },
  gable: { shape: () => prism([[-0.5, 0], [0.5, 0], [0, 1]]).translate(0, 0, -0.5), look: MATT, size: 240, reach: 700, shadow: true },
  bay: { shape: () => prism([[-0.5, 0], [0.5, 0], [0.31, -1], [-0.31, -1]]).rotateX(-Math.PI / 2).translate(0, -0.5, 0), look: MATT, size: 240, reach: 700, shadow: true },
  column: { shape: () => new THREE.CylinderGeometry(0.42, 0.5, 1, 18, 1, true).translate(0, 0.5, 0), look: MATT, size: 240, reach: 700, shadow: true },
  baluster: { shape: () => new THREE.LatheGeometry([[0.05, 0], [0.075, 0.34], [0.035, 0.66], [0.055, 0.82]].map(([x, y]) => new THREE.Vector2(x, y)), 6), look: MATT, size: 95, reach: 110, shadow: false },
  spandrel: { shape: () => {
    const shape = new THREE.Shape([[-0.5, 0], [-0.5, 1], [0.5, 1], [0.5, 0], ...Array.from({ length: 15 }, (_, k) => [Math.cos((k / 14) * Math.PI) * 0.5, Math.sin((k / 14) * Math.PI) * 0.62])].map(([x, y]) => new THREE.Vector2(x, y)))
    return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -1)
  }, look: MATT, size: 240, reach: 700, shadow: true },
  bulb: { shape: () => new THREE.SphereGeometry(0.5, 10, 8), look: new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffe0b0, emissiveIntensity: 8 }), size: 95, reach: 420, shadow: false },
  cellar: { shape: cube, look: new THREE.MeshStandardMaterial({ color: 0x20160c, emissive: 0xffb765, emissiveIntensity: 0.7 }), size: 95, reach: 300, shadow: false },
  pane: { shape: cube, look: GLASS, size: 400, reach: 700, shadow: false },
  arch: { shape: () => prism(Array.from({ length: 13 }, (_, k) => [Math.cos((k / 12) * Math.PI) * 0.62, Math.sin((k / 12) * Math.PI) * 0.64] as [number, number]).concat(Array.from({ length: 13 }, (_, k) => [-Math.cos((k / 12) * Math.PI) * 0.5, Math.sin((k / 12) * Math.PI) * 0.5] as [number, number])), 0.09), look: MATT, size: 95, reach: 160, shadow: false },
  lunette: { shape: () => new THREE.CircleGeometry(0.5, 12, 0, Math.PI), look: GLASS, size: 95, reach: 260, shadow: false },
}

export const storeys = new Map<string, { level: number; base: number }>()
export const entrances: { x: number; y: number; z: number; n: number[]; no: string }[] = []

type Block = (typeof map.buildings)[number] & { gated?: number[] }
const terraces = (b: Block): Block[] => {
  if (b.type !== 'garages' || b.pts.length !== 4) return [b]
  const side = (i: number) => Math.hypot(b.pts[(i + 1) % 4][0] - b.pts[i][0], b.pts[(i + 1) % 4][1] - b.pts[i][1])
  const long = side(0) >= side(1) ? 0 : 1
  const [p, q, r, o] = [0, 1, 2, 3].map((k) => b.pts[(k + long) % 4])
  const mix = (a: number[], z: number[], t: number) => [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t]
  const bays = Math.max(1, Math.round(side(long) / 3.4))
  const level = (a: number[], z: number[], t: number) => ground(mix(a, z, t)[0], mix(a, z, t)[1])
  const tilt = (a: number[], z: number[]) => Array.from({ length: bays }, (_, k) => Math.abs(level(a, z, (k + 1) / bays) - level(a, z, k / bays))).reduce((sum, v) => sum + v, 0)
  const count = Math.min(bays, Math.max(1, Math.ceil(Math.max(tilt(p, q), tilt(o, r)) / 0.4)))
  const cuts = Array.from({ length: count + 1 }, (_, k) => Math.round((k * bays) / count) / bays)
  return cuts.slice(1).map((to, k) => {
    const from = cuts[k]
    const middle = (from + to) / 2
    const [near, far] = [level(p, q, middle), level(o, r, middle)]
    return { ...b, pts: [mix(p, q, from), mix(p, q, to), mix(o, r, to), mix(o, r, from)], gated: Math.abs(near - far) < 0.5 ? [0, 2] : [near < far ? 0 : 2] }
  })
}

const SHEET = 4288

export function createBuildings(scene: THREE.Scene, world: RAPIER.World, skip: Set<number>) {
  const signs: { board: THREE.BufferGeometry; print: HTMLCanvasElement; x: number; y: number }[] = []
  const pen = { x: 0, row: 0 }
  const warnings: THREE.BufferGeometry[] = []
  const soup: Record<string, { p: number[]; n: number[]; t: number[]; c: number[] }> = {}
  const put = (key: string, quad: number[][], normal: number[], uv: number[][], shade: number[][]) => {
    const s = (soup[key] ??= { p: [], n: [], t: [], c: [] })
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = quad
    const front = ((by - ay) * (cz - az) - (bz - az) * (cy - ay)) * normal[0] + ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) * normal[1] + ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) * normal[2] > 0
    for (const i of front ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      s.p.push(...quad[i])
      s.n.push(...normal)
      s.t.push(...uv[i])
      s.c.push(...shade[i])
    }
  }
  const parts = Object.fromEntries(Object.keys(KIT).map((name) => [name, { m: [] as THREE.Matrix4[], c: [] as THREE.Color[] }]))
  const up = new THREE.Vector3(0, 1, 0)
  const streets = new Map<string, number[][]>()
  const lanes = map.roads.filter((r) => ['service', 'residential', 'footway'].includes(r.kind)).flatMap((r) => r.pts)

  for (const b of [...map.buildings.filter((b) => b.id !== 993374399), ...RAISED].flatMap(terraces)) {
    if (skip.has(b.id)) continue
    const seed = (b.id * 9301 + 49297) % 233280 / 233280
    const house = HOUSES[b.id] ?? HOUSES[`${b.street} ${b.no}`] ?? {}
    const shops = SHOPS[b.id] ?? SHOPS[`${b.street} ${b.no}`]
    const lengths = b.pts.map((p, i) => Math.hypot(b.pts[(i + 1) % b.pts.length][0] - p[0], b.pts[(i + 1) % b.pts.length][1] - p[1]))
    const longest = Math.max(...lengths)
    const area = Math.abs(THREE.ShapeUtils.area(b.pts.map((p) => new THREE.Vector2(p[0], p[1]))))
    const cabin = house.cabin || b.pts.length === 4 && b.levels <= 2 && area < 220 && ['house', 'residential', 'yes'].includes(b.type) && !HOUSES[b.id] && !HOUSES[`${b.street} ${b.no}`] && !shops && longest < Math.min(...lengths) * 2.6
    const shed = cabin && b.type === 'yes' && area < 45
    const flats = !cabin && (house.flats ?? (b.type === 'apartments' || b.type === 'residential'))
    const style: Style = house.style ?? (cabin ? 'cabin' : !flats ? 'public' : b.levels >= 12 ? 'tower' : b.levels >= 8 ? 'nine' : b.year && b.year < 1960 ? 'stalin' : b.levels <= 3 ? 'stalin' : 'silicate')
    const garage = b.type === 'garages'
    const s = garage ? { floor: 2.5, bay: 3.4, wall: [1, 2, 3][b.id % 3], seam: 0 } : STYLES[style]
    const count = cabin ? 1 : house.levels ?? b.levels
    const around = b.pts.flatMap((p, i) => {
      const q = b.pts[(i + 1) % b.pts.length]
      return [0, 0.25, 0.5, 0.75].map((t) => ground(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    })
    const level = Math.max(...(b.gated ? around.slice(b.gated[0] * 4, b.gated[0] * 4 + 5) : around)) - 0.1 + (house.lift ?? 0)
    const bottom = Math.min(...around) - 0.6
    const base = level + (count > 1 ? 0.7 : cabin && !shed ? 0.5 : 0.2)
    const top = base + count * s.floor + (cabin ? 0.05 : 0.35)
    storeys.set(`${b.street} ${b.no}`, { level, base })
    const tint = new THREE.Color(house.tint ?? (garage ? ['#cbbfa8', '#a5654c', '#b9b5ab'][b.id % 3] : cabin ? CABINS[Math.floor(seed * CABINS.length)] : style === 'nine' || style === 'tower' ? '#ffffff' : ['#f3efe4', '#efe3bd', '#e8dcc6', '#dfe1e2', '#ead7a4', '#d8c39a'][Math.floor(seed * 6)]))
    const cx = b.pts.reduce((a, p) => a + p[0], 0) / b.pts.length
    const cz = b.pts.reduce((a, p) => a + p[1], 0) / b.pts.length
    const near = within(cx, cz, -20)
    const tile = `${Math.floor(cx / 300)},${Math.floor(cz / 300)}`
    const stalin = style === 'stalin'
    const chalk = new THREE.Color(0xd9d4c8)
    const vertices: number[] = []
    const indices: number[] = []
    const convex = b.pts.map((p, i) => {
      const o = b.pts[(i + b.pts.length - 1) % b.pts.length]
      const q = b.pts[(i + 1) % b.pts.length]
      return (p[0] - o[0]) * (q[1] - p[1]) - (p[1] - o[1]) * (q[0] - p[0]) > 0
    })
    const front = shops && b.pts.map((p, i) => {
      const q = b.pts[(i + 1) % b.pts.length]
      const mx = (p[0] + q[0]) / 2 + ((q[1] - p[1]) / lengths[i]) * 14
      const mz = (p[1] + q[1]) / 2 - ((q[0] - p[0]) / lengths[i]) * 14
      return { i, gap: Math.min(...map.roads.filter((r) => r.name === b.street).flatMap((r) => r.pts.map((o) => Math.hypot(o[0] - mx, o[1] - mz)))) }
    }).filter((w) => lengths[w.i] > 20).sort((a, z) => a.gap - z.gap)[0]?.i
    if (!streets.has(b.street)) streets.set(b.street, map.roads.filter((r) => b.street && r.name === b.street).flatMap((r) => r.pts.slice(1).flatMap((o, k) => [0, 0.25, 0.5, 0.75].map((t) => [r.pts[k][0] + (o[0] - r.pts[k][0]) * t, r.pts[k][1] + (o[1] - r.pts[k][1]) * t]))))
    const street = streets.get(b.street)!
    const sides = b.pts.map((p, i) => {
      const q = b.pts[(i + 1) % b.pts.length]
      const n = [(q[1] - p[1]) / lengths[i], -(q[0] - p[0]) / lengths[i]]
      const [x, z] = [(p[0] + q[0]) / 2 + n[0] * 14, (p[1] + q[1]) / 2 + n[1] * 14]
      return { i, n, x, z, len: lengths[i], gap: street.reduce((least, o) => Math.min(least, Math.hypot(o[0] - x, o[1] - z)), 1e6) }
    })
    const facing = Math.min(...sides.filter((w) => w.len > 8).map((w) => w.gap))
    const courtyard = !flats || count < 2 || garage ? [] : sides.filter((w) => w.len > 17 && !house.front?.[w.i] && !(shops ?? []).some((t) => (t[6] ?? front) === w.i) && (street.length ? w.gap > facing + 8 : true))
    const reachable = courtyard.map((w) => {
      const rival = courtyard.find((o) => o.n[0] * w.n[0] + o.n[1] * w.n[1] < -0.9 && Math.hypot(o.x - w.x, o.z - w.z) < 52)
      if (!rival) return w.i
      const [own, other] = [w, rival].map((o) => lanes.reduce((least, l) => Math.min(least, Math.hypot(l[0] - o.x, l[1] - o.z)), 1e6))
      return own < other || (own === other && w.i < rival.i) ? w.i : -1
    })
    const porch = lengths.indexOf(longest) + (seed > 0.5 ? 1 : 0)
    b.pts.forEach((p, i) => {
      const q = b.pts[(i + 1) % b.pts.length]
      const len = lengths[i]
      if (len < 0.05) return
      const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
      const n = [d[1], 0, -d[0]]
      const skin = { ...house, ...house.sides?.[i] }
      const [bond, seam] = skin.panel || (style === 'tower' && skin.wall === undefined && !(b.year >= 2000)) ? [0, 1] : [skin.wall ?? (cabin ? [4, 4, 3, 2][Math.floor(seed * 977) % 4] : s.wall), skin.seam ?? s.seam]
      const paint = (skin.tint ? new THREE.Color(skin.tint) : tint).clone()
      const { h: hue, s: rich, l: pale } = paint.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace)
      const shade = (bond === 2 ? paint.setHSL(Math.max(hue, 0.035), Math.min(rich, 0.34), Math.min(pale * 0.96, 0.47), THREE.SRGBColorSpace) : paint).toArray()
      const tone = { h: 0, s: 0, l: 0 }
      const band = new THREE.Color(house.stripe ?? '#ffffff')
      band.getHSL(tone, THREE.SRGBColorSpace)
      const strip = band.setHSL(Math.max(tone.h, 0.035), Math.min(tone.s, 0.34), Math.min(tone.l, 0.5), THREE.SRGBColorSpace).toArray()
      vertices.push(p[0], bottom, p[1], q[0], bottom, q[1], q[0], top, q[1], p[0], top, p[1])
      const v = vertices.length / 3 - 4
      indices.push(v, v + 1, v + 2, v, v + 2, v + 3)
      const facade = house.front?.[i]
      const bays = facade ? facade.length : skin.rows && skin.rows.length > 13 && len > 40 ? skin.rows.length : Math.max(1, Math.round(len / s.bay))
      const outward = convex[i] && convex[(i + 1) % b.pts.length]
      const recessed = !convex[i] && !convex[(i + 1) % b.pts.length]
      const short = len < 17 && len < longest * 0.5
      const rows = facade ? [...facade].reverse().join('') : house.blank === i ? 'x' : house.west && n[0] < -0.5 ? house.west : style === 'tower' ? (bays > 8 ? 'gylyccylyg' : 'yylglyy') : style === 'nine' && !skin.rows ? (len >= 22 ? 'wwlwwrwwlww' : outward ? 'r' : recessed ? (bays > 2 ? 'lww' : 'l') : 'w') : short ? skin.ends ?? ((i + b.id) % 2 ? 'x' : 'xwwx') : skin.rows ?? ['wwbwwwbww', 'wbwwwwbw', 'wwwbbwww'][b.id % 3]
      const codes: string[] = Array.from({ length: bays }, (_, k) => (cabin ? (shed || len < 3.4 || (i === porch && k === Math.floor(bays / 2)) ? 'x' : 'w') : !flats || b.type === 'garages' ? (b.type === 'garages' || house.booth !== undefined || len < 2.6 ? 'x' : 'w') : len < 2 ? (style === 'nine' ? 'r' : 'x') : rows[Math.floor(((k + 0.5) / bays) * rows.length)]))
      if (flats && !facade && !short && style !== 'tower' && bays > rows.length * 1.6) codes.forEach((_, k) => { codes[k] = rows[k % rows.length] })
      const turn = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(n[0], n[2]))
      const bay = len / bays
      const yard = b.no === '12' && b.street === 'улица Грибоедова' && i === 1
      const trades = (shops ?? []).filter((t) => (t[6] ?? front) === i).map((t) => ({ t, bays: Array.from({ length: bays }, (_, k) => k).filter((k) => (k + 0.5) / bays > 1 - t[5] && (k + 0.5) / bays < 1 - t[4]) }))
      for (const trade of trades) if (!trade.bays.length) trade.bays.push(Math.min(bays - 1, Math.floor((1 - (trade.t[4] + trade.t[5]) / 2) * bays)))
      const back = yard || house.yard === i || (house.yard === undefined && reachable.includes(i) && !(b.no === '12' && b.street === 'улица Грибоедова'))
      const cell = (kind: string, along: number, y: number, wide: number, tall: number, color: number[], wall: number, seams: number, accent = [1, 1, 1], room = 1, own = 0.5) => cells.push({
        kind, tint: color, wall, seam: seams, accent, room, seed: own, along: -along,
        m: new THREE.Matrix4().compose(new THREE.Vector3(p[0] + d[0] * along, y, p[1] + d[1] * along), turn, new THREE.Vector3(wide / BAY, tall / FLOOR, 1)),
      })
      const place = (part: string, along: number, y: number, out: number, scale: [number, number, number], color: THREE.Color, tilt = 0) => {
        parts[part].m.push(new THREE.Matrix4().compose(
          new THREE.Vector3(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out), turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt)), new THREE.Vector3(...scale)))
        parts[part].c.push(color)
      }
      const hang = (text: string, back: string, ink: string, font: string, along: number, y: number, out: number, long: number, tall: number) => {
        const print = signTexture(text, back, ink, Math.round(Math.min(long, 14) * 150), 112, font).image as HTMLCanvasElement
        const board = new THREE.BoxGeometry(long, tall, 0.2)
        const uv = board.getAttribute('uv')
        for (let v = 0; v < 24; v++) if (v < 16 || v > 19) uv.setXY(v, 0.01, 0.05)
        board.applyQuaternion(turn).translate(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out)
        if (pen.x + print.width + 32 > SHEET) [pen.x, pen.row] = [0, pen.row + 1]
        signs.push({ board, print, x: pen.x + 16, y: pen.row * 144 + 16 })
        pen.x += print.width + 32
      }
      const bayed = (k: number, f: number, color: number[]) => {
        const [middle, y, whole] = [(k + 0.5) * bay, base + f * s.floor, bay + 0.7]
        const pale = new THREE.Color(...color).lerp(chalk, 0.4).toArray()
        for (const side of [-1, 0, 1]) {
          const chance = Math.abs(Math.sin((b.id % 9973) * 0.37 + i * 11.3 + k * 7.31 + f * 5.77 + side) * 43758.5453) % 1
          const [along, out, wide] = side ? [middle + side * (whole / 2 - 0.375), 0.31, 0.973] : [middle, 0.62, whole - 1.5]
          cells.push({
            kind: 'window', tint: pale, wall: 3, seam: 0, accent: [1, 1, 1], room: (1 + Math.floor(chance * 40)) * (chance * 7 % 1 < (LOOK.homes ? 0.52 : LOOK.windows > 0.5 ? 0.24 : 0) ? 1 : -1), seed: chance, along: -along,
            m: new THREE.Matrix4().compose(new THREE.Vector3(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out), turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(up, -side * 0.691)), new THREE.Vector3(wide / BAY, s.floor / FLOOR, 1)),
          })
        }
        place('bay', middle, y - 0.02, 0, [whole + 0.14, f === 1 ? 0.3 : 0.1, 0.72], chalk)
        if (near) place('trim', middle, y + 0.42, 0.63, [whole - 2.4, 0.5, 0.05], chalk)
        if (f === 1 && !trades.some((trade) => trade.bays.includes(k))) place('bay', middle, y - 0.3, 0, [whole - 0.5, 0.3, 0.5], chalk)
        if (f === count - 1) {
          place('bay', middle, top - 0.3, 0, [whole + 0.1, 0.5, 0.68], chalk)
          place('bay', middle, top + 0.02, 0, [whole + 1.6, 0.2, 1.5], chalk)
        }
      }
      const relief = (kind: string, k: number, f: number, stone: boolean) => {
        const hole = { kitchen: 1.3, stair: 1.25, window: 1.75, cooler: 1.75, grille: 1.75 }[kind]
        if (!hole) return
        const [along, y, w, h] = [(k + 0.5) * bay, base + f * s.floor, (hole * (stalin && kind !== 'stair' && bay > 2.6 ? 2.5 : bay)) / BAY, ((kind === 'stair' ? 1.2 : 1.5) * s.floor) / FLOOR]
        const low = y + ((kind === 'stair' ? 0.3 : 0.82) * s.floor) / FLOOR
        if (facade || !house.front) for (const side of [-1, 1]) place('trim', along + side * (w / 2 + 0.06), low + h / 2, 0.02, [0.13, h, 0.07], chalk)
        place('trim', along, low + h + 0.07, 0.03, [w + 0.26, 0.15, 0.09], chalk)
        place('trim', along, low - 0.06, 0.09, [w + 0.36, 0.09, 0.22], chalk)
        if (f === 0 && house.keys === 'arch') {
          place('arch', along, low + h, 0.02, [w, w * 0.8, 1], chalk)
          place('lunette', along, low + h, 0.03, [w, w * 0.8, 1], new THREE.Color(0x232a31))
        } else if (f === 0 && house.keys) for (const [x, wide, tall] of [[0, 0.34, 0.68], [-0.36, 0.32, 0.54], [0.36, 0.32, 0.54], [-0.72, 0.32, 0.4], [0.72, 0.32, 0.4]]) place('trim', along + x, low + h + tall / 2, 0.06, [wide, tall, 0.12], chalk)
        if (stalin && !house.tint && f === 1 && count > 2 && seed > 0.5 && !stone) place('gable', along, low + h + 0.14, 0.08, [w + 0.6, 0.42, 0.24], chalk)
        if (!stone) return
        const [wide, out] = [Math.min(2.4, bay - 0.8), 0.95]
        place('slab', along, y - 0.02, out / 2, [wide + 0.16, 0.16, out + 0.1], chalk)
        for (const side of [-1, 1]) {
          place('slab', along + side * (wide / 2 - 0.25), y - 0.32, 0.36, [0.24, 0.46, 0.72], chalk)
          place('trim', along + side * (wide / 2 - 0.25), y - 0.68, 0.18, [0.24, 0.3, 0.36], chalk)
          place('trim', along + side * (wide / 2), y + 0.46, out - 0.04, [0.2, 0.86, 0.2], chalk)
          place('trim', along + side * (wide / 2), y + 0.92, out / 2, [0.18, 0.1, out], chalk)
          for (let c = 0; c < 4; c++) place('baluster', along + side * (wide / 2), y + 0.06, 0.1 + c * 0.2, [1, 1, 1], chalk)
        }
        place('trim', along, y + 0.92, out - 0.04, [wide, 0.1, 0.2], chalk)
        for (let c = 1; c < 12; c++) place('baluster', along + (c / 12 - 0.5) * wide, y + 0.06, out - 0.04, [1, 1, 1], chalk)
      }
      const openings = (house.gates?.[i] ?? []).filter(() => flats).map((at) => Math.min(bays - 1, Math.floor((1 - at) * bays)))
      const outside = (along: number, out = 0.6) => ground(p[0] + d[0] * along + n[0] * out, p[1] + d[1] * along + n[2] * out)
      const stone = skin.plinth ? new THREE.Color(skin.plinth[0]).toArray() : garage ? shade : [0.3, 0.27, 0.25]
      const stairs = back ? codes.map((code, k) => !'xr'.includes(code) && (yard ? (k - 13) % 5 === 0 : k % 5 === 3 && k < bays - 1)) : []
      const drops = codes.map((_, k) => (stairs[k] ? Math.max(0, level - 0.45 - outside((k + 0.5) * bay, 1.6)) : 0))
      const sunk = codes.map((code, k) => (cabin || garage || code === 'x' || code === 'r' || openings.includes(k) || drops[k] ? 0 : Math.max(0, Math.floor((base - outside((k + 0.5) * bay) - 0.5) / s.floor))))
      if (sunk.some(Boolean) || drops.some(Boolean) || openings.length) sunk.forEach((deep, k) => openings.includes(k) || cell('blank', (k + 0.5) * bay, bottom, bay, base - drops[k] - deep * s.floor - bottom, stone, 3, skin.plinth?.[1] ?? 0))
      else cell('blank', len / 2, bottom, len, base - bottom, stone, garage ? bond : 3, skin.plinth?.[1] ?? 0)
      cell('blank', len / 2, base + count * s.floor, len, top - base - count * s.floor, shade, bond, 0)
      if (!cabin && !garage && near && !house.glazed) codes.forEach((code, k) => {
        const chance = Math.abs(Math.sin((b.id % 9973) * 0.31 + i * 7.7 + k * 3.31) * 43758.5453) % 1
        const along = (k + 0.5) * bay
        for (let f = 1; f <= sunk[k]; f++) cell(stairs[k] ? 'blank' : 'window', along, base - f * s.floor, bay, s.floor, stone, 3, skin.plinth?.[1] ?? 0, [1, 1, 1], (1 + Math.floor(chance * 40)) * ((chance * 9 + f * 0.37) % 1 < (LOOK.homes ? 0.5 : 0.1) ? 1 : -1), chance)
        const low = base - sunk[k] * s.floor
        if (code === 'r' || openings.includes(k) || stairs[k] || low - outside(along) < 1.35 || (k + i) % 2) return
        place('slab', along, low - 0.52, 0.01, [1.05, 0.56, 0.05], new THREE.Color(0x4a4744))
        place(LOOK.homes && chance < 0.45 ? 'cellar' : 'pane', along, low - 0.52, 0.02, [0.9, 0.42, 0.05], new THREE.Color(0x15191d))
        for (const x of [-0.3, 0, 0.3]) place('door', along + x, low - 0.52, 0.06, [0.02, 0.42, 0.02], new THREE.Color(0x2a2724))
      })
      const gable = flats && count > 1 && len > 6 && len < 21 && !trades.length && !openings.length && !stairs.some(Boolean) && !house.glazed && !house.band && !house.portico && codes.some((code) => 'xr'.includes(code)) && !codes.some((code) => 'blec'.includes(code))
      const omen = (seed * 7.13 + i * 0.377) % 1
      const bare = codes.every((code) => 'xr'.includes(code))
      const fate = Math.abs(Math.sin((b.id % 9973) * 0.53 + i * 9.7) * 43758.5453) % 1
      const mural = bare && len > 9 && count > 3 && count < 11 && fate < 0.2 ? 1 + Math.floor(fate * 10) : 0
      codes.forEach((code, k) => {
        for (let f = 0; f < count; f++) {
          if (!f && openings.includes(k)) continue
          const chance = (n: number) => Math.abs(Math.sin((b.id % 9973) * 0.71 + i * 17.3 + k * 5.31 + f * 3.77 + n * 12.9898) * 43758.5453) % 1
          const lower = skin.lower && f < skin.lower[0]
          const under = f === 1 && trades.some((trade) => trade.bays.includes(k))
          const color = code === 's' ? strip : lower ? new THREE.Color(skin.lower![1]).toArray() : shade
          if (code === 'e' && f > 0) {
            bayed(k, f, shade)
            continue
          }
          const wall = code === 'r' ? 2 : lower ? skin.lower![2] ?? bond : bond
          const j = k - 13
          const stone = stalin && code === 'b' && f > 0 && !under && !house.iron && chance(9) < 0.72
          const out = stone || (under && stalin) ? false : yard ? f > 0 && (Math.abs(j % 5) === 1 || Math.abs(j % 5) === 4 || (Math.abs(j % 5) === 2 && j % 2 === 0)) : 'blc'.includes(code) && (f > 0 || style === 'nine')
          const kind = f === 0 && trades.some((trade) => trade.bays.includes(k)) || code === 'x' || code === 'r' ? 'blank'
            : stairs[k] ? (f ? 'stair' : 'door')
            : out && house.iron ? 'bars'
            : code === 's' ? 'kitchen'
            : skin.band || (stalin && f === 0 && !back) ? 'window'
            : out ? ['sheet', 'bars', 'planksGlazed', 'sheetWash', 'sheetGlazed', 'planks', 'barsWash', 'sheetGlazed', 'planks', 'sheet', 'planksGlazed', 'sheetGlazed'][Math.floor(chance(1) * 12)]
            : f === 0 && flats && count > 1 && chance(2) < 0.75 ? 'grille'
            : flats && chance(3) < (yard ? 0.4 : 0.14) ? 'cooler' : chance(4) < 0.25 ? 'kitchen' : 'window'
          const palette = skin.balcony ?? [0x6b3d26, 0x4c5440, 0x80603a, 0x42312a, 0x8a8a7e, 0x5f7480, 0x9a8f78]
          const accent = kind === 'door' ? [0x7d9a6c, 0x6f8fa0, 0xa98a5c, 0x8a6a5a][Math.floor(chance(5) * 4)] : yard ? [0x9a5c3c, 0x6f7a5c, 0xa8804e, 0x6e5244, 0x8a5236][Math.floor(chance(5) * 5)] : palette[Math.floor(chance(5) * palette.length)]
          const night = LOOK.homes ? (flats || cabin || house.lit ? 0.52 : 0.24) : LOOK.windows > 0.5 ? 0.24 : 0
          const room = (1 + Math.floor(chance(6) * 40)) * (chance(7) < (kind === 'stair' && LOOK.homes ? 0.95 : night) ? 1 : -1)
          const joints = lower ? skin.lower![3] ?? 0 : seam
          const end: [number, number[], number] = gable ? [joints + 4, [omen, len, base], mural * 100 + count * s.floor] : [joints, [1, 1, 1], 1]
          const plain = stalin && bay > 2.6 && ['window', 'kitchen', 'cooler', 'grille'].includes(kind)
          if (plain) cell('blank', k * bay + (bay - 2.5) / 4, base + f * s.floor, (bay - 2.5) / 2, s.floor, color, wall, ...end)
          if (plain) cell('blank', (k + 1) * bay - (bay - 2.5) / 4, base + f * s.floor, (bay - 2.5) / 2, s.floor, color, wall, ...end)
          if (kind === 'blank' && gable) cell(kind, (k + 0.5) * bay, base + f * s.floor, bay, s.floor, color, wall, ...end, chance(8))
          else cell(kind, (k + 0.5) * bay, base + f * s.floor - (f ? 0 : drops[k]), plain ? 2.5 : bay, s.floor, color, wall, joints, new THREE.Color(accent).toArray(), room, cabin ? chance(8) * 0.08 : chance(8))
          if (near && (stalin || cabin) && kind !== 'door') relief(kind, k, f, stone)
          if (kind === 'door' && drops[k]) cell('blank', (k + 0.5) * bay, base + s.floor - drops[k], bay, drops[k], color, wall, joints)
          if (kind === 'door') entrances.push({ x: p[0] + d[0] * (k + 0.5) * bay, y: level + 0.1 - drops[k], z: p[1] + d[1] * (k + 0.5) * bay, n: [n[0], n[2]], no: `${b.street} ${b.no}` })
          if (kind === 'door') lamps.push({ at: new THREE.Vector3(p[0] + d[0] * (k + 0.5) * bay + n[0] * 1.1, base + 1.9 - drops[k], p[1] + d[1] * (k + 0.5) * bay + n[2] * 1.1), power: 5, reach: 11, tone: [0.92, 1, 0.78] })
        }
      })

      if (gable && near) {
        const luck = (n: number) => Math.abs(Math.sin((b.id % 9973) * 0.53 + i * 9.7 + n * 21.17) * 43758.5453) % 1
        const fix = (kind: string, along: number, y: number, out: number, scale: [number, number, number], color: number, lean = 0, tilt = 0, room = 1, accent = new THREE.Color(color).toArray()) => cells.push({
          kind, tint: [1, 1, 1], wall: 5, seam: 0, accent, room, seed: omen, along: -along,
          m: new THREE.Matrix4().compose(new THREE.Vector3(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out), turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, lean))), new THREE.Vector3(...scale)),
        })
        const smooth = (along: number) => 'xr'.includes(codes[Math.min(bays - 1, Math.max(0, Math.floor(along / bay)))])
        const forward = sides[(i + 1) % sides.length].gap < sides[(i + sides.length - 1) % sides.length].gap
        const plateAt = forward ? len - 1.35 : 1.35
        if (b.no && b.no.length < 6 && smooth(plateAt)) {
          const code = [...b.no].reduce((sum, letter, k) => sum + Math.max(0, GLYPHS.indexOf(letter)) * 20 ** k, 0)
          fix('plate', plateAt, base + 2.05, 0.05, [(b.no.length + 0.9) * 0.27, 0.56, 1], 0xffffff, 0, 0, code, [b.no.length, luck(1) < 0.55 ? 1 : 0, 0])
        }
        if (luck(2) < 0.88) {
          const at = forward ? 0.42 : len - 0.42
          const color = [0x9aa1a6, 0xc9c8c2, 0x5b372b, 0x7f8a8c][Math.floor(luck(3) * 4)]
          const [low, high] = [outside(at, 0.2) + 0.42, top - 0.8]
          fix('pipe', at, (low + high) / 2, 0.14, [0.15, high - low, 0.15], color)
          fix('pipe', at, high + 0.24, 0.27, [0.15, 0.6, 0.15], color, 0, 0.5)
          fix('pipe', at, low - 0.08, 0.26, [0.15, 0.42, 0.15], color, 0, -0.95)
          for (let y = low + 0.5; y < high; y += 2.3) fix('block', at, y, 0.08, [0.23, 0.05, 0.2], 0x3a3634)
        }
        if (luck(4) < 0.82) {
          const color = luck(5) < 0.62 ? 0xc7951c : 0x8e9598
          const y = base + (s.floor * (FLOOR - 0.13)) / FLOOR
          const drop = forward ? len - 0.45 : 0.45
          fix('pipe', len / 2, y, 0.17, [0.085, len + 0.1, 0.085], color, Math.PI / 2)
          for (let along = 0.9; along < len; along += 2.6) fix('block', along, y - 0.06, 0.09, [0.04, 0.15, 0.18], 0x3a3634)
          const low = outside(drop, 0.2)
          fix('pipe', drop, (low + y) / 2, 0.17, [0.085, y - low, 0.085], color)
          fix('block', drop, low + 1.35, 0.17, [0.16, 0.16, 0.16], 0x9a2f24)
          if (luck(6) < 0.45) fix('pipe', drop + (forward ? -0.3 : 0.3), (y + top - 1) / 2, 0.15, [0.07, top - 1 - y, 0.07], color)
        }
        if (luck(7) < 0.75) {
          const at = len * (0.3 + luck(8) * 0.4)
          const low = base + 3.3 + luck(9)
          fix('pipe', at, (top + low) / 2, 0.05, [0.035, top - low, 0.035], 0x17181a)
          fix('pipe', at + 0.09, (top + low) / 2 + 0.6, 0.05, [0.028, top - low - 1.2, 0.028], 0x26282b)
          fix('block', at, low - 0.2, 0.11, [0.42, 0.5, 0.2], 0x8b8f8d)
          const [reach, sag] = [(forward ? 1 : -1) * (len * 0.5 - Math.abs(at - len / 2) - 0.3), 0.55]
          for (let k = 0; k < 6; k++) {
            const [y0, y1] = [k, k + 1].map((t) => low + 0.15 - Math.sin((t / 6) * Math.PI) * sag + (t / 6) * 0.5)
            fix('pipe', at + (reach * (k + 0.5)) / 6, (y0 + y1) / 2, 0.06, [0.028, Math.hypot(reach / 6, y1 - y0), 0.028], 0x17181a, Math.atan2(reach / 6, y1 - y0))
          }
        }
        if (luck(10) < 0.5) {
          const at = (Math.floor(luck(11) * bays) + 0.5) * bay + 0.6
          if (smooth(at) && smooth(at - 0.4) && smooth(at + 0.4)) for (let f = 0; f < count; f++) {
            fix('block', at, base + (f + 0.82) * s.floor, 0.01, [0.36, 0.3, 0.05], 0xb4b1a8)
            for (let k = 0; k < 3; k++) fix('block', at, base + (f + 0.82) * s.floor - 0.08 + k * 0.08, 0.04, [0.29, 0.045, 0.02], 0x25262a)
          }
        }
        for (let k = 0; k < Math.floor(luck(12) * 4.4) - 1; k++) {
          const at = 2 + luck(13 + k) * (len - 4)
          if (smooth(at - 0.6) && smooth(at + 0.6)) fix('unit', at + 1.02, base + (1 + Math.floor(luck(17 + k) * (count - 1))) * s.floor + 0.7, 0, [1, 1, 1], 0xffffff)
        }
        if (luck(20) < 0.4) {
          const at = len * (0.3 + luck(21) * 0.4)
          const y = outside(at, 0.2) + 0.95
          fix('block', at, y, 0.16, [0.8, 1.15, 0.3], [0x6d7873, 0x8a8d8c, 0x5f6d78][Math.floor(luck(22) * 3)])
          fix('block', at, y, 0.315, [0.015, 1.05, 0.01], 0x202224)
          fix('block', at + 0.2, y + 0.25, 0.315, [0.15, 0.15, 0.01], 0xc99a1c)
          fix('pipe', at - 0.25, y + 1.6, 0.07, [0.06, 2.2, 0.06], 0x4a4d50)
        }
        if (luck(23) < 0.24 && count < 7 && smooth(len * 0.5)) {
          const [low, high] = [base + 2.4, top + 0.7]
          for (const side of [-0.24, 0.24]) fix('pipe', len / 2 + side, (low + high) / 2, 0.36, [0.05, high - low, 0.05], 0x4e3f38)
          for (let y = low + 0.2; y < high; y += 0.42) fix('pipe', len / 2, y, 0.36, [0.03, 0.48, 0.03], 0x4e3f38, Math.PI / 2)
          for (let y = low + 0.4; y < top - 0.6; y += 2.9) for (const side of [-0.24, 0.24]) fix('block', len / 2 + side, y, 0.18, [0.04, 0.04, 0.36], 0x4e3f38)
        }
        if (luck(24) < 0.5) {
          const at = forward ? len - 1.35 : 1.35
          const y = base + s.floor + 0.35
          fix('block', at, y + 0.12, 0.22, [0.06, 0.06, 0.44], 0x2c2f33)
          fix('block', at, y + 0.08, 0.44, [0.28, 0.08, 0.28], 0x2c2f33)
          place('bulb', at, y, 0.44, [0.17, 0.15, 0.17], new THREE.Color(0))
          lamps.push({ at: new THREE.Vector3(p[0] + d[0] * at + n[0] * 1.6, y, p[1] + d[1] * at + n[2] * 1.6), power: 34, reach: 14, tone: [1, 0.78, 0.5] })
        }
      }

      if (cabin && near) {
        const own = new THREE.Color(...shade).multiplyScalar(0.7)
        for (const along of [0.06, len - 0.06]) place('slab', along, base + s.floor / 2, 0.03, [0.2, s.floor, 0.1], shed ? own : chalk)
        if (i === porch) {
          const at = (Math.floor(bays / 2) + 0.5) * bay
          place('slab', at, base + 1, 0.03, [1.02, 2.05, 0.08], chalk)
          place('slab', at, base + 0.98, 0.06, [0.84, 1.94, 0.08], new THREE.Color([0x5d3a26, 0x3f4f44, 0x4a3b33, 0x6a4a2e][b.id % 4]))
          place('door', at + 0.3, base + 0.95, 0.13, [0.04, 0.14, 0.06], new THREE.Color(0xb8b4aa))
          place('slab', at, (base + bottom) / 2 - 0.05, 0.55, [1.6, base - bottom - 0.1, 1.1], new THREE.Color(0x7a6a58))
          if (!shed) place('slab', at, base + 2.3, 0.5, [1.7, 0.07, 1.1], new THREE.Color(0x4a3a34), 0.22)
          if (!shed) {
            place('door', at + 0.72, base + 1.95, 0.14, [0.06, 0.05, 0.2], new THREE.Color(0x2a2724))
            place('bulb', at + 0.72, base + 1.88, 0.22, [0.15, 0.15, 0.15], new THREE.Color(0))
            lamps.push({ at: new THREE.Vector3(p[0] + d[0] * at + n[0] * 1.1, base + 1.9, p[1] + d[1] * at + n[2] * 1.1), power: 16, reach: 10, tone: [1, 0.76, 0.46] })
          }
        }
      }
      if (house.strips) for (const along of [0.5, len - 0.5]) place('chimney', along, (base + top) / 2, 0.02, [1, top - base, 0.08], new THREE.Color(house.strips))
      if (house.band) for (let k = 0; k < bays; k++) {
        for (let f = 0; f < count; f++) place('chimney', (k + 0.5) * bay, base + f * s.floor + 0.42, 0.01, [bay * 0.62, 0.84, 0.05], new THREE.Color(f ? house.band : '#e0d7b4'))
        place('chimney', k * bay, (base + top) / 2, 0.03, [0.6, top - base, 0.2], new THREE.Color(house.tint))
      }
      if (house.glazed?.[i] !== undefined) {
        const low = base + house.glazed[i] * s.floor
        const [across, up] = [Math.round(len / 1.6), Math.max(1, Math.round((top - 0.4 - low) / 1.7))]
        const [wide, tall] = [len / across, (top - 0.4 - low) / up]
        for (let c = 0; c < across; c++) for (let r = 0; r < up; r++) {
          const chance = Math.abs(Math.sin(c * 12.9 + r * 78.2 + i * 3.7) * 43758.5) % 1
          place('pane', (c + 0.5) * wide, low + (r + 0.5) * tall, 0.1, [wide - 0.06, tall - 0.06, 0.2], new THREE.Color(chance < 0.25 ? 0x7488a0 : 0x465a70).multiplyScalar(0.8 + chance * 0.5))
        }
        for (let c = 0; c <= across; c++) place('slab', Math.min(len - 0.06, Math.max(0.06, c * wide)), (low + top - 0.4) / 2, 0.21, [0.06, top - 0.4 - low, 0.05], new THREE.Color(0x474d54))
        for (let r = 0; r <= up; r++) place('slab', len / 2, low + r * tall, 0.21, [len, 0.06, 0.05], new THREE.Color(0x474d54))
      }
      if (house.band || house.portico) for (const [y, tall, out] of [[-0.5, 0.3, 0.1], [-0.18, 0.16, 0.4], [0.04, 0.24, 0.7]]) place('chimney', len / 2, top + y, out / 2, [len + out, tall, out], chalk)
      if (house.portal === i) {
        const [at, tall] = [len * 0.17, s.floor * 2 - 0.2]
        place('slab', at, base + tall / 2, 0.35, [10.4, tall, 0.7], chalk)
        place('slab', at, base + tall + 0.1, 0.5, [11, 0.3, 1.1], chalk)
        for (const x of [-4.8, -1.65, 1.65, 4.8]) place('slab', at + x, base + tall / 2, 0.75, [0.8, tall, 0.2], chalk)
        for (const x of [-3.2, 0, 3.2]) {
          place('slab', at + x, base + 1.4, 0.7, [2, 2.8, 0.04], new THREE.Color(0x1f2226))
          place('pane', at + x, base + s.floor + 1.6, 0.7, [1.9, 1.7, 0.04], new THREE.Color(0x232a31))
          for (const side of [-0.5, 0.5]) place('door', at + x + side, base + 1.15, 0.74, [0.86, 2.2, 0.04], new THREE.Color(0x4a4f55))
        }
        for (let step = 0; base - 0.08 - step * 0.16 > bottom; step++) place('slab', at, base - 0.08 - step * 0.16, 1.3 + step * 0.16, [11.4, 0.16, 2.6 + step * 0.32], new THREE.Color(0x9a968f))
      }
      if (house.portico === i) {
        for (let c = 0; c < 6; c++) {
          const along = [0.06, 0.28, 0.36, 0.64, 0.72, 0.94][c] * len
          place('column', along, base, 1.1, [1.15, top - base - 1.5, 1.15], chalk)
          place('chimney', along, base + 0.2, 1.1, [1.5, 0.4, 1.5], chalk)
          for (const [y, wide] of [[1.45, 1.3], [1.2, 1.55]]) place('chimney', along, top - y, 1.1, [wide, 0.28, wide], chalk)
        }
        for (const at of [0.17, 0.5, 0.83]) {
          place('slab', at * len, base + 1.25, 0.03, [2, 2.5, 0.12], new THREE.Color(0x2a2320))
          place('arch', at * len, base + 2.5, 0.04, [2, 2, 1], chalk)
          place('lunette', at * len, base + 2.5, 0.05, [2, 2, 1], new THREE.Color(0x232a31))
        }
        place('chimney', len / 2, top - 0.65, 0.7, [len + 0.6, 0.9, 1.9], new THREE.Color(house.tint).lerp(chalk, 0.5))
        place('chimney', len / 2, top - 0.1, 0.8, [len + 1.6, 0.24, 2.6], chalk)
        place('gable', len / 2, top + 0.02, -1, [len + 1.4, 3.9, 6], chalk)
        place('gable', len / 2, top + 0.3, 2.02, [len - 1.8, 2.9, 0.1], new THREE.Color(house.tint))
        place('lunette', len / 2, top + 0.7, 2.1, [3, 3, 1], new THREE.Color(0x15191d))
        for (let step = 0; step < 5; step++) place('slab', len / 2, base - 0.1 - step * 0.16, 1.5 + step * 0.17, [len + step * 0.68, 0.16, 3 + step * 0.34], new THREE.Color(0x8f8b85))
      }
      if (house.gates?.[i]) for (const at of house.gates[i]) {
        const along = flats ? (openings[house.gates[i].indexOf(at)] + 0.5) * bay : (1 - at) * len
        if (flats) {
          const [floor, ceiling, wide] = [outside(along, 0.2), base + s.floor, Math.min(3.4, bay - 0.3)]
          const spring = ceiling - 0.25 - wide * 0.62
          const wall = new THREE.Color(skin.lower ? skin.lower[1] : skin.tint).multiplyScalar(0.85)
          const [deep, soot, bar] = [9, new THREE.Color(0xb9ab92), new THREE.Color(0x1d1f22)]
          place('spandrel', along, spring, 0.01, [wide, ceiling - spring, 0.55], wall)
          place('spandrel', along, spring, -0.5, [wide, ceiling - spring, deep], soot)
          place('arch', along, spring, 0.02, [wide, wide * 1.24, 2], chalk)
          for (const side of [-1, 1]) {
            place('slab', along + side * (wide / 2 + (bay - wide) / 4), (ceiling + bottom) / 2, -0.24, [(bay - wide) / 2, ceiling - bottom, 0.5], wall)
            place('chimney', along + side * (wide / 2 + 0.14), (ceiling + bottom) / 2, -deep / 2, [0.28, ceiling - bottom, deep], soot)
            place('slab', along + side * (wide / 2 + 0.2), (spring + floor) / 2, 0.06, [0.4, spring - floor, 0.14], chalk)
            place('slab', along + side * (wide / 2 + 0.2), floor + 0.25, 0.1, [0.5, 0.5, 0.24], chalk)
          }
          place('slab', along, floor - 0.02, -deep / 2, [wide, 0.1, deep], new THREE.Color(0x6f6c68))
          place('chimney', along, (ceiling + bottom) / 2, -deep, [wide, ceiling - bottom, 0.2], new THREE.Color(0x7d7467))
          for (const side of [-1, 1]) {
            place('slab', along + side * wide * 0.2, floor + 1.25, -deep + 0.14, [wide * 0.38, 2.4, 0.08], new THREE.Color(0x4c5b4a))
            place('door', along + side * 0.12, floor + 1.15, -deep + 0.2, [0.04, 0.3, 0.05], new THREE.Color(0xa8a49c))
          }
          const count = 22
          for (let c = 0; c <= count; c++) {
            const x = (c / count - 0.5) * (wide - 0.06)
            const tall = spring - floor + Math.sqrt(Math.max(0, 1 - (x / (wide / 2)) ** 2)) * wide * 0.6
            place('door', along + x, floor + 0.1 + tall / 2, -0.22, [c === count / 2 ? 0.09 : 0.032, tall - 0.12, c === count / 2 ? 0.07 : 0.032], bar)
          }
          for (const y of [0.22, 1.25, spring - floor]) place('door', along, floor + y, -0.22, [wide - 0.04, 0.05, 0.05], bar)
          place('door', along + 0.2, floor + 1.12, -0.17, [0.22, 0.3, 0.06], bar)
          for (const [out, power] of [[-2.2, 90], [-6.2, 90]]) {
            place('bulb', along, ceiling - 0.62, out, [0.3, 0.26, 0.3], bar)
            place('door', along, ceiling - 0.4, out, [0.3, 0.24, 0.3], bar)
            lamps.push({ at: new THREE.Vector3(p[0] + d[0] * along + n[0] * out, ceiling - 0.6, p[1] + d[1] * along + n[2] * out), power, reach: 8, tone: [1, 0.8, 0.52] })
          }
        } else {
          if (!house.depot) place('slab', along, level + 1.5, 0.1, [3, 3, 0.24], new THREE.Color(0x4a4d51))
          if (!house.depot) for (let c = 1; c < 6; c++) place('slab', along, level + c * 0.46, 0.22, [2.9, 0.03, 0.04], new THREE.Color(0x2c2e31))
          if (!house.depot) continue
          const [floor, head, red] = [outside(along, 0.3), base + 2.75, new THREE.Color(0x8e1a15)]
          const tall = head - floor
          place('slab', along, floor + tall / 2, 0.08, [4.1, tall + 0.2, 0.16], new THREE.Color(0xd9d5ca))
          place('slab', along, floor + tall / 2, 0.12, [3.7, tall, 0.12], new THREE.Color(0x1f1b1a))
          for (const side of [-1, 1]) {
            place('slab', along + side * 0.92, floor + tall / 2 + 0.03, 0.2, [1.78, tall - 0.1, 0.08], red)
            for (const y of [0.09, 0.36, 0.63]) place('slab', along + side * 0.92, floor + tall * y, 0.24, [1.7, 0.09, 0.03], red)
            for (const x of [0.12, 1.72]) place('slab', along + side * x, floor + tall / 2 + 0.03, 0.24, [0.09, tall - 0.16, 0.03], red)
            for (const x of [0.52, 0.92, 1.32]) place('pane', along + side * x, floor + tall * 0.79, 0.235, [0.32, 0.55, 0.03], new THREE.Color(0x2a333b))
            for (const y of [0.2, 0.8]) place('door', along + side * 1.84, floor + tall * y, 0.27, [0.1, 0.3, 0.08], new THREE.Color(0x33363a))
          }
          place('door', along + 0.12, floor + 1.25, 0.31, [0.05, 0.5, 0.06], new THREE.Color(0xc9ccd0))
          place('door', along, head + 0.42, 0.45, [0.08, 0.06, 0.6], new THREE.Color(0x2c2f33))
          place('bulb', along, head + 0.32, 0.72, [0.24, 0.2, 0.24], new THREE.Color(0))
          lamps.push({ at: new THREE.Vector3(p[0] + d[0] * along + n[0] * 1.6, head + 0.3, p[1] + d[1] * along + n[2] * 1.6), power: 40, reach: 15, tone: [1, 0.86, 0.64] })
        }
        if (house.depot) hang(house.depot, '#a3171a', '#ffffff', 'Russo One', len / 2, base + 3.62, 0.13, 8.4, 0.62)
      }
      if (near && stalin && len > 25) for (let at = 9; at < len - 6; at += 15) {
        place('chimney', at, top + 0.85, -2.5, [1.5, 1.1, 1.8], new THREE.Color(0x9a958a))
        place('slab', at, top + 0.9, -1.57, [0.9, 0.7, 0.05], new THREE.Color(0x191b1e))
        place('gable', at, top + 1.4, -2.4, [2, 0.65, 2.3], new THREE.Color(0x6a6e72))
        if (b.pts.length > 4) for (const [x, z] of [[4, -5], [6.2, -5.4]]) {
          place('chimney', at + x, top + 2.1, z, [1.1, 2.4, 0.75], new THREE.Color(0xcfcbc2))
          place('chimney', at + x, top + 3.35, z, [1.3, 0.14, 0.95], new THREE.Color(0x8a8780))
        }
      }
      if (!near || (!flats && !trades.length && !house.band && !house.portico && !house.lit && !garage && house.booth === undefined && house.porch?.[0] !== i)) return
      if (!flats) place('chimney', len / 2, top - 0.05, 0.05, [len, 0.12, 0.12], new THREE.Color(0x6f655c))
      else if (style === 'nine') place('chimney', len / 2, top - 0.1, 0.1, [len + 0.1, 0.25, 0.25], new THREE.Color(0x9b9284))
      else if (!stalin && style !== 'tower') place('chimney', len / 2, top - 0.1, 0.16, [len + 0.3, 0.22, 0.42], new THREE.Color(style === 'silicate' ? 0x8a8074 : 0x8b857c))
      else if (!stalin) place('chimney', len / 2, top - 0.15, 0.25, [len + 0.5, 0.35, 0.6], new THREE.Color(0xb7a888))
      else {
        const [a, z] = [convex[i] ? 1 : -1, convex[(i + 1) % b.pts.length] ? 1 : -1]
        for (const [y, tall, out] of [[-0.66, 0.42, 0.08], [-0.26, 0.14, 0.34], [0, 0.2, 0.75], [0.12, 0.08, 0.83]]) place('chimney', (len + (z - a) * out) / 2, top + y, out / 2, [Math.max(0.1, len + (a + z) * out), tall, out], chalk)
        for (let along = 0.4; along < len - 0.2; along += 1.25) place('trim', along, top - 0.18, 0.36, [0.22, 0.17, 0.62], chalk)
        if (count > 2 && !skin.belt) {
          const y = base + (skin.lower?.[0] ?? 1) * s.floor
          for (const [low, tall, out] of [[0.06, 0.16, 0.24], [-0.08, 0.12, 0.15], [-0.24, 0.2, 0.08]]) place('chimney', (len + (z - a) * out) / 2, y + low, out / 2, [Math.max(0.1, len + (a + z) * out), tall, out], chalk)
        }
        if (house.quoins || (!house.tint && seed > 0.35)) for (const [corner, inward] of [[0, 1], [len, -1]]) if (convex[corner ? (i + 1) % b.pts.length : i] && len > 3) {
          const from = base + (count > 2 ? s.floor + 0.42 : 0.3)
          for (let row = 0; from + row * 0.5 < top - 1.1; row++) {
            const wide = (row + i) % 2 ? 0.5 : 0.85
            place('slab', corner + inward * (wide / 2 - 0.06), from + row * 0.5, 0.02, [wide + 0.12, 0.44, 0.1], chalk)
          }
        }
        const order = house.columns?.[i]
        if (order) for (let c = 0; c < order[2]; c++) {
          const along = (1 - order[0] - ((order[1] - order[0]) * c) / (order[2] - 1)) * len
          const [low, tall] = [base + s.floor + 0.14, top - base - s.floor - 0.9]
          if (order[3]) place('column', along, low, 0.42, [0.95, tall, 0.95], chalk)
          else place('chimney', along, low + tall / 2, 0.3, [0.85, tall, 0.6], chalk)
          for (const [y, wide, high] of [[0.17, 1.25, 0.34], [0.42, 1.08, 0.18], [tall - 0.45, 1.05, 0.12], [tall - 0.1, 1.25, 0.22]]) place('chimney', along, low + y, 0.38, [wide, high, wide * 0.8], chalk)
        }
      }
      if (skin.belt) {
        const y = base + skin.lower![0] * s.floor
        place('chimney', len / 2, y + 0.04, 0.09, [len + 0.24, 0.14, 0.24], new THREE.Color(0xd8d2c4))
        place('chimney', len / 2, y - 0.1, 0.05, [len + 0.12, 0.16, 0.14], new THREE.Color(0xc4bdae))
      }
      if (skin.crown) place('chimney', len / 2, top - 0.55, 0.05, [len + 0.12, 0.9, 0.16], new THREE.Color(skin.crown))
      if (garage && (b.gated ? b.gated.includes(i) : len > 12)) for (let k = 0; k < bays; k++) {
        const along = (k + 0.5) * bay
        const spot = Math.abs(Math.round(p[0] * 1.3 + p[1] * 2.1 + along))
        const green = new THREE.Color([0x5d6e58, 0x7a4a3a, 0x566370, 0x8a8a80, 0x44584c, 0x6e6250][spot % 6])
        const [floor, head] = [Math.min(outside(along, 0.3), level + 0.4) + 0.02, level + 2.38]
        const tall = head - floor
        place('slab', along, floor + tall / 2, 0.03, [bay * 0.86, tall + 0.12, 0.08], new THREE.Color(0x3a3734))
        for (const side of [-1, 1]) {
          place('slab', along + side * bay * 0.205, floor + tall / 2, 0.07, [bay * 0.4, tall, 0.08], green)
          for (const y of [0.16, 0.5, 0.84]) place('slab', along + side * bay * 0.205, floor + tall * y, 0.12, [bay * 0.38, 0.07, 0.04], green)
          place('slab', along + side * bay * 0.02, floor + tall / 2, 0.12, [0.05, tall - 0.06, 0.04], green)
        }
        place('door', along + 0.14, floor + 1.1, 0.16, [0.12, 0.16, 0.07], new THREE.Color(0xa8a49c))
        if (spot % 3 === 0) place('slab', along, head + 0.2, 0.22, [bay * 0.9, 0.06, 0.5], new THREE.Color(0x6a6460), 0.12)
        if (spot % 4 === 1) place('chimney', along + bay * 0.3, top + 0.45, -1.2, [0.16, 1, 0.16], new THREE.Color(0x4a4643))
        if (k % 4 === (i ? 1 : 2) % Math.min(4, bays)) {
          place('door', along + bay * 0.5, head + 0.12, 0.16, [0.09, 0.07, 0.3], new THREE.Color(0x35383b))
          place('bulb', along + bay * 0.5, head + 0.04, 0.3, [0.17, 0.14, 0.17], green)
          lamps.push({ at: new THREE.Vector3(p[0] + d[0] * (along + bay * 0.5) + n[0] * 1.2, head, p[1] + d[1] * (along + bay * 0.5) + n[2] * 1.2), power: 20, reach: 12, tone: [1, 0.76, 0.46] })
        }
      }
      if (house.lit && !trades.length) for (let k = 1; k < bays; k += 4) {
        const y = Math.max(outside(k * bay) + 3.1, base - 0.3)
        place('door', k * bay, y + 0.1, 0.2, [0.08, 0.06, 0.4], new THREE.Color(0x2c2f33))
        place('bulb', k * bay, y, 0.4, [0.24, 0.2, 0.24], new THREE.Color(0))
        lamps.push({ at: new THREE.Vector3(p[0] + d[0] * k * bay + n[0] * 1.3, y, p[1] + d[1] * k * bay + n[2] * 1.3), power: 30, reach: 14, tone: [1, 0.8, 0.54] })
      }
      const steps = (along: number, wide: number, deep: number, head = level + 0.1, rails = false) => {
        const [x, z] = [p[0] + d[0] * along, p[1] + d[1] * along]
        let [flights, riser] = [0, 0.17]
        for (let pass = 0; pass < 4; pass++) {
          const rise = head - outside(along, deep + flights * 0.3 + 0.1) - 0.1
          flights = Math.min(8, Math.max(0, Math.ceil(rise / 0.175) - 1))
          riser = Math.min(0.2, Math.max(0.1, rise / (flights + 1)))
        }
        for (let f = 0; f <= flights; f++) {
          const [y, out] = [head - f * riser, f ? deep + f * 0.3 - 0.15 : deep / 2]
          if (f && y < outside(along, out) + 0.06) continue
          const size: [number, number, number] = [wide, y - bottom, f ? 0.3 : deep]
          place('slab', along, (y + bottom) / 2, out, size, new THREE.Color(f % 2 ? 0x9b9a95 : 0xa5a49f))
          world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(x + n[0] * out, (y + bottom) / 2, z + n[2] * out).setRotation(turn))
        }
        const steel = new THREE.Color(0x9a9ea2)
        const run = flights * 0.3
        if (rails && flights > 1) for (const side of [-1, 1]) {
          const edge = along + side * (wide / 2 - 0.05)
          for (const h of [0.5, 0.95]) {
            place('door', edge, head + h, deep / 2, [0.045, 0.045, deep], steel)
            place('door', edge, head + h - (flights * riser) / 2, deep + run / 2, [0.045, 0.045, Math.hypot(run, flights * riser)], steel, Math.atan2(riser, 0.3))
          }
          for (const [out, y] of [[0.08, head], [deep, head], [deep + run, head - flights * riser]]) place('door', edge, y + 0.47, out, [0.05, 0.96, 0.05], steel)
        }
      }
      if (house.porch?.[0] === i) {
        const along = (Math.floor(bays / 2) + 0.5) * bay
        const drop = Math.max(0, base - 0.7 - outside(along, 1.8))
        const [floor, white, glass] = [base - drop, new THREE.Color(0xe4e3de), new THREE.Color(0x27323a)]
        const roof = floor + 2.95
        place('slab', along, (floor + roof) / 2, 0.06, [4.4, roof - floor, 0.12], chalk)
        place('slab', along, floor + 1.25, 0.12, [3.5, 2.5, 0.1], white)
        for (const [x, wide] of [[-1.32, 0.66], [-0.47, 0.84], [0.47, 0.84], [1.32, 0.66]]) {
          place('pane', along + x, floor + 1.32, 0.17, [wide - 0.16, 1.24, 0.04], glass)
          place('slab', along + x, floor + 0.36, 0.17, [wide - 0.12, 0.5, 0.05], new THREE.Color(0xc9c8c2))
          place('pane', along + x, floor + 2.24, 0.17, [wide - 0.16, 0.32, 0.04], glass)
        }
        for (const x of [-0.93, 0, 0.93]) place('slab', along + x, floor + 1.25, 0.18, [0.05, 2.46, 0.05], new THREE.Color(0x8d9094))
        for (const x of [-0.12, 0.12]) place('door', along + x, floor + 1.15, 0.23, [0.04, 0.7, 0.05], new THREE.Color(0x5a5e62))
        steps(along, 5, 1.7, floor + 0.02, true)
        place('slab', along, roof + 0.1, 1.05, [5.6, 0.24, 2.1], chalk)
        world.createCollider(RAPIER.ColliderDesc.cuboid(2.8, 0.12, 1.05).setTranslation(p[0] + d[0] * along + n[0] * 1.05, roof + 0.1, p[1] + d[1] * along + n[2] * 1.05).setRotation(turn))
        for (const side of [-1, 1]) {
          const [x, z] = [p[0] + d[0] * (along + side * 2.3) + n[0] * 1.5, p[1] + d[1] * (along + side * 2.3) + n[2] * 1.5]
          place('slab', along + side * 2.3, (floor + roof) / 2, 1.5, [0.28, roof - floor, 0.28], white)
          world.createCollider(RAPIER.ColliderDesc.cuboid(0.14, (roof - floor) / 2, 0.14).setTranslation(x, (floor + roof) / 2, z).setRotation(turn))
        }
        hang(house.porch[1], '#1f4a94', '#ffffff', 'Russo One', along, roof + 0.55, 2, 5, 0.66)
        place('bulb', along, roof - 0.08, 1, [0.34, 0.14, 0.34], new THREE.Color(0))
        lamps.push({ at: new THREE.Vector3(p[0] + d[0] * along + n[0] * 1.9, roof - 0.2, p[1] + d[1] * along + n[2] * 1.9), power: 30, reach: 13, tone: [1, 0.88, 0.68] })
      }
      if (house.booth !== undefined) {
        const [iron, dark] = [new THREE.Color(0x59666a), new THREE.Color(0x16181a)]
        const count = Math.max(1, Math.floor((len - 0.4) / (house.booth === i ? 2.5 : 3)))
        place('chimney', len / 2, top + 0.02, 0.1, [len + 0.4, 0.2, 0.4], new THREE.Color(0x77736c))
        const warn = (along: number, y: number, out: number, wide: number) => warnings.push(new THREE.PlaneGeometry(wide, wide * 0.375).applyQuaternion(turn).translate(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out))
        for (let k = 0; k < count; k++) {
          const along = ((k + 0.5) / count) * len
          if (house.booth !== i) {
            for (const y of [0.75, 2.75]) {
              place('slab', along, base + y, 0.03, [1.16, 0.76, 0.1], iron)
              place('slab', along, base + y, 0.05, [1, 0.6, 0.08], dark)
              for (let c = 0; c < 6; c++) place('door', along, base + y - 0.25 + c * 0.1, 0.1, [1, 0.02, 0.09], iron, 1.1)
            }
            if (k === count >> 1) warn(along, base + 1.75, 0.03, 1.1)
            continue
          }
          place('slab', along, base + 1.18, 0.04, [2.06, 2.4, 0.1], dark)
          for (const side of [-1, 1]) {
            place('door', along + side * 0.49, base + 1.17, 0.09, [0.95, 2.3, 0.07], iron)
            for (const y of [0.14, 1.05, 2.22]) place('door', along + side * 0.49, base + y, 0.125, [0.9, 0.07, 0.03], iron)
            place('slab', along + side * 0.49, base + 1.88, 0.11, [0.66, 0.5, 0.05], dark)
            for (let c = 0; c < 6; c++) place('door', along + side * 0.49, base + 1.67 + c * 0.085, 0.14, [0.66, 0.02, 0.07], iron, 1.1)
          }
          place('door', along, base + 1.15, 0.18, [0.34, 0.06, 0.05], new THREE.Color(0x8d9296))
          place('door', along + 0.05, base + 1.06, 0.2, [0.1, 0.13, 0.05], new THREE.Color(0x2a2d30))
          warn(along - 0.49, base + 1.38, 0.17, 0.72)
          if (k % 2 === 0) warn(along, base + 2.72, 0.03, 1.4)
          steps(along, 2.3, 1, base)
        }
      }
      stairs.forEach((door, k) => door && steps((k + 0.5) * bay, 2.4, 1.5, level + 0.1 - drops[k]))
      trades.forEach(({ t: [text, back, ink, kind], bays: own }, n0) => {
        const [first, last] = [own[0] * bay, (own[own.length - 1] + 1) * bay]
        const [middle, wide] = [(first + last) / 2, last - first]
        const entry = own[Math.floor(own.length / 2)]
        const cover = new THREE.Color(['#74767a', '#8a8782', '#5c5e63', '#a39c92'][(n0 + b.id) % 4])
        const metal = new THREE.Color((n0 + b.id) % 3 ? 0x3a3d41 : 0xd9dcdd)
        const at = (along: number, y: number, out: number) => new THREE.Vector3(p[0] + d[0] * along + n[0] * out, y, p[1] + d[1] * along + n[2] * out)
        for (const k of own) {
          const along = (k + 0.5) * bay
          const doorway = k === entry
          const arched = house.keys === 'arch'
          const drop = doorway ? Math.max(0, base - 0.7 - outside(along, 1.8)) : 0
          const [w, h, y] = doorway ? [1.3, 2.2, base + 1.14 - drop] : [stalin ? 1.65 : Math.min(2.1, bay - 0.7), 1.6, base + 1.32]
          if (arched) {
            const [wide, high] = [doorway ? 1.9 : w, y + drop + h / 2 + 0.06]
            place('arch', along, high, 0.06, [wide, wide * 0.55, 1], chalk)
            place('lunette', along, high, 0.07, [wide, wide * 0.55, 1], new THREE.Color(0x232a31))
          }
          fronts.push({ matrix: new THREE.Matrix4().compose(at(along, y, 0.05), turn, new THREE.Vector3(w, h, 1)), width: w, panes: own.length, kind, room: wide, shift: middle - along })
          for (const side of [-1, 1]) place('slab', along + side * w / 2, y, 0.08, [0.09, h + 0.09, 0.12], metal)
          for (const side of [-1, 1]) place('slab', along, y + side * h / 2, 0.08, [w, 0.09, 0.12], metal)
          if (doorway) {
            for (const side of [-1, 1]) place('slab', along + side * (w / 2 + 0.3), base + 1.18 - drop / 2, 0.07, [0.5, 2.36 + drop, 0.14], cover)
            if (drop) place('slab', along, base + 2.3 - drop / 2, 0.06, [w + 0.1, drop + 0.06, 0.12], cover)
            place('slab', along, y, 0.1, [0.07, h, 0.08], metal)
            place('door', along + 0.14, base + 1.05 - drop, 0.17, [0.04, 0.7, 0.05], new THREE.Color(0xc9ccd0))
            steps(along, 2.2, 1.4, base + 0.02 - drop, true)
          } else {
            place('slab', along - w * 0.17, y, 0.08, [0.06, h, 0.1], metal)
            place('slab', along, y - h / 2 - 0.07, 0.13, [w + 0.2, 0.05, 0.26], new THREE.Color(0xc8c8c4))
            if ((k * 7 + n0 * 5 + b.id) % 5 < 2) place('slab', along + w / 2 + 0.05, base + 0.3, 0.2, [0.75, 0.5, 0.3], new THREE.Color(0xd0d0cc))
          }
        }
        const long = wide - 0.25
        hang(text, back, ink, (n0 + b.id) % 2 ? 'Russo One' : 'Oswald', middle, stalin ? base + 2.88 : base + 2.58, stalin ? 0.16 : 0.13, long, stalin ? 0.54 : 0.62)
        lamps.push({ at: at(middle, base + 2.3, 1.6), power: 9 + wide, reach: 9, tone: [1, 0.86, 0.68] })
      })
    })

    const outline = new THREE.Shape(b.pts.map((p) => new THREE.Vector2(p[0], -p[1])))
    const roof = new THREE.ShapeGeometry(outline).toNonIndexed()
    const ways = b.pts.map((p, i) => [(b.pts[(i + 1) % b.pts.length][0] - p[0]) / lengths[i], (b.pts[(i + 1) % b.pts.length][1] - p[1]) / lengths[i]])
    const drawn = b.pts.map((p, i) => {
      const [o, w] = [ways[(i + b.pts.length - 1) % b.pts.length], ways[i]]
      const share = 2.8 / Math.max(0.3, 1 + o[0] * w[0] + o[1] * w[1])
      return [p[0] - (o[1] + w[1]) * share, p[1] + (o[0] + w[0]) * share]
    })
    const inset = drawn.every((v, i) => (drawn[(i + 1) % drawn.length][0] - v[0]) * ways[i][0] + (drawn[(i + 1) % drawn.length][1] - v[1]) * ways[i][1] > 0) ? drawn : null
    const hipped = b.pts.length === 4 && flats && count <= 5
    if (cabin) {
      const long = lengths[0] >= lengths[1] ? 0 : 1
      const c = [0, 1, 2, 3].map((k) => new THREE.Vector3(b.pts[(k + long) % 4][0], top, b.pts[(k + long) % 4][1]))
      const [along, across] = [c[1].clone().sub(c[0]).normalize(), c[3].clone().sub(c[0]).normalize()]
      const [half, lap] = [c[0].distanceTo(c[3]) / 2, shed ? 0.3 : 0.55]
      const pitch = shed ? 0.42 : 0.62 + seed * 0.2
      const rise = half * pitch
      const ridge = [c[0].clone().add(c[3]).multiplyScalar(0.5).setY(top + rise), c[1].clone().add(c[2]).multiplyScalar(0.5).setY(top + rise)]
      const wall = tint.clone().multiplyScalar(0.85).toArray()
      for (const [a, z, r, way] of [[c[3], c[0], ridge[0], -1], [c[1], c[2], ridge[1], 1]] as const) {
        const face = [a, z, r, r].map((v) => v.toArray())
        put(tile, face, along.clone().multiplyScalar(way).toArray(), face.map(() => [0, 0]), face.map(() => wall))
      }
      for (const [a, z, r0, r1, way] of [[c[0], c[1], ridge[0], ridge[1], -1], [c[2], c[3], ridge[1], ridge[0], 1]] as const) {
        const run = z.clone().sub(a).normalize()
        const eave = [a.clone().addScaledVector(run, -lap), z.clone().addScaledVector(run, lap)].map((v) => v.addScaledVector(across, way * lap).setY(top - lap * pitch))
        const crest = [r1.clone().addScaledVector(run, lap), r0.clone().addScaledVector(run, -lap)]
        const lower = [eave[0], eave[1], ...crest]
        const upper = lower.map((v) => v.clone().setY(v.y + 0.16))
        const normal = across.clone().multiplyScalar(way * pitch).setY(1).normalize()
        const tin = house.crown ?? [0x5b4038, 0x44504a, 0x4d545c, 0x6a4a3c][Math.floor(seed * 4)]
        const sheet = new THREE.Color(tin).toArray()
        put(tile, upper.map((v) => v.toArray()), normal.toArray(), upper.map(() => [0, 0]), upper.map(() => sheet))
        put(tile, lower.map((v) => v.toArray()), normal.clone().negate().toArray(), lower.map(() => [0, 0]), lower.map(() => [0.2, 0.16, 0.13]))
        for (const [j, side] of [[0, across.clone().multiplyScalar(way)], [1, run], [3, run.clone().negate()]] as const) {
          const l = (j + 1) % 4
          put(tile, [lower[j], lower[l], upper[l], upper[j]].map((v) => v.toArray()), side.toArray(), lower.map(() => [0, 0]), lower.map(() => [0.62, 0.58, 0.5]))
        }
      }
      if (near && !shed) {
        const at = ridge[0].clone().lerp(ridge[1], 0.3 + seed * 0.3).addScaledVector(across, 0.5)
        for (const [y, wide, tall, color] of [[0.15, 0.62, 1.7, 0x8a4c3a], [1.04, 0.76, 0.14, 0x9a938a]]) {
          parts.chimney.m.push(new THREE.Matrix4().compose(at.clone().setY(at.y + y), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(along.x, along.z)), new THREE.Vector3(wide, tall, wide)))
          parts.chimney.c.push(new THREE.Color(color))
        }
      }
    } else if (stalin && !hipped && inset) {
      b.pts.forEach((p, k) => {
        const next = (k + 1) % b.pts.length
        const face = [[...p.slice(0, 1), top, p[1]], [b.pts[next][0], top, b.pts[next][1]], [inset[next][0], top + 1.2, inset[next][1]], [inset[k][0], top + 1.2, inset[k][1]]]
        const e = [(b.pts[next][0] - p[0]) / lengths[k], (b.pts[next][1] - p[1]) / lengths[k]]
        put(tile, face, new THREE.Vector3(e[1] * 0.42, 1, -e[0] * 0.42).normalize().toArray(), face.map(() => [0, 0]), face.map(() => [0.5, 0.53, 0.56]))
      })
      const deck = new THREE.ShapeGeometry(new THREE.Shape(inset.map((v) => new THREE.Vector2(v[0], -v[1])))).toNonIndexed().getAttribute('position')
      for (let k = 0; k < deck.count; k += 3) {
        const face = [k, k + 1, k + 2, k + 2].map((v) => [deck.getX(v), top + 1.2, -deck.getY(v)])
        put(tile, face, [0, 1, 0], face.map(() => [0, 0]), face.map(() => [0.5, 0.53, 0.56]))
      }
    } else if (hipped) {
      const long = lengths[0] >= lengths[1] ? 0 : 1
      const c = [0, 1, 2, 3].map((k) => b.pts[(k + long) % 4])
      const half = Math.min(lengths[0], lengths[1]) / 2
      const l = Math.max(lengths[0], lengths[1])
      const mid = (a: number[], z: number[]) => [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]
      const [e0, e1] = [mid(c[0], c[3]), mid(c[1], c[2])]
      const t = Math.min(0.45, half / l)
      const r0 = [e0[0] + (e1[0] - e0[0]) * t, top + half * 0.3, e0[1] + (e1[1] - e0[1]) * t]
      const r1 = [e1[0] + (e0[0] - e1[0]) * t, top + half * 0.3, e1[1] + (e0[1] - e1[1]) * t]
      const v = c.map((p) => [p[0], top, p[1]])
      const faces = [[v[1], v[0], r0, r1], [v[3], v[2], r1, r0], [v[0], v[3], r0, r0], [v[2], v[1], r1, r1]]
      for (const face of faces) {
        const [a, z, y] = face.map((p) => new THREE.Vector3(...(p as [number, number, number])))
        const n = z.clone().sub(a).cross(y.clone().sub(a)).normalize()
        put(tile, face, n.toArray(), [[0, 0], [1, 0], [1, 1], [0, 1]], [[0.5, 0.53, 0.56], [0.5, 0.53, 0.56], [0.58, 0.61, 0.64], [0.58, 0.61, 0.64]])
      }
      if (near) for (let k = 0; k < 4; k++) {
        const f = 0.2 + k * 0.2
        parts.chimney.m.push(new THREE.Matrix4().compose(new THREE.Vector3(r0[0] + (r1[0] - r0[0]) * f, top + half * 0.3 + 0.5, r0[2] + (r1[2] - r0[2]) * f), new THREE.Quaternion(), new THREE.Vector3(0.8, 1.8, 0.8)))
        parts.chimney.c.push(new THREE.Color(0xc4c6c6))
      }
    } else {
      const s2 = (soup[tile] ??= { p: [], n: [], t: [], c: [] })
      const pos = roof.getAttribute('position')
      for (let k = 0; k < pos.count; k++) {
        s2.p.push(pos.getX(k), top - 0.02, -pos.getY(k))
        s2.n.push(0, 1, 0)
        s2.t.push(0, 0)
        s2.c.push(0.2, 0.19, 0.19)
      }
      if (b.levels >= 8 && near) {
        parts.chimney.m.push(new THREE.Matrix4().compose(new THREE.Vector3(cx, top + 1.5, cz), new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(b.pts[1][0] - b.pts[0][0], b.pts[1][1] - b.pts[0][1])), new THREE.Vector3(5, 3, 7)))
        parts.chimney.c.push(new THREE.Color(0xa38f78))
      }
    }
    if (near) world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(vertices), new Uint32Array(indices)))

  }

  const roofing = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide })
  for (const tile of Object.values(soup)) addSoup(scene, tile, roofing)

  const canvas = document.createElement('canvas')
  canvas.width = SHEET
  canvas.height = (pen.row + 1) * 144
  const sheet = canvas.getContext('2d')!
  for (const { board, print, x, y } of signs) {
    for (const gap of [16, 12, 8, 4, 0]) sheet.drawImage(print, x - gap, y - gap, print.width + gap * 2, 112 + gap * 2)
    const uv = board.getAttribute('uv')
    for (let v = 0; v < 24; v++) uv.setXY(v, (x + uv.getX(v) * print.width) / SHEET, 1 - (y + (1 - uv.getY(v)) * 112) / canvas.height)
    print.width = print.height = 0
  }
  const face = new THREE.CanvasTexture(canvas)
  face.colorSpace = THREE.SRGBColorSpace
  face.anisotropy = 16
  scene.add(new THREE.Mesh(mergeGeometries(signs.map(({ board }) => board)), new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: LOOK.homes ? 0.42 : 0.2, roughness: 0.4 })))

  const plate = document.createElement('canvas')
  plate.width = 1024
  plate.height = 384
  const ink = plate.getContext('2d')!
  ink.fillStyle = '#14161a'
  ink.fillRect(0, 0, 1024, 384)
  ink.fillStyle = '#e9bd17'
  ink.fillRect(12, 12, 1000, 360)
  ink.fillStyle = ink.strokeStyle = '#14161a'
  ink.lineJoin = 'round'
  ink.lineWidth = 24
  ink.beginPath()
  for (const [x, y] of [[196, 54], [356, 326], [36, 326]]) ink.lineTo(x, y)
  ink.closePath()
  ink.stroke()
  ink.beginPath()
  for (const [x, y] of [[214, 122], [150, 230], [190, 230], [176, 304], [244, 200], [202, 200]]) ink.lineTo(x, y)
  ink.fill()
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.font = '600 124px Oswald'
  for (const [line, y] of [['ВЫСОКОЕ', 122], ['НАПРЯЖЕНИЕ', 268]] as const) ink.fillText(line, 684, y, 600)
  const danger = new THREE.CanvasTexture(plate)
  danger.colorSpace = THREE.SRGBColorSpace
  danger.anisotropy = 8
  const tin = new THREE.MeshStandardMaterial({ map: danger, roughness: 0.5 })
  tin.defines!.CLEAN = ''
  scene.add(new THREE.Mesh(mergeGeometries(warnings), tin))

  for (const [name, { shape, look, size, reach, shadow }] of Object.entries(KIT)) {
    const tiles = new Map<string, number[]>()
    parts[name].m.forEach((m, i) => {
      const key = `${Math.floor(m.elements[12] / size)},${Math.floor(m.elements[14] / size)}`
      if (!tiles.has(key)) tiles.set(key, [])
      tiles.get(key)!.push(i)
    })
    const geometry = shape()
    for (const list of tiles.values()) {
      const mesh = new THREE.InstancedMesh(geometry, look, list.length)
      list.forEach((from, i) => {
        mesh.setMatrixAt(i, parts[name].m[from])
        mesh.setColorAt(i, parts[name].c[from])
      })
      mesh.castShadow = shadow
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      mesh.userData.reach = reach
      scene.add(mesh)
    }
  }
}

function addSoup(scene: THREE.Scene, s: { p: number[]; n: number[]; t: number[]; c: number[] }, material: THREE.Material) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(s.t, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3))
  const mesh = new THREE.Mesh(g, material)
  mesh.castShadow = mesh.receiveShadow = true
  scene.add(mesh)
}
