import { App as CapApp } from '@capacitor/app'
import { APP_VERSION } from '@shared/version'

/**
 * 拿不到原生版本信息时的兜底值。
 *
 * 直接复用共享的 `APP_VERSION`（发版脚本要求它与 package.json 一致），
 * 不再手写版本号，避免升版时漏改导致 Web / 浏览器预览误报「版本不一致」。
 */
export const MOBILE_VERSION_FALLBACK = APP_VERSION

let currentVersion = MOBILE_VERSION_FALLBACK

/** 当前手机 / 平板端版本：原生环境取 APK 实际 versionName，浏览器预览用兜底值 */
export function mobileVersion(): string {
  return currentVersion
}

/** 启动时调用一次，读取原生 App 版本，供设置页展示与请求头上报 */
export async function loadMobileVersion(): Promise<string> {
  try {
    const info = await CapApp.getInfo()
    if (info?.version) currentVersion = info.version
  } catch {
    // 浏览器预览或插件不可用时保持兜底值
  }
  return currentVersion
}
