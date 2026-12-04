/** 云端下载图片时，必须沿用服务端分配的 transferId，二进制帧才能对上号 */
export function downloadTransferId(id: string, explicit?: unknown): number | null {
  if (typeof explicit === 'number' && Number.isInteger(explicit) && explicit >= 0) return explicit
  const match = /^m_(\d+)$/.exec(id)
  if (!match) return null
  const value = Number(match[1])
  return Number.isSafeInteger(value) ? value : null
}
