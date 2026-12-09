import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_VERSION } from './version'

describe('版本号一致性', () => {
  it('shared/version.ts 与 package.json 必须一致', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as {
      version?: string
    }
    expect(APP_VERSION).toBe(pkg.version)
  })
})