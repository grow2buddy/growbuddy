// 拉取《同一轮月亮下》人物立绘与小年插画：CDN -> 本地原图 -> webp 静态资源
// 用法: node scripts/fetch-moon-art.mjs [--force]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const force = process.argv.includes('--force');
const ffmpeg = path.join(root, 'resources', 'ffmpeg', 'ffmpeg.exe');

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const people = read(path.join(root, 'src/shared/moon/data/people.json'));
const xiaonian = read(path.join(root, 'src/shared/moon/data/xiaonian.json'));
const peopleMap = read(path.join(root, 'assets-src/moon/people/manifest.json'));
const xiaonianMap = read(path.join(root, 'assets-src/moon/xiaonian/manifest.json'));

const jobs = [
  { kind: 'people', list: people, map: peopleMap, key: (p) => p.name, id: (p) => p.id },
  { kind: 'xiaonian', list: xiaonian, map: xiaonianMap, key: (x) => x.id, id: (x) => x.id },
];

const mkdir = (p) => fs.mkdirSync(p, { recursive: true });

async function download(url, dest) {
  if (!force && fs.existsSync(dest) && fs.statSync(dest).size > 10240) return 'skip';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10240) throw new Error(`too small ${buf.length}`);
  fs.writeFileSync(dest, buf);
  return 'ok';
}

function toWebp(src, dest) {
  if (!force && fs.existsSync(dest) && fs.statSync(dest).size > 5000) return 'skip';
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', src, '-vf', 'scale=720:720:flags=lanczos', '-quality', '82', dest], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || 'ffmpeg failed');
  return 'ok';
}

const report = { ok: 0, failed: [] };
for (const job of jobs) {
  const rawDir = path.join(root, 'assets-src/moon', job.kind, 'raw');
  const outDir = path.join(root, 'src/renderer/public/moon', job.kind);
  mkdir(rawDir);
  mkdir(outDir);
  for (const item of job.list) {
    const k = job.key(item);
    const id = job.id(item);
    const url = job.map[k];
    if (!url) {
      report.failed.push(`${job.kind}:${id}:${k} 无 URL`);
      continue;
    }
    const raw = path.join(rawDir, `${id}.png`);
    const out = path.join(outDir, `${id}.webp`);
    try {
      await download(url, raw);
      toWebp(raw, out);
      report.ok++;
    } catch (e) {
      report.failed.push(`${job.kind}:${id}:${k} ${e.message}`);
    }
  }
}

fs.writeFileSync(path.join(root, 'assets-src/moon/fetch-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(`done: ${report.ok}, failed: ${report.failed.length}`);
report.failed.forEach((f) => console.log('  ✗', f));
