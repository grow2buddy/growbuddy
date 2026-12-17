import { describe, expect, it } from 'vitest'
import { COMPANION_SPECIES, getSpecies } from './catalog'
import { petSpriteFile } from './sprites'
import { pickTrickForm, unlockedTrickForms } from './trick'

function species(id: string) {
  const found = getSpecies(id)
  if (!found) throw new Error(`missing species ${id}`)
  return found
}

describe('unlockedTrickForms', () => {
  it('按立绘去重，并把共用立绘的阶段名合并', () => {
    // 小猫：0/1 用 cat-0，2/3 用 cat-2，4/5 用主形态
    const forms = unlockedTrickForms(species('cat'), 5)
    expect(forms.map((form) => form.stageIndex)).toEqual([0, 2, 4])
    expect(forms.map((form) => form.label)).toEqual(['幼年·少年', '青年·成年', '成熟·羁绊'])
    expect(new Set(forms.map((form) => form.spriteUrl)).size).toBe(forms.length)
  })

  it('只解锁到中间阶段时只包含已解锁形态', () => {
    const forms = unlockedTrickForms(species('fox'), 3)
    expect(forms.map((form) => form.label)).toEqual(['幼年·少年', '青年·成年'])
  })

  it('植物每个阶段都有独立立绘', () => {
    const forms = unlockedTrickForms(species('wheat'), 3)
    expect(forms.map((form) => form.label)).toEqual(['幼苗', '分蘖期', '抽穗期', '成熟'])
  })

  it('阶段越界时收敛到最后一阶，幼年始终可用', () => {
    const forms = unlockedTrickForms(species('carrot'), 99)
    expect(forms).toHaveLength(species('carrot').stages.length)
    expect(forms[0].stageIndex).toBe(0)
    const clamped = unlockedTrickForms(species('bunny'), -3)
    expect(clamped.map((form) => form.stageIndex)).toEqual([0])
  })

  it('未收录物种返回空列表', () => {
    const unknown = { ...COMPANION_SPECIES[0], id: 'unknown', stages: COMPANION_SPECIES[0].stages }
    expect(unlockedTrickForms(unknown, 2)).toEqual([])
  })
})

describe('pickTrickForm', () => {
  const forms = unlockedTrickForms(species('cat'), 5)
  const spriteOf = (stage: number) => petSpriteFile('cat', stage) ?? ''

  it('永远不会挑中与当前画面相同的立绘', () => {
    for (const form of forms) {
      for (const roll of [0, 0.34, 0.67, 0.999]) {
        const picked = pickTrickForm(forms, form.spriteUrl, () => roll)
        expect(picked?.spriteUrl).not.toBe(form.spriteUrl)
      }
    }
  })

  it('当前是“成年”时不会挑到共用立绘的“青年”组', () => {
    // 第 3 阶「成年」与第 2 阶共用 cat-2.webp，按立绘过滤后只能选幼年或成熟
    const picked = pickTrickForm(forms, spriteOf(3), () => 0)
    expect(picked?.stageIndex).toBe(0)
  })

  it('随机值落在候选区间两端时取第一个或最后一个', () => {
    expect(pickTrickForm(forms, spriteOf(0), () => 0)?.spriteUrl).toBe(spriteOf(2))
    expect(pickTrickForm(forms, spriteOf(0), () => 0.999)?.spriteUrl).toBe(spriteOf(4))
  })

  it('只有一个形态时返回它自己', () => {
    const single = unlockedTrickForms(species('fox'), 0)
    expect(single).toHaveLength(1)
    expect(pickTrickForm(single, single[0].spriteUrl, () => 0.5)?.stageIndex).toBe(0)
  })

  it('没有可用形态时返回 null', () => {
    expect(pickTrickForm([], spriteOf(0), () => 0.5)).toBeNull()
  })
})
