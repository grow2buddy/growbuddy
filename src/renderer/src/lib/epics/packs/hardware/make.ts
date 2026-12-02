import type { EpicStage } from '@shared/epic'
import {
  BUTTON, DHT22, ESP32, JUMPERS, LED, OLED, PAPER, RESISTOR_220,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const makeStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_make_1', chapterId: 'make', title: '桌面陪伴灯', emoji: '🛋️',
    summary: '把夜灯、温湿度、OLED 和专注状态合成一个非阻塞的多模块作品。',
    durationMin: 120, safety: 'low',
    prerequisites: { any: ['hw_light_1', 'hw_sense_1', 'hw_net_1', 'hw_net_2'], anyMin: 3 },
    parts: [ESP32, JUMPERS, DHT22, OLED, BUTTON, {
      id: 'ring', name: 'WS2812B 12 灯环与独立 5V 电源', qty: 1, keyword: 'WS2812B 灯环 12位',
      substitute: '较短 WS2812B 灯条；同步改灯数、供电预算和 fill() 灯数'
    }, PAPER],
    wires: [
      ...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']]),
      ...wire('dht22', [['VCC', '3V3'], ['DATA', 'GPIO15', '避开灯环 GPIO4'], ['GND', 'GND']]),
      ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]),
      ...wire('button', [['一端', 'GPIO27'], ['另一端', 'GND']])
    ],
    steps: [
      { title: '断电与分模块复核', detail: '拔 USB，先按各原关分别确认灯环、DHT22、OLED、按键，再按本表合并，注意 DHT22 改 GPIO15。', check: '四个模块独立时都正常，没有引脚冲突。' },
      { title: '复制与一分钟专注', detail: '复制 home.py、ssd1306.py 和 main.py，先把 FOCUS_MINUTES 改为 1，观察夜灯与专注切换。', check: '专注期间只亮三颗蓝灯，OLED 每秒更新。' },
      { title: '非阻塞与断网测试', detail: '专注时观察 DHT22 和 OLED 仍刷新，再断网确认本地状态继续，结束发一次可选 focus_done。', check: '没有 25 分钟长 sleep，网络失败不卡住灯。' },
      { title: '装壳与长时观察', detail: '断电装纸盒，传感器留通气孔；恢复 25 分钟后观察运行，电源异常发热立即断电。', check: '不宣称已做两小时实机验证，证据只记录实际时长。' }
    ],
    entry: 'hw/L16/main.py', files: ['hw/L16/lib/home.py', 'hw/L16/lib/ssd1306.py'],
    params: [{ name: 'FOCUS_MINUTES', label: '专注时长', default: 25, unit: '分钟' }, { name: 'DRY_HUMIDITY', label: '干燥提示', default: 35, unit: '%' }],
    codeExplain: explanation(
      ['先分别跑通四个模块，再复制两个 lib 文件与 main.py。', '把 FOCUS_MINUTES 改为 1 测完整切换，确认后恢复 25。', '断网测试本地模式；真实运行多久就如实记录多久。'],
      [['mode 与 focus_deadline', '用状态和目标 tick 管理夜灯/专注', '长 sleep 会让 DHT 和灯光在专注时失去刷新'], ['fill(color, count)', '统一控制灯色和点亮数量，专注只亮三颗', '增加颗数与亮度会提高独立 5V 电流'], ['周期 DHT 采样与 home.post', '每三秒更新传感器，网络只负责可选事件', '传感器失败用 0 显示，不能把 0 当真实气候记录']],
      [['OLED 不亮或 ImportError', '复制 ssd1306.py 到 lib/，检查 GPIO22/21 和地址'], ['温湿度总为 0', 'DHT22 应接 GPIO15 而非灯环 GPIO4，并查 3V3/GND'], ['专注结束不恢复', '检查 mode 是否在 remaining<=0 时设回 night，以及 focus_done 不阻塞本地状态']]
    ),
    phenomenon: ['平时低亮呼吸，湿度低于阈值时琥珀色，专注时三颗蓝灯。', '专注期间 OLED 与传感器继续更新，断网也能本地结束并恢复夜灯。'],
    troubleshoot: troubleshooting([
      ['合并后某模块失效', 'GPIO 冲突或一次加了太多改动', '断电对照表，恢复分模块逐个加入'],
      ['按键后主板重启', '灯环瞬时电流或电源问题', '降低亮度，独立 5V 共地并检查电源'],
      ['OLED 闪烁', 'I2C 线长或接触不良', '缩短线并重新插紧，避免与动力线缠绕'],
      ['温湿度显示 0', 'DHT 读取失败的兜底值', '查 GPIO15 和接线；0 不作为真实曲线上报']
    ]),
    evidenceNote: '提交三种模式视频、引脚表与实际运行时长；只完成一分钟测试就写一分钟，不声称长时验证。', photos: 2, video: true,
    extension: ['给传感器错误增加独立的未知显示。', '设计可取消专注的长按状态。'],
    noHardwarePath: '画三状态状态机和最终引脚冲突检查表，用虚拟灯预览颜色与一分钟专注；明确没有实物长时运行。',
    parentNote: '家长协助供电预算和装壳；第一次整合只短时有人看守测试，长时稳定性必须由家庭另行验收。'
  }),
  hardwareStage({
    id: 'hw_make_2', chapterId: 'make', title: '家庭留言点阵牌', emoji: '🔤',
    summary: '用 MAX7219 和内置 5×7 字模滚动 ASCII 留言，网络接收不阻塞动画。',
    durationMin: 110, safety: 'low', prerequisites: { all: ['hw_net_1', 'hw_make_1'] },
    parts: [ESP32, JUMPERS, {
      id: 'matrix', name: 'MAX7219 8×8 点阵模块', qty: 1, keyword: 'MAX7219 点阵模块',
      priceRange: [10, 15], substitute: '同 MAX7219 单块 8×8；级联或不同扫描方向需调整驱动'
    }, PAPER],
    wires: [...wire('matrix', [['VCC', '5V'], ['GND', 'GND'], ['DIN', 'GPIO23', '不要接 DOUT'], ['CS', 'GPIO5'], ['CLK', 'GPIO18']])],
    steps: [
      { title: '断电接线', detail: '拔 USB，按 DIN/CS/CLK 接 SPI，点阵用 5V，确认没有误接 DOUT。', check: '五根线牢固，VCC 未误接 3V3 以外未知电源。' },
      { title: '复制与默认滚动', detail: '复制 max7219.py、home.py 和 main.py，先不联网也应看到 HELLO 的字模数据循环。', check: '字形方向清晰，没有全亮全灭。' },
      { title: '发送短留言', detail: '同一私有网络向 /msg 发送英文、数字或支持符号，长度限制 32，未定义字符会被过滤。', check: '本版本不支持中文，不用乱码截图冒充成功。' },
      { title: '调整与非阻塞测试', detail: '调整 SPEED_MS 和亮度，接收消息时观察滚动不会永久卡住；断电后做纸盒牌。', check: '无网络时仍滚动上一条本地文本。' }
    ],
    entry: 'hw/L17/main.py', files: ['hw/L17/lib/home.py', 'hw/L17/lib/max7219.py'],
    params: [{ name: 'SPEED_MS', label: '每像素帧时长', default: 80, unit: 'ms' }, { name: 'MAX_LENGTH', label: '留言长度上限', default: 32 }],
    codeExplain: explanation(
      ['复制 max7219.py、home.py 与 main.py，先看默认 HELLO。', '用 POST /msg 发送 ASCII 正文；设备只保留字模支持的字符且最多 32 个。', '调 SPEED_MS 改变滚动速度，网络失败不影响上一条文本。'],
      [['Matrix8x8 驱动', '初始化 MAX7219 扫描、译码、亮度并逐行刷新', 'DIN/DOUT 或扫描方向错会全灭或镜像'], ['FONT 与 text_columns()', '把支持的 ASCII 字符变成 5×7 列数据', '中文和未定义字符不支持，应过滤而非显示乱码'], ['settimeout 与 offset', '短超时接收请求，同时每帧移动一个像素', '去掉超时会让没有请求时动画停住']],
      [['ImportError: max7219', '把完整 max7219.py 放到 lib/，确认文件名大小写'], ['点阵全亮或全灭', '断电检查 DIN 接 GPIO23、CS/GPIO5、CLK/GPIO18 和 5V'], ['消息没更新', '使用 POST /msg 的纯文本正文，查私有 IP 与支持字符；先看本地滚动']]
    ),
    phenomenon: ['上电滚动 HELLO，收到合法短留言后更新并继续滚动。', '无网络时上一条文本仍滚动，未定义字符被过滤而不是执行。'],
    troubleshoot: troubleshooting([
      ['全亮或全灭', 'DIN/DOUT、CS 或供电错误', '断电按五线表重接并降低亮度'],
      ['文字镜像或错位', '模块扫描方向不同', '先记录模块型号，再调整驱动行列映射'],
      ['滚动卡顿', 'socket 阻塞或 SPEED_MS 太大', '保留 0.05 秒超时并减小帧时长'],
      ['中文变问号或消失', '内置字模只含 ASCII', '改英文数字；中文需另做合法授权字库']
    ]),
    evidenceNote: '提交默认 HELLO 与自发 ASCII 留言的视频，说明字模限制，不用中文乱码冒充完成。', photos: 1, video: true,
    extension: ['在纸上设计一个 5×7 新符号并加入 FONT。', '研究级联两块点阵需要改哪些驱动参数。'],
    noHardwarePath: '用 5×7 方格纸画 HELLO 字模和三个滚动帧，模拟一次新留言与断网后继续显示；标注未实机。',
    parentNote: '家长协助网络测试与纸盒裁切；留言内容保持家庭友善，不显示地址、电话或其他隐私。'
  }),
  hardwareStage({
    id: 'hw_make_3', chapterId: 'make', title: '智能植物角', emoji: '🌱',
    summary: '整合土壤、光照、温湿度和限频浇水，用两周真实记录观察趋势。',
    durationMin: 120, safety: 'medium', prerequisites: { all: ['hw_light_3', 'hw_sense_3', 'hw_net_1'] },
    parts: [ESP32, JUMPERS, DHT22, {
      id: 'plantkit', name: 'L06 土壤传感器、继电器、小泵与独立电源', qty: 1, keyword: '复用 L06 自动浇水套件',
      substitute: '无泵时只记录传感器并人工浇水，不让程序伪造 plant 执行结果'
    }, {
      id: 'ldr', name: '光敏电阻与 10kΩ 电阻', qty: 1, keyword: 'GL5528 光敏电阻 10k电阻',
      substitute: '同类分压传感器；更换阻值后重新记录光照范围'
    }, PAPER],
    wires: [
      ...wire('plantkit', [['土壤 AOUT', 'GPIO34'], ['继电器 IN', 'GPIO26'], ['水泵', 'COM/NO 与独立 5V', '共地，水杯先试']]),
      ...wire('ldr', [['光敏一端', '3V3'], ['分压中点', 'GPIO35'], ['10kΩ 另一端', 'GND']]),
      ...wire('dht22', [['VCC', '3V3'], ['DATA', 'GPIO15'], ['GND', 'GND']])
    ],
    steps: [
      { title: '断电防水与逐个加模块', detail: '家长在场，先复用已水杯测试的 L06，再断电依次加 GPIO35 光敏和 GPIO15 DHT22。', check: '每加一个模块都先单独确认读数。' },
      { title: '复制与限频检查', detail: '复制 home.py 和 main.py，核对 MIN_WATER_INTERVAL_SECONDS 默认 21600，水杯测试后泵必须停止。', check: '不是每十分钟读干土就浇水，最小间隔为六小时。' },
      { title: '固定位置记录', detail: '探头固定同一深度、光敏同方向，每天同时间观察；应用断线只形成真实缺口。', check: '不把 DHT 错误时的 0 当有效温湿度分析。' },
      { title: '两周观察', detail: '第 1 天和第 14 天同角度拍照，每周由家长查水量、管路和电源；不足两周就只交当前进度。', check: '结论来自真实曲线和照片，不保证植物一定健康。' }
    ],
    entry: 'hw/L18/main.py', files: ['hw/L18/lib/home.py'],
    params: [{ name: 'DRY_LEVEL', label: '干土阈值', default: 2600 }, { name: 'SAMPLE_SECONDS', label: '采样间隔', default: 600, unit: '秒' }, { name: 'MIN_WATER_INTERVAL_SECONDS', label: '最小浇水间隔', default: 21600, unit: '秒' }],
    codeExplain: explanation(
      ['先让 L06 在水杯中可靠工作，再复制 home.py 与 main.py 并增加传感器。', '按实测改 DRY_LEVEL，保留六小时最小浇水间隔和四秒上限。', '固定探头位置并真实记录；电脑离线造成缺口时如实保留。'],
      [['soil/light 两个 ADC', '分别采集土壤和光照相对读数', '探头位置改变会影响趋势 comparability'], ['last_water 与 ticks_diff', '即使持续干土也限制六小时内不重复浇水', '删最小间隔可能严重过浇'], ['home.post(plant)', '每十分钟上报土壤换算湿度、光照和有效温度，失败时重连', 'DHT 失败时省略温度字段，不能把兜底的 0 当真实记录']],
      [['曲线断点', '检查电脑睡眠、桥和 WiFi；不要补造缺口数据'], ['土壤值漂移', '固定深度并检查探头腐蚀，必要时重新标定'], ['浇水仍太频繁', '确认 last_water 只在实际浇水后更新且最小间隔未被改短']]
    ),
    phenomenon: ['Shell 每十分钟打印一组土壤、光照和温湿度，应用联网时出现真实曲线。', '干土也受六小时最小间隔限制，水泵动作后可靠停止。'],
    troubleshoot: troubleshooting([
      ['曲线断点', 'WiFi 掉线或电脑睡眠', '恢复网络并保留缺口，不捏造历史点'],
      ['土壤读数漂移', '探头深度改变或腐蚀', '固定位置、检查探头并重新标定'],
      ['浇水太多', '阈值或最小间隔不合适', '立即停用自动泵，由家长重新评估并人工观察'],
      ['植物状态变差', '水分只是众多因素之一', '停止自动执行并请教有经验的人，不让模型猜唯一原因']
    ]),
    evidenceNote: '提交已有天数曲线与第 1/14 天照片；未满两周明确写进行中，不生成虚假十四天结果。', photos: 2,
    extension: ['导出两周数据画一张趋势图。', '设计传感器故障时禁止自动浇水的规则。'],
    noHardwarePath: '用应用手动记录真实植物的非电观察，或明确标注练习数据完成十四天表格；无泵时只设计限频流程。',
    parentNote: '家长每周检查水、电和管路；自动浇水不能无人验收长期运行，植物异常先停泵并人工判断。'
  }),
  hardwareStage({
    id: 'hw_fusion_1', chapterId: 'fusion', title: '家庭物联网地图', emoji: '🗺️',
    summary: '把真实设备、协议和事件画成三层拓扑，并标出至少两条断网降级路径。',
    durationMin: 120, safety: 'low', kind: 'fusion',
    subjects: ['cs', 'science', 'math', 'art', 'chinese'],
    prerequisites: { all: ['hw_net_1', 'hw_net_3', 'hw_net_4', 'hw_ai_1'], minCompleted: 12 },
    parts: [PAPER, {
      id: 'logs', name: '应用真实设备清单与事件日志', qty: 1, keyword: '应用硬件工坊本地导出',
      substitute: '设备不足时使用明确标注的示例卡，不把示例画成家里真实设备'
    }, ESP32, BUTTON, JUMPERS],
    wires: [...wire('logs', [['deviceId/type/at', '应用本地事件字段', '每条数据线对应一条真实或明确标注示例的事件']]), ...wire('button', [['可选事件助手一端', 'GPIO27'], ['另一端', 'GND', '只记录真实按键事件']])],
    steps: [
      { title: '断电整理与导出', detail: '关闭需要拆动的装置并拔 USB；导出本地设备清单和事件，遮盖 IP、WiFi 与地址。', check: '不在海报写密码、token 或精确家庭地址。' },
      { title: '可选事件助手', detail: '复制 home.py 和 main.py，按按钮产生真实本地 button 事件，通过 /events 查看 deviceId/type/at；不用助手也可直接用旧事件。', check: '空日志就显示空数组，不预填假设备事件。' },
      { title: '画三层数据流', detail: '便签分感知、控制、执行三层，用不同线型标 WiFi、Zigbee/蓝牙和红外，并写真实数据例子。', check: '至少六台设备可用家庭已有设备与自制装置，示例须标注。' },
      { title: '断网演练与讲解', detail: '用红绿颜色标会失效与仍可本地工作的路径，完成一分钟“谁把什么发给谁”讲解。', check: '至少两条降级路径，实际没测试的写“推测”而非“验证”。' }
    ],
    entry: 'hw/L19/main.py', files: ['hw/L19/lib/home.py'],
    codeExplain: explanation(
      ['本关主要使用已有日志，main.py 只是可选真实按键事件助手。', '复制 home.py 与 main.py，按按钮后查看 Shell JSON 或 GET /events。', '没有按键时日志为空；拓扑优先使用 L12–L18 已有真实事件。'],
      [['record_event()', '只在真实按键去抖后记录 deviceId/type/at', '不能用预置数组冒充家庭日志'], ['MAX_EVENTS 环形限量', '最多保留最近 20 条本地事件', '超过后删除最旧记录，导出要及时'], ['GET /events', '以 JSON 返回已经发生的本地事件', '空数组是合法结果，不代表设备在线伪造数据']],
      [['/events 返回空数组', '先按一次实体按钮，并确认识别到真实去抖事件'], ['时间看起来不正确', '同步设备时钟或在海报标出时间未校准，不修改事件凑时间'], ['浏览器打不开', '查 home.connect 的私有 IP；没有助手也能用应用旧日志完成地图']]
    ),
    phenomenon: ['事件助手只显示实际按钮产生的日志，没有输入时可为空。', '最终地图有感知/控制/执行三层、协议标签和至少两条降级路径。'],
    troubleshoot: troubleshooting([
      ['不知道协议', '设备详情未查看或只凭外观猜', '查设备说明与代码，不确定就标未知'],
      ['线太乱', '同时画了电源、数据和所有次要关系', '先画主要数据流，再补必要电源说明'],
      ['讲不清数据流', '缺少主语、数据和接收者', '用“谁把什么数据发给谁”逐线讲解'],
      ['日志含隐私', '导出含 IP 或精确时间位置', '发布前遮盖或省略，只保留讲解所需字段']
    ]),
    evidenceNote: '提交脱敏拓扑图和一分钟讲解；示例设备、未实测降级路径必须明确标注。', photos: 1, video: true,
    extension: ['做一次家长批准的断网演练并更新地图。', '比较 WiFi、Zigbee 和红外的方向与依赖。'],
    noHardwarePath: '使用明确标注为示例的设备卡拖出三层地图，写两条假设降级路径；不得把示例卡说成真实在线设备。',
    parentNote: '家长审核导出与展示内容；密码、token、IP 和家庭地址不上海报，断网演练不影响家庭安全设备。'
  }),
  hardwareStage({
    id: 'hw_fusion_2', chapterId: 'fusion', title: '家庭创客发布会', emoji: '🎤',
    summary: '用三件已有作品完成讲解、现场或降级演示、故障预案和家庭发布会。',
    durationMin: 150, safety: 'low', kind: 'boss',
    subjects: ['cs', 'science', 'chinese', 'art', 'social'],
    prerequisites: { all: ['hw_fusion_1', 'hw_ai_1'], minCompleted: 12 },
    parts: [PAPER, {
      id: 'works', name: '三件已完成作品与备用演示材料', qty: 3, keyword: '复用本史诗已有作品',
      substitute: '实物不足时用设计图、真实代码和已有视频做线上发布，不假装现场运行'
    }, ESP32, BUTTON, JUMPERS],
    wires: [...wire('works', [['原有关卡引脚', '不新增', '各作品按原教程独立复核，不为发布临时带电改线']]), ...wire('button', [['可选计时器一端', 'GPIO27'], ['另一端', 'GND'], ['板载 LED', 'GPIO2', '无需外接 LED；无板载灯时只看 Shell']])],
    steps: [
      { title: '断电检查展台', detail: '选择最稳、最有趣、最新三件作品，断电检查线缆和备用电源；集中用电由家长复核。', check: '至少一件可真实演示，其余可使用明确说明的降级材料。' },
      { title: '可选演示计时器', detail: '复制 main.py，调试时把 DEMO_SECONDS 改为 10，按键启动，板载 LED 亮且 Shell 倒数。', check: '计时器只是助手，不用它代替作品演示。' },
      { title: '写说明牌与预案', detail: '每件按问题→做法→原理→故障→下一步写牌，准备真实旧视频、备用线和一句失败解释。', check: '不为发布临时改未经测试的固件。' },
      { title: '正式发布与复盘', detail: '完成十分钟家庭发布，家长问三个问题，记录哪些装置现场运行、哪些用视频及下一步。', check: '可以回答“不知道，但我会查”，不夸大实机验证。' }
    ],
    entry: 'hw/L20/main.py', params: [{ name: 'DEMO_SECONDS', label: '单件演示计时', default: 180, unit: '秒' }, { name: 'ONBOARD_LED_PIN', label: '板载 LED', default: 2 }],
    codeExplain: explanation(
      ['本关不修改作品固件，main.py 只是可选演示计时助手。', '先把 DEMO_SECONDS 改为 10 测试按钮、板载 LED 与 Shell，再恢复 180。', '无板载 LED 或不用助手时，直接展示已有作品与降级材料。'],
      [['running 与 deadline', '管理演示计时并避免运行中重复启动', '删掉状态会反复重置倒计时'], ['pressed()', '去抖并等待松手后开始', '按住不放不会反复启动'], ['remaining_ms 与日志', '根据 tick 计算真实剩余秒数并提示结束', '没有板载 LED 时 Shell 仍可独立工作']],
      [['板载 LED 不亮', '查开发板是否实际连接 GPIO2；不用板载灯也能看 Shell 完成'], ['按键没启动', '检查 GPIO27 到 GND 和 PULL_UP，松手后才触发'], ['倒计时不准', '使用 ticks_diff 而不是循环次数，测试时设 DEMO_SECONDS=10']]
    ),
    phenomenon: ['可选助手按一次开始倒数，到时板载 LED 熄灭并打印完成。', '发布会有三张说明牌、至少一种真实或明确标注的演示及一个故障预案。'],
    troubleshoot: troubleshooting([
      ['现场作品不工作', '供电、线材或现场网络变化', '断电安全处理，使用已有真实视频和原理图讲解'],
      ['紧张忘词', '试图背完整稿', '只看五个关键词，用自己的话讲'],
      ['演示超时', '每件作品没有限时', '用可选计时器或外部计时，每件限两分钟'],
      ['观众问住', '把提问当考试', '如实说不知道，记录问题会后一起查']
    ]),
    evidenceNote: '提交展台、三张说明牌和实际发布会视频；注明现场运行与视频降级的作品，不伪造观众或运行。', photos: 4, video: true,
    extension: ['剪辑一分钟家庭回顾并保留完整原版。', '有 B 轨道作品时展示模板与真实完成状态的区别。'],
    noHardwarePath: '用设计图、真实代码和已有素材举办线上发布会，说明哪些未实机验证，并完成同样的故障预案和提问。',
    parentNote: '家长检查展台低压供电和线缆，不让发布压力催促带电抢修；孩子可以按实际进度选择线上发布。'
  })
]
