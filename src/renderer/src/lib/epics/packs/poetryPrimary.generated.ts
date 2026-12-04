/**
 * 由 `node scripts/sync-primary-poems.mjs` 从「故事猫」小学 1–6 年级诗库自动生成；请勿手改。
 * 覆盖小学 1–6 年级除手编主线外的其余 103 首古诗词（合计覆盖全部 122 首小学古诗）。
 */
import type { EpicStage } from '@shared/epic'

export const PRIMARY_LIBRARY_STAGES: EpicStage[] = [
  {
    "id": "poem_g1_112",
    "chapterId": "open",
    "title": "人之初",
    "emoji": "🪁",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代王应麟的《人之初》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_112",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《人之初》开头的四句接出来。",
      "hints": [
        "第一句是「人之初」。",
        "按顺序接住前四句，到「习相远」。"
      ],
      "data": {
        "poem": {
          "title": "人之初",
          "author": "王应麟",
          "lines": [
            "人之初",
            "性本善",
            "性相近",
            "习相远",
            "苟不教",
            "性乃迁",
            "教之道",
            "贵以专",
            "子不学",
            "非所宜",
            "幼不学",
            "老何为",
            "玉不琢",
            "不成器",
            "人不学",
            "不知义"
          ],
          "pinyin": {
            "不教": "bú jiào"
          }
        },
        "bpm": 92,
        "sequence": [
          "人之初",
          "性本善",
          "性相近",
          "习相远"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g1_002",
    "chapterId": "open",
    "title": "池上",
    "emoji": "🌸",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "跟着小船去采莲，再沿着水面的痕迹找到结尾。",
    "collectibleId": "poem_lib_002",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《池上》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「小娃撑小艇」。",
        "这首诗写的是「小娃采莲」，最后一句是「浮萍一道开」。"
      ],
      "data": {
        "poem": {
          "title": "池上",
          "author": "白居易",
          "lines": [
            "小娃撑小艇",
            "偷采白莲回",
            "不解藏踪迹",
            "浮萍一道开"
          ],
          "hint": "跟着小船去采莲，再沿着水面的痕迹找到结尾。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "小娃撑小艇",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "偷采白莲回",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "不解藏踪迹",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "浮萍一道开",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g1_006",
    "chapterId": "open",
    "title": "风",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "跟着一阵看不见的风，看它吹落叶、催开花、掀巨浪、斜竹林。",
    "collectibleId": "poem_lib_006",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《风》一句句点亮。",
      "hints": [
        "第一句是「解落三秋叶」。",
        "这首诗写的是「看不见的风本领大」，最后一句是「入竹万竿斜」。"
      ],
      "data": {
        "poem": {
          "title": "风",
          "author": "李峤",
          "lines": [
            "解落三秋叶",
            "能开二月花",
            "过江千尺浪",
            "入竹万竿斜"
          ],
          "hint": "跟着一阵看不见的风，看它吹落叶、催开花、掀巨浪、斜竹林。"
        },
        "bpm": 94,
        "sequence": [
          "解落三秋叶",
          "能开二月花",
          "过江千尺浪",
          "入竹万竿斜"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g1_008",
    "chapterId": "open",
    "title": "画",
    "emoji": "🌸",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王维的《画》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_008",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《画》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「远看山有色」。",
        "最后一句是「人来鸟不惊」。"
      ],
      "data": {
        "poem": {
          "title": "画",
          "author": "王维",
          "lines": [
            "远看山有色",
            "近听水无声",
            "春去花还在",
            "人来鸟不惊"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p3",
            "label": "春去花还在",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "人来鸟不惊",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "远看山有色",
            "slot": "s1"
          },
          {
            "id": "p2",
            "label": "近听水无声",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g1_080",
    "chapterId": "open",
    "title": "小池",
    "emoji": "🌸",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "从细细泉水看到尖尖小荷，最后找到停落的蜻蜓。",
    "collectibleId": "poem_lib_080",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《小池》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「泉眼无声惜细流」。",
        "这首诗写的是「初夏小池」，最后一句是「早有蜻蜓立上头」。"
      ],
      "data": {
        "poem": {
          "title": "小池",
          "author": "杨万里",
          "lines": [
            "泉眼无声惜细流",
            "树阴照水爱晴柔",
            "小荷才露尖尖角",
            "早有蜻蜓立上头"
          ],
          "hint": "从细细泉水看到尖尖小荷，最后找到停落的蜻蜓。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "泉眼无声惜细流",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "树阴照水爱晴柔",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "小荷才露尖尖角",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "早有蜻蜓立上头",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g1_007",
    "chapterId": "open",
    "title": "古朗月行(节选)",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李白的《古朗月行(节选)》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_007",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《古朗月行(节选)》一句句点亮。",
      "hints": [
        "第一句是「小时不识月」。",
        "最后一句是「飞在青云端」。"
      ],
      "data": {
        "poem": {
          "title": "古朗月行(节选)",
          "author": "李白",
          "lines": [
            "小时不识月",
            "呼作白玉盘",
            "又疑瑶台镜",
            "飞在青云端"
          ]
        },
        "bpm": 94,
        "sequence": [
          "小时不识月",
          "呼作白玉盘",
          "又疑瑶台镜",
          "飞在青云端"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g1_016",
    "chapterId": "open",
    "title": "悯农二首·其二",
    "emoji": "🌅",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "从田里的汗水一路想到碗里的每一粒米。",
    "collectibleId": "poem_lib_016",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《悯农二首·其二》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「锄禾日当午」。",
        "这首诗写的是「烈日耕作」，最后一句是「粒粒皆辛苦」。"
      ],
      "data": {
        "poem": {
          "title": "悯农二首·其二",
          "author": "李绅",
          "lines": [
            "锄禾日当午",
            "汗滴禾下土",
            "谁知盘中餐",
            "粒粒皆辛苦"
          ],
          "hint": "从田里的汗水一路想到碗里的每一粒米。"
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "锄禾日当午",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "粒粒皆辛苦",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "谁知盘中餐",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "汗滴禾下土",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g1_228",
    "chapterId": "open",
    "title": "江南",
    "emoji": "🌸",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂汉代佚名的《江南》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_228",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《江南》的前四句。",
      "hints": [
        "第一句是「江南可采莲」。",
        "第四句是「鱼戏莲叶东」。"
      ],
      "data": {
        "poem": {
          "title": "江南",
          "author": "佚名",
          "lines": [
            "江南可采莲",
            "莲叶何田田",
            "鱼戏莲叶间",
            "鱼戏莲叶东",
            "鱼戏莲叶西",
            "鱼戏莲叶南",
            "鱼戏莲叶北"
          ]
        },
        "bpm": 94,
        "sequence": [
          "江南可采莲",
          "莲叶何田田",
          "鱼戏莲叶间",
          "鱼戏莲叶东"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g2_023",
    "chapterId": "open",
    "title": "寻隐者不遇",
    "emoji": "⛰️",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代贾岛的《寻隐者不遇》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_023",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《寻隐者不遇》一句句点亮。",
      "hints": [
        "第一句是「松下问童子」。",
        "最后一句是「云深不知处」。"
      ],
      "data": {
        "poem": {
          "title": "寻隐者不遇",
          "author": "贾岛",
          "lines": [
            "松下问童子",
            "言师采药去",
            "只在此山中",
            "云深不知处"
          ]
        },
        "bpm": 94,
        "sequence": [
          "松下问童子",
          "言师采药去",
          "只在此山中",
          "云深不知处"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g2_045",
    "chapterId": "open",
    "title": "画鸡",
    "emoji": "❄️",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂明代唐寅的《画鸡》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_045",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《画鸡》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「头上红冠不用裁」。",
        "最后一句是「一叫千门万户开」。"
      ],
      "data": {
        "poem": {
          "title": "画鸡",
          "author": "唐寅",
          "lines": [
            "头上红冠不用裁",
            "满身雪白走将来",
            "平生不敢轻言语",
            "一叫千门万户开"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p4",
            "label": "一叫千门万户开",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "头上红冠不用裁",
            "slot": "s1"
          },
          {
            "id": "p2",
            "label": "满身雪白走将来",
            "slot": "s2"
          },
          {
            "id": "p3",
            "label": "平生不敢轻言语",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g2_015",
    "chapterId": "open",
    "title": "梅花",
    "emoji": "❄️",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "先找到墙角的花，再靠颜色和香味认出梅花。",
    "collectibleId": "poem_lib_015",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《梅花》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「墙角数枝梅」。",
        "这首诗写的是「寒冬梅香」，最后一句是「为有暗香来」。"
      ],
      "data": {
        "poem": {
          "title": "梅花",
          "author": "王安石",
          "lines": [
            "墙角数枝梅",
            "凌寒独自开",
            "遥知不是雪",
            "为有暗香来"
          ],
          "hint": "先找到墙角的花，再靠颜色和香味认出梅花。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "墙角数枝梅",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "凌寒独自开",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "遥知不是雪",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "为有暗香来",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g2_081",
    "chapterId": "open",
    "title": "小儿垂钓",
    "emoji": "🐦",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代胡令能的《小儿垂钓》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_081",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《小儿垂钓》一句句点亮。",
      "hints": [
        "第一句是「蓬头稚子学垂纶」。",
        "最后一句是「怕得鱼惊不应人」。"
      ],
      "data": {
        "poem": {
          "title": "小儿垂钓",
          "author": "胡令能",
          "lines": [
            "蓬头稚子学垂纶",
            "侧坐莓苔草映身",
            "路人借问遥招手",
            "怕得鱼惊不应人"
          ],
          "pinyin": {
            "不应人": "bú yìng rén"
          }
        },
        "bpm": 94,
        "sequence": [
          "蓬头稚子学垂纶",
          "侧坐莓苔草映身",
          "路人借问遥招手",
          "怕得鱼惊不应人"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g2_026",
    "chapterId": "open",
    "title": "敕勒歌",
    "emoji": "⛰️",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂南北朝代乐府诗集的《敕勒歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_026",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《敕勒歌》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「敕勒川」。",
        "最后一句是「风吹草低见牛羊」。"
      ],
      "data": {
        "poem": {
          "title": "敕勒歌",
          "author": "乐府诗集",
          "lines": [
            "敕勒川",
            "阴山下",
            "天似穹庐",
            "笼盖四野",
            "天苍苍",
            "野茫茫",
            "风吹草低见牛羊"
          ],
          "pinyin": {
            "见牛羊": "xiàn niú yáng"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "敕勒川",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "阴山下",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "天似穹庐",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "笼盖四野",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "天苍苍",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "野茫茫",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "风吹草低见牛羊",
            "emoji": "🪶"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g2_086",
    "chapterId": "open",
    "title": "咏柳",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "把柳树想成一件碧玉衣裳，猜猜是谁裁出了细叶。",
    "collectibleId": "poem_lib_086",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《咏柳》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「碧玉妆成一树高」。",
        "这首诗写的是「春风裁柳」，最后一句是「二月春风似剪刀」。"
      ],
      "data": {
        "poem": {
          "title": "咏柳",
          "author": "贺知章",
          "lines": [
            "碧玉妆成一树高",
            "万条垂下绿丝绦",
            "不知细叶谁裁出",
            "二月春风似剪刀"
          ],
          "pinyin": {
            "似剪刀": "sì jiǎn dāo"
          },
          "hint": "把柳树想成一件碧玉衣裳，猜猜是谁裁出了细叶。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "碧玉妆成一树高",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "万条垂下绿丝绦",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "不知细叶谁裁出",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "二月春风似剪刀",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g2_053",
    "chapterId": "open",
    "title": "绝句",
    "emoji": "❄️",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "一行一句像四扇窗：黄鹂、白鹭、雪山和船。",
    "collectibleId": "poem_lib_053",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《绝句》一句句点亮。",
      "hints": [
        "第一句是「两个黄鹂鸣翠柳」。",
        "这首诗写的是「窗含四季山水」，最后一句是「门泊东吴万里船」。"
      ],
      "data": {
        "poem": {
          "title": "绝句",
          "author": "杜甫",
          "lines": [
            "两个黄鹂鸣翠柳",
            "一行白鹭上青天",
            "窗含西岭千秋雪",
            "门泊东吴万里船"
          ],
          "pinyin": {
            "一行白鹭": "yì háng bái lù"
          },
          "hint": "一行一句像四扇窗：黄鹂、白鹭、雪山和船。"
        },
        "bpm": 94,
        "sequence": [
          "两个黄鹂鸣翠柳",
          "一行白鹭上青天",
          "窗含西岭千秋雪",
          "门泊东吴万里船"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g2_082",
    "chapterId": "open",
    "title": "晓出净慈寺送林子方",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代杨万里的《晓出净慈寺送林子方》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_082",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《晓出净慈寺送林子方》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「毕竟西湖六月中」。",
        "最后一句是「映日荷花别样红」。"
      ],
      "data": {
        "poem": {
          "title": "晓出净慈寺送林子方",
          "author": "杨万里",
          "lines": [
            "毕竟西湖六月中",
            "风光不与四时同",
            "接天莲叶无穷碧",
            "映日荷花别样红"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "风光不与四时同",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "毕竟西湖六月中",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "接天莲叶无穷碧",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "映日荷花别样红",
            "slot": "s4"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g2_024",
    "chapterId": "open",
    "title": "夜宿山寺",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "跟着想象越爬越高，再轻轻收住声音。",
    "collectibleId": "poem_lib_024",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《夜宿山寺》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「危楼高百尺」。",
        "这首诗写的是「高楼摘星」，最后一句是「恐惊天上人」。"
      ],
      "data": {
        "poem": {
          "title": "夜宿山寺",
          "author": "李白",
          "lines": [
            "危楼高百尺",
            "手可摘星辰",
            "不敢高声语",
            "恐惊天上人"
          ],
          "hint": "跟着想象越爬越高，再轻轻收住声音。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "危楼高百尺",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "手可摘星辰",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "不敢高声语",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "恐惊天上人",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g2_103",
    "chapterId": "open",
    "title": "赋得古原草送别",
    "emoji": "🌸",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代白居易的《赋得古原草送别》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_103",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《赋得古原草送别》的前四句。",
      "hints": [
        "第一句是「离离原上草」。",
        "第四句是「春风吹又生」。"
      ],
      "data": {
        "poem": {
          "title": "赋得古原草送别",
          "author": "白居易",
          "lines": [
            "离离原上草",
            "一岁一枯荣",
            "野火烧不尽",
            "春风吹又生",
            "远芳侵古道",
            "晴翠接荒城",
            "又送王孙去",
            "萋萋满别情"
          ]
        },
        "bpm": 94,
        "sequence": [
          "离离原上草",
          "一岁一枯荣",
          "野火烧不尽",
          "春风吹又生"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g2_017",
    "chapterId": "open",
    "title": "悯农二首·其一",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李绅的《悯农二首·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_017",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《悯农二首·其一》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「春种一粒粟」。",
        "最后一句是「农夫犹饿死」。"
      ],
      "data": {
        "poem": {
          "title": "悯农二首·其一",
          "author": "李绅",
          "lines": [
            "春种一粒粟",
            "秋收万颗子",
            "四海无闲田",
            "农夫犹饿死"
          ],
          "pinyin": {
            "春种": "chūn zhòng"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "秋收万颗子",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "农夫犹饿死",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "春种一粒粟",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "四海无闲田",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g2_025",
    "chapterId": "open",
    "title": "舟夜书所见",
    "emoji": "🌕",
    "ageBands": [
      "lower",
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂清代查慎行的《舟夜书所见》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_025",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《舟夜书所见》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「月黑见渔灯」。",
        "最后一句是「散作满河星」。"
      ],
      "data": {
        "poem": {
          "title": "舟夜书所见",
          "author": "查慎行",
          "lines": [
            "月黑见渔灯",
            "孤光一点萤",
            "微微风簇浪",
            "散作满河星"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "月黑见渔灯",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "孤光一点萤",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "微微风簇浪",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "散作满河星",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g3_091",
    "chapterId": "open",
    "title": "赠刘景文",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代苏轼的《赠刘景文》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_091",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《赠刘景文》一句句点亮。",
      "hints": [
        "第一句是「荷尽已无擎雨盖」。",
        "最后一句是「最是橙黄橘绿时」。"
      ],
      "data": {
        "poem": {
          "title": "赠刘景文",
          "author": "苏轼",
          "lines": [
            "荷尽已无擎雨盖",
            "菊残犹有傲霜枝",
            "一年好景君须记",
            "最是橙黄橘绿时"
          ]
        },
        "bpm": 94,
        "sequence": [
          "荷尽已无擎雨盖",
          "菊残犹有傲霜枝",
          "一年好景君须记",
          "最是橙黄橘绿时"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g3_084",
    "chapterId": "open",
    "title": "夜书所见",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代叶绍翁的《夜书所见》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_084",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《夜书所见》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「萧萧梧叶送寒声」。",
        "最后一句是「夜深篱落一灯明」。"
      ],
      "data": {
        "poem": {
          "title": "夜书所见",
          "author": "叶绍翁",
          "lines": [
            "萧萧梧叶送寒声",
            "江上秋风动客情",
            "知有儿童挑促织",
            "夜深篱落一灯明"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "萧萧梧叶送寒声",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "知有儿童挑促织",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "夜深篱落一灯明",
            "slot": "s4"
          },
          {
            "id": "p2",
            "label": "江上秋风动客情",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g3_078",
    "chapterId": "open",
    "title": "望天门山",
    "emoji": "⛰️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李白的《望天门山》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_078",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《望天门山》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「天门中断楚江开」。",
        "最后一句是「孤帆一片日边来」。"
      ],
      "data": {
        "poem": {
          "title": "望天门山",
          "author": "李白",
          "lines": [
            "天门中断楚江开",
            "碧水东流至此回",
            "两岸青山相对出",
            "孤帆一片日边来"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "天门中断楚江开",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "碧水东流至此回",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "两岸青山相对出",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "孤帆一片日边来",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g3_085",
    "chapterId": "open",
    "title": "饮湖上初晴后雨二首·其二",
    "emoji": "⛰️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代苏轼的《饮湖上初晴后雨二首·其二》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_085",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《饮湖上初晴后雨二首·其二》一句句点亮。",
      "hints": [
        "第一句是「水光潋滟晴方好」。",
        "最后一句是「淡妆浓抹总相宜」。"
      ],
      "data": {
        "poem": {
          "title": "饮湖上初晴后雨二首·其二",
          "author": "苏轼",
          "lines": [
            "水光潋滟晴方好",
            "山色空蒙雨亦奇",
            "欲把西湖比西子",
            "淡妆浓抹总相宜"
          ]
        },
        "bpm": 94,
        "sequence": [
          "水光潋滟晴方好",
          "山色空蒙雨亦奇",
          "欲把西湖比西子",
          "淡妆浓抹总相宜"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g3_076",
    "chapterId": "open",
    "title": "望洞庭",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代刘禹锡的《望洞庭》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_076",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《望洞庭》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「湖光秋月两相和」。",
        "最后一句是「白银盘里一青螺」。"
      ],
      "data": {
        "poem": {
          "title": "望洞庭",
          "author": "刘禹锡",
          "lines": [
            "湖光秋月两相和",
            "潭面无风镜未磨",
            "遥望洞庭山水翠",
            "白银盘里一青螺"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "湖光秋月两相和",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "白银盘里一青螺",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "遥望洞庭山水翠",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "潭面无风镜未磨",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g3_021",
    "chapterId": "open",
    "title": "所见",
    "emoji": "🐦",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "记住牧童从放声歌唱到忽然安静的变化。",
    "collectibleId": "poem_lib_021",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《所见》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「牧童骑黄牛」。",
        "这首诗写的是「牧童捕蝉」，最后一句是「忽然闭口立」。"
      ],
      "data": {
        "poem": {
          "title": "所见",
          "author": "袁枚",
          "lines": [
            "牧童骑黄牛",
            "歌声振林樾",
            "意欲捕鸣蝉",
            "忽然闭口立"
          ],
          "hint": "记住牧童从放声歌唱到忽然安静的变化。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "牧童骑黄牛",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "歌声振林樾",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "意欲捕鸣蝉",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "忽然闭口立",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g3_030",
    "chapterId": "open",
    "title": "采莲曲",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王昌龄的《采莲曲》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_030",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《采莲曲》一句句点亮。",
      "hints": [
        "第一句是「荷叶罗裙一色裁」。",
        "最后一句是「闻歌始觉有人来」。"
      ],
      "data": {
        "poem": {
          "title": "采莲曲",
          "author": "王昌龄",
          "lines": [
            "荷叶罗裙一色裁",
            "芙蓉向脸两边开",
            "乱入池中看不见",
            "闻歌始觉有人来"
          ]
        },
        "bpm": 94,
        "sequence": [
          "荷叶罗裙一色裁",
          "芙蓉向脸两边开",
          "乱入池中看不见",
          "闻歌始觉有人来"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g3_064",
    "chapterId": "open",
    "title": "三衢道中",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代曾几的《三衢道中》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_064",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《三衢道中》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「梅子黄时日日晴」。",
        "最后一句是「添得黄鹂四五声」。"
      ],
      "data": {
        "poem": {
          "title": "三衢道中",
          "author": "曾几",
          "lines": [
            "梅子黄时日日晴",
            "小溪泛尽却山行",
            "绿阴不减来时路",
            "添得黄鹂四五声"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "梅子黄时日日晴",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "添得黄鹂四五声",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "绿阴不减来时路",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "小溪泛尽却山行",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g3_090",
    "chapterId": "open",
    "title": "早发白帝城",
    "emoji": "⛰️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "从彩云出发，听着猿声，让轻舟一路飞回江陵。",
    "collectibleId": "poem_lib_090",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《早发白帝城》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「朝辞白帝彩云间」。",
        "这首诗写的是「轻舟千里」，最后一句是「轻舟已过万重山」。"
      ],
      "data": {
        "poem": {
          "title": "早发白帝城",
          "author": "李白",
          "lines": [
            "朝辞白帝彩云间",
            "千里江陵一日还",
            "两岸猿声啼不住",
            "轻舟已过万重山"
          ],
          "pinyin": {
            "朝辞白帝": "zhāo cí bái dì",
            "一日还": "yí rì huán",
            "万重山": "wàn chóng shān"
          },
          "hint": "从彩云出发，听着猿声，让轻舟一路飞回江陵。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "朝辞白帝彩云间",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "千里江陵一日还",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "两岸猿声啼不住",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "轻舟已过万重山",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g3_088",
    "chapterId": "open",
    "title": "元日",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "听爆竹、迎春风、看朝阳，最后给家门换上新桃符。",
    "collectibleId": "poem_lib_088",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《元日》一句句点亮。",
      "hints": [
        "第一句是「爆竹声中一岁除」。",
        "这首诗写的是「新年换桃符」，最后一句是「总把新桃换旧符」。"
      ],
      "data": {
        "poem": {
          "title": "元日",
          "author": "王安石",
          "lines": [
            "爆竹声中一岁除",
            "春风送暖入屠苏",
            "千门万户曈曈日",
            "总把新桃换旧符"
          ],
          "hint": "听爆竹、迎春风、看朝阳，最后给家门换上新桃符。"
        },
        "bpm": 94,
        "sequence": [
          "爆竹声中一岁除",
          "春风送暖入屠苏",
          "千门万户曈曈日",
          "总把新桃换旧符"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g3_012",
    "chapterId": "open",
    "title": "绝句",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代杜甫的《绝句》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_012",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《绝句》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「迟日江山丽」。",
        "最后一句是「沙暖睡鸳鸯」。"
      ],
      "data": {
        "poem": {
          "title": "绝句",
          "author": "杜甫",
          "lines": [
            "迟日江山丽",
            "春风花草香",
            "泥融飞燕子",
            "沙暖睡鸳鸯"
          ],
          "pinyin": {
            "燕子": "yàn zi"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "迟日江山丽",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "泥融飞燕子",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "沙暖睡鸳鸯",
            "slot": "s4"
          },
          {
            "id": "p2",
            "label": "春风花草香",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g3_062",
    "chapterId": "open",
    "title": "清明",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "跟着细雨中的行人问一次路，就能找到杏花村。",
    "collectibleId": "poem_lib_062",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《清明》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「清明时节雨纷纷」。",
        "这首诗写的是「清明雨中问路」，最后一句是「牧童遥指杏花村」。"
      ],
      "data": {
        "poem": {
          "title": "清明",
          "author": "杜牧",
          "lines": [
            "清明时节雨纷纷",
            "路上行人欲断魂",
            "借问酒家何处有",
            "牧童遥指杏花村"
          ],
          "hint": "跟着细雨中的行人问一次路，就能找到杏花村。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "清明时节雨纷纷",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "路上行人欲断魂",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "借问酒家何处有",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "牧童遥指杏花村",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g3_101",
    "chapterId": "open",
    "title": "守株待兔",
    "emoji": "🐦",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂先秦代韩非子的《守株待兔》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_101",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《守株待兔》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「宋人有耕者」。",
        "最后一句是「而身为宋国笑」。"
      ],
      "data": {
        "poem": {
          "title": "守株待兔",
          "author": "韩非子",
          "lines": [
            "宋人有耕者",
            "田中有株",
            "兔走触株",
            "折颈而死",
            "因释其耒而守株",
            "冀复得兔",
            "兔不可复得",
            "而身为宋国笑"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "宋人有耕者",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "田中有株",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "兔走触株",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "折颈而死",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "因释其耒而守株",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "冀复得兔",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "兔不可复得",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "而身为宋国笑",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g3_033",
    "chapterId": "open",
    "title": "滁州西涧",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代韦应物的《滁州西涧》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_033",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《滁州西涧》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「独怜幽草涧边生」。",
        "最后一句是「野渡无人舟自横」。"
      ],
      "data": {
        "poem": {
          "title": "滁州西涧",
          "author": "韦应物",
          "lines": [
            "独怜幽草涧边生",
            "上有黄鹂深树鸣",
            "春潮带雨晚来急",
            "野渡无人舟自横"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p4",
            "label": "野渡无人舟自横",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "独怜幽草涧边生",
            "slot": "s1"
          },
          {
            "id": "p2",
            "label": "上有黄鹂深树鸣",
            "slot": "s2"
          },
          {
            "id": "p3",
            "label": "春潮带雨晚来急",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g3_048",
    "chapterId": "open",
    "title": "惠崇春江晚景",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代苏轼的《惠崇春江晚景》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_048",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《惠崇春江晚景》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「竹外桃花三两枝」。",
        "最后一句是「正是河豚欲上时」。"
      ],
      "data": {
        "poem": {
          "title": "惠崇春江晚景",
          "author": "苏轼",
          "lines": [
            "竹外桃花三两枝",
            "春江水暖鸭先知",
            "蒌蒿满地芦芽短",
            "正是河豚欲上时"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "竹外桃花三两枝",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "春江水暖鸭先知",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "蒌蒿满地芦芽短",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "正是河豚欲上时",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g3_095",
    "chapterId": "open",
    "title": "司马光",
    "emoji": "🌊",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代佚名的《司马光》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_095",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《司马光》的前四句。",
      "hints": [
        "第一句是「群儿戏于庭」。",
        "第四句是「众皆弃去」。"
      ],
      "data": {
        "poem": {
          "title": "司马光",
          "author": "佚名",
          "lines": [
            "群儿戏于庭",
            "一儿登瓮",
            "足跌没水中",
            "众皆弃去",
            "光持石击瓮破之",
            "水迸",
            "儿得活"
          ]
        },
        "bpm": 94,
        "sequence": [
          "群儿戏于庭",
          "一儿登瓮",
          "足跌没水中",
          "众皆弃去"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g4_059",
    "chapterId": "open",
    "title": "暮江吟",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代白居易的《暮江吟》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_059",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《暮江吟》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「一道残阳铺水中」。",
        "最后一句是「露似真珠月似弓」。"
      ],
      "data": {
        "poem": {
          "title": "暮江吟",
          "author": "白居易",
          "lines": [
            "一道残阳铺水中",
            "半江瑟瑟半江红",
            "可怜九月初三夜",
            "露似真珠月似弓"
          ],
          "pinyin": {
            "铺水中": "pū shuǐ zhōng",
            "露似": "lù sì",
            "月似": "yuè sì"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "半江瑟瑟半江红",
            "slot": "s2"
          },
          {
            "id": "p3",
            "label": "可怜九月初三夜",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "露似真珠月似弓",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "一道残阳铺水中",
            "slot": "s1"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g4_099",
    "chapterId": "open",
    "title": "精卫填海",
    "emoji": "⛰️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂先秦代《山海经·北山经》的《精卫填海》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_099",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《精卫填海》的前四句。",
      "hints": [
        "第一句是「炎帝之少女」。",
        "第四句是「溺而不返」。"
      ],
      "data": {
        "poem": {
          "title": "精卫填海",
          "author": "《山海经·北山经》",
          "lines": [
            "炎帝之少女",
            "名曰女娃",
            "女娃游于东海",
            "溺而不返",
            "故为精卫",
            "常衔西山之木石",
            "以堙于东海"
          ],
          "pinyin": {
            "少女": "shào nǚ"
          }
        },
        "bpm": 94,
        "sequence": [
          "炎帝之少女",
          "名曰女娃",
          "女娃游于东海",
          "溺而不返"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g4_038",
    "chapterId": "open",
    "title": "大林寺桃花",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代白居易的《大林寺桃花》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_038",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《大林寺桃花》一句句点亮。",
      "hints": [
        "第一句是「人间四月芳菲尽」。",
        "最后一句是「不知转入此中来」。"
      ],
      "data": {
        "poem": {
          "title": "大林寺桃花",
          "author": "白居易",
          "lines": [
            "人间四月芳菲尽",
            "山寺桃花始盛开",
            "长恨春归无觅处",
            "不知转入此中来"
          ]
        },
        "bpm": 94,
        "sequence": [
          "人间四月芳菲尽",
          "山寺桃花始盛开",
          "长恨春归无觅处",
          "不知转入此中来"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g4_083",
    "chapterId": "open",
    "title": "雪梅",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代卢钺的《雪梅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_083",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《雪梅》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「梅雪争春未肯降」。",
        "最后一句是「雪却输梅一段香」。"
      ],
      "data": {
        "poem": {
          "title": "雪梅",
          "author": "卢钺",
          "lines": [
            "梅雪争春未肯降",
            "骚人阁笔费评章",
            "梅须逊雪三分白",
            "雪却输梅一段香"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "骚人阁笔费评章",
            "slot": "s2"
          },
          {
            "id": "p3",
            "label": "梅须逊雪三分白",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "雪却输梅一段香",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "梅雪争春未肯降",
            "slot": "s1"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g4_022",
    "chapterId": "open",
    "title": "夏日绝句",
    "emoji": "🌊",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代李清照的《夏日绝句》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_022",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《夏日绝句》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「生当作人杰」。",
        "最后一句是「不肯过江东」。"
      ],
      "data": {
        "poem": {
          "title": "夏日绝句",
          "author": "李清照",
          "lines": [
            "生当作人杰",
            "死亦为鬼雄",
            "至今思项羽",
            "不肯过江东"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "生当作人杰",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "死亦为鬼雄",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "至今思项羽",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "不肯过江东",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g4_031",
    "chapterId": "open",
    "title": "嫦娥",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李商隐的《嫦娥》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_031",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《嫦娥》一句句点亮。",
      "hints": [
        "第一句是「云母屏风烛影深」。",
        "最后一句是「碧海青天夜夜心」。"
      ],
      "data": {
        "poem": {
          "title": "嫦娥",
          "author": "李商隐",
          "lines": [
            "云母屏风烛影深",
            "长河渐落晓星沉",
            "嫦娥应悔偷灵药",
            "碧海青天夜夜心"
          ]
        },
        "bpm": 94,
        "sequence": [
          "云母屏风烛影深",
          "长河渐落晓星沉",
          "嫦娥应悔偷灵药",
          "碧海青天夜夜心"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g4_029",
    "chapterId": "open",
    "title": "别董大",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代高适的《别董大》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_029",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《别董大》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「千里黄云白日曛」。",
        "最后一句是「天下谁人不识君」。"
      ],
      "data": {
        "poem": {
          "title": "别董大",
          "author": "高适",
          "lines": [
            "千里黄云白日曛",
            "北风吹雁雪纷纷",
            "莫愁前路无知己",
            "天下谁人不识君"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "北风吹雁雪纷纷",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "天下谁人不识君",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "千里黄云白日曛",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "莫愁前路无知己",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g4_070",
    "chapterId": "open",
    "title": "四时田园杂兴·其二十五",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代范成大的《四时田园杂兴·其二十五》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_070",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《四时田园杂兴·其二十五》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「梅子金黄杏子肥」。",
        "最后一句是「惟有蜻蜓蛱蝶飞」。"
      ],
      "data": {
        "poem": {
          "title": "四时田园杂兴·其二十五",
          "author": "范成大",
          "lines": [
            "梅子金黄杏子肥",
            "麦花雪白菜花稀",
            "日长篱落无人过",
            "惟有蜻蜓蛱蝶飞"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "梅子金黄杏子肥",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "麦花雪白菜花稀",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "日长篱落无人过",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "惟有蜻蜓蛱蝶飞",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g4_111",
    "chapterId": "open",
    "title": "清平乐·村居",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代辛弃疾的《清平乐·村居》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_111",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《清平乐·村居》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「茅檐低小」。",
        "最后一句是「溪头卧剥莲蓬」。"
      ],
      "data": {
        "poem": {
          "title": "清平乐·村居",
          "author": "辛弃疾",
          "lines": [
            "茅檐低小",
            "溪上青青草",
            "醉里吴音相媚好",
            "白发谁家翁媪",
            "大儿锄豆溪东",
            "中儿正织鸡笼",
            "最喜小儿亡赖",
            "溪头卧剥莲蓬"
          ],
          "pinyin": {
            "白发": "bái fà",
            "亡赖": "wú lài"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "茅檐低小",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "溪上青青草",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "醉里吴音相媚好",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "白发谁家翁媪",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "大儿锄豆溪东",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "中儿正织鸡笼",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "最喜小儿亡赖",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "溪头卧剥莲蓬",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g4_073",
    "chapterId": "open",
    "title": "宿新市徐公店",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代杨万里的《宿新市徐公店》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_073",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《宿新市徐公店》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「篱落疏疏一径深」。",
        "最后一句是「飞入菜花无处寻」。"
      ],
      "data": {
        "poem": {
          "title": "宿新市徐公店",
          "author": "杨万里",
          "lines": [
            "篱落疏疏一径深",
            "树头新绿未成阴",
            "儿童急走追黄蝶",
            "飞入菜花无处寻"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "树头新绿未成阴",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "篱落疏疏一径深",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "飞入菜花无处寻",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "儿童急走追黄蝶",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g4_041",
    "chapterId": "open",
    "title": "芙蓉楼送辛渐",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王昌龄的《芙蓉楼送辛渐》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_041",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《芙蓉楼送辛渐》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「寒雨连江夜入吴」。",
        "最后一句是「一片冰心在玉壶」。"
      ],
      "data": {
        "poem": {
          "title": "芙蓉楼送辛渐",
          "author": "王昌龄",
          "lines": [
            "寒雨连江夜入吴",
            "平明送客楚山孤",
            "洛阳亲友如相问",
            "一片冰心在玉壶"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "寒雨连江夜入吴",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "平明送客楚山孤",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "洛阳亲友如相问",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "一片冰心在玉壶",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g4_055",
    "chapterId": "open",
    "title": "凉州词",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王翰的《凉州词》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_055",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《凉州词》一句句点亮。",
      "hints": [
        "第一句是「葡萄美酒夜光杯」。",
        "最后一句是「古来征战几人回」。"
      ],
      "data": {
        "poem": {
          "title": "凉州词",
          "author": "王翰",
          "lines": [
            "葡萄美酒夜光杯",
            "欲饮琵琶马上催",
            "醉卧沙场君莫笑",
            "古来征战几人回"
          ],
          "pinyin": {
            "琵琶": "pí pa"
          }
        },
        "bpm": 94,
        "sequence": [
          "葡萄美酒夜光杯",
          "欲饮琵琶马上催",
          "醉卧沙场君莫笑",
          "古来征战几人回"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g4_098",
    "chapterId": "open",
    "title": "囊萤夜读",
    "emoji": "🌕",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代晋书·车胤传的《囊萤夜读》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_098",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《囊萤夜读》的诗碑散开了，把 5 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「胤恭勤不倦」。",
        "最后一句是「以夜继日焉」。"
      ],
      "data": {
        "poem": {
          "title": "囊萤夜读",
          "author": "晋书·车胤传",
          "lines": [
            "胤恭勤不倦",
            "博学多通",
            "家贫不常得油",
            "夏月则练囊盛数十萤火以照书",
            "以夜继日焉"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          },
          {
            "id": "s5",
            "accept": "p5"
          }
        ],
        "pieces": [
          {
            "id": "p3",
            "label": "家贫不常得油",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "夏月则练囊盛数十萤火以照书",
            "slot": "s4"
          },
          {
            "id": "p2",
            "label": "博学多通",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "胤恭勤不倦",
            "slot": "s1"
          },
          {
            "id": "p5",
            "label": "以夜继日焉",
            "slot": "s5"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g4_051",
    "chapterId": "open",
    "title": "江畔独步寻花·其五",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代杜甫的《江畔独步寻花·其五》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_051",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《江畔独步寻花·其五》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「黄师塔前江水东」。",
        "最后一句是「可爱深红爱浅红」。"
      ],
      "data": {
        "poem": {
          "title": "江畔独步寻花·其五",
          "author": "杜甫",
          "lines": [
            "黄师塔前江水东",
            "春光懒困倚微风",
            "桃花一簇开无主",
            "可爱深红爱浅红"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "黄师塔前江水东",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "春光懒困倚微风",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "桃花一簇开无主",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "可爱深红爱浅红",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g4_040",
    "chapterId": "open",
    "title": "蜂",
    "emoji": "🌸",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "跟着小蜜蜂飞遍山野采花蜜，想想它的辛苦到底为了谁。",
    "collectibleId": "poem_lib_040",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《蜂》一句句点亮。",
      "hints": [
        "第一句是「不论平地与山尖」。",
        "这首诗写的是「忙碌的小蜜蜂」，最后一句是「为谁辛苦为谁甜」。"
      ],
      "data": {
        "poem": {
          "title": "蜂",
          "author": "罗隐",
          "lines": [
            "不论平地与山尖",
            "无限风光尽被占",
            "采得百花成蜜后",
            "为谁辛苦为谁甜"
          ],
          "hint": "跟着小蜜蜂飞遍山野采花蜜，想想它的辛苦到底为了谁。"
        },
        "bpm": 94,
        "sequence": [
          "不论平地与山尖",
          "无限风光尽被占",
          "采得百花成蜜后",
          "为谁辛苦为谁甜"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g4_013",
    "chapterId": "open",
    "title": "鹿柴",
    "emoji": "⛰️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王维的《鹿柴》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_013",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《鹿柴》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「空山不见人」。",
        "最后一句是「复照青苔上」。"
      ],
      "data": {
        "poem": {
          "title": "鹿柴",
          "author": "王维",
          "lines": [
            "空山不见人",
            "但闻人语响",
            "返景入深林",
            "复照青苔上"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "但闻人语响",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "空山不见人",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "复照青苔上",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "返景入深林",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g4_019",
    "chapterId": "open",
    "title": "塞下曲",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代卢纶的《塞下曲》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_019",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《塞下曲》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「月黑雁飞高」。",
        "最后一句是「大雪满弓刀」。"
      ],
      "data": {
        "poem": {
          "title": "塞下曲",
          "author": "卢纶",
          "lines": [
            "月黑雁飞高",
            "单于夜遁逃",
            "欲将轻骑逐",
            "大雪满弓刀"
          ],
          "pinyin": {
            "单于": "chán yú"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "月黑雁飞高",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "单于夜遁逃",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "欲将轻骑逐",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "大雪满弓刀",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g4_058",
    "chapterId": "open",
    "title": "墨梅",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂元代王冕的《墨梅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_058",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《墨梅》一句句点亮。",
      "hints": [
        "第一句是「我家洗砚池头树」。",
        "最后一句是「只留清气满乾坤」。"
      ],
      "data": {
        "poem": {
          "title": "墨梅",
          "author": "王冕",
          "lines": [
            "我家洗砚池头树",
            "朵朵花开淡墨痕",
            "不要人夸好颜色",
            "只留清气满乾坤"
          ]
        },
        "bpm": 94,
        "sequence": [
          "我家洗砚池头树",
          "朵朵花开淡墨痕",
          "不要人夸好颜色",
          "只留清气满乾坤"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g4_108",
    "chapterId": "open",
    "title": "卜算子·咏梅",
    "emoji": "❄️",
    "ageBands": [
      "middle",
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂近现代毛泽东的《卜算子·咏梅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_108",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《卜算子·咏梅》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「风雨送春归」。",
        "最后一句是「她在丛中笑」。"
      ],
      "data": {
        "poem": {
          "title": "卜算子·咏梅",
          "author": "毛泽东",
          "lines": [
            "风雨送春归",
            "飞雪迎春到",
            "已是悬崖百丈冰",
            "犹有花枝俏",
            "俏也不争春",
            "只把春来报",
            "待到山花烂漫时",
            "她在丛中笑"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "风雨送春归",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "飞雪迎春到",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "已是悬崖百丈冰",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "犹有花枝俏",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "俏也不争春",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "只把春来报",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "待到山花烂漫时",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "她在丛中笑",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g5_068",
    "chapterId": "open",
    "title": "示儿",
    "emoji": "🌅",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代陆游的《示儿》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_068",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《示儿》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「死去元知万事空」。",
        "最后一句是「家祭无忘告乃翁」。"
      ],
      "data": {
        "poem": {
          "title": "示儿",
          "author": "陆游",
          "lines": [
            "死去元知万事空",
            "但悲不见九州同",
            "王师北定中原日",
            "家祭无忘告乃翁"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "死去元知万事空",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "但悲不见九州同",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "王师北定中原日",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "家祭无忘告乃翁",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g5_074",
    "chapterId": "open",
    "title": "题临安邸",
    "emoji": "⛰️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代林升的《题临安邸》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_074",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《题临安邸》一句句点亮。",
      "hints": [
        "第一句是「山外青山楼外楼」。",
        "最后一句是「直把杭州作汴州」。"
      ],
      "data": {
        "poem": {
          "title": "题临安邸",
          "author": "林升",
          "lines": [
            "山外青山楼外楼",
            "西湖歌舞几时休",
            "暖风熏得游人醉",
            "直把杭州作汴州"
          ]
        },
        "bpm": 94,
        "sequence": [
          "山外青山楼外楼",
          "西湖歌舞几时休",
          "暖风熏得游人醉",
          "直把杭州作汴州"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g5_049",
    "chapterId": "open",
    "title": "己亥杂诗",
    "emoji": "🐦",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂清代龚自珍的《己亥杂诗》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_049",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《己亥杂诗》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「九州生气恃风雷」。",
        "最后一句是「不拘一格降人材」。"
      ],
      "data": {
        "poem": {
          "title": "己亥杂诗",
          "author": "龚自珍",
          "lines": [
            "九州生气恃风雷",
            "万马齐喑究可哀",
            "我劝天公重抖擞",
            "不拘一格降人材"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "万马齐喑究可哀",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "九州生气恃风雷",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "不拘一格降人材",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "我劝天公重抖擞",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g5_105",
    "chapterId": "open",
    "title": "山居秋暝",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王维的《山居秋暝》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_105",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《山居秋暝》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「空山新雨后」。",
        "最后一句是「王孙自可留」。"
      ],
      "data": {
        "poem": {
          "title": "山居秋暝",
          "author": "王维",
          "lines": [
            "空山新雨后",
            "天气晚来秋",
            "明月松间照",
            "清泉石上流",
            "竹喧归浣女",
            "莲动下渔舟",
            "随意春芳歇",
            "王孙自可留"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "空山新雨后",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "天气晚来秋",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "明月松间照",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "清泉石上流",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "竹喧归浣女",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "莲动下渔舟",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "随意春芳歇",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "王孙自可留",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g5_100",
    "chapterId": "open",
    "title": "长相思·山一程",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂清代纳兰性德的《长相思·山一程》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_100",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《长相思·山一程》的前四句。",
      "hints": [
        "第一句是「山一程」。",
        "第四句是「夜深千帐灯」。"
      ],
      "data": {
        "poem": {
          "title": "长相思·山一程",
          "author": "纳兰性德",
          "lines": [
            "山一程",
            "水一程",
            "身向榆关那畔行",
            "夜深千帐灯",
            "风一更",
            "雪一更",
            "聒碎乡心梦不成",
            "故园无此声"
          ],
          "pinyin": {
            "风一更": "fēng yì gēng",
            "雪一更": "xuě yì gēng"
          }
        },
        "bpm": 94,
        "sequence": [
          "山一程",
          "水一程",
          "身向榆关那畔行",
          "夜深千帐灯"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g5_005",
    "chapterId": "open",
    "title": "独坐敬亭山",
    "emoji": "⛰️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李白的《独坐敬亭山》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_005",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《独坐敬亭山》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「众鸟高飞尽」。",
        "最后一句是「只有敬亭山」。"
      ],
      "data": {
        "poem": {
          "title": "独坐敬亭山",
          "author": "李白",
          "lines": [
            "众鸟高飞尽",
            "孤云独去闲",
            "相看两不厌",
            "只有敬亭山"
          ],
          "pinyin": {
            "只有": "zhǐ yǒu"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "孤云独去闲",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "只有敬亭山",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "众鸟高飞尽",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "相看两不厌",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g5_001",
    "chapterId": "open",
    "title": "蝉",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "看一只蝉喝露水、放声歌唱，找到它声音传得远的秘密。",
    "collectibleId": "poem_lib_001",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《蝉》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「垂緌饮清露」。",
        "这首诗写的是「树上的高音歌唱家」，最后一句是「非是藉秋风」。"
      ],
      "data": {
        "poem": {
          "title": "蝉",
          "author": "虞世南",
          "lines": [
            "垂緌饮清露",
            "流响出疏桐",
            "居高声自远",
            "非是藉秋风"
          ],
          "hint": "看一只蝉喝露水、放声歌唱，找到它声音传得远的秘密。"
        },
        "cards": [
          {
            "id": "l1",
            "label": "垂緌饮清露",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "流响出疏桐",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "居高声自远",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "非是藉秋风",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g5_028",
    "chapterId": "open",
    "title": "渔歌子·西塞山前白鹭飞",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代张志和的《渔歌子·西塞山前白鹭飞》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_028",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《渔歌子·西塞山前白鹭飞》一句句点亮。",
      "hints": [
        "第一句是「西塞山前白鹭飞」。",
        "最后一句是「斜风细雨不须归」。"
      ],
      "data": {
        "poem": {
          "title": "渔歌子·西塞山前白鹭飞",
          "author": "张志和",
          "lines": [
            "西塞山前白鹭飞",
            "桃花流水鳜鱼肥",
            "青箬笠",
            "绿蓑衣",
            "斜风细雨不须归"
          ]
        },
        "bpm": 94,
        "sequence": [
          "西塞山前白鹭飞",
          "桃花流水鳜鱼肥",
          "青箬笠",
          "绿蓑衣",
          "斜风细雨不须归"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 5
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g5_043",
    "chapterId": "open",
    "title": "观书有感·其一",
    "emoji": "🌊",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代朱熹的《观书有感·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_043",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《观书有感·其一》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「半亩方塘一鉴开」。",
        "最后一句是「为有源头活水来」。"
      ],
      "data": {
        "poem": {
          "title": "观书有感·其一",
          "author": "朱熹",
          "lines": [
            "半亩方塘一鉴开",
            "天光云影共徘徊",
            "问渠那得清如许",
            "为有源头活水来"
          ],
          "pinyin": {
            "为有源头": "wèi yǒu yuán tóu"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "天光云影共徘徊",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "为有源头活水来",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "问渠那得清如许",
            "slot": "s3"
          },
          {
            "id": "p1",
            "label": "半亩方塘一鉴开",
            "slot": "s1"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g5_071",
    "chapterId": "open",
    "title": "四时田园杂兴·其三十一",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代范成大的《四时田园杂兴·其三十一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_071",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《四时田园杂兴·其三十一》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「昼出耘田夜绩麻」。",
        "最后一句是「也傍桑阴学种瓜」。"
      ],
      "data": {
        "poem": {
          "title": "四时田园杂兴·其三十一",
          "author": "范成大",
          "lines": [
            "昼出耘田夜绩麻",
            "村庄儿女各当家",
            "童孙未解供耕织",
            "也傍桑阴学种瓜"
          ],
          "pinyin": {
            "学种瓜": "xué zhòng guā",
            "供耕织": "gòng gēng zhī"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "昼出耘田夜绩麻",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "村庄儿女各当家",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "童孙未解供耕织",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "也傍桑阴学种瓜",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g5_093",
    "chapterId": "open",
    "title": "稚子弄冰",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代杨万里的《稚子弄冰》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_093",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《稚子弄冰》一句句点亮。",
      "hints": [
        "第一句是「稚子金盆脱晓冰」。",
        "最后一句是「忽作玻璃碎地声」。"
      ],
      "data": {
        "poem": {
          "title": "稚子弄冰",
          "author": "杨万里",
          "lines": [
            "稚子金盆脱晓冰",
            "彩丝穿取当银钲",
            "敲成玉磬穿林响",
            "忽作玻璃碎地声"
          ]
        },
        "bpm": 94,
        "sequence": [
          "稚子金盆脱晓冰",
          "彩丝穿取当银钲",
          "敲成玉磬穿林响",
          "忽作玻璃碎地声"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g5_037",
    "chapterId": "open",
    "title": "村晚",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代雷震的《村晚》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_037",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《村晚》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「草满池塘水满陂」。",
        "最后一句是「短笛无腔信口吹」。"
      ],
      "data": {
        "poem": {
          "title": "村晚",
          "author": "雷震",
          "lines": [
            "草满池塘水满陂",
            "山衔落日浸寒漪",
            "牧童归去横牛背",
            "短笛无腔信口吹"
          ],
          "pinyin": {
            "水满陂": "shuǐ mǎn bēi"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "山衔落日浸寒漪",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "草满池塘水满陂",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "短笛无腔信口吹",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "牧童归去横牛背",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g5_061",
    "chapterId": "open",
    "title": "乞巧",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代林杰的《乞巧》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_061",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《乞巧》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「七夕今宵看碧霄」。",
        "最后一句是「穿尽红丝几万条」。"
      ],
      "data": {
        "poem": {
          "title": "乞巧",
          "author": "林杰",
          "lines": [
            "七夕今宵看碧霄",
            "牵牛织女渡河桥",
            "家家乞巧望秋月",
            "穿尽红丝几万条"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "七夕今宵看碧霄",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "牵牛织女渡河桥",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "家家乞巧望秋月",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "穿尽红丝几万条",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g5_035",
    "chapterId": "open",
    "title": "从军行七首·其四",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王昌龄的《从军行七首·其四》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_035",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《从军行七首·其四》一句句点亮。",
      "hints": [
        "第一句是「青海长云暗雪山」。",
        "最后一句是「不破楼兰终不还」。"
      ],
      "data": {
        "poem": {
          "title": "从军行七首·其四",
          "author": "王昌龄",
          "lines": [
            "青海长云暗雪山",
            "孤城遥望玉门关",
            "黄沙百战穿金甲",
            "不破楼兰终不还"
          ],
          "pinyin": {
            "终不还": "zhōng bù huán"
          }
        },
        "bpm": 94,
        "sequence": [
          "青海长云暗雪山",
          "孤城遥望玉门关",
          "黄沙百战穿金甲",
          "不破楼兰终不还"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g5_118",
    "chapterId": "open",
    "title": "闻官军收河南河北",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代杜甫的《闻官军收河南河北》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_118",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《闻官军收河南河北》的前四句。",
      "hints": [
        "第一句是「剑外忽传收蓟北」。",
        "第四句是「漫卷诗书喜欲狂」。"
      ],
      "data": {
        "poem": {
          "title": "闻官军收河南河北",
          "author": "杜甫",
          "lines": [
            "剑外忽传收蓟北",
            "初闻涕泪满衣裳",
            "却看妻子愁何在",
            "漫卷诗书喜欲狂",
            "白日放歌须纵酒",
            "青春作伴好还乡",
            "即从巴峡穿巫峡",
            "便下襄阳向洛阳"
          ],
          "pinyin": {
            "好还乡": "hǎo huán xiāng",
            "漫卷": "màn juǎn"
          }
        },
        "bpm": 94,
        "sequence": [
          "剑外忽传收蓟北",
          "初闻涕泪满衣裳",
          "却看妻子愁何在",
          "漫卷诗书喜欲狂"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g5_063",
    "chapterId": "open",
    "title": "秋夜将晓出篱门迎凉有感",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代陆游的《秋夜将晓出篱门迎凉有感》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_063",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《秋夜将晓出篱门迎凉有感》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「三万里河东入海」。",
        "最后一句是「南望王师又一年」。"
      ],
      "data": {
        "poem": {
          "title": "秋夜将晓出篱门迎凉有感",
          "author": "陆游",
          "lines": [
            "三万里河东入海",
            "五千仞岳上摩天",
            "遗民泪尽胡尘里",
            "南望王师又一年"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "三万里河东入海",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "五千仞岳上摩天",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "遗民泪尽胡尘里",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "南望王师又一年",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g5_119",
    "chapterId": "open",
    "title": "自相矛盾",
    "emoji": "🪁",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂先秦代韩非的《自相矛盾》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_119",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《自相矛盾》开头的四句接出来。",
      "hints": [
        "第一句是「楚人有鬻盾与矛者」。",
        "按顺序接住前四句，到「物莫能陷也」。"
      ],
      "data": {
        "poem": {
          "title": "自相矛盾",
          "author": "韩非",
          "lines": [
            "楚人有鬻盾与矛者",
            "誉之曰",
            "吾盾之坚",
            "物莫能陷也",
            "又誉其矛曰",
            "吾矛之利",
            "于物无不陷也",
            "或曰",
            "以子之矛陷子之盾",
            "何如",
            "其人弗能应也",
            "夫不可陷之盾与无不陷之矛",
            "不可同世而立"
          ],
          "pinyin": {
            "弗能应": "fú néng yìng",
            "夫不可陷": "fú bù kě xiàn"
          }
        },
        "bpm": 92,
        "sequence": [
          "楚人有鬻盾与矛者",
          "誉之曰",
          "吾盾之坚",
          "物莫能陷也"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g5_116",
    "chapterId": "open",
    "title": "杨氏之子",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂南北朝代刘义庆的《杨氏之子》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_116",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《杨氏之子》开头的四句接出来。",
      "hints": [
        "第一句是「梁国杨氏子九岁」。",
        "按顺序接住前四句，到「父不在」。"
      ],
      "data": {
        "poem": {
          "title": "杨氏之子",
          "author": "刘义庆",
          "lines": [
            "梁国杨氏子九岁",
            "甚聪惠",
            "孔君平诣其父",
            "父不在",
            "乃呼儿出",
            "为设果",
            "果有杨梅",
            "孔指以示儿曰",
            "此是君家果",
            "儿应声答曰",
            "未闻孔雀是夫子家禽"
          ],
          "pinyin": {
            "应声": "yìng shēng",
            "为设果": "wèi shè guǒ"
          }
        },
        "bpm": 92,
        "sequence": [
          "梁国杨氏子九岁",
          "甚聪惠",
          "孔君平诣其父",
          "父不在"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g5_042",
    "chapterId": "open",
    "title": "观书有感·其二",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代朱熹的《观书有感·其二》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_042",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《观书有感·其二》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「昨夜江边春水生」。",
        "最后一句是「此日中流自在行」。"
      ],
      "data": {
        "poem": {
          "title": "观书有感·其二",
          "author": "朱熹",
          "lines": [
            "昨夜江边春水生",
            "蒙冲巨舰一毛轻",
            "向来枉费推移力",
            "此日中流自在行"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "昨夜江边春水生",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "蒙冲巨舰一毛轻",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "向来枉费推移力",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "此日中流自在行",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g6_057",
    "chapterId": "open",
    "title": "六月二十七日望湖楼醉书",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代苏轼的《六月二十七日望湖楼醉书》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_057",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《六月二十七日望湖楼醉书》一句句点亮。",
      "hints": [
        "第一句是「黑云翻墨未遮山」。",
        "最后一句是「望湖楼下水如天」。"
      ],
      "data": {
        "poem": {
          "title": "六月二十七日望湖楼醉书",
          "author": "苏轼",
          "lines": [
            "黑云翻墨未遮山",
            "白雨跳珠乱入船",
            "卷地风来忽吹散",
            "望湖楼下水如天"
          ],
          "pinyin": {
            "卷地": "juǎn dì",
            "吹散": "chuī sàn"
          }
        },
        "bpm": 94,
        "sequence": [
          "黑云翻墨未遮山",
          "白雨跳珠乱入船",
          "卷地风来忽吹散",
          "望湖楼下水如天"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g6_020",
    "chapterId": "open",
    "title": "宿建德江",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代孟浩然的《宿建德江》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_020",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《宿建德江》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「移舟泊烟渚」。",
        "最后一句是「江清月近人」。"
      ],
      "data": {
        "poem": {
          "title": "宿建德江",
          "author": "孟浩然",
          "lines": [
            "移舟泊烟渚",
            "日暮客愁新",
            "野旷天低树",
            "江清月近人"
          ],
          "pinyin": {
            "移舟泊": "yí zhōu bó"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p3",
            "label": "野旷天低树",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "江清月近人",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "移舟泊烟渚",
            "slot": "s1"
          },
          {
            "id": "p2",
            "label": "日暮客愁新",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g6_117",
    "chapterId": "open",
    "title": "七律·长征",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂近现代毛泽东的《七律·长征》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_117",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《七律·长征》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「红军不怕远征难」。",
        "最后一句是「三军过后尽开颜」。"
      ],
      "data": {
        "poem": {
          "title": "七律·长征",
          "author": "毛泽东",
          "lines": [
            "红军不怕远征难",
            "万水千山只等闲",
            "五岭逶迤腾细浪",
            "乌蒙磅礴走泥丸",
            "金沙水拍云崖暖",
            "大渡桥横铁索寒",
            "更喜岷山千里雪",
            "三军过后尽开颜"
          ],
          "pinyin": {
            "逶迤": "wēi yí"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "红军不怕远征难",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "万水千山只等闲",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "五岭逶迤腾细浪",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "乌蒙磅礴走泥丸",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "金沙水拍云崖暖",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "大渡桥横铁索寒",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "更喜岷山千里雪",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "三军过后尽开颜",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g6_079",
    "chapterId": "open",
    "title": "乡村四月",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代翁卷的《乡村四月》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_079",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《乡村四月》一句句点亮。",
      "hints": [
        "第一句是「绿遍山原白满川」。",
        "最后一句是「才了蚕桑又插田」。"
      ],
      "data": {
        "poem": {
          "title": "乡村四月",
          "author": "翁卷",
          "lines": [
            "绿遍山原白满川",
            "子规声里雨如烟",
            "乡村四月闲人少",
            "才了蚕桑又插田"
          ]
        },
        "bpm": 94,
        "sequence": [
          "绿遍山原白满川",
          "子规声里雨如烟",
          "乡村四月闲人少",
          "才了蚕桑又插田"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g6_050",
    "chapterId": "open",
    "title": "江南春",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代杜牧的《江南春》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_050",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《江南春》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「千里莺啼绿映红」。",
        "最后一句是「多少楼台烟雨中」。"
      ],
      "data": {
        "poem": {
          "title": "江南春",
          "author": "杜牧",
          "lines": [
            "千里莺啼绿映红",
            "水村山郭酒旗风",
            "南朝四百八十寺",
            "多少楼台烟雨中"
          ]
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p3",
            "label": "南朝四百八十寺",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "水村山郭酒旗风",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "千里莺啼绿映红",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "多少楼台烟雨中",
            "slot": "s4"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g6_104",
    "chapterId": "open",
    "title": "过故人庄",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代孟浩然的《过故人庄》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_104",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《过故人庄》的前四句。",
      "hints": [
        "第一句是「故人具鸡黍」。",
        "第四句是「青山郭外斜」。"
      ],
      "data": {
        "poem": {
          "title": "过故人庄",
          "author": "孟浩然",
          "lines": [
            "故人具鸡黍",
            "邀我至田家",
            "绿树村边合",
            "青山郭外斜",
            "开轩面场圃",
            "把酒话桑麻",
            "待到重阳日",
            "还来就菊花"
          ],
          "pinyin": {
            "还来就菊花": "huán lái jiù jú huā",
            "重阳": "chóng yáng"
          }
        },
        "bpm": 94,
        "sequence": [
          "故人具鸡黍",
          "邀我至田家",
          "绿树村边合",
          "青山郭外斜"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g6_034",
    "chapterId": "open",
    "title": "春日",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代朱熹的《春日》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_034",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《春日》一句句点亮。",
      "hints": [
        "第一句是「胜日寻芳泗水滨」。",
        "最后一句是「万紫千红总是春」。"
      ],
      "data": {
        "poem": {
          "title": "春日",
          "author": "朱熹",
          "lines": [
            "胜日寻芳泗水滨",
            "无边光景一时新",
            "等闲识得东风面",
            "万紫千红总是春"
          ]
        },
        "bpm": 94,
        "sequence": [
          "胜日寻芳泗水滨",
          "无边光景一时新",
          "等闲识得东风面",
          "万紫千红总是春"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g6_114",
    "chapterId": "open",
    "title": "西江月·夜行黄沙道中",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代辛弃疾的《西江月·夜行黄沙道中》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_114",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《西江月·夜行黄沙道中》的前四句。",
      "hints": [
        "第一句是「明月别枝惊鹊」。",
        "第四句是「听取蛙声一片」。"
      ],
      "data": {
        "poem": {
          "title": "西江月·夜行黄沙道中",
          "author": "辛弃疾",
          "lines": [
            "明月别枝惊鹊",
            "清风半夜鸣蝉",
            "稻花香里说丰年",
            "听取蛙声一片",
            "七八个星天外",
            "两三点雨山前",
            "旧时茅店社林边",
            "路转溪桥忽见"
          ],
          "pinyin": {
            "忽见": "hū xiàn"
          }
        },
        "bpm": 94,
        "sequence": [
          "明月别枝惊鹊",
          "清风半夜鸣蝉",
          "稻花香里说丰年",
          "听取蛙声一片"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g6_069",
    "chapterId": "open",
    "title": "书湖阴先生壁",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代王安石的《书湖阴先生壁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_069",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《书湖阴先生壁》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「茅檐长扫净无苔」。",
        "最后一句是「两山排闼送青来」。"
      ],
      "data": {
        "poem": {
          "title": "书湖阴先生壁",
          "author": "王安石",
          "lines": [
            "茅檐长扫净无苔",
            "花木成畦手自栽",
            "一水护田将绿绕",
            "两山排闼送青来"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "茅檐长扫净无苔",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "花木成畦手自栽",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "一水护田将绿绕",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "两山排闼送青来",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g6_044",
    "chapterId": "open",
    "title": "寒食",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代韩翃的《寒食》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_044",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《寒食》一句句点亮。",
      "hints": [
        "第一句是「春城无处不飞花」。",
        "最后一句是「轻烟散入五侯家」。"
      ],
      "data": {
        "poem": {
          "title": "寒食",
          "author": "韩翃",
          "lines": [
            "春城无处不飞花",
            "寒食东风御柳斜",
            "日暮汉宫传蜡烛",
            "轻烟散入五侯家"
          ],
          "pinyin": {
            "散入": "sàn rù"
          }
        },
        "bpm": 94,
        "sequence": [
          "春城无处不飞花",
          "寒食东风御柳斜",
          "日暮汉宫传蜡烛",
          "轻烟散入五侯家"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g6_054",
    "chapterId": "open",
    "title": "浪淘沙·其一",
    "emoji": "🌊",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代刘禹锡的《浪淘沙·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_054",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《浪淘沙·其一》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「九曲黄河万里沙」。",
        "最后一句是「同到牵牛织女家」。"
      ],
      "data": {
        "poem": {
          "title": "浪淘沙·其一",
          "author": "刘禹锡",
          "lines": [
            "九曲黄河万里沙",
            "浪淘风簸自天涯",
            "如今直上银河去",
            "同到牵牛织女家"
          ],
          "pinyin": {
            "九曲": "jiǔ qū"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "九曲黄河万里沙",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "如今直上银河去",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "浪淘风簸自天涯",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "同到牵牛织女家",
            "slot": "s4"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g6_113",
    "chapterId": "open",
    "title": "迢迢牵牛星",
    "emoji": "🌊",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂两汉代佚名的《迢迢牵牛星》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_113",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《迢迢牵牛星》开头的四句接出来。",
      "hints": [
        "第一句是「迢迢牵牛星」。",
        "按顺序接住前四句，到「札札弄机杼」。"
      ],
      "data": {
        "poem": {
          "title": "迢迢牵牛星",
          "author": "佚名",
          "lines": [
            "迢迢牵牛星",
            "皎皎河汉女",
            "纤纤擢素手",
            "札札弄机杼",
            "终日不成章",
            "泣涕零如雨",
            "河汉清且浅",
            "相去复几许",
            "盈盈一水间",
            "脉脉不得语"
          ],
          "pinyin": {
            "脉脉": "mò mò",
            "一水间": "yì shuǐ jiàn"
          }
        },
        "bpm": 92,
        "sequence": [
          "迢迢牵牛星",
          "皎皎河汉女",
          "纤纤擢素手",
          "札札弄机杼"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g6_047",
    "chapterId": "open",
    "title": "回乡偶书",
    "emoji": "🪁",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代贺知章的《回乡偶书》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_047",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《回乡偶书》一句句点亮。",
      "hints": [
        "第一句是「少小离家老大回」。",
        "最后一句是「笑问客从何处来」。"
      ],
      "data": {
        "poem": {
          "title": "回乡偶书",
          "author": "贺知章",
          "lines": [
            "少小离家老大回",
            "乡音无改鬓毛衰",
            "儿童相见不相识",
            "笑问客从何处来"
          ],
          "pinyin": {
            "鬓毛衰": "bìn máo cuī",
            "少小": "shào xiǎo"
          }
        },
        "bpm": 94,
        "sequence": [
          "少小离家老大回",
          "乡音无改鬓毛衰",
          "儿童相见不相识",
          "笑问客从何处来"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g6_109",
    "chapterId": "open",
    "title": "菩萨蛮·大柏地",
    "emoji": "⛰️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂近现代毛泽东的《菩萨蛮·大柏地》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_109",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《菩萨蛮·大柏地》的前四句。",
      "hints": [
        "第一句是「赤橙黄绿青蓝紫」。",
        "第四句是「关山阵阵苍」。"
      ],
      "data": {
        "poem": {
          "title": "菩萨蛮·大柏地",
          "author": "毛泽东",
          "lines": [
            "赤橙黄绿青蓝紫",
            "谁持彩练当空舞",
            "雨后复斜阳",
            "关山阵阵苍",
            "当年鏖战急",
            "弹洞前村壁",
            "装点此关山",
            "今朝更好看"
          ]
        },
        "bpm": 94,
        "sequence": [
          "赤橙黄绿青蓝紫",
          "谁持彩练当空舞",
          "雨后复斜阳",
          "关山阵阵苍"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g6_014",
    "chapterId": "open",
    "title": "马诗二十三首·其五",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代李贺的《马诗二十三首·其五》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_014",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《马诗二十三首·其五》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「大漠沙如雪」。",
        "最后一句是「快走踏清秋」。"
      ],
      "data": {
        "poem": {
          "title": "马诗二十三首·其五",
          "author": "李贺",
          "lines": [
            "大漠沙如雪",
            "燕山月似钩",
            "何当金络脑",
            "快走踏清秋"
          ],
          "pinyin": {
            "燕山": "yān shān",
            "月似": "yuè sì"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "大漠沙如雪",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "燕山月似钩",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "何当金络脑",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "快走踏清秋",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g6_067",
    "chapterId": "open",
    "title": "石灰吟",
    "emoji": "⛰️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂明代于谦的《石灰吟》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_067",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《石灰吟》一句句点亮。",
      "hints": [
        "第一句是「千锤万凿出深山」。",
        "最后一句是「要留清白在人间」。"
      ],
      "data": {
        "poem": {
          "title": "石灰吟",
          "author": "于谦",
          "lines": [
            "千锤万凿出深山",
            "烈火焚烧若等闲",
            "粉骨碎身浑不怕",
            "要留清白在人间"
          ]
        },
        "bpm": 94,
        "sequence": [
          "千锤万凿出深山",
          "烈火焚烧若等闲",
          "粉骨碎身浑不怕",
          "要留清白在人间"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g6_097",
    "chapterId": "open",
    "title": "采薇(节选)",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂先秦代佚名的《采薇(节选)》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_097",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《采薇(节选)》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「昔我往矣」。",
        "最后一句是「莫知我哀」。"
      ],
      "data": {
        "poem": {
          "title": "采薇(节选)",
          "author": "佚名",
          "lines": [
            "昔我往矣",
            "杨柳依依",
            "今我来思",
            "雨雪霏霏",
            "行道迟迟",
            "载渴载饥",
            "我心伤悲",
            "莫知我哀"
          ],
          "pinyin": {
            "雨雪霏霏": "yù xuě fēi fēi"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "昔我往矣",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "杨柳依依",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "今我来思",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "雨雪霏霏",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "行道迟迟",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "载渴载饥",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "我心伤悲",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "莫知我哀",
            "emoji": "🏮"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g6_115",
    "chapterId": "open",
    "title": "长歌行",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂两汉代汉乐府的《长歌行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_115",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《长歌行》开头的四句接出来。",
      "hints": [
        "第一句是「青青园中葵」。",
        "按顺序接住前四句，到「万物生光辉」。"
      ],
      "data": {
        "poem": {
          "title": "长歌行",
          "author": "汉乐府",
          "lines": [
            "青青园中葵",
            "朝露待日晞",
            "阳春布德泽",
            "万物生光辉",
            "常恐秋节至",
            "焜黄华叶衰",
            "百川东到海",
            "何时复西归",
            "少壮不努力",
            "老大徒伤悲"
          ],
          "pinyin": {
            "少壮": "shào zhuàng"
          }
        },
        "bpm": 92,
        "sequence": [
          "青青园中葵",
          "朝露待日晞",
          "阳春布德泽",
          "万物生光辉"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g6_066",
    "chapterId": "open",
    "title": "十五夜望月",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王建的《十五夜望月》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_066",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《十五夜望月》一句句点亮。",
      "hints": [
        "第一句是「中庭地白树栖鸦」。",
        "最后一句是「不知秋思落谁家」。"
      ],
      "data": {
        "poem": {
          "title": "十五夜望月",
          "author": "王建",
          "lines": [
            "中庭地白树栖鸦",
            "冷露无声湿桂花",
            "今夜月明人尽望",
            "不知秋思落谁家"
          ]
        },
        "bpm": 94,
        "sequence": [
          "中庭地白树栖鸦",
          "冷露无声湿桂花",
          "今夜月明人尽望",
          "不知秋思落谁家"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g6_060",
    "chapterId": "open",
    "title": "泊船瓜洲",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代王安石的《泊船瓜洲》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_060",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《泊船瓜洲》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「京口瓜洲一水间」。",
        "最后一句是「明月何时照我还」。"
      ],
      "data": {
        "poem": {
          "title": "泊船瓜洲",
          "author": "王安石",
          "lines": [
            "京口瓜洲一水间",
            "钟山只隔数重山",
            "春风又绿江南岸",
            "明月何时照我还"
          ],
          "pinyin": {
            "照我还": "zhào wǒ huán",
            "数重山": "shù chóng shān",
            "一水间": "yì shuǐ jiàn"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p1",
            "label": "京口瓜洲一水间",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "春风又绿江南岸",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "明月何时照我还",
            "slot": "s4"
          },
          {
            "id": "p2",
            "label": "钟山只隔数重山",
            "slot": "s2"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g6_089",
    "chapterId": "open",
    "title": "早春呈水部张十八员外",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代韩愈的《早春呈水部张十八员外》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_089",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《早春呈水部张十八员外》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「天街小雨润如酥」。",
        "最后一句是「绝胜烟柳满皇都」。"
      ],
      "data": {
        "poem": {
          "title": "早春呈水部张十八员外",
          "author": "韩愈",
          "lines": [
            "天街小雨润如酥",
            "草色遥看近却无",
            "最是一年春好处",
            "绝胜烟柳满皇都"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "天街小雨润如酥",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "草色遥看近却无",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "最是一年春好处",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "绝胜烟柳满皇都",
            "emoji": "⛰️"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  },
  {
    "id": "poem_g6_009",
    "chapterId": "open",
    "title": "江上渔者",
    "emoji": "🌊",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "先看江边来往的行人爱鲈鱼，再看风浪里出没的小渔船。",
    "collectibleId": "poem_lib_009",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《江上渔者》一句句点亮。",
      "hints": [
        "第一句是「江上往来人」。",
        "这首诗写的是「风浪里的打鱼人」，最后一句是「出没风波里」。"
      ],
      "data": {
        "poem": {
          "title": "江上渔者",
          "author": "范仲淹",
          "lines": [
            "江上往来人",
            "但爱鲈鱼美",
            "君看一叶舟",
            "出没风波里"
          ],
          "pinyin": {
            "出没": "chū mò"
          },
          "hint": "先看江边来往的行人爱鲈鱼，再看风浪里出没的小渔船。"
        },
        "bpm": 94,
        "sequence": [
          "江上往来人",
          "但爱鲈鱼美",
          "君看一叶舟",
          "出没风波里"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "sunset-glow"
      }
    }
  },
  {
    "id": "poem_g6_087",
    "chapterId": "open",
    "title": "游园不值",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代叶绍翁的《游园不值》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_087",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《游园不值》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「应怜屐齿印苍苔」。",
        "最后一句是「一枝红杏出墙来」。"
      ],
      "data": {
        "poem": {
          "title": "游园不值",
          "author": "叶绍翁",
          "lines": [
            "应怜屐齿印苍苔",
            "小扣柴扉久不开",
            "春色满园关不住",
            "一枝红杏出墙来"
          ],
          "pinyin": {
            "应怜": "yīng lián"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p3",
            "label": "春色满园关不住",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "一枝红杏出墙来",
            "slot": "s4"
          },
          {
            "id": "p2",
            "label": "小扣柴扉久不开",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "应怜屐齿印苍苔",
            "slot": "s1"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "ink-glow"
      }
    }
  },
  {
    "id": "poem_g6_110",
    "chapterId": "open",
    "title": "清平乐·春归何处",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代黄庭坚的《清平乐·春归何处》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_110",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《清平乐·春归何处》的前四句。",
      "hints": [
        "第一句是「春归何处」。",
        "第四句是「唤取归来同住」。"
      ],
      "data": {
        "poem": {
          "title": "清平乐·春归何处",
          "author": "黄庭坚",
          "lines": [
            "春归何处",
            "寂寞无行路",
            "若有人知春去处",
            "唤取归来同住",
            "春无踪迹谁知",
            "除非问取黄鹂",
            "百啭无人能解",
            "因风飞过蔷薇"
          ]
        },
        "bpm": 94,
        "sequence": [
          "春归何处",
          "寂寞无行路",
          "若有人知春去处",
          "唤取归来同住"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_g6_072",
    "chapterId": "open",
    "title": "送元二使安西",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代王维的《送元二使安西》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_072",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《送元二使安西》一句句点亮。",
      "hints": [
        "第一句是「渭城朝雨浥轻尘」。",
        "最后一句是「西出阳关无故人」。"
      ],
      "data": {
        "poem": {
          "title": "送元二使安西",
          "author": "王维",
          "lines": [
            "渭城朝雨浥轻尘",
            "客舍青青柳色新",
            "劝君更尽一杯酒",
            "西出阳关无故人"
          ]
        },
        "bpm": 94,
        "sequence": [
          "渭城朝雨浥轻尘",
          "客舍青青柳色新",
          "劝君更尽一杯酒",
          "西出阳关无故人"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "water-flow"
      }
    }
  },
  {
    "id": "poem_g6_107",
    "chapterId": "open",
    "title": "卜算子·送鲍浩然之浙东",
    "emoji": "🌸",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代王观的《卜算子·送鲍浩然之浙东》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_107",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《卜算子·送鲍浩然之浙东》的前四句。",
      "hints": [
        "第一句是「水是眼波横」。",
        "第四句是「眉眼盈盈处」。"
      ],
      "data": {
        "poem": {
          "title": "卜算子·送鲍浩然之浙东",
          "author": "王观",
          "lines": [
            "水是眼波横",
            "山是眉峰聚",
            "欲问行人去那边",
            "眉眼盈盈处",
            "才始送春归",
            "又送君归去",
            "若到江南赶上春",
            "千万和春住"
          ]
        },
        "bpm": 94,
        "sequence": [
          "水是眼波横",
          "山是眉峰聚",
          "欲问行人去那边",
          "眉眼盈盈处"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "ink-ripple"
      }
    }
  },
  {
    "id": "poem_g6_106",
    "chapterId": "open",
    "title": "浣溪沙·游蕲水清泉寺",
    "emoji": "⛰️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂宋代苏轼的《浣溪沙·游蕲水清泉寺》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_106",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《浣溪沙·游蕲水清泉寺》的 6 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「山下兰芽短浸溪」。",
        "最后一句是「休将白发唱黄鸡」。"
      ],
      "data": {
        "poem": {
          "title": "浣溪沙·游蕲水清泉寺",
          "author": "苏轼",
          "lines": [
            "山下兰芽短浸溪",
            "松间沙路净无泥",
            "萧萧暮雨子规啼",
            "谁道人生无再少",
            "门前流水尚能西",
            "休将白发唱黄鸡"
          ],
          "pinyin": {
            "白发": "bái fà",
            "再少": "zài shào"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "山下兰芽短浸溪",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "松间沙路净无泥",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "萧萧暮雨子规啼",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "谁道人生无再少",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "门前流水尚能西",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "休将白发唱黄鸡",
            "emoji": "🌸"
          }
        ]
      },
      "win": {
        "type": "allSorted"
      },
      "fx": {
        "success": "moon-glow"
      }
    }
  },
  {
    "id": "poem_g6_102",
    "chapterId": "open",
    "title": "春夜喜雨",
    "emoji": "🌕",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代杜甫的《春夜喜雨》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_102",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《春夜喜雨》的前四句。",
      "hints": [
        "第一句是「好雨知时节」。",
        "第四句是「润物细无声」。"
      ],
      "data": {
        "poem": {
          "title": "春夜喜雨",
          "author": "杜甫",
          "lines": [
            "好雨知时节",
            "当春乃发生",
            "随风潜入夜",
            "润物细无声",
            "野径云俱黑",
            "江船火独明",
            "晓看红湿处",
            "花重锦官城"
          ]
        },
        "bpm": 94,
        "sequence": [
          "好雨知时节",
          "当春乃发生",
          "随风潜入夜",
          "润物细无声"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 4
      },
      "fx": {
        "success": "leaf-fall"
      }
    }
  },
  {
    "id": "poem_g6_229",
    "chapterId": "open",
    "title": "浪淘沙·其七",
    "emoji": "❄️",
    "ageBands": [
      "upper",
      "junior"
    ],
    "kind": "game",
    "verify": "game",
    "primarySubject": "chinese",
    "optional": true,
    "summary": "读懂唐代刘禹锡的《浪淘沙·其七》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_229",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《浪淘沙·其七》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「八月涛声吼地来」。",
        "最后一句是「卷起沙堆似雪堆」。"
      ],
      "data": {
        "poem": {
          "title": "浪淘沙·其七",
          "author": "刘禹锡",
          "lines": [
            "八月涛声吼地来",
            "头高数丈触山回",
            "须臾却入海门去",
            "卷起沙堆似雪堆"
          ],
          "pinyin": {
            "卷起": "juǎn qǐ",
            "似雪": "sì xuě"
          }
        },
        "slots": [
          {
            "id": "s1",
            "accept": "p1"
          },
          {
            "id": "s2",
            "accept": "p2"
          },
          {
            "id": "s3",
            "accept": "p3"
          },
          {
            "id": "s4",
            "accept": "p4"
          }
        ],
        "pieces": [
          {
            "id": "p2",
            "label": "头高数丈触山回",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "八月涛声吼地来",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "卷起沙堆似雪堆",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "须臾却入海门去",
            "slot": "s3"
          }
        ]
      },
      "win": {
        "type": "allPlaced"
      },
      "fx": {
        "success": "river-glow"
      }
    }
  }
]

export const PRIMARY_LIBRARY_STAGE_IDS: string[] = PRIMARY_LIBRARY_STAGES.map((stage) => stage.id)
