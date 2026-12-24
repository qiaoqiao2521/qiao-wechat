# qiao-wechat

**把写完的 Markdown 或已排版 HTML 变成可检查的公众号草稿。** 本地先看效果，确认内容与素材，再交给微信公众号草稿箱。不重写原稿，不把草稿成功当作正式发布。

[快速体验](#快速体验本地排版) · [主题与使用说明](docs/USAGE.md) · [项目架构](docs/ARCHITECTURE.md) · [Issues](https://github.com/qiaoqiao2521/qiao-wechat/issues)

## 从原稿到公众号版式

![qiao-wechat 实际运行的 Markdown 输入和蓝金科技主题正文输出对照](docs/showcase/before-after.png)

这是同一份 [合成 Markdown 原稿](docs/showcase/sample.md) 经现有 `qiao-wechat` CLI 渲染后的真实正文；右侧未重新手绘或改写主题样式。[复现命令与原生 HTML](docs/showcase/README.md)。仅为浏览器本地预览，未连接公众号、未提交草稿，也不代表微信真机验收。

## 核心能力

| 输入 / 操作 | 输出 / 价值 |
| --- | --- |
| Markdown + 主题 | 将 CSS 样式内联为正文 HTML，可先看手机宽度预览 |
| 已排版 HTML / 文件 | 复用同一草稿交付流程，不重套 Markdown 主题 |
| 文章、正文图片和封面 | 解析素材并保存账号、文章、任务状态；未知结果先核对再重试 |
| 已完成的文章 | 按配置交付公众号草稿箱；可选小红书材料导出 |

## 快速体验本地排版

需要 Python 3.11+ 与 [uv](https://docs.astral.sh/uv/)。不需要微信账号。使用一个新工作目录，避免写到现有业务数据库或部署路径。

```bash
git clone https://github.com/qiaoqiao2521/qiao-wechat.git
cd qiao-wechat
uv sync --frozen --extra dev

# 使用全新的临时目录，隔离数据库、输出和 outbox。
demo_dir="$(mktemp -d)"
export WCM_DATABASE_URL="sqlite:///$demo_dir/demo.db"
export WCM_OUTPUT_DIR="$demo_dir/output" WCM_UPLOAD_DIR="$demo_dir/uploads"
export WCM_SOURCE_REPO_DIR="$demo_dir/source"
export WCM_ARTICLE_OUTBOX_DIR="$demo_dir/articles"
export WCM_VIDEO_OUTBOX_DIR="$demo_dir/videos"
export WCM_WECHAT_DRAFT_DIR="$demo_dir/drafts"
export WCM_WECHAT_PENDING_DIR="$demo_dir/pending"
export WCM_WECHAT_PUBLISHED_BACKUP_DIR="$demo_dir/published"
export WCM_ALLOW_WECHAT_PREVIEW=false WCM_ALLOW_WECHAT_PUBLISH=false
export WCM_PUBLISH_POLICY=draft_only

uv run --frozen qiao-wechat init
uv run --frozen qiao-wechat create-article \
  --title "把灵感变成一篇好读的文章" \
  --markdown docs/showcase/sample.md --theme blue_gold_editorial
uv run --frozen qiao-wechat render 1
```

用浏览器打开命令输出的 `wechat_preview.html`。样例是全新数据库中的第 1 篇文章，不调用草稿、上传、预览消息或发布接口。

## 进入正式工作流

1. 源码安装后参考 [配置样例](config.example.env)，写入本机 `.env`。将数据库、输出、内容仓、outbox 路径改成自己的可用路径，勿直接套用示例部署路径。
2. 执行 `uv run qiao-wechat init`，再运行本地服务：

   ```bash
   uv run uvicorn qiao_wechat.app:app --host 127.0.0.1 --port 8000
   ```

3. 在 `http://127.0.0.1:8000/docs` 看接口，`/tools/html-draft` 是 HTML 草稿入口，`/preview/themes` 为主题画廊（同端口）。Markdown、HTML、账户及素材配置见 [使用说明](docs/USAGE.md)。

默认策略为「本地预览 → 微信草稿箱 → 用户在后台检查并决定发布」。手机消息预览及正式发布默认关闭；账号能力核验见 [OPS.md](OPS.md)。SVG 需要 ImageMagick `convert`，部分图形/公式依赖外部服务（Kroki / CodeCogs）；详细支持边界见 [排版引擎](docs/USAGE.md#排版引擎) 与 [架构说明](docs/ARCHITECTURE.md)。服务面向受信任的本地操作者，不直接暴露公网。

## 项目信息

- [项目目标](PROJECT.md) · [维护者启动协议](AGENTS.md) · [技术决策](docs/DECISIONS.md)
- [当前任务与验收](plans/2026-09-draft-workflow-reliability/task_plan.md) · [实际进展](plans/2026-09-draft-workflow-reliability/progress.md)
- 旧名 `wx-content-mesh-python`、旧端口等历史迁移信息见 [归档](plans/2026-09-rename-archive/) 和 [使用说明](docs/USAGE.md)；当前包名 `qiao_wechat`。

目前仓库没有统一的 LICENSE 文件，许可证类型尚待维护者确认；本次展示不新增授权声明，也不改变已有第三方素材的许可。
