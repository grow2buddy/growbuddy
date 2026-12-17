import { describe, expect, it } from 'vitest'
import { generateQuickFamilyAccount, QUICK_EMAIL_DOMAIN } from './quickAccount'

describe('generateQuickFamilyAccount', () => {
  it('生成 family-xxxx 形式的内部邮箱', () => {
    const { email } = generateQuickFamilyAccount(() => 0.42)
    expect(email).toMatch(/^family-[a-z2-9]{8}@growbuddy\.local$/)
    expect(email.endsWith(`@${QUICK_EMAIL_DOMAIN}`)).toBe(true)
  })

  it('密码 14 位，且必含大小写和数字，避开易混字符', () => {
    const { password } = generateQuickFamilyAccount()
    expect(password).toHaveLength(14)
    expect(password).toMatch(/[a-z]/)
    expect(password).toMatch(/[A-Z]/)
    expect(password).toMatch(/\d/)
    expect(password).toMatch(/^[a-zA-Z2-9]+$/)
    expect(password).not.toMatch(/[01iloILO]/)
  })

  it('随机源相同则结果稳定，随机源不同则账号不同', () => {
    const fixed = () => 0.5
    expect(generateQuickFamilyAccount(fixed)).toEqual(generateQuickFamilyAccount(fixed))
    const first = generateQuickFamilyAccount()
    const second = generateQuickFamilyAccount()
    expect(first.email).not.toBe(second.email)
  })
})
