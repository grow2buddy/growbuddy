/**
 * 台架配对：把终端 NVS 里已有的 bench 令牌写进电脑端设备表的 tokenHash。
 *
 * 为什么要这么绕：产品化配对是「电脑端出 6 位码 → 终端按键输入 → /pair 换令牌」，
 * 终端侧那套（gb_net 的 hello+code）还没接进来。台架阶段先用固定令牌对齐，
 * 免得每次联调都被 Unauthorized 拦住。
 *
 * 用法（电脑端要先退出，避免与主进程抢 SQLite）：
 *   node scripts/_pair-bench-device.cjs <deviceId> <token>
 */
const Database = require('better-sqlite3')
const { createHash } = require('node:crypto')
const path = require('node:path')

const deviceId = process.argv[2] ?? 'gb-A669F4'
const token = process.argv[3] ?? 'bench-token-0001'
const file = path.join(process.env.APPDATA, 'GrowBuddy', 'growup.db')
const db = new Database(file)
const row = db.prepare('select data from settings where id=1').get()
const data = JSON.parse(row.data)
const devices = data.hardware?.devices ?? []
const device = devices.find((item) => item.id === deviceId)
if (!device) {
  console.error('没有这台设备：', devices.map((item) => item.id).join(', '))
  process.exit(1)
}
device.tokenHash = createHash('sha256').update(token).digest('hex')
db.prepare('update settings set data=? where id=1').run(JSON.stringify(data))
console.log('已写入', deviceId, 'tokenHash =', device.tokenHash)

