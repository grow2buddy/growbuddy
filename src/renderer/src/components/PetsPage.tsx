import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { todayKey } from '../lib/date'
import {
  CARE_ACTIONS,
  COMPANION_SPECIES,
  DAILY_CARE_LIMIT,
  careActionCopy,
  expToNextStage,
  getSpecies,
  stageIndexOf
} from '../lib/pets/catalog'
import { canCareToday, settlePetMood } from '../lib/pets/growth'
import { petSpriteFile } from '../lib/pets/sprites'
import { pickTrickForm, unlockedTrickForms, type TrickForm } from '../lib/pets/trick'
import { SPECIES_VOICE_LINES, roleOfSpecies, theaterLinesFor, type TheaterEpisode, type VoiceCard, type VoiceRole } from '@shared/voice'
import { resolveSproutSettings } from '@shared/sprout'
import {
  companionVoiceGate,
  pickVoiceLine,
  speakCompanionLine,
  speakSequence,
  sproutVoiceGate,
  stopSequence,
  voicePlayer,
  type VoiceSpeakResult
} from '../lib/voice'
import type { CareAction, Pet } from '@shared/types'
import PetArt2D from './pets2d/PetArt2D'
import { EvolutionModal, MemoryBookPanel, PetDexPanel } from './pets2d/PetDiary'
import { SoundBookPanel } from './pets2d/SoundBook'

/** 真实阶段由经验推导；冗余的 stageIndex 仅作兜底 */
function realStageIndex(p: Pet): number {
  const species = getSpecies(p.speciesId)
  return species ? stageIndexOf(species, p.exp) : p.stageIndex
}

/** 右侧列表每个物种的进度条配色（绘本暖色板） */
const SPECIES_BAR: Record<string, string> = {
  fox: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  dog: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  cat: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  bunny: 'linear-gradient(90deg,#f6a9c8,#ec7fa6)',
  cabbage: 'linear-gradient(90deg,#a6d977,#6fae4c)',
  carrot: 'linear-gradient(90deg,#ffc06a,#f39338)',
  wheat: 'linear-gradient(90deg,#f2cf5b,#e0a93c)'
}

function moodBubble(mood: number): string {
  if (mood < 35) return '有点想你多陪陪它'
  if (mood < 70) return '今天也在慢慢长大'
  return '今天超开心的！'
}

type TabKey = 'pets' | 'dex' | 'memories' | 'voices'
type RosterFilter = 'all' | 'pet' | 'plant'

export default function PetsPage({ onGoShop }: { onGoShop?: () => void } = {}) {
  const { data, activeChild, actions } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 照顾动作触发宠物反馈动画：nonce 递增确保同一动作重复点击也能重新触发
  const [careTrigger, setCareTrigger] = useState<{ action: CareAction; nonce: number } | null>(null)
  const careNonce = useRef(0)
  const [tab, setTab] = useState<TabKey>('pets')
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all')
  const [evolveId, setEvolveId] = useState<string | null>(null)
  // “变个术法”：只临时换外观，不写回 exp / 阶段 / 图鉴
  const [trick, setTrick] = useState<{ petId: string; form: TrickForm } | null>(null)
  const [trickLine, setTrickLine] = useState<string | null>(null)
  const [casting, setCasting] = useState(false)
  const trickTimers = useRef<number[]>([])
  // 每个孩子每天进养成页只结算一次探险（action 内部本身也幂等）
  const adventureSyncedKey = useRef('')
  const today = todayKey()

  const pets =
    data && activeChild ? (data.pets ?? []).filter((p) => p.childId === activeChild.id) : []

  const clearTrickTimers = useCallback(() => {
    trickTimers.current.forEach((id) => window.clearTimeout(id))
    trickTimers.current = []
  }, [])

  const resetTrick = useCallback(() => {
    clearTrickTimers()
    setTrick(null)
    setTrickLine(null)
    setCasting(false)
  }, [clearTrickTimers])

  // 卸载时清掉定时器，避免在已离开的页面上改状态
  useEffect(() => () => clearTrickTimers(), [clearTrickTimers])

  // 切换宠物或真实阶段变化（进化）时收起术法，避免外观与成长进度对不上
  const focusedPet = pets.find((p) => p.id === selectedId) ?? pets[0] ?? null
  const focusedStage = focusedPet ? realStageIndex(focusedPet) : 0
  useEffect(() => {
    resetTrick()
  }, [focusedPet?.id, focusedStage, resetTrick])

  // 默认选中第一只养成物
  useEffect(() => {
    if (!selectedId && pets.length > 0) setSelectedId(pets[0].id)
  }, [selectedId, pets])

  // 进化仪式队列：真实阶段超过“已庆祝阶段”的宠物逐个弹，关闭后自动切下一只
  useEffect(() => {
    if (pets.length === 0) {
      setEvolveId(null)
      return
    }
    setEvolveId((prev) => {
      if (prev) {
        const current = pets.find((p) => p.id === prev)
        if (current && realStageIndex(current) > (current.celebratedStage ?? realStageIndex(current))) {
          return prev
        }
      }
      const next = pets.find(
        (p) => realStageIndex(p) > (p.celebratedStage ?? realStageIndex(p))
      )
      return next?.id ?? null
    })
  }, [pets])

  // 进页时按当日真实打卡结算探险明信片
  useEffect(() => {
    if (!data || !activeChild) return
    const key = `${activeChild.id}:${today}`
    if (adventureSyncedKey.current === key) return
    adventureSyncedKey.current = key
    actions.syncPetAdventures()
  }, [data, activeChild, today, actions])

  const voiceSettings = resolveSproutSettings(data?.settings?.sprout)
  const heardKeys = (data?.voiceHeard ?? []).find((row) => row.childId === activeChild?.id)?.keys ?? []
  const [showPlaying, setShowPlaying] = useState<string | null>(null)

  /** 被拦时给孩子一句能读懂的话：点了没反应最像"坏了" */
  const [voiceHint, setVoiceHint] = useState<string | null>(null)
  const hintTimer = useRef<number | null>(null)
  const showVoiceHint = (result: VoiceSpeakResult | string | null) => {
    const text =
      result === 'quiet'
        ? '现在是休息时间，等白天再听吧'
        : result === 'muted'
          ? '声音被关掉了，请在家长设置里打开'
          : result === 'disabled'
            ? '这个伙伴的声音还关着，请在家长设置里打开'
            : result === 'busy'
              ? '正在放别的声音，等它说完再点'
              : result === 'missing' || result === 'blocked'
                ? '这段声音还没准备好'
                : null
    if (hintTimer.current !== null) window.clearTimeout(hintTimer.current)
    hintTimer.current = null
    setVoiceHint(text)
    if (text) {
      hintTimer.current = window.setTimeout(() => {
        hintTimer.current = null
        setVoiceHint(null)
      }, 4200)
    }
  }
  useEffect(
    () => () => {
      if (hintTimer.current !== null) window.clearTimeout(hintTimer.current)
    },
    []
  )

  /** 图鉴回听：孩子主动点的，不占每日额度、夜里也能听，但尊重静音与角色开关 */
  const playGalleryCard = (card: VoiceCard) => {
    stopSequence()
    const gate =
      card.role === 'sprout'
        ? sproutVoiceGate(voiceSettings, false)
        : companionVoiceGate(
            voiceSettings,
            card.role === 'cabbage' || card.role === 'carrot' || card.role === 'wheat'
              ? 'plant'
              : 'pet',
            false
          )
    void voicePlayer
      .speak(card.text, {
        role: card.role,
        id: `gallery.${card.key}`,
        priority: 3,
        ...gate
      })
      .then((result) => {
        if (result !== 'played') showVoiceHint(voicePlayer.lastBlockReason)
      })
  }

  /** 进化仪式：打开弹窗时它先开口，用当前阶段的专属那句 */
  const spokenEvolve = useRef('')
  useEffect(() => {
    if (!evolveId) return
    const pet = pets.find((item) => item.id === evolveId)
    const species = pet ? getSpecies(pet.speciesId) : undefined
    if (!pet || !species) return
    const stage = realStageIndex(pet)
    const key = `${pet.id}:${stage}`
    if (spokenEvolve.current === key) return
    spokenEvolve.current = key
    const role = roleOfSpecies(species.id) as Exclude<VoiceRole, 'sprout'>
    const line = SPECIES_VOICE_LINES[role].evolve[Math.min(stage, SPECIES_VOICE_LINES[role].evolve.length - 1)]
    void speakCompanionLine({
      speciesId: species.id,
      stageIndex: stage,
      stageCount: species.stages.length,
      text: line,
      id: `pet.${species.id}.evolve.${stage}`,
      kind: species.kind,
      settings: voiceSettings,
      priority: 2,
      delayMs: 320
    })
  }, [evolveId, pets, voiceSettings])

  /** 心情低的时候进来看它：轻轻说一句，一天一次 */
  const spokenMood = useRef('')
  useEffect(() => {
    if (!focusedPet) return
    const species = getSpecies(focusedPet.speciesId)
    if (!species) return
    const mood = settlePetMood(focusedPet, today).mood
    if (mood >= 35) return
    const key = `${focusedPet.id}:${today}`
    if (spokenMood.current === key) return
    spokenMood.current = key
    const role = roleOfSpecies(species.id) as Exclude<VoiceRole, 'sprout'>
    void speakCompanionLine({
      speciesId: species.id,
      stageIndex: stageIndexOf(species, focusedPet.exp),
      stageCount: species.stages.length,
      text: pickVoiceLine(SPECIES_VOICE_LINES[role].moodLow, key),
      id: `pet.${species.id}.mood`,
      kind: species.kind,
      settings: voiceSettings,
      priority: 2,
      delayMs: 700
    })
  }, [focusedPet, today, voiceSettings])

  useEffect(() => () => stopSequence(), [])

  // 切走标签页或换伙伴时，小剧场立刻收声，不在后台继续念（首次挂载不打断进页问候）
  const lastPanelKey = useRef('')
  useEffect(() => {
    const key = `${tab}|${selectedId ?? ''}`
    if (!lastPanelKey.current) {
      lastPanelKey.current = key
      return
    }
    if (lastPanelKey.current === key) return
    lastPanelKey.current = key
    stopSequence()
    setShowPlaying(null)
  }, [tab, selectedId])

  if (!data || !activeChild) return null

  const selected = pets.find((p) => p.id === selectedId) ?? pets[0] ?? null
  const memories = (data.petMemories ?? []).filter((m) => m.childId === activeChild.id)
  const dex = (data.petDex ?? []).filter((d) => d.childId === activeChild.id)

  const tabs: { key: TabKey; label: string; icon: string; badge?: number }[] = [
    { key: 'pets', label: '我的伙伴', icon: '🐾' },
    { key: 'dex', label: '成长图鉴', icon: '📖' },
    { key: 'memories', label: '纪念册', icon: '💌', badge: memories.length },
    { key: 'voices', label: '声音图鉴', icon: '🔊' }
  ]

  const tabBar = (
    <div className="pd2-topbar">
      <nav className="pd-tabs" role="tablist" aria-label="养成内容切换">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'is-active' : ''}
            onClick={() => setTab(t.key)}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
            {typeof t.badge === 'number' && t.badge > 0 && (
              <i className="pd-tab-badge">{t.badge}</i>
            )}
          </button>
        ))}
      </nav>
    </div>
  )

  if (pets.length === 0) {
    return (
      <div className="pets-page pd2">
        {tabBar}
        {tab === 'pets' && (
          <>
            <div className="pets-empty card">
              <span className="pets-empty-emoji" aria-hidden="true">
                🌱
              </span>
              <h2>还没有养成物</h2>
              <p>去「商店」的养成小屋，用勋章领养一只小宠物或种一棵植物吧。每天打卡会陪它一起长大哦。</p>
              {onGoShop && (
                <button type="button" className="btn btn-primary pets-empty-cta" onClick={onGoShop}>
                  去养成小屋看看
                </button>
              )}
            </div>
            <section className="pets-teaser">
              <div className="pets-teaser-head">
                <strong>养成小屋里可以领养</strong>
                <span>用勋章换，每天打卡陪它长大</span>
              </div>
              <div className="pets-teaser-grid">
                {COMPANION_SPECIES.map((species) => (
                  <button
                    key={species.id}
                    type="button"
                    className={`pets-teaser-card ${species.kind === 'plant' ? 'is-plant' : ''}`}
                    onClick={onGoShop}
                    disabled={!onGoShop}
                  >
                    <span className="pets-teaser-emoji" aria-hidden="true">
                      {species.stages[0]?.emoji ?? '🐾'}
                    </span>
                    <strong>{species.name}</strong>
                    <small>
                      {species.stages.length} 个成长阶段 · {species.cost} 枚
                    </small>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === 'dex' && <PetDexPanel dex={dex} />}
        {tab === 'memories' && <MemoryBookPanel memories={memories} />}
        {tab === 'voices' && (
          <SoundBookPanel
            heard={heardKeys}
            playingId={null}
            hint={voiceHint}
            onPlayCard={playGalleryCard}
            onPlayEpisode={() => undefined}
          />
        )}
      </div>
    )
  }

  if (!selected) return null
  const species = getSpecies(selected.speciesId)
  if (!species) return null

  const stageIndex = stageIndexOf(species, selected.exp)
  const stage = species.stages[stageIndex]
  const expProg = expToNextStage(species, selected.exp)
  const maxed = expProg.needed === 0
  const displayMood = settlePetMood(selected, today).mood
  const careUsedToday = selected.lastCareDate === today ? selected.careToday : 0
  const careLeft = Math.max(0, DAILY_CARE_LIMIT - careUsedToday)
  const canCare = canCareToday(selected, today)

  const trickForm = trick && trick.petId === selected.id ? trick.form : null
  const trickForms = unlockedTrickForms(species, stageIndex)
  const displayStageIndex = trickForm ? trickForm.stageIndex : stageIndex
  const displayStage = species.stages[displayStageIndex] ?? stage
  const selectedSprite = petSpriteFile(selected.speciesId, displayStageIndex)
  const bubbleText = trickLine ?? moodBubble(displayMood)

  const speciesRole = roleOfSpecies(species.id) as Exclude<VoiceRole, 'sprout'>
  const speciesVoice = SPECIES_VOICE_LINES[speciesRole]

  /** 让这只养成物说一句：心情低用蔫版，否则按阶段变声；事件语音晚一点开口给音效让位 */
  const speakPet = (text: string, id: string, priority: 2 | 3, delayMs = 240) =>
    speakCompanionLine({
      speciesId: species.id,
      stageIndex,
      stageCount: species.stages.length,
      text,
      id,
      kind: species.kind,
      settings: voiceSettings,
      priority,
      delayMs,
      mood: displayMood
    })

  /** 小剧场：小芽 + 当前伙伴演一段，播完自动收尾 */
  const playEpisode = async (episode: TheaterEpisode) => {
    stopSequence()
    setShowPlaying(episode.id)
    setVoiceHint(null)
    const result = await speakSequence(theaterLinesFor(episode, speciesRole), {
      id: episode.id,
      gapMs: 260,
      // 孩子主动点开的一场戏，不占"主动出声"的每日额度
      priority: 3,
      ...companionVoiceGate(voiceSettings, species.kind, false)
    })
    setShowPlaying((current) => (current === episode.id ? null : current))
    if (result !== 'played') showVoiceHint(voicePlayer.lastBlockReason)
  }

  /** 摸一下：只出声，不动数据；连点有 2.4 秒冷却，免得变成复读机 */
  const lastPetAt = useRef(0)
  const petIt = () => {
    const now = Date.now()
    if (now - lastPetAt.current < 2400) return
    lastPetAt.current = now
    void speakPet(
      pickVoiceLine(speciesVoice.pet, `${selected.id}:${today}`),
      `pet.${species.id}.pet`,
      3,
      0
    )
  }

  /** 播放一次变形/还原的弹跳与闪光 */
  const playCastPop = (duration = 1400) => {
    setCasting(true)
    trickTimers.current.push(window.setTimeout(() => setCasting(false), duration))
  }

  const castTrick = () => {
    // 术法中再次点击 = 提前变回来
    if (trickForm) {
      clearTrickTimers()
      setTrick(null)
      setTrickLine('好呀，我变回来啦～')
      playCastPop(1000)
      trickTimers.current.push(window.setTimeout(() => setTrickLine(null), 2600))
      return
    }

    const form = pickTrickForm(
      trickForms,
      petSpriteFile(selected.speciesId, stageIndex) ?? ''
    )
    if (!form || trickForms.length < 2) {
      clearTrickTimers()
      setTrickLine('等我再长大一点，就学会新术法啦')
      trickTimers.current.push(window.setTimeout(() => setTrickLine(null), 2600))
      return
    }

    clearTrickTimers()
    setTrick({ petId: selected.id, form })
    const castLine = speciesVoice.trick[0] ?? '主人，我给你变个术法！✨'
    setTrickLine(castLine)
    void speakPet(castLine, `pet.${species.id}.trick`, 3, 0)
    playCastPop(1500)
    trickTimers.current.push(
      window.setTimeout(() => setTrickLine(`看，我是${form.label}的我呀`), 1600)
    )
    // 术法持续一会儿后自动变回真实形态
    trickTimers.current.push(
      window.setTimeout(() => {
        setTrick(null)
        setTrickLine('术法时间到，我又长大啦～')
        playCastPop(1100)
        trickTimers.current.push(window.setTimeout(() => setTrickLine(null), 3000))
      }, 12000)
    )
  }

  const evolvePet = evolveId ? pets.find((p) => p.id === evolveId) ?? null : null
  const evolveStage = evolvePet ? realStageIndex(evolvePet) : 0
  const closeEvolve = () => {
    if (evolvePet) actions.dismissPetEvolution(evolvePet.id, evolveStage)
    setEvolveId(null)
  }

  const rosterPets = pets.filter((p) => {
    if (rosterFilter === 'all') return true
    const sp = getSpecies(p.speciesId)
    return rosterFilter === 'plant' ? sp?.kind === 'plant' : sp?.kind !== 'plant'
  })

  return (
    <div className="pets-page pd2">
      {tabBar}

      {tab === 'pets' && (
        <div className="pd2-layout">
          {/* 左：沉浸式儿童房舞台 + 悬浮 HUD */}
          <section
            className={`pd2-stage-card${casting ? ' is-casting' : ''}`}
            onClick={(event) => {
              const target = event.target as HTMLElement
              // 按钮和 HUD 有自己的动作，点画面（立绘 / 空地）才算"摸一下"
              if (target.closest('button') || target.closest('.pd2-hud')) return
              petIt()
            }}
          >
            <PetArt2D
              key={selected.id}
              speciesId={selected.speciesId}
              exp={selected.exp}
              careTrigger={careTrigger}
              mood={displayMood}
              stageOverride={trickForm?.stageIndex ?? null}
            />

            <div className="pd2-greeting">
              今天也要
              <br />
              开心长大呀<span className="pd2-greeting-heart">♥</span>
            </div>

            <button
              type="button"
              className={`pd2-trick-btn${trickForm ? ' is-on' : ''}`}
              onClick={castTrick}
              aria-pressed={trickForm !== null}
              title={
                trickForm
                  ? '让TA变回现在的形态'
                  : trickForms.length < 2
                    ? '再长大一点就能变新形态啦'
                    : '让TA随机变成一个已解锁的形态'
              }
            >
              <span className="pd2-trick-ico" aria-hidden="true">
                🪄
              </span>
              {trickForm ? '变回来' : '变个术法'}
            </button>

            <div className="pd2-floats" aria-hidden="true">
              <span className="pd2-float f1">💗</span>
              <span className="pd2-float f2">✨</span>
              <span className="pd2-float f3">⭐</span>
              <span className="pd2-float f4">💛</span>
            </div>

            {casting && (
              <div className="pd2-magic" aria-hidden="true">
                <span className="pd2-magic-ring" />
                <span className="pd2-magic-flash" />
                {Array.from({ length: 14 }).map((_, i) => {
                  const angle = (i / 14) * Math.PI * 2
                  const sparkles = ['✨', '⭐', '💫', '🌟']
                  return (
                    <span
                      key={i}
                      className="pd2-magic-spark"
                      style={{
                        ['--dx' as string]: `${Math.cos(angle) * (86 + (i % 3) * 30)}px`,
                        ['--dy' as string]: `${Math.sin(angle) * (66 + (i % 4) * 20) - 28}px`,
                        fontSize: `${14 + (i % 4) * 4}px`,
                        animationDelay: `${i * 24}ms`
                      }}
                    >
                      {sparkles[i % sparkles.length]}
                    </span>
                  )
                })}
              </div>
            )}

            <div className={`pd2-bubble${trickLine ? ' is-magic' : ''}`} key={bubbleText}>
              {bubbleText}
              {!trickLine && <span className="h">♥</span>}
            </div>

            <div className="pd2-hud">
              <div className="pd2-hud-top">
                <div className="pd2-avatar">
                  {selectedSprite ? (
                    <img src={selectedSprite} alt="" />
                  ) : (
                    <span>{displayStage?.emoji ?? '🐾'}</span>
                  )}
                </div>
                <div className="pd2-meta">
                  <div className="pd2-name-row">
                    <span className="pd2-name">{selected.name}</span>
                    <span className="pd2-name-heart">♥</span>
                    <span className="pd2-kind-tag">
                      {species.kind === 'plant' ? '植物' : '宠物'}
                    </span>
                    <span className="pd2-stage-label">
                      {species.name} · {trickForm ? `${trickForm.label}（术法）` : stage.name}
                      {maxed ? '（已满级）' : ''}
                    </span>
                  </div>
                  <div className="pd2-bars">
                    <div className="pd2-bar-block">
                      <div className="pd2-bar-label">
                        <span>成长值</span>
                        <b>{maxed ? '满级' : `${expProg.current} / ${expProg.needed}`}</b>
                      </div>
                      <div className="pd2-track">
                        <i
                          className="pd2-fill exp"
                          style={{
                            width: maxed
                              ? '100%'
                              : `${Math.min(100, (expProg.current / expProg.needed) * 100)}%`
                          }}
                        />
                      </div>
                    </div>
                    <div className="pd2-bar-block">
                      <div className="pd2-bar-label">
                        <span>心情值</span>
                        <b>{displayMood} ♥</b>
                      </div>
                      <div className="pd2-track">
                        <i className="pd2-fill mood" style={{ width: `${displayMood}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pd2-actions">
                {CARE_ACTIONS.map((ca) => {
                  const copy = careActionCopy(ca.action, species.kind)
                  return (
                    <button
                      key={ca.action}
                      type="button"
                      className={`pd2-care-btn is-${ca.action}`}
                      disabled={!canCare}
                      aria-label={copy.label}
                      onClick={() => {
                        actions.carePet(selected.id, ca.action)
                        careNonce.current += 1
                        setCareTrigger({ action: ca.action, nonce: careNonce.current })
                        const line = maxed
                          ? pickVoiceLine(speciesVoice.max, `${selected.id}:max`)
                          : pickVoiceLine(
                              speciesVoice.care[ca.action],
                              `${selected.id}:${ca.action}:${today}`
                            )
                        void speakPet(
                          line,
                          `pet.${species.id}.care.${ca.action}`,
                          3,
                          0
                        )
                      }}
                    >
                      <span className="pd2-care-ico" aria-hidden="true">
                        {copy.emoji}
                      </span>
                      {copy.label}
                    </button>
                  )
                })}
                <span className="pd2-care-tip">今天还能照顾 {careLeft} 次</span>
              </div>
            </div>
          </section>

          {/* 右：我的养成物 */}
          <aside className="pd2-roster">
            <div className="pd2-roster-head">
              <div className="pd2-roster-title">
                <span className="pd2-paw">🐾</span>
                我的养成物
              </div>
              <span className="pd2-roster-count">{pets.length} 只</span>
            </div>

            <div className="pd2-filter">
              {(
                [
                  { key: 'all', label: '全部', icon: '🧡' },
                  { key: 'pet', label: '宠物', icon: '🐶' },
                  { key: 'plant', label: '植物', icon: '🌱' }
                ] as { key: RosterFilter; label: string; icon: string }[]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={rosterFilter === f.key ? 'is-on' : ''}
                  onClick={() => setRosterFilter(f.key)}
                >
                  <span aria-hidden="true">{f.icon}</span>
                  {f.label}
                </button>
              ))}
            </div>

            <div className="pd2-roster-grid">
              {rosterPets.map((p) => {
                const sp = getSpecies(p.speciesId)
                const si = sp ? stageIndexOf(sp, p.exp) : p.stageIndex
                const st = sp?.stages[si]
                const prog = sp ? expToNextStage(sp, p.exp) : { current: 0, needed: 0 }
                const pct =
                  prog.needed === 0 ? 100 : Math.min(100, (prog.current / prog.needed) * 100)
                const sprite = petSpriteFile(p.speciesId, si)
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pd2-pet ${p.id === selected.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <span className="pd2-pet-circle">
                      {sprite ? (
                        <img src={sprite} alt={p.name} />
                      ) : (
                        <span className="pd2-pet-emoji">{st?.emoji ?? '🐾'}</span>
                      )}
                      {p.id === selected.id && <i className="pd2-pet-badge">♥</i>}
                    </span>
                    <strong className="pd2-pet-name">{p.name}</strong>
                    <span className="pd2-mini-track">
                      <i
                        style={{
                          width: `${pct}%`,
                          background: SPECIES_BAR[p.speciesId] ?? '#9fc6ef'
                        }}
                      />
                    </span>
                    <small className="pd2-pet-val">
                      {prog.needed === 0 ? '已满级' : `${prog.current}/${prog.needed}`}
                    </small>
                  </button>
                )
              })}
              {rosterPets.length === 0 && (
                <p className="pd2-roster-empty">这个分类下还没有养成物</p>
              )}
            </div>

            {onGoShop && (
              <button type="button" className="pd2-cta" onClick={onGoShop}>
                <span className="pd2-cta-gift" aria-hidden="true">
                  🎁
                </span>
                <span className="pd2-cta-txt">
                  解锁更多养成物，陪伴你<em>成长</em>吧！
                </span>
                <span className="pd2-cta-arrow">→</span>
              </button>
            )}
          </aside>
        </div>
      )}

      {tab === 'dex' && <PetDexPanel dex={dex} />}
      {tab === 'memories' && <MemoryBookPanel memories={memories} />}
      {tab === 'voices' && (
        <SoundBookPanel
          heard={heardKeys}
          speciesRole={speciesRole}
          playingId={showPlaying}
          hint={voiceHint}
          onPlayCard={playGalleryCard}
          onPlayEpisode={(episode) => void playEpisode(episode)}
        />
      )}

      {evolvePet && <EvolutionModal pet={evolvePet} onClose={closeEvolve} />}
    </div>
  )
}
