const Database = require('better-sqlite3')
const path = require('path')
const db = new Database(path.join(process.env.APPDATA,'GrowBuddy','growup.db'),{readonly:true})
const rows = db.prepare('select id, data from settings').all()
for (const r of rows) {
  let keys = []
  try { keys = Object.keys(JSON.parse(r.data)) } catch { keys = ['(非JSON)'] }
  console.log('id=', r.id, '→ keys:', keys.slice(0,12).join(','))
}
const kids = db.prepare('select id,name from children').all()
const check = db.prepare("select childId, activityId, date from checkins order by rowid desc limit 5").all()
console.log('最近打卡:', JSON.stringify(check))
console.log('孩子:', kids.map(k=>k.id.slice(0,20)+'='+k.name).join(' | '))
db.close()
