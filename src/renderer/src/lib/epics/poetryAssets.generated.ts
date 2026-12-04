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
  },
  "poem_m1_135": {
    "icon": "/poetry/icons/poem_m1_135.png",
    "scenes": [
      "/poetry/scenes/poem_m1_135/01.webp",
      "/poetry/scenes/poem_m1_135/02.webp",
      "/poetry/scenes/poem_m1_135/03.webp",
      "/poetry/scenes/poem_m1_135/04.webp",
      "/poetry/scenes/poem_m1_135/05.webp"
    ],
    "audio": "/poetry/audio/poem_m1_135.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_135/01.mp3",
      "/poetry/audio-lines/poem_m1_135/02.mp3",
      "/poetry/audio-lines/poem_m1_135/03.mp3",
      "/poetry/audio-lines/poem_m1_135/04.mp3",
      "/poetry/audio-lines/poem_m1_135/05.mp3"
    ]
  },
  "poem_m1_138": {
    "icon": "/poetry/icons/poem_m1_138.png",
    "scenes": [
      "/poetry/scenes/poem_m1_138/01.webp",
      "/poetry/scenes/poem_m1_138/02.webp",
      "/poetry/scenes/poem_m1_138/03.webp",
      "/poetry/scenes/poem_m1_138/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_138.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_138/01.mp3",
      "/poetry/audio-lines/poem_m1_138/02.mp3",
      "/poetry/audio-lines/poem_m1_138/03.mp3",
      "/poetry/audio-lines/poem_m1_138/04.mp3"
    ]
  },
  "poem_m1_147": {
    "icon": "/poetry/icons/poem_m1_147.png",
    "scenes": [
      "/poetry/scenes/poem_m1_147/01.webp",
      "/poetry/scenes/poem_m1_147/02.webp",
      "/poetry/scenes/poem_m1_147/03.webp",
      "/poetry/scenes/poem_m1_147/04.webp",
      "/poetry/scenes/poem_m1_147/05.webp",
      "/poetry/scenes/poem_m1_147/06.webp",
      "/poetry/scenes/poem_m1_147/07.webp",
      "/poetry/scenes/poem_m1_147/08.webp"
    ],
    "audio": "/poetry/audio/poem_m1_147.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_147/01.mp3",
      "/poetry/audio-lines/poem_m1_147/02.mp3",
      "/poetry/audio-lines/poem_m1_147/03.mp3",
      "/poetry/audio-lines/poem_m1_147/04.mp3",
      "/poetry/audio-lines/poem_m1_147/05.mp3",
      "/poetry/audio-lines/poem_m1_147/06.mp3",
      "/poetry/audio-lines/poem_m1_147/07.mp3",
      "/poetry/audio-lines/poem_m1_147/08.mp3"
    ]
  },
  "poem_m1_174": {
    "icon": "/poetry/icons/poem_m1_174.png",
    "scenes": [
      "/poetry/scenes/poem_m1_174/01.webp",
      "/poetry/scenes/poem_m1_174/02.webp",
      "/poetry/scenes/poem_m1_174/03.webp",
      "/poetry/scenes/poem_m1_174/04.webp",
      "/poetry/scenes/poem_m1_174/05.webp",
      "/poetry/scenes/poem_m1_174/06.webp",
      "/poetry/scenes/poem_m1_174/07.webp",
      "/poetry/scenes/poem_m1_174/08.webp",
      "/poetry/scenes/poem_m1_174/09.webp",
      "/poetry/scenes/poem_m1_174/10.webp",
      "/poetry/scenes/poem_m1_174/11.webp",
      "/poetry/scenes/poem_m1_174/12.webp",
      "/poetry/scenes/poem_m1_174/13.webp",
      "/poetry/scenes/poem_m1_174/14.webp"
    ],
    "audio": "/poetry/audio/poem_m1_174.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_174/01.mp3",
      "/poetry/audio-lines/poem_m1_174/02.mp3",
      "/poetry/audio-lines/poem_m1_174/03.mp3",
      "/poetry/audio-lines/poem_m1_174/04.mp3",
      "/poetry/audio-lines/poem_m1_174/05.mp3",
      "/poetry/audio-lines/poem_m1_174/06.mp3",
      "/poetry/audio-lines/poem_m1_174/07.mp3",
      "/poetry/audio-lines/poem_m1_174/08.mp3",
      "/poetry/audio-lines/poem_m1_174/09.mp3",
      "/poetry/audio-lines/poem_m1_174/10.mp3",
      "/poetry/audio-lines/poem_m1_174/11.mp3",
      "/poetry/audio-lines/poem_m1_174/12.mp3",
      "/poetry/audio-lines/poem_m1_174/13.mp3",
      "/poetry/audio-lines/poem_m1_174/14.mp3"
    ]
  },
  "poem_m1_194": {
    "icon": "/poetry/icons/poem_m1_194.png",
    "scenes": [
      "/poetry/scenes/poem_m1_194/01.webp",
      "/poetry/scenes/poem_m1_194/02.webp",
      "/poetry/scenes/poem_m1_194/03.webp",
      "/poetry/scenes/poem_m1_194/04.webp",
      "/poetry/scenes/poem_m1_194/04.webp",
      "/poetry/scenes/poem_m1_194/05.webp",
      "/poetry/scenes/poem_m1_194/05.webp",
      "/poetry/scenes/poem_m1_194/06.webp",
      "/poetry/scenes/poem_m1_194/06.webp",
      "/poetry/scenes/poem_m1_194/07.webp",
      "/poetry/scenes/poem_m1_194/08.webp",
      "/poetry/scenes/poem_m1_194/09.webp"
    ],
    "audio": "/poetry/audio/poem_m1_194.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_194/01.mp3",
      "/poetry/audio-lines/poem_m1_194/02.mp3",
      "/poetry/audio-lines/poem_m1_194/03.mp3",
      "/poetry/audio-lines/poem_m1_194/04.mp3",
      "/poetry/audio-lines/poem_m1_194/04.mp3",
      "/poetry/audio-lines/poem_m1_194/05.mp3",
      "/poetry/audio-lines/poem_m1_194/05.mp3",
      "/poetry/audio-lines/poem_m1_194/06.mp3",
      "/poetry/audio-lines/poem_m1_194/06.mp3",
      "/poetry/audio-lines/poem_m1_194/07.mp3",
      "/poetry/audio-lines/poem_m1_194/08.mp3",
      "/poetry/audio-lines/poem_m1_194/09.mp3"
    ]
  },
  "poem_m1_126": {
    "icon": "/poetry/icons/poem_m1_126.png",
    "scenes": [
      "/poetry/scenes/poem_m1_126/01.webp",
      "/poetry/scenes/poem_m1_126/02.webp",
      "/poetry/scenes/poem_m1_126/03.webp",
      "/poetry/scenes/poem_m1_126/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_126.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_126/01.mp3",
      "/poetry/audio-lines/poem_m1_126/02.mp3",
      "/poetry/audio-lines/poem_m1_126/03.mp3",
      "/poetry/audio-lines/poem_m1_126/04.mp3"
    ]
  },
  "poem_m1_131": {
    "icon": "/poetry/icons/poem_m1_131.png",
    "scenes": [
      "/poetry/scenes/poem_m1_131/01.webp",
      "/poetry/scenes/poem_m1_131/02.webp",
      "/poetry/scenes/poem_m1_131/03.webp",
      "/poetry/scenes/poem_m1_131/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_131.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_131/01.mp3",
      "/poetry/audio-lines/poem_m1_131/02.mp3",
      "/poetry/audio-lines/poem_m1_131/03.mp3",
      "/poetry/audio-lines/poem_m1_131/04.mp3"
    ]
  },
  "poem_m1_120": {
    "icon": "/poetry/icons/poem_m1_120.png",
    "scenes": [
      "/poetry/scenes/poem_m1_120/01.webp",
      "/poetry/scenes/poem_m1_120/02.webp",
      "/poetry/scenes/poem_m1_120/03.webp",
      "/poetry/scenes/poem_m1_120/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_120.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_120/01.mp3",
      "/poetry/audio-lines/poem_m1_120/02.mp3",
      "/poetry/audio-lines/poem_m1_120/03.mp3",
      "/poetry/audio-lines/poem_m1_120/04.mp3"
    ]
  },
  "poem_m1_139": {
    "icon": "/poetry/icons/poem_m1_139.png",
    "scenes": [
      "/poetry/scenes/poem_m1_139/01.webp",
      "/poetry/scenes/poem_m1_139/02.webp",
      "/poetry/scenes/poem_m1_139/03.webp",
      "/poetry/scenes/poem_m1_139/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_139.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_139/01.mp3",
      "/poetry/audio-lines/poem_m1_139/02.mp3",
      "/poetry/audio-lines/poem_m1_139/03.mp3",
      "/poetry/audio-lines/poem_m1_139/04.mp3"
    ]
  },
  "poem_m1_133": {
    "icon": "/poetry/icons/poem_m1_133.png",
    "scenes": [
      "/poetry/scenes/poem_m1_133/01.webp",
      "/poetry/scenes/poem_m1_133/02.webp",
      "/poetry/scenes/poem_m1_133/03.webp",
      "/poetry/scenes/poem_m1_133/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_133.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_133/01.mp3",
      "/poetry/audio-lines/poem_m1_133/02.mp3",
      "/poetry/audio-lines/poem_m1_133/03.mp3",
      "/poetry/audio-lines/poem_m1_133/04.mp3"
    ]
  },
  "poem_m1_140": {
    "icon": "/poetry/icons/poem_m1_140.png",
    "scenes": [
      "/poetry/scenes/poem_m1_140/01.webp",
      "/poetry/scenes/poem_m1_140/02.webp",
      "/poetry/scenes/poem_m1_140/03.webp",
      "/poetry/scenes/poem_m1_140/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_140.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_140/01.mp3",
      "/poetry/audio-lines/poem_m1_140/02.mp3",
      "/poetry/audio-lines/poem_m1_140/03.mp3",
      "/poetry/audio-lines/poem_m1_140/04.mp3"
    ]
  },
  "poem_m1_134": {
    "icon": "/poetry/icons/poem_m1_134.png",
    "scenes": [
      "/poetry/scenes/poem_m1_134/01.webp",
      "/poetry/scenes/poem_m1_134/02.webp",
      "/poetry/scenes/poem_m1_134/03.webp",
      "/poetry/scenes/poem_m1_134/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_134.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_134/01.mp3",
      "/poetry/audio-lines/poem_m1_134/02.mp3",
      "/poetry/audio-lines/poem_m1_134/03.mp3",
      "/poetry/audio-lines/poem_m1_134/04.mp3"
    ]
  },
  "poem_m1_136": {
    "icon": "/poetry/icons/poem_m1_136.png",
    "scenes": [
      "/poetry/scenes/poem_m1_136/01.webp",
      "/poetry/scenes/poem_m1_136/02.webp",
      "/poetry/scenes/poem_m1_136/03.webp",
      "/poetry/scenes/poem_m1_136/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_136.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_136/01.mp3",
      "/poetry/audio-lines/poem_m1_136/02.mp3",
      "/poetry/audio-lines/poem_m1_136/03.mp3",
      "/poetry/audio-lines/poem_m1_136/04.mp3"
    ]
  },
  "poem_m1_122": {
    "icon": "/poetry/icons/poem_m1_122.png",
    "scenes": [
      "/poetry/scenes/poem_m1_122/01.webp",
      "/poetry/scenes/poem_m1_122/02.webp",
      "/poetry/scenes/poem_m1_122/03.webp",
      "/poetry/scenes/poem_m1_122/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_122.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_122/01.mp3",
      "/poetry/audio-lines/poem_m1_122/02.mp3",
      "/poetry/audio-lines/poem_m1_122/03.mp3",
      "/poetry/audio-lines/poem_m1_122/04.mp3"
    ]
  },
  "poem_m1_125": {
    "icon": "/poetry/icons/poem_m1_125.png",
    "scenes": [
      "/poetry/scenes/poem_m1_125/01.webp",
      "/poetry/scenes/poem_m1_125/02.webp",
      "/poetry/scenes/poem_m1_125/03.webp",
      "/poetry/scenes/poem_m1_125/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_125.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_125/01.mp3",
      "/poetry/audio-lines/poem_m1_125/02.mp3",
      "/poetry/audio-lines/poem_m1_125/03.mp3",
      "/poetry/audio-lines/poem_m1_125/04.mp3"
    ]
  },
  "poem_m1_183": {
    "icon": "/poetry/icons/poem_m1_183.png",
    "scenes": [
      "/poetry/scenes/poem_m1_183/01.webp",
      "/poetry/scenes/poem_m1_183/02.webp",
      "/poetry/scenes/poem_m1_183/03.webp",
      "/poetry/scenes/poem_m1_183/04.webp",
      "/poetry/scenes/poem_m1_183/05.webp",
      "/poetry/scenes/poem_m1_183/06.webp",
      "/poetry/scenes/poem_m1_183/07.webp",
      "/poetry/scenes/poem_m1_183/08.webp"
    ],
    "audio": "/poetry/audio/poem_m1_183.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_183/01.mp3",
      "/poetry/audio-lines/poem_m1_183/02.mp3",
      "/poetry/audio-lines/poem_m1_183/03.mp3",
      "/poetry/audio-lines/poem_m1_183/04.mp3",
      "/poetry/audio-lines/poem_m1_183/05.mp3",
      "/poetry/audio-lines/poem_m1_183/06.mp3",
      "/poetry/audio-lines/poem_m1_183/07.mp3",
      "/poetry/audio-lines/poem_m1_183/08.mp3"
    ]
  },
  "poem_m1_129": {
    "icon": "/poetry/icons/poem_m1_129.png",
    "scenes": [
      "/poetry/scenes/poem_m1_129/01.webp",
      "/poetry/scenes/poem_m1_129/02.webp",
      "/poetry/scenes/poem_m1_129/03.webp",
      "/poetry/scenes/poem_m1_129/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_129.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_129/01.mp3",
      "/poetry/audio-lines/poem_m1_129/02.mp3",
      "/poetry/audio-lines/poem_m1_129/03.mp3",
      "/poetry/audio-lines/poem_m1_129/04.mp3"
    ]
  },
  "poem_m1_230": {
    "icon": "/poetry/icons/poem_m1_230.png",
    "scenes": [
      "/poetry/scenes/poem_m1_230/01.webp",
      "/poetry/scenes/poem_m1_230/02.webp",
      "/poetry/scenes/poem_m1_230/03.webp",
      "/poetry/scenes/poem_m1_230/04.webp",
      "/poetry/scenes/poem_m1_230/05.webp",
      "/poetry/scenes/poem_m1_230/06.webp",
      "/poetry/scenes/poem_m1_230/07.webp",
      "/poetry/scenes/poem_m1_230/08.webp",
      "/poetry/scenes/poem_m1_230/09.webp",
      "/poetry/scenes/poem_m1_230/10.webp",
      "/poetry/scenes/poem_m1_230/11.webp",
      "/poetry/scenes/poem_m1_230/12.webp",
      "/poetry/scenes/poem_m1_230/13.webp",
      "/poetry/scenes/poem_m1_230/14.webp",
      "/poetry/scenes/poem_m1_230/15.webp",
      "/poetry/scenes/poem_m1_230/16.webp",
      "/poetry/scenes/poem_m1_230/17.webp",
      "/poetry/scenes/poem_m1_230/18.webp",
      "/poetry/scenes/poem_m1_230/19.webp",
      "/poetry/scenes/poem_m1_230/20.webp",
      "/poetry/scenes/poem_m1_230/21.webp",
      "/poetry/scenes/poem_m1_230/22.webp",
      "/poetry/scenes/poem_m1_230/23.webp",
      "/poetry/scenes/poem_m1_230/24.webp",
      "/poetry/scenes/poem_m1_230/25.webp",
      "/poetry/scenes/poem_m1_230/26.webp",
      "/poetry/scenes/poem_m1_230/27.webp",
      "/poetry/scenes/poem_m1_230/28.webp",
      "/poetry/scenes/poem_m1_230/29.webp",
      "/poetry/scenes/poem_m1_230/30.webp",
      "/poetry/scenes/poem_m1_230/31.webp",
      "/poetry/scenes/poem_m1_230/32.webp",
      "/poetry/scenes/poem_m1_230/33.webp",
      "/poetry/scenes/poem_m1_230/34.webp",
      "/poetry/scenes/poem_m1_230/35.webp",
      "/poetry/scenes/poem_m1_230/36.webp",
      "/poetry/scenes/poem_m1_230/37.webp",
      "/poetry/scenes/poem_m1_230/38.webp",
      "/poetry/scenes/poem_m1_230/39.webp",
      "/poetry/scenes/poem_m1_230/40.webp",
      "/poetry/scenes/poem_m1_230/41.webp",
      "/poetry/scenes/poem_m1_230/42.webp",
      "/poetry/scenes/poem_m1_230/43.webp",
      "/poetry/scenes/poem_m1_230/44.webp",
      "/poetry/scenes/poem_m1_230/45.webp",
      "/poetry/scenes/poem_m1_230/46.webp",
      "/poetry/scenes/poem_m1_230/47.webp",
      "/poetry/scenes/poem_m1_230/48.webp",
      "/poetry/scenes/poem_m1_230/49.webp",
      "/poetry/scenes/poem_m1_230/50.webp",
      "/poetry/scenes/poem_m1_230/51.webp",
      "/poetry/scenes/poem_m1_230/52.webp",
      "/poetry/scenes/poem_m1_230/53.webp",
      "/poetry/scenes/poem_m1_230/54.webp",
      "/poetry/scenes/poem_m1_230/55.webp",
      "/poetry/scenes/poem_m1_230/56.webp",
      "/poetry/scenes/poem_m1_230/57.webp",
      "/poetry/scenes/poem_m1_230/58.webp",
      "/poetry/scenes/poem_m1_230/59.webp",
      "/poetry/scenes/poem_m1_230/60.webp",
      "/poetry/scenes/poem_m1_230/61.webp",
      "/poetry/scenes/poem_m1_230/62.webp"
    ],
    "audio": "/poetry/audio/poem_m1_230.mp3"
  },
  "poem_m1_121": {
    "icon": "/poetry/icons/poem_m1_121.png",
    "scenes": [
      "/poetry/scenes/poem_m1_121/01.webp",
      "/poetry/scenes/poem_m1_121/02.webp",
      "/poetry/scenes/poem_m1_121/03.webp",
      "/poetry/scenes/poem_m1_121/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_121.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_121/01.mp3",
      "/poetry/audio-lines/poem_m1_121/02.mp3",
      "/poetry/audio-lines/poem_m1_121/03.mp3",
      "/poetry/audio-lines/poem_m1_121/04.mp3"
    ]
  },
  "poem_m1_124": {
    "icon": "/poetry/icons/poem_m1_124.png",
    "scenes": [
      "/poetry/scenes/poem_m1_124/01.webp",
      "/poetry/scenes/poem_m1_124/02.webp",
      "/poetry/scenes/poem_m1_124/03.webp",
      "/poetry/scenes/poem_m1_124/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_124.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_124/01.mp3",
      "/poetry/audio-lines/poem_m1_124/02.mp3",
      "/poetry/audio-lines/poem_m1_124/03.mp3",
      "/poetry/audio-lines/poem_m1_124/04.mp3"
    ]
  },
  "poem_m1_127": {
    "icon": "/poetry/icons/poem_m1_127.png",
    "scenes": [
      "/poetry/scenes/poem_m1_127/01.webp",
      "/poetry/scenes/poem_m1_127/02.webp",
      "/poetry/scenes/poem_m1_127/03.webp",
      "/poetry/scenes/poem_m1_127/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_127.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_127/01.mp3",
      "/poetry/audio-lines/poem_m1_127/02.mp3",
      "/poetry/audio-lines/poem_m1_127/03.mp3",
      "/poetry/audio-lines/poem_m1_127/04.mp3"
    ]
  },
  "poem_m1_137": {
    "icon": "/poetry/icons/poem_m1_137.png",
    "scenes": [
      "/poetry/scenes/poem_m1_137/01.webp",
      "/poetry/scenes/poem_m1_137/02.webp",
      "/poetry/scenes/poem_m1_137/03.webp",
      "/poetry/scenes/poem_m1_137/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_137.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_137/01.mp3",
      "/poetry/audio-lines/poem_m1_137/02.mp3",
      "/poetry/audio-lines/poem_m1_137/03.mp3",
      "/poetry/audio-lines/poem_m1_137/04.mp3"
    ]
  },
  "poem_m1_132": {
    "icon": "/poetry/icons/poem_m1_132.png",
    "scenes": [
      "/poetry/scenes/poem_m1_132/01.webp",
      "/poetry/scenes/poem_m1_132/02.webp",
      "/poetry/scenes/poem_m1_132/03.webp",
      "/poetry/scenes/poem_m1_132/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_132.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_132/01.mp3",
      "/poetry/audio-lines/poem_m1_132/02.mp3",
      "/poetry/audio-lines/poem_m1_132/03.mp3",
      "/poetry/audio-lines/poem_m1_132/04.mp3"
    ]
  },
  "poem_m1_130": {
    "icon": "/poetry/icons/poem_m1_130.png",
    "scenes": [
      "/poetry/scenes/poem_m1_130/01.webp",
      "/poetry/scenes/poem_m1_130/02.webp",
      "/poetry/scenes/poem_m1_130/03.webp",
      "/poetry/scenes/poem_m1_130/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_130.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_130/01.mp3",
      "/poetry/audio-lines/poem_m1_130/02.mp3",
      "/poetry/audio-lines/poem_m1_130/03.mp3",
      "/poetry/audio-lines/poem_m1_130/04.mp3"
    ]
  },
  "poem_m1_128": {
    "icon": "/poetry/icons/poem_m1_128.png",
    "scenes": [
      "/poetry/scenes/poem_m1_128/01.webp",
      "/poetry/scenes/poem_m1_128/02.webp",
      "/poetry/scenes/poem_m1_128/03.webp",
      "/poetry/scenes/poem_m1_128/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_128.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_128/01.mp3",
      "/poetry/audio-lines/poem_m1_128/02.mp3",
      "/poetry/audio-lines/poem_m1_128/03.mp3",
      "/poetry/audio-lines/poem_m1_128/04.mp3"
    ]
  },
  "poem_m1_141": {
    "icon": "/poetry/icons/poem_m1_141.png",
    "scenes": [
      "/poetry/scenes/poem_m1_141/01.webp",
      "/poetry/scenes/poem_m1_141/02.webp",
      "/poetry/scenes/poem_m1_141/03.webp",
      "/poetry/scenes/poem_m1_141/04.webp"
    ],
    "audio": "/poetry/audio/poem_m1_141.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m1_141/01.mp3",
      "/poetry/audio-lines/poem_m1_141/02.mp3",
      "/poetry/audio-lines/poem_m1_141/03.mp3",
      "/poetry/audio-lines/poem_m1_141/04.mp3"
    ]
  },
  "poem_m2_159": {
    "icon": "/poetry/icons/poem_m2_159.png",
    "scenes": [
      "/poetry/scenes/poem_m2_159/01.webp",
      "/poetry/scenes/poem_m2_159/02.webp",
      "/poetry/scenes/poem_m2_159/03.webp",
      "/poetry/scenes/poem_m2_159/04.webp",
      "/poetry/scenes/poem_m2_159/05.webp",
      "/poetry/scenes/poem_m2_159/06.webp",
      "/poetry/scenes/poem_m2_159/07.webp",
      "/poetry/scenes/poem_m2_159/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_159.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_159/01.mp3",
      "/poetry/audio-lines/poem_m2_159/02.mp3",
      "/poetry/audio-lines/poem_m2_159/03.mp3",
      "/poetry/audio-lines/poem_m2_159/04.mp3",
      "/poetry/audio-lines/poem_m2_159/05.mp3",
      "/poetry/audio-lines/poem_m2_159/06.mp3",
      "/poetry/audio-lines/poem_m2_159/07.mp3",
      "/poetry/audio-lines/poem_m2_159/08.mp3"
    ]
  },
  "poem_m2_177": {
    "icon": "/poetry/icons/poem_m2_177.png",
    "scenes": [
      "/poetry/scenes/poem_m2_177/01.webp",
      "/poetry/scenes/poem_m2_177/02.webp",
      "/poetry/scenes/poem_m2_177/03.webp",
      "/poetry/scenes/poem_m2_177/04.webp",
      "/poetry/scenes/poem_m2_177/05.webp",
      "/poetry/scenes/poem_m2_177/06.webp",
      "/poetry/scenes/poem_m2_177/07.webp",
      "/poetry/scenes/poem_m2_177/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_177.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_177/01.mp3",
      "/poetry/audio-lines/poem_m2_177/02.mp3",
      "/poetry/audio-lines/poem_m2_177/03.mp3",
      "/poetry/audio-lines/poem_m2_177/04.mp3",
      "/poetry/audio-lines/poem_m2_177/05.mp3",
      "/poetry/audio-lines/poem_m2_177/06.mp3",
      "/poetry/audio-lines/poem_m2_177/07.mp3",
      "/poetry/audio-lines/poem_m2_177/08.mp3"
    ]
  },
  "poem_m2_152": {
    "icon": "/poetry/icons/poem_m2_152.png",
    "scenes": [
      "/poetry/scenes/poem_m2_152/01.webp",
      "/poetry/scenes/poem_m2_152/02.webp",
      "/poetry/scenes/poem_m2_152/03.webp",
      "/poetry/scenes/poem_m2_152/04.webp",
      "/poetry/scenes/poem_m2_152/05.webp",
      "/poetry/scenes/poem_m2_152/06.webp",
      "/poetry/scenes/poem_m2_152/07.webp",
      "/poetry/scenes/poem_m2_152/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_152.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_152/01.mp3",
      "/poetry/audio-lines/poem_m2_152/02.mp3",
      "/poetry/audio-lines/poem_m2_152/03.mp3",
      "/poetry/audio-lines/poem_m2_152/04.mp3",
      "/poetry/audio-lines/poem_m2_152/05.mp3",
      "/poetry/audio-lines/poem_m2_152/06.mp3",
      "/poetry/audio-lines/poem_m2_152/07.mp3",
      "/poetry/audio-lines/poem_m2_152/08.mp3"
    ]
  },
  "poem_m2_148": {
    "icon": "/poetry/icons/poem_m2_148.png",
    "scenes": [
      "/poetry/scenes/poem_m2_148/01.webp",
      "/poetry/scenes/poem_m2_148/02.webp",
      "/poetry/scenes/poem_m2_148/03.webp",
      "/poetry/scenes/poem_m2_148/04.webp",
      "/poetry/scenes/poem_m2_148/05.webp",
      "/poetry/scenes/poem_m2_148/06.webp",
      "/poetry/scenes/poem_m2_148/07.webp",
      "/poetry/scenes/poem_m2_148/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_148.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_148/01.mp3",
      "/poetry/audio-lines/poem_m2_148/02.mp3",
      "/poetry/audio-lines/poem_m2_148/03.mp3",
      "/poetry/audio-lines/poem_m2_148/04.mp3",
      "/poetry/audio-lines/poem_m2_148/05.mp3",
      "/poetry/audio-lines/poem_m2_148/06.mp3",
      "/poetry/audio-lines/poem_m2_148/07.mp3",
      "/poetry/audio-lines/poem_m2_148/08.mp3"
    ]
  },
  "poem_m2_179": {
    "icon": "/poetry/icons/poem_m2_179.png",
    "scenes": [
      "/poetry/scenes/poem_m2_179/01.webp",
      "/poetry/scenes/poem_m2_179/02.webp",
      "/poetry/scenes/poem_m2_179/03.webp",
      "/poetry/scenes/poem_m2_179/04.webp",
      "/poetry/scenes/poem_m2_179/05.webp",
      "/poetry/scenes/poem_m2_179/06.webp",
      "/poetry/scenes/poem_m2_179/07.webp",
      "/poetry/scenes/poem_m2_179/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_179.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_179/01.mp3",
      "/poetry/audio-lines/poem_m2_179/02.mp3",
      "/poetry/audio-lines/poem_m2_179/03.mp3",
      "/poetry/audio-lines/poem_m2_179/04.mp3",
      "/poetry/audio-lines/poem_m2_179/05.mp3",
      "/poetry/audio-lines/poem_m2_179/06.mp3",
      "/poetry/audio-lines/poem_m2_179/07.mp3",
      "/poetry/audio-lines/poem_m2_179/08.mp3"
    ]
  },
  "poem_m2_172": {
    "icon": "/poetry/icons/poem_m2_172.png",
    "scenes": [
      "/poetry/scenes/poem_m2_172/01.webp",
      "/poetry/scenes/poem_m2_172/02.webp",
      "/poetry/scenes/poem_m2_172/03.webp",
      "/poetry/scenes/poem_m2_172/04.webp",
      "/poetry/scenes/poem_m2_172/05.webp",
      "/poetry/scenes/poem_m2_172/06.webp",
      "/poetry/scenes/poem_m2_172/07.webp",
      "/poetry/scenes/poem_m2_172/08.webp",
      "/poetry/scenes/poem_m2_172/09.webp",
      "/poetry/scenes/poem_m2_172/10.webp"
    ],
    "audio": "/poetry/audio/poem_m2_172.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_172/01.mp3",
      "/poetry/audio-lines/poem_m2_172/02.mp3",
      "/poetry/audio-lines/poem_m2_172/03.mp3",
      "/poetry/audio-lines/poem_m2_172/04.mp3",
      "/poetry/audio-lines/poem_m2_172/05.mp3",
      "/poetry/audio-lines/poem_m2_172/06.mp3",
      "/poetry/audio-lines/poem_m2_172/07.mp3",
      "/poetry/audio-lines/poem_m2_172/08.mp3",
      "/poetry/audio-lines/poem_m2_172/09.mp3",
      "/poetry/audio-lines/poem_m2_172/10.mp3"
    ]
  },
  "poem_m2_146": {
    "icon": "/poetry/icons/poem_m2_146.png",
    "scenes": [
      "/poetry/scenes/poem_m2_146/01.webp",
      "/poetry/scenes/poem_m2_146/02.webp",
      "/poetry/scenes/poem_m2_146/03.webp",
      "/poetry/scenes/poem_m2_146/04.webp",
      "/poetry/scenes/poem_m2_146/05.webp",
      "/poetry/scenes/poem_m2_146/06.webp",
      "/poetry/scenes/poem_m2_146/07.webp",
      "/poetry/scenes/poem_m2_146/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_146.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_146/01.mp3",
      "/poetry/audio-lines/poem_m2_146/02.mp3",
      "/poetry/audio-lines/poem_m2_146/03.mp3",
      "/poetry/audio-lines/poem_m2_146/04.mp3",
      "/poetry/audio-lines/poem_m2_146/05.mp3",
      "/poetry/audio-lines/poem_m2_146/06.mp3",
      "/poetry/audio-lines/poem_m2_146/07.mp3",
      "/poetry/audio-lines/poem_m2_146/08.mp3"
    ]
  },
  "poem_m2_182": {
    "icon": "/poetry/icons/poem_m2_182.png",
    "scenes": [
      "/poetry/scenes/poem_m2_182/01.webp",
      "/poetry/scenes/poem_m2_182/02.webp",
      "/poetry/scenes/poem_m2_182/03.webp",
      "/poetry/scenes/poem_m2_182/04.webp",
      "/poetry/scenes/poem_m2_182/05.webp",
      "/poetry/scenes/poem_m2_182/06.webp",
      "/poetry/scenes/poem_m2_182/07.webp",
      "/poetry/scenes/poem_m2_182/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_182.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_182/01.mp3",
      "/poetry/audio-lines/poem_m2_182/02.mp3",
      "/poetry/audio-lines/poem_m2_182/03.mp3",
      "/poetry/audio-lines/poem_m2_182/04.mp3",
      "/poetry/audio-lines/poem_m2_182/05.mp3",
      "/poetry/audio-lines/poem_m2_182/06.mp3",
      "/poetry/audio-lines/poem_m2_182/07.mp3",
      "/poetry/audio-lines/poem_m2_182/08.mp3"
    ]
  },
  "poem_m2_123": {
    "icon": "/poetry/icons/poem_m2_123.png",
    "scenes": [
      "/poetry/scenes/poem_m2_123/01.webp",
      "/poetry/scenes/poem_m2_123/02.webp",
      "/poetry/scenes/poem_m2_123/03.webp",
      "/poetry/scenes/poem_m2_123/04.webp"
    ],
    "audio": "/poetry/audio/poem_m2_123.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_123/01.mp3",
      "/poetry/audio-lines/poem_m2_123/02.mp3",
      "/poetry/audio-lines/poem_m2_123/03.mp3",
      "/poetry/audio-lines/poem_m2_123/04.mp3"
    ]
  },
  "poem_m2_190": {
    "icon": "/poetry/icons/poem_m2_190.png",
    "scenes": [
      "/poetry/scenes/poem_m2_190/01.webp",
      "/poetry/scenes/poem_m2_190/02.webp",
      "/poetry/scenes/poem_m2_190/03.webp",
      "/poetry/scenes/poem_m2_190/04.webp",
      "/poetry/scenes/poem_m2_190/05.webp",
      "/poetry/scenes/poem_m2_190/06.webp",
      "/poetry/scenes/poem_m2_190/07.webp",
      "/poetry/scenes/poem_m2_190/08.webp",
      "/poetry/scenes/poem_m2_190/09.webp",
      "/poetry/scenes/poem_m2_190/10.webp"
    ],
    "audio": "/poetry/audio/poem_m2_190.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_190/01.mp3",
      "/poetry/audio-lines/poem_m2_190/02.mp3",
      "/poetry/audio-lines/poem_m2_190/03.mp3",
      "/poetry/audio-lines/poem_m2_190/04.mp3",
      "/poetry/audio-lines/poem_m2_190/05.mp3",
      "/poetry/audio-lines/poem_m2_190/06.mp3",
      "/poetry/audio-lines/poem_m2_190/07.mp3",
      "/poetry/audio-lines/poem_m2_190/08.mp3",
      "/poetry/audio-lines/poem_m2_190/09.mp3",
      "/poetry/audio-lines/poem_m2_190/10.mp3"
    ]
  },
  "poem_m2_192": {
    "icon": "/poetry/icons/poem_m2_192.png",
    "scenes": [
      "/poetry/scenes/poem_m2_192/01.webp",
      "/poetry/scenes/poem_m2_192/02.webp",
      "/poetry/scenes/poem_m2_192/03.webp",
      "/poetry/scenes/poem_m2_192/04.webp",
      "/poetry/scenes/poem_m2_192/05.webp",
      "/poetry/scenes/poem_m2_192/06.webp",
      "/poetry/scenes/poem_m2_192/07.webp",
      "/poetry/scenes/poem_m2_192/08.webp",
      "/poetry/scenes/poem_m2_192/09.webp",
      "/poetry/scenes/poem_m2_192/10.webp",
      "/poetry/scenes/poem_m2_192/11.webp",
      "/poetry/scenes/poem_m2_192/12.webp",
      "/poetry/scenes/poem_m2_192/13.webp",
      "/poetry/scenes/poem_m2_192/14.webp",
      "/poetry/scenes/poem_m2_192/15.webp"
    ],
    "audio": "/poetry/audio/poem_m2_192.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_192/01.mp3",
      "/poetry/audio-lines/poem_m2_192/02.mp3",
      "/poetry/audio-lines/poem_m2_192/03.mp3",
      "/poetry/audio-lines/poem_m2_192/04.mp3",
      "/poetry/audio-lines/poem_m2_192/05.mp3",
      "/poetry/audio-lines/poem_m2_192/06.mp3",
      "/poetry/audio-lines/poem_m2_192/07.mp3",
      "/poetry/audio-lines/poem_m2_192/08.mp3",
      "/poetry/audio-lines/poem_m2_192/09.mp3",
      "/poetry/audio-lines/poem_m2_192/10.mp3",
      "/poetry/audio-lines/poem_m2_192/11.mp3",
      "/poetry/audio-lines/poem_m2_192/12.mp3",
      "/poetry/audio-lines/poem_m2_192/13.mp3",
      "/poetry/audio-lines/poem_m2_192/14.mp3",
      "/poetry/audio-lines/poem_m2_192/15.mp3"
    ]
  },
  "poem_m2_156": {
    "icon": "/poetry/icons/poem_m2_156.png",
    "scenes": [
      "/poetry/scenes/poem_m2_156/01.webp",
      "/poetry/scenes/poem_m2_156/02.webp",
      "/poetry/scenes/poem_m2_156/03.webp",
      "/poetry/scenes/poem_m2_156/04.webp",
      "/poetry/scenes/poem_m2_156/05.webp",
      "/poetry/scenes/poem_m2_156/06.webp",
      "/poetry/scenes/poem_m2_156/07.webp",
      "/poetry/scenes/poem_m2_156/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_156.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_156/01.mp3",
      "/poetry/audio-lines/poem_m2_156/02.mp3",
      "/poetry/audio-lines/poem_m2_156/03.mp3",
      "/poetry/audio-lines/poem_m2_156/04.mp3",
      "/poetry/audio-lines/poem_m2_156/05.mp3",
      "/poetry/audio-lines/poem_m2_156/06.mp3",
      "/poetry/audio-lines/poem_m2_156/07.mp3",
      "/poetry/audio-lines/poem_m2_156/08.mp3"
    ]
  },
  "poem_m2_175": {
    "icon": "/poetry/icons/poem_m2_175.png",
    "scenes": [
      "/poetry/scenes/poem_m2_175/01.webp",
      "/poetry/scenes/poem_m2_175/02.webp",
      "/poetry/scenes/poem_m2_175/03.webp",
      "/poetry/scenes/poem_m2_175/04.webp",
      "/poetry/scenes/poem_m2_175/05.webp",
      "/poetry/scenes/poem_m2_175/06.webp",
      "/poetry/scenes/poem_m2_175/07.webp",
      "/poetry/scenes/poem_m2_175/08.webp",
      "/poetry/scenes/poem_m2_175/09.webp",
      "/poetry/scenes/poem_m2_175/10.webp",
      "/poetry/scenes/poem_m2_175/11.webp",
      "/poetry/scenes/poem_m2_175/12.webp",
      "/poetry/scenes/poem_m2_175/13.webp",
      "/poetry/scenes/poem_m2_175/14.webp"
    ],
    "audio": "/poetry/audio/poem_m2_175.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_175/01.mp3",
      "/poetry/audio-lines/poem_m2_175/02.mp3",
      "/poetry/audio-lines/poem_m2_175/03.mp3",
      "/poetry/audio-lines/poem_m2_175/04.mp3",
      "/poetry/audio-lines/poem_m2_175/05.mp3",
      "/poetry/audio-lines/poem_m2_175/06.mp3",
      "/poetry/audio-lines/poem_m2_175/07.mp3",
      "/poetry/audio-lines/poem_m2_175/08.mp3",
      "/poetry/audio-lines/poem_m2_175/09.mp3",
      "/poetry/audio-lines/poem_m2_175/10.mp3",
      "/poetry/audio-lines/poem_m2_175/11.mp3",
      "/poetry/audio-lines/poem_m2_175/12.mp3",
      "/poetry/audio-lines/poem_m2_175/13.mp3",
      "/poetry/audio-lines/poem_m2_175/14.mp3"
    ]
  },
  "poem_m2_161": {
    "icon": "/poetry/icons/poem_m2_161.png",
    "scenes": [
      "/poetry/scenes/poem_m2_161/01.webp",
      "/poetry/scenes/poem_m2_161/02.webp",
      "/poetry/scenes/poem_m2_161/03.webp",
      "/poetry/scenes/poem_m2_161/04.webp",
      "/poetry/scenes/poem_m2_161/05.webp",
      "/poetry/scenes/poem_m2_161/06.webp",
      "/poetry/scenes/poem_m2_161/07.webp",
      "/poetry/scenes/poem_m2_161/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_161.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_161/01.mp3",
      "/poetry/audio-lines/poem_m2_161/02.mp3",
      "/poetry/audio-lines/poem_m2_161/03.mp3",
      "/poetry/audio-lines/poem_m2_161/04.mp3",
      "/poetry/audio-lines/poem_m2_161/05.mp3",
      "/poetry/audio-lines/poem_m2_161/06.mp3",
      "/poetry/audio-lines/poem_m2_161/07.mp3",
      "/poetry/audio-lines/poem_m2_161/08.mp3"
    ]
  },
  "poem_m2_149": {
    "icon": "/poetry/icons/poem_m2_149.png",
    "scenes": [
      "/poetry/scenes/poem_m2_149/01.webp",
      "/poetry/scenes/poem_m2_149/02.webp",
      "/poetry/scenes/poem_m2_149/03.webp",
      "/poetry/scenes/poem_m2_149/04.webp",
      "/poetry/scenes/poem_m2_149/05.webp",
      "/poetry/scenes/poem_m2_149/06.webp",
      "/poetry/scenes/poem_m2_149/07.webp",
      "/poetry/scenes/poem_m2_149/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_149.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_149/01.mp3",
      "/poetry/audio-lines/poem_m2_149/02.mp3",
      "/poetry/audio-lines/poem_m2_149/03.mp3",
      "/poetry/audio-lines/poem_m2_149/04.mp3",
      "/poetry/audio-lines/poem_m2_149/05.mp3",
      "/poetry/audio-lines/poem_m2_149/06.mp3",
      "/poetry/audio-lines/poem_m2_149/07.mp3",
      "/poetry/audio-lines/poem_m2_149/08.mp3"
    ]
  },
  "poem_m2_163": {
    "icon": "/poetry/icons/poem_m2_163.png",
    "scenes": [
      "/poetry/scenes/poem_m2_163/01.webp",
      "/poetry/scenes/poem_m2_163/02.webp",
      "/poetry/scenes/poem_m2_163/03.webp",
      "/poetry/scenes/poem_m2_163/04.webp",
      "/poetry/scenes/poem_m2_163/05.webp",
      "/poetry/scenes/poem_m2_163/06.webp"
    ],
    "audio": "/poetry/audio/poem_m2_163.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_163/01.mp3",
      "/poetry/audio-lines/poem_m2_163/02.mp3",
      "/poetry/audio-lines/poem_m2_163/03.mp3",
      "/poetry/audio-lines/poem_m2_163/04.mp3",
      "/poetry/audio-lines/poem_m2_163/05.mp3",
      "/poetry/audio-lines/poem_m2_163/06.mp3"
    ]
  },
  "poem_m2_166": {
    "icon": "/poetry/icons/poem_m2_166.png",
    "scenes": [
      "/poetry/scenes/poem_m2_166/01.webp",
      "/poetry/scenes/poem_m2_166/02.webp",
      "/poetry/scenes/poem_m2_166/03.webp",
      "/poetry/scenes/poem_m2_166/04.webp",
      "/poetry/scenes/poem_m2_166/05.webp",
      "/poetry/scenes/poem_m2_166/06.webp",
      "/poetry/scenes/poem_m2_166/07.webp",
      "/poetry/scenes/poem_m2_166/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_166.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_166/01.mp3",
      "/poetry/audio-lines/poem_m2_166/02.mp3",
      "/poetry/audio-lines/poem_m2_166/03.mp3",
      "/poetry/audio-lines/poem_m2_166/04.mp3",
      "/poetry/audio-lines/poem_m2_166/05.mp3",
      "/poetry/audio-lines/poem_m2_166/06.mp3",
      "/poetry/audio-lines/poem_m2_166/07.mp3",
      "/poetry/audio-lines/poem_m2_166/08.mp3"
    ]
  },
  "poem_m2_144": {
    "icon": "/poetry/icons/poem_m2_144.png",
    "scenes": [
      "/poetry/scenes/poem_m2_144/01.webp",
      "/poetry/scenes/poem_m2_144/02.webp",
      "/poetry/scenes/poem_m2_144/03.webp",
      "/poetry/scenes/poem_m2_144/04.webp",
      "/poetry/scenes/poem_m2_144/05.webp",
      "/poetry/scenes/poem_m2_144/06.webp",
      "/poetry/scenes/poem_m2_144/07.webp"
    ],
    "audio": "/poetry/audio/poem_m2_144.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_144/01.mp3",
      "/poetry/audio-lines/poem_m2_144/02.mp3",
      "/poetry/audio-lines/poem_m2_144/03.mp3",
      "/poetry/audio-lines/poem_m2_144/04.mp3",
      "/poetry/audio-lines/poem_m2_144/05.mp3",
      "/poetry/audio-lines/poem_m2_144/06.mp3",
      "/poetry/audio-lines/poem_m2_144/07.mp3"
    ]
  },
  "poem_m2_231": {
    "icon": "/poetry/icons/poem_m2_231.png",
    "scenes": [
      "/poetry/scenes/poem_m2_231/01.webp",
      "/poetry/scenes/poem_m2_231/02.webp",
      "/poetry/scenes/poem_m2_231/03.webp",
      "/poetry/scenes/poem_m2_231/04.webp",
      "/poetry/scenes/poem_m2_231/05.webp",
      "/poetry/scenes/poem_m2_231/06.webp",
      "/poetry/scenes/poem_m2_231/07.webp",
      "/poetry/scenes/poem_m2_231/08.webp",
      "/poetry/scenes/poem_m2_231/09.webp",
      "/poetry/scenes/poem_m2_231/10.webp",
      "/poetry/scenes/poem_m2_231/11.webp",
      "/poetry/scenes/poem_m2_231/12.webp",
      "/poetry/scenes/poem_m2_231/13.webp",
      "/poetry/scenes/poem_m2_231/14.webp",
      "/poetry/scenes/poem_m2_231/15.webp",
      "/poetry/scenes/poem_m2_231/16.webp",
      "/poetry/scenes/poem_m2_231/17.webp",
      "/poetry/scenes/poem_m2_231/18.webp",
      "/poetry/scenes/poem_m2_231/19.webp",
      "/poetry/scenes/poem_m2_231/20.webp"
    ],
    "audio": "/poetry/audio/poem_m2_231.mp3"
  },
  "poem_m2_232": {
    "icon": "/poetry/icons/poem_m2_232.png",
    "scenes": [
      "/poetry/scenes/poem_m2_232/01.webp",
      "/poetry/scenes/poem_m2_232/02.webp",
      "/poetry/scenes/poem_m2_232/03.webp",
      "/poetry/scenes/poem_m2_232/04.webp",
      "/poetry/scenes/poem_m2_232/05.webp",
      "/poetry/scenes/poem_m2_232/06.webp",
      "/poetry/scenes/poem_m2_232/07.webp",
      "/poetry/scenes/poem_m2_232/08.webp",
      "/poetry/scenes/poem_m2_232/09.webp",
      "/poetry/scenes/poem_m2_232/10.webp",
      "/poetry/scenes/poem_m2_232/11.webp",
      "/poetry/scenes/poem_m2_232/12.webp",
      "/poetry/scenes/poem_m2_232/13.webp",
      "/poetry/scenes/poem_m2_232/14.webp",
      "/poetry/scenes/poem_m2_232/15.webp",
      "/poetry/scenes/poem_m2_232/16.webp",
      "/poetry/scenes/poem_m2_232/17.webp",
      "/poetry/scenes/poem_m2_232/18.webp",
      "/poetry/scenes/poem_m2_232/19.webp",
      "/poetry/scenes/poem_m2_232/20.webp",
      "/poetry/scenes/poem_m2_232/21.webp",
      "/poetry/scenes/poem_m2_232/22.webp",
      "/poetry/scenes/poem_m2_232/23.webp",
      "/poetry/scenes/poem_m2_232/24.webp"
    ],
    "audio": "/poetry/audio/poem_m2_232.mp3"
  },
  "poem_m2_233": {
    "icon": "/poetry/icons/poem_m2_233.png",
    "scenes": [
      "/poetry/scenes/poem_m2_233/01.webp",
      "/poetry/scenes/poem_m2_233/02.webp",
      "/poetry/scenes/poem_m2_233/03.webp",
      "/poetry/scenes/poem_m2_233/04.webp",
      "/poetry/scenes/poem_m2_233/05.webp",
      "/poetry/scenes/poem_m2_233/06.webp",
      "/poetry/scenes/poem_m2_233/07.webp",
      "/poetry/scenes/poem_m2_233/08.webp",
      "/poetry/scenes/poem_m2_233/09.webp",
      "/poetry/scenes/poem_m2_233/10.webp",
      "/poetry/scenes/poem_m2_233/11.webp",
      "/poetry/scenes/poem_m2_233/12.webp",
      "/poetry/scenes/poem_m2_233/13.webp",
      "/poetry/scenes/poem_m2_233/14.webp",
      "/poetry/scenes/poem_m2_233/15.webp",
      "/poetry/scenes/poem_m2_233/16.webp",
      "/poetry/scenes/poem_m2_233/17.webp",
      "/poetry/scenes/poem_m2_233/18.webp",
      "/poetry/scenes/poem_m2_233/19.webp",
      "/poetry/scenes/poem_m2_233/20.webp",
      "/poetry/scenes/poem_m2_233/21.webp",
      "/poetry/scenes/poem_m2_233/22.webp",
      "/poetry/scenes/poem_m2_233/23.webp",
      "/poetry/scenes/poem_m2_233/24.webp"
    ],
    "audio": "/poetry/audio/poem_m2_233.mp3"
  },
  "poem_m2_234": {
    "icon": "/poetry/icons/poem_m2_234.png",
    "scenes": [
      "/poetry/scenes/poem_m2_234/01.webp",
      "/poetry/scenes/poem_m2_234/02.webp",
      "/poetry/scenes/poem_m2_234/03.webp",
      "/poetry/scenes/poem_m2_234/04.webp",
      "/poetry/scenes/poem_m2_234/05.webp",
      "/poetry/scenes/poem_m2_234/06.webp",
      "/poetry/scenes/poem_m2_234/07.webp",
      "/poetry/scenes/poem_m2_234/08.webp",
      "/poetry/scenes/poem_m2_234/09.webp",
      "/poetry/scenes/poem_m2_234/10.webp",
      "/poetry/scenes/poem_m2_234/11.webp",
      "/poetry/scenes/poem_m2_234/12.webp",
      "/poetry/scenes/poem_m2_234/13.webp",
      "/poetry/scenes/poem_m2_234/14.webp",
      "/poetry/scenes/poem_m2_234/15.webp",
      "/poetry/scenes/poem_m2_234/16.webp",
      "/poetry/scenes/poem_m2_234/17.webp",
      "/poetry/scenes/poem_m2_234/18.webp",
      "/poetry/scenes/poem_m2_234/19.webp",
      "/poetry/scenes/poem_m2_234/20.webp",
      "/poetry/scenes/poem_m2_234/21.webp",
      "/poetry/scenes/poem_m2_234/22.webp",
      "/poetry/scenes/poem_m2_234/23.webp",
      "/poetry/scenes/poem_m2_234/24.webp"
    ],
    "audio": "/poetry/audio/poem_m2_234.mp3"
  },
  "poem_m2_235": {
    "icon": "/poetry/icons/poem_m2_235.png",
    "scenes": [
      "/poetry/scenes/poem_m2_235/01.webp",
      "/poetry/scenes/poem_m2_235/02.webp",
      "/poetry/scenes/poem_m2_235/03.webp",
      "/poetry/scenes/poem_m2_235/04.webp",
      "/poetry/scenes/poem_m2_235/05.webp",
      "/poetry/scenes/poem_m2_235/06.webp",
      "/poetry/scenes/poem_m2_235/07.webp",
      "/poetry/scenes/poem_m2_235/08.webp",
      "/poetry/scenes/poem_m2_235/09.webp",
      "/poetry/scenes/poem_m2_235/10.webp",
      "/poetry/scenes/poem_m2_235/11.webp",
      "/poetry/scenes/poem_m2_235/12.webp",
      "/poetry/scenes/poem_m2_235/13.webp",
      "/poetry/scenes/poem_m2_235/14.webp",
      "/poetry/scenes/poem_m2_235/15.webp",
      "/poetry/scenes/poem_m2_235/16.webp",
      "/poetry/scenes/poem_m2_235/17.webp",
      "/poetry/scenes/poem_m2_235/18.webp",
      "/poetry/scenes/poem_m2_235/19.webp",
      "/poetry/scenes/poem_m2_235/20.webp",
      "/poetry/scenes/poem_m2_235/21.webp"
    ],
    "audio": "/poetry/audio/poem_m2_235.mp3"
  },
  "poem_m2_195": {
    "icon": "/poetry/icons/poem_m2_195.png",
    "scenes": [
      "/poetry/scenes/poem_m2_195/01.webp",
      "/poetry/scenes/poem_m2_195/02.webp",
      "/poetry/scenes/poem_m2_195/03.webp",
      "/poetry/scenes/poem_m2_195/04.webp",
      "/poetry/scenes/poem_m2_195/05.webp",
      "/poetry/scenes/poem_m2_195/06.webp",
      "/poetry/scenes/poem_m2_195/07.webp",
      "/poetry/scenes/poem_m2_195/08.webp",
      "/poetry/scenes/poem_m2_195/09.webp",
      "/poetry/scenes/poem_m2_195/10.webp",
      "/poetry/scenes/poem_m2_195/11.webp",
      "/poetry/scenes/poem_m2_195/12.webp",
      "/poetry/scenes/poem_m2_195/13.webp",
      "/poetry/scenes/poem_m2_195/13.webp",
      "/poetry/scenes/poem_m2_195/14.webp",
      "/poetry/scenes/poem_m2_195/15.webp"
    ],
    "audio": "/poetry/audio/poem_m2_195.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_195/01.mp3",
      "/poetry/audio-lines/poem_m2_195/02.mp3",
      "/poetry/audio-lines/poem_m2_195/03.mp3",
      "/poetry/audio-lines/poem_m2_195/04.mp3",
      "/poetry/audio-lines/poem_m2_195/05.mp3",
      "/poetry/audio-lines/poem_m2_195/06.mp3",
      "/poetry/audio-lines/poem_m2_195/07.mp3",
      "/poetry/audio-lines/poem_m2_195/08.mp3",
      "/poetry/audio-lines/poem_m2_195/09.mp3",
      "/poetry/audio-lines/poem_m2_195/10.mp3",
      "/poetry/audio-lines/poem_m2_195/11.mp3",
      "/poetry/audio-lines/poem_m2_195/12.mp3",
      "/poetry/audio-lines/poem_m2_195/13.mp3",
      "/poetry/audio-lines/poem_m2_195/13.mp3",
      "/poetry/audio-lines/poem_m2_195/14.mp3",
      "/poetry/audio-lines/poem_m2_195/15.mp3"
    ]
  },
  "poem_m2_142": {
    "icon": "/poetry/icons/poem_m2_142.png",
    "scenes": [
      "/poetry/scenes/poem_m2_142/01.webp",
      "/poetry/scenes/poem_m2_142/01.webp",
      "/poetry/scenes/poem_m2_142/02.webp",
      "/poetry/scenes/poem_m2_142/03.webp",
      "/poetry/scenes/poem_m2_142/04.webp",
      "/poetry/scenes/poem_m2_142/05.webp",
      "/poetry/scenes/poem_m2_142/05.webp",
      "/poetry/scenes/poem_m2_142/06.webp",
      "/poetry/scenes/poem_m2_142/07.webp",
      "/poetry/scenes/poem_m2_142/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_142.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_142/01.mp3",
      "/poetry/audio-lines/poem_m2_142/01.mp3",
      "/poetry/audio-lines/poem_m2_142/02.mp3",
      "/poetry/audio-lines/poem_m2_142/03.mp3",
      "/poetry/audio-lines/poem_m2_142/04.mp3",
      "/poetry/audio-lines/poem_m2_142/01.mp3",
      "/poetry/audio-lines/poem_m2_142/01.mp3",
      "/poetry/audio-lines/poem_m2_142/02.mp3",
      "/poetry/audio-lines/poem_m2_142/07.mp3",
      "/poetry/audio-lines/poem_m2_142/08.mp3"
    ]
  },
  "poem_m2_171": {
    "icon": "/poetry/icons/poem_m2_171.png",
    "scenes": [
      "/poetry/scenes/poem_m2_171/01.webp",
      "/poetry/scenes/poem_m2_171/02.webp",
      "/poetry/scenes/poem_m2_171/03.webp",
      "/poetry/scenes/poem_m2_171/04.webp",
      "/poetry/scenes/poem_m2_171/05.webp",
      "/poetry/scenes/poem_m2_171/06.webp",
      "/poetry/scenes/poem_m2_171/07.webp",
      "/poetry/scenes/poem_m2_171/08.webp",
      "/poetry/scenes/poem_m2_171/09.webp",
      "/poetry/scenes/poem_m2_171/10.webp",
      "/poetry/scenes/poem_m2_171/11.webp",
      "/poetry/scenes/poem_m2_171/12.webp"
    ],
    "audio": "/poetry/audio/poem_m2_171.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_171/01.mp3",
      "/poetry/audio-lines/poem_m2_171/02.mp3",
      "/poetry/audio-lines/poem_m2_171/03.mp3",
      "/poetry/audio-lines/poem_m2_171/04.mp3",
      "/poetry/audio-lines/poem_m2_171/05.mp3",
      "/poetry/audio-lines/poem_m2_171/06.mp3",
      "/poetry/audio-lines/poem_m2_171/07.mp3",
      "/poetry/audio-lines/poem_m2_171/08.mp3",
      "/poetry/audio-lines/poem_m2_171/09.mp3",
      "/poetry/audio-lines/poem_m2_171/10.mp3",
      "/poetry/audio-lines/poem_m2_171/11.mp3",
      "/poetry/audio-lines/poem_m2_171/12.mp3"
    ]
  },
  "poem_m2_153": {
    "icon": "/poetry/icons/poem_m2_153.png",
    "scenes": [
      "/poetry/scenes/poem_m2_153/01.webp",
      "/poetry/scenes/poem_m2_153/02.webp",
      "/poetry/scenes/poem_m2_153/03.webp",
      "/poetry/scenes/poem_m2_153/04.webp",
      "/poetry/scenes/poem_m2_153/05.webp",
      "/poetry/scenes/poem_m2_153/06.webp",
      "/poetry/scenes/poem_m2_153/07.webp",
      "/poetry/scenes/poem_m2_153/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_153.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_153/01.mp3",
      "/poetry/audio-lines/poem_m2_153/02.mp3",
      "/poetry/audio-lines/poem_m2_153/03.mp3",
      "/poetry/audio-lines/poem_m2_153/04.mp3",
      "/poetry/audio-lines/poem_m2_153/05.mp3",
      "/poetry/audio-lines/poem_m2_153/06.mp3",
      "/poetry/audio-lines/poem_m2_153/07.mp3",
      "/poetry/audio-lines/poem_m2_153/08.mp3"
    ]
  },
  "poem_m2_157": {
    "icon": "/poetry/icons/poem_m2_157.png",
    "scenes": [
      "/poetry/scenes/poem_m2_157/01.webp",
      "/poetry/scenes/poem_m2_157/02.webp",
      "/poetry/scenes/poem_m2_157/03.webp",
      "/poetry/scenes/poem_m2_157/04.webp",
      "/poetry/scenes/poem_m2_157/05.webp",
      "/poetry/scenes/poem_m2_157/06.webp",
      "/poetry/scenes/poem_m2_157/07.webp",
      "/poetry/scenes/poem_m2_157/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_157.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_157/01.mp3",
      "/poetry/audio-lines/poem_m2_157/02.mp3",
      "/poetry/audio-lines/poem_m2_157/03.mp3",
      "/poetry/audio-lines/poem_m2_157/04.mp3",
      "/poetry/audio-lines/poem_m2_157/05.mp3",
      "/poetry/audio-lines/poem_m2_157/06.mp3",
      "/poetry/audio-lines/poem_m2_157/07.mp3",
      "/poetry/audio-lines/poem_m2_157/08.mp3"
    ]
  },
  "poem_m2_155": {
    "icon": "/poetry/icons/poem_m2_155.png",
    "scenes": [
      "/poetry/scenes/poem_m2_155/01.webp",
      "/poetry/scenes/poem_m2_155/02.webp",
      "/poetry/scenes/poem_m2_155/03.webp",
      "/poetry/scenes/poem_m2_155/04.webp",
      "/poetry/scenes/poem_m2_155/05.webp",
      "/poetry/scenes/poem_m2_155/06.webp",
      "/poetry/scenes/poem_m2_155/07.webp",
      "/poetry/scenes/poem_m2_155/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_155.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_155/01.mp3",
      "/poetry/audio-lines/poem_m2_155/02.mp3",
      "/poetry/audio-lines/poem_m2_155/03.mp3",
      "/poetry/audio-lines/poem_m2_155/04.mp3",
      "/poetry/audio-lines/poem_m2_155/05.mp3",
      "/poetry/audio-lines/poem_m2_155/06.mp3",
      "/poetry/audio-lines/poem_m2_155/07.mp3",
      "/poetry/audio-lines/poem_m2_155/08.mp3"
    ]
  },
  "poem_m2_154": {
    "icon": "/poetry/icons/poem_m2_154.png",
    "scenes": [
      "/poetry/scenes/poem_m2_154/01.webp",
      "/poetry/scenes/poem_m2_154/02.webp",
      "/poetry/scenes/poem_m2_154/03.webp",
      "/poetry/scenes/poem_m2_154/04.webp",
      "/poetry/scenes/poem_m2_154/05.webp",
      "/poetry/scenes/poem_m2_154/06.webp",
      "/poetry/scenes/poem_m2_154/07.webp",
      "/poetry/scenes/poem_m2_154/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_154.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_154/01.mp3",
      "/poetry/audio-lines/poem_m2_154/02.mp3",
      "/poetry/audio-lines/poem_m2_154/03.mp3",
      "/poetry/audio-lines/poem_m2_154/04.mp3",
      "/poetry/audio-lines/poem_m2_154/05.mp3",
      "/poetry/audio-lines/poem_m2_154/06.mp3",
      "/poetry/audio-lines/poem_m2_154/07.mp3",
      "/poetry/audio-lines/poem_m2_154/08.mp3"
    ]
  },
  "poem_m2_164": {
    "icon": "/poetry/icons/poem_m2_164.png",
    "scenes": [
      "/poetry/scenes/poem_m2_164/01.webp",
      "/poetry/scenes/poem_m2_164/02.webp",
      "/poetry/scenes/poem_m2_164/03.webp",
      "/poetry/scenes/poem_m2_164/04.webp",
      "/poetry/scenes/poem_m2_164/05.webp",
      "/poetry/scenes/poem_m2_164/06.webp",
      "/poetry/scenes/poem_m2_164/07.webp",
      "/poetry/scenes/poem_m2_164/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_164.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_164/01.mp3",
      "/poetry/audio-lines/poem_m2_164/02.mp3",
      "/poetry/audio-lines/poem_m2_164/03.mp3",
      "/poetry/audio-lines/poem_m2_164/04.mp3",
      "/poetry/audio-lines/poem_m2_164/05.mp3",
      "/poetry/audio-lines/poem_m2_164/06.mp3",
      "/poetry/audio-lines/poem_m2_164/07.mp3",
      "/poetry/audio-lines/poem_m2_164/08.mp3"
    ]
  },
  "poem_m2_165": {
    "icon": "/poetry/icons/poem_m2_165.png",
    "scenes": [
      "/poetry/scenes/poem_m2_165/01.webp",
      "/poetry/scenes/poem_m2_165/02.webp",
      "/poetry/scenes/poem_m2_165/03.webp",
      "/poetry/scenes/poem_m2_165/04.webp",
      "/poetry/scenes/poem_m2_165/05.webp",
      "/poetry/scenes/poem_m2_165/06.webp",
      "/poetry/scenes/poem_m2_165/07.webp",
      "/poetry/scenes/poem_m2_165/08.webp"
    ],
    "audio": "/poetry/audio/poem_m2_165.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m2_165/01.mp3",
      "/poetry/audio-lines/poem_m2_165/02.mp3",
      "/poetry/audio-lines/poem_m2_165/03.mp3",
      "/poetry/audio-lines/poem_m2_165/04.mp3",
      "/poetry/audio-lines/poem_m2_165/05.mp3",
      "/poetry/audio-lines/poem_m2_165/06.mp3",
      "/poetry/audio-lines/poem_m2_165/07.mp3",
      "/poetry/audio-lines/poem_m2_165/08.mp3"
    ]
  },
  "poem_m3_236": {
    "icon": "/poetry/icons/poem_m3_236.png",
    "scenes": [
      "/poetry/scenes/poem_m3_236/01.webp",
      "/poetry/scenes/poem_m3_236/02.webp",
      "/poetry/scenes/poem_m3_236/03.webp",
      "/poetry/scenes/poem_m3_236/04.webp",
      "/poetry/scenes/poem_m3_236/05.webp",
      "/poetry/scenes/poem_m3_236/06.webp",
      "/poetry/scenes/poem_m3_236/07.webp",
      "/poetry/scenes/poem_m3_236/08.webp",
      "/poetry/scenes/poem_m3_236/09.webp",
      "/poetry/scenes/poem_m3_236/10.webp",
      "/poetry/scenes/poem_m3_236/11.webp",
      "/poetry/scenes/poem_m3_236/12.webp",
      "/poetry/scenes/poem_m3_236/13.webp",
      "/poetry/scenes/poem_m3_236/14.webp",
      "/poetry/scenes/poem_m3_236/15.webp",
      "/poetry/scenes/poem_m3_236/16.webp",
      "/poetry/scenes/poem_m3_236/17.webp",
      "/poetry/scenes/poem_m3_236/18.webp",
      "/poetry/scenes/poem_m3_236/19.webp",
      "/poetry/scenes/poem_m3_236/20.webp",
      "/poetry/scenes/poem_m3_236/21.webp",
      "/poetry/scenes/poem_m3_236/22.webp",
      "/poetry/scenes/poem_m3_236/23.webp",
      "/poetry/scenes/poem_m3_236/24.webp",
      "/poetry/scenes/poem_m3_236/25.webp"
    ],
    "audio": "/poetry/audio/poem_m3_236.mp3"
  },
  "poem_m3_243": {
    "icon": "/poetry/icons/poem_m3_243.png",
    "scenes": [
      "/poetry/scenes/poem_m3_243/01.webp",
      "/poetry/scenes/poem_m3_243/02.webp",
      "/poetry/scenes/poem_m3_243/03.webp",
      "/poetry/scenes/poem_m3_243/04.webp",
      "/poetry/scenes/poem_m3_243/05.webp",
      "/poetry/scenes/poem_m3_243/06.webp",
      "/poetry/scenes/poem_m3_243/07.webp",
      "/poetry/scenes/poem_m3_243/08.webp",
      "/poetry/scenes/poem_m3_243/09.webp",
      "/poetry/scenes/poem_m3_243/10.webp",
      "/poetry/scenes/poem_m3_243/11.webp",
      "/poetry/scenes/poem_m3_243/12.webp",
      "/poetry/scenes/poem_m3_243/13.webp",
      "/poetry/scenes/poem_m3_243/14.webp",
      "/poetry/scenes/poem_m3_243/15.webp",
      "/poetry/scenes/poem_m3_243/16.webp",
      "/poetry/scenes/poem_m3_243/17.webp",
      "/poetry/scenes/poem_m3_243/18.webp",
      "/poetry/scenes/poem_m3_243/19.webp",
      "/poetry/scenes/poem_m3_243/20.webp",
      "/poetry/scenes/poem_m3_243/21.webp"
    ],
    "audio": "/poetry/audio/poem_m3_243.mp3"
  },
  "poem_m3_237": {
    "icon": "/poetry/icons/poem_m3_237.png",
    "scenes": [
      "/poetry/scenes/poem_m3_237/01.webp",
      "/poetry/scenes/poem_m3_237/02.webp",
      "/poetry/scenes/poem_m3_237/03.webp",
      "/poetry/scenes/poem_m3_237/04.webp",
      "/poetry/scenes/poem_m3_237/05.webp",
      "/poetry/scenes/poem_m3_237/06.webp",
      "/poetry/scenes/poem_m3_237/07.webp",
      "/poetry/scenes/poem_m3_237/08.webp",
      "/poetry/scenes/poem_m3_237/09.webp",
      "/poetry/scenes/poem_m3_237/10.webp",
      "/poetry/scenes/poem_m3_237/11.webp",
      "/poetry/scenes/poem_m3_237/12.webp",
      "/poetry/scenes/poem_m3_237/13.webp",
      "/poetry/scenes/poem_m3_237/14.webp"
    ],
    "audio": "/poetry/audio/poem_m3_237.mp3"
  },
  "poem_m3_173": {
    "icon": "/poetry/icons/poem_m3_173.png",
    "scenes": [
      "/poetry/scenes/poem_m3_173/01.webp",
      "/poetry/scenes/poem_m3_173/02.webp",
      "/poetry/scenes/poem_m3_173/03.webp",
      "/poetry/scenes/poem_m3_173/04.webp",
      "/poetry/scenes/poem_m3_173/05.webp",
      "/poetry/scenes/poem_m3_173/06.webp",
      "/poetry/scenes/poem_m3_173/07.webp",
      "/poetry/scenes/poem_m3_173/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_173.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_173/01.mp3",
      "/poetry/audio-lines/poem_m3_173/02.mp3",
      "/poetry/audio-lines/poem_m3_173/03.mp3",
      "/poetry/audio-lines/poem_m3_173/04.mp3",
      "/poetry/audio-lines/poem_m3_173/05.mp3",
      "/poetry/audio-lines/poem_m3_173/06.mp3",
      "/poetry/audio-lines/poem_m3_173/07.mp3",
      "/poetry/audio-lines/poem_m3_173/08.mp3"
    ]
  },
  "poem_m3_160": {
    "icon": "/poetry/icons/poem_m3_160.png",
    "scenes": [
      "/poetry/scenes/poem_m3_160/01.webp",
      "/poetry/scenes/poem_m3_160/02.webp",
      "/poetry/scenes/poem_m3_160/03.webp",
      "/poetry/scenes/poem_m3_160/04.webp",
      "/poetry/scenes/poem_m3_160/05.webp",
      "/poetry/scenes/poem_m3_160/06.webp",
      "/poetry/scenes/poem_m3_160/07.webp",
      "/poetry/scenes/poem_m3_160/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_160.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_160/01.mp3",
      "/poetry/audio-lines/poem_m3_160/02.mp3",
      "/poetry/audio-lines/poem_m3_160/03.mp3",
      "/poetry/audio-lines/poem_m3_160/04.mp3",
      "/poetry/audio-lines/poem_m3_160/05.mp3",
      "/poetry/audio-lines/poem_m3_160/06.mp3",
      "/poetry/audio-lines/poem_m3_160/07.mp3",
      "/poetry/audio-lines/poem_m3_160/08.mp3"
    ]
  },
  "poem_m3_184": {
    "icon": "/poetry/icons/poem_m3_184.png",
    "scenes": [
      "/poetry/scenes/poem_m3_184/01.webp",
      "/poetry/scenes/poem_m3_184/02.webp",
      "/poetry/scenes/poem_m3_184/03.webp",
      "/poetry/scenes/poem_m3_184/04.webp",
      "/poetry/scenes/poem_m3_184/05.webp",
      "/poetry/scenes/poem_m3_184/06.webp",
      "/poetry/scenes/poem_m3_184/07.webp",
      "/poetry/scenes/poem_m3_184/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_184.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_184/01.mp3",
      "/poetry/audio-lines/poem_m3_184/02.mp3",
      "/poetry/audio-lines/poem_m3_184/03.mp3",
      "/poetry/audio-lines/poem_m3_184/04.mp3",
      "/poetry/audio-lines/poem_m3_184/05.mp3",
      "/poetry/audio-lines/poem_m3_184/06.mp3",
      "/poetry/audio-lines/poem_m3_184/07.mp3",
      "/poetry/audio-lines/poem_m3_184/08.mp3"
    ]
  },
  "poem_m3_185": {
    "icon": "/poetry/icons/poem_m3_185.png",
    "scenes": [
      "/poetry/scenes/poem_m3_185/01.webp",
      "/poetry/scenes/poem_m3_185/02.webp",
      "/poetry/scenes/poem_m3_185/03.webp",
      "/poetry/scenes/poem_m3_185/04.webp",
      "/poetry/scenes/poem_m3_185/05.webp",
      "/poetry/scenes/poem_m3_185/06.webp",
      "/poetry/scenes/poem_m3_185/07.webp",
      "/poetry/scenes/poem_m3_185/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_185.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_185/01.mp3",
      "/poetry/audio-lines/poem_m3_185/02.mp3",
      "/poetry/audio-lines/poem_m3_185/03.mp3",
      "/poetry/audio-lines/poem_m3_185/04.mp3",
      "/poetry/audio-lines/poem_m3_185/05.mp3",
      "/poetry/audio-lines/poem_m3_185/06.mp3",
      "/poetry/audio-lines/poem_m3_185/07.mp3",
      "/poetry/audio-lines/poem_m3_185/08.mp3"
    ]
  },
  "poem_m3_151": {
    "icon": "/poetry/icons/poem_m3_151.png",
    "scenes": [
      "/poetry/scenes/poem_m3_151/01.webp",
      "/poetry/scenes/poem_m3_151/02.webp",
      "/poetry/scenes/poem_m3_151/03.webp",
      "/poetry/scenes/poem_m3_151/04.webp",
      "/poetry/scenes/poem_m3_151/05.webp",
      "/poetry/scenes/poem_m3_151/06.webp",
      "/poetry/scenes/poem_m3_151/07.webp",
      "/poetry/scenes/poem_m3_151/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_151.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_151/01.mp3",
      "/poetry/audio-lines/poem_m3_151/02.mp3",
      "/poetry/audio-lines/poem_m3_151/03.mp3",
      "/poetry/audio-lines/poem_m3_151/04.mp3",
      "/poetry/audio-lines/poem_m3_151/05.mp3",
      "/poetry/audio-lines/poem_m3_151/06.mp3",
      "/poetry/audio-lines/poem_m3_151/07.mp3",
      "/poetry/audio-lines/poem_m3_151/08.mp3"
    ]
  },
  "poem_m3_181": {
    "icon": "/poetry/icons/poem_m3_181.png",
    "scenes": [
      "/poetry/scenes/poem_m3_181/01.webp",
      "/poetry/scenes/poem_m3_181/02.webp",
      "/poetry/scenes/poem_m3_181/03.webp",
      "/poetry/scenes/poem_m3_181/04.webp",
      "/poetry/scenes/poem_m3_181/05.webp",
      "/poetry/scenes/poem_m3_181/06.webp",
      "/poetry/scenes/poem_m3_181/07.webp",
      "/poetry/scenes/poem_m3_181/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_181.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_181/01.mp3",
      "/poetry/audio-lines/poem_m3_181/02.mp3",
      "/poetry/audio-lines/poem_m3_181/03.mp3",
      "/poetry/audio-lines/poem_m3_181/04.mp3",
      "/poetry/audio-lines/poem_m3_181/05.mp3",
      "/poetry/audio-lines/poem_m3_181/06.mp3",
      "/poetry/audio-lines/poem_m3_181/07.mp3",
      "/poetry/audio-lines/poem_m3_181/08.mp3"
    ]
  },
  "poem_m3_180": {
    "icon": "/poetry/icons/poem_m3_180.png",
    "scenes": [
      "/poetry/scenes/poem_m3_180/01.webp",
      "/poetry/scenes/poem_m3_180/02.webp",
      "/poetry/scenes/poem_m3_180/03.webp",
      "/poetry/scenes/poem_m3_180/04.webp",
      "/poetry/scenes/poem_m3_180/05.webp",
      "/poetry/scenes/poem_m3_180/06.webp",
      "/poetry/scenes/poem_m3_180/07.webp",
      "/poetry/scenes/poem_m3_180/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_180.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_180/01.mp3",
      "/poetry/audio-lines/poem_m3_180/02.mp3",
      "/poetry/audio-lines/poem_m3_180/03.mp3",
      "/poetry/audio-lines/poem_m3_180/04.mp3",
      "/poetry/audio-lines/poem_m3_180/05.mp3",
      "/poetry/audio-lines/poem_m3_180/06.mp3",
      "/poetry/audio-lines/poem_m3_180/07.mp3",
      "/poetry/audio-lines/poem_m3_180/08.mp3"
    ]
  },
  "poem_m3_239": {
    "icon": "/poetry/icons/poem_m3_239.png",
    "scenes": [
      "/poetry/scenes/poem_m3_239/01.webp",
      "/poetry/scenes/poem_m3_239/02.webp",
      "/poetry/scenes/poem_m3_239/03.webp",
      "/poetry/scenes/poem_m3_239/04.webp",
      "/poetry/scenes/poem_m3_239/05.webp",
      "/poetry/scenes/poem_m3_239/06.webp",
      "/poetry/scenes/poem_m3_239/07.webp",
      "/poetry/scenes/poem_m3_239/08.webp",
      "/poetry/scenes/poem_m3_239/09.webp",
      "/poetry/scenes/poem_m3_239/10.webp",
      "/poetry/scenes/poem_m3_239/11.webp",
      "/poetry/scenes/poem_m3_239/12.webp",
      "/poetry/scenes/poem_m3_239/13.webp",
      "/poetry/scenes/poem_m3_239/14.webp",
      "/poetry/scenes/poem_m3_239/15.webp",
      "/poetry/scenes/poem_m3_239/16.webp",
      "/poetry/scenes/poem_m3_239/17.webp",
      "/poetry/scenes/poem_m3_239/18.webp"
    ],
    "audio": "/poetry/audio/poem_m3_239.mp3"
  },
  "poem_m3_167": {
    "icon": "/poetry/icons/poem_m3_167.png",
    "scenes": [
      "/poetry/scenes/poem_m3_167/01.webp",
      "/poetry/scenes/poem_m3_167/02.webp",
      "/poetry/scenes/poem_m3_167/03.webp",
      "/poetry/scenes/poem_m3_167/04.webp",
      "/poetry/scenes/poem_m3_167/05.webp",
      "/poetry/scenes/poem_m3_167/06.webp",
      "/poetry/scenes/poem_m3_167/07.webp",
      "/poetry/scenes/poem_m3_167/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_167.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_167/01.mp3",
      "/poetry/audio-lines/poem_m3_167/02.mp3",
      "/poetry/audio-lines/poem_m3_167/03.mp3",
      "/poetry/audio-lines/poem_m3_167/04.mp3",
      "/poetry/audio-lines/poem_m3_167/05.mp3",
      "/poetry/audio-lines/poem_m3_167/06.mp3",
      "/poetry/audio-lines/poem_m3_167/07.mp3",
      "/poetry/audio-lines/poem_m3_167/08.mp3"
    ]
  },
  "poem_m3_189": {
    "icon": "/poetry/icons/poem_m3_189.png",
    "scenes": [
      "/poetry/scenes/poem_m3_189/01.webp",
      "/poetry/scenes/poem_m3_189/02.webp",
      "/poetry/scenes/poem_m3_189/03.webp",
      "/poetry/scenes/poem_m3_189/04.webp",
      "/poetry/scenes/poem_m3_189/05.webp",
      "/poetry/scenes/poem_m3_189/06.webp",
      "/poetry/scenes/poem_m3_189/07.webp",
      "/poetry/scenes/poem_m3_189/08.webp",
      "/poetry/scenes/poem_m3_189/09.webp",
      "/poetry/scenes/poem_m3_189/10.webp"
    ],
    "audio": "/poetry/audio/poem_m3_189.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_189/01.mp3",
      "/poetry/audio-lines/poem_m3_189/02.mp3",
      "/poetry/audio-lines/poem_m3_189/03.mp3",
      "/poetry/audio-lines/poem_m3_189/04.mp3",
      "/poetry/audio-lines/poem_m3_189/05.mp3",
      "/poetry/audio-lines/poem_m3_189/06.mp3",
      "/poetry/audio-lines/poem_m3_189/07.mp3",
      "/poetry/audio-lines/poem_m3_189/08.mp3",
      "/poetry/audio-lines/poem_m3_189/09.mp3",
      "/poetry/audio-lines/poem_m3_189/10.mp3"
    ]
  },
  "poem_m3_193": {
    "icon": "/poetry/icons/poem_m3_193.png",
    "scenes": [
      "/poetry/scenes/poem_m3_193/01.webp",
      "/poetry/scenes/poem_m3_193/02.webp",
      "/poetry/scenes/poem_m3_193/03.webp",
      "/poetry/scenes/poem_m3_193/04.webp",
      "/poetry/scenes/poem_m3_193/05.webp",
      "/poetry/scenes/poem_m3_193/06.webp",
      "/poetry/scenes/poem_m3_193/07.webp",
      "/poetry/scenes/poem_m3_193/08.webp",
      "/poetry/scenes/poem_m3_193/09.webp",
      "/poetry/scenes/poem_m3_193/10.webp",
      "/poetry/scenes/poem_m3_193/11.webp",
      "/poetry/scenes/poem_m3_193/12.webp",
      "/poetry/scenes/poem_m3_193/13.webp",
      "/poetry/scenes/poem_m3_193/14.webp",
      "/poetry/scenes/poem_m3_193/15.webp",
      "/poetry/scenes/poem_m3_193/16.webp"
    ],
    "audio": "/poetry/audio/poem_m3_193.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_193/01.mp3",
      "/poetry/audio-lines/poem_m3_193/02.mp3",
      "/poetry/audio-lines/poem_m3_193/03.mp3",
      "/poetry/audio-lines/poem_m3_193/04.mp3",
      "/poetry/audio-lines/poem_m3_193/05.mp3",
      "/poetry/audio-lines/poem_m3_193/06.mp3",
      "/poetry/audio-lines/poem_m3_193/07.mp3",
      "/poetry/audio-lines/poem_m3_193/08.mp3",
      "/poetry/audio-lines/poem_m3_193/09.mp3",
      "/poetry/audio-lines/poem_m3_193/10.mp3",
      "/poetry/audio-lines/poem_m3_193/11.mp3",
      "/poetry/audio-lines/poem_m3_193/12.mp3",
      "/poetry/audio-lines/poem_m3_193/13.mp3",
      "/poetry/audio-lines/poem_m3_193/14.mp3",
      "/poetry/audio-lines/poem_m3_193/15.mp3",
      "/poetry/audio-lines/poem_m3_193/16.mp3"
    ]
  },
  "poem_m3_188": {
    "icon": "/poetry/icons/poem_m3_188.png",
    "scenes": [
      "/poetry/scenes/poem_m3_188/01.webp",
      "/poetry/scenes/poem_m3_188/02.webp",
      "/poetry/scenes/poem_m3_188/03.webp",
      "/poetry/scenes/poem_m3_188/04.webp",
      "/poetry/scenes/poem_m3_188/05.webp",
      "/poetry/scenes/poem_m3_188/06.webp",
      "/poetry/scenes/poem_m3_188/07.webp",
      "/poetry/scenes/poem_m3_188/08.webp",
      "/poetry/scenes/poem_m3_188/09.webp",
      "/poetry/scenes/poem_m3_188/10.webp"
    ],
    "audio": "/poetry/audio/poem_m3_188.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_188/01.mp3",
      "/poetry/audio-lines/poem_m3_188/02.mp3",
      "/poetry/audio-lines/poem_m3_188/03.mp3",
      "/poetry/audio-lines/poem_m3_188/04.mp3",
      "/poetry/audio-lines/poem_m3_188/05.mp3",
      "/poetry/audio-lines/poem_m3_188/06.mp3",
      "/poetry/audio-lines/poem_m3_188/07.mp3",
      "/poetry/audio-lines/poem_m3_188/08.mp3",
      "/poetry/audio-lines/poem_m3_188/09.mp3",
      "/poetry/audio-lines/poem_m3_188/10.mp3"
    ]
  },
  "poem_m3_240": {
    "icon": "/poetry/icons/poem_m3_240.png",
    "scenes": [
      "/poetry/scenes/poem_m3_240/01.webp",
      "/poetry/scenes/poem_m3_240/02.webp",
      "/poetry/scenes/poem_m3_240/03.webp",
      "/poetry/scenes/poem_m3_240/04.webp",
      "/poetry/scenes/poem_m3_240/05.webp",
      "/poetry/scenes/poem_m3_240/06.webp",
      "/poetry/scenes/poem_m3_240/07.webp",
      "/poetry/scenes/poem_m3_240/08.webp",
      "/poetry/scenes/poem_m3_240/09.webp",
      "/poetry/scenes/poem_m3_240/10.webp",
      "/poetry/scenes/poem_m3_240/11.webp",
      "/poetry/scenes/poem_m3_240/12.webp",
      "/poetry/scenes/poem_m3_240/13.webp",
      "/poetry/scenes/poem_m3_240/14.webp",
      "/poetry/scenes/poem_m3_240/15.webp",
      "/poetry/scenes/poem_m3_240/16.webp",
      "/poetry/scenes/poem_m3_240/17.webp",
      "/poetry/scenes/poem_m3_240/18.webp"
    ],
    "audio": "/poetry/audio/poem_m3_240.mp3"
  },
  "poem_m3_241": {
    "icon": "/poetry/icons/poem_m3_241.png",
    "scenes": [
      "/poetry/scenes/poem_m3_241/01.webp",
      "/poetry/scenes/poem_m3_241/02.webp",
      "/poetry/scenes/poem_m3_241/03.webp",
      "/poetry/scenes/poem_m3_241/04.webp",
      "/poetry/scenes/poem_m3_241/05.webp",
      "/poetry/scenes/poem_m3_241/06.webp",
      "/poetry/scenes/poem_m3_241/07.webp",
      "/poetry/scenes/poem_m3_241/08.webp",
      "/poetry/scenes/poem_m3_241/09.webp",
      "/poetry/scenes/poem_m3_241/10.webp",
      "/poetry/scenes/poem_m3_241/11.webp",
      "/poetry/scenes/poem_m3_241/12.webp",
      "/poetry/scenes/poem_m3_241/13.webp",
      "/poetry/scenes/poem_m3_241/14.webp",
      "/poetry/scenes/poem_m3_241/15.webp",
      "/poetry/scenes/poem_m3_241/16.webp"
    ],
    "audio": "/poetry/audio/poem_m3_241.mp3"
  },
  "poem_m3_242": {
    "icon": "/poetry/icons/poem_m3_242.png",
    "scenes": [
      "/poetry/scenes/poem_m3_242/01.webp",
      "/poetry/scenes/poem_m3_242/02.webp",
      "/poetry/scenes/poem_m3_242/03.webp",
      "/poetry/scenes/poem_m3_242/04.webp",
      "/poetry/scenes/poem_m3_242/05.webp",
      "/poetry/scenes/poem_m3_242/06.webp",
      "/poetry/scenes/poem_m3_242/07.webp",
      "/poetry/scenes/poem_m3_242/08.webp",
      "/poetry/scenes/poem_m3_242/09.webp",
      "/poetry/scenes/poem_m3_242/10.webp",
      "/poetry/scenes/poem_m3_242/11.webp",
      "/poetry/scenes/poem_m3_242/12.webp",
      "/poetry/scenes/poem_m3_242/13.webp",
      "/poetry/scenes/poem_m3_242/14.webp",
      "/poetry/scenes/poem_m3_242/15.webp",
      "/poetry/scenes/poem_m3_242/16.webp",
      "/poetry/scenes/poem_m3_242/17.webp",
      "/poetry/scenes/poem_m3_242/18.webp"
    ],
    "audio": "/poetry/audio/poem_m3_242.mp3"
  },
  "poem_m3_178": {
    "icon": "/poetry/icons/poem_m3_178.png",
    "scenes": [
      "/poetry/scenes/poem_m3_178/01.webp",
      "/poetry/scenes/poem_m3_178/02.webp",
      "/poetry/scenes/poem_m3_178/03.webp",
      "/poetry/scenes/poem_m3_178/04.webp",
      "/poetry/scenes/poem_m3_178/05.webp",
      "/poetry/scenes/poem_m3_178/06.webp",
      "/poetry/scenes/poem_m3_178/07.webp",
      "/poetry/scenes/poem_m3_178/08.webp",
      "/poetry/scenes/poem_m3_178/09.webp",
      "/poetry/scenes/poem_m3_178/10.webp"
    ],
    "audio": "/poetry/audio/poem_m3_178.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_178/01.mp3",
      "/poetry/audio-lines/poem_m3_178/02.mp3",
      "/poetry/audio-lines/poem_m3_178/03.mp3",
      "/poetry/audio-lines/poem_m3_178/04.mp3",
      "/poetry/audio-lines/poem_m3_178/05.mp3",
      "/poetry/audio-lines/poem_m3_178/06.mp3",
      "/poetry/audio-lines/poem_m3_178/07.mp3",
      "/poetry/audio-lines/poem_m3_178/08.mp3",
      "/poetry/audio-lines/poem_m3_178/09.mp3",
      "/poetry/audio-lines/poem_m3_178/10.mp3"
    ]
  },
  "poem_m3_176": {
    "icon": "/poetry/icons/poem_m3_176.png",
    "scenes": [
      "/poetry/scenes/poem_m3_176/01.webp",
      "/poetry/scenes/poem_m3_176/02.webp",
      "/poetry/scenes/poem_m3_176/03.webp",
      "/poetry/scenes/poem_m3_176/04.webp",
      "/poetry/scenes/poem_m3_176/05.webp",
      "/poetry/scenes/poem_m3_176/06.webp",
      "/poetry/scenes/poem_m3_176/07.webp",
      "/poetry/scenes/poem_m3_176/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_176.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_176/01.mp3",
      "/poetry/audio-lines/poem_m3_176/02.mp3",
      "/poetry/audio-lines/poem_m3_176/03.mp3",
      "/poetry/audio-lines/poem_m3_176/04.mp3",
      "/poetry/audio-lines/poem_m3_176/05.mp3",
      "/poetry/audio-lines/poem_m3_176/06.mp3",
      "/poetry/audio-lines/poem_m3_176/07.mp3",
      "/poetry/audio-lines/poem_m3_176/08.mp3"
    ]
  },
  "poem_m3_168": {
    "icon": "/poetry/icons/poem_m3_168.png",
    "scenes": [
      "/poetry/scenes/poem_m3_168/01.webp",
      "/poetry/scenes/poem_m3_168/02.webp",
      "/poetry/scenes/poem_m3_168/03.webp",
      "/poetry/scenes/poem_m3_168/04.webp",
      "/poetry/scenes/poem_m3_168/05.webp",
      "/poetry/scenes/poem_m3_168/06.webp",
      "/poetry/scenes/poem_m3_168/07.webp",
      "/poetry/scenes/poem_m3_168/08.webp",
      "/poetry/scenes/poem_m3_168/08.webp",
      "/poetry/scenes/poem_m3_168/09.webp",
      "/poetry/scenes/poem_m3_168/09.webp"
    ],
    "audio": "/poetry/audio/poem_m3_168.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_168/01.mp3",
      "/poetry/audio-lines/poem_m3_168/02.mp3",
      "/poetry/audio-lines/poem_m3_168/03.mp3",
      "/poetry/audio-lines/poem_m3_168/04.mp3",
      "/poetry/audio-lines/poem_m3_168/05.mp3",
      "/poetry/audio-lines/poem_m3_168/06.mp3",
      "/poetry/audio-lines/poem_m3_168/07.mp3",
      "/poetry/audio-lines/poem_m3_168/08.mp3",
      "/poetry/audio-lines/poem_m3_168/08.mp3",
      "/poetry/audio-lines/poem_m3_168/09.mp3",
      "/poetry/audio-lines/poem_m3_168/08.mp3"
    ]
  },
  "poem_m3_187": {
    "icon": "/poetry/icons/poem_m3_187.png",
    "scenes": [
      "/poetry/scenes/poem_m3_187/01.webp",
      "/poetry/scenes/poem_m3_187/02.webp",
      "/poetry/scenes/poem_m3_187/03.webp",
      "/poetry/scenes/poem_m3_187/04.webp",
      "/poetry/scenes/poem_m3_187/05.webp",
      "/poetry/scenes/poem_m3_187/06.webp",
      "/poetry/scenes/poem_m3_187/07.webp",
      "/poetry/scenes/poem_m3_187/08.webp",
      "/poetry/scenes/poem_m3_187/09.webp",
      "/poetry/scenes/poem_m3_187/10.webp",
      "/poetry/scenes/poem_m3_187/11.webp"
    ],
    "audio": "/poetry/audio/poem_m3_187.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_187/01.mp3",
      "/poetry/audio-lines/poem_m3_187/02.mp3",
      "/poetry/audio-lines/poem_m3_187/03.mp3",
      "/poetry/audio-lines/poem_m3_187/04.mp3",
      "/poetry/audio-lines/poem_m3_187/05.mp3",
      "/poetry/audio-lines/poem_m3_187/06.mp3",
      "/poetry/audio-lines/poem_m3_187/07.mp3",
      "/poetry/audio-lines/poem_m3_187/08.mp3",
      "/poetry/audio-lines/poem_m3_187/09.mp3",
      "/poetry/audio-lines/poem_m3_187/10.mp3",
      "/poetry/audio-lines/poem_m3_187/11.mp3"
    ]
  },
  "poem_m3_186": {
    "icon": "/poetry/icons/poem_m3_186.png",
    "scenes": [
      "/poetry/scenes/poem_m3_186/01.webp",
      "/poetry/scenes/poem_m3_186/02.webp",
      "/poetry/scenes/poem_m3_186/03.webp",
      "/poetry/scenes/poem_m3_186/04.webp",
      "/poetry/scenes/poem_m3_186/05.webp",
      "/poetry/scenes/poem_m3_186/06.webp",
      "/poetry/scenes/poem_m3_186/07.webp",
      "/poetry/scenes/poem_m3_186/08.webp",
      "/poetry/scenes/poem_m3_186/09.webp",
      "/poetry/scenes/poem_m3_186/10.webp"
    ],
    "audio": "/poetry/audio/poem_m3_186.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_186/01.mp3",
      "/poetry/audio-lines/poem_m3_186/02.mp3",
      "/poetry/audio-lines/poem_m3_186/03.mp3",
      "/poetry/audio-lines/poem_m3_186/04.mp3",
      "/poetry/audio-lines/poem_m3_186/05.mp3",
      "/poetry/audio-lines/poem_m3_186/06.mp3",
      "/poetry/audio-lines/poem_m3_186/07.mp3",
      "/poetry/audio-lines/poem_m3_186/08.mp3",
      "/poetry/audio-lines/poem_m3_186/09.mp3",
      "/poetry/audio-lines/poem_m3_186/10.mp3"
    ]
  },
  "poem_m3_170": {
    "icon": "/poetry/icons/poem_m3_170.png",
    "scenes": [
      "/poetry/scenes/poem_m3_170/01.webp",
      "/poetry/scenes/poem_m3_170/02.webp",
      "/poetry/scenes/poem_m3_170/03.webp",
      "/poetry/scenes/poem_m3_170/04.webp",
      "/poetry/scenes/poem_m3_170/04.webp",
      "/poetry/scenes/poem_m3_170/05.webp",
      "/poetry/scenes/poem_m3_170/06.webp",
      "/poetry/scenes/poem_m3_170/07.webp",
      "/poetry/scenes/poem_m3_170/08.webp",
      "/poetry/scenes/poem_m3_170/09.webp",
      "/poetry/scenes/poem_m3_170/09.webp"
    ],
    "audio": "/poetry/audio/poem_m3_170.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_170/01.mp3",
      "/poetry/audio-lines/poem_m3_170/02.mp3",
      "/poetry/audio-lines/poem_m3_170/03.mp3",
      "/poetry/audio-lines/poem_m3_170/04.mp3",
      "/poetry/audio-lines/poem_m3_170/04.mp3",
      "/poetry/audio-lines/poem_m3_170/05.mp3",
      "/poetry/audio-lines/poem_m3_170/06.mp3",
      "/poetry/audio-lines/poem_m3_170/07.mp3",
      "/poetry/audio-lines/poem_m3_170/08.mp3",
      "/poetry/audio-lines/poem_m3_170/09.mp3",
      "/poetry/audio-lines/poem_m3_170/09.mp3"
    ]
  },
  "poem_m3_162": {
    "icon": "/poetry/icons/poem_m3_162.png",
    "scenes": [
      "/poetry/scenes/poem_m3_162/01.webp",
      "/poetry/scenes/poem_m3_162/02.webp",
      "/poetry/scenes/poem_m3_162/03.webp",
      "/poetry/scenes/poem_m3_162/04.webp",
      "/poetry/scenes/poem_m3_162/05.webp",
      "/poetry/scenes/poem_m3_162/06.webp"
    ],
    "audio": "/poetry/audio/poem_m3_162.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_162/01.mp3",
      "/poetry/audio-lines/poem_m3_162/02.mp3",
      "/poetry/audio-lines/poem_m3_162/03.mp3",
      "/poetry/audio-lines/poem_m3_162/04.mp3",
      "/poetry/audio-lines/poem_m3_162/05.mp3",
      "/poetry/audio-lines/poem_m3_162/06.mp3"
    ]
  },
  "poem_m3_150": {
    "icon": "/poetry/icons/poem_m3_150.png",
    "scenes": [
      "/poetry/scenes/poem_m3_150/01.webp",
      "/poetry/scenes/poem_m3_150/02.webp",
      "/poetry/scenes/poem_m3_150/03.webp",
      "/poetry/scenes/poem_m3_150/04.webp",
      "/poetry/scenes/poem_m3_150/05.webp",
      "/poetry/scenes/poem_m3_150/06.webp",
      "/poetry/scenes/poem_m3_150/07.webp",
      "/poetry/scenes/poem_m3_150/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_150.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_150/01.mp3",
      "/poetry/audio-lines/poem_m3_150/02.mp3",
      "/poetry/audio-lines/poem_m3_150/03.mp3",
      "/poetry/audio-lines/poem_m3_150/04.mp3",
      "/poetry/audio-lines/poem_m3_150/05.mp3",
      "/poetry/audio-lines/poem_m3_150/06.mp3",
      "/poetry/audio-lines/poem_m3_150/07.mp3",
      "/poetry/audio-lines/poem_m3_150/08.mp3"
    ]
  },
  "poem_m3_145": {
    "icon": "/poetry/icons/poem_m3_145.png",
    "scenes": [
      "/poetry/scenes/poem_m3_145/01.webp",
      "/poetry/scenes/poem_m3_145/02.webp",
      "/poetry/scenes/poem_m3_145/03.webp",
      "/poetry/scenes/poem_m3_145/04.webp",
      "/poetry/scenes/poem_m3_145/05.webp",
      "/poetry/scenes/poem_m3_145/06.webp",
      "/poetry/scenes/poem_m3_145/07.webp",
      "/poetry/scenes/poem_m3_145/08.webp"
    ],
    "audio": "/poetry/audio/poem_m3_145.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_145/01.mp3",
      "/poetry/audio-lines/poem_m3_145/02.mp3",
      "/poetry/audio-lines/poem_m3_145/03.mp3",
      "/poetry/audio-lines/poem_m3_145/04.mp3",
      "/poetry/audio-lines/poem_m3_145/05.mp3",
      "/poetry/audio-lines/poem_m3_145/06.mp3",
      "/poetry/audio-lines/poem_m3_145/07.mp3",
      "/poetry/audio-lines/poem_m3_145/08.mp3"
    ]
  },
  "poem_m3_169": {
    "icon": "/poetry/icons/poem_m3_169.png",
    "scenes": [
      "/poetry/scenes/poem_m3_169/01.webp",
      "/poetry/scenes/poem_m3_169/02.webp",
      "/poetry/scenes/poem_m3_169/03.webp",
      "/poetry/scenes/poem_m3_169/04.webp",
      "/poetry/scenes/poem_m3_169/05.webp",
      "/poetry/scenes/poem_m3_169/06.webp",
      "/poetry/scenes/poem_m3_169/07.webp",
      "/poetry/scenes/poem_m3_169/08.webp",
      "/poetry/scenes/poem_m3_169/08.webp",
      "/poetry/scenes/poem_m3_169/09.webp",
      "/poetry/scenes/poem_m3_169/09.webp"
    ],
    "audio": "/poetry/audio/poem_m3_169.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_169/01.mp3",
      "/poetry/audio-lines/poem_m3_169/02.mp3",
      "/poetry/audio-lines/poem_m3_169/03.mp3",
      "/poetry/audio-lines/poem_m3_169/04.mp3",
      "/poetry/audio-lines/poem_m3_169/05.mp3",
      "/poetry/audio-lines/poem_m3_169/06.mp3",
      "/poetry/audio-lines/poem_m3_169/07.mp3",
      "/poetry/audio-lines/poem_m3_169/08.mp3",
      "/poetry/audio-lines/poem_m3_169/08.mp3",
      "/poetry/audio-lines/poem_m3_169/09.mp3",
      "/poetry/audio-lines/poem_m3_169/08.mp3"
    ]
  },
  "poem_m3_191": {
    "icon": "/poetry/icons/poem_m3_191.png",
    "scenes": [
      "/poetry/scenes/poem_m3_191/01.webp",
      "/poetry/scenes/poem_m3_191/02.webp",
      "/poetry/scenes/poem_m3_191/03.webp",
      "/poetry/scenes/poem_m3_191/04.webp",
      "/poetry/scenes/poem_m3_191/05.webp",
      "/poetry/scenes/poem_m3_191/06.webp",
      "/poetry/scenes/poem_m3_191/07.webp",
      "/poetry/scenes/poem_m3_191/08.webp",
      "/poetry/scenes/poem_m3_191/09.webp",
      "/poetry/scenes/poem_m3_191/10.webp",
      "/poetry/scenes/poem_m3_191/11.webp"
    ],
    "audio": "/poetry/audio/poem_m3_191.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_m3_191/01.mp3",
      "/poetry/audio-lines/poem_m3_191/02.mp3",
      "/poetry/audio-lines/poem_m3_191/03.mp3",
      "/poetry/audio-lines/poem_m3_191/04.mp3",
      "/poetry/audio-lines/poem_m3_191/05.mp3",
      "/poetry/audio-lines/poem_m3_191/06.mp3",
      "/poetry/audio-lines/poem_m3_191/07.mp3",
      "/poetry/audio-lines/poem_m3_191/08.mp3",
      "/poetry/audio-lines/poem_m3_191/09.mp3",
      "/poetry/audio-lines/poem_m3_191/10.mp3",
      "/poetry/audio-lines/poem_m3_191/11.mp3"
    ]
  },
  "poem_h1_244": {
    "icon": "/poetry/icons/poem_h1_244.png",
    "scenes": [
      "/poetry/scenes/poem_h1_244/01.webp",
      "/poetry/scenes/poem_h1_244/02.webp",
      "/poetry/scenes/poem_h1_244/03.webp",
      "/poetry/scenes/poem_h1_244/04.webp",
      "/poetry/scenes/poem_h1_244/05.webp",
      "/poetry/scenes/poem_h1_244/06.webp",
      "/poetry/scenes/poem_h1_244/07.webp",
      "/poetry/scenes/poem_h1_244/08.webp",
      "/poetry/scenes/poem_h1_244/09.webp",
      "/poetry/scenes/poem_h1_244/10.webp",
      "/poetry/scenes/poem_h1_244/11.webp",
      "/poetry/scenes/poem_h1_244/12.webp",
      "/poetry/scenes/poem_h1_244/13.webp",
      "/poetry/scenes/poem_h1_244/14.webp",
      "/poetry/scenes/poem_h1_244/15.webp",
      "/poetry/scenes/poem_h1_244/16.webp",
      "/poetry/scenes/poem_h1_244/17.webp",
      "/poetry/scenes/poem_h1_244/18.webp",
      "/poetry/scenes/poem_h1_244/19.webp",
      "/poetry/scenes/poem_h1_244/20.webp",
      "/poetry/scenes/poem_h1_244/21.webp",
      "/poetry/scenes/poem_h1_244/22.webp",
      "/poetry/scenes/poem_h1_244/23.webp",
      "/poetry/scenes/poem_h1_244/24.webp",
      "/poetry/scenes/poem_h1_244/25.webp"
    ],
    "audio": "/poetry/audio/poem_h1_244.mp3"
  },
  "poem_h1_204": {
    "icon": "/poetry/icons/poem_h1_204.png",
    "scenes": [
      "/poetry/scenes/poem_h1_204/01.webp",
      "/poetry/scenes/poem_h1_204/02.webp",
      "/poetry/scenes/poem_h1_204/03.webp",
      "/poetry/scenes/poem_h1_204/04.webp",
      "/poetry/scenes/poem_h1_204/05.webp",
      "/poetry/scenes/poem_h1_204/06.webp",
      "/poetry/scenes/poem_h1_204/07.webp",
      "/poetry/scenes/poem_h1_204/08.webp",
      "/poetry/scenes/poem_h1_204/09.webp",
      "/poetry/scenes/poem_h1_204/10.webp",
      "/poetry/scenes/poem_h1_204/11.webp",
      "/poetry/scenes/poem_h1_204/12.webp"
    ],
    "audio": "/poetry/audio/poem_h1_204.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_204/01.mp3",
      "/poetry/audio-lines/poem_h1_204/02.mp3",
      "/poetry/audio-lines/poem_h1_204/03.mp3",
      "/poetry/audio-lines/poem_h1_204/04.mp3",
      "/poetry/audio-lines/poem_h1_204/05.mp3",
      "/poetry/audio-lines/poem_h1_204/06.mp3",
      "/poetry/audio-lines/poem_h1_204/07.mp3",
      "/poetry/audio-lines/poem_h1_204/08.mp3",
      "/poetry/audio-lines/poem_h1_204/09.mp3",
      "/poetry/audio-lines/poem_h1_204/10.mp3",
      "/poetry/audio-lines/poem_h1_204/11.mp3",
      "/poetry/audio-lines/poem_h1_204/12.mp3"
    ]
  },
  "poem_h1_207": {
    "icon": "/poetry/icons/poem_h1_207.png",
    "scenes": [
      "/poetry/scenes/poem_h1_207/01.webp",
      "/poetry/scenes/poem_h1_207/02.webp",
      "/poetry/scenes/poem_h1_207/03.webp",
      "/poetry/scenes/poem_h1_207/04.webp",
      "/poetry/scenes/poem_h1_207/05.webp",
      "/poetry/scenes/poem_h1_207/06.webp",
      "/poetry/scenes/poem_h1_207/07.webp",
      "/poetry/scenes/poem_h1_207/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_207.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_207/01.mp3",
      "/poetry/audio-lines/poem_h1_207/02.mp3",
      "/poetry/audio-lines/poem_h1_207/03.mp3",
      "/poetry/audio-lines/poem_h1_207/04.mp3",
      "/poetry/audio-lines/poem_h1_207/05.mp3",
      "/poetry/audio-lines/poem_h1_207/06.mp3",
      "/poetry/audio-lines/poem_h1_207/07.mp3",
      "/poetry/audio-lines/poem_h1_207/08.mp3"
    ]
  },
  "poem_h1_245": {
    "icon": "/poetry/icons/poem_h1_245.png",
    "scenes": [
      "/poetry/scenes/poem_h1_245/01.webp",
      "/poetry/scenes/poem_h1_245/02.webp",
      "/poetry/scenes/poem_h1_245/03.webp",
      "/poetry/scenes/poem_h1_245/04.webp",
      "/poetry/scenes/poem_h1_245/05.webp",
      "/poetry/scenes/poem_h1_245/06.webp",
      "/poetry/scenes/poem_h1_245/07.webp",
      "/poetry/scenes/poem_h1_245/08.webp",
      "/poetry/scenes/poem_h1_245/09.webp",
      "/poetry/scenes/poem_h1_245/10.webp",
      "/poetry/scenes/poem_h1_245/11.webp",
      "/poetry/scenes/poem_h1_245/12.webp",
      "/poetry/scenes/poem_h1_245/13.webp",
      "/poetry/scenes/poem_h1_245/14.webp",
      "/poetry/scenes/poem_h1_245/15.webp",
      "/poetry/scenes/poem_h1_245/16.webp",
      "/poetry/scenes/poem_h1_245/17.webp",
      "/poetry/scenes/poem_h1_245/18.webp",
      "/poetry/scenes/poem_h1_245/19.webp",
      "/poetry/scenes/poem_h1_245/20.webp",
      "/poetry/scenes/poem_h1_245/21.webp",
      "/poetry/scenes/poem_h1_245/22.webp",
      "/poetry/scenes/poem_h1_245/23.webp",
      "/poetry/scenes/poem_h1_245/24.webp",
      "/poetry/scenes/poem_h1_245/25.webp",
      "/poetry/scenes/poem_h1_245/26.webp",
      "/poetry/scenes/poem_h1_245/27.webp",
      "/poetry/scenes/poem_h1_245/28.webp",
      "/poetry/scenes/poem_h1_245/29.webp",
      "/poetry/scenes/poem_h1_245/30.webp",
      "/poetry/scenes/poem_h1_245/31.webp",
      "/poetry/scenes/poem_h1_245/32.webp"
    ],
    "audio": "/poetry/audio/poem_h1_245.mp3"
  },
  "poem_h1_246": {
    "icon": "/poetry/icons/poem_h1_246.png",
    "scenes": [
      "/poetry/scenes/poem_h1_246/01.webp",
      "/poetry/scenes/poem_h1_246/02.webp",
      "/poetry/scenes/poem_h1_246/03.webp",
      "/poetry/scenes/poem_h1_246/04.webp",
      "/poetry/scenes/poem_h1_246/05.webp",
      "/poetry/scenes/poem_h1_246/06.webp",
      "/poetry/scenes/poem_h1_246/07.webp",
      "/poetry/scenes/poem_h1_246/08.webp",
      "/poetry/scenes/poem_h1_246/09.webp",
      "/poetry/scenes/poem_h1_246/10.webp",
      "/poetry/scenes/poem_h1_246/11.webp",
      "/poetry/scenes/poem_h1_246/12.webp",
      "/poetry/scenes/poem_h1_246/13.webp",
      "/poetry/scenes/poem_h1_246/14.webp",
      "/poetry/scenes/poem_h1_246/15.webp",
      "/poetry/scenes/poem_h1_246/16.webp",
      "/poetry/scenes/poem_h1_246/17.webp",
      "/poetry/scenes/poem_h1_246/18.webp",
      "/poetry/scenes/poem_h1_246/19.webp",
      "/poetry/scenes/poem_h1_246/20.webp"
    ],
    "audio": "/poetry/audio/poem_h1_246.mp3"
  },
  "poem_h1_247": {
    "icon": "/poetry/icons/poem_h1_247.png",
    "scenes": [
      "/poetry/scenes/poem_h1_247/01.webp",
      "/poetry/scenes/poem_h1_247/02.webp",
      "/poetry/scenes/poem_h1_247/03.webp",
      "/poetry/scenes/poem_h1_247/04.webp",
      "/poetry/scenes/poem_h1_247/05.webp",
      "/poetry/scenes/poem_h1_247/06.webp",
      "/poetry/scenes/poem_h1_247/07.webp",
      "/poetry/scenes/poem_h1_247/08.webp",
      "/poetry/scenes/poem_h1_247/09.webp",
      "/poetry/scenes/poem_h1_247/10.webp",
      "/poetry/scenes/poem_h1_247/11.webp",
      "/poetry/scenes/poem_h1_247/12.webp",
      "/poetry/scenes/poem_h1_247/13.webp",
      "/poetry/scenes/poem_h1_247/14.webp",
      "/poetry/scenes/poem_h1_247/15.webp",
      "/poetry/scenes/poem_h1_247/16.webp",
      "/poetry/scenes/poem_h1_247/17.webp",
      "/poetry/scenes/poem_h1_247/18.webp",
      "/poetry/scenes/poem_h1_247/19.webp",
      "/poetry/scenes/poem_h1_247/20.webp",
      "/poetry/scenes/poem_h1_247/21.webp",
      "/poetry/scenes/poem_h1_247/22.webp",
      "/poetry/scenes/poem_h1_247/23.webp",
      "/poetry/scenes/poem_h1_247/24.webp",
      "/poetry/scenes/poem_h1_247/25.webp",
      "/poetry/scenes/poem_h1_247/26.webp",
      "/poetry/scenes/poem_h1_247/27.webp",
      "/poetry/scenes/poem_h1_247/28.webp",
      "/poetry/scenes/poem_h1_247/29.webp",
      "/poetry/scenes/poem_h1_247/30.webp",
      "/poetry/scenes/poem_h1_247/31.webp",
      "/poetry/scenes/poem_h1_247/32.webp",
      "/poetry/scenes/poem_h1_247/33.webp",
      "/poetry/scenes/poem_h1_247/34.webp",
      "/poetry/scenes/poem_h1_247/35.webp",
      "/poetry/scenes/poem_h1_247/36.webp",
      "/poetry/scenes/poem_h1_247/37.webp",
      "/poetry/scenes/poem_h1_247/38.webp",
      "/poetry/scenes/poem_h1_247/39.webp",
      "/poetry/scenes/poem_h1_247/40.webp",
      "/poetry/scenes/poem_h1_247/41.webp",
      "/poetry/scenes/poem_h1_247/42.webp",
      "/poetry/scenes/poem_h1_247/43.webp",
      "/poetry/scenes/poem_h1_247/44.webp",
      "/poetry/scenes/poem_h1_247/45.webp"
    ],
    "audio": "/poetry/audio/poem_h1_247.mp3"
  },
  "poem_h1_208": {
    "icon": "/poetry/icons/poem_h1_208.png",
    "scenes": [
      "/poetry/scenes/poem_h1_208/01.webp",
      "/poetry/scenes/poem_h1_208/02.webp",
      "/poetry/scenes/poem_h1_208/03.webp",
      "/poetry/scenes/poem_h1_208/04.webp",
      "/poetry/scenes/poem_h1_208/05.webp",
      "/poetry/scenes/poem_h1_208/06.webp",
      "/poetry/scenes/poem_h1_208/07.webp",
      "/poetry/scenes/poem_h1_208/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_208.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_208/01.mp3",
      "/poetry/audio-lines/poem_h1_208/02.mp3",
      "/poetry/audio-lines/poem_h1_208/03.mp3",
      "/poetry/audio-lines/poem_h1_208/04.mp3",
      "/poetry/audio-lines/poem_h1_208/05.mp3",
      "/poetry/audio-lines/poem_h1_208/06.mp3",
      "/poetry/audio-lines/poem_h1_208/07.mp3",
      "/poetry/audio-lines/poem_h1_208/08.mp3"
    ]
  },
  "poem_h1_248": {
    "icon": "/poetry/icons/poem_h1_248.png",
    "scenes": [
      "/poetry/scenes/poem_h1_248/01.webp",
      "/poetry/scenes/poem_h1_248/02.webp",
      "/poetry/scenes/poem_h1_248/03.webp",
      "/poetry/scenes/poem_h1_248/04.webp",
      "/poetry/scenes/poem_h1_248/05.webp",
      "/poetry/scenes/poem_h1_248/06.webp",
      "/poetry/scenes/poem_h1_248/07.webp",
      "/poetry/scenes/poem_h1_248/08.webp",
      "/poetry/scenes/poem_h1_248/09.webp",
      "/poetry/scenes/poem_h1_248/10.webp",
      "/poetry/scenes/poem_h1_248/11.webp",
      "/poetry/scenes/poem_h1_248/12.webp",
      "/poetry/scenes/poem_h1_248/13.webp",
      "/poetry/scenes/poem_h1_248/14.webp",
      "/poetry/scenes/poem_h1_248/15.webp",
      "/poetry/scenes/poem_h1_248/16.webp",
      "/poetry/scenes/poem_h1_248/17.webp",
      "/poetry/scenes/poem_h1_248/18.webp",
      "/poetry/scenes/poem_h1_248/19.webp",
      "/poetry/scenes/poem_h1_248/20.webp",
      "/poetry/scenes/poem_h1_248/21.webp",
      "/poetry/scenes/poem_h1_248/22.webp",
      "/poetry/scenes/poem_h1_248/23.webp",
      "/poetry/scenes/poem_h1_248/24.webp",
      "/poetry/scenes/poem_h1_248/25.webp",
      "/poetry/scenes/poem_h1_248/26.webp",
      "/poetry/scenes/poem_h1_248/27.webp",
      "/poetry/scenes/poem_h1_248/28.webp",
      "/poetry/scenes/poem_h1_248/29.webp",
      "/poetry/scenes/poem_h1_248/30.webp",
      "/poetry/scenes/poem_h1_248/31.webp",
      "/poetry/scenes/poem_h1_248/32.webp",
      "/poetry/scenes/poem_h1_248/33.webp",
      "/poetry/scenes/poem_h1_248/34.webp",
      "/poetry/scenes/poem_h1_248/35.webp",
      "/poetry/scenes/poem_h1_248/36.webp",
      "/poetry/scenes/poem_h1_248/37.webp",
      "/poetry/scenes/poem_h1_248/38.webp",
      "/poetry/scenes/poem_h1_248/39.webp",
      "/poetry/scenes/poem_h1_248/40.webp",
      "/poetry/scenes/poem_h1_248/41.webp",
      "/poetry/scenes/poem_h1_248/42.webp",
      "/poetry/scenes/poem_h1_248/43.webp",
      "/poetry/scenes/poem_h1_248/44.webp",
      "/poetry/scenes/poem_h1_248/45.webp",
      "/poetry/scenes/poem_h1_248/46.webp",
      "/poetry/scenes/poem_h1_248/47.webp",
      "/poetry/scenes/poem_h1_248/48.webp",
      "/poetry/scenes/poem_h1_248/49.webp",
      "/poetry/scenes/poem_h1_248/50.webp",
      "/poetry/scenes/poem_h1_248/51.webp",
      "/poetry/scenes/poem_h1_248/52.webp",
      "/poetry/scenes/poem_h1_248/53.webp",
      "/poetry/scenes/poem_h1_248/54.webp",
      "/poetry/scenes/poem_h1_248/55.webp",
      "/poetry/scenes/poem_h1_248/56.webp",
      "/poetry/scenes/poem_h1_248/57.webp",
      "/poetry/scenes/poem_h1_248/58.webp",
      "/poetry/scenes/poem_h1_248/59.webp",
      "/poetry/scenes/poem_h1_248/60.webp",
      "/poetry/scenes/poem_h1_248/61.webp",
      "/poetry/scenes/poem_h1_248/62.webp",
      "/poetry/scenes/poem_h1_248/63.webp",
      "/poetry/scenes/poem_h1_248/64.webp",
      "/poetry/scenes/poem_h1_248/65.webp",
      "/poetry/scenes/poem_h1_248/66.webp",
      "/poetry/scenes/poem_h1_248/67.webp",
      "/poetry/scenes/poem_h1_248/68.webp",
      "/poetry/scenes/poem_h1_248/69.webp",
      "/poetry/scenes/poem_h1_248/70.webp",
      "/poetry/scenes/poem_h1_248/71.webp",
      "/poetry/scenes/poem_h1_248/72.webp",
      "/poetry/scenes/poem_h1_248/73.webp",
      "/poetry/scenes/poem_h1_248/74.webp",
      "/poetry/scenes/poem_h1_248/75.webp",
      "/poetry/scenes/poem_h1_248/76.webp",
      "/poetry/scenes/poem_h1_248/77.webp",
      "/poetry/scenes/poem_h1_248/78.webp",
      "/poetry/scenes/poem_h1_248/79.webp",
      "/poetry/scenes/poem_h1_248/80.webp",
      "/poetry/scenes/poem_h1_248/81.webp",
      "/poetry/scenes/poem_h1_248/82.webp",
      "/poetry/scenes/poem_h1_248/83.webp",
      "/poetry/scenes/poem_h1_248/84.webp",
      "/poetry/scenes/poem_h1_248/85.webp",
      "/poetry/scenes/poem_h1_248/86.webp",
      "/poetry/scenes/poem_h1_248/87.webp",
      "/poetry/scenes/poem_h1_248/88.webp",
      "/poetry/scenes/poem_h1_248/89.webp",
      "/poetry/scenes/poem_h1_248/90.webp",
      "/poetry/scenes/poem_h1_248/91.webp",
      "/poetry/scenes/poem_h1_248/92.webp",
      "/poetry/scenes/poem_h1_248/93.webp",
      "/poetry/scenes/poem_h1_248/94.webp",
      "/poetry/scenes/poem_h1_248/95.webp",
      "/poetry/scenes/poem_h1_248/96.webp",
      "/poetry/scenes/poem_h1_248/97.webp",
      "/poetry/scenes/poem_h1_248/98.webp",
      "/poetry/scenes/poem_h1_248/99.webp",
      "/poetry/scenes/poem_h1_248/100.webp",
      "/poetry/scenes/poem_h1_248/101.webp",
      "/poetry/scenes/poem_h1_248/102.webp",
      "/poetry/scenes/poem_h1_248/103.webp",
      "/poetry/scenes/poem_h1_248/104.webp",
      "/poetry/scenes/poem_h1_248/105.webp",
      "/poetry/scenes/poem_h1_248/106.webp",
      "/poetry/scenes/poem_h1_248/107.webp",
      "/poetry/scenes/poem_h1_248/108.webp",
      "/poetry/scenes/poem_h1_248/109.webp",
      "/poetry/scenes/poem_h1_248/110.webp",
      "/poetry/scenes/poem_h1_248/111.webp",
      "/poetry/scenes/poem_h1_248/112.webp",
      "/poetry/scenes/poem_h1_248/113.webp",
      "/poetry/scenes/poem_h1_248/114.webp"
    ],
    "audio": "/poetry/audio/poem_h1_248.mp3"
  },
  "poem_h1_249": {
    "icon": "/poetry/icons/poem_h1_249.png",
    "scenes": [
      "/poetry/scenes/poem_h1_249/01.webp",
      "/poetry/scenes/poem_h1_249/02.webp",
      "/poetry/scenes/poem_h1_249/03.webp",
      "/poetry/scenes/poem_h1_249/04.webp",
      "/poetry/scenes/poem_h1_249/05.webp",
      "/poetry/scenes/poem_h1_249/06.webp",
      "/poetry/scenes/poem_h1_249/07.webp",
      "/poetry/scenes/poem_h1_249/08.webp",
      "/poetry/scenes/poem_h1_249/09.webp",
      "/poetry/scenes/poem_h1_249/10.webp",
      "/poetry/scenes/poem_h1_249/11.webp",
      "/poetry/scenes/poem_h1_249/12.webp",
      "/poetry/scenes/poem_h1_249/13.webp",
      "/poetry/scenes/poem_h1_249/14.webp",
      "/poetry/scenes/poem_h1_249/15.webp",
      "/poetry/scenes/poem_h1_249/16.webp",
      "/poetry/scenes/poem_h1_249/17.webp",
      "/poetry/scenes/poem_h1_249/18.webp",
      "/poetry/scenes/poem_h1_249/19.webp",
      "/poetry/scenes/poem_h1_249/20.webp",
      "/poetry/scenes/poem_h1_249/21.webp",
      "/poetry/scenes/poem_h1_249/22.webp"
    ],
    "audio": "/poetry/audio/poem_h1_249.mp3"
  },
  "poem_h1_250": {
    "icon": "/poetry/icons/poem_h1_250.png",
    "scenes": [
      "/poetry/scenes/poem_h1_250/01.webp",
      "/poetry/scenes/poem_h1_250/02.webp",
      "/poetry/scenes/poem_h1_250/03.webp",
      "/poetry/scenes/poem_h1_250/04.webp",
      "/poetry/scenes/poem_h1_250/05.webp",
      "/poetry/scenes/poem_h1_250/06.webp",
      "/poetry/scenes/poem_h1_250/07.webp",
      "/poetry/scenes/poem_h1_250/08.webp",
      "/poetry/scenes/poem_h1_250/09.webp",
      "/poetry/scenes/poem_h1_250/10.webp",
      "/poetry/scenes/poem_h1_250/11.webp",
      "/poetry/scenes/poem_h1_250/12.webp",
      "/poetry/scenes/poem_h1_250/13.webp",
      "/poetry/scenes/poem_h1_250/14.webp",
      "/poetry/scenes/poem_h1_250/15.webp",
      "/poetry/scenes/poem_h1_250/16.webp",
      "/poetry/scenes/poem_h1_250/17.webp",
      "/poetry/scenes/poem_h1_250/18.webp",
      "/poetry/scenes/poem_h1_250/19.webp",
      "/poetry/scenes/poem_h1_250/20.webp",
      "/poetry/scenes/poem_h1_250/21.webp",
      "/poetry/scenes/poem_h1_250/22.webp",
      "/poetry/scenes/poem_h1_250/23.webp",
      "/poetry/scenes/poem_h1_250/24.webp"
    ],
    "audio": "/poetry/audio/poem_h1_250.mp3"
  },
  "poem_h1_251": {
    "icon": "/poetry/icons/poem_h1_251.png",
    "scenes": [
      "/poetry/scenes/poem_h1_251/01.webp",
      "/poetry/scenes/poem_h1_251/02.webp",
      "/poetry/scenes/poem_h1_251/03.webp",
      "/poetry/scenes/poem_h1_251/04.webp",
      "/poetry/scenes/poem_h1_251/05.webp",
      "/poetry/scenes/poem_h1_251/06.webp",
      "/poetry/scenes/poem_h1_251/07.webp",
      "/poetry/scenes/poem_h1_251/08.webp",
      "/poetry/scenes/poem_h1_251/09.webp",
      "/poetry/scenes/poem_h1_251/10.webp",
      "/poetry/scenes/poem_h1_251/11.webp",
      "/poetry/scenes/poem_h1_251/12.webp",
      "/poetry/scenes/poem_h1_251/13.webp",
      "/poetry/scenes/poem_h1_251/14.webp",
      "/poetry/scenes/poem_h1_251/15.webp",
      "/poetry/scenes/poem_h1_251/16.webp",
      "/poetry/scenes/poem_h1_251/17.webp",
      "/poetry/scenes/poem_h1_251/18.webp",
      "/poetry/scenes/poem_h1_251/19.webp"
    ],
    "audio": "/poetry/audio/poem_h1_251.mp3"
  },
  "poem_h1_205": {
    "icon": "/poetry/icons/poem_h1_205.png",
    "scenes": [
      "/poetry/scenes/poem_h1_205/01.webp",
      "/poetry/scenes/poem_h1_205/02.webp",
      "/poetry/scenes/poem_h1_205/03.webp",
      "/poetry/scenes/poem_h1_205/04.webp",
      "/poetry/scenes/poem_h1_205/05.webp",
      "/poetry/scenes/poem_h1_205/06.webp",
      "/poetry/scenes/poem_h1_205/07.webp",
      "/poetry/scenes/poem_h1_205/08.webp",
      "/poetry/scenes/poem_h1_205/09.webp",
      "/poetry/scenes/poem_h1_205/10.webp",
      "/poetry/scenes/poem_h1_205/11.webp",
      "/poetry/scenes/poem_h1_205/12.webp"
    ],
    "audio": "/poetry/audio/poem_h1_205.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_205/01.mp3",
      "/poetry/audio-lines/poem_h1_205/02.mp3",
      "/poetry/audio-lines/poem_h1_205/03.mp3",
      "/poetry/audio-lines/poem_h1_205/04.mp3",
      "/poetry/audio-lines/poem_h1_205/05.mp3",
      "/poetry/audio-lines/poem_h1_205/06.mp3",
      "/poetry/audio-lines/poem_h1_205/07.mp3",
      "/poetry/audio-lines/poem_h1_205/08.mp3",
      "/poetry/audio-lines/poem_h1_205/09.mp3",
      "/poetry/audio-lines/poem_h1_205/10.mp3",
      "/poetry/audio-lines/poem_h1_205/11.mp3",
      "/poetry/audio-lines/poem_h1_205/12.mp3"
    ]
  },
  "poem_h1_200": {
    "icon": "/poetry/icons/poem_h1_200.png",
    "scenes": [
      "/poetry/scenes/poem_h1_200/01.webp",
      "/poetry/scenes/poem_h1_200/02.webp",
      "/poetry/scenes/poem_h1_200/03.webp",
      "/poetry/scenes/poem_h1_200/04.webp",
      "/poetry/scenes/poem_h1_200/05.webp",
      "/poetry/scenes/poem_h1_200/06.webp",
      "/poetry/scenes/poem_h1_200/07.webp",
      "/poetry/scenes/poem_h1_200/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_200.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_200/01.mp3",
      "/poetry/audio-lines/poem_h1_200/02.mp3",
      "/poetry/audio-lines/poem_h1_200/03.mp3",
      "/poetry/audio-lines/poem_h1_200/04.mp3",
      "/poetry/audio-lines/poem_h1_200/05.mp3",
      "/poetry/audio-lines/poem_h1_200/06.mp3",
      "/poetry/audio-lines/poem_h1_200/07.mp3",
      "/poetry/audio-lines/poem_h1_200/08.mp3"
    ]
  },
  "poem_h1_221": {
    "icon": "/poetry/icons/poem_h1_221.png",
    "scenes": [
      "/poetry/scenes/poem_h1_221/01.webp",
      "/poetry/scenes/poem_h1_221/02.webp",
      "/poetry/scenes/poem_h1_221/03.webp",
      "/poetry/scenes/poem_h1_221/04.webp",
      "/poetry/scenes/poem_h1_221/05.webp",
      "/poetry/scenes/poem_h1_221/06.webp",
      "/poetry/scenes/poem_h1_221/07.webp",
      "/poetry/scenes/poem_h1_221/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_221.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_221/01.mp3",
      "/poetry/audio-lines/poem_h1_221/02.mp3",
      "/poetry/audio-lines/poem_h1_221/03.mp3",
      "/poetry/audio-lines/poem_h1_221/04.mp3",
      "/poetry/audio-lines/poem_h1_221/05.mp3",
      "/poetry/audio-lines/poem_h1_221/06.mp3",
      "/poetry/audio-lines/poem_h1_221/07.mp3",
      "/poetry/audio-lines/poem_h1_221/08.mp3"
    ]
  },
  "poem_h1_216": {
    "icon": "/poetry/icons/poem_h1_216.png",
    "scenes": [
      "/poetry/scenes/poem_h1_216/01.webp",
      "/poetry/scenes/poem_h1_216/02.webp",
      "/poetry/scenes/poem_h1_216/03.webp",
      "/poetry/scenes/poem_h1_216/04.webp",
      "/poetry/scenes/poem_h1_216/05.webp",
      "/poetry/scenes/poem_h1_216/06.webp",
      "/poetry/scenes/poem_h1_216/07.webp",
      "/poetry/scenes/poem_h1_216/08.webp",
      "/poetry/scenes/poem_h1_216/09.webp",
      "/poetry/scenes/poem_h1_216/10.webp"
    ],
    "audio": "/poetry/audio/poem_h1_216.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_216/01.mp3",
      "/poetry/audio-lines/poem_h1_216/02.mp3",
      "/poetry/audio-lines/poem_h1_216/03.mp3",
      "/poetry/audio-lines/poem_h1_216/04.mp3",
      "/poetry/audio-lines/poem_h1_216/05.mp3",
      "/poetry/audio-lines/poem_h1_216/06.mp3",
      "/poetry/audio-lines/poem_h1_216/07.mp3",
      "/poetry/audio-lines/poem_h1_216/08.mp3",
      "/poetry/audio-lines/poem_h1_216/09.mp3",
      "/poetry/audio-lines/poem_h1_216/10.mp3"
    ]
  },
  "poem_h1_197": {
    "icon": "/poetry/icons/poem_h1_197.png",
    "scenes": [
      "/poetry/scenes/poem_h1_197/01.webp",
      "/poetry/scenes/poem_h1_197/02.webp",
      "/poetry/scenes/poem_h1_197/03.webp",
      "/poetry/scenes/poem_h1_197/04.webp",
      "/poetry/scenes/poem_h1_197/05.webp",
      "/poetry/scenes/poem_h1_197/06.webp",
      "/poetry/scenes/poem_h1_197/07.webp",
      "/poetry/scenes/poem_h1_197/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_197.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_197/01.mp3",
      "/poetry/audio-lines/poem_h1_197/02.mp3",
      "/poetry/audio-lines/poem_h1_197/03.mp3",
      "/poetry/audio-lines/poem_h1_197/04.mp3",
      "/poetry/audio-lines/poem_h1_197/05.mp3",
      "/poetry/audio-lines/poem_h1_197/06.mp3",
      "/poetry/audio-lines/poem_h1_197/07.mp3",
      "/poetry/audio-lines/poem_h1_197/08.mp3"
    ]
  },
  "poem_h1_252": {
    "icon": "/poetry/icons/poem_h1_252.png",
    "scenes": [
      "/poetry/scenes/poem_h1_252/01.webp",
      "/poetry/scenes/poem_h1_252/02.webp",
      "/poetry/scenes/poem_h1_252/03.webp",
      "/poetry/scenes/poem_h1_252/04.webp",
      "/poetry/scenes/poem_h1_252/05.webp",
      "/poetry/scenes/poem_h1_252/06.webp",
      "/poetry/scenes/poem_h1_252/07.webp",
      "/poetry/scenes/poem_h1_252/08.webp",
      "/poetry/scenes/poem_h1_252/09.webp",
      "/poetry/scenes/poem_h1_252/10.webp",
      "/poetry/scenes/poem_h1_252/11.webp",
      "/poetry/scenes/poem_h1_252/12.webp",
      "/poetry/scenes/poem_h1_252/13.webp",
      "/poetry/scenes/poem_h1_252/14.webp",
      "/poetry/scenes/poem_h1_252/15.webp",
      "/poetry/scenes/poem_h1_252/16.webp",
      "/poetry/scenes/poem_h1_252/17.webp",
      "/poetry/scenes/poem_h1_252/18.webp",
      "/poetry/scenes/poem_h1_252/19.webp",
      "/poetry/scenes/poem_h1_252/20.webp",
      "/poetry/scenes/poem_h1_252/21.webp",
      "/poetry/scenes/poem_h1_252/22.webp"
    ],
    "audio": "/poetry/audio/poem_h1_252.mp3"
  },
  "poem_h1_253": {
    "icon": "/poetry/icons/poem_h1_253.png",
    "scenes": [
      "/poetry/scenes/poem_h1_253/01.webp",
      "/poetry/scenes/poem_h1_253/02.webp",
      "/poetry/scenes/poem_h1_253/03.webp",
      "/poetry/scenes/poem_h1_253/04.webp",
      "/poetry/scenes/poem_h1_253/05.webp",
      "/poetry/scenes/poem_h1_253/06.webp",
      "/poetry/scenes/poem_h1_253/07.webp",
      "/poetry/scenes/poem_h1_253/08.webp",
      "/poetry/scenes/poem_h1_253/09.webp",
      "/poetry/scenes/poem_h1_253/10.webp",
      "/poetry/scenes/poem_h1_253/11.webp",
      "/poetry/scenes/poem_h1_253/12.webp",
      "/poetry/scenes/poem_h1_253/13.webp",
      "/poetry/scenes/poem_h1_253/14.webp",
      "/poetry/scenes/poem_h1_253/15.webp",
      "/poetry/scenes/poem_h1_253/16.webp",
      "/poetry/scenes/poem_h1_253/17.webp",
      "/poetry/scenes/poem_h1_253/18.webp",
      "/poetry/scenes/poem_h1_253/19.webp",
      "/poetry/scenes/poem_h1_253/20.webp"
    ],
    "audio": "/poetry/audio/poem_h1_253.mp3"
  },
  "poem_h1_222": {
    "icon": "/poetry/icons/poem_h1_222.png",
    "scenes": [
      "/poetry/scenes/poem_h1_222/01.webp",
      "/poetry/scenes/poem_h1_222/02.webp",
      "/poetry/scenes/poem_h1_222/03.webp",
      "/poetry/scenes/poem_h1_222/04.webp",
      "/poetry/scenes/poem_h1_222/05.webp",
      "/poetry/scenes/poem_h1_222/06.webp",
      "/poetry/scenes/poem_h1_222/07.webp",
      "/poetry/scenes/poem_h1_222/08.webp",
      "/poetry/scenes/poem_h1_222/09.webp"
    ],
    "audio": "/poetry/audio/poem_h1_222.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_222/01.mp3",
      "/poetry/audio-lines/poem_h1_222/02.mp3",
      "/poetry/audio-lines/poem_h1_222/03.mp3",
      "/poetry/audio-lines/poem_h1_222/04.mp3",
      "/poetry/audio-lines/poem_h1_222/05.mp3",
      "/poetry/audio-lines/poem_h1_222/06.mp3",
      "/poetry/audio-lines/poem_h1_222/07.mp3",
      "/poetry/audio-lines/poem_h1_222/08.mp3",
      "/poetry/audio-lines/poem_h1_222/09.mp3"
    ]
  },
  "poem_h1_196": {
    "icon": "/poetry/icons/poem_h1_196.png",
    "scenes": [
      "/poetry/scenes/poem_h1_196/01.webp",
      "/poetry/scenes/poem_h1_196/02.webp",
      "/poetry/scenes/poem_h1_196/03.webp",
      "/poetry/scenes/poem_h1_196/04.webp"
    ],
    "audio": "/poetry/audio/poem_h1_196.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_196/01.mp3",
      "/poetry/audio-lines/poem_h1_196/02.mp3",
      "/poetry/audio-lines/poem_h1_196/03.mp3",
      "/poetry/audio-lines/poem_h1_196/04.mp3"
    ]
  },
  "poem_h1_199": {
    "icon": "/poetry/icons/poem_h1_199.png",
    "scenes": [
      "/poetry/scenes/poem_h1_199/01.webp",
      "/poetry/scenes/poem_h1_199/02.webp",
      "/poetry/scenes/poem_h1_199/03.webp",
      "/poetry/scenes/poem_h1_199/04.webp",
      "/poetry/scenes/poem_h1_199/05.webp",
      "/poetry/scenes/poem_h1_199/06.webp",
      "/poetry/scenes/poem_h1_199/07.webp",
      "/poetry/scenes/poem_h1_199/08.webp"
    ],
    "audio": "/poetry/audio/poem_h1_199.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h1_199/01.mp3",
      "/poetry/audio-lines/poem_h1_199/02.mp3",
      "/poetry/audio-lines/poem_h1_199/03.mp3",
      "/poetry/audio-lines/poem_h1_199/04.mp3",
      "/poetry/audio-lines/poem_h1_199/05.mp3",
      "/poetry/audio-lines/poem_h1_199/06.mp3",
      "/poetry/audio-lines/poem_h1_199/07.mp3",
      "/poetry/audio-lines/poem_h1_199/08.mp3"
    ]
  },
  "poem_h2_223": {
    "icon": "/poetry/icons/poem_h2_223.png",
    "scenes": [
      "/poetry/scenes/poem_h2_223/01.webp",
      "/poetry/scenes/poem_h2_223/02.webp",
      "/poetry/scenes/poem_h2_223/03.webp",
      "/poetry/scenes/poem_h2_223/04.webp",
      "/poetry/scenes/poem_h2_223/05.webp",
      "/poetry/scenes/poem_h2_223/06.webp",
      "/poetry/scenes/poem_h2_223/07.webp",
      "/poetry/scenes/poem_h2_223/08.webp",
      "/poetry/scenes/poem_h2_223/09.webp",
      "/poetry/scenes/poem_h2_223/10.webp",
      "/poetry/scenes/poem_h2_223/11.webp",
      "/poetry/scenes/poem_h2_223/12.webp",
      "/poetry/scenes/poem_h2_223/13.webp",
      "/poetry/scenes/poem_h2_223/14.webp",
      "/poetry/scenes/poem_h2_223/15.webp"
    ],
    "audio": "/poetry/audio/poem_h2_223.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_223/01.mp3",
      "/poetry/audio-lines/poem_h2_223/02.mp3",
      "/poetry/audio-lines/poem_h2_223/03.mp3",
      "/poetry/audio-lines/poem_h2_223/04.mp3",
      "/poetry/audio-lines/poem_h2_223/05.mp3",
      "/poetry/audio-lines/poem_h2_223/06.mp3",
      "/poetry/audio-lines/poem_h2_223/07.mp3",
      "/poetry/audio-lines/poem_h2_223/08.mp3",
      "/poetry/audio-lines/poem_h2_223/09.mp3",
      "/poetry/audio-lines/poem_h2_223/10.mp3",
      "/poetry/audio-lines/poem_h2_223/11.mp3",
      "/poetry/audio-lines/poem_h2_223/12.mp3",
      "/poetry/audio-lines/poem_h2_223/13.mp3",
      "/poetry/audio-lines/poem_h2_223/14.mp3",
      "/poetry/audio-lines/poem_h2_223/15.mp3"
    ]
  },
  "poem_h2_254": {
    "icon": "/poetry/icons/poem_h2_254.png",
    "scenes": [
      "/poetry/scenes/poem_h2_254/01.webp",
      "/poetry/scenes/poem_h2_254/02.webp",
      "/poetry/scenes/poem_h2_254/03.webp",
      "/poetry/scenes/poem_h2_254/04.webp",
      "/poetry/scenes/poem_h2_254/05.webp",
      "/poetry/scenes/poem_h2_254/06.webp",
      "/poetry/scenes/poem_h2_254/07.webp",
      "/poetry/scenes/poem_h2_254/08.webp",
      "/poetry/scenes/poem_h2_254/09.webp",
      "/poetry/scenes/poem_h2_254/10.webp",
      "/poetry/scenes/poem_h2_254/11.webp",
      "/poetry/scenes/poem_h2_254/12.webp",
      "/poetry/scenes/poem_h2_254/13.webp",
      "/poetry/scenes/poem_h2_254/14.webp",
      "/poetry/scenes/poem_h2_254/15.webp",
      "/poetry/scenes/poem_h2_254/16.webp",
      "/poetry/scenes/poem_h2_254/17.webp",
      "/poetry/scenes/poem_h2_254/18.webp",
      "/poetry/scenes/poem_h2_254/19.webp",
      "/poetry/scenes/poem_h2_254/20.webp",
      "/poetry/scenes/poem_h2_254/21.webp",
      "/poetry/scenes/poem_h2_254/22.webp",
      "/poetry/scenes/poem_h2_254/23.webp",
      "/poetry/scenes/poem_h2_254/24.webp",
      "/poetry/scenes/poem_h2_254/25.webp",
      "/poetry/scenes/poem_h2_254/26.webp",
      "/poetry/scenes/poem_h2_254/27.webp",
      "/poetry/scenes/poem_h2_254/28.webp",
      "/poetry/scenes/poem_h2_254/29.webp",
      "/poetry/scenes/poem_h2_254/30.webp",
      "/poetry/scenes/poem_h2_254/31.webp",
      "/poetry/scenes/poem_h2_254/32.webp",
      "/poetry/scenes/poem_h2_254/33.webp",
      "/poetry/scenes/poem_h2_254/34.webp",
      "/poetry/scenes/poem_h2_254/35.webp",
      "/poetry/scenes/poem_h2_254/36.webp"
    ],
    "audio": "/poetry/audio/poem_h2_254.mp3"
  },
  "poem_h2_255": {
    "icon": "/poetry/icons/poem_h2_255.png",
    "scenes": [
      "/poetry/scenes/poem_h2_255/01.webp",
      "/poetry/scenes/poem_h2_255/02.webp",
      "/poetry/scenes/poem_h2_255/03.webp",
      "/poetry/scenes/poem_h2_255/04.webp",
      "/poetry/scenes/poem_h2_255/05.webp",
      "/poetry/scenes/poem_h2_255/06.webp",
      "/poetry/scenes/poem_h2_255/07.webp",
      "/poetry/scenes/poem_h2_255/08.webp",
      "/poetry/scenes/poem_h2_255/09.webp",
      "/poetry/scenes/poem_h2_255/10.webp",
      "/poetry/scenes/poem_h2_255/11.webp",
      "/poetry/scenes/poem_h2_255/12.webp",
      "/poetry/scenes/poem_h2_255/13.webp",
      "/poetry/scenes/poem_h2_255/14.webp",
      "/poetry/scenes/poem_h2_255/15.webp",
      "/poetry/scenes/poem_h2_255/16.webp",
      "/poetry/scenes/poem_h2_255/17.webp",
      "/poetry/scenes/poem_h2_255/18.webp",
      "/poetry/scenes/poem_h2_255/19.webp",
      "/poetry/scenes/poem_h2_255/20.webp",
      "/poetry/scenes/poem_h2_255/21.webp",
      "/poetry/scenes/poem_h2_255/22.webp",
      "/poetry/scenes/poem_h2_255/23.webp",
      "/poetry/scenes/poem_h2_255/24.webp",
      "/poetry/scenes/poem_h2_255/25.webp",
      "/poetry/scenes/poem_h2_255/26.webp",
      "/poetry/scenes/poem_h2_255/27.webp"
    ],
    "audio": "/poetry/audio/poem_h2_255.mp3"
  },
  "poem_h2_226": {
    "icon": "/poetry/icons/poem_h2_226.png",
    "scenes": [
      "/poetry/scenes/poem_h2_226/01.webp",
      "/poetry/scenes/poem_h2_226/02.webp",
      "/poetry/scenes/poem_h2_226/03.webp",
      "/poetry/scenes/poem_h2_226/04.webp",
      "/poetry/scenes/poem_h2_226/05.webp",
      "/poetry/scenes/poem_h2_226/06.webp",
      "/poetry/scenes/poem_h2_226/07.webp",
      "/poetry/scenes/poem_h2_226/08.webp",
      "/poetry/scenes/poem_h2_226/09.webp",
      "/poetry/scenes/poem_h2_226/10.webp",
      "/poetry/scenes/poem_h2_226/11.webp",
      "/poetry/scenes/poem_h2_226/12.webp",
      "/poetry/scenes/poem_h2_226/13.webp",
      "/poetry/scenes/poem_h2_226/14.webp",
      "/poetry/scenes/poem_h2_226/15.webp",
      "/poetry/scenes/poem_h2_226/16.webp"
    ],
    "audio": "/poetry/audio/poem_h2_226.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_226/01.mp3",
      "/poetry/audio-lines/poem_h2_226/02.mp3",
      "/poetry/audio-lines/poem_h2_226/03.mp3",
      "/poetry/audio-lines/poem_h2_226/04.mp3",
      "/poetry/audio-lines/poem_h2_226/05.mp3",
      "/poetry/audio-lines/poem_h2_226/06.mp3",
      "/poetry/audio-lines/poem_h2_226/07.mp3",
      "/poetry/audio-lines/poem_h2_226/08.mp3",
      "/poetry/audio-lines/poem_h2_226/09.mp3",
      "/poetry/audio-lines/poem_h2_226/10.mp3",
      "/poetry/audio-lines/poem_h2_226/11.mp3",
      "/poetry/audio-lines/poem_h2_226/12.mp3",
      "/poetry/audio-lines/poem_h2_226/13.mp3",
      "/poetry/audio-lines/poem_h2_226/14.mp3",
      "/poetry/audio-lines/poem_h2_226/15.mp3",
      "/poetry/audio-lines/poem_h2_226/16.mp3"
    ]
  },
  "poem_h2_256": {
    "icon": "/poetry/icons/poem_h2_256.png",
    "scenes": [
      "/poetry/scenes/poem_h2_256/01.webp",
      "/poetry/scenes/poem_h2_256/02.webp",
      "/poetry/scenes/poem_h2_256/03.webp",
      "/poetry/scenes/poem_h2_256/04.webp",
      "/poetry/scenes/poem_h2_256/05.webp",
      "/poetry/scenes/poem_h2_256/06.webp",
      "/poetry/scenes/poem_h2_256/07.webp",
      "/poetry/scenes/poem_h2_256/08.webp",
      "/poetry/scenes/poem_h2_256/09.webp",
      "/poetry/scenes/poem_h2_256/10.webp",
      "/poetry/scenes/poem_h2_256/11.webp",
      "/poetry/scenes/poem_h2_256/12.webp",
      "/poetry/scenes/poem_h2_256/13.webp",
      "/poetry/scenes/poem_h2_256/14.webp",
      "/poetry/scenes/poem_h2_256/15.webp",
      "/poetry/scenes/poem_h2_256/16.webp",
      "/poetry/scenes/poem_h2_256/17.webp",
      "/poetry/scenes/poem_h2_256/18.webp",
      "/poetry/scenes/poem_h2_256/19.webp",
      "/poetry/scenes/poem_h2_256/20.webp",
      "/poetry/scenes/poem_h2_256/21.webp",
      "/poetry/scenes/poem_h2_256/22.webp",
      "/poetry/scenes/poem_h2_256/23.webp",
      "/poetry/scenes/poem_h2_256/24.webp",
      "/poetry/scenes/poem_h2_256/25.webp",
      "/poetry/scenes/poem_h2_256/26.webp",
      "/poetry/scenes/poem_h2_256/27.webp",
      "/poetry/scenes/poem_h2_256/28.webp",
      "/poetry/scenes/poem_h2_256/29.webp",
      "/poetry/scenes/poem_h2_256/30.webp",
      "/poetry/scenes/poem_h2_256/31.webp",
      "/poetry/scenes/poem_h2_256/32.webp",
      "/poetry/scenes/poem_h2_256/33.webp"
    ],
    "audio": "/poetry/audio/poem_h2_256.mp3"
  },
  "poem_h2_257": {
    "icon": "/poetry/icons/poem_h2_257.png",
    "scenes": [
      "/poetry/scenes/poem_h2_257/01.webp",
      "/poetry/scenes/poem_h2_257/02.webp",
      "/poetry/scenes/poem_h2_257/03.webp",
      "/poetry/scenes/poem_h2_257/04.webp",
      "/poetry/scenes/poem_h2_257/05.webp",
      "/poetry/scenes/poem_h2_257/06.webp",
      "/poetry/scenes/poem_h2_257/07.webp",
      "/poetry/scenes/poem_h2_257/08.webp",
      "/poetry/scenes/poem_h2_257/09.webp",
      "/poetry/scenes/poem_h2_257/10.webp",
      "/poetry/scenes/poem_h2_257/11.webp",
      "/poetry/scenes/poem_h2_257/12.webp",
      "/poetry/scenes/poem_h2_257/13.webp",
      "/poetry/scenes/poem_h2_257/14.webp"
    ],
    "audio": "/poetry/audio/poem_h2_257.mp3"
  },
  "poem_h2_213": {
    "icon": "/poetry/icons/poem_h2_213.png",
    "scenes": [
      "/poetry/scenes/poem_h2_213/01.webp",
      "/poetry/scenes/poem_h2_213/02.webp",
      "/poetry/scenes/poem_h2_213/03.webp",
      "/poetry/scenes/poem_h2_213/04.webp",
      "/poetry/scenes/poem_h2_213/05.webp",
      "/poetry/scenes/poem_h2_213/06.webp",
      "/poetry/scenes/poem_h2_213/07.webp",
      "/poetry/scenes/poem_h2_213/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_213.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_213/01.mp3",
      "/poetry/audio-lines/poem_h2_213/02.mp3",
      "/poetry/audio-lines/poem_h2_213/03.mp3",
      "/poetry/audio-lines/poem_h2_213/04.mp3",
      "/poetry/audio-lines/poem_h2_213/05.mp3",
      "/poetry/audio-lines/poem_h2_213/06.mp3",
      "/poetry/audio-lines/poem_h2_213/07.mp3",
      "/poetry/audio-lines/poem_h2_213/08.mp3"
    ]
  },
  "poem_h2_217": {
    "icon": "/poetry/icons/poem_h2_217.png",
    "scenes": [
      "/poetry/scenes/poem_h2_217/01.webp",
      "/poetry/scenes/poem_h2_217/02.webp",
      "/poetry/scenes/poem_h2_217/03.webp",
      "/poetry/scenes/poem_h2_217/04.webp",
      "/poetry/scenes/poem_h2_217/05.webp",
      "/poetry/scenes/poem_h2_217/06.webp",
      "/poetry/scenes/poem_h2_217/07.webp",
      "/poetry/scenes/poem_h2_217/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_217.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_217/01.mp3",
      "/poetry/audio-lines/poem_h2_217/02.mp3",
      "/poetry/audio-lines/poem_h2_217/03.mp3",
      "/poetry/audio-lines/poem_h2_217/04.mp3",
      "/poetry/audio-lines/poem_h2_217/05.mp3",
      "/poetry/audio-lines/poem_h2_217/06.mp3",
      "/poetry/audio-lines/poem_h2_217/07.mp3",
      "/poetry/audio-lines/poem_h2_217/08.mp3"
    ]
  },
  "poem_h2_202": {
    "icon": "/poetry/icons/poem_h2_202.png",
    "scenes": [
      "/poetry/scenes/poem_h2_202/01.webp",
      "/poetry/scenes/poem_h2_202/02.webp",
      "/poetry/scenes/poem_h2_202/03.webp",
      "/poetry/scenes/poem_h2_202/04.webp",
      "/poetry/scenes/poem_h2_202/05.webp",
      "/poetry/scenes/poem_h2_202/06.webp",
      "/poetry/scenes/poem_h2_202/07.webp",
      "/poetry/scenes/poem_h2_202/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_202.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_202/01.mp3",
      "/poetry/audio-lines/poem_h2_202/02.mp3",
      "/poetry/audio-lines/poem_h2_202/03.mp3",
      "/poetry/audio-lines/poem_h2_202/04.mp3",
      "/poetry/audio-lines/poem_h2_202/05.mp3",
      "/poetry/audio-lines/poem_h2_202/06.mp3",
      "/poetry/audio-lines/poem_h2_202/07.mp3",
      "/poetry/audio-lines/poem_h2_202/08.mp3"
    ]
  },
  "poem_h2_203": {
    "icon": "/poetry/icons/poem_h2_203.png",
    "scenes": [
      "/poetry/scenes/poem_h2_203/01.webp",
      "/poetry/scenes/poem_h2_203/02.webp",
      "/poetry/scenes/poem_h2_203/03.webp",
      "/poetry/scenes/poem_h2_203/04.webp",
      "/poetry/scenes/poem_h2_203/05.webp",
      "/poetry/scenes/poem_h2_203/06.webp",
      "/poetry/scenes/poem_h2_203/07.webp",
      "/poetry/scenes/poem_h2_203/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_203.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_203/01.mp3",
      "/poetry/audio-lines/poem_h2_203/02.mp3",
      "/poetry/audio-lines/poem_h2_203/03.mp3",
      "/poetry/audio-lines/poem_h2_203/04.mp3",
      "/poetry/audio-lines/poem_h2_203/05.mp3",
      "/poetry/audio-lines/poem_h2_203/06.mp3",
      "/poetry/audio-lines/poem_h2_203/07.mp3",
      "/poetry/audio-lines/poem_h2_203/08.mp3"
    ]
  },
  "poem_h2_224": {
    "icon": "/poetry/icons/poem_h2_224.png",
    "scenes": [
      "/poetry/scenes/poem_h2_224/01.webp",
      "/poetry/scenes/poem_h2_224/02.webp",
      "/poetry/scenes/poem_h2_224/03.webp",
      "/poetry/scenes/poem_h2_224/04.webp",
      "/poetry/scenes/poem_h2_224/05.webp",
      "/poetry/scenes/poem_h2_224/06.webp",
      "/poetry/scenes/poem_h2_224/07.webp",
      "/poetry/scenes/poem_h2_224/08.webp",
      "/poetry/scenes/poem_h2_224/09.webp",
      "/poetry/scenes/poem_h2_224/10.webp",
      "/poetry/scenes/poem_h2_224/11.webp",
      "/poetry/scenes/poem_h2_224/12.webp"
    ],
    "audio": "/poetry/audio/poem_h2_224.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_224/01.mp3",
      "/poetry/audio-lines/poem_h2_224/02.mp3",
      "/poetry/audio-lines/poem_h2_224/03.mp3",
      "/poetry/audio-lines/poem_h2_224/04.mp3",
      "/poetry/audio-lines/poem_h2_224/05.mp3",
      "/poetry/audio-lines/poem_h2_224/06.mp3",
      "/poetry/audio-lines/poem_h2_224/07.mp3",
      "/poetry/audio-lines/poem_h2_224/08.mp3",
      "/poetry/audio-lines/poem_h2_224/09.mp3",
      "/poetry/audio-lines/poem_h2_224/10.mp3",
      "/poetry/audio-lines/poem_h2_224/11.mp3",
      "/poetry/audio-lines/poem_h2_224/12.mp3"
    ]
  },
  "poem_h2_225": {
    "icon": "/poetry/icons/poem_h2_225.png",
    "scenes": [
      "/poetry/scenes/poem_h2_225/01.webp",
      "/poetry/scenes/poem_h2_225/02.webp",
      "/poetry/scenes/poem_h2_225/03.webp",
      "/poetry/scenes/poem_h2_225/04.webp",
      "/poetry/scenes/poem_h2_225/05.webp",
      "/poetry/scenes/poem_h2_225/06.webp",
      "/poetry/scenes/poem_h2_225/07.webp",
      "/poetry/scenes/poem_h2_225/08.webp",
      "/poetry/scenes/poem_h2_225/09.webp",
      "/poetry/scenes/poem_h2_225/10.webp",
      "/poetry/scenes/poem_h2_225/11.webp",
      "/poetry/scenes/poem_h2_225/12.webp",
      "/poetry/scenes/poem_h2_225/13.webp",
      "/poetry/scenes/poem_h2_225/14.webp"
    ],
    "audio": "/poetry/audio/poem_h2_225.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_225/01.mp3",
      "/poetry/audio-lines/poem_h2_225/02.mp3",
      "/poetry/audio-lines/poem_h2_225/03.mp3",
      "/poetry/audio-lines/poem_h2_225/04.mp3",
      "/poetry/audio-lines/poem_h2_225/05.mp3",
      "/poetry/audio-lines/poem_h2_225/06.mp3",
      "/poetry/audio-lines/poem_h2_225/07.mp3",
      "/poetry/audio-lines/poem_h2_225/08.mp3",
      "/poetry/audio-lines/poem_h2_225/09.mp3",
      "/poetry/audio-lines/poem_h2_225/10.mp3",
      "/poetry/audio-lines/poem_h2_225/11.mp3",
      "/poetry/audio-lines/poem_h2_225/12.mp3",
      "/poetry/audio-lines/poem_h2_225/13.mp3",
      "/poetry/audio-lines/poem_h2_225/14.mp3"
    ]
  },
  "poem_h2_210": {
    "icon": "/poetry/icons/poem_h2_210.png",
    "scenes": [
      "/poetry/scenes/poem_h2_210/01.webp",
      "/poetry/scenes/poem_h2_210/02.webp",
      "/poetry/scenes/poem_h2_210/03.webp",
      "/poetry/scenes/poem_h2_210/04.webp",
      "/poetry/scenes/poem_h2_210/05.webp",
      "/poetry/scenes/poem_h2_210/06.webp",
      "/poetry/scenes/poem_h2_210/07.webp",
      "/poetry/scenes/poem_h2_210/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_210.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_210/01.mp3",
      "/poetry/audio-lines/poem_h2_210/02.mp3",
      "/poetry/audio-lines/poem_h2_210/03.mp3",
      "/poetry/audio-lines/poem_h2_210/04.mp3",
      "/poetry/audio-lines/poem_h2_210/05.mp3",
      "/poetry/audio-lines/poem_h2_210/06.mp3",
      "/poetry/audio-lines/poem_h2_210/07.mp3",
      "/poetry/audio-lines/poem_h2_210/08.mp3"
    ]
  },
  "poem_h2_201": {
    "icon": "/poetry/icons/poem_h2_201.png",
    "scenes": [
      "/poetry/scenes/poem_h2_201/01.webp",
      "/poetry/scenes/poem_h2_201/02.webp",
      "/poetry/scenes/poem_h2_201/03.webp",
      "/poetry/scenes/poem_h2_201/04.webp",
      "/poetry/scenes/poem_h2_201/05.webp",
      "/poetry/scenes/poem_h2_201/06.webp",
      "/poetry/scenes/poem_h2_201/07.webp",
      "/poetry/scenes/poem_h2_201/08.webp"
    ],
    "audio": "/poetry/audio/poem_h2_201.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h2_201/01.mp3",
      "/poetry/audio-lines/poem_h2_201/02.mp3",
      "/poetry/audio-lines/poem_h2_201/03.mp3",
      "/poetry/audio-lines/poem_h2_201/04.mp3",
      "/poetry/audio-lines/poem_h2_201/05.mp3",
      "/poetry/audio-lines/poem_h2_201/06.mp3",
      "/poetry/audio-lines/poem_h2_201/07.mp3",
      "/poetry/audio-lines/poem_h2_201/08.mp3"
    ]
  },
  "poem_h3_258": {
    "icon": "/poetry/icons/poem_h3_258.png",
    "scenes": [
      "/poetry/scenes/poem_h3_258/01.webp",
      "/poetry/scenes/poem_h3_258/02.webp",
      "/poetry/scenes/poem_h3_258/03.webp",
      "/poetry/scenes/poem_h3_258/04.webp",
      "/poetry/scenes/poem_h3_258/05.webp",
      "/poetry/scenes/poem_h3_258/06.webp",
      "/poetry/scenes/poem_h3_258/07.webp",
      "/poetry/scenes/poem_h3_258/08.webp",
      "/poetry/scenes/poem_h3_258/09.webp",
      "/poetry/scenes/poem_h3_258/10.webp",
      "/poetry/scenes/poem_h3_258/11.webp",
      "/poetry/scenes/poem_h3_258/12.webp",
      "/poetry/scenes/poem_h3_258/13.webp",
      "/poetry/scenes/poem_h3_258/14.webp",
      "/poetry/scenes/poem_h3_258/15.webp",
      "/poetry/scenes/poem_h3_258/16.webp",
      "/poetry/scenes/poem_h3_258/17.webp",
      "/poetry/scenes/poem_h3_258/18.webp",
      "/poetry/scenes/poem_h3_258/19.webp",
      "/poetry/scenes/poem_h3_258/20.webp",
      "/poetry/scenes/poem_h3_258/21.webp",
      "/poetry/scenes/poem_h3_258/22.webp",
      "/poetry/scenes/poem_h3_258/23.webp",
      "/poetry/scenes/poem_h3_258/24.webp",
      "/poetry/scenes/poem_h3_258/25.webp",
      "/poetry/scenes/poem_h3_258/26.webp",
      "/poetry/scenes/poem_h3_258/27.webp",
      "/poetry/scenes/poem_h3_258/28.webp",
      "/poetry/scenes/poem_h3_258/29.webp",
      "/poetry/scenes/poem_h3_258/30.webp",
      "/poetry/scenes/poem_h3_258/31.webp",
      "/poetry/scenes/poem_h3_258/32.webp",
      "/poetry/scenes/poem_h3_258/33.webp",
      "/poetry/scenes/poem_h3_258/34.webp",
      "/poetry/scenes/poem_h3_258/35.webp",
      "/poetry/scenes/poem_h3_258/36.webp",
      "/poetry/scenes/poem_h3_258/37.webp",
      "/poetry/scenes/poem_h3_258/38.webp",
      "/poetry/scenes/poem_h3_258/39.webp",
      "/poetry/scenes/poem_h3_258/40.webp",
      "/poetry/scenes/poem_h3_258/41.webp",
      "/poetry/scenes/poem_h3_258/42.webp",
      "/poetry/scenes/poem_h3_258/43.webp",
      "/poetry/scenes/poem_h3_258/44.webp",
      "/poetry/scenes/poem_h3_258/45.webp",
      "/poetry/scenes/poem_h3_258/46.webp",
      "/poetry/scenes/poem_h3_258/47.webp",
      "/poetry/scenes/poem_h3_258/48.webp",
      "/poetry/scenes/poem_h3_258/49.webp",
      "/poetry/scenes/poem_h3_258/50.webp",
      "/poetry/scenes/poem_h3_258/51.webp",
      "/poetry/scenes/poem_h3_258/52.webp",
      "/poetry/scenes/poem_h3_258/53.webp",
      "/poetry/scenes/poem_h3_258/54.webp",
      "/poetry/scenes/poem_h3_258/55.webp",
      "/poetry/scenes/poem_h3_258/56.webp",
      "/poetry/scenes/poem_h3_258/57.webp",
      "/poetry/scenes/poem_h3_258/58.webp",
      "/poetry/scenes/poem_h3_258/59.webp",
      "/poetry/scenes/poem_h3_258/60.webp"
    ],
    "audio": "/poetry/audio/poem_h3_258.mp3"
  },
  "poem_h3_259": {
    "icon": "/poetry/icons/poem_h3_259.png",
    "scenes": [
      "/poetry/scenes/poem_h3_259/01.webp",
      "/poetry/scenes/poem_h3_259/02.webp",
      "/poetry/scenes/poem_h3_259/03.webp",
      "/poetry/scenes/poem_h3_259/04.webp",
      "/poetry/scenes/poem_h3_259/05.webp",
      "/poetry/scenes/poem_h3_259/06.webp",
      "/poetry/scenes/poem_h3_259/07.webp",
      "/poetry/scenes/poem_h3_259/08.webp",
      "/poetry/scenes/poem_h3_259/09.webp",
      "/poetry/scenes/poem_h3_259/10.webp",
      "/poetry/scenes/poem_h3_259/11.webp",
      "/poetry/scenes/poem_h3_259/12.webp",
      "/poetry/scenes/poem_h3_259/13.webp",
      "/poetry/scenes/poem_h3_259/14.webp",
      "/poetry/scenes/poem_h3_259/15.webp",
      "/poetry/scenes/poem_h3_259/16.webp",
      "/poetry/scenes/poem_h3_259/17.webp",
      "/poetry/scenes/poem_h3_259/18.webp",
      "/poetry/scenes/poem_h3_259/19.webp",
      "/poetry/scenes/poem_h3_259/20.webp",
      "/poetry/scenes/poem_h3_259/21.webp",
      "/poetry/scenes/poem_h3_259/22.webp",
      "/poetry/scenes/poem_h3_259/23.webp",
      "/poetry/scenes/poem_h3_259/24.webp",
      "/poetry/scenes/poem_h3_259/25.webp",
      "/poetry/scenes/poem_h3_259/26.webp",
      "/poetry/scenes/poem_h3_259/27.webp",
      "/poetry/scenes/poem_h3_259/28.webp",
      "/poetry/scenes/poem_h3_259/29.webp",
      "/poetry/scenes/poem_h3_259/30.webp",
      "/poetry/scenes/poem_h3_259/31.webp",
      "/poetry/scenes/poem_h3_259/32.webp",
      "/poetry/scenes/poem_h3_259/33.webp",
      "/poetry/scenes/poem_h3_259/34.webp",
      "/poetry/scenes/poem_h3_259/35.webp",
      "/poetry/scenes/poem_h3_259/36.webp",
      "/poetry/scenes/poem_h3_259/37.webp",
      "/poetry/scenes/poem_h3_259/38.webp",
      "/poetry/scenes/poem_h3_259/39.webp",
      "/poetry/scenes/poem_h3_259/40.webp",
      "/poetry/scenes/poem_h3_259/41.webp",
      "/poetry/scenes/poem_h3_259/42.webp",
      "/poetry/scenes/poem_h3_259/43.webp",
      "/poetry/scenes/poem_h3_259/44.webp",
      "/poetry/scenes/poem_h3_259/45.webp",
      "/poetry/scenes/poem_h3_259/46.webp",
      "/poetry/scenes/poem_h3_259/47.webp",
      "/poetry/scenes/poem_h3_259/48.webp",
      "/poetry/scenes/poem_h3_259/49.webp",
      "/poetry/scenes/poem_h3_259/50.webp",
      "/poetry/scenes/poem_h3_259/51.webp",
      "/poetry/scenes/poem_h3_259/52.webp",
      "/poetry/scenes/poem_h3_259/53.webp",
      "/poetry/scenes/poem_h3_259/54.webp",
      "/poetry/scenes/poem_h3_259/55.webp",
      "/poetry/scenes/poem_h3_259/56.webp",
      "/poetry/scenes/poem_h3_259/57.webp",
      "/poetry/scenes/poem_h3_259/58.webp",
      "/poetry/scenes/poem_h3_259/59.webp",
      "/poetry/scenes/poem_h3_259/60.webp",
      "/poetry/scenes/poem_h3_259/61.webp",
      "/poetry/scenes/poem_h3_259/62.webp",
      "/poetry/scenes/poem_h3_259/63.webp",
      "/poetry/scenes/poem_h3_259/64.webp",
      "/poetry/scenes/poem_h3_259/65.webp",
      "/poetry/scenes/poem_h3_259/66.webp",
      "/poetry/scenes/poem_h3_259/67.webp",
      "/poetry/scenes/poem_h3_259/68.webp",
      "/poetry/scenes/poem_h3_259/69.webp",
      "/poetry/scenes/poem_h3_259/70.webp",
      "/poetry/scenes/poem_h3_259/71.webp",
      "/poetry/scenes/poem_h3_259/72.webp",
      "/poetry/scenes/poem_h3_259/73.webp",
      "/poetry/scenes/poem_h3_259/74.webp",
      "/poetry/scenes/poem_h3_259/75.webp",
      "/poetry/scenes/poem_h3_259/76.webp"
    ],
    "audio": "/poetry/audio/poem_h3_259.mp3"
  },
  "poem_h3_260": {
    "icon": "/poetry/icons/poem_h3_260.png",
    "audio": "/poetry/audio/poem_h3_260.mp3"
  },
  "poem_h3_261": {
    "icon": "/poetry/icons/poem_h3_261.png",
    "scenes": [
      "/poetry/scenes/poem_h3_261/01.webp",
      "/poetry/scenes/poem_h3_261/02.webp",
      "/poetry/scenes/poem_h3_261/03.webp",
      "/poetry/scenes/poem_h3_261/04.webp",
      "/poetry/scenes/poem_h3_261/05.webp",
      "/poetry/scenes/poem_h3_261/06.webp",
      "/poetry/scenes/poem_h3_261/07.webp",
      "/poetry/scenes/poem_h3_261/08.webp",
      "/poetry/scenes/poem_h3_261/09.webp",
      "/poetry/scenes/poem_h3_261/10.webp",
      "/poetry/scenes/poem_h3_261/11.webp",
      "/poetry/scenes/poem_h3_261/12.webp",
      "/poetry/scenes/poem_h3_261/13.webp",
      "/poetry/scenes/poem_h3_261/14.webp",
      "/poetry/scenes/poem_h3_261/15.webp",
      "/poetry/scenes/poem_h3_261/16.webp",
      "/poetry/scenes/poem_h3_261/17.webp",
      "/poetry/scenes/poem_h3_261/18.webp",
      "/poetry/scenes/poem_h3_261/19.webp",
      "/poetry/scenes/poem_h3_261/20.webp",
      "/poetry/scenes/poem_h3_261/21.webp",
      "/poetry/scenes/poem_h3_261/22.webp",
      "/poetry/scenes/poem_h3_261/23.webp",
      "/poetry/scenes/poem_h3_261/24.webp",
      "/poetry/scenes/poem_h3_261/25.webp",
      "/poetry/scenes/poem_h3_261/26.webp",
      "/poetry/scenes/poem_h3_261/27.webp",
      "/poetry/scenes/poem_h3_261/28.webp",
      "/poetry/scenes/poem_h3_261/29.webp",
      "/poetry/scenes/poem_h3_261/30.webp",
      "/poetry/scenes/poem_h3_261/31.webp",
      "/poetry/scenes/poem_h3_261/32.webp",
      "/poetry/scenes/poem_h3_261/33.webp",
      "/poetry/scenes/poem_h3_261/34.webp",
      "/poetry/scenes/poem_h3_261/35.webp",
      "/poetry/scenes/poem_h3_261/36.webp",
      "/poetry/scenes/poem_h3_261/37.webp",
      "/poetry/scenes/poem_h3_261/38.webp",
      "/poetry/scenes/poem_h3_261/39.webp",
      "/poetry/scenes/poem_h3_261/40.webp",
      "/poetry/scenes/poem_h3_261/41.webp",
      "/poetry/scenes/poem_h3_261/42.webp",
      "/poetry/scenes/poem_h3_261/43.webp",
      "/poetry/scenes/poem_h3_261/44.webp",
      "/poetry/scenes/poem_h3_261/45.webp",
      "/poetry/scenes/poem_h3_261/46.webp",
      "/poetry/scenes/poem_h3_261/47.webp",
      "/poetry/scenes/poem_h3_261/48.webp",
      "/poetry/scenes/poem_h3_261/49.webp"
    ],
    "audio": "/poetry/audio/poem_h3_261.mp3"
  },
  "poem_h3_218": {
    "icon": "/poetry/icons/poem_h3_218.png",
    "scenes": [
      "/poetry/scenes/poem_h3_218/01.webp",
      "/poetry/scenes/poem_h3_218/02.webp",
      "/poetry/scenes/poem_h3_218/03.webp",
      "/poetry/scenes/poem_h3_218/04.webp",
      "/poetry/scenes/poem_h3_218/05.webp",
      "/poetry/scenes/poem_h3_218/06.webp",
      "/poetry/scenes/poem_h3_218/07.webp",
      "/poetry/scenes/poem_h3_218/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_218.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_218/01.mp3",
      "/poetry/audio-lines/poem_h3_218/02.mp3",
      "/poetry/audio-lines/poem_h3_218/03.mp3",
      "/poetry/audio-lines/poem_h3_218/04.mp3",
      "/poetry/audio-lines/poem_h3_218/05.mp3",
      "/poetry/audio-lines/poem_h3_218/06.mp3",
      "/poetry/audio-lines/poem_h3_218/07.mp3",
      "/poetry/audio-lines/poem_h3_218/08.mp3"
    ]
  },
  "poem_h3_262": {
    "icon": "/poetry/icons/poem_h3_262.png",
    "scenes": [
      "/poetry/scenes/poem_h3_262/01.webp",
      "/poetry/scenes/poem_h3_262/02.webp",
      "/poetry/scenes/poem_h3_262/03.webp",
      "/poetry/scenes/poem_h3_262/04.webp",
      "/poetry/scenes/poem_h3_262/05.webp",
      "/poetry/scenes/poem_h3_262/06.webp",
      "/poetry/scenes/poem_h3_262/07.webp",
      "/poetry/scenes/poem_h3_262/08.webp",
      "/poetry/scenes/poem_h3_262/09.webp",
      "/poetry/scenes/poem_h3_262/10.webp",
      "/poetry/scenes/poem_h3_262/11.webp",
      "/poetry/scenes/poem_h3_262/12.webp",
      "/poetry/scenes/poem_h3_262/13.webp",
      "/poetry/scenes/poem_h3_262/14.webp",
      "/poetry/scenes/poem_h3_262/15.webp",
      "/poetry/scenes/poem_h3_262/16.webp",
      "/poetry/scenes/poem_h3_262/17.webp",
      "/poetry/scenes/poem_h3_262/18.webp",
      "/poetry/scenes/poem_h3_262/19.webp",
      "/poetry/scenes/poem_h3_262/20.webp",
      "/poetry/scenes/poem_h3_262/21.webp",
      "/poetry/scenes/poem_h3_262/22.webp",
      "/poetry/scenes/poem_h3_262/23.webp"
    ],
    "audio": "/poetry/audio/poem_h3_262.mp3"
  },
  "poem_h3_263": {
    "icon": "/poetry/icons/poem_h3_263.png",
    "scenes": [
      "/poetry/scenes/poem_h3_263/01.webp",
      "/poetry/scenes/poem_h3_263/02.webp",
      "/poetry/scenes/poem_h3_263/03.webp",
      "/poetry/scenes/poem_h3_263/04.webp",
      "/poetry/scenes/poem_h3_263/05.webp",
      "/poetry/scenes/poem_h3_263/06.webp",
      "/poetry/scenes/poem_h3_263/07.webp",
      "/poetry/scenes/poem_h3_263/08.webp",
      "/poetry/scenes/poem_h3_263/09.webp",
      "/poetry/scenes/poem_h3_263/10.webp",
      "/poetry/scenes/poem_h3_263/11.webp",
      "/poetry/scenes/poem_h3_263/12.webp",
      "/poetry/scenes/poem_h3_263/13.webp",
      "/poetry/scenes/poem_h3_263/14.webp",
      "/poetry/scenes/poem_h3_263/15.webp",
      "/poetry/scenes/poem_h3_263/16.webp",
      "/poetry/scenes/poem_h3_263/17.webp",
      "/poetry/scenes/poem_h3_263/18.webp",
      "/poetry/scenes/poem_h3_263/19.webp",
      "/poetry/scenes/poem_h3_263/20.webp",
      "/poetry/scenes/poem_h3_263/21.webp",
      "/poetry/scenes/poem_h3_263/22.webp",
      "/poetry/scenes/poem_h3_263/23.webp",
      "/poetry/scenes/poem_h3_263/24.webp",
      "/poetry/scenes/poem_h3_263/25.webp",
      "/poetry/scenes/poem_h3_263/26.webp",
      "/poetry/scenes/poem_h3_263/27.webp",
      "/poetry/scenes/poem_h3_263/28.webp",
      "/poetry/scenes/poem_h3_263/29.webp",
      "/poetry/scenes/poem_h3_263/30.webp",
      "/poetry/scenes/poem_h3_263/31.webp",
      "/poetry/scenes/poem_h3_263/32.webp",
      "/poetry/scenes/poem_h3_263/33.webp",
      "/poetry/scenes/poem_h3_263/34.webp",
      "/poetry/scenes/poem_h3_263/35.webp"
    ],
    "audio": "/poetry/audio/poem_h3_263.mp3"
  },
  "poem_h3_206": {
    "icon": "/poetry/icons/poem_h3_206.png",
    "scenes": [
      "/poetry/scenes/poem_h3_206/01.webp",
      "/poetry/scenes/poem_h3_206/02.webp",
      "/poetry/scenes/poem_h3_206/03.webp",
      "/poetry/scenes/poem_h3_206/04.webp",
      "/poetry/scenes/poem_h3_206/05.webp",
      "/poetry/scenes/poem_h3_206/06.webp",
      "/poetry/scenes/poem_h3_206/07.webp",
      "/poetry/scenes/poem_h3_206/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_206.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_206/01.mp3",
      "/poetry/audio-lines/poem_h3_206/02.mp3",
      "/poetry/audio-lines/poem_h3_206/03.mp3",
      "/poetry/audio-lines/poem_h3_206/04.mp3",
      "/poetry/audio-lines/poem_h3_206/05.mp3",
      "/poetry/audio-lines/poem_h3_206/06.mp3",
      "/poetry/audio-lines/poem_h3_206/07.mp3",
      "/poetry/audio-lines/poem_h3_206/08.mp3"
    ]
  },
  "poem_h3_214": {
    "icon": "/poetry/icons/poem_h3_214.png",
    "scenes": [
      "/poetry/scenes/poem_h3_214/01.webp",
      "/poetry/scenes/poem_h3_214/02.webp",
      "/poetry/scenes/poem_h3_214/03.webp",
      "/poetry/scenes/poem_h3_214/04.webp",
      "/poetry/scenes/poem_h3_214/05.webp",
      "/poetry/scenes/poem_h3_214/06.webp",
      "/poetry/scenes/poem_h3_214/07.webp",
      "/poetry/scenes/poem_h3_214/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_214.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_214/01.mp3",
      "/poetry/audio-lines/poem_h3_214/02.mp3",
      "/poetry/audio-lines/poem_h3_214/03.mp3",
      "/poetry/audio-lines/poem_h3_214/04.mp3",
      "/poetry/audio-lines/poem_h3_214/05.mp3",
      "/poetry/audio-lines/poem_h3_214/06.mp3",
      "/poetry/audio-lines/poem_h3_214/07.mp3",
      "/poetry/audio-lines/poem_h3_214/08.mp3"
    ]
  },
  "poem_h3_209": {
    "icon": "/poetry/icons/poem_h3_209.png",
    "scenes": [
      "/poetry/scenes/poem_h3_209/01.webp",
      "/poetry/scenes/poem_h3_209/02.webp",
      "/poetry/scenes/poem_h3_209/03.webp",
      "/poetry/scenes/poem_h3_209/04.webp",
      "/poetry/scenes/poem_h3_209/05.webp",
      "/poetry/scenes/poem_h3_209/06.webp",
      "/poetry/scenes/poem_h3_209/07.webp",
      "/poetry/scenes/poem_h3_209/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_209.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_209/01.mp3",
      "/poetry/audio-lines/poem_h3_209/02.mp3",
      "/poetry/audio-lines/poem_h3_209/03.mp3",
      "/poetry/audio-lines/poem_h3_209/04.mp3",
      "/poetry/audio-lines/poem_h3_209/05.mp3",
      "/poetry/audio-lines/poem_h3_209/06.mp3",
      "/poetry/audio-lines/poem_h3_209/07.mp3",
      "/poetry/audio-lines/poem_h3_209/08.mp3"
    ]
  },
  "poem_h3_215": {
    "icon": "/poetry/icons/poem_h3_215.png",
    "scenes": [
      "/poetry/scenes/poem_h3_215/01.webp",
      "/poetry/scenes/poem_h3_215/02.webp",
      "/poetry/scenes/poem_h3_215/03.webp",
      "/poetry/scenes/poem_h3_215/04.webp",
      "/poetry/scenes/poem_h3_215/05.webp",
      "/poetry/scenes/poem_h3_215/06.webp",
      "/poetry/scenes/poem_h3_215/07.webp",
      "/poetry/scenes/poem_h3_215/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_215.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_215/01.mp3",
      "/poetry/audio-lines/poem_h3_215/02.mp3",
      "/poetry/audio-lines/poem_h3_215/03.mp3",
      "/poetry/audio-lines/poem_h3_215/04.mp3",
      "/poetry/audio-lines/poem_h3_215/05.mp3",
      "/poetry/audio-lines/poem_h3_215/06.mp3",
      "/poetry/audio-lines/poem_h3_215/07.mp3",
      "/poetry/audio-lines/poem_h3_215/08.mp3"
    ]
  },
  "poem_h3_264": {
    "icon": "/poetry/icons/poem_h3_264.png",
    "scenes": [
      "/poetry/scenes/poem_h3_264/01.webp",
      "/poetry/scenes/poem_h3_264/02.webp",
      "/poetry/scenes/poem_h3_264/03.webp",
      "/poetry/scenes/poem_h3_264/04.webp",
      "/poetry/scenes/poem_h3_264/05.webp",
      "/poetry/scenes/poem_h3_264/06.webp",
      "/poetry/scenes/poem_h3_264/07.webp",
      "/poetry/scenes/poem_h3_264/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_264.mp3"
  },
  "poem_h3_265": {
    "icon": "/poetry/icons/poem_h3_265.png",
    "scenes": [
      "/poetry/scenes/poem_h3_265/01.webp",
      "/poetry/scenes/poem_h3_265/02.webp",
      "/poetry/scenes/poem_h3_265/03.webp",
      "/poetry/scenes/poem_h3_265/04.webp",
      "/poetry/scenes/poem_h3_265/05.webp",
      "/poetry/scenes/poem_h3_265/06.webp",
      "/poetry/scenes/poem_h3_265/07.webp",
      "/poetry/scenes/poem_h3_265/08.webp",
      "/poetry/scenes/poem_h3_265/09.webp",
      "/poetry/scenes/poem_h3_265/10.webp",
      "/poetry/scenes/poem_h3_265/11.webp",
      "/poetry/scenes/poem_h3_265/12.webp"
    ],
    "audio": "/poetry/audio/poem_h3_265.mp3"
  },
  "poem_h3_267": {
    "icon": "/poetry/icons/poem_h3_267.png",
    "scenes": [
      "/poetry/scenes/poem_h3_267/01.webp",
      "/poetry/scenes/poem_h3_267/02.webp",
      "/poetry/scenes/poem_h3_267/03.webp",
      "/poetry/scenes/poem_h3_267/04.webp",
      "/poetry/scenes/poem_h3_267/05.webp",
      "/poetry/scenes/poem_h3_267/06.webp",
      "/poetry/scenes/poem_h3_267/07.webp",
      "/poetry/scenes/poem_h3_267/08.webp",
      "/poetry/scenes/poem_h3_267/09.webp",
      "/poetry/scenes/poem_h3_267/10.webp",
      "/poetry/scenes/poem_h3_267/11.webp",
      "/poetry/scenes/poem_h3_267/12.webp",
      "/poetry/scenes/poem_h3_267/13.webp",
      "/poetry/scenes/poem_h3_267/14.webp",
      "/poetry/scenes/poem_h3_267/15.webp",
      "/poetry/scenes/poem_h3_267/16.webp",
      "/poetry/scenes/poem_h3_267/17.webp",
      "/poetry/scenes/poem_h3_267/18.webp",
      "/poetry/scenes/poem_h3_267/19.webp",
      "/poetry/scenes/poem_h3_267/20.webp",
      "/poetry/scenes/poem_h3_267/21.webp",
      "/poetry/scenes/poem_h3_267/22.webp",
      "/poetry/scenes/poem_h3_267/23.webp",
      "/poetry/scenes/poem_h3_267/24.webp",
      "/poetry/scenes/poem_h3_267/25.webp",
      "/poetry/scenes/poem_h3_267/26.webp",
      "/poetry/scenes/poem_h3_267/27.webp",
      "/poetry/scenes/poem_h3_267/28.webp",
      "/poetry/scenes/poem_h3_267/29.webp",
      "/poetry/scenes/poem_h3_267/30.webp",
      "/poetry/scenes/poem_h3_267/31.webp",
      "/poetry/scenes/poem_h3_267/32.webp",
      "/poetry/scenes/poem_h3_267/33.webp",
      "/poetry/scenes/poem_h3_267/34.webp",
      "/poetry/scenes/poem_h3_267/35.webp",
      "/poetry/scenes/poem_h3_267/36.webp",
      "/poetry/scenes/poem_h3_267/37.webp",
      "/poetry/scenes/poem_h3_267/38.webp",
      "/poetry/scenes/poem_h3_267/39.webp",
      "/poetry/scenes/poem_h3_267/40.webp",
      "/poetry/scenes/poem_h3_267/41.webp",
      "/poetry/scenes/poem_h3_267/42.webp",
      "/poetry/scenes/poem_h3_267/43.webp",
      "/poetry/scenes/poem_h3_267/44.webp",
      "/poetry/scenes/poem_h3_267/45.webp",
      "/poetry/scenes/poem_h3_267/46.webp",
      "/poetry/scenes/poem_h3_267/47.webp",
      "/poetry/scenes/poem_h3_267/48.webp",
      "/poetry/scenes/poem_h3_267/49.webp",
      "/poetry/scenes/poem_h3_267/50.webp",
      "/poetry/scenes/poem_h3_267/51.webp",
      "/poetry/scenes/poem_h3_267/52.webp",
      "/poetry/scenes/poem_h3_267/53.webp",
      "/poetry/scenes/poem_h3_267/54.webp",
      "/poetry/scenes/poem_h3_267/55.webp",
      "/poetry/scenes/poem_h3_267/56.webp",
      "/poetry/scenes/poem_h3_267/57.webp",
      "/poetry/scenes/poem_h3_267/58.webp",
      "/poetry/scenes/poem_h3_267/59.webp",
      "/poetry/scenes/poem_h3_267/60.webp",
      "/poetry/scenes/poem_h3_267/61.webp",
      "/poetry/scenes/poem_h3_267/62.webp",
      "/poetry/scenes/poem_h3_267/63.webp",
      "/poetry/scenes/poem_h3_267/64.webp",
      "/poetry/scenes/poem_h3_267/65.webp",
      "/poetry/scenes/poem_h3_267/66.webp",
      "/poetry/scenes/poem_h3_267/67.webp",
      "/poetry/scenes/poem_h3_267/68.webp",
      "/poetry/scenes/poem_h3_267/69.webp",
      "/poetry/scenes/poem_h3_267/70.webp",
      "/poetry/scenes/poem_h3_267/71.webp",
      "/poetry/scenes/poem_h3_267/72.webp",
      "/poetry/scenes/poem_h3_267/73.webp",
      "/poetry/scenes/poem_h3_267/74.webp",
      "/poetry/scenes/poem_h3_267/75.webp",
      "/poetry/scenes/poem_h3_267/76.webp",
      "/poetry/scenes/poem_h3_267/77.webp",
      "/poetry/scenes/poem_h3_267/78.webp",
      "/poetry/scenes/poem_h3_267/79.webp",
      "/poetry/scenes/poem_h3_267/80.webp",
      "/poetry/scenes/poem_h3_267/81.webp",
      "/poetry/scenes/poem_h3_267/82.webp",
      "/poetry/scenes/poem_h3_267/83.webp",
      "/poetry/scenes/poem_h3_267/84.webp",
      "/poetry/scenes/poem_h3_267/85.webp",
      "/poetry/scenes/poem_h3_267/86.webp",
      "/poetry/scenes/poem_h3_267/87.webp",
      "/poetry/scenes/poem_h3_267/88.webp",
      "/poetry/scenes/poem_h3_267/89.webp",
      "/poetry/scenes/poem_h3_267/90.webp",
      "/poetry/scenes/poem_h3_267/91.webp",
      "/poetry/scenes/poem_h3_267/92.webp",
      "/poetry/scenes/poem_h3_267/93.webp",
      "/poetry/scenes/poem_h3_267/94.webp",
      "/poetry/scenes/poem_h3_267/95.webp",
      "/poetry/scenes/poem_h3_267/96.webp",
      "/poetry/scenes/poem_h3_267/97.webp",
      "/poetry/scenes/poem_h3_267/98.webp",
      "/poetry/scenes/poem_h3_267/99.webp",
      "/poetry/scenes/poem_h3_267/100.webp",
      "/poetry/scenes/poem_h3_267/101.webp",
      "/poetry/scenes/poem_h3_267/102.webp",
      "/poetry/scenes/poem_h3_267/103.webp",
      "/poetry/scenes/poem_h3_267/104.webp",
      "/poetry/scenes/poem_h3_267/105.webp",
      "/poetry/scenes/poem_h3_267/106.webp",
      "/poetry/scenes/poem_h3_267/107.webp",
      "/poetry/scenes/poem_h3_267/108.webp",
      "/poetry/scenes/poem_h3_267/109.webp",
      "/poetry/scenes/poem_h3_267/110.webp",
      "/poetry/scenes/poem_h3_267/111.webp",
      "/poetry/scenes/poem_h3_267/112.webp",
      "/poetry/scenes/poem_h3_267/113.webp",
      "/poetry/scenes/poem_h3_267/114.webp",
      "/poetry/scenes/poem_h3_267/115.webp",
      "/poetry/scenes/poem_h3_267/116.webp",
      "/poetry/scenes/poem_h3_267/117.webp",
      "/poetry/scenes/poem_h3_267/118.webp",
      "/poetry/scenes/poem_h3_267/119.webp",
      "/poetry/scenes/poem_h3_267/120.webp",
      "/poetry/scenes/poem_h3_267/121.webp",
      "/poetry/scenes/poem_h3_267/122.webp",
      "/poetry/scenes/poem_h3_267/123.webp",
      "/poetry/scenes/poem_h3_267/124.webp",
      "/poetry/scenes/poem_h3_267/125.webp",
      "/poetry/scenes/poem_h3_267/126.webp",
      "/poetry/scenes/poem_h3_267/127.webp",
      "/poetry/scenes/poem_h3_267/128.webp",
      "/poetry/scenes/poem_h3_267/129.webp",
      "/poetry/scenes/poem_h3_267/130.webp",
      "/poetry/scenes/poem_h3_267/131.webp",
      "/poetry/scenes/poem_h3_267/132.webp",
      "/poetry/scenes/poem_h3_267/133.webp",
      "/poetry/scenes/poem_h3_267/134.webp",
      "/poetry/scenes/poem_h3_267/135.webp",
      "/poetry/scenes/poem_h3_267/136.webp",
      "/poetry/scenes/poem_h3_267/137.webp",
      "/poetry/scenes/poem_h3_267/138.webp",
      "/poetry/scenes/poem_h3_267/139.webp",
      "/poetry/scenes/poem_h3_267/140.webp",
      "/poetry/scenes/poem_h3_267/141.webp",
      "/poetry/scenes/poem_h3_267/142.webp",
      "/poetry/scenes/poem_h3_267/143.webp",
      "/poetry/scenes/poem_h3_267/144.webp",
      "/poetry/scenes/poem_h3_267/145.webp",
      "/poetry/scenes/poem_h3_267/146.webp",
      "/poetry/scenes/poem_h3_267/147.webp",
      "/poetry/scenes/poem_h3_267/148.webp",
      "/poetry/scenes/poem_h3_267/149.webp",
      "/poetry/scenes/poem_h3_267/150.webp",
      "/poetry/scenes/poem_h3_267/151.webp",
      "/poetry/scenes/poem_h3_267/152.webp",
      "/poetry/scenes/poem_h3_267/153.webp",
      "/poetry/scenes/poem_h3_267/154.webp",
      "/poetry/scenes/poem_h3_267/155.webp",
      "/poetry/scenes/poem_h3_267/156.webp",
      "/poetry/scenes/poem_h3_267/157.webp",
      "/poetry/scenes/poem_h3_267/158.webp",
      "/poetry/scenes/poem_h3_267/159.webp",
      "/poetry/scenes/poem_h3_267/160.webp",
      "/poetry/scenes/poem_h3_267/161.webp",
      "/poetry/scenes/poem_h3_267/162.webp",
      "/poetry/scenes/poem_h3_267/163.webp",
      "/poetry/scenes/poem_h3_267/164.webp",
      "/poetry/scenes/poem_h3_267/165.webp",
      "/poetry/scenes/poem_h3_267/166.webp",
      "/poetry/scenes/poem_h3_267/167.webp"
    ],
    "audio": "/poetry/audio/poem_h3_267.mp3"
  },
  "poem_h3_211": {
    "icon": "/poetry/icons/poem_h3_211.png",
    "scenes": [
      "/poetry/scenes/poem_h3_211/01.webp",
      "/poetry/scenes/poem_h3_211/02.webp",
      "/poetry/scenes/poem_h3_211/03.webp",
      "/poetry/scenes/poem_h3_211/04.webp",
      "/poetry/scenes/poem_h3_211/05.webp",
      "/poetry/scenes/poem_h3_211/06.webp",
      "/poetry/scenes/poem_h3_211/07.webp",
      "/poetry/scenes/poem_h3_211/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_211.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_211/01.mp3",
      "/poetry/audio-lines/poem_h3_211/02.mp3",
      "/poetry/audio-lines/poem_h3_211/03.mp3",
      "/poetry/audio-lines/poem_h3_211/04.mp3",
      "/poetry/audio-lines/poem_h3_211/05.mp3",
      "/poetry/audio-lines/poem_h3_211/06.mp3",
      "/poetry/audio-lines/poem_h3_211/07.mp3",
      "/poetry/audio-lines/poem_h3_211/08.mp3"
    ]
  },
  "poem_h3_212": {
    "icon": "/poetry/icons/poem_h3_212.png",
    "scenes": [
      "/poetry/scenes/poem_h3_212/01.webp",
      "/poetry/scenes/poem_h3_212/02.webp",
      "/poetry/scenes/poem_h3_212/03.webp",
      "/poetry/scenes/poem_h3_212/04.webp",
      "/poetry/scenes/poem_h3_212/05.webp",
      "/poetry/scenes/poem_h3_212/06.webp",
      "/poetry/scenes/poem_h3_212/07.webp",
      "/poetry/scenes/poem_h3_212/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_212.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_212/01.mp3",
      "/poetry/audio-lines/poem_h3_212/02.mp3",
      "/poetry/audio-lines/poem_h3_212/03.mp3",
      "/poetry/audio-lines/poem_h3_212/04.mp3",
      "/poetry/audio-lines/poem_h3_212/05.mp3",
      "/poetry/audio-lines/poem_h3_212/06.mp3",
      "/poetry/audio-lines/poem_h3_212/07.mp3",
      "/poetry/audio-lines/poem_h3_212/08.mp3"
    ]
  },
  "poem_h3_219": {
    "icon": "/poetry/icons/poem_h3_219.png",
    "scenes": [
      "/poetry/scenes/poem_h3_219/01.webp",
      "/poetry/scenes/poem_h3_219/02.webp",
      "/poetry/scenes/poem_h3_219/03.webp",
      "/poetry/scenes/poem_h3_219/04.webp",
      "/poetry/scenes/poem_h3_219/05.webp",
      "/poetry/scenes/poem_h3_219/06.webp",
      "/poetry/scenes/poem_h3_219/07.webp",
      "/poetry/scenes/poem_h3_219/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_219.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_219/01.mp3",
      "/poetry/audio-lines/poem_h3_219/02.mp3",
      "/poetry/audio-lines/poem_h3_219/03.mp3",
      "/poetry/audio-lines/poem_h3_219/04.mp3",
      "/poetry/audio-lines/poem_h3_219/05.mp3",
      "/poetry/audio-lines/poem_h3_219/06.mp3",
      "/poetry/audio-lines/poem_h3_219/07.mp3",
      "/poetry/audio-lines/poem_h3_219/08.mp3"
    ]
  },
  "poem_h3_220": {
    "icon": "/poetry/icons/poem_h3_220.png",
    "scenes": [
      "/poetry/scenes/poem_h3_220/01.webp",
      "/poetry/scenes/poem_h3_220/02.webp",
      "/poetry/scenes/poem_h3_220/03.webp",
      "/poetry/scenes/poem_h3_220/04.webp",
      "/poetry/scenes/poem_h3_220/05.webp",
      "/poetry/scenes/poem_h3_220/06.webp",
      "/poetry/scenes/poem_h3_220/07.webp",
      "/poetry/scenes/poem_h3_220/08.webp"
    ],
    "audio": "/poetry/audio/poem_h3_220.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_220/01.mp3",
      "/poetry/audio-lines/poem_h3_220/02.mp3",
      "/poetry/audio-lines/poem_h3_220/03.mp3",
      "/poetry/audio-lines/poem_h3_220/04.mp3",
      "/poetry/audio-lines/poem_h3_220/05.mp3",
      "/poetry/audio-lines/poem_h3_220/06.mp3",
      "/poetry/audio-lines/poem_h3_220/07.mp3",
      "/poetry/audio-lines/poem_h3_220/08.mp3"
    ]
  },
  "poem_h3_227": {
    "icon": "/poetry/icons/poem_h3_227.png",
    "scenes": [
      "/poetry/scenes/poem_h3_227/01.webp",
      "/poetry/scenes/poem_h3_227/02.webp",
      "/poetry/scenes/poem_h3_227/03.webp",
      "/poetry/scenes/poem_h3_227/04.webp",
      "/poetry/scenes/poem_h3_227/05.webp",
      "/poetry/scenes/poem_h3_227/06.webp",
      "/poetry/scenes/poem_h3_227/07.webp",
      "/poetry/scenes/poem_h3_227/08.webp",
      "/poetry/scenes/poem_h3_227/09.webp",
      "/poetry/scenes/poem_h3_227/10.webp",
      "/poetry/scenes/poem_h3_227/11.webp",
      "/poetry/scenes/poem_h3_227/12.webp",
      "/poetry/scenes/poem_h3_227/13.webp",
      "/poetry/scenes/poem_h3_227/14.webp"
    ],
    "audio": "/poetry/audio/poem_h3_227.mp3",
    "lineAudio": [
      "/poetry/audio-lines/poem_h3_227/01.mp3",
      "/poetry/audio-lines/poem_h3_227/02.mp3",
      "/poetry/audio-lines/poem_h3_227/03.mp3",
      "/poetry/audio-lines/poem_h3_227/04.mp3",
      "/poetry/audio-lines/poem_h3_227/05.mp3",
      "/poetry/audio-lines/poem_h3_227/06.mp3",
      "/poetry/audio-lines/poem_h3_227/07.mp3",
      "/poetry/audio-lines/poem_h3_227/08.mp3",
      "/poetry/audio-lines/poem_h3_227/09.mp3",
      "/poetry/audio-lines/poem_h3_227/10.mp3",
      "/poetry/audio-lines/poem_h3_227/11.mp3",
      "/poetry/audio-lines/poem_h3_227/12.mp3",
      "/poetry/audio-lines/poem_h3_227/13.mp3",
      "/poetry/audio-lines/poem_h3_227/14.mp3"
    ]
  }
}
