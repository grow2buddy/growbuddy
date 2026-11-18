# 内置 ffmpeg

书桌检查需要 ffmpeg 抓取 RTSP 画面。应用优先使用本目录下的 ffmpeg 可执行文件：

- Windows：`resources/ffmpeg/ffmpeg.exe`
- 其他平台：`resources/ffmpeg/ffmpeg`

## 获取方式

```bash
npm run fetch:ffmpeg
```

脚本会从 gyan.dev 下载 Windows essentials 构建并复制到本目录。已存在时自动跳过，加 `-- --force` 可强制重新下载。

也可以手动下载任意 ffmpeg 构建，把可执行文件放到上述路径。

## 打包

`package.json` 的 `extraResources` 会把本目录复制到安装包的 `resources/ffmpeg`，运行时通过 `process.resourcesPath` 定位。

## 路径优先级

1. 环境变量 `FFMPEG_PATH`
2. 本目录（安装包或开发态项目目录）
3. 系统 `PATH` 中的 `ffmpeg`

## 许可

ffmpeg 采用 LGPL/GPL 许可，分发时请保留其许可证与版权声明。gyan.dev 的 essentials 构建为 GPL 版本。
