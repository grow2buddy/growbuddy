import type { EpicPack } from '@shared/epic'
import { HARDWARE_VERSION } from './common'
import { lightStages } from './light'
import { senseStages } from './sense'
import { talkStages } from './talk'
import { netStages } from './net'
import { aiStages } from './ai'
import { makeStages } from './make'
import { optionalStages } from './optional'
import { oshwStages } from './oshw'

const stages = [
  ...lightStages,
  ...senseStages,
  ...talkStages,
  ...netStages,
  ...aiStages,
  ...makeStages,
  ...optionalStages,
  ...oshwStages
]

export const hardwarePack: EpicPack = {
  id: 'hardware',
  formatVersion: 2,
  version: HARDWARE_VERSION,
  title: '智能硬件 · 家里的发明家',
  subtitle: '从一盏低压小灯出发，做出能看、能听、能联网、懂安全与开源的家庭作品',
  emoji: '🔧',
  skin: 'code',
  track: 'physical',
  chapters: [
    { id: 'light', title: '电之光', emoji: '💡', summary: 'GPIO、PWM、ADC、声音和分压是工坊的地基。', stageIds: ['hw_light_1', 'hw_light_2', 'hw_light_3', 'hw_opt_dice', 'hw_opt_music'] },
    { id: 'sense', title: '感知之家', emoji: '🌡️', summary: '用温湿度、距离、土壤和称重传感器理解真实数据。', stageIds: ['hw_sense_1', 'hw_sense_2', 'hw_sense_3', 'hw_sense_4', 'hw_opt_level'] },
    { id: 'talk', title: '会对话的屋子', emoji: '💬', summary: '让 RFID、红外、舵机和灯环成为装置的输入与表达。', stageIds: ['hw_talk_1', 'hw_talk_2', 'hw_talk_3', 'hw_talk_4', 'hw_hidden_ir'] },
    { id: 'net', title: '连上家里的智能', emoji: '🏠', summary: '只在私有网络配对，学会本地功能优先与离线降级。', stageIds: ['hw_net_1', 'hw_net_2', 'hw_net_3', 'hw_net_4', 'hw_opt_color', 'hw_opt_temp', 'hw_opt_cam'] },
    { id: 'ai', title: '会思考的屋子', emoji: '🧠', summary: '大模型只提供结构化建议，白名单校验与人工确认后才行动。', stageIds: ['hw_ai_1', 'hw_ai_2', 'hw_ai_3', 'hw_ai_4'] },
    { id: 'make', title: '整合作品', emoji: '🛠️', summary: '把分模块调试、状态机、限频和长期记录组合成作品。', stageIds: ['hw_make_1', 'hw_make_2', 'hw_make_3', 'hw_hidden_rainbow'] },
    { id: 'fusion', title: '家庭创客发布会', emoji: '🎤', summary: '画清数据流，讲清原理、限制和故障预案。', stageIds: ['hw_fusion_1', 'hw_fusion_2'] },
    { id: 'oshw', title: '开源造物 B 轨道', emoji: '📐', summary: '选做的原理图、PCB、家长主焊、复刻与发布，模板不冒充打样结果。', stageIds: ['hw_oshw_1', 'hw_oshw_2', 'hw_oshw_3', 'hw_oshw_4', 'hw_oshw_5', 'hw_oshw_6'] }
  ],
  stages,
  titles: [
    { id: 'hw_first_light', name: '点灯人', emoji: '💡', description: '完成 L01。', condition: { type: 'stageSet', stageIds: ['hw_light_1'] } },
    { id: 'hw_wiring_novice', name: '接线学徒', emoji: '🔌', description: '完成 5 关。', condition: { type: 'stageCount', value: 5 } },
    { id: 'hw_sensor_scout', name: '传感器侦探', emoji: '🔎', description: '完成第 2 章「感知之家」。', condition: { type: 'chapterDone', chapterId: 'sense' } },
    { id: 'hw_device_maker', name: '装置制造者', emoji: '🛠️', description: '完成 10 关。', condition: { type: 'stageCount', value: 10 } },
    { id: 'hw_home_link', name: '家庭物联师', emoji: '🔗', description: '完成第 4 章「连上家里的智能」。', condition: { type: 'chapterDone', chapterId: 'net' } },
    { id: 'hw_ai_trainer', name: 'AI 训练师', emoji: '🧠', description: '完成 A01–A04。', condition: { type: 'stageSet', stageIds: ['hw_ai_1', 'hw_ai_2', 'hw_ai_3', 'hw_ai_4'] } },
    { id: 'hw_pcb_designer', name: '电路设计师', emoji: '📐', description: '完成 B01–B03。', condition: { type: 'stageSet', stageIds: ['hw_oshw_1', 'hw_oshw_2', 'hw_oshw_3'] } },
    { id: 'hw_solder_apprentice', name: '手焊学徒', emoji: '🧯', description: '完成 B04；家长主焊，孩子检查与讲解。', condition: { type: 'stageSet', stageIds: ['hw_oshw_4'] } },
    { id: 'hw_remaker', name: '复刻师', emoji: '🔁', description: '完成 B05，并注明原作者与许可证。', condition: { type: 'stageSet', stageIds: ['hw_oshw_5'] } },
    { id: 'hw_open_maker', name: '开源发明家', emoji: '🌐', description: '完成 B06，项目页通过发布检查单。', condition: { type: 'stageSet', stageIds: ['hw_oshw_6'] } },
    { id: 'hw_independent', name: '独立发明家', emoji: '🌟', description: '以 assist=independent 独立完成 10 关。', condition: { type: 'independentCount', value: 10 } },
    { id: 'hw_workshop_host', name: '工坊主理人', emoji: '🏅', description: '完成整首史诗；24 个主线包含家庭创客发布会。', condition: { type: 'epicDone' } }
  ],
  collectibles: stages.map((stage) => ({
    id: stage.collectibleId ?? `card_${stage.id}`,
    name: `${stage.title}卡`,
    emoji: stage.emoji,
    hint: stage.summary
  })),
  license: '教程内容 CC-BY-NC-SA-4.0；原创示例代码 MIT；原创硬件模板 CERN-OHL-P-2.0。第三方复刻项目保留其原许可证。',
  sources: [
    { name: 'MicroPython for ESP32（运行时与内置模块）', license: 'MIT', url: 'https://micropython.org/' },
    { name: '立创EDA / OSHWHub（仅教程提及，不集成账号）', license: '平台条款；不随包分发平台素材', url: 'https://oshwhub.com/' }
  ],
  badge: { id: 'badge_hardware_inventor', name: '家里的发明家', emoji: '🔧' }
}
