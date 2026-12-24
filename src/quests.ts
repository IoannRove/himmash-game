import * as THREE from 'three'
import { actions, say } from './actions'
import type RAPIER from '@dimforge/rapier3d-compat'
import { Car } from './car'
import { dkPoint } from './dk'
import { Person } from './person'
import type { Snow } from './snow'
import { FARE, type Ride } from './ride'
import type { Sledge } from './sledge'
import { along, height, SLIDE } from './terrain'
import { ZIU } from './ziu'

type Spot = [number, number]
type World = { scene: THREE.Scene; snow: Snow; hero: () => THREE.Vector3; ride: Ride; sledge: Sledge; second: Sledge; car: () => Car | null; indoors: () => boolean; world: RAPIER.World; cars: Car[]; traffic: () => THREE.Vector3[] }
type Tale = { id: string; title: string; giver: Spot; face: number; look: number; needs?: string[]; intro: string; run: () => Promise<string> }

const $ = (q: string) => document.querySelector<HTMLElement>(q)!
const saved: { money: number; done: string[]; best: number; sled: number; gift: boolean } = { money: 0, done: [], best: 0, sled: 0, gift: false, ...JSON.parse(localStorage.getItem('himmash-story') ?? '{}') }
if (!saved.gift) Object.assign(saved, { money: saved.money + 5000, gift: true })

const ROUTE: Spot[] = [[-263.4, 767.3], [-242.7, 755.0], [-222.0, 742.6], [-201.4, 730.3], [-179.6, 716.3], [-157.8, 696.8], [-145.4, 679.7], [-133.2, 662.8], [-121.0, 645.9], [-108.9, 629.0], [-95.1, 609.3], [-83.7, 592.8], [-72.8, 575.6], [-61.1, 557.6], [-57.1, 537.2], [-62.1, 518.3], [-69.2, 498.4], [-76.1, 480.3], [-83.3, 461.1], [-89.4, 440.9], [-94.5, 420.1], [-95.9, 402.0], [-94.9, 384.5], [-90.8, 363.6], [-85.2, 347.8], [-77.9, 333.8], [-64.0, 312.2], [-48.3, 289.0], [-37.2, 272.3], [-24.5, 254.6], [-10.1, 235.2], [1.9, 219.0], [16.2, 199.6], [32.9, 176.8], [46.3, 156.9], [58.0, 140.3], [72.1, 122.8], [86.2, 110.4], [106.7, 98.3], [128.9, 90.5], [146.1, 84.1], [169.0, 76.0], [188.2, 69.3], [207.3, 62.6], [226.4, 55.8], [241.8, 50.4], [260.9, 43.6], [280.1, 36.9], [299.2, 30.1], [318.4, 23.3], [337.0, 16.3], [359.8, 7.5], [378.8, 0.1], [401.6, -8.8], [422.9, -17.0], [441.6, -24.1], [464.0, -32.7], [482.7, -39.9], [501.4, -47.1], [520.0, -54.3], [538.8, -61.4], [557.5, -68.6], [576.2, -75.8], [595.0, -82.8], [617.8, -91.1], [640.5, -99.3], [663.3, -107.6], [686.0, -115.8], [708.7, -124.0], [731.4, -132.2], [750.3, -139.0], [773.1, -147.3], [792.4, -154.5], [815.5, -163.1], [834.7, -170.3], [854.8, -178.0], [877.7, -185.8], [902.1, -200.4], [921.5, -216.3], [943.3, -224.4], [963.0, -232.0], [982.8, -239.6], [1000.7, -249.3], [1019, -250.9], [1040, -251], [1060, -251.2], [1078, -251.4]]

const beside = (s: number, side: number): Spot => {
  const [a, b, p] = [SLIDE[Math.max(0, Math.round(s) - 1)], SLIDE[Math.min(SLIDE.length - 1, Math.round(s) + 1)], SLIDE[Math.round(s)]]
  const long = Math.hypot(b.x - a.x, b.z - a.z)
  return [p.x - ((b.z - a.z) / long) * side, p.z + ((b.x - a.x) / long) * side]
}

export function createQuests({ scene, snow, hero, ride, sledge, second, car, indoors, world, cars, traffic }: World) {
  let rival: Car | null = null
  const save = () => localStorage.setItem('himmash-story', JSON.stringify(saved))
  const watchers = new Set<(dt: number) => void>()
  let active: Tale | null = null
  let stop: ((why: string) => void) | null = null
  let target: Spot | null = null
  let shown = saved.money
  const marks: THREE.Object3D[] = []
  const count = () => {
    const change = saved.money - shown
    shown = saved.money
    $('#money').textContent = `${saved.money.toLocaleString('ru-RU')} ₽`
    if (!change) return
    const line = document.createElement('i')
    line.textContent = `${change > 0 ? '+' : '−'}${Math.abs(change)} ₽`
    line.className = change > 0 ? 'up' : 'down'
    line.addEventListener('animationend', () => line.remove())
    $('#money').append(line)
    dispatchEvent(new CustomEvent(change > 0 ? 'purse' : 'fare'))
  }

  const glow = new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  glow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying float vFar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = uv.y;').replace('#include <project_vertex>', '#include <project_vertex>\nvFar = length(mvPosition.xyz);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; varying float vFar;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= pow(1.0 - vUp, 2.2) * smoothstep(3.0, 14.0, vFar);')
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 26, 28, 1, true).translate(0, 13, 0), glow)
  beam.visible = false
  scene.add(beam)

  const aim = (spot: Spot | null, text = '', size = 2.4) => {
    target = spot
    beam.visible = !!spot
    if (spot) {
      beam.position.set(spot[0], height(...spot) - 0.1, spot[1])
      beam.scale.set(size, 1, size)
    }
    $('#goal').textContent = text
  }
  const watch = <T>(check: (dt: number) => T | undefined) => new Promise<T>((resolve) => {
    const tick = (dt: number) => {
      const answer = check(dt)
      if (answer === undefined) return
      watchers.delete(tick)
      resolve(answer)
    }
    watchers.add(tick)
  })
  const wait = (seconds: number) => watch((dt) => ((seconds -= dt) < 0 ? true : undefined))
  const tell = async (...lines: string[]) => {
    for (const line of lines) {
      const seconds = Math.max(2.6, line.length * 0.062)
      say(line, seconds)
      await wait(seconds + 0.25)
    }
  }
  const gap = (spot: Spot) => (indoors() ? 1e9 : Math.hypot(hero().x - spot[0], hero().z - spot[1]))
  const reach = (spot: Spot, text: string, radius = 4, wheels?: boolean) => {
    aim(spot, text, radius)
    return watch(() => (gap(spot) < radius && (wheels === undefined || !!car() === wheels) && (!car() || Math.abs(car()!.speed) < 3 || radius > 6) ? true : undefined))
  }
  const press = (spot: Spot, label: string, range = 2.6) => new Promise<void>((resolve) => {
    const action = { at: new THREE.Vector3(spot[0], height(...spot), spot[1]), label, reach: range, ready: () => !!active, run: () => { actions.splice(actions.indexOf(action), 1); resolve() } }
    actions.push(action)
    if (car()) aim(spot, `Выйди из машины, F, и нажми E: ${label}`, range)
  })
  const choose = (question: string, options: string[]) => new Promise<number>((resolve) => {
    $('#talk').innerHTML = `<p></p>${options.map((_, i) => `<div><kbd>${i + 1}</kbd> <span></span></div>`).join('')}`
    $('#talk p').textContent = question
    document.querySelectorAll('#talk span').forEach((span, i) => { span.textContent = options[i] })
    $('#talk').classList.add('on')
    const pick = (e: KeyboardEvent) => {
      if (!$('#talk').classList.contains('on')) return removeEventListener('keydown', pick)
      const n = Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? e.key) - 1
      if (!(n >= 0 && n < options.length)) return
      removeEventListener('keydown', pick)
      $('#talk').classList.remove('on')
      resolve(n)
    }
    addEventListener('keydown', pick)
  })
  const clock = (seconds: number, onEnd: string) => {
    let left = seconds
    const tick = (dt: number) => {
      left -= dt
      $('#clock').textContent = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.floor(Math.max(0, left) % 60)).padStart(2, '0')}`
      if (left <= 0) stop?.(onEnd)
    }
    watchers.add(tick)
    return () => {
      watchers.delete(tick)
      $('#clock').textContent = ''
      return left
    }
  }
  const trail = (points: Spot[]) => {
    let left = false
    points.slice(1).forEach((b, i) => {
      const a = points[i]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const len = Math.hypot(dx, dz)
      for (let s = 0; s < len; s += 0.68) {
        left = !left
        const side = left ? 0.11 : -0.11
        snow.foot(a[0] + (dx * s) / len + (dz / len) * side, a[1] + (dz * s) / len - (dx / len) * side, Math.atan2(dx, dz), left, 1)
      }
    })
  }

  const sparks = new THREE.BufferGeometry()
  const MAX = 9000
  const [place, tone] = [new Float32Array(MAX * 3).fill(-999), new Float32Array(MAX * 3)]
  sparks.setAttribute('position', new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage))
  sparks.setAttribute('color', new THREE.BufferAttribute(tone, 3).setUsage(THREE.DynamicDrawUsage))
  const salute = new THREE.Points(sparks, new THREE.PointsMaterial({ size: 0.75, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  salute.frustumCulled = salute.visible = false
  scene.add(salute)
  const fireworks = async (at: Spot, count: number) => {
    const live: { p: number[]; v: number[]; life: number; age: number; color: number[]; rocket: boolean }[] = []
    let shots = 0
    let pause = 0
    salute.visible = true
    const ground = height(...at)
    await watch((dt) => {
      pause -= dt
      if (shots < count && pause < 0) {
        pause = shots > count - 9 ? 0.16 : 0.45 + Math.random() * 0.5
        shots++
        const hue = new THREE.Color().setHSL(Math.random(), 0.9, 0.6)
        live.push({ p: [at[0] + (Math.random() - 0.5) * 50, ground, at[1] + (Math.random() - 0.5) * 14], v: [(Math.random() - 0.5) * 7, 38 + Math.random() * 13, (Math.random() - 0.5) * 7], life: 1.5 + Math.random() * 0.4, age: 0, color: [hue.r * 5, hue.g * 5, hue.b * 5], rocket: true })
      }
      for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i]
        s.age += dt
        s.v[1] -= (s.rocket ? 15 : 5.5) * dt
        const drag = s.rocket ? 1 : Math.exp(-1.5 * dt)
        for (const k of [0, 1, 2]) {
          s.v[k] *= drag
          s.p[k] += s.v[k] * dt
        }
        if (s.age < s.life) continue
        live.splice(i, 1)
        if (!s.rocket) continue
        dispatchEvent(new CustomEvent('boom', { detail: Math.hypot(s.p[0] - hero().x, s.p[2] - hero().z) }))
        const ring = Math.random() < 0.3
        for (let n = 0; n < 230 && live.length < MAX; n++) {
          const d = new THREE.Vector3().randomDirection()
          if (ring) d.setY(d.y * 0.12).normalize()
          const speed = ring ? 27 : 21 + Math.random() * 9
          live.push({ p: [...s.p], v: [d.x * speed, d.y * speed, d.z * speed], life: 1.6 + Math.random() * 1.3, age: 0, color: n % 5 ? s.color : [6, 5, 3.4], rocket: false })
        }
      }
      live.forEach((s, i) => {
        const fade = s.rocket ? 1 : (1 - s.age / s.life) ** 1.4
        place.set(s.p, i * 3)
        tone.set(s.color.map((c) => c * fade), i * 3)
      })
      sparks.setDrawRange(0, live.length)
      sparks.getAttribute('position').needsUpdate = sparks.getAttribute('color').needsUpdate = true
      return shots >= count && !live.length ? true : undefined
    })
    salute.visible = false
  }

  const signals: { name: string; at: Spot; voice: string }[] = [
    { name: 'у ДК «Химмаш»', at: [2, 66], voice: '…приём. Говорит смотритель. Если кто-то ещё слушает эту частоту: свет в районе держится на семи узлах. Найдите остальные шесть.' },
    { name: 'на плотинке', at: [-94, 590], voice: '…первый узел дала вода. Маленькая станция, четыре окна горят. Зимой 42-го я грел здесь руки о генератор.' },
    { name: 'у церкви на горке', at: [-336, 836], voice: '…второй узел стоял на колокольне: оттуда видно, где темно. Мы сигналили друг другу лампой, как корабли.' },
    { name: 'на набережной', at: [-196, -92], voice: '…третий узел лежал под льдом. Кабель гудел, и рыбаки думали, что это поёт пруд.' },
    { name: 'на Инженерной, 21', at: [905, 250], voice: '…четвёртый узел монтажница Вера собрала сама, за одну смену. Потом мы поженились, и свет был уже общий.' },
    { name: 'в сквере на Грибоедова', at: [640, -112], voice: '…пятый узел спрятан в аллее. Гирлянды над улицей придумала Вера. «Чтобы видно было, что мы дома».' },
    { name: 'у проходной «Уралхиммаша»', at: [1098, -288], voice: '…последний узел на заводе. Рубильник справа от ворот. Мне уже тяжело ходить. Включи за меня, а?' },
  ]

  const tales: Tale[] = [
    {
      id: 'shawarma', title: 'Шаурма не ждёт', giver: [27, 66], face: 2.6, look: 1,
      intro: 'Слушай, выручай! Шаурма горячая, а у меня цепь слетела. Довезёшь во двор Грибоедова, 12? Там Ленка с балкона уже сигналит.',
      run: async () => {
        let warm = 100
        const cool = (dt: number) => {
          warm -= dt * (car() ? 0.75 : 1.25)
          $('#clock').textContent = `Шаурма: ${Math.max(0, Math.round(warm))}°`
          if (warm < 22) stop?.('Шаурма превратилась в мороженое. Ленка закрыла балкон.')
        }
        watchers.add(cool)
        await reach([214, 96], 'Довези шаурму во двор дома 12, пока не остыла', 5)
        await tell('Ленка: «Спускаю верёвку! Привязывай!»')
        await press([214, 96], 'привязать пакет к верёвке', 5)
        watchers.delete(cool)
        $('#clock').textContent = ''
        const tip = warm > 70 ? 500 : warm > 45 ? 350 : 200
        saved.money += tip
        return warm > 70 ? `Обжигающая! Ленка сбросила вниз ${tip} ₽ и мандарин.` : `Тёплая, сойдёт. ${tip} ₽ прилетели с третьего этажа.`
      },
    },
    {
      id: 'shift', title: 'Смена в ноль-ноль', giver: [-246, 101], face: -1.2, look: 3,
      intro: 'Сосед, спасай! Смена на Уралхиммаше через пять минут, а мой «Солярис» опять не завёлся. Домчишь до проходной?',
      run: async () => {
        aim(null, 'Сядь в любую машину')
        await watch(() => (car() ? true : undefined))
        const finish = clock(270, 'Проходная закрылась. Сосед пошёл писать объяснительную.')
        const remarks: [Spot, string][] = [
          [[-95, 362], 'Сосед: «Тут раньше ларёк был. В девяносто восьмом я в нём первый раз попробовал „Сникерс“».'],
          [[20, 170], 'Сосед: «ДК! Я там в кружке баяна был. Два года. Баян не дался».'],
          [[417, -20], 'Сосед: «Смотри, гирлянды повесили. Красиво, а? Прямо как в телевизоре».'],
          [[742, -160], 'Сосед: «Вон, трубы видно! Дымят, значит, без меня не встали».'],
        ]
        const chat = () => {
          const i = remarks.findIndex(([spot]) => gap(spot) < 45)
          if (i >= 0) say(remarks.splice(i, 1)[0][1], 5)
        }
        watchers.add(chat)
        await reach([1092, -262], 'Довези соседа до проходной «Уралхиммаша»', 11, true)
        watchers.delete(chat)
        const left = finish()
        const pay = 400 + Math.round(left) * 4
        saved.money += pay
        return `Сосед: «${left > 90 ? 'Ты в „Формуле-1“ не работал?' : 'Успели! Мастер ещё чай пьёт.'}» +${pay} ₽`
      },
    },
    {
      id: 'ticket', title: 'Смена кондуктора', giver: [18.6, 186.2], face: 2.4, look: 6,
      intro: 'Я кондуктор, Зоя Михайловна. Ноги гудят, а в салоне опять никто не передаёт. Собери плату в любом троллейбусе, шестьсот рублей твои.',
      run: async () => {
        ride.staff = true
        aim([14.5, 183.5], 'Дождись троллейбуса на остановке и сядь в него', 5)
        const bus = await watch(() => ride.bus ?? undefined)
        const lines = ['Бабушка: «Без сдачи, внучек, всю мелочь собрала».', 'Рабочий: «Держи. Успеть бы до проходной».', 'Студентка: «Ой, я в наушниках была. Вот сорок пять».', '', 'Мужчина: «За двоих. Второй проспал остановку».', 'Женщина с ёлкой: «За ёлку тоже платить? Ну вот ещё!»']
        let [left, wage] = [bus.riders.length, 600]
        aim(null, `Собери плату с пассажиров, осталось: ${left}`)
        watchers.add(() => { if (ride.bus !== bus) stop?.('Смена сорвалась: ты вышел раньше, чем собрал плату.') })
        await Promise.all(bus.riders.map(async ({ seat }, i) => {
          const { at } = ZIU.seats[seat]
          const mark = new THREE.Mesh(gem, gold)
          mark.scale.setScalar(0.5)
          mark.position.set(at[0], at[1] + 1.15, at[2])
          marks.push(mark)
          bus.group.add(mark)
          const spot = new THREE.Vector3()
          watchers.add(() => { spot.set(at[0], ZIU.floor, at[2]).applyMatrix4(bus.group.matrixWorld) })
          await new Promise<void>((resolve) => {
            const action = { at: spot, label: `взять плату, ${FARE} ₽`, reach: 1.25, aboard: true, run: () => { actions.splice(actions.indexOf(action), 1); resolve() } }
            actions.push(action)
          })
          mark.removeFromParent()
          if (lines[i]) say(lines[i], 4)
          else {
            const answer = await choose('Парень: «Слушай, я на мели. До Инженерной доеду?»', ['Пусть едет', `Заплатить за него ${FARE} ₽`, 'Объявить на весь салон: «Заяц!»'])
            wage += [0, -FARE, 50][answer]
            say(['Парень: «Спасибо! С наступающим».', 'Парень: «Я верну! Честно!» Бабушка рядом кивает.', 'Парень краснеет и находит в кармане сотню.'][answer], 4)
          }
          left--
          aim(null, left ? `Собери плату с пассажиров, осталось: ${left}` : 'Готово')
        }))
        saved.money += wage
        return `Все обилечены. Выручка сдана, смена закрыта. +${wage} ₽`
      },
    },
    {
      id: 'sled', title: 'Наша горка', giver: beside(0, 2.8), face: Math.atan2(SLIDE[14].x - SLIDE[1].x, SLIDE[14].z - SLIDE[1].z) + 0.5, look: 32,
      intro: 'Брат: «Угадай, что я в кладовке откопал. Наш снегокат! Даже верёвка та же. Поехали вдвоём, как тогда?»',
      run: async () => {
        const brother = people.find(({ tale }) => tale.id === 'sled')!.person
        const walk = (to: Spot, pace: number) => watch((dt) => {
          const p = brother.group.position
          const [dx, dz] = [to[0] - p.x, to[1] - p.z]
          const far = Math.hypot(dx, dz)
          if (far < 0.3) return true
          p.x += (dx / far) * pace * dt
          p.z += (dz / far) * pace * dt
          p.y = height(p.x, p.z)
          brother.group.rotation.y = Math.atan2(dx, dz)
          brother.animate(dt, pace)
        })
        const spot = () => along(sledge.group.position.x, sledge.group.position.z)
        sledge.reset()
        aim(null, 'Подойди к снегокату и садись вперёд, E')
        await watch(() => (sledge.on ? true : undefined))
        sledge.mate = brother
        aim(null, 'W: оттолкнуться. A и D: руль. Пробел: тормозить ногами')
        const shouts: [number, string][] = [[9, 'Брат: «Держи-и-ись!»'], [26, 'Брат: «Дорога! Сейчас трамплин будет! Ноги подожми!»'], [62, 'Брат: «Ещё один! А-а-а!»'], [84, 'Брат: «Внизу сугроб! Тормози-и!»']]
        await watch(() => {
          const { s } = spot()
          if (shouts.length && s > shouts[0][0]) say(shouts.shift()![1], 3)
          return s > 97 || (s > 70 && Math.abs(sledge.speed) < 0.3) ? true : undefined
        })
        await watch(() => (Math.abs(sledge.speed) < 0.6 || !sledge.on ? true : undefined))
        sledge.mate = null
        const { s: end } = spot()
        settle(brother, beside(Math.min(end, 112), 1.6), sledge.yaw + 2)
        await tell('Брат: «Сколько лет прошло, а живот так же ухает! Мама вечно из окна кричала, что ужин стынет».', 'Брат: «А теперь наперегонки. Я у соседа второй снегокат выпросил. Тащи свой наверх, как в детстве!»')
        aim(beside(3, 0), 'Затащи снегокат наверх: слезь, F: взять верёвку', 3)
        const climb = (async () => {
          for (let s = Math.min(end, 112) - 4; s > 6; s -= 4) await walk(beside(s, 3.1), 3.1)
          settle(brother, beside(0, 2.8), 2)
        })()
        await watch(() => (spot().s < 6 && spot().gap < 4 && !sledge.on ? true : undefined))
        await climb
        const gates: [number, number][] = [[16, 0.9], [38, -1.1], [54, 1.1], [74, -1.2], [88, 1]]
        const FINISH = 97
        for (const [s, side] of [...gates, [FINISH, 0]]) for (const edge of [-1.9, 1.9]) {
          const [x, z] = beside(s, side + edge)
          const flag = new THREE.Group()
          flag.add(new THREE.Mesh(stick, wood), new THREE.Mesh(cloth, s === FINISH ? gold : scarlet))
          flag.position.set(x, height(x, z), z)
          flag.rotation.y = Math.atan2(SLIDE[s + 1].x - SLIDE[s - 1].x, SLIDE[s + 1].z - SLIDE[s - 1].z) + (edge > 0 ? 0 : Math.PI)
          scene.add(flag)
          marks.push(flag)
        }
        second.hero = brother
        second.reset(1.8)
        second.held = second.on = second.group.visible = true
        second.pilot = { turn: 0, brake: false }
        aim(null, 'Садись. Пять ворот, мимо ворот: две секунды штрафа')
        await watch(() => (sledge.on ? true : undefined))
        sledge.held = true
        for (const word of ['Брат: «На старт…»', 'Брат: «Внимание…»', 'Брат: «Марш!»']) {
          say(word, 0.8)
          await wait(0.9)
        }
        sledge.held = false
        let [time, clock, missed, next, before, theirs] = [0, 0, 0, 0, spot().s, 0]
        await watch((dt) => {
          time += dt
          clock += dt
          second.held = clock < 0.35
          const { x, z } = second.group.position
          const run = along(x, z)
          const [goalS, goalSide] = gates.find(([s]) => s > run.s + 1) ?? [FINISH + 6, 0]
          const [tx, tz] = beside(Math.min(run.s + 9, goalS), goalSide * 0.8 + 0.3)
          const off = Math.atan2(tx - x, tz - z) - second.yaw
          second.pilot = { turn: THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)) * 2.6, -1, 1), brake: run.s > FINISH }
          if (!theirs && run.s >= FINISH) theirs = clock
          const { s, side } = spot()
          while (next < gates.length && s >= gates[next][0]) {
            if (before < gates[next][0] && Math.abs(side - gates[next][1]) > 2) {
              missed++
              time += 2
              say('Мимо ворот! +2 секунды', 1.5)
            }
            next++
          }
          before = s
          $('#clock').textContent = time.toFixed(1)
          $('#goal').textContent = `Ворота: ${next - missed} из ${gates.length}. ${s >= run.s ? 'Ты впереди' : 'Брат впереди'}`
          return s >= FINISH ? true : undefined
        })
        $('#clock').textContent = ''
        $('#goal').textContent = 'Финиш! Дождись брата внизу'
        time = Math.round(time * 10) / 10
        const record = !saved.sled || time < saved.sled
        if (record) saved.sled = time
        await watch((dt) => {
          const { x, z } = second.group.position
          const run = along(x, z)
          const [tx, tz] = beside(Math.min(run.s + 9, SLIDE.length - 1), 0)
          const off = Math.atan2(tx - x, tz - z) - second.yaw
          second.pilot = { turn: THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)) * 2.6, -1, 1), brake: run.s > FINISH }
          clock += dt
          if (!theirs && run.s >= FINISH) theirs = clock
          return (run.s >= FINISH && Math.abs(second.speed) < 0.5) || clock > 60 ? true : undefined
        })
        second.on = false
        settle(brother, beside(Math.min(112, along(second.group.position.x, second.group.position.z).s), 2.6), second.yaw + 2)
        const won = !theirs || time < theirs
        const prize = won ? 900 : 500
        await tell(won ? 'Брат: «Обогнал! Ну всё, теперь ты старший».' : missed ? 'Брат: «Я первый! Ворота-то объезжать не надо было!»' : 'Брат: «Я первый! Как в детстве, один в один».')
        saved.money += prize
        return `Брат: «Снегокат тут оставлю, катайся. А это тебе, с того самого спора». ${record ? `Рекорд горки: ${time.toFixed(1)} с. ` : ''}+${prize} ₽`
      },
    },
    {
      id: 'poster', title: 'Кто унёс афишу', giver: [36, 57], face: 2.4, look: 2,
      intro: 'Я вахтёр ДК, Тамара Павловна. Пропала афиша новогодней ёлки, единственная, рисованная вручную! Снег свежий, следы ещё видны.',
      run: async () => {
        trail([[24, 61], [18, 78], [6, 92], [-4, 104], [-17, 112]])
        await reach([-17, 112], 'Иди по следам от крыльца ДК', 5, false)
        await tell('Следы обрываются у площадки. На снегу блёстки и полоска бумаги.', 'Мальчишка с санками: «Тётя в красной шапке мерила картинку линейкой. И дядя с клюшкой её звал».')
        const first = await choose('Куда ведёт бумажная полоска?', ['К хоккейной коробке у башен', 'К заводской проходной', 'К церкви на горке'])
        if (first) await tell('Мальчишка: «Не-е, они во-он туда пошли, где прожекторы».')
        trail([[-122, 176], [-131, 181], [-141, 186]])
        await reach([-141, 184], 'Осмотрись у хоккейной коробки', 5, false)
        await tell('На борту приклеено: «ФИНАЛ ДВОРА 31 ДЕКАБРЯ». Почерк с афиши, а буквы новые.', 'Вратарь: «Афишу не брали! Нам её одолжили. Художник сказал, что в ДК всё равно никто не смотрит».')
        const who = await choose('Кто унёс афишу?', ['Вратарь: ему нужна реклама финала', 'Художник: это его собственная работа', 'Тамара Павловна: чтобы её похвалили за находку'])
        if (who !== 1) await tell('Вратарь качает головой: «Спроси того, у кого пальцы в красной гуаши».')
        await reach([-208, 58], 'Найди художника на площадке у башни', 5, false)
        await tell('Художник: «Да, я. Двадцать лет рисую эту ёлку, и ни разу никто не спросил, кто рисует».')
        const end = await choose('Что делаем?', ['Вернуть афишу и подписать имя художника', 'Повесить афишу на хоккейную коробку', 'Уговорить всех: финал двора прямо у ёлки ДК'])
        await reach([36, 60], 'Вернись к Тамаре Павловне', 4, false)
        saved.money += 700
        return ['Афиша на месте, внизу подпись: «Рисовал В. Лаптев». Тамара Павловна плачет. +700 ₽', 'Афиша на коробке. Тамара Павловна пришла ругаться, а осталась болеть. +700 ₽', 'Тамара Павловна подумала и выдала ключ от прожектора. Финал будет у ёлки! +700 ₽'][end]
      },
    },
    {
      id: 'ice', title: 'Кубок Нижнего Исетска', giver: [-258, -30], face: -2.3, look: 7,
      intro: 'Лёд на пруду сорок сантиметров, проверял буром. Десять ворот, одна «девятка», ноль страховки. Рискнёшь?',
      run: async () => {
        aim(null, 'Сядь в машину и выезжай к пруду')
        await watch(() => (car() ? true : undefined))
        const gates: Spot[] = [[-330, 60], [-400, 160], [-370, 290], [-290, 370], [-260, 480], [-300, 590], [-390, 520], [-420, 390], [-350, 220], [-320, 70]]
        await reach(gates[0], 'Старт на льду. Подъезжай к первым воротам', 9, true)
        for (const count of ['3', '2', '1', 'Поехали!']) {
          say(count, 0.8)
          await wait(0.9)
        }
        let time = 0
        const lap = (dt: number) => {
          time += dt
          $('#clock').textContent = time.toFixed(1)
        }
        watchers.add(lap)
        for (let i = 1; i < gates.length; i++) await reach(gates[i], `Ворота ${i} из ${gates.length - 1}`, 11, true)
        watchers.delete(lap)
        $('#clock').textContent = ''
        const record = !saved.best || time < saved.best
        if (record) saved.best = Math.round(time * 10) / 10
        const prize = time < 75 ? 1500 : time < 100 ? 900 : 500
        saved.money += prize
        return `${time.toFixed(1)} с. ${time < 75 ? 'Золото! Рыбаки аплодируют варежками.' : time < 100 ? 'Серебро. Лёд тебя запомнил.' : 'Бронза. Зато без купания.'} ${record ? 'Рекорд двора! ' : ''}+${prize} ₽`
      },
    },
    {
      id: 'part', title: 'Не кантовать', giver: [-338, 818], face: 1.2, look: 5,
      intro: 'Отливка для Уралхиммаша, хрупкая, зараза. Везти надо с горки через плотину до самого завода. Тряхнёшь, треснет. Берёшь?',
      run: async () => {
        aim(null, 'Сядь в машину, отливку уже грузят')
        await watch(() => (car() ? true : undefined))
        let whole = 100
        let before = car()!.speed
        const shake = () => {
          const now = car()
          if (!now) return
          const jolt = Math.abs(now.speed - before)
          before = now.speed
          if (jolt > 1.3) whole -= jolt * 5
          $('#clock').textContent = `Отливка: ${Math.max(0, Math.round(whole))}%`
          if (whole <= 0) stop?.('Дзынь. Отливка стала набором юного скульптора.')
        }
        watchers.add(shake)
        await reach([-104, 620], 'Аккуратно спустись к плотинке', 12, true)
        say('Диспетчер: «Вижу тебя на плотине. Дальше прямо по Грибоедова, до упора».', 5)
        await reach([330, 22], 'Дальше по улице Грибоедова', 14, true)
        await reach([1092, -262], 'Сдай отливку на проходной «Уралхиммаша»', 11, true)
        watchers.delete(shake)
        $('#clock').textContent = ''
        const pay = Math.round(whole) * 12
        saved.money += pay
        return `Приёмщик: «${whole > 85 ? 'Ни царапины! Ты точно не хирург?' : 'Трещинка есть, но под краской не видно.'}» +${pay} ₽`
      },
    },
    {
      id: 'race', title: 'От церкви до завода', giver: [-272, 768], face: 2.2, look: 9,
      intro: 'Видишь чёрную «Весту»? Моя. От церкви до проходной, через плотинку и всю Грибоедова. Кто второй, тот ставит чай всему двору.',
      run: async () => {
        const [begin, next] = ROUTE
        const heading = Math.atan2(next[0] - begin[0], next[1] - begin[1])
        if (!rival) {
          cars.push(rival = new Car('vesta', 0x14161a, scene))
          rival.locked = true
          new Person(9, scene).sit(rival)
        }
        const foe = rival
        foe.activate(world, begin[0], begin[1], heading)
        foe.brush()
        const side: Spot = [begin[0] + Math.cos(heading) * 3.6, begin[1] - Math.sin(heading) * 3.6]
        await reach(side, 'Подгони машину на старт рядом с «Вестой»', 7, true)
        for (const count of ['Три', 'Два', 'Один', 'Погнали!']) {
          say(count, 0.8)
          await wait(0.9)
        }
        let [step, still, back, time, mine] = [1, 0, 0, 0, 0]
        const ahead = new THREE.Vector3()
        const left = (at: { x: number; z: number }, i: number) => i * 22 - Math.hypot(ROUTE[Math.min(i, ROUTE.length - 1)][0] - at.x, ROUTE[Math.min(i, ROUTE.length - 1)][1] - at.z)
        const steer = (dt: number) => {
          time += dt
          const p = foe.group.position
          while (mine < ROUTE.length - 1 && gap(ROUTE[mine]) < 26) mine++
          const lead = left(p, step) - left(hero(), mine)
          $('#clock').textContent = `${mine > step || lead < 0 ? '1' : '2'} место  ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`
          if (step >= ROUTE.length) {
            foe.pilot = null
            stop?.('«Веста» у проходной первая. С тебя чай всему двору.')
            return
          }
          ahead.set(0, 0, 1).applyQuaternion(foe.group.quaternion)
          let [x, z] = ROUTE[step]
          const [ox, oz] = ROUTE[step - 1]
          const long = Math.hypot(x - ox, z - oz)
          if (Math.hypot(x - p.x, z - p.z) < 11 || (p.x - x) * (x - ox) + (p.z - z) * (z - oz) > 0) step++
          const blocked = [...traffic(), hero()].some((o) => {
            const [dx, dz] = [o.x - p.x, o.z - p.z]
            const far = dx * ahead.x + dz * ahead.z
            return far > 1 && far < 24 && Math.abs(dx * ahead.z - dz * ahead.x) < 2.1
          })
          if (blocked) [x, z] = [x + ((z - oz) / long) * 3.4, z - ((x - ox) / long) * 3.4]
          const turn = Math.atan2(x - p.x, z - p.z) - Math.atan2(ahead.x, ahead.z)
          const error = Math.atan2(Math.sin(turn), Math.cos(turn))
          still = Math.abs(foe.speed) < 0.8 ? still + dt : 0
          if (still > 1.6 && back <= 0) [back, still] = [1.5, 0]
          back -= dt
          const pace = (Math.abs(error) > 0.45 ? 8 : 17) + THREE.MathUtils.clamp(-lead / 30, -4, 4)
          foe.pilot = back > 0 ? { gas: -1, turn: -Math.sign(error) } : { gas: foe.speed < pace ? 1 : foe.speed > pace + 3 ? -1 : 0, turn: THREE.MathUtils.clamp(error * 2.2, -1, 1) }
        }
        watchers.add(steer)
        await reach(ROUTE[ROUTE.length - 1], 'Жми до проходной «Уралхиммаша»', 13, true)
        saved.money += 1200
        return `Первый! ${Math.floor(time / 60)} мин ${Math.floor(time % 60)} с от церкви до завода. «Веста» ставит чай. +1200 ₽`
      },
    },
    {
      id: 'signal', title: 'Семь огней', giver: [2, 66], face: 0.6, look: 4, needs: ['shawarma', 'shift'],
      intro: 'Слышишь? Из старого приёмника голос. Просит найти семь узлов, на которых держится свет района. Я думала, шутка. А он знает, какие окна горят.',
      run: async () => {
        for (let i = 0; i < signals.length; i++) {
          const { name, at, voice } = signals[i]
          await reach(at, `Поймай сигнал ${name} (${i + 1} из ${signals.length})`, 6)
          await press(at, 'слушать приёмник', 6)
          await tell(voice)
        }
        await press(signals[6].at, 'включить рубильник', 6)
        await tell('Щелчок. Гул уходит под землю, вдоль всей улицы.', '…вижу. Семь из семи. Вера, смотри, все дома.', 'Приёмник замолкает. На корпусе гравировка: «Смотритель, 1942–1987». Возвращайся к ДК, там что-то начинается.')
        await reach([dkPoint(37, 28).x, dkPoint(37, 28).z], 'Возвращайся к ДК', 6)
        const show = fireworks([dkPoint(31, -75).x, dkPoint(31, -75).z], 46)
        await tell('Смотри, над ДК! Над районом зажглось всё сразу.', 'С Новым годом, Химмаш.')
        await show
        saved.money += 2027
        return 'Семь огней горят. +2027 ₽ и звание почётного смотрителя.'
      },
    },
  ]

  const gem = new THREE.OctahedronGeometry(0.17).scale(1, 1.5, 1)
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.7, 0.5), fog: false })
  const [stick, cloth] = [new THREE.CylinderGeometry(0.014, 0.014, 1.5, 6).translate(0, 0.72, 0), new THREE.PlaneGeometry(0.42, 0.26).translate(-0.21, 1.32, 0)]
  const [wood, scarlet] = [new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0xd11f1f, emissive: 0x5a0808, roughness: 0.8, side: THREE.DoubleSide })]
  const settle = (person: Person, at: Spot, face: number) => {
    person.stand()
    person.group.scale.setScalar(1)
    person.group.position.set(at[0], height(...at), at[1])
    person.group.rotation.set(0, face, 0)
    scene.add(person.group)
  }
  const people = tales.map((tale) => {
    const person = new Person(tale.look, scene)
    person.group.position.set(tale.giver[0], height(...tale.giver), tale.giver[1])
    person.group.rotation.y = tale.face
    person.animate(0, 0)
    const mark = new THREE.Mesh(gem, gold)
    mark.position.set(0, 2.25, 0)
    person.group.add(mark)
    const open = () => !active && (tale.needs ?? []).every((id) => saved.done.includes(id))
    actions.push({ at: person.group.position, label: `поговорить: ${tale.title}`, reach: 2.4, ready: open, run: () => start(tale) })
    return { tale, person, mark, open }
  })

  async function start(tale: Tale) {
    active = tale
    $('#quest').classList.add('on')
    $('#quest b').textContent = tale.title
    aim(null, '')
    const failed = new Promise<never>((_, reject) => { stop = (why) => reject(new Error(why)) })
    const already = [...actions]
    let last = ''
    try {
      await Promise.race([tell(tale.intro), failed])
      last = await Promise.race([tale.run(), failed])
      if (!saved.done.includes(tale.id)) saved.done.push(tale.id)
      save()
    } catch (error) {
      last = (error as Error).message
    }
    watchers.clear()
    if (rival) rival.pilot = null
    if (ride.staff) ride.paid = true
    ride.staff = sledge.held = false
    second.on = second.held = second.group.visible = false
    second.pilot = null
    sledge.mate = null
    settle(people.find((p) => p.tale === tale)!.person, tale.giver, tale.face)
    for (const mark of marks.splice(0)) mark.removeFromParent()
    actions.splice(0, actions.length, ...actions.filter((a) => already.includes(a)))
    $('#talk').classList.remove('on')
    $('#clock').textContent = ''
    $('#quest').classList.remove('on')
    aim(null)
    stop = active = null
    say(last, 7)
    count()
  }
  addEventListener('keydown', (e) => { if (e.code === 'KeyX' && active) stop?.('Дело отложено. Можно взять его снова.') })
  count()

  let time = 0
  return {
    target: () => target,
    busy: () => !!active,
    pay(sum: number) {
      if (saved.money < sum) return false
      saved.money -= sum
      save()
      count()
      return true
    },
    givers: () => people.filter((p) => p.open()).map((p) => p.tale.giver),
    begin: (id: string) => start(tales.find((t) => t.id === id)!),
    update(dt: number) {
      time += dt
      for (const tick of [...watchers]) tick(dt)
      glow.opacity = 0.26 + Math.sin(time * 2.4) * 0.07
      for (const { person, mark, open } of people) {
        mark.visible = open()
        if (person.group.parent !== scene) continue
        const near = person.group.position.distanceTo(hero())
        person.group.visible = near < 110
        if (near < 40) person.animate(dt, 0)
        mark.rotation.y = time * 1.8
        mark.position.y = 2.25 + Math.sin(time * 2.2) * 0.07
      }
    },
  }
}
