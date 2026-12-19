import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { CareAction, Pet, PetDexEntry, PetMemory, SproutSettings } from '@shared/types'
import {
  COMPANION_SPECIES,
  DAILY_CARE_LIMIT,
  careActionCopy,
  expToNextStage,
  getSpecies,
  isMaxStage,
  stageIndexOf
} from '@shared/pets/catalog'
import { canCareToday, settlePetMood } from '@shared/pets/growth'
import { evolutionCopy } from '@renderer/lib/pets/petDiary'
import { pickTrickForm, unlockedTrickForms } from '@renderer/lib/pets/trick'
import {
  PET_ROOM_URL,
  petExpressionFile,
  petExpressionSetKey,
  petMainSpriteFile,
  petSpriteFile
} from '@renderer/lib/pets/sprites'
import {
  THEATER_EPISODES,
  episodeOfWeek,
  roleOfSpecies,
  SPECIES_VOICE_LINES,
  voiceGallery,
  type TheaterEpisode,
  type VoiceCard,
  type VoiceRole
} from '@shared/voice'
import { DEFAULT_SPROUT_SETTINGS, isQuiet } from '@shared/sprout'
import {
  pickVoiceLine,
  speakCompanionLine,
  speakSequence,
  stopSequence,
  voicePlayer
} from '@renderer/lib/voice'
import EmptyState from '../components/EmptyState'
import Skeleton from '../components/Skeleton'
import ChildSwitch from '../components/ChildSwitch'
import ConnectionBadge from '../components/ConnectionBadge'
import { syncEngine, useMobileStore } from '../lib/store'
import { getDeviceTier, onReducedMotionChange, type DeviceTier } from '../lib/deviceTier'
import { tapFeedback, celebrateFeedback } from '../lib/native'
import { todayKey } from '../lib/format'
import { mobileVersion } from '../lib/version'
import '../styles/pets.css'

type Panel = 'home' | 'dex' | 'memory' | 'sound'

interface Props {
  onOpenBadges: () => void
}

const PANELS: { key: Panel; label: string; emoji: string }[] = [
  { key: 'home', label: '我的伙伴', emoji: '🐾' },
  { key: 'dex', label: '图鉴', emoji: '📖' },
  { key: 'memory', label: '纪念册', emoji: '💌' },
  { key: 'sound', label: '声音', emoji: '🎵' }
]

type SpeciesRole = Exclude<VoiceRole, 'sprout'>

function speciesRoleOf(speciesId: string): SpeciesRole {
  return roleOfSpecies(speciesId) as SpeciesRole
}

function formatDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function stageEmoji(speciesId: string | undefined, stageIndex: number | undefined): string {
  const species = speciesId ? getSpecies(speciesId) : undefined
  return species?.stages[stageIndex ?? 0]?.emoji ?? '🐾'
}

/** 形态图：阶段图缺失时回退主形态，再回退 emoji */
function StageArt({
  speciesId,
  stageIndex,
  alt,
  className,
  fallback
}: {
  speciesId: string
  stageIndex: number
  alt: string
  className: string
  fallback: string
}) {
  const stageUrl = petSpriteFile(speciesId, stageIndex)
  const mainUrl = petMainSpriteFile(speciesId)
  const [src, setSrc] = useState<string | null>(stageUrl)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    setSrc(stageUrl)
    setBroken(false)
  }, [stageUrl])

  if (!src || broken) {
    return (
      <span className={`${className} is-emoji`} aria-hidden="true">
        {fallback}
      </span>
    )
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      draggable={false}
      onError={() => {
        if (mainUrl && src !== mainUrl) setSrc(mainUrl)
        else setBroken(true)
      }}
    />
  )
}

export default function PetsScreen({ onOpenBadges }: Props) {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [panel, setPanel] = useState<Panel>('home')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [careTrigger, setCareTrigger] = useState<{ action: CareAction; nonce: number } | null>(null)
  const [petting, setPetting] = useState(false)
  const [blinking, setBlinking] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [trickStage, setTrickStage] = useState<number | null>(null)
  const [trickLine, setTrickLine] = useState<string | null>(null)
  const [casting, setCasting] = useState(false)
  const [evolveQueue, setEvolveQueue] = useState<string[]>([])
  const [preview, setPreview] = useState<{ speciesId: string; stageIndex: number } | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [groupLimit, setGroupLimit] = useState<Record<string, number>>({})
  const [drawerOpen, setDrawerOpen] = useState(true)
  const [tier, setTier] = useState<DeviceTier>(() => getDeviceTier())
  useEffect(() => onReducedMotionChange(() => setTier(getDeviceTier())), [])
  const timers = useRef<number[]>([])
  const pointerStart = useRef<{ x: number; y: number } | null>(null)

  const today = todayKey()
  const pets = useMemo(
    () =>
      (parts?.pets.pets ?? [])
        .filter((pet) => pet.childId === childId)
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [parts?.pets.pets, childId]
  )

  useEffect(() => {
    if (selectedId && pets.some((pet) => pet.id === selectedId)) return
    setSelectedId(pets[0]?.id ?? null)
  }, [pets, selectedId])

  const selected = pets.find((pet) => pet.id === selectedId) ?? pets[0] ?? null
  const species = selected ? getSpecies(selected.speciesId) : undefined
  const stageIndex = selected && species ? stageIndexOf(species, selected.exp) : 0
  const displayStage = trickStage ?? stageIndex
  const mood = selected ? settlePetMood(selected, today).mood : 0
  const settings: SproutSettings = parts?.meta.settings.sprout ?? DEFAULT_SPROUT_SETTINGS

  const clearTimers = () => {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
  }

  useEffect(() => clearTimers, [])
  useEffect(() => {
    clearTimers()
    setTrickStage(null)
    setTrickLine(null)
    setCasting(false)
    stopSequence()
    setPlayingId(null)
  }, [selected?.id])

  useEffect(() => {
    if (!hint) return
    const timer = window.setTimeout(() => setHint(null), 4200)
    return () => window.clearTimeout(timer)
  }, [hint])

  // 切后台 / 锁屏时不要卡在变身态：回来立刻还原，并补一句「术法时间到」
  useEffect(() => {
    let lineTimer = 0
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      const wasCasting = trickStage !== null
      clearTimers()
      setTrickStage(null)
      setCasting(false)
      stopSequence()
      setPlayingId(null)
      if (wasCasting) {
        setTrickLine('术法时间到，我变回来啦')
        lineTimer = window.setTimeout(() => setTrickLine(null), 3000)
      } else {
        setTrickLine(null)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(lineTimer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [trickStage])

  // 眨眼只用定时器，低端机不跑常驻 rAF；关闭动效档完全不眨眼
  useEffect(() => {
    if (!selected || tier === 'off' || mood < 35 || !species) {
      setBlinking(false)
      return
    }
    let blinkTimer = 0
    let hideTimer = 0
    const schedule = () => {
      blinkTimer = window.setTimeout(() => {
        setBlinking(true)
        hideTimer = window.setTimeout(() => {
          setBlinking(false)
          schedule()
        }, 150)
      }, 2800 + Math.random() * 3200)
    }
    schedule()
    return () => {
      window.clearTimeout(blinkTimer)
      window.clearTimeout(hideTimer)
    }
  }, [selected?.id, tier, mood, species])

  // 进化仪式：进入页面后按顺序补播；关闭时写回电脑端
  useEffect(() => {
    const pending = pets
      .filter((pet) => {
        const sp = getSpecies(pet.speciesId)
        if (!sp) return false
        return (pet.celebratedStage ?? 0) < stageIndexOf(sp, pet.exp)
      })
      .map((pet) => pet.id)
    setEvolveQueue(pending)
  }, [pets])

  const evolving = evolveQueue.length > 0 ? pets.find((pet) => pet.id === evolveQueue[0]) : null

  const speakCare = (action: CareAction, pet: Pet) => {
    const sp = getSpecies(pet.speciesId)
    if (!sp) return
    const role = speciesRoleOf(pet.speciesId)
    const text = pickVoiceLine(SPECIES_VOICE_LINES[role].care[action], `${pet.id}:${today}:${action}`)
    void speakCompanionLine({
      speciesId: pet.speciesId,
      stageIndex,
      stageCount: sp.stages.length,
      text,
      id: `care:${pet.id}:${action}`,
      kind: sp.kind,
      settings,
      priority: 2,
      mood
    })
  }

  const care = async (action: CareAction) => {
    if (!selected || !species) return
    tapFeedback()
    const result = await syncEngine.carePet(selected.id, action)
    if (!result.ok) {
      setHint(result.error ?? '现在还不能照顾')
      return
    }
    setCareTrigger({ action, nonce: Date.now() })
    setPetting(true)
    window.setTimeout(() => setPetting(false), 1500)
    speakCare(action, selected)
  }

  const petIt = () => {
    if (!selected || !species) return
    tapFeedback()
    setPetting(true)
    window.setTimeout(() => setPetting(false), 1200)
    const role = speciesRoleOf(selected.speciesId)
    const text = pickVoiceLine(SPECIES_VOICE_LINES[role].pet, `${selected.id}:${today}:pet`)
    void speakCompanionLine({
      speciesId: selected.speciesId,
      stageIndex,
      stageCount: species.stages.length,
      text,
      id: `pet:${selected.id}:${Date.now()}`,
      kind: species.kind,
      settings,
      priority: 3,
      mood
    })
  }

  const castTrick = () => {
    if (!selected || !species) return
    tapFeedback()
    clearTimers()
    if (trickStage !== null) {
      setTrickStage(null)
      setTrickLine(null)
      setCasting(false)
      return
    }
    const forms = unlockedTrickForms(species, stageIndex)
    if (forms.length < 2) {
      setHint('等我再长大一点，就学会新术法啦')
      return
    }
    const current = petSpriteFile(selected.speciesId, stageIndex) ?? ''
    const form = pickTrickForm(forms, current)
    if (!form) return
    setTrickStage(form.stageIndex)
    setCasting(tier !== 'off')
    setTrickLine(`${species.name}变成了「${form.label}」`)
    const role = speciesRoleOf(selected.speciesId)
    const lines = SPECIES_VOICE_LINES[role].trick
    void speakCompanionLine({
      speciesId: selected.speciesId,
      stageIndex,
      stageCount: species.stages.length,
      text: lines[0],
      id: `trick:${selected.id}:${Date.now()}`,
      kind: species.kind,
      settings,
      priority: 3,
      mood
    })
    const second = window.setTimeout(() => {
      setTrickLine(lines[1] ?? `${species.name}换了个样子`)
    }, 1600)
    const back = window.setTimeout(() => {
      setTrickStage(null)
      setCasting(false)
      setTrickLine('术法时间到，我变回来啦')
    }, 12000)
    const clear = window.setTimeout(() => setTrickLine(null), 15000)
    timers.current = [second, back, clear]
  }

  const finishEvolution = () => {
    if (!evolving) return
    const sp = getSpecies(evolving.speciesId)
    if (!sp) {
      setEvolveQueue((queue) => queue.slice(1))
      return
    }
    void syncEngine.confirmPetEvolution(evolving.id, stageIndexOf(sp, evolving.exp))
    celebrateFeedback()
    setEvolveQueue((queue) => queue.slice(1))
  }

  /* ------------------------------ 声音图鉴 ------------------------------ */

  const currentHeard = useMemo(() => {
    const row = (parts?.voice.heard ?? []).find((item) => item.childId === childId)
    return row?.keys ?? []
  }, [parts?.voice.heard, childId])

  const voiceAllowed = (role: VoiceRole): boolean => {
    if (role === 'sprout') return settings.voiceRoles?.sprout !== false
    const plant = role === 'cabbage' || role === 'carrot' || role === 'wheat'
    return plant ? settings.voiceRoles?.plant !== false : settings.voiceRoles?.pet !== false
  }

  const playCard = async (card: VoiceCard) => {
    tapFeedback()
    stopSequence()
    setPlayingId(card.key)
    if (!voiceAllowed(card.role)) {
      setHint('这类角色的声音被家长关掉了')
      setPlayingId(null)
      return
    }
    if (settings.muted) {
      setHint('声音被关掉了')
      setPlayingId(null)
      return
    }
    const result = await voicePlayer.speak(card.text, {
      role: card.role,
      priority: 3,
      enabled: voiceAllowed(card.role),
      muted: settings.muted,
      quiet: false,
      volume: settings.voiceVolume
    })
    if (result === 'missing') setHint('这句声音还没准备好')
    else if (result === 'blocked') setHint('声音被关掉了')
    setPlayingId(null)
  }

  const playEpisode = async (episode: TheaterEpisode) => {
    if (!selected) return
    tapFeedback()
    if (playingId === episode.id) {
      stopSequence()
      setPlayingId(null)
      return
    }
    stopSequence()
    setPlayingId(episode.id)
    const role = speciesRoleOf(selected.speciesId)
    const result = await speakSequence(
      THEATER_EPISODES.find((item) => item.id === episode.id)?.turns.map((turn) => ({
        role: turn.who === 'sprout' ? ('sprout' as VoiceRole) : role,
        text: turn.text,
        gapMs: turn.gapMs
      })) ?? [],
      {
        id: `theater:${episode.id}`,
        priority: 3,
        enabled: voiceAllowed(role) && settings.voiceRoles?.sprout !== false,
        muted: settings.muted,
        quiet: isQuiet(settings, Date.now()),
        volume: settings.voiceVolume
      }
    )
    if (result === 'blocked') setHint('声音被关掉了')
    else if (result === 'missing') setHint('小剧场的声音还没准备好')
    setPlayingId(null)
  }

  /* -------------------------------- 渲染 -------------------------------- */

  if (!parts) {
    return (
      <div className="screen pets-screen">
        <Skeleton rows={5} />
      </div>
    )
  }

  if (!childId) {
    return (
      <div className="screen">
        <EmptyState emoji="👶" title="还没有孩子档案" hint="请家长先在电脑端添加孩子" />
      </div>
    )
  }

  const gallery = voiceGallery()
  const heardSet = new Set(currentHeard)
  const galleryTotal = gallery.reduce((sum, group) => sum + group.cards.length, 0)
  const galleryHeard = gallery.reduce(
    (sum, group) => sum + group.cards.filter((card) => heardSet.has(card.key)).length,
    0
  )
  const week = episodeOfWeek(Date.now())
  // 旧手机包连接新电脑端：版本或声音图鉴总数不一致时，进度分母以电脑为准并给出口径提示
  const desktopVoiceTotal = state.desktopVoiceTotal
  const voiceTotalMismatch =
    desktopVoiceTotal !== null && desktopVoiceTotal !== galleryTotal
  const versionMismatch =
    Boolean(state.desktopVersion) && state.desktopVersion !== mobileVersion()
  const bundleMismatch = voiceTotalMismatch || versionMismatch
  const progressTotal = voiceTotalMismatch
    ? Math.max(galleryTotal, desktopVoiceTotal ?? 0)
    : galleryTotal

  const switcherNode =
    pets.length > 1 ? (
      <div className="chip-row scroll pet-switcher">
        {pets.map((pet) => {
          const sp = getSpecies(pet.speciesId)
          return (
            <button
              key={pet.id}
              type="button"
              className={`chip ${pet.id === selected?.id ? 'active' : ''}`}
              onClick={() => setSelectedId(pet.id)}
            >
              {sp?.stages[stageIndexOf(sp, pet.exp)]?.emoji ?? '🐾'} {pet.name}
            </button>
          )
        })}
      </div>
    ) : null

  const stageNode =
    selected && species ? (
      <section className={`pet-stage card tier-${tier}${casting ? ' is-casting' : ''}`}>
        <img className="pet-room" src={PET_ROOM_URL} alt="" draggable={false} />
        <button
          type="button"
          className="pet-trick-btn"
          onClick={(event) => {
            event.stopPropagation()
            castTrick()
          }}
          aria-label={trickStage !== null ? '变回来' : '变个术法'}
        >
          🪄
          <span>{trickStage !== null ? '变回来' : '变个术法'}</span>
        </button>

        {trickStage !== null && (
          <div className="pet-magic" aria-hidden="true">
            <span className="pet-magic-ring" />
            {(tier === 'full' ? ['✨', '⭐', '💫', '🌟', '✨', '⭐', '💫', '🌟'] : ['✨', '⭐', '✨', '⭐']).map(
              (star, index) => (
                <span
                  key={index}
                  className="pet-magic-star"
                  style={
                    {
                      '--i': index,
                      '--angle': `${index * (tier === 'full' ? 45 : 90)}deg`
                    } as CSSProperties
                  }
                >
                  {star}
                </span>
              )
            )}
          </div>
        )}

        <div
          className="pet-art"
          role="button"
          tabIndex={0}
          aria-label="摸一摸伙伴"
          onPointerDown={(event) => {
            pointerStart.current = { x: event.clientX, y: event.clientY }
          }}
          onPointerUp={(event) => {
            const start = pointerStart.current
            pointerStart.current = null
            if (!start) return
            const moved = Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y)
            if (moved < 12) petIt()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              petIt()
            }
          }}
        >
          <PetPortrait
            key={careTrigger?.nonce ?? 0}
            speciesId={selected.speciesId}
            stageIndex={displayStage}
            petting={petting}
            blinking={blinking && tier !== 'off'}
            lowMood={mood < 35}
            careTrigger={careTrigger}
          />
        </div>

        {trickLine && <p className="pet-bubble">{trickLine}</p>}
        <div className="pet-stage-foot">
          <span>
            {selected.name} · {species.stages[displayStage]?.name ?? ''}
          </span>
          <span>心情 {Math.round(mood)}</span>
        </div>
      </section>
    ) : null

  const statusNode =
    selected && species ? (
      <section className="card pet-status">
        <div className="pet-exp">
          <div className="pet-exp-head">
            <strong>
              {isMaxStage(species, stageIndex)
                ? '已经是最终形态啦'
                : `再攒 ${expToNextStage(species, selected.exp).needed - expToNextStage(species, selected.exp).current} 点经验进化`}
            </strong>
            <span>{selected.exp} 点经验</span>
          </div>
          <div className="pet-bar" aria-hidden="true">
            <i
              style={{
                width: isMaxStage(species, stageIndex)
                  ? '100%'
                  : `${Math.min(
                      100,
                      Math.round(
                        (expToNextStage(species, selected.exp).current /
                          Math.max(1, expToNextStage(species, selected.exp).needed)) *
                          100
                      )
                    )}%`
              }}
            />
          </div>
        </div>

        <div className="pet-care-row">
          {(['feed', 'water', 'play'] as CareAction[]).map((action) => {
            const copy = careActionCopy(action, species.kind)
            const left = Math.max(
              0,
              DAILY_CARE_LIMIT - (selected.lastCareDate === today ? selected.careToday : 0)
            )
            return (
              <button
                key={action}
                type="button"
                className="pet-care-btn"
                disabled={left <= 0}
                onClick={() => void care(action)}
              >
                <span aria-hidden="true">{copy.emoji}</span>
                <strong>{copy.label}</strong>
                <small>{left > 0 ? `今天还能 ${left} 次` : '今天还能 0 次'}</small>
              </button>
            )
          })}
        </div>
        {!canCareToday(settlePetMood(selected, today), today) && (
          <p className="pet-care-note">今天还能照顾 0 次，明天再来陪它吧</p>
        )}
      </section>
    ) : null

  // wide 档（640–819）的「列表抽屉」：舞台旁常驻伙伴列表，紧凑屏仍用顶部 chip
  const drawerNode = (
    <aside className="pet-drawer" aria-label="伙伴列表">
      <button
        type="button"
        className={`pet-drawer-toggle${drawerOpen ? ' is-open' : ''}`}
        aria-expanded={drawerOpen}
        onClick={() => setDrawerOpen((open) => !open)}
      >
        伙伴列表 {drawerOpen ? '▾' : '▸'}
      </button>
      {drawerOpen && (
        <ul className="pet-drawer-list">
          {pets.map((pet) => {
            const sp = getSpecies(pet.speciesId)
            const index = sp ? stageIndexOf(sp, pet.exp) : 0
            return (
              <li key={pet.id}>
                <button
                  type="button"
                  className={pet.id === selected?.id ? 'is-active' : ''}
                  onClick={() => setSelectedId(pet.id)}
                >
                  <span aria-hidden="true">{sp?.stages[index]?.emoji ?? '🐾'}</span>
                  <strong>{pet.name}</strong>
                  <small>{sp?.stages[index]?.name ?? ''}</small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )

  return (
    <div className="screen pets-screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">养成</p>
          <h1 className="screen-title">养成小屋</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={parts.meta.children}
        activeId={childId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      {hint && <p className="banner warn">{hint}</p>}

      <div className="segmented pets-segmented">
        {PANELS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={panel === item.key ? 'active' : ''}
            onClick={() => {
              tapFeedback()
              stopSequence()
              setPlayingId(null)
              setPanel(item.key)
            }}
          >
            <span aria-hidden="true">{item.emoji}</span> {item.label}
          </button>
        ))}
      </div>

      {pets.length === 0 ? (
        <div className="pets-empty">
          <EmptyState emoji="🐣" title="还没有领养伙伴" hint="去勋章页的养成小屋挑一只吧" />
          <button type="button" className="btn btn-primary" onClick={onOpenBadges}>
            去领养
          </button>
        </div>
      ) : panel === 'home' ? (
        <div className="pet-home">
          <div className="pet-home-main">
            {switcherNode}
            {stageNode}
          </div>
          {drawerNode}
          {statusNode}
        </div>
      ) : panel === 'dex' ? (
        <div className="pet-dex-layout">
          <div className="pet-dex-stage">{stageNode}</div>
          <DexPanel dex={parts.pets.petDex} onPreview={setPreview} />
        </div>
      ) : panel === 'memory' ? (
        <MemoryPanel memories={parts.pets.petMemories} />
      ) : (
        <section className="card pet-sound">
          <header className="pet-panel-head">
            <h2>声音图鉴</h2>
            <span>
              {galleryHeard}/{progressTotal} 句
            </span>
          </header>
          <div className="pet-progress" aria-hidden="true">
            <i style={{ width: `${progressTotal ? Math.round((galleryHeard / progressTotal) * 100) : 0}%` }} />
          </div>
          {bundleMismatch && (
            <div className="pet-version-note" role="status">
              <strong>手机包与电脑端不一致</strong>
              <span>
                本机 v{mobileVersion()}（{galleryTotal} 句）· 电脑
                {state.desktopVersion ? ` v${state.desktopVersion}` : ' 版本未知'}（
                {desktopVoiceTotal ?? '未知'} 句），进度与数据以电脑为准
              </span>
              <button
                type="button"
                className="pet-version-btn"
                onClick={() => void syncEngine.acceptDesktopTruth()}
              >
                按电脑端重新同步
              </button>
            </div>
          )}
          <p className="pet-sound-note">已经听过 {galleryHeard} 句，还有 {Math.max(0, progressTotal - galleryHeard)} 句藏在日常里</p>

          <div className="pet-theater">
            <strong>🎭 小剧场</strong>
            <div className="pet-episodes">
              {THEATER_EPISODES.map((episode) => {
                const isWeek = episode.id === week.id
                const playing = playingId === episode.id
                return (
                  <button
                    key={episode.id}
                    type="button"
                    className={`pet-episode${isWeek ? ' is-week' : ''}${playing ? ' is-playing' : ''}`}
                    disabled={!selected}
                    onClick={() => void playEpisode(episode)}
                  >
                    <span aria-hidden="true">{episode.emoji}</span>
                    <span>{episode.title}</span>
                    {isWeek && <em>本周</em>}
                    <b aria-hidden="true">{playing ? '♪' : '▶'}</b>
                  </button>
                )
              })}
            </div>
            {!selected && <p className="pet-sound-note">先领养一只伙伴，小剧场就能开演啦</p>}
          </div>

          {gallery.map((group) => {
            const open = openGroups[group.role] === true
            const heardCount = group.cards.filter((card) => heardSet.has(card.key)).length
            const limit = groupLimit[group.role] ?? 12
            const visibleCards = group.cards.slice(0, limit)
            return (
              <div key={group.role} className="pet-voice-group">
                <button
                  type="button"
                  className="pet-voice-head"
                  aria-expanded={open}
                  onClick={() =>
                    setOpenGroups((current) => ({ ...current, [group.role]: !open }))
                  }
                >
                  <span>
                    {group.emoji} {group.name}
                  </span>
                  <small>
                    {heardCount}/{group.cards.length} {open ? '▾' : '▸'}
                  </small>
                </button>
                {open && (
                  <div className="pet-voice-cards">
                    {visibleCards.map((card) =>
                      heardSet.has(card.key) ? (
                        <button
                          key={card.key}
                          type="button"
                          className={`pet-voice-card${playingId === card.key ? ' is-playing' : ''}`}
                          onClick={() => void playCard(card)}
                        >
                          <span>{card.text}</span>
                          <b aria-hidden="true">🔊</b>
                        </button>
                      ) : (
                        <span key={card.key} className="pet-voice-card is-locked">
                          🔒 <span>？？？</span>
                        </span>
                      )
                    )}
                    {group.cards.length > limit && (
                      <button
                        type="button"
                        className="pet-voice-more"
                        onClick={() =>
                          setGroupLimit((current) => ({ ...current, [group.role]: limit + 12 }))
                        }
                      >
                        再显示 12 张
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </section>
      )}

      {evolving && <EvolutionModal pet={evolving} onClose={finishEvolution} />}

      {preview && (
        <PreviewModal
          speciesId={preview.speciesId}
          stageIndex={preview.stageIndex}
          maxStage={
            parts.pets.petDex.find((entry) => entry.speciesId === preview.speciesId)?.maxStage ??
            preview.stageIndex
          }
          onNavigate={(next) => setPreview({ speciesId: preview.speciesId, stageIndex: next })}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  )
}

/* ------------------------------ 舞台画像 ------------------------------ */

function PetPortrait({
  speciesId,
  stageIndex,
  petting,
  blinking,
  lowMood,
  careTrigger
}: {
  speciesId: string
  stageIndex: number
  petting: boolean
  blinking: boolean
  lowMood: boolean
  careTrigger: { action: CareAction; nonce: number } | null
}) {
  const spriteUrl = petSpriteFile(speciesId, stageIndex)
  const expressionSet = petExpressionSetKey(speciesId, stageIndex)
  const layers = expressionSet
    ? (['blink', 'happy', 'sleepy'] as const)
        .map((kind) => ({ kind, src: petExpressionFile(speciesId, stageIndex, kind) }))
        .filter((layer): layer is { kind: 'blink' | 'happy' | 'sleepy'; src: string } => Boolean(layer.src))
    : []
  const active = lowMood ? 'sleepy' : petting ? 'happy' : blinking ? 'blink' : ''

  if (!spriteUrl) {
    const sp = getSpecies(speciesId)
    return <span className="pet-emoji">{sp?.stages[stageIndex]?.emoji ?? '🐾'}</span>
  }

  return (
    <span
      className={`pet-portrait${careTrigger ? ' is-react' : ''}${petting ? ' is-happy' : ''}`}
      data-active={active}
      data-expression-set={expressionSet ?? undefined}
    >
      <img className="pet-sprite" src={spriteUrl} alt="" draggable={false} />
      {layers.map((layer) => (
        <img
          key={layer.kind}
          className={`pet-sprite pet-expr${layer.kind === active ? ' is-on' : ''}`}
          src={layer.src}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={(event) => {
            event.currentTarget.style.display = 'none'
          }}
        />
      ))}
    </span>
  )
}

/* ------------------------------ 进化仪式 ------------------------------ */

function EvolutionModal({ pet, onClose }: { pet: Pet; onClose: () => void }) {
  const species = getSpecies(pet.speciesId)
  const stage = species ? stageIndexOf(species, pet.exp) : pet.stageIndex
  const stageName = species?.stages[stage]?.name ?? '新阶段'
  return (
    <div className="pet-modal-mask" role="dialog" aria-modal="true" aria-label={`${pet.name}进化仪式`}>
      <div className="pet-modal pet-evolve">
        <div className="pet-confetti" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, index) => (
            <span key={index} style={{ ['--i' as string]: index }} />
          ))}
        </div>
        <p className="pet-modal-kicker">成长里程碑</p>
        <h2>
          {pet.name} · {stageName}
        </h2>
        <div className="pet-modal-art">
          <StageArt
            speciesId={pet.speciesId}
            stageIndex={stage}
            alt={pet.name}
            className="pet-modal-img"
            fallback={stageEmoji(pet.speciesId, stage)}
          />
        </div>
        <p className="pet-modal-text">
          {species ? evolutionCopy(species.name, stageName, species.kind) : '陪伴又走过一段旅程。'}
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>
          太棒了
        </button>
      </div>
    </div>
  )
}

/* -------------------------------- 图鉴 -------------------------------- */

function DexPanel({
  dex,
  onPreview
}: {
  dex: PetDexEntry[]
  onPreview: (value: { speciesId: string; stageIndex: number }) => void
}) {
  const maxMap = new Map(dex.map((entry) => [entry.speciesId, entry.maxStage]))
  const totalStages = COMPANION_SPECIES.reduce((sum, item) => sum + item.stages.length, 0)
  const unlocked = COMPANION_SPECIES.reduce((sum, item) => {
    const max = maxMap.get(item.id)
    return sum + (max === undefined ? 0 : Math.min(max + 1, item.stages.length))
  }, 0)

  return (
    <section className="card pet-dex">
      <header className="pet-panel-head">
        <h2>成长图鉴</h2>
        <span>
          {unlocked}/{totalStages} 形态
        </span>
      </header>
      <div className="pet-dex-grid">
        {COMPANION_SPECIES.map((item) => {
          const max = maxMap.get(item.id)
          const owned = max !== undefined
          const latest = Math.min(Math.max(0, max ?? 0), item.stages.length - 1)
          return (
            <article key={item.id} className={`pet-dex-card${owned ? '' : ' is-locked'}`}>
              <div className="pet-dex-title">
                {owned ? (
                  <button
                    type="button"
                    onClick={() => onPreview({ speciesId: item.id, stageIndex: latest })}
                    aria-label={`预览${item.name}当前形态`}
                  >
                    <StageArt
                      speciesId={item.id}
                      stageIndex={latest}
                      alt=""
                      className="pet-dex-avatar"
                      fallback={stageEmoji(item.id, latest)}
                    />
                  </button>
                ) : (
                  <span className="pet-dex-avatar is-emoji">{item.stages[0]?.emoji ?? '🐾'}</span>
                )}
                <strong>{item.name}</strong>
                <small>{item.kind === 'plant' ? '植物' : '伙伴'}</small>
              </div>
              <div className="pet-dex-stages">
                {item.stages.map((stage, index) => {
                  const on = owned && index <= (max ?? -1)
                  return (
                    <button
                      key={stage.name}
                      type="button"
                      className={on ? 'is-on' : ''}
                      disabled={!on}
                      onClick={() => onPreview({ speciesId: item.id, stageIndex: index })}
                      aria-label={on ? `预览${item.name}${stage.name}` : `${stage.name}未解锁`}
                    >
                      {on ? (
                        <StageArt
                          speciesId={item.id}
                          stageIndex={index}
                          alt=""
                          className="pet-dex-stage-img"
                          fallback={stage.emoji ?? '🐾'}
                        />
                      ) : (
                        <span aria-hidden="true">🔒</span>
                      )}
                      <em>{on ? stage.name : '？？？'}</em>
                    </button>
                  )
                })}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

function PreviewModal({
  speciesId,
  stageIndex,
  maxStage,
  onNavigate,
  onClose
}: {
  speciesId: string
  stageIndex: number
  maxStage: number
  onNavigate: (stageIndex: number) => void
  onClose: () => void
}) {
  const species = getSpecies(speciesId)
  if (!species) return null
  const last = Math.min(maxStage, species.stages.length - 1)
  const stage = species.stages[Math.min(stageIndex, last)] ?? species.stages[0]
  return (
    <div className="pet-modal-mask" role="presentation" onClick={onClose}>
      <div
        className="pet-modal pet-preview"
        role="dialog"
        aria-modal="true"
        aria-label={`${species.name}${stage.name}形态预览`}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="pet-modal-close" onClick={onClose} aria-label="关闭预览">
          ×
        </button>
        <p className="pet-modal-kicker">成长图鉴 · 第 {stageIndex + 1} 形态</p>
        <h2>
          {species.name} · {stage.name}
        </h2>
        <div className="pet-modal-art">
          <StageArt
            speciesId={species.id}
            stageIndex={stageIndex}
            alt={stage.name}
            className="pet-modal-img"
            fallback={stage.emoji ?? '🐾'}
          />
        </div>
        <p className="pet-modal-text">
          累计 {stage.expRequired} 点经验解锁 · 已收集 {last + 1}/{species.stages.length} 个形态
        </p>
        <div className="pet-preview-nav">
          <button
            type="button"
            disabled={stageIndex <= 0}
            onClick={() => onNavigate(stageIndex - 1)}
          >
            ‹ 上一形态
          </button>
          <button
            type="button"
            disabled={stageIndex >= last}
            onClick={() => onNavigate(stageIndex + 1)}
          >
            下一形态 ›
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------- 纪念册 ------------------------------- */

function MemoryPanel({ memories }: { memories: PetMemory[] }) {
  const items = [...memories].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30)
  if (items.length === 0) {
    return <EmptyState emoji="📖" title="纪念册还是空白的" hint="进化与探险明信片都会收藏在这里" />
  }
  return (
    <section className="card pet-memory">
      <header className="pet-panel-head">
        <h2>成长纪念册</h2>
        <span>最近 {items.length} 条</span>
      </header>
      <ol className="pet-timeline">
        {items.map((memory) => (
          <li key={memory.id} className={`is-${memory.type}`}>
            <span className="pet-timeline-dot" aria-hidden="true">
              {memory.type === 'postcard' ? '💌' : memory.type === 'chapter' ? '🌱' : '🌟'}
            </span>
            <div className="pet-memory-card">
              <div className="pet-memory-meta">
                <strong>{memory.title}</strong>
                <time>{formatDay(memory.at)}</time>
              </div>
              {memory.type === 'postcard' && (
                <div className="pet-postcard-stamp" aria-hidden="true">
                  {stageEmoji(memory.speciesId, memory.stageIndex)} 花园邮戳
                </div>
              )}
              <p>{memory.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
