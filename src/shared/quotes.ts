/**
 * 名人名句与格言库：学习页「今日一句」、打卡首页共用。
 *
 * 取舍标准：
 * 1. 只收有明确出处的句子（古籍、诗词、译文著述），或明确标注为「民间谚语」的口语格言；
 * 2. 不收网络流传的伪古句、张冠李戴的署名句，宁缺毋滥；
 * 3. 面向小学到初中孩子，句子要短、能听懂，避开生僻字与过于沉重的主题；
 * 4. 同一句只出现一次，重复靠「按孩子洗牌 + 按天顺序取」的机制解决，而不是靠堆料。
 */

export type QuoteTheme =
  | '勤学'
  | '读书'
  | '思辨'
  | '时间'
  | '坚持'
  | '志向'
  | '品格'
  | '方法'
  | '自省'
  | '谦虚'
  | '勇气'
  | '好奇'
  | '美好'
  | '友谊'
  | '亲情'
  | '家国'
  | '积累'
  | '乐观'
  | '行动'

export interface Quote {
  /** 稳定标识，只用于去重与测试，不随文案变化 */
  id: string
  text: string
  author: string
  source?: string
  theme: QuoteTheme
}

export const QUOTES: Quote[] = [
  // ---------- 论语 · 先秦 ----------
  { id: 'q001', text: '学而时习之，不亦说乎？', author: '孔子', source: '论语·学而', theme: '勤学' },
  { id: 'q002', text: '温故而知新，可以为师矣。', author: '孔子', source: '论语·为政', theme: '勤学' },
  { id: 'q003', text: '学而不思则罔，思而不学则殆。', author: '孔子', source: '论语·为政', theme: '思辨' },
  { id: 'q004', text: '知之者不如好之者，好之者不如乐之者。', author: '孔子', source: '论语·雍也', theme: '勤学' },
  { id: 'q005', text: '三人行，必有我师焉。', author: '孔子', source: '论语·述而', theme: '谦虚' },
  { id: 'q006', text: '敏而好学，不耻下问。', author: '孔子', source: '论语·公冶长', theme: '谦虚' },
  { id: 'q007', text: '知之为知之，不知为不知，是知也。', author: '孔子', source: '论语·为政', theme: '自省' },
  { id: 'q008', text: '见贤思齐焉，见不贤而内自省也。', author: '孔子', source: '论语·里仁', theme: '自省' },
  { id: 'q009', text: '己所不欲，勿施于人。', author: '孔子', source: '论语·颜渊', theme: '品格' },
  { id: 'q010', text: '人无远虑，必有近忧。', author: '孔子', source: '论语·卫灵公', theme: '志向' },
  { id: 'q011', text: '工欲善其事，必先利其器。', author: '孔子', source: '论语·卫灵公', theme: '方法' },
  { id: 'q012', text: '岁寒，然后知松柏之后凋也。', author: '孔子', source: '论语·子罕', theme: '坚持' },
  { id: 'q013', text: '逝者如斯夫，不舍昼夜。', author: '孔子', source: '论语·子罕', theme: '时间' },
  { id: 'q014', text: '后生可畏，焉知来者之不如今也。', author: '孔子', source: '论语·子罕', theme: '志向' },
  { id: 'q015', text: '学而不厌，诲人不倦。', author: '孔子', source: '论语·述而', theme: '勤学' },
  { id: 'q016', text: '君子求诸己，小人求诸人。', author: '孔子', source: '论语·卫灵公', theme: '自省' },
  { id: 'q017', text: '不迁怒，不贰过。', author: '孔子', source: '论语·雍也', theme: '品格' },
  { id: 'q018', text: '过而不改，是谓过矣。', author: '孔子', source: '论语·卫灵公', theme: '自省' },
  { id: 'q019', text: '吾日三省吾身。', author: '曾子', source: '论语·学而', theme: '自省' },
  { id: 'q020', text: '士不可以不弘毅，任重而道远。', author: '曾子', source: '论语·泰伯', theme: '志向' },
  { id: 'q021', text: '博学而笃志，切问而近思。', author: '子夏', source: '论语·子张', theme: '方法' },
  { id: 'q022', text: '独学而无友，则孤陋而寡闻。', author: '《礼记》', source: '学记', theme: '友谊' },
  { id: 'q023', text: '学然后知不足，教然后知困。', author: '《礼记》', source: '学记', theme: '勤学' },

  // ---------- 易 · 礼 · 老庄 · 荀孟 ----------
  { id: 'q024', text: '天行健，君子以自强不息。', author: '《周易》', source: '乾卦', theme: '坚持' },
  { id: 'q025', text: '地势坤，君子以厚德载物。', author: '《周易》', source: '坤卦', theme: '品格' },
  { id: 'q026', text: '苟日新，日日新，又日新。', author: '《礼记》', source: '大学', theme: '勤学' },
  { id: 'q027', text: '玉不琢，不成器；人不学，不知道。', author: '《礼记》', source: '学记', theme: '勤学' },
  { id: 'q028', text: '博学之，审问之，慎思之，明辨之，笃行之。', author: '《礼记》', source: '中庸', theme: '方法' },
  { id: 'q029', text: '凡事预则立，不预则废。', author: '《礼记》', source: '中庸', theme: '方法' },
  { id: 'q030', text: '好学近乎知，力行近乎仁，知耻近乎勇。', author: '《礼记》', source: '中庸', theme: '品格' },
  { id: 'q031', text: '千里之行，始于足下。', author: '老子', source: '道德经', theme: '行动' },
  { id: 'q032', text: '合抱之木，生于毫末；九层之台，起于累土。', author: '老子', source: '道德经', theme: '积累' },
  { id: 'q033', text: '知人者智，自知者明。', author: '老子', source: '道德经', theme: '自省' },
  { id: 'q034', text: '胜人者有力，自胜者强。', author: '老子', source: '道德经', theme: '坚持' },
  { id: 'q035', text: '上善若水，水善利万物而不争。', author: '老子', source: '道德经', theme: '品格' },
  { id: 'q036', text: '吾生也有涯，而知也无涯。', author: '庄子', source: '庄子·养生主', theme: '勤学' },
  { id: 'q037', text: '不积跬步，无以至千里；不积小流，无以成江海。', author: '荀子', source: '劝学', theme: '积累' },
  { id: 'q038', text: '锲而舍之，朽木不折；锲而不舍，金石可镂。', author: '荀子', source: '劝学', theme: '坚持' },
  { id: 'q039', text: '青，取之于蓝，而青于蓝。', author: '荀子', source: '劝学', theme: '志向' },
  { id: 'q040', text: '学不可以已。', author: '荀子', source: '劝学', theme: '勤学' },
  { id: 'q041', text: '天将降大任于是人也，必先苦其心志。', author: '孟子', source: '孟子·告子下', theme: '坚持' },
  { id: 'q042', text: '富贵不能淫，贫贱不能移，威武不能屈。', author: '孟子', source: '孟子·滕文公下', theme: '品格' },
  { id: 'q043', text: '生于忧患，死于安乐。', author: '孟子', source: '孟子·告子下', theme: '坚持' },
  { id: 'q044', text: '尽信书，则不如无书。', author: '孟子', source: '孟子·尽心下', theme: '思辨' },
  { id: 'q045', text: '爱人者，人恒爱之；敬人者，人恒敬之。', author: '孟子', source: '孟子·离娄下', theme: '品格' },
  { id: 'q046', text: '老吾老，以及人之老；幼吾幼，以及人之幼。', author: '孟子', source: '孟子·梁惠王上', theme: '品格' },
  { id: 'q047', text: '路漫漫其修远兮，吾将上下而求索。', author: '屈原', source: '离骚', theme: '志向' },
  { id: 'q048', text: '尺有所短，寸有所长。', author: '屈原', source: '卜居', theme: '谦虚' },
  { id: 'q049', text: '满招损，谦受益。', author: '《尚书》', source: '大禹谟', theme: '谦虚' },
  { id: 'q050', text: '好问则裕，自用则小。', author: '《尚书》', source: '仲虺之诰', theme: '谦虚' },
  { id: 'q051', text: '他山之石，可以攻玉。', author: '《诗经》', source: '小雅·鹤鸣', theme: '方法' },
  { id: 'q052', text: '如切如磋，如琢如磨。', author: '《诗经》', source: '卫风·淇奥', theme: '积累' },
  { id: 'q053', text: '投我以木桃，报之以琼瑶。', author: '《诗经》', source: '卫风·木瓜', theme: '友谊' },

  // ---------- 史传 · 三国 · 魏晋 ----------
  { id: 'q054', text: '非淡泊无以明志，非宁静无以致远。', author: '诸葛亮', source: '诫子书', theme: '志向' },
  { id: 'q055', text: '静以修身，俭以养德。', author: '诸葛亮', source: '诫子书', theme: '品格' },
  { id: 'q056', text: '夫学须静也，才须学也。', author: '诸葛亮', source: '诫子书', theme: '方法' },
  { id: 'q057', text: '勿以恶小而为之，勿以善小而不为。', author: '刘备', source: '三国志·蜀书·先主传', theme: '品格' },
  { id: 'q058', text: '读书百遍，而义自见。', author: '《三国志》', source: '魏书·王肃传', theme: '读书' },
  { id: 'q059', text: '桃李不言，下自成蹊。', author: '司马迁', source: '史记·李将军列传', theme: '品格' },
  { id: 'q060', text: '不鸣则已，一鸣惊人。', author: '司马迁', source: '史记·滑稽列传', theme: '志向' },
  { id: 'q061', text: '燕雀安知鸿鹄之志哉。', author: '司马迁', source: '史记·陈涉世家', theme: '志向' },
  { id: 'q062', text: '人固有一死，或重于泰山，或轻于鸿毛。', author: '司马迁', source: '报任安书', theme: '志向' },
  { id: 'q063', text: '究天人之际，通古今之变。', author: '司马迁', source: '报任安书', theme: '志向' },
  { id: 'q064', text: '有志者事竟成。', author: '《后汉书》', source: '耿弇传', theme: '坚持' },
  { id: 'q065', text: '精诚所至，金石为开。', author: '《后汉书》', source: '广陵思王荆传', theme: '坚持' },
  { id: 'q066', text: '不入虎穴，焉得虎子。', author: '《后汉书》', source: '班超传', theme: '勇气' },
  { id: 'q067', text: '疾风知劲草。', author: '《后汉书》', source: '王霸传', theme: '坚持' },
  { id: 'q068', text: '好读书，不求甚解；每有会意，便欣然忘食。', author: '陶渊明', source: '五柳先生传', theme: '读书' },
  { id: 'q069', text: '盛年不重来，一日难再晨。', author: '陶渊明', source: '杂诗', theme: '时间' },
  { id: 'q070', text: '奇文共欣赏，疑义相与析。', author: '陶渊明', source: '移居', theme: '读书' },
  { id: 'q071', text: '采菊东篱下，悠然见南山。', author: '陶渊明', source: '饮酒', theme: '美好' },
  { id: 'q072', text: '老骥伏枥，志在千里。', author: '曹操', source: '龟虽寿', theme: '志向' },
  { id: 'q073', text: '山不厌高，海不厌深。', author: '曹操', source: '短歌行', theme: '志向' },

  // ---------- 唐诗 ----------
  { id: 'q074', text: '读书破万卷，下笔如有神。', author: '杜甫', source: '奉赠韦左丞丈二十二韵', theme: '读书' },
  { id: 'q075', text: '会当凌绝顶，一览众山小。', author: '杜甫', source: '望岳', theme: '志向' },
  { id: 'q076', text: '长风破浪会有时，直挂云帆济沧海。', author: '李白', source: '行路难', theme: '乐观' },
  { id: 'q077', text: '天生我材必有用。', author: '李白', source: '将进酒', theme: '志向' },
  { id: 'q078', text: '大鹏一日同风起，扶摇直上九万里。', author: '李白', source: '上李邕', theme: '志向' },
  { id: 'q079', text: '少年负壮气，奋烈自有时。', author: '李白', source: '少年行', theme: '志向' },
  { id: 'q080', text: '举头望明月，低头思故乡。', author: '李白', source: '静夜思', theme: '亲情' },
  { id: 'q081', text: '飞流直下三千尺，疑是银河落九天。', author: '李白', source: '望庐山瀑布', theme: '美好' },
  { id: 'q082', text: '两岸猿声啼不住，轻舟已过万重山。', author: '李白', source: '早发白帝城', theme: '乐观' },
  { id: 'q083', text: '欲穷千里目，更上一层楼。', author: '王之涣', source: '登鹳雀楼', theme: '志向' },
  { id: 'q084', text: '海内存知己，天涯若比邻。', author: '王勃', source: '送杜少府之任蜀州', theme: '友谊' },
  { id: 'q085', text: '野火烧不尽，春风吹又生。', author: '白居易', source: '赋得古原草送别', theme: '坚持' },
  { id: 'q086', text: '日出江花红胜火，春来江水绿如蓝。', author: '白居易', source: '忆江南', theme: '美好' },
  { id: 'q087', text: '大漠孤烟直，长河落日圆。', author: '王维', source: '使至塞上', theme: '美好' },
  { id: 'q088', text: '明月松间照，清泉石上流。', author: '王维', source: '山居秋暝', theme: '美好' },
  { id: 'q089', text: '海上生明月，天涯共此时。', author: '张九龄', source: '望月怀远', theme: '亲情' },
  { id: 'q090', text: '春种一粒粟，秋收万颗子。', author: '李绅', source: '悯农', theme: '积累' },
  { id: 'q091', text: '谁言寸草心，报得三春晖。', author: '孟郊', source: '游子吟', theme: '亲情' },
  { id: 'q092', text: '少壮不努力，老大徒伤悲。', author: '汉乐府', source: '长歌行', theme: '时间' },
  { id: 'q093', text: '黑发不知勤学早，白首方悔读书迟。', author: '颜真卿', source: '劝学', theme: '时间' },
  { id: 'q094', text: '三更灯火五更鸡，正是男儿读书时。', author: '颜真卿', source: '劝学', theme: '勤学' },
  { id: 'q095', text: '业精于勤，荒于嬉；行成于思，毁于随。', author: '韩愈', source: '进学解', theme: '勤学' },
  { id: 'q096', text: '天街小雨润如酥，草色遥看近却无。', author: '韩愈', source: '早春呈水部张十八员外', theme: '美好' },
  { id: 'q097', text: '十年磨一剑。', author: '贾岛', source: '剑客', theme: '积累' },
  { id: 'q098', text: '少年辛苦终身事，莫向光阴惰寸功。', author: '杜荀鹤', source: '题弟侄书堂', theme: '时间' },

  // ---------- 宋 ----------
  { id: 'q099', text: '山重水复疑无路，柳暗花明又一村。', author: '陆游', source: '游山西村', theme: '乐观' },
  { id: 'q100', text: '纸上得来终觉浅，绝知此事要躬行。', author: '陆游', source: '冬夜读书示子聿', theme: '行动' },
  { id: 'q101', text: '问渠那得清如许？为有源头活水来。', author: '朱熹', source: '观书有感', theme: '读书' },
  { id: 'q102', text: '读书之法，在循序而渐进，熟读而精思。', author: '朱熹', theme: '方法' },
  { id: 'q103', text: '为学之道，莫先于穷理；穷理之要，必在于读书。', author: '朱熹', theme: '读书' },
  { id: 'q104', text: '少年易学老难成，一寸光阴不可轻。', author: '朱熹', source: '偶成', theme: '时间' },
  { id: 'q105', text: '等闲识得东风面，万紫千红总是春。', author: '朱熹', source: '春日', theme: '美好' },
  { id: 'q106', text: '旧书不厌百回读，熟读深思子自知。', author: '苏轼', source: '送安惇秀才失解西归', theme: '读书' },
  { id: 'q107', text: '腹有诗书气自华。', author: '苏轼', source: '和董传留别', theme: '读书' },
  { id: 'q108', text: '竹外桃花三两枝，春江水暖鸭先知。', author: '苏轼', source: '惠崇春江晚景', theme: '美好' },
  { id: 'q109', text: '但愿人长久，千里共婵娟。', author: '苏轼', source: '水调歌头', theme: '亲情' },
  { id: 'q110', text: '不畏浮云遮望眼，自缘身在最高层。', author: '王安石', source: '登飞来峰', theme: '志向' },
  { id: 'q111', text: '千磨万击还坚劲，任尔东西南北风。', author: '郑燮', source: '竹石', theme: '坚持' },
  { id: 'q112', text: '咬定青山不放松，立根原在破岩中。', author: '郑燮', source: '竹石', theme: '坚持' },
  { id: 'q113', text: '沉舟侧畔千帆过，病树前头万木春。', author: '刘禹锡', source: '酬乐天扬州初逢席上见赠', theme: '乐观' },
  { id: 'q114', text: '千淘万漉虽辛苦，吹尽狂沙始到金。', author: '刘禹锡', source: '浪淘沙', theme: '坚持' },
  { id: 'q115', text: '自古逢秋悲寂寥，我言秋日胜春朝。', author: '刘禹锡', source: '秋词', theme: '乐观' },
  { id: 'q116', text: '小荷才露尖尖角，早有蜻蜓立上头。', author: '杨万里', source: '小池', theme: '美好' },
  { id: 'q117', text: '接天莲叶无穷碧，映日荷花别样红。', author: '杨万里', source: '晓出净慈寺送林子方', theme: '美好' },
  { id: 'q118', text: '绳锯木断，水滴石穿。', author: '罗大经', source: '鹤林玉露', theme: '坚持' },
  { id: 'q119', text: '不要人夸好颜色，只留清气满乾坤。', author: '王冕', source: '墨梅', theme: '品格' },
  { id: 'q120', text: '粉骨碎身浑不怕，要留清白在人间。', author: '于谦', source: '石灰吟', theme: '品格' },

  // ---------- 明清 · 近现代 ----------
  { id: 'q121', text: '读万卷书，行万里路。', author: '董其昌', source: '画禅室随笔', theme: '行动' },
  { id: 'q122', text: '风声雨声读书声，声声入耳；家事国事天下事，事事关心。', author: '顾宪成', source: '东林书院题联', theme: '家国' },
  { id: 'q123', text: '天下兴亡，匹夫有责。', author: '顾炎武', source: '日知录', theme: '家国' },
  { id: 'q124', text: '落红不是无情物，化作春泥更护花。', author: '龚自珍', source: '己亥杂诗', theme: '品格' },
  { id: 'q125', text: '世事洞明皆学问，人情练达即文章。', author: '曹雪芹', source: '红楼梦', theme: '方法' },
  { id: 'q126', text: '其实地上本没有路，走的人多了，也便成了路。', author: '鲁迅', source: '故乡', theme: '行动' },
  { id: 'q127', text: '哪里有天才，我是把别人喝咖啡的工夫都用在工作上了。', author: '鲁迅', theme: '勤学' },
  { id: 'q128', text: '时间就像海绵里的水，只要愿意挤，总还是有的。', author: '鲁迅', theme: '时间' },
  { id: 'q129', text: '读书好，多读书，读好书。', author: '冰心', source: '忆读书', theme: '读书' },
  { id: 'q130', text: '聪明在于勤奋，天才在于积累。', author: '华罗庚', theme: '积累' },

  // ---------- 增广贤文 · 谚语 ----------
  { id: 'q131', text: '一寸光阴一寸金，寸金难买寸光阴。', author: '《增广贤文》', theme: '时间' },
  { id: 'q132', text: '书到用时方恨少，事非经过不知难。', author: '《增广贤文》', theme: '读书' },
  { id: 'q133', text: '一年之计在于春，一日之计在于晨。', author: '《增广贤文》', theme: '时间' },
  { id: 'q134', text: '学如逆水行舟，不进则退。', author: '《增广贤文》', theme: '勤学' },
  { id: 'q135', text: '莫道君行早，更有早行人。', author: '《增广贤文》', theme: '谦虚' },
  { id: 'q136', text: '路遥知马力，日久见人心。', author: '《增广贤文》', theme: '友谊' },
  { id: 'q137', text: '读书须用意，一字值千金。', author: '《增广贤文》', theme: '读书' },
  { id: 'q138', text: '良药苦口利于病，忠言逆耳利于行。', author: '《孔子家语》', source: '六本', theme: '品格' },
  { id: 'q139', text: '只要功夫深，铁杵磨成针。', author: '民间谚语', theme: '坚持' },
  { id: 'q140', text: '冰冻三尺，非一日之寒。', author: '民间谚语', theme: '积累' },
  { id: 'q141', text: '失败乃成功之母。', author: '民间谚语', theme: '勇气' },
  { id: 'q142', text: '良好的开端是成功的一半。', author: '欧洲谚语', theme: '行动' },

  // ---------- 外国 · 格言 ----------
  { id: 'q143', text: '知识就是力量。', author: '培根', theme: '读书' },
  { id: 'q144', text: '读书使人充实，讨论使人机智，笔记使人准确。', author: '培根', source: '论读书', theme: '读书' },
  { id: 'q145', text: '读史使人明智，读诗使人灵秀。', author: '培根', source: '论读书', theme: '读书' },
  { id: 'q146', text: '如果你把快乐告诉一个朋友，你将得到两个快乐。', author: '培根', source: '论友谊', theme: '友谊' },
  { id: 'q147', text: '书籍是横渡时间大海的航船。', author: '培根', theme: '读书' },
  { id: 'q148', text: '真理是时间的女儿。', author: '培根', source: '学术的进展', theme: '思辨' },
  { id: 'q149', text: '书籍是人类进步的阶梯。', author: '高尔基', theme: '读书' },
  { id: 'q150', text: '我扑在书上，就像饥饿的人扑在面包上。', author: '高尔基', theme: '读书' },
  { id: 'q151', text: '书是青年人不可分离的生命伴侣和导师。', author: '高尔基', theme: '读书' },
  { id: 'q152', text: '人的知识愈广，人的本身也愈臻完善。', author: '高尔基', theme: '读书' },
  { id: 'q153', text: '天才就是百分之一的灵感加百分之九十九的汗水。', author: '爱迪生', theme: '勤学' },
  { id: 'q154', text: '我没有什么特别的才能，只是热切地好奇。', author: '爱因斯坦', theme: '好奇' },
  { id: 'q155', text: '想象力比知识更重要。', author: '爱因斯坦', theme: '好奇' },
  { id: 'q156', text: '学习知识要善于思考、思考、再思考。', author: '爱因斯坦', theme: '思辨' },
  { id: 'q157', text: '不要为成功而努力，要为做一个有价值的人而努力。', author: '爱因斯坦', theme: '品格' },
  { id: 'q158', text: '一个人的价值，应当看他贡献什么，而不是取得什么。', author: '爱因斯坦', theme: '品格' },
  { id: 'q159', text: '生活中不是缺少美，而是缺少发现美的眼睛。', author: '罗丹', theme: '美好' },
  { id: 'q160', text: '走自己的路，让别人说去吧。', author: '但丁', source: '神曲', theme: '勇气' },
  { id: 'q161', text: '人不能像走兽那样活着，应该追求知识和美德。', author: '但丁', source: '神曲', theme: '品格' },
  { id: 'q162', text: '认识你自己。', author: '德尔菲神庙箴言', theme: '自省' },
  { id: 'q163', text: '未经省察的人生不值得过。', author: '苏格拉底', source: '申辩篇', theme: '思辨' },
  { id: 'q164', text: '我唯一知道的就是我一无所知。', author: '苏格拉底', theme: '谦虚' },
  { id: 'q165', text: '求知是人类的本性。', author: '亚里士多德', source: '形而上学', theme: '好奇' },
  { id: 'q166', text: '吾爱吾师，吾更爱真理。', author: '亚里士多德', theme: '思辨' },
  { id: 'q167', text: '耐心是一切聪明才智的基础。', author: '柏拉图', theme: '坚持' },
  { id: 'q168', text: '人不能两次踏进同一条河流。', author: '赫拉克利特', theme: '思辨' },
  { id: 'q169', text: '唯一不变的是变化本身。', author: '赫拉克利特', theme: '思辨' },
  { id: 'q170', text: '认识自己的无知，是认识世界最可靠的方法。', author: '蒙田', source: '随笔集', theme: '谦虚' },
  { id: 'q171', text: '生命的目的不是知识，而是行动。', author: '赫胥黎', theme: '行动' },
  { id: 'q172', text: '抛弃时间的人，时间也抛弃他。', author: '莎士比亚', theme: '时间' },
  { id: 'q173', text: '书籍是全世界的营养品。', author: '莎士比亚', theme: '读书' },
  { id: 'q174', text: '如果冬天来了，春天还会远吗？', author: '雪莱', source: '西风颂', theme: '乐观' },
  { id: 'q175', text: '读一本好书，就是和许多高尚的人谈话。', author: '歌德', theme: '读书' },
  { id: 'q176', text: '天才只意味着终身不懈的努力。', author: '门捷列夫', theme: '勤学' },
  { id: 'q177', text: '机遇只偏爱那些有准备的头脑。', author: '巴斯德', theme: '方法' },
  { id: 'q178', text: '科学没有国界，科学家却有祖国。', author: '巴斯德', theme: '家国' },
  { id: 'q179', text: '诚实和勤勉，应该成为你永久的伴侣。', author: '富兰克林', theme: '品格' },
  { id: 'q180', text: '勤勉是幸运之母。', author: '富兰克林', theme: '勤学' },
  { id: 'q181', text: '投资知识，收益最高。', author: '富兰克林', theme: '读书' },
  { id: 'q182', text: '重复是学习之母。', author: '狄慈根', theme: '方法' },
  { id: 'q183', text: '好的书籍是最贵重的珍宝。', author: '别林斯基', theme: '读书' },
  { id: 'q184', text: '书是我们时代的生命。', author: '别林斯基', theme: '读书' },
  { id: 'q185', text: '教育不是灌满一桶水，而是点燃一把火。', author: '叶芝', theme: '好奇' },
  { id: 'q186', text: '求知若饥，虚心若愚。', author: '乔布斯', theme: '好奇' },
  { id: 'q187', text: '学习是劳动，是充满思想的劳动。', author: '乌申斯基', theme: '勤学' }
]

/** 句库版本：调整句库排序逻辑时应递增，让旧孩子的顺序重新洗牌 */
export const QUOTE_ORDER_VERSION = 1

/** 每日默认取几句（学习页用第 1 句，首页打卡用第 2 句，互不撞句） */
export const QUOTE_SLOTS = 2

export function quoteById(id: string): Quote | undefined {
  return QUOTES.find((quote) => quote.id === id)
}

/** FNV-1a：把任意字符串变成稳定的 32 位种子 */
function hashSeed(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** mulberry32：确定性伪随机，保证同一孩子每次打开顺序一致 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const orderCache = new Map<string, Quote[]>()

/**
 * 每个孩子一份专属顺序：同一天看到的句子固定，一轮之内不会重复，
 * 不同孩子拿到的顺序也不同，避免哥哥弟弟总是撞到同一句。
 */
export function quoteOrderForChild(childId: string): Quote[] {
  const key = `${childId || 'guest'}|${QUOTE_ORDER_VERSION}`
  const cached = orderCache.get(key)
  if (cached) return cached
  const list = QUOTES.slice()
  const random = mulberry32(hashSeed(key))
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  orderCache.set(key, list)
  return list
}

/** 'YYYY-MM-DD' → 距 1970-01-01 的天数；解析失败返回 0，保证不抛错、不闪屏 */
export function dayNumber(dayKey: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayKey)
  if (!match) return 0
  const stamp = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Math.floor(stamp / 86400000)
}

/**
 * 当天某一句的位置。每天前进 QUOTE_SLOTS 格，所以第 1 句和第 2 句
 * 今天用过的，明天不会再出现，直到整轮用完才循环。
 */
export function dailyQuoteIndex(childId: string, dayKey: string, slot = 0): number {
  const total = QUOTES.length
  const slotSafe = ((slot % QUOTE_SLOTS) + QUOTE_SLOTS) % QUOTE_SLOTS
  const base = dayNumber(dayKey) * QUOTE_SLOTS + slotSafe
  return ((base % total) + total) % total
}

export function dailyQuote(childId: string, dayKey: string, slot = 0): Quote {
  const order = quoteOrderForChild(childId)
  return order[dailyQuoteIndex(childId, dayKey, slot)]
}

export type QuoteSurface = 'study' | 'home' | 'board' | 'tv' | 'device'

const surfaceOrderCache = new Map<string, Quote[]>()

/**
 * 投屏、电视等「大屏」surface 用各自独立的顺序：
 * 学习页和打卡首页靠成对取句保证不撞，大屏则另起一份洗牌，
 * 让电视上的句子跟孩子刚在电脑上看到的不一样。
 */
export function quoteOrderForSurface(childId: string, surface: QuoteSurface): Quote[] {
  const key = `${childId || 'guest'}|${surface}|${QUOTE_ORDER_VERSION}`
  const cached = surfaceOrderCache.get(key)
  if (cached) return cached
  const list = QUOTES.slice()
  const random = mulberry32(hashSeed(key))
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  surfaceOrderCache.set(key, list)
  return list
}

/**
 * 按展示位置取当天的句子：学习页、打卡首页、本机大屏（board）、电视投屏（tv）。
 * 大屏按天以 3 为步长（3 与句库长度互质，一轮仍能走遍全部句子），
 * 撞上学习页/首页当天那两句时顺延，避免同一天同一屏出现重复。
 */
export function surfaceQuote(childId: string, dayKey: string, surface: QuoteSurface): Quote {
  if (surface === 'study') return dailyQuote(childId, dayKey, 0)
  if (surface === 'home') return dailyQuote(childId, dayKey, 1)
  const order = quoteOrderForSurface(childId, surface)
  const total = order.length
  const base = (((dayNumber(dayKey) * 3) % total) + total) % total
  const avoid = new Set([dailyQuote(childId, dayKey, 0).id, dailyQuote(childId, dayKey, 1).id])
  for (let step = 0; step < 8; step += 1) {
    const candidate = order[(base + step) % total]
    if (!avoid.has(candidate.id)) return candidate
  }
  return order[base]
}

/**
 * 「换一句」：从当前位置往后找第一句这次还没出现过的；
 * 全轮都看过了才回到下一句，做到尽量不重复。
 */
export function nextUnseenQuote(
  order: Quote[],
  startIndex: number,
  seenIds: ReadonlySet<string>
): { quote: Quote; index: number } {
  const total = order.length
  const start = ((startIndex % total) + total) % total
  for (let step = 0; step < total; step += 1) {
    const index = (start + step) % total
    const quote = order[index]
    if (!seenIds.has(quote.id)) return { quote, index }
  }
  const index = (start + 1) % total
  return { quote: order[index], index }
}

/** 出处行：古籍类作者本身带书名号，就拼成「《礼记·学记》」，其余拼成「孔子 · 论语·学而」 */
export function quoteSourceLine(quote: Quote): string {
  const author = quote.author
  if (author.startsWith('《') && author.endsWith('》')) {
    if (!quote.source) return author
    return `${author.slice(0, -1)}·${quote.source}》`
  }
  return quote.source ? `${author} · ${quote.source}` : author
}
