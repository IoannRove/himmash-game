import * as THREE from 'three'

type Shop = [text: string, back: string, ink: string, kind: Kind, from: number, to: number, wall?: number]
export const SHOPS: Record<string, Shop[]> = {
  'Инженерная улица 9': [['ПРОДУКТЫ', '#1d4fa0', '#ffffff', 'food', 0.1, 0.3, 1]],
  'Инженерная улица 28': [['АНИКА', '#d9d6cf', '#c4175c', 'beauty', 0.01, 0.075, 6]],
  'Инженерная улица 30': [
    ['ПИВНАЯ', '#e0a91c', '#3a2418', 'bottles', 0.01, 0.17, 4], ['OZON', '#6a2f9a', '#ffffff', 'parcels', 0.24, 0.35, 4], ['ФАРМЛЕНД АПТЕКА', '#4a4d51', '#ff3b30', 'pharmacy', 0.42, 0.58, 4],
    ['BEST TOBACCO', '#8fc4dc', '#1c2c44', 'bottles', 0.6, 0.76, 4], ['КРАСНОЕ&БЕЛОЕ', '#9a9da0', '#c4161c', 'bottles', 0.83, 0.98, 4],
  ],
  56670411: [
    ['ХЛЕБНИЧНАЯ', '#2f211c', '#e6dcc6', 'food', 0.02, 0.42, 9], ['АПТЕКА ЖИВИКА', '#147a45', '#ffffff', 'pharmacy', 0.44, 0.98, 9],
    ['САДОВЫЙ РАЙ', '#d8c21f', '#1f6a34', 'flowers', 0.02, 0.16, 7], ['ЭТАЛОН', '#a63a5c', '#ffffff', 'beauty', 0.02, 0.17, 6],
  ],
  'Инженерная улица 33': [['АПТЕКА АПРЕЛЬ', '#1c1f4a', '#ffffff', 'pharmacy', 0.1, 0.18, 7], ['САЛОН КРАСОТЫ', '#7fc4b8', '#f4f6f4', 'beauty', 0.19, 0.27, 7], ['МОЛОЧНОЕ МЕСТО', '#1f7a55', '#ffffff', 'food', 0.73, 0.82, 7]],
  'Инженерная улица 34': [['OZON', '#8a2fae', '#ffffff', 'parcels', 0.005, 0.041, 3], ['СДЭК', '#2f8a5c', '#ffffff', 'parcels', 0.044, 0.12, 3], ['ТОВАРЫ ДЛЯ ЖИВОТНЫХ', '#c4c9d4', '#1f3f8c', 'food', 0.84, 0.95, 3]],
  'Инженерная улица 38': [['АВТОЗАПЧАСТИ', '#e08a4a', '#8c1f1a', 'furniture', 0.02, 0.22, 4], ['КОЛГОТКИ ТРИКОТАЖ', '#1c2f7a', '#ffffff', 'furniture', 0.46, 0.53, 4]],
  'Инженерная улица 45': [['МИКРОХИРУРГИЯ ГЛАЗА ДОКТОРА БЫКОВА', '#e4dcc4', '#7a5a2c', 'pharmacy', 0.02, 0.98, 8], ['НЕБОЛЕЙКА', '#e9e6e2', '#d8322b', 'pharmacy', 0.1, 0.95, 15]],
  'Инженерная улица 46': [['ЮНЛАНДИЯ ШКОДНИК', '#e8b51c', '#4a2a8c', 'furniture', 0.18, 0.8, 3], ['OZON', '#d8c8dc', '#c4207a', 'parcels', 0.84, 0.98, 3]],
  'Инженерная улица 58': [['НЕВЕСОМОСТЬ', '#e4b4c0', '#5a2438', 'beauty', 0.12, 0.22, 0]],
  'Инженерная улица 75': [['НАША АПТЕКА', '#1f6b45', '#ffffff', 'pharmacy', 0.61, 0.7, 1]],
  'улица Грибоедова 9': [['ПРОФЕССИОНАЛ', '#1f3b63', '#ffffff', 'parcels', 0.3, 0.42], ['СДЭК', '#1f7a3c', '#ffffff', 'parcels', 0.48, 0.58]],
  1445643238: [['ВКУС ВОСТОКА', '#4a4d52', '#ff5a45', 'cafe', 0.02, 0.6, 0], ['СВЕЖЕЕ МЯСО', '#4a4d52', '#ff5a45', 'food', 0.62, 0.98, 0]],
  'улица Грибоедова 10': [
    ['КРАСНОЕ&БЕЛОЕ', '#c4161c', '#ffffff', 'bottles', 0.01, 0.13, 0], ['СТРОЙМАТЕРИАЛЫ ХОЗТОВАРЫ', '#e9e4d6', '#8c2a1e', 'furniture', 0.15, 0.27, 0],
    ['TEPLO', '#232528', '#ffffff', 'furniture', 0.28, 0.4, 0], ['ПЕРВЫЙ РЫБНЫЙ', '#1f5c86', '#ffffff', 'food', 0.42, 0.53, 0],
    ['НОТАРИУС', '#6d1626', '#ffffff', 'parcels', 0.55, 0.64, 0], ['OZON', '#a3216f', '#ffffff', 'parcels', 0.69, 0.81, 0],
    ['РАДУГА', '#7cc4e6', '#d8322b', 'furniture', 0.82, 0.99, 0], ['ФИЛЬТРЫ ДЛЯ ВОДЫ', '#8ccbe8', '#1f4f8c', 'furniture', 0.01, 0.1, 6], ['ПЯТЁРОЧКА', '#2f9a35', '#ffffff', 'food', 0.78, 0.98, 6],
  ],
  'улица Грибоедова 12': [
    ['ФАРМЛЕНД', '#b9241f', '#ffffff', 'pharmacy', 0.01, 0.1], ['ЕРМОЛИНО', '#a81f1c', '#ffffff', 'food', 0.11, 0.17], ['СЫТОЕ ЛУКОШКО', '#b8261f', '#ffe2a0', 'food', 0.18, 0.25],
    ['БЕЛОРУССКИЕ ПРОДУКТЫ', '#a3231c', '#ffffff', 'food', 0.27, 0.38], ['ВИТАМИНКА', '#efe0a8', '#1f8a3c', 'pharmacy', 0.46, 0.6], ['ЖИВОЕ СЛОВО', '#e39a1e', '#7a1622', 'furniture', 0.66, 0.98],
  ],
  'улица Грибоедова 14': [
    ['ОПТИКА', '#22348f', '#ffffff', 'beauty', 0.02, 0.14], ['СУШИLANDIA', '#1a1a1c', '#f0c23a', 'cafe', 0.16, 0.27], ['ЦВЕТЫ 24', '#4a2a22', '#ffffff', 'flowers', 0.29, 0.4],
    ['КОСУЛИНСКАЯ ПИВОВАРНЯ', '#6a6d72', '#ff6a55', 'bottles', 0.41, 0.53], ['КОМИССИОННЫЙ МАГАЗИН', '#c8221c', '#ffffff', 'furniture', 0.54, 0.66],
    ['ТОЧКА ВОЖДЕНИЯ', '#74757c', '#ffffff', 'parcels', 0.67, 0.79], ['ИНДИФУД', '#b6211f', '#ffffff', 'food', 0.83, 0.97],
  ],
  'улица Грибоедова 15': [
    ['ОЧКИ ДЛЯ ВАС', '#f1f3f5', '#1c5fa8', 'beauty', 0.03, 0.12], ['СУНДУЧОК', '#5c1730', '#e8c62f', 'furniture', 0.2, 0.33], ['ЯНДЕКС МАРКЕТ', '#f1efe9', '#c2231c', 'parcels', 0.35, 0.42],
    ['NOGTEFF', '#e8b9c6', '#4a1830', 'beauty', 0.44, 0.5], ['ИНВИТРО', '#e9eef0', '#1f8f9a', 'pharmacy', 0.52, 0.59], ['LAMODA', '#4a4648', '#e6e0ee', 'parcels', 0.67, 0.71], ['СОВЕТСКАЯ ПЕЛЬМЕННАЯ', '#8f1f2c', '#ffe9c0', 'cafe', 0.8, 0.92],
  ],
  'улица Грибоедова 16': [
    ['SDVOR.COM', '#26282c', '#ff6a50', 'furniture', 0.02, 0.18], ['СОВКОМБАНК', '#eceaf0', '#2438b8', 'parcels', 0.2, 0.36], ['УРАЛЬСКИЙ САДОВОД', '#c4231f', '#ffffff', 'flowers', 0.38, 0.51],
    ['OZON', '#a3216f', '#ffffff', 'parcels', 0.53, 0.62], ['WILDBERRIES', '#eadfcb', '#8a1f86', 'parcels', 0.63, 0.69], ['ГАЛИЦКОЕ МОЛОКО', '#1f5fae', '#ffffff', 'food', 0.7, 0.97],
  ],
  'улица Грибоедова 17': [['ОКНА ДВЕРИ', '#c4231f', '#ffffff', 'furniture', 0.8, 0.88], ['СТУДИЯ ПАНОРАМА ФОТО', '#1f4f9c', '#ffffff', 'beauty', 0.3, 0.38]],
  'Профсоюзная улица 43': [
    ['НЕГА', '#7a3f77', '#ffffff', 'beauty', 0.02, 0.18], ['ПИРАМИДА', '#e0b534', '#5a2414', 'food', 0.22, 0.38], ['НОВЫЙ ВЕК', '#2f4d84', '#ffffff', 'furniture', 0.42, 0.58],
    ['LAZURIT', '#f2f2f0', '#1f5e8c', 'furniture', 0.62, 0.78], ['ПОЛТИННИК', '#b3261f', '#ffffff', 'food', 0.82, 0.98],
  ],
  422248841: [['МОНЕТКА', '#e8761f', '#ffffff', 'food', 0.02, 0.5, 2], ['АВТОЗАПЧАСТИ', '#e8761f', '#ffffff', 'furniture', 0.02, 0.36, 3], ['МОНЕТКА', '#e8761f', '#ffffff', 'food', 0.36, 0.74, 3]],
  428687208: [['АВТОСЕРВИС', '#17181a', '#ffffff', 'furniture', 0.62, 0.98, 1]],
  'улица Грибоедова 18': [['LAMEL', '#e8512c', '#ffffff', 'beauty', 0.02, 0.27, 1], ['МАГНИТ', '#d8201f', '#ffffff', 'food', 0.28, 0.83, 1], ['СБЕР', '#e9efe9', '#1f9a3c', 'office', 0.84, 0.95, 1]],
  'улица Грибоедова 19': [
    ['УЛЫБКА РАДУГИ', '#8f8a85', '#5b2f9a', 'beauty', 0.01, 0.055, 5], ['VISTA', '#c6202a', '#ffffff', 'office', 0.06, 0.11, 5], ['МОНЕТКА', '#e4521b', '#e6e6e4', 'food', 0.115, 0.72, 5],
    ['ФРУКТЫ ОВОЩИ', '#d9b32c', '#2f6a2c', 'food', 0.8, 0.85, 5], ['ORTIX', '#a9adb2', '#1f55b8', 'pharmacy', 0.87, 0.93, 5], ['ОРТОПЕДИЧЕСКИЙ САЛОН', '#1d5796', '#ffffff', 'pharmacy', 0.935, 0.99, 5],
  ],
  'улица Грибоедова 20': [
    ['КАРАТ', '#c4271f', '#ffffff', 'beauty', 0.02, 0.09, 2], ['МТС', '#d8201f', '#ffffff', 'office', 0.1, 0.16, 2], ['ФОТОУСЛУГИ', '#e9e6de', '#1f4f8c', 'beauty', 0.24, 0.29, 2], ['ЗАПОВЕДНИК', '#2f7a44', '#ffffff', 'food', 0.3, 0.37, 2],
    ['ФЛОРАНЖ', '#c4231f', '#ffe14a', 'furniture', 0.42, 0.49, 2], ['T2', '#17181a', '#ffffff', 'office', 0.53, 0.58, 2], ['585 ЗОЛОТОЙ', '#d8b01f', '#8c1a1a', 'beauty', 0.585, 0.64, 2], ['585 GOLD', '#5c1a4c', '#ffffff', 'beauty', 0.66, 0.73, 2],
    ['АПТЕКА ПЛЮС', '#22409a', '#ffffff', 'pharmacy', 0.79, 0.84, 2], ['БИЛАЙН', '#17181a', '#f2c81f', 'office', 0.845, 0.9, 2], ['ЖИВИКА', '#1c6a38', '#f0d23a', 'pharmacy', 0.92, 0.99, 2],
  ],
  'улица Грибоедова 21': [
    ['ЖИЗНЬМАРТ', '#8c867d', '#4fb83a', 'food', 0.01, 0.12, 3], ['АПТЕКА ВИТА ЭКСПРЕСС', '#e8552a', '#ffffff', 'pharmacy', 0.2, 0.27, 3], ['МЕГАФОН', '#3a9a35', '#ffffff', 'office', 0.275, 0.34, 3], ['СТОЛОТО', '#f0cf1c', '#1d1f22', 'office', 0.345, 0.39, 3],
    ['ГАЛАМАРТ', '#9a938a', '#e8421f', 'furniture', 0.4, 0.48, 3], ['КВАРТИРНОЕ БЮРО', '#a8c83a', '#ffffff', 'office', 0.58, 0.61, 3], ['КИРОВСКИЙ', '#d9d9d7', '#c4201c', 'food', 0.62, 0.86, 3], ["ДЖИН'С", '#d92a20', '#ffffff', 'furniture', 0.88, 0.99, 3],
  ],
  'улица Грибоедова 22': [
    ['ЦВЕТЫ', '#1f8a3f', '#ffffff', 'flowers', 0.01, 0.07, 3], ['SOVAFRIENDS', '#2a2422', '#e8c690', 'cafe', 0.12, 0.18, 3], ['МАГНИТ КОСМЕТИК', '#5fa8a6', '#c8126e', 'beauty', 0.2, 0.55, 3],
    ['КУЛЬТУРА ЗРЕНИЯ', '#4a7f7d', '#f3f3f0', 'beauty', 0.62, 0.76, 3], ['ФИРМЕННЫЙ МАГАЗИН ВЕЛЕС', '#1d1a1a', '#d8322b', 'food', 0.79, 0.98, 3],
  ],
  'улица Грибоедова 23': [
    ['АПТЕКА ПЛЮС', '#22308f', '#ffffff', 'pharmacy', 0.01, 0.18, 1], ['НОВОСЁЛ', '#cf2420', '#ffffff', 'office', 0.35, 0.45, 1], ['СУПЕР СТРИЖКА', '#26231f', '#e9e4da', 'beauty', 0.61, 0.71, 1],
    ['ATELIER', '#2b2724', '#e9e4da', 'furniture', 0.72, 0.81, 1], ['ЦВЕТЫ КРАСНАЯ ОРХИДЕЯ', '#6d2350', '#ffffff', 'flowers', 0.83, 0.98, 1],
  ],
  'улица Грибоедова 24': [
    ['ПОЧТА РОССИИ', '#9ccabb', '#1f3f9a', 'parcels', 0.19, 0.27, 1], ['WILDBERRIES', '#9ccabb', '#8a1f86', 'parcels', 0.29, 0.36, 1], ['HOT DOG BRO', '#1f3a2c', '#e8c62f', 'cafe', 0.38, 0.43, 1],
    ['СИНАРА БАНК', '#b9c4a4', '#d8322b', 'office', 0.47, 0.62, 1], ['МАГНИТ', '#a3cf9a', '#d8201f', 'food', 0.8, 0.98, 1],
  ],
  'улица Грибоедова 25': [
    ['ПЯТЁРОЧКА', '#2f9a2a', '#ffffff', 'food', 0.005, 0.32, 3], ['ТРАКТИР', '#3a2a22', '#d8261c', 'cafe', 0.55, 0.63, 3],
    ['АПТЕКА ЗДОРОВЬЕ', '#1d6a4c', '#ffffff', 'pharmacy', 0.84, 0.91, 3], ['ЗОЛОТОЕ ПЕНСНЕ', '#1f3f94', '#ffffff', 'beauty', 0.915, 0.99, 3],
  ],
  'улица Грибоедова 26': [
    ['ИНГОССТРАХ-М', '#2f74b0', '#ffffff', 'office', 0.01, 0.08, 1], ['КРАСНОЕ&БЕЛОЕ', '#ded6ba', '#c4161c', 'bottles', 0.1, 0.2, 1], ['WILDBERRIES', '#cfc8b2', '#8a1f86', 'parcels', 0.36, 0.44, 1], ['КЫШТЫМСКИЙ ТРИКОТАЖ', '#eef1f5', '#2458a8', 'furniture', 0.48, 0.55, 1],
    ['IYOU', '#6fb8c4', '#d8324c', 'furniture', 0.555, 0.62, 1], ['АМУЛЕТ ФОТОУСЛУГИ', '#5fb0cc', '#f0d23a', 'beauty', 0.625, 0.69, 1], ['ПРАЧКА', '#dfe0e0', '#1d1f22', 'parcels', 0.695, 0.755, 1], ['РОБЕК', '#d3d3cd', '#1f6a5c', 'furniture', 0.76, 0.92, 1], ['АПТЕКА ВИТА ЭКСПРЕСС', '#e2482a', '#ffffff', 'pharmacy', 0.925, 0.99, 1],
  ],
  'улица Грибоедова 27': [
    ['АПТЕКА АПРЕЛЬ', '#bfe0cf', '#5b2f8a', 'pharmacy', 0.01, 0.1, 2], ['МОТИВ', '#e44a26', '#ffffff', 'office', 0.105, 0.3, 2], ['WB', '#cfd0b4', '#b01f8a', 'parcels', 0.32, 0.36, 2],
    ['ЗИНА', '#eceae6', '#1d1f22', 'beauty', 0.42, 0.59, 2], ['СИТИЛАБ МЕДИЦИНСКИЕ АНАЛИЗЫ', '#1f4590', '#ffffff', 'pharmacy', 0.64, 0.82, 2],
  ],
  'улица Грибоедова 28': [
    ['АПТЕКА ЖИВИКА', '#14603a', '#ffffff', 'pharmacy', 0.03, 0.97, 2], ['ОДНА ЦЕНА', '#2f9a35', '#ffffff', 'furniture', 0.01, 0.22, 0], ['ОБУВЬ ЮНИЧЕЛ', '#74757a', '#d8201f', 'furniture', 0.23, 0.5, 0],
    ['ШЁЛКОВЫЙ ПУТЬ', '#1b1a1c', '#ffffff', 'furniture', 0.53, 0.81, 0], ['ЖЕНСКАЯ И МУЖСКАЯ ОДЕЖДА', '#1b1a1c', '#ffffff', 'furniture', 0.82, 0.99, 0], ['ВСЕИНСТРУМЕНТЫ.РУ', '#a81f2c', '#ffffff', 'furniture', 0.05, 0.95, 5],
  ],
  'улица Грибоедова 29': [
    ['OZON', '#6a2f9a', '#ffffff', 'parcels', 0.005, 0.06, 1], ['ХОРОШИЙ ЛОМБАРД', '#e8481c', '#ffffff', 'office', 0.065, 0.19, 1], ['ФЕРМЕРСКИЕ КОЛБАСЫ', '#d8261f', '#ffffff', 'food', 0.24, 0.42, 1], ['МУЖИКИ PRO', '#1d1c1e', '#e8e2da', 'beauty', 0.47, 0.55, 1],
    ['KDL АНАЛИЗЫ', '#c81f5c', '#ffffff', 'pharmacy', 0.555, 0.71, 1], ['ФИАНИТ-ЛОМБАРД', '#b3261f', '#ffffff', 'office', 0.77, 0.81, 1], ['ПАРИКМАХЕРСКАЯ ОМЕГА', '#b5653a', '#3a1f2c', 'beauty', 0.86, 0.99, 1], ['КРАСНОЕ&БЕЛОЕ', '#c4161c', '#ffffff', 'bottles', 0.12, 0.28, 0],
  ],
  'улица Грибоедова 32': [['ГАЗПРОМБАНК', '#1f3f86', '#ffffff', 'office', 0.32, 0.44, 2]],
  'Торговая улица 2': [['АВТОШКОЛА', '#f0f0ec', '#1f4f9c', 'office', 0.55, 0.75, 10], ['ЛЕТАЙ', '#5a2f8a', '#ffffff', 'beauty', 0.2, 0.36, 6]],
}

const KINDS = ['food', 'bottles', 'pharmacy', 'flowers', 'cafe', 'parcels', 'beauty', 'furniture', 'office'] as const
type Kind = (typeof KINDS)[number]
const ROW = 256
const WIDE = 1024

function drawInteriors() {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(list: T[]) => list[Math.floor(rnd() * list.length)]
  const c = document.createElement('canvas')
  c.width = WIDE * 2
  c.height = ROW * (KINDS.length + 1)
  const g = c.getContext('2d')!
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  const shelves = (top: number, x0: number, x1: number, levels: number, bottom: number, colors: string[], wide: [number, number], bottle: boolean) => {
    const step = (bottom - top) / levels
    box('#6b6256', x0, top - 6, x1 - x0, bottom - top + 6)
    for (let l = 0; l < levels; l++) {
      const base = top + (l + 1) * step
      for (let x = x0 + 2; x < x1 - wide[1]; ) {
        const [w, h, color, run] = [wide[0] + rnd() * (wide[1] - wide[0]), step * (0.52 + rnd() * 0.3), pick(colors), 3 + Math.floor(rnd() * 6)]
        const label = pick(['#e9e1cc', '#d8c9a0', '#efe9dc', '#b8a070', '#c9d2d0'])
        const round = bottle || rnd() < 0.45
        for (let k = 0; k < run && x < x1 - w; k++, x += w + 1.5) {
          const tall = h * (bottle ? 0.66 : 1) * (0.97 + rnd() * 0.06)
          box(color, x, base - tall, w, tall)
          if (bottle) box(color, x + w * 0.34, base - h, w * 0.32, h * 0.4)
          box(label, x + (round ? 0 : w * 0.14), base - tall * 0.62, round ? w : w * 0.72, tall * 0.3)
          box('rgba(30,20,14,.5)', x + w * 0.25, base - tall * 0.52, w * 0.5, tall * 0.07)
          const curve = g.createLinearGradient(x, 0, x + w, 0)
          curve.addColorStop(0, 'rgba(0,0,0,.28)')
          curve.addColorStop(0.35, 'rgba(255,255,255,.2)')
          curve.addColorStop(1, 'rgba(0,0,0,.34)')
          g.fillStyle = curve
          g.fillRect(x, base - tall, w, tall)
        }
        x += rnd() < 0.2 ? 8 : 1
      }
      const under = g.createLinearGradient(0, base - step, 0, base - step * 0.45)
      under.addColorStop(0, 'rgba(0,0,0,.45)')
      under.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = under
      g.fillRect(x0, base - step, x1 - x0, step)
      box('#b9b2a2', x0, base, x1 - x0, 4)
      for (let x = x0 + 6; x < x1 - 14; x += 24) box(rnd() > 0.8 ? '#d8a51f' : '#ece8de', x, base, 13, 5)
    }
    for (let x = x0; x <= x1; x += 128) box('#7d776c', x, top - 6, 4, bottom - top + 14)
  }
  const goods = ['#b03a2c', '#d8a43c', '#4f8050', '#4a7096', '#e0d6c0', '#96603a', '#cc7a38', '#c4b27a', '#8a4038', '#eae0ca', '#e8dfc8']
  KINDS.forEach((kind, row) => {
    g.save()
    g.translate(0, row * ROW)
    g.beginPath()
    g.rect(0, 0, WIDE * 2, ROW)
    g.clip()
    const wall = { food: '#e9e5da', bottles: '#dcd3c4', pharmacy: '#eef3f2', flowers: '#dfe6d8', cafe: '#a9683f', parcels: '#e6e2ea', beauty: '#eedfe0', furniture: '#8d7760', office: '#e8ebee' }[kind]
    box(wall, 0, 0, WIDE, ROW)
    if (kind === 'food') shelves(44, 0, WIDE, 4, 244, goods, [15, 34], false)
    if (kind === 'bottles') shelves(44, 0, WIDE, 5, 244, ['#2f4a2a', '#5a2417', '#d8c79a', '#7a1f22', '#b9782c', '#e9e6dc', '#20303c'], [8, 12], true)
    if (kind === 'pharmacy') shelves(50, 0, WIDE, 6, 200, ['#ffffff', '#dfeef0', '#5aa7b5', '#f3f0e6', '#6fae7a', '#e8a9a2'], [12, 26], false)
    if (kind === 'pharmacy') box('#f7f9f8', 0, 200, WIDE, 56)
    if (kind === 'parcels') shelves(40, 0, WIDE, 4, 246, ['#b98a5a', '#a97a4b', '#c79b6c', '#7d4bb0', '#d9d4cc'], [24, 58], false)
    if (kind === 'cafe') {
      for (let y = 0; y < ROW; y += 11) for (let x = (y / 11) % 2 ? -14 : 0; x < WIDE; x += 28) box(`hsl(${18 + rnd() * 8} ${40 + rnd() * 12}% ${32 + rnd() * 12}%)`, x, y, 26, 9)
      for (let k = 0; k < 6; k++) {
        box('#23211f', 60 + k * 160, 52, 118, 74)
        for (let l = 0; l < 6; l++) box(l ? '#cfc8b8' : '#e9b64a', 70 + k * 160, 62 + l * 10, 40 + rnd() * 55, l ? 3 : 5)
      }
      box('#5a3a24', 0, 168, WIDE, 88)
      box('#c99a62', 0, 164, WIDE, 7)
    }
    if (kind === 'beauty') for (let k = 0; k < 7; k++) {
      box('#fff6e2', 34 + k * 146, 48, 88, 118)
      box('#aebcc4', 42 + k * 146, 56, 72, 102)
      box('#d9e2e6', 42 + k * 146, 56, 26, 102)
      box('#f8f4f0', 20 + k * 146, 176, 116, 12)
      for (let i = 0; i < 9; i++) box(pick(['#d4577c', '#b32f4c', '#f0c5cf', '#6a3b6e']), 26 + k * 146 + i * 12, 164, 6, 12)
    }
    if (kind === 'furniture') {
      shelves(48, 0, WIDE, 3, 206, ['#c9b48c', '#7d8f9c', '#a8553c', '#e2dccb', '#5f7356', '#8a6242', '#d0a94a'], [18, 46], false)
      for (const x of [150, 640]) {
        box('#4a2f1e', x, 66, 132, 184)
        box('#70492c', x + 5, 72, 59, 172)
        box('#70492c', x + 68, 72, 59, 172)
        for (const k of [56, 72]) box('#e0c58a', x + k, 148, 4, 22)
      }
      for (let x = 30; x < WIDE; x += 196) {
        box('#2b2420', x + 49, 0, 2, 22)
        g.fillStyle = '#ffe2a6'
        g.beginPath()
        g.ellipse(x + 50, 30, 22, 11, 0, 0, 7)
        g.fill()
      }
    }
    if (kind === 'office') for (let k = 0; k < 4; k++) {
      box('#c9d0d6', k * 256, 44, 3, 130)
      box(['#1f6f9a', '#c9d0d6', '#2f8a5a', '#c9d0d6'][k], 20 + k * 256, 56, 110, 66)
      box('#f6f7f8', 28 + k * 256, 64, 94, 34)
      for (let l = 0; l < 3; l++) box('#8d979f', 34 + k * 256, 70 + l * 9, 40 + rnd() * 40, 3)
      box('#7a5a40', 158 + k * 256, 60, 70, 188)
      box('#d9dde0', 166 + k * 256, 68, 54, 90)
    }
    if (kind === 'flowers') shelves(120, 0, WIDE, 2, 250, ['#6b7a5a', '#8a8f86', '#b8a888'], [26, 40], false)

    if (kind === 'furniture') {
      for (const [x0, x1] of [[0, 190], [WIDE, WIDE - 190]]) {
        const edge = g.createLinearGradient(x0, 0, x1, 0)
        edge.addColorStop(0, 'rgba(24,14,8,.72)')
        edge.addColorStop(1, 'rgba(24,14,8,0)')
        g.fillStyle = edge
        g.fillRect(Math.min(x0, x1), 0, 190, ROW)
      }
      const drop = g.createLinearGradient(0, 0, 0, ROW)
      drop.addColorStop(0, 'rgba(24,14,8,.45)')
      drop.addColorStop(0.3, 'rgba(24,14,8,0)')
      drop.addColorStop(0.75, 'rgba(24,14,8,0)')
      drop.addColorStop(1, 'rgba(24,14,8,.5)')
      g.fillStyle = drop
      g.fillRect(0, 0, WIDE, ROW)
    }

    g.translate(WIDE, 0)
    const bloom = (x: number, y: number, size: number) => {
      for (let i = 0; i < 9; i++) {
        g.strokeStyle = '#3f6a35'
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(x, y + size)
        const [fx, fy] = [x + (rnd() - 0.5) * size * 1.5, y + (rnd() - 0.6) * size]
        g.lineTo(fx, fy)
        g.stroke()
        g.fillStyle = pick(['#d42f45', '#f2a7bb', '#f6f1e6', '#f0c33a', '#b44fa0', '#e8703a'])
        g.beginPath()
        g.arc(fx, fy, 5 + rnd() * 4, 0, 7)
        g.fill()
      }
    }
    if (kind === 'food' || kind === 'bottles') {
      for (const x of [70, 420, 770]) {
        box('#8f8d86', x, 138, 190, 118)
        shelves(140, x + 4, x + 186, 3, 246, kind === 'food' ? goods : ['#7a1f22', '#2f4a2a', '#d8c79a'], [10, 17], kind === 'bottles')
        box(kind === 'food' ? '#e0b021' : '#c4161c', x, 126, 190, 14)
      }
    }
    if (kind === 'pharmacy') for (const x of [120, 560]) {
      box('#f4f7f6', x, 168, 330, 88)
      box('#4f9f8f', x, 168, 330, 7)
      box('#2b2f33', x + 60, 134, 46, 32)
      for (let i = 0; i < 12; i++) box(pick(['#ffffff', '#5aa7b5', '#e8a9a2', '#f0d27a']), x + 130 + i * 15, 150 - rnd() * 8, 12, 26)
    }
    if (kind === 'parcels') {
      box('#f2f0ee', 260, 160, 460, 96)
      box('#7d4bb0', 260, 160, 460, 8)
      box('#26282c', 340, 124, 56, 36)
      for (let i = 0; i < 5; i++) box(pick(['#b98a5a', '#c79b6c']), 470 + i * 44, 130 + rnd() * 12, 38, 34)
    }
    if (kind === 'office') for (let k = 0; k < 3; k++) {
      const x = 60 + k * 330
      box('#f0f1f2', x, 160, 236, 96)
      box('#8a6a4c', x, 154, 236, 8)
      box('#1f2428', x + 30, 112, 62, 40)
      box('#9fc3dd', x + 34, 116, 54, 32)
      box('#3b4650', x + 134, 120, 44, 40)
      box('#caa58a', x + 144, 92, 24, 28)
      box('#e6e2da', x + 190, 146, 34, 8)
    }
    if (kind === 'cafe') for (let k = 0; k < 5; k++) {
      const x = 40 + k * 200
      box('#6b4428', x, 176, 104, 8)
      box('#2a2422', x + 48, 184, 8, 72)
      for (const side of [-26, 104]) {
        box('#3b2a22', x + side, 150, 24, 56)
        box('#2a2422', x + side + 2, 206, 4, 50)
        box('#2a2422', x + side + 18, 206, 4, 50)
      }
      box('#1d1b1a', x + 51, 0, 2, 58)
      g.fillStyle = '#ffd98c'
      g.beginPath()
      g.arc(x + 52, 66, 13, 0, 7)
      g.fill()
    }
    if (kind === 'beauty') for (let k = 0; k < 4; k++) {
      box('#c98a9c', 90 + k * 240, 136, 62, 66)
      box('#a86c80', 80 + k * 240, 186, 82, 22)
      box('#8f9498', 116 + k * 240, 208, 10, 48)
    }
    if (kind === 'furniture') {
      for (const x of [40, 690]) {
        const color = pick(['#6a3f34', '#3f5466', '#7d6446'])
        box(color, x + 16, 172, 232, 50)
        box(color, x, 196, 36, 52)
        box(color, x + 228, 196, 36, 52)
        box(color, x + 30, 208, 204, 34)
        box('rgba(255,235,200,.2)', x + 38, 208, 92, 8)
        box('rgba(255,235,200,.2)', x + 134, 208, 92, 8)
        box('rgba(0,0,0,.35)', x + 20, 248, 224, 8)
      }
      box('#3a2a1e', 420, 196, 170, 10)
      for (const x of [428, 574]) box('#3a2a1e', x, 206, 8, 50)
      box('#c8c2b4', 470, 156, 40, 40)
      box('#31404a', 530, 164, 48, 32)
      for (const x of [350, 990]) {
        box('#2b2420', x - 2, 132, 5, 120)
        box('#2b2420', x - 18, 248, 36, 7)
        g.fillStyle = '#ffd690'
        g.beginPath()
        g.moveTo(x - 18, 100)
        g.lineTo(x + 18, 100)
        g.lineTo(x + 32, 138)
        g.lineTo(x - 32, 138)
        g.fill()
      }
    }
    if (kind === 'flowers') for (let k = 0; k < 17; k++) {
      const [x, y] = [30 + k * 60, 140 + rnd() * 34]
      bloom(x, y, 44)
      box(pick(['#5c6b72', '#39424a', '#a89c88']), x - 17, y + 34, 34, 120)
    }
    g.restore()
  })
  const posters: [string, string, string][] = [['ОТКРЫТО', '#1f7a3f', '#ffffff'], ['9:00–21:00', '#ffffff', '#22262b'], ['СКИДКИ', '#d6231e', '#ffe14a'], ['АКЦИЯ', '#f4c51c', '#b3161a'], ['С НОВЫМ|ГОДОМ!', '#17457d', '#ffffff'], ['НОВИНКА', '#e8762b', '#ffffff'], ['КАРТЫ|МИР', '#eef1f3', '#1f6f3a'], ['−20%', '#ffffff', '#d6231e']]
  posters.forEach(([text, back, ink], k) => {
    const [x, y] = [k * 256, KINDS.length * ROW]
    box(back, x, y, 256, ROW)
    g.strokeStyle = ink
    g.lineWidth = 6
    g.strokeRect(x + 12, y + 12, 232, 232)
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    text.split('|').forEach((line, i, all) => {
      g.font = '800 60px "Arial Narrow", Arial, sans-serif'
      g.font = `800 ${Math.min(76, (60 * 205) / g.measureText(line).width)}px "Arial Narrow", Arial, sans-serif`
      g.fillText(line, x + 128, y + 128 + (i - (all.length - 1) / 2) * 62)
    })
  })
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.flipY = false
  map.onUpdate = () => { c.width = c.height = 0 }
  return map
}

export type Front = { matrix: THREE.Matrix4; width: number; panes: number; kind: Kind; room?: number; shift?: number }

export const fronts: Front[] = []

export function addShopfronts(scene: THREE.Scene) {
  const geometry = new THREE.PlaneGeometry(1, 1)
  geometry.setAttribute('aShop', new THREE.InstancedBufferAttribute(new Float32Array(fronts.flatMap((f, i) => [f.room ?? f.width, f.panes, KINDS.indexOf(f.kind), i])), 4))
  geometry.setAttribute('aPart', new THREE.InstancedBufferAttribute(new Float32Array(fronts.flatMap((f) => [f.width, f.shift ?? 0])), 2))
  const material = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.06, metalness: 0, emissive: 0xffffff })
  material.defines = { ...material.defines, CLEAN: '' }
  const atlas = { value: drawInteriors() }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAtlas = atlas
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aShop; attribute vec2 aPart; flat varying vec4 vShop; varying vec2 vAt; varying vec3 vRay;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vShop = aShop;
        vAt = vec2(position.x * aPart.x + aPart.y, position.y * 2.2 + 1.2);
        vec3 ray = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        vRay = vec3(dot(ray, normalize(instanceMatrix[0].xyz)), ray.y, dot(ray, normalize(instanceMatrix[2].xyz)));`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAtlas; flat varying vec4 vShop; varying vec2 vAt; varying vec3 vRay;
        const float ROWS = ${(KINDS.length + 1).toFixed(1)};
        const float TALL = 2.75;
        vec4 look(float column, float row, vec2 at, float lod) {
          at = clamp(at, 0.012, 0.988);
          return textureLod(uAtlas, vec2((column + at.x) * 0.5, (row + 1.0 - at.y) / ROWS), lod);
        }`)
      .replace('#include <emissivemap_fragment>', `
        vec3 ray = vRay; ray.z = min(ray.z, -0.001);
        float lod = clamp(log2(length(vRay) * 0.13), 0.0, 4.0);
        float side = vShop.x * 0.5;
        const float DEEP = 4.2;
        vec3 reach = vec3(((ray.x > 0.0 ? side : -side) - vAt.x) / (abs(ray.x) < 1e-4 ? 1e-4 : ray.x), ((ray.y > 0.0 ? TALL : 0.0) - vAt.y) / (abs(ray.y) < 1e-4 ? 1e-4 : ray.y), DEEP / -ray.z);
        reach.xy = mix(reach.xy, vec2(1e6), lessThan(reach.xy, vec2(0.0)));
        float t = min(reach.x, min(reach.y, reach.z));
        vec3 hit = vec3(vAt, 0.0) + ray * t;
        vec3 room;
        if (t == reach.z) room = look(0.0, vShop.z, vec2(hit.x / vShop.x + 0.5, hit.y / TALL), lod).rgb;
        else if (t == reach.x) room = look(0.0, vShop.z, vec2(-hit.z / vShop.x + 0.1, hit.y / TALL), lod).rgb * 0.75;
        else if (ray.y > 0.0) {
          vec2 lamp = abs(fract(vec2(hit.x / 2.4, hit.z / 1.4)) - 0.5);
          room = mix(vec3(0.62), vec3(2.6, 2.5, 2.3), step(lamp.x, 0.3) * step(lamp.y, 0.1));
        } else {
          vec2 tile = abs(fract(hit.xz / 0.6) - 0.5);
          room = vec3(0.36, 0.33, 0.29) * (1.0 - 0.35 * smoothstep(0.47, 0.49, max(tile.x, tile.y)) * step(lod, 2.0));
        }
        room *= 1.0 - 0.32 * clamp(-hit.z / DEEP, 0.0, 1.0);
        float middle = 1.5 / -ray.z;
        if (middle < t) {
          vec2 at = vAt + ray.xy * middle;
          vec4 thing = look(1.0, vShop.z, vec2(at.x / vShop.x + 0.5, at.y / TALL), lod);
          room = mix(room, thing.rgb / max(thing.a, 0.01), smoothstep(0.3, 0.7, thing.a));
        }
        float warm = fract(vShop.w * 0.37);
        vec3 lit = room * mix(vec3(1.0, 0.86, 0.68), vec3(0.95, 0.98, 1.0), warm) * 0.62;
        float pane = (vAt.x / vShop.x + 0.5) * vShop.y;
        float own = fract(sin(floor(pane) * 12.9 + vShop.w * 78.2) * 43758.5);
        float door = floor(vShop.y * 0.5);
        float show = floor(pane) == door ? floor(mod(vShop.w, 2.0)) : own > 0.45 ? 2.0 + floor(own * 97.0 - 6.0 * floor(own * 97.0 / 6.0)) : -1.0;
        vec2 size = floor(pane) == door ? vec2(0.34) : vec2(0.62);
        vec2 poster = (vec2((fract(pane) - 0.5) * vShop.x / vShop.y, vAt.y - 1.45) / size) + 0.5;
        if (show >= 0.0 && all(greaterThan(poster, vec2(0.0))) && all(lessThan(poster, vec2(1.0))))
          lit = textureLod(uAtlas, vec2((show + clamp(poster.x, 0.02, 0.98)) / 8.0, (ROWS - clamp(poster.y, 0.02, 0.98)) / ROWS), lod + 0.6).rgb * 0.5;
        totalEmissiveRadiance = lit * emissive;`)
  }
  const glass = new THREE.InstancedMesh(geometry, material, fronts.length)
  fronts.forEach((f, i) => glass.setMatrixAt(i, f.matrix))
  glass.receiveShadow = true
  scene.add(glass)
}
