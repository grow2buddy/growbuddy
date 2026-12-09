"""把主题素材压缩成上线尺寸（9 张碎片图 + 1 张封面）。

生成出来的原图是 1024/1536 的大图，单个 1-3MB，远超声明的 1MB 主题预算，
而且 public 目录会被整个打进安装包。这里统一缩到展示尺寸并转 WebP：
像素图用最近邻缩放保住硬边，压缩后全套约 180KB。

原图不入库（体积太大），需要改图时把原图放回
src/renderer/public/themes/block-world/tiles/00.png ... cover.png 再跑一次。

用法：C:\\Python314\\python.exe scripts\\build-theme-assets.py
"""
from pathlib import Path
from PIL import Image

BASE = Path(__file__).resolve().parent.parent / "src" / "renderer" / "public" / "themes" / "block-world"


def build(src: Path, dst: Path, size: tuple[int, int], quality: int) -> None:
    img = Image.open(src).convert("RGBA")
    img = img.resize(size, Image.NEAREST)
    img.save(dst, "WEBP", quality=quality, method=6)
    print(f"{dst.name}: {img.size[0]}x{img.size[1]}  {dst.stat().st_size / 1024:.1f}KB")


for i in range(9):
    build(BASE / "tiles" / f"0{i}.png", BASE / "tiles" / f"0{i}.webp", (256, 256), 92)

build(BASE / "cover.png", BASE / "cover.webp", (1280, 720), 86)