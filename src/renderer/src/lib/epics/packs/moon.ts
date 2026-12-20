import type { ChildStage, EpicChapter, EpicPack, EpicStage, EpicTitle } from '@shared/epic'
import {
  MOON_GRID,
  MOON_XIAONIAN,
  peopleOfSlot,
  slotStageId,
  threadsOfSlot,
  volumeIndex,
  type MoonPerson
} from '@shared/moon'
import { xiaonianId } from '../moon'
import { momentOfCode } from '../moonMoments'
import { moonMomentArt } from '../moonArt'

/**
 * 史诗 05：《同一轮月亮下》世界史共时认人
 *
 * 12 册 × 2 格 = 24 个「同一时刻」，每格 4 个真实的人 = 96 位。
 * 玩法：四行谜面猜人；第三章的第四行是「反转行」，猜完人还要判一次真假。
 * 收集：96 张《人名图鉴》+ 24 形态《小年图鉴》。
 */

const ALL: ChildStage[] = ['middle', 'upper', 'junior']

/** 每卷的时代器物 → 章节图标 */
const VOLUME_EMOJI = ['🏺', '🎋', '📜', '🪨', '🧥', '🍶', '🖌️', '🐎', '🧭', '🔭', '🧮', '🚂']

/** 声音家族 → 卡面图标 */
const VOICE_EMOJI: Record<string, string> = {
  文士: '📜',
  君主: '👑',
  匠人: '🔨',
  女子: '🌸',
  行者: '🐎',
  长者: '🕯️',
  远方: '🧭',
  少年: '🌱'
}

export function personEmoji(person: MoonPerson): string {
  return VOICE_EMOJI[person.voice] ?? '🌙'
}

/** 一格关卡的固定提示语（内容包不写死答案，只给方法论） */
function stageHints(): string[] {
  return [
    '谜面里没有他的名字，也没有朝代和都城名。',
    '猜不出，可以让小年闻一闻，先给一个物件的气味。',
    '真猜错了也没关系，看一眼他的来路，比背下来更牢。'
  ]
}

function buildStage(code: string, chapterId: string, volumeNumber: number): EpicStage {
  const slot = MOON_GRID.find((item) => item.code === code)
  const people = peopleOfSlot(code)
  const stageId = slotStageId(code)
  const xiaonian = MOON_XIAONIAN.find(
    (item) => item.volume === code.split('·')[0].replace(/^卷/, '') && item.slot === code.split('·')[1]
  )
  const threads = threadsOfSlot(code)
  const moment = momentOfCode(code)
  return {
    id: stageId,
    chapterId,
    title: moment?.name ?? code,
    code,
    cover: moonMomentArt(code),
    emoji: VOLUME_EMOJI[volumeNumber - 1] ?? '🌙',
    ageBands: ALL,
    kind: 'game',
    verify: 'game',
    primarySubject: 'history',
    subjects: ['geography', 'social'],
    summary: slot?.about ?? '同一时刻的四个地方，四个人。',
    collectibleId: xiaonian ? xiaonianId(xiaonian.id) : undefined,
    coPlay: '和孩子一起猜，猜错的那个人，往往是聊得最久的。',
    game: {
      template: 'guessWho',
      skin: 'moon',
      taskCard: `这一格是${slot?.years ?? '同一时刻'}。四个人互不知道对方存在，可抬头是同一轮月亮。先认出第一个。`,
      hints: stageHints(),
      data: {
        guess: {
          slot: code,
          year: slot?.years ?? '',
          intro: [slot?.about, threads.length ? `这一格的另外三条线：${threads.map((item) => item.line).join('、')}。` : '']
            .filter(Boolean)
            .join(' '),
          people: people.map((person) => ({
            id: person.id,
            name: person.name,
            blurb: person.blurb,
            life: person.life,
            riddles: person.riddle,
            twist: person.twist,
            hints: person.hints,
            truth: person.truth
              ? {
                  claim: person.truth.claim,
                  truth: person.truth.truth,
                  verdict: person.truth.verdict,
                  kind: person.truth.kind
                }
              : undefined,
            source: person.source
              ? {
                  title: person.source.title,
                  nature: person.source.nature,
                  provable: person.source.provable,
                  notProvable: person.source.notProvable
                }
              : undefined,
            emoji: personEmoji(person),
            tier: person.tier,
            civ: person.civ,
            voice: person.voice,
            peers: person.peers
          }))
        }
      },
      win: { type: 'allGuessed' },
      fx: { progress: '月亮抬高一寸', success: 'moonrise' }
    }
  }
}

function buildChapters(): { chapters: EpicChapter[]; stages: EpicStage[] } {
  const chapters: EpicChapter[] = []
  const stages: EpicStage[] = []
  for (let index = 1; index <= 12; index += 1) {
    const book = MOON_GRID.find((item) => volumeIndex(item.volume) === index)
    const codes = MOON_GRID.filter((item) => volumeIndex(item.volume) === index).map((item) => item.code)
    const chapterId = `moon_book_${index}`
    const slots = MOON_GRID.filter((item) => volumeIndex(item.volume) === index)
    chapters.push({
      id: chapterId,
      title: `第${['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'][index - 1]}册 · ${book?.theme ?? ''}`,
      emoji: VOLUME_EMOJI[index - 1] ?? '🌙',
      cover: slots.length ? moonMomentArt(slots[0].code) : undefined,
      summary: slots.length
        ? `两格：${slots
            .map((slot) => {
              // 「差 11 年（846 之后 857 才出生）」这种带注解的年份，摘要里只留前半句
              const years = slot.years.replace(/（[^）]*）\s*$/, '').trim()
              return `${momentOfCode(slot.code)?.name ?? slot.code} ${years}`
            })
            .join('｜')}`
        : '',
      stageIds: codes.map((code) => slotStageId(code))
    })
    codes.forEach((code) => stages.push(buildStage(code, chapterId, index)))
  }
  return { chapters, stages }
}

function buildTitles(): EpicTitle[] {
  const titles: EpicTitle[] = [
    {
      id: 'moon_first_four',
      name: '认得四个人',
      emoji: '🌱',
      description: '在一个时刻里认出四个人，小年第一次换皮。',
      condition: { type: 'stageCount', value: 4 }
    },
    {
      id: 'moon_half',
      name: '半轮月亮',
      emoji: '🌗',
      description: '走完十二格，半个世界在手里。',
      condition: { type: 'stageCount', value: 12 }
    },
    {
      id: 'moon_full',
      name: '满月',
      emoji: '🌕',
      description: '二十四格全部点亮，月亮圆了。',
      condition: { type: 'stageCount', value: 24 }
    }
  ]
  for (let index = 1; index <= 12; index += 1) {
    const book = MOON_GRID.find((item) => volumeIndex(item.volume) === index)
    titles.push({
      id: `moon_book_${index}_done`,
      name: book?.theme ?? `第${index}册`,
      emoji: VOLUME_EMOJI[index - 1] ?? '🌙',
      description: `读完${book?.book ?? `第${index}册`}的两格。`,
      condition: { type: 'chapterDone', chapterId: `moon_book_${index}` }
    })
  }
  titles.push({
    id: 'moon_epic_done',
    name: '九十六个人的月亮',
    emoji: '🌏',
    description: '二十四格、九十六个人全部认完，小年身上是一整幅世界地图。',
    condition: { type: 'epicDone' }
  })
  return titles
}

const built = buildChapters()

export const moonPack: EpicPack = {
  id: 'moon',
  formatVersion: 2,
  version: '1.0.0',
  title: '同一轮月亮下 · 世界史认出九十六个人',
  subtitle: '把世界史切成二十四个「同一时刻」，每一刻放四个真实的人',
  emoji: '🌙',
  skin: 'moon',
  license: '原创内容 · GrowBuddy',
  sources: [{ name: '《同一轮月亮下》方案与数据地基（飞书在线文档）', license: '自有内容' }],
  badge: { id: 'moon_keeper', name: '月亮下的记忆者', emoji: '🌕' },
  chapters: built.chapters,
  stages: built.stages,
  titles: buildTitles(),
  collectibles: MOON_XIAONIAN.map((item) => ({
    id: xiaonianId(item.id),
    name: item.form,
    emoji: item.vessel === '蒸汽' ? '🚂' : VOLUME_EMOJI[volumeIndex(item.volume) - 1] ?? '🌙',
    hint: `${item.look}｜本领从${item.teacher}那里学来`
  }))
}
