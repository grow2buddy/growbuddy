import { describe, expect, it } from 'vitest'
import {
  formatRecordingDuration,
  isSafeRecordingName,
  normalizeRecording,
  recordingKindLabel
} from './recordings'

const valid = {
  id: 'rec_12345678',
  childId: 'child_1',
  kind: 'work',
  activityId: 'act_art',
  title: '纸飞机',
  path: 'rec_12345678.mp4',
  thumb: 'rec_12345678.jpg',
  durationSec: 75,
  size: 1024,
  mime: 'video/mp4',
  date: '2026-11-22',
  at: '2026-11-22T10:00:00.000Z',
  by: 'child'
}

describe('formatRecordingDuration', () => {
  it('按分秒与时分秒格式化', () => {
    expect(formatRecordingDuration(0)).toBe('00:00')
    expect(formatRecordingDuration(59)).toBe('00:59')
    expect(formatRecordingDuration(60)).toBe('01:00')
    expect(formatRecordingDuration(3600)).toBe('1:00:00')
    expect(formatRecordingDuration(3725)).toBe('1:02:05')
    expect(formatRecordingDuration(Number.NaN)).toBe('00:00')
    expect(formatRecordingDuration(-8)).toBe('00:00')
  })
})

describe('recordingKindLabel', () => {
  it('覆盖四种来源', () => {
    expect(recordingKindLabel('work')).toBe('作品录制')
    expect(recordingKindLabel('checkin')).toBe('打卡录制')
    expect(recordingKindLabel('epic')).toBe('闯关录制')
    expect(recordingKindLabel('free')).toBe('自由录制')
  })
})

describe('isSafeRecordingName', () => {
  it('拒绝路径穿越', () => {
    expect(isSafeRecordingName('rec_1.mp4')).toBe(true)
    expect(isSafeRecordingName('../secret.mp4')).toBe(false)
    expect(isSafeRecordingName('a/b.mp4')).toBe(false)
    expect(isSafeRecordingName('a\\b.mp4')).toBe(false)
    expect(isSafeRecordingName('')).toBe(false)
  })
})

describe('normalizeRecording', () => {
  it('保留合法记录', () => {
    expect(normalizeRecording(valid)).toEqual({
      ...valid,
      shared: false,
      sharedAt: undefined
    })
  })

  it('拒绝缺字段或非法路径', () => {
    expect(normalizeRecording(null)).toBeNull()
    expect(normalizeRecording({ ...valid, id: '' })).toBeNull()
    expect(normalizeRecording({ ...valid, childId: '' })).toBeNull()
    expect(normalizeRecording({ ...valid, path: '../x.mp4' })).toBeNull()
    expect(normalizeRecording({ ...valid, title: '   ' })).toBeNull()
  })

  it('清洗未知来源、超长标题与非法时长', () => {
    const normalized = normalizeRecording({
      ...valid,
      kind: 'unknown',
      title: '很'.repeat(50),
      durationSec: 999999,
      mime: 'text/plain'
    })
    expect(normalized?.kind).toBe('free')
    expect(normalized?.title).toHaveLength(30)
    expect(normalized?.durationSec).toBe(3600)
    expect(normalized?.mime).toBe('video/webm')
  })

  it('相容旧数据的布尔字段', () => {
    const normalized = normalizeRecording({ ...valid, shared: true, sharedAt: '2026-11-23T00:00:00.000Z' })
    expect(normalized?.shared).toBe(true)
    expect(normalized?.sharedAt).toBe('2026-11-23T00:00:00.000Z')
  })
})
