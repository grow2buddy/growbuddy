import type { EpicStage } from '@shared/epic'
import {
  BREADBOARD, BUTTON, ESP32, JUMPERS, LED, OLED, RESISTOR_220, RING,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const optionalStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_opt_dice', chapterId: 'light', title: '电子骰子', emoji: '🎲', optional: true,
    summary: '六颗各带限流电阻的 LED，按键闪动后定格 1–6 点。',
    durationMin: 45, safety: 'low', requires: ['hw_light_1'],
    parts: [ESP32, BREADBOARD, JUMPERS, BUTTON, { ...LED, qty: 6 }, { ...RESISTOR_220, qty: 6 }],
    wires: [
      ...wire('led', [['第 1–6 颗长脚', 'GPIO13/14/25/26/27/32', '每颗各串一个 220Ω'], ['全部短脚', 'GND']]),
      ...wire('r220', [['六个独立电阻', '各 GPIO 到对应 LED 长脚', '不能六灯共用一个电阻']]),
      ...wire('button', [['一端', 'GPIO4'], ['另一端', 'GND']])
    ],
    steps: [
      { title: '断电接六路 LED', detail: '拔 USB，每颗 LED 独立串 220Ω，逐路核对正负与 GPIO。', check: '六颗灯没有共用限流电阻。' },
      { title: '运行掷骰', detail: '上传 main.py，按一次观察八次闪动后定格，Shell 打印最终点数。', check: '最终亮点数量与 dice 数字一致。' },
      { title: '检查防连发', detail: '按住按键再松开，确认只完成一次掷骰，重复十次记录点数。', check: '数字可重复是随机现象，不要求每轮都不同。' }
    ],
    entry: 'hw/opt_dice/main.py', params: [{ name: 'ROLL_FLASHES', label: '闪动次数', default: 8 }],
    codeExplain: explanation(
      ['入口无额外库，保存为 main.py 后运行。', '按一次观察动画与 Shell 点数，按住不会连续触发。', '改 ROLL_FLASHES 只改变动画次数，不改变随机范围。'],
      [['LED_PINS 列表', '一次创建六路输出并按索引控制', '改引脚必须同步断电改线'], ['random.randint(1, 6)', '每次生成包含 1 和 6 的整数点数', '相同点数连续出现仍是正常随机'], ['show_number 与等松手', '按数量点亮并在一次按键后等待释放', '删等松手会一次按住反复掷骰']],
      [['某颗灯不亮', '断电检查该路 GPIO、独立电阻和 LED 极性'], ['NameError: random', '补全 import random 后重新运行'], ['按一次连掷多次', '恢复 30ms 去抖和等待松手循环']]
    ),
    phenomenon: ['按键后灯闪动八轮，再定格 1–6 颗。', 'Shell 点数与亮点数一致，一次按键只掷一次。'],
    troubleshoot: troubleshooting([
      ['某颗不亮', '该路 LED 极性、电阻或 GPIO 错', '断电逐路检查并单独测试'],
      ['点数与灯数不符', 'show_number 索引或接线顺序改变', '按 LED_PINS 顺序重排，不改显示凑数'],
      ['按键连发', '未去抖或未等松手', '恢复 30ms 去抖和释放循环'],
      ['连续同点数', '随机允许重复', '多记录几轮，不强行禁止重复']
    ]),
    evidenceNote: '提交一次完整掷骰视频与六路限流接线照，记录最终点数。', photos: 2, video: true,
    extension: ['用两组灯做双骰加法。', '统计 60 次点数并画频数表。'],
    noHardwarePath: '画六路独立限流引脚表，用纸卡模拟一次随机过程并说明随机可重复；不声称实体随机数验证。',
    parentNote: '家长帮助逐路核对限流电阻；随机结果只用于游戏，不用于惩罚或排名。'
  }),
  hardwareStage({
    id: 'hw_opt_music', chapterId: 'light', title: '三首歌的音乐盒', emoji: '🎵', optional: true,
    summary: '用两个按键分别切歌与播放，取模让三首旋律循环选择。',
    durationMin: 50, safety: 'low', requires: ['hw_light_2'],
    parts: [ESP32, BREADBOARD, JUMPERS, { ...BUTTON, qty: 2, id: 'buttons', name: '播放与切歌按键' }, {
      id: 'buzzer', name: '无源蜂鸣器模块', qty: 1, keyword: '无源蜂鸣器 模块 三针',
      substitute: '带驱动无源蜂鸣器；有源蜂鸣器不能播放本乐谱频率'
    }],
    wires: [...wire('buzzer', [['I/O 或 S', 'GPIO18'], ['VCC', '3V3'], ['GND', 'GND']]), ...wire('buttons', [['播放键', 'GPIO4 到 GND'], ['切歌键', 'GPIO27 到 GND']])],
    steps: [
      { title: '断电接双键', detail: '拔 USB，接无源蜂鸣器和两个独立按键，标签写播放与切歌。', check: 'GPIO4 与 GPIO27 没有短接。' },
      { title: '运行三首切换', detail: '上传 main.py，按切歌键观察 song 1/2/3 循环，再按播放键。', check: '每首旋律不同，切歌本身不发声。' },
      { title: '修改一首旋律', detail: '只使用 NOTES 中音名修改一首歌，测完后不贴耳试听。', check: '取模索引始终在 0–2。' }
    ],
    entry: 'hw/opt_music/main.py',
    codeExplain: explanation(
      ['无需额外库，上传 main.py 后先按切歌再按播放。', '两键分别去抖并等松手，index 以 0 表示第一首。', '修改 SONGS 时保留三首列表结构并使用 NOTES 中音名。'],
      [['SONGS 嵌套列表', '保存三首各自的音名与毫秒序列', '新增歌曲后取模会自动使用新长度'], ['(index+1)%len(SONGS)', '到最后一首后回到第一首', '去掉取模会索引越界'], ['pressed(pin)', '两个按键复用同一去抖与等松手函数', '忽略返回值会造成未稳定时触发']],
      [['KeyError 音名', '把新音符加入 NOTES 或改用已有音名'], ['切歌后不播放', '确认播放键接 GPIO4，并观察 song 索引为 1–3 的显示值减一'], ['两键互相误触', '重查 GPIO4/GPIO27 独立接线和各自等松手']]
    ),
    phenomenon: ['切歌键让编号 1→2→3→1，播放键只播放当前旋律。', '一次按键只执行一次，Shell 能追踪当前歌曲。'],
    troubleshoot: troubleshooting([
      ['只响哒声', '使用有源蜂鸣器', '更换无源带驱动模块'],
      ['切歌不循环', '取模被删除或索引初值错', '恢复 % len(SONGS)，索引从 0 开始'],
      ['播放旋律缺音', '音名未定义或松接线', '查 NOTES 和 GPIO18，逐个音符核对'],
      ['双键误触', '按键共线或触点抖动', '断电分开接线并保留去抖']
    ]),
    evidenceNote: '提交三首切换与播放的视频，附自己修改的一段乐谱。', photos: 1, video: true,
    extension: ['为每首歌画一张简谱卡。', '给切歌增加低亮 LED 编号。'],
    noHardwarePath: '整理三张乐谱卡并手算切歌索引序列，画双键去抖流程；不声称蜂鸣器实机播放。',
    parentNote: '家长协助辨认无源模块和控制音量；不把旋律音量作为比赛目标。'
  }),
  hardwareStage({
    id: 'hw_opt_level', chapterId: 'sense', title: '电子水平仪', emoji: '📐', optional: true,
    summary: '直接读取 MPU6050 三轴加速度，用四颗灯指示倾斜方向。',
    durationMin: 65, safety: 'low', prerequisites: { all: ['hw_sense_1', 'hw_sense_2', 'hw_sense_3', 'hw_sense_4'] },
    parts: [ESP32, JUMPERS, { ...LED, qty: 4 }, { ...RESISTOR_220, qty: 4 }, {
      id: 'mpu', name: 'MPU6050 模块', qty: 1, keyword: 'MPU6050 模块 已焊排针',
      substitute: '同地址 0x68 的 MPU6050；其他 IMU 寄存器不同，不能照用'
    }],
    wires: [...wire('mpu', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]), ...wire('led', [['四颗长脚各串 220Ω', 'GPIO25/26/27/32'], ['全部短脚', 'GND']]), ...wire('r220', [['四个独立电阻', '各 GPIO 到 LED 长脚']])],
    steps: [
      { title: '断电接线', detail: '拔 USB，MPU6050 用 3V3 接 I2C，四颗 LED 各自限流。', check: '启动打印能找到 0x68。' },
      { title: '运行并观察轴向', detail: '上传 main.py，缓慢向四个方向倾斜，记录 ax/ay 正负和对应灯。', check: '静止时只有重力读数，不把它当水平角真值。' },
      { title: '调整阈值', detail: '按模块方向调整 TILT_THRESHOLD，避免轻微手抖就换灯。', check: '方向反时调整映射，而不是把模块掰弯。' }
    ],
    entry: 'hw/opt_level/main.py', params: [{ name: 'TILT_THRESHOLD', label: '倾斜原始阈值', default: 2000 }],
    codeExplain: explanation(
      ['入口直接实现 MPU6050 寄存器读取，无需第三方库。', '启动先扫描 0x68 并退出睡眠，再缓慢倾斜记录 ax/ay。', '阈值是原始加速度计数，不是角度或厘米。'],
      [['i2c.writeto_mem(0x6B)', '唤醒 MPU6050 的电源管理寄存器', '地址不符会报找不到模块'], ['signed()', '把高低字节组成 16 位有符号加速度', '省略补码会让负方向变巨大正数'], ['四路阈值判断', '按 ax/ay 正负点亮方向灯', '阈值太小会抖动，太大不灵敏']],
      [['OSError: MPU6050 not found', '查 0x68、GPIO22/21、3V3/GND，AD0 状态可能改变地址'], ['读数全为负或巨大正值', '检查 signed() 补码与高低字节顺序'], ['方向灯反了', '按实测调整 LED 与轴向映射，不修改读数伪造方向']]
    ),
    phenomenon: ['向不同方向倾斜时对应 LED 点亮，Shell 打印三轴原始值。', '模块离线会明确报找不到，而不是显示假水平。'],
    troubleshoot: troubleshooting([
      ['I2C 找不到', '地址、SCL/SDA 或供电错误', '断电重查并扫描实际地址'],
      ['读数不变化', '模块未唤醒或型号不兼容', '确认是 MPU6050 且 0x6B 写入成功'],
      ['灯一直亮', '阈值过低或安装方向偏', '固定模块并提高阈值后重测'],
      ['某方向灯不亮', '该 LED 或映射错误', '单独检查 GPIO 与限流回路']
    ]),
    evidenceNote: '提交四方向视频和一组 ax/ay 记录，说明这是倾斜指示而非精密水平仪。', photos: 1, video: true,
    extension: ['把原始阈值换算成近似角度并验证。', '用四灯做端水慢走游戏。'],
    noHardwarePath: '根据四组练习轴向数据选择方向灯，画 I2C 与四路限流图，明确未采集真实加速度。',
    parentNote: '家长帮助固定模块；本作品不是安全调平工具，不用于家具承重或工程测量。'
  }),
  hardwareStage({
    id: 'hw_opt_color', chapterId: 'net', title: '颜色分拣灯', emoji: '🟥', optional: true,
    summary: '读取 TCS34725 相对 RGB 通道，以主色驱动低亮灯环并保留 unknown。',
    durationMin: 70, safety: 'low', prerequisites: { all: ['hw_net_1', 'hw_net_2', 'hw_net_3', 'hw_net_4'] },
    parts: [ESP32, JUMPERS, RING, {
      id: 'tcs', name: 'TCS34725 颜色传感器', qty: 1, keyword: 'TCS34725 颜色传感器',
      substitute: '同型号同地址模块；其他颜色传感器寄存器不同'
    }, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝，共地并保持低亮度'
    }],
    wires: [...wire('tcs', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]), ...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '共地']])],
    steps: [
      { title: '断电与遮光接线', detail: '拔 USB 接 I2C 和灯环，准备固定距离的色卡与简单遮光罩。', check: '传感器地址常见 0x29，灯环独立 5V。' },
      { title: '运行读取四通道', detail: '上传 main.py，分别放红绿蓝色卡，记录 r/g/b/clear。', check: '过暗或接近混合色时允许 unknown。' },
      { title: '比较相对颜色', detail: '改变环境光，观察归一化主色比绝对值更稳定，但仍可能误判。', check: '不把分类结果当精确色温或工业颜色检测。' }
    ],
    entry: 'hw/opt_color/main.py',
    codeExplain: explanation(
      ['入口直接实现 TCS34725 寄存器读取，无需额外库。', '固定色卡距离并记录 RGBC，再比较不同环境光。', 'unknown 是有效结果，不要为每张色卡强行输出颜色。'],
      [['enable 与时序寄存器', '打开传感器并设置积分时间', '积分时间改变会影响 clear 和灵敏度'], ['read_channels()', '一次读取 clear/red/green/blue 四个 16 位通道', '高低字节顺序错会产生异常值'], ['dominant()', '按总 RGB 归一化并检查主色差距', '去掉 unknown 会在暗处乱报颜色']],
      [['OSError: TCS34725 not found', '查 0x29、I2C 与 3V3，核对模块是否真为 TCS34725'], ['颜色总为 unknown', '增加均匀环境光、缩短色卡距离并检查 clear 是否高于 40'], ['颜色分类跳动', '固定遮光与距离，主色接近时保留 unknown 是合理结果']]
    ),
    phenomenon: ['红绿蓝色卡通常让灯环显示对应低亮颜色。', '暗处或主色不明显时关灯并输出 unknown，而非强行判断。'],
    troubleshoot: troubleshooting([
      ['I2C 无响应', '接线、地址或模块型号不符', '运行扫描并断电重查 GPIO22/21'],
      ['偏差很大', '环境光、距离或反光变化', '加遮光和固定距离，保持低亮补光一致'],
      ['灯环不亮但读数正常', 'DIN、5V 或共地错误', '断电重查灯环，unknown 时关灯属正常'],
      ['总是同一颜色', '通道读取顺序或色卡距离问题', '打印四通道并核对寄存器自动递增读取']
    ]),
    evidenceNote: '提交三色卡与 unknown 示例的视频和 RGBC 记录，误判也如实保留。', photos: 1, video: true,
    extension: ['统计不同光照下十次分类正确数。', '给 unknown 设计温和的重新放置提示。'],
    noHardwarePath: '用四组练习 RGBC 数据手算归一化主色，并决定何时 unknown；明确未做真实色卡识别。',
    parentNote: '家长帮助固定光线和色卡；结果只做游戏，不用于食品、医疗或安全颜色判断。'
  }),
  hardwareStage({
    id: 'hw_opt_temp', chapterId: 'net', title: '红外测温枪', emoji: '🌡️', optional: true,
    summary: '读取 MLX90614 物体表面温度，超限蜂鸣提醒并明确非医疗用途。',
    durationMin: 60, safety: 'medium', prerequisites: { all: ['hw_net_1', 'hw_net_2', 'hw_net_3', 'hw_net_4'] },
    parts: [ESP32, JUMPERS, OLED, {
      id: 'mlx', name: 'MLX90614 红外测温模块', qty: 1, keyword: 'MLX90614 模块 3.3V',
      substitute: '同寄存器与 3.3V 兼容模块；其他型号不可直接照用'
    }, {
      id: 'buzzer', name: '无源蜂鸣器模块', qty: 1, keyword: '无源蜂鸣器 模块 三针',
      substitute: '可省略蜂鸣器并删除提醒代码，保留 OLED 读数'
    }],
    wires: [...wire('mlx', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]), ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21', '与传感器共总线但地址不同']]), ...wire('buzzer', [['I/O', 'GPIO19'], ['VCC', '3V3'], ['GND', 'GND']])],
    steps: [
      { title: '断电接线与安全边界', detail: '家长在场，拔 USB 接共总线 OLED/MLX90614 与蜂鸣器；只测物体表面，不对眼睛或用于诊断。', check: '热液体先由家长固定，装置不接触水。' },
      { title: '运行常温物体测试', detail: '复制 ssd1306.py 与 main.py，在 2–5cm 对同一物体测数次，观察表面温度。', check: '不把它当人体核心温度或食品中心温度。' },
      { title: '提醒与误差观察', detail: '用安全温水杯由家长测试 ALERT_C，再改变距离比较读数。', check: '读数明显异常时停止，不通过修改显示掩盖。' }
    ],
    entry: 'hw/opt_temp/main.py', files: ['hw/opt_temp/lib/ssd1306.py'], params: [{ name: 'ALERT_C', label: '表面提醒阈值', default: 45, unit: '°C' }],
    codeExplain: explanation(
      ['复制 lib/ssd1306.py 与 main.py，先测室温安全物体。', '保持 2–5cm 与固定角度；超过 ALERT_C 只短鸣提醒。', '只测表面，热水或奶瓶实验由家长操作且装置不碰水。'],
      [['寄存器 0x07', '读取物体温度而不是环境温度', '发射率和距离会影响结果'], ['raw*0.02-273.15', '把原始开尔文计数换算为摄氏度', '换算错会产生固定偏差'], ['OLED 与蜂鸣分支', '显示表面温度并在超阈值短鸣', '提醒不是医疗或食品安全结论']],
      [['OSError: MLX90614 not found', '查 0x5A、I2C 和 3V3，确认 OLED 与传感器地址不同'], ['invalid temperature reading', '检查读回原始字节和接线，排除模块未就绪'], ['温度明显偏低', '缩短并固定距离、保持镜头清洁，仍异常就停止用作提醒']]
    ),
    phenomenon: ['OLED 显示物体表面温度，超过设定值时蜂鸣短响。', '距离或表面改变会影响读数，程序不声称医疗精度。'],
    troubleshoot: troubleshooting([
      ['两个 I2C 设备只显示一个', '地址、供电或线序问题', '分别扫描地址并缩短总线'],
      ['读数明显异常', '距离、发射率、视场或模块问题', '固定条件测试，异常时不用于安全判断'],
      ['蜂鸣器不响', '模块类型或 GPIO19 接线错误', '先查 OLED 读数，再查无源模块'],
      ['水温与预期不同', '测的是表面且受蒸汽影响', '家长移开蒸汽并只用接触式合格温度计复核']
    ]),
    evidenceNote: '提交安全常温物体测试和距离对比记录；不提交人体诊断或食品安全结论。', photos: 1, video: true,
    extension: ['比较不同表面材质的读数差异。', '画出表面温度与中心温度的区别。'],
    noHardwarePath: '用练习原始值完成开尔文到摄氏换算，画共总线引脚图和表面/中心温度差异卡；标未实测。',
    parentNote: '家长必须在场，热水与奶瓶由家长操作；只测物体表面，不用于人体诊断、食品中心温度或安全报警。'
  }),
  hardwareStage({
    id: 'hw_opt_cam', chapterId: 'net', title: '会拍照的门铃', emoji: '📷', optional: true,
    summary: '在带 camera 模块的 ESP32-CAM 固件上按键拍一张 JPEG，只存设备本机。',
    durationMin: 80, safety: 'medium', requires: ['hw_net_3'],
    parts: [{
      id: 'esp32cam', name: '带摄像头的 ESP32-CAM', qty: 1, keyword: 'ESP32-CAM 摄像头 已焊排针',
      substitute: '无 camera 模块支持的普通 ESP32 不适用；可改走无硬件隐私流程'
    }, BUTTON, JUMPERS, {
      id: 'supply', name: '稳定 5V 2A 供电与合适刷机工具', qty: 1, keyword: 'ESP32-CAM 5V 2A USB TTL',
      substitute: '按具体板载 USB 或官方下载器说明供电；不裸接锂电池'
    }],
    wires: [...wire('esp32cam', [['摄像头排线', '板载摄像头座', '断电轻扣排线，方向按板厂标记'], ['5V/GND', '稳定 5V/GND', '刷机与供电按板型说明']]), ...wire('button', [['一端', 'GPIO13'], ['另一端', 'GND', '外接按键，不触碰其他摄像头引脚']])],
    steps: [
      { title: '断电排线与隐私选位', detail: '家长在场断电插好排线，摄像头只拍自家作品台或门口，不拍邻居和卧室。', check: '使用稳定 5V，刷机 IO0 操作按板型说明且完成后断开。' },
      { title: '安装专用 MicroPython', detail: '确认固件明确提供 camera 模块，再上传 main.py；普通官方 ESP32 固件若没有该模块会明确报错。', check: '本入口不伪装兼容所有 ESP32-CAM 固件。' },
      { title: '拍一张本机照片', detail: '按一次按钮，看到 saved last-doorbell.jpg 和字节数；用 Thonny 下载到本机查看。', check: '无网络上传、无直播，第二次拍照也应释放相机后成功。' },
      { title: '收尾删除', detail: '家长检查照片背景，不需要时从设备和电脑删除，演示结束断电。', check: '证据不出现人脸特写或家庭地址。' }
    ],
    entry: 'hw/opt_cam/main.py',
    codeExplain: explanation(
      ['需要带 camera 模块的 ESP32-CAM MicroPython 构建，普通板不能强行运行。', '上传 main.py，按一次保存 last-doorbell.jpg，再用 Thonny 下载到本机。', '无网络上传和直播；不用时断电并删除无关照片。'],
      [['camera.init()', '按 JPEG/VGA 初始化相机', '固件无 camera 或排线错会初始化失败'], ['capture 与文件写入', '取得真实一帧 JPEG 并覆盖保存设备本机', '空间或内存不足会报错，不生成占位图片'], ['finally: camera.deinit()', '每次结束释放相机资源', '去掉后连续拍摄更容易内存不足']],
      [['ImportError: camera', '换用明确支持 ESP32-CAM camera 的 MicroPython 构建，不用空 camera.py 掩盖'], ['capture 返回空或花屏', '断电重查排线，使用稳定 5V 2A 并降低分辨率'], ['第二次拍照失败', '确认 finally 的 deinit 执行，删除不需要的旧图释放空间']]
    ),
    phenomenon: ['按一次保存真实 JPEG 并打印字节数，Thonny 可下载查看。', '不联网也能拍，设备没有云上传或远程直播行为。'],
    troubleshoot: troubleshooting([
      ['camera 导入失败', '当前固件不含相机支持', '换合适专用构建或改用无硬件路径'],
      ['花屏或初始化失败', '排线方向、供电或板型配置不符', '断电重插排线并查板厂说明'],
      ['保存失败', '设备 flash 空间不足', '下载并删除旧照片，不拍过大分辨率'],
      ['照片含隐私', '取景范围不合适', '立即删除并只拍作品或自家非敏感区域']
    ]),
    evidenceNote: '提交经家长审核的真实本机 JPEG 与 saved 日志；无专用固件时注明未运行，不用网络图片。', photos: 2, video: true,
    extension: ['比较 VGA 与更低分辨率的文件大小。', '设计一键删除本机照片的家长流程。'],
    noHardwarePath: '完成相机隐私取景图、保存/删除流程与 camera 初始化状态卡；不生成假 JPEG 或设备在线状态。',
    parentNote: '家长全程管理刷机、5V 供电和照片；只拍自家非敏感区域，不公网开放、不直播，不用时断电删除。'
  }),
  hardwareStage({
    id: 'hw_hidden_ir', chapterId: 'talk', title: '用电视遥控开电视', emoji: '✨', optional: true, hidden: true, unlockAfter: 9,
    summary: '长按学习 NEC 电源帧并写入本机 codes.py，短按回放已保存代码。',
    durationMin: 55, safety: 'medium', requires: ['hw_talk_2'],
    parts: [ESP32, JUMPERS, BUTTON, {
      id: 'irrx', name: 'VS1838B 与带驱动红外发射模块', qty: 1, keyword: '复用 L09 红外学习套件',
      substitute: '非 NEC 遥控不强行使用；只保留波形学习，不声称兼容'
    }],
    wires: [...wire('irrx', [['接收 OUT', 'GPIO15'], ['接收 VCC/GND', '3V3/GND'], ['发射 SIG', 'GPIO4'], ['发射 VCC/GND', '5V/GND']]), ...wire('button', [['一端', 'GPIO27'], ['另一端', 'GND']])],
    steps: [
      { title: '断电复用红外电路', detail: '家长在场，按 L09 断电复核接收和带驱动发射模块，只对自家电视。', check: '确认遥控确实能学到 NEC 帧。' },
      { title: '复制三个文件', detail: '复制 nec.py、codes.py 和 main.py；初始 codes.py 的 POWER=None，不含任何品牌码。', check: '未学习前短按只提示 no saved code。' },
      { title: '长按学习并保存', detail: '长按两秒松手，再按电视遥控电源一次，看到 saved power code 后检查 codes.py。', check: '保存的是地址和命令元组，不含电视品牌或家庭信息。' },
      { title: '重启回放三次', detail: '重启后短按测试，三次结果如实记录；不成功就重新学习而非快速连按。', check: '非 NEC 或不稳定时可放弃彩蛋，不影响主线。' }
    ],
    entry: 'hw/hidden_ir/main.py', files: ['hw/hidden_ir/codes.py', 'hw/hidden_ir/lib/nec.py'],
    codeExplain: explanation(
      ['复制 codes.py、lib/nec.py 和 main.py，初始 POWER=None。', '长按进入学习，收到 NEC 帧后保存；重启再短按验证。', '只操作自家电视，连续结果如实记录，不成功可停止彩蛋。'],
      [['codes.POWER', '把电源帧保存在独立本机文件', '初始 None 不会发送任何代码'], ['save_code()', '学习成功后写入带版本的 codes.py', '写文件失败时不能声称已持久保存'], ['长短按分支', '长按学习、短按回放并保留发送冷却', '混淆时长可能误进入学习，但不会执行任意命令']],
      [['重启后仍无码', '检查 saved 是否出现及 codes.py 是否写在设备根目录'], ['学习到码但发送无效', '在一米内对自家电视重查发射模块，非 NEC 则停止'], ['文件写入 OSError', '检查设备文件系统可写和空间，不用模拟 codes.py 结果代替']]
    ),
    phenomenon: ['未学习时短按不发送；学习成功后 codes.py 含真实地址与命令。', '重启后短按可回放同一帧，三次结果允许记录失败并停止。'],
    troubleshoot: troubleshooting([
      ['长按不能学习', '按键去抖、接收头或协议问题', '先回 L09 验证单帧学习'],
      ['重启丢码', '保存路径或写入失败', '看 saved 日志并检查设备 codes.py 内容'],
      ['电视反复切换', '短按连发', '保留等待松手与 400ms 冷却'],
      ['电视始终无反应', '协议、方向或模块供电不符', '不连续尝试，确认 NEC 后再一米测试']
    ]),
    evidenceNote: '提交保存后的 codes.py（仅地址命令）和三次真实结果记录；失败也如实写，不伪造成必成功。', photos: 1, video: true,
    extension: ['比较掉电前后代码是否一致。', '设计清除已保存码的家长操作。'],
    noHardwarePath: '用一组示例 NEC 地址命令设计 codes.py 内容和学习/回放流程，明确未控制真实电视。',
    parentNote: '家长陪同，只对自家电视短距测试；不直视发射头、不拆电视，不成功可放弃彩蛋。'
  }),
  hardwareStage({
    id: 'hw_hidden_rainbow', chapterId: 'make', title: '彩虹呼吸', emoji: '🌈', optional: true, hidden: true, unlockAfter: 3,
    summary: '用三相正弦彩虹和呼吸亮度制作低亮灯环，解锁条件为连续三关一次通过。',
    durationMin: 40, safety: 'low',
    prerequisites: { all: ['hw_talk_4'], firstTryStreak: 3 },
    parts: [ESP32, JUMPERS, RING, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '合格 5V 充电宝，共地并保持 MAX_CHANNEL 不超过 75'
    }],
    wires: [...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']])],
    steps: [
      { title: '断电接线', detail: '拔 USB 复用 L11 灯环，独立 5V 共地，先保持低亮度。', check: 'MAX_CHANNEL 为 75，不做刺眼高亮。' },
      { title: '运行彩虹', detail: '上传 main.py，观察每颗灯色相错开且整体呼吸。', check: '颜色连续变化，不需要联网。' },
      { title: '调速度与亮度', detail: '小步调整 FRAME_MS 和正弦系数，保持 MAX_CHANNEL≤75，不直视灯珠。', check: '效果不适就停止并断电。' }
    ],
    entry: 'hw/hidden_rainbow/main.py', params: [{ name: 'FRAME_MS', label: '每帧时长', default: 40, unit: 'ms' }, { name: 'MAX_CHANNEL', label: '单通道上限', default: 75 }],
    codeExplain: explanation(
      ['neopixel 和 math 为内置模块，入口保存为 main.py 即可运行。', '先保持 MAX_CHANNEL=75，观察低亮渐变与呼吸。', '调 FRAME_MS 改变动画节奏，不为更亮而提高上限。'],
      [['rainbow()', '三个相差约 120° 的正弦生成 RGB', '改相位会改变颜色顺序与组合'], ['breath', '用另一条慢正弦让整体亮度起伏', '改 0.025 会改变呼吸速度'], ['逐灯 hue 与 MAX_CHANNEL', '让灯环形成空间彩虹并限制每通道上限', '提高上限会增加刺眼和电流']],
      [['ImportError: neopixel', '使用包含 neopixel 的 ESP32 MicroPython 固件'], ['灯不亮', '查 DIN/GPIO4、独立 5V 与共地，先降低而不是提高亮度'], ['颜色跳变', '缩短 FRAME_MS 或减小小步进，检查不是供电不稳导致重启']]
    ),
    phenomenon: ['十二颗灯形成连续错相彩虹，整体亮度缓慢呼吸。', '无网络也持续运行，单通道亮度不超过设定上限。'],
    troubleshoot: troubleshooting([
      ['灯不亮', 'DIN、5V 或共地错误', '断电按 L11 重查，保持低亮测试'],
      ['颜色闪烁或重启', '供电不稳或亮度过高', '降低 MAX_CHANNEL 并改善独立 5V'],
      ['只有单色', '相位或 hue 未随索引变化', '恢复 index/LED_COUNT 的相位偏移'],
      ['看着不舒服', '亮度或动画速度不适合', '立即断电或停止，不强迫自己观看']
    ]),
    evidenceNote: '提交低亮彩虹呼吸视频和参数记录，不提高亮度追求拍摄效果。', photos: 1, video: true,
    extension: ['在纸上画三条相位曲线。', '设计静止柔和模式减少动效。'],
    noHardwarePath: '用十二格纸环计算并涂出三组相对色相，标出呼吸明暗变化；不声称实机灯效。',
    parentNote: '家长协助保持低亮并尊重减少动效需求；视觉不适立即停止，灯环独立 5V 共地。'
  })
]
