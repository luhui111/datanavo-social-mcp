# DataNavoAPI Social MCP — 开源社媒评论智能分析 MCP Server 与 CLI

[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/luhui111/datanavo-social-mcp)

> [English](https://github.com/luhui111/datanavo-social-mcp#readme) | 简体中文

**零外部依赖的开源 Model Context Protocol (MCP) 服务端与命令行工具**，面向抖音、B站、TikTok Shop、YouTube 开发者、跨境运营与 AI Agent 工作流，提供中英双语评论结构化分析、抖音链接/ID 解析、B站 `BV`/`AV` 离线精确互转，以及 YouTube Data API v3 评论配额计算与分页拉取能力。

由 **[DataNavoAPI（观流）](https://datanavoapi.com/)** 开源维护。

- **需要批量抓取并分析 TikTok / YouTube 多页评论？** 查看 [DataNavoAPI 评论分析服务](https://datanavoapi.com/comment-analysis/)（一次性 US$10，包含 100 页 TikTok & YouTube 顶层评论分析）。
- **想在浏览器里直接粘贴评论体验？** 使用免费的 [DataNavoAPI 在线评论分析工具](https://datanavoapi.com/tools/comment-analyzer/)。

---

## AI 客户端配置（MCP）

需要 Node.js 18 或更高版本及 `npx`。首次运行会从 GitHub 下载固定版本。npm 12 需要加上 `--allow-remote=root`，仅本次运行允许直接下载，示例已包含该参数。先在终端验证安装，输出应包含 `BV17x411w7KC`。

```bash
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid av170001
```

选用下方对应客户端的配置，合并到已有设置并重启客户端。连接成功后可看到 5 个工具。`serve` 会等待客户端通过标准输入发送消息，终端没有欢迎语是正常现象。仅在实时获取 YouTube 评论时，才需在客户端本地设置环境变量 `YOUTUBE_API_KEY`。

### Claude Desktop

编辑 `~/Library/Application Support/Claude/claude_desktop_config.json`（macOS）或 `%APPDATA%\Claude\claude_desktop_config.json`（Windows）：

```json
{
  "mcpServers": {
    "datanavo-social": {
      "command": "npx",
      "args": ["-y", "--allow-remote=root", "https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6", "serve"]
    }
  }
}
```

### Cursor

在项目 `.cursor/mcp.json` 中添加：

```json
{
  "mcpServers": {
    "datanavo-social": {
      "command": "npx",
      "args": ["-y", "--allow-remote=root", "https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6", "serve"]
    }
  }
}
```

### OpenAI Codex CLI

在 `~/.codex/config.toml` 中添加：

```toml
[mcp_servers.datanavo_social]
command = "npx"
args = ["-y", "--allow-remote=root", "https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6", "serve"]
```

---

## 核心能力

1. **中英双语评论意图引擎 (`analyze_comments`)**
   - 6 类结构化意图分类：`question`（观众提问）、`issue`（产品痛点/质疑/故障）、`request`（功能/选题/催更请求）、`praise`（正向好评）、`buying_intent`（求链接/问价格/下单意向）、`other`（其他）。
   - 同时保留 **单选主分类（总和 100%，分母透明）** 与 **多标签信号（如「哪里买多少钱？」同时计入购买意向和提问）**。
   - 自动聚类提取 **高频观众提问、高频产品异议/踩雷点、高频催更/功能需求**，附带出现次数、占比、总点赞与原话摘录。
   - 支持 **中英双语 n-gram 关键词统计** 与 **视频时间戳提及提取**（自动识别 `4:21`、`01:30`、`1:04:22` 及中文全角冒号 `4：21`）。
   - 同时支持 **结构化 JSON**、**汇总 CSV（`summary_csv`）** 和 **逐条分类明细 CSV（`rows_csv`）** 导出。

2. **跨平台 / 跨视频对比 (`compare_comment_sets`)**
   - 一键对比 TikTok vs YouTube、或竞品视频 A vs B 的评论意图占比（含百分点差值 `pp`、完整分母透明说明、共有关键词与各自独有关键词）。

3. **抖音 URL 与标识符工程解析 (`parse_douyin_identifier`)**
   - 自动解析 `/user/<sec_uid>`、`/video/<aweme_id>`、`/note/<aweme_id>`、`?modal_id=<id>`，以及直接从抖音 App 复制的整段分享口令中的 `v.douyin.com` 短链。
   - 清晰区分 `sec_uid`（`MS4wLjAB...`）、19 位 `aweme_id`、纯数字 `uid` 与 `unique_id`（抖音号），输出准确的 API 参数映射。
   - **明确声明工程边界**：`sec_uid` 是抖音服务端签发的不透明标识，**无法通过纯数字 `uid` 或抖音号离线算法反推**；`v.douyin.com` 短链必须跟随 HTTP `302 Location` 重定向获取真实 ID。

4. **B站 `BV1...` ↔ `av...` 离线精确互转 (`convert_bilibili_id`)**
   - 采用 B站官方 BigInt Base58 XOR/Mask 算法，同时兼容经典 `av` 号（如 `av170001` ↔ `BV17x411w7KC`）以及 2024 年后超过 `2^32` 的超大 `aid`，并支持直接输入完整的 `bilibili.com/video/...` 链接。

5. **YouTube Data API v3 评论配额计算与容错分页 (`youtube_comment_quota_and_paginate`)**
   - 基于官方计费规则（`commentThreads.list` 每次调用消耗 **1 unit**，`maxResults` 最大 **100**，默认每日配额 **10,000 units**）精准测算页数与配额占比。
   - 内置 `nextPageToken` 分页循环、**重复游标防死循环保护（Loop Guard）**、`403 commentsDisabled` / `quotaExceeded` / `404 videoNotFound` 分类处理、中断保留已拉取数据，以及离线 `dry_run` 和 `fixturePages` 测试模式。

---


## 命令行快速上手（CLI）

```bash
# 启动 MCP stdio 服务
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 serve

# 分析评论文件（支持 .txt / .json / .csv）
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./douyin_comments.txt --platform douyin
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./tiktok_comments.csv --format summary-csv > summary.csv
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./tiktok_comments.csv --format rows-csv > rows.csv

# 跨平台对比（如 TikTok vs YouTube）
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./tiktok.txt --label TikTok --compare ./youtube.txt --compare-label YouTube

# 解析抖音分享文案 / 链接 / sec_uid
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 parse-douyin "8.45 复制打开抖音，看看【某博主】的作品 https://v.douyin.com/iRNBho6u/"

# B站 BV / AV 离线互转
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid BV17x411w7KC
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid av170001

# 计算 YouTube Data API v3 评论拉取配额
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 yt-quota 20000 --page-size 100 --replies 50
```

---

## 本地运行与自动化测试

无需安装任何第三方依赖（Node.js `>= 18`）：

```bash
node --test ./tests/all.test.mjs
```

---

## 开源协议

MIT © [DataNavoAPI（观流）](https://datanavoapi.com/)
