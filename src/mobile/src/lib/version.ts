import { App as CapApp } from '@capacitor/app'

/** 拿不到原生版本信息时的兜底值，与 android/app/build.gradle 的 versionName 保持一致 */
export const MOBILE_VERSION_FALLBACK = '1.16.28'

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
