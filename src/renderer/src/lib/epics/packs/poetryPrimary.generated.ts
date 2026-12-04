/**
 * 由 `node scripts/sync-primary-poems.mjs` 从「故事猫」诗库自动生成；请勿手改。
 * 包含小学（103 首）+ 初中（87 首）+ 高中（54 首）共 244 首古诗词关卡。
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
  },
  {
    "id": "poem_m1_135",
    "chapterId": "open",
    "title": "天净沙·秋思",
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
    "summary": "读懂元代马致远的《天净沙·秋思》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_135",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《天净沙·秋思》的 5 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「枯藤老树昏鸦」。",
        "最后一句是「断肠人在天涯」。"
      ],
      "data": {
        "poem": {
          "title": "天净沙·秋思",
          "author": "马致远",
          "lines": [
            "枯藤老树昏鸦",
            "小桥流水人家",
            "古道西风瘦马",
            "夕阳西下",
            "断肠人在天涯"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "枯藤老树昏鸦",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "小桥流水人家",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "古道西风瘦马",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "夕阳西下",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "断肠人在天涯",
            "emoji": "🌊"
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
    "id": "poem_m1_138",
    "chapterId": "open",
    "title": "闻王昌龄左迁龙标遥有此寄",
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
    "summary": "读懂唐代李白的《闻王昌龄左迁龙标遥有此寄》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_138",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《闻王昌龄左迁龙标遥有此寄》一句句点亮。",
      "hints": [
        "第一句是「杨花落尽子规啼」。",
        "最后一句是「随君直到夜郎西」。"
      ],
      "data": {
        "poem": {
          "title": "闻王昌龄左迁龙标遥有此寄",
          "author": "李白",
          "lines": [
            "杨花落尽子规啼",
            "闻道龙标过五溪",
            "我寄愁心与明月",
            "随君直到夜郎西"
          ]
        },
        "bpm": 94,
        "sequence": [
          "杨花落尽子规啼",
          "闻道龙标过五溪",
          "我寄愁心与明月",
          "随君直到夜郎西"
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
    "id": "poem_m1_147",
    "chapterId": "open",
    "title": "次北固山下",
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
    "summary": "读懂唐代王湾的《次北固山下》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_147",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《次北固山下》的前四句。",
      "hints": [
        "第一句是「客路青山外」。",
        "第四句是「风正一帆悬」。"
      ],
      "data": {
        "poem": {
          "title": "次北固山下",
          "author": "王湾",
          "lines": [
            "客路青山外",
            "行舟绿水前",
            "潮平两岸阔",
            "风正一帆悬",
            "海日生残夜",
            "江春入旧年",
            "乡书何处达",
            "归雁洛阳边"
          ]
        },
        "bpm": 94,
        "sequence": [
          "客路青山外",
          "行舟绿水前",
          "潮平两岸阔",
          "风正一帆悬"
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
    "id": "poem_m1_174",
    "chapterId": "open",
    "title": "观沧海",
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
    "summary": "读懂两汉代曹操的《观沧海》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_174",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《观沧海》开头的四句接出来。",
      "hints": [
        "第一句是「东临碣石」。",
        "按顺序接住前四句，到「山岛竦峙」。"
      ],
      "data": {
        "poem": {
          "title": "观沧海",
          "author": "曹操",
          "lines": [
            "东临碣石",
            "以观沧海",
            "水何澹澹",
            "山岛竦峙",
            "树木丛生",
            "百草丰茂",
            "秋风萧瑟",
            "洪波涌起",
            "日月之行",
            "若出其中",
            "星汉灿烂",
            "若出其里",
            "幸甚至哉",
            "歌以咏志"
          ]
        },
        "bpm": 92,
        "sequence": [
          "东临碣石",
          "以观沧海",
          "水何澹澹",
          "山岛竦峙"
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
    "id": "poem_m1_194",
    "chapterId": "open",
    "title": "咏雪",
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
    "summary": "读懂南北朝代刘义庆的《咏雪》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_194",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《咏雪》开头的四句接出来。",
      "hints": [
        "第一句是「谢太傅寒雪日内集」。",
        "按顺序接住前四句，到「公欣然曰」。"
      ],
      "data": {
        "poem": {
          "title": "咏雪",
          "author": "刘义庆",
          "lines": [
            "谢太傅寒雪日内集",
            "与儿女讲论文义",
            "俄而雪骤",
            "公欣然曰",
            "白雪纷纷何所似",
            "兄子胡儿曰",
            "撒盐空中差可拟",
            "兄女曰",
            "未若柳絮因风起",
            "公大笑乐",
            "即公大兄无奕女",
            "左将军王凝之妻也"
          ]
        },
        "bpm": 92,
        "sequence": [
          "谢太傅寒雪日内集",
          "与儿女讲论文义",
          "俄而雪骤",
          "公欣然曰"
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
    "id": "poem_m1_126",
    "chapterId": "open",
    "title": "峨眉山月歌",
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
    "summary": "读懂唐代李白的《峨眉山月歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_126",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《峨眉山月歌》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「峨眉山月半轮秋」。",
        "最后一句是「思君不见下渝州」。"
      ],
      "data": {
        "poem": {
          "title": "峨眉山月歌",
          "author": "李白",
          "lines": [
            "峨眉山月半轮秋",
            "影入平羌江水流",
            "夜发清溪向三峡",
            "思君不见下渝州"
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
            "label": "峨眉山月半轮秋",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "夜发清溪向三峡",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "影入平羌江水流",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "思君不见下渝州",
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
    "id": "poem_m1_131",
    "chapterId": "open",
    "title": "江南逢李龟年",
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
    "summary": "读懂唐代杜甫的《江南逢李龟年》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_131",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《江南逢李龟年》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「岐王宅里寻常见」。",
        "最后一句是「落花时节又逢君」。"
      ],
      "data": {
        "poem": {
          "title": "江南逢李龟年",
          "author": "杜甫",
          "lines": [
            "岐王宅里寻常见",
            "崔九堂前几度闻",
            "正是江南好风景",
            "落花时节又逢君"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "岐王宅里寻常见",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "崔九堂前几度闻",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "正是江南好风景",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "落花时节又逢君",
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
    "id": "poem_m1_120",
    "chapterId": "open",
    "title": "行军九日思长安故园",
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
    "summary": "读懂唐代岑参的《行军九日思长安故园》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_120",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《行军九日思长安故园》一句句点亮。",
      "hints": [
        "第一句是「强欲登高去」。",
        "最后一句是「应傍战场开」。"
      ],
      "data": {
        "poem": {
          "title": "行军九日思长安故园",
          "author": "岑参",
          "lines": [
            "强欲登高去",
            "无人送酒来",
            "遥怜故园菊",
            "应傍战场开"
          ]
        },
        "bpm": 94,
        "sequence": [
          "强欲登高去",
          "无人送酒来",
          "遥怜故园菊",
          "应傍战场开"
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
    "id": "poem_m1_139",
    "chapterId": "open",
    "title": "夜上受降城闻笛",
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
    "summary": "读懂唐代李益的《夜上受降城闻笛》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_139",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《夜上受降城闻笛》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「回乐烽前沙似雪」。",
        "最后一句是「一夜征人尽望乡」。"
      ],
      "data": {
        "poem": {
          "title": "夜上受降城闻笛",
          "author": "李益",
          "lines": [
            "回乐烽前沙似雪",
            "受降城外月如霜",
            "不知何处吹芦管",
            "一夜征人尽望乡"
          ],
          "pinyin": {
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
            "label": "受降城外月如霜",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "一夜征人尽望乡",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "不知何处吹芦管",
            "slot": "s3"
          },
          {
            "id": "p1",
            "label": "回乐烽前沙似雪",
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
    "id": "poem_m1_133",
    "chapterId": "open",
    "title": "秋词二首·其一",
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
    "summary": "读懂唐代刘禹锡的《秋词二首·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_133",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《秋词二首·其一》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「自古逢秋悲寂寥」。",
        "最后一句是「便引诗情到碧霄」。"
      ],
      "data": {
        "poem": {
          "title": "秋词二首·其一",
          "author": "刘禹锡",
          "lines": [
            "自古逢秋悲寂寥",
            "我言秋日胜春朝",
            "晴空一鹤排云上",
            "便引诗情到碧霄"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "自古逢秋悲寂寥",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "我言秋日胜春朝",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "晴空一鹤排云上",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "便引诗情到碧霄",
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
    "id": "poem_m1_140",
    "chapterId": "open",
    "title": "夜雨寄北",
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
    "summary": "读懂唐代李商隐的《夜雨寄北》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_140",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《夜雨寄北》一句句点亮。",
      "hints": [
        "第一句是「君问归期未有期」。",
        "最后一句是「却话巴山夜雨时」。"
      ],
      "data": {
        "poem": {
          "title": "夜雨寄北",
          "author": "李商隐",
          "lines": [
            "君问归期未有期",
            "巴山夜雨涨秋池",
            "何当共剪西窗烛",
            "却话巴山夜雨时"
          ]
        },
        "bpm": 94,
        "sequence": [
          "君问归期未有期",
          "巴山夜雨涨秋池",
          "何当共剪西窗烛",
          "却话巴山夜雨时"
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
    "id": "poem_m1_134",
    "chapterId": "open",
    "title": "十一月四日风雨大作·其二",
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
    "summary": "读懂宋代陆游的《十一月四日风雨大作·其二》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_134",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《十一月四日风雨大作·其二》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「僵卧孤村不自哀」。",
        "最后一句是「铁马冰河入梦来」。"
      ],
      "data": {
        "poem": {
          "title": "十一月四日风雨大作·其二",
          "author": "陆游",
          "lines": [
            "僵卧孤村不自哀",
            "尚思为国戍轮台",
            "夜阑卧听风吹雨",
            "铁马冰河入梦来"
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
            "label": "夜阑卧听风吹雨",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "尚思为国戍轮台",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "僵卧孤村不自哀",
            "slot": "s1"
          },
          {
            "id": "p4",
            "label": "铁马冰河入梦来",
            "slot": "s4"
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
    "id": "poem_m1_136",
    "chapterId": "open",
    "title": "潼关",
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
    "summary": "读懂清代谭嗣同的《潼关》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_136",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《潼关》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「终古高云簇此城」。",
        "最后一句是「山入潼关不解平」。"
      ],
      "data": {
        "poem": {
          "title": "潼关",
          "author": "谭嗣同",
          "lines": [
            "终古高云簇此城",
            "秋风吹散马蹄声",
            "河流大野犹嫌束",
            "山入潼关不解平"
          ],
          "pinyin": {
            "吹散": "chuī sàn"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "终古高云簇此城",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "秋风吹散马蹄声",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "河流大野犹嫌束",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "山入潼关不解平",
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
    "id": "poem_m1_122",
    "chapterId": "open",
    "title": "登幽州台歌",
    "emoji": "📜",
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
    "summary": "读懂唐代陈子昂的《登幽州台歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_122",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《登幽州台歌》一句句点亮。",
      "hints": [
        "第一句是「前不见古人」。",
        "最后一句是「独怆然而涕下」。"
      ],
      "data": {
        "poem": {
          "title": "登幽州台歌",
          "author": "陈子昂",
          "lines": [
            "前不见古人",
            "后不见来者",
            "念天地之悠悠",
            "独怆然而涕下"
          ]
        },
        "bpm": 94,
        "sequence": [
          "前不见古人",
          "后不见来者",
          "念天地之悠悠",
          "独怆然而涕下"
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
    "id": "poem_m1_125",
    "chapterId": "open",
    "title": "登飞来峰",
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
    "summary": "读懂宋代王安石的《登飞来峰》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_125",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《登飞来峰》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「飞来山上千寻塔」。",
        "最后一句是「自缘身在最高层」。"
      ],
      "data": {
        "poem": {
          "title": "登飞来峰",
          "author": "王安石",
          "lines": [
            "飞来山上千寻塔",
            "闻说鸡鸣见日升",
            "不畏浮云遮望眼",
            "自缘身在最高层"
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
            "label": "闻说鸡鸣见日升",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "自缘身在最高层",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "飞来山上千寻塔",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "不畏浮云遮望眼",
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
    "id": "poem_m1_183",
    "chapterId": "open",
    "title": "游山西村",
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
    "summary": "读懂宋代陆游的《游山西村》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_183",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《游山西村》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「莫笑农家腊酒浑」。",
        "最后一句是「拄杖无时夜叩门」。"
      ],
      "data": {
        "poem": {
          "title": "游山西村",
          "author": "陆游",
          "lines": [
            "莫笑农家腊酒浑",
            "丰年留客足鸡豚",
            "山重水复疑无路",
            "柳暗花明又一村",
            "箫鼓追随春社近",
            "衣冠简朴古风存",
            "从今若许闲乘月",
            "拄杖无时夜叩门"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "莫笑农家腊酒浑",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "丰年留客足鸡豚",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "山重水复疑无路",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "柳暗花明又一村",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "箫鼓追随春社近",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "衣冠简朴古风存",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "从今若许闲乘月",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "拄杖无时夜叩门",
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
    "id": "poem_m1_129",
    "chapterId": "open",
    "title": "己亥杂诗·其五",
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
    "summary": "读懂清代龚自珍的《己亥杂诗·其五》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_129",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《己亥杂诗·其五》一句句点亮。",
      "hints": [
        "第一句是「浩荡离愁白日斜」。",
        "最后一句是「化作春泥更护花」。"
      ],
      "data": {
        "poem": {
          "title": "己亥杂诗·其五",
          "author": "龚自珍",
          "lines": [
            "浩荡离愁白日斜",
            "吟鞭东指即天涯",
            "落红不是无情物",
            "化作春泥更护花"
          ]
        },
        "bpm": 94,
        "sequence": [
          "浩荡离愁白日斜",
          "吟鞭东指即天涯",
          "落红不是无情物",
          "化作春泥更护花"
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
    "id": "poem_m1_230",
    "chapterId": "open",
    "title": "木兰诗",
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
    "summary": "读懂南北朝代佚名的《木兰诗》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_230",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《木兰诗》开头的四句接出来。",
      "hints": [
        "第一句是「唧唧复唧唧」。",
        "按顺序接住前四句，到「唯闻女叹息」。"
      ],
      "data": {
        "poem": {
          "title": "木兰诗",
          "author": "佚名",
          "lines": [
            "唧唧复唧唧",
            "木兰当户织",
            "不闻机杼声",
            "唯闻女叹息",
            "问女何所思",
            "问女何所忆",
            "女亦无所思",
            "女亦无所忆",
            "昨夜见军帖",
            "可汗大点兵",
            "军书十二卷",
            "卷卷有爷名",
            "阿爷无大儿",
            "木兰无长兄",
            "愿为市鞍马",
            "从此替爷征",
            "东市买骏马",
            "西市买鞍鞯",
            "南市买辔头",
            "北市买长鞭",
            "旦辞爷娘去",
            "暮宿黄河边",
            "不闻爷娘唤女声",
            "但闻黄河流水鸣溅溅",
            "旦辞黄河去",
            "暮至黑山头",
            "不闻爷娘唤女声",
            "但闻燕山胡骑鸣啾啾",
            "万里赴戎机",
            "关山度若飞",
            "朔气传金柝",
            "寒光照铁衣",
            "将军百战死",
            "壮士十年归",
            "归来见天子",
            "天子坐明堂",
            "策勋十二转",
            "赏赐百千强",
            "可汗问所欲",
            "木兰不用尚书郎",
            "愿驰千里足",
            "送儿还故乡",
            "爷娘闻女来",
            "出郭相扶将",
            "阿姊闻妹来",
            "当户理红妆",
            "小弟闻姊来",
            "磨刀霍霍向猪羊",
            "开我东阁门",
            "坐我西阁床",
            "脱我战时袍",
            "著我旧时裳",
            "当窗理云鬓",
            "对镜帖花黄",
            "出门看火伴",
            "火伴皆惊忙",
            "同行十二年",
            "不知木兰是女郎",
            "雄兔脚扑朔",
            "雌兔眼迷离",
            "双兔傍地走",
            "安能辨我是雄雌"
          ],
          "pinyin": {
            "燕山": "yān shān"
          }
        },
        "bpm": 92,
        "sequence": [
          "唧唧复唧唧",
          "木兰当户织",
          "不闻机杼声",
          "唯闻女叹息"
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
    "id": "poem_m1_121",
    "chapterId": "open",
    "title": "竹里馆",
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
    "summary": "读懂唐代王维的《竹里馆》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_121",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《竹里馆》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「独坐幽篁里」。",
        "最后一句是「明月来相照」。"
      ],
      "data": {
        "poem": {
          "title": "竹里馆",
          "author": "王维",
          "lines": [
            "独坐幽篁里",
            "弹琴复长啸",
            "深林人不知",
            "明月来相照"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "独坐幽篁里",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "弹琴复长啸",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "深林人不知",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "明月来相照",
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
    "id": "poem_m1_124",
    "chapterId": "open",
    "title": "春夜洛城闻笛",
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
    "summary": "读懂唐代李白的《春夜洛城闻笛》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_124",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《春夜洛城闻笛》一句句点亮。",
      "hints": [
        "第一句是「谁家玉笛暗飞声」。",
        "最后一句是「何人不起故园情」。"
      ],
      "data": {
        "poem": {
          "title": "春夜洛城闻笛",
          "author": "李白",
          "lines": [
            "谁家玉笛暗飞声",
            "散入春风满洛城",
            "此夜曲中闻折柳",
            "何人不起故园情"
          ],
          "pinyin": {
            "散入": "sàn rù"
          }
        },
        "bpm": 94,
        "sequence": [
          "谁家玉笛暗飞声",
          "散入春风满洛城",
          "此夜曲中闻折柳",
          "何人不起故园情"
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
    "id": "poem_m1_127",
    "chapterId": "open",
    "title": "逢入京使",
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
    "summary": "读懂唐代岑参的《逢入京使》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_127",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《逢入京使》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「故园东望路漫漫」。",
        "最后一句是「凭君传语报平安」。"
      ],
      "data": {
        "poem": {
          "title": "逢入京使",
          "author": "岑参",
          "lines": [
            "故园东望路漫漫",
            "双袖龙钟泪不干",
            "马上相逢无纸笔",
            "凭君传语报平安"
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
            "label": "双袖龙钟泪不干",
            "slot": "s2"
          },
          {
            "id": "p4",
            "label": "凭君传语报平安",
            "slot": "s4"
          },
          {
            "id": "p3",
            "label": "马上相逢无纸笔",
            "slot": "s3"
          },
          {
            "id": "p1",
            "label": "故园东望路漫漫",
            "slot": "s1"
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
    "id": "poem_m1_137",
    "chapterId": "open",
    "title": "晚春",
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
    "summary": "读懂唐代韩愈的《晚春》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_137",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《晚春》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「草树知春不久归」。",
        "最后一句是「惟解漫天作雪飞」。"
      ],
      "data": {
        "poem": {
          "title": "晚春",
          "author": "韩愈",
          "lines": [
            "草树知春不久归",
            "百般红紫斗芳菲",
            "杨花榆荚无才思",
            "惟解漫天作雪飞"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "草树知春不久归",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "百般红紫斗芳菲",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "杨花榆荚无才思",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "惟解漫天作雪飞",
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
    "id": "poem_m1_132",
    "chapterId": "open",
    "title": "泊秦淮",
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
    "summary": "读懂唐代杜牧的《泊秦淮》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_132",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《泊秦淮》一句句点亮。",
      "hints": [
        "第一句是「烟笼寒水月笼沙」。",
        "最后一句是「隔江犹唱后庭花」。"
      ],
      "data": {
        "poem": {
          "title": "泊秦淮",
          "author": "杜牧",
          "lines": [
            "烟笼寒水月笼沙",
            "夜泊秦淮近酒家",
            "商女不知亡国恨",
            "隔江犹唱后庭花"
          ]
        },
        "bpm": 94,
        "sequence": [
          "烟笼寒水月笼沙",
          "夜泊秦淮近酒家",
          "商女不知亡国恨",
          "隔江犹唱后庭花"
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
    "id": "poem_m1_130",
    "chapterId": "open",
    "title": "贾生",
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
    "summary": "读懂唐代李商隐的《贾生》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_130",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《贾生》的诗碑散开了，把 4 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「宣室求贤访逐臣」。",
        "最后一句是「不问苍生问鬼神」。"
      ],
      "data": {
        "poem": {
          "title": "贾生",
          "author": "李商隐",
          "lines": [
            "宣室求贤访逐臣",
            "贾生才调更无伦",
            "可怜夜半虚前席",
            "不问苍生问鬼神"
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
            "label": "贾生才调更无伦",
            "slot": "s2"
          },
          {
            "id": "p1",
            "label": "宣室求贤访逐臣",
            "slot": "s1"
          },
          {
            "id": "p3",
            "label": "可怜夜半虚前席",
            "slot": "s3"
          },
          {
            "id": "p4",
            "label": "不问苍生问鬼神",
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
    "id": "poem_m1_128",
    "chapterId": "open",
    "title": "过松源晨炊漆公店",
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
    "summary": "读懂宋代杨万里的《过松源晨炊漆公店》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_128",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "把《过松源晨炊漆公店》的 4 句诗按顺序排成一首完整的诗。",
      "hints": [
        "第一句是「莫言下岭便无难」。",
        "最后一句是「一山放出一山拦」。"
      ],
      "data": {
        "poem": {
          "title": "过松源晨炊漆公店",
          "author": "杨万里",
          "lines": [
            "莫言下岭便无难",
            "赚得行人错喜欢",
            "政入万山围子里",
            "一山放出一山拦"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "莫言下岭便无难",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "赚得行人错喜欢",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "政入万山围子里",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "一山放出一山拦",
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
    "id": "poem_m1_141",
    "chapterId": "open",
    "title": "约客",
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
    "summary": "读懂宋代赵师秀的《约客》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_141",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《约客》一句句点亮。",
      "hints": [
        "第一句是「黄梅时节家家雨」。",
        "最后一句是「闲敲棋子落灯花」。"
      ],
      "data": {
        "poem": {
          "title": "约客",
          "author": "赵师秀",
          "lines": [
            "黄梅时节家家雨",
            "青草池塘处处蛙",
            "有约不来过夜半",
            "闲敲棋子落灯花"
          ]
        },
        "bpm": 94,
        "sequence": [
          "黄梅时节家家雨",
          "青草池塘处处蛙",
          "有约不来过夜半",
          "闲敲棋子落灯花"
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
    "id": "poem_m2_159",
    "chapterId": "open",
    "title": "野望",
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
    "summary": "读懂唐代王绩的《野望》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_159",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《野望》的前四句。",
      "hints": [
        "第一句是「东皋薄暮望」。",
        "第四句是「山山唯落晖」。"
      ],
      "data": {
        "poem": {
          "title": "野望",
          "author": "王绩",
          "lines": [
            "东皋薄暮望",
            "徙倚欲何依",
            "树树皆秋色",
            "山山唯落晖",
            "牧人驱犊返",
            "猎马带禽归",
            "相顾无相识",
            "长歌怀采薇"
          ]
        },
        "bpm": 94,
        "sequence": [
          "东皋薄暮望",
          "徙倚欲何依",
          "树树皆秋色",
          "山山唯落晖"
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
    "id": "poem_m2_177",
    "chapterId": "open",
    "title": "黄鹤楼",
    "emoji": "🌊",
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
    "summary": "读懂唐代崔颢的《黄鹤楼》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_177",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《黄鹤楼》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「昔人已乘黄鹤去」。",
        "最后一句是「烟波江上使人愁」。"
      ],
      "data": {
        "poem": {
          "title": "黄鹤楼",
          "author": "崔颢",
          "lines": [
            "昔人已乘黄鹤去",
            "此地空余黄鹤楼",
            "黄鹤一去不复返",
            "白云千载空悠悠",
            "晴川历历汉阳树",
            "芳草萋萋鹦鹉洲",
            "日暮乡关何处是",
            "烟波江上使人愁"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "昔人已乘黄鹤去",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "此地空余黄鹤楼",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "黄鹤一去不复返",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "白云千载空悠悠",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "晴川历历汉阳树",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "芳草萋萋鹦鹉洲",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "日暮乡关何处是",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "烟波江上使人愁",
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
    "id": "poem_m2_152",
    "chapterId": "open",
    "title": "使至塞上",
    "emoji": "🌊",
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
    "summary": "读懂唐代王维的《使至塞上》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_152",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《使至塞上》的前四句。",
      "hints": [
        "第一句是「单车欲问边」。",
        "第四句是「归雁入胡天」。"
      ],
      "data": {
        "poem": {
          "title": "使至塞上",
          "author": "王维",
          "lines": [
            "单车欲问边",
            "属国过居延",
            "征蓬出汉塞",
            "归雁入胡天",
            "大漠孤烟直",
            "长河落日圆",
            "萧关逢候骑",
            "都护在燕然"
          ]
        },
        "bpm": 94,
        "sequence": [
          "单车欲问边",
          "属国过居延",
          "征蓬出汉塞",
          "归雁入胡天"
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
    "id": "poem_m2_148",
    "chapterId": "open",
    "title": "渡荆门送别",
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
    "summary": "读懂唐代李白的《渡荆门送别》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_148",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《渡荆门送别》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「渡远荆门外」。",
        "最后一句是「万里送行舟」。"
      ],
      "data": {
        "poem": {
          "title": "渡荆门送别",
          "author": "李白",
          "lines": [
            "渡远荆门外",
            "来从楚国游",
            "山随平野尽",
            "江入大荒流",
            "月下飞天镜",
            "云生结海楼",
            "仍怜故乡水",
            "万里送行舟"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "渡远荆门外",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "来从楚国游",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "山随平野尽",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "江入大荒流",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "月下飞天镜",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "云生结海楼",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "仍怜故乡水",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "万里送行舟",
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
    "id": "poem_m2_179",
    "chapterId": "open",
    "title": "钱塘湖春行",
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
    "summary": "读懂唐代白居易的《钱塘湖春行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_179",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《钱塘湖春行》的前四句。",
      "hints": [
        "第一句是「孤山寺北贾亭西」。",
        "第四句是「谁家新燕啄春泥」。"
      ],
      "data": {
        "poem": {
          "title": "钱塘湖春行",
          "author": "白居易",
          "lines": [
            "孤山寺北贾亭西",
            "水面初平云脚低",
            "几处早莺争暖树",
            "谁家新燕啄春泥",
            "乱花渐欲迷人眼",
            "浅草才能没马蹄",
            "最爱湖东行不足",
            "绿杨阴里白沙堤"
          ]
        },
        "bpm": 94,
        "sequence": [
          "孤山寺北贾亭西",
          "水面初平云脚低",
          "几处早莺争暖树",
          "谁家新燕啄春泥"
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
    "id": "poem_m2_172",
    "chapterId": "open",
    "title": "饮酒·其五",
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
    "summary": "读懂魏晋代陶渊明的《饮酒·其五》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_172",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《饮酒·其五》开头的四句接出来。",
      "hints": [
        "第一句是「结庐在人境」。",
        "按顺序接住前四句，到「心远地自偏」。"
      ],
      "data": {
        "poem": {
          "title": "饮酒·其五",
          "author": "陶渊明",
          "lines": [
            "结庐在人境",
            "而无车马喧",
            "问君何能尔",
            "心远地自偏",
            "采菊东篱下",
            "悠然见南山",
            "山气日夕佳",
            "飞鸟相与还",
            "此中有真意",
            "欲辨已忘言"
          ]
        },
        "bpm": 92,
        "sequence": [
          "结庐在人境",
          "而无车马喧",
          "问君何能尔",
          "心远地自偏"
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
    "id": "poem_m2_146",
    "chapterId": "open",
    "title": "春望",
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
    "summary": "读懂唐代杜甫的《春望》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_146",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《春望》的前四句。",
      "hints": [
        "第一句是「国破山河在」。",
        "第四句是「恨别鸟惊心」。"
      ],
      "data": {
        "poem": {
          "title": "春望",
          "author": "杜甫",
          "lines": [
            "国破山河在",
            "城春草木深",
            "感时花溅泪",
            "恨别鸟惊心",
            "烽火连三月",
            "家书抵万金",
            "白头搔更短",
            "浑欲不胜簪"
          ]
        },
        "bpm": 94,
        "sequence": [
          "国破山河在",
          "城春草木深",
          "感时花溅泪",
          "恨别鸟惊心"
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
    "id": "poem_m2_182",
    "chapterId": "open",
    "title": "雁门太守行",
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
    "summary": "读懂唐代李贺的《雁门太守行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_182",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《雁门太守行》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「黑云压城城欲摧」。",
        "最后一句是「提携玉龙为君死」。"
      ],
      "data": {
        "poem": {
          "title": "雁门太守行",
          "author": "李贺",
          "lines": [
            "黑云压城城欲摧",
            "甲光向日金鳞开",
            "角声满天秋色里",
            "塞上燕脂凝夜紫",
            "半卷红旗临易水",
            "霜重鼓寒声不起",
            "报君黄金台上意",
            "提携玉龙为君死"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "黑云压城城欲摧",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "甲光向日金鳞开",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "角声满天秋色里",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "塞上燕脂凝夜紫",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "半卷红旗临易水",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "霜重鼓寒声不起",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "报君黄金台上意",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "提携玉龙为君死",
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
    "id": "poem_m2_123",
    "chapterId": "open",
    "title": "赤壁",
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
    "summary": "读懂唐代杜牧的《赤壁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_123",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《赤壁》一句句点亮。",
      "hints": [
        "第一句是「折戟沉沙铁未销」。",
        "最后一句是「铜雀春深锁二乔」。"
      ],
      "data": {
        "poem": {
          "title": "赤壁",
          "author": "杜牧",
          "lines": [
            "折戟沉沙铁未销",
            "自将磨洗认前朝",
            "东风不与周郎便",
            "铜雀春深锁二乔"
          ]
        },
        "bpm": 94,
        "sequence": [
          "折戟沉沙铁未销",
          "自将磨洗认前朝",
          "东风不与周郎便",
          "铜雀春深锁二乔"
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
    "id": "poem_m2_190",
    "chapterId": "open",
    "title": "渔家傲·天接云涛连晓雾",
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
    "summary": "读懂宋代李清照的《渔家傲·天接云涛连晓雾》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_190",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《渔家傲·天接云涛连晓雾》开头的四句接出来。",
      "hints": [
        "第一句是「天接云涛连晓雾」。",
        "按顺序接住前四句，到「闻天语」。"
      ],
      "data": {
        "poem": {
          "title": "渔家傲·天接云涛连晓雾",
          "author": "李清照",
          "lines": [
            "天接云涛连晓雾",
            "星河欲转千帆舞",
            "仿佛梦魂归帝所",
            "闻天语",
            "殷勤问我归何处",
            "我报路长嗟日暮",
            "学诗谩有惊人句",
            "九万里风鹏正举",
            "风休住",
            "蓬舟吹取三山去"
          ]
        },
        "bpm": 92,
        "sequence": [
          "天接云涛连晓雾",
          "星河欲转千帆舞",
          "仿佛梦魂归帝所",
          "闻天语"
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
    "id": "poem_m2_192",
    "chapterId": "open",
    "title": "答谢中书书",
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
    "summary": "读懂南北朝代陶弘景的《答谢中书书》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_192",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《答谢中书书》开头的四句接出来。",
      "hints": [
        "第一句是「山川之美」。",
        "按顺序接住前四句，到「清流见底」。"
      ],
      "data": {
        "poem": {
          "title": "答谢中书书",
          "author": "陶弘景",
          "lines": [
            "山川之美",
            "古来共谈",
            "高峰入云",
            "清流见底",
            "两岸石壁",
            "五色交辉",
            "青林翠竹",
            "四时俱备",
            "晓雾将歇",
            "猿鸟乱鸣",
            "夕日欲颓",
            "沉鳞竞跃",
            "实是欲界之仙都",
            "自康乐以来",
            "未复有能与其奇者"
          ]
        },
        "bpm": 92,
        "sequence": [
          "山川之美",
          "古来共谈",
          "高峰入云",
          "清流见底"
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
    "id": "poem_m2_156",
    "chapterId": "open",
    "title": "庭中有奇树",
    "emoji": "🎋",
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
    "summary": "读懂两汉代佚名的《庭中有奇树》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_156",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《庭中有奇树》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「庭中有奇树」。",
        "最后一句是「但感别经时」。"
      ],
      "data": {
        "poem": {
          "title": "庭中有奇树",
          "author": "佚名",
          "lines": [
            "庭中有奇树",
            "绿叶发华滋",
            "攀条折其荣",
            "将以遗所思",
            "馨香盈怀袖",
            "路远莫致之",
            "此物何足贵",
            "但感别经时"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "庭中有奇树",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "绿叶发华滋",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "攀条折其荣",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "将以遗所思",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "馨香盈怀袖",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "路远莫致之",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "此物何足贵",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "但感别经时",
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
    "id": "poem_m2_175",
    "chapterId": "open",
    "title": "龟虽寿",
    "emoji": "📜",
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
    "summary": "读懂两汉代曹操的《龟虽寿》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_175",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《龟虽寿》开头的四句接出来。",
      "hints": [
        "第一句是「神龟虽寿」。",
        "按顺序接住前四句，到「终为土灰」。"
      ],
      "data": {
        "poem": {
          "title": "龟虽寿",
          "author": "曹操",
          "lines": [
            "神龟虽寿",
            "犹有竟时",
            "腾蛇乘雾",
            "终为土灰",
            "老骥伏枥",
            "志在千里",
            "烈士暮年",
            "壮心不已",
            "盈缩之期",
            "不但在天",
            "养怡之福",
            "可得永年",
            "幸甚至哉",
            "歌以咏志"
          ]
        },
        "bpm": 92,
        "sequence": [
          "神龟虽寿",
          "犹有竟时",
          "腾蛇乘雾",
          "终为土灰"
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
    "id": "poem_m2_161",
    "chapterId": "open",
    "title": "赠从弟·其二",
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
    "summary": "读懂两汉代东汉·刘桢的《赠从弟·其二》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_161",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《赠从弟·其二》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「亭亭山上松」。",
        "最后一句是「松柏有本性」。"
      ],
      "data": {
        "poem": {
          "title": "赠从弟·其二",
          "author": "东汉·刘桢",
          "lines": [
            "亭亭山上松",
            "瑟瑟谷中风",
            "风声一何盛",
            "松枝一何劲",
            "冰霜正惨凄",
            "终岁常端正",
            "岂不罹凝寒",
            "松柏有本性"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "亭亭山上松",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "瑟瑟谷中风",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "风声一何盛",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "松枝一何劲",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "冰霜正惨凄",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "终岁常端正",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "岂不罹凝寒",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "松柏有本性",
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
    "id": "poem_m2_149",
    "chapterId": "open",
    "title": "梁甫行",
    "emoji": "🌊",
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
    "summary": "读懂魏晋代曹植的《梁甫行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_149",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《梁甫行》的前四句。",
      "hints": [
        "第一句是「八方各异气」。",
        "第四句是「寄身于草野」。"
      ],
      "data": {
        "poem": {
          "title": "梁甫行",
          "author": "曹植",
          "lines": [
            "八方各异气",
            "千里殊风雨",
            "剧哉边海民",
            "寄身于草野",
            "妻子象禽兽",
            "行止依林阻",
            "柴门何萧条",
            "狐兔翔我宇"
          ]
        },
        "bpm": 94,
        "sequence": [
          "八方各异气",
          "千里殊风雨",
          "剧哉边海民",
          "寄身于草野"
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
    "id": "poem_m2_163",
    "chapterId": "open",
    "title": "浣溪沙·一曲新词酒一杯",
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
    "summary": "读懂宋代晏殊的《浣溪沙·一曲新词酒一杯》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_163",
    "game": {
      "template": "assemble",
      "skin": "ink",
      "taskCard": "《浣溪沙·一曲新词酒一杯》的诗碑散开了，把 6 句诗按顺序拼回卷轴。",
      "hints": [
        "第一句是「一曲新词酒一杯」。",
        "最后一句是「小园香径独徘徊」。"
      ],
      "data": {
        "poem": {
          "title": "浣溪沙·一曲新词酒一杯",
          "author": "晏殊",
          "lines": [
            "一曲新词酒一杯",
            "去年天气旧亭台",
            "夕阳西下几时回",
            "无可奈何花落去",
            "似曾相识燕归来",
            "小园香径独徘徊"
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
          },
          {
            "id": "s6",
            "accept": "p6"
          }
        ],
        "pieces": [
          {
            "id": "p4",
            "label": "无可奈何花落去",
            "slot": "s4"
          },
          {
            "id": "p1",
            "label": "一曲新词酒一杯",
            "slot": "s1"
          },
          {
            "id": "p6",
            "label": "小园香径独徘徊",
            "slot": "s6"
          },
          {
            "id": "p3",
            "label": "夕阳西下几时回",
            "slot": "s3"
          },
          {
            "id": "p2",
            "label": "去年天气旧亭台",
            "slot": "s2"
          },
          {
            "id": "p5",
            "label": "似曾相识燕归来",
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
    "id": "poem_m2_166",
    "chapterId": "open",
    "title": "采桑子·轻舟短棹西湖好",
    "emoji": "🌊",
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
    "summary": "读懂宋代欧阳修的《采桑子·轻舟短棹西湖好》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_166",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《采桑子·轻舟短棹西湖好》的前四句。",
      "hints": [
        "第一句是「轻舟短棹西湖好」。",
        "第四句是「隐隐笙歌处处随」。"
      ],
      "data": {
        "poem": {
          "title": "采桑子·轻舟短棹西湖好",
          "author": "欧阳修",
          "lines": [
            "轻舟短棹西湖好",
            "绿水逶迤",
            "芳草长堤",
            "隐隐笙歌处处随",
            "无风水面琉璃滑",
            "不觉船移",
            "微动涟漪",
            "惊起沙禽掠岸飞"
          ],
          "pinyin": {
            "逶迤": "wēi yí"
          }
        },
        "bpm": 94,
        "sequence": [
          "轻舟短棹西湖好",
          "绿水逶迤",
          "芳草长堤",
          "隐隐笙歌处处随"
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
    "id": "poem_m2_144",
    "chapterId": "open",
    "title": "相见欢·金陵城上西楼",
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
    "summary": "读懂宋代朱敦儒的《相见欢·金陵城上西楼》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_144",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《相见欢·金陵城上西楼》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「金陵城上西楼」。",
        "最后一句是「试倩悲风吹泪过扬州」。"
      ],
      "data": {
        "poem": {
          "title": "相见欢·金陵城上西楼",
          "author": "朱敦儒",
          "lines": [
            "金陵城上西楼",
            "倚清秋",
            "万里夕阳垂地大江流",
            "中原乱",
            "簪缨散",
            "几时收",
            "试倩悲风吹泪过扬州"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "金陵城上西楼",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "倚清秋",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "万里夕阳垂地大江流",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "中原乱",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "簪缨散",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "几时收",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "试倩悲风吹泪过扬州",
            "emoji": "🪶"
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
    "id": "poem_m2_231",
    "chapterId": "open",
    "title": "关雎",
    "emoji": "🌊",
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
    "summary": "读懂先秦代佚名的《关雎》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_231",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《关雎》开头的四句接出来。",
      "hints": [
        "第一句是「关关雎鸠」。",
        "按顺序接住前四句，到「君子好逑」。"
      ],
      "data": {
        "poem": {
          "title": "关雎",
          "author": "佚名",
          "lines": [
            "关关雎鸠",
            "在河之洲",
            "窈窕淑女",
            "君子好逑",
            "参差荇菜",
            "左右流之",
            "窈窕淑女",
            "寤寐求之",
            "求之不得",
            "寤寐思服",
            "悠哉悠哉",
            "辗转反侧",
            "参差荇菜",
            "左右采之",
            "窈窕淑女",
            "琴瑟友之",
            "参差荇菜",
            "左右芼之",
            "窈窕淑女",
            "钟鼓乐之"
          ]
        },
        "bpm": 92,
        "sequence": [
          "关关雎鸠",
          "在河之洲",
          "窈窕淑女",
          "君子好逑"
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
    "id": "poem_m2_232",
    "chapterId": "open",
    "title": "蒹葭",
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
    "summary": "读懂先秦代佚名的《蒹葭》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_232",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《蒹葭》开头的四句接出来。",
      "hints": [
        "第一句是「蒹葭苍苍」。",
        "按顺序接住前四句，到「在水一方」。"
      ],
      "data": {
        "poem": {
          "title": "蒹葭",
          "author": "佚名",
          "lines": [
            "蒹葭苍苍",
            "白露为霜",
            "所谓伊人",
            "在水一方",
            "溯洄从之",
            "道阻且长",
            "溯游从之",
            "宛在水中央",
            "蒹葭萋萋",
            "白露未晞",
            "所谓伊人",
            "在水之湄",
            "溯洄从之",
            "道阻且跻",
            "溯游从之",
            "宛在水中坻",
            "蒹葭采采",
            "白露未已",
            "所谓伊人",
            "在水之涘",
            "溯洄从之",
            "道阻且右",
            "溯游从之",
            "宛在水中沚"
          ]
        },
        "bpm": 92,
        "sequence": [
          "蒹葭苍苍",
          "白露为霜",
          "所谓伊人",
          "在水一方"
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
    "id": "poem_m2_233",
    "chapterId": "open",
    "title": "石壕吏",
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
    "summary": "读懂唐代杜甫的《石壕吏》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_233",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《石壕吏》开头的四句接出来。",
      "hints": [
        "第一句是「暮投石壕村」。",
        "按顺序接住前四句，到「老妇出门看」。"
      ],
      "data": {
        "poem": {
          "title": "石壕吏",
          "author": "杜甫",
          "lines": [
            "暮投石壕村",
            "有吏夜捉人",
            "老翁逾墙走",
            "老妇出门看",
            "吏呼一何怒",
            "妇啼一何苦",
            "听妇前致词",
            "三男邺城戍",
            "一男附书至",
            "二男新战死",
            "存者且偷生",
            "死者长已矣",
            "室中更无人",
            "惟有乳下孙",
            "有孙母未去",
            "出入无完裙",
            "老妪力虽衰",
            "请从吏夜归",
            "急应河阳役",
            "犹得备晨炊",
            "夜久语声绝",
            "如闻泣幽咽",
            "天明登前途",
            "独与老翁别"
          ]
        },
        "bpm": 92,
        "sequence": [
          "暮投石壕村",
          "有吏夜捉人",
          "老翁逾墙走",
          "老妇出门看"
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
    "id": "poem_m2_234",
    "chapterId": "open",
    "title": "茅屋为秋风所破歌",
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
    "summary": "读懂唐代杜甫的《茅屋为秋风所破歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_234",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《茅屋为秋风所破歌》开头的四句接出来。",
      "hints": [
        "第一句是「八月秋高风怒号」。",
        "按顺序接住前四句，到「高者挂罥长林梢」。"
      ],
      "data": {
        "poem": {
          "title": "茅屋为秋风所破歌",
          "author": "杜甫",
          "lines": [
            "八月秋高风怒号",
            "卷我屋上三重茅",
            "茅飞渡江洒江郊",
            "高者挂罥长林梢",
            "下者飘转沉塘坳",
            "南村群童欺我老无力",
            "忍能对面为盗贼",
            "公然抱茅入竹去",
            "唇焦口燥呼不得",
            "归来倚杖自叹息",
            "俄顷风定云墨色",
            "秋天漠漠向昏黑",
            "布衾多年冷似铁",
            "娇儿恶卧踏里裂",
            "床头屋漏无干处",
            "雨脚如麻未断绝",
            "自经丧乱少睡眠",
            "长夜沾湿何由彻",
            "安得广厦千万间",
            "大庇天下寒士俱欢颜",
            "风雨不动安如山",
            "呜呼",
            "何时眼前突兀见此屋",
            "吾庐独破受冻死亦足"
          ]
        },
        "bpm": 92,
        "sequence": [
          "八月秋高风怒号",
          "卷我屋上三重茅",
          "茅飞渡江洒江郊",
          "高者挂罥长林梢"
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
    "id": "poem_m2_235",
    "chapterId": "open",
    "title": "卖炭翁",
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
    "summary": "读懂唐代白居易的《卖炭翁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_235",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《卖炭翁》开头的四句接出来。",
      "hints": [
        "第一句是「卖炭翁」。",
        "按顺序接住前四句，到「两鬓苍苍十指黑」。"
      ],
      "data": {
        "poem": {
          "title": "卖炭翁",
          "author": "白居易",
          "lines": [
            "卖炭翁",
            "伐薪烧炭南山中",
            "满面尘灰烟火色",
            "两鬓苍苍十指黑",
            "卖炭得钱何所营",
            "身上衣裳口中食",
            "可怜身上衣正单",
            "心忧炭贱愿天寒",
            "夜来城外一尺雪",
            "晓驾炭车辗冰辙",
            "牛困人饥日已高",
            "市南门外泥中歇",
            "翩翩两骑来是谁",
            "黄衣使者白衫儿",
            "手把文书口称敕",
            "回车叱牛牵向北",
            "一车炭",
            "千余斤",
            "宫使驱将惜不得",
            "半匹红纱一丈绫",
            "系向牛头充炭直"
          ]
        },
        "bpm": 92,
        "sequence": [
          "卖炭翁",
          "伐薪烧炭南山中",
          "满面尘灰烟火色",
          "两鬓苍苍十指黑"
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
    "id": "poem_m2_195",
    "chapterId": "open",
    "title": "虽有嘉肴",
    "emoji": "📜",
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
    "summary": "读懂两汉代《礼记·学记》的《虽有嘉肴》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_195",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《虽有嘉肴》开头的四句接出来。",
      "hints": [
        "第一句是「虽有嘉肴」。",
        "按顺序接住前四句，到「虽有至道」。"
      ],
      "data": {
        "poem": {
          "title": "虽有嘉肴",
          "author": "《礼记·学记》",
          "lines": [
            "虽有嘉肴",
            "弗食",
            "不知其旨也",
            "虽有至道",
            "弗学",
            "不知其善也",
            "是故学然后知不足",
            "教然后知困",
            "知不足",
            "然后能自反也",
            "知困",
            "然后能自强也",
            "故曰",
            "教学相长也",
            "《兑命》曰学学半",
            "其此之谓乎"
          ]
        },
        "bpm": 92,
        "sequence": [
          "虽有嘉肴",
          "弗食",
          "不知其旨也",
          "虽有至道"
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
    "id": "poem_m2_142",
    "chapterId": "open",
    "title": "式微",
    "emoji": "📜",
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
    "summary": "读懂先秦代诗经·国风·邶风的《式微》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_142",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《式微》开头的四句接出来。",
      "hints": [
        "第一句是「式微」。",
        "按顺序接住前四句，到「微君之故」。"
      ],
      "data": {
        "poem": {
          "title": "式微",
          "author": "诗经·国风·邶风",
          "lines": [
            "式微",
            "式微",
            "胡不归",
            "微君之故",
            "胡为乎中露",
            "式微",
            "式微",
            "胡不归",
            "微君之躬",
            "胡为乎泥中"
          ]
        },
        "bpm": 92,
        "sequence": [
          "式微",
          "式微",
          "胡不归",
          "微君之故"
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
    "id": "poem_m2_171",
    "chapterId": "open",
    "title": "子衿",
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
    "summary": "读懂先秦代诗经·国风·郑风的《子衿》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_171",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《子衿》开头的四句接出来。",
      "hints": [
        "第一句是「青青子衿」。",
        "按顺序接住前四句，到「子宁不嗣音」。"
      ],
      "data": {
        "poem": {
          "title": "子衿",
          "author": "诗经·国风·郑风",
          "lines": [
            "青青子衿",
            "悠悠我心",
            "纵我不往",
            "子宁不嗣音",
            "青青子佩",
            "悠悠我思",
            "纵我不往",
            "子宁不来",
            "挑兮达兮",
            "在城阙兮",
            "一日不见",
            "如三月兮"
          ]
        },
        "bpm": 92,
        "sequence": [
          "青青子衿",
          "悠悠我心",
          "纵我不往",
          "子宁不嗣音"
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
    "id": "poem_m2_153",
    "chapterId": "open",
    "title": "送杜少府之任蜀州",
    "emoji": "🌊",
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
    "summary": "读懂唐代王勃的《送杜少府之任蜀州》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_153",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《送杜少府之任蜀州》的前四句。",
      "hints": [
        "第一句是「城阙辅三秦」。",
        "第四句是「同是宦游人」。"
      ],
      "data": {
        "poem": {
          "title": "送杜少府之任蜀州",
          "author": "王勃",
          "lines": [
            "城阙辅三秦",
            "风烟望五津",
            "与君离别意",
            "同是宦游人",
            "海内存知己",
            "天涯若比邻",
            "无为在歧路",
            "儿女共沾巾"
          ]
        },
        "bpm": 94,
        "sequence": [
          "城阙辅三秦",
          "风烟望五津",
          "与君离别意",
          "同是宦游人"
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
    "id": "poem_m2_157",
    "chapterId": "open",
    "title": "望洞庭湖赠张丞相",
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
    "summary": "读懂唐代孟浩然的《望洞庭湖赠张丞相》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_157",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《望洞庭湖赠张丞相》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「八月湖水平」。",
        "最后一句是「徒有羡鱼情」。"
      ],
      "data": {
        "poem": {
          "title": "望洞庭湖赠张丞相",
          "author": "孟浩然",
          "lines": [
            "八月湖水平",
            "涵虚混太清",
            "气蒸云梦泽",
            "波撼岳阳城",
            "欲济无舟楫",
            "端居耻圣明",
            "坐观垂钓者",
            "徒有羡鱼情"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "八月湖水平",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "涵虚混太清",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "气蒸云梦泽",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "波撼岳阳城",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "欲济无舟楫",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "端居耻圣明",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "坐观垂钓者",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "徒有羡鱼情",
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
    "id": "poem_m2_155",
    "chapterId": "open",
    "title": "题破山寺后禅院",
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
    "summary": "读懂唐代常建的《题破山寺后禅院》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_155",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《题破山寺后禅院》的前四句。",
      "hints": [
        "第一句是「清晨入古寺」。",
        "第四句是「禅房花木深」。"
      ],
      "data": {
        "poem": {
          "title": "题破山寺后禅院",
          "author": "常建",
          "lines": [
            "清晨入古寺",
            "初日照高林",
            "曲径通幽处",
            "禅房花木深",
            "山光悦鸟性",
            "潭影空人心",
            "万籁此都寂",
            "但余钟磬音"
          ]
        },
        "bpm": 94,
        "sequence": [
          "清晨入古寺",
          "初日照高林",
          "曲径通幽处",
          "禅房花木深"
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
    "id": "poem_m2_154",
    "chapterId": "open",
    "title": "送友人",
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
    "summary": "读懂唐代李白的《送友人》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_154",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《送友人》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「青山横北郭」。",
        "最后一句是「萧萧班马鸣」。"
      ],
      "data": {
        "poem": {
          "title": "送友人",
          "author": "李白",
          "lines": [
            "青山横北郭",
            "白水绕东城",
            "此地一为别",
            "孤蓬万里征",
            "浮云游子意",
            "落日故人情",
            "挥手自兹去",
            "萧萧班马鸣"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "青山横北郭",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "白水绕东城",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "此地一为别",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "孤蓬万里征",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "浮云游子意",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "落日故人情",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "挥手自兹去",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "萧萧班马鸣",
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
    "id": "poem_m2_164",
    "chapterId": "open",
    "title": "卜算子·黄州定慧院寓居作",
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
    "summary": "读懂宋代苏轼的《卜算子·黄州定慧院寓居作》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_164",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《卜算子·黄州定慧院寓居作》的前四句。",
      "hints": [
        "第一句是「缺月挂疏桐」。",
        "第四句是「缥缈孤鸿影」。"
      ],
      "data": {
        "poem": {
          "title": "卜算子·黄州定慧院寓居作",
          "author": "苏轼",
          "lines": [
            "缺月挂疏桐",
            "漏断人初静",
            "谁见幽人独往来",
            "缥缈孤鸿影",
            "惊起却回头",
            "有恨无人省",
            "拣尽寒枝不肯栖",
            "寂寞沙洲冷"
          ]
        },
        "bpm": 94,
        "sequence": [
          "缺月挂疏桐",
          "漏断人初静",
          "谁见幽人独往来",
          "缥缈孤鸿影"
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
    "id": "poem_m2_165",
    "chapterId": "open",
    "title": "卜算子·咏梅",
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
    "summary": "读懂宋代陆游的《卜算子·咏梅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_165",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《卜算子·咏梅》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「驿外断桥边」。",
        "最后一句是「只有香如故」。"
      ],
      "data": {
        "poem": {
          "title": "卜算子·咏梅",
          "author": "陆游",
          "lines": [
            "驿外断桥边",
            "寂寞开无主",
            "已是黄昏独自愁",
            "更着风和雨",
            "无意苦争春",
            "一任群芳妒",
            "零落成泥碾作尘",
            "只有香如故"
          ],
          "pinyin": {
            "只有": "zhǐ yǒu"
          }
        },
        "cards": [
          {
            "id": "l1",
            "label": "驿外断桥边",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "寂寞开无主",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "已是黄昏独自愁",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "更着风和雨",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "无意苦争春",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "一任群芳妒",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "零落成泥碾作尘",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "只有香如故",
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
    "id": "poem_m3_236",
    "chapterId": "open",
    "title": "沁园春·雪",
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
    "summary": "读懂现代代毛泽东的《沁园春·雪》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_236",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《沁园春·雪》开头的四句接出来。",
      "hints": [
        "第一句是「北国风光」。",
        "按顺序接住前四句，到「望长城内外」。"
      ],
      "data": {
        "poem": {
          "title": "沁园春·雪",
          "author": "毛泽东",
          "lines": [
            "北国风光",
            "千里冰封",
            "万里雪飘",
            "望长城内外",
            "惟余莽莽",
            "大河上下",
            "顿失滔滔",
            "山舞银蛇",
            "原驰蜡象",
            "欲与天公试比高",
            "须晴日",
            "看红装素裹",
            "分外妖娆",
            "江山如此多娇",
            "引无数英雄竞折腰",
            "惜秦皇汉武",
            "略输文采",
            "唐宗宋祖",
            "稍逊风骚",
            "一代天骄",
            "成吉思汗",
            "只识弯弓射大雕",
            "俱往矣",
            "数风流人物",
            "还看今朝"
          ]
        },
        "bpm": 92,
        "sequence": [
          "北国风光",
          "千里冰封",
          "万里雪飘",
          "望长城内外"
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
    "id": "poem_m3_243",
    "chapterId": "open",
    "title": "梅岭三章",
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
    "summary": "读懂现代代陈毅的《梅岭三章》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_243",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《梅岭三章》开头的四句接出来。",
      "hints": [
        "第一句是「一九三六年冬」。",
        "按顺序接住前四句，到「虑不得脱」。"
      ],
      "data": {
        "poem": {
          "title": "梅岭三章",
          "author": "陈毅",
          "lines": [
            "一九三六年冬",
            "梅山被围",
            "余伤病伏丛莽间二十余日",
            "虑不得脱",
            "得诗三首留衣底",
            "旋围解",
            "一",
            "断头今日意如何",
            "创业艰难百战多",
            "此去泉台招旧部",
            "旌旗十万斩阎罗",
            "二",
            "南国烽烟正十年",
            "此头须向国门悬",
            "后死诸君多努力",
            "捷报飞来当纸钱",
            "三",
            "投身革命即为家",
            "血雨腥风应有涯",
            "取义成仁今日事",
            "人间遍种自由花"
          ]
        },
        "bpm": 92,
        "sequence": [
          "一九三六年冬",
          "梅山被围",
          "余伤病伏丛莽间二十余日",
          "虑不得脱"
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
    "id": "poem_m3_237",
    "chapterId": "open",
    "title": "行路难·其一",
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
    "summary": "读懂唐代李白的《行路难·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_237",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《行路难·其一》开头的四句接出来。",
      "hints": [
        "第一句是「金樽清酒斗十千」。",
        "按顺序接住前四句，到「拔剑四顾心茫然」。"
      ],
      "data": {
        "poem": {
          "title": "行路难·其一",
          "author": "李白",
          "lines": [
            "金樽清酒斗十千",
            "玉盘珍羞直万钱",
            "停杯投箸不能食",
            "拔剑四顾心茫然",
            "欲渡黄河冰塞川",
            "将登太行雪满山",
            "闲来垂钓碧溪上",
            "忽复乘舟梦日边",
            "行路难",
            "行路难",
            "多歧路",
            "今安在",
            "长风破浪会有时",
            "直挂云帆济沧海"
          ]
        },
        "bpm": 92,
        "sequence": [
          "金樽清酒斗十千",
          "玉盘珍羞直万钱",
          "停杯投箸不能食",
          "拔剑四顾心茫然"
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
    "id": "poem_m3_173",
    "chapterId": "open",
    "title": "酬乐天扬州初逢席上见赠",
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
    "summary": "读懂唐代刘禹锡的《酬乐天扬州初逢席上见赠》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_173",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《酬乐天扬州初逢席上见赠》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「巴山楚水凄凉地」。",
        "最后一句是「暂凭杯酒长精神」。"
      ],
      "data": {
        "poem": {
          "title": "酬乐天扬州初逢席上见赠",
          "author": "刘禹锡",
          "lines": [
            "巴山楚水凄凉地",
            "二十三年弃置身",
            "怀旧空吟闻笛赋",
            "到乡翻似烂柯人",
            "沉舟侧畔千帆过",
            "病树前头万木春",
            "今日听君歌一曲",
            "暂凭杯酒长精神"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "巴山楚水凄凉地",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "二十三年弃置身",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "怀旧空吟闻笛赋",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "到乡翻似烂柯人",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "沉舟侧畔千帆过",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "病树前头万木春",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "今日听君歌一曲",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "暂凭杯酒长精神",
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
    "id": "poem_m3_160",
    "chapterId": "open",
    "title": "月夜忆舍弟",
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
    "summary": "读懂唐代杜甫的《月夜忆舍弟》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_160",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《月夜忆舍弟》的前四句。",
      "hints": [
        "第一句是「戍鼓断人行」。",
        "第四句是「月是故乡明」。"
      ],
      "data": {
        "poem": {
          "title": "月夜忆舍弟",
          "author": "杜甫",
          "lines": [
            "戍鼓断人行",
            "边秋一雁声",
            "露从今夜白",
            "月是故乡明",
            "有弟皆分散",
            "无家问死生",
            "寄书长不达",
            "况乃未休兵"
          ]
        },
        "bpm": 94,
        "sequence": [
          "戍鼓断人行",
          "边秋一雁声",
          "露从今夜白",
          "月是故乡明"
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
    "id": "poem_m3_184",
    "chapterId": "open",
    "title": "长沙过贾谊宅",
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
    "summary": "读懂唐代刘长卿的《长沙过贾谊宅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_184",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《长沙过贾谊宅》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「三年谪宦此栖迟」。",
        "最后一句是「怜君何事到天涯」。"
      ],
      "data": {
        "poem": {
          "title": "长沙过贾谊宅",
          "author": "刘长卿",
          "lines": [
            "三年谪宦此栖迟",
            "万古惟留楚客悲",
            "秋草独寻人去后",
            "寒林空见日斜时",
            "汉文有道恩犹薄",
            "湘水无情吊岂知",
            "寂寂江山摇落处",
            "怜君何事到天涯"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "三年谪宦此栖迟",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "万古惟留楚客悲",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "秋草独寻人去后",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "寒林空见日斜时",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "汉文有道恩犹薄",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "湘水无情吊岂知",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "寂寂江山摇落处",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "怜君何事到天涯",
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
    "id": "poem_m3_185",
    "chapterId": "open",
    "title": "左迁至蓝关示侄孙湘",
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
    "summary": "读懂唐代韩愈的《左迁至蓝关示侄孙湘》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_185",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《左迁至蓝关示侄孙湘》的前四句。",
      "hints": [
        "第一句是「一封朝奏九重天」。",
        "第四句是「肯将衰朽惜残年」。"
      ],
      "data": {
        "poem": {
          "title": "左迁至蓝关示侄孙湘",
          "author": "韩愈",
          "lines": [
            "一封朝奏九重天",
            "夕贬潮州路八千",
            "欲为圣明除弊事",
            "肯将衰朽惜残年",
            "云横秦岭家何在",
            "雪拥蓝关马不前",
            "知汝远来应有意",
            "好收吾骨瘴江边"
          ]
        },
        "bpm": 94,
        "sequence": [
          "一封朝奏九重天",
          "夕贬潮州路八千",
          "欲为圣明除弊事",
          "肯将衰朽惜残年"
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
    "id": "poem_m3_151",
    "chapterId": "open",
    "title": "商山早行",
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
    "summary": "读懂唐代温庭筠的《商山早行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_151",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《商山早行》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「晨起动征铎」。",
        "最后一句是「凫雁满回塘」。"
      ],
      "data": {
        "poem": {
          "title": "商山早行",
          "author": "温庭筠",
          "lines": [
            "晨起动征铎",
            "客行悲故乡",
            "鸡声茅店月",
            "人迹板桥霜",
            "槲叶落山路",
            "枳花明驿墙",
            "因思杜陵梦",
            "凫雁满回塘"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "晨起动征铎",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "客行悲故乡",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "鸡声茅店月",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "人迹板桥霜",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "槲叶落山路",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "枳花明驿墙",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "因思杜陵梦",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "凫雁满回塘",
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
    "id": "poem_m3_181",
    "chapterId": "open",
    "title": "咸阳城东楼",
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
    "summary": "读懂唐代许浑的《咸阳城东楼》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_181",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《咸阳城东楼》的前四句。",
      "hints": [
        "第一句是「一上高城万里愁」。",
        "第四句是「山雨欲来风满楼」。"
      ],
      "data": {
        "poem": {
          "title": "咸阳城东楼",
          "author": "许浑",
          "lines": [
            "一上高城万里愁",
            "蒹葭杨柳似汀洲",
            "溪云初起日沉阁",
            "山雨欲来风满楼",
            "鸟下绿芜秦苑夕",
            "蝉鸣黄叶汉宫秋",
            "行人莫问当年事",
            "故国东来渭水流"
          ]
        },
        "bpm": 94,
        "sequence": [
          "一上高城万里愁",
          "蒹葭杨柳似汀洲",
          "溪云初起日沉阁",
          "山雨欲来风满楼"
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
    "id": "poem_m3_180",
    "chapterId": "open",
    "title": "无题·相见时难别亦难",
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
    "summary": "读懂唐代李商隐的《无题·相见时难别亦难》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_180",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《无题·相见时难别亦难》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「相见时难别亦难」。",
        "最后一句是「青鸟殷勤为探看」。"
      ],
      "data": {
        "poem": {
          "title": "无题·相见时难别亦难",
          "author": "李商隐",
          "lines": [
            "相见时难别亦难",
            "东风无力百花残",
            "春蚕到死丝方尽",
            "蜡炬成灰泪始干",
            "晓镜但愁云鬓改",
            "夜吟应觉月光寒",
            "蓬山此去无多路",
            "青鸟殷勤为探看"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "相见时难别亦难",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "东风无力百花残",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "春蚕到死丝方尽",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "蜡炬成灰泪始干",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "晓镜但愁云鬓改",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "夜吟应觉月光寒",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "蓬山此去无多路",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "青鸟殷勤为探看",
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
    "id": "poem_m3_239",
    "chapterId": "open",
    "title": "行香子·树绕村庄",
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
    "summary": "读懂北宋代秦观的《行香子·树绕村庄》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_239",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《行香子·树绕村庄》开头的四句接出来。",
      "hints": [
        "第一句是「树绕村庄」。",
        "按顺序接住前四句，到「豪兴徜徉」。"
      ],
      "data": {
        "poem": {
          "title": "行香子·树绕村庄",
          "author": "秦观",
          "lines": [
            "树绕村庄",
            "水满陂塘",
            "倚东风",
            "豪兴徜徉",
            "小园几许",
            "收尽春光",
            "有桃花红",
            "李花白",
            "菜花黄",
            "远远围墙",
            "隐隐茅堂",
            "飏青旗",
            "流水桥旁",
            "偶然乘兴",
            "步过东冈",
            "正莺儿啼",
            "燕儿舞",
            "蝶儿忙"
          ],
          "pinyin": {
            "水满陂": "shuǐ mǎn bēi"
          }
        },
        "bpm": 92,
        "sequence": [
          "树绕村庄",
          "水满陂塘",
          "倚东风",
          "豪兴徜徉"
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
    "id": "poem_m3_167",
    "chapterId": "open",
    "title": "丑奴儿·书博山道中壁",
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
    "summary": "读懂宋代辛弃疾的《丑奴儿·书博山道中壁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_167",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《丑奴儿·书博山道中壁》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「少年不识愁滋味」。",
        "最后一句是「却道天凉好个秋」。"
      ],
      "data": {
        "poem": {
          "title": "丑奴儿·书博山道中壁",
          "author": "辛弃疾",
          "lines": [
            "少年不识愁滋味",
            "爱上层楼",
            "爱上层楼",
            "为赋新词强说愁",
            "而今识尽愁滋味",
            "欲说还休",
            "欲说还休",
            "却道天凉好个秋"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "少年不识愁滋味",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "爱上层楼",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "爱上层楼",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "为赋新词强说愁",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "而今识尽愁滋味",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "欲说还休",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "欲说还休",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "却道天凉好个秋",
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
    "id": "poem_m3_189",
    "chapterId": "open",
    "title": "渔家傲·秋思",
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
    "summary": "读懂宋代范仲淹的《渔家傲·秋思》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_189",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《渔家傲·秋思》开头的四句接出来。",
      "hints": [
        "第一句是「塞下秋来风景异」。",
        "按顺序接住前四句，到「千嶂里」。"
      ],
      "data": {
        "poem": {
          "title": "渔家傲·秋思",
          "author": "范仲淹",
          "lines": [
            "塞下秋来风景异",
            "衡阳雁去无留意",
            "四面边声连角起",
            "千嶂里",
            "长烟落日孤城闭",
            "浊酒一杯家万里",
            "燕然未勒归无计",
            "羌管悠悠霜满地",
            "人不寐",
            "将军白发征夫泪"
          ],
          "pinyin": {
            "白发": "bái fà"
          }
        },
        "bpm": 92,
        "sequence": [
          "塞下秋来风景异",
          "衡阳雁去无留意",
          "四面边声连角起",
          "千嶂里"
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
    "id": "poem_m3_193",
    "chapterId": "open",
    "title": "江城子·密州出猎",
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
    "summary": "读懂宋代苏轼的《江城子·密州出猎》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_193",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《江城子·密州出猎》开头的四句接出来。",
      "hints": [
        "第一句是「老夫聊发少年狂」。",
        "按顺序接住前四句，到「锦帽貂裘」。"
      ],
      "data": {
        "poem": {
          "title": "江城子·密州出猎",
          "author": "苏轼",
          "lines": [
            "老夫聊发少年狂",
            "左牵黄",
            "右擎苍",
            "锦帽貂裘",
            "千骑卷平冈",
            "为报倾城随太守",
            "亲射虎",
            "看孙郎",
            "酒酣胸胆尚开张",
            "鬓微霜",
            "又何妨",
            "持节云中",
            "何日遣冯唐",
            "会挽雕弓如满月",
            "西北望",
            "射天狼"
          ]
        },
        "bpm": 92,
        "sequence": [
          "老夫聊发少年狂",
          "左牵黄",
          "右擎苍",
          "锦帽貂裘"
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
    "id": "poem_m3_188",
    "chapterId": "open",
    "title": "破阵子·为陈同甫赋壮词以寄之",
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
    "summary": "读懂宋代辛弃疾的《破阵子·为陈同甫赋壮词以寄之》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_188",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《破阵子·为陈同甫赋壮词以寄之》开头的四句接出来。",
      "hints": [
        "第一句是「醉里挑灯看剑」。",
        "按顺序接住前四句，到「五十弦翻塞外声」。"
      ],
      "data": {
        "poem": {
          "title": "破阵子·为陈同甫赋壮词以寄之",
          "author": "辛弃疾",
          "lines": [
            "醉里挑灯看剑",
            "梦回吹角连营",
            "八百里分麾下炙",
            "五十弦翻塞外声",
            "沙场秋点兵",
            "马作的卢飞快",
            "弓如霹雳弦惊",
            "了却君王天下事",
            "赢得生前身后名",
            "可怜白发生"
          ],
          "pinyin": {
            "白发": "bái fà"
          }
        },
        "bpm": 92,
        "sequence": [
          "醉里挑灯看剑",
          "梦回吹角连营",
          "八百里分麾下炙",
          "五十弦翻塞外声"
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
    "id": "poem_m3_240",
    "chapterId": "open",
    "title": "满江红·小住京华",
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
    "summary": "读懂近代代秋瑾的《满江红·小住京华》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_240",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《满江红·小住京华》开头的四句接出来。",
      "hints": [
        "第一句是「小住京华」。",
        "按顺序接住前四句，到「秋容如拭」。"
      ],
      "data": {
        "poem": {
          "title": "满江红·小住京华",
          "author": "秋瑾",
          "lines": [
            "小住京华",
            "早又是中秋佳节",
            "为篱下黄花开遍",
            "秋容如拭",
            "四面歌残终破楚",
            "八年风味徒思浙",
            "苦将侬强派作蛾眉",
            "殊未屑",
            "身不得",
            "男儿列",
            "心却比",
            "男儿烈",
            "算平生肝胆",
            "因人常热",
            "俗子胸襟谁识我",
            "英雄末路当磨折",
            "莽红尘何处觅知音",
            "青衫湿"
          ]
        },
        "bpm": 92,
        "sequence": [
          "小住京华",
          "早又是中秋佳节",
          "为篱下黄花开遍",
          "秋容如拭"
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
    "id": "poem_m3_241",
    "chapterId": "open",
    "title": "十五从军征",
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
    "summary": "读懂汉代佚名的《十五从军征》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_241",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《十五从军征》开头的四句接出来。",
      "hints": [
        "第一句是「十五从军征」。",
        "按顺序接住前四句，到「家中有阿谁」。"
      ],
      "data": {
        "poem": {
          "title": "十五从军征",
          "author": "佚名",
          "lines": [
            "十五从军征",
            "八十始得归",
            "道逢乡里人",
            "家中有阿谁",
            "遥看是君家",
            "松柏冢累累",
            "兔从狗窦入",
            "雉从梁上飞",
            "中庭生旅谷",
            "井上生旅葵",
            "舂谷持作饭",
            "采葵持作羹",
            "羹饭一时熟",
            "不知贻阿谁",
            "出门东向看",
            "泪落沾我衣"
          ]
        },
        "bpm": 92,
        "sequence": [
          "十五从军征",
          "八十始得归",
          "道逢乡里人",
          "家中有阿谁"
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
    "id": "poem_m3_242",
    "chapterId": "open",
    "title": "白雪歌送武判官归京",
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
    "summary": "读懂唐代岑参的《白雪歌送武判官归京》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_242",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《白雪歌送武判官归京》开头的四句接出来。",
      "hints": [
        "第一句是「北风卷地白草折」。",
        "按顺序接住前四句，到「千树万树梨花开」。"
      ],
      "data": {
        "poem": {
          "title": "白雪歌送武判官归京",
          "author": "岑参",
          "lines": [
            "北风卷地白草折",
            "胡天八月即飞雪",
            "忽如一夜春风来",
            "千树万树梨花开",
            "散入珠帘湿罗幕",
            "狐裘不暖锦衾薄",
            "将军角弓不得控",
            "都护铁衣冷难着",
            "瀚海阑干百丈冰",
            "愁云惨淡万里凝",
            "中军置酒饮归客",
            "胡琴琵琶与羌笛",
            "纷纷暮雪下辕门",
            "风掣红旗冻不翻",
            "轮台东门送君去",
            "去时雪满天山路",
            "山回路转不见君",
            "雪上空留马行处"
          ],
          "pinyin": {
            "卷地": "juǎn dì",
            "琵琶": "pí pa",
            "散入": "sàn rù"
          }
        },
        "bpm": 92,
        "sequence": [
          "北风卷地白草折",
          "胡天八月即飞雪",
          "忽如一夜春风来",
          "千树万树梨花开"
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
    "id": "poem_m3_178",
    "chapterId": "open",
    "title": "南乡子·登京口北固亭有怀",
    "emoji": "🌊",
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
    "summary": "读懂宋代辛弃疾的《南乡子·登京口北固亭有怀》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_178",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《南乡子·登京口北固亭有怀》开头的四句接出来。",
      "hints": [
        "第一句是「何处望神州」。",
        "按顺序接住前四句，到「悠悠」。"
      ],
      "data": {
        "poem": {
          "title": "南乡子·登京口北固亭有怀",
          "author": "辛弃疾",
          "lines": [
            "何处望神州",
            "满眼风光北固楼",
            "千古兴亡多少事",
            "悠悠",
            "不尽长江滚滚流",
            "年少万兜鍪",
            "坐断东南战未休",
            "天下英雄谁敌手",
            "曹刘",
            "生子当如孙仲谋"
          ]
        },
        "bpm": 92,
        "sequence": [
          "何处望神州",
          "满眼风光北固楼",
          "千古兴亡多少事",
          "悠悠"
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
    "id": "poem_m3_176",
    "chapterId": "open",
    "title": "过零丁洋",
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
    "summary": "读懂宋代文天祥的《过零丁洋》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_176",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《过零丁洋》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「辛苦遭逢起一经」。",
        "最后一句是「留取丹心照汗青」。"
      ],
      "data": {
        "poem": {
          "title": "过零丁洋",
          "author": "文天祥",
          "lines": [
            "辛苦遭逢起一经",
            "干戈寥落四周星",
            "山河破碎风飘絮",
            "身世浮沉雨打萍",
            "惶恐滩头说惶恐",
            "零丁洋里叹零丁",
            "人生自古谁无死",
            "留取丹心照汗青"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "辛苦遭逢起一经",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "干戈寥落四周星",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "山河破碎风飘絮",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "身世浮沉雨打萍",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "惶恐滩头说惶恐",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "零丁洋里叹零丁",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "人生自古谁无死",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "留取丹心照汗青",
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
    "id": "poem_m3_168",
    "chapterId": "open",
    "title": "山坡羊·潼关怀古",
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
    "summary": "读懂元代张养浩的《山坡羊·潼关怀古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_168",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《山坡羊·潼关怀古》开头的四句接出来。",
      "hints": [
        "第一句是「峰峦如聚」。",
        "按顺序接住前四句，到「望西都」。"
      ],
      "data": {
        "poem": {
          "title": "山坡羊·潼关怀古",
          "author": "张养浩",
          "lines": [
            "峰峦如聚",
            "波涛如怒",
            "山河表里潼关路",
            "望西都",
            "意踌躇",
            "伤心秦汉经行处",
            "宫阙万间都做了土",
            "兴",
            "百姓苦",
            "亡",
            "百姓苦"
          ]
        },
        "bpm": 92,
        "sequence": [
          "峰峦如聚",
          "波涛如怒",
          "山河表里潼关路",
          "望西都"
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
    "id": "poem_m3_187",
    "chapterId": "open",
    "title": "定风波·莫听穿林打叶声",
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
    "summary": "读懂宋代苏轼的《定风波·莫听穿林打叶声》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_187",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《定风波·莫听穿林打叶声》开头的四句接出来。",
      "hints": [
        "第一句是「莫听穿林打叶声」。",
        "按顺序接住前四句，到「谁怕」。"
      ],
      "data": {
        "poem": {
          "title": "定风波·莫听穿林打叶声",
          "author": "苏轼",
          "lines": [
            "莫听穿林打叶声",
            "何妨吟啸且徐行",
            "竹杖芒鞋轻胜马",
            "谁怕",
            "一蓑烟雨任平生",
            "料峭春风吹酒醒",
            "微冷",
            "山头斜照却相迎",
            "回首向来萧瑟处",
            "归去",
            "也无风雨也无晴"
          ]
        },
        "bpm": 92,
        "sequence": [
          "莫听穿林打叶声",
          "何妨吟啸且徐行",
          "竹杖芒鞋轻胜马",
          "谁怕"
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
    "id": "poem_m3_186",
    "chapterId": "open",
    "title": "临江仙·夜登小阁忆洛中旧游",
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
    "summary": "读懂宋代陈与义的《临江仙·夜登小阁忆洛中旧游》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_186",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《临江仙·夜登小阁忆洛中旧游》开头的四句接出来。",
      "hints": [
        "第一句是「忆昔午桥桥上饮」。",
        "按顺序接住前四句，到「杏花疏影里」。"
      ],
      "data": {
        "poem": {
          "title": "临江仙·夜登小阁忆洛中旧游",
          "author": "陈与义",
          "lines": [
            "忆昔午桥桥上饮",
            "坐中多是豪英",
            "长沟流月去无声",
            "杏花疏影里",
            "吹笛到天明",
            "二十余年如一梦",
            "此身虽在堪惊",
            "闲登小阁看新晴",
            "古今多少事",
            "渔唱起三更"
          ]
        },
        "bpm": 92,
        "sequence": [
          "忆昔午桥桥上饮",
          "坐中多是豪英",
          "长沟流月去无声",
          "杏花疏影里"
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
    "id": "poem_m3_170",
    "chapterId": "open",
    "title": "太常引·建康中秋夜为吕叔潜赋",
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
    "summary": "读懂宋代辛弃疾的《太常引·建康中秋夜为吕叔潜赋》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_170",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《太常引·建康中秋夜为吕叔潜赋》开头的四句接出来。",
      "hints": [
        "第一句是「一轮秋影转金波」。",
        "按顺序接住前四句，到「被白发」。"
      ],
      "data": {
        "poem": {
          "title": "太常引·建康中秋夜为吕叔潜赋",
          "author": "辛弃疾",
          "lines": [
            "一轮秋影转金波",
            "飞镜又重磨",
            "把酒问姮娥",
            "被白发",
            "欺人奈何",
            "乘风好去",
            "长空万里",
            "直下看山河",
            "斫去桂婆娑",
            "人道是",
            "清光更多"
          ],
          "pinyin": {
            "白发": "bái fà"
          }
        },
        "bpm": 92,
        "sequence": [
          "一轮秋影转金波",
          "飞镜又重磨",
          "把酒问姮娥",
          "被白发"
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
    "id": "poem_m3_162",
    "chapterId": "open",
    "title": "浣溪沙·身向云山那畔行",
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
    "summary": "读懂清代纳兰性德的《浣溪沙·身向云山那畔行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_162",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《浣溪沙·身向云山那畔行》一句句点亮。",
      "hints": [
        "第一句是「身向云山那畔行」。",
        "最后一句是「古今幽恨几时平」。"
      ],
      "data": {
        "poem": {
          "title": "浣溪沙·身向云山那畔行",
          "author": "纳兰性德",
          "lines": [
            "身向云山那畔行",
            "北风吹断马嘶声",
            "深秋远塞若为情",
            "一抹晚烟荒戍垒",
            "半竿斜日旧关城",
            "古今幽恨几时平"
          ]
        },
        "bpm": 94,
        "sequence": [
          "身向云山那畔行",
          "北风吹断马嘶声",
          "深秋远塞若为情",
          "一抹晚烟荒戍垒",
          "半竿斜日旧关城",
          "古今幽恨几时平"
        ]
      },
      "win": {
        "type": "comboReached",
        "value": 6
      },
      "fx": {
        "success": "petal-storm"
      }
    }
  },
  {
    "id": "poem_m3_150",
    "chapterId": "open",
    "title": "南安军",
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
    "summary": "读懂宋代文天祥的《南安军》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_150",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《南安军》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「梅花南北路」。",
        "最后一句是「梦中行采薇」。"
      ],
      "data": {
        "poem": {
          "title": "南安军",
          "author": "文天祥",
          "lines": [
            "梅花南北路",
            "风雨湿征衣",
            "出岭同谁出",
            "归乡如此归",
            "山河千古在",
            "城郭一时非",
            "饿死真吾志",
            "梦中行采薇"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "梅花南北路",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "风雨湿征衣",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "出岭同谁出",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "归乡如此归",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "山河千古在",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "城郭一时非",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "饿死真吾志",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "梦中行采薇",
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
    "id": "poem_m3_145",
    "chapterId": "open",
    "title": "别云间",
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
    "summary": "读懂明代夏完淳的《别云间》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_145",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《别云间》的前四句。",
      "hints": [
        "第一句是「三年羁旅客」。",
        "第四句是「谁言天地宽」。"
      ],
      "data": {
        "poem": {
          "title": "别云间",
          "author": "夏完淳",
          "lines": [
            "三年羁旅客",
            "今日又南冠",
            "无限山河泪",
            "谁言天地宽",
            "已知泉路近",
            "欲别故乡难",
            "毅魄归来日",
            "灵旗空际看"
          ]
        },
        "bpm": 94,
        "sequence": [
          "三年羁旅客",
          "今日又南冠",
          "无限山河泪",
          "谁言天地宽"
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
    "id": "poem_m3_169",
    "chapterId": "open",
    "title": "山坡羊·骊山怀古",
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
    "summary": "读懂元代张养浩的《山坡羊·骊山怀古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_169",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《山坡羊·骊山怀古》开头的四句接出来。",
      "hints": [
        "第一句是「骊山四顾」。",
        "按顺序接住前四句，到「只见草萧疏」。"
      ],
      "data": {
        "poem": {
          "title": "山坡羊·骊山怀古",
          "author": "张养浩",
          "lines": [
            "骊山四顾",
            "阿房一炬",
            "当时奢侈今何处",
            "只见草萧疏",
            "水萦纡",
            "至今遗恨迷烟树",
            "列国周齐秦汉楚",
            "赢",
            "都变做了土",
            "输",
            "都变做了土"
          ]
        },
        "bpm": 92,
        "sequence": [
          "骊山四顾",
          "阿房一炬",
          "当时奢侈今何处",
          "只见草萧疏"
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
    "id": "poem_m3_191",
    "chapterId": "open",
    "title": "朝天子·咏喇叭",
    "emoji": "🌊",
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
    "summary": "读懂明代王磐的《朝天子·咏喇叭》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_191",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《朝天子·咏喇叭》开头的四句接出来。",
      "hints": [
        "第一句是「喇叭」。",
        "按顺序接住前四句，到「官船来往乱如麻」。"
      ],
      "data": {
        "poem": {
          "title": "朝天子·咏喇叭",
          "author": "王磐",
          "lines": [
            "喇叭",
            "唢呐",
            "曲儿小腔儿大",
            "官船来往乱如麻",
            "全仗你抬声价",
            "军听了军愁",
            "民听了民怕",
            "哪里去辨甚么真共假",
            "眼见的吹翻了这家",
            "吹伤了那家",
            "只吹的水尽鹅飞罢"
          ]
        },
        "bpm": 92,
        "sequence": [
          "喇叭",
          "唢呐",
          "曲儿小腔儿大",
          "官船来往乱如麻"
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
    "id": "poem_h1_244",
    "chapterId": "open",
    "title": "沁园春·长沙",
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
    "summary": "读懂现代代毛泽东的《沁园春·长沙》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_244",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《沁园春·长沙》开头的四句接出来。",
      "hints": [
        "第一句是「独立寒秋」。",
        "按顺序接住前四句，到「看万山红遍」。"
      ],
      "data": {
        "poem": {
          "title": "沁园春·长沙",
          "author": "毛泽东",
          "lines": [
            "独立寒秋",
            "湘江北去",
            "橘子洲头",
            "看万山红遍",
            "层林尽染",
            "漫江碧透",
            "百舸争流",
            "鹰击长空",
            "鱼翔浅底",
            "万类霜天竞自由",
            "怅寥廓",
            "问苍茫大地",
            "谁主沉浮",
            "携来百侣曾游",
            "忆往昔峥嵘岁月稠",
            "恰同学少年",
            "风华正茂",
            "书生意气",
            "挥斥方遒",
            "指点江山",
            "激扬文字",
            "粪土当年万户侯",
            "曾记否",
            "到中流击水",
            "浪遏飞舟"
          ]
        },
        "bpm": 92,
        "sequence": [
          "独立寒秋",
          "湘江北去",
          "橘子洲头",
          "看万山红遍"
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
    "id": "poem_h1_204",
    "chapterId": "open",
    "title": "芣苢",
    "emoji": "📜",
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
    "summary": "读懂先秦代诗经·国风·周南的《芣苢》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_204",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《芣苢》开头的四句接出来。",
      "hints": [
        "第一句是「采采芣苢」。",
        "按顺序接住前四句，到「薄言有之」。"
      ],
      "data": {
        "poem": {
          "title": "芣苢",
          "author": "诗经·国风·周南",
          "lines": [
            "采采芣苢",
            "薄言采之",
            "采采芣苢",
            "薄言有之",
            "采采芣苢",
            "薄言掇之",
            "采采芣苢",
            "薄言捋之",
            "采采芣苢",
            "薄言袺之",
            "采采芣苢",
            "薄言襭之"
          ]
        },
        "bpm": 92,
        "sequence": [
          "采采芣苢",
          "薄言采之",
          "采采芣苢",
          "薄言有之"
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
    "id": "poem_h1_207",
    "chapterId": "open",
    "title": "插秧歌",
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
    "summary": "读懂宋代杨万里的《插秧歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_207",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《插秧歌》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「田夫抛秧田妇接」。",
        "最后一句是「照管鹅儿与雏鸭」。"
      ],
      "data": {
        "poem": {
          "title": "插秧歌",
          "author": "杨万里",
          "lines": [
            "田夫抛秧田妇接",
            "小儿拔秧大儿插",
            "笠是兜鍪蓑是甲",
            "雨从头上湿到胛",
            "唤渠朝餐歇半霎",
            "低头折腰只不答",
            "秧根未牢莳未匝",
            "照管鹅儿与雏鸭"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "田夫抛秧田妇接",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "小儿拔秧大儿插",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "笠是兜鍪蓑是甲",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "雨从头上湿到胛",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "唤渠朝餐歇半霎",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "低头折腰只不答",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "秧根未牢莳未匝",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "照管鹅儿与雏鸭",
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
    "id": "poem_h1_245",
    "chapterId": "open",
    "title": "短歌行",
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
    "summary": "读懂东汉代曹操的《短歌行》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_245",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《短歌行》开头的四句接出来。",
      "hints": [
        "第一句是「对酒当歌」。",
        "按顺序接住前四句，到「去日苦多」。"
      ],
      "data": {
        "poem": {
          "title": "短歌行",
          "author": "曹操",
          "lines": [
            "对酒当歌",
            "人生几何",
            "譬如朝露",
            "去日苦多",
            "慨当以慷",
            "忧思难忘",
            "何以解忧",
            "唯有杜康",
            "青青子衿",
            "悠悠我心",
            "但为君故",
            "沉吟至今",
            "呦呦鹿鸣",
            "食野之苹",
            "我有嘉宾",
            "鼓瑟吹笙",
            "明明如月",
            "何时可掇",
            "忧从中来",
            "不可断绝",
            "越陌度阡",
            "枉用相存",
            "契阔谈讌",
            "心念旧恩",
            "月明星稀",
            "乌鹊南飞",
            "绕树三匝",
            "何枝可依",
            "山不厌高",
            "海不厌深",
            "周公吐哺",
            "天下归心"
          ]
        },
        "bpm": 92,
        "sequence": [
          "对酒当歌",
          "人生几何",
          "譬如朝露",
          "去日苦多"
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
    "id": "poem_h1_246",
    "chapterId": "open",
    "title": "归园田居·其一",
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
    "summary": "读懂东晋代陶渊明的《归园田居·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_246",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《归园田居·其一》开头的四句接出来。",
      "hints": [
        "第一句是「少无适俗韵」。",
        "按顺序接住前四句，到「一去三十年」。"
      ],
      "data": {
        "poem": {
          "title": "归园田居·其一",
          "author": "陶渊明",
          "lines": [
            "少无适俗韵",
            "性本爱丘山",
            "误落尘网中",
            "一去三十年",
            "羁鸟恋旧林",
            "池鱼思故渊",
            "开荒南野际",
            "守拙归园田",
            "方宅十余亩",
            "草屋八九间",
            "榆柳荫后檐",
            "桃李罗堂前",
            "暧暧远人村",
            "依依墟里烟",
            "狗吠深巷中",
            "鸡鸣桑树颠",
            "户庭无尘杂",
            "虚室有余闲",
            "久在樊笼里",
            "复得返自然"
          ]
        },
        "bpm": 92,
        "sequence": [
          "少无适俗韵",
          "性本爱丘山",
          "误落尘网中",
          "一去三十年"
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
    "id": "poem_h1_247",
    "chapterId": "open",
    "title": "梦游天姥吟留别",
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
    "summary": "读懂唐代李白的《梦游天姥吟留别》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_247",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《梦游天姥吟留别》开头的四句接出来。",
      "hints": [
        "第一句是「海客谈瀛洲」。",
        "按顺序接住前四句，到「云霞明灭或可睹」。"
      ],
      "data": {
        "poem": {
          "title": "梦游天姥吟留别",
          "author": "李白",
          "lines": [
            "海客谈瀛洲",
            "烟涛微茫信难求",
            "越人语天姥",
            "云霞明灭或可睹",
            "天姥连天向天横",
            "势拔五岳掩赤城",
            "天台四万八千丈",
            "对此欲倒东南倾",
            "我欲因之梦吴越",
            "一夜飞度镜湖月",
            "湖月照我影",
            "送我至剡溪",
            "谢公宿处今尚在",
            "渌水荡漾清猿啼",
            "脚著谢公屐",
            "身登青云梯",
            "半壁见海日",
            "空中闻天鸡",
            "千岩万转路不定",
            "迷花倚石忽已暝",
            "熊咆龙吟殷岩泉",
            "栗深林兮惊层巅",
            "云青青兮欲雨",
            "水澹澹兮生烟",
            "列缺霹雳",
            "丘峦崩摧",
            "洞天石扉",
            "訇然中开",
            "青冥浩荡不见底",
            "日月照耀金银台",
            "霓为衣兮风为马",
            "云之君兮纷纷而来下",
            "虎鼓瑟兮鸾回车",
            "仙之人兮列如麻",
            "忽魂悸以魄动",
            "恍惊起而长嗟",
            "惟觉时之枕席",
            "失向来之烟霞",
            "世间行乐亦如此",
            "古来万事东流水",
            "别君去兮何时还",
            "且放白鹿青崖间",
            "须行即骑访名山",
            "安能摧眉折腰事权贵",
            "使我不得开心颜"
          ]
        },
        "bpm": 92,
        "sequence": [
          "海客谈瀛洲",
          "烟涛微茫信难求",
          "越人语天姥",
          "云霞明灭或可睹"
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
    "id": "poem_h1_208",
    "chapterId": "open",
    "title": "登高",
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
    "summary": "读懂唐代杜甫的《登高》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_208",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《登高》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「风急天高猿啸哀」。",
        "最后一句是「潦倒新停浊酒杯」。"
      ],
      "data": {
        "poem": {
          "title": "登高",
          "author": "杜甫",
          "lines": [
            "风急天高猿啸哀",
            "渚清沙白鸟飞回",
            "无边落木萧萧下",
            "不尽长江滚滚来",
            "万里悲秋常作客",
            "百年多病独登台",
            "艰难苦恨繁霜鬓",
            "潦倒新停浊酒杯"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "风急天高猿啸哀",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "渚清沙白鸟飞回",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "无边落木萧萧下",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "不尽长江滚滚来",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "万里悲秋常作客",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "百年多病独登台",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "艰难苦恨繁霜鬓",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "潦倒新停浊酒杯",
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
    "id": "poem_h1_248",
    "chapterId": "open",
    "title": "琵琶行并序",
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
    "summary": "读懂唐代白居易的《琵琶行并序》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_248",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《琵琶行并序》开头的四句接出来。",
      "hints": [
        "第一句是「元和十年」。",
        "按顺序接住前四句，到「送客湓浦口」。"
      ],
      "data": {
        "poem": {
          "title": "琵琶行并序",
          "author": "白居易",
          "lines": [
            "元和十年",
            "予左迁九江郡司马",
            "明年秋",
            "送客湓浦口",
            "闻舟中夜弹琵琶者",
            "听其音",
            "铮铮然有京都声",
            "问其人",
            "本长安倡女",
            "尝学琵琶于穆曹二善才",
            "年长色衰",
            "委身为贾人妇",
            "遂命酒",
            "使快弹数曲",
            "曲罢悯然",
            "自叙少小时欢乐事",
            "今漂沦憔悴",
            "转徙于江湖间",
            "予出官二年",
            "恬然自安",
            "感斯人言",
            "是夕始觉有迁谪意",
            "因为长句",
            "歌以赠之",
            "凡六百一十六言",
            "命曰《琵琶行》",
            "浔阳江头夜送客",
            "枫叶荻花秋瑟瑟",
            "主人下马客在船",
            "举酒欲饮无管弦",
            "醉不成欢惨将别",
            "别时茫茫江浸月",
            "忽闻水上琵琶声",
            "主人忘归客不发",
            "寻声暗问弹者谁",
            "琵琶声停欲语迟",
            "移船相近邀相见",
            "添酒回灯重开宴",
            "千呼万唤始出来",
            "犹抱琵琶半遮面",
            "转轴拨弦三两声",
            "未成曲调先有情",
            "弦弦掩抑声声思",
            "似诉平生不得志",
            "低眉信手续续弹",
            "说尽心中无限事",
            "轻拢慢捻抹复挑",
            "初为《霓裳》后《六幺》",
            "大弦嘈嘈如急雨",
            "小弦切切如私语",
            "嘈嘈切切错杂弹",
            "大珠小珠落玉盘",
            "间关莺语花底滑",
            "幽咽泉流冰下难",
            "冰泉冷涩弦凝绝",
            "凝绝不通声暂歇",
            "别有幽愁暗恨生",
            "此时无声胜有声",
            "银瓶乍破水浆迸",
            "铁骑突出刀枪鸣",
            "曲终收拨当心画",
            "四弦一声如裂帛",
            "东船西舫悄无言",
            "唯见江心秋月白",
            "沉吟放拨插弦中",
            "整顿衣裳起敛容",
            "自言本是京城女",
            "家在虾蟆陵下住",
            "十三学得琵琶成",
            "名属教坊第一部",
            "曲罢曾教善才服",
            "妆成每被秋娘妒",
            "五陵年少争缠头",
            "一曲红绡不知数",
            "钿头银篦击节碎",
            "血色罗裙翻酒污",
            "今年欢笑复明年",
            "秋月春风等闲度",
            "弟走从军阿姨死",
            "暮去朝来颜色故",
            "门前冷落鞍马稀",
            "老大嫁作商人妇",
            "商人重利轻别离",
            "前月浮梁买茶去",
            "去来江口守空船",
            "绕船月明江水寒",
            "夜深忽梦少年事",
            "梦啼妆泪红阑干",
            "我闻琵琶已叹息",
            "又闻此语重唧唧",
            "同是天涯沦落人",
            "相逢何必曾相识",
            "我从去年辞帝京",
            "谪居卧病浔阳城",
            "浔阳地僻无音乐",
            "终岁不闻丝竹声",
            "住近湓江地低湿",
            "黄芦苦竹绕宅生",
            "其间旦暮闻何物",
            "杜鹃啼血猿哀鸣",
            "春江花朝秋月夜",
            "往往取酒还独倾",
            "岂无山歌与村笛",
            "呕哑嘲哳难为听",
            "今夜闻君琵琶语",
            "如听仙乐耳暂明",
            "莫辞更坐弹一曲",
            "为君翻作《琵琶行》",
            "感我此言良久立",
            "却坐促弦弦转急",
            "凄凄不似向前声",
            "满座重闻皆掩泣",
            "座中泣下谁最多",
            "江州司马青衫湿"
          ],
          "pinyin": {
            "少小": "shào xiǎo",
            "琵琶": "pí pa"
          }
        },
        "bpm": 92,
        "sequence": [
          "元和十年",
          "予左迁九江郡司马",
          "明年秋",
          "送客湓浦口"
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
    "id": "poem_h1_249",
    "chapterId": "open",
    "title": "念奴娇·赤壁怀古",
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
    "summary": "读懂北宋代苏轼的《念奴娇·赤壁怀古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_249",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《念奴娇·赤壁怀古》开头的四句接出来。",
      "hints": [
        "第一句是「大江东去」。",
        "按顺序接住前四句，到「故垒西边」。"
      ],
      "data": {
        "poem": {
          "title": "念奴娇·赤壁怀古",
          "author": "苏轼",
          "lines": [
            "大江东去",
            "浪淘尽",
            "千古风流人物",
            "故垒西边",
            "人道是",
            "三国周郎赤壁",
            "乱石穿空",
            "惊涛拍岸",
            "卷起千堆雪",
            "江山如画",
            "一时多少豪杰",
            "遥想公瑾当年",
            "小乔初嫁了",
            "雄姿英发",
            "羽扇纶巾",
            "谈笑间",
            "樯橹灰飞烟灭",
            "故国神游",
            "多情应笑我",
            "早生华发",
            "人生如梦",
            "一尊还酹江月"
          ],
          "pinyin": {
            "卷起": "juǎn qǐ"
          }
        },
        "bpm": 92,
        "sequence": [
          "大江东去",
          "浪淘尽",
          "千古风流人物",
          "故垒西边"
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
    "id": "poem_h1_250",
    "chapterId": "open",
    "title": "永遇乐·京口北固亭怀古",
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
    "summary": "读懂南宋代辛弃疾的《永遇乐·京口北固亭怀古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_250",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《永遇乐·京口北固亭怀古》开头的四句接出来。",
      "hints": [
        "第一句是「千古江山」。",
        "按顺序接住前四句，到「舞榭歌台」。"
      ],
      "data": {
        "poem": {
          "title": "永遇乐·京口北固亭怀古",
          "author": "辛弃疾",
          "lines": [
            "千古江山",
            "英雄无觅",
            "孙仲谋处",
            "舞榭歌台",
            "风流总被",
            "雨打风吹去",
            "斜阳草树",
            "寻常巷陌",
            "人道寄奴曾住",
            "想当年",
            "金戈铁马",
            "气吞万里如虎",
            "元嘉草草",
            "封狼居胥",
            "赢得仓皇北顾",
            "四十三年",
            "望中犹记",
            "烽火扬州路",
            "可堪回首",
            "佛狸祠下",
            "一片神鸦社鼓",
            "凭谁问",
            "廉颇老矣",
            "尚能饭否"
          ]
        },
        "bpm": 92,
        "sequence": [
          "千古江山",
          "英雄无觅",
          "孙仲谋处",
          "舞榭歌台"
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
    "id": "poem_h1_251",
    "chapterId": "open",
    "title": "声声慢·寻寻觅觅",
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
    "summary": "读懂南宋代李清照的《声声慢·寻寻觅觅》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_251",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《声声慢·寻寻觅觅》开头的四句接出来。",
      "hints": [
        "第一句是「寻寻觅觅」。",
        "按顺序接住前四句，到「乍暖还寒时候」。"
      ],
      "data": {
        "poem": {
          "title": "声声慢·寻寻觅觅",
          "author": "李清照",
          "lines": [
            "寻寻觅觅",
            "冷冷清清",
            "凄凄惨惨戚戚",
            "乍暖还寒时候",
            "最难将息",
            "三杯两盏淡酒",
            "怎敌他晚来风急",
            "雁过也",
            "正伤心",
            "却是旧时相识",
            "满地黄花堆积",
            "憔悴损",
            "如今有谁堪摘",
            "守着窗儿",
            "独自怎生得黑",
            "梧桐更兼细雨",
            "到黄昏点点滴滴",
            "这次第",
            "怎一个愁字了得"
          ]
        },
        "bpm": 92,
        "sequence": [
          "寻寻觅觅",
          "冷冷清清",
          "凄凄惨惨戚戚",
          "乍暖还寒时候"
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
    "id": "poem_h1_205",
    "chapterId": "open",
    "title": "静女",
    "emoji": "🏯",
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
    "summary": "读懂先秦代诗经·国风·邶风的《静女》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_205",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《静女》开头的四句接出来。",
      "hints": [
        "第一句是「静女其姝」。",
        "按顺序接住前四句，到「搔首踟蹰」。"
      ],
      "data": {
        "poem": {
          "title": "静女",
          "author": "诗经·国风·邶风",
          "lines": [
            "静女其姝",
            "俟我于城隅",
            "爱而不见",
            "搔首踟蹰",
            "静女其娈",
            "贻我彤管",
            "彤管有炜",
            "说怿女美",
            "自牧归荑",
            "洵美且异",
            "匪女之为美",
            "美人之贻"
          ]
        },
        "bpm": 92,
        "sequence": [
          "静女其姝",
          "俟我于城隅",
          "爱而不见",
          "搔首踟蹰"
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
    "id": "poem_h1_200",
    "chapterId": "open",
    "title": "涉江采芙蓉",
    "emoji": "🌊",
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
    "summary": "读懂两汉代佚名的《涉江采芙蓉》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_200",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《涉江采芙蓉》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「涉江采芙蓉」。",
        "最后一句是「忧伤以终老」。"
      ],
      "data": {
        "poem": {
          "title": "涉江采芙蓉",
          "author": "佚名",
          "lines": [
            "涉江采芙蓉",
            "兰泽多芳草",
            "采之欲遗谁",
            "所思在远道",
            "还顾望旧乡",
            "长路漫浩浩",
            "同心而离居",
            "忧伤以终老"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "涉江采芙蓉",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "兰泽多芳草",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "采之欲遗谁",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "所思在远道",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "还顾望旧乡",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "长路漫浩浩",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "同心而离居",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "忧伤以终老",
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
    "id": "poem_h1_221",
    "chapterId": "open",
    "title": "虞美人·春花秋月何时了",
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
    "summary": "读懂五代李煜的《虞美人·春花秋月何时了》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_221",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《虞美人·春花秋月何时了》的前四句。",
      "hints": [
        "第一句是「春花秋月何时了」。",
        "第四句是「故国不堪回首月明中」。"
      ],
      "data": {
        "poem": {
          "title": "虞美人·春花秋月何时了",
          "author": "李煜",
          "lines": [
            "春花秋月何时了",
            "往事知多少",
            "小楼昨夜又东风",
            "故国不堪回首月明中",
            "雕栏玉砌应犹在",
            "只是朱颜改",
            "问君能有几多愁",
            "恰似一江春水向东流"
          ]
        },
        "bpm": 94,
        "sequence": [
          "春花秋月何时了",
          "往事知多少",
          "小楼昨夜又东风",
          "故国不堪回首月明中"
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
    "id": "poem_h1_216",
    "chapterId": "open",
    "title": "鹊桥仙·纤云弄巧",
    "emoji": "🌊",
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
    "summary": "读懂宋代秦观的《鹊桥仙·纤云弄巧》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_216",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《鹊桥仙·纤云弄巧》开头的四句接出来。",
      "hints": [
        "第一句是「纤云弄巧」。",
        "按顺序接住前四句，到「金风玉露一相逢」。"
      ],
      "data": {
        "poem": {
          "title": "鹊桥仙·纤云弄巧",
          "author": "秦观",
          "lines": [
            "纤云弄巧",
            "飞星传恨",
            "银汉迢迢暗度",
            "金风玉露一相逢",
            "便胜却人间无数",
            "柔情似水",
            "佳期如梦",
            "忍顾鹊桥归路",
            "两情若是久长时",
            "又岂在朝朝暮暮"
          ]
        },
        "bpm": 92,
        "sequence": [
          "纤云弄巧",
          "飞星传恨",
          "银汉迢迢暗度",
          "金风玉露一相逢"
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
    "id": "poem_h1_197",
    "chapterId": "open",
    "title": "登岳阳楼",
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
    "summary": "读懂唐代杜甫的《登岳阳楼》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_197",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《登岳阳楼》的前四句。",
      "hints": [
        "第一句是「昔闻洞庭水」。",
        "第四句是「乾坤日夜浮」。"
      ],
      "data": {
        "poem": {
          "title": "登岳阳楼",
          "author": "杜甫",
          "lines": [
            "昔闻洞庭水",
            "今上岳阳楼",
            "吴楚东南坼",
            "乾坤日夜浮",
            "亲朋无一字",
            "老病有孤舟",
            "戎马关山北",
            "凭轩涕泗流"
          ]
        },
        "bpm": 94,
        "sequence": [
          "昔闻洞庭水",
          "今上岳阳楼",
          "吴楚东南坼",
          "乾坤日夜浮"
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
    "id": "poem_h1_252",
    "chapterId": "open",
    "title": "桂枝香·金陵怀古",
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
    "summary": "读懂北宋代王安石的《桂枝香·金陵怀古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_252",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《桂枝香·金陵怀古》开头的四句接出来。",
      "hints": [
        "第一句是「登临送目」。",
        "按顺序接住前四句，到「千里澄江似练」。"
      ],
      "data": {
        "poem": {
          "title": "桂枝香·金陵怀古",
          "author": "王安石",
          "lines": [
            "登临送目",
            "正故国晚秋",
            "天气初肃",
            "千里澄江似练",
            "翠峰如簇",
            "归帆去棹残阳里",
            "背西风",
            "酒旗斜矗",
            "彩舟云淡",
            "星河鹭起",
            "画图难足",
            "念往昔",
            "繁华竞逐",
            "叹门外楼头",
            "悲恨相续",
            "千古凭高对此",
            "谩嗟荣辱",
            "六朝旧事随流水",
            "但寒烟衰草凝绿",
            "至今商女",
            "时时犹唱",
            "后庭遗曲"
          ]
        },
        "bpm": 92,
        "sequence": [
          "登临送目",
          "正故国晚秋",
          "天气初肃",
          "千里澄江似练"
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
    "id": "poem_h1_253",
    "chapterId": "open",
    "title": "念奴娇·过洞庭",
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
    "summary": "读懂南宋代张孝祥的《念奴娇·过洞庭》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_253",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《念奴娇·过洞庭》开头的四句接出来。",
      "hints": [
        "第一句是「洞庭青草」。",
        "按顺序接住前四句，到「玉鉴琼田三万顷」。"
      ],
      "data": {
        "poem": {
          "title": "念奴娇·过洞庭",
          "author": "张孝祥",
          "lines": [
            "洞庭青草",
            "近中秋",
            "更无一点风色",
            "玉鉴琼田三万顷",
            "着我扁舟一叶",
            "素月分辉",
            "明河共影",
            "表里俱澄澈",
            "悠然心会",
            "妙处难与君说",
            "应念岭海经年",
            "孤光自照",
            "肝肺皆冰雪",
            "短发萧骚襟袖冷",
            "稳泛沧浪空阔",
            "尽挹西江",
            "细斟北斗",
            "万象为宾客",
            "扣舷独啸",
            "不知今夕何夕"
          ]
        },
        "bpm": 92,
        "sequence": [
          "洞庭青草",
          "近中秋",
          "更无一点风色",
          "玉鉴琼田三万顷"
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
    "id": "poem_h1_222",
    "chapterId": "open",
    "title": "皂罗袍·原来姹紫嫣红开遍",
    "emoji": "🌊",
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
    "summary": "读懂明代汤显祖的《皂罗袍·原来姹紫嫣红开遍》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_222",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《皂罗袍·原来姹紫嫣红开遍》开头的四句接出来。",
      "hints": [
        "第一句是「原来姹紫嫣红开遍」。",
        "按顺序接住前四句，到「赏心乐事谁家院」。"
      ],
      "data": {
        "poem": {
          "title": "皂罗袍·原来姹紫嫣红开遍",
          "author": "汤显祖",
          "lines": [
            "原来姹紫嫣红开遍",
            "似这般都付与断井颓垣",
            "良辰美景奈何天",
            "赏心乐事谁家院",
            "朝飞暮卷",
            "云霞翠轩",
            "雨丝风片",
            "烟波画船",
            "锦屏人忒看的这韶光贱"
          ]
        },
        "bpm": 92,
        "sequence": [
          "原来姹紫嫣红开遍",
          "似这般都付与断井颓垣",
          "良辰美景奈何天",
          "赏心乐事谁家院"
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
    "id": "poem_h1_196",
    "chapterId": "open",
    "title": "越中览古",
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
    "summary": "读懂唐代李白的《越中览古》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_196",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着节奏鼓点，把《越中览古》一句句点亮。",
      "hints": [
        "第一句是「越王勾践破吴归」。",
        "最后一句是「只今惟有鹧鸪飞」。"
      ],
      "data": {
        "poem": {
          "title": "越中览古",
          "author": "李白",
          "lines": [
            "越王勾践破吴归",
            "义士还家尽锦衣",
            "宫女如花满春殿",
            "只今惟有鹧鸪飞"
          ]
        },
        "bpm": 94,
        "sequence": [
          "越王勾践破吴归",
          "义士还家尽锦衣",
          "宫女如花满春殿",
          "只今惟有鹧鸪飞"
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
    "id": "poem_h1_199",
    "chapterId": "open",
    "title": "旅夜书怀",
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
    "summary": "读懂唐代杜甫的《旅夜书怀》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_199",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《旅夜书怀》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「细草微风岸」。",
        "最后一句是「天地一沙鸥」。"
      ],
      "data": {
        "poem": {
          "title": "旅夜书怀",
          "author": "杜甫",
          "lines": [
            "细草微风岸",
            "危樯独夜舟",
            "星垂平野阔",
            "月涌大江流",
            "名岂文章著",
            "官应老病休",
            "飘飘何所似",
            "天地一沙鸥"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "细草微风岸",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "危樯独夜舟",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "星垂平野阔",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "月涌大江流",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "名岂文章著",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "官应老病休",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "飘飘何所似",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "天地一沙鸥",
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
    "id": "poem_h2_223",
    "chapterId": "open",
    "title": "无衣",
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
    "summary": "读懂先秦代诗经·国风·秦风的《无衣》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_223",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《无衣》开头的四句接出来。",
      "hints": [
        "第一句是「岂曰无衣」。",
        "按顺序接住前四句，到「修我戈矛」。"
      ],
      "data": {
        "poem": {
          "title": "无衣",
          "author": "诗经·国风·秦风",
          "lines": [
            "岂曰无衣",
            "与子同袍",
            "王于兴师",
            "修我戈矛",
            "与子同仇",
            "岂曰无衣",
            "与子同泽",
            "王于兴师",
            "修我矛戟",
            "与子偕作",
            "岂曰无衣",
            "与子同裳",
            "王于兴师",
            "修我甲兵",
            "与子偕行"
          ]
        },
        "bpm": 92,
        "sequence": [
          "岂曰无衣",
          "与子同袍",
          "王于兴师",
          "修我戈矛"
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
    "id": "poem_h2_254",
    "chapterId": "open",
    "title": "春江花月夜",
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
    "summary": "读懂唐代张若虚的《春江花月夜》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_254",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《春江花月夜》开头的四句接出来。",
      "hints": [
        "第一句是「春江潮水连海平」。",
        "按顺序接住前四句，到「何处春江无月明」。"
      ],
      "data": {
        "poem": {
          "title": "春江花月夜",
          "author": "张若虚",
          "lines": [
            "春江潮水连海平",
            "海上明月共潮生",
            "滟滟随波千万里",
            "何处春江无月明",
            "江流宛转绕芳甸",
            "月照花林皆似霰",
            "空里流霜不觉飞",
            "汀上白沙看不见",
            "江天一色无纤尘",
            "皎皎空中孤月轮",
            "江畔何人初见月",
            "江月何年初照人",
            "人生代代无穷已",
            "江月年年望相似",
            "不知江月待何人",
            "但见长江送流水",
            "白云一片去悠悠",
            "青枫浦上不胜愁",
            "谁家今夜扁舟子",
            "何处相思明月楼",
            "可怜楼上月裴回",
            "应照离人妆镜台",
            "玉户帘中卷不去",
            "捣衣砧上拂还来",
            "此时相望不相闻",
            "愿逐月华流照君",
            "鸿雁长飞光不度",
            "鱼龙潜跃水成文",
            "昨夜闲潭梦落花",
            "可怜春半不还家",
            "江水流春去欲尽",
            "江潭落月复西斜",
            "斜月沉沉藏海雾",
            "碣石潇湘无限路",
            "不知乘月几人归",
            "落月摇情满江树"
          ]
        },
        "bpm": 92,
        "sequence": [
          "春江潮水连海平",
          "海上明月共潮生",
          "滟滟随波千万里",
          "何处春江无月明"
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
    "id": "poem_h2_255",
    "chapterId": "open",
    "title": "将进酒",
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
    "summary": "读懂唐代李白的《将进酒》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_255",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《将进酒》开头的四句接出来。",
      "hints": [
        "第一句是「君不见黄河之水天上来」。",
        "按顺序接住前四句，到「朝如青丝暮成雪」。"
      ],
      "data": {
        "poem": {
          "title": "将进酒",
          "author": "李白",
          "lines": [
            "君不见黄河之水天上来",
            "奔流到海不复回",
            "君不见高堂明镜悲白发",
            "朝如青丝暮成雪",
            "人生得意须尽欢",
            "莫使金樽空对月",
            "天生我材必有用",
            "千金散尽还复来",
            "烹羊宰牛且为乐",
            "会须一饮三百杯",
            "岑夫子",
            "丹丘生",
            "将进酒",
            "杯莫停",
            "与君歌一曲",
            "请君为我倾耳听",
            "钟鼓馔玉不足贵",
            "但愿长醉不复醒",
            "古来圣贤皆寂寞",
            "惟有饮者留其名",
            "陈王昔时宴平乐",
            "斗酒十千恣欢谑",
            "主人何为言少钱",
            "径须沽取对君酌",
            "五花马千金裘",
            "呼儿将出换美酒",
            "与尔同销万古愁"
          ],
          "pinyin": {
            "白发": "bái fà"
          }
        },
        "bpm": 92,
        "sequence": [
          "君不见黄河之水天上来",
          "奔流到海不复回",
          "君不见高堂明镜悲白发",
          "朝如青丝暮成雪"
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
    "id": "poem_h2_226",
    "chapterId": "open",
    "title": "江城子·乙卯正月二十日夜记梦",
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
    "summary": "读懂宋代苏轼的《江城子·乙卯正月二十日夜记梦》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_226",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《江城子·乙卯正月二十日夜记梦》开头的四句接出来。",
      "hints": [
        "第一句是「十年生死两茫茫」。",
        "按顺序接住前四句，到「千里孤坟」。"
      ],
      "data": {
        "poem": {
          "title": "江城子·乙卯正月二十日夜记梦",
          "author": "苏轼",
          "lines": [
            "十年生死两茫茫",
            "不思量",
            "自难忘",
            "千里孤坟",
            "无处话凄凉",
            "纵使相逢应不识",
            "尘满面",
            "鬓如霜",
            "夜来幽梦忽还乡",
            "小轩窗",
            "正梳妆",
            "相顾无言",
            "惟有泪千行",
            "料得年年肠断处",
            "明月夜",
            "短松冈"
          ]
        },
        "bpm": 92,
        "sequence": [
          "十年生死两茫茫",
          "不思量",
          "自难忘",
          "千里孤坟"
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
    "id": "poem_h2_256",
    "chapterId": "open",
    "title": "燕歌行并序",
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
    "summary": "读懂唐代高适的《燕歌行并序》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_256",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《燕歌行并序》开头的四句接出来。",
      "hints": [
        "第一句是「开元二十六年」。",
        "按顺序接住前四句，到「感征戍之事」。"
      ],
      "data": {
        "poem": {
          "title": "燕歌行并序",
          "author": "高适",
          "lines": [
            "开元二十六年",
            "客有从御史大夫张公出塞而还者",
            "作《燕歌行》以示适",
            "感征戍之事",
            "因而和焉",
            "汉家烟尘在东北",
            "汉将辞家破残贼",
            "男儿本自重横行",
            "天子非常赐颜色",
            "摐金伐鼓下榆关",
            "旌旆逶迤碣石间",
            "校尉羽书飞瀚海",
            "单于猎火照狼山",
            "山川萧条极边土",
            "胡骑凭陵杂风雨",
            "战士军前半死生",
            "美人帐下犹歌舞",
            "大漠穷秋塞草腓",
            "孤城落日斗兵稀",
            "身当恩遇常轻敌",
            "力尽关山未解围",
            "铁衣远戍辛勤久",
            "玉箸应啼别离后",
            "少妇城南欲断肠",
            "征人蓟北空回首",
            "边庭飘飖那可度",
            "绝域苍茫无所有",
            "杀气三时作阵云",
            "寒声一夜传刁斗",
            "相看白刃血纷纷",
            "死节从来岂顾勋",
            "君不见沙场征战苦",
            "至今犹忆李将军"
          ],
          "pinyin": {
            "单于": "chán yú",
            "逶迤": "wēi yí"
          }
        },
        "bpm": 92,
        "sequence": [
          "开元二十六年",
          "客有从御史大夫张公出塞而还者",
          "作《燕歌行》以示适",
          "感征戍之事"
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
    "id": "poem_h2_257",
    "chapterId": "open",
    "title": "李凭箜篌引",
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
    "summary": "读懂唐代李贺的《李凭箜篌引》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_257",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《李凭箜篌引》开头的四句接出来。",
      "hints": [
        "第一句是「吴丝蜀桐张高秋」。",
        "按顺序接住前四句，到「李凭中国弹箜篌」。"
      ],
      "data": {
        "poem": {
          "title": "李凭箜篌引",
          "author": "李贺",
          "lines": [
            "吴丝蜀桐张高秋",
            "空山凝云颓不流",
            "江娥啼竹素女愁",
            "李凭中国弹箜篌",
            "昆山玉碎凤凰叫",
            "芙蓉泣露香兰笑",
            "十二门前融冷光",
            "二十三丝动紫皇",
            "女娲炼石补天处",
            "石破天惊逗秋雨",
            "梦入神山教神妪",
            "老鱼跳波瘦蛟舞",
            "吴质不眠倚桂树",
            "露脚斜飞湿寒兔"
          ]
        },
        "bpm": 92,
        "sequence": [
          "吴丝蜀桐张高秋",
          "空山凝云颓不流",
          "江娥啼竹素女愁",
          "李凭中国弹箜篌"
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
    "id": "poem_h2_213",
    "chapterId": "open",
    "title": "锦瑟",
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
    "summary": "读懂唐代李商隐的《锦瑟》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_213",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《锦瑟》的前四句。",
      "hints": [
        "第一句是「锦瑟无端五十弦」。",
        "第四句是「望帝春心托杜鹃」。"
      ],
      "data": {
        "poem": {
          "title": "锦瑟",
          "author": "李商隐",
          "lines": [
            "锦瑟无端五十弦",
            "一弦一柱思华年",
            "庄生晓梦迷蝴蝶",
            "望帝春心托杜鹃",
            "沧海月明珠有泪",
            "蓝田日暖玉生烟",
            "此情可待成追忆",
            "只是当时已惘然"
          ]
        },
        "bpm": 94,
        "sequence": [
          "锦瑟无端五十弦",
          "一弦一柱思华年",
          "庄生晓梦迷蝴蝶",
          "望帝春心托杜鹃"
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
    "id": "poem_h2_217",
    "chapterId": "open",
    "title": "书愤",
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
    "summary": "读懂宋代陆游的《书愤》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_217",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《书愤》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「早岁那知世事艰」。",
        "最后一句是「千载谁堪伯仲间」。"
      ],
      "data": {
        "poem": {
          "title": "书愤",
          "author": "陆游",
          "lines": [
            "早岁那知世事艰",
            "中原北望气如山",
            "楼船夜雪瓜洲渡",
            "铁马秋风大散关",
            "塞上长城空自许",
            "镜中衰鬓已先斑",
            "出师一表真名世",
            "千载谁堪伯仲间"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "早岁那知世事艰",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "中原北望气如山",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "楼船夜雪瓜洲渡",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "铁马秋风大散关",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "塞上长城空自许",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "镜中衰鬓已先斑",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "出师一表真名世",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "千载谁堪伯仲间",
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
    "id": "poem_h2_202",
    "chapterId": "open",
    "title": "菩萨蛮·人人尽说江南好",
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
    "summary": "读懂唐代韦庄的《菩萨蛮·人人尽说江南好》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_202",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《菩萨蛮·人人尽说江南好》的前四句。",
      "hints": [
        "第一句是「人人尽说江南好」。",
        "第四句是「画船听雨眠」。"
      ],
      "data": {
        "poem": {
          "title": "菩萨蛮·人人尽说江南好",
          "author": "韦庄",
          "lines": [
            "人人尽说江南好",
            "游人只合江南老",
            "春水碧于天",
            "画船听雨眠",
            "垆边人似月",
            "皓腕凝霜雪",
            "未老莫还乡",
            "还乡须断肠"
          ]
        },
        "bpm": 94,
        "sequence": [
          "人人尽说江南好",
          "游人只合江南老",
          "春水碧于天",
          "画船听雨眠"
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
    "id": "poem_h2_203",
    "chapterId": "open",
    "title": "菩萨蛮·小山重叠金明灭",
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
    "summary": "读懂唐代温庭筠的《菩萨蛮·小山重叠金明灭》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_203",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《菩萨蛮·小山重叠金明灭》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「小山重叠金明灭」。",
        "最后一句是「双双金鹧鸪」。"
      ],
      "data": {
        "poem": {
          "title": "菩萨蛮·小山重叠金明灭",
          "author": "温庭筠",
          "lines": [
            "小山重叠金明灭",
            "鬓云欲度香腮雪",
            "懒起画蛾眉",
            "弄妆梳洗迟",
            "照花前后镜",
            "花面交相映",
            "新帖绣罗襦",
            "双双金鹧鸪"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "小山重叠金明灭",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "鬓云欲度香腮雪",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "懒起画蛾眉",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "弄妆梳洗迟",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "照花前后镜",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "花面交相映",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "新帖绣罗襦",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "双双金鹧鸪",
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
    "id": "poem_h2_224",
    "chapterId": "open",
    "title": "一剪梅·红藕香残玉簟秋",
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
    "summary": "读懂宋代李清照的《一剪梅·红藕香残玉簟秋》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_224",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《一剪梅·红藕香残玉簟秋》开头的四句接出来。",
      "hints": [
        "第一句是「红藕香残玉簟秋」。",
        "按顺序接住前四句，到「云中谁寄锦书来」。"
      ],
      "data": {
        "poem": {
          "title": "一剪梅·红藕香残玉簟秋",
          "author": "李清照",
          "lines": [
            "红藕香残玉簟秋",
            "轻解罗裳",
            "独上兰舟",
            "云中谁寄锦书来",
            "雁字回时",
            "月满西楼",
            "花自飘零水自流",
            "一种相思",
            "两处闲愁",
            "此情无计可消除",
            "才下眉头",
            "却上心头"
          ]
        },
        "bpm": 92,
        "sequence": [
          "红藕香残玉簟秋",
          "轻解罗裳",
          "独上兰舟",
          "云中谁寄锦书来"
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
    "id": "poem_h2_225",
    "chapterId": "open",
    "title": "苏幕遮·燎沉香",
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
    "summary": "读懂宋代周邦彦的《苏幕遮·燎沉香》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_225",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《苏幕遮·燎沉香》开头的四句接出来。",
      "hints": [
        "第一句是「燎沉香」。",
        "按顺序接住前四句，到「侵晓窥檐语」。"
      ],
      "data": {
        "poem": {
          "title": "苏幕遮·燎沉香",
          "author": "周邦彦",
          "lines": [
            "燎沉香",
            "消溽暑",
            "鸟雀呼晴",
            "侵晓窥檐语",
            "叶上初阳干宿雨",
            "水面清圆",
            "一一风荷举",
            "故乡遥",
            "何日去",
            "家住吴门",
            "久作长安旅",
            "五月渔郎相忆否",
            "小楫轻舟",
            "梦入芙蓉浦"
          ]
        },
        "bpm": 92,
        "sequence": [
          "燎沉香",
          "消溽暑",
          "鸟雀呼晴",
          "侵晓窥檐语"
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
    "id": "poem_h2_210",
    "chapterId": "open",
    "title": "登柳州城楼寄漳汀封连四州",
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
    "summary": "读懂唐代柳宗元的《登柳州城楼寄漳汀封连四州》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_210",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《登柳州城楼寄漳汀封连四州》的前四句。",
      "hints": [
        "第一句是「城上高楼接大荒」。",
        "第四句是「密雨斜侵薜荔墙」。"
      ],
      "data": {
        "poem": {
          "title": "登柳州城楼寄漳汀封连四州",
          "author": "柳宗元",
          "lines": [
            "城上高楼接大荒",
            "海天愁思正茫茫",
            "惊风乱飐芙蓉水",
            "密雨斜侵薜荔墙",
            "岭树重遮千里目",
            "江流曲似九回肠",
            "共来百越文身地",
            "犹自音书滞一乡"
          ]
        },
        "bpm": 94,
        "sequence": [
          "城上高楼接大荒",
          "海天愁思正茫茫",
          "惊风乱飐芙蓉水",
          "密雨斜侵薜荔墙"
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
    "id": "poem_h2_201",
    "chapterId": "open",
    "title": "咏怀八十二首·其一",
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
    "summary": "读懂魏晋代阮籍的《咏怀八十二首·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_201",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《咏怀八十二首·其一》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「夜中不能寐」。",
        "最后一句是「忧思独伤心」。"
      ],
      "data": {
        "poem": {
          "title": "咏怀八十二首·其一",
          "author": "阮籍",
          "lines": [
            "夜中不能寐",
            "起坐弹鸣琴",
            "薄帷鉴明月",
            "清风吹我襟",
            "孤鸿号外野",
            "翔鸟鸣北林",
            "徘徊将何见",
            "忧思独伤心"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "夜中不能寐",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "起坐弹鸣琴",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "薄帷鉴明月",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "清风吹我襟",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "孤鸿号外野",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "翔鸟鸣北林",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "徘徊将何见",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "忧思独伤心",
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
    "id": "poem_h3_258",
    "chapterId": "open",
    "title": "氓",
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
    "summary": "读懂先秦代佚名的《氓》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_258",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《氓》开头的四句接出来。",
      "hints": [
        "第一句是「氓之蚩蚩」。",
        "按顺序接住前四句，到「来即我谋」。"
      ],
      "data": {
        "poem": {
          "title": "氓",
          "author": "佚名",
          "lines": [
            "氓之蚩蚩",
            "抱布贸丝",
            "匪来贸丝",
            "来即我谋",
            "送子涉淇",
            "至于顿丘",
            "匪我愆期",
            "子无良媒",
            "将子无怒",
            "秋以为期",
            "乘彼垝垣",
            "以望复关",
            "不见复关",
            "泣涕涟涟",
            "既见复关",
            "载笑载言",
            "尔卜尔筮",
            "体无咎言",
            "以尔车来",
            "以我贿迁",
            "桑之未落",
            "其叶沃若",
            "于嗟鸠兮",
            "无食桑葚",
            "于嗟女兮",
            "无与士耽",
            "士之耽兮",
            "犹可说也",
            "女之耽兮",
            "不可说也",
            "桑之落矣",
            "其黄而陨",
            "自我徂尔",
            "三岁食贫",
            "淇水汤汤",
            "渐车帷裳",
            "女也不爽",
            "士贰其行",
            "士也罔极",
            "二三其德",
            "三岁为妇",
            "靡室劳矣",
            "夙兴夜寐",
            "靡有朝矣",
            "言既遂矣",
            "至于暴矣",
            "兄弟不知",
            "咥其笑矣",
            "静言思之",
            "躬自悼矣",
            "及尔偕老",
            "老使我怨",
            "淇则有岸",
            "隰则有泮",
            "总角之宴",
            "言笑晏晏",
            "信誓旦旦",
            "不思其反",
            "反是不思",
            "亦已焉哉"
          ]
        },
        "bpm": 92,
        "sequence": [
          "氓之蚩蚩",
          "抱布贸丝",
          "匪来贸丝",
          "来即我谋"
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
    "id": "poem_h3_259",
    "chapterId": "open",
    "title": "离骚（节选）",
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
    "summary": "读懂战国代屈原的《离骚（节选）》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_259",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《离骚（节选）》开头的四句接出来。",
      "hints": [
        "第一句是「帝高阳之苗裔兮」。",
        "按顺序接住前四句，到「惟庚寅吾以降」。"
      ],
      "data": {
        "poem": {
          "title": "离骚（节选）",
          "author": "屈原",
          "lines": [
            "帝高阳之苗裔兮",
            "朕皇考曰伯庸",
            "摄提贞于孟陬兮",
            "惟庚寅吾以降",
            "皇览揆余初度兮",
            "肇锡余以嘉名",
            "名余曰正则兮",
            "字余曰灵均",
            "纷吾既有此内美兮",
            "又重之以修能",
            "扈江离与辟芷兮",
            "纫秋兰以为佩",
            "汩余若将不及兮",
            "恐年岁之不吾与",
            "朝搴阰之木兰兮",
            "夕揽洲之宿莽",
            "日月忽其不淹兮",
            "春与秋其代序",
            "惟草木之零落兮",
            "恐美人之迟暮",
            "不抚壮而弃秽兮",
            "何不改此度",
            "乘骐骥以驰骋兮",
            "来吾道夫先路",
            "长太息以掩涕兮",
            "哀民生之多艰",
            "余虽好修姱以鞿羁兮",
            "謇朝谇而夕替",
            "既替余以蕙纕兮",
            "又申之以揽茝",
            "亦余心之所善兮",
            "虽九死其犹未悔",
            "怨灵修之浩荡兮",
            "终不察夫民心",
            "众女嫉余之蛾眉兮",
            "谣诼谓余以善淫",
            "固时俗之工巧兮",
            "偭规矩而改错",
            "背绳墨以追曲兮",
            "竞周容以为度",
            "忳郁邑余侘傺兮",
            "吾独穷困乎此时也",
            "宁溘死以流亡兮",
            "余不忍为此态也",
            "鸷鸟之不群兮",
            "自前世而固然",
            "何方圜之能周兮",
            "夫孰异道而相安",
            "屈心而抑志兮",
            "忍尤而攘诟",
            "伏清白以死直兮",
            "固前圣之所厚",
            "悔相道之不察兮",
            "延伫乎吾将反",
            "回朕车以复路兮",
            "及行迷之未远",
            "步余马于兰皋兮",
            "驰椒丘且焉止息",
            "进不入以离尤兮",
            "退将复修吾初服",
            "制芰荷以为衣兮",
            "集芙蓉以为裳",
            "不吾知其亦已兮",
            "苟余情其信芳",
            "高余冠之岌岌兮",
            "长余佩之陆离",
            "芳与泽其杂糅兮",
            "唯昭质其犹未亏",
            "忽反顾以游目兮",
            "将往观乎四荒",
            "佩缤纷其繁饰兮",
            "芳菲菲其弥章",
            "民生各有所乐兮",
            "余独好修以为常",
            "虽体解吾犹未变兮",
            "岂余心之可惩"
          ]
        },
        "bpm": 92,
        "sequence": [
          "帝高阳之苗裔兮",
          "朕皇考曰伯庸",
          "摄提贞于孟陬兮",
          "惟庚寅吾以降"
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
    "id": "poem_h3_260",
    "chapterId": "open",
    "title": "孔雀东南飞并序",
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
    "summary": "读懂汉代佚名的《孔雀东南飞并序》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_260",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《孔雀东南飞并序》开头的四句接出来。",
      "hints": [
        "第一句是「汉末建安中」。",
        "按顺序接住前四句，到「自誓不嫁」。"
      ],
      "data": {
        "poem": {
          "title": "孔雀东南飞并序",
          "author": "佚名",
          "lines": [
            "汉末建安中",
            "庐江府小吏焦仲卿妻刘氏",
            "为仲卿母所遣",
            "自誓不嫁",
            "其家逼之",
            "乃投水而死",
            "仲卿闻之",
            "亦自缢于庭树",
            "时人伤之",
            "为诗云尔",
            "孔雀东南飞",
            "五里一徘徊",
            "十三能织素",
            "十四学裁衣",
            "十五弹箜篌",
            "十六诵诗书",
            "十七为君妇",
            "心中常苦悲",
            "君既为府吏",
            "守节情不移",
            "贱妾留空房",
            "相见常日稀",
            "鸡鸣入机织",
            "夜夜不得息",
            "三日断五匹",
            "大人故嫌迟",
            "非为织作迟",
            "君家妇难为",
            "妾不堪驱使",
            "徒留无所施",
            "便可白公姥",
            "及时相遣归",
            "府吏得闻之",
            "堂上启阿母",
            "儿已薄禄相",
            "幸复得此妇",
            "结发同枕席",
            "黄泉共为友",
            "共事二三年",
            "始尔未为久",
            "女行无偏斜",
            "何意致不厚",
            "阿母谓府吏",
            "何乃太区区",
            "此妇无礼节",
            "举动自专由",
            "吾意久怀忿",
            "汝岂得自由",
            "东家有贤女",
            "自名秦罗敷",
            "可怜体无比",
            "阿母为汝求",
            "便可速遣之",
            "遣去慎莫留",
            "府吏长跪告",
            "伏惟启阿母",
            "今若遣此妇",
            "终老不复取",
            "阿母得闻之",
            "槌床便大怒",
            "小子无所畏",
            "何敢助妇语",
            "吾已失恩义",
            "会不相从许",
            "府吏默无声",
            "再拜还入户",
            "举言谓新妇",
            "哽咽不能语",
            "我自不驱卿",
            "逼迫有阿母",
            "卿但暂还家",
            "吾今且报府",
            "不久当归还",
            "还必相迎取",
            "以此下心意",
            "慎勿违吾语",
            "新妇谓府吏",
            "勿复重纷纭",
            "往昔初阳岁",
            "谢家来贵门",
            "奉事循公姥",
            "进止敢自专",
            "昼夜勤作息",
            "伶俜萦苦辛",
            "谓言无罪过",
            "供养卒大恩",
            "仍更被驱遣",
            "何言复来还",
            "妾有绣腰襦",
            "葳蕤自生光",
            "红罗复斗帐",
            "四角垂香囊",
            "箱帘六七十",
            "绿碧青丝绳",
            "物物各自异",
            "种种在其中",
            "人贱物亦鄙",
            "不足迎后人",
            "留待作遗施",
            "于今无会因",
            "时时为安慰",
            "久久莫相忘",
            "鸡鸣外欲曙",
            "新妇起严妆",
            "著我绣夹裙",
            "事事四五通",
            "足下蹑丝履",
            "头上玳瑁光",
            "腰若流纨素",
            "耳著明月珰",
            "指如削葱根",
            "口如含朱丹",
            "纤纤作细步",
            "精妙世无双",
            "上堂拜阿母",
            "阿母怒不止",
            "昔作女儿时",
            "生小出野里",
            "本自无教训",
            "兼愧贵家子",
            "受母钱帛多",
            "不堪母驱使",
            "今日还家去",
            "念母劳家里",
            "却与小姑别",
            "泪落连珠子",
            "新妇初来时",
            "小姑始扶床",
            "今日被驱遣",
            "小姑如我长",
            "勤心养公姥",
            "好自相扶将",
            "初七及下九",
            "嬉戏莫相忘",
            "出门登车去",
            "涕落百余行",
            "府吏马在前",
            "新妇车在后",
            "隐隐何甸甸",
            "俱会大道口",
            "下马入车中",
            "低头共耳语",
            "誓不相隔卿",
            "且暂还家去",
            "吾今且赴府",
            "不久当还归",
            "誓天不相负",
            "新妇谓府吏",
            "感君区区怀",
            "君既若见录",
            "不久望君来",
            "君当作磐石",
            "妾当作蒲苇",
            "蒲苇纫如丝",
            "磐石无转移",
            "我有亲父兄",
            "性行暴如雷",
            "恐不任我意",
            "逆以煎我怀",
            "举手长劳劳",
            "二情同依依",
            "入门上家堂",
            "进退无颜仪",
            "阿母大拊掌",
            "不图子自归",
            "十三教汝织",
            "十四能裁衣",
            "十五弹箜篌",
            "十六知礼仪",
            "十七遣汝嫁",
            "谓言无誓违",
            "汝今何罪过",
            "不迎而自归",
            "兰芝惭阿母",
            "儿实无罪过",
            "阿母大悲摧",
            "还家十余日",
            "县令遣媒来",
            "云有第三郎",
            "窈窕世无双",
            "年始十八九",
            "便言多令才",
            "阿母谓阿女",
            "汝可去应之",
            "阿女含泪答",
            "兰芝初还时",
            "府吏见丁宁",
            "结誓不别离",
            "今日违情义",
            "恐此事非奇",
            "自可断来信",
            "徐徐更谓之",
            "阿母白媒人",
            "贫贱有此女",
            "始适还家门",
            "不堪吏人妇",
            "岂合令郎君",
            "幸可广问讯",
            "不得便相许",
            "媒人去数日",
            "寻遣丞请还",
            "说有兰家女",
            "承籍有宦官",
            "云有第五郎",
            "娇逸未有婚",
            "遣丞为媒人",
            "主簿通语言",
            "直说太守家",
            "有此令郎君",
            "既欲结大义",
            "故遣来贵门",
            "阿母谢媒人",
            "女子先有誓",
            "老姥岂敢言",
            "阿兄得闻之",
            "怅然心中烦",
            "举言谓阿妹",
            "作计何不量",
            "先嫁得府吏",
            "后嫁得郎君",
            "否泰如天地",
            "足以荣汝身",
            "不嫁义郎体",
            "其往欲何云",
            "兰芝仰头答",
            "理实如兄言",
            "谢家事夫婿",
            "中道还兄门",
            "处分适兄意",
            "那得自任专",
            "虽与府吏要",
            "渠会永无缘",
            "登即相许和",
            "便可作婚姻",
            "媒人下床去",
            "诺诺复尔尔",
            "还部白府君",
            "下官奉使命",
            "言谈大有缘",
            "府君得闻之",
            "心中大欢喜",
            "视历复开书",
            "便利此月内",
            "六合正相应",
            "良吉三十日",
            "今已二十七",
            "卿可去成婚",
            "交语速装束",
            "络绎如浮云",
            "青雀白鹄舫",
            "四角龙子幡",
            "婀娜随风转",
            "金车玉作轮",
            "踯躅青骢马",
            "流苏金镂鞍",
            "赍钱三百万",
            "皆用青丝穿",
            "杂彩三百匹",
            "交广市鲑珍",
            "从人四五百",
            "郁郁登郡门",
            "阿母谓阿女",
            "适得府君书",
            "明日来迎汝",
            "何不作衣裳",
            "莫令事不举",
            "阿女默无声",
            "手巾掩口啼",
            "泪落便如泻",
            "移我琉璃榻",
            "出置前窗下",
            "左手持刀尺",
            "右手执绫罗",
            "朝成绣夹裙",
            "晚成单罗衫",
            "晻晻日欲暝",
            "愁思出门啼",
            "府吏闻此变",
            "因求假暂归",
            "未至二三里",
            "摧藏马悲哀",
            "新妇识马声",
            "蹑履相逢迎",
            "怅然遥相望",
            "知是故人来",
            "举手拍马鞍",
            "嗟叹使心伤",
            "自君别我后",
            "人事不可量",
            "果不如先愿",
            "又非君所详",
            "我有亲父母",
            "逼迫兼弟兄",
            "以我应他人",
            "君还何所望",
            "府吏谓新妇",
            "贺卿得高迁",
            "磐石方且厚",
            "可以卒千年",
            "蒲苇一时纫",
            "便作旦夕间",
            "卿当日胜贵",
            "吾独向黄泉",
            "新妇谓府吏",
            "何意出此言",
            "同是被逼迫",
            "君尔妾亦然",
            "黄泉下相见",
            "勿违今日言",
            "执手分道去",
            "各各还家门",
            "生人作死别",
            "恨恨那可论",
            "念与世间辞",
            "千万不复全",
            "府吏还家去",
            "上堂拜阿母",
            "今日大风寒",
            "寒风摧树木",
            "严霜结庭兰",
            "儿今日冥冥",
            "令母在后单",
            "故作不良计",
            "勿复怨鬼神",
            "命如南山石",
            "四体康且直",
            "阿母得闻之",
            "零泪应声落",
            "汝是大家子",
            "仕宦于台阁",
            "慎勿为妇死",
            "贵贱情何薄",
            "东家有贤女",
            "窈窕艳城郭",
            "阿母为汝求",
            "便复在旦夕",
            "府吏再拜还",
            "长叹空房中",
            "作计乃尔立",
            "转头向户里",
            "渐见愁煎迫",
            "其日牛马嘶",
            "新妇入青庐",
            "奄奄黄昏后",
            "寂寂人定初",
            "我命绝今日",
            "魂去尸长留",
            "揽裙脱丝履",
            "举身赴清池",
            "府吏闻此事",
            "心知长别离",
            "徘徊庭树下",
            "自挂东南枝",
            "两家求合葬",
            "合葬华山傍",
            "东西植松柏",
            "左右种梧桐",
            "枝枝相覆盖",
            "叶叶相交通",
            "中有双飞鸟",
            "自名为鸳鸯",
            "仰头相向鸣",
            "夜夜达五更",
            "行人驻足听",
            "寡妇起彷徨",
            "多谢后世人",
            "戒之慎勿忘"
          ],
          "pinyin": {
            "应声": "yìng shēng"
          }
        },
        "bpm": 92,
        "sequence": [
          "汉末建安中",
          "庐江府小吏焦仲卿妻刘氏",
          "为仲卿母所遣",
          "自誓不嫁"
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
    "id": "poem_h3_261",
    "chapterId": "open",
    "title": "蜀道难",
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
    "summary": "读懂唐代李白的《蜀道难》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_261",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《蜀道难》开头的四句接出来。",
      "hints": [
        "第一句是「噫吁嚱」。",
        "按顺序接住前四句，到「难于上青天」。"
      ],
      "data": {
        "poem": {
          "title": "蜀道难",
          "author": "李白",
          "lines": [
            "噫吁嚱",
            "危乎高哉",
            "蜀道之难",
            "难于上青天",
            "蚕丛及鱼凫",
            "开国何茫然",
            "尔来四万八千岁",
            "不与秦塞通人烟",
            "西当太白有鸟道",
            "可以横绝峨眉巅",
            "地崩山摧壮士死",
            "然后天梯石栈相钩连",
            "上有六龙回日之高标",
            "下有冲波逆折之回川",
            "黄鹤之飞尚不得过",
            "猿猱欲度愁攀援",
            "青泥何盘盘",
            "百步九折萦岩峦",
            "扪参历井仰胁息",
            "以手抚膺坐长叹",
            "问君西游何时还",
            "畏途巉岩不可攀",
            "但见悲鸟号古木",
            "雄飞雌从绕林间",
            "又闻子规啼夜月",
            "愁空山",
            "蜀道之难",
            "难于上青天",
            "使人听此凋朱颜",
            "连峰去天不盈尺",
            "枯松倒挂倚绝壁",
            "飞湍瀑流争喧豗",
            "砯崖转石万壑雷",
            "其险也如此",
            "嗟尔远道之人胡为乎来哉",
            "剑阁峥嵘而崔嵬",
            "一夫当关",
            "万夫莫开",
            "所守或匪亲",
            "化为狼与豺",
            "朝避猛虎",
            "夕避长蛇",
            "磨牙吮血",
            "杀人如麻",
            "锦城虽云乐",
            "不如早还家",
            "蜀道之难",
            "难于上青天",
            "侧身西望长咨嗟"
          ]
        },
        "bpm": 92,
        "sequence": [
          "噫吁嚱",
          "危乎高哉",
          "蜀道之难",
          "难于上青天"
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
    "id": "poem_h3_218",
    "chapterId": "open",
    "title": "蜀相",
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
    "summary": "读懂唐代杜甫的《蜀相》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_218",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《蜀相》的前四句。",
      "hints": [
        "第一句是「丞相祠堂何处寻」。",
        "第四句是「隔叶黄鹂空好音」。"
      ],
      "data": {
        "poem": {
          "title": "蜀相",
          "author": "杜甫",
          "lines": [
            "丞相祠堂何处寻",
            "锦官城外柏森森",
            "映阶碧草自春色",
            "隔叶黄鹂空好音",
            "三顾频烦天下计",
            "两朝开济老臣心",
            "出师未捷身先死",
            "长使英雄泪满襟"
          ]
        },
        "bpm": 94,
        "sequence": [
          "丞相祠堂何处寻",
          "锦官城外柏森森",
          "映阶碧草自春色",
          "隔叶黄鹂空好音"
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
    "id": "poem_h3_262",
    "chapterId": "open",
    "title": "望海潮·东南形胜",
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
    "summary": "读懂北宋代柳永的《望海潮·东南形胜》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_262",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《望海潮·东南形胜》开头的四句接出来。",
      "hints": [
        "第一句是「东南形胜」。",
        "按顺序接住前四句，到「烟柳画桥」。"
      ],
      "data": {
        "poem": {
          "title": "望海潮·东南形胜",
          "author": "柳永",
          "lines": [
            "东南形胜",
            "三吴都会",
            "钱塘自古繁华",
            "烟柳画桥",
            "风帘翠幕",
            "参差十万人家",
            "云树绕堤沙",
            "怒涛卷霜雪",
            "天堑无涯",
            "市列珠玑",
            "户盈罗绮",
            "竞豪奢",
            "重湖叠巘清嘉",
            "有三秋桂子",
            "十里荷花",
            "羌管弄晴",
            "菱歌泛夜",
            "嬉嬉钓叟莲娃",
            "千骑拥高牙",
            "乘醉听箫鼓",
            "吟赏烟霞",
            "异日图将好景",
            "归去凤池夸"
          ]
        },
        "bpm": 92,
        "sequence": [
          "东南形胜",
          "三吴都会",
          "钱塘自古繁华",
          "烟柳画桥"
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
    "id": "poem_h3_263",
    "chapterId": "open",
    "title": "扬州慢·淮左名都",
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
    "summary": "读懂南宋代姜夔的《扬州慢·淮左名都》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_263",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《扬州慢·淮左名都》开头的四句接出来。",
      "hints": [
        "第一句是「淳熙丙申至日」。",
        "按顺序接住前四句，到「荠麦弥望」。"
      ],
      "data": {
        "poem": {
          "title": "扬州慢·淮左名都",
          "author": "姜夔",
          "lines": [
            "淳熙丙申至日",
            "予过维扬",
            "夜雪初霁",
            "荠麦弥望",
            "入其城",
            "则四顾萧条",
            "寒水自碧",
            "暮色渐起",
            "戍角悲吟",
            "予怀怆然",
            "感慨今昔",
            "因自度此曲",
            "千岩老人以为有《黍离》之悲也",
            "淮左名都",
            "竹西佳处",
            "解鞍少驻初程",
            "过春风十里",
            "尽荠麦青青",
            "自胡马窥江去后",
            "废池乔木",
            "犹厌言兵",
            "渐黄昏",
            "清角吹寒",
            "都在空城",
            "杜郎俊赏",
            "算而今",
            "重到须惊",
            "纵豆蔻词工",
            "青楼梦好",
            "难赋深情",
            "二十四桥仍在",
            "波心荡",
            "冷月无声",
            "念桥边红药",
            "年年知为谁生"
          ]
        },
        "bpm": 92,
        "sequence": [
          "淳熙丙申至日",
          "予过维扬",
          "夜雪初霁",
          "荠麦弥望"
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
    "id": "poem_h3_206",
    "chapterId": "open",
    "title": "拟行路难·其四",
    "emoji": "🌊",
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
    "summary": "读懂南北朝代鲍照的《拟行路难·其四》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_206",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《拟行路难·其四》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「泻水置平地」。",
        "最后一句是「吞声踯躅不敢言」。"
      ],
      "data": {
        "poem": {
          "title": "拟行路难·其四",
          "author": "鲍照",
          "lines": [
            "泻水置平地",
            "各自东西南北流",
            "人生亦有命",
            "安能行叹复坐愁",
            "酌酒以自宽",
            "举杯断绝歌路难",
            "心非木石岂无感",
            "吞声踯躅不敢言"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "泻水置平地",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "各自东西南北流",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "人生亦有命",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "安能行叹复坐愁",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "酌酒以自宽",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "举杯断绝歌路难",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "心非木石岂无感",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "吞声踯躅不敢言",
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
    "id": "poem_h3_214",
    "chapterId": "open",
    "title": "客至",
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
    "summary": "读懂唐代杜甫的《客至》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_214",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《客至》的前四句。",
      "hints": [
        "第一句是「舍南舍北皆春水」。",
        "第四句是「蓬门今始为君开」。"
      ],
      "data": {
        "poem": {
          "title": "客至",
          "author": "杜甫",
          "lines": [
            "舍南舍北皆春水",
            "但见群鸥日日来",
            "花径不曾缘客扫",
            "蓬门今始为君开",
            "盘飧市远无兼味",
            "樽酒家贫只旧醅",
            "肯与邻翁相对饮",
            "隔篱呼取尽余杯"
          ]
        },
        "bpm": 94,
        "sequence": [
          "舍南舍北皆春水",
          "但见群鸥日日来",
          "花径不曾缘客扫",
          "蓬门今始为君开"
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
    "id": "poem_h3_209",
    "chapterId": "open",
    "title": "登快阁",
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
    "summary": "读懂宋代黄庭坚的《登快阁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_209",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《登快阁》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「痴儿了却公家事」。",
        "最后一句是「此心吾与白鸥盟」。"
      ],
      "data": {
        "poem": {
          "title": "登快阁",
          "author": "黄庭坚",
          "lines": [
            "痴儿了却公家事",
            "快阁东西倚晚晴",
            "落木千山天远大",
            "澄江一道月分明",
            "朱弦已为佳人绝",
            "青眼聊因美酒横",
            "万里归船弄长笛",
            "此心吾与白鸥盟"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "痴儿了却公家事",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "快阁东西倚晚晴",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "落木千山天远大",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "澄江一道月分明",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "朱弦已为佳人绝",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "青眼聊因美酒横",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "万里归船弄长笛",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "此心吾与白鸥盟",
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
    "id": "poem_h3_215",
    "chapterId": "open",
    "title": "临安春雨初霁",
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
    "summary": "读懂宋代陆游的《临安春雨初霁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_215",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《临安春雨初霁》的前四句。",
      "hints": [
        "第一句是「世味年来薄似纱」。",
        "第四句是「深巷明朝卖杏花」。"
      ],
      "data": {
        "poem": {
          "title": "临安春雨初霁",
          "author": "陆游",
          "lines": [
            "世味年来薄似纱",
            "谁令骑马客京华",
            "小楼一夜听春雨",
            "深巷明朝卖杏花",
            "矮纸斜行闲作草",
            "晴窗细乳戏分茶",
            "素衣莫起风尘叹",
            "犹及清明可到家"
          ]
        },
        "bpm": 94,
        "sequence": [
          "世味年来薄似纱",
          "谁令骑马客京华",
          "小楼一夜听春雨",
          "深巷明朝卖杏花"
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
    "id": "poem_h3_264",
    "chapterId": "open",
    "title": "菩萨蛮·书江西造口壁",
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
    "summary": "读懂南宋代辛弃疾的《菩萨蛮·书江西造口壁》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_264",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《菩萨蛮·书江西造口壁》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「郁孤台下清江水」。",
        "最后一句是「山深闻鹧鸪」。"
      ],
      "data": {
        "poem": {
          "title": "菩萨蛮·书江西造口壁",
          "author": "辛弃疾",
          "lines": [
            "郁孤台下清江水",
            "中间多少行人泪",
            "西北望长安",
            "可怜无数山",
            "青山遮不住",
            "毕竟东流去",
            "江晚正愁余",
            "山深闻鹧鸪"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "郁孤台下清江水",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "中间多少行人泪",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "西北望长安",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "可怜无数山",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "青山遮不住",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "毕竟东流去",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "江晚正愁余",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "山深闻鹧鸪",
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
    "id": "poem_h3_265",
    "chapterId": "open",
    "title": "青玉案·元夕",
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
    "summary": "读懂南宋代辛弃疾的《青玉案·元夕》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_265",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《青玉案·元夕》开头的四句接出来。",
      "hints": [
        "第一句是「东风夜放花千树」。",
        "按顺序接住前四句，到「凤箫声动」。"
      ],
      "data": {
        "poem": {
          "title": "青玉案·元夕",
          "author": "辛弃疾",
          "lines": [
            "东风夜放花千树",
            "更吹落星如雨",
            "宝马雕车香满路",
            "凤箫声动",
            "玉壶光转",
            "一夜鱼龙舞",
            "蛾儿雪柳黄金缕",
            "笑语盈盈暗香去",
            "众里寻他千百度",
            "蓦然回首",
            "那人却在",
            "灯火阑珊处"
          ]
        },
        "bpm": 92,
        "sequence": [
          "东风夜放花千树",
          "更吹落星如雨",
          "宝马雕车香满路",
          "凤箫声动"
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
    "id": "poem_h3_267",
    "chapterId": "open",
    "title": "长亭送别",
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
    "summary": "读懂元代王实甫的《长亭送别》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_267",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《长亭送别》开头的四句接出来。",
      "hints": [
        "第一句是「【端正好】」。",
        "按顺序接住前四句，到「西风紧」。"
      ],
      "data": {
        "poem": {
          "title": "长亭送别",
          "author": "王实甫",
          "lines": [
            "【端正好】",
            "碧云天",
            "黄花地",
            "西风紧",
            "北雁南飞",
            "晓来谁染霜林醉",
            "总是离人泪",
            "【滚绣球】",
            "恨相见得迟",
            "怨归去得疾",
            "柳丝长玉骢难系",
            "恨不倩疏林挂住斜晖",
            "马儿迍迍的行",
            "车儿快快的随",
            "却告了相思回避",
            "破题儿又早别离",
            "听得道一声去也",
            "松了金钏",
            "遥望见十里长亭",
            "减了玉肌",
            "此恨谁知",
            "【叨叨令】",
            "见安排着车儿马儿",
            "不由人熬熬煎煎的气",
            "有甚么心情花儿靥儿",
            "打扮得娇娇滴滴的媚",
            "准备着被儿枕儿",
            "只索昏昏沉沉的睡",
            "从今后衫儿袖儿",
            "都揾做重重叠叠的泪",
            "兀的不闷杀人也么哥",
            "兀的不闷杀人也么哥",
            "久已后书儿信儿",
            "索与我凄凄惶惶的寄",
            "【脱布衫】",
            "下西风黄叶纷飞",
            "染寒烟衰草萋迷",
            "酒席上斜签着坐的",
            "蹙愁眉死临侵地",
            "【小梁州】",
            "我见他阁泪汪汪不敢垂",
            "恐怕人知",
            "猛然见了把头低",
            "长吁气",
            "推整素罗衣",
            "【幺篇】",
            "虽然久后成佳配",
            "奈时间怎不悲啼",
            "意似痴",
            "心如醉",
            "昨宵今日",
            "清减了小腰围",
            "【上小楼】",
            "合欢未已",
            "离愁相继",
            "想着俺前暮私情",
            "昨夜成亲",
            "今日别离",
            "我谂知这几日相思滋味",
            "却原来比别离情更增十倍",
            "【幺篇】",
            "年少呵轻远别",
            "情薄呵易弃掷",
            "全不想腿儿相挨",
            "脸儿相偎",
            "手儿相携",
            "你与俺崔相国做女婿",
            "妻荣夫贵",
            "但得一个并头莲",
            "煞强如状元及第",
            "【满庭芳】",
            "供食太急",
            "须臾对面",
            "顷刻别离",
            "若不是酒席间子母们当回避",
            "有心待与他举案齐眉",
            "虽然是厮守得一时半刻",
            "也合着俺夫妻每共桌而食",
            "眼底空留意",
            "寻思起就里",
            "险化做望夫石",
            "【快活三】",
            "将来的酒共食",
            "尝着似土和泥",
            "假若便是土和泥",
            "也有些土气息",
            "泥滋味",
            "【朝天子】",
            "暖溶溶玉醅",
            "白泠泠似水",
            "多半是相思泪",
            "眼面前茶饭怕不待要吃",
            "恨塞满愁肠胃",
            "蜗角虚名",
            "蝇头微利",
            "拆鸳鸯在两下里",
            "一个这壁",
            "一个那壁",
            "一递一声长吁气",
            "【四边静】",
            "霎时间杯盘狼藉",
            "车儿投东",
            "马儿向西",
            "两意徘徊",
            "落日山横翠",
            "知他今宵宿在那里",
            "有梦也难寻觅",
            "【耍孩儿】",
            "淋漓襟袖啼红泪",
            "比司马青衫更湿",
            "伯劳东去燕西飞",
            "未登程先问归期",
            "虽然眼底人千里",
            "且尽生前酒一杯",
            "未饮心先醉",
            "眼中流血",
            "心内成灰",
            "【五煞】",
            "到京师服水土",
            "趁程途节饮食",
            "顺时自保揣身体",
            "荒村雨露宜眠早",
            "野店风霜要起迟",
            "鞍马秋风里",
            "最难调护",
            "最要扶持",
            "【四煞】",
            "这忧愁诉与谁",
            "相思只自知",
            "老天不管人憔悴",
            "泪添九曲黄河溢",
            "恨压三峰华岳低",
            "到晚来闷把西楼倚",
            "见了些夕阳古道",
            "衰柳长堤",
            "【三煞】",
            "笑吟吟一处来",
            "哭啼啼独自归",
            "归家若到罗帏里",
            "昨宵个绣衾香暖留春住",
            "今夜个翠被生寒有梦知",
            "留恋你别无意",
            "见据鞍上马",
            "阁不住泪眼愁眉",
            "【二煞】",
            "你休忧文齐福不齐",
            "我只怕你停妻再娶妻",
            "休要一春鱼雁无消息",
            "我这里青鸾有信频须寄",
            "你却休金榜无名誓不归",
            "此一节君须记",
            "若见了那异乡花草",
            "再休似此处栖迟",
            "【一煞】",
            "青山隔送行",
            "疏林不做美",
            "淡烟暮霭相遮蔽",
            "夕阳古道无人语",
            "禾黍秋风听马嘶",
            "我为甚么懒上车儿内",
            "来时甚急",
            "去后何迟",
            "【收尾】",
            "四围山色中",
            "一鞭残照里",
            "遍人间烦恼填胸臆",
            "量这些大小车儿如何载得起"
          ],
          "pinyin": {
            "九曲": "jiǔ qū"
          }
        },
        "bpm": 92,
        "sequence": [
          "【端正好】",
          "碧云天",
          "黄花地",
          "西风紧"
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
    "id": "poem_h3_211",
    "chapterId": "open",
    "title": "阁夜",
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
    "summary": "读懂唐代杜甫的《阁夜》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_211",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《阁夜》的前四句。",
      "hints": [
        "第一句是「岁暮阴阳催短景」。",
        "第四句是「三峡星河影动摇」。"
      ],
      "data": {
        "poem": {
          "title": "阁夜",
          "author": "杜甫",
          "lines": [
            "岁暮阴阳催短景",
            "天涯霜雪霁寒宵",
            "五更鼓角声悲壮",
            "三峡星河影动摇",
            "野哭千家闻战伐",
            "夷歌数处起渔樵",
            "卧龙跃马终黄土",
            "人事音书漫寂寥"
          ]
        },
        "bpm": 94,
        "sequence": [
          "岁暮阴阳催短景",
          "天涯霜雪霁寒宵",
          "五更鼓角声悲壮",
          "三峡星河影动摇"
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
    "id": "poem_h3_212",
    "chapterId": "open",
    "title": "积雨辋川庄作",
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
    "summary": "读懂唐代王维的《积雨辋川庄作》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_212",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《积雨辋川庄作》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「积雨空林烟火迟」。",
        "最后一句是「海鸥何事更相疑」。"
      ],
      "data": {
        "poem": {
          "title": "积雨辋川庄作",
          "author": "王维",
          "lines": [
            "积雨空林烟火迟",
            "蒸藜炊黍饷东菑",
            "漠漠水田飞白鹭",
            "阴阴夏木啭黄鹂",
            "山中习静观朝槿",
            "松下清斋折露葵",
            "野老与人争席罢",
            "海鸥何事更相疑"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "积雨空林烟火迟",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "蒸藜炊黍饷东菑",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "漠漠水田飞白鹭",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "阴阴夏木啭黄鹂",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "山中习静观朝槿",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "松下清斋折露葵",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "野老与人争席罢",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "海鸥何事更相疑",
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
    "id": "poem_h3_219",
    "chapterId": "open",
    "title": "新城道中·其一",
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
    "summary": "读懂宋代苏轼的《新城道中·其一》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_219",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "听着节拍，按顺序接出《新城道中·其一》的前四句。",
      "hints": [
        "第一句是「东风知我欲山行」。",
        "第四句是「树头初日挂铜钲」。"
      ],
      "data": {
        "poem": {
          "title": "新城道中·其一",
          "author": "苏轼",
          "lines": [
            "东风知我欲山行",
            "吹断檐间积雨声",
            "岭上晴云披絮帽",
            "树头初日挂铜钲",
            "野桃含笑竹篱短",
            "溪柳自摇沙水清",
            "西崦人家应最乐",
            "煮芹烧笋饷春耕"
          ]
        },
        "bpm": 94,
        "sequence": [
          "东风知我欲山行",
          "吹断檐间积雨声",
          "岭上晴云披絮帽",
          "树头初日挂铜钲"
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
    "id": "poem_h3_220",
    "chapterId": "open",
    "title": "夜归鹿门山歌",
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
    "summary": "读懂唐代孟浩然的《夜归鹿门山歌》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_220",
    "game": {
      "template": "sortLine",
      "skin": "ink",
      "taskCard": "《夜归鹿门山歌》的诗句被打乱了，按先后顺序把它们排回原位。",
      "hints": [
        "第一句是「山寺钟鸣昼已昏」。",
        "最后一句是「惟有幽人自来去」。"
      ],
      "data": {
        "poem": {
          "title": "夜归鹿门山歌",
          "author": "孟浩然",
          "lines": [
            "山寺钟鸣昼已昏",
            "渔梁渡头争渡喧",
            "人随沙岸向江村",
            "余亦乘舟归鹿门",
            "鹿门月照开烟树",
            "忽到庞公栖隐处",
            "岩扉松径长寂寥",
            "惟有幽人自来去"
          ]
        },
        "cards": [
          {
            "id": "l1",
            "label": "山寺钟鸣昼已昏",
            "emoji": "📜"
          },
          {
            "id": "l2",
            "label": "渔梁渡头争渡喧",
            "emoji": "🌿"
          },
          {
            "id": "l3",
            "label": "人随沙岸向江村",
            "emoji": "🌙"
          },
          {
            "id": "l4",
            "label": "余亦乘舟归鹿门",
            "emoji": "⛰️"
          },
          {
            "id": "l5",
            "label": "鹿门月照开烟树",
            "emoji": "🌊"
          },
          {
            "id": "l6",
            "label": "忽到庞公栖隐处",
            "emoji": "🌸"
          },
          {
            "id": "l7",
            "label": "岩扉松径长寂寥",
            "emoji": "🪶"
          },
          {
            "id": "l8",
            "label": "惟有幽人自来去",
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
    "id": "poem_h3_227",
    "chapterId": "open",
    "title": "杂诗十二首·其二",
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
    "summary": "读懂魏晋代陶渊明的《杂诗十二首·其二》，把诗句和画面记在心里。",
    "collectibleId": "poem_lib_227",
    "game": {
      "template": "rhythmTap",
      "skin": "ink",
      "taskCard": "跟着鼓点，把《杂诗十二首·其二》开头的四句接出来。",
      "hints": [
        "第一句是「白日沦西河」。",
        "按顺序接住前四句，到「荡荡空中景」。"
      ],
      "data": {
        "poem": {
          "title": "杂诗十二首·其二",
          "author": "陶渊明",
          "lines": [
            "白日沦西河",
            "素月出东岭",
            "遥遥万里晖",
            "荡荡空中景",
            "风来入房户",
            "夜中枕席冷",
            "气变悟时易",
            "不眠知夕永",
            "欲言无予和",
            "挥杯劝孤影",
            "日月掷人去",
            "有志不获骋",
            "念此怀悲凄",
            "终晓不能静"
          ]
        },
        "bpm": 92,
        "sequence": [
          "白日沦西河",
          "素月出东岭",
          "遥遥万里晖",
          "荡荡空中景"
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
  }
]

export const PRIMARY_LIBRARY_STAGE_IDS: string[] = PRIMARY_LIBRARY_STAGES.map((stage) => stage.id)
