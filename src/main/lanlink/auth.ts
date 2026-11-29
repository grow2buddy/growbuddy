import { app } from 'electron'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class LanAuthStore {
  private hashes = new Set<string>()

  private filePath(): string {
    return join(app.getPath('userData'), 'lan-devices.json')
  }

  async load(): Promise<void> {
    try {
      const raw = await fs.readFile(this.filePath(), 'utf8')
      const parsed = JSON.parse(raw) as string[]
      if (Array.isArray(parsed)) {
        this.hashes = new Set(parsed.filter((item) => typeof item === 'string' && item.length === 64))
      }
    } catch {
      // first run
    }
  }

  async setHashes(values: string[]): Promise<void> {
    this.hashes = new Set(values.filter((item) => typeof item === 'string' && item.length === 64))
    try {
      await fs.mkdir(app.getPath('userData'), { recursive: true })
      await fs.writeFile(this.filePath(), JSON.stringify([...this.hashes]), 'utf8')
    } catch {
      // ignore persistence failure; in-memory still works
    }
  }

  hasHash(hash: string): boolean {
    return this.hashes.has(hash)
  }

  size(): number {
    return this.hashes.size
  }
}
