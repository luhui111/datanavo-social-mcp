# DataNavoAPI Social MCP — Open-Source Social Media Comment Intelligence MCP Server & CLI

[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/luhui111/datanavo-social-mcp)

> English | [简体中文](https://github.com/luhui111/datanavo-social-mcp/blob/main/README.zh-CN.md)

**Zero-dependency Model Context Protocol (MCP) server and CLI** for analyzing English & Chinese social media comments (TikTok, YouTube, Douyin, Bilibili), parsing Douyin identifiers (`sec_uid` / `aweme_id` / `modal_id` / `v.douyin.com`), converting Bilibili `BV1...` ↔ `av...` IDs offline, and planning or running resilient YouTube Data API v3 comment pagination.

Built and maintained by **[DataNavoAPI](https://datanavoapi.com/)**.

- **Need managed multi-page TikTok & YouTube comment extraction?** See [DataNavoAPI Comment Analysis](https://datanavoapi.com/comment-analysis/) (US$10 one-time pack for 100 pages of top-level TikTok & YouTube comment analysis).
- **Want to paste comments in your browser right now?** Try the free [DataNavoAPI Comment Analyzer](https://datanavoapi.com/tools/comment-analyzer/).

---

## MCP Client Setup

Use Node.js 18 or later with `npx`. The first run downloads a pinned revision from GitHub. On npm 12, `--allow-remote=root` permits the direct download for this command only. Check the installation in a terminal. The output should include `BV17x411w7KC`.

```bash
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid av170001
```

Merge the example for your client into its existing settings and restart it. You should see five tools. The `serve` command waits silently for messages on standard input. Set `YOUTUBE_API_KEY` in your client's local environment only for live YouTube comment fetching.

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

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

Add to `.cursor/mcp.json` in your workspace (or global Cursor MCP settings):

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

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.datanavo_social]
command = "npx"
args = ["-y", "--allow-remote=root", "https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6", "serve"]
```

### Running from a Git checkout

From the repository root, run the server directly with Node.js.

```bash
node ./bin/cli.mjs serve
```

---

## Features

Most comment tools stop at a 3-bucket sentiment score (`positive / neutral / negative`). Creators, TikTok Shop sellers, YouTube teams, and AI agents need **actionable comment structure**:

- **6-category bilingual classification (EN + ZH)** with multi-label signal tracking: `question`, `issue`, `request`, `praise`, `buying_intent`, and `other`.
- **Clustered viewer questions, product objections, and feature/content requests** with counts, denominator-transparent shares, total likes, and verbatim sample quotes.
- **Bilingual n-gram keyword frequency** + **video timestamp mention extraction** (`4:21`, `01:30`, `1:04:22`, `4：21`).
- **Cross-video comparison** (e.g., TikTok vs. YouTube comment share deltas in percentage points, shared vs. unique keywords, full denominator transparency).
- **Both JSON and RFC 4180 CSV export** (summary CSV and full row-by-row categorized CSV).
- **Platform engineering utilities built in**:
  - **Douyin URL & ID parser** (`sec_uid`, `aweme_id`, `?modal_id=`, `v.douyin.com` short links, numeric `uid`, `unique_id`) with exact API parameter mapping and honest engineering boundaries.
  - **Exact Bilibili `BV1...` ↔ `av...` converter** using Bilibili's BigInt base-58 XOR/mask algorithm (supports both classic `av170001` ↔ `BV17x411w7KC` and post-2024 `> 2^32` `av` IDs).
  - **YouTube Data API v3 `commentThreads.list` quota calculator & paginator** (`1 unit/call`, `maxResults=100`, `10,000 units/day` default quota) with duplicate-cursor loop protection, `403 commentsDisabled` / `quotaExceeded` handling, and offline `dry_run` / `fixturePages` modes.
- **Zero external npm dependencies**: pure Node.js ESM (`>= 18`), runs offline immediately with zero supply-chain bloat.

---

## Quick Comparison

| Capability | Basic Sentiment Counter | DataNavoAPI Social MCP (Local MIT) | [DataNavoAPI Comment Analysis](https://datanavoapi.com/comment-analysis/) (Managed) |
| :--- | :--- | :--- | :--- |
| Cost | Free / SaaS | **Free & Open Source (MIT)** | US$10 one-time (100 pages TikTok & YouTube) |
| Bilingual EN + ZH intent categories | Rarely | **Yes** (6 categories + multi-label tags) | **Yes** |
| Clustered top questions & objections | No | **Yes** (with sample quotes & shares) | **Yes** |
| Timestamp mentions (`4:21`, `01:30`) | No | **Yes** | **Yes** |
| Cross-video comparison & CSV export | Rarely | **Yes** (JSON, Summary CSV, Rows CSV) | **Yes** |
| Live TikTok + YouTube comment fetching | N/A | YouTube via your own API key (TikTok via pasted/exported comments) | **Managed multi-page fetch included** |
| MCP Server for Claude / Cursor / Codex | No | **Yes** (JSON-RPC 2.0 stdio, 5 tools) | Works alongside this MCP server |

---


## MCP Tools Reference

| Tool | Purpose | Network Required? |
| :--- | :--- | :--- |
| `analyze_comments` | Bilingual (EN/ZH) comment classification, top questions/issues/requests/buying-intent clustering, n-gram keywords, timestamps, JSON / Summary CSV / Rows CSV export | No (100% offline) |
| `compare_comment_sets` | Denominator-transparent comparison across 2+ comment datasets (e.g., TikTok vs. YouTube) with percentage-point deltas and shared/unique keywords | No (100% offline) |
| `parse_douyin_identifier` | Parse Douyin `/user/<sec_uid>`, `/video/<aweme_id>`, `/note/<aweme_id>`, `?modal_id=`, `v.douyin.com` share text, raw `sec_uid`, `uid`, `unique_id` + API parameter map | No (100% offline) |
| `convert_bilibili_id` | Exact mathematical `BV1...` ↔ `av...` converter (supports classic + post-2024 `> 2^32` IDs and `bilibili.com` URLs) | No (100% offline) |
| `youtube_comment_quota_and_paginate` | Official YouTube Data API v3 `commentThreads.list` quota calculator (`mode: "quota"`), request preview (`mode: "dry_run"`), and resilient `nextPageToken` paginator (`mode: "paginate"`) | Only in live `paginate` mode (not needed for `quota`, `dry_run`, or `fixturePages`) |

---

## CLI Usage

```bash
# Start MCP server over stdio
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 serve

# Analyze comments from .txt, .json, or .csv
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./comments.txt --platform tiktok --format json
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./comments.csv --format summary-csv > summary.csv
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./comments.json --format rows-csv > categorized.csv

# Compare TikTok vs YouTube comment files
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 analyze ./tiktok.txt --label TikTok --compare ./youtube.txt --compare-label YouTube

# Parse a Douyin URL, share snippet, or identifier
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 parse-douyin "https://www.douyin.com/user/MS4wLjABAAAAexample1234567890abcdef?modal_id=7312345678901234567"

# Convert Bilibili BV <-> av
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid BV17x411w7KC
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 convert-bvid av170001

# Calculate YouTube Data API v3 commentThreads.list quota
npx -y --allow-remote=root https://codeload.github.com/luhui111/datanavo-social-mcp/tar.gz/e2916999188ac0be1f77cbe1d7eccc5d7673f4c6 yt-quota 25000 --page-size 100 --replies 40
```

---

## Engineering Boundaries (Honest by Design)

1. **Douyin `uid` / `unique_id` → `sec_uid`**: `sec_uid` (`MS4wLjAB...`) is an opaque server-issued identifier. It **cannot** be mathematically derived offline from a numeric `uid` or `unique_id` (抖音号). `parse_douyin_identifier` explicitly flags `requiresNetworkResolution: true` whenever a server lookup or HTTP `302` redirect (`v.douyin.com`) is required.
2. **Denominator Transparency**: Every percentage emitted by `analyze_comments` and `compare_comment_sets` explicitly prints `analyzedCount` (excluding blank lines) alongside `totalInputCount` and `skippedEmptyCount`. Primary categories are mutually exclusive (sum to 100%), while `signalBreakdown` preserves overlapping multi-label intent (for example, `"Where can I buy this?"` counts in both `buying_intent` and `question`).
3. **YouTube Pagination Safety**: `fetchAllYouTubeComments` tracks every seen `pageToken` to prevent infinite duplicate-cursor loops, enforces `maxPages`, classifies `403 commentsDisabled` vs. `403 quotaExceeded` vs. `404 videoNotFound`, and preserves partial comments fetched before an error occurs.

---

## Development & Testing

Zero dependencies required — run the full test suite (analyzers, CSV exports, Douyin parser, Bilibili BV/AV round-trip, YouTube paginator mocks, CLI commands, and end-to-end MCP JSON-RPC stdio protocol tests) with Node's built-in test runner:

```bash
node --test ./tests/all.test.mjs
```

---

## License

MIT © [DataNavoAPI](https://datanavoapi.com/)
