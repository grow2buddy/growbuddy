import dgram from 'node:dgram'
import log from '../logger'

const logger = log.scope('lanlink')
export const LAN_DISCOVERY_PORT = 18771
export const LAN_DISCOVERY_PROBE = 'GROWBUDDY_PROBE'

export interface DiscoveryInfo {
  name: string
  version: string
  port: number
}

/**
 * 监听手机的 UDP 广播并返回主机信息。
 * 只在局域网内响应，不携带任何业务数据或密钥。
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
    logger.warn('局域网发现服务异常', error)
    try {
      current.close()
    } catch {
      // already closed
    }
  })

  current.on('message', (message, remote) => {
    if (message.toString('utf8').trim() !== LAN_DISCOVERY_PROBE) return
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
      logger.warn('回复发现请求失败', error)
    }
  })

  try {
    current.bind(LAN_DISCOVERY_PORT, () => {
      try {
        current.setBroadcast(true)
      } catch {
        // some platforms disallow broadcast
      }
    })
  } catch (error) {
    logger.warn('发现服务绑定端口失败', error)
    return () => undefined
  }

  return () => {
    try {
      current.close()
    } catch {
      // already closed
    }
  }
}
