/**
 * Standards-compliant Model Context Protocol (MCP) Server over stdio (JSON-RPC 2.0)
 * Zero external dependencies. Supports NDJSON (standard MCP stdio transport) as well as
 * Content-Length framed messages for compatibility with LSP-style JSON-RPC clients.
 */

import {
  analyzeComments,
  compareCommentSets,
  exportSummaryCsv,
  exportCategorizedCsv,
  exportComparisonCsv,
} from "./analyzers/comments.mjs";
import { parseDouyinIdentifier } from "./tools/douyin-id.mjs";
import { convertBilibiliId } from "./tools/bilibili-id.mjs";
import {
  estimateQuota,
  fetchAllYouTubeComments,
} from "./tools/youtube-paginator.mjs";

export const SERVER_INFO = {
  name: "datanavo-social-mcp",
  version: "1.0.0",
};

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
]);
const DEFAULT_PROTOCOL_VERSION = "2024-11-05";

export const TOOLS = [
  {
    name: "analyze_comments",
    description:
      "Analyze English and Chinese social media comments (TikTok, YouTube, Douyin, Bilibili) into structured categories (question, issue, request, praise, buying_intent, other), clustered top viewer questions, product objections/issues, feature/content requests, n-gram keyword frequencies, and video timestamp mentions. Supports JSON, summary CSV, and full categorized rows CSV export.",
    inputSchema: {
      type: "object",
      properties: {
        comments: {
          description:
            "Array of comment strings or objects ({ text, author?, likes?, publishedAt?, id? }), OR a raw newline-delimited text, JSON string, or CSV string.",
          oneOf: [
            { type: "string" },
            {
              type: "array",
              items: {
                oneOf: [{ type: "string" }, { type: "object" }],
              },
            },
          ],
        },
        label: {
          type: "string",
          description: "Optional human-readable label for this dataset (e.g., video title or campaign name).",
        },
        platform: {
          type: "string",
          description: "Optional platform tag (e.g., tiktok, youtube, douyin, bilibili).",
        },
        outputFormat: {
          type: "string",
          enum: ["json", "summary_csv", "rows_csv"],
          default: "json",
          description: "Output representation: 'json' (default), 'summary_csv', or 'rows_csv'.",
        },
        includeCategorizedRows: {
          type: "boolean",
          default: true,
          description: "When outputFormat is 'json', include per-comment categorized rows (set false for compact summary).",
        },
        maxTopGroups: {
          type: "integer",
          minimum: 1,
          maximum: 50,
          default: 10,
        },
        maxKeywords: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          default: 20,
        },
      },
      required: ["comments"],
    },
  },
  {
    name: "compare_comment_sets",
    description:
      "Compare two or more comment datasets (e.g., TikTok vs YouTube, or Video A vs Video B) with full denominator transparency, category share deltas (percentage points), largest audience-intent shifts, and shared vs unique keywords.",
    inputSchema: {
      type: "object",
      properties: {
        sets: {
          type: "array",
          minItems: 2,
          description: "Two or more comment datasets to compare.",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              platform: { type: "string" },
              comments: {
                oneOf: [
                  { type: "string" },
                  {
                    type: "array",
                    items: { oneOf: [{ type: "string" }, { type: "object" }] },
                  },
                ],
              },
            },
            required: ["label", "comments"],
          },
        },
        outputFormat: {
          type: "string",
          enum: ["json", "csv"],
          default: "json",
        },
      },
      required: ["sets"],
    },
  },
  {
    name: "parse_douyin_identifier",
    description:
      "Parse a Douyin (抖音) URL, app share snippet, or raw identifier. Extracts sec_uid (MS4wLjAB...), aweme_id, modal_id, v.douyin.com short_code, numeric uid, or unique_id (抖音号), returns exact API parameter mappings, and states honest boundaries (no fabricated offline uid->sec_uid conversion).",
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "string",
          description: "Douyin user/video/note URL, share text containing v.douyin.com, sec_uid, aweme_id, uid, or unique_id.",
        },
      },
      required: ["input"],
    },
  },
  {
    name: "convert_bilibili_id",
    description:
      "Exact offline mathematical converter between Bilibili BV1... IDs and av... numeric IDs (supports both classic avIDs and post-2024 >2^32 avIDs, plus full bilibili.com video URLs).",
    inputSchema: {
      type: "object",
      properties: {
        id: {
          type: "string",
          description: "Bilibili BV ID (e.g., 'BV17x411w7KC'), av ID (e.g., 'av170001' or '170001'), or bilibili.com video URL.",
        },
      },
      required: ["id"],
    },
  },
  {
    name: "youtube_comment_quota_and_paginate",
    description:
      "Calculate official YouTube Data API v3 commentThreads.list quota costs (1 unit/call, maxResults=100, 10,000 units/day default) and optionally run resilient nextPageToken pagination (live with apiKey/YOUTUBE_API_KEY, dry-run preview, or offline fixturePages) with duplicate-cursor loop protection and 403 error classification.",
    inputSchema: {
      type: "object",
      properties: {
        mode: {
          type: "string",
          enum: ["quota", "dry_run", "paginate"],
          default: "quota",
          description: "'quota' calculates quota for commentCount; 'dry_run' previews request URL & budget for videoId; 'paginate' fetches pages via YouTube API or fixturePages.",
        },
        commentCount: {
          type: "integer",
          minimum: 0,
          description: "Expected top-level comment count (used in 'quota' mode).",
        },
        videoId: {
          type: "string",
          description: "YouTube 11-char video ID or full YouTube URL (used in 'dry_run' and 'paginate' modes).",
        },
        apiKey: {
          type: "string",
          description: "Optional YouTube Data API v3 key (falls back to YOUTUBE_API_KEY env var).",
        },
        maxPages: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          default: 10,
        },
        pageSize: {
          type: "integer",
          minimum: 1,
          maximum: 100,
          default: 100,
        },
        order: {
          type: "string",
          enum: ["relevance", "time"],
          default: "relevance",
        },
        includeReplies: {
          type: "boolean",
          default: false,
        },
        extraReplyCalls: {
          type: "integer",
          minimum: 0,
          default: 0,
          description: "Optional additional comments.list calls for threads with >5 replies.",
        },
        dailyQuotaLimit: {
          type: "integer",
          minimum: 1,
          default: 10000,
        },
        fixturePages: {
          type: "array",
          description: "Optional mock YouTube API page responses for offline pagination testing.",
          items: { type: "object" },
        },
        analyzeFetched: {
          type: "boolean",
          default: false,
          description: "When true in 'paginate' mode, also runs analyze_comments on the fetched comments.",
        },
      },
    },
  },
];

async function executeTool(name, args = {}) {
  switch (name) {
    case "analyze_comments": {
      if (args.comments === undefined || args.comments === null) {
        throw new Error("Missing required argument: 'comments'.");
      }
      const analysis = analyzeComments(args.comments, {
        label: args.label || "dataset",
        platform: args.platform || "unknown",
        maxTopGroups: args.maxTopGroups ?? 10,
        maxKeywords: args.maxKeywords ?? 20,
      });

      const format = args.outputFormat || "json";
      if (format === "summary_csv") {
        const csv = exportSummaryCsv(analysis);
        return {
          text: csv,
          structuredContent: { format: "summary_csv", csv, meta: analysis.meta },
        };
      }
      if (format === "rows_csv") {
        const csv = exportCategorizedCsv(analysis);
        return {
          text: csv,
          structuredContent: { format: "rows_csv", csv, meta: analysis.meta },
        };
      }

      const payload =
        args.includeCategorizedRows === false
          ? (() => {
              const { categorizedComments, ...summaryOnly } = analysis;
              return summaryOnly;
            })()
          : analysis;

      return {
        text: JSON.stringify(payload, null, 2),
        structuredContent: payload,
      };
    }

    case "compare_comment_sets": {
      if (!Array.isArray(args.sets) || args.sets.length < 2) {
        throw new Error("Argument 'sets' must be an array with at least 2 datasets.");
      }
      const comparison = compareCommentSets(args.sets);
      if (args.outputFormat === "csv") {
        const csv = exportComparisonCsv(comparison);
        return {
          text: csv,
          structuredContent: { format: "csv", csv, denominatorTransparency: comparison.denominatorTransparency },
        };
      }
      return {
        text: JSON.stringify(comparison, null, 2),
        structuredContent: comparison,
      };
    }

    case "parse_douyin_identifier": {
      if (typeof args.input !== "string" || !args.input.trim()) {
        throw new Error("Missing required string argument: 'input'.");
      }
      const result = parseDouyinIdentifier(args.input);
      return {
        text: JSON.stringify(result, null, 2),
        structuredContent: result,
      };
    }

    case "convert_bilibili_id": {
      if (args.id === undefined || args.id === null || String(args.id).trim() === "") {
        throw new Error("Missing required argument: 'id'.");
      }
      const result = convertBilibiliId(String(args.id));
      return {
        text: JSON.stringify(result, null, 2),
        structuredContent: result,
      };
    }

    case "youtube_comment_quota_and_paginate": {
      const mode = args.mode || (args.videoId ? (args.fixturePages || args.apiKey || process.env.YOUTUBE_API_KEY ? "paginate" : "dry_run") : "quota");

      if (mode === "quota") {
        if (args.commentCount === undefined || args.commentCount === null) {
          throw new Error("In 'quota' mode, 'commentCount' is required.");
        }
        const quota = estimateQuota(args.commentCount, {
          pageSize: args.pageSize ?? 100,
          dailyQuotaLimit: args.dailyQuotaLimit ?? 10000,
          extraReplyCalls: args.extraReplyCalls ?? 0,
        });
        return {
          text: JSON.stringify(quota, null, 2),
          structuredContent: quota,
        };
      }

      if (!args.videoId) {
        throw new Error(`In '${mode}' mode, 'videoId' is required.`);
      }

      const fetchResult = await fetchAllYouTubeComments({
        apiKey: args.apiKey,
        videoId: args.videoId,
        maxPages: args.maxPages ?? 10,
        pageSize: args.pageSize ?? 100,
        order: args.order ?? "relevance",
        includeReplies: Boolean(args.includeReplies),
        dryRun: mode === "dry_run",
        fixturePages: Array.isArray(args.fixturePages) ? args.fixturePages : null,
      });

      const output = { ...fetchResult };
      if (args.analyzeFetched && fetchResult.comments.length > 0) {
        output.analysis = analyzeComments(fetchResult.comments, {
          label: `YouTube:${fetchResult.videoId}`,
          platform: "youtube",
        });
      }

      return {
        text: JSON.stringify(output, null, 2),
        structuredContent: output,
      };
    }

    default:
      throw new Error(`Unknown tool: "${name}".`);
  }
}

/**
 * Handle a single parsed JSON-RPC 2.0 request/notification object.
 * Returns a JSON-RPC response object, or `null` for notifications (no `id`).
 */
export async function handleJsonRpcMessage(message) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    return {
      jsonrpc: "2.0",
      id: message?.id ?? null,
      error: {
        code: -32600,
        message: "Invalid Request: expected JSON-RPC 2.0 object.",
      },
    };
  }

  const { id, method, params } = message;
  const isNotification = id === undefined;

  if (typeof method !== "string") {
    if (isNotification) return null;
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid Request: missing method." },
    };
  }

  // Standard MCP notifications
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    const requestedVersion = params?.protocolVersion;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
      ? requestedVersion
      : DEFAULT_PROTOCOL_VERSION;

    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: {
          tools: {
            listChanged: false,
          },
        },
        serverInfo: SERVER_INFO,
      },
    };
  }

  if (method === "ping") {
    return {
      jsonrpc: "2.0",
      id,
      result: {},
    };
  }

  if (method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: TOOLS,
      },
    };
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const toolArgs = params?.arguments ?? {};
    if (typeof toolName !== "string") {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Invalid params: 'name' must be a string." },
      };
    }

    const exists = TOOLS.some((t) => t.name === toolName);
    if (!exists) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: `Unknown tool: "${toolName}".` },
      };
    }

    try {
      const outcome = await executeTool(toolName, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: outcome.text,
            },
          ],
          structuredContent: outcome.structuredContent,
          isError: false,
        },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: err instanceof Error ? err.message : String(err),
            },
          ],
          isError: true,
        },
      };
    }
  }

  if (isNotification) {
    return null;
  }

  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: "${method}".`,
    },
  };
}

/**
 * Start the MCP server listening on stdio (supports both NDJSON and Content-Length framing).
 */
export function startStdioServer({
  input = process.stdin,
  output = process.stdout,
} = {}) {
  let buffer = Buffer.alloc(0);
  let useContentLengthFraming = false;

  function writeResponse(responseObj) {
    if (!responseObj) return;
    const json = JSON.stringify(responseObj);
    if (useContentLengthFraming) {
      const byteLen = Buffer.byteLength(json, "utf8");
      output.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
    } else {
      output.write(`${json}\n`);
    }
  }

  async function processRawJson(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      writeResponse({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON." },
      });
      return;
    }

    const response = await handleJsonRpcMessage(parsed);
    writeResponse(response);
  }

  // Serialized processing queue to preserve response ordering
  let queue = Promise.resolve();

  function enqueue(rawText) {
    queue = queue.then(() => processRawJson(rawText)).catch(() => {});
  }

  function drainBuffer() {
    while (buffer.length > 0) {
      // Skip leading blank CR/LF bytes
      let start = 0;
      while (start < buffer.length && (buffer[start] === 0x0a || buffer[start] === 0x0d)) {
        start++;
      }
      if (start > 0) {
        buffer = buffer.subarray(start);
      }
      if (buffer.length === 0) break;

      // Check for Content-Length header framing
      const headPreview = buffer.subarray(0, Math.min(buffer.length, 32)).toString("ascii");
      if (/^Content-Length:/i.test(headPreview)) {
        useContentLengthFraming = true;
        const sepIdx = buffer.indexOf("\r\n\r\n");
        if (sepIdx === -1) break; // wait for complete header
        const headerStr = buffer.subarray(0, sepIdx).toString("ascii");
        const match = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!match) {
          buffer = buffer.subarray(sepIdx + 4);
          continue;
        }
        const contentLength = Number(match[1]);
        const bodyStart = sepIdx + 4;
        if (buffer.length < bodyStart + contentLength) break; // wait for full body
        const body = buffer.subarray(bodyStart, bodyStart + contentLength).toString("utf8");
        buffer = buffer.subarray(bodyStart + contentLength);
        enqueue(body);
        continue;
      }

      // Standard MCP stdio transport: newline-delimited JSON
      const newlineIdx = buffer.indexOf(0x0a);
      if (newlineIdx === -1) break; // wait for line completion
      const line = buffer.subarray(0, newlineIdx).toString("utf8");
      buffer = buffer.subarray(newlineIdx + 1);
      enqueue(line);
    }
  }

  input.on("data", (chunk) => {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8");
    buffer = Buffer.concat([buffer, buf]);
    drainBuffer();
  });

  input.on("end", () => {
    if (buffer.length > 0) {
      const remaining = buffer.toString("utf8").trim();
      buffer = Buffer.alloc(0);
      if (remaining && !/^Content-Length:/i.test(remaining)) {
        enqueue(remaining);
      }
    }
  });

  return {
    getPendingQueue: () => queue,
  };
}
