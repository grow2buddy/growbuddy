// 下载《同一轮月亮下》12 册朗读音轨并转 mp3，生成 public/moon/audio/index.json
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const root = path.resolve(import.meta.dirname, '..')
const ffmpeg = path.join(root, 'resources', 'ffmpeg', 'ffmpeg.exe')
const rawDir = path.join(root, 'assets-src/moon/audio/raw')
const outDir = path.join(root, 'src/renderer/public/moon/audio')
const scripts = JSON.parse(fs.readFileSync(path.join(root, 'assets-src/moon/audio/scripts.json'), 'utf8'))
const urls = JSON.parse(fs.readFileSync(path.join(root, 'assets-src/moon/audio/urls.json'), 'utf8'))

fs.mkdirSync(rawDir, { recursive: true })
fs.mkdirSync(outDir, { recursive: true })

const index = {}
for (const item of scripts) {
  const url = urls[item.key]
  if (!url) throw new Error(`缺少 ${item.key} 的音频地址`)
  const raw = path.join(rawDir, `${item.key}.wav`)
  const out = path.join(outDir, `${item.key}.mp3`)
  if (!fs.existsSync(raw) || fs.statSync(raw).size < 10240) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${item.key} HTTP ${res.status}`)
    fs.writeFileSync(raw, Buffer.from(await res.arrayBuffer()))
  }
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', raw, '-ac', '1', '-ar', '44100', '-b:a', '48k', out], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`${item.key} ffmpeg: ${r.stderr}`)
  const probe = spawnSync(ffmpeg, ['-hide_banner', '-i', out, '-f', 'null', '-'], { encoding: 'utf8' })
  const time = /time=(\d+):(\d+):([\d.]+)/.exec(probe.stderr ?? '')
  const seconds = time ? Math.round(Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3])) : 0
  index[item.key] = { volumeId: item.volumeId, title: item.title, file: `${item.key}.mp3`, seconds }
  console.log(item.key, `${seconds}s`, `${Math.round(fs.statSync(out).size / 1024)}KB`)
}

fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 2), 'utf8')
console.log('volumes:', Object.keys(index).length)
