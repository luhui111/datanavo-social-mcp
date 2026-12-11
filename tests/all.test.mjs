import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PassThrough } from "node:stream";

import {
  CATEGORIES,
  analyzeComments,
  compareCommentSets,
  extractTimestamps,
  exportSummaryCsv,
  exportCategorizedCsv,
  exportComparisonCsv,
  parseDouyinIdentifier,
  avToBv,
  bvToAv,
  convertBilibiliId,
  extractYouTubeVideoId,
  estimateQuota,
  fetchAllYouTubeComments,
  startStdioServer,
} from "../src/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "../bin/cli.mjs");

// ============================================================================
// 1. Bilingual Comment Analyzer Tests
// ============================================================================
test("analyzeComments classifies EN + ZH comments, clusters topics, extracts keywords & timestamps", () => {
  const sampleComments = [
    { id: "1", author: "alice", likes: 45, text: "Where can I buy this wireless mic? How much does it cost?" },
    { id: "2", author: "bob", likes: 18, text: "Drop the product link please, where to buy the wireless mic?" },
    { id: "3", author: "chen", likes: 30, text: "请问这个无线麦克风多少钱？求购买链接！" },
    { id: "4", author: "dave", likes: 22, text: "Mine stopped working after two days, battery drains super fast and audio is low." },
    { id: "5", author: "li", likes: 12, text: "用了一周就坏了，连接经常断，太贵了感觉踩雷，准备退货。" },
    { id: "6", author: "eva", likes: 55, text: "Please make a part 2 comparing this wireless mic with Rode at 4:21!" },
    { id: "7", author: "wang", likes: 15, text: "催更下一期！能不能出个教程对比一下大疆麦克风？01:30 那里讲得太清楚了" },
    { id: "8", author: "frank", likes: 8, text: "Does this wireless mic work with iPhone 16 USB-C?" },
    { id: "9", author: "zhao", likes: 9, text: "请问支持苹果16接口吗？4：21 提到的降噪模式怎么开？" },
    { id: "10", author: "grace", likes: 100, text: "Super helpful review, thank you! Subscribed immediately." },
    { id: "11", author: "zhou", likes: 66, text: "干货满满，讲得真好，已三连收藏！" },
    { id: "12", author: "misc", likes: 1, text: "First comment here 1:04:22" },
    { id: "13", author: "empty", likes: 0, text: "   " }, // skipped empty
  ];

  const res = analyzeComments(sampleComments, { label: "Mic Review", platform: "tiktok" });

  // Denominator transparency
  assert.equal(res.meta.totalInputCount, 13);
  assert.equal(res.meta.analyzedCount, 12);
  assert.equal(res.meta.skippedEmptyCount, 1);

  // Primary category counts sum to analyzedCount
  const primarySum = CATEGORIES.reduce((acc, c) => acc + res.categoryBreakdown[c].count, 0);
  assert.equal(primarySum, 12);

  assert.equal(res.categoryBreakdown.buying_intent.count, 3);
  assert.equal(res.categoryBreakdown.issue.count, 2);
  assert.equal(res.categoryBreakdown.request.count, 2);
  assert.equal(res.categoryBreakdown.question.count, 2);
  assert.equal(res.categoryBreakdown.praise.count, 2);
  assert.equal(res.categoryBreakdown.other.count, 1);

  // Multi-label signals: buying_intent questions also appear in question signals!
  assert.ok(res.signalBreakdown.question.count >= 5, "Buying-intent & request questions should also trigger question signal");

  // Clustered outputs populated
  assert.ok(res.topQuestions.length >= 2);
  assert.ok(res.topIssues.length >= 1);
  assert.ok(res.topRequests.length >= 1);
  assert.ok(res.topBuyingIntent.length >= 1);
  assert.ok(res.topBuyingIntent[0].sampleQuotes.length >= 1);

  // N-gram keywords include bilingual terms like "wireless mic" / "麦克风"
  const kwTerms = res.keywords.map((k) => k.term);
  assert.ok(
    kwTerms.includes("wireless mic") || kwTerms.includes("wireless"),
    `Expected 'wireless mic' or 'wireless' in keywords: ${kwTerms.join(", ")}`
  );
  assert.ok(
    kwTerms.some((t) => t.includes("麦克") || t.includes("克风")),
    `Expected Chinese mic n-gram in keywords: ${kwTerms.join(", ")}`
  );

  // Timestamps extracted and normalized (4:21 appears twice including Chinese full-width 4：21)
  const tsMap = Object.fromEntries(res.timestamps.map((t) => [t.timestamp, t]));
  assert.equal(tsMap["4:21"].count, 2);
  assert.equal(tsMap["4:21"].seconds, 261);
  assert.equal(tsMap["1:30"].count, 1);
  assert.equal(tsMap["1:30"].seconds, 90);
  assert.equal(tsMap["1:04:22"].seconds, 3862);
});

test("extractTimestamps ignores invalid time strings", () => {
  const valid = extractTimestamps("Check 0:45, 4:21, 1:02:03, and skip 99:99 or 12:75");
  assert.deepEqual(
    valid.map((v) => v.timestamp),
    ["0:45", "4:21", "1:02:03"]
  );
});

test("analyzeComments supports CSV string input and exports valid summary CSV & categorized rows CSV", () => {
  const csvIn = [
    'id,author,likes,text',
    'c1,userA,10,"Where to buy this, and is there a coupon?"',
    'c2,userB,5,"Stopped working, terrible quality!"',
    'c3,userC,2,"Love this, super helpful!"',
  ].join("\n");

  const analysis = analyzeComments(csvIn, { label: "CSV Test", platform: "youtube" });
  assert.equal(analysis.meta.analyzedCount, 3);
  assert.equal(analysis.categoryBreakdown.buying_intent.count, 1);
  assert.equal(analysis.categoryBreakdown.issue.count, 1);
  assert.equal(analysis.categoryBreakdown.praise.count, 1);

  const summaryCsv = exportSummaryCsv(analysis);
  assert.ok(summaryCsv.startsWith("section,key,count,share_pct,denominator,detail\n"));
  assert.ok(summaryCsv.includes("primary_category,buying_intent,1,33.33,3,"));

  const rowsCsv = exportCategorizedCsv(analysis);
  assert.ok(rowsCsv.startsWith("index,id,author,likes,published_at,primary_category,all_tags,language,timestamps,text\n"));
  // Properly quotes text containing commas
  assert.ok(rowsCsv.includes('"Where to buy this, and is there a coupon?"'));
});

test("compareCommentSets computes cross-video TikTok vs YouTube deltas with denominator transparency", () => {
  const tiktokComments = [
    "Where to buy this?",
    "Link please!",
    "How much is shipping to US?",
    "Ordered mine from TikTok shop!",
    "Love this product!",
  ];
  const youtubeComments = [
    "Does this support 4K60 external recording?",
    "How does the battery compare to Sony?",
    "Please make a part 2 tutorial on color grading",
    "Can you compare this with DJI next video?",
    "Great deep dive review, thank you!",
    "Audio is low at 3:15, disappointed",
  ];

  const cmp = compareCommentSets([
    { label: "TikTok", platform: "tiktok", comments: tiktokComments },
    { label: "YouTube", platform: "youtube", comments: youtubeComments },
  ]);

  assert.equal(cmp.denominatorTransparency[0].analyzedCount, 5);
  assert.equal(cmp.denominatorTransparency[1].analyzedCount, 6);
  // TikTok has 80% buying_intent vs YouTube 0% -> +80pp delta
  assert.equal(cmp.categoryComparison.buying_intent.deltaPctPoints, 80);
  assert.equal(cmp.categoryComparison.buying_intent.spreadPctPoints, 80);
  assert.ok(cmp.largestShifts[0].category === "buying_intent");

  const cmpCsv = exportComparisonCsv(cmp);
  assert.ok(cmpCsv.startsWith("category,dataset_label,platform,primary_count,denominator,"));
  assert.ok(cmpCsv.includes("buying_intent,TikTok,tiktok,4,5,80"));
});

// ============================================================================
// 2. Douyin Identifier Parser Tests
// ============================================================================
test("parseDouyinIdentifier handles user URL, video URL, modal_id, v.douyin.com share text, and raw IDs honestly", () => {
  const secUid = "MS4wLjABAAAA8U_l6rzsCt7b2019abcdefghijKLMNOPQRSTUV";

  // 1. User URL with modal_id
  const userWithModal = parseDouyinIdentifier(
    `https://www.douyin.com/user/${secUid}?from_tab_name=main&modal_id=7312345678901234567`
  );
  assert.equal(userWithModal.ok, true);
  assert.equal(userWithModal.inputType, "user_url_with_modal_video");
  assert.equal(userWithModal.identifiers.sec_uid, secUid);
  assert.equal(userWithModal.identifiers.aweme_id, "7312345678901234567");
  assert.equal(userWithModal.identifiers.modal_id, "7312345678901234567");
  assert.equal(userWithModal.requiresNetworkResolution, false);
  assert.equal(userWithModal.apiMapping.user_profile.ready, true);
  assert.equal(userWithModal.apiMapping.video_comments.ready, true);

  // 2. Video URL
  const videoRes = parseDouyinIdentifier("https://www.douyin.com/video/7345678901234567890");
  assert.equal(videoRes.inputType, "video_url");
  assert.equal(videoRes.identifiers.aweme_id, "7345678901234567890");
  assert.equal(videoRes.requiresNetworkResolution, false);

  // 3. Note URL
  const noteRes = parseDouyinIdentifier("https://www.douyin.com/note/7345678901234567891");
  assert.equal(noteRes.inputType, "note_url");
  assert.equal(noteRes.identifiers.aweme_id, "7345678901234567891");

  // 4. App share text with v.douyin.com short link
  const shareRes = parseDouyinIdentifier(
    "5.12 复制打开抖音，看看【测试账号】的作品 https://v.douyin.com/iRNBho6u/ 03/11 e@B.gB"
  );
  assert.equal(shareRes.ok, true);
  assert.equal(shareRes.inputType, "short_link");
  assert.equal(shareRes.identifiers.short_code, "iRNBho6u");
  assert.equal(shareRes.requiresNetworkResolution, true);
  assert.equal(shareRes.apiMapping.short_link_resolve.ready, false);

  // 5. Raw sec_uid
  const rawSec = parseDouyinIdentifier(secUid);
  assert.equal(rawSec.inputType, "raw_sec_uid");
  assert.equal(rawSec.identifiers.sec_uid, secUid);
  assert.equal(rawSec.requiresNetworkResolution, false);

  // 6. Raw numeric uid -> MUST NOT fabricate sec_uid
  const rawUid = parseDouyinIdentifier("10394857261");
  assert.equal(rawUid.inputType, "raw_numeric_uid");
  assert.equal(rawUid.identifiers.uid, "10394857261");
  assert.equal(rawUid.identifiers.sec_uid, null);
  assert.equal(rawUid.requiresNetworkResolution, true);
  assert.ok(rawUid.boundaries.some((b) => b.includes("CANNOT be mathematically reversed")));

  // 7. Raw unique_id (抖音号) -> MUST NOT fabricate sec_uid
  const rawUnique = parseDouyinIdentifier("@dy_creator.2026");
  assert.equal(rawUnique.inputType, "raw_unique_id");
  assert.equal(rawUnique.identifiers.unique_id, "dy_creator.2026");
  assert.equal(rawUnique.identifiers.sec_uid, null);
  assert.equal(rawUnique.requiresNetworkResolution, true);
});

// ============================================================================
// 3. Bilibili BV <-> AV Converter Tests
// ============================================================================
test("Bilibili BV <-> AV exact math verified against real-world pairs and post-2024 large avIDs", () => {
  const knownPairs = [
    ["170001", "BV17x411w7KC"],
    ["2", "BV1xx411c7mD"],
    ["455017605", "BV1Q541167Qg"],
    ["882584971", "BV1mK4y1C7Bz"],
  ];

  for (const [aid, bvid] of knownPairs) {
    assert.equal(avToBv(aid), bvid);
    assert.equal(avToBv(`av${aid}`), bvid);
    assert.equal(bvToAv(bvid), BigInt(aid));

    const fromBv = convertBilibiliId(bvid);
    assert.equal(fromBv.aid, aid);
    assert.equal(fromBv.avid, `av${aid}`);
    assert.equal(fromBv.bvid, bvid);

    const fromUrl = convertBilibiliId(`https://www.bilibili.com/video/${bvid}/?p=1`);
    assert.equal(fromUrl.aid, aid);
    assert.equal(fromUrl.inputType, "url_bvid");
  }

  // Post-2024 large aid (> 2^32) round-trip
  const largeAid = 112606794827456n;
  const largeBv = avToBv(largeAid);
  assert.match(largeBv, /^BV1[1-9A-HJ-NP-Za-km-z]{9}$/);
  assert.equal(bvToAv(largeBv), largeAid);

  // Invalid inputs throw clean errors
  assert.throws(() => bvToAv("BV2invalid00"), /Invalid Bilibili BV ID/);
  assert.throws(() => avToBv(0), /out of valid Bilibili range/);
});

// ============================================================================
// 4. YouTube Data API v3 Quota & Paginator Tests
// ============================================================================
test("extractYouTubeVideoId and estimateQuota calculate official API v3 quotas accurately", () => {
  assert.equal(extractYouTubeVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractYouTubeVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.throws(() => extractYouTubeVideoId("https://example.com/not-youtube"));

  const q = estimateQuota(25050, { pageSize: 100, extraReplyCalls: 15 });
  assert.equal(q.estimatedPages, 251);
  assert.equal(q.commentThreadsUnits, 251);
  assert.equal(q.replyFetchUnits, 15);
  assert.equal(q.totalQuotaUnits, 266);
  assert.equal(q.percentOfDailyQuota, 2.66);
  assert.equal(q.maxVideosPerDayAtThisSize, 37);
});

function makeYouTubeItem(id, text, likes = 1) {
  return {
    id: `thread_${id}`,
    snippet: {
      totalReplyCount: 0,
      topLevelComment: {
        id,
        snippet: {
          authorDisplayName: `Author_${id}`,
          textOriginal: text,
          likeCount: likes,
          publishedAt: "2026-12-01T10:00:00Z",
        },
      },
    },
  };
}

test("fetchAllYouTubeComments handles multi-page pagination, maxPages, 403 commentsDisabled, 403 quotaExceeded, duplicate cursor guard, and dryRun", async () => {
  // A. Multi-page happy path
  const seenUrls = [];
  const pages = [
    { items: [makeYouTubeItem("c1", "Where to buy?", 5), makeYouTubeItem("c2", "Great video!", 9)], nextPageToken: "TOKEN_2" },
    { items: [makeYouTubeItem("c3", "Stopped working at 1:30", 3)], nextPageToken: "TOKEN_3" },
    { items: [makeYouTubeItem("c4", "Please make part 2!", 7)] },
  ];
  let idx = 0;
  const multiPageRes = await fetchAllYouTubeComments({
    apiKey: "TEST_KEY",
    videoId: "https://youtu.be/dQw4w9WgXcQ",
    maxPages: 10,
    fetchImpl: async (url) => {
      seenUrls.push(url);
      const body = pages[idx++];
      return { ok: true, status: 200, async json() { return body; } };
    },
  });

  assert.equal(multiPageRes.ok, true);
  assert.equal(multiPageRes.pagesFetched, 3);
  assert.equal(multiPageRes.quotaUnitsUsed, 3);
  assert.equal(multiPageRes.comments.length, 4);
  assert.equal(multiPageRes.stoppedReason, "completed");
  assert.equal(multiPageRes.loopGuardTriggered, false);
  assert.ok(seenUrls[1].includes("pageToken=TOKEN_2"));
  assert.ok(seenUrls[2].includes("pageToken=TOKEN_3"));

  // B. maxPages cap returns resumable nextPageToken
  const capped = await fetchAllYouTubeComments({
    videoId: "dQw4w9WgXcQ",
    maxPages: 2,
    fixturePages: pages,
  });
  assert.equal(capped.ok, true);
  assert.equal(capped.pagesFetched, 2);
  assert.equal(capped.comments.length, 3);
  assert.equal(capped.stoppedReason, "max_pages_reached");
  assert.equal(capped.nextPageToken, "TOKEN_3");

  // C. 403 commentsDisabled
  const disabled = await fetchAllYouTubeComments({
    apiKey: "TEST_KEY",
    videoId: "dQw4w9WgXcQ",
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      async json() {
        return {
          error: {
            code: 403,
            message: "The video identified by the videoId parameter has disabled comments.",
            errors: [{ reason: "commentsDisabled" }],
          },
        };
      },
    }),
  });
  assert.equal(disabled.ok, false);
  assert.equal(disabled.error.code, "COMMENTS_DISABLED");
  assert.equal(disabled.error.retryable, false);

  // D. 403 quotaExceeded mid-stream preserves partial comments
  let callCount = 0;
  const quotaHit = await fetchAllYouTubeComments({
    apiKey: "TEST_KEY",
    videoId: "dQw4w9WgXcQ",
    maxPages: 5,
    fetchImpl: async () => {
      callCount++;
      if (callCount === 1) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { items: [makeYouTubeItem("p1", "Saved partial comment")], nextPageToken: "NEXT_2" };
          },
        };
      }
      return {
        ok: false,
        status: 403,
        async json() {
          return { error: { code: 403, message: "Quota exceeded", errors: [{ reason: "quotaExceeded" }] } };
        },
      };
    },
  });
  assert.equal(quotaHit.ok, false);
  assert.equal(quotaHit.error.code, "QUOTA_EXCEEDED");
  assert.equal(quotaHit.comments.length, 1);
  assert.equal(quotaHit.pagesFetched, 1);
  assert.equal(quotaHit.nextPageToken, "NEXT_2");

  // E. Duplicate-cursor loop guard
  const loopRes = await fetchAllYouTubeComments({
    videoId: "dQw4w9WgXcQ",
    maxPages: 10,
    fixturePages: [
      { items: [makeYouTubeItem("l1", "Page 1")], nextPageToken: "LOOP_TOK" },
      { items: [makeYouTubeItem("l2", "Page 2")], nextPageToken: "LOOP_TOK" },
      { items: [makeYouTubeItem("l3", "Should never be reached")], nextPageToken: "OTHER" },
    ],
  });
  assert.equal(loopRes.ok, true);
  assert.equal(loopRes.loopGuardTriggered, true);
  assert.equal(loopRes.stoppedReason, "duplicate_page_token");
  assert.equal(loopRes.pagesFetched, 2);
  assert.equal(loopRes.comments.length, 2);

  // F. Dry-run mode
  const dry = await fetchAllYouTubeComments({
    videoId: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    maxPages: 5,
    pageSize: 100,
    dryRun: true,
  });
  assert.equal(dry.ok, true);
  assert.equal(dry.mode, "dry_run");
  assert.ok(dry.requestPreview.includes("videoId=dQw4w9WgXcQ"));
  assert.equal(dry.quotaBudget.totalQuotaUnits, 5);
});

// ============================================================================
// 5. CLI Command Tests
// ============================================================================
test("CLI commands execute cleanly (analyze, parse-douyin, convert-bvid, yt-quota)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "datanavo-mcp-test-"));
  const sampleFile = path.join(tmpDir, "comments.txt");
  const sampleFile2 = path.join(tmpDir, "comments2.txt");
  fs.writeFileSync(
    sampleFile,
    [
      "Where can I buy this?",
      "请问多少钱，求链接！",
      "Stopped working after 2 days, broken.",
      "Please make part 2 at 02:15!",
    ].join("\n"),
    "utf8"
  );
  fs.writeFileSync(
    sampleFile2,
    [
      "Awesome tutorial, thank you!",
      "Does it work on macOS?",
    ].join("\n"),
    "utf8"
  );

  try {
    // analyze -> JSON
    const jsonOut = execFileSync(process.execPath, [CLI_PATH, "analyze", sampleFile, "--platform", "tiktok"], {
      encoding: "utf8",
    });
    const parsed = JSON.parse(jsonOut);
    assert.equal(parsed.meta.analyzedCount, 4);
    assert.equal(parsed.categoryBreakdown.buying_intent.count, 2);

    // analyze -> summary-csv
    const summaryCsv = execFileSync(process.execPath, [CLI_PATH, "analyze", sampleFile, "--format", "summary-csv"], {
      encoding: "utf8",
    });
    assert.ok(summaryCsv.includes("primary_category,buying_intent,2,50,4"));

    // analyze -> rows-csv
    const rowsCsv = execFileSync(process.execPath, [CLI_PATH, "analyze", sampleFile, "--format", "rows-csv"], {
      encoding: "utf8",
    });
    assert.ok(rowsCsv.includes("index,id,author,likes,published_at,primary_category"));

    // analyze --compare
    const cmpOut = execFileSync(
      process.execPath,
      [CLI_PATH, "analyze", sampleFile, "--label", "TikTok", "--compare", sampleFile2, "--compare-label", "YouTube"],
      { encoding: "utf8" }
    );
    const cmpParsed = JSON.parse(cmpOut);
    assert.equal(cmpParsed.categoryComparison.buying_intent.deltaPctPoints, 50);

    // parse-douyin
    const dyOut = execFileSync(
      process.execPath,
      [CLI_PATH, "parse-douyin", "https://www.douyin.com/video/7345678901234567890"],
      { encoding: "utf8" }
    );
    assert.equal(JSON.parse(dyOut).identifiers.aweme_id, "7345678901234567890");

    // convert-bvid
    const bvOut = execFileSync(process.execPath, [CLI_PATH, "convert-bvid", "BV17x411w7KC"], {
      encoding: "utf8",
    });
    assert.equal(JSON.parse(bvOut).avid, "av170001");

    // yt-quota
    const qtOut = execFileSync(process.execPath, [CLI_PATH, "yt-quota", "5000", "--page-size", "100"], {
      encoding: "utf8",
    });
    assert.equal(JSON.parse(qtOut).totalQuotaUnits, 50);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

// ============================================================================
// 6. End-to-End MCP JSON-RPC 2.0 Stdio Server Test
// ============================================================================
test("MCP stdio server completes initialize, notifications/initialized, ping, tools/list, and all 5 tools/call over real child-process stdio", async () => {
  const child = spawn(process.execPath, [CLI_PATH, "serve"], {
    stdio: ["pipe", "pipe", "pipe"],
  });

  const responses = new Map();
  const waiters = new Map();
  let stdoutBuf = "";
  let stderrBuf = "";

  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString("utf8");
  });

  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    let nl;
    while ((nl = stdoutBuf.indexOf("\n")) !== -1) {
      const line = stdoutBuf.slice(0, nl).trim();
      stdoutBuf = stdoutBuf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && msg.id !== null) {
        if (waiters.has(msg.id)) {
          const resolve = waiters.get(msg.id);
          waiters.delete(msg.id);
          resolve(msg);
        } else {
          responses.set(msg.id, msg);
        }
      }
    }
  });

  function send(msg) {
    child.stdin.write(`${JSON.stringify(msg)}\n`);
  }

  function request(id, method, params = undefined) {
    const promise = new Promise((resolve, reject) => {
      if (responses.has(id)) {
        const res = responses.get(id);
        responses.delete(id);
        resolve(res);
        return;
      }
      const timer = setTimeout(() => {
        waiters.delete(id);
        reject(new Error(`Timeout waiting for MCP response id=${id} (${method}). stderr=${stderrBuf}`));
      }, 5000);
      waiters.set(id, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
    });
    send(params === undefined ? { jsonrpc: "2.0", id, method } : { jsonrpc: "2.0", id, method, params });
    return promise;
  }

  try {
    // 1. initialize
    const initRes = await request(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-harness", version: "0.0.1" },
    });
    assert.equal(initRes.result.protocolVersion, "2024-11-05");
    assert.equal(initRes.result.serverInfo.name, "datanavo-social-mcp");
    assert.ok(initRes.result.capabilities.tools);

    // 2. notifications/initialized (no response expected)
    send({ jsonrpc: "2.0", method: "notifications/initialized" });

    // 3. ping
    const pingRes = await request(2, "ping");
    assert.deepEqual(pingRes.result, {});

    // 4. tools/list
    const listRes = await request(3, "tools/list");
    const toolNames = listRes.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      "analyze_comments",
      "compare_comment_sets",
      "parse_douyin_identifier",
      "convert_bilibili_id",
      "youtube_comment_quota_and_paginate",
    ]);

    // 5. tools/call -> analyze_comments
    const analyzeRes = await request(4, "tools/call", {
      name: "analyze_comments",
      arguments: {
        label: "MCP Test",
        platform: "tiktok",
        comments: [
          "Where can I buy this? 1:20",
          "用了一天就坏了，准备退货",
          "Please make part 2!",
        ],
      },
    });
    assert.equal(analyzeRes.result.isError, false);
    const analyzeJson = JSON.parse(analyzeRes.result.content[0].text);
    assert.equal(analyzeJson.meta.analyzedCount, 3);
    assert.equal(analyzeJson.categoryBreakdown.buying_intent.count, 1);
    assert.equal(analyzeJson.categoryBreakdown.issue.count, 1);
    assert.equal(analyzeJson.categoryBreakdown.request.count, 1);

    // 6. tools/call -> compare_comment_sets
    const cmpRes = await request(5, "tools/call", {
      name: "compare_comment_sets",
      arguments: {
        sets: [
          { label: "TikTok", comments: ["Link please!", "How much?"] },
          { label: "YouTube", comments: ["Great video!", "Thank you!"] },
        ],
      },
    });
    assert.equal(cmpRes.result.isError, false);
    const cmpJson = JSON.parse(cmpRes.result.content[0].text);
    assert.equal(cmpJson.categoryComparison.buying_intent.deltaPctPoints, 100);

    // 7. tools/call -> parse_douyin_identifier
    const dyRes = await request(6, "tools/call", {
      name: "parse_douyin_identifier",
      arguments: {
        input: "https://www.douyin.com/user/MS4wLjABAAAA8U_l6rzsCt7b2019abcdefghijKLMNOPQRSTUV",
      },
    });
    assert.equal(dyRes.result.isError, false);
    assert.equal(JSON.parse(dyRes.result.content[0].text).inputType, "user_url");

    // 8. tools/call -> convert_bilibili_id
    const bvRes = await request(7, "tools/call", {
      name: "convert_bilibili_id",
      arguments: { id: "av170001" },
    });
    assert.equal(bvRes.result.isError, false);
    assert.equal(JSON.parse(bvRes.result.content[0].text).bvid, "BV17x411w7KC");

    // 9. tools/call -> youtube_comment_quota_and_paginate (fixture + analyzeFetched)
    const ytRes = await request(8, "tools/call", {
      name: "youtube_comment_quota_and_paginate",
      arguments: {
        mode: "paginate",
        videoId: "https://youtu.be/dQw4w9WgXcQ",
        analyzeFetched: true,
        fixturePages: [
          { items: [makeYouTubeItem("m1", "Where to buy this camera?", 10)], nextPageToken: "P2" },
          { items: [makeYouTubeItem("m2", "Great breakdown at 2:30!", 20)] },
        ],
      },
    });
    assert.equal(ytRes.result.isError, false);
    const ytJson = JSON.parse(ytRes.result.content[0].text);
    assert.equal(ytJson.pagesFetched, 2);
    assert.equal(ytJson.commentCount, 2);
    assert.equal(ytJson.analysis.categoryBreakdown.buying_intent.count, 1);
    assert.equal(ytJson.analysis.timestamps[0].timestamp, "2:30");

    // 10. Unknown method returns JSON-RPC -32601
    const unknownRes = await request(9, "resources/nonexistent");
    assert.equal(unknownRes.error.code, -32601);

    // Ensure zero stray stdout/stderr noise
    assert.equal(stderrBuf, "");
  } finally {
    child.stdin.end();
    await new Promise((resolve) => child.once("close", resolve));
  }
});

test("MCP stdio server also supports Content-Length framed JSON-RPC messages", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let collected = "";
  output.on("data", (chunk) => {
    collected += chunk.toString("utf8");
  });

  const server = startStdioServer({ input, output });
  const payload = JSON.stringify({ jsonrpc: "2.0", id: 42, method: "ping" });
  input.write(`Content-Length: ${Buffer.byteLength(payload, "utf8")}\r\n\r\n${payload}`);
  input.end();

  await server.getPendingQueue();
  assert.ok(collected.startsWith("Content-Length: "));
  const body = collected.split("\r\n\r\n")[1];
  const parsed = JSON.parse(body);
  assert.equal(parsed.id, 42);
  assert.deepEqual(parsed.result, {});
});
