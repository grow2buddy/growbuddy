import { describe, expect, it } from 'vitest'
import { createZip, crc32 } from './zip'

function readFirstEntry(zip: Buffer): { name: string; data: string } {
  expect(zip.readUInt32LE(0)).toBe(0x04034b50)
  const nameLength = zip.readUInt16LE(26)
  const extraLength = zip.readUInt16LE(28)
  const size = zip.readUInt32LE(18)
  const nameStart = 30
  const dataStart = nameStart + nameLength + extraLength
  return {
    name: zip.subarray(nameStart, nameStart + nameLength).toString('ascii'),
    data: zip.subarray(dataStart, dataStart + size).toString('utf8')
  }
}

describe('诊断包 ZIP 写入', () => {
  it('CRC32 与标准向量一致', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926)
  })

  it('生成可识别的 ZIP 结构并保留文件内容', () => {
    const zip = createZip(
      [
        { name: 'manifest.json', data: '{"format":"test"}' },
        { name: 'README.txt', data: 'hello' }
      ],
      new Date(2026, 11, 17, 12, 0, 0)
    )

    const first = readFirstEntry(zip)
    expect(first.name).toBe('manifest.json')
    expect(first.data).toBe('{"format":"test"}')
    expect(zip.includes(Buffer.from('PK\u0001\u0002', 'binary'))).toBe(true)
    expect(zip.includes(Buffer.from('PK\u0005\u0006', 'binary'))).toBe(true)
    // 末尾 EOCD 声明 2 个条目
    expect(zip.readUInt16LE(zip.length - 22 + 10)).toBe(2)
  })
})
