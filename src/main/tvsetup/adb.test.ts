import { describe, expect, it } from 'vitest'
import {
  adbErrorHint,
  parseAdbVersion,
  parseConnectResult,
  parseDevices,
  parseInstallOutput,
  parsePackageVersion
} from './adbParse'

describe('parseDevices', () => {
  it('解析无线连接与未授权设备', () => {
    const output = [
      'List of devices attached',
      '192.168.31.20:5555\tdevice product:cosmos model:MiTV_4A ums:1',
      '192.168.31.21:5555\tunauthorized',
      '',
      ''
    ].join('\r\n')
    const devices = parseDevices(output)
    expect(devices).toHaveLength(2)
    expect(devices[0]).toEqual({
      serial: '192.168.31.20:5555',
      state: 'device',
      model: 'MiTV 4A'
    })
    expect(devices[1].state).toBe('unauthorized')
  })

  it('忽略守护进程输出与空行', () => {
    expect(parseDevices('* daemon started successfully *\n\n')).toEqual([])
  })
})

describe('parseConnectResult', () => {
  it('识别成功连接', () => {
    expect(parseConnectResult('connected to 192.168.31.20:5555')).toEqual({ ok: true })
  })

  it('识别未授权', () => {
    const result = parseConnectResult(
      'failed to authenticate to 192.168.31.20:5555: device unauthorized'
    )
    expect(result.ok).toBe(false)
    expect(result.unauthorized).toBe(true)
  })

  it('识别端口未开放', () => {
    const result = parseConnectResult('cannot connect to 192.168.31.20:5555: Connection refused')
    expect(result.ok).toBe(false)
    expect(result.error).toBeTruthy()
  })
})

describe('parseInstallOutput', () => {
  it('识别安装成功', () => {
    expect(parseInstallOutput('Success\n')).toEqual({ ok: true, hint: '安装成功' })
  })

  it('识别未知来源限制并给出可执行提示', () => {
    const result = parseInstallOutput(
      'Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]'
    )
    expect(result.ok).toBe(false)
    expect(result.code).toBe('INSTALL_FAILED_USER_RESTRICTED')
    expect(result.hint).toContain('未知来源')
  })
})

describe('parsePackageVersion', () => {
  it('读取已安装版本号', () => {
    const dumpsys = 'Packages:\n  Package [com.growbuddy.tv] (abc):\n    versionName=1.0.3\n'
    expect(parsePackageVersion(dumpsys)).toBe('1.0.3')
  })

  it('未安装时返回空字符串', () => {
    expect(parsePackageVersion('Unable to find package: com.growbuddy.tv')).toBe('')
  })
})

describe('parseAdbVersion', () => {
  it('读取 adb 版本', () => {
    expect(parseAdbVersion('Android Debug Bridge version 1.0.41\nVersion 37.0.1-14910834'))
      .toBe('1.0.41')
  })
})

describe('adbErrorHint', () => {
  it('连接失败（端口关闭）提示无线调试没开', () => {
    expect(adbErrorHint('failed to connect to 10.0.0.2:5555')).toContain('ADB 调试')
  })

  it('连接拒绝（10061）提示无线调试没开', () => {
    expect(
      adbErrorHint('cannot connect to 192.168.1.10:5555: 由于目标计算机积极拒绝，无法连接。(10061)')
    ).toContain('无线调试没开')
  })

  it('未授权提示拿遥控器点允许', () => {
    expect(adbErrorHint('error: device unauthorized')).toContain('一律允许')
  })

  it('离线提示重新打开调试', () => {
    expect(adbErrorHint('error: device offline')).toContain('关闭再打开')
  })

  it('未知错误给出兜底指引', () => {
    expect(adbErrorHint('something unexpected')).toContain('请重试')
  })
})
