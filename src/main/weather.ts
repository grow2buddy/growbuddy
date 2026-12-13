/** 电脑端唯一天气入口：设置页「测试天气」与书桌终端 `/state` 共用。 */

export interface WeatherSnapshot {
  ok: true
  city: string
  tempC: number
  condition: string
  /** 书桌终端 16px 一行能放下的中文现象 */
  text: string
  iconUrl: string
  windKph: number
  humidity: number
  forecastC: number[]
  /** epoch 秒 */
  at: number
}

export type WeatherResult = WeatherSnapshot | { ok: false; error: string }

interface WttrJson {
  current_condition?: Array<{
    temp_C?: string
    weatherDesc?: Array<{ value?: string }>
    lang_zh?: Array<{ value?: string }>
    windspeedKmph?: string
    humidity?: string
    weatherIconUrl?: Array<{ value?: string }>
  }>
  weather?: Array<{ maxtempC?: string; mintempC?: string }>
}

const CONDITION_ZH: Record<string, string> = {
  sunny: '晴',
  clear: '晴',
  'partly cloudy': '多云',
  cloudy: '阴',
  overcast: '阴',
  mist: '薄雾',
  fog: '雾',
  haze: '霾',
  'patchy rain possible': '可能有雨',
  'patchy rain nearby': '附近有雨',
  'light rain': '小雨',
  'moderate rain': '中雨',
  'heavy rain': '大雨',
  'light drizzle': '毛毛雨',
  'patchy light drizzle': '毛毛雨',
  'thundery outbreaks possible': '可能雷雨',
  'light rain shower': '阵雨',
  'moderate or heavy rain shower': '雷阵雨',
  'patchy snow possible': '可能有雪',
  'light snow': '小雪',
  'moderate snow': '中雪',
  'heavy snow': '大雪',
  'light sleet': '雨夹雪',
  'freezing fog': '冻雾'
}

function zhText(condition: string, zh?: string): string {
  // wttr.in 的 lang_zh 有时仍回英文，含汉字才采信
  const localized = zh?.trim() ?? ''
  if (/[\u4e00-\u9fff]/.test(localized)) return localized.slice(0, 8)
  const key = condition.trim().toLowerCase()
  if (CONDITION_ZH[key]) return CONDITION_ZH[key]
  for (const [en, cn] of Object.entries(CONDITION_ZH)) {
    if (key.includes(en)) return cn
  }
  return condition.trim().slice(0, 8) || '--'
}

const cache = new Map<string, { at: number; value: WeatherSnapshot }>()
const failures = new Map<string, { at: number; error: string }>()
const CACHE_MS = 15 * 60_000
const FAIL_MS = 2 * 60_000

export async function fetchWeather(
  inputCity: string,
  options: { maxAgeMs?: number; now?: number } = {}
): Promise<WeatherResult> {
  const city = inputCity.trim().slice(0, 40)
  if (!city) return { ok: false, error: '还没有设置城市' }
  const now = options.now ?? Date.now()
  const maxAge = options.maxAgeMs ?? CACHE_MS
  const hit = cache.get(city)
  if (hit && now - hit.at < maxAge) return hit.value
  const failed = failures.get(city)
  if (failed && now - failed.at < FAIL_MS) return { ok: false, error: failed.error }

  try {
    const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1&lang=zh`, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'GrowBuddy/1.0' }
    })
    if (!res.ok) {
      const error = `天气服务返回 ${res.status}`
      failures.set(city, { at: now, error })
      return { ok: false, error }
    }
    const json = (await res.json()) as WttrJson
    const cur = json.current_condition?.[0]
    if (!cur) {
      const error = '天气数据解析失败'
      failures.set(city, { at: now, error })
      return { ok: false, error }
    }
    const condition = cur.weatherDesc?.[0]?.value?.trim() ?? ''
    const value: WeatherSnapshot = {
      ok: true,
      city,
      tempC: Math.round(Number(cur.temp_C)),
      condition,
      text: zhText(condition, cur.lang_zh?.[0]?.value),
      iconUrl: cur.weatherIconUrl?.[0]?.value ?? '',
      windKph: Math.round(Number(cur.windspeedKmph)) || 0,
      humidity: Math.round(Number(cur.humidity)) || 0,
      forecastC: (json.weather ?? [])
        .slice(0, 3)
        .map((day) => Math.round(Number(day.maxtempC)))
        .filter((item) => Number.isFinite(item)),
      at: Math.floor(now / 1000)
    }
    cache.set(city, { at: now, value })
    failures.delete(city)
    return value
  } catch (error) {
    const message = error instanceof Error ? error.message : '天气查询失败'
    failures.set(city, { at: now, error: message })
    return { ok: false, error: message }
  }
}

/** 设置页切换城市时立即失效，避免看到旧城市 */
export function clearWeatherCache(city?: string): void {
  if (city === undefined) {
    cache.clear()
    failures.clear()
  } else {
    cache.delete(city.trim())
    failures.delete(city.trim())
  }
}