import { randomBytes } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { MobileLinkDevice } from '../../shared/types'

export interface StoredDevice extends MobileLinkDevice {
  token: string
}

interface DeviceFile {
  devices: StoredDevice[]
}

const FILE_NAME = 'mobile-link.json'
let storeDir = ''
let queue: Promise<unknown> = Promise.resolve()

export function setMobileStoreDir(dir: string): void {
  storeDir = dir
}

function filePath(): string {
  return join(storeDir, FILE_NAME)
}

function serialize<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}

async function readFile(): Promise<DeviceFile> {
  if (!storeDir) return { devices: [] }
  try {
    const raw = await fs.readFile(filePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<DeviceFile>
    const devices = Array.isArray(parsed.devices) ? parsed.devices : []
    return {
      devices: devices.filter(
        (item): item is StoredDevice =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.token === 'string' &&
          typeof item.name === 'string'
      )
    }
  } catch {
    return { devices: [] }
  }
}

async function writeFile(file: DeviceFile): Promise<void> {
  if (!storeDir) return
  const temp = `${filePath()}.tmp`
  await fs.writeFile(temp, JSON.stringify(file, null, 2), 'utf8')
  await fs.rename(temp, filePath())
}

export async function listDevices(): Promise<MobileLinkDevice[]> {
  const file = await readFile()
  return file.devices.map(({ token: _token, ...rest }) => rest)
}

export async function findDeviceByToken(token: string): Promise<StoredDevice | null> {
  if (!token) return null
  const file = await readFile()
  return file.devices.find((device) => device.token === token) ?? null
}

export async function upsertDevice(input: {
  id: string
  name: string
  token?: string
}): Promise<StoredDevice> {
  return serialize(async () => {
    const file = await readFile()
    const now = new Date().toISOString()
    const existing = file.devices.find((device) => device.id === input.id)
    if (existing) {
      existing.name = input.name || existing.name
      existing.token = input.token ?? existing.token
      existing.lastSeenAt = now
      await writeFile(file)
      return existing
    }
    const device: StoredDevice = {
      id: input.id,
      name: input.name || '手机',
      token: input.token ?? randomBytes(32).toString('hex'),
      pairedAt: now,
      lastSeenAt: now,
      lastSyncAt: null
    }
    file.devices = [...file.devices, device]
    await writeFile(file)
    return device
  })
}

export async function revokeDevice(id: string): Promise<boolean> {
  return serialize(async () => {
    const file = await readFile()
    const next = file.devices.filter((device) => device.id !== id)
    if (next.length === file.devices.length) return false
    file.devices = next
    await writeFile(file)
    return true
  })
}

export async function touchDevice(
  id: string,
  patch: { name?: string; lastSeenAt?: string; lastSyncAt?: string }
): Promise<void> {
  return serialize(async () => {
    const file = await readFile()
    const device = file.devices.find((item) => item.id === id)
    if (!device) return
    if (patch.name && patch.name !== device.name) device.name = patch.name
    if (patch.lastSeenAt) device.lastSeenAt = patch.lastSeenAt
    if (patch.lastSyncAt) device.lastSyncAt = patch.lastSyncAt
    await writeFile(file)
  })
}
