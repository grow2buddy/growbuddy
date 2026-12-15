"""重建手机端主题字体（woff2）。

背景：之前用 `build-chars.cjs` 从源码里扫字符做子集，结果字体只含代码里出现过的字。
用户在打卡里自定义的习惯名（“整理床铺”“21点前就寝”）是运行时数据，不在源码里，
于是这些字 fallback 到系统字体，卡片标题里就出现两种字形。

现在改为：ASCII + 中文标点 + GB2312 全集（6763 汉字），覆盖日常输入的字。

源字体（均 OFL 授权，从 Google Fonts 下载）放到 .font-tmp/（不入库）：
    mashan.ttf               Ma Shan Zheng / 马善政毛笔楷书
    noto400.ttf              Noto Serif SC Regular
    zcool-kuaile-full.ttf    ZCOOL KuaiLe / 站酷快乐体

运行：C:\Python314\python.exe scripts\build-theme-fonts.py（需 fontTools + brotli）
"""
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, ".font-tmp")
OUT = os.path.join(ROOT, "src", "mobile", "src", "assets", "fonts")

# 目标：源字体 → 输出文件名
TARGETS = [
    ("mashan.ttf", "growbuddy-ink-brush.woff2"),      # 马善政毛笔楷书
    ("noto400.ttf", "growbuddy-ink-serif.woff2"),     # Noto Serif SC
    ("zcool-kuaile-full.ttf", "growbuddy-kuaile.woff2"),  # 站酷快乐体
]


def gb2312_chars() -> str:
    """GB2312 全字符集：符号区 + 一级二级汉字。"""
    chars = []
    for b1 in range(0xA1, 0xF8):
        for b2 in range(0xA1, 0xFF):
            try:
                chars.append(bytes([b1, b2]).decode("gb2312"))
            except UnicodeDecodeError:
                pass
    return "".join(chars)


def build(src_name: str, out_name: str) -> None:
    src = os.path.join(SRC, src_name)
    if not os.path.exists(src):
        sys.exit(f"缺少源字体：{src}")
    font = TTFont(src)
    cmap = set()
    for table in font["cmap"].tables:
        cmap.update(table.cmap.keys())

    wanted = set(range(0x20, 0x7F))
    wanted |= {ord(c) for c in gb2312_chars()}
    wanted |= {ord(c) for c in "　…—～·“”‘’￥×÷±≤≥≠√°℃←→↑↓✓✕♥☆★▶◀●○◆◇■□"}
    usable = sorted(c for c in wanted if c in cmap)
    missing = [c for c in wanted if c not in cmap]

    out = os.path.join(OUT, out_name)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.hinting = False
    options.desubroutinize = True
    options.notdef_outline = True
    options.recalc_bounds = True
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=usable)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(out)
    size = os.path.getsize(out) / 1024 / 1024
    print(f"{out_name}: {len(usable)} 字形, {size:.2f} MB, 源缺 {len(missing)} 字")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for src_name, out_name in TARGETS:
        build(src_name, out_name)

