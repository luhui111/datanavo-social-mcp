/**
 * Douyin (抖音) URL & Identifier Parser
 * Distinguishes sec_uid (MS4wLjAB...), aweme_id (19-digit video/note ID), modal_id,
 * numeric uid, unique_id (抖音号), and v.douyin.com short links.
 * Explicitly documents engineering boundaries — never fabricates offline uid -> sec_uid conversions.
 */

const URL_IN_TEXT_REGEX = /https?:\/\/[^\s"'<>，。！？、）】]+/i;
const SEC_UID_REGEX = /^MS4wLjAB[A-Za-z0-9_-]{16,}$/;
const AWEME_ID_REGEX = /^\d{18,20}$/;
const NUMERIC_UID_REGEX = /^\d{6,17}$/;
const UNIQUE_ID_REGEX = /^[A-Za-z0-9._-]{3,32}$/;

const HONEST_BOUNDARIES = [
  "sec_uid (prefix MS4wLjAB...) is an opaque server-issued identifier; it CANNOT be mathematically reversed or derived offline from a numeric uid or unique_id (抖音号).",
  "v.douyin.com short links do not encode the final aweme_id or sec_uid in the short code; resolving them requires following the HTTP 302 Location redirect.",
  "A 6–17 digit number could be a legacy numeric uid or a numeric unique_id (抖音号); APIs requiring sec_user_id/sec_uid need a server-side lookup first.",
];

function buildApiMapping(identifiers) {
  const mapping = {};

  if (identifiers.sec_uid) {
    mapping.user_profile = {
      param: "sec_user_id (or sec_uid)",
      value: identifiers.sec_uid,
      ready: true,
    };
    mapping.user_posts = {
      param: "sec_user_id (or sec_uid)",
      value: identifiers.sec_uid,
      ready: true,
    };
  }

  if (identifiers.aweme_id) {
    mapping.video_detail = {
      param: "aweme_id",
      value: identifiers.aweme_id,
      ready: true,
    };
    mapping.video_comments = {
      param: "aweme_id",
      value: identifiers.aweme_id,
      ready: true,
    };
  }

  if (identifiers.short_code) {
    mapping.short_link_resolve = {
      param: "short_url",
      value: `https://v.douyin.com/${identifiers.short_code}/`,
      ready: false,
      actionRequired: "Follow HTTP 302 redirect (Location header) to extract canonical aweme_id or sec_uid.",
    };
  }

  if (identifiers.uid && !identifiers.sec_uid) {
    mapping.user_lookup_by_uid = {
      param: "uid",
      value: identifiers.uid,
      ready: false,
      actionRequired: "Call a user profile/resolve endpoint that accepts numeric uid to obtain sec_uid; offline conversion is impossible.",
    };
  }

  if (identifiers.unique_id && !identifiers.sec_uid) {
    mapping.user_search_by_unique_id = {
      param: "unique_id (keyword / handle)",
      value: identifiers.unique_id,
      ready: false,
      actionRequired: "Search or resolve unique_id (抖音号) via API to obtain sec_uid; offline conversion is impossible.",
    };
  }

  return mapping;
}

/**
 * Parse a Douyin URL, Douyin app share snippet, or raw identifier.
 */
export function parseDouyinIdentifier(rawInput) {
  if (typeof rawInput !== "string" || !rawInput.trim()) {
    throw new Error("Input must be a non-empty string containing a Douyin URL, share text, or identifier.");
  }

  const trimmed = rawInput.trim();
  const identifiers = {
    sec_uid: null,
    aweme_id: null,
    modal_id: null,
    uid: null,
    unique_id: null,
    short_code: null,
  };

  let extractedUrl = null;
  let inputType = "unknown";
  let requiresNetworkResolution = false;
  const notes = [];

  // 1. Check if input is or contains a URL (handles pasted Douyin app share text)
  const urlMatch = trimmed.match(URL_IN_TEXT_REGEX);
  if (urlMatch) {
    // Strip trailing punctuation often glued to URLs in Chinese share text
    extractedUrl = urlMatch[0].replace(/[.,;:!?)}\]]+$/, "");
    let parsedUrl;
    try {
      parsedUrl = new URL(extractedUrl);
    } catch {
      return {
        ok: false,
        input: trimmed,
        extractedUrl,
        inputType: "invalid_url",
        identifiers,
        apiMapping: {},
        requiresNetworkResolution: false,
        notes: ["Extracted URL could not be parsed by the standard URL parser."],
        boundaries: HONEST_BOUNDARIES,
      };
    }

    const host = parsedUrl.hostname.toLowerCase();
    const pathname = parsedUrl.pathname.replace(/\/+$/, "");
    const modalId = parsedUrl.searchParams.get("modal_id");

    if (modalId && AWEME_ID_REGEX.test(modalId)) {
      identifiers.modal_id = modalId;
      identifiers.aweme_id = modalId;
      notes.push("Extracted aweme_id from query parameter ?modal_id=.");
    }

    // Short link: v.douyin.com/<code>
    if (host === "v.douyin.com" || host.endsWith(".v.douyin.com")) {
      const shortCode = pathname.replace(/^\/+/, "").split("/")[0] || null;
      identifiers.short_code = shortCode;
      inputType = "short_link";
      requiresNetworkResolution = true;
      notes.push("Detected v.douyin.com short link. Follow HTTP 302 redirect to obtain the canonical video/user URL.");
    } else if (host.endsWith("douyin.com") || host.endsWith("iesdouyin.com")) {
      // /user/<sec_uid> or /share/user/<sec_uid>
      const userMatch = pathname.match(/\/(?:share\/)?user\/([^/?#]+)/i);
      // /video/<aweme_id> or /share/video/<aweme_id>
      const videoMatch = pathname.match(/\/(?:share\/)?video\/(\d{15,22})/i);
      // /note/<aweme_id> or /share/note/<aweme_id>
      const noteMatch = pathname.match(/\/(?:share\/)?note\/(\d{15,22})/i);

      if (userMatch) {
        const candidate = decodeURIComponent(userMatch[1]);
        if (SEC_UID_REGEX.test(candidate)) {
          identifiers.sec_uid = candidate;
          inputType = identifiers.modal_id ? "user_url_with_modal_video" : "user_url";
          notes.push("Parsed canonical sec_uid directly from /user/ path.");
        } else if (candidate.toLowerCase() === "self") {
          inputType = "self_profile_url";
          requiresNetworkResolution = true;
          notes.push("URL points to /user/self (logged-in account shortcut), which does not contain a public sec_uid.");
        } else {
          identifiers.sec_uid = candidate;
          inputType = "user_url";
          notes.push("Parsed user path segment; note it does not start with the standard MS4wLjAB prefix.");
        }
      } else if (videoMatch) {
        identifiers.aweme_id = videoMatch[1];
        inputType = "video_url";
        notes.push("Parsed canonical aweme_id directly from /video/ path.");
      } else if (noteMatch) {
        identifiers.aweme_id = noteMatch[1];
        inputType = "note_url";
        notes.push("Parsed canonical aweme_id directly from /note/ (图文) path.");
      } else if (identifiers.modal_id) {
        inputType = "modal_video_url";
        notes.push("No /video/ path segment found, but ?modal_id= provides the canonical aweme_id.");
      } else {
        inputType = "douyin_url_unrecognized_path";
        requiresNetworkResolution = true;
        notes.push(`Recognized Douyin host (${host}) but path "${pathname || "/"}" does not contain a standard /user/, /video/, /note/, or modal_id parameter.`);
      }
    } else {
      inputType = "non_douyin_url";
      notes.push(`Host "${host}" is not a recognized Douyin domain (douyin.com, iesdouyin.com, v.douyin.com).`);
    }

    return {
      ok: inputType !== "non_douyin_url" && inputType !== "douyin_url_unrecognized_path",
      input: trimmed,
      extractedUrl,
      inputType,
      identifiers,
      apiMapping: buildApiMapping(identifiers),
      requiresNetworkResolution,
      notes,
      boundaries: HONEST_BOUNDARIES,
    };
  }

  // 2. Raw identifier parsing (no URL)
  // Strip optional leading '@' commonly pasted with handles
  const normalizedToken = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;

  if (SEC_UID_REGEX.test(normalizedToken)) {
    identifiers.sec_uid = normalizedToken;
    inputType = "raw_sec_uid";
    notes.push("Matched standard Douyin sec_uid (MS4wLjAB... prefix). Ready for sec_user_id / sec_uid API parameters.");
  } else if (AWEME_ID_REGEX.test(normalizedToken)) {
    identifiers.aweme_id = normalizedToken;
    inputType = "raw_aweme_id";
    notes.push("Matched 18–20 digit numeric ID (standard Snowflake aweme_id format for Douyin videos/notes).");
  } else if (NUMERIC_UID_REGEX.test(normalizedToken)) {
    identifiers.uid = normalizedToken;
    inputType = "raw_numeric_uid";
    requiresNetworkResolution = true;
    notes.push("Matched 6–17 digit numeric identifier (legacy numeric uid or numeric 抖音号). Cannot be converted to sec_uid offline.");
  } else if (UNIQUE_ID_REGEX.test(normalizedToken)) {
    identifiers.unique_id = normalizedToken;
    inputType = "raw_unique_id";
    requiresNetworkResolution = true;
    notes.push("Matched alphanumeric handle format (unique_id / 抖音号). Cannot be converted to sec_uid offline.");
  } else {
    inputType = "unknown";
    notes.push("Input did not match a Douyin URL, sec_uid (MS4wLjAB...), aweme_id, numeric uid, or unique_id.");
  }

  return {
    ok: inputType !== "unknown",
    input: trimmed,
    extractedUrl: null,
    inputType,
    identifiers,
    apiMapping: buildApiMapping(identifiers),
    requiresNetworkResolution,
    notes,
    boundaries: HONEST_BOUNDARIES,
  };
}
