import type { EpicStage } from '@shared/epic'
import { getFirmwareFiles } from '../../lib/hardware/firmware'
import type { FirmwareFile } from './FirmwarePanel'

/** 固件模块在构建时内嵌全部 raw 文本；异步接口让缺资源错误统一呈现在教程块。 */
export async function loadFirmwareFiles(stage: EpicStage): Promise<FirmwareFile[]> {
  return getFirmwareFiles(stage).map((file) => ({ path: file.path, content: file.content }))
}
