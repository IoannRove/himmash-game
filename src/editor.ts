import map from './map.json'
import { POND, within } from './terrain'
import { advise, people, simulate, type Advice, type Result } from './flows'
import { along, BIKE, blank, blocks, BUFFER, crossings, design, DRIVE, empty, felled, foot, loaded, minWidth, nodes, pack, ringFor, roomFor, shapeOf, stops, unpack, type Built, type Crossing, type CrossEdit, type Project, type Ring, type Street, type StreetEdit } from './project'

type Pick = { kind: 'block'; id: string; s: number } | { kind: 'cross'; x: number; z: number } | { kind: 'node'; id: string } | { kind: 'stop'; id: string } | null
type Game = { me: () => { x: number; z: number; yaw: number }; walk: (x: number, z: number, yaw: number) => void; rebuild: (plan: string) => void; host: () => boolean; toggle: (open: boolean) => void }

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!
const num = (v: number, digits = 1) => v.toFixed(digits).replace('.', ',').replace(/,0+$/, '')
const time = (s: number) => (s < 90 ? `${num(s, s < 20 ? 1 : 0)} с` : `${Math.floor(Math.round(s) / 60)} мин ${Math.round(s) % 60} с`)
const cars = (v: number) => `${(Math.round(v / 10) * 10).toLocaleString('ru-RU')}`
const names = new Map(blocks.map((b) => [b.id, b]))

const buildings = new Path2D()
for (const { pts } of map.buildings) {
  pts.forEach(([x, z], i) => (i ? buildings.lineTo(x, z) : buildings.moveTo(x, z)))
  buildings.closePath()
}
const parks = new Path2D()
const lots = map.areas.filter((a) => a.kind === 'parking')
for (const { pts } of map.areas.filter((a) => a.kind !== 'parking')) {
  pts.forEach(([x, z], i) => (i ? parks.lineTo(x, z) : parks.moveTo(x, z)))
  parks.closePath()
}
const parking = new Path2D()
for (const { pts } of lots) {
  pts.forEach(([x, z], i) => (i ? parking.lineTo(x, z) : parking.moveTo(x, z)))
  parking.closePath()
}
const pond = new Path2D()
POND.forEach(([x, z], i) => (i ? pond.lineTo(x, z) : pond.moveTo(x, z)))

export function example() {
  const p = empty('Выделенка Грибоедова – Инженерная')
  const { line } = design(p)
  for (const b of blocks) {
    if (!b.inside || !/Грибоедова|Инженерная/.test(b.name) || !line.some((q) => foot(b.pts, q[0], q[1]).gap < 1)) continue
    const lanes = b.oneway ? 2 : 4
    const lane = Math.min(3.25, Math.floor((roomFor(b) / lanes) * 20) / 20)
    if (lane >= 3) p.streets[b.id] = { lanes, lane, bus: true }
  }
  return p
}

export function createEditor(game: Game) {
  const canvas = $<HTMLCanvasElement>('#sheet')
  const g = canvas.getContext('2d')!
  const panel = $('#side')
  const plain = design(empty())
  const before = simulate(plain)
  const stored: string[] = JSON.parse(localStorage.getItem('himmash-projects') ?? '[]')
  let shelf = stored.flatMap((text) => unpack(text) ?? [])
  let current = Number(localStorage.getItem('himmash-project') ?? 0)
  if (loaded) {
    const found = shelf.findIndex((p) => pack(p) === pack(loaded!))
    current = found >= 0 ? found : shelf.push(structuredClone(loaded)) - 1
  }
  if (!shelf[current]) current = 0
  if (!shelf.length) shelf = [empty()]
  let draft = shelf[current]
  let plan: Built = design(draft)
  let after: Result = simulate(plan)
  let pick: Pick = null
  let real = false
  let traffic = false
  let open = false
  let note = ''
  let run = 0
  let past: string[] = []
  const view = { x: 120, z: 130, k: 0.9 }

  const save = () => {
    localStorage.setItem('himmash-projects', JSON.stringify(shelf.map(pack)))
    localStorage.setItem('himmash-project', String(current))
  }
  const refresh = () => {
    plan = design(draft)
    after = simulate(plan)
    save()
    render()
  }
  const edit = (change: () => void) => {
    past = [...past.slice(-40), JSON.stringify(draft)]
    note = ''
    real = false
    change()
    refresh()
  }
  const swap = (next: Project) => {
    shelf[current] = draft = next
  }

  const setStreet = (id: string, patch: StreetEdit) => edit(() => {
    const block = names.get(id)!
    const shape = shapeOf(block, draft.streets[id])
    const next = { lanes: shape.lanes, lane: Math.max(2.75, Math.min(4.25, shape.lane)), bike: shape.bike, bus: shape.bus, ...patch }
    const least = block.oneway ? 2 : 4
    if (patch.bus && next.lanes < least) Object.assign(next, { lanes: least, lane: Math.min(3.25, next.lane) })
    if (next.lanes < least) next.bus = false
    const room = roomFor(block)
    const extra = next.bike ? 2 * (BIKE + BUFFER) : 0
    if (minWidth(next) > room + 0.05) {
      const fit = Math.floor(((room - extra) / next.lanes) * 20) / 20
      if (fit < 2.75) {
        note = `Не поместится: нужно хотя бы ${num(next.lanes * 2.75 + extra)} м, а здесь не больше ${num(room)} м. Дальше дома, остановка или соседняя дорога.`
        return
      }
      note = `Полосы стали по ${num(fit, 2)} м: шире не помещается, предел здесь ${num(room)} м.`
      next.lane = fit
    }
    draft.streets[id] = next
  })
  const setCross = (c: { x: number; z: number }, patch: Partial<CrossEdit>) => edit(() => {
    const native = crossings.find((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3)
    const shown = plan.crossings.find((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3)
    const at = draft.crossings.findIndex((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3)
    const next: CrossEdit = { x: c.x, z: c.z, gone: false, raised: !!shown?.raised, narrow: !!shown?.narrow, isle: !!shown?.isle, light: shown?.light ?? native?.light ?? false, ...patch }
    if (at >= 0) draft.crossings.splice(at, 1)
    const same = native && !next.gone && !next.raised && !next.narrow && !next.isle && next.light === native.light
    if (!same && (native || !next.gone)) draft.crossings.push(next)
  })
  const setNode = (id: string, patch: { light?: boolean; ring?: boolean }) => edit(() => {
    const next = { ...draft.nodes[id], ...patch }
    if (next.light === nodes.find((n) => n.id === id)!.light) delete next.light
    if (!next.ring && next.light === undefined) delete draft.nodes[id]
    else draft.nodes[id] = next
  })

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const made = document.createElement(tag)
    Object.assign(made, props)
    made.append(...children)
    return made
  }
  const toggle = (label: string, hint: string, on: boolean, act: (on: boolean) => void, disabled = false) => {
    const input = el('input', { type: 'checkbox', checked: on, disabled })
    input.addEventListener('change', () => act(input.checked))
    return el('label', { className: `switch${disabled ? ' off' : ''}` }, input, el('span', {}, el('b', {}, label), el('small', {}, hint)))
  }
  const button = (label: string, act: () => void, className = '') => {
    const made = el('button', { type: 'button', className }, label)
    made.addEventListener('click', act)
    return made
  }
  const table = (rows: [string, string, string, number][]) => el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'сейчас'), el('th', {}, 'станет'))), el('tbody', {}, ...rows.map(([name, was, now, turn]) => el('tr', {}, el('td', {}, name), el('td', {}, was), el('td', { className: was === now ? '' : turn < 0 ? 'good' : 'bad' }, was === now ? 'так же' : now)))))

  const section = (title: string, street: Pick & { kind: 'block' } | { kind: 'cross'; x: number; z: number }, built: Built, project: Project | null, wide: number) => {
    const c = street.kind === 'cross' ? built.crossings.find((o) => Math.hypot(o.x - street.x, o.z - street.z) < 3) : undefined
    const block = names.get(street.kind === 'block' ? street.id : c?.block ?? crossings.find((o) => Math.hypot(o.x - street.x, o.z - street.z) < 3)!.block)!
    const shape = shapeOf(block, project?.streets[block.id])
    const [w, h] = [372, 128]
    const picture = el('canvas', { width: w * 2, height: h * 2, className: 'section' })
    const q = picture.getContext('2d')!
    const m = (w * 2) / (wide + 7)
    const zero = w
    const floor = 176
    const X = (o: number) => zero + o * m
    const width = c?.width ?? shape.width
    const rise = c?.raised ? 0.13 * m * 1.6 : 0
    const kerb = 0.15 * m * 1.6
    q.fillStyle = '#f0e9dc'
    q.fillRect(0, 0, w * 2, h * 2)
    q.fillStyle = '#b9ada2'
    q.fillRect(0, floor - kerb, X(-width / 2), 34 + kerb)
    q.fillRect(X(width / 2), floor - kerb, w * 2, 34 + kerb)
    q.fillStyle = c?.raised ? '#a4604c' : '#77727c'
    q.fillRect(X(-width / 2), floor - rise, width * m, 34 + rise)
    const man = (o: number, up: number, color: string) => {
      q.fillStyle = color
      q.beginPath()
      q.arc(X(o), up - 1.62 * m, 0.14 * m, 0, 7)
      q.fill()
      q.beginPath()
      q.roundRect(X(o) - 0.22 * m, up - 1.45 * m, 0.44 * m, 0.8 * m, 0.12 * m)
      q.fill()
      q.fillRect(X(o) - 0.17 * m, up - 0.7 * m, 0.13 * m, 0.7 * m)
      q.fillRect(X(o) + 0.04 * m, up - 0.7 * m, 0.13 * m, 0.7 * m)
    }
    const vehicle = (o: number, bus: boolean) => {
      const [half, tall] = bus ? [1.25, 3.1] : [0.9, 1.45]
      q.fillStyle = '#2b2730'
      for (const s of [-1, 1]) q.fillRect(X(o + s * (half - 0.22)) - 0.12 * m, floor - rise - 0.35 * m, 0.24 * m, 0.35 * m)
      q.fillStyle = bus ? '#d99a1c' : '#4b6c8f'
      q.beginPath()
      q.roundRect(X(o - half), floor - rise - tall * m, half * 2 * m, (tall - 0.22) * m, 0.2 * m)
      q.fill()
      q.fillStyle = '#d9e6ee'
      q.beginPath()
      q.roundRect(X(o - half + 0.18), floor - rise - (tall - 0.2) * m, (half * 2 - 0.36) * m, (bus ? 1.3 : 0.5) * m, 0.1 * m)
      q.fill()
    }
    const marks: [number, number, string][] = []
    man(-width / 2 - 1.1, floor - kerb, '#8a3f4d')
    man(width / 2 + 1.4, floor - kerb, '#3f6f5c')
    if (c) {
      if (c.isle) {
        q.fillStyle = '#b9ada2'
        q.fillRect(X(-c.isle / 2), floor - rise - kerb, c.isle * m, kerb)
        man(0, floor - kerb, '#8a3f4d')
        marks.push([-width / 2, -c.isle / 2, ''], [-c.isle / 2, c.isle / 2, 'островок'], [c.isle / 2, width / 2, ''])
      } else {
        man(-width / 2 + 1.4, floor - rise, '#8a3f4d')
        marks.push([-width / 2, width / 2, 'переход'])
      }
    } else {
      const extra = shape.bike ? BIKE + BUFFER : 0
      if (shape.bike) for (const s of [-1, 1]) {
        q.fillStyle = '#a8443a'
        q.fillRect(X(s * (width / 2) - (s > 0 ? BIKE : 0)), floor, BIKE * m, 10)
        q.fillStyle = '#d9541e'
        q.fillRect(X(s * (width / 2 - BIKE - BUFFER / 2)) - 3, floor - 0.75 * m, 6, 0.75 * m)
        man(s * (width / 2 - BIKE / 2), floor - 0.35 * m, '#2f5d50')
        q.strokeStyle = '#2b2730'
        q.lineWidth = 4
        q.beginPath()
        q.ellipse(X(s * (width / 2 - BIKE / 2)), floor - 0.33 * m, 4, 0.33 * m, 0, 0, 7)
        q.stroke()
        marks.push([s > 0 ? width / 2 - BIKE : -width / 2, s > 0 ? width / 2 : -width / 2 + BIKE, 'вело'])
      }
      for (let i = 0; i < shape.lanes; i++) {
        const from = -width / 2 + extra + i * shape.lane
        const bus = shape.bus && (i === shape.lanes - 1 || (!block.oneway && i === 0))
        q.fillStyle = '#f6f2ea'
        if (i) q.fillRect(X(from) - 2, floor, 4, 8)
        vehicle(from + shape.lane / 2, bus)
        marks.push([from, from + shape.lane, bus ? 'троллейбус' : 'полоса'])
      }
    }
    q.fillStyle = q.strokeStyle = '#3c3238'
    q.lineWidth = 2
    q.textAlign = 'center'
    for (const [a, b, label] of marks) {
      q.beginPath()
      q.moveTo(X(a) + 2, 218)
      q.lineTo(X(b) - 2, 218)
      for (const e of [X(a) + 2, X(b) - 2]) {
        q.moveTo(e, 212)
        q.lineTo(e, 224)
      }
      q.stroke()
      q.font = '700 22px Arial Narrow, Arial'
      q.fillText(num(b - a, 2), X((a + b) / 2), 246)
      if (label && (b - a) * m > 76) {
        q.font = '18px Arial Narrow, Arial'
        q.fillStyle = '#ffffff'
        q.fillText(label, X((a + b) / 2), 200)
        q.fillStyle = '#3c3238'
      }
    }
    return el('figure', {}, picture, el('figcaption', {}, `${title}: ${c ? 'переход' : 'дорога'} ${num(width, 2)} м`))
  }

  const lost = () => {
    const cut = felled(plan).length
    let area = 0
    for (const r of plan.roads) if (r.lanes || r.ring) for (let s = 0, len = r.pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0); s < len; s += 2) {
      const p = along(r.pts, s)
      for (let o = -r.width / 2 + 0.5; o < r.width / 2; o += 1) {
        const [x, z] = [p.x - p.d[1] * o, p.z + p.d[0] * o]
        if (lots.some(({ pts }) => pts.reduce((odd, a, i) => { const b = pts[(i + 1) % pts.length]; return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !odd : odd }, false)) && !blocks.some((b) => foot(b.pts, x, z).gap < b.width / 2)) area += 2
      }
    }
    const places = Math.round(area / 13)
    return cut || places ? `Ради проекта уберут деревьев: ${cut}, мест на парковках: примерно ${places}.` : 'Ни одно дерево и ни одно парковочное место не пострадает.'
  }

  const metrics = () => table([
    ['Поездка на машине', time(before.trip), time(after.trip), after.trip - before.trip],
    ['Троллейбус через район', time(before.bus), time(after.bus), after.bus - before.bus],
    ['Пешеход ждёт у перехода', time(before.wait), time(after.wait), after.wait - before.wait],
    ['Идти по дороге за раз', `${num(before.across)} м`, `${num(after.across)} м`, after.across - before.across],
    ['Скорость машин у перехода', `${Math.round(before.pace)} км/ч`, `${Math.round(after.pace)} км/ч`, after.pace - before.pace],
  ])

  const tips = (title: string, only?: { block?: string; node?: string; cross?: { x: number; z: number } }) => {
    const box = el('div', { className: 'tips' }, el('h3', {}, title), el('p', { className: 'quiet' }, 'Считаю варианты…'))
    const mine = ++run
    advise(draft, after, () => mine !== run || !open, only).then((list: Advice[]) => {
      if (mine !== run) return
      box.lastChild!.remove()
      if (!list.length) box.append(el('p', { className: 'quiet' }, only ? 'Модель не нашла здесь правки, которая улучшит показатели.' : 'Модель больше не видит правок, которые улучшат показатели.'))
      for (const t of list) {
        const gains = ([['поездка', time(after.trip), time(t.result.trip)], ['троллейбус', time(after.bus), time(t.result.bus)], ['ожидание у перехода', time(after.wait), time(t.result.wait)], ['длина перехода', `${num(after.across)} м`, `${num(t.result.across)} м`], ['скорость у перехода', `${num(after.pace)} км/ч`, `${num(t.result.pace)} км/ч`]] as const).filter(([, a, b]) => a !== b)
        const show = button('Показать', () => {
          Object.assign(view, { x: t.at[0], z: t.at[1], k: Math.max(view.k, 3.5) })
          pick = { kind: 'block', id: t.block, s: foot(names.get(t.block)!.pts, t.at[0], t.at[1]).s }
          render()
        }, 'ghost')
        const apply = button('Применить', () => edit(() => swap(t.next)))
        box.append(el('article', {}, el('b', {}, only ? t.title : `${t.title}: ${names.get(t.block)?.name || 'проезд'}`), el('p', {}, t.why), el('p', { className: 'quiet' }, gains.length ? `В среднем по району: ${gains.map(([name, a, b]) => `${name} ${a} → ${b}`).join(', ')}.` : 'Средние показатели района почти не изменятся.'), el('div', { className: 'row' }, apply, ...(only ? [] : [show]))))
      }
    })
    return box
  }

  const fill = () => {
    if (pick?.kind === 'cross' && ![...plan.crossings, ...crossings].some((o) => pick?.kind === 'cross' && Math.hypot(o.x - pick.x, o.z - pick.z) < 3)) pick = null
    const parts: (Node | string)[] = []
    const back = () => button('← Весь район', () => {
      pick = null
      note = ''
      render()
    }, 'ghost')
    if (note) parts.push(el('p', { className: 'warn', role: 'status' }, note))
    if (real) {
      parts.push(el('h2', {}, 'Как сейчас'), el('p', {}, 'Это район без изменений. Переключи на «Мой проект», чтобы править улицы.'), metrics())
      run++
    } else if (!pick) {
      const list = el('details', {}, el('summary', {}, 'Как посчитано'),
        el('p', {}, `Это оценка, а не замеры: открытых подсчётов машин на улицах Химмаша нет. Жителей посчитали по домам на карте и их этажам, вышло около ${people.toLocaleString('ru-RU')}. Машин взяли 417 на тысячу жителей, это данные по Екатеринбургу за 2019 год. Дальше допущение: в утренний час пик выезжают 30 машин из ста.`),
        el('p', {}, 'Модель отправляет их по самым быстрым дорогам и учитывает очереди на перекрёстках. Сравнивать «сейчас» и «станет» можно, а верить каждой секунде не стоит.'))
      parts.push(el('h2', {}, 'Район целиком'), el('p', {}, 'Нажми на улицу, перекрёсток, переход или остановку и поменяй её.'), metrics(), el('p', { className: 'quiet' }, `Оценка для утреннего часа пик. ${lost()}`), list, tips('Где начать'))
    } else if (pick.kind === 'block') {
      const { id, s } = pick
      const b = names.get(id)!
      const shape = shapeOf(b, draft.streets[id])
      const room = roomFor(b)
      const count = el('div', { className: 'seg', role: 'group', ariaLabel: 'Число полос' }, ...(b.oneway ? [1, 2] : [2, 4]).map((n) => {
        const made = button(String(n), () => setStreet(id, { lanes: n }))
        made.ariaPressed = String(shape.lanes === n)
        return made
      }))
      const slider = el('input', { type: 'range', min: '2.75', max: '4.25', step: '0.05', value: String(shape.lane), ariaLabel: 'Ширина полосы' })
      const shown = el('output', {}, `${num(shape.lane, 2)} м`)
      slider.addEventListener('input', () => { shown.textContent = `${num(+slider.value, 2)} м` })
      slider.addEventListener('change', () => setStreet(id, { lane: +slider.value }))
      const wide = Math.max(b.width, shape.width)
      parts.push(back(), el('h2', {}, b.name || 'Проезд без названия'), el('p', {}, `Участок ${Math.round(b.len)} м, ${b.oneway ? 'одностороннее движение' : 'движение в обе стороны'}. Машин в час: примерно ${cars(before.flow.get(id) ?? 0)}${cars(before.flow.get(id) ?? 0) === cars(after.flow.get(id) ?? 0) ? '' : `, станет ${cars(after.flow.get(id) ?? 0)}`} (оценка).`),
        section('Сейчас', { kind: 'block', id, s }, plain, null, wide), ...(draft.streets[id] ? [section('Станет', { kind: 'block', id, s }, plan, draft, wide)] : []),
        el('div', { className: 'field' }, el('span', {}, 'Полос'), count), el('div', { className: 'field' }, el('span', {}, 'Ширина полосы'), slider, shown),
        toggle('Велополосы', 'По полтора метра с каждой стороны, за столбиками', shape.bike, (on) => setStreet(id, { bike: on })),
        toggle('Полоса для троллейбуса', b.oneway ? 'Крайняя правая из двух полос' : 'Крайняя полоса в каждую сторону, всего четыре', shape.bus, (on) => setStreet(id, { bus: on, ...(on || draft.streets[id] === undefined ? {} : { lanes: 2 }) })),
        el('p', { className: 'quiet' }, `Помещается не больше ${num(room)} м, тротуары останутся не уже двух метров. ${lost()}`))
      const here = along(b.pts, s)
      const crowded = plan.crossings.some((c) => Math.hypot(c.x - here.x, c.z - here.z) < 18) || nodes.some((n) => n.pts.some((q) => Math.hypot(q[0] - here.x, q[1] - here.z) < 12)) || plan.rings.some((r) => Math.hypot(r.x - here.x, r.z - here.z) < r.r + 16)
      const row = el('div', { className: 'row' })
      const add = button('Добавить переход у метки', () => {
        setCross(here, {})
        pick = { kind: 'cross', x: here.x, z: here.z }
        render()
      })
      add.disabled = crowded || !within(here.x, here.z, 8)
      row.append(add)
      if (draft.streets[id]) row.append(button('Как было', () => edit(() => { delete draft.streets[id] }), 'ghost'))
      parts.push(row, ...(crowded ? [el('p', { className: 'quiet' }, 'Здесь переход не поставить: рядом уже есть переход или перекрёсток. Нажми на улицу подальше.')] : []))
      for (const o of stops.filter((t) => t.block === id)) parts.push(button(`Остановка «${o.name}»`, () => {
        pick = { kind: 'stop', id: o.id }
        render()
      }, 'ghost'))
      parts.push(tips('Что тут можно улучшить', { block: id }))
    } else if (pick.kind === 'cross') {
      const spot = pick
      const c = plan.crossings.find((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 3)
      const native = crossings.find((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 3)
      const b = names.get((c ?? native)!.block)!
      parts.push(back(), el('h2', {}, 'Переход'), el('p', {}, b.name || 'Проезд без названия'))
      if (!c) parts.push(el('p', {}, 'Этот переход в проекте убран.'), button('Вернуть переход', () => setCross(spot, { gone: false })))
      else {
        const can = (patch: Partial<CrossEdit>, key: 'narrow' | 'isle') => {
          const trial = structuredClone(draft)
          trial.crossings = trial.crossings.filter((o) => Math.hypot(o.x - spot.x, o.z - spot.z) >= 3)
          trial.crossings.push({ x: spot.x, z: spot.z, raised: c.raised, narrow: c.narrow, isle: !!c.isle, light: c.light, ...patch })
          return !!design(trial).crossings.find((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 3)?.[key]
        }
        const wide = Math.max(native ? b.width : 0, c.full)
        const key = `${Math.round(c.x)}_${Math.round(c.z)}`
        const [was, now] = [before.cross.get(key), after.cross.get(key)!]
        if (native) parts.push(section('Сейчас', spot, plain, null, wide))
        if (!native || draft.crossings.some((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < 3) || draft.streets[b.id]) parts.push(section('Станет', spot, plan, draft, wide))
        if (c.auto) parts.push(el('p', {}, 'Этот переход появляется вместе с кольцом.'))
        else {
          const [narrow, isle] = [can({ narrow: true }, 'narrow'), can({ isle: true }, 'isle')]
          parts.push(
            toggle('Приподнятый', 'Дорога поднята до тротуара, машины притормаживают', c.raised, (on) => setCross(spot, { raised: on })),
            toggle('Сужение дороги', narrow ? 'Тротуар выступает к переходу, идти меньше' : 'Не выйдет: дорога и так узкая либо занята велополосами', c.narrow, (on) => setCross(spot, { narrow: on }), !narrow && !c.narrow),
            toggle('Островок посередине', isle ? 'Можно переждать на полпути' : b.oneway ? 'Не нужен: движение одностороннее' : 'Не поместится: дорога уже 7 м', !!c.isle, (on) => setCross(spot, { isle: on }), !isle && !c.isle),
            toggle('Светофор', 'Машины стоят на красный, пешеход ждёт свой сигнал', c.light, (on) => setCross(spot, { light: on })),
            button('Убрать переход', () => {
              if (!native) pick = { kind: 'block', id: b.id, s: c.s }
              setCross(spot, { gone: true })
            }, 'ghost'))
        }
        parts.push(table([
          ['Пешеход ждёт', was ? time(was.wait) : 'нет', time(now.wait), now.wait - (was?.wait ?? 0)],
          ['Идти по дороге за раз', was ? `${num(was.across)} м` : 'нет', `${num(now.across)} м`, now.across - (was?.across ?? 99)],
          ['Скорость машин', was ? `${Math.round(was.pace)} км/ч` : 'нет', `${Math.round(now.pace)} км/ч`, now.pace - (was?.pace ?? 99)],
        ]), el('p', { className: 'quiet' }, 'Оценка для этого перехода в утренний час пик.'))
        if (!c.auto) parts.push(tips('Что тут можно улучшить', { cross: spot }))
      }
    } else if (pick.kind === 'node') {
      const n = nodes.find((o) => o.id === (pick as { id: string }).id)!
      const size = ringFor(n)
      const state = draft.nodes[n.id]
      const lit = state?.light ?? n.light
      parts.push(back(), el('h2', {}, 'Перекрёсток'), el('p', {}, n.name),
        toggle('Кольцо', size ? `Диаметр островка с фартуком ${num(size.r * 2 - size.width)} м, едут медленно и без светофора` : 'Не поместится: мешают дома, остановка или соседний перекрёсток', !!state?.ring, (on) => setNode(n.id, { ring: on }), !size),
        toggle('Светофор', state?.ring ? 'На кольце светофор не нужен' : 'Половину времени каждая улица стоит на красном', lit && !state?.ring, (on) => setNode(n.id, { light: on }), !!state?.ring),
        metrics(), el('p', { className: 'quiet' }, `Оценка по всему району. ${lost()}`), tips('Что тут можно улучшить', { node: n.id }))
    } else {
      const o = stops.find((t) => t.id === (pick as { id: string }).id)!
      const on = draft.stops.includes(o.id)
      parts.push(back(), el('h2', {}, `Остановка «${o.name}»`), el('p', {}, names.get(o.block)!.name),
        toggle('Венская остановка', 'Дорога у остановки поднята вровень с тротуаром: в троллейбус входят без ступеньки вниз, машины едут тише', on, (yes) => edit(() => { draft.stops = yes ? [...draft.stops, o.id] : draft.stops.filter((id) => id !== o.id) })),
        metrics(), el('p', { className: 'quiet' }, 'Оценка по всему району в утренний час пик.'))
      run++
    }
    const top = panel.scrollTop
    panel.replaceChildren(...parts)
    panel.scrollTop = top
  }

  const target = () => {
    if (!pick) return null
    if (pick.kind === 'node') {
      const n = nodes.find((o) => o.id === (pick as { id: string }).id)!
      const b = blocks.filter((o) => o.pts.some((p) => n.pts.some((q) => q[0] === p[0] && q[1] === p[1])))[0]
      const head = n.pts.some((q) => q[0] === b.pts[0][0] && q[1] === b.pts[0][1])
      const p = along(head ? b.pts : [...b.pts].reverse(), Math.min(b.len - 1, (ringFor(n)?.r ?? 8) + 14))
      const off = b.width / 2 + 3
      const [x, z] = [p.x - p.d[1] * off, p.z + p.d[0] * off]
      return { x, z, yaw: Math.atan2(n.x - x, n.z - z) }
    }
    const stop = pick.kind === 'stop' && stops.find((o) => o.id === (pick as { id: string }).id)
    if (stop) {
      const p = along(names.get(stop.block)!.pts, stop.s - 12)
      return { x: p.x + (stop.x - along(names.get(stop.block)!.pts, stop.s).x), z: p.z + (stop.z - along(names.get(stop.block)!.pts, stop.s).z), yaw: Math.atan2(p.d[0], p.d[1]) }
    }
    const spot = pick.kind === 'cross' ? pick : along(names.get((pick as { id: string }).id)!.pts, (pick as { s: number }).s)
    const b = pick.kind === 'cross' ? blocks.map((o) => ({ o, gap: foot(o.pts, spot.x, spot.z).gap })).sort((m, n) => m.gap - n.gap)[0].o : names.get((pick as { id: string }).id)!
    const p = along(b.pts, Math.max(0, foot(b.pts, spot.x, spot.z).s - 9))
    const off = shapeOf(b, draft.streets[b.id]).width / 2 + 2.6
    const [x, z] = [p.x - p.d[1] * off, p.z + p.d[0] * off]
    return { x, z, yaw: Math.atan2(spot.x - x, spot.z - z) }
  }
  const wanted = () => (real || blank(draft) ? '' : pack(draft))
  const built = () => (loaded && wanted() ? pack({ ...draft, name: '' }) === pack({ ...loaded, name: '' }) : !loaded && !wanted())

  const go = $<HTMLButtonElement>('#go-build')
  go.addEventListener('click', () => {
    const me = game.me()
    const spot = target() ?? me
    if (built()) {
      close()
      if (pick) game.walk(spot.x, spot.z, spot.yaw)
      return
    }
    save()
    sessionStorage.setItem('himmash-walk', JSON.stringify([spot.x, spot.z, spot.yaw]))
    go.disabled = true
    go.textContent = 'Строю…'
    game.rebuild(wanted())
  })

  const render = () => {
    if (!open) return
    fill()
    const same = built()
    go.textContent = same ? (pick ? 'Пройтись здесь' : 'Вернуться на улицу') : pick ? 'Построить и пройтись здесь' : 'Построить'
    $('#city-note').textContent = !same && !game.host() ? 'Ты в гостях: свой район построится в твоей комнате.' : same ? 'Этот вариант уже построен.' : ''
    $('#city-now').ariaPressed = String(real)
    $('#city-mine').ariaPressed = String(!real)
    $('#city-flow').ariaPressed = String(traffic)
    $<HTMLButtonElement>('#city-undo').disabled = !past.length
    const list = $<HTMLSelectElement>('#city-list')
    list.replaceChildren(...shelf.map((p, i) => el('option', { value: String(i), textContent: p.name, selected: i === current })), el('option', { value: 'new', textContent: '+ Новый проект' }), el('option', { value: 'example', textContent: '+ Пример: выделенка для троллейбуса' }))
    const name = $<HTMLInputElement>('#city-name')
    if (document.activeElement !== name) name.value = draft.name
    draw()
  }

  const line = (pts: number[][]) => {
    g.beginPath()
    pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)))
  }
  const shifted = (pts: number[][], off: number) => {
    g.beginPath()
    pts.forEach((p, i) => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      g[i ? 'lineTo' : 'moveTo'](p[0] - ((b[1] - a[1]) / len) * off, p[1] + ((b[0] - a[0]) / len) * off)
    })
  }
  const road = (r: Street) => {
    if (!r.widths) {
      g.lineWidth = r.width
      line(r.pts)
      g.stroke()
      return
    }
    for (let i = 1; i < r.pts.length; i++) {
      g.lineWidth = (r.widths[i] + r.widths[i - 1]) / 2
      line([r.pts[i - 1], r.pts[i]])
      g.stroke()
    }
  }
  const draw = () => {
    if (!open) return
    const dpr = Math.min(2, devicePixelRatio)
    const [w, h] = [canvas.clientWidth, canvas.clientHeight]
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) Object.assign(canvas, { width: Math.round(w * dpr), height: Math.round(h * dpr) })
    const shown = real ? plain : plan
    const result = real ? before : after
    const k = view.k
    const px = 1 / k
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#e6dfd1'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.setTransform(k * dpr, 0, 0, k * dpr, (w / 2 - view.x * k) * dpr, (h / 2 - view.z * k) * dpr)
    const seen = (r: { pts: number[][] }) => r.pts.some(([x, z]) => Math.abs(x - view.x) < w / k && Math.abs(z - view.z) < h / k) || r.pts.length < 6
    g.lineJoin = 'round'
    g.fillStyle = '#a8c4d4'
    g.fill(pond)
    g.fillStyle = '#d3dcc0'
    g.fill(parks)
    g.fillStyle = '#d5cdc2'
    g.fill(parking)
    g.lineCap = 'round'
    for (const r of shown.roads) if (!DRIVE.includes(r.kind) && seen(r)) {
      g.strokeStyle = r.kind === 'service' ? '#c3bab0' : '#f5efe4'
      g.lineWidth = Math.max(px, r.width)
      line(r.pts)
      g.stroke()
    }
    const streets = shown.roads.filter((r) => DRIVE.includes(r.kind) && seen(r))
    g.strokeStyle = '#f5efe4'
    for (const r of streets) {
      g.lineWidth = Math.max(...(r.widths ?? [r.width]), r.width) + 6
      line(r.pts)
      g.stroke()
    }
    g.lineCap = 'butt'
    if (!real) for (const r of streets) if (r.lanes || r.widths || r.ring) {
      g.strokeStyle = '#ff7a45'
      g.lineWidth = r.width + 5 * px
      line(r.pts)
      g.stroke()
    }
    g.lineCap = 'round'
    for (const t of shown.strips) if (t.kind === 'bulb') {
      g.strokeStyle = '#a79c92'
      g.lineCap = 'butt'
      g.lineWidth = t.to * 2
      line(t.pts.filter((p) => Math.abs(p[4]) < t.flat + t.ramp / 2))
      g.stroke()
    }
    g.strokeStyle = '#77727c'
    for (const r of streets) {
      g.lineCap = r.widths ? 'butt' : 'round'
      road(r)
    }
    g.lineCap = 'butt'
    g.fillStyle = '#c4aea2'
    g.fill(buildings)
    g.strokeStyle = '#a58e83'
    g.lineWidth = px
    g.stroke(buildings)

    for (const r of streets) {
      if (r.bike) for (const s of [-1, 1]) {
        g.strokeStyle = '#a8443a'
        g.lineWidth = BIKE
        shifted(r.pts, s * (r.width / 2 - BIKE / 2))
        g.stroke()
      }
      if (r.bus && r.lanes && r.lane) for (const s of r.oneway ? [1] : [-1, 1]) {
        g.strokeStyle = '#d9a93b'
        g.lineWidth = r.lane - 0.3
        shifted(r.pts, s * (r.lanes * r.lane / 2 - r.lane / 2))
        g.stroke()
      }
      if (k < 2.2 || r.ring) continue
      g.strokeStyle = '#f4f1ea'
      g.lineWidth = 0.18
      g.setLineDash([3, 5])
      if (!r.oneway || r.width >= 8) {
        line(r.pts)
        g.stroke()
      }
      if (r.lanes === 4 && r.lane) for (const s of [-1, 1]) {
        shifted(r.pts, s * r.lane)
        g.stroke()
      }
      g.setLineDash([])
    }
    for (const t of shown.strips) if (t.kind !== 'bulb') {
      g.strokeStyle = t.kind === 'stop' ? '#b8b2a8' : '#a4604c'
      g.lineWidth = t.to * 2
      line(t.pts)
      g.stroke()
    }
    for (const r of shown.rings) ringMark(r, px)
    if (traffic) {
      g.lineCap = 'round'
      for (const b of blocks) {
        const v = result.flow.get(b.id) ?? 0
        const load = result.load.get(b.id) ?? 0
        if (v < 20) continue
        g.strokeStyle = load > 0.85 ? '#c8402f' : load > 0.6 ? '#e0962a' : '#3f8f62'
        g.lineWidth = Math.max(2, v / 110) * px
        line(b.pts)
        g.stroke()
      }
    } else {
      g.strokeStyle = '#6a4fa0'
      g.setLineDash([6 * px, 5 * px])
      g.lineWidth = 1.6 * px
      line(shown.line)
      g.stroke()
      g.setLineDash([])
    }
    for (const c of shown.crossings) crossMark(c, px)
    if (!real) for (const c of crossings) if (!shown.crossings.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < 3) && draft.crossings.some((o) => o.gone && Math.hypot(o.x - c.x, o.z - c.z) < 3)) {
      g.strokeStyle = '#c8402f'
      g.lineWidth = 2.5 * px
      const r = 6 * px
      g.beginPath()
      g.moveTo(c.x - r, c.z - r)
      g.lineTo(c.x + r, c.z + r)
      g.moveTo(c.x + r, c.z - r)
      g.lineTo(c.x - r, c.z + r)
      g.stroke()
    }
    for (const [kind, x, z] of shown.points) if (kind === 'traffic_signals') {
      const r = Math.max(1.1, 3.4 * px)
      g.fillStyle = '#231c22'
      g.beginPath()
      g.roundRect(x - r, z - r * 2.4, r * 2, r * 4.8, r * 0.6)
      g.fill()
      for (const [i, color] of ['#e2513f', '#f0b429', '#4db36b'].entries()) {
        g.fillStyle = color
        g.beginPath()
        g.arc(x, z + (i - 1) * r * 1.5, r * 0.6, 0, 7)
        g.fill()
      }
    }
    for (const o of stops) {
      const r = Math.max(1.6, 6 * px)
      g.fillStyle = !real && draft.stops.includes(o.id) ? '#ff7a45' : '#6a4fa0'
      g.beginPath()
      g.roundRect(o.x - r, o.z - r, r * 2, r * 2, r * 0.4)
      g.fill()
      g.fillStyle = '#ffffff'
      g.font = `700 ${r * 1.5}px Arial`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('Т', o.x, o.z + r * 0.08)
    }
    if (pick) {
      g.strokeStyle = '#1f5fd0'
      g.lineWidth = 3 * px
      if (pick.kind === 'block') {
        const b = names.get(pick.id)!
        const half = shapeOf(b, real ? undefined : draft.streets[b.id]).width / 2 + 2 * px
        for (const s of [-1, 1]) {
          shifted(b.pts, s * half)
          g.stroke()
        }
        const p = along(b.pts, pick.s)
        g.fillStyle = '#1f5fd0'
        g.beginPath()
        g.arc(p.x, p.z, 5 * px, 0, 7)
        g.fill()
      } else {
        const id = 'id' in pick ? pick.id : ''
        const at = pick.kind === 'cross' ? pick : pick.kind === 'node' ? nodes.find((n) => n.id === id)! : stops.find((o) => o.id === id)!
        g.beginPath()
        g.arc(at.x, at.z, Math.max(pick.kind === 'node' ? 16 : 9, 15 * px), 0, 7)
        g.stroke()
      }
    }
    const me = game.me()
    g.save()
    g.translate(me.x, me.z)
    g.rotate(-me.yaw)
    g.scale(px, px)
    g.fillStyle = '#ffffff'
    g.strokeStyle = '#160b14'
    g.lineWidth = 2.5
    g.beginPath()
    g.moveTo(0, 13)
    g.lineTo(8, -8)
    g.lineTo(0, -4)
    g.lineTo(-8, -8)
    g.closePath()
    g.stroke()
    g.fill()
    g.restore()

    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    const taken: number[][] = []
    const label = (text: string, x: number, y: number, turn: number, color: string, size: number) => {
      g.font = `700 ${size}px "Arial Narrow", Arial`
      const half = g.measureText(text).width / 2 + 6
      if (x < -half || y < -20 || x > w + half || y > h + 20 || taken.some(([a, b, c]) => Math.abs(a - x) < c + half && Math.abs(b - y) < 18)) return
      taken.push([x, y, half])
      g.save()
      g.translate(x, y)
      g.rotate(turn)
      g.lineWidth = 4
      g.strokeStyle = '#fffaf0'
      g.strokeText(text, 0, 0)
      g.fillStyle = color
      g.fillText(text, 0, 0)
      g.restore()
    }
    if (traffic) for (const b of [...blocks].sort((m, n) => (result.flow.get(n.id) ?? 0) - (result.flow.get(m.id) ?? 0))) {
      const v = result.flow.get(b.id) ?? 0
      const p = along(b.pts, b.len / 2)
      if (v > 50) label(cars(v), (p.x - view.x) * k + w / 2, (p.z - view.z) * k + h / 2 - 12, 0, '#2b2228', 14)
    }
    const said = new Map<string, number[][]>()
    for (const b of [...blocks].sort((m, n) => n.len - m.len)) {
      if (!b.name || b.len * k < b.name.length * 8) continue
      const p = along(b.pts, b.len / 2)
      const [x, y] = [(p.x - view.x) * k + w / 2, (p.z - view.z) * k + h / 2]
      if (said.get(b.name)?.some((q) => Math.hypot(q[0] - x, q[1] - y) < 420)) continue
      said.set(b.name, [...(said.get(b.name) ?? []), [x, y]])
      let turn = Math.atan2(p.d[1], p.d[0])
      if (Math.abs(turn) > Math.PI / 2) turn += Math.PI
      const off = (b.width / 2) * k + 13
      label(b.name, x + Math.sin(turn) * off, y - Math.cos(turn) * off, turn, '#5a4650', 14)
    }
    const step = [10, 20, 50, 100, 200, 500].find((n) => n * k > 70) ?? 500
    g.fillStyle = '#3c3238'
    g.fillRect(24, h - 26, step * k, 3)
    g.font = '13px Arial'
    g.fillText(`${step} м`, 24 + (step * k) / 2, h - 38)
  }
  const ringMark = (r: Ring, px: number) => {
    g.fillStyle = '#a79c92'
    g.beginPath()
    g.arc(r.x, r.z, r.r - r.width / 2, 0, 7)
    g.fill()
    g.fillStyle = '#d3dcc0'
    g.beginPath()
    g.arc(r.x, r.z, r.r - r.width / 2 - 1.5, 0, 7)
    g.fill()
    g.strokeStyle = '#ff7a45'
    g.lineWidth = 2 * px
    g.stroke()
  }
  const crossMark = (c: Crossing, px: number) => {
    if (view.k < 1.6) {
      g.fillStyle = c.raised || c.narrow || c.isle || !c.base ? '#ff7a45' : '#ffffff'
      g.strokeStyle = '#3c3238'
      g.lineWidth = px
      g.beginPath()
      g.arc(c.x, c.z, 4 * px, 0, 7)
      g.fill()
      g.stroke()
      return
    }
    g.save()
    g.translate(c.x, c.z)
    g.rotate(Math.atan2(c.d[1], c.d[0]))
    g.fillStyle = '#ffffff'
    for (let o = -c.width / 2 + 0.3; o < c.width / 2 - 0.3; o += 1) if (Math.abs(o + 0.25) > c.isle / 2 + 0.2) g.fillRect(-1.7, o, 3.4, 0.5)
    if (c.isle) {
      g.fillStyle = '#d8d0c4'
      for (const s of [-1, 1]) {
        g.beginPath()
        g.roundRect(s > 0 ? 1.7 : -4.9, -c.isle / 2, 3.2, c.isle, 0.6)
        g.fill()
      }
    }
    g.restore()
  }

  const choose = (sx: number, sy: number) => {
    const rect = canvas.getBoundingClientRect()
    const [x, z] = [(sx - rect.left - rect.width / 2) / view.k + view.x, (sy - rect.top - rect.height / 2) / view.k + view.z]
    const reach = 11 / view.k
    const near = <T extends { x: number; z: number }>(list: T[], more: number) => list.map((o) => ({ o, gap: Math.hypot(o.x - x, o.z - z) })).filter(({ gap }) => gap < Math.max(more, reach)).sort((a, b) => a.gap - b.gap)[0]
    const stop = near(stops, 2)
    const all = [...plan.crossings, ...crossings.filter((c) => draft.crossings.some((o) => o.gone && Math.hypot(o.x - c.x, o.z - c.z) < 3))]
    const cross = near(all, 3)
    const node = near(nodes.filter((n) => n.inside), 9)
    const block = blocks.filter((b) => b.inside).map((b) => ({ b, ...foot(b.pts, x, z) })).filter(({ b, gap }) => gap < Math.max(b.width / 2 + 1, reach)).sort((a, b) => a.gap - b.gap)[0]
    note = ''
    if (stop) return { kind: 'stop', id: stop.o.id } as const
    if (cross && (!node || cross.gap < node.gap)) return { kind: 'cross', x: cross.o.x, z: cross.o.z } as const
    if (node) return { kind: 'node', id: node.o.id } as const
    return block ? { kind: 'block', id: block.b.id, s: block.s } as const : null
  }
  let drag: { x: number; y: number; moved: boolean } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, moved: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      canvas.style.cursor = choose(e.clientX, e.clientY) ? 'pointer' : 'grab'
      return
    }
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y]
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    drag = { x: e.clientX, y: e.clientY, moved: true }
    view.x -= dx / view.k
    view.z -= dy / view.k
    canvas.style.cursor = 'grabbing'
    draw()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved) {
      pick = choose(e.clientX, e.clientY)
      panel.scrollTop = 0
      render()
    }
    drag = null
  })
  const zoom = (factor: number, sx = canvas.clientWidth / 2, sy = canvas.clientHeight / 2) => {
    const k = Math.max(0.3, Math.min(18, view.k * factor))
    const [ox, oy] = [sx - canvas.clientWidth / 2, sy - canvas.clientHeight / 2]
    view.x += ox / view.k - ox / k
    view.z += oy / view.k - oy / k
    view.k = k
    draw()
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    const rect = canvas.getBoundingClientRect()
    zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - rect.left, e.clientY - rect.top)
  }, { passive: false })
  addEventListener('resize', draw)

  const close = () => {
    if (!open) return
    open = false
    run++
    $('#city').hidden = true
    game.toggle(false)
  }
  const show = () => {
    if (open) return
    open = true
    document.exitPointerLock()
    $('#city').hidden = false
    const me = game.me()
    Object.assign(view, { x: me.x, z: me.z, k: 1.6 })
    game.toggle(true)
    render()
  }
  const undo = () => {
    if (!past.length) return
    swap(JSON.parse(past.pop()!))
    note = ''
    refresh()
  }
  addEventListener('keydown', (e) => {
    if (!open) return
    e.stopImmediatePropagation()
    const typing = (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'text'
    if (!e.repeat && (e.code === 'Escape' || (e.code === 'KeyB' && !typing))) {
      e.preventDefault()
      close()
    }
    if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !typing) undo()
  }, true)
  for (const b of document.querySelectorAll<HTMLButtonElement>('.city')) b.addEventListener('click', () => {
    b.blur()
    show()
  })
  $('#city-close').addEventListener('click', close)
  $('#city-undo').addEventListener('click', undo)
  $('#city-in').addEventListener('click', () => zoom(1.5))
  $('#city-out').addEventListener('click', () => zoom(1 / 1.5))
  $('#city-now').addEventListener('click', () => {
    real = true
    render()
  })
  $('#city-mine').addEventListener('click', () => {
    real = false
    render()
  })
  $('#city-flow').addEventListener('click', () => {
    traffic = !traffic
    render()
  })
  $('#city-list').addEventListener('change', (e) => {
    const value = (e.target as HTMLSelectElement).value
    if (value === 'new') current = shelf.push(empty(`Проект ${shelf.length + 1}`)) - 1
    else if (value === 'example') current = shelf.push(example()) - 1
    else current = +value
    draft = shelf[current]
    past = []
    pick = null
    note = ''
    real = false
    refresh()
  })
  $('#city-name').addEventListener('change', (e) => {
    draft.name = (e.target as HTMLInputElement).value.trim().slice(0, 40) || 'Мой проект'
    save()
    render()
  })
  $('#city-drop').addEventListener('click', () => {
    shelf.splice(current, 1)
    if (!shelf.length) shelf.push(empty())
    current = Math.max(0, current - 1)
    draft = shelf[current]
    past = []
    pick = null
    refresh()
  })
  $('#city-share').addEventListener('click', () => {
    const link = `${location.origin}${location.pathname}#.p=${pack(draft)}`
    navigator.clipboard.writeText(link).then(() => {
      $('#city-note').textContent = 'Ссылка на проект скопирована.'
    }, () => {
      $('#city-note').textContent = link
    })
  })

  const compare = $<HTMLButtonElement>('#compare')
  const kept = sessionStorage.getItem('himmash-back')
  compare.hidden = !game.host() || (!loaded && !kept)
  compare.textContent = loaded ? 'Показать как сейчас' : 'Вернуть мой проект'
  compare.addEventListener('click', () => {
    const me = game.me()
    sessionStorage.setItem('himmash-walk', JSON.stringify([me.x, me.z, me.yaw]))
    if (loaded) sessionStorage.setItem('himmash-back', pack(loaded))
    compare.disabled = true
    game.rebuild(loaded ? '' : kept!)
  })
  return { show, close, get open() { return open } }
}
