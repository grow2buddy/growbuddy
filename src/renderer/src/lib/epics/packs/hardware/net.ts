import type { EpicStage } from '@shared/epic'
import {
  BUTTON, DHT22, ESP32, JUMPERS, OLED, RING,
  explanation, hardwareStage, troubleshooting, wire
} from './common'

export const netStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_net_1', chapterId: 'net', title: '会说话的温湿度计', emoji: '🗣️',
    summary: '通过局域网家庭桥上送真实温湿度；电脑离线时保留本地 Shell 读数。',
    durationMin: 80, safety: 'low', prerequisites: { all: ['hw_sense_1', 'hw_sense_3'] },
    parts: [ESP32, JUMPERS, DHT22, {
      id: 'computer', name: '运行应用的电脑与 2.4GHz WiFi', qty: 1, keyword: '家中已有电脑和路由器',
      substitute: '无家庭桥时只运行本地温湿度路径，不借用陌生热点或公开 token'
    }],
    wires: [...wire('dht22', [['VCC', '3V3'], ['DATA', 'GPIO4'], ['GND', 'GND']]), ...wire('computer', [['无新增电线', '局域网', '电脑与 ESP32 在同一私有网络']])],
    steps: [
      { title: '断电接线与隐私检查', detail: '拔 USB 接 DHT22；home.py 只在本机编辑，截图或分享前遮住 WiFi 密码和 token。', check: '设备端没有 AI API Key。' },
      { title: '家长开启家庭桥', detail: '由家长在应用开启桥并完成配对，把私有桥地址、设备 ID 和 token 填到 lib/home.py。', check: '仅监听家庭私网，不做公网端口映射。' },
      { title: '复制并联网', detail: '复制 home.py 与 main.py，确认设备时钟可同步，运行后先出现 wifi ok，再出现 posted climate。', check: '未出现 posted 时只算本地功能成功。' },
      { title: '断网降级测试', detail: '暂时关闭桥，观察 Shell 仍读温湿度；恢复后检查重连，不重复补造历史数据。', check: '本地测量不被网络异常阻塞。' }
    ],
    entry: 'hw/L12/main.py', files: ['hw/L12/lib/home.py'], params: [{ name: 'INTERVAL_SECONDS', label: '上报间隔', default: 600, unit: '秒' }],
    codeExplain: explanation(
      ['复制 lib/home.py 与 main.py，由家长填 WiFi、桥地址和配对 token。', '先确认 wifi ok 和设备时钟同步，再观察 posted climate；INTERVAL 默认 600 秒。', '关闭桥做降级测试，本地 DHT22 读数应继续，token 不出现在日志。'],
      [['home.connect()', '连接 2.4GHz WiFi 并输出设备局域网 IP', '5GHz 不受 ESP32 支持，失败返回 False'], ['home.post()', '附唯一事件 ID、时间和 token 后向固定 /event 发 JSON', '网络或鉴权失败返回 False，不执行任意地址'], ['INTERVAL_SECONDS 与重连', '每十分钟采样，上报失败后短时尝试重连', '间隔太短增加流量，太长曲线稀疏']],
      [['wifi fail', '检查 2.4GHz、密码和信号；本地循环仍会继续'], ['401/403 或 bridge rejected', '由家长重新配对并检查设备时间，不打印 token 排查'], ['sensor error', '检查 DHT22 的 3V3/DATA/GND 和至少 2 秒采样间隔']]
    ),
    phenomenon: ['联网成功时先打印 wifi ok，再周期性打印 posted climate。', '桥不可达时仍打印本地 T/H，不伪造应用曲线或播报。'],
    troubleshoot: troubleshooting([
      ['WiFi 连不上', '使用 5GHz、密码错或信号弱', '改 2.4GHz 私有网络并重新核对本机配置'],
      ['连接超时', '电脑睡眠、防火墙或桥地址改变', '唤醒电脑，由家长允许私网访问并复制新地址'],
      ['鉴权失败', 'token 失效或设备时钟偏差', '重新配对并同步时间，不在群里发配置'],
      ['有数据但无播报', '小爱未登录、静音或开关关闭', '本地功能仍可验收，由家长单独测试播报']
    ]),
    evidenceNote: '提交真实气候事件曲线和本地 Shell 照片；无米家时明确标注未验证播报，不用模拟图替代。', photos: 2, video: true,
    extension: ['比较两个房间的数据曲线。', '设计只在湿度持续越界时提醒的回差规则。'],
    noHardwarePath: '使用明确标为虚拟的数据走通教程中的 JSON 字段与离线分支，画设备—家庭桥—播报拓扑；不显示真实设备在线。',
    parentNote: '家长保管 WiFi 密码、token 和配对操作；桥不暴露公网，AI Key 永远不下发 ESP32。'
  }),
  hardwareStage({
    id: 'hw_net_2', chapterId: 'net', title: '会投屏的专注计时器', emoji: '⏱️',
    summary: '按钮触发本地非阻塞倒计时，开始与结束事件可选择投屏和播报。',
    durationMin: 80, safety: 'low', prerequisites: { all: ['hw_sense_2', 'hw_net_1'] },
    parts: [ESP32, JUMPERS, OLED, BUTTON, {
      id: 'display', name: '应用家庭桥与可选电视', qty: 1, keyword: '家中已有电视和电脑',
      substitute: '没有电视时只用 OLED 完成，本地倒计时不受投屏结果影响'
    }],
    wires: [
      ...wire('button', [['一端', 'GPIO4'], ['另一端', 'GND']]),
      ...wire('oled', [['VCC', '3V3'], ['GND', 'GND'], ['SCL', 'GPIO22'], ['SDA', 'GPIO21']]),
      ...wire('display', [['无新增电线', '局域网', '投屏是可选应用动作']])
    ],
    steps: [
      { title: '断电接线', detail: '拔 USB 接按键与 OLED；需要联网时由家长配置 home.py，不把 token 放上屏幕。', check: '按键 GPIO4 到 GND，OLED 用 3V3。' },
      { title: '复制文件并短时测试', detail: '复制 home.py、ssd1306.py 和 main.py，把 FOCUS_MINUTES 改为 1 做完整测试。', check: 'OLED 从 READY 进入 FOCUS，剩余秒数下降。' },
      { title: '可选投屏', detail: '家长先测试电视，再观察 focus_start/focus_done；电视不可用不影响本地完成。', check: '开始和结束各发一次事件。' },
      { title: '断网与恢复', detail: '断开桥运行一分钟，确认倒计时仍准确，再恢复 25 分钟参数。', check: '时间基于 ticks_ms，不靠循环次数猜测。' }
    ],
    entry: 'hw/L13/main.py', files: ['hw/L13/lib/home.py', 'hw/L13/lib/ssd1306.py'], params: [{ name: 'FOCUS_MINUTES', label: '专注时长', default: 25, unit: '分钟' }],
    codeExplain: explanation(
      ['复制两个 lib 文件与 main.py，先把 FOCUS_MINUTES 改为 1 测试。', '按钮松开后开始，OLED 每秒更新；无电视时可跳过应用联动。', '结束回到 READY，再恢复 25 分钟并重新上传。'],
      [['running 与 deadline', '用状态和目标 tick 管理专注而非长 sleep', '删状态会允许运行中重复触发'], ['ticks_diff()', '计算真实剩余毫秒并抵抗 tick 回绕', '用循环计数会受处理速度影响而漂移'], ['home.post 两个事件', '分别通知开始与结束，失败不打断本地计时', '只有 focus_done 会丢失开始与投屏过程信息']],
      [['ImportError: ssd1306', '把驱动放到 lib/ 后复位重试'], ['按钮无反应', '查 GPIO4 到 GND 和 PULL_UP，松手后才触发'], ['电视无画面', '先确认本地倒计时，再由家长检查投屏；不修改计时器强行补救']]
    ),
    phenomenon: ['按一次后 OLED 进入倒计时，开始与结束各产生一次可选网络事件。', '断网或电视失败时，本地倒计时仍按 tick 正常结束。'],
    troubleshoot: troubleshooting([
      ['按钮没反应', '按键脚序或上拉错误', '断电核对 GPIO4/GND，保留 30ms 去抖'],
      ['多次启动', '运行状态被删或按键未等松手', '恢复 running 判断和 pressed() 等松手'],
      ['时间越走越慢', '改成了累加 sleep 的循环计数', '使用 ticks_diff(deadline, now) 计算剩余'],
      ['只有本地屏显', '桥、电视或播报未配置', '接受本地降级，家长另行测试可选联动']
    ]),
    evidenceNote: '提交一分钟测试的 OLED 视频和开始/结束事件；无电视时注明本地降级，不伪造投屏。', photos: 1, video: true,
    extension: ['加入长按取消和取消事件。', '比较多轮番茄钟的实际完成记录。'],
    noHardwarePath: '画出 READY/FOCUS/DONE 状态图，用应用虚拟按钮测试可选投屏流程并记录断网降级；不冒充实体计时器。',
    parentNote: '家长协助电视测试并控制演示时长；专注提醒只是工具，到点应休息，不用排名施压。'
  }),
  hardwareStage({
    id: 'hw_net_3', chapterId: 'net', title: '会看家的门口哨兵', emoji: '🚪',
    summary: 'PIR 预热后上报门口活动，家长决定本地抓拍与播报，冷却避免连拍。',
    durationMin: 80, safety: 'medium', prerequisites: { all: ['hw_net_1', 'hw_net_2'] },
    parts: [ESP32, JUMPERS, {
      id: 'pir', name: 'HC-SR501 PIR 人体感应模块', qty: 1, keyword: 'HC-SR501 人体感应模块',
      priceRange: [5, 8], substitute: '同输出电平 PIR 模块；确认输出不超过 3.3V 后再接 GPIO'
    }, {
      id: 'camera', name: '可选米家摄像头与家庭桥', qty: 1, keyword: '家中已有米家摄像头',
      substitute: '无摄像头时只记录 motion 日志；不能用网络图片冒充抓拍'
    }],
    wires: [...wire('pir', [['VCC', '5V'], ['OUT', 'GPIO27', '核对模块输出电平'], ['GND', 'GND']]), ...wire('camera', [['无新增电线', '局域网', '只对准自家门口，不拍邻居']])],
    steps: [
      { title: '断电与隐私选位', detail: '家长在场确定只拍自家区域，拔 USB 接 PIR，摄像头不拍卧室、邻居或路人正脸。', check: '安装位置经家长同意，保存策略为本机。' },
      { title: '复制并预热', detail: '复制 home.py 与 main.py，上电等待 60 秒，不在这段时间反复走动测试。', check: '看到 pir ready 后再开始。' },
      { title: '一次经过测试', detail: '人经过一次，观察 motion 和 door_motion；没有摄像头时只验收日志。', check: '15 秒冷却内不重复上报。' },
      { title: '隐私收尾', detail: '家长检查抓拍背景和保留天数，删除无关画面，演示后关闭不需要的摄像头联动。', check: '截图不含人脸特写、地址或 token。' }
    ],
    entry: 'hw/L14/main.py', files: ['hw/L14/lib/home.py'], params: [{ name: 'WARMUP_SECONDS', label: 'PIR 预热', default: 60, unit: '秒' }, { name: 'COOLDOWN_SECONDS', label: '事件冷却', default: 15, unit: '秒' }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，PIR 上电先完整预热 60 秒。', '预热后走过一次，观察 motion；调试可把 COOLDOWN_SECONDS 调大而非频繁抓拍。', '无摄像头或米家未登录时只验收本地日志，远程失败不影响 PIR。'],
      [['WARMUP_SECONDS', '等待 PIR 内部电路稳定', '预热不足容易上电误触发'], ['last_motion 与 ticks_diff', '限制冷却窗口内只发送一次事件', '冷却太短会连拍，太长会漏报'], ['home.post(door_motion)', '把抓拍决定交给应用和家长设置', '设备不直接上传云端，失败只影响远程联动']],
      [['一直 motion', '继续完成预热，调低灵敏度并避开热风与阳光'], ['从不 motion', '查 5V、GND、OUT/GPIO27 和模块输出电平'], ['bridge rejected', '检查配对、设备时钟和事件频率；不要绕过冷却重试轰炸']]
    ),
    phenomenon: ['预热后经过会打印 motion，15 秒冷却内不会重复发送。', '只有摄像头真实可用时才产生本地抓拍，否则明确只有事件日志。'],
    troubleshoot: troubleshooting([
      ['一直触发', '预热不足、热风或灵敏度过高', '等 60 秒并调整位置与旋钮'],
      ['不触发', '供电、OUT 或模块方向问题', '断电检查 5V/GPIO27，再在预热后测试'],
      ['频繁抓拍', '冷却时间太短或 PIR 保持高电平', '调大冷却并检查模块跳线/延时旋钮'],
      ['抓拍或播报失败', '米家离线或未授权', '保留本地日志，由家长单独检查，不反复上传']
    ]),
    evidenceNote: '提交一次 motion 日志和经家长审核的安装照片；抓拍图可省略人脸，无摄像头时注明未验证。', photos: 2, video: true,
    extension: ['设计夜间才提醒的家庭规则。', '统计冷却时间与漏报之间的取舍。'],
    noHardwarePath: '用虚拟 PIR 按钮预习事件冷却和隐私检查单，地图标注虚拟设备；不上传他人门口照片或伪抓拍。',
    parentNote: '家长必须在场并确认拍摄位置、保留时间与播报；不对准邻居或公共区域，不开放公网访问。'
  }),
  hardwareStage({
    id: 'hw_net_4', chapterId: 'net', title: '会联动的门窗哨兵', emoji: '🔗',
    summary: '让 ESP32 只响应固定 /alert 与 /calm 路径，以红绿低亮灯显示门磁状态。',
    durationMin: 90, safety: 'low', prerequisites: { all: ['hw_talk_4', 'hw_net_1'] },
    parts: [ESP32, JUMPERS, RING, {
      id: 'supply', name: '灯环独立 5V 电源', qty: 1, keyword: 'USB 5V 2A 电源',
      substitute: '普通 LED 加 220Ω 可另改程序；本入口默认 WS2812 灯环'
    }, {
      id: 'contactsensor', name: '可选米家门磁与家庭桥', qty: 1, keyword: '家中已有米家门磁',
      substitute: '无米家时浏览器仅请求固定 /alert、/calm 做局域网功能测试'
    }],
    wires: [...wire('ring', [['DIN', 'GPIO4'], ['5V', '独立 5V 正极'], ['GND', 'GND', '与 ESP32 共地']]), ...wire('contactsensor', [['无新增电线', '米家轮询与局域网', '属性轮询不少于 30 秒']])],
    steps: [
      { title: '断电接线', detail: '拔 USB，灯环独立 5V 共地；只使用低压灯，不接门锁或任何强电设备。', check: 'DIN 为 GPIO4，灯环亮度已限制。' },
      { title: '复制并启动服务', detail: '复制 home.py 和 main.py，记下 Shell 的私有 IP 与 http ready。', check: '程序仅开放 /alert 和 /calm 两个固定动作。' },
      { title: '浏览器固定路径测试', detail: '在同一私有网络依次访问设备 /alert 与 /calm，观察红绿变化，未知路径应 404。', check: '不能通过请求传任意 URL、Shell 或代码。' },
      { title: '家长配置门磁', detail: '家长确认门磁在线并授权只读属性，轮询不少于 30 秒；无米家时保留手动测试证据。', check: '断网时灯保持最后状态，不自动假装门已关。' }
    ],
    entry: 'hw/L15/main.py', files: ['hw/L15/lib/home.py'], params: [{ name: 'PORT', label: '设备 HTTP 端口', default: 80 }],
    codeExplain: explanation(
      ['复制 home.py 与 main.py，灯环独立 5V 共地。', '从 Shell 获取私有 IP，先用浏览器测 /alert 和 /calm，再接门磁。', '未知路径返回 404；端口改变时应用配置同步修改。'],
      [['socket 与 bind(PORT)', '在局域网监听简单 HTTP 请求', '端口被占需换端口，不开放公网映射'], ['path == /alert 或 /calm', '只匹配两个完整固定路径', '改成任意字符串解析会扩大控制面'], ['fill()', '以低亮度红色或绿色反馈状态', '网络断开保留最后状态，不能推断真实门状态']],
      [['OSError: address in use', '把 PORT 改为未被占用的局域网端口，并同步应用设置'], ['浏览器打不开', '确认同一 WiFi、Shell 私有 IP 和防火墙，不做公网端口映射'], ['米家门磁不触发', '先确认固定路径可用，再由家长检查只读授权、网关和至少 30 秒轮询']]
    ),
    phenomenon: ['访问 /alert 灯变红，访问 /calm 灯变绿，其他路径返回 404。', '断网后服务程序不死机，灯保持最后状态且不伪造门磁数据。'],
    troubleshoot: troubleshooting([
      ['应用连不上', '设备 IP 改变或网络不同', '看 Shell 当前 IP，由家长更新局域网配置'],
      ['灯不亮', '灯环 DIN、独立 5V 或共地错误', '断电重查，再用浏览器固定路径测试'],
      ['门磁没触发', '设备离线、未授权或轮询太慢', '先在米家确认在线，再等一个真实轮询周期'],
      ['端口被占', '80 已有服务', '修改 PORT 与应用目标，不关闭未知服务硬抢']
    ]),
    evidenceNote: '提交红绿固定路径测试视频和联动规则截图；无米家时标注“手动局域网测试”。', photos: 1, video: true,
    extension: ['设计断网时“状态未知”的第三种显示。', '比较轮询间隔与响应速度、流量。'],
    noHardwarePath: '用纸面设备卡和固定动作表模拟 /alert、/calm、404 与断网状态，完成门磁数据流图；不伪造在线灯带。',
    parentNote: '家长负责米家只读授权和私有网络配置；反向控制不得接门锁、强电或任意 URL。'
  })
]
