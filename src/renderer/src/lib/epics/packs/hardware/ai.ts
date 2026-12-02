import type { EpicStage } from '@shared/epic'
import {
  BUTTON, ESP32, JUMPERS, LED, RESISTOR_220, RING, aiMeta,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const aiStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_ai_1', chapterId: 'ai', title: '会听懂话的台灯', emoji: '🎨',
    summary: '把一句话解析成严格 JSON，只允许五种颜色和 0–1 亮度，确认后才执行。',
    durationMin: 90, safety: 'low', prerequisites: { all: ['hw_talk_4', 'hw_net_1'] },
    parts: [ESP32, JUMPERS, RING, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝；与 ESP32 共地并限制最大通道亮度'
    }, {
      id: 'provider', name: '可选应用 AI Provider 与家庭桥', qty: 1, keyword: '应用内已有 AI 设置',
      substitute: '未配置或断网时使用固定“暖光 30%”或关灯指令，API Key 不下发设备'
    }],
    wires: [...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']]), ...wire('provider', [['无新增电线', '应用主进程与局域网', '模型只返回 JSON，不直接访问 ESP32']])],
    steps: [
      { title: '断电接线与白名单预习', detail: '拔 USB 接灯环；先背出 red/green/blue/warm/off，其他颜色不进入执行。', check: '设备与模型之间隔着应用校验和家长确认。' },
      { title: '复制并本地测试', detail: '复制 home.py 和 main.py，用浏览器请求 /cmd?color=warm&bright=0.3，再测试未知颜色和 300%。', check: '未知颜色关灯，亮度被夹到 0–1。' },
      { title: 'AI 指令台测试', detail: '家长测试 Provider；应用只发严格 schema，显示 JSON 和风险，经家长确认才调用固定 /cmd。', check: '设备只收到 color/bright，不收到提示词或 API Key。' },
      { title: '离线兜底', detail: '关闭模型或断网，使用固定暖光 30% 或关灯卡完成同一确认流程并标“离线结果”。', check: '模型失败不阻塞本地灯，也不自动执行未审核建议。' }
    ],
    entry: 'hw/A01/main.py', files: ['hw/A01/lib/home.py'], ai: aiMeta('intent'),
    params: [{ name: 'LED_COUNT', label: '灯珠数', default: 12 }, { name: 'PORT', label: '固定命令端口', default: 80 }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，先在浏览器测固定 /cmd，不接模型。', '应用把输入限制为 100 字并要求只输出 schema JSON；校验与确认后才发送。', '未配置 AI 时用固定指令，设备端 COLORS 仍是最终白名单。'],
      [['COLORS', '只定义 red/green/blue/warm/off 五种颜色', '未知颜色映射为 off，不能由模型新增键'], ['parse_query 与 bright 夹紧', '只读取 bright 并限制到 0–1', '去掉夹紧会让异常亮度进入硬件'], ['固定 /cmd 与 show()', '执行颜色乘亮度的唯一动作', '不接受模型代码、任意 URL 或额外字段']],
      [['JSONDecodeError', '拒绝带解释文字的模型输出，重试严格 JSON；失败走固定指令'], ['设备 ok 但颜色不对', '检查应用是否使用 color 与 bright 字段及五种小写枚举'], ['浏览器无法连接', '先确认同一私有网络与 Shell IP，不开放公网或绕过校验']]
    ),
    phenomenon: ['合法 JSON 经确认后变为对应低亮颜色，越界亮度被夹紧。', '未知颜色安全关灯，离线固定卡明确标记且本地灯仍可用。'],
    troubleshoot: troubleshooting([
      ['Shell 有 cmd 但灯不亮', 'DIN、独立 5V 或共地错误', '断电按 L11 重查灯环，再测固定 warm 指令'],
      ['模型颜色被拒', '输出 yellow 等白名单外别名', '让应用拒绝或回退，不在设备临时增加任意字符串'],
      ['亮度不是预期', '模型给出 30 而非 0.3', 'schema 拒绝超范围，不能靠设备猜测用户意图'],
      ['模型失败灯仍不变', '应用未使用离线固定卡或家长未确认', '选择固定卡并明确确认，本地浏览器路径可独立验收']
    ]),
    evidenceNote: '提交三条指令的 JSON、家长确认与结果视频；离线结果如实标注，截图无提示词隐私和 Key。', photos: 1, video: true,
    extension: ['比较越界输入的安全回退策略。', '设计多步建议必须逐条确认的界面草稿。'],
    noHardwarePath: '用虚拟台灯接收同一份严格 JSON，测试五种颜色、越界亮度、未知颜色与离线固定卡；不显示实体设备在线。',
    parentNote: '家长确认每一次现实灯动作；模型文本绝不 eval 或当代码执行，API Key 只在应用主进程。'
  }),
  hardwareStage({
    id: 'hw_ai_2', chapterId: 'ai', title: '会讲故事的睡前灯', emoji: '📖',
    summary: '按钮只请求故事，三段内容家长预览后播放，灯光使用受控情绪并渐暗。',
    durationMin: 90, safety: 'low', requires: ['hw_ai_1'],
    parts: [ESP32, JUMPERS, RING, BUTTON, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝；共地并限制亮度，不把灯放枕边直视'
    }, {
      id: 'provider', name: '可选 AI、家庭桥与播报', qty: 1, keyword: '应用内已有 AI 设置',
      substitute: '离线使用应用内置温和故事卡，仍可家长预览、朗读或亲子阅读'
    }],
    wires: [...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']]), ...wire('button', [['一端', 'GPIO27'], ['另一端', 'GND']]), ...wire('provider', [['无新增电线', '应用主进程与局域网', '故事文本只存应用，设备只接收情绪与亮度']])],
    steps: [
      { title: '断电接线与内容规则', detail: '拔 USB 接灯环和按钮；提示词只用化名，不写姓名、学校、住址或电话。', check: '故事要求温和三段，每段不超过 60 字。' },
      { title: '复制与请求测试', detail: '复制 home.py 与 main.py，按按钮只发 story_request，再按发 story_stop 并关灯。', check: '按钮本身不会播放未经审核的新故事。' },
      { title: '家长预览后播放', detail: '模型或内置卡生成 calm/happy/curious 三段，家长审核后应用逐段播报并发 /scene，亮度 0.8→0.6→0.4。', check: '设备只收情绪和亮度，结束必须发 /off。' },
      { title: '离线与停止测试', detail: '关闭 AI 用内置故事，测试中按停止；检查灯灭、朗读停且故事卡不含个人信息。', check: '离线卡明确标注，不假装模型生成。' }
    ],
    entry: 'hw/A02/main.py', files: ['hw/A02/lib/home.py'], ai: aiMeta('story'),
    params: [{ name: 'LED_COUNT', label: '灯珠数', default: 12 }, { name: 'PORT', label: '场景端口', default: 80 }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，先测试按钮的请求与停止，不启动故事。', '应用生成三段且每段不超过 60 字，家长预览后才逐段播报。', '离线使用内置卡；第三段结束或停止时都要发 /off。'],
      [['MOODS', '只允许 calm/happy/curious/off 四种内部场景', '模型情绪不匹配时关灯，不随意造颜色'], ['非阻塞 socket 与按钮', '短超时让网络接收和停止按钮都能运行', '删超时会让 accept 阻塞、按钮失去响应'], ['story_request/story_stop 与 /off', '把生成、停止和关灯分开控制', '没有 /off 会一直亮，未审核不能开始播放']],
      [['按按钮没有 posted', '检查家庭桥与配对；离线仍可用内置卡和本地灯光测试'], ['ValueError: float', '代码对非数字亮度回退为 0，应用仍应拒绝不合 schema 的数据'], ['故事播放但灯不变', '核对 /scene 的 mood/bright 与 /off 路径，不发送整段故事给设备']]
    ),
    phenomenon: ['按钮先产生请求，家长确认后三段灯光变化且逐渐变暗。', '停止或结束后灯灭；离线故事卡与 AI 卡有明确来源标记。'],
    troubleshoot: troubleshooting([
      ['按钮没请求', 'WiFi、token 或桥未开', '先用 L12 验证配对，离线不伪造 posted'],
      ['故事不开始', 'AI 未配置或家长未预览', '使用内置故事并完成预览，不自动绕过审核'],
      ['朗读被截断', '段落过长', '每段限制 60 字并保持三段'],
      ['灯不变或不灭', '/scene 参数或 /off 未发送', '用固定场景路径测试，停止流程必须补 /off']
    ]),
    evidenceNote: '提交已脱敏的三段故事卡、家长预览和渐暗/停止视频；注明 AI 或内置离线来源。', photos: 1, video: true,
    extension: ['让孩子给内置故事设计新标题。', '记录停止操作是否同时停朗读与灯光。'],
    noHardwarePath: '用应用故事预览和虚拟灯测试三段字数、情绪白名单、家长审核、离线卡与停止流程，不宣称实体播放。',
    parentNote: '家长先审内容再播放，不发真实个人信息；故事温和无恐吓，灯光不直射眼睛，孩子可随时停止。'
  }),
  hardwareStage({
    id: 'hw_ai_3', chapterId: 'ai', title: '会看病的植物医生', emoji: '🌿',
    summary: '视觉模型只给诊断建议，低置信度重拍，家长确认后水泵才可限量运行。',
    durationMin: 100, safety: 'medium', prerequisites: { all: ['hw_sense_3', 'hw_net_1', 'hw_net_3'] },
    parts: [ESP32, JUMPERS, {
      id: 'relay', name: 'L06 继电器与 5V 小水泵', qty: 1, keyword: '复用 L06 浇水装置',
      substitute: '无泵时只完成诊断卡；不能用动画冒充真实浇水'
    }, {
      id: 'camera', name: '植物摄像头或本机照片', qty: 1, keyword: '家中已有摄像头',
      substitute: '家长拍摄只含植物的一张本机照片，画面不出现人脸、门牌或屏幕'
    }, {
      id: 'provider', name: '可选视觉模型与家庭桥', qty: 1, keyword: '应用内已有视觉 AI 设置',
      substitute: '未配置时只保存照片并做人工观察，不输出伪造诊断或自动浇水'
    }],
    wires: [...wire('relay', [['IN', 'GPIO26'], ['VCC/GND', '5V/GND', '复用 L06 独立泵电源并共地'], ['水泵回路', 'COM/NO 与独立 5V', '水杯先测试，水与主板分开']]), ...wire('camera', [['无新增电线', '应用本机照片与授权 Provider', '图片不发其他第三方']])],
    steps: [
      { title: '断电防水与取景', detail: '家长在场，按 L06 检查泵独立供电和托盘；照片只拍植物与花盆，不含人脸和门牌。', check: '先在水杯上验证泵能可靠停止。' },
      { title: '复制与限幅测试', detail: '复制 home.py 和 main.py，用 /water?sec=2 在水杯测试，再请求 0 和 99，观察被夹到 1–5 秒。', check: '30 秒冷却内重复请求返回 429，泵最终关闭。' },
      { title: '诊断卡审核', detail: '模型只返回 problem/confidence/action；置信度低于 0.6 或 unclear 必须重拍，不执行。', check: 'action 仅限 none/water/check/retake，且水和化学操作不由模型决定。' },
      { title: '人工决定与离线', detail: '孩子和家长查看风险并二次确认才调用 /water；无 AI 时只保存照片和人工观察，不自动浇水。', check: '保存前后照片并一周同角度复拍，不写未经证实的疗效。' }
    ],
    entry: 'hw/A03/main.py', files: ['hw/A03/lib/home.py'], ai: aiMeta('vision'),
    params: [{ name: 'MAX_WATER_SECONDS', label: '最长单次抽水', default: 5, unit: '秒' }, { name: 'COOLDOWN_SECONDS', label: '浇水冷却', default: 30, unit: '秒' }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，在水杯上先测 2 秒，泵旁由家长看护。', '应用严格解析诊断，confidence<0.6 或 unclear 只重拍；water 也需二次确认。', '设备再夹紧 1–5 秒并执行 30 秒冷却；无 AI 只保存照片。'],
      [['water()', '限制抽水秒数并用 finally 确保继电器断开', '删 finally 可能在异常时持续抽水'], ['/water 与 sec 解析', '只接受一个整数秒参数并再次夹紧', '模型原文不能直接拼成 URL'], ['last_water 与 429', '阻止一次诊断被重复执行为多次浇水', '删冷却可能过浇，429 不是继续重试的信号']],
      [['HTTP 200 但泵不转', '按 L06 查继电器极性、独立 5V、共地和 COM/NO'], ['confidence 总很低', '改善光线和角度，拍清土壤与叶片；信息不足就保留人工观察'], ['429 Too Many Requests', '等待冷却结束并核对是否已有执行记录，不连续重复提交']]
    ),
    phenomenon: ['水泵只在固定路径且通过冷却时运行 1–5 秒，并在结束后关闭。', '低置信度只提示重拍；无 AI 仅保存照片，不产生伪造诊断或浇水。'],
    troubleshoot: troubleshooting([
      ['泵不转', '继电器、独立电源或共地问题', '先断 AI，按 L06 在水杯做固定路径测试'],
      ['模型总误判', '照片模糊、视角或信息不足', '补光重拍，confidence<0.6 不执行'],
      ['浇水过多', '重复确认或缺少限幅冷却', '恢复双重确认、1–5 秒夹紧和 30 秒冷却'],
      ['照片有隐私', '背景拍到人脸、门牌或屏幕', '删除并重新取景，不为了诊断保留无关画面']
    ]),
    evidenceNote: '提交脱敏诊断卡、confidence 和人工决定；水泵证据须为真实水杯测试，无 AI 时只交照片观察。', photos: 2, video: true,
    extension: ['一周同角度复拍并比较人工观察。', '讨论相关性与植物诊断的不确定性。'],
    noHardwarePath: '用一张不含隐私的植物照片完成严格 JSON、低置信度和是否执行练习；无模型时只写人工观察，不生成诊断。',
    parentNote: '家长全程管理水泵与图片授权；不提供农药、施肥等化学建议，低置信度和离线状态都不自动执行。'
  }),
  hardwareStage({
    id: 'hw_ai_4', chapterId: 'ai', title: '会出主意的节能顾问', emoji: '📊',
    summary: '从七天匿名摘要生成三条可回滚建议，只允许播报、灯和记录三类固定动作。',
    durationMin: 120, safety: 'low', requires: ['hw_ai_3'],
    parts: [ESP32, JUMPERS, LED, RESISTOR_220, {
      id: 'data', name: '至少七天匿名传感器摘要', qty: 1, keyword: '应用本地硬件事件导出',
      substitute: '使用应用历史练习数据并明确标注；不为了完成关卡采集多余个人信息'
    }, {
      id: 'provider', name: '可选分析模型与家庭桥', qty: 1, keyword: '应用内已有 AI 设置',
      substitute: '离线用本地均值和区间生成固定统计结论，不声称由模型分析'
    }],
    wires: [...wire('led', [['长脚', 'GPIO25', '串 220Ω'], ['短脚', 'GND']]), ...wire('r220', [['一端', 'GPIO25'], ['另一端', 'LED 长脚']]), ...wire('data', [['无新增电线', '应用匿名摘要', '去掉姓名、地址、IP 与精确时间']])],
    steps: [
      { title: '断电接线与匿名化', detail: '拔 USB 接限流 LED；摘要只保留七天均值、区间和粗略时段，删除姓名、地址、IP 与精确时间。', check: '数据不足七天时继续收集或用明确标注的练习数据。' },
      { title: '复制固定执行器', detail: '复制 home.py 和 main.py，测试 /action?name=light、record、announce，以及未知动作应被拒绝。', check: '设备没有风扇、门锁、强电或任意命令入口。' },
      { title: '生成与审核三卡', detail: '模型最多输出三条 condition/action/expected/risk，action 仅 announce/light/record；家长逐条审核并确认后才建立规则。', check: '建议可执行、可回滚，缺失字段直接拒绝。' },
      { title: '三天验证与离线', detail: '选一条执行，三天后按数据标有效或无效；离线只用固定统计结论并标“离线结果”。', check: '无效就如实删除规则，不修改数据凑结论。' }
    ],
    entry: 'hw/A04/main.py', files: ['hw/A04/lib/home.py'], ai: aiMeta('analysis'),
    params: [{ name: 'LED_PIN', label: '建议指示灯', default: 25 }, { name: 'PORT', label: '固定动作端口', default: 80 }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，先独立测试 announce/light/record 和未知动作拒绝。', '应用只发送七天匿名摘要，模型最多三条严格 JSON，家长确认后才建固定规则。', '三天后比较数据；离线使用固定统计，不能把无变化写成有效。'],
      [['ALLOWED_ACTIONS', '设备最终只允许 announce/light/record', '未知动作返回 400，不能新增任意设备名'], ['apply_fixed_action()', '播报交由应用、灯只切换低压 LED、记录只增加本地计数', '模型建议不能直接执行 Shell 或控制强电'], ['建议 schema 与三天复核', '让条件、动作、预期和风险可审核、可回滚', '少字段或不验证结果会让错误建议长期运行']],
      [['模型输出缺字段', 'schema 直接拒绝并重试一次，仍失败就走固定统计'], ['建议动作被拒绝', '只保留 announce/light/record，不把不存在或危险设备加入白名单'], ['规则反复触发', '在应用规则中加冷却和回差，暂停规则后由家长复核']]
    ),
    phenomenon: ['应用最多显示三张结构化建议卡，确认前设备不执行。', '三种固定动作有本地反馈，未知动作返回 400；三天后结论允许是无效。'],
    troubleshoot: troubleshooting([
      ['建议空泛', '数据不足或摘要过粗', '收齐七天并保留均值、区间和粗时段'],
      ['出现危险设备动作', '模型超出白名单', '直接拒绝，不修改白名单迎合输出'],
      ['规则反复触发', '没有冷却或回差', '暂停并由家长加入最小间隔后重试'],
      ['三天后没效果', '相关性不等于因果', '如实标无效并删除，不硬凑成功结论']
    ]),
    evidenceNote: '提交三张建议卡、家长审核、一条固定规则与三天前后数据；离线卡注明固定统计。', photos: 2,
    extension: ['比较两条可回滚规则的验证结果。', '练习从摘要中找出还需匿名化的信息。'],
    noHardwarePath: '使用明确标注的七天练习摘要完成分析、白名单审核和三天验证表，规则只在虚拟设备预览。',
    parentNote: '家长审核所有建议与现实动作；AI 不控制强电、门锁或安全设备，匿名摘要也不含精确家庭信息。'
  })
]
