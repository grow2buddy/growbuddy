export const FRAME_BEGIN = 1
export const FRAME_CHUNK = 2
export const FRAME_END = 3
export const FRAME_ERROR = 4
export const FRAME_ACK = 5

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024
export const CHUNK_BYTES = 256 * 1024
const HEADER_BYTES = 9

export interface RelayFrame {
  transferId: number
  kind: number
  seq: number
  payload: Buffer
}

export function encodeFrame(frame: RelayFrame): Buffer {
  const header = Buffer.alloc(HEADER_BYTES)
  header.writeUInt32BE(frame.transferId >>> 0, 0)
  header.writeUInt8(frame.kind, 4)
  header.writeUInt32BE(frame.seq >>> 0, 5)
  return Buffer.concat([header, frame.payload])
}

export function decodeFrame(data: Buffer): RelayFrame | null {
  if (data.length < HEADER_BYTES) return null
  return {
    transferId: data.readUInt32BE(0),
    kind: data.readUInt8(4),
    seq: data.readUInt32BE(5),
    payload: data.subarray(HEADER_BYTES)
  }
}
