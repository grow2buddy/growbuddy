/**
 * 家长手动调整勋章的快捷建议：实现已搬到 `@shared/medalAdjust`，
 * 手机 / 平板端的调整弹层复用同一份，这里保留原来的导入路径给家长中心使用。
 */
export {
  ADJUST_QUICK_AMOUNTS,
  summarizeManualAdjustments,
  type AdjustmentSuggestion,
  type ManualAdjustSummary
} from '@shared/medalAdjust'
