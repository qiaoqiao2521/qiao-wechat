# Progress

## Current

产品首页与真实本地预览进入独立 PR；现有开发/发布功能不变。

## Done

- 实际 CLI 合成 Markdown → 原生 HTML，Chromium 对照 PNG 与三种宽度检查。
- 重新构建/冷安装 wheel，同版预览字节一致。
- 构建元数据退出跟踪，`.run/` 历史证据保留；无许可证变更。

## Remaining

维护者确认许可证类型；完整测试的 SVG 转换用例等待系统 delegate 可用。未执行真实账号验收。

## Issues

现有测试 160 通过、5 SVG 用例因环境缺 `rsvg-convert` 失败；详见 [证据](../../docs/showcase/README.md)。

## Next

审阅独立 PR。没有合入主分支或部署。
