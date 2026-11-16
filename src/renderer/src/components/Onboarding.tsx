import { useState } from 'react'
import { useApp } from '../store'
import { AVATARS, AVATAR_COLORS } from '../lib/constants'

export default function Onboarding() {
  const { actions } = useApp()
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [color, setColor] = useState(AVATAR_COLORS[0])

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      actions.showToast('先填一下宝贝的小名吧')
      return
    }
    actions.addChild({ name: trimmed, avatar, color })
  }

  return (
    <div className="onboarding">
      <div className="onboarding-brand">
        <span className="brand-logo big">🌱</span>
        <h1>宝贝快长大</h1>
        <p>课外打卡 · 勋章奖励 · 一起慢慢长大</p>
      </div>

      <div className="onboarding-card card">
        <h2>先来认识一下宝贝吧</h2>
        <p className="onboarding-sub">创建第一个孩子档案，就可以开始打卡啦</p>

        <label className="form-field">
          <span>宝贝的小名</span>
          <input
            data-testid="onboarding-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：小星"
            maxLength={10}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit()
            }}
          />
        </label>

        <div className="form-field">
          <span>选一个头像</span>
          <div className="avatar-pick">
            {AVATARS.map((item) => (
              <button
                key={item}
                type="button"
                className={`avatar-option ${avatar === item ? 'active' : ''}`}
                onClick={() => setAvatar(item)}
                aria-pressed={avatar === item}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <span>喜欢的颜色</span>
          <div className="color-pick">
            {AVATAR_COLORS.map((item) => (
              <button
                key={item}
                type="button"
                className={`color-option tone-${item} ${color === item ? 'active' : ''}`}
                onClick={() => setColor(item)}
                aria-label={item}
                aria-pressed={color === item}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          data-testid="onboarding-submit"
          className="btn btn-primary btn-big"
          onClick={submit}
        >
          开始打卡 🚀
        </button>
        <p className="onboarding-hint">数据只保存在这台电脑上，不会上传网络</p>
      </div>
    </div>
  )
}
