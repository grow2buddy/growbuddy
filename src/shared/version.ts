/**
 * 应用版本号：渲染进程与主题系统共用的唯一来源。
 *
 * 为什么不用 import package.json：会把整个 package.json 打进渲染包，
 * 而且三套构建配置（electron-vite / vite.web / vite.mobile）各自不同，容易漏配。
 *
 * 漂移防护：version.test.ts 会读取 package.json 校验两者一致，
 * 发版时忘了同步这里，单测会直接失败。
 */
export const APP_VERSION = '1.25.4'


