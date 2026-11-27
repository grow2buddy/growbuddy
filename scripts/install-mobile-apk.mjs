// 网络方式安装手机 / 平板调试 APK。
// 用法：
//   npm run android:install:wireless                          # 自动扫 USB 设备 + 局域网 5555
//   npm run android:install:wireless -- --ip 192.168.1.23     # 直接连指定 IP（可带端口）
//   npm run android:install:wireless -- --pair 192.168.1.5:37123 --code 123456
//                                                             # Android 11+ 无线调试配对
//   npm run android:install:wireless -- --skip-build          # 跳过构建，用现有 APK
//   npm run android:install:wireless -- --apk path.apk        # 指定 APK 路径
import { spawnSync, spawn } from 'node:child_process'
import { connect } from 'node:net'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ANDROID_DIR = join(ROOT, 'android')
const DEFAULT_APK = join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const MOBILE_PACKAGE = 'com.growbuddy.app'
const ADB_PORT = 5555

/** 解析 --key value 与 --key=value 两种写法 */
function parseArgs(argv) {
  const options = new Map()
  const flags = new Set()
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const eq = arg.indexOf('=')
    if (eq !== -1) {
      options.set(arg.slice(2, eq), arg.slice(eq + 1))
      continue
    }
    const key = arg.slice(2)
    const next = argv[i + 1]
    if (next && !next.startsWith('--')) {
      options.set(key, next)
      i += 1
    } else {
      flags.add(key)
    }
  }
  return { options, flags }
}

const { options, flags } = parseArgs(process.argv.slice(2))
const skipBuild = flags.has('skip-build')
const ipArg = options.get('ip') ?? null
const apkArg = options.get('apk') ?? null
const pairArg = options.get('pair') ?? null
const pairCode = options.get('code') ?? null

function adbBinary() {
  const name = process.platform === 'win32' ? 'adb.exe' : 'adb'
  const candidates = [
    join(ROOT, 'resources', 'adb', name),
    ...(process.env.ANDROID_HOME ? [join(process.env.ANDROID_HOME, 'platform-tools', name)] : []),
    ...(process.env.ANDROID_SDK_ROOT ? [join(process.env.ANDROID_SDK_ROOT, 'platform-tools', name)] : []),
    ...(process.env.LOCALAPPDATA
      ? [join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', name)]
      : [])
  ]
  const path = process.env.PATH ?? ''
  for (const entry of path.split(process.platform === 'win32' ? ';' : ':')) {
    if (entry) candidates.push(join(entry, name))
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return name // 直接用 PATH 里的 adb
}

function run(args, timeoutMs = 20_000) {
  return new Promise((resolve) => {
    const adb = adbBinary()
    let finished = false
    const proc = spawn(adb, args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    const timer = setTimeout(() => {
      try {
        proc.kill()
      } catch {
        // 进程已退出
      }
      finish(1, true)
    }, timeoutMs)
    proc.stdout?.on('data', (chunk) => (stdout += chunk.toString()))
    proc.stderr?.on('data', (chunk) => (stderr += chunk.toString()))
    function finish(code, timedOut = false) {
      if (finished) return
      finished = true
      clearTimeout(timer)
      resolve({ code: typeof code === 'number' ? code : 1, stdout, stderr, timedOut })
    }
    proc.once('error', () => finish(1, false))
    proc.once('close', (code) => finish(code ?? 0, false))
  })
}

function parseDevices(output) {
  const devices = []
  for (const raw of output.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue
    const parts = line.split(/\s+/)
    if (parts.length < 2) continue
    devices.push({ serial: parts[0], state: parts[1] })
  }
  return devices
}

function isUsbSerial(serial) {
  // 无线 serial 是 "ip:port"，USB 不是
  return !serial.includes(':')
}

function isPrivateIpv4(ip) {
  const [a, b] = ip.split('.').map(Number)
  if (a === 10) return true
  if (a === 192 && b === 168) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  return false
}

function localIpv4Addresses() {
  const addrs = []
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue
      // 只扫家庭 / 办公局域网网段，跳过代理、容器、链路本地等虚拟网卡
      if (!isPrivateIpv4(info.address)) continue
      if (info.address.startsWith('169.254.')) continue
      if (info.address.startsWith('172.17.')) continue
      addrs.push(info.address)
    }
  }
  return Array.from(new Set(addrs))
}

function subnetHosts(ip) {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return []
  const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`
  const hosts = []
  for (let last = 1; last <= 254; last += 1) {
    const host = `${prefix}.${last}`
    if (host !== ip) hosts.push(host)
  }
  return hosts
}

function probePort(host, port, timeoutMs = 300) {
  return new Promise((resolve) => {
    const socket = connect({ host, port })
    let settled = false
    const done = (ok) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

async function scanOpenHosts(hosts, concurrency = 64, timeoutMs = 280) {
  const open = []
  const deadline = Date.now() + 25_000
  for (let i = 0; i < hosts.length; i += concurrency) {
    if (Date.now() > deadline) {
      console.log('  （扫描超时，先停止；可用 --ip 直接指定手机 IP）')
      break
    }
    const batch = hosts.slice(i, i + concurrency)
    const results = await Promise.all(batch.map((host) => probePort(host, ADB_PORT, timeoutMs)))
    for (let j = 0; j < batch.length; j += 1) {
      if (results[j]) open.push(batch[j])
    }
  }
  return open
}

async function usbConnectWireless(usbSerial) {
  console.log(`📱 检测到 USB 设备，开启无线调试 ${ADB_PORT} …`)
  let result = await run(['-s', usbSerial, 'tcpip', String(ADB_PORT)])
  if (result.code !== 0) {
    console.error('开启 tcpip 失败:', (result.stderr || result.stdout).trim())
    return null
  }
  // 读设备本机 IP
  const ipResult = await run(['-s', usbSerial, 'shell', 'ip', '-4', 'addr', 'show', 'wlan0'], 8_000)
  let deviceIp = null
  const match = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(ipResult.stdout || '')
  if (match) deviceIp = match[1]
  if (!deviceIp) {
    // 有些设备接口名不同，退用 rlli
    const fallback = await run(['-s', usbSerial, 'shell', 'ip', '-4', 'addr'], 8_000)
    const m = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(fallback.stdout || '')
    deviceIp = m?.[1] || null
  }
  if (!deviceIp) {
    console.error('读不到设备 IP，请确认手机已连 Wi-Fi，然后手动传 --ip')
    return null
  }
  console.log(`📡 设备 IP: ${deviceIp}，连接 ${deviceIp}:${ADB_PORT} …`)
  await new Promise((r) => setTimeout(r, 600)) // 等 tcpip 服务起来
  const target = `${deviceIp}:${ADB_PORT}`
  if (await isOnline(target)) return target
  const connected = await connectSerial(target)
  if (connected.ok) return target
  console.error('无线连接失败:', connected.text)
  return null
}

async function isOnline(serial) {
  const list = await run(['devices'], 8_000)
  return parseDevices(list.stdout).some((d) => d.serial === serial && d.state === 'device')
}

async function connectSerial(target) {
  const r = await run(['connect', target], 15_000)
  const text = `${r.stdout}\n${r.stderr}`.toLowerCase()
  if (!text.includes('connected to') && !text.includes('already connected')) {
    return { ok: false, text: text.trim() }
  }
  // adb connect 对随机开放端口也会报 connected，必须再确认设备状态
  await new Promise((resolve) => setTimeout(resolve, 800))
  const online = await isOnline(target)
  return { ok: online, text: text.trim() }
}

async function discoverWirelessSerial() {
  const result = await run(['start-server'], 10_000)
  if (result.code !== 0) {
    console.error('adb start-server 失败:', result.stderr.trim())
    process.exit(1)
  }

  if (pairArg) {
    if (!pairCode) {
      console.error('配对需要同时提供 --code 六位配对码')
      return null
    }
    console.log(`🔗 配对 ${pairArg}（配对码 ${pairCode}）…`)
    const r = await run(['pair', pairArg, pairCode], 20_000)
    const text = `${r.stdout}\n${r.stderr}`.trim()
    if (!/successfully paired/i.test(text)) {
      console.error('配对失败:', text || '没有返回内容')
      console.error('  请确认手机「无线调试 → 使用配对码配对设备」页面还开着，且配对端口填写正确。')
      return null
    }
    console.log('  ✓ 配对成功')
    if (!ipArg) {
      console.log('  接下来请在手机「无线调试」页面查看「IP 地址和端口」，用 --ip 传入后重试。')
      return null
    }
  }

  if (ipArg) {
    const target = ipArg.includes(':') ? ipArg : `${ipArg}:${ADB_PORT}`
    console.log(`🎯 连接指定 IP ${target} …`)
    const connected = await connectSerial(target)
    if (connected.ok) return target
    console.error('连接失败:', connected.text || '设备不在线')
    if (connected.text.includes('unauthorized')) {
      console.error('  请在手机上点「允许 USB 调试」后重试。')
    } else {
      console.error('  请确认手机和电脑在同一 Wi-Fi、已开启无线调试，且端口填写正确。')
    }
    return null
  }

  // 已连接设备
  const list = await run(['devices', '-l'], 10_000)
  const devices = parseDevices(list.stdout)
  const usbDevice = devices.find((d) => isUsbSerial(d.serial))

  if (usbDevice) {
    const wirelessSerial = await usbConnectWireless(usbDevice.serial)
    if (wirelessSerial) return wirelessSerial
  }

  // 优先拿已无线连接的 device 状态
  const alreadyWireless = devices.find((d) => !isUsbSerial(d.serial) && d.state === 'device')
  if (alreadyWireless) return alreadyWireless.serial

  // 扫局域网 5555
  console.log('🔍 局域网扫描中（扫 5555 端口，Ctrl+C 可中断）…')
  const startAt = Date.now()
  const all = []
  for (const ip of localIpv4Addresses()) {
    all.push(...subnetHosts(ip))
  }
  const openHosts = await scanOpenHosts(all)
  if (!openHosts.length) {
    console.error('局域网内没有发现开着 5555 端口的设备。')
    console.error('  请确认手机已开启「无线调试」或已 USB 授权过 tcpip。')
    console.error('  也可以手动传 --ip 192.168.x.x 指定 IP。')
    return null
  }
  console.log(`  找到 ${openHosts.length} 台疑似设备（耗时 ${((Date.now() - startAt) / 1000).toFixed(1)}s）`)

  // 依次 connect 试，确认 adb 真的把设备识别为 device 状态
  for (const host of openHosts) {
    const target = `${host}:${ADB_PORT}`
    const result = await connectSerial(target)
    if (result.ok) {
      console.log(`  ✓ 选中 ${target}`)
      return target
    }
    if (result.text.includes('unauthorized')) {
      console.log(`  ⚠ ${host} 未授权调试，请在手机上点「允许」`)
    }
    await run(['disconnect', target], 5_000)
  }
  console.error('候选都没连上，可能需要手机手动允许调试。')
  return null
}

function buildApk() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const ver = pkg.version || '1.0.0'
  if (!existsSync(join(ANDROID_DIR, 'gradlew.bat')) && !existsSync(join(ANDROID_DIR, 'gradlew'))) {
    console.error('没有 Android Gradle 工程，请先执行 npm run android:sync')
    process.exit(1)
  }
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
  console.log(`🔨 构建手机端 APK（${ver}）…`)
  const result = spawnSync(gradlew, [':app:assembleDebug'], {
    cwd: ANDROID_DIR,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (result.status !== 0) {
    console.error('APK 构建失败')
    process.exit(result.status ?? 1)
  }
}

async function main() {
  const apkPath = apkArg || DEFAULT_APK

  if (!skipBuild && !apkArg) buildApk()

  if (!existsSync(apkPath)) {
    console.error(`没有找到 APK：${apkPath}`)
    console.error('请先运行 npm run android:apk，或用 --apk 指定路径')
    process.exit(1)
  }

  const serial = await discoverWirelessSerial()
  if (!serial) process.exit(1)

  console.log(`📦 安装到 ${serial} …`)
  const r = await run(['-s', serial, 'install', '-r', '-d', apkPath], 180_000)
  const text = `${r.stdout}\n${r.stderr}`.trim()
  const lower = text.toLowerCase()
  if (lower.includes('success')) {
    console.log('✅ 安装成功')
    // 顺便启动 App
    await run(
      ['-s', serial, 'shell', 'am', 'start', '-n', `${MOBILE_PACKAGE}/.MainActivity`],
      15_000
    )
    console.log('🚀 已启动 App')
    return
  }
  console.error('❌ 安装失败')
  if (r.timedOut) {
    console.error('超时：请检查手机是否弹出了「允许安装」弹窗，手动点一下再重试')
  } else {
    console.error(text)
  }
  process.exit(1)
}

main().catch((err) => {
  console.error(err?.stack || err)
  process.exit(1)
})
