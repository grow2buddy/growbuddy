import type { EpicStage } from '@shared/epic'
import {
  ESP32, JUMPERS, PAPER, explanation, hardwareStage, oshwFileList, oshwMeta,
  troubleshooting, wire
} from './common'

const EDA = {
  id: 'lceda', name: '家长账号下的立创EDA与电脑', qty: 1, keyword: '立创EDA 标准版',
  substitute: '不能使用时在方格纸完成标有“未打样”的原理图和 PCB 布局练习'
}
const MULTIMETER = {
  id: 'meter', name: '数字万用表', qty: 1, keyword: '数字万用表 入门 蜂鸣档',
  substitute: '借用合格万用表；没有则不测就绝不上电，标“未测量”'
}

export const oshwStages: EpicStage[] = [
  hardwareStage({
    id: 'hw_oshw_1', chapterId: 'oshw', title: '从面包板到原理图', emoji: '📐', optional: true,
    summary: '把 L01 四个网络画成可打印原理图，ERC 只记录真实运行结果。',
    durationMin: 60, safety: 'low', requires: ['hw_light_1'],
    parts: [EDA, PAPER, ESP32, JUMPERS],
    wires: [...wire('lceda', [['LED 长脚经 220Ω', 'GPIO25', '逻辑网络，不在本关带电接线'], ['LED 短脚与电位器一侧', 'GND'], ['电位器另一侧', '3V3'], ['电位器中间脚', 'GPIO34']])],
    steps: [
      { title: '断电对照实物', detail: '拔掉 L01 USB，拍清晰接线照，再对照原理图模板放 ESP32、LED、220Ω、电位器和电源符号。', check: '本关画图不通电，LED 极性与电位器三端清楚。' },
      { title: '连接四个网络', detail: '用网络标签统一 3V3/GND/GPIO25/GPIO34，不用视觉交叉线假装连接。', check: '拖动元件时真正导线会跟随。' },
      { title: '真实运行 ERC', detail: '逐条处理未连接和电源冲突；没条件运行就在模板写“未检查”，不得预填 0。', check: 'PDF/PNG 来自自己的工程，模板仍标未打样。' },
      { title: '打印讲解', detail: '导出真实原理图并与实物同框，孩子沿电流路径讲三句话。', check: '原理图版本与 L01 引脚一致。' }
    ],
    entry: 'hw/B01/README.txt', files: oshwFileList(1).slice(1), oshw: oshwMeta(1, 'schematic'),
    codeExplain: explanation(
      ['下载 README 与六类空白模板，在立创EDA新建自己的工程。', '按模板画四个网络并实际运行 ERC；未运行就保留未检查。', '导出自己绘制的 PDF/PNG，模板不能改名为正式工程或 Gerber。'],
      [['网络标签', '把 3V3/GND/GPIO25/GPIO34 连接关系说清楚', '同名网络会逻辑相连，需避免误命名'], ['ERC 记录区', '保存真实错误数与处理说明', '预填 0 会把模板冒充检查通过'], ['PDF 与实物对照', '验证符号、封装前的逻辑和实际接线一致', '导出范围不全可能缺元件']],
      [['ERC 提示未连接', '拖动元件检查导线是否吸附，不直接用画图线覆盖警告'], ['电源网络冲突', '统一 3V3 与 GND 名称，检查没有把不同电源短接'], ['PDF 缺元件', '全选适合页面后重新导出，不裁掉问题区域']]
    ),
    phenomenon: ['自己的原理图能对应 L01 的四个网络与 LED 极性。', '模板明确未打样，ERC 未运行时显示未检查而非通过。'],
    troubleshoot: troubleshooting([
      ['视觉连线却 ERC 未连接', '导线没有吸附引脚', '拖动元件看线是否跟随并重新连接'],
      ['电源符号冲突', '网络命名混用或误短接', '统一网络标签并沿电源路径检查'],
      ['PDF 内容不全', '图框范围或缩放不合适', '适合页面后导出并逐页检查'],
      ['模板像已完成工程', '状态字段被误填', '恢复未打样/未检查，只填真实操作结果']
    ]),
    evidenceNote: '提交自己绘制的原理图 PDF/PNG 与实物同框照；ERC 结果和未打样状态如实填写。', photos: 2,
    extension: ['把 L03 分压加入第二张原理图。', '给图纸写版本和变更记录。'],
    noHardwarePath: '只凭教程引脚表在方格纸画四个网络，ERC 栏写未检查、实物栏写未搭建，仍可完成图纸知识部分。',
    parentNote: '立创EDA使用家长账号；本关不通电，孩子可画网络，家长复核导出文件不泄露姓名和地址。'
  }),
  hardwareStage({
    id: 'hw_oshw_2', chapterId: 'oshw', title: '我的第一块电路板', emoji: '🔲', optional: true,
    summary: '从自己的原理图布局 50×40mm 双层 PCB，只提供检查模板，不提供假 Gerber。',
    durationMin: 90, safety: 'low', requires: ['hw_oshw_1'],
    parts: [EDA, PAPER, ESP32, MULTIMETER],
    wires: [...wire('lceda', [['LED 限流网络', 'GPIO25', '布板只按 B01 网络表'], ['电位器采样', 'GPIO34'], ['电源网络', '3V3/GND', '目标线宽不是免检查理由'], ['USB/开发板供电', '5V 输入与 3V3 稳压按模块', '不新增市电或锂电充电电路']])],
    steps: [
      { title: '断电进入布局', detail: '保持实物断电，从自己的 B01 工程转 PCB，画 50×40mm 闭合板框，USB 朝板边。', check: '不使用模板图片代替实际 PCB 工程。' },
      { title: '核对封装再布线', detail: '按真实器件数据手册和测量选封装，电源目标 0.5mm、信号 0.25mm，GND 铺铜。', check: '封装未核对就暂停，不靠猜继续下单。' },
      { title: '真实 DRC 与 3D', detail: '运行 DRC 并记录实际错误数，3D 看元件重叠；未运行写未检查。', check: '丝印不压焊盘，无学校、门牌或真实姓名。' },
      { title: '家长导出预览', detail: '只有真实 DRC 和预览完成后才由家长导出 Gerber/BOM/坐标并逐层检查；本包不含 Gerber。', check: '导出不等于已下单或打样成功。' }
    ],
    entry: 'hw/B02/README.txt', files: oshwFileList(2).slice(1), oshw: oshwMeta(2, 'pcb'),
    codeExplain: explanation(
      ['下载 PCB、BOM、成本、许可证和发布模板，从自己的 B01 工程转 PCB。', '先核封装再布局布线，实际运行 DRC 和 3D 预览并填写结果。', 'Gerber 只能由家长从真实 EDA 工程导出，本包没有成品 Gerber。'],
      [['板框与布局区', '限制 50×40mm 并安排可操作器件', '板框缺口会造成制造文件不完整'], ['线宽与铺铜检查', '区分电源/信号并检查 GND 连接', '目标值仍需按厂家规则和实际电流复核'], ['DRC/3D/Gerber 记录', '分开记录设计检查、结构预览和真实导出', '任何一步未完成都不能写已打样']],
      [['DRC 报间距', '移动布线或调整封装，按真实厂家规则修改'], ['有飞线连不上', '重新布局让出通道，不隐藏飞线骗过检查'], ['Gerber 板框或层缺失', '回到真实工程修复并重新导出，本模板不能补成 Gerber']]
    ),
    phenomenon: ['自己的 PCB 有闭合板框、正确封装网络和不含隐私的丝印。', '模板明确未生成 Gerber/未打样，DRC 未运行就保留未检查。'],
    troubleshoot: troubleshooting([
      ['飞线无法布通', '元件布局挡路', '先移动器件再布线，不隐藏规则错误'],
      ['DRC 间距错误', '线或焊盘过近', '按制造商规则调整，不关闭检查'],
      ['封装与实物不符', '只看型号未看尺寸', '查数据手册并测量，暂停导出'],
      ['丝印压焊盘', '字号或位置不合适', '移到空白区后重新预览']
    ]),
    evidenceNote: '提交自己的 PCB 截图/工程说明和真实 DRC 状态；没有 Gerber 就明确写未导出、未打样。', photos: 2,
    extension: ['设计可插拔排母而不是焊死模块。', '比较两版布局并说明改动理由。'],
    noHardwarePath: '在方格纸按尺寸画布局与网络走向，DRC/Gerber/打样均标未执行，不生成任何伪制造文件。',
    parentNote: '家长负责封装、厂家规则和 Gerber 最终复核；本关不通电，导出文件不代表打样结果。'
  }),
  hardwareStage({
    id: 'hw_oshw_3', chapterId: 'oshw', title: '打样与收货验收', emoji: '📦', optional: true,
    summary: '由家长查询当期工艺和成本，记录真实订单；未下单、未收货也能交验收计划。',
    durationMin: 60, safety: 'low', requires: ['hw_oshw_2'],
    parts: [EDA, MULTIMETER, PAPER, {
      id: 'pcbservice', name: '可选家长打样账号与真实 Gerber', qty: 1, keyword: 'PCB 打样 以平台当期规则为准',
      substitute: '不打样时只交标有未下单/未收货的成本表和验收计划，不伪造订单'
    }],
    wires: [...wire('pcbservice', [['Gerber 输入', '来自 B02 真实导出', '本包没有 Gerber'], ['3V3-GND 验收', '断电蜂鸣档', '未测量不得上电'], ['电源边界', 'USB 5V/3.3V only', '不做市电、锂电充电或大功率板']])],
    steps: [
      { title: '断电核文件与预算', detail: '实物保持断电，家长逐层预览自己的 Gerber，并把打样、元件、运费写进成本模板。', check: '免费额度和价格不预填，以平台当期页面为准。' },
      { title: '可选家长下单', detail: '家长决定预算后才上传真实 Gerber，选择 2 层、1.6mm 等实际工艺并使用家长联系方式。', check: '未下单就把订单字段留空，不抄别人的订单号。' },
      { title: '到货先不通电', detail: '真实到货后看板框、开孔、丝印和连锡，再用蜂鸣档测 3V3-GND；无货时只演练流程。', check: '短路或异常不强行上电，先拍照联系售后。' },
      { title: '记录实际状态', detail: '分别填写未下单/已下单、未收货/已收货、未测量/已测量，保存脱敏截图。', check: '订单或验收都不作为预设完成结果。' }
    ],
    entry: 'hw/B03/README.txt', files: oshwFileList(3).slice(1), oshw: oshwMeta(3, 'order'),
    codeExplain: explanation(
      ['下载 README、成本和验收模板，先由家长核对真实 Gerber 与当期价格。', '可选下单；没有订单或实物时保留未下单/未收货并只交计划。', '到货全程先断电外观与蜂鸣档检查，异常不上电。'],
      [['工艺与成本区', '记录层数、板厚、工艺和实际费用', '平台规则随时间变，模板不承诺免费'], ['订单状态区', '区分未下单、已下单和已收货', '留空比伪订单号更准确'], ['断电验收区', '记录外观、开孔和 3V3-GND 测量', '未测短路就通电会失去安全保障']],
      [['工厂提示缺层', '回 B02 真实工程重新导出并核对钻孔与两层文件'], ['板框不闭合', '修真实 PCB 板框再导出，不修改预览截图掩盖'], ['收到板测出短路', '保持断电，检查设计并联系平台，不强行上电验证']]
    ),
    phenomenon: ['成本与订单状态只反映真实操作，未打样也有完整验收计划。', '真实收货时先完成断电外观和短路测量，再决定是否进入 B04。'],
    troubleshoot: troubleshooting([
      ['Gerber 缺层', '导出项目遗漏或版本混用', '从同一真实工程重新导出并逐层核对'],
      ['板框不闭合', '板框线有缺口', '修 PCB 后重新导出，不能靠下单备注补救'],
      ['测到短路', '设计、制造或杂物导致', '保持断电，拍照排查并联系售后'],
      ['价格超出预算', '工艺、元件或运费变化', '取消或暂缓下单，回到图纸学习不影响主线']
    ]),
    evidenceNote: '提交脱敏 Gerber 预览、成本表和真实订单/验收状态；无订单无实物时提交未打样计划。', photos: 3,
    extension: ['比较 ENIG 与 OSP 的用途而不预设购买。', '记录一次改版想降低的成本。'],
    noHardwarePath: '只填写模板中的预算、验收顺序和未下单状态，不生成订单号、物流、实物照片或短路测量结果。',
    parentNote: '打样账号、地址和付款只由家长管理；可完全不打样，任何收货验收都先断电且异常不上电。'
  }),
  hardwareStage({
    id: 'hw_oshw_4', chapterId: 'oshw', title: '手焊一块板（家长主焊）', emoji: '🧯', optional: true,
    summary: '只有家长操作高温烙铁，孩子在一臂外记录；上电前测量后才复用 L01 固件。',
    durationMin: 90, safety: 'medium', requires: ['hw_oshw_3'],
    parts: [MULTIMETER, ESP32, {
      id: 'soldering', name: '家长用无铅焊接套装与烙铁架', qty: 1, keyword: '无铅焊锡 电烙铁 烙铁架 护目镜',
      substitute: '不打样或不焊接时可完全跳过 B04；孩子不为了通关碰烙铁'
    }, {
      id: 'pcb', name: 'B03 真实验收通过的低压 PCB', qty: 1, keyword: '复用自己的 PCB',
      substitute: '无真实 PCB 时只完成未焊接检查表，不运行上电步骤'
    }, PAPER],
    wires: [...wire('pcb', [['LED 经 220Ω', 'GPIO25', '与自己的 B01/B02 原理图一致'], ['电位器中间脚', 'GPIO34'], ['电源', '3V3/GND 与 USB 5V 输入', '上电前测 3V3-GND 不短路']])],
    steps: [
      { title: '断电安全布置', detail: '只有家长主焊并操作烙铁；准备烙铁架、护目镜、通风、无铅焊锡和碎脚盒，孩子一臂外观察。', check: '没有水杯在工位，孩子不碰烙铁和焊锡烟。' },
      { title: '家长由矮到高焊接', detail: '家长先焊电阻等矮件，再排针/IC座和高件，每步断电查通断，碎脚集中收盒。', check: '烫点、连锡或异常立即停止，孩子只记录。' },
      { title: '一测二看三通电', detail: '焊完先测 3V3-GND 不短路，再看 LED/电源极性，最后家长控制 USB 开关。', check: '未测量或短路绝不上电；发热异味立即断开。' },
      { title: '可选复用 L01 固件', detail: '只有家长确认硬件后才把 hw/B04/main.py 保存为设备 main.py，短时观察呼吸灯并如实记录。', check: '本包不预填焊接成功或实机通过。' }
    ],
    entry: 'hw/B04/main.py', files: oshwFileList(4), oshw: oshwMeta(4, 'solder'),
    params: [{ name: 'LED_PIN', label: '复用 L01 LED', default: 25 }, { name: 'POT_PIN', label: '复用 L01 旋钮', default: 34 }],
    codeExplain: explanation(
      ['先完成家长主焊和断电万用表检查，未焊板不运行上电步骤。', '入口是完整复用的 L01 呼吸灯固件，保存为设备 main.py；模板 README 记录真实状态。', '发热、异味、冒烟或短路立即拔 USB，不为拍视频再次强行上电。'],
      [['ADC 与电位器', '读取 GPIO34 分压值以决定最大亮度', 'PCB 网络若不同必须同时改固件与图纸'], ['PWM 与限流 LED', '在 GPIO25 产生呼吸占空比', 'LED 仍必须有实际限流电阻，PCB 也不能省略'], ['breathe() 与硬件检查', '代码只在测量和极性确认后运行', '固件正常不能证明焊点、电源或 PCB 已验收']],
      [['ImportError 或 NameError', '确认完整复制 L01 入口；这与焊点检查分开处理'], ['灯不亮但代码运行', '保持断电由家长检查虚焊、LED 极性和 GPIO25 回路'], ['一上电发热或重启', '立即断电，由家长查连锡短路和供电，不连续重试']]
    ),
    phenomenon: ['模板默认未焊接、未上电，只有真实完成各步才更新状态。', '家长确认后的真实板子可运行复用 L01 呼吸灯；本内容不宣称任何家庭已实机通过。'],
    troubleshoot: troubleshooting([
      ['灯不亮', '虚焊、LED 极性或接线问题', '断电由家长补焊和核对，不让孩子操作烙铁'],
      ['一上电发烫', '连锡或电源短路', '立即断电，家长用吸锡带和万用表排查'],
      ['时亮时不亮', '排针虚焊或接触不良', '断电后家长检查焊盘和连接器'],
      ['烧录识别不到', 'USB 仅供电、驱动或焊接供电问题', '换数据线并先查断电供电网络，不强行刷机']]
    ),
    evidenceNote: '可提交未焊接检查表完成知识路径；有实物时提交焊前/焊后/点亮真实照片和万用表记录。', photos: 3, video: true,
    extension: ['画一张虚焊与连锡识别卡。', '讨论可插拔排母为什么便于维修。'],
    noHardwarePath: '只完成家长主焊安全排序、焊点识别图和未焊接/未上电检查表，不观看刺激性操作也不伪造焊板。',
    parentNote: 'B04 必须家长主焊：烙铁 300–350°C 只能家长操作，孩子一臂外不碰烙铁不吸烟雾；烫伤立即流动冷水冲 10 分钟，严重时就医。'
  }),
  hardwareStage({
    id: 'hw_oshw_5', chapterId: 'oshw', title: '复刻一个开源项目', emoji: '🔁', optional: true,
    summary: '选择一个真实低压项目，核许可证、BOM 和固件来源，复刻后至少改造一处。',
    durationMin: 120, safety: 'medium', prerequisites: { any: ['hw_oshw_4', 'hw_sense_1'], anyMin: 1 },
    parts: [MULTIMETER, PAPER, {
      id: 'source', name: 'OSHWHub 上的真实低压开源项目', qty: 1, keyword: 'OSHWHub ESP32 5V 开源项目',
      substitute: '没找到许可清楚且合适的项目就停止复刻，只做项目评估表'
    }, {
      id: 'projectparts', name: '按原项目 BOM 采购或复用的器件', qty: 1, keyword: '以原项目真实 BOM 为准',
      substitute: '替代件须核封装、电压和参数并记录；不靠猜替换关键器件'
    }],
    wires: [...wire('source', [['原项目引脚表', '按原项目真实原理图', '未选择项目不预填 GPIO'], ['供电边界', '仅 5V 以下低压', '排除市电、裸电芯、激光和大功率加热'], ['固件入口', '原项目提供或许可允许的代码', '本包不伪造匹配未知项目的 main.py']])],
    steps: [
      { title: '断电筛选项目', detail: '不接线先读项目简介、原理图、BOM、固件、实物图和评论，只选 5V 以下且许可清楚的项目。', check: '排除市电、裸电芯、大功率加热、激光和危险无线发射。' },
      { title: '许可证与署名卡', detail: '记录原项目名、作者、链接、硬件/代码许可证和允许复刻改造的依据，不猜缺失条款。', check: '未确认许可前不下载改名发布。' },
      { title: 'BOM 与固件复核', detail: '按真实封装备料，替代件写参数理由；固件从原项目获取并遵循原说明，本包只给移植检查模板。', check: '工具链和板型不同就先解决兼容，不烧未知文件。' },
      { title: '复刻与一处改造', detail: '家长陪同按真实步骤复刻，改颜色、阈值或外壳等一处，记录改造原因和实际结果。', check: '没有运行就只交评估与改造计划，不伪造复刻成功。' }
    ],
    entry: 'hw/B05/README.txt', files: oshwFileList(5).slice(1), oshw: oshwMeta(5, 'remake', 'reserved'),
    codeExplain: explanation(
      ['README 是项目评估、署名和改造模板，不是第三方项目固件。', '先核原项目许可、BOM、封装和固件来源，再按原项目说明操作。', '至少做一处自己的改造；未复刻运行时如实留空，不拿本包模板冒充。'],
      [['原项目与许可证区', '固定来源、作者和允许复刻的依据', '换项目后必须全部更新，不能沿用旧署名'], ['BOM 与替代件区', '记录真实封装、参数和替代原因', '只看型号容易买错封装或电压'], ['改造与证据区', '区分原项目功能、自己的改动和真实结果', '没有证据时不能把计划写成已运行']],
      [['BOM 买错封装', '停止装配，对照原附件封装图与数据手册重新核对'], ['第三方固件烧不进', '阅读原项目板型和工具链，不用本模板生成替代固件'], ['运行不稳定', '断电检查低压供电与替代件参数，必要时停止项目并保留记录']]
    ),
    phenomenon: ['署名卡能追溯原项目、许可证和自己的一个改造点。', '复刻运行状态只来自真实项目证据；本包不提供未知项目的假固件或成功结论。'],
    troubleshoot: troubleshooting([
      ['买错封装', '只看型号忽略封装', '暂停采购，对照原项目附件与数据手册'],
      ['固件无法烧录', '芯片、板型或工具链不同', '按原说明核对，不随意烧其他固件'],
      ['运行不稳定', '供电或替代件参数不同', '断电核查并保留失败记录'],
      ['被质疑直接改名', '缺署名或没有实际改造', '补充来源许可与改造说明，未解决前不发布']]
    ),
    evidenceNote: '提交署名卡、原许可证、BOM/替代件和一处改造；无真实复刻品时只交标未运行的评估表。', photos: 2, video: true,
    extension: ['写一页改进前后对照。', '由家长代发一条礼貌问题而非公开争论。'],
    noHardwarePath: '只做一个真实项目的许可、BOM、危险特征排除和改造计划评估，状态标未采购/未复刻/未运行。',
    parentNote: '家长陪同筛选和操作，只选 5V 以下无强电无裸电芯项目；第三方许可不清楚就停止，不猜授权。'
  }),
  hardwareStage({
    id: 'hw_oshw_6', chapterId: 'oshw', title: '把我的装置开源', emoji: '🌐', optional: true,
    summary: '整理可复现工程包、分项许可证与十项检查，家长未批准就保持草稿。',
    durationMin: 120, safety: 'low', prerequisites: { any: ['hw_oshw_5', 'hw_make_1', 'hw_make_2', 'hw_make_3'], anyMin: 1 },
    parts: [EDA, PAPER, {
      id: 'project', name: '自己的 B05 或 L16–L18 真实作品资料', qty: 1, keyword: '复用本地作品与工程文件',
      substitute: '没有足够资料时只整理草稿，保留未发布，不补造 Gerber、运行照片或复现结果'
    }, {
      id: 'account', name: '家长管理的 OSHWHub 账号（可选）', qty: 1, keyword: 'OSHWHub 家长账号',
      substitute: '不注册或不公开发布也能完成本地工程包与发布检查'
    }],
    wires: [...wire('project', [['真实原理图与引脚表', '按所选作品版本', '不写 WiFi 密码、token 或精确 IP'], ['Gerber', '仅真实导出并逐层预览后附', '没有就明确未打样，不附模板冒充'], ['代码与依赖', '完整入口和真实版本', '第三方来源保留署名与许可证']])],
    steps: [
      { title: '断电整理工程包', detail: '装置断电后整理自己的原理图、真实可选 Gerber、BOM、接线、代码、照片和演示，核对版本。', check: '缺项就写缺失，模板不改成假成品文件。' },
      { title: '写可复现说明', detail: 'README 按是什么、怎么玩、材料、接线、复刻、踩坑展开，并写已知限制与未实机项。', check: '另一位家庭成员能按说明走完主要步骤。' },
      { title: '分项许可证与署名', detail: '硬件选 CERN-OHL-P/S，代码 MIT，文档图片 CC-BY-NC-SA；附官方完整文本和第三方署名，不确定选 reserved。', check: '模板本身不是许可证全文，不空着也不乱授权。' },
      { title: '家长审核与可选发布', detail: '逐项完成十项发布检查，遮盖隐私；家长未批准就保持本地草稿，批准后才用家长账号发布。', check: '未发布是合法完成状态，评论与后续回复由家长处理。' }
    ],
    entry: 'hw/B06/README.txt', files: oshwFileList(6).slice(1), oshw: oshwMeta(6, 'publish'),
    codeExplain: explanation(
      ['下载 README、原理图/PCB/BOM/成本/许可证和发布检查模板，填入自己的真实资料。', '没有 Gerber、照片或运行结果就明确缺失，不把模板改名成成品。', '逐项审核并由家长决定发布；本地完整草稿和未发布状态可以验收。'],
      [['README 六段与限制', '让别人理解用途、材料、接线、复刻和已知问题', '缺步骤会让别人无法复现'], ['LICENSE 与第三方署名', '把硬件、代码、文档许可分开并保留来源', '模板不附正式全文就不是完整授权'], ['十项发布检查', '把隐私、可复现、Gerber 真实性和家长批准串起来', '任何一项不通过都可保持草稿']],
      [['附件打不开', '换通用 PDF/ZIP 并检查实际文件权限，不上传模板冒充工程'], ['别人复刻失败', '问清步骤并补真实缺失文档，不修改数据掩盖问题'], ['发现隐私或许可错误', '立即撤下或保持草稿，重新拍图并补齐正式许可证与署名']]
    ),
    phenomenon: ['本地工程包能区分真实文件、空白模板、缺失项和未实机内容。', '发布检查未全过或家长不同意时保持草稿，不发生自动公开发布。'],
    troubleshoot: troubleshooting([
      ['附件打不开', '格式、权限或文件损坏', '换通用格式并本机重新打开验证'],
      ['复刻失败', '步骤、替代件或版本缺失', '补充实际说明和常见问题，不争论'],
      ['被质疑抄袭', '来源、许可证或改造点不清', '暂停发布，补全署名和许可依据'],
      ['图片泄露隐私', '背景含人脸、门牌或屏幕信息', '删除并重拍，只保留作品桌面']]
    ),
    evidenceNote: '提交本地工程包清单和十项检查；公开链接可留空，未发布/未打样/未实机项必须保留。', photos: 3, video: true,
    extension: ['请另一位家庭成员按草稿走一遍并记录卡点。', '为未来版本写一份不夸大的更新计划。'],
    noHardwarePath: '用已有设计图和模板整理本地草稿，完成许可、隐私和可复现检查，状态写未发布、未打样，不生成公开链接。',
    parentNote: '发布账号与最终决定归家长；不公开学校、小区、门牌、正脸和联系方式，应用不会自动发布。'
  })
]
