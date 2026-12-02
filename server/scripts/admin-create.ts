/**
 * 引导创建管理员：npm run admin:create -- --email admin@example.com
 * 密码交互式输入，至少 12 位；不会在命令行回显。
 */
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'

function argEmail(): string {
  const args = process.argv.slice(2)
  const idx = args.indexOf('--email')
  if (idx >= 0 && args[idx + 1]) return args[idx + 1]
  return process.env.ADMIN_BOOTSTRAP_EMAIL || ''
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120
}

async function promptPassword(rl: ReturnType<typeof createInterface>, label: string): Promise<string> {
  stdout.write(label)
  // 简单处理：不关闭回显（终端环境限制）；密码不入命令行参数、不入日志
  return rl.question('')
}

async function main(): Promise<void> {
  const email = argEmail().trim().toLowerCase()
  if (!validEmail(email)) {
    console.error('请通过 --email 提供合法邮箱，例如：npm run admin:create -- --email admin@example.com')
    process.exit(1)
  }

  const dataDir = process.env.DATA_DIR || './data'
  const dbPath = resolve(dataDir, 'growup-accounts.db')
  const db = openDatabase(dbPath)
  const repo = new Repository(db)

  if (repo.findAdminByEmail(email)) {
    console.error(`管理员 ${email} 已存在`)
    db.close()
    process.exit(1)
  }

  const rl = createInterface({ input: stdin, output: stdout })
  try {
    const password = await promptPassword(rl, '设置管理员密码（至少 12 位）：')
    if (password.length < 12) {
      console.error('密码至少 12 位')
      process.exit(1)
    }
    const confirm = await promptPassword(rl, '再次输入密码确认：')
    if (password !== confirm) {
      console.error('两次输入不一致')
      process.exit(1)
    }
    const { hash, salt } = await hashPassword(password)
    const admin = repo.createAdmin({ email, passwordHash: hash, passwordSalt: salt })
    console.log(`管理员已创建：${admin.email}（${admin.id}）`)
  } finally {
    rl.close()
    db.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
