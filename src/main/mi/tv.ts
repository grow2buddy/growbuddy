import { createHash, createHmac, randomBytes } from 'crypto'
import { ensureIotAuth, getAuth, MI_UA, refreshIotToken, type MiIotAuth } from './account'

const IOT_BASE = 'https://api.io.mi.com/app'

interface IotResponse {
  code?: number
  message?: string
  result?: unknown
}

function generateNonce(): string {
  const buf = Buffer.alloc(12)
  randomBytes(8).copy(buf, 0)
  buf.writeUInt32BE(Math.floor(Date.now() / 60000), 8)
  return buf.toString('base64')
}

function signedNonceOf(ssecurity: string, nonce: string): string {
  return createHash('sha256')
    .update(Buffer.from(ssecurity, 'base64'))
    .update(Buffer.from(nonce, 'base64'))
    .digest('base64')
}

function signatureOf(path: string, signedNonce: string, nonce: string, data: string): string {
  // 米家 App 的签名规则：path&signedNonce&nonce&data=<json>
  return createHmac('sha256', Buffer.from(signedNonce, 'base64'))
    .update(`${path}&${signedNonce}&${nonce}&data=${data}`)
    .digest('base64')
}

async function iotRequest(
  path: string,
  payload: Record<string, unknown>,
  allowRetry = true
): Promise<unknown> {
  let auth: MiIotAuth
  try {
    auth = await ensureIotAuth()
  } catch (error) {
    throw error instanceof Error ? error : new Error('米家控制凭证获取失败')
  }

  const nonce = generateNonce()
  const signedNonce = signedNonceOf(auth.ssecurity, nonce)
  const data = JSON.stringify(payload)
  const signature = signatureOf(path, signedNonce, nonce, data)
  const body = new URLSearchParams({ _nonce: nonce, data, signature }).toString()

  const response = await fetch(`${IOT_BASE}${path}`, {
    method: 'POST',
    headers: {
      'User-Agent': MI_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2',
      Cookie: [
        `cUserId=${auth.cUserId}`,
        `serviceToken=${auth.serviceToken}`,
        `yetAnotherServiceToken=${auth.serviceToken}`,
        'countryCode=CN',
        'locale=zh_CN',
        'timezone_id=Asia/Shanghai',
        'timezone=GMT+08:00',
        'is_daylight=0',
        'dst_offset=0',
        `PassportDeviceId=${getAuth()?.deviceId ?? auth.cUserId}`,
        'channel=MI_APP_STORE'
      ].join('; ')
    },
    body
  })

  if ((response.status === 401 || response.status === 403) && allowRetry) {
    await refreshIotToken()
    return iotRequest(path, payload, false)
  }

  const json = (await response.json().catch(() => null)) as IotResponse | null
  if (!json) throw new Error(`米家服务返回异常（${response.status}）`)
  if (json.code !== 0) {
    const message = json.message || `米家服务请求失败（${json.code ?? response.status}）`
    if (allowRetry && /auth|token|login|expire|invalid/i.test(message)) {
      await refreshIotToken()
      return iotRequest(path, payload, false)
    }
    throw new Error(message)
  }
  return json.result
}

interface IotHomeDevice {
  did?: string | number
  name?: string
  model?: string
  room_name?: string
  localip?: string
  isOnline?: boolean
}

/** 拉取米家云上的全部设备（含电视），音箱接口看不到这些设备 */
export async function listIotDevices(): Promise<IotHomeDevice[]> {
  const result = await iotRequest('/home/device_list', {
    getVirtualModel: true,
    getHuamiDevices: 1
  })
  const list = (result as { list?: IotHomeDevice[] } | null)?.list
  return Array.isArray(list) ? list : []
}

/**
 * 关闭小米/红米电视。
 * 小米电视规范里 siid=2（television）的 piid=1 是 input-control（输入源），
 * 关机是 action：siid=2、aiid=1（urn:...:action:turn-off:...），无入参。
 */
export async function turnOffTv(did: string): Promise<void> {
  if (!did) throw new Error('还没有选择要关闭的电视')
  // 注意：action 接口的 params 是单个对象（prop/get、prop/set 才是数组）
  const result = await iotRequest('/miotspec/action', {
    params: { did, siid: 2, aiid: 1, in: [] }
  })
  const item = (result as { code?: number; message?: string } | null) ?? null
  if (item && typeof item.code === 'number' && item.code !== 0) {
    throw new Error(item.message || `电视没有响应（${item.code}）`)
  }
}
