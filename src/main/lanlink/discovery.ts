import log from '../logger'
import { LAN_DISCOVERY_PORT, registerProbeResponder } from '../discovery'

const logger = log.scope('lanlink')

export const LAN_DISCOVERY_PROBE = 'GROWBUDDY_PROBE'

export interface DiscoveryInfo {
  name: string
  version: string
  port: number
}

/**
 * 手机端的老问法：App 发一句 GROWBUDDY_PROBE，电脑回 {app,name,port,version}。
 *
 * 端口 18771 由 src/main/discovery/beacon.ts 统一持有（电视端 v2 广播也走这里），
 * 这里只注册处理函数、不再自己开 socket：两个 socket 抢同一个端口时，
 * 谁先收到包取决于系统，等于随机丢掉一半发现请求。
 */
export function startDiscovery(getInfo: () => DiscoveryInfo): () => void {
  try {
    return registerProbeResponder((message, _remote, send) => {
      if (message.trim() !== LAN_DISCOVERY_PROBE) return false
      try {
        const info = getInfo()
        send(
          Buffer.from(
            JSON.stringify({
              app: 'growbuddy',
              name: info.name,
              port: info.port,
              version: info.version
            }),
            'utf8'
          )
        )
      } catch (error) {
        logger.warn('回复发现请求失败', error)
      }
      return true
    })
  } catch (error) {
    logger.warn('发现服务注册失败', error)
    return () => undefined
  }
}

export { LAN_DISCOVERY_PORT }