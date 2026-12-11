#!/usr/bin/env node
/**
 * DataNavo Social MCP & CLI (`datanavo-social-mcp`)
 * Commands:
 *   serve                         Start the MCP JSON-RPC 2.0 server on stdio
 *   analyze <file> [options]      Analyze comments from a .txt / .json / .csv file (or "-" for stdin)
 *   parse-douyin <input>          Parse Douyin URL, share text, sec_uid, aweme_id, uid, or unique_id
 *   convert-bvid <id>             Convert Bilibili BV1... <-> av... or Bilibili video URL
 *   yt-quota <count> [options]    Calculate YouTube Data API v3 commentThreads.list quota
 */

import fs from "node:fs";
import path from "node:path";
import {
  analyzeComments,
  compareCommentSets,
  exportSummaryCsv,
  exportCategorizedCsv,
  exportComparisonCsv,
} from "../src/analyzers/comments.mjs";
import { parseDouyinIdentifier } from "../src/tools/douyin-id.mjs";
import { convertBilibiliId } from "../src/tools/bilibili-id.mjs";
import { estimateQuota } from "../src/tools/youtube-paginator.mjs";
import { SERVER_INFO, startStdioServer } from "../src/mcp-server.mjs";

const HELP_TEXT = `datanavo-social-mcp v${SERVER_INFO.version} — DataNavoAPI Open-Source Social MCP Server & CLI

Usage:
  datanavo-social-mcp serve
      Start the Model Context Protocol (MCP) JSON-RPC 2.0 server over stdio.

  datanavo-social-mcp analyze <file> [options]
      Analyze English + Chinese social comments (.txt, .json, .csv, or "-" for stdin).
      Options:
        --format <json|summary-csv|rows-csv>   Output format (default: json)
        --platform <name>                      Platform tag (tiktok, youtube, douyin, bilibili)
        --label <name>                         Dataset label
        --compare <file2>                      Compare against a second comment file
        --compare-label <name>                 Label for the second dataset
        --compact                              Omit categorizedComments rows in JSON mode

  datanavo-social-mcp parse-douyin <input>
      Parse a Douyin URL, share snippet, sec_uid, aweme_id, uid, or unique_id.

  datanavo-social-mcp convert-bvid <id>
      Exact offline Bilibili BV1... <-> av... converter (also accepts bilibili.com URLs).

  datanavo-social-mcp yt-quota <commentCount> [options]
      Calculate YouTube Data API v3 commentThreads.list pages & quota usage.
      Options:
        --page-size <1-100>                    maxResults per page (default: 100)
        --replies <count>                      Extra comments.list calls for >5-reply threads
        --daily-limit <units>                  Daily project quota limit (default: 10000)

  datanavo-social-mcp --help | --version

Homepage: https://datanavoapi.com/
`;

function readInputSource(fileArg) {
  if (fileArg === "-") {
    return fs.readFileSync(0, "utf8");
  }
  const resolved = path.resolve(fileArg);
  return fs.readFileSync(resolved, "utf8");
}

function parseFlags(args) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const eqIdx = key.indexOf("=");
      if (eqIdx !== -1) {
        flags[key.slice(0, eqIdx)] = key.slice(eqIdx + 1);
      } else if (i + 1 < args.length && !args[i + 1].startsWith("--")) {
        flags[key] = args[i + 1];
        i++;
      } else {
        flags[key] = true;
      }
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0 || rawArgs.includes("--help") || rawArgs.includes("-h")) {
    process.stdout.write(HELP_TEXT);
    return;
  }
  if (rawArgs[0] === "--version" || rawArgs[0] === "-v") {
    process.stdout.write(`${SERVER_INFO.name} v${SERVER_INFO.version}\n`);
    return;
  }

  const [command, ...rest] = rawArgs;
  const { positionals, flags } = parseFlags(rest);

  try {
    switch (command) {
      case "serve": {
        startStdioServer();
        return;
      }

      case "analyze": {
        const fileArg = positionals[0];
        if (!fileArg) {
          throw new Error("Usage: datanavo-social-mcp analyze <file> [--format json|summary-csv|rows-csv]");
        }
        const content = readInputSource(fileArg);
        const label = typeof flags.label === "string" ? flags.label : fileArg === "-" ? "stdin" : path.basename(fileArg);
        const platform = typeof flags.platform === "string" ? flags.platform : "unknown";
        const format = typeof flags.format === "string" ? flags.format : "json";

        if (typeof flags.compare === "string") {
          const content2 = readInputSource(flags.compare);
          const label2 =
            typeof flags["compare-label"] === "string"
              ? flags["compare-label"]
              : path.basename(flags.compare);
          const comparison = compareCommentSets([
            { label, platform, comments: content },
            { label: label2, platform: "unknown", comments: content2 },
          ]);
          if (format === "csv" || format === "summary-csv") {
            process.stdout.write(exportComparisonCsv(comparison));
          } else {
            process.stdout.write(`${JSON.stringify(comparison, null, 2)}\n`);
          }
          return;
        }

        const analysis = analyzeComments(content, { label, platform });
        if (format === "summary-csv") {
          process.stdout.write(exportSummaryCsv(analysis));
        } else if (format === "rows-csv") {
          process.stdout.write(exportCategorizedCsv(analysis));
        } else if (format === "json") {
          const out = flags.compact
            ? (() => {
                const { categorizedComments, ...summary } = analysis;
                return summary;
              })()
            : analysis;
          process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
        } else {
          throw new Error(`Unsupported --format "${format}". Expected json, summary-csv, or rows-csv.`);
        }
        return;
      }

      case "parse-douyin": {
        const input = positionals.join(" ").trim();
        if (!input) {
          throw new Error("Usage: datanavo-social-mcp parse-douyin <url-or-id>");
        }
        const result = parseDouyinIdentifier(input);
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return;
      }

      case "convert-bvid": {
        const id = positionals[0];
        if (!id) {
          throw new Error("Usage: datanavo-social-mcp convert-bvid <BV1...|av...|url>");
        }
        const result = convertBilibiliId(id);
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return;
      }

      case "yt-quota": {
        const countArg = positionals[0];
        if (countArg === undefined) {
          throw new Error("Usage: datanavo-social-mcp yt-quota <commentCount> [--page-size 100] [--replies 0]");
        }
        const result = estimateQuota(Number(countArg), {
          pageSize: flags["page-size"] !== undefined ? Number(flags["page-size"]) : 100,
          extraReplyCalls: flags.replies !== undefined ? Number(flags.replies) : 0,
          dailyQuotaLimit: flags["daily-limit"] !== undefined ? Number(flags["daily-limit"]) : 10000,
        });
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
        return;
      }

      default:
        throw new Error(`Unknown command "${command}". Run "datanavo-social-mcp --help" for usage.`);
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  }
}

main();
