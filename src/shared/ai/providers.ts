export interface AiProviderPreset {
  id: string
  label: string
  baseUrl: string
  model: string
  visionModel: string
  /** 是否允许家长编辑 Base URL（仅自定义） */
  editableBaseUrl: boolean
  /** 视觉模型单次输出 token 上限（部分厂商标注限制更小） */
  visionMaxOutputTokens?: number
  hint?: string
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    editableBaseUrl: false
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    visionModel: '',
    editableBaseUrl: false,
    hint: 'DeepSeek 暂不支持图片识别，作品点评会退化为文字点评。'
  },
  {
    id: 'dashscope',
    label: '通义千问',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    visionModel: 'qwen-vl-plus',
    editableBaseUrl: false
  },
  {
    id: 'ark',
    label: '豆包 · 火山方舟',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-1-5-pro-32k',
    visionModel: 'doubao-1-5-vision-pro',
    editableBaseUrl: false
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
    visionModel: 'glm-4v-flash',
    editableBaseUrl: false,
    visionMaxOutputTokens: 1024
  },
  {
    id: 'moonshot',
    label: 'Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
    visionModel: 'moonshot-v1-8k-vision-preview',
    editableBaseUrl: false
  },
  {
    id: 'custom',
    label: '自定义 OpenAI 兼容',
    baseUrl: '',
    model: '',
    visionModel: '',
    editableBaseUrl: true,
    hint: '填写兼容 OpenAI Chat Completions 的接口地址与模型名。'
  }
]

export function findProviderPreset(id: string): AiProviderPreset | undefined {
  return AI_PROVIDER_PRESETS.find((preset) => preset.id === id)
}
