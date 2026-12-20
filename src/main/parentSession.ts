/** 家长会话：PIN 校验成功后短时解锁，钱包写 IPC 必须持有该会话 */

const SESSION_MS = 30 * 60 * 1000

let unlockedUntil = 0

export function markParentUnlocked(now = Date.now()): void {
  unlockedUntil = now + SESSION_MS
}

export function isParentUnlocked(now = Date.now()): boolean {
  return unlockedUntil > now
}

export function clearParentSession(): void {
  unlockedUntil = 0
}

/** 仅测试用 */
export function setParentSessionForTest(until: number): void {
  unlockedUntil = until
}
