/**
 * Bilingual (English + Chinese) Social Media Comment Intelligence Engine
 * Zero external dependencies. Supports TikTok, YouTube, Douyin, Bilibili, and generic comment exports.
 */

export const CATEGORIES = [
  "question",
  "issue",
  "request",
  "praise",
  "buying_intent",
  "other",
];

// Priority used when assigning a single mutually-exclusive primaryCategory
// while all matching categories remain preserved in `tags` (multi-label signals).
const PRIMARY_PRIORITY = [
  "issue",
  "buying_intent",
  "request",
  "question",
  "praise",
  "other",
];

const EN_STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and",
  "any", "are", "as", "at", "be", "because", "been", "before", "being", "below",
  "between", "both", "but", "by", "can", "could", "did", "do", "does", "doing",
  "down", "during", "each", "few", "for", "from", "further", "get", "got", "had",
  "has", "have", "having", "he", "her", "here", "hers", "herself", "him", "himself",
  "his", "how", "i", "if", "im", "in", "into", "is", "it", "its", "itself", "just",
  "like", "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of",
  "off", "on", "once", "only", "or", "other", "our", "ours", "out", "over", "own",
  "really", "same", "she", "should", "so", "some", "such", "than", "that", "the",
  "their", "theirs", "them", "themselves", "then", "there", "these", "they", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "we",
  "were", "what", "when", "where", "which", "while", "who", "whom", "why", "will",
  "with", "would", "you", "your", "yours", "yourself", "dont", "cant", "wont",
  "ive", "youre", "thats", "also", "one", "still", "even", "much", "make", "made",
  "please", "pls", "plz", "video", "guys", "bro", "lol", "lmao", "omg", "haha",
]);

const ZH_STOPWORDS = new Set([
  "的", "了", "吗", "呢", "吧", "啊", "呀", "哦", "哈", "哈哈", "哈哈哈", "嗯",
  "是", "在", "有", "和", "与", "就", "都", "而", "及", "着", "或", "一个", "没有",
  "我们", "你们", "他们", "她们", "它们", "自己", "这个", "那个", "这些", "那些",
  "就是", "还是", "但是", "因为", "所以", "如果", "虽然", "然后", "已经", "可以",
  "感觉", "觉得", "真的", "非常", "特别", "比较", "一下", "一点", "怎么", "什么",
  "为什么", "为啥", "哪里", "在哪", "请问", "大家", "博主", "主播", "up主", "视频",
  "老师", "谢谢", "感谢", "哈哈", "真的", "太", "很", "也", "还", "又", "不", "没",
]);

const RULES = {
  buying_intent: {
    en: [
      /\bwhere\s+(?:can\s+i|to|do\s+i)\s+(?:buy|get|order|find)\b/i,
      /\b(?:how\s+much|what(?:'s|\s+is)\s+the\s+price|price\s+please|pricing)\b/i,
      /\b(?:drop|send|share|need|want|got\s+a)\s+(?:the\s+)?link\b/i,
      /\blink\s*(?:please|pls|plz|\?)/i,
      /^(?:the\s+)?link[.!?\s]*$/i,
      /\b(?:product\s+link|buy\s+link|shop\s+link|affiliate\s+link|link\s+in\s+bio)\b/i,
      /\b(?:coupon|discount|promo\s+code|voucher|black\s+friday|sale)\b/i,
      /\b(?:ship(?:ping)?\s+to|international\s+shipping|free\s+shipping|delivery\s+time)\b/i,
      /\b(?:in\s+stock|out\s+of\s+stock|restock|back\s+in\s+stock)\b/i,
      /\b(?:worth\s+buying|should\s+i\s+buy|just\s+ordered|ordered\s+(?:mine|one|this)|in\s+my\s+cart|add(?:ed)?\s+to\s+cart|take\s+my\s+money|want\s+to\s+buy|need\s+to\s+buy|tiktok\s+shop)\b/i,
    ],
    zh: [
      /(?:怎么|哪里|在哪|去哪|求|想)买/,
      /(?:求|给个|发个|有|要)?(?:购买)?链接/,
      /(?:多少钱|什么价|价格多少|啥价格|贵不贵|性价比|报价)/,
      /(?:优惠券|满减|团购|活动价|秒杀|立减|折扣)/,
      /(?:有货吗|什么时候补货|补货|断货|多久发货|包邮|运费|寄到|能发海外)/,
      /(?:已下单|下单了|想下单|种草了|蹲一个|求同款|同款|小黄车|橱窗|店铺|哪家店|值不值得买|值得入手)/,
    ],
  },
  issue: {
    en: [
      /\b(?:broken|broke|defective|damaged|leaking|leaks|peeling|cracked|dead\s+on\s+arrival)\b/i,
      /\b(?:doesn(?:'|’)t|does\s+not|didn(?:'|’)t|did\s+not|stopped|not)\s+work(?:ing)?\b/i,
      /\b(?:bug|bugs|glitch|error|crash(?:es|ed|ing)?|freeze|freezes|laggy|unusable|failed|failing)\b/i,
      /\b(?:scam|fake|counterfeit|rip\s*off|waste\s+of\s+money|clickbait|misleading|false\s+advertising)\b/i,
      /\b(?:terrible|horrible|awful|worst|disappointed|disappointing|garbage|trash|junk|useless)\b/i,
      /\b(?:refund|return(?:ed|ing)?\s+(?:it|this|mine)|customer\s+service\s+(?:is|was)\s+(?:bad|terrible|awful|slow))\b/i,
      /\b(?:too\s+expensive|overpriced|way\s+too\s+much|poor\s+quality|cheaply\s+made|battery\s+drains|overheating)\b/i,
      /\b(?:audio\s+(?:is\s+)?(?:low|quiet|out\s+of\s+sync|bad)|can(?:'|’)t\s+hear|too\s+quiet|blurry|low\s+resolution)\b/i,
    ],
    zh: [
      /(?:坏了|用坏|裂了|漏水|漏油|掉漆|起球|变形|残次|瑕疵|故障|失灵)/,
      /(?:不好用|没用|用不了|打不开|连不上|装不上|报错|闪退|卡顿|掉帧|死机|发热严重|续航差)/,
      /(?:骗人|骗子|假货|山寨|智商税|割韭菜|大坑|踩雷|翻车|避雷|标题党|货不对板|虚假宣传)/,
      /(?:太贵|偏贵|好贵|溢价太高|不值这个价|质量差|做工差|塑料感|垃圾|太烂|差评|很失望)/,
      /(?:退货|退款|售后差|客服不理|发错货|少发货|物流太慢|包装破损)/,
      /(?:声音太小|听不清|画质太糊|音画不同步|字幕错)/,
    ],
  },
  request: {
    en: [
      /\b(?:please|pls|plz|can\s+you|could\s+you|would\s+you)\s+(?:make|do|cover|explain|show|add|share|upload|post|review|compare|test)\b/i,
      /\b(?:part\s*2|part\s+two|part\s*3|next\s+(?:video|episode|part)|follow[\s-]?up)\b/i,
      /\b(?:feature\s+request|please\s+add|wish\s+(?:it|you|this)\s+had|should\s+add|add\s+support\s+for|need\s+a\s+(?:version|tutorial|guide))\b/i,
      /\b(?:would\s+love\s+(?:to\s+see|a\s+video|a\s+tutorial)|do\s+a\s+(?:review|comparison|tutorial|deep\s+dive)|english\s+subtitles|captions\s+please)\b/i,
      /\b(?:drop\s+the\s+(?:code|repo|template|settings|preset)|share\s+the\s+(?:code|template|prompt|file))\b/i,
    ],
    zh: [
      /(?:求更|催更|下一期|下期|第二期|后续|蹲后续|蹲一个后续)/,
      /(?:能不能出|可以出个|求出一期|出个教程|出个测评|讲讲|聊聊|测评一下|对比一下|实测一下)/,
      /(?:希望能加|建议增加|建议加上|加个功能|支持一下|什么时候支持|适配一下)/,
      /(?:求分享|求源码|求代码|求模板|求配置|求教程|求清单|蹲教程|求字幕)/,
    ],
  },
  question: {
    en: [
      /\?/,
      /^(?:how|what|where|when|why|which|who|whose|does|do|did|is|are|was|were|can|could|will|would|should|has|have)\b/i,
      /\b(?:anyone\s+know|does\s+(?:this|it)\s+work|wondering\s+(?:if|how|whether|what)|quick\s+question|question\s*:)\b/i,
    ],
    zh: [
      /？/,
      /(?:怎么|如何|哪里|在哪|什么|啥|为什么|为啥|请问|有没有|能不能|可以吗|行不行|是不是|对不对|好不好|求问|求解|多少|多久|哪个|哪款|支持吗|兼容吗)/,
    ],
  },
  praise: {
    en: [
      /\b(?:love|loved|loving|amazing|awesome|great|best|helpful|super\s+helpful|thank\s+you|thanks|thx|brilliant|insane|fire|underrated|subscribed|saved\s+me|game\s+changer|super\s+clear|well\s+explained|fantastic|excellent|perfect|solid|masterpiece|gold|lifesaver)\b/i,
    ],
    zh: [
      /(?:太棒|很棒|厉害|牛逼|牛啊|干货|太有用|很有帮助|感谢|谢谢|收藏了|已收藏|三连|点赞|关注了|讲得真好|清晰|通俗易懂|神仙|爱了|绝了|宝藏|好用|真香|超值|天花板|学到了|救大命|高质量)/,
    ],
  },
};

// Matches HH:MM:SS or MM:SS (with ASCII ':' or full-width '：')
const TIMESTAMP_REGEX = /(?:^|[^\d])(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?(?!\d)/g;

/**
 * Detect primary script/language of a comment.
 */
export function detectLanguage(text) {
  const zhMatches = text.match(/[\u4e00-\u9fff]/g) || [];
  const enMatches = text.match(/[A-Za-z]/g) || [];
  if (zhMatches.length > 0 && enMatches.length >= 4 && enMatches.length > zhMatches.length) {
    return "bilingual";
  }
  if (zhMatches.length >= 2) {
    return enMatches.length >= 6 ? "bilingual" : "zh";
  }
  if (enMatches.length > 0) return "en";
  return zhMatches.length > 0 ? "zh" : "other";
}

/**
 * Extract valid video timestamps from a comment string.
 */
export function extractTimestamps(text) {
  const found = [];
  const seen = new Set();
  for (const match of text.matchAll(TIMESTAMP_REGEX)) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const c = match[3] !== undefined ? Number(match[3]) : null;

    let hours = 0;
    let minutes = 0;
    let seconds = 0;
    if (c !== null) {
      hours = a;
      minutes = b;
      seconds = c;
      if (hours > 24 || minutes >= 60 || seconds >= 60) continue;
    } else {
      minutes = a;
      seconds = b;
      if (minutes > 180 || seconds >= 60) continue;
    }

    const totalSeconds = hours * 3600 + minutes * 60 + seconds;
    const normalized =
      hours > 0
        ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
        : `${minutes}:${String(seconds).padStart(2, "0")}`;

    if (!seen.has(normalized)) {
      seen.add(normalized);
      found.push({ timestamp: normalized, seconds: totalSeconds });
    }
  }
  return found;
}

/**
 * Classify a single comment text into primaryCategory + multi-label tags + matched cues.
 */
export function classifyComment(text) {
  const matchedTags = [];
  const matchedPatterns = {};

  for (const category of ["issue", "buying_intent", "request", "question", "praise"]) {
    const ruleSet = RULES[category];
    const hits = [];
    for (const rx of ruleSet.en) {
      const m = text.match(rx);
      if (m) hits.push(m[0].trim());
    }
    for (const rx of ruleSet.zh) {
      const m = text.match(rx);
      if (m) hits.push(m[0].trim());
    }
    if (hits.length > 0) {
      matchedTags.push(category);
      matchedPatterns[category] = [...new Set(hits)];
    }
  }

  let primaryCategory = "other";
  for (const cat of PRIMARY_PRIORITY) {
    if (matchedTags.includes(cat)) {
      primaryCategory = cat;
      break;
    }
  }

  const tags = matchedTags.length > 0 ? matchedTags : ["other"];
  return { primaryCategory, tags, matchedPatterns };
}

/**
 * Tokenize text for clustering and n-gram extraction (bilingual EN + ZH).
 */
function tokenizeForSimilarity(text) {
  const cleaned = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(TIMESTAMP_REGEX, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ");

  const tokens = new Set();

  // English / alphanumeric tokens
  const enWords = cleaned.match(/[a-z][a-z0-9]{1,}/g) || [];
  for (const w of enWords) {
    if (!EN_STOPWORDS.has(w) && w.length >= 2) {
      tokens.add(w);
    }
  }

  // Chinese sequences -> 2-char bigrams (and 2-4 char chunks when short)
  const zhRuns = cleaned.match(/[\u4e00-\u9fff]{2,}/g) || [];
  for (const run of zhRuns) {
    if (run.length <= 4 && !ZH_STOPWORDS.has(run)) {
      tokens.add(run);
    }
    for (let i = 0; i < run.length - 1; i++) {
      const bg = run.slice(i, i + 2);
      if (!ZH_STOPWORDS.has(bg) && !ZH_STOPWORDS.has(bg[0]) && !ZH_STOPWORDS.has(bg[1])) {
        tokens.add(bg);
      }
    }
  }

  return tokens;
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Cluster similar comments into deduplicated thematic groups with counts & sample quotes.
 */
function clusterItems(items, denominator, { maxGroups = 10, similarityThreshold = 0.28 } = {}) {
  const clusters = [];

  for (const item of items) {
    const tokens = tokenizeForSimilarity(item.text);
    const normalizedExact = item.text.toLowerCase().replace(/\s+/g, " ").trim();

    let bestCluster = null;
    let bestScore = 0;

    for (const cluster of clusters) {
      if (cluster.exactKeys.has(normalizedExact)) {
        bestCluster = cluster;
        bestScore = 1;
        break;
      }
      const sim = jaccardSimilarity(tokens, cluster.tokens);
      if (sim >= similarityThreshold && sim > bestScore) {
        bestScore = sim;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.items.push(item);
      bestCluster.exactKeys.add(normalizedExact);
      bestCluster.totalLikes += item.likes;
      for (const t of tokens) {
        bestCluster.tokenCounts.set(t, (bestCluster.tokenCounts.get(t) || 0) + 1);
      }
      if (bestCluster.sampleQuotes.length < 3 && !bestCluster.sampleQuotes.includes(item.text)) {
        bestCluster.sampleQuotes.push(item.text);
      }
    } else {
      const tokenCounts = new Map();
      for (const t of tokens) tokenCounts.set(t, 1);
      clusters.push({
        tokens,
        tokenCounts,
        exactKeys: new Set([normalizedExact]),
        items: [item],
        totalLikes: item.likes,
        sampleQuotes: [item.text],
      });
    }
  }

  return clusters
    .sort((a, b) => b.items.length - a.items.length || b.totalLikes - a.totalLikes)
    .slice(0, maxGroups)
    .map((cluster) => {
      // Pick the shortest representative quote (or highest-liked) as canonical
      const sortedQuotes = [...cluster.items].sort(
        (a, b) => b.likes - a.likes || a.text.length - b.text.length
      );
      const topTerms = [...cluster.tokenCounts.entries()]
        .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
        .slice(0, 4)
        .map(([term]) => term);

      return {
        topic: topTerms.length > 0 ? topTerms.join(" / ") : sortedQuotes[0].text.slice(0, 40),
        canonicalText: sortedQuotes[0].text,
        count: cluster.items.length,
        sharePct: roundPct(cluster.items.length, denominator),
        totalLikes: cluster.totalLikes,
        sampleQuotes: cluster.sampleQuotes,
      };
    });
}

/**
 * Extract bilingual unigram and bigram keyword frequencies.
 */
function extractNgramKeywords(records, { topN = 20 } = {}) {
  const counts = new Map();
  const docFreq = new Map();
  const langMap = new Map();

  for (const rec of records) {
    const text = rec.text
      .toLowerCase()
      .replace(/https?:\/\/\S+/g, " ")
      .replace(TIMESTAMP_REGEX, " ");

    const seenInDoc = new Set();

    // English unigrams & bigrams
    const enTokens = (text.match(/[a-z][a-z0-9'-]{1,}/g) || [])
      .map((t) => t.replace(/^['-]+|['-]+$/g, ""))
      .filter((t) => t.length >= 2);

    for (let i = 0; i < enTokens.length; i++) {
      const w1 = enTokens[i];
      if (!EN_STOPWORDS.has(w1) && w1.length >= 3) {
        counts.set(w1, (counts.get(w1) || 0) + 1);
        langMap.set(w1, "en");
        seenInDoc.add(w1);
      }
      if (i + 1 < enTokens.length) {
        const w2 = enTokens[i + 1];
        if (!EN_STOPWORDS.has(w1) && !EN_STOPWORDS.has(w2)) {
          const bg = `${w1} ${w2}`;
          counts.set(bg, (counts.get(bg) || 0) + 1);
          langMap.set(bg, "en");
          seenInDoc.add(bg);
        }
      }
    }

    // Chinese 2-gram and 3-gram extraction
    const zhRuns = text.match(/[\u4e00-\u9fff]{2,}/g) || [];
    for (const run of zhRuns) {
      for (let n = 2; n <= 3; n++) {
        if (run.length < n) continue;
        for (let i = 0; i <= run.length - n; i++) {
          const gram = run.slice(i, i + n);
          if (ZH_STOPWORDS.has(gram)) continue;
          if (ZH_STOPWORDS.has(gram[0]) || ZH_STOPWORDS.has(gram[gram.length - 1])) continue;
          counts.set(gram, (counts.get(gram) || 0) + 1);
          langMap.set(gram, "zh");
          seenInDoc.add(gram);
        }
      }
    }

    for (const term of seenInDoc) {
      docFreq.set(term, (docFreq.get(term) || 0) + 1);
    }
  }

  const denominator = records.length || 1;
  return [...counts.entries()]
    .filter(([term, count]) => count >= 2 || records.length <= 5)
    .sort((a, b) => {
      // Slightly prefer higher docFreq, then raw count, then multi-word bigrams on ties
      const dfDiff = (docFreq.get(b[0]) || 0) - (docFreq.get(a[0]) || 0);
      if (dfDiff !== 0) return dfDiff;
      if (b[1] !== a[1]) return b[1] - a[1];
      return b[0].length - a[0].length;
    })
    .slice(0, topN)
    .map(([term, count]) => ({
      term,
      count,
      commentCount: docFreq.get(term) || count,
      sharePct: roundPct(docFreq.get(term) || count, denominator),
      ngramSize: term.includes(" ") ? 2 : /^[\u4e00-\u9fff]+$/.test(term) ? term.length : 1,
      language: langMap.get(term) || "other",
    }));
}

function roundPct(numerator, denominator) {
  if (!denominator) return 0;
  return Number(((numerator / denominator) * 100).toFixed(2));
}

/**
 * Parse raw CSV lines (RFC 4180 compliant minimal parser, zero dependencies).
 */
function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Normalize flexible input formats (array, newline text, JSON string, or CSV string)
 * into an array of comment objects.
 */
export function parseCommentsInput(input) {
  if (Array.isArray(input)) {
    return input;
  }
  if (typeof input !== "string") {
    throw new TypeError("Comments input must be an array or a string.");
  }

  const trimmed = input.trim();
  if (!trimmed) return [];

  // JSON array or object with `.comments`
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && Array.isArray(parsed.comments)) return parsed.comments;
    } catch {
      // Fall through to CSV/text parsing
    }
  }

  // Detect CSV with recognized header row
  const firstLine = trimmed.split(/\r?\n/, 1)[0];
  if (firstLine.includes(",")) {
    const headers = parseCsvRows(firstLine)[0].map((h) => h.trim().toLowerCase());
    const textColIdx = headers.findIndex((h) =>
      ["text", "comment", "content", "body", "message", "评论", "评论内容"].includes(h)
    );
    if (textColIdx !== -1) {
      const authorIdx = headers.findIndex((h) => ["author", "user", "username", "作者", "昵称"].includes(h));
      const likesIdx = headers.findIndex((h) => ["likes", "like_count", "digg_count", "点赞", "点赞数"].includes(h));
      const dateIdx = headers.findIndex((h) => ["published_at", "publishedat", "date", "created_at", "时间"].includes(h));
      const idIdx = headers.findIndex((h) => ["id", "comment_id", "cid"].includes(h));

      const allRows = parseCsvRows(trimmed).slice(1);
      return allRows.map((cols) => ({
        id: idIdx >= 0 ? cols[idIdx] || null : null,
        text: cols[textColIdx] || "",
        author: authorIdx >= 0 ? cols[authorIdx] || null : null,
        likes: likesIdx >= 0 ? Number(cols[likesIdx]) || 0 : 0,
        publishedAt: dateIdx >= 0 ? cols[dateIdx] || null : null,
      }));
    }
  }

  // Default: newline-delimited comments
  return trimmed.split(/\r?\n/);
}

/**
 * Analyze a list of social media comments and return structured bilingual intelligence.
 */
export function analyzeComments(rawInput, options = {}) {
  const {
    label = "dataset",
    platform = "unknown",
    maxTopGroups = 10,
    maxKeywords = 20,
    maxTimestamps = 15,
  } = options;

  const rawItems = parseCommentsInput(rawInput);
  const totalInputCount = rawItems.length;
  let skippedEmptyCount = 0;

  const records = [];
  const primaryCounts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const signalCounts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const languageCounts = { en: 0, zh: 0, bilingual: 0, other: 0 };
  const timestampMap = new Map();

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const obj = typeof raw === "string" ? { text: raw } : raw && typeof raw === "object" ? raw : { text: "" };
    const text = String(obj.text ?? obj.comment ?? obj.content ?? obj.body ?? "").trim();

    if (!text) {
      skippedEmptyCount++;
      continue;
    }

    const likes = Number.isFinite(Number(obj.likes ?? obj.likeCount ?? obj.digg_count))
      ? Number(obj.likes ?? obj.likeCount ?? obj.digg_count)
      : 0;
    const author = obj.author ?? obj.user ?? obj.username ?? null;
    const publishedAt = obj.publishedAt ?? obj.published_at ?? obj.createdAt ?? null;
    const id = obj.id ?? obj.commentId ?? `c_${records.length + 1}`;

    const { primaryCategory, tags, matchedPatterns } = classifyComment(text);
    const language = detectLanguage(text);
    const timestamps = extractTimestamps(text);

    primaryCounts[primaryCategory]++;
    for (const tag of tags) {
      signalCounts[tag]++;
    }
    languageCounts[language] = (languageCounts[language] || 0) + 1;

    for (const ts of timestamps) {
      const entry = timestampMap.get(ts.timestamp) || {
        timestamp: ts.timestamp,
        seconds: ts.seconds,
        count: 0,
        sampleQuotes: [],
      };
      entry.count++;
      if (entry.sampleQuotes.length < 3 && !entry.sampleQuotes.includes(text)) {
        entry.sampleQuotes.push(text);
      }
      timestampMap.set(ts.timestamp, entry);
    }

    records.push({
      index: records.length + 1,
      id: String(id),
      author: author !== null ? String(author) : null,
      likes,
      publishedAt: publishedAt !== null ? String(publishedAt) : null,
      primaryCategory,
      tags,
      matchedPatterns,
      language,
      timestamps: timestamps.map((t) => t.timestamp),
      text,
    });
  }

  const analyzedCount = records.length;

  const categoryBreakdown = Object.fromEntries(
    CATEGORIES.map((cat) => [
      cat,
      {
        count: primaryCounts[cat],
        sharePct: roundPct(primaryCounts[cat], analyzedCount),
      },
    ])
  );

  // Multi-label signal breakdown (a buying-intent question counts in both buying_intent and question)
  const signalBreakdown = Object.fromEntries(
    CATEGORIES.map((cat) => [
      cat,
      {
        count: signalCounts[cat],
        sharePct: roundPct(signalCounts[cat], analyzedCount),
      },
    ])
  );

  const topQuestions = clusterItems(
    records.filter((r) => r.tags.includes("question")),
    analyzedCount,
    { maxGroups: maxTopGroups }
  );

  const topIssues = clusterItems(
    records.filter((r) => r.tags.includes("issue")),
    analyzedCount,
    { maxGroups: maxTopGroups }
  );

  const topRequests = clusterItems(
    records.filter((r) => r.tags.includes("request")),
    analyzedCount,
    { maxGroups: maxTopGroups }
  );

  const topBuyingIntent = clusterItems(
    records.filter((r) => r.tags.includes("buying_intent")),
    analyzedCount,
    { maxGroups: maxTopGroups }
  );

  const keywords = extractNgramKeywords(records, { topN: maxKeywords });

  const timestamps = [...timestampMap.values()]
    .sort((a, b) => b.count - a.count || a.seconds - b.seconds)
    .slice(0, maxTimestamps)
    .map((entry) => ({
      ...entry,
      sharePct: roundPct(entry.count, analyzedCount),
    }));

  return {
    meta: {
      label,
      platform,
      totalInputCount,
      analyzedCount,
      skippedEmptyCount,
      denominatorNote: `All percentages use analyzedCount (${analyzedCount}) as denominator; ${skippedEmptyCount} empty entries excluded from ${totalInputCount} total inputs. Primary categories sum to 100%; multi-label signals can overlap.`,
    },
    languageBreakdown: Object.fromEntries(
      Object.entries(languageCounts).map(([lang, count]) => [
        lang,
        { count, sharePct: roundPct(count, analyzedCount) },
      ])
    ),
    categoryBreakdown,
    signalBreakdown,
    topQuestions,
    topIssues,
    topRequests,
    topBuyingIntent,
    keywords,
    timestamps,
    categorizedComments: records,
  };
}

/**
 * Compare two or more comment datasets (e.g. TikTok vs YouTube) with full denominator transparency.
 */
export function compareCommentSets(sets, options = {}) {
  if (!Array.isArray(sets) || sets.length < 2) {
    throw new Error("compareCommentSets requires an array of at least 2 datasets ({ label, platform?, comments }).");
  }

  const analyses = sets.map((s, idx) =>
    analyzeComments(s.comments, {
      ...options,
      label: s.label || `Dataset ${idx + 1}`,
      platform: s.platform || "unknown",
    })
  );

  const categoryComparison = {};
  for (const cat of CATEGORIES) {
    const shares = analyses.map((a) => ({
      label: a.meta.label,
      platform: a.meta.platform,
      count: a.categoryBreakdown[cat].count,
      denominator: a.meta.analyzedCount,
      sharePct: a.categoryBreakdown[cat].sharePct,
      signalCount: a.signalBreakdown[cat].count,
      signalSharePct: a.signalBreakdown[cat].sharePct,
    }));

    const pctValues = shares.map((s) => s.sharePct);
    const spreadPctPoints = Number((Math.max(...pctValues) - Math.min(...pctValues)).toFixed(2));
    const entry = {
      perSet: shares,
      spreadPctPoints,
    };
    if (shares.length === 2) {
      entry.deltaPctPoints = Number((shares[0].sharePct - shares[1].sharePct).toFixed(2));
      entry.deltaNote = `${shares[0].label} minus ${shares[1].label} (percentage points)`;
    }
    categoryComparison[cat] = entry;
  }

  // Shared vs unique keywords
  const keywordSets = analyses.map((a) => new Set(a.keywords.slice(0, 15).map((k) => k.term)));
  const sharedKeywords = [...keywordSets[0]].filter((kw) =>
    keywordSets.every((set) => set.has(kw))
  );
  const uniqueKeywordsBySet = analyses.map((a, idx) => {
    const others = new Set();
    keywordSets.forEach((set, j) => {
      if (j !== idx) {
        for (const k of set) others.add(k);
      }
    });
    return {
      label: a.meta.label,
      uniqueKeywords: [...keywordSets[idx]].filter((k) => !others.has(k)).slice(0, 10),
    };
  });

  // Identify largest category differences
  const largestShifts = [...CATEGORIES]
    .filter((c) => c !== "other")
    .sort((a, b) => categoryComparison[b].spreadPctPoints - categoryComparison[a].spreadPctPoints)
    .slice(0, 3)
    .map((cat) => {
      const sorted = [...categoryComparison[cat].perSet].sort((a, b) => b.sharePct - a.sharePct);
      return {
        category: cat,
        highest: `${sorted[0].label} (${sorted[0].sharePct}%, ${sorted[0].count}/${sorted[0].denominator})`,
        lowest: `${sorted[sorted.length - 1].label} (${sorted[sorted.length - 1].sharePct}%, ${sorted[sorted.length - 1].count}/${sorted[sorted.length - 1].denominator})`,
        spreadPctPoints: categoryComparison[cat].spreadPctPoints,
      };
    });

  return {
    denominatorTransparency: analyses.map((a) => ({
      label: a.meta.label,
      platform: a.meta.platform,
      totalInputCount: a.meta.totalInputCount,
      analyzedCount: a.meta.analyzedCount,
      skippedEmptyCount: a.meta.skippedEmptyCount,
    })),
    categoryComparison,
    largestShifts,
    sharedKeywords,
    uniqueKeywordsBySet,
    perSetSummaries: analyses.map((a) => ({
      meta: a.meta,
      categoryBreakdown: a.categoryBreakdown,
      signalBreakdown: a.signalBreakdown,
      topQuestions: a.topQuestions.slice(0, 5),
      topIssues: a.topIssues.slice(0, 5),
      topRequests: a.topRequests.slice(0, 5),
      topBuyingIntent: a.topBuyingIntent.slice(0, 5),
      timestamps: a.timestamps.slice(0, 5),
    })),
  };
}

/**
 * RFC 4180 CSV cell escaping.
 */
function csvEscape(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  return lines.join("\n") + "\n";
}

/**
 * Export structured summary CSV (meta, categories, signals, top questions/issues/requests/buying_intent/keywords/timestamps).
 */
export function exportSummaryCsv(analysis) {
  const headers = ["section", "key", "count", "share_pct", "denominator", "detail"];
  const denom = analysis.meta.analyzedCount;
  const rows = [];

  rows.push(["meta", "label", "", "", "", analysis.meta.label]);
  rows.push(["meta", "platform", "", "", "", analysis.meta.platform]);
  rows.push(["meta", "total_input_count", analysis.meta.totalInputCount, "", "", "Total raw entries"]);
  rows.push(["meta", "analyzed_count", denom, "", "", "Non-empty entries used as denominator"]);
  rows.push(["meta", "skipped_empty_count", analysis.meta.skippedEmptyCount, "", "", "Empty rows skipped"]);

  for (const cat of CATEGORIES) {
    const b = analysis.categoryBreakdown[cat];
    rows.push(["primary_category", cat, b.count, b.sharePct, denom, "Mutually exclusive primary classification"]);
  }

  for (const cat of CATEGORIES) {
    const s = analysis.signalBreakdown[cat];
    rows.push(["multi_label_signal", cat, s.count, s.sharePct, denom, "Overlapping signal presence"]);
  }

  for (const q of analysis.topQuestions) {
    rows.push(["top_question", q.topic, q.count, q.sharePct, denom, q.canonicalText]);
  }
  for (const issue of analysis.topIssues) {
    rows.push(["top_issue", issue.topic, issue.count, issue.sharePct, denom, issue.canonicalText]);
  }
  for (const req of analysis.topRequests) {
    rows.push(["top_request", req.topic, req.count, req.sharePct, denom, req.canonicalText]);
  }
  for (const buy of analysis.topBuyingIntent) {
    rows.push(["top_buying_intent", buy.topic, buy.count, buy.sharePct, denom, buy.canonicalText]);
  }
  for (const kw of analysis.keywords) {
    rows.push(["keyword", kw.term, kw.commentCount, kw.sharePct, denom, `occurrences=${kw.count};lang=${kw.language}`]);
  }
  for (const ts of analysis.timestamps) {
    rows.push(["timestamp", ts.timestamp, ts.count, ts.sharePct, denom, ts.sampleQuotes[0] || ""]);
  }

  return toCsv(headers, rows);
}

/**
 * Export full row-by-row categorized comments CSV.
 */
export function exportCategorizedCsv(analysis) {
  const headers = [
    "index",
    "id",
    "author",
    "likes",
    "published_at",
    "primary_category",
    "all_tags",
    "language",
    "timestamps",
    "text",
  ];
  const rows = analysis.categorizedComments.map((c) => [
    c.index,
    c.id,
    c.author ?? "",
    c.likes,
    c.publishedAt ?? "",
    c.primaryCategory,
    c.tags.join("|"),
    c.language,
    c.timestamps.join("|"),
    c.text,
  ]);
  return toCsv(headers, rows);
}

/**
 * Export cross-video comparison CSV.
 */
export function exportComparisonCsv(comparison) {
  const headers = [
    "category",
    "dataset_label",
    "platform",
    "primary_count",
    "denominator",
    "primary_share_pct",
    "signal_count",
    "signal_share_pct",
    "spread_pct_points",
  ];
  const rows = [];
  for (const cat of CATEGORIES) {
    const entry = comparison.categoryComparison[cat];
    for (const s of entry.perSet) {
      rows.push([
        cat,
        s.label,
        s.platform,
        s.count,
        s.denominator,
        s.sharePct,
        s.signalCount,
        s.signalSharePct,
        entry.spreadPctPoints,
      ]);
    }
  }
  return toCsv(headers, rows);
}
