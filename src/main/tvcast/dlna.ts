/** 局域网 DLNA（UPnP AVTransport）发现与图片推送，不依赖第三方库 */
import { createSocket } from 'node:dgram'
import { networkInterfaces } from 'node:os'
import type { TvCastDevice } from '../../shared/types'

const SSDP_ADDRESS = '239.255.255.250'
const SSDP_PORT = 1900
const AVT_SERVICE = 'urn:schemas-upnp-org:service:AVTransport:1'

function decodeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
    .trim()
}

function xmlTag(xml: string, tag: string): string {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml)
  return match ? decodeXml(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : ''
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** 解析 UPnP 设备描述，提取 AVTransport 控制地址；没有该服务时返回 null */
export function parseDeviceDescription(xml: string, location: string): TvCastDevice | null {
  let host = ''
  try {
    host = new URL(location).hostname
  } catch {
    return null
  }
  const name = xmlTag(xml, 'friendlyName') || host
  const model = xmlTag(xml, 'modelName') || xmlTag(xml, 'modelDescription')
  const udn = xmlTag(xml, 'UDN')

  const blocks = xml.match(/<service\b[^>]*>[\s\S]*?<\/service>/gi) ?? []
  for (const block of blocks) {
    const serviceType = xmlTag(block, 'serviceType')
    if (!/AVTransport/i.test(serviceType)) continue
    const control = xmlTag(block, 'controlURL')
    if (!control) continue
    let controlUrl = ''
    try {
      controlUrl = new URL(control, location).toString()
    } catch {
      continue
    }
    return {
      id: udn || location,
      name,
      model,
      host,
      location,
      controlUrl
    }
  }
  return null
}

async function fetchDescription(location: string): Promise<TvCastDevice | null> {
  try {
    const response = await fetch(location, {
      headers: { 'User-Agent': 'GrowBuddy/1.0 UPnP/1.1' },
      signal: AbortSignal.timeout(3500)
    })
    if (!response.ok) return null
    const xml = await response.text()
    return parseDeviceDescription(xml, location)
  } catch {
    return null
  }
}

function ssdpMessage(searchTarget: string): Buffer {
  return Buffer.from(
    [
      'M-SEARCH * HTTP/1.1',
      `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
      'MAN: "ssdp:discover"',
      'MX: 2',
      `ST: ${searchTarget}`,
      'USER-AGENT: GrowBuddy/1.0 UPnP/1.1',
      '',
      ''
    ].join('\r\n')
  )
}

function localIPv4Addresses(): string[] {
  const addresses: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family === 'IPv4' && !info.internal) addresses.push(info.address)
    }
  }
  return addresses
}

/** 从指定网卡发一次 SSDP 搜索；多网卡时逐块发送，避免走错虚拟网卡 */
function searchFromInterface(
  bindAddress: string,
  timeoutMs: number,
  locations: Set<string>
): Promise<void> {
  return new Promise((resolve) => {
    const socket = createSocket({ type: 'udp4', reuseAddr: true })
    let closed = false
    const finish = (): void => {
      if (closed) return
      closed = true
      try {
        socket.close()
      } catch {
        // 已关闭时忽略
      }
      resolve()
    }

    socket.on('error', finish)
    socket.on('message', (message) => {
      const text = message.toString('utf8')
      if (!/^HTTP\/1\.1 200/i.test(text.split(/\r?\n/, 1)[0] ?? '')) return
      const location = /^LOCATION:\s*(.+)$/im.exec(text)?.[1]?.trim()
      if (!location) return
      if (!/^https?:\/\//i.test(location)) return
      locations.add(location)
    })

    socket.bind({ address: bindAddress, port: 0 }, () => {
      try {
        socket.setMulticastTTL(2)
        socket.setMulticastInterface(bindAddress)
      } catch {
        // 某些网卡不支持组播设置
      }
      for (const target of ['urn:schemas-upnp-org:device:MediaRenderer:1', 'ssdp:all']) {
        try {
          socket.send(ssdpMessage(target), SSDP_PORT, SSDP_ADDRESS)
        } catch {
          // 单个搜索目标失败不影响另一个
        }
      }
      setTimeout(finish, timeoutMs)
    })
  })
}

/** 扫描局域网内的 DLNA 投屏设备（电视、盒子等） */
export async function discoverTvCastDevices(timeoutMs = 2800): Promise<TvCastDevice[]> {
  const locations = new Set<string>()
  const addresses = localIPv4Addresses()
  if (addresses.length === 0) addresses.push('0.0.0.0')
  await Promise.all(
    addresses.map((address) => searchFromInterface(address, timeoutMs, locations))
  )

  const found = await Promise.all(Array.from(locations).map((location) => fetchDescription(location)))
  const map = new Map<string, TvCastDevice>()
  for (const device of found) {
    if (!device) continue
    const key = device.id || device.location
    if (map.has(key)) continue
    map.set(key, device)
  }
  return Array.from(map.values())
}

/** 尝试直接连接上次保存的设备描述地址，避免每次投屏都等待完整扫描 */
export async function probeCachedDevice(location: string): Promise<TvCastDevice | null> {
  if (!/^https?:\/\//i.test(location)) return null
  return fetchDescription(location)
}

async function soapAction(device: TvCastDevice, action: string, inner: string): Promise<void> {
  const body = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:${action} xmlns:u="${AVT_SERVICE}">
      ${inner}
    </u:${action}>
  </s:Body>
</s:Envelope>`

  let response: Response
  try {
    response = await fetch(device.controlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset="utf-8"',
        SOAPACTION: `"${AVT_SERVICE}#${action}"`,
        'User-Agent': 'GrowBuddy/1.0 UPnP/1.1'
      },
      body,
      signal: AbortSignal.timeout(6000)
    })
  } catch (error) {
    const message = error instanceof Error && error.message ? error.message : '连接电视失败'
    throw new Error(`电视没有响应（${message}）`)
  }

  const text = await response.text().catch(() => '')
  if (!response.ok || /<s:Fault/i.test(text) || /<UPnPError/i.test(text)) {
    const description =
      /<errorDescription>([\s\S]*?)<\/errorDescription>/i.exec(text)?.[1]?.trim() ||
      /<errorCode>([\s\S]*?)<\/errorCode>/i.exec(text)?.[1]?.trim() ||
      `HTTP ${response.status}`
    throw new Error(`电视拒绝了投屏请求（${decodeXml(description)}）`)
  }
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function buildVideoMetadata(
  videoUrl: string,
  title: string,
  seconds: number,
  width = 3840,
  height = 2160
): string {
  return `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">
<item id="growbuddy-tv" parentID="0" restricted="1">
<dc:title>${escapeXml(title)}</dc:title>
<upnp:class>object.item.videoItem</upnp:class>
<res protocolInfo="http-get:*:video/mp4:*" resolution="${width}x${height}" duration="${formatDuration(seconds)}">${escapeXml(videoUrl)}</res>
</item>
</DIDL-Lite>`
}

export function buildImageMetadata(imageUrl: string, title: string): string {
  return `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">
<item id="growbuddy-tv" parentID="0" restricted="1">
<dc:title>${escapeXml(title)}</dc:title>
<upnp:class>object.item.imageItem.photo</upnp:class>
<res protocolInfo="http-get:*:image/png:*">${escapeXml(imageUrl)}</res>
</item>
</DIDL-Lite>`
}

/** 让电视显示一张图片；多数电视会自动开始渲染，随后再发 Play 兜底 */
export async function castImage(
  device: TvCastDevice,
  imageUrl: string,
  title: string
): Promise<void> {
  const metadata = escapeXml(buildImageMetadata(imageUrl, title))
  await soapAction(
    device,
    'SetAVTransportURI',
    `<InstanceID>0</InstanceID><CurrentURI>${escapeXml(imageUrl)}</CurrentURI><CurrentURIMetaData>${metadata}</CurrentURIMetaData>`
  )
  try {
    await soapAction(device, 'Play', '<InstanceID>0</InstanceID><Speed>1</Speed>')
  } catch {
    // 部分电视收到图片后会自动播放，Play 失败不影响展示
  }
}

/** 通过电视的视频通道播放看板视频，4K 清晰度明显优于图片通道 */
export async function castVideo(
  device: TvCastDevice,
  videoUrl: string,
  title: string,
  seconds: number
): Promise<{ repeat: boolean }> {
  const metadata = escapeXml(buildVideoMetadata(videoUrl, title, seconds))
  await soapAction(
    device,
    'SetAVTransportURI',
    `<InstanceID>0</InstanceID><CurrentURI>${escapeXml(videoUrl)}</CurrentURI><CurrentURIMetaData>${metadata}</CurrentURIMetaData>`
  )
  try {
    await soapAction(device, 'Play', '<InstanceID>0</InstanceID><Speed>1</Speed>')
  } catch {
    // 部分电视收到视频地址后会自动播放，Play 失败不影响展示
  }
  // 看板是静态画面，循环播放可以避免视频播完后电视停在黑屏
  let repeat = false
  try {
    await soapAction(
      device,
      'SetPlayMode',
      '<InstanceID>0</InstanceID><NewPlayMode>REPEAT_ONE</NewPlayMode>'
    )
    repeat = true
  } catch {
    // 部分电视不支持循环模式，由上层按视频时长补推
  }
  return { repeat }
}

export async function stopCast(device: TvCastDevice): Promise<void> {
  await soapAction(device, 'Stop', '<InstanceID>0</InstanceID>')
}
