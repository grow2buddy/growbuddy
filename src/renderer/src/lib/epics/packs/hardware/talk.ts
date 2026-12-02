import type { EpicStage } from '@shared/epic'
import {
  BREADBOARD, BUTTON, DHT22, ESP32, JUMPERS, LED, OLED, PAPER, RESISTOR_220, RING,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const talkStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_talk_1', chapterId: 'talk', title: '会认卡的签到台', emoji: '💳',
    summary: '用 RC522 只读取 UID，本地显示访客提示，配对后再由应用完成家长绑定。',
    durationMin: 80, safety: 'low', requires: ['hw_sense_1'],
    parts: [ESP32, JUMPERS, OLED, {
      id: 'rfid', name: 'RC522 模块与 Mifare 卡', qty: 1, keyword: 'RC522 射频模块 送卡',
      priceRange: [8, 15], substitute: '同 RC522 已焊排针套件；PN532 协议与驱动不同，不能照用本代码'
    }],
    wires: [
      ...wire('rfid', [['SDA/CS', 'GPIO5'], ['SCK', 'GPIO18'], ['MOSI', 'GPIO23'], ['MISO', 'GPIO19'], ['RST', 'GPIO27', '不占 OLED 的 GPIO22'], ['VCC', '3V3', '只能 3.3V'], ['GND', 'GND']]),
      ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB，RC522 只用 3.3V，按 SPI 五根信号线接线，再接入 OLED。', check: 'RST 用 GPIO27，天线附近没有金属。' },
      { title: '上传三个库与入口', detail: '复制 home.py、mfrc522.py、ssd1306.py 到 lib/，入口保存为 main.py。', check: '断网时也能运行并打印 CARD。' },
      { title: '离线读 UID', detail: '保持 TOKEN 为空，刷同一张卡三次，观察 UID 一致且只显示 GUEST。', check: '设备代码没有保存真实孩子姓名。' },
      { title: '家长配对绑定', detail: '需要联网时由家长填本机 home.py 并在应用绑定 UID，再刷卡核对应用记录。', check: '未配对只本地反馈，不伪造打卡成功。' }
    ],
    entry: 'hw/L08/main.py', files: ['hw/L08/lib/home.py', 'hw/L08/lib/mfrc522.py', 'hw/L08/lib/ssd1306.py'],
    codeExplain: explanation(
      ['先复制三个 lib 文件，再复制 main.py；WiFi/token 可先留空走离线模式。', '刷卡后在 Shell 记录十六进制 UID，由家长在应用绑定，不把姓名写进设备。', '联网失败时本地读卡继续，重新配对后才更新 TOKEN。'],
      [['SPI 与 MFRC522', '通过 SCK/MOSI/MISO/CS 与读卡器通信', '线序错会读不到卡，RST 不应占 OLED 引脚'], ['request() 与 anticoll()', '寻卡并只读取 UID 和校验字节', '本课不读写卡内数据块'], ['NAMES 与 home.post', '离线只给通用反馈，联网仅上报 UID', '设备不存真实身份，token 错误会返回未发送']],
      [['ImportError: mfrc522', '把完整 mfrc522.py 放入 lib/ 并检查大小写'], ['读不到卡或返回 ERR', '确认 RC522 为 3.3V，重查 SPI、RST，卡片贴近且远离金属'], ['posted 失败或 401', '由家长重新配对，检查桥地址、token、电脑时间与防火墙']]
    ),
    phenomenon: ['同一张卡每次显示相同 UID，离线时显示 GUEST。', '完成家长绑定和配对后，应用才能把 UID 映射为一次真实打卡。'],
    troubleshoot: troubleshooting([
      ['完全读不到卡', '接成 5V、SPI 线序错或卡片不兼容', '立即断电，改 3.3V 并逐线核对'],
      ['UID 不稳定', '天线受金属干扰或读数失败', '远离金属，贴紧卡片，只接受校验通过的数据'],
      ['OLED 不亮', 'I2C 接线或地址错误', '重查 GPIO22/21 和 3V3，运行 I2C 扫描'],
      ['应用没记录', '未配对、未绑定或电脑离线', '先看本地 UID，再由家长检查桥与绑定，不重复刷卡刷记录']
    ]),
    evidenceNote: '提交读卡 UID、本地屏显和应用绑定后记录的组合证据，截图遮住 token 与真实姓名。', photos: 2, video: true,
    extension: ['给卡片起不含真实姓名的昵称。', '增加签退状态并讨论重复刷卡去抖。'],
    noHardwarePath: '用虚拟卡片字符串练习 SPI 引脚标注、UID 去重和家长绑定流程，设备在线状态标为未连接。',
    parentNote: 'UID 绑定只能由家长操作；RC522 只能 3.3V，卡号不当密码，也不把本签到台用于真实门锁。'
  }),
  hardwareStage({
    id: 'hw_talk_2', chapterId: 'talk', title: '会学习的万能遥控', emoji: '📺',
    summary: '用完整 NEC 收发代码学习一帧电视遥控信号，再按本地按钮回放。',
    durationMin: 90, safety: 'medium', prerequisites: { all: ['hw_light_1', 'hw_sense_1'] },
    parts: [ESP32, JUMPERS, BUTTON, {
      id: 'irrx', name: 'VS1838B 红外接收头', qty: 1, keyword: 'VS1838B 红外接收',
      substitute: '同频率 38kHz 一体接收头；三脚顺序以器件数据手册为准'
    }, {
      id: 'irtx', name: '带三极管驱动的红外发射模块', qty: 1, keyword: '红外发射模块 带驱动',
      substitute: '带限流与驱动的 38kHz 红外模块；不可把裸红外 LED 直接接 GPIO'
    }],
    wires: [
      ...wire('irrx', [['OUT', 'GPIO15'], ['VCC', '3V3'], ['GND', 'GND', '引脚顺序以丝印为准']]),
      ...wire('irtx', [['SIG', 'GPIO4'], ['VCC', '5V'], ['GND', 'GND']]),
      ...wire('button', [['一端', 'GPIO27'], ['另一端', 'GND']])
    ],
    steps: [
      { title: '断电接线', detail: '家长在场，拔 USB，按接收头数据手册和模块丝印接线，发射头不近距离对人眼。', check: '发射模块带驱动，电源共地，没有拆电视。' },
      { title: '上传 NEC 库与入口', detail: '复制 nec.py 到 lib/，main.py 到根目录，运行看到 ready。', check: '不安装来源不明的遥控库。' },
      { title: '学习一帧', detail: '电视遥控对准接收头按一次电源键，看到 learned 的地址与命令。', check: '只记录十六进制码，不记录家庭信息。' },
      { title: '一米内回放', detail: '装置发射头在一米内对准自家电视，按装置键一次；无效先确认协议而非连续狂按。', check: '不同按键能学到不同码，非 NEC 遥控可放弃彩蛋。' }
    ],
    entry: 'hw/L09/main.py', files: ['hw/L09/lib/nec.py'], params: [{ name: 'RX_PIN', label: '接收脚', default: 15 }, { name: 'TX_PIN', label: '发射脚', default: 4 }],
    codeExplain: explanation(
      ['复制 lib/nec.py 和 main.py，使用带驱动的红外发射模块。', '先学码并看到 learned，再按本地键发送；不用时断电。', '本示例仅支持 NEC 常见帧，其他协议不反复尝试控制家电。'],
      [['NECReceiver.receive()', '测量 9ms 引导脉冲和 32 位脉宽并校验命令反码', '协议或时序不符返回 None，不猜命令'], ['NECTransmitter', '用 38kHz PWM 生成载波和 NEC 高低电平时序', '裸 LED 驱动不足且可能超 GPIO 电流'], ['learned 与按键块', '只在成功学习后回放并等待松手', '删去等待会连续发送并反复切换电视']],
      [['学不到 learned', '核对接收头 OUT/GPIO15 和 3V3，缩短距离并确认遥控确为 NEC'], ['ImportError: nec', '把完整 nec.py 放到设备 lib/nec.py'], ['学到码但电视无响应', '一米内对准自家电视，查发射模块 5V 与共地；非 NEC 就停止']]
    ),
    phenomenon: ['学习成功时 Shell 打印一帧地址与命令。', '按本地键只回放已学习的一帧，未学习时提示 learn a code first。'],
    troubleshoot: troubleshooting([
      ['学不到码', '接收头脚序、方向或协议不符', '断电按手册重查，再确认是 NEC，不硬改码猜电视'],
      ['学到但发不出', '发射头方向、5V 或共地问题', '一米内对准并重查带驱动模块'],
      ['电视响应多次', '按键连发', '保留去抖、等待松手与 400ms 间隔'],
      ['环境光下误读', '杂散脉冲被当成帧', '代码校验失败会丢弃，避开强光再学习']
    ]),
    evidenceNote: '提交 learned 日志与一次受控回放视频，画面不含电视账号或家庭隐私。', photos: 1, video: true,
    extension: ['把电源码存入本地 codes.py，完成隐藏支线。', '画出 NEC 引导码与 0/1 脉宽。'],
    noHardwarePath: '根据给定 NEC 波形图标出引导、地址、命令与反码，设计只在家长确认后发送的流程；不声称控制了电视。',
    parentNote: '家长全程陪同，只操作自家电视；红外不可见但不要近距离直视发射头，不拆电视、不试陌生协议。'
  }),
  hardwareStage({
    id: 'hw_talk_3', chapterId: 'talk', title: '会举手的小信箱', emoji: '📫',
    summary: '磁簧检测信箱状态，SG90 只在变化时转旗，避免重复输出和堵转。',
    durationMin: 70, safety: 'medium', requires: ['hw_light_2'],
    parts: [ESP32, JUMPERS, {
      id: 'servo', name: 'SG90 舵机', qty: 1, keyword: 'SG90 舵机 9g',
      priceRange: [8, 12], substitute: '同脉宽小舵机；独立电源与角度必须重新测试'
    }, {
      id: 'reed', name: '磁簧开关模块与磁铁', qty: 1, keyword: '磁簧开关模块 干簧管',
      substitute: '干簧管加 10kΩ 上拉；确认常开/常闭后调整判断电平'
    }, {
      id: 'supply', name: '舵机独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝；与 ESP32 共地但不从 3V3 给舵机供电'
    }, PAPER],
    wires: [
      ...wire('servo', [['橙线信号', 'GPIO13'], ['红线电源', '独立 5V 正极'], ['棕线地', 'GND', '与 ESP32 共地']]),
      ...wire('reed', [['OUT', 'GPIO4'], ['VCC', '3V3'], ['GND', 'GND', '示例按磁铁靠近低电平']])
    ],
    steps: [
      { title: '断电空载接线', detail: '拔 USB，舵机先不装旗子，独立 5V 与共地接好，纸盒裁切由家长处理。', check: '红线绝不接 3V3，传动没有卡住的地方。' },
      { title: '空载测试角度', detail: '运行 main.py，移动磁铁观察 0°/90°，若抖动或重启立即断电。', check: '舵机不持续嗡嗡堵转。' },
      { title: '调整方向', detail: '按模块实际极性调整 closed 判断，微调 UP_ANGLE 和 DOWN_ANGLE。', check: '角度始终在 0–180，旗子不撞盒壁。' },
      { title: '装旗与十次测试', detail: '断电固定纸旗和磁簧，连续开关十次，测试后停止 PWM 输出以减少抖动。', check: '每次只在状态变化时动作，主板不重启。' }
    ],
    entry: 'hw/L10/main.py', params: [{ name: 'UP_ANGLE', label: '举旗角度', default: 90, unit: '°' }, { name: 'DOWN_ANGLE', label: '落旗角度', default: 0, unit: '°' }],
    codeExplain: explanation(
      ['舵机先空载，复制 main.py 后移动磁铁测试。', '只调 UP_ANGLE/DOWN_ANGLE，范围必须 0–180。', '若磁簧逻辑相反，修改 closed 的电平判断而不是用手强转舵机。'],
      [['50Hz PWM 与 angle()', '把角度转换为约 0.5–2.5ms 脉宽', '不同舵机需小范围校准，超范围主动报错'], ['closed != last_state', '只在磁铁状态变化时发送一次动作', '删掉会每 100ms 重复驱动'], ['servo.duty(0)', '转动等待后停止持续脉冲以减少抖动', '某些舵机停止保持力，结构不能依赖它悬空承重']],
      [['ValueError: servo angle', '把角度限制在 0–180，并检查参数是否写了小数单位错误'], ['舵机抖动或主板重启', '立即断电，改独立 5V 并共地，排除堵转'], ['旗子方向相反', '核对磁簧常开/常闭，调整 closed 判断和两个角度']]
    ),
    phenomenon: ['磁铁靠近或移开时，旗子按设定方向各动作一次。', '静止时不重复发角度，空载测试无持续堵转声。'],
    troubleshoot: troubleshooting([
      ['舵机不动', '独立 5V、共地或信号线错误', '断电查棕线共地和 GPIO13，先空载测试'],
      ['抖动或重启', '从 3V3 取电或机械堵转', '改独立 5V，释放机构并减小角度'],
      ['一直举着', '磁簧触发电平理解相反', '打印 reed.value() 后调整判断'],
      ['纸旗卡住', '转轴或盒壁干涉', '断电手查结构，扩大孔位而非加电流']
    ]),
    evidenceNote: '提交开关信箱与旗子动作的视频，并记录独立供电和最终两个角度。', photos: 1, video: true,
    extension: ['增加开箱次数记录。', '研究 duty(0) 后保持力变化的机械原因。'],
    noHardwarePath: '用纸旗模型和舵机脉宽表设计 0°/90° 动作，画独立供电共地图并列出十次检查表；标注未实机。',
    parentNote: '家长陪同并处理纸盒裁切；舵机独立 5V，禁止堵转或用手强扭，异常发热立即断电。'
  }),
  hardwareStage({
    id: 'hw_talk_4', chapterId: 'talk', title: '会安静挑战的噪音灯', emoji: '🚦',
    summary: '读取声音模块 AO 峰值，以绿黄红三档提示环境变化，但不冒充分贝仪。',
    durationMin: 70, safety: 'low', prerequisites: { all: ['hw_light_2', 'hw_sense_1'] },
    parts: [ESP32, JUMPERS, RING, {
      id: 'mic', name: '带 AO 的声音传感器模块', qty: 1, keyword: '声音传感器模块 AO',
      substitute: '带模拟输出声音模块；只有 DO 的模块不能得到本课连续峰值'
    }, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝；与 ESP32 共地并限制灯环亮度'
    }],
    wires: [
      ...wire('mic', [['VCC', '3V3'], ['GND', 'GND'], ['AO', 'GPIO34', '必须模拟输出 AO']]),
      ...wire('ring', [['DIN', 'GPIO4', '按灯环箭头方向接输入端'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB，声音模块接 AO，灯环按箭头接 DIN 并使用独立 5V 共地。', check: '没有把灯带从 3V3 取电。' },
      { title: '测三种峰值', detail: '运行 main.py，分别记录安静、普通说话和较大声音的 peak，不需要故意喊叫。', check: '明白 peak 是相对数值，不是分贝。' },
      { title: '校准阈值', detail: '按记录调 QUIET_LEVEL 与 LOUD_LEVEL，保持安静小于说话、说话小于较大声音。', check: '三种环境对应绿黄红，临界时可有波动。' },
      { title: '安静观察', detail: '把灯环亮度保持较低，玩 60 秒安静观察并用外部计时器记录，不要求大喊测试。', check: '装置只作提示，不评价或羞辱孩子。' }
    ],
    entry: 'hw/L11/main.py', params: [{ name: 'QUIET_LEVEL', label: '安静阈值', default: 1800 }, { name: 'LOUD_LEVEL', label: '较响阈值', default: 3000 }],
    codeExplain: explanation(
      ['neopixel 为 ESP32 MicroPython 内置，入口可直接运行。', '先记录三种环境的 peak，再校准 QUIET_LEVEL/LOUD_LEVEL。', '测试不需大喊；灯环不亮先查 DIN 方向、独立 5V 与共地。'],
      [['peak_reading()', '30 次采样取最大值以捕捉短声音', '采样窗口变化会影响响应与阈值'], ['两个阈值分支', '把相对峰值分为绿黄红三档', '阈值过低会一直红，不能解释为真实分贝'], ['fill(color)', '把同一低亮度 RGB 写入 12 颗灯', '增大颜色值会增加刺眼程度和 5V 电流']],
      [['ImportError: neopixel', '使用带 neopixel 的官方 ESP32 MicroPython 固件，不上传同名自制空文件'], ['声音变化灯不变', '确认接 AO 到 GPIO34，不是 DO；查看 peak 是否变化'], ['灯不亮或乱色', '查 DIN 箭头、独立 5V、共地并缩短数据线']]
    ),
    phenomenon: ['安静、说话和较响声音分别显示低亮度绿、黄、红。', 'Shell 的 peak 随声音变化，但它只代表本模块的相对读数。'],
    troubleshoot: troubleshooting([
      ['灯环不亮', 'DIN 接成 DOUT、5V 不足或未共地', '断电按箭头重接 DIN，独立 5V 并共地'],
      ['一直红色', '阈值低于房间底噪或 AO 接错', '重测安静 peak 并提高两档阈值'],
      ['颜色乱闪', '数据线太长或电源不稳', '缩短线、稳定 5V，必要时按模块建议加电平转换'],
      ['数值很像但颜色不符合预期', '不同房间和模块偏差', '按当前环境重新校准，不与别人数值直接比较']
    ]),
    evidenceNote: '提交三种相对声音对应颜色的视频和一份阈值记录，说明 peak 不等于分贝。', photos: 1, video: true,
    extension: ['设计不惩罚孩子的安静 60 秒计时。', '比较不同采样窗口的峰值变化。'],
    noHardwarePath: '用三组练习 peak 数据设计阈值与颜色规则，画 AO 与灯环独立供电图；明确没有采集真实声音。',
    parentNote: '家长帮助把活动定位为环境观察，不鼓励大喊或用颜色羞辱孩子；灯环独立 5V 且避免直视。'
  })
]
