/**
 * Exact Bilibili BV1... <-> av... Mathematical Converter
 * Uses Bilibili's official BigInt base-58 XOR/mask algorithm (supports both classic avIDs and post-2024 >2^32 avIDs up to 2^51 - 1).
 * Zero external dependencies.
 */

const XOR_CODE = 23442827791579n;
const MASK_CODE = 2251799813685247n; // (1n << 51n) - 1n
const MAX_AID = 1n << 51n;           // 2251799813685248n
const BASE = 58n;
const ALPHABET = "FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf";

const CHAR_TO_INDEX = new Map();
for (let i = 0; i < ALPHABET.length; i++) {
  CHAR_TO_INDEX.set(ALPHABET[i], BigInt(i));
}

const BVID_REGEX = /^BV1[1-9A-HJ-NP-Za-km-z]{9}$/;
const URL_BVID_REGEX = /\b(BV1[1-9A-HJ-NP-Za-km-z]{9})\b/;
const URL_AVID_REGEX = /\bav(\d+)\b/i;

/**
 * Convert a numeric aid (number | bigint | numeric string | "av170001") to canonical BV1... ID.
 */
export function avToBv(input) {
  let aidBig;
  if (typeof input === "bigint") {
    aidBig = input;
  } else if (typeof input === "number") {
    if (!Number.isSafeInteger(input)) {
      throw new RangeError("Numeric aid must be a safe integer (pass a string or BigInt for IDs > 2^53 - 1).");
    }
    aidBig = BigInt(input);
  } else if (typeof input === "string") {
    const cleaned = input.trim().replace(/^av/i, "");
    if (!/^\d+$/.test(cleaned)) {
      throw new Error(`Invalid av ID: "${input}". Expected positive integer or "av<digits>".`);
    }
    aidBig = BigInt(cleaned);
  } else {
    throw new TypeError("aid must be a number, BigInt, or string.");
  }

  if (aidBig < 1n || aidBig >= MAX_AID) {
    throw new RangeError(`aid out of valid Bilibili range (1 <= aid < ${MAX_AID.toString()}): received ${aidBig.toString()}.`);
  }

  const bytes = ["B", "V", "1", "0", "0", "0", "0", "0", "0", "0", "0", "0"];
  let bvIndex = bytes.length - 1;
  let tmp = (MAX_AID | aidBig) ^ XOR_CODE;

  while (tmp > 0n) {
    bytes[bvIndex] = ALPHABET[Number(tmp % BASE)];
    tmp = tmp / BASE;
    bvIndex -= 1;
  }

  [bytes[3], bytes[9]] = [bytes[9], bytes[3]];
  [bytes[4], bytes[7]] = [bytes[7], bytes[4]];

  return bytes.join("");
}

/**
 * Convert a canonical 12-char BV1... ID to BigInt aid.
 */
export function bvToAv(bvid) {
  if (typeof bvid !== "string") {
    throw new TypeError("bvid must be a string.");
  }
  const trimmed = bvid.trim();
  if (!BVID_REGEX.test(trimmed)) {
    throw new Error(`Invalid Bilibili BV ID: "${bvid}". Expected 12-character format starting with "BV1" using Bilibili's Base58 alphabet.`);
  }

  const arr = [...trimmed];
  [arr[3], arr[9]] = [arr[9], arr[3]];
  [arr[4], arr[7]] = [arr[7], arr[4]];
  arr.splice(0, 3);

  let tmp = 0n;
  for (const ch of arr) {
    const val = CHAR_TO_INDEX.get(ch);
    if (val === undefined) {
      throw new Error(`Invalid character "${ch}" in Bilibili BV ID "${bvid}".`);
    }
    tmp = tmp * BASE + val;
  }

  const aid = (tmp & MASK_CODE) ^ XOR_CODE;
  if (aid < 1n || aid >= MAX_AID) {
    throw new RangeError(`Decoded aid ${aid.toString()} is outside valid Bilibili range.`);
  }

  // Verify round-trip consistency to reject corrupted BV strings with invalid high bits
  if (avToBv(aid) !== trimmed) {
    throw new Error(`Invalid Bilibili BV ID checksum/high-bit layout: "${bvid}" decodes to av${aid.toString()} whose canonical BV is "${avToBv(aid)}".`);
  }

  return aid;
}

/**
 * Auto-detect BV ID, av ID, plain numeric aid, or full Bilibili video URL and convert in both directions.
 */
export function convertBilibiliId(rawInput) {
  if (typeof rawInput === "number" || typeof rawInput === "bigint") {
    const bvid = avToBv(rawInput);
    const aidStr = BigInt(rawInput).toString();
    return {
      input: String(rawInput),
      inputType: "aid",
      bvid,
      aid: aidStr,
      avid: `av${aidStr}`,
      canonicalUrl: `https://www.bilibili.com/video/${bvid}/`,
      avUrl: `https://www.bilibili.com/video/av${aidStr}/`,
    };
  }

  if (typeof rawInput !== "string" || !rawInput.trim()) {
    throw new Error("Input must be a non-empty BV ID, av ID, numeric aid, or Bilibili video URL.");
  }

  const trimmed = rawInput.trim();

  // Direct BV1...
  if (BVID_REGEX.test(trimmed)) {
    const aid = bvToAv(trimmed);
    const aidStr = aid.toString();
    return {
      input: trimmed,
      inputType: "bvid",
      bvid: trimmed,
      aid: aidStr,
      avid: `av${aidStr}`,
      canonicalUrl: `https://www.bilibili.com/video/${trimmed}/`,
      avUrl: `https://www.bilibili.com/video/av${aidStr}/`,
    };
  }

  // Direct av<digits> or <digits>
  if (/^(?:av)?\d+$/i.test(trimmed)) {
    const isPrefixed = /^av/i.test(trimmed);
    const aidStr = trimmed.replace(/^av/i, "");
    const bvid = avToBv(aidStr);
    return {
      input: trimmed,
      inputType: isPrefixed ? "avid" : "aid",
      bvid,
      aid: BigInt(aidStr).toString(),
      avid: `av${BigInt(aidStr).toString()}`,
      canonicalUrl: `https://www.bilibili.com/video/${bvid}/`,
      avUrl: `https://www.bilibili.com/video/av${BigInt(aidStr).toString()}/`,
    };
  }

  // Extract from Bilibili URL
  const urlBv = trimmed.match(URL_BVID_REGEX);
  if (urlBv) {
    const bvid = urlBv[1];
    const aid = bvToAv(bvid);
    const aidStr = aid.toString();
    return {
      input: trimmed,
      inputType: "url_bvid",
      bvid,
      aid: aidStr,
      avid: `av${aidStr}`,
      canonicalUrl: `https://www.bilibili.com/video/${bvid}/`,
      avUrl: `https://www.bilibili.com/video/av${aidStr}/`,
    };
  }

  const urlAv = trimmed.match(URL_AVID_REGEX);
  if (urlAv) {
    const aidStr = BigInt(urlAv[1]).toString();
    const bvid = avToBv(aidStr);
    return {
      input: trimmed,
      inputType: "url_avid",
      bvid,
      aid: aidStr,
      avid: `av${aidStr}`,
      canonicalUrl: `https://www.bilibili.com/video/${bvid}/`,
      avUrl: `https://www.bilibili.com/video/av${aidStr}/`,
    };
  }

  throw new Error(
    `Could not parse a Bilibili BV ID or av ID from "${trimmed}". Examples: "BV17x411w7KC", "av170001", "170001", or "https://www.bilibili.com/video/BV17x411w7KC/".`
  );
}
