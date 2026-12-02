import type { EpicStage } from '@shared/epic'
import {
  BREADBOARD, BUTTON, DHT22, ESP32, JUMPERS, OLED, PAPER,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const senseStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_sense_1', chapterId: 'sense', title: '会预报的天气牌', emoji: '🌦️',
    summary: '让 DHT22 与 OLED 合作，每三秒显示室内温湿度和生活提示。',
    durationMin: 60, safety: 'low', prerequisites: { all: ['hw_light_1', 'hw_light_3'] },
    parts: [ESP32, JUMPERS, DHT22, OLED, PAPER],
    wires: [
      ...wire('dht22', [['VCC', '3V3'], ['DATA', 'GPIO4', '模块自带 10kΩ 上拉；裸元件需另加上拉'], ['GND', 'GND']]),
      ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21', '四针顺序以模块丝印为准']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB，按丝印连接 DHT22 和 OLED，两者都用 3V3；确认 SCL/SDA 未反。', check: 'DHT22 DATA 是 GPIO4，OLED 是 GPIO22/21。' },
      { title: '上传驱动与入口', detail: '把 hw/L04/lib/ssd1306.py 放到设备 lib/，把入口放到根目录 main.py。', check: 'Thonny 文件树能看到 lib/ssd1306.py。' },
      { title: '观察数据', detail: '运行后查看 Shell 的 I2C 地址与屏显，对传感器哈气，等待下一次采样。', check: '常见 OLED 地址为十进制 60，湿度会缓慢变化。' },
      { title: '修改提示并做立牌', detail: '按自家舒适范围改 tip() 阈值，断电后用纸盒做立牌并给传感器留通气孔。', check: '屏幕只用英文和数字，外壳不捂住 DHT22。' }
    ],
    entry: 'hw/L04/main.py', files: ['hw/L04/lib/ssd1306.py'],
    params: [{ name: 'REFRESH_SECONDS', label: '刷新间隔', default: 3, unit: '秒' }],
    codeExplain: explanation(
      ['先复制 lib/ssd1306.py，再复制入口为设备 main.py。', '屏黑时在 Shell 检查启动打印的 I2C 地址，常见为 60。', '采样间隔保持至少 2 秒；DHT11 替代时改实例化类名。'],
      [['dht.DHT22(Pin(4))', '通过单总线触发温湿度测量', '换 DHT11 时必须改驱动类'], ['I2C 与 SSD1306_I2C', '建立两条信号线的屏幕通信', 'SCL/SDA 接反或尺寸不符会黑屏'], ['tip() 与 OSError 分支', '把测量变成提示，读失败时显示错误而不退出', '改阈值改变提示；删异常处理会让一次失败中断程序']],
      [['ImportError: ssd1306', '把完整驱动放到设备 lib/ssd1306.py 并复位'], ['OSError: DHT 读取失败', '换短线、确认 3V3/DATA/GND，保持采样间隔至少 2 秒'], ['OSError 或黑屏', '运行 i2c.scan()，若地址不是 0x3C，在驱动初始化 addr 参数中改实际地址']]
    ),
    phenomenon: ['屏幕每三秒刷新温度、湿度和提示。', '暂时读不到 DHT22 时显示 sensor error，主循环仍继续。'],
    troubleshoot: troubleshooting([
      ['屏全黑', 'I2C 地址、供电或 SCL/SDA 错误', '看 scan 地址并断电重查 GPIO22/21 与 3V3'],
      ['温湿度不变', '采样太快或 DATA 松动', '间隔调至 3 秒以上，换短杜邦线'],
      ['显示乱码', '向英文点阵驱动传入中文', '使用英文和数字；中文需另做字库'],
      ['湿度数值异常', '哈气冷凝或传感器进水', '断电晾干并换通风位置，不用水冲传感器']
    ]),
    evidenceNote: '提交屏显读数与另一温度计的同场对比照，记录差值而不是宣称完全准确。', photos: 2,
    extension: ['比较房间两个位置的温湿度。', '用 L12 家庭桥记录长期曲线。'],
    noHardwarePath: '用一组明确标注为练习数据的温湿度记录设计三行屏显，并画 I2C 与单总线接线图；不上传伪造实测截图。',
    parentNote: '家长帮助核对模块丝印与电压；传感器读数只做生活观察，不作为健康或安全报警依据。'
  }),
  hardwareStage({
    id: 'hw_sense_2', chapterId: 'sense', title: '会喊停的坐姿卫士', emoji: '📏',
    summary: '用超声波测距，连续太近三秒才提醒，并学会保护 Echo 引脚。',
    durationMin: 60, safety: 'low', prerequisites: { all: ['hw_light_1', 'hw_sense_1'] },
    parts: [ESP32, BREADBOARD, JUMPERS, {
      id: 'ultrasonic', name: 'HC-SR04 超声波模块', qty: 1, keyword: 'HC-SR04 超声波',
      priceRange: [5, 8], substitute: '兼容 3.3V 逻辑的超声波模块；5V HC-SR04 的 Echo 必须分压'
    }, {
      id: 'buzzer', name: '无源蜂鸣器模块', qty: 1, keyword: '无源蜂鸣器 模块 三针',
      substitute: '带驱动无源蜂鸣器；有源蜂鸣器需改为普通高低电平程序'
    }, {
      id: 'r1k', name: '1kΩ 电阻', qty: 1, keyword: '1k 电阻', substitute: '按 1:2 比例配置上臂电阻并重新核算 Echo 电压'
    }, {
      id: 'r2k', name: '2kΩ 电阻', qty: 1, keyword: '2k 电阻', substitute: '两个 1kΩ 串联作下臂；不可省掉分压'
    }],
    wires: [
      ...wire('ultrasonic', [['VCC', '5V'], ['GND', 'GND'], ['Trig', 'GPIO5'], ['Echo', 'GPIO18', '必须经 1kΩ，再由 GPIO18 经 2kΩ 到 GND']]),
      ...wire('r1k', [['一端', 'HC-SR04 Echo'], ['另一端', 'GPIO18']]),
      ...wire('r2k', [['一端', 'GPIO18'], ['另一端', 'GND']]),
      ...wire('buzzer', [['I/O 或 S', 'GPIO19'], ['VCC', '3V3'], ['GND', 'GND']])
    ],
    steps: [
      { title: '断电先接分压', detail: '拔 USB，先完成 Echo—1kΩ—GPIO18—2kΩ—GND，再接其余线路。', check: 'Echo 的 5V 信号绝不能直接进入 ESP32。' },
      { title: '验证测距', detail: '运行 main.py，用手在 10、20、30cm 处测试并看 Shell 距离。', check: '数值随距离大致变化，无回波时显示 -1。' },
      { title: '测试持续提醒', detail: '把手放在 NEAR_CM 内不足三秒再移开，然后持续放三秒以上。', check: '短暂经过不响，持续太近才短鸣。' },
      { title: '安装与调整', detail: '断电固定探头，避免朝向桌面或耳朵，按自家坐姿调整 NEAR_CM。', check: '坐直时不误报，探头不会被书本遮住。' }
    ],
    entry: 'hw/L05/main.py', params: [
      { name: 'NEAR_CM', label: '过近距离', default: 28, unit: 'cm' },
      { name: 'HOLD_MS', label: '持续提醒门槛', default: 3000, unit: 'ms' }
    ],
    codeExplain: explanation(
      ['无需额外库，入口保存为设备 main.py 后运行。', '先用已知距离检查读数，再改 NEAR_CM 和 HOLD_MS。', '每次接线调整都拔 USB，尤其不能拆 Echo 分压。'],
      [['10µs Trig 脉冲', '让模块发出一束超声波', '脉冲不符会让模块不启动测量'], ['time_pulse_us 与换算', '测回波时间并按往返路程换算厘米', '去掉除以 2 会把距离算成两倍'], ['near_since', '只有持续太近超过 HOLD_MS 才发声', '每次重置过早会永不提醒，不重置会反复提醒']],
      [['距离一直 -1', '检查 5V、Trig/GPIO5、Echo 分压到 GPIO18 和模块朝向'], ['TypeError 或 time_pulse_us 未定义', '确认从 machine 导入 time_pulse_us，并使用 MicroPython ESP32 固件'], ['蜂鸣器只响哒声', '模块可能是有源蜂鸣器，换无源带驱动模块']]
    ),
    phenomenon: ['Shell 持续打印距离，短暂靠近不会马上报警。', '距离小于阈值并持续三秒后短鸣，离开后计时复位。'],
    troubleshoot: troubleshooting([
      ['距离一直 -1', 'Echo 未接、供电不足或超时', '断电检查分压与 5V，再让探头朝向平整障碍物'],
      ['数值跳动很大', '探头斜对桌面、软物或墙', '调整角度，避开多反射位置'],
      ['一直提醒', 'NEAR_CM 大于正常坐姿距离', '按实测调小阈值，别堵住探头'],
      ['主板重启', '线路短路或蜂鸣器模块供电不当', '立即断电，逐根检查并使用带驱动模块']
    ]),
    evidenceNote: '提交分压接线特写和短时/持续靠近的对比视频，写出 NEAR_CM 与 HOLD_MS。', photos: 2, video: true,
    extension: ['加 OLED 显示距离与今日提醒次数。', '比较温度变化对声速测距的影响。'],
    noHardwarePath: '用声波往返图计算三个回波时间对应距离，并画出 Echo 1k/2k 分压图与持续三秒流程图；标注未实测。',
    parentNote: '家长重点复核 Echo 分压；探头不贴耳，提醒器只帮助观察坐姿，不能替代休息。'
  }),
  hardwareStage({
    id: 'hw_sense_3', chapterId: 'sense', title: '会喊渴的绿植', emoji: '🪴',
    summary: '实测土壤干湿值，用继电器开关独立供电的 5V 小水泵。',
    durationMin: 80, safety: 'medium', requires: ['hw_light_3'],
    parts: [ESP32, JUMPERS, {
      id: 'soil', name: '电容式土壤湿度传感器', qty: 1, keyword: '电容式土壤湿度传感器',
      substitute: '电阻式只能短期实验且更易腐蚀；须重新标定干湿方向'
    }, {
      id: 'relay', name: '1 路 5V 光耦继电器模块', qty: 1, keyword: '1路继电器模块 5V 光耦',
      substitute: '逻辑兼容的 5V 低压直流泵驱动模块；不得使用 220V 继电器或负载'
    }, {
      id: 'pump', name: '5V 微型潜水泵与硅胶管', qty: 1, keyword: '5V 微型水泵 静音',
      substitute: '同功率 5V 微型隔膜泵；核对电流并由家长判断电源是否足够'
    }, {
      id: 'supply', name: '独立 USB 5V 2A 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝；只共地，不把泵电流接到 ESP32 3V3'
    }, PAPER],
    wires: [
      ...wire('soil', [['VCC', '3V3'], ['GND', 'GND'], ['AOUT', 'GPIO34']]),
      ...wire('relay', [['IN', 'GPIO26', '示例按低电平触发'], ['VCC', '5V'], ['GND', 'GND', '与 ESP32 共地']]),
      ...wire('pump', [['正极', '继电器 COM', '继电器 NO 接独立 5V 正极'], ['负极', '独立 5V GND', '与 ESP32 共地，水与 USB 口分开']])
    ],
    steps: [
      { title: '断电与防水布置', detail: '家长在场，拔 USB；主板和电脑放托盘外，水杯先代替花盆，按表接线并固定软管。', check: '泵独立 5V、共地，水无法溅到主板。' },
      { title: '只接传感器标定', detail: '先不接泵，在空气和清水中分别记录 soil 值；探头仅按说明可浸部分接触水。', check: '确认自己的模块是否干土数值更大。' },
      { title: '水杯试泵', detail: '断电接回泵，运行 main.py，观察四秒抽水和随后停止，家长手不离开电源。', check: '软管方向正确，无漏水，主板不重启。' },
      { title: '限量观察', detail: '改阈值与 PUMP_MS 后每次只试一杯水，擦干再收工；本教学程序不作为无人值守系统。', check: '泵停止后电源可靠断开，花土没有积水。' }
    ],
    entry: 'hw/L06/main.py', params: [
      { name: 'DRY_LEVEL', label: '干土阈值', default: 2600 },
      { name: 'PUMP_MS', label: '单次抽水', default: 4000, unit: 'ms' },
      { name: 'WAIT_MS', label: '观察等待', default: 30000, unit: 'ms' }
    ],
    codeExplain: explanation(
      ['先只接土壤传感器运行入口，记录空气与清水读数以确定干湿方向。', '确认 DRY_LEVEL 后断电接泵，在水杯上测试，不直接浇花。', 'PUMP_MS 保持短时长；每次修改先观察停止是否可靠。'],
      [['soil ADC', '把探头模拟电压变成可比较的读数', '换探头或插入深度后必须重标定'], ['pump.value(1) 初始状态', '按低电平触发继电器先断开泵', '若模块触发极性不同，须查说明并先无负载测试'], ['PUMP_MS 与 WAIT_MS', '限制单次抽水并留出观察间隔', '抽水太久或等待太短会积水']],
      [['泵上电即转', '立即断电，核对继电器触发极性并确保初始化先写断开状态'], ['泵不转且 Shell 正常', '查独立 5V、共地、COM/NO 端子和 GPIO26'], ['土壤读数一直不变', '查 AOUT/GPIO34 与探头位置，不把代码阈值当接线修复']]
    ),
    phenomenon: ['干土读数超过阈值时泵转四秒，然后明确停止。', '湿土或低于阈值时泵保持关闭，Shell 持续打印土壤值。'],
    troubleshoot: troubleshooting([
      ['泵不转', '未共地、独立电源或 COM/NO 接错', '断电按表重接，先用万用表查继电器输出'],
      ['泵转但不出水', '方向反、管内空气或泵未浸水', '断电后按泵说明排空，固定进出水管'],
      ['ESP32 重启', '泵与主板抢电或电源不足', '立即停泵，使用独立 5V 并只共地'],
      ['土壤读数反向', '不同模块输出方向不同', '以空气和清水实测为准修改比较方向']
    ]),
    evidenceNote: '提交水杯试泵视频、干湿标定两项数值和防水布置照片，不把短时测试写成长期可靠。', photos: 2, video: true,
    extension: ['增加独立水位开关，缺水时禁止开泵。', '用 L18 的最小浇水间隔做长期记录。'],
    noHardwarePath: '画含独立供电、共地、COM/NO 的完整接线图，用练习数据判断何时开泵并写人工断电预案；不模拟真实浇湿结果。',
    parentNote: '家长必须全程在场；只用 5V 小泵，远离插排、电脑和 USB 口，漏水、发热、异味立即断电，禁止 220V 水泵。'
  }),
  hardwareStage({
    id: 'hw_sense_4', chapterId: 'sense', title: '会记账的厨房秤', emoji: '⚖️',
    summary: '读取 HX711，完成空秤与已知重量两点校准，再给显示做平均与去皮。',
    durationMin: 90, safety: 'medium', requires: ['hw_sense_1'],
    parts: [ESP32, JUMPERS, OLED, BUTTON, {
      id: 'hx711', name: 'HX711 模块与 5kg 称重传感器', qty: 1, keyword: 'HX711 称重传感器 5kg',
      priceRange: [15, 25], substitute: '同量程已接端子套件；颜色线序以卖家原理图为准，不凭颜色猜'
    }, PAPER],
    wires: [
      ...wire('hx711', [['VCC', '3V3', '保证数字输出不高于 3.3V'], ['GND', 'GND'], ['DT', 'GPIO16'], ['SCK', 'GPIO17'], ['E+/E-/A+/A-', 'HX711 对应端子', '按套件说明接线']]),
      ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]),
      ...wire('button', [['一端', 'GPIO27', '去皮'], ['另一端', 'GND']])
    ],
    steps: [
      { title: '断电固定与接线', detail: '拔 USB，按套件图接桥式传感器四线，固定底座，避免导线拉扯秤盘。', check: 'HX711 用 3V3，秤盘无侧向力，最大量程 5kg。' },
      { title: '读取空秤', detail: '复制驱动与入口，空秤稳定后记录 raw，把值填入 OFFSET 并重启。', check: '空秤接近 0g，但允许小漂移。' },
      { title: '已知重量校准', detail: '放 500g 已知物品记录 raw500，计算 SCALE=(raw500-OFFSET)/500 并填回。', check: 'SCALE 不为 0，单位始终是克。' },
      { title: '核对与去皮', detail: '用不同已知重量核对，再按 GPIO27 去皮；误差大就重新固定结构并校准。', check: '不宣称超过实际测量能力的精度。' }
    ],
    entry: 'hw/L07/main.py', files: ['hw/L07/lib/ssd1306.py'],
    params: [{ name: 'OFFSET', label: '空秤原始值', default: 0 }, { name: 'SCALE', label: '每克原始计数', default: 1.0 }, { name: 'SAMPLES', label: '平均次数', default: 8 }],
    codeExplain: explanation(
      ['复制 lib/ssd1306.py 和 main.py，先保持秤盘空载。', '把空秤 raw 填入 OFFSET，再用 500g 物品计算并填入 SCALE。', '两点校准后按去皮键；每次改结构都应重新校准。'],
      [['HX711.read()', '在 DT 就绪后移入 24 位并完成补码转换', '位数或补码处理错会得到极端读数'], ['OFFSET 与 SCALE', '把原始计数映射为克', 'SCALE 为 0 会报错，算错会成比例偏差'], ['average_raw() 与 tare', '多次平均减小抖动，按键重设当前零点', '平均次数太多会刷新慢，去皮不等于重新校准比例']],
      [['HX711 not ready', '检查 DT/GPIO16、3V3 和模块供电，程序会超时而不是永久卡住'], ['ValueError: SCALE must not be zero', '换稳定已知重量重算非零 SCALE'], ['重量成比例不对', '统一使用克，按 (raw500-OFFSET)/500 重算 SCALE']]
    ),
    phenomenon: ['空秤接近 0g，放已知重量后读数随负载增加。', '按去皮后当前负载被设为零点，OLED 每轮显示平均结果。'],
    troubleshoot: troubleshooting([
      ['一直极端值或 0', '桥式四线接错或接触不良', '断电按套件原理图重查 E+/E-/A+/A-'],
      ['读数漂移', '底座不稳、侧向力或电源波动', '固定结构、放松导线并稳定供电后重校准'],
      ['空秤负很多', 'OFFSET 未更新', '重新空秤取 raw 并去皮'],
      ['重量差固定倍数', 'SCALE 单位或计算错误', '统一克单位，用 500g 重算，不修改显示凑数']
    ]),
    evidenceNote: '提交 500g 与另一已知重量的读数照片及 OFFSET、SCALE 计算过程，误差如实记录。', photos: 2,
    extension: ['记录多种原料的重量表。', '比较平均次数与稳定时间的关系。'],
    noHardwarePath: '用两组明确标注为练习的 raw 数据计算 OFFSET/SCALE，画两点校准流程和称重结构草图；不生成虚假实测照片。',
    parentNote: '家长协助固定秤盘与校准；不超 5kg、不站上去、不湿手操作，本作品不用于贸易结算或医疗判断。'
  })
]
