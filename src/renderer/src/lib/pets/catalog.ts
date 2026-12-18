/**
 * 养成规则（物种、阶段、经验阈值、照顾常量）已下沉到 `src/shared/pets/catalog.ts`，
 * 手机端与电脑端共用同一份；这里只保留原有 import 路径，避免大面积改调用点。
 */
export * from '@shared/pets/catalog'
