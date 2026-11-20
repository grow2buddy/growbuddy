import { describe, expect, it } from 'vitest'
import { buildImageMetadata, buildVideoMetadata, parseDeviceDescription } from './dlna'

const DESCRIPTION = `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0">
  <device>
    <deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType>
    <friendlyName>客厅的小米电视</friendlyName>
    <modelName>MiTV</modelName>
    <UDN>uuid:1234-abcd</UDN>
    <serviceList>
      <service>
        <serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>
        <controlURL>/upnp/control/AVTransport1</controlURL>
      </service>
    </serviceList>
  </device>
</root>`

describe('parseDeviceDescription', () => {
  it('提取电视名称与 AVTransport 控制地址', () => {
    const device = parseDeviceDescription(DESCRIPTION, 'http://192.168.31.20:9197/dmr')
    expect(device).not.toBeNull()
    expect(device?.id).toBe('uuid:1234-abcd')
    expect(device?.name).toBe('客厅的小米电视')
    expect(device?.host).toBe('192.168.31.20')
    expect(device?.controlUrl).toBe('http://192.168.31.20:9197/upnp/control/AVTransport1')
  })

  it('没有 AVTransport 服务时不作为投屏设备', () => {
    const withoutAvt = DESCRIPTION.replace(/AVTransport/g, 'RenderingControl')
    expect(parseDeviceDescription(withoutAvt, 'http://192.168.31.20:9197/dmr')).toBeNull()
  })

  it('地址非法时返回 null', () => {
    expect(parseDeviceDescription(DESCRIPTION, 'not-a-url')).toBeNull()
  })
})

describe('buildImageMetadata', () => {
  it('生成 DLNA 图片元数据并转义特殊字符', () => {
    const didl = buildImageMetadata('http://192.168.31.5:18760/a.png?a=1&b=2', '今日 <打卡>')
    expect(didl).toContain('object.item.imageItem.photo')
    expect(didl).toContain('a=1&amp;b=2')
    expect(didl).toContain('&lt;打卡&gt;')
  })
})

describe('buildVideoMetadata', () => {
  it('生成 4K 视频元数据，带时长与分辨率', () => {
    const didl = buildVideoMetadata('http://192.168.31.5:18760/tv/abc/seg.mp4', '今日 <打卡>', 50)
    expect(didl).toContain('object.item.videoItem')
    expect(didl).toContain('video/mp4')
    expect(didl).toContain('resolution="3840x2160"')
    expect(didl).toContain('duration="0:00:50"')
    expect(didl).toContain('&lt;打卡&gt;')
  })
})
