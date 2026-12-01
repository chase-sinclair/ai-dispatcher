/**
 * Weighted X (Twitter) character counter following twitter-text v3 conventions:
 * - Standard Latin / BMP characters: weight 1
 * - CJK, fullwidth, emoji / supplementary code points (> 0xFFFF or emoji ranges): weight 2
 * - Each http(s) URL token: fixed weight 23 regardless of raw length
 */

const URL_REGEX = /https?:\/\/[^\s<>()[\]{}"']+/gi;

const URL_WEIGHT = 23;
const STANDARD_LIMIT = 280;
const LONG_FORM_LIMIT = 25000;

function isWeightedTwoCodePoint(cp) {
  // Supplementary planes (emojis, mathematical symbols, rare CJK)
  if (cp > 0xffff) return true;
  // Common BMP emoji/dingbat/symbol blocks and CJK ranges
  if (
    (cp >= 0x1100 && cp <= 0x11ff) || // Hangul Jamo
    (cp >= 0x2000 && cp <= 0x200d) || // Zero-width joiners/spaces handled carefully
    (cp >= 0x2300 && cp <= 0x27bf) || // Misc Technical, Dingbats, Misc Symbols (e.g. ⚔️)
    (cp >= 0x2e80 && cp <= 0x9fff) || // CJK Radicals..Unified Ideographs
    (cp >= 0xac00 && cp <= 0xd7af) || // Hangul Syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0xfe00 && cp <= 0xfe0f) || // Variation selectors
    (cp >= 0xff00 && cp <= 0xffef) // Fullwidth forms
  ) {
    // Variation selectors & ZWJ don't add extra weight beyond the base emoji
    if (cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) return false;
    return true;
  }
  return false;
}

/**
 * Count X weighted length and extract URLs.
 * @param {string} text
 * @returns {{ rawLength: number, weightedLength: number, urls: string[], withinStandard: boolean, withinLongForm: boolean }}
 */
export function measureXText(text) {
  if (typeof text !== 'string') {
    throw new TypeError('measureXText expects a string');
  }

  const normalized = text.normalize('NFC');
  const urls = [];
  const withoutUrls = normalized.replace(URL_REGEX, (match) => {
    urls.push(match);
    return '';
  });

  let weightedLength = urls.length * URL_WEIGHT;

  // Iterate by Unicode code points (not UTF-16 code units)
  for (const ch of withoutUrls) {
    const cp = ch.codePointAt(0);
    if (cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) {
      continue;
    }
    weightedLength += isWeightedTwoCodePoint(cp) ? 2 : 1;
  }

  return {
    rawLength: normalized.length,
    weightedLength,
    urls,
    withinStandard: weightedLength <= STANDARD_LIMIT,
    withinLongForm: weightedLength <= LONG_FORM_LIMIT,
  };
}

export const X_LIMITS = Object.freeze({
  STANDARD: STANDARD_LIMIT,
  LONG_FORM: LONG_FORM_LIMIT,
  URL_WEIGHT,
});
