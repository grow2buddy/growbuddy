# 成长档案拍照识别测试图片

这些图片仅用于 `e2e/growth-scan.e2e.test.ts` 的端到端测试，作为真实 JPEG 输入，验证「选图 → 压缩 → 落盘 → 调用 `ai:chat` → 解析 → 回填表单 → 保存」整条链路。

- 来源：Picsum（基于 Unsplash 免费图片），固定随机种子的风景照片。
- 说明：测试中的模型响应由主进程 mock 返回，图片内容不代表识别结果；如需验证真实识别准确率，请在家长中心配置支持视觉的模型并开启「图片上送」后手动测试。
- 文件：`height.jpg`、`vision.jpg`、`weight.jpg`、`award.jpg`、`essay.jpg`、`health.jpg`。
