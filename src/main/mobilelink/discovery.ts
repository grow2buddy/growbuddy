import dgram from 'node:dgram'
import log from '../logger'

const logger = log.scope('mobilelink')
export const MOBILE_DISCOVERY_PORT = 18771
export const MOBILE_DISCOVERY_PROBE = 'GROWBUDDY_PROBE'

export interface DiscoveryInfo {
  name: string
  version: string
  port: number
}

/**
 * 监听手机的 UDP 广播，回答主机信息，供手机自动发现同网段电脑。
 * 失败时只记录日志，不影响应用其它能力。
 */
export function startDiscovery(getInfo: () => DiscoveryInfo): () => void {
  let socket: dgram.Socket | null = null
  try {
    socket = dgram.createSocket('udp4')
  } catch (error) {
    logger.warn('创建发现套接字失败', error)
    return () => undefined
  }

  const current = socket
  current.on('error', (error) => {
    logger.warn('手机发现服务异常', error)
    try {
      current.close()
    } catch {
      // 已关闭
    }
  })

  current.on('message', (message, remote) => {
    if (message.toString('utf8').trim() !== MOBILE_DISCOVERY_PROBE) return
    try {
      const info = getInfo()
      const payload = Buffer.from(
        JSON.stringify({
          app: 'growbuddy',
          name: info.name,
          port: info.port,
          version: info.version
        }),
        'utf8'
      )
      current.send(payload, remote.port, remote.address)
    } catch (error) {
      logger.warn('回复手机发现请求失败', error)
    }
  })

  try {
    current.bind(MOBILE_DISCOVERY_PORT, () => {
      try {
        current.setBroadcast(true)
      } catch {
        // 部分系统不允许设置广播，忽略
      }
    })
  } catch (error) {
    logger.warn('手机发现服务绑定端口失败', error)
    return () => undefined
  }

  return () => {
    try {
      current.close()
    } catch {
      // 已关闭
    }
  }
}
