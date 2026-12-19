/**
 * 《同一轮月亮下》小地图位置点。
 *
 * 方案文档把「同期同框」定成六字段之一：一到三个同时代的人，加一张小地图上的位置点。
 * 人名表里没有坐标，坐标在地点表里；两边靠事件表里那句「地方」接上：
 *   EV.person = P-041，EV.place = "长安／今陕西西安" → 地点表 name = "长安" → lat/lng。
 * 取这位人物最早一条有地点的事件，作为卡面那一个点。
 *
 * 事件里还有一批只写到「高卢」「威塞克斯」「河西走廊」这种大区、或干脆没有事件的人。
 * 这些用下面那张补位表落到大区中心——是给孩子的方位点，不是测绘坐标，
 * 卡面小地图的说明也照原文写（历史名 + 今天的名字），不假装精确到城。
 */
import { MOON_EVENTS, MOON_PLACES } from '@shared/moon'

export interface MoonPin {
  /** 当时的名字 */
  place: string
  /** 今天在哪儿 */
  modern: string
  lat: number
  lng: number
}

/** 大区中心补位：历史写法 → 大致方位 + 今天的说法 */
const REGION_FALLBACKS: Record<string, Omit<MoonPin, 'place'> & { place?: string }> = {
  宋: { modern: '今河南商丘', lat: 34.4, lng: 115.65 },
  阿尔卑斯山: { modern: '今阿尔卑斯山区', lat: 46.5, lng: 9.5 },
  河西走廊: { modern: '今甘肃河西走廊', lat: 39.5, lng: 98.5 },
  高卢: { modern: '今法国一带', lat: 47.0, lng: 2.5 },
  犍陀罗: { modern: '今巴基斯坦白沙瓦一带', lat: 34.0, lng: 71.9 },
  北魏: { modern: '今山西大同、洛阳一带', lat: 38.0, lng: 113.5 },
  斯特拉斯堡: { modern: '今法国斯特拉斯堡', lat: 48.58, lng: 7.75 },
  威塞克斯: { modern: '今英国南部', lat: 51.0, lng: -1.8 },
  陈桥驿: { modern: '今河南封丘', lat: 34.95, lng: 114.4 },
  莱希河: { modern: '今德国奥格斯堡一带', lat: 48.4, lng: 10.9 },
  铅山: { modern: '今江西铅山', lat: 28.3, lng: 117.7 },
  哈丁角: { modern: '今以色列北部', lat: 32.8, lng: 35.4 },
  伏尔加保加利亚: { modern: '今俄罗斯伏尔加河中游', lat: 54.9, lng: 49.0 },
  松江乌泥泾: { modern: '今上海徐汇一带', lat: 31.1, lng: 121.4 },
  全国: { modern: '这里取明初都城应天', place: '应天', lat: 32.06, lng: 118.8 },
  开罗: { modern: '今埃及开罗', lat: 30.04, lng: 31.24 },
  巴哈马: { modern: '今巴哈马群岛', lat: 25.0, lng: -77.4 },
  台州: { modern: '今浙江台州', lat: 28.65, lng: 121.42 },
  贝格尔号: { modern: '这里取加拉帕戈斯一带', place: '太平洋', lat: -0.7, lng: -90.3 },
  檀香山: { modern: '今美国夏威夷檀香山', lat: 21.3, lng: -157.85 }
}

/** 连事件都没有的人：按他一生待得最久的地方落点 */
const PERSON_FALLBACKS: Record<string, MoonPin> = {
  'P-025': { place: '会稽', modern: '今浙江绍兴', lat: 30.0, lng: 120.58 },
  'P-029': { place: '建康', modern: '今江苏南京', lat: 32.06, lng: 118.8 }
}

const placesByName = new Map(MOON_PLACES.map((place) => [place.name, place]))
/** 长的名字先试，免得「长安」被「安」这种短名字抢先 */
const placesLongestFirst = [...MOON_PLACES].sort((a, b) => b.name.length - a.name.length)
const cache = new Map<string, MoonPin | null>()

function headName(raw: string): string {
  return raw.split(/[／/→]/)[0].trim()
}

function fromPlaces(raw: string): MoonPin | null {
  const hit =
    placesByName.get(headName(raw)) ??
    placesLongestFirst.find((place) => raw.includes(place.name)) ??
    null
  if (!hit) return null
  return { place: hit.name, modern: hit.modern, lat: hit.lat, lng: hit.lng }
}

function fromFallback(raw: string): MoonPin | null {
  for (const key of Object.keys(REGION_FALLBACKS).sort((a, b) => b.length - a.length)) {
    if (!raw.includes(key)) continue
    const entry = REGION_FALLBACKS[key]
    return {
      place: entry.place ?? key,
      modern: entry.modern,
      lat: entry.lat,
      lng: entry.lng
    }
  }
  return null
}

/** 某个人物在地图上的那一个点；实在接不上就返回 null，卡面不硬造 */
export function personPin(personId: string): MoonPin | null {
  if (cache.has(personId)) return cache.get(personId) ?? null
  let pin: MoonPin | null = PERSON_FALLBACKS[personId] ?? null
  if (!pin) {
    for (const event of MOON_EVENTS) {
      if (event.person !== personId) continue
      if (!event.place) continue
      pin = fromPlaces(event.place) ?? fromFallback(event.place)
      if (pin) break
    }
  }
  cache.set(personId, pin)
  return pin
}

/** 经纬度 → 小地图里的百分比位置（等距圆柱投影，舍去两极空白） */
export function pinPercent(pin: MoonPin): { x: number; y: number } {
  const x = ((pin.lng + 180) / 360) * 100
  const y = ((90 - Math.max(-58, Math.min(80, pin.lat))) / 148) * 100
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
}
