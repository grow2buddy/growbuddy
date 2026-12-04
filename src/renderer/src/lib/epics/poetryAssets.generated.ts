/** 由 `node scripts/copy-poetry-assets.mjs` 生成；请勿手改。 */
export interface PoetryAssetEntry {
  icon?: string
  /** 按诗句下标对应的场景图；缺句为 null/undefined */
  scenes?: (string | null | undefined)[]
  /** 整首朗读 MP3 */
  audio?: string
  /** 按诗句下标对应的逐句领读 MP3；缺句为 null/undefined */
  lineAudio?: (string | null | undefined)[]
}

export const POETRY_ASSETS: Record<string, PoetryAssetEntry> = {
  "poem_open_1": {
    "icon": "/poetry/icons/poem_open_1.png",
    "scenes": [
      "/poetry/scenes/poem_open_1/01.webp",
      "/poetry/scenes/poem_open_1/01.webp",
      "/poetry/scenes/poem_open_1/02.webp",
      "/poetry/scenes/poem_open_1/03.webp"
    ],
    "audio": "/poetry/audio/poem_open_1.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_open_1/01.mp3",
      "/poetry/audio-lines/poem_open_1/01.mp3",
      "/poetry/audio-lines/poem_open_1/02.mp3",
      "/poetry/audio-lines/poem_open_1/03.mp3"
    ]
  },
  "poem_open_2": {
    "icon": "/poetry/icons/poem_open_2.png",
    "scenes": [
      "/poetry/scenes/poem_open_2/01.webp",
      "/poetry/scenes/poem_open_2/02.webp",
      "/poetry/scenes/poem_open_2/03.webp",
      "/poetry/scenes/poem_open_2/04.webp"
    ],
    "audio": "/poetry/audio/poem_open_2.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_open_2/01.mp3",
      "/poetry/audio-lines/poem_open_2/02.mp3",
      "/poetry/audio-lines/poem_open_2/03.mp3",
      "/poetry/audio-lines/poem_open_2/04.mp3"
    ]
  },
  "poem_open_3": {
    "icon": "/poetry/icons/poem_open_3.png",
    "scenes": [
      "/poetry/scenes/poem_open_3/01.webp",
      "/poetry/scenes/poem_open_3/02.webp",
      "/poetry/scenes/poem_open_3/03.webp",
      "/poetry/scenes/poem_open_3/04.webp"
    ],
    "audio": "/poetry/audio/poem_open_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_open_3/01.mp3",
      "/poetry/audio-lines/poem_open_3/02.mp3",
      "/poetry/audio-lines/poem_open_3/03.mp3",
      "/poetry/audio-lines/poem_open_3/04.mp3"
    ]
  },
  "poem_land_1": {
    "icon": "/poetry/icons/poem_land_1.png",
    "scenes": [
      "/poetry/scenes/poem_land_1/01.webp",
      "/poetry/scenes/poem_land_1/02.webp",
      "/poetry/scenes/poem_land_1/03.webp",
      "/poetry/scenes/poem_land_1/04.webp"
    ],
    "audio": "/poetry/audio/poem_land_1.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_land_1/01.mp3",
      "/poetry/audio-lines/poem_land_1/02.mp3",
      "/poetry/audio-lines/poem_land_1/03.mp3",
      "/poetry/audio-lines/poem_land_1/04.mp3"
    ]
  },
  "poem_land_2": {
    "icon": "/poetry/icons/poem_land_2.png",
    "scenes": [
      "/poetry/scenes/poem_land_2/01.webp",
      "/poetry/scenes/poem_land_2/02.webp",
      "/poetry/scenes/poem_land_2/03.webp",
      "/poetry/scenes/poem_land_2/04.webp"
    ],
    "audio": "/poetry/audio/poem_land_2.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_land_2/01.mp3",
      "/poetry/audio-lines/poem_land_2/02.mp3",
      "/poetry/audio-lines/poem_land_2/03.mp3",
      "/poetry/audio-lines/poem_land_2/04.mp3"
    ]
  },
  "poem_opt_bird": {
    "icon": "/poetry/icons/poem_opt_bird.png",
    "scenes": [
      "/poetry/scenes/poem_opt_bird/01.webp",
      "/poetry/scenes/poem_opt_bird/02.webp",
      "/poetry/scenes/poem_opt_bird/03.webp",
      "/poetry/scenes/poem_opt_bird/04.webp"
    ],
    "audio": "/poetry/audio/poem_opt_bird.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_opt_bird/01.mp3",
      "/poetry/audio-lines/poem_opt_bird/02.mp3",
      "/poetry/audio-lines/poem_opt_bird/03.mp3",
      "/poetry/audio-lines/poem_opt_bird/04.mp3"
    ]
  },
  "poem_land_3": {
    "icon": "/poetry/icons/poem_land_3.png",
    "scenes": [
      "/poetry/scenes/poem_land_3/01.webp",
      "/poetry/scenes/poem_land_3/02.webp",
      "/poetry/scenes/poem_land_3/03.webp",
      "/poetry/scenes/poem_land_3/04.webp"
    ],
    "audio": "/poetry/audio/poem_land_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_land_3/01.mp3",
      "/poetry/audio-lines/poem_land_3/02.mp3",
      "/poetry/audio-lines/poem_land_3/03.mp3",
      "/poetry/audio-lines/poem_land_3/04.mp3"
    ]
  },
  "poem_land_4": {
    "icon": "/poetry/icons/poem_land_4.png",
    "scenes": [
      "/poetry/scenes/poem_land_4/01.webp",
      "/poetry/scenes/poem_land_4/02.webp",
      "/poetry/scenes/poem_land_4/03.webp",
      "/poetry/scenes/poem_land_4/04.webp"
    ],
    "audio": "/poetry/audio/poem_land_4.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_land_4/01.mp3",
      "/poetry/audio-lines/poem_land_4/02.mp3",
      "/poetry/audio-lines/poem_land_4/03.mp3",
      "/poetry/audio-lines/poem_land_4/04.mp3"
    ]
  },
  "poem_home_1": {
    "icon": "/poetry/icons/poem_home_1.png",
    "scenes": [
      "/poetry/scenes/poem_home_1/01.webp",
      "/poetry/scenes/poem_home_1/02.webp",
      "/poetry/scenes/poem_home_1/03.webp",
      "/poetry/scenes/poem_home_1/04.webp"
    ],
    "audio": "/poetry/audio/poem_home_1.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_home_1/01.mp3",
      "/poetry/audio-lines/poem_home_1/02.mp3",
      "/poetry/audio-lines/poem_home_1/03.mp3",
      "/poetry/audio-lines/poem_home_1/04.mp3"
    ]
  },
  "poem_home_2": {
    "icon": "/poetry/icons/poem_home_2.png",
    "scenes": [
      "/poetry/scenes/poem_home_2/01.webp",
      "/poetry/scenes/poem_home_2/02.webp",
      "/poetry/scenes/poem_home_2/03.webp",
      "/poetry/scenes/poem_home_2/04.webp"
    ],
    "audio": "/poetry/audio/poem_home_2.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_home_2/01.mp3",
      "/poetry/audio-lines/poem_home_2/02.mp3",
      "/poetry/audio-lines/poem_home_2/03.mp3",
      "/poetry/audio-lines/poem_home_2/04.mp3"
    ]
  },
  "poem_home_3": {
    "icon": "/poetry/icons/poem_home_3.png",
    "scenes": [
      "/poetry/scenes/poem_home_3/01.webp",
      "/poetry/scenes/poem_home_3/02.webp",
      "/poetry/scenes/poem_home_3/03.webp",
      "/poetry/scenes/poem_home_3/04.webp"
    ],
    "audio": "/poetry/audio/poem_home_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_home_3/01.mp3",
      "/poetry/audio-lines/poem_home_3/02.mp3",
      "/poetry/audio-lines/poem_home_3/03.mp3",
      "/poetry/audio-lines/poem_home_3/04.mp3"
    ]
  },
  "poem_home_4": {
    "icon": "/poetry/icons/poem_home_4.png",
    "scenes": [
      "/poetry/scenes/poem_home_4/01.webp",
      "/poetry/scenes/poem_home_4/02.webp",
      "/poetry/scenes/poem_home_4/03.webp",
      "/poetry/scenes/poem_home_4/04.webp"
    ],
    "audio": "/poetry/audio/poem_home_4.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_home_4/01.mp3",
      "/poetry/audio-lines/poem_home_4/02.mp3",
      "/poetry/audio-lines/poem_home_4/03.mp3",
      "/poetry/audio-lines/poem_home_4/04.mp3"
    ]
  },
  "poem_home_5": {
    "icon": "/poetry/icons/poem_home_5.png",
    "scenes": [
      "/poetry/scenes/poem_home_5/01.webp",
      "/poetry/scenes/poem_home_5/02.webp",
      "/poetry/scenes/poem_home_5/03.webp",
      "/poetry/scenes/poem_home_5/04.webp",
      "/poetry/scenes/poem_home_5/05.webp",
      "/poetry/scenes/poem_home_5/06.webp"
    ],
    "audio": "/poetry/audio/poem_home_5.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_home_5/01.mp3",
      "/poetry/audio-lines/poem_home_5/02.mp3",
      "/poetry/audio-lines/poem_home_5/03.mp3",
      "/poetry/audio-lines/poem_home_5/04.mp3",
      "/poetry/audio-lines/poem_home_5/05.mp3",
      "/poetry/audio-lines/poem_home_5/06.mp3"
    ]
  },
  "poem_frontier_1": {
    "icon": "/poetry/icons/poem_frontier_1.png",
    "scenes": [
      "/poetry/scenes/poem_frontier_1/01.webp",
      "/poetry/scenes/poem_frontier_1/02.webp",
      "/poetry/scenes/poem_frontier_1/03.webp",
      "/poetry/scenes/poem_frontier_1/04.webp"
    ],
    "audio": "/poetry/audio/poem_frontier_1.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_frontier_1/01.mp3",
      "/poetry/audio-lines/poem_frontier_1/02.mp3",
      "/poetry/audio-lines/poem_frontier_1/03.mp3",
      "/poetry/audio-lines/poem_frontier_1/04.mp3"
    ]
  },
  "poem_frontier_2": {
    "icon": "/poetry/icons/poem_frontier_2.png",
    "scenes": [
      "/poetry/scenes/poem_frontier_2/01.webp",
      "/poetry/scenes/poem_frontier_2/02.webp",
      "/poetry/scenes/poem_frontier_2/03.webp",
      "/poetry/scenes/poem_frontier_2/04.webp"
    ],
    "audio": "/poetry/audio/poem_frontier_2.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_frontier_2/01.mp3",
      "/poetry/audio-lines/poem_frontier_2/02.mp3",
      "/poetry/audio-lines/poem_frontier_2/03.mp3",
      "/poetry/audio-lines/poem_frontier_2/04.mp3"
    ]
  },
  "poem_song_1": {
    "icon": "/poetry/icons/poem_song_1.png",
    "scenes": [
      "/poetry/scenes/poem_song_1/01.webp",
      "/poetry/scenes/poem_song_1/02.webp",
      "/poetry/scenes/poem_song_1/03.webp",
      "/poetry/scenes/poem_song_1/04.webp",
      "/poetry/scenes/poem_song_1/05.webp",
      "/poetry/scenes/poem_song_1/06.webp",
      "/poetry/scenes/poem_song_1/07.webp"
    ],
    "audio": "/poetry/audio/poem_song_1.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_song_1/01.mp3",
      "/poetry/audio-lines/poem_song_1/02.mp3",
      "/poetry/audio-lines/poem_song_1/03.mp3",
      "/poetry/audio-lines/poem_song_1/04.mp3",
      "/poetry/audio-lines/poem_song_1/05.mp3",
      "/poetry/audio-lines/poem_song_1/06.mp3",
      "/poetry/audio-lines/poem_song_1/07.mp3"
    ]
  },
  "poem_song_2": {
    "icon": "/poetry/icons/poem_song_2.png",
    "scenes": [
      "/poetry/scenes/poem_song_2/06.webp",
      "/poetry/scenes/poem_song_2/07.webp",
      "/poetry/scenes/poem_song_2/08.webp",
      "/poetry/scenes/poem_song_2/09.webp",
      "/poetry/scenes/poem_song_2/23.webp",
      "/poetry/scenes/poem_song_2/24.webp"
    ],
    "audio": "/poetry/audio/poem_song_2.mp3"
  },
  "poem_song_3": {
    "icon": "/poetry/icons/poem_song_3.png",
    "scenes": [
      "/poetry/scenes/poem_song_3/01.webp",
      "/poetry/scenes/poem_song_3/02.webp",
      "/poetry/scenes/poem_song_3/03.webp",
      "/poetry/scenes/poem_song_3/04.webp",
      "/poetry/scenes/poem_song_3/05.webp"
    ],
    "audio": "/poetry/audio/poem_song_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_song_3/01.mp3",
      "/poetry/audio-lines/poem_song_3/02.mp3",
      "/poetry/audio-lines/poem_song_3/03.mp3",
      "/poetry/audio-lines/poem_song_3/04.mp3",
      "/poetry/audio-lines/poem_song_3/05.mp3"
    ]
  },
  "poem_fusion_2": {
    "icon": "/poetry/icons/poem_fusion_2.png",
    "scenes": [
      "/poetry/scenes/poem_fusion_2/07.webp",
      "/poetry/scenes/poem_fusion_2/08.webp"
    ],
    "audio": "/poetry/audio/poem_fusion_2.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_fusion_2/07.mp3",
      "/poetry/audio-lines/poem_fusion_2/08.mp3"
    ]
  },
  "poem_fusion_3": {
    "icon": "/poetry/icons/poem_fusion_3.png",
    "scenes": [
      "/poetry/scenes/poem_fusion_3/01.webp",
      "/poetry/scenes/poem_fusion_3/02.webp",
      "/poetry/scenes/poem_fusion_3/03.webp",
      "/poetry/scenes/poem_fusion_3/04.webp"
    ],
    "audio": "/poetry/audio/poem_fusion_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_fusion_3/01.mp3",
      "/poetry/audio-lines/poem_fusion_3/02.mp3",
      "/poetry/audio-lines/poem_fusion_3/03.mp3",
      "/poetry/audio-lines/poem_fusion_3/04.mp3"
    ]
  },
  "poem_boss_3": {
    "icon": "/poetry/icons/poem_boss_3.png",
    "scenes": [
      "/poetry/scenes/poem_boss_3/01.webp",
      "/poetry/scenes/poem_boss_3/02.webp",
      "/poetry/scenes/poem_boss_3/03.webp",
      "/poetry/scenes/poem_boss_3/04.webp"
    ],
    "audio": "/poetry/audio/poem_boss_3.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_boss_3/01.mp3",
      "/poetry/audio-lines/poem_boss_3/02.mp3",
      "/poetry/audio-lines/poem_boss_3/03.mp3",
      "/poetry/audio-lines/poem_boss_3/04.mp3"
    ]
  },
  "poem_boss_4": {
    "icon": "/poetry/icons/poem_boss_4.png",
    "scenes": [
      "/poetry/scenes/poem_boss_4/01.webp",
      "/poetry/scenes/poem_boss_4/02.webp",
      "/poetry/scenes/poem_boss_4/03.webp",
      "/poetry/scenes/poem_boss_4/04.webp"
    ],
    "audio": "/poetry/audio/poem_boss_4.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_boss_4/01.mp3",
      "/poetry/audio-lines/poem_boss_4/02.mp3",
      "/poetry/audio-lines/poem_boss_4/03.mp3",
      "/poetry/audio-lines/poem_boss_4/04.mp3"
    ]
  },
  "poem_g1_112": {
    "icon": "/poetry/icons/poem_g1_112.png",
    "scenes": [
      "/poetry/scenes/poem_g1_112/01.webp",
      "/poetry/scenes/poem_g1_112/02.webp",
      "/poetry/scenes/poem_g1_112/03.webp",
      "/poetry/scenes/poem_g1_112/04.webp",
      "/poetry/scenes/poem_g1_112/05.webp",
      "/poetry/scenes/poem_g1_112/06.webp",
      "/poetry/scenes/poem_g1_112/07.webp",
      "/poetry/scenes/poem_g1_112/08.webp",
      "/poetry/scenes/poem_g1_112/09.webp",
      "/poetry/scenes/poem_g1_112/10.webp",
      "/poetry/scenes/poem_g1_112/11.webp",
      "/poetry/scenes/poem_g1_112/12.webp",
      "/poetry/scenes/poem_g1_112/13.webp",
      "/poetry/scenes/poem_g1_112/14.webp",
      "/poetry/scenes/poem_g1_112/15.webp",
      "/poetry/scenes/poem_g1_112/16.webp"
    ],
    "audio": "/poetry/audio/poem_g1_112.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_112/01.mp3",
      "/poetry/audio-lines/poem_g1_112/02.mp3",
      "/poetry/audio-lines/poem_g1_112/03.mp3",
      "/poetry/audio-lines/poem_g1_112/04.mp3",
      "/poetry/audio-lines/poem_g1_112/05.mp3",
      "/poetry/audio-lines/poem_g1_112/06.mp3",
      "/poetry/audio-lines/poem_g1_112/07.mp3",
      "/poetry/audio-lines/poem_g1_112/08.mp3",
      "/poetry/audio-lines/poem_g1_112/09.mp3",
      "/poetry/audio-lines/poem_g1_112/10.mp3",
      "/poetry/audio-lines/poem_g1_112/11.mp3",
      "/poetry/audio-lines/poem_g1_112/12.mp3",
      "/poetry/audio-lines/poem_g1_112/13.mp3",
      "/poetry/audio-lines/poem_g1_112/14.mp3",
      "/poetry/audio-lines/poem_g1_112/15.mp3",
      "/poetry/audio-lines/poem_g1_112/16.mp3"
    ]
  },
  "poem_g1_002": {
    "icon": "/poetry/icons/poem_g1_002.png",
    "scenes": [
      "/poetry/scenes/poem_g1_002/01.webp",
      "/poetry/scenes/poem_g1_002/02.webp",
      "/poetry/scenes/poem_g1_002/03.webp",
      "/poetry/scenes/poem_g1_002/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_002.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_002/01.mp3",
      "/poetry/audio-lines/poem_g1_002/02.mp3",
      "/poetry/audio-lines/poem_g1_002/03.mp3",
      "/poetry/audio-lines/poem_g1_002/04.mp3"
    ]
  },
  "poem_g1_006": {
    "icon": "/poetry/icons/poem_g1_006.png",
    "scenes": [
      "/poetry/scenes/poem_g1_006/01.webp",
      "/poetry/scenes/poem_g1_006/02.webp",
      "/poetry/scenes/poem_g1_006/03.webp",
      "/poetry/scenes/poem_g1_006/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_006.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_006/01.mp3",
      "/poetry/audio-lines/poem_g1_006/02.mp3",
      "/poetry/audio-lines/poem_g1_006/03.mp3",
      "/poetry/audio-lines/poem_g1_006/04.mp3"
    ]
  },
  "poem_g1_008": {
    "icon": "/poetry/icons/poem_g1_008.png",
    "scenes": [
      "/poetry/scenes/poem_g1_008/01.webp",
      "/poetry/scenes/poem_g1_008/02.webp",
      "/poetry/scenes/poem_g1_008/03.webp",
      "/poetry/scenes/poem_g1_008/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_008.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_008/01.mp3",
      "/poetry/audio-lines/poem_g1_008/02.mp3",
      "/poetry/audio-lines/poem_g1_008/03.mp3",
      "/poetry/audio-lines/poem_g1_008/04.mp3"
    ]
  },
  "poem_g1_080": {
    "icon": "/poetry/icons/poem_g1_080.png",
    "scenes": [
      "/poetry/scenes/poem_g1_080/01.webp",
      "/poetry/scenes/poem_g1_080/02.webp",
      "/poetry/scenes/poem_g1_080/03.webp",
      "/poetry/scenes/poem_g1_080/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_080.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_080/01.mp3",
      "/poetry/audio-lines/poem_g1_080/02.mp3",
      "/poetry/audio-lines/poem_g1_080/03.mp3",
      "/poetry/audio-lines/poem_g1_080/04.mp3"
    ]
  },
  "poem_g1_007": {
    "icon": "/poetry/icons/poem_g1_007.png",
    "scenes": [
      "/poetry/scenes/poem_g1_007/01.webp",
      "/poetry/scenes/poem_g1_007/02.webp",
      "/poetry/scenes/poem_g1_007/03.webp",
      "/poetry/scenes/poem_g1_007/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_007.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_007/01.mp3",
      "/poetry/audio-lines/poem_g1_007/02.mp3",
      "/poetry/audio-lines/poem_g1_007/03.mp3",
      "/poetry/audio-lines/poem_g1_007/04.mp3"
    ]
  },
  "poem_g1_016": {
    "icon": "/poetry/icons/poem_g1_016.png",
    "scenes": [
      "/poetry/scenes/poem_g1_016/01.webp",
      "/poetry/scenes/poem_g1_016/02.webp",
      "/poetry/scenes/poem_g1_016/03.webp",
      "/poetry/scenes/poem_g1_016/04.webp"
    ],
    "audio": "/poetry/audio/poem_g1_016.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g1_016/01.mp3",
      "/poetry/audio-lines/poem_g1_016/02.mp3",
      "/poetry/audio-lines/poem_g1_016/03.mp3",
      "/poetry/audio-lines/poem_g1_016/04.mp3"
    ]
  },
  "poem_g1_228": {
    "icon": "/poetry/icons/poem_g1_228.png",
    "scenes": [
      "/poetry/scenes/poem_g1_228/01.webp",
      "/poetry/scenes/poem_g1_228/02.webp",
      "/poetry/scenes/poem_g1_228/03.webp",
      "/poetry/scenes/poem_g1_228/04.webp",
      "/poetry/scenes/poem_g1_228/05.webp",
      "/poetry/scenes/poem_g1_228/06.webp",
      "/poetry/scenes/poem_g1_228/07.webp"
    ],
    "audio": "/poetry/audio/poem_g1_228.mp3"
  },
  "poem_g2_023": {
    "icon": "/poetry/icons/poem_g2_023.png",
    "scenes": [
      "/poetry/scenes/poem_g2_023/01.webp",
      "/poetry/scenes/poem_g2_023/02.webp",
      "/poetry/scenes/poem_g2_023/03.webp",
      "/poetry/scenes/poem_g2_023/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_023.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_023/01.mp3",
      "/poetry/audio-lines/poem_g2_023/02.mp3",
      "/poetry/audio-lines/poem_g2_023/03.mp3",
      "/poetry/audio-lines/poem_g2_023/04.mp3"
    ]
  },
  "poem_g2_045": {
    "icon": "/poetry/icons/poem_g2_045.png",
    "scenes": [
      "/poetry/scenes/poem_g2_045/01.webp",
      "/poetry/scenes/poem_g2_045/02.webp",
      "/poetry/scenes/poem_g2_045/03.webp",
      "/poetry/scenes/poem_g2_045/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_045.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_045/01.mp3",
      "/poetry/audio-lines/poem_g2_045/02.mp3",
      "/poetry/audio-lines/poem_g2_045/03.mp3",
      "/poetry/audio-lines/poem_g2_045/04.mp3"
    ]
  },
  "poem_g2_015": {
    "icon": "/poetry/icons/poem_g2_015.png",
    "scenes": [
      "/poetry/scenes/poem_g2_015/01.webp",
      "/poetry/scenes/poem_g2_015/02.webp",
      "/poetry/scenes/poem_g2_015/03.webp",
      "/poetry/scenes/poem_g2_015/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_015.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_015/01.mp3",
      "/poetry/audio-lines/poem_g2_015/02.mp3",
      "/poetry/audio-lines/poem_g2_015/03.mp3",
      "/poetry/audio-lines/poem_g2_015/04.mp3"
    ]
  },
  "poem_g2_081": {
    "icon": "/poetry/icons/poem_g2_081.png",
    "scenes": [
      "/poetry/scenes/poem_g2_081/01.webp",
      "/poetry/scenes/poem_g2_081/02.webp",
      "/poetry/scenes/poem_g2_081/03.webp",
      "/poetry/scenes/poem_g2_081/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_081.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_081/01.mp3",
      "/poetry/audio-lines/poem_g2_081/02.mp3",
      "/poetry/audio-lines/poem_g2_081/03.mp3",
      "/poetry/audio-lines/poem_g2_081/04.mp3"
    ]
  },
  "poem_g2_026": {
    "icon": "/poetry/icons/poem_g2_026.png",
    "scenes": [
      "/poetry/scenes/poem_g2_026/01.webp",
      "/poetry/scenes/poem_g2_026/02.webp",
      "/poetry/scenes/poem_g2_026/03.webp",
      "/poetry/scenes/poem_g2_026/04.webp",
      "/poetry/scenes/poem_g2_026/05.webp",
      "/poetry/scenes/poem_g2_026/06.webp",
      "/poetry/scenes/poem_g2_026/07.webp"
    ],
    "audio": "/poetry/audio/poem_g2_026.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_026/01.mp3",
      "/poetry/audio-lines/poem_g2_026/02.mp3",
      "/poetry/audio-lines/poem_g2_026/03.mp3",
      "/poetry/audio-lines/poem_g2_026/04.mp3",
      "/poetry/audio-lines/poem_g2_026/05.mp3",
      "/poetry/audio-lines/poem_g2_026/06.mp3",
      "/poetry/audio-lines/poem_g2_026/07.mp3"
    ]
  },
  "poem_g2_086": {
    "icon": "/poetry/icons/poem_g2_086.png",
    "scenes": [
      "/poetry/scenes/poem_g2_086/01.webp",
      "/poetry/scenes/poem_g2_086/02.webp",
      "/poetry/scenes/poem_g2_086/03.webp",
      "/poetry/scenes/poem_g2_086/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_086.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_086/01.mp3",
      "/poetry/audio-lines/poem_g2_086/02.mp3",
      "/poetry/audio-lines/poem_g2_086/03.mp3",
      "/poetry/audio-lines/poem_g2_086/04.mp3"
    ]
  },
  "poem_g2_053": {
    "icon": "/poetry/icons/poem_g2_053.png",
    "scenes": [
      "/poetry/scenes/poem_g2_053/01.webp",
      "/poetry/scenes/poem_g2_053/02.webp",
      "/poetry/scenes/poem_g2_053/03.webp",
      "/poetry/scenes/poem_g2_053/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_053.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_053/01.mp3",
      "/poetry/audio-lines/poem_g2_053/02.mp3",
      "/poetry/audio-lines/poem_g2_053/03.mp3",
      "/poetry/audio-lines/poem_g2_053/04.mp3"
    ]
  },
  "poem_g2_082": {
    "icon": "/poetry/icons/poem_g2_082.png",
    "scenes": [
      "/poetry/scenes/poem_g2_082/01.webp",
      "/poetry/scenes/poem_g2_082/02.webp",
      "/poetry/scenes/poem_g2_082/03.webp",
      "/poetry/scenes/poem_g2_082/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_082.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_082/01.mp3",
      "/poetry/audio-lines/poem_g2_082/02.mp3",
      "/poetry/audio-lines/poem_g2_082/03.mp3",
      "/poetry/audio-lines/poem_g2_082/04.mp3"
    ]
  },
  "poem_g2_024": {
    "icon": "/poetry/icons/poem_g2_024.png",
    "scenes": [
      "/poetry/scenes/poem_g2_024/01.webp",
      "/poetry/scenes/poem_g2_024/02.webp",
      "/poetry/scenes/poem_g2_024/03.webp",
      "/poetry/scenes/poem_g2_024/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_024.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_024/01.mp3",
      "/poetry/audio-lines/poem_g2_024/02.mp3",
      "/poetry/audio-lines/poem_g2_024/03.mp3",
      "/poetry/audio-lines/poem_g2_024/04.mp3"
    ]
  },
  "poem_g2_103": {
    "icon": "/poetry/icons/poem_g2_103.png",
    "scenes": [
      "/poetry/scenes/poem_g2_103/01.webp",
      "/poetry/scenes/poem_g2_103/02.webp",
      "/poetry/scenes/poem_g2_103/03.webp",
      "/poetry/scenes/poem_g2_103/04.webp",
      "/poetry/scenes/poem_g2_103/05.webp",
      "/poetry/scenes/poem_g2_103/06.webp",
      "/poetry/scenes/poem_g2_103/07.webp",
      "/poetry/scenes/poem_g2_103/08.webp"
    ],
    "audio": "/poetry/audio/poem_g2_103.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_103/01.mp3",
      "/poetry/audio-lines/poem_g2_103/02.mp3",
      "/poetry/audio-lines/poem_g2_103/03.mp3",
      "/poetry/audio-lines/poem_g2_103/04.mp3",
      "/poetry/audio-lines/poem_g2_103/05.mp3",
      "/poetry/audio-lines/poem_g2_103/06.mp3",
      "/poetry/audio-lines/poem_g2_103/07.mp3",
      "/poetry/audio-lines/poem_g2_103/08.mp3"
    ]
  },
  "poem_g2_017": {
    "icon": "/poetry/icons/poem_g2_017.png",
    "scenes": [
      "/poetry/scenes/poem_g2_017/01.webp",
      "/poetry/scenes/poem_g2_017/02.webp",
      "/poetry/scenes/poem_g2_017/03.webp",
      "/poetry/scenes/poem_g2_017/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_017.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_017/01.mp3",
      "/poetry/audio-lines/poem_g2_017/02.mp3",
      "/poetry/audio-lines/poem_g2_017/03.mp3",
      "/poetry/audio-lines/poem_g2_017/04.mp3"
    ]
  },
  "poem_g2_025": {
    "icon": "/poetry/icons/poem_g2_025.png",
    "scenes": [
      "/poetry/scenes/poem_g2_025/01.webp",
      "/poetry/scenes/poem_g2_025/02.webp",
      "/poetry/scenes/poem_g2_025/03.webp",
      "/poetry/scenes/poem_g2_025/04.webp"
    ],
    "audio": "/poetry/audio/poem_g2_025.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g2_025/01.mp3",
      "/poetry/audio-lines/poem_g2_025/02.mp3",
      "/poetry/audio-lines/poem_g2_025/03.mp3",
      "/poetry/audio-lines/poem_g2_025/04.mp3"
    ]
  },
  "poem_g3_091": {
    "icon": "/poetry/icons/poem_g3_091.png",
    "scenes": [
      "/poetry/scenes/poem_g3_091/01.webp",
      "/poetry/scenes/poem_g3_091/02.webp",
      "/poetry/scenes/poem_g3_091/03.webp",
      "/poetry/scenes/poem_g3_091/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_091.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_091/01.mp3",
      "/poetry/audio-lines/poem_g3_091/02.mp3",
      "/poetry/audio-lines/poem_g3_091/03.mp3",
      "/poetry/audio-lines/poem_g3_091/04.mp3"
    ]
  },
  "poem_g3_084": {
    "icon": "/poetry/icons/poem_g3_084.png",
    "scenes": [
      "/poetry/scenes/poem_g3_084/01.webp",
      "/poetry/scenes/poem_g3_084/02.webp",
      "/poetry/scenes/poem_g3_084/03.webp",
      "/poetry/scenes/poem_g3_084/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_084.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_084/01.mp3",
      "/poetry/audio-lines/poem_g3_084/02.mp3",
      "/poetry/audio-lines/poem_g3_084/03.mp3",
      "/poetry/audio-lines/poem_g3_084/04.mp3"
    ]
  },
  "poem_g3_078": {
    "icon": "/poetry/icons/poem_g3_078.png",
    "scenes": [
      "/poetry/scenes/poem_g3_078/01.webp",
      "/poetry/scenes/poem_g3_078/02.webp",
      "/poetry/scenes/poem_g3_078/03.webp",
      "/poetry/scenes/poem_g3_078/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_078.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_078/01.mp3",
      "/poetry/audio-lines/poem_g3_078/02.mp3",
      "/poetry/audio-lines/poem_g3_078/03.mp3",
      "/poetry/audio-lines/poem_g3_078/04.mp3"
    ]
  },
  "poem_g3_085": {
    "icon": "/poetry/icons/poem_g3_085.png",
    "scenes": [
      "/poetry/scenes/poem_g3_085/01.webp",
      "/poetry/scenes/poem_g3_085/02.webp",
      "/poetry/scenes/poem_g3_085/03.webp",
      "/poetry/scenes/poem_g3_085/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_085.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_085/01.mp3",
      "/poetry/audio-lines/poem_g3_085/02.mp3",
      "/poetry/audio-lines/poem_g3_085/03.mp3",
      "/poetry/audio-lines/poem_g3_085/04.mp3"
    ]
  },
  "poem_g3_076": {
    "icon": "/poetry/icons/poem_g3_076.png",
    "scenes": [
      "/poetry/scenes/poem_g3_076/01.webp",
      "/poetry/scenes/poem_g3_076/02.webp",
      "/poetry/scenes/poem_g3_076/03.webp",
      "/poetry/scenes/poem_g3_076/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_076.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_076/01.mp3",
      "/poetry/audio-lines/poem_g3_076/02.mp3",
      "/poetry/audio-lines/poem_g3_076/03.mp3",
      "/poetry/audio-lines/poem_g3_076/04.mp3"
    ]
  },
  "poem_g3_021": {
    "icon": "/poetry/icons/poem_g3_021.png",
    "scenes": [
      "/poetry/scenes/poem_g3_021/01.webp",
      "/poetry/scenes/poem_g3_021/02.webp",
      "/poetry/scenes/poem_g3_021/03.webp",
      "/poetry/scenes/poem_g3_021/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_021.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_021/01.mp3",
      "/poetry/audio-lines/poem_g3_021/02.mp3",
      "/poetry/audio-lines/poem_g3_021/03.mp3",
      "/poetry/audio-lines/poem_g3_021/04.mp3"
    ]
  },
  "poem_g3_030": {
    "icon": "/poetry/icons/poem_g3_030.png",
    "scenes": [
      "/poetry/scenes/poem_g3_030/01.webp",
      "/poetry/scenes/poem_g3_030/02.webp",
      "/poetry/scenes/poem_g3_030/03.webp",
      "/poetry/scenes/poem_g3_030/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_030.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_030/01.mp3",
      "/poetry/audio-lines/poem_g3_030/02.mp3",
      "/poetry/audio-lines/poem_g3_030/03.mp3",
      "/poetry/audio-lines/poem_g3_030/04.mp3"
    ]
  },
  "poem_g3_064": {
    "icon": "/poetry/icons/poem_g3_064.png",
    "scenes": [
      "/poetry/scenes/poem_g3_064/01.webp",
      "/poetry/scenes/poem_g3_064/02.webp",
      "/poetry/scenes/poem_g3_064/03.webp",
      "/poetry/scenes/poem_g3_064/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_064.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_064/01.mp3",
      "/poetry/audio-lines/poem_g3_064/02.mp3",
      "/poetry/audio-lines/poem_g3_064/03.mp3",
      "/poetry/audio-lines/poem_g3_064/04.mp3"
    ]
  },
  "poem_g3_090": {
    "icon": "/poetry/icons/poem_g3_090.png",
    "scenes": [
      "/poetry/scenes/poem_g3_090/01.webp",
      "/poetry/scenes/poem_g3_090/02.webp",
      "/poetry/scenes/poem_g3_090/03.webp",
      "/poetry/scenes/poem_g3_090/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_090.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_090/01.mp3",
      "/poetry/audio-lines/poem_g3_090/02.mp3",
      "/poetry/audio-lines/poem_g3_090/03.mp3",
      "/poetry/audio-lines/poem_g3_090/04.mp3"
    ]
  },
  "poem_g3_088": {
    "icon": "/poetry/icons/poem_g3_088.png",
    "scenes": [
      "/poetry/scenes/poem_g3_088/01.webp",
      "/poetry/scenes/poem_g3_088/02.webp",
      "/poetry/scenes/poem_g3_088/03.webp",
      "/poetry/scenes/poem_g3_088/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_088.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_088/01.mp3",
      "/poetry/audio-lines/poem_g3_088/02.mp3",
      "/poetry/audio-lines/poem_g3_088/03.mp3",
      "/poetry/audio-lines/poem_g3_088/04.mp3"
    ]
  },
  "poem_g3_012": {
    "icon": "/poetry/icons/poem_g3_012.png",
    "scenes": [
      "/poetry/scenes/poem_g3_012/01.webp",
      "/poetry/scenes/poem_g3_012/02.webp",
      "/poetry/scenes/poem_g3_012/03.webp",
      "/poetry/scenes/poem_g3_012/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_012.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_012/01.mp3",
      "/poetry/audio-lines/poem_g3_012/02.mp3",
      "/poetry/audio-lines/poem_g3_012/03.mp3",
      "/poetry/audio-lines/poem_g3_012/04.mp3"
    ]
  },
  "poem_g3_062": {
    "icon": "/poetry/icons/poem_g3_062.png",
    "scenes": [
      "/poetry/scenes/poem_g3_062/01.webp",
      "/poetry/scenes/poem_g3_062/02.webp",
      "/poetry/scenes/poem_g3_062/03.webp",
      "/poetry/scenes/poem_g3_062/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_062.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_062/01.mp3",
      "/poetry/audio-lines/poem_g3_062/02.mp3",
      "/poetry/audio-lines/poem_g3_062/03.mp3",
      "/poetry/audio-lines/poem_g3_062/04.mp3"
    ]
  },
  "poem_g3_101": {
    "icon": "/poetry/icons/poem_g3_101.png",
    "scenes": [
      "/poetry/scenes/poem_g3_101/01.webp",
      "/poetry/scenes/poem_g3_101/02.webp",
      "/poetry/scenes/poem_g3_101/03.webp",
      "/poetry/scenes/poem_g3_101/04.webp",
      "/poetry/scenes/poem_g3_101/05.webp",
      "/poetry/scenes/poem_g3_101/06.webp",
      "/poetry/scenes/poem_g3_101/07.webp",
      "/poetry/scenes/poem_g3_101/08.webp"
    ],
    "audio": "/poetry/audio/poem_g3_101.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_101/01.mp3",
      "/poetry/audio-lines/poem_g3_101/02.mp3",
      "/poetry/audio-lines/poem_g3_101/03.mp3",
      "/poetry/audio-lines/poem_g3_101/04.mp3",
      "/poetry/audio-lines/poem_g3_101/05.mp3",
      "/poetry/audio-lines/poem_g3_101/06.mp3",
      "/poetry/audio-lines/poem_g3_101/07.mp3",
      "/poetry/audio-lines/poem_g3_101/08.mp3"
    ]
  },
  "poem_g3_033": {
    "icon": "/poetry/icons/poem_g3_033.png",
    "scenes": [
      "/poetry/scenes/poem_g3_033/01.webp",
      "/poetry/scenes/poem_g3_033/02.webp",
      "/poetry/scenes/poem_g3_033/03.webp",
      "/poetry/scenes/poem_g3_033/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_033.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_033/01.mp3",
      "/poetry/audio-lines/poem_g3_033/02.mp3",
      "/poetry/audio-lines/poem_g3_033/03.mp3",
      "/poetry/audio-lines/poem_g3_033/04.mp3"
    ]
  },
  "poem_g3_048": {
    "icon": "/poetry/icons/poem_g3_048.png",
    "scenes": [
      "/poetry/scenes/poem_g3_048/01.webp",
      "/poetry/scenes/poem_g3_048/02.webp",
      "/poetry/scenes/poem_g3_048/03.webp",
      "/poetry/scenes/poem_g3_048/04.webp"
    ],
    "audio": "/poetry/audio/poem_g3_048.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_048/01.mp3",
      "/poetry/audio-lines/poem_g3_048/02.mp3",
      "/poetry/audio-lines/poem_g3_048/03.mp3",
      "/poetry/audio-lines/poem_g3_048/04.mp3"
    ]
  },
  "poem_g3_095": {
    "icon": "/poetry/icons/poem_g3_095.png",
    "scenes": [
      "/poetry/scenes/poem_g3_095/01.webp",
      "/poetry/scenes/poem_g3_095/02.webp",
      "/poetry/scenes/poem_g3_095/03.webp",
      "/poetry/scenes/poem_g3_095/04.webp",
      "/poetry/scenes/poem_g3_095/05.webp",
      "/poetry/scenes/poem_g3_095/06.webp",
      "/poetry/scenes/poem_g3_095/07.webp"
    ],
    "audio": "/poetry/audio/poem_g3_095.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g3_095/01.mp3",
      "/poetry/audio-lines/poem_g3_095/02.mp3",
      "/poetry/audio-lines/poem_g3_095/03.mp3",
      "/poetry/audio-lines/poem_g3_095/04.mp3",
      "/poetry/audio-lines/poem_g3_095/05.mp3",
      "/poetry/audio-lines/poem_g3_095/06.mp3",
      "/poetry/audio-lines/poem_g3_095/07.mp3"
    ]
  },
  "poem_g4_059": {
    "icon": "/poetry/icons/poem_g4_059.png",
    "scenes": [
      "/poetry/scenes/poem_g4_059/01.webp",
      "/poetry/scenes/poem_g4_059/02.webp",
      "/poetry/scenes/poem_g4_059/03.webp",
      "/poetry/scenes/poem_g4_059/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_059.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_059/01.mp3",
      "/poetry/audio-lines/poem_g4_059/02.mp3",
      "/poetry/audio-lines/poem_g4_059/03.mp3",
      "/poetry/audio-lines/poem_g4_059/04.mp3"
    ]
  },
  "poem_g4_099": {
    "icon": "/poetry/icons/poem_g4_099.png",
    "scenes": [
      "/poetry/scenes/poem_g4_099/01.webp",
      "/poetry/scenes/poem_g4_099/02.webp",
      "/poetry/scenes/poem_g4_099/03.webp",
      "/poetry/scenes/poem_g4_099/04.webp",
      "/poetry/scenes/poem_g4_099/05.webp",
      "/poetry/scenes/poem_g4_099/06.webp",
      "/poetry/scenes/poem_g4_099/07.webp"
    ],
    "audio": "/poetry/audio/poem_g4_099.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_099/01.mp3",
      "/poetry/audio-lines/poem_g4_099/02.mp3",
      "/poetry/audio-lines/poem_g4_099/03.mp3",
      "/poetry/audio-lines/poem_g4_099/04.mp3",
      "/poetry/audio-lines/poem_g4_099/05.mp3",
      "/poetry/audio-lines/poem_g4_099/06.mp3",
      "/poetry/audio-lines/poem_g4_099/07.mp3"
    ]
  },
  "poem_g4_038": {
    "icon": "/poetry/icons/poem_g4_038.png",
    "scenes": [
      "/poetry/scenes/poem_g4_038/01.webp",
      "/poetry/scenes/poem_g4_038/02.webp",
      "/poetry/scenes/poem_g4_038/03.webp",
      "/poetry/scenes/poem_g4_038/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_038.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_038/01.mp3",
      "/poetry/audio-lines/poem_g4_038/02.mp3",
      "/poetry/audio-lines/poem_g4_038/03.mp3",
      "/poetry/audio-lines/poem_g4_038/04.mp3"
    ]
  },
  "poem_g4_083": {
    "icon": "/poetry/icons/poem_g4_083.png",
    "scenes": [
      "/poetry/scenes/poem_g4_083/01.webp",
      "/poetry/scenes/poem_g4_083/02.webp",
      "/poetry/scenes/poem_g4_083/03.webp",
      "/poetry/scenes/poem_g4_083/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_083.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_083/01.mp3",
      "/poetry/audio-lines/poem_g4_083/02.mp3",
      "/poetry/audio-lines/poem_g4_083/03.mp3",
      "/poetry/audio-lines/poem_g4_083/04.mp3"
    ]
  },
  "poem_g4_022": {
    "icon": "/poetry/icons/poem_g4_022.png",
    "scenes": [
      "/poetry/scenes/poem_g4_022/01.webp",
      "/poetry/scenes/poem_g4_022/02.webp",
      "/poetry/scenes/poem_g4_022/03.webp",
      "/poetry/scenes/poem_g4_022/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_022.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_022/01.mp3",
      "/poetry/audio-lines/poem_g4_022/02.mp3",
      "/poetry/audio-lines/poem_g4_022/03.mp3",
      "/poetry/audio-lines/poem_g4_022/04.mp3"
    ]
  },
  "poem_g4_031": {
    "icon": "/poetry/icons/poem_g4_031.png",
    "scenes": [
      "/poetry/scenes/poem_g4_031/01.webp",
      "/poetry/scenes/poem_g4_031/02.webp",
      "/poetry/scenes/poem_g4_031/03.webp",
      "/poetry/scenes/poem_g4_031/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_031.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_031/01.mp3",
      "/poetry/audio-lines/poem_g4_031/02.mp3",
      "/poetry/audio-lines/poem_g4_031/03.mp3",
      "/poetry/audio-lines/poem_g4_031/04.mp3"
    ]
  },
  "poem_g4_029": {
    "icon": "/poetry/icons/poem_g4_029.png",
    "scenes": [
      "/poetry/scenes/poem_g4_029/01.webp",
      "/poetry/scenes/poem_g4_029/02.webp",
      "/poetry/scenes/poem_g4_029/03.webp",
      "/poetry/scenes/poem_g4_029/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_029.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_029/01.mp3",
      "/poetry/audio-lines/poem_g4_029/02.mp3",
      "/poetry/audio-lines/poem_g4_029/03.mp3",
      "/poetry/audio-lines/poem_g4_029/04.mp3"
    ]
  },
  "poem_g4_070": {
    "icon": "/poetry/icons/poem_g4_070.png",
    "scenes": [
      "/poetry/scenes/poem_g4_070/01.webp",
      "/poetry/scenes/poem_g4_070/02.webp",
      "/poetry/scenes/poem_g4_070/03.webp",
      "/poetry/scenes/poem_g4_070/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_070.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_070/01.mp3",
      "/poetry/audio-lines/poem_g4_070/02.mp3",
      "/poetry/audio-lines/poem_g4_070/03.mp3",
      "/poetry/audio-lines/poem_g4_070/04.mp3"
    ]
  },
  "poem_g4_111": {
    "icon": "/poetry/icons/poem_g4_111.png",
    "scenes": [
      "/poetry/scenes/poem_g4_111/01.webp",
      "/poetry/scenes/poem_g4_111/02.webp",
      "/poetry/scenes/poem_g4_111/03.webp",
      "/poetry/scenes/poem_g4_111/04.webp",
      "/poetry/scenes/poem_g4_111/05.webp",
      "/poetry/scenes/poem_g4_111/06.webp",
      "/poetry/scenes/poem_g4_111/07.webp",
      "/poetry/scenes/poem_g4_111/08.webp"
    ],
    "audio": "/poetry/audio/poem_g4_111.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_111/01.mp3",
      "/poetry/audio-lines/poem_g4_111/02.mp3",
      "/poetry/audio-lines/poem_g4_111/03.mp3",
      "/poetry/audio-lines/poem_g4_111/04.mp3",
      "/poetry/audio-lines/poem_g4_111/05.mp3",
      "/poetry/audio-lines/poem_g4_111/06.mp3",
      "/poetry/audio-lines/poem_g4_111/07.mp3",
      "/poetry/audio-lines/poem_g4_111/08.mp3"
    ]
  },
  "poem_g4_073": {
    "icon": "/poetry/icons/poem_g4_073.png",
    "scenes": [
      "/poetry/scenes/poem_g4_073/01.webp",
      "/poetry/scenes/poem_g4_073/02.webp",
      "/poetry/scenes/poem_g4_073/03.webp",
      "/poetry/scenes/poem_g4_073/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_073.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_073/01.mp3",
      "/poetry/audio-lines/poem_g4_073/02.mp3",
      "/poetry/audio-lines/poem_g4_073/03.mp3",
      "/poetry/audio-lines/poem_g4_073/04.mp3"
    ]
  },
  "poem_g4_041": {
    "icon": "/poetry/icons/poem_g4_041.png",
    "scenes": [
      "/poetry/scenes/poem_g4_041/01.webp",
      "/poetry/scenes/poem_g4_041/02.webp",
      "/poetry/scenes/poem_g4_041/03.webp",
      "/poetry/scenes/poem_g4_041/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_041.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_041/01.mp3",
      "/poetry/audio-lines/poem_g4_041/02.mp3",
      "/poetry/audio-lines/poem_g4_041/03.mp3",
      "/poetry/audio-lines/poem_g4_041/04.mp3"
    ]
  },
  "poem_g4_055": {
    "icon": "/poetry/icons/poem_g4_055.png",
    "scenes": [
      "/poetry/scenes/poem_g4_055/01.webp",
      "/poetry/scenes/poem_g4_055/02.webp",
      "/poetry/scenes/poem_g4_055/03.webp",
      "/poetry/scenes/poem_g4_055/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_055.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_055/01.mp3",
      "/poetry/audio-lines/poem_g4_055/02.mp3",
      "/poetry/audio-lines/poem_g4_055/03.mp3",
      "/poetry/audio-lines/poem_g4_055/04.mp3"
    ]
  },
  "poem_g4_098": {
    "icon": "/poetry/icons/poem_g4_098.png",
    "scenes": [
      "/poetry/scenes/poem_g4_098/01.webp",
      "/poetry/scenes/poem_g4_098/02.webp",
      "/poetry/scenes/poem_g4_098/03.webp",
      "/poetry/scenes/poem_g4_098/04.webp",
      "/poetry/scenes/poem_g4_098/05.webp"
    ],
    "audio": "/poetry/audio/poem_g4_098.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_098/01.mp3",
      "/poetry/audio-lines/poem_g4_098/02.mp3",
      "/poetry/audio-lines/poem_g4_098/03.mp3",
      "/poetry/audio-lines/poem_g4_098/04.mp3",
      "/poetry/audio-lines/poem_g4_098/05.mp3"
    ]
  },
  "poem_g4_051": {
    "icon": "/poetry/icons/poem_g4_051.png",
    "scenes": [
      "/poetry/scenes/poem_g4_051/01.webp",
      "/poetry/scenes/poem_g4_051/02.webp",
      "/poetry/scenes/poem_g4_051/03.webp",
      "/poetry/scenes/poem_g4_051/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_051.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_051/01.mp3",
      "/poetry/audio-lines/poem_g4_051/02.mp3",
      "/poetry/audio-lines/poem_g4_051/03.mp3",
      "/poetry/audio-lines/poem_g4_051/04.mp3"
    ]
  },
  "poem_g4_040": {
    "icon": "/poetry/icons/poem_g4_040.png",
    "scenes": [
      "/poetry/scenes/poem_g4_040/01.webp",
      "/poetry/scenes/poem_g4_040/02.webp",
      "/poetry/scenes/poem_g4_040/03.webp",
      "/poetry/scenes/poem_g4_040/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_040.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_040/01.mp3",
      "/poetry/audio-lines/poem_g4_040/02.mp3",
      "/poetry/audio-lines/poem_g4_040/03.mp3",
      "/poetry/audio-lines/poem_g4_040/04.mp3"
    ]
  },
  "poem_g4_013": {
    "icon": "/poetry/icons/poem_g4_013.png",
    "scenes": [
      "/poetry/scenes/poem_g4_013/01.webp",
      "/poetry/scenes/poem_g4_013/02.webp",
      "/poetry/scenes/poem_g4_013/03.webp",
      "/poetry/scenes/poem_g4_013/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_013.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_013/01.mp3",
      "/poetry/audio-lines/poem_g4_013/02.mp3",
      "/poetry/audio-lines/poem_g4_013/03.mp3",
      "/poetry/audio-lines/poem_g4_013/04.mp3"
    ]
  },
  "poem_g4_019": {
    "icon": "/poetry/icons/poem_g4_019.png",
    "scenes": [
      "/poetry/scenes/poem_g4_019/01.webp",
      "/poetry/scenes/poem_g4_019/02.webp",
      "/poetry/scenes/poem_g4_019/03.webp",
      "/poetry/scenes/poem_g4_019/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_019.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_019/01.mp3",
      "/poetry/audio-lines/poem_g4_019/02.mp3",
      "/poetry/audio-lines/poem_g4_019/03.mp3",
      "/poetry/audio-lines/poem_g4_019/04.mp3"
    ]
  },
  "poem_g4_058": {
    "icon": "/poetry/icons/poem_g4_058.png",
    "scenes": [
      "/poetry/scenes/poem_g4_058/01.webp",
      "/poetry/scenes/poem_g4_058/02.webp",
      "/poetry/scenes/poem_g4_058/03.webp",
      "/poetry/scenes/poem_g4_058/04.webp"
    ],
    "audio": "/poetry/audio/poem_g4_058.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_058/01.mp3",
      "/poetry/audio-lines/poem_g4_058/02.mp3",
      "/poetry/audio-lines/poem_g4_058/03.mp3",
      "/poetry/audio-lines/poem_g4_058/04.mp3"
    ]
  },
  "poem_g4_108": {
    "icon": "/poetry/icons/poem_g4_108.png",
    "scenes": [
      "/poetry/scenes/poem_g4_108/01.webp",
      "/poetry/scenes/poem_g4_108/02.webp",
      "/poetry/scenes/poem_g4_108/03.webp",
      "/poetry/scenes/poem_g4_108/04.webp",
      "/poetry/scenes/poem_g4_108/05.webp",
      "/poetry/scenes/poem_g4_108/06.webp",
      "/poetry/scenes/poem_g4_108/07.webp",
      "/poetry/scenes/poem_g4_108/08.webp"
    ],
    "audio": "/poetry/audio/poem_g4_108.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g4_108/01.mp3",
      "/poetry/audio-lines/poem_g4_108/02.mp3",
      "/poetry/audio-lines/poem_g4_108/03.mp3",
      "/poetry/audio-lines/poem_g4_108/04.mp3",
      "/poetry/audio-lines/poem_g4_108/05.mp3",
      "/poetry/audio-lines/poem_g4_108/06.mp3",
      "/poetry/audio-lines/poem_g4_108/07.mp3",
      "/poetry/audio-lines/poem_g4_108/08.mp3"
    ]
  },
  "poem_g5_068": {
    "icon": "/poetry/icons/poem_g5_068.png",
    "scenes": [
      "/poetry/scenes/poem_g5_068/01.webp",
      "/poetry/scenes/poem_g5_068/02.webp",
      "/poetry/scenes/poem_g5_068/03.webp",
      "/poetry/scenes/poem_g5_068/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_068.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_068/01.mp3",
      "/poetry/audio-lines/poem_g5_068/02.mp3",
      "/poetry/audio-lines/poem_g5_068/03.mp3",
      "/poetry/audio-lines/poem_g5_068/04.mp3"
    ]
  },
  "poem_g5_074": {
    "icon": "/poetry/icons/poem_g5_074.png",
    "scenes": [
      "/poetry/scenes/poem_g5_074/01.webp",
      "/poetry/scenes/poem_g5_074/02.webp",
      "/poetry/scenes/poem_g5_074/03.webp",
      "/poetry/scenes/poem_g5_074/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_074.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_074/01.mp3",
      "/poetry/audio-lines/poem_g5_074/02.mp3",
      "/poetry/audio-lines/poem_g5_074/03.mp3",
      "/poetry/audio-lines/poem_g5_074/04.mp3"
    ]
  },
  "poem_g5_049": {
    "icon": "/poetry/icons/poem_g5_049.png",
    "scenes": [
      "/poetry/scenes/poem_g5_049/01.webp",
      "/poetry/scenes/poem_g5_049/02.webp",
      "/poetry/scenes/poem_g5_049/03.webp",
      "/poetry/scenes/poem_g5_049/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_049.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_049/01.mp3",
      "/poetry/audio-lines/poem_g5_049/02.mp3",
      "/poetry/audio-lines/poem_g5_049/03.mp3",
      "/poetry/audio-lines/poem_g5_049/04.mp3"
    ]
  },
  "poem_g5_105": {
    "icon": "/poetry/icons/poem_g5_105.png",
    "scenes": [
      "/poetry/scenes/poem_g5_105/01.webp",
      "/poetry/scenes/poem_g5_105/02.webp",
      "/poetry/scenes/poem_g5_105/03.webp",
      "/poetry/scenes/poem_g5_105/04.webp",
      "/poetry/scenes/poem_g5_105/05.webp",
      "/poetry/scenes/poem_g5_105/06.webp",
      "/poetry/scenes/poem_g5_105/07.webp",
      "/poetry/scenes/poem_g5_105/08.webp"
    ],
    "audio": "/poetry/audio/poem_g5_105.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_105/01.mp3",
      "/poetry/audio-lines/poem_g5_105/02.mp3",
      "/poetry/audio-lines/poem_g5_105/03.mp3",
      "/poetry/audio-lines/poem_g5_105/04.mp3",
      "/poetry/audio-lines/poem_g5_105/05.mp3",
      "/poetry/audio-lines/poem_g5_105/06.mp3",
      "/poetry/audio-lines/poem_g5_105/07.mp3",
      "/poetry/audio-lines/poem_g5_105/08.mp3"
    ]
  },
  "poem_g5_100": {
    "icon": "/poetry/icons/poem_g5_100.png",
    "scenes": [
      "/poetry/scenes/poem_g5_100/01.webp",
      "/poetry/scenes/poem_g5_100/02.webp",
      "/poetry/scenes/poem_g5_100/03.webp",
      "/poetry/scenes/poem_g5_100/04.webp",
      "/poetry/scenes/poem_g5_100/05.webp",
      "/poetry/scenes/poem_g5_100/06.webp",
      "/poetry/scenes/poem_g5_100/07.webp",
      "/poetry/scenes/poem_g5_100/08.webp"
    ],
    "audio": "/poetry/audio/poem_g5_100.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_100/01.mp3",
      "/poetry/audio-lines/poem_g5_100/02.mp3",
      "/poetry/audio-lines/poem_g5_100/03.mp3",
      "/poetry/audio-lines/poem_g5_100/04.mp3",
      "/poetry/audio-lines/poem_g5_100/05.mp3",
      "/poetry/audio-lines/poem_g5_100/06.mp3",
      "/poetry/audio-lines/poem_g5_100/07.mp3",
      "/poetry/audio-lines/poem_g5_100/08.mp3"
    ]
  },
  "poem_g5_005": {
    "icon": "/poetry/icons/poem_g5_005.png",
    "scenes": [
      "/poetry/scenes/poem_g5_005/01.webp",
      "/poetry/scenes/poem_g5_005/02.webp",
      "/poetry/scenes/poem_g5_005/03.webp",
      "/poetry/scenes/poem_g5_005/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_005.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_005/01.mp3",
      "/poetry/audio-lines/poem_g5_005/02.mp3",
      "/poetry/audio-lines/poem_g5_005/03.mp3",
      "/poetry/audio-lines/poem_g5_005/04.mp3"
    ]
  },
  "poem_g5_001": {
    "icon": "/poetry/icons/poem_g5_001.png",
    "scenes": [
      "/poetry/scenes/poem_g5_001/01.webp",
      "/poetry/scenes/poem_g5_001/02.webp",
      "/poetry/scenes/poem_g5_001/03.webp",
      "/poetry/scenes/poem_g5_001/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_001.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_001/01.mp3",
      "/poetry/audio-lines/poem_g5_001/02.mp3",
      "/poetry/audio-lines/poem_g5_001/03.mp3",
      "/poetry/audio-lines/poem_g5_001/04.mp3"
    ]
  },
  "poem_g5_028": {
    "icon": "/poetry/icons/poem_g5_028.png",
    "scenes": [
      "/poetry/scenes/poem_g5_028/01.webp",
      "/poetry/scenes/poem_g5_028/02.webp",
      "/poetry/scenes/poem_g5_028/03.webp",
      "/poetry/scenes/poem_g5_028/04.webp",
      "/poetry/scenes/poem_g5_028/05.webp"
    ],
    "audio": "/poetry/audio/poem_g5_028.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_028/01.mp3",
      "/poetry/audio-lines/poem_g5_028/02.mp3",
      "/poetry/audio-lines/poem_g5_028/03.mp3",
      "/poetry/audio-lines/poem_g5_028/04.mp3",
      "/poetry/audio-lines/poem_g5_028/05.mp3"
    ]
  },
  "poem_g5_043": {
    "icon": "/poetry/icons/poem_g5_043.png",
    "scenes": [
      "/poetry/scenes/poem_g5_043/01.webp",
      "/poetry/scenes/poem_g5_043/02.webp",
      "/poetry/scenes/poem_g5_043/03.webp",
      "/poetry/scenes/poem_g5_043/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_043.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_043/01.mp3",
      "/poetry/audio-lines/poem_g5_043/02.mp3",
      "/poetry/audio-lines/poem_g5_043/03.mp3",
      "/poetry/audio-lines/poem_g5_043/04.mp3"
    ]
  },
  "poem_g5_071": {
    "icon": "/poetry/icons/poem_g5_071.png",
    "scenes": [
      "/poetry/scenes/poem_g5_071/01.webp",
      "/poetry/scenes/poem_g5_071/02.webp",
      "/poetry/scenes/poem_g5_071/03.webp",
      "/poetry/scenes/poem_g5_071/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_071.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_071/01.mp3",
      "/poetry/audio-lines/poem_g5_071/02.mp3",
      "/poetry/audio-lines/poem_g5_071/03.mp3",
      "/poetry/audio-lines/poem_g5_071/04.mp3"
    ]
  },
  "poem_g5_093": {
    "icon": "/poetry/icons/poem_g5_093.png",
    "scenes": [
      "/poetry/scenes/poem_g5_093/01.webp",
      "/poetry/scenes/poem_g5_093/02.webp",
      "/poetry/scenes/poem_g5_093/03.webp",
      "/poetry/scenes/poem_g5_093/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_093.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_093/01.mp3",
      "/poetry/audio-lines/poem_g5_093/02.mp3",
      "/poetry/audio-lines/poem_g5_093/03.mp3",
      "/poetry/audio-lines/poem_g5_093/04.mp3"
    ]
  },
  "poem_g5_037": {
    "icon": "/poetry/icons/poem_g5_037.png",
    "scenes": [
      "/poetry/scenes/poem_g5_037/01.webp",
      "/poetry/scenes/poem_g5_037/02.webp",
      "/poetry/scenes/poem_g5_037/03.webp",
      "/poetry/scenes/poem_g5_037/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_037.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_037/01.mp3",
      "/poetry/audio-lines/poem_g5_037/02.mp3",
      "/poetry/audio-lines/poem_g5_037/03.mp3",
      "/poetry/audio-lines/poem_g5_037/04.mp3"
    ]
  },
  "poem_g5_061": {
    "icon": "/poetry/icons/poem_g5_061.png",
    "scenes": [
      "/poetry/scenes/poem_g5_061/01.webp",
      "/poetry/scenes/poem_g5_061/02.webp",
      "/poetry/scenes/poem_g5_061/03.webp",
      "/poetry/scenes/poem_g5_061/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_061.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_061/01.mp3",
      "/poetry/audio-lines/poem_g5_061/02.mp3",
      "/poetry/audio-lines/poem_g5_061/03.mp3",
      "/poetry/audio-lines/poem_g5_061/04.mp3"
    ]
  },
  "poem_g5_035": {
    "icon": "/poetry/icons/poem_g5_035.png",
    "scenes": [
      "/poetry/scenes/poem_g5_035/01.webp",
      "/poetry/scenes/poem_g5_035/02.webp",
      "/poetry/scenes/poem_g5_035/03.webp",
      "/poetry/scenes/poem_g5_035/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_035.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_035/01.mp3",
      "/poetry/audio-lines/poem_g5_035/02.mp3",
      "/poetry/audio-lines/poem_g5_035/03.mp3",
      "/poetry/audio-lines/poem_g5_035/04.mp3"
    ]
  },
  "poem_g5_118": {
    "icon": "/poetry/icons/poem_g5_118.png",
    "scenes": [
      "/poetry/scenes/poem_g5_118/01.webp",
      "/poetry/scenes/poem_g5_118/02.webp",
      "/poetry/scenes/poem_g5_118/03.webp",
      "/poetry/scenes/poem_g5_118/04.webp",
      "/poetry/scenes/poem_g5_118/05.webp",
      "/poetry/scenes/poem_g5_118/06.webp",
      "/poetry/scenes/poem_g5_118/07.webp",
      "/poetry/scenes/poem_g5_118/08.webp"
    ],
    "audio": "/poetry/audio/poem_g5_118.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_118/01.mp3",
      "/poetry/audio-lines/poem_g5_118/02.mp3",
      "/poetry/audio-lines/poem_g5_118/03.mp3",
      "/poetry/audio-lines/poem_g5_118/04.mp3",
      "/poetry/audio-lines/poem_g5_118/05.mp3",
      "/poetry/audio-lines/poem_g5_118/06.mp3",
      "/poetry/audio-lines/poem_g5_118/07.mp3",
      "/poetry/audio-lines/poem_g5_118/08.mp3"
    ]
  },
  "poem_g5_063": {
    "icon": "/poetry/icons/poem_g5_063.png",
    "scenes": [
      "/poetry/scenes/poem_g5_063/01.webp",
      "/poetry/scenes/poem_g5_063/02.webp",
      "/poetry/scenes/poem_g5_063/03.webp",
      "/poetry/scenes/poem_g5_063/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_063.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_063/01.mp3",
      "/poetry/audio-lines/poem_g5_063/02.mp3",
      "/poetry/audio-lines/poem_g5_063/03.mp3",
      "/poetry/audio-lines/poem_g5_063/04.mp3"
    ]
  },
  "poem_g5_119": {
    "icon": "/poetry/icons/poem_g5_119.png",
    "scenes": [
      "/poetry/scenes/poem_g5_119/01.webp",
      "/poetry/scenes/poem_g5_119/02.webp",
      "/poetry/scenes/poem_g5_119/02.webp",
      "/poetry/scenes/poem_g5_119/02.webp",
      "/poetry/scenes/poem_g5_119/03.webp",
      "/poetry/scenes/poem_g5_119/03.webp",
      "/poetry/scenes/poem_g5_119/03.webp",
      "/poetry/scenes/poem_g5_119/04.webp",
      "/poetry/scenes/poem_g5_119/04.webp",
      "/poetry/scenes/poem_g5_119/04.webp",
      "/poetry/scenes/poem_g5_119/05.webp",
      "/poetry/scenes/poem_g5_119/06.webp",
      "/poetry/scenes/poem_g5_119/06.webp"
    ],
    "audio": "/poetry/audio/poem_g5_119.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_119/01.mp3",
      "/poetry/audio-lines/poem_g5_119/02.mp3",
      "/poetry/audio-lines/poem_g5_119/02.mp3",
      "/poetry/audio-lines/poem_g5_119/02.mp3",
      "/poetry/audio-lines/poem_g5_119/03.mp3",
      "/poetry/audio-lines/poem_g5_119/03.mp3",
      "/poetry/audio-lines/poem_g5_119/03.mp3",
      "/poetry/audio-lines/poem_g5_119/04.mp3",
      "/poetry/audio-lines/poem_g5_119/04.mp3",
      "/poetry/audio-lines/poem_g5_119/04.mp3",
      "/poetry/audio-lines/poem_g5_119/05.mp3",
      "/poetry/audio-lines/poem_g5_119/06.mp3",
      "/poetry/audio-lines/poem_g5_119/06.mp3"
    ]
  },
  "poem_g5_116": {
    "icon": "/poetry/icons/poem_g5_116.png",
    "scenes": [
      "/poetry/scenes/poem_g5_116/01.webp",
      "/poetry/scenes/poem_g5_116/01.webp",
      "/poetry/scenes/poem_g5_116/02.webp",
      "/poetry/scenes/poem_g5_116/02.webp",
      "/poetry/scenes/poem_g5_116/02.webp",
      "/poetry/scenes/poem_g5_116/03.webp",
      "/poetry/scenes/poem_g5_116/03.webp",
      "/poetry/scenes/poem_g5_116/04.webp",
      "/poetry/scenes/poem_g5_116/04.webp",
      "/poetry/scenes/poem_g5_116/05.webp",
      "/poetry/scenes/poem_g5_116/05.webp"
    ],
    "audio": "/poetry/audio/poem_g5_116.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_116/01.mp3",
      "/poetry/audio-lines/poem_g5_116/01.mp3",
      "/poetry/audio-lines/poem_g5_116/02.mp3",
      "/poetry/audio-lines/poem_g5_116/02.mp3",
      "/poetry/audio-lines/poem_g5_116/02.mp3",
      "/poetry/audio-lines/poem_g5_116/03.mp3",
      "/poetry/audio-lines/poem_g5_116/03.mp3",
      "/poetry/audio-lines/poem_g5_116/04.mp3",
      "/poetry/audio-lines/poem_g5_116/04.mp3",
      "/poetry/audio-lines/poem_g5_116/05.mp3",
      "/poetry/audio-lines/poem_g5_116/05.mp3"
    ]
  },
  "poem_g5_042": {
    "icon": "/poetry/icons/poem_g5_042.png",
    "scenes": [
      "/poetry/scenes/poem_g5_042/01.webp",
      "/poetry/scenes/poem_g5_042/02.webp",
      "/poetry/scenes/poem_g5_042/03.webp",
      "/poetry/scenes/poem_g5_042/04.webp"
    ],
    "audio": "/poetry/audio/poem_g5_042.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g5_042/01.mp3",
      "/poetry/audio-lines/poem_g5_042/02.mp3",
      "/poetry/audio-lines/poem_g5_042/03.mp3",
      "/poetry/audio-lines/poem_g5_042/04.mp3"
    ]
  },
  "poem_g6_057": {
    "icon": "/poetry/icons/poem_g6_057.png",
    "scenes": [
      "/poetry/scenes/poem_g6_057/01.webp",
      "/poetry/scenes/poem_g6_057/02.webp",
      "/poetry/scenes/poem_g6_057/03.webp",
      "/poetry/scenes/poem_g6_057/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_057.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_057/01.mp3",
      "/poetry/audio-lines/poem_g6_057/02.mp3",
      "/poetry/audio-lines/poem_g6_057/03.mp3",
      "/poetry/audio-lines/poem_g6_057/04.mp3"
    ]
  },
  "poem_g6_020": {
    "icon": "/poetry/icons/poem_g6_020.png",
    "scenes": [
      "/poetry/scenes/poem_g6_020/01.webp",
      "/poetry/scenes/poem_g6_020/02.webp",
      "/poetry/scenes/poem_g6_020/03.webp",
      "/poetry/scenes/poem_g6_020/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_020.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_020/01.mp3",
      "/poetry/audio-lines/poem_g6_020/02.mp3",
      "/poetry/audio-lines/poem_g6_020/03.mp3",
      "/poetry/audio-lines/poem_g6_020/04.mp3"
    ]
  },
  "poem_g6_117": {
    "icon": "/poetry/icons/poem_g6_117.png",
    "scenes": [
      "/poetry/scenes/poem_g6_117/01.webp",
      "/poetry/scenes/poem_g6_117/02.webp",
      "/poetry/scenes/poem_g6_117/03.webp",
      "/poetry/scenes/poem_g6_117/04.webp",
      "/poetry/scenes/poem_g6_117/05.webp",
      "/poetry/scenes/poem_g6_117/06.webp",
      "/poetry/scenes/poem_g6_117/07.webp",
      "/poetry/scenes/poem_g6_117/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_117.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_117/01.mp3",
      "/poetry/audio-lines/poem_g6_117/02.mp3",
      "/poetry/audio-lines/poem_g6_117/03.mp3",
      "/poetry/audio-lines/poem_g6_117/04.mp3",
      "/poetry/audio-lines/poem_g6_117/05.mp3",
      "/poetry/audio-lines/poem_g6_117/06.mp3",
      "/poetry/audio-lines/poem_g6_117/07.mp3",
      "/poetry/audio-lines/poem_g6_117/08.mp3"
    ]
  },
  "poem_g6_079": {
    "icon": "/poetry/icons/poem_g6_079.png",
    "scenes": [
      "/poetry/scenes/poem_g6_079/01.webp",
      "/poetry/scenes/poem_g6_079/02.webp",
      "/poetry/scenes/poem_g6_079/03.webp",
      "/poetry/scenes/poem_g6_079/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_079.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_079/01.mp3",
      "/poetry/audio-lines/poem_g6_079/02.mp3",
      "/poetry/audio-lines/poem_g6_079/03.mp3",
      "/poetry/audio-lines/poem_g6_079/04.mp3"
    ]
  },
  "poem_g6_050": {
    "icon": "/poetry/icons/poem_g6_050.png",
    "scenes": [
      "/poetry/scenes/poem_g6_050/01.webp",
      "/poetry/scenes/poem_g6_050/02.webp",
      "/poetry/scenes/poem_g6_050/03.webp",
      "/poetry/scenes/poem_g6_050/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_050.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_050/01.mp3",
      "/poetry/audio-lines/poem_g6_050/02.mp3",
      "/poetry/audio-lines/poem_g6_050/03.mp3",
      "/poetry/audio-lines/poem_g6_050/04.mp3"
    ]
  },
  "poem_g6_104": {
    "icon": "/poetry/icons/poem_g6_104.png",
    "scenes": [
      "/poetry/scenes/poem_g6_104/01.webp",
      "/poetry/scenes/poem_g6_104/02.webp",
      "/poetry/scenes/poem_g6_104/03.webp",
      "/poetry/scenes/poem_g6_104/04.webp",
      "/poetry/scenes/poem_g6_104/05.webp",
      "/poetry/scenes/poem_g6_104/06.webp",
      "/poetry/scenes/poem_g6_104/07.webp",
      "/poetry/scenes/poem_g6_104/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_104.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_104/01.mp3",
      "/poetry/audio-lines/poem_g6_104/02.mp3",
      "/poetry/audio-lines/poem_g6_104/03.mp3",
      "/poetry/audio-lines/poem_g6_104/04.mp3",
      "/poetry/audio-lines/poem_g6_104/05.mp3",
      "/poetry/audio-lines/poem_g6_104/06.mp3",
      "/poetry/audio-lines/poem_g6_104/07.mp3",
      "/poetry/audio-lines/poem_g6_104/08.mp3"
    ]
  },
  "poem_g6_034": {
    "icon": "/poetry/icons/poem_g6_034.png",
    "scenes": [
      "/poetry/scenes/poem_g6_034/01.webp",
      "/poetry/scenes/poem_g6_034/02.webp",
      "/poetry/scenes/poem_g6_034/03.webp",
      "/poetry/scenes/poem_g6_034/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_034.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_034/01.mp3",
      "/poetry/audio-lines/poem_g6_034/02.mp3",
      "/poetry/audio-lines/poem_g6_034/03.mp3",
      "/poetry/audio-lines/poem_g6_034/04.mp3"
    ]
  },
  "poem_g6_114": {
    "icon": "/poetry/icons/poem_g6_114.png",
    "scenes": [
      "/poetry/scenes/poem_g6_114/01.webp",
      "/poetry/scenes/poem_g6_114/02.webp",
      "/poetry/scenes/poem_g6_114/03.webp",
      "/poetry/scenes/poem_g6_114/04.webp",
      "/poetry/scenes/poem_g6_114/05.webp",
      "/poetry/scenes/poem_g6_114/06.webp",
      "/poetry/scenes/poem_g6_114/07.webp",
      "/poetry/scenes/poem_g6_114/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_114.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_114/01.mp3",
      "/poetry/audio-lines/poem_g6_114/02.mp3",
      "/poetry/audio-lines/poem_g6_114/03.mp3",
      "/poetry/audio-lines/poem_g6_114/04.mp3",
      "/poetry/audio-lines/poem_g6_114/05.mp3",
      "/poetry/audio-lines/poem_g6_114/06.mp3",
      "/poetry/audio-lines/poem_g6_114/07.mp3",
      "/poetry/audio-lines/poem_g6_114/08.mp3"
    ]
  },
  "poem_g6_069": {
    "icon": "/poetry/icons/poem_g6_069.png",
    "scenes": [
      "/poetry/scenes/poem_g6_069/01.webp",
      "/poetry/scenes/poem_g6_069/02.webp",
      "/poetry/scenes/poem_g6_069/03.webp",
      "/poetry/scenes/poem_g6_069/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_069.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_069/01.mp3",
      "/poetry/audio-lines/poem_g6_069/02.mp3",
      "/poetry/audio-lines/poem_g6_069/03.mp3",
      "/poetry/audio-lines/poem_g6_069/04.mp3"
    ]
  },
  "poem_g6_044": {
    "icon": "/poetry/icons/poem_g6_044.png",
    "scenes": [
      "/poetry/scenes/poem_g6_044/01.webp",
      "/poetry/scenes/poem_g6_044/02.webp",
      "/poetry/scenes/poem_g6_044/03.webp",
      "/poetry/scenes/poem_g6_044/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_044.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_044/01.mp3",
      "/poetry/audio-lines/poem_g6_044/02.mp3",
      "/poetry/audio-lines/poem_g6_044/03.mp3",
      "/poetry/audio-lines/poem_g6_044/04.mp3"
    ]
  },
  "poem_g6_054": {
    "icon": "/poetry/icons/poem_g6_054.png",
    "scenes": [
      "/poetry/scenes/poem_g6_054/01.webp",
      "/poetry/scenes/poem_g6_054/02.webp",
      "/poetry/scenes/poem_g6_054/03.webp",
      "/poetry/scenes/poem_g6_054/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_054.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_054/01.mp3",
      "/poetry/audio-lines/poem_g6_054/02.mp3",
      "/poetry/audio-lines/poem_g6_054/03.mp3",
      "/poetry/audio-lines/poem_g6_054/04.mp3"
    ]
  },
  "poem_g6_113": {
    "icon": "/poetry/icons/poem_g6_113.png",
    "scenes": [
      "/poetry/scenes/poem_g6_113/01.webp",
      "/poetry/scenes/poem_g6_113/02.webp",
      "/poetry/scenes/poem_g6_113/03.webp",
      "/poetry/scenes/poem_g6_113/04.webp",
      "/poetry/scenes/poem_g6_113/05.webp",
      "/poetry/scenes/poem_g6_113/06.webp",
      "/poetry/scenes/poem_g6_113/07.webp",
      "/poetry/scenes/poem_g6_113/08.webp",
      "/poetry/scenes/poem_g6_113/09.webp",
      "/poetry/scenes/poem_g6_113/10.webp"
    ],
    "audio": "/poetry/audio/poem_g6_113.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_113/01.mp3",
      "/poetry/audio-lines/poem_g6_113/02.mp3",
      "/poetry/audio-lines/poem_g6_113/03.mp3",
      "/poetry/audio-lines/poem_g6_113/04.mp3",
      "/poetry/audio-lines/poem_g6_113/05.mp3",
      "/poetry/audio-lines/poem_g6_113/06.mp3",
      "/poetry/audio-lines/poem_g6_113/07.mp3",
      "/poetry/audio-lines/poem_g6_113/08.mp3",
      "/poetry/audio-lines/poem_g6_113/09.mp3",
      "/poetry/audio-lines/poem_g6_113/10.mp3"
    ]
  },
  "poem_g6_047": {
    "icon": "/poetry/icons/poem_g6_047.png",
    "scenes": [
      "/poetry/scenes/poem_g6_047/01.webp",
      "/poetry/scenes/poem_g6_047/02.webp",
      "/poetry/scenes/poem_g6_047/03.webp",
      "/poetry/scenes/poem_g6_047/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_047.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_047/01.mp3",
      "/poetry/audio-lines/poem_g6_047/02.mp3",
      "/poetry/audio-lines/poem_g6_047/03.mp3",
      "/poetry/audio-lines/poem_g6_047/04.mp3"
    ]
  },
  "poem_g6_109": {
    "icon": "/poetry/icons/poem_g6_109.png",
    "scenes": [
      "/poetry/scenes/poem_g6_109/01.webp",
      "/poetry/scenes/poem_g6_109/02.webp",
      "/poetry/scenes/poem_g6_109/03.webp",
      "/poetry/scenes/poem_g6_109/04.webp",
      "/poetry/scenes/poem_g6_109/05.webp",
      "/poetry/scenes/poem_g6_109/06.webp",
      "/poetry/scenes/poem_g6_109/07.webp",
      "/poetry/scenes/poem_g6_109/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_109.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_109/01.mp3",
      "/poetry/audio-lines/poem_g6_109/02.mp3",
      "/poetry/audio-lines/poem_g6_109/03.mp3",
      "/poetry/audio-lines/poem_g6_109/04.mp3",
      "/poetry/audio-lines/poem_g6_109/05.mp3",
      "/poetry/audio-lines/poem_g6_109/06.mp3",
      "/poetry/audio-lines/poem_g6_109/07.mp3",
      "/poetry/audio-lines/poem_g6_109/08.mp3"
    ]
  },
  "poem_g6_014": {
    "icon": "/poetry/icons/poem_g6_014.png",
    "scenes": [
      "/poetry/scenes/poem_g6_014/01.webp",
      "/poetry/scenes/poem_g6_014/02.webp",
      "/poetry/scenes/poem_g6_014/03.webp",
      "/poetry/scenes/poem_g6_014/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_014.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_014/01.mp3",
      "/poetry/audio-lines/poem_g6_014/02.mp3",
      "/poetry/audio-lines/poem_g6_014/03.mp3",
      "/poetry/audio-lines/poem_g6_014/04.mp3"
    ]
  },
  "poem_g6_067": {
    "icon": "/poetry/icons/poem_g6_067.png",
    "scenes": [
      "/poetry/scenes/poem_g6_067/01.webp",
      "/poetry/scenes/poem_g6_067/02.webp",
      "/poetry/scenes/poem_g6_067/03.webp",
      "/poetry/scenes/poem_g6_067/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_067.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_067/01.mp3",
      "/poetry/audio-lines/poem_g6_067/02.mp3",
      "/poetry/audio-lines/poem_g6_067/03.mp3",
      "/poetry/audio-lines/poem_g6_067/04.mp3"
    ]
  },
  "poem_g6_097": {
    "icon": "/poetry/icons/poem_g6_097.png",
    "scenes": [
      "/poetry/scenes/poem_g6_097/01.webp",
      "/poetry/scenes/poem_g6_097/02.webp",
      "/poetry/scenes/poem_g6_097/03.webp",
      "/poetry/scenes/poem_g6_097/04.webp",
      "/poetry/scenes/poem_g6_097/05.webp",
      "/poetry/scenes/poem_g6_097/06.webp",
      "/poetry/scenes/poem_g6_097/07.webp",
      "/poetry/scenes/poem_g6_097/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_097.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_097/01.mp3",
      "/poetry/audio-lines/poem_g6_097/02.mp3",
      "/poetry/audio-lines/poem_g6_097/03.mp3",
      "/poetry/audio-lines/poem_g6_097/04.mp3",
      null,
      null,
      null,
      null
    ]
  },
  "poem_g6_115": {
    "icon": "/poetry/icons/poem_g6_115.png",
    "scenes": [
      "/poetry/scenes/poem_g6_115/01.webp",
      "/poetry/scenes/poem_g6_115/02.webp",
      "/poetry/scenes/poem_g6_115/03.webp",
      "/poetry/scenes/poem_g6_115/04.webp",
      "/poetry/scenes/poem_g6_115/05.webp",
      "/poetry/scenes/poem_g6_115/06.webp",
      "/poetry/scenes/poem_g6_115/07.webp",
      "/poetry/scenes/poem_g6_115/08.webp",
      "/poetry/scenes/poem_g6_115/09.webp",
      "/poetry/scenes/poem_g6_115/10.webp"
    ],
    "audio": "/poetry/audio/poem_g6_115.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_115/01.mp3",
      "/poetry/audio-lines/poem_g6_115/02.mp3",
      "/poetry/audio-lines/poem_g6_115/03.mp3",
      "/poetry/audio-lines/poem_g6_115/04.mp3",
      "/poetry/audio-lines/poem_g6_115/05.mp3",
      "/poetry/audio-lines/poem_g6_115/06.mp3",
      "/poetry/audio-lines/poem_g6_115/07.mp3",
      "/poetry/audio-lines/poem_g6_115/08.mp3",
      "/poetry/audio-lines/poem_g6_115/09.mp3",
      "/poetry/audio-lines/poem_g6_115/10.mp3"
    ]
  },
  "poem_g6_066": {
    "icon": "/poetry/icons/poem_g6_066.png",
    "scenes": [
      "/poetry/scenes/poem_g6_066/01.webp",
      "/poetry/scenes/poem_g6_066/02.webp",
      "/poetry/scenes/poem_g6_066/03.webp",
      "/poetry/scenes/poem_g6_066/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_066.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_066/01.mp3",
      "/poetry/audio-lines/poem_g6_066/02.mp3",
      "/poetry/audio-lines/poem_g6_066/03.mp3",
      "/poetry/audio-lines/poem_g6_066/04.mp3"
    ]
  },
  "poem_g6_060": {
    "icon": "/poetry/icons/poem_g6_060.png",
    "scenes": [
      "/poetry/scenes/poem_g6_060/01.webp",
      "/poetry/scenes/poem_g6_060/02.webp",
      "/poetry/scenes/poem_g6_060/03.webp",
      "/poetry/scenes/poem_g6_060/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_060.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_060/01.mp3",
      "/poetry/audio-lines/poem_g6_060/02.mp3",
      "/poetry/audio-lines/poem_g6_060/03.mp3",
      "/poetry/audio-lines/poem_g6_060/04.mp3"
    ]
  },
  "poem_g6_089": {
    "icon": "/poetry/icons/poem_g6_089.png",
    "scenes": [
      "/poetry/scenes/poem_g6_089/01.webp",
      "/poetry/scenes/poem_g6_089/02.webp",
      "/poetry/scenes/poem_g6_089/03.webp",
      "/poetry/scenes/poem_g6_089/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_089.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_089/01.mp3",
      "/poetry/audio-lines/poem_g6_089/02.mp3",
      "/poetry/audio-lines/poem_g6_089/03.mp3",
      "/poetry/audio-lines/poem_g6_089/04.mp3"
    ]
  },
  "poem_g6_009": {
    "icon": "/poetry/icons/poem_g6_009.png",
    "scenes": [
      "/poetry/scenes/poem_g6_009/01.webp",
      "/poetry/scenes/poem_g6_009/02.webp",
      "/poetry/scenes/poem_g6_009/03.webp",
      "/poetry/scenes/poem_g6_009/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_009.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_009/01.mp3",
      "/poetry/audio-lines/poem_g6_009/02.mp3",
      "/poetry/audio-lines/poem_g6_009/03.mp3",
      "/poetry/audio-lines/poem_g6_009/04.mp3"
    ]
  },
  "poem_g6_087": {
    "icon": "/poetry/icons/poem_g6_087.png",
    "scenes": [
      "/poetry/scenes/poem_g6_087/01.webp",
      "/poetry/scenes/poem_g6_087/02.webp",
      "/poetry/scenes/poem_g6_087/03.webp",
      "/poetry/scenes/poem_g6_087/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_087.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_087/01.mp3",
      "/poetry/audio-lines/poem_g6_087/02.mp3",
      "/poetry/audio-lines/poem_g6_087/03.mp3",
      "/poetry/audio-lines/poem_g6_087/04.mp3"
    ]
  },
  "poem_g6_110": {
    "icon": "/poetry/icons/poem_g6_110.png",
    "scenes": [
      "/poetry/scenes/poem_g6_110/01.webp",
      "/poetry/scenes/poem_g6_110/02.webp",
      "/poetry/scenes/poem_g6_110/03.webp",
      "/poetry/scenes/poem_g6_110/04.webp",
      "/poetry/scenes/poem_g6_110/05.webp",
      "/poetry/scenes/poem_g6_110/06.webp",
      "/poetry/scenes/poem_g6_110/07.webp",
      "/poetry/scenes/poem_g6_110/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_110.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_110/01.mp3",
      "/poetry/audio-lines/poem_g6_110/02.mp3",
      "/poetry/audio-lines/poem_g6_110/03.mp3",
      "/poetry/audio-lines/poem_g6_110/04.mp3",
      "/poetry/audio-lines/poem_g6_110/05.mp3",
      "/poetry/audio-lines/poem_g6_110/06.mp3",
      "/poetry/audio-lines/poem_g6_110/07.mp3",
      "/poetry/audio-lines/poem_g6_110/08.mp3"
    ]
  },
  "poem_g6_072": {
    "icon": "/poetry/icons/poem_g6_072.png",
    "scenes": [
      "/poetry/scenes/poem_g6_072/01.webp",
      "/poetry/scenes/poem_g6_072/02.webp",
      "/poetry/scenes/poem_g6_072/03.webp",
      "/poetry/scenes/poem_g6_072/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_072.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_072/01.mp3",
      "/poetry/audio-lines/poem_g6_072/02.mp3",
      "/poetry/audio-lines/poem_g6_072/03.mp3",
      "/poetry/audio-lines/poem_g6_072/04.mp3"
    ]
  },
  "poem_g6_107": {
    "icon": "/poetry/icons/poem_g6_107.png",
    "scenes": [
      "/poetry/scenes/poem_g6_107/01.webp",
      "/poetry/scenes/poem_g6_107/02.webp",
      "/poetry/scenes/poem_g6_107/03.webp",
      "/poetry/scenes/poem_g6_107/04.webp",
      "/poetry/scenes/poem_g6_107/05.webp",
      "/poetry/scenes/poem_g6_107/06.webp",
      "/poetry/scenes/poem_g6_107/07.webp",
      "/poetry/scenes/poem_g6_107/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_107.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_107/01.mp3",
      "/poetry/audio-lines/poem_g6_107/02.mp3",
      "/poetry/audio-lines/poem_g6_107/03.mp3",
      "/poetry/audio-lines/poem_g6_107/04.mp3",
      "/poetry/audio-lines/poem_g6_107/05.mp3",
      "/poetry/audio-lines/poem_g6_107/06.mp3",
      "/poetry/audio-lines/poem_g6_107/07.mp3",
      "/poetry/audio-lines/poem_g6_107/08.mp3"
    ]
  },
  "poem_g6_106": {
    "icon": "/poetry/icons/poem_g6_106.png",
    "scenes": [
      "/poetry/scenes/poem_g6_106/01.webp",
      "/poetry/scenes/poem_g6_106/02.webp",
      "/poetry/scenes/poem_g6_106/03.webp",
      "/poetry/scenes/poem_g6_106/04.webp",
      "/poetry/scenes/poem_g6_106/05.webp",
      "/poetry/scenes/poem_g6_106/06.webp"
    ],
    "audio": "/poetry/audio/poem_g6_106.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_106/01.mp3",
      "/poetry/audio-lines/poem_g6_106/02.mp3",
      "/poetry/audio-lines/poem_g6_106/03.mp3",
      "/poetry/audio-lines/poem_g6_106/04.mp3",
      "/poetry/audio-lines/poem_g6_106/05.mp3",
      "/poetry/audio-lines/poem_g6_106/06.mp3"
    ]
  },
  "poem_g6_102": {
    "icon": "/poetry/icons/poem_g6_102.png",
    "scenes": [
      "/poetry/scenes/poem_g6_102/01.webp",
      "/poetry/scenes/poem_g6_102/02.webp",
      "/poetry/scenes/poem_g6_102/03.webp",
      "/poetry/scenes/poem_g6_102/04.webp",
      "/poetry/scenes/poem_g6_102/05.webp",
      "/poetry/scenes/poem_g6_102/06.webp",
      "/poetry/scenes/poem_g6_102/07.webp",
      "/poetry/scenes/poem_g6_102/08.webp"
    ],
    "audio": "/poetry/audio/poem_g6_102.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_g6_102/01.mp3",
      "/poetry/audio-lines/poem_g6_102/02.mp3",
      "/poetry/audio-lines/poem_g6_102/03.mp3",
      "/poetry/audio-lines/poem_g6_102/04.mp3",
      "/poetry/audio-lines/poem_g6_102/05.mp3",
      "/poetry/audio-lines/poem_g6_102/06.mp3",
      "/poetry/audio-lines/poem_g6_102/07.mp3",
      "/poetry/audio-lines/poem_g6_102/08.mp3"
    ]
  },
  "poem_g6_229": {
    "icon": "/poetry/icons/poem_g6_229.png",
    "scenes": [
      "/poetry/scenes/poem_g6_229/01.webp",
      "/poetry/scenes/poem_g6_229/02.webp",
      "/poetry/scenes/poem_g6_229/03.webp",
      "/poetry/scenes/poem_g6_229/04.webp"
    ],
    "audio": "/poetry/audio/poem_g6_229.mp3"
  }
}
