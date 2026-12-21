r"""给《同一轮月亮下》烤一份自带宋体子集：只留月亮这套内容真正用到的字。

用法（Windows 本机，需 fonttools + brotli）：
    py -3 scripts/moon_font_subset.py [--font C:\Windows\Fonts\NotoSerifSC-VF.ttf]

产物：
    src/renderer/src/assets/fonts/moon-serif.woff2   可变字重 200-900 的宋体子集
    src/renderer/src/lib/epics/moonFont.json         { chars, missing, glyphs, bytes }
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DATA_GLOB = os.path.join(ROOT, "src", "shared", "moon", "data", "*.json")
SOURCE_FILES = [
    os.path.join(ROOT, "src", "renderer", "src", "components", "moon", "*.tsx"),
    os.path.join(ROOT, "src", "renderer", "src", "components", "moon", "*.ts"),
    os.path.join(ROOT, "src", "renderer", "src", "components", "EpicsPage.tsx"),
    os.path.join(ROOT, "src", "renderer", "src", "components", "epic", "GuessWhoGame.tsx"),
    os.path.join(ROOT, "src", "renderer", "src", "components", "epic", "EpicStageModal.tsx"),
    os.path.join(ROOT, "src", "renderer", "src", "lib", "epics", "moonOpening.ts"),
    os.path.join(ROOT, "src", "renderer", "src", "lib", "epics", "moonMoments.ts"),
    os.path.join(ROOT, "src", "renderer", "src", "lib", "epics", "moonMap.ts"),
    os.path.join(ROOT, "src", "renderer", "src", "lib", "epics", "packs", "*.ts"),
]

OUT_FONT = os.path.join(ROOT, "src", "renderer", "src", "assets", "fonts", "moon-serif.woff2")
OUT_JSON = os.path.join(ROOT, "src", "renderer", "src", "lib", "epics", "moonFont.json")

ASCII = "".join(chr(code) for code in range(0x20, 0x7F))
CJK_PUNCT = "　、。〃〈〉《》「」『』【】〔〕〖〗〝〞–—‘’“”…′″※·×÷±°"


def collect_chars() -> set[str]:
    chars: set[str] = set(ASCII) | set(CJK_PUNCT)
    for path in sorted(glob.glob(DATA_GLOB)):
        with open(path, encoding="utf-8") as handle:
            chars.update(handle.read())
    for pattern in SOURCE_FILES:
        for path in sorted(glob.glob(pattern)):
            with open(path, encoding="utf-8") as handle:
                chars.update(handle.read())
    # 只要字、数字、标点；源码里的英文标识符等一并带上，反正子集很小
    return {ch for ch in chars if ch.isprintable() and ch not in "\r\n\t"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--font", default=r"C:\Windows\Fonts\NotoSerifSC-VF.ttf")
    args = parser.parse_args()

    if not os.path.exists(args.font):
        print(f"找不到字体文件：{args.font}", file=sys.stderr)
        return 1

    chars = collect_chars()
    os.makedirs(os.path.dirname(OUT_FONT), exist_ok=True)
    char_file = os.path.join(ROOT, "node_modules", ".cache-moon-font.txt")
    os.makedirs(os.path.dirname(char_file), exist_ok=True)
    with open(char_file, "w", encoding="utf-8") as handle:
        handle.write("".join(sorted(chars)))

    subprocess.run(
        [
            sys.executable,
            "-m",
            "fontTools.subset",
            args.font,
            f"--text-file={char_file}",
            "--flavor=woff2",
            "--layout-features=*",
            "--no-hinting",
            "--desubroutinize",
            f"--output-file={OUT_FONT}",
        ],
        check=True,
    )

    from fontTools.ttLib import TTFont  # noqa: PLC0415 - 只有这一步需要

    font = TTFont(OUT_FONT)
    cmap: set[int] = set()
    for table in font["cmap"].tables:
        cmap.update(table.cmap.keys())

    def must_have(ch: str) -> bool:
        """只有汉字、拉丁与中文标点必须由这套字体自己画；emoji 交给系统彩字。"""
        code = ord(ch)
        return (
            0x20 <= code <= 0x7E
            or 0x3000 <= code <= 0x303F
            or 0xFF00 <= code <= 0xFF65
            or 0x4E00 <= code <= 0x9FFF
            or 0x3400 <= code <= 0x4DBF
        )

    missing = sorted(ch for ch in chars if must_have(ch) and ord(ch) not in cmap)
    fallback = sorted(ch for ch in chars if not must_have(ch) and ord(ch) not in cmap)
    payload = {
        "chars": "".join(sorted(chars)),
        "missing": missing,
        "fallback": "".join(fallback),
        "glyphs": len(font.getGlyphOrder()),
        "bytes": os.path.getsize(OUT_FONT),
    }
    with open(OUT_JSON, "w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    os.remove(char_file)

    print(f"子集完成：{payload['glyphs']} 个字形、{payload['bytes'] / 1024:.0f}KB、缺字 {len(missing)} 个")
    if missing:
        print("缺字：" + "".join(missing), file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
