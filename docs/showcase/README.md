# 本地排版演示

![原始 Markdown 与 CLI 实际渲染正文](before-after.png)

- [原始 Markdown](sample.md)：专为展示编写的合成文章。
- [原生预览 HTML](preview.html)：本仓 CLI 生成的完整页面，包含浅色／深色模拟切换。
- [左右对照 HTML](comparison.html)：左侧是源文逐字显示，右侧嵌入 CLI 保存的正文 HTML，未重绘或另套主题。
- [高清对照图](before-after.png)：Chromium 浏览器实际渲染对照 HTML 的 1400 × 1556 PNG。

这些文件可本地下载后用浏览器打开，GitHub 文件页可能只显示 HTML 源码。未连接真实微信账号，也未创建草稿或发布。

## 复现

按 [仓库首页的快速体验](../../README.md#快速体验本地排版)，在全新临时数据库中执行 `init`、`create-article`、`render 1`；主题选择 `blue_gold_editorial`。打开 CLI 返回的 `wechat_preview.html`。

对本样例进行实际验收：

- 来源：主分支基线 `74270484e353beaa2614961e63cf8a9c5f5a2139`，Python 3.12.16，`uv sync --frozen --extra dev`。
- 本地 SQLite：0 微信账号，文章状态 `rendered`，唯一任务 `local_preview/success`；草稿及发布 ID 为空。
- 原生 HTML：1 个一级标题、2 个二级标题、3 个列表条目及 1 个表格，28 个元素含内联样式；无外部页面请求。
- Chromium：360／390／430 CSS 像素宽度下，此样例无横向溢出，正文与表格检查通过。
- 仓库外重新安装 wheel（134 个内部文件，99 个主题及 metadata 资源），CLI / FastAPI 导入正常；同一原稿的 preview HTML 字节完全一致。
- `preview.html` SHA-256：`83e2b6abbaa21b18813210d7a45a44a9eecd0a2813ff49495d568cce53b030e7`。

以上证据仅针对这一份本地展示样例；不是微信手机实际渲染或远端草稿验收。

## 本次回归边界

运行现有全部 165 个 pytest 用例，临时数据库及输出路径，禁止外网连接。160 通过；5 个 SVG 素材用例失败，均因云端 ImageMagick 配置调用的 `rsvg-convert` delegate 缺失，官方 Debian 包源访问超时。此次没有改动 SVG 处理或任何运行代码，也未声称全套通过。其余测试和 wheel 冷安装通过。
