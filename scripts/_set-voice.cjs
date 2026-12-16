// 把某个孩子的终端音色写进设置（一次性小工具，跑完即可）
const Database = require('better-sqlite3')
const path = require('path')

const childId = process.argv[2]
const voiceType = Number(process.argv[3])
if (!childId || !Number.isInteger(voiceType) || voiceType <= 0) {
  console.error('用法: node scripts/_set-voice.cjs <childId> <voiceType>')
  process.exit(1)
}

const file = path.join(process.env.APPDATA, 'GrowBuddy', 'growup.db')
const db = new Database(file)
const row = db.prepare('select data from settings where id=1').get()
const data = JSON.parse(row.data)
const terminal = data.hardware.terminal
terminal.voiceTypes = { ...(terminal.voiceTypes ?? {}), [childId]: voiceType }
db.prepare('update settings set data=? where id=1').run(JSON.stringify(data))
const kids = db.prepare('select id,name from children').all()
console.log('已设置', kids.find((k) => k.id === childId)?.name ?? childId, '→', voiceType)
console.log('当前映射', JSON.stringify(terminal.voiceTypes))
db.close()
