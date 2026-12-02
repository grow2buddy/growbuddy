import type { EpicStage } from '@shared/epic'
import {
  BREADBOARD, BUTTON, DHT22, ESP32, JUMPERS, LED, OLED, PAPER, RESISTOR_220,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const lightStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_light_1', chapterId: 'light', title: '会呼吸的小夜灯', emoji: '💡',
    summary: '用旋钮改变 PWM 呼吸灯的亮度，做一个能放在床头的低压小灯。',
    durationMin: 40, safety: 'low',
    parts: [ESP32, BREADBOARD, JUMPERS, LED, RESISTOR_220, {
      id: 'pot', name: '10kΩ 旋转电位器', qty: 1, keyword: '10k 电位器 旋转',
      substitute: '同封装 5kΩ–50kΩ 电位器；两端仍接 3V3/GND，中间脚接 ADC'
    }, PAPER],
    wires: [
      ...wire('led', [['长脚（正极）', 'GPIO25', '中间串 220Ω 电阻'], ['短脚（负极）', 'GND']]),
      ...wire('r220', [['任一端', 'GPIO25'], ['另一端', 'LED 长脚', '断电后沿导线逐段检查']]),
      ...wire('pot', [['中间脚', 'GPIO34', 'GPIO34 仅输入'], ['一侧脚', '3V3'], ['另一侧脚', 'GND', '两侧对调只会反转旋钮方向']])
    ],
    steps: [
      { title: '断电接线', detail: '拔掉 USB，按表接 LED、限流电阻和电位器；先确认 LED 没有直接跨接电源。', check: '长脚经电阻到 GPIO25，短脚到 GND。' },
      { title: '运行并校准', detail: '上传完整 main.py，慢慢转动旋钮，观察最亮值改变而呼吸节奏不变。', check: '灯平滑变亮再变暗，没有快速闪烁。' },
      { title: '比较参数', detail: '把 SPEED_MS 从 6 改成 20，记录呼吸快慢，再改回喜欢的值。', check: '能说出 SPEED_MS 控制节奏而不是亮度。' },
      { title: '断电装壳', detail: '再次拔 USB，用纸盒与柔光纸做灯罩，保留散热孔和可拆接线。', check: '纸盒不压线，之后仍能拆开维修。' }
    ],
    entry: 'hw/L01/main.py', params: [
      { name: 'LED_PIN', label: 'LED 信号脚', default: 25 },
      { name: 'POT_PIN', label: '旋钮 ADC 脚', default: 34 },
      { name: 'SPEED_MS', label: '每步停留', default: 6, unit: 'ms' }
    ],
    codeExplain: explanation(
      ['无需额外库，把入口文件保存为设备根目录 main.py。', '在 Thonny 运行后转旋钮；按 Ctrl+C 停止循环。', '只改顶部参数，换 GPIO 时必须断电同步改线。'],
      [['PWM(Pin(25), freq=1000)', '用快速开关形成不同平均亮度', '频率过低会看到闪烁'], ['ADC 与 ATTN_11DB', '把旋钮的 0–3.3V 电压读成数值', '量程不合适会让读数过早顶格'], ['breathe(peak)', '两个循环逐渐加亮、减亮', '改步长 8 或 SPEED_MS 会改变平滑度与速度']],
      [['NameError: Pin is not defined', '补全第一行 machine 导入并重新运行'], ['灯只亮不灭', '检查 breathe 的两个 for 是否都在函数内且峰值大于 0'], ['ValueError 或占空比异常', '保持 peak 在 120–1020，别把 ADC 上限改成超出范围']]
    ),
    phenomenon: ['灯从暗到亮再到暗，循环平滑。', '旋钮改变最亮程度，不改变呼吸节奏。'],
    troubleshoot: troubleshooting([
      ['完全不亮', 'LED 极性反、线松或漏接电阻回路', '断电后长脚接电阻端，逐根压紧并复核 GPIO25'],
      ['一直最亮且旋钮无效', '电位器中间脚未接 ADC', '把中间脚接 GPIO34，两侧分别接 3V3 与 GND'],
      ['读数乱跳', '电位器两侧供电缺失或引脚悬空', '补齐 3V3/GND，换短线并重新插紧'],
      ['一闪后重启', '正负短路或 USB 供电异常', '立即拔电，排除短路后换合格 USB 电源']
    ]),
    evidenceNote: '提交亮灯成品照、清晰接线照，并写一句“旋钮改变了什么”。', photos: 2, video: true,
    extension: ['把光敏分压替换旋钮，预习 L03。', '比较 220Ω 与 1kΩ 下的最大亮度。'],
    noHardwarePath: '用纸画 GPIO25 限流回路和 GPIO34 分压图，在应用接线预习中排列线路并手绘 PWM 占空比波形；标注“未实机运行”。',
    parentNote: '家长先确认 LED 必须串限流电阻；只使用 USB 低压，发热或异味马上断电。'
  }),
  hardwareStage({
    id: 'hw_light_2', chapterId: 'light', title: '会唱歌的早餐铃', emoji: '🔔',
    summary: '用无源蜂鸣器播放旋律，练习按键去抖、长短按和三分钟计时。',
    durationMin: 45, safety: 'low', requires: ['hw_light_1'],
    parts: [ESP32, BREADBOARD, JUMPERS, BUTTON, {
      id: 'buzzer', name: '无源蜂鸣器模块', qty: 1, spec: '三针带驱动，I/O 或 S 输入',
      keyword: '无源蜂鸣器 模块 三针', priceRange: [3, 5], substitute: '无源蜂鸣器带三极管驱动模块；有源蜂鸣器不适用本 PWM 乐谱'
    }, PAPER],
    wires: [
      ...wire('buzzer', [['I/O 或 S', 'GPIO18'], ['VCC', '3V3'], ['GND', 'GND']]),
      ...wire('button', [['一端或 OUT', 'GPIO4'], ['另一端', 'GND', '裸按键由代码启用内部上拉']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB，核对模块写的是无源蜂鸣器，再按表接信号、电源和按键。', check: '没有把蜂鸣器接到 5V 信号脚。' },
      { title: '短按试听', detail: '上传 main.py 后短按，听完整七音旋律；把蜂鸣器放在桌面，不贴耳。', check: '每个音高不同，音与音之间有短暂停顿。' },
      { title: '测试长按', detail: '调试时把 TIMER_SECONDS 改成 5，长按两秒后松手，应连唱三遍。', check: '测试成功后再改回 180 秒。' },
      { title: '编写铃声', detail: '只改 SONG 中已有音名和时长，再做可拆纸盒外壳。', check: '每个音名都存在于 NOTES。' }
    ],
    entry: 'hw/L02/main.py', params: [
      { name: 'TIMER_SECONDS', label: '早餐计时', default: 180, unit: '秒' },
      { name: 'LONG_PRESS_MS', label: '长按门槛', default: 2000, unit: 'ms' }
    ],
    codeExplain: explanation(
      ['入口无需库，保存为设备 main.py 后运行。', '先把 TIMER_SECONDS 改为 5 测完整流程，再恢复 180。', '新增音符必须同时加入 NOTES；按键松开后才判断长短按。'],
      [['NOTES 与 SONG', '把音名映射为频率并排成乐谱', '改时长会改变节奏，未知音名会报 KeyError'], ['play()', '逐音设置 PWM 频率、占空比与停顿', 'duty 改小可降低音量'], ['ticks_ms 与 pressed()', '完成去抖、等待松手和长短按判断', '删去去抖会一次按键触发多次']],
      [['KeyError: C5', '检查 SONG 拼写并确保 NOTES 含该音名'], ['按一次响多次', '保留 25ms 去抖和等待松手循环'], ['长按未进入计时', '按住至少两秒再松手，并检查 LONG_PRESS_MS 单位是毫秒']]
    ),
    phenomenon: ['短按播放一遍完整旋律。', '长按两秒松手，计时结束后连续播放三遍。'],
    troubleshoot: troubleshooting([
      ['只发出哒一声', '误用有源蜂鸣器', '换无源带驱动模块，不用提高 PWM 频率硬试'],
      ['音高不对', '音符频率表或连线有误', '使用 NOTES 中频率，信号接 GPIO18'],
      ['按键无反应', '裸按键未接 GND 或按键脚序错', '断电核对对角引脚，保持代码 PULL_UP'],
      ['计时不能取消', '本关采用阻塞式 time.sleep', '这是已知限制；拓展时改成 ticks_ms 状态机']
    ]),
    evidenceNote: '提交按键到发声的视频、接线照，并注明测试时 TIMER_SECONDS 的值。', photos: 1, video: true,
    extension: ['制作三首歌与切歌键，对应支线电子音乐盒。', '把阻塞计时改成可取消状态机。'],
    noHardwarePath: '在纸上列音名、频率和毫秒，用应用音符预习排出七音旋律并标出长短按流程；不声称真实蜂鸣器已响。',
    parentNote: '家长协助辨认同外观的有源/无源蜂鸣器；音量以舒适为准，不贴耳试听。'
  }),
  hardwareStage({
    id: 'hw_light_3', chapterId: 'light', title: '会自己亮的走廊灯', emoji: '🌙',
    summary: '搭建光敏分压，实测开灯与关灯阈值，用回差避免黄昏闪烁。',
    durationMin: 50, safety: 'low', requires: ['hw_light_1'],
    parts: [ESP32, BREADBOARD, JUMPERS, LED, RESISTOR_220, {
      id: 'ldr', name: 'GL5528 光敏电阻', qty: 1, keyword: '光敏电阻 GL5528',
      substitute: '同类光敏电阻；必须重新测明暗读数，不能照抄阈值'
    }, {
      id: 'r10k', name: '10kΩ 固定电阻', qty: 1, keyword: '10k 电阻',
      substitute: '4.7kΩ–22kΩ；改变分压后重新校准 ON/OFF_LEVEL'
    }, PAPER],
    wires: [
      ...wire('ldr', [['一端', '3V3'], ['另一端', 'GPIO34', '此节点同时接 10kΩ 到 GND']]),
      ...wire('r10k', [['一端', 'GPIO34'], ['另一端', 'GND']]),
      ...wire('led', [['长脚', 'GPIO25', '串 220Ω'], ['短脚', 'GND']]),
      ...wire('r220', [['一端', 'GPIO25'], ['另一端', 'LED 长脚']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB，搭好光敏与 10kΩ 分压，再接带限流电阻的 LED。', check: 'GPIO34 接分压中点，不是直接接 3V3。' },
      { title: '记录明暗读数', detail: '运行代码，分别记录室内亮光与遮住传感器时的 light 数值。', check: '至少记录三组稳定数值。' },
      { title: '设置回差', detail: '按实测调 ON_LEVEL 与 OFF_LEVEL，保持 OFF_LEVEL 更大且两者有合理间隔。', check: '遮住亮灯，移开灭灯，临界光下不快速闪。' },
      { title: '安全安装', detail: '断电后固定在不妨碍走路的低压展示位置，不用它替代楼梯主照明。', check: '线缆不形成绊脚风险。' }
    ],
    entry: 'hw/L03/main.py', params: [
      { name: 'ON_LEVEL', label: '变暗开灯阈值', default: 600 },
      { name: 'OFF_LEVEL', label: '变亮关灯阈值', default: 900 },
      { name: 'SAMPLE_MS', label: '采样间隔', default: 100, unit: 'ms' }
    ],
    codeExplain: explanation(
      ['先运行完整 main.py，用 Shell 的 light 读数做现场校准。', 'ON_LEVEL 必须低于 OFF_LEVEL，否则程序会主动报错。', '每次只改一个阈值，测试遮光与亮光两种状态。'],
      [['ldr 与 r10k 分压', '把光敏阻值变化转成 ADC 电压', '更换电阻会改变读数范围，必须重校准'], ['is_on 状态', '记住灯当前是否点亮以形成回差', '删掉状态会让临界光下频繁切换'], ['两个阈值分支', '暗过 ON_LEVEL 开，亮过 OFF_LEVEL 关', '阈值太接近会抖动，方向设反会昼夜相反']],
      [['ValueError: ON_LEVEL must be lower', '调低 ON_LEVEL 或调高 OFF_LEVEL，保留回差'], ['读数恒为 0 或 4095', '检查分压中点、3V3 与 GND，排除 GPIO34 悬空'], ['NameError: ADC', '补全 from machine import ADC, Pin']]
    ),
    phenomenon: ['遮住光敏电阻约一秒内亮灯，恢复光照后灭灯。', '在开与关的临界亮度附近，灯不会快速反复闪。'],
    troubleshoot: troubleshooting([
      ['数值一直不变', '分压接错或 GPIO34 悬空', '按 3V3—光敏—GPIO34—10kΩ—GND 重查'],
      ['白天也亮', 'ON_LEVEL 不适合现场', '记录实测值并调低开灯阈值'],
      ['黄昏闪烁', '回差太小或阈值顺序错', '增大 OFF_LEVEL 与 ON_LEVEL 的间隔'],
      ['LED 不亮但读数正常', 'LED 极性或限流回路错误', '断电检查长脚经 220Ω 到 GPIO25']
    ]),
    evidenceNote: '提交遮光到亮灯、见光到灭灯的视频，并附一组明暗 ADC 记录。', photos: 1, video: true,
    extension: ['加入 PIR，只在有人且天黑时亮。', '比较不同固定电阻对分压范围的影响。'],
    noHardwarePath: '画出分压电路，假设三组明暗 ADC 数据计算两个阈值并画回差状态图；明确数据是练习值而非实测。',
    parentNote: '家长选择不妨碍通行的位置；装置只做学习展示，不承担楼梯或夜间必需照明。'
  })
]
