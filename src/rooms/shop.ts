import * as THREE from 'three'
import { say } from '../actions'
import { hiss, Kit, note, picture, print, rng, Sheet, tone, type Ink, type Rect, type XYZ } from './kit'
import { Mirror } from './light'
import type { Plan } from './plan'
import { act, chat, night, person, plaster, tiles } from './stuff'

type Kind = 'box' | 'bottle' | 'can' | 'pack' | 'jar'
type Goods = { kind: Kind; size: XYZ; c: number; cap?: number; art: Rect }
const H = 3.4

export const shop = (origin: THREE.Vector3): Plan => ({
  key: 'shop',
  room: { name: 'магазин на Грибоедова', door: [599.97, -113.83], face: 0.35, yaw: 0, step: -5.83 },
  origin,
  entry: [5.6, 0, 1.3],
  low: [-8.3, -0.2, -0.4],
  high: [8.3, 3.64, 14.36],
  cell: 0.48,
  voxel: 0.13,
  bright: 1.1,
  zones: [{ low: [-8, 0, 0], high: [8, H, 14], eye: [0.5, 1.9, 4.6] }],
  build,
})

function build(kit: Kit) {
  const paint = kit.paint(0.5)
  const gloss = kit.paint(0.2)
  const matte = kit.paint(0.9)
  const steel = kit.paint(0.3, 0.85)
  const film = kit.paint(0.32)
  const wall = kit.cloth(plaster('#e8e6df', 0.15), 3, 0.85)
  const floor = kit.cloth(tiles(4, ['#b9b4a8', '#b2ada1', '#bfbaae'], '#77726a', { size: 1024, dirt: 0.1, gap: 3, pattern: (x, y) => (x * 7 + y * 5) % 3 }), 2.4, 0.2)
  floor.userData.mirror = new Mirror(floor, kit.origin.clone(), new THREE.Vector3(0, 1, 0), 0.5, 0, 11)

  kit.slab(floor, [-8, 8], [-0.2, 0], [0, 14])
  kit.slab(matte, [-8.2, 8.2], [H, H + 0.2], [-0.2, 14.2], { c: 0x5b5e60 })
  kit.slab(wall, [-8.2, -8], [0, H], [-0.2, 14.2])
  kit.slab(wall, [8, 8.2], [0, H], [-0.2, 14.2])
  kit.slab(wall, [-8, 8], [0, H], [14, 14.2])
  kit.solid([0, 0, -0.1], [16, H, 0.16])
  kit.panel(kit.screen(night(), 0.9, 0.3), [0, 2, -2.2], 26, 11)
  const pane = new THREE.MeshStandardMaterial({ color: 0x8fa3a8, roughness: 0.03, transparent: true, opacity: 0.15, depthWrite: false, vertexColors: true })
  kit.panel(pane, [0, 1.5, -0.05], 16, 3)
  kit.box(wall, [0, 2.9, -0.1], [16, 0.5, 0.18])
  for (let k = 0; k <= 10; k++) kit.box(paint, [-8 + k * 1.6, 0, -0.05], [0.07, 2.9, 0.1], { c: 0x3a3d40, b: 0.008 })
  kit.box(paint, [-1.6, 0, -0.05], [12.8, 0.35, 0.12], { c: 0x3a3d40 })
  kit.box(paint, [5.6, 2.25, -0.04], [3.2, 0.09, 0.14], { c: 0x3a3d40 })
  for (const x of [5.2, 6]) kit.rod(steel, [x, 0.9, 0.06], [x, 1.5, 0.06], 0.014, 0xc8ccd0)
  kit.box(paint, [5.6, 2.34, 0.12], [1.9, 0.26, 0.24], { c: 0xe6e8e8, b: 0.03 })
  for (let k = 0; k < 12; k++) kit.box(matte, [4.8 + k * 0.145, 2.335, 0.12], [0.1, 0.012, 0.18], { c: 0x2a2c2e })
  kit.box(matte, [5.6, 0.001, 1], [2.4, 0.018, 1.7], { c: 0x2a2c30, b: 0.006 })

  for (let x = -7.2; x <= 7.3; x += 1.2) kit.box(paint, [x, H - 0.1, 7], [0.03, 0.05, 14], { c: 0x74787a })
  for (let z = 1; z < 14; z += 1.6) kit.box(paint, [0, H - 0.1, z], [16, 0.05, 0.03], { c: 0x74787a })
  for (const [x, w] of [[-6.8, 0.36], [6.8, 0.28]]) kit.add(steel, new THREE.CylinderGeometry(w / 2, w / 2, 14, 18).rotateX(Math.PI / 2), [x, H - 0.24, 7], { c: 0xb0b4b6 })
  for (const x of [-6.4, -3.0, 0.4, 3.9, 6.9]) for (let z = 1.5; z < 13.6; z += 2.05) {
    kit.box(paint, [x, 2.93, z + 0.9], [0.15, 0.06, 1.86], { c: 0xe8eaea, b: 0.01 })
    kit.box(kit.glow(2.6, 4.6), [x, 2.915, z + 0.9], [0.11, 0.02, 1.8], { c: 0xf6f8ff })
    for (const d of [0.15, 1.65]) kit.rod(steel, [x, 2.98, z + d], [x, H, z + d], 0.004, 0x9a9ea0, 4)
  }

  const sheet = new Sheet(2048, 1545)
  const rnd = rng(812)
  const label = (kind: Kind, size: XYZ, name: string, brand: string, back: string, ink: string, motif: (g: Ink, w: number, h: number) => void, cap?: number): Goods => {
    const [w, h] = kind === 'box' || kind === 'pack' ? [150, Math.round(Math.min(230, Math.max(100, (150 * size[1]) / size[0])))] : [220, 130]
    const art = sheet.draw(w, h, (g) => {
      const fade = g.createLinearGradient(0, 0, 0, h)
      fade.addColorStop(0, back)
      fade.addColorStop(1, new THREE.Color(back).multiplyScalar(0.72).getStyle())
      g.fillStyle = fade
      g.fillRect(0, 0, w, h)
      g.save()
      g.translate(w / 2, h * 0.68)
      g.scale(Math.min(w, h) / 150, Math.min(w, h) / 150)
      motif(g, 100, 100)
      g.restore()
      g.fillStyle = ink
      g.fillRect(0, h * 0.07, w, h * 0.15)
      print(g, brand, w / 2, h * 0.15, h * 0.1, back, { fit: w * 0.86, weight: 800 })
      print(g, name, w / 2, h * 0.35, h * 0.17, ink, { fit: w * 0.9, weight: 800, font: 'Oswald, "Arial Narrow", sans-serif' })
      print(g, ['450 г', '900 г', '1 л', 'ГОСТ', '0,5 л'][Math.floor(rnd() * 5)], w * 0.85, h * 0.93, h * 0.07, ink, { weight: 600 })
      if (kind === 'pack') {
        const shine = g.createLinearGradient(0, 0, w, 0)
        for (const [k, a] of [[0, 0.3], [0.2, 0], [0.32, 0.28], [0.45, 0], [0.85, 0.16], [1, 0]]) shine.addColorStop(k, `rgba(255,255,255,${a})`)
        g.fillStyle = shine
        g.fillRect(0, 0, w, h)
      }
    })
    return { kind, size, c: new THREE.Color(back).getHex(), cap, art }
  }
  const dots = (colors: string[], n = 14, r = 9) => (g: Ink) => {
    for (let k = 0; k < n; k++) {
      g.fillStyle = colors[k % colors.length]
      g.beginPath()
      g.ellipse((rnd() - 0.5) * 100, (rnd() - 0.5) * 50, r * (0.7 + rnd() * 0.6), r * (0.6 + rnd() * 0.5), rnd() * 3, 0, 7)
      g.fill()
    }
  }
  const hills = (a: string, b: string) => (g: Ink) => {
    g.fillStyle = a
    g.beginPath()
    g.moveTo(-90, 40)
    for (const [x, y] of [[-60, -10], [-30, 14], [0, -30], [34, 8], [60, -14], [90, 40]]) g.lineTo(x, y)
    g.fill()
    g.fillStyle = b
    g.beginPath()
    g.ellipse(0, 40, 90, 20, 0, 0, 7)
    g.fill()
  }
  const cow = (g: Ink) => {
    g.fillStyle = '#fff'
    g.beginPath()
    g.ellipse(0, 4, 34, 28, 0, 0, 7)
    g.fill()
    g.fillStyle = '#26282c'
    for (const [x, y, r] of [[-22, -12, 10], [20, 8, 8]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
    g.fillStyle = '#eab0a4'
    g.beginPath()
    g.ellipse(0, 18, 20, 11, 0, 0, 7)
    g.fill()
    g.fillStyle = '#26282c'
    for (const x of [-9, 9]) { g.beginPath(); g.arc(x, -4, 3.4, 0, 7); g.arc(x * 0.7, 18, 2.4, 0, 7); g.fill() }
  }
  const cup = (g: Ink) => {
    g.fillStyle = '#f6f0e2'
    g.fillRect(-28, -14, 50, 40)
    g.strokeStyle = '#f6f0e2'
    g.lineWidth = 7
    g.beginPath()
    g.arc(26, 4, 12, -1.5, 1.5)
    g.stroke()
    g.fillStyle = '#5a2a10'
    g.fillRect(-24, -12, 42, 8)
    g.lineWidth = 4
    g.strokeStyle = 'rgba(255,255,255,.6)'
    for (const x of [-14, 0, 14]) { g.beginPath(); g.moveTo(x, -20); g.bezierCurveTo(x + 8, -30, x - 8, -36, x, -46); g.stroke() }
  }
  const wheat = (g: Ink) => {
    g.strokeStyle = g.fillStyle = '#c98a1e'
    g.lineWidth = 3
    for (const a of [-0.5, 0, 0.5]) {
      g.save()
      g.rotate(a)
      g.beginPath()
      g.moveTo(0, 40)
      g.lineTo(0, -30)
      g.stroke()
      for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 6, -30 + k * 9, 4, 8, s * 0.5, 0, 7); g.fill() }
      g.restore()
    }
  }
  const star = (c: string) => (g: Ink) => {
    g.fillStyle = c
    g.beginPath()
    for (let k = 0; k < 10; k++) g.lineTo(Math.sin(k * 0.628) * (k % 2 ? 16 : 38), -Math.cos(k * 0.628) * (k % 2 ? 16 : 38))
    g.fill()
  }
  const P: XYZ = [0.13, 0.2, 0.08]
  const goods: Record<string, Goods[]> = {
    grain: [
      label('pack', P, 'ГРЕЧКА', 'КРУПА УРАЛА', '#8a4a22', '#ffe9c0', dots(['#5a2c12', '#c08a5a'], 30, 6)),
      label('pack', P, 'РИС', 'КРУПА УРАЛА', '#2a6a9a', '#ffffff', dots(['#f6f4ea', '#e0dccc'], 30, 6)),
      label('pack', P, 'ПШЕНО', 'КРУПА УРАЛА', '#d89a1e', '#4a1f0a', dots(['#ffe07a', '#f0b83a'], 34, 5)),
      label('pack', [0.12, 0.25, 0.07], 'РОЖКИ', 'ТРУБНЫЙ', '#c8261e', '#fff2c8', dots(['#f0c050', '#e0a830'], 18, 9)),
      label('pack', [0.12, 0.25, 0.07], 'СПИРАЛИ', 'ТРУБНЫЙ', '#1f5a3a', '#fff2c8', dots(['#f0c050', '#e0a830'], 18, 9)),
      label('box', [0.11, 0.2, 0.08], 'МУКА', 'ИСЕТСКАЯ', '#f0e8d4', '#1f3f7a', wheat),
      label('box', [0.13, 0.15, 0.07], 'САХАР', 'СЛАДКОВО', '#f2f4f8', '#c8261e', star('#5aa0d8')),
      label('box', [0.1, 0.14, 0.06], 'СОЛЬ', 'КРУТАЯ', '#1f4a8a', '#ffffff', hills('#ffffff', '#c8dcf0')),
      label('box', [0.16, 0.22, 0.07], 'ХЛОПЬЯ', 'ГЕРКУЛЕС С ХИММАША', '#e8b83a', '#7a1a14', wheat),
    ],
    sweet: [
      label('box', [0.2, 0.13, 0.06], 'ПЕЧЕНЬЕ', 'К ЧАЮ', '#c8782a', '#fff4d8', dots(['#e8b878', '#a85a1e'], 9, 15)),
      label('pack', [0.18, 0.2, 0.06], 'ПРЯНИКИ', 'БАБА ВАЛЯ', '#a8262a', '#ffe8b0', dots(['#d89a5a', '#f6ead0'], 9, 15)),
      label('box', [0.17, 0.08, 0.03], 'ШОКОЛАД', 'УРАЛОЧКА', '#5a1f7a', '#ffd98a', star('#ffd98a')),
      label('box', [0.17, 0.08, 0.03], 'ГОРЬКИЙ', 'УРАЛОЧКА', '#2a1410', '#e0b060', star('#a86a2a')),
      label('box', [0.24, 0.16, 0.05], 'КОНФЕТЫ', 'ОГНИ ЦЕХА', '#8a1420', '#ffe0a0', dots(['#e0a02a', '#ffffff', '#3a6ab0'], 14, 9)),
      label('pack', [0.16, 0.22, 0.06], 'СУШКИ', 'БАРАНКА', '#e8c86a', '#7a2a10', dots(['#a8622a'], 14, 9)),
      label('box', [0.15, 0.09, 0.07], 'ЧАЙ', 'СО СЛОНОМ', '#e0a02a', '#3a1a08', cup),
      label('box', [0.15, 0.09, 0.07], 'ЧАЙ', 'ВЕЧЕРНЯЯ СМЕНА', '#1f5a34', '#ffe9a8', cup),
      label('jar', [0.09, 0.13, 0.09], 'КОФЕ', 'ПЕРВАЯ СМЕНА', '#7a2a14', '#ffe0b0', cup, 0x2a1208),
    ],
    cans: [
      label('can', [0.085, 0.1, 0.085], 'ГОРОШЕК', 'ДЛЯ ОЛИВЬЕ', '#2f8a34', '#ffffff', dots(['#a0d84a', '#78b82e'], 22, 9)),
      label('can', [0.085, 0.1, 0.085], 'КУКУРУЗА', 'ДЛЯ ОЛИВЬЕ', '#e8b01e', '#1f4a24', dots(['#ffe05a', '#f6c82a'], 22, 8)),
      label('can', [0.1, 0.075, 0.1], 'ТУШЁНКА', 'ГОСТ И ТОЧКА', '#b8a888', '#7a1612', cow),
      label('can', [0.085, 0.09, 0.085], 'СГУЩЁНКА', 'ТА САМАЯ', '#e8eef4', '#1f5aa0', hills('#5a9ad8', '#1f5aa0')),
      label('can', [0.1, 0.05, 0.1], 'ШПРОТЫ', 'БАЛТИКА', '#17191e', '#e8c050', dots(['#c8963a'], 8, 12)),
      label('can', [0.1, 0.055, 0.1], 'САЙРА', 'ОКЕАН', '#1f5a9a', '#ffffff', dots(['#c8dcf0', '#8ab0d8'], 10, 11)),
      label('jar', [0.1, 0.19, 0.1], 'ОГУРЦЫ', 'КАК У ТЁЩИ', '#3a5a1e', '#fff8d8', dots(['#8ab83a', '#5a8a24'], 9, 14), 0x2f7a34),
      label('jar', [0.09, 0.15, 0.09], 'ТОМАТЫ', 'КАК У ТЁЩИ', '#b82a16', '#fff0d0', dots(['#ff6a3a', '#e8321e'], 9, 14), 0xc8a02a),
      label('pack', [0.1, 0.17, 0.05], 'МАЙОНЕЗ', 'ПРОВАНСАЛЬ', '#f4ecc8', '#1f6a34', star('#e8c02a')),
      label('bottle', [0.075, 0.24, 0.075], 'КЕТЧУП', 'ШАШЛЫЧНЫЙ', '#b81a12', '#fff0c8', dots(['#ff5a3a'], 6, 14), 0xf0f0ee),
      label('bottle', [0.085, 0.28, 0.085], 'МАСЛО', 'СЕМЕЧКА', '#e8b82a', '#5a3208', star('#f6e07a'), 0xe8c02a),
    ],
    drink: [
      label('bottle', [0.095, 0.33, 0.095], 'КОЛОКОЛА', 'ЗВОНКАЯ', '#5a1410', '#ffffff', dots(['#c86a4a'], 10, 5), 0xc81a1a),
      label('bottle', [0.095, 0.33, 0.095], 'ТАРХУН', 'УРАЛЬСКИЙ', '#1f8a3a', '#ffffff', dots(['#a8f078'], 10, 6), 0xe8e8e0),
      label('bottle', [0.095, 0.33, 0.095], 'ДЮШЕС', 'УРАЛЬСКИЙ', '#d8a02a', '#5a2a08', dots(['#fff0a0'], 8, 9), 0xe0a020),
      label('bottle', [0.095, 0.33, 0.095], 'ВОДА', 'ИСТОК', '#5ab0e0', '#0f2f6a', hills('#ffffff', '#c8e8f8'), 0x2a6ac8),
      label('box', [0.095, 0.24, 0.065], 'СОК', 'ЯБЛОЧНЫЙ', '#4a9a2a', '#ffffff', dots(['#e83a2a', '#a8d83a'], 5, 19)),
      label('box', [0.095, 0.24, 0.065], 'СОК', 'ТОМАТНЫЙ', '#c82a1a', '#ffffff', dots(['#ff7a4a'], 5, 19)),
      label('bottle', [0.068, 0.24, 0.068], 'КВАС', 'ЗАВОДСКОЙ', '#6a3410', '#ffe0a0', wheat, 0xc89a2a),
      label('bottle', [0.068, 0.24, 0.068], 'ЛИМОНАД', 'БУРАТИНКА', '#e8c82a', '#c8261e', star('#fff8c0'), 0xc8261e),
    ],
    milk: [
      label('box', [0.075, 0.23, 0.075], 'МОЛОКО', 'ЗОРЬКА', '#e8f0f8', '#1f5ab0', cow),
      label('box', [0.075, 0.23, 0.075], 'КЕФИР', 'ЗОРЬКА', '#e0f0e0', '#1f7a3a', cow),
      label('bottle', [0.085, 0.24, 0.085], 'РЯЖЕНКА', 'ДОМИК', '#f0dcb8', '#8a4a14', cow, 0xc87a2a),
      label('can', [0.095, 0.1, 0.095], 'СМЕТАНА', 'ЗОРЬКА', '#f4f6fa', '#c8322a', cow),
      label('box', [0.12, 0.05, 0.08], 'ТВОРОГ', 'ДОМИК', '#dcecf8', '#2a4a9a', hills('#ffffff', '#5ab05a')),
      label('box', [0.12, 0.045, 0.08], 'МАСЛО', 'СЛИВОЧНОЕ', '#f0d050', '#1f4a8a', cow),
      label('can', [0.07, 0.085, 0.07], 'ЙОГУРТ', 'ВИШНЯ', '#e86a8a', '#ffffff', dots(['#a81a3a'], 6, 15)),
      label('can', [0.07, 0.085, 0.07], 'ЙОГУРТ', 'ПЕРСИК', '#f0a84a', '#ffffff', dots(['#ffd88a', '#e87a2a'], 6, 15)),
    ],
    chem: [
      label('box', [0.18, 0.23, 0.07], 'ПОРОШОК', 'СНЕЖИНКА', '#2a7ac8', '#ffffff', star('#ffffff')),
      label('bottle', [0.085, 0.25, 0.085], 'ДЛЯ ПОСУДЫ', 'БЛЕСК', '#3ab05a', '#ffffff', star('#e8f86a'), 0xf0f0f0),
      label('box', [0.2, 0.11, 0.1], 'САЛФЕТКИ', 'ЛАПКА', '#f0b0c8', '#8a1f5a', star('#ffffff')),
      label('pack', [0.22, 0.2, 0.11], 'БУМАГА', 'МЯГКИЙ ЗНАК', '#dce8f4', '#2a5a9a', dots(['#ffffff', '#b8d0ea'], 8, 15)),
    ],
    chips: [
      label('pack', [0.18, 0.25, 0.07], 'ЧИПСЫ', 'ХРУСТ', '#c8281a', '#ffe85a', dots(['#ffd05a', '#e8a82a'], 8, 17)),
      label('pack', [0.18, 0.25, 0.07], 'ЧИПСЫ', 'С УКРОПОМ', '#2a8a3a', '#fff8c0', dots(['#ffd05a', '#e8a82a'], 8, 17)),
      label('pack', [0.13, 0.19, 0.05], 'СУХАРИКИ', 'ТРИ КОРКИ', '#4a2410', '#ffc84a', dots(['#d8923a', '#a8621e'], 14, 9)),
      label('pack', [0.13, 0.19, 0.05], 'СЕМЕЧКИ', 'НА ЛАВОЧКЕ', '#17191c', '#ffd03a', dots(['#e8e0d0', '#3a3a3c'], 24, 6)),
    ],
  }
  const sign = (text: string, w: number, h: number, back: string, ink: string, font = 'Oswald, "Arial Narrow", sans-serif') => sheet.draw(w, h, (g) => {
    g.fillStyle = back
    g.fillRect(0, 0, w, h)
    print(g, text, w / 2, h / 2 + 2, h * 0.6, ink, { fit: w * 0.88, font, weight: 600 })
  })
  const tag = [0, 1].map((n) => sheet.draw(600, 34, (g, w, h) => {
    g.fillStyle = '#c9ccce'
    g.fillRect(0, 0, w, h)
    for (let k = 0; k < 8; k++) {
      const promo = (k + n) % 4 === 1
      g.fillStyle = promo ? '#ffd21e' : '#fbfaf4'
      g.fillRect(k * 75 + 8, 2, 58, 30)
      print(g, `${29 + ((k * 47 + n * 83) % 260)}`, k * 75 + 32, 19, 23, promo ? '#c8141a' : '#17191c', { weight: 800, fit: 36 })
      print(g, '99', k * 75 + 57, 13, 11, promo ? '#c8141a' : '#17191c', { weight: 800 })
      g.fillStyle = '#555'
      g.fillRect(k * 75 + 12, 5, 28, 1.5)
    }
  }))
  const heads = ['КРУПЫ · МАКАРОНЫ', 'ЧАЙ · СЛАДОСТИ', 'КОНСЕРВЫ · СОУСЫ', 'НАПИТКИ', 'ДЛЯ ДОМА', 'ЗАКУСКИ'].map((t) => sign(t, 330, 52, '#2f8a34', '#ffffff'))
  const boards = ['МОЛОЧНЫЕ ПРОДУКТЫ', 'ОВОЩИ И ФРУКТЫ', 'НАПИТКИ', 'ГОРЯЧИЙ ХЛЕБ'].map((t, k) => sign(t, 480, 70, ['#2a6ab0', '#2f8a34', '#1f4a7a', '#a8601e'][k], '#ffffff'))
  const desk = ['КАССА 1', 'КАССА 2'].map((t) => sign(t, 150, 60, '#c8281a', '#ffffff'))
  const sale = sheet.draw(300, 200, (g, w, h) => {
    g.fillStyle = '#ffd21e'
    g.fillRect(0, 0, w, h)
    print(g, 'НОВОГОДНЯЯ ЦЕНА', w / 2, 32, 30, '#c8141a', { fit: w - 24, weight: 800 })
    print(g, '129', w / 2 - 20, 108, 110, '#c8141a', { weight: 800 })
    print(g, '99', w / 2 + 90, 80, 42, '#c8141a', { weight: 800 })
    print(g, 'мандарины, кг. Одну штуку — попробовать', w / 2, 178, 17, '#3a2a08', { fit: w - 20 })
  })
  const advert = sheet.draw(300, 200, (g, w, h) => {
    g.fillStyle = '#fbfaf4'
    g.fillRect(0, 0, w, h)
    print(g, 'ТРЕБУЕТСЯ', w / 2, 40, 40, '#c8141a', { weight: 800 })
    print(g, 'продавец с чувством юмора', w / 2, 84, 22, '#22262a', { fit: w - 30 })
    print(g, 'и грузчик без него', w / 2, 114, 22, '#22262a', { fit: w - 30 })
    print(g, 'График: 2/2, как повезёт', w / 2, 160, 19, '#22262a', { weight: 500 })
  })
  const till = sheet.draw(200, 130, (g, w, h) => {
    g.fillStyle = '#0c2a4a'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#e8f0f8'
    g.fillRect(8, 8, 110, 114)
    for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? '#c8d4e0' : '#ffffff'; g.fillRect(10, 12 + k * 13, 106, 12) }
    for (let k = 0; k < 9; k++) { g.fillStyle = ['#2f8a34', '#c8281a', '#d8a02a'][k % 3]; g.fillRect(126 + (k % 3) * 24, 10 + Math.floor(k / 3) * 24, 20, 20) }
    print(g, '412,90', 160, 104, 26, '#8aff9a', { weight: 800 })
  })
  const art = kit.art(sheet.texture(), { roughness: 0.38 })

  art.userData.flat = true
  const brick = new THREE.BoxGeometry(1, 1, 1)
  const pouch = (() => {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 4, 1)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const round = Math.sqrt(Math.max(0, 1 - (y * 2) ** 4)) * 0.92 + 0.08
      p.setXYZ(i, x * (1 - 0.06 * (1 - Math.abs(y * 2) ** 3)), y, z * round * (1 - 0.35 * (x * 2) ** 4))
    }
    g.computeVertexNormals()
    return g
  })()
  const sleeve = new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true, -Math.PI / 2, Math.PI)
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
  const flask = new THREE.LatheGeometry(([[0, 0], [0.46, 0], [0.5, 0.04], [0.5, 0.58], [0.4, 0.72], [0.19, 0.86], [0.18, 0.93]] as [number, number][]).map(([r, y]) => new THREE.Vector2(r, y)), 10)
  const put = (item: Goods, x: number, y: number, z: number, turn = 0) => {
    const [w, h, d] = item.size
    if (item.kind === 'box') kit.add(art, brick, [x, y + h / 2, z], { uv: item.art, scale: [w, h, d], turn })
    else if (item.kind === 'pack') kit.add(art, pouch, [x, y + h / 2, z], { uv: item.art, scale: [w, h, d], turn })
    else if (item.kind === 'can') {
      kit.add(steel, drum, [x, y + h / 2, z], { scale: [w * 0.97, h, w * 0.97], c: 0xc8ccd0, turn })
      kit.add(art, sleeve, [x, y + h / 2, z], { uv: item.art, scale: [w, h * 0.9, w], turn })
    } else {
      const jar = item.kind === 'jar'
      kit.add(gloss, jar ? drum : flask, [x, y + (jar ? h * 0.44 : 0), z], { scale: jar ? [w, h * 0.88, w] : [w, h, w], c: item.c, turn })
      kit.add(film, drum, [x, y + h * (jar ? 0.94 : 0.95), z], { scale: jar ? [w * 0.92, h * 0.12, w * 0.92] : [w * 0.42, h * 0.1, w * 0.42], c: item.cap ?? 0xffffff })
      kit.add(art, sleeve, [x, y + h * (jar ? 0.42 : 0.34), z], { uv: item.art, scale: [w * 1.02, h * (jar ? 0.56 : 0.36), w * 1.02], turn })
    }
  }
  const row = (list: Goods[], x0: number, x1: number, y: number, z: number, room: number) => {
    let k = Math.floor(kit.roll() * list.length)
    for (let x = x0; x < x1 - 0.05;) {
      const item = list[k++ % list.length]
      const [w, h, d] = item.size
      const facings = 3 + Math.floor(kit.roll() * 3)
      for (let f = 0; f < facings && x + w < x1; f++, x += w + 0.008) {
        if (kit.roll() < 0.05) continue
        const back = kit.roll() < 0.12 ? d * 0.9 : 0
        put(item, x + w / 2, y, z - d / 2 - back, (kit.roll() - 0.5) * 0.1)
        if (h * 2 < room) put(item, x + w / 2, y + h, z - d / 2 - back, (kit.roll() - 0.5) * 0.12)
        if (h * 3 < room) put(item, x + w / 2, y + h * 2, z - d / 2 - back, (kit.roll() - 0.5) * 0.14)
      }
      x += 0.015
    }
  }
  const edge = (x: number, y: number, z: number, w: number) => {
    for (let k = 0; k < Math.round(w / 0.75); k++) kit.panel(art, [x - w / 2 + (k + 0.5) * (w / Math.round(w / 0.75)), y, z], w / Math.round(w / 0.75), 0.042, { uv: tag[k % 2] })
  }
  const LEVELS = [0.14, 0.5, 0.84, 1.18, 1.5]
  const rack = (x: number, z: number, turn: number, w: number, lists: Goods[][], head?: Rect) => kit.at(x, 0, z, turn, () => {
    kit.box(paint, [0, 0, -0.42], [w, 1.86, 0.03], { c: 0xb8bcbe })
    kit.box(paint, [0, 0, -0.2], [w, 0.12, 0.4], { c: 0x9a9ea2 })
    LEVELS.forEach((y, k) => {
      const d = k ? 0.36 : 0.42
      kit.box(paint, [0, y - 0.022, -0.42 + d / 2], [w, 0.02, d], { c: 0xdcdfe0 })
      edge(0, y - 0.012, -0.42 + d + 0.004, w)
      row(lists[k % lists.length], -w / 2 + 0.03, w / 2 - 0.03, y, -0.42 + d - 0.02, k === 4 ? 0.3 : 0.32)
    })
    if (head) {
      kit.box(paint, [0, 1.86, -0.405], [w, 0.26, 0.04], { c: 0x2f8a34 })
      kit.panel(art, [0, 1.99, -0.382], 1.5, 0.236, { uv: head })
    }
  })
  const { grain, sweet, cans, drink, milk, chem, chips } = goods
  const island = (x: number, a: Goods[][], b: Goods[][], heads2: [Rect, Rect]) => {
    const [z0, z1] = [5.4, 11]
    rack(x - 0.42, (z0 + z1) / 2, -Math.PI / 2, z1 - z0, a, heads2[0])
    rack(x + 0.42, (z0 + z1) / 2, Math.PI / 2, z1 - z0, b, heads2[1])
    kit.solid([x, 0, (z0 + z1) / 2], [0.86, 2, z1 - z0])
    for (const z of [z0 - 0.02, z1 + 0.02]) kit.box(paint, [x, 0, z], [0.86, 1.86, 0.03], { c: 0xb8bcbe })
  }
  island(-4.4, [cans, cans, cans, cans, cans], [grain, grain, grain, grain, grain], [heads[2], heads[0]])
  island(-1.2, [sweet, sweet, sweet, sweet, sweet], [chips, chips, chips, sweet, sweet], [heads[1], heads[5]])
  island(2.0, [drink, drink, drink, drink, drink], [chem, chem, chem, chem, chem], [heads[3], heads[4]])
  for (const [x, list, c] of [[-4.4, [cans[0], cans[1]], 0], [-1.2, [sweet[4], sweet[2]], 1], [2, [drink[0], drink[1]], 2]] as [number, Goods[], number][]) kit.at(x, 0, 5.36, Math.PI, () => {
    kit.box(matte, [0, 0, 0.26], [0.95, 0.15, 0.5], { c: 0xa87a4a })
    kit.solid([0, 0, 0.26], [0.95, 1.2, 0.5])
    for (let y = 0, at = 0.15; y < 5 && at < 1.2; y++) {
      const item = list[y % 2]
      const n = Math.floor(0.9 / (item.size[0] + 0.006))
      for (let k = 0; k < n; k++) for (const z of [0.42, 0.28]) put(item, (k - (n - 1) / 2) * (item.size[0] + 0.006), at, z)
      at += item.size[1]
    }
    kit.box(paint, [0, 1.42, 0.03], [0.62, 0.42, 0.02], { c: 0xffd21e })
    if (c === 0) kit.panel(art, [0, 1.63, 0.045], 0.6, 0.4, { uv: sale })
    else kit.panel(art, [0, 1.63, 0.045], 0.6, 0.12, { uv: heads[c === 1 ? 1 : 3] })
  })

  const cold = kit.glow(2.4, 3)
  kit.at(-1.6, 0, 14, Math.PI, () => {
    const W = 9.2
    kit.solid([0, 0, 0.45], [W, 2.1, 0.86])
    kit.box(gloss, [0, 0, 0.45], [W, 0.36, 0.88], { c: 0x2a2d30, b: 0.02 })
    kit.box(paint, [0, 0.36, 0.04], [W, 1.7, 0.06], { c: 0xe8ecee })
    kit.box(gloss, [0, 2.02, 0.36], [W, 0.3, 0.7], { c: 0x2a6ab0, b: 0.03 })
    kit.box(cold, [0, 2.0, 0.6], [W - 0.1, 0.018, 0.05], { c: 0xe8f4ff })
    for (const s of [-1, 1]) kit.box(gloss, [s * (W / 2 + 0.02), 0, 0.43], [0.05, 2.32, 0.88], { c: 0xdfe3e6, b: 0.015 })
    kit.panel(art, [0, 2.17, 0.714], 2.0, 0.27, { uv: boards[0] })
    for (const [k, y] of [0.4, 0.76, 1.1, 1.42, 1.72].entries()) {
      const d = k ? 0.42 : 0.66
      kit.box(paint, [0, y - 0.02, 0.07 + d / 2], [W, 0.018, d], { c: 0xe8ecee })
      if (k) kit.box(cold, [0, y - 0.03, 0.05 + d], [W - 0.1, 0.008, 0.02], { c: 0xe8f4ff })
      edge(0, y - 0.012, 0.074 + d, W)
      row(milk, -W / 2 + 0.05, W / 2 - 0.05, y, 0.05 + d, 0.28)
    }
  })
  act(kit, [-1.6, 0, 12.4], 1.4, 'выбрать молоко посвежее', chat(['Берёшь из глубины. Там стоит такой же хитрый литр, но на день моложе.', 'Корова на пакете смотрит с укором: «Все они сегодняшние».']))

  const glassDoor = new THREE.MeshStandardMaterial({ color: 0xbcd0d8, roughness: 0.04, transparent: true, opacity: 0.12, depthWrite: false, vertexColors: true })
  kit.at(-8, 0, 9, Math.PI / 2, () => {
    const W = 8.4
    kit.solid([0, 0, 0.38], [W, 2.2, 0.74])
    kit.box(gloss, [0, 0, 0.38], [W, 0.24, 0.72], { c: 0x17191c, b: 0.015 })
    kit.box(paint, [0, 0.24, 0.04], [W, 1.86, 0.06], { c: 0xdfe6ea })
    kit.box(gloss, [0, 2.08, 0.38], [W, 0.3, 0.74], { c: 0x1f4a7a, b: 0.02 })
    kit.panel(art, [0, 2.23, 0.752], 2.0, 0.27, { uv: boards[2] })
    for (const y of [0.28, 0.68, 1.06, 1.44]) {
      kit.box(steel, [0, y - 0.014, 0.36], [W, 0.012, 0.56], { c: 0xc8ccd0 })
      edge(0, y - 0.01, 0.645, W)
      row(drink, -W / 2 + 0.06, W / 2 - 0.06, y, 0.62, 0.36)
    }
    for (let k = 0; k <= 12; k++) {
      const x = -W / 2 + k * 0.7
      kit.box(gloss, [x, 0.24, 0.72], [0.05, 1.84, 0.05], { c: 0x17191c, b: 0.008 })
      if (k % 2 === 0) kit.box(cold, [x + (k === 12 ? -0.04 : 0.04), 0.3, 0.66], [0.014, 1.7, 0.02], { c: 0xe8f4ff })
      if (k < 12) kit.rod(steel, [x + (k % 2 ? 0.09 : 0.61), 0.95, 0.775], [x + (k % 2 ? 0.09 : 0.61), 1.4, 0.775], 0.011, 0xc8ccd0)
    }
    kit.panel(glassDoor, [0, 1.16, 0.735], W, 1.8)
  })
  act(kit, [-6.7, 0, 9], 1.4, 'открыть холодильник', () => {
    hiss(0.5, 400, { gain: 0.35, q: 0.7 })
    say('Из холодильника теплее, чем с улицы. Тархун светится, как бутылочное «сними меня с полки».')
  })

  const crate = (x: number, y: number, z: number, w: number, d: number, tilt: number, fill: (roll: () => number, w: number, d: number) => void) => kit.tilt(x, y, z, [tilt, 0, 0], () => {
    kit.box(paint, [0, 0, 0], [w, 0.02, d], { c: 0x2f7a3a })
    for (const s of [-1, 1]) {
      for (const h of [0.02, 0.1]) {
        kit.box(paint, [(s * w) / 2, h, 0], [0.016, 0.06, d], { c: 0x2f8a40 })
        kit.box(paint, [0, h, (s * d) / 2], [w, 0.06, 0.016], { c: 0x2f8a40 })
      }
    }
    fill(kit.roll, w, d)
  })
  const heap = (c: number[], r: number, squash = 1, n = 60, sides = 7) => (roll: () => number, w: number, d: number) => {
    const across = Math.floor((w - 0.02) / (r * 1.95))
    const deep = Math.floor((d - 0.02) / (r * 1.95))
    for (let layer = 0; layer < 2; layer++) for (let a = 0; a < across - layer; a++) for (let b = 0; b < deep - layer; b++) {
      if (n-- < 0 || (layer && roll() < 0.3)) continue
      const at: XYZ = [(a - (across - layer - 1) / 2) * r * 1.98 + (roll() - 0.5) * r * 0.3, 0.05 + r * squash + layer * r * 1.4, (b - (deep - layer - 1) / 2) * r * 1.98 + (roll() - 0.5) * r * 0.3]
      kit.ball(film, at, [r, r * squash, r], c[Math.floor(roll() * c.length)], sides)
    }
  }
  const long = (c: number[], r: number, l: number, n: number, taper = false) => (roll: () => number, w: number, d: number) => {
    for (let k = 0; k < n; k++) {
      const [x, z] = [(roll() - 0.5) * (w - l * 0.7), ((k + 0.5) / n - 0.5) * (d - r * 2)]
      kit.add(film, taper ? new THREE.ConeGeometry(r, l, 8) : new THREE.CapsuleGeometry(r, l, 3, 8), [x, 0.06 + r + (k % 3) * r * 0.9, z], { roll: 1.57 + (roll() - 0.5) * 0.3, turn: (roll() - 0.5) * 0.5, c: c[k % c.length] })
    }
  }
  kit.at(8, 0, 6.6, -Math.PI / 2, () => {
    kit.box(paint, [0, 0, 0.45], [5.4, 0.55, 0.85], { c: 0x4a3a2a })
    kit.solid([0, 0, 0.45], [5.4, 1.1, 0.95])
    kit.box(paint, [0, 0, 0.05], [5.4, 2.2, 0.06], { c: 0x3a5a34 })
    kit.box(paint, [0, 2.2, 0.3], [5.4, 0.34, 0.5], { c: 0x2f8a34, b: 0.03 })
    kit.panel(art, [0, 2.37, 0.554], 2.1, 0.3, { uv: boards[1] })
    kit.box(kit.glow(2.2, 4), [0, 2.19, 0.42], [5.2, 0.02, 0.06], { c: 0xffe8c0 })
    const crop = [
      heap([0xf07a18, 0xf58a20, 0xe86a10], 0.033, 0.86, 150, 7), heap([0xc8241c, 0xd83a24, 0xa81a18], 0.042, 0.9), heap([0x9ac83a, 0x8ab82e, 0xb8d84a], 0.042, 0.9),
      heap([0xf0901e, 0xf09a2a], 0.045, 0.98), heap([0xf0d02a, 0xe8c41e], 0.036, 1), long([0xe8c82a, 0xf0d43a], 0.02, 0.15, 15),
      heap([0xa8845a, 0x9a784e, 0xb89468], 0.04, 0.75, 130, 7), long([0xe8701e, 0xe0641a], 0.022, 0.2, 18, true), heap([0xb8742a, 0xc8843a, 0xa8641e], 0.036, 0.9, 130),
      heap([0xd8261a, 0xe03a20], 0.038, 0.85), long([0x3a7a24, 0x2f6a1e], 0.022, 0.16, 16), heap([0xc8d8a0, 0xb8cc8a], 0.1, 0.85, 12, 14),
      heap([0x7a1a3a, 0x8a2044], 0.045, 0.85), heap([0xf07a18, 0xf58a20], 0.033, 0.86, 150, 7),
    ]
    for (let k = 0; k < 7; k++) {
      crate(-2.3 + k * 0.765, 0.62, 0.62, 0.74, 0.46, 0.3, crop[k])
      crate(-2.3 + k * 0.765, 0.96, 0.22, 0.74, 0.4, 0.42, crop[k + 7])
      kit.panel(art, [-2.3 + k * 0.765, 0.66, 0.885], 0.5, 0.045, { uv: tag[k % 2] })
    }
    kit.panel(art, [-1.6, 1.72, 0.084], 0.78, 0.52, { uv: sale })
    kit.box(steel, [1.9, 1.32, 0.3], [0.36, 0.03, 0.32], { c: 0xc8ccd0 })
    kit.box(gloss, [1.9, 1.24, 0.28], [0.32, 0.08, 0.28], { c: 0xe8eaea, b: 0.01 })
    kit.box(gloss, [1.9, 1.36, 0.12], [0.3, 0.24, 0.04], { c: 0x17191c, b: 0.01 })
    kit.panel(art, [1.9, 1.49, 0.142], 0.26, 0.16, { uv: till })
  })
  act(kit, [6.75, 0, 7.8], 1.2, 'понюхать мандарин', chat(['Пахнет Новым годом. Бесплатно и без очереди.', 'Продавщица видит всё: «Нюхать до двух штук в одни руки».']))
  act(kit, [6.75, 0, 5.2], 1.1, 'взвесить картошку', () => {
    tone([[1400, 0, 0.12], [1400, 0.2, 0.12]], { type: 'square', gain: 0.04 })
    say('Весы напечатали: «Картофель, 1,337 кг». Элитная.')
  })

  kit.at(8, 0, 11.6, -Math.PI / 2, () => {
    kit.box(paint, [0, 0, 0.04], [3.4, 2.2, 0.06], { c: 0x6a4424 })
    kit.box(paint, [0, 2.2, 0.28], [3.4, 0.34, 0.46], { c: 0xa8601e, b: 0.03 })
    kit.panel(art, [0, 2.37, 0.514], 2.1, 0.3, { uv: boards[3] })
    kit.box(kit.glow(2.2, 4), [0, 2.19, 0.36], [3.2, 0.02, 0.06], { c: 0xffd090 })
    kit.solid([0, 0, 0.3], [3.4, 2, 0.56])
    for (const [k, y] of [0.3, 0.75, 1.2, 1.62].entries()) {
      kit.box(matte, [0, y, 0.32], [3.36, 0.03, 0.5], { c: 0xb0844a, tilt: 0.12 })
      edge(0, y - 0.01, 0.586, 3.36)
      for (let n = 0; n < (k % 2 ? 22 : 14); n++) {
        const x = -1.56 + (n * 3.12) / (k % 2 ? 21 : 13)
        if (k === 0) kit.box(matte, [x, y + 0.03, 0.34], [0.12, 0.11, 0.24], { c: [0x5a3218, 0x6a3c1e][n % 2], b: 0.03 })
        else if (k === 1) kit.add(matte, new THREE.CapsuleGeometry(0.034, 0.34, 4, 9), [x, y + 0.07, 0.34], { tilt: 1.45, c: [0xd8964a, 0xc8843a][n % 2] })
        else if (k === 2) kit.ball(matte, [x, y + 0.08, 0.34], [0.1, 0.06, 0.12], [0xc8803a, 0xa8602a, 0xd89a54][n % 3], 10)
        else kit.ball(matte, [x, y + 0.055, 0.34], [0.05, 0.035, 0.05], [0xe0a860, 0xc88a44, 0x7a4420][n % 3], 8)
      }
    }
  })
  act(kit, [6.9, 0, 11.6], 1.2, 'взять тёплый батон', chat(['Горбушка не доживёт до кассы. Это закон физики.', 'Батон тёплый, как разговор с пекарем. Горбушки уже нет.']))

  kit.at(5.0, 0, 9.4, 0, () => {
    kit.solid([0, 0, 0], [1.05, 0.92, 4.4])
    kit.box(gloss, [0, 0, 0], [1.05, 0.62, 4.4], { c: 0xe8ecee, b: 0.05 })
    for (const s of [-1, 1]) {
      kit.box(gloss, [s * 0.49, 0.6, 0], [0.07, 0.3, 4.4], { c: 0x2a6ab0, b: 0.02 })
      kit.box(gloss, [0, 0.6, s * 2.16], [1.05, 0.3, 0.07], { c: 0x2a6ab0, b: 0.02 })
    }
    for (let a = 0; a < 5; a++) for (let b = 0; b < 17; b++) kit.box(film, [-0.36 + a * 0.18, 0.62 + kit.roll() * 0.08, -2 + b * 0.25], [0.16, 0.12, 0.22], { c: [0x2a6ac8, 0xc8281a, 0xe8e8f0, 0x2f8a3a, 0xe0a82a, 0x5a2a7a][(b >> 1) % 6], b: 0.03, turn: (kit.roll() - 0.5) * 0.4, tilt: (kit.roll() - 0.5) * 0.3 })
    kit.box(glassDoor, [0, 0.88, 0], [0.96, 0.012, 4.24])
    for (const z of [-1.05, 0, 1.05]) kit.box(steel, [0, 0.885, z], [0.96, 0.014, 0.03], { c: 0xb8bcc0 })
  })
  act(kit, [4.1, 0, 9.4], 1.2, 'поискать пельмени', chat(['Под снегом нашлись «Уральские», а под ними пачка 1998 года. Обе ещё нормальные.', 'Пельмени слиплись в монолит. Можно брать как строительный блок.']))

  const counter = (x: number, n: number, open: boolean) => kit.at(x, 0, 3.1, 0, () => {
    kit.box(paint, [0, 0, 0], [0.62, 0.86, 2.3], { c: 0xd8dadb, b: 0.015, solid: true })
    kit.box(gloss, [0, 0.86, 0], [0.66, 0.035, 2.34], { c: 0x3a3d40, b: 0.01 })
    kit.box(matte, [0, 0.893, 0.5], [0.42, 0.008, 1.2], { c: 0x141416 })
    kit.box(steel, [0, 0.893, -0.35], [0.4, 0.01, 0.42], { c: 0xb8bcc0 })
    kit.box(kit.glow(3, 0.4), [0, 0.899, -0.35], [0.16, 0.006, 0.1], { c: 0xff2a1a })
    kit.rod(steel, [0.24, 0.88, -0.7], [0.24, 1.16, -0.7], 0.018, 0x2a2c2e)
    kit.tilt(0.24, 1.26, -0.7, [-0.12, 0, 0], () => kit.at(0, 0, 0, 1.1, () => {
      kit.box(gloss, [0, -0.13, -0.02], [0.38, 0.27, 0.035], { c: 0x17191c, b: 0.01 })
      kit.panel(art, [0, 0.005, 0.001], 0.34, 0.22, { uv: till })
    }))
    kit.box(gloss, [-0.2, 0.89, -0.75], [0.11, 0.06, 0.18], { c: 0x17191c, b: 0.012, tilt: 0.35 })
    kit.rod(steel, [-0.28, 0.88, 1.12], [-0.28, 2.2, 1.12], 0.017, 0xb8bcc0)
    kit.box(open ? kit.glow(1.5, 1) : paint, [-0.28, 2.18, 1.12], [0.44, 0.2, 0.09], { c: open ? 0xff6a50 : 0x8a3a30, b: 0.01 })
    for (const s of [0, Math.PI]) kit.at(-0.28, 2.28, 1.12, s, () => kit.panel(art, [0, 0, 0.0475], 0.4, 0.16, { uv: desk[n] }))
    kit.box(paint, [0.36, 0, 0.85], [0.06, 1.25, 0.5], { c: 0xb8bcbe })
    for (const y of [0.35, 0.6, 0.85, 1.08]) {
      kit.box(paint, [0.46, y - 0.012, 0.85], [0.17, 0.012, 0.5], { c: 0xdcdfe0 })
      for (let k = 0; k < 7; k++) kit.box(film, [0.46, y, 0.64 + k * 0.068], [0.13, 0.05 + (k % 3) * 0.018, 0.056], { c: [0xc8281a, 0x2a6ac8, 0xe8c02a, 0x2f8a3a, 0x7a2a8a, 0xf0f0e8][(k + Math.floor(y * 9)) % 6], b: 0.006 })
    }
    if (open) for (const [k, z] of [0.15, 0.4, 0.62, 0.85].entries()) put([goods.milk[0], goods.cans[0], goods.grain[0], goods.sweet[1]][k], (k % 2) * 0.12 - 0.06, 0.901, z, 0.4 * k)
  })
  counter(-3.4, 0, true)
  counter(-0.7, 1, false)
  person(kit, 4, [-4.15, 0, 2.75], Math.PI / 2 - 0.2)
  const said = chat(['«Пакет нужен?» — вопрос, на который нет правильного ответа.', '«Карта есть?» «Только игральная». «Скидка на дурака, пожалуйста».', '«Мельче нет?» У тебя карта. «Всё равно спросить обязана».'])
  act(kit, [-2.55, 0, 2.9], 1.1, 'пробить покупки', () => {
    tone([[1900, 0, 0.09], [1900, 0.45, 0.09], [1900, 0.85, 0.09], [1250, 1.5, 0.3]], { type: 'square', gain: 0.035 })
    said()
  })
  person(kit, 7, [-2.9, 0, 11.75], 0.3)
  act(kit, [-2.9, 0, 11.4], 0.95, 'спросить, где горошек', chat(['«Горошек? Кончился. Весь город режет оливье, последний взвод ушёл в шесть вечера». А сам прячет две банки.', '«Меняю банку горошка на рецепт без него».']))

  for (const [x, z] of [[4.35, 3.4], [6.85, 3.4]]) {
    kit.tube(steel, [x, 0, z], 0.03, 0.03, 1, 12, { c: 0xc8ccd0 })
    kit.solid([x, 0, z], [0.08, 1, 0.08])
  }
  kit.rod(steel, [2.6, 0.95, 3.4], [4.35, 0.95, 3.4], 0.02, 0xc8ccd0)
  kit.rod(steel, [6.85, 0.95, 3.4], [8, 0.95, 3.4], 0.02, 0xc8ccd0)
  kit.solid([3.5, 0, 3.4], [1.7, 1, 0.06])
  kit.solid([7.4, 0, 3.4], [1.1, 1, 0.06])
  for (const x of [4.35, 6.85]) kit.box(gloss, [x, 0.02, 3.1], [0.06, 1.4, 0.34], { c: 0xdfe3e6, b: 0.02 })

  const trolley = (x: number, z: number, turn: number, fill: boolean) => kit.at(x, 0, z, turn, () => {
    const wire = (a: XYZ, b: XYZ, r = 0.0045) => kit.rod(steel, a, b, r, 0xc8ccd0, 4)
    const at = (s: number, t: number, y: number): XYZ => [s * (0.2 + y * 0.06), 0.5 + y * 0.42, -0.36 + t * (0.72 + y * 0.12)]
    for (let k = 0; k <= 7; k++) for (const s of [-1, 1]) wire(at(s, k / 7, 0), at(s, k / 7, 1))
    for (let k = 0; k <= 4; k++) for (const t of [0, 1]) wire(at((k - 2) / 2, t, 0), at((k - 2) / 2, t, 1))
    for (const y of [0, 0.33, 0.66, 1]) for (const s of [-1, 1]) {
      wire(at(s, 0, y), at(s, 1, y), y === 1 ? 0.008 : 0.0045)
      wire(at(-1, s > 0 ? 1 : 0, y), at(1, s > 0 ? 1 : 0, y), y === 1 ? 0.008 : 0.0045)
    }
    for (let k = 0; k <= 6; k++) wire(at((k - 3) / 3, 0, 0), at((k - 3) / 3, 1, 0))
    for (const s of [-1, 1]) {
      kit.rod(steel, [s * 0.22, 0.14, -0.4], [s * 0.24, 1.0, -0.42], 0.012, 0xb8bcc0)
      kit.rod(steel, [s * 0.22, 0.14, -0.4], [s * 0.2, 0.14, 0.4], 0.012, 0xb8bcc0)
      for (const d of [-0.36, 0.36]) kit.add(matte, new THREE.CylinderGeometry(0.055, 0.055, 0.025, 14).rotateZ(1.571), [s * 0.21, 0.056, d], { c: 0x1c1d20 })
    }
    kit.rod(gloss, [-0.26, 1.0, -0.44], [0.26, 1.0, -0.44], 0.017, 0x2f8a34, 10)
    kit.solid([0, 0, 0], [0.52, 1, 0.86])
    if (fill) for (const [k, item] of [goods.milk[1], goods.sweet[4], goods.cans[6], goods.chips[0], goods.drink[1], goods.cans[0]].entries()) put(item, -0.12 + (k % 2) * 0.22, 0.51, -0.22 + Math.floor(k / 2) * 0.22, k)
  })
  trolley(3.35, 7.2, 0.4, true)
  for (let k = 0; k < 4; k++) trolley(7.55, 1.0 + k * 0.26, 0, false)
  for (let k = 0; k < 9; k++) kit.box(film, [3.75, k * 0.055, 0.75], [0.46 - k * 0.002, 0.05, 0.32], { c: 0x2f8a34, b: 0.012 })
  kit.solid([3.75, 0, 0.75], [0.46, 0.5, 0.32])
  kit.panel(art, [7.985, 1.7, 2.6], 0.6, 0.4, { uv: advert, turn: -Math.PI / 2 })
  act(kit, [7.2, 0, 2.6], 0.9, 'почитать объявление', chat(['«Требуется продавец с чувством юмора и грузчик без него».']))

  kit.at(1.6, 0, 1.0, 0, () => {
    for (let k = 0; k < 2; k++) kit.at(k * 0.95 - 0.5, 0, 0, 0, () => {
      kit.box(paint, [0, 0, 0], [0.62, 0.9, 0.46], { c: 0xdfe3e6, b: 0.03, solid: true })
      kit.box(gloss, [0, 0.9, -0.12], [0.44, 0.62, 0.09], { c: 0x17191c, b: 0.02 })
      kit.panel(kit.screen(picture(256, 256, (g, w, h) => {
        g.fillStyle = '#1f7a34'
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#fff'
        g.fillRect(16, 70, w - 32, 110)
        print(g, 'КАССА САМООБСЛУЖИВАНИЯ', w / 2, 34, 22, '#fff', { fit: 220 })
        print(g, k ? 'Неизвестный предмет' : 'Приложите товар', w / 2, 108, 24, '#1a1c1e', { fit: 200 })
        print(g, k ? 'в зоне упаковки' : 'или честность', w / 2, 142, 24, '#1a1c1e', { fit: 200 })
        g.fillStyle = k ? '#c8281a' : '#ffd21e'
        g.fillRect(60, 200, 136, 36)
        print(g, k ? 'ПОЗВАТЬ ЛЮДЕЙ' : 'НАЧАТЬ', w / 2, 219, 20, k ? '#fff' : '#17191c', { fit: 124 })
      }, true, false), 1.1, 0.8), [0, 1.24, -0.072], 0.38, 0.44)
      kit.box(steel, [0, 0.9, 0.1], [0.36, 0.012, 0.2], { c: 0x3a3d40 })
      kit.rod(steel, [0.24, 0.9, -0.12], [0.24, 1.9, -0.12], 0.014, 0xb8bcc0)
      kit.tube(kit.glow(4, 1), [0.24, 1.9, -0.12], 0.035, 0.035, 0.11, 12, { c: k ? 0xff3a20 : 0x3aff6a })
    })
  })
  act(kit, [1.6, 0, 1.8], 1.1, 'победить кассу самообслуживания', () => {
    tone([[700, 0, 0.25], [520, 0.3, 0.4]], { type: 'square', gain: 0.04 })
    say('«Неизвестный предмет в зоне упаковки». Это был твой локоть.')
  })

  const tinsel = (from: XYZ, to: XYZ, c: number) => {
    const roll = kit.roll
    for (let k = 0; k < 90; k++) {
      const t = k / 89
      const y = from[1] + (to[1] - from[1]) * t - Math.sin(t * 3.1416) * 0.22
      kit.box(steel, [from[0] + (to[0] - from[0]) * t, y, from[2] + (to[2] - from[2]) * t], [0.075, 0.006, 0.075], { c, turn: roll() * 3, tilt: roll() * 3, roll: roll() * 3 })
    }
  }
  for (let k = 0; k < 4; k++) tinsel([-7.6 + k * 3.8, 2.86, 4.3], [-3.8 + k * 3.8, 2.86, 4.3], [0xc8281a, 0xd8a83a, 0x2a8a4a, 0x2a6ac8][k])
  for (const [k, x] of [-6, -2.8, 0.4, 3.6].entries()) {
    const flake = (r: number) => { for (let a = 0; a < 3; a++) kit.box(paint, [x, 2.45 - r, 4.35], [0.02, r * 2, 0.004], { roll: a * 1.047, c: 0xf4f8ff }) }
    flake(0.16 + (k % 2) * 0.05)
    kit.rod(paint, [x, 2.6, 4.35], [x, 3.3, 4.35], 0.0015, 0xffffff, 3)
  }
  kit.box(gloss, [-7.9, 2.9, 0.6], [0.12, 0.12, 0.24], { c: 0xe8eaec, b: 0.02, turn: 0.7 })
  kit.ball(kit.glow(4, 0.2), [-7.8, 2.93, 0.72], 0.008, 0xff2010, 6)
  let mood = 0
  act(kit, [0.4, 0, 4.4], 0.9, 'послушать магазинное радио', () => {
    tone(['G4', 'C5', 'E5', 'D5', 'C5', 'A4', 'G4'].map((n, k) => [note(n), k * 0.22, 0.35]), { gain: 0.07 })
    say(['«Уважаемые покупатели! Ёлки по акции: вторая ёлка бесплатно, если донесёте первую».', '«Владелец валенок в проходе у макарон, вернитесь, они скучают».'][mood++ % 2])
  })

  kit.beams.push(
    { at: [0, 3.3, 7.6], to: [0, 0, 7.6], color: 0xf4f7ff, power: 14, angle: 1.36, soft: 0.7 },
    { at: [2.5, 3.2, 1.8], to: [2.5, 0, 1.9], color: 0xf4f7ff, power: 9, angle: 1.3, soft: 0.8 },
  )
}
