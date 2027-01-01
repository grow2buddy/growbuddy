import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  seedJson,
  settle,
  waitForHome
} from './helpers'

const DESCRIPTION = `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0">
  <device>
    <deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType>
    <friendlyName>测试电视</friendlyName>
    <modelName>MockTV</modelName>
    <UDN>uuid:mock-tv</UDN>
    <serviceList>
      <service>
        <serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>
        <controlURL>/control</controlURL>
      </service>
    </serviceList>
  </device>
</root>`

function nowTime(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

describe('电视投屏设置', () => {
  it('家长中心设置页展示电视投屏配置，未选电视时不能启用', async () => {
    const dir = await makeUserDataDir()
    const launched = await launchOrSkip(dir, '电视投屏设置')
    try {
      const { app, page } = launched
      await waitForHome(page)

      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await enterPin(page, '1234')
      await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })

      await page.locator('.sidebar-tab', { hasText: '设置' }).click()
      await page.locator('.settings-nav-item', { hasText: '电视投屏' }).click()
      const card = page.getByTestId('tvcast-card')
      await card.waitFor({ state: 'visible', timeout: 10_000 })

      const text = (await card.textContent()) ?? ''
      expect(text).toContain('电视投屏')
      expect(text).toContain('投屏电视')
      expect(text).toContain('测试投屏')

      // 还没有扫描/选择电视时，开关保持禁用，避免到点投屏配置不完整
      expect(await card.locator('.switch').isDisabled()).toBe(true)

      // 进入设置页会自动扫描，扫描结束后「扫描」按钮恢复可点击
      const scan = card.getByRole('button', { name: /扫描/ })
      await scan.waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForFunction(
        () => {
          const buttons = Array.from(
            document.querySelectorAll('[data-testid="tvcast-card"] button')
          )
          return buttons.some(
            (button) => button.textContent?.includes('扫描') && !(button as HTMLButtonElement).disabled
          )
        },
        { timeout: 15_000 }
      )

      await settle(page, 300)
      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })

  it('到点自动投屏：主进程把 4K 看板视频推给 DLNA 电视并自动停止', async () => {
    const received: { video: Buffer | null } = { video: null }
    const actions: string[] = []
    const server = createServer((request, response) => {
      if (request.url === '/description.xml') {
        response.writeHead(200, { 'Content-Type': 'text/xml; charset="utf-8"' })
        response.end(DESCRIPTION)
        return
      }
      if (request.url === '/control' && request.method === 'POST') {
        let body = ''
        request.on('data', (chunk) => {
          body += chunk
        })
        request.on('end', () => {
          actions.push(body)
          const current = /<CurrentURI>([\s\S]*?)<\/CurrentURI>/.exec(body)?.[1]
          if (current && current.includes('.mp4') && !received.video) {
            const url = current.replace(/&amp;/g, '&')
            void fetch(url)
              .then((res) => res.arrayBuffer())
              .then((buffer) => {
                received.video = Buffer.from(buffer)
              })
              .catch(() => undefined)
          }
          response.writeHead(200, { 'Content-Type': 'text/xml; charset="utf-8"' })
          response.end(
            '<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body/></s:Envelope>'
          )
        })
        return
      }
      response.writeHead(404)
      response.end()
    })

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as AddressInfo).port
    const base = `http://127.0.0.1:${port}`

    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.settings.tvCast = {
      enabled: true,
      times: [nowTime()],
      durationMinutes: 0,
      refreshSeconds: 30,
      rendererId: 'uuid:mock-tv',
      rendererName: '测试电视',
      rendererHost: '127.0.0.1',
      rendererLocation: `${base}/description.xml`,
      rendererControlUrl: `${base}/control`,
      powerOn: 'none',
      powerOnSceneId: '',
      powerOnSceneName: '',
      powerOff: 'none',
      powerOffSceneId: '',
      powerOffSceneName: ''
    }
    await seedJson(dir, data)

    const launched = await launchOrSkip(dir, '到点投屏')
    try {
      const { app, page } = launched
      await waitForHome(page)

      // 4K 看板视频要走真实编码，机器忙时单次生成就要一两分钟；再留出失败退避重试的余量
      const deadline = Date.now() + 240_000
      while (!received.video && Date.now() < deadline) {
        await page.waitForTimeout(500)
      }
      if (!received.video) throw new Error('等待电视收到看板视频超时')
      const video = received.video
      // MP4 的 ftyp 标识位于第 4-8 字节
      expect(video.subarray(4, 8).toString('ascii')).toBe('ftyp')
      expect(video.length).toBeGreaterThan(10_000)
      expect(actions.some((body) => body.includes('SetAVTransportURI'))).toBe(true)
      expect(actions.some((body) => body.includes('video/mp4'))).toBe(true)

      const state = await page.evaluate(() =>
        (window as unknown as { babyAPI: { tvCastGetState: () => Promise<{ phase: string; mode: string | null; deviceName: string; frameCount: number }> } }).babyAPI.tvCastGetState()
      )
      expect(state.phase).toBe('casting')
      expect(state.mode).toBe('video')
      expect(state.deviceName).toBe('测试电视')
      expect(state.frameCount).toBeGreaterThanOrEqual(1)

      await page.evaluate(() =>
        (window as unknown as { babyAPI: { tvCastStop: () => Promise<void> } }).babyAPI.tvCastStop()
      )
      await page.waitForTimeout(1000)
      const stopped = await page.evaluate(() =>
        (window as unknown as { babyAPI: { tvCastGetState: () => Promise<{ phase: string; mode: string | null }> } }).babyAPI.tvCastGetState()
      )
      expect(stopped.phase).toBe('idle')
      expect(stopped.mode).toBeNull()

      await closeApp(app)
    } finally {
      await cleanup(dir)
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  }, 300_000)
})
