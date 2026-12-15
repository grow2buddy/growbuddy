import { beforeEach, describe, expect, it } from 'vitest'
import { loadReciteLogs, saveReciteLog, type PoemReciteLog } from './poemRecite'

/** 手机端用浏览器 localStorage 存进度，测试里用内存实现顶上 */
function installStorage(initial: Record<string, string> = {}): Map<string, string> {
  const store = new Map<string, string>(Object.entries(initial))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key)
    }
  })
  return store
}

function log(poemId: string, score: number): PoemReciteLog {
  return {
    poemId,
    at: '2026-12-15T10:00:00.000Z',
    score,
    accuracy: score,
    fluency: 90,
    completion: 0.95,
    pass: score >= 90,
    attempts: 1,
    misses: []
  }
}

describe('古诗背诵进度按孩子分开存', () => {
  beforeEach(() => {
    installStorage()
  })

  it('哥哥背过的不算到弟弟头上', () => {
    saveReciteLog(log('wanglushanpubu', 89), 'child-a')
    expect(loadReciteLogs('child-a').wanglushanpubu?.score).toBe(89)
    expect(loadReciteLogs('child-b')).toEqual({})
  })

  it('同一首再背一遍只累加次数，不互相覆盖进度', () => {
    saveReciteLog(log('yonge', 94), 'child-a')
    const book = saveReciteLog({ ...log('yonge', 96), attempts: 2 }, 'child-a')
    expect(book.yonge.attempts).toBe(2)
    expect(loadReciteLogs('child-b')).toEqual({})
  })

  it('没有孩子信息时落到 shared 一份，不会读成别人的', () => {
    saveReciteLog(log('jiangxue', 95), null)
    expect(loadReciteLogs(null).jiangxue?.score).toBe(95)
    expect(loadReciteLogs('child-a')).toEqual({})
  })

  it('旧版混在一起的那份进度直接丢掉，不迁给任何孩子', () => {
    const store = installStorage({
      'growbuddy.poemRecite.v1': JSON.stringify({ yonge: log('yonge', 88) })
    })
    expect(loadReciteLogs('child-a')).toEqual({})
    expect(store.has('growbuddy.poemRecite.v1')).toBe(false)
  })
})
