/**
 * 奖励与兑换规则已下沉到 `src/shared/rewards.ts`，手机 / 平板与电脑端共用同一套判定。
 * 这里保留原有导出路径，避免改动大量调用方。
 */
export * from '@shared/rewards'
