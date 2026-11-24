/** OpenCV 懒加载单例：首次做图像处理时才引入 13MB 的 WASM，失败后允许下次重试 */
let opencvPromise: Promise<Record<string, any>> | null = null

export type OpenCv = Record<string, any>

export async function loadOpenCv(): Promise<OpenCv> {
  if (!opencvPromise) {
    opencvPromise = (async () => {
      const mod = (await import('@techstark/opencv-js')) as unknown as { default?: unknown }
      const exported = mod.default ?? mod
      const created = typeof exported === 'function' ? (exported as () => unknown)() : exported
      const instance = (await created) as OpenCv | undefined
      if (
        !instance ||
        typeof instance.Mat !== 'function' ||
        typeof instance.matFromImageData !== 'function'
      ) {
        throw new Error('图像处理库初始化失败')
      }
      return instance
    })().catch((error) => {
      opencvPromise = null
      throw error
    })
  }
  return opencvPromise
}
