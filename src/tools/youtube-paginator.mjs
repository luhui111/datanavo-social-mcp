/**
 * YouTube Data API v3 `commentThreads.list` Quota Calculator & Resilient Paginator
 * - Official quota cost: 1 unit per `commentThreads.list` call (maxResults up to 100).
 * - Official default project daily quota: 10,000 units/day.
 * - Includes duplicate-cursor loop guard, 403 commentsDisabled / quotaExceeded handling,
 *   partial result preservation, and dry-run / fixture mode for offline testing.
 */

const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3/commentThreads";
const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const COMMENT_THREADS_UNIT_COST = 1;
const COMMENTS_LIST_UNIT_COST = 1;
const DEFAULT_DAILY_QUOTA = 10000;

/**
 * Extract an 11-character YouTube video ID from a URL or validate a raw ID.
 */
export function extractYouTubeVideoId(input) {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("videoId must be a non-empty YouTube video ID or URL.");
  }
  const trimmed = input.trim();
  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Invalid YouTube video ID or URL: "${trimmed}".`);
  }

  const host = url.hostname.toLowerCase();
  let candidate = null;

  if (host === "youtu.be" || host.endsWith(".youtu.be")) {
    candidate = url.pathname.replace(/^\/+/, "").split("/")[0];
  } else if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    const vParam = url.searchParams.get("v");
    if (vParam) {
      candidate = vParam;
    } else {
      const pathMatch = url.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
      if (pathMatch) candidate = pathMatch[1];
    }
  }

  if (candidate && VIDEO_ID_REGEX.test(candidate)) {
    return candidate;
  }

  throw new Error(`Could not extract a valid 11-character YouTube video ID from "${trimmed}".`);
}

/**
 * Calculate official YouTube Data API v3 quota usage for fetching top-level comment threads.
 */
export function estimateQuota(commentCount, options = {}) {
  const count = Number(commentCount);
  if (!Number.isFinite(count) || count < 0) {
    throw new RangeError("commentCount must be a non-negative number.");
  }

  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(options.pageSize ?? 100))));
  const dailyQuotaLimit = Math.max(1, Math.floor(Number(options.dailyQuotaLimit ?? DEFAULT_DAILY_QUOTA)));
  const extraReplyCalls = Math.max(0, Math.floor(Number(options.extraReplyCalls ?? 0)));

  const estimatedPages = count === 0 ? 0 : Math.ceil(count / pageSize);
  const commentThreadsUnits = estimatedPages * COMMENT_THREADS_UNIT_COST;
  const replyFetchUnits = extraReplyCalls * COMMENTS_LIST_UNIT_COST;
  const totalQuotaUnits = commentThreadsUnits + replyFetchUnits;
  const percentOfDailyQuota = Number(((totalQuotaUnits / dailyQuotaLimit) * 100).toFixed(4));
  const maxVideosPerDayAtThisSize =
    totalQuotaUnits > 0 ? Math.floor(dailyQuotaLimit / totalQuotaUnits) : null;

  return {
    commentCount: Math.floor(count),
    pageSize,
    estimatedPages,
    unitCostPerCall: COMMENT_THREADS_UNIT_COST,
    commentThreadsUnits,
    replyFetchUnits,
    totalQuotaUnits,
    dailyQuotaLimit,
    percentOfDailyQuota,
    maxVideosPerDayAtThisSize,
    notes: [
      "YouTube Data API v3 charges 1 quota unit per commentThreads.list request (maxResults up to 100 top-level threads per page).",
      "Default Google Cloud project quota is 10,000 units/day.",
      "Using part=snippet,replies returns up to 5 inline replies per thread at no additional quota cost; fetching threads with >5 replies via comments.list costs 1 unit per page.",
      "Total comment counts shown on YouTube include replies; top-level thread count is often lower than total comment count.",
    ],
  };
}

function normalizeYouTubeThread(item) {
  const top = item?.snippet?.topLevelComment;
  const snip = top?.snippet || {};
  const inlineReplies = Array.isArray(item?.replies?.comments)
    ? item.replies.comments.map((r) => ({
        id: r.id || null,
        author: r?.snippet?.authorDisplayName || null,
        text: r?.snippet?.textOriginal ?? r?.snippet?.textDisplay ?? "",
        likes: Number(r?.snippet?.likeCount ?? 0),
        publishedAt: r?.snippet?.publishedAt || null,
      }))
    : [];

  return {
    id: top?.id || item?.id || null,
    threadId: item?.id || null,
    author: snip.authorDisplayName || null,
    authorChannelId: snip?.authorChannelId?.value || null,
    text: snip.textOriginal ?? snip.textDisplay ?? "",
    likes: Number(snip.likeCount ?? 0),
    publishedAt: snip.publishedAt || null,
    updatedAt: snip.updatedAt || null,
    replyCount: Number(item?.snippet?.totalReplyCount ?? inlineReplies.length),
    inlineReplies,
  };
}

function classifyYouTubeError(status, body) {
  const firstReason = body?.error?.errors?.[0]?.reason || null;
  const apiMessage = body?.error?.message || `HTTP ${status} error from YouTube Data API v3.`;

  if (status === 403 && firstReason === "commentsDisabled") {
    return {
      code: "COMMENTS_DISABLED",
      status,
      reason: firstReason,
      retryable: false,
      message: apiMessage,
    };
  }
  if (
    status === 403 &&
    (firstReason === "quotaExceeded" ||
      firstReason === "dailyLimitExceeded" ||
      firstReason === "rateLimitExceeded")
  ) {
    return {
      code: "QUOTA_EXCEEDED",
      status,
      reason: firstReason,
      retryable: false,
      message: apiMessage,
    };
  }
  if (status === 404 || firstReason === "videoNotFound") {
    return {
      code: "VIDEO_NOT_FOUND",
      status,
      reason: firstReason || "videoNotFound",
      retryable: false,
      message: apiMessage,
    };
  }
  if (status === 400 || status === 401 || status === 403) {
    return {
      code: "API_CLIENT_ERROR",
      status,
      reason: firstReason || "clientError",
      retryable: false,
      message: apiMessage,
    };
  }
  return {
    code: "TRANSIENT_HTTP_ERROR",
    status,
    reason: firstReason || `http_${status}`,
    retryable: status === 429 || status >= 500,
    message: apiMessage,
  };
}

function buildRequestUrl({ videoId, apiKey, pageSize, order, textFormat, includeReplies, pageToken }) {
  const url = new URL(YOUTUBE_API_BASE);
  url.searchParams.set("part", includeReplies ? "snippet,replies" : "snippet");
  url.searchParams.set("videoId", videoId);
  url.searchParams.set("maxResults", String(pageSize));
  url.searchParams.set("order", order);
  url.searchParams.set("textFormat", textFormat);
  if (pageToken) {
    url.searchParams.set("pageToken", pageToken);
  }
  if (apiKey) {
    url.searchParams.set("key", apiKey);
  }
  return url;
}

/**
 * Fetch paginated YouTube top-level comments with nextPageToken loop,
 * duplicate-cursor protection, structured error handling, and offline dry-run/fixture modes.
 */
export async function fetchAllYouTubeComments({
  apiKey = process.env.YOUTUBE_API_KEY || "",
  videoId: rawVideoId,
  maxPages = 10,
  pageSize = 100,
  order = "relevance",
  textFormat = "plainText",
  includeReplies = false,
  startPageToken = null,
  fetchImpl = globalThis.fetch,
  dryRun = false,
  fixturePages = null,
} = {}) {
  const videoId = extractYouTubeVideoId(rawVideoId);
  const clampedPageSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize))));
  const clampedMaxPages = Math.min(500, Math.max(1, Math.floor(Number(maxPages))));
  const validOrder = order === "time" ? "time" : "relevance";
  const validTextFormat = textFormat === "html" ? "html" : "plainText";

  // Dry-run mode (no network, no fixtures): return exact request blueprint + quota budget
  if (dryRun && !Array.isArray(fixturePages)) {
    const previewUrl = buildRequestUrl({
      videoId,
      apiKey: "REDACTED_API_KEY",
      pageSize: clampedPageSize,
      order: validOrder,
      textFormat: validTextFormat,
      includeReplies,
      pageToken: startPageToken,
    });
    return {
      ok: true,
      mode: "dry_run",
      videoId,
      requestPreview: previewUrl.toString(),
      parameters: {
        part: includeReplies ? "snippet,replies" : "snippet",
        videoId,
        maxResults: clampedPageSize,
        order: validOrder,
        textFormat: validTextFormat,
        startPageToken,
      },
      quotaBudget: estimateQuota(clampedMaxPages * clampedPageSize, { pageSize: clampedPageSize }),
      comments: [],
      pagesFetched: 0,
      quotaUnitsUsed: 0,
      stoppedReason: "dry_run",
      loopGuardTriggered: false,
      nextPageToken: startPageToken,
    };
  }

  // Fixture mode creates an in-memory mock fetchImpl so the exact same pagination engine is exercised
  let activeFetch = fetchImpl;
  let mode = "live";
  if (Array.isArray(fixturePages)) {
    mode = "fixture";
    let callIdx = 0;
    activeFetch = async () => {
      const page = fixturePages[callIdx];
      callIdx++;
      if (!page) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { items: [] };
          },
        };
      }
      if (typeof page.status === "number" && page.status >= 400) {
        return {
          ok: false,
          status: page.status,
          async json() {
            return page.body || { error: { message: `Fixture HTTP ${page.status}` } };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return page;
        },
      };
    };
  } else {
    if (!apiKey) {
      return {
        ok: false,
        mode: "live",
        videoId,
        error: {
          code: "MISSING_API_KEY",
          status: 0,
          reason: "missingApiKey",
          retryable: false,
          message:
            "Missing YouTube Data API v3 key. Pass `apiKey`, set YOUTUBE_API_KEY, or use `dryRun: true` / `fixturePages` for offline planning and testing.",
        },
        comments: [],
        pagesFetched: 0,
        quotaUnitsUsed: 0,
        stoppedReason: "missing_api_key",
        loopGuardTriggered: false,
        nextPageToken: null,
      };
    }
    if (typeof activeFetch !== "function") {
      throw new Error("No fetch implementation available.");
    }
  }

  const comments = [];
  const seenTokens = new Set();
  let currentPageToken = startPageToken || null;
  if (currentPageToken) {
    seenTokens.add(currentPageToken);
  }

  let pagesFetched = 0;
  let quotaUnitsUsed = 0;
  let stoppedReason = "completed";
  let loopGuardTriggered = false;
  let nextPageToken = null;

  while (pagesFetched < clampedMaxPages) {
    const requestUrl = buildRequestUrl({
      videoId,
      apiKey: mode === "live" ? apiKey : "FIXTURE",
      pageSize: clampedPageSize,
      order: validOrder,
      textFormat: validTextFormat,
      includeReplies,
      pageToken: currentPageToken,
    });

    let response;
    try {
      response = await activeFetch(requestUrl.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
      });
    } catch (networkErr) {
      return {
        ok: false,
        mode,
        videoId,
        error: {
          code: "NETWORK_ERROR",
          status: 0,
          reason: "networkError",
          retryable: true,
          message: networkErr instanceof Error ? networkErr.message : String(networkErr),
        },
        comments,
        pagesFetched,
        quotaUnitsUsed,
        stoppedReason: "network_error",
        loopGuardTriggered,
        nextPageToken: currentPageToken,
      };
    }

    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }

    if (!response.ok) {
      const structuredError = classifyYouTubeError(response.status, body);
      return {
        ok: false,
        mode,
        videoId,
        error: structuredError,
        comments,
        pagesFetched,
        quotaUnitsUsed,
        stoppedReason: structuredError.code.toLowerCase(),
        loopGuardTriggered,
        nextPageToken: currentPageToken,
      };
    }

    pagesFetched += 1;
    quotaUnitsUsed += COMMENT_THREADS_UNIT_COST;

    const items = Array.isArray(body?.items) ? body.items : [];
    for (const item of items) {
      comments.push(normalizeYouTubeThread(item));
    }

    const returnedNextToken = typeof body?.nextPageToken === "string" && body.nextPageToken.trim()
      ? body.nextPageToken.trim()
      : null;

    if (!returnedNextToken) {
      nextPageToken = null;
      stoppedReason = "completed";
      break;
    }

    // Duplicate-cursor loop guard
    if (returnedNextToken === currentPageToken || seenTokens.has(returnedNextToken)) {
      loopGuardTriggered = true;
      nextPageToken = null;
      stoppedReason = "duplicate_page_token";
      break;
    }

    seenTokens.add(returnedNextToken);
    currentPageToken = returnedNextToken;
    nextPageToken = returnedNextToken;

    if (pagesFetched >= clampedMaxPages) {
      stoppedReason = "max_pages_reached";
      break;
    }
  }

  return {
    ok: true,
    mode,
    videoId,
    pagesFetched,
    quotaUnitsUsed,
    commentCount: comments.length,
    stoppedReason,
    loopGuardTriggered,
    nextPageToken,
    comments,
  };
}
