# -*- coding: utf-8 -*-
"""
生成「方块大陆」用的可平铺像素贴图（16×16）。

为什么用脚本而不是 AI 生成：
像素贴图要求「无缝平铺」，生成模型无法保证左右上下接缝对齐，
而这里每张图只是 16×16 个按调色板取色的格子，脚本可以精确控制，
并且可复现（固定随机种子）。

为什么不用逐像素随机（那样会像电视雪花）:
原版石板的质感来自「成簇的小块」而不是均匀噪点。这里先铺底色，
再按种子盖上若干 1×1 / 2×1 / 2×2 的小色块，坐标取模 16，
所以左右上下接缝依然对齐。

输出：
  src/renderer/public/themes/block-world/tex/sand.png  面板底（浅砂岩）
  src/renderer/public/themes/block-world/tex/slot.png  凹槽底（深一档）
  src/renderer/public/themes/block-world/tex/grass.png 草皮条

用法：
  C:\\Python314\\python.exe scripts/gen-block-textures.py
"""
from __future__ import annotations

import random
from pathlib import Path

from PIL import Image, ImageColor

SIZE = 32
OUT_DIR = Path(__file__).resolve().parent.parent / "src/renderer/public/themes/block-world/tex"


# 每张贴图：底色 + 三档颗粒（light / mid / dark）+ 各自的色块数量
TEXTURES = {
    # 浅砂岩面板：颗粒很轻，只求「有织理」，不能抢正文
    "sand": {
        "seed": 20261209,
        "base": "#f7f2e2",
        "light": "#fdf9ec",
        "mid": "#efe8d4",
        "dark": "#e5dcc4",
        "counts": (150, 110, 70),
    },
    # 凹槽/格位：比面板暗一档偏冷，用来做凹进去的格子
    "sand_soft": {
        "base": "#f7f2e2",
        "light": "#fbf7ec",
        "mid": "#f2ecdc",
        "dark": "#ece4d0",
        "counts": (110, 70, 40),
        "seed": 909090,
    },    "slot": {
        "seed": 771001,
        "base": "#e4dfc9",
        "light": "#ece7d3",
        "mid": "#dad4be",
        "dark": "#cfc8b0",
        "counts": (96, 88, 64),
    },
    # 草皮：绿到深绿的成簇斑点
    "grass": {
        "seed": 424242,
        "base": "#4f8f34",
        "light": "#63a844",
        "mid": "#427a2b",
        "dark": "#356422",
        "counts": (80, 80, 56),
    },
}

BLOB_SHAPES = [(1, 1), (2, 1), (1, 2), (2, 2)]


def stamp(px, rng: random.Random, color: tuple[int, int, int, int], count: int) -> None:
    for _ in range(count):
        w, h = BLOB_SHAPES[rng.randrange(len(BLOB_SHAPES))]
        x0 = rng.randrange(SIZE)
        y0 = rng.randrange(SIZE)
        for dy in range(h):
            for dx in range(w):
                px[(x0 + dx) % SIZE, (y0 + dy) % SIZE] = color


def build(name: str) -> Path:
    spec = TEXTURES[name]
    rng = random.Random(spec["seed"])
    base = (*ImageColor.getrgb(spec["base"]), 255)

    img = Image.new("RGBA", (SIZE, SIZE), base)
    px = img.load()

    # 先盖深色，再中色，最后亮点，保证亮块不会被压回去
    for key, count in zip(("dark", "mid", "light"), spec["counts"]):
        stamp(px, rng, (*ImageColor.getrgb(spec[key]), 255), count)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"{name}.png"
    img.save(path, optimize=True)
    return path


if __name__ == "__main__":
    for key in TEXTURES:
        p = build(key)
        print(f"{p.name}: {p.stat().st_size} bytes")