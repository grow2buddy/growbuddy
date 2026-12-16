const { readFileSync } = require('node:fs')
const { join } = require('node:path')

const config = JSON.parse(readFileSync(join(process.env.APPDATA, 'GrowBuddy', 'cloud-sync.json'), 'utf8'))
const base = config.serverUrl.replace(/\/+$/, '')

async function main() {
  const res = await fetch(`${base}/v1/voice/turns?limit=10`, {
    headers: { authorization: `Bearer ${config.deviceToken}` }
  })
  const text = await res.text()
  console.log('status', res.status)
  console.log(text.slice(0, 2000))
}

main()
