# 月亮这套的字体

`moon-serif.woff2` 是从 **Noto Serif SC**（思源宋体的上游发行，SIL Open Font License 1.1）切出来的子集，
只保留《同一轮月亮下》这套内容用到的字，可变字重 200–900，约 913KB。

- 源文件：Noto Serif SC（`NotoSerifSC-VF.ttf`），来源 <https://github.com/notofonts/noto-cjk>
- 许可证：SIL Open Font License 1.1，允许随应用一同分发；保留字体名称「Noto Serif SC」不用于本应用自己的字体命名，这里注册的族名是 `Moon Serif SC`
- 重新生成：`py -3 scripts/moon_font_subset.py`（需要 `fonttools` 与 `brotli`）；脚本会把用到的字符集与缺字情况写进 `src/renderer/src/lib/epics/moonFont.json`，缺字不为空会直接报错退出
- 内容增补后：先跑上面的脚本，再跑 `npm test`（有守门用例）与 `npm run build`

emoji（小年、地标那些图标）不在这份字体里，交给系统彩字，属于预期回退，脚本里单独归到 `fallback`。
