const SCRIPT_PATTERNS = [
  { name: 'Devanagari', regex: /\p{Script=Devanagari}/u },
  { name: 'Gujarati', regex: /\p{Script=Gujarati}/u },
  { name: 'Latin', regex: /\p{Script=Latin}/u },
];

/**
 * Deterministically inspects Unicode scripts present in a client request.
 *
 * This is a script detector, NOT a full natural-language identifier:
 * - `'hi'` means Devanagari script was detected without other supported scripts.
 *   Other languages (e.g., Marathi, Nepali, Sanskrit) also use Devanagari, so
 *   this is treated as likely Hindi only within Infera's supported language set
 *   (English, Hindi, Gujarati).
 * - `'gu'` means Gujarati script was detected without other supported scripts.
 * - `'mixed'` means two or more supported scripts are present (e.g.,
 *   Latin + Devanagari, Latin + Gujarati, Devanagari + Gujarati).
 * - `'unknown'` covers empty/non-string input, digits/punctuation/emoji-only
 *   input, and Latin-only input. Latin-only text intentionally returns
 *   `'unknown'` (with `detectedScripts: ['Latin']`) because English, Romanized
 *   Hindi (Hinglish), and Romanized Gujarati (Gujlish) all share the Latin
 *   script and cannot be reliably distinguished deterministically.
 *
 * Whitespace, punctuation, digits, and emoji are ignored during detection.
 * The input string is never modified.
 *
 * @param {unknown} text
 * @returns {{
 *   detectedLanguage: 'hi' | 'gu' | 'mixed' | 'unknown',
 *   detectedScripts: string[],
 *   isMixed: boolean,
 * }}
 */
export function detectRequestScript(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return {
      detectedLanguage: 'unknown',
      detectedScripts: [],
      isMixed: false,
    };
  }

  const detectedScripts = [];
  for (const { name, regex } of SCRIPT_PATTERNS) {
    if (regex.test(text)) {
      detectedScripts.push(name);
    }
  }

  if (detectedScripts.length === 0) {
    return {
      detectedLanguage: 'unknown',
      detectedScripts: [],
      isMixed: false,
    };
  }

  if (detectedScripts.length > 1) {
    return {
      detectedLanguage: 'mixed',
      detectedScripts,
      isMixed: true,
    };
  }

  const [onlyScript] = detectedScripts;
  if (onlyScript === 'Devanagari') {
    return {
      detectedLanguage: 'hi',
      detectedScripts,
      isMixed: false,
    };
  }

  if (onlyScript === 'Gujarati') {
    return {
      detectedLanguage: 'gu',
      detectedScripts,
      isMixed: false,
    };
  }

  // Latin-only input cannot be reliably distinguished among English,
  // Romanized Hindi, and Romanized Gujarati by script inspection alone.
  return {
    detectedLanguage: 'unknown',
    detectedScripts,
    isMixed: false,
  };
}
