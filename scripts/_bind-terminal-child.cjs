const Database = require('better-sqlite3')
const path = require('path')
const target = 'child_6bf27ff4-343d-41a0-8003-3971d84838fb' // 测试
const db = new Database(path.join(process.env.APPDATA,'GrowBuddy','growup.db'))
const row = db.prepare('select data from settings where id=1').get()
const data = JSON.parse(row.data)
function walk(node, pathArr) {
  if (!node || typeof node !== 'object') return []
  let hits = []
  if (node.terminal && typeof node.terminal === 'object' && 'defaultChildId' in node.terminal) {
    const before = node.terminal.defaultChildId
    node.terminal.defaultChildId = target
    hits.push({ path: pathArr.concat('terminal').join('.'), before })
  }
  for (const key of Object.keys(node)) hits = hits.concat(walk(node[key], pathArr.concat(key)))
  return hits
}
const hits = walk(data, [])
db.prepare('update settings set data=? where id=1').run(JSON.stringify(data))
console.log('改动位置:', JSON.stringify(hits))
const kids = db.prepare('select id,name from children').all()
const name = kids.find((k) => k.id === target)?.name
console.log('默认孩子已设为:', name, target)
db.close()
