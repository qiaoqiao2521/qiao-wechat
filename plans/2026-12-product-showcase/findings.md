# Findings

- README 需要以真实可复现的本地渲染说明产品，不能把本地 HTML 等同微信手机实机效果。
- 主分支基线七处相关路径核对：预览入口、CLI、主题、说明和默认拒绝发布均存在；无统一 LICENSE，许可类型等待维护者决定，不新增授权声明。
- 被跟踪的六个 `qiao_wechat.egg-info/` 文件均由 setuptools 重建；源码及既有 `.run/` 历史证据不删。
- 实际 CLI、浏览器和轮子独立安装证据见 [本地排版演示](../../docs/showcase/README.md)。现有全套测试 160/165 通过，5 个 SVG 文件转换阻塞于环境缺失 `rsvg-convert`，无功能变更。
